// src/app/api/biuro/reconciled-invoices/route.ts
//
// Endpoint do odczytu, zatwierdzania (bez WZ / podwykonawcy) i usuwania faktur z `reconciled_invoices`

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { BiuroLogger } from '@/lib/biuro/biuro-logger';
import { reconcilePendingInvoicesForVendor } from '@/lib/biuro/normalization/reconcile-pending-invoices';
import { cleanupExpiredBiuroOriginals } from '@/lib/biuro/storage-cleanup';
import {
  applyInvoiceAllocationsToDeliveries,
  resolveInvoiceSiteForAllocation,
  rollbackInvoiceAllocationsFromDeliveries,
} from '@/lib/biuro/normalization/delivery-allocations';
import { enrichAndComputeSiteAllocations } from '@/lib/biuro/normalization/site-allocation-calculator';
import { simulateGlobalPairingSeriesDeterministic } from '@/lib/biuro/normalization/reconciliation-tools';
import { DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import type { ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import { KSeFReconciler, type DriverNoteCandidate } from '@/lib/biuro/normalization/ksef-reconciler';
import { resolveInvoiceDocRef } from '@/lib/biuro/normalization/invoice-id';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { syncLinkedSiteExpensesAmount } from '@/lib/biuro/site-expense-sync';
import { VendorMemoryAgent } from '@/lib/biuro/normalization/vendor-memory.agent';
import { saveSiteAliasIfSpecific } from '@/lib/biuro/site-aliases';
import type { SiteRecord } from '@/lib/biuro/site-matcher';
import type { KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import type { VendorNaturalRule } from '@/types/biuro/vendorRule.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;
  try {
    void cleanupExpiredBiuroOriginals().catch(() => {});
    let vendorNip: string | undefined;
    try {
      const text = await req.text();
      if (text) {
        const parsed = JSON.parse(text);
        if (parsed?.vendor_nip) vendorNip = String(parsed.vendor_nip);
      }
    } catch {
      // empty body -> recalculate all pending invoices
    }
    const updated = await reconcilePendingInvoicesForVendor(vendorNip);
    return NextResponse.json({ success: true, updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd przeliczania faktur.' },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const snap = await adminDb
      .collection('reconciled_invoices')
      .orderBy('updated_at', 'desc')
      .limit(300)
      .get();

    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return NextResponse.json(
      { success: true, count: data.length, data },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    console.error('[API /api/biuro/reconciled-invoices GET] Error:', err);
    return NextResponse.json(
      { success: false, count: 0, data: [], error: err?.message || 'Błąd odczytu faktur.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;
  try {
    const body = await req.json();
    const {
      invoice_number,
      approve_direct_invoice,
      mark_as_direct_exception,
      remember_vendor_as_direct,
      approve_subcontractor_invoice,
      approve_manager_invoice,
      signed_by,
      vendor_nip,
      vendor_name,
      link_alias,
      target_site_id,
      target_site,
      approve_pairing_series,
    } = body as {
      invoice_number: string;
      approve_direct_invoice?: boolean;
      mark_as_direct_exception?: boolean;
      remember_vendor_as_direct?: boolean;
      approve_subcontractor_invoice?: boolean;
      approve_manager_invoice?: boolean;
      signed_by?: string;
      vendor_nip?: string;
      vendor_name?: string;
      link_alias?: {
        vendor_nip: string;
        vendor_name?: string;
        wz_item_name: string;
        invoice_item_name: string;
        unit?: string;
      };
      target_site_id?: string | null;
      target_site?: string | null;
      approve_pairing_series?: {
        proposal_id?: string | null;
        selected_delivery_ids?: string[];
        confirm_direct_magazyn?: boolean;
        allow_partial_close_to_magazyn?: boolean;
        transport_mode?: 'PROPORTIONAL_SPLIT' | 'ASSIGNED_TO_SITE';
        transport_site_id?: string | null;
        transport_site_name?: string | null;
        approved_by_name?: string | null;
        approved_by_uid?: string | null;
      };
    };

    if (!invoice_number) {
      return NextResponse.json({ error: 'Wymagane pole: invoice_number' }, { status: 400 });
    }

    if (approve_pairing_series) {
      const resolvedInv = await resolveInvoiceDocRef(vendor_nip, invoice_number);
      if (!resolvedInv.snap.exists) {
        return NextResponse.json({ error: 'Nie znaleziono faktury do zatwierdzenia parowania.' }, { status: 404 });
      }
      const existingInv = resolvedInv.snap.data() as KSeFMatchResult;
      const nip = (existingInv.vendor_nip || vendor_nip || '').replace(/\D/g, '');
      const nowIso = new Date().toISOString();

      let vendorDeliveries: ReconciledDelivery[] = [];
      if (nip) {
        const delSnap = await adminDb
          .collection('reconciled_deliveries')
          .where('parties.vendor.nip', '==', nip)
          .limit(300)
          .get();
        vendorDeliveries = delSnap.docs.map(d => d.data() as ReconciledDelivery);
      }

      let nextResult: KSeFMatchResult = existingInv;

      // Jeśli wybrano konkretny wariant Serii Dopasowań (np. Wariant B), zastosuj jego kroki deterministycznie
      const chosenProposal = approve_pairing_series.proposal_id
        ? (existingInv.pairing_proposals || []).find(p => p.id === approve_pairing_series.proposal_id)
        : (existingInv.pairing_proposals || [])[0];

      const hasExistingMatches = (existingInv.item_matches || []).some(
        m => (m.matched_deliveries || []).length > 0
      );
      const hasManualDeliveries =
        Array.isArray(approve_pairing_series.selected_delivery_ids) &&
        approve_pairing_series.selected_delivery_ids.length > 0;

      if (
        (!chosenProposal || chosenProposal.steps.length === 0) &&
        !hasManualDeliveries &&
        !hasExistingMatches &&
        !approve_pairing_series.confirm_direct_magazyn
      ) {
        return NextResponse.json(
          {
            error:
              'Brak wybranych ani dopasowanych dokumentów WZ. Zaznacz WZ z listy po prawej stronie (lub przełącz zakładkę na „Metadane & Nici V2”), albo zaznacz wyraźne potwierdzenie księgowania bez WZ.',
          },
          { status: 400 }
        );
      }

      if (chosenProposal && chosenProposal.steps.length > 0) {
        const sim = simulateGlobalPairingSeriesDeterministic(
          {
            invoiceResult: existingInv,
            deliveries: vendorDeliveries,
            driverNotes: [],
            vendorAliases: [],
            policy: DEFAULT_BIURO_MATCHING_POLICY,
            usedWebSearch: false,
            usedPythonSandbox: false,
            lastPythonStdout: null,
            webSearchNotes: new Map(),
            validatedProposals: [],
          },
          {
            label: chosenProposal.label,
            rationale_pl: chosenProposal.rationale_pl,
            assignments: chosenProposal.steps.map(s => ({
              invoice_item_index: s.invoice_item_index,
              semantic_explanation_pl: s.semantic_explanation_pl,
              web_search_proof: s.web_search_proof,
              allocations: s.matched_deliveries.map(md => ({
                reconciliation_id: md.reconciliation_id,
                lp: md.lp,
                quantity: md.quantity,
                match_track: md.match_track,
              })),
            })),
            transport_mode: approve_pairing_series.transport_mode,
            transport_site_id: approve_pairing_series.transport_site_id || null,
            save_as_proposal: false,
          }
        );
        if (sim.ok && sim.simulatedResult) {
          nextResult = sim.simulatedResult;
        }
      } else if (hasManualDeliveries) {
        // Monika ręcznie zaznaczyła konkretne WZ/rezerwacje w modalu -> przelicz istniejącym KSeFReconciler na tej puli
        const recalculated = KSeFReconciler.reconcileWithTier2Fallback({
          ksefInvoice: {
            invoice_number: existingInv.invoice_number,
            invoice_date: existingInv.invoice_date,
            delivery_date: existingInv.delivery_date || null,
            vendor_nip: nip,
            vendor_name: existingInv.vendor_name,
            buyer_nip: existingInv.buyer_nip || null,
            target_site_hint: existingInv.target_site_hint || null,
            items: (existingInv.item_matches || []).map(m => ({
              name: m.ksef_item_name,
              quantity: m.ksef_quantity,
              unit: m.ksef_unit,
              unit_price_net: m.ksef_price_net,
              total_net: m.ksef_total_net,
            })),
            total_net: existingInv.total_net_ksef,
          },
          deliveries: vendorDeliveries,
          hasVendorWzHistory: true,
          reconcileOptions: {
            candidateDeliveryIdsOverride: approve_pairing_series.selected_delivery_ids,
          },
        });
        nextResult = {
          ...existingInv,
          ...recalculated,
        };
      }

      const canCloseAsFullyMatched =
        nextResult.overall_status === 'FULLY_MATCHED' ||
        nextResult.overall_status === 'PRICE_DISCREPANCY' ||
        Boolean(approve_pairing_series.confirm_direct_magazyn) ||
        Boolean(approve_pairing_series.allow_partial_close_to_magazyn);

      const finalOverallStatus = canCloseAsFullyMatched ? 'FULLY_MATCHED' : nextResult.overall_status;

      const verifiedResult = enrichAndComputeSiteAllocations({
        result: {
          ...nextResult,
          biuro_verified: {
            is_verified: canCloseAsFullyMatched,
            verified_at: nowIso,
            verified_by: approve_pairing_series.approved_by_name || 'Biuro',
            verified_by_uid: approve_pairing_series.approved_by_uid || null,
          },
          overall_status: finalOverallStatus,
          requires_hitl_review: !canCloseAsFullyMatched,
          pending_monika_alert: !canCloseAsFullyMatched,
          monika_alert_reasons: canCloseAsFullyMatched ? [] : nextResult.monika_alert_reasons || ['PARTIAL_OR_AMBIGUOUS'],
        },
        deliveries: vendorDeliveries,
        policy: DEFAULT_BIURO_MATCHING_POLICY,
        transportOverrideMode: approve_pairing_series.transport_mode,
        transportOverrideSiteId: approve_pairing_series.transport_site_id || null,
        transportOverrideSiteName: approve_pairing_series.transport_site_name || null,
      });

      if (canCloseAsFullyMatched) {
        verifiedResult.pending_monika_alert = false;
        verifiedResult.monika_alert_reasons = [];
      }

      await rollbackInvoiceAllocationsFromDeliveries(existingInv.invoice_number);
      const allocSite = resolveInvoiceSiteForAllocation(verifiedResult);
      await applyInvoiceAllocationsToDeliveries(
        verifiedResult.invoice_number,
        verifiedResult.item_matches,
        allocSite
      );

      // Zapisz wyuczone aliasy z zatwierdzonej serii do VendorMemoryAgent
      if (nip && chosenProposal?.learned_aliases?.length) {
        for (const pair of chosenProposal.learned_aliases) {
          const wzKey = VendorMemoryAgent.cleanKey(pair.wz_name);
          const invKey = VendorMemoryAgent.cleanKey(pair.invoice_name);
          if (!wzKey || !invKey || wzKey === invKey) continue;
          await VendorMemoryAgent.saveLearnedRule(
            {
              vendor_nip: nip,
              vendor_raw_name: pair.wz_name,
              clean_lookup_key: wzKey,
              aliases: [pair.invoice_name],
              alias_keys: [invKey],
              vendor_invoiced_unit: 'szt',
              canonical_product_id: `MAT-HITL-${wzKey.slice(0, 20)}`,
              canonical_name: pair.wz_name,
              pesam_accounting_unit: 'szt',
              conversion_rule: {
                multiplier: 1,
                formula: '1:1 (Alias zatwierdzony przez Monikę w Serii Dopasowań)',
                operation: 'STATIC',
              },
              confidence_score: 1.0,
              learned_source: 'HUMAN_VERIFIED',
              usage_count: 1,
              last_used_at: nowIso,
            },
            verifiedResult.vendor_name
          ).catch(() => {});
        }
      }

      await resolvedInv.ref.set({ ...verifiedResult, updated_at: nowIso }, { merge: true });

      await BiuroLogger.log({
        run_id: `PAIRING-OK-${resolvedInv.docId}`,
        file_name: invoice_number,
        step: 'PAIRING_SERIES_APPROVED',
        level: 'SUCCESS',
        message: `Zatwierdzono serię dopasowań dla ${invoice_number}${
          verifiedResult.is_multi_site
            ? ` (podział na ${verifiedResult.allocated_site_ids?.length || 0} budowy)`
            : ''
        }.`,
      });

      return NextResponse.json({
        success: true,
        updated_invoice: { id: resolvedInv.docId, ...verifiedResult },
      });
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

      const resolved = await resolveInvoiceDocRef(nip, invoice_number);
      const updatedSnap = await resolved.ref.get();

      await BiuroLogger.log({
        run_id: `ALIAS-${resolved.docId}`,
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

    const resolvedInv = await resolveInvoiceDocRef(vendor_nip, invoice_number);
    const cleanInvId = resolvedInv.docId;
    const invRef = resolvedInv.ref;
    const existingSnap = resolvedInv.snap;
    const existingData = existingSnap.exists ? (existingSnap.data() as KSeFMatchResult) : undefined;
    const nowIso = new Date().toISOString();

    const updates: Record<string, any> = {
      updated_at: nowIso,
    };

    // Bug 5 fix: przy zmianie faktury na bezpośrednią (bez WZ) lub usługową podwykonawcy
    // zawsze cofnij ewentualne wcześniejsze alokacje na otwartych dokumentach WZ.
    if (approve_subcontractor_invoice || approve_direct_invoice || mark_as_direct_exception) {
      const prevDeliveryIds = Array.from(
        new Set(
          (existingData?.item_matches || [])
            .flatMap(m => (m.matched_deliveries || []).map(d => d.reconciliation_id))
            .filter(Boolean)
        )
      );
      if (prevDeliveryIds.length > 0 || (existingData?.found_wz_numbers?.length || 0) > 0) {
        await rollbackInvoiceAllocationsFromDeliveries(invoice_number, prevDeliveryIds);
        updates.total_net_wz_matched = 0;
        updates.found_wz_numbers = [];
      }
    }

    if (approve_subcontractor_invoice) {
      updates.overall_status = 'SUBCONTRACTOR_SERVICE_APPROVED';
      updates.invoice_category = 'SUBCONTRACTOR_SERVICE';
      updates.billing_bucket = 'SUBCONTRACTOR';
      updates.target_site_id = target_site_id !== undefined ? (target_site_id ?? null) : (existingData?.target_site_id ?? null);
      updates.target_site = target_site !== undefined ? (target_site ?? 'Nie przypisano') : (existingData?.target_site ?? 'Nie przypisano');
      updates.approved_at = nowIso;
    } else if (approve_direct_invoice || mark_as_direct_exception) {
      updates.overall_status = 'DIRECT_INVOICE_APPROVED';
      updates.billing_bucket = 'DIRECT_NO_WZ';
      updates.approved_as_direct_invoice = true;
      if (mark_as_direct_exception) {
        updates.direct_exception = true;
      }
      if (target_site_id !== undefined) {
        updates.target_site_id = target_site_id ?? null;
      } else if (approve_direct_invoice && existingData?.target_site_id === undefined) {
        updates.target_site_id = null;
      }
      if (target_site !== undefined) {
        updates.target_site = target_site ?? 'Nie przypisano';
      } else if (approve_direct_invoice && !existingData?.target_site) {
        updates.target_site = 'Nie przypisano';
      }
      updates.approved_at = nowIso;

      // Jeśli przy ręcznym zatwierdzeniu jako faktura bezpośrednia w bazie czeka niepowiązany meldunek DIRECT_KSEF, podepnij go automatycznie
      if (existingData && !existingData.matched_driver_note?.note_id) {
        try {
          const notesSnap = await adminDb.collection('driver_wz_notes').limit(200).get();
          const candidateNotes: DriverNoteCandidate[] = notesSnap.docs.map(d => ({
            id: d.id,
            ...(d.data() as Omit<DriverNoteCandidate, 'id'>),
          }));
          const effectiveSiteId =
            (target_site_id !== undefined ? target_site_id : existingData.target_site_id) || null;
          const noteDiag = KSeFReconciler.findMatchingDriverNoteDetailed(
            {
              invoice_number: existingData.invoice_number,
              invoice_date: existingData.invoice_date,
              delivery_date: existingData.delivery_date || null,
              vendor_nip: existingData.vendor_nip,
              vendor_name: existingData.vendor_name,
              target_site_hint:
                (target_site !== undefined ? target_site : existingData.target_site) ||
                existingData.target_site_hint ||
                null,
              site_candidate_ids: effectiveSiteId ? [effectiveSiteId] : [],
              items: (existingData.item_matches || []).map(m => ({
                name: m.ksef_item_name,
                quantity: m.ksef_quantity,
                unit: m.ksef_unit,
                unit_price_net: m.ksef_price_net,
                total_net: m.ksef_total_net,
              })),
              total_net: existingData.total_net_ksef || 0,
            },
            candidateNotes,
            2
          );
          if (noteDiag.note) {
            updates.overall_status = 'DIRECT_INVOICE_VOICE_CONFIRMED';
            updates.matched_driver_note = {
              note_id: noteDiag.note.id,
              driver_name: noteDiag.note.driver_name || 'Kierowca',
              raw_text: noteDiag.note.raw_text,
              site_hint: noteDiag.note.site_hint || null,
              vendor_hint: noteDiag.note.vendor_hint || null,
            };
            if (!updates.target_site_id && noteDiag.note.site_id) {
              updates.target_site_id = noteDiag.note.site_id;
              updates.target_site = noteDiag.note.site_hint || updates.target_site;
            }
            await adminDb
              .collection('driver_wz_notes')
              .doc(noteDiag.note.id)
              .set(
                {
                  matched_document_no: existingData.invoice_number,
                  matched_document_type: 'FAKTURA',
                  matched_at: nowIso,
                },
                { merge: true }
              )
              .catch(() => {});
            if ((existingData.total_net_ksef || 0) > 0) {
              void syncLinkedSiteExpensesAmount({
                linkedNoteIds: [noteDiag.note.id],
                amount: existingData.total_net_ksef,
                invoiceNo: existingData.invoice_number,
                invoiceItems: (existingData.item_matches || []).map(m => ({
                  ksef_item_name: m.ksef_item_name,
                  ksef_total_net: m.ksef_total_net,
                  ksef_quantity: m.ksef_quantity,
                  ksef_unit: m.ksef_unit,
                })),
              }).catch(() => {});
            }
          }
        } catch {
          // ignore auto-note lookup failure
        }
      }
    }

    if (approve_manager_invoice) {
      updates.manager_signature = {
        is_signed: true,
        signed_at: nowIso,
        signed_by: (signed_by && signed_by.trim()) || 'Kierownik Budowy',
      };
      if (target_site_id !== undefined) {
        updates.target_site_id = target_site_id ?? null;
      }
      if (target_site !== undefined && target_site !== null) {
        updates.target_site = target_site;
      }
    } else if (
      !approve_subcontractor_invoice &&
      !approve_direct_invoice &&
      !mark_as_direct_exception &&
      (target_site_id !== undefined || target_site !== undefined)
    ) {
      if (target_site_id !== undefined) updates.target_site_id = target_site_id ?? null;
      if (target_site !== undefined) updates.target_site = target_site ?? 'Nie przypisano';
    }

    const isPureSiteAssignment =
      !approve_subcontractor_invoice &&
      !approve_direct_invoice &&
      !mark_as_direct_exception &&
      (target_site_id !== undefined || target_site !== undefined);

    if (updates.target_site_id) {
      updates.site_match_status = 'MATCHED';
      updates.site_match_confidence = 100;
      updates.site_match_method = 'MANUAL';
      updates.site_assignment_origin = 'MONIKA_MANUAL';
    }

    await invRef.set(updates, { merge: true });

    // KRYTYCZNY FIX: gdy Monika przypisze budowę do faktury końcowej, natychmiast uruchom parowanie z WZ tej budowy!
    let reconciledAfterSiteAssign = 0;
    let refreshedInvoiceAfterAssign: KSeFMatchResult | null = null;
    if (isPureSiteAssignment && updates.target_site_id) {
      const targetNip = (vendor_nip || existingData?.vendor_nip || '').replace(/\D/g, '');
      if (targetNip) {
        try {
          reconciledAfterSiteAssign = await reconcilePendingInvoicesForVendor(targetNip);
          const freshSnap = await invRef.get();
          if (freshSnap.exists) {
            refreshedInvoiceAfterAssign = freshSnap.data() as KSeFMatchResult;
          }
        } catch (recErr) {
          console.warn('[API /api/biuro/reconciled-invoices PATCH] Auto-reconcile after site assign warning:', recErr);
        }
      }
    }

    if (updates.target_site_id && existingData?.target_site_hint) {
      try {
        const sitesSnap = await adminDb.collection('sites').get();
        const activeSites: SiteRecord[] = sitesSnap.docs.map(d => ({
          id: d.id,
          ...(d.data() as any),
        }));
        await saveSiteAliasIfSpecific(
          existingData.target_site_hint,
          updates.target_site_id,
          updates.target_site || existingData.target_site || '',
          activeSites
        );
      } catch (aliasErr) {
        console.warn('[API /api/biuro/reconciled-invoices PATCH] Site alias save warning:', aliasErr);
      }
    }

    let savedDirectVendorRule = false;
    if (remember_vendor_as_direct && (approve_direct_invoice || mark_as_direct_exception)) {
      const ruleNip = (vendor_nip || existingData?.vendor_nip || '').replace(/\D/g, '') || null;
      const ruleVendorName = (vendor_name || existingData?.vendor_name || '').trim();
      const pattern = (ruleVendorName || ruleNip || 'DOSTAWCA').toUpperCase();

      if (ruleNip || ruleVendorName) {
        try {
          const existingRulesSnap = await adminDb.collection('biuro_vendor_rules').limit(50).get();
          const matchingRuleDoc = existingRulesSnap.docs.find(d => {
            const r = d.data() as VendorNaturalRule;
            const rNip = (r.vendor_nip || '').replace(/\D/g, '');
            if (ruleNip && rNip && rNip === ruleNip) return true;
            return Boolean(
              !ruleNip &&
                r.vendor_name_pattern &&
                pattern.includes(r.vendor_name_pattern.toUpperCase())
            );
          });

          if (matchingRuleDoc) {
            await matchingRuleDoc.ref.update({
              wz_mode: 'DIRECT_NO_WZ',
              is_active: true,
              split_by_site: false,
              rule_text_pl: `Zakup bezpośredni bez WZ (zapamiętano z faktury ${invoice_number})`,
              updated_at: nowIso,
            });
          } else {
            const newRule: VendorNaturalRule = {
              vendor_name_pattern: pattern,
              vendor_nip: ruleNip,
              rule_text_pl: `Zakup bezpośredni bez WZ (zapamiętano z faktury ${invoice_number})`,
              wz_mode: 'DIRECT_NO_WZ',
              split_by_site: false,
              is_active: true,
              created_at: nowIso,
              updated_at: nowIso,
            };
            await adminDb.collection('biuro_vendor_rules').add(newRule);
          }
          savedDirectVendorRule = true;
        } catch (ruleErr) {
          console.warn('[API /api/biuro/reconciled-invoices PATCH] Vendor rule save warning:', ruleErr);
        }
      }
    }

    const finalSiteLabel = updates.target_site ?? existingData?.target_site ?? 'Nie przypisano';

    if (approve_manager_invoice) {
      await BiuroLogger.log({
        run_id: `MGR-${cleanInvId}`,
        file_name: invoice_number,
        step: 'MANAGER_INVOICE_SIGNED',
        level: 'SUCCESS',
        message: `Kierownik budowy (${updates.manager_signature.signed_by}) potwierdził fakturę ${invoice_number} na budowę: ${finalSiteLabel}`,
      });
    }

    if (approve_subcontractor_invoice || approve_direct_invoice || mark_as_direct_exception) {
      await BiuroLogger.log({
        run_id: `INV-${cleanInvId}`,
        file_name: invoice_number,
        step: approve_subcontractor_invoice
          ? 'SUBCONTRACTOR_APPROVED'
          : mark_as_direct_exception
          ? 'DIRECT_INVOICE_EXCEPTION'
          : 'DIRECT_INVOICE_APPROVED',
        level: 'SUCCESS',
        message: approve_subcontractor_invoice
          ? `Zatwierdzono fakturę usługową podwykonawcy ${invoice_number} na budowę: ${finalSiteLabel}`
          : mark_as_direct_exception
          ? `Oznaczono fakturę ${invoice_number} jako wyjątek bez WZ na budowę: ${finalSiteLabel}${savedDirectVendorRule ? ' (zapamiętano dostawcę jako bez WZ)' : ''}`
          : `Zatwierdzono fakturę ${invoice_number} jako zakup bezpośredni (bez WZ) na budowę: ${finalSiteLabel}${savedDirectVendorRule ? ' (zapamiętano dostawcę jako bez WZ)' : ''}`,
      });
    }

    return NextResponse.json({
      success: true,
      overall_status: refreshedInvoiceAfterAssign?.overall_status ?? updates.overall_status ?? existingData?.overall_status,
      billing_bucket: refreshedInvoiceAfterAssign?.billing_bucket ?? updates.billing_bucket ?? existingData?.billing_bucket,
      target_site: refreshedInvoiceAfterAssign?.target_site ?? updates.target_site ?? existingData?.target_site,
      manager_signature: updates.manager_signature ?? existingData?.manager_signature,
      saved_direct_vendor_rule: savedDirectVendorRule,
      reconciled_count: reconciledAfterSiteAssign,
      updated_invoice: refreshedInvoiceAfterAssign ? { id: invRef.id, ...refreshedInvoiceAfterAssign } : undefined,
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

      // Bug 3 fix: zwolnij powiązane meldunki kierowcy w `driver_wz_notes`, żeby nie wisiały przypięte do usuniętej faktury
      try {
        const noteIdsToRelease = new Set<string>();
        if (invData.matched_driver_note?.note_id) {
          noteIdsToRelease.add(invData.matched_driver_note.note_id);
        }
        const matchKeys = Array.from(new Set([invData.invoice_number, id].filter(Boolean)));
        for (const key of matchKeys) {
          const notesSnap = await adminDb
            .collection('driver_wz_notes')
            .where('matched_document_no', '==', key)
            .get();
          for (const nd of notesSnap.docs) noteIdsToRelease.add(nd.id);
        }
        await Promise.all(
          Array.from(noteIdsToRelease).map(noteId =>
            adminDb
              .collection('driver_wz_notes')
              .doc(noteId)
              .set(
                {
                  matched_document_no: null,
                  matched_document_type: null,
                  matched_at: null,
                },
                { merge: true }
              )
              .catch(() => {})
          )
        );
      } catch (noteErr) {
        console.warn('[API /api/biuro/reconciled-invoices DELETE] driver_wz_notes release warning:', noteErr);
      }
    }

    await invRef.delete();
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Błąd usuwania faktury.' }, { status: 500 });
  }
}
