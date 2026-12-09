// src/lib/biuro/normalization/reconciliation-orchestrator.agent.ts
//
// Autonomiczny Orkiestrator Rozliczeń (Router + Globalny Solver z Function Calling).
// 1. Przepuszcza w 0 ms faktury w 100% czysto sparowane na 1 budowie (rabat <= 20%, FV <= WZ).
// 2. Dla faktur zbiorczych wielobudowowych (Scenariusz 3) lub z brakującym nr WZ gdy w bazie leży
//    dokument rezerwacji/zamówienia (Scenariusz 4), najpierw próbuje 0-ms przebiegu przez istniejący
//    KSeFReconciler ze zdjętą blokadą cross-site / na kandydatach rezerwacji.
// 3. Jeśli nadal zostają pozycje sporne, nieznane nazwy (np. "Diva 10x100"), nietypowy transport lub
//    konflikt zachłannego sparowania, uruchamia pętlę Function Calling (Gemini Pro) z dostępem do:
//    - wyszukiwarki semantycznej (wz-search.ts),
//    - Google Search (web_search_product_identity),
//    - Vertex AI Python Sandbox (run_dynamic_python_solver),
//    - globalnego symulatora serii dopasowań (simulate_global_pairing_series).

import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import {
  KSeFReconciler,
  type DriverNoteCandidate,
  type KSeFInvoiceInput,
} from './ksef-reconciler';
import { resolveUnambiguousDiscountMathPairs } from './invoice-arbiter.agent';
import { enrichAndComputeSiteAllocations, isTransportItemName } from './site-allocation-calculator';
import {
  executeReconciliationTool,
  RECONCILIATION_TOOL_DECLARATIONS,
  simulateGlobalPairingSeriesDeterministic,
  type ReconciliationToolContext,
} from './reconciliation-tools';
import type { KSeFMatchResult, ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { BiuroMatchingPolicy } from '@/types/biuro/matchingPolicy.types';
import { DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import type { VendorBillingHints } from '@/types/biuro/recoveryQueue.types';
import type { VendorCatalogItem } from '@/types/biuro/vendorCatalog.types';

const ai = getVertexAiClient();

export interface OrchestratorExecutionParams {
  initialResult: KSeFMatchResult;
  ksefInvoiceInput: KSeFInvoiceInput;
  deliveries: ReconciledDelivery[];
  driverNotes?: DriverNoteCandidate[];
  vendorAliases?: VendorCatalogItem[];
  vendorBillingHints?: VendorBillingHints | null;
  policy?: BiuroMatchingPolicy;
  allowLlmCall?: boolean;
  persistAliases?: boolean;
}

export interface OrchestratorExecutionOutput {
  updatedResult: KSeFMatchResult;
  orchestratorRan: boolean;
  toolsUsed: string[];
  learnedAliases: Array<{ wz_name: string; invoice_name: string }>;
}

/**
 * Router decydujący czy faktura wymaga uruchomienia Orkiestratora,
 * czy została już w 100% czysto rozliczona w Kroku 1 (0 ms, 0 zł).
 */
export function shouldRunReconciliationOrchestrator(
  result: KSeFMatchResult,
  deliveries: ReconciledDelivery[]
): { needed: boolean; reason: string } {
  if (!deliveries || deliveries.length === 0) {
    return { needed: false, reason: 'Brak otwartych dokumentów wydania dostawcy.' };
  }
  if (
    result.overall_status === 'DIRECT_INVOICE_VOICE_CONFIRMED' ||
    result.overall_status === 'DIRECT_INVOICE_APPROVED' ||
    result.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING' ||
    result.overall_status === 'SUBCONTRACTOR_SERVICE_APPROVED'
  ) {
    return { needed: false, reason: 'Faktura bezpośrednia lub usługowa podwykonawcy.' };
  }

  const hasMissingWz = (result.missing_wz_numbers?.length || 0) > 0;
  const hasUnmatchedOrProblem = (result.item_matches || []).some(
    m =>
      m.status === 'UNMATCHED' ||
      m.status === 'PARTIAL_MATCH' ||
      m.status === 'UNIT_MISMATCH' ||
      m.status === 'HITL_PRICE_ALERT' ||
      m.match_source === 'EMBEDDING_ONLY'
  );

  if (hasMissingWz) {
    return { needed: true, reason: `Brakujące numery WZ na fakturze (${result.missing_wz_numbers?.join(', ')}) — szukam dokumentów rezerwacji/wydania po treści.` };
  }
  if (hasUnmatchedOrProblem) {
    return { needed: true, reason: `Niesparowane lub sporne pozycje (${result.overall_status}) — uruchamiam globalny solver.` };
  }
  return { needed: false, reason: '100% pozycji sparowane czysto w Kroku 1.' };
}

/**
 * Szybki 0-ms deterministyczny przebieg na istniejącym `KSeFReconciler` przed uruchomieniem LLM:
 * - Scenariusz 3: faktura zbiorcza bez wskazanej budowy -> odblokowuje pulę otwartych WZ ze wszystkich budów dostawcy.
 * - Scenariusz 4: faktura ma `missing_wz_numbers`, a dostawca ma otwarte dokumenty wydania/rezerwacji -> odblokowuje te dokumenty w istniejącym `KSeFReconciler`.
 */
function tryDeterministicOrchestratorFastPath(params: {
  initialResult: KSeFMatchResult;
  ksefInvoiceInput: KSeFInvoiceInput;
  deliveries: ReconciledDelivery[];
  driverNotes: DriverNoteCandidate[];
  vendorAliases: VendorCatalogItem[];
  policy: BiuroMatchingPolicy;
}): { improvedResult: KSeFMatchResult; toolsUsed: string[] } {
  const { initialResult, ksefInvoiceInput, deliveries, driverNotes, vendorAliases, policy } = params;
  const toolsUsed: string[] = [];
  let best = initialResult;

  const hasMissingWz = (best.missing_wz_numbers?.length || 0) > 0;
  const hasNoInvoiceSite =
    !ksefInvoiceInput.target_site_hint &&
    (!ksefInvoiceInput.site_candidate_ids || ksefInvoiceInput.site_candidate_ids.length === 0);

  // A) Scenariusz 4 (brakujący nr WZ z ERP, a w bazie czekają dokumenty rezerwacji / wydania tego dostawcy)
  if (hasMissingWz && (best.overall_status === 'MISSING_WZ_ITEMS' || best.overall_status === 'PARTIAL_MATCH')) {
    const sanitizedNip = (ksefInvoiceInput.vendor_nip || '').replace(/\D/g, '');
    const openVendorDocs = deliveries.filter(d => {
      const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
      if (sanitizedNip && dNip && dNip !== sanitizedNip) return false;
      return d.financial_summary?.billing_status !== 'FULLY_BILLED';
    });

    // Preferuj dokumenty z tej samej budowy lub oznaczone jako PRE_INVOICE_RESERVATION_OR_ORDER
    const invSiteIds = new Set(ksefInvoiceInput.site_candidate_ids || []);
    const candidateIds = openVendorDocs
      .filter(d => {
        if (invSiteIds.size > 0 && d.parties?.target_site_id) {
          return invSiteIds.has(d.parties.target_site_id);
        }
        return true;
      })
      .map(d => d.reconciliation_id);

    if (candidateIds.length > 0) {
      const retryWithOverride = KSeFReconciler.reconcileWithTier2Fallback({
        ksefInvoice: ksefInvoiceInput,
        deliveries,
        driverNotes,
        policy,
        vendorAliases,
        hasVendorWzHistory: true,
        reconcileOptions: { candidateDeliveryIdsOverride: candidateIds },
      });

      if (retryWithOverride.total_net_wz_matched > best.total_net_wz_matched + 0.01) {
        toolsUsed.push('existing_ksef_reconciler(pre_invoice_override)');
        const matchedIds = Array.from(
          new Set(
            retryWithOverride.item_matches.flatMap(m => (m.matched_deliveries || []).map(md => md.reconciliation_id))
          )
        );
        const delById = new Map(deliveries.map(d => [d.reconciliation_id, d]));
        const links = matchedIds
          .map(id => {
            const del = delById.get(id);
            if (!del) return null;
            const matchedLine = retryWithOverride.item_matches.find(m =>
              m.matched_deliveries.some(md => md.reconciliation_id === id)
            );
            return {
              invoice_wz_ref: initialResult.missing_wz_numbers?.[0] || null,
              matched_doc_number: del.metadata?.source_wz_id || del.reconciliation_id,
              matched_doc_title: del.metadata?.raw_document_title || null,
              reconciliation_id: del.reconciliation_id,
              discount_pct:
                matchedLine && typeof matchedLine.variance_pct === 'number' && matchedLine.variance_pct < 0
                  ? Math.abs(matchedLine.variance_pct)
                  : 0,
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x));

        best = {
          ...retryWithOverride,
          resolved_pre_invoice_links: links,
          missing_wz_numbers:
            retryWithOverride.overall_status === 'FULLY_MATCHED' ||
            retryWithOverride.overall_status === 'PRICE_DISCREPANCY'
              ? []
              : retryWithOverride.missing_wz_numbers,
        };
      }
    }
  }

  // B) Scenariusz 3 (faktura zbiorcza bez wskazanej budowy -> otwarta pula WZ ze wszystkich budów dostawcy)
  if (
    hasNoInvoiceSite &&
    (best.overall_status === 'MISSING_WZ_ITEMS' || best.overall_status === 'PARTIAL_MATCH')
  ) {
    const crossSiteRes = KSeFReconciler.reconcileWithTier2Fallback({
      ksefInvoice: ksefInvoiceInput,
      deliveries,
      driverNotes,
      policy,
      vendorAliases,
      hasVendorWzHistory: true,
      reconcileOptions: { allowCrossSiteWhenNoInvoiceSite: true },
    });

    if (crossSiteRes.total_net_wz_matched > best.total_net_wz_matched + 0.01) {
      toolsUsed.push('existing_ksef_reconciler(cross_site_pool)');
      best = crossSiteRes;
    }
  }

  // C) 0-ms deterministyczna matematyka spójnego rabatu całej faktury (dla pozostałych pozycji)
  const stillHasUnmatched = best.item_matches.some(m => m.status === 'UNMATCHED');
  if (stillHasUnmatched) {
    const inFlightUsed = new Map<string, number>();
    for (const m of best.item_matches) {
      for (const md of m.matched_deliveries || []) {
        const key = `${md.reconciliation_id}#${md.lp}`;
        inFlightUsed.set(key, (inFlightUsed.get(key) || 0) + md.quantity);
      }
    }
    const sanitizedNip = (ksefInvoiceInput.vendor_nip || '').replace(/\D/g, '');
    const cands = deliveries
      .filter(d => {
        const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
        return !sanitizedNip || !dNip || dNip === sanitizedNip;
      })
      .flatMap(d =>
        (d.items || []).map(it => {
          const baseRem = typeof it.remaining_quantity === 'number' ? it.remaining_quantity : it.raw.quantity;
          const rem = baseRem - (inFlightUsed.get(`${d.reconciliation_id}#${it.lp}`) || 0);
          return {
            reconciliation_id: d.reconciliation_id,
            wz_number: d.metadata?.source_wz_id || d.reconciliation_id,
            document_date: (d.metadata?.document_date || d.metadata?.created_at || '').slice(0, 10),
            site_id: d.parties?.target_site_id || null,
            site_name: d.parties?.target_site || 'Nie przypisano',
            same_site: true,
            lp: it.lp,
            raw_name: it.raw.name,
            remaining_qty: rem,
            unit: it.raw.unit,
            unit_price_net: it.raw.unit_price_net,
          };
        })
      )
      .filter(c => c.remaining_qty > 0.001);

    const mathSolved = resolveUnambiguousDiscountMathPairs(best, cands, policy);
    if (mathSolved.autoResolvedIndices.length > 0) {
      toolsUsed.push('resolve_unambiguous_discount_math');
      const nextItems = best.item_matches.map(m => ({ ...m }));
      for (const solved of mathSolved.autoResolvedIndices) {
        const prev = nextItems[solved.itemIndex];
        nextItems[solved.itemIndex] = {
          ...prev,
          matched_reconciled_id: solved.cand.reconciliation_id,
          matched_lp: solved.cand.lp,
          matched_quantity_total: prev.ksef_quantity,
          missing_quantity: 0,
          matched_deliveries: [
            {
              reconciliation_id: solved.cand.reconciliation_id,
              wz_number: solved.cand.wz_number,
              lp: solved.cand.lp,
              quantity: prev.ksef_quantity,
              unit_price_net: solved.cand.unit_price_net,
              match_track: 'RAW',
              site_id: solved.cand.site_id,
              site_name: solved.cand.site_name,
            },
          ],
          match_track: 'RAW',
          match_source: 'AI_ARBITER',
          wz_price_net: solved.cand.unit_price_net,
          status: 'AUTO_APPROVED',
          alert_reason: solved.reason,
        };
      }
      best = { ...best, item_matches: nextItems };
    }
  }

  return { improvedResult: best, toolsUsed };
}

export async function runAutonomousReconciliationOrchestrator(
  params: OrchestratorExecutionParams
): Promise<OrchestratorExecutionOutput> {
  const {
    initialResult,
    ksefInvoiceInput,
    deliveries,
    driverNotes = [],
    vendorAliases = [],
    vendorBillingHints = null,
    policy = DEFAULT_BIURO_MATCHING_POLICY,
    allowLlmCall = true,
    persistAliases = true,
  } = params;

  const routeDecision = shouldRunReconciliationOrchestrator(initialResult, deliveries);

  // Nawet gdy Orkiestrator nie jest potrzebny (100% sparowane w Kroku 1), zawsze wyliczamy site_allocations i próg rabatu > 20%
  if (!routeDecision.needed) {
    const finalized = enrichAndComputeSiteAllocations({
      result: initialResult,
      deliveries,
      policy,
    });
    return {
      updatedResult: finalized,
      orchestratorRan: false,
      toolsUsed: [],
      learnedAliases: [],
    };
  }

  // Etap 1 (0 ms): Szybkie deterministyczne odblokowanie istniejącego KSeFReconciler (Scenariusz 3 i 4)
  const fastOut = tryDeterministicOrchestratorFastPath({
    initialResult,
    ksefInvoiceInput,
    deliveries,
    driverNotes,
    vendorAliases,
    policy,
  });

  let workingResult = enrichAndComputeSiteAllocations({
    result: fastOut.improvedResult,
    deliveries,
    policy,
  });

  const toolsUsed = [...fastOut.toolsUsed];
  const learnedAliases: Array<{ wz_name: string; invoice_name: string }> = [];

  // Sprawdź czy po 0-ms odblokowaniu zostały jeszcze jakiekolwiek nierozwiązane pozycje nietransportowe / anomalie
  const remainingUnresolved = (workingResult.item_matches || []).filter(
    m =>
      !isTransportItemName(m.ksef_item_name) &&
      (m.status === 'UNMATCHED' ||
        m.status === 'PARTIAL_MATCH' ||
        m.status === 'UNIT_MISMATCH' ||
        m.match_source === 'EMBEDDING_ONLY' ||
        Boolean(m.discount_anomaly))
  );

  if (!allowLlmCall || remainingUnresolved.length === 0) {
    // Zbuduj czytelną 1-wariantową Serię Dopasowań dla Modala Moniki jeśli faktura wymaga jej kliknięcia OK
    if (workingResult.pending_monika_alert && (!workingResult.pairing_proposals || workingResult.pairing_proposals.length === 0)) {
      const ctx: ReconciliationToolContext = {
        invoiceResult: workingResult,
        deliveries,
        driverNotes,
        vendorAliases,
        vendorBillingHints,
        policy,
        usedWebSearch: false,
        usedPythonSandbox: false,
        lastPythonStdout: null,
        webSearchNotes: new Map(),
        validatedProposals: [],
      };
      const sim = simulateGlobalPairingSeriesDeterministic(ctx, {
        label: 'Wariant A (Rekomendowany)',
        rationale_pl: workingResult.is_multi_site
          ? `Rozliczono fakturę zbiorczą z podziałem na ${workingResult.allocated_site_ids?.length || 0} budowy.`
          : (workingResult.resolved_pre_invoice_links?.length || 0) > 0
          ? 'Powiązano fakturę z dokumentem rezerwacji/wydania dostawcy (po treści pozycji).'
          : 'Zweryfikuj rabaty / transport i zatwierdź kliknięciem OK.',
        assignments: workingResult.item_matches
          .map((m, idx) => ({
            invoice_item_index: idx,
            semantic_explanation_pl: m.alert_reason || 'Dopasowanie z dokumentu wydania.',
            allocations: (m.matched_deliveries || []).map(md => ({
              reconciliation_id: md.reconciliation_id,
              lp: md.lp,
              quantity: md.quantity,
              match_track: md.match_track,
            })),
          }))
          .filter(a => a.allocations.length > 0),
        save_as_proposal: true,
      });
      if (sim.ok && sim.proposal) {
        workingResult = {
          ...workingResult,
          pairing_proposals: [sim.proposal],
          orchestrator_trace: {
            ran_at: new Date().toISOString(),
            tools_used: toolsUsed,
            summary_pl: sim.proposal.rationale_pl,
          },
        };
      }
    }

    return {
      updatedResult: workingResult,
      orchestratorRan: toolsUsed.length > 0,
      toolsUsed,
      learnedAliases,
    };
  }

  // Etap 2: Pętla Function Calling Agenta-Orkiestratora (Google Search + Python Sandbox + Globalny Symulator)
  const toolCtx: ReconciliationToolContext = {
    invoiceResult: workingResult,
    deliveries,
    driverNotes,
    vendorAliases,
    vendorBillingHints,
    policy,
    usedWebSearch: false,
    usedPythonSandbox: false,
    lastPythonStdout: null,
    webSearchNotes: new Map(),
    validatedProposals: [],
  };

  const systemPrompt = `Jesteś Autonomicznym Orkiestratorem Rozliczeń Materiałowych w systemie budowlanym PESAM.
Twoim zadaniem jest doprowadzenie do maksymalnie pełnego, matematycznie spójnego dopasowania faktury ${workingResult.invoice_number} (dostawca: ${workingResult.vendor_name || workingResult.vendor_nip}, kwota netto: ${workingResult.total_net_ksef.toFixed(2)} zł) do otwartych dokumentów wydań/rezerwacji dostawcy, aby Monika w alercie "⚠️ Sprawdź" mogła obejrzeć gotową Serię Dopasowań i kliknąć OK.

ZASADY PRACY:
1. Patrz semantycznie na treść pozycji (nie na nazwy plików ani sztywne tytuły kwitów). Jeśli na fakturze jest nieznana nazwa handlowa/kod (np. "Diva 10x100"), użyj narzędzia \`web_search_product_identity\`, aby ustalić jaki to wyrób (np. kołek rozporowy 10x100).
2. Użyj \`search_vendor_deliveries_semantic\`, aby zobaczyć otwarte wydania/rezerwacje tego dostawcy ze wszystkich budów.
3. Unikaj pułapki zachłannego sparowania — jeśli przetasowanie wstępnego parowania innej pozycji na tej fakturze pozwala sparować 100% bez odmatchowania czegokolwiek, zrób to! Przy trudnej kombinacji wielu kwitów/budów/rabatów użyj \`run_dynamic_python_solver\`.
4. ZAWSZE zweryfikuj swoją Serię Dopasowań narzędziem \`simulate_global_pairing_series\` (z \`save_as_proposal: true\`). Jeśli istnieją 2 równie dobre warianty (np. identyczny towar otwarty na 2 budowach), zapisz Wariant A i Wariant B.
5. Pamiętaj: rabat > 20% oraz podział wielobudowowy są jak najbardziej dozwolone jako dopasowanie (Monika potwierdzi je kliknięciem OK), ale nigdy nie ukrywaj podwyżki ceny FV > WZ.`;

  const userInitialText = `Stan po Kroku 1 (${routeDecision.reason}):
Pozycje faktury:
${JSON.stringify(
  workingResult.item_matches.map((m, idx) => ({
    idx,
    name: m.ksef_item_name,
    qty: m.ksef_quantity,
    unit: m.ksef_unit,
    price_net: m.ksef_price_net,
    total_net: m.ksef_total_net,
    status: m.status,
    current_matched: m.matched_deliveries.map(d => ({
      reconciliation_id: d.reconciliation_id,
      wz: d.wz_number,
      lp: d.lp,
      qty: d.quantity,
      site: d.site_name,
    })),
  })),
  null,
  2
)}
Brakujące numery WZ wskazane na fakturze: ${JSON.stringify(workingResult.missing_wz_numbers || [])}
Wskazówki Moniki o kontrahencie: ${JSON.stringify(vendorBillingHints || null)}

Użyj dostępnych narzędzi, rozwiąż problem globalnie i wywołaj \`simulate_global_pairing_series\` z gotową Serią Dopasowań.`;

  const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [
    { role: 'user', parts: [{ text: `${systemPrompt}\n\n${userInitialText}` }] },
  ];

  let finalSummaryPl = '';
  const MAX_TURNS = 5;

  try {
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      const response = await generateContentWithRetry(
        ai,
        {
          model: AI_MODELS.PRO_ARBITER,
          contents: contents as never,
          config: {
            temperature: 0.1,
            tools: [{ functionDeclarations: RECONCILIATION_TOOL_DECLARATIONS }],
          },
        },
        {
          label: `ReconciliationOrchestrator:${workingResult.invoice_number}:T${turn + 1}`,
          fallbackModels: [AI_MODELS.PRO_FALLBACK, AI_MODELS.VISION_FALLBACK],
        }
      );

      const candidateParts = (response.candidates?.[0]?.content?.parts || []) as Array<{
        text?: string;
        functionCall?: { name?: string; args?: Record<string, unknown> };
      }>;

      const functionCalls = candidateParts.filter(p => Boolean(p.functionCall?.name));
      const textParts = candidateParts.map(p => p.text || '').filter(Boolean);
      if (textParts.length > 0) {
        finalSummaryPl = textParts.join('\n').trim();
      }

      if (functionCalls.length === 0) {
        break;
      }

      contents.push({
        role: 'model',
        parts: candidateParts as Array<Record<string, unknown>>,
      });

      const responseParts: Array<Record<string, unknown>> = [];
      for (const part of functionCalls) {
        const fnName = part.functionCall!.name!;
        const fnArgs = (part.functionCall!.args || {}) as Record<string, unknown>;
        toolsUsed.push(fnName);
        const toolResult = await executeReconciliationTool(fnName, fnArgs, toolCtx);
        responseParts.push({
          functionResponse: {
            name: fnName,
            response: toolResult,
          },
        });
      }

      contents.push({
        role: 'user',
        parts: responseParts,
      });
    }
  } catch (err) {
    console.warn('[ReconciliationOrchestratorAgent] Błąd pętli Function Calling (zachowuję wynik deterministyczny):', err);
  }

  // Jeśli Orkiestrator wypracował zweryfikowaną Serię Dopasowań, zastosuj najlepszy wariant na wyniku
  if (toolCtx.validatedProposals.length > 0) {
    const sortedProposals = [...toolCtx.validatedProposals].sort((a, b) => {
      if (b.coverage_pct !== a.coverage_pct) return b.coverage_pct - a.coverage_pct;
      return a.financial_deviation_net - b.financial_deviation_net;
    });
    const bestProposal = sortedProposals[0];

    const bestSim = simulateGlobalPairingSeriesDeterministic(toolCtx, {
      label: bestProposal.label,
      rationale_pl: bestProposal.rationale_pl,
      assignments: bestProposal.steps.map(s => ({
        invoice_item_index: s.invoice_item_index,
        semantic_explanation_pl: s.semantic_explanation_pl,
        web_search_proof: s.web_search_proof,
        allocations: s.matched_deliveries.map(md => ({
          reconciliation_id: md.reconciliation_id,
          lp: md.lp,
          quantity: md.quantity,
          match_track: md.match_track,
        })),
      })),
      transport_mode:
        bestProposal.transport_resolution?.mode === 'ASSIGNED_TO_SITE'
          ? 'ASSIGNED_TO_SITE'
          : 'PROPORTIONAL_SPLIT',
      transport_site_id: bestProposal.transport_resolution?.target_site_id || null,
      save_as_proposal: false,
    });

    if (bestSim.ok && bestSim.simulatedResult) {
      workingResult = {
        ...bestSim.simulatedResult,
        pairing_proposals: sortedProposals.slice(0, 3),
        orchestrator_trace: {
          ran_at: new Date().toISOString(),
          tools_used: Array.from(new Set(toolsUsed)),
          summary_pl: finalSummaryPl || bestProposal.rationale_pl,
          used_web_search: toolCtx.usedWebSearch,
          used_python_sandbox: toolCtx.usedPythonSandbox,
        },
      };

      for (const al of bestProposal.learned_aliases || []) {
        learnedAliases.push(al);
      }

      // Zapisz wyuczone aliasy jeśli włączone i faktura nie ma konfliktu cenowego
      if (
        persistAliases &&
        learnedAliases.length > 0 &&
        workingResult.vendor_nip &&
        workingResult.overall_status === 'FULLY_MATCHED' &&
        !workingResult.pending_monika_alert
      ) {
        const { VendorMemoryAgent } = await import('./vendor-memory.agent');
        const sanitizedNip = workingResult.vendor_nip.replace(/\D/g, '');
        for (const pair of learnedAliases) {
          const wzKey = VendorMemoryAgent.cleanKey(pair.wz_name);
          const invKey = VendorMemoryAgent.cleanKey(pair.invoice_name);
          if (!wzKey || !invKey || wzKey === invKey) continue;
          await VendorMemoryAgent.saveLearnedRule(
            {
              vendor_nip: sanitizedNip,
              vendor_raw_name: pair.wz_name,
              clean_lookup_key: wzKey,
              aliases: [pair.invoice_name],
              alias_keys: [invKey],
              vendor_invoiced_unit: 'szt',
              canonical_product_id: `MAT-ORCH-${wzKey.slice(0, 20)}`,
              canonical_name: pair.wz_name,
              pesam_accounting_unit: 'szt',
              conversion_rule: {
                multiplier: 1,
                formula: '1:1 (Alias wyuczony przez Orkiestratora Rozliczeń)',
                operation: 'STATIC',
              },
              confidence_score: 0.95,
              learned_source: 'AUTO_GEOMETRY_DISCOVERY',
              usage_count: 1,
              last_used_at: new Date().toISOString(),
            },
            workingResult.vendor_name
          ).catch(() => {});
        }
      }
    }
  } else {
    workingResult = {
      ...workingResult,
      orchestrator_trace: {
        ran_at: new Date().toISOString(),
        tools_used: Array.from(new Set(toolsUsed)),
        summary_pl: finalSummaryPl || 'Orkiestrator przeanalizował dostępne dokumenty dostawcy.',
        used_web_search: toolCtx.usedWebSearch,
        used_python_sandbox: toolCtx.usedPythonSandbox,
      },
    };
  }

  return {
    updatedResult: workingResult,
    orchestratorRan: true,
    toolsUsed: Array.from(new Set(toolsUsed)),
    learnedAliases,
  };
}
