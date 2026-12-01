// src/app/api/biuro/ksef-reconcile/route.ts
//
// Endpoint Uzgadniania Faktury KSeF / PDF ze Zbuforowanymi Kwitami WZ (N-do-1)

import { NextResponse } from 'next/server';
import { KSeFReconciler, KSeFInvoiceInput, DriverNoteCandidate } from '@/lib/biuro/normalization/ksef-reconciler';
import { ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import { BiuroMatchingPolicy, DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import { adminDb } from '@/lib/firebase/admin';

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

    const matchResult = KSeFReconciler.reconcileInvoice({
      ksefInvoice,
      deliveries: deliveriesToMatch,
      driverNotes,
      policy,
    });

    // Zapisz wynik rozliczenia faktury w kolekcji `reconciled_invoices`
    const cleanInvId = (ksefInvoice.invoice_number || `INV-${Date.now()}`).replace(/[^A-Za-z0-9]/g, '_');
    await adminDb.collection('reconciled_invoices').doc(cleanInvId).set(
      {
        ...matchResult,
        updated_at: new Date().toISOString(),
      },
      { merge: true }
    );

    // Jeśli faktura jest w pełni pokryta przez WZ, oznacz powiązane WZ numerem faktury
    if (matchResult.overall_status === 'FULLY_MATCHED' || matchResult.overall_status === 'PRICE_DISCREPANCY') {
      const matchedIds = new Set<string>();
      for (const item of matchResult.item_matches) {
        for (const ref of item.matched_deliveries || []) {
          matchedIds.add(ref.reconciliation_id);
        }
      }
      await Promise.all(
        Array.from(matchedIds).map(id =>
          adminDb.collection('reconciled_deliveries').doc(id).update({
            'financial_summary.ksef_matched_invoice_no': ksefInvoice.invoice_number,
          })
        )
      );
    }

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
