import type {
  ContractorTemplate,
  DocumentType,
  DocumentTypeSignature,
  RouterDiagnostics,
  TemplateLifecycleStatus,
} from './types';

const INVALID_NIP_TOKENS = /^(BRAK|BRAKNIP|NONE|NULL|ND)$/i;
const BOGUS_SELLER_NAME_RE = /^(nieznany sprzedawca|brak|magazyn\b|budowa\b|komentarz\b|odbiorca\b)/i;

const GLOBAL_DOC_TYPE_PATTERNS: Record<Exclude<DocumentType, 'INNY'>, string[]> = {
  WZ: [
    'WYDANIE PRZELEW',
    'WYDANIE ZEWNETRZNE',
    'WYDANIE MAGAZYNOWE',
    'DOWOD WYDANIA',
    'DOKUMENT WZ',
    'DOKUMENT WZT',
    'WYDANIE ZEWNETRZNE WZT',
    'DOKUMENT DOSTAWY',
    'DOWOD DOSTAWY',
    'LIST PRZEWOZOWY CMR',
    'LIST PRZEWOZOWY',
    'KWIT WAGOWY',
    'POTWIERDZENIE WAGI',
  ],
  FAKTURA_VAT: ['FAKTURA VAT', 'FAKTURA SPRZEDAZY', 'FAKTURA'],
  FAKTURA_ZALICZKOWA: ['FAKTURA ZALICZKOWA', 'FAKTURA VAT ZALICZKOWA'],
  KOREKTA: ['FAKTURA KORYGUJACA', 'FAKTURA VAT KORYGUJACA', 'FAKTURA KOREKTA', 'KOREKTA FAKTURY', 'KOREKTA WZ'],
  PROFORMA: ['FAKTURA PRO FORMA', 'FAKTURA PROFORMA', 'PRO FORMA', 'PROFORMA'],
  PARAGON: ['PARAGON FISKALNY', 'PARAGON'],
  RACHUNEK: ['RACHUNEK UPROSZCZONY', 'RACHUNEK'],
};

/**
 * Normalizes a Polish tax ID (NIP) to strictly 10 digits or empty string.
 * Never treats "BRAK" or short placeholders as a valid NIP.
 */
export function normalizeNip10(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed || INVALID_NIP_TOKENS.test(trimmed)) return '';
  const digits = trimmed.replace(/\D/g, '');
  return digits.length === 10 ? digits : '';
}

/**
 * Extracts all valid 10-digit NIP candidates from raw header/footer text
 * and filters out known buyer/own company NIPs so buyer NIP never masquerades as seller NIP.
 * Always prioritizes explicitly labeled NIPs (NIP / VAT ID / PL) and ignores phone/BDO/REGON/KRS numbers.
 */
export function extractSellerNipCandidates(
  rawText: string,
  ownBuyerNips: ReadonlySet<string> = new Set()
): string[] {
  const labeledRegex = /\b(?:NIP|VAT\s*ID|PL)[\s:.-]*(\d[\d\s-]{8,14}\d)/gi;
  const labeledFound = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = labeledRegex.exec(rawText)) !== null) {
    const nip = normalizeNip10(match[1]);
    if (nip && !ownBuyerNips.has(nip)) {
      labeledFound.add(nip);
    }
  }

  if (labeledFound.size > 0) {
    return Array.from(labeledFound);
  }

  const bareRegex = /(\d[\d\s-]{8,14}\d)/g;
  const nonNipPrefixRe = /\b(?:TEL|TELEFON|FAX|KOM|BDO|REGON|KRS|NR\s*KONTA|RACHUNEK)[\s:.\-\/]*$/i;
  const bareFound = new Set<string>();

  while ((match = bareRegex.exec(rawText)) !== null) {
    const prefix = rawText.slice(Math.max(0, match.index - 20), match.index);
    if (nonNipPrefixRe.test(prefix)) continue;
    const nip = normalizeNip10(match[1]);
    if (nip && !ownBuyerNips.has(nip)) {
      bareFound.add(nip);
    }
  }
  return Array.from(bareFound);
}

/**
 * Normalizes a header/title string: uppercase, ASCII (stripped diacritics), alphanumeric + single spaces.
 */
export function normalizeHeaderText(text: string): string {
  return text
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/Ł/g, 'L')
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes common OCR character confusions for short document number prefixes (2-5 chars),
 * e.g. "W2P" -> "WZP", "0" -> "O", "1"/"L" -> "I", "5" -> "S", "8" -> "B".
 */
export function normalizeOcrConfusables(code: string): string {
  return code
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/Ł/g, 'L')
    .replace(/0/g, 'O')
    .replace(/[1|L]/g, 'I')
    .replace(/2/g, 'Z')
    .replace(/5/g, 'S')
    .replace(/8/g, 'B')
    .replace(/[^A-Z]/g, '');
}

/** Standard Levenshtein edit distance between two normalized strings. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const dp: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j - 1], dp[i][j - 1], dp[i - 1][j]);
    }
  }
  return dp[a.length][b.length];
}

/** Character trigram Dice similarity (0..1) used ONLY as rare fallback when NIP is unreadable. */
export function trigramSimilarity(aRaw: string, bRaw: string): number {
  const a = normalizeHeaderText(aRaw);
  const b = normalizeHeaderText(bRaw);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 3 || b.length < 3) {
    const dist = levenshtein(a, b);
    return Math.max(0, 1 - dist / Math.max(a.length, b.length));
  }
  const grams = (s: string) => {
    const set = new Set<string>();
    for (let i = 0; i <= s.length - 3; i++) {
      set.add(s.slice(i, i + 3));
    }
    return set;
  };
  const ga = grams(a);
  const gb = grams(b);
  let overlap = 0;
  for (const g of ga) {
    if (gb.has(g)) overlap++;
  }
  return (2 * overlap) / (ga.size + gb.size);
}

/** Computes a deterministic column layout fingerprint from printed headers. */
export function computeHeaderFingerprint(rawHeaders: string[]): string {
  return rawHeaders
    .map((h) => normalizeHeaderText(h))
    .filter(Boolean)
    .join('|');
}

const HEADER_FILLER_TOKENS = new Set(['W', 'NA', 'Z', 'DO', 'ZA', 'CENACH', 'CENA', 'CENIE', 'OD', 'PO']);
const UNIT_HEADER_SYNONYMS = new Set(['JM', 'J M', 'JEDN', 'JEDNOSTKA', 'JEDNOSTKA MIARY', 'J MIARY']);
const LP_HEADER_SYNONYMS = new Set(['LP', 'L P', 'NR', 'POZ', 'POS']);
const CODE_HEADER_SYNONYMS = new Set(['KOD', 'KOD TOWARU', 'INDEKS', 'SYMBOL', 'NR KAT', 'KATALOG']);
const AUXILIARY_OPTIONAL_HEADERS = new Set([
  'LP',
  'L P',
  'KOD',
  'KOD TOWARU',
  'INDEKS',
  'SYMBOL',
  'JM',
  'J M',
  'JEDN',
  'JEDNOSTKA',
  'PKWIU',
]);

function hasGrossPolarity(norm: string): boolean {
  return /\bBRUTTO\b|\bBRUT\b/.test(norm);
}

function hasNetPolarity(norm: string): boolean {
  return /\bNETTO\b|\bNET\b/.test(norm);
}

function hasDiscountPolarity(norm: string): boolean {
  return /\bRABAT\b|\bUPUST\b|\bZNIZK/.test(norm);
}

function isSameSynonymGroup(a: string, b: string): boolean {
  return (
    (UNIT_HEADER_SYNONYMS.has(a) && UNIT_HEADER_SYNONYMS.has(b)) ||
    (LP_HEADER_SYNONYMS.has(a) && LP_HEADER_SYNONYMS.has(b)) ||
    (CODE_HEADER_SYNONYMS.has(a) && CODE_HEADER_SYNONYMS.has(b))
  );
}

function headerTokensMatch(a: string, b: string): boolean {
  const tokA = a.split(' ').filter((t) => t.length > 0 && !HEADER_FILLER_TOKENS.has(t));
  const tokB = b.split(' ').filter((t) => t.length > 0 && !HEADER_FILLER_TOKENS.has(t));
  if (tokA.length === 0 || tokB.length === 0) return false;
  const [shorter, longer] = tokA.length <= tokB.length ? [tokA, tokB] : [tokB, tokA];
  let matched = 0;
  for (const s of shorter) {
    const hit = longer.some(
      (l) =>
        l === s ||
        (s.length >= 3 && l.startsWith(s)) ||
        (l.length >= 3 && s.startsWith(l)) ||
        (Math.max(s.length, l.length) >= 4 && levenshtein(s, l) <= 1)
    );
    if (hit) matched++;
  }
  return matched === shorter.length;
}

function singleHeaderMatches(incHeader: string, tplHeader: string): boolean {
  if (incHeader === tplHeader) return true;
  if (isSameSynonymGroup(incHeader, tplHeader)) return true;

  // Hard financial polarity guards: NETTO never matches BRUTTO, RABAT never matches non-discount
  if (hasNetPolarity(incHeader) !== hasNetPolarity(tplHeader) && (hasGrossPolarity(incHeader) || hasGrossPolarity(tplHeader))) {
    return false;
  }
  if (hasGrossPolarity(incHeader) !== hasGrossPolarity(tplHeader) && (hasNetPolarity(incHeader) || hasNetPolarity(tplHeader))) {
    return false;
  }
  if (hasDiscountPolarity(incHeader) !== hasDiscountPolarity(tplHeader)) {
    return false;
  }

  const maxLen = Math.max(incHeader.length, tplHeader.length);
  const maxDist =
    maxLen <= 3
      ? normalizeOcrConfusables(incHeader) === normalizeOcrConfusables(tplHeader)
        ? 1
        : 0
      : Math.min(3, Math.floor(maxLen * 0.25));
  if (levenshtein(incHeader, tplHeader) <= maxDist) {
    return true;
  }

  // Tolerate multi-word OCR abbreviations like "Wart. w cenach sprzed. netto" vs "Wartość w cenach sprzed. netto"
  if (incHeader.includes(' ') || tplHeader.includes(' ')) {
    return headerTokensMatch(incHeader, tplHeader);
  }
  return false;
}

/**
 * Checks whether incoming printed headers match a template's printed headers.
 * Detects column additions (e.g., new "Rabat %" column), removals, or renamings (layout drift),
 * while tolerating benign OCR abbreviations and merged adjacent columns (e.g. "Ilość jm.").
 */
export const THERMAL_NO_HEADERS_FINGERPRINT = '__THERMAL_NO_HEADERS__';

export function checkHeaderFingerprint(
  incomingHeaders: string[],
  templateHeaders: string[],
  optionalHeaders: string[] = []
): { matches: boolean; matchTier?: 'STRICT' | 'OCR_TOLERANT'; reason?: string } {
  const inc = incomingHeaders.map(normalizeHeaderText).filter(Boolean);
  if (
    inc.length === 0 &&
    templateHeaders.length === 1 &&
    templateHeaders[0] === THERMAL_NO_HEADERS_FINGERPRINT
  ) {
    return { matches: true, matchTier: 'STRICT' };
  }
  const tpl = templateHeaders.map(normalizeHeaderText).filter(Boolean);

  if (inc.length === 0 || tpl.length === 0) {
    return { matches: false, reason: 'Brak nagłówków tabeli do porównania.' };
  }

  // If the template defines optional columns (e.g. "Brak" marked as optional via columnInterpretations),
  // strip them from both lists when comparing so documents with OR without that column match seamlessly.
  if (optionalHeaders.length > 0) {
    const optSet = new Set(optionalHeaders.map(normalizeHeaderText).filter(Boolean));
    if (optSet.size > 0) {
      const incFiltered = inc.filter((h) => !optSet.has(h));
      const tplFiltered = tpl.filter((h) => !optSet.has(h));
      if (
        (incFiltered.length !== inc.length || tplFiltered.length !== tpl.length) &&
        incFiltered.length > 0 &&
        tplFiltered.length > 0
      ) {
        const filteredResult = checkHeaderFingerprint(incFiltered, tplFiltered);
        if (filteredResult.matches) {
          return filteredResult;
        }
      }
    }
  }

  // Exact column count: check pairwise with OCR-resilient semantic matcher
  if (inc.length === tpl.length) {
    for (let i = 0; i < inc.length; i++) {
      if (!singleHeaderMatches(inc[i], tpl[i])) {
        return {
          matches: false,
          reason: `Rozjazd kolumny #${i + 1}: "${inc[i]}" vs "${tpl[i]}"`,
        };
      }
    }
    return { matches: true, matchTier: 'STRICT' };
  }

  // Incoming has FEWER columns by 1-2: allow ONLY if OCR merged adjacent headers (e.g. "Ilość jm.")
  // or skipped a non-financial auxiliary column (Lp / Kod / jm.) while preserving exact column order.
  if (inc.length < tpl.length && tpl.length - inc.length <= 2) {
    let i = 0;
    let j = 0;
    while (i < inc.length && j < tpl.length) {
      if (singleHeaderMatches(inc[i], tpl[j])) {
        i++;
        j++;
        continue;
      }
      // Check if incoming merged two adjacent template headers (e.g. "ILOSC JM" == "ILOSC" + "JM")
      if (j + 1 < tpl.length && singleHeaderMatches(inc[i], `${tpl[j]} ${tpl[j + 1]}`)) {
        i++;
        j += 2;
        continue;
      }
      // Check if template column is an optional auxiliary header skipped by Mini-Triage
      if (AUXILIARY_OPTIONAL_HEADERS.has(tpl[j])) {
        j++;
        continue;
      }
      return {
        matches: false,
        reason: `Zmiana liczby kolumn (${inc.length} zamiast ${tpl.length})`,
      };
    }
    while (j < tpl.length && AUXILIARY_OPTIONAL_HEADERS.has(tpl[j])) {
      j++;
    }
    if (i === inc.length && j === tpl.length) {
      return { matches: true, matchTier: 'OCR_TOLERANT' };
    }
  }

  // Incoming has MORE columns by 1-2: allow ONLY if template had merged headers split by OCR
  if (inc.length > tpl.length && inc.length - tpl.length <= 2) {
    let i = 0;
    let j = 0;
    while (i < inc.length && j < tpl.length) {
      if (singleHeaderMatches(inc[i], tpl[j])) {
        i++;
        j++;
        continue;
      }
      if (i + 1 < inc.length && singleHeaderMatches(`${inc[i]} ${inc[i + 1]}`, tpl[j])) {
        i += 2;
        j++;
        continue;
      }
      return {
        matches: false,
        reason: `Zmiana liczby kolumn (${inc.length} zamiast ${tpl.length})`,
      };
    }
    if (i === inc.length && j === tpl.length) {
      return { matches: true, matchTier: 'OCR_TOLERANT' };
    }
  }

  return {
    matches: false,
    reason: `Zmiana liczby kolumn (${inc.length} zamiast ${tpl.length})`,
  };
}

export interface DocTypeMatchDecision {
  status: 'MATCHED' | 'AMBIGUOUS' | 'UNMATCHED';
  documentType: DocumentType | null;
  matchedPattern?: string;
  editDistance?: number;
  matchedVia?: 'PREFIX_OCR' | 'SUPPLIER_SIGNATURE' | 'GLOBAL_DICTIONARY';
}

/**
 * Extracts a leading document number prefix before '/' or '-', e.g. "WZP/1671/2026/D" -> "WZP".
 * Ensures we only inspect clean number prefixes, never words embedded in prose (like "WZORZEC").
 */
export function extractDocumentNumberPrefix(rawDocumentNumber: string): string {
  const trimmed = rawDocumentNumber.trim();
  const m = trimmed.match(/^([A-Z0-9]{2,5})\s*[\/\-_]/i);
  return m ? m[1].toUpperCase() : '';
}

/**
 * Calibrated deterministic document-type classifier (zero AI, no if-else-if chains):
 * 1) Short number prefix with OCR confusables map (e.g. W2P/1671 -> WZP -> WZ)
 * 2) Supplier-specific title patterns (priority) or global dictionary with hard cap maxDist <= 2
 * 3) Ambiguity detection: if 2 distinct docTypes are within 1 edit distance, returns AMBIGUOUS.
 */
export function matchDocTypeCalibrated(
  rawHeaderLine: string,
  rawDocumentNumber: string,
  supplierSignatures: DocumentTypeSignature[] = []
): DocTypeMatchDecision {
  // Step 1: Check short number prefix with OCR confusable normalization
  const rawPrefix = extractDocumentNumberPrefix(rawDocumentNumber);
  const ocrPrefix = normalizeOcrConfusables(rawPrefix);

  if (ocrPrefix.length >= 2 && ocrPrefix.length <= 5 && supplierSignatures.length > 0) {
    const prefixHits = supplierSignatures.filter((sig) =>
      sig.numberPrefixes.some((p) => normalizeOcrConfusables(p) === ocrPrefix)
    );
    const distinctTypes = new Set(prefixHits.map((h) => h.documentType));
    if (distinctTypes.size === 1) {
      const winner = prefixHits[0];
      return {
        status: 'MATCHED',
        documentType: winner.documentType,
        matchedPattern: rawPrefix,
        editDistance: 0,
        matchedVia: 'PREFIX_OCR',
      };
    }
    if (distinctTypes.size > 1) {
      return { status: 'AMBIGUOUS', documentType: null };
    }
  }

  const resolveGlobalPrefixDocType = (): DocTypeMatchDecision | null => {
    if (ocrPrefix.length < 2 || ocrPrefix.length > 5) return null;
    let docType: DocumentType | null = null;
    if (['WZ', 'WZT', 'WZP', 'WZM', 'WZW', 'WZD'].includes(ocrPrefix)) {
      docType = 'WZ';
    } else if (['FK', 'FVK', 'KOR'].includes(ocrPrefix)) {
      docType = 'KOREKTA';
    } else if (['FPF', 'PROFO'].includes(ocrPrefix)) {
      docType = 'PROFORMA';
    } else if (['FV', 'FS', 'FA', 'FVS'].includes(ocrPrefix)) {
      docType = 'FAKTURA_VAT';
    }
    if (!docType) return null;
    return {
      status: 'MATCHED',
      documentType: docType,
      matchedPattern: rawPrefix,
      editDistance: 0,
      matchedVia: 'PREFIX_OCR',
    };
  };

  // Step 2: Calibrated Levenshtein on normalized header phrases (cap max 2 edits)
  const normHeader = normalizeHeaderText(rawHeaderLine);
  if (!normHeader) {
    return resolveGlobalPrefixDocType() ?? { status: 'UNMATCHED', documentType: null };
  }

  const candidates: Array<{
    documentType: DocumentType;
    pattern: string;
    patternLen: number;
    distance: number;
    via: 'SUPPLIER_SIGNATURE' | 'GLOBAL_DICTIONARY';
  }> = [];

  const evaluatePatterns = (
    docType: DocumentType,
    patterns: string[],
    via: 'SUPPLIER_SIGNATURE' | 'GLOBAL_DICTIONARY'
  ) => {
    for (const rawPat of patterns) {
      const pat = normalizeHeaderText(rawPat);
      if (pat.length < 4) continue;
      // Hard upper cap of 2 edits eliminates loose false matches on long titles
      const maxDist = Math.min(2, Math.floor(pat.length * 0.18));
      const slice = normHeader.slice(0, pat.length);
      if (slice.length < pat.length - maxDist) continue;

      // Require word boundary after matched slice so e.g. "WZORZEC" never matches a short prefix
      const nextChar = normHeader[pat.length];
      if (nextChar && nextChar !== ' ') {
        // Allow slight length shift of ±1 char only if space follows nearby
        const nearBoundary = normHeader[pat.length - 1] === ' ' || normHeader[pat.length + 1] === ' ';
        if (!nearBoundary) continue;
      }

      const dist = levenshtein(slice.trim(), pat);
      if (dist <= maxDist) {
        candidates.push({
          documentType: docType,
          pattern: rawPat,
          patternLen: pat.length,
          distance: dist,
          via,
        });
      }
    }
  };

  for (const sig of supplierSignatures) {
    evaluatePatterns(sig.documentType, sig.titlePatterns, 'SUPPLIER_SIGNATURE');
  }
  if (candidates.length === 0) {
    for (const [docType, patterns] of Object.entries(GLOBAL_DOC_TYPE_PATTERNS)) {
      evaluatePatterns(docType as DocumentType, patterns, 'GLOBAL_DICTIONARY');
    }
  }

  if (candidates.length === 0) {
    return resolveGlobalPrefixDocType() ?? { status: 'UNMATCHED', documentType: null };
  }

  // Prefer MORE SPECIFIC (longer) pattern that matches cleanly, then smallest edit distance
  candidates.sort((a, b) => {
    // If one pattern is a strictly more specific prefix extension (e.g. "FAKTURA KORYGUJACA" vs "FAKTURA")
    if (b.patternLen >= a.patternLen + 4 && b.distance <= 1) return 1;
    if (a.patternLen >= b.patternLen + 4 && a.distance <= 1) return -1;
    return a.distance - b.distance || b.patternLen - a.patternLen;
  });

  const best = candidates[0];
  // Check for true ambiguity between distinct document types of comparable specificity
  const conflicting = candidates.find(
    (c) =>
      c.documentType !== best.documentType &&
      c.distance <= best.distance + 1 &&
      Math.abs(c.patternLen - best.patternLen) < 4
  );

  if (conflicting) {
    return { status: 'AMBIGUOUS', documentType: null };
  }

  return {
    status: 'MATCHED',
    documentType: best.documentType,
    matchedPattern: best.pattern,
    editDistance: best.distance,
    matchedVia: best.via,
  };
}

/** Builds an O(1) lookup Map keyed by normalized 10-digit NIP. */
export function buildTemplatesByNipIndex(
  templates: ContractorTemplate[]
): Map<string, ContractorTemplate[]> {
  const index = new Map<string, ContractorTemplate[]>();
  for (const tpl of templates) {
    const nip = normalizeNip10(tpl.contractorNip);
    if (!nip) continue;
    const list = index.get(nip) ?? [];
    list.push(tpl);
    index.set(nip, list);
  }
  return index;
}

/** Resolves effective lifecycle status (legacy templates without versioning default to ACTIVE). */
export function getTemplateLifecycleStatus(template: ContractorTemplate): TemplateLifecycleStatus {
  return template.extractionRules.versioning?.lifecycleStatus ?? 'ACTIVE';
}

export function getTemplateSchemaVersion(template: ContractorTemplate): number {
  return template.extractionRules.versioning?.schemaVersion ?? 1;
}

/** Derives a DocumentTypeSignature from a template (uses persisted signature or builds one from classification). */
export function getTemplateDocumentSignature(template: ContractorTemplate): DocumentTypeSignature {
  const existing = template.extractionRules.versioning?.documentSignature;
  if (existing) return existing;

  const printedCols = template.columns.filter((c) => c.columnSource !== 'VIRTUAL');
  const colFields = new Set(printedCols.map((c) => c.canonicalField));
  const phrases = template.extractionRules.classificationProfile?.evidencePhrases ?? [];
  const titlePatterns: string[] = [];
  const numberPrefixes: string[] = [];

  for (const p of phrases) {
    const prefix = extractDocumentNumberPrefix(
      p.replace(/^.*?(?:\bnr|\bnumeru|\bprefiks(?:\s+numeru)?)[:\s]*/i, '')
    );
    if (prefix) numberPrefixes.push(prefix);
    const cleanedTitle = p.replace(/\bnr[:\s].*$/i, '').trim();
    if (cleanedTitle.length >= 4) titlePatterns.push(cleanedTitle);
  }
  if (template.documentType === 'WZ' && titlePatterns.length === 0) {
    titlePatterns.push('WYDANIE PRZELEW', 'WYDANIE ZEWNETRZNE');
  }

  return {
    documentType: template.documentType,
    titlePatterns: Array.from(new Set(titlePatterns)),
    numberPrefixes: Array.from(new Set(numberPrefixes)),
    booleanFeatures: {
      hasVatRateColumn: colFields.has('vatRate'),
      hasGrossColumns: colFields.has('unitGrossPrice') || colFields.has('grossValue'),
      hasVatSummaryTable: template.vatAggregationMode === 'PER_BUCKET',
    },
  };
}

export interface IncomingRoutingInput {
  sellerNip?: string;
  buyerNip?: string;
  sellerName?: string;
  rawHeaderLine?: string;
  documentNumber?: string;
  detectedDocType?: DocumentType;
  rawHeaders?: string[];
  knownTemplates: ContractorTemplate[];
}

export interface IncomingRoutingDecision {
  matchedTemplate: ContractorTemplate | null;
  driftedFromTemplate: ContractorTemplate | null;
  allowFastPath: boolean;
  resolvedDocType: DocumentType;
  diagnostics: RouterDiagnostics;
}

/**
 * Module 0 master deterministic router (zero AI):
 * 1) O(1) NIP lookup (filtering out buyer's own NIP, rejecting "BRAK")
 * 2) Calibrated docType matching (OCR prefix + capped Levenshtein <= 2 + AMBIGUOUS guard)
 * 3) Header fingerprint verification (detects column layout drift before Flash runs)
 * 4) Lifecycle check: only ACTIVE templates with matching headerFingerprint unlock FAST_PATH.
 */
export function routeIncomingDocument(input: IncomingRoutingInput): IncomingRoutingDecision {
  const buyerNip = normalizeNip10(input.buyerNip);
  const ownBuyerNips = new Set<string>(buyerNip ? [buyerNip] : []);

  const directSellerNip = normalizeNip10(input.sellerNip);
  const sellerNipCandidates =
    directSellerNip && !ownBuyerNips.has(directSellerNip)
      ? [directSellerNip]
      : extractSellerNipCandidates(`${input.sellerNip ?? ''} ${input.rawHeaderLine ?? ''}`, ownBuyerNips);

  const templatesByNip = buildTemplatesByNipIndex(input.knownTemplates);

  let supplierTemplates: ContractorTemplate[] = [];
  let matchedNip: string | null = null;
  let supplierSource: RouterDiagnostics['supplierSource'] = 'UNMATCHED';

  for (const cand of sellerNipCandidates) {
    const list = templatesByNip.get(cand);
    if (list && list.length > 0) {
      supplierTemplates = list;
      matchedNip = cand;
      supplierSource = 'NIP_EXACT';
      break;
    }
  }

  // Rare fallback by company name similarity ONLY when NIP is unreadable and name is not bogus
  const cleanSellerName = (input.sellerName ?? '').trim();
  if (
    supplierTemplates.length === 0 &&
    sellerNipCandidates.length === 0 &&
    cleanSellerName.length >= 4 &&
    !BOGUS_SELLER_NAME_RE.test(cleanSellerName)
  ) {
    const activeCandidates = input.knownTemplates.filter(
      (t) => normalizeNip10(t.contractorNip) !== '' && !BOGUS_SELLER_NAME_RE.test(t.contractorName)
    );
    let bestScore = 0;
    let bestNip: string | null = null;
    for (const tpl of activeCandidates) {
      const score = trigramSimilarity(cleanSellerName, tpl.contractorName);
      if (score > bestScore) {
        bestScore = score;
        bestNip = normalizeNip10(tpl.contractorNip);
      }
    }
    if (bestScore >= 0.85 && bestNip) {
      supplierTemplates = templatesByNip.get(bestNip) ?? [];
      matchedNip = bestNip;
      supplierSource = 'NAME_FALLBACK';
    }
  }

  // Calibrated document type classification
  const supplierSignatures = supplierTemplates
    .filter((t) => getTemplateLifecycleStatus(t) !== 'DEPRECATED')
    .map(getTemplateDocumentSignature);

  const docTypeDecision = matchDocTypeCalibrated(
    input.rawHeaderLine ?? '',
    input.documentNumber ?? '',
    supplierSignatures
  );

  const resolvedDocType: DocumentType =
    docTypeDecision.status === 'MATCHED' && docTypeDecision.documentType
      ? docTypeDecision.documentType
      : input.detectedDocType ?? 'INNY';

  if (supplierTemplates.length === 0) {
    return {
      matchedTemplate: null,
      driftedFromTemplate: null,
      allowFastPath: false,
      resolvedDocType,
      diagnostics: {
        nipMatched: false,
        matchedNip: null,
        supplierSource: 'UNMATCHED',
        docTypeStatus: docTypeDecision.status,
        docTypeMatchedVia: docTypeDecision.matchedVia,
        matchedPattern: docTypeDecision.matchedPattern,
        titleEditDistance: docTypeDecision.editDistance,
        headerFingerprintMatched: false,
      },
    };
  }

  // If title matching was AMBIGUOUS, do not guess — escalate safely to Module 1
  if (docTypeDecision.status === 'AMBIGUOUS') {
    return {
      matchedTemplate: null,
      driftedFromTemplate: null,
      allowFastPath: false,
      resolvedDocType,
      diagnostics: {
        nipMatched: true,
        matchedNip,
        supplierSource,
        docTypeStatus: 'AMBIGUOUS',
        headerFingerprintMatched: false,
        driftReason: 'Niejednoznaczny typ dokumentu — bezpieczna eskalacja do Modułu 1.',
      },
    };
  }

  // Find candidate templates for this (supplier, docType) WITHOUT 'INNY' wildcard in FAST_PATH
  const compatible =
    resolvedDocType === 'INNY'
      ? []
      : supplierTemplates.filter((t) => t.documentType === resolvedDocType);
  const statusRank = (s: TemplateLifecycleStatus) => (s === 'ACTIVE' ? 3 : s === 'DRAFT' ? 2 : 1);
  compatible.sort((a, b) => {
    const statusDiff = statusRank(getTemplateLifecycleStatus(b)) - statusRank(getTemplateLifecycleStatus(a));
    if (statusDiff !== 0) return statusDiff;
    return getTemplateSchemaVersion(b) - getTemplateSchemaVersion(a);
  });

  if (compatible.length === 0) {
    return {
      matchedTemplate: null,
      driftedFromTemplate: null,
      allowFastPath: false,
      resolvedDocType,
      diagnostics: {
        nipMatched: true,
        matchedNip,
        supplierSource,
        docTypeStatus: docTypeDecision.status,
        docTypeMatchedVia: docTypeDecision.matchedVia,
        matchedPattern: docTypeDecision.matchedPattern,
        titleEditDistance: docTypeDecision.editDistance,
        headerFingerprintMatched: false,
      },
    };
  }

  const incomingHeaders = input.rawHeaders ?? [];
  const matchingCandidates = compatible
    .map((tpl) => {
      const tplPrintedHeaders = tpl.columns
        .filter((c) => c.columnSource !== 'VIRTUAL')
        .map((c) => c.sourceHeader);
      const tplOptionalHeaders = (tpl.extractionRules?.columnInterpretations ?? [])
        .filter((r) => r.optional !== false)
        .map((r) => r.sourceHeader || r.columnKey);
      const fp = checkHeaderFingerprint(incomingHeaders, tplPrintedHeaders, tplOptionalHeaders);
      return { tpl, lifecycle: getTemplateLifecycleStatus(tpl), fp };
    })
    .filter((entry) => entry.fp.matches);

  // Active pool: strict 2-tier matching + ambiguity tie guard
  const activeMatches = matchingCandidates.filter((m) => m.lifecycle === 'ACTIVE');
  if (activeMatches.length > 0) {
    const strictActive = activeMatches.filter((m) => m.fp.matchTier === 'STRICT');
    const winningActive = strictActive.length > 0 ? strictActive : activeMatches;
    if (winningActive.length === 1) {
      const winner = winningActive[0].tpl;
      return {
        matchedTemplate: winner,
        driftedFromTemplate: null,
        allowFastPath: true,
        resolvedDocType: winner.documentType,
        diagnostics: {
          nipMatched: true,
          matchedNip,
          supplierSource,
          docTypeStatus: docTypeDecision.status,
          docTypeMatchedVia: docTypeDecision.matchedVia,
          matchedPattern: docTypeDecision.matchedPattern,
          titleEditDistance: docTypeDecision.editDistance,
          headerFingerprintMatched: true,
        },
      };
    }

    // Multiple ACTIVE templates matched equally — never pick arbitrarily!
    return {
      matchedTemplate: null,
      driftedFromTemplate: null,
      allowFastPath: false,
      resolvedDocType,
      diagnostics: {
        nipMatched: true,
        matchedNip,
        supplierSource,
        docTypeStatus: docTypeDecision.status,
        docTypeMatchedVia: docTypeDecision.matchedVia,
        matchedPattern: docTypeDecision.matchedPattern,
        titleEditDistance: docTypeDecision.editDistance,
        headerFingerprintMatched: false,
        ambiguousTemplateIds: winningActive.map((m) => m.tpl.id),
        driftReason: `Pasują równorzędnie ${winningActive.length} aktywne wzorce: ${winningActive
          .map((m) => `${m.tpl.templateName} (v${getTemplateSchemaVersion(m.tpl)})`)
          .join(', ')} — wymagane rozstrzygnięcie.`,
      },
    };
  }

  // Non-active pool (only when no ACTIVE template matched): prefer STRICT, then sort order (DRAFT > DEPRECATED, highest version)
  const nonActiveMatches = matchingCandidates.filter((m) => m.lifecycle !== 'ACTIVE');
  if (nonActiveMatches.length > 0) {
    const strictNonActive = nonActiveMatches.filter((m) => m.fp.matchTier === 'STRICT');
    const bestNonActive = (strictNonActive.length > 0 ? strictNonActive : nonActiveMatches)[0].tpl;
    return {
      matchedTemplate: bestNonActive,
      driftedFromTemplate: null,
      allowFastPath: false,
      resolvedDocType: bestNonActive.documentType,
      diagnostics: {
        nipMatched: true,
        matchedNip,
        supplierSource,
        docTypeStatus: docTypeDecision.status,
        docTypeMatchedVia: docTypeDecision.matchedVia,
        matchedPattern: docTypeDecision.matchedPattern,
        titleEditDistance: docTypeDecision.editDistance,
        headerFingerprintMatched: true,
      },
    };
  }

  // Supplier + docType matched, but column layout drifted from ALL existing versions!
  const primaryActive = compatible[0];
  const primaryHeaders = primaryActive.columns
    .filter((c) => c.columnSource !== 'VIRTUAL')
    .map((c) => c.sourceHeader);
  const driftCheck = checkHeaderFingerprint(incomingHeaders, primaryHeaders);

  return {
    matchedTemplate: null,
    driftedFromTemplate: primaryActive,
    allowFastPath: false,
    resolvedDocType,
    diagnostics: {
      nipMatched: true,
      matchedNip,
      supplierSource,
      docTypeStatus: docTypeDecision.status,
      docTypeMatchedVia: docTypeDecision.matchedVia,
      matchedPattern: docTypeDecision.matchedPattern,
      titleEditDistance: docTypeDecision.editDistance,
      headerFingerprintMatched: false,
      driftReason: driftCheck.reason ?? 'Wykryto zmianę układu kolumn dostawcy (layout drift).',
    },
  };
}
