import { PDFDocument } from 'pdf-lib';
import {
  checkHeaderFingerprint,
  extractDocumentNumberPrefix,
  extractSellerNipCandidates,
  normalizeHeaderText,
} from './incomingRouter';
import { normalizeNip } from './mathEngine';

export interface LayoutCellLike {
  blocks?: LayoutBlockLike[] | null;
  rowSpan?: number | null;
  colSpan?: number | null;
}

export interface LayoutRowLike {
  cells?: LayoutCellLike[] | null;
}

export interface LayoutBlockLike {
  blockId?: string | null;
  pageSpan?: { pageStart?: number | null; pageEnd?: number | null } | null;
  textBlock?: {
    text?: string | null;
    type?: string | null;
    blocks?: LayoutBlockLike[] | null;
  } | null;
  tableBlock?: {
    headerRows?: LayoutRowLike[] | null;
    bodyRows?: LayoutRowLike[] | null;
  } | null;
  listBlock?: {
    listEntries?: Array<{ blocks?: LayoutBlockLike[] | null }> | null;
  } | null;
}

export interface ExtractedLayoutTable {
  headers: string[];
  rows: string[][];
  colCount: number;
  pageStart?: number;
  pageEnd?: number;
  kind: 'ITEMS' | 'VAT_SUMMARY' | 'AUXILIARY';
  markdown: string;
}

export interface ParsedLayoutDocument {
  rawTitleHeader: string;
  documentNumberCandidate: string;
  sellerSectionText: string;
  buyerSectionText: string;
  sellerNip: string;
  buyerNip: string;
  itemsTables: ExtractedLayoutTable[];
  primaryItemsTable: ExtractedLayoutTable | null;
  vatSummaryTables: ExtractedLayoutTable[];
  auxiliaryTables: ExtractedLayoutTable[];
  primaryRawHeaders: string[];
  preTableNotes: string[];
  postTableNotes: string[];
  tableCount: number;
  pageCount: number;
  markdown: string;
  structuredPromptContext: string;
}

const DEFAULT_OWN_BUYER_NIPS = ['8720004013'];
const GENERIC_FILENAME_RE = /^(ocr_|scan_|img_|skan_|zdjecie_|zrzut_|dokument|image|photo)/i;
const DOC_TITLE_KEYWORD_RE =
  /\b(wydanie\s+zewn|wydanie\s*-?\s*przelew|faktura|korekta|pro\s*forma|proforma|paragon|rachunek|list\s+przewozowy|cmr|kwit\s+wagowy|umowa|aneks|protok[oó][lł]|zlecenie|rezerwacj[aę]|potwierdzenie\s+zam[oó]wienia)\b/i;

function isJpegMagic(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function isPngMagic(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  );
}

/**
 * Checks whether an uploaded image can be safely wrapped into a 1-page PDF using `pdf-lib`
 * for Google Document AI Layout Parser.
 * Returns null for unsupported formats (webp, tiff, bmp, gif) or mismatched magic bytes.
 */
export function canWrapImageInPdfForLayoutParser(
  fileName: string,
  mimeType?: string,
  rawBytes?: Uint8Array
): 'jpeg' | 'png' | null {
  const m = (mimeType || '').toLowerCase().trim();
  const f = (fileName || '').toLowerCase().trim();

  if (m === 'image/webp' || m === 'image/tiff' || m === 'image/bmp' || m === 'image/gif') {
    return null;
  }
  if (/\.(webp|tiff?|bmp|gif)$/i.test(f)) {
    return null;
  }

  if (rawBytes && rawBytes.length > 0) {
    if (isJpegMagic(rawBytes)) return 'jpeg';
    if (isPngMagic(rawBytes)) return 'png';
    return null;
  }

  if (m === 'image/jpeg' || m === 'image/jpg' || /\.jpe?g$/i.test(f)) {
    return 'jpeg';
  }
  if (m === 'image/png' || /\.png$/i.test(f)) {
    return 'png';
  }
  return null;
}

/**
 * Wraps raw JPEG or PNG bytes into a lossless single-page PDF matching exact pixel dimensions.
 */
export async function wrapImageInSinglePagePdf(
  base64Data: string,
  kind: 'jpeg' | 'png'
): Promise<string> {
  const clean = base64Data.includes('base64,') ? base64Data.split('base64,')[1] : base64Data;
  const bytes = Uint8Array.from(Buffer.from(clean, 'base64'));
  const pdfDoc = await PDFDocument.create();
  const embedded = kind === 'jpeg' ? await pdfDoc.embedJpg(bytes) : await pdfDoc.embedPng(bytes);
  const page = pdfDoc.addPage([embedded.width, embedded.height]);
  page.drawImage(embedded, {
    x: 0,
    y: 0,
    width: embedded.width,
    height: embedded.height,
  });
  const saved = await pdfDoc.save();
  return Buffer.from(saved).toString('base64');
}

function cleanSingleLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function flattenBlocksText(blocks: LayoutBlockLike[] | null | undefined): string {
  if (!Array.isArray(blocks) || blocks.length === 0) return '';
  const parts: string[] = [];
  for (const b of blocks) {
    if (b.textBlock) {
      const t = (b.textBlock.text ?? '').trim();
      if (t) parts.push(t);
      if (b.textBlock.blocks?.length) {
        const sub = flattenBlocksText(b.textBlock.blocks);
        if (sub) parts.push(sub);
      }
    } else if (b.listBlock?.listEntries?.length) {
      for (const e of b.listBlock.listEntries) {
        const sub = flattenBlocksText(e.blocks);
        if (sub) parts.push(sub);
      }
    } else if (b.tableBlock) {
      const allRows = [...(b.tableBlock.headerRows ?? []), ...(b.tableBlock.bodyRows ?? [])];
      for (const r of allRows) {
        const cellTexts = (r.cells ?? [])
          .map((c) => flattenBlocksText(c.blocks))
          .filter(Boolean);
        if (cellTexts.length) parts.push(cellTexts.join(' '));
      }
    }
  }
  return cleanSingleLine(parts.join(' '));
}

function expandRowCells(row: LayoutRowLike): string[] {
  const out: string[] = [];
  for (const cell of row.cells ?? []) {
    const text = flattenBlocksText(cell?.blocks);
    out.push(text);
    const span = Math.max(1, Number(cell?.colSpan ?? 1) || 1);
    for (let s = 1; s < span; s++) {
      out.push('');
    }
  }
  return out;
}

function formatMarkdownTable(headers: string[], rows: string[][], colCount: number): string {
  if (colCount === 0) return '';
  const pad = (r: string[]) =>
    `| ${Array.from({ length: colCount }, (_, i) => (r[i] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`;
  const sep = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
  const lines: string[] = [];
  if (headers.some((h) => h.length > 0)) {
    lines.push(pad(headers), sep);
    for (const r of rows) lines.push(pad(r));
  } else if (rows.length > 0) {
    lines.push(pad(rows[0]), sep);
    for (const r of rows.slice(1)) lines.push(pad(r));
  }
  return lines.join('\n');
}

const HEADER_ROW_TOKEN_RE =
  /\b(NAZWA|TOWAR|TOWARU|USLUG|USLUGI|ASORTYMENT|ILOSC|CENA|NETTO|BRUTTO|VAT|STAWKA|PKWIU|LP|FORMA\s+PLATNOSCI|TERMIN\s+PLATNOSCI|KWOTA\s+DO\s+ZAPLATY|NUMER\s+DOKUMENTU|DATA)\b/;

function looksLikeTableHeaderRow(row: string[]): boolean {
  const nonEmpty = row.map((c) => normalizeHeaderText(c)).filter(Boolean);
  if (nonEmpty.length === 0) return false;
  let hits = 0;
  for (const cell of nonEmpty) {
    if (HEADER_ROW_TOKEN_RE.test(cell)) hits++;
  }
  return (
    hits >= 2 ||
    (nonEmpty.length === 1 && hits === 1 && /^(LP|NAZWA|DATA|VAT)\b/.test(nonEmpty[0]))
  );
}

function classifyTableKind(
  headers: string[],
  bodyRows: string[][]
): 'ITEMS' | 'VAT_SUMMARY' | 'AUXILIARY' {
  const normHeaders = headers.map((h) => normalizeHeaderText(h)).filter(Boolean);
  const joinedHeaders = normHeaders.join(' ');
  const firstBodyCell = normalizeHeaderText(bodyRows[0]?.[0] ?? '');

  if (/^(W TYM|SUMA|RAZEM|OGOLEM)\b/.test(firstBodyCell)) {
    return 'VAT_SUMMARY';
  }

  const hasItemColumns =
    /\b(NAZWA|TOWAR|TOWARU|USLUG|USLUGI|ASORTYMENT|ILOSC|J M|JM|JEDN|PKWIU|LP|CENA)\b/.test(
      joinedHeaders
    );
  const hasVatSummaryColumns =
    /\b(VAT|STAWKA)\b/.test(joinedHeaders) && /\b(NETTO|BRUTTO|KWOTA)\b/.test(joinedHeaders);

  if (!hasItemColumns && hasVatSummaryColumns) {
    return 'VAT_SUMMARY';
  }

  if (!hasItemColumns) {
    const joinedAll = [
      joinedHeaders,
      ...bodyRows.map((r) => r.map((c) => normalizeHeaderText(c)).filter(Boolean).join(' ')),
    ]
      .filter(Boolean)
      .join(' ');

    const isPaymentTable =
      /\b(FORMA PLATNOSCI|TERMIN PLATNOSCI|KWOTA DO ZAPLATY)\b/.test(joinedAll);
    const colCount = Math.max(headers.length, bodyRows[0]?.length ?? 0);
    const isWzRefList =
      colCount === 2 &&
      /\bDATA\b/.test(joinedHeaders) &&
      /\bNUMER DOKUMENTU\b/.test(joinedHeaders);
    const isSignatureTable =
      /\b(PODPIS|DATA ODBIORU|DATA WYDANIA|OSOBY UPRAWNIONEJ|WYSTAWIL|TOWAR WYDAL|TOWAR ODEBRAL)\b/.test(
        joinedAll
      );
    const isPartyMetadataTable =
      colCount <= 2 &&
      /\b(ODBIORCA|NABYWCA|SPRZEDAWCA|WYSTAWCA)\b/.test(joinedAll) &&
      /\b(ADRES|NIP|REGON|KOMENTARZ|UWAGI)\b/.test(joinedAll);

    if (isPaymentTable || isWzRefList || isSignatureTable || isPartyMetadataTable) {
      return 'AUXILIARY';
    }
  }

  return 'ITEMS';
}

function extractDocumentNumberFromText(text: string): string {
  const m = text.match(
    /(?:Numer\s+dokumentu|Nr\s+dokumentu|\bNr\.?)\s*:?\s*([A-Z0-9][A-Z0-9\/\-_.]{2,40})/i
  );
  if (!m) return '';
  return m[1].replace(/[.,;:]+$/, '').trim();
}

function extractFilenameDocumentNumber(fallbackFileName?: string): string {
  if (!fallbackFileName) return '';
  const base = fallbackFileName.trim().replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
  if (!base || GENERIC_FILENAME_RE.test(base)) return '';
  if (extractDocumentNumberPrefix(base)) {
    return base;
  }
  return '';
}

function scoreItemsTableCandidate(table: ExtractedLayoutTable): number {
  const joinedHeaders = table.headers.map((h) => normalizeHeaderText(h)).filter(Boolean).join(' ');
  let score = 0;
  if (/\b(NAZWA|TOWAR|TOWARU|USLUG|USLUGI|ASORTYMENT)\b/.test(joinedHeaders)) score += 30;
  if (/\b(ILOSC|QTY)\b/.test(joinedHeaders)) score += 20;
  if (/\b(CENA|NETTO|BRUTTO|WARTOSC|VAT)\b/.test(joinedHeaders)) score += 20;
  if (/\b(LP|PKWIU|KOD|JM|J M|JEDN)\b/.test(joinedHeaders)) score += 10;
  if (table.colCount >= 4) score += 15;
  else if (table.colCount >= 3) score += 5;
  score += Math.min(table.rows.length, 20);
  return score;
}

function mergeItemTables(itemsTables: ExtractedLayoutTable[]): ExtractedLayoutTable | null {
  if (itemsTables.length === 0) return null;
  if (itemsTables.length === 1) return itemsTables[0];

  // Pick the strongest items-table candidate instead of blindly trusting itemsTables[0]
  let bestIdx = 0;
  let bestScore = scoreItemsTableCandidate(itemsTables[0]);
  for (let i = 1; i < itemsTables.length; i++) {
    const s = scoreItemsTableCandidate(itemsTables[i]);
    if (s > bestScore) {
      bestScore = s;
      bestIdx = i;
    }
  }

  const first = itemsTables[bestIdx];
  const mergedRows: string[][] = [...first.rows];
  let colCount = first.colCount;
  let pageEnd = first.pageEnd;

  for (let i = 0; i < itemsTables.length; i++) {
    if (i === bestIdx) continue;
    const candidate = itemsTables[i];
    const fp = checkHeaderFingerprint(candidate.headers, first.headers);
    if (!fp.matches) continue;
    colCount = Math.max(colCount, candidate.colCount);
    if (candidate.pageEnd && (!pageEnd || candidate.pageEnd > pageEnd)) {
      pageEnd = candidate.pageEnd;
    }
    const headerKey = first.headers.map(normalizeHeaderText).join('|');
    for (const row of candidate.rows) {
      const rowKey = row.map(normalizeHeaderText).join('|');
      if (rowKey && rowKey === headerKey) continue;
      mergedRows.push(row);
    }
  }

  return {
    headers: first.headers,
    rows: mergedRows,
    colCount,
    pageStart: first.pageStart,
    pageEnd,
    kind: 'ITEMS',
    markdown: formatMarkdownTable(first.headers, mergedRows, colCount),
  };
}

function extractFirstNip(text: string, exclude: ReadonlySet<string>): string {
  const candidates = extractSellerNipCandidates(text, exclude);
  return candidates[0] ?? '';
}

/**
 * Recursively parses Google Cloud Document AI `documentLayout.blocks` tree (pre-order)
 * into clean sections, indexed tables (preserving empty cells), NIPs, and prompt context.
 */
export function parseDocumentLayoutBlocks(
  blocks: LayoutBlockLike[] | null | undefined,
  options?: { fallbackFileName?: string; ownBuyerNips?: string[] }
): ParsedLayoutDocument {
  const ownBuyerSet = new Set(
    (options?.ownBuyerNips && options.ownBuyerNips.length > 0
      ? options.ownBuyerNips
      : DEFAULT_OWN_BUYER_NIPS
    )
      .map((n) => normalizeNip(n))
      .filter((n) => n.length === 10)
  );

  let rawTitleHeader = '';
  let documentNumberCandidate = '';
  const sellerTexts: string[] = [];
  const buyerTexts: string[] = [];
  const generalHeaderTexts: string[] = [];
  const preTableNotes: string[] = [];
  const postTableNotes: string[] = [];
  const itemsTables: ExtractedLayoutTable[] = [];
  const vatSummaryTables: ExtractedLayoutTable[] = [];
  const auxiliaryTables: ExtractedLayoutTable[] = [];
  const fullMarkdownParts: string[] = [];
  let maxPage = 1;
  let seenAnyTable = false;

  type SectionKind = 'GENERAL' | 'SELLER' | 'BUYER';

  const trackPage = (b: LayoutBlockLike) => {
    const pStart = Number(b.pageSpan?.pageStart ?? 0);
    const pEnd = Number(b.pageSpan?.pageEnd ?? 0);
    if (pStart > maxPage) maxPage = pStart;
    if (pEnd > maxPage) maxPage = pEnd;
  };

  const detectSectionSwitch = (text: string, current: SectionKind): SectionKind => {
    const clean = text.trim();
    if (/^(sprzedawca|wystawca|dostawca)\s*:?$/i.test(clean)) return 'SELLER';
    if (/^(nabywca|odbiorca|kupuj[ąa]cy)\s*:?$/i.test(clean)) return 'BUYER';
    if (DOC_TITLE_KEYWORD_RE.test(clean)) return 'GENERAL';
    return current;
  };

  const visit = (nodes: LayoutBlockLike[] | null | undefined, section: SectionKind) => {
    if (!Array.isArray(nodes) || nodes.length === 0) return;

    for (const block of nodes) {
      if (!block) continue;
      trackPage(block);

      if (block.textBlock) {
        const text = cleanSingleLine(block.textBlock.text ?? '');
        const blockType = (block.textBlock.type ?? '').toLowerCase();
        const isHeading = blockType.startsWith('heading');
        let activeSection = section;

        if (text) {
          if (blockType.startsWith('heading-1')) {
            fullMarkdownParts.push(`# ${text}`);
            if (!rawTitleHeader) rawTitleHeader = text;
          } else if (blockType.startsWith('heading-2')) {
            fullMarkdownParts.push(`## ${text}`);
          } else if (isHeading) {
            fullMarkdownParts.push(`### ${text}`);
          } else {
            fullMarkdownParts.push(text);
          }

          if (!rawTitleHeader && isHeading && DOC_TITLE_KEYWORD_RE.test(text)) {
            rawTitleHeader = text;
          }

          if (!documentNumberCandidate) {
            const docNo = extractDocumentNumberFromText(text);
            if (docNo) documentNumberCandidate = docNo;
          }

          const switched = detectSectionSwitch(text, section);
          if (switched !== section) {
            activeSection = switched;
            if (switched === 'SELLER') sellerTexts.push(text);
            else if (switched === 'BUYER') buyerTexts.push(text);
            else generalHeaderTexts.push(text);
          } else if (seenAnyTable) {
            postTableNotes.push(text);
          } else if (activeSection === 'SELLER') {
            sellerTexts.push(text);
          } else if (activeSection === 'BUYER') {
            buyerTexts.push(text);
          } else {
            generalHeaderTexts.push(text);
            preTableNotes.push(text);
          }
        }

        if (block.textBlock.blocks?.length) {
          visit(block.textBlock.blocks, activeSection);
        }
      } else if (block.tableBlock) {
        seenAnyTable = true;
        const headerRowsRaw = (block.tableBlock.headerRows ?? []).map(expandRowCells);
        const bodyRowsRaw = (block.tableBlock.bodyRows ?? []).map(expandRowCells);
        const allRows = [...headerRowsRaw, ...bodyRowsRaw];
        const colCount = allRows.reduce((max, r) => Math.max(max, r.length), 0);

        if (colCount > 0 && allRows.length > 0) {
          const padRow = (r: string[]) =>
            Array.from({ length: colCount }, (_, i) => r[i] ?? '');
          const promotedHeaderFromBody =
            headerRowsRaw.length === 0 &&
            bodyRowsRaw.length >= 2 &&
            looksLikeTableHeaderRow(bodyRowsRaw[0]);
          const hasExplicitHeader = headerRowsRaw.length > 0 || promotedHeaderFromBody;
          const rawHeaderRow =
            headerRowsRaw.length > 0
              ? headerRowsRaw[headerRowsRaw.length - 1]
              : promotedHeaderFromBody
                ? bodyRowsRaw[0]
                : [];
          const effectiveBodyRows = promotedHeaderFromBody ? bodyRowsRaw.slice(1) : bodyRowsRaw;
          const headers = padRow(hasExplicitHeader ? rawHeaderRow : []);
          const rows = effectiveBodyRows.map(padRow);
          const kind = classifyTableKind(
            hasExplicitHeader ? headers : [],
            rows
          );
          const md = formatMarkdownTable(headers, rows, colCount);
          const tableObj: ExtractedLayoutTable = {
            headers,
            rows,
            colCount,
            pageStart: Number(block.pageSpan?.pageStart ?? 1) || 1,
            pageEnd: Number(block.pageSpan?.pageEnd ?? 1) || 1,
            kind,
            markdown: md,
          };
          if (kind === 'VAT_SUMMARY') {
            vatSummaryTables.push(tableObj);
          } else if (kind === 'AUXILIARY') {
            auxiliaryTables.push(tableObj);
          } else {
            itemsTables.push(tableObj);
          }
          if (md) fullMarkdownParts.push(md);
        }
      } else if (block.listBlock?.listEntries?.length) {
        const listLines: string[] = [];
        for (const entry of block.listBlock.listEntries) {
          const line = flattenBlocksText(entry.blocks);
          if (line) {
            listLines.push(`- ${line}`);
            if (seenAnyTable) postTableNotes.push(line);
            else if (section === 'SELLER') sellerTexts.push(line);
            else if (section === 'BUYER') buyerTexts.push(line);
            else preTableNotes.push(line);
          }
        }
        if (listLines.length > 0) fullMarkdownParts.push(listLines.join('\n'));
      }
    }
  };

  visit(blocks, 'GENERAL');

  if (!documentNumberCandidate) {
    documentNumberCandidate = extractFilenameDocumentNumber(options?.fallbackFileName);
  }

  const sellerSectionText = sellerTexts.join('\n').trim();
  const buyerSectionText = buyerTexts.join('\n').trim();
  const allHeaderText = [sellerSectionText, buyerSectionText, ...generalHeaderTexts]
    .filter(Boolean)
    .join('\n');

  let buyerNip = extractFirstNip(buyerSectionText, new Set());
  if (!buyerNip && ownBuyerSet.size > 0) {
    const buyerMatches = allHeaderText.match(/(?:NIP|VAT\s*ID|PL)?[\s:.-]*(\d[\d\s-]{8,14}\d)/gi) ?? [];
    for (const m of buyerMatches) {
      const clean = normalizeNip(m);
      if (ownBuyerSet.has(clean)) {
        buyerNip = clean;
        break;
      }
    }
  }

  const sellerExclude = new Set<string>(ownBuyerSet);
  if (buyerNip && ownBuyerSet.has(buyerNip)) {
    sellerExclude.add(buyerNip);
  }
  let sellerNip = extractFirstNip(sellerSectionText, sellerExclude);
  if (!sellerNip) {
    sellerNip = extractFirstNip(allHeaderText, sellerExclude);
  }

  const primaryItemsTable = mergeItemTables(itemsTables);
  const primaryRawHeaders = primaryItemsTable
    ? primaryItemsTable.headers.map((h) => h.trim()).filter((h) => h.length > 0)
    : [];

  // Build concise, structured prompt context for Gemini mappers
  const contextSections: string[] = [];

  const headerLines: string[] = [];
  if (rawTitleHeader) headerLines.push(`Tytuł dokumentu: ${rawTitleHeader}`);
  if (documentNumberCandidate) headerLines.push(`Numer dokumentu: ${documentNumberCandidate}`);
  if (sellerSectionText) headerLines.push(`Blok SPRZEDAWCA:\n${sellerSectionText}`);
  if (buyerSectionText) headerLines.push(`Blok NABYWCA:\n${buyerSectionText}`);
  const extraHeader = generalHeaderTexts.filter(
    (t) => t !== rawTitleHeader && !/^sprzedawca:?$/i.test(t) && !/^nabywca:?$/i.test(t)
  );
  if (extraHeader.length > 0) {
    headerLines.push(`Pozostałe metadane nagłówka:\n${extraHeader.join('\n')}`);
  }
  contextSections.push(`[1. NAGŁÓWEK I STRONY TRANSAKCJI]\n${headerLines.join('\n\n') || '(brak)'}`);

  if (primaryItemsTable) {
    const colLegend = primaryItemsTable.headers
      .map((h, idx) => `[${idx}]="${h}"`)
      .join(', ');
    contextSections.push(
      `[2. GŁÓWNA TABELA POZYCJI]\nKolumny (${primaryItemsTable.colCount}): ${colLegend}\n\n${primaryItemsTable.markdown}`
    );
    const extraItemTables = itemsTables.filter(
      (t) => !checkHeaderFingerprint(t.headers, primaryItemsTable.headers).matches
    );
    if (extraItemTables.length > 0) {
      contextSections.push(
        `[2b. DODATKOWE TABELE]\n${extraItemTables.map((t) => t.markdown).join('\n\n')}`
      );
    }
  } else {
    contextSections.push('[2. GŁÓWNA TABELA POZYCJI]\n(brak wykrytej tabeli pozycji)');
  }

  if (vatSummaryTables.length > 0) {
    contextSections.push(
      `[3. TABELA PODSUMOWANIA VAT]\n${vatSummaryTables.map((t) => t.markdown).join('\n\n')}`
    );
  }

  if (auxiliaryTables.length > 0) {
    contextSections.push(
      `[3b. TABELE POMOCNICZE (PŁATNOŚCI / LISTA WZ / PODPISY)]\n${auxiliaryTables.map((t) => t.markdown).join('\n\n')}`
    );
  }

  if (postTableNotes.length > 0) {
    contextSections.push(`[4. STOPKA, UWAGI I PODPISY]\n${postTableNotes.join('\n')}`);
  }

  const markdown = fullMarkdownParts.join('\n\n').trim();
  const structuredPromptContext = contextSections.join('\n\n').trim();

  return {
    rawTitleHeader,
    documentNumberCandidate,
    sellerSectionText,
    buyerSectionText,
    sellerNip,
    buyerNip,
    itemsTables,
    primaryItemsTable,
    vatSummaryTables,
    auxiliaryTables,
    primaryRawHeaders,
    preTableNotes,
    postTableNotes,
    tableCount: itemsTables.length + vatSummaryTables.length + auxiliaryTables.length,
    pageCount: Math.max(1, maxPage),
    markdown,
    structuredPromptContext,
  };
}
