// src/app/api/biuro/reconciled-invoices/route.ts
//
// Endpoint do odczytu, zatwierdzania (bez WZ / podwykonawcy) i usuwania faktur z `reconciled_invoices`

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { BiuroLogger } from '@/lib/biuro/biuro-logger';
import { reconcilePendingInvoicesForVendor } from '@/lib/biuro/normalization/reconcile-pending-invoices';
import { rollbackInvoiceAllocationsFromDeliveries } from '@/lib/biuro/normalization/delivery-allocations';
import { VendorMemoryAgent } from '@/lib/biuro/normalization/vendor-memory.agent';
import type { KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';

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
      link_alias,
      target_site_id,
      target_site,
    } = body as {
      invoice_number: string;
      approve_direct_invoice?: boolean;
      approve_subcontractor_invoice?: boolean;
      link_alias?: {
        vendor_nip: string;
        vendor_name?: string;
        wz_item_name: string;
        invoice_item_name: string;
        unit?: string;
      };
      target_site_id?: string | null;
      target_site?: string | null;
    };

    if (!invoice_number) {
      return NextResponse.json({ error: 'Wymagane pole: invoice_number' }, { status: 400 });
    }

    if (link_alias) {
      const nip = (link_alias.vendor_nip || '').replace(/\D/g, '');
      if (!nip || !link_alias.wz_item_name || !link_alias.invoice_item_name) {
        return NextResponse.json(
          { error: 'Wymagane pola dla link_alias: vendor_nip, wz_item_name, invoice_item_name' },
          { status: 400 }
        );
      }

      const wzKey = VendorMemoryAgent.cleanKey(link_alias.wz_item_name);
      const invKey = VendorMemoryAgent.cleanKey(link_alias.invoice_item_name);
      const itemRef = adminDb.doc(`vendor_catalogs/${nip}/items/${wzKey}`);
      const existingSnap = await itemRef.get();
      const existingData = existingSnap.exists ? (existingSnap.data() as any) : null;

      const aliases = Array.from(
        new Set([...(existingData?.aliases || []), link_alias.invoice_item_name.trim()])
      );
      const aliasKeys = Array.from(new Set([...(existingData?.alias_keys || []), invKey]));

      await VendorMemoryAgent.saveLearnedRule(
        {
          vendor_nip: nip,
          vendor_raw_name: existingData?.vendor_raw_name || link_alias.wz_item_name.trim(),
          clean_lookup_key: wzKey,
          aliases,
          alias_keys: aliasKeys,
          vendor_invoiced_unit: existingData?.vendor_invoiced_unit || link_alias.unit || 'szt',
          canonical_product_id: existingData?.canonical_product_id || `MAT-ALIAS-${wzKey.slice(0, 20)}`,
          canonical_name: existingData?.canonical_name || link_alias.wz_item_name.trim(),
          pesam_accounting_unit: existingData?.pesam_accounting_unit || (link_alias.unit as any) || 'szt',
          conversion_rule: existingData?.conversion_rule || {
            multiplier: 1,
            formula: '1:1 (Alias zatwierdzony przez Biuro)',
            operation: 'STATIC',
          },
          confidence_score: 1.0,
          learned_source: 'HUMAN_VERIFIED',
          usage_count: (existingData?.usage_count || 0) + 1,
          last_used_at: new Date().toISOString(),
        },
        link_alias.vendor_name
      );

      await reconcilePendingInvoicesForVendor(nip);

      const cleanInvId = invoice_number.replace(/[^A-Za-z0-9]/g, '_');
      const updatedSnap = await adminDb.collection('reconciled_invoices').doc(cleanInvId).get();

      await BiuroLogger.log({
        run_id: `ALIAS-${cleanInvId}`,
        file_name: invoice_number,
        step: 'VENDOR_ALIAS_LEARNED',
        level: 'SUCCESS',
        message: `Powiązano alias towaru dla NIP ${nip}: "${link_alias.wz_item_name}" ↔ "${link_alias.invoice_item_name}" i przeliczono faktury.`,
      });

      return NextResponse.json({
        success: true,
        updated_invoice: updatedSnap.exists ? { id: updatedSnap.id, ...updatedSnap.data() } : null,
      });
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

    const invRef = adminDb.collection('reconciled_invoices').doc(id);
    const invSnap = await invRef.get();
    if (invSnap.exists) {
      const invData = invSnap.data() as KSeFMatchResult;
      const deliveryIds = Array.from(
        new Set(
          (invData.item_matches || [])
            .flatMap(m => (m.matched_deliveries || []).map(d => d.reconciliation_id))
            .filter(Boolean)
        )
      );
      if (invData.invoice_number) {
        await rollbackInvoiceAllocationsFromDeliveries(invData.invoice_number, deliveryIds);
      }
    }

    await invRef.delete();
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Błąd usuwania faktury.' }, { status: 500 });
  }
}
