// src/app/api/biuro/reconciled-deliveries/route.ts
// Endpoint do odczytu, aktualizacji budowy i usuwania dokumentów WZ w kolekcji `reconciled_deliveries`
// Czysta baza Firestore: brak sztucznych danych zastępczych.

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import { saveSiteAliasIfSpecific } from '@/lib/biuro/site-aliases';
import type { SiteRecord } from '@/lib/biuro/site-matcher';
import { reconcilePendingInvoicesForVendor } from '@/lib/biuro/normalization/reconcile-pending-invoices';
import { resolveInvoiceDocRef } from '@/lib/biuro/normalization/invoice-id';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const snapshot = await adminDb
      .collection('reconciled_deliveries')
      .orderBy('metadata.created_at', 'desc')
      .limit(500)
      .get();

    const list: ReconciledDelivery[] = snapshot.docs.map(d => d.data() as ReconciledDelivery);

    return NextResponse.json(
      {
        success: true,
        count: list.length,
        data: list,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    console.error('[API /api/biuro/reconciled-deliveries GET] Error:', err);
    return NextResponse.json({
      success: false,
      count: 0,
      data: [],
      error: err.message,
    }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const {
      reconciliation_id,
      target_site_id,
      target_site,
      approve_hitl,
      signed_by,
      reconcile_vendor_invoices,
    } = body as {
      reconciliation_id: string;
      target_site_id?: string | null;
      target_site?: string;
      approve_hitl?: boolean;
      signed_by?: string;
      reconcile_vendor_invoices?: boolean;
    };

    if (!reconciliation_id) {
      return NextResponse.json({ error: 'Wymagane pole: reconciliation_id' }, { status: 400 });
    }

    const updates: Record<string, any> = {};
    if (target_site !== undefined) {
      updates['parties.target_site_id'] = target_site_id ?? null;
      updates['parties.target_site'] = target_site;
      updates['parties.site_match_status'] = target_site_id ? 'MATCHED' : 'UNMATCHED';
      updates['parties.site_resolution_source'] = target_site_id ? 'MANUAL' : null;
      updates['parties.site_match_confidence'] = target_site_id ? 100 : 0;
      updates['parties.site_match_method'] = target_site_id ? 'MANUAL' : 'UNMATCHED';
    }
    if (approve_hitl) {
      updates['metadata.status'] = 'AUTO_RECONCILED';
      updates['manager_signature'] = {
        is_signed: true,
        signed_at: new Date().toISOString(),
        signed_by: signed_by || 'Użytkownik (Biuro HITL)',
      };
    }

    const docRef = adminDb.collection('reconciled_deliveries').doc(reconciliation_id);
    if (target_site_id) {
      try {
        const [wzSnap, sitesSnap] = await Promise.all([
          docRef.get(),
          adminDb.collection('sites').get(),
        ]);
        const wzData = wzSnap.exists ? (wzSnap.data() as ReconciledDelivery) : undefined;
        const rawHint = wzData?.parties?.raw_site_hint;
        if (rawHint) {
          const activeSites: SiteRecord[] = sitesSnap.docs.map(d => ({
            id: d.id,
            ...(d.data() as any),
          }));
          await saveSiteAliasIfSpecific(
            rawHint,
            target_site_id,
            target_site || wzData?.parties?.target_site || '',
            activeSites
          );
        }
      } catch (aliasErr) {
        console.warn('[API /api/biuro/reconciled-deliveries PATCH] Site alias save warning:', aliasErr);
      }
    }

    await docRef.update(updates);

    let reconciledCount = 0;
    if (reconcile_vendor_invoices) {
      try {
        const updatedWz = (await docRef.get()).data() as ReconciledDelivery | undefined;
        const vendorNip = updatedWz?.parties?.vendor?.nip;
        reconciledCount = await reconcilePendingInvoicesForVendor(vendorNip || undefined);
      } catch (recErr) {
        console.warn('[API /api/biuro/reconciled-deliveries PATCH] reconcile warning:', recErr);
      }
    }

    return NextResponse.json({
      success: true,
      reconciledCount,
      message: approve_hitl
        ? `Zatwierdzono dokument WZ (${reconciliation_id}).`
        : `Zaktualizowano przypisanie budowy dla ${reconciliation_id}.`,
    });
  } catch (err: any) {
    console.error('[API /api/biuro/reconciled-deliveries PATCH] Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Wymagany parametr query: id' }, { status: 400 });
    }

    const docRef = adminDb.collection('reconciled_deliveries').doc(id);
    const docSnap = await docRef.get();
    const deletedDelivery = docSnap.exists ? (docSnap.data() as ReconciledDelivery) : undefined;
    const sourceWzId = deletedDelivery?.metadata?.source_wz_id || null;
    const vendorNip = deletedDelivery?.parties?.vendor?.nip || null;
    const linkedInvoiceNos = Array.from(
      new Set([
        ...(deletedDelivery?.financial_summary?.ksef_matched_invoice_nos || []),
        ...(deletedDelivery?.financial_summary?.ksef_matched_invoice_no
          ? [deletedDelivery.financial_summary.ksef_matched_invoice_no]
          : []),
      ].filter(Boolean))
    );

    await docRef.delete();

    // Posprzątaj powiązane meldunki kierowcy (driver_wz_notes), aby usunięta WZ nie wisiała w "Ostatnich meldunkach"
    const matchKeys = Array.from(new Set([id, sourceWzId].filter((v): v is string => Boolean(v))));
    for (const key of matchKeys) {
      try {
        const notesSnap = await adminDb
          .collection('driver_wz_notes')
          .where('matched_document_no', '==', key)
          .get();

        for (const noteDoc of notesSnap.docs) {
          const noteData = noteDoc.data();
          if (noteData?.source === 'DRIVER_APP_PHOTO') {
            await noteDoc.ref.delete();
          } else {
            await noteDoc.ref.update({
              matched_document_no: null,
              matched_document_type: null,
              matched_at: null,
            });
          }
        }
      } catch (cleanupErr) {
        console.warn('[API /api/biuro/reconciled-deliveries DELETE] driver_wz_notes cleanup warning:', cleanupErr);
      }
    }

    // Bug 2 fix: przelicz faktury, które były rozliczone z tą usuniętą WZ (żeby nie wisiały jako FULLY_MATCHED "widmo")
    if (linkedInvoiceNos.length > 0) {
      try {
        for (const invNo of linkedInvoiceNos) {
          const resolvedInv = await resolveInvoiceDocRef(vendorNip || undefined, invNo);
          const invSnap = await resolvedInv.ref.get();
          if (invSnap.exists && invSnap.data()?.overall_status === 'FULLY_MATCHED') {
            await resolvedInv.ref.update({ overall_status: 'PARTIAL_MATCH' });
          }
        }
        await reconcilePendingInvoicesForVendor(vendorNip || undefined);
      } catch (recErr) {
        console.warn('[API /api/biuro/reconciled-deliveries DELETE] invoice re-reconcile warning:', recErr);
      }
    }

    return NextResponse.json({
      success: true,
      message: `Usunięto dokument WZ (${id}) z bazy Firestore.`,
    });
  } catch (err: any) {
    console.error('[API /api/biuro/reconciled-deliveries DELETE] Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
