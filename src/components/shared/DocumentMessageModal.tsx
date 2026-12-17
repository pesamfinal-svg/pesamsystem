// src/components/biuro/DocumentMessageModal.tsx
//
// Dedykowany modal wiadomości dla dokumentów WZ / Paragonów / Faktur w Centrum Wiadomości.
// Lewa strona: przetworzony dokument (pozycje, meldunek kierowcy, akcje podpisu i czat z Biurem).
// Prawa strona: oryginalny plik (zdjęcie z zoomem kółkiem myszy lub PDF) zawsze widoczny obok.

'use client';

import React, { useEffect, useState } from 'react';
import ZoomableImage from './ZoomableImage';

export type MessageDocType = 'WZ' | 'PARAGON' | 'DIRECT_INVOICE' | 'FINAL_INVOICE';
export type MessageCollectionType = 'WZ' | 'PARAGON' | 'INVOICE' | 'RECOVERY_QUEUE' | 'FINTABLE_DOC';

export interface MessageDisputeEntry {
  id: string;
  author_uid?: string | null;
  author_name: string;
  author_role: 'MANAGER' | 'BIURO';
  text: string;
  created_at: string;
}

export interface MessageDispute {
  status: 'OPEN' | 'RESOLVED';
  opened_at: string;
  opened_by: string;
  reason: string;
  resolved_at?: string | null;
  resolved_by?: string | null;
  messages: MessageDisputeEntry[];
}

export interface DocumentMessageItem {
  docType: MessageDocType;
  collectionType: MessageCollectionType;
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
  uploadedBy?: {
    name: string;
    role: string;
    at?: string;
  } | null;
  needsSchemaBuilding?: boolean;
  autoSigned?: boolean;
  isBilled?: boolean;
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
  dispute?: MessageDispute | null;
}

interface DocumentMessageModalProps {
  doc: DocumentMessageItem | null;
  getIdToken: () => Promise<string>;
  canSign: boolean;
  canDelete?: boolean;
  isBiuroMode: boolean;
  isBusy: boolean;
  onClose: () => void;
  onSign: (doc: DocumentMessageItem) => Promise<void>;
  onDispute: (doc: DocumentMessageItem, comment: string) => Promise<void>;
  onReplyDispute: (doc: DocumentMessageItem, comment: string, closeCase: boolean) => Promise<void>;
  onDelete?: (doc: DocumentMessageItem) => Promise<void>;
}

const QUICK_REASONS = [
  'To nie na naszą budowę',
  'Brakowało towaru / niezgodna ilość',
  'Uszkodzony lub zły materiał',
  'Nie zamawialiśmy tego',
];

function getDocTypeBadge(docType: MessageDocType): { label: string; cls: string } {
  switch (docType) {
    case 'WZ':
      return { label: '📦 WZ', cls: 'bg-blue-50 text-blue-800 border-blue-200' };
    case 'PARAGON':
      return { label: '📄 Paragon', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'DIRECT_INVOICE':
      return { label: '⚡ Faktura bez WZ (KSeF)', cls: 'bg-purple-50 text-purple-800 border-purple-200' };
    case 'FINAL_INVOICE':
      return { label: '🧾 Faktura końcowa', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
  }
}

export default function DocumentMessageModal({
  doc,
  getIdToken,
  canSign,
  canDelete = false,
  isBiuroMode,
  isBusy,
  onClose,
  onSign,
  onDispute,
  onReplyDispute,
  onDelete,
}: DocumentMessageModalProps) {
  const [preview, setPreview] = useState<{
    url: string | null;
    isImage: boolean;
    loading: boolean;
    error: string | null;
  }>({ url: null, isImage: false, loading: false, error: null });

  const [showCommentBox, setShowCommentBox] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // ESC zamyka modal
  useEffect(() => {
    if (!doc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doc, onClose]);

  // Reset pola komentarza i zakładki przy zmianie wiadomości
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setShowCommentBox(false);
      setCommentText('');
      setShowDeleteConfirm(false);
    });
    return () => {
      cancelled = true;
    };
  }, [doc?.collectionType, doc?.docId]);

  // Ładowanie oryginalnego pliku (zdjęcie / PDF) bezpośrednio do prawej połowy modala
  useEffect(() => {
    if (!doc) {
      setPreview({ url: null, isImage: false, loading: false, error: null });
      return;
    }

    const sf = doc.sourceFile;
    if (!sf?.storage_path && !sf?.drive_file_id) {
      setPreview({ url: null, isImage: false, loading: false, error: null });
      return;
    }

    let active = true;
    let objectUrl: string | null = null;

    const endpoint = sf.drive_file_id
      ? `/api/shared/document-preview?driveFileId=${encodeURIComponent(sf.drive_file_id)}&path=${encodeURIComponent(sf.storage_path || '')}`
      : `/api/shared/document-preview?path=${encodeURIComponent(sf.storage_path)}`;

    const isImgHint =
      Boolean(sf.mime_type?.startsWith('image/')) ||
      /\.(png|jpe?g|webp|gif)$/i.test(sf.storage_path || sf.file_name || '');

    setPreview({ url: null, isImage: isImgHint, loading: true, error: null });

    (async () => {
      try {
        const token = await getIdToken();
        const res = await fetch(endpoint, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Nie udało się załadować oryginału dokumentu.');
        const blob = await res.blob();
        if (!active) return;
        const mime = blob.type || sf.mime_type || '';
        const isImg = mime.startsWith('image/') || isImgHint;
        objectUrl = URL.createObjectURL(blob);
        setPreview({ url: objectUrl, isImage: isImg, loading: false, error: null });
      } catch (err) {
        if (!active) return;
        setPreview({
          url: null,
          isImage: isImgHint,
          loading: false,
          error: err instanceof Error ? err.message : 'Błąd ładowania pliku.',
        });
      }
    })();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [doc, getIdToken]);

  if (!doc) return null;

  const badge = getDocTypeBadge(doc.docType);
  const isSigned = Boolean(doc.managerSignature?.is_signed);
  const hasOriginal = Boolean(doc.sourceFile?.storage_path || doc.sourceFile?.drive_file_id);
  const hasOpenDispute = doc.dispute?.status === 'OPEN';

  const handleSendManagerDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (trimmed.length < 2) return;
    await onDispute(doc, trimmed);
    setCommentText('');
    setShowCommentBox(false);
  };

  const handleSendBiuroReply = async (closeCase: boolean) => {
    const trimmed = commentText.trim();
    if (!trimmed && !closeCase) return;
    await onReplyDispute(doc, trimmed, closeCase);
    setCommentText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-white rounded-2xl w-full max-w-[1480px] h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Górny pasek modala */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.cls}`}>
              {badge.label}
            </span>
            <span className="font-mono text-base font-black truncate">{doc.docNumber}</span>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold">
              📍 {doc.siteName}
            </span>
            <span className="text-xs text-slate-400 hidden md:inline">
              {doc.vendorName} · {doc.date}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right font-mono hidden sm:block">
              <div className="text-sm font-black text-white">
                {doc.amountNet.toFixed(2)} zł{' '}
                <span className="text-[11px] font-normal text-slate-400">
                  {doc.docType === 'PARAGON' ? 'brutto' : 'netto'}
                </span>
              </div>
              {doc.amountGross !== null &&
                doc.amountGross !== undefined &&
                doc.docType !== 'PARAGON' && (
                  <div className="text-[11px] font-bold text-emerald-400">
                    {doc.amountGross.toFixed(2)} zł brutto
                  </div>
                )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-rose-600 text-white text-sm font-bold flex items-center justify-center cursor-pointer transition"
              title="Zamknij (ESC)"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Główny podział: LEWA (Przetworzony dokument + Czat + Decyzja) | PRAWA (Oryginał PDF / Zdjęcie) */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEWA POŁOWA */}
          <div className="lg:col-span-6 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200 overflow-hidden bg-white">
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Karty statusów */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Podpis Kierownika Budowy
                  </div>
                  {isSigned ? (
                    <div className="text-xs font-bold text-emerald-700">
                      ✓ {doc.autoSigned ? 'Podpisano automatycznie (wgrał kierownik)' : 'Potwierdził kierownik'}
                      {doc.managerSignature?.signed_by ? ` (${doc.managerSignature.signed_by})` : ''}
                    </div>
                  ) : (
                    <div className="text-xs font-bold text-rose-600">
                      ❌ Czeka na podpis kierownika
                    </div>
                  )}
                  {doc.uploadedBy && (
                    <div className="text-[11px] text-slate-600 pt-0.5">
                      Wgrał: <b>{doc.uploadedBy.name}</b> ({doc.uploadedBy.role})
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Weryfikacja Biura
                  </div>
                  {doc.biuroVerified ? (
                    <div className="text-xs font-bold text-emerald-700">
                      ✓ Zweryfikowało Biuro{doc.biuroVerifiedBy ? ` (${doc.biuroVerifiedBy})` : ''}
                    </div>
                  ) : doc.needsSchemaBuilding ? (
                    <div className="text-xs font-semibold text-amber-700">
                      🆕 Nowy wzór — Biuro zbuduje schemat i potwierdzi kwoty
                    </div>
                  ) : (
                    <div className="text-xs font-semibold text-amber-700">
                      ⏳ Czeka na weryfikację Biura (możesz już podpisać)
                    </div>
                  )}
                </div>
              </div>

              {/* Meldunek kierowcy */}
              {doc.driverReport?.text && (
                <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs space-y-1">
                  <div className="font-bold text-indigo-900">
                    🎙️ Meldunek kierowcy
                    {doc.driverReport.driverName ? ` (${doc.driverReport.driverName})` : ''}
                  </div>
                  <p className="text-indigo-950/90 leading-relaxed">{doc.driverReport.text}</p>
                </div>
              )}

              {/* Pozycje przetworzonego dokumentu */}
              <div className="space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Pozycje dokumentu ({doc.items.length})
                </div>
                {doc.items.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
                    Brak odczytanych pozycji — zweryfikuj na oryginale po prawej.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px] border-b border-slate-200">
                          <th className="p-2.5 w-8">#</th>
                          <th className="p-2.5">Pozycja</th>
                          <th className="p-2.5 text-right">Ilość</th>
                          <th className="p-2.5 text-right">Cena jedn.</th>
                          <th className="p-2.5 text-right">Netto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {doc.items.map((it, idx) => (
                          <tr key={`${doc.docId}-it-${idx}`}>
                            <td className="p-2.5 font-mono text-slate-400">{idx + 1}</td>
                            <td className="p-2.5 font-medium text-slate-800">{it.name}</td>
                            <td className="p-2.5 text-right font-mono text-slate-700 whitespace-nowrap">
                              {it.quantity !== undefined ? it.quantity : '—'} {it.unit || ''}
                            </td>
                            <td className="p-2.5 text-right font-mono text-slate-600 whitespace-nowrap">
                              {it.unitPriceNet !== null && it.unitPriceNet !== undefined
                                ? `${Number(it.unitPriceNet).toFixed(2)} zł`
                                : '—'}
                            </td>
                            <td className="p-2.5 text-right font-mono font-semibold text-slate-800 whitespace-nowrap">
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

              {/* Wątek wiadomości (Messenger Kierownik ↔ Biuro) */}
              {doc.dispute?.messages && doc.dispute.messages.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                      💬 Wątek wiadomości
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        hasOpenDispute
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {hasOpenDispute ? 'Sprawa otwarta' : 'Zamknięta'}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {doc.dispute.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-2.5 rounded-xl text-xs ${
                          m.author_role === 'BIURO'
                            ? 'bg-blue-50 border border-blue-200 text-slate-800 ml-5'
                            : 'bg-amber-50 border border-amber-200 text-slate-900 mr-5'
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

              {/* Formularz uwagi / odpowiedzi inline */}
              {showCommentBox && !isBiuroMode && (
                <form
                  onSubmit={handleSendManagerDispute}
                  className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 space-y-2.5"
                >
                  <div className="text-xs font-extrabold text-amber-950">
                    💬 Zgłoś uwagę / Odrzuć dokument (trafi od razu do Biura)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_REASONS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setCommentText(r)}
                        className="px-2.5 py-1 rounded-full bg-white hover:bg-amber-100 text-amber-950 text-[11px] font-semibold border border-amber-200 cursor-pointer"
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Wpisz krótką uwagę (np. „To nie na naszą budowę” / „Brakowało 5 szt.”)..."
                    className="w-full p-2.5 text-xs bg-white border border-amber-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCommentBox(false)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      Anuluj
                    </button>
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? '⏳ Wysyłanie...' : 'Wyślij uwagę do Biura'}
                    </button>
                  </div>
                </form>
              )}

              {isBiuroMode && hasOpenDispute && (
                <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2">
                  <div className="text-xs font-extrabold text-blue-950">
                    🏢 Odpowiedz kierownikowi
                  </div>
                  <textarea
                    rows={2}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Napisz odpowiedź do kierownika budowy..."
                    className="w-full p-2.5 text-xs bg-white border border-blue-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSendBiuroReply(false)}
                      className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      💬 Odpisz
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSendBiuroReply(true)}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      ✅ Odpisz i zamknij sprawę
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Potwierdzenie usunięcia WZ (inline modal React) */}
            {showDeleteConfirm && canDelete && onDelete && (
              <div className="p-4 bg-rose-50 border-t border-rose-200 space-y-2.5 shrink-0">
                <div className="text-xs font-extrabold text-rose-900">
                  🗑️ Czy na pewno trwale usunąć dokument {doc.docNumber}?
                </div>
                <p className="text-[11px] text-rose-800 leading-relaxed">
                  Operacja usunie ten rekord WZ z bazy, skasuje powiązaną miniaturkę ze Storage oraz wyśle sygnał usunięcia zdjęcia HD z telefonu kierowcy.
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setShowDeleteConfirm(false)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Anuluj
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onDelete(doc)}
                    className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {isBusy ? '⏳ Usuwanie...' : '🗑️ Tak, usuń trwale WZ'}
                  </button>
                </div>
              </div>
            )}

            {/* Dolny pasek akcji */}
            {(!isSigned && (canSign || !isBiuroMode)) || (canDelete && onDelete) ? (
              <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  {!isSigned && (canSign || !isBiuroMode) && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setShowCommentBox((v) => !v)}
                      className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-extrabold cursor-pointer transition disabled:opacity-50"
                    >
                      💬 Zgłoś uwagę / Odrzuć
                    </button>
                  )}
                  {canDelete && onDelete && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setShowDeleteConfirm((v) => !v)}
                      className="px-3.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 text-xs font-extrabold cursor-pointer transition disabled:opacity-50"
                    >
                      🗑️ Usuń WZ
                    </button>
                  )}
                </div>

                {!isSigned && (canSign || !isBiuroMode) && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onSign(doc)}
                    className="flex-1 min-w-[200px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-sm cursor-pointer transition disabled:opacity-50"
                  >
                    {isBusy ? '⏳ Zapisywanie podpisu...' : '✅ Potwierdzam (Podpisz)'}
                  </button>
                )}
              </div>
            ) : null}
          </div>

          {/* PRAWA POŁOWA: Oryginał dokumentu (Zdjęcie z kółkiem myszy / PDF) */}
          <div className="lg:col-span-6 flex flex-col bg-slate-100 overflow-hidden min-h-[360px]">
            <div className="px-4 py-2.5 bg-slate-800 text-slate-200 flex items-center justify-between gap-2 text-xs shrink-0">
              <span className="font-bold truncate">
                📎 Oryginał: {doc.sourceFile?.file_name || doc.docNumber}
              </span>
              {preview.url && (
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-[11px] font-semibold text-white shrink-0"
                >
                  Otwórz w nowej karcie ↗
                </a>
              )}
            </div>

            <div className="flex-1 overflow-hidden flex items-center justify-center p-2">
              {!hasOriginal ? (
                <div className="text-center p-8 text-slate-500 space-y-1.5">
                  <div className="text-4xl">📄</div>
                  <div className="text-xs font-bold text-slate-700">
                    Brak załączonego zdjęcia lub PDF
                  </div>
                </div>
              ) : preview.loading ? (
                <div className="text-xs font-semibold text-slate-500">
                  ⏳ Ładowanie oryginału...
                </div>
              ) : preview.error ? (
                <div className="text-xs font-bold text-rose-700 p-6 text-center">
                  ❌ {preview.error}
                </div>
              ) : preview.url ? (
                preview.isImage ? (
                  <ZoomableImage
                    src={preview.url}
                    alt={doc.sourceFile?.file_name || doc.docNumber}
                  />
                ) : (
                  <iframe
                    src={preview.url}
                    title={doc.sourceFile?.file_name || doc.docNumber}
                    className="w-full h-full border-0 rounded bg-white"
                  />
                )
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
