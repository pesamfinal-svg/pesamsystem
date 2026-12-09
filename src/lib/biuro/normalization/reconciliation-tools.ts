// src/lib/biuro/normalization/reconciliation-tools.ts
//
// Zestaw narzędzi Function Calling dla Autonomicznego Orkiestratora Rozliczeń:
// 1. `search_vendor_deliveries_semantic` -> używa istniejącego wz-search.ts + scoreProductNameMatch na otwartych WZ/rezerwacjach (także cross-site)
// 2. `web_search_product_identity`       -> izolowane pod-zapytanie Gemini z Google Search (np. "Diva 10x100" -> kołek rozporowy 10x100)
// 3. `run_dynamic_python_solver`         -> bezpieczny Vertex AI Python Code Execution Sandbox (pisanie własnych skryptów kombinatorycznych w locie)
// 4. `simulate_global_pairing_series`    -> deterministyczny symulator całej Serii Dopasowań (z przetasowaniem Kroku 1, kontrolą sald, FV<=WZ, rabatu >20% i podziału na budowy)
// 5. `find_driver_notes_and_vendor_hints`-> używa istniejącego findMatchingDriverNoteDetailed + wskazówek Moniki z `biuro_verified_vendors`

import { Type, type FunctionDeclaration } from '@google/genai';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import { doesWzMatchLocalQuery } from '@/lib/biuro/wz-search';
import {
  KSeFReconciler,
  scoreProductNameMatch,
  type DriverNoteCandidate,
  type KSeFInvoiceInput,
} from './ksef-reconciler';
import { DeterministicMathEngine } from './deterministic-math.engine';
import { enrichAndComputeSiteAllocations, isTransportItemName } from './site-allocation-calculator';
import type {
  KSeFMatchResult,
  KSeFMatchedDeliveryRef,
  PairingSeriesOption,
  PairingSeriesStep,
  ReconciledDelivery,
} from '@/types/biuro/reconciledDelivery.types';
import type { BiuroMatchingPolicy } from '@/types/biuro/matchingPolicy.types';
import { DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import type { VendorBillingHints } from '@/types/biuro/recoveryQueue.types';
import type { VendorCatalogItem } from '@/types/biuro/vendorCatalog.types';

const ai = getVertexAiClient();

export interface ReconciliationToolContext {
  invoiceResult: KSeFMatchResult;
  deliveries: ReconciledDelivery[];
  driverNotes: DriverNoteCandidate[];
  vendorAliases: VendorCatalogItem[];
  vendorBillingHints?: VendorBillingHints | null;
  policy: BiuroMatchingPolicy;
  /** Zbierane w trakcie pracy Agenta dowody z Google Search / Pythona oraz przetestowane serie */
  usedWebSearch: boolean;
  usedPythonSandbox: boolean;
  lastPythonStdout: string | null;
  webSearchNotes: Map<string, string>;
  validatedProposals: PairingSeriesOption[];
}

export const RECONCILIATION_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'search_vendor_deliveries_semantic',
    description:
      'Przeszukuje otwarte i częściowo rozliczone dokumenty wydań/rezerwacji/zamówień tego dostawcy (na wszystkich budowach lub na wskazanej budowie). Używa istniejącej wyszukiwarki semantycznej wz-search.ts i zwraca wolne ilości, ceny netto przed rabatem oraz tytuł dokumentu odczytany z jego wnętrza.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Opcjonalne zapytanie po nazwie towaru, wymiarach lub numerze (np. "kolek 10x100" albo "transport"). Pusty string zwraca wszystkie otwarte dokumenty dostawcy.',
        },
        only_pre_invoice_docs: {
          type: Type.BOOLEAN,
          description: 'Jeśli true, zwraca tylko dokumenty o naturze rezerwacji/zamówienia/specyfikacji wydania przed fakturą.',
        },
      },
    },
  },
  {
    name: 'web_search_product_identity',
    description:
      'Wyszukuje w Google nieznaną nazwę handlową, markę, serię lub kod katalogowy z faktury (np. "Diva 10x100", "W-SM 6x40", "FX-N 10x100"), aby ustalić jaki to dokładnie wyrób budowlany, jakie ma wymiary i pakowanie, i dopasować go semantycznie do ogólnej nazwy na WZ/rezerwacji.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        product_name: {
          type: Type.STRING,
          description: 'Dokładna nazwa pozycji z faktury do rozszyfrowania, np. "DIVA 10x100".',
        },
        extra_context: {
          type: Type.STRING,
          description: 'Opcjonalny kontekst (np. jednostka "opak", cena netto, branża budowlana).',
        },
      },
      required: ['product_name'],
    },
  },
  {
    name: 'run_dynamic_python_solver',
    description:
      'Uruchamia bezpieczny Python Code Execution Sandbox (Vertex AI), w którym możesz napisać własny algorytm (np. bipartite matching, subset-sum kwot z rabatami, przeliczniki opakowań, globalne przetasowanie między WZ z wielu budów bez odmatchowywania innych pozycji) na pełnych danych JSON faktury i otwartych wydań dostawcy.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        objective_description: {
          type: Type.STRING,
          description: 'Dokładny cel obliczeń w Pythonie (np. znajdź globalne 1-do-1 dopasowanie pozycji FV do otwartych WZ/rezerwacji minimalizujące różnicę netto przy stałym rabacie).',
        },
      },
      required: ['objective_description'],
    },
  },
  {
    name: 'find_driver_notes_and_vendor_hints',
    description:
      'Pobiera miękkie wskazówki Moniki o tym kontrahencie (z pierwszego zatwierdzenia) oraz przeszukuje niepowiązane meldunki kierowców (przydatne przy osobnych fakturach za transport lub zakupach bez kwitu wydania).',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'simulate_global_pairing_series',
    description:
      'Deterministycznie weryfikuje kompletną Serię Dopasowań dla całej faktury (może przetasować wstępne dopasowania Kroku 1, aby uniknąć odmatchowania innych pozycji). Sprawdza salda każdego WZ/rezerwacji, blokadę podwyżki ceny FV > WZ, rabaty > 20% oraz wylicza dokładny podział kwot na budowy (site_allocations) co do grosza.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        label: {
          type: Type.STRING,
          description: 'Nazwa wariantu, np. "Wariant A (Rekomendowany)" lub "Wariant B (Alternatywna budowa)".',
        },
        rationale_pl: {
          type: Type.STRING,
          description: 'Zwięzłe wyjaśnienie dla Moniki po polsku, dlaczego ta seria dopasowań bilansuje fakturę.',
        },
        assignments: {
          type: Type.ARRAY,
          description: 'Lista mapowań pozycji faktury na konkretne pozycje w otwartych dokumentach wydania/rezerwacji.',
          items: {
            type: Type.OBJECT,
            properties: {
              invoice_item_index: { type: Type.INTEGER },
              semantic_explanation_pl: { type: Type.STRING },
              web_search_proof: { type: Type.STRING },
              allocations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    reconciliation_id: { type: Type.STRING },
                    lp: { type: Type.INTEGER },
                    quantity: { type: Type.NUMBER },
                    match_track: { type: Type.STRING, description: 'RAW lub NORMALIZED' },
                  },
                  required: ['reconciliation_id', 'lp', 'quantity'],
                },
              },
            },
            required: ['invoice_item_index', 'allocations', 'semantic_explanation_pl'],
          },
        },
        transport_mode: {
          type: Type.STRING,
          description: 'Opcjonalnie: PROPORTIONAL_SPLIT lub ASSIGNED_TO_SITE',
        },
        transport_site_id: {
          type: Type.STRING,
          description: 'Opcjonalnie ID budowy docelowej dla transportu przy ASSIGNED_TO_SITE.',
        },
        save_as_proposal: {
          type: Type.BOOLEAN,
          description: 'Ustaw true, jeśli ten zweryfikowany wariant ma zostać dodany do propozycji dla Moniki.',
        },
      },
      required: ['label', 'rationale_pl', 'assignments'],
    },
  },
];

function computeOpenRemainingForDeliveryItem(
  delivery: ReconciledDelivery,
  itemLp: number,
  currentInvoiceNumber: string
): { remainingRaw: number; remainingNorm: number } {
  const item = (delivery.items || []).find(it => it.lp === itemLp);
  if (!item) return { remainingRaw: 0, remainingNorm: 0 };

  const otherAllocs = (item.invoice_allocations || []).filter(
    a => a.invoice_number !== currentInvoiceNumber
  );
  const usedRawOther = otherAllocs
    .filter(a => a.match_track === 'RAW')
    .reduce((s, a) => s + a.quantity, 0);
  const usedNormOther = otherAllocs
    .filter(a => a.match_track === 'NORMALIZED')
    .reduce((s, a) => s + a.quantity, 0);

  const normPerRaw =
    item.raw.quantity > 0 && item.normalized.quantity > 0
      ? item.normalized.quantity / item.raw.quantity
      : item.conversion?.multiplier && item.conversion.multiplier > 0
      ? item.conversion.multiplier
      : 1;

  const totalUsedAsRaw = DeterministicMathEngine.roundUnits(
    usedRawOther + (normPerRaw > 0 ? usedNormOther / normPerRaw : usedNormOther)
  );
  const totalUsedAsNorm = DeterministicMathEngine.roundUnits(
    usedNormOther + usedRawOther * normPerRaw
  );

  const legacyLockedByOther =
    Boolean(delivery.financial_summary?.ksef_matched_invoice_no) &&
    delivery.financial_summary?.ksef_matched_invoice_no !== currentInvoiceNumber &&
    (!item.invoice_allocations || item.invoice_allocations.length === 0) &&
    delivery.financial_summary?.billing_status !== 'PARTIALLY_BILLED' &&
    delivery.financial_summary?.billing_status !== 'OPEN';

  if (legacyLockedByOther) {
    return { remainingRaw: 0, remainingNorm: 0 };
  }

  return {
    remainingRaw: Math.max(0, DeterministicMathEngine.roundUnits(item.raw.quantity - totalUsedAsRaw)),
    remainingNorm: Math.max(0, DeterministicMathEngine.roundUnits(item.normalized.quantity - totalUsedAsNorm)),
  };
}

export interface SimulatedSeriesInput {
  label: string;
  rationale_pl: string;
  assignments: Array<{
    invoice_item_index: number;
    semantic_explanation_pl: string;
    web_search_proof?: string | null;
    allocations: Array<{
      reconciliation_id: string;
      lp: number;
      quantity: number;
      match_track?: 'RAW' | 'NORMALIZED';
    }>;
  }>;
  transport_mode?: 'PROPORTIONAL_SPLIT' | 'ASSIGNED_TO_SITE';
  transport_site_id?: string | null;
  save_as_proposal?: boolean;
}

/**
 * Deterministycznie symuluje całą Serię Dopasowań dla faktury, pilnując braku ujemnych sald
 * na jakimkolwiek dokumencie wydania, cen FV <= WZ oraz wyliczając `site_allocations`.
 */
export function simulateGlobalPairingSeriesDeterministic(
  ctx: ReconciliationToolContext,
  input: SimulatedSeriesInput
): {
  ok: boolean;
  errors: string[];
  proposal: PairingSeriesOption | null;
  simulatedResult: KSeFMatchResult | null;
} {
  const errors: string[] = [];
  const deliveryById = new Map(ctx.deliveries.map(d => [d.reconciliation_id, d]));

  // Śledzenie zużycia sald w obrębie symulowanej serii (aby żadne 2 linie nie zjadły tego samego towaru!)
  const remainingPool = new Map<string, { raw: number; norm: number; normPerRaw: number }>();
  for (const d of ctx.deliveries) {
    for (const it of d.items || []) {
      const rem = computeOpenRemainingForDeliveryItem(d, it.lp, ctx.invoiceResult.invoice_number);
      const normPerRaw =
        it.raw.quantity > 0 && it.normalized.quantity > 0
          ? it.normalized.quantity / it.raw.quantity
          : it.conversion?.multiplier && it.conversion.multiplier > 0
          ? it.conversion.multiplier
          : 1;
      remainingPool.set(`${d.reconciliation_id}#${it.lp}`, {
        raw: rem.remainingRaw,
        norm: rem.remainingNorm,
        normPerRaw,
      });
    }
  }

  const assignmentByIdx = new Map(input.assignments.map(a => [a.invoice_item_index, a]));
  const updatedMatches = ctx.invoiceResult.item_matches.map(m => ({ ...m }));
  const steps: PairingSeriesStep[] = [];
  const learnedAliases: Array<{ wz_name: string; invoice_name: string }> = [];

  // Jeśli Agent pominął pozycje już sparowane w Kroku 1, zachowujemy je — pod warunkiem, że nadal mają saldo!
  for (let idx = 0; idx < updatedMatches.length; idx++) {
    const orig = updatedMatches[idx];
    const proposed = assignmentByIdx.get(idx);

    const allocInputs = proposed
      ? proposed.allocations
      : (orig.matched_deliveries || []).map(md => ({
          reconciliation_id: md.reconciliation_id,
          lp: md.lp,
          quantity: md.quantity,
          match_track: md.match_track,
        }));

    if (allocInputs.length === 0) continue;

    const newRefs: KSeFMatchedDeliveryRef[] = [];
    let accumulatedQty = 0;
    let weightedWzPriceSum = 0;
    let primaryTrack: 'RAW' | 'NORMALIZED' = 'RAW';

    for (const alloc of allocInputs) {
      const del = deliveryById.get(alloc.reconciliation_id);
      if (!del) {
        errors.push(`Nie znaleziono dokumentu wydania o ID "${alloc.reconciliation_id}" dla pozycji #${idx}.`);
        continue;
      }
      const delItem = (del.items || []).find(it => it.lp === alloc.lp);
      if (!delItem) {
        errors.push(`Dokument "${alloc.reconciliation_id}" nie posiada pozycji lp=${alloc.lp}.`);
        continue;
      }
      const poolKey = `${del.reconciliation_id}#${delItem.lp}`;
      const avail = remainingPool.get(poolKey);
      const track: 'RAW' | 'NORMALIZED' = alloc.match_track === 'NORMALIZED' ? 'NORMALIZED' : 'RAW';
      const availQty = avail ? (track === 'RAW' ? avail.raw : avail.norm) : 0;

      if (alloc.quantity <= 0 || alloc.quantity > availQty + 0.01) {
        errors.push(
          `Konflikt salda dla ${del.metadata?.source_wz_id || del.reconciliation_id} poz. ${delItem.lp}: próba pobrania ${alloc.quantity}, a wolne jest ${availQty}.`
        );
        continue;
      }

      const takeQty = Math.min(alloc.quantity, availQty);
      if (avail) {
        if (track === 'RAW') {
          avail.raw = Math.max(0, DeterministicMathEngine.roundUnits(avail.raw - takeQty));
          avail.norm = Math.max(
            0,
            DeterministicMathEngine.roundUnits(avail.norm - takeQty * avail.normPerRaw)
          );
        } else {
          avail.norm = Math.max(0, DeterministicMathEngine.roundUnits(avail.norm - takeQty));
          avail.raw = Math.max(
            0,
            DeterministicMathEngine.roundUnits(
              avail.raw - (avail.normPerRaw > 0 ? takeQty / avail.normPerRaw : takeQty)
            )
          );
        }
      }

      const wzPrice = track === 'RAW' ? delItem.raw.unit_price_net : delItem.normalized.unit_price_net;
      accumulatedQty = DeterministicMathEngine.roundUnits(accumulatedQty + takeQty);
      weightedWzPriceSum += wzPrice * takeQty;
      primaryTrack = track;

      newRefs.push({
        reconciliation_id: del.reconciliation_id,
        wz_number: del.metadata?.source_wz_id || del.reconciliation_id,
        lp: delItem.lp,
        quantity: takeQty,
        unit_price_net: wzPrice,
        match_track: track,
        site_id: del.parties?.target_site_id ?? null,
        site_name: del.parties?.target_site || 'Nie przypisano',
      });

      if (proposed && delItem.raw.name.trim().toLowerCase() !== orig.ksef_item_name.trim().toLowerCase()) {
        learnedAliases.push({ wz_name: delItem.raw.name, invoice_name: orig.ksef_item_name });
      }
    }

    if (newRefs.length === 0) continue;

    const avgWzPrice = DeterministicMathEngine.roundCurrency(weightedWzPriceSum / accumulatedQty);
    const variance = DeterministicMathEngine.calculatePriceVariance({
      priceWz: avgWzPrice,
      priceKsef: orig.ksef_price_net,
    });
    const missingQty = Math.max(0, DeterministicMathEngine.roundUnits(orig.ksef_quantity - accumulatedQty));
    const isPriceIncrease = variance.varianceAmount >= 0.01;
    const isReshuffled =
      Boolean(proposed) &&
      (orig.matched_deliveries?.length || 0) > 0 &&
      orig.matched_deliveries.map(d => `${d.reconciliation_id}#${d.lp}`).join(',') !==
        newRefs.map(d => `${d.reconciliation_id}#${d.lp}`).join(',');

    updatedMatches[idx] = {
      ...orig,
      matched_reconciled_id: newRefs[0].reconciliation_id,
      matched_lp: newRefs[0].lp,
      matched_quantity_total: accumulatedQty,
      missing_quantity: missingQty,
      matched_deliveries: newRefs,
      match_track: primaryTrack,
      match_source: proposed ? 'AI_ARBITER' : orig.match_source,
      wz_price_net: avgWzPrice,
      variance_pct: variance.variancePct,
      variance_amount: variance.varianceAmount,
      status: isPriceIncrease
        ? 'HITL_PRICE_ALERT'
        : missingQty > 0.01
        ? 'PARTIAL_MATCH'
        : 'AUTO_APPROVED',
      alert_reason: isPriceIncrease
        ? `🚨 Cena na FV wyższa niż na dokumencie wydania (+${variance.varianceAmount.toFixed(2)} zł). Wymaga decyzji Moniki.`
        : proposed
        ? `✨ Orkiestrator: ${proposed.semantic_explanation_pl}`
        : orig.alert_reason,
    };

    steps.push({
      invoice_item_index: idx,
      invoice_item_name: orig.ksef_item_name,
      matched_deliveries: newRefs,
      semantic_explanation_pl:
        proposed?.semantic_explanation_pl ||
        `Zachowano sparowanie z Kroku 1 (${newRefs.map(r => r.wz_number).join(', ')}).`,
      web_search_proof:
        proposed?.web_search_proof || ctx.webSearchNotes.get(orig.ksef_item_name) || null,
      discount_pct: variance.variancePct < 0 ? Math.abs(variance.variancePct) : 0,
      is_reshuffled_from_step1: isReshuffled,
      is_price_increase: isPriceIncrease,
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors, proposal: null, simulatedResult: null };
  }

  const matchedNet = DeterministicMathEngine.roundCurrency(
    updatedMatches
      .filter(m => m.matched_quantity_total > 0)
      .reduce((s, m) => s + m.matched_quantity_total * m.ksef_price_net, 0)
  );
  const nonTransportMatches = updatedMatches.filter(m => !isTransportItemName(m.ksef_item_name));
  const totalNonTransport = Math.max(1, nonTransportMatches.length);
  const coveredNonTransport = nonTransportMatches.filter(m => m.missing_quantity <= 0.01 && m.matched_quantity_total > 0).length;
  const coveragePct = Math.round((coveredNonTransport / totalNonTransport) * 1000) / 10;

  const hasAnyAlert = updatedMatches.some(m => m.status === 'HITL_PRICE_ALERT');
  const hasAnyMissing = nonTransportMatches.some(
    m => m.status === 'UNMATCHED' || m.status === 'PARTIAL_MATCH' || m.status === 'UNIT_MISMATCH'
  );
  const nextOverallStatus: KSeFMatchResult['overall_status'] = hasAnyAlert
    ? 'PRICE_DISCREPANCY'
    : hasAnyMissing
    ? 'PARTIAL_MATCH'
    : 'FULLY_MATCHED';

  const foundWzNumbers = Array.from(
    new Set(updatedMatches.flatMap(m => (m.matched_deliveries || []).map(md => md.wz_number)).filter(Boolean))
  );

  // Wykryj powiązania brakującego numeru WZ z faktury z dokumentem rezerwacji/wydania przed fakturowaniem
  const resolvedPreInvoiceLinks: NonNullable<KSeFMatchResult['resolved_pre_invoice_links']> = [];
  const missingWzRefs = ctx.invoiceResult.missing_wz_numbers || [];
  const matchedDelIds = Array.from(
    new Set(updatedMatches.flatMap(m => (m.matched_deliveries || []).map(md => md.reconciliation_id)))
  );
  for (const dId of matchedDelIds) {
    const del = deliveryById.get(dId);
    if (!del) continue;
    const isPreInv =
      del.metadata?.delivery_nature === 'PRE_INVOICE_RESERVATION_OR_ORDER' ||
      missingWzRefs.length > 0;
    if (isPreInv && missingWzRefs.length > 0) {
      const firstLineForDel = updatedMatches.find(m =>
        m.matched_deliveries.some(md => md.reconciliation_id === dId)
      );
      resolvedPreInvoiceLinks.push({
        invoice_wz_ref: missingWzRefs[0] || null,
        matched_doc_number: del.metadata?.source_wz_id || del.reconciliation_id,
        matched_doc_title: del.metadata?.raw_document_title || null,
        reconciliation_id: del.reconciliation_id,
        discount_pct:
          firstLineForDel && typeof firstLineForDel.variance_pct === 'number' && firstLineForDel.variance_pct < 0
            ? Math.abs(firstLineForDel.variance_pct)
            : 0,
      });
    }
  }

  const prelimSim: KSeFMatchResult = {
    ...ctx.invoiceResult,
    item_matches: updatedMatches,
    found_wz_numbers: foundWzNumbers,
    missing_wz_numbers: resolvedPreInvoiceLinks.length > 0 && !hasAnyMissing ? [] : ctx.invoiceResult.missing_wz_numbers,
    total_net_wz_matched: matchedNet,
    overall_status: nextOverallStatus,
    resolved_pre_invoice_links:
      resolvedPreInvoiceLinks.length > 0 ? resolvedPreInvoiceLinks : ctx.invoiceResult.resolved_pre_invoice_links,
    monika_alert_reasons: steps.some(s => s.is_reshuffled_from_step1)
      ? Array.from(new Set([...(ctx.invoiceResult.monika_alert_reasons || []), 'RESHUFFLED_GLOBAL_SERIES' as const]))
      : ctx.invoiceResult.monika_alert_reasons,
  };

  const enriched = enrichAndComputeSiteAllocations({
    result: prelimSim,
    deliveries: ctx.deliveries,
    policy: ctx.policy,
    transportOverrideMode: input.transport_mode,
    transportOverrideSiteId: input.transport_site_id || null,
  });

  const deviationNet = DeterministicMathEngine.roundCurrency(
    Math.abs((enriched.total_net_ksef || 0) - matchedNet - (enriched.transport_resolution?.amount_net || 0))
  );

  const proposal: PairingSeriesOption = {
    id: `SERIES-${ctx.validatedProposals.length + 1}`,
    label: input.label || `Wariant ${String.fromCharCode(65 + ctx.validatedProposals.length)}`,
    rationale_pl: input.rationale_pl,
    coverage_pct: coveragePct,
    financial_deviation_net: deviationNet,
    steps,
    site_allocations: enriched.site_allocations || [],
    transport_resolution: enriched.transport_resolution || null,
    learned_aliases: learnedAliases,
    python_proof_stdout: ctx.lastPythonStdout ? ctx.lastPythonStdout.slice(0, 2000) : null,
  };

  if (input.save_as_proposal !== false) {
    ctx.validatedProposals.push(proposal);
  }

  return { ok: true, errors: [], proposal, simulatedResult: enriched };
}

/**
 * Dispatcher wykonujący wywołania narzędzi zgłoszone przez model Gemini w pętli Orkiestratora.
 */
export async function executeReconciliationTool(
  toolName: string,
  args: Record<string, unknown>,
  ctx: ReconciliationToolContext
): Promise<Record<string, unknown>> {
  if (toolName === 'search_vendor_deliveries_semantic') {
    const query = String(args.query || '').trim();
    const onlyPreInv = Boolean(args.only_pre_invoice_docs);

    const results = ctx.deliveries
      .filter(d => {
        if (onlyPreInv && d.metadata?.delivery_nature !== 'PRE_INVOICE_RESERVATION_OR_ORDER') {
          return false;
        }
        if (!query) return true;
        if (doesWzMatchLocalQuery(d, query)) return true;
        return (d.items || []).some(
          it =>
            scoreProductNameMatch(query, it.raw.name, ctx.vendorAliases).matched ||
            scoreProductNameMatch(query, it.normalized.standard_name, ctx.vendorAliases).matched
        );
      })
      .map(d => {
        const openItems = (d.items || [])
          .map(it => {
            const rem = computeOpenRemainingForDeliveryItem(d, it.lp, ctx.invoiceResult.invoice_number);
            return {
              lp: it.lp,
              raw_name: it.raw.name,
              normalized_name: it.normalized.standard_name,
              remaining_raw_qty: rem.remainingRaw,
              raw_unit: it.raw.unit,
              raw_unit_price_net: it.raw.unit_price_net,
              remaining_norm_qty: rem.remainingNorm,
              norm_unit: it.normalized.unit,
              norm_unit_price_net: it.normalized.unit_price_net,
              semantic_profile: it.raw.semantic_profile || null,
            };
          })
          .filter(it => it.remaining_raw_qty > 0.001 || it.remaining_norm_qty > 0.001);

        return {
          reconciliation_id: d.reconciliation_id,
          doc_number: d.metadata?.source_wz_id || d.reconciliation_id,
          raw_document_title: d.metadata?.raw_document_title || null,
          delivery_nature: d.metadata?.delivery_nature || 'STANDARD_RELEASE',
          document_date: (d.metadata?.document_date || d.metadata?.created_at || '').slice(0, 10),
          site_id: d.parties?.target_site_id || null,
          site_name: d.parties?.target_site || 'Nie przypisano',
          total_net_wz: d.financial_summary?.total_net_wz ?? 0,
          open_items: openItems,
        };
      })
      .filter(d => d.open_items.length > 0)
      .slice(0, 40);

    return {
      found_deliveries_count: results.length,
      deliveries: results,
    };
  }

  if (toolName === 'web_search_product_identity') {
    const productName = String(args.product_name || '').trim();
    const extraContext = String(args.extra_context || '').trim();
    if (!productName) return { error: 'Brak product_name' };

    ctx.usedWebSearch = true;
    try {
      const searchPrompt = `Zidentyfikuj produkt budowlany o nazwie/kodzie: "${productName}"${
        extraContext ? ` (kontekst: ${extraContext})` : ''
      }.
Podaj zwięźle po polsku:
1. Co to dokładnie jest (kategoria wyrobu, np. kołek rozporowy, wkręt, paca, płyta OSB, tarcza)?
2. Jakie ma wymiary i typowe pakowanie (szt./opak.)?
3. Jaką ogólną nazwę mógł wpisać magazynier lub sprzedawca na dokumencie WZ?`;

      const res = await generateContentWithRetry(
        ai,
        {
          model: AI_MODELS.VISION_PRIMARY,
          contents: [{ role: 'user', parts: [{ text: searchPrompt }] }],
          config: {
            temperature: 0.1,
            tools: [{ googleSearch: {} }],
          },
        },
        {
          label: `ReconciliationWebSearch:${productName.slice(0, 30)}`,
          fallbackModels: [AI_MODELS.VISION_FALLBACK],
        }
      );

      const summary = (res.text || '').trim().slice(0, 700);
      if (summary) {
        ctx.webSearchNotes.set(productName, summary);
      }
      return {
        product_name: productName,
        web_search_summary_pl: summary || 'Brak jednoznacznych wyników w wyszukiwarce.',
      };
    } catch (err) {
      return {
        product_name: productName,
        error: `Błąd Google Search: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  if (toolName === 'run_dynamic_python_solver') {
    const objective = String(args.objective_description || 'Znajdź optymalne globalne parowanie pozycji faktury z otwartymi dokumentami wydania.').trim();
    ctx.usedPythonSandbox = true;

    const compactInvoice = {
      invoice_number: ctx.invoiceResult.invoice_number,
      total_net_ksef: ctx.invoiceResult.total_net_ksef,
      items: ctx.invoiceResult.item_matches.map((m, idx) => ({
        idx,
        name: m.ksef_item_name,
        qty: m.ksef_quantity,
        unit: m.ksef_unit,
        price_net: m.ksef_price_net,
        total_net: m.ksef_total_net,
        is_transport: isTransportItemName(m.ksef_item_name),
        current_status: m.status,
      })),
    };

    const compactDeliveries = ctx.deliveries.slice(0, 45).map(d => ({
      reconciliation_id: d.reconciliation_id,
      doc_number: d.metadata?.source_wz_id || d.reconciliation_id,
      delivery_nature: d.metadata?.delivery_nature || 'STANDARD_RELEASE',
      site_id: d.parties?.target_site_id || null,
      site_name: d.parties?.target_site || 'Nie przypisano',
      items: (d.items || []).map(it => {
        const rem = computeOpenRemainingForDeliveryItem(d, it.lp, ctx.invoiceResult.invoice_number);
        return {
          lp: it.lp,
          name: it.raw.name,
          rem_raw: rem.remainingRaw,
          unit: it.raw.unit,
          price_net: it.raw.unit_price_net,
          rem_norm: rem.remainingNorm,
          norm_unit: it.normalized.unit,
          norm_price_net: it.normalized.unit_price_net,
        };
      }),
    }));

    try {
      const pyPrompt = `Jesteś narzędziem obliczeniowym Python dla Orkiestratora Rozliczeń PESAM.
CEL: ${objective}
Napisz i uruchom skrypt Python (codeExecution), który przetestuje kombinacje globalnego parowania (z poszanowaniem sald rem_raw/rem_norm, zasady FV <= WZ, spójnych rabatów oraz przeliczników opakowań) i wypisze na stdout najlepsze 1-2 rozwiązania z dokładnymi ID (reconciliation_id, lp, quantity) i sumą per budowa.

DANE JSON:
${JSON.stringify({ invoice: compactInvoice, deliveries: compactDeliveries })}`;

      const res = await generateContentWithRetry(
        ai,
        {
          model: AI_MODELS.DEEP_SOLVER_PRIMARY,
          contents: [{ role: 'user', parts: [{ text: pyPrompt }] }],
          config: {
            temperature: 0.1,
            tools: [{ codeExecution: {} }],
          },
        },
        {
          label: `ReconciliationPythonSolver:${ctx.invoiceResult.invoice_number}`,
          fallbackModels: [AI_MODELS.VISION_PRIMARY, AI_MODELS.VISION_FALLBACK],
        }
      );

      const parts = (res.candidates?.[0]?.content?.parts || []) as Array<{
        text?: string;
        codeExecutionResult?: { output?: string };
      }>;
      const stdout = parts
        .map(p => p.codeExecutionResult?.output || '')
        .filter(Boolean)
        .join('\n---\n');
      const text = parts
        .map(p => p.text || '')
        .filter(Boolean)
        .join('\n');

      ctx.lastPythonStdout = (stdout || text).slice(0, 3000);
      return {
        python_stdout: stdout.slice(0, 2500),
        solver_summary: text.slice(0, 1500),
      };
    } catch (err) {
      return {
        error: `Błąd Python Sandbox: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  if (toolName === 'find_driver_notes_and_vendor_hints') {
    const invInput: KSeFInvoiceInput = {
      invoice_number: ctx.invoiceResult.invoice_number,
      invoice_date: ctx.invoiceResult.invoice_date,
      delivery_date: ctx.invoiceResult.delivery_date || null,
      vendor_nip: ctx.invoiceResult.vendor_nip,
      vendor_name: ctx.invoiceResult.vendor_name,
      target_site_hint: ctx.invoiceResult.target_site_hint || ctx.invoiceResult.target_site || null,
      site_candidate_ids: ctx.invoiceResult.target_site_id ? [ctx.invoiceResult.target_site_id] : [],
      items: ctx.invoiceResult.item_matches.map(m => ({
        name: m.ksef_item_name,
        quantity: m.ksef_quantity,
        unit: m.ksef_unit,
        unit_price_net: m.ksef_price_net,
        total_net: m.ksef_total_net,
      })),
      total_net: ctx.invoiceResult.total_net_ksef,
    };

    const noteDiag = KSeFReconciler.findMatchingDriverNoteDetailed(
      invInput,
      ctx.driverNotes,
      ctx.policy.voice_rules?.driver_note_date_window_days ?? 2
    );

    return {
      vendor_billing_hints: ctx.vendorBillingHints || null,
      matched_driver_note: noteDiag.note
        ? {
            id: noteDiag.note.id,
            driver_name: noteDiag.note.driver_name,
            event_date: noteDiag.note.event_date,
            site_id: noteDiag.note.site_id,
            site_hint: noteDiag.note.site_hint,
            raw_text: noteDiag.note.raw_text,
          }
        : null,
      driver_note_alerts: noteDiag.alerts,
      vendor_aliases_count: ctx.vendorAliases.length,
    };
  }

  if (toolName === 'simulate_global_pairing_series') {
    const sim = simulateGlobalPairingSeriesDeterministic(ctx, args as unknown as SimulatedSeriesInput);
    if (!sim.ok) {
      return { ok: false, errors: sim.errors };
    }
    return {
      ok: true,
      proposal_id: sim.proposal?.id,
      coverage_pct: sim.proposal?.coverage_pct,
      financial_deviation_net: sim.proposal?.financial_deviation_net,
      overall_status: sim.simulatedResult?.overall_status,
      is_multi_site: sim.simulatedResult?.is_multi_site,
      site_allocations: sim.proposal?.site_allocations,
      monika_alert_reasons: sim.simulatedResult?.monika_alert_reasons,
    };
  }

  return { error: `Nieznane narzędzie: ${toolName}` };
}
