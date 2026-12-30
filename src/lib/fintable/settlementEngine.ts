// src/lib/fintable/settlementEngine.ts
//
// Deterministyczny silnik rozliczeń budów (WZ ↔ Faktura) dla QDŁATY OS — koszt wykonania: 0 zł.
// Realizuje gotowe funkcje składane w deklaratywnym `SettlementSchema`:
// - LINK_BY_SITE_POOL (np. Ogrodnik — brak numerów WZ na FV, łączenie po budowie + NIP)
// - LINK_BY_EXPLICIT_WZ_REFS (np. CMB — jawne numery WZ wypisane na fakturze + detektor brakujących WZ)
// - MATCH_BY_PRODUCT_CODE / MATCH_BY_LEARNED_ALIAS / MATCH_BY_NAME_AND_AGGREGATE (1:1 oraz suma wielu WZ)
// - DETECT_UNIT_CONVERSION (np. op./pal. ↔ szt. gdy wartość netto jest zgodna)
// - VERIFY_PRICE_WZ_GE_FV (cena WZ >= cena FV = zgodne z rabatem; FV > WZ = alert!)
// - SEPARATE_TRANSPORT_AND_PALLETS (wydzielenie transportu / HDS / kaucji paletowych)

import { deduplicateIncomingDocuments } from './documentDeduplication';
import { extractSiteLabel } from './documentsDatabaseAnalytics';
import { normalizeNip } from './mathEngine';
import {
  UNREADABLE_DOCUMENT_DATE_LABEL,
  compareDocumentDates,
  resolveDocumentDateKey,
  resolveDocumentMonthKey,
} from '../shared/date-utils';
import { getContractProtocolPolicy, type ContextDocumentRecord } from './contextDocumentTypes';
import type {
  BoundingBox,
  ContractProtocolPolicy,
  ContractStageProgress,
  ContractorTemplate,
  DocumentType,
  IncomingDocumentLineRow,
  IncomingDocumentRecord,
  SettlementApprovalStage,
  SettlementAuditExplanation,
  SettlementLearnedAlias,
  SettlementLineMatch,
  SettlementLineStatus,
  SettlementMissingWzAlert,
  SettlementOpenWzRemainder,
  SettlementOperationalWarning,
  SettlementReportRecord,
  SettlementRoutingInfo,
  SettlementRunResult,
  SettlementSchema,
  SettlementSemanticPairHint,
  SettlementStreamKind,
  SettlementStreamRule,
  SettlementTraceStep,
  SettlementUnmatchedWzSummary,
  SettlementVirtualStamp,
  SettlementWzSourceRef,
} from './types';

export function isSettlementInvoiceDoc(rec: IncomingDocumentRecord): boolean {
  return (
    rec.dokument.typ === 'FAKTURA_VAT' ||
    rec.dokument.typ === 'FAKTURA_ZALICZKOWA' ||
    rec.dokument.typ === 'KOREKTA' ||
    rec.dokument.typ === 'RACHUNEK'
  );
}

export function isSettlementWzDoc(rec: IncomingDocumentRecord): boolean {
  return rec.dokument.typ === 'WZ';
}

export function isSettlementCommercialDoc(rec: IncomingDocumentRecord): boolean {
  return (
    rec.dokument.typ === 'INNY' ||
    rec.dokument.typ === 'PROFORMA' ||
    rec.dokument.typ === 'PARAGON'
  );
}

export function inferCommercialSubtypeLabel(
  rec: IncomingDocumentRecord,
  templates?: ContractorTemplate[]
): string {
  if (rec.dokument.typ === 'WZ') return 'WZ';
  if (rec.dokument.typ === 'PROFORMA') return 'Proforma';
  if (rec.dokument.typ === 'PARAGON') return 'Paragon';

  const matchedTpl = templates?.find((t) => t.id === rec.meta.templateId);
  const haystack = normalizeSettlementText(
    [
      rec.dokument.numer,
      rec.meta.templateName,
      matchedTpl?.templateName,
      matchedTpl?.extractionRules?.classificationProfile?.documentSubtype,
      ...(matchedTpl?.extractionRules?.classificationProfile?.evidencePhrases ?? []),
      matchedTpl?.verbalDescription,
      String(rec.polaDodatkowe?.tytulDokumentu ?? ''),
      String(rec.polaDodatkowe?.opisSkrótowyJs ?? ''),
    ]
      .filter(Boolean)
      .join(' ')
  );

  if (/\brez\b|rezerwacj/.test(haystack)) return 'Rezerwacja towaru';
  if (/\bzam\b|zamowien/.test(haystack)) return 'Zamówienie';
  if (/oferta|wycena/.test(haystack)) return 'Oferta / wycena';
  if (/protokol/.test(haystack)) return 'Protokół';
  if (/umow/.test(haystack)) return 'Umowa';
  if (/zleceni/.test(haystack)) return 'Zlecenie';
  return rec.dokument.typ === 'INNY' ? 'Dokument wspierający' : rec.dokument.typ;
}

export function convertContextContractToVirtualRecord(
  ctx: ContextDocumentRecord
): IncomingDocumentRecord {
  const virtualId = `ctx_${ctx.meta.documentId}`;
  const items = Array.isArray(ctx.tabelaPozycjiUmownych) ? ctx.tabelaPozycjiUmownych : [];
  const rows: IncomingDocumentLineRow[] =
    items.length > 0
      ? items.map((it, idx) => ({
          lp: it.lp || idx + 1,
          zWydruku: {
            'Nazwa towaru/usługi': it.opis,
            Ilość: it.ilosc ?? 1,
            'J.m.': it.jm ?? 'kpl.',
            'Cena netto': it.cenaJednNetto ?? it.wartoscNetto ?? null,
            'Wartość netto': it.wartoscNetto ?? null,
          },
          wirtualneWyliczone: {},
          ...(it.bbox ? { bbox: it.bbox } : {}),
        }))
      : ctx.warunkiFinansowe?.limitKwotyNetto !== null &&
          ctx.warunkiFinansowe?.limitKwotyNetto !== undefined
        ? [
            {
              lp: 1,
              zWydruku: {
                'Nazwa towaru/usługi': `Rozliczenie umowy ${ctx.dokument.numer}`,
                Ilość: 1,
                'J.m.': 'kpl.',
                'Cena netto': ctx.warunkiFinansowe.limitKwotyNetto,
                'Wartość netto': ctx.warunkiFinansowe.limitKwotyNetto,
              },
              wirtualneWyliczone: {},
            },
          ]
        : [];

  return {
    meta: {
      documentId: virtualId,
      processedAtIso: ctx.meta.processedAtIso,
      templateId: `ctx_tpl_${ctx.dokument.typ.toLowerCase()}`,
      templateName: `${ctx.dokument.typ} (${ctx.dostawca.nazwa})`,
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FAST_PATH',
      modelStrategy: ctx.meta.modelUsed || 'context-document',
      matcherDiagnostics: {
        nipMatched: true,
        matchedNip: ctx.dostawca.nip,
        supplierSource: 'NIP_EXACT',
        docTypeStatus: 'MATCHED',
        headerFingerprintMatched: true,
      },
    },
    dostawca: {
      nazwa: ctx.dostawca.nazwa,
      nip: normalizeNip(ctx.dostawca.nip) || ctx.dostawca.nip,
      ...(ctx.dostawca.adres ? { adres: ctx.dostawca.adres } : {}),
    },
    nabywca: {
      nazwa: ctx.nabywca.nazwa,
      nip: normalizeNip(ctx.nabywca.nip) || ctx.nabywca.nip,
      ...(ctx.nabywca.adres ? { adres: ctx.nabywca.adres } : {}),
    },
    dokument: {
      typ: 'INNY',
      numer: ctx.dokument.numer,
      dataWystawienia: ctx.dokument.dataWystawienia,
      waluta: ctx.dokument.waluta || 'PLN',
    },
    tabelaPozycji: rows,
    podsumowanie: {
      razemNetto:
        ctx.warunkiFinansowe?.limitKwotyNetto ??
        ctx.audytMatematycznyKontraktu?.sumaPozycjiNetto ??
        null,
      razemVat: null,
      razemBrutto: ctx.warunkiFinansowe?.limitKwotyBrutto ?? null,
      koszykiVat: [],
    },
    audytMatematyczny: {
      status: 'SPÓJNY_MATEMATYCZNIE',
      zdaneTesty: 1,
      wszystkieTesty: 1,
      uzyteSkille: [],
      podsumowanie: ctx.audytMatematycznyKontraktu?.podsumowanie || 'Kontrakt / Umowa',
    },
    obiegPodpisow: {
      status: 'NIE_WYMAGA_PODPISU',
      wprowadzil: {
        osoba: ctx.meta.actorName || 'System',
        rola: 'BIURO',
        czasIso: ctx.meta.processedAtIso,
      },
      powodStatusu: 'Dokument kontekstowy (Umowa / Zlecenie).',
    },
    kontrolaZasadBudowy: {
      maNaruszenia: false,
      liczbaOstrzezen: 0,
      liczbaBlokad: 0,
      naruszenia: [],
    },
    polaDodatkowe: {
      przypisanaBudowa: ctx.budowa.przypisanaBudowa || '',
      ...(ctx.budowa.budowaId ? { budowaId: ctx.budowa.budowaId } : {}),
      contextDocType: ctx.dokument.typ,
      isVirtualContractDoc: true,
    },
  };
}

export function getEffectiveSchemaStreams(schema: SettlementSchema): SettlementStreamRule[] {
  if (Array.isArray(schema.streams) && schema.streams.length > 0) {
    return schema.streams.filter((s) => s.enabled);
  }
  return [
    {
      id: `stream_wz_${schema.id}`,
      kind: 'WZ_DELIVERY',
      label: 'Dostawy WZ ↔ Faktury',
      enabled: true,
      supportingDocTypes: ['WZ'],
      linkingMode:
        schema.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS'
          ? 'BY_EXPLICIT_REFS'
          : schema.documentLinking === 'HYBRID'
            ? 'HYBRID'
            : 'BY_SITE_POOL',
      allowPartialConsumption: schema.completenessPolicy.allowPartialWzSettlement,
      pricePolicyMode:
        schema.pricePolicy.mode === 'STRICT_1_TO_1'
          ? 'STRICT_1_TO_1'
          : schema.pricePolicy.mode === 'ALLOW_VARIANCE_PCT'
            ? 'ALLOW_VARIANCE_PCT'
            : 'BASE_CAN_BE_HIGHER',
      ...(schema.pricePolicy.maxVariancePct !== undefined
        ? { maxVariancePct: schema.pricePolicy.maxVariancePct }
        : {}),
      createdAtIso: schema.createdAtIso,
      verbalRulePl: schema.verbalGuidelines,
    },
  ];
}

export const DEFAULT_TRANSPORT_KEYWORDS = [
  'transport',
  'dostawa',
  'dowoz',
  'dowóz',
  'hds',
  'rozladunek',
  'rozładunek',
  'paleta',
  'palety',
  'kaucja',
  'przesylka',
  'przesyłka',
  'kurier',
  'fracht',
];

export const DEFAULT_WZ_REF_PATTERNS = [
  '\\bWZ[A-Z0-9]{0,3}[/-]\\d+[/-]\\d+(?:[/-]\\d+)?(?:[/-][A-Z0-9]+)?\\b',
];

export function normalizeSettlementText(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeDocNumberKey(docNumber: string): string {
  return String(docNumber || '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .trim();
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round3(n: number): number {
  return Math.round((n + Number.EPSILON) * 1000) / 1000;
}

function toNum(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/\s+/g, '').replace(',', '.');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function pickRowField(row: IncomingDocumentLineRow, regex: RegExp): string | number | null {
  for (const [k, v] of Object.entries(row.zWydruku || {})) {
    if (v !== null && v !== undefined && v !== '' && regex.test(k)) return v;
  }
  for (const [k, v] of Object.entries(row.wirtualneWyliczone || {})) {
    if (v !== null && v !== undefined && v !== '' && regex.test(k)) return v;
  }
  return null;
}

export interface NormalizedLineDescriptor {
  documentId: string;
  documentNumber: string;
  issueDate: string;
  lp: number;
  productName: string;
  normalizedName: string;
  tokens: string[];
  code: string;
  quantity: number;
  remainingQuantity: number;
  unit: string;
  unitNetPrice: number | null;
  netValue: number | null;
  bbox?: BoundingBox;
}

export function extractLineDescriptors(
  rec: IncomingDocumentRecord,
  respectRemainingForWz = false
): NormalizedLineDescriptor[] {
  const remainingMap = rec.stanRozliczenia?.pozostalaIloscWgLp;
  return (rec.tabelaPozycji || []).map((row) => {
    const productName = String(
      pickRowField(row, /nazwa|towar|produkt|opis|asortyment|pozycja/i) ??
        Object.values(row.zWydruku || {}).find((v) => typeof v === 'string' && v.trim().length > 1) ??
        `Pozycja #${row.lp}`
    ).trim();
    const code = String(pickRowField(row, /^kod$|indeks|symbol|gtin|ean|pkwiu/i) ?? '')
      .trim()
      .toUpperCase();
    const qtyRaw = toNum(pickRowField(row, /ilo[śs][ćc]|qty|^szt$/i)) ?? 1;
    const unit = String(
      pickRowField(row, /^(?:j\.?\s*m\.?|jedn\.?(?:\s*miary)?|jednostka(?:\s*miary)?|unit)$/i) ??
        'szt.'
    ).trim();
    const unitNetPrice = toNum(
      pickRowField(row, /cena.*netto|netto.*cena|cena.*jedn|unit.*net/i)
    );
    const netValue = toNum(
      pickRowField(
        row,
        /^(?!.*\bvat\b).*(?:wart.*netto|netto.*wart|^netto$|kwota.*netto)/i
      )
    );
    const computedUnitNet =
      unitNetPrice !== null
        ? unitNetPrice
        : netValue !== null && qtyRaw > 0
          ? round2(netValue / qtyRaw)
          : null;
    const computedNet =
      netValue !== null
        ? netValue
        : computedUnitNet !== null
          ? round2(computedUnitNet * qtyRaw)
          : null;

    const remainingQty =
      respectRemainingForWz && remainingMap && typeof remainingMap[row.lp] === 'number'
        ? Math.max(0, remainingMap[row.lp])
        : qtyRaw;

    const normalizedName = normalizeSettlementText(productName);
    const tokens = normalizedName.split(' ').filter((t) => t.length >= 2);

    return {
      documentId: rec.meta.documentId,
      documentNumber: rec.dokument.numer,
      issueDate:
        resolveDocumentDateKey(rec.dokument.dataWystawienia) ||
        rec.dokument.dataWystawienia ||
        UNREADABLE_DOCUMENT_DATE_LABEL,
      lp: row.lp,
      productName,
      normalizedName,
      tokens,
      code,
      quantity: qtyRaw,
      remainingQuantity: remainingQty,
      unit,
      unitNetPrice: computedUnitNet,
      netValue: computedNet,
      bbox: row.bbox,
    };
  });
}

/**
 * Wyciąga referencyjne numery WZ wypisane na fakturze (np. CMB: `WZT/496/12/2026/DE`).
 */
export function extractWzNumbersFromDocument(
  invoiceDoc: IncomingDocumentRecord,
  schema: SettlementSchema
): string[] {
  const found = new Set<string>();
  const patterns =
    schema.wzRefPatterns && schema.wzRefPatterns.length > 0
      ? schema.wzRefPatterns
      : DEFAULT_WZ_REF_PATTERNS;

  const textChunks: string[] = [];
  const extra = invoiceDoc.polaDodatkowe || {};

  // Priority keys configured in schema
  for (const key of schema.wzRefFieldKeys || []) {
    const val = extra[key];
    if (val !== null && val !== undefined && String(val).trim()) {
      textChunks.push(String(val));
    }
  }
  // Also scan all extra metadata values and line descriptions
  for (const [k, v] of Object.entries(extra)) {
    if (v !== null && v !== undefined && /wz|uwag|opis|dotyczy|dok|ref/i.test(k)) {
      textChunks.push(String(v));
    }
  }
  for (const row of invoiceDoc.tabelaPozycji || []) {
    for (const v of Object.values(row.zWydruku || {})) {
      if (typeof v === 'string' && /wz/i.test(v)) {
        textChunks.push(v);
      }
    }
  }

  const combined = textChunks.join(' ; ');
  for (const pat of patterns) {
    try {
      const rx = new RegExp(pat, 'gi');
      let m: RegExpExecArray | null;
      while ((m = rx.exec(combined)) !== null) {
        const cleaned = normalizeDocNumberKey(m[0]);
        if (cleaned.length >= 4) found.add(cleaned);
      }
    } catch {
      // ignore invalid user regex
    }
  }

  const deduped = Array.from(found);
  // Drop shorter prefix matches like "WZT/330/11/2026" when "WZT/330/11/2026/DE" was also extracted
  return deduped.filter(
    (ref) => !deduped.some((other) => other !== ref && other.startsWith(`${ref}/`))
  );
}

function tokenJaccardSimilarity(aTokens: string[], bTokens: string[]): number {
  if (aTokens.length === 0 || bTokens.length === 0) return 0;
  const setA = new Set(aTokens);
  const setB = new Set(bTokens);
  let inter = 0;
  for (const t of setA) {
    if (setB.has(t)) {
      inter++;
      continue;
    }
    // Polish stem match for words >= 5 chars
    if (t.length >= 5) {
      const stem = t.slice(0, t.length - 2);
      for (const bt of setB) {
        if (bt.startsWith(stem) || (bt.length >= 5 && t.startsWith(bt.slice(0, bt.length - 2)))) {
          inter += 0.85;
          break;
        }
      }
    }
  }
  const union = setA.size + setB.size - Math.min(inter, Math.min(setA.size, setB.size));
  return union > 0 ? inter / union : 0;
}

/**
 * Handles dot-matrix / fixed-width WZ printouts that truncate long product names
 * (e.g. WZ: "WORKI NA ŚMIECI STYROPIAN B" vs FV: "WORKI NA ŚMIECI STYROPIAN BARDZO MOCNE 380L 10SZT...").
 */
function truncatedNamePrefixSimilarity(
  aNorm: string,
  bNorm: string,
  aTokens: string[],
  bTokens: string[]
): number {
  const a = aNorm.replace(/\.+$/, '').trim();
  const b = bNorm.replace(/\.+$/, '').trim();
  if (!a || !b) return 0;
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  const minTokens = Math.min(aTokens.length, bTokens.length);
  if (shorter.length >= 12 && minTokens >= 2 && longer.startsWith(shorter)) {
    return 0.9;
  }
  return 0;
}

function isTransportOrPalletLine(name: string, schema: SettlementSchema): boolean {
  if (!schema.completenessPolicy.separateTransportAndPallets) return false;
  const norm = normalizeSettlementText(name);
  const keywords =
    schema.completenessPolicy.transportKeywords && schema.completenessPolicy.transportKeywords.length > 0
      ? schema.completenessPolicy.transportKeywords
      : DEFAULT_TRANSPORT_KEYWORDS;
  return keywords.some((kw) => norm.includes(normalizeSettlementText(kw)));
}

function detectCleanUnitMultiplier(
  wzQty: number,
  wzNet: number | null,
  invQty: number,
  invNet: number | null,
  tolPln: number
): number | null {
  if (wzQty <= 0 || invQty <= 0 || Math.abs(wzQty - invQty) < 0.001) return null;
  if (wzNet === null || invNet === null || wzNet <= 0 || invNet <= 0) return null;
  // Net values should be close (or invoice slightly lower due to discount up to 35%)
  const ratioNet = invNet / wzNet;
  if (ratioNet < 0.6 || ratioNet > 1.05 + tolPln / Math.max(1, wzNet)) return null;

  const qtyRatio = invQty / wzQty;
  const commonMultipliers = [2, 4, 5, 6, 8, 10, 12, 20, 24, 25, 30, 40, 48, 50, 60, 100, 200, 250, 500, 1000];
  for (const m of commonMultipliers) {
    if (Math.abs(qtyRatio - m) < 0.01) return m;
    if (Math.abs(1 / qtyRatio - m) < 0.01) return 1 / m;
  }
  return null;
}

export function buildDefaultPresetSchema(params: {
  supplierNip: string;
  supplierName: string;
  preset: 'OGRODNIK_SITE_POOL' | 'CMB_EXPLICIT_WZ';
}): SettlementSchema {
  const now = new Date().toISOString();
  const normNip = normalizeNip(params.supplierNip) || params.supplierNip;
  if (params.preset === 'CMB_EXPLICIT_WZ') {
    return {
      id: `schema_${normNip || 'supplier'}_explicit_wz`,
      supplierNip: normNip,
      supplierName: params.supplierName,
      scope: 'SUPPLIER_GLOBAL',
      schemaName: `${params.supplierName} — Po numerach WZ z faktury`,
      verbalGuidelines:
        'Dostawca wypisuje na fakturze dokładne numery dokumentów WZ (np. WZT/...). Paruj fakturę wyłącznie ze wskazanymi WZ, alarmuj jeśli którejś WZ brakuje w systemie, porównuj pozycje 1:1 i sprawdzaj ceny.',
      createdByModel: 'gemini-4-hydrogen',
      version: 1,
      createdAtIso: now,
      updatedAtIso: now,
      documentLinking: 'BY_EXPLICIT_WZ_NUMBERS',
      wzRefPatterns: DEFAULT_WZ_REF_PATTERNS,
      wzRefFieldKeys: ['powiazaneWz', 'numeryWz', 'uwagi', 'opis', 'dotyczyWz'],
      dateWindowDays: 60,
      itemMatching: {
        matchByCodeFirst: true,
        allowMultiWzAggregation: true,
        useSmallModelSemanticFallback: true,
        allowUnitConversion: true,
      },
      pricePolicy: {
        mode: 'WZ_CAN_BE_HIGHER',
        tolerancePln: 0.05,
        expectedDiscountAlertThresholdPct: undefined,
      },
      completenessPolicy: {
        requireAllWzItemsOnInvoice: true,
        allowPartialWzSettlement: true,
        separateTransportAndPallets: true,
        transportKeywords: DEFAULT_TRANSPORT_KEYWORDS,
      },
      enabledFunctions: [
        'LINK_BY_EXPLICIT_WZ_REFS',
        'CHECK_MISSING_WZ_REFS',
        'MATCH_BY_PRODUCT_CODE',
        'MATCH_BY_LEARNED_ALIAS',
        'MATCH_BY_NAME_AND_AGGREGATE',
        'DETECT_UNIT_CONVERSION',
        'SMALL_MODEL_SEMANTIC_MATCH',
        'VERIFY_PRICE_WZ_GE_FV',
        'SEPARATE_TRANSPORT_AND_PALLETS',
      ],
      learnedItemAliases: [],
    };
  }

  return {
    id: `schema_${normNip || 'supplier'}_site_pool`,
    supplierNip: normNip,
    supplierName: params.supplierName,
    scope: 'SUPPLIER_GLOBAL',
    schemaName: `${params.supplierName} — Pula WZ z budowy (WZ ≥ FV)`,
    verbalGuidelines:
      'Na fakturze podana jest tylko nazwa budowy bez numerów WZ. Zbierz otwarte WZ tego dostawcy dla tej budowy, porównaj wszystkie pozycje 1:1 / zbiorczo. Cena na WZ może być wyższa niż na fakturze (rabat na FV), ale faktura nie może być droższa niż WZ.',
    createdByModel: 'gemini-4-hydrogen',
    version: 1,
    createdAtIso: now,
    updatedAtIso: now,
    documentLinking: 'BY_SITE_POOL',
    wzRefPatterns: DEFAULT_WZ_REF_PATTERNS,
    wzRefFieldKeys: ['przypisanaBudowa', 'budowaZDokumentu'],
    dateWindowDays: 45,
    itemMatching: {
      matchByCodeFirst: true,
      allowMultiWzAggregation: true,
      useSmallModelSemanticFallback: true,
      allowUnitConversion: true,
    },
    pricePolicy: {
      mode: 'WZ_CAN_BE_HIGHER',
      tolerancePln: 0.05,
      expectedDiscountAlertThresholdPct: 3,
    },
    completenessPolicy: {
      requireAllWzItemsOnInvoice: true,
      allowPartialWzSettlement: true,
      separateTransportAndPallets: true,
      transportKeywords: DEFAULT_TRANSPORT_KEYWORDS,
    },
    enabledFunctions: [
      'LINK_BY_SITE_POOL',
      'MATCH_BY_PRODUCT_CODE',
      'MATCH_BY_LEARNED_ALIAS',
      'MATCH_BY_NAME_AND_AGGREGATE',
      'DETECT_UNIT_CONVERSION',
      'SMALL_MODEL_SEMANTIC_MATCH',
      'VERIFY_PRICE_WZ_GE_FV',
      'SEPARATE_TRANSPORT_AND_PALLETS',
    ],
    learnedItemAliases: [],
  };
}

/**
 * Główny deterministyczny egzekutor rozliczenia (0 zł AI).
 */
export function runDeterministicSettlement(params: {
  siteName: string;
  supplierNip: string;
  supplierName: string;
  invoices: IncomingDocumentRecord[];
  wzDocs: IncomingDocumentRecord[];
  commercialDocs?: IncomingDocumentRecord[];
  contractDocs?: ContextDocumentRecord[];
  historicalInvoices?: IncomingDocumentRecord[];
  supplierTemplates?: ContractorTemplate[];
  schema: SettlementSchema;
  semanticHints?: SettlementSemanticPairHint[];
  executorModel?: string;
}): SettlementRunResult {
  const startedAt = Date.now();
  const { siteName, supplierNip, supplierName, schema } = params;
  const invoices = deduplicateIncomingDocuments(params.invoices);
  const wzDocs = deduplicateIncomingDocuments(params.wzDocs);
  const commercialDocs = deduplicateIncomingDocuments(params.commercialDocs ?? []);
  const contractDocs = params.contractDocs ?? [];
  const supplierTemplates = params.supplierTemplates ?? [];
  const effectiveStreams = getEffectiveSchemaStreams(schema);
  const semanticHints = params.semanticHints || [];
  const trace: SettlementTraceStep[] = [];
  let stepNo = 1;

  const pushTrace = (
    engine: SettlementTraceStep['engine'],
    functionName: string,
    title: string,
    detail: string,
    status: SettlementTraceStep['status'] = 'done',
    durationMs = 1
  ) => {
    trace.push({ stepNo: stepNo++, engine, functionName, title, detail, status, durationMs });
  };

  // Track source doc type & human role label for every supporting document
  const sourceMetaByDocId = new Map<string, { sourceDocType: string; sourceRoleLabel: string }>();

  // Step 1: Select open candidate supporting documents across ALL active streams
  const t0 = Date.now();
  const missingWzAlerts: SettlementMissingWzAlert[] = [];
  const protocolReminders: SettlementMissingWzAlert[] = [];
  const seenProtocolContractIds = new Set<string>();
  const selectedWzMap = new Map<string, IncomingDocumentRecord>();
  const virtualContractMetaByDocId = new Map<
    string,
    {
      contractDocumentId: string;
      contractNumber: string;
      supplierName: string;
      supplierNip: string;
      totalContractNet: number | null;
    }
  >();

  const wzStream = effectiveStreams.find((s) => s.kind === 'WZ_DELIVERY');
  const commercialStream = effectiveStreams.find((s) => s.kind === 'COMMERCIAL_POOL');
  const contractStream = effectiveStreams.find((s) => s.kind === 'CONTRACT_SERVICE');

  const openWzPool = wzDocs.filter((w) => w.stanRozliczenia?.status !== 'ROZLICZONA');
  for (const w of openWzPool) {
    sourceMetaByDocId.set(w.meta.documentId, {
      sourceDocType: 'WZ',
      sourceRoleLabel: 'WZ',
    });
  }

  const wzByNormNumber = new Map<string, IncomingDocumentRecord>();
  for (const w of openWzPool) {
    wzByNormNumber.set(normalizeDocNumberKey(w.dokument.numer), w);
  }

  if (wzStream) {
    if (schema.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS' || schema.documentLinking === 'HYBRID') {
      const findWzByRef = (refNo: string, pool: IncomingDocumentRecord[]) => {
        const exact = pool.find((w) => normalizeDocNumberKey(w.dokument.numer) === refNo);
        if (exact) return exact;
        return pool.find((w) => {
          const wKey = normalizeDocNumberKey(w.dokument.numer);
          return wKey.startsWith(`${refNo}/`) || refNo.startsWith(`${wKey}/`);
        });
      };

      let totalRefsFound = 0;
      for (const inv of invoices) {
        const refs = extractWzNumbersFromDocument(inv, schema);
        totalRefsFound += refs.length;
        for (const refNo of refs) {
          const hit = wzByNormNumber.get(refNo) ?? findWzByRef(refNo, openWzPool);
          if (hit) {
            selectedWzMap.set(hit.meta.documentId, hit);
          } else {
            const settledHit = findWzByRef(
              refNo,
              wzDocs.filter((w) => w.stanRozliczenia?.status === 'ROZLICZONA')
            );
            if (!settledHit) {
              missingWzAlerts.push({
                invoiceDocumentId: inv.meta.documentId,
                invoiceNumber: inv.dokument.numer,
                missingWzNumber: refNo,
                alertKind: 'MISSING_WZ',
                severity: 'BLOCKING',
                messagePl: `Faktura ${inv.dokument.numer} powołuje się na dokument ${refNo}, którego brakuje w bazie WZ — sprawdź czy kierowca go wgrał!`,
              });
            }
          }
        }
      }

      if (selectedWzMap.size === 0 && schema.documentLinking === 'HYBRID') {
        for (const w of openWzPool) selectedWzMap.set(w.meta.documentId, w);
      }

      pushTrace(
        'JS_DETERMINISTIC',
        'LINK_BY_EXPLICIT_WZ_REFS',
        'Łączenie dokumentów po numerach WZ z faktury',
        `Odczytano ${totalRefsFound} referencji WZ z ${invoices.length} faktur; dopasowano ${selectedWzMap.size} WZ w bazie${
          missingWzAlerts.length > 0 ? `, wykryto ${missingWzAlerts.length} brakujących WZ!` : '.'
        }`,
        missingWzAlerts.length > 0 ? 'warning' : 'done',
        Math.max(1, Date.now() - t0)
      );
    } else {
      const normSite = normalizeSettlementText(siteName);
      for (const w of openWzPool) {
        const wSite = normalizeSettlementText(extractSiteLabel(w));
        if (!normSite || wSite === normSite || wSite.includes(normSite) || normSite.includes(wSite)) {
          selectedWzMap.set(w.meta.documentId, w);
        }
      }
      pushTrace(
        'JS_DETERMINISTIC',
        'LINK_BY_SITE_POOL',
        'Zebranie puli otwartych WZ dla budowy',
        `Dla budowy „${siteName}” (NIP ${supplierNip}) dobrano ${selectedWzMap.size} otwartych WZ oraz ${invoices.length} faktur do porównania 1:1 / zbiorczo.`,
        selectedWzMap.size === 0 && !commercialStream && !contractStream ? 'warning' : 'done',
        Math.max(1, Date.now() - t0)
      );
    }
  }

  // COMMERCIAL_POOL stream: Rezerwacje towaru, Proformy, Zamówienia, Paragony
  if (commercialStream) {
    const allowedTypes = new Set<DocumentType>(
      commercialStream.supportingDocTypes?.length
        ? commercialStream.supportingDocTypes
        : ['INNY', 'PROFORMA', 'PARAGON']
    );
    const kwList = (commercialStream.supportingSubtypeKeywords ?? [])
      .map((k) => normalizeSettlementText(k))
      .filter(Boolean);
    const normSite = normalizeSettlementText(siteName);
    let addedCommercial = 0;

    for (const cDoc of commercialDocs) {
      if (cDoc.stanRozliczenia?.status === 'ROZLICZONA') continue;
      if (!allowedTypes.has(cDoc.dokument.typ)) continue;
      const roleLabel = inferCommercialSubtypeLabel(cDoc, supplierTemplates);
      if (kwList.length > 0) {
        const hay = normalizeSettlementText(`${roleLabel} ${cDoc.dokument.numer} ${cDoc.meta.templateName}`);
        if (!kwList.some((kw) => hay.includes(kw))) continue;
      }
      const cSite = normalizeSettlementText(extractSiteLabel(cDoc));
      if (!normSite || !cSite || cSite === normSite || cSite.includes(normSite) || normSite.includes(cSite)) {
        selectedWzMap.set(cDoc.meta.documentId, cDoc);
        sourceMetaByDocId.set(cDoc.meta.documentId, {
          sourceDocType: cDoc.dokument.typ,
          sourceRoleLabel: roleLabel,
        });
        addedCommercial += 1;
      }
    }

    pushTrace(
      'JS_DETERMINISTIC',
      'LINK_BY_SITE_POOL',
      'Pula dokumentów handlowych (Rezerwacje / Proformy / Inne)',
      `Ścieżka „${commercialStream.label}”: dołączono ${addedCommercial} otwartych dokumentów bazowych.`,
      addedCommercial === 0 ? 'warning' : 'done',
      1
    );
  }

  // CONTRACT_SERVICE stream: Umowy, Aneksy, Zlecenia + weryfikacja Protokołów Odbioru
  if (contractStream) {
    const hasProtocol =
      contractDocs.some((c) => c.dokument.typ === 'PROTOKOL_ODBIORU') ||
      commercialDocs.some((d) => /protokol/i.test(inferCommercialSubtypeLabel(d, supplierTemplates)));
    const allowedCtxTypes = new Set(
      contractStream.contextDocTypes?.length
        ? contractStream.contextDocTypes
        : ['UMOWA', 'ANEKS', 'ZLECENIE', 'OFERTA_WARUNKI']
    );

    // Defensive deduplication for legacy duplicate contracts (prefer record with real number / rate)
    const dedupedContractsMap = new Map<string, ContextDocumentRecord>();
    for (const ctx of contractDocs) {
      if (!allowedCtxTypes.has(ctx.dokument.typ as 'UMOWA' | 'ANEKS' | 'ZLECENIE' | 'OFERTA_WARUNKI')) {
        continue;
      }
      const cNip = normalizeNip(ctx.dostawca?.nip || '') || (ctx.dostawca?.nazwa || '').trim().toLowerCase();
      const dedupeKey = `${cNip}::${ctx.dokument.typ}::${ctx.dokument.dataWystawienia || ''}::${ctx.tabelaPozycjiUmownych?.length ?? 0}`;
      const scoreRecord = (r: ContextDocumentRecord) => {
        let s = 0;
        if (r.dokument.numer && !/do\s+uzup|brak-nr|\.\.\./i.test(r.dokument.numer)) s += 10;
        if (r.warunkiFinansowe?.limitKwotyNetto) s += 5;
        if ((r.tabelaPozycjiUmownych ?? []).some((it) => typeof it.cenaJednNetto === 'number')) s += 5;
        if (r.protocolPolicy) s += 3;
        if (r.meta?.storagePath) s += 2;
        return s;
      };
      const prev = dedupedContractsMap.get(dedupeKey);
      if (!prev || scoreRecord(ctx) > scoreRecord(prev)) {
        dedupedContractsMap.set(dedupeKey, ctx);
      }
    }

    let addedContracts = 0;

    for (const ctx of dedupedContractsMap.values()) {
      const virtualRec = convertContextContractToVirtualRecord(ctx);
      if (virtualRec.tabelaPozycji.length === 0) continue;
      selectedWzMap.set(virtualRec.meta.documentId, virtualRec);
      virtualContractMetaByDocId.set(virtualRec.meta.documentId, {
        contractDocumentId: ctx.meta.documentId,
        contractNumber: ctx.dokument.numer,
        supplierName: ctx.dostawca.nazwa,
        supplierNip: ctx.dostawca.nip,
        totalContractNet:
          ctx.warunkiFinansowe?.limitKwotyNetto ??
          (ctx.tabelaPozycjiUmownych.reduce((acc, it) => acc + (it.wartoscNetto ?? 0), 0) || null),
      });
      sourceMetaByDocId.set(virtualRec.meta.documentId, {
        sourceDocType: ctx.dokument.typ,
        sourceRoleLabel:
          ctx.dokument.typ === 'UMOWA'
            ? 'Umowa'
            : ctx.dokument.typ === 'ZLECENIE'
              ? 'Zlecenie'
              : ctx.dokument.typ === 'ANEKS'
                ? 'Aneks'
                : 'Oferta',
      });
      addedContracts += 1;

      // Effective protocol policy: stream override > legacy requireSignedProtocol:true > contract setting > default WARN/NONE
      const effectivePolicy: ContractProtocolPolicy = contractStream.protocolPolicy
        ? contractStream.protocolPolicy
        : contractStream.requireSignedProtocol === true
          ? 'REQUIRED'
          : contractStream.requireSignedProtocol === false
            ? 'NONE'
            : getContractProtocolPolicy(ctx);

      if (
        effectivePolicy !== 'NONE' &&
        !hasProtocol &&
        invoices.length > 0 &&
        !seenProtocolContractIds.has(ctx.meta.documentId)
      ) {
        seenProtocolContractIds.add(ctx.meta.documentId);
        const alertObj: SettlementMissingWzAlert = {
          invoiceDocumentId: invoices[0].meta.documentId,
          invoiceNumber: invoices[0].dokument.numer,
          missingWzNumber: `PROTOKÓŁ ODBIORU (${ctx.dokument.numer})`,
          alertKind: 'MISSING_PROTOCOL',
          severity: effectivePolicy === 'REQUIRED' ? 'BLOCKING' : 'INFO_REMINDER',
          contractDocumentId: ctx.meta.documentId,
          messagePl:
            effectivePolicy === 'REQUIRED'
              ? `Umowa ${ctx.dokument.numer} wymaga wgrania Protokołu Odbioru przed rozliczeniem faktury — brak skanu protokołu na budowie.`
              : `Przypomnienie: umowa ${ctx.dokument.numer} wspomina o protokole odbioru etapu — nie wgrano go na budowie. Biuro może zatwierdzić rozliczenie bez protokołu.`,
        };
        if (effectivePolicy === 'REQUIRED') {
          missingWzAlerts.push(alertObj);
        } else {
          protocolReminders.push(alertObj);
        }
      }
    }

    pushTrace(
      'JS_DETERMINISTIC',
      'LINK_BY_SITE_POOL',
      'Kontrakty i umowy wykonawcy',
      `Ścieżka „${contractStream.label}”: wczytano ${addedContracts} dokumentów umownych${hasProtocol ? ' (protokół odbioru obecny).' : protocolReminders.length > 0 ? ` (${protocolReminders.length} przypomnienie o protokole — nieblokujące).` : '.'}`,
      addedContracts === 0 ? 'warning' : 'done',
      1
    );
  }

  const selectedWzDocs = Array.from(selectedWzMap.values()).sort((a, b) =>
    compareDocumentDates(a.dokument.dataWystawienia, b.dokument.dataWystawienia)
  );

  // Build mutable WZ line inventory pool
  const wzLinesPool: NormalizedLineDescriptor[] = [];
  for (const w of selectedWzDocs) {
    wzLinesPool.push(...extractLineDescriptors(w, true));
  }

  // Index learned aliases for O(1) lookup
  const aliasByInvNorm = new Map<string, SettlementLearnedAlias[]>();
  for (const al of schema.learnedItemAliases || []) {
    const arr = aliasByInvNorm.get(al.invoiceNameNormalized) || [];
    arr.push(al);
    aliasByInvNorm.set(al.invoiceNameNormalized, arr);
  }

  // Step 2: Match invoice lines against WZ pool
  const t1 = Date.now();
  const lineMatches: SettlementLineMatch[] = [];
  const matchedWzDocIds = new Set<string>();
  const tolPln = schema.pricePolicy.tolerancePln ?? 0.05;

  for (const inv of invoices) {
    const invLines = extractLineDescriptors(inv, false);
    for (const invLine of invLines) {
      // 2a. Check transport / pallet deposit rule
      if (isTransportOrPalletLine(invLine.productName, schema)) {
        lineMatches.push({
          id: `${inv.meta.documentId}_lp_${invLine.lp}`,
          invoiceDocumentId: inv.meta.documentId,
          invoiceNumber: inv.dokument.numer,
          invoiceLineLp: invLine.lp,
          invoiceProductName: invLine.productName,
          invoiceCode: invLine.code || undefined,
          invoiceQuantity: invLine.quantity,
          invoiceUnit: invLine.unit,
          invoiceUnitNetPrice: invLine.unitNetPrice,
          invoiceNetValue: invLine.netValue,
          invoiceBbox: invLine.bbox,
          wzSources: [],
          matchedQuantityTotal: 0,
          wzWeightedUnitNetPrice: null,
          wzTotalNetMatched: null,
          discountNetPln: null,
          discountPct: null,
          matchMethod: 'TRANSPORT_RULE',
          matchConfidence: 0.98,
          status: 'TRANSPORT_OR_PALLET',
          explanationPl:
            'Pozycja sklasyfikowana jako koszt transportu / rozładunku lub kaucja paletowa (osobna ścieżka akceptacji).',
        });
        continue;
      }

      // Find candidate WZ lines for this invoice line
      type ScoredCandidate = {
        wzLine: NormalizedLineDescriptor;
        method: SettlementLineMatch['matchMethod'];
        confidence: number;
        unitMultiplier: number;
        reasonPl?: string;
      };

      const candidates: ScoredCandidate[] = [];

      // 2b. Semantic hints from Flash-Lite / Gemini 4
      const matchingHints = semanticHints.filter(
        (h) => h.invoiceDocumentId === inv.meta.documentId && h.invoiceLineLp === invLine.lp
      );
      for (const hint of matchingHints) {
        const target = wzLinesPool.find(
          (w) =>
            w.documentId === hint.wzDocumentId &&
            w.lp === hint.wzLineLp &&
            w.remainingQuantity > 0.0001
        );
        if (target) {
          candidates.push({
            wzLine: target,
            method: 'FLASH_LITE_SEMANTIC',
            confidence: hint.confidence,
            unitMultiplier: hint.unitMultiplier ?? 1,
            reasonPl: hint.reasonPl,
          });
        }
      }

      // 2c. Exact code match
      if (candidates.length === 0 && schema.itemMatching.matchByCodeFirst && invLine.code) {
        for (const w of wzLinesPool) {
          if (w.remainingQuantity <= 0.0001) continue;
          if (w.code && w.code === invLine.code) {
            candidates.push({
              wzLine: w,
              method: 'CODE_EXACT',
              confidence: 1,
              unitMultiplier: 1,
            });
          }
        }
      }

      // 2d. Learned alias match
      if (candidates.length === 0) {
        const aliases = aliasByInvNorm.get(invLine.normalizedName) || [];
        for (const al of aliases) {
          for (const w of wzLinesPool) {
            if (w.remainingQuantity <= 0.0001) continue;
            if (w.normalizedName === al.wzNameNormalized) {
              candidates.push({
                wzLine: w,
                method: 'LEARNED_ALIAS',
                confidence: 0.97,
                unitMultiplier: al.unitMultiplier ?? 1,
              });
            }
          }
        }
      }

      // 2e. Exact normalized name or high token similarity
      if (candidates.length === 0) {
        for (const w of wzLinesPool) {
          if (w.remainingQuantity <= 0.0001) continue;
          if (w.normalizedName === invLine.normalizedName && w.normalizedName.length > 0) {
            candidates.push({
              wzLine: w,
              method: 'NAME_EXACT',
              confidence: 0.96,
              unitMultiplier: 1,
            });
          } else {
            const jaccardSim = tokenJaccardSimilarity(invLine.tokens, w.tokens);
            const prefixSim = truncatedNamePrefixSimilarity(
              invLine.normalizedName,
              w.normalizedName,
              invLine.tokens,
              w.tokens
            );
            const sim = Math.max(jaccardSim, prefixSim);
            if (sim >= 0.55) {
              const sameUnitPrice =
                invLine.unitNetPrice !== null &&
                w.unitNetPrice !== null &&
                Math.abs(invLine.unitNetPrice - w.unitNetPrice) <= tolPln;
              const sameNet =
                invLine.netValue !== null &&
                w.netValue !== null &&
                Math.abs(invLine.netValue - w.netValue) <= tolPln;
              const boosted =
                prefixSim >= 0.9 && (sameUnitPrice || sameNet) ? Math.min(0.95, sim + 0.04) : sim;
              candidates.push({
                wzLine: w,
                method: 'NAME_TOKENS',
                confidence: round2(boosted),
                unitMultiplier: 1,
                ...(prefixSim >= 0.9 && jaccardSim < 0.55
                  ? { reasonPl: 'Dopasowano skróconą nazwę z wydruku WZ (prefiks)' }
                  : {}),
              });
            }
          }
        }
        candidates.sort((a, b) => b.confidence - a.confidence);
      }

      // 2f. CONTRACT_SERVICE amount-based fallback (lump-sum / stage match against synthetic ctx_ contract records)
      if (candidates.length === 0 && contractStream) {
        const invNet = invLine.netValue;
        if (invNet !== null && invNet > 0) {
          for (const w of wzLinesPool) {
            if (!w.documentId.startsWith('ctx_') || w.remainingQuantity <= 0.0001) continue;
            const contractLineTotal = w.netValue ?? w.unitNetPrice;
            if (contractLineTotal === null || contractLineTotal <= 0) continue;
            const exactOrNearTotal =
              Math.abs(invNet - contractLineTotal) <= Math.max(tolPln, contractLineTotal * 0.05);
            const partialWithinRemaining =
              contractStream.allowPartialConsumption &&
              invNet <= (w.unitNetPrice ?? contractLineTotal) * w.remainingQuantity + tolPln;
            if (exactOrNearTotal || partialWithinRemaining) {
              candidates.push({
                wzLine: w,
                method: 'NAME_TOKENS',
                confidence: exactOrNearTotal ? 0.92 : 0.85,
                unitMultiplier: 1,
                reasonPl: exactOrNearTotal
                  ? 'Dopasowano do kwoty/limitu pozycji umowy'
                  : 'Częściowe rozliczenie względem limitu umowy',
              });
            }
          }
          candidates.sort((a, b) => b.confidence - a.confidence);
        }
      }

      // 2g. CONTRACT_SERVICE quantity / unpriced-template fallback (e.g. contract template with stages in m2 but blank unit rate)
      if (candidates.length === 0 && contractStream) {
        const normUnit = (u?: string | null) =>
          String(u || '')
            .toLowerCase()
            .replace(/[\s.]+/g, '')
            .replace('²', '2')
            .replace('mkw', 'm2')
            .trim();
        const invUnitNorm = normUnit(invLine.unit);
        const ctxLines = wzLinesPool.filter(
          (w) => w.documentId.startsWith('ctx_') && w.remainingQuantity > 0.0001
        );
        for (const w of ctxLines) {
          const wUnitNorm = normUnit(w.unit);
          const sameUnit = Boolean(invUnitNorm && wUnitNorm && invUnitNorm === wUnitNorm);
          const isUnpriced = (w.netValue === null || w.netValue <= 0) && (w.unitNetPrice === null || w.unitNetPrice <= 0);
          const fitsQty = invLine.quantity > 0 && invLine.quantity <= w.remainingQuantity + 0.01;
          if (sameUnit && fitsQty) {
            candidates.push({
              wzLine: w,
              method: 'NAME_TOKENS',
              confidence: Math.abs(w.remainingQuantity - invLine.quantity) <= 0.01 ? 0.94 : 0.88,
              unitMultiplier: 1,
              reasonPl: isUnpriced
                ? 'Dopasowano ilościowo do etapu/limitu umowy (wzór bez stawek)'
                : 'Dopasowano ilościowo do etapu/limitu umowy',
            });
          } else if (isUnpriced && fitsQty) {
            candidates.push({
              wzLine: w,
              method: 'NAME_TOKENS',
              confidence: 0.82,
              unitMultiplier: 1,
              reasonPl: 'Powiązano z umową wykonawcy (wzór bez stawek)',
            });
          }
        }
        // If still empty and there is an unpriced contract line, link invoice line directly to the contract
        if (candidates.length === 0 && ctxLines.length > 0) {
          const firstUnpriced = ctxLines.find(
            (w) => (w.netValue === null || w.netValue <= 0) && (w.unitNetPrice === null || w.unitNetPrice <= 0)
          );
          if (firstUnpriced) {
            candidates.push({
              wzLine: firstUnpriced,
              method: 'NAME_TOKENS',
              confidence: 0.8,
              unitMultiplier: 1,
              reasonPl: 'Powiązano z umową wykonawcy (wzór bez stawek — kwota z FV do akceptacji Biura)',
            });
          }
        }
        candidates.sort((a, b) => b.confidence - a.confidence);
      }

      // Allocate quantities from candidates (1:1 or aggregated across multiple WZ)
      const wzSources: SettlementWzSourceRef[] = [];
      let qtyStillNeeded = invLine.quantity;
      let primaryMethod: SettlementLineMatch['matchMethod'] = 'UNMATCHED';
      let primaryConfidence = 0;
      let appliedMultiplier = 1;
      let semanticReason = '';

      for (const cand of candidates) {
        if (qtyStillNeeded <= 0.0001) break;
        if (!schema.itemMatching.allowMultiWzAggregation && wzSources.length >= 1) break;

        let mult = cand.unitMultiplier;
        if (
          mult === 1 &&
          schema.itemMatching.allowUnitConversion &&
          wzSources.length === 0
        ) {
          const detected = detectCleanUnitMultiplier(
            cand.wzLine.remainingQuantity,
            cand.wzLine.netValue,
            qtyStillNeeded,
            invLine.netValue,
            tolPln
          );
          if (detected !== null) {
            mult = detected;
          }
        }

        const availableInInvUnits = cand.wzLine.remainingQuantity * mult;
        const allocInInvUnits = Math.min(qtyStillNeeded, availableInInvUnits);
        const allocInWzUnits = allocInInvUnits / mult;

        if (allocInWzUnits <= 0.0001) continue;

        cand.wzLine.remainingQuantity = Math.max(0, round3(cand.wzLine.remainingQuantity - allocInWzUnits));
        qtyStillNeeded = Math.max(0, round3(qtyStillNeeded - allocInInvUnits));
        matchedWzDocIds.add(cand.wzLine.documentId);

        const isFullWzLine = Math.abs(allocInWzUnits - cand.wzLine.quantity) <= 0.0005;
        const wzNetAlloc =
          cand.wzLine.netValue !== null && cand.wzLine.quantity > 0
            ? isFullWzLine
              ? round2(cand.wzLine.netValue)
              : round2((cand.wzLine.netValue / cand.wzLine.quantity) * allocInWzUnits)
            : cand.wzLine.unitNetPrice !== null
              ? round2(cand.wzLine.unitNetPrice * allocInWzUnits)
              : null;

        const meta = sourceMetaByDocId.get(cand.wzLine.documentId);
        wzSources.push({
          wzDocumentId: cand.wzLine.documentId,
          wzNumber: cand.wzLine.documentNumber,
          wzDate: cand.wzLine.issueDate,
          wzLineLp: cand.wzLine.lp,
          wzProductName: cand.wzLine.productName,
          wzCode: cand.wzLine.code || undefined,
          wzQuantityAllocated: round3(allocInWzUnits),
          wzUnit: cand.wzLine.unit,
          wzUnitNetPrice: cand.wzLine.unitNetPrice,
          wzNetAllocated: wzNetAlloc,
          wzBbox: cand.wzLine.bbox,
          sourceDocType: meta?.sourceDocType ?? 'WZ',
          sourceRoleLabel: meta?.sourceRoleLabel ?? 'WZ',
        });

        if (primaryMethod === 'UNMATCHED') {
          primaryMethod = mult !== 1 && cand.method !== 'LEARNED_ALIAS' ? 'UNIT_CONVERSION' : cand.method;
          primaryConfidence = cand.confidence;
          appliedMultiplier = mult;
          if (cand.reasonPl) semanticReason = cand.reasonPl;
        }
      }

      const matchedQtyTotal = round3(invLine.quantity - qtyStillNeeded);
      const wzTotalNetMatched =
        wzSources.length > 0 && wzSources.every((s) => s.wzNetAllocated !== null)
          ? round2(wzSources.reduce((acc, s) => acc + (s.wzNetAllocated || 0), 0))
          : null;
      const wzWeightedUnitNetPrice =
        wzTotalNetMatched !== null && matchedQtyTotal > 0
          ? round2(wzTotalNetMatched / matchedQtyTotal)
          : null;

      // Evaluate status & price policy
      let status: SettlementLineStatus = 'MATCHED_OK';
      let discountNetPln: number | null = null;
      let discountPct: number | null = null;
      let explanationPl = '';

      const primarySourceLabel = wzSources[0]?.sourceRoleLabel || 'WZ';
      if (wzSources.length === 0) {
        status = 'EXTRA_ON_INVOICE_NO_WZ';
        explanationPl =
          'Pozycja z faktury nie ma pokrycia w żadnym otwartym dokumencie bazowym (WZ / Rezerwacja / Umowa) w aktywnym schemacie.';
      } else if (qtyStillNeeded > 0.01) {
        status = 'QTY_MISMATCH';
        explanationPl = `Faktura ma ${invLine.quantity} ${invLine.unit}, a na ${primarySourceLabel} znaleziono tylko ${matchedQtyTotal} ${invLine.unit} (brakuje ${qtyStillNeeded}).`;
      } else if (wzTotalNetMatched !== null && invLine.netValue !== null) {
        // Positive diff = base doc (WZ/Reservation/Contract) was higher than FV (savings / discount)
        const diffNet = round2(wzTotalNetMatched - invLine.netValue);
        discountNetPln = diffNet;
        discountPct = wzTotalNetMatched > 0 ? round2((diffNet / wzTotalNetMatched) * 100) : 0;

        if (schema.pricePolicy.mode === 'WZ_CAN_BE_HIGHER') {
          if (diffNet < -tolPln) {
            status = 'PRICE_ALERT_HIGHER_ON_INVOICE';
            explanationPl = `ALARM CENOWY: na fakturze jest drożej o ${Math.abs(diffNet).toFixed(2)} zł netto niż na ${primarySourceLabel} (${primarySourceLabel}: ${wzTotalNetMatched.toFixed(2)} zł → FV: ${invLine.netValue.toFixed(2)} zł).`;
          } else if (diffNet > tolPln) {
            status = 'MATCHED_WITH_DISCOUNT';
            explanationPl = `Sparowano z ${primarySourceLabel} (${wzSources[0].wzNumber}) z rabatem na fakturze: oszczędność ${diffNet.toFixed(2)} zł netto (-${discountPct.toFixed(1)}%).`;
          } else {
            status = 'MATCHED_OK';
            explanationPl = `Zgodne 1:1 z ${primarySourceLabel} (${wzSources[0].wzNumber}) co do ilości i ceny netto.`;
          }
        } else if (schema.pricePolicy.mode === 'STRICT_1_TO_1') {
          if (Math.abs(diffNet) > tolPln) {
            status = 'PRICE_ALERT_HIGHER_ON_INVOICE';
            explanationPl = `Różnica ceny netto względem ${primarySourceLabel}: ${diffNet > 0 ? '-' : '+'}${Math.abs(diffNet).toFixed(2)} zł (schemat wymaga 1:1).`;
          } else {
            status = 'MATCHED_OK';
            explanationPl = `Zgodne ściśle 1:1 z ${primarySourceLabel} (ilość i cena).`;
          }
        } else {
          const maxPct = schema.pricePolicy.maxVariancePct ?? 5;
          if (Math.abs(discountPct) > maxPct) {
            status = 'PRICE_ALERT_HIGHER_ON_INVOICE';
            explanationPl = `Odchylenie ceny ${Math.abs(discountPct).toFixed(1)}% przekracza próg schematu (${maxPct}%).`;
          } else {
            status = diffNet > tolPln ? 'MATCHED_WITH_DISCOUNT' : 'MATCHED_OK';
            explanationPl = `Zgodne z ${primarySourceLabel} w progu tolerancji (${discountPct.toFixed(1)}%).`;
          }
        }
      } else {
        status = 'MATCHED_OK';
        explanationPl = `Sparowano ilościowo z ${primarySourceLabel} (brak pełnych cen jednostkowych do porównania).`;
      }

      if (semanticReason) {
        explanationPl = `${explanationPl} [AI: ${semanticReason}]`;
      }
      if (appliedMultiplier !== 1) {
        explanationPl = `${explanationPl} [Przelicznik jednostek ×${appliedMultiplier}]`;
      }

      lineMatches.push({
        id: `${inv.meta.documentId}_lp_${invLine.lp}`,
        invoiceDocumentId: inv.meta.documentId,
        invoiceNumber: inv.dokument.numer,
        invoiceLineLp: invLine.lp,
        invoiceProductName: invLine.productName,
        invoiceCode: invLine.code || undefined,
        invoiceQuantity: invLine.quantity,
        invoiceUnit: invLine.unit,
        invoiceUnitNetPrice: invLine.unitNetPrice,
        invoiceNetValue: invLine.netValue,
        invoiceBbox: invLine.bbox,
        wzSources,
        matchedQuantityTotal: matchedQtyTotal,
        wzWeightedUnitNetPrice,
        wzTotalNetMatched,
        discountNetPln,
        discountPct,
        matchMethod: primaryMethod,
        matchConfidence: primaryConfidence,
        ...(appliedMultiplier !== 1 ? { unitMultiplierApplied: appliedMultiplier } : {}),
        status,
        explanationPl,
      });
    }
  }

  // Optional "forgotten typical discount" soft check for WZ_CAN_BE_HIGHER suppliers
  const discountPcts = lineMatches
    .filter((m) => m.status === 'MATCHED_WITH_DISCOUNT' && (m.discountPct || 0) > 2)
    .map((m) => m.discountPct || 0);
  if (
    schema.pricePolicy.mode === 'WZ_CAN_BE_HIGHER' &&
    discountPcts.length >= 2 &&
    (schema.pricePolicy.expectedDiscountAlertThresholdPct ?? 0) > 0
  ) {
    const avgDisc = discountPcts.reduce((a, b) => a + b, 0) / discountPcts.length;
    if (avgDisc >= (schema.pricePolicy.expectedDiscountAlertThresholdPct ?? 5)) {
      for (const m of lineMatches) {
        if (m.status === 'MATCHED_OK' && (m.discountPct ?? 0) < 0.5 && (m.invoiceNetValue ?? 0) >= 20) {
          m.status = 'MISSING_TYPICAL_DISCOUNT';
          m.explanationPl = `Cena 1:1 bez rabatu, choć średni rabat na tej fakturze to ${avgDisc.toFixed(1)}% — warto sprawdzić, czy dostawca nie pominął rabatu.`;
        }
      }
    }
  }

  pushTrace(
    'JS_DETERMINISTIC',
    'MATCH_BY_NAME_AND_AGGREGATE',
    'Parowanie pozycji WZ ↔ Faktura i weryfikacja cen',
    `Przeanalizowano ${lineMatches.length} pozycji z faktur: ${
      lineMatches.filter((m) => m.status === 'MATCHED_OK' || m.status === 'MATCHED_WITH_DISCOUNT').length
    } zgodnych, ${
      lineMatches.filter((m) => m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE').length
    } alertów cenowych, ${
      lineMatches.filter((m) => m.status === 'EXTRA_ON_INVOICE_NO_WZ').length
    } pozycji bez WZ.`,
    lineMatches.some(
      (m) => m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' || m.status === 'EXTRA_ON_INVOICE_NO_WZ'
    )
      ? 'warning'
      : 'done',
    Math.max(1, Date.now() - t1)
  );

  // Step 3: Separate real open WZ/commercial remainders from future contract stages (Etap II, III, IV...)
  const openWzRemainders: SettlementOpenWzRemainder[] = [];
  const contractProgressMap = new Map<string, ContractStageProgress>();

  for (const [virtualId, cMeta] of virtualContractMetaByDocId.entries()) {
    const lines = wzLinesPool.filter((w) => w.documentId === virtualId);
    const settledLines = lines.filter((w) => w.remainingQuantity <= 0.001 || w.remainingQuantity < w.quantity - 0.001);
    const remainingLines = lines.filter((w) => w.remainingQuantity > 0.001);
    const settledNet = round2(
      lines.reduce((acc, w) => {
        const usedQty = Math.max(0, w.quantity - w.remainingQuantity);
        return acc + (w.unitNetPrice !== null ? usedQty * w.unitNetPrice : 0);
      }, 0)
    );
    const remainingNet = round2(
      remainingLines.reduce(
        (acc, w) => acc + (w.unitNetPrice !== null ? w.unitNetPrice * w.remainingQuantity : 0),
        0
      )
    );
    contractProgressMap.set(virtualId, {
      contractDocumentId: cMeta.contractDocumentId,
      contractNumber: cMeta.contractNumber,
      supplierName: cMeta.supplierName,
      supplierNip: cMeta.supplierNip,
      totalStagesCount: lines.length,
      settledStagesCount: settledLines.length,
      remainingStagesCount: remainingLines.length,
      totalContractNet: cMeta.totalContractNet,
      settledNet,
      remainingNet,
      remainingStages: remainingLines.map((w) => ({
        lp: w.lp,
        opis: w.productName,
        ilosc: round3(w.remainingQuantity),
        jm: w.unit,
        wartoscNetto:
          w.unitNetPrice !== null ? round2(w.unitNetPrice * w.remainingQuantity) : null,
      })),
    });
  }

  for (const w of wzLinesPool) {
    if (w.remainingQuantity <= 0.001) continue;
    // Future contract stages belong in contractProgress, NOT in unmatched WZ remainders!
    if (virtualContractMetaByDocId.has(w.documentId)) continue;
    openWzRemainders.push({
      wzDocumentId: w.documentId,
      wzNumber: w.documentNumber,
      wzDate: w.issueDate,
      wzLineLp: w.lp,
      productName: w.productName,
      code: w.code || undefined,
      originalQuantity: w.quantity,
      settledQuantity: round3(w.quantity - w.remainingQuantity),
      remainingQuantity: round3(w.remainingQuantity),
      unit: w.unit,
      unitNetPrice: w.unitNetPrice,
      remainingNetValue:
        w.unitNetPrice !== null ? round2(w.unitNetPrice * w.remainingQuantity) : null,
      bbox: w.bbox,
    });
  }
  const contractProgress = Array.from(contractProgressMap.values());

  const totalInvoiceNet = round2(
    lineMatches.reduce((acc, m) => acc + (m.invoiceNetValue ?? 0), 0)
  );
  const totalWzMatchedNet = round2(
    lineMatches.reduce((acc, m) => acc + (m.wzTotalNetMatched ?? 0), 0)
  );
  const totalDiscountSavedNet = round2(
    lineMatches.reduce((acc, m) => acc + (m.discountNetPln ?? 0), 0)
  );
  const averageDiscountPct =
    totalWzMatchedNet > 0 ? round2((totalDiscountSavedNet / totalWzMatchedNet) * 100) : null;

  const priceAlertCount = lineMatches.filter(
    (m) => m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' || m.status === 'QTY_MISMATCH'
  ).length;
  const extraInvoiceLinesCount = lineMatches.filter(
    (m) => m.status === 'EXTRA_ON_INVOICE_NO_WZ'
  ).length;
  const transportLinesCount = lineMatches.filter((m) => m.status === 'TRANSPORT_OR_PALLET').length;
  const discountLinesCount = lineMatches.filter(
    (m) => m.status === 'MATCHED_WITH_DISCOUNT'
  ).length;
  const matchedLinesCount = lineMatches.filter(
    (m) =>
      m.status === 'MATCHED_OK' ||
      m.status === 'MATCHED_WITH_DISCOUNT' ||
      m.status === 'MISSING_TYPICAL_DISCOUNT'
  ).length;

  const overallStatus: SettlementRunResult['summary']['overallStatus'] =
    priceAlertCount > 0 || extraInvoiceLinesCount > 0 || missingWzAlerts.length > 0
      ? 'HAS_ALERTS'
      : openWzRemainders.length > 0 ||
          transportLinesCount > 0 ||
          lineMatches.some((m) => m.status === 'MISSING_TYPICAL_DISCOUNT')
        ? 'NEEDS_REVIEW'
        : 'READY_TO_APPROVE';

  const operationalWarnings: SettlementOperationalWarning[] = [
    ...auditContractCommercialTerms({
      invoices,
      contractDocs,
      historicalInvoices: params.historicalInvoices,
    }),
    ...auditSiteRulesAndHistoricalPrices({
      invoices,
      historicalSupplierInvoices: params.historicalInvoices,
    }),
  ];

  return {
    runId: `settle_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    executedAtIso: new Date().toISOString(),
    siteName,
    supplierNip,
    supplierName,
    schemaId: schema.id,
    schemaName: schema.schemaName,
    executorModel: params.executorModel || 'JS Deterministyczny (0 zł)',
    invoiceIds: invoices.map((i) => i.meta.documentId),
    wzIdsConsidered: selectedWzDocs.map((w) => w.meta.documentId),
    wzIdsMatched: Array.from(matchedWzDocIds),
    lineMatches,
    openWzRemainders,
    missingWzAlerts,
    protocolReminders,
    contractProgress,
    operationalWarnings,
    trace,
    summary: {
      totalInvoiceNet,
      totalWzMatchedNet,
      totalDiscountSavedNet,
      averageDiscountPct,
      matchedLinesCount,
      discountLinesCount,
      priceAlertCount,
      extraInvoiceLinesCount,
      transportLinesCount,
      openWzRemaindersCount: openWzRemainders.length,
      missingWzDocsCount: missingWzAlerts.length,
      overallStatus,
    },
  };
}

/**
 * Zastosowuje zatwierdzone rozliczenie do tablicy IncomingDocumentRecord
 * (zapisuje `stanRozliczenia` na rozliczonych fakturach i WZ, w tym salda częściowe).
 */
export function applyApprovedSettlementToRecords(
  records: IncomingDocumentRecord[],
  run: SettlementRunResult,
  operatorName: string
): IncomingDocumentRecord[] {
  const nowIso = new Date().toISOString();
  const invSet = new Set(run.invoiceIds);
  const wzMatchedSet = new Set(run.wzIdsMatched);

  const remainingByWzId = new Map<string, Record<number, number>>();
  for (const rem of run.openWzRemainders) {
    const cur = remainingByWzId.get(rem.wzDocumentId) || {};
    cur[rem.wzLineLp] = rem.remainingQuantity;
    remainingByWzId.set(rem.wzDocumentId, cur);
  }

  const invNumbers = records
    .filter((r) => invSet.has(r.meta.documentId))
    .map((r) => r.dokument.numer);
  const wzNumbers = records
    .filter((r) => wzMatchedSet.has(r.meta.documentId))
    .map((r) => r.dokument.numer);

  return records.map((rec) => {
    if (invSet.has(rec.meta.documentId)) {
      return {
        ...rec,
        stanRozliczenia: {
          status: 'ROZLICZONA',
          powiazaneDokumenty: wzNumbers,
          powiazaneDokumentyIds: run.wzIdsMatched,
          rozliczonoIso: nowIso,
          rozliczylOperator: operatorName,
          zastosowanySchematId: run.schemaId,
          sumaRabatuNetto: run.summary.totalDiscountSavedNet,
        },
      };
    }
    if (wzMatchedSet.has(rec.meta.documentId)) {
      const remMap = remainingByWzId.get(rec.meta.documentId);
      const hasRemainder = remMap && Object.values(remMap).some((q) => q > 0.01);
      const prevInvNos = rec.stanRozliczenia?.powiazaneDokumenty || [];
      const prevInvIds = rec.stanRozliczenia?.powiazaneDokumentyIds || [];
      return {
        ...rec,
        stanRozliczenia: {
          status: hasRemainder ? 'CZESCIOWO_ROZLICZONA' : 'ROZLICZONA',
          powiazaneDokumenty: Array.from(new Set([...prevInvNos, ...invNumbers])),
          powiazaneDokumentyIds: Array.from(new Set([...prevInvIds, ...run.invoiceIds])),
          rozliczonoIso: nowIso,
          rozliczylOperator: operatorName,
          zastosowanySchematId: run.schemaId,
          ...(remMap ? { pozostalaIloscWgLp: remMap } : {}),
        },
      };
    }
    return rec;
  });
}

export function describeSettlementSchemaMathFunctions(schema: SettlementSchema): Array<{
  code: string;
  formula: string;
  label: string;
}> {
  const fns: Array<{ code: string; formula: string; label: string }> = [
    {
      code: 'LINK_DOCS',
      formula:
        schema.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS'
          ? 'FV.nrWZ ∈ {WZ.numer}'
          : schema.documentLinking === 'HYBRID'
            ? `FV.nrWZ ∪ Pula(Budowa, Dostawca, ±${schema.dateWindowDays} dni)`
            : `Pula(Budowa, Dostawca, ±${schema.dateWindowDays} dni)`,
      label:
        schema.documentLinking === 'BY_EXPLICIT_WZ_NUMBERS'
          ? 'Łączenie po jawnych numerach WZ na fakturze'
          : 'Łączenie z puli otwartych WZ tej samej budowy',
    },
    {
      code: 'QTY_SUM',
      formula: schema.itemMatching.allowMultiWzAggregation
        ? '∑(Ilość_WZ[1..n]) == Ilość_FV'
        : 'Ilość_WZ == Ilość_FV (1:1)',
      label: schema.itemMatching.allowMultiWzAggregation
        ? 'Sumowanie ilości z wielu WZ do jednej pozycji FV'
        : 'Parowanie ilościowe 1 do 1',
    },
    {
      code: 'PRICE_CHECK',
      formula:
        schema.pricePolicy.mode === 'WZ_CAN_BE_HIGHER'
          ? 'Cena_FV ≤ Cena_WZ ⇒ Rabat = ∑WZ − ∑FV (OK); Cena_FV > Cena_WZ ⇒ ALERT'
          : schema.pricePolicy.mode === 'ALLOW_VARIANCE_PCT'
            ? `|Cena_FV − Cena_WZ| ≤ ${schema.pricePolicy.maxVariancePct ?? 2}%`
            : `|Cena_FV − Cena_WZ| ≤ ${schema.pricePolicy.tolerancePln.toFixed(2)} zł`,
      label:
        schema.pricePolicy.mode === 'WZ_CAN_BE_HIGHER'
          ? 'Rabat na FV względem WZ jest dozwolony i liczony jako oszczędność'
          : schema.pricePolicy.mode === 'ALLOW_VARIANCE_PCT'
            ? 'Kontrola odchyłki procentowej ceny'
            : 'Ścisła zgodność cenowa 1:1',
    },
    {
      code: 'NAME_ALIAS',
      formula: `${schema.itemMatching.matchByCodeFirst ? 'Kod → ' : ''}Alias(${schema.learnedItemAliases.length}) → Nazwa${schema.itemMatching.useSmallModelSemanticFallback ? ' → Flash-Lite' : ''}`,
      label: 'Kolejność dopasowania nazw towarów (JS za 0 zł + fallback AI)',
    },
  ];
  if (schema.completenessPolicy.separateTransportAndPallets) {
    fns.push({
      code: 'TRANSPORT',
      formula: 'Pozycja ∈ {transport, HDS, paleta, kaucja} ⇒ osobny wiersz (bez błędu braku WZ)',
      label: 'Wydzielenie usług transportowych i palet',
    });
  }
  return fns;
}

/**
 * Buduje pełny, skategoryzowany raport JSON z rozliczenia (analogiczny do JSON-a WZ/Faktury),
 * gotowy do zapisu w Firestore (`settlement_reports`), audytu przez modele AI oraz obiegu
 * akceptacji z wirtualnymi pieczątkami: Biuro (Monika) → Dyrektor → Prezes.
 */
export function buildSettlementReportRecord(params: {
  run: SettlementRunResult;
  schema: SettlementSchema;
  invoices: IncomingDocumentRecord[];
  allSupplierWzDocs: IncomingDocumentRecord[];
  biuroStamp?: SettlementVirtualStamp | null;
  monthKey?: string;
  routing?: SettlementRoutingInfo | null;
  auditExplanations?: SettlementAuditExplanation[];
}): SettlementReportRecord {
  const {
    run,
    schema,
    invoices,
    allSupplierWzDocs,
    biuroStamp,
    monthKey,
    routing,
    auditExplanations,
  } = params;
  const nowIso = new Date().toISOString();
  const derivedMonthKey =
    (monthKey && /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : '') ||
    (invoices
      .map((i) => resolveDocumentMonthKey(i.dokument?.dataWystawienia))
      .find((m) => /^\d{4}-\d{2}$/.test(m)) ??
      nowIso.slice(0, 7));

  const matchedWzSet = new Set(run.wzIdsMatched);
  const invById = new Map(invoices.map((i) => [i.meta.documentId, i]));
  const wzById = new Map(allSupplierWzDocs.map((w) => [w.meta.documentId, w]));

  const invoiceNumbers = run.invoiceIds.map((id) => invById.get(id)?.dokument.numer || id);
  const wzNumbersMatched = run.wzIdsMatched.map((id) => wzById.get(id)?.dokument.numer || id);

  // WZ, które w ogóle nie zostały użyte w tym rozliczeniu (pozostają niepołączone)
  const unmatchedWzDocs = allSupplierWzDocs.filter(
    (w) => !matchedWzSet.has(w.meta.documentId) && w.stanRozliczenia?.status !== 'ROZLICZONA'
  );

  const caleNiepolaczoneWz: SettlementUnmatchedWzSummary[] = unmatchedWzDocs.map((w) => {
    const itemsCount = extractLineDescriptors(w, false).length;
    const net = round2(w.podsumowanie?.razemNetto ?? 0);
    const hasExtraOnInv = run.summary.extraInvoiceLinesCount > 0;
    const ocenaAi = hasExtraOnInv
      ? `WZ ${w.dokument.numer} nie połączyła się automatycznie z żadną pozycją faktury, ale na fakturze są pozycje bez WZ — sprawdź, czy towary nie mają całkiem innych nazw lub jednostek (możesz dopisać alias).`
      : `WZ ${w.dokument.numer} (${net.toFixed(2)} zł netto, ${itemsCount} poz.) nie jest objęta tą fakturą — prawdopodobnie dostawca zafakturuje ją na kolejnej fakturze zbiorczej (zostaje otwarta na budowie).`;
    return {
      wzDocumentId: w.meta.documentId,
      wzNumber: w.dokument.numer,
      issueDate: w.dokument.dataWystawienia,
      totalNet: net,
      itemCount: itemsCount,
      ocenaAi,
    };
  });

  // Kategoryzacja wydatków wg kategorii materiałowej z pozycji faktur
  const catMap = new Map<string, { sumaNetto: number; liczbaPozycji: number }>();
  for (const inv of invoices) {
    const descriptors = extractLineDescriptors(inv, false);
    const descByLp = new Map(descriptors.map((d) => [d.lp, d]));
    const rows = Array.isArray(inv.tabelaPozycji) ? inv.tabelaPozycji : [];
    for (const row of rows) {
      const cat = String(
        row.klasyfikacja?.departmentId ||
          row.klasyfikacja?.categoryId ||
          'Materiały budowlane (ogólne)'
      ).trim();
      const val = Number(descByLp.get(row.lp)?.netValue ?? 0);
      const prev = catMap.get(cat) || { sumaNetto: 0, liczbaPozycji: 0 };
      prev.sumaNetto = round2(prev.sumaNetto + (Number.isFinite(val) ? val : 0));
      prev.liczbaPozycji += 1;
      catMap.set(cat, prev);
    }
  }
  const kategorieMaterialow = Array.from(catMap.entries())
    .map(([kategoria, v]) => ({ kategoria, ...v }))
    .sort((a, b) => b.sumaNetto - a.sumaNetto);

  const pozycjeFvBezWz = run.lineMatches.filter((m) => m.status === 'EXTRA_ON_INVOICE_NO_WZ');
  const totalIssues =
    run.summary.priceAlertCount + run.summary.extraInvoiceLinesCount + run.summary.missingWzDocsCount;

  const statusOgolny: SettlementReportRecord['kategoryzacja']['statusOgolny'] =
    totalIssues > 0
      ? 'ALERTY'
      : run.summary.openWzRemaindersCount > 0 || caleNiepolaczoneWz.length > 0
        ? 'CZESCIOWE'
        : 'GOTOWE';

  const wnioskiPl: string[] = [];
  if (run.summary.matchedLinesCount > 0) {
    wnioskiPl.push(
      `Połączono ${run.summary.matchedLinesCount} z ${run.lineMatches.length} pozycji faktury z ${wzNumbersMatched.length} dokumentami WZ (${wzNumbersMatched.join(', ') || 'brak'}).`
    );
  }
  if (run.summary.totalDiscountSavedNet > 0.01) {
    wnioskiPl.push(
      `Dostawca udzielił rabatu na fakturze względem WZ: oszczędność ${run.summary.totalDiscountSavedNet.toFixed(2)} zł netto${
        run.summary.averageDiscountPct !== null ? ` (${run.summary.averageDiscountPct.toFixed(1)}%)` : ''
      } — zgodne ze schematem.`
    );
  }
  if (run.missingWzAlerts.length > 0) {
    wnioskiPl.push(
      `Brakuje ${run.missingWzAlerts.length} dokumentów WZ wskazanych na fakturze (${run.missingWzAlerts.map((a) => a.missingWzNumber).join(', ')}) — trzeba dosłać skan z budowy.`
    );
  }
  if (pozycjeFvBezWz.length > 0) {
    wnioskiPl.push(
      `${pozycjeFvBezWz.length} pozycji na fakturze nie ma pokrycia w wgranych WZ — prawdopodobnie brakuje skanu WZ z budowy lub towar figuruje pod inną nazwą.`
    );
  }
  if (run.summary.priceAlertCount > 0) {
    wnioskiPl.push(
      `Wykryto ${run.summary.priceAlertCount} pozycji, gdzie cena na fakturze jest wyższa niż na WZ lub nie zgadza się ilość — wymaga wyjaśnienia z dostawcą.`
    );
  }
  if (caleNiepolaczoneWz.length > 0) {
    wnioskiPl.push(
      `${caleNiepolaczoneWz.length} dokumentów WZ (${caleNiepolaczoneWz.map((w) => w.wzNumber).join(', ')}) pozostało niepołączonych — nie wchodzą w tę fakturę i przechodzą jako otwarte na kolejną fakturę.`
    );
  } else if (run.openWzRemainders.length > 0) {
    wnioskiPl.push(
      `Zostało ${run.openWzRemainders.length} częściowo rozliczonych pozycji na WZ — przejdą automatycznie na kolejną fakturę.`
    );
  }

  if (auditExplanations && auditExplanations.length > 0) {
    for (const e of auditExplanations) {
      wnioskiPl.push(
        `[Wyjaśnienie audytu AI${e.productName ? ` · ${e.productName}` : ''}]: ${e.explanationPl}`
      );
    }
  }

  const czyCzegosBrakuje = totalIssues > 0;
  const podsumowaniePl = czyCzegosBrakuje
    ? `Wykryto ${totalIssues} nieścisłości (brakujące WZ lub rozbieżności cen/ilości) — sprawdź zaznaczone na czerwono pozycje przed akceptacją.`
    : caleNiepolaczoneWz.length > 0 || run.openWzRemainders.length > 0
      ? `Faktura w 100% pokrywa się ze sparowanymi WZ. Pozostałe ${caleNiepolaczoneWz.length} całe WZ / ${run.openWzRemainders.length} pozycji czekają na kolejną fakturę.`
      : `Wszystkie pozycje faktury i WZ spinają się w 100% bez braków — rozliczenie gotowe do akceptacji Biura i przekazania do Dyrektora.`;

  const rekomendacjaPl = czyCzegosBrakuje
    ? 'Zweryfikuj brakujące WZ z kierownikiem budowy lub poproś dostawcę o korektę ceny przed wysłaniem do Dyrektora.'
    : 'Możesz zaakceptować rozliczenie pieczątką Biura i przekazać je do podpisu Dyrektora.';

  const etap: SettlementApprovalStage = biuroStamp
    ? 'ZAAKCEPTOWANE_BIURO_DO_DYREKTORA'
    : 'DO_AKCEPTACJI_BIURA';

  const safeSupplier = normalizeNip(run.supplierNip) || 'supplier';
  return {
    id: `sr_${safeSupplier}_${Date.now().toString(36)}`,
    formatVersion: 'QDLATY_SETTLEMENT_REPORT_V1',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    meta: {
      runId: run.runId,
      monthKey: derivedMonthKey,
      siteName: run.siteName,
      supplierNip: run.supplierNip,
      supplierName: run.supplierName,
      schemaId: schema.id,
      schemaVersion: schema.version,
      schemaName: schema.schemaName,
      executorModel: run.executorModel,
      invoiceIds: run.invoiceIds,
      invoiceNumbers,
      wzIdsMatched: run.wzIdsMatched,
      wzNumbersMatched,
      wzIdsUnmatched: caleNiepolaczoneWz.map((w) => w.wzDocumentId),
      wzNumbersUnmatched: caleNiepolaczoneWz.map((w) => w.wzNumber),
      contextDocIdsMatched: Array.from(
        new Set([
          ...run.wzIdsMatched
            .filter((id) => id.startsWith('ctx_'))
            .map((id) => id.slice(4)),
          ...(run.contractProgress ?? []).map((cp) => cp.contractDocumentId),
        ])
      ),
    },
    kategoryzacja: {
      statusOgolny,
      liczbaFaktur: run.invoiceIds.length,
      liczbaWzSparowanych: run.wzIdsMatched.length,
      liczbaWzNiepolaczonych: caleNiepolaczoneWz.length,
      liczbaPozycjiFv: run.lineMatches.length,
      liczbaPozycjiSparowanych: run.summary.matchedLinesCount,
      liczbaPozycjiZRabatem: run.summary.discountLinesCount,
      liczbaProblemow: totalIssues,
      liczbaResztekWz: run.summary.openWzRemaindersCount,
      kategorieMaterialow,
    },
    schematMatematyczny: {
      schema,
      funkcjeMatematyczne: describeSettlementSchemaMathFunctions(schema),
    },
    bilans: {
      sumaFakturNetto: run.summary.totalInvoiceNet,
      sumaSparowanychWzNetto: run.summary.totalWzMatchedNet,
      zaoszczedzonyRabatNetto: run.summary.totalDiscountSavedNet,
      sredniRabatProcent: run.summary.averageDiscountPct,
      roznicaNetto: round2(run.summary.totalWzMatchedNet - run.summary.totalInvoiceNet),
    },
    powiazaniaPozycji: run.lineMatches,
    pozostaleNiepolaczone: {
      brakujaceWzDokumenty: run.missingWzAlerts,
      pozycjeFvBezWz,
      pozostalePozycjeWz: run.openWzRemainders,
      caleNiepolaczoneWz,
    },
    ocenaAi: {
      podsumowaniePl,
      czyCzegosBrakuje,
      wnioskiPl,
      rekomendacjaPl,
    },
    sladWykonania: run.trace,
    ...(auditExplanations && auditExplanations.length > 0
      ? { wyjasnieniaAudytuAi: auditExplanations }
      : {}),
    ...(run.contractProgress && run.contractProgress.length > 0
      ? { postepUmow: run.contractProgress }
      : {}),
    ...(run.protocolReminders && run.protocolReminders.length > 0
      ? { przypomnieniaProtokolow: run.protocolReminders }
      : {}),
    ...(run.operationalWarnings && run.operationalWarnings.length > 0
      ? { uwagiKontraktoweIHistoryczne: run.operationalWarnings }
      : {}),
    obiegAkceptacji: {
      etap,
      pieczatki: biuroStamp ? [biuroStamp] : [],
      ...(routing ? { routing } : {}),
    },
  };
}

export interface SettlementSamplePriceDiff {
  productName: string;
  invoiceNumber: string;
  wzNumber: string;
  wzPrice: number;
  fvPrice: number;
  diffPln: number;
  diffPct: number | null;
  cheaperOnInvoice: boolean;
}

export interface SettlementSampleAliasCandidate {
  id: string;
  invoiceProductName: string;
  wzProductName: string;
  invoiceUnit: string;
  wzUnit: string;
  invoiceNet: number | null;
  wzNet: number | null;
  invoiceNumber: string;
  wzNumber: string;
  similarityScore: number;
}

export interface SettlementSampleTransportLine {
  productName: string;
  netValue: number | null;
  invoiceNumber: string;
}

export interface SupplierSettlementSampleProbe {
  detectedWzRefsOnInvoices: string[];
  suggestedLinking: 'BY_EXPLICIT_WZ_NUMBERS' | 'BY_SITE_POOL' | 'HYBRID';
  confidentPairsCount: number;
  totalInvoiceLines: number;
  totalWzLines: number;
  priceDifferenceSamples: SettlementSamplePriceDiff[];
  ambiguousAliasCandidates: SettlementSampleAliasCandidate[];
  transportCandidates: SettlementSampleTransportLine[];
}

export function probeSupplierSettlementSample(
  invoices: IncomingDocumentRecord[],
  wzDocs: IncomingDocumentRecord[]
): SupplierSettlementSampleProbe {
  const probeSchema = buildDefaultPresetSchema({
    supplierNip: '',
    supplierName: '',
    preset: 'CMB_EXPLICIT_WZ',
  });

  const detectedRefsSet = new Set<string>();
  for (const inv of invoices) {
    for (const ref of extractWzNumbersFromDocument(inv, probeSchema)) {
      detectedRefsSet.add(ref);
    }
  }
  const detectedWzRefsOnInvoices = Array.from(detectedRefsSet);
  const suggestedLinking: SupplierSettlementSampleProbe['suggestedLinking'] =
    detectedWzRefsOnInvoices.length > 0 ? 'BY_EXPLICIT_WZ_NUMBERS' : 'BY_SITE_POOL';

  const invLines = invoices.flatMap((inv) => extractLineDescriptors(inv, false));
  const wzLines = wzDocs.flatMap((wz) => extractLineDescriptors(wz, false));

  const transportRx = new RegExp(DEFAULT_TRANSPORT_KEYWORDS.join('|'), 'i');
  const transportCandidates: SettlementSampleTransportLine[] = [];
  const priceDifferenceSamples: SettlementSamplePriceDiff[] = [];
  const ambiguousAliasCandidates: SettlementSampleAliasCandidate[] = [];
  const usedWzKeys = new Set<string>();
  let confidentPairsCount = 0;

  for (const invL of invLines) {
    if (transportRx.test(invL.normalizedName)) {
      transportCandidates.push({
        productName: invL.productName,
        netValue: invL.netValue,
        invoiceNumber: invL.documentNumber,
      });
      continue;
    }

    let bestWz: NormalizedLineDescriptor | null = null;
    let bestScore = 0;
    let matchedByCode = false;

    for (const wzL of wzLines) {
      const wKey = `${wzL.documentId}:${wzL.lp}`;
      if (usedWzKeys.has(wKey)) continue;

      if (invL.code && wzL.code && invL.code === wzL.code) {
        bestWz = wzL;
        bestScore = 1;
        matchedByCode = true;
        break;
      }

      const sim = Math.max(
        tokenJaccardSimilarity(invL.tokens, wzL.tokens),
        truncatedNamePrefixSimilarity(invL.normalizedName, wzL.normalizedName, invL.tokens, wzL.tokens)
      );
      if (sim > bestScore) {
        bestScore = sim;
        bestWz = wzL;
      }
    }

    if (bestWz && (matchedByCode || bestScore >= 0.5)) {
      usedWzKeys.add(`${bestWz.documentId}:${bestWz.lp}`);
      confidentPairsCount += 1;

      const wzPrice = bestWz.unitNetPrice ?? bestWz.netValue;
      const fvPrice = invL.unitNetPrice ?? invL.netValue;
      if (wzPrice !== null && fvPrice !== null && Math.abs(wzPrice - fvPrice) > 0.01) {
        const diffPln = round2(wzPrice - fvPrice);
        const diffPct = wzPrice > 0 ? round2((diffPln / wzPrice) * 100) : null;
        priceDifferenceSamples.push({
          productName: invL.productName,
          invoiceNumber: invL.documentNumber,
          wzNumber: bestWz.documentNumber,
          wzPrice: round2(wzPrice),
          fvPrice: round2(fvPrice),
          diffPln,
          diffPct,
          cheaperOnInvoice: diffPln > 0,
        });
      }
    } else if (bestWz) {
      const netClose =
        invL.netValue !== null &&
        bestWz.netValue !== null &&
        Math.max(invL.netValue, bestWz.netValue) > 0 &&
        Math.abs(invL.netValue - bestWz.netValue) / Math.max(invL.netValue, bestWz.netValue) <= 0.15;
      if (bestScore >= 0.25 || netClose) {
        ambiguousAliasCandidates.push({
          id: `${invL.documentId}:${invL.lp}__${bestWz.documentId}:${bestWz.lp}`,
          invoiceProductName: invL.productName,
          wzProductName: bestWz.productName,
          invoiceUnit: invL.unit,
          wzUnit: bestWz.unit,
          invoiceNet: invL.netValue,
          wzNet: bestWz.netValue,
          invoiceNumber: invL.documentNumber,
          wzNumber: bestWz.documentNumber,
          similarityScore: round2(bestScore),
        });
      }
    }
  }

  return {
    detectedWzRefsOnInvoices,
    suggestedLinking,
    confidentPairsCount,
    totalInvoiceLines: invLines.length,
    totalWzLines: wzLines.length,
    priceDifferenceSamples: priceDifferenceSamples.slice(0, 6),
    ambiguousAliasCandidates: ambiguousAliasCandidates.slice(0, 6),
    transportCandidates: transportCandidates.slice(0, 6),
  };
}

export interface SettlementSchemaDriftSignal {
  hasDrift: boolean;
  severity: 'NONE' | 'WARNING' | 'CRITICAL';
  reasonPl: string;
  unmatchedRatio: number;
}

export function detectSettlementSchemaDrift(
  run: SettlementRunResult,
  openWzCount: number
): SettlementSchemaDriftSignal {
  if (run.lineMatches.length === 0 || openWzCount === 0) {
    return { hasDrift: false, severity: 'NONE', reasonPl: '', unmatchedRatio: 0 };
  }

  const nonTransportLines = run.lineMatches.filter(
    (m) => m.status !== 'TRANSPORT_OR_PALLET'
  );
  if (nonTransportLines.length === 0) {
    return { hasDrift: false, severity: 'NONE', reasonPl: '', unmatchedRatio: 0 };
  }

  const unmatchedCount = run.summary.extraInvoiceLinesCount;
  const unmatchedRatio = round2(unmatchedCount / nonTransportLines.length);

  if (run.summary.matchedLinesCount === 0 && nonTransportLines.length > 0) {
    return {
      hasDrift: true,
      severity: 'CRITICAL',
      reasonPl: `Zapisany schemat nie spiął żadnej pozycji faktury mimo ${openWzCount} dostępnych WZ — dostawca mógł zmienić układ lub zasady fakturowania.`,
      unmatchedRatio: 1,
    };
  }

  if (unmatchedRatio >= 0.4) {
    const pct = Math.round(unmatchedRatio * 100);
    return {
      hasDrift: true,
      severity: unmatchedRatio >= 0.7 ? 'CRITICAL' : 'WARNING',
      reasonPl: `Aż ${pct}% pozycji (${unmatchedCount}/${nonTransportLines.length}) nie spięło się ze starego schematu — warto zaktualizować zasady z AI.`,
      unmatchedRatio,
    };
  }

  return { hasDrift: false, severity: 'NONE', reasonPl: '', unmatchedRatio };
}

// ============================================================================
// LEKKI SKANER STRUKTURY DOKUMENTÓW DOSTAWCY NA BUDOWIE (0 zł AI)
// ============================================================================

export interface SupplierLandscapeInput {
  siteName: string;
  supplierNip: string;
  supplierName: string;
  invoices: IncomingDocumentRecord[];
  wzDocs: IncomingDocumentRecord[];
  commercialDocs: IncomingDocumentRecord[];
  contractDocs?: ContextDocumentRecord[];
  supplierTemplates?: ContractorTemplate[];
  existingSchema?: SettlementSchema | null;
}

export interface LandscapePairPreview {
  id: string;
  streamKind: SettlementStreamKind;
  invoiceId: string;
  invoiceNumber: string;
  baseDocId: string;
  baseDocNumber: string;
  baseDocType: string;
  baseDocRoleLabel: string;
  matchedItemsCount: number;
  sampleProductName: string;
  invoiceQty: number;
  baseQty: number;
  unit: string;
  invoiceUnitNet: number | null;
  baseUnitNet: number | null;
  invoiceNetTotal: number | null;
  baseNetTotal: number | null;
  priceDiffNet: number | null; // dodatnie = rabat na FV (bazowy > FV)
  isDiscountOnInvoice: boolean;
  confidenceNotePl: string;
}

export interface SupplierDocumentLandscape {
  counts: {
    invoices: number;
    wz: number;
    commercial: number;
    contracts: number;
  };
  templatesOverview: Array<{
    templateId: string;
    templateName: string;
    documentType: DocumentType;
    inferredRoleLabel: string;
    columnHeaders: string[];
    customMetadataKeys: string[];
    hasSignaturePolicy: boolean;
  }>;
  contractsOverview: Array<{
    documentId: string;
    typ: string;
    numer: string;
    modelRozliczenia: string;
    limitKwotyNetto: number | null;
    wymaganeDokumentyPrzedFaktura: string[];
    itemsCount: number;
  }>;
  detectedPairPreviews: LandscapePairPreview[];
  activeStreamKindsInSchema: SettlementStreamKind[];
  unhandledCandidateStreams: SettlementStreamKind[];
  needsDiscoveryWizard: boolean;
  triggerReason: 'NONE' | 'FIRST_TIME_SUPPLIER' | 'NEW_UNHANDLED_DOCUMENT_STREAM';
  summaryPl: string;
}

export function probeSupplierDocumentLandscape(
  input: SupplierLandscapeInput
): SupplierDocumentLandscape {
  const invoices = deduplicateIncomingDocuments(input.invoices).filter(
    (d) => d.stanRozliczenia?.status !== 'ROZLICZONA'
  );
  const wzDocs = deduplicateIncomingDocuments(input.wzDocs).filter(
    (d) => d.stanRozliczenia?.status !== 'ROZLICZONA'
  );
  const commercialDocs = deduplicateIncomingDocuments(input.commercialDocs).filter(
    (d) => d.stanRozliczenia?.status !== 'ROZLICZONA'
  );
  const contractDocs = input.contractDocs ?? [];
  const supplierTemplates = input.supplierTemplates ?? [];

  const activeStreamKindsInSchema: SettlementStreamKind[] = input.existingSchema
    ? getEffectiveSchemaStreams(input.existingSchema).map((s) => s.kind)
    : [];

  const templatesOverview = supplierTemplates.map((tpl) => {
    const rawHeader = [
      tpl.extractionRules?.classificationProfile?.documentSubtype || '',
      ...(tpl.extractionRules?.classificationProfile?.evidencePhrases ?? []),
    ].join(' ');
    const normTitle = normalizeSettlementText(`${tpl.templateName} ${rawHeader}`);
    const inferredRoleLabel =
      tpl.documentType === 'WZ'
        ? 'WZ'
        : tpl.documentType === 'FAKTURA_VAT'
          ? 'Faktura VAT'
          : tpl.documentType === 'FAKTURA_ZALICZKOWA'
            ? 'Faktura zaliczkowa'
            : tpl.documentType === 'PROFORMA'
              ? 'Proforma'
              : tpl.documentType === 'PARAGON'
                ? 'Paragon'
                : /\brez\b|rezerwacj/.test(normTitle)
                  ? 'Rezerwacja towaru'
                  : /\bzam\b|zamowien/.test(normTitle)
                    ? 'Zamówienie'
                    : tpl.documentType;
    return {
      templateId: tpl.id,
      templateName: tpl.templateName,
      documentType: tpl.documentType,
      inferredRoleLabel,
      columnHeaders: (tpl.columns ?? [])
        .filter((c) => c.columnSource !== 'VIRTUAL')
        .map((c) => c.sourceHeader)
        .slice(0, 12),
      customMetadataKeys: (tpl.extractionRules?.customMetadataRules ?? [])
        .map((r) => r.fieldKey)
        .slice(0, 10),
      hasSignaturePolicy: Boolean(
        tpl.signaturePolicy ?? tpl.extractionRules?.versioning?.signaturePolicy
      ),
    };
  });

  const contractsOverview = contractDocs.map((c) => ({
    documentId: c.meta.documentId,
    typ: c.dokument.typ,
    numer: c.dokument.numer,
    modelRozliczenia: c.warunkiFinansowe?.modelRozliczenia || 'NIEOKRESLONY',
    limitKwotyNetto: c.warunkiFinansowe?.limitKwotyNetto ?? null,
    wymaganeDokumentyPrzedFaktura: c.warunkiFinansowe?.wymaganeDokumentyPrzedFaktura ?? [],
    itemsCount: Array.isArray(c.tabelaPozycjiUmownych) ? c.tabelaPozycjiUmownych.length : 0,
  }));

  const detectedPairPreviews: LandscapePairPreview[] = [];

  const scanStreamCandidates = (
    streamKind: SettlementStreamKind,
    baseDocs: Array<{ doc: IncomingDocumentRecord; baseDocType: string; roleLabel: string }>
  ) => {
    for (const inv of invoices) {
      const invLines = extractLineDescriptors(inv, false);
      if (invLines.length === 0) continue;

      for (const { doc: baseDoc, baseDocType, roleLabel } of baseDocs) {
        const baseLines = extractLineDescriptors(baseDoc, true);
        if (baseLines.length === 0) continue;

        let matchedItemsCount = 0;
        let firstMatch: {
          invL: NormalizedLineDescriptor;
          baseL: NormalizedLineDescriptor;
          reason: string;
        } | null = null;

        const usedBaseLps = new Set<number>();
        for (const invL of invLines) {
          let bestBase: NormalizedLineDescriptor | null = null;
          let bestScore = 0;
          let bestReason = '';

          for (const bL of baseLines) {
            if (usedBaseLps.has(bL.lp)) continue;
            if (invL.code && bL.code && invL.code === bL.code) {
              bestBase = bL;
              bestScore = 1;
              bestReason = 'zgodny kod towaru';
              break;
            }
            const sim = Math.max(
              tokenJaccardSimilarity(invL.tokens, bL.tokens),
              truncatedNamePrefixSimilarity(invL.normalizedName, bL.normalizedName, invL.tokens, bL.tokens)
            );
            const qtyEq = Math.abs(invL.quantity - bL.quantity) < 0.01;
            const netClose =
              invL.netValue !== null &&
              bL.netValue !== null &&
              Math.max(invL.netValue, bL.netValue) > 0 &&
              Math.abs(invL.netValue - bL.netValue) / Math.max(invL.netValue, bL.netValue) <= 0.25;
            if (sim > bestScore && (sim >= 0.35 || (qtyEq && netClose && sim >= 0.15))) {
              bestBase = bL;
              bestScore = sim;
              bestReason = qtyEq ? 'zbieżna nazwa i ilość' : 'zbieżna nazwa pozycji';
            }
          }

          if (!bestBase && streamKind === 'CONTRACT_SERVICE') {
            const invNet = inv.podsumowanie.razemNetto ?? invL.netValue;
            const baseNet = baseDoc.podsumowanie.razemNetto ?? baseLines[0]?.netValue ?? null;
            if (
              invNet !== null &&
              baseNet !== null &&
              baseNet > 0 &&
              Math.abs(invNet - baseNet) / baseNet <= 0.05
            ) {
              bestBase = baseLines[0];
              bestScore = 0.9;
              bestReason = 'zgodna kwota z limitem/pozycją umowy';
            }
          }

          if (bestBase) {
            usedBaseLps.add(bestBase.lp);
            matchedItemsCount += 1;
            if (!firstMatch) {
              firstMatch = { invL, baseL: bestBase, reason: bestReason };
            }
          }
        }

        if (matchedItemsCount > 0 && firstMatch) {
          const invNet = firstMatch.invL.netValue ?? inv.podsumowanie.razemNetto ?? null;
          const baseNet = firstMatch.baseL.netValue ?? baseDoc.podsumowanie.razemNetto ?? null;
          const priceDiffNet =
            invNet !== null && baseNet !== null ? round2(baseNet - invNet) : null;
          detectedPairPreviews.push({
            id: `${streamKind}::${inv.meta.documentId}::${baseDoc.meta.documentId}`,
            streamKind,
            invoiceId: inv.meta.documentId,
            invoiceNumber: inv.dokument.numer,
            baseDocId: baseDoc.meta.documentId,
            baseDocNumber: baseDoc.dokument.numer,
            baseDocType,
            baseDocRoleLabel: roleLabel,
            matchedItemsCount,
            sampleProductName: firstMatch.invL.productName,
            invoiceQty: firstMatch.invL.quantity,
            baseQty: firstMatch.baseL.quantity,
            unit: firstMatch.invL.unit,
            invoiceUnitNet: firstMatch.invL.unitNetPrice,
            baseUnitNet: firstMatch.baseL.unitNetPrice,
            invoiceNetTotal: invNet,
            baseNetTotal: baseNet,
            priceDiffNet,
            isDiscountOnInvoice: priceDiffNet !== null && priceDiffNet > 0.05,
            confidenceNotePl: firstMatch.reason,
          });
        }
      }
    }
  };

  if (wzDocs.length > 0) {
    scanStreamCandidates(
      'WZ_DELIVERY',
      wzDocs.map((w) => ({ doc: w, baseDocType: 'WZ', roleLabel: 'WZ' }))
    );
  }
  if (commercialDocs.length > 0) {
    scanStreamCandidates(
      'COMMERCIAL_POOL',
      commercialDocs.map((c) => ({
        doc: c,
        baseDocType: c.dokument.typ,
        roleLabel: inferCommercialSubtypeLabel(c, supplierTemplates),
      }))
    );
  }
  if (contractDocs.length > 0) {
    const virtualContracts = contractDocs
      .filter((c) => c.dokument.typ !== 'PROTOKOL_ODBIORU')
      .map((c) => ({
        doc: convertContextContractToVirtualRecord(c),
        baseDocType: c.dokument.typ,
        roleLabel:
          c.dokument.typ === 'UMOWA'
            ? 'Umowa'
            : c.dokument.typ === 'ZLECENIE'
              ? 'Zlecenie'
              : c.dokument.typ === 'ANEKS'
                ? 'Aneks'
                : 'Oferta',
      }));
    scanStreamCandidates('CONTRACT_SERVICE', virtualContracts);
  }

  // Detect streams that have real candidate pairs (or open docs) NOT covered by existingSchema
  const candidateStreamSet = new Set<SettlementStreamKind>();
  for (const p of detectedPairPreviews) {
    candidateStreamSet.add(p.streamKind);
  }
  if (invoices.length > 0) {
    if (wzDocs.length > 0 && detectedPairPreviews.some((p) => p.streamKind === 'WZ_DELIVERY')) {
      candidateStreamSet.add('WZ_DELIVERY');
    }
    if (commercialDocs.length > 0) {
      // Only flag commercial if not covered AND has a match preview OR there are invoices not covered by WZ
      const hasCommercialPreview = detectedPairPreviews.some((p) => p.streamKind === 'COMMERCIAL_POOL');
      if (hasCommercialPreview) {
        candidateStreamSet.add('COMMERCIAL_POOL');
      }
    }
    if (contractDocs.length > 0 && detectedPairPreviews.some((p) => p.streamKind === 'CONTRACT_SERVICE')) {
      candidateStreamSet.add('CONTRACT_SERVICE');
    }
  }

  const activeSet = new Set<SettlementStreamKind>(activeStreamKindsInSchema);
  const unhandledCandidateStreams = Array.from(candidateStreamSet).filter(
    (k) => !activeSet.has(k)
  );

  let triggerReason: SupplierDocumentLandscape['triggerReason'] = 'NONE';
  if (!input.existingSchema) {
    triggerReason = 'FIRST_TIME_SUPPLIER';
  } else if (unhandledCandidateStreams.length > 0) {
    triggerReason = 'NEW_UNHANDLED_DOCUMENT_STREAM';
  }

  const summaryParts: string[] = [];
  if (invoices.length > 0) summaryParts.push(`${invoices.length} FV`);
  if (wzDocs.length > 0) summaryParts.push(`${wzDocs.length} WZ`);
  if (commercialDocs.length > 0) {
    const roles = Array.from(
      new Set(commercialDocs.map((c) => inferCommercialSubtypeLabel(c, supplierTemplates)))
    );
    summaryParts.push(`${commercialDocs.length} dok. (${roles.join(', ')})`);
  }
  if (contractDocs.length > 0) summaryParts.push(`${contractDocs.length} umów/protokołów`);

  const summaryPl =
    detectedPairPreviews.length > 0
      ? `Na budowie „${input.siteName}” znalazłem: ${summaryParts.join(' · ')}. Wykryłem ${detectedPairPreviews.length} wstępnych powiązań pozycji/kwot.`
      : `Na budowie „${input.siteName}” znalazłem: ${summaryParts.join(' · ') || 'brak dokumentów'}.`;

  return {
    counts: {
      invoices: invoices.length,
      wz: wzDocs.length,
      commercial: commercialDocs.length,
      contracts: contractDocs.length,
    },
    templatesOverview,
    contractsOverview,
    detectedPairPreviews,
    activeStreamKindsInSchema,
    unhandledCandidateStreams,
    needsDiscoveryWizard: triggerReason !== 'NONE',
    triggerReason,
    summaryPl,
  };
}

/**
 * Tworzy deterministyczne pytania kreatora i domyślny schemat wielościeżkowy (fallback 0 zł AI).
 */
export function buildFallbackDiscoveryPlan(input: {
  siteName: string;
  supplierNip: string;
  supplierName: string;
  landscape: SupplierDocumentLandscape;
  existingSchema?: SettlementSchema | null;
  wizardAnswers?: Record<string, string>;
}): {
  proposedSchema: SettlementSchema;
  wizardQuestions: Array<{
    id: string;
    title: string;
    explanationPl: string;
    options: Array<{ label: string; value: string; recommended?: boolean }>;
  }>;
  replyPl: string;
} {
  const nowIso = new Date().toISOString();
  const normNip = normalizeNip(input.supplierNip) || input.supplierNip;
  const hasWz = input.landscape.counts.wz > 0;
  const hasCommercial = input.landscape.counts.commercial > 0;
  const hasContracts = input.landscape.counts.contracts > 0;
  const answers = input.wizardAnswers ?? {};

  const primaryLinking = hasWz ? 'BY_SITE_POOL' : 'BY_SITE_POOL';
  const existingStreams = input.existingSchema
    ? getEffectiveSchemaStreams(input.existingSchema)
    : [];
  const nextStreamsMap = new Map<SettlementStreamKind, SettlementStreamRule>(
    existingStreams.map((s) => [s.kind, s])
  );

  const priceModeChoice =
    answers['price_policy'] === 'STRICT_1_TO_1'
      ? 'STRICT_1_TO_1'
      : answers['price_policy'] === 'ALLOW_VARIANCE_PCT'
        ? 'ALLOW_VARIANCE_PCT'
        : 'BASE_CAN_BE_HIGHER';

  if (hasWz && !nextStreamsMap.has('WZ_DELIVERY')) {
    nextStreamsMap.set('WZ_DELIVERY', {
      id: `stream_wz_${normNip || 'sup'}_${Date.now().toString(36)}`,
      kind: 'WZ_DELIVERY',
      label: 'Dostawy WZ ↔ Faktury',
      enabled: true,
      supportingDocTypes: ['WZ'],
      linkingMode: primaryLinking,
      allowPartialConsumption: answers['partial_consumption'] !== 'FULL_ONLY',
      pricePolicyMode: priceModeChoice,
      createdAtIso: nowIso,
      verbalRulePl: 'Paruj faktury z otwartymi dokumentami WZ na tej budowie.',
    });
  }

  if (hasCommercial && !nextStreamsMap.has('COMMERCIAL_POOL')) {
    const firstComm = input.landscape.detectedPairPreviews.find(
      (p) => p.streamKind === 'COMMERCIAL_POOL'
    );
    const labelName = firstComm?.baseDocRoleLabel || 'Rezerwacje / Proformy / Inne';
    nextStreamsMap.set('COMMERCIAL_POOL', {
      id: `stream_comm_${normNip || 'sup'}_${Date.now().toString(36)}`,
      kind: 'COMMERCIAL_POOL',
      label: `${labelName} ↔ Faktury`,
      enabled: true,
      supportingDocTypes: ['INNY', 'PROFORMA', 'PARAGON'],
      linkingMode: 'BY_SITE_POOL',
      allowPartialConsumption: answers['partial_consumption'] !== 'FULL_ONLY',
      pricePolicyMode: priceModeChoice,
      createdAtIso: nowIso,
      verbalRulePl: `Paruj faktury z dokumentami bazowymi (${labelName}) na tej budowie.`,
    });
  }

  if (hasContracts && !nextStreamsMap.has('CONTRACT_SERVICE')) {
    nextStreamsMap.set('CONTRACT_SERVICE', {
      id: `stream_ctx_${normNip || 'sup'}_${Date.now().toString(36)}`,
      kind: 'CONTRACT_SERVICE',
      label: 'Umowy / Zlecenia ↔ Faktury',
      enabled: true,
      supportingDocTypes: [],
      contextDocTypes: ['UMOWA', 'ANEKS', 'ZLECENIE', 'OFERTA_WARUNKI'],
      linkingMode: 'BY_SITE_POOL',
      allowPartialConsumption: true,
      protocolPolicy:
        answers['require_protocol'] === 'REQUIRED'
          ? 'REQUIRED'
          : answers['require_protocol'] === 'NO_PROTOCOL'
            ? 'NONE'
            : 'WARN',
      requireSignedProtocol: answers['require_protocol'] === 'REQUIRED',
      pricePolicyMode: priceModeChoice,
      createdAtIso: nowIso,
      verbalRulePl: 'Weryfikuj faktury względem limitu/pozycji umowy oraz wymaganego protokołu odbioru.',
    });
  }

  if (nextStreamsMap.size === 0) {
    nextStreamsMap.set('WZ_DELIVERY', {
      id: `stream_wz_${normNip || 'sup'}_${Date.now().toString(36)}`,
      kind: 'WZ_DELIVERY',
      label: 'Dostawy WZ ↔ Faktury',
      enabled: true,
      supportingDocTypes: ['WZ'],
      linkingMode: 'BY_SITE_POOL',
      allowPartialConsumption: true,
      pricePolicyMode: 'BASE_CAN_BE_HIGHER',
      createdAtIso: nowIso,
      verbalRulePl: 'Domyślna ścieżka parowania FV ↔ WZ.',
    });
  }

  const wizardQuestions: Array<{
    id: string;
    title: string;
    explanationPl: string;
    options: Array<{ label: string; value: string; recommended?: boolean }>;
  }> = [];

  if (hasCommercial) {
    const commPreview = input.landscape.detectedPairPreviews.find(
      (p) => p.streamKind === 'COMMERCIAL_POOL'
    );
    wizardQuestions.push({
      id: 'commercial_linking',
      title: `Jak rozliczać dokumenty „${commPreview?.baseDocRoleLabel || 'Rezerwacje / Inne'}” z fakturami?`,
      explanationPl: commPreview
        ? `Wykryłem zbieżność między ${commPreview.baseDocRoleLabel} ${commPreview.baseDocNumber} a fakturą ${commPreview.invoiceNumber} (${commPreview.sampleProductName}).`
        : 'Na budowie znajdują się dokumenty wspierające spoza standardowego WZ.',
      options: [
        {
          label: 'Spinaj bezpośrednio z Fakturą (pula budowy)',
          value: 'DIRECT_POOL',
          recommended: !hasWz,
        },
        {
          label: 'Kaskadowo (Rezerwacja → WZ → Faktura)',
          value: 'CASCADE_VIA_WZ',
          recommended: hasWz,
        },
      ],
    });
  }

  if (hasWz) {
    const recLinking = input.existingSchema?.documentLinking ?? 'HYBRID';
    wizardQuestions.push({
      id: 'wz_linking',
      title: 'Jak łączyć dokumenty WZ z fakturą tego dostawcy?',
      explanationPl:
        'Wybierz, czy system ma szukać numerów WZ wpisanych na fakturze, czy łączyć dostawy po budowie.',
      options: [
        {
          label: 'Najpierw po nr WZ z faktury, a gdy ich brak — z puli budowy',
          value: 'HYBRID',
          recommended: recLinking === 'HYBRID',
        },
        {
          label: 'Ściśle po numerach WZ wpisanych na fakturze',
          value: 'BY_EXPLICIT_WZ_NUMBERS',
          recommended: recLinking === 'BY_EXPLICIT_WZ_NUMBERS',
        },
        {
          label: 'Z puli całej budowy (sumuj otwarte WZ)',
          value: 'BY_SITE_POOL',
          recommended: recLinking === 'BY_SITE_POOL',
        },
      ],
    });
  }

  if (hasContracts) {
    wizardQuestions.push({
      id: 'require_protocol',
      title: 'Czy do rozliczenia faktury z Umowy wymagać Protokołu Odbioru?',
      explanationPl:
        'Na budowie znaleziono dokumenty umowne wykonawcy — system może kontrolować brak protokołu przed wypłatą.',
      options: [
        { label: 'Tak — ostrzegaj o braku Protokołu Odbioru', value: 'REQUIRE_PROTOCOL', recommended: true },
        { label: 'Nie — wystarczy zgodność z limitem/stawkami Umowy', value: 'NO_PROTOCOL' },
      ],
    });
  }

  wizardQuestions.push({
    id: 'price_policy',
    title: 'Jak traktować różnice cen między dokumentem bazowym a fakturą?',
    explanationPl: (() => {
      const byInv = new Map<
        string,
        { role: string; baseSum: number; invNet: number; count: number }
      >();
      for (const p of input.landscape.detectedPairPreviews) {
        if (p.baseNetTotal === null || p.invoiceNetTotal === null) continue;
        const cur = byInv.get(p.invoiceId);
        if (cur) {
          cur.baseSum += p.baseNetTotal;
          cur.count += 1;
        } else {
          byInv.set(p.invoiceId, {
            role: p.baseDocRoleLabel,
            baseSum: p.baseNetTotal,
            invNet: p.invoiceNetTotal,
            count: 1,
          });
        }
      }
      for (const grp of byInv.values()) {
        const diff = Math.round((grp.baseSum - grp.invNet) * 100) / 100;
        if (Math.abs(diff) > 0.05) {
          const baseLabel = grp.count > 1 ? `${grp.count}× ${grp.role}` : grp.role;
          return `Na próbce wykryto różnicę: ${baseLabel} ${grp.baseSum.toFixed(2)} zł → FV ${grp.invNet.toFixed(2)} zł (${diff > 0 ? `taniej o ${diff.toFixed(2)} zł — rabat` : `drożej o ${Math.abs(diff).toFixed(2)} zł`}).`;
        }
      }
      return 'Określ czy niższa cena na fakturze (rabat) ma być akceptowana automatycznie.';
    })(),
    options: [
      {
        label: 'Faktura może być tańsza (Rabat = OK, drożej = alert)',
        value: 'WZ_CAN_BE_HIGHER',
        recommended: true,
      },
      { label: 'Ceny muszą być dokładnie 1:1', value: 'STRICT_1_TO_1' },
      { label: 'Tolerancja niewielkiej różnicy (%)', value: 'ALLOW_VARIANCE_PCT' },
    ],
  });

  wizardQuestions.push({
    id: 'partial_consumption',
    title: 'Czy jeden dokument bazowy (np. Rezerwacja / Umowa / WZ) może rozliczać kilka faktur częściowo?',
    explanationPl:
      'Przy rozliczeniu częściowym system zapamięta pozostałą ilość na kolejną fakturę.',
    options: [
      { label: 'Tak — pozwól schodzić częściowo (saldo pozostałe)', value: 'ALLOW_PARTIAL', recommended: true },
      { label: 'Nie — zawsze pełne zamknięcie 1:1', value: 'FULL_ONLY' },
    ],
  });

  const baseSchema =
    input.existingSchema ??
    buildDefaultPresetSchema({
      supplierNip: input.supplierNip,
      supplierName: input.supplierName,
      preset: 'OGRODNIK_SITE_POOL',
    });

  const streamsList = Array.from(nextStreamsMap.values());
  const nextVersion = input.existingSchema ? input.existingSchema.version + 1 : 1;

  const proposedSchema: SettlementSchema = {
    ...baseSchema,
    id:
      input.existingSchema?.id ||
      `schema_${(normNip || 'supplier').replace(/[^a-zA-Z0-9]/g, '')}_${Date.now().toString(36)}`,
    supplierNip: normNip,
    supplierName: input.supplierName,
    schemaName: `${input.supplierName} — ${streamsList.map((s) => s.label.split(' ')[0]).join(' + ')}`,
    verbalGuidelines: streamsList.map((s) => s.verbalRulePl).join(' '),
    version: nextVersion,
    updatedAtIso: nowIso,
    pricePolicy: {
      ...baseSchema.pricePolicy,
      mode:
        priceModeChoice === 'STRICT_1_TO_1'
          ? 'STRICT_1_TO_1'
          : priceModeChoice === 'ALLOW_VARIANCE_PCT'
            ? 'ALLOW_VARIANCE_PCT'
            : 'WZ_CAN_BE_HIGHER',
    },
    streams: streamsList,
  };

  return {
    proposedSchema,
    wizardQuestions,
    replyPl: input.landscape.summaryPl,
  };
}

// ============================================================================
// BATCH SITE SETTLEMENT (np. 20 firm: materiały + usługi -> 1 zbiorczy raport budowy)
// ============================================================================

export type SiteSupplierCategory = 'MATERIALY' | 'USLUGI' | 'MIESZANY';

export interface SiteBatchDecisionItem {
  id: string;
  supplierKey: string;
  supplierName: string;
  supplierNip: string;
  kind: 'PROTOCOL_REMINDER' | 'PROTOCOL_BLOCKING' | 'PRICE_VARIANCE' | 'MISSING_WZ' | 'EXTRA_INVOICE_LINE';
  severity: 'INFO_REMINDER' | 'WARNING' | 'BLOCKING';
  titlePl: string;
  detailPl: string;
  contractDocumentId?: string;
  amountDiffPln?: number;
}

export interface SiteBatchSupplierItem {
  supplierKey: string;
  supplierNip: string;
  supplierName: string;
  category: SiteSupplierCategory;
  streamLabelPl: string;
  schemaUsed: SettlementSchema;
  isAutoBuiltSchema: boolean;
  invoices: IncomingDocumentRecord[];
  supportingDocs: IncomingDocumentRecord[];
  contractDocs: ContextDocumentRecord[];
  runResult: SettlementRunResult;
  reportPreview: SettlementReportRecord;
  decisions: SiteBatchDecisionItem[];
  totalFileCount: number;
  contextDocIds: string[];
  readyWithoutDecision: boolean;
}

export interface SiteSettlementBatchResult {
  siteName: string;
  suppliers: SiteBatchSupplierItem[];
  decisions: SiteBatchDecisionItem[];
  contractProgress: ContractStageProgress[];
  operationalWarnings?: SettlementOperationalWarning[];
  totals: {
    suppliersCount: number;
    materialsSuppliersCount: number;
    servicesSuppliersCount: number;
    readyCount: number;
    needsDecisionCount: number;
    totalInvoiceNet: number;
    totalBaseMatchedNet: number;
    totalDiscountSavedNet: number;
    totalFileCount: number;
    totalInvoiceCount: number;
    totalWzCount: number;
    totalCommercialCount: number;
    totalContractCount: number;
  };
}

/**
 * Błyskawicznie (0 ms JS) przelicza całą budowę dla wszystkich dostawców i podwykonawców naraz
 * (materiały WZ + rezerwacje/proformy + usługi umowne), bez wywoływania AI w pętli.
 */
export function runSiteSettlementBatch(input: {
  siteName: string;
  siteRecords: IncomingDocumentRecord[];
  siteContextDocs: ContextDocumentRecord[];
  schemas: SettlementSchema[];
  templates: ContractorTemplate[];
  monthKey?: string;
  protocolPolicyOverrides?: Record<string, ContractProtocolPolicy>; // keyed by contractDocumentId
}): SiteSettlementBatchResult {
  const {
    siteName,
    siteRecords,
    siteContextDocs,
    schemas,
    templates,
    monthKey,
    protocolPolicyOverrides = {},
  } = input;

  // Group docs by supplier NIP / normalized name
  type Bucket = {
    supplierKey: string;
    supplierNip: string;
    supplierName: string;
    invoices: IncomingDocumentRecord[];
    wzDocs: IncomingDocumentRecord[];
    commercialDocs: IncomingDocumentRecord[];
    contractDocs: ContextDocumentRecord[];
  };
  const buckets = new Map<string, Bucket>();

  for (const rec of siteRecords) {
    const nip = normalizeNip(rec.dostawca?.nip || '');
    const key = nip || (rec.dostawca?.nazwa || 'dostawca').trim().toLowerCase();
    const cur: Bucket = buckets.get(key) ?? {
      supplierKey: key,
      supplierNip: nip || rec.dostawca?.nip || 'BRAK',
      supplierName: rec.dostawca?.nazwa || 'Dostawca',
      invoices: [],
      wzDocs: [],
      commercialDocs: [],
      contractDocs: [],
    };
    const isSettled = rec.stanRozliczenia?.status === 'ROZLICZONA';
    if (!isSettled && isSettlementInvoiceDoc(rec)) cur.invoices.push(rec);
    else if (!isSettled && isSettlementWzDoc(rec)) cur.wzDocs.push(rec);
    else if (!isSettled && isSettlementCommercialDoc(rec)) cur.commercialDocs.push(rec);
    buckets.set(key, cur);
  }

  for (const rawCtx of siteContextDocs) {
    const ctxSite = (rawCtx.budowa?.przypisanaBudowa || '').trim().toLowerCase();
    const activeLower = siteName.trim().toLowerCase();
    if (ctxSite && ctxSite !== activeLower) continue;
    const override = protocolPolicyOverrides[rawCtx.meta.documentId];
    const ctx: ContextDocumentRecord = override
      ? { ...rawCtx, protocolPolicy: override }
      : rawCtx;

    const cNip = normalizeNip(ctx.dostawca?.nip || '');
    let matchedKey: string | null = null;
    for (const [k, b] of buckets.entries()) {
      const bNip = normalizeNip(b.supplierNip);
      if (cNip && bNip && cNip === bNip) {
        matchedKey = k;
        break;
      }
      if (
        b.supplierName.trim().toLowerCase() === (ctx.dostawca?.nazwa || '').trim().toLowerCase()
      ) {
        matchedKey = k;
        break;
      }
    }
    if (matchedKey) {
      buckets.get(matchedKey)!.contractDocs.push(ctx);
    } else if (ctxSite) {
      const key = cNip || (ctx.dostawca?.nazwa || 'kontrahent').trim().toLowerCase();
      buckets.set(key, {
        supplierKey: key,
        supplierNip: cNip || ctx.dostawca?.nip || 'BRAK',
        supplierName: ctx.dostawca?.nazwa || 'Kontrahent',
        invoices: [],
        wzDocs: [],
        commercialDocs: [],
        contractDocs: [ctx],
      });
    }
  }

  const suppliers: SiteBatchSupplierItem[] = [];
  const allDecisions: SiteBatchDecisionItem[] = [];
  const allContractProgress: ContractStageProgress[] = [];
  const allOperationalWarnings: SettlementOperationalWarning[] = [];

  for (const b of buckets.values()) {
    if (
      b.invoices.length === 0 &&
      b.wzDocs.length === 0 &&
      b.commercialDocs.length === 0 &&
      b.contractDocs.length === 0
    ) {
      continue;
    }

    const supNip = normalizeNip(b.supplierNip);
    const supTemplates = templates.filter(
      (t) => supNip && normalizeNip(t.contractorNip) === supNip
    );
    const savedSchema =
      schemas.find(
        (s) =>
          (supNip && normalizeNip(s.supplierNip) === supNip) ||
          s.supplierName.trim().toLowerCase() === b.supplierName.trim().toLowerCase()
      ) ?? null;

    let schemaUsed: SettlementSchema;
    let isAutoBuiltSchema = false;

    if (savedSchema) {
      schemaUsed = savedSchema;
    } else {
      const landscape = probeSupplierDocumentLandscape({
        supplierNip: b.supplierNip,
        supplierName: b.supplierName,
        siteName,
        invoices: b.invoices,
        wzDocs: b.wzDocs,
        commercialDocs: b.commercialDocs,
        contractDocs: b.contractDocs,
        supplierTemplates: supTemplates,
        existingSchema: null,
      });
      schemaUsed = buildFallbackDiscoveryPlan({
        siteName,
        supplierNip: b.supplierNip,
        supplierName: b.supplierName,
        landscape,
        existingSchema: null,
      }).proposedSchema;
      isAutoBuiltSchema = true;
    }

    // Apply per-contract protocol policy overrides dynamically
    const contractOverridePolicies = b.contractDocs
      .map((c) => protocolPolicyOverrides[c.meta.documentId])
      .filter(Boolean) as ContractProtocolPolicy[];
    if (contractOverridePolicies.length > 0 && Array.isArray(schemaUsed.streams)) {
      const overridePol = contractOverridePolicies[0];
      schemaUsed = {
        ...schemaUsed,
        streams: schemaUsed.streams.map((st) =>
          st.kind === 'CONTRACT_SERVICE'
            ? {
                ...st,
                protocolPolicy: overridePol,
                requireSignedProtocol: overridePol === 'REQUIRED',
              }
            : st
        ),
      };
    }

    const runResult = runDeterministicSettlement({
      siteName,
      supplierNip: b.supplierNip,
      supplierName: b.supplierName,
      invoices: b.invoices,
      wzDocs: b.wzDocs,
      commercialDocs: b.commercialDocs,
      contractDocs: b.contractDocs,
      supplierTemplates: supTemplates,
      schema: schemaUsed,
    });

    const supportingDocs = [...b.wzDocs, ...b.commercialDocs];
    const reportPreview = buildSettlementReportRecord({
      run: runResult,
      schema: schemaUsed,
      invoices: b.invoices,
      allSupplierWzDocs: supportingDocs,
      monthKey,
    });

    const hasMaterials = b.wzDocs.length > 0 || b.commercialDocs.length > 0;
    const hasContracts = b.contractDocs.length > 0;
    const category: SiteSupplierCategory =
      hasMaterials && hasContracts
        ? 'MIESZANY'
        : hasContracts
          ? 'USLUGI'
          : 'MATERIALY';

    const streamParts: string[] = [];
    if (b.wzDocs.length > 0) streamParts.push(`WZ (${b.wzDocs.length})`);
    if (b.commercialDocs.length > 0) streamParts.push(`Rez./Inne (${b.commercialDocs.length})`);
    if (b.contractDocs.length > 0) streamParts.push(`Umowa`);
    const streamLabelPl = streamParts.length > 0 ? `FV ↔ ${streamParts.join(' + ')}` : 'Same faktury';

    const decisions: SiteBatchDecisionItem[] = [];
    for (const rem of runResult.protocolReminders ?? []) {
      decisions.push({
        id: `proto_rem_${b.supplierKey}_${rem.contractDocumentId || rem.missingWzNumber}`,
        supplierKey: b.supplierKey,
        supplierName: b.supplierName,
        supplierNip: b.supplierNip,
        kind: 'PROTOCOL_REMINDER',
        severity: 'INFO_REMINDER',
        titlePl: `Protokół odbioru (${b.supplierName})`,
        detailPl: rem.messagePl,
        contractDocumentId: rem.contractDocumentId,
      });
    }
    for (const al of runResult.missingWzAlerts) {
      decisions.push({
        id: `miss_${b.supplierKey}_${al.missingWzNumber}`,
        supplierKey: b.supplierKey,
        supplierName: b.supplierName,
        supplierNip: b.supplierNip,
        kind: al.alertKind === 'MISSING_PROTOCOL' ? 'PROTOCOL_BLOCKING' : 'MISSING_WZ',
        severity: 'BLOCKING',
        titlePl:
          al.alertKind === 'MISSING_PROTOCOL'
            ? `Wymagany protokół odbioru (${b.supplierName})`
            : `Brak dokumentu ${al.missingWzNumber} (${b.supplierName})`,
        detailPl: al.messagePl,
        contractDocumentId: al.contractDocumentId,
      });
    }
    for (const m of runResult.lineMatches) {
      if (m.status === 'PRICE_ALERT_HIGHER_ON_INVOICE' || m.status === 'QTY_MISMATCH') {
        decisions.push({
          id: `price_${b.supplierKey}_${m.id}`,
          supplierKey: b.supplierKey,
          supplierName: b.supplierName,
          supplierNip: b.supplierNip,
          kind: 'PRICE_VARIANCE',
          severity: 'WARNING',
          titlePl: `Różnica ceny/ilości: ${m.invoiceProductName} (${b.supplierName})`,
          detailPl: m.explanationPl,
          amountDiffPln: m.discountNetPln ?? undefined,
        });
      } else if (m.status === 'EXTRA_ON_INVOICE_NO_WZ') {
        decisions.push({
          id: `extra_${b.supplierKey}_${m.id}`,
          supplierKey: b.supplierKey,
          supplierName: b.supplierName,
          supplierNip: b.supplierNip,
          kind: 'EXTRA_INVOICE_LINE',
          severity: 'WARNING',
          titlePl: `Pozycja bez dokumentu bazowego: ${m.invoiceProductName} (${b.supplierName})`,
          detailPl: m.explanationPl,
        });
      }
    }

    const contextDocIds = Array.from(
      new Set(
        (runResult.contractProgress ?? []).map((cp) => cp.contractDocumentId)
      )
    );
    const totalFileCount =
      b.invoices.length + b.wzDocs.length + b.commercialDocs.length + contextDocIds.length;

    suppliers.push({
      supplierKey: b.supplierKey,
      supplierNip: b.supplierNip,
      supplierName: b.supplierName,
      category,
      streamLabelPl,
      schemaUsed,
      isAutoBuiltSchema,
      invoices: b.invoices,
      supportingDocs,
      contractDocs: b.contractDocs,
      runResult,
      reportPreview,
      decisions,
      totalFileCount,
      contextDocIds,
      readyWithoutDecision: decisions.length === 0,
    });
    allDecisions.push(...decisions);
    if (runResult.contractProgress) {
      allContractProgress.push(...runResult.contractProgress);
    }
    if (runResult.operationalWarnings) {
      allOperationalWarnings.push(...runResult.operationalWarnings);
    }
  }

  // Sort: firms needing decisions first, then largest invoice value
  suppliers.sort(
    (a, b) =>
      b.decisions.length - a.decisions.length ||
      b.runResult.summary.totalInvoiceNet - a.runResult.summary.totalInvoiceNet
  );

  const totals = {
    suppliersCount: suppliers.length,
    materialsSuppliersCount: suppliers.filter((s) => s.category === 'MATERIALY' || s.category === 'MIESZANY').length,
    servicesSuppliersCount: suppliers.filter((s) => s.category === 'USLUGI' || s.category === 'MIESZANY').length,
    readyCount: suppliers.filter((s) => s.readyWithoutDecision).length,
    needsDecisionCount: suppliers.filter((s) => !s.readyWithoutDecision).length,
    totalInvoiceNet: round2(suppliers.reduce((a, s) => a + s.runResult.summary.totalInvoiceNet, 0)),
    totalBaseMatchedNet: round2(suppliers.reduce((a, s) => a + s.runResult.summary.totalWzMatchedNet, 0)),
    totalDiscountSavedNet: round2(suppliers.reduce((a, s) => a + s.runResult.summary.totalDiscountSavedNet, 0)),
    totalFileCount: suppliers.reduce((a, s) => a + s.totalFileCount, 0),
    totalInvoiceCount: suppliers.reduce((a, s) => a + s.invoices.length, 0),
    totalWzCount: suppliers.reduce((a, s) => a + s.supportingDocs.filter(isSettlementWzDoc).length, 0),
    totalCommercialCount: suppliers.reduce((a, s) => a + s.supportingDocs.filter(isSettlementCommercialDoc).length, 0),
    totalContractCount: suppliers.reduce((a, s) => a + s.contextDocIds.length, 0),
  };

  return {
    siteName,
    suppliers,
    decisions: allDecisions,
    contractProgress: allContractProgress,
    operationalWarnings: allOperationalWarnings,
    totals,
  };
}

// ============================================================================
// DODATKOWE AUDYTY 0 zł AI: WARUNKI UMOWY, ZASADY BUDOWY, CENY HISTORYCZNE
// ============================================================================

function parseIsoDayMs(raw: string | null | undefined): number | null {
  const key = resolveDocumentDateKey(String(raw || ''));
  if (!key) return null;
  const ms = Date.parse(`${key}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

function readInvoiceExtraText(inv: IncomingDocumentRecord, keys: string[]): string | null {
  const extra = inv.polaDodatkowe ?? {};
  for (const k of keys) {
    const v = extra[k];
    if (v !== undefined && v !== null && String(v).trim()) return String(v).trim();
  }
  for (const [k, v] of Object.entries(extra)) {
    const lk = k.toLowerCase();
    if (keys.some((want) => lk.includes(want.toLowerCase())) && v !== undefined && v !== null && String(v).trim()) {
      return String(v).trim();
    }
  }
  return null;
}

/**
 * Deterministyczny audyt warunków handlowych umowy względem bieżących faktur (0 zł AI):
 * termin płatności, forma płatności, kaucja gwarancyjna, okres obowiązywania, limit kwotowy, zbliżający się termin.
 */
export function auditContractCommercialTerms(params: {
  invoices: IncomingDocumentRecord[];
  contractDocs: ContextDocumentRecord[];
  historicalInvoices?: IncomingDocumentRecord[];
  nowIso?: string;
}): SettlementOperationalWarning[] {
  const { invoices, contractDocs, historicalInvoices = [], nowIso } = params;
  const warnings: SettlementOperationalWarning[] = [];
  const activeContracts = (contractDocs ?? []).filter(
    (c) => c.dokument.typ === 'UMOWA' || c.dokument.typ === 'ZLECENIE'
  );
  if (activeContracts.length === 0) return warnings;

  const nowMs = nowIso ? Date.parse(nowIso) : Date.now();
  const seenKey = new Set<string>();
  const pushWarn = (w: SettlementOperationalWarning) => {
    if (seenKey.has(w.id)) return;
    seenKey.add(w.id);
    warnings.push(w);
  };

  for (const ctx of activeContracts) {
    const terms = ctx.warunkiFinansowe;
    const contractNum = ctx.dokument.numer;
    const startMs = parseIsoDayMs(ctx.dokument.okresOd);
    const endMs = parseIsoDayMs(ctx.dokument.okresDo);

    if (terms.kaucjaGwarancyjna && terms.kaucjaGwarancyjna.trim() && invoices.length > 0) {
      pushWarn({
        id: `kaucja_${ctx.meta.documentId}`,
        kind: 'RETENTION_DEPOSIT_REMINDER',
        severity: 'INFO',
        titlePl: `Kaucja gwarancyjna (umowa ${contractNum})`,
        detailPl: `Umowa przewiduje kaucję gwarancyjną: ${terms.kaucjaGwarancyjna} — sprawdź potrącenie przed przelewem.`,
        contractNumber: contractNum,
      });
    }

    if (endMs !== null && Number.isFinite(nowMs)) {
      const daysLeft = Math.ceil((endMs - nowMs) / 86_400_000);
      if (daysLeft <= 14) {
        const penaltyNote =
          typeof terms.karaDziennaProcent === 'number'
            ? ` (kara umowna: ${terms.karaDziennaProcent}% / dzień)`
            : '';
        pushWarn({
          id: `deadline_${ctx.meta.documentId}`,
          kind: 'CONTRACT_DEADLINE_SOON',
          severity: 'WARNING',
          titlePl:
            daysLeft < 0
              ? `Przekroczony termin umowy ${contractNum}`
              : `Zbliża się koniec umowy ${contractNum} (${daysLeft} dni)`,
          detailPl:
            daysLeft < 0
              ? `Termin zakończenia ${ctx.dokument.okresDo} minął ${Math.abs(daysLeft)} dni temu${penaltyNote}.`
              : `Termin zakończenia przypada na ${ctx.dokument.okresDo}${penaltyNote}.`,
          contractNumber: contractNum,
        });
      }
    }

    if (typeof terms.limitKwotyNetto === 'number' && terms.limitKwotyNetto > 0) {
      const cNip = normalizeNip(ctx.dostawca?.nip || '');
      const seenInvIds = new Set<string>();
      let spent = 0;
      for (const inv of [...historicalInvoices, ...invoices]) {
        if (seenInvIds.has(inv.meta.documentId)) continue;
        if (cNip && normalizeNip(inv.dostawca?.nip || '') !== cNip) continue;
        seenInvIds.add(inv.meta.documentId);
        spent += inv.podsumowanie?.razemNetto ?? 0;
      }
      const pct = Math.round((spent / terms.limitKwotyNetto) * 100);
      if (pct >= 80) {
        pushWarn({
          id: `limit_${ctx.meta.documentId}`,
          kind: 'CONTRACT_LIMIT_WARNING',
          severity: pct > 100 ? 'WARNING' : 'INFO',
          titlePl:
            pct > 100
              ? `Przekroczono limit umowy ${contractNum} (${pct}%)`
              : `Wykorzystano ${pct}% limitu umowy ${contractNum}`,
          detailPl:
            pct > 100
              ? `Łączna wartość faktur (${spent.toFixed(2)} zł netto) przekracza limit umowy (${terms.limitKwotyNetto.toFixed(2)} zł netto) o ${(spent - terms.limitKwotyNetto).toFixed(2)} zł.`
              : `Łącznie zafakturowano ${spent.toFixed(2)} zł z limitu ${terms.limitKwotyNetto.toFixed(2)} zł netto.`,
          contractNumber: contractNum,
        });
      }
    }

    for (const inv of invoices) {
      const invDateMs = parseIsoDayMs(inv.dokument.dataWystawienia);
      if (invDateMs !== null && ((startMs !== null && invDateMs < startMs) || (endMs !== null && invDateMs > endMs))) {
        pushWarn({
          id: `range_${ctx.meta.documentId}_${inv.meta.documentId}`,
          kind: 'CONTRACT_DATE_OUT_OF_RANGE',
          severity: 'WARNING',
          titlePl: `Data faktury ${inv.dokument.numer} poza okresem umowy`,
          detailPl: `Faktura z dnia ${inv.dokument.dataWystawienia} wypada poza okresem umowy ${contractNum} (${ctx.dokument.okresOd || '—'} – ${ctx.dokument.okresDo || '—'}).`,
          invoiceNumber: inv.dokument.numer,
          contractNumber: contractNum,
        });
      }

      if (typeof terms.terminPlatnosciDni === 'number' && terms.terminPlatnosciDni > 0 && invDateMs !== null) {
        const dueRaw = readInvoiceExtraText(inv, ['terminPlatnosci', 'paymentDueDate', 'termin płatności']);
        const dueDaysMatch = dueRaw ? /(\d{1,3})\s*dni/i.exec(dueRaw) : null;
        const dueDateMs = dueRaw ? parseIsoDayMs(dueRaw) : null;
        const invoiceDays = dueDateMs !== null
          ? Math.round((dueDateMs - invDateMs) / 86_400_000)
          : dueDaysMatch
            ? Number(dueDaysMatch[1])
            : null;
        if (invoiceDays !== null && invoiceDays >= 0 && invoiceDays < terms.terminPlatnosciDni - 1) {
          pushWarn({
            id: `payterm_${ctx.meta.documentId}_${inv.meta.documentId}`,
            kind: 'PAYMENT_TERM_MISMATCH',
            severity: 'WARNING',
            titlePl: `Krótszy termin płatności na ${inv.dokument.numer}`,
            detailPl: `Na fakturze wpisano ${invoiceDays} dni, podczas gdy umowa ${contractNum} gwarantuje ${terms.terminPlatnosciDni} dni.`,
            invoiceNumber: inv.dokument.numer,
            contractNumber: contractNum,
          });
        }
      }

      if (terms.formaPlatnosci && terms.formaPlatnosci.trim()) {
        const invMethod = readInvoiceExtraText(inv, ['formaPlatnosci', 'paymentMethod', 'forma płatności', 'sposobPlatnosci']);
        if (
          invMethod &&
          !invMethod.toLowerCase().includes(terms.formaPlatnosci.trim().toLowerCase()) &&
          !terms.formaPlatnosci.trim().toLowerCase().includes(invMethod.toLowerCase())
        ) {
          pushWarn({
            id: `paymethod_${ctx.meta.documentId}_${inv.meta.documentId}`,
            kind: 'PAYMENT_METHOD_MISMATCH',
            severity: 'INFO',
            titlePl: `Inna forma płatności na ${inv.dokument.numer}`,
            detailPl: `Faktura: „${invMethod}”, umowa ${contractNum}: „${terms.formaPlatnosci}”.`,
            invoiceNumber: inv.dokument.numer,
            contractNumber: contractNum,
          });
        }
      }
    }
  }

  return warnings;
}

/**
 * Audyt zakazów/zasad zakupowych budowy (`kontrolaZasadBudowy`) oraz cichych podwyżek cen
 * względem wcześniejszych faktur tego samego dostawcy (> 5% i >= 0,50 zł).
 */
export function auditSiteRulesAndHistoricalPrices(params: {
  invoices: IncomingDocumentRecord[];
  historicalSupplierInvoices?: IncomingDocumentRecord[];
}): SettlementOperationalWarning[] {
  const { invoices, historicalSupplierInvoices = [] } = params;
  const warnings: SettlementOperationalWarning[] = [];

  for (const inv of invoices) {
    const violations = inv.kontrolaZasadBudowy?.naruszenia ?? [];
    if (violations.length > 0) {
      warnings.push({
        id: `siterule_${inv.meta.documentId}`,
        kind: 'SITE_RULE_VIOLATION',
        severity: 'WARNING',
        titlePl: `Zasady zakupowe budowy — ${inv.dokument.numer} (${violations.length} poz.)`,
        detailPl: violations
          .slice(0, 3)
          .map((v) => `${v.productName}: ${v.reason}`)
          .join(' · '),
        invoiceNumber: inv.dokument.numer,
      });
    }
  }

  if (historicalSupplierInvoices.length > 0 && invoices.length > 0) {
    const latestPriceByKey = new Map<string, { price: number; docNum: string; date: string; name: string }>();
    const currentIds = new Set(invoices.map((i) => i.meta.documentId));
    const sortedHist = [...historicalSupplierInvoices]
      .filter((h) => !currentIds.has(h.meta.documentId) && isSettlementInvoiceDoc(h))
      .sort((a, b) =>
        String(a.dokument.dataWystawienia || '').localeCompare(String(b.dokument.dataWystawienia || ''))
      );

    for (const h of sortedHist) {
      const nip = normalizeNip(h.dostawca?.nip || '');
      for (const d of extractLineDescriptors(h, false)) {
        if (d.unitNetPrice === null || d.unitNetPrice <= 0) continue;
        const nameKey = d.productName.trim().toLowerCase().replace(/\s+/g, ' ');
        if (!nameKey) continue;
        latestPriceByKey.set(`${nip}::${nameKey}`, {
          price: d.unitNetPrice,
          docNum: h.dokument.numer,
          date: h.dokument.dataWystawienia,
          name: d.productName,
        });
      }
    }

    for (const inv of invoices) {
      const nip = normalizeNip(inv.dostawca?.nip || '');
      for (const d of extractLineDescriptors(inv, false)) {
        if (d.unitNetPrice === null || d.unitNetPrice <= 0) continue;
        const nameKey = d.productName.trim().toLowerCase().replace(/\s+/g, ' ');
        const prev = latestPriceByKey.get(`${nip}::${nameKey}`);
        if (!prev) continue;
        const diff = round2(d.unitNetPrice - prev.price);
        const pct = (diff / prev.price) * 100;
        if (pct > 5 && diff >= 0.5) {
          warnings.push({
            id: `histprice_${inv.meta.documentId}_${d.lp}`,
            kind: 'HISTORICAL_PRICE_INCREASE',
            severity: 'WARNING',
            titlePl: `Wzrost ceny względem historii: ${d.productName}`,
            detailPl: `${prev.docNum} (${prev.date}): ${prev.price.toFixed(2)} zł → ${inv.dokument.numer}: ${d.unitNetPrice.toFixed(2)} zł (+${pct.toFixed(1)}%).`,
            invoiceNumber: inv.dokument.numer,
          });
        }
      }
    }
  }

  return warnings;
}
