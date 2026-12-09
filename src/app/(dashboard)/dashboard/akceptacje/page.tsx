// src/app/(dashboard)/dashboard/akceptacje/page.tsx
//
// Centrum Wiadomości i Akceptacji PESAM (w stylu Messengera):
// - Czysta skrzynka odbiorcza pokazująca wyłącznie realne wiadomości/dokumenty do działania (bez pustych budów).
// - Kliknięcie dowolnej wiadomości otwiera dedykowany modal dla danego typu (DocumentMessageModal dla WZ/Paragonów/Faktur,
//   z przetworzonym dokumentem po lewej i oryginałem PDF/zdjęciem z zoomem kółkiem myszy po prawej).

'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import DocumentMessageModal, {
  type DocumentMessageItem,
  type MessageCollectionType,
  type MessageDocType,
} from '@/components/biuro/DocumentMessageModal';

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
    wz: DocumentMessageItem[];
    paragony: DocumentMessageItem[];
    directInvoices: DocumentMessageItem[];
    finalInvoices: DocumentMessageItem[];
  };
  biuroView: {
    pendingByManager: ManagerPendingSummary[];
    disputes: DocumentMessageItem[];
    unassignedSitePendingCount: number;
  } | null;
}

type InboxFilterKey = 'ALL' | MessageDocType;
type BiuroTabKey = 'PENDING_MANAGERS' | 'DISPUTES';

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
  const [inboxFilter, setInboxFilter] = useState<InboxFilterKey>('ALL');
  const [biuroTab, setBiuroTab] = useState<BiuroTabKey>('PENDING_MANAGERS');
  const [disputeFilter, setDisputeFilter] = useState<'OPEN' | 'ALL'>('OPEN');

  const [activeModalDoc, setActiveModalDoc] = useState<DocumentMessageItem | null>(null);
  const [busyDocKey, setBusyDocKey] = useState<string | null>(null);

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
      const res = await fetch('/api/biuro/acceptances', {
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
    action: 'SIGN' | 'DISPUTE' | 'REPLY_DISPUTE';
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
                🏢 Biuro / Szef ({data?.counts.openDisputesCount || 0} uwag)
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

      {loading && !data ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          Ładowanie skrzynki wiadomości...
        </div>
      ) : !hasManagedSites && !isBiuroOrBoss ? (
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
                return (
                  <button
                    key={getDocKey(msg)}
                    type="button"
                    onClick={() => setActiveModalDoc(msg)}
                    className="w-full text-left p-4 hover:bg-blue-50/50 transition cursor-pointer flex items-center justify-between gap-4 group"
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
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ── WIDOK BIURA / SZEFA (TYLKO AKTYWNE WIADOMOŚCI, ZERO PUSTYCH BUDÓW) ── */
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
          </div>

          {biuroTab === 'PENDING_MANAGERS' ? (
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
        isBiuroMode={viewMode === 'BIURO'}
        isBusy={Boolean(activeModalDoc && busyDocKey === getDocKey(activeModalDoc))}
        onClose={() => setActiveModalDoc(null)}
        onSign={handleSignDoc}
        onDispute={handleDisputeDoc}
        onReplyDispute={handleReplyDisputeDoc}
      />
    </div>
  );
}
