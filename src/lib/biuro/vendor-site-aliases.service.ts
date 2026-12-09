// src/lib/biuro/vendor-site-aliases.service.ts
//
// Słownik aliasów nazw budów per kontrahent (`biuro_vendor_site_aliases`):
// - Kierowcy/kierownicy wgrywając WZ zawsze wybierają oficjalną budowę z listy PESAM,
//   ale na kartce WZ widnieje skrót lub nazwa dostawcy (np. "TC", "ściana na Stomilu").
// - Ten serwis zapisuje takie pary pod konkretnym `vendor_nip` (dopuszcza krótkie kody >= 2 znaki,
//   ponieważ są bezpiecznie izolowane w obrębie jednego NIP-u!).
// - Gdy przychodzi Faktura Końcowa od tego dostawcy, Krok 0 w "Rozlicz budowę V2" podpowiada
//   Monice dopasowanie z WZ kierowców, a po jej potwierdzeniu oznacza alias jako `confirmed_by_biuro: true`.

// Brak top-level importu adminDb — czyste funkcje działają bez inicjalizacji Firebase (np. w testach)
import { canonicalizeSiteText } from '@/lib/biuro/site-matcher';
import type { VendorSiteAliasRecord } from '@/types/biuro/knowledgeGraph.types';

const COLLECTION = 'biuro_vendor_site_aliases';

const IGNORED_PHRASES = new Set([
  'NIE PRZYPISANO',
  'BRAK',
  'NONE',
  'NULL',
  'BUDOWA',
  'DOSTAWA',
  'ODBIOR',
]);

export function normalizeVendorSitePhrase(phrase: string | null | undefined): string {
  const can = canonicalizeSiteText(phrase || '')
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!can || can.length < 2 || IGNORED_PHRASES.has(can)) return '';
  return can;
}

export function buildVendorSiteAliasDocId(vendorNip: string, canonicalPhrase: string): string {
  const nip = vendorNip.replace(/\D/g, '');
  const slug = canonicalPhrase
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return `${nip}__${slug}`;
}

/**
 * Czysta funkcja dopasowująca opis budowy z Faktury Końcowej do listy aliasów danego NIP-u
 * (obsługuje dokładne trafienie, podfrazę np. "STOMIL" <-> "SCIANA NA STOMILU" oraz tokeny).
 */
export function matchInvoicePhraseAgainstVendorAliases(
  printedInvoicePhrase: string | null | undefined,
  vendorAliases: VendorSiteAliasRecord[]
): {
  status: 'CONFIRMED' | 'SUGGESTED_FROM_DRIVER_WZ' | 'UNKNOWN';
  record: VendorSiteAliasRecord | null;
} {
  const canQuery = normalizeVendorSitePhrase(printedInvoicePhrase);
  if (!canQuery || vendorAliases.length === 0) {
    return { status: 'UNKNOWN', record: null };
  }

  // 1. Dokładne trafienie (preferuj confirmed_by_biuro)
  const exactMatches = vendorAliases.filter(a => normalizeVendorSitePhrase(a.canonical_phrase || a.raw_vendor_phrase) === canQuery);
  if (exactMatches.length > 0) {
    const confirmed = exactMatches.find(a => a.confirmed_by_biuro);
    if (confirmed) return { status: 'CONFIRMED', record: confirmed };
    const sorted = [...exactMatches].sort((a, b) => (b.usage_count || 0) - (a.usage_count || 0));
    return { status: 'SUGGESTED_FROM_DRIVER_WZ', record: sorted[0] };
  }

  // 2. Dopasowanie po podfrazie lub tokenach (np. faktura ma "STOMIL", a WZ kierowcy miało "SCIANA NA STOMILU")
  const queryTokens = canQuery.split(' ').filter(t => t.length >= 2);
  let bestCandidate: { rec: VendorSiteAliasRecord; score: number } | null = null;

  for (const alias of vendorAliases) {
    const aliasCan = normalizeVendorSitePhrase(alias.canonical_phrase || alias.raw_vendor_phrase);
    if (!aliasCan) continue;

    let score = 0;
    if (canQuery.length >= 4 && (aliasCan.includes(canQuery) || canQuery.includes(aliasCan))) {
      score = 90;
    } else {
      const aliasTokens = aliasCan.split(' ').filter(t => t.length >= 2);
      const overlap = queryTokens.filter(qt =>
        aliasTokens.some(at => at === qt || (qt.length >= 5 && at.length >= 5 && (at.startsWith(qt.slice(0, 5)) || qt.startsWith(at.slice(0, 5)))))
      );
      if (overlap.length > 0) {
        score = Math.round((overlap.length / Math.max(queryTokens.length, 1)) * 75);
      }
    }

    if (score >= 50) {
      const bonus = (alias.confirmed_by_biuro ? 10 : 0) + Math.min(10, alias.usage_count || 0);
      if (!bestCandidate || score + bonus > bestCandidate.score) {
        bestCandidate = { rec: alias, score: score + bonus };
      }
    }
  }

  if (!bestCandidate) {
    return { status: 'UNKNOWN', record: null };
  }

  return {
    status: bestCandidate.rec.confirmed_by_biuro && bestCandidate.score >= 100
      ? 'CONFIRMED'
      : 'SUGGESTED_FROM_DRIVER_WZ',
    record: bestCandidate.rec,
  };
}

export async function loadVendorSiteAliases(vendorNip: string | null | undefined): Promise<VendorSiteAliasRecord[]> {
  const nip = (vendorNip || '').replace(/\D/g, '');
  if (nip.length !== 10) return [];
  try {
    const { adminDb } = await import('@/lib/firebase/admin');
    const snap = await adminDb
      .collection(COLLECTION)
      .where('vendor_nip', '==', nip)
      .limit(200)
      .get();
    return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<VendorSiteAliasRecord, 'id'>) }));
  } catch (err) {
    console.warn('[vendor-site-aliases] Błąd odczytu aliasów kontrahenta:', err);
    return [];
  }
}

/**
 * Zapisuje kandydata aliasu budowy dla danego NIP-u na podstawie WZ wgranej przez kierownika/kierowcę.
 */
export async function recordDriverWzVendorSiteHint(params: {
  vendorNip: string | null | undefined;
  vendorName?: string | null;
  printedSiteHint: string | null | undefined;
  chosenSiteId: string;
  chosenSiteName: string;
  wzNumber?: string | null;
}): Promise<VendorSiteAliasRecord | null> {
  const nip = (params.vendorNip || '').replace(/\D/g, '');
  const can = normalizeVendorSitePhrase(params.printedSiteHint);
  if (nip.length !== 10 || !can || !params.chosenSiteId) return null;

  const docId = buildVendorSiteAliasDocId(nip, can);

  try {
    const { adminDb } = await import('@/lib/firebase/admin');
    const docRef = adminDb.collection(COLLECTION).doc(docId);
    const existing = await docRef.get();
    const prev = existing.exists ? (existing.data() as Partial<VendorSiteAliasRecord>) : null;
    const prevEvidence = Array.isArray(prev?.evidence_wz_numbers) ? prev.evidence_wz_numbers : [];
    const nextEvidence = params.wzNumber && !prevEvidence.includes(params.wzNumber)
      ? [...prevEvidence, params.wzNumber].slice(-20)
      : prevEvidence;

    // Nie nadpisuj potwierdzonego przez Biuro aliasu inną budową bez wyraźnej decyzji Moniki
    const keepConfirmed = Boolean(prev?.confirmed_by_biuro && prev?.target_site_id === params.chosenSiteId);

    const record: VendorSiteAliasRecord = {
      id: docId,
      vendor_nip: nip,
      vendor_name: params.vendorName || prev?.vendor_name || null,
      raw_vendor_phrase: (params.printedSiteHint || '').trim(),
      canonical_phrase: can,
      target_site_id: prev?.confirmed_by_biuro ? prev.target_site_id! : params.chosenSiteId,
      target_site_name: prev?.confirmed_by_biuro ? prev.target_site_name! : params.chosenSiteName,
      source: prev?.confirmed_by_biuro ? 'CONFIRMED_BY_MONIKA_ON_INVOICE' : 'LEARNED_FROM_DRIVER_WZ',
      confirmed_by_biuro: keepConfirmed || Boolean(prev?.confirmed_by_biuro),
      evidence_wz_numbers: nextEvidence,
      usage_count: (prev?.usage_count || 0) + 1,
      updated_at: new Date().toISOString(),
    };

    await docRef.set(record, { merge: true });
    return record;
  } catch (err) {
    console.warn('[vendor-site-aliases] Błąd zapisu aliasu z WZ:', err);
    return null;
  }
}

/**
 * Sprawdza opis budowy z Faktury Końcowej względem zapamiętanych aliasów danego NIP-u.
 */
export async function resolveFinalInvoiceSiteAlias(params: {
  vendorNip: string | null | undefined;
  printedInvoicePhrase: string | null | undefined;
}): Promise<{
  status: 'CONFIRMED' | 'SUGGESTED_FROM_DRIVER_WZ' | 'UNKNOWN';
  record: VendorSiteAliasRecord | null;
}> {
  const aliases = await loadVendorSiteAliases(params.vendorNip);
  return matchInvoicePhraseAgainstVendorAliases(params.printedInvoicePhrase, aliases);
}

/**
 * Trwale zatwierdza alias budowy dostawcy na Fakturze Końcowej (decyzja Moniki z Kroku 0).
 */
export async function confirmVendorInvoiceSiteAlias(params: {
  vendorNip: string;
  vendorName?: string | null;
  rawVendorPhrase: string;
  targetSiteId: string;
  targetSiteName: string;
}): Promise<VendorSiteAliasRecord> {
  const nip = params.vendorNip.replace(/\D/g, '');
  const can = normalizeVendorSitePhrase(params.rawVendorPhrase) || canonicalizeSiteText(params.rawVendorPhrase);
  const { adminDb } = await import('@/lib/firebase/admin');
  const docId = buildVendorSiteAliasDocId(nip, can);
  const docRef = adminDb.collection(COLLECTION).doc(docId);

  const existing = await docRef.get();
  const prev = existing.exists ? (existing.data() as Partial<VendorSiteAliasRecord>) : null;

  const record: VendorSiteAliasRecord = {
    id: docId,
    vendor_nip: nip,
    vendor_name: params.vendorName || prev?.vendor_name || null,
    raw_vendor_phrase: params.rawVendorPhrase.trim(),
    canonical_phrase: can,
    target_site_id: params.targetSiteId,
    target_site_name: params.targetSiteName,
    source: 'CONFIRMED_BY_MONIKA_ON_INVOICE',
    confirmed_by_biuro: true,
    evidence_wz_numbers: Array.isArray(prev?.evidence_wz_numbers) ? prev.evidence_wz_numbers : [],
    usage_count: (prev?.usage_count || 0) + 1,
    updated_at: new Date().toISOString(),
  };

  await docRef.set(record, { merge: true });
  return record;
}
