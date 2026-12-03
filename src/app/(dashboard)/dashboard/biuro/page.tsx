// src/app/(dashboard)/dashboard/biuro/page.tsx
'use client';

import React, { useState, useRef, useEffect } from 'react';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import AgentObservabilityConsole from '@/components/biuro/AgentObservabilityConsole';
import BiuroSettingsPanel from '@/components/biuro/BiuroSettingsPanel';
import BiuroLogsPanel from '@/components/biuro/BiuroLogsPanel';
import BiuroVendorRulesPanel from '@/components/biuro/BiuroVendorRulesPanel';
import InvoiceReconciliationCard from '@/components/biuro/InvoiceReconciliationCard';
import BiuroInvoicesPanel, { SavedInvoiceRecord } from '@/components/biuro/BiuroInvoicesPanel';
import type { CanonicalIngestPayload } from '@/types/biuro/canonicalDocument';
import type { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import type { VendorCatalogItem } from '@/types/biuro/vendorCatalog.types';
import { sanitizePolishErpArtifacts } from '@/lib/pdf/polish-erp-sanitizer';
import { getDocumentNatureMeta } from '@/lib/biuro/document-labels';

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
  status: 'PENDING' | 'PROCESSING' | 'DONE' | 'DUPLICATE' | 'ERROR';
  docType?: string;
  docNumber?: string;
  docCategory?: string;
  message?: string;
}

type MainTab = 'ingest_lab' | 'saved_wz' | 'invoices' | 'vendors' | 'materials_catalog' | 'settings' | 'architecture' | 'logs' | 'vendor_rules';

interface SiteOption {
  id: string;
  name: string;
  location?: string;
  status?: string;
}

export default function BiuroPage() {
  const [activeTab, setActiveTab] = useState<MainTab>('ingest_lab');

  // Stan przetwarzania dokumentu w Ingestion Gateway A2A
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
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
  const [ingestHistory, setIngestHistory] = useState<IngestHistoryRecord[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>([]);
  const [pendingDupPrompt, setPendingDupPrompt] = useState<{ files: File[]; duplicateNames: string[] } | null>(null);
  const [wzCategoryFilter, setWzCategoryFilter] = useState<'ALL' | 'MATERIAL_PURCHASE' | 'SUBCONTRACTOR_SERVICE' | 'NEEDS_SITE'>('ALL');
  const [expandedWzId, setExpandedWzId] = useState<string | null>(null);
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

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Pobranie zapisanych WZ, bazy dostawców i listy budów z Firestore
  const loadAppData = async () => {
    // 1. Zapisane WZ
    try {
      const resDeliveries = await fetch('/api/biuro/reconciled-deliveries');
      const txtD = await resDeliveries.text();
      if (txtD.startsWith('{')) {
        const jsonD = JSON.parse(txtD);
        if (jsonD.success && Array.isArray(jsonD.data)) {
          setSavedDeliveries(jsonD.data);
        }
      }
    } catch {
      setSavedDeliveries([]);
    }

    // 1b. Zapisane Faktury (z WZ / bez WZ / Podwykonawcy)
    try {
      const resInv = await fetch('/api/biuro/reconciled-invoices');
      const txtInv = await resInv.text();
      if (txtInv.startsWith('{')) {
        const jsonInv = JSON.parse(txtInv);
        if (jsonInv.success && Array.isArray(jsonInv.data)) {
          setSavedInvoices(jsonInv.data);
        }
      }
    } catch {
      setSavedInvoices([]);
    }

    // 1c. Historia przetworzonych plików
    try {
      const resHist = await fetch('/api/biuro/ingest-history');
      const txtHist = await resHist.text();
      if (txtHist.startsWith('{')) {
        const jsonHist = JSON.parse(txtHist);
        if (jsonHist.success && Array.isArray(jsonHist.data)) {
          setIngestHistory(jsonHist.data);
        }
      }
    } catch {
      setIngestHistory([]);
    }

    // 2. Baza Dostawców & Dialektów
    try {
      const resVendors = await fetch('/api/biuro/vendor-catalog');
      const txtV = await resVendors.text();
      if (txtV.startsWith('{')) {
        const jsonV = JSON.parse(txtV);
        if (jsonV.success) {
          setVendors(jsonV.vendors || []);
          setVendorRules(jsonV.data || []);
          if (!selectedVendorNip && jsonV.vendors?.length > 0) {
            setSelectedVendorNip(jsonV.vendors[0].nip);
          }
        }
      }
    } catch {
      setVendors([]);
      setVendorRules([]);
    }

    // 3. Lista budów z Firestore (sites)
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
  };

  useEffect(() => {
    loadAppData();
  }, []);

  // Przetwarzanie pliku z pełną automatyczną orkiestracją A2A
  const processFileOrBlob = async (fileBlob: Blob, fileName: string, force = false) => {
    setIsProcessing(true);
    setUploadError(null);
    setMultiDocBanner(null);
    setSelectedFileName(fileName);
    setCurrentPayload(null);
    setCurrentReconciled(null);
    setCurrentInvoiceReconciliation(null);
    setA2aMeta(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 180000);

    try {
      const formData = new FormData();
      formData.append('file', fileBlob, fileName);
      if (force) formData.append('force', 'true');

      const res = await fetch('/api/biuro/process-document', {
        method: 'POST',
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

      const payload = json.data as CanonicalIngestPayload;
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
          if (force) formData.append('force', 'true');

          const res = await fetch('/api/biuro/process-document', {
            method: 'POST',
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
          } else {
            const payload = json.data as CanonicalIngestPayload;
            const docCategory =
              json.invoice_reconciliation?.invoice_category ||
              json.reconciled_delivery?.metadata?.document_category ||
              payload.document?.invoice_category ||
              'MATERIAL_PURCHASE';
            setBatchQueue(prev =>
              prev.map(it =>
                it.id === itemId
                  ? {
                      ...it,
                      status: 'DONE',
                      docType: payload.document?.type || 'DOKUMENT',
                      docNumber:
                        json.multi_document && json.processed_count > 1
                          ? `${json.processed_count} dok. (${(json.extracted_numbers || []).slice(0, 2).join(', ')}...)`
                          : payload.document?.number || undefined,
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
  const handleDeleteWz = async (reconciliationId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Czy na pewno chcesz trwale usunąć dokument WZ (${reconciliationId})?`)) return;

    try {
      const res = await fetch(`/api/biuro/reconciled-deliveries?id=${encodeURIComponent(reconciliationId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setSavedDeliveries(prev => prev.filter(d => d.reconciliation_id !== reconciliationId));
        if (expandedWzId === reconciliationId) setExpandedWzId(null);
      }
    } catch (err) {
      console.error('Błąd podczas usuwania WZ:', err);
    }
  };

  // Szybkie zatwierdzenie WZ w tabeli 2. Zapisane WZ & Dostawy
  const handleApproveWzQuick = async (reconciliationId: string, e: React.MouseEvent) => {
    e.stopPropagation();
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
  const handleChangeWzSite = async (reconciliationId: string, siteId: string, e: React.ChangeEvent<HTMLSelectElement>) => {
    e.stopPropagation();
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

    try {
      await fetch('/api/biuro/reconciled-deliveries', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reconciliation_id: reconciliationId,
          target_site_id: siteId || null,
          target_site: targetSiteName,
        }),
      });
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

  return (
    <div className="space-y-6 pb-12 font-sans max-w-7xl mx-auto">
      {/* ── NAGŁÓWEK MODUŁU BIURO AI ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">🏢</span>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Biuro AI & Automatyzacja Dokumentów (PESAM 3.0)
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 uppercase tracking-wider">
              Czysta Baza Produkcyjna
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-3xl">
            Mózg logistyczno-finansowy: automatyczne przetwarzanie dokumentów WZ, dopasowanie do listy budów, normalizacja dwutorowa oraz przygotowanie pod parowanie z fakturami KSeF.
          </p>
        </div>
      </div>

      {/* ── ZAKŁADKI SYSTEMU ── */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('ingest_lab')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'ingest_lab'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <span>🚀</span>
          <span>1. Ingestia & Agenci A2A</span>
        </button>

        <button
          onClick={() => setActiveTab('saved_wz')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'saved_wz'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <span>📦</span>
          <span>2. Zapisane WZ & Dostawy ({savedDeliveries.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('invoices')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'invoices'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <span>🧾</span>
          <span>Faktury: Z WZ / Bez WZ / Podwykonawcy ({savedInvoices.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('vendors')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'vendors'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <span>🏢</span>
          <span>3. Baza Dostawców & Dialektów ({vendors.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('materials_catalog')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'materials_catalog'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <span>📐</span>
          <span>4. Reguły Normalizacji</span>
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'settings'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 border border-indigo-200'
          }`}
        >
          <span>⚙️</span>
          <span>5. Ustawienia & Reguły Decyzyjne</span>
        </button>

        <button
          onClick={() => setActiveTab('architecture')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'architecture'
              ? 'bg-slate-800 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <span>📐</span>
          <span>Architektura A2A</span>
        </button>

        <button
          onClick={() => setActiveTab('logs')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'logs'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <span>📜</span>
          <span>Logi A2A</span>
        </button>

        <button
          onClick={() => setActiveTab('vendor_rules')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'vendor_rules'
              ? 'bg-purple-700 text-white shadow-sm'
              : 'bg-white text-purple-800 hover:bg-purple-50 border border-purple-200'
          }`}
        >
          <span>🧠</span>
          <span>Reguły Dostawców (AI)</span>
        </button>
      </div>

      {/* ── WIDOK 1: INGESTIA & AGENT OBSERVABILITY ── */}
      {activeTab === 'ingest_lab' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Wprowadź dokument WZ lub fakturę (Automatyczny Potok 8 Agentów)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upuść plik PDF, skan z telefonu lub XML/JSON KSeF. System automatycznie rozpozna pozycje, dopasuje budowę z Twojej listy, przeliczy jednostki i zapisze WZ w bazie.
              </p>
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
                const doneCount = batchQueue.filter(i => i.status === 'DONE' || i.status === 'DUPLICATE' || i.status === 'ERROR').length;
                const okCount = batchQueue.filter(i => i.status === 'DONE').length;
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

      {/* ── WIDOK 2: ZAPISANE WZ & DOSTAWY (MASTER-DETAIL Z ROZWIJANIEM) ── */}
      {activeTab === 'saved_wz' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <span>📦</span> Zapisane Dokumenty WZ (`reconciled_deliveries`)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kliknij wybrany wiersz WZ, aby rozwinąć wszystkie szczegóły pozycji, przeliczników oraz audytu. Możesz także zmienić przypisaną budowę lub usunąć WZ.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWzCategoryFilter('ALL')}
                  className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition ${
                    wzCategoryFilter === 'ALL' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Wszystkie ({savedDeliveries.length})
                </button>
                <button
                  type="button"
                  onClick={() => setWzCategoryFilter('MATERIAL_PURCHASE')}
                  className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition ${
                    wzCategoryFilter === 'MATERIAL_PURCHASE' ? 'bg-sky-600 text-white' : 'bg-sky-50 text-sky-900 border border-sky-200 hover:bg-sky-100'
                  }`}
                >
                  📦 Materiałowe ({savedDeliveries.filter(d => d.metadata?.document_category !== 'SUBCONTRACTOR_SERVICE').length})
                </button>
                <button
                  type="button"
                  onClick={() => setWzCategoryFilter('SUBCONTRACTOR_SERVICE')}
                  className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition ${
                    wzCategoryFilter === 'SUBCONTRACTOR_SERVICE' ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100'
                  }`}
                >
                  🛠️ Usługowe ({savedDeliveries.filter(d => d.metadata?.document_category === 'SUBCONTRACTOR_SERVICE').length})
                </button>
                {savedDeliveries.some(d => !d.parties?.target_site_id) && (
                  <button
                    type="button"
                    onClick={() => setWzCategoryFilter('NEEDS_SITE')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition ${
                      wzCategoryFilter === 'NEEDS_SITE' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    ⚠️ Do wyboru budowy ({savedDeliveries.filter(d => !d.parties?.target_site_id).length})
                  </button>
                )}
              </div>
            </div>

            {savedDeliveries.length === 0 ? (
              <div className="p-10 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl space-y-2">
                <span className="text-3xl block">📭</span>
                <div className="font-bold text-slate-700 text-sm">Brak zapisanych dokumentów WZ w bazie</div>
                <p className="text-xs text-slate-500">
                  Wgraj pierwszy plik WZ w zakładce <b>1. Ingestia & Agenci A2A</b>, a pojawi się on tutaj automatycznie.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                      <th className="p-3 w-8"></th>
                      <th className="p-3">Dostawca</th>
                      <th className="p-3">Numer WZ</th>
                      <th className="p-3 text-center">Typ</th>
                      <th className="p-3 text-center">Pozycje</th>
                      <th className="p-3 text-right">Kwota Netto / Brutto</th>
                      <th className="p-3">Budowa (Lista Budów)</th>
                      <th className="p-3 text-center">Nagranie Kierowcy</th>
                      <th className="p-3 text-center">Dopasowanie do FV</th>
                      <th className="p-3 text-center">Podpis Kierownika</th>
                      <th className="p-3 text-center">Akcje</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {savedDeliveries
                      .filter(del => {
                        if (wzCategoryFilter === 'NEEDS_SITE') {
                          return !del.parties?.target_site_id;
                        }
                        if (wzCategoryFilter === 'SUBCONTRACTOR_SERVICE') {
                          return del.metadata?.document_category === 'SUBCONTRACTOR_SERVICE';
                        }
                        if (wzCategoryFilter === 'MATERIAL_PURCHASE') {
                          return del.metadata?.document_category !== 'SUBCONTRACTOR_SERVICE';
                        }
                        return true;
                      })
                      .map((del) => {
                      const isExpanded = expandedWzId === del.reconciliation_id;
                      const hasAudio = Boolean(del.driver_audit?.is_physically_confirmed || del.driver_audit?.driver_audio_text);
                      const isSigned = Boolean(del.manager_signature?.is_signed);
                      const wzNature = getDocumentNatureMeta(del.metadata?.document_category);

                      return (
                        <React.Fragment key={del.reconciliation_id}>
                          {/* GŁÓWNY WIERSZ WZ */}
                          <tr
                            onClick={() => setExpandedWzId(isExpanded ? null : del.reconciliation_id)}
                            className={`cursor-pointer transition ${isExpanded ? 'bg-blue-50/60' : 'hover:bg-slate-50'}`}
                          >
                            <td className="p-3 text-center text-slate-400 font-bold">
                              {isExpanded ? '▼' : '▶'}
                            </td>
                            <td className="p-3">
                              <div className="font-bold text-slate-900 truncate max-w-[200px]">
                                {del.parties.vendor.name}
                              </div>
                              <div className="font-mono text-slate-400 text-[10px]">
                                NIP: {del.parties.vendor.nip || 'Brak'}
                              </div>
                            </td>
                            <td className="p-3 font-mono font-bold text-blue-700">
                              {del.metadata.source_wz_id}
                            </td>
                            <td className="p-3 text-center">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${wzNature.badgeClass}`}>
                                {wzNature.wzBadgeLabel}
                              </span>
                            </td>
                            <td className="p-3 text-center font-mono font-bold text-slate-700">
                              {del.items?.length || 0} poz.
                            </td>
                            <td className="p-3 text-right font-mono">
                              <div className="font-bold text-slate-900">{del.financial_summary.total_net_wz.toFixed(2)} zł</div>
                              <div className="text-[10px] text-emerald-700 font-bold">{del.financial_summary.total_gross_wz.toFixed(2)} zł br.</div>
                            </td>
                            <td
                              className={`p-3 ${!del.parties.target_site_id ? 'bg-amber-50 border-x border-amber-300' : ''}`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="space-y-1">
                                <select
                                  value={del.parties.target_site_id || ''}
                                  onChange={(e) => handleChangeWzSite(del.reconciliation_id, e.target.value, e)}
                                  className={`px-2 py-1 rounded-lg text-xs font-semibold text-slate-800 max-w-[200px] truncate cursor-pointer ${
                                    !del.parties.target_site_id
                                      ? 'bg-white border-2 border-amber-400'
                                      : 'bg-white border border-slate-300'
                                  }`}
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
                                {!del.parties.target_site_id && (
                                  <div className="text-[10px] font-bold text-amber-900 leading-tight max-w-[210px]">
                                    {del.parties.site_match_status === 'AMBIGUOUS'
                                      ? `⚠️ Wybierz właściwą budowę (na WZ: "${del.parties.raw_site_hint || del.parties.target_site}")`
                                      : `⚠️ Nieznana budowa "${del.parties.raw_site_hint || del.parties.target_site}" — przypisz z listy PESAM`}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="p-3 text-center font-mono">
                              {hasAudio ? (
                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[10px] font-bold">
                                  🎙️ Powiązano
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-bold">
                                  🔇 Brak nagrania
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-center font-mono text-[10px]">
                              {(() => {
                                const invNos =
                                  del.financial_summary.ksef_matched_invoice_nos &&
                                  del.financial_summary.ksef_matched_invoice_nos.length > 0
                                    ? del.financial_summary.ksef_matched_invoice_nos
                                    : del.financial_summary.ksef_matched_invoice_no
                                    ? [del.financial_summary.ksef_matched_invoice_no]
                                    : [];
                                const billingStatus = del.financial_summary.billing_status;
                                if (invNos.length === 0) {
                                  return <span className="text-slate-400 italic">— Oczekuje na FV</span>;
                                }
                                return (
                                  <div className="flex flex-col items-center gap-1">
                                    {billingStatus === 'PARTIALLY_BILLED' && (
                                      <span className="px-1.5 py-0.5 bg-amber-100 text-amber-900 rounded text-[9px] font-bold">
                                        ⏳ Częściowo na FV
                                      </span>
                                    )}
                                    {billingStatus === 'FULLY_BILLED' && (
                                      <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[9px] font-bold">
                                        ✅ Rozliczone 100%
                                      </span>
                                    )}
                                    <div className="flex flex-wrap justify-center gap-1">
                                      {invNos.map(no => (
                                        <span key={no} className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded font-bold">
                                          {no}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="p-3 text-center font-mono" onClick={(e) => e.stopPropagation()}>
                              {isSigned ? (
                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[10px] font-bold">
                                  ✍️ Podpisano
                                </span>
                              ) : (
                                <div className="flex flex-col items-center gap-1">
                                  <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded text-[10px] font-bold">
                                    ⏳ Brak podpisu
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => handleApproveWzQuick(del.reconciliation_id, e)}
                                    className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold cursor-pointer transition"
                                  >
                                    ✅ Zatwierdź
                                  </button>
                                </div>
                              )}
                            </td>
                            <td className="p-3 text-center">
                              <button
                                type="button"
                                onClick={(e) => handleDeleteWz(del.reconciliation_id, e)}
                                className="px-2.5 py-1 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 rounded-lg text-[11px] font-bold transition cursor-pointer"
                                title="Usuń WZ z bazy"
                              >
                                🗑️ Usuń
                              </button>
                            </td>
                          </tr>

                          {/* ROZWINIĘTE SZCZEGÓŁY PO KLIKNIĘCIU W WIERSZ WZ */}
                          {isExpanded && (
                            <tr className="bg-slate-50/90">
                              <td colSpan={11} className="p-5 border-b border-slate-200">
                                <div className="space-y-4">
                                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                                    <div className="text-xs font-mono text-slate-600">
                                      ID Rekordu: <b className="text-slate-900">{del.reconciliation_id}</b> | Data utworzenia: <b>{new Date(del.metadata.created_at).toLocaleString('pl-PL')}</b>
                                    </div>
                                    <div className="text-xs font-semibold text-slate-700">
                                      Status weryfikacji: <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded font-mono">{del.metadata.status}</span>
                                    </div>
                                  </div>

                                  {/* Audyt głosu kierowcy w szczegółach */}
                                  <div className="p-3 bg-white border border-slate-200 rounded-xl text-xs">
                                    <span className="font-bold text-slate-800 block mb-1">🎙️ Szczegóły Powiązania z Nagraniem Kierowcy:</span>
                                    <span className="text-slate-600">{del.driver_audit?.verdict_reason || 'Brak powiązanej notatki audio dla tej dostawy.'}</span>
                                  </div>

                                  {/* Tabela pozycji dwutorowych (RAW vs NORMALIZED) */}
                                  <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
                                    <table className="w-full text-left text-xs border-collapse">
                                      <thead>
                                        <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px] border-b border-slate-200">
                                          <th className="p-2.5 w-10 text-center">Lp</th>
                                          <th className="p-2.5 bg-amber-50/60 border-r border-slate-200">TOR 1: Dane z WZ (RAW)</th>
                                          <th className="p-2.5 border-r border-slate-200">Przelicznik</th>
                                          <th className="p-2.5 bg-emerald-50/60">TOR 2: Znormalizowane PESAM (NORMALIZED)</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {del.items?.map(it => (
                                          <tr key={it.lp}>
                                            <td className="p-2.5 text-center font-mono text-slate-400">{it.lp}</td>
                                            <td className="p-2.5 bg-amber-50/20 border-r border-slate-200">
                                              <div className="font-semibold text-slate-800">{it.raw.name}</div>
                                              <div className="font-mono text-amber-800 text-[11px]">
                                                {it.raw.quantity} {it.raw.unit} × {it.raw.unit_price_net.toFixed(2)} zł = <b>{it.raw.total_net.toFixed(2)} zł</b>
                                              </div>
                                            </td>
                                            <td className="p-2.5 border-r border-slate-200 font-mono text-[11px] text-blue-700 font-bold">
                                              {it.conversion.formula}
                                            </td>
                                            <td className="p-2.5 bg-emerald-50/20">
                                              <div className="font-semibold text-emerald-900">{it.normalized.standard_name}</div>
                                              <div className="font-mono text-emerald-800 text-[11px]">
                                                {it.normalized.quantity} {it.normalized.unit} × {it.normalized.unit_price_net.toFixed(2)} zł/{it.normalized.unit} = <b>{it.normalized.total_net.toFixed(2)} zł</b>
                                              </div>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── WIDOK 2B: FAKTURY (Z WZ / BEZ WZ / PODWYKONAWCY) ── */}
      {activeTab === 'invoices' && (
        <BiuroInvoicesPanel
          invoices={savedInvoices}
          sites={sites}
          onRefresh={loadAppData}
        />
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

      {/* ── WIDOK 6: DOKUMENTACJA ARCHITEKTURY A2A ── */}
      {activeTab === 'architecture' && (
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
      )}

      {/* ── WIDOK 7: LOGI SYSTEMOWE A2A ── */}
      {activeTab === 'logs' && (
        <BiuroLogsPanel />
      )}

      {/* ── WIDOK 8: REGUŁY DOSTAWCÓW W JĘZYKU NATURALNYM ── */}
      {activeTab === 'vendor_rules' && (
        <BiuroVendorRulesPanel />
      )}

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
    </div>
  );
}
