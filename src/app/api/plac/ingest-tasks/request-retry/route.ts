// src/app/api/plac/ingest-tasks/request-retry/route.ts
//
// Przycisk Biura: „📲 Pobierz dane”.
// - Jeśli surowy plik dotarł już do Firebase Storage (`stagedFiles`): pobiera go ze Storage
//   i ponawia istniejący potok `/api/plac/ingest` lub `/api/plac/parse-receipt` (ZERO zmian w OCR/AI).
// - Jeśli plik fizycznie nie wyszedł z telefonu: wysyła wysoki priorytet FCM Data Push
//   (`PESAM_RETRY_INGEST_TASK`), który najpierw po cichu wybudza `MeldunekSyncWorker` w tle (Krok A),
//   a w razie blokady/braku sieci pokazuje kierowcy powiadomienie „Wyślij jeszcze raz” (Krok B).

import { NextResponse } from 'next/server';
import { adminDb, adminMessaging, adminStorage } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  getIngestTask,
  markIngestTaskAttemptError,
  recordPushRequestOnTask,
  sanitizeTaskId,
} from '@/lib/shared/ingest-tasks-server';
import { hasStagedCloudFiles } from '@/types/shared/ingestTask.types';
import { POST as ingestPost } from '@/app/api/plac/ingest/route';
import { POST as parseReceiptPost } from '@/app/api/plac/parse-receipt/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

interface StoredFcmToken {
  token: string;
  deviceModel?: string;
  updatedAtIso?: string;
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as { taskId?: string };
    const taskId = sanitizeTaskId(body.taskId || '');
    if (!taskId) {
      return NextResponse.json(
        { success: false, error: 'Wymagane pole taskId.' },
        { status: 400, headers: NO_STORE }
      );
    }

    const task = await getIngestTask(taskId);
    if (!task) {
      return NextResponse.json(
        { success: false, error: 'Nie znaleziono zadania.' },
        { status: 404, headers: NO_STORE }
      );
    }

    // Wyciągnij czytelną nazwę osoby z Biura wywołującej akcję
    let requestedByName = auth.actor.email || 'Biuro';
    if (auth.actor.uid) {
      const actorSnap = await adminDb.collection('users').doc(auth.actor.uid).get().catch(() => null);
      if (actorSnap?.exists) {
        const u = actorSnap.data() as Record<string, unknown>;
        const full = [
          typeof u.firstName === 'string' ? u.firstName.trim() : '',
          typeof u.lastName === 'string' ? u.lastName.trim() : '',
        ]
          .filter(Boolean)
          .join(' ');
        if (full) requestedByName = full;
      }
    }

    // ŚCIEŻKA A: Surowy plik już jest bezpiecznie w Firebase Storage (Storage-First) -> ponów OCR z chmury!
    if (hasStagedCloudFiles(task) && task.stagedFiles) {
      const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
      const bucket = adminStorage.bucket(bucketName);
      const fd = new FormData();
      fd.set('taskId', task.taskId);
      fd.set('reprocessTrigger', 'BIURO_CLOUD_REPROCESS');
      fd.set('previewOnly', 'false');
      if (task.siteId) fd.set('explicitSiteId', task.siteId);
      if (task.siteName) fd.set('explicitSiteName', task.siteName);
      if (task.eventDate) fd.set('explicitEventDate', task.eventDate);
      if (task.wzRef) fd.set('explicitWzRef', task.wzRef);
      if (task.driverSubmissionMode) fd.set('driverSubmissionMode', task.driverSubmissionMode);
      if (task.driverNoteComment) fd.set('driverNoteComment', task.driverNoteComment);
      if (task.submittedByUid) fd.set('submittedByUid', task.submittedByUid);
      fd.set('driverName', task.submittedByName || 'Kierowca');
      fd.set('explicitDocType', task.mode === 'WZ' ? 'WZ' : 'FAKTURA');

      let downloadedCount = 0;
      for (const sf of task.stagedFiles) {
        try {
          const [buf] = await bucket.file(sf.storagePath).download();
          const mime = sf.mimeType || 'image/jpeg';
          const blob = new Blob([new Uint8Array(buf)], { type: mime });
          const file = new File([blob], sf.fileName || 'scan.jpg', { type: mime });
          if (task.mode === 'PARAGON') {
            fd.set('image', file);
            if (task.siteId) fd.set('siteId', task.siteId);
            if (task.siteName) fd.set('siteName', task.siteName);
            if (task.eventDate) fd.set('eventDate', task.eventDate);
          } else {
            fd.append('files', file);
          }
          downloadedCount += 1;
        } catch (dlErr) {
          console.warn('[request-retry] Storage download warning:', dlErr);
        }
      }

      if (downloadedCount > 0) {
        const authHeader = req.headers.get('authorization') || '';
        const syntheticReq = new Request(
          task.mode === 'PARAGON'
            ? 'http://localhost/api/plac/parse-receipt'
            : 'http://localhost/api/plac/ingest',
          {
            method: 'POST',
            headers: authHeader ? { Authorization: authHeader } : undefined,
            body: fd,
          }
        );

        const res =
          task.mode === 'PARAGON'
            ? await parseReceiptPost(syntheticReq)
            : await ingestPost(syntheticReq);
        const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        const updatedTask = await getIngestTask(task.taskId);

        if (res.ok) {
          return NextResponse.json(
            {
              success: true,
              mode: 'CLOUD_REPROCESS',
              message: 'Plik był już w chmurze — przetworzono go ponownie bez budzenia telefonu.',
              task: updatedTask,
              result: json,
            },
            { headers: NO_STORE }
          );
        }

        await markIngestTaskAttemptError(task.taskId, {
          status: 'FAILED',
          trigger: 'BIURO_CLOUD_REPROCESS',
          stage: 'OCR_PIPELINE',
          httpStatus: res.status,
          errorMessage: String(json.error || `HTTP ${res.status} podczas ponowienia z chmury.`),
        });
        return NextResponse.json(
          {
            success: false,
            mode: 'CLOUD_REPROCESS',
            error: String(json.error || 'Ponowne przetwarzanie pliku z chmury nie powiodło się.'),
            task: await getIngestTask(task.taskId),
          },
          { status: 500, headers: NO_STORE }
        );
      }
    }

    // ŚCIEŻKA B: Brak pliku w chmurze (utknął na telefonie) -> wyślij FCM Push do telefonu kierowcy
    const targetUid = task.submittedByUid;
    if (!targetUid) {
      await recordPushRequestOnTask(
        task.taskId,
        requestedByName,
        0,
        'Brak przypisanego konta użytkownika (submittedByUid) do wysłania powiadomienia Push.'
      );
      return NextResponse.json(
        {
          success: false,
          mode: 'FCM_PUSH',
          sentCount: 0,
          error: 'Zadanie nie ma przypisanego konta użytkownika Android — nie można wysłać Push.',
          task: await getIngestTask(task.taskId),
        },
        { status: 400, headers: NO_STORE }
      );
    }

    const userSnap = await adminDb.collection('users').doc(targetUid).get().catch(() => null);
    const rawTokens = userSnap?.exists ? userSnap.data()?.fcmTokens : [];
    const tokensList: string[] = Array.isArray(rawTokens)
      ? Array.from(
          new Set(
            rawTokens
              .map((t) =>
                typeof t === 'string'
                  ? t.trim()
                  : t && typeof t === 'object' && typeof (t as StoredFcmToken).token === 'string'
                    ? (t as StoredFcmToken).token.trim()
                    : ''
              )
              .filter((s) => s.length >= 20)
          )
        )
      : [];

    if (tokensList.length === 0) {
      await recordPushRequestOnTask(
        task.taskId,
        requestedByName,
        0,
        'Telefon kierowcy nie zarejestrował jeszcze tokenu FCM Push (zaktualizuj aplikację PESAM PLAC).'
      );
      return NextResponse.json(
        {
          success: false,
          mode: 'FCM_PUSH',
          sentCount: 0,
          error:
            'Ten telefon nie ma jeszcze aktywnego tokenu Push (wymaga aktualizacji aplikacji PESAM PLAC).',
          task: await getIngestTask(task.taskId),
        },
        { status: 409, headers: NO_STORE }
      );
    }

    const sendRes = await adminMessaging.sendEachForMulticast({
      tokens: tokensList,
      data: {
        type: 'PESAM_RETRY_INGEST_TASK',
        taskId: task.taskId,
        siteName: String(task.siteName || 'Nieprzypisana'),
        docKind: String(task.mode || 'WZ'),
        requestedByName,
      },
      android: {
        priority: 'high',
        ttl: 3600 * 1000,
      },
    });

    const invalidTokens = new Set<string>();
    sendRes.responses.forEach((resp, idx) => {
      if (!resp.success) {
        const code = resp.error?.code || '';
        if (
          code.includes('registration-token-not-registered') ||
          code.includes('invalid-registration-token')
        ) {
          invalidTokens.add(tokensList[idx]);
        }
      }
    });

    if (invalidTokens.size > 0 && Array.isArray(rawTokens)) {
      const cleaned = rawTokens.filter((t) => {
        const tok =
          typeof t === 'string'
            ? t
            : t && typeof t === 'object'
              ? String((t as StoredFcmToken).token || '')
              : '';
        return !invalidTokens.has(tok);
      });
      await adminDb.collection('users').doc(targetUid).set({ fcmTokens: cleaned }, { merge: true }).catch(() => {});
    }

    const updatedTask = await recordPushRequestOnTask(
      task.taskId,
      requestedByName,
      sendRes.successCount,
      sendRes.successCount > 0
        ? undefined
        : 'Wszystkie tokeny Push urządzenia odrzuciły sygnał.'
    );

    return NextResponse.json(
      {
        success: sendRes.successCount > 0,
        mode: 'FCM_PUSH',
        sentCount: sendRes.successCount,
        invalidTokensRemoved: invalidTokens.size,
        message:
          sendRes.successCount > 0
            ? `Wysłano sygnał Push na ${sendRes.successCount} urządze${sendRes.successCount === 1 ? 'nie' : 'nia'} — telefon spróbuje pobrać plik w tle.`
            : 'Nie udało się dostarczyć sygnału Push na telefon kierowcy.',
        task: updatedTask,
      },
      { status: sendRes.successCount > 0 ? 200 : 502, headers: NO_STORE }
    );
  } catch (error) {
    console.error('[POST /api/plac/ingest-tasks/request-retry] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Błąd wywołania ponownego pobrania danych.',
      },
      { status: 500, headers: NO_STORE }
    );
  }
}
