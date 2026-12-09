// src/lib/biuro/v2/site-brain-coordinator.agent.ts
//
// Główny Orkiestrator "Rozlicz budowę (V2)" — Cebula A2A:
// 0. Dociąga ewentualną resztkę z kolejki paczkowej 2. Toku (<10 plików).
// 1. Krok 0 (Bramka Aliasów WYŁĄCZNIE dla Faktur Końcowych):
//    jeśli Faktura Końcowa ma niepotwierdzony przez Biuro opis budowy od dostawcy,
//    zwraca listę szybkich potwierdzeń z gotową podpowiedzią z WZ kierowców.
// 2. Pobiera 2 Pierścienie (Pierścień Budowy + Pierścień Kontrahenta) przez `biuro-data-scout`.
// 3. Warstwa 0 zł: `biuro-pre-reconciler` (Reguły Moniki + GTIN + znane mostki).
// 4. Warstwa Pro (Mózg `gemini-3.1-pro-preview`): łączy pozostałe luki metodą eliminacji
//    z pomocą pracowników A2A (`biuro-graph-inspector`, `biuro-web-verifier`).
// 5. Automatyczna asekuracja (`gemini-4-carbon`): uruchamia się automatycznie, jeśli `3.1 Pro`
//    zostawi otwarte luki mimo wolnego salda dostawcy albo nie przejdzie Krytyka 0 zł!
// 6. Krytyk Rozliczenia 0 zł (`validateSettlementProposalDeterministic`): twardy strażnik na końcu.

import { Type, type FunctionDeclaration } from '@google/genai';
import { adminDb } from '@/lib/firebase/admin';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import { getBiuroAgentsDescriptionForBrain } from '@/lib/agents/registry';
import {
  confirmVendorInvoiceSiteAlias,
  resolveFinalInvoiceSiteAlias,
} from '@/lib/biuro/vendor-site-aliases.service';
import { processPendingEnrichmentBatch } from '@/lib/biuro/v2/enrichment-queue.service';
import { loadVendorEmbeddingBridges } from '@/lib/biuro/v2/embedding-bridges.service';
import {
  runBiuroDataScoutWorker,
  runBiuroGraphInspectorWorker,
  runBiuroPreReconcilerWorker,
  runBiuroWebVerifierWorker,
} from '@/lib/biuro/v2/biuro-a2a-workers';
import { validateSettlementProposalDeterministic } from '@/lib/biuro/v2/settlement-critic.engine';
import type {
  BiuroGraphNode,
  ProposedItemOrContractLink,
  SettleSiteV2Response,
  UnconfirmedInvoiceSiteAliasItem,
  V2InvoiceSettlementResult,
} from '@/types/biuro/knowledgeGraph.types';
import type { VendorNaturalRule } from '@/types/biuro/vendorRule.types';

const ai = getVertexAiClient();
const NODES_COLLECTION = 'biuro_graph_nodes';

const BRAIN_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'call_biuro_graph_inspector',
    description:
      'Wywołuje pracownika A2A `biuro-graph-inspector` — sprawdza otwarte Umowy/Zlecenia kontrahenta (np. Firma Ryszard), Rezerwacje (RO-WZ), obserwacje spoza tabeli (transport w stopce, palety) i konflikty budowy.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'call_biuro_web_verifier',
    description:
      'Wywołuje pracownika A2A `biuro-web-verifier` (Google Search) — rozszyfrowuje nieznaną nazwę handlową (np. "Diva 10x100") z pełnym kontekstem Wiersza 0 i sąsiednich pozycji faktury.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        product_name: { type: Type.STRING },
        expected_dimensions: { type: Type.STRING },
      },
      required: ['product_name'],
    },
  },
  {
    name: 'submit_settlement_proposal_to_critic',
    description:
      'Przekazuje kompletną propozycję spięcia brakujących pozycji faktury do Krytyka Rozliczenia 0 zł. Krytyk sprawdzi salda WZ i Umów, brak podwójnej alokacji i blokadę podwyżki +0,01 zł.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        human_explanation_pl: {
          type: Type.STRING,
          description:
            'Krótkie, ludzkie 2-3 zdaniowe wyjaśnienie dla Moniki oparte na wszystkich nitkach Grafu (np. ile pozycji się zgadza, jaki rabat, jaka para została i co się domknie po 1 kliku).',
        },
        additional_links: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              invoice_item_lp: { type: Type.INTEGER },
              target_node_id: { type: Type.STRING },
              target_item_lp: { type: Type.INTEGER, nullable: true },
              allocated_qty: { type: Type.NUMBER },
              allocated_net: { type: Type.NUMBER },
              track: { type: Type.STRING, description: 'RAW, NORMALIZED lub CONTRACT' },
              match_reason: {
                type: Type.STRING,
                description: 'ELIMINATION_AND_MATH, WEB_VERIFIED_SEMANTIC lub CONTRACT_SCOPE_MATCH',
              },
              web_search_proof: { type: Type.STRING, nullable: true },
            },
            required: ['invoice_item_lp', 'target_node_id', 'allocated_qty', 'allocated_net', 'track', 'match_reason'],
          },
        },
      },
      required: ['human_explanation_pl', 'additional_links'],
    },
  },
];

async function runBrainLoopWithModel(params: {
  model: string;
  invoiceNode: BiuroGraphNode;
  twoRingTargets: BiuroGraphNode[];
  preReport: ReturnType<typeof runBiuroPreReconcilerWorker>;
  vendorRule: VendorNaturalRule | null;
}): Promise<{
  links: ProposedItemOrContractLink[];
  humanExplanationPl: string;
  critic: ReturnType<typeof validateSettlementProposalDeterministic>;
}> {
  const { model, invoiceNode, twoRingTargets, preReport, vendorRule } = params;

  const baseLinks = [...preReport.deterministicLinks];
  let bestLinks = [...baseLinks];
  let bestExplanation = '';
  let bestCritic = validateSettlementProposalDeterministic({
    invoiceNode,
    targetNodes: twoRingTargets,
    proposedLinks: bestLinks,
    vendorRule,
  });

  const compactInvoiceSummary = {
    node_id: invoiceNode.node_id,
    document_number: invoiceNode.parties_and_site_context.document_number,
    vendor: invoiceNode.parties_and_site_context.vendor,
    site: invoiceNode.parties_and_site_context.site_resolution.declared_site_name,
    table_header_row0: invoiceNode.spatial_and_situational_map.table_header_row0,
    outside_table_observations: invoiceNode.spatial_and_situational_map.outside_table_observations,
    unmatched_items: invoiceNode.items
      .filter(it => preReport.unmatchedInvoiceLps.includes(it.lp))
      .map(it => ({
        lp: it.lp,
        raw_name: it.raw_from_paper.raw_name,
        qty: it.raw_from_paper.quantity,
        unit: it.raw_from_paper.unit,
        unit_price_net: it.raw_from_paper.unit_price_net,
        total_net: it.raw_from_paper.total_net,
        dimensions: it.semantic_and_context.dimensions_normalized,
        category: it.semantic_and_context.category,
      })),
  };

  const systemInstruction = `Jesteś Mózgiem Koordynatorem rozliczeń w systemie PESAM (Tryb V2).
Dostępni pracownicy A2A:
${getBiuroAgentsDescriptionForBrain()}

ZASADY:
1. Warstwa 0 zł spięła już ${preReport.matchedRatio} pozycji (mediana rabatu: ${preReport.medianMatchedDiscountPct ?? 'brak'}%).
2. Twoim zadaniem jest domknąć TYLKO pozostałe luki metodą eliminacji na Grafie (zgodność ilości, wymiaru, budowy, rabatu lub Umowy kontrahenta z Pierścienia Kontrahenta).
3. Jeśli nazwa handlowa jest nieznana (np. "Diva 10x100"), a matematyka/wymiary wskazują silnego kandydata na WZ, użyj call_biuro_web_verifier (Google Search).
4. Jeśli w grę wchodzi usługa lub brak WZ, użyj call_biuro_graph_inspector aby sprawdzić otwarte Umowy (np. Firma Ryszard) lub Rezerwacje.
5. ZAWSZE zatwierdź wynik przez submit_settlement_proposal_to_critic. NIGDY nie proponuj podwyżki ceny FV > WZ ani przekroczenia limitu Umowy.`;

  const contents: Array<{ role: string; parts: Array<Record<string, any>> }> = [
    {
      role: 'user',
      parts: [
        {
          text: `Rozwiąż pozostałe luki faktury:\n${JSON.stringify(
            {
              invoice: compactInvoiceSummary,
              pre_reconciler_matched_ratio: preReport.matchedRatio,
              median_matched_discount_pct: preReport.medianMatchedDiscountPct,
              elimination_candidates: preReport.eliminationCandidates,
              available_targets_two_rings: preReport.availableTargetSummary,
            },
            null,
            2
          )}`,
        },
      ],
    },
  ];

  const neighborNames = invoiceNode.items.map(it => it.raw_from_paper.raw_name);

  for (let turn = 0; turn < 5; turn++) {
    const response = await generateContentWithRetry(
      ai,
      {
        model,
        contents: contents as any,
        config: {
          systemInstruction,
          temperature: 0.1,
          tools: [{ functionDeclarations: BRAIN_TOOL_DECLARATIONS }],
        },
      },
      {
        label: `SiteBrainV2(${model}):${invoiceNode.parties_and_site_context.document_number || invoiceNode.node_id}:t${turn}`,
        fallbackModels: model === AI_MODELS.PRO_ARBITER ? [AI_MODELS.PRO_FALLBACK] : [AI_MODELS.PRO_ARBITER],
      }
    );

    const calls = response.functionCalls || [];
    if (calls.length === 0) break;

    const modelParts = response.candidates?.[0]?.content?.parts || [];
    contents.push({ role: 'model', parts: modelParts as any });

    const responseParts: Array<Record<string, any>> = [];

    for (const fc of calls) {
      const args = (fc.args || {}) as Record<string, any>;
      let toolResult: Record<string, any> = {};

      if (fc.name === 'call_biuro_graph_inspector') {
        toolResult = await runBiuroGraphInspectorWorker({
          invoiceNode,
          candidateNodes: twoRingTargets,
        });
      } else if (fc.name === 'call_biuro_web_verifier') {
        toolResult = await runBiuroWebVerifierWorker({
          productName: String(args.product_name || ''),
          row0Headers: invoiceNode.spatial_and_situational_map.table_header_row0,
          neighborItems: neighborNames,
          expectedDimensions: args.expected_dimensions ? String(args.expected_dimensions) : null,
        });
      } else if (fc.name === 'submit_settlement_proposal_to_critic') {
        const additional: ProposedItemOrContractLink[] = Array.isArray(args.additional_links)
          ? args.additional_links.map((l: any) => ({
              invoice_item_lp: Number(l.invoice_item_lp),
              target_node_id: String(l.target_node_id),
              target_item_lp: l.target_item_lp === null || l.target_item_lp === undefined ? null : Number(l.target_item_lp),
              allocated_qty: Number(l.allocated_qty),
              allocated_net: Number(l.allocated_net),
              track: (l.track === 'NORMALIZED' || l.track === 'CONTRACT' ? l.track : 'RAW') as ProposedItemOrContractLink['track'],
              match_reason: (l.match_reason || 'ELIMINATION_AND_MATH') as ProposedItemOrContractLink['match_reason'],
              web_search_proof: l.web_search_proof || null,
            }))
          : [];

        const mergedLinks = [...baseLinks, ...additional];
        const criticRes = validateSettlementProposalDeterministic({
          invoiceNode,
          targetNodes: twoRingTargets,
          proposedLinks: mergedLinks,
          vendorRule,
        });

        toolResult = criticRes;
        if (
          criticRes.approved ||
          criticRes.unmatchedInvoiceLps.length < bestCritic.unmatchedInvoiceLps.length ||
          (criticRes.hasPriceIncreaseBlock && !bestCritic.hasPriceIncreaseBlock)
        ) {
          bestLinks = mergedLinks;
          bestCritic = criticRes;
          bestExplanation = String(args.human_explanation_pl || '').trim();
        }
      }

      responseParts.push({
        functionResponse: {
          name: fc.name,
          response: toolResult,
        },
      });
    }

    contents.push({ role: 'user', parts: responseParts });
    if (bestCritic.approved) break;
  }

  return {
    links: bestLinks,
    humanExplanationPl: bestExplanation,
    critic: bestCritic,
  };
}

/**
 * Buduje deterministyczne, ludzkie wyjaśnienie 2-3 zdaniowe dla Moniki, jeśli model nie zwrócił własnego
 * lub gdy parę wykryto czystą eliminacją.
 */
export function buildDefaultHumanExplanationPl(params: {
  invoiceNode: BiuroGraphNode;
  preReport: ReturnType<typeof runBiuroPreReconcilerWorker>;
  critic: ReturnType<typeof validateSettlementProposalDeterministic>;
}): string {
  const { invoiceNode, preReport, critic } = params;
  const siteName =
    invoiceNode.parties_and_site_context.site_resolution.declared_site_name || 'wybranej budowie';
  const bridge = critic.verifiedBridgesToLearn[0];

  if (critic.hasPriceIncreaseBlock) {
    return critic.errors.join(' ');
  }

  if (bridge && bridge.bridgeKind === 'SERVICE_TO_CONTRACT') {
    return `Faktura ${invoiceNode.parties_and_site_context.document_number || ''} (${bridge.allocatedNet.toFixed(2)} zł netto) pasuje do wgranej umowy/zlecenia „${bridge.targetRawName}” tego kontrahenta i mieści się w limicie umowy. Jedno kliknięcie „Tak” domknie rozliczenie na zielono i zapamięta powiązanie.`;
  }

  if (bridge) {
    const discTxt =
      preReport.medianMatchedDiscountPct !== null
        ? ` (rabat ok. ${preReport.medianMatchedDiscountPct}%)`
        : '';
    return `Na tej fakturze na budowę ${siteName} zgadza się już ${preReport.matchedRatio} pozycji${discTxt}. Została para: na FV jest „${bridge.invoiceRawName}” (${bridge.allocatedQty}), a na WZ „${bridge.targetRawName}”${bridge.webSearchProof ? ` (${bridge.webSearchProof})` : ''}. Jeśli potwierdzisz to powiązanie 1 klikiem, cała faktura i WZ domkną się na zielono (0,00 zł różnicy) i Graf zapamięta ten mostek na przyszłość.`;
  }

  if (critic.approved) {
    return `Faktura ${invoiceNode.parties_and_site_context.document_number || ''} została w 100% deterministycznie rozliczona z dokumentami na budowie ${siteName} (0,00 zł różnicy).`;
  }

  return `Pozostało ${critic.unmatchedInvoiceLps.length} niesparowanych pozycji na łączną kwotę ${critic.remainingInvoiceGapNet.toFixed(2)} zł netto.`;
}

/**
 * Główny punkt wejścia endpointu `POST /api/biuro/v2/settle-site`.
 */
export async function runSiteBrainSettlementV2(params: {
  siteId: string;
  invoiceIds?: string[];
  confirmedInvoiceAliases?: Array<{
    vendorNip: string;
    vendorName?: string | null;
    rawVendorPhrase: string;
    targetSiteId: string;
    targetSiteName: string;
  }>;
}): Promise<SettleSiteV2Response> {
  // 1. Zapisz aliasy Faktur Końcowych zatwierdzone właśnie przez Monikę w Kroku 0
  if (params.confirmedInvoiceAliases && params.confirmedInvoiceAliases.length > 0) {
    for (const al of params.confirmedInvoiceAliases) {
      await confirmVendorInvoiceSiteAlias({
        vendorNip: al.vendorNip,
        vendorName: al.vendorName || null,
        rawVendorPhrase: al.rawVendorPhrase,
        targetSiteId: al.targetSiteId,
        targetSiteName: al.targetSiteName,
      });
    }
  }

  // 2. Dociągnij zaległą resztkę (<10 szt.) z kolejki paczkowej 2. Toku dla tej budowy
  const batchRes = await processPendingEnrichmentBatch({
    limit: 15,
    siteIdFilter: params.siteId,
  });

  // 3. Pobierz otwarte węzły Faktur (przypisane do tej budowy lub wskazane w invoiceIds, lub nieprzypisane z opisem budowy)
  const nodesSnap = await adminDb
    .collection(NODES_COLLECTION)
    .where('billing_status', 'in', ['OPEN', 'PARTIALLY_BILLED'])
    .limit(150)
    .get();

  const allOpenNodes = nodesSnap.docs.map(d => d.data() as BiuroGraphNode);
  const invoiceIdFilter =
    params.invoiceIds && params.invoiceIds.length > 0 ? new Set(params.invoiceIds) : null;

  const targetInvoices = allOpenNodes.filter(n => {
    const isInv =
      n.accounting_group === 'FINAL_INVOICE_FOR_WZ' ||
      n.accounting_group === 'DIRECT_INVOICE_NO_WZ' ||
      n.accounting_group === 'PAPER_INVOICE_FROM_FIELD';
    if (!isInv) return false;
    if (invoiceIdFilter) {
      return (
        invoiceIdFilter.has(n.origin_and_file.source_doc_id) ||
        invoiceIdFilter.has(n.node_id) ||
        (n.parties_and_site_context.document_number
          ? invoiceIdFilter.has(n.parties_and_site_context.document_number)
          : false)
      );
    }
    return n.resolved_site_id === params.siteId || (!n.resolved_site_id && Boolean(n.parties_and_site_context.site_resolution.printed_site_hint_on_paper));
  });

  // 4. KROK 0 — Bramka Aliasów WYŁĄCZNIE dla Faktur Końcowych!
  const unconfirmedAliases: UnconfirmedInvoiceSiteAliasItem[] = [];
  for (const inv of targetInvoices) {
    if (inv.accounting_group !== 'FINAL_INVOICE_FOR_WZ') continue;
    const printedPhrase = inv.parties_and_site_context.site_resolution.printed_site_hint_on_paper;
    if (!printedPhrase || !inv.vendor_nip) continue;
    // Jeśli Monika już jawnie przypisała budowę na tej fakturze, nie pytamy ponownie
    if (inv.parties_and_site_context.site_resolution.declared_by_role === 'MONIKA_BIURO' && inv.resolved_site_id) {
      continue;
    }

    const aliasCheck = await resolveFinalInvoiceSiteAlias({
      vendorNip: inv.vendor_nip,
      printedInvoicePhrase: printedPhrase,
    });

    if (aliasCheck.status === 'CONFIRMED' && aliasCheck.record) {
      // Alias był już zatwierdzony przez Biuro -> przypisz automatycznie!
      inv.resolved_site_id = aliasCheck.record.target_site_id;
      inv.parties_and_site_context.site_resolution.declared_site_id = aliasCheck.record.target_site_id;
      inv.parties_and_site_context.site_resolution.declared_site_name = aliasCheck.record.target_site_name;
      inv.parties_and_site_context.site_resolution.declared_by_role = 'ALIAS_AUTO';
      await adminDb.collection(NODES_COLLECTION).doc(inv.node_id).set(
        {
          resolved_site_id: aliasCheck.record.target_site_id,
          parties_and_site_context: inv.parties_and_site_context,
          updated_at: new Date().toISOString(),
        },
        { merge: true }
      );
    } else {
      const sug = aliasCheck.record;
      unconfirmedAliases.push({
        invoiceId: inv.origin_and_file.source_doc_id,
        invoiceNumber: inv.parties_and_site_context.document_number || inv.node_id,
        vendorNip: inv.vendor_nip,
        vendorName: inv.parties_and_site_context.vendor.canonical_name || inv.vendor_nip,
        printedInvoiceSitePhrase: printedPhrase,
        suggestedSiteId: sug?.target_site_id || inv.resolved_site_id || params.siteId,
        suggestedSiteName: sug?.target_site_name || inv.parties_and_site_context.site_resolution.declared_site_name || null,
        suggestionEvidence: sug
          ? `Kierowcy przypisali ${sug.usage_count} WZ z napisem „${sug.raw_vendor_phrase}” od tego dostawcy do budowy ${sug.target_site_name}.`
          : `Nowy opis budowy „${printedPhrase}” na fakturze końcowej tego dostawcy — potwierdź raz dla zapamiętania.`,
      });
    }
  }

  if (unconfirmedAliases.length > 0) {
    return {
      success: true,
      step: 'NEEDS_FINAL_INVOICE_SITE_ALIAS_CONFIRMATION',
      enrichedBeforeRunCount: batchRes.processedCount,
      unconfirmedInvoiceSiteAliases: unconfirmedAliases,
    };
  }

  // 5. Rozlicz faktury należące do tej budowy przez Cebulę A2A (2 Pierścienie!)
  const siteInvoices = targetInvoices.filter(
    inv => invoiceIdFilter !== null || inv.resolved_site_id === params.siteId
  );

  const autoClosedGreenInvoices: V2InvoiceSettlementResult[] = [];
  const needsOneClickMessengerInvoices: V2InvoiceSettlementResult[] = [];
  const blockedPriceIncreaseInvoices: V2InvoiceSettlementResult[] = [];
  const openUnmatchedInvoices: V2InvoiceSettlementResult[] = [];

  for (const inv of siteInvoices) {
    const nip = inv.vendor_nip || '';
    const [scoutRes, bridges, rulesSnap] = await Promise.all([
      runBiuroDataScoutWorker({
        siteId: inv.resolved_site_id || params.siteId,
        vendorNips: nip ? [nip] : [],
      }),
      loadVendorEmbeddingBridges(nip),
      nip
        ? adminDb.collection('biuro_vendor_rules').where('vendor_nip', '==', nip).limit(3).get()
        : Promise.resolve(null),
    ]);

    const vendorRule =
      rulesSnap?.docs
        .map(d => ({ id: d.id, ...(d.data() as Omit<VendorNaturalRule, 'id'>) }))
        .find(r => r.is_active) || null;

    // Warstwa 0 zł: Pre-Reconciler
    const preReport = runBiuroPreReconcilerWorker({
      invoiceNode: inv,
      twoRingTargets: scoutRes.combinedNodes,
      vendorRule,
      bridges,
    });

    const preCritic = validateSettlementProposalDeterministic({
      invoiceNode: inv,
      targetNodes: scoutRes.combinedNodes,
      proposedLinks: preReport.deterministicLinks,
      vendorRule,
    });

    // Jeśli Warstwa 0 zł domknęła 100% na czysto -> 0 zł LLM, zielony automat!
    if (preCritic.approved && !preCritic.requiresMonikaOneClickBridge) {
      autoClosedGreenInvoices.push({
        invoiceId: inv.origin_and_file.source_doc_id,
        invoiceNumber: inv.parties_and_site_context.document_number || inv.node_id,
        invoiceNodeId: inv.node_id,
        status: 'AUTO_CLOSED_GREEN',
        brainModelUsed: 'ZERO_COST_PRE_RECONCILER',
        escalatedToCarbon: false,
        criticApproved: true,
        criticErrors: [],
        humanExplanationPl: buildDefaultHumanExplanationPl({
          invoiceNode: inv,
          preReport,
          critic: preCritic,
        }),
        proposedLinks: preReport.deterministicLinks,
        proposedBridges: [],
      });
      continue;
    }

    // Jeśli brak jakichkolwiek otwartych WZ/Rezerwacji/Umów w obu pierścieniach -> nie marnuj tokenów Pro
    if (scoutRes.combinedNodes.length === 0) {
      openUnmatchedInvoices.push({
        invoiceId: inv.origin_and_file.source_doc_id,
        invoiceNumber: inv.parties_and_site_context.document_number || inv.node_id,
        invoiceNodeId: inv.node_id,
        status: 'OPEN_UNMATCHED',
        brainModelUsed: null,
        escalatedToCarbon: false,
        criticApproved: false,
        criticErrors: ['Brak otwartych dokumentów WZ, Rezerwacji lub Umów tego dostawcy w obu pierścieniach Grafu.'],
        humanExplanationPl: 'Brak otwartych WZ, Rezerwacji ani Umów tego kontrahenta — czekamy na dokument źródłowy z budowy.',
        proposedLinks: preReport.deterministicLinks,
        proposedBridges: [],
      });
      continue;
    }

    // Warstwa Pro: Mózg Koordynator (Gemini 3.1 Pro)
    let activeModel: string = AI_MODELS.PRO_ARBITER;
    let escalatedToCarbon = false;
    let brainOut = await runBrainLoopWithModel({
      model: activeModel,
      invoiceNode: inv,
      twoRingTargets: scoutRes.combinedNodes,
      preReport,
      vendorRule,
    });

    // Automatyczna asekuracja przed błędem 3.1 Pro -> eskalacja do Gemini 4 Carbon!
    if (!brainOut.critic.approved && !brainOut.critic.hasPriceIncreaseBlock) {
      escalatedToCarbon = true;
      activeModel = 'gemini-4-carbon';
      const carbonOut = await runBrainLoopWithModel({
        model: activeModel,
        invoiceNode: inv,
        twoRingTargets: scoutRes.combinedNodes,
        preReport,
        vendorRule,
      });
      if (
        carbonOut.critic.approved ||
        carbonOut.critic.unmatchedInvoiceLps.length < brainOut.critic.unmatchedInvoiceLps.length
      ) {
        brainOut = carbonOut;
      }
    }

    const explanation =
      brainOut.humanExplanationPl ||
      buildDefaultHumanExplanationPl({
        invoiceNode: inv,
        preReport,
        critic: brainOut.critic,
      });

    const resultRecord: V2InvoiceSettlementResult = {
      invoiceId: inv.origin_and_file.source_doc_id,
      invoiceNumber: inv.parties_and_site_context.document_number || inv.node_id,
      invoiceNodeId: inv.node_id,
      status: brainOut.critic.hasPriceIncreaseBlock
        ? 'BLOCKED_PRICE_INCREASE'
        : brainOut.critic.approved && !brainOut.critic.requiresMonikaOneClickBridge
        ? 'AUTO_CLOSED_GREEN'
        : brainOut.critic.approved
        ? 'NEEDS_ONE_CLICK_MESSENGER'
        : 'OPEN_UNMATCHED',
      brainModelUsed: activeModel,
      escalatedToCarbon,
      criticApproved: brainOut.critic.approved,
      criticErrors: brainOut.critic.errors,
      humanExplanationPl: explanation,
      proposedLinks: brainOut.links,
      proposedBridges: brainOut.critic.verifiedBridgesToLearn,
    };

    // Zapisz propozycję na węźle faktury, żeby Messenger Decyzji od razu ją wyświetlił
    await adminDb
      .collection(NODES_COLLECTION)
      .doc(inv.node_id)
      .set(
        {
          v2_last_settlement_proposal: resultRecord,
          updated_at: new Date().toISOString(),
        },
        { merge: true }
      )
      .catch(() => {});

    if (resultRecord.status === 'BLOCKED_PRICE_INCREASE') {
      blockedPriceIncreaseInvoices.push(resultRecord);
    } else if (resultRecord.status === 'AUTO_CLOSED_GREEN') {
      autoClosedGreenInvoices.push(resultRecord);
    } else if (resultRecord.status === 'NEEDS_ONE_CLICK_MESSENGER') {
      needsOneClickMessengerInvoices.push(resultRecord);
    } else {
      openUnmatchedInvoices.push(resultRecord);
    }
  }

  return {
    success: true,
    step: 'SETTLEMENT_COMPLETED',
    enrichedBeforeRunCount: batchRes.processedCount,
    autoClosedGreenInvoices,
    needsOneClickMessengerInvoices,
    blockedPriceIncreaseInvoices,
    openUnmatchedInvoices,
  };
}
