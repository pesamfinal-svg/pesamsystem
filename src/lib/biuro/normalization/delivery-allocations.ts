// src/lib/biuro/normalization/delivery-allocations.ts
// Zarządzanie alokacjami pozycji faktur na dokumentach WZ (`reconciled_deliveries`)
// Zapewnia idempotentny zapis zużycia per pozycja (N-do-M) oraz czyste cofanie przy usunięciu faktury.

import { adminDb } from '@/lib/firebase/admin';
import type { KSeFMatchResult, ReconciledDelivery, ReconciledItem } from '@/types/biuro/reconciledDelivery.types';
import { DeterministicMathEngine } from './deterministic-math.engine';

function recomputeDeliveryBillingState(
  delivery: ReconciledDelivery,
  nowIso: string
): Partial<ReconciledDelivery> {
  const items: ReconciledItem[] = (delivery.items || []).map(item => {
    const allocs = (item.invoice_allocations || []).filter(a => a.quantity > 0.0001);
    const billedRaw = DeterministicMathEngine.roundUnits(
      allocs.filter(a => a.match_track === 'RAW').reduce((s, a) => s + a.quantity, 0)
    );
    const billedNorm = DeterministicMathEngine.roundUnits(
      allocs.filter(a => a.match_track === 'NORMALIZED').reduce((s, a) => s + a.quantity, 0)
    );
    return {
      ...item,
      billed_raw_qty: billedRaw,
      billed_norm_qty: billedNorm,
      invoice_allocations: allocs,
    };
  });

  const allInvoiceNos = Array.from(
    new Set(
      items.flatMap(it => (it.invoice_allocations || []).map(a => a.invoice_number)).filter(Boolean)
    )
  );

  let fullyBilledItems = 0;
  let anyBilled = false;
  for (const it of items) {
    const rawUsed = it.billed_raw_qty || 0;
    const normUsed = it.billed_norm_qty || 0;
    const normPerRaw =
      it.raw.quantity > 0 && it.normalized.quantity > 0
        ? it.normalized.quantity / it.raw.quantity
        : it.conversion?.multiplier && it.conversion.multiplier > 0
        ? it.conversion.multiplier
        : 1;
    const effectiveRawUsed = DeterministicMathEngine.roundUnits(
      rawUsed + (normPerRaw > 0 ? normUsed / normPerRaw : normUsed)
    );
    const effectiveNormUsed = DeterministicMathEngine.roundUnits(
      normUsed + rawUsed * normPerRaw
    );
    const rawFull = it.raw.quantity > 0 && effectiveRawUsed >= it.raw.quantity - 0.01;
    const normFull = it.normalized.quantity > 0 && effectiveNormUsed >= it.normalized.quantity - 0.01;
    if (rawUsed > 0.001 || normUsed > 0.001) anyBilled = true;
    if (rawFull || normFull) fullyBilledItems++;
  }

  const billingStatus: 'OPEN' | 'PARTIALLY_BILLED' | 'FULLY_BILLED' =
    items.length > 0 && fullyBilledItems === items.length
      ? 'FULLY_BILLED'
      : anyBilled
      ? 'PARTIALLY_BILLED'
      : 'OPEN';

  return {
    items,
    financial_summary: {
      ...delivery.financial_summary,
      billing_status: billingStatus,
      ksef_matched_invoice_nos: allInvoiceNos,
      ksef_matched_invoice_no: allInvoiceNos.length > 0 ? allInvoiceNos[0] : null,
    },
  };
}

export interface ResolvedInvoiceSite {
  siteId: string;
  siteName: string;
  siteCandidateIds?: string[];
}

export function resolveInvoiceSiteForAllocation(
  invoice: KSeFMatchResult | null | undefined
): ResolvedInvoiceSite | null {
  if (!invoice) return null;
  const siteCandidateIds = (invoice.site_candidates || []).map(c => c.id).filter(Boolean);
  if (invoice.target_site_id && invoice.target_site && invoice.target_site !== 'Nie przypisano') {
    return {
      siteId: invoice.target_site_id,
      siteName: invoice.target_site,
      siteCandidateIds,
    };
  }
  if (
    invoice.site_match_status === 'MATCHED' &&
    invoice.suggested_site_id &&
    invoice.suggested_site_name
  ) {
    return {
      siteId: invoice.suggested_site_id,
      siteName: invoice.suggested_site_name,
      siteCandidateIds,
    };
  }
  return null;
}

export async function applyInvoiceAllocationsToDeliveries(
  invoiceNumber: string,
  itemMatches: KSeFMatchResult['item_matches'],
  resolvedInvoiceSite?: ResolvedInvoiceSite | null
): Promise<void> {
  const nowIso = new Date().toISOString();
  // Zbierz nowe alokacje pogrupowane po reconciliation_id -> lp
  const perDelivery = new Map<
    string,
    Map<number, Array<{ quantity: number; match_track: 'RAW' | 'NORMALIZED' }>>
  >();

  for (const m of itemMatches || []) {
    for (const ref of m.matched_deliveries || []) {
      if (!ref.reconciliation_id || ref.quantity <= 0) continue;
      if (!perDelivery.has(ref.reconciliation_id)) {
        perDelivery.set(ref.reconciliation_id, new Map());
      }
      const lpMap = perDelivery.get(ref.reconciliation_id)!;
      if (!lpMap.has(ref.lp)) lpMap.set(ref.lp, []);
      lpMap.get(ref.lp)!.push({ quantity: ref.quantity, match_track: ref.match_track });
    }
  }

  await Promise.all(
    Array.from(perDelivery.entries()).map(async ([recId, lpMap]) => {
      const ref = adminDb.collection('reconciled_deliveries').doc(recId);
      const snap = await ref.get();
      if (!snap.exists) return;

      const delivery = snap.data() as ReconciledDelivery;
      const updatedItems: ReconciledItem[] = (delivery.items || []).map(item => {
        // Najpierw usuń stare wpisy dla tej samej faktury (idempotencja)
        const keptAllocs = (item.invoice_allocations || []).filter(
          a => a.invoice_number !== invoiceNumber
        );
        const newForLp = lpMap.get(item.lp) || [];
        for (const n of newForLp) {
          keptAllocs.push({
            invoice_number: invoiceNumber,
            quantity: n.quantity,
            match_track: n.match_track,
            allocated_at: nowIso,
          });
        }
        return {
          ...item,
          invoice_allocations: keptAllocs,
        };
      });

      const patch = recomputeDeliveryBillingState({ ...delivery, items: updatedItems }, nowIso);
      const updatePayload: Record<string, any> = {
        items: patch.items,
        financial_summary: patch.financial_summary,
      };

      if (!delivery.parties?.target_site_id && resolvedInvoiceSite?.siteId) {
        const candIds = (delivery.parties?.site_candidates || []).map(c => c.id);
        const noCandidates = candIds.length === 0;
        const inCandidates = candIds.includes(resolvedInvoiceSite.siteId);
        const rawHint = (delivery.parties?.raw_site_hint || '').trim();
        const rawHintConflicts =
          delivery.parties?.site_match_status === 'MATCHED' &&
          Boolean(rawHint) &&
          !inCandidates;

        if ((noCandidates || inCandidates) && !rawHintConflicts) {
          updatePayload['parties.target_site_id'] = resolvedInvoiceSite.siteId;
          updatePayload['parties.target_site'] = resolvedInvoiceSite.siteName;
          updatePayload['parties.site_match_status'] = 'MATCHED';
          updatePayload['parties.site_resolution_source'] = 'INVOICE_SETTLED';
        }
      }

      await ref.update(updatePayload);
    })
  );
}

export async function rollbackInvoiceAllocationsFromDeliveries(
  invoiceNumber: string,
  candidateDeliveryIds: string[] = []
): Promise<void> {
  const nowIso = new Date().toISOString();
  const idSet = new Set(candidateDeliveryIds.filter(Boolean));

  // Upewnij się, że złapiemy też WZ mające przypisany ten numer w financial_summary (zarówno pojedynczy jak i w tablicy)
  try {
    const [byMatchedSnap, byArraySnap] = await Promise.all([
      adminDb
        .collection('reconciled_deliveries')
        .where('financial_summary.ksef_matched_invoice_no', '==', invoiceNumber)
        .get(),
      adminDb
        .collection('reconciled_deliveries')
        .where('financial_summary.ksef_matched_invoice_nos', 'array-contains', invoiceNumber)
        .get(),
    ]);
    for (const d of byMatchedSnap.docs) idSet.add(d.id);
    for (const d of byArraySnap.docs) idSet.add(d.id);
  } catch {
    // ignore
  }

  await Promise.all(
    Array.from(idSet).map(async (recId) => {
      const ref = adminDb.collection('reconciled_deliveries').doc(recId);
      const snap = await ref.get();
      if (!snap.exists) return;

      const delivery = snap.data() as ReconciledDelivery;
      const updatedItems = (delivery.items || []).map(item => ({
        ...item,
        invoice_allocations: (item.invoice_allocations || []).filter(
          a => a.invoice_number !== invoiceNumber
        ),
      }));

      const patch = recomputeDeliveryBillingState({ ...delivery, items: updatedItems }, nowIso);
      const updatePayload: Record<string, any> = {
        items: patch.items,
        financial_summary: patch.financial_summary,
      };

      if (!delivery.parties?.target_site_id && resolvedInvoiceSite?.siteId) {
        const candIds = (delivery.parties?.site_candidates || []).map(c => c.id);
        const noCandidates = candIds.length === 0;
        const inCandidates = candIds.includes(resolvedInvoiceSite.siteId);
        const rawHint = (delivery.parties?.raw_site_hint || '').trim();
        const rawHintConflicts =
          delivery.parties?.site_match_status === 'MATCHED' &&
          Boolean(rawHint) &&
          !inCandidates;

        if ((noCandidates || inCandidates) && !rawHintConflicts) {
          updatePayload['parties.target_site_id'] = resolvedInvoiceSite.siteId;
          updatePayload['parties.target_site'] = resolvedInvoiceSite.siteName;
          updatePayload['parties.site_match_status'] = 'MATCHED';
          updatePayload['parties.site_resolution_source'] = 'INVOICE_SETTLED';
        }
      }

      await ref.update(updatePayload);
    })
  );
}
