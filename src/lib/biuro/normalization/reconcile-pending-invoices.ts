// src/lib/biuro/normalization/reconcile-pending-invoices.ts
//
// Ponowne przeliczanie otwartych/częściowych faktur (`PARTIAL_MATCH`, `MISSING_WZ_ITEMS`)
// po pojawieniu się nowego dokumentu WZ w bazie lub na żądanie z UI.

import { adminDb } from '@/lib/firebase/admin';
import { KSeFReconciler, DriverNoteCandidate } from './ksef-reconciler';
import { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import { BiuroMatchingPolicy, DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import { BiuroLogger } from '@/lib/biuro/biuro-logger';

export async function reconcilePendingInvoicesForVendor(vendorNip?: string): Promise<number> {
  const sanitizedNip = (vendorNip || '').replace(/\D/g, '');

  const invQuery = sanitizedNip
    ? adminDb.collection('reconciled_invoices').where('vendor_nip', '==', sanitizedNip).limit(50)
    : adminDb.collection('reconciled_invoices').limit(50);

  const invSnap = await invQuery.get();
  const pendingDocs = invSnap.docs.filter(d => {
    const data = d.data() as KSeFMatchResult;
    const status = data.overall_status;
    return (
      status === 'PARTIAL_MATCH' ||
      status === 'MISSING_WZ_ITEMS' ||
      (!data.target_site && (status === 'FULLY_MATCHED' || status === 'PRICE_DISCREPANCY'))
    );
  });

  if (pendingDocs.length === 0) return 0;

  let policy = DEFAULT_BIURO_MATCHING_POLICY;
  try {
    const policySnap = await adminDb.doc('settings/biuro_matching_policy').get();
    if (policySnap.exists) policy = policySnap.data() as BiuroMatchingPolicy;
  } catch {
    // ignore
  }

  let driverNotes: DriverNoteCandidate[] = [];
  try {
    const notesSnap = await adminDb.collection('driver_wz_notes').limit(50).get();
    driverNotes = notesSnap.docs.map(d => ({
      id: d.id,
      ...(d.data() as Omit<DriverNoteCandidate, 'id'>),
    }));
  } catch {
    // ignore
  }

  let updatedCount = 0;

  for (const invDoc of pendingDocs) {
    const prev = invDoc.data() as KSeFMatchResult;
    const nip = (prev.vendor_nip || '').replace(/\D/g, '');
    if (!nip) continue;

    const delSnap = await adminDb
      .collection('reconciled_deliveries')
      .where('parties.vendor.nip', '==', nip)
      .limit(100)
      .get();
    const openDeliveries = delSnap.docs.map(d => d.data() as ReconciledDelivery);

    const newResult = KSeFReconciler.reconcileInvoice({
      ksefInvoice: {
        invoice_number: prev.invoice_number,
        invoice_date: prev.invoice_date,
        vendor_nip: nip,
        vendor_name: prev.vendor_name,
        ksef_id: prev.ksef_id || null,
        referenced_wz_numbers: prev.referenced_wz_numbers || [],
        items: (prev.item_matches || []).map(it => ({
          name: it.ksef_item_name,
          quantity: it.ksef_quantity,
          unit: it.ksef_unit,
          unit_price_net: it.ksef_price_net,
          total_net: it.ksef_total_net,
        })),
        total_net: prev.total_net_ksef || 0,
      },
      deliveries: openDeliveries,
      driverNotes,
      policy,
    });
    newResult.invoice_category = prev.invoice_category || 'MATERIAL_PURCHASE';

    await adminDb.collection('reconciled_invoices').doc(invDoc.id).set(
      {
        ...newResult,
        updated_at: new Date().toISOString(),
      },
      { merge: true }
    );
    updatedCount++;

    if (newResult.overall_status === 'FULLY_MATCHED' || newResult.overall_status === 'PRICE_DISCREPANCY') {
      const matchedIds = new Set<string>();
      for (const item of newResult.item_matches) {
        for (const ref of item.matched_deliveries || []) {
          matchedIds.add(ref.reconciliation_id);
        }
      }
      await Promise.all(
        Array.from(matchedIds).map(id =>
          adminDb.collection('reconciled_deliveries').doc(id).update({
            'financial_summary.ksef_matched_invoice_no': prev.invoice_number,
          })
        )
      );
    }

    if (newResult.overall_status !== prev.overall_status) {
      await BiuroLogger.log({
        run_id: `RECONCILE-${invDoc.id}`,
        file_name: prev.invoice_number,
        step: 'INVOICE_AUTO_REFRESH',
        level: newResult.overall_status === 'FULLY_MATCHED' ? 'SUCCESS' : 'INFO',
        message: `Zaktualizowano rozliczenie faktury ${prev.invoice_number}: ${prev.overall_status} → ${newResult.overall_status}`,
      });
    }
  }

  return updatedCount;
}
