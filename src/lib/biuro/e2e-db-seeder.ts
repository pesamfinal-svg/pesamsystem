// src/lib/biuro/e2e-db-seeder.ts
//
// Szybki (bez OCR / bez czekania na PDF), deterministyczny generator pakietu E2E do Firestore
// z wbudowaną Wyrocznią (Expected vs Actual).
// Uruchamia PRAWDZIWE silniki produkcyjne (matchSiteFromHint, findBestDriverNoteForWz,
// KSeFReconciler.reconcileWithTier2Fallback, applyInvoiceAllocationsToDeliveries,
// calculateSiteBiuroCostLedger, buildOrderComplianceReport) i zapisuje wynik w Firestore
// pod flagą `is_e2e_test_seed: true` (możliwe bezpieczne usunięcie 1 kliknięciem).

import { Type } from '@google/genai';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import { adminDb } from '@/lib/firebase/admin';
import { getPreviousYearMonth, getTodayWarsaw, getYearMonth } from '@/lib/biuro/date-utils';
import { matchSiteFromHint, type SiteRecord } from '@/lib/biuro/site-matcher';
import { loadSiteAliases } from '@/lib/biuro/site-aliases';
import { findBestDriverNoteForWz } from '@/lib/biuro/normalization/driver-note-matcher';
import {
  KSeFReconciler,
  type DriverNoteCandidate,
  type KSeFInvoiceInput,
} from '@/lib/biuro/normalization/ksef-reconciler';
import { runAutonomousInvoiceArbiter } from '@/lib/biuro/normalization/invoice-arbiter.agent';
import { buildInvoiceDocId } from '@/lib/biuro/normalization/invoice-id';
import {
  applyInvoiceAllocationsToDeliveries,
  resolveInvoiceSiteForAllocation,
} from '@/lib/biuro/normalization/delivery-allocations';
import {
  calculateSiteBiuroCostLedger,
  getDeliveryRemainingNet,
} from '@/lib/biuro/site-cost-ledger';
import { buildOrderComplianceReport, type SystemOrderRecord } from '@/lib/biuro/order-compliance';
import { DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import type { KSeFMatchResult, ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';

export interface E2eScenarioAssertion {
  id: string;
  title: string;
  scenarioCategory: string;
  expected: string;
  actual: string;
  passed: boolean;
}

export interface E2eSeedRunSummary {
  batchId: string;
  monthKey: string;
  prevMonthKey: string;
  mode: 'DETERMINISTIC' | 'AI_GEMINI';
  aiThemeSummary?: string;
  createdCounts: {
    sites: number;
    orders: number;
    driverNotes: number;
    deliveries: number;
    invoices: number;
    expenses: number;
  };
  passedCount: number;
  failedCount: number;
  assertions: E2eScenarioAssertion[];
}

export interface E2eSeedOptions {
  monthKey?: string;
  mode?: 'DETERMINISTIC' | 'AI_GEMINI';
  customPrompt?: string;
}

interface AiGeneratedThemeContent {
  themeSummary: string;
  s1Vendor: string;
  s1Item1Wz: string;
  s1Item1Fv: string;
  s1Item2Wz: string;
  s1Item2Fv: string;
  s1DriverNoteText: string;
  s2Vendor: string;
  s2ItemWz: string;
  s2ItemFv: string;
  s2SideItem: string;
  s3Vendor: string;
  s3ItemWz: string;
  s3ItemFv: string;
  s4Item1: string;
  s4Item2: string;
  s4RepairItem: string;
  s4RepairAsset: string;
  s4DriverNoteText: string;
  s5Vendor: string;
  s5Item: string;
  s6Vendor: string;
  s6Item: string;
  s7Vendor: string;
  s7Item: string;
  s8Vendor: string;
  s8ServiceName: string;
  s9ReceiptApprovedTitle: string;
  s9ReceiptPendingTitle: string;
  s10PhoneItem: string;
}

const ai = getVertexAiClient();

async function generateRealisticAiContent(customPrompt?: string): Promise<AiGeneratedThemeContent | null> {
  try {
    // Pobierz opcjonalną małą próbkę z istniejącej bazy (jeśli są już prawdziwe dokumenty)
    const [delSnap, notesSnap] = await Promise.all([
      adminDb.collection('reconciled_deliveries').limit(15).get().catch(() => null),
      adminDb.collection('driver_wz_notes').limit(10).get().catch(() => null),
    ]);

    const realItems: string[] = [];
    for (const d of delSnap?.docs || []) {
      const data = d.data() as ReconciledDelivery & { is_e2e_test_seed?: boolean };
      if (data.is_e2e_test_seed) continue;
      for (const it of data.items || []) {
        if (it.raw?.name && realItems.length < 15) realItems.push(it.raw.name);
      }
    }
    const realNotes: string[] = [];
    for (const n of notesSnap?.docs || []) {
      const data = n.data() as { raw_text?: string; is_e2e_test_seed?: boolean };
      if (data.is_e2e_test_seed) continue;
      if (data.raw_text && realNotes.length < 5) realNotes.push(data.raw_text.slice(0, 120));
    }

    const prompt = `Jesteś generatorem realistycznych danych testowych dla polskiej firmy budowlano-remontowej PESAM (hurtownie budowlane typu CMB, Ogrodnik, PSB Mrówka, Castorama, składy stali/betonu/chemii budowlanej).
Wygeneruj ŚWIEŻY, zróżnicowany zestaw realistycznych polskich nazw hurtowni, towarów budowlanych i potocznych meldunków kierowców.
WAŻNE ZASADY REALIZMU (żeby testy faktycznie sprawdzały matcher, ale nie były „z dupy”):
- Dla par WZ ↔ FV (s1Item1Wz/s1Item1Fv, s2ItemWz/s2ItemFv, s3ItemWz/s3ItemFv): używaj tego samego towaru z realistyczną drobną różnicą zapisu ERP (np. WZ: "Klej elastyczny Atlas Geoflex 25kg", FV: "ATLAS GEOFLEX KLEJ ŻELOWY 25KG" — ta sama rzecz, inne słowa/wielkość liter).
- s3ItemWz i s3ItemFv muszą być materiałem sprzedawanym w rolkach na WZ i w m2 na FV (np. papa termozgrzewalna, membrana dachowa, folia kubełkowa lub siatka elewacyjna).
- s4DriverNoteText musi być potocznym polskim zgłoszeniem kierowcy po zakupie bez WZ ("faktura poszła na KSeF") wymieniającym w treści s4Item1, s4Item2 i s4RepairItem do naprawy s4RepairAsset.
- s4RepairItem musi być realistyczną częścią zamienną (np. pasek klinowy, filtr powietrza, świeca zapłonowa, łożysko, wąż hydrauliczny).
${realItems.length > 0 ? `\nPrzykładowy styl prawdziwych pozycji z bazy PESAM:\n- ${realItems.join('\n- ')}` : ''}
${realNotes.length > 0 ? `\nPrzykładowy styl prawdziwych meldunków kierowców:\n- ${realNotes.join('\n- ')}` : ''}
${customPrompt?.trim() ? `\nDodatkowe wytyczne użytkownika:\n${customPrompt.trim()}` : ''}`;

    const res = await generateContentWithRetry(
      ai,
      {
        model: AI_MODELS.VISION_PRIMARY,
        contents: prompt,
        config: {
          temperature: 0.9,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              themeSummary: { type: Type.STRING },
              s1Vendor: { type: Type.STRING },
              s1Item1Wz: { type: Type.STRING },
              s1Item1Fv: { type: Type.STRING },
              s1Item2Wz: { type: Type.STRING },
              s1Item2Fv: { type: Type.STRING },
              s1DriverNoteText: { type: Type.STRING },
              s2Vendor: { type: Type.STRING },
              s2ItemWz: { type: Type.STRING },
              s2ItemFv: { type: Type.STRING },
              s2SideItem: { type: Type.STRING },
              s3Vendor: { type: Type.STRING },
              s3ItemWz: { type: Type.STRING },
              s3ItemFv: { type: Type.STRING },
              s4Item1: { type: Type.STRING },
              s4Item2: { type: Type.STRING },
              s4RepairItem: { type: Type.STRING },
              s4RepairAsset: { type: Type.STRING },
              s4DriverNoteText: { type: Type.STRING },
              s5Vendor: { type: Type.STRING },
              s5Item: { type: Type.STRING },
              s6Vendor: { type: Type.STRING },
              s6Item: { type: Type.STRING },
              s7Vendor: { type: Type.STRING },
              s7Item: { type: Type.STRING },
              s8Vendor: { type: Type.STRING },
              s8ServiceName: { type: Type.STRING },
              s9ReceiptApprovedTitle: { type: Type.STRING },
              s9ReceiptPendingTitle: { type: Type.STRING },
              s10PhoneItem: { type: Type.STRING },
            },
            required: [
              'themeSummary',
              's1Vendor',
              's1Item1Wz',
              's1Item1Fv',
              's1Item2Wz',
              's1Item2Fv',
              's1DriverNoteText',
              's2Vendor',
              's2ItemWz',
              's2ItemFv',
              's2SideItem',
              's3Vendor',
              's3ItemWz',
              's3ItemFv',
              's4Item1',
              's4Item2',
              's4RepairItem',
              's4RepairAsset',
              's4DriverNoteText',
              's5Vendor',
              's5Item',
              's6Vendor',
              's6Item',
              's7Vendor',
              's7Item',
              's8Vendor',
              's8ServiceName',
              's9ReceiptApprovedTitle',
              's9ReceiptPendingTitle',
              's10PhoneItem',
            ],
          },
        },
      },
      {
        label: 'E2eSeederTheme',
        fallbackModels: [AI_MODELS.VISION_FALLBACK],
      }
    );

    const text = res.text?.trim();
    if (!text) return null;
    return JSON.parse(text) as AiGeneratedThemeContent;
  } catch (err) {
    console.warn('[e2e-db-seeder] Fallback do pakietu deterministycznego (błąd Gemini):', err);
    return null;
  }
}

const E2E_COLLECTIONS = [
  'reconciled_invoices',
  'reconciled_deliveries',
  'driver_wz_notes',
  'site_expenses',
  'orders',
  'sites',
] as const;

export async function clearE2eSeedData(): Promise<Record<string, number>> {
  const deletedCounts: Record<string, number> = {};
  for (const col of E2E_COLLECTIONS) {
    const snap = await adminDb.collection(col).where('is_e2e_test_seed', '==', true).get();
    deletedCounts[col] = snap.size;
    if (snap.size > 0) {
      const batch = adminDb.batch();
      for (const d of snap.docs) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
  }
  return deletedCounts;
}

export async function runE2eSeedAndVerify(
  targetMonthOrOpts?: string | E2eSeedOptions
): Promise<E2eSeedRunSummary> {
  // Najpierw wyczyść poprzedni pakiet testowy E2E, żeby testy były w 100% powtarzalne
  await clearE2eSeedData();

  const opts: E2eSeedOptions =
    typeof targetMonthOrOpts === 'string'
      ? { monthKey: targetMonthOrOpts, mode: 'DETERMINISTIC' }
      : targetMonthOrOpts || {};

  const requestedMode = opts.mode || 'DETERMINISTIC';
  const aiContent =
    requestedMode === 'AI_GEMINI'
      ? await generateRealisticAiContent(opts.customPrompt)
      : null;
  const effectiveMode: 'DETERMINISTIC' | 'AI_GEMINI' = aiContent ? 'AI_GEMINI' : 'DETERMINISTIC';

  const c: AiGeneratedThemeContent = aiContent || {
    themeSummary: 'Pakiet bazowy PESAM (deterministyczny)',
    s1Vendor: 'Hurtownia Alfa-Bud Sp. z o.o.',
    s1Item1Wz: 'Cement portlandzki 25kg',
    s1Item1Fv: 'Cement portlandzki 25kg',
    s1Item2Wz: 'Płyta GK zwykła 12.5mm',
    s1Item2Fv: 'Płyta GK zwykła 12.5mm',
    s1DriverNoteText: 'Odebrałem 40 worków cementu 25kg z Alfa-Bud na Alfa Szpital Dębica, WZ/E2E/101',
    s2Vendor: 'Ogrodnik Mix Sp. j.',
    s2ItemWz: 'Wełna mineralna 15cm',
    s2ItemFv: 'Wełna mineralna 15cm',
    s2SideItem: 'Taśma maskująca 25mm',
    s3Vendor: 'Dach-System Sp. z o.o.',
    s3ItemWz: 'Papa podkładowa Nexler PYE G200 (rolka 7.5m2)',
    s3ItemFv: 'Papa podkładowa Nexler PYE G200',
    s4Item1: 'Akryl biały 280ml',
    s4Item2: 'Szpachelki do silikonu',
    s4RepairItem: 'Pasek klinowy AVX 13x950',
    s4RepairAsset: 'Zagęszczarka Wacker DPU',
    s4DriverNoteText:
      'Kupiłem w Ogrodnik Mix akryl biały, szpachelki do silikonu i pasek klinowy do zagęszczarki, bez WZ — faktura poszła na KSeF',
    s5Vendor: 'Stal-Hurt Sp. z o.o.',
    s5Item: 'Pręt żebrowany fi 12',
    s6Vendor: 'Beton-Trans Sp. z o.o.',
    s6Item: 'Beton towarowy C25/30',
    s7Vendor: 'Chemia-Bud Sp. z o.o.',
    s7Item: 'Grunt głęboko penetrujący 10L',
    s8Vendor: 'Kop-Bud Usługi Ziemne',
    s8ServiceName: 'Wynajem koparko-ładowarki z operatorem (20 rbh)',
    s9ReceiptApprovedTitle: '[TEST] Wiertła SDS + kołki rozporowe',
    s9ReceiptPendingTitle: '[TEST] Rękawice robocze i tarcze (czeka na akceptację)',
    s10PhoneItem: 'Styropian fasadowy EPS 70 15cm',
  };

  const monthKey =
    opts.monthKey && /^\d{4}-\d{2}$/.test(opts.monthKey)
      ? opts.monthKey
      : getYearMonth(getTodayWarsaw());
  const prevMonthKey = getPreviousYearMonth(monthKey);
  const batchId = `E2E-${monthKey}-${Date.now()}`;
  const nowIso = new Date().toISOString();

  // ── 1. Budowy testowe (nie mieszają się z prawdziwymi budowami produkcyjnymi) ──
  const siteAlfa: { id: string; name: string; location: string; is_e2e_test_seed: boolean; test_seed_batch_id: string } = {
    id: 'e2e_site_alfa_debica',
    name: '[TEST] Alfa Szpital Dębica',
    location: 'Dębica',
    is_e2e_test_seed: true,
    test_seed_batch_id: batchId,
  };
  const siteBeta: { id: string; name: string; location: string; is_e2e_test_seed: boolean; test_seed_batch_id: string } = {
    id: 'e2e_site_beta_tuchow',
    name: '[TEST] Beta Dom Kultury Tuchów',
    location: 'Tuchów',
    is_e2e_test_seed: true,
    test_seed_batch_id: batchId,
  };

  await Promise.all([
    adminDb.collection('sites').doc(siteAlfa.id).set(siteAlfa),
    adminDb.collection('sites').doc(siteBeta.id).set(siteBeta),
  ]);

  const existingSitesSnap = await adminDb.collection('sites').get();
  const allSites: SiteRecord[] = existingSitesSnap.docs.map(d => ({
    id: d.id,
    ...(d.data() as Omit<SiteRecord, 'id'>),
  }));
  const siteAliases = await loadSiteAliases();

  // ── 2. Zamówienia kierowników w sklepie (`orders`) dla zakładki Zamówienia vs Zakupy ──
  const order1: SystemOrderRecord & Record<string, unknown> = {
    id: 'E2E-ZAM-01',
    orderId: 'E2E-ZAM-01',
    siteId: siteAlfa.id,
    siteName: siteAlfa.name,
    orderedBy: 'mgr-1',
    orderedByName: 'Kierownik Piotr',
    status: 'ZREALIZOWANE',
    notes: 'Cement i płyty GK na parter',
    createdAt: `${monthKey}-04T07:30:00Z`,
    items: [
      { name: c.s1Item1Wz, quantity: 40, section: 'MATERIAŁY DODATKOWE' },
      { name: c.s1Item2Wz, quantity: 30, section: 'MATERIAŁY DODATKOWE' },
      { name: c.s3ItemFv, quantity: 10, section: 'MATERIAŁY DODATKOWE' },
    ],
    is_e2e_test_seed: true,
    test_seed_batch_id: batchId,
  };
  await adminDb.collection('orders').doc(order1.id).set(order1);

  // ── 3. Meldunki kierowców (`driver_wz_notes`) — zarówno WZ jak i DIRECT_KSEF ("jak na paragon, bez WZ") ──
  const rawDriverNotes: Array<DriverNoteCandidate & Record<string, unknown>> = [
    {
      id: 'e2e_note_wz_101',
      driver_name: 'Tomasz Zieliński',
      event_date: `${monthKey}-05`,
      created_at_iso: `${monthKey}-05T09:15:00Z`,
      site_id: siteAlfa.id,
      site_hint: siteAlfa.name,
      vendor_hint: c.s1Vendor,
      vendor_nip_hint: '8720001101',
      purchase_mode: 'WZ_DELIVERY',
      wz_ref: 'WZ/E2E/101',
      declared_line_count: 1,
      raw_text: c.s1DriverNoteText,
      items: [{ name: c.s1Item1Wz, quantity: 40, unit: 'szt' }],
      matched_document_no: null,
      is_e2e_test_seed: true,
      test_seed_batch_id: batchId,
    },
    {
      id: 'e2e_note_direct_ksef_nov6',
      driver_name: 'Marek Nowak',
      event_date: `${monthKey}-06`,
      created_at_iso: `${monthKey}-06T11:20:00Z`,
      site_id: siteAlfa.id,
      site_hint: siteAlfa.name,
      vendor_hint: c.s2Vendor,
      vendor_nip_hint: '8720002202',
      purchase_mode: 'DIRECT_KSEF',
      wz_ref: 'DIRECT_KSEF',
      declared_line_count: 3,
      raw_text: c.s4DriverNoteText,
      items: [
        { name: c.s4Item1, quantity: 2, unit: 'szt' },
        { name: c.s4Item2, quantity: 1, unit: 'kpl' },
        { name: c.s4RepairItem, quantity: 1, unit: 'szt' },
      ],
      is_repair_expense: true,
      matched_document_no: null,
      is_e2e_test_seed: true,
      test_seed_batch_id: batchId,
    },
    {
      id: 'e2e_note_unmatched_waiting',
      driver_name: 'Marek Nowak',
      event_date: `${monthKey}-08`,
      created_at_iso: `${monthKey}-08T14:00:00Z`,
      site_id: siteAlfa.id,
      site_hint: siteAlfa.name,
      vendor_hint: 'Sklep Metalowy Śrubex',
      vendor_nip_hint: '8729904404',
      purchase_mode: 'DIRECT_KSEF',
      wz_ref: 'DIRECT_KSEF',
      raw_text: 'Kupiłem tarcze do cięcia betonu 230mm, faktura poszła na KSeF (jeszcze nie przyszła z KSeF)',
      items: [{ name: 'Tarcza diamentowa 230mm', quantity: 3, unit: 'szt' }],
      matched_document_no: null,
      is_e2e_test_seed: true,
      test_seed_batch_id: batchId,
    },
    {
      id: 'e2e_note_wz_1401',
      driver_name: 'Jan Kowalski',
      event_date: `${monthKey}-18`,
      created_at_iso: `${monthKey}-18T08:40:00Z`,
      site_id: siteBeta.id,
      site_hint: siteBeta.name,
      vendor_hint: 'Sanit-Instal Test Sp. z o.o.',
      vendor_nip_hint: '8720014141',
      purchase_mode: 'WZ_DELIVERY',
      wz_ref: 'WZ/E2E/1401',
      declared_line_count: 2,
      raw_text: 'Odebrałem rury kanalizacyjne PVC 110 (15 szt) i kolana 110 (10 szt) z Sanit-Instal na Beta Tuchów, WZ/E2E/1401',
      items: [
        { name: 'Rura kanalizacyjna PVC fi 110 2m', quantity: 15, unit: 'szt' },
        { name: 'Kolano kanalizacyjne PVC fi 110', quantity: 10, unit: 'szt' },
      ],
      matched_document_no: null,
      is_e2e_test_seed: true,
      test_seed_batch_id: batchId,
    },
  ];

  await Promise.all(
    rawDriverNotes.map(n => adminDb.collection('driver_wz_notes').doc(n.id).set(n))
  );

  // ── 4. Dokumenty WZ (`reconciled_deliveries`) z rozpoznaniem budowy przez prawdziwy `matchSiteFromHint` ──
  const buildSeededWz = (params: {
    recId: string;
    wzNo: string;
    date: string;
    vendorNip: string;
    vendorName: string;
    rawSiteHint: string;
    driverName?: string;
    items: Array<{
      name: string;
      qty: number;
      unit: string;
      price: number;
      normName?: string;
      normQty?: number;
      normUnit?: 'szt' | 'm2' | 'kg' | 'mb' | 'm3';
      multiplier?: number;
    }>;
  }): ReconciledDelivery & Record<string, unknown> => {
    const siteRes = matchSiteFromHint(params.rawSiteHint, allSites, siteAliases);
    const totalNet = Math.round(
      params.items.reduce((acc, it) => acc + it.qty * it.price, 0) * 100
    ) / 100;

    const bestNote = findBestDriverNoteForWz({
      wzNumber: params.wzNo,
      documentDate: params.date,
      createdAt: `${params.date}T10:00:00Z`,
      vendorName: params.vendorName,
      vendorNip: params.vendorNip,
      targetSiteId: siteRes.matchedSiteId,
      targetSiteName: siteRes.matchedSiteName || params.rawSiteHint,
      siteMatchStatus: siteRes.status,
      siteCandidates: siteRes.candidates,
      items: params.items.map((it, idx) => ({
        lp: idx + 1,
        name: it.name,
        quantity: it.qty,
        unit: it.unit,
        total_net: Math.round(it.qty * it.price * 100) / 100,
      })),
      driverNotes: rawDriverNotes,
      policy: DEFAULT_BIURO_MATCHING_POLICY,
      activeSites: allSites,
      siteAliases,
    });

    if (bestNote?.note.id) {
      bestNote.note.matched_document_no = params.wzNo;
    }

    return {
      reconciliation_id: params.recId,
      metadata: {
        created_at: `${params.date}T10:00:00Z`,
        status: 'AUTO_RECONCILED',
        confidence_score: 99,
        source_wz_id: params.wzNo,
        document_category: 'MATERIAL_PURCHASE',
        document_date: params.date,
      },
      parties: {
        vendor: { nip: params.vendorNip, name: params.vendorName },
        buyer: { nip: '8722223344', name: 'PESAM Sp. z o.o.' },
        target_site: siteRes.matchedSiteName || 'Nie przypisano',
        target_site_id: siteRes.matchedSiteId,
        raw_site_hint: params.rawSiteHint,
        site_match_status: siteRes.status,
        site_candidates: siteRes.candidates,
        site_resolution_source: 'DOCUMENT',
        site_match_confidence: siteRes.confidence ?? 100,
        site_match_method: siteRes.match_method ?? 'EXACT',
      },
      driver_audit: bestNote
        ? bestNote.verification
        : {
          verification_method: params.driverName ? 'DRIVER_APP_PHOTO_CONFIRMED' : 'NONE',
          is_physically_confirmed: Boolean(params.driverName),
          driver_name: params.driverName,
        },
      items: params.items.map((it, idx) => {
        const mult = it.multiplier ?? 1;
        const normQty = it.normQty ?? Math.round(it.qty * mult * 1000) / 1000;
        const lineNet = Math.round(it.qty * it.price * 100) / 100;
        const normPrice = normQty > 0 ? Math.round((lineNet / normQty) * 100) / 100 : it.price;
        return {
          lp: idx + 1,
          canonical_id: `e2e-mat-${idx + 1}`,
          raw: {
            name: it.name,
            quantity: it.qty,
            unit: it.unit,
            unit_price_net: it.price,
            total_net: lineNet,
            vat_rate: 23,
          },
          normalized: {
            standard_name: it.normName || it.name,
            quantity: normQty,
            unit: it.normUnit || 'szt',
            unit_price_net: normPrice,
            total_net: lineNet,
          },
          conversion: {
            multiplier: mult,
            formula: mult !== 1 ? `1 ${it.unit} = ${mult} ${it.normUnit || 'm2'}` : '1:1',
            source: mult !== 1 ? 'AUTO_GEOMETRY_DISCOVERY' : 'DEFAULT_1TO1',
          },
        };
      }),
      financial_summary: {
        total_net_wz: totalNet,
        total_vat_wz: Math.round(totalNet * 0.23 * 100) / 100,
        total_gross_wz: Math.round(totalNet * 1.23 * 100) / 100,
        billing_status: 'OPEN',
        budget_status: 'CHARGED_TO_SITE',
      },
      is_e2e_test_seed: true,
      test_seed_batch_id: batchId,
    };
  };

  const deliveriesToSeed = [
    // S1: 2 WZ pod fakturę z jawnymi numerami WZ
    buildSeededWz({
      recId: 'REC_E2E_101',
      wzNo: 'WZ/E2E/101',
      date: `${monthKey}-05`,
      vendorNip: '8720001101',
      vendorName: c.s1Vendor,
      rawSiteHint: 'Alfa Szpital Dębica',
      driverName: 'Tomasz Zieliński',
      items: [{ name: c.s1Item1Wz, qty: 40, unit: 'szt', price: 22 }], // 880 zł
    }),
    buildSeededWz({
      recId: 'REC_E2E_102',
      wzNo: 'WZ/E2E/102',
      date: `${monthKey}-07`,
      vendorNip: '8720001101',
      vendorName: c.s1Vendor,
      rawSiteHint: 'Alfa Szpital Dębica',
      driverName: 'Tomasz Zieliński',
      items: [{ name: c.s1Item2Wz, qty: 30, unit: 'szt', price: 30 }], // 900 zł
    }),
    // S2 + S4: Dostawca mieszany — 2 WZ na Budowie Alfa + 1 WZ na Budowie Beta (ten sam towar!)
    buildSeededWz({
      recId: 'REC_E2E_201_ALFA',
      wzNo: 'WZP/E2E/201',
      date: `${monthKey}-08`,
      vendorNip: '8720002202',
      vendorName: c.s2Vendor,
      rawSiteHint: 'Alfa Szpital Dębica',
      driverName: 'Tomasz Zieliński',
      items: [{ name: c.s2ItemWz, qty: 10, unit: 'opak', price: 120 }], // 1200 zł
    }),
    buildSeededWz({
      recId: 'REC_E2E_202_ALFA',
      wzNo: 'WZP/E2E/202',
      date: `${monthKey}-10`,
      vendorNip: '8720002202',
      vendorName: c.s2Vendor,
      rawSiteHint: 'Alfa Szpital Dębica',
      driverName: 'Tomasz Zieliński',
      items: [{ name: c.s2ItemWz, qty: 5, unit: 'opak', price: 120 }], // 600 zł
    }),
    buildSeededWz({
      recId: 'REC_E2E_203_BETA',
      wzNo: 'WZP/E2E/203',
      date: `${monthKey}-09`,
      vendorNip: '8720002202',
      vendorName: c.s2Vendor,
      rawSiteHint: 'Beta Dom Kultury Tuchów',
      driverName: 'Kierowca Telefon',
      items: [
        { name: c.s2ItemWz, qty: 15, unit: 'opak', price: 120 }, // 1800 zł (identyczna ilość jak suma Alfa!)
        { name: c.s2SideItem, qty: 5, unit: 'szt', price: 8 }, // 40 zł — test kolizji z Direct KSeF!
      ],
    }),
    // S3: Przelicznik jednostek (10 rolek = 75 m2) -> faktura rozliczy tylko 45 m2 (6 rolek), 4 rolki zostaną otwarte!
    buildSeededWz({
      recId: 'REC_E2E_301_DUAL',
      wzNo: 'WZT/E2E/301',
      date: `${monthKey}-11`,
      vendorNip: '8720003303',
      vendorName: c.s3Vendor,
      rawSiteHint: 'Alfa Szpital Dębica',
      driverName: 'Tomasz Zieliński',
      items: [
        {
          name: c.s3ItemWz,
          qty: 10,
          unit: 'rol',
          price: 150, // 1500 zł (20 zł / m2)
          normName: c.s3ItemFv,
          normQty: 75,
          normUnit: 'm2',
          multiplier: 7.5,
        },
      ],
    }),
    // S5: WZ z końca poprzedniego miesiąca
    buildSeededWz({
      recId: 'REC_E2E_501_PREVMONTH',
      wzNo: 'WZ/E2E/PREV-99',
      date: `${prevMonthKey}-28`,
      vendorNip: '8720005505',
      vendorName: c.s5Vendor,
      rawSiteHint: 'Beta Dom Kultury Tuchów',
      driverName: 'Tomasz Zieliński',
      items: [{ name: c.s5Item, qty: 2000, unit: 'kg', price: 3.2, normUnit: 'kg' }], // 6400 zł
    }),
    // S6: 1 z 2 WZ (druga WZ/E2E/602 celowo nie istnieje w bazie!)
    buildSeededWz({
      recId: 'REC_E2E_601_PARTIAL',
      wzNo: 'WZ/E2E/601',
      date: `${monthKey}-14`,
      vendorNip: '8720006606',
      vendorName: c.s6Vendor,
      rawSiteHint: 'Beta Dom Kultury Tuchów',
      driverName: 'Kierowca Telefon',
      items: [{ name: c.s6Item, qty: 8, unit: 'm3', price: 350, normUnit: 'm3' }], // 2800 zł
    }),
    // S7: WZ do testu różnicy ceny (WZ po 20 zł, FV przyjdzie po 25 zł = +25%)
    buildSeededWz({
      recId: 'REC_E2E_701_PRICE',
      wzNo: 'WZ/E2E/701',
      date: `${monthKey}-16`,
      vendorNip: '8720007707',
      vendorName: c.s7Vendor,
      rawSiteHint: 'Beta Dom Kultury Tuchów',
      driverName: 'Kierowca Telefon',
      items: [{ name: c.s7Item, qty: 20, unit: 'szt', price: 20 }], // 400 zł
    }),
    // S10: Luźna WZ kupiona „na telefon” bez zamówienia w `orders` (>= 300 zł)
    buildSeededWz({
      recId: 'REC_E2E_1001_PHONE',
      wzNo: 'WZ/E2E/999-TEL',
      date: `${monthKey}-19`,
      vendorNip: '8720001101',
      vendorName: c.s1Vendor,
      rawSiteHint: 'Beta Dom Kultury Tuchów',
      driverName: 'Kierowca Telefon',
      items: [{ name: c.s10PhoneItem, qty: 25, unit: 'opak', price: 50 }], // 1250 zł
    }),
    // S11: „Ogrodnik” — 2 pozycje kotwiczące + 2 pace o różnych cenach (15 zł i 17 zł) bez kodów EAN
    buildSeededWz({
      recId: 'REC_E2E_1101_OGRODNIK',
      wzNo: 'WZ/E2E/1101',
      date: `${monthKey}-17`,
      vendorNip: '8720011111',
      vendorName: 'PHU Ogrodnik Test Sp. j.',
      rawSiteHint: 'Beta Dom Kultury Tuchów',
      driverName: 'Tomasz Zieliński',
      items: [
        { name: 'Zaprawa murarska M10 25kg', qty: 10, unit: 'szt', price: 20 }, // 200 zł
        { name: 'Grunt uniwersalny głęboki 5L', qty: 4, unit: 'szt', price: 50 }, // 200 zł
        { name: 'Paca pcv do zacierania', qty: 1, unit: 'szt', price: 15 }, // 15 zł
        { name: 'Paca pcv do zacierania', qty: 1, unit: 'szt', price: 17 }, // 17 zł
      ],
    }),
    // S12: Twarda zasada „Ani grosza drożej” (WZ 240,00 zł vs FV 240,01 zł = +0,01 zł)
    buildSeededWz({
      recId: 'REC_E2E_1201_GROSZ',
      wzNo: 'WZ/E2E/1201',
      date: `${monthKey}-17`,
      vendorNip: '8720012121',
      vendorName: 'Elektro-Hurt Test Sp. z o.o.',
      rawSiteHint: 'Beta Dom Kultury Tuchów',
      driverName: 'Jan Kowalski',
      items: [
        { name: 'Przewód instalacyjny YDYp 3x2.5 750V', qty: 5, unit: 'szt', price: 240 }, // 1200 zł
      ],
    }),
    // S13: Anomalia rabatowa -75% na pojedynczej pozycji (pomylone opakowanie / sztuka)
    buildSeededWz({
      recId: 'REC_E2E_1301_ANOMALIA',
      wzNo: 'WZ/E2E/1301',
      date: `${monthKey}-18`,
      vendorNip: '8720013131',
      vendorName: 'Technik-Mix Test Sp. z o.o.',
      rawSiteHint: 'Beta Dom Kultury Tuchów',
      driverName: 'Jan Kowalski',
      items: [
        { name: 'Kołek rozporowy 8x80 op.100', qty: 4, unit: 'opak', price: 40 }, // 160 zł
        { name: 'Piana montażowa PU 750ml', qty: 10, unit: 'szt', price: 25 }, // 250 zł
        { name: 'Czyścik do piany PU 500ml', qty: 4, unit: 'szt', price: 20 }, // 80 zł
        { name: 'Wkręty ciesielskie talerzowe 8x140', qty: 2, unit: 'opak', price: 100 }, // 200 zł
      ],
    }),
    // S14: Otwarta WZ na Budowie Beta czekająca na fakturę KSeF BEZ nazwy budowy w opisie (do kliknięcia przez Monikę!)
    buildSeededWz({
      recId: 'REC_E2E_1401_MONIKA_BETA',
      wzNo: 'WZ/E2E/1401',
      date: `${monthKey}-18`,
      vendorNip: '8720014141',
      vendorName: 'Sanit-Instal Test Sp. z o.o.',
      rawSiteHint: 'Beta Dom Kultury Tuchów',
      driverName: 'Jan Kowalski',
      items: [
        { name: 'Rura kanalizacyjna PVC fi 110 2m', qty: 15, unit: 'szt', price: 32 }, // 480 zł
        { name: 'Kolano kanalizacyjne PVC fi 110', qty: 10, unit: 'szt', price: 9.5 }, // 95 zł
      ],
    }),
  ];

  await Promise.all(
    deliveriesToSeed.map(d =>
      adminDb.collection('reconciled_deliveries').doc(d.reconciliation_id).set(d)
    )
  );

  // Zaktualizuj meldunek WZ/E2E/101 jeśli matcher go powiązał
  for (const n of rawDriverNotes) {
    if (n.matched_document_no) {
      await adminDb.collection('driver_wz_notes').doc(n.id).set(
        {
          matched_document_no: n.matched_document_no,
          matched_document_type: 'WZ',
          matched_at: nowIso,
        },
        { merge: true }
      );
    }
  }

  // ── 5. Paragony i naprawy (`site_expenses`) ──
  const expensesToSeed: Array<SiteExpenseRecord & Record<string, unknown>> = [
    {
      id: 'e2e_exp_receipt_approved',
      siteId: siteAlfa.id,
      siteName: siteAlfa.name,
      title: c.s9ReceiptApprovedTitle,
      amount: 180,
      date: `${monthKey}-12`,
      source_type: 'PARAGON',
      approval_status: 'APPROVED',
      category: 'MATERIAŁY',
      vendor_name: 'Castorama',
      reportedByName: 'Tomasz Zieliński',
      createdAt: `${monthKey}-12T12:00:00Z`,
      is_e2e_test_seed: true,
      test_seed_batch_id: batchId,
    },
    {
      id: 'e2e_exp_receipt_pending',
      siteId: siteAlfa.id,
      siteName: siteAlfa.name,
      title: c.s9ReceiptPendingTitle,
      amount: 95,
      date: `${monthKey}-15`,
      source_type: 'PARAGON',
      approval_status: 'PENDING_CONSERVATOR',
      category: 'BHP',
      vendor_name: 'Bricoman',
      reportedByName: 'Marek Nowak',
      createdAt: `${monthKey}-15T12:00:00Z`,
      is_e2e_test_seed: true,
      test_seed_batch_id: batchId,
    },
    {
      id: 'e2e_exp_repair_in_direct_fv',
      siteId: siteAlfa.id,
      siteName: siteAlfa.name,
      title: `[TEST] ${c.s4RepairItem} (w koszcie FV Direct)`,
      repair_asset_label: c.s4RepairAsset,
      amount: 45,
      date: `${monthKey}-06`,
      source_type: 'KSEF_VOICE_REPAIR',
      linked_doc_type: 'FAKTURA',
      linked_note_id: 'e2e_note_direct_ksef_nov6',
      approval_status: 'PENDING_CONSERVATOR',
      category: 'NAPRAWA',
      vendor_name: c.s2Vendor,
      reportedByName: 'Marek Nowak',
      createdAt: `${monthKey}-06T11:21:00Z`,
      is_e2e_test_seed: true,
      test_seed_batch_id: batchId,
    },
  ];

  await Promise.all(
    expensesToSeed.map(e => adminDb.collection('site_expenses').doc(e.id).set(e))
  );

  // ── 6. Faktury przepuszczane przez PRAWDZIWY `KSeFReconciler` + `runAutonomousInvoiceArbiter` + zapis alokacji na WZ ──
  const processSeededInvoice = async (params: {
    docId?: string;
    input: Omit<KSeFInvoiceInput, 'site_match_status' | 'site_candidate_ids'>;
    isSubcontractor?: boolean;
  }): Promise<KSeFMatchResult & { id: string }> => {
    const effectiveDocId = buildInvoiceDocId(params.input.vendor_nip, params.input.invoice_number);
    const siteRes = matchSiteFromHint(params.input.target_site_hint, allSites, siteAliases);

    if (params.isSubcontractor) {
      const subRes: KSeFMatchResult & Record<string, unknown> = {
        invoice_number: params.input.invoice_number,
        invoice_date: params.input.invoice_date,
        delivery_date: params.input.delivery_date || null,
        billing_month: getYearMonth(params.input.delivery_date || params.input.invoice_date),
        vendor_nip: params.input.vendor_nip,
        vendor_name: params.input.vendor_name,
        invoice_category: 'SUBCONTRACTOR_SERVICE',
        billing_bucket: 'SUBCONTRACTOR',
        overall_status: 'SUBCONTRACTOR_SERVICE_PENDING',
        total_net_ksef: params.input.total_net,
        total_net_wz_matched: 0,
        target_site: siteRes.matchedSiteName || 'Nie przypisano',
        target_site_id: siteRes.matchedSiteId,
        target_site_hint: params.input.target_site_hint || null,
        site_match_status: siteRes.status,
        site_assignment_origin: siteRes.matchedSiteId ? 'KSEF_DESCRIPTION' : 'UNASSIGNED',
        suggested_site_id: siteRes.matchedSiteId,
        suggested_site_name: siteRes.matchedSiteName,
        site_candidates: siteRes.candidates,
        item_matches: params.input.items.map(it => ({
          ksef_item_name: it.name,
          ksef_quantity: it.quantity,
          ksef_unit: it.unit,
          ksef_price_net: it.unit_price_net,
          ksef_total_net: it.total_net,
          matched_quantity_total: it.quantity,
          missing_quantity: 0,
          matched_deliveries: [],
          match_track: 'RAW',
          wz_price_net: null,
          variance_pct: null,
          variance_amount: null,
          status: 'AUTO_APPROVED',
        })),
        manager_signature: { is_signed: false },
        updated_at: nowIso,
        is_e2e_test_seed: true,
        test_seed_batch_id: batchId,
      };
      await adminDb.collection('reconciled_invoices').doc(effectiveDocId).set(subRes);
      return { id: effectiveDocId, ...(subRes as unknown as KSeFMatchResult) };
    }

    const vendorDelSnap = await adminDb
      .collection('reconciled_deliveries')
      .where('parties.vendor.nip', '==', params.input.vendor_nip)
      .get();
    const openDels = vendorDelSnap.docs.map(d => d.data() as ReconciledDelivery);

    const notesSnap = await adminDb
      .collection('driver_wz_notes')
      .where('is_e2e_test_seed', '==', true)
      .get();
    const liveNotes = notesSnap.docs.map(d => ({
      id: d.id,
      ...(d.data() as Omit<DriverNoteCandidate, 'id'>),
    }));

    let result = KSeFReconciler.reconcileWithTier2Fallback({
      ksefInvoice: {
        ...params.input,
        site_match_status: siteRes.status,
        site_candidate_ids: siteRes.candidates.map(c => c.id),
      },
      deliveries: openDels,
      driverNotes: liveNotes,
      policy: DEFAULT_BIURO_MATCHING_POLICY,
      hasVendorWzHistory: openDels.length > 0,
    });

    result.invoice_category = 'MATERIAL_PURCHASE';
    result.site_match_status = siteRes.status;
    result.suggested_site_id = siteRes.matchedSiteId;
    result.suggested_site_name = siteRes.matchedSiteName;
    result.site_candidates = siteRes.candidates;
    if (!result.target_site_id && siteRes.status === 'MATCHED' && siteRes.matchedSiteId) {
      result.target_site_id = siteRes.matchedSiteId;
      result.target_site = siteRes.matchedSiteName;
    }

    if (siteRes.status === 'MATCHED' && siteRes.matchedSiteId) {
      result.site_assignment_origin = 'KSEF_DESCRIPTION';
    } else if (result.matched_driver_note?.note_id && result.target_site_id) {
      result.site_assignment_origin = 'DRIVER_APP';
    } else if (result.target_site_id) {
      result.site_assignment_origin = 'WZ_INHERITED';
    } else {
      result.site_assignment_origin = 'UNASSIGNED';
    }

    // Uruchom Autonomicznego Arbitra (w trybie DETERMINISTIC bez płatnego wywołania LLM -> 0 zł, ~1 ms)
    if (
      openDels.length > 0 &&
      (result.overall_status === 'PARTIAL_MATCH' ||
        result.overall_status === 'PRICE_DISCREPANCY' ||
        result.overall_status === 'MISSING_WZ_ITEMS')
    ) {
      const arbiterOut = await runAutonomousInvoiceArbiter({
        result,
        deliveries: openDels,
        policy: DEFAULT_BIURO_MATCHING_POLICY,
        persistAliases: false,
        allowLlmCall: effectiveMode === 'AI_GEMINI',
      });
      result = arbiterOut.updatedResult;
    }

    result.manager_signature = { is_signed: false };

    await adminDb.collection('reconciled_invoices').doc(effectiveDocId).set({
      ...result,
      updated_at: nowIso,
      is_e2e_test_seed: true,
      test_seed_batch_id: batchId,
    });

    if (result.matched_driver_note?.note_id) {
      await adminDb
        .collection('driver_wz_notes')
        .doc(result.matched_driver_note.note_id)
        .set(
          {
            matched_document_no: result.invoice_number,
            matched_document_type: 'FAKTURA',
            matched_at: nowIso,
          },
          { merge: true }
        );
      await adminDb
        .collection('site_expenses')
        .doc('e2e_exp_repair_in_direct_fv')
        .set({ linked_doc_no: result.invoice_number }, { merge: true })
        .catch(() => { });
    }

    const resolvedSite = resolveInvoiceSiteForAllocation(result);
    await applyInvoiceAllocationsToDeliveries(
      result.invoice_number,
      result.item_matches,
      resolvedSite
    );

    return { id: effectiveDocId, ...result };
  };

  // S1: FV z jawną listą WZ (880 + 900 = 1780 zł)
  const invS1 = await processSeededInvoice({
    input: {
      invoice_number: `FV/E2E/${monthKey}/01-WZ`,
      invoice_date: `${monthKey}-15`,
      vendor_nip: '8720001101',
      vendor_name: c.s1Vendor,
      target_site_hint: 'Alfa Szpital Dębica',
      referenced_wz_numbers: ['WZ/E2E/101', 'WZ/E2E/102'],
      items: [
        { name: c.s1Item1Fv, quantity: 40, unit: 'szt', unit_price_net: 22, total_net: 880 },
        { name: c.s1Item2Fv, quantity: 30, unit: 'szt', unit_price_net: 30, total_net: 900 },
      ],
      total_net: 1780,
    },
  });

  // S2: FV agregująca bez numerów WZ (15 opak = 10 + 5 na Budowie Alfa = 1800 zł; Budowa Beta ma też 15 opak!)
  const invS2 = await processSeededInvoice({
    input: {
      invoice_number: `FV/E2E/${monthKey}/02-AGREG`,
      invoice_date: `${monthKey}-20`,
      vendor_nip: '8720002202',
      vendor_name: c.s2Vendor,
      target_site_hint: 'Budowa: Alfa Szpital Dębica',
      referenced_wz_numbers: [],
      items: [
        { name: c.s2ItemFv, quantity: 15, unit: 'opak', unit_price_net: 120, total_net: 1800 },
      ],
      total_net: 1800,
    },
  });

  // S3: FV w m2 (45 m2 po 20 zł = 900 zł) rozliczająca częściowo WZ wystawioną w rolkach (10 rol = 75 m2)
  const invS3 = await processSeededInvoice({
    input: {
      invoice_number: `FV/E2E/${monthKey}/03-M2`,
      invoice_date: `${monthKey}-22`,
      vendor_nip: '8720003303',
      vendor_name: c.s3Vendor,
      target_site_hint: 'Alfa Szpital Dębica',
      referenced_wz_numbers: ['WZT/E2E/301'],
      items: [
        { name: c.s3ItemFv, quantity: 45, unit: 'm2', unit_price_net: 20, total_net: 900 },
      ],
      total_net: 900,
    },
  });

  // S4: FV bezpośrednia (zakup kierowcy DIRECT_KSEF z 6. dnia miesiąca, faktura przyszła 28. dnia = +22 dni,
  //     u dostawcy mieszanego, który ma otwartą WZ z taśmą/drobną pozycją!)
  const invS4 = await processSeededInvoice({
    input: {
      invoice_number: `FV/E2E/${monthKey}/04-DIRECT`,
      invoice_date: `${monthKey}-28`,
      vendor_nip: '8720002202',
      vendor_name: c.s2Vendor,
      target_site_hint: null,
      referenced_wz_numbers: [],
      items: [
        { name: c.s4Item1, quantity: 2, unit: 'szt', unit_price_net: 15, total_net: 30 },
        { name: c.s4Item2, quantity: 1, unit: 'kpl', unit_price_net: 25, total_net: 25 },
        { name: c.s4RepairItem, quantity: 1, unit: 'szt', unit_price_net: 45, total_net: 45 },
        { name: c.s2SideItem, quantity: 1, unit: 'szt', unit_price_net: 8, total_net: 8 },
      ],
      total_net: 108,
    },
  });

  // S5: FV z przełomu miesięcy (wystawiona 03. bieżącego mies., delivery_date 28. poprzedniego mies.)
  const invS5 = await processSeededInvoice({
    input: {
      invoice_number: `FV/E2E/${monthKey}/05-PRZELOM`,
      invoice_date: `${monthKey}-03`,
      delivery_date: `${prevMonthKey}-28`,
      vendor_nip: '8720005505',
      vendor_name: c.s5Vendor,
      target_site_hint: 'Beta Dom Kultury Tuchów',
      referenced_wz_numbers: ['WZ/E2E/PREV-99'],
      items: [
        { name: c.s5Item, quantity: 2000, unit: 'kg', unit_price_net: 3.2, total_net: 6400 },
      ],
      total_net: 6400,
    },
  });

  // S6: FV z brakującą drugą WZ (powołuje się na WZ/E2E/601 i WZ/E2E/602, na 16 m3, w bazie tylko 8 m3)
  const invS6 = await processSeededInvoice({
    input: {
      invoice_number: `FV/E2E/${monthKey}/06-BRAK-WZ`,
      invoice_date: `${monthKey}-24`,
      vendor_nip: '8720006606',
      vendor_name: c.s6Vendor,
      target_site_hint: 'Beta Dom Kultury Tuchów',
      referenced_wz_numbers: ['WZ/E2E/601', 'WZ/E2E/602'],
      items: [
        { name: c.s6Item, quantity: 16, unit: 'm3', unit_price_net: 350, total_net: 5600 },
      ],
      total_net: 5600,
    },
  });

  // S7: FV z zawyżoną ceną względem WZ (WZ 20 zł vs FV 25 zł = +25%)
  const invS7 = await processSeededInvoice({
    input: {
      invoice_number: `FV/E2E/${monthKey}/07-CENA`,
      invoice_date: `${monthKey}-26`,
      vendor_nip: '8720007707',
      vendor_name: c.s7Vendor,
      target_site_hint: 'Beta Dom Kultury Tuchów',
      referenced_wz_numbers: ['WZ/E2E/701'],
      items: [
        { name: c.s7Item, quantity: 20, unit: 'szt', unit_price_net: 25, total_net: 500 },
      ],
      total_net: 500,
    },
  });

  // S8: FV usługowa podwykonawcy
  const invS8 = await processSeededInvoice({
    isSubcontractor: true,
    input: {
      invoice_number: `FV/E2E/${monthKey}/08-USLUGA`,
      invoice_date: `${monthKey}-27`,
      vendor_nip: '8720008808',
      vendor_name: c.s8Vendor,
      target_site_hint: 'Alfa Szpital Dębica',
      items: [
        { name: c.s8ServiceName, quantity: 20, unit: 'szt', unit_price_net: 160, total_net: 3200 },
      ],
      total_net: 3200,
    },
  });

  // S11: „Ogrodnik” — rabat -10% na całej fakturze + 2 pace o różnych cenach (15 zł -> 13,50 zł i 17 zł -> 15,30 zł) bez EAN i bez numerów WZ
  const invS11 = await processSeededInvoice({
    input: {
      invoice_number: `FV/E2E/${monthKey}/11-OGRODNIK`,
      invoice_date: `${monthKey}-27`,
      vendor_nip: '8720011111',
      vendor_name: 'PHU Ogrodnik Test Sp. j.',
      target_site_hint: 'Beta Dom Kultury Tuchów',
      referenced_wz_numbers: [],
      items: [
        { name: 'Zaprawa murarska M10 25kg', quantity: 10, unit: 'szt', unit_price_net: 18, total_net: 180 },
        { name: 'Grunt uniwersalny głęboki 5L', quantity: 4, unit: 'szt', unit_price_net: 45, total_net: 180 },
        { name: 'Narzędzie tynkarskie Stalco S-38110', quantity: 1, unit: 'szt', unit_price_net: 13.5, total_net: 13.5 },
        { name: 'Narzędzie tynkarskie Stalco S-38112', quantity: 1, unit: 'szt', unit_price_net: 15.3, total_net: 15.3 },
      ],
      total_net: 388.8,
    },
  });

  // S12: Twarda zasada „Ani grosza drożej” (+0,01 zł/szt -> trafia do 💬 Messengera Decyzji)
  const invS12 = await processSeededInvoice({
    input: {
      invoice_number: `FV/E2E/${monthKey}/12-GROSZ`,
      invoice_date: `${monthKey}-27`,
      vendor_nip: '8720012121',
      vendor_name: 'Elektro-Hurt Test Sp. z o.o.',
      target_site_hint: 'Beta Dom Kultury Tuchów',
      referenced_wz_numbers: ['WZ/E2E/1201'],
      items: [
        {
          name: 'Przewód instalacyjny YDYp 3x2.5 750V',
          quantity: 5,
          unit: 'szt',
          unit_price_net: 240.01,
          total_net: 1200.05,
        },
      ],
      total_net: 1200.05,
    },
  });

  // S13: Anomalia rabatowa -75% na pojedynczej pozycji (pomylone opakowanie -> zablokowane w 💬 Messengerze Decyzji)
  const invS13 = await processSeededInvoice({
    input: {
      invoice_number: `FV/E2E/${monthKey}/13-ANOMALIA`,
      invoice_date: `${monthKey}-28`,
      vendor_nip: '8720013131',
      vendor_name: 'Technik-Mix Test Sp. z o.o.',
      target_site_hint: 'Beta Dom Kultury Tuchów',
      referenced_wz_numbers: ['WZ/E2E/1301'],
      items: [
        { name: 'Kołek rozporowy 8x80 op.100', quantity: 4, unit: 'opak', unit_price_net: 40, total_net: 160 },
        { name: 'Piana montażowa PU 750ml', quantity: 10, unit: 'szt', unit_price_net: 25, total_net: 250 },
        { name: 'Czyścik do piany PU 500ml', quantity: 4, unit: 'szt', unit_price_net: 20, total_net: 80 },
        { name: 'Wkręty ciesielskie talerzowe 8x140', quantity: 2, unit: 'opak', unit_price_net: 25, total_net: 50 },
      ],
      total_net: 540,
    },
  });

  // S14: Zadanie interaktywne dla Moniki — faktura KSeF BEZ nazwy budowy w opisie i BEZ numeru WZ
  // (gdy Monika wskaże [TEST] Beta Dom Kultury Tuchów, system sam zepnie ją z WZ/E2E/1401 na 575,00 zł!)
  const invS14 = await processSeededInvoice({
    input: {
      invoice_number: `FV/E2E/${monthKey}/14-MONIKA-KSEF`,
      invoice_date: `${monthKey}-28`,
      vendor_nip: '8720014141',
      vendor_name: 'Sanit-Instal Test Sp. z o.o.',
      target_site_hint: null,
      referenced_wz_numbers: [],
      items: [
        { name: 'Rura kanalizacyjna PVC fi 110 2m', quantity: 15, unit: 'szt', unit_price_net: 32, total_net: 480 },
        { name: 'Kolano kanalizacyjne PVC fi 110', quantity: 10, unit: 'szt', unit_price_net: 9.5, total_net: 95 },
      ],
      total_net: 575,
    },
  });

  // ── 7. Odczytaj stan z Firestore po alokacjach i uruchom Wyrocznię (10 twardych asercji) ──
  const [finalDelSnap, finalInvSnap, finalExpSnap, finalNotesSnap] = await Promise.all([
    adminDb.collection('reconciled_deliveries').where('is_e2e_test_seed', '==', true).get(),
    adminDb.collection('reconciled_invoices').where('is_e2e_test_seed', '==', true).get(),
    adminDb.collection('site_expenses').where('is_e2e_test_seed', '==', true).get(),
    adminDb.collection('driver_wz_notes').where('is_e2e_test_seed', '==', true).get(),
  ]);

  const finalDeliveries = finalDelSnap.docs.map(d => d.data() as ReconciledDelivery);
  const finalInvoices = finalInvSnap.docs.map(d => ({
    id: d.id,
    ...(d.data() as KSeFMatchResult),
  }));
  const finalExpenses = finalExpSnap.docs.map(d => d.data() as SiteExpenseRecord);
  const finalNotes = finalNotesSnap.docs.map(d => ({
    id: d.id,
    ...(d.data() as Record<string, any>),
  }));

  const byRecId = new Map(finalDeliveries.map(d => [d.reconciliation_id, d]));
  const wzBeta203 = byRecId.get('REC_E2E_203_BETA')!;
  const wzDual301 = byRecId.get('REC_E2E_301_DUAL')!;
  const dualRemNet = getDeliveryRemainingNet(wzDual301);

  const alfaLedger = calculateSiteBiuroCostLedger({
    siteId: siteAlfa.id,
    deliveries: finalDeliveries,
    invoices: finalInvoices,
    siteExpenses: finalExpenses,
  });

  // Oczekiwany koszt Budowy Alfa co do grosza:
  // FV S1 (1780) + FV S2 (1800) + FV S3 (900) + reszta WZT/301 (4 rol * 150 = 600) + FV S4 Direct (108)
  // + FV S8 Usługa (3200) + zatwierdzony paragon (180)
  // [Oczekujący paragon 95 zł NIE wchodzi; naprawa 45 zł z FV S4 NIE dubluje sumy!]
  // Razem = 1780 + 1800 + 900 + 600 + 108 + 3200 + 180 = 8568.00 zł!
  const expectedAlfaTotal = 8568;

  const compliance = buildOrderComplianceReport({
    orders: [order1],
    deliveries: finalDeliveries,
    invoices: finalInvoices,
    driverNotes: finalNotes,
    siteExpenses: finalExpenses,
    sites: [siteAlfa, siteBeta],
    selectedMonth: monthKey,
  });
  const phoneRow = compliance.rows.find(r => r.reconciliationId === 'REC_E2E_1001_PHONE');

  const assertions: E2eScenarioAssertion[] = [
    {
      id: 'S1',
      title: 'FV z jawną listą 2 numerów WZ + auto-rozpoznanie budowy z treści',
      scenarioCategory: 'WITH_WZ (jawne numery)',
      expected: 'FULLY_MATCHED · 1780,00 zł · obie WZ FULLY_BILLED na Budowie Alfa',
      actual: `${invS1.overall_status} · ${invS1.total_net_wz_matched.toFixed(2)} zł · WZ: ${byRecId.get('REC_E2E_101')?.financial_summary.billing_status}/${byRecId.get('REC_E2E_102')?.financial_summary.billing_status}`,
      passed:
        invS1.overall_status === 'FULLY_MATCHED' &&
        invS1.target_site_id === siteAlfa.id &&
        byRecId.get('REC_E2E_101')?.financial_summary.billing_status === 'FULLY_BILLED' &&
        byRecId.get('REC_E2E_102')?.financial_summary.billing_status === 'FULLY_BILLED',
    },
    {
      id: 'S2',
      title: 'FV bez numerów WZ (agregacja ilościowa + izolacja między 2 budowami u tego samego dostawcy)',
      scenarioCategory: 'WITH_WZ (agregacja po budowie)',
      expected: 'FULLY_MATCHED z WZP/201+202 (Alfa), a WZP/203 (Beta) nietknięta (OPEN)',
      actual: `${invS2.overall_status} · użyto: ${(invS2.found_wz_numbers || []).join(', ')} · WZP/203 Beta: ${wzBeta203?.financial_summary.billing_status}`,
      passed:
        invS2.overall_status === 'FULLY_MATCHED' &&
        wzBeta203?.financial_summary.billing_status === 'OPEN',
    },
    {
      id: 'S3',
      title: 'Przeliczenie jednostek (WZ 10 rol = 75 m² ↔ FV 45 m²) + częściowe rozliczenie WZ bez podwójnego liczenia',
      scenarioCategory: 'NORMALIZED + PARTIALLY_BILLED',
      expected: 'FV FULLY_MATCHED · WZ PARTIALLY_BILLED · pozostało dokładnie 600,00 zł (4 rolki)',
      actual: `FV: ${invS3.overall_status} · WZ: ${wzDual301?.financial_summary.billing_status} · pozostało: ${dualRemNet.toFixed(2)} zł`,
      passed:
        invS3.overall_status === 'FULLY_MATCHED' &&
        wzDual301?.financial_summary.billing_status === 'PARTIALLY_BILLED' &&
        Math.abs(dualRemNet - 600) < 0.01,
    },
    {
      id: 'S4',
      title: 'Zakup kierowcy DIRECT_KSEF („jak na paragon, bez WZ”) z 6. dnia ↔ FV z 28. dnia (+22 dni) u dostawcy z otwartą WZ',
      scenarioCategory: 'DIRECT_KSEF (+22 dni, dostawca mieszany)',
      expected: 'DIRECT_INVOICE_VOICE_CONFIRMED · spięty meldunek Marka Nowaka · zero podkradzionych WZ',
      actual: `${invS4.overall_status} · meldunek: ${invS4.matched_driver_note?.driver_name || 'BRAK'} · budowa: ${invS4.target_site_id} · WZ użyte: ${(invS4.found_wz_numbers || []).length}`,
      passed:
        invS4.overall_status === 'DIRECT_INVOICE_VOICE_CONFIRMED' &&
        invS4.billing_bucket === 'DIRECT_NO_WZ' &&
        invS4.matched_driver_note?.note_id === 'e2e_note_direct_ksef_nov6' &&
        invS4.target_site_id === siteAlfa.id &&
        (invS4.found_wz_numbers || []).length === 0,
    },
    {
      id: 'S5',
      title: 'Przełom miesięcy: WZ z 28. dnia poprz. miesiąca ↔ FV wystawiona 03. dnia z datą sprzedaży w poprz. miesiącu',
      scenarioCategory: 'MONTH_BOUNDARY',
      expected: `FULLY_MATCHED · billing_month = ${prevMonthKey}`,
      actual: `${invS5.overall_status} · billing_month = ${invS5.billing_month}`,
      passed:
        invS5.overall_status === 'FULLY_MATCHED' && invS5.billing_month === prevMonthKey,
    },
    {
      id: 'S6',
      title: 'Faktura z brakującą drugą WZ (8 m³ w bazie z 16 m³ na FV)',
      scenarioCategory: 'PARTIAL_MATCH / MISSING_WZ',
      expected: 'PARTIAL_MATCH · missing_wz_numbers zawiera WZ/E2E/602',
      actual: `${invS6.overall_status} · brakujące: ${(invS6.missing_wz_numbers || []).join(', ')}`,
      passed:
        invS6.overall_status === 'PARTIAL_MATCH' &&
        (invS6.missing_wz_numbers || []).includes('WZ/E2E/602'),
    },
    {
      id: 'S7',
      title: 'Przekroczenie tolerancji ceny (WZ 20,00 zł vs FV 25,00 zł = +25%)',
      scenarioCategory: 'PRICE_DISCREPANCY',
      expected: 'PRICE_DISCREPANCY',
      actual: invS7.overall_status,
      passed: invS7.overall_status === 'PRICE_DISCREPANCY',
    },
    {
      id: 'S8',
      title: 'Faktura usługowa podwykonawcy (koparko-ładowarka, bez WZ)',
      scenarioCategory: 'SUBCONTRACTOR',
      expected: 'SUBCONTRACTOR_SERVICE_PENDING · bucket SUBCONTRACTOR',
      actual: `${invS8.overall_status} · bucket ${invS8.billing_bucket}`,
      passed:
        invS8.overall_status === 'SUBCONTRACTOR_SERVICE_PENDING' &&
        invS8.billing_bucket === 'SUBCONTRACTOR',
    },
    {
      id: 'S9',
      title: 'Księga kosztów Budowy Alfa (FV + reszta WZ + paragon zatw., bez paragonu oczekującego i bez dublowania naprawy z FV)',
      scenarioCategory: 'SITE_COST_LEDGER',
      expected: '8568,00 zł netto co do grosza',
      actual: `${alfaLedger.grandTotalCost.toFixed(2)} zł netto`,
      passed: Math.abs(alfaLedger.grandTotalCost - expectedAlfaTotal) < 0.01,
    },
    {
      id: 'S10',
      title: 'Kontrola dyscypliny zamówień (wykrycie zakupu „na telefon” WZ/E2E/999-TEL u Kierowcy Telefon)',
      scenarioCategory: 'ORDER_COMPLIANCE',
      expected: 'NO_ORDER dla WZ/E2E/999-TEL (Kierowca Telefon)',
      actual: `${phoneRow?.status || 'BRAK'} (${phoneRow?.driverName || '-'})`,
      passed: phoneRow?.status === 'NO_ORDER' && phoneRow?.driverName === 'Kierowca Telefon',
    },
    {
      id: 'S11',
      title: 'Kazus „Ogrodnika”: rabat -10% na całej FV + 2 różne ceny tego samego towaru (15/17 zł → 13,50/15,30 zł) bez EAN',
      scenarioCategory: 'DISCOUNT_CONTEXT + AI_ARBITER',
      expected: 'FULLY_MATCHED · 388,80 zł · WZ/E2E/1101 FULLY_BILLED · rabat -10%',
      actual: `${invS11.overall_status} · ${invS11.total_net_wz_matched.toFixed(2)} zł · WZ: ${byRecId.get('REC_E2E_1101_OGRODNIK')?.financial_summary.billing_status} · rabat: -${(invS11.invoice_discount_context?.median_discount_pct ?? 0).toFixed(1)}%`,
      passed:
        invS11.overall_status === 'FULLY_MATCHED' &&
        Math.abs(invS11.total_net_wz_matched - 388.8) < 0.01 &&
        byRecId.get('REC_E2E_1101_OGRODNIK')?.financial_summary.billing_status === 'FULLY_BILLED',
    },
    {
      id: 'S12',
      title: 'Twarda zasada „Ani grosza drożej”: WZ 240,00 zł vs FV 240,01 zł (+0,01 zł/szt) → blokada do 💬 Messengera Decyzji',
      scenarioCategory: 'STRICT_PLUS_1_GROSZ_BLOCK',
      expected: 'PRICE_DISCREPANCY (zablokowana podwyżka +0,01 zł)',
      actual: `${invS12.overall_status} · status poz.: ${invS12.item_matches[0]?.status}`,
      passed:
        invS12.overall_status === 'PRICE_DISCREPANCY' &&
        invS12.item_matches[0]?.status === 'HITL_PRICE_ALERT',
    },
    {
      id: 'S13',
      title: 'Anomalia rabatowa -75% na 1 pozycji przy 0% na reszcie FV (ochrona przed pomylonym przelicznikiem opakowania)',
      scenarioCategory: 'DISCOUNT_OUTLIER_GUARD',
      expected: 'PRICE_DISCREPANCY · discount_anomaly = true na poz. 4',
      actual: `${invS13.overall_status} · anomaly poz. 4: ${Boolean(invS13.item_matches[3]?.discount_anomaly)}`,
      passed:
        invS13.overall_status === 'PRICE_DISCREPANCY' &&
        Boolean(invS13.item_matches[3]?.discount_anomaly),
    },
    {
      id: 'S14',
      title: 'Interaktywne zadanie dla Moniki: FV KSeF bez budowy w opisie czeka na wybór [TEST] Beta Tuchów (podpowiedź WZ/E2E/1401)',
      scenarioCategory: 'MONIKA_KSEF_SITE_PICK',
      expected: 'MISSING_WZ_ITEMS · origin = UNASSIGNED · podpowiedź WZ/E2E/1401 na Beta Tuchów',
      actual: `${invS14.overall_status} · origin = ${invS14.site_assignment_origin} · podpowiedź: ${invS14.arbiter_diagnosis?.pending_decisions?.[0]?.suggested_wz_number || 'BRAK'}`,
      passed:
        invS14.overall_status === 'MISSING_WZ_ITEMS' &&
        invS14.site_assignment_origin === 'UNASSIGNED' &&
        invS14.arbiter_diagnosis?.pending_decisions?.[0]?.suggested_wz_number === 'WZ/E2E/1401',
    },
  ];

  const passedCount = assertions.filter(a => a.passed).length;

  return {
    batchId,
    monthKey,
    prevMonthKey,
    mode: effectiveMode,
    aiThemeSummary: c.themeSummary,
    createdCounts: {
      sites: 2,
      orders: 1,
      driverNotes: rawDriverNotes.length,
      deliveries: deliveriesToSeed.length,
      invoices: 12,
      expenses: expensesToSeed.length,
    },
    passedCount,
    failedCount: assertions.length - passedCount,
    assertions,
  };
}
