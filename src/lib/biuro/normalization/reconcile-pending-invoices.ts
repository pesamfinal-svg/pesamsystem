// src/lib/biuro/normalization/reconcile-pending-invoices.ts
//
// Ponowne przeliczanie otwartych/częściowych faktur (`PARTIAL_MATCH`, `MISSING_WZ_ITEMS`)
// oraz odświeżanie przypisań budów na WZ i fakturach po dodaniu nowych budów lub aliasów.

import { adminDb } from '@/lib/firebase/admin';
import { KSeFReconciler, DriverNoteCandidate } from './ksef-reconciler';
import { runAutonomousReconciliationOrchestrator } from './reconciliation-orchestrator.agent';
import type { VendorBillingHints } from '@/types/biuro/recoveryQueue.types';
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
import { findBestDriverNoteForWz } from './driver-note-matcher';
import { syncLinkedSiteExpensesAmount } from '@/lib/biuro/site-expense-sync';
import { generateBatchEmbeddings } from './item-embedding.service';

export async function reconcilePendingInvoicesForVendor(vendorNip?: string): Promise<number> {
  const sanitizedNip = (vendorNip || '').replace(/\D/g, '');

  // Pobierz świeżą listę aktywnych budów i aliasów przed przeliczaniem
  let activeSites: SiteRecord[] = [];
  try {
    const sitesSnap = await adminDb.collection('sites').get();
    activeSites = sitesSnap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<SiteRecord, 'id'>) }));
  } catch {
    activeSites = [];
  }
  const siteAliases = await loadSiteAliases();

  let policy = DEFAULT_BIURO_MATCHING_POLICY;
  try {
    const policySnap = await adminDb.doc('settings/biuro_matching_policy').get();
    if (policySnap.exists) policy = policySnap.data() as BiuroMatchingPolicy;
  } catch {
    // ignore
  }

  let driverNotes: DriverNoteCandidate[] = [];
  try {
    const notesSnap = await adminDb
      .collection('driver_wz_notes')
      .orderBy('created_at_iso', 'desc')
      .limit(200)
      .get()
      .catch(() => adminDb.collection('driver_wz_notes').limit(200).get());
    driverNotes = notesSnap.docs.map(d => ({
      id: d.id,
      ...(d.data() as Omit<DriverNoteCandidate, 'id'>),
    }));
  } catch {
    // ignore
  }

  let updatedCount = 0;

  // ── KROK A: Odświeżenie nieprzypisanych / niejednoznacznych / PENDING_HITL_VOICE WZ w reconciled_deliveries ──
  try {
    const delRefreshQuery = sanitizedNip
      ? adminDb.collection('reconciled_deliveries').where('parties.vendor.nip', '==', sanitizedNip).limit(500)
      : adminDb.collection('reconciled_deliveries').limit(500);
    const delRefreshSnap = await delRefreshQuery.get();

    for (const delDoc of delRefreshSnap.docs) {
      const d = delDoc.data() as ReconciledDelivery;
      let currentTargetSiteId = d.parties?.target_site_id || null;
      let currentTargetSite = d.parties?.target_site || 'NIE PRZYPISANO';
      let currentSiteStatus = d.parties?.site_match_status || 'UNMATCHED';
      let currentSiteCandidates = d.parties?.site_candidates || [];
      const needsSiteRefresh = !currentTargetSiteId || currentSiteStatus !== 'MATCHED';
      const needsVoiceCheck = d.metadata?.status === 'PENDING_HITL_VOICE' || needsSiteRefresh;

      if (!needsVoiceCheck) continue;

      const updatePayload: Record<string, unknown> = {};

      if (needsSiteRefresh) {
        const rawHint = (d.parties?.raw_site_hint || (d.parties as { target_site_hint?: string } | undefined)?.target_site_hint || '').trim();
        if (rawHint && rawHint.toUpperCase() !== 'NIE PRZYPISANO') {
          const freshWzSite = matchSiteFromHint(rawHint, activeSites, siteAliases);
          const prevCandIds = currentSiteCandidates.map(c => c.id).join(',');
          const nextCandIds = freshWzSite.candidates.map(c => c.id).join(',');
          const changed =
            freshWzSite.status === 'MATCHED' ||
            (freshWzSite.status === 'AMBIGUOUS' && prevCandIds !== nextCandIds);

          if (changed) {
            currentTargetSiteId = freshWzSite.matchedSiteId;
            currentTargetSite = freshWzSite.matchedSiteName;
            currentSiteStatus = freshWzSite.status;
            currentSiteCandidates = freshWzSite.candidates;
            updatePayload['parties.target_site_id'] = freshWzSite.matchedSiteId;
            updatePayload['parties.target_site'] = freshWzSite.matchedSiteName;
            updatePayload['parties.site_match_status'] = freshWzSite.status;
            updatePayload['parties.site_candidates'] = freshWzSite.candidates;
            updatePayload['parties.site_resolution_source'] =
              freshWzSite.status === 'MATCHED'
                ? freshWzSite.matchedByAlias
                  ? 'MANUAL'
                  : 'DOCUMENT'
                : null;
            updatePayload['parties.site_match_confidence'] = freshWzSite.confidence ?? 0;
            updatePayload['parties.site_match_method'] = freshWzSite.match_method ?? 'UNMATCHED';
          }
        }
      }

      // Sprawdź nowo dodane nagrania kierowców z okna ±2 dni
      if (driverNotes.length > 0 && (d.metadata?.status === 'PENDING_HITL_VOICE' || !currentTargetSiteId || currentSiteStatus !== 'MATCHED')) {
        const bestNote = findBestDriverNoteForWz({
          wzNumber: d.metadata?.source_wz_id,
          documentDate: d.metadata?.document_date,
          createdAt: d.metadata?.created_at,
          vendorName: d.parties?.vendor?.name,
          vendorNip: d.parties?.vendor?.nip,
          targetSiteId: currentTargetSiteId,
          targetSiteName: currentTargetSite,
          siteMatchStatus: currentSiteStatus,
          siteCandidates: currentSiteCandidates,
          items: (d.items || []).map((it, idx) => ({
            lp: it.lp || idx + 1,
            name: it.raw?.name || '',
            quantity: it.raw?.quantity ?? 0,
            unit: it.raw?.unit,
            total_net: it.raw?.total_net,
          })),
          driverNotes,
          policy,
          activeSites,
          siteAliases,
        });

        if (bestNote) {
          if (bestNote.resolvedSite && (!currentTargetSiteId || currentSiteStatus !== 'MATCHED')) {
            updatePayload['parties.target_site_id'] = bestNote.resolvedSite.siteId;
            updatePayload['parties.target_site'] = bestNote.resolvedSite.siteName;
            updatePayload['parties.site_match_status'] = 'MATCHED';
            updatePayload['parties.site_candidates'] = bestNote.resolvedSite.candidates;
            updatePayload['parties.site_resolution_source'] = 'DRIVER_VOICE_ANCHOR';
            updatePayload['parties.site_match_confidence'] = 100;
            updatePayload['parties.site_match_method'] = 'DRIVER_VOICE_ANCHOR';
          }
          if (d.metadata?.status === 'PENDING_HITL_VOICE') {
            updatePayload['driver_audit'] = bestNote.verification;
            if (bestNote.verification.is_physically_confirmed) {
              updatePayload['metadata.status'] = 'AUTO_RECONCILED';
            }
          }
          if (bestNote.note.id) {
            await adminDb
              .collection('driver_wz_notes')
              .doc(bestNote.note.id)
              .set(
                {
                  matched_document_no: d.metadata?.source_wz_id || d.reconciliation_id,
                  matched_document_type: 'WZ',
                  matched_at: new Date().toISOString(),
                },
                { merge: true }
              )
              .catch(() => {});
          }
        }
      }

      if (Object.keys(updatePayload).length > 0) {
        await delDoc.ref.update(updatePayload);
        updatedCount++;
      }
    }
  } catch (err) {
    console.warn('[reconcilePendingInvoicesForVendor] Krok A (odświeżenie WZ) ostrzeżenie:', err);
  }

  // ── KROK B: Rozszerzenie pendingDocs dla faktur w reconciled_invoices ──
  const invQuery = sanitizedNip
    ? adminDb.collection('reconciled_invoices').where('vendor_nip', '==', sanitizedNip).limit(500)
    : adminDb.collection('reconciled_invoices').limit(500);

  const invSnap = await invQuery.get();

  // KROK B0: Dla faktur bezpośrednich DIRECT_INVOICE_APPROVED bez podpiętego meldunku (np. wgranych wcześniej)
  // sprawdź czy w driver_wz_notes czeka pasujący meldunek DIRECT_KSEF — bez ruszania dokumentów WZ!
  if (driverNotes.length > 0) {
    for (const invDoc of invSnap.docs) {
      const data = invDoc.data() as KSeFMatchResult;
      if (
        (data.overall_status === 'DIRECT_INVOICE_APPROVED' || data.billing_bucket === 'DIRECT_NO_WZ') &&
        !data.matched_driver_note?.note_id
      ) {
        const noteDiag = KSeFReconciler.findMatchingDriverNoteDetailed(
          {
            invoice_number: data.invoice_number,
            invoice_date: data.invoice_date,
            delivery_date: data.delivery_date || null,
            vendor_nip: (data.vendor_nip || '').replace(/\D/g, ''),
            vendor_name: data.vendor_name,
            target_site_hint: data.target_site || data.target_site_hint || null,
            site_candidate_ids: data.target_site_id ? [data.target_site_id] : [],
            items: (data.item_matches || []).map(m => ({
              name: m.ksef_item_name,
              quantity: m.ksef_quantity,
              unit: m.ksef_unit,
              unit_price_net: m.ksef_price_net,
              total_net: m.ksef_total_net,
            })),
            total_net: data.total_net_ksef || 0,
          },
          driverNotes,
          (policy as { voiceDateWindowDays?: number }).voiceDateWindowDays ?? 2
        );
        if (noteDiag.note) {
          const nowIso = new Date().toISOString();
          const patch: Record<string, unknown> = {
            overall_status: 'DIRECT_INVOICE_VOICE_CONFIRMED',
            billing_bucket: 'DIRECT_NO_WZ',
            matched_driver_note: {
              note_id: noteDiag.note.id,
              driver_name: noteDiag.note.driver_name || 'Kierowca',
              raw_text: noteDiag.note.raw_text,
              site_hint: noteDiag.note.site_hint || null,
              vendor_hint: noteDiag.note.vendor_hint || null,
            },
            updated_at: nowIso,
          };
          if (!data.target_site_id && noteDiag.note.site_id) {
            patch.target_site_id = noteDiag.note.site_id;
            patch.target_site = noteDiag.note.site_hint || data.target_site || null;
            patch.site_match_status = 'MATCHED';
          }
          await invDoc.ref.set(patch, { merge: true });
          await adminDb
            .collection('driver_wz_notes')
            .doc(noteDiag.note.id)
            .set(
              {
                matched_document_no: data.invoice_number,
                matched_document_type: 'FAKTURA',
                matched_at: nowIso,
              },
              { merge: true }
            )
            .catch(() => {});
          noteDiag.note.matched_document_no = data.invoice_number;
          if ((data.total_net_ksef || 0) > 0) {
            void syncLinkedSiteExpensesAmount({
              linkedNoteIds: [noteDiag.note.id],
              amount: data.total_net_ksef,
              invoiceNo: data.invoice_number,
              invoiceItems: (data.item_matches || []).map(m => ({
                ksef_item_name: m.ksef_item_name,
                ksef_total_net: m.ksef_total_net,
                ksef_quantity: m.ksef_quantity,
                ksef_unit: m.ksef_unit,
              })),
            }).catch(() => {});
          }
          updatedCount++;
        }
      }
    }
  }

  const pendingDocs = invSnap.docs
    .filter(d => {
      const data = d.data() as KSeFMatchResult;
      const status = data.overall_status;
      // B22: Potwierdzona faktura bezpośrednia (DIRECT_INVOICE_*) bez budowy NIE wraca do automatycznego parowania z WZ
      const isDirectConfirmed =
        status === 'DIRECT_INVOICE_VOICE_CONFIRMED' ||
        status === 'DIRECT_INVOICE_APPROVED' ||
        data.billing_bucket === 'DIRECT_NO_WZ';
      if (isDirectConfirmed) {
        return false;
      }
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
    })
    .sort((a, b) => {
      const da = (a.data() as KSeFMatchResult).invoice_date || '';
      const dbStr = (b.data() as KSeFMatchResult).invoice_date || '';
      return da.localeCompare(dbStr);
    });

  if (pendingDocs.length === 0) return updatedCount;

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
      .limit(500)
      .get();
    const openDeliveries = delSnap.docs.map(d => d.data() as ReconciledDelivery);

    let vendorAliases: VendorCatalogItem[] = [];
    try {
      const aliasSnap = await adminDb.collection(`vendor_catalogs/${nip}/items`).limit(200).get();
      vendorAliases = aliasSnap.docs.map(d => d.data() as VendorCatalogItem);
    } catch {
      vendorAliases = [];
    }

    const itemEmbMap = await generateBatchEmbeddings(
      (prev.item_matches || []).map(it => it.ksef_item_name).filter(Boolean)
    );
    const effectiveSiteCandidateIds = prev.target_site_id
      ? [prev.target_site_id]
      : freshSiteMatch.candidates.map(c => c.id);

    const ksefInvoiceInput = {
      invoice_number: prev.invoice_number,
      invoice_date: prev.invoice_date,
      delivery_date: prev.delivery_date ?? null,
      vendor_nip: nip,
      vendor_name: prev.vendor_name,
      buyer_nip: prev.buyer_nip ?? null,
      ksef_id: prev.ksef_id || null,
      target_site_hint: prev.target_site || rawInvHint,
      site_candidate_ids: effectiveSiteCandidateIds,
      referenced_wz_numbers: prev.referenced_wz_numbers || [],
      items: (prev.item_matches || []).map(it => ({
        name: it.ksef_item_name,
        name_embedding: itemEmbMap.get(it.ksef_item_name.trim()),
        quantity: it.ksef_quantity,
        unit: it.ksef_unit,
        unit_price_net: it.ksef_price_net,
        total_net: it.ksef_total_net,
      })),
      total_net: prev.total_net_ksef || 0,
    };

    let newResult = KSeFReconciler.reconcileWithTier2Fallback({
      ksefInvoice: ksefInvoiceInput,
      deliveries: openDeliveries,
      driverNotes,
      policy,
      vendorRuleMode: matchedVendorRule?.wz_mode,
      vendorAliases,
      hasVendorWzHistory: openDeliveries.length > 0,
    });

    let vendorBillingHints: VendorBillingHints | null = null;
    try {
      const vpSnap = await adminDb.collection('biuro_verified_vendors').doc(nip).get();
      if (vpSnap.exists) {
        vendorBillingHints = (vpSnap.data() as { billing_hints?: VendorBillingHints | null })?.billing_hints ?? null;
      }
    } catch {
      vendorBillingHints = null;
    }

    const orchOut = await runAutonomousReconciliationOrchestrator({
      initialResult: {
        ...newResult,
        target_site_id: prev.target_site_id || newResult.target_site_id || null,
        target_site: prev.target_site || newResult.target_site || null,
        biuro_verified: prev.biuro_verified,
      },
      ksefInvoiceInput,
      deliveries: openDeliveries,
      driverNotes,
      vendorAliases,
      vendorBillingHints,
      policy,
      persistAliases: true,
    });
    newResult = orchOut.updatedResult;

    if (prev.site_assignment_origin) {
      newResult.site_assignment_origin = prev.site_assignment_origin;
    }

    newResult.invoice_category = prev.invoice_category || 'MATERIAL_PURCHASE';
    if (prev.invoice_discounts_net !== undefined) {
      newResult.invoice_discounts_net = prev.invoice_discounts_net;
    }
    if (prev.post_close_adjustment) {
      newResult.post_close_adjustment = true;
      if (prev.billing_month) {
        newResult.billing_month = prev.billing_month;
      }
    }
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

    const prevWithMeta = prev as KSeFMatchResult & {
      is_e2e_test_seed?: boolean;
      test_seed_batch_id?: string;
    };

    await adminDb.collection('reconciled_invoices').doc(invDoc.id).set({
      ...newResult,
      ...(prevWithMeta.is_e2e_test_seed
        ? {
            is_e2e_test_seed: true,
            ...(prevWithMeta.test_seed_batch_id
              ? { test_seed_batch_id: prevWithMeta.test_seed_batch_id }
              : {}),
          }
        : {}),
      updated_at: new Date().toISOString(),
    });
    updatedCount++;

    if (newResult.matched_driver_note?.note_id) {
      await adminDb
        .collection('driver_wz_notes')
        .doc(newResult.matched_driver_note.note_id)
        .set(
          {
            matched_document_no: prev.invoice_number,
            matched_document_type: 'FAKTURA',
            matched_at: new Date().toISOString(),
          },
          { merge: true }
        )
        .catch(() => {});
    }

    const resolvedInvoiceSite = resolveInvoiceSiteForAllocation(newResult);
    await applyInvoiceAllocationsToDeliveries(
      prev.invoice_number,
      newResult.item_matches,
      resolvedInvoiceSite
    );

    if (newResult.total_net_ksef > 0) {
      const linkedDelIds = Array.from(
        new Set(
          (newResult.item_matches || [])
            .flatMap(m => (m.matched_deliveries || []).map(d => d.reconciliation_id))
            .filter(Boolean)
        )
      );
      const linkedWzNos = Array.from(
        new Set([
          ...(newResult.found_wz_numbers || []),
          ...(newResult.item_matches || []).flatMap(m =>
            (m.matched_deliveries || []).map(d => d.wz_number)
          ),
        ])
      );
      const linkedNoteIds = newResult.matched_driver_note?.note_id
        ? [newResult.matched_driver_note.note_id]
        : [];

      if (linkedDelIds.length > 0 || linkedWzNos.length > 0 || linkedNoteIds.length > 0) {
        void syncLinkedSiteExpensesAmount({
          linkedDocIds: linkedDelIds,
          linkedDocNos: linkedWzNos,
          linkedNoteIds,
          amount: newResult.total_net_ksef,
          invoiceNo: prev.invoice_number,
          invoiceItems: (newResult.item_matches || []).map(m => ({
            ksef_item_name: m.ksef_item_name,
            ksef_total_net: m.ksef_total_net,
            ksef_quantity: m.ksef_quantity,
            ksef_unit: m.ksef_unit,
          })),
        }).catch(() => {});
      }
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
