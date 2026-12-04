// src/app/api/biuro/document-preview/route.ts
// Endpoint do bezpiecznego podglądu oryginalnych plików PDF/skanów z Firebase Storage (`biuro_originals/`).

import { NextResponse } from 'next/server';
import path from 'path';
import { adminStorage } from '@/lib/firebase/admin';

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
  try {
    const { searchParams } = new URL(req.url);
    const storagePath = (searchParams.get('path') || '').trim();

    if (!storagePath || !storagePath.startsWith('biuro_originals/') || storagePath.includes('..')) {
      return NextResponse.json(
        { error: 'Nieprawidłowa ścieżka pliku (wymagany prefix biuro_originals/).' },
        { status: 400 }
      );
    }

    const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
    const file = adminStorage.bucket(bucketName).file(storagePath);
    const [exists] = await file.exists();

    if (!exists) {
      return NextResponse.json(
        { error: 'Oryginalny plik został automatycznie usunięty po 60 dniach.' },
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
      },
    });
  } catch (err: any) {
    console.error('[API /api/biuro/document-preview GET] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Błąd odczytu oryginalnego pliku.' },
      { status: 500 }
    );
  }
}
