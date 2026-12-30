// src/app/api/fintable/os/messenger/document/route.ts
//
// Bezpieczny odczyt podglądu dokumentu (nagłówek, pozycje z `tabelaPozycji`, kwoty z `podsumowanie`,
// stan podpisu, ścieżka oryginału PDF/skanu i liczba notatek komunikatora) na potrzeby podglądu
// i świadomego podpisu w Messengerze (WWW oraz aplikacja mobilna Android).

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

function parseMaybeNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/\s+/g, '').replace(',', '.').replace(/[^0-9.\-]/g, '');
    if (!cleaned) return null;
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function pickStr(sources: Array<Record<string, unknown>>, keys: string[]): string {
  for (const k of keys) {
    for (const src of sources) {
      for (const [rk, rv] of Object.entries(src)) {
        if (rk.toLowerCase().includes(k) && rv != null && String(rv).trim() !== '') {
          return String(rv).trim();
        }
      }
    }
  }
  return '';
}

function pickNum(sources: Array<Record<string, unknown>>, keys: string[]): number | null {
  for (const k of keys) {
    for (const src of sources) {
      for (const [rk, rv] of Object.entries(src)) {
        if (rk.toLowerCase().includes(k)) {
          const parsed = parseMaybeNumber(rv);
          if (parsed !== null) return parsed;
        }
      }
    }
  }
  return null;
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

    const rawTabela = Array.isArray(d.tabelaPozycji) ? d.tabelaPozycji : [];
    const items = rawTabela.slice(0, 80).map((it, idx) => {
      const row = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
      const z = (row.zWydruku && typeof row.zWydruku === 'object' ? row.zWydruku : {}) as Record<string, unknown>;
      const v = (row.wirtualneWyliczone && typeof row.wirtualneWyliczone === 'object' ? row.wirtualneWyliczone : {}) as Record<string, unknown>;
      const sources = [z, v, row];

      const lp = typeof row.lp === 'number' ? row.lp : idx + 1;
      const name = pickStr(sources, ['nazwa', 'towar', 'usług', 'uslug', 'opis', 'name']) || `Pozycja #${lp}`;
      const quantity = pickNum(sources, ['ilość', 'ilosc', 'il.', 'qty', 'quantity']) ?? 0;
      const unit = pickStr(sources, ['j.m', 'jm', 'jedn', 'unit']) || 'szt';
      const unitPriceNet = pickNum(sources, ['cena_netto', 'cena netto', 'cenanetto', 'cena', 'price']) ?? 0;
      const totalNet =
        pickNum(sources, ['wartość_netto', 'wartosc_netto', 'wartość netto', 'wartosc netto', 'wartość', 'wartosc', 'netto', 'total']) ??
        (quantity > 0 && unitPriceNet > 0 ? Number((quantity * unitPriceNet).toFixed(2)) : 0);

      return {
        lp,
        name,
        quantity,
        unit,
        unitPriceNet,
        totalNet,
      };
    });

    const itemsNetSum = items.reduce((sum, item) => sum + (Number.isFinite(item.totalNet) ? item.totalNet : 0), 0);
    const totalNet =
      parseMaybeNumber(podsumowanie.razemNetto) ??
      parseMaybeNumber(podsumowanie.sumaNetto) ??
      Number(itemsNetSum.toFixed(2));
    const totalVat =
      parseMaybeNumber(podsumowanie.razemVat) ??
      parseMaybeNumber(podsumowanie.sumaVat) ??
      0;
    const totalGross =
      parseMaybeNumber(podsumowanie.razemBrutto) ??
      parseMaybeNumber(podsumowanie.sumaBrutto) ??
      (totalNet > 0 ? Number((totalNet + totalVat).toFixed(2)) : 0);

    const isSigned =
      Boolean(managerSig.is_signed) ||
      obiegPodpisow.status === 'PODPISANY' ||
      obiegPodpisow.status === 'PODPISANY_AUTOMATYCZNIE' ||
      obiegPodpisow.status === 'PODPISANY_RECZNIE' ||
      obiegPodpisow.status === 'NIE_WYMAGA_PODPISU';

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
          totalNet,
          totalVat,
          totalGross,
          currency: String(dokument.waluta || podsumowanie.waluta || 'PLN'),
          items,
          isSigned,
          isDisputed:
            obiegPodpisow.status === 'ZAKWESTIONOWANY' ||
            Boolean((d.manager_dispute as { status?: string } | undefined)?.status === 'OPEN'),
          signatureStatus: String(obiegPodpisow.status || (isSigned ? 'PODPISANY' : 'OCZEKUJE')),
          signedBy: String(managerSig.signed_by || obiegPodpisow.podpisal || ''),
          signedByUid: String(managerSig.signed_by_uid || obiegPodpisow.podpisalUid || ''),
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
