import Big from 'big.js';
import type { BoundingBox, DocumentGatekeeperClassification } from './types';

export const CONTEXT_DOCUMENTS_COLLECTION = 'fintable_context_documents';

export type ContextDocumentType =
  | 'UMOWA'
  | 'ANEKS'
  | 'ZLECENIE'
  | 'PROTOKOL_ODBIORU'
  | 'OFERTA_WARUNKI'
  | 'INNY_KONTEKSTOWY';

export type ContractSettlementModel =
  | 'RYCZALT'
  | 'ETAPOWY'
  | 'STAWKI_JEDNOSTKOWE'
  | 'KOSZTORYS_POWYKONAWCZY'
  | 'NIEOKRESLONY';

export interface ContractLineItem {
  lp: number;
  opis: string;
  ilosc: number | null;
  jm: string | null;
  cenaJednNetto: number | null;
  wartoscNetto: number | null;
  etapLubUwagi?: string;
  bbox?: BoundingBox;
}

export interface ContractFinancialTerms {
  modelRozliczenia: ContractSettlementModel;
  limitKwotyNetto: number | null;
  limitKwotyBrutto: number | null;
  terminPlatnosciDni: number | null;
  formaPlatnosci: string | null;
  wymaganeDokumentyPrzedFaktura: string[];
  kaucjaGwarancyjna: string | null;
  /** Ustrukturyzowane pola formalne z umowy (zsynchronizowane z polaWykropkowane). */
  gwarancjaMiesiace?: number | null;
  karaDziennaProcent?: number | null;
  karaMaksymalnaProcent?: number | null;
}

export interface ContractMathAudit {
  status: 'SPÓJNY_MATEMATYCZNIE' | 'ROZBIEŻNOŚĆ_DO_WERYFIKACJI' | 'BEZ_TABELI_KWOTOWEJ';
  sumaPozycjiNetto: number | null;
  limitDeklarowanyNetto: number | null;
  roznicaNetto: number | null;
  bledneWierszeLp: number[];
  podsumowanie: string;
}

export type ContractBlankFieldTarget =
  | 'CONTRACT_NUMBER'
  | 'UNIT_RATE_NET'
  | 'TOTAL_LIMIT_NET'
  | 'START_DATE'
  | 'END_DATE'
  | 'STAGE_DEADLINE'
  | 'PAYMENT_DAYS'
  | 'WARRANTY_MONTHS'
  | 'PENALTY_DAILY_PCT'
  | 'PENALTY_CAP_PCT'
  | 'SIGNATURES'
  | 'CUSTOM';

export interface ContractBlankField {
  id: string;
  label: string;
  paragraf?: string;
  target: ContractBlankFieldTarget;
  stageLp?: number;
  value: string | null;
  requiredForSettlement: boolean;
  /** Opcjonalne współrzędne podświetlenia w Porównywarce UI (0..1000). */
  bbox?: BoundingBox;
  /** Numer strony dokumentu (1-indeksowany). */
  pageNumber?: number;
}

export interface ContextDocumentRecord {
  meta: {
    documentId: string;
    rodzinaDokumentu: 'KONTRAKTY_I_KONTEKST';
    ksiegujJakoKoszt: false;
    processedAtIso: string;
    modelUsed: string;
    originalFileName?: string;
    originalMimeType?: string;
    storagePath?: string;
    actorName?: string;
    duplicateOfDocumentId?: string;
    updatedExistingDuplicate?: boolean;
    klasyfikacjaBramkarza?: DocumentGatekeeperClassification;
  };
  dostawca: {
    nazwa: string;
    nip: string;
    rola?: string;
    adres?: string;
  };
  nabywca: {
    nazwa: string;
    nip: string;
    adres?: string;
  };
  dokument: {
    typ: ContextDocumentType;
    podtypKod?: string;
    numer: string;
    dataWystawienia: string;
    okresOd?: string;
    okresDo?: string;
    nadrzednyDokumentNumer?: string;
    waluta: string;
  };
  budowa: {
    przypisanaBudowa: string | null;
    budowaId: string | null;
    statusDopasowania: 'AUTO_MATCHED' | 'NEEDS_CONFIRMATION' | 'UNMATCHED';
    surowyTekstZBudowy: string | null;
  };
  warunkiFinansowe: ContractFinancialTerms;
  tabelaPozycjiUmownych: ContractLineItem[];
  audytMatematycznyKontraktu: ContractMathAudit;
  zobowiazaniaIAlertyDlaRozliczenia: string[];
  /** Wykryte niewypełnione / wykropkowane miejsca (np. „......” we wzorze umowy do uzupełnienia). */
  polaDoUzupelnienia?: string[];
  /** Ustrukturyzowana lista wszystkich wykropkowanych pól z edytowalnymi wartościami. */
  polaWykropkowane?: ContractBlankField[];
  /** Polityka protokołów odbioru dla tej umowy: domyślnie 'WARN' (przypomnienie bez blokady). */
  protocolPolicy?: 'REQUIRED' | 'WARN' | 'NONE';
  streszczeniePl: string;
}

export type ContextDocumentAnalysisResult =
  | {
      rerouteToFinancialAgent: true;
      suggestedFinancialDocType: string;
      reason: string;
    }
  | {
      rerouteToFinancialAgent: false;
      record: ContextDocumentRecord;
    };

function round2(b: Big): number {
  return Number(b.toFixed(2));
}

/**
 * Deterministycznie sprawdza tabelę kwotową umowy / zlecenia / protokołu odbioru (0 zł AI, big.js).
 */
export function verifyContractTableMath(
  items: ContractLineItem[],
  declaredLimitNet?: number | null
): ContractMathAudit {
  const itemsWithAmount = (items ?? []).filter(
    (it) => typeof it.wartoscNetto === 'number' && Number.isFinite(it.wartoscNetto)
  );

  if (itemsWithAmount.length === 0) {
    return {
      status: 'BEZ_TABELI_KWOTOWEJ',
      sumaPozycjiNetto: null,
      limitDeklarowanyNetto:
        typeof declaredLimitNet === 'number' && Number.isFinite(declaredLimitNet)
          ? round2(new Big(declaredLimitNet))
          : null,
      roznicaNetto: null,
      bledneWierszeLp: [],
      podsumowanie: 'Brak tabeli kwotowej do weryfikacji arytmetycznej.',
    };
  }

  let sum = new Big(0);
  const bledneWierszeLp: number[] = [];

  for (const it of items ?? []) {
    if (typeof it.wartoscNetto === 'number' && Number.isFinite(it.wartoscNetto)) {
      const valBig = new Big(it.wartoscNetto);
      sum = sum.plus(valBig);

      if (
        typeof it.ilosc === 'number' &&
        Number.isFinite(it.ilosc) &&
        typeof it.cenaJednNetto === 'number' &&
        Number.isFinite(it.cenaJednNetto)
      ) {
        const expected = new Big(round2(new Big(it.ilosc).times(new Big(it.cenaJednNetto))));
        const diff = expected.minus(valBig).abs();
        if (diff.gt(new Big(0.02))) {
          bledneWierszeLp.push(it.lp);
        }
      }
    }
  }

  const sumaPozycjiNetto = round2(sum);
  const hasLimit = typeof declaredLimitNet === 'number' && Number.isFinite(declaredLimitNet);
  const limitDeklarowanyNetto = hasLimit ? round2(new Big(declaredLimitNet)) : null;
  const roznicaNetto = hasLimit ? round2(sum.minus(new Big(declaredLimitNet))) : null;
  const limitMismatch = hasLimit && Math.abs(roznicaNetto ?? 0) > 0.02;

  if (bledneWierszeLp.length === 0 && !limitMismatch) {
    return {
      status: 'SPÓJNY_MATEMATYCZNIE',
      sumaPozycjiNetto,
      limitDeklarowanyNetto,
      roznicaNetto,
      bledneWierszeLp: [],
      podsumowanie: hasLimit
        ? `Tabela spójna: suma pozycji ${sumaPozycjiNetto.toFixed(2)} zł netto zgadza się z limitem ${limitDeklarowanyNetto?.toFixed(2)} zł.`
        : `Tabela spójna: suma ${itemsWithAmount.length} pozycji wynosi ${sumaPozycjiNetto.toFixed(2)} zł netto.`,
    };
  }

  const parts: string[] = [];
  if (bledneWierszeLp.length > 0) {
    parts.push(`rozbieżność iloczynu w wierszach lp: ${bledneWierszeLp.join(', ')}`);
  }
  if (limitMismatch && roznicaNetto !== null) {
    parts.push(
      `suma pozycji (${sumaPozycjiNetto.toFixed(2)} zł) różni się od limitu (${limitDeklarowanyNetto?.toFixed(2)} zł) o ${roznicaNetto.toFixed(2)} zł`
    );
  }

  return {
    status: 'ROZBIEŻNOŚĆ_DO_WERYFIKACJI',
    sumaPozycjiNetto,
    limitDeklarowanyNetto,
    roznicaNetto,
    bledneWierszeLp,
    podsumowanie: `Wykryto niezgodność: ${parts.join('; ')}.`,
  };
}

/**
 * Tworzy zwięzłe podsumowanie dokumentów umownych / protokołów do promptu `compile-settlement-schema`.
 */
export function summarizeContextDocsForSettlement(
  docs: ContextDocumentRecord[],
  maxDocs = 5
) {
  return (docs ?? []).slice(0, maxDocs).map((d) => {
    const blanks = normalizeContractBlankFields(d);
    const unfilledCount = blanks.filter((b) => !String(b.value ?? '').trim()).length;
    return {
      documentId: d.meta.documentId,
      ksiegujJakoKoszt: false as const,
      typ: d.dokument.typ,
      numer: d.dokument.numer,
      dataWystawienia: d.dokument.dataWystawienia,
      okres:
        d.dokument.okresOd || d.dokument.okresDo
          ? `${d.dokument.okresOd ?? '—'} .. ${d.dokument.okresDo ?? '—'}`
          : undefined,
      nadrzednyDokumentNumer: d.dokument.nadrzednyDokumentNumer,
      dostawca: d.dostawca,
      budowa: d.budowa.przypisanaBudowa || d.budowa.surowyTekstZBudowy || null,
      protocolPolicy: getContractProtocolPolicy(d),
      niewypelnionePolaCount: unfilledCount,
      warunkiFinansowe: d.warunkiFinansowe,
      tabelaPozycjiUmownych: (d.tabelaPozycjiUmownych ?? []).slice(0, 12),
      audytMatematycznyStatus: d.audytMatematycznyKontraktu.status,
      zobowiazaniaIAlertyDlaRozliczenia: d.zobowiazaniaIAlertyDlaRozliczenia,
      ...(Array.isArray(d.polaDoUzupelnienia) && d.polaDoUzupelnienia.length > 0
        ? { polaDoUzupelnienia: d.polaDoUzupelnienia }
        : {}),
      streszczeniePl: d.streszczeniePl,
    };
  });
}

/**
 * Deterministyczna bramka po Etapie 1 OCR decydująca, czy dokument należy przekazać
 * do izolowanego Specjalisty ds. Umów i Protokołów (`runContextDocumentAgent`).
 * Chroni przed fałszywym przekierowaniem faktur, WZ, paragonów, proform i rezerwacji towaru.
 */
export function shouldHandoffToContextDocumentSpecialist(input: {
  detectedDocType: string;
  rawTitleHeader?: string | null;
  documentNumber?: string | null;
  rawHeaders?: string[] | null;
  isContractOrProtocolFlag?: boolean;
}): { shouldHandoff: boolean; reason: string } {
  const docType = String(input.detectedDocType || '').trim().toUpperCase();
  const title = String(input.rawTitleHeader || '').trim();
  const titleNorm = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l');
  const numNorm = String(input.documentNumber || '')
    .trim()
    .toLowerCase();

  // 1. Twarda blokada dla wszystkich jawnych dokumentów księgowo-magazynowych i rezerwacyjnych
  const explicitFinancialTypes = new Set([
    'FAKTURA_VAT',
    'FAKTURA_ZALICZKOWA',
    'WZ',
    'PARAGON',
    'KOREKTA',
    'RACHUNEK',
    'PROFORMA',
  ]);
  if (explicitFinancialTypes.has(docType)) {
    return { shouldHandoff: false, reason: `Typ finansowy/magazynowy (${docType})` };
  }

  const financialTitleRe =
    /\b(faktura|rachunek|paragon|proforma|korekta|wydanie\s*zewn|wydanie\s*-\s*przelew|dokument\s*wz|\bwz\b|\bwzp\b|\bwzt\b|cmr|list\s*przewozowy|kwit\s*wagowy|rezerwacja\s*towaru|potwierdzenie\s*zamowienia)\b/;
  if (financialTitleRe.test(titleNorm) || /^(fv|fa|fs|fz|fk|wz|wzp|wzt|par)\b/.test(numNorm)) {
    return { shouldHandoff: false, reason: 'Tytuł lub numer wskazuje na dokument finansowy/magazynowy' };
  }

  // 2. Wyraźny sygnał z Etapu 1 AI lub z nagłówka głównego dokumentu (bez fałszywego tokenu "wzorzec umowy")
  const cleanTitleWithoutFalsePattern = titleNorm.replace(/\bwzorzec\s+umowy\b/g, '').trim();
  const contractTitleRe =
    /\b(umowa\b|aneks\s+(?:nr|do\s+umowy)|protokol\s+odbioru|protokol\s+czesciowy|protokol\s+koncowy|protokol\s+obmiaru|zlecenie\s+(?:nr|wykonania|robot|uslug)|warunki\s+handlowe|oferta\s+handlowa|oferta\s+cenowa)\b/;

  const matchedTitle = contractTitleRe.test(cleanTitleWithoutFalsePattern);
  if (input.isContractOrProtocolFlag === true || matchedTitle) {
    return {
      shouldHandoff: true,
      reason: matchedTitle
        ? `Wykryto tytuł dokumentu umownego/odbiorowego: „${title}”`
        : 'Etap 1 rozpoznał strukturę paragrafową umowy / aneksu / protokołu odbioru',
    };
  }

  return { shouldHandoff: false, reason: 'Brak cech umowy/protokołu' };
}

function normalizeTextForBlank(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l');
}

function romanToStageLp(raw: string): number | undefined {
  const m = /\betap[a-z]*\s+(iv|iii|ii|i|[1-9])\b/i.exec(raw);
  if (!m) return undefined;
  const tok = m[1].toUpperCase();
  if (tok === 'I') return 1;
  if (tok === 'II') return 2;
  if (tok === 'III') return 3;
  if (tok === 'IV') return 4;
  const n = Number(tok);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function classifyBlankField(rawLabel: string, idx: number, record?: ContextDocumentRecord): ContractBlankField {
  const cleanLabel = rawLabel.trim();
  const parMatch = /\((§\s*[^)]+)\)/.exec(cleanLabel);
  const paragraf = parMatch ? parMatch[1].trim() : undefined;
  const labelWithoutPar = cleanLabel.replace(/\s*\(§\s*[^)]+\)\s*/g, '').trim() || cleanLabel;
  const norm = normalizeTextForBlank(labelWithoutPar);

  let target: ContractBlankFieldTarget = 'CUSTOM';
  let requiredForSettlement = false;
  let stageLp: number | undefined;
  let value: string | null = null;

  if (/numer\s+umowy|nr\s+umowy|numer\s+dokumentu/.test(norm)) {
    target = 'CONTRACT_NUMBER';
    requiredForSettlement = true;
    const docNum = (record?.dokument?.numer || '').trim();
    if (docNum && !/do\s+uzup|brak-nr|\.\.\./i.test(docNum)) {
      value = docNum;
    }
  } else if (/stawk/.test(norm)) {
    target = 'UNIT_RATE_NET';
    requiredForSettlement = true;
    const firstRate = record?.tabelaPozycjiUmownych?.find(
      (it) => typeof it.cenaJednNetto === 'number' && Number.isFinite(it.cenaJednNetto)
    )?.cenaJednNetto;
    if (typeof firstRate === 'number') value = firstRate.toFixed(2).replace('.', ',');
  } else if (/limit|wartosc\s+umowy|wynagrodzenie\s+cal/.test(norm)) {
    target = 'TOTAL_LIMIT_NET';
    requiredForSettlement = true;
    const lim = record?.warunkiFinansowe?.limitKwotyNetto;
    if (typeof lim === 'number' && Number.isFinite(lim)) value = lim.toFixed(2).replace('.', ',');
  } else if (/termin\s+platnosci|platnosc.*dni/.test(norm)) {
    target = 'PAYMENT_DAYS';
    requiredForSettlement = true;
    const pd = record?.warunkiFinansowe?.terminPlatnosciDni;
    if (typeof pd === 'number' && Number.isFinite(pd)) value = String(pd);
  } else if (/rozpocz/.test(norm)) {
    target = 'START_DATE';
    value = record?.dokument?.okresOd || null;
  } else if (/zakoncz/.test(norm)) {
    target = 'END_DATE';
    value = record?.dokument?.okresDo || null;
  } else if (/termin\s+etap|etap/.test(norm)) {
    target = 'STAGE_DEADLINE';
    stageLp = romanToStageLp(labelWithoutPar);
  } else if (/gwaranc/.test(norm)) {
    target = 'WARRANTY_MONTHS';
  } else if (/maksymaln.*kar|kar.*nie\s+wiecej|limit\s+kar/.test(norm)) {
    target = 'PENALTY_CAP_PCT';
  } else if (/kar/.test(norm)) {
    target = 'PENALTY_DAILY_PCT';
  } else if (/podpis/.test(norm)) {
    target = 'SIGNATURES';
  }

  return {
    id: `blank_${target.toLowerCase()}_${stageLp ?? idx + 1}`,
    label: labelWithoutPar,
    ...(paragraf ? { paragraf } : {}),
    target,
    ...(stageLp ? { stageLp } : {}),
    value,
    requiredForSettlement,
  };
}

/**
 * Zwraca spójną, ustrukturyzowaną listę wszystkich wykropkowanych pól wzoru umowy.
 * Mapuje wstecznie starsze rekordy posiadające wyłącznie `polaDoUzupelnienia: string[]`.
 */
export function normalizeContractBlankFields(record: ContextDocumentRecord): ContractBlankField[] {
  if (Array.isArray(record.polaWykropkowane) && record.polaWykropkowane.length > 0) {
    return record.polaWykropkowane.map((f, idx) => ({
      ...f,
      id: f.id || `blank_${idx + 1}`,
      value: f.value === undefined ? null : f.value,
    }));
  }
  const raw = Array.isArray(record.polaDoUzupelnienia) ? record.polaDoUzupelnienia : [];
  return raw
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .map((label, idx) => classifyBlankField(label, idx, record));
}

function isPlaceholderContractNumber(num: string): boolean {
  const clean = String(num || '').trim().toLowerCase();
  return !clean || /do\s+uzup|brak-nr|wzor|\.\.\./i.test(clean);
}

/**
 * Wykrywa, czy dana umowa/aneks/protokół istnieje już w `fintable_context_documents`,
 * aby zapobiec powielaniu tej samej umowy przy ponownym wgraniu lub kliknięciu „Ponów”.
 */
export function findDuplicateContextDocument(
  candidate: ContextDocumentRecord,
  existingDocs: ContextDocumentRecord[]
): ContextDocumentRecord | null {
  const normNip = (v: string) => String(v || '').replace(/\D+/g, '');
  const candNip = normNip(candidate.dostawca?.nip || '');
  const candType = candidate.dokument?.typ;
  const candNum = String(candidate.dokument?.numer || '').trim().toLowerCase();
  const candDate = String(candidate.dokument?.dataWystawienia || '').trim();
  const candSite = String(
    candidate.budowa?.przypisanaBudowa || candidate.budowa?.surowyTekstZBudowy || ''
  )
    .trim()
    .toLowerCase();
  const candItemsLen = candidate.tabelaPozycjiUmownych?.length ?? 0;

  for (const ex of existingDocs) {
    if (!ex?.meta?.documentId || ex.meta.documentId === candidate.meta?.documentId) continue;
    if (ex.dokument?.typ !== candType) continue;
    const exNip = normNip(ex.dostawca?.nip || '');
    const sameNip = candNip.length >= 6 && exNip === candNip;
    const sameName =
      !sameNip &&
      (ex.dostawca?.nazwa || '').trim().toLowerCase() ===
        (candidate.dostawca?.nazwa || '').trim().toLowerCase() &&
      (candidate.dostawca?.nazwa || '').trim().length > 3;
    if (!sameNip && !sameName) continue;

    // 1. Exact non-placeholder document number match
    const exNum = String(ex.dokument?.numer || '').trim().toLowerCase();
    if (!isPlaceholderContractNumber(candNum) && !isPlaceholderContractNumber(exNum) && candNum === exNum) {
      return ex;
    }

    // 2. Same blank/template contract re-uploaded (same issue date + same site or same stage count)
    const exDate = String(ex.dokument?.dataWystawienia || '').trim();
    const exSite = String(ex.budowa?.przypisanaBudowa || ex.budowa?.surowyTekstZBudowy || '')
      .trim()
      .toLowerCase();
    const exItemsLen = ex.tabelaPozycjiUmownych?.length ?? 0;

    if (
      candDate &&
      exDate === candDate &&
      ((candSite && exSite && (candSite === exSite || candSite.includes(exSite) || exSite.includes(candSite))) ||
        (candItemsLen > 0 && candItemsLen === exItemsLen))
    ) {
      return ex;
    }
  }

  return null;
}

/**
 * Zwraca etykietę polityki protokołu dla umowy.
 */
export function getContractProtocolPolicy(
  record: Pick<ContextDocumentRecord, 'protocolPolicy' | 'warunkiFinansowe'>
): 'REQUIRED' | 'WARN' | 'NONE' {
  if (record.protocolPolicy === 'REQUIRED' || record.protocolPolicy === 'NONE' || record.protocolPolicy === 'WARN') {
    return record.protocolPolicy;
  }
  const mentionsProtocol = (record.warunkiFinansowe?.wymaganeDokumentyPrzedFaktura ?? []).some((d) =>
    /protok/i.test(String(d))
  );
  return mentionsProtocol ? 'WARN' : 'NONE';
}

export interface GroupedContractDossier {
  groupKey: string;
  primary: ContextDocumentRecord;
  /** Najlepsza dostępna ścieżka skanu (dziedziczona z kopii, jeśli główny rekord nie ma skanu). */
  effectiveStoragePath: string | null;
  /** Pozostałe ścieżki skanów znalezione w grupie. */
  extraScanPaths: string[];
  /** Zduplikowane rekordy tej samej umowy (do scalenia/usunięcia 1 kliknięciem). */
  duplicateRecords: ContextDocumentRecord[];
  /** Podpięte dokumenty podrzędne (ANEKS, PROTOKOL_ODBIORU). */
  relatedDocs: ContextDocumentRecord[];
}

function normalizeDateKeyForGroup(raw: string): string {
  const s = String(raw || '').trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/.exec(s);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  return s.toLowerCase();
}

function normalizeContractorKeyForGroup(doc: ContextDocumentRecord): string {
  const nipDigits = String(doc.dostawca?.nip || '').replace(/\D+/g, '');
  if (nipDigits.length >= 6) return `nip:${nipDigits}`;
  const cleanName = String(doc.dostawca?.nazwa || '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return `name:${cleanName || 'nieznany'}`;
}

function scoreContractCompleteness(doc: ContextDocumentRecord): number {
  let score = 0;
  if (!isPlaceholderContractNumber(doc.dokument?.numer || '')) score += 20;
  if (typeof doc.warunkiFinansowe?.limitKwotyNetto === 'number' && doc.warunkiFinansowe.limitKwotyNetto > 0) {
    score += 15;
  }
  const blanks = normalizeContractBlankFields(doc);
  score += blanks.filter((b) => Boolean(b.value && String(b.value).trim())).length * 3;
  score += (doc.tabelaPozycjiUmownych ?? []).filter((it) => typeof it.cenaJednNetto === 'number').length * 10;
  if (doc.meta?.storagePath) score += 5;
  if (doc.protocolPolicy) score += 2;
  return score;
}

/**
 * Grupuje dokumenty kontekstowe dla widoku „Dokumenty i Obieg → Umowy i protokoły”
 * w czytelne Teczki Umów (1 karta zamiast wielu rozbitych kopii tej samej umowy),
 * dziedzicząc najlepszy dostępny skan `storagePath` oraz podpinając aneksy/protokoły.
 */
export function groupContextDocumentsForExplorer(
  docs: ContextDocumentRecord[]
): GroupedContractDossier[] {
  const baseContracts: ContextDocumentRecord[] = [];
  const childDocs: ContextDocumentRecord[] = [];

  for (const d of docs) {
    if (d.dokument?.typ === 'ANEKS' || d.dokument?.typ === 'PROTOKOL_ODBIORU') {
      childDocs.push(d);
    } else {
      baseContracts.push(d);
    }
  }

  // Group base contracts by contractor + type + site + normalized date (or same non-placeholder number)
  const groups = new Map<string, ContextDocumentRecord[]>();
  const keyByRealNumber = new Map<string, string>();

  for (const d of baseContracts) {
    const cKey = normalizeContractorKeyForGroup(d);
    const typ = d.dokument?.typ || 'UMOWA';
    const siteKey = String(d.budowa?.przypisanaBudowa || d.budowa?.surowyTekstZBudowy || '')
      .trim()
      .toLowerCase();
    const dateKey = normalizeDateKeyForGroup(d.dokument?.dataWystawienia || '');
    const docNum = String(d.dokument?.numer || '').trim().toLowerCase();

    const realNumKey = !isPlaceholderContractNumber(docNum) ? `${cKey}::${typ}::num:${docNum}` : null;
    const baseKey = `${cKey}::${typ}::${siteKey}::${dateKey}`;

    let targetKey = (realNumKey && keyByRealNumber.get(realNumKey)) || (groups.has(baseKey) ? baseKey : null);
    if (!targetKey) {
      targetKey = baseKey;
      if (realNumKey) keyByRealNumber.set(realNumKey, targetKey);
    } else if (realNumKey && !keyByRealNumber.has(realNumKey)) {
      keyByRealNumber.set(realNumKey, targetKey);
    }

    const arr = groups.get(targetKey) ?? [];
    arr.push(d);
    groups.set(targetKey, arr);
  }

  const dossiers: GroupedContractDossier[] = [];
  for (const [groupKey, records] of groups.entries()) {
    const sorted = [...records].sort((a, b) => {
      const diff = scoreContractCompleteness(b) - scoreContractCompleteness(a);
      if (diff !== 0) return diff;
      return String(b.meta?.processedAtIso || '').localeCompare(String(a.meta?.processedAtIso || ''));
    });
    const primary = sorted[0];
    const duplicateRecords = sorted.slice(1);
    const allPaths = Array.from(
      new Set(sorted.map((r) => r.meta?.storagePath).filter((p): p is string => Boolean(p)))
    );
    const effectiveStoragePath = primary.meta?.storagePath || allPaths[0] || null;
    const extraScanPaths = allPaths.filter((p) => p !== effectiveStoragePath);
    dossiers.push({
      groupKey,
      primary,
      effectiveStoragePath,
      extraScanPaths,
      duplicateRecords,
      relatedDocs: [],
    });
  }

  // Attach child ANEKS / PROTOKOL_ODBIORU docs to matching dossier
  for (const child of childDocs) {
    const childContractor = normalizeContractorKeyForGroup(child);
    const childSite = String(child.budowa?.przypisanaBudowa || child.budowa?.surowyTekstZBudowy || '')
      .trim()
      .toLowerCase();
    const parentNum = String(child.dokument?.nadrzednyDokumentNumer || '').trim().toLowerCase();

    let match = dossiers.find((dos) => {
      const pContractor = normalizeContractorKeyForGroup(dos.primary);
      if (pContractor !== childContractor) return false;
      if (parentNum && String(dos.primary.dokument?.numer || '').trim().toLowerCase() === parentNum) {
        return true;
      }
      const pSite = String(dos.primary.budowa?.przypisanaBudowa || dos.primary.budowa?.surowyTekstZBudowy || '')
        .trim()
        .toLowerCase();
      return Boolean(childSite && pSite && childSite === pSite);
    });
    if (!match) {
      match = dossiers.find((dos) => normalizeContractorKeyForGroup(dos.primary) === childContractor);
    }

    if (match) {
      match.relatedDocs.push(child);
    } else {
      dossiers.push({
        groupKey: `orphan_${child.meta.documentId}`,
        primary: child,
        effectiveStoragePath: child.meta?.storagePath || null,
        extraScanPaths: [],
        duplicateRecords: [],
        relatedDocs: [],
      });
    }
  }

  return dossiers.sort((a, b) =>
    String(b.primary.meta?.processedAtIso || '').localeCompare(String(a.primary.meta?.processedAtIso || ''))
  );
}

function parseContractNumberInput(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = String(raw).replace(/\s+/g, '').replace(',', '.').replace(/[^0-9.-]/g, '').trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * Synchronizuje uzupełnione przez użytkownika pola z `polaWykropkowane`
 * do ustrukturyzowanych pól `dokument`, `warunkiFinansowe` i `tabelaPozycjiUmownych[].etapLubUwagi`.
 */
export function syncBlankFieldsIntoContractRecord(
  record: ContextDocumentRecord,
  blanks: ContractBlankField[]
): ContextDocumentRecord {
  let nextNumer = record.dokument.numer;
  let nextOkresOd = record.dokument.okresOd;
  let nextOkresDo = record.dokument.okresDo;
  let nextPaymentDays = record.warunkiFinansowe.terminPlatnosciDni;
  let nextLimitNet = record.warunkiFinansowe.limitKwotyNetto;
  let nextWarrantyMonths = record.warunkiFinansowe.gwarancjaMiesiace ?? null;
  let nextPenaltyDaily = record.warunkiFinansowe.karaDziennaProcent ?? null;
  let nextPenaltyCap = record.warunkiFinansowe.karaMaksymalnaProcent ?? null;
  const nextItems = (record.tabelaPozycjiUmownych ?? []).map((it) => ({ ...it }));

  for (const field of blanks) {
    const val = field.value ? String(field.value).trim() : '';
    if (!val) continue;
    switch (field.target) {
      case 'CONTRACT_NUMBER':
        nextNumer = val;
        break;
      case 'START_DATE':
        nextOkresOd = val;
        break;
      case 'END_DATE':
        nextOkresDo = val;
        break;
      case 'PAYMENT_DAYS': {
        const n = parseContractNumberInput(val);
        if (n !== null && n >= 0) nextPaymentDays = Math.round(n);
        break;
      }
      case 'TOTAL_LIMIT_NET': {
        const n = parseContractNumberInput(val);
        if (n !== null && n >= 0) nextLimitNet = n;
        break;
      }
      case 'WARRANTY_MONTHS': {
        const n = parseContractNumberInput(val);
        if (n !== null && n >= 0) nextWarrantyMonths = Math.round(n);
        break;
      }
      case 'PENALTY_DAILY_PCT': {
        const n = parseContractNumberInput(val);
        if (n !== null && n >= 0) nextPenaltyDaily = n;
        break;
      }
      case 'PENALTY_CAP_PCT': {
        const n = parseContractNumberInput(val);
        if (n !== null && n >= 0) nextPenaltyCap = n;
        break;
      }
      case 'STAGE_DEADLINE': {
        if (field.stageLp) {
          const targetIdx = nextItems.findIndex((it, idx) => (it.lp || idx + 1) === field.stageLp);
          if (targetIdx >= 0) {
            const baseNote = (nextItems[targetIdx].etapLubUwagi || '')
              .replace(/\s*\|\s*Termin:\s*[^|]+/i, '')
              .replace(/^Termin:\s*[^|]+/i, '')
              .trim();
            nextItems[targetIdx].etapLubUwagi = baseNote
              ? `${baseNote} | Termin: ${val}`
              : `Termin: ${val}`;
          }
        }
        break;
      }
      default:
        break;
    }
  }

  const remainingLabels = blanks
    .filter((f) => !f.value || !String(f.value).trim())
    .map((f) => (f.paragraf ? `${f.label} (${f.paragraf})` : f.label));

  return {
    ...record,
    dokument: {
      ...record.dokument,
      numer: nextNumer,
      ...(nextOkresOd ? { okresOd: nextOkresOd } : {}),
      ...(nextOkresDo ? { okresDo: nextOkresDo } : {}),
    },
    warunkiFinansowe: {
      ...record.warunkiFinansowe,
      terminPlatnosciDni: nextPaymentDays,
      limitKwotyNetto: nextLimitNet,
      ...(nextWarrantyMonths !== null ? { gwarancjaMiesiace: nextWarrantyMonths } : {}),
      ...(nextPenaltyDaily !== null ? { karaDziennaProcent: nextPenaltyDaily } : {}),
      ...(nextPenaltyCap !== null ? { karaMaksymalnaProcent: nextPenaltyCap } : {}),
    },
    tabelaPozycjiUmownych: nextItems,
    polaWykropkowane: blanks,
    polaDoUzupelnienia: remainingLabels,
  };
}
