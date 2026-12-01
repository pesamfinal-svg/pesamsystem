// src/app/api/biuro/reconciled-invoices/route.ts
//
// Endpoint do odczytu, zatwierdzania (bez WZ / podwykonawcy) i usuwania faktur z `reconciled_invoices`

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { BiuroLogger } from '@/lib/biuro/biuro-logger';
import { reconcilePendingInvoicesForVendor } from '@/lib/biuro/normalization/reconcile-pending-invoices';

export const runtime = 'nodejs';

export async function POST() {
  try {
    const updated = await reconcilePendingInvoicesForVendor();
    return NextResponse.json({ success: true, updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd przeliczania faktur.' },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const snap = await adminDb
      .collection('reconciled_invoices')
      .orderBy('updated_at', 'desc')
      .limit(100)
      .get();

    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ success: true, count: data.length, data });
  } catch (err: any) {
    console.error('[API /api/biuro/reconciled-invoices GET] Error:', err);
    return NextResponse.json(
      { success: false, count: 0, data: [], error: err?.message || 'Błąd odczytu faktur.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const {
      invoice_number,
      approve_direct_invoice,
      approve_subcontractor_invoice,
      target_site_id,
      target_site,
    } = body as {
      invoice_number: string;
      approve_direct_invoice?: boolean;
      approve_subcontractor_invoice?: boolean;
      target_site_id?: string | null;
      target_site?: string | null;
    };

    if (!invoice_number) {
      return NextResponse.json({ error: 'Wymagane pole: invoice_number' }, { status: 400 });
    }

    const cleanInvId = invoice_number.replace(/[^A-Za-z0-9]/g, '_');
    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (approve_subcontractor_invoice) {
      updates.overall_status = 'SUBCONTRACTOR_SERVICE_APPROVED';
      updates.invoice_category = 'SUBCONTRACTOR_SERVICE';
      updates.target_site_id = target_site_id ?? null;
      updates.target_site = target_site ?? 'Nie przypisano';
      updates.approved_at = new Date().toISOString();
    } else if (approve_direct_invoice) {
      updates.overall_status = 'DIRECT_INVOICE_APPROVED';
      updates.approved_as_direct_invoice = true;
      updates.target_site_id = target_site_id ?? null;
      updates.target_site = target_site ?? 'Nie przypisano';
      updates.approved_at = new Date().toISOString();
    }

    await adminDb.collection('reconciled_invoices').doc(cleanInvId).set(updates, { merge: true });

    await BiuroLogger.log({
      run_id: `INV-${cleanInvId}`,
      file_name: invoice_number,
      step: approve_subcontractor_invoice ? 'SUBCONTRACTOR_APPROVED' : 'DIRECT_INVOICE_APPROVED',
      level: 'SUCCESS',
      message: approve_subcontractor_invoice
        ? `Zatwierdzono fakturę usługową podwykonawcy ${invoice_number} na budowę: ${target_site || 'Nie przypisano'}`
        : `Zatwierdzono fakturę ${invoice_number} jako zakup bezpośredni (bez WZ) na budowę: ${target_site || 'Nie przypisano'}`,
    });

    return NextResponse.json({
      success: true,
      overall_status: updates.overall_status,
      target_site: updates.target_site,
    });
  } catch (err: any) {
    console.error('[API /api/biuro/reconciled-invoices PATCH] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Błąd zatwierdzania faktury.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Wymagany parametr: id' }, { status: 400 });
    }
    await adminDb.collection('reconciled_invoices').doc(id).delete();
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Błąd usuwania faktury.' }, { status: 500 });
  }
}
