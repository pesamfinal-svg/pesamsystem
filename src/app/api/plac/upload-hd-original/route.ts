// src/app/api/plac/upload-hd-original/route.ts
//
// Endpoint odbioru pełnych Oryginałów HD (100% rozdzielczości) z kolejki `pending_hd_uploads`
// na telefonie kierowcy (`/plac/meldunek`).
// GWARANCJA: Zwraca `confirmed_saved: true` WYŁĄCZNIE po fizycznym zapisaniu pliku na Google Drive
// (lub w Firebase Storage jako zapasowe archiwum HD), dzięki czemu telefon nigdy nie skasuje
// lokalnej kopii z bazy Dexie w razie zerwania LTE.

import { NextResponse } from 'next/server';
import { adminDb, adminStorage } from '@/lib/firebase/admin';
import { uploadHdOriginalToGoogleDrive } from '@/lib/shared/google-drive-storage';
import { mergeImagesToPdfBuffer } from '@/lib/pdf/pdf-page-splitter';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const formData = await req.formData();
    const files = formData.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length === 0) {
      return NextResponse.json(
        { success: false, confirmed_saved: false, error: 'Brak plików HD w żądaniu.' },
        { status: 400 }
      );
    }

    const docType = String(formData.get('docType') || 'WZ').trim();
    const docNumber = String(formData.get('docNumber') || '').trim();
    const reconciliationId = String(formData.get('reconciliationId') || '').trim();
    const eventDate = String(formData.get('eventDate') || '').trim();
    const submittedByUid = String(formData.get('submittedByUid') || auth.actor.uid || '').trim();

    let uploadBuffer: Buffer;
    let uploadMime: string;
    let ext: string;

    if (files.length > 1) {
      const imgBuffers = await Promise.all(
        files.map(async f => ({
          buffer: Buffer.from(await f.arrayBuffer()),
          mimeType: f.type || 'image/jpeg',
        }))
      );
      uploadBuffer = await mergeImagesToPdfBuffer(imgBuffers);
      uploadMime = 'application/pdf';
      ext = 'pdf';
    } else {
      const f = files[0];
      uploadBuffer = Buffer.from(await f.arrayBuffer());
      uploadMime = f.type || 'image/jpeg';
      ext = uploadMime === 'application/pdf' ? 'pdf' : uploadMime === 'image/png' ? 'png' : 'jpg';
    }

    const yyyyMm = /^\d{4}-\d{2}/.test(eventDate) ? eventDate.slice(0, 7) : new Date().toISOString().slice(0, 7);
    const cleanRef = (docNumber || reconciliationId || `WZ_${Date.now()}`).replace(/[^A-Za-z0-9]/g, '_');
    const fileName = `${docType === 'FAKTURA' ? 'FV' : 'WZ'}_${cleanRef}_HD.${ext}`;

    // 1. Zapis na zwykły Google Drive (gdy podpięty)
    let driveFileId: string | null = null;
    let driveWebViewLink: string | null = null;
    let driveError: string | null = null;
    try {
      const driveRes = await uploadHdOriginalToGoogleDrive({
        buffer: uploadBuffer,
        fileName,
        mimeType: uploadMime,
        docType,
        yyyyMm,
      });
      if (driveRes) {
        driveFileId = driveRes.driveFileId;
        driveWebViewLink = driveRes.webViewLink;
      }
    } catch (err) {
      driveError = err instanceof Error ? err.message : String(err);
      console.warn('[upload-hd-original] Google Drive upload error:', driveError);
    }

    // 2. Zapasowy zapis HD w Firebase Storage (gwarancja dostępności nawet przed podpięciem Drive)
    const storagePath = `biuro_originals/${yyyyMm}/${fileName}`;
    const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
    await adminStorage.bucket(bucketName).file(storagePath).save(uploadBuffer, {
      contentType: uploadMime,
      resumable: false,
    });

    // 3. Powiąż z dokumentem w Firestore (documentAudits z Fintable lub archiwalne reconciled_deliveries)
    if (reconciliationId) {
      const hdSourceFile = {
        storage_path: storagePath,
        file_name: fileName,
        mime_type: uploadMime,
        uploaded_at: new Date().toISOString(),
        hd_quality_status: 'ORIGINAL_HD',
        hd_requested: false,
        ...(driveFileId ? { drive_file_id: driveFileId } : {}),
        ...(driveWebViewLink ? { drive_web_view_link: driveWebViewLink } : {}),
        ...(submittedByUid ? { submitted_by_uid: submittedByUid } : {}),
      };
      const auditRef = adminDb.collection('documentAudits').doc(reconciliationId);
      const auditSnap = await auditRef.get();
      if (auditSnap.exists) {
        await auditRef.set({ source_file: hdSourceFile }, { merge: true });
      } else {
        const ref = adminDb.collection('reconciled_deliveries').doc(reconciliationId);
        const snap = await ref.get();
        if (snap.exists) {
          await ref.set({ metadata: { source_file: hdSourceFile } }, { merge: true });
        }
      }
    }

    return NextResponse.json({
      success: true,
      confirmed_saved: true,
      storage_path: storagePath,
      drive_file_id: driveFileId,
      drive_web_view_link: driveWebViewLink,
      ...(driveError ? { drive_warning: driveError } : {}),
    });
  } catch (err: unknown) {
    console.error('[API /api/plac/upload-hd-original POST] Error:', err);
    return NextResponse.json(
      {
        success: false,
        confirmed_saved: false,
        error: err instanceof Error ? err.message : 'Błąd zapisu oryginału HD.',
      },
      { status: 500 }
    );
  }
}
