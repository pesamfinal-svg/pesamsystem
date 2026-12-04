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
      activeSites = sitesSnap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
    } catch (err) {
      console.warn('[Module2Orchestrator] Sites lookup warning:', err);
    }

    const siteAliases = params.siteAliases ?? (await loadSiteAliases());

    const siteMatch: SiteMatchResult = matchSiteFromHint(rawSiteHint, activeSites, siteAliases);
    let matchedSiteId = siteMatch.matchedSiteId;
    let targetSite = siteMatch.matchedSiteName;
    let resolvedSiteStatus = siteMatch.status;
    let resolvedCandidates = siteMatch.candidates;
    let siteResolutionSource: ReconciledDelivery['parties']['site_resolution_source'] =
      siteMatch.status === 'MATCHED' ? 'DOCUMENT' : undefined;
    let siteMatchConfidence = siteMatch.confidence ?? 0;
    let siteMatchMethod: string = siteMatch.match_method ?? 'UNMATCHED';

    if (params.usedSiteRepeater && siteMatch.status === 'MATCHED') {
      const repPct = Math.round((params.repeaterConfidence ?? 0.7) * 100);
      siteMatchConfidence = Math.min(siteMatchConfidence, repPct);
      siteMatchMethod = 'REPEATER';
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
    const driverAudit = VoiceAnchorMatcher.verify({
      driverText: driverAudioNote?.text || '',
      driverAudioRef: driverAudioNote?.audioRef,
      driverName: driverAudioNote?.driverName,
      wzItems: canonicalPayload.items.map(it => ({
        lp: it.lp,
        name: it.raw_name,
        quantity: it.quantity,
        unit: it.raw_unit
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

    const reconciledItems: ReconciledItem[] = await Promise.all(
      canonicalPayload.items.map(async (rawItem) => {
        let vendorRule = await VendorMemoryAgent.lookupItem(vendorNip, rawItem.raw_name);
        let discoveredGeometry = null;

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
          raw: rawItem,
          vendorRule,
          discoveredGeometry,
        });
      })
    );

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
    if (!driverAudit.is_physically_confirmed) {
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

    const result: ReconciledDelivery = {
      reconciliation_id: reconciliationId,
      metadata: {
        created_at: new Date().toISOString(),
        status,
        confidence_score: status === 'AUTO_RECONCILED' ? 1.0 : 0.85,
        source_wz_id: canonicalPayload.document?.number || canonicalPayload.meta?.ingest_id || `ING-${cleanDocRef}`,
        ingest_id: canonicalPayload.meta?.ingest_id,
        source_type: canonicalPayload.meta.source_type,
        document_category: canonicalPayload.document?.invoice_category || 'MATERIAL_PURCHASE',
        document_date: canonicalPayload.document?.issue_date || null,
        processing_time_ms: executionTimeMs,
        ...(params.sourceFile ? { source_file: params.sourceFile } : {}),
      },
      parties: {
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
      },
      manager_signature: {
        is_signed: false,
      },
      driver_audit: driverAudit,
      items: reconciledItems,
      financial_summary: financialSummary,
    };

    // ── 5. ZAPIS W FIRESTORE (reconciled_deliveries) ──
    if (persistToFirestore) {
      try {
        await adminDb.collection('reconciled_deliveries').doc(reconciliationId).set(result, { merge: true });
      } catch (err: any) {
        console.warn('[Module2Orchestrator] Firestore delivery persistence warning:', err);
        await BiuroLogger.log({
          run_id: canonicalPayload.meta?.ingest_id || reconciliationId,
          file_name: docNumber,
          step: 'FIRESTORE_SAVE',
          level: 'ERROR',
          message: `Błąd zapisu WZ (${reconciliationId}) do Firestore: ${err?.message || String(err)}`,
        });
      }
    }

    return result;
  }
}
