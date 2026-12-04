// src/lib/biuro/normalization/reconcile-pending-invoices.ts
//
// Ponowne przeliczanie otwartych/częściowych faktur (`PARTIAL_MATCH`, `MISSING_WZ_ITEMS`)
// oraz odświeżanie przypisań budów na WZ i fakturach po dodaniu nowych budów lub aliasów.

import { adminDb } from '@/lib/firebase/admin';
import { KSeFReconciler, DriverNoteCandidate } from './ksef-reconciler';
import {
  applyInvoiceAllocationsToDeliveries,
  resolveInvoiceSiteForAllocation,
  rollbackInvoiceAllocationsFromDeliveries,
} from './delivery-allocations';
import { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import { BiuroMatchingPolicy, DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import type { VendorCatalogItem } from '@/types/biuro/vendorCatalog.types';
import type { VendorNaturalRule } from '@/types/biuro/vendorRule.types';
import { BiuroLogger } from '@/lib/biuro/biuro-logger';
import { matchSiteFromHint, type SiteRecord } from '@/lib/biuro/site-matcher';
import { loadSiteAliases } from '@/lib/biuro/site-aliases';

export async function reconcilePendingInvoicesForVendor(vendorNip?: string): Promise<number> {
  const sanitizedNip = (vendorNip || '').replace(/\D/g, '');

  // Pobierz świeżą listę aktywnych budów i aliasów przed przeliczaniem
  let activeSites: SiteRecord[] = [];
  try {
    const sitesSnap = await adminDb.collection('sites').get();
    activeSites = sitesSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
  } catch {
    activeSites = [];
  }
  const siteAliases = await loadSiteAliases();

  let updatedCount = 0;

  // ── KROK A: Odświeżenie nieprzypisanych / niejednoznacznych WZ w reconciled_deliveries ──
  try {
    const delRefreshQuery = sanitizedNip
      ? adminDb.collection('reconciled_deliveries').where('parties.vendor.nip', '==', sanitizedNip).limit(300)
      : adminDb.collection('reconciled_deliveries').limit(300);
    const delRefreshSnap = await delRefreshQuery.get();

    for (const delDoc of delRefreshSnap.docs) {
      const d = delDoc.data() as ReconciledDelivery;
      const needsSiteRefresh = !d.parties?.target_site_id || d.parties?.site_match_status !== 'MATCHED';
      if (!needsSiteRefresh) continue;

      const rawHint = (d.parties?.raw_site_hint || (d.parties as any)?.target_site_hint || '').trim();
      if (!rawHint || rawHint.toUpperCase() === 'NIE PRZYPISANO') continue;

      const freshWzSite = matchSiteFromHint(rawHint, activeSites, siteAliases);
      const prevCandIds = (d.parties?.site_candidates || []).map(c => c.id).join(',');
      const nextCandIds = freshWzSite.candidates.map(c => c.id).join(',');
      const changed =
        freshWzSite.status === 'MATCHED' ||
        (freshWzSite.status === 'AMBIGUOUS' && prevCandIds !== nextCandIds);

      if (changed) {
        await delDoc.ref.update({
          'parties.target_site_id': freshWzSite.matchedSiteId,
          'parties.target_site': freshWzSite.matchedSiteName,
          'parties.site_match_status': freshWzSite.status,
          'parties.site_candidates': freshWzSite.candidates,
          'parties.site_resolution_source':
            freshWzSite.status === 'MATCHED'
              ? freshWzSite.matchedByAlias
                ? 'MANUAL'
                : 'DOCUMENT'
              : null,
          'parties.site_match_confidence': freshWzSite.confidence ?? 0,
          'parties.site_match_method': freshWzSite.match_method ?? 'UNMATCHED',
        });
        updatedCount++;
      }
    }
  } catch (err) {
    console.warn('[reconcilePendingInvoicesForVendor] Krok A (odświeżenie WZ) ostrzeżenie:', err);
  }

  // ── KROK B: Rozszerzenie pendingDocs dla faktur w reconciled_invoices ──
  const invQuery = sanitizedNip
    ? adminDb.collection('reconciled_invoices').where('vendor_nip', '==', sanitizedNip).limit(100)
    : adminDb.collection('reconciled_invoices').limit(100);

  const invSnap = await invQuery.get();
  const pendingDocs = invSnap.docs.filter(d => {
    const data = d.data() as KSeFMatchResult;
    const status = data.overall_status;
    const hasUnmatchedItems = (data.item_matches || []).some(
      m => m.status === 'UNMATCHED' || m.status === 'PARTIAL_MATCH' || m.status === 'UNIT_MISMATCH'
    );
    const missingSite = !data.target_site_id || data.site_match_status !== 'MATCHED';
    return (
      missingSite ||
      status === 'PARTIAL_MATCH' ||
      status === 'MISSING_WZ_ITEMS' ||
      data.billing_bucket === 'NEEDS_CLASSIFICATION' ||
      (status === 'PRICE_DISCREPANCY' && (hasUnmatchedItems || !data.target_site)) ||
      (!data.target_site && status === 'FULLY_MATCHED')
    );
  });

  if (pendingDocs.length === 0) return updatedCount;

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

  let vendorRules: VendorNaturalRule[] = [];
  try {
    const vrSnap = await adminDb.collection('biuro_vendor_rules').limit(50).get();
    vendorRules = vrSnap.docs
      .map(d => ({ id: d.id, ...(d.data() as Omit<VendorNaturalRule, 'id'>) }))
      .filter(r => r.is_active !== false);
  } catch {
    vendorRules = [];
  }

  for (const invDoc of pendingDocs) {
    const prev = invDoc.data() as KSeFMatchResult;
    const rawInvHint =
      prev.target_site_hint ||
      (prev.target_site && prev.target_site !== 'Nie przypisano' ? prev.target_site : null);
    const freshSiteMatch = matchSiteFromHint(rawInvHint, activeSites, siteAliases);

    const isSubcontractor =
      prev.invoice_category === 'SUBCONTRACTOR_SERVICE' ||
      prev.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING' ||
      prev.overall_status === 'SUBCONTRACTOR_SERVICE_APPROVED';

    if (isSubcontractor) {
      if (freshSiteMatch.status === 'MATCHED' && !prev.target_site_id) {
        await adminDb.collection('reconciled_invoices').doc(invDoc.id).set(
          {
            site_match_status: freshSiteMatch.status,
            suggested_site_id: freshSiteMatch.matchedSiteId,
            suggested_site_name: freshSiteMatch.matchedSiteName,
            site_candidates: freshSiteMatch.candidates,
            site_match_confidence: freshSiteMatch.confidence ?? 0,
            site_match_method: freshSiteMatch.match_method ?? 'UNMATCHED',
            target_site_id: freshSiteMatch.matchedSiteId,
            target_site: freshSiteMatch.matchedSiteName,
            updated_at: new Date().toISOString(),
          },
          { merge: true }
        );
        updatedCount++;
      }
      continue;
    }

    const nip = (prev.vendor_nip || '').replace(/\D/g, '');
    if (!nip) continue;

    const sellerUpper = (prev.vendor_name || '').toUpperCase();
    const matchedVendorRule = vendorRules.find(r =>
      (r.vendor_nip && r.vendor_nip.replace(/\D/g, '') === nip) ||
      (r.vendor_name_pattern && sellerUpper.includes(r.vendor_name_pattern.toUpperCase()))
    );

    // Cofnij stare alokacje tej faktury z dokumentów WZ przed ponownym przeliczeniem
    const prevDeliveryIds = Array.from(
      new Set(
        (prev.item_matches || [])
          .flatMap(m => (m.matched_deliveries || []).map(d => d.reconciliation_id))
          .filter(Boolean)
      )
    );
    await rollbackInvoiceAllocationsFromDeliveries(prev.invoice_number, prevDeliveryIds);

    const delSnap = await adminDb
      .collection('reconciled_deliveries')
      .where('parties.vendor.nip', '==', nip)
      .limit(300)
      .get();
    const openDeliveries = delSnap.docs.map(d => d.data() as ReconciledDelivery);

    let vendorAliases: VendorCatalogItem[] = [];
    try {
      const aliasSnap = await adminDb.collection(`vendor_catalogs/${nip}/items`).limit(200).get();
      vendorAliases = aliasSnap.docs.map(d => d.data() as VendorCatalogItem);
    } catch {
      vendorAliases = [];
    }

    const newResult = KSeFReconciler.reconcileWithTier2Fallback({
      ksefInvoice: {
        invoice_number: prev.invoice_number,
        invoice_date: prev.invoice_date,
        vendor_nip: nip,
        vendor_name: prev.vendor_name,
        ksef_id: prev.ksef_id || null,
        target_site_hint: rawInvHint,
        site_candidate_ids: freshSiteMatch.candidates.map(c => c.id),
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
      vendorRuleMode: matchedVendorRule?.wz_mode,
      vendorAliases,
      hasVendorWzHistory: openDeliveries.length > 0,
    });

    newResult.invoice_category = prev.invoice_category || 'MATERIAL_PURCHASE';
    newResult.site_match_status = freshSiteMatch.status;
    newResult.suggested_site_id = freshSiteMatch.matchedSiteId;
    newResult.suggested_site_name = freshSiteMatch.matchedSiteId ? freshSiteMatch.matchedSiteName : null;
    newResult.site_candidates = freshSiteMatch.candidates;
    newResult.site_match_confidence = freshSiteMatch.confidence ?? 0;
    newResult.site_match_method = freshSiteMatch.match_method ?? 'UNMATCHED';
    newResult.manager_signature = prev.manager_signature ?? { is_signed: false };
    if (prev.source_file) {
      newResult.source_file = prev.source_file;
    }
    if (prev.target_site_id && prev.target_site) {
      newResult.target_site_id = prev.target_site_id;
      newResult.target_site = prev.target_site;
      newResult.site_match_status = 'MATCHED';
      newResult.site_match_confidence = prev.site_match_confidence ?? 100;
      newResult.site_match_method = prev.site_match_method ?? 'MANUAL';
    } else if (
      !newResult.target_site_id &&
      freshSiteMatch.status === 'MATCHED' &&
      freshSiteMatch.matchedSiteId &&
      freshSiteMatch.matchedSiteName
    ) {
      newResult.target_site_id = freshSiteMatch.matchedSiteId;
      newResult.target_site = freshSiteMatch.matchedSiteName;
    }

    await adminDb.collection('reconciled_invoices').doc(invDoc.id).set({
      ...newResult,
      updated_at: new Date().toISOString(),
    });
    updatedCount++;

    const resolvedInvoiceSite = resolveInvoiceSiteForAllocation(newResult);
    await applyInvoiceAllocationsToDeliveries(
      prev.invoice_number,
      newResult.item_matches,
      resolvedInvoiceSite
    );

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
