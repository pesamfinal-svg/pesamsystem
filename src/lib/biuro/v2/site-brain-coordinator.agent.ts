// src/lib/biuro/v2/site-brain-coordinator.agent.ts
//
// Autonomiczny Mózg Koordynator V2 (z pełnym zlecaniem zadań subagentom A2A + trybem bezpośredniej rozmowy z Moniką):
// - NIE realizuje sztywnego workflow i NIE wymaga żadnych reguł dostawcy wpisanych z góry!
// - Sam decyduje, komu i jakie zadanie zlecić (do 8 kroków rozumowania):
//   1. `delegate_to_data_scout`        -> przeszukuje bazę (również poza bieżącą budową/NIP-em, po frazie, kwocie, kategorii)
//   2. `delegate_to_doc_investigator`  -> wysyła subagenta śledczego z otwartym pytaniem do pełnego drzewa i skanu/PDF dokumentu
//   3. `delegate_to_graph_inspector`   -> bada umowy, rezerwacje, adnotacje poza wykazem i konflikty budów
//   4. `delegate_to_web_verifier`      -> sprawdza nazwy/kody w Google Search w kontekście sąsiednich pozycji
//   5. `run_python_sandbox_task`       -> zleca napisanie i wykonanie w locie dowolnego skryptu w Pythonie
//   6. `record_learned_context_from_monika` -> zapamiętuje alias budowy lub luźną notatkę o kontrahencie z podpowiedzi Moniki
//   7. `submit_settlement_proposal_to_critic` -> weryfikuje hipotezę na twardym Krytyku 0 zł (salda + blokada +0,01 zł).
// - Jeśli Monika otworzy fakturę w Messengerze i sama napisze po ludzku, co z czym połączyć
//   (`runInteractiveBrainWithMonikaInstruction`), Mózg traktuje jej wiadomość jako zlecenie nadrzędne,
//   odnajduje wskazane dokumenty przez subagentów, sprawdza matematykę w Krytyku 0 zł i oddaje gotowy 1-klik.

import { Type, type FunctionDeclaration } from '@google/genai';
import { adminDb } from '@/lib/firebase/admin';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import { getBiuroAgentsDescriptionForBrain } from '@/lib/agents/registry';
import { BIURO_KNOWLEDGE_GRAPH_SKILL_PROMPT } from '@/lib/biuro/v2/knowledge-graph-skill.prompt';
import {
  confirmVendorInvoiceSiteAlias,
  resolveFinalInvoiceSiteAlias,
} from '@/lib/biuro/vendor-site-aliases.service';
import { loadSiteAliases } from '@/lib/biuro/site-aliases';
import { matchSiteFromHint, type SiteRecord } from '@/lib/biuro/site-matcher';
import {
  bootstrapExistingDocumentsIntoV2Graph,
  ensureSingleDocumentEnrichedNow,
  processPendingEnrichmentBatch,
} from '@/lib/biuro/v2/enrichment-queue.service';
import { persistApprovedV2Settlement } from '@/lib/biuro/v2/v2-settlement-persistence.service';
import { loadVendorEmbeddingBridges } from '@/lib/biuro/v2/embedding-bridges.service';
import {
  runBiuroDataScoutWorker,
  runBiuroDocInvestigatorWorker,
  runBiuroGraphInspectorWorker,
  runBiuroPreReconcilerWorker,
  runBiuroPythonSandboxWorker,
  runBiuroWebVerifierWorker,
} from '@/lib/biuro/v2/biuro-a2a-workers';
import { computeDeterministicEdgesBetweenInvoiceAndTargets } from '@/lib/biuro/graph/graph-thread-builder';
import { formatGraphThreadsForBrainPrompt } from '@/lib/biuro/v2/brain-threads-formatter';
import { validateSettlementProposalDeterministic } from '@/lib/biuro/v2/settlement-critic.engine';
import type {
  BiuroGraphEdge,
  BiuroGraphNode,
  ProposedItemOrContractLink,
  SettleSiteV2Response,
  UnconfirmedInvoiceSiteAliasItem,
  V2InvoiceSettlementResult,
} from '@/types/biuro/knowledgeGraph.types';
import type { VendorNaturalRule } from '@/types/biuro/vendorRule.types';

const ai = getVertexAiClient();
const NODES_COLLECTION = 'biuro_graph_nodes';

export interface SettleSiteProgressEvent {
  phase: 'bootstrap' | 'aliases' | 'invoices' | 'brain' | 'critic' | 'saving' | 'done';
  message: string;
  current?: number;
  total?: number;
  invoiceNumber?: string;
}

const BRAIN_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'delegate_to_data_scout',
    description:
      'Zleca subagentowi `biuro-data-scout` przeszukanie bazy dokumentów (WZ, Rezerwacji, CMR, Umów). Możesz rozszerzyć poszukiwania na wszystkie budowy i kontrahentów (`include_all_sites_and_vendors: true`), szukać po frazie tekstu/wymiarze, kategorii lub przybliżonej kwocie.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        site_id: { type: Type.STRING, nullable: true },
        vendor_nip: { type: Type.STRING, nullable: true },
        include_all_sites_and_vendors: {
          type: Type.BOOLEAN,
          description: 'Ustaw true, jeśli dokument może leżeć bez przypisanej budowy, na innej budowie albo pod nieco innym NIP-em.',
        },
        text_or_dimension_query: { type: Type.STRING, nullable: true },
        category_filter: { type: Type.STRING, nullable: true },
        amount_approx_net: { type: Type.NUMBER, nullable: true },
      },
    },
  },
  {
    name: 'delegate_to_doc_investigator',
    description:
      'Zleca subagentowi śledczemu `biuro-doc-investigator` otwarcie pełnego drzewa sekcji ORAZ oryginalnego skanu/PDF wskazanego dokumentu (`target_node_id`) z dowolnym zadaniem w języku naturalnym.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        target_node_id: { type: Type.STRING },
        task_instruction: {
          type: Type.STRING,
          description: 'Konkretne otwarte zadanie śledcze dla subagenta (np. co dokładnie jest napisane w adnotacjach, jaki zakres obejmuje dokument, czy widnieje potwierdzenie odbioru).',
        },
      },
      required: ['target_node_id', 'task_instruction'],
    },
  },
  {
    name: 'delegate_to_graph_inspector',
    description:
      'Zleca subagentowi `biuro-graph-inspector` przegląd wszystkich otwartych umów/zleceń, rezerwacji, obserwacji spoza wykazu pozycji oraz ewentualnych konfliktów przypisania budów wśród zebranych kandydatów.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'delegate_to_web_verifier',
    description:
      'Zleca subagentowi `biuro-web-verifier` identyfikację nieznanej nazwy handlowej, modelu lub symbolu w Google Search w kontekście sąsiednich pozycji dokumentu.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        product_name: { type: Type.STRING },
        expected_dimensions: { type: Type.STRING, nullable: true },
      },
      required: ['product_name'],
    },
  },
  {
    name: 'run_python_sandbox_task',
    description:
      'Zleca subagentowi analitycznemu napisanie i wykonanie skryptu w Pythonie (np. kombinatoryczne dopasowanie wielu częściowych dostaw do faktury zbiorczej, wyliczenie proporcji, rozbicie kosztów).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        task_objective: {
          type: Type.STRING,
          description: 'Dokładny opis problemu obliczeniowego do rozwiązania w Pythonie.',
        },
      },
      required: ['task_objective'],
    },
  },
  {
    name: 'record_learned_context_from_monika',
    description:
      'Zapisuje wiedzę przekazaną wprost przez człowieka (np. że dane określenie na fakturze dostawcy oznacza konkretną budowę z bazy lub miękką notatkę kontekstową o sposobie fakturowania tego kontrahenta).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        raw_vendor_site_phrase: { type: Type.STRING, nullable: true },
        target_site_id: { type: Type.STRING, nullable: true },
        target_site_name: { type: Type.STRING, nullable: true },
        soft_vendor_hint_note: { type: Type.STRING, nullable: true },
      },
    },
  },
  {
    name: 'submit_settlement_proposal_to_critic',
    description:
      'Przekazuje wypracowaną propozycję połączeń do matematycznego Krytyka Rozliczenia 0 zł (kontrola wolnych sald, brak podwójnej alokacji, blokada podwyżki ceny/limitu od +0,01 PLN).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        human_explanation_pl: {
          type: Type.STRING,
          description:
            'Krótkie, naturalne wyjaśnienie po polsku dla Moniki: co i na jakiej podstawie połączono, które nitki się zgadzają i co domknie się po 1 kliku.',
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
            required: [
              'invoice_item_lp',
              'target_node_id',
              'allocated_qty',
              'allocated_net',
              'track',
              'match_reason',
            ],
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
  initialTargets: BiuroGraphNode[];
  preReport: ReturnType<typeof runBiuroPreReconcilerWorker>;
  computedEdges?: BiuroGraphEdge[];
  optionalVendorHint?: VendorNaturalRule | null;
  monikaDirectInstruction?: string | null;
  activeSites?: Array<{ id: string; name: string }>;
  maxTurns?: number;
  wallClockBudgetMs?: number;
  onProgress?: (ev: SettleSiteProgressEvent) => void;
  invoiceProgressContext?: { current: number; total: number; invoiceNumber: string };
}): Promise<{
  links: ProposedItemOrContractLink[];
  humanExplanationPl: string;
  delegatedToolsLog: string[];
  critic: ReturnType<typeof validateSettlementProposalDeterministic>;
}> {
  const {
    model,
    invoiceNode,
    preReport,
    optionalVendorHint = null,
    monikaDirectInstruction = null,
    activeSites = [],
  } = params;

  // Dynamiczna pula węzłowa — Mózg może ją sam poszerzać w trakcie pracy przez `delegate_to_data_scout`!
  const targetPoolById = new Map<string, BiuroGraphNode>(
    params.initialTargets.map(n => [n.node_id, n])
  );

  const baseLinks = monikaDirectInstruction ? [] : [...preReport.deterministicLinks];
  let bestLinks = [...baseLinks];
  let bestExplanation = '';
  const delegatedToolsLog: string[] = [];

  let bestCritic = validateSettlementProposalDeterministic({
    invoiceNode,
    targetNodes: Array.from(targetPoolById.values()),
    proposedLinks: bestLinks,
    vendorRule: null, // Żadna stara reguła nigdy nie blokuje pracy Mózgu!
  });

  const compactInvoiceSummary = {
    node_id: invoiceNode.node_id,
    document_number: invoiceNode.parties_and_site_context.document_number,
    vendor: {
      nip: invoiceNode.parties_and_site_context.vendor.nip,
      name: invoiceNode.parties_and_site_context.vendor.canonical_name,
    },
    current_site: invoiceNode.parties_and_site_context.site_resolution,
    spatial_summary: invoiceNode.spatial_and_situational_map.spatial_map_summary,
    table_header_row0: invoiceNode.spatial_and_situational_map.table_header_row0,
    outside_table_observations: invoiceNode.spatial_and_situational_map.outside_table_observations,
    all_items: invoiceNode.items.map(it => ({
      lp: it.lp,
      already_matched_in_pre_pass: !preReport.unmatchedInvoiceLps.includes(it.lp) && !monikaDirectInstruction,
      raw_name: it.raw_from_paper.raw_name,
      gtin: it.raw_from_paper.gtin || null,
      pkwiu: it.raw_from_paper.pkwiu || null,
      qty: it.raw_from_paper.quantity,
      unit: it.raw_from_paper.unit,
      unit_price_net: it.raw_from_paper.unit_price_net,
      total_net: it.raw_from_paper.total_net,
      unit_price_gross: it.raw_from_paper.unit_price_gross ?? null,
      total_gross: it.raw_from_paper.total_gross ?? null,
      vat_amount: it.raw_from_paper.vat_amount ?? null,
      column_values_with_legend: it.raw_from_paper.column_values_with_legend ?? null,
      normalized_pesam: it.normalized_pesam,
      dimensions: it.semantic_and_context.dimensions_normalized,
      category: it.semantic_and_context.category,
      contextual_meaning: it.semantic_and_context.contextual_meaning_pl,
    })),
  };

  const optionalHistoryContext = optionalVendorHint?.rule_text_pl
    ? `\nOPCJONALNA LUŹNA NOTATKA Z HISTORII KONTRAHENTA (traktuj wyłącznie jako miękką podpowiedź, nigdy jako ograniczenie): "${optionalVendorHint.rule_text_pl}"`
    : '';

  const monikaPriorityBlock = monikaDirectInstruction
    ? `\nBEZPOŚREDNIE POLECENIE OD MONIKI (KSIĘGOWOŚĆ) — MA NAJWYŻSZY PRIORYTET:
"${monikaDirectInstruction}"
Wykonaj dokładnie intencję Moniki: jeśli wskazuje dokument z innej budowy, innego typu (np. CMR, umowę, pokwitowanie) lub tłumaczy nazwę budowy/towaru — wyślij swoich subagentów (delegate_to_data_scout z include_all_sites_and_vendors: true, delegate_to_doc_investigator, record_learned_context_from_monika), znajdź właściwe węzły i złóż kompletne spięcie dla całej faktury.`
    : '';

  const systemInstruction = `Jesteś autonomicznym Mózgiem Koordynatorem rozliczeń w systemie PESAM.
NIE realizujesz sztywnego scenariusza — sam planujesz śledztwo i zlecasz otwarte zadania swoim subagentom A2A.

${BIURO_KNOWLEDGE_GRAPH_SKILL_PROMPT}

ZAREJESTROWANE KARTY AGENTÓW A2A:
${getBiuroAgentsDescriptionForBrain()}
${optionalHistoryContext}
${monikaPriorityBlock}

ZASADY WYKONAWCZE:
1. Na starcie dostajesz pełną mapę deterministycznych nitek powiązań (\`computed_graph_threads\` — co z czym się łączy i po jakich sygnałach: nr WZ, GTIN, nazwa, wymiar, ilość, cena, rabat, wektor) zbudowaną z podstawowych danych dokumentów. Na tej podstawie SAM układasz plan działania.
2. NIE żądaj ponownego skanowania dokumentów na ślepo — najpierw wykorzystaj dane z \`computed_graph_threads\` i \`currently_loaded_candidate_nodes\`. Dopiero gdy dla konkretnej WZ/Faktury brakuje informacji albo podejrzewasz błąd OCR / dopisek ręczny / ukryty rabat, wyślij \`delegate_to_doc_investigator\` na ten konkretny \`target_node_id\`, aby obejrzał oryginalny skan/PDF.
3. Gdy początkowa pula kandydatów nie pokrywa faktury, wyślij \`delegate_to_data_scout\` (np. z \`include_all_sites_and_vendors: true\`, frazą lub przybliżoną kwotą).
4. Zwracaj uwagę na dwa tory jednostek w Gałęzi 5: jeśli dokument wydania ma opakowania, a faktura sztuki/m2/mb (lub odwrotnie), sprawdź Tor \`normalized_pesam\` i ustaw w propozycji \`track: "NORMALIZED"\`. Jeśli łączysz z umową/zleceniem (\`CONTRACT_AGREEMENT\`), ustaw \`track: "CONTRACT"\` i \`target_item_lp: null\`.
5. Zawsze zweryfikuj kompletną propozycję przez \`submit_settlement_proposal_to_critic\`. Jeśli Krytyk zgłosi błędy w \`errors\`, popraw hipotezę i wyślij ponownie.`;

  const summarizePoolForPrompt = () =>
    Array.from(targetPoolById.values()).map(t => ({
      node_id: t.node_id,
      group: t.accounting_group,
      doc_number: t.parties_and_site_context?.document_number,
      raw_title: t.accounting_classification?.raw_document_title,
      vendor_name: t.parties_and_site_context?.vendor?.canonical_name,
      site_name: t.parties_and_site_context?.site_resolution?.declared_site_name,
      printed_site_hint: t.parties_and_site_context?.site_resolution?.printed_site_hint_on_paper,
      open_unbilled_net: t.financial_and_threads_summary?.open_unbilled_net,
      table_header_row0: t.spatial_and_situational_map?.table_header_row0 ?? null,
      contract_terms: t.spatial_and_situational_map?.contract_terms,
      items_preview: (t.items || []).slice(0, 15).map(i => ({
        lp: i.lp,
        raw_name: i.raw_from_paper.raw_name,
        rem_raw_qty: i.billing_allocation_state.remaining_raw_qty,
        raw_unit: i.raw_from_paper.unit,
        raw_price_net: i.raw_from_paper.unit_price_net,
        raw_price_gross: i.raw_from_paper.unit_price_gross ?? null,
        raw_total_net: i.raw_from_paper.total_net ?? null,
        raw_total_gross: i.raw_from_paper.total_gross ?? null,
        column_values_with_legend: i.raw_from_paper.column_values_with_legend ?? null,
        norm_qty_rem: i.billing_allocation_state.remaining_norm_qty,
        norm_unit: i.normalized_pesam.unit,
        norm_price_net: i.normalized_pesam.unit_price_net,
        conversion_formula: i.normalized_pesam.conversion_formula,
      })),
    }));

  const effectiveEdges =
    params.computedEdges && params.computedEdges.length > 0
      ? params.computedEdges
      : computeDeterministicEdgesBetweenInvoiceAndTargets({
          invoiceNode,
          candidateTargets: Array.from(targetPoolById.values()),
          bridges: [],
        });

  const computedGraphThreads = formatGraphThreadsForBrainPrompt({
    invoiceNode,
    targetNodes: Array.from(targetPoolById.values()),
    edges: effectiveEdges,
    maxThreads: 60,
  });

  const contents: Array<{ role: string; parts: Array<Record<string, any>> }> = [
    {
      role: 'user',
      parts: [
        {
          text: JSON.stringify(
            {
              invoice: compactInvoiceSummary,
              monika_direct_instruction: monikaDirectInstruction,
              active_sites_dictionary: activeSites,
              computed_graph_threads: computedGraphThreads,
              pre_reconciler_0zl_snapshot: {
                matched_ratio: preReport.matchedRatio,
                median_matched_discount_pct: preReport.medianMatchedDiscountPct,
                deterministic_links: baseLinks,
                elimination_candidates: preReport.eliminationCandidates,
              },
              currently_loaded_candidate_nodes: summarizePoolForPrompt(),
            },
            null,
            2
          ),
        },
      ],
    },
  ];

  const neighborNames = invoiceNode.items.map(it => it.raw_from_paper.raw_name);
  const maxTurns = Math.min(Math.max(params.maxTurns ?? 4, 1), 8);
  const wallClockBudgetMs = params.wallClockBudgetMs ?? 40000;
  const loopStartedAt = Date.now();

  for (let turn = 0; turn < maxTurns; turn++) {
    if (Date.now() - loopStartedAt > wallClockBudgetMs) {
      break;
    }
    const ctxPrefix = params.invoiceProgressContext
      ? `Faktura ${params.invoiceProgressContext.current}/${params.invoiceProgressContext.total} (${params.invoiceProgressContext.invoiceNumber}): `
      : '';
    params.onProgress?.({
      phase: 'brain',
      message: `${ctxPrefix}tura Mózgu ${turn + 1}/${maxTurns} (${model})...`,
      ...params.invoiceProgressContext,
    });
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
        fallbackModels:
          model === AI_MODELS.PRO_ARBITER ? [AI_MODELS.PRO_FALLBACK] : [AI_MODELS.PRO_ARBITER],
      }
    );

    const calls = response.functionCalls || [];
    if (calls.length === 0) {
      if (!bestExplanation && response.text?.trim()) {
        bestExplanation = response.text.trim();
      }
      break;
    }

    const modelParts = response.candidates?.[0]?.content?.parts || [];
    contents.push({ role: 'model', parts: modelParts as any });

    const responseParts: Array<Record<string, any>> = [];

    for (const fc of calls) {
      const args = (fc.args || {}) as Record<string, any>;
      delegatedToolsLog.push(fc.name || 'unknown_tool');
      const ctxPrefix = params.invoiceProgressContext
        ? `Faktura ${params.invoiceProgressContext.current}/${params.invoiceProgressContext.total} (${params.invoiceProgressContext.invoiceNumber}): `
        : '';
      params.onProgress?.({
        phase: 'brain',
        message: `${ctxPrefix}agent ${fc.name || 'unknown_tool'}...`,
        ...params.invoiceProgressContext,
      });
      let toolResult: Record<string, any> = {};

      if (fc.name === 'delegate_to_data_scout') {
        const scoutOut = await runBiuroDataScoutWorker({
          siteId: args.site_id ? String(args.site_id) : null,
          vendorNips: args.vendor_nip
            ? [String(args.vendor_nip)]
            : invoiceNode.vendor_nip
              ? [invoiceNode.vendor_nip]
              : [],
          includeAllSitesAndVendors: Boolean(args.include_all_sites_and_vendors),
          textOrDimQuery: args.text_or_dimension_query ? String(args.text_or_dimension_query) : null,
          categoryFilter: args.category_filter ? String(args.category_filter) : null,
          amountApproxNet:
            typeof args.amount_approx_net === 'number' ? args.amount_approx_net : null,
        });
        for (const n of scoutOut.combinedNodes) {
          targetPoolById.set(n.node_id, n);
        }
        toolResult = {
          newly_loaded_count: scoutOut.combinedNodes.length,
          candidates: summarizePoolForPrompt(),
        };
      } else if (fc.name === 'delegate_to_doc_investigator') {
        toolResult = await runBiuroDocInvestigatorWorker({
          targetNodeId: String(args.target_node_id || ''),
          taskInstructionFromBrain: String(args.task_instruction || ''),
        });
      } else if (fc.name === 'delegate_to_graph_inspector') {
        toolResult = await runBiuroGraphInspectorWorker({
          invoiceNode,
          candidateNodes: Array.from(targetPoolById.values()),
        });
      } else if (fc.name === 'delegate_to_web_verifier') {
        toolResult = await runBiuroWebVerifierWorker({
          productName: String(args.product_name || ''),
          row0Headers: invoiceNode.spatial_and_situational_map.table_header_row0,
          neighborItems: neighborNames,
          expectedDimensions: args.expected_dimensions ? String(args.expected_dimensions) : null,
        });
      } else if (fc.name === 'run_python_sandbox_task') {
        toolResult = await runBiuroPythonSandboxWorker({
          taskObjectiveFromBrain: String(args.task_objective || ''),
          inputDataJson: {
            invoice: compactInvoiceSummary,
            candidates: summarizePoolForPrompt(),
          },
        });
      } else if (fc.name === 'record_learned_context_from_monika') {
        const savedNotes: string[] = [];
        if (
          args.raw_vendor_site_phrase &&
          args.target_site_id &&
          args.target_site_name &&
          invoiceNode.vendor_nip
        ) {
          await confirmVendorInvoiceSiteAlias({
            vendorNip: invoiceNode.vendor_nip,
            vendorName: invoiceNode.parties_and_site_context.vendor.canonical_name,
            rawVendorPhrase: String(args.raw_vendor_site_phrase),
            targetSiteId: String(args.target_site_id),
            targetSiteName: String(args.target_site_name),
          });
          savedNotes.push(
            `Zapisano alias budowy dla dostawcy: "${args.raw_vendor_site_phrase}" -> "${args.target_site_name}".`
          );
        }
        if (args.soft_vendor_hint_note && invoiceNode.vendor_nip) {
          await adminDb
            .collection('biuro_verified_vendors')
            .doc(invoiceNode.vendor_nip)
            .set(
              {
                v2_monika_conversational_hint: String(args.soft_vendor_hint_note),
                updated_at: new Date().toISOString(),
              },
              { merge: true }
            )
            .catch(() => { });
          savedNotes.push(`Zapamiętano miękką wskazówkę kontekstową dla NIP ${invoiceNode.vendor_nip}.`);
        }
        toolResult = { ok: true, saved: savedNotes };
      } else if (fc.name === 'submit_settlement_proposal_to_critic') {
        const additional: ProposedItemOrContractLink[] = Array.isArray(args.additional_links)
          ? args.additional_links.map((l: any) => ({
            invoice_item_lp: Number(l.invoice_item_lp),
            target_node_id: String(l.target_node_id),
            target_item_lp:
              l.target_item_lp === null || l.target_item_lp === undefined
                ? null
                : Number(l.target_item_lp),
            allocated_qty: Number(l.allocated_qty),
            allocated_net: Number(l.allocated_net),
            track: (
              l.track === 'NORMALIZED' || l.track === 'CONTRACT' ? l.track : 'RAW'
            ) as ProposedItemOrContractLink['track'],
            match_reason: (
              l.match_reason || 'ELIMINATION_AND_MATH'
            ) as ProposedItemOrContractLink['match_reason'],
            web_search_proof: l.web_search_proof || null,
          }))
          : [];

        // Jeśli w additional_links podano nowe spięcie dla lp, zastępuje ono ew. link z baseLinks
        const overriddenLps = new Set(additional.map(a => a.invoice_item_lp));
        const mergedLinks = [
          ...baseLinks.filter(b => !overriddenLps.has(b.invoice_item_lp)),
          ...additional,
        ];

        const criticRes = validateSettlementProposalDeterministic({
          invoiceNode,
          targetNodes: Array.from(targetPoolById.values()),
          proposedLinks: mergedLinks,
          vendorRule: null,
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
    delegatedToolsLog,
    critic: bestCritic,
  };
}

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
    return `Faktura ${invoiceNode.parties_and_site_context.document_number || ''} (${bridge.allocatedNet.toFixed(2)} zł netto) pasuje do dokumentu bazowego „${bridge.targetRawName}” tego kontrahenta i mieści się w jego limicie. Jedno kliknięcie „Tak” domknie rozliczenie na zielono i zapamięta powiązanie.`;
  }

  if (bridge) {
    const discTxt =
      preReport.medianMatchedDiscountPct !== null
        ? ` (odchylenie cenowe spiętych par: ${preReport.medianMatchedDiscountPct}%)`
        : '';
    const softNote =
      critic.softWarningsForMonika.length > 0 ? ` Uwaga: ${critic.softWarningsForMonika[0]}` : '';
    return `Na tej fakturze na budowę ${siteName} spięto już ${preReport.matchedRatio} pozycji${discTxt}. Pozostałą pozycję „${bridge.invoiceRawName}” (${bridge.allocatedQty}) dopasowano do „${bridge.targetRawName}”${bridge.webSearchProof ? ` (${bridge.webSearchProof})` : ''}.${softNote} Kliknij „Tak”, aby zamknąć na zielono i zapisać mostek na przyszłość.`;
  }

  if (critic.approved) {
    return `Faktura ${invoiceNode.parties_and_site_context.document_number || ''} została w 100% rozliczona z dokumentami na budowie ${siteName} (0,00 zł różnicy).`;
  }

  return `Pozostało ${critic.unmatchedInvoiceLps.length} niesparowanych pozycji na łączną kwotę ${critic.remainingInvoiceGapNet.toFixed(2)} zł netto. Możesz napisać poniżej własną wskazówkę dla Mózgu.`;
}

/**
 * Tryb bezpośredniej rozmowy Moniki z Mózgiem na otwartej fakturze w Messengerze:
 * Monika pisze własnymi słowami co z czym połączyć lub gdzie szukać -> Mózg sam wysyła subagentów,
 * weryfikuje wynik przez Krytyka 0 zł i oddaje gotowe spięcie 1-kliku.
 */
export async function runInteractiveBrainWithMonikaInstruction(params: {
  sourceCollection: 'reconciled_invoices' | 'biuro_recovery_queue';
  sourceDocId: string;
  monikaInstruction: string;
  escalateToCarbon?: boolean;
}): Promise<{
  success: boolean;
  settlementResult: V2InvoiceSettlementResult | null;
  delegatedToolsLog: string[];
  error?: string;
}> {
  const { node: inv } = await ensureSingleDocumentEnrichedNow({
    sourceCollection: params.sourceCollection,
    sourceDocId: params.sourceDocId,
  });

  if (!inv) {
    return {
      success: false,
      settlementResult: null,
      delegatedToolsLog: [],
      error: 'Nie znaleziono dokumentu faktury do analizy przez Mózg.',
    };
  }

  const nip = inv.vendor_nip || '';
  if (nip || inv.resolved_site_id) {
    await bootstrapExistingDocumentsIntoV2Graph({
      siteId: inv.resolved_site_id || null,
      vendorNips: nip ? [nip] : [],
      maxDocs: 15,
    }).catch(() => {});
  }

  const [scoutRes, bridges, sitesSnap] = await Promise.all([
    runBiuroDataScoutWorker({
      siteId: inv.resolved_site_id,
      vendorNips: nip ? [nip] : [],
      includeAllSitesAndVendors: true, // Przy ręcznej wskazówce Moniki Zwiadowca od razu otwiera szeroki horyzont!
    }),
    loadVendorEmbeddingBridges(nip),
    adminDb.collection('sites').limit(100).get().catch(() => null),
  ]);

  const activeSites =
    sitesSnap?.docs.map(d => ({
      id: d.id,
      name: String(d.data()?.name || d.id),
    })) || [];

  const computedEdges = computeDeterministicEdgesBetweenInvoiceAndTargets({
    invoiceNode: inv,
    candidateTargets: scoutRes.combinedNodes,
    bridges,
  });

  const preReport = runBiuroPreReconcilerWorker({
    invoiceNode: inv,
    twoRingTargets: scoutRes.combinedNodes,
    edges: computedEdges,
    bridges,
  });

  let activeModel: string = AI_MODELS.PRO_ARBITER;
  let escalatedToCarbon = false;

  let brainOut = await runBrainLoopWithModel({
    model: activeModel,
    invoiceNode: inv,
    initialTargets: scoutRes.combinedNodes,
    preReport,
    computedEdges,
    monikaDirectInstruction: params.monikaInstruction,
    activeSites,
    maxTurns: 4,
    wallClockBudgetMs: 40000,
  });

  if (params.escalateToCarbon && !brainOut.critic.approved && !brainOut.critic.hasPriceIncreaseBlock) {
    escalatedToCarbon = true;
    activeModel = AI_MODELS.DEEP_SOLVER_ULTIMATE;
    const carbonOut = await runBrainLoopWithModel({
      model: activeModel,
      invoiceNode: inv,
      initialTargets: scoutRes.combinedNodes,
      preReport,
      computedEdges,
      monikaDirectInstruction: params.monikaInstruction,
      activeSites,
      maxTurns: 2,
      wallClockBudgetMs: 30000,
    });
    if (
      carbonOut.critic.approved ||
      carbonOut.critic.unmatchedInvoiceLps.length <= brainOut.critic.unmatchedInvoiceLps.length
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
    delegatedToolsLog: brainOut.delegatedToolsLog,
  };

  await adminDb
    .collection(NODES_COLLECTION)
    .doc(inv.node_id)
    .set(
      {
        v2_last_settlement_proposal: resultRecord,
        v2_last_monika_instruction: params.monikaInstruction,
        updated_at: new Date().toISOString(),
      },
      { merge: true }
    )
    .catch(() => { });

  return {
    success: true,
    settlementResult: resultRecord,
    delegatedToolsLog: brainOut.delegatedToolsLog,
  };
}

/**
 * Hurtowe rozliczanie wybranej budowy (`POST /api/biuro/v2/settle-site`).
 */
export async function runSiteBrainSettlementV2(params: {
  siteId: string;
  invoiceIds?: string[];
  skipBootstrap?: boolean;
  skipSiteAliasPause?: boolean;
  escalateToCarbon?: boolean;
  confirmedInvoiceAliases?: Array<{
    vendorNip: string;
    vendorName?: string | null;
    rawVendorPhrase: string;
    targetSiteId: string;
    targetSiteName: string;
  }>;
  onProgress?: (ev: SettleSiteProgressEvent) => void;
}): Promise<SettleSiteV2Response> {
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

  let totalEnrichedBeforeRun = 0;
  if (!params.skipBootstrap) {
    params.onProgress?.({
      phase: 'bootstrap',
      message: 'Dociągam oczekujące dokumenty i zdjęcia ze Storage do Grafu V2...',
    });
    const [batchRes, bootstrapRes] = await Promise.all([
      processPendingEnrichmentBatch({
        limit: 15,
        siteIdFilter: params.siteId,
      }),
      bootstrapExistingDocumentsIntoV2Graph({
        siteId: params.siteId,
        maxDocs: 40,
      }),
    ]);
    totalEnrichedBeforeRun = batchRes.processedCount + bootstrapRes.enrichedCount;
    params.onProgress?.({
      phase: 'bootstrap',
      message: `Zakończono indeksowanie dokumentów (wzbogacono: ${totalEnrichedBeforeRun}).`,
    });
  }

  params.onProgress?.({
    phase: 'aliases',
    message: 'Pobieram otwarte dokumenty i sprawdzam aliasy budów na Fakturach Końcowych...',
  });

  const [nodesSnap, sitesSnap, globalSiteAliases] = await Promise.all([
    adminDb
      .collection(NODES_COLLECTION)
      .where('billing_status', 'in', ['OPEN', 'PARTIALLY_BILLED'])
      .limit(150)
      .get(),
    adminDb.collection('sites').get().catch(() => null),
    loadSiteAliases().catch(() => []),
  ]);

  const activeSites: SiteRecord[] = sitesSnap
    ? sitesSnap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<SiteRecord, 'id'>) }))
    : [];

  const allOpenNodes = nodesSnap.docs.map(d => d.data() as BiuroGraphNode);

  // Uzupełnij brakujące przypisania budów na otwartych węzłach (WZ i faktury) na podstawie globalnych aliasów budów (np. "TC" -> TC DĘBICA H400 ŚCIANA)
  if (activeSites.length > 0 && globalSiteAliases.length > 0) {
    for (const node of allOpenNodes) {
      if (node.resolved_site_id) continue;
      const hint = (
        node.parties_and_site_context?.site_resolution?.printed_site_hint_on_paper ||
        node.parties_and_site_context?.site_resolution?.declared_site_name ||
        ''
      ).trim();
      if (!hint) continue;
      const matched = matchSiteFromHint(hint, activeSites, globalSiteAliases);
      if (matched.status === 'MATCHED' && matched.matchedSiteId) {
        node.resolved_site_id = matched.matchedSiteId;
        node.parties_and_site_context.site_resolution.declared_site_id = matched.matchedSiteId;
        node.parties_and_site_context.site_resolution.declared_site_name = matched.matchedSiteName;
        node.parties_and_site_context.site_resolution.declared_by_role = 'ALIAS_AUTO';
        adminDb
          .collection(NODES_COLLECTION)
          .doc(node.node_id)
          .set(
            {
              resolved_site_id: matched.matchedSiteId,
              parties_and_site_context: node.parties_and_site_context,
              updated_at: new Date().toISOString(),
            },
            { merge: true }
          )
          .catch(() => {});
      }
    }
  }

  const invoiceIdFilter =
    params.invoiceIds && params.invoiceIds.length > 0 ? new Set(params.invoiceIds) : null;

  const rawTargetInvoices = allOpenNodes.filter(n => {
    // Dokumenty z kolekcji dostaw WZ nigdy nie są fakturami do rozliczenia
    if (n.origin_and_file?.source_collection === 'reconciled_deliveries') return false;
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
    return (
      n.resolved_site_id === params.siteId ||
      (!n.resolved_site_id &&
        Boolean(n.parties_and_site_context.site_resolution.printed_site_hint_on_paper))
    );
  });

  // Deduplikacja po (source_collection + source_doc_id), aby ten sam dokument nie był liczony podwójnie
  const dedupedInvoicesMap = new Map<string, BiuroGraphNode>();
  for (const inv of rawTargetInvoices) {
    const key = `${inv.origin_and_file?.source_collection || 'unknown'}__${inv.origin_and_file?.source_doc_id || inv.node_id}`;
    const prev = dedupedInvoicesMap.get(key);
    if (!prev || (prev.enrichment_status !== 'ENRICHED_V2' && inv.enrichment_status === 'ENRICHED_V2')) {
      dedupedInvoicesMap.set(key, inv);
    }
  }
  const targetInvoices = Array.from(dedupedInvoicesMap.values());

  const unconfirmedAliases: UnconfirmedInvoiceSiteAliasItem[] = [];
  for (const inv of targetInvoices) {
    if (inv.accounting_group !== 'FINAL_INVOICE_FOR_WZ') continue;
    const printedPhrase = inv.parties_and_site_context.site_resolution.printed_site_hint_on_paper;
    if (!printedPhrase || !inv.vendor_nip) continue;
    if (
      inv.parties_and_site_context.site_resolution.declared_by_role === 'MONIKA_BIURO' &&
      inv.resolved_site_id
    ) {
      continue;
    }

    const aliasCheck = await resolveFinalInvoiceSiteAlias({
      vendorNip: inv.vendor_nip,
      printedInvoicePhrase: printedPhrase,
    });

    if (aliasCheck.status === 'CONFIRMED' && aliasCheck.record) {
      inv.resolved_site_id = aliasCheck.record.target_site_id;
      inv.parties_and_site_context.site_resolution.declared_site_id =
        aliasCheck.record.target_site_id;
      inv.parties_and_site_context.site_resolution.declared_site_name =
        aliasCheck.record.target_site_name;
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
        suggestedSiteName:
          sug?.target_site_name ||
          inv.parties_and_site_context.site_resolution.declared_site_name ||
          null,
        suggestionEvidence: sug
          ? `Kierowcy przypisali ${sug.usage_count} WZ z napisem „${sug.raw_vendor_phrase}” od tego dostawcy do budowy ${sug.target_site_name}.`
          : `Nowy opis budowy „${printedPhrase}” na fakturze końcowej tego dostawcy — potwierdź raz dla zapamiętania.`,
      });
    }
  }

  if (unconfirmedAliases.length > 0 && !params.skipSiteAliasPause) {
    return {
      success: true,
      step: 'NEEDS_FINAL_INVOICE_SITE_ALIAS_CONFIRMATION',
      enrichedBeforeRunCount: totalEnrichedBeforeRun,
      unconfirmedInvoiceSiteAliases: unconfirmedAliases,
    };
  }

  const siteInvoices = targetInvoices.filter(
    inv => invoiceIdFilter !== null || inv.resolved_site_id === params.siteId
  );

  params.onProgress?.({
    phase: 'invoices',
    message: `Znaleziono ${siteInvoices.length} otwartych faktur do rozliczenia.`,
    current: 0,
    total: siteInvoices.length,
  });

  const autoClosedGreenInvoices: V2InvoiceSettlementResult[] = [];
  const needsOneClickMessengerInvoices: V2InvoiceSettlementResult[] = [];
  const blockedPriceIncreaseInvoices: V2InvoiceSettlementResult[] = [];
  const openUnmatchedInvoices: V2InvoiceSettlementResult[] = [];

  for (let invIdx = 0; invIdx < siteInvoices.length; invIdx++) {
    const inv = siteInvoices[invIdx];
    const invNum = inv.parties_and_site_context.document_number || inv.node_id;
    const invCtx = { current: invIdx + 1, total: siteInvoices.length, invoiceNumber: invNum };
    params.onProgress?.({
      phase: 'invoices',
      message: `Faktura ${invCtx.current}/${invCtx.total} (${invNum}): pobieram WZ, umowy i mosty...`,
      ...invCtx,
    });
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

    const optionalVendorHint =
      rulesSnap?.docs
        .map(d => ({ id: d.id, ...(d.data() as Omit<VendorNaturalRule, 'id'>) }))
        .find(r => r.is_active) || null;

    const preReport = runBiuroPreReconcilerWorker({
      invoiceNode: inv,
      twoRingTargets: scoutRes.combinedNodes,
      vendorRule: null, // brak blokowania na starcie — pełna elastyczność Grafu
      bridges,
    });

    const preCritic = validateSettlementProposalDeterministic({
      invoiceNode: inv,
      targetNodes: scoutRes.combinedNodes,
      proposedLinks: preReport.deterministicLinks,
      vendorRule: null,
    });

    if (preCritic.approved && !preCritic.requiresMonikaOneClickBridge) {
      const targetPoolMap = new Map(scoutRes.combinedNodes.map(t => [t.node_id, t]));
      await persistApprovedV2Settlement({
        invoiceNode: inv,
        links: preReport.deterministicLinks,
        targetNodesById: targetPoolMap,
        verifiedByName: 'Automat V2 (Warstwa 0 zł)',
        markFullySettled: true,
      }).catch(err => console.warn('[site-brain] Błąd zapisu AUTO_CLOSED_GREEN (pre-pass):', err));

      const greenRecord: V2InvoiceSettlementResult = {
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
      };

      await adminDb
        .collection(NODES_COLLECTION)
        .doc(inv.node_id)
        .set(
          {
            v2_last_settlement_proposal: greenRecord,
            updated_at: new Date().toISOString(),
          },
          { merge: true }
        )
        .catch(() => {});

      autoClosedGreenInvoices.push(greenRecord);
      params.onProgress?.({
        phase: 'saving',
        message: `Faktura ${invCtx.current}/${invCtx.total} (${invNum}): zamknięta automatycznie (Warstwa 0 zł).`,
        ...invCtx,
      });
      continue;
    }

    const computedEdges = computeDeterministicEdgesBetweenInvoiceAndTargets({
      invoiceNode: inv,
      candidateTargets: scoutRes.combinedNodes,
      bridges,
    });

    // Nawet jeśli w wąskim pierścieniu było 0 dokumentów, Mózg sam może wywołać `delegate_to_data_scout` szerzej!
    let activeModel: string = AI_MODELS.PRO_ARBITER;
    let escalatedToCarbon = false;
    let brainOut = await runBrainLoopWithModel({
      model: activeModel,
      invoiceNode: inv,
      initialTargets: scoutRes.combinedNodes,
      preReport,
      computedEdges,
      optionalVendorHint,
      maxTurns: 4,
      wallClockBudgetMs: 40000,
      onProgress: params.onProgress,
      invoiceProgressContext: invCtx,
    });

    if (params.escalateToCarbon && !brainOut.critic.approved && !brainOut.critic.hasPriceIncreaseBlock) {
      escalatedToCarbon = true;
      activeModel = AI_MODELS.DEEP_SOLVER_ULTIMATE;
      params.onProgress?.({
        phase: 'brain',
        message: `Faktura ${invCtx.current}/${invCtx.total} (${invNum}): eskalacja do ${activeModel}...`,
        ...invCtx,
      });
      const carbonOut = await runBrainLoopWithModel({
        model: activeModel,
        invoiceNode: inv,
        initialTargets: scoutRes.combinedNodes,
        preReport,
        computedEdges,
        optionalVendorHint,
        maxTurns: 2,
        wallClockBudgetMs: 30000,
        onProgress: params.onProgress,
        invoiceProgressContext: invCtx,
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
      delegatedToolsLog: brainOut.delegatedToolsLog,
    };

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
      .catch(() => { });

    if (resultRecord.status === 'AUTO_CLOSED_GREEN') {
      await persistApprovedV2Settlement({
        invoiceNode: inv,
        links: brainOut.links,
        verifiedByName: `Automat V2 (${activeModel})`,
        markFullySettled: true,
      }).catch(err => console.warn('[site-brain] Błąd zapisu AUTO_CLOSED_GREEN (Mózg):', err));
    }

    if (resultRecord.status === 'BLOCKED_PRICE_INCREASE') {
      blockedPriceIncreaseInvoices.push(resultRecord);
    } else if (resultRecord.status === 'AUTO_CLOSED_GREEN') {
      autoClosedGreenInvoices.push(resultRecord);
    } else if (resultRecord.status === 'NEEDS_ONE_CLICK_MESSENGER') {
      needsOneClickMessengerInvoices.push(resultRecord);
    } else {
      openUnmatchedInvoices.push(resultRecord);
    }
    params.onProgress?.({
      phase: 'saving',
      message: `Faktura ${invCtx.current}/${invCtx.total} (${invNum}): wynik ${resultRecord.status}.`,
      ...invCtx,
    });
  }

  return {
    success: true,
    step: 'SETTLEMENT_COMPLETED',
    enrichedBeforeRunCount: totalEnrichedBeforeRun,
    autoClosedGreenInvoices,
    needsOneClickMessengerInvoices,
    blockedPriceIncreaseInvoices,
    openUnmatchedInvoices,
  };
}
