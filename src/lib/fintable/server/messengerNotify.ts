// src/lib/fintable/server/messengerNotify.ts
//
// WspÄ‚Ĺ‚lny helper serwerowy (fail-soft) do automatycznego powiadamiania przypisanego
// Kierownika Budowy przez Messenger (`os_messenger_messages`) + Push FCM (`type: 'OS_MESSENGER'`),
// gdy kierowca lub Biuro wgra dokument wymagajĂ„â€¦cy podpisu cyfrowego.

import { adminDb, adminMessaging } from '@/lib/firebase/admin';
import {
  buildMessengerThreadId,
  formatMessengerKindLabel,
} from '@/lib/fintable/messengerHelpers';
import type { OsMessengerMessage } from '@/lib/fintable/types';

interface StoredFcmToken {
  token: string;
  deviceModel?: string;
}

function extractFcmTokens(raw: unknown): StoredFcmToken[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (t): t is StoredFcmToken =>
      Boolean(
        t &&
          typeof t === 'object' &&
          typeof (t as StoredFcmToken).token === 'string' &&
          (t as StoredFcmToken).token.trim().length >= 20
      )
  );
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
}

export async function notifySiteManagersViaMessenger(
  params: NotifySiteManagersParams
): Promise<{ notifiedManagers: number; pushSent: number }> {
  const result = { notifiedManagers: 0, pushSent: 0 };

  try {
    let targetSiteId = String(params.siteId || '').trim();
    const targetSiteName = String(params.siteName || '').trim();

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
      .limit(5)
      .get()
      .catch(() => null);

    if (!mgrSnap || mgrSnap.empty) return result;

    const effectiveSiteName =
      targetSiteName && targetSiteName !== 'Nieprzypisana' ? targetSiteName : targetSiteId;
    const senderUid = String(params.senderUid || 'system').trim() || 'system';
    const docNum = String(params.documentNumber || params.documentId).trim();
    const docType = String(params.documentType || 'WZ').trim();
    const supplierSuffix = params.supplierName ? ` (${params.supplierName})` : '';
    const text = `Nowy dokument ${docType} ${docNum}${supplierSuffix} dla budowy ${effectiveSiteName} wgrany przez ${params.senderName} Ă˘â‚¬â€ť proszĂ„â„˘ o sprawdzenie i podpis.`;
    const nowIso = new Date().toISOString();

    for (const mDoc of mgrSnap.docs) {
      const recipientUid = mDoc.id;
      if (senderUid && recipientUid === senderUid) continue;

      const m = mDoc.data() as Record<string, unknown>;
      const mFn = typeof m.firstName === 'string' ? m.firstName.trim() : '';
      const mLn = typeof m.lastName === 'string' ? m.lastName.trim() : '';
      const recipientName =
        [mFn, mLn].filter(Boolean).join(' ').trim() ||
        (typeof m.email === 'string' ? m.email.trim() : 'Kierownik Budowy');
      const recipientTokens = extractFcmTokens(m.fcmTokens);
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
        recipientRole: 'Kierownik',
        kind: 'SIGN_REMINDER',
        category: 'MISSING_SIGNATURE',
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
              title: `${params.senderName} Ă‚Â· ${formatMessengerKindLabel('SIGN_REMINDER')}`,
              body: text.slice(0, 180),
            },
            data: {
              type: 'OS_MESSENGER',
              threadId,
              messageId: msgId,
              kind: 'SIGN_REMINDER',
              category: 'MISSING_SIGNATURE',
              senderName: params.senderName,
              title: `${params.senderName} Ă‚Â· ${formatMessengerKindLabel('SIGN_REMINDER')}`,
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
            error: pushErr instanceof Error ? pushErr.message : 'BÄąâ€šĂ„â€¦d wysyÄąâ€ški FCM',
          };
        }
      } else {
        message.pushDelivery = {
          requested: true,
          attemptedTokens: 0,
          sentCount: 0,
          failedCount: 0,
          error: 'Odbiorca nie ma aktywnego tokenu aplikacji mobilnej.',
        };
      }

      await adminDb.collection('os_messenger_messages').doc(msgId).set(message);
      result.notifiedManagers += 1;
    }
  } catch (err) {
    console.warn('[messengerNotify] fail-soft warning:', err);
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
}

export async function notifyAccountantsNewDraftTemplateViaMessenger(
  params: NotifyDraftTemplateParams
): Promise<{ notifiedCount: number; pushSent: number }> {
  const result = { notifiedCount: 0, pushSent: 0 };

  try {
    const usersSnap = await adminDb.collection('users').limit(100).get().catch(() => null);
    if (!usersSnap || usersSnap.empty) return result;

    const senderUid = String(params.senderUid || 'system').trim() || 'system';
    const roleMatchRe = /biuro|ksi[eĂ„â„˘]gow|admin|szef/i;
    const recipients = usersSnap.docs
      .filter((d) => {
        if (d.id === senderUid) return false;
        const data = d.data() as Record<string, unknown>;
        const roleCombined = [data.role, data.roleId, data.roleName]
          .filter((v): v is string => typeof v === 'string')
          .join(' ');
        return roleMatchRe.test(roleCombined);
      })
      .slice(0, 5);

    if (recipients.length === 0) return result;

    const nowIso = new Date().toISOString();
    const reasonSuffix = params.reason ? ` PowÄ‚Ĺ‚d: ${params.reason}.` : '';
    const docSuffix = params.documentNumber ? ` (dok. ${params.documentNumber})` : '';
    const text = `Nowy wzorzec DRAFT Ă˘â‚¬Ĺľ${params.templateName}Ă˘â‚¬ĹĄ v${params.schemaVersion} dla ${params.supplierName} (${params.documentType})${docSuffix} wymaga zatwierdzenia w zakÄąâ€šadce Wzorce.${reasonSuffix}`;

    for (const uDoc of recipients) {
      const recipientUid = uDoc.id;
      const u = uDoc.data() as Record<string, unknown>;
      const uFn = typeof u.firstName === 'string' ? u.firstName.trim() : '';
      const uLn = typeof u.lastName === 'string' ? u.lastName.trim() : '';
      const recipientName =
        [uFn, uLn].filter(Boolean).join(' ').trim() ||
        (typeof u.email === 'string' ? u.email.trim() : 'KsiĂ„â„˘gowoÄąâ€şĂ„â€ˇ / Biuro');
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
              title: `${params.senderName} Ă‚Â· Nowy wzorzec DRAFT`,
              body: text.slice(0, 180),
            },
            data: {
              type: 'OS_MESSENGER',
              threadId,
              messageId: msgId,
              kind: 'DOC_QUESTION',
              category: 'GENERAL_NOTE',
              senderName: params.senderName,
              title: `${params.senderName} Ă‚Â· Nowy wzorzec DRAFT`,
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
            error: pushErr instanceof Error ? pushErr.message : 'BÄąâ€šĂ„â€¦d wysyÄąâ€ški FCM',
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
}

/**
 * Powiadamia WSZYSTKIE ksiĂ„â„˘gowe / osoby z rolĂ„â€¦ Biuro / Admin / Szef o wykrytym duplikacie dokumentu.
 * KaÄąÄ˝da wiadomoÄąâ€şĂ„â€ˇ otrzymuje wspÄ‚Ĺ‚lny klucz `context.duplicateConflictKey`, dziĂ„â„˘ki czemu po rozwiĂ„â€¦zaniu
 * sprawy przez dowolnĂ„â€¦ z nich, `resolveDuplicateAlertsViaMessenger()` usuwa wiadomoÄąâ€şĂ„â€ˇ u pozostaÄąâ€šych.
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
    const roleMatchRe = /biuro|ksi[eĂ„â„˘]gow|admin|szef/i;
    const recipients = usersSnap.docs
      .filter((d) => {
        if (d.id === senderUid) return false;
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
    const siteLabel = params.siteName ? ` Ă‚Â· Budowa: ${params.siteName}` : '';
    const grossLabel =
      typeof params.totalGross === 'number' && Number.isFinite(params.totalGross)
        ? ` Ă‚Â· ${params.totalGross.toLocaleString('pl-PL', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })} zÄąâ€š brutto`
        : '';
    const text = `Duplikat dokumentu ${params.documentNumber} (${params.documentType}) od ${params.supplierName}${siteLabel}${grossLabel}. Wgrane przez: ${params.senderName}${channelLabel}. OtwÄ‚Ĺ‚rz, aby porÄ‚Ĺ‚wnaĂ„â€ˇ z oryginaÄąâ€šem i zdecydowaĂ„â€ˇ (OdrzuĂ„â€ˇ / Nadpisz).`;

    for (const uDoc of recipients) {
      const recipientUid = uDoc.id;
      const u = uDoc.data() as Record<string, unknown>;
      const uFn = typeof u.firstName === 'string' ? u.firstName.trim() : '';
      const uLn = typeof u.lastName === 'string' ? u.lastName.trim() : '';
      const recipientName =
        [uFn, uLn].filter(Boolean).join(' ').trim() ||
        (typeof u.email === 'string' ? u.email.trim() : 'KsiĂ„â„˘gowoÄąâ€şĂ„â€ˇ / Biuro');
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
 * Usuwa wszystkie powiadomienia o duplikacie dla danego dokumentu u wszystkich ksiĂ„â„˘gowych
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

