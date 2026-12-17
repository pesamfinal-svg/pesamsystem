// src/app/api/plac/purge-signals/route.ts
//
// Lekki endpoint synchronizacji dla aplikacji Android `pesamplac`.
// Zwraca:
// 1. listę zamkniętych miesięcy (`closedMonths`: YYYY-MM),
// 2. listę rozliczonych lub usuniętych identyfikatorów/numerów WZ,
// aby aplikacja `pesamplac` mogła automatycznie skasować ciężkie zdjęcia HD
// z lokalnego katalogu telefonu (`filesDir/hd_originals/<uid>/`),
// podczas gdy w systemie web zostają wszystkie zapisy JSON oraz lekkie miniaturki (~200 KB).

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const [closedSnap, signalsSnap, settledFtSnap] = await Promise.all([
      adminDb.collection('closed_months').limit(120).get().catch(() => null),
      adminDb.collection('mobile_photo_purge_signals').limit(500).get().catch(() => null),
      adminDb
        .collection('fintable_documents')
        .where('stanRozliczenia.status', '==', 'ROZLICZONA')
        .limit(500)
        .get()
        .catch(() => null),
    ]);

    const closedMonths = new Set<string>();
    if (closedSnap) {
      for (const doc of closedSnap.docs) {
        const data = doc.data() as { month_key?: string };
        const mk = data.month_key || doc.id;
        if (/^\d{4}-\d{2}$/.test(mk)) {
          closedMonths.add(mk);
        }
      }
    }

    const purgedOrSettledDocIds = new Set<string>();
    const purgedOrSettledDocNumbers = new Set<string>();

    if (signalsSnap) {
      for (const doc of signalsSnap.docs) {
        const data = doc.data() as { docId?: string; docNumber?: string };
        if (data.docId) purgedOrSettledDocIds.add(String(data.docId));
        if (data.docNumber) purgedOrSettledDocNumbers.add(String(data.docNumber).trim().toUpperCase());
      }
    }

    if (settledFtSnap) {
      for (const doc of settledFtSnap.docs) {
        const data = doc.data() as {
          meta?: { documentId?: string };
          dokument?: { numer?: string };
          polaDodatkowe?: { sourceAuditId?: string; sourceDeliveryId?: string };
        };
        purgedOrSettledDocIds.add(doc.id);
        if (data.meta?.documentId) purgedOrSettledDocIds.add(data.meta.documentId);
        if (data.polaDodatkowe?.sourceAuditId) purgedOrSettledDocIds.add(data.polaDodatkowe.sourceAuditId);
        if (data.polaDodatkowe?.sourceDeliveryId) purgedOrSettledDocIds.add(data.polaDodatkowe.sourceDeliveryId);
        if (data.dokument?.numer) {
          purgedOrSettledDocNumbers.add(String(data.dokument.numer).trim().toUpperCase());
        }
      }
    }

    return NextResponse.json(
      {
        success: true,
        generatedAtIso: new Date().toISOString(),
        closedMonths: Array.from(closedMonths).sort(),
        purgedOrSettledDocIds: Array.from(purgedOrSettledDocIds),
        purgedOrSettledDocNumbers: Array.from(purgedOrSettledDocNumbers),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/plac/purge-signals GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać sygnałów czyszczenia zdjęć.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
