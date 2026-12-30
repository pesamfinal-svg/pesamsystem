// src/app/api/fintable/os/messenger/route.ts
//
// API dla pulpitu „Messenger PESAM”:
// - GET: pobiera listę kontaktów (z informacją kto ma aplikację mobilną i tokeny FCM)
//        oraz wiadomości z wątków zalogowanego użytkownika (opcjonalnie oznacza jako przeczytane).
// - POST:
//   * SEND_MESSAGE: zapisuje wiadomość w `os_messenger_messages`, opcjonalnie wysyła
//     realny Push FCM (`adminMessaging.sendEachForMulticast`) na telefony odbiorcy
//     oraz opcjonalnie dopisuje notatkę do JSON-a dokumentu WZ/FV i Łańcucha Wiedzy Budowy.
//   * LINK_TO_KNOWLEDGE: pozwala 1 kliknięciem dopisać istniejącą wiadomość do JSON-a WZ/FV
//     oraz Łańcucha Wiedzy Budowy (SHA-256).

import { NextResponse } from 'next/server';
import { adminDb, adminMessaging } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  buildPesamDisplayName,
  mapPesamRoleToOperatorRole,
  type OsAuthUserLike,
} from '@/lib/fintable/osAccess';
import {
  buildDocumentNoteAppendPayload,
  buildMessengerThreadId,
  formatMessengerCategoryLabel,
  formatMessengerKindLabel,
  MESSENGER_CASE_CATEGORIES,
  resolveMessengerTaxonomyKey,
} from '@/lib/fintable/messengerHelpers';
import {
  appendSiteKnowledgeBlockInFirestore,
  refreshSiteDossierInFirestore,
} from '@/lib/fintable/server/siteDossierServer';
import { cancelMessengerPushForRecipients } from '@/lib/fintable/server/messengerNotify';
import type {
  DocumentMessengerNote,
  OsMessengerCategory,
  OsMessengerContact,
  OsMessengerMessage,
  OsMessengerMessageKind,
} from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

const MESSAGES_COL = 'os_messenger_messages';
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function sanitizeId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

interface StoredFcmToken {
  token: string;
  deviceModel?: string;
  updatedAtIso?: string;
}

function extractFcmTokens(raw: unknown): StoredFcmToken[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (t): t is StoredFcmToken =>
      Boolean(t && typeof t === 'object' && typeof (t as StoredFcmToken).token === 'string' && (t as StoredFcmToken).token.trim().length >= 20)
  );
}

async function linkMessageToDocumentAndSite(
  msg: OsMessengerMessage
): Promise<{
  linkedToDocJson: boolean;
  linkedToSiteChain: boolean;
  taxonomyKey?: string;
  blockSeq?: number;
}> {
  let linkedToDocJson = false;
  let linkedToSiteChain = false;
  let taxonomyKey: string | undefined;
  let blockSeq: number | undefined;

  // 1. Dopisanie ustrukturyzowanej notatki do JSON-a dokumentu WZ / FV
  if (msg.context?.documentId) {
    const safeDocId = sanitizeId(msg.context.documentId);
    const docRef = adminDb.collection('fintable_documents').doc(safeDocId);
    const snap = await docRef.get().catch(() => null);
    if (snap?.exists) {
      const data = snap.data() as {
        notatkiKomunikatora?: DocumentMessengerNote[];
        polaDodatkowe?: Record<string, string | number | boolean | null>;
      };
      const prevNotes = Array.isArray(data.notatkiKomunikatora) ? data.notatkiKomunikatora : [];
      const newNote = buildDocumentNoteAppendPayload(msg);
      const nextNotes = [newNote, ...prevNotes.filter((n) => n.id !== newNote.id)].slice(0, 50);
      await docRef.set(
        {
          notatkiKomunikatora: nextNotes,
          polaDodatkowe: {
            ...(data.polaDodatkowe ?? {}),
            ostatniaNotatkaKomunikatora: `[${msg.senderName}] ${msg.text.slice(0, 140)}`,
          },
        },
        { merge: true }
      );
      linkedToDocJson = true;
    }
  }

  // 2. Dopisanie do Żywej Teczki JSON Budowy i Łańcucha Wiedzy SHA-256 (dla każdej wybranej kategorii!)
  if (msg.context?.siteName && msg.context.siteName !== 'Nieprzypisana') {
    const allCats: OsMessengerCategory[] =
      Array.isArray(msg.categories) && msg.categories.length > 0
        ? Array.from(new Set(msg.categories))
        : msg.category
          ? [msg.category]
          : [];
    const taxonomyKeys = Array.from(
      new Set(
        allCats.length > 0
          ? allCats.map((cat) => resolveMessengerTaxonomyKey(msg.kind, cat))
          : [resolveMessengerTaxonomyKey(msg.kind, msg.category)]
      )
    );
    taxonomyKey = taxonomyKeys[0];
    const kindLabel = formatMessengerKindLabel(msg.kind);
    const categoryLabels = allCats
      .map((cat) => formatMessengerCategoryLabel(cat))
      .filter(Boolean);
    const categoryPrefix =
      categoryLabels.length > 0 ? ` [${categoryLabels.join(', ')}]` : '';
    const docRefLabel = msg.context.documentNumber ? ` (${msg.context.documentNumber})` : '';

    const block = await appendSiteKnowledgeBlockInFirestore(msg.context.siteName, {
      timestampIso: msg.createdAtIso,
      monthKey: msg.createdAtIso.slice(0, 7),
      eventType: 'CUSTOM_ENTRY_ADDED',
      actor: msg.senderName,
      summaryPl: `Messenger · ${kindLabel}${categoryPrefix}${docRefLabel} → ${msg.recipientName}: ${msg.text.slice(0, 200)}`,
      refs: {
        taxonomyKey,
        ...(msg.context.documentId ? { documentIds: [msg.context.documentId] } : {}),
        ...(msg.context.documentNumber ? { documentNumbers: [msg.context.documentNumber] } : {}),
      },
      payload: {
        messengerMessageId: msg.id,
        kind: msg.kind,
        ...(msg.category ? { category: msg.category } : {}),
        ...(allCats.length > 0 ? { categories: allCats } : {}),
        senderUid: msg.senderUid,
        recipientUid: msg.recipientUid,
        transcribedFromVoice: Boolean(msg.transcribedFromVoice),
      },
    }).catch(() => null);

    if (block) {
      linkedToSiteChain = true;
      blockSeq = block.seq;
    }

    for (const tKey of taxonomyKeys) {
      await refreshSiteDossierInFirestore(msg.context.siteName, {
        customEntry: {
          sectionKeyOrLabel: tKey,
          allowCreateNewSection: false,
          entry: {
            source: 'USER_MANUAL',
            title: `Messenger: ${kindLabel}${categoryPrefix}${docRefLabel}`,
            summary: `${msg.senderName} → ${msg.recipientName}: ${msg.text.slice(0, 500)}`,
            monthKey: msg.createdAtIso.slice(0, 7),
            evidenceDocs: msg.context.documentNumber ? [msg.context.documentNumber] : undefined,
            createdBy: msg.senderName,
          },
        },
      }).catch(() => {});
    }
  }

  return {
    linkedToDocJson,
    linkedToSiteChain,
    ...(taxonomyKey ? { taxonomyKey } : {}),
    ...(blockSeq !== undefined ? { blockSeq } : {}),
  };
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  const currentUserUid = auth.actor.uid || '';
  if (!currentUserUid) {
    return NextResponse.json(
      { success: false, error: 'Wymagane zalogowanie.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const withUid = String(searchParams.get('withUid') || '').trim();
    const markDocId = String(searchParams.get('markDocId') || '').trim();
    const filterLineIdsRaw = String(searchParams.get('settlementLineIds') || '').trim();
    const filterReportIdsRaw = String(searchParams.get('settlementReportIds') || '').trim();
    const filterLineIds = filterLineIdsRaw
      ? new Set(filterLineIdsRaw.split(',').map((s) => s.trim()).filter(Boolean))
      : null;
    const filterReportIds = filterReportIdsRaw
      ? new Set(filterReportIdsRaw.split(',').map((s) => s.trim()).filter(Boolean))
      : null;

    // Równoległe zapytania po pojedynczych indeksach (brak composite indexu wymaganego przez Firestore)
    // naprawiają krytyczny błąd obcinania historii do 350 najstarszych wiadomości w całej firmie.
    const [usersSnap, rolesSnap, recentSnap, recSnap, sentSnap, partSnap] = await Promise.all([
      adminDb.collection('users').get(),
      adminDb.collection('roles').get(),
      adminDb.collection(MESSAGES_COL).orderBy('createdAtIso', 'desc').limit(500).get().catch(() => null),
      adminDb.collection(MESSAGES_COL).where('recipientUid', '==', currentUserUid).limit(350).get().catch(() => null),
      adminDb.collection(MESSAGES_COL).where('senderUid', '==', currentUserUid).limit(350).get().catch(() => null),
      adminDb.collection(MESSAGES_COL).where('participantUids', 'array-contains', currentUserUid).limit(350).get().catch(() => null),
    ]);

    const mergedMsgDocs = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
    for (const snap of [recentSnap, recSnap, sentSnap, partSnap]) {
      if (!snap) continue;
      for (const d of snap.docs) {
        if (!mergedMsgDocs.has(d.id)) mergedMsgDocs.set(d.id, d);
      }
    }

    const rolesMap = new Map<string, { name: string; permissions: Record<string, boolean> }>();
    for (const d of rolesSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      rolesMap.set(d.id, {
        name: typeof data.name === 'string' ? data.name : d.id,
        permissions:
          data.permissions && typeof data.permissions === 'object'
            ? (data.permissions as Record<string, boolean>)
            : {},
      });
    }

    const myMessages: OsMessengerMessage[] = [];
    const unreadByPeer = new Map<string, number>();
    const lastByPeer = new Map<string, { at: string; preview: string }>();
    const nowIso = new Date().toISOString();
    const toMarkRead: Array<FirebaseFirestore.DocumentReference> = [];

    for (const d of mergedMsgDocs.values()) {
      const m = { ...(d.data() as OsMessengerMessage), id: d.id };
      const isParticipant =
        m.senderUid === currentUserUid ||
        m.recipientUid === currentUserUid ||
        (Array.isArray(m.participantUids) && m.participantUids.includes(currentUserUid));
      const matchesLineFilter =
        (filterLineIds && m.context?.settlementLineId && filterLineIds.has(m.context.settlementLineId)) ||
        (filterReportIds && m.context?.settlementReportId && filterReportIds.has(m.context.settlementReportId));

      if (!isParticipant && !matchesLineFilter) continue;
      if ((filterLineIds || filterReportIds) && !matchesLineFilter) continue;

      const peerUid = m.senderUid === currentUserUid ? m.recipientUid : m.senderUid;
      if (m.recipientUid === currentUserUid && !m.readAtIso && !m.resolvedAtIso) {
        const matchesMarkDoc =
          Boolean(markDocId) &&
          (m.context?.documentId === markDocId || m.context?.documentNumber === markDocId);
        const matchesMarkPeer = Boolean(withUid && !markDocId && m.senderUid === withUid);
        if (matchesMarkDoc || matchesMarkPeer) {
          m.readAtIso = nowIso;
          toMarkRead.push(d.ref);
        } else {
          unreadByPeer.set(peerUid, (unreadByPeer.get(peerUid) ?? 0) + 1);
        }
      }

      const prevLast = lastByPeer.get(peerUid);
      if (!prevLast || String(m.createdAtIso || '').localeCompare(prevLast.at) > 0) {
        lastByPeer.set(peerUid, {
          at: m.createdAtIso,
          preview: String(m.text || '').slice(0, 70),
        });
      }

      myMessages.push(m);
    }

    if (toMarkRead.length > 0) {
      const batch = adminDb.batch();
      for (const ref of toMarkRead.slice(0, 50)) {
        batch.set(ref, { readAtIso: nowIso }, { merge: true });
      }
      await batch.commit().catch(() => {});
    }

    myMessages.sort((a, b) => String(a.createdAtIso || '').localeCompare(String(b.createdAtIso || '')));

    const contacts: OsMessengerContact[] = usersSnap.docs
      .filter((d) => d.id !== currentUserUid)
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        const roleId = typeof data.roleId === 'string' ? data.roleId : '';
        const roleMeta = roleId ? rolesMap.get(roleId) : undefined;
        const roleName = roleMeta?.name ?? (roleId || 'Pracownik');
        const userLike: OsAuthUserLike = {
          uid: d.id,
          email: typeof data.email === 'string' ? data.email : '',
          firstName: typeof data.firstName === 'string' ? data.firstName : '',
          lastName: typeof data.lastName === 'string' ? data.lastName : '',
          roleId,
          roleName,
          rolePermissions: roleMeta?.permissions ?? {},
          permissionOverrides:
            data.permissionOverrides && typeof data.permissionOverrides === 'object'
              ? (data.permissionOverrides as Record<string, boolean>)
              : {},
        };
        const tokens = extractFcmTokens(data.fcmTokens);
        const last = lastByPeer.get(d.id);
        return {
          uid: d.id,
          displayName: buildPesamDisplayName(userLike),
          email: userLike.email ?? '',
          roleName,
          operatorRole: mapPesamRoleToOperatorRole(userLike),
          hasMobileApp: tokens.length > 0,
          fcmTokenCount: tokens.length,
          ...(tokens[0]?.deviceModel ? { deviceModel: tokens[0].deviceModel } : {}),
          ...(Array.isArray(data.managedSiteIds)
            ? { managedSiteIds: data.managedSiteIds.map(String) }
            : {}),
          unreadCount: unreadByPeer.get(d.id) ?? 0,
          ...(last ? { lastMessageAtIso: last.at, lastMessagePreview: last.preview } : {}),
        };
      })
      .sort((a, b) => {
        if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount;
        if (a.lastMessageAtIso && b.lastMessageAtIso) {
          return b.lastMessageAtIso.localeCompare(a.lastMessageAtIso);
        }
        if (a.lastMessageAtIso) return -1;
        if (b.lastMessageAtIso) return 1;
        if (a.hasMobileApp !== b.hasMobileApp) return a.hasMobileApp ? -1 : 1;
        return a.displayName.localeCompare(b.displayName, 'pl');
      });

    const totalUnreadCount = Array.from(unreadByPeer.values()).reduce((sum, n) => sum + n, 0);

    return NextResponse.json(
      { success: true, currentUserUid, totalUnreadCount, contacts, messages: myMessages },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/messenger GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać wiadomości Messengera.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  const currentUserUid = auth.actor.uid || '';
  if (!currentUserUid) {
    return NextResponse.json(
      { success: false, error: 'Wymagane zalogowanie.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body = (await req.json()) as {
      action?: 'SEND_MESSAGE' | 'LINK_TO_KNOWLEDGE';
      messageId?: string;
      recipientUid?: string;
      recipientName?: string;
      recipientRole?: string;
      recipientTargets?: Array<{ uid: string; name?: string; role?: string }>;
      kind?: OsMessengerMessageKind;
      category?: OsMessengerCategory;
      categories?: OsMessengerCategory[];
      text?: string;
      transcribedFromVoice?: boolean;
      context?: OsMessengerMessage['context'];
      replyToMessageId?: string;
      sendPush?: boolean;
      linkToKnowledge?: boolean;
    };

    if (body.action === 'LINK_TO_KNOWLEDGE' && body.messageId) {
      const safeId = sanitizeId(body.messageId);
      const ref = adminDb.collection(MESSAGES_COL).doc(safeId);
      const snap = await ref.get();
      if (!snap.exists) {
        return NextResponse.json(
          { success: false, error: 'Nie znaleziono wiadomości.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      const existing = { ...(snap.data() as OsMessengerMessage), id: snap.id };
      const knowledgeLink = await linkMessageToDocumentAndSite(existing);
      await ref.set({ knowledgeLink }, { merge: true });
      return NextResponse.json(
        { success: true, message: { ...existing, knowledgeLink } },
        { headers: NO_STORE_HEADERS }
      );
    }

    const rawTargets: Array<{ uid: string; name: string; role: string }> =
      Array.isArray(body.recipientTargets) && body.recipientTargets.length > 0
        ? Array.from(
            new Map(
              body.recipientTargets
                .map((t) => ({
                  uid: String(t?.uid || '').trim(),
                  name: String(t?.name || 'Użytkownik').trim(),
                  role: String(t?.role || 'Pracownik').trim(),
                }))
                .filter((t) => Boolean(t.uid))
                .map((t) => [t.uid, t])
            ).values()
          ).slice(0, 15)
        : body.recipientUid
          ? [
              {
                uid: String(body.recipientUid).trim(),
                name: String(body.recipientName || 'Użytkownik').trim(),
                role: String(body.recipientRole || 'Pracownik').trim(),
              },
            ]
          : [];

    const text = String(body.text || '').trim().slice(0, 2000);
    if (rawTargets.length === 0 || !text) {
      return NextResponse.json(
        { success: false, error: 'Wymagany odbiorca oraz treść wiadomości.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const validKinds: Set<OsMessengerMessageKind> = new Set([
      'TEXT',
      'SIGN_REMINDER',
      'DOC_QUESTION',
      'VOICE_NOTE',
      'SYSTEM_ACTION',
    ]);
    const kind: OsMessengerMessageKind =
      body.kind && validKinds.has(body.kind) ? body.kind : 'TEXT';

    const validCategories = new Set<OsMessengerCategory>(
      MESSENGER_CASE_CATEGORIES.map((c) => c.id)
    );
    const categories: OsMessengerCategory[] = Array.isArray(body.categories)
      ? Array.from(new Set(body.categories.filter((c): c is OsMessengerCategory => validCategories.has(c))))
      : [];
    const category: OsMessengerCategory | undefined =
      body.category && validCategories.has(body.category)
        ? body.category
        : categories[0];

    const nowIso = new Date().toISOString();
    const broadcastGroupId =
      rawTargets.length > 1
        ? `bcast_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
        : undefined;
    const allRecipientNames = Array.from(new Set(rawTargets.map((t) => t.name)));

    // Jeśli to odpowiedź na istniejącą wiadomość, dziedziczymy kontekst pozycji arkusza
    let mergedContext: OsMessengerMessage['context'] | undefined = body.context
      ? { ...body.context }
      : undefined;
    const replyToMessageId = body.replyToMessageId ? sanitizeId(body.replyToMessageId) : '';
    if (replyToMessageId) {
      const parentSnap = await adminDb.collection(MESSAGES_COL).doc(replyToMessageId).get().catch(() => null);
      if (parentSnap?.exists) {
        const parentMsg = parentSnap.data() as OsMessengerMessage;
        if (parentMsg.context) {
          mergedContext = {
            ...parentMsg.context,
            ...(mergedContext ?? {}),
            settlementReportId:
              mergedContext?.settlementReportId || parentMsg.context.settlementReportId,
            settlementLineId:
              mergedContext?.settlementLineId || parentMsg.context.settlementLineId,
            lineQuestionId:
              mergedContext?.lineQuestionId || parentMsg.context.lineQuestionId || parentMsg.id,
            productName: mergedContext?.productName || parentMsg.context.productName,
          };
        }
      }
    }

    // Zbieramy wszystkich dotychczasowych uczestników wątku dokumentu (np. obaj kierownicy + Biuro),
    // żeby odpowiedzi w sprawie były widoczne wspólnie w jednym pokoju sprawy.
    let existingDocSnap: FirebaseFirestore.QuerySnapshot | null = null;
    const participantSet = new Set<string>([currentUserUid, ...rawTargets.map((t) => t.uid)]);
    if (mergedContext?.documentId) {
      existingDocSnap = await adminDb
        .collection(MESSAGES_COL)
        .where('context.documentId', '==', String(mergedContext.documentId).slice(0, 120))
        .limit(40)
        .get()
        .catch(() => null);
      if (existingDocSnap) {
        for (const sDoc of existingDocSnap.docs) {
          const sData = sDoc.data() as OsMessengerMessage;
          if (sData.senderUid && sData.senderUid !== 'system') participantSet.add(sData.senderUid);
          if (sData.recipientUid && sData.recipientUid !== 'system') participantSet.add(sData.recipientUid);
          if (Array.isArray(sData.participantUids)) {
            for (const pUid of sData.participantUids) {
              if (pUid && pUid !== 'system') participantSet.add(pUid);
            }
          }
        }
      }
    }
    const participantUids = Array.from(participantSet);

    const hasAnyContext = Boolean(
      mergedContext &&
        (mergedContext.siteName ||
          mergedContext.documentId ||
          mergedContext.documentNumber ||
          mergedContext.settlementReportId ||
          mergedContext.settlementLineId ||
          mergedContext.lineQuestionId)
    );

    const contextPayload =
      hasAnyContext && mergedContext
        ? {
            ...(mergedContext.siteName ? { siteName: String(mergedContext.siteName).slice(0, 120) } : {}),
            ...(mergedContext.documentId ? { documentId: String(mergedContext.documentId).slice(0, 120) } : {}),
            ...(mergedContext.documentNumber ? { documentNumber: String(mergedContext.documentNumber).slice(0, 80) } : {}),
            ...(mergedContext.documentType ? { documentType: String(mergedContext.documentType).slice(0, 40) } : {}),
            ...(mergedContext.settlementReportId
              ? { settlementReportId: String(mergedContext.settlementReportId).slice(0, 120) }
              : {}),
            ...(mergedContext.settlementLineId
              ? { settlementLineId: String(mergedContext.settlementLineId).slice(0, 140) }
              : {}),
            ...(mergedContext.lineQuestionId
              ? { lineQuestionId: String(mergedContext.lineQuestionId).slice(0, 140) }
              : {}),
            ...(mergedContext.productName
              ? { productName: String(mergedContext.productName).slice(0, 160) }
              : {}),
          }
        : undefined;

    const senderName = String(auth.actor.name || auth.actor.email || 'Biuro').trim();
    const senderRole = String(auth.actor.role || 'BIURO').trim();

    const recipientSnaps = await Promise.all(
      rawTargets.map((t) => adminDb.collection('users').doc(t.uid).get().catch(() => null))
    );

    const sentMessages: OsMessengerMessage[] = [];
    for (let idx = 0; idx < rawTargets.length; idx += 1) {
      const target = rawTargets[idx];
      const recipientData = (recipientSnaps[idx]?.data() || {}) as Record<string, unknown>;
      const recipientTokens = extractFcmTokens(recipientData.fcmTokens);
      const msgId = `msg_${Date.now().toString(36)}_${idx.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const threadId = buildMessengerThreadId(currentUserUid, target.uid);

      const message: OsMessengerMessage = {
        id: msgId,
        threadId,
        ...(broadcastGroupId ? { broadcastGroupId } : {}),
        participantUids,
        senderUid: currentUserUid,
        senderName,
        senderRole,
        recipientUid: target.uid,
        recipientName: target.name,
        ...(rawTargets.length > 1 ? { recipientNames: allRecipientNames } : {}),
        recipientRole: target.role,
        kind,
        ...(category ? { category } : {}),
        ...(categories.length > 0 ? { categories } : {}),
        text,
        ...(body.transcribedFromVoice ? { transcribedFromVoice: true } : {}),
        ...(replyToMessageId ? { replyToMessageId } : {}),
        ...(contextPayload ? { context: contextPayload } : {}),
        readAtIso: null,
        createdAtIso: nowIso,
      };

      // Wysyłka realnego powiadomienia Push FCM na telefon odbiorcy (fail-soft)
      if (body.sendPush !== false) {
        const uniqueTokens = Array.from(new Set(recipientTokens.map((t) => t.token.trim())));
        if (uniqueTokens.length === 0) {
          message.pushDelivery = {
            requested: true,
            attemptedTokens: 0,
            sentCount: 0,
            failedCount: 0,
            error: 'Odbiorca nie ma aktywnego tokenu aplikacji mobilnej.',
          };
        } else {
          try {
            const pushRes = await adminMessaging.sendEachForMulticast({
              tokens: uniqueTokens,
              notification: {
                title: `${message.senderName} · ${formatMessengerKindLabel(kind)}`,
                body: text.slice(0, 180),
              },
              data: {
                type: 'OS_MESSENGER',
                threadId,
                messageId: msgId,
                kind,
                senderName: message.senderName,
                title: `${message.senderName} · ${formatMessengerKindLabel(kind)}`,
                body: text.slice(0, 180),
                ...(category ? { category } : {}),
                ...(message.context?.documentId ? { documentId: message.context.documentId } : {}),
                ...(message.context?.documentNumber ? { documentNumber: message.context.documentNumber } : {}),
                ...(message.context?.siteName ? { siteName: message.context.siteName } : {}),
              },
            });
            message.pushDelivery = {
              requested: true,
              attemptedTokens: uniqueTokens.length,
              sentCount: pushRes.successCount,
              failedCount: pushRes.failureCount,
            };
          } catch (pushErr) {
            console.warn('[os/messenger] FCM push failed (fail-soft):', pushErr);
            message.pushDelivery = {
              requested: true,
              attemptedTokens: uniqueTokens.length,
              sentCount: 0,
              failedCount: uniqueTokens.length,
              error: pushErr instanceof Error ? pushErr.message : 'Błąd wysyłki FCM',
            };
          }
        }
      }

      // Notatkę do JSON-a dokumentu i Księgi Budowy dopisujemy raz (dla pierwszej kopii z pełną listą odbiorców)
      if (
        idx === 0 &&
        body.linkToKnowledge &&
        message.context &&
        (message.context.documentId || message.context.siteName)
      ) {
        const msgForAudit: OsMessengerMessage =
          rawTargets.length > 1
            ? { ...message, recipientName: allRecipientNames.join(', ') }
            : message;
        message.knowledgeLink = await linkMessageToDocumentAndSite(msgForAudit);
      }

      await adminDb.collection(MESSAGES_COL).doc(msgId).set(message);
      sentMessages.push(message);
    }

    const primaryMessage = sentMessages[0];

    // Jeśli jeden z kierowników odpowiedział (`TEXT`) na pytanie (`DOC_QUESTION`),
    // zamknij wyłącznie otwarte `DOC_QUESTION` u pozostałych kierowników.
    // Prośby o podpis (`SIGN_REMINDER`) zamyka dopiero faktyczny podpis (`SIGN`) lub odrzucenie (`DISPUTE`)!
    if (
      kind === 'TEXT' &&
      primaryMessage.context?.documentId &&
      primaryMessage.senderUid &&
      existingDocSnap &&
      !existingDocSnap.empty
    ) {
      try {
        const sentIds = new Set(sentMessages.map((m) => m.id));
        const batch = adminDb.batch();
        let touched = 0;
        const resolvedOtherUids = new Set<string>();
        const resolvedMsgIds: string[] = [];
        let hasPendingSignReminder = false;

        for (const sDoc of existingDocSnap.docs) {
          if (sentIds.has(sDoc.id)) continue;
          const sData = sDoc.data() as OsMessengerMessage;
          if (sData.kind === 'SIGN_REMINDER' && !sData.resolvedAtIso) {
            hasPendingSignReminder = true;
          }
          if (sData.kind === 'DOC_QUESTION' && !sData.resolvedAtIso && sData.senderUid !== currentUserUid) {
            batch.set(
              sDoc.ref,
              {
                readAtIso: sData.readAtIso || nowIso,
                resolvedByUid: currentUserUid,
                resolvedByName: primaryMessage.senderName,
                resolvedAction: 'REPLIED',
                resolvedAtIso: nowIso,
              },
              { merge: true }
            );
            touched += 1;
            if (sData.recipientUid && sData.recipientUid !== currentUserUid) {
              resolvedOtherUids.add(sData.recipientUid);
              resolvedMsgIds.push(sDoc.id);
            }
          }
        }
        if (touched > 0) await batch.commit();

        if (resolvedOtherUids.size > 0 && !hasPendingSignReminder) {
          await cancelMessengerPushForRecipients({
            recipientUids: Array.from(resolvedOtherUids),
            documentId: primaryMessage.context.documentId,
            messageIds: resolvedMsgIds,
            reason: 'REPLIED',
            resolvedByName: primaryMessage.senderName,
          });
        }
      } catch (resolveErr) {
        console.warn('[API /api/fintable/os/messenger POST] sibling auto-resolve warning:', resolveErr);
      }
    }

    return NextResponse.json(
      { success: true, message: primaryMessage, messages: sentMessages },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/messenger POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się wysłać wiadomości.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
