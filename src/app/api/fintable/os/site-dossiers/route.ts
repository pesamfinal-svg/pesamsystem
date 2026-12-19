// src/app/api/fintable/os/site-dossiers/route.ts
//
// API dla „Żywej Teczki JSON Budowy” (`site_dossiers`) oraz Rejestru Taksonomii (`site_dossier_taxonomy`).

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  appendSiteKnowledgeBlockInFirestore,
  getSiteDossierFromFirestore,
  getSiteDossierTaxonomy,
  getSiteKnowledgeLedgerFromFirestore,
  refreshSiteDossierInFirestore,
  SITE_DOSSIERS_COLLECTION,
} from '@/lib/fintable/server/siteDossierServer';
import type { SiteDossierRecord } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const siteName = String(searchParams.get('siteName') || '').trim();
    const includeLedger = searchParams.get('includeLedger') === '1';
    const taxonomy = await getSiteDossierTaxonomy();

    if (siteName) {
      let dossier = await getSiteDossierFromFirestore(siteName);
      if (!dossier) {
        const built = await refreshSiteDossierInFirestore(siteName);
        dossier = built.dossier;
      }
      if (includeLedger) {
        const ledgerRes = await getSiteKnowledgeLedgerFromFirestore(siteName, 250);
        return NextResponse.json(
          {
            success: true,
            dossier,
            taxonomy,
            ledger: ledgerRes.blocks,
            chainVerification: ledgerRes.verification,
          },
          { headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { success: true, dossier, taxonomy },
        { headers: NO_STORE_HEADERS }
      );
    }

    const snap = await adminDb.collection(SITE_DOSSIERS_COLLECTION).limit(100).get();
    const dossiers: SiteDossierRecord[] = snap.docs
      .map((d) => ({ ...(d.data() as SiteDossierRecord), id: d.id }))
      .sort((a, b) =>
        String(b.meta?.updatedAtIso || '').localeCompare(String(a.meta?.updatedAtIso || ''))
      );

    return NextResponse.json(
      { success: true, dossiers, taxonomy },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/site-dossiers GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać Teczki JSON Budowy.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      action?: 'REBUILD' | 'ADD_CUSTOM_ENTRY';
      siteName?: string;
      sectionKeyOrLabel?: string;
      sectionDescription?: string;
      allowCreateNewSection?: boolean;
      title?: string;
      summary?: string;
      monthKey?: string;
      evidenceDocs?: string[];
      valueNumber?: number | null;
    };

    const siteName = String(body.siteName || '').trim();
    if (!siteName) {
      return NextResponse.json(
        { success: false, error: 'Wymagana nazwa budowy (siteName).' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === 'ADD_CUSTOM_ENTRY') {
      const sectionKeyOrLabel = String(body.sectionKeyOrLabel || '').trim();
      const title = String(body.title || '').trim();
      const summary = String(body.summary || '').trim();
      if (!sectionKeyOrLabel || !title || !summary) {
        return NextResponse.json(
          { success: false, error: 'Wymagane: sekcja, tytuł i treść wpisu.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const res = await refreshSiteDossierInFirestore(siteName, {
        customEntry: {
          sectionKeyOrLabel,
          sectionDescription: body.sectionDescription,
          allowCreateNewSection: body.allowCreateNewSection !== false,
          entry: {
            source: 'USER_MANUAL',
            title,
            summary,
            ...(body.monthKey ? { monthKey: body.monthKey } : {}),
            ...(Array.isArray(body.evidenceDocs) ? { evidenceDocs: body.evidenceDocs } : {}),
            ...(body.valueNumber !== undefined ? { valueNumber: body.valueNumber } : {}),
            createdBy: auth.actor.name || auth.actor.email || 'Użytkownik',
          },
        },
      });

      const nowIso = new Date().toISOString();
      await appendSiteKnowledgeBlockInFirestore(siteName, {
        timestampIso: nowIso,
        monthKey: body.monthKey || nowIso.slice(0, 7),
        eventType: 'CUSTOM_ENTRY_ADDED',
        actor: auth.actor.name || auth.actor.email || 'Użytkownik',
        summaryPl: `Dodano wpis [${res.resolvedCustomKey}]: ${title}.`,
        refs: {
          ...(res.resolvedCustomKey ? { taxonomyKey: res.resolvedCustomKey } : {}),
          ...(Array.isArray(body.evidenceDocs) && body.evidenceDocs.length > 0
            ? { documentNumbers: body.evidenceDocs }
            : {}),
        },
        payload: { title, summary: summary.slice(0, 300) },
      }).catch(() => {});

      const ledgerRes = await getSiteKnowledgeLedgerFromFirestore(siteName, 250);
      return NextResponse.json(
        {
          success: true,
          dossier: res.dossier,
          taxonomy: res.taxonomy,
          resolvedKey: res.resolvedCustomKey,
          matchedExistingTaxonomy: res.matchedExistingTaxonomy,
          ledger: ledgerRes.blocks,
          chainVerification: ledgerRes.verification,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // Domyślna akcja: REBUILD
    const res = await refreshSiteDossierInFirestore(siteName);
    const ledgerRes = await getSiteKnowledgeLedgerFromFirestore(siteName, 250);
    return NextResponse.json(
      {
        success: true,
        dossier: res.dossier,
        taxonomy: res.taxonomy,
        ledger: ledgerRes.blocks,
        chainVerification: ledgerRes.verification,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/site-dossiers POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd aktualizacji Teczki JSON Budowy.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
