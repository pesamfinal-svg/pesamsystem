import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  CONTEXT_DOCUMENTS_COLLECTION,
  type ContextDocumentRecord,
} from '@/lib/fintable/contextDocumentTypes';
import { normalizeNip } from '@/lib/fintable/mathEngine';
import { runContextDocumentAgent } from '@/lib/fintable/server/contextDocumentAgent';
import type { ConstructionSite } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 180;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function sanitizeId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const nipFilter = normalizeNip(searchParams.get('supplierNip') || '');
    const siteFilter = (searchParams.get('siteName') || '').trim().toLowerCase();

    const snap = await adminDb
      .collection(CONTEXT_DOCUMENTS_COLLECTION)
      .limit(200)
      .get()
      .catch(() => null);

    let documents: ContextDocumentRecord[] = snap
      ? snap.docs.map((d) => d.data() as ContextDocumentRecord)
      : [];

    if (nipFilter) {
      documents = documents.filter((d) => normalizeNip(d.dostawca?.nip || '') === nipFilter);
    }
    if (siteFilter) {
      documents = documents.filter(
        (d) => (d.budowa?.przypisanaBudowa || '').trim().toLowerCase() === siteFilter
      );
    }

    documents.sort((a, b) =>
      (b.meta?.processedAtIso || '').localeCompare(a.meta?.processedAtIso || '')
    );

    return NextResponse.json({ success: true, documents }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[GET /api/fintable/os/context-documents] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać dokumentów kontekstowych.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      action?: 'ANALYZE_AND_SAVE' | 'DELETE';
      imageBase64?: string;
      mimeType?: string;
      fileName?: string;
      storagePath?: string;
      constructionSites?: ConstructionSite[];
      documentId?: string;
    };

    if (body.action === 'DELETE' && body.documentId) {
      const safeId = sanitizeId(body.documentId);
      await adminDb.collection(CONTEXT_DOCUMENTS_COLLECTION).doc(safeId).delete();
      return NextResponse.json({ success: true, deletedId: safeId }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'ANALYZE_AND_SAVE' && body.imageBase64) {
      const res = await runContextDocumentAgent({
        imageBase64: body.imageBase64,
        mimeType: body.mimeType || 'image/jpeg',
        fileName: body.fileName,
        storagePath: body.storagePath,
        actorName: auth.actor.name || auth.actor.email || 'Biuro',
        constructionSites: body.constructionSites,
      });

      if (res.rerouteToFinancialAgent) {
        return NextResponse.json(
          {
            success: true,
            rerouteToFinancialAgent: true,
            suggestedFinancialDocType: res.suggestedFinancialDocType,
            reason: res.reason,
          },
          { headers: NO_STORE_HEADERS }
        );
      }

      const safeId = sanitizeId(res.record.meta.documentId);
      await adminDb
        .collection(CONTEXT_DOCUMENTS_COLLECTION)
        .doc(safeId)
        .set(res.record, { merge: true });

      return NextResponse.json(
        {
          success: true,
          rerouteToFinancialAgent: false,
          record: res.record,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Nieprawidłowe żądanie (oczekiwano action: ANALYZE_AND_SAVE lub DELETE).' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[POST /api/fintable/os/context-documents] Error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd przetwarzania dokumentu kontekstowego.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
