// src/app/(dashboard)/dashboard/biuro/page.tsx
'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { useAuth } from '@/lib/auth/AuthContext';
import AgentObservabilityConsole from '@/components/biuro/AgentObservabilityConsole';
import BiuroSettingsPanel from '@/components/biuro/BiuroSettingsPanel';
import BiuroLogsPanel from '@/components/biuro/BiuroLogsPanel';
import BiuroVendorRulesPanel from '@/components/biuro/BiuroVendorRulesPanel';
import BiuroWzModal from '@/components/biuro/BiuroWzModal';
import BiuroInvoiceModal from '@/components/biuro/BiuroInvoiceModal';
import BiuroOriginalViewer, { type OriginalViewerTarget } from '@/components/biuro/BiuroOriginalViewer';
import BiuroSitesTreePanel from '@/components/biuro/BiuroSitesTreePanel';
import InvoiceReconciliationCard from '@/components/biuro/InvoiceReconciliationCard';
import BiuroInvoicesPanel, { SavedInvoiceRecord } from '@/components/biuro/BiuroInvoicesPanel';
import BiuroFinalAuditPanel from '@/components/biuro/BiuroFinalAuditPanel';
import BiuroAiTestPanel from '@/components/biuro/BiuroAiTestPanel';
import BiuroRecoveryModal from '@/components/biuro/BiuroRecoveryModal';
import BiuroDriverNotesPanel, { type DriverNoteRecord } from '@/components/biuro/BiuroDriverNotesPanel';
import BiuroOrderCompliancePanel from '@/components/biuro/BiuroOrderCompliancePanel';
import BiuroDecisionMessenger from '@/components/biuro/BiuroDecisionMessenger';
import BiuroV2SiteSettlementModal from '@/components/biuro/BiuroV2SiteSettlementModal';
import type { SystemOrderRecord } from '@/lib/biuro/order-compliance';
import type { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import type { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import type { VendorCatalogItem } from '@/types/biuro/vendorCatalog.types';
import type { SiteExpenseRecord } from '@/types/biuro/siteExpense.types';
import type { BiuroUploadMode } from '@/types/biuro/recoveryQueue.types';
import { sanitizePolishErpArtifacts } from '@/lib/pdf/polish-erp-sanitizer';
import { getDocumentNatureMeta, getSiteConfidenceMeta } from '@/lib/biuro/document-labels';
import { doesWzMatchLocalQuery } from '@/lib/biuro/wz-search';
import { getBiuroAuthHeaders } from '@/lib/biuro/client-auth';

interface IngestHistoryRecord {
  id: string;
  file_name: string;
  file_size?: number;
  sha256?: string | null;
  document_type?: string;
  document_number?: string | null;
  document_numbers?: string[];
  document_category?: string;
  vendor_name?: string | null;
  status?: string;
  processed_at?: string;
}

interface BatchQueueItem {
  id: string;
  fileName: string;
  fileSize: number;
  status: 'PENDING' | 'PROCESSING' | 'DONE' | 'QUEUED' | 'DUPLICATE' | 'ERROR';
  docType?: string;
  docNumber?: string;
  docCategory?: string;
  message?: string;
}

type MainTab =
  | 'ingest_lab'
  | 'decision_messenger'
  | 'saved_wz'
  | 'invoices'
  | 'driver_notes'
  | 'sites_tree'
  | 'expenses'
  | 'order_compliance'
  | 'final_audit'
  | 'ai_tests'
  | 'vendors'
  | 'materials_catalog'
  | 'settings'
  | 'logs_arch'
  | 'vendor_rules';

interface SiteOption {
  id: string;
  name: string;
  location?: string;
  status?: string;
}

export default function BiuroPage() {
  const { user, firebaseUser } = useAuth();
  const [activeTab, setActiveTab] = useState<MainTab>('sites_tree');
  const [engineMode, setEngineMode] = useState<'V1' | 'V2'>('V1');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('pesam_biuro_engine_mode');
      if (saved === 'V1' || saved === 'V2') {
        setEngineMode(saved);
      }
    } catch {
      // ignore localStorage errors in restricted contexts
    }
  }, []);

  const handleSelectEngineMode = useCallback((nextMode: 'V1' | 'V2') => {
    setEngineMode(nextMode);
    if (nextMode === 'V1') {
      setV2SettleTarget(null);
    }
    try {
      window.localStorage.setItem('pesam_biuro_engine_mode', nextMode);
    } catch {
      // ignore localStorage errors
    }
  }, []);

  // Tryb importu w Biurze, opcjonalna budowa wybrana przez Monikę oraz licznik/modal kolejki "🚨 Sprawdź"
  const [biuroUploadMode, setBiuroUploadMode] = useState<BiuroUploadMode>('FINAL_INVOICE_FOR_WZ');
  const [uploadExplicitSiteId, setUploadExplicitSiteId] = useState<string>('');
  const [recoveryPendingCount, setRecoveryPendingCount] = useState<number>(0);
  const [isRecoveryModalOpen, setIsRecoveryModalOpen] = useState<boolean>(false);
  const [v2SettleTarget, setV2SettleTarget] = useState<{ siteId: string; siteName: string } | null>(null);

  // Stan przetwarzania dokumentu w Ingestion Gateway A2A
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [queuedBanner, setQueuedBanner] = useState<{ count: number; message: string } | null>(null);
  const [multiDocBanner, setMultiDocBanner] = useState<{ count: number; numbers: string[] } | null>(null);
  const [currentPayload, setCurrentPayload] = useState<CanonicalIngestPayload | null>(null);
  const [currentReconciled, setCurrentReconciled] = useState<ReconciledDelivery | null>(null);
  const [currentInvoiceReconciliation, setCurrentInvoiceReconciliation] = useState<KSeFMatchResult | null>(null);
  const [a2aMeta, setA2aMeta] = useState<any>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);

  // Modal wklejania JSON
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pastedJsonText, setPastedJsonText] = useState('');

  // Rzeczywiste dane z Firestore (bez sztucznych baz)
  const [savedDeliveries, setSavedDeliveries] = useState<ReconciledDelivery[]>([]);
  const [savedInvoices, setSavedInvoices] = useState<SavedInvoiceRecord[]>([]);
  const [driverNotes, setDriverNotes] = useState<DriverNoteRecord[]>([]);
  const [siteExpenses, setSiteExpenses] = useState<SiteExpenseRecord[]>([]);
  const [closedMonths, setClosedMonths] = useState<string[]>([]);
  const [systemOrders, setSystemOrders] = useState<SystemOrderRecord[]>([]);
  const [ingestHistory, setIngestHistory] = useState<IngestHistoryRecord[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>([]);
  const [pendingDupPrompt, setPendingDupPrompt] = useState<{ files: File[]; duplicateNames: string[] } | null>(null);
  const [wzCategoryFilter, setWzCategoryFilter] = useState<'ALL' | 'MATERIAL_PURCHASE' | 'SUBCONTRACTOR_SERVICE'>('ALL');
  const [wzModeToggle, setWzModeToggle] = useState<'ALL' | 'NEEDS_SITE'>('ALL');
  const [wzVendorFilter, setWzVendorFilter] = useState<string>('');
  const [wzSiteFilter, setWzSiteFilter] = useState<string>('');
  const [wzStatusFilter, setWzStatusFilter] = useState<string>('ALL');
  const [wzSearch, setWzSearch] = useState<string>('');
  const [wzSortBy, setWzSortBy] = useState<'DATE_DESC' | 'NET_DESC' | 'NET_ASC'>('DATE_DESC');
  const [semanticWzMatches, setSemanticWzMatches] = useState<
    Record<string, { score: number; matchedItemName?: string }>
  >({});
  const [isSemanticSearching, setIsSemanticSearching] = useState(false);
  const [editingWzSiteId, setEditingWzSiteId] = useState<string | null>(null);
  const [isAdvMenuOpen, setIsAdvMenuOpen] = useState(false);
  const [isAiTestsConfirmOpen, setIsAiTestsConfirmOpen] = useState(false);
  const [isCleanupModalOpen, setIsCleanupModalOpen] = useState(false);
  const [isCleaningUp, setIsCleaningUp] = useState(false);
  const [cleanupNotice, setCleanupNotice] = useState<string | null>(null);
  const [cleanupScopes, setCleanupScopes] = useState<{
    deliveries: boolean;
    invoices: boolean;
    driver_notes: boolean;
    ingest_history: boolean;
    recovery_queue: boolean;
    site_expenses: boolean;
    e2e_sites: boolean;
  }>({
    deliveries: true,
    invoices: true,
    driver_notes: true,
    ingest_history: true,
    recovery_queue: true,
    site_expenses: false,
    e2e_sites: true,
  });
  const [modalWzId, setModalWzId] = useState<string | null>(null);
  const [modalInvoiceKey, setModalInvoiceKey] = useState<string | null>(null);
  const [modalReturnWzId, setModalReturnWzId] = useState<string | null>(null);
  const [modalReturnInvoiceKey, setModalReturnInvoiceKey] = useState<string | null>(null);
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [vendors, setVendors] = useState<Array<{ nip: string; name?: string }>>([]);
  const [vendorRules, setVendorRules] = useState<VendorCatalogItem[]>([]);
  const [selectedVendorNip, setSelectedVendorNip] = useState<string>('');

  // Formularz dodawania nowej reguły dialektu
  const [newVendorNip, setNewVendorNip] = useState('');
  const [newVendorName, setNewVendorName] = useState('');
  const [newRawName, setNewRawName] = useState('');
  const [newCanonicalName, setNewCanonicalName] = useState('');
  const [newMultiplier, setNewMultiplier] = useState(1);
  const [newUnit, setNewUnit] = useState('m2');
  const [originalViewer, setOriginalViewer] = useState<OriginalViewerTarget | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Pobranie zapisanych WZ, bazy dostawców i listy budów z Firestore
  const loadAppData = useCallback(async () => {
    const authHeaders = await getBiuroAuthHeaders();
    await Promise.all([
      // 1. Zapisane WZ
      (async () => {
        try {
          const resDeliveries = await fetch('/api/biuro/reconciled-deliveries', {
            cache: 'no-store',
            headers: authHeaders,
          });
          const txtD = await resDeliveries.text();
          if (txtD.startsWith('{')) {
            const jsonD = JSON.parse(txtD);
            if (jsonD.success && Array.isArray(jsonD.data)) {
              setSavedDeliveries(jsonD.data);
            }
          }
        } catch {
          // zachowaj poprzednio wczytane dane przy chwilowym błędzie
        }
      })(),

      // 1b. Zapisane Faktury (z WZ / bez WZ / Podwykonawcy)
      (async () => {
        try {
          const resInv = await fetch('/api/biuro/reconciled-invoices', {
            cache: 'no-store',
            headers: authHeaders,
          });
          const txtInv = await resInv.text();
          if (txtInv.startsWith('{')) {
            const jsonInv = JSON.parse(txtInv);
            if (jsonInv.success && Array.isArray(jsonInv.data)) {
              setSavedInvoices(jsonInv.data);
            } else if (!resInv.ok) {
              console.warn('[Biuro] Nie udało się pobrać faktur:', resInv.status, jsonInv.error);
            }
          }
        } catch {
          // zachowaj poprzednio wczytane dane przy chwilowym błędzie
        }
      })(),

      // 1b2. Paragony i koszty napraw (`site_expenses`)
      (async () => {
        try {
          const resExp = await fetch('/api/site-expenses', { cache: 'no-store' });
          const txtExp = await resExp.text();
          if (txtExp.startsWith('{')) {
            const jsonExp = JSON.parse(txtExp);
            if (jsonExp.success && Array.isArray(jsonExp.data)) {
              setSiteExpenses(jsonExp.data);
            }
          }
        } catch {
          // zachowaj poprzednio wczytane dane przy chwilowym błędzie
        }
      })(),

      // 1c. Historia przetworzonych plików
      (async () => {
        try {
          const resHist = await fetch('/api/biuro/ingest-history', { cache: 'no-store' });
          const txtHist = await resHist.text();
          if (txtHist.startsWith('{')) {
            const jsonHist = JSON.parse(txtHist);
            if (jsonHist.success && Array.isArray(jsonHist.data)) {
              setIngestHistory(jsonHist.data);
            }
          }
        } catch {
          // zachowaj poprzednio wczytane dane
        }
      })(),

      // 2. Baza Dostawców & Dialektów
      (async () => {
        try {
          const resVendors = await fetch('/api/biuro/vendor-catalog', { cache: 'no-store' });
          const txtV = await resVendors.text();
          if (txtV.startsWith('{')) {
            const jsonV = JSON.parse(txtV);
            if (jsonV.success) {
              setVendors(jsonV.vendors || []);
              setVendorRules(jsonV.data || []);
              if (jsonV.vendors?.length > 0) {
                setSelectedVendorNip(prev => prev || jsonV.vendors[0].nip);
              }
            }
          }
        } catch {
          // zachowaj poprzednio wczytane dane
        }
      })(),

      // 3. Lista budów z Firestore (sites)
      (async () => {
        try {
          const q = query(collection(db, 'sites'), orderBy('name', 'asc'));
          const sitesSnap = await getDocs(q);
          const loadedSites: SiteOption[] = sitesSnap.docs.map(d => ({
            id: d.id,
            name: (d.data() as any).name || d.id,
            location: (d.data() as any).location,
            status: (d.data() as any).status,
          }));
          setSites(loadedSites);
        } catch (err) {
          console.warn('Nie udało się pobrać listy budów:', err);
        }
      })(),

      // 4. Licznik kolejki weryfikacji Biura ("🚨 Sprawdź")
      (async () => {
        try {
          const resQ = await fetch('/api/biuro/recovery-queue?countOnly=1', { cache: 'no-store' });
          const jsonQ = (await resQ.json()) as { success?: boolean; pendingCount?: number };
          if (jsonQ.success && typeof jsonQ.pendingCount === 'number') {
            setRecoveryPendingCount(jsonQ.pendingCount);
          }
        } catch {
          // ignore offline
        }
      })(),

      // 5. Meldunki kierowców (driver_wz_notes)
      (async () => {
        try {
          const resNotes = await fetch('/api/biuro/driver-note?limit=200', { cache: 'no-store' });
          const jsonNotes = (await resNotes.json()) as { success?: boolean; data?: DriverNoteRecord[] };
          if (jsonNotes.success && Array.isArray(jsonNotes.data)) {
            setDriverNotes(jsonNotes.data);
          }
        } catch {
          // ignore offline
        }
      })(),

      // 6. Zamknięte miesiące rozliczeniowe (biuro_closed_months)
      (async () => {
        try {
          const resClosed = await fetch('/api/biuro/month-closing', { cache: 'no-store' });
          const jsonClosed = (await resClosed.json()) as {
            success?: boolean;
            closed_months?: Array<{ id?: string; month_key?: string }>;
          };
          if (jsonClosed.success && Array.isArray(jsonClosed.closed_months)) {
            const keys = jsonClosed.closed_months
              .map(m => m.month_key || m.id || '')
              .filter(k => /^\d{4}-\d{2}$/.test(k));
            setClosedMonths(Array.from(new Set(keys)));
          }
        } catch {
          // ignore offline
        }
      })(),

      // 7. Zamówienia kierowników ze sklepu (kolekcja `orders` — czysto do kontroli dyscypliny)
      (async () => {
        try {
          const qOrders = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
          const ordersSnap = await getDocs(qOrders);
          const loadedOrders: SystemOrderRecord[] = ordersSnap.docs.map(docSnap => {
            const data = docSnap.data() as Record<string, any>;
            let createdAtIso = '';
            if (typeof data.createdAt === 'string') {
              createdAtIso = data.createdAt;
            } else if (data.createdAt && typeof data.createdAt.toDate === 'function') {
              createdAtIso = data.createdAt.toDate().toISOString();
            } else if (data.createdAt && typeof data.createdAt.seconds === 'number') {
              createdAtIso = new Date(data.createdAt.seconds * 1000).toISOString();
            }
            return {
              id: docSnap.id,
              orderId: data.orderId || docSnap.id,
              siteId: data.siteId || null,
              siteName: data.siteName || null,
              orderedBy: data.orderedBy || null,
              orderedByName: data.orderedByName || null,
              createdAt: createdAtIso || null,
              status: data.status || null,
              notes: data.notes || null,
              items: Array.isArray(data.items) ? data.items : [],
            };
          });
          setSystemOrders(loadedOrders);
        } catch (err) {
          console.warn('Nie udało się pobrać zamówień (orders):', err);
        }
      })(),
    ]);
  }, []);

  useEffect(() => {
    void loadAppData();
  }, [loadAppData, firebaseUser?.uid]);

  const handleRecoveryResolved = useCallback(
    async (nextPendingCount: number) => {
      setRecoveryPendingCount(nextPendingCount);
      await loadAppData();
    },
    [loadAppData]
  );

  const runSemanticWzSearch = async (queryText: string) => {
    const q = queryText.trim();
    if (q.length < 2) {
      setSemanticWzMatches({});
      return;
    }
    setIsSemanticSearching(true);
    try {
      const res = await fetch('/api/biuro/wz-semantic-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'GENERAL',
          query: q,
          vendorNip: wzVendorFilter
            ? savedDeliveries.find(d => d.parties.vendor.name === wzVendorFilter)?.parties.vendor.nip
            : undefined,
          limit: 40,
        }),
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.matches)) {
        const nextMap: Record<string, { score: number; matchedItemName?: string }> = {};
        for (const m of json.matches) {
          nextMap[m.id] = { score: m.score, matchedItemName: m.matchedItemName };
        }
        setSemanticWzMatches(nextMap);
      }
    } catch {
      // ignore
    } finally {
      setIsSemanticSearching(false);
    }
  };

  useEffect(() => {
    const q = wzSearch.trim();
    if (activeTab !== 'saved_wz' || q.length < 3) {
      setSemanticWzMatches({});
      return;
    }
    const localHasMatch = savedDeliveries.some(del => doesWzMatchLocalQuery(del, q));
    if (localHasMatch) {
      setSemanticWzMatches({});
      return;
    }
    const timer = setTimeout(() => {
      void runSemanticWzSearch(q);
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wzSearch, activeTab, savedDeliveries]);

  // Przetwarzanie pliku z pełną automatyczną orkiestracją A2A
  const processFileOrBlob = async (fileBlob: Blob, fileName: string, force = false) => {
    setIsProcessing(true);
    setUploadError(null);
    setQueuedBanner(null);
    setMultiDocBanner(null);
    setSelectedFileName(fileName);
    setCurrentPayload(null);
    setCurrentReconciled(null);
    setCurrentInvoiceReconciliation(null);
    setA2aMeta(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 180000);

    try {
      const actorLabel =
        [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Biuro';
      const formData = new FormData();
      formData.append('file', fileBlob, fileName);
      formData.append('biuroUploadMode', biuroUploadMode);
      formData.append('driverName', actorLabel);
      if (uploadExplicitSiteId) {
        const chosenUploadSite = sites.find(s => s.id === uploadExplicitSiteId);
        if (chosenUploadSite) {
          formData.append('explicitSiteId', chosenUploadSite.id);
          formData.append('explicitSiteName', chosenUploadSite.name);
        }
      }
      if (user?.uid) formData.append('submittedByUid', user.uid);
      if (force) formData.append('force', 'true');

      const authHeaders = await getBiuroAuthHeaders();
      const res = await fetch('/api/biuro/process-document', {
        method: 'POST',
        headers: authHeaders,
        body: formData,
        signal: controller.signal,
      });

      const responseText = await res.text();
      let json: any = null;
      try {
        json = JSON.parse(responseText);
      } catch {
        throw new Error(`Serwer zwrócił nieoczekiwaną odpowiedź: ${responseText.slice(0, 120)}...`);
      }

      if (!res.ok || !json.success) {
        throw new Error(json.error || json.details || 'Błąd podczas przetwarzania dokumentu przez agentów A2A.');
      }

      if (json.duplicate) {
        setUploadError(json.message || `Plik "${fileName}" był już wcześniej przetworzony.`);
        await loadAppData();
        return;
      }

      const queuedCount = Number(json.queued_for_biuro_count || 0);
      if (queuedCount > 0) {
        setQueuedBanner({
          count: queuedCount,
          message:
            queuedCount === 1
              ? `Dokument "${fileName}" wymaga weryfikacji w kolejce „🚨 Sprawdź” (nowy kontrahent, kolizja duplikatu lub rozbieżność >1.5%). Nie nadpisano danych księgowych.`
              : `${queuedCount} dokumenty z "${fileName}" trafiły do kolejki „🚨 Sprawdź” do potwierdzenia.`,
        });
      }

      const payload = json.data as CanonicalIngestPayload | null;
      if (payload) {
        if (payload.document?.seller?.name) {
          payload.document.seller.name = sanitizePolishErpArtifacts(payload.document.seller.name);
        }
        if (payload.document?.buyer?.name) {
          payload.document.buyer.name = sanitizePolishErpArtifacts(payload.document.buyer.name);
        }
        payload.items = (payload.items || []).map(it => ({
          ...it,
          raw_name: sanitizePolishErpArtifacts(it.raw_name)
        }));
      }

      setCurrentPayload(payload);
      setCurrentReconciled(json.reconciled_delivery || null);
      setCurrentInvoiceReconciliation(json.invoice_reconciliation || null);
      setA2aMeta(json.a2a_meta);

      if (json.multi_document && json.processed_count > 1) {
        setUploadError(null);
        setMultiDocBanner({
          count: json.processed_count,
          numbers: Array.isArray(json.extracted_numbers) ? json.extracted_numbers : [],
        });
      }

      // Odśwież dane z Firestore (zapisane WZ oraz nowo nauczone reguły dostawców)
      await loadAppData();
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setUploadError('Przekroczono czas oczekiwania (180s) na odpowiedź serwera A2A. Sprawdź szczegóły w zakładce „Logi A2A”.');
      } else {
        setUploadError(err.message || 'Wystąpił błąd podczas analizy pliku.');
      }
    } finally {
      clearTimeout(timeoutId);
      setIsProcessing(false);
    }
  };

  // Masowy import wielu plików (20-30 WZ / Faktur naraz) z kontrolowaną współbieżnością
  const runBatchUpload = async (files: File[], force = false) => {
    if (files.length === 0) return;
    setPendingDupPrompt(null);
    setUploadError(null);
    setQueuedBanner(null);
    setMultiDocBanner(null);

    if (files.length === 1) {
      setBatchQueue([]);
      await processFileOrBlob(files[0], files[0].name, force);
      return;
    }

    setCurrentPayload(null);
    setCurrentReconciled(null);
    setCurrentInvoiceReconciliation(null);
    setA2aMeta(null);

    const initialQueue: BatchQueueItem[] = files.map((f, idx) => ({
      id: `${Date.now()}-${idx}-${f.name}`,
      fileName: f.name,
      fileSize: f.size,
      status: 'PENDING',
    }));
    setBatchQueue(initialQueue);
    setIsProcessing(true);

    const CONCURRENCY = 2;
    let cursor = 0;
    const actorLabel =
      [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Biuro';

    const worker = async () => {
      while (cursor < files.length) {
        const idx = cursor++;
        const file = files[idx];
        const itemId = initialQueue[idx].id;

        setBatchQueue(prev =>
          prev.map(it => (it.id === itemId ? { ...it, status: 'PROCESSING' } : it))
        );

        try {
          const formData = new FormData();
          formData.append('file', file, file.name);
          formData.append('biuroUploadMode', biuroUploadMode);
          formData.append('driverName', actorLabel);
          if (user?.uid) formData.append('submittedByUid', user.uid);
          if (force) formData.append('force', 'true');

          const authHeaders = await getBiuroAuthHeaders();
          const res = await fetch('/api/biuro/process-document', {
            method: 'POST',
            headers: authHeaders,
            body: formData,
          });
          const json = await res.json();

          if (!res.ok || !json.success) {
            throw new Error(json.error || json.details || 'Błąd przetwarzania');
          }

          if (json.duplicate) {
            setBatchQueue(prev =>
              prev.map(it =>
                it.id === itemId
                  ? {
                      ...it,
                      status: 'DUPLICATE',
                      docNumber: json.existing?.document_number || undefined,
                      message: json.message || 'Duplikat — pominięto',
                    }
                  : it
              )
            );
          } else if (Number(json.queued_for_biuro_count || 0) > 0 && !json.reconciled_delivery && !json.invoice_reconciliation) {
            const payload = json.data as CanonicalIngestPayload | null;
            setBatchQueue(prev =>
              prev.map(it =>
                it.id === itemId
                  ? {
                      ...it,
                      status: 'QUEUED',
                      docType: payload?.document?.type || 'DOKUMENT',
                      docNumber: payload?.document?.number || undefined,
                      message: 'Trafiło do kolejki 🚨 Sprawdź',
                    }
                  : it
              )
            );
          } else {
            const payload = json.data as CanonicalIngestPayload;
            const docCategory =
              json.invoice_reconciliation?.invoice_category ||
              json.reconciled_delivery?.metadata?.document_category ||
              payload?.document?.invoice_category ||
              'MATERIAL_PURCHASE';
            setBatchQueue(prev =>
              prev.map(it =>
                it.id === itemId
                  ? {
                      ...it,
                      status: 'DONE',
                      docType: payload?.document?.type || 'DOKUMENT',
                      docNumber:
                        json.multi_document && json.processed_count > 1
                          ? `${json.processed_count} dok. (${(json.extracted_numbers || []).slice(0, 2).join(', ')}...)`
                          : payload?.document?.number || undefined,
                      docCategory,
                    }
                  : it
              )
            );
          }
        } catch (err: any) {
          setBatchQueue(prev =>
            prev.map(it =>
              it.id === itemId
                ? { ...it, status: 'ERROR', message: err?.message || 'Błąd sieci' }
                : it
            )
          );
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, files.length) }, () => worker()));
    setIsProcessing(false);
    await loadAppData();
  };

  const handleIncomingFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const knownNames = new Set(ingestHistory.map(h => h.file_name));
    const duplicateNames = files.filter(f => knownNames.has(f.name)).map(f => f.name);

    if (duplicateNames.length > 0) {
      setPendingDupPrompt({ files, duplicateNames });
      return;
    }

    await runBatchUpload(files, false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await handleIncomingFiles(e.target.files);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePasteSubmit = async () => {
    if (!pastedJsonText.trim()) return;
    setIsPasteModalOpen(false);
    const blob = new Blob([pastedJsonText.trim()], { type: 'application/json' });
    await processFileOrBlob(blob, 'wklejony_dokument_ksef.json');
  };

  // Usunięcie WZ z Firestore
  const handleDeleteWz = async (reconciliationId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!confirm(`Czy na pewno chcesz trwale usunąć dokument WZ (${reconciliationId})?`)) return;

    try {
      const res = await fetch(`/api/biuro/reconciled-deliveries?id=${encodeURIComponent(reconciliationId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setSavedDeliveries(prev => prev.filter(d => d.reconciliation_id !== reconciliationId));
        if (modalWzId === reconciliationId) setModalWzId(null);
      }
    } catch (err) {
      console.error('Błąd podczas usuwania WZ:', err);
    }
  };

  // Szybkie zatwierdzenie WZ w tabeli / modalu
  const handleApproveWzQuick = async (reconciliationId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      const res = await fetch('/api/biuro/reconciled-deliveries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reconciliation_id: reconciliationId, approve_hitl: true }),
      });
      if (res.ok) {
        await loadAppData();
      }
    } catch (err) {
      console.error('Błąd podczas zatwierdzania WZ:', err);
    }
  };

  // Zmiana przypisanej budowy dla WZ
  const handleChangeWzSite = async (reconciliationId: string, siteId: string, e?: React.ChangeEvent<HTMLSelectElement>) => {
    if (e) e.stopPropagation();
    const chosenSite = sites.find(s => s.id === siteId);
    const targetSiteName = chosenSite ? chosenSite.name : 'Nie przypisano';

    // Optymistyczna aktualizacja UI
    setSavedDeliveries(prev => prev.map(d => {
      if (d.reconciliation_id === reconciliationId) {
        return {
          ...d,
          parties: {
            ...d.parties,
            target_site_id: siteId || null,
            target_site: targetSiteName,
          }
        };
      }
      return d;
    }));
    setEditingWzSiteId(null);

    try {
      const res = await fetch('/api/biuro/reconciled-deliveries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reconciliation_id: reconciliationId,
          target_site_id: siteId || null,
          target_site: targetSiteName,
          reconcile_vendor_invoices: true,
        }),
      });
      if (res.ok) {
        await loadAppData();
      }
    } catch (err) {
      console.error('Błąd aktualizacji budowy:', err);
    }
  };

  // Dodanie nowej reguły dialektu
  const handleAddVendorRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetNip = (newVendorNip || selectedVendorNip).replace(/\D/g, '');
    if (!targetNip || !newRawName || !newCanonicalName) return;

    const newRule: VendorCatalogItem = {
      vendor_nip: targetNip,
      vendor_raw_name: newRawName,
      clean_lookup_key: newRawName.toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
      vendor_invoiced_unit: 'szt',
      canonical_product_id: `MAT-CUSTOM-${Date.now()}`,
      canonical_name: newCanonicalName,
      pesam_accounting_unit: newUnit as any,
      conversion_rule: {
        multiplier: Number(newMultiplier) || 1,
        formula: `1 szt = ${newMultiplier} ${newUnit}`,
        operation: 'MULTIPLY'
      },
      confidence_score: 1.0,
      learned_source: 'HUMAN_VERIFIED',
      usage_count: 1,
      last_used_at: new Date().toISOString()
    };

    try {
      await fetch('/api/biuro/vendor-catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newRule, vendorName: newVendorName || undefined })
      });
      setNewRawName('');
      setNewCanonicalName('');
      setNewVendorNip('');
      setNewVendorName('');
      await loadAppData();
      setSelectedVendorNip(targetNip);
    } catch (err) {
      console.error('Błąd zapisu reguły:', err);
    }
  };

  // Usunięcie reguły dialektu z Firestore
  const handleDeleteVendorRule = async (nip: string, cleanLookupKey: string) => {
    if (!confirm(`Czy na pewno chcesz usunąć regułę "${cleanLookupKey}" dla NIP ${nip}?`)) return;

    try {
      const res = await fetch(`/api/biuro/vendor-catalog?nip=${encodeURIComponent(nip)}&key=${encodeURIComponent(cleanLookupKey)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        await loadAppData();
      }
    } catch (err) {
      console.error('Błąd usuwania reguły:', err);
    }
  };

  const unassignedWzCount = savedDeliveries.filter(d => !d.parties?.target_site_id).length;
  const isAdvancedTabActive =
    activeTab === 'vendors' ||
    activeTab === 'materials_catalog' ||
    activeTab === 'settings' ||
    activeTab === 'vendor_rules' ||
    activeTab === 'logs_arch';

  const modalWz = modalWzId
    ? savedDeliveries.find(d => d.reconciliation_id === modalWzId) || null
    : null;
  const modalInvoice = modalInvoiceKey
    ? savedInvoices.find(
        inv => (inv.id || inv.invoice_number) === modalInvoiceKey || inv.invoice_number === modalInvoiceKey
      ) || null
    : null;

  return (
    <div className="space-y-6 pb-12 font-sans max-w-7xl mx-auto">
      {/* ── NAGŁÓWEK MODUŁU BIURO + PRZEŁĄCZNIK SILNIKA V1 / V2 ── */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Obieg dokumentów i rozliczenia budów
          </h1>
          <p className="text-xs text-slate-500">
            Wgrywaj dokumenty, przypisuj WZ do budów, rozliczaj faktury oraz przeglądaj powiązania na projektach.
          </p>
        </div>

        {/* Wyraźny globalny przełącznik silnika dopasowań V1 vs V2 */}
        <div className="flex flex-col items-start lg:items-end gap-1.5">
          <div
            role="group"
            aria-label="Wybór silnika rozliczeń Biura"
            className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-1 shadow-xs"
          >
            <button
              type="button"
              onClick={() => handleSelectEngineMode('V1')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
                engineMode === 'V1'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <span>⚙️</span>
              <span>Silnik V1 (Klasyczny)</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectEngineMode('V2')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer flex items-center gap-1.5 ${
                engineMode === 'V2'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-indigo-800 hover:bg-indigo-50'
              }`}
            >
              <span>🧠</span>
              <span>Silnik V2 (Graf & Mózg)</span>
            </button>
          </div>
          <div
            className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${
              engineMode === 'V2'
                ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            {engineMode === 'V2'
              ? 'Tryb V2: aktywne Nici powiązań, Metadane, Mózg V2 oraz „Rozlicz budowę (V2)”. Wgrane dokumenty są wspólne dla V1 i V2.'
              : 'Tryb V1: klasyczny obieg i parowanie bez modułów V2. Wgrane dokumenty są wspólne i od razu dostępne także dla V2.'}
          </div>
        </div>
      </div>

      {/* ── PASEK ZAKŁADEK POD LINIĄ + MENU ZAAWANSOWANE ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-1 -mb-px">
          <button
            type="button"
            onClick={() => { setActiveTab('ingest_lab'); setIsAdvMenuOpen(false); }}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'ingest_lab'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <span>↑</span>
            <span>Wgraj dokumenty</span>
          </button>

          {(() => {
            const messengerCount = savedInvoices.filter(
              inv =>
                (!inv.target_site_id && inv.overall_status !== 'SUBCONTRACTOR_SERVICE_APPROVED') ||
                inv.overall_status === 'PRICE_DISCREPANCY' ||
                inv.overall_status === 'PARTIAL_MATCH' ||
                inv.overall_status === 'MISSING_WZ_ITEMS' ||
                inv.billing_bucket === 'NEEDS_CLASSIFICATION'
            ).length;
            return (
              <button
                type="button"
                onClick={() => { setActiveTab('decision_messenger'); setIsAdvMenuOpen(false); }}
                className={`px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ${
                  activeTab === 'decision_messenger'
                    ? 'border-rose-600 text-rose-700'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                <span>💬 Messenger Decyzji</span>
                {messengerCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-mono text-[10px] font-black">
                    {messengerCount}
                  </span>
                )}
              </button>
            );
          })()}

          <button
            type="button"
            onClick={() => { setActiveTab('saved_wz'); setIsAdvMenuOpen(false); }}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'saved_wz'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <span>Dokumenty WZ</span>
            <span className="font-mono text-[11px] text-slate-500">{savedDeliveries.length}</span>
            {unassignedWzCount > 0 && (
              <span className="font-mono text-[11px] font-bold text-amber-600">
                · {unassignedWzCount} do wyboru
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('invoices'); setIsAdvMenuOpen(false); }}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'invoices'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <span>Faktury</span>
            <span className="font-mono text-[11px] text-slate-500">{savedInvoices.length}</span>
          </button>

          {(() => {
            const openAllNotesCount = driverNotes.filter(n => !n.matched_document_no).length;
            return (
              <button
                type="button"
                onClick={() => { setActiveTab('driver_notes'); setIsAdvMenuOpen(false); }}
                className={`px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ${
                  activeTab === 'driver_notes'
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                <span>Meldunki kierowców</span>
                <span className="font-mono text-[11px] text-slate-500">{driverNotes.length}</span>
                {openAllNotesCount > 0 && (
                  <span className="font-mono text-[11px] font-bold text-amber-600">
                    · {openAllNotesCount} czeka
                  </span>
                )}
              </button>
            );
          })()}

          <button
            type="button"
            onClick={() => { setActiveTab('sites_tree'); setIsAdvMenuOpen(false); }}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'sites_tree'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <span>Budowy i dopasowania</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('expenses'); setIsAdvMenuOpen(false); }}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'expenses'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <span>Paragony i Naprawy</span>
            <span className="font-mono text-[11px] text-slate-500">{siteExpenses.length}</span>
            {siteExpenses.filter(e => e.approval_status === 'PENDING_CONSERVATOR').length > 0 && (
              <span className="font-mono text-[11px] font-bold text-amber-600">
                · {siteExpenses.filter(e => e.approval_status === 'PENDING_CONSERVATOR').length} do akceptacji
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('order_compliance'); setIsAdvMenuOpen(false); }}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'order_compliance'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <span>🛒 Zamówienia vs Zakupy</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('final_audit'); setIsAdvMenuOpen(false); }}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'final_audit'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            <span>Ostateczne sprawdzenie</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsAdvMenuOpen(false);
              if (activeTab !== 'ai_tests') {
                setIsAiTestsConfirmOpen(true);
              }
            }}
            className={`ml-1 mb-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'ai_tests'
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
            }`}
            title="Panel testów AI (kosztowne wywołania modeli)"
          >
            <span>🧪</span>
            <span>Testy</span>
          </button>

          {(() => {
            const openKsefNotesCount = driverNotes.filter(
              n => !n.matched_document_no && n.purchase_mode === 'DIRECT_KSEF'
            ).length;
            const pendingPairingAlertsCount = savedInvoices.filter(
              inv => Boolean(inv.pending_monika_alert) && !inv.biuro_verified?.is_verified
            ).length;
            const totalCheckCount = recoveryPendingCount + openKsefNotesCount + pendingPairingAlertsCount;
            return (
              <button
                type="button"
                onClick={() => {
                  setIsAdvMenuOpen(false);
                  setIsRecoveryModalOpen(true);
                }}
                className={`ml-1 mb-1.5 px-3.5 py-1.5 rounded-lg text-xs font-black border transition cursor-pointer flex items-center gap-1.5 ${
                  totalCheckCount > 0
                    ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700 shadow-md ring-2 ring-rose-300 animate-pulse'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                }`}
                title="Kolejka wyjątków do weryfikacji przez Biuro oraz zgłoszenia kierowców na KSeF"
              >
                <span>🚨</span>
                <span>Sprawdź ({totalCheckCount})</span>
              </button>
            );
          })()}

          <button
            type="button"
            onClick={() => {
              setIsAdvMenuOpen(false);
              setCleanupNotice(null);
              setIsCleanupModalOpen(true);
            }}
            className="ml-1 mb-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 bg-white text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 transition cursor-pointer flex items-center gap-1.5"
            title="Wyczyść wybrane dane robocze Biura (WZ, faktury, meldunki, historię plików, kolejkę Sprawdź)"
          >
            <span>🧹</span>
            <span>Wyczyść</span>
          </button>
        </div>

        {/* Menu rozwijane Zaawansowane */}
        <div className="relative pb-2">
          <button
            type="button"
            onClick={() => setIsAdvMenuOpen(v => !v)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
              isAdvancedTabActive
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span>Zaawansowane</span>
            <span className="text-[10px]">{isAdvMenuOpen ? '▴' : '▾'}</span>
          </button>

          {isAdvMenuOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-40">
              {[
                { id: 'vendors' as MainTab, label: `Baza dostawców i aliasy (${vendors.length})` },
                { id: 'materials_catalog' as MainTab, label: 'Reguły normalizacji jednostek' },
                { id: 'settings' as MainTab, label: 'Ustawienia i progi decyzyjne' },
                { id: 'vendor_rules' as MainTab, label: 'Reguły dostawców (AI)' },
                { id: 'logs_arch' as MainTab, label: 'Logi i architektura systemu' },
              ].map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setIsAdvMenuOpen(false);
                  }}
                  className={`w-full text-left px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                    activeTab === item.id
                      ? 'bg-blue-50 text-blue-700 font-bold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── WIDOK 1B: ZUNIFIKOWANY MESSENGER DECYZJI (SPLIT-VIEW HD 1:1) ── */}
      {activeTab === 'decision_messenger' && (
        <BiuroDecisionMessenger
          invoices={savedInvoices}
          deliveries={savedDeliveries}
          sites={sites}
          v2Enabled={engineMode === 'V2'}
          onRefresh={() => void loadAppData()}
          onOpenInvoiceModal={(inv) => setModalInvoiceKey(inv.id || inv.invoice_number)}
        />
      )}

      {/* ── WIDOK 1: INGESTIA & AGENT OBSERVABILITY ── */}
      {activeTab === 'ingest_lab' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Wprowadź dokument WZ lub fakturę (Automatyczny Potok 8 Agentów)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upuść plik PDF, skan z telefonu lub XML/JSON KSeF. System automatycznie rozpozna pozycje, dopasuje budowę z Twojej listy, przeliczy jednostki i zapisze dokument w bazie.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 shrink-0">
                Wspólna baza: dokumenty widoczne od razu w V1 i V2
              </span>
            </div>

            {/* 2 wyraźne tryby importu w Biurze */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setBiuroUploadMode('FINAL_INVOICE_FOR_WZ')}
                className={`rounded-xl border-2 p-3.5 text-left transition cursor-pointer ${
                  biuroUploadMode === 'FINAL_INVOICE_FOR_WZ'
                    ? 'border-blue-600 bg-blue-50/70 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900">
                    🧾 Faktura końcowa (rozliczająca WZ)
                  </span>
                  {biuroUploadMode === 'FINAL_INVOICE_FOR_WZ' && (
                    <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                      Wybrano
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-600 mt-1">
                  Faktura zbiorcza / końcowa z hurtowni — paruje się z dokumentami WZ z budów.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setBiuroUploadMode('DIRECT_DOCUMENT')}
                className={`rounded-xl border-2 p-3.5 text-left transition cursor-pointer ${
                  biuroUploadMode === 'DIRECT_DOCUMENT'
                    ? 'border-emerald-600 bg-emerald-50/70 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900">
                    📦 Dokument bezpośredni (WZ / Paragon / Faktura bez WZ)
                  </span>
                  {biuroUploadMode === 'DIRECT_DOCUMENT' && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                      Wybrano
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-600 mt-1">
                  Skan WZ, paragon lub faktura bezpośrednia bez WZ (zapis od razu na budowę).
                </p>
              </button>
            </div>

            {/* Opcjonalny wybór budowy przez Monikę przy imporcie faktur końcowych / KSeF */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <div className="text-xs font-bold text-slate-800">
                  🏗️ Przypisanie budowy dla wgrywanych dokumentów (opcjonalne)
                </div>
                <p className="text-[11px] text-slate-500">
                  Zostaw „Wykryj z opisu KSeF/dokumentu”, jeśli faktura ma nazwę budowy w opisie — lub wybierz od razu konkretną budowę.
                </p>
              </div>
              <select
                value={uploadExplicitSiteId}
                onChange={e => setUploadExplicitSiteId(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 min-w-[220px]"
              >
                <option value="">✨ Wykryj automatycznie z opisu</option>
                {sites.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={async (e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                  await handleIncomingFiles(e.dataTransfer.files);
                }
              }}
              className={`border-2 border-dashed rounded-2xl p-6 transition text-center space-y-4 ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/70 scale-[1.01]'
                  : 'border-blue-200 hover:border-blue-400 bg-blue-50/20'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.webp,.xml,.json,.mp3,.m4a,.wav"
                onChange={handleFileUpload}
                className="hidden"
                id="biuro-file-input"
              />

              <div className="space-y-1">
                <span className="text-3xl block">📤</span>
                <h3 className="font-extrabold text-slate-800 text-sm">
                  Przeciągnij pliki WZ lub faktury tutaj (nawet 20–30 naraz) albo wybierz z dysku
                </h3>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                  PDF cyfrowy (Fast-Path), skan z kabiny (Vision), XML KSeF lub notatka audio kierowcy. System automatycznie pilnuje duplikatów.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <label
                  htmlFor="biuro-file-input"
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow cursor-pointer transition flex items-center gap-1.5 active:scale-95"
                >
                  <span>📁</span>
                  <span>Wybierz pliki z dysku</span>
                </label>

                <button
                  type="button"
                  onClick={() => setIsPasteModalOpen(true)}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl shadow cursor-pointer transition flex items-center gap-1.5 active:scale-95 border border-slate-700"
                >
                  <span>📋</span>
                  <span>Wklej JSON</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowHistory(v => !v)}
                  className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl shadow-sm cursor-pointer transition flex items-center gap-1.5 border border-slate-300"
                >
                  <span>🗂️</span>
                  <span>Historia plików ({ingestHistory.length})</span>
                </button>
              </div>

              {pendingDupPrompt && (
                <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl max-w-2xl mx-auto text-left space-y-3">
                  <div className="text-xs font-extrabold text-amber-950 flex items-center gap-2">
                    <span>⚠️</span>
                    <span>Wykryto pliki o nazwach już obecnych w historii ({pendingDupPrompt.duplicateNames.length} z {pendingDupPrompt.files.length}):</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {pendingDupPrompt.duplicateNames.slice(0, 8).map((name) => (
                      <span key={name} className="px-2 py-0.5 bg-white border border-amber-200 rounded font-mono text-[11px] text-amber-900">
                        {name}
                      </span>
                    ))}
                    {pendingDupPrompt.duplicateNames.length > 8 && (
                      <span className="text-[11px] text-amber-800 font-semibold">
                        +{pendingDupPrompt.duplicateNames.length - 8} kolejnych...
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const dupSet = new Set(pendingDupPrompt.duplicateNames);
                        const onlyNew = pendingDupPrompt.files.filter(f => !dupSet.has(f.name));
                        if (onlyNew.length === 0) {
                          setPendingDupPrompt(null);
                          setUploadError('Wszystkie wybrane pliki zostały już wcześniej przetworzone.');
                          return;
                        }
                        runBatchUpload(onlyNew, false);
                      }}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer transition"
                    >
                      ✅ Pomiń duplikaty i wgraj tylko nowe ({pendingDupPrompt.files.length - pendingDupPrompt.duplicateNames.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => runBatchUpload(pendingDupPrompt.files, true)}
                      className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl cursor-pointer transition"
                    >
                      🔄 Przetwórz wszystkie mimo to
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDupPrompt(null)}
                      className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold rounded-xl cursor-pointer transition"
                    >
                      Anuluj
                    </button>
                  </div>
                </div>
              )}

              {uploadError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl max-w-lg mx-auto">
                  ⚠️ {uploadError}
                </div>
              )}

              {queuedBanner && (
                <div className="p-4 bg-amber-50 border border-amber-300 text-amber-950 text-xs rounded-2xl max-w-2xl mx-auto text-left flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-black">🚨 Przekazano do kolejki weryfikacji Biura ({queuedBanner.count})</div>
                    <p className="text-amber-900 mt-0.5">{queuedBanner.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsRecoveryModalOpen(true)}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer shrink-0"
                  >
                    Otwórz 🚨 Sprawdź
                  </button>
                </div>
              )}

              {multiDocBanner && (
                <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs rounded-2xl max-w-2xl mx-auto text-left space-y-2 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold flex items-center gap-2">
                      <span>📚</span>
                      <span>Rozpoznano i zapisano {multiDocBanner.count} dokumentów z jednego pliku PDF</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setMultiDocBanner(null)}
                      className="px-2 py-0.5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  {multiDocBanner.numbers.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {multiDocBanner.numbers.map((num, idx) => (
                        <span
                          key={`${num}-${idx}`}
                          className="px-2 py-0.5 bg-white border border-emerald-200 rounded font-mono text-[11px] font-bold text-emerald-900"
                        >
                          {num}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {isProcessing && batchQueue.length === 0 && (
                <div className="p-4 bg-white border border-blue-200 rounded-2xl max-w-lg mx-auto shadow-sm space-y-2 animate-pulse text-center">
                  <div className="flex items-center justify-center gap-2 text-xs font-bold text-blue-700">
                    <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                    <span>Automatyczna orkiestracja 8 agentów A2A w toku...</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Plik: <b className="text-slate-800 font-mono">{selectedFileName}</b>
                  </p>
                </div>
              )}

              {batchQueue.length > 0 && (() => {
                const doneCount = batchQueue.filter(i => i.status === 'DONE' || i.status === 'QUEUED' || i.status === 'DUPLICATE' || i.status === 'ERROR').length;
                const okCount = batchQueue.filter(i => i.status === 'DONE').length;
                const queuedCount = batchQueue.filter(i => i.status === 'QUEUED').length;
                const dupCount = batchQueue.filter(i => i.status === 'DUPLICATE').length;
                const errCount = batchQueue.filter(i => i.status === 'ERROR').length;
                const pct = Math.round((doneCount / batchQueue.length) * 100);
                return (
                  <div className="p-4 bg-white border border-slate-200 rounded-2xl max-w-3xl mx-auto text-left space-y-3 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-extrabold text-slate-900">
                        📦 Masowy import dokumentów: {doneCount} / {batchQueue.length} ({pct}%)
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-bold">
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">✅ Zapisano: {okCount}</span>
                        {queuedCount > 0 && <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800">🚨 Do Sprawdź: {queuedCount}</span>}
                        {dupCount > 0 && <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">⚠️ Duplikaty: {dupCount}</span>}
                        {errCount > 0 && <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800">❌ Błędy: {errCount}</span>}
                        {!isProcessing && (
                          <button
                            type="button"
                            onClick={() => setBatchQueue([])}
                            className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                          >
                            ✕ Zamknij
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 transition-all duration-300" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl">
                      {batchQueue.map(item => {
                        const nature = getDocumentNatureMeta(item.docCategory);
                        return (
                          <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0 flex items-center gap-2">
                              <span className="font-mono truncate font-semibold text-slate-800">{item.fileName}</span>
                              {item.docType && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                                  {item.docType} {item.docNumber ? `• ${item.docNumber}` : ''}
                                </span>
                              )}
                              {item.status === 'DONE' && (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${nature.badgeClass}`}>
                                  {nature.shortLabel}
                                </span>
                              )}
                            </div>
                            <div className="shrink-0 font-bold text-[11px]">
                              {item.status === 'PENDING' && <span className="text-slate-400">⏳ W kolejce</span>}
                              {item.status === 'PROCESSING' && <span className="text-blue-600">⚙️ Przetwarzanie...</span>}
                              {item.status === 'DONE' && <span className="text-emerald-700">✅ Zapisano</span>}
                              {item.status === 'QUEUED' && <span className="text-rose-700">🚨 Do Sprawdź</span>}
                              {item.status === 'DUPLICATE' && <span className="text-amber-700">⚠️ Duplikat</span>}
                              {item.status === 'ERROR' && <span className="text-rose-600" title={item.message}>❌ {item.message || 'Błąd'}</span>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            {showHistory && (
              <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-slate-800">
                    🗂️ Historia przetworzonych plików (`biuro_ingest_history`)
                  </div>
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Szukaj nazwy pliku lub numeru..."
                    className="px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs w-full sm:w-64"
                  />
                </div>
                {ingestHistory.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">Brak zapisanych plików w historii.</p>
                ) : (
                  <div className="max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {ingestHistory
                      .filter(h => {
                        const q = historySearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          h.file_name.toLowerCase().includes(q) ||
                          (h.document_number || '').toLowerCase().includes(q) ||
                          (h.document_numbers || []).some(n => n.toLowerCase().includes(q)) ||
                          (h.vendor_name || '').toLowerCase().includes(q)
                        );
                      })
                      .map(h => {
                        const nature = getDocumentNatureMeta(h.document_category);
                        return (
                          <div key={h.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="font-mono font-bold text-slate-800 truncate max-w-[240px]">{h.file_name}</span>
                              {h.document_type && (
                                <span className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded font-mono text-[10px] font-bold">
                                  {h.document_type}
                                </span>
                              )}
                              {(h.document_numbers?.length || h.document_number) && (
                                <span className="font-mono text-[11px] text-blue-700 font-bold">
                                  {h.document_numbers && h.document_numbers.length > 1
                                    ? h.document_numbers.join(', ')
                                    : h.document_number}
                                </span>
                              )}
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${nature.badgeClass}`}>
                                {nature.shortLabel}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500">
                              <span className="font-mono">
                                {h.processed_at ? new Date(h.processed_at).toLocaleString('pl-PL') : ''}
                              </span>
                              <button
                                type="button"
                                title="Usuń z historii (pozwoli ponownie wgrać ten plik)"
                                onClick={async () => {
                                  await fetch(`/api/biuro/ingest-history?id=${encodeURIComponent(h.id)}`, { method: 'DELETE' });
                                  await loadAppData();
                                }}
                                className="px-2 py-0.5 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white rounded text-[10px] font-bold cursor-pointer transition"
                              >
                                🗑️
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}
          </div>

          {currentInvoiceReconciliation && (
            <InvoiceReconciliationCard result={currentInvoiceReconciliation} sites={sites} />
          )}

          {currentPayload && !currentInvoiceReconciliation && (
            <AgentObservabilityConsole
              key={currentPayload.meta.ingest_id}
              payload={currentPayload}
              reconciledDelivery={currentReconciled}
              a2aMeta={a2aMeta}
              onApproved={() => {
                loadAppData();
                setTimeout(() => {
                  setCurrentPayload(null);
                  setCurrentReconciled(null);
                  setA2aMeta(null);
                }, 1500);
              }}
            />
          )}
        </div>
      )}

      {/* ── WIDOK 2: DOKUMENTY WZ (CZYSTA TABELA + MODAL PODGLĄDU) ── */}
      {activeTab === 'saved_wz' && (() => {
        const uniqueVendors = Array.from(new Set(savedDeliveries.map(d => d.parties.vendor.name).filter(Boolean)));
        const filteredWzs = savedDeliveries
          .filter(del => {
            if (wzModeToggle === 'NEEDS_SITE' && del.parties?.target_site_id) return false;
            if (wzCategoryFilter === 'SUBCONTRACTOR_SERVICE' && del.metadata?.document_category !== 'SUBCONTRACTOR_SERVICE') return false;
            if (wzCategoryFilter === 'MATERIAL_PURCHASE' && del.metadata?.document_category === 'SUBCONTRACTOR_SERVICE') return false;
            if (wzVendorFilter && del.parties.vendor.name !== wzVendorFilter) return false;
            if (wzSiteFilter === 'UNASSIGNED' && del.parties?.target_site_id) return false;
            if (wzSiteFilter && wzSiteFilter !== 'UNASSIGNED' && del.parties?.target_site_id !== wzSiteFilter) return false;

            const hasInv =
              Boolean(del.financial_summary.ksef_matched_invoice_no) ||
              (del.financial_summary.ksef_matched_invoice_nos?.length || 0) > 0;
            const isSigned = Boolean(del.manager_signature?.is_signed);
            if (wzStatusFilter === 'WAITING_FV' && hasInv) return false;
            if (wzStatusFilter === 'MATCHED_FV' && !hasInv) return false;
            if (wzStatusFilter === 'WAITING_MGR' && isSigned) return false;
            if (wzStatusFilter === 'SIGNED_MGR' && !isSigned) return false;

            if (wzSearch.trim()) {
              const localMatch = doesWzMatchLocalQuery(del, wzSearch);
              const semanticHit = semanticWzMatches[del.reconciliation_id];
              if (!localMatch && !semanticHit) return false;
            }
            return true;
          })
          .sort((a, b) => {
            if (wzSortBy === 'NET_DESC') return (b.financial_summary.total_net_wz || 0) - (a.financial_summary.total_net_wz || 0);
            if (wzSortBy === 'NET_ASC') return (a.financial_summary.total_net_wz || 0) - (b.financial_summary.total_net_wz || 0);
            const da = a.metadata.document_date || a.metadata.created_at || '';
            const dbDate = b.metadata.document_date || b.metadata.created_at || '';
            return dbDate.localeCompare(da);
          });

        const clearWzFilters = () => {
          setWzModeToggle('ALL');
          setWzCategoryFilter('ALL');
          setWzVendorFilter('');
          setWzSiteFilter('');
          setWzStatusFilter('ALL');
          setWzSearch('');
          setWzSortBy('DATE_DESC');
        };

        return (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Pasek górny z przełącznikiem 2-opcjowym i filtrami */}
            <div className="p-4 border-b border-slate-200 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
                  <button
                    type="button"
                    onClick={() => setWzModeToggle('ALL')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      wzModeToggle === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Wszystkie WZ ({savedDeliveries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setWzModeToggle('NEEDS_SITE')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      wzModeToggle === 'NEEDS_SITE' ? 'bg-white text-amber-800 shadow-xs' : 'text-amber-700 hover:text-amber-900'
                    }`}
                  >
                    Do wyboru budowy ({unassignedWzCount})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={wzSearch}
                    onChange={(e) => setWzSearch(e.target.value)}
                    placeholder="Szukaj nr WZ, dostawcy, towaru (Tor 1/2)..."
                    className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs w-64 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {wzSearch.trim().length >= 2 && (
                    <button
                      type="button"
                      disabled={isSemanticSearching}
                      onClick={() => void runSemanticWzSearch(wzSearch)}
                      className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold cursor-pointer transition disabled:opacity-50"
                      title="Wymuś wyszukiwanie semantyczne AI po wektorach nazw materiałów"
                    >
                      {isSemanticSearching ? '⏳ AI...' : '🧠 Szukaj AI'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={clearWzFilters}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition"
                  >
                    Wyczyść filtry
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <select
                  value={wzVendorFilter}
                  onChange={(e) => setWzVendorFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                >
                  <option value="">Wszyscy dostawcy</option>
                  {uniqueVendors.map(v => <option key={v} value={v}>{v}</option>)}
                </select>

                <select
                  value={wzSiteFilter}
                  onChange={(e) => setWzSiteFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                >
                  <option value="">Wszystkie budowy</option>
                  <option value="UNASSIGNED">Wymagają wskazania budowy</option>
                  {sites.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>

                <select
                  value={wzStatusFilter}
                  onChange={(e) => setWzStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                >
                  <option value="ALL">Wszystkie statusy</option>
                  <option value="WAITING_FV">Oczekują na fakturę</option>
                  <option value="MATCHED_FV">Rozliczone z fakturą</option>
                  <option value="WAITING_MGR">Czekają na potwierdzenie kierownika</option>
                  <option value="SIGNED_MGR">Potwierdzone przez kierownika</option>
                </select>

                <select
                  value={wzCategoryFilter}
                  onChange={(e) => setWzCategoryFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                >
                  <option value="ALL">Typ: Wszystkie</option>
                  <option value="MATERIAL_PURCHASE">Typ: Materiałowe</option>
                  <option value="SUBCONTRACTOR_SERVICE">Typ: Usługowe</option>
                </select>

                <select
                  value={wzSortBy}
                  onChange={(e) => setWzSortBy(e.target.value as any)}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                >
                  <option value="DATE_DESC">Sortuj: Najnowsze</option>
                  <option value="NET_DESC">Sortuj: Kwota malejąco</option>
                  <option value="NET_ASC">Sortuj: Kwota rosnąco</option>
                </select>
              </div>
            </div>

            {filteredWzs.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 space-y-1">
                <div className="font-bold text-slate-700 text-sm">Brak dokumentów WZ spełniających kryteria</div>
                <p>Zmień filtry lub wgraj nowy plik WZ w zakładce „Wgraj dokumenty”.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px] border-b border-slate-200">
                      <th className="p-3.5">Numer WZ i rozliczenie</th>
                      <th className="p-3.5">Dostawca</th>
                      <th className="p-3.5">Budowa (PESAM)</th>
                      <th className="p-3.5">Nagranie kierowcy</th>
                      <th className="p-3.5 text-right">Netto / Brutto</th>
                      <th className="p-3.5 text-right">Akcje</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredWzs.map((del) => {
                      const hasSite = Boolean(del.parties?.target_site_id);
                      const hasAudio = Boolean(del.driver_audit?.is_physically_confirmed || del.driver_audit?.driver_audio_text);
                      const isSigned = Boolean(del.manager_signature?.is_signed);
                      const invNos =
                        del.financial_summary.ksef_matched_invoice_nos &&
                        del.financial_summary.ksef_matched_invoice_nos.length > 0
                          ? del.financial_summary.ksef_matched_invoice_nos
                          : del.financial_summary.ksef_matched_invoice_no
                          ? [del.financial_summary.ksef_matched_invoice_no]
                          : [];
                      const isEditingSite = editingWzSiteId === del.reconciliation_id;

                      return (
                        <tr
                          key={del.reconciliation_id}
                          onClick={() => setModalWzId(del.reconciliation_id)}
                          className="hover:bg-slate-50/80 cursor-pointer transition align-top"
                        >
                          {/* 1. Numer WZ i rozliczenie */}
                          <td className="p-3.5 space-y-1">
                            <div className="font-mono font-black text-blue-700 hover:underline">
                              {del.metadata.source_wz_id}
                            </div>
                            {semanticWzMatches[del.reconciliation_id] && (
                              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[10px] font-bold text-indigo-700">
                                🧠 AI {semanticWzMatches[del.reconciliation_id].score}%
                                {semanticWzMatches[del.reconciliation_id].matchedItemName
                                  ? ` · ${semanticWzMatches[del.reconciliation_id].matchedItemName}`
                                  : ''}
                              </div>
                            )}
                            <div className="text-[11px] font-semibold">
                              {invNos.length > 0 ? (
                                !hasSite ? (
                                  <span className="text-amber-700">
                                    Podpięta pod {invNos[0]} (brak budowy)
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setModalReturnWzId(del.reconciliation_id);
                                      setModalInvoiceKey(invNos[0]);
                                    }}
                                    className="text-emerald-700 hover:underline cursor-pointer"
                                  >
                                    {del.financial_summary.billing_status === 'PARTIALLY_BILLED'
                                      ? `Częściowo na FV: ${invNos.join(', ')}`
                                      : `Rozliczona: ${invNos.join(', ')}`}
                                  </button>
                                )
                              ) : (
                                <span className="text-blue-700">Oczekuje na fakturę</span>
                              )}
                            </div>
                            <div className="text-[11px]">
                              {isSigned ? (
                                <span className="text-emerald-700 font-semibold">
                                  ✓ Potwierdził kierownik{del.manager_signature?.signed_by ? ` (${del.manager_signature.signed_by})` : ''}
                                </span>
                              ) : (
                                <span className="text-rose-600 font-bold">❌ Czeka na podpis kierownika</span>
                              )}
                            </div>
                            {(() => {
                              const linkedExp = siteExpenses.find(
                                e =>
                                  e.linked_doc_id === del.reconciliation_id ||
                                  (e.linked_doc_no &&
                                    del.metadata.source_wz_id &&
                                    e.linked_doc_no.toUpperCase() ===
                                      del.metadata.source_wz_id.toUpperCase())
                              );
                              if (!linkedExp) return null;
                              const st = linkedExp.approval_status || 'APPROVED';
                              return (
                                <div className="pt-0.5">
                                  <span
                                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                                      st === 'PENDING_CONSERVATOR'
                                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                                        : st === 'REJECTED'
                                        ? 'bg-rose-50 text-rose-700 border-rose-300'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                    }`}
                                  >
                                    {st === 'PENDING_CONSERVATOR'
                                      ? '🔧 Do akceptacji konserwatora'
                                      : st === 'REJECTED'
                                      ? '🔧 Konserwator: Odrzucono'
                                      : '🔧 Konserwator: Zaakceptowano'}
                                  </span>
                                </div>
                              );
                            })()}
                          </td>

                          {/* 2. Dostawca */}
                          <td className="p-3.5">
                            <div className="font-semibold text-slate-900 max-w-[210px] truncate">
                              {del.parties.vendor.name}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                              {del.metadata.document_date || (del.metadata.created_at || '').slice(0, 10)} · {del.items?.length || 0} poz.
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">
                              NIP: {del.parties.vendor.nip || 'brak'}
                            </div>
                          </td>

                          {/* 3. Budowa (PESAM) */}
                          <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                            {hasSite && !isEditingSite ? (
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-slate-900">{del.parties.target_site}</span>
                                  {(() => {
                                    const cm = getSiteConfidenceMeta(
                                      del.parties.site_match_confidence,
                                      del.parties.site_match_method,
                                      del.parties.site_resolution_source
                                    );
                                    return cm ? (
                                      <span
                                        title={cm.tooltip}
                                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${cm.badgeClass}`}
                                      >
                                        {cm.label}
                                      </span>
                                    ) : null;
                                  })()}
                                  <button
                                    type="button"
                                    onClick={() => setEditingWzSiteId(del.reconciliation_id)}
                                    className="text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                                  >
                                    Zmień
                                  </button>
                                </div>
                                {del.parties.site_resolution_source === 'DRIVER_VOICE_ANCHOR' && (
                                  <div className="text-[10px] font-semibold text-blue-700">
                                    Przypisano z nagrania kierowcy
                                  </div>
                                )}
                                {del.parties.site_resolution_source === 'INVOICE_SETTLED' && (
                                  <div className="text-[10px] font-semibold text-sky-700">
                                    Przypisano z rozliczonej faktury
                                  </div>
                                )}
                                {del.parties.raw_site_hint && del.parties.raw_site_hint !== del.parties.target_site && (
                                  <div className="text-[10px] text-slate-400">
                                    Na WZ: {del.parties.raw_site_hint}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className={`p-2 rounded-xl border space-y-1.5 ${hasSite ? 'bg-slate-50 border-slate-200' : 'bg-amber-50 border-amber-200'}`}>
                                {!hasSite && (
                                  <div className="text-[10px] font-semibold text-amber-900">
                                    Na WZ: {del.parties.raw_site_hint || del.parties.target_site || 'brak dopisku'}
                                  </div>
                                )}
                                <select
                                  value={del.parties.target_site_id || ''}
                                  onChange={(e) => handleChangeWzSite(del.reconciliation_id, e.target.value, e)}
                                  className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 max-w-[200px] cursor-pointer"
                                >
                                  <option value="">
                                    {del.parties.target_site ? `-- Wybierz (${del.parties.raw_site_hint || del.parties.target_site}) --` : '-- Wybierz budowę --'}
                                  </option>
                                  {del.parties.site_candidates && del.parties.site_candidates.length > 0 && (
                                    <optgroup label="Pasujące z dokumentu">
                                      {del.parties.site_candidates.map(cand => (
                                        <option key={`cand-${cand.id}`} value={cand.id}>
                                          ⭐ {cand.name} {cand.location ? `(${cand.location})` : ''}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                  <optgroup label="Wszystkie budowy PESAM">
                                    {sites.map(site => (
                                      <option key={site.id} value={site.id}>
                                        {site.name} {site.location ? `(${site.location})` : ''}
                                      </option>
                                    ))}
                                  </optgroup>
                                </select>
                              </div>
                            )}
                          </td>

                          {/* 4. Nagranie kierowcy */}
                          <td className="p-3.5 text-[11px]">
                            {hasAudio ? (
                              <span className="text-emerald-700 font-semibold">✓ Powiązano</span>
                            ) : (
                              <span className="text-slate-400">Brak nagrania</span>
                            )}
                          </td>

                          {/* 5. Netto / Brutto */}
                          <td className="p-3.5 text-right font-mono">
                            <div className="font-bold text-slate-900">{del.financial_summary.total_net_wz.toFixed(2)} zł</div>
                            <div className="text-[10px] text-slate-500">{del.financial_summary.total_gross_wz.toFixed(2)} zł br.</div>
                          </td>

                          {/* 6. Akcje */}
                          <td className="p-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-1.5">
                              {del.metadata.source_file?.storage_path && !del.metadata.source_file.deleted_at && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOriginalViewer({
                                      storagePath: del.metadata.source_file!.storage_path,
                                      fileName: del.metadata.source_file!.file_name,
                                      mimeType: del.metadata.source_file!.mime_type,
                                      title: `WZ ${del.metadata.source_wz_id}`,
                                    });
                                  }}
                                  className="px-2.5 py-1.5 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg text-[11px] font-bold text-blue-700 cursor-pointer transition"
                                  title="Podgląd oryginalnego pliku"
                                >
                                  👁️ Oryginał
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setModalWzId(del.reconciliation_id)}
                                className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer transition"
                              >
                                Otwórz WZ
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* ── WIDOK 3: FAKTURY ── */}
      {activeTab === 'invoices' && (
        <BiuroInvoicesPanel
          invoices={savedInvoices}
          sites={sites}
          deliveries={savedDeliveries}
          driverNotes={driverNotes}
          siteExpenses={siteExpenses}
          closedMonths={closedMonths}
          onRefresh={loadAppData}
          onOpenOriginal={(target) => setOriginalViewer(target)}
          onOpenWz={(del) => setModalWzId(del.reconciliation_id)}
          onGoToUpload={() => {
            setActiveTab('ingest_lab');
            setIsAdvMenuOpen(false);
          }}
          onOpenInvoice={(inv) => {
            setModalReturnWzId(null);
            setModalInvoiceKey(inv.id || inv.invoice_number);
          }}
        />
      )}

      {/* ── WIDOK 4: BUDOWY I DOPASOWANIA ── */}
      {activeTab === 'driver_notes' && (
        <BiuroDriverNotesPanel
          sites={sites}
          initialNotes={driverNotes}
          invoices={savedInvoices}
          onRefreshParent={loadAppData}
        />
      )}

      {activeTab === 'sites_tree' && (
        <BiuroSitesTreePanel
          sites={sites}
          deliveries={savedDeliveries}
          invoices={savedInvoices}
          driverNotes={driverNotes}
          siteExpenses={siteExpenses}
          closedMonths={closedMonths}
          onOpenWz={(del) => setModalWzId(del.reconciliation_id)}
          onOpenInvoice={(inv) => {
            setModalReturnWzId(null);
            setModalInvoiceKey(inv.id || inv.invoice_number);
          }}
          onOpenOriginal={(target) => setOriginalViewer(target)}
          onOpenV2SiteSettlement={
            engineMode === 'V2'
              ? (siteId, siteName) => setV2SettleTarget({ siteId, siteName })
              : undefined
          }
        />
      )}

      {engineMode === 'V2' && v2SettleTarget && (
        <BiuroV2SiteSettlementModal
          isOpen={Boolean(v2SettleTarget)}
          siteId={v2SettleTarget.siteId}
          siteName={v2SettleTarget.siteName}
          sites={sites}
          getIdToken={async () => (firebaseUser ? await firebaseUser.getIdToken() : null)}
          onClose={() => setV2SettleTarget(null)}
          onCompleted={() => void loadAppData()}
          onOpenMessenger={() => setActiveTab('decision_messenger')}
        />
      )}

      {/* ── WIDOK 4B: PARAGONY I NAPRAWY (PODGLĄD KSIĘGOWEJ BEZ AKCEPTACJI) ── */}
      {activeTab === 'expenses' && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-slate-900">
                Paragony i koszty napraw zgłoszone przez kierowców
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Podgląd dla księgowości z przekształconymi notatkami głosowymi. Akceptacją zarządza Konserwator lub audytor w Rozliczeniach Projektów.
              </p>
            </div>
            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl">
              Łącznie: {siteExpenses.length} poz.
            </span>
          </div>

          {siteExpenses.length === 0 ? (
            <div className="bg-white p-10 rounded-2xl border border-dashed border-slate-300 text-center text-sm text-slate-500">
              Brak paragonów i zgłoszonych kosztów napraw.
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-black">
                    <tr>
                      <th className="p-3.5">Data / Budowa</th>
                      <th className="p-3.5">Pozycja / Sklep</th>
                      <th className="p-3.5">Przekształcona notatka głosowa kierowcy</th>
                      <th className="p-3.5">Źródło</th>
                      <th className="p-3.5 text-right">Kwota</th>
                      <th className="p-3.5">Status Konserwatora</th>
                      <th className="p-3.5 text-right">Akcje</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {siteExpenses.map(exp => {
                      const st = exp.approval_status || 'APPROVED';
                      return (
                        <tr key={exp.id} className="hover:bg-slate-50/70 align-top">
                          <td className="p-3.5 whitespace-nowrap">
                            <div className="font-bold text-slate-900">{exp.siteName || exp.siteId}</div>
                            <div className="text-[11px] text-slate-500">{exp.date}</div>
                          </td>
                          <td className="p-3.5">
                            <div className="font-bold text-slate-900">{exp.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {exp.vendor_name ? `${exp.vendor_name} • ` : ''}
                              {exp.category}
                              {exp.reportedByName ? ` • ${exp.reportedByName}` : ''}
                            </div>
                          </td>
                          <td className="p-3.5 max-w-xs">
                            {exp.notes ? (
                              <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-2">
                                💬 {exp.notes}
                              </p>
                            ) : (
                              <span className="text-slate-400 italic">Brak dodatkowego opisu</span>
                            )}
                          </td>
                          <td className="p-3.5 whitespace-nowrap space-y-1">
                            <div className="font-mono text-[11px] font-bold text-slate-700">
                              {exp.linked_doc_type || 'PARAGON'}
                              {exp.linked_doc_no ? `: ${exp.linked_doc_no}` : ''}
                            </div>
                            {exp.source_file?.storage_path && (
                              <button
                                type="button"
                                onClick={() =>
                                  setOriginalViewer({
                                    title: `${exp.linked_doc_type || 'Paragon'} • ${exp.title}`,
                                    storagePath: exp.source_file!.storage_path,
                                    mimeType: exp.source_file!.mime_type,
                                    fileName: exp.source_file!.file_name,
                                  })
                                }
                                className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                              >
                                Podgląd oryginału
                              </button>
                            )}
                          </td>
                          <td className="p-3.5 text-right whitespace-nowrap font-mono font-black text-slate-900">
                            {exp.awaiting_amount
                              ? 'Czeka na FV'
                              : `${Number(exp.amount || 0).toFixed(2)} zł`}
                          </td>
                          <td className="p-3.5 whitespace-nowrap">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-black border ${
                                st === 'PENDING_CONSERVATOR'
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : st === 'REJECTED'
                                  ? 'bg-rose-50 text-rose-700 border-rose-300'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-300'
                              }`}
                            >
                              {st === 'PENDING_CONSERVATOR'
                                ? '⏳ Do akceptacji'
                                : st === 'REJECTED'
                                ? '❌ Odrzucono'
                                : '✅ Zaakceptowano'}
                            </span>
                          </td>
                          <td className="p-3.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={async () => {
                                if (!confirm(`Czy na pewno chcesz trwale usunąć wpis "${exp.title}"?`)) return;
                                try {
                                  const res = await fetch(`/api/site-expenses?id=${encodeURIComponent(exp.id)}`, {
                                    method: 'DELETE',
                                  });
                                  const json = await res.json();
                                  if (!res.ok || !json.success) {
                                    throw new Error(json.error || 'Nie udało się usunąć wpisu.');
                                  }
                                  setSiteExpenses(prev => prev.filter(item => item.id !== exp.id));
                                } catch (err: any) {
                                  alert(err?.message || 'Błąd usuwania wpisu.');
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer transition"
                              title="Usuń paragon / wydatek"
                            >
                              🗑️ Usuń
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── WIDOK 4B2: ZAMÓWIENIA VS ZAKUPY (KONTROLA DYSCYPLINY, BEZ WPŁYWU NA ROZLICZENIA) ── */}
      {activeTab === 'order_compliance' && (
        <BiuroOrderCompliancePanel
          orders={systemOrders}
          deliveries={savedDeliveries}
          invoices={savedInvoices}
          driverNotes={driverNotes}
          siteExpenses={siteExpenses}
          sites={sites}
          closedMonths={closedMonths}
          onRefresh={loadAppData}
          onOpenWz={(del) => setModalWzId(del.reconciliation_id)}
          onOpenInvoice={(inv) => {
            setModalReturnWzId(null);
            setModalInvoiceKey(inv.id || inv.invoice_number);
          }}
        />
      )}

      {/* ── WIDOK 4C: OSTATECZNE SPRAWDZENIE (CZARNA SKRZYNKA + GEMINI 2.5 PRO) ── */}
      {activeTab === 'final_audit' && (
        <BiuroFinalAuditPanel
          onOpenWz={(wzId) => setModalWzId(wzId)}
          onOpenInvoice={(invKey) => setModalInvoiceKey(invKey)}
          onDataChanged={() => {
            void loadAppData();
          }}
        />
      )}

      {/* ── WIDOK 4D: TESTY AI ── */}
      {activeTab === 'ai_tests' && (
        <BiuroAiTestPanel
          onRefreshParent={loadAppData}
          onJumpToSitesMap={() => setActiveTab('sites_tree')}
          onJumpToInvoices={() => setActiveTab('invoices')}
          onJumpToDecisionMessenger={() => setActiveTab('decision_messenger')}
          onJumpToDriverNotes={() => setActiveTab('driver_notes')}
        />
      )}

      {/* ── MODAL POTWIERDZENIA WEJŚCIA DO KOSZTOWNYCH TESTÓW AI ── */}
      {isCleanupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center text-lg shrink-0">
                  🧹
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Wyczyść dane robocze Biura
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Zaznacz, co chcesz usunąć przed kolejnymi testami. Prawdziwe budowy, zamówienia produkcyjne, ustawienia i pamięć hurtowni pozostają nietknięte.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isCleaningUp}
                onClick={() => setIsCleanupModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {[
                {
                  key: 'deliveries' as const,
                  label: 'Dokumenty WZ',
                  count: savedDeliveries.length,
                  desc: 'Wszystkie zapisane dokumenty WZ w tabeli Dokumenty WZ',
                },
                {
                  key: 'invoices' as const,
                  label: 'Wgrane Faktury',
                  count: savedInvoices.length,
                  desc: 'Wszystkie rozliczone i oczekujące faktury (Faktury + Messenger Decyzji)',
                },
                {
                  key: 'driver_notes' as const,
                  label: 'Meldunki kierowców',
                  count: driverNotes.length,
                  desc: 'Wszystkie zgłoszenia kierowców (WZ i DIRECT_KSEF)',
                },
                {
                  key: 'ingest_history' as const,
                  label: 'Historia wgranych plików',
                  count: ingestHistory.length,
                  desc: 'Lista przetworzonych plików (resetuje wykrywanie duplikatów przy ponownym wgrywaniu)',
                },
                {
                  key: 'recovery_queue' as const,
                  label: 'Kolejka „Sprawdź” (wyjątki i odrzucone skany)',
                  count: recoveryPendingCount,
                  desc: 'Wszystkie wpisy w kolejce weryfikacji (oczekujące, zatwierdzone i odrzucone)',
                },
                {
                  key: 'e2e_sites' as const,
                  label: 'Testowe budowy i zamówienia E2E ([TEST] Alfa / Beta)',
                  count: null,
                  desc: 'Usuwa wyłącznie rekordy z flagą testową E2E (nie rusza prawdziwych budów)',
                },
                {
                  key: 'site_expenses' as const,
                  label: 'Paragony i Naprawy (opcjonalnie)',
                  count: siteExpenses.length,
                  desc: 'Wpisy z zakładki Paragony i Naprawy — domyślnie odznaczone',
                },
              ].map(item => (
                <label
                  key={item.key}
                  className={`flex items-start gap-3 p-2.5 rounded-xl border cursor-pointer transition ${
                    cleanupScopes[item.key]
                      ? 'bg-rose-50/60 border-rose-200'
                      : 'bg-slate-50/60 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={cleanupScopes[item.key]}
                    disabled={isCleaningUp}
                    onChange={e =>
                      setCleanupScopes(prev => ({
                        ...prev,
                        [item.key]: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{item.label}</span>
                      {item.count !== null && (
                        <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-mono text-[10px] font-bold text-slate-600">
                          {item.count}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">{item.desc}</p>
                  </div>
                </label>
              ))}
            </div>

            {cleanupNotice && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                ✓ {cleanupNotice}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isCleaningUp}
                  onClick={() =>
                    setCleanupScopes({
                      deliveries: true,
                      invoices: true,
                      driver_notes: true,
                      ingest_history: true,
                      recovery_queue: true,
                      site_expenses: true,
                      e2e_sites: true,
                    })
                  }
                  className="text-[11px] font-bold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Zaznacz wszystko
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  disabled={isCleaningUp}
                  onClick={() =>
                    setCleanupScopes({
                      deliveries: false,
                      invoices: false,
                      driver_notes: false,
                      ingest_history: false,
                      recovery_queue: false,
                      site_expenses: false,
                      e2e_sites: false,
                    })
                  }
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  Odznacz
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isCleaningUp}
                  onClick={() => setIsCleanupModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer transition"
                >
                  Zamknij
                </button>
                <button
                  type="button"
                  disabled={
                    isCleaningUp ||
                    !Object.values(cleanupScopes).some(Boolean)
                  }
                  onClick={async () => {
                    const selected = (
                      Object.entries(cleanupScopes) as Array<[keyof typeof cleanupScopes, boolean]>
                    )
                      .filter(([, checked]) => checked)
                      .map(([key]) => key);
                    if (selected.length === 0) return;

                    setIsCleaningUp(true);
                    setCleanupNotice(null);
                    try {
                      const authHeaders = await getBiuroAuthHeaders({ 'Content-Type': 'application/json' });
                      const res = await fetch('/api/biuro/cleanup', {
                        method: 'POST',
                        headers: authHeaders,
                        body: JSON.stringify({ scopes: selected }),
                      });
                      const json = (await res.json()) as {
                        success?: boolean;
                        totalDeleted?: number;
                        error?: string;
                      };
                      if (!res.ok || !json.success) {
                        throw new Error(json.error || 'Nie udało się wyczyścić danych.');
                      }
                      setBatchQueue([]);
                      setCurrentPayload(null);
                      setCurrentReconciled(null);
                      setCurrentInvoiceReconciliation(null);
                      setCleanupNotice(
                        `Wyczyszczono ${json.totalDeleted ?? 0} rekordów. Panel został odświeżony.`
                      );
                      await loadAppData();
                    } catch (err: unknown) {
                      alert(
                        err instanceof Error
                          ? err.message
                          : 'Błąd podczas czyszczenia danych Biura.'
                      );
                    } finally {
                      setIsCleaningUp(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white shadow-sm cursor-pointer transition"
                >
                  {isCleaningUp ? '⏳ Czyszczenie...' : '🧹 Wyczyść zaznaczone'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL POTWIERDZENIA WEJŚCIA DO KOSZTOWNYCH TESTÓW AI ── */}
      {isAiTestsConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center text-lg shrink-0">
                ⚠️
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Czy na pewno chcesz uruchomić kosztowne testy?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Panel testów AI wykonuje wieloetapowe wywołania modeli językowych i może generować zauważalne koszty API.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAiTestsConfirmOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer transition"
              >
                Anuluj
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAiTestsConfirmOpen(false);
                  setActiveTab('ai_tests');
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-sm cursor-pointer transition"
              >
                Tak, otwórz testy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── WIDOK 3: BAZA DOSTAWCÓW & DIALEKTÓW PER NIP (CZYSTA BAZA) ── */}
      {activeTab === 'vendors' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <span>🏢</span> Pamięć Dialektów Dostawców (Firestore: vendor_catalogs/&#123;nip&#125;)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lista zawiera wyłącznie rzeczywiste hurtownie i reguły zapisane podczas pracy systemu lub dodane ręcznie. Możesz usunąć dowolną regułę.
                </p>
              </div>

              {/* Dynamiczne przyciski dostawców z Firestore */}
              {vendors.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setSelectedVendorNip('')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      selectedVendorNip === '' ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    Wszyscy ({vendorRules.length})
                  </button>
                  {vendors.map(v => (
                    <button
                      key={v.nip}
                      onClick={() => setSelectedVendorNip(v.nip)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        selectedVendorNip === v.nip ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {v.name ? `${v.name.slice(0, 22)}...` : 'Dostawca'} ({v.nip})
                    </button>
                  ))}
                </div>
              )}
            </div>

            {vendorRules.length === 0 ? (
              <div className="p-10 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl space-y-2">
                <span className="text-3xl block">🗄️</span>
                <div className="font-bold text-slate-700 text-sm">Baza dialektów dostawców jest czysta</div>
                <p className="text-xs text-slate-500">
                  Gdy przeprocesujesz pierwsze WZ lub dodasz regułę poniżej, hurtownia i jej indeksy pojawią się w tym katalogu.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {Object.entries(
                  vendorRules
                    .filter(r => !selectedVendorNip || r.vendor_nip === selectedVendorNip)
                    .reduce<Record<string, VendorCatalogItem[]>>((acc, rule) => {
                      const key = rule.vendor_nip || 'NIEZNANY';
                      if (!acc[key]) acc[key] = [];
                      acc[key].push(rule);
                      return acc;
                    }, {})
                ).map(([nip, items]) => {
                  const vendorInfo = vendors.find(v => v.nip === nip);
                  return (
                    <div key={nip} className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span>🏢</span>
                          <span className="font-extrabold text-slate-900 text-xs">
                            {vendorInfo?.name || 'Hurtownia / Dostawca'}
                          </span>
                          <span className="px-2 py-0.5 bg-white border border-slate-300 rounded font-mono text-[11px] font-bold text-slate-600">
                            NIP: {nip}
                          </span>
                        </div>
                        <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-mono text-[11px] font-bold">
                          {items.length} poz.
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                              <th className="p-3">Lokalna Nazwa w Hurtowni</th>
                              <th className="p-3">Jedn. Fakturowa</th>
                              <th className="p-3">Kanon PESAM</th>
                              <th className="p-3">Reguła Przeliczenia</th>
                              <th className="p-3 text-center">Użycia</th>
                              <th className="p-3 text-center">Akcje</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {items.map((r, idx) => (
                              <tr key={`${r.vendor_nip}-${r.clean_lookup_key}-${idx}`} className="hover:bg-slate-50/80">
                                <td className="p-3 font-semibold text-slate-800">{r.vendor_raw_name}</td>
                                <td className="p-3 font-mono font-bold text-amber-700">{r.vendor_invoiced_unit}</td>
                                <td className="p-3 font-semibold text-emerald-800">
                                  {r.canonical_name} ({r.canonical_product_id})
                                </td>
                                <td className="p-3 font-mono text-blue-700 font-bold">
                                  {r.conversion_rule.formula}
                                </td>
                                <td className="p-3 text-center font-mono font-bold text-slate-800">
                                  {r.usage_count}x
                                </td>
                                <td className="p-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteVendorRule(r.vendor_nip, r.clean_lookup_key)}
                                    className="px-2.5 py-1 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 rounded-lg text-[11px] font-bold transition cursor-pointer"
                                  >
                                    🗑️ Usuń
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Formularz dodawania nowej reguły */}
            <form onSubmit={handleAddVendorRule} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                Dodaj ręcznie nową regułę dialektu dostawcy
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">NIP Dostawcy:</label>
                  <input
                    type="text"
                    placeholder={selectedVendorNip || 'np. 8722410651'}
                    value={newVendorNip || selectedVendorNip}
                    onChange={e => setNewVendorNip(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Nazwa Dostawcy (opcj.):</label>
                  <input
                    type="text"
                    placeholder="np. CMB Dębica"
                    value={newVendorName}
                    onChange={e => setNewVendorName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Nazwa z faktury/WZ:</label>
                  <input
                    type="text"
                    placeholder="np. PROFIL C-50 4MB"
                    value={newRawName}
                    onChange={e => setNewRawName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Nazwa standardowa PESAM:</label>
                  <input
                    type="text"
                    placeholder="np. Profil C-50 4m"
                    value={newCanonicalName}
                    onChange={e => setNewCanonicalName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">Mnożnik:</label>
                  <input
                    type="number"
                    step="0.001"
                    value={newMultiplier}
                    onChange={e => setNewMultiplier(parseFloat(e.target.value) || 1)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    required
                  />
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Jedn. PESAM:</label>
                    <select
                      value={newUnit}
                      onChange={e => setNewUnit(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    >
                      <option value="m2">m2</option>
                      <option value="mb">mb</option>
                      <option value="szt">szt</option>
                      <option value="kg">kg</option>
                      <option value="l">l</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow"
                  >
                    Zapisz
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── WIDOK 4: SŁOWNIK TOWARÓW & REGUŁ NORMALIZACJI ── */}
      {activeTab === 'materials_catalog' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <span>📐</span> Zasady Normalizacji Geometrycznej PESAM
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Wzory fizyczne używane przez Podagenta Odkrywania Geometrii do automatycznego przeliczania jednostek hurtowni na jednostki kosztorysowe budowy.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-sm text-slate-800 flex items-center gap-2">
                  <span>📏</span> Profile Stalowe &rarr; mb
                </span>
                <p className="text-slate-600 text-xs">
                  Hurtownie sprzedają profile w sztukach, ale inżynierowie rozliczają podwykonawców w <strong>metrach bieżących (mb)</strong>.
                </p>
                <div className="font-mono text-emerald-800 bg-emerald-50 p-2 rounded text-[11px] font-bold">
                  Formuła: sztuki × długość w metrach
                </div>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-sm text-slate-800 flex items-center gap-2">
                  <span>📐</span> Płyty OSB / G-K &rarr; m²
                </span>
                <p className="text-slate-600 text-xs">
                  Płyta 1250x2500 mm w hurtowni figuruje jako 1 sztuka. Kosztorys przyjmuje <strong>3.125 m²</strong>.
                </p>
                <div className="font-mono text-emerald-800 bg-emerald-50 p-2 rounded text-[11px] font-bold">
                  Formuła: szerokość (m) × długość (m)
                </div>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-sm text-slate-800 flex items-center gap-2">
                  <span>🔩</span> Wkręty i Kołki &rarr; szt
                </span>
                <p className="text-slate-600 text-xs">
                  Hurtownia fakturowała w paczkach (np. po 200 szt.). Na budowie ewidencja prowadzona jest w <strong>sztukach</strong>.
                </p>
                <div className="font-mono text-emerald-800 bg-emerald-50 p-2 rounded text-[11px] font-bold">
                  Formuła: opakowania × ilość w paczce
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── WIDOK 5: USTAWIENIA & REGUŁY DECYZYJNE ── */}
      {activeTab === 'settings' && (
        <BiuroSettingsPanel />
      )}

      {/* ── WIDOK 6 & 7: LOGI I ARCHITEKTURA SYSTEMU A2A ── */}
      {activeTab === 'logs_arch' && (
        <div className="space-y-6">
          <BiuroLogsPanel />

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl">📐</span>
                <h2 className="text-base font-black text-slate-900">
                  Architektura A2A PESAM: Moduł 1 + Moduł 2
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 uppercase">
                  8 Agentów Wykonawczych
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Rozdział semantyki tekstu (modele AI) od ścisłej arytmetyki finansowej (TypeScript + Decimal.js) eliminuje halucynacje i zapewnia 100% zgodności z KSeF.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-2">
                <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <span>🧭</span>
                  <span>1. IngestionRouterAgent (Dyspozytor)</span>
                </div>
                <p className="text-slate-600">
                  Deterministyczna analiza nagłówków i struktury binarnej bez użycia LLM (0 zł kosztu, 2-10 ms).
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-2">
                <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <span>⚡</span>
                  <span>2. FastPathWorkerAgent & Gatekeeper</span>
                </div>
                <p className="text-slate-600">
                  Dekompresja FlateDecode z pełną obsługą Windows-1250 i autokorektą polskich znaków.
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-2">
                <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <span>🗄️</span>
                  <span>3. VendorMemoryAgent (per NIP)</span>
                </div>
                <p className="text-slate-600">
                  Pamięć Firestore mapująca specyficzne nazwy hurtowni na standard PESAM za 0 zł kosztu API.
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 space-y-2">
                <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <span>🎙️</span>
                  <span>4. VoiceAnchorMatcher (SOP 4s)</span>
                </div>
                <p className="text-slate-600">
                  Dwuetapowa weryfikacja meldunku kierowcy z konfigurowalnymi progami tolerancji i dopasowaniem budów.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── WIDOK 8: REGUŁY DOSTAWCÓW W JĘZYKU NATURALNYM ── */}
      {activeTab === 'vendor_rules' && (
        <BiuroVendorRulesPanel />
      )}

      {/* ── MODAL PODGLĄDU DOKUMENTU WZ ── */}
      {modalWz && (
        <BiuroWzModal
          delivery={modalWz}
          sites={sites}
          v2Enabled={engineMode === 'V2'}
          backToInvoiceLabel={
            modalReturnInvoiceKey
              ? savedInvoices.find(
                  inv => inv.id === modalReturnInvoiceKey || inv.invoice_number === modalReturnInvoiceKey
                )?.invoice_number || modalReturnInvoiceKey
              : null
          }
          onBackToInvoice={
            modalReturnInvoiceKey
              ? () => {
                  const targetInv = modalReturnInvoiceKey;
                  setModalWzId(null);
                  setModalReturnInvoiceKey(null);
                  setModalInvoiceKey(targetInv);
                }
              : undefined
          }
          onClose={() => {
            setModalWzId(null);
            setModalReturnInvoiceKey(null);
          }}
          onChangeSite={(recId, siteId) => handleChangeWzSite(recId, siteId)}
          onApproveQuick={(recId) => handleApproveWzQuick(recId)}
          onDelete={(recId) => handleDeleteWz(recId)}
          onOpenOriginal={(target) => setOriginalViewer(target)}
          onOpenInvoice={(invNo, fromWzId) => {
            setModalWzId(null);
            setModalReturnInvoiceKey(null);
            setModalReturnWzId(fromWzId);
            setModalInvoiceKey(invNo);
          }}
        />
      )}

      {/* ── MODAL PODGLĄDU FAKTURY ── */}
      {modalInvoice && (
        <BiuroInvoiceModal
          invoice={modalInvoice}
          sites={sites}
          v2Enabled={engineMode === 'V2'}
          onOpenOriginal={(target) => setOriginalViewer(target)}
          onOpenWz={(wzRecId) => {
            const currentInvKey = modalInvoice.id || modalInvoice.invoice_number;
            setModalInvoiceKey(null);
            setModalReturnWzId(null);
            setModalReturnInvoiceKey(currentInvKey);
            setModalWzId(wzRecId);
          }}
          backToWzLabel={
            modalReturnWzId
              ? savedDeliveries.find(d => d.reconciliation_id === modalReturnWzId)?.metadata.source_wz_id || modalReturnWzId
              : null
          }
          onBackToWz={
            modalReturnWzId
              ? () => {
                  const targetWz = modalReturnWzId;
                  setModalInvoiceKey(null);
                  setModalReturnWzId(null);
                  setModalWzId(targetWz);
                }
              : undefined
          }
          onClose={() => {
            setModalInvoiceKey(null);
            setModalReturnWzId(null);
          }}
          onUpdated={loadAppData}
          onDelete={async (id) => {
            if (!confirm('Usunąć tę fakturę z listy rozliczeń?')) return;
            const authHeaders = await getBiuroAuthHeaders();
            await fetch(`/api/biuro/reconciled-invoices?id=${encodeURIComponent(id)}`, {
              method: 'DELETE',
              headers: authHeaders,
            });
            setModalInvoiceKey(null);
            setModalReturnWzId(null);
            await loadAppData();
          }}
        />
      )}

      {/* ── NIEZALEŻNY PODGLĄD ORYGINAŁU PDF / SKANU ── */}
      <BiuroOriginalViewer
        target={originalViewer}
        onClose={() => setOriginalViewer(null)}
      />

      {/* ── MODAL WKLEJANIA JSON ── */}
      {isPasteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-xl">📋</span>
                <h3 className="text-base font-extrabold text-slate-900">
                  Wklej JSON (Strumień KSeF / Canonical Ingest)
                </h3>
              </div>
              <button
                onClick={() => setIsPasteModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Wklej obiekt JSON zwrócony przez API KSeF lub zunifikowany kontrakt dostawy. System natychmiast uruchomi pełny potok 8 agentów.
            </p>

            <textarea
              value={pastedJsonText}
              onChange={(e) => setPastedJsonText(e.target.value)}
              rows={12}
              placeholder='{\n  "document": {\n    "type": "WZ",\n    ...\n  },\n  "items": [...]\n}'
              className="w-full p-3 font-mono text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsPasteModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
              >
                Anuluj
              </button>
              <button
                type="button"
                onClick={handlePasteSubmit}
                disabled={!pastedJsonText.trim()}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow transition"
              >
                Przetwórz automatycznie &rarr;
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── MODAL KOLEJKI WERYFIKACJI BIURA ("🚨 Sprawdź") ── */}
      <BiuroRecoveryModal
        isOpen={isRecoveryModalOpen}
        onClose={() => {
          setIsRecoveryModalOpen(false);
          void loadAppData();
        }}
        sites={sites}
        invoices={savedInvoices}
        deliveries={savedDeliveries}
        v2Enabled={engineMode === 'V2'}
        actorUid={user?.uid || null}
        actorName={
          [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Biuro'
        }
        onResolved={handleRecoveryResolved}
        onOpenDriverNotesTab={() => {
          setIsRecoveryModalOpen(false);
          setActiveTab('driver_notes');
        }}
      />
    </div>
  );
}
