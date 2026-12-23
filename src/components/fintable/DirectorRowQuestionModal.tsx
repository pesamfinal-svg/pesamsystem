'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  MessageSquare,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import type { DirectorSheetRow } from '@/lib/fintable/directorMacroEngine';
import type { OsMessengerMessage, PesamOsUserSummary } from '@/lib/fintable/types';

interface DirectorRowQuestionModalProps {
  row: DirectorSheetRow | null;
  currentUserUid: string;
  messages: OsMessengerMessage[];
  users: PesamOsUserSummary[];
  getAuthToken: () => Promise<string | null>;
  onMessageSent: (msg: OsMessengerMessage) => void;
  onClose: () => void;
}

function fmtDateTime(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('pl-PL', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function fmtPln(val: number): string {
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

export function DirectorRowQuestionModal({
  row,
  currentUserUid,
  messages,
  users,
  getAuthToken,
  onMessageSent,
  onClose,
}: DirectorRowQuestionModalProps) {
  const [recipientUid, setRecipientUid] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendPush, setSendPush] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sentOk, setSentOk] = useState(false);

  const rowLineId = row ? `${row.sourceId}::${row.lineId}` : '';

  const threadMessages = useMemo(() => {
    if (!row) return [];
    const targetIds = new Set([rowLineId, row.lineId]);
    return messages
      .filter((m) => {
        const lid = m.context?.settlementLineId;
        if (!lid) return false;
        if (targetIds.has(lid)) {
          if (lid === row.lineId && m.context?.settlementReportId && m.context.settlementReportId !== row.sourceId) {
            return false;
          }
          return true;
        }
        return false;
      })
      .sort((a, b) => String(a.createdAtIso || '').localeCompare(String(b.createdAtIso || '')));
  }, [row, rowLineId, messages]);

  const sortedUsers = useMemo(() => {
    if (!row) return users;
    const siteLower = row.effectiveSiteName.toLowerCase();
    return [...users]
      .filter((u) => u.uid !== currentUserUid)
      .sort((a, b) => {
        const aManages = (a.managedSiteNames ?? []).some((s) => s.toLowerCase() === siteLower);
        const bManages = (b.managedSiteNames ?? []).some((s) => s.toLowerCase() === siteLower);
        if (aManages !== bManages) return aManages ? -1 : 1;
        const aBiuro = a.operatorRole === 'BIURO';
        const bBiuro = b.operatorRole === 'BIURO';
        if (aBiuro !== bBiuro) return aBiuro ? -1 : 1;
        return a.displayName.localeCompare(b.displayName, 'pl');
      });
  }, [users, row, currentUserUid]);

  useEffect(() => {
    if (!row) return;
    setSentOk(false);
    setError(null);
    const lastOther = [...threadMessages]
      .reverse()
      .find((m) => m.senderUid !== currentUserUid);
    if (lastOther) {
      setRecipientUid(lastOther.senderUid);
    } else if (sortedUsers.length > 0) {
      setRecipientUid(sortedUsers[0].uid);
    }
    setText(
      threadMessages.length === 0
        ? `Proszę o wyjaśnienie pozycji „${row.productName}” (${row.invoiceNumber}, ${fmtPln(row.fvNet)} netto, budowa ${row.effectiveSiteName}): `
        : ''
    );
  }, [row?.rowKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!row) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [row, onClose]);

  if (!row) return null;

  const selectedUser = sortedUsers.find((u) => u.uid === recipientUid);
  const lastMsg = threadMessages[threadMessages.length - 1];

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientUid || !text.trim()) return;
    setSending(true);
    setError(null);
    setSentOk(false);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/messenger', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'SEND_MESSAGE',
          recipientUid,
          recipientName: selectedUser?.displayName || 'Odbiorca',
          recipientRole: selectedUser?.roleName || 'Pracownik',
          kind: 'DOC_QUESTION',
          category: 'QTY_ITEMS_CHECK',
          text: text.trim(),
          sendPush,
          linkToKnowledge: true,
          ...(lastMsg ? { replyToMessageId: lastMsg.id } : {}),
          context: {
            siteName: row.effectiveSiteName,
            documentId: row.documentId,
            documentNumber: row.invoiceNumber,
            documentType: row.sourceType === 'FV_WZ' ? 'FAKTURA_VAT' : 'FAKTURA_BEZ_WZ',
            settlementReportId: row.sourceId,
            settlementLineId: rowLineId,
            lineQuestionId: lastMsg?.context?.lineQuestionId || lastMsg?.id || `lq_${row.sourceId}_${row.lineId}`,
            productName: row.productName,
          },
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: OsMessengerMessage;
        error?: string;
      };
      if (!res.ok || !json.success || !json.message) {
        setError(json.error || 'Nie udało się wysłać pytania.');
      } else {
        onMessageSent(json.message);
        setText('');
        setSentOk(true);
      }
    } catch {
      setError('Błąd połączenia z Messengerem PESAM.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-2xl max-h-[88vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden text-xs">
        <header className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5 font-black text-sm text-slate-900">
              <MessageSquare className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="truncate">Pytanie i historia rozmowy o pozycji</span>
            </div>
            <div className="text-[11px] text-slate-600 truncate">
              <strong className="text-slate-900">{row.productName}</strong> ·{' '}
              <span className="font-mono">{row.invoiceNumber}</span> ·{' '}
              <span className="font-mono font-bold">{fmtPln(row.fvNet)} netto</span> ·{' '}
              <span>{row.effectiveSiteName}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Conversation history pinned to this spreadsheet row */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50/50 min-h-[180px]">
          {threadMessages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-500">
              Brak pytań do tej pozycji. Wyślij wiadomość poniżej — trafi na Messenger odbiorcy
              (oraz jako powiadomienie Push), a odpowiedź pojawi się na stałe przy tym wierszu.
            </div>
          ) : (
            threadMessages.map((m) => {
              const mine = m.senderUid === currentUserUid;
              return (
                <div
                  key={m.id}
                  className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 border space-y-1 ${
                      mine
                        ? 'bg-indigo-600 text-white border-indigo-700'
                        : 'bg-white text-slate-900 border-slate-200'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between gap-3 text-[10px] font-bold ${
                        mine ? 'text-indigo-100' : 'text-slate-500'
                      }`}
                    >
                      <span>
                        {m.senderName} ({m.senderRole})
                      </span>
                      <span className="font-mono">{fmtDateTime(m.createdAtIso)}</span>
                    </div>
                    <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Compose form */}
        <form onSubmit={(e) => void handleSend(e)} className="border-t border-slate-200 bg-white p-3.5 space-y-2.5">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-rose-800">
              {error}
            </div>
          )}
          {sentOk && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-900 flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Wiadomość wysłana na Messenger i przypięta do tej pozycji.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5" />
              Odbiorca:
            </label>
            <select
              value={recipientUid}
              onChange={(e) => setRecipientUid(e.target.value)}
              className="flex-1 min-w-[220px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
            >
              {sortedUsers.map((u) => {
                const isMgr = (u.managedSiteNames ?? []).some(
                  (s) => s.toLowerCase() === row.effectiveSiteName.toLowerCase()
                );
                return (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} — {u.roleName}
                    {isMgr ? ' ★ (Kierownik tej budowy)' : ''}
                  </option>
                );
              })}
            </select>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={sendPush}
                onChange={(e) => setSendPush(e.target.checked)}
              />
              Push FCM
            </label>
          </div>

          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Wpisz pytanie do Kierownika lub Biura dotyczące tej pozycji…"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
            >
              Zamknij
            </button>
            <button
              type="submit"
              disabled={sending || !recipientUid || !text.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white font-bold cursor-pointer"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Wyślij pytanie
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
