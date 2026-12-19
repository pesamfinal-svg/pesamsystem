// src/app/(dashboard)/dashboard/akceptacje/page.tsx
//
// Centrum Wiadomości i Akceptacji PESAM (w stylu Messengera):
// - Czysta skrzynka odbiorcza pokazująca wyłącznie realne wiadomości/dokumenty do działania (bez pustych budów).
// - Kliknięcie dowolnej wiadomości otwiera dedykowany modal dla danego typu (DocumentMessageModal dla WZ/Paragonów/Faktur,
//   z przetworzonym dokumentem po lewej i oryginałem PDF/zdjęciem z zoomem kółkiem myszy po prawej).

'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/AuthContext';
import DocumentMessageModal, {
  type DocumentMessageItem,
  type MessageCollectionType,
  type MessageDocType,
} from '@/components/shared/DocumentMessageModal';
import type { IngestTaskRecord } from '@/types/shared/ingestTask.types';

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
    docs: DocumentMessageItem[];
  }>;
}

interface SettlementInboxItem {
  id: string;
  siteName: string;
  supplierName: string;
  monthKey: string;
  totalInvoiceNet: number;
  discountSavedNet: number;
  alertsCount: number;
  stage: string;
  assignedToUid: string | null;
  assignedToName: string | null;
  routedByName: string | null;
  routedAtIso: string | null;
  note: string | null;
  isAssignedToMe: boolean;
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
    biuroConfirmCount?: number;
    staleTasksCount?: number;
    settlementPendingCount?: number;
  };
  managerQueue: {
    wz: DocumentMessageItem[];
    paragony: DocumentMessageItem[];
    directInvoices: DocumentMessageItem[];
    finalInvoices: DocumentMessageItem[];
  };
  settlementQueue?: SettlementInboxItem[];
  recentlySigned?: DocumentMessageItem[];
  biuroView: {
    pendingByManager: ManagerPendingSummary[];
    disputes: DocumentMessageItem[];
    needsBiuroConfirmation?: DocumentMessageItem[];
    staleIngestTasks?: IngestTaskRecord[];
    unassignedSitePendingCount: number;
  } | null;
}

type InboxFilterKey = 'ALL' | MessageDocType;
type BiuroTabKey = 'BIURO_CONFIRM' | 'PENDING_MANAGERS' | 'DISPUTES' | 'STALE_TASKS';

interface WzCleanupCandidate {
  collectionType: 'WZ' | 'RECOVERY_QUEUE' | 'DOCUMENT_AUDIT' | 'FINTABLE_DOC';
  docId: string;
  docNumber: string;
  date: string;
  vendorName: string;
  siteId: string | null;
  siteName: string;
  amountNet: number;
  storagePath: string | null;
  isBilled: boolean;
  billingWarning: string | null;
}

function getDocKey(doc: Pick<DocumentMessageItem, 'collectionType' | 'docId'>): string {
  return `${doc.collectionType}:${doc.docId}`;
}

function getDocMeta(docType: MessageDocType): { icon: string; label: string; pill: string } {
  switch (docType) {
    case 'WZ':
      return { icon: '📦', label: 'WZ', pill: 'bg-blue-50 text-blue-800 border-blue-200' };
    case 'PARAGON':
      return { icon: '📄', label: 'Paragon', pill: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'DIRECT_INVOICE':
      return { icon: '⚡', label: 'Faktura bez WZ', pill: 'bg-purple-50 text-purple-800 border-purple-200' };
    case 'FINAL_INVOICE':
      return { icon: '🧾', label: 'Faktura końcowa', pill: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
  }
}

export default function CentrumAkceptacjiPage() {
  const { firebaseUser } = useAuth();

  const [data, setData] = useState<AcceptancesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [viewMode, setViewMode] = useState<'MANAGER' | 'BIURO'>('MANAGER');
  const [managerInboxTab, setManagerInboxTab] = useState<'PENDING' | 'SIGNED'>('PENDING');
  const [inboxFilter, setInboxFilter] = useState<InboxFilterKey>('ALL');
  const [biuroTab, setBiuroTab] = useState<BiuroTabKey>('PENDING_MANAGERS');
  const [disputeFilter, setDisputeFilter] = useState<'OPEN' | 'ALL'>('OPEN');

  const [activeModalDoc, setActiveModalDoc] = useState<DocumentMessageItem | null>(null);
  const [busyDocKey, setBusyDocKey] = useState<string | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>({});

  const handleRequestTaskRetry = async (taskId: string) => {
    setBusyTaskId(taskId);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/plac/ingest-tasks/request-retry', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ taskId }),
      });
      const json = (await res.json()) as { success?: boolean; message?: string; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się ponowić pobrania danych.');
      }
      setToast({
        kind: 'success',
        text: json.message || 'Wysłano żądanie ponownego pobrania danych.',
      });
      await fetchAcceptances();
    } catch (err) {
      setToast({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Błąd żądania ponownego pobrania danych.',
      });
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleCancelStaleTask = async (taskId: string) => {
    setBusyTaskId(taskId);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/plac/ingest-tasks', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          taskId,
          status: 'CANCELLED',
          reason: 'Zamknięte ręcznie w Messengerze Biura',
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się anulować zgłoszenia.');
      }
      setToast({ kind: 'success', text: 'Zgłoszenie zostało anulowane i zdjęte z kolejki.' });
      await fetchAcceptances();
    } catch (err) {
      setToast({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Błąd anulowania zgłoszenia.',
      });
    } finally {
      setBusyTaskId(null);
    }
  };

  // Masowe zaznaczanie i czyszczenie starych WZ (tylko Biuro / Szef / Admin)
  const [selectedWzKeys, setSelectedWzKeys] = useState<Record<string, DocumentMessageItem>>({});
  const [showCleanupModal, setShowCleanupModal] = useState(false);
  const [cleanupMode, setCleanupMode] = useState<'SELECTED' | 'AGE' | 'DATE' | 'ALL'>('AGE');
  const [cleanupDays, setCleanupDays] = useState<number>(30);
  const [cleanupBeforeDate, setCleanupBeforeDate] = useState<string>('');
  const [cleanupIncludeBilled, setCleanupIncludeBilled] = useState<boolean>(false);
  const [cleanupLoading, setCleanupLoading] = useState<boolean>(false);
  const [cleanupExecuting, setCleanupExecuting] = useState<boolean>(false);
  const [cleanupCandidates, setCleanupCandidates] = useState<WzCleanupCandidate[]>([]);
  const [cleanupPreviewed, setCleanupPreviewed] = useState<boolean>(false);

  const getIdToken = useCallback(async () => {
    if (!firebaseUser) throw new Error('Brak sesji użytkownika.');
    return firebaseUser.getIdToken();
  }, [firebaseUser]);

  const fetchAcceptances = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/acceptances', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = (await res.json()) as AcceptancesPayload & { error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się pobrać wiadomości Centrum Akceptacji.');
      }
      setData(json);
      setViewMode((prev) => {
        const hasSites = json.actor.managedSiteIds.length > 0;
        const isBiuro = json.actor.isBiuroOrBoss;
        if (prev === 'MANAGER' && !hasSites && isBiuro) return 'BIURO';
        if (prev === 'BIURO' && !isBiuro && hasSites) return 'MANAGER';
        return prev;
      });

      // Zaktualizuj otwarty modal, jeśli dokument nadal istnieje w świeżych danych
      setActiveModalDoc((current) => {
        if (!current) return null;
        const allFresh: DocumentMessageItem[] = [
          ...json.managerQueue.wz,
          ...json.managerQueue.paragony,
          ...json.managerQueue.directInvoices,
          ...json.managerQueue.finalInvoices,
          ...(json.recentlySigned || []),
          ...(json.biuroView?.disputes || []),
          ...(json.biuroView?.pendingByManager.flatMap((m) => m.sites.flatMap((s) => s.docs)) || []),
        ];
        return allFresh.find((d) => getDocKey(d) === getDocKey(current)) || null;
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

  const sendAction = async (payload: {
    action: 'SIGN' | 'DISPUTE' | 'REPLY_DISPUTE' | 'CONFIRM_BIURO';
    collectionType: MessageCollectionType;
    docId: string;
    comment?: string;
    closeCase?: boolean;
  }) => {
    if (!firebaseUser) return false;
    const key = `${payload.collectionType}:${payload.docId}`;
    setBusyDocKey(key);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/acceptances', {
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

  const handleConfirmBiuroCalc = async (doc: DocumentMessageItem) => {
    const ok = await sendAction({
      action: 'CONFIRM_BIURO',
      collectionType: doc.collectionType,
      docId: doc.docId,
    });
    if (ok) {
      setActiveModalDoc(null);
      setToast({
        kind: 'success',
        text: `Potwierdzono wyliczenia Biura dla ${doc.docNumber} (${doc.amountNet.toFixed(2)} zł netto).`,
      });
    }
  };

  const handleSignDoc = async (doc: DocumentMessageItem) => {
    const ok = await sendAction({
      action: 'SIGN',
      collectionType: doc.collectionType,
      docId: doc.docId,
    });
    if (ok) {
      setActiveModalDoc(null);
      setToast({
        kind: 'success',
        text: `Podpisano ${doc.docNumber} (${doc.siteName}). Wiadomość zniknęła z kolejki.`,
      });
    }
  };

  const handleDisputeDoc = async (doc: DocumentMessageItem, comment: string) => {
    const ok = await sendAction({
      action: 'DISPUTE',
      collectionType: doc.collectionType,
      docId: doc.docId,
      comment,
    });
    if (ok) {
      setToast({
        kind: 'success',
        text: `Uwaga do ${doc.docNumber} została wysłana do Biura.`,
      });
    }
  };

  const handleReplyDisputeDoc = async (
    doc: DocumentMessageItem,
    comment: string,
    closeCase: boolean
  ) => {
    const ok = await sendAction({
      action: 'REPLY_DISPUTE',
      collectionType: doc.collectionType,
      docId: doc.docId,
      comment,
      closeCase,
    });
    if (ok) {
      if (closeCase) setActiveModalDoc(null);
      setToast({
        kind: 'success',
        text: closeCase
          ? `Sprawa dla ${doc.docNumber} została zamknięta.`
          : `Wysłano odpowiedź do ${doc.docNumber}.`,
      });
    }
  };

  const toggleWzSelection = (doc: DocumentMessageItem) => {
    const key = getDocKey(doc);
    setSelectedWzKeys((prev) => {
      if (prev[key]) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: doc };
    });
  };

  const selectedWzList = useMemo(() => Object.values(selectedWzKeys), [selectedWzKeys]);

  const handleDeleteSingleWz = async (doc: DocumentMessageItem) => {
    if (!firebaseUser) return;
    if (
      doc.collectionType !== 'WZ' &&
      doc.collectionType !== 'RECOVERY_QUEUE' &&
      doc.collectionType !== 'FINTABLE_DOC'
    ) {
      return;
    }
    const key = getDocKey(doc);
    setBusyDocKey(key);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/wz-cleanup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: 'EXECUTE',
          targets: [{ collectionType: doc.collectionType, docId: doc.docId }],
          reason: 'Pojedyncze usunięcie WZ z Centrum Akceptacji',
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        deletedCount?: number;
        storageFilesDeletedCount?: number;
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się usunąć dokumentu WZ.');
      }
      setActiveModalDoc(null);
      setSelectedWzKeys((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      window.dispatchEvent(new Event('pesam-acceptances-updated'));
      await fetchAcceptances();
      setToast({
        kind: 'success',
        text: `Usunięto WZ ${doc.docNumber} (miniaturki Storage: ${json.storageFilesDeletedCount || 0}, wysłano sygnał czyszczenia HD na telefon).`,
      });
    } catch (err) {
      setToast({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Błąd usuwania dokumentu WZ.',
      });
    } finally {
      setBusyDocKey(null);
    }
  };

  const runCleanupPreview = async (overrideMode?: 'SELECTED' | 'AGE' | 'DATE' | 'ALL') => {
    if (!firebaseUser) return;
    const effectiveMode = overrideMode || cleanupMode;
    setCleanupLoading(true);
    setCleanupPreviewed(false);
    try {
      const token = await firebaseUser.getIdToken();
      const payload: Record<string, unknown> = {
        mode: 'PREVIEW',
        includeBilled: cleanupIncludeBilled,
      };
      if (effectiveMode === 'SELECTED') {
        payload.targets = selectedWzList
          .filter(
            (d) =>
              d.collectionType === 'WZ' ||
              d.collectionType === 'RECOVERY_QUEUE' ||
              d.collectionType === 'FINTABLE_DOC'
          )
          .map((d) => ({ collectionType: d.collectionType, docId: d.docId }));
      } else if (effectiveMode === 'DATE' && cleanupBeforeDate) {
        payload.beforeDate = cleanupBeforeDate;
      } else if (effectiveMode === 'AGE') {
        payload.olderThanDays = cleanupDays;
      }
      // effectiveMode === 'ALL' -> brak cutoffDate, zwraca wszystkie WZ bez limitu wieku!
      const res = await fetch('/api/wz-cleanup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        success?: boolean;
        candidates?: WzCleanupCandidate[];
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się pobrać podglądu starych WZ.');
      }
      setCleanupCandidates(json.candidates || []);
      setCleanupPreviewed(true);
    } catch (err) {
      setToast({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Błąd podglądu czyszczenia WZ.',
      });
    } finally {
      setCleanupLoading(false);
    }
  };

  const executeBulkCleanup = async () => {
    if (!firebaseUser || cleanupCandidates.length === 0) return;
    setCleanupExecuting(true);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/wz-cleanup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: 'EXECUTE',
          targets: cleanupCandidates.map((c) => ({
            collectionType: c.collectionType,
            docId: c.docId,
          })),
          reason:
            cleanupMode === 'SELECTED'
              ? 'Masowe usunięcie zaznaczonych WZ w Centrum Akceptacji'
              : cleanupMode === 'ALL'
                ? 'Masowe wyczyszczenie wszystkich starych WZ z Centrum Akceptacji'
                : `Masowe czyszczenie starych WZ (${cleanupMode === 'DATE' ? `do ${cleanupBeforeDate}` : `starsze niż ${cleanupDays} dni`})`,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        deletedCount?: number;
        storageFilesDeletedCount?: number;
        purgeSignalsCreated?: number;
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się usunąć wybranych WZ.');
      }
      setShowCleanupModal(false);
      setCleanupCandidates([]);
      setCleanupPreviewed(false);
      setSelectedWzKeys({});
      window.dispatchEvent(new Event('pesam-acceptances-updated'));
      await fetchAcceptances();
      setToast({
        kind: 'success',
        text: `Usunięto ${json.deletedCount || 0} WZ, ${json.storageFilesDeletedCount || 0} miniaturek ze Storage i wysłano ${json.purgeSignalsCreated || 0} sygnałów czyszczenia zdjęć HD na telefony.`,
      });
    } catch (err) {
      setToast({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Błąd podczas masowego usuwania WZ.',
      });
    } finally {
      setCleanupExecuting(false);
    }
  };

  const hasManagedSites = (data?.actor.managedSiteIds.length || 0) > 0;
  const isBiuroOrBoss = Boolean(data?.actor.isBiuroOrBoss);

  // Zunifikowana lista wiadomości Kierownika (tylko realne dokumenty, posortowane od najnowszych)
  const allManagerMessages = useMemo(() => {
    if (!data) return [];
    return [
      ...data.managerQueue.wz,
      ...data.managerQueue.paragony,
      ...data.managerQueue.directInvoices,
      ...data.managerQueue.finalInvoices,
    ].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [data]);

  const filteredManagerMessages = useMemo(() => {
    if (inboxFilter === 'ALL') return allManagerMessages;
    return allManagerMessages.filter((m) => m.docType === inboxFilter);
  }, [allManagerMessages, inboxFilter]);

  const selectableVisibleWzs = useMemo(
    () =>
      filteredManagerMessages.filter(
        (m) =>
          m.docType === 'WZ' &&
          (m.collectionType === 'WZ' ||
            m.collectionType === 'RECOVERY_QUEUE' ||
            m.collectionType === 'FINTABLE_DOC')
      ),
    [filteredManagerMessages]
  );

  const allVisibleWzsSelected =
    selectableVisibleWzs.length > 0 &&
    selectableVisibleWzs.every((m) => Boolean(selectedWzKeys[getDocKey(m)]));

  const toggleSelectAllVisibleWzs = () => {
    if (allVisibleWzsSelected) {
      setSelectedWzKeys({});
      return;
    }
    const next: Record<string, DocumentMessageItem> = { ...selectedWzKeys };
    for (const m of selectableVisibleWzs) {
      next[getDocKey(m)] = m;
    }
    setSelectedWzKeys(next);
  };

  const recentlySignedDocs = useMemo(() => data?.recentlySigned || [], [data]);

  const filteredDisputes = useMemo(() => {
    return (data?.biuroView?.disputes || []).filter((d) =>
      disputeFilter === 'OPEN' ? d.dispute?.status === 'OPEN' : true
    );
  }, [data, disputeFilter]);

  // W widoku Biura pokazujemy wyłącznie kierowników/budowy, które faktycznie mają oczekujące wiadomości
  const activeManagersWithDocs = useMemo(() => {
    return (data?.biuroView?.pendingByManager || [])
      .map((m) => ({
        ...m,
        activeSites: m.sites.filter((s) => s.totalCount > 0),
      }))
      .filter((m) => m.activeSites.length > 0);
  }, [data]);

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-5">
      {/* Nagłówek Centrum Wiadomości */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 flex items-center gap-2.5">
            <span>📬</span>
            <span>Centrum Akceptacji i Wiadomości</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Kliknij wiadomość, aby otworzyć przetworzony dokument obok oryginału (PDF / zdjęcie), podpisać lub odpisać Biuru.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isBiuroOrBoss && (
            <button
              type="button"
              onClick={() => {
                const mode = selectedWzList.length > 0 ? 'SELECTED' : 'AGE';
                setCleanupMode(mode);
                setShowCleanupModal(true);
                void runCleanupPreview(mode);
              }}
              className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5"
            >
              <span>🧹</span>
              <span>
                {selectedWzList.length > 0
                  ? `Usuń zaznaczone WZ (${selectedWzList.length})`
                  : 'Wyczyść stare WZ'}
              </span>
            </button>
          )}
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
                👷 Moja skrzynka ({data?.counts.managerPendingCount || 0})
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
                🏢 Biuro / Szef ({(data?.counts.openDisputesCount || 0) + (data?.counts.biuroConfirmCount || 0) + (data?.counts.staleTasksCount || 0)})
              </button>
            </div>
          )}
        </div>
      </div>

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

      {Array.isArray(data?.settlementQueue) && data.settlementQueue.length > 0 && (
        <div className="bg-gradient-to-br from-indigo-50 via-white to-purple-50 rounded-2xl border border-indigo-200 p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white text-sm font-black">
                🧾
              </span>
              <div>
                <h2 className="text-sm font-black text-slate-900">
                  Rozliczenia budów do akceptacji ({data.settlementQueue.length})
                </h2>
                <p className="text-[11px] text-slate-600">
                  Wiadomości przeznaczone wyłącznie dla Ciebie (wysłane przez Biuro lub w podglądzie Szefa)
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/biuro?tab=approvals"
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
            >
              Otwórz panel akceptacji →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {data.settlementQueue.map((sr) => (
              <Link
                key={sr.id}
                href={`/dashboard/biuro?tab=approvals&reportId=${encodeURIComponent(sr.id)}`}
                className="block rounded-xl border border-slate-200 bg-white hover:border-indigo-400 hover:shadow-sm p-3 transition space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold">
                      🏗️ {sr.siteName}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold font-mono">
                      {sr.monthKey}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        sr.isAssignedToMe
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-purple-100 text-purple-800'
                      }`}
                    >
                      {sr.isAssignedToMe ? 'Wysłano do Ciebie' : 'Podgląd Szefa'}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-black text-slate-900">
                    {sr.totalInvoiceNet.toLocaleString('pl-PL', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    zł
                  </span>
                </div>
                <div className="text-xs text-slate-700 flex flex-wrap items-center justify-between gap-1">
                  <span className="font-semibold">{sr.supplierName}</span>
                  {sr.alertsCount > 0 ? (
                    <span className="text-[10px] font-bold text-rose-700">
                      ⚠️ {sr.alertsCount} alertów
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-emerald-700">
                      ✓ Bez alertów
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  {sr.routedByName ? `Od: ${sr.routedByName}` : 'Z Biura'}
                  {sr.assignedToName && !sr.isAssignedToMe ? ` → ${sr.assignedToName}` : ''}
                </div>
                {sr.note && (
                  <div className="text-[11px] italic text-slate-600 bg-slate-50 rounded-lg px-2 py-1 border border-slate-100">
                    „{sr.note}”
                  </div>
                )}
              </Link>
            ))}
          </div>
        </div>
      )}

      {loading && !data ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          Ładowanie skrzynki wiadomości...
        </div>
      ) : !hasManagedSites && !isBiuroOrBoss && !(data?.settlementQueue?.length) ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <div className="text-4xl">🏗️</div>
          <h2 className="text-base font-bold text-slate-800">Brak przypisanych budów</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Poproś administratora o przypisanie Twoich budów w polu „Faktycznie zarządza budowami (podpisy i dokumenty)” w panelu Pracownicy i Uprawnienia.
          </p>
        </div>
      ) : viewMode === 'MANAGER' && hasManagedSites ? (
        /* ── SKRZYNKA KIEROWNIKA (MESSENGER INBOX) ── */
        <div className="space-y-3">
          {/* Zakładki: Do podpisu vs Podpisane / Moje wrzucone */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setManagerInboxTab('PENDING')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  managerInboxTab === 'PENDING'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                📩 Do podpisu ({allManagerMessages.length})
              </button>
              <button
                type="button"
                onClick={() => setManagerInboxTab('SIGNED')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  managerInboxTab === 'SIGNED'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ✅ Podpisane / Moje wrzucone ({recentlySignedDocs.length})
              </button>
            </div>

            {managerInboxTab === 'PENDING' && isBiuroOrBoss && selectableVisibleWzs.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAllVisibleWzs}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-300 text-slate-700 hover:text-rose-800 text-xs font-bold transition cursor-pointer"
              >
                {allVisibleWzsSelected
                  ? `☑ Odznacz wszystkie (${selectableVisibleWzs.length})`
                  : `☐ Zaznacz wszystkie widoczne WZ (${selectableVisibleWzs.length})`}
              </button>
            )}
          </div>

          {managerInboxTab === 'SIGNED' ? (
            recentlySignedDocs.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
                <div className="text-4xl">📁</div>
                <div className="text-sm font-bold text-slate-800">Brak podpisanych dokumentów</div>
                <p className="text-xs text-slate-500">
                  Dokumenty wgrane bezpośrednio przez Ciebie (auto-podpis) oraz podpisane z kolejki pojawią się tutaj.
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100 overflow-hidden">
                {recentlySignedDocs.map((msg) => {
                  const meta = getDocMeta(msg.docType);
                  return (
                    <button
                      key={`signed-${getDocKey(msg)}`}
                      type="button"
                      onClick={() => setActiveModalDoc(msg)}
                      className="w-full text-left p-4 hover:bg-emerald-50/40 transition cursor-pointer flex items-center justify-between gap-4 group"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-lg shrink-0">
                          {meta.icon}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.pill}`}>
                              {meta.label}
                            </span>
                            <span className="font-mono text-sm font-black text-slate-900 group-hover:text-blue-700">
                              {msg.docNumber}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 text-[11px] font-bold">
                              📍 {msg.siteName}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              {msg.autoSigned ? '✅ Auto-podpis (wgrałeś Ty)' : '✅ Podpisano'}
                            </span>
                            {msg.needsSchemaBuilding && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                                🆕 Nowy wzór — Biuro potwierdza kwoty
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-600 truncate">
                            <span className="font-semibold text-slate-800">{msg.vendorName}</span>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span>{msg.date}</span>
                            {msg.managerSignature?.signed_by && (
                              <>
                                <span className="mx-1.5 text-slate-300">·</span>
                                <span className="text-emerald-700 font-semibold">
                                  Podpisał: {msg.managerSignature.signed_by}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono shrink-0">
                        <div className="text-sm font-black text-slate-900">
                          {msg.needsSchemaBuilding && msg.amountNet === 0
                            ? 'Wycena Biura'
                            : `${msg.amountNet.toFixed(2)} zł`}
                        </div>
                        <div className="text-[10px] text-emerald-700 font-bold">Podgląd →</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            <>
          {/* Pasek filtrów typów wiadomości */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'ALL' as InboxFilterKey, label: 'Wszystkie', count: allManagerMessages.length },
                { key: 'WZ' as InboxFilterKey, label: '📦 WZ', count: data?.managerQueue.wz.length || 0 },
                { key: 'PARAGON' as InboxFilterKey, label: '📄 Paragony', count: data?.managerQueue.paragony.length || 0 },
                { key: 'DIRECT_INVOICE' as InboxFilterKey, label: '⚡ KSeF bez WZ', count: data?.managerQueue.directInvoices.length || 0 },
                { key: 'FINAL_INVOICE' as InboxFilterKey, label: '🧾 Faktury końcowe', count: data?.managerQueue.finalInvoices.length || 0 },
              ] as const
            ).map((f) => {
              const active = inboxFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setInboxFilter(f.key)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
                  }`}
                >
                  <span>{f.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                      active
                        ? 'bg-white/20 text-white'
                        : f.count > 0
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {f.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Lista wiadomości */}
          {filteredManagerMessages.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
              <div className="text-4xl">✅</div>
              <div className="text-sm font-bold text-slate-800">Brak nowych wiadomości</div>
              <p className="text-xs text-slate-500">
                Wszystkie dokumenty z Twoich budów zostały już potwierdzone.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100 overflow-hidden">
              {filteredManagerMessages.map((msg) => {
                const meta = getDocMeta(msg.docType);
                const msgKey = getDocKey(msg);
                const canSelectWz =
                  isBiuroOrBoss &&
                  msg.docType === 'WZ' &&
                  (msg.collectionType === 'WZ' ||
                    msg.collectionType === 'RECOVERY_QUEUE' ||
                    msg.collectionType === 'FINTABLE_DOC');
                const isSelected = Boolean(selectedWzKeys[msgKey]);
                return (
                  <div
                    key={msgKey}
                    className={`flex items-center transition ${
                      isSelected ? 'bg-rose-50/60' : 'hover:bg-blue-50/50'
                    }`}
                  >
                    {canSelectWz && (
                      <label className="pl-4 pr-1 py-4 flex items-center cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleWzSelection(msg)}
                          aria-label={`Zaznacz ${msg.docNumber} do usunięcia`}
                          className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                        />
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveModalDoc(msg)}
                      className="flex-1 text-left p-4 cursor-pointer flex items-center justify-between gap-4 group min-w-0"
                    >
                    <div className="flex items-start gap-3.5 min-w-0">
                      {/* Czerwona kropka nieprzeczytanej wiadomości + ikona */}
                      <div className="relative shrink-0 mt-0.5">
                        <div className="w-10 h-10 rounded-2xl bg-slate-100 group-hover:bg-white border border-slate-200 flex items-center justify-center text-lg shadow-2xs">
                          {meta.icon}
                        </div>
                        <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-rose-600 ring-2 ring-white" />
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.pill}`}>
                            {meta.label}
                          </span>
                          <span className="font-mono text-sm font-black text-slate-900 group-hover:text-blue-700 transition">
                            {msg.docNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 text-[11px] font-bold">
                            📍 {msg.siteName}
                          </span>
                          {msg.uploadedBy && (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold">
                              {msg.uploadedBy.role === 'BIURO' ? '🏢' : '🚚'} {msg.uploadedBy.name}
                            </span>
                          )}
                          {msg.needsSchemaBuilding && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                              🆕 Nowy wzór (schemat w Biurze)
                            </span>
                          )}
                          {msg.dispute?.status === 'OPEN' && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                              💬 Zgłoszono uwagę
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-600 truncate">
                          <span className="font-semibold text-slate-800">{msg.vendorName}</span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span>{msg.date}</span>
                          {msg.items.length > 0 && (
                            <>
                              <span className="mx-1.5 text-slate-300">·</span>
                              <span>{msg.items.length} poz.</span>
                            </>
                          )}
                          {msg.awaitingBiuro && (
                            <>
                              <span className="mx-1.5 text-slate-300">·</span>
                              <span className="text-amber-700 font-semibold">⏳ Czeka też na Biuro</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono">
                        <div className="text-sm font-black text-slate-900">
                          {msg.amountNet.toFixed(2)} zł
                        </div>
                        <div className="text-[10px] text-rose-600 font-bold">Do podpisu →</div>
                      </div>
                    </div>
                  </button>
                  </div>
                );
              })}
            </div>
          )}
            </>
          )}
        </div>
      ) : (
        /* ── WIDOK BIURA / SZEFA (TYLKO AKTYWNE WIADOMOŚCI, ZERO PUSTYCH BUDÓW) ── */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBiuroTab('BIURO_CONFIRM')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-2 ${
                biuroTab === 'BIURO_CONFIRM'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
              }`}
            >
              <span>🔔 Do potwierdzenia wyliczeń</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  biuroTab === 'BIURO_CONFIRM'
                    ? 'bg-white/20 text-white'
                    : (data?.counts.biuroConfirmCount || 0) > 0
                      ? 'bg-indigo-100 text-indigo-800'
                      : 'bg-slate-100 text-slate-500'
                }`}
              >
                {data?.counts.biuroConfirmCount || 0}
              </span>
            </button>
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
              {activeManagersWithDocs.reduce((s, m) => s + m.totalPending, 0)})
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
                  biuroTab === 'DISPUTES' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'
                }`}
              >
                {data?.counts.openDisputesCount || 0}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setBiuroTab('STALE_TASKS')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-2 ${
                biuroTab === 'STALE_TASKS'
                  ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'
              }`}
            >
              <span>📲 Utknięte przesyłki</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  biuroTab === 'STALE_TASKS'
                    ? 'bg-white/20 text-white'
                    : (data?.counts.staleTasksCount || 0) > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-500'
                }`}
              >
                {data?.counts.staleTasksCount || 0}
              </span>
            </button>
          </div>

          {biuroTab === 'STALE_TASKS' ? (
            <div className="space-y-3">
              {(data?.biuroView?.staleIngestTasks || []).length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
                  <div className="text-4xl">✅</div>
                  <div className="text-sm font-bold text-slate-800">
                    Brak utkniętych przesyłek z telefonów (≥ 15 min lub ≥ 3 błędy).
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {(data?.biuroView?.staleIngestTasks || []).map((task) => {
                    const isBusy = busyTaskId === task.taskId;
                    const isExpanded = Boolean(expandedTaskIds[task.taskId]);
                    const hasCloud = Boolean(task.hasCloudFiles || (task.stagedFiles?.length ?? 0) > 0);
                    return (
                      <div
                        key={task.taskId}
                        className="bg-white rounded-2xl border border-amber-200 shadow-xs p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-black text-slate-900">
                                {task.mode} · {task.taskId.slice(0, 12)}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 text-[11px] font-bold">
                                📍 {task.siteName || 'Nieprzypisana'}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold">
                                🚚 {task.submittedByName}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  hasCloud
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : 'bg-amber-50 border-amber-200 text-amber-800'
                                }`}
                              >
                                {hasCloud ? '☁️ Plik już w chmurze' : '📱 Plik na telefonie'}
                              </span>
                            </div>
                            <div className="text-xs text-slate-600">
                              Próby: <b>{task.attempts}</b> (błędów: <b>{task.failedAttempts}</b>)
                              {' · '}Zarejestrowano:{' '}
                              <span className="font-mono">
                                {String(task.registeredAtIso || '').slice(0, 16).replace('T', ' ')}
                              </span>
                              {task.lastError ? (
                                <span className="text-rose-700 font-semibold">
                                  {' · '}
                                  {task.lastError}
                                </span>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRequestTaskRetry(task.taskId)}
                              className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer transition"
                            >
                              {isBusy
                                ? 'Wysyłanie…'
                                : hasCloud
                                  ? '⚡ Ponów OCR z chmury'
                                  : '📲 Pobierz dane'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setExpandedTaskIds((p) => ({
                                  ...p,
                                  [task.taskId]: !p[task.taskId],
                                }))
                              }
                              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              {isExpanded ? 'Ukryj historię' : `Historia prób (${task.attemptHistory?.length || 0})`}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleCancelStaleTask(task.taskId)}
                              className="px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer"
                            >
                              Anuluj
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-[11px]">
                            {(task.attemptHistory || []).length === 0 ? (
                              <div className="text-slate-500">Brak zapisanych wpisów prób.</div>
                            ) : (
                              [...(task.attemptHistory || [])].reverse().map((att, idx) => (
                                <div
                                  key={`${att.attemptNo}-${idx}`}
                                  className="flex flex-wrap items-center justify-between gap-2 border-b last:border-b-0 border-slate-200 pb-1 last:pb-0"
                                >
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono font-bold text-slate-700">
                                      #{att.attemptNo}
                                    </span>
                                    <span className="font-mono text-slate-500">
                                      {String(att.atIso || '').slice(11, 19)}
                                    </span>
                                    <span className="font-semibold text-slate-800">
                                      {att.stage}
                                    </span>
                                    <span className="text-slate-500">({att.trigger})</span>
                                    <span
                                      className={`font-bold ${
                                        att.outcome === 'SUCCESS'
                                          ? 'text-emerald-700'
                                          : att.outcome === 'ERROR'
                                            ? 'text-rose-700'
                                            : 'text-blue-700'
                                      }`}
                                    >
                                      {att.outcome}
                                    </span>
                                  </div>
                                  {att.errorMessage && (
                                    <span className="text-rose-700 truncate max-w-md">
                                      {att.errorMessage}
                                    </span>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : biuroTab === 'BIURO_CONFIRM' ? (
            <div className="space-y-3">
              {(data?.biuroView?.needsBiuroConfirmation || []).length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
                  <div className="text-4xl">✅</div>
                  <div className="text-sm font-bold text-slate-800">
                    Wszystkie automatyczne wyliczenia z terenu są już potwierdzone!
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-indigo-200 shadow-xs divide-y divide-slate-100 overflow-hidden">
                  {(data?.biuroView?.needsBiuroConfirmation || []).map((doc) => {
                    const meta = getDocMeta(doc.docType);
                    const key = getDocKey(doc);
                    return (
                      <div
                        key={`confirm-${key}`}
                        className="p-4 hover:bg-indigo-50/40 transition flex flex-wrap items-center justify-between gap-4"
                      >
                        <button
                          type="button"
                          onClick={() => setActiveModalDoc(doc)}
                          className="flex-1 text-left min-w-0 cursor-pointer group"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{meta.icon}</span>
                            <span className="font-mono text-sm font-black text-slate-900 group-hover:text-indigo-700">
                              {doc.docNumber}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 text-[11px] font-bold">
                              📍 {doc.siteName}
                            </span>
                            {doc.managerSignature?.is_signed && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                ✅ Podpisany przez kierownika
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-900 text-[10px] font-bold">
                              🤖 Przeliczono automatycznie w tle
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 mt-1 truncate">
                            <b>{doc.vendorName}</b> · {doc.date} · {doc.items.length} poz. ·{' '}
                            <span className="font-mono font-black text-slate-900">
                              {doc.amountNet.toFixed(2)} zł netto
                            </span>
                            {doc.amountGross != null && (
                              <span className="font-mono text-emerald-700 font-bold">
                                {' '}({doc.amountGross.toFixed(2)} zł brutto)
                              </span>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setActiveModalDoc(doc)}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                          >
                            Podgląd
                          </button>
                          <button
                            type="button"
                            disabled={busyDocKey === key}
                            onClick={() => void handleConfirmBiuroCalc(doc)}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            {busyDocKey === key ? '⏳...' : '✅ Potwierdź wyliczenia'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : biuroTab === 'PENDING_MANAGERS' ? (
            <div className="space-y-3">
              {(data?.biuroView?.unassignedSitePendingCount || 0) > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
                  ⚠️ Jest {data?.biuroView?.unassignedSitePendingCount} niepodpisanych dokumentów na budowach bez przypisanego kierownika w polu „Faktycznie zarządza budowami”.
                </div>
              )}

              {activeManagersWithDocs.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
                  <div className="text-4xl">✅</div>
                  <div className="text-sm font-bold text-slate-800">
                    Wszystkie dokumenty u kierowników są podpisane!
                  </div>
                </div>
              ) : (
                activeManagersWithDocs.map((mgr) => {
                  const allMgrDocs = mgr.activeSites.flatMap((s) => s.docs);
                  return (
                    <div
                      key={mgr.uid}
                      className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                    >
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-slate-900">
                            👷 {mgr.fullName}
                          </span>
                          <span className="text-xs text-slate-500 hidden sm:inline">
                            ({mgr.email})
                          </span>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-black">
                          ❌ {mgr.totalPending} czeka na podpis
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100">
                        {allMgrDocs.map((doc) => {
                          const meta = getDocMeta(doc.docType);
                          return (
                            <button
                              key={`${mgr.uid}-${getDocKey(doc)}`}
                              type="button"
                              onClick={() => setActiveModalDoc(doc)}
                              className="w-full text-left px-4 py-3 hover:bg-blue-50/50 transition cursor-pointer flex items-center justify-between gap-3 group"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="text-lg shrink-0">{meta.icon}</span>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono text-xs font-black text-slate-900 group-hover:text-blue-700">
                                      {doc.docNumber}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-bold">
                                      📍 {doc.siteName}
                                    </span>
                                    {doc.awaitingBiuro && (
                                      <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                                        ⏳ W kolejce Sprawdź
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                    {doc.vendorName} · {doc.date}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <span className="font-mono text-xs font-bold text-slate-900">
                                  {doc.amountNet.toFixed(2)} zł
                                </span>
                                <span className="px-2.5 py-1 rounded-lg bg-slate-100 group-hover:bg-blue-600 group-hover:text-white text-[11px] font-bold text-slate-700 transition">
                                  Otwórz →
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            /* Zakładka: 💬 Uwagi od kierowników */
            <div className="space-y-3">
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
                    Brak uwag od kierowników.
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100 overflow-hidden">
                  {filteredDisputes.map((doc) => {
                    const meta = getDocMeta(doc.docType);
                    const isOpen = doc.dispute?.status === 'OPEN';
                    const lastMsg =
                      doc.dispute?.messages?.[doc.dispute.messages.length - 1]?.text ||
                      doc.dispute?.reason ||
                      '';
                    return (
                      <button
                        key={getDocKey(doc)}
                        type="button"
                        onClick={() => setActiveModalDoc(doc)}
                        className="w-full text-left p-4 hover:bg-rose-50/40 transition cursor-pointer flex items-center justify-between gap-4 group"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{meta.icon}</span>
                            <span className="font-mono text-sm font-black text-slate-900 group-hover:text-blue-700">
                              {doc.docNumber}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-bold">
                              📍 {doc.siteName}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isOpen
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {isOpen ? '🔴 Otwarta' : '✅ Zamknięta'}
                            </span>
                          </div>
                          <div className="text-xs text-slate-700 truncate">
                            💬 <b>{doc.dispute?.opened_by}:</b> {lastMsg}
                          </div>
                        </div>

                        <span className="px-3 py-1.5 rounded-lg bg-slate-100 group-hover:bg-blue-600 group-hover:text-white text-xs font-bold text-slate-700 shrink-0 transition">
                          Otwórz wątek →
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Dedykowany modal wiadomości dla dokumentów WZ / Paragonów / Faktur */}
      <DocumentMessageModal
        doc={activeModalDoc}
        getIdToken={getIdToken}
        canSign={
          Boolean(
            activeModalDoc &&
              (isBiuroOrBoss ||
                (activeModalDoc.siteId &&
                  data?.actor.managedSiteIds.includes(activeModalDoc.siteId)))
          )
        }
        canDelete={
          Boolean(
            isBiuroOrBoss &&
              activeModalDoc &&
              activeModalDoc.docType === 'WZ' &&
              (activeModalDoc.collectionType === 'WZ' ||
                activeModalDoc.collectionType === 'RECOVERY_QUEUE' ||
                activeModalDoc.collectionType === 'FINTABLE_DOC')
          )
        }
        isBiuroMode={viewMode === 'BIURO'}
        isBusy={Boolean(activeModalDoc && busyDocKey === getDocKey(activeModalDoc))}
        onClose={() => setActiveModalDoc(null)}
        onSign={handleSignDoc}
        onDispute={handleDisputeDoc}
        onReplyDispute={handleReplyDisputeDoc}
        onDelete={handleDeleteSingleWz}
      />

      {/* Modal masowego czyszczenia starych WZ (Biuro / Szef / Admin) */}
      {showCleanupModal && isBiuroOrBoss && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !cleanupExecuting && setShowCleanupModal(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white rounded-2xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black flex items-center gap-2">
                  <span>🧹</span>
                  <span>Czyszczenie starych dokumentów WZ</span>
                </h2>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Usuwa wybrane stare WZ z bazy, ich miniaturki ze Storage i wysyła sygnał usunięcia zdjęć HD z telefonów kierowców.
                </p>
              </div>
              <button
                type="button"
                disabled={cleanupExecuting}
                onClick={() => setShowCleanupModal(false)}
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* Tryb wyboru */}
              <div className="flex flex-wrap gap-2">
                {selectedWzList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCleanupMode('SELECTED');
                      void runCleanupPreview('SELECTED');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      cleanupMode === 'SELECTED'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    Zaznaczone na liście ({selectedWzList.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCleanupMode('ALL');
                    void runCleanupPreview('ALL');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    cleanupMode === 'ALL'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Wszystkie (bez limitu dni)
                </button>
                <button
                  type="button"
                  onClick={() => setCleanupMode('AGE')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    cleanupMode === 'AGE'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Wg wieku (dni)
                </button>
                <button
                  type="button"
                  onClick={() => setCleanupMode('DATE')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    cleanupMode === 'DATE'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Starsze niż konkretna data
                </button>
              </div>

              {cleanupMode === 'ALL' && (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-rose-50 p-3 rounded-xl border border-rose-200">
                  <span className="text-xs font-bold text-rose-900">
                    Pokazuje wszystkie dokumenty WZ niezależnie od daty (również z ostatnich 30 dni).
                  </span>
                  <button
                    type="button"
                    disabled={cleanupLoading}
                    onClick={() => void runCleanupPreview('ALL')}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {cleanupLoading ? 'Szukam...' : '🔄 Odśwież listę'}
                  </button>
                </div>
              )}

              {cleanupMode === 'AGE' && (
                <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-xs font-bold text-slate-700">Usuń WZ starsze niż:</span>
                  {[14, 30, 60, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setCleanupDays(d)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                        cleanupDays === d
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {d} dni
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={cleanupLoading}
                    onClick={() => void runCleanupPreview('AGE')}
                    className="ml-auto px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {cleanupLoading ? 'Szukam...' : '🔍 Pokaż listę'}
                  </button>
                </div>
              )}

              {cleanupMode === 'DATE' && (
                <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-xs font-bold text-slate-700">WZ z datą do:</span>
                  <input
                    type="date"
                    value={cleanupBeforeDate}
                    onChange={(e) => setCleanupBeforeDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold"
                  />
                  <button
                    type="button"
                    disabled={cleanupLoading || !cleanupBeforeDate}
                    onClick={() => void runCleanupPreview('DATE')}
                    className="ml-auto px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {cleanupLoading ? 'Szukam...' : '🔍 Pokaż listę'}
                  </button>
                </div>
              )}

              {cleanupMode !== 'SELECTED' && (
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cleanupIncludeBilled}
                    onChange={(e) => setCleanupIncludeBilled(e.target.checked)}
                    className="rounded border-slate-300 text-rose-600"
                  />
                  <span>Uwzględnij także WZ powiązane z fakturą (domyślnie chronione)</span>
                </label>
              )}

              {/* Podgląd kandydatów */}
              {cleanupLoading ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  ⏳ Sprawdzam stare dokumenty WZ...
                </div>
              ) : cleanupPreviewed ? (
                cleanupCandidates.length === 0 ? (
                  <div className="p-6 text-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 font-semibold">
                    ✅ Brak starych dokumentów WZ spełniających wybrane kryteria.
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>Znaleziono do usunięcia: {cleanupCandidates.length} WZ</span>
                      <span className="text-rose-700">Operacja nieodwracalna</span>
                    </div>
                    <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                      {cleanupCandidates.map((c) => (
                        <div
                          key={`${c.collectionType}:${c.docId}`}
                          className="px-3 py-2 text-xs flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-slate-900 truncate">
                              {c.docNumber}{' '}
                              <span className="font-sans font-normal text-slate-500">
                                · {c.date} · {c.siteName}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {c.vendorName}
                              {c.storagePath ? ' · 📎 ma miniaturkę w Storage' : ''}
                            </div>
                            {c.billingWarning && (
                              <div className="text-[11px] font-bold text-amber-700 mt-0.5">
                                ⚠️ {c.billingWarning}
                              </div>
                            )}
                          </div>
                          <span className="font-mono font-bold text-slate-800 shrink-0">
                            {c.amountNet.toFixed(2)} zł
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              ) : null}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={cleanupExecuting}
                onClick={() => setShowCleanupModal(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="button"
                disabled={cleanupExecuting || cleanupCandidates.length === 0}
                onClick={() => void executeBulkCleanup()}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
              >
                {cleanupExecuting
                  ? '⏳ Usuwanie...'
                  : `🗑️ Usuń trwale (${cleanupCandidates.length}) WZ`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
