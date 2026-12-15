// src/app/api/shared/document-preview/route.ts
// Endpoint do bezpiecznego podglądu oryginalnych plików HD z Google Drive (`?driveFileId=...`)
// lub z Firebase Storage (`?path=biuro_originals/...`).

import { NextResponse } from 'next/server';
import path from 'path';
import { adminStorage } from '@/lib/firebase/admin';
import { downloadHdOriginalFromGoogleDrive } from '@/lib/shared/google-drive-storage';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function inferMimeType(storagePath: string, metadataContentType?: string): string {
  if (metadataContentType && metadataContentType !== 'application/octet-stream') {
    return metadataContentType;
  }
  const lower = storagePath.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'application/pdf';
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const driveFileId = (searchParams.get('driveFileId') || '').trim();
    const storagePath = (searchParams.get('path') || '').trim();

    // 1. Priorytet: pełny Oryginał HD z Google Drive (jeśli podano driveFileId)
    if (driveFileId && /^[a-zA-Z0-9_-]{10,}$/.test(driveFileId)) {
      const fromDrive = await downloadHdOriginalFromGoogleDrive(driveFileId).catch(() => null);
      if (fromDrive) {
        const safeName = path.basename(fromDrive.fileName).replace(/[^\w.\-]/g, '_');
        return new NextResponse(new Uint8Array(fromDrive.buffer), {
          status: 200,
          headers: {
            'Content-Type': fromDrive.mimeType,
            'Content-Disposition': `inline; filename="${safeName}"`,
            'Cache-Control': 'private, max-age=3600',
            'X-Pesam-Original-Source': 'GOOGLE_DRIVE_HD',
          },
        });
      }
    }

    if (!storagePath || !storagePath.startsWith('biuro_originals/') || storagePath.includes('..')) {
      return NextResponse.json(
        { error: 'Nieprawidłowa ścieżka pliku (wymagany prefix biuro_originals/ lub poprawny driveFileId).' },
        { status: 400 }
      );
    }

    const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
    const file = adminStorage.bucket(bucketName).file(storagePath);
    const [exists] = await file.exists();

    if (!exists) {
      return NextResponse.json(
        { error: 'Oryginalny plik nie istnieje w Storage (jeśli jest w archiwum Google Drive, użyj driveFileId).' },
        { status: 404 }
      );
    }

    const [[buf], [meta]] = await Promise.all([file.download(), file.getMetadata()]);
    const contentType = inferMimeType(storagePath, meta?.contentType);
    const baseName = path.basename(storagePath).replace(/[^\w.\-]/g, '_');

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${baseName}"`,
        'Cache-Control': 'private, max-age=3600',
        'X-Pesam-Original-Source': 'FIREBASE_STORAGE',
      },
    });
  } catch (err: unknown) {
    console.error('[API /api/shared/document-preview GET] Error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Błąd odczytu oryginalnego pliku.' },
      { status: 500 }
    );
  }
}
