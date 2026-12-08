// src/lib/biuro/site-expense-sync.ts
// Pomocnik serwerowy do tworzenia wpisów `site_expenses` w statusie `PENDING_CONSERVATOR`
// oraz automatycznej aktualizacji kwoty po sparowaniu WZ / notatki kierowcy z fakturą KSeF.

import { GoogleGenAI, Type } from '@google/genai';
import { adminDb } from '@/lib/firebase/admin';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import { generateBatchEmbeddings } from '@/lib/biuro/normalization/item-embedding.service';
import type { SiteExpenseSourceFile, SiteExpenseSourceType } from '@/types/biuro/siteExpense.types';
import { getTodayWarsaw } from '@/lib/biuro/date-utils';
import { parsePolishCurrencyAmount } from '@/lib/biuro/site-cost-ledger';
import { recordBlackboxEvent } from '@/lib/biuro/blackbox-ledger';
import {
  computeRepairItemsAmountFromInvoice,
  type InvoiceItemForRepairMatch,
} from '@/lib/biuro/repair-amount-matcher';

export { parsePolishCurrencyAmount };

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
  location: 'global',
});

export async function detectRepairIntentFromNote(noteText: string): Promise<{
  is_repair_expense: boolean;
  purpose_note: string | null;
}> {
  const cleaned = (noteText || '').trim();
  if (!cleaned) {
    return { is_repair_expense: false, purpose_note: null };
  }

  try {
    const response = await generateContentWithRetry(
      ai,
      {
        model: 'gemini-2.5-flash-lite',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Przeanalizuj notatkę kierowcy do dokumentu zakupu (WZ/Faktura): "${cleaned}".
Czy notatka wskazuje na naprawę, wymianę uszkodzonego sprzętu, zakup części zamiennych lub koszt serwisowy powiązany ze zwrotem/uszkodzeniem z budowy (np. "do zwróconej uszkodzonej lampy z budowy", "części do naprawy zagęszczarki", "wymiana zepsutej wtyczki")?
Zwróć JSON:
- is_repair_expense: true jeśli to zakup naprawczy/serwisowy/wymiana uszkodzonego sprzętu, false jeśli to zwykły zakup materiałów budowlanych na budowę.
- purpose_note: krótkie podsumowanie celu/uwagi lub null jeśli brak.`,
              },
            ],
          },
        ],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              is_repair_expense: { type: Type.BOOLEAN },
              purpose_note: { type: Type.STRING, nullable: true },
            },
            required: ['is_repair_expense'],
          },
        },
      },
      { label: 'detect-repair-intent' }
    );

    const parsed = JSON.parse(response.text || '{}');
    return {
      is_repair_expense: Boolean(parsed.is_repair_expense),
      purpose_note: parsed.purpose_note ? String(parsed.purpose_note).trim() : cleaned,
    };
  } catch {
    // Awaryjnie prosty heurystyczny fallback, żeby nie zgubić ewidentnej naprawy przy błędzie AI
    const repairRegex = /napraw|uszkodz|zepsut|zwr[óo]con|serwis|wymian|awari|rozdzieln/i;
    const matched = repairRegex.test(cleaned);
    return {
      is_repair_expense: matched,
      purpose_note: matched ? cleaned : null,
    };
  }
}

export interface CreatePendingSiteExpenseParams {
  siteId: string;
  siteName: string;
  title: string;
  category?: string;
  amount?: number | null;
  awaitingAmount?: boolean;
  date: string;
  notes?: string | null;
  sourceType: SiteExpenseSourceType;
  linkedDocType: 'WZ' | 'FAKTURA' | 'PARAGON' | 'DRIVER_NOTE';
  linkedDocId?: string | null;
  linkedDocNo?: string | null;
  linkedNoteId?: string | null;
  vendorName?: string | null;
  vendorNip?: string | null;
  hasBuyerNipPesam?: boolean;
  isRefund?: boolean;
  amountNeedsConfirmation?: boolean;
  imageHash?: string | null;
  vehicleId?: string | null;
  vehicleLabel?: string | null;
  receiptAlert?: string | null;
  postCloseAdjustment?: boolean;
  sourceFile?: SiteExpenseSourceFile | null;
  itemsPreview?: Array<{ name: string; quantity?: number; unit?: string; total_net?: number | null }>;
  repairItemNames?: string[];
  repairAssetId?: string | null;
  repairAssetLabel?: string | null;
  reportedByName?: string;
  reportedByUid?: string;
}

export async function createPendingSiteExpense(params: CreatePendingSiteExpenseParams): Promise<string> {
  const parsedRaw = typeof params.amount === 'number' ? params.amount : parsePolishCurrencyAmount(params.amount);
  const numericAmount =
    Number.isFinite(parsedRaw) && parsedRaw !== 0
      ? Math.round(parsedRaw * 100) / 100
      : 0;

  const isRefund = Boolean(params.isRefund || numericAmount < 0);
  const awaiting =
    params.awaitingAmount !== undefined ? params.awaitingAmount : numericAmount === 0;

  const noteTextForEmb = [params.title, params.notes].filter(Boolean).join(' — ').trim();
  const noteEmbMap = noteTextForEmb ? await generateBatchEmbeddings([noteTextForEmb]) : null;
  const noteEmbedding = noteEmbMap?.get(noteTextForEmb);
  const effectiveDate = params.date || getTodayWarsaw();

  const docRef = await adminDb.collection('site_expenses').add({
    siteId: params.siteId,
    siteName: params.siteName || params.siteId,
    title: params.title.trim() || 'Zakup / naprawa na budowę',
    category: params.category || 'NAPRAWA',
    amount: numericAmount,
    awaiting_amount: awaiting,
    is_refund: isRefund,
    ...(params.amountNeedsConfirmation ? { amount_needs_confirmation: true } : {}),
    date: effectiveDate,
    notes: (params.notes || '').trim(),
    ...(noteEmbedding ? { note_embedding: noteEmbedding } : {}),
    approval_status: 'PENDING_CONSERVATOR',
    source_type: params.sourceType,
    linked_doc_type: params.linkedDocType,
    linked_doc_id: params.linkedDocId ?? null,
    linked_doc_no: params.linkedDocNo ?? null,
    linked_note_id: params.linkedNoteId ?? null,
    vendor_name: params.vendorName ?? null,
    ...(params.vendorNip ? { vendor_nip: params.vendorNip } : {}),
    ...(params.hasBuyerNipPesam ? { has_buyer_nip_pesam: true } : {}),
    ...(params.imageHash ? { image_hash: params.imageHash } : {}),
    ...(params.vehicleId ? { vehicle_id: params.vehicleId } : {}),
    ...(params.vehicleLabel ? { vehicle_label: params.vehicleLabel } : {}),
    ...(params.repairItemNames && params.repairItemNames.length > 0
      ? { repair_item_names: params.repairItemNames }
      : {}),
    ...(params.repairAssetId ? { repair_asset_id: params.repairAssetId } : {}),
    ...(params.repairAssetLabel ? { repair_asset_label: params.repairAssetLabel } : {}),
    ...(params.receiptAlert ? { receipt_alert: params.receiptAlert } : {}),
    ...(params.postCloseAdjustment ? { post_close_adjustment: true } : {}),
    source_file: params.sourceFile ?? null,
    items_preview: params.itemsPreview ?? [],
    reportedByUid: params.reportedByUid || 'DRIVER_APP',
    reportedByName: params.reportedByName || 'Kierowca',
    createdAt: new Date().toISOString(),
  });

  void recordBlackboxEvent({
    document_date: effectiveDate,
    actor: 'DRIVER',
    event_type: 'RECEIPT_CREATED',
    entity: {
      kind: 'SITE_EXPENSE',
      id: docRef.id,
      number: params.linkedDocNo ?? null,
      site_id: params.siteId,
      vendor_nip: params.vendorNip ?? null,
    },
    reason_code: params.receiptAlert || params.sourceType,
    after_snapshot: {
      amount: numericAmount,
      is_refund: isRefund,
      category: params.category || 'NAPRAWA',
    },
  });

  return docRef.id;
}

export async function syncLinkedSiteExpensesAmount(opts: {
  linkedDocIds?: string[];
  linkedDocNos?: string[];
  linkedNoteIds?: string[];
  amount: number;
  amountByDocId?: Record<string, number>;
  amountByDocNo?: Record<string, number>;
  invoiceNo?: string;
  invoiceItems?: InvoiceItemForRepairMatch[];
}): Promise<number> {
  const {
    linkedDocIds = [],
    linkedDocNos = [],
    linkedNoteIds = [],
    amount,
    amountByDocId,
    amountByDocNo,
    invoiceItems = [],
  } = opts;
  if (!Number.isFinite(amount) || amount <= 0) return 0;

  const roundedFallbackAmount = Math.round(amount * 100) / 100;
  const matchedRefs = new Map<
    string,
    {
      ref: FirebaseFirestore.DocumentReference;
      targetAmount: number;
      amountNeedsConfirmation?: boolean;
    }
  >();

  const collect = async (field: 'linked_doc_id' | 'linked_doc_no' | 'linked_note_id', values: string[]) => {
    const cleanValues = Array.from(new Set(values.map(v => v?.trim()).filter(Boolean)));
    for (const val of cleanValues) {
      try {
        const snap = await adminDb.collection('site_expenses').where(field, '==', val).get();
        for (const doc of snap.docs) {
          const data = doc.data();
          if (data.awaiting_amount || !data.amount || data.amount === 0) {
            const perDocAmount =
              (data.linked_doc_id && amountByDocId?.[data.linked_doc_id]) ||
              (data.linked_doc_no && amountByDocNo?.[data.linked_doc_no]) ||
              roundedFallbackAmount;

            const repairItemNames = Array.isArray(data.repair_item_names)
              ? data.repair_item_names.map((s: unknown) => String(s || '').trim()).filter(Boolean)
              : [];

            if (repairItemNames.length > 0) {
              const matchRes = computeRepairItemsAmountFromInvoice({
                repairItemNames,
                invoiceItems,
                fallbackTotalAmount: perDocAmount,
              });
              matchedRefs.set(doc.id, {
                ref: doc.ref,
                targetAmount: matchRes.amount,
                amountNeedsConfirmation: matchRes.amountNeedsConfirmation,
              });
            } else {
              matchedRefs.set(doc.id, {
                ref: doc.ref,
                targetAmount: Math.round(perDocAmount * 100) / 100,
              });
            }
          }
        }
      } catch {
        // ignore query failure
      }
    }
  };

  await Promise.all([
    collect('linked_doc_id', linkedDocIds),
    collect('linked_doc_no', linkedDocNos),
    collect('linked_note_id', linkedNoteIds),
  ]);

  let updated = 0;
  for (const { ref, targetAmount, amountNeedsConfirmation } of matchedRefs.values()) {
    await ref.update({
      amount: targetAmount,
      awaiting_amount: false,
      amount_synced_at: new Date().toISOString(),
      ...(typeof amountNeedsConfirmation === 'boolean'
        ? { amount_needs_confirmation: amountNeedsConfirmation }
        : {}),
      ...(opts.invoiceNo ? { amount_synced_from_invoice: opts.invoiceNo } : {}),
    });
    updated++;
  }
  return updated;
}
