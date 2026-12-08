// src/lib/biuro/normalization/invoice-arbiter.agent.ts
//
// Autonomiczny Agent Dochodzeniowy (Invoice Arbiter AI)
// Uruchamiany automatycznie po deterministycznym KSeFReconciler WYŁĄCZNIE wtedy, gdy na fakturze zostały
// pozycje UNMATCHED, UNIT_MISMATCH, dopasowania EMBEDDING_ONLY, anomalia rabatowa lub podwyżka FV > WZ.
//
// Co robi PRZED zawołaniem człowieka:
// 1. Zbiera kontekst CAŁEJ faktury (rozkład rabatów z pozostałych linii) oraz wolne pozycje WZ dostawcy
//    (najpierw z tej samej budowy, a pomocniczo z innych budów z ostatnich 45 dni — żeby wykryć pomyloną budowę!).
// 2. Paruje semantycznie nazwy bez EAN (np. "paca pcv" 15 zł & 17 zł <-> "paca stalco" 13.50 zł & 15.30 zł przy -10%).
// 3. Jeśli na fakturze jest konkretna nazwa markowa (np. "Fischer SX 10x100"), a na WZ nazwa ogólna ("kołek rozp. 100"),
//    może pomocniczo użyć Google Search Grounding do potwierdzenia wymiarów / sztuki w opakowaniu.
// 4. Zasada AUTO vs CZŁOWIEK:
//    - Jednoznaczna para na tej samej budowie + FV <= WZ + spójny rabat -> AUTO-ZIELONE + zapis aliasu do vendor_catalogs/{nip}/items!
//    - Prawdziwy remis, WZ na innej budowie, albo potwierdzone FV > WZ (+0.01 zł) -> gotowa diagnoza do Messengera Decyzji.

import { Type } from '@google/genai';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import { DeterministicMathEngine } from './deterministic-math.engine';
import type { KSeFMatchResult, ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { BiuroMatchingPolicy } from '@/types/biuro/matchingPolicy.types';
import { DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';

const ai = getVertexAiClient();

export interface ArbiterCandidateWzItem {
  reconciliation_id: string;
  wz_number: string;
  document_date: string;
  site_id: string | null;
  site_name: string;
  same_site: boolean;
  lp: number;
  raw_name: string;
  remaining_qty: number;
  unit: string;
  unit_price_net: number;
}

export interface ArbiterResolutionResult {
  updatedResult: KSeFMatchResult;
  autoResolvedCount: number;
  learnedAliases: Array<{ wzName: string; invoiceName: string }>;
}

function hasSpecificBrandOrModel(name: string): boolean {
  return /\b(FISCHER|ATLAS|CERESIT|KNAUF|RIGIPS|MAPEI|KLIMAS|STALCO|MAKITA|BOSCH|DEWALT|HILTI|SIKA|SOUDAL|TYTAN|WURTH|RAWLPLUG|KOELNER|WEBER|BAUMIT|CAPAROL|BECKERS|MAGNAT|DULUX|SELENA|PENOSIL)\b/i.test(
    name || ''
  );
}

/**
 * Deterministyczne rozwiązywanie par przez matematykę spójnego rabatu całej faktury
 * (np. "Ogrodnik": 2 pozycje na WZ: 15 zł i 17 zł, rabat faktury -10% -> na FV 13.50 zł i 15.30 zł).
 * Działa w 0 ms, bez wywołania LLM, gdy kandydat i cena po rabacie są jednoznaczne 1-do-1.
 */
export function resolveUnambiguousDiscountMathPairs(
  result: KSeFMatchResult,
  sameSiteCandidates: ArbiterCandidateWzItem[],
  policy: BiuroMatchingPolicy = DEFAULT_BIURO_MATCHING_POLICY
): {
  autoResolvedIndices: Array<{
    itemIndex: number;
    cand: ArbiterCandidateWzItem;
    reason: string;
  }>;
} {
  const autoResolvedIndices: Array<{
    itemIndex: number;
    cand: ArbiterCandidateWzItem;
    reason: string;
  }> = [];

  const medianDisc = result.invoice_discount_context?.median_discount_pct ?? 0;
  const hasConsistentDiscount = result.invoice_discount_context?.has_consistent_discount ?? false;
  const maxStandaloneDiscount = policy.ksef_reconciliation_rules?.max_standalone_discount_pct ?? 25.0;
  const maxDevPp = policy.ksef_reconciliation_rules?.discount_outlier_deviation_pp ?? 18.0;

  if (!hasConsistentDiscount || sameSiteCandidates.length === 0) {
    return { autoResolvedIndices };
  }

  const usedCandKeys = new Set<string>();
  const factor = 1 - medianDisc / 100;

  for (let i = 0; i < result.item_matches.length; i++) {
    const m = result.item_matches[i];
    if (m.status !== 'UNMATCHED') continue;
    if (m.ksef_price_net <= 0 || m.ksef_quantity <= 0) continue;

    // Znajdź wolnych kandydatów z tej samej budowy o tej samej ilości i cenie pasującej do mediany rabatu (±2.5 p.p.)
    const matchingCands = sameSiteCandidates.filter(c => {
      const key = `${c.reconciliation_id}#${c.lp}`;
      if (usedCandKeys.has(key)) return false;
      if (Math.abs(c.remaining_qty - m.ksef_quantity) > 0.01) return false;
      if (c.unit_price_net <= 0) return false;
      // Twarda zasada: FV <= WZ (nigdy podwyżka!)
      if (m.ksef_price_net > c.unit_price_net + 0.004) return false;
      const expectedAfterDiscount = DeterministicMathEngine.roundCurrency(c.unit_price_net * factor);
      const relDiff = Math.abs(m.ksef_price_net - expectedAfterDiscount) / Math.max(expectedAfterDiscount, 0.01);
      const actualDiscPct = ((c.unit_price_net - m.ksef_price_net) / c.unit_price_net) * 100;
      const withinDiscountBounds =
        actualDiscPct <= Math.max(maxStandaloneDiscount, medianDisc + maxDevPp);
      return relDiff <= 0.025 && withinDiscountBounds;
    });

    // Tylko jeśli istnieje DOKŁADNIE JEDEN jednoznaczny kandydat (zero remisów!)
    if (matchingCands.length === 1) {
      const chosen = matchingCands[0];
      usedCandKeys.add(`${chosen.reconciliation_id}#${chosen.lp}`);
      autoResolvedIndices.push({
        itemIndex: i,
        cand: chosen,
        reason: `✅ Arbiter (matematyka rabatu faktury -${medianDisc.toFixed(1)}%): jednoznaczne dopasowanie ${chosen.unit_price_net.toFixed(2)} zł (WZ ${chosen.wz_number}) → ${m.ksef_price_net.toFixed(2)} zł na FV.`,
      });
    }
  }

  return { autoResolvedIndices };
}

export async function runAutonomousInvoiceArbiter(params: {
  result: KSeFMatchResult;
  deliveries: ReconciledDelivery[];
  policy?: BiuroMatchingPolicy;
  persistAliases?: boolean;
  allowLlmCall?: boolean;
}): Promise<ArbiterResolutionResult> {
  const {
    result,
    deliveries,
    policy = DEFAULT_BIURO_MATCHING_POLICY,
    persistAliases = true,
    allowLlmCall = true,
  } = params;

  const problemIndices: number[] = [];
  for (let i = 0; i < (result.item_matches || []).length; i++) {
    const m = result.item_matches[i];
    if (
      m.status === 'UNMATCHED' ||
      m.status === 'UNIT_MISMATCH' ||
      m.status === 'HITL_PRICE_ALERT' ||
      m.match_source === 'EMBEDDING_ONLY'
    ) {
      problemIndices.push(i);
    }
  }

  if (problemIndices.length === 0) {
    return { updatedResult: result, autoResolvedCount: 0, learnedAliases: [] };
  }

  const sanitizedNip = (result.vendor_nip || '').replace(/\D/g, '');
  const invSiteId = result.target_site_id || null;

  // Uwzględnij ilości już zarezerwowane w pamięci przez pozostałe (już spasowane) linie tej samej faktury!
  const inFlightUsedByKey = new Map<string, number>();
  for (const m of result.item_matches || []) {
    for (const md of m.matched_deliveries || []) {
      const key = `${md.reconciliation_id}#${md.lp}`;
      inFlightUsedByKey.set(key, (inFlightUsedByKey.get(key) || 0) + (md.quantity || 0));
    }
  }

  // Zbierz wolne pozycje z otwartych WZ tego dostawcy (ta sama budowa + inne budowy do wykrycia pomyłki)
  const candidates: ArbiterCandidateWzItem[] = [];
  for (const d of deliveries) {
    const dNip = (d.parties?.vendor?.nip || '').replace(/\D/g, '');
    if (sanitizedNip && dNip && dNip !== sanitizedNip) continue;
    const wzNo = d.metadata?.source_wz_id || d.reconciliation_id;
    const dSiteId = d.parties?.target_site_id || null;
    const dSiteName = d.parties?.target_site || 'Nie przypisano';
    const sameSite = invSiteId ? !dSiteId || dSiteId === invSiteId : !dSiteId;

    for (const it of d.items || []) {
      const baseRem = typeof it.remaining_quantity === 'number' ? it.remaining_quantity : it.raw.quantity;
      const inFlightUsed = inFlightUsedByKey.get(`${d.reconciliation_id}#${it.lp}`) || 0;
      const rem = baseRem - inFlightUsed;
      if (rem <= 0.001) continue;
      candidates.push({
        reconciliation_id: d.reconciliation_id,
        wz_number: wzNo,
        document_date: (d.metadata?.document_date || d.metadata?.created_at || '').slice(0, 10),
        site_id: dSiteId,
        site_name: dSiteName,
        same_site: sameSite,
        lp: it.lp,
        raw_name: it.raw.name,
        remaining_qty: rem,
        unit: it.raw.unit,
        unit_price_net: it.raw.unit_price_net,
      });
    }
  }

  const updatedMatches = result.item_matches.map(m => ({ ...m }));
  const learnedAliases: Array<{ wzName: string; invoiceName: string }> = [];
  let autoResolvedCount = 0;

  // KROK 1 (0 ms): Jednoznaczna matematyka rabatu całej faktury (np. "Ogrodnik" 15/17 zł -> 13.50/15.30 zł)
  const sameSiteCands = candidates.filter(c => c.same_site);
  const mathSolved = resolveUnambiguousDiscountMathPairs(
    { ...result, item_matches: updatedMatches },
    sameSiteCands,
    policy
  );

  for (const solved of mathSolved.autoResolvedIndices) {
    const prev = updatedMatches[solved.itemIndex];
    const variance = DeterministicMathEngine.calculatePriceVariance({
      priceWz: solved.cand.unit_price_net,
      priceKsef: prev.ksef_price_net,
    });
    updatedMatches[solved.itemIndex] = {
      ...prev,
      matched_reconciled_id: solved.cand.reconciliation_id,
      matched_lp: solved.cand.lp,
      matched_quantity_total: prev.ksef_quantity,
      missing_quantity: 0,
      matched_deliveries: [
        {
          reconciliation_id: solved.cand.reconciliation_id,
          wz_number: solved.cand.wz_number,
          lp: solved.cand.lp,
          quantity: prev.ksef_quantity,
          unit_price_net: solved.cand.unit_price_net,
          match_track: 'RAW',
        },
      ],
      match_track: 'RAW',
      match_source: 'AI_ARBITER',
      wz_price_net: solved.cand.unit_price_net,
      variance_pct: variance.variancePct,
      variance_amount: variance.varianceAmount,
      status: 'AUTO_APPROVED',
      alert_reason: solved.reason,
    };
    autoResolvedCount++;
    learnedAliases.push({ wzName: solved.cand.raw_name, invoiceName: prev.ksef_item_name });
  }

  // KROK 2: Pozostałe nierozwiązane pozycje -> wsadowy Arbiter AI (gemini-3.1-pro-preview na global)
  const remainingProblemIndices = updatedMatches
    .map((m, idx) => ({ m, idx }))
    .filter(
      ({ m }) =>
        m.status === 'UNMATCHED' ||
        m.status === 'UNIT_MISMATCH' ||
        m.status === 'HITL_PRICE_ALERT' ||
        m.match_source === 'EMBEDDING_ONLY'
    );

  const pendingDecisions: NonNullable<KSeFMatchResult['arbiter_diagnosis']>['pending_decisions'] = [];

  if (allowLlmCall && remainingProblemIndices.length > 0 && candidates.length > 0) {
    try {
      const needsBrandSearch = remainingProblemIndices.some(({ m }) =>
        hasSpecificBrandOrModel(m.ksef_item_name)
      );

      const prompt = `Jesteś Autonomicznym Arbitrem Rozliczeń Materiałowych w firmie budowlanej PESAM.
Analizujesz wyłącznie sporne lub niedopasowane pozycje faktury ${result.invoice_number} (dostawca: ${result.vendor_name || result.vendor_nip}, budowa faktury: ${result.target_site || 'nieprzypisana'}).

KONTEKST RABATÓW CAŁEJ FAKTURY:
- Mediana rabatu z pozostałych pozycji faktury: -${(result.invoice_discount_context?.median_discount_pct ?? 0).toFixed(1)}% (próbka: ${result.invoice_discount_context?.sample_count ?? 0} linii).

SPORNE POZYCJE FAKTURY DO ROZSTRZYGNIĘCIA:
${JSON.stringify(
  remainingProblemIndices.map(({ m, idx }) => ({
    item_index: idx,
    name: m.ksef_item_name,
    qty: m.ksef_quantity,
    unit: m.ksef_unit,
    price_net: m.ksef_price_net,
    current_status: m.status,
    current_reason: m.alert_reason,
  })),
  null,
  2
)}

DOSTĘPNE WOLNE POZYCJE Z WZ TEGO DOSTAWCY (same_site=true to ta sama budowa; same_site=false to inna budowa):
${JSON.stringify(candidates.slice(0, 60), null, 2)}

ŻELAZNE ZASADY DECYZYJNE:
1. NIGDY nie ustawiaj auto_approve=true jeśli cena na FV jest wyższa niż cena na WZ choćby o +0.01 zł! Wtedy zwróć issue_kind="PRICE_INCREASE" i auto_approve=false.
2. NIGDY nie ustawiaj auto_approve=true jeśli pasująca WZ jest na INNEJ budowie (same_site=false) — zwróć issue_kind="WRONG_SITE_WZ" i wskaż suggested_wz_id oraz suggested_site_name.
3. Jeśli dopasowanie nazwy bez EAN jest semantycznie jednoznaczne (np. "paca pcv" <-> "paca stalco", "kołek rozp. 100" <-> "Fischer SX 10x100"), ilości się zgadzają, same_site=true ORAZ FV <= WZ w spójnym rabacie faktury (bez remisu z drugą taką samą pozycją) -> ustaw auto_approve=true, confidence >= 0.90 i podaj matched_wz_id + matched_lp.
4. Jeśli jest prawdziwy remis (np. dwie pozycje o różnych cenach i brak jednoznacznego rabatu) albo anomalia opakowania -> auto_approve=false i zwięzłe explanation_pl dla Moniki.`;

      const response = await generateContentWithRetry(
        ai,
        {
          model: AI_MODELS.PRO_ARBITER,
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          config: {
            temperature: 0.1,
            ...(needsBrandSearch ? { tools: [{ googleSearch: {} }] } : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary_pl: { type: Type.STRING },
                decisions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      item_index: { type: Type.INTEGER },
                      auto_approve: { type: Type.BOOLEAN },
                      confidence: { type: Type.NUMBER },
                      issue_kind: {
                        type: Type.STRING,
                        description:
                          'PRICE_INCREASE | DISCOUNT_ANOMALY | TIE_AMBIGUOUS | WRONG_SITE_WZ | UNMATCHED | UNIT_CONVERSION',
                      },
                      matched_wz_id: { type: Type.STRING, nullable: true },
                      matched_lp: { type: Type.INTEGER, nullable: true },
                      explanation_pl: { type: Type.STRING },
                    },
                    required: ['item_index', 'auto_approve', 'confidence', 'issue_kind', 'explanation_pl'],
                  },
                },
              },
              required: ['summary_pl', 'decisions'],
            },
          },
        },
        {
          label: `InvoiceArbiter:${result.invoice_number}`,
          fallbackModels: [AI_MODELS.PRO_FALLBACK, AI_MODELS.VISION_FALLBACK],
        }
      );

      const parsed = JSON.parse(response.text || '{}') as {
        summary_pl?: string;
        decisions?: Array<{
          item_index: number;
          auto_approve: boolean;
          confidence: number;
          issue_kind:
            | 'PRICE_INCREASE'
            | 'DISCOUNT_ANOMALY'
            | 'TIE_AMBIGUOUS'
            | 'WRONG_SITE_WZ'
            | 'UNMATCHED'
            | 'UNIT_CONVERSION';
          matched_wz_id?: string | null;
          matched_lp?: number | null;
          explanation_pl: string;
        }>;
      };

      const candByKey = new Map(candidates.map(c => [`${c.reconciliation_id}#${c.lp}`, c]));

      for (const dec of parsed.decisions || []) {
        const item = updatedMatches[dec.item_index];
        if (!item) continue;

        const chosenCand =
          dec.matched_wz_id && typeof dec.matched_lp === 'number'
            ? candByKey.get(`${dec.matched_wz_id}#${dec.matched_lp}`)
            : undefined;

        // Twarda weryfikacja bezpieczeństwa po stronie kodu (AI nie może obejść zasady +0.01 zł ani izolacji budów!)
        const canSafelyAutoApprove =
          dec.auto_approve &&
          dec.confidence >= 0.9 &&
          Boolean(chosenCand) &&
          chosenCand!.same_site &&
          item.ksef_price_net <= chosenCand!.unit_price_net + 0.004 &&
          Math.abs(chosenCand!.remaining_qty - item.ksef_quantity) <= 0.01;

        if (canSafelyAutoApprove && chosenCand) {
          const variance = DeterministicMathEngine.calculatePriceVariance({
            priceWz: chosenCand.unit_price_net,
            priceKsef: item.ksef_price_net,
          });
          updatedMatches[dec.item_index] = {
            ...item,
            matched_reconciled_id: chosenCand.reconciliation_id,
            matched_lp: chosenCand.lp,
            matched_quantity_total: item.ksef_quantity,
            missing_quantity: 0,
            matched_deliveries: [
              {
                reconciliation_id: chosenCand.reconciliation_id,
                wz_number: chosenCand.wz_number,
                lp: chosenCand.lp,
                quantity: item.ksef_quantity,
                unit_price_net: chosenCand.unit_price_net,
                match_track: 'RAW',
              },
            ],
            match_track: 'RAW',
            match_source: 'AI_ARBITER',
            wz_price_net: chosenCand.unit_price_net,
            variance_pct: variance.variancePct,
            variance_amount: variance.varianceAmount,
            status: 'AUTO_APPROVED',
            alert_reason: `✅ Arbiter AI: ${dec.explanation_pl}`,
          };
          autoResolvedCount++;
          learnedAliases.push({ wzName: chosenCand.raw_name, invoiceName: item.ksef_item_name });
        } else {
          pendingDecisions.push({
            item_index: dec.item_index,
            invoice_item_name: item.ksef_item_name,
            issue_kind: dec.issue_kind || 'UNMATCHED',
            explanation_pl: dec.explanation_pl,
            suggested_wz_id: chosenCand?.reconciliation_id || dec.matched_wz_id || null,
            suggested_wz_number: chosenCand?.wz_number || null,
            suggested_wz_item_name: chosenCand?.raw_name || null,
            suggested_site_id: chosenCand?.site_id || null,
            suggested_site_name: chosenCand?.site_name || null,
            confidence: dec.confidence,
          });
        }
      }

      // Zapisz wyuczone aliasy w vendor_catalogs/{nip}/items
      if (persistAliases && sanitizedNip && learnedAliases.length > 0) {
        const { VendorMemoryAgent } = await import('./vendor-memory.agent');
        for (const pair of learnedAliases) {
          const wzKey = VendorMemoryAgent.cleanKey(pair.wzName);
          const invKey = VendorMemoryAgent.cleanKey(pair.invoiceName);
          if (!wzKey || !invKey || wzKey === invKey) continue;
          await VendorMemoryAgent.saveLearnedRule(
            {
              vendor_nip: sanitizedNip,
              vendor_raw_name: pair.wzName,
              clean_lookup_key: wzKey,
              aliases: [pair.invoiceName],
              alias_keys: [invKey],
              vendor_invoiced_unit: 'szt',
              canonical_product_id: `MAT-ARBITER-${wzKey.slice(0, 20)}`,
              canonical_name: pair.wzName,
              pesam_accounting_unit: 'szt',
              conversion_rule: {
                multiplier: 1,
                formula: '1:1 (Alias wyuczony przez Arbitra AI)',
                operation: 'STATIC',
              },
              confidence_score: 0.95,
              learned_source: 'AUTO_GEOMETRY_DISCOVERY',
              usage_count: 1,
              last_used_at: new Date().toISOString(),
            },
            result.vendor_name
          ).catch(() => {});
        }
      }

      // Przelicz status końcowy faktury po decyzjach Arbitra
      const hasAnyAlert = updatedMatches.some(m => m.status === 'HITL_PRICE_ALERT');
      const hasAnyUnmatched = updatedMatches.some(
        m => m.status === 'UNMATCHED' || m.status === 'PARTIAL_MATCH' || m.status === 'UNIT_MISMATCH'
      );
      const matchedNet = DeterministicMathEngine.roundCurrency(
        updatedMatches
          .filter(m => m.matched_quantity_total > 0)
          .reduce((s, m) => s + m.matched_quantity_total * m.ksef_price_net, 0)
      );

      let nextOverallStatus = result.overall_status;
      if (autoResolvedCount > 0) {
        if (hasAnyAlert) nextOverallStatus = 'PRICE_DISCREPANCY';
        else if (hasAnyUnmatched) nextOverallStatus = 'PARTIAL_MATCH';
        else nextOverallStatus = 'FULLY_MATCHED';
      }

      const updatedFoundWz = Array.from(
        new Set([
          ...(result.found_wz_numbers || []),
          ...updatedMatches.flatMap(m => (m.matched_deliveries || []).map(md => md.wz_number)).filter(Boolean),
        ])
      );

      return {
        updatedResult: {
          ...result,
          found_wz_numbers: updatedFoundWz,
          item_matches: updatedMatches,
          total_net_wz_matched: autoResolvedCount > 0 ? matchedNet : result.total_net_wz_matched,
          overall_status: nextOverallStatus,
          arbiter_diagnosis: {
            ran_at: new Date().toISOString(),
            summary_pl:
              parsed.summary_pl ||
              `Arbiter AI rozstrzygnął automatycznie ${autoResolvedCount} poz., do decyzji pozostało ${pendingDecisions.length}.`,
            auto_resolved_count: autoResolvedCount,
            pending_decisions: pendingDecisions,
          },
        },
        autoResolvedCount,
        learnedAliases,
      };
    } catch (err) {
      console.warn('[InvoiceArbiterAgent] Błąd wywołania AI Arbitra (zachowuję wynik deterministyczny):', err);
    }
  }

  // Deterministyczna diagnoza pomocnicza dla Messengera Decyzji (np. gdy LLM wyłączony lub niedostępny)
  if (pendingDecisions.length === 0 && remainingProblemIndices.length > 0) {
    for (const { m, idx } of remainingProblemIndices) {
      if (m.status === 'HITL_PRICE_ALERT') {
        const isDiscAnomaly = Boolean(m.discount_anomaly);
        pendingDecisions.push({
          item_index: idx,
          invoice_item_name: m.ksef_item_name,
          issue_kind: isDiscAnomaly ? 'DISCOUNT_ANOMALY' : 'PRICE_INCREASE',
          explanation_pl:
            m.alert_reason ||
            (isDiscAnomaly
              ? 'Anomalia rabatowa względem pozostałych pozycji faktury (sprawdź przelicznik opakowania).'
              : 'Cena na fakturze jest wyższa niż cena na WZ (wymagana decyzja).'),
          suggested_wz_id: m.matched_reconciled_id || null,
          suggested_wz_number: m.matched_deliveries?.[0]?.wz_number || null,
          confidence: 1,
        });
      } else if (m.status === 'UNMATCHED') {
        const crossSiteMatch = candidates.find(
          c =>
            !c.same_site &&
            Boolean(c.site_id) &&
            Math.abs(c.remaining_qty - m.ksef_quantity) <= 0.01 &&
            Math.abs(c.unit_price_net - m.ksef_price_net) <= 0.02
        );
        if (crossSiteMatch) {
          pendingDecisions.push({
            item_index: idx,
            invoice_item_name: m.ksef_item_name,
            issue_kind: 'WRONG_SITE_WZ',
            explanation_pl: !invSiteId
              ? `Faktura nie ma budowy w opisie KSeF, ale pasująca WZ (${crossSiteMatch.wz_number}) czeka na budowie ${crossSiteMatch.site_name}.`
              : `Pasująca pozycja znajduje się na WZ ${crossSiteMatch.wz_number} przypisanej do budowy ${crossSiteMatch.site_name}.`,
            suggested_wz_id: crossSiteMatch.reconciliation_id,
            suggested_wz_number: crossSiteMatch.wz_number,
            suggested_wz_item_name: crossSiteMatch.raw_name,
            suggested_site_id: crossSiteMatch.site_id,
            suggested_site_name: crossSiteMatch.site_name,
            confidence: 0.96,
          });
        }
      }
    }
  }

  // Jeśli Krok 1 (matematyka rabatu) rozwiązał pozycje lub wygenerowano diagnozę dla Moniki, zaktualizuj wynik
  if (autoResolvedCount > 0 || pendingDecisions.length > 0) {
    const hasAnyAlert = updatedMatches.some(m => m.status === 'HITL_PRICE_ALERT');
    const hasAnyUnmatched = updatedMatches.some(
      m => m.status === 'UNMATCHED' || m.status === 'PARTIAL_MATCH' || m.status === 'UNIT_MISMATCH'
    );
    const matchedNet = DeterministicMathEngine.roundCurrency(
      updatedMatches
        .filter(m => m.matched_quantity_total > 0)
        .reduce((s, m) => s + m.matched_quantity_total * m.ksef_price_net, 0)
    );
    const updatedFoundWz = Array.from(
      new Set([
        ...(result.found_wz_numbers || []),
        ...updatedMatches.flatMap(m => (m.matched_deliveries || []).map(md => md.wz_number)).filter(Boolean),
      ])
    );
    return {
      updatedResult: {
        ...result,
        found_wz_numbers: updatedFoundWz,
        item_matches: updatedMatches,
        total_net_wz_matched: autoResolvedCount > 0 ? matchedNet : result.total_net_wz_matched,
        overall_status:
          autoResolvedCount > 0
            ? hasAnyAlert
              ? 'PRICE_DISCREPANCY'
              : hasAnyUnmatched
              ? 'PARTIAL_MATCH'
              : 'FULLY_MATCHED'
            : result.overall_status,
        arbiter_diagnosis: {
          ran_at: new Date().toISOString(),
          summary_pl:
            autoResolvedCount > 0
              ? `Arbiter rozstrzygnął automatycznie ${autoResolvedCount} poz. z matematyki rabatu całej faktury.`
              : `Arbiter przygotował ${pendingDecisions.length} podpowiedzi do decyzji Moniki.`,
          auto_resolved_count: autoResolvedCount,
          pending_decisions: pendingDecisions,
        },
      },
      autoResolvedCount,
      learnedAliases,
    };
  }

  return { updatedResult: result, autoResolvedCount: 0, learnedAliases: [] };
}
