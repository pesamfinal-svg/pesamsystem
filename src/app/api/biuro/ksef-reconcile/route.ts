// src/app/api/biuro/ksef-reconcile/route.ts
//
// Endpoint Uzgadniania Faktury KSeF / PDF ze Zbuforowanymi Kwitami WZ (N-do-1)

import { NextResponse } from 'next/server';
import { KSeFReconciler, KSeFInvoiceInput, DriverNoteCandidate } from '@/lib/biuro/normalization/ksef-reconciler';
import { runAutonomousReconciliationOrchestrator } from '@/lib/biuro/normalization/reconciliation-orchestrator.agent';
import {
  applyInvoiceAllocationsToDeliveries,
  resolveInvoiceSiteForAllocation,
  rollbackInvoiceAllocationsFromDeliveries,
} from '@/lib/biuro/normalization/delivery-allocations';
import { ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import { BiuroMatchingPolicy, DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import { adminDb } from '@/lib/firebase/admin';
import { enqueueDocumentForV2Enrichment } from '@/lib/biuro/v2/enrichment-queue.service';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { ksefInvoice, deliveries: providedDeliveries, policy: providedPolicy } = body as {
      ksefInvoice: KSeFInvoiceInput;
      deliveries?: ReconciledDelivery[];
      policy?: BiuroMatchingPolicy;
    };

    if (!ksefInvoice || !ksefInvoice.items || ksefInvoice.items.length === 0) {
      return NextResponse.json(
        { error: 'Brak wymaganego pola "ksefInvoice" z listą pozycji faktury.' },
        { status: 400 }
      );
    }

    let policy = providedPolicy;
    if (!policy) {
      try {
        const policySnap = await adminDb.doc('settings/biuro_matching_policy').get();
        policy = policySnap.exists
          ? (policySnap.data() as BiuroMatchingPolicy)
          : DEFAULT_BIURO_MATCHING_POLICY;
      } catch {
        policy = DEFAULT_BIURO_MATCHING_POLICY;
      }
    }

    let deliveriesToMatch = providedDeliveries || [];

    if (deliveriesToMatch.length === 0 && ksefInvoice.vendor_nip) {
      const sanitizedNip = ksefInvoice.vendor_nip.replace(/\D/g, '');
      const snapshot = await adminDb
        .collection('reconciled_deliveries')
        .where('parties.vendor.nip', '==', sanitizedNip)
        .limit(100)
        .get();
      deliveriesToMatch = snapshot.docs.map(d => d.data() as ReconciledDelivery);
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

    const rawMatchResult = KSeFReconciler.reconcileWithTier2Fallback({
      ksefInvoice,
      deliveries: deliveriesToMatch,
      driverNotes,
      policy,
      hasVendorWzHistory: deliveriesToMatch.length > 0,
    });

    const orchOut = await runAutonomousReconciliationOrchestrator({
      initialResult: rawMatchResult,
      ksefInvoiceInput: ksefInvoice,
      deliveries: deliveriesToMatch,
      driverNotes,
      policy,
      persistAliases: true,
    });
    const matchResult = orchOut.updatedResult;

    // Zapisz wynik rozliczenia faktury w kolekcji `reconciled_invoices`
    const cleanInvId = (ksefInvoice.invoice_number || `INV-${Date.now()}`).replace(/[^A-Za-z0-9]/g, '_');
    await adminDb.collection('reconciled_invoices').doc(cleanInvId).set(
      {
        ...matchResult,
        updated_at: new Date().toISOString(),
      },
      { merge: true }
    );

    if (ksefInvoice.invoice_number) {
      await rollbackInvoiceAllocationsFromDeliveries(ksefInvoice.invoice_number);
      const resolvedInvoiceSite = resolveInvoiceSiteForAllocation(matchResult);
      await applyInvoiceAllocationsToDeliveries(
        ksefInvoice.invoice_number,
        matchResult.item_matches,
        resolvedInvoiceSite
      );
    }

    // V2: Zapisz fakturę z KSeF również do kolejki 2. Toku Grafu Wiedzy
    void enqueueDocumentForV2Enrichment({
      source_collection: 'reconciled_invoices',
      source_doc_id: cleanInvId,
      document_number: ksefInvoice.invoice_number || null,
      vendor_nip: ksefInvoice.vendor_nip || null,
      vendor_name: ksefInvoice.vendor_name || null,
      declared_site_id: matchResult.target_site_id || null,
      printed_site_hint: ksefInvoice.target_site_hint || null,
      storage_path: null,
      mime_type: null,
      driver_clicked_mode: null,
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      data: matchResult,
      matched_deliveries_count: deliveriesToMatch.length,
    });
  } catch (err: any) {
    console.error('[API /api/biuro/ksef-reconcile] Error:', err);
    return NextResponse.json(
      { error: err.message || 'Błąd wewnętrzny podczas uzgadniania faktury.' },
      { status: 500 }
    );
  }
}
