// src/lib/biuro/ingestion/workers/fast-path.agent.ts
//
// Agent Szybki (Digital Fast Path)
// Dla plików PDF z cyfrową warstwą tekstu (np. eksport z Comarch Optima).
// Deterministyczna ekstrakcja tekstu (0 zł) + lekka strukturyzacja tabeli z korektą polskich znaków.

import { GoogleGenAI, Type } from '@google/genai';
import { extractFullTextFromPdf, sanitizePolishErpArtifacts } from '@/lib/pdf/pdf-fast-extractor';
import { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
  location: 'global'
});

export class FastPathWorkerAgent {
  static async process(
    buffer: Buffer,
    fileName: string,
    vendorRulesContext?: string
  ): Promise<CanonicalIngestPayload> {
    const startTime = performance.now();

    // 1. Ekstrakcja pełnego tekstu z PDF za pomocą silnika unpdf (koszt: 0 zł)
    const { fullText } = await extractFullTextFromPdf(buffer);

    // 2. Strukturyzacja tabeli za pomocą modelu text-only (Gemini Flash)
    const prompt = `Jesteś Agentem Fast-Path w systemie budowlanym PESAM. Poniżej znajduje się tekst wyekstrahowany z cyfrowego dokumentu handlowego/magazynowego.
Twoim zadaniem jest zamienić ten tekst w zunifikowaną strukturę JSON wyłącznie na podstawie treści w środku dokumentu (ignoruj dziwne tytuły czy nazwy plików).
Jeśli dokument NIE jest fakturą VAT, ale dokumentuje wydanie, rezerwację, zamówienie lub specyfikację towarów (np. "Rezerwacja Odbiorcy", "Zamówienie", "Specyfikacja wydania", "Wydanie zewnętrzne"), ustaw document_type: "WZ", zapisz dokładny tytuł w raw_document_title oraz delivery_nature: "PRE_INVOICE_RESERVATION_OR_ORDER" (dla rezerwacji/zamówień/specyfikacji) lub "STANDARD_RELEASE" (dla klasycznej WZ).

KRYTYCZNA ZASADA KOREKTY POLSKICH ZNAKÓW I SŁOWNIKA:
- W tekście wyciągniętym z PDF niektóre polskie znaki mogły zostać uszkodzone przez błędy kodowania czcionek ERP (np. '!' zamiast 'Ł/ł', '$' zamiast 'Ś/ś', '#' zamiast 'Ą/ą', '1' zamiast 'Ł', 'D BICA' zamiast 'DĘBICA', 'PE ! KA' zamiast 'SPÓŁKA', 'P!YTA' zamiast 'PŁYTA', 'BORAMAX $ MA' zamiast 'BORAMAX TAŚMA', 'KLIMAS ! KI' zamiast 'KLIMAS KOŁKI', 'WIE 1 O' zamiast 'WIERTŁO').
- ZAWSZE zwróć poprawne, profesjonalne, gramatycznie czyste polskie nazwy firm i produktów!
  Np. Sprzedawca: "PRZEDSIĘBIORSTWO HANDLOWO USŁUGOWE CMB DĘBICA SP. Z O.O."
  Np. Nabywca: "PESAM SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ SPÓŁKA KOMANDYTOWA"
  Np. Pozycje: "PŁYTA OSB-3 10/1250/2500", "BORAMAX TAŚMA WZMACNIANA DWUSTRONNA 25M", "KLIMAS KOŁKI DO WBIJANIA W-SM 6X40 OPAK.50SZT", "SCHMITH WIERTŁO SDS MESSERSCHMITH/ T5X160".

WAŻNE ZASADY PARSOWANIA TABELI:
- W tekście z PDF kolumny mogą być przestawione ze względu na bloki PDF.
- Dokładnie powiąż: Lp, Nazwę towaru, Ilość, Jednostkę (szt, opak, mb), Cenę netto i Wartość netto (ilość * cena).
- Wyciągnij WSZYSTKIE pozycje tabeli. Zwróć szczególną uwagę na sumę nagłówka dokumentu (Suma netto i brutto na dole). Suma wartości netto wszystkich pozycji MUSI być równa sumie netto dokumentu!
- NIP: same cyfry bez kresek (np. "8722410651").
- Liczby: separator dziesiętny to kropka.
- target_site_hint: szukaj w polach "Komentarz", "Dodatkowy opis", "Treść informacji", "Uwagi", "Opis", "Budowa", "Miejsce dostawy", "Plac budowy" (np. "MAGAZYN", "TUCHÓW", "RYGLICE", "TC", "Kielce Przychodnia").
- is_continuation: ustaw true, jeśli strona NIE zaczyna nowego dokumentu (brak własnego nagłówka i numeru nowego dokumentu), lecz jest dalszą częścią tabeli pozycji, podsumowaniem „Razem” lub podpisami z poprzedniej strony. Jeśli na stronie nie ma nazwy sprzedawcy/nabywcy, zwróć null/pusty ciąg (NIE zgaduj nazwy firmy).
- Jeśli dokument jest FAKTURĄ lub WZ:
  * invoice_category: sklasyfikuj jako "MATERIAL_PURCHASE" (zakup/wydanie materiałów lub towarów budowlanych, np. płyty, profile, papa, wkręty, beton) LUB "SUBCONTRACTOR_SERVICE" (usługa podwykonawcy, robocizna, montaż, instalacje, prace ziemne, najem sprzętu/rusztowań, transport — bez fizycznych pozycji materiałowych).
- Jeśli dokument jest FAKTURĄ:
  * ksef_id: wyciągnij "Numer KSeF" jeśli jest w tekście (np. "8722410651-20261117-663B2940000B-1A").
  * referenced_wz_numbers: wyciągnij WSZYSTKIE numery dokumentów WZ wskazane na fakturze (np. z sekcji "Lista dokumentów WZ:", "Dotyczy WZ", np. ["WZT/330/11/2026/DE", "WZT/678/11/2026/DE", "WZT/822/11/2026/DE"]). Jeśli brak, zwróć pustą tablicę [].
${vendorRulesContext ? `\nDODATKOWE REGUŁY DOSTAWCÓW OD BIURA (uwzględnij jeśli pasują do sprzedawcy):\n${vendorRulesContext}\n` : ''}
TEKST DOKUMENTU:
---
${fullText.slice(0, 15000)}
---`;

    const response = await generateContentWithRetry(
      ai,
      {
        model: 'gemini-2.5-flash',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              document_type: { type: Type.STRING, description: 'WZ (również rezerwacja/zamówienie/specyfikacja wydania), FAKTURA, FAKTURA_KORYGUJACA, NOTATKA_KIEROWCY lub NIEZNANY' },
              raw_document_title: { type: Type.STRING, description: 'Dokładny tytuł odczytany z wnętrza dokumentu' },
              delivery_nature: { type: Type.STRING, description: 'STANDARD_RELEASE lub PRE_INVOICE_RESERVATION_OR_ORDER' },
              document_number: { type: Type.STRING, description: 'Numer dokumentu np. WZT/963/11/2026/DE (pusty jeśli strona kontynuacji bez numeru)' },
              issue_date: { type: Type.STRING, description: 'YYYY-MM-DD (data wystawienia)' },
              delivery_date: { type: Type.STRING, description: 'YYYY-MM-DD (data dostawy/sprzedaży P_6 jeśli widnieje na dokumencie, inaczej pusty/null)' },
              is_correction: { type: Type.BOOLEAN, description: 'true jeśli dokument jest fakturą korygującą / korektą' },
              corrected_invoice_number: { type: Type.STRING, description: 'Numer faktury korygowanej (jeśli to faktura korygująca)' },
              is_continuation: {
                type: Type.BOOLEAN,
                description: 'true jeśli strona nie zaczyna nowego dokumentu (brak własnego nagłówka i numeru nowego dokumentu), lecz jest dalszą częścią tabeli pozycji, podsumowaniem Razem lub podpisami z poprzedniej strony'
              },
              seller: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                nip: { type: Type.STRING }
              },
              required: ['name', 'nip']
            },
            buyer: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                nip: { type: Type.STRING }
              },
              required: ['name', 'nip']
            },
            target_site_hint: { type: Type.STRING },
            invoice_category: {
              type: Type.STRING,
              description: 'Dla faktury: MATERIAL_PURCHASE (zakup materiałów) lub SUBCONTRACTOR_SERVICE (usługa podwykonawcy/robocizna/najem)'
            },
            ksef_id: { type: Type.STRING },
            referenced_wz_numbers: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Lista numerów WZ powiązanych z fakturą (np. z sekcji Lista dokumentów WZ)'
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
                  vat_rate: { type: Type.INTEGER }
                },
                required: ['lp', 'raw_name', 'quantity', 'raw_unit']
              }
            },
            totals: {
              type: Type.OBJECT,
              properties: {
                total_net: { type: Type.NUMBER },
                total_vat: { type: Type.NUMBER },
                total_gross: { type: Type.NUMBER },
                currency: { type: Type.STRING }
              }
            }
          },
          required: ['document_type', 'items', 'is_continuation']
        }
      }
    },
    { label: `FastPath:${fileName}` }
  );

    interface RawFastPathDoc {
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
      items?: Array<{ lp?: number; raw_name?: string; quantity?: number; raw_unit?: string; unit_price_net?: number | null; total_net?: number | null; vat_rate?: number | null }>;
      totals?: { total_net?: number | null; total_vat?: number | null; total_gross?: number | null; currency?: string };
    }
    let rawJson: RawFastPathDoc = {};
    try {
      rawJson = JSON.parse(response.text || '{}');
    } catch {
      rawJson = {};
    }

    const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;
    const inputTokens = Math.ceil(fullText.length / 4);
    const costUsd = (inputTokens / 1_000_000) * 0.075 * 0.25;

    return {
      meta: {
        ingest_id: `ING-FAST-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestamp: new Date().toISOString(),
        source_type: 'PDF_DIGITAL',
        processed_by_agent: 'Agent-FastPath',
        fallback_occurred: false,
        cost_usd: Math.round(costUsd * 100000) / 100000,
        confidence_score: 0.98,
        execution_time_ms: executionTimeMs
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
          name: rawJson.seller?.name ? sanitizePolishErpArtifacts(String(rawJson.seller.name).trim()) || null : null,
          nip: rawJson.seller?.nip?.replace(/\D/g, '') || null
        },
        buyer: {
          name: rawJson.buyer?.name ? sanitizePolishErpArtifacts(String(rawJson.buyer.name).trim()) || null : null,
          nip: rawJson.buyer?.nip?.replace(/\D/g, '') || null
        },
        target_site_hint: rawJson.target_site_hint ? String(rawJson.target_site_hint).trim() || null : null,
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
        ksef_id: rawJson.ksef_id || null,
        referenced_wz_numbers: Array.isArray(rawJson.referenced_wz_numbers)
          ? rawJson.referenced_wz_numbers.map((s) => String(s).trim()).filter(Boolean)
          : [],
      },
      items: (rawJson.items || []).map((it, idx: number) => ({
        lp: it.lp || idx + 1,
        raw_name: sanitizePolishErpArtifacts(it.raw_name || `Pozycja ${idx + 1}`),
        quantity: it.quantity || 0,
        raw_unit: it.raw_unit || 'szt',
        unit_price_net: it.unit_price_net ?? null,
        total_net: it.total_net ?? null,
        vat_rate: it.vat_rate ?? null
      })),
      totals: {
        total_net: rawJson.totals?.total_net ?? null,
        total_vat: rawJson.totals?.total_vat ?? null,
        total_gross: rawJson.totals?.total_gross ?? null,
        currency: (rawJson.totals?.currency || 'PLN') as 'PLN' | 'EUR'
      }
    };
  }
}
