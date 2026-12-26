import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { refreshSiteDossierInFirestore } from '@/lib/fintable/server/siteDossierServer';
import {
  CONTEXT_DOCUMENTS_COLLECTION,
  verifyContractTableMath,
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

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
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
      action?: 'ANALYZE_AND_SAVE' | 'UPDATE_RECORD' | 'DELETE';
      imageBase64?: string;
      mimeType?: string;
      fileName?: string;
      storagePath?: string;
      constructionSites?: ConstructionSite[];
      documentId?: string;
      record?: ContextDocumentRecord;
      addSiteAlias?: { siteId: string; alias: string };
    };

    if (body.action === 'DELETE' && body.documentId) {
      const safeId = sanitizeId(body.documentId);
      const prevSnap = await adminDb.collection(CONTEXT_DOCUMENTS_COLLECTION).doc(safeId).get().catch(() => null);
      const prevSite = prevSnap?.exists
        ? String((prevSnap.data() as ContextDocumentRecord)?.budowa?.przypisanaBudowa || '').trim()
        : '';
      await adminDb.collection(CONTEXT_DOCUMENTS_COLLECTION).doc(safeId).delete();
      if (prevSite) {
        await refreshSiteDossierInFirestore(prevSite).catch(() => {});
      }
      return NextResponse.json({ success: true, deletedId: safeId }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'UPDATE_RECORD' && body.record?.meta?.documentId) {
      const safeId = sanitizeId(body.record.meta.documentId);
      const updatedItems = (body.record.tabelaPozycjiUmownych ?? []).map((it, idx) => {
        const computedNet =
          it.wartoscNetto !== null && it.wartoscNetto !== undefined
            ? it.wartoscNetto
            : typeof it.ilosc === 'number' &&
                Number.isFinite(it.ilosc) &&
                typeof it.cenaJednNetto === 'number' &&
                Number.isFinite(it.cenaJednNetto)
              ? Number((it.ilosc * it.cenaJednNetto).toFixed(2))
              : null;
        return {
          ...it,
          lp: it.lp || idx + 1,
          wartoscNetto: computedNet,
        };
      });
      const recomputedAudit = verifyContractTableMath(
        updatedItems,
        body.record.warunkiFinansowe?.limitKwotyNetto ?? null
      );
      const nextBlanks = Array.isArray(body.record.polaWykropkowane)
        ? body.record.polaWykropkowane
        : undefined;
      const remainingLabels = nextBlanks
        ? nextBlanks
            .filter((b) => !b.value || !String(b.value).trim())
            .map((b) => (b.paragraf ? `${b.label} (${b.paragraf})` : b.label))
        : body.record.polaDoUzupelnienia;
      const nextRecord: ContextDocumentRecord = stripUndefinedDeep({
        ...body.record,
        meta: {
          ...body.record.meta,
          documentId: safeId,
        },
        tabelaPozycjiUmownych: updatedItems,
        audytMatematycznyKontraktu: recomputedAudit,
        ...(nextBlanks ? { polaWykropkowane: nextBlanks } : {}),
        ...(remainingLabels ? { polaDoUzupelnienia: remainingLabels } : {}),
        ...(body.record.protocolPolicy ? { protocolPolicy: body.record.protocolPolicy } : {}),
      });
      await adminDb
        .collection(CONTEXT_DOCUMENTS_COLLECTION)
        .doc(safeId)
        .set(nextRecord, { merge: true });

      let addedAlias: string | null = null;
      if (body.addSiteAlias?.siteId && body.addSiteAlias.alias.trim()) {
        const cleanAlias = body.addSiteAlias.alias.trim();
        const siteRef = adminDb.collection('sites').doc(body.addSiteAlias.siteId);
        const siteSnap = await siteRef.get().catch(() => null);
        if (siteSnap?.exists) {
          const siteData = siteSnap.data() as { aliases?: string[] };
          const curAliases = Array.isArray(siteData.aliases) ? siteData.aliases.map(String) : [];
          if (!curAliases.some((a) => a.trim().toLowerCase() === cleanAlias.toLowerCase())) {
            await siteRef.set({ aliases: [...curAliases, cleanAlias] }, { merge: true }).catch(() => {});
            addedAlias = cleanAlias;
          }
        }
      }

      const siteToRefresh = String(nextRecord.budowa?.przypisanaBudowa || '').trim();
      if (siteToRefresh) {
        await refreshSiteDossierInFirestore(siteToRefresh).catch(() => {});
      }

      return NextResponse.json(
        { success: true, record: nextRecord, addedAlias },
        { headers: NO_STORE_HEADERS }
      );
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
      const cleanRecord = stripUndefinedDeep({
        ...res.record,
        meta: { ...res.record.meta, documentId: safeId },
      });
      await adminDb
        .collection(CONTEXT_DOCUMENTS_COLLECTION)
        .doc(safeId)
        .set(cleanRecord, { merge: true });

      const siteToRefresh = String(cleanRecord.budowa?.przypisanaBudowa || '').trim();
      if (siteToRefresh) {
        await refreshSiteDossierInFirestore(siteToRefresh).catch(() => {});
      }

      return NextResponse.json(
        {
          success: true,
          rerouteToFinancialAgent: false,
          record: cleanRecord,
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
