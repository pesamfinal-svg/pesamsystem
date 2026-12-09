// src/lib/biuro/normalization/module2-orchestrator.ts
//
// Główny Mózg Orkiestrujący Modułu 2 (Module 2 Orchestrator)
// Zarządza sekwencją wywołań zespołów podagentów:
// 1. VoiceAnchorMatcher (Suma kontrolna + Kotwica meldunku kierowcy)
// 2. VendorMemoryAgent (Lokalny słownik dialektów per NIP w Firestore)
// 3. DimensionalDiscoveryAgent (Odkrywanie geometrii i samouczenie)
// 4. DeterministicMathEngine (Deterministyczne bankowe przeliczenia bez LLM)
// 5. DualUnitEngine (Generowanie nienaruszalnego stanu Tor RAW + Tor NORMALIZED)
// 6. Zapis w kolekcji Firestore `reconciled_deliveries`
// Zgodny ze specyfikacją biuro-ai.md §Część 1/3 i §5

import { adminDb } from '@/lib/firebase/admin';
import { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import { ReconciledDelivery, ReconciledItem, ReconciledStatus, FinancialSummary } from '@/types/biuro/reconciledDelivery.types';
import { BiuroMatchingPolicy, DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import { VendorMemoryAgent } from './vendor-memory.agent';
import { DimensionalDiscoveryAgent } from './dimensional-discovery.agent';
import { VoiceAnchorMatcher } from './voice-anchor.matcher';
import { DualUnitEngine } from './dual-unit.engine';
import { DeterministicMathEngine } from './deterministic-math.engine';
import { generateBatchEmbeddings } from './item-embedding.service';
import { BiuroLogger } from '@/lib/biuro/biuro-logger';
import {
  matchSiteFromHint,
  type SiteAliasRule,
  type SiteMatchResult,
  type SiteRecord,
} from '@/lib/biuro/site-matcher';
import { loadSiteAliases } from '@/lib/biuro/site-aliases';

export interface Module2ExecutionParams {
  canonicalPayload: CanonicalIngestPayload;
  driverAudioNote?: {
    text: string;
    audioRef?: string;
    driverName?: string;
    siteId?: string | null;
    siteHint?: string | null;
  };
  explicitSiteId?: string | null;
  explicitSiteName?: string | null;
  driverConfirmedPhoto?: boolean;
  driverNoteComment?: string | null;
  policy?: BiuroMatchingPolicy;
  persistToFirestore?: boolean;
  siteAliases?: SiteAliasRule[];
  usedSiteRepeater?: boolean;
  repeaterConfidence?: number;
  sourceFile?: ReconciledDelivery['metadata']['source_file'];
}

export class Module2Orchestrator {
  /**
   * Główny potok wykonawczy Modułu 2
   */
  static async process(params: Module2ExecutionParams): Promise<ReconciledDelivery> {
    const startTime = performance.now();
    const { canonicalPayload, driverAudioNote, persistToFirestore = true } = params;

    // Pobierz aktualną politykę z Firestore jeśli nie przekazano jawnie
    let policy = params.policy;
    if (!policy) {
      try {
        const policySnap = await adminDb.doc('settings/biuro_matching_policy').get();
        if (policySnap.exists) {
          policy = policySnap.data() as BiuroMatchingPolicy;
        }
      } catch {
        // ignore
      }
      if (!policy) policy = DEFAULT_BIURO_MATCHING_POLICY;
    }

    const vendorNip = (canonicalPayload.document.seller.nip || '').replace(/\D/g, '');
    const vendorName = canonicalPayload.document.seller.name || 'NIEZNANY DOSTAWCA';
    const buyerNip = (canonicalPayload.document.buyer.nip || '8720004013').replace(/\D/g, '');
    const buyerName = canonicalPayload.document.buyer.name || 'PESAM SPÓŁKA Z O.O. SP. K.';
    const rawSiteHint = canonicalPayload.document.target_site_hint || '';

    // ── 0. DOPASOWANIE DO LISTY BUDÓW Z FIRESTORE (sites) ──
    let activeSites: SiteRecord[] = [];
    try {
      const sitesSnap = await adminDb.collection('sites').get();
      activeSites = sitesSnap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<SiteRecord, 'id'>) }));
    } catch (err) {
      console.warn('[Module2Orchestrator] Sites lookup warning:', err);
    }

    const siteAliases = params.siteAliases ?? (await loadSiteAliases());

    let siteMatch: SiteMatchResult;
    let matchedSiteId: string | null = null;
    let targetSite = 'NIE PRZYPISANO';
    let resolvedSiteStatus: 'MATCHED' | 'AMBIGUOUS' | 'UNMATCHED' = 'UNMATCHED';
    let resolvedCandidates: Array<{ id: string; name: string; location?: string }> = [];
    let siteResolutionSource: ReconciledDelivery['parties']['site_resolution_source'] = undefined;
    let siteMatchConfidence = 0;
    let siteMatchMethod = 'UNMATCHED';
    let siteConflict: ReconciledDelivery['parties']['site_conflict'] = null;

    if (params.explicitSiteId && params.explicitSiteName) {
      const docSiteMatch = rawSiteHint ? matchSiteFromHint(rawSiteHint, activeSites, siteAliases) : null;
      if (
        docSiteMatch &&
        docSiteMatch.status === 'MATCHED' &&
        docSiteMatch.matchedSiteId &&
        docSiteMatch.matchedSiteId !== params.explicitSiteId
      ) {
        siteConflict = {
          driver_site_id: params.explicitSiteId,
          driver_site_name: params.explicitSiteName,
          doc_site_id: docSiteMatch.matchedSiteId,
          doc_site_name: docSiteMatch.matchedSiteName,
          doc_raw_hint: rawSiteHint,
        };
        siteMatch = {
          status: 'AMBIGUOUS',
          rawSiteHint: rawSiteHint || params.explicitSiteName,
          matchedSiteId: null,
          matchedSiteName: `${params.explicitSiteName} vs ${docSiteMatch.matchedSiteName}`,
          candidates: [
            { id: params.explicitSiteId, name: params.explicitSiteName },
            { id: docSiteMatch.matchedSiteId, name: docSiteMatch.matchedSiteName },
          ],
          confidence: 40,
          match_method: 'AMBIGUOUS',
        };
        matchedSiteId = null;
        targetSite = siteMatch.matchedSiteName;
        resolvedSiteStatus = 'AMBIGUOUS';
        resolvedCandidates = siteMatch.candidates;
        siteResolutionSource = 'MANUAL';
        siteMatchConfidence = 40;
        siteMatchMethod = 'AMBIGUOUS';
      } else {
        siteMatch = {
          status: 'MATCHED',
          rawSiteHint: params.explicitSiteName,
          matchedSiteId: params.explicitSiteId,
          matchedSiteName: params.explicitSiteName,
          candidates: [{ id: params.explicitSiteId, name: params.explicitSiteName }],
          confidence: 100,
          match_method: 'DRIVER_APP_SELECTED',
        };
        matchedSiteId = params.explicitSiteId;
        targetSite = params.explicitSiteName;
        resolvedSiteStatus = 'MATCHED';
        resolvedCandidates = [{ id: params.explicitSiteId, name: params.explicitSiteName }];
        siteResolutionSource = 'MANUAL';
        siteMatchConfidence = 100;
        siteMatchMethod = 'DRIVER_APP_SELECTED';
      }
    } else {
      siteMatch = matchSiteFromHint(rawSiteHint, activeSites, siteAliases);
      matchedSiteId = siteMatch.matchedSiteId;
      targetSite = siteMatch.matchedSiteName;
      resolvedSiteStatus = siteMatch.status;
      resolvedCandidates = siteMatch.candidates;
      siteResolutionSource = siteMatch.status === 'MATCHED' ? 'DOCUMENT' : undefined;
      siteMatchConfidence = siteMatch.confidence ?? 0;
      siteMatchMethod = siteMatch.match_method ?? 'UNMATCHED';

      if (params.usedSiteRepeater && siteMatch.status === 'MATCHED') {
        const repPct = Math.round((params.repeaterConfidence ?? 0.7) * 100);
        siteMatchConfidence = Math.min(siteMatchConfidence, repPct);
        siteMatchMethod = 'REPEATER';
      }
    }

    if (siteMatch.status !== 'MATCHED' && driverAudioNote) {
      let voiceSiteMatch: SiteMatchResult | null = null;

      // 1) Najwyższy priorytet: jawnie wybrana budowa `siteId` z kreatora kierowcy
      if (driverAudioNote.siteId) {
        const exactSite = activeSites.find(s => s.id === driverAudioNote.siteId);
        if (exactSite) {
          const isCompatibleWithAmbiguous =
            siteMatch.status !== 'AMBIGUOUS' ||
            siteMatch.candidates.length === 0 ||
            siteMatch.candidates.some(c => c.id === exactSite.id);
          if (isCompatibleWithAmbiguous) {
            const exactName = exactSite.name || exactSite.id;
            voiceSiteMatch = {
              status: 'MATCHED',
              rawSiteHint: driverAudioNote.siteHint || exactName,
              matchedSiteId: exactSite.id,
              matchedSiteName: exactName,
              candidates: [{ id: exactSite.id, name: exactName, location: exactSite.location }],
              confidence: 100,
              match_method: 'EXACT',
            };
          }
        }
      }

      // 2) Fallback: `siteHint` z kreatora lub parsowanie z tekstu nagrania
      if (!voiceSiteMatch) {
        const parsedVoice = driverAudioNote.text
          ? VoiceAnchorMatcher.parseDeclaration(driverAudioNote.text)
          : {};
        const effectiveVoiceHint = driverAudioNote.siteHint || parsedVoice.siteHint;
        if (effectiveVoiceHint) {
          if (siteMatch.status === 'AMBIGUOUS' && siteMatch.candidates.length > 0) {
            voiceSiteMatch = matchSiteFromHint(effectiveVoiceHint, siteMatch.candidates, siteAliases);
            if (voiceSiteMatch.status !== 'MATCHED') {
              voiceSiteMatch = matchSiteFromHint(effectiveVoiceHint, activeSites, siteAliases);
            }
          } else {
            voiceSiteMatch = matchSiteFromHint(effectiveVoiceHint, activeSites, siteAliases);
          }
        }
      }

      if (voiceSiteMatch && voiceSiteMatch.status === 'MATCHED') {
        matchedSiteId = voiceSiteMatch.matchedSiteId;
        targetSite = voiceSiteMatch.matchedSiteName;
        resolvedSiteStatus = 'MATCHED';
        resolvedCandidates = voiceSiteMatch.candidates;
        siteResolutionSource = 'DRIVER_VOICE_ANCHOR';
        siteMatchConfidence = 100;
        siteMatchMethod = 'DRIVER_VOICE_ANCHOR';
      }
    }

    // ── 1. PODAGENT WERYFIKACJI KOTWICY (VoiceAnchorMatcher) ──
    const docNumForVerdict = canonicalPayload.document.number || 'brak';
    const noteTextForEmb = (params.driverNoteComment || driverAudioNote?.text || '').trim();
    const noteEmbMap = noteTextForEmb ? await generateBatchEmbeddings([noteTextForEmb]) : null;
    const driverNoteEmbedding = noteEmbMap?.get(noteTextForEmb);

    const driverAudit = params.driverConfirmedPhoto
      ? {
          verification_method: 'DRIVER_APP_PHOTO_CONFIRMED' as const,
          is_physically_confirmed: true,
          declared_line_count: canonicalPayload.items.length,
          actual_line_count: canonicalPayload.items.length,
          line_count_matched: true,
          anchor_quantity_matched: true,
          driver_audio_text: driverAudioNote?.text || params.driverNoteComment || undefined,
          driver_note_comment: params.driverNoteComment || null,
          ...(driverNoteEmbedding ? { driver_note_embedding: driverNoteEmbedding } : {}),
          verdict_reason: `✅ AUTO_VERIFIED: Dokument sfotografowany i zatwierdzony przez kierowcę w aplikacji (Nr WZ: ${docNumForVerdict}).`,
          driver_name: driverAudioNote?.driverName || 'Kierowca',
        }
      : VoiceAnchorMatcher.verify({
          driverText: driverAudioNote?.text || '',
          driverAudioRef: driverAudioNote?.audioRef,
          driverName: driverAudioNote?.driverName,
          wzItems: canonicalPayload.items.map(it => ({
            lp: it.lp,
            name: it.raw_name,
            quantity: it.quantity,
            unit: it.raw_unit,
          })),
          wzVendorName: vendorName,
          wzVendorNip: vendorNip,
          wzTargetSite: targetSite,
          wzSiteMatchStatus: resolvedSiteStatus,
          wzSiteCandidates: resolvedCandidates,
          policy,
        });

    // ── 2. PODAGENCI POZYCJI (RÓWNOLEGLE DLA MAKSYMALNEJ SZYBKOŚCI) ──
    let requiresHitlLearning = false;

    const itemLookups = await Promise.all(
      canonicalPayload.items.map(async (rawItem) => {
        const vendorRule = await VendorMemoryAgent.lookupItem(vendorNip, rawItem.raw_name);
        return { rawItem, vendorRule };
      })
    );

    const textsNeedingEmbedding = itemLookups
      .filter(entry => !entry.vendorRule?.name_embedding?.length)
      .map(entry => entry.rawItem.raw_name);

    const generatedEmbeddings =
      textsNeedingEmbedding.length > 0
        ? await generateBatchEmbeddings(textsNeedingEmbedding)
        : new Map<string, number[]>();

    const reconciledItems: ReconciledItem[] = await Promise.all(
      itemLookups.map(async ({ rawItem, vendorRule }) => {
        let discoveredGeometry = null;
        const itemEmbedding =
          vendorRule?.name_embedding || generatedEmbeddings.get(rawItem.raw_name.trim());

        if (!vendorRule) {
          discoveredGeometry = await DimensionalDiscoveryAgent.discover({
            rawName: rawItem.raw_name,
            rawUnit: rawItem.raw_unit,
            vendorNip,
          });

          const minConf = policy?.auto_learning?.confidence_threshold ?? 0.95;
          if (discoveredGeometry.confidence_score >= minConf && vendorNip) {
            await VendorMemoryAgent.saveLearnedRule({
              vendor_nip: vendorNip,
              vendor_raw_name: rawItem.raw_name,
              clean_lookup_key: VendorMemoryAgent.cleanKey(rawItem.raw_name),
              vendor_invoiced_unit: rawItem.raw_unit,
              canonical_product_id: discoveredGeometry.canonical_product_id,
              canonical_name: discoveredGeometry.canonical_name,
              pesam_accounting_unit: discoveredGeometry.pesam_accounting_unit,
              conversion_rule: discoveredGeometry.conversion_rule,
              ...(itemEmbedding ? { name_embedding: itemEmbedding } : {}),
              confidence_score: discoveredGeometry.confidence_score,
              learned_source: 'AUTO_GEOMETRY_DISCOVERY',
              usage_count: 1,
              last_used_at: new Date().toISOString(),
            }, vendorName);
          } else if (discoveredGeometry.confidence_score < minConf) {
            requiresHitlLearning = true;
          }
        }

        return DualUnitEngine.processItem({
          raw: {
            ...rawItem,
            ...(itemEmbedding ? { name_embedding: itemEmbedding } : {}),
          },
          vendorRule,
          discoveredGeometry,
        });
      })
    );

    // Wygeneruj embedding także dla znormalizowanych nazw PESAM (Tor 2), jeśli różnią się od Toru 1
    const normNamesNeedingEmb = reconciledItems
      .map(it => it.normalized?.standard_name?.trim())
      .filter((name): name is string => Boolean(name))
      .filter((name, idx) => name !== reconciledItems[idx]?.raw?.name?.trim());
    if (normNamesNeedingEmb.length > 0) {
      const normEmbMap = await generateBatchEmbeddings(normNamesNeedingEmb);
      for (const it of reconciledItems) {
        const stdName = it.normalized?.standard_name?.trim();
        const rawName = it.raw?.name?.trim();
        if (stdName && stdName !== rawName) {
          const emb = normEmbMap.get(stdName);
          if (emb && emb.length > 0) {
            it.normalized.name_embedding = emb;
          }
        } else if (stdName && stdName === rawName && it.raw?.name_embedding?.length) {
          it.normalized.name_embedding = it.raw.name_embedding;
        }
      }
    }

    // ── 3. PODSUMOWANIE FINANSOWE (Agent Matematyk) ──
    const mathTotals = DeterministicMathEngine.calculateTotals(
      reconciledItems.map(it => ({ total_net: it.raw.total_net, vat_rate: it.raw.vat_rate }))
    );

    const docNumber = canonicalPayload.document.number || `WZ-${Date.now()}`;
    const cleanDocRef = docNumber.replace(/[^A-Za-z0-9]/g, '').substring(0, 15);
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const uniqSeed = `${vendorNip}|${docNumber}|${canonicalPayload.document.issue_date || ''}`;
    let hashNum = 0;
    for (let i = 0; i < uniqSeed.length; i++) {
      hashNum = (hashNum * 31 + uniqSeed.charCodeAt(i)) >>> 0;
    }
    const shortHash = hashNum.toString(36).toUpperCase().padStart(4, '0').slice(0, 4);
    const reconciliationId = `REC-${dateStr}-${cleanDocRef || 'DOC'}-${shortHash}`;

    // ── 4. STATUS KOŃCOWY (Reconciliation Verdict & Granular Policy) ──
    let status: ReconciledStatus = 'AUTO_RECONCILED';
    const requireDriverNote = policy.voice_rules.require_driver_note_for_auto_approve ?? true;
    const lowValueThreshold = policy.voice_rules.auto_approve_without_driver_note_below_pln ?? 300.0;
    const isUnderThreshold = mathTotals.totalNet <= lowValueThreshold;
    const hasAudioText = Boolean(driverAudioNote?.text && driverAudioNote.text.trim().length > 0);

    // KRYTYCZNA ZASADA: brak fizycznego potwierdzenia głosowego → sprawdź politykę
    if (params.driverConfirmedPhoto) {
      status = 'AUTO_RECONCILED';
    } else if (siteConflict) {
      status = 'PENDING_HITL_VOICE';
      driverAudit.verdict_reason = `⚠️ Konflikt budowy: Kierowca wybrał "${siteConflict.driver_site_name}", a dokument wskazuje "${siteConflict.doc_site_name}". Wymagana decyzja Biura.`;
    } else if (!driverAudit.is_physically_confirmed) {
      if (!requireDriverNote) {
        // Admin wyłączył wymóg notatki w ustawieniach → auto-zatwierdź
        status = 'AUTO_RECONCILED';
        driverAudit.verdict_reason = '✅ AUTO_RECONCILED: W ustawieniach wyłączono wymóg notatki głosowej kierowcy.';
      } else if (!hasAudioText && isUnderThreshold) {
        // Brak nagrania, ale kwota ≤ próg auto-zatwierdzenia bez głosu
        status = 'AUTO_RECONCILED';
        driverAudit.verdict_reason = `✅ AUTO_RECONCILED (Polityka progowa): Kwota WZ (${mathTotals.totalNet.toFixed(2)} zł) mieści się w limicie ${lowValueThreshold.toFixed(2)} zł. Przyjęto z automatu bez głosu kierowcy.`;
      } else {
        // Brak nagrania I kwota > próg → HITL wymagany
        status = 'PENDING_HITL_VOICE';
        driverAudit.verdict_reason = !hasAudioText
          ? `⚠️ PENDING_HITL_VOICE: Brak meldunku głosowego kierowcy. Wartość WZ (${mathTotals.totalNet.toFixed(2)} zł) przekracza limit auto-zatwierdzenia bez głosu (${lowValueThreshold.toFixed(2)} zł). Wymagane ręczne potwierdzenie odbioru.`
          : `⚠️ PENDING_HITL_VOICE: Meldunek głosowy nie przeszedł weryfikacji (${driverAudit.verdict_reason}). Wartość WZ (${mathTotals.totalNet.toFixed(2)} zł). Wymagane zatwierdzenie.`;
      }
    } else if (requiresHitlLearning) {
      status = 'PENDING_HITL_LEARNING';
    }

    const financialSummary: FinancialSummary = {
      total_net_wz: mathTotals.totalNet,
      total_vat_wz: mathTotals.totalVat,
      total_gross_wz: mathTotals.totalGross,
      ksef_matched_invoice_no: null,
      ksef_price_variance_pct: null,
      budget_status: 'CHARGED_TO_SITE',
    };

    const executionTimeMs = Math.round(performance.now() - startTime);

    // ── 4b. Ochrona przed duplikatem WZ (np. zdjęcie od kierowcy + późniejszy PDF cyfrowy od Moniki) ──
    let effectiveReconciliationId = reconciliationId;
    let mergedDriverAudit = driverAudit;
    let mergedParties: ReconciledDelivery['parties'] = {
      vendor: {
        nip: vendorNip,
        name: vendorName,
      },
      buyer: {
        nip: buyerNip,
        name: buyerName,
      },
      target_site: targetSite,
      target_site_id: matchedSiteId,
      raw_site_hint: siteMatch.rawSiteHint || rawSiteHint || null,
      site_match_status: resolvedSiteStatus,
      site_candidates: resolvedCandidates,
      ...(siteResolutionSource ? { site_resolution_source: siteResolutionSource } : {}),
      site_match_confidence: siteMatchConfidence,
      site_match_method: siteMatchMethod,
      ...(siteConflict ? { site_conflict: siteConflict } : {}),
    };
    let mergedSourceFile = params.sourceFile;
    let mergedFinancialSummary = financialSummary;
    let mergedItems = reconciledItems;
    let mergedStatus = status;

    if (persistToFirestore && canonicalPayload.document.number) {
      try {
        const normIncomingWz = canonicalPayload.document.number.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (normIncomingWz) {
          let existingDoc: FirebaseFirestore.QueryDocumentSnapshot | undefined;

          if (vendorNip) {
            const existingSnap = await adminDb
              .collection('reconciled_deliveries')
              .where('parties.vendor.nip', '==', vendorNip)
              .limit(200)
              .get();
            existingDoc = existingSnap.docs.find(d => {
              const data = d.data() as ReconciledDelivery;
              const normExisting = (data.metadata?.source_wz_id || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
              return normExisting === normIncomingWz;
            });
          }

          // Fallback: jeśli zdjęcie kierowcy nie miało odczytanego NIP-u (lub bieżący dokument nie ma NIP-u),
          // szukamy po znormalizowanym numerze WZ wśród ostatnich dostaw, o ile nie ma konfliktu dwóch różnych NIP-ów.
          if (!existingDoc) {
            const recentSnap = await adminDb
              .collection('reconciled_deliveries')
              .orderBy('metadata.created_at', 'desc')
              .limit(200)
              .get();
            existingDoc = recentSnap.docs.find(d => {
              const data = d.data() as ReconciledDelivery;
              const normExisting = (data.metadata?.source_wz_id || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
              if (normExisting !== normIncomingWz) return false;
              const existingNip = (data.parties?.vendor?.nip || '').trim();
              return !vendorNip || !existingNip || existingNip === vendorNip;
            });
          }
          if (existingDoc) {
            const prev = existingDoc.data() as ReconciledDelivery;
            effectiveReconciliationId = prev.reconciliation_id || existingDoc.id;

            // Zachowaj 100% budowę i 100% potwierdzenie ze zdjęcia kierowcy, gdy później wchodzi cyfrowy PDF
            if (prev.driver_audit?.verification_method === 'DRIVER_APP_PHOTO_CONFIRMED' && !params.driverConfirmedPhoto) {
              mergedDriverAudit = prev.driver_audit;
              mergedStatus = 'AUTO_RECONCILED';
            }
            if (prev.parties?.site_match_method === 'DRIVER_APP_SELECTED' && prev.parties?.target_site_id) {
              mergedParties = {
                ...mergedParties,
                target_site: prev.parties.target_site,
                target_site_id: prev.parties.target_site_id,
                site_match_status: 'MATCHED',
                site_candidates: prev.parties.site_candidates || [],
                site_resolution_source: prev.parties.site_resolution_source || 'MANUAL',
                site_match_confidence: 100,
                site_match_method: 'DRIVER_APP_SELECTED',
              };
            }
            if (prev.metadata?.source_file) {
              mergedSourceFile = prev.metadata.source_file;
            }
            if (prev.financial_summary?.ksef_matched_invoice_no || (prev.financial_summary?.ksef_matched_invoice_nos?.length || 0) > 0) {
              mergedFinancialSummary = {
                ...financialSummary,
                ksef_matched_invoice_no: prev.financial_summary.ksef_matched_invoice_no,
                ksef_matched_invoice_nos: prev.financial_summary.ksef_matched_invoice_nos,
                billing_status: prev.financial_summary.billing_status,
              };
            }
            if (prev.items && prev.items.length === reconciledItems.length) {
              mergedItems = reconciledItems.map((it, idx) => ({
                ...it,
                billed_raw_qty: prev.items[idx]?.billed_raw_qty,
                billed_norm_qty: prev.items[idx]?.billed_norm_qty,
                invoice_allocations: prev.items[idx]?.invoice_allocations,
              }));
            }
          }
        }
      } catch (dupErr) {
        console.warn('[Module2Orchestrator] WZ dedup lookup warning:', dupErr);
      }
    }

    const result: ReconciledDelivery = {
      reconciliation_id: effectiveReconciliationId,
      metadata: {
        created_at: new Date().toISOString(),
        status: mergedStatus,
        confidence_score: mergedStatus === 'AUTO_RECONCILED' ? 1.0 : 0.85,
        source_wz_id: canonicalPayload.document?.number || canonicalPayload.meta?.ingest_id || `ING-${cleanDocRef}`,
        ingest_id: canonicalPayload.meta?.ingest_id,
        source_type: canonicalPayload.meta.source_type,
        document_category: canonicalPayload.document?.invoice_category || 'MATERIAL_PURCHASE',
        ...(canonicalPayload.document?.raw_document_title
          ? { raw_document_title: canonicalPayload.document.raw_document_title }
          : {}),
        ...(canonicalPayload.document?.delivery_nature
          ? { delivery_nature: canonicalPayload.document.delivery_nature }
          : {}),
        document_date: canonicalPayload.document?.issue_date || null,
        processing_time_ms: executionTimeMs,
        ...(mergedSourceFile ? { source_file: mergedSourceFile } : {}),
      },
      parties: mergedParties,
      manager_signature: {
        is_signed: false,
      },
      driver_audit: mergedDriverAudit,
      items: mergedItems,
      financial_summary: mergedFinancialSummary,
    };

    // ── 5. ZAPIS W FIRESTORE (reconciled_deliveries) ──
    if (persistToFirestore) {
      try {
        await adminDb.collection('reconciled_deliveries').doc(effectiveReconciliationId).set(result, { merge: true });
      } catch (err: unknown) {
        console.warn('[Module2Orchestrator] Firestore delivery persistence warning:', err);
        await BiuroLogger.log({
          run_id: canonicalPayload.meta?.ingest_id || effectiveReconciliationId,
          file_name: docNumber,
          step: 'FIRESTORE_SAVE',
          level: 'ERROR',
          message: `Błąd zapisu WZ (${effectiveReconciliationId}) do Firestore: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }

    return result;
  }
}
