// src/app/(dashboard)/dashboard/akceptacje/page.tsx
'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import BiuroOriginalViewer, {
  type OriginalViewerTarget,
} from '@/components/biuro/BiuroOriginalViewer';
import ZoomableImage from '@/components/biuro/ZoomableImage';

type AcceptanceDocType = 'WZ' | 'PARAGON' | 'DIRECT_INVOICE' | 'FINAL_INVOICE';
type AcceptanceCollectionType = 'WZ' | 'PARAGON' | 'INVOICE' | 'RECOVERY_QUEUE';

interface DisputeMessage {
  id: string;
  author_uid?: string | null;
  author_name: string;
  author_role: 'MANAGER' | 'BIURO';
  text: string;
  created_at: string;
}

interface DisputeInfo {
  status: 'OPEN' | 'RESOLVED';
  opened_at: string;
  opened_by: string;
  reason: string;
  resolved_at?: string | null;
  resolved_by?: string | null;
  messages: DisputeMessage[];
}

interface AcceptanceDocItem {
  docType: AcceptanceDocType;
  collectionType: AcceptanceCollectionType;
  docId: string;
  docNumber: string;
  date: string;
  vendorName: string;
  siteId: string | null;
  siteName: string;
  amountNet: number;
  amountGross?: number | null;
  driverReport?: {
    driverName?: string | null;
    text?: string | null;
  } | null;
  items: Array<{
    name: string;
    quantity?: number;
    unit?: string;
    unitPriceNet?: number | null;
    totalNet?: number | null;
  }>;
  sourceFile?: {
    storage_path: string;
    drive_file_id?: string | null;
    file_name: string;
    mime_type?: string;
  } | null;
  biuroVerified: boolean;
  biuroVerifiedBy?: string | null;
  awaitingBiuro?: boolean;
  managerSignature?: {
    is_signed: boolean;
    signed_at?: string;
    signed_by?: string;
    signed_by_uid?: string | null;
  } | null;
  dispute?: DisputeInfo | null;
}

interface ManagerPendingSummary {
  uid: string;
  fullName: string;
  email: string;
  totalPending: number;
  sites: Array<{
    siteId: string;
    siteName: string;
    wzCount: number;
    paragonCount: number;
    directInvoiceCount: number;
    finalInvoiceCount: number;
    totalCount: number;
    docs: AcceptanceDocItem[];
  }>;
}

interface AcceptancesPayload {
  success: boolean;
  actor: {
    uid: string;
    fullName: string;
    managedSiteIds: string[];
    isBiuroOrBoss: boolean;
  };
  counts: {
    badgeCount: number;
    managerPendingCount: number;
    openDisputesCount: number;
  };
  managerQueue: {
    wz: AcceptanceDocItem[];
    paragony: AcceptanceDocItem[];
    directInvoices: AcceptanceDocItem[];
    finalInvoices: AcceptanceDocItem[];
  };
  biuroView: {
    pendingByManager: ManagerPendingSummary[];
    disputes: AcceptanceDocItem[];
    unassignedSitePendingCount: number;
  } | null;
}

type ManagerTabKey = 'WZ' | 'PARAGON' | 'DIRECT_INVOICE' | 'FINAL_INVOICE';
type BiuroTabKey = 'PENDING_MANAGERS' | 'DISPUTES';

const QUICK_DISPUTE_REASONS = [
  'To nie na naszą budowę',
  'Brakowało części towaru / niezgodna ilość',
  'Uszkodzony lub zły materiał',
  'Nie zamawialiśmy tego — proszę o wyjaśnienie',
];

function docTypeLabel(docType: AcceptanceDocType): string {
  switch (docType) {
    case 'WZ':
      return '📦 WZ';
    case 'PARAGON':
      return '📄 Paragon';
    case 'DIRECT_INVOICE':
      return '⚡ Faktura bez WZ (KSeF)';
    case 'FINAL_INVOICE':
      return '🧾 Faktura końcowa';
  }
}

function getDocKey(doc: Pick<AcceptanceDocItem, 'collectionType' | 'docId'>): string {
  return `${doc.collectionType}:${doc.docId}`;
}

export default function CentrumAkceptacjiPage() {
  const { firebaseUser } = useAuth();

  const [data, setData] = useState<AcceptancesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [viewMode, setViewMode] = useState<'MANAGER' | 'BIURO'>('MANAGER');
  const [managerTab, setManagerTab] = useState<ManagerTabKey>('WZ');
  const [selectedSiteFilter, setSelectedSiteFilter] = useState<string>('ALL');
  const [selectedDocKey, setSelectedDocKey] = useState<string | null>(null);
  const [biuroTab, setBiuroTab] = useState<BiuroTabKey>('PENDING_MANAGERS');
  const [disputeFilter, setDisputeFilter] = useState<'OPEN' | 'ALL'>('OPEN');

  const [busyDocKey, setBusyDocKey] = useState<string | null>(null);
  const [expandedManagers, setExpandedManagers] = useState<Record<string, boolean>>({});

  // Podgląd oryginału obok przetworzonego dokumentu (bezpieczny Blob URL z tokenem Firebase)
  const [inlinePreview, setInlinePreview] = useState<{
    key: string;
    url: string | null;
    isImage: boolean;
    loading: boolean;
    error: string | null;
  }>({ key: '', url: null, isImage: false, loading: false, error: null });

  // Modal zgłoszenia uwagi / odrzucenia przez kierownika
  const [disputeModalDoc, setDisputeModalDoc] = useState<AcceptanceDocItem | null>(null);
  const [disputeComment, setDisputeComment] = useState('');

  // Odpowiedzi Biura w zakładce Uwagi od kierowników
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Pełnoekranowy podgląd oryginału (dla przycisku Powiększ / widoku Biura)
  const [viewerTarget, setViewerTarget] = useState<OriginalViewerTarget | null>(null);

  const fetchAcceptances = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/biuro/acceptances', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = (await res.json()) as AcceptancesPayload & { error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się pobrać danych Centrum Akceptacji.');
      }
      setData(json);
      setViewMode((prev) => {
        const hasSites = json.actor.managedSiteIds.length > 0;
        const isBiuro = json.actor.isBiuroOrBoss;
        if (prev === 'MANAGER' && !hasSites && isBiuro) return 'BIURO';
        if (prev === 'BIURO' && !isBiuro && hasSites) return 'MANAGER';
        return prev;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd ładowania Centrum Akceptacji.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void fetchAcceptances();
  }, [fetchAcceptances]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const rawManagerList: AcceptanceDocItem[] = useMemo(() => {
    if (!data) return [];
    if (managerTab === 'WZ') return data.managerQueue.wz;
    if (managerTab === 'PARAGON') return data.managerQueue.paragony;
    if (managerTab === 'DIRECT_INVOICE') return data.managerQueue.directInvoices;
    return data.managerQueue.finalInvoices;
  }, [data, managerTab]);

  const availableSitesInTab = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of rawManagerList) {
      if (d.siteId) map.set(d.siteId, d.siteName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [rawManagerList]);

  const filteredManagerList = useMemo(() => {
    if (selectedSiteFilter === 'ALL') return rawManagerList;
    return rawManagerList.filter((d) => d.siteId === selectedSiteFilter);
  }, [rawManagerList, selectedSiteFilter]);

  // Automatyczny wybór pierwszego dokumentu na liście (lub kolejnego po podpisie)
  const selectedDoc: AcceptanceDocItem | null = useMemo(() => {
    if (filteredManagerList.length === 0) return null;
    if (selectedDocKey) {
      const found = filteredManagerList.find((d) => getDocKey(d) === selectedDocKey);
      if (found) return found;
    }
    return filteredManagerList[0];
  }, [filteredManagerList, selectedDocKey]);

  // Ładowanie oryginalnego pliku (PDF / zdjęcie) obok przetworzonego dokumentu
  useEffect(() => {
    let active = true;
    let createdObjectUrl: string | null = null;

    if (!selectedDoc || !firebaseUser) {
      setInlinePreview({ key: '', url: null, isImage: false, loading: false, error: null });
      return;
    }

    const sf = selectedDoc.sourceFile;
    if (!sf?.storage_path && !sf?.drive_file_id) {
      setInlinePreview({
        key: getDocKey(selectedDoc),
        url: null,
        isImage: false,
        loading: false,
        error: null,
      });
      return;
    }

    const key = getDocKey(selectedDoc);
    const previewEndpoint = sf.drive_file_id
      ? `/api/biuro/document-preview?driveFileId=${encodeURIComponent(sf.drive_file_id)}&path=${encodeURIComponent(sf.storage_path || '')}`
      : `/api/biuro/document-preview?path=${encodeURIComponent(sf.storage_path)}`;

    const isImgHint =
      Boolean(sf.mime_type?.startsWith('image/')) ||
      /\.(png|jpe?g|webp|gif)$/i.test(sf.storage_path || sf.file_name || '');

    setInlinePreview({ key, url: null, isImage: isImgHint, loading: true, error: null });

    (async () => {
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch(previewEndpoint, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          throw new Error('Nie udało się załadować oryginału dokumentu.');
        }
        const blob = await res.blob();
        if (!active) return;
        const mime = blob.type || sf.mime_type || '';
        const isImg = mime.startsWith('image/') || isImgHint;
        createdObjectUrl = URL.createObjectURL(blob);
        setInlinePreview({
          key,
          url: createdObjectUrl,
          isImage: isImg,
          loading: false,
          error: null,
        });
      } catch (err) {
        if (!active) return;
        setInlinePreview({
          key,
          url: null,
          isImage: isImgHint,
          loading: false,
          error: err instanceof Error ? err.message : 'Błąd podglądu oryginału.',
        });
      }
    })();

    return () => {
      active = false;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [selectedDoc, firebaseUser]);

  const sendAction = async (payload: {
    action: 'SIGN' | 'DISPUTE' | 'REPLY_DISPUTE';
    collectionType: AcceptanceCollectionType;
    docId: string;
    comment?: string;
    closeCase?: boolean;
  }) => {
    if (!firebaseUser) return false;
    const key = `${payload.collectionType}:${payload.docId}`;
    setBusyDocKey(key);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/biuro/acceptances', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zapisać akcji.');
      }
      window.dispatchEvent(new Event('pesam-acceptances-updated'));
      await fetchAcceptances();
      return true;
    } catch (err) {
      setToast({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Wystąpił błąd podczas zapisu.',
      });
      return false;
    } finally {
      setBusyDocKey(null);
    }
  };

  const handleSignDoc = async (doc: AcceptanceDocItem) => {
    const ok = await sendAction({
      action: 'SIGN',
      collectionType: doc.collectionType,
      docId: doc.docId,
    });
    if (ok) {
      setToast({
        kind: 'success',
        text: `Podpisano dokument ${doc.docNumber}. Zniknął z kolejki budowy ${doc.siteName}.`,
      });
    }
  };

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeModalDoc) return;
    const trimmed = disputeComment.trim();
    if (trimmed.length < 2) {
      setToast({ kind: 'error', text: 'Wpisz krótką uwagę dla Biura.' });
      return;
    }
    const ok = await sendAction({
      action: 'DISPUTE',
      collectionType: disputeModalDoc.collectionType,
      docId: disputeModalDoc.docId,
      comment: trimmed,
    });
    if (ok) {
      setToast({
        kind: 'success',
        text: `Uwaga do dokumentu ${disputeModalDoc.docNumber} została wysłana do Biura.`,
      });
      setDisputeModalDoc(null);
      setDisputeComment('');
    }
  };

  const handleBiuroReply = async (doc: AcceptanceDocItem, closeCase: boolean) => {
    const key = getDocKey(doc);
    const comment = (replyDrafts[key] || '').trim();
    if (!comment && !closeCase) {
      setToast({ kind: 'error', text: 'Wpisz odpowiedź przed wysłaniem.' });
      return;
    }
    const ok = await sendAction({
      action: 'REPLY_DISPUTE',
      collectionType: doc.collectionType,
      docId: doc.docId,
      comment,
      closeCase,
    });
    if (ok) {
      setReplyDrafts((prev) => ({ ...prev, [key]: '' }));
      setToast({
        kind: 'success',
        text: closeCase
          ? `Sprawa dla dokumentu ${doc.docNumber} została zamknięta.`
          : `Wysłano odpowiedź do dokumentu ${doc.docNumber}.`,
      });
    }
  };

  const openOriginalFullscreen = (doc: AcceptanceDocItem) => {
    if (!doc.sourceFile?.storage_path && !doc.sourceFile?.drive_file_id) return;
    setViewerTarget({
      storagePath: doc.sourceFile.storage_path || '',
      driveFileId: doc.sourceFile.drive_file_id || null,
      fileName: doc.sourceFile.file_name || doc.docNumber,
      mimeType: doc.sourceFile.mime_type,
      title: `${docTypeLabel(doc.docType)} ${doc.docNumber} — ${doc.siteName}`,
    });
  };

  const hasManagedSites = (data?.actor.managedSiteIds.length || 0) > 0;
  const isBiuroOrBoss = Boolean(data?.actor.isBiuroOrBoss);

  const filteredDisputes = (data?.biuroView?.disputes || []).filter((d) =>
    disputeFilter === 'OPEN' ? d.dispute?.status === 'OPEN' : true
  );

  return (
    <div className="p-4 md:p-6 max-w-[1680px] mx-auto space-y-5">
      {/* Nagłówek */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 md:p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 flex items-center gap-2.5">
            <span>📬</span>
            <span>Centrum Akceptacji</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Podpisy kierowników budów (niezależnie od statusu weryfikacji Biura) oraz bezpośrednia komunikacja z Biurem.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasManagedSites && isBiuroOrBoss && (
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('MANAGER')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'MANAGER'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                👷 Widok Kierownika ({data?.counts.managerPendingCount || 0})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('BIURO')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'BIURO'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🏢 Widok Biura / Szefa ({data?.counts.openDisputesCount || 0} uwag)
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void fetchAcceptances()}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            {loading ? '⏳ Odświeżanie...' : '🔄 Odśwież'}
          </button>
        </div>
      </div>

      {/* Powiadomienie inline */}
      {toast && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
            toast.kind === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{toast.kind === 'success' ? '✅ ' : '❌ '}{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs opacity-70 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
          ❌ {errorMsg}
        </div>
      )}

      {loading && !data ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          Ładowanie dokumentów Centrum Akceptacji...
        </div>
      ) : !hasManagedSites && !isBiuroOrBoss ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <div className="text-4xl">🏗️</div>
          <h2 className="text-base font-bold text-slate-800">Brak przypisanych budów do podpisywania</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Twoje konto nie ma obecnie przypisanych budów w polu „Faktycznie zarządza budowami (podpisy i dokumenty)”.
            Poproś administratora o przypisanie Twoich budów w panelu Pracownicy i Uprawnienia.
          </p>
        </div>
      ) : viewMode === 'MANAGER' && hasManagedSites ? (
        /* ── WIDOK KIEROWNIKA BUDOWY (MASTER-DETAIL + SPLIT VIEW OBOK SIEBIE) ── */
        <div className="space-y-4">
          {/* 4 zakładki zgodnie z kolejnością obiegu */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {(
              [
                {
                  key: 'WZ' as ManagerTabKey,
                  icon: '📦',
                  title: 'WZ',
                  subtitle: 'Dostawy na budowę',
                  count: data?.managerQueue.wz.length || 0,
                },
                {
                  key: 'PARAGON' as ManagerTabKey,
                  icon: '📄',
                  title: 'Paragony',
                  subtitle: 'Paragony z budowy',
                  count: data?.managerQueue.paragony.length || 0,
                },
                {
                  key: 'DIRECT_INVOICE' as ManagerTabKey,
                  icon: '⚡',
                  title: 'Faktury bezpośrednie (KSeF)',
                  subtitle: 'Zakupy bez WZ',
                  count: data?.managerQueue.directInvoices.length || 0,
                },
                {
                  key: 'FINAL_INVOICE' as ManagerTabKey,
                  icon: '🧾',
                  title: 'Faktury końcowe',
                  subtitle: 'Rozliczenia miesiąca',
                  count: data?.managerQueue.finalInvoices.length || 0,
                },
              ] as const
            ).map((tab) => {
              const active = managerTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setManagerTab(tab.key);
                    setSelectedSiteFilter('ALL');
                    setSelectedDocKey(null);
                  }}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-white text-slate-800 border-slate-200 hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-lg">{tab.icon}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-black ${
                        active
                          ? 'bg-white/20 text-white'
                          : tab.count > 0
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </div>
                  <div className="text-xs font-extrabold mt-1.5 leading-tight">{tab.title}</div>
                  <div className={`text-[11px] mt-0.5 ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                    {tab.subtitle}
                  </div>
                </button>
              );
            })}
          </div>

          {filteredManagerList.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
              <div className="text-4xl">✅</div>
              <div className="text-sm font-bold text-slate-800">
                Wszystko podpisane w tej zakładce!
              </div>
              <p className="text-xs text-slate-500">
                Nie ma żadnych oczekujących dokumentów z Twoich zarządzanych budów.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* LEWY PANEL: Przewijana lista wielu dokumentów (WZ / Paragony / Faktury) */}
              <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col lg:max-h-[calc(100vh-250px)]">
                <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2 shrink-0">
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-700">
                    <span>Dokumenty do podpisu</span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-black">
                      {filteredManagerList.length}
                    </span>
                  </div>
                  {availableSitesInTab.length > 1 && (
                    <select
                      value={selectedSiteFilter}
                      onChange={(e) => {
                        setSelectedSiteFilter(e.target.value);
                        setSelectedDocKey(null);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="ALL">Wszystkie moje budowy ({rawManagerList.length})</option>
                      {availableSitesInTab.map((s) => (
                        <option key={s.id} value={s.id}>
                          📍 {s.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
                  {filteredManagerList.map((doc) => {
                    const key = getDocKey(doc);
                    const isSelected = selectedDoc && getDocKey(selectedDoc) === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedDocKey(key)}
                        className={`w-full text-left p-3.5 transition cursor-pointer border-l-4 ${
                          isSelected
                            ? 'bg-blue-50/80 border-l-blue-600'
                            : 'bg-white hover:bg-slate-50 border-l-transparent'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-mono text-xs font-black text-slate-900 truncate">
                            {doc.docNumber}
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-800 shrink-0">
                            {doc.amountNet.toFixed(2)} zł
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 truncate mt-0.5">
                          {doc.vendorName}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold truncate max-w-[140px]">
                            📍 {doc.siteName}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">{doc.date}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                          {doc.awaitingBiuro ? (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                              ⏳ Czeka też na Biuro
                            </span>
                          ) : doc.biuroVerified ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                              ✓ Biuro OK
                            </span>
                          ) : null}
                          {doc.dispute?.status === 'OPEN' && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold">
                              💬 Uwaga
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* PRAWY OBSZAR ROBOCZY: Przetworzony dokument OBOK Oryginału (PDF / Zdjęcie) */}
              {selectedDoc && (() => {
                const key = getDocKey(selectedDoc);
                const isBusy = busyDocKey === key;
                const hasOriginal = Boolean(
                  selectedDoc.sourceFile?.storage_path || selectedDoc.sourceFile?.drive_file_id
                );

                return (
                  <div className="lg:col-span-9 grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                    {/* KOLUMNA 1: Przetworzona WZ / Faktura / Paragon + Przyciski decyzji */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col xl:max-h-[calc(100vh-250px)]">
                      {/* Nagłówek + przyciski decyzji na górze */}
                      <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-3 shrink-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-base font-black text-slate-900">
                                {selectedDoc.docNumber}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-bold">
                                📍 {selectedDoc.siteName}
                              </span>
                            </div>
                            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-800">{selectedDoc.vendorName}</span>
                              <span>·</span>
                              <span className="font-mono text-slate-500">{selectedDoc.date}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <span className="text-[11px] font-bold text-rose-600">
                                ❌ Czeka na podpis kierownika
                              </span>
                              {selectedDoc.awaitingBiuro && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                                  ⏳ Biuro jeszcze nie weryfikowało — możesz już podpisać
                                </span>
                              )}
                              {selectedDoc.biuroVerified && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                  ✓ Zweryfikowało Biuro{selectedDoc.biuroVerifiedBy ? ` (${selectedDoc.biuroVerifiedBy})` : ''}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right font-mono shrink-0">
                            <div className="text-base font-black text-slate-900">
                              {selectedDoc.amountNet.toFixed(2)} zł
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500">
                              {selectedDoc.docType === 'PARAGON' ? 'brutto' : 'netto'}
                            </div>
                            {selectedDoc.amountGross !== null &&
                              selectedDoc.amountGross !== undefined &&
                              selectedDoc.docType !== 'PARAGON' && (
                                <div className="text-[11px] font-bold text-emerald-700">
                                  {selectedDoc.amountGross.toFixed(2)} zł brutto
                                </div>
                              )}
                          </div>
                        </div>

                        {/* Przyciski decyzji kierownika */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSignDoc(selectedDoc)}
                            className="flex-1 min-w-[180px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs cursor-pointer transition disabled:opacity-50"
                          >
                            {isBusy ? '⏳ Zapisywanie...' : '✅ Potwierdzam (Podpisz)'}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setDisputeModalDoc(selectedDoc);
                              setDisputeComment('');
                            }}
                            className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-extrabold cursor-pointer transition disabled:opacity-50"
                          >
                            💬 Zgłoś uwagę / Odrzuć
                          </button>
                        </div>
                      </div>

                      {/* Przewijana zawartość: meldunek kierowcy, pozycje, korespondencja */}
                      <div className="p-4 space-y-4 overflow-y-auto flex-1">
                        {selectedDoc.driverReport?.text && (
                          <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs space-y-1">
                            <div className="font-bold text-indigo-900">
                              🎙️ Meldunek kierowcy
                              {selectedDoc.driverReport.driverName
                                ? ` (${selectedDoc.driverReport.driverName})`
                                : ''}
                            </div>
                            <p className="text-indigo-950/90 leading-relaxed">
                              {selectedDoc.driverReport.text}
                            </p>
                          </div>
                        )}

                        <div className="space-y-2">
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                            Pozycje przetworzonego dokumentu ({selectedDoc.items.length})
                          </div>
                          {selectedDoc.items.length === 0 ? (
                            <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
                              Brak odczytanych pozycji — sprawdź oryginał po prawej.
                            </div>
                          ) : (
                            <div className="overflow-x-auto border border-slate-200 rounded-xl">
                              <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                  <tr className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px] border-b border-slate-200">
                                    <th className="p-2 w-8">#</th>
                                    <th className="p-2">Pozycja</th>
                                    <th className="p-2 text-right">Ilość</th>
                                    <th className="p-2 text-right">Netto</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {selectedDoc.items.map((it, idx) => (
                                    <tr key={`${key}-item-${idx}`}>
                                      <td className="p-2 font-mono text-slate-400">{idx + 1}</td>
                                      <td className="p-2 font-medium text-slate-800">{it.name}</td>
                                      <td className="p-2 text-right font-mono text-slate-700 whitespace-nowrap">
                                        {it.quantity !== undefined ? it.quantity : '—'} {it.unit || ''}
                                      </td>
                                      <td className="p-2 text-right font-mono font-semibold text-slate-800 whitespace-nowrap">
                                        {it.totalNet !== null && it.totalNet !== undefined
                                          ? `${Number(it.totalNet).toFixed(2)} zł`
                                          : '—'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>

                        {selectedDoc.dispute?.messages && selectedDoc.dispute.messages.length > 0 && (
                          <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                            <div className="text-[11px] font-bold text-amber-900 uppercase">
                              💬 Korespondencja z Biurem
                            </div>
                            <div className="space-y-1.5">
                              {selectedDoc.dispute.messages.map((m) => (
                                <div
                                  key={m.id}
                                  className={`p-2.5 rounded-lg text-xs ${
                                    m.author_role === 'BIURO'
                                      ? 'bg-white border border-blue-200 text-slate-800'
                                      : 'bg-amber-100/70 border border-amber-200 text-amber-950'
                                  }`}
                                >
                                  <div className="flex items-center justify-between text-[10px] font-bold opacity-75 mb-0.5">
                                    <span>
                                      {m.author_role === 'BIURO' ? '🏢 Biuro' : '👷 Kierownik'}:{' '}
                                      {m.author_name}
                                    </span>
                                    <span>{m.created_at.slice(0, 16).replace('T', ' ')}</span>
                                  </div>
                                  <div>{m.text}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* KOLUMNA 2: Oryginał dokumentu (Zdjęcie / PDF) ZAWSZE OBOK */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col h-[560px] xl:h-[calc(100vh-250px)]">
                      <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Oryginał dokumentu (Zdjęcie / PDF)
                          </div>
                          <div className="text-xs font-bold truncate">
                            {selectedDoc.sourceFile?.file_name || selectedDoc.docNumber}
                          </div>
                        </div>
                        {hasOriginal && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openOriginalFullscreen(selectedDoc)}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-100 border border-slate-700 cursor-pointer"
                            >
                              ⛶ Pełny ekran
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex-1 bg-slate-100 overflow-hidden flex items-center justify-center p-2">
                        {!hasOriginal ? (
                          <div className="text-center p-8 space-y-2 text-slate-500">
                            <div className="text-4xl">📄</div>
                            <div className="text-xs font-bold text-slate-700">
                              Brak załączonego zdjęcia lub PDF
                            </div>
                            <p className="text-[11px]">
                              Ten dokument nie posiada pliku źródłowego w archiwum.
                            </p>
                          </div>
                        ) : inlinePreview.loading ? (
                          <div className="text-xs font-semibold text-slate-500">
                            ⏳ Ładowanie oryginału...
                          </div>
                        ) : inlinePreview.error ? (
                          <div className="text-center p-6 space-y-2">
                            <div className="text-xs font-bold text-rose-700">
                              ❌ {inlinePreview.error}
                            </div>
                            <button
                              type="button"
                              onClick={() => openOriginalFullscreen(selectedDoc)}
                              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
                            >
                              Spróbuj otworzyć w oknie podglądu
                            </button>
                          </div>
                        ) : inlinePreview.url ? (
                          inlinePreview.isImage ? (
                            <ZoomableImage
                              src={inlinePreview.url}
                              alt={selectedDoc.sourceFile?.file_name || selectedDoc.docNumber}
                            />
                          ) : (
                            <iframe
                              src={inlinePreview.url}
                              title={selectedDoc.sourceFile?.file_name || selectedDoc.docNumber}
                              className="w-full h-full border-0 rounded bg-white"
                            />
                          )
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      ) : (
        /* ── WIDOK BIURA / SZEFA ── */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBiuroTab('PENDING_MANAGERS')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                biuroTab === 'PENDING_MANAGERS'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              ⏳ Oczekuje u kierowników (
              {data?.biuroView?.pendingByManager.reduce((s, m) => s + m.totalPending, 0) || 0})
            </button>
            <button
              type="button"
              onClick={() => setBiuroTab('DISPUTES')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-2 ${
                biuroTab === 'DISPUTES'
                  ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-rose-300'
              }`}
            >
              <span>💬 Uwagi od kierowników</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  biuroTab === 'DISPUTES'
                    ? 'bg-white/20 text-white'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {data?.counts.openDisputesCount || 0}
              </span>
            </button>
          </div>

          {biuroTab === 'PENDING_MANAGERS' ? (
            <div className="space-y-4">
              {(data?.biuroView?.unassignedSitePendingCount || 0) > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
                  ⚠️ Jest {data?.biuroView?.unassignedSitePendingCount} niepodpisanych dokumentów na budowach, które nie mają jeszcze przypisanego żadnego kierownika w polu „Faktycznie zarządza budowami”.
                </div>
              )}

              {!data?.biuroView?.pendingByManager.length ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                  Żaden pracownik nie ma jeszcze przypisanych budów w polu „Faktycznie zarządza budowami”.
                </div>
              ) : (
                data.biuroView.pendingByManager.map((mgr) => {
                  const isExpanded = Boolean(expandedManagers[mgr.uid]);
                  return (
                    <div
                      key={mgr.uid}
                      className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                    >
                      <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 border-b border-slate-200">
                        <div>
                          <div className="text-sm font-black text-slate-900">
                            👷 {mgr.fullName}
                          </div>
                          <div className="text-[11px] text-slate-500">{mgr.email}</div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-black ${
                              mgr.totalPending > 0
                                ? 'bg-rose-100 text-rose-700 border border-rose-200'
                                : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {mgr.totalPending > 0
                              ? `❌ ${mgr.totalPending} niepodpisanych`
                              : '✓ Wszystko podpisane'}
                          </span>
                          {mgr.totalPending > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedManagers((prev) => ({
                                  ...prev,
                                  [mgr.uid]: !isExpanded,
                                }))
                              }
                              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                            >
                              {isExpanded ? 'Ukryj dokumenty' : 'Pokaż dokumenty'}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="p-4 space-y-2">
                        {mgr.sites.map((st) => (
                          <div
                            key={`${mgr.uid}-${st.siteId}`}
                            className="p-3 rounded-xl border border-slate-200 bg-white space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-slate-900">📍 {st.siteName}</span>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                  📦 WZ: {st.wzCount}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                  📄 Paragony: {st.paragonCount}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                  ⚡ KSeF bez WZ: {st.directInvoiceCount}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                  🧾 Końcowe: {st.finalInvoiceCount}
                                </span>
                              </div>
                            </div>

                            {isExpanded && st.docs.length > 0 && (
                              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                                {st.docs.map((doc) => (
                                  <div
                                    key={getDocKey(doc)}
                                    className="flex flex-wrap items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-lg bg-slate-50"
                                  >
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-bold text-slate-600">
                                        {docTypeLabel(doc.docType)}
                                      </span>
                                      <span className="font-mono font-bold text-slate-900">
                                        {doc.docNumber}
                                      </span>
                                      <span className="text-slate-500">
                                        {doc.vendorName} · {doc.date}
                                      </span>
                                      {doc.awaitingBiuro && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                          ⏳ W kolejce Sprawdź
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2.5">
                                      <span className="font-mono font-bold text-slate-800">
                                        {doc.amountNet.toFixed(2)} zł
                                      </span>
                                      {(doc.sourceFile?.storage_path ||
                                        doc.sourceFile?.drive_file_id) && (
                                        <button
                                          type="button"
                                          onClick={() => openOriginalFullscreen(doc)}
                                          className="px-2 py-1 rounded bg-white border border-blue-200 text-blue-700 text-[11px] font-bold hover:bg-blue-50 cursor-pointer"
                                        >
                                          👁️ Oryginał
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            /* Zakładka: 💬 Uwagi od kierowników */
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDisputeFilter('OPEN')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    disputeFilter === 'OPEN'
                      ? 'bg-rose-100 text-rose-800 border border-rose-300'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  Otwarte ({data?.counts.openDisputesCount || 0})
                </button>
                <button
                  type="button"
                  onClick={() => setDisputeFilter('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    disputeFilter === 'ALL'
                      ? 'bg-slate-800 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  Wszystkie ({data?.biuroView?.disputes.length || 0})
                </button>
              </div>

              {filteredDisputes.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
                  <div className="text-4xl">💬</div>
                  <div className="text-sm font-bold text-slate-800">
                    Brak uwag od kierowników w tym widoku.
                  </div>
                </div>
              ) : (
                filteredDisputes.map((doc) => {
                  const key = getDocKey(doc);
                  const isBusy = busyDocKey === key;
                  const isOpen = doc.dispute?.status === 'OPEN';
                  const hasOriginal = Boolean(
                    doc.sourceFile?.storage_path || doc.sourceFile?.drive_file_id
                  );

                  return (
                    <div
                      key={key}
                      className={`bg-white rounded-2xl border shadow-xs overflow-hidden ${
                        isOpen ? 'border-rose-200' : 'border-slate-200 opacity-85'
                      }`}
                    >
                      <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-700">
                              {docTypeLabel(doc.docType)}
                            </span>
                            <span className="font-mono text-sm font-black text-slate-900">
                              {doc.docNumber}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-bold">
                              📍 {doc.siteName}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                isOpen
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              {isOpen ? '🔴 Otwarta uwaga' : '✅ Sprawa zamknięta'}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600">
                            {doc.vendorName} · Data: {doc.date} · Kwota:{' '}
                            <b>{doc.amountNet.toFixed(2)} zł</b>
                          </div>
                        </div>

                        {hasOriginal && (
                          <button
                            type="button"
                            onClick={() => openOriginalFullscreen(doc)}
                            className="px-3 py-1.5 rounded-xl bg-white hover:bg-blue-50 border border-blue-200 text-xs font-bold text-blue-700 cursor-pointer"
                          >
                            👁️ Podgląd oryginału
                          </button>
                        )}
                      </div>

                      <div className="p-4 space-y-3">
                        <div className="space-y-2">
                          {(doc.dispute?.messages || []).map((m) => (
                            <div
                              key={m.id}
                              className={`p-3 rounded-xl text-xs ${
                                m.author_role === 'BIURO'
                                  ? 'bg-blue-50/70 border border-blue-200 text-slate-800 ml-4'
                                  : 'bg-rose-50/70 border border-rose-200 text-slate-900 mr-4'
                              }`}
                            >
                              <div className="flex items-center justify-between text-[10px] font-bold opacity-75 mb-1">
                                <span>
                                  {m.author_role === 'BIURO' ? '🏢 Biuro' : '👷 Kierownik'}:{' '}
                                  {m.author_name}
                                </span>
                                <span>{m.created_at.slice(0, 16).replace('T', ' ')}</span>
                              </div>
                              <div>{m.text}</div>
                            </div>
                          ))}
                        </div>

                        {isOpen && (
                          <div className="pt-2 border-t border-slate-100 space-y-2">
                            <textarea
                              rows={2}
                              value={replyDrafts[key] || ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              placeholder="Napisz odpowiedź do kierownika budowy..."
                              className="w-full p-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleBiuroReply(doc, false)}
                                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                💬 Wyślij odpowiedź
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleBiuroReply(doc, true)}
                                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                ✅ Odpisz i zamknij sprawę
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal zgłoszenia uwagi / odrzucenia */}
      {disputeModalDoc && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDisputeModalDoc(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-amber-50 border-b border-amber-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-amber-950">
                  💬 Zgłoś uwagę / Odrzuć dokument
                </h3>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  {disputeModalDoc.docNumber} · {disputeModalDoc.siteName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDisputeModalDoc(null)}
                className="w-7 h-7 rounded-lg bg-white border border-amber-200 text-amber-800 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitDispute} className="p-5 space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_DISPUTE_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setDisputeComment(reason)}
                    className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 text-[11px] font-semibold border border-slate-200 cursor-pointer transition"
                  >
                    {reason}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Treść uwagi dla Biura
                </label>
                <textarea
                  rows={3}
                  required
                  value={disputeComment}
                  onChange={(e) => setDisputeComment(e.target.value)}
                  placeholder="Np. „To nie na naszą budowę” lub „Brakowało 5 szt.”"
                  className="w-full p-3 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDisputeModalDoc(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={busyDocKey !== null}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {busyDocKey ? '⏳ Wysyłanie...' : 'Wyślij uwagę do Biura'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Podgląd oryginału pełnoekranowy */}
      <BiuroOriginalViewer target={viewerTarget} onClose={() => setViewerTarget(null)} />
    </div>
  );
}
