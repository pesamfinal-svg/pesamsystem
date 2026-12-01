// src/app/api/biuro/reconciled-invoices/route.ts
//
// Endpoint do zatwierdzania faktur bezpośrednich (bez WZ) w kolekcji `reconciled_invoices`

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { BiuroLogger } from '@/lib/biuro/biuro-logger';

export const runtime = 'nodejs';

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { invoice_number, approve_direct_invoice, target_site_id, target_site } = body as {
      invoice_number: string;
      approve_direct_invoice?: boolean;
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

    if (approve_direct_invoice) {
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
      step: 'DIRECT_INVOICE_APPROVED',
      level: 'SUCCESS',
      message: `Zatwierdzono fakturę ${invoice_number} jako zakup bezpośredni (bez WZ) na budowę: ${target_site || 'Nie przypisano'}`,
    });

    return NextResponse.json({
      success: true,
      overall_status: 'DIRECT_INVOICE_APPROVED',
      target_site: updates.target_site,
    });
  } catch (err: any) {
    console.error('[API /api/biuro/reconciled-invoices PATCH] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Błąd zatwierdzania faktury bezpośredniej.' },
      { status: 500 }
    );
  }
}
