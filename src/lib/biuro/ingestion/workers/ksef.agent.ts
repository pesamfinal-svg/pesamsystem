// src/lib/biuro/ingestion/workers/ksef.agent.ts
//
// Agent KSeF (Strukturalny — FA(2) / FA(3) XML + JSON)
// Deterministyczny, bez halucynacji AI, koszt: 0 zł, czas: ~5 ms.
// Poprawnie odczytuje:
// - oficjalną listę dokumentów WZ z `Fa.WZ` oraz z opisów dodatkowych
// - opis/nazwę budowy z `Fa.DodatkowyOpis`, `Podmiot3` (miejsce dostawy/odbiorca) i `Stopka.Informacje.StopkaFaktury`
//   (NIE z `P_19`, które w schemacie KSeF jest znacznikiem zwolnienia z VAT!)
// - wszystkie stawki VAT (`P_13_1`..`P_13_11`, `P_14_1`..`P_14_5`) oraz faktury brutto (`P_9B`/`P_11A`) i rabaty (`P_10`).

import { XMLParser } from 'fast-xml-parser';
import { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';

function toArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function parseNum(val: unknown): number | null {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'string') {
    const cleaned = val.replace(/\s+/g, '').replace(',', '.');
    if (!cleaned) return null;
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function extractWzNumbersFromText(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/\b(?:WZT?|WZP|WZ)[/\-][A-Z0-9/\-]{2,30}\b/gi) || [];
  return Array.from(new Set(matches.map(m => m.trim())));
}

function extractSiteHintAndWzFromKsefXml(
  root: Record<string, any>,
  fa: Record<string, any>
): {
  siteHint: string | null;
  siteHintSource: CanonicalIngestPayload['document']['site_hint_source'];
  wzNumbers: string[];
} {
  const wzSet = new Set<string>();

  // 1. Oficjalny węzeł Fa.WZ (FA(2) / FA(3))
  for (const wzNode of toArray(fa.WZ)) {
    const str = typeof wzNode === 'string' || typeof wzNode === 'number' ? String(wzNode).trim() : '';
    if (str) wzSet.add(str);
  }
  // Również WarunkiTransakcji.Zamowienia / Umowy
  for (const zam of toArray(fa.WarunkiTransakcji?.Zamowienia)) {
    if (zam?.NrZamowienia) {
      for (const found of extractWzNumbersFromText(String(zam.NrZamowienia))) wzSet.add(found);
    }
  }

  // 2. Zbierz potencjalne opisy budowy z oficjalnych miejsc w KSeF
  const dodatkowyOpisList = toArray(fa.DodatkowyOpis);
  const prioritySiteValues: string[] = [];
  const fallbackOpisValues: string[] = [];

  for (const entry of dodatkowyOpisList) {
    const klucz = String(entry?.Klucz || '').trim();
    const wartosc = String(entry?.Wartosc || '').trim();
    if (!wartosc) continue;

    for (const wz of extractWzNumbersFromText(`${klucz} ${wartosc}`)) {
      wzSet.add(wz);
    }

    if (/(BUDOW|MIEJSCE\s*DOSTAW|OBIEKT|PLAC|INWESTYCJ|PROJEKT|KOMENTARZ|UWAGI|OPIS|DOTYCZY|ODBIOR)/i.test(klucz)) {
      prioritySiteValues.push(wartosc);
    } else if (!/^(WZ|NR\s*WZ|TERMIN|KONTO|BANK|TEL|EMAIL)/i.test(klucz)) {
      fallbackOpisValues.push(wartosc);
    }
  }

  if (prioritySiteValues.length > 0) {
    return {
      siteHint: prioritySiteValues.join(' | ').slice(0, 220),
      siteHintSource: 'KSEF_DODATKOWY_OPIS',
      wzNumbers: Array.from(wzSet),
    };
  }

  // 3. Podmiot3 (Odbiorca / Miejsce dostawy, np. Rola = 2 Odbiorca lub 10 Inny)
  const podmiot3List = toArray(root.Podmiot3);
  for (const p3 of podmiot3List) {
    const nazwa = String(p3?.DaneIdentyfikacyjne?.Nazwa || p3?.DaneIdentyfikacyjne?.PelnaNazwa || '').trim();
    const adres1 = String(p3?.Adres?.AdresL1 || '').trim();
    const adres2 = String(p3?.Adres?.AdresL2 || '').trim();
    const combined = [nazwa, adres1, adres2].filter(Boolean).join(', ');
    if (combined) {
      return {
        siteHint: combined.slice(0, 220),
        siteHintSource: 'KSEF_PODMIOT3',
        wzNumbers: Array.from(wzSet),
      };
    }
  }

  // 4. Stopka.Informacje.StopkaFaktury
  const stopkaInfos = toArray(root.Stopka?.Informacje);
  const stopkaTexts: string[] = [];
  for (const inf of stopkaInfos) {
    const txt = String(inf?.StopkaFaktury || '').trim();
    if (!txt) continue;
    for (const wz of extractWzNumbersFromText(txt)) wzSet.add(wz);
    stopkaTexts.push(txt);
  }
  if (stopkaTexts.length > 0) {
    return {
      siteHint: stopkaTexts.join(' | ').slice(0, 220),
      siteHintSource: 'KSEF_STOPKA',
      wzNumbers: Array.from(wzSet),
    };
  }

  if (fallbackOpisValues.length > 0) {
    return {
      siteHint: fallbackOpisValues.join(' | ').slice(0, 220),
      siteHintSource: 'KSEF_DODATKOWY_OPIS',
      wzNumbers: Array.from(wzSet),
    };
  }

  return {
    siteHint: null,
    siteHintSource: null,
    wzNumbers: Array.from(wzSet),
  };
}

export class KsefWorkerAgent {
  static async process(buffer: Buffer, fileName: string): Promise<CanonicalIngestPayload> {
    const startTime = performance.now();
    const rawContent = buffer.toString('utf-8').trim();

    // ── OBSŁUGA JSON (Format KSeF API / Canonical Payload) ──
    if (rawContent.startsWith('{')) {
      try {
        const json = JSON.parse(rawContent);
        const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;

        if (json.document && json.items) {
          return {
            meta: {
              ingest_id: json.meta?.ingest_id || `ING-JSON-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              timestamp: json.meta?.timestamp || new Date().toISOString(),
              source_type: json.meta?.source_type || 'KSEF_JSON',
              processed_by_agent: 'Agent-KSeF',
              fallback_occurred: false,
              cost_usd: 0.0,
              confidence_score: 1.0,
              execution_time_ms: executionTimeMs,
            },
            document: {
              type: json.document.type || 'WZ',
              number: json.document.number || fileName,
              issue_date: json.document.issue_date || null,
              delivery_date: json.document.delivery_date || null,
              is_correction: Boolean(json.document.is_correction || json.document.type === 'FAKTURA_KORYGUJACA'),
              corrected_invoice_number: json.document.corrected_invoice_number || null,
              seller: {
                name: json.document.seller?.name || null,
                nip: json.document.seller?.nip?.replace(/\D/g, '') || null,
              },
              buyer: {
                name: json.document.buyer?.name || null,
                nip: json.document.buyer?.nip?.replace(/\D/g, '') || null,
              },
              target_site_hint: json.document.target_site_hint || null,
              site_hint_source: json.document.site_hint_source || (json.document.target_site_hint ? 'KSEF_DODATKOWY_OPIS' : null),
              ksef_id: json.document.ksef_id || null,
              referenced_wz_numbers: Array.isArray(json.document.referenced_wz_numbers)
                ? json.document.referenced_wz_numbers.map((s: unknown) => String(s).trim()).filter(Boolean)
                : [],
              invoice_category: json.document.invoice_category || undefined,
            },
            items: (json.items || []).map(
              (
                it: {
                  lp?: number;
                  raw_name?: string;
                  name?: string;
                  quantity?: number | string;
                  raw_unit?: string;
                  unit?: string;
                  unit_price_net?: number | null;
                  total_net?: number | null;
                  vat_rate?: number | null;
                },
                index: number
              ) => ({
                lp: it.lp || index + 1,
                raw_name: it.raw_name || it.name || `Pozycja ${index + 1}`,
                quantity: typeof it.quantity === 'number' ? it.quantity : parseFloat(String(it.quantity || 1)),
                raw_unit: it.raw_unit || it.unit || 'szt',
                unit_price_net: it.unit_price_net ?? null,
                total_net: it.total_net ?? null,
                vat_rate: it.vat_rate ?? null,
              })
            ),
            totals: {
              total_net: json.totals?.total_net ?? null,
              total_vat: json.totals?.total_vat ?? null,
              total_gross: json.totals?.total_gross ?? null,
              currency: (json.totals?.currency || 'PLN') as 'PLN' | 'EUR',
            },
          };
        }
      } catch (e) {
        console.warn('[KsefWorkerAgent] Nie udało się sparsować jako JSON, próba XML...', e);
      }
    }

    // ── OBSŁUGA XML KSeF (FA(2) / FA(3)) ──
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      trimValues: true,
      parseTagValue: false, // zachowaj stringi aby nie ucinać zer wiodących w NIP / kodach
    });

    const parsed = parser.parse(rawContent) as Record<string, any>;
    const root = parsed.Faktura || parsed['ns2:Faktura'] || parsed['crd:Faktura'] || parsed['tns:Faktura'] || parsed;
    const podmiot1 = root.Podmiot1?.DaneIdentyfikacyjne || {};
    const podmiot2 = root.Podmiot2?.DaneIdentyfikacyjne || {};
    const fa = root.Fa || {};

    const wierszeArray = toArray<Record<string, any>>(fa.FaWiersz);

    const items = wierszeArray.map((w, index) => {
      const quantity = parseNum(w.P_8B) ?? 1;
      const vatRateStr = String(w.P_12 ?? '23').replace('%', '').trim().toLowerCase();
      const vatRate =
        vatRateStr === 'zw' || vatRateStr === 'np' || vatRateStr === 'oo'
          ? 0
          : Number.isNaN(parseInt(vatRateStr, 10))
          ? 23
          : parseInt(vatRateStr, 10);
      const vatFactor = 1 + vatRate / 100;

      // Obsługa netto (P_9A / P_11) oraz faktur liczonych od brutto (P_9B / P_11A) + upust wiersza (P_10)
      let unitPriceNet = parseNum(w.P_9A);
      let totalNet = parseNum(w.P_11);
      const unitPriceGross = parseNum(w.P_9B);
      const totalGrossLine = parseNum(w.P_11A);
      const lineDiscount = parseNum(w.P_10);

      if (totalNet === null && totalGrossLine !== null) {
        totalNet = round2(totalGrossLine / vatFactor);
      }
      if (unitPriceNet === null && unitPriceGross !== null) {
        unitPriceNet = round2(unitPriceGross / vatFactor);
      }
      if (lineDiscount !== null && lineDiscount > 0 && unitPriceNet !== null && totalNet !== null) {
        // Jeśli totalNet jest już po rabacie, wylicz efektywną cenę jednostkową netto po rabacie
        const expectedBeforeDisc = round2(quantity * unitPriceNet);
        if (Math.abs(expectedBeforeDisc - totalNet) > 0.05 && quantity > 0) {
          unitPriceNet = round2(totalNet / quantity);
        }
      }
      if (unitPriceNet === null && totalNet !== null && quantity > 0) {
        unitPriceNet = round2(totalNet / quantity);
      }
      if (totalNet === null && unitPriceNet !== null) {
        totalNet = round2(quantity * unitPriceNet);
      }

      const lpNum = Number(w.NrWierszaFa) || index + 1;
      const rawGtin = String(w.GTIN || w.UU_ID || '').trim() || null;
      const rawPkwiu = String(w.PKWiU || '').trim() || null;

      return {
        lp: lpNum,
        raw_name: String(w.P_7 || `Pozycja ${index + 1}`).trim(),
        quantity,
        raw_unit: String(w.P_8A || 'szt').trim(),
        unit_price_net: unitPriceNet,
        total_net: totalNet,
        vat_rate: vatRate,
        ...(rawGtin ? { gtin: rawGtin } : {}),
        ...(rawPkwiu ? { pkwiu: rawPkwiu } : {}),
      };
    });

    // Sumowanie wszystkich stawek netto i VAT w KSeF (23%, 8%, 5%, 0%, zw, itp.)
    const netFields = [
      'P_13_1', 'P_13_2', 'P_13_3', 'P_13_4', 'P_13_5',
      'P_13_6_1', 'P_13_6_2', 'P_13_6_3', 'P_13_7', 'P_13_8', 'P_13_9', 'P_13_10', 'P_13_11',
    ];
    const vatFields = ['P_14_1', 'P_14_2', 'P_14_3', 'P_14_4', 'P_14_5'];

    let summedNet = 0;
    let hasAnyNetField = false;
    for (const f of netFields) {
      const v = parseNum(fa[f]);
      if (v !== null) {
        summedNet += v;
        hasAnyNetField = true;
      }
    }

    let summedVat = 0;
    let hasAnyVatField = false;
    for (const f of vatFields) {
      const v = parseNum(fa[f]);
      if (v !== null) {
        summedVat += v;
        hasAnyVatField = true;
      }
    }

    const totalGross = parseNum(fa.P_15);
    const totalNet = hasAnyNetField
      ? round2(summedNet)
      : items.length > 0
      ? round2(items.reduce((s, it) => s + (it.total_net || 0), 0))
      : null;
    const totalVat = hasAnyVatField
      ? round2(summedVat)
      : totalGross !== null && totalNet !== null
      ? round2(totalGross - totalNet)
      : null;

    const { siteHint, siteHintSource, wzNumbers } = extractSiteHintAndWzFromKsefXml(root, fa);

    // Wyciągnij deterministyczne sygnały płatności z węzła Fa.Platnosc
    const platnosc = fa.Platnosc || {};
    const formaPlatnosci = String(platnosc.FormaPlatnosci || '').trim();
    const terminNode = toArray<Record<string, any>>(platnosc.TerminPlatnosci)[0];
    const rachunekNode = toArray<Record<string, any>>(platnosc.RachunekBankowy)[0];
    const paymentMethod: 'TRANSFER' | 'CASH' | 'CARD' | 'PAID' | 'UNKNOWN' =
      platnosc.Zaplacono === '1' || platnosc.Zaplacono === 1
        ? 'PAID'
        : formaPlatnosci === '6'
        ? 'TRANSFER'
        : formaPlatnosci === '2'
        ? 'CARD'
        : formaPlatnosci === '1'
        ? 'CASH'
        : rachunekNode?.NrRB
        ? 'TRANSFER'
        : 'UNKNOWN';
    const paymentDueText = terminNode?.Termin
      ? `Termin: ${String(terminNode.Termin).slice(0, 10)}`
      : terminNode?.TerminOpis
      ? String(terminNode.TerminOpis)
      : null;

    const ksefId =
      String(root.Naglowek?.NumerKSeF || fa.NrKSeF || root['@_ksefNumber'] || '').trim() || null;

    const corrNode = toArray<Record<string, any>>(fa.DaneFaKorygowanej)[0];
    const isCorrection =
      String(fa.RodzajFaktury || '').toUpperCase().startsWith('KOR') || Boolean(corrNode?.NrFaKorygowanej);

    const executionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;

    return {
      meta: {
        ingest_id: `ING-KSEF-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestamp: new Date().toISOString(),
        source_type: 'KSEF_XML',
        processed_by_agent: 'Agent-KSeF',
        fallback_occurred: false,
        cost_usd: 0.0,
        confidence_score: 1.0,
        execution_time_ms: executionTimeMs,
      },
      document: {
        type: (isCorrection ? 'FAKTURA_KORYGUJACA' : 'FAKTURA') as CanonicalIngestPayload['document']['type'],
        number: fa.P_2 ? String(fa.P_2).trim() : fileName,
        issue_date: fa.P_1 ? String(fa.P_1).slice(0, 10) : null,
        delivery_date: fa.P_6 ? String(fa.P_6).slice(0, 10) : null,
        is_correction: isCorrection,
        corrected_invoice_number: corrNode?.NrFaKorygowanej ? String(corrNode.NrFaKorygowanej).trim() : null,
        seller: {
          name: String(podmiot1.Nazwa || podmiot1.PelnaNazwa || podmiot1.NazwaHandlowa || '').trim() || null,
          nip: podmiot1.NIP ? String(podmiot1.NIP).replace(/\D/g, '') : null,
        },
        buyer: {
          name: String(podmiot2.Nazwa || podmiot2.PelnaNazwa || podmiot2.NazwaHandlowa || '').trim() || null,
          nip: podmiot2.NIP ? String(podmiot2.NIP).replace(/\D/g, '') : null,
        },
        target_site_hint: siteHint,
        printed_site_hint: siteHint,
        site_hint_source: siteHintSource,
        ksef_id: ksefId,
        referenced_wz_numbers: wzNumbers,
        payment_signals: {
          has_amount_due_label: totalGross !== null && totalGross > 0,
          amount_due_gross: totalGross,
          payment_method: paymentMethod,
          payment_due_text: paymentDueText,
          has_bank_account_iban: Boolean(rachunekNode?.NrRB),
          has_vat_rate_breakdown: hasAnyNetField || hasAnyVatField,
          has_fiscal_receipt_header: false,
          has_release_signatures: false,
        },
      },
      items,
      totals: {
        total_net: totalNet,
        total_vat: totalVat,
        total_gross: totalGross,
        currency: (String(fa.KodWaluty || 'PLN').trim() || 'PLN') as 'PLN' | 'EUR',
      },
    };
  }
}
