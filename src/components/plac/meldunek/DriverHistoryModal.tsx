'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { DriverTodaySubmission } from '@/app/api/plac/my-today/route';
import type { ParsedItem, SiteOption } from './types';
import { parseQuickItemInput } from '@/lib/plac/ksef-no-paper';

interface DriverHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  uid: string;
  driverName: string;
  sites: SiteOption[];
  todayStr: string;
  yesterdayStr: string;
  twoDaysAgoStr: string;
  initialEditingSubmission?: DriverTodaySubmission | null;
  onUpdated: () => void | Promise<void>;
  onEditSaved?: (message: string) => void;
}

function docKindHistoryLabel(sub: DriverTodaySubmission): string {
  if (sub.doc_kind === 'FAKTURA_BEZ_WZ') {
    return sub.source_collection === 'driver_wz_notes' ? 'Zakup bez WZ (KSeF)' : 'Zakup bez WZ';
  }
  if (sub.doc_kind === 'WZ') return 'WZ';
  return 'Paragon';
}

function formatItemsForInput(items?: ParsedItem[]): string {
  if (!items || items.length === 0) return '';
  return items
    .map(it => {
      if (typeof it.quantity === 'number' && Number.isFinite(it.quantity)) {
        return it.unit ? `${it.quantity} ${it.unit} ${it.name}` : `${it.quantity} ${it.name}`;
      }
      return it.name;
    })
    .join(', ');
}

export function DriverHistoryModal({
  isOpen,
  onClose,
  uid,
  driverName,
  sites,
  todayStr,
  yesterdayStr,
  twoDaysAgoStr,
  initialEditingSubmission,
  onUpdated,
  onEditSaved,
}: DriverHistoryModalProps) {
  const [items, setItems] = useState<DriverTodaySubmission[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  const [editingSub, setEditingSub] = useState<DriverTodaySubmission | null>(null);
  const [editEventDate, setEditEventDate] = useState(todayStr);
  const [editSiteId, setEditSiteId] = useState('');
  const [editVendorHint, setEditVendorHint] = useState('');
  const [editItemsText, setEditItemsText] = useState('');
  const [editPurposeNote, setEditPurposeNote] = useState('');
  const [editIsRepair, setEditIsRepair] = useState(false);
  const [saving, setSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const startEditing = useCallback(
    (sub: DriverTodaySubmission) => {
      setEditingSub(sub);
      setEditEventDate(sub.event_date || todayStr);
      const matchedSite =
        sites.find(s => s.id === sub.site_id) ||
        sites.find(s => s.name.trim().toLowerCase() === sub.site_name.trim().toLowerCase());
      setEditSiteId(matchedSite?.id || sub.site_id || '');
      setEditVendorHint(sub.vendor_name || '');
      setEditItemsText(formatItemsForInput(sub.items));
      setEditPurposeNote(sub.purpose_note || '');
      setEditIsRepair(Boolean(sub.is_repair_expense));
      setErrorMsg(null);
      setConfirmDeleteId(null);
    },
    [sites, todayStr]
  );

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({
        includeHistory: '1',
        days: '30',
      });
      if (uid) qs.set('uid', uid);
      if (driverName) qs.set('driverName', driverName);
      const res = await fetch(`/api/plac/my-today?${qs.toString()}`, { cache: 'no-store' });
      const json = (await res.json()) as {
        success?: boolean;
        items?: DriverTodaySubmission[];
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się pobrać historii zgłoszeń.');
      }
      setItems(Array.isArray(json.items) ? json.items : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd pobierania historii.');
    } finally {
      setLoading(false);
    }
  }, [driverName, uid]);

  useEffect(() => {
    if (!isOpen) {
      setEditingSub(null);
      setConfirmDeleteId(null);
      setErrorMsg(null);
      return;
    }
    void loadHistory();
    if (initialEditingSubmission) {
      startEditing(initialEditingSubmission);
    }
  }, [isOpen, initialEditingSubmission, loadHistory, startEditing]);

  if (!isOpen) return null;

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSub) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editEventDate)) {
      setErrorMsg('Wybierz poprawną datę zdarzenia.');
      return;
    }

    const selectedSite = sites.find(s => s.id === editSiteId);
    const nextSiteName = selectedSite?.name || editingSub.site_name;

    setSaving(true);
    setErrorMsg(null);
    try {
      if (editingSub.source_collection === 'driver_wz_notes') {
        const parsedItems = parseQuickItemInput(editItemsText);
        const res = await fetch('/api/biuro/driver-note', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editingSub.source_id,
            event_date: editEventDate,
            site_id: editSiteId || null,
            site_name: nextSiteName,
            vendor_hint: editVendorHint.trim() || null,
            items: parsedItems,
            purpose_note: editPurposeNote.trim() || null,
            is_repair_expense: editIsRepair,
          }),
        });
        const json = (await res.json()) as { success?: boolean; error?: string };
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Nie udało się zapisać zmian meldunku.');
        }
      } else if (editingSub.source_collection === 'biuro_recovery_queue') {
        const res = await fetch('/api/biuro/recovery-queue', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editingSub.source_id,
            event_date: editEventDate,
            site_id: editSiteId || null,
            site_name: nextSiteName,
          }),
        });
        const json = (await res.json()) as { success?: boolean; error?: string };
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Nie udało się zapisać zmian zgłoszenia.');
        }
      }

      setEditingSub(null);
      setSaveSuccessMsg('✅ Zapisano zmiany w meldunku!');
      await loadHistory();
      await Promise.resolve(onUpdated());
      if (onEditSaved) {
        setTimeout(() => {
          setSaveSuccessMsg(null);
          onEditSaved('Zapisano zmiany w meldunku.');
        }, 700);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd zapisu zmian.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNote = async (sub: DriverTodaySubmission) => {
    if (sub.source_collection !== 'driver_wz_notes') return;
    setDeletingId(sub.source_id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/biuro/driver-note?id=${encodeURIComponent(sub.source_id)}`, {
        method: 'DELETE',
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się usunąć meldunku.');
      }
      setConfirmDeleteId(null);
      await loadHistory();
      await Promise.resolve(onUpdated());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd usuwania meldunku.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex flex-col">
      <div className="max-w-md mx-auto w-full flex-1 flex flex-col min-h-0 bg-[#0B1220] border-x border-[#33415c]">
        {/* Nagłówek */}
        <div className="px-4 py-3.5 border-b border-[#33415c] bg-[#111b2e] flex items-center justify-between gap-2 shrink-0">
          <div>
            <h2 className="text-base font-black text-slate-100">📜 Historia zgłoszeń (30 dni)</h2>
            <p className="text-[11px] text-[#9fb3d1]">
              Nierozliczone meldunki możesz poprawić lub usunąć
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadHistory()}
              disabled={loading}
              className="px-2.5 py-1.5 rounded-xl border border-[#33415c] bg-[#0B1220] text-xs font-bold text-[#9fb3d1] hover:text-white disabled:opacity-50"
            >
              {loading ? '...' : '↻'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl border border-[#33415c] bg-[#0B1220] text-xs font-black text-slate-200 hover:text-white"
            >
              Zamknij
            </button>
          </div>
        </div>

        {/* Treść */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {errorMsg && (
            <div className="rounded-2xl border border-rose-500/70 bg-rose-950/70 p-3 text-xs font-bold text-rose-200">
              {errorMsg}
            </div>
          )}

          {saveSuccessMsg && (
            <div className="rounded-2xl border border-emerald-500/70 bg-emerald-950/80 p-3.5 text-sm font-black text-emerald-200 text-center">
              {saveSuccessMsg}
            </div>
          )}

          {editingSub && (
            <form
              onSubmit={e => void handleSaveEdit(e)}
              className="rounded-3xl border-2 border-[#38bdf8]/70 bg-[#111b2e] p-4 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-[#38bdf8]">
                  ✏️ Edycja: {docKindHistoryLabel(editingSub)}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingSub(null)}
                  className="text-xs font-bold text-[#9fb3d1] hover:text-white"
                >
                  Anuluj
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-black uppercase tracking-wider text-[#9fb3d1]">
                  Data zdarzenia (zakupu / dostawy)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: 'Dziś', val: todayStr },
                    { label: 'Wczoraj', val: yesterdayStr },
                    { label: 'Przedwczoraj', val: twoDaysAgoStr },
                  ].map(btn => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={() => setEditEventDate(btn.val)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition ${
                        editEventDate === btn.val
                          ? 'border-[#38bdf8] bg-[#38bdf8]/20 text-[#38bdf8]'
                          : 'border-[#33415c] bg-[#0B1220] text-[#9fb3d1]'
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
                <input
                  type="date"
                  value={editEventDate}
                  onChange={e => setEditEventDate(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#33415c] bg-[#0B1220] px-3 text-sm font-bold text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-black uppercase tracking-wider text-[#9fb3d1]">
                  Budowa
                </label>
                <select
                  value={editSiteId}
                  onChange={e => setEditSiteId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#33415c] bg-[#0B1220] px-3 text-sm font-bold text-white"
                >
                  <option value="">— Wybierz budowę —</option>
                  {sites.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {editingSub.source_collection === 'driver_wz_notes' && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-black uppercase tracking-wider text-[#9fb3d1]">
                      Sklep / Hurtownia
                    </label>
                    <input
                      type="text"
                      value={editVendorHint}
                      onChange={e => setEditVendorHint(e.target.value)}
                      placeholder="np. SOR, CMB Dębica..."
                      className="w-full min-h-[44px] rounded-xl border border-[#33415c] bg-[#0B1220] px-3 text-sm font-bold text-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-black uppercase tracking-wider text-[#9fb3d1]">
                      Pozycje (po przecinku)
                    </label>
                    <input
                      type="text"
                      value={editItemsText}
                      onChange={e => setEditItemsText(e.target.value)}
                      placeholder="np. 5 wiader czarnych, folia"
                      className="w-full min-h-[44px] rounded-xl border border-[#33415c] bg-[#0B1220] px-3 text-sm font-bold text-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-black uppercase tracking-wider text-[#9fb3d1]">
                      Uwaga (opcjonalnie)
                    </label>
                    <input
                      type="text"
                      value={editPurposeNote}
                      onChange={e => setEditPurposeNote(e.target.value)}
                      placeholder="Dodatkowa informacja dla Biura"
                      className="w-full min-h-[44px] rounded-xl border border-[#33415c] bg-[#0B1220] px-3 text-sm text-white"
                    />
                  </div>

                  <label className="flex items-center gap-2.5 text-xs font-bold text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editIsRepair}
                      onChange={e => setEditIsRepair(e.target.checked)}
                      className="h-4 w-4 rounded border-[#33415c] bg-[#0B1220] accent-[#fbbf24]"
                    />
                    Zakup naprawczy / awaria (do wglądu Konserwatora)
                  </label>
                </>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[48px] rounded-2xl bg-[#38bdf8] text-slate-950 font-black text-sm active:scale-[0.98] disabled:opacity-50"
              >
                {saving ? 'Zapisuję...' : 'Zapisz zmiany'}
              </button>
            </form>
          )}

          {loading && items.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#9fb3d1]">Ładowanie historii...</div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-[#33415c] bg-[#111b2e] p-6 text-center text-xs text-[#9fb3d1]">
              Brak zgłoszeń z ostatnich 30 dni.
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map(sub => {
                const badgeClass =
                  sub.status_badge === 'BOOKED'
                    ? 'bg-[#34d399]/15 text-[#34d399] border border-[#34d399]/40'
                    : sub.status_badge === 'WAITING_BIURO'
                      ? 'bg-[#fbbf24]/15 text-[#fbbf24] border border-[#fbbf24]/40'
                      : 'bg-rose-500/15 text-rose-300 border border-rose-500/40';
                const emoji =
                  sub.status_badge === 'BOOKED'
                    ? '🟢'
                    : sub.status_badge === 'WAITING_BIURO'
                      ? '🟡'
                      : '🔴';

                return (
                  <div
                    key={sub.id}
                    className="rounded-2xl border border-[#33415c] bg-[#111b2e] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-black text-slate-100 truncate">
                          {docKindHistoryLabel(sub)}
                          {sub.doc_number ? ` • ${sub.doc_number}` : ''}
                        </div>
                        <div className="text-[11px] text-[#9fb3d1] mt-0.5">
                          📅 Data zdarzenia:{' '}
                          <span className="font-bold text-slate-100">
                            {sub.event_date || sub.created_at.slice(0, 10)}
                          </span>{' '}
                          <span className="text-[#9fb3d1]/70">
                            (wysłano {sub.created_at.slice(0, 16).replace('T', ' ')})
                          </span>
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-black shrink-0 ${badgeClass}`}
                      >
                        {emoji} {sub.status_label}
                      </span>
                    </div>

                    <div className="text-xs text-[#9fb3d1]">
                      <span className="font-bold text-slate-200">{sub.site_name}</span>
                      {sub.vendor_name ? ` • ${sub.vendor_name}` : ''}
                      {sub.reason_hint ? ` • ${sub.reason_hint}` : ''}
                    </div>

                    {sub.editable && (
                      <div className="pt-1 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => startEditing(sub)}
                          className="px-3 py-1.5 rounded-xl border border-[#38bdf8]/50 bg-[#38bdf8]/10 text-[#38bdf8] text-[11px] font-black"
                        >
                          ✏️ Edytuj
                        </button>
                        {sub.source_collection === 'driver_wz_notes' &&
                          (confirmDeleteId === sub.source_id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingId === sub.source_id}
                                onClick={() => void handleDeleteNote(sub)}
                                className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-[11px] font-black disabled:opacity-50"
                              >
                                {deletingId === sub.source_id ? '...' : 'Tak, usuń'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 rounded-xl border border-[#33415c] text-[11px] font-bold text-[#9fb3d1]"
                              >
                                Nie
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(sub.source_id)}
                              className="px-3 py-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-[11px] font-black"
                            >
                              🗑️ Usuń
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
