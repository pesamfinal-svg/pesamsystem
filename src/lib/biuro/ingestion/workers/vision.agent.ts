// src/lib/biuro/ingestion/workers/vision.agent.ts
//
// Zunifikowany Agent Wizyjny (Agent-Vision)
// Odpowiada za spójny odczyt wszystkich zdjęć WZ, skanów i plików PDF.
// ZASADY KRYTYCZNE:
// 1. Tor RAW musi odpowiadać 1:1 kolumnom na dokumencie (KATEGORYCZNY ZAKAZ przeliczania
//    opakowań na sztuki podczas OCR — np. "1 op. (200 szt.)" -> quantity: 1, raw_unit: "op.").
// 2. Obok Toru RAW model zwraca elastyczny `semantic_profile` (typ produktu, marka,
//    znormalizowane wymiary fizyczne z sensem w danym przedmiocie, liczba sztuk w opakowaniu).

import { Type } from '@google/genai';
import { CanonicalIngestPayload, type ItemSemanticProfile } from '@/types/biuro/canonicalDocument';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import { correctOcrItemNames } from '@/lib/biuro/normalization/ocr-name-corrector';

const ai = getVertexAiClient();

export interface VisionOptions {
  fallbackFrom?: string;
  fallbackReason?: string;
  vendorRulesContext?: string;
}

const SINGLE_DOC_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    document_type: { type: Type.STRING, description: 'WZ (każdy kwit wydania, rezerwacji, zamówienia lub specyfikacji towaru), FAKTURA, FAKTURA_KORYGUJACA, NOTATKA_KIEROWCY lub NIEZNANY' },
    raw_document_title: { type: Type.STRING, description: 'Dokładny tytuł widniejący wewnątrz dokumentu, np. "Rezerwacja Odbiorcy", "Wydanie zewnętrzne", "Specyfikacja wydania", "Faktura VAT"' },
    delivery_nature: { type: Type.STRING, description: 'Dla document_type=WZ: STANDARD_RELEASE (zwykła WZ) lub PRE_INVOICE_RESERVATION_OR_ORDER (gdy treść wskazuje na rezerwację, zamówienie, specyfikację lub wstępny kwit wydania przed właściwą fakturą)' },
    document_number: { type: Type.STRING, description: 'Numer dokumentu (pusty string jeśli to strona kontynuacji bez numeru lub sama strona z kodem QR)' },
    issue_date: { type: Type.STRING, description: 'YYYY-MM-DD (data wystawienia)' },
    delivery_date: { type: Type.STRING, description: 'YYYY-MM-DD (data dostawy/sprzedaży P_6 jeśli widnieje)' },
    is_correction: { type: Type.BOOLEAN, description: 'true jeśli faktura korygująca' },
    corrected_invoice_number: { type: Type.STRING, description: 'Numer korygowanej faktury (jeśli korekta)' },
    is_continuation: {
      type: Type.BOOLEAN,
      description: 'true jeśli strona nie zaczyna nowego dokumentu (brak własnego nagłówka i numeru nowego dokumentu), lecz jest dalszą częścią tabeli pozycji, podsumowaniem Razem, podpisami lub stroną techniczną (np. QR) z poprzedniej strony',
    },
    seller: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        nip: { type: Type.STRING },
      },
      required: ['name', 'nip'],
    },
    buyer: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        nip: { type: Type.STRING },
      },
      required: ['name', 'nip'],
    },
    target_site_hint: { type: Type.STRING },
    invoice_category: {
      type: Type.STRING,
      description: 'MATERIAL_PURCHASE (zakup/wydanie materiałów) lub SUBCONTRACTOR_SERVICE (usługa podwykonawcy/robocizna)',
    },
    ksef_id: { type: Type.STRING },
    referenced_wz_numbers: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          lp: { type: Type.INTEGER },
          raw_name: { type: Type.STRING },
          quantity: { type: Type.NUMBER },
          raw_unit: { type: Type.STRING },
          unit_price_net: { type: Type.NUMBER },
          total_net: { type: Type.NUMBER },
          vat_rate: { type: Type.INTEGER },
          semantic_profile: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING, nullable: true },
              brand_or_model: { type: Type.STRING, nullable: true },
              dimensions_normalized: { type: Type.STRING, nullable: true },
              pack_qty: { type: Type.NUMBER, nullable: true },
              pack_unit: { type: Type.STRING, nullable: true },
            },
          },
        },
        required: ['lp', 'raw_name', 'quantity', 'raw_unit'],
      },
    },
    totals: {
      type: Type.OBJECT,
      properties: {
        total_net: { type: Type.NUMBER },
        total_vat: { type: Type.NUMBER },
        total_gross: { type: Type.NUMBER },
        currency: { type: Type.STRING },
      },
    },
  },
  required: ['document_type', 'items', 'is_continuation'],
};

interface RawVisionDoc {
  document_type?: CanonicalIngestPayload['document']['type'];
  raw_document_title?: string;
  delivery_nature?: CanonicalIngestPayload['document']['delivery_nature'];
  document_number?: string;
  issue_date?: string;
  delivery_date?: string;
  is_correction?: boolean;
  corrected_invoice_number?: string;
  is_continuation?: boolean;
  seller?: { name?: string; nip?: string };
  buyer?: { name?: string; nip?: string };
  target_site_hint?: string;
  invoice_category?: CanonicalIngestPayload['document']['invoice_category'];
  ksef_id?: string;
  referenced_wz_numbers?: unknown[];
  items?: Array<{
    lp?: number;
    raw_name?: string;
    quantity?: number;
    raw_unit?: string;
    unit_price_net?: number | null;
    total_net?: number | null;
    vat_rate?: number | null;
    semantic_profile?: ItemSemanticProfile | null;
  }>;
  totals?: { total_net?: number | null; total_vat?: number | null; total_gross?: number | null; currency?: string };
}

function cleanSemanticProfile(sp?: ItemSemanticProfile | null): ItemSemanticProfile | undefined {
  if (!sp || typeof sp !== 'object') return undefined;
  const out: ItemSemanticProfile = {};
  if (sp.category && String(sp.category).trim()) out.category = String(sp.category).trim();
  if (sp.brand_or_model && String(sp.brand_or_model).trim()) out.brand_or_model = String(sp.brand_or_model).trim();
  if (sp.dimensions_normalized && String(sp.dimensions_normalized).trim()) {
    out.dimensions_normalized = String(sp.dimensions_normalized).trim();
  }
  if (typeof sp.pack_qty === 'number' && Number.isFinite(sp.pack_qty) && sp.pack_qty > 0) {
    out.pack_qty = sp.pack_qty;
  }
  if (sp.pack_unit && String(sp.pack_unit).trim()) out.pack_unit = String(sp.pack_unit).trim();
  return Object.keys(out).length > 0 ? out : undefined;
}

function mapRawToCanonical(
  rawJson: RawVisionDoc,
  executionTimeMs: number,
  costUsd: number,
  options?: VisionOptions
): CanonicalIngestPayload {
  return {
    meta: {
      ingest_id: `ING-VISION-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      source_type: 'SCAN_VISION',
      processed_by_agent: 'Agent-Vision',
      fallback_occurred: Boolean(options?.fallbackFrom),
      fallback_reason: options?.fallbackReason,
      cost_usd: Math.round(costUsd * 100000) / 100000,
      confidence_score: 0.9,
      execution_time_ms: executionTimeMs,
    },
    document: {
      type: (rawJson.document_type || 'WZ') as CanonicalIngestPayload['document']['type'],
      number: rawJson.document_number ? String(rawJson.document_number).trim() || null : null,
      issue_date: rawJson.issue_date || null,
      delivery_date: rawJson.delivery_date ? String(rawJson.delivery_date).trim() || null : null,
      is_correction: Boolean(rawJson.is_correction || rawJson.document_type === 'FAKTURA_KORYGUJACA'),
      corrected_invoice_number: rawJson.corrected_invoice_number ? String(rawJson.corrected_invoice_number).trim() || null : null,
      is_continuation: Boolean(rawJson.is_continuation),
      seller: {
        name: rawJson.seller?.name ? String(rawJson.seller.name).trim() || null : null,
        nip: rawJson.seller?.nip?.replace(/\D/g, '') || null,
      },
      buyer: {
        name: rawJson.buyer?.name ? String(rawJson.buyer.name).trim() || null : null,
        nip: rawJson.buyer?.nip?.replace(/\D/g, '') || null,
      },
      target_site_hint: rawJson.target_site_hint ? String(rawJson.target_site_hint).trim() || null : null,
      site_hint_source: rawJson.target_site_hint ? 'DOCUMENT_TEXT' : null,
      invoice_category: rawJson.invoice_category || 'MATERIAL_PURCHASE',
      raw_document_title: rawJson.raw_document_title ? String(rawJson.raw_document_title).trim() || null : null,
      delivery_nature: rawJson.delivery_nature === 'PRE_INVOICE_RESERVATION_OR_ORDER'
        ? 'PRE_INVOICE_RESERVATION_OR_ORDER'
        : rawJson.delivery_nature === 'STANDARD_RELEASE'
        ? 'STANDARD_RELEASE'
        : /rezerwacj|zam[oó]wien|specyfikacj|proform|ro[\s/\-]?wz/i.test(
            `${rawJson.raw_document_title || ''} ${rawJson.document_number || ''}`
          )
        ? 'PRE_INVOICE_RESERVATION_OR_ORDER'
        : 'STANDARD_RELEASE',
      ksef_id: rawJson.ksef_id ? String(rawJson.ksef_id).trim() || null : null,
      referenced_wz_numbers: Array.isArray(rawJson.referenced_wz_numbers)
        ? rawJson.referenced_wz_numbers.map((s) => String(s).trim()).filter(Boolean)
        : [],
    },
    items: (rawJson.items || []).map((it, idx: number) => {
      const sp = cleanSemanticProfile(it.semantic_profile);
      return {
        lp: it.lp || idx + 1,
        raw_name: it.raw_name || `Pozycja ${idx + 1}`,
        quantity: it.quantity || 0,
        raw_unit: it.raw_unit || 'szt',
        unit_price_net: it.unit_price_net ?? null,
        total_net: it.total_net ?? null,
        vat_rate: it.vat_rate ?? null,
        ...(sp ? { semantic_profile: sp } : {}),
      };
    }),
    totals: {
      total_net: rawJson.totals?.total_net ?? null,
      total_vat: rawJson.totals?.total_vat ?? null,
      total_gross: rawJson.totals?.total_gross ?? null,
      currency: (rawJson.totals?.currency || 'PLN') as 'PLN' | 'EUR',
    },
  };
}

export class VisionWorkerAgent {
  static async processMulti(
    buffer: Buffer,
    fileName: string,
    mimeType?: string,
    options?: VisionOptions
  ): Promise<CanonicalIngestPayload[]> {
    const startTime = performance.now();
    const base64Data = buffer.toString('base64');

    const effectiveMime = (
      mimeType === 'application/pdf' ||
      mimeType?.startsWith('image/')
    ) ? mimeType : (fileName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

    const prompt = `Jesteś wyspecjalizowanym Agentem Wizyjnym OCR w systemie budowlanym PESAM.
Odczytaj dokument(y) z przekazanego obrazu/PDF.

KLASYFIKACJA WYŁĄCZNIE PO TREŚCI WEWNĄTRZ DOKUMENTU (ZERO SUGEROWANIA SIĘ NAZWĄ PLIKU):
- NIGDY nie zgaduj typu dokumentu z nazwy pliku — liczy się wyłącznie to, co jest wydrukowane w środku.
- Jeśli dokument NIE jest oficjalną Fakturą VAT ani paragonem fiskalnym, lecz zawiera Sprzedawcę, Nabywcę/Odbiorcę oraz listę wydanych, zarezerwowanych lub zamówionych pozycji materiałowych (niezależnie od nietypowego tytułu w nagłówku: np. "Rezerwacja Odbiorcy", "Zamówienie klienta", "Specyfikacja wydania", "Kwit magazynowy", "Dokument dostawy", "Wydanie zewnętrzne"), zawsze ustaw document_type: "WZ", wpisz dokładny odczytany tytuł do raw_document_title, a jeśli z treści wynika że to rezerwacja/zamówienie/specyfikacja przed ostateczną fakturą — ustaw delivery_nature: "PRE_INVOICE_RESERVATION_OR_ORDER" (w przeciwnym razie "STANDARD_RELEASE").

WAŻNA ZASADA DLA WIELOSTRONICOWYCH PDF:
- Jeśli na kolejnych stronach znajdują się ODDZIELNE dokumenty o różnych numerach (np. strona 1 to WZP/1674/2026/D, strona 2 to WZP/1662/2026/D), zwróć KAŻDY oddzielny dokument jako osobny obiekt w tablicy "documents".
- Jeśli jeden dokument zajmuje kilka stron (ten sam numer dokumentu), połącz jego pozycje w jeden obiekt.
- is_continuation: ustaw true, jeśli strona NIE zaczyna nowego dokumentu (brak własnego nagłówka i numeru nowego dokumentu), lecz jest dalszą częścią tabeli pozycji, podsumowaniem „Razem”, podpisami lub stroną techniczną (np. sam kod QR KSeF). Na stronie kontynuacji bez tabeli ustaw items: [] oraz document_number: "".
- Jeśli na stronie kontynuacji brak nazwy sprzedawcy lub nabywcy, NIE zgaduj ich — zwróć pusty ciąg/null.

ŻELAZNA ZASADA TORU RAW (KATEGORYCZNY ZAKAZ PRZELICZANIA W LOCIE!):
- Pola "quantity", "raw_unit", "unit_price_net", "total_net" MUSZĄ odpowiadać DOKŁADNIE liczbom i jednostkom wydrukowanym w kolumnach tabeli na dokumencie!
- NIGDY nie mnoż ani nie dziel ilości przez liczbę sztuk w opakowaniu! Przykład: jeśli na dokumencie jest nazwa "Wkręty 4,8x35 op. 200 szt.", ilość "1", j.m. "op.", cena netto "45.00", wartość netto "45.00" — ZAWSZE zwróć quantity: 1, raw_unit: "op.", unit_price_net: 45.00, total_net: 45.00 (a informację o 200 szt. wpisz WYŁĄCZNIE do semantic_profile.pack_qty: 200, pack_unit: "szt")!
- Sprawdź wzrokowo w każdym wierszu czy quantity * unit_price_net ≈ total_net (jeśli jest rabat wierszowy, odczytaj cenę po rabacie z tabeli).

ELASTYCZNY PROFIL SEMANTYCZNY (semantic_profile — rozumienie przedmiotu):
- Dla każdej pozycji wypełnij "semantic_profile" na podstawie pełnego kontekstu przedmiotu z obrazu:
  * category: krótki typ wyrobu (np. "paca", "kolek_rozporowy", "wkret", "plyta_osb", "wkladka_zamka", "rura", "zaprawa")
  * brand_or_model: marka/seria jeśli podano (np. "Fischer SX", "Stalco", "Atlas Plus"), inaczej null
  * dimensions_normalized: zinterpretuj zapis wymiarów zgodnie z naturą przedmiotu (np. "1000:1000" na płycie/kratce -> "1000x1000 mm", "100:100" -> "100x100 mm", "fi 12" -> "Ø12 mm", "10x100" na kołku -> "Ø10x100 mm", "30/30" na wkładce -> "30/30 mm", "25kg" -> "25 kg")
  * pack_qty / pack_unit: jeśli nazwa podaje liczbę sztuk/kg/m2 w opakowaniu (np. "op. 200 szt" -> pack_qty: 200, pack_unit: "szt")

POZOSTAŁE ZASADY:
- Liczby: separator dziesiętny to kropka. NIP: same cyfry bez kresek.
- target_site_hint: szukaj nazwy budowy/miejsca dostawy oraz dopisków ręcznych długopisem, pieczątek i krótkich kodów (np. "TC", "RYGLICE", "Kielce", "MAGAZYN") w polach "Komentarz", "Dodatkowy opis", "Uwagi", "Miejsce dostawy", "Budowa" lub na marginesach dokumentu.
- referenced_wz_numbers: dla faktury wyciągnij WSZYSTKIE numery WZ (np. z "Lista dokumentów WZ", "Dotyczy WZ").
- invoice_category: "MATERIAL_PURCHASE" (materiały/towary) lub "SUBCONTRACTOR_SERVICE" (usługi/robocizna).${
      options?.vendorRulesContext
        ? `\n\nDODATKOWE REGUŁY DOSTAWCÓW OD BIURA:\n${options.vendorRulesContext}`
        : ''
    }`;

    const response = await generateContentWithRetry(
      ai,
      {
        model: AI_MODELS.VISION_PRIMARY,
        contents: [{
          role: 'user',
          parts: [
            { text: prompt },
            { inlineData: { mimeType: effectiveMime, data: base64Data } },
          ],
        }],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              documents: {
                type: Type.ARRAY,
                items: SINGLE_DOC_SCHEMA,
              },
            },
            required: ['documents'],
          },
        },
      },
      {
        label: `Vision:${fileName}`,
        fallbackModels: [AI_MODELS.VISION_FALLBACK],
      }
    );

    let docsRaw: RawVisionDoc[] = [];
    try {
      const parsed = JSON.parse(response.text || '{}');
      docsRaw = Array.isArray(parsed.documents) ? parsed.documents : [];
    } catch {
      docsRaw = [];
    }

    const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;
    const totalCostUsd = Math.max(0.001, (buffer.length / 1024) * 0.00001);
    const perDocCost = docsRaw.length > 0 ? totalCostUsd / docsRaw.length : totalCostUsd;

    if (docsRaw.length === 0) {
      return [mapRawToCanonical({}, executionTimeMs, totalCostUsd, options)];
    }

    const mappedDocs = docsRaw.map(rawDoc =>
      mapRawToCanonical(rawDoc, executionTimeMs, perDocCost, options)
    );
    return Promise.all(mappedDocs.map(doc => correctOcrItemNames(doc)));
  }

  static async process(
    buffer: Buffer,
    fileName: string,
    mimeType?: string,
    options?: VisionOptions
  ): Promise<CanonicalIngestPayload> {
    const docs = await this.processMulti(buffer, fileName, mimeType, options);
    return docs[0];
  }
}
