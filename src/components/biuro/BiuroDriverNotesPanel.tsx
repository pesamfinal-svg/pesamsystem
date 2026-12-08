'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';

export interface DriverNoteItemEntry {
  name: string;
  quantity?: number | null;
  unit?: string | null;
}

export type DriverNoteAgingStatus = 'FRESH' | 'REMINDER_3D' | 'REMINDER_7D' | 'OVERDUE_30D';

export interface DriverNoteRecord {
  id: string;
  driver_name?: string | null;
  event_date?: string | null;
  site_id?: string | null;
  site_hint?: string | null;
  vendor_hint?: string | null;
  purchase_mode?: 'DIRECT_KSEF' | 'WZ_DELIVERY' | string | null;
  items?: DriverNoteItemEntry[];
  raw_text?: string | null;
  purpose_note?: string | null;
  is_repair_expense?: boolean;
  matched_document_no?: string | null;
  matched_document_type?: string | null;
  created_at_iso?: string | null;
  updated_at_iso?: string | null;
  aging?: {
    status: DriverNoteAgingStatus;
    ageDays: number;
  };
}

interface SiteOption {
  id: string;
  name: string;
  location?: string;
}

interface LinkableInvoiceOption {
  id?: string;
  invoice_number: string;
  invoice_date: string;
  vendor_name?: string;
  vendor_nip?: string;
  target_site?: string | null;
  total_net_ksef?: number;
  matched_driver_note?: { note_id: string } | null;
}

interface Props {
  sites: SiteOption[];
  initialNotes?: DriverNoteRecord[];
  invoices?: LinkableInvoiceOption[];
  onRefreshParent?: () => void | Promise<void>;
}

type StatusFilter = 'UNMATCHED' | 'MATCHED' | 'ALL';
type ModeFilter = 'ALL' | 'DIRECT_KSEF' | 'WZ_DELIVERY';

function agingBadge(aging?: { status: DriverNoteAgingStatus; ageDays: number }) {
  if (!aging) return null;
  switch (aging.status) {
    case 'OVERDUE_30D':
      return {
        label: `Zaległy ${aging.ageDays}d`,
        cls: 'bg-rose-100 text-rose-800 border-rose-300',
      };
    case 'REMINDER_7D':
      return {
        label: `Czeka ${aging.ageDays}d`,
        cls: 'bg-orange-100 text-orange-800 border-orange-300',
      };
    case 'REMINDER_3D':
      return {
        label: `Czeka ${aging.ageDays}d`,
        cls: 'bg-amber-100 text-amber-800 border-amber-300',
      };
    default:
      return null;
  }
}

export default function BiuroDriverNotesPanel({ sites, initialNotes, invoices = [], onRefreshParent }: Props) {
  const [notes, setNotes] = useState<DriverNoteRecord[]>(initialNotes || []);
  const [loading, setLoading] = useState<boolean>(!initialNotes);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('UNMATCHED');
  const [modeFilter, setModeFilter] = useState<ModeFilter>('ALL');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState<string>('');
  const [editSiteId, setEditSiteId] = useState<string>('');
  const [editVendor, setEditVendor] = useState<string>('');
  const [editPurpose, setEditPurpose] = useState<string>('');
  const [editRepair, setEditRepair] = useState<boolean>(false);
  const [savingId, setSavingId] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [linkingNoteId, setLinkingNoteId] = useState<string | null>(null);
  const [selectedLinkInvId, setSelectedLinkInvId] = useState<string>('');
  const [submittingLinkId, setSubmittingLinkId] = useState<string | null>(null);

  const linkableInvoices = useMemo(
    () => invoices.filter(inv => !inv.matched_driver_note?.note_id && Boolean(inv.id)),
    [invoices]
  );

  const handleLinkInvoice = async (noteId: string) => {
    if (!selectedLinkInvId) return;
    setSubmittingLinkId(noteId);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/biuro/driver-note', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: noteId, link_invoice_id: selectedLinkInvId }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się podpiąć faktury.');
      }
      setLinkingNoteId(null);
      setSelectedLinkInvId('');
      await fetchNotes();
      if (onRefreshParent) await onRefreshParent();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd ręcznego podpinania faktury.');
    } finally {
      setSubmittingLinkId(null);
    }
  };

  useEffect(() => {
    if (initialNotes) {
      setNotes(initialNotes);
    }
  }, [initialNotes]);

  const fetchNotes = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/biuro/driver-note?limit=200', { cache: 'no-store' });
      const json = (await res.json()) as {
        success?: boolean;
        data?: DriverNoteRecord[];
        error?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się pobrać meldunków kierowców.');
      }
      setNotes(Array.isArray(json.data) ? json.data : []);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd ładowania meldunków.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchNotes();
  }, [fetchNotes]);

  const counts = useMemo(() => {
    const unmatched = notes.filter(n => !n.matched_document_no).length;
    const matched = notes.filter(n => Boolean(n.matched_document_no)).length;
    const ksefUnmatched = notes.filter(
      n => !n.matched_document_no && n.purchase_mode === 'DIRECT_KSEF'
    ).length;
    return { total: notes.length, unmatched, matched, ksefUnmatched };
  }, [notes]);

  const filteredNotes = useMemo(() => {
    return notes.filter(n => {
      const isMatched = Boolean(n.matched_document_no);
      if (statusFilter === 'UNMATCHED' && isMatched) return false;
      if (statusFilter === 'MATCHED' && !isMatched) return false;

      if (modeFilter === 'DIRECT_KSEF' && n.purchase_mode !== 'DIRECT_KSEF') return false;
      if (modeFilter === 'WZ_DELIVERY' && n.purchase_mode === 'DIRECT_KSEF') return false;
      return true;
    });
  }, [notes, statusFilter, modeFilter]);

  const startEdit = (note: DriverNoteRecord) => {
    setConfirmDeleteId(null);
    setEditingId(note.id);
    setEditDate((note.event_date || '').slice(0, 10));
    setEditSiteId(note.site_id || '');
    setEditVendor(note.vendor_hint || '');
    setEditPurpose(note.purpose_note || '');
    setEditRepair(Boolean(note.is_repair_expense));
    setErrorMsg(null);
    setStatusMsg(null);
  };

  const handleSaveEdit = async (note: DriverNoteRecord) => {
    if (!editDate || !/^\d{4}-\d{2}-\d{2}$/.test(editDate)) {
      setErrorMsg('Podaj poprawną datę zdarzenia (YYYY-MM-DD).');
      return;
    }
    setSavingId(note.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const selectedSite = sites.find(s => s.id === editSiteId);
      const res = await fetch('/api/biuro/driver-note', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: note.id,
          event_date: editDate,
          site_id: editSiteId || null,
          site_name: selectedSite?.name || note.site_hint || null,
          vendor_hint: editVendor.trim() || null,
          purpose_note: editPurpose.trim() || null,
          is_repair_expense: editRepair,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się zapisać zmian meldunku.');
      }
      setEditingId(null);
      setStatusMsg('Zapisano zmiany w meldunku kierowcy.');
      await fetchNotes();
      if (onRefreshParent) await Promise.resolve(onRefreshParent());
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd zapisu zmian.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/biuro/driver-note?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się usunąć meldunku.');
      }
      setConfirmDeleteId(null);
      if (editingId === id) setEditingId(null);
      setStatusMsg('Usunięto meldunek kierowcy.');
      await fetchNotes();
      if (onRefreshParent) await Promise.resolve(onRefreshParent());
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd usuwania meldunku.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Nagłówek i filtry */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <span>📲 Meldunki kierowców</span>
            <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
              {counts.total}
            </span>
            {counts.ksefUnmatched > 0 && (
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                {counts.ksefUnmatched} czeka na KSeF
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Zgłoszenia z aplikacji kierowców (zakupy bez wydruku na KSeF oraz meldunki WZ). Możesz poprawić datę, budowę lub sklep przed spięciem z fakturą.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Filtr statusu */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(
              [
                { id: 'UNMATCHED', label: `Oczekujące / Niepowiązane (${counts.unmatched})` },
                { id: 'MATCHED', label: `Powiązane (${counts.matched})` },
                { id: 'ALL', label: `Wszystkie (${counts.total})` },
              ] as const
            ).map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Filtr trybu */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(
              [
                { id: 'ALL', label: 'Wszystkie tryby' },
                { id: 'DIRECT_KSEF', label: 'KSeF bez wydruku' },
                { id: 'WZ_DELIVERY', label: 'WZ' },
              ] as const
            ).map(m => (
              <button
                key={m.id}
                type="button"
                onClick={() => setModeFilter(m.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  modeFilter === m.id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void fetchNotes()}
            disabled={loading}
            className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Ładowanie...' : '↻ Odśwież'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {statusMsg}
        </div>
      )}

      {/* Lista meldunków */}
      {loading && notes.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Ładowanie meldunków kierowców...
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Brak meldunków spełniających wybrane filtry.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filteredNotes.map(note => {
            const isMatched = Boolean(note.matched_document_no);
            const isKsef = note.purchase_mode === 'DIRECT_KSEF';
            const agingMeta = !isMatched ? agingBadge(note.aging) : null;
            const isEditing = editingId === note.id;
            const isConfirmingDelete = confirmDeleteId === note.id;
            const itemsList = Array.isArray(note.items) ? note.items : [];

            return (
              <div
                key={note.id}
                className={`bg-white rounded-2xl border p-4 shadow-xs transition ${
                  !isMatched && isKsef
                    ? 'border-amber-300 bg-amber-50/20'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                  <div className="space-y-2 flex-1 min-w-0">
                    {/* Status + Meta */}
                    <div className="flex flex-wrap items-center gap-2">
                      {isMatched ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          🟢 Spięto z {note.matched_document_no}
                        </span>
                      ) : isKsef ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          🟡 Oczekuje na fakturę KSeF
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          🟡 Oczekuje na WZ
                        </span>
                      )}

                      {agingMeta && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${agingMeta.cls}`}
                        >
                          {agingMeta.label}
                        </span>
                      )}

                      {note.is_repair_expense && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-300">
                          🔧 Wydatek budowy / naprawa
                        </span>
                      )}

                      <span className="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                        📅 {note.event_date || 'brak daty'}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        👷 {note.driver_name || 'Kierowca'}
                      </span>
                    </div>

                    {/* Budowa i sklep */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <div>
                        <span className="text-slate-400 font-semibold">Budowa: </span>
                        <span className="font-bold text-slate-900">
                          {note.site_hint || note.site_id || 'Nie wskazano'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 font-semibold">Sklep / hurtownia: </span>
                        <span className="font-bold text-slate-900">
                          {note.vendor_hint || 'Nie podano'}
                        </span>
                      </div>
                    </div>

                    {/* Pozycje */}
                    {itemsList.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {itemsList.map((it, idx) => (
                          <span
                            key={`${note.id}-item-${idx}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-medium border border-slate-200"
                          >
                            {typeof it.quantity === 'number' && (
                              <span className="font-mono font-bold text-blue-700">
                                {it.quantity}
                                {it.unit ? ` ${it.unit}` : ''}
                              </span>
                            )}
                            <span>{it.name}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Treść i uwaga */}
                    {(note.raw_text || note.purpose_note) && (
                      <div className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 space-y-1">
                        {note.raw_text && <p className="leading-relaxed">{note.raw_text}</p>}
                        {note.purpose_note && (
                          <p className="text-slate-700 font-semibold">
                            Uwaga / cel: {note.purpose_note}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Akcje dla niepowiązanych */}
                  {!isMatched && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {linkableInvoices.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setConfirmDeleteId(null);
                            if (linkingNoteId === note.id) {
                              setLinkingNoteId(null);
                              setSelectedLinkInvId('');
                            } else {
                              setLinkingNoteId(note.id);
                              setSelectedLinkInvId(linkableInvoices[0]?.id || '');
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 cursor-pointer"
                        >
                          {linkingNoteId === note.id ? 'Anuluj podpinanie' : '🔗 Podepnij fakturę'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setLinkingNoteId(null);
                          if (isEditing) setEditingId(null);
                          else startEdit(note);
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 cursor-pointer"
                      >
                        {isEditing ? 'Zamknij edycję' : '✏️ Edytuj'}
                      </button>

                      {!isConfirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setConfirmDeleteId(note.id);
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                        >
                          🗑️ Usuń
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-300 rounded-lg px-2 py-1">
                          <span className="text-[11px] font-bold text-rose-800">Usunąć?</span>
                          <button
                            type="button"
                            disabled={deletingId === note.id}
                            onClick={() => void handleDelete(note.id)}
                            className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {deletingId === note.id ? '...' : 'Tak'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                          >
                            Nie
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Ręczne podpięcie faktury KSeF */}
                {linkingNoteId === note.id && !isMatched && (
                  <div className="mt-3 pt-3 border-t border-indigo-200 bg-indigo-50/60 p-3 rounded-xl flex flex-wrap items-center justify-between gap-2">
                    <div className="flex-1 min-w-[240px]">
                      <label className="block text-[11px] font-bold text-indigo-900 mb-1">
                        Wybierz fakturę KSeF do spięcia z tym meldunkiem
                      </label>
                      <select
                        value={selectedLinkInvId}
                        onChange={e => setSelectedLinkInvId(e.target.value)}
                        className="w-full rounded-lg border border-indigo-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                      >
                        {linkableInvoices.map(inv => (
                          <option key={inv.id} value={inv.id}>
                            {inv.invoice_number} · {inv.invoice_date} · {inv.vendor_name || inv.vendor_nip} · {(inv.total_net_ksef || 0).toFixed(2)} zł
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={!selectedLinkInvId || submittingLinkId === note.id}
                      onClick={() => void handleLinkInvoice(note.id)}
                      className="px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer disabled:opacity-50 mt-4 sm:mt-0"
                    >
                      {submittingLinkId === note.id ? 'Spinanie...' : '✓ Zatwierdź spięcie'}
                    </button>
                  </div>
                )}

                {/* Formularz szybkiej edycji */}
                {isEditing && !isMatched && (
                  <div className="mt-3 pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50/80 p-3 rounded-xl">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Data zdarzenia
                      </label>
                      <input
                        type="date"
                        value={editDate}
                        onChange={e => setEditDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Budowa
                      </label>
                      <select
                        value={editSiteId}
                        onChange={e => setEditSiteId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      >
                        <option value="">-- Wybierz budowę --</option>
                        {sites.map(s => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Sklep / hurtownia
                      </label>
                      <input
                        type="text"
                        value={editVendor}
                        onChange={e => setEditVendor(e.target.value)}
                        placeholder="np. Ogrodnik Ruciak"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Uwaga / przeznaczenie
                      </label>
                      <input
                        type="text"
                        value={editPurpose}
                        onChange={e => setEditPurpose(e.target.value)}
                        placeholder="Opcjonalna uwaga"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editRepair}
                          onChange={e => setEditRepair(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>Zakup naprawczy / wydatek budowy (site_expenses)</span>
                      </label>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 bg-white text-slate-700 cursor-pointer"
                        >
                          Anuluj
                        </button>
                        <button
                          type="button"
                          disabled={savingId === note.id}
                          onClick={() => void handleSaveEdit(note)}
                          className="px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
                        >
                          {savingId === note.id ? 'Zapisywanie...' : '💾 Zapisz zmiany'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
