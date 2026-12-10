// src/lib/biuro/graph/deep-metadata-enricher.service.ts
//
// Drugi Tok Metadanych (Gemini 3.5 Flash + Matematyk 0 zł + Ślepy Re-OCR uszkodzonych wierszy):
// - Buduje pełne 6-gałęziowe drzewo `BiuroGraphNode` dla każdego dokumentu (WZ, Rezerwacja, Umowa, Faktura, Paragon).
// - Krok 1+2 promptu (w jednym ustrukturyzowanym JSON-ie bez liczenia w głowie):
//   Swobodna Mapa Przestrzenna -> Warunkowy Wiersz 0 -> Sygnały płatności ("Do zapłaty", przelew, IBAN, tabela VAT)
//   -> Warunki Umów/Zleceń -> Pozycje z GTIN/PKWiU i kontekstowym znaczeniem -> Obserwacje spoza tabeli.
// - Matematyk 0 zł sprawdza każdy wiersz (`ilość × cena = wartość`) oraz cyfrę kontrolną `NIP` i `GTIN`.
//   Uszkodzony wiersz trafia w tle na Ślepy Re-OCR (tylko Wiersz 0 + sporny wiersz ±1 sąsiad, bez kotwiczenia).
// - Generuje embeddingi 256d (`gemini-embedding-001`), uruchamia Autoklasyfikator Księgowy
//   i buduje deterministyczne nitki `biuro_graph_edges`.

import { Type } from '@google/genai';
import { adminDb, adminStorage } from '@/lib/firebase/admin';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import { DeterministicMathEngine } from '@/lib/biuro/normalization/deterministic-math.engine';
import { DualUnitEngine } from '@/lib/biuro/normalization/dual-unit.engine';
import { extractDimensionsTokens, validateGtinChecksum } from '@/lib/biuro/normalization/gtin-validator';
import { generateBatchEmbeddings } from '@/lib/biuro/normalization/item-embedding.service';
import { cleanNip, validatePolishNip } from '@/lib/biuro/contractor-memory';
import { tokenizeWzNumber } from '@/lib/biuro/wz-search';
import { classifyAccountingGroupV2 } from '@/lib/biuro/v2/accounting-group-classifier';
import { auditDocumentSumAndLocateSuspectLps } from '@/lib/biuro/v2/document-sum-auditor';
import { rebuildGraphEdgesForNode } from '@/lib/biuro/graph/graph-thread-builder';
import { loadVendorEmbeddingBridges } from '@/lib/biuro/v2/embedding-bridges.service';
import type { DocumentPaymentSignals } from '@/types/biuro/canonicalDocument';
import type {
  BiuroGraphNode,
  DeepContractTerms,
  EnrichmentSourceCollection,
  GraphDiscoveredSection,
  GraphNodeItem,
  GraphOutsideObservation,
} from '@/types/biuro/knowledgeGraph.types';
import type { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import type { RecoveryQueueItem } from '@/types/biuro/recoveryQueue.types';
import type { VendorNaturalRule } from '@/types/biuro/vendorRule.types';

const ai = getVertexAiClient();
const NODES_COLLECTION = 'biuro_graph_nodes';

export interface DeepExtractionResult {
  spatial_map_summary: string;
  discovered_sections: GraphDiscoveredSection[];
  raw_document_title: string | null;
  detected_doc_type: 'WZ' | 'FAKTURA' | 'FAKTURA_KORYGUJACA' | 'UMOWA_ZLECENIE' | 'PARAGON' | 'NIEZNANY';
  delivery_nature: 'STANDARD_RELEASE' | 'PRE_INVOICE_RESERVATION_OR_ORDER' | null;
  document_number: string | null;
  issue_date: string | null;
  printed_site_hint: string | null;
  handwritten_site_note: string | null;
  referenced_wz_numbers: string[];
  table_header_row0: string[] | null;
  payment_signals: DocumentPaymentSignals;
  contract_terms: Omit<DeepContractTerms, 'used_net_amount'> | null;
  outside_table_observations: GraphOutsideObservation[];
  items_two_column: Array<{
    lp: number;
    raw_name: string;
    vendor_item_code?: string | null;
    gtin?: string | null;
    pkwiu?: string | null;
    quantity: number;
    unit: string;
    unit_price_net: number | null;
    total_net: number | null;
    unit_price_gross?: number | null;
    total_gross?: number | null;
    vat_amount?: number | null;
    vat_rate?: number | null;
    raw_column_cells?: Array<{ header: string; value: string }> | null;
    contextual_meaning_pl: string | null;
    category: string | null;
    brand_or_model: string | null;
    dimensions_normalized: string | null;
    pack_qty: number | null;
    pack_unit: string | null;
  }>;
  printed_total_net: number | null;
}

const DEEP_EXTRACTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    // ETAP 1: Całościowy ogląd wszystkich stron bez zakładania miejsc/szablonów
    spatial_map_summary: {
      type: Type.STRING,
      description:
        'Etap 1A: Całościowy ogląd dokumentu od pierwszej do ostatniej strony — z jakich realnych bloków składa się dokument, gdzie zaczynają i kończą się informacje merytoryczne i które strony są wyłącznie techniczne (np. sam kod QR bez danych księgowych).',
    },
    // ETAP 2: Dwukolumnowe zmetadanowanie każdego faktycznie istniejącego bloku dokumentu
    discovered_sections: {
      type: Type.ARRAY,
      description:
        'Etap 1B/2A: Inwentaryzacja każdego realnie widocznego bloku/obszaru treści w 2 kolumnach (Surowy zapis z dokumentu -> Znaczenie i rola zakupowo-finansowo-księgowa w kontekście całości), niezależnie od tego w jakiej części strony leży.',
      items: {
        type: Type.OBJECT,
        properties: {
          section_index: { type: Type.INTEGER },
          visual_region_on_document: {
            type: Type.STRING,
            description: 'Gdzie faktycznie widnieje ten blok (np. strona 1 góra, strona 2 środek, margines boczny pismem odręcznym).',
          },
          raw_verbatim_content: {
            type: Type.STRING,
            description: 'Wierny surowy zapis lub dokładny skrót danych występujących w tym bloku (bez interpretacji i bez liczenia).',
          },
          contextual_meaning_and_accounting_role: {
            type: Type.STRING,
            description: 'Co ten blok oznacza biznesowo i księgowo w ujęciu całego dokumentu (np. identyfikacja stron, żądanie zapłaty, warunki umowy, specyfikacja towaru/usługi, pokwitowanie odbioru, koszt dodatkowy, oznaczenie inwestycji).',
          },
        },
        required: [
          'section_index',
          'visual_region_on_document',
          'raw_verbatim_content',
          'contextual_meaning_and_accounting_role',
        ],
      },
    },
    // ETAP 2B: Warunkowy Wiersz 0 i dwukolumnowy rozbiór wykazu pozycji
    table_header_row0: {
      type: Type.ARRAY,
      nullable: true,
      items: { type: Type.STRING },
      description:
        'Jeśli w bloku wykazowym (na którejkolwiek stronie otwierającej wykaz) istnieje wiersz nazw kolumn, przepisz go wiernie w kolejności kolumn. Jeśli dokument zawiera luźne wiersze lub tekst ciągły bez nagłówka kolumn — zwróć null.',
    },
    items_two_column: {
      type: Type.ARRAY,
      description:
        'Etap 2B: Rozbiór pozycji zakupowych, wydaniowych lub usługowych: dokładne surowe liczby z dokumentu (bez wykonywania jakichkolwiek mnożeń i bez przeliczania opakowań) + kontekstowe znaczenie pozycji na tle całego dokumentu.',
      items: {
        type: Type.OBJECT,
        properties: {
          lp: { type: Type.INTEGER },
          raw_name: { type: Type.STRING },
          vendor_item_code: { type: Type.STRING, nullable: true },
          gtin: { type: Type.STRING, nullable: true },
          pkwiu: { type: Type.STRING, nullable: true },
          quantity: { type: Type.NUMBER },
          unit: { type: Type.STRING },
          unit_price_net: {
            type: Type.NUMBER,
            nullable: true,
            description: 'Cena jednostkowa NETTO (np. z kolumny „Cena sprzed. netto”). Nigdy nie wpisuj tu ceny brutto.',
          },
          total_net: {
            type: Type.NUMBER,
            nullable: true,
            description: 'Wartość NETTO pozycji (np. z kolumny „Wartość w cenach sprzed. netto”). Nigdy nie wpisuj tu wartości brutto.',
          },
          unit_price_gross: {
            type: Type.NUMBER,
            nullable: true,
            description: 'Cena jednostkowa BRUTTO, jeśli widnieje na dokumencie (np. „Cena sprzed. brutto”).',
          },
          total_gross: {
            type: Type.NUMBER,
            nullable: true,
            description: 'Wartość BRUTTO pozycji, jeśli widnieje na dokumencie (np. „Wartość w cenach sprzed. brutto”).',
          },
          vat_amount: {
            type: Type.NUMBER,
            nullable: true,
            description: 'Kwota VAT pozycji, jeśli widnieje osobno (np. „Odchyl. na VAT”, „Kwota VAT”).',
          },
          vat_rate: { type: Type.INTEGER, nullable: true },
          raw_column_cells: {
            type: Type.ARRAY,
            nullable: true,
            description:
              'Wszystkie wartości liczbowe/cenowe z wiersza dokładnie z nazwą kolumny z Wiersza 0 (legenda), np. [{header:"Cena sprzed. netto", value:"12,98"}, {header:"Cena sprzed. brutto", value:"15,96"}].',
            items: {
              type: Type.OBJECT,
              properties: {
                header: { type: Type.STRING },
                value: { type: Type.STRING },
              },
              required: ['header', 'value'],
            },
          },
          contextual_meaning_pl: { type: Type.STRING, nullable: true },
          category: { type: Type.STRING, nullable: true },
          brand_or_model: { type: Type.STRING, nullable: true },
          dimensions_normalized: { type: Type.STRING, nullable: true },
          pack_qty: { type: Type.NUMBER, nullable: true },
          pack_unit: { type: Type.STRING, nullable: true },
        },
        required: ['lp', 'raw_name', 'quantity', 'unit'],
      },
    },
    // ETAP 3: Wyciągnięcie czystych faktów finansowych, księgowych i zakupowych ze zmetadanowanych wyżej bloków
    raw_document_title: { type: Type.STRING, nullable: true },
    detected_doc_type: {
      type: Type.STRING,
      description: 'WZ, FAKTURA, FAKTURA_KORYGUJACA, UMOWA_ZLECENIE, PARAGON lub NIEZNANY — ocenione wyłącznie po znaczeniu wszystkich bloków z Etapu 1-2.',
    },
    delivery_nature: {
      type: Type.STRING,
      nullable: true,
      description: 'STANDARD_RELEASE (faktyczne wydanie/odbiór towaru) lub PRE_INVOICE_RESERVATION_OR_ORDER (rezerwacja, zamówienie, specyfikacja przedwydaniowa).',
    },
    document_number: { type: Type.STRING, nullable: true },
    issue_date: { type: Type.STRING, nullable: true },
    printed_site_hint: {
      type: Type.STRING,
      nullable: true,
      description: 'Każde wydrukowane w treści wskazanie miejsca dostawy, obiektu, inwestycji lub projektu (niezależnie w którym bloku dokumentu się pojawiło).',
    },
    handwritten_site_note: {
      type: Type.STRING,
      nullable: true,
      description: 'Odręczne adnotacje (długopisem/markerem/pieczątką) w dowolnym miejscu kartki wskazujące budowę, skrót obiektu lub osobę odbierającą.',
    },
    referenced_wz_numbers: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    payment_signals: {
      type: Type.OBJECT,
      properties: {
        has_amount_due_label: { type: Type.BOOLEAN },
        amount_due_gross: { type: Type.NUMBER, nullable: true },
        payment_method: { type: Type.STRING, description: 'TRANSFER, CASH, CARD, PAID lub UNKNOWN' },
        payment_due_text: { type: Type.STRING, nullable: true },
        has_bank_account_iban: { type: Type.BOOLEAN },
        has_vat_rate_breakdown: { type: Type.BOOLEAN },
        has_fiscal_receipt_header: { type: Type.BOOLEAN },
        has_release_signatures: { type: Type.BOOLEAN },
      },
    },
    contract_terms: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        scope_description: { type: Type.STRING },
        agreed_total_net: { type: Type.NUMBER, nullable: true },
        agreed_unit_price_net: { type: Type.NUMBER, nullable: true },
        agreed_quantity: { type: Type.NUMBER, nullable: true },
        agreed_unit: { type: Type.STRING, nullable: true },
        period_or_deadline: { type: Type.STRING, nullable: true },
      },
    },
    outside_table_observations: {
      type: Type.ARRAY,
      description:
        'Wszystkie istotne fakty finansowe, logistyczne, kaucyjne, rabatowe, referencyjne lub odbiorowe wynikające z bloków poza głównym wykazem pozycji — niezależnie od ich położenia na stronach.',
      items: {
        type: Type.OBJECT,
        properties: {
          kind: {
            type: Type.STRING,
            description: 'TRANSPORT_OR_DELIVERY_FEE, RETURNABLE_PACKAGING_NOTE, CONTRACT_OR_ORDER_REFERENCE, HANDWRITTEN_NOTE, DISCOUNT_OR_REBATE_NOTE lub OTHER',
          },
          raw_text: { type: Type.STRING },
          situational_meaning_pl: { type: Type.STRING },
        },
        required: ['kind', 'raw_text', 'situational_meaning_pl'],
      },
    },
    printed_total_net: { type: Type.NUMBER, nullable: true },
  },
  required: [
    'spatial_map_summary',
    'discovered_sections',
    'items_two_column',
    'detected_doc_type',
    'payment_signals',
    'outside_table_observations',
  ],
};

export function buildGraphNodeId(sourceCollection: EnrichmentSourceCollection, sourceDocId: string): string {
  const prefix =
    sourceCollection === 'reconciled_deliveries'
      ? 'GN_DEL'
      : sourceCollection === 'reconciled_invoices'
      ? 'GN_INV'
      : sourceCollection === 'biuro_recovery_queue'
      ? 'GN_RQ'
      : sourceCollection === 'biuro_contracts'
      ? 'GN_CON'
      : 'GN_DN';
  const cleanId = sourceDocId.replace(/[^A-Za-z0-9_\-]/g, '_').slice(0, 90);
  return `${prefix}_${cleanId}`;
}

export async function runDeepSpatialExtractionWithFlash(params: {
  fileBuffer: Buffer;
  mimeType: string;
  fileName: string;
}): Promise<DeepExtractionResult> {
  const prompt = `Analizujesz dokument gospodarczy / budowlany w systemie rozliczeń PESAM.
Dokument może mieć DOWOLNĄ formę i układ graficzny: faktura wielostronicowa, wydanie magazynowe bez ramek, rezerwacja towaru, list przewozowy CMR, odręczne pokwitowanie odbioru, umowa/zlecenie wykonania robót albo paragon.

ZASADA NADRZĘDNA — SZUKAJ INFORMACJI I ICH ROLI, NIGDY STAŁYCH MIEJSC NA KARTCE:
- NIE zakładaj z góry istnienia „nagłówka”, „tabeli” ani „stopki”. Każda informacja (podpisy odbioru, koszt transportu, rabat, miejsce inwestycji, powołanie na inne dokumenty, podsumowanie finansowe) może znajdować się u góry, z boku, w środku dokumentu, w zdaniu ciągłym lub na marginesie.
- Czego na dokumencie fizycznie nie ma, zwracaj jako null / pustą tablicę — NIGDY nie dopowiadaj brakujących pól.

Wykonaj analizę ściśle w 3 etapach (zgodnie z kolejnością pól wyjściowych):

ETAP 1 — CAŁOŚCIOWY OGLĄD I INWENTARYZACJA BLOKÓW (spatial_map_summary + discovered_sections):
- Przejrzyj wszystkie strony dokumentu od początku do końca, aby najpierw zrozumieć jego pełny obraz i granice rozliczenia.
- W discovered_sections wypisz wszystkie realnie istniejące bloki treści na stronach i zmetadanuj każdy w dwóch kolumnach:
  1) raw_verbatim_content: co dosłownie jest tam zapisane,
  2) contextual_meaning_and_accounting_role: jaką funkcję zakupową, finansową, prawną lub odbiorową pełni ten blok w kontekście CAŁEGO dokumentu.
- Strony czysto techniczne (np. zawierające wyłącznie weryfikacyjny kod QR bez treści księgowej) oznacz wprost i nie wyciągaj z nich fikcyjnych pozycji.

ETAP 2 — ROZBIÓR WYKAZU PRZEDMIOTU TRANSAKCJI Z WIERSZEM 0 (table_header_row0 + items_two_column):
- Jeśli wykaz towarów/robót (na którejkolwiek stronie, na której się zaczyna) posiada wiersz opisujący kolumny, zapisz go dokładnie w table_header_row0 i przypnij ten układ kolumn do każdego wiersza wykazu — również na kolejnych stronach kontynuacji, gdzie opis kolumn nie został powtórzony.
- Jeśli wykaz składa się z luźnych linii bez opisu kolumn albo z opisu tekstowego (np. na liście przewozowym, umowie lub pokwitowaniu), ustaw table_header_row0: null i odczytaj ilości, jednostki oraz ewentualne kwoty z kontekstu zapisu.
- Przepisuj wszystkie obecne w wierszu oznaczenia i liczby (w tym pełny ciąg cyfr GTIN/EAN, PKWiU, indeks dostawcy, ilość, jednostkę, cenę jednostkową, wartość, stawkę VAT).
- KATEGORYCZNY ZAKAZ WYKONYWANIA DZIAŁAŃ ARYTMETYCZNYCH W GŁOWIE ORAZ ZAKAZ PRZELICZANIA OPAKOWAŃ NA SZTUKI: przepisuj wyłącznie surowe liczby widoczne na dokumencie (informację o zawartości opakowania umieszczaj wyłącznie w pack_qty / pack_unit).
- W contextual_meaning_pl określ znaczenie każdej pozycji na tle pozostałych pozycji i charakteru całego dokumentu.

ETAP 3 — WYCIĄGNIĘCIE FAKTÓW KSIĘGOWYCH, ZAKUPOWYCH I FINANSOWYCH ZE ZMETADANOWANYCH BLOKÓW:
- Na podstawie wszystkich zmetadanowanych bloków z Etapu 1 i 2 wypełnij sygnały płatniczo-rozliczeniowe (payment_signals: czy w dowolnym miejscu dokumentu występuje żądanie/kwota do zapłaty, forma i termin płatności, numer rachunku bankowego, rozliczenie stawek VAT, potwierdzenia wydania/odbioru), ewentualne warunki umowy/zlecenia (contract_terms), wskazania miejsca inwestycji (printed_site_hint oraz odręczne handwritten_site_note), powołane numery dokumentów wydania (referenced_wz_numbers), wydrukowaną sumę netto dokumentu (printed_total_net) oraz wszystkie dodatkowe fakty finansowo-operacyjne spoza głównego wykazu pozycji (outside_table_observations).
- WAŻNE DLA WYDAŃ HURTOWNI („WYDANIE - PRZELEW nr: WZP/...”, „WZ”, „Wart. w cenach sprzed. brutto”): sam dopisek „PRZELEW” w tytule wydania albo „Wart. w cenach sprzed. brutto” przy braku słowa „Faktura” i braku numeru konta IBAN NIE czyni dokumentu fakturą — ustaw wtedy detected_doc_type: "WZ" oraz has_amount_due_label: false.`;

  const response = await generateContentWithRetry(
    ai,
    {
      model: AI_MODELS.VISION_PRIMARY,
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: params.mimeType || 'image/jpeg',
                data: params.fileBuffer.toString('base64'),
              },
            },
          ],
        },
      ],
      config: {
        temperature: 0.05,
        responseMimeType: 'application/json',
        responseSchema: DEEP_EXTRACTION_SCHEMA,
      },
    },
    {
      label: `DeepEnricher:${params.fileName}`,
      fallbackModels: [AI_MODELS.VISION_FALLBACK],
    }
  );

  const parsed = JSON.parse(response.text || '{}') as Partial<DeepExtractionResult>;
  return {
    spatial_map_summary: parsed.spatial_map_summary || 'Brak opisu przestrzennego.',
    discovered_sections: Array.isArray(parsed.discovered_sections) ? parsed.discovered_sections : [],
    raw_document_title: parsed.raw_document_title || null,
    detected_doc_type: (parsed.detected_doc_type as DeepExtractionResult['detected_doc_type']) || 'NIEZNANY',
    delivery_nature: parsed.delivery_nature || null,
    document_number: parsed.document_number || null,
    issue_date: parsed.issue_date || null,
    printed_site_hint: parsed.printed_site_hint || null,
    handwritten_site_note: parsed.handwritten_site_note || null,
    referenced_wz_numbers: Array.isArray(parsed.referenced_wz_numbers)
      ? parsed.referenced_wz_numbers.map(s => String(s).trim()).filter(Boolean)
      : [],
    table_header_row0: Array.isArray(parsed.table_header_row0) ? parsed.table_header_row0 : null,
    payment_signals: parsed.payment_signals || {},
    contract_terms: parsed.contract_terms || null,
    outside_table_observations: Array.isArray(parsed.outside_table_observations)
      ? parsed.outside_table_observations
      : [],
    items_two_column: Array.isArray(parsed.items_two_column) ? parsed.items_two_column : [],
    printed_total_net: typeof parsed.printed_total_net === 'number' ? parsed.printed_total_net : null,
  };
}

/**
 * Deterministyczny Matematyk 0 zł sprawdzający każdy wiersz + sumę kontrolną GTIN/EAN.
 * Dla wierszy z rozbieżnością uruchamia Ślepy Re-OCR (wyłącznie Wiersz 0 + uszkodzony wiersz ±1, bez kotwiczenia).
 */
export async function verifyAndRepairItemsWithZeroCostMath(params: {
  extraction: DeepExtractionResult;
  fileBuffer?: Buffer | null;
  resolveFileBuffer?: () => Promise<Buffer | null>;
  mimeType?: string | null;
  allowBlindReocr?: boolean;
}): Promise<{ items: GraphNodeItem[]; fixedLps: number[] }> {
  const rawItems = params.extraction.items_two_column.map(it => ({ ...it }));
  const badLps = new Set<number>();

  const checkItem = (it: DeepExtractionResult['items_two_column'][number]) => {
    let rowMathOk = true;
    let formulaChecked: string | null = null;
    if (
      typeof it.quantity === 'number' &&
      it.quantity !== 0 &&
      typeof it.unit_price_net === 'number' &&
      it.unit_price_net > 0 &&
      typeof it.total_net === 'number' &&
      it.total_net !== 0
    ) {
      const expected = DeterministicMathEngine.roundCurrency(it.quantity * it.unit_price_net);
      const declared = DeterministicMathEngine.roundCurrency(it.total_net);
      const diff = DeterministicMathEngine.roundCurrency(Math.abs(expected - declared));
      const allowed = Math.max(0.05, Math.abs(declared) * 0.006);
      formulaChecked = `${it.quantity} * ${it.unit_price_net.toFixed(2)} = ${expected.toFixed(2)} (na kartce: ${declared.toFixed(2)})`;
      if (diff > allowed) rowMathOk = false;
    }

    let gtinValid: boolean | null = null;
    if (it.gtin && String(it.gtin).trim()) {
      const check = validateGtinChecksum(it.gtin);
      gtinValid = check.valid;
    }

    return { rowMathOk, formulaChecked, gtinValid };
  };

  for (const it of rawItems) {
    const chk = checkItem(it);
    if (!chk.rowMathOk || chk.gtinValid === false) {
      badLps.add(it.lp);
    }
  }

  // Druga bariera Matematyka 0 zł: kontrola sumy całego dokumentu (wyłapuje wewnętrznie spójne
  // przekłamania typu 2,00 × 11,98 = 23,96 zamiast 1,00 × 11,98 = 11,98 na stronie 2 bez nagłówka!)
  const initialSumAudit = auditDocumentSumAndLocateSuspectLps({
    items: rawItems,
    printedTotalNet: params.extraction.printed_total_net,
  });
  if (initialSumAudit.hasDocumentSumMismatch) {
    for (const lp of initialSumAudit.suspectLps) {
      badLps.add(lp);
    }
  }

  const fixedLps: number[] = [];

  const lazyBuffer =
    badLps.size > 0 && params.allowBlindReocr !== false
      ? params.fileBuffer ?? (params.resolveFileBuffer ? await params.resolveFileBuffer() : null)
      : null;

  if (badLps.size > 0 && params.allowBlindReocr !== false && lazyBuffer && lazyBuffer.length > 0) {
    try {
      const targetList = Array.from(badLps).sort((a, b) => a - b);
      const headerCtx = params.extraction.table_header_row0
        ? `OBOWIĄZKOWY WIERSZ 0 (legenda kolumn ze strony 1 — przypnij ją nad każdym odczytywanym wierszem, szczególnie ze strony 2+):\n[ ${params.extraction.table_header_row0.join(' | ')} ]`
        : 'Dokument bez formalnego nagłówka tabeli (luźne wiersze — objaśnij każdą liczbę w kolumnach).';

      const reocrPrompt = `Jesteś niezależnym Krytykiem Odczytu (Ślepy Re-OCR z Wierszem 0).
Celowo NIE otrzymujesz liczb z poprzedniego odczytu, aby uniknąć efektu kotwiczenia.
${headerCtx}

ZASADA ANTY-PRZESKOKOWA (KRYTYCZNA NA STRONIE 2 BEZ NAGŁÓWKA):
- Dla każdego wskazanego wiersza NAJPIERW wypisz w polu "aligned_under_row0" surowe wartości kolumna po kolumnie dokładnie pod nagłówkami Wiersza 0 (np. "Kolumna 1: <zapis z obrazu> | Kolumna 2: <zapis z obrazu> | ..."), dzięki czemu wzrok nie przeskoczy do sąsiedniego wiersza.
- Dopiero na tej podstawie wypełnij pola liczbowe. ZAKAZ liczenia w głowie i ZAKAZ przeliczania opakowań na sztuki.

Odczytaj OD ZERA z obrazu wyłącznie pozycje o numerach Lp: ${targetList.join(', ')}.`;

      const reocrRes = await generateContentWithRetry(
        ai,
        {
          model: AI_MODELS.PRO_ARBITER,
          contents: [
            {
              role: 'user',
              parts: [
                { text: reocrPrompt },
                {
                  inlineData: {
                    mimeType: params.mimeType || 'image/jpeg',
                    data: lazyBuffer.toString('base64'),
                  },
                },
              ],
            },
          ],
          config: {
            temperature: 0.05,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                repaired_items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      lp: { type: Type.INTEGER },
                      aligned_under_row0: {
                        type: Type.STRING,
                        description: 'Surowe wartości wiersza przypięte kolumna po kolumnie pod Wierszem 0.',
                      },
                      raw_name: { type: Type.STRING },
                      gtin: { type: Type.STRING, nullable: true },
                      quantity: { type: Type.NUMBER },
                      unit: { type: Type.STRING },
                      unit_price_net: { type: Type.NUMBER, nullable: true },
                      total_net: { type: Type.NUMBER, nullable: true },
                    },
                    required: ['lp', 'aligned_under_row0', 'raw_name', 'quantity', 'unit'],
                  },
                },
              },
              required: ['repaired_items'],
            },
          },
        },
        {
          label: `BlindReOcr:Lp_${targetList.join('_')}`,
          fallbackModels: [AI_MODELS.VISION_PRIMARY],
        }
      );

      const parsedFix = JSON.parse(reocrRes.text || '{}') as {
        repaired_items?: Array<{
          lp: number;
          aligned_under_row0?: string;
          raw_name: string;
          gtin?: string | null;
          quantity: number;
          unit: string;
          unit_price_net?: number | null;
          total_net?: number | null;
        }>;
      };

      for (const fix of parsedFix.repaired_items || []) {
        const idx = rawItems.findIndex(r => r.lp === fix.lp);
        if (idx === -1) continue;
        const prevItem = rawItems[idx];
        const prevCheck = checkItem(prevItem);
        const candidate = {
          ...prevItem,
          raw_name: fix.raw_name || prevItem.raw_name,
          gtin: fix.gtin !== undefined ? fix.gtin : prevItem.gtin,
          quantity: typeof fix.quantity === 'number' ? fix.quantity : prevItem.quantity,
          unit: fix.unit || prevItem.unit,
          unit_price_net: fix.unit_price_net ?? prevItem.unit_price_net,
          total_net: fix.total_net ?? prevItem.total_net,
        };
        const afterCheck = checkItem(candidate);
        if (!afterCheck.rowMathOk || afterCheck.gtinValid === false) continue;

        // Jeśli wiersz wcześniej miał błąd matematyki/GTIN -> przyjmujemy naprawę.
        // Jeśli wiersz był spójny wewnętrznie, ale był podejrzany o błąd sumy dokumentu ->
        // przyjmujemy naprawę TYLKO jeśli realnie zmniejsza |calculated_total_net - printed_total_net|!
        if (!prevCheck.rowMathOk || prevCheck.gtinValid === false) {
          rawItems[idx] = candidate;
          fixedLps.push(fix.lp);
        } else if (initialSumAudit.hasDocumentSumMismatch && params.extraction.printed_total_net) {
          const beforeDelta = Math.abs(
            DeterministicMathEngine.roundCurrency(
              rawItems.reduce((s, x) => s + (x.total_net || 0), 0) - params.extraction.printed_total_net
            )
          );
          const testItems = rawItems.map((x, i) => (i === idx ? candidate : x));
          const afterDelta = Math.abs(
            DeterministicMathEngine.roundCurrency(
              testItems.reduce((s, x) => s + (x.total_net || 0), 0) - params.extraction.printed_total_net
            )
          );
          if (afterDelta < beforeDelta - 0.005) {
            rawItems[idx] = candidate;
            fixedLps.push(fix.lp);
          }
        }
      }
    } catch (err) {
      console.warn('[deep-metadata-enricher] Blind Re-OCR skipped:', err instanceof Error ? err.message : err);
    }
  }

  const graphItems: GraphNodeItem[] = rawItems.map(it => {
    const chk = checkItem(it);
    const dual = DualUnitEngine.processItem({
      raw: {
        lp: it.lp,
        raw_name: it.raw_name,
        quantity: it.quantity,
        raw_unit: it.unit,
        unit_price_net: it.unit_price_net,
        total_net: it.total_net,
        vat_rate: it.vat_rate ?? 23,
      },
    });
    const normDim = it.dimensions_normalized || extractDimensionsTokens(it.raw_name);
    const wasRepaired = fixedLps.includes(it.lp);
    const columnLegendMap: Record<string, string | number | null> = {};
    if (Array.isArray(it.raw_column_cells)) {
      for (const cell of it.raw_column_cells) {
        const hdr = String(cell?.header || '').trim();
        if (hdr) {
          columnLegendMap[hdr] = cell?.value ?? null;
        }
      }
    }

    return {
      lp: it.lp,
      raw_from_paper: {
        raw_name: it.raw_name,
        vendor_item_code: it.vendor_item_code || null,
        gtin: it.gtin || null,
        gtin_checksum_valid: chk.gtinValid,
        pkwiu: it.pkwiu || null,
        quantity: dual.raw.quantity,
        unit: dual.raw.unit,
        unit_price_net: dual.raw.unit_price_net,
        total_net: dual.raw.total_net,
        unit_price_gross: it.unit_price_gross ?? null,
        total_gross: it.total_gross ?? null,
        vat_amount: it.vat_amount ?? null,
        vat_rate: dual.raw.vat_rate ?? 23,
        ...(Object.keys(columnLegendMap).length > 0
          ? { column_values_with_legend: columnLegendMap }
          : {}),
      },
      normalized_pesam: {
        standard_name: dual.normalized.standard_name,
        quantity: dual.normalized.quantity,
        unit: dual.normalized.unit,
        unit_price_net: dual.normalized.unit_price_net,
        total_net: dual.normalized.total_net,
        conversion_formula: dual.conversion.formula,
      },
      semantic_and_context: {
        contextual_meaning_pl: it.contextual_meaning_pl || null,
        category: it.category || null,
        brand_or_model: it.brand_or_model || null,
        dimensions_normalized: normDim,
        pack_qty: it.pack_qty ?? null,
        pack_unit: it.pack_unit ?? null,
      },
      zero_cost_math_audit: {
        row_math_ok: chk.rowMathOk,
        formula_checked: chk.formulaChecked,
        blind_reocr_repaired: wasRepaired,
        repair_note: wasRepaired
          ? 'Ślepy Re-OCR z Wierszem 0 naprawił rozbieżność matematyczną/GTIN z 1. odczytu.'
          : null,
      },
      billing_allocation_state: {
        billed_raw_qty: 0,
        remaining_raw_qty: dual.raw.quantity,
        remaining_norm_qty: dual.normalized.quantity,
        invoice_allocations: [],
      },
    };
  });

  return { items: graphItems, fixedLps };
}

async function downloadSourceBuffer(storagePath?: string | null): Promise<Buffer | null> {
  if (!storagePath) return null;
  try {
    const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
    const [buf] = await adminStorage.bucket(bucketName).file(storagePath).download();
    return buf;
  } catch {
    return null;
  }
}

async function loadVendorContextForClassifier(vendorNip: string | null): Promise<{
  openDeliveriesCount: number;
  openContractsCount: number;
  rule: VendorNaturalRule | null;
}> {
  const nip = cleanNip(vendorNip);
  if (nip.length !== 10) {
    return { openDeliveriesCount: 0, openContractsCount: 0, rule: null };
  }
  try {
    const [delSnap, conSnap, rulesSnap] = await Promise.all([
      adminDb
        .collection('reconciled_deliveries')
        .where('parties.vendor.nip', '==', nip)
        .limit(80)
        .get(),
      adminDb
        .collection(NODES_COLLECTION)
        .where('vendor_nip', '==', nip)
        .where('accounting_group', '==', 'CONTRACT_AGREEMENT')
        .limit(30)
        .get(),
      adminDb
        .collection('biuro_vendor_rules')
        .where('vendor_nip', '==', nip)
        .limit(5)
        .get(),
    ]);

    const openDeliveriesCount = delSnap.docs.filter(d => {
      const data = d.data() as ReconciledDelivery;
      return data.financial_summary?.billing_status !== 'FULLY_BILLED';
    }).length;

    const openContractsCount = conSnap.docs.filter(d => {
      const data = d.data() as BiuroGraphNode;
      return data.billing_status !== 'FULLY_BILLED';
    }).length;

    const activeRule = rulesSnap.docs
      .map(d => ({ id: d.id, ...(d.data() as Omit<VendorNaturalRule, 'id'>) }))
      .find(r => r.is_active) || null;

    return { openDeliveriesCount, openContractsCount, rule: activeRule };
  } catch {
    return { openDeliveriesCount: 0, openContractsCount: 0, rule: null };
  }
}

/**
 * Główna funkcja 2. Toku: pobiera wskazany dokument z kolekcji źródłowej, wykonuje głęboki odczyt
 * (lub deterministyczne wzbogacenie KSeF), klasyfikuje grupę księgową, generuje embeddingi 256d,
 * zapisuje 6-gałęziowe drzewo `BiuroGraphNode` i przelicza deterministyczne nitki Grafu.
 */
export async function enrichSingleDocumentToGraphNode(params: {
  sourceCollection: EnrichmentSourceCollection;
  sourceDocId: string;
  /**
   * STRUCTURED_FIRST (domyślnie): błyskawicznie wykorzystuje istniejące pozycje/metadane z bazy (0 wywołań Vision!),
   * a zdjęcie/PDF ze Storage pobiera tylko wtedy, gdy brakuje pozycji lub Matematyk 0 zł wykryje błąd wiersza/sumy.
   * FORCE_VISION_FILE: wymusza pełny odczyt Vision 2. Toku prosto ze zdjęcia/PDF.
   */
  extractionMode?: 'STRUCTURED_FIRST' | 'FORCE_VISION_FILE';
  /** W batchach bootstrapowych pomijamy przebudowę nitek dla każdego WZ z osobna i przebudowujemy je raz po paczce. */
  skipEdgeRebuild?: boolean;
}): Promise<BiuroGraphNode | null> {
  const { sourceCollection } = params;
  let sourceDocId = params.sourceDocId;
  let docSnap = await adminDb.collection(sourceCollection).doc(sourceDocId).get();
  if (!docSnap.exists && sourceCollection === 'reconciled_invoices') {
    const byNo = await adminDb
      .collection('reconciled_invoices')
      .where('invoice_number', '==', sourceDocId)
      .limit(1)
      .get();
    if (!byNo.empty) {
      docSnap = byNo.docs[0];
      sourceDocId = docSnap.id;
    }
  }
  if (!docSnap.exists) return null;

  const rawData = docSnap.data() as Record<string, any>;
  const nodeId = buildGraphNodeId(sourceCollection, sourceDocId);
  const now = new Date().toISOString();

  let vendorNip: string | null = null;
  let vendorName: string | null = null;
  let buyerNip: string | null = null;
  let buyerName: string | null = null;
  let docNumber: string | null = null;
  let issueDate: string | null = null;
  let declaredSiteId: string | null = null;
  let declaredSiteName: string | null = null;
  let printedSiteHint: string | null = null;
  let storagePath: string | null = null;
  let driveFileId: string | null = null;
  let mimeType: string | null = null;
  let sourceOrigin: 'DRIVER_APP' | 'BIURO_UPLOAD' | 'KSEF_STREAM' = 'BIURO_UPLOAD';
  let hasKsefId = false;
  let referencedWzNumbers: string[] = [];
  let rawDocType = 'NIEZNANY';
  let rawDocTitle: string | null = null;
  let fallbackItems: DeepExtractionResult['items_two_column'] = [];
  let fallbackTotalNet: number | null = null;
  let billingStatus: BiuroGraphNode['billing_status'] = 'OPEN';
  let driverClickedTile: string | null = null;
  let driverVoiceOrNote: string | null = null;
  let submittedByUid: string | null = null;
  let submittedByName: string | null = null;

  if (sourceCollection === 'reconciled_deliveries') {
    const del = rawData as ReconciledDelivery;
    vendorNip = cleanNip(del.parties?.vendor?.nip) || null;
    vendorName = del.parties?.vendor?.name || null;
    buyerNip = cleanNip(del.parties?.buyer?.nip) || null;
    buyerName = del.parties?.buyer?.name || null;
    docNumber = del.metadata?.source_wz_id || del.reconciliation_id;
    issueDate = del.metadata?.document_date || del.metadata?.created_at?.slice(0, 10) || null;
    declaredSiteId = del.parties?.target_site_id || null;
    declaredSiteName = del.parties?.target_site || null;
    printedSiteHint = del.parties?.raw_site_hint || null;
    storagePath = del.metadata?.source_file?.storage_path || null;
    driveFileId = del.metadata?.source_file?.drive_file_id || null;
    mimeType = del.metadata?.source_file?.mime_type || null;
    sourceOrigin = del.driver_audit?.driver_name ? 'DRIVER_APP' : 'BIURO_UPLOAD';
    rawDocType = 'WZ';
    rawDocTitle = del.metadata?.raw_document_title || 'Wydanie zewnętrzne WZ';
    billingStatus = del.financial_summary?.billing_status || 'OPEN';
    fallbackTotalNet = del.financial_summary?.total_net_wz ?? null;
    driverVoiceOrNote = del.driver_audit?.driver_note_comment || del.driver_audit?.driver_audio_text || null;
    submittedByUid = del.metadata?.source_file?.submitted_by_uid || null;
    submittedByName = del.driver_audit?.driver_name || null;
    fallbackItems = (del.items || []).map(it => ({
      lp: it.lp,
      raw_name: it.raw.name,
      quantity: it.raw.quantity,
      unit: it.raw.unit,
      unit_price_net: it.raw.unit_price_net,
      total_net: it.raw.total_net,
      vat_rate: it.raw.vat_rate ?? 23,
      contextual_meaning_pl: null,
      category: it.raw.semantic_profile?.category || null,
      brand_or_model: it.raw.semantic_profile?.brand_or_model || null,
      dimensions_normalized: it.raw.semantic_profile?.dimensions_normalized || null,
      pack_qty: it.raw.semantic_profile?.pack_qty ?? null,
      pack_unit: it.raw.semantic_profile?.pack_unit ?? null,
    }));
  } else if (sourceCollection === 'reconciled_invoices') {
    const inv = rawData as KSeFMatchResult;
    vendorNip = cleanNip(inv.vendor_nip) || null;
    vendorName = inv.vendor_name || null;
    buyerNip = cleanNip(inv.buyer_nip) || null;
    docNumber = inv.invoice_number;
    issueDate = inv.invoice_date || null;
    declaredSiteId = inv.target_site_id || null;
    declaredSiteName = inv.target_site || null;
    printedSiteHint = inv.target_site_hint || null;
    storagePath = inv.source_file?.storage_path || null;
    mimeType = inv.source_file?.mime_type || null;
    hasKsefId = Boolean(inv.ksef_id);
    sourceOrigin = hasKsefId ? 'KSEF_STREAM' : 'BIURO_UPLOAD';
    referencedWzNumbers = inv.referenced_wz_numbers || [];
    rawDocType = 'FAKTURA';
    rawDocTitle = 'Faktura VAT';
    billingStatus =
      inv.overall_status === 'FULLY_MATCHED' ||
      inv.overall_status === 'DIRECT_INVOICE_APPROVED' ||
      inv.overall_status === 'SUBCONTRACTOR_SERVICE_APPROVED'
        ? 'FULLY_BILLED'
        : inv.overall_status === 'PARTIAL_MATCH'
        ? 'PARTIALLY_BILLED'
        : 'OPEN';
    fallbackTotalNet = inv.total_net_ksef ?? null;
    fallbackItems = (inv.item_matches || []).map((m, idx) => ({
      lp: idx + 1,
      raw_name: m.ksef_item_name,
      quantity: m.ksef_quantity,
      unit: m.ksef_unit,
      unit_price_net: m.ksef_price_net,
      total_net: m.ksef_total_net,
      vat_rate: 23,
      contextual_meaning_pl: null,
      category: null,
      brand_or_model: null,
      dimensions_normalized: extractDimensionsTokens(m.ksef_item_name),
      pack_qty: null,
      pack_unit: null,
    }));
  } else if (sourceCollection === 'biuro_recovery_queue') {
    const rq = rawData as RecoveryQueueItem;
    const draft = rq.draft_contract;
    const ext = rq.extracted_payload;
    vendorNip = cleanNip(draft?.vendor_nip || ext?.document?.seller?.nip) || null;
    vendorName = draft?.vendor_name || ext?.document?.seller?.name || null;
    buyerNip = cleanNip(draft?.buyer_nip || ext?.document?.buyer?.nip) || null;
    buyerName = draft?.buyer_name || ext?.document?.buyer?.name || null;
    docNumber = draft?.document_number || ext?.document?.number || null;
    issueDate = draft?.issue_date || ext?.document?.issue_date || null;
    declaredSiteId = draft?.target_site_id || ext?.document?.declared_site_id || null;
    declaredSiteName = draft?.target_site_name || ext?.document?.declared_site_name || null;
    printedSiteHint = ext?.document?.printed_site_hint || ext?.document?.target_site_hint || null;
    storagePath = rq.source_file?.storage_path || null;
    mimeType = rq.source_file?.mime_type || null;
    sourceOrigin = rq.source_origin === 'DRIVER_APP' ? 'DRIVER_APP' : 'BIURO_UPLOAD';
    hasKsefId = Boolean(ext?.document?.ksef_id);
    referencedWzNumbers = ext?.document?.referenced_wz_numbers || [];
    rawDocType = ext?.document?.type || (draft?.doc_kind === 'WZ' ? 'WZ' : 'FAKTURA');
    rawDocTitle = ext?.document?.raw_document_title || null;
    driverClickedTile = rq.driver_submission_mode || null;
    driverVoiceOrNote = rq.driver_note_text || rq.driver_audio_transcript || draft?.driver_comment || null;
    submittedByUid = rq.submitted_by_uid || null;
    submittedByName = rq.submitted_by_name || null;
    fallbackTotalNet = draft?.total_net ?? ext?.totals?.total_net ?? null;
    fallbackItems = (ext?.items || draft?.items || []).map((it: any, idx: number) => ({
      lp: it.lp || idx + 1,
      raw_name: it.raw_name,
      gtin: it.gtin || null,
      pkwiu: it.pkwiu || null,
      quantity: it.quantity,
      unit: it.raw_unit || 'szt',
      unit_price_net: it.unit_price_net ?? null,
      total_net: it.total_net ?? null,
      vat_rate: it.vat_rate ?? 23,
      contextual_meaning_pl: null,
      category: it.semantic_profile?.category || null,
      brand_or_model: it.semantic_profile?.brand_or_model || null,
      dimensions_normalized: it.semantic_profile?.dimensions_normalized || extractDimensionsTokens(it.raw_name),
      pack_qty: it.semantic_profile?.pack_qty ?? null,
      pack_unit: it.semantic_profile?.pack_unit ?? null,
    }));
  }

  // 1. Szybki tryb STRUCTURED_FIRST (domyślny): jeśli w bazie są już pozycje z 1. strzału i nie wymuszono FORCE_VISION_FILE,
  // NIE pobieramy pliku ze Storage i NIE odpalamy ciężkiego Vision LLM (oszczędza 5–15 s na każdym dokumencie!).
  const extractionMode = params.extractionMode || 'STRUCTURED_FIRST';
  const hasFileInStorage = Boolean(
    storagePath && mimeType && (mimeType === 'application/pdf' || mimeType.startsWith('image/'))
  );
  const needsVisionFilePass =
    !hasKsefId &&
    hasFileInStorage &&
    (extractionMode === 'FORCE_VISION_FILE' || fallbackItems.length === 0);

  let cachedFileBuffer: Buffer | null | undefined;
  const resolveFileBuffer = async (): Promise<Buffer | null> => {
    if (cachedFileBuffer !== undefined) return cachedFileBuffer;
    cachedFileBuffer = hasFileInStorage ? await downloadSourceBuffer(storagePath) : null;
    return cachedFileBuffer;
  };

  let extraction: DeepExtractionResult;
  const buildStructuredFallbackExtraction = (summaryNote: string): DeepExtractionResult => ({
    spatial_map_summary: summaryNote,
    discovered_sections: [],
    raw_document_title: rawDocTitle,
    detected_doc_type: (rawDocType as DeepExtractionResult['detected_doc_type']) || 'NIEZNANY',
    delivery_nature: null,
    document_number: docNumber,
    issue_date: issueDate,
    printed_site_hint: printedSiteHint,
    handwritten_site_note: null,
    referenced_wz_numbers: referencedWzNumbers,
    table_header_row0: null,
    payment_signals: hasKsefId
      ? { has_amount_due_label: true, has_vat_rate_breakdown: true, payment_method: 'TRANSFER' }
      : rawDocType === 'FAKTURA' || rawDocType === 'FAKTURA_KORYGUJACA'
      ? { has_amount_due_label: true, payment_method: 'TRANSFER' }
      : {},
    contract_terms:
      rawDocType === 'UMOWA_ZLECENIE' ||
      (/(?:^|\b)(?:umowa|zlecenie)/i.test(rawDocTitle || '') && !/faktur/i.test(rawDocTitle || ''))
        ? {
            scope_description:
              fallbackItems.map(i => i.raw_name).filter(Boolean).join('; ') ||
              rawDocTitle ||
              'Umowa / Zlecenie',
            agreed_total_net: fallbackTotalNet,
            agreed_quantity: fallbackItems[0]?.quantity ?? null,
            agreed_unit: fallbackItems[0]?.unit ?? null,
            agreed_unit_price_net: fallbackItems[0]?.unit_price_net ?? null,
            period_or_deadline: null,
          }
        : null,
    outside_table_observations: [],
    items_two_column: fallbackItems,
    printed_total_net: fallbackTotalNet,
  });

  if (needsVisionFilePass) {
    const fileBuffer = await resolveFileBuffer();
    if (fileBuffer) {
      try {
        extraction = await runDeepSpatialExtractionWithFlash({
          fileBuffer,
          mimeType: mimeType!,
          fileName: docNumber || sourceDocId,
        });
      } catch (err) {
        console.warn('[deep-metadata-enricher] Flash deep pass fallback to existing payload:', err);
        extraction = buildStructuredFallbackExtraction('Fallback z szybkiego 1. strzału.');
      }
    } else {
      extraction = buildStructuredFallbackExtraction('Wzbogacenie na podstawie danych zapisanych z 1. strzału.');
    }
  } else {
    extraction = buildStructuredFallbackExtraction(
      hasKsefId
        ? 'Strukturalny strumień cyfrowy KSeF (0 zł, bez potrzeby OCR).'
        : 'Szybkie wzbogacenie Grafu V2 z istniejących danych strukturalnych 1. strzału.'
    );
  }

  // Jeśli ekstrakcja 2. toku zwróciła puste pozycje, zachowaj pozycje z 1. strzału
  if (extraction.items_two_column.length === 0 && fallbackItems.length > 0) {
    extraction.items_two_column = fallbackItems;
  }

  // 2. Matematyk 0 zł + opcjonalny Ślepy Re-OCR wyłącznie gdy faktycznie wykryto błędny wiersz lub sumę
  const { items: verifiedItems, fixedLps } = await verifyAndRepairItemsWithZeroCostMath({
    extraction,
    resolveFileBuffer: hasFileInStorage && !hasKsefId ? resolveFileBuffer : undefined,
    mimeType,
    allowBlindReocr: extractionMode === 'FORCE_VISION_FILE' || fallbackItems.length === 0,
  });

  // Zachowaj zużyte już salda z V1 przy dociąganiu istniejących dokumentów WZ
  if (sourceCollection === 'reconciled_deliveries' && Array.isArray(rawData.items)) {
    const v1ByLp = new Map<number, ReconciledDelivery['items'][number]>(
      (rawData.items as ReconciledDelivery['items']).map(it => [it.lp, it])
    );
    for (const gItem of verifiedItems) {
      const prev = v1ByLp.get(gItem.lp);
      if (!prev) continue;
      const billedRaw = prev.billed_raw_qty ?? prev.billed_quantity ?? 0;
      const billedNorm = prev.billed_norm_qty ?? 0;
      const rawTotal = gItem.raw_from_paper.quantity || 0;
      const normTotal = gItem.normalized_pesam.quantity || rawTotal;
      const normPerRaw = rawTotal > 0 && normTotal > 0 ? normTotal / rawTotal : 1;
      const effectiveRawUsed = DeterministicMathEngine.roundUnits(
        billedRaw + (normPerRaw > 0 ? billedNorm / normPerRaw : billedNorm)
      );
      const effectiveNormUsed = DeterministicMathEngine.roundUnits(billedRaw * normPerRaw + billedNorm);
      gItem.billing_allocation_state = {
        billed_raw_qty: effectiveRawUsed,
        remaining_raw_qty: Math.max(0, DeterministicMathEngine.roundUnits(rawTotal - effectiveRawUsed)),
        remaining_norm_qty: Math.max(0, DeterministicMathEngine.roundUnits(normTotal - effectiveNormUsed)),
        invoice_allocations: (prev.invoice_allocations || []).map(a => ({
          invoice_doc_id: a.invoice_number,
          invoice_number: a.invoice_number,
          allocated_qty: a.quantity,
          track: a.match_track,
          allocated_at: a.allocated_at,
        })),
      };
    }
  }

  // 3. Generowanie embeddingów 256d dla pozycji oraz podsumowania dokumentu/umowy
  const summaryTextForEmbedding = extraction.contract_terms?.scope_description
    ? `${vendorName || ''} ${extraction.contract_terms.scope_description} ${declaredSiteName || printedSiteHint || ''}`.trim()
    : `${extraction.raw_document_title || rawDocType} ${vendorName || ''} ${verifiedItems.slice(0, 6).map(i => i.raw_from_paper.raw_name).join(', ')}`.trim();

  const textsToEmbed = [
    ...verifiedItems.map(it => it.raw_from_paper.raw_name),
    summaryTextForEmbedding,
  ].filter(Boolean);

  const embeddingsMap = await generateBatchEmbeddings(textsToEmbed);
  for (const it of verifiedItems) {
    const emb = embeddingsMap.get(it.raw_from_paper.raw_name.trim());
    if (emb) it.semantic_and_context.embedding_256d = emb;
  }
  const docSummaryEmbedding = embeddingsMap.get(summaryTextForEmbedding);

  // 4. Autoklasyfikator Grupy Księgowej V2
  const vendorCtx = await loadVendorContextForClassifier(vendorNip);
  const mergedWzRefs = Array.from(
    new Set([...referencedWzNumbers, ...(extraction.referenced_wz_numbers || [])])
  );
  const classification = classifyAccountingGroupV2({
    rawDocType: extraction.detected_doc_type !== 'NIEZNANY' ? extraction.detected_doc_type : rawDocType,
    rawDocTitle: extraction.raw_document_title || rawDocTitle,
    documentNumber: docNumber || extraction.document_number || null,
    sourceOrigin,
    hasKsefId,
    referencedWzNumbers: mergedWzRefs,
    paymentSignals: extraction.payment_signals,
    hasContractTerms: Boolean(extraction.contract_terms?.scope_description),
    openVendorDeliveriesCount: vendorCtx.openDeliveriesCount,
    openVendorContractsCount: vendorCtx.openContractsCount,
    vendorRuleMode: vendorCtx.rule?.wz_mode || null,
  });

  const calculatedTotalNet = DeterministicMathEngine.roundCurrency(
    verifiedItems.reduce((acc, it) => acc + (it.raw_from_paper.total_net || 0), 0)
  );
  const effectivePrintedNet = extraction.printed_total_net ?? fallbackTotalNet ?? (calculatedTotalNet > 0 ? calculatedTotalNet : null);

  const detectedCategories = Array.from(
    new Set(
      verifiedItems
        .map(it => it.semantic_and_context.category)
        .filter((c): c is string => Boolean(c && c.trim()))
    )
  );

  const knownBridges = await loadVendorEmbeddingBridges(vendorNip);
  const applicableBridgeLabels = knownBridges
    .filter(b =>
      verifiedItems.some(it =>
        it.raw_from_paper.raw_name.toLowerCase().includes(b.target_raw_name.toLowerCase().slice(0, 10)) ||
        it.raw_from_paper.raw_name.toLowerCase().includes(b.invoice_raw_name.toLowerCase().slice(0, 10))
      )
    )
    .slice(0, 5)
    .map(b => `${b.target_raw_name} <-> ${b.invoice_raw_name}`);

  const nipValidation = validatePolishNip(vendorNip || '');
  const effectiveDocNo = docNumber || extraction.document_number || null;

  const graphNode: BiuroGraphNode = {
    node_id: nodeId,
    schema_version: '2.0',
    enrichment_status: 'ENRICHED_V2',
    updated_at: now,

    vendor_nip: vendorNip,
    resolved_site_id: declaredSiteId,
    accounting_group: classification.group,
    billing_status: billingStatus,
    detected_categories: detectedCategories,

    origin_and_file: {
      source_collection: sourceCollection,
      source_doc_id: sourceDocId,
      source_origin: sourceOrigin,
      submitted_by_uid: submittedByUid,
      submitted_by_name: submittedByName,
      driver_clicked_tile: driverClickedTile,
      driver_voice_or_note: driverVoiceOrNote,
      files: {
        preview_storage_path: storagePath,
        hd_google_drive_file_id: driveFileId,
        mime_type: mimeType,
      },
    },

    accounting_classification: {
      ...classification,
      raw_document_title: extraction.raw_document_title || rawDocTitle,
      delivery_nature: extraction.delivery_nature,
      asked_monika: classification.certainty === 'EITHER_OR_ASK_MONIKA',
      payment_signals: extraction.payment_signals,
    },

    parties_and_site_context: {
      document_number: effectiveDocNo,
      document_number_tokens: tokenizeWzNumber(effectiveDocNo),
      issue_date: issueDate || extraction.issue_date || null,
      referenced_wz_numbers: mergedWzRefs,
      vendor: {
        nip: vendorNip,
        nip_checksum_valid: nipValidation.valid,
        ocr_raw_name: vendorName,
        canonical_name: vendorName,
        monika_rule_mode: vendorCtx.rule?.wz_mode || null,
        monika_rule_summary: vendorCtx.rule?.rule_text_pl || null,
      },
      buyer: {
        nip: buyerNip,
        name: buyerName,
      },
      site_resolution: {
        declared_site_id: declaredSiteId,
        declared_site_name: declaredSiteName,
        declared_by_role:
          declaredSiteId && sourceOrigin === 'DRIVER_APP'
            ? 'MANAGER_APP_PICKER'
            : declaredSiteId
            ? 'MONIKA_BIURO'
            : 'NONE',
        printed_site_hint_on_paper: printedSiteHint || extraction.printed_site_hint || null,
        handwritten_site_note: extraction.handwritten_site_note || null,
        has_site_conflict: false,
      },
    },

    spatial_and_situational_map: {
      spatial_map_summary: extraction.spatial_map_summary,
      discovered_sections: extraction.discovered_sections,
      table_header_row0: extraction.table_header_row0,
      outside_table_observations: extraction.outside_table_observations,
      contract_terms: extraction.contract_terms
        ? { ...extraction.contract_terms, used_net_amount: 0 }
        : null,
      ...(docSummaryEmbedding ? { doc_summary_embedding_256d: docSummaryEmbedding } : {}),
    },

    items: verifiedItems,

    financial_and_threads_summary: {
      currency: 'PLN',
      calculated_total_net: calculatedTotalNet > 0 ? calculatedTotalNet : effectivePrintedNet,
      printed_total_net: effectivePrintedNet,
      open_unbilled_net:
        billingStatus === 'FULLY_BILLED' ? 0 : effectivePrintedNet ?? calculatedTotalNet,
      billing_status: billingStatus,
      linked_threads_preview: {
        known_vendor_bridges_applicable: applicableBridgeLabels,
      },
    },
  };

  await adminDb.collection(NODES_COLLECTION).doc(nodeId).set(graphNode, { merge: true });
  if (!params.skipEdgeRebuild) {
    await rebuildGraphEdgesForNode(graphNode);
  }

  // Ścisła izolacja V2 -> V1:
  // Wzbogacanie w tle (Mózg V2) zapisuje pełny audyt sumy, naprawione pozycje i nici WYŁĄCZNIE
  // w `biuro_graph_nodes` / `biuro_graph_edges`. Nigdy po cichu nie nadpisuje pól księgowych V1
  // (`items`, `item_matches`, `financial_summary`, `draft_contract`, `requires_hitl_review`),
  // aby V2 nie rozwalało starego silnika V1 ani nie tworzyło literalnych pól z kropką w Firestore.
  const finalSumAudit = auditDocumentSumAndLocateSuspectLps({
    items: verifiedItems.map(it => ({
      lp: it.lp,
      quantity: it.raw_from_paper.quantity,
      unit_price_net: it.raw_from_paper.unit_price_net,
      total_net: it.raw_from_paper.total_net,
    })),
    printedTotalNet: effectivePrintedNet,
  });

  try {
    const sourceRef = adminDb.collection(sourceCollection).doc(sourceDocId);
    await sourceRef.set(
      {
        v2_graph_node_id: graphNode.node_id,
        v2_enriched_at: now,
        v2_sum_mismatch_warning: finalSumAudit.hasDocumentSumMismatch
          ? finalSumAudit.reasonPl
          : null,
        ...(fixedLps.length > 0 ? { v2_repaired_lps: fixedLps, v2_repaired_at: now } : {}),
      },
      { merge: true }
    );
  } catch (syncErr) {
    console.warn('[deep-metadata-enricher] Non-fatal source sync warning:', syncErr);
  }

  return graphNode;
}
