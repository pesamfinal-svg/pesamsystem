// src/app/api/fintable/os/messenger/document/route.ts
//
// Bezpieczny odczyt podglądu dokumentu (nagłówek, pozycje, kwoty, stan podpisu,
// ścieżka oryginału PDF/skanu i notatki komunikatora) na potrzeby podglądu i podpisu
// bezpośrednio z poziomu aplikacji mobilnej (MessengerScreen).

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function sanitizeId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const rawDocId = String(searchParams.get('documentId') || '').trim();
  if (!rawDocId) {
    return NextResponse.json(
      { success: false, error: 'Brak parametru documentId.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const safeId = sanitizeId(rawDocId);
    const snap = await adminDb.collection('fintable_documents').doc(safeId).get();
    if (!snap.exists) {
      return NextResponse.json(
        { success: false, error: 'Nie znaleziono dokumentu w bazie.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const d = snap.data() as Record<string, unknown>;
    const meta = (d.meta && typeof d.meta === 'object' ? d.meta : {}) as Record<string, unknown>;
    const dokument = (d.dokument && typeof d.dokument === 'object' ? d.dokument : {}) as Record<string, unknown>;
    const dostawca = (d.dostawca && typeof d.dostawca === 'object' ? d.dostawca : {}) as Record<string, unknown>;
    const podsumowanie = (d.podsumowanie && typeof d.podsumowanie === 'object' ? d.podsumowanie : {}) as Record<string, unknown>;
    const polaDodatkowe = (d.polaDodatkowe && typeof d.polaDodatkowe === 'object' ? d.polaDodatkowe : {}) as Record<string, unknown>;
    const obiegPodpisow = (d.obiegPodpisow && typeof d.obiegPodpisow === 'object' ? d.obiegPodpisow : {}) as Record<string, unknown>;
    const managerSig = (d.manager_signature && typeof d.manager_signature === 'object' ? d.manager_signature : {}) as Record<string, unknown>;

    const rawItems = Array.isArray(d.pozycje) ? d.pozycje : [];
    const items = rawItems.slice(0, 60).map((it, idx) => {
      const row = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
      return {
        lp: typeof row.lp === 'number' ? row.lp : idx + 1,
        name: String(row.nazwa || row.rawName || ''),
        quantity: typeof row.ilosc === 'number' ? row.ilosc : 0,
        unit: String(row.jednostka || 'szt'),
        unitPriceNet: typeof row.cenaNetto === 'number' ? row.cenaNetto : 0,
        totalNet: typeof row.wartoscNetto === 'number' ? row.wartoscNetto : 0,
      };
    });

    const isSigned =
      Boolean(managerSig.is_signed) ||
      obiegPodpisow.status === 'PODPISANY' ||
      obiegPodpisow.status === 'PODPISANY_AUTOMATYCZNIE';

    const driveFileId = String(
      meta.driveFileId || polaDodatkowe.driveFileId || ''
    ).trim();
    const storagePath = String(
      meta.storagePath || polaDodatkowe.storagePath || ''
    ).trim();

    return NextResponse.json(
      {
        success: true,
        document: {
          documentId: String(meta.documentId || snap.id),
          docType: String(dokument.typ || 'WZ'),
          docNumber: String(dokument.numer || snap.id),
          issueDate: String(dokument.dataWystawienia || ''),
          supplierName: String(dostawca.nazwa || ''),
          supplierNip: String(dostawca.nip || ''),
          siteName: String(polaDodatkowe.przypisanaBudowa || ''),
          totalNet: Number(podsumowanie.sumaNetto ?? 0),
          totalVat: Number(podsumowanie.sumaVat ?? 0),
          totalGross: Number(podsumowanie.sumaBrutto ?? 0),
          currency: String(podsumowanie.waluta || 'PLN'),
          items,
          isSigned,
          signatureStatus: String(obiegPodpisow.status || (isSigned ? 'PODPISANY' : 'OCZEKUJE')),
          signedBy: String(managerSig.signed_by || obiegPodpisow.podpisal || ''),
          signedAt: String(managerSig.signed_at || obiegPodpisow.dataPodpisu || ''),
          driveFileId,
          storagePath,
          notesCount: Array.isArray(d.notatkiKomunikatora) ? d.notatkiKomunikatora.length : 0,
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/messenger/document GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać podglądu dokumentu.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
