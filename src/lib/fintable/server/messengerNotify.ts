// src/lib/fintable/server/messengerNotify.ts
//
// Wspólny helper serwerowy (fail-soft) do automatycznego powiadamiania przypisanego
// Kierownika Budowy / Księgowości przez OS Messenger oraz natywny push FCM (Android + Web).

import { adminDb, adminMessaging } from '@/lib/firebase/admin';
import {
  buildDocumentNoteAppendPayload,
  buildMessengerThreadId,
  formatMessengerCategoryLabel,
  formatMessengerKindLabel,
  resolveMessengerTaxonomyKey,
} from '@/lib/fintable/messengerHelpers';
import {
  appendSiteKnowledgeBlockInFirestore,
  refreshSiteDossierInFirestore,
} from '@/lib/fintable/server/siteDossierServer';
import type {
  DocumentMessengerNote,
  OsMessengerCategory,
  OsMessengerMessage,
  OsMessengerMessageKind,
} from '@/lib/fintable/types';

function extractFcmTokens(raw: unknown): Array<{ token: string; deviceId?: string }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ token: string; deviceId?: string }> = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim()) {
      out.push({ token: item.trim() });
    } else if (item && typeof item === 'object') {
      const obj = item as { token?: unknown; deviceId?: unknown };
      if (typeof obj.token === 'string' && obj.token.trim()) {
        out.push({
          token: obj.token.trim(),
          ...(typeof obj.deviceId === 'string' && obj.deviceId.trim()
            ? { deviceId: obj.deviceId.trim() }
            : {}),
        });
      }
    }
  }
  return out;
}

export interface NotifySiteManagersParams {
  siteId?: string | null;
  siteName?: string | null;
  documentId: string;
  documentNumber: string;
  documentType: string;
  supplierName?: string;
  senderUid?: string;
  senderName: string;
  senderRole: string;
  /** Opcjonalna lista UID ręcznie wybranych odbiorców (gdy budowa nie ma przypisanego kierownika). */
  targetRecipientUids?: string[];
  /** Opcjonalna dodatkowa wiadomość / prośba o wyjaśnienie pozycji wysłana w tej samej wiadomości. */
  customNote?: string;
  /** Opcjonalny typ wiadomości Messengera (domyślnie SIGN_REMINDER). */
  kind?: OsMessengerMessageKind;
  /** Opcjonalna kategoria sprawy (domyślnie MISSING_SIGNATURE). */
  category?: OsMessengerCategory;
  /** Czy powiadomić także nadawcę, jeśli jest kierownikiem / wybranym odbiorcą (domyślnie true). */
  includeSelf?: boolean;
}

export async function notifySiteManagersViaMessenger(
  params: NotifySiteManagersParams
): Promise<{ notifiedManagers: number; notifiedCount: number; pushSent: number }> {
  const result = { notifiedManagers: 0, notifiedCount: 0, pushSent: 0 };

  try {
    const manualUids = Array.isArray(params.targetRecipientUids)
      ? Array.from(new Set(params.targetRecipientUids.map((u) => String(u).trim()).filter(Boolean)))
      : [];

    let recipientDocs: FirebaseFirestore.DocumentSnapshot[] = [];
    const targetSiteName = String(params.siteName || '').trim();
    let targetSiteId = String(params.siteId || '').trim();

    if (manualUids.length > 0) {
      const snaps = await Promise.all(
        manualUids.slice(0, 10).map((uid) => adminDb.collection('users').doc(uid).get().catch(() => null))
      );
      recipientDocs = snaps.filter((s): s is FirebaseFirestore.DocumentSnapshot => Boolean(s?.exists));
    } else {
      if (!targetSiteId && targetSiteName && targetSiteName !== 'Nieprzypisana') {
        const siteSnap = await adminDb
          .collection('sites')
          .where('name', '==', targetSiteName)
          .limit(1)
          .get()
          .catch(() => null);
        if (siteSnap && !siteSnap.empty) {
          targetSiteId = siteSnap.docs[0].id;
        }
      }

      if (!targetSiteId) return result;

      const mgrSnap = await adminDb
        .collection('users')
        .where('managedSiteIds', 'array-contains', targetSiteId)
        .limit(8)
        .get()
        .catch(() => null);

      if (!mgrSnap || mgrSnap.empty) return result;
      recipientDocs = mgrSnap.docs;
    }

    if (recipientDocs.length === 0) return result;

    const effectiveSiteName =
      targetSiteName && targetSiteName !== 'Nieprzypisana' ? targetSiteName : targetSiteId || 'Budowa';
    const senderUid = String(params.senderUid || 'system').trim() || 'system';
    const includeSelf = params.includeSelf !== false;
    const docNum = String(params.documentNumber || params.documentId).trim();
    const docType = String(params.documentType || 'WZ').trim();
    const supplierSuffix = params.supplierName ? ` (${params.supplierName})` : '';
    const customNote = String(params.customNote || '').trim();
    const effectiveKind: OsMessengerMessageKind = params.kind || 'SIGN_REMINDER';
    const effectiveCategory: OsMessengerCategory = params.category || 'MISSING_SIGNATURE';
    const text =
      effectiveKind === 'DOC_QUESTION' && customNote
        ? `Pytanie do dokumentu ${docType} ${docNum}${supplierSuffix} (budowa ${effectiveSiteName}) od ${params.senderName}: ${customNote}`
        : customNote
          ? `Dokument ${docType} ${docNum}${supplierSuffix} dla budowy ${effectiveSiteName} (${params.senderName}) — proszę o sprawdzenie, podpis oraz wyjaśnienie: ${customNote}`
          : `Nowy dokument ${docType} ${docNum}${supplierSuffix} dla budowy ${effectiveSiteName} wgrany przez ${params.senderName} — proszę o sprawdzenie i podpis.`;
    const nowIso = new Date().toISOString();
    const broadcastGroupId = `bcast_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const filteredDocs = recipientDocs.filter((mDoc) => includeSelf || !senderUid || mDoc.id !== senderUid);
    if (filteredDocs.length === 0) return result;

    const resolvedTargets = filteredDocs.map((mDoc) => {
      const m = (mDoc.data() || {}) as Record<string, unknown>;
      const mFn = typeof m.firstName === 'string' ? m.firstName.trim() : '';
      const mLn = typeof m.lastName === 'string' ? m.lastName.trim() : '';
      const recipientName =
        [mFn, mLn].filter(Boolean).join(' ').trim() ||
        (typeof m.email === 'string' ? m.email.trim() : 'Kierownik Budowy');
      return {
        uid: mDoc.id,
        recipientName,
        tokens: extractFcmTokens(m.fcmTokens),
      };
    });
    const allRecipientNames = Array.from(new Set(resolvedTargets.map((t) => t.recipientName)));
    const participantUids = Array.from(new Set([senderUid, ...resolvedTargets.map((t) => t.uid)]));

    const sentRecipients: string[] = [];
    let firstMsgForAudit: OsMessengerMessage | null = null;

    for (const target of resolvedTargets) {
      const recipientUid = target.uid;
      const recipientName = target.recipientName;
      const recipientTokens = target.tokens;
      const threadId = buildMessengerThreadId(senderUid, recipientUid);
      const msgId = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      const message: OsMessengerMessage = {
        id: msgId,
        threadId,
        broadcastGroupId,
        participantUids,
        senderUid,
        senderName: params.senderName,
        senderRole: params.senderRole,
        recipientUid,
        recipientName,
        recipientNames: allRecipientNames,
        recipientRole: 'Kierownik',
        kind: effectiveKind,
        category: effectiveCategory,
        text,
        context: {
          siteName: effectiveSiteName,
          documentId: params.documentId,
          documentNumber: docNum,
          documentType: docType,
        },
        readAtIso: null,
        createdAtIso: nowIso,
      };

      const uniqueTokens = Array.from(new Set(recipientTokens.map((t) => t.token.trim())));
      if (uniqueTokens.length > 0) {
        try {
          const pushRes = await adminMessaging.sendEachForMulticast({
            tokens: uniqueTokens,
            notification: {
              title: `${params.senderName} · ${formatMessengerKindLabel(effectiveKind)}`,
              body: text.slice(0, 180),
            },
            data: {
              type: 'OS_MESSENGER',
              threadId,
              messageId: msgId,
              kind: effectiveKind,
              category: effectiveCategory,
              senderName: params.senderName,
              title: `${params.senderName} · ${formatMessengerKindLabel(effectiveKind)}`,
              body: text.slice(0, 180),
              documentId: params.documentId,
              documentNumber: docNum,
              siteName: effectiveSiteName,
            },
          });
          message.pushDelivery = {
            requested: true,
            attemptedTokens: uniqueTokens.length,
            sentCount: pushRes.successCount,
            failedCount: pushRes.failureCount,
          };
          result.pushSent += pushRes.successCount;
        } catch (pushErr) {
          console.warn('[messengerNotify] FCM push warning:', pushErr);
          message.pushDelivery = {
            requested: true,
            attemptedTokens: uniqueTokens.length,
            sentCount: 0,
            failedCount: uniqueTokens.length,
            error: pushErr instanceof Error ? pushErr.message : 'Błąd wysyłki FCM',
          };
        }
      }

      await adminDb.collection('os_messenger_messages').doc(msgId).set(message);
      sentRecipients.push(recipientName);
      if (!firstMsgForAudit) firstMsgForAudit = message;
      result.notifiedManagers += 1;
      result.notifiedCount += 1;
    }

    // Dopisanie notatki do JSON-a dokumentu (`notatkiKomunikatora`) oraz do Żywej Teczki / Księgi Budowy
    if (firstMsgForAudit && sentRecipients.length > 0) {
      const recipientsLabel = sentRecipients.join(', ');
      const auditMsg: OsMessengerMessage = {
        ...firstMsgForAudit,
        recipientName: recipientsLabel,
      };

      // 1. JSON dokumentu WZ / FV (`fintable_documents/{documentId}`)
      const safeDocId = String(params.documentId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      if (safeDocId) {
        try {
          const docRef = adminDb.collection('fintable_documents').doc(safeDocId);
          const snap = await docRef.get().catch(() => null);
          if (snap?.exists) {
            const data = snap.data() as {
              notatkiKomunikatora?: DocumentMessengerNote[];
              polaDodatkowe?: Record<string, string | number | boolean | null>;
            };
            const prevNotes = Array.isArray(data.notatkiKomunikatora) ? data.notatkiKomunikatora : [];
            const newNote = buildDocumentNoteAppendPayload(auditMsg);
            const nextNotes = [newNote, ...prevNotes.filter((n) => n.id !== newNote.id)].slice(0, 50);
            await docRef.set(
              {
                notatkiKomunikatora: nextNotes,
                polaDodatkowe: {
                  ...(data.polaDodatkowe ?? {}),
                  ostatniaNotatkaKomunikatora: `[${auditMsg.senderName}] ${auditMsg.text.slice(0, 140)}`,
                },
              },
              { merge: true }
            );
          }
        } catch (docErr) {
          console.warn('[messengerNotify] Document JSON note append warning:', docErr);
        }
      }

      // 2. Księga Budowy (Żywa Teczka JSON `site_dossiers` + Łańcuch Wiedzy SHA-256)
      if (effectiveSiteName && effectiveSiteName !== 'Nieprzypisana' && effectiveSiteName !== 'Budowa') {
        const taxonomyKey = resolveMessengerTaxonomyKey(effectiveKind, effectiveCategory);
        const kindLabel = formatMessengerKindLabel(effectiveKind);
        const categoryLabel = formatMessengerCategoryLabel(effectiveCategory);
        const categoryPrefix = categoryLabel ? ` [${categoryLabel}]` : '';
        const docRefLabel = docNum ? ` (${docNum})` : '';

        await appendSiteKnowledgeBlockInFirestore(effectiveSiteName, {
          timestampIso: nowIso,
          monthKey: nowIso.slice(0, 7),
          eventType: 'CUSTOM_ENTRY_ADDED',
          actor: params.senderName,
          summaryPl: `Messenger · ${kindLabel}${categoryPrefix}${docRefLabel} → ${recipientsLabel}: ${text.slice(0, 200)}`,
          refs: {
            taxonomyKey,
            ...(params.documentId ? { documentIds: [params.documentId] } : {}),
            ...(docNum ? { documentNumbers: [docNum] } : {}),
          },
          payload: {
            messengerMessageId: auditMsg.id,
            kind: effectiveKind,
            category: effectiveCategory,
            senderUid,
            recipients: sentRecipients,
          },
        }).catch(() => null);

        await refreshSiteDossierInFirestore(effectiveSiteName, {
          customEntry: {
            sectionKeyOrLabel: taxonomyKey,
            allowCreateNewSection: false,
            entry: {
              source: 'USER_MANUAL',
              title: `Messenger: ${kindLabel}${categoryPrefix}${docRefLabel}`,
              summary: `${params.senderName} → ${recipientsLabel}: ${text.slice(0, 500)}`,
              monthKey: nowIso.slice(0, 7),
              evidenceDocs: docNum ? [docNum] : undefined,
              createdBy: params.senderName,
            },
          },
        }).catch(() => {});
      }
    }
  } catch (err) {
    console.warn('[messengerNotify] notifySiteManagers fail-soft warning:', err);
  }

  return result;
}

export interface NotifyDraftTemplateParams {
  templateId: string;
  templateName: string;
  documentType: string;
  supplierName: string;
  schemaVersion: number;
  documentId?: string;
  documentNumber?: string;
  reason?: string;
  senderUid?: string;
  senderName: string;
  senderRole: string;
  includeSelf?: boolean;
}

export async function notifyAccountantsNewDraftTemplateViaMessenger(
  params: NotifyDraftTemplateParams
): Promise<{ notifiedCount: number; pushSent: number }> {
  const result = { notifiedCount: 0, pushSent: 0 };

  try {
    const usersSnap = await adminDb.collection('users').limit(100).get().catch(() => null);
    if (!usersSnap || usersSnap.empty) return result;

    const senderUid = String(params.senderUid || 'system').trim() || 'system';
    const includeSelf = params.includeSelf !== false;
    const roleMatchRe = /biuro|ksi[eę]gow|admin|szef|dyrektor/i;
    const recipients = usersSnap.docs
      .filter((d) => {
        if (!includeSelf && d.id === senderUid) return false;
        const data = d.data() as Record<string, unknown>;
        const roleCombined = [data.role, data.roleId, data.roleName]
          .filter((v): v is string => typeof v === 'string')
          .join(' ');
        return roleMatchRe.test(roleCombined);
      })
      .slice(0, 12);

    if (recipients.length === 0) return result;

    const nowIso = new Date().toISOString();
    const reasonSuffix = params.reason ? ` Powód: ${params.reason}.` : '';
    const docSuffix = params.documentNumber ? ` (dok. ${params.documentNumber})` : '';
    const text = `Nowy wzorzec DRAFT „${params.templateName}” v${params.schemaVersion} dla ${params.supplierName} (${params.documentType})${docSuffix} wymaga zatwierdzenia w zakładce Wzorce.${reasonSuffix}`;

    for (const uDoc of recipients) {
      const recipientUid = uDoc.id;
      const u = uDoc.data() as Record<string, unknown>;
      const uFn = typeof u.firstName === 'string' ? u.firstName.trim() : '';
      const uLn = typeof u.lastName === 'string' ? u.lastName.trim() : '';
      const recipientName =
        [uFn, uLn].filter(Boolean).join(' ').trim() ||
        (typeof u.email === 'string' ? u.email.trim() : 'Księgowość / Biuro');
      const recipientTokens = extractFcmTokens(u.fcmTokens);
      const threadId = buildMessengerThreadId(senderUid, recipientUid);
      const msgId = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      const message: OsMessengerMessage = {
        id: msgId,
        threadId,
        senderUid,
        senderName: params.senderName,
        senderRole: params.senderRole,
        recipientUid,
        recipientName,
        recipientRole: 'Biuro',
        kind: 'DOC_QUESTION',
        category: 'GENERAL_NOTE',
        text,
        context: {
          ...(params.documentId ? { documentId: params.documentId } : {}),
          ...(params.documentNumber ? { documentNumber: params.documentNumber } : {}),
          documentType: params.documentType,
        },
        readAtIso: null,
        createdAtIso: nowIso,
      };

      const uniqueTokens = Array.from(new Set(recipientTokens.map((t) => t.token.trim())));
      if (uniqueTokens.length > 0) {
        try {
          const pushRes = await adminMessaging.sendEachForMulticast({
            tokens: uniqueTokens,
            notification: {
              title: `${params.senderName} · Nowy wzorzec DRAFT`,
              body: text.slice(0, 180),
            },
            data: {
              type: 'OS_MESSENGER',
              threadId,
              messageId: msgId,
              kind: 'DOC_QUESTION',
              category: 'GENERAL_NOTE',
              senderName: params.senderName,
              title: `${params.senderName} · Nowy wzorzec DRAFT`,
              body: text.slice(0, 180),
              ...(params.documentId ? { documentId: params.documentId } : {}),
              ...(params.documentNumber ? { documentNumber: params.documentNumber } : {}),
            },
          });
          message.pushDelivery = {
            requested: true,
            attemptedTokens: uniqueTokens.length,
            sentCount: pushRes.successCount,
            failedCount: pushRes.failureCount,
          };
          result.pushSent += pushRes.successCount;
        } catch (pushErr) {
          console.warn('[messengerNotify] draft template FCM push warning:', pushErr);
          message.pushDelivery = {
            requested: true,
            attemptedTokens: uniqueTokens.length,
            sentCount: 0,
            failedCount: uniqueTokens.length,
            error: pushErr instanceof Error ? pushErr.message : 'Błąd wysyłki FCM',
          };
        }
      }

      await adminDb.collection('os_messenger_messages').doc(msgId).set(message);
      result.notifiedCount += 1;
    }
  } catch (err) {
    console.warn('[messengerNotify] notifyAccountantsNewDraftTemplate fail-soft warning:', err);
  }

  return result;
}

export interface NotifyDuplicateDocumentParams {
  existingDocumentId: string;
  documentNumber: string;
  documentType: string;
  supplierName: string;
  siteName?: string;
  totalGross?: number | null;
  senderUid?: string;
  senderName: string;
  senderRole: string;
  sourceChannel?: string; // e.g. 'Android' | 'WWW'
  includeSelf?: boolean;
}

/**
 * Powiadamia WSZYSTKIE księgowe / osoby z rolą Biuro / Admin / Szef / Dyrektor o wykrytym duplikacie dokumentu.
 * Każda wiadomość otrzymuje wspólny klucz `context.duplicateConflictKey`, dzięki czemu po rozwiązaniu
 * sprawy przez dowolną z nich, `resolveDuplicateAlertsViaMessenger()` usuwa wiadomość u pozostałych.
 */
export async function notifyAccountantsDuplicateViaMessenger(
  params: NotifyDuplicateDocumentParams
): Promise<{ notifiedCount: number; pushSent: number; duplicateConflictKey: string }> {
  const duplicateConflictKey = `dup::${params.existingDocumentId}`;
  const result = { notifiedCount: 0, pushSent: 0, duplicateConflictKey };

  try {
    const usersSnap = await adminDb.collection('users').limit(100).get().catch(() => null);
    if (!usersSnap || usersSnap.empty) return result;

    const senderUid = String(params.senderUid || 'system').trim() || 'system';
    const includeSelf = params.includeSelf !== false;
    const roleMatchRe = /biuro|ksi[eę]gow|admin|szef|dyrektor/i;
    const recipients = usersSnap.docs
      .filter((d) => {
        if (!includeSelf && d.id === senderUid) return false;
        const data = d.data() as Record<string, unknown>;
        const roleCombined = [data.role, data.roleId, data.roleName]
          .filter((v): v is string => typeof v === 'string')
          .join(' ');
        return roleMatchRe.test(roleCombined);
      })
      .slice(0, 12);

    if (recipients.length === 0) return result;

    const nowIso = new Date().toISOString();
    const channelLabel = params.sourceChannel ? ` (${params.sourceChannel})` : '';
    const siteLabel = params.siteName ? ` · Budowa: ${params.siteName}` : '';
    const grossLabel =
      typeof params.totalGross === 'number' && Number.isFinite(params.totalGross)
        ? ` · ${params.totalGross.toLocaleString('pl-PL', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })} zł brutto`
        : '';
    const text = `Duplikat dokumentu ${params.documentNumber} (${params.documentType}) od ${params.supplierName}${siteLabel}${grossLabel}. Wgrane przez: ${params.senderName}${channelLabel}. Otwórz, aby porównać z oryginałem i zdecydować (Odrzuć / Nadpisz).`;

    for (const uDoc of recipients) {
      const recipientUid = uDoc.id;
      const u = uDoc.data() as Record<string, unknown>;
      const uFn = typeof u.firstName === 'string' ? u.firstName.trim() : '';
      const uLn = typeof u.lastName === 'string' ? u.lastName.trim() : '';
      const recipientName =
        [uFn, uLn].filter(Boolean).join(' ').trim() ||
        (typeof u.email === 'string' ? u.email.trim() : 'Księgowość / Biuro');
      const recipientTokens = extractFcmTokens(u.fcmTokens);
      const threadId = buildMessengerThreadId(senderUid, recipientUid);
      const msgId = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      const message: OsMessengerMessage = {
        id: msgId,
        threadId,
        senderUid,
        senderName: params.senderName,
        senderRole: params.senderRole,
        recipientUid,
        recipientName,
        recipientRole: 'Biuro',
        kind: 'DOC_QUESTION',
        category: 'GENERAL_NOTE',
        text,
        context: {
          documentId: params.existingDocumentId,
          documentNumber: params.documentNumber,
          documentType: params.documentType,
          ...(params.siteName ? { siteName: params.siteName } : {}),
          duplicateConflictKey,
        },
        readAtIso: null,
        createdAtIso: nowIso,
      };

      const uniqueTokens = Array.from(new Set(recipientTokens.map((t) => t.token.trim())));
      if (uniqueTokens.length > 0) {
        try {
          const pushRes = await adminMessaging.sendEachForMulticast({
            tokens: uniqueTokens,
            notification: {
              title: `Duplikat: ${params.documentNumber}`,
              body: text.slice(0, 180),
            },
            data: {
              type: 'OS_MESSENGER',
              threadId,
              messageId: msgId,
              kind: 'DOC_QUESTION',
              category: 'GENERAL_NOTE',
              duplicateConflictKey,
              documentId: params.existingDocumentId,
              documentNumber: params.documentNumber,
              title: `Duplikat: ${params.documentNumber}`,
              body: text.slice(0, 180),
            },
          });
          message.pushDelivery = {
            requested: true,
            attemptedTokens: uniqueTokens.length,
            sentCount: pushRes.successCount,
            failedCount: pushRes.failureCount,
          };
          result.pushSent += pushRes.successCount;
        } catch (pushErr) {
          console.warn('[messengerNotify] duplicate FCM push warning:', pushErr);
        }
      }

      await adminDb.collection('os_messenger_messages').doc(msgId).set(message);
      result.notifiedCount += 1;
    }
  } catch (err) {
    console.warn('[messengerNotify] notifyAccountantsDuplicate fail-soft warning:', err);
  }

  return result;
}

/**
 * Usuwa wszystkie powiadomienia o duplikacie dla danego dokumentu u wszystkich księgowych
 * w momencie, gdy dowolna z nich zamknie temat (odrzuci lub nadpisze duplikat).
 */
export async function resolveDuplicateAlertsViaMessenger(
  existingDocumentId: string
): Promise<{ deletedCount: number }> {
  const key = `dup::${existingDocumentId}`;
  try {
    const snap = await adminDb
      .collection('os_messenger_messages')
      .where('context.duplicateConflictKey', '==', key)
      .limit(50)
      .get()
      .catch(() => null);
    if (!snap || snap.empty) return { deletedCount: 0 };

    const batch = adminDb.batch();
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
    return { deletedCount: snap.size };
  } catch (err) {
    console.warn('[messengerNotify] resolveDuplicateAlerts fail-soft warning:', err);
    return { deletedCount: 0 };
  }
}

export interface NotifySiteAliasProposalParams {
  targetSiteId: string;
  targetSiteName: string;
  proposedAlias: string;
  aiSuggestedSiteId?: string;
  aiSuggestedSiteName?: string;
  documentId?: string;
  documentNumber?: string;
  documentType?: string;
  supplierName?: string;
  senderUid?: string;
  senderName: string;
  senderRole: string;
  sourceChannel?: 'Android' | 'WWW';
  includeSelf?: boolean;
}

/**
 * Powiadamia Księgowość / Biuro / Admina na OS Messenger o nowej nazwie/adresie budowy (propozycji aliasu)
 * wykrytym na dokumencie wgranym przez Kierownika budowy lub Kierowcę (Android lub WWW).
 */
export async function notifyAccountantsSiteAliasViaMessenger(
  params: NotifySiteAliasProposalParams
): Promise<{ notifiedCount: number; pushSent: number; proposalKey: string; skippedDuplicate?: boolean }> {
  const cleanAlias = String(params.proposedAlias || '').trim().slice(0, 120);
  const proposalKey = `alias::${params.targetSiteId}::${cleanAlias.toLowerCase()}`;
  const result = { notifiedCount: 0, pushSent: 0, proposalKey, skippedDuplicate: false };
  if (!params.targetSiteId || !cleanAlias) return result;

  try {
    // Deduplikacja: jeśli otwarte zapytanie o ten sam alias dla tej samej budowy już istnieje, nie spamujemy Księgowości
    const existingSnap = await adminDb
      .collection('os_messenger_messages')
      .where('context.siteAliasProposal.proposalKey', '==', proposalKey)
      .limit(1)
      .get()
      .catch(() => null);
    if (existingSnap && !existingSnap.empty) {
      result.skippedDuplicate = true;
      return result;
    }

    const usersSnap = await adminDb.collection('users').limit(100).get().catch(() => null);
    if (!usersSnap || usersSnap.empty) return result;

    const senderUid = String(params.senderUid || 'system').trim() || 'system';
    const includeSelf = params.includeSelf !== false;
    const roleMatchRe = /biuro|ksi[eę]gow|admin|szef|dyrektor/i;
    const recipients = usersSnap.docs
      .filter((d) => {
        if (!includeSelf && d.id === senderUid) return false;
        const data = d.data() as Record<string, unknown>;
        const roleCombined = [data.role, data.roleId, data.roleName]
          .filter((v): v is string => typeof v === 'string')
          .join(' ');
        return roleMatchRe.test(roleCombined);
      })
      .slice(0, 12);

    if (recipients.length === 0) return result;

    const nowIso = new Date().toISOString();
    const channelLabel = params.sourceChannel ? ` (${params.sourceChannel})` : '';
    const docLabel = params.documentNumber ? ` ${params.documentNumber}` : '';
    const supplierLabel = params.supplierName ? ` (${params.supplierName})` : '';
    const conflictNote =
      params.aiSuggestedSiteName &&
      params.aiSuggestedSiteName.toLowerCase() !== params.targetSiteName.toLowerCase()
        ? ` Uwaga: AI skojarzyło tę nazwę z budową „${params.aiSuggestedSiteName}”.`
        : '';
    const text = `Nowy alias budowy: na dokumencie${docLabel}${supplierLabel} przypisanym przez ${params.senderName}${channelLabel} do budowy „${params.targetSiteName}” wykryto nazwę/adres „${cleanAlias}”.${conflictNote} Czy dopisać „${cleanAlias}” jako alias budowy „${params.targetSiteName}”?`;

    for (const uDoc of recipients) {
      const recipientUid = uDoc.id;
      const u = uDoc.data() as Record<string, unknown>;
      const uFn = typeof u.firstName === 'string' ? u.firstName.trim() : '';
      const uLn = typeof u.lastName === 'string' ? u.lastName.trim() : '';
      const recipientName =
        [uFn, uLn].filter(Boolean).join(' ').trim() ||
        (typeof u.email === 'string' ? u.email.trim() : 'Księgowość / Biuro');
      const recipientTokens = extractFcmTokens(u.fcmTokens);
      const threadId = buildMessengerThreadId(senderUid, recipientUid);
      const msgId = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      const message: OsMessengerMessage = {
        id: msgId,
        threadId,
        senderUid,
        senderName: params.senderName,
        senderRole: params.senderRole,
        recipientUid,
        recipientName,
        recipientRole: 'Biuro',
        kind: 'DOC_QUESTION',
        category: 'SITE_ASSIGNMENT',
        text,
        context: {
          siteName: params.targetSiteName,
          ...(params.documentId ? { documentId: params.documentId } : {}),
          ...(params.documentNumber ? { documentNumber: params.documentNumber } : {}),
          ...(params.documentType ? { documentType: params.documentType } : {}),
          siteAliasProposal: {
            proposalKey,
            targetSiteId: params.targetSiteId,
            targetSiteName: params.targetSiteName,
            proposedAlias: cleanAlias,
            ...(params.aiSuggestedSiteId ? { aiSuggestedSiteId: params.aiSuggestedSiteId } : {}),
            ...(params.aiSuggestedSiteName ? { aiSuggestedSiteName: params.aiSuggestedSiteName } : {}),
          },
        },
        readAtIso: null,
        createdAtIso: nowIso,
      };

      const uniqueTokens = Array.from(new Set(recipientTokens.map((t) => t.token.trim())));
      if (uniqueTokens.length > 0) {
        try {
          const pushRes = await adminMessaging.sendEachForMulticast({
            tokens: uniqueTokens,
            notification: {
              title: `Nowy alias budowy: ${params.targetSiteName}`,
              body: text.slice(0, 180),
            },
            data: {
              type: 'OS_MESSENGER',
              threadId,
              messageId: msgId,
              kind: 'DOC_QUESTION',
              category: 'SITE_ASSIGNMENT',
              proposalKey,
              title: `Nowy alias budowy: ${params.targetSiteName}`,
              body: text.slice(0, 180),
              ...(params.documentId ? { documentId: params.documentId } : {}),
              ...(params.documentNumber ? { documentNumber: params.documentNumber } : {}),
            },
          });
          message.pushDelivery = {
            requested: true,
            attemptedTokens: uniqueTokens.length,
            sentCount: pushRes.successCount,
            failedCount: pushRes.failureCount,
          };
          result.pushSent += pushRes.successCount;
        } catch (pushErr) {
          console.warn('[messengerNotify] site alias FCM push warning:', pushErr);
        }
      }

      await adminDb.collection('os_messenger_messages').doc(msgId).set(message);
      result.notifiedCount += 1;
    }
  } catch (err) {
    console.warn('[messengerNotify] notifyAccountantsSiteAlias fail-soft warning:', err);
  }

  return result;
}

/**
 * Usuwa powiadomienia o propozycji aliasu budowy u wszystkich księgowych
 * w momencie, gdy dowolna z nich podejmie decyzję (Dopisz / Odrzuć).
 */
export async function resolveSiteAliasAlertsViaMessenger(
  proposalKey: string
): Promise<{ deletedCount: number }> {
  try {
    const snap = await adminDb
      .collection('os_messenger_messages')
      .where('context.siteAliasProposal.proposalKey', '==', proposalKey)
      .limit(50)
      .get()
      .catch(() => null);
    if (!snap || snap.empty) return { deletedCount: 0 };

    const batch = adminDb.batch();
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
    return { deletedCount: snap.size };
  } catch (err) {
    console.warn('[messengerNotify] resolveSiteAliasAlerts fail-soft warning:', err);
    return { deletedCount: 0 };
  }
}

export interface CancelMessengerPushParams {
  recipientUids: string[];
  documentId: string;
  messageIds?: string[];
  reason?: 'SIGNED' | 'DISPUTED' | 'REPLIED' | 'RESOLVED';
  resolvedByName?: string;
}

/**
 * Wysyła cichy sygnał FCM (wyłącznie payload `data`, BEZ `notification`),
 * dzięki któremu aplikacja Android zdejmuje nieaktualne powiadomienie z paska
 * drugiego kierownika, gdy pierwszy podpisał / załatwił sprawę.
 */
export async function cancelMessengerPushForRecipients(
  params: CancelMessengerPushParams
): Promise<{ attemptedUsers: number; sentCount: number }> {
  const uniqueUids = Array.from(
    new Set(
      (params.recipientUids || [])
        .map((u) => String(u || '').trim())
        .filter((u) => u && u !== 'system')
    )
  ).slice(0, 15);

  const result = { attemptedUsers: uniqueUids.length, sentCount: 0 };
  if (uniqueUids.length === 0 || !params.documentId) return result;

  try {
    const userSnaps = await Promise.all(
      uniqueUids.map((uid) => adminDb.collection('users').doc(uid).get().catch(() => null))
    );
    const allTokens = new Set<string>();
    for (const snap of userSnaps) {
      if (!snap?.exists) continue;
      const data = (snap.data() || {}) as Record<string, unknown>;
      for (const tok of extractFcmTokens(data.fcmTokens)) {
        if (tok.token.trim().length >= 20) allTokens.add(tok.token.trim());
      }
    }
    const tokens = Array.from(allTokens);
    if (tokens.length === 0) return result;

    const pushRes = await adminMessaging.sendEachForMulticast({
      tokens,
      data: {
        type: 'OS_MESSENGER_CANCEL',
        documentId: String(params.documentId),
        messageIds: (params.messageIds ?? []).slice(0, 20).join(','),
        reason: String(params.reason || 'RESOLVED'),
        ...(params.resolvedByName ? { resolvedByName: String(params.resolvedByName) } : {}),
      },
    });
    result.sentCount = pushRes.successCount;
  } catch (err) {
    console.warn('[messengerNotify] cancelMessengerPushForRecipients fail-soft warning:', err);
  }

  return result;
}
