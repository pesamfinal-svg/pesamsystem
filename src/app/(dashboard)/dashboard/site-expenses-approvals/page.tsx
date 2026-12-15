// src/app/(dashboard)/dashboard/site-expenses-approvals/page.tsx
'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { hasPermission } from '@/lib/auth/permissions';
import BiuroOriginalViewer, { type OriginalViewerTarget } from '@/components/shared/BiuroOriginalViewer';
import type { SiteExpenseRecord } from '@/types/shared/siteExpense.types';

const CATEGORIES = ['NAPRAWA', 'MATERIAL', 'PALIWO', 'NARZĘDZIA', 'INNE'] as const;

export default function SiteExpensesApprovalsPage() {
  const { user } = useAuth();
  const router = useRouter();

  const [expenses, setExpenses] = useState<SiteExpenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>('PENDING');
  const [siteFilter, setSiteFilter] = useState('ALL');
  const [originalViewer, setOriginalViewer] = useState<OriginalViewerTarget | null>(null);

  // Edycja inline per ID
  const [edits, setEdits] = useState<
    Record<string, { title: string; category: string; amount: string; rejectedReason: string }>
  >({});
  const [processingId, setProcessingId] = useState<string | null>(null);

  const canAccess = user
    ? hasPermission('manageSiteExpenses', user.rolePermissions, user.permissionOverrides) ||
      hasPermission('wzApproveDelivery', user.rolePermissions, user.permissionOverrides) ||
      hasPermission('manageProjectCloseouts', user.rolePermissions, user.permissionOverrides)
    : false;

  useEffect(() => {
    if (user && !canAccess) {
      router.push('/dashboard');
    }
  }, [user, canAccess, router]);

  const fetchExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/site-expenses');
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        const list = json.data as SiteExpenseRecord[];
        setExpenses(list);
        const nextEdits: typeof edits = {};
        for (const item of list) {
          nextEdits[item.id] = {
            title: item.title || '',
            category: item.category || 'NAPRAWA',
            amount: String(item.amount ?? 0),
            rejectedReason: item.rejectedReason || '',
          };
        }
        setEdits(nextEdits);
      }
    } catch (err) {
      console.error('Błąd pobierania site_expenses:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user && canAccess) {
      void fetchExpenses();
    }
  }, [user, canAccess, fetchExpenses]);

  const uniqueSites = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of expenses) {
      if (e.siteId) map.set(e.siteId, e.siteName || e.siteId);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [expenses]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter(e => {
      if (siteFilter !== 'ALL' && e.siteId !== siteFilter) return false;
      const st = e.approval_status || 'APPROVED';
      if (activeTab === 'PENDING') return st === 'PENDING_CONSERVATOR';
      if (activeTab === 'APPROVED') return st === 'APPROVED';
      if (activeTab === 'REJECTED') return st === 'REJECTED';
      return true;
    });
  }, [expenses, activeTab, siteFilter]);

  const pendingCount = useMemo(
    () => expenses.filter(e => e.approval_status === 'PENDING_CONSERVATOR').length,
    [expenses]
  );

  const actorName = user
    ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email || 'Konserwator'
    : 'Konserwator';

  const handleDecision = async (exp: SiteExpenseRecord, action: 'APPROVE' | 'REJECT' | 'UPDATE') => {
    const draft = edits[exp.id] || {
      title: exp.title,
      category: exp.category,
      amount: String(exp.amount ?? 0),
      rejectedReason: '',
    };

    setProcessingId(exp.id);
    try {
      const res = await fetch('/api/site-expenses', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: exp.id,
          action,
          title: draft.title,
          category: draft.category,
          amount: Math.max(0, parseFloat(draft.amount) || 0),
          rejectedReason: draft.rejectedReason,
          actorUid: user?.uid || '',
          actorName,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Błąd zapisu decyzji.');
      }
      await fetchExpenses();
    } catch (err: any) {
      alert(err?.message || 'Nie udało się zapisać decyzji.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleDelete = async (exp: SiteExpenseRecord) => {
    if (!confirm(`Czy na pewno chcesz trwale usunąć wpis "${exp.title}"?`)) return;
    setProcessingId(exp.id);
    try {
      const res = await fetch(`/api/site-expenses?id=${encodeURIComponent(exp.id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się usunąć wpisu.');
      }
      await fetchExpenses();
    } catch (err: any) {
      alert(err?.message || 'Błąd usuwania wpisu.');
    } finally {
      setProcessingId(null);
    }
  };

  if (!canAccess) {
    return <div className="p-8 text-center text-slate-500">Sprawdzanie uprawnień...</div>;
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="bg-slate-900 text-white rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-lg">
        <div>
          <h1 className="text-xl font-black tracking-tight flex items-center gap-2">
            <span>🧾</span> Akceptacja Paragonów i Kosztów Napraw (Konserwator / Magazyn)
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Zatwierdzenie dolicza koszt do rozliczenia budowy. Odrzucenie wyłącza wydatek z kosztów napraw budowy, ale{' '}
            <strong className="text-amber-300">NIE blokuje dokumentów WZ ani Faktur w Biurze Moniki</strong>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchExpenses()}
          className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-black border border-slate-700 shrink-0 cursor-pointer"
        >
          🔄 Odśwież
        </button>
      </div>

      {/* Filtry i zakładki */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'PENDING' as const, label: `⏳ Oczekujące (${pendingCount})` },
            { id: 'APPROVED' as const, label: '✅ Zaakceptowane' },
            { id: 'REJECTED' as const, label: '❌ Odrzucone' },
            { id: 'ALL' as const, label: 'Wszystkie' },
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white shadow'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={siteFilter}
          onChange={e => setSiteFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
        >
          <option value="ALL">Wszystkie budowy</option>
          {uniqueSites.map(s => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Lista wpisów */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 text-sm font-bold">
          Ładowanie paragonów i napraw...
        </div>
      ) : filteredExpenses.length === 0 ? (
        <div className="p-12 text-center bg-white border border-dashed border-slate-300 rounded-2xl text-slate-500 text-sm">
          Brak wpisów w tej zakładce.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredExpenses.map(exp => {
            const draft = edits[exp.id] || {
              title: exp.title || '',
              category: exp.category || 'NAPRAWA',
              amount: String(exp.amount ?? 0),
              rejectedReason: exp.rejectedReason || '',
            };
            const status = exp.approval_status || 'APPROVED';
            const isPending = status === 'PENDING_CONSERVATOR';

            return (
              <div
                key={exp.id}
                className={`bg-white border rounded-2xl p-5 shadow-sm space-y-4 ${
                  isPending
                    ? 'border-amber-300'
                    : status === 'REJECTED'
                    ? 'border-rose-200 bg-rose-50/20'
                    : 'border-emerald-200'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-slate-900 text-white">
                        📍 {exp.siteName || exp.siteId}
                      </span>
                      <span
                        className={`text-[11px] font-black px-2.5 py-0.5 rounded-full ${
                          status === 'PENDING_CONSERVATOR'
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : status === 'REJECTED'
                            ? 'bg-rose-100 text-rose-800 border border-rose-300'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        }`}
                      >
                        {status === 'PENDING_CONSERVATOR'
                          ? '⏳ Oczekuje na akceptację konserwatora'
                          : status === 'REJECTED'
                          ? '❌ Odrzucone przez konserwatora'
                          : '✅ Zaakceptowane przez konserwatora'}
                      </span>
                      {exp.source_type && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                          {exp.source_type === 'PARAGON' ? '🧾 Paragon' : `🔧 ${exp.source_type}`}
                        </span>
                      )}
                      {exp.linked_doc_no && (
                        <span className="text-xs font-mono font-bold text-blue-700">
                          Dok: {exp.linked_doc_no}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-500">
                      📅 Data: <strong>{exp.date || '-'}</strong> • 🏪 Sprzedawca:{' '}
                      <strong>{exp.vendor_name || 'Nie podano'}</strong> • 👤 Zgłosił:{' '}
                      <strong>{exp.reportedByName || 'Kierowca'}</strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {exp.source_file?.storage_path && (
                      <button
                        type="button"
                        onClick={() =>
                          setOriginalViewer({
                            storagePath: exp.source_file!.storage_path,
                            fileName: exp.source_file!.file_name,
                            mimeType: exp.source_file!.mime_type,
                            title: `${exp.siteName} — ${exp.linked_doc_no || exp.title}`,
                          })
                        }
                        className="px-3.5 py-2 rounded-xl border border-blue-300 bg-blue-50 hover:bg-blue-100 text-xs font-black text-blue-800 cursor-pointer transition"
                      >
                        👁️ Podgląd WZ / Faktury / Paragonu
                      </button>
                    )}

                    <div className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 font-mono text-sm font-black text-slate-900">
                      {exp.awaiting_amount || !exp.amount
                        ? 'Oczekuje na kwotę z KSeF'
                        : `${Number(exp.amount).toFixed(2)} zł`}
                    </div>
                  </div>
                </div>

                {exp.notes && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs text-slate-700">
                    💬 <strong>Notatka kierowcy:</strong> {exp.notes}
                  </div>
                )}

                {Array.isArray(exp.items_preview) && exp.items_preview.length > 0 && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <div className="text-[11px] font-black text-slate-500 uppercase mb-1.5">
                      Pozycje z dokumentu ({exp.items_preview.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-slate-700">
                      {exp.items_preview.map((it, idx) => (
                        <div key={idx} className="truncate">
                          • {it.name}{' '}
                          {it.quantity != null ? `(${it.quantity} ${it.unit || 'szt'})` : ''}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Edycja pól przed decyzją */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
                  <div className="sm:col-span-5">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Opis / Tytuł
                    </label>
                    <input
                      type="text"
                      value={draft.title}
                      onChange={e =>
                        setEdits(prev => ({
                          ...prev,
                          [exp.id]: { ...draft, title: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Kategoria
                    </label>
                    <select
                      value={draft.category}
                      onChange={e =>
                        setEdits(prev => ({
                          ...prev,
                          [exp.id]: { ...draft, category: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white"
                    >
                      {CATEGORIES.map(c => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Kwota (PLN)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={draft.amount}
                      onChange={e =>
                        setEdits(prev => ({
                          ...prev,
                          [exp.id]: { ...draft, amount: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-end">
                    <button
                      type="button"
                      disabled={processingId === exp.id}
                      onClick={() => void handleDecision(exp, 'UPDATE')}
                      className="w-full py-2 px-3 rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      💾 Zapisz zmiany
                    </button>
                  </div>
                </div>

                {/* Przyciski decyzji + powód odrzucenia */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <input
                    type="text"
                    value={draft.rejectedReason}
                    onChange={e =>
                      setEdits(prev => ({
                        ...prev,
                        [exp.id]: { ...draft, rejectedReason: e.target.value },
                      }))
                    }
                    placeholder="Opcjonalny powód odrzucenia (np. koszt prywatny / pomyłka)..."
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700"
                  />

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={processingId === exp.id}
                      onClick={() => void handleDecision(exp, 'APPROVE')}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow cursor-pointer disabled:opacity-50"
                    >
                      ✅ Zatwierdź (Dolicz do kosztów budowy)
                    </button>
                    <button
                      type="button"
                      disabled={processingId === exp.id}
                      onClick={() => void handleDecision(exp, 'REJECT')}
                      className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow cursor-pointer disabled:opacity-50"
                    >
                      ❌ Odrzuć
                    </button>
                    <button
                      type="button"
                      disabled={processingId === exp.id}
                      onClick={() => void handleDelete(exp)}
                      className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-black cursor-pointer disabled:opacity-50"
                      title="Usuń trwale z bazy"
                    >
                      🗑️ Usuń
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BiuroOriginalViewer target={originalViewer} onClose={() => setOriginalViewer(null)} />
    </div>
  );
}
