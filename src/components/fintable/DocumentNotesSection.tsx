'use client';

import React from 'react';
import { MessageSquare } from 'lucide-react';
import type { DocumentMessengerNote, IncomingDocumentRecord } from '@/lib/fintable/types';

interface DocumentNotesSectionProps {
  record: IncomingDocumentRecord;
  compact?: boolean;
}

function getNotes(record: IncomingDocumentRecord): DocumentMessengerNote[] {
  return Array.isArray(record.notatkiKomunikatora) ? record.notatkiKomunikatora : [];
}

/**
 * Kompaktowy licznik wiadomości/wyjaśnień na liście dokumentów (z ostatnim wpisem w dymku).
 */
export function DocumentNotesBadge({ record }: { record: IncomingDocumentRecord }) {
  const notes = getNotes(record);
  if (notes.length === 0) return null;
  const latest = notes[0];
  const tooltip = latest
    ? `${notes.length} wiad. · Ostatnia (${latest.from}): ${latest.text}`
    : `${notes.length} wiad.`;

  return (
    <span
      title={tooltip}
      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold shrink-0"
    >
      <MessageSquare className="w-2.5 h-2.5" />
      {notes.length}
    </span>
  );
}

/**
 * Wspólna sekcja historii konwersacji i wyjaśnień przypiętych do dokumentu (Biuro, Kierownik, Dyrektor, Szef).
 */
export function DocumentNotesSection({ record, compact = false }: DocumentNotesSectionProps) {
  const notes = getNotes(record);
  if (notes.length === 0) return null;

  return (
    <div
      className={`rounded-xl border border-indigo-200 bg-indigo-50/40 ${
        compact ? 'px-3 py-2 space-y-1.5' : 'p-3 space-y-2'
      }`}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-indigo-950">
        <MessageSquare className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
        <span>Konwersacja i wyjaśnienia ({notes.length})</span>
      </div>
      <div className={`space-y-1.5 ${compact ? 'max-h-24' : 'max-h-48'} overflow-y-auto pr-0.5`}>
        {notes.map((n) => (
          <div
            key={n.id}
            className="rounded-lg border border-indigo-100 bg-white px-2.5 py-1.5 text-[11px] leading-snug"
          >
            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
              <span className="font-bold text-slate-800 truncate">
                {n.from}
                {n.to ? ` → ${n.to}` : ''}
              </span>
              {n.createdAtIso && (
                <span className="font-mono shrink-0">
                  {n.createdAtIso.slice(0, 16).replace('T', ' ')}
                </span>
              )}
            </div>
            <div className="text-slate-700 mt-0.5 whitespace-pre-wrap break-words">{n.text}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
