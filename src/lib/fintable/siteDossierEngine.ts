// src/lib/fintable/siteDossierEngine.ts
//
// Deterministyczny silnik „Żywej Teczki JSON Budowy” (`site_dossiers`)
// oraz Kanonicznego Rejestru Taksonomii (`site_dossier_taxonomy`).
//
// ZASADA TAKSONOMII:
// Zawsze dopasowujemy nowe/nietypowe dane najpierw do istniejących kluczy w rejestrze
// (po kluczu, nazwie, aliasach i tokenach). Nowa podkolekcja powstaje wyłącznie wtedy,
// gdy żadna istniejąca nie pasuje — i od razu trafia do wspólnego rejestru wszystkich budów.

import { extractSiteLabel } from './documentsDatabaseAnalytics';
import {
  UNREADABLE_DOCUMENT_DATE_LABEL,
  compareDocumentDates,
  resolveDocumentDateKey,
  resolveDocumentMonthKey,
} from '../shared/date-utils';
import {
  extractDocSignatureStatus,
  type SiteExpenseLike,
} from './reportToolsEngine';
import {
  getContractProtocolPolicy,
  normalizeContractBlankFields,
  type ContextDocumentRecord,
} from './contextDocumentTypes';
import type {
  ConstructionSite,
  ContractStageProgress,
  GeneratedExecutiveReport,
  IncomingDocumentRecord,
  SettlementReportRecord,
  SiteDossierAiInsightEntry,
  SiteDossierAuditsSummary,
  SiteDossierContractSummary,
  SiteDossierCustomEntry,
  SiteDossierDocumentRef,
  SiteDossierMaterialIndexEntry,
  SiteDossierMonthEntry,
  SiteDossierPairingLink,
  SiteDossierRecord,
  SiteDossierSupplierEntry,
  SiteDossierTaxonomyEntry,
} from './types';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function normalizePolishKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function toSnakeTaxonomyKey(raw: string): string {
  const norm = normalizePolishKey(raw).replace(/\s+/g, '_').replace(/^_+|_+$/g, '');
  return (norm || 'custom_section').slice(0, 48);
}

export function toSiteDossierId(siteName: string): string {
  const slug = normalizePolishKey(siteName).replace(/\s+/g, '_').slice(0, 80);
  return `site_${slug || 'unknown'}`;
}

export const DEFAULT_SITE_DOSSIER_TAXONOMY: SiteDossierTaxonomyEntry[] = [
  {
    key: 'material_checks',
    label: 'Kontrole i zapytania materiałowe',
    description:
      'Wyniki weryfikacji konkretnych materiałów (np. regipsy, styropian, kable, stal, cement) oraz nietypowych zakupów.',
    aliases: [
      'kontrola materialow',
      'sprawdzenie materialow',
      'regipsy',
      'plyty gk',
      'zapytania materialowe',
      'materialy specjalne',
    ],
    isSystemDefault: true,
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdBy: 'system',
  },
  {
    key: 'subcontractors_notes',
    label: 'Podwykonawcy i usługi obce',
    description:
      'Ustalenia, uwagi, rozliczenia i protokoły dotyczące podwykonawców oraz usług budowlanych.',
    aliases: ['podwykonawcy', 'uslugi obce', 'ekipy zewnetrzne', 'roboty podwykonawcze'],
    isSystemDefault: true,
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdBy: 'system',
  },
  {
    key: 'site_incidents',
    label: 'Awarie, braki i incydenty na budowie',
    description:
      'Braki dostaw, reklamacje, uszkodzenia towaru, opóźnienia i incydenty zgłoszone z placu.',
    aliases: ['incydenty', 'awarie', 'reklamacje', 'braki dostaw', 'problemy na budowie'],
    isSystemDefault: true,
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdBy: 'system',
  },
  {
    key: 'investor_claims',
    label: 'Ustalenia z Inwestorem i roboty dodatkowe',
    description:
      'Roboty dodatkowe, zamienne, refaktury na inwestora oraz uzgodnienia kosztowe.',
    aliases: ['inwestor', 'roboty dodatkowe', 'refaktury', 'roszczenia inwestora'],
    isSystemDefault: true,
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdBy: 'system',
  },
  {
    key: 'equipment_usage',
    label: 'Sprzęt, wynajem i paliwo',
    description:
      'Wynajem maszyn, koszty paliwa, naprawy sprzętu i transport przypisany do budowy.',
    aliases: ['sprzet', 'wynajem', 'maszyny', 'paliwo', 'transport', 'koparka'],
    isSystemDefault: true,
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdBy: 'system',
  },
  {
    key: 'special_agreements',
    label: 'Ustalenia rabatowe i wyjątki umowne',
    description:
      'Specjalne warunki cenowe, indywidualne rabaty z hurtowniami i zatwierdzone odstępstwa.',
    aliases: ['rabaty', 'ustalenia cenowe', 'wyjatki', 'umowy z dostawcami'],
    isSystemDefault: true,
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdBy: 'system',
  },
];

export function mergeWithDefaultTaxonomy(
  stored: SiteDossierTaxonomyEntry[] | undefined
): SiteDossierTaxonomyEntry[] {
  const byKey = new Map<string, SiteDossierTaxonomyEntry>();
  for (const def of DEFAULT_SITE_DOSSIER_TAXONOMY) {
    byKey.set(def.key, { ...def, aliases: [...def.aliases] });
  }
  for (const entry of stored ?? []) {
    if (!entry?.key) continue;
    const prev = byKey.get(entry.key);
    if (prev) {
      byKey.set(entry.key, {
        ...prev,
        ...entry,
        aliases: Array.from(new Set([...prev.aliases, ...(entry.aliases ?? [])])),
      });
    } else {
      byKey.set(entry.key, { ...entry, aliases: [...(entry.aliases ?? [])] });
    }
  }
  return Array.from(byKey.values());
}

function tokenJaccard(a: string, b: string): number {
  const ta = new Set(normalizePolishKey(a).split(' ').filter((w) => w.length >= 3));
  const tb = new Set(normalizePolishKey(b).split(' ').filter((w) => w.length >= 3));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) {
    if (tb.has(t)) inter += 1;
  }
  return inter / (ta.size + tb.size - inter);
}

/**
 * Twarda zasada „Wybierz najpierw z istniejących”:
 * 1. Exact key match.
 * 2. Exact normalized label or alias match.
 * 3. Substring / token match przeciwko istniejącym kluczom i aliasom.
 * 4. Jeśli `allowCreateNew === true` i nic nie pasuje -> tworzy nowy kanoniczny wpis w taksonomii.
 */
export function resolveOrRegisterTaxonomyKey(params: {
  taxonomy: SiteDossierTaxonomyEntry[];
  candidateKeyOrLabel: string;
  description?: string;
  createdBy?: string;
  allowCreateNew?: boolean;
}): {
  matchedExisting: boolean;
  entry: SiteDossierTaxonomyEntry;
  updatedTaxonomy: SiteDossierTaxonomyEntry[];
} {
  const list = mergeWithDefaultTaxonomy(params.taxonomy);
  const raw = String(params.candidateKeyOrLabel || '').trim();
  const snake = toSnakeTaxonomyKey(raw);
  const norm = normalizePolishKey(raw);

  // 1. Exact key match
  const exactKey = list.find((e) => e.key === raw || e.key === snake);
  if (exactKey) {
    return { matchedExisting: true, entry: exactKey, updatedTaxonomy: list };
  }

  // 2. Exact label or alias match
  const exactLabelOrAlias = list.find(
    (e) =>
      normalizePolishKey(e.label) === norm ||
      e.aliases.some((al) => normalizePolishKey(al) === norm)
  );
  if (exactLabelOrAlias) {
    return { matchedExisting: true, entry: exactLabelOrAlias, updatedTaxonomy: list };
  }

  // 3. Substring / token similarity match against existing taxonomy
  let bestEntry: SiteDossierTaxonomyEntry | null = null;
  let bestScore = 0;
  for (const e of list) {
    const candidates = [e.label, e.key.replace(/_/g, ' '), ...e.aliases];
    for (const c of candidates) {
      const cNorm = normalizePolishKey(c);
      if (!cNorm || !norm) continue;
      if (norm.includes(cNorm) || cNorm.includes(norm)) {
        const score = Math.min(norm.length, cNorm.length) >= 4 ? 0.85 : 0.4;
        if (score > bestScore) {
          bestScore = score;
          bestEntry = e;
        }
      }
      const jac = tokenJaccard(norm, cNorm);
      if (jac > bestScore) {
        bestScore = jac;
        bestEntry = e;
      }
    }
  }

  if (bestEntry && bestScore >= 0.5) {
    const updatedList = list.map((e) =>
      e.key === bestEntry!.key && norm && !e.aliases.includes(norm)
        ? { ...e, aliases: [...e.aliases, norm].slice(0, 30) }
        : e
    );
    const updatedEntry = updatedList.find((e) => e.key === bestEntry!.key)!;
    return { matchedExisting: true, entry: updatedEntry, updatedTaxonomy: updatedList };
  }

  if (params.allowCreateNew === false) {
    const fallback = list[0];
    return { matchedExisting: true, entry: fallback, updatedTaxonomy: list };
  }

  // 4. Rejestracja nowej kanonicznej sekcji (tylko gdy żadna istniejąca nie pasuje)
  const newEntry: SiteDossierTaxonomyEntry = {
    key: snake,
    label: raw.length >= 2 ? raw.slice(0, 80) : snake,
    description: String(params.description || `Sekcja dodatkowa: ${raw}`).slice(0, 300),
    aliases: norm ? [norm] : [],
    isSystemDefault: false,
    createdAtIso: new Date().toISOString(),
    createdBy: params.createdBy || 'user',
  };

  return {
    matchedExisting: false,
    entry: newEntry,
    updatedTaxonomy: [...list, newEntry],
  };
}

export function appendCustomEntryToDossier(params: {
  dossier: SiteDossierRecord;
  taxonomy: SiteDossierTaxonomyEntry[];
  sectionKeyOrLabel: string;
  sectionDescription?: string;
  allowCreateNewSection?: boolean;
  entry: Omit<SiteDossierCustomEntry, 'id' | 'createdAtIso'> & {
    id?: string;
    createdAtIso?: string;
  };
}): {
  dossier: SiteDossierRecord;
  taxonomy: SiteDossierTaxonomyEntry[];
  resolvedKey: string;
  matchedExisting: boolean;
} {
  const nowIso = new Date().toISOString();
  const resolved = resolveOrRegisterTaxonomyKey({
    taxonomy: params.taxonomy,
    candidateKeyOrLabel: params.sectionKeyOrLabel,
    description: params.sectionDescription,
    createdBy: params.entry.createdBy,
    allowCreateNew: params.allowCreateNewSection !== false,
  });

  const key = resolved.entry.key;
  const prevSection = params.dossier.sekcjeDodatkowe?.[key];
  const newEntry: SiteDossierCustomEntry = {
    id: params.entry.id || `ce_${Date.now().toString(36)}`,
    createdAtIso: params.entry.createdAtIso || nowIso,
    source: params.entry.source,
    title: params.entry.title.trim().slice(0, 140),
    summary: params.entry.summary.trim().slice(0, 800),
    ...(params.entry.monthKey ? { monthKey: params.entry.monthKey } : {}),
    ...(params.entry.evidenceDocs?.length
      ? { evidenceDocs: params.entry.evidenceDocs.slice(0, 15) }
      : {}),
    ...(params.entry.valueNumber !== undefined ? { valueNumber: params.entry.valueNumber } : {}),
    ...(params.entry.createdBy ? { createdBy: params.entry.createdBy } : {}),
  };

  const prevEntries = prevSection?.entries ?? [];
  const nextEntries = [
    newEntry,
    ...prevEntries.filter((e) => e.id !== newEntry.id),
  ].slice(0, 60);

  const nextDossier: SiteDossierRecord = {
    ...params.dossier,
    meta: {
      ...params.dossier.meta,
      updatedAtIso: nowIso,
    },
    sekcjeDodatkowe: {
      ...(params.dossier.sekcjeDodatkowe ?? {}),
      [key]: {
        taxonomyKey: key,
        label: resolved.entry.label,
        updatedAtIso: nowIso,
        entries: nextEntries,
      },
    },
  };

  return {
    dossier: nextDossier,
    taxonomy: resolved.updatedTaxonomy,
    resolvedKey: key,
    matchedExisting: resolved.matchedExisting,
  };
}

export function appendAiReportToDossier(
  dossier: SiteDossierRecord,
  report: GeneratedExecutiveReport
): SiteDossierRecord {
  const narrativeBlock = report.blocks.find((b) => b.type === 'NARRATIVE');
  const summary =
    narrativeBlock && narrativeBlock.type === 'NARRATIVE'
      ? narrativeBlock.summary
      : report.subtitle || report.title;
  const recommendation =
    narrativeBlock && narrativeBlock.type === 'NARRATIVE'
      ? narrativeBlock.recommendation
      : undefined;

  const entry: SiteDossierAiInsightEntry = {
    reportId: report.id,
    generatedAtIso: report.generatedAtIso,
    ...(report.monthKey ? { monthKey: report.monthKey } : {}),
    title: report.title,
    adHocPrompt: report.adHocPrompt ?? null,
    summary: String(summary || '').slice(0, 600),
    ...(recommendation ? { recommendation: recommendation.slice(0, 300) } : {}),
    modelUsed: report.modelUsed,
  };

  const prev = Array.isArray(dossier.wiedzaZRaportowAi) ? dossier.wiedzaZRaportowAi : [];
  const next = [entry, ...prev.filter((i) => i.reportId !== entry.reportId)].slice(0, 30);

  return {
    ...dossier,
    meta: {
      ...dossier.meta,
      updatedAtIso: new Date().toISOString(),
    },
    wiedzaZRaportowAi: next,
  };
}

export function rebuildSiteDossier(params: {
  siteName: string;
  siteMeta?: Partial<ConstructionSite> | null;
  settlements: SettlementReportRecord[];
  documents: IncomingDocumentRecord[];
  contextDocuments?: ContextDocumentRecord[];
  expenses?: SiteExpenseLike[];
  aiReports?: GeneratedExecutiveReport[];
  existingDossier?: SiteDossierRecord | null;
}): SiteDossierRecord {
  const nowIso = new Date().toISOString();
  const targetNorm = normalizePolishKey(params.siteName);

  const siteSettlements = params.settlements.filter(
    (s) => normalizePolishKey(s.meta?.siteName || '') === targetNorm
  );
  const siteDocs = params.documents.filter(
    (d) => normalizePolishKey(extractSiteLabel(d)) === targetNorm
  );
  const siteExpenses = (params.expenses ?? []).filter(
    (e) => normalizePolishKey(e.siteName || '') === targetNorm
  );
  const siteAiReports = (params.aiReports ?? []).filter((r) =>
    (r.siteNames ?? []).some((sn) => normalizePolishKey(sn) === targetNorm)
  );

  // Daty aktywności
  const allDates: string[] = [];
  for (const d of siteDocs) {
    const dt = resolveDocumentDateKey(d.dokument?.dataWystawienia);
    if (dt) allDates.push(dt);
  }
  for (const s of siteSettlements) {
    const dt = String(s.createdAtIso || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(dt)) allDates.push(dt);
  }
  allDates.sort();

  // Podpisy na dokumentach tej budowy
  const docsById = new Map<string, IncomingDocumentRecord>();
  for (const d of siteDocs) {
    if (d.meta?.documentId) docsById.set(d.meta.documentId, d);
  }

  let signedInvoicesTotal = 0;
  let allInvoicesDocsCount = 0;
  let allWzDocsCount = 0;
  const unsignedDocNumbers: string[] = [];

  for (const d of siteDocs) {
    const t = d.dokument?.typ;
    if (t === 'FAKTURA_VAT' || t === 'FAKTURA_ZALICZKOWA') {
      allInvoicesDocsCount += 1;
      const sig = extractDocSignatureStatus(d);
      if (sig.signed) signedInvoicesTotal += 1;
      else unsignedDocNumbers.push(d.dokument.numer || d.meta.documentId);
    } else if (t === 'WZ') {
      allWzDocsCount += 1;
    }
  }

  // Agregacja miesięczna, dostawcy, kategorie, indeks materiałów
  const miesiace: Record<string, SiteDossierMonthEntry> = {};
  const supplierMap = new Map<string, SiteDossierSupplierEntry>();
  const catMap = new Map<string, { kategoria: string; sumaNetto: number; liczbaPozycji: number }>();
  const matMap = new Map<
    string,
    {
      normalizedName: string;
      productName: string;
      totalQuantity: number;
      unit: string;
      totalNet: number;
      occurrences: number;
      suppliers: Set<string>;
      lastDate?: string;
      lastDocumentNumber?: string;
    }
  >();

  let totalInvNet = 0;
  let totalWzNet = 0;
  let totalDiscNet = 0;
  let totalAlerts = 0;

  for (const s of siteSettlements) {
    const mKey =
      (s.meta.monthKey && /^\d{4}-\d{2}$/.test(s.meta.monthKey) ? s.meta.monthKey : '') ||
      String(s.createdAtIso || nowIso).slice(0, 7);
    const invNet = Number(s.bilans?.sumaFakturNetto ?? 0);
    const wzNet = Number(s.bilans?.sumaSparowanychWzNetto ?? 0);
    const discNet = Number(s.bilans?.zaoszczedzonyRabatNetto ?? 0);
    const alerts = Number(s.kategoryzacja?.liczbaProblemow ?? 0);

    totalInvNet = round2(totalInvNet + invNet);
    totalWzNet = round2(totalWzNet + wzNet);
    totalDiscNet = round2(totalDiscNet + discNet);
    totalAlerts += alerts;

    // Miesiąc
    let mSigned = 0;
    const mInvIds = s.meta.invoiceIds ?? [];
    for (const invId of mInvIds) {
      const doc = docsById.get(invId);
      if (doc && extractDocSignatureStatus(doc).signed) mSigned += 1;
    }

    const prevM = miesiace[mKey] ?? {
      monthKey: mKey,
      sumaFakturNetto: 0,
      sumaSparowanychWzNetto: 0,
      zaoszczedzonyRabatNetto: 0,
      liczbaRozliczen: 0,
      liczbaAlertow: 0,
      etapAkceptacji: s.obiegAkceptacji?.etap || 'DO_AKCEPTACJI_BIURA',
      settlementReportIds: [],
      podpisaneFaktury: 0,
      wszystkieFaktury: 0,
      pieczatki: [],
    };
    prevM.sumaFakturNetto = round2(prevM.sumaFakturNetto + invNet);
    prevM.sumaSparowanychWzNetto = round2(prevM.sumaSparowanychWzNetto + wzNet);
    prevM.zaoszczedzonyRabatNetto = round2(prevM.zaoszczedzonyRabatNetto + discNet);
    prevM.liczbaRozliczen += 1;
    prevM.liczbaAlertow += alerts;
    prevM.etapAkceptacji = s.obiegAkceptacji?.etap || prevM.etapAkceptacji;
    prevM.settlementReportIds.push(s.id);
    prevM.podpisaneFaktury += mSigned;
    prevM.wszystkieFaktury += mInvIds.length;
    for (const p of s.obiegAkceptacji?.pieczatki ?? []) {
      prevM.pieczatki.push({
        rola: p.rola,
        osoba: p.osoba,
        decyzja: p.decyzja,
        czasIso: p.czasIso,
      });
    }
    miesiace[mKey] = prevM;

    // Dostawca
    const supKey = s.meta.supplierNip || normalizePolishKey(s.meta.supplierName);
    const prevSup = supplierMap.get(supKey) ?? {
      supplierNip: s.meta.supplierNip || '',
      supplierName: s.meta.supplierName || 'Nieznany dostawca',
      sumaFakturNetto: 0,
      zaoszczedzonyRabatNetto: 0,
      liczbaRozliczen: 0,
      liczbaFaktur: 0,
      ostatniZakupDate: s.createdAtIso.slice(0, 10),
    };
    prevSup.sumaFakturNetto = round2(prevSup.sumaFakturNetto + invNet);
    prevSup.zaoszczedzonyRabatNetto = round2(prevSup.zaoszczedzonyRabatNetto + discNet);
    prevSup.liczbaRozliczen += 1;
    prevSup.liczbaFaktur += mInvIds.length;
    const sDate = s.createdAtIso.slice(0, 10);
    if (!prevSup.ostatniZakupDate || sDate > prevSup.ostatniZakupDate) {
      prevSup.ostatniZakupDate = sDate;
    }
    supplierMap.set(supKey, prevSup);

    // Kategorie materiałów (z priorytetem kategorii nadanej przez Dyrektora)
    const dirEdits = s.korektyDyrektora ?? {};
    const hasDirectorCategories = (s.powiazaniaPozycji ?? []).some((line) =>
      Boolean(dirEdits[line.id]?.category?.trim())
    );
    if (hasDirectorCategories) {
      for (const line of s.powiazaniaPozycji ?? []) {
        const cKey =
          dirEdits[line.id]?.category?.trim() || 'Materiały budowlane (ogólne)';
        const prevCat = catMap.get(cKey) ?? { kategoria: cKey, sumaNetto: 0, liczbaPozycji: 0 };
        prevCat.sumaNetto = round2(prevCat.sumaNetto + Number(line.invoiceNetValue ?? 0));
        prevCat.liczbaPozycji += 1;
        catMap.set(cKey, prevCat);
      }
    } else {
      for (const cat of s.kategoryzacja?.kategorieMaterialow ?? []) {
        const cKey = cat.kategoria || 'Materiały budowlane (ogólne)';
        const prevCat = catMap.get(cKey) ?? { kategoria: cKey, sumaNetto: 0, liczbaPozycji: 0 };
        prevCat.sumaNetto = round2(prevCat.sumaNetto + Number(cat.sumaNetto ?? 0));
        prevCat.liczbaPozycji += Number(cat.liczbaPozycji ?? 0);
        catMap.set(cKey, prevCat);
      }
    }

    // Indeks materiałów z rozliczonych pozycji
    for (const line of s.powiazaniaPozycji ?? []) {
      const norm = normalizePolishKey(line.invoiceProductName);
      if (!norm) continue;
      const prevMat = matMap.get(norm) ?? {
        normalizedName: norm,
        productName: line.invoiceProductName,
        totalQuantity: 0,
        unit: line.invoiceUnit || 'szt.',
        totalNet: 0,
        occurrences: 0,
        suppliers: new Set<string>(),
        lastDate: sDate,
        lastDocumentNumber: line.invoiceNumber,
      };
      prevMat.totalQuantity = round2(prevMat.totalQuantity + Number(line.invoiceQuantity ?? 0));
      prevMat.totalNet = round2(prevMat.totalNet + Number(line.invoiceNetValue ?? 0));
      prevMat.occurrences += 1;
      prevMat.suppliers.add(s.meta.supplierName);
      if (!prevMat.lastDate || sDate >= prevMat.lastDate) {
        prevMat.lastDate = sDate;
        prevMat.lastDocumentNumber = line.invoiceNumber;
      }
      matMap.set(norm, prevMat);
    }
  }

  const totalExpenses = round2(
    siteExpenses.reduce((acc, e) => acc + Number(e.amount ?? 0), 0)
  );

  const totalCatNet = Array.from(catMap.values()).reduce((s, c) => s + c.sumaNetto, 0);
  const kategorieMaterialow = Array.from(catMap.values())
    .map((c) => ({
      ...c,
      udzialProcent: totalCatNet > 0 ? round2((c.sumaNetto / totalCatNet) * 100) : 0,
    }))
    .sort((a, b) => b.sumaNetto - a.sumaNetto);

  const indeksMaterialow: SiteDossierMaterialIndexEntry[] = Array.from(matMap.values())
    .map((m) => ({
      normalizedName: m.normalizedName,
      productName: m.productName,
      totalQuantity: m.totalQuantity,
      unit: m.unit,
      totalNet: m.totalNet,
      occurrences: m.occurrences,
      suppliers: Array.from(m.suppliers),
      lastDate: m.lastDate,
      lastDocumentNumber: m.lastDocumentNumber,
    }))
    .sort((a, b) => b.totalNet - a.totalNet)
    .slice(0, 150);

  const sredniRabatProcent =
    totalWzNet > 0 ? round2((totalDiscNet / totalWzNet) * 100) : null;
  const procentPodpisanychFaktur =
    allInvoicesDocsCount > 0
      ? Math.round((signedInvoicesTotal / allInvoicesDocsCount) * 100)
      : 100;

  // Pełny rejestr dokumentów przypisanych do budowy (WZ, FV, paragony, korekty)
  const rejestrDokumentow: SiteDossierDocumentRef[] = siteDocs
    .map((d) => {
      const dateKey = resolveDocumentDateKey(d.dokument?.dataWystawienia);
      const monthKey = resolveDocumentMonthKey(d.dokument?.dataWystawienia);
      const sig = extractDocSignatureStatus(d);
      return {
        documentId: d.meta.documentId,
        docType: d.dokument.typ,
        documentNumber: d.dokument.numer || d.meta.documentId,
        issueDate: dateKey || UNREADABLE_DOCUMENT_DATE_LABEL,
        monthKey: monthKey || UNREADABLE_DOCUMENT_DATE_LABEL,
        supplierName: d.dostawca?.nazwa || 'Nieznany dostawca',
        supplierNip: d.dostawca?.nip || '',
        totalNet: d.podsumowanie?.razemNetto ?? null,
        totalGross: d.podsumowanie?.razemBrutto ?? null,
        signed: sig.signed,
        signedBy: sig.signedBy,
        settlementStatus: d.stanRozliczenia?.status || 'OTWARTA',
        linkedDocNumbers: Array.isArray(d.stanRozliczenia?.powiazaneDokumenty)
          ? d.stanRozliczenia!.powiazaneDokumenty
          : [],
      };
    })
    .sort((a, b) => compareDocumentDates(b.issueDate, a.issueDate));

  // Graf parowań WZ ↔ FV z wszystkich rozliczeń tej budowy
  const grafParowan: SiteDossierPairingLink[] = siteSettlements
    .map((s) => ({
      settlementReportId: s.id,
      createdAtIso: s.createdAtIso,
      monthKey:
        (s.meta.monthKey && /^\d{4}-\d{2}$/.test(s.meta.monthKey) ? s.meta.monthKey : '') ||
        String(s.createdAtIso || nowIso).slice(0, 7),
      supplierName: s.meta.supplierName || 'Nieznany dostawca',
      invoiceNumbers: s.meta.invoiceNumbers ?? [],
      matchedWzNumbers: s.meta.wzNumbersMatched ?? [],
      unmatchedWzNumbers: s.meta.wzNumbersUnmatched ?? [],
      sumaFvNetto: Number(s.bilans?.sumaFakturNetto ?? 0),
      sumaWzNetto: Number(s.bilans?.sumaSparowanychWzNetto ?? 0),
      rabatNetto: Number(s.bilans?.zaoszczedzonyRabatNetto ?? 0),
      etapAkceptacji: s.obiegAkceptacji?.etap || 'DO_AKCEPTACJI_BIURA',
      pieczatki: (s.obiegAkceptacji?.pieczatki ?? []).map((p) => ({
        rola: p.rola,
        osoba: p.osoba,
        decyzja: p.decyzja,
        czasIso: p.czasIso,
      })),
    }))
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

  // Wirtualne korekty Dyrektora (przeniesienia między budowami oraz podziały procentowe/kwotowe)
  let przeniesieniaWychodzaceNetto = 0;
  let przeniesieniaPrzychodzaceNetto = 0;
  let liczbaPozycjiSkorygowanych = 0;
  const podzialyWirtualne: Array<{
    sourceSite: string;
    targetSite: string;
    productName: string;
    invoiceNumber: string;
    amountNet: number;
    note?: string;
  }> = [];

  for (const s of params.settlements) {
    const edits = s.korektyDyrektora ?? {};
    const sourceNorm = normalizePolishKey(s.meta?.siteName || '');
    const isSource = sourceNorm === targetNorm;
    for (const line of s.powiazaniaPozycji ?? []) {
      const ov = edits[line.id];
      if (!ov) continue;
      const lineNet = Number(line.invoiceNetValue ?? 0);
      const hasAnyEdit = Boolean(
        ov.category?.trim() ||
          ov.directorNote?.trim() ||
          (ov.reassignedSiteName && normalizePolishKey(ov.reassignedSiteName) !== sourceNorm) ||
          (Array.isArray(ov.virtualSplit) && ov.virtualSplit.length > 0) ||
          (ov.customFields && Object.keys(ov.customFields).length > 0)
      );
      if (isSource && hasAnyEdit) {
        liczbaPozycjiSkorygowanych += 1;
      }

      if (Array.isArray(ov.virtualSplit) && ov.virtualSplit.length > 0) {
        for (const sp of ov.virtualSplit) {
          const spTargetNorm = normalizePolishKey(sp.siteName);
          const amt = round2(Number(sp.amountNet ?? 0));
          if (amt <= 0) continue;
          if (isSource && spTargetNorm !== targetNorm) {
            przeniesieniaWychodzaceNetto = round2(przeniesieniaWychodzaceNetto + amt);
            podzialyWirtualne.push({
              sourceSite: s.meta.siteName,
              targetSite: sp.siteName,
              productName: line.invoiceProductName,
              invoiceNumber: line.invoiceNumber,
              amountNet: amt,
              ...(sp.note ? { note: sp.note } : {}),
            });
          } else if (!isSource && spTargetNorm === targetNorm) {
            przeniesieniaPrzychodzaceNetto = round2(przeniesieniaPrzychodzaceNetto + amt);
            podzialyWirtualne.push({
              sourceSite: s.meta.siteName,
              targetSite: sp.siteName,
              productName: line.invoiceProductName,
              invoiceNumber: line.invoiceNumber,
              amountNet: amt,
              ...(sp.note ? { note: sp.note } : {}),
            });
          }
        }
      } else if (ov.reassignedSiteName?.trim()) {
        const destNorm = normalizePolishKey(ov.reassignedSiteName);
        if (isSource && destNorm !== targetNorm) {
          przeniesieniaWychodzaceNetto = round2(przeniesieniaWychodzaceNetto + lineNet);
          podzialyWirtualne.push({
            sourceSite: s.meta.siteName,
            targetSite: ov.reassignedSiteName,
            productName: line.invoiceProductName,
            invoiceNumber: line.invoiceNumber,
            amountNet: round2(lineNet),
            ...(ov.directorNote ? { note: ov.directorNote } : {}),
          });
        } else if (!isSource && destNorm === targetNorm) {
          przeniesieniaPrzychodzaceNetto = round2(przeniesieniaPrzychodzaceNetto + lineNet);
          podzialyWirtualne.push({
            sourceSite: s.meta.siteName,
            targetSite: ov.reassignedSiteName,
            productName: line.invoiceProductName,
            invoiceNumber: line.invoiceNumber,
            amountNet: round2(lineNet),
            ...(ov.directorNote ? { note: ov.directorNote } : {}),
          });
        }
      }
    }
  }

  const bilansPoKorektachNetto = round2(
    totalInvNet - przeniesieniaWychodzaceNetto + przeniesieniaPrzychodzaceNetto
  );

  // Umowy, aneksy i protokoły przypisane do budowy (lub powiązane w rozliczeniach)
  const matchedContextIds = new Set<string>();
  for (const s of siteSettlements) {
    for (const cid of s.meta.contextDocIdsMatched ?? []) {
      if (cid) matchedContextIds.add(cid);
    }
  }
  const siteContextDocs = (params.contextDocuments ?? []).filter((cd) => {
    const cdSite = normalizePolishKey(
      cd.budowa?.przypisanaBudowa || cd.budowa?.surowyTekstZBudowy || ''
    );
    return cdSite === targetNorm || matchedContextIds.has(cd.meta?.documentId);
  });

  const umowyIProtokoly: SiteDossierContractSummary[] = siteContextDocs.map((cd) => {
    const blanks = normalizeContractBlankFields(cd);
    const unfilledCount = blanks.filter((b) => !String(b.value ?? '').trim()).length;
    return {
      documentId: cd.meta.documentId,
      typ: cd.dokument.typ,
      numer: cd.dokument.numer || cd.meta.documentId,
      dataWystawienia: cd.dokument.dataWystawienia || '',
      ...(cd.dokument.okresOd ? { okresOd: cd.dokument.okresOd } : {}),
      ...(cd.dokument.okresDo ? { okresDo: cd.dokument.okresDo } : {}),
      dostawcaNazwa: cd.dostawca?.nazwa || 'Nieznany wykonawca',
      dostawcaNip: cd.dostawca?.nip || '',
      modelRozliczenia: cd.warunkiFinansowe?.modelRozliczenia || 'INNY',
      limitKwotyNetto: cd.warunkiFinansowe?.limitKwotyNetto ?? null,
      terminPlatnosciDni: cd.warunkiFinansowe?.terminPlatnosciDni ?? null,
      kaucjaGwarancyjna: cd.warunkiFinansowe?.kaucjaGwarancyjna ?? null,
      ...(cd.warunkiFinansowe?.gwarancjaMiesiace !== undefined
        ? { gwarancjaMiesiace: cd.warunkiFinansowe.gwarancjaMiesiace }
        : {}),
      ...(cd.warunkiFinansowe?.karaDziennaProcent !== undefined
        ? { karaDziennaProcent: cd.warunkiFinansowe.karaDziennaProcent }
        : {}),
      ...(cd.warunkiFinansowe?.karaMaksymalnaProcent !== undefined
        ? { karaMaksymalnaProcent: cd.warunkiFinansowe.karaMaksymalnaProcent }
        : {}),
      protocolPolicy: getContractProtocolPolicy(cd),
      audytMatematycznyStatus: cd.audytMatematycznyKontraktu?.status || 'BEZ_TABELI_KWOTOWEJ',
      wymaganeDokumentyPrzedFaktura: cd.warunkiFinansowe?.wymaganeDokumentyPrzedFaktura ?? [],
      zobowiazaniaIAlertyDlaRozliczenia: cd.zobowiazaniaIAlertyDlaRozliczenia ?? [],
      liczbaPozycji: Array.isArray(cd.tabelaPozycjiUmownych) ? cd.tabelaPozycjiUmownych.length : 0,
      niewypelnionePolaCount: unfilledCount,
      streszczeniePl: String(cd.streszczeniePl || '').slice(0, 400),
      ...(cd.meta.storagePath ? { storagePath: cd.meta.storagePath } : {}),
    };
  });

  // Podsumowanie postępu umów, przypomnień o protokołach, ostrzeżeń i ręcznych akceptacji matematycznych
  const postepUmowByContract = new Map<string, ContractStageProgress>();
  const przypomnieniaProtokolow: SiteDossierAuditsSummary['przypomnieniaProtokolow'] = [];
  const uwagiKontraktoweIHistoryczne: SiteDossierAuditsSummary['uwagiKontraktoweIHistoryczne'] = [];

  for (const s of siteSettlements) {
    const mKey =
      (s.meta.monthKey && /^\d{4}-\d{2}$/.test(s.meta.monthKey) ? s.meta.monthKey : '') ||
      String(s.createdAtIso || nowIso).slice(0, 7);
    for (const cp of s.postepUmow ?? []) {
      const key = cp.contractDocumentId || cp.contractNumber;
      const prev = postepUmowByContract.get(key);
      if (!prev || cp.settledNet >= prev.settledNet) {
        postepUmowByContract.set(key, cp);
      }
    }
    for (const pr of s.przypomnieniaProtokolow ?? []) {
      przypomnieniaProtokolow.push({
        settlementReportId: s.id,
        monthKey: mKey,
        supplierName: s.meta.supplierName || 'Nieznany dostawca',
        title: String(pr.messagePl || pr.missingWzNumber || 'Brak protokołu odbioru').slice(0, 240),
        ...(pr.invoiceNumber ? { invoiceNumber: pr.invoiceNumber } : {}),
      });
    }
    for (const w of s.uwagiKontraktoweIHistoryczne ?? []) {
      uwagiKontraktoweIHistoryczne.push({
        settlementReportId: s.id,
        monthKey: mKey,
        supplierName: s.meta.supplierName || 'Nieznany dostawca',
        kind: w.kind,
        severity: w.severity,
        titlePl: w.titlePl,
        detailPl: w.detailPl,
        ...(w.invoiceNumber ? { invoiceNumber: w.invoiceNumber } : {}),
        ...(w.contractNumber ? { contractNumber: w.contractNumber } : {}),
      });
    }
  }

  const akceptacjeMatematyczneBiura: SiteDossierAuditsSummary['akceptacjeMatematyczneBiura'] = [];
  for (const d of siteDocs) {
    const acc = d.audytMatematyczny?.zaakceptowanoPrzezBiuro;
    if (acc && acc.osoba) {
      akceptacjeMatematyczneBiura.push({
        documentId: d.meta.documentId,
        documentNumber: d.dokument.numer || d.meta.documentId,
        supplierName: d.dostawca?.nazwa || 'Nieznany dostawca',
        osoba: acc.osoba,
        ...(acc.rola ? { rola: acc.rola } : {}),
        czasIso: acc.czasIso,
        ...(acc.notatka ? { notatka: acc.notatka } : {}),
      });
    }
  }

  const podsumowanieAudytowIRozliczen: SiteDossierAuditsSummary = {
    postepUmow: Array.from(postepUmowByContract.values()),
    liczbaPrzypomnienProtokolow: przypomnieniaProtokolow.length,
    przypomnieniaProtokolow: przypomnieniaProtokolow.slice(0, 60),
    liczbaUwagKontraktowychIHistorycznych: uwagiKontraktoweIHistoryczne.length,
    uwagiKontraktoweIHistoryczne: uwagiKontraktoweIHistoryczne.slice(0, 80),
    akceptacjeMatematyczneBiura: akceptacjeMatematyczneBiura.slice(0, 60),
  };

  let dossier: SiteDossierRecord = {
    id: toSiteDossierId(params.siteName),
    formatVersion: 'QDLATY_SITE_DOSSIER_V1',
    meta: {
      ...(params.siteMeta?.id ? { siteId: params.siteMeta.id } : {}),
      siteName: params.siteName,
      aliases: Array.isArray(params.siteMeta?.aliases) ? params.siteMeta!.aliases : [],
      ...(params.siteMeta?.managerName ? { managerName: params.siteMeta.managerName } : {}),
      ...(allDates.length > 0 ? { firstActivityDate: allDates[0] } : {}),
      ...(allDates.length > 0 ? { lastActivityDate: allDates[allDates.length - 1] } : {}),
      updatedAtIso: nowIso,
    },
    bilansCalkowity: {
      sumaFakturNetto: totalInvNet,
      sumaSparowanychWzNetto: totalWzNet,
      zaoszczedzonyRabatNetto: totalDiscNet,
      sredniRabatProcent,
      sumaDrobnychWydatkow: totalExpenses,
      liczbaRozliczen: siteSettlements.length,
      liczbaFaktur: allInvoicesDocsCount,
      liczbaWz: allWzDocsCount,
      otwarteAlerty: totalAlerts,
      procentPodpisanychFaktur,
    },
    miesiace,
    dostawcy: Array.from(supplierMap.values()).sort(
      (a, b) => b.sumaFakturNetto - a.sumaFakturNetto
    ),
    kategorieMaterialow,
    indeksMaterialow,
    stanPodpisowIObiegu: {
      podpisaneFaktury: signedInvoicesTotal,
      niepodpisaneFaktury: allInvoicesDocsCount - signedInvoicesTotal,
      unsignedDocNumbers: unsignedDocNumbers.slice(0, 40),
      lastAuditIso: nowIso,
    },
    wiedzaZRaportowAi: params.existingDossier?.wiedzaZRaportowAi ?? [],
    sekcjeDodatkowe: params.existingDossier?.sekcjeDodatkowe ?? {},
    rejestrDokumentow,
    grafParowan,
    ...(params.existingDossier?.lancuchWiedzy
      ? { lancuchWiedzy: params.existingDossier.lancuchWiedzy }
      : {}),
    umowyIProtokoly,
    podsumowanieAudytowIRozliczen,
    korektyDyrektora: {
      przeniesieniaWychodzaceNetto,
      przeniesieniaPrzychodzaceNetto,
      bilansPoKorektachNetto,
      liczbaPozycjiSkorygowanych,
      podzialyWirtualne: podzialyWirtualne.slice(0, 100),
    },
  };

  for (const aiRep of siteAiReports) {
    dossier = appendAiReportToDossier(dossier, aiRep);
  }

  return dossier;
}
