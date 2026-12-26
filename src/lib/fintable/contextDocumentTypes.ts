import Big from 'big.js';
import type { BoundingBox } from './types';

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
}

export interface ContractMathAudit {
  status: 'SPÓJNY_MATEMATYCZNIE' | 'ROZBIEŻNOŚĆ_DO_WERYFIKACJI' | 'BEZ_TABELI_KWOTOWEJ';
  sumaPozycjiNetto: number | null;
  limitDeklarowanyNetto: number | null;
  roznicaNetto: number | null;
  bledneWierszeLp: number[];
  podsumowanie: string;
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
  return (docs ?? []).slice(0, maxDocs).map((d) => ({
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
    warunkiFinansowe: d.warunkiFinansowe,
    tabelaPozycjiUmownych: (d.tabelaPozycjiUmownych ?? []).slice(0, 12),
    audytMatematycznyStatus: d.audytMatematycznyKontraktu.status,
    zobowiazaniaIAlertyDlaRozliczenia: d.zobowiazaniaIAlertyDlaRozliczenia,
    ...(Array.isArray(d.polaDoUzupelnienia) && d.polaDoUzupelnienia.length > 0
      ? { polaDoUzupelnienia: d.polaDoUzupelnienia }
      : {}),
    streszczeniePl: d.streszczeniePl,
  }));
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
