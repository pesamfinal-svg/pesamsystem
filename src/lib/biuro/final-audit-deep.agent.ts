// src/lib/biuro/final-audit-deep.agent.ts
//
// Drugi Tor Rozumowania (Tor 2: Goal-Oriented Python Sandbox Solver)
// Uruchamiany wyłącznie na żądanie użytkownika po Ostatecznym sprawdzeniu (Faza A + Faza B).
//
// Architektura 2-etapowa (Vertex AI Gemini):
// - Etap 1: `gemini-2.5-pro` + `tools: [{ codeExecution: {} }]` (bez responseSchema, aby uniknąć błędu 400)
//   AI otrzymuje cel (maksymalizacja dopasowań przy minimalnym odchyleniu finansowym) i pełne dane JSON,
//   pisze skrypty Pythona, testuje kombinacje krzyżowe między budowami/miesiącami i wyprowadza dowody na stdout.
// - Etap 2: Ekstrakcja JSON (jsonrepair + opcjonalny fallback gemini-2.5-flash z responseSchema)
//   oraz deterministyczna walidacja wszystkich ID dokumentów i budów względem Firestore.

import { Type } from '@google/genai';
import { jsonrepair } from 'jsonrepair';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import {
  getNextYearMonth,
  getNowWarsawTimestamp,
  getPreviousYearMonth,
  getYearMonth,
  toWarsawDateKey,
} from '@/lib/biuro/date-utils';
import { getDeliveryRemainingNet, isDeliveryOpenOrPartial } from '@/lib/biuro/site-cost-ledger';
import type { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import type {
  DeepAuditPlanGroup,
  DeepAuditPlanOption,
  DeepPlanStep,
  DeepPlanStepActionType,
  FinalAuditProposal,
} from '@/types/biuro/blackbox.types';

const ai = getVertexAiClient();

export interface DeepAuditSiteOption {
  id: string;
  name: string;
  location?: string;
}

export interface DeepAuditDataset {
  monthKey: string;
  deliveries: ReconciledDelivery[];
  invoices: Array<KSeFMatchResult & { id?: string; billing_month?: string | null }>;
  driverNotes: Array<{
    id: string;
    event_date?: string | null;
    created_at_iso?: string | null;
    driver_name?: string;
    vendor_hint?: string | null;
    vendor_nip_hint?: string | null;
    site_hint?: string | null;
    site_id?: string | null;
    raw_text?: string;
    purchase_mode?: string;
    wz_ref?: string;
    matched_document_no?: string | null;
  }>;
  siteExpenses: Array<SiteExpenseRecord & { has_buyer_nip_pesam?: boolean; receipt_alert?: string | null }>;
  sites: DeepAuditSiteOption[];
  phaseBProposals: FinalAuditProposal[];
}

const VALID_ACTIONS = new Set<DeepPlanStepActionType>([
  'REASSIGN_WZ_SITE',
  'REASSIGN_INVOICE_SITE',
  'MOVE_BILLING_MONTH',
  'LINK_WZ_TO_INVOICE',
  'LINK_DRIVER_NOTE',
  'MARK_DUPLICATE',
]);

const DEEP_PLAN_EXTRACTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    groups: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          problem_summary: { type: Type.STRING },
          plans: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                title: { type: Type.STRING },
                rationale: { type: Type.STRING },
                financial_deviation_net: { type: Type.NUMBER },
                matched_value_net: { type: Type.NUMBER },
                expected_outcome: { type: Type.STRING },
                involved_wz_ids: { type: Type.ARRAY, items: { type: Type.STRING } },
                involved_invoice_ids: { type: Type.ARRAY, items: { type: Type.STRING } },
                steps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      order: { type: Type.INTEGER },
                      title: { type: Type.STRING },
                      description: { type: Type.STRING },
                      action_type: { type: Type.STRING },
                      target_entity_kind: { type: Type.STRING },
                      target_entity_id: { type: Type.STRING },
                      before_summary: { type: Type.STRING },
                      after_summary: { type: Type.STRING },
                      to_site_id: { type: Type.STRING },
                      to_site_name: { type: Type.STRING },
                      target_month: { type: Type.STRING },
                      wz_ids: { type: Type.ARRAY, items: { type: Type.STRING } },
                      invoice_id: { type: Type.STRING },
                      matched_document_no: { type: Type.STRING },
                      matched_document_type: { type: Type.STRING },
                    },
                    required: [
                      'order',
                      'title',
                      'description',
                      'action_type',
                      'target_entity_kind',
                      'target_entity_id',
                      'before_summary',
                      'after_summary',
                    ],
                  },
                },
              },
              required: [
                'label',
                'title',
                'rationale',
                'financial_deviation_net',
                'matched_value_net',
                'expected_outcome',
                'steps',
              ],
            },
          },
        },
        required: ['problem_summary', 'plans'],
      },
    },
  },
  required: ['groups'],
};

function buildCompactSolverPayload(dataset: DeepAuditDataset) {
  const { monthKey, deliveries, invoices, driverNotes, siteExpenses, sites, phaseBProposals } = dataset;
  const prevMonth = getPreviousYearMonth(monthKey);
  const nextMonth = getNextYearMonth(monthKey);
  const relevantMonths = new Set([prevMonth, monthKey, nextMonth]);

  const candidateWzs = (deliveries || [])
    .filter(d => {
      const dDate = toWarsawDateKey(d.metadata?.document_date || d.metadata?.created_at) || '';
      const m = getYearMonth(dDate);
      if (!relevantMonths.has(m)) return false;
      return isDeliveryOpenOrPartial(d) || Boolean(d.parties?.site_conflict);
    })
    .slice(0, 120)
    .map(d => {
      const dDate = toWarsawDateKey(d.metadata?.document_date || d.metadata?.created_at) || '';
      return {
        id: d.reconciliation_id,
        wz_number: d.metadata?.source_wz_id || d.reconciliation_id,
        date: dDate,
        month: getYearMonth(dDate),
        vendor_nip: d.parties?.vendor?.nip || '',
        vendor_name: d.parties?.vendor?.name || '',
        site_id: d.parties?.target_site_id || null,
        site_name: d.parties?.target_site || 'Nie przypisano',
        total_net: Number((d.financial_summary?.total_net_wz || 0).toFixed(2)),
        remaining_net: Number(getDeliveryRemainingNet(d).toFixed(2)),
        billing_status: d.financial_summary?.billing_status || 'OPEN',
        items: (d.items || []).slice(0, 20).map(it => ({
          name: it.normalized?.standard_name || it.raw?.name || '',
          qty: it.remaining_quantity ?? it.raw?.quantity ?? 0,
          unit: it.raw?.unit || '',
          total_net: Number((it.raw?.total_net || 0).toFixed(2)),
        })),
      };
    });

  const unmatchedNotes = (driverNotes || [])
    .filter(n => !n.matched_document_no)
    .filter(n => relevantMonths.has(getYearMonth(toWarsawDateKey(n.event_date || n.created_at_iso))))
    .slice(0, 50)
    .map(n => ({
      id: n.id,
      date: toWarsawDateKey(n.event_date || n.created_at_iso) || '',
      driver_name: n.driver_name || '',
      vendor_hint: n.vendor_hint || null,
      vendor_nip_hint: n.vendor_nip_hint || null,
      site_id: n.site_id || null,
      site_hint: n.site_hint || null,
      wz_ref: n.wz_ref || null,
      raw_text: (n.raw_text || '').slice(0, 200),
    }));

  const hasUnmatchedNotes = unmatchedNotes.length > 0;

  const problemStatuses = new Set([
    'MISSING_WZ_ITEMS',
    'PARTIAL_MATCH',
    'PRICE_DISCREPANCY',
    'SUBCONTRACTOR_SERVICE_PENDING',
  ]);

  const candidateInvoices = (invoices || [])
    .filter(inv => {
      const invMonth = inv.billing_month || getYearMonth(inv.delivery_date || inv.invoice_date);
      if (!relevantMonths.has(invMonth)) return false;
      const isUnlinkedDirectApproved =
        hasUnmatchedNotes &&
        inv.overall_status === 'DIRECT_INVOICE_APPROVED' &&
        !inv.matched_driver_note;
      return (
        problemStatuses.has(inv.overall_status) ||
        inv.billing_bucket === 'NEEDS_CLASSIFICATION' ||
        Boolean(inv.requires_hitl_review) ||
        Boolean(inv.site_conflict) ||
        (inv.alerts?.length || 0) > 0 ||
        isUnlinkedDirectApproved
      );
    })
    .slice(0, 100)
    .map(inv => ({
      id: inv.id || inv.invoice_number,
      invoice_number: inv.invoice_number,
      invoice_date: toWarsawDateKey(inv.invoice_date) || '',
      delivery_date: toWarsawDateKey(inv.delivery_date) || null,
      billing_month: inv.billing_month || getYearMonth(inv.delivery_date || inv.invoice_date),
      vendor_nip: inv.vendor_nip || '',
      vendor_name: inv.vendor_name || '',
      site_id: inv.target_site_id || inv.suggested_site_id || null,
      site_name: inv.target_site || inv.suggested_site_name || 'Nie przypisano',
      status: inv.overall_status,
      total_net: Number((inv.total_net_ksef || 0).toFixed(2)),
      found_wz_numbers: inv.found_wz_numbers || [],
      items: (inv.item_matches || []).slice(0, 20).map(it => ({
        name: it.ksef_item_name || '',
        qty: it.ksef_quantity ?? 0,
        unit: it.ksef_unit || '',
        total_net: Number((it.ksef_total_net || 0).toFixed(2)),
      })),
    }));

  const suspectReceipts = (siteExpenses || [])
    .filter(e => getYearMonth(toWarsawDateKey(e.date || e.createdAt)) === monthKey)
    .filter(e => e.has_buyer_nip_pesam || Boolean(e.receipt_alert))
    .slice(0, 40)
    .map(e => ({
      id: e.id,
      date: toWarsawDateKey(e.date || e.createdAt) || '',
      title: e.title || '',
      vendor_name: e.vendor_name || null,
      amount: e.amount || 0,
      site_id: e.siteId || null,
    }));

  const existingProposals = (phaseBProposals || [])
    .filter(p => p.status !== 'REJECTED')
    .slice(0, 40)
    .map(p => ({
      category: p.category,
      status: p.status,
      action_type: p.recommended_action?.action_type,
      target_entity_id: p.recommended_action?.target_entity_id,
      title: p.title,
    }));

  return {
    target_month: monthKey,
    prev_month: prevMonth,
    next_month: nextMonth,
    sites: (sites || []).map(s => ({ id: s.id, name: s.name, location: s.location || '' })),
    deliveries: candidateWzs,
    invoices: candidateInvoices,
    driver_notes: unmatchedNotes,
    suspect_receipts: suspectReceipts,
    phase_b_proposals: existingProposals,
  };
}

function extractJsonBlock(rawText: string): string | null {
  const fenced = rawText.match(/```json\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const braceStart = rawText.indexOf('{');
  const braceEnd = rawText.lastIndexOf('}');
  if (braceStart !== -1 && braceEnd > braceStart) {
    return rawText.slice(braceStart, braceEnd + 1);
  }
  return null;
}

export async function runDeepAuditSolver(dataset: DeepAuditDataset): Promise<{
  groups: DeepAuditPlanGroup[];
  rawStdout: string;
  usedFallbackExtractor: boolean;
}> {
  const payload = buildCompactSolverPayload(dataset);
  const nowWarsaw = getNowWarsawTimestamp();

  if (payload.deliveries.length === 0 && payload.invoices.length === 0) {
    return { groups: [], rawStdout: 'Brak otwartych WZ i problematycznych faktur do analizy.', usedFallbackExtractor: false };
  }

  const solverPrompt = `Jesteś autonomicznym Ekspertem Rozliczeń i Optymalizacji (Tor 2) w firmie budowlanej PESAM.
TWÓJ CEL (GOAL):
Przeanalizuj otwarte dokumenty WZ, problematyczne faktury KSeF, meldunki kierowców, paragony oraz listę budów dla miesiąca ${dataset.monthKey} (z uwzględnieniem sąsiednich miesięcy ${payload.prev_month} i ${payload.next_month}).
Twoim zadaniem jest ZREALIZOWAĆ DOPASOWANIA za wszelką cenę przy JAK NAJMNIEJSZYM ODCHYLENIU FINANSOWYM (priorytet: 0.00 zł różnicy).

NIE MASZ SZTYWNYCH ZAŁOŻEŃ:
- Nie zakładaj, że obecna budowa na WZ lub na fakturze jest poprawna! Jeśli WZ jest na budowie A, a faktura na budowie B (albo odwrotnie, lub brak budowy) — wykryj to i zaproponuj przepisanie budowy.
- Szukaj kombinacji 1-do-1, N-do-1 (wiele WZ -> 1 faktura), 1-do-N, N-do-M po kwotach netto oraz nazwach/ilościach pozycji.
- Sprawdzaj przesunięcia między sąsiednimi miesiącami (np. dostawa końcem miesiąca, faktura początkiem następnego).
- Dla każdego złożonego problemu możesz zaproponować od 1 do 3 ALTERNATYWNYCH PLANÓW (np. Plan A, Plan B, Plan C), uszeregowanych od najmniejszego odchylenia finansowego, tak aby użytkownik mógł porównać warianty i zatwierdzić wybrany plan KROK PO KROKU.

OBOWIĄZKOWO UŻYJ NARZĘDZIA PYTHON (codeExecution):
1. Wczytaj poniższe dane JSON w Pythonie.
2. Napisz algorytm (np. grupowanie po vendor_nip, subset-sum na kwotach remaining_net / total_net, dopasowanie krzyżowe między budowami i miesiącami, porównanie pozycji).
3. Wypisz na stdout konkretne wyliczenia matematyczne (ID dokumentów, numery, kwoty przed/po, różnice w PLN).
4. Na końcu odpowiedzi wypisz WYŁĄCZNIE poprawny blok \`\`\`json ... \`\`\` o strukturze:
{
  "groups": [
    {
      "problem_summary": "Krótki opis problemu / grupy dokumentów",
      "plans": [
        {
          "label": "Plan A (Rekomendowany)",
          "title": "Krótki tytuł planu",
          "rationale": "Dlaczego ten plan działa i co wykazał Python",
          "financial_deviation_net": 0.00,
          "matched_value_net": 12500.00,
          "expected_outcome": "Co dokładnie zostanie dopasowane po wykonaniu kroków",
          "involved_wz_ids": ["REC-..."],
          "involved_invoice_ids": ["..."],
          "steps": [
            {
              "order": 1,
              "title": "Krótki tytuł kroku",
              "description": "Dokładny opis dla księgowej",
              "action_type": "REASSIGN_WZ_SITE | REASSIGN_INVOICE_SITE | MOVE_BILLING_MONTH | LINK_WZ_TO_INVOICE | LINK_DRIVER_NOTE | MARK_DUPLICATE",
              "target_entity_kind": "WZ | INVOICE | DRIVER_NOTE | SITE_EXPENSE",
              "target_entity_id": "dokładne id z danych wejściowych",
              "before_summary": "Stan przed (np. Budowa X / Miesiąc Y)",
              "after_summary": "Stan po (np. Budowa Z / Miesiąc W)",
              "to_site_id": "opcjonalnie id budowy docelowej z listy sites",
              "to_site_name": "opcjonalnie nazwa budowy docelowej",
              "target_month": "opcjonalnie YYYY-MM dla MOVE_BILLING_MONTH",
              "wz_ids": ["opcjonalnie lista id WZ dla LINK_WZ_TO_INVOICE"],
              "invoice_id": "opcjonalnie id faktury dla LINK_WZ_TO_INVOICE",
              "matched_document_no": "opcjonalnie dla LINK_DRIVER_NOTE",
              "matched_document_type": "opcjonalnie WZ lub FV dla LINK_DRIVER_NOTE"
            }
          ]
        }
      ]
    }
  ]
}

DANE WEJŚCIOWE (JSON):
${JSON.stringify(payload)}`;

  // ETAP 1: Sandbox Python (codeExecution) na location: 'global' z bezpiecznym fallbackiem
  const candidateModels = Array.from(
    new Set(
      [
        AI_MODELS.DEEP_SOLVER_PRIMARY,
        AI_MODELS.DEEP_SOLVER_ULTIMATE,
        AI_MODELS.VISION_PRIMARY,
        AI_MODELS.VISION_FALLBACK,
      ].filter(Boolean)
    )
  );
  let stage1Response: Awaited<ReturnType<typeof generateContentWithRetry>> | null = null;
  let lastStage1Err: unknown = null;

  for (const modelName of candidateModels) {
    try {
      stage1Response = await generateContentWithRetry(
        ai,
        {
          model: modelName,
          contents: [{ role: 'user', parts: [{ text: solverPrompt }] }],
          config: {
            temperature: 0.15,
            tools: [{ codeExecution: {} }],
          },
        },
        { label: `final-audit-deep:${dataset.monthKey}:sandbox:${modelName}` }
      );
      break;
    } catch (err) {
      lastStage1Err = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('404') || msg.includes('NOT_FOUND')) {
        console.warn(`[DeepAuditSolver] Model ${modelName} niedostępny (404), próbuję kolejnego...`);
        continue;
      }
      throw err;
    }
  }

  if (!stage1Response) {
    throw lastStage1Err instanceof Error ? lastStage1Err : new Error('Żaden model Vertex AI nie odpowiedział.');
  }

  const parts = stage1Response.candidates?.[0]?.content?.parts || [];
  const textChunks: string[] = [];
  const stdoutChunks: string[] = [];

  for (const part of parts as Array<{ text?: string; codeExecutionResult?: { output?: string } }>) {
    if (part.text) textChunks.push(part.text);
    if (part.codeExecutionResult?.output) stdoutChunks.push(part.codeExecutionResult.output);
  }

  const fullText = textChunks.join('\n').trim();
  const rawStdout = stdoutChunks.join('\n---\n').trim();

  // ETAP 2: Ekstrakcja struktury JSON + ewentualny fallback strukturyzujący
  let parsed: { groups?: Array<Record<string, unknown>> } | null = null;
  let usedFallbackExtractor = false;

  const jsonCandidate = extractJsonBlock(fullText);
  if (jsonCandidate) {
    try {
      parsed = JSON.parse(jsonrepair(jsonCandidate));
    } catch {
      parsed = null;
    }
  }

  if (!parsed || !Array.isArray(parsed.groups)) {
    usedFallbackExtractor = true;
    const extractPrompt = `Przekonwertuj poniższą analizę i wyniki obliczeń Pythona na ściśle ustrukturyzowany JSON z grupami planów naprawczych.
Używaj wyłącznie prawdziwych ID dokumentów i budów występujących w tekście.

ANALIZA:
${fullText}

STDOUT PYTHONA:
${rawStdout.slice(0, 6000)}`;

    const stage2Response = await generateContentWithRetry(
      ai,
      {
        model: AI_MODELS.VISION_PRIMARY,
        contents: [{ role: 'user', parts: [{ text: extractPrompt }] }],
        config: {
          temperature: 0.0,
          responseMimeType: 'application/json',
          responseSchema: DEEP_PLAN_EXTRACTION_SCHEMA,
        },
      },
      {
        label: `final-audit-deep:${dataset.monthKey}:extract`,
        fallbackModels: [AI_MODELS.VISION_FALLBACK],
      }
    );

    const stage2Text = stage2Response.text || '{}';
    try {
      parsed = JSON.parse(jsonrepair(stage2Text));
    } catch {
      parsed = { groups: [] };
    }
  }

  // Walidacja deterministyczna względem Firestore
  const wzById = new Map<string, ReconciledDelivery>();
  const wzByNumber = new Map<string, ReconciledDelivery>();
  for (const d of dataset.deliveries || []) {
    wzById.set(d.reconciliation_id, d);
    const num = d.metadata?.source_wz_id;
    if (num) wzByNumber.set(num, d);
  }

  const invById = new Map<string, KSeFMatchResult & { id?: string; billing_month?: string | null }>();
  const invByNumber = new Map<string, KSeFMatchResult & { id?: string; billing_month?: string | null }>();
  for (const inv of dataset.invoices || []) {
    const id = inv.id || inv.invoice_number;
    invById.set(id, inv);
    if (inv.invoice_number) invByNumber.set(inv.invoice_number, inv);
  }

  const siteById = new Map<string, DeepAuditSiteOption>();
  const siteByName = new Map<string, DeepAuditSiteOption>();
  for (const s of dataset.sites || []) {
    siteById.set(s.id, s);
    if (s.name) siteByName.set(s.name.trim().toLowerCase(), s);
  }

  const noteById = new Map((dataset.driverNotes || []).map(n => [n.id, n]));
  const expById = new Map((dataset.siteExpenses || []).map(e => [e.id, e]));

  const resolveWz = (rawId: string): ReconciledDelivery | undefined =>
    wzById.get(rawId) || wzByNumber.get(rawId);

  const resolveInv = (rawId: string) =>
    invById.get(rawId) || invByNumber.get(rawId);

  const resolveSite = (rawId?: string, rawName?: string): DeepAuditSiteOption | undefined => {
    if (rawId && siteById.has(rawId)) return siteById.get(rawId);
    if (rawName) return siteByName.get(rawName.trim().toLowerCase());
    if (rawId) return siteByName.get(rawId.trim().toLowerCase());
    return undefined;
  };

  const validatedGroups: DeepAuditPlanGroup[] = [];
  const rawGroups = Array.isArray(parsed?.groups) ? parsed.groups : [];

  rawGroups.forEach((rawGroup: Record<string, unknown>, gIdx: number) => {
    const rawPlans = Array.isArray(rawGroup.plans) ? rawGroup.plans : [];
    const validatedPlans: DeepAuditPlanOption[] = [];

    rawPlans.slice(0, 3).forEach((rawPlan: Record<string, unknown>, pIdx: number) => {
      const rawSteps = Array.isArray(rawPlan.steps) ? rawPlan.steps : [];
      const validatedSteps: DeepPlanStep[] = [];
      const involvedWzIds = new Set<string>();
      const involvedInvIds = new Set<string>();

      for (const id of Array.isArray(rawPlan.involved_wz_ids) ? rawPlan.involved_wz_ids : []) {
        const wz = resolveWz(String(id));
        if (wz) involvedWzIds.add(wz.reconciliation_id);
      }
      for (const id of Array.isArray(rawPlan.involved_invoice_ids) ? rawPlan.involved_invoice_ids : []) {
        const inv = resolveInv(String(id));
        if (inv) involvedInvIds.add(inv.id || inv.invoice_number);
      }

      rawSteps.forEach((rawStep: Record<string, unknown>, sIdx: number) => {
        const actionType = String(rawStep.action_type || '').toUpperCase() as DeepPlanStepActionType;
        if (!VALID_ACTIONS.has(actionType)) return;

        const rawTargetId = String(rawStep.target_entity_id || '').trim();
        const kind = String(rawStep.target_entity_kind || '').toUpperCase();

        let resolvedTargetId = '';
        let resolvedTargetNumber: string | null = null;
        let resolvedKind: DeepPlanStep['target_entity_kind'] = 'WZ';

        if (kind === 'WZ' || actionType === 'REASSIGN_WZ_SITE') {
          const wz = resolveWz(rawTargetId);
          if (!wz) return;
          resolvedKind = 'WZ';
          resolvedTargetId = wz.reconciliation_id;
          resolvedTargetNumber = wz.metadata?.source_wz_id || wz.reconciliation_id;
          involvedWzIds.add(resolvedTargetId);
        } else if (
          kind === 'INVOICE' ||
          actionType === 'REASSIGN_INVOICE_SITE' ||
          actionType === 'MOVE_BILLING_MONTH' ||
          actionType === 'LINK_WZ_TO_INVOICE'
        ) {
          const inv = resolveInv(rawTargetId);
          if (!inv) return;
          resolvedKind = 'INVOICE';
          resolvedTargetId = inv.id || inv.invoice_number;
          resolvedTargetNumber = inv.invoice_number;
          involvedInvIds.add(resolvedTargetId);
        } else if (kind === 'DRIVER_NOTE' || actionType === 'LINK_DRIVER_NOTE') {
          const note = noteById.get(rawTargetId);
          if (!note) return;
          resolvedKind = 'DRIVER_NOTE';
          resolvedTargetId = note.id;
          resolvedTargetNumber = note.wz_ref || note.id;
        } else if (kind === 'SITE_EXPENSE' || actionType === 'MARK_DUPLICATE') {
          const exp = expById.get(rawTargetId);
          if (!exp) return;
          resolvedKind = 'SITE_EXPENSE';
          resolvedTargetId = exp.id;
          resolvedTargetNumber = exp.title || exp.id;
        } else {
          return;
        }

        const stepPayload: NonNullable<DeepPlanStep['payload']> = {};

        if (actionType === 'REASSIGN_WZ_SITE' || actionType === 'REASSIGN_INVOICE_SITE') {
          const targetSite = resolveSite(
            rawStep.to_site_id ? String(rawStep.to_site_id) : undefined,
            rawStep.to_site_name ? String(rawStep.to_site_name) : undefined
          );
          if (!targetSite) return;
          stepPayload.to_site_id = targetSite.id;
          stepPayload.to_site_name = targetSite.name;
          if (resolvedKind === 'WZ') {
            const wz = wzById.get(resolvedTargetId);
            stepPayload.from_site_id = wz?.parties?.target_site_id || null;
            stepPayload.from_site_name = wz?.parties?.target_site || 'Nie przypisano';
            stepPayload.vendor_nip = wz?.parties?.vendor?.nip || null;
          } else {
            const inv = invById.get(resolvedTargetId);
            stepPayload.from_site_id = inv?.target_site_id || null;
            stepPayload.from_site_name = inv?.target_site || 'Nie przypisano';
            stepPayload.vendor_nip = inv?.vendor_nip || null;
          }
        } else if (actionType === 'MOVE_BILLING_MONTH') {
          const tm = String(rawStep.target_month || '').trim();
          if (!/^\d{4}-\d{2}$/.test(tm)) return;
          stepPayload.target_month = tm;
        } else if (actionType === 'LINK_WZ_TO_INVOICE') {
          const linkedWzIds: string[] = [];
          const linkedWzNumbers: string[] = [];
          const rawWzList = Array.isArray(rawStep.wz_ids) ? rawStep.wz_ids : [];
          for (const w of rawWzList) {
            const wz = resolveWz(String(w));
            if (wz) {
              linkedWzIds.push(wz.reconciliation_id);
              linkedWzNumbers.push(wz.metadata?.source_wz_id || wz.reconciliation_id);
              involvedWzIds.add(wz.reconciliation_id);
            }
          }
          if (linkedWzIds.length === 0 && involvedWzIds.size > 0) {
            for (const wId of involvedWzIds) {
              const wz = wzById.get(wId);
              if (wz) {
                linkedWzIds.push(wz.reconciliation_id);
                linkedWzNumbers.push(wz.metadata?.source_wz_id || wz.reconciliation_id);
              }
            }
          }
          if (linkedWzIds.length === 0) return;
          const inv = invById.get(resolvedTargetId);
          stepPayload.wz_ids = linkedWzIds;
          stepPayload.wz_numbers = linkedWzNumbers;
          stepPayload.invoice_id = resolvedTargetId;
          stepPayload.invoice_number = inv?.invoice_number || resolvedTargetNumber;
          stepPayload.vendor_nip = inv?.vendor_nip || null;
        } else if (actionType === 'LINK_DRIVER_NOTE') {
          const docNo = String(rawStep.matched_document_no || '').trim();
          if (!docNo) return;
          stepPayload.matched_document_no = docNo;
          stepPayload.matched_document_type = rawStep.matched_document_type
            ? String(rawStep.matched_document_type)
            : 'WZ';
        }

        validatedSteps.push({
          id: `STEP-${gIdx + 1}-${pIdx + 1}-${sIdx + 1}`,
          order: typeof rawStep.order === 'number' ? rawStep.order : validatedSteps.length + 1,
          title: String(rawStep.title || 'Krok naprawczy'),
          description: String(rawStep.description || ''),
          action_type: actionType,
          target_entity_kind: resolvedKind,
          target_entity_id: resolvedTargetId,
          target_entity_number: resolvedTargetNumber,
          before_summary: String(rawStep.before_summary || ''),
          after_summary: String(rawStep.after_summary || ''),
          payload: stepPayload,
          status: 'PENDING',
        });
      });

      if (validatedSteps.length === 0) return;

      const wzNumbers = Array.from(involvedWzIds).map(
        id => wzById.get(id)?.metadata?.source_wz_id || id
      );
      const invNumbers = Array.from(involvedInvIds).map(
        id => invById.get(id)?.invoice_number || id
      );

      validatedPlans.push({
        id: `PLAN-${gIdx + 1}-${pIdx + 1}`,
        label: String(rawPlan.label || `Plan ${String.fromCharCode(65 + pIdx)}`),
        title: String(rawPlan.title || 'Plan dopasowania'),
        rationale: String(rawPlan.rationale || ''),
        financial_deviation_net: Number(Number(rawPlan.financial_deviation_net || 0).toFixed(2)),
        matched_value_net: Number(Number(rawPlan.matched_value_net || 0).toFixed(2)),
        expected_outcome: String(rawPlan.expected_outcome || ''),
        math_proof_stdout: rawStdout ? rawStdout.slice(0, 3000) : undefined,
        involved_wz_ids: Array.from(involvedWzIds),
        involved_wz_numbers: wzNumbers,
        involved_invoice_ids: Array.from(involvedInvIds),
        involved_invoice_numbers: invNumbers,
        steps: validatedSteps.sort((a, b) => a.order - b.order),
      });
    });

    if (validatedPlans.length > 0) {
      validatedGroups.push({
        id: `DEEP-${dataset.monthKey}-${gIdx + 1}-${Date.now().toString(36).toUpperCase()}`,
        month_key: dataset.monthKey,
        problem_summary: String(rawGroup.problem_summary || 'Scenariusz dopasowania dokumentów'),
        plans: validatedPlans,
        selected_plan_id: validatedPlans[0]?.id || null,
        created_at_warsaw: nowWarsaw,
      });
    }
  });

  return {
    groups: validatedGroups,
    rawStdout,
    usedFallbackExtractor,
  };
}
