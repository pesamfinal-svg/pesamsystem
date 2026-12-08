// src/lib/biuro/final-audit.agent.ts
//
// Agent Ostatecznego Sprawdzenia Miesiąca (Moduł 7):
// - Faza A (0 zł, deterministyczna): zbiera sprawy otwarte, konflikty, niepowiązane meldunki,
//   paragony z NIP PESAM, wpisy BLOCKED_AMBIGUOUS z czarnej skrzynki oraz faktury z pierwszych dni kolejnego miesiąca.
// - Faza B (gemini-2.5-pro z Function Calling na czystych JSON-ach — ZERO skanów PDF/JPG):
//   model ma wyłącznie 6 narzędzi odczytu + `submit_audit_proposal` (zero narzędzi modyfikujących dokumenty).

import { Type, type Content, type FunctionDeclaration, type Part } from '@google/genai';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import { getNextYearMonth, getNowWarsawTimestamp, getPreviousYearMonth, getYearMonth, toWarsawDateKey } from '@/lib/biuro/date-utils';
import { filterBlackboxEvents } from '@/lib/biuro/blackbox-ledger';
import { isDeliveryOpenOrPartial, getDeliveryRemainingNet } from '@/lib/biuro/site-cost-ledger';
import type { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import type {
  AuditProposalCategory,
  BlackboxEventRecord,
  BlackboxEventType,
  FinalAuditProposal,
} from '@/types/biuro/blackbox.types';

const ai = getVertexAiClient();

export interface AuditDataset {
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
  blackboxEvents: BlackboxEventRecord[];
}

export interface PhaseADeterministicSummary {
  month_key: string;
  open_deliveries: Array<{
    id: string;
    wz_number: string;
    date: string;
    vendor_nip: string;
    vendor_name: string;
    site_id: string | null;
    site_name: string;
    remaining_net: number;
    has_site_conflict: boolean;
  }>;
  problem_invoices: Array<{
    id: string;
    invoice_number: string;
    invoice_date: string;
    delivery_date: string | null;
    billing_month: string;
    vendor_nip: string;
    vendor_name: string;
    status: string;
    total_net: number;
    site_id: string | null;
    site_name: string | null;
    alerts: Array<{ code: string; message: string }>;
  }>;
  unmatched_driver_notes: Array<{
    id: string;
    date: string;
    driver_name: string;
    vendor_hint: string | null;
    site_hint: string | null;
    site_id: string | null;
    purchase_mode: string | null;
    raw_text: string;
  }>;
  receipts_with_buyer_nip: Array<{
    id: string;
    date: string;
    title: string;
    vendor_name: string | null;
    amount: number;
    site_id: string;
    alert: string | null;
  }>;
  blocked_blackbox_events: BlackboxEventRecord[];
  next_month_early_invoices: Array<{
    id: string;
    invoice_number: string;
    invoice_date: string;
    delivery_date: string | null;
    vendor_nip: string;
    vendor_name: string;
    total_net: number;
    status: string;
  }>;
  is_clean: boolean;
}

/**
 * Faza A (0 zł, deterministyczna): wybiera sprawy wymagające sprawdzenia przed zamknięciem miesiąca.
 */
export function runDeterministicFinalAuditPhaseA(dataset: AuditDataset): PhaseADeterministicSummary {
  const { monthKey, deliveries, invoices, driverNotes, siteExpenses, blackboxEvents } = dataset;
  const nextMonth = getNextYearMonth(monthKey);

  const open_deliveries = (deliveries || [])
    .filter(d => {
      const dDate = toWarsawDateKey(d.metadata?.document_date || d.metadata?.created_at) || '';
      if (getYearMonth(dDate) !== monthKey) return false;
      return isDeliveryOpenOrPartial(d) || Boolean(d.parties?.site_conflict);
    })
    .map(d => ({
      id: d.reconciliation_id,
      wz_number: d.metadata?.source_wz_id || d.reconciliation_id,
      date: toWarsawDateKey(d.metadata?.document_date || d.metadata?.created_at) || '',
      vendor_nip: d.parties?.vendor?.nip || '',
      vendor_name: d.parties?.vendor?.name || '',
      site_id: d.parties?.target_site_id || null,
      site_name: d.parties?.target_site || 'Nie przypisano',
      remaining_net: getDeliveryRemainingNet(d),
      has_site_conflict: Boolean(d.parties?.site_conflict),
    }));

  const problemStatuses = new Set([
    'MISSING_WZ_ITEMS',
    'PARTIAL_MATCH',
    'PRICE_DISCREPANCY',
    'SUBCONTRACTOR_SERVICE_PENDING',
  ]);

  const problem_invoices = (invoices || [])
    .filter(inv => {
      const invMonth = inv.billing_month || getYearMonth(inv.delivery_date || inv.invoice_date);
      if (invMonth !== monthKey) return false;
      return (
        problemStatuses.has(inv.overall_status) ||
        inv.billing_bucket === 'NEEDS_CLASSIFICATION' ||
        Boolean(inv.requires_hitl_review) ||
        Boolean(inv.site_conflict) ||
        (inv.alerts?.length || 0) > 0
      );
    })
    .map(inv => ({
      id: inv.id || inv.invoice_number,
      invoice_number: inv.invoice_number,
      invoice_date: toWarsawDateKey(inv.invoice_date) || '',
      delivery_date: toWarsawDateKey(inv.delivery_date) || null,
      billing_month: inv.billing_month || getYearMonth(inv.delivery_date || inv.invoice_date),
      vendor_nip: inv.vendor_nip,
      vendor_name: inv.vendor_name || '',
      status: inv.overall_status,
      total_net: Number(inv.total_net_ksef || 0),
      site_id: inv.target_site_id || null,
      site_name: inv.target_site || null,
      alerts: (inv.alerts || []).map(a => ({ code: a.code, message: a.message })),
    }));

  const unmatched_driver_notes = (driverNotes || [])
    .filter(n => {
      const nDate = toWarsawDateKey(n.event_date || n.created_at_iso) || '';
      if (getYearMonth(nDate) !== monthKey) return false;
      return !n.matched_document_no;
    })
    .map(n => ({
      id: n.id,
      date: toWarsawDateKey(n.event_date || n.created_at_iso) || '',
      driver_name: n.driver_name || 'Kierowca',
      vendor_hint: n.vendor_hint || null,
      site_hint: n.site_hint || null,
      site_id: n.site_id || null,
      purchase_mode: n.purchase_mode || null,
      raw_text: (n.raw_text || '').slice(0, 200),
    }));

  const receipts_with_buyer_nip = (siteExpenses || [])
    .filter(exp => {
      const eDate = toWarsawDateKey(exp.date || exp.createdAt) || '';
      if (getYearMonth(eDate) !== monthKey) return false;
      return Boolean(exp.has_buyer_nip_pesam || exp.receipt_alert);
    })
    .map(exp => ({
      id: exp.id,
      date: toWarsawDateKey(exp.date || exp.createdAt) || '',
      title: exp.title,
      vendor_name: exp.vendor_name || null,
      amount: Number(exp.amount || 0),
      site_id: exp.siteId,
      alert: exp.receipt_alert || 'RECEIPT_WITH_BUYER_NIP',
    }));

  const blocked_blackbox_events = filterBlackboxEvents(blackboxEvents || [], {
    event_type: ['AUTO_MATCH_BLOCKED_AMBIGUOUS', 'SITE_CONFLICT_DETECTED', 'POST_CLOSE_ADJUSTMENT'],
  });

  const next_month_early_invoices = (invoices || [])
    .filter(inv => {
      const invKey = toWarsawDateKey(inv.invoice_date) || '';
      if (getYearMonth(invKey) !== nextMonth) return false;
      const day = Number(invKey.slice(8, 10));
      return day >= 1 && day <= 5;
    })
    .map(inv => ({
      id: inv.id || inv.invoice_number,
      invoice_number: inv.invoice_number,
      invoice_date: toWarsawDateKey(inv.invoice_date) || '',
      delivery_date: toWarsawDateKey(inv.delivery_date) || null,
      vendor_nip: inv.vendor_nip,
      vendor_name: inv.vendor_name || '',
      total_net: Number(inv.total_net_ksef || 0),
      status: inv.overall_status,
    }));

  const is_clean =
    open_deliveries.length === 0 &&
    problem_invoices.length === 0 &&
    unmatched_driver_notes.length === 0 &&
    receipts_with_buyer_nip.length === 0 &&
    blocked_blackbox_events.length === 0;

  return {
    month_key: monthKey,
    open_deliveries,
    problem_invoices,
    unmatched_driver_notes,
    receipts_with_buyer_nip,
    blocked_blackbox_events,
    next_month_early_invoices,
    is_clean,
  };
}

const AUDIT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'get_month_blackbox_events',
    description: 'Zwraca zdarzenia z Czarnej Skrzynki dla wybranego miesiąca (YYYY-MM).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        month: { type: Type.STRING, description: 'Miesiąc YYYY-MM' },
        event_type: { type: Type.STRING, description: 'Opcjonalny filtr event_type' },
      },
      required: ['month'],
    },
  },
  {
    name: 'get_open_deliveries',
    description: 'Zwraca otwarte lub częściowo rozliczone WZ z wybranego miesiąca.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        month: { type: Type.STRING },
        vendor_nip: { type: Type.STRING },
      },
      required: ['month'],
    },
  },
  {
    name: 'get_problem_invoices',
    description: 'Zwraca faktury z problemami lub konfliktami w wybranym miesiącu.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        month: { type: Type.STRING },
      },
      required: ['month'],
    },
  },
  {
    name: 'get_unmatched_driver_notes',
    description: 'Zwraca niepowiązane meldunki kierowców z wybranego miesiąca.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        month: { type: Type.STRING },
      },
      required: ['month'],
    },
  },
  {
    name: 'get_site_expenses_for_audit',
    description: 'Zwraca paragony i wydatki budów z wybranego miesiąca (szczególnie z NIP PESAM lub oczekujące).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        month: { type: Type.STRING },
      },
      required: ['month'],
    },
  },
  {
    name: 'check_adjacent_month_candidates',
    description: 'Sprawdza sąsiedni miesiąc (poprzedni i kolejny) pod kątem brakujących WZ lub faktur z 1..5 dnia.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        month: { type: Type.STRING },
        vendor_nip: { type: Type.STRING },
        site_id: { type: Type.STRING },
      },
      required: ['month'],
    },
  },
  {
    name: 'submit_audit_proposal',
    description: 'Zapisuje kartę propozycji dla księgowej (HITL). Nie modyfikuje żadnych dokumentów.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description:
            'DUPLICATE_SUSPECTED | MISSING_LINK_PROPOSAL | SITE_CONFLICT_RESOLUTION | MONTH_BOUNDARY_MOVE | WEEKEND_DATE_LINK | CLEAN_READY_TO_CLOSE',
        },
        severity: { type: Type.STRING, description: 'HIGH | MEDIUM | INFO' },
        title: { type: Type.STRING },
        description: { type: Type.STRING },
        hitl_question: { type: Type.STRING },
        action_type: {
          type: Type.STRING,
          description:
            'LINK_WZ_TO_INVOICE | RESOLVE_SITE_CONFLICT | MOVE_BILLING_MONTH | LINK_DRIVER_NOTE | MARK_DUPLICATE | CONFIRM_CLEAN',
        },
        target_entity_kind: { type: Type.STRING, description: 'WZ | INVOICE | DRIVER_NOTE | SITE_EXPENSE | MONTH' },
        target_entity_id: { type: Type.STRING },
        target_month: { type: Type.STRING, description: 'Opcjonalny miesiąc docelowy YYYY-MM (dla MOVE_BILLING_MONTH)' },
        site_id: { type: Type.STRING, description: 'Opcjonalne ID budowy docelowej (dla RESOLVE_SITE_CONFLICT)' },
        site_name: { type: Type.STRING, description: 'Opcjonalna nazwa budowy docelowej (dla RESOLVE_SITE_CONFLICT)' },
        matched_document_no: { type: Type.STRING, description: 'Opcjonalny numer powiązanego dokumentu (dla LINK_DRIVER_NOTE)' },
        matched_document_type: { type: Type.STRING, description: 'Opcjonalny typ powiązanego dokumentu np. WZ lub FV (dla LINK_DRIVER_NOTE)' },
        evidence_summary: { type: Type.STRING },
      },
      required: ['category', 'severity', 'title', 'description', 'hitl_question', 'action_type', 'target_entity_kind', 'target_entity_id'],
    },
  },
];

/**
 * Faza B: Uruchamia `gemini-2.5-pro` z narzędziami na czystych JSON-ach.
 * Model NIE ma dostępu do modyfikacji dokumentów — generuje wyłącznie karty propozycji.
 */
export async function runFinalAuditAgent(dataset: AuditDataset): Promise<{
  phaseA: PhaseADeterministicSummary;
  proposals: FinalAuditProposal[];
  usedAi: boolean;
}> {
  const phaseA = runDeterministicFinalAuditPhaseA(dataset);
  const proposals: FinalAuditProposal[] = [];
  const nowWarsaw = getNowWarsawTimestamp();

  const executeTool = (name: string, args: Record<string, unknown>): unknown => {
    const targetMonth = String(args.month || dataset.monthKey);
    if (name === 'get_month_blackbox_events') {
      return filterBlackboxEvents(
        dataset.blackboxEvents,
        args.event_type ? { event_type: args.event_type as BlackboxEventType } : undefined
      ).slice(0, 80);
    }
    if (name === 'get_open_deliveries') {
      return dataset.deliveries
        .filter(d => {
          const dDate = toWarsawDateKey(d.metadata?.document_date || d.metadata?.created_at) || '';
          if (getYearMonth(dDate) !== targetMonth) return false;
          if (args.vendor_nip && d.parties?.vendor?.nip !== String(args.vendor_nip).replace(/\D/g, '')) return false;
          return isDeliveryOpenOrPartial(d);
        })
        .slice(0, 40)
        .map(d => ({
          id: d.reconciliation_id,
          wz_number: d.metadata?.source_wz_id || d.reconciliation_id,
          date: toWarsawDateKey(d.metadata?.document_date || d.metadata?.created_at),
          vendor_nip: d.parties?.vendor?.nip,
          vendor_name: d.parties?.vendor?.name,
          site_id: d.parties?.target_site_id || null,
          site_name: d.parties?.target_site,
          remaining_net: getDeliveryRemainingNet(d),
        }));
    }
    if (name === 'get_problem_invoices') {
      return phaseA.problem_invoices.slice(0, 40);
    }
    if (name === 'get_unmatched_driver_notes') {
      return phaseA.unmatched_driver_notes.slice(0, 40);
    }
    if (name === 'get_site_expenses_for_audit') {
      return dataset.siteExpenses
        .filter(e => getYearMonth(toWarsawDateKey(e.date || e.createdAt)) === targetMonth)
        .slice(0, 40)
        .map(e => ({
          id: e.id,
          date: e.date,
          title: e.title,
          amount: e.amount,
          siteId: e.siteId,
          status: e.approval_status,
          has_buyer_nip_pesam: e.has_buyer_nip_pesam || false,
          receipt_alert: e.receipt_alert || null,
        }));
    }
    if (name === 'check_adjacent_month_candidates') {
      const prevM = getPreviousYearMonth(targetMonth);
      const nip = args.vendor_nip ? String(args.vendor_nip).replace(/\D/g, '') : '';
      return {
        prev_month_open_deliveries: dataset.deliveries
          .filter(d => {
            const m = getYearMonth(toWarsawDateKey(d.metadata?.document_date || d.metadata?.created_at));
            if (m !== prevM) return false;
            if (nip && d.parties?.vendor?.nip !== nip) return false;
            return isDeliveryOpenOrPartial(d);
          })
          .slice(0, 20)
          .map(d => ({
            id: d.reconciliation_id,
            wz_number: d.metadata?.source_wz_id || d.reconciliation_id,
            date: toWarsawDateKey(d.metadata?.document_date || d.metadata?.created_at),
            remaining_net: getDeliveryRemainingNet(d),
          })),
        next_month_early_invoices: phaseA.next_month_early_invoices.filter(
          inv => !nip || inv.vendor_nip === nip
        ),
      };
    }
    if (name === 'submit_audit_proposal') {
      const id = `PROP-${dataset.monthKey}-${proposals.length + 1}-${Date.now().toString(36).toUpperCase()}`;
      const payload: Record<string, unknown> = {};
      if (args.target_month) payload.target_month = String(args.target_month);
      if (args.site_id) payload.site_id = String(args.site_id);
      if (args.site_name) payload.site_name = String(args.site_name);
      if (args.matched_document_no) payload.matched_document_no = String(args.matched_document_no);
      if (args.matched_document_type) payload.matched_document_type = String(args.matched_document_type);

      proposals.push({
        id,
        month_key: dataset.monthKey,
        category: (args.category || 'MISSING_LINK_PROPOSAL') as AuditProposalCategory,
        severity: (args.severity || 'MEDIUM') as 'HIGH' | 'MEDIUM' | 'INFO',
        title: String(args.title || 'Propozycja audytu'),
        description: String(args.description || ''),
        hitl_question: String(args.hitl_question || 'Czy zatwierdzić tę propozycję?'),
        recommended_action: {
          action_type: (args.action_type || 'CONFIRM_CLEAN') as FinalAuditProposal['recommended_action']['action_type'],
          target_entity_kind: (args.target_entity_kind || 'MONTH') as FinalAuditProposal['recommended_action']['target_entity_kind'],
          target_entity_id: String(args.target_entity_id || dataset.monthKey),
          ...(Object.keys(payload).length > 0 ? { payload } : {}),
        },
        evidence: { summary: String(args.evidence_summary || '') },
        status: 'PENDING',
        created_at_warsaw: nowWarsaw,
      });
      return { ok: true, proposal_id: id };
    }
    return { error: `Unknown tool: ${name}` };
  };

  let usedAi = false;
  try {
    const contents: Content[] = [
      {
        role: 'user',
        parts: [
          {
            text: `Przeprowadź Ostateczne Sprawdzenie miesiąca ${dataset.monthKey} dla firmy PESAM na podstawie czystych danych JSON (Faza A).
Masz wyłącznie narzędzia odczytu oraz \`submit_audit_proposal\`. NIE zgaduj — dla każdej wykrytej luki, konfliktu budowy, duplikatu paragon+KSeF, przesunięcia między miesiącami lub gotowości do zamknięcia wywołaj \`submit_audit_proposal\`.

Podsumowanie Fazy A:
${JSON.stringify(phaseA, null, 2)}`,
          },
        ],
      },
    ];

    for (let step = 0; step < 5; step++) {
      const response = await generateContentWithRetry(
        ai,
        {
          model: AI_MODELS.PRO_ARBITER,
          contents,
          config: {
            temperature: 0.1,
            tools: [{ functionDeclarations: AUDIT_TOOL_DECLARATIONS }],
          },
        },
        {
          label: `final-audit:${dataset.monthKey}:step${step}`,
          fallbackModels: [AI_MODELS.PRO_FALLBACK, AI_MODELS.VISION_FALLBACK],
        }
      );
      usedAi = true;

      const calls = response.functionCalls;
      if (!calls || calls.length === 0) {
        break;
      }

      const modelParts = response.candidates?.[0]?.content?.parts || [];
      contents.push({ role: 'model', parts: modelParts });

      const responseParts: Part[] = [];
      for (const call of calls) {
        const result = executeTool(call.name || '', (call.args as Record<string, unknown>) || {});
        responseParts.push({
          functionResponse: {
            name: call.name,
            response: { result },
          },
        });
      }
      contents.push({ role: 'user', parts: responseParts });
    }
  } catch (err) {
    console.warn('[FinalAuditAgent] Błąd wywołania gemini-2.5-pro, używam deterministycznego fallbacku:', err);
  }

  // Deterministyczny fallback jeśli AI nie wygenerowało propozycji
  if (proposals.length === 0) {
    if (phaseA.is_clean) {
      proposals.push({
        id: `PROP-${dataset.monthKey}-CLEAN`,
        month_key: dataset.monthKey,
        category: 'CLEAN_READY_TO_CLOSE',
        severity: 'INFO',
        title: `Miesiąc ${dataset.monthKey} gotowy do zamknięcia`,
        description: 'Brak otwartych WZ, konfliktów budów, niepowiązanych meldunków oraz podejrzanych duplikatów.',
        hitl_question: `Czy zamknąć miesiąc ${dataset.monthKey}?`,
        recommended_action: {
          action_type: 'CONFIRM_CLEAN',
          target_entity_kind: 'MONTH',
          target_entity_id: dataset.monthKey,
        },
        evidence: { phaseA_clean: true },
        status: 'PENDING',
        created_at_warsaw: nowWarsaw,
      });
    } else {
      for (const inv of phaseA.problem_invoices.slice(0, 10)) {
        proposals.push({
          id: `PROP-${dataset.monthKey}-INV-${inv.invoice_number.replace(/[^A-Z0-9]/gi, '')}`,
          month_key: dataset.monthKey,
          category: inv.alerts.some(a => a.code.includes('SITE'))
            ? 'SITE_CONFLICT_RESOLUTION'
            : 'MISSING_LINK_PROPOSAL',
          severity: 'HIGH',
          title: `Wymaga decyzji: faktura ${inv.invoice_number} (${inv.status})`,
          description: inv.alerts.map(a => a.message).join(' ') || `Faktura na kwotę ${inv.total_net.toFixed(2)} zł netto wymaga weryfikacji Biura.`,
          hitl_question: `Jak rozliczyć fakturę ${inv.invoice_number}?`,
          recommended_action: {
            action_type: inv.alerts.some(a => a.code.includes('SITE')) ? 'RESOLVE_SITE_CONFLICT' : 'LINK_WZ_TO_INVOICE',
            target_entity_kind: 'INVOICE',
            target_entity_id: inv.id,
          },
          evidence: inv,
          status: 'PENDING',
          created_at_warsaw: nowWarsaw,
        });
      }
      for (const rec of phaseA.receipts_with_buyer_nip.slice(0, 10)) {
        proposals.push({
          id: `PROP-${dataset.monthKey}-PAR-${rec.id}`,
          month_key: dataset.monthKey,
          category: 'DUPLICATE_SUSPECTED',
          severity: 'MEDIUM',
          title: `Paragon z NIP PESAM: ${rec.title} (${rec.amount.toFixed(2)} zł)`,
          description: `Paragon z dnia ${rec.date} zawiera NIP nabywcy PESAM (${rec.alert}). Sprawdź, czy nie wpłynęła też faktura KSeF.`,
          hitl_question: `Czy ten paragon ma odpowiednik w KSeF i należy go oznaczyć jako duplikat?`,
          recommended_action: {
            action_type: 'MARK_DUPLICATE',
            target_entity_kind: 'SITE_EXPENSE',
            target_entity_id: rec.id,
          },
          evidence: rec,
          status: 'PENDING',
          created_at_warsaw: nowWarsaw,
        });
      }
      for (const note of phaseA.unmatched_driver_notes.slice(0, 10)) {
        const noteVendor = (note.vendor_hint || '').toLowerCase().trim();
        const candidateInv = (dataset.invoices || []).find(inv => {
          const invMonth = inv.billing_month || getYearMonth(inv.delivery_date || inv.invoice_date);
          if (invMonth !== dataset.monthKey) return false;
          if (inv.matched_driver_note?.note_id) return false;
          const invVendor = (inv.vendor_name || inv.vendor_nip || '').toLowerCase();
          const vendorOk = !noteVendor || invVendor.includes(noteVendor) || noteVendor.includes(invVendor);
          const siteOk = !note.site_id || !inv.target_site_id || inv.target_site_id === note.site_id;
          return vendorOk && siteOk;
        });

        proposals.push({
          id: `PROP-${dataset.monthKey}-NOTE-${note.id.replace(/[^A-Z0-9]/gi, '')}`,
          month_key: dataset.monthKey,
          category: 'MISSING_LINK_PROPOSAL',
          severity: candidateInv ? 'HIGH' : 'MEDIUM',
          title: candidateInv
            ? `Niepodpięty meldunek (${note.driver_name}) ↔ kandydat ${candidateInv.invoice_number}`
            : `Niepodpięty meldunek kierowcy: ${note.driver_name} (${note.date || dataset.monthKey})`,
          description: candidateInv
            ? `Meldunek z dnia ${note.date} (${note.vendor_hint || 'dostawca'}, ${note.site_hint || 'budowa'}) nie został spięty z dokumentem. W miesiącu ${dataset.monthKey} istnieje pasująca faktura ${candidateInv.invoice_number} (${candidateInv.total_net_ksef.toFixed(2)} zł netto) bez podpiętego meldunku.`
            : `Meldunek kierowcy z dnia ${note.date} (${note.vendor_hint || 'brak dostawcy'}, tryb: ${note.purchase_mode || 'brak'}) nadal nie ma powiązanej faktury KSeF ani WZ. Treść: „${note.raw_text.slice(0, 140)}”.`,
          hitl_question: candidateInv
            ? `Czy spiąć meldunek ${note.driver_name} (${note.date}) z fakturą ${candidateInv.invoice_number}?`
            : `Czy meldunek kierowcy ${note.driver_name} (${note.date}) czeka jeszcze na dokument, czy należy go podpiąć ręcznie?`,
          recommended_action: {
            action_type: 'LINK_DRIVER_NOTE',
            target_entity_kind: 'DRIVER_NOTE',
            target_entity_id: note.id,
            payload: candidateInv
              ? {
                  invoice_id: candidateInv.id || candidateInv.invoice_number,
                  invoice_number: candidateInv.invoice_number,
                }
              : undefined,
          },
          evidence: {
            note,
            candidate_invoice: candidateInv
              ? {
                  id: candidateInv.id || candidateInv.invoice_number,
                  invoice_number: candidateInv.invoice_number,
                  invoice_date: candidateInv.invoice_date,
                  vendor_name: candidateInv.vendor_name,
                  total_net_ksef: candidateInv.total_net_ksef,
                }
              : null,
          },
          status: 'PENDING',
          created_at_warsaw: nowWarsaw,
        });
      }
      if (proposals.length === 0) {
        for (const del of phaseA.open_deliveries.slice(0, 10)) {
          proposals.push({
            id: `PROP-${dataset.monthKey}-WZ-${del.wz_number.replace(/[^A-Z0-9]/gi, '')}`,
            month_key: dataset.monthKey,
            category: del.has_site_conflict ? 'SITE_CONFLICT_RESOLUTION' : 'MISSING_LINK_PROPOSAL',
            severity: 'MEDIUM',
            title: `Otwarta WZ bez faktury: ${del.wz_number} (${del.remaining_net.toFixed(2)} zł)`,
            description: `Dokument WZ ${del.wz_number} z dnia ${del.date} (${del.vendor_name}, ${del.site_name}) ma nierozliczoną kwotę ${del.remaining_net.toFixed(2)} zł netto.`,
            hitl_question: `Czy dokument WZ ${del.wz_number} ma już fakturę KSeF w systemie lub czeka na wystawienie?`,
            recommended_action: {
              action_type: del.has_site_conflict ? 'RESOLVE_SITE_CONFLICT' : 'LINK_WZ_TO_INVOICE',
              target_entity_kind: 'WZ',
              target_entity_id: del.id,
            },
            evidence: del,
            status: 'PENDING',
            created_at_warsaw: nowWarsaw,
          });
        }
      }
    }
  }

  return { phaseA, proposals, usedAi };
}
