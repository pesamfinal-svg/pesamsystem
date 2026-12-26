'use client';

import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Download,
  Info,
  Loader2,
  MessageSquare,
  Printer,
  SearchCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { buildStandalonePrintableReportHtml } from '@/lib/fintable/executiveReportPrintHtml';
import { ExecutiveReportChatPanel } from './ExecutiveReportChatPanel';
import type {
  ExecutiveReportBlock,
  GeneratedExecutiveReport,
} from '@/lib/fintable/types';

interface ExecutiveReportRendererProps {
  report: GeneratedExecutiveReport;
  getAuthToken?: () => Promise<string | null>;
  onClose?: () => void;
  onReportUpdated?: (updated: GeneratedExecutiveReport) => void;
}

const CHART_PALETTE = [
  '#4f46e5',
  '#0d9488',
  '#7c3aed',
  '#d97706',
  '#2563eb',
  '#059669',
  '#dc2626',
  '#475569',
];

function fmtDateTime(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('pl-PL', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function fmtCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'number') {
    return val.toLocaleString('pl-PL', {
      minimumFractionDigits: Number.isInteger(val) ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }
  return String(val);
}

function renderBlock(block: ExecutiveReportBlock) {
  if (block.type === 'KPI_GRID') {
    return (
      <div key={block.id} className="space-y-2">
        {block.title && (
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
            {block.title}
          </h4>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {block.items.map((item, idx) => {
            const toneCls =
              item.tone === 'emerald'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : item.tone === 'rose'
                  ? 'border-rose-200 bg-rose-50 text-rose-950'
                  : item.tone === 'amber'
                    ? 'border-amber-200 bg-amber-50 text-amber-950'
                    : item.tone === 'indigo'
                      ? 'border-indigo-200 bg-indigo-50 text-indigo-950'
                      : 'border-slate-200 bg-slate-50 text-slate-900';
            return (
              <div key={idx} className={`rounded-xl border p-3 ${toneCls}`}>
                <div className="text-[10px] font-bold uppercase opacity-75">
                  {item.label}
                </div>
                <div className="text-sm font-black font-mono mt-0.5">{item.value}</div>
                {item.sublabel && (
                  <div className="text-[10px] opacity-75 mt-0.5">{item.sublabel}</div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (block.type === 'NARRATIVE') {
    return (
      <div
        key={block.id}
        className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
      >
        <h4 className="text-sm font-black text-slate-900">{block.title}</h4>
        <p className="text-xs text-slate-700 leading-relaxed">{block.summary}</p>
        {block.bullets && block.bullets.length > 0 && (
          <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700">
            {block.bullets.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
        )}
        {block.recommendation && (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-900">
            → Rekomendacja: {block.recommendation}
          </div>
        )}
      </div>
    );
  }

  if (block.type === 'CALLOUT_ALERT') {
    const cls =
      block.severity === 'CRITICAL'
        ? 'border-rose-300 bg-rose-50 text-rose-950'
        : block.severity === 'WARNING'
          ? 'border-amber-300 bg-amber-50 text-amber-950'
          : block.severity === 'SUCCESS'
            ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
            : 'border-sky-200 bg-sky-50 text-sky-950';
    const Icon =
      block.severity === 'CRITICAL'
        ? XCircle
        : block.severity === 'WARNING'
          ? AlertTriangle
          : block.severity === 'SUCCESS'
            ? CheckCircle2
            : Info;
    return (
      <div key={block.id} className={`rounded-xl border p-3.5 flex gap-2.5 ${cls}`}>
        <Icon className="h-4 w-4 shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs">
          <div className="font-black">{block.title}</div>
          <div className="leading-relaxed">{block.message}</div>
          {block.evidenceDocs && block.evidenceDocs.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {block.evidenceDocs.map((docNo) => (
                <span
                  key={docNo}
                  className="rounded bg-white/80 border border-current/20 px-1.5 py-0.5 font-mono text-[10px] font-bold"
                >
                  {docNo}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (block.type === 'CHECKLIST_AUDIT') {
    return (
      <div
        key={block.id}
        className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
      >
        <h4 className="text-sm font-black text-slate-900">{block.title}</h4>
        <div className="divide-y divide-slate-100">
          {block.items.map((item, idx) => {
            const badgeCls =
              item.status === 'PASS'
                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                : item.status === 'FAIL'
                  ? 'bg-rose-100 text-rose-800 border-rose-200'
                  : item.status === 'WARN'
                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200';
            const badgeTxt =
              item.status === 'PASS'
                ? '✓ OK'
                : item.status === 'FAIL'
                  ? '✗ BRAK / BŁĄD'
                  : item.status === 'WARN'
                    ? '⚠ UWAGA'
                    : 'ℹ INFO';
            return (
              <div key={idx} className="py-2 flex flex-wrap items-start justify-between gap-2 text-xs">
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="font-bold text-slate-900">{item.label}</div>
                  <div className="text-slate-600">{item.detail}</div>
                  {item.evidenceDocs && item.evidenceDocs.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {item.evidenceDocs.map((d) => (
                        <span
                          key={d}
                          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700"
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black shrink-0 ${badgeCls}`}>
                  {badgeTxt}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (block.type === 'BAR_CHART') {
    const hasSecondary = block.data.some((d) => typeof d.secondaryValue === 'number');
    return (
      <div
        key={block.id}
        className="rounded-xl border border-slate-200 bg-white p-4 space-y-2 min-w-0"
      >
        <div>
          <h4 className="text-sm font-black text-slate-900">{block.title}</h4>
          {block.subtitle && <p className="text-[11px] text-slate-500">{block.subtitle}</p>}
        </div>
        <div className="w-full min-w-0" style={{ height: 260 }}>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={block.data} margin={{ top: 10, right: 16, left: 4, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#475569' }}
                interval={0}
                tickFormatter={(v: string) => (v.length > 18 ? `${v.slice(0, 17)}…` : v)}
              />
              <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
              <Tooltip
                formatter={(val: unknown) =>
                  `${Number(val ?? 0).toLocaleString('pl-PL', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })} ${block.valueUnit || 'zł'}`
                }
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="value" name="Wartość netto" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              {hasSecondary && (
                <Bar
                  dataKey="secondaryValue"
                  name={block.data.find((d) => d.secondaryLabel)?.secondaryLabel || 'WZ netto'}
                  fill="#0d9488"
                  radius={[6, 6, 0, 0]}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  }

  if (block.type === 'PIE_CHART') {
    return (
      <div
        key={block.id}
        className="rounded-xl border border-slate-200 bg-white p-4 space-y-2 min-w-0"
      >
        <div>
          <h4 className="text-sm font-black text-slate-900">{block.title}</h4>
          {block.subtitle && <p className="text-[11px] text-slate-500">{block.subtitle}</p>}
        </div>
        <div className="w-full min-w-0" style={{ height: 260 }}>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={block.data}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                outerRadius={88}
                label={({ name, percent }) =>
                  `${String(name || '').slice(0, 16)} ${Math.round((percent || 0) * 100)}%`
                }
                labelLine={false}
              >
                {block.data.map((_, idx) => (
                  <Cell key={idx} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(val: unknown) =>
                  `${Number(val ?? 0).toLocaleString('pl-PL', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })} ${block.valueUnit || 'zł'}`
                }
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  }

  if (block.type === 'DATA_TABLE') {
    return (
      <div
        key={block.id}
        className="rounded-xl border border-slate-200 bg-white overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-slate-100">
          <h4 className="text-sm font-black text-slate-900">{block.title}</h4>
          {block.subtitle && <p className="text-[11px] text-slate-500">{block.subtitle}</p>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                {block.columns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-3 py-2 font-bold border-b border-slate-200 ${
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                    }`}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {block.rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/70">
                  {block.columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-3 py-2 text-slate-800 ${
                        col.align === 'right'
                          ? 'text-right font-mono'
                          : col.align === 'center'
                            ? 'text-center'
                            : 'text-left'
                      }`}
                    >
                      {fmtCell(row[col.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return null;
}

export type ReportViewTab = 'SUMMARY' | 'RULES' | 'DATA' | 'CHAT' | 'TRACE' | 'ALL';

export const ExecutiveReportRenderer: React.FC<ExecutiveReportRendererProps> = ({
  report,
  getAuthToken,
  onClose,
  onReportUpdated,
}) => {
  const [currentReport, setCurrentReport] = useState<GeneratedExecutiveReport>(report);
  const [activeTab, setActiveTab] = useState<ReportViewTab>('SUMMARY');
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [removingBlockId, setRemovingBlockId] = useState<string | null>(null);
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [savingComment, setSavingComment] = useState(false);

  useEffect(() => {
    setCurrentReport(report);
  }, [report]);

  const handleReportUpdated = (updated: GeneratedExecutiveReport) => {
    setCurrentReport(updated);
    onReportUpdated?.(updated);
  };

  const handleRemoveAddedBlock = async (blockId: string) => {
    if (removingBlockId) return;
    setRemovingBlockId(blockId);
    setPdfError(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch('/api/fintable/os/executive-report-chat', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          reportId: currentReport.id,
          operation: 'REMOVE_BLOCK',
          blockId,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        report?: GeneratedExecutiveReport;
      };
      if (!res.ok || !data.success || !data.report) {
        throw new Error(data.error || 'Nie udało się usunąć bloku z raportu.');
      }
      handleReportUpdated(data.report);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Błąd usuwania bloku.');
    } finally {
      setRemovingBlockId(null);
    }
  };

  const handleAddDirectorComment = async () => {
    const clean = commentText.trim();
    if (!clean || savingComment) return;
    setSavingComment(true);
    setPdfError(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const newBlock: ExecutiveReportBlock = {
        id: `chat_note_${Date.now().toString(36)}`,
        type: 'CALLOUT_ALERT',
        title: 'Komentarz / potwierdzenie do raportu',
        severity: 'SUCCESS',
        message: clean,
      };
      const res = await fetch('/api/fintable/os/executive-report-chat', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          reportId: currentReport.id,
          operation: 'ADD_BLOCK',
          block: newBlock,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        report?: GeneratedExecutiveReport;
      };
      if (!res.ok || !data.success || !data.report) {
        throw new Error(data.error || 'Nie udało się zapisać komentarza.');
      }
      setCommentText('');
      setCommentOpen(false);
      handleReportUpdated(data.report);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Błąd zapisu komentarza.');
    } finally {
      setSavingComment(false);
    }
  };

  const renderRemovableBlock = (block: ExecutiveReportBlock) => {
    const isAddedFromChat = String(block.id || '').startsWith('chat_');
    if (!isAddedFromChat) return renderBlock(block);
    return (
      <div key={block.id} className="relative group">
        <div className="mb-1 flex items-center justify-between gap-2 print:hidden">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 border border-purple-200 text-[10px] font-bold text-purple-800">
            Dopięte z czatu AI
          </span>
          <button
            type="button"
            disabled={removingBlockId === block.id}
            onClick={() => void handleRemoveAddedBlock(block.id)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-[10px] font-bold cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3 h-3" />
            Usuń z raportu
          </button>
        </div>
        {renderBlock(block)}
      </div>
    );
  };

  const summaryBlocks = currentReport.blocks.filter(
    (b) => b.type === 'KPI_GRID' || b.type === 'CALLOUT_ALERT' || b.type === 'NARRATIVE'
  );
  const rulesBlocks = currentReport.blocks.filter(
    (b) => b.type === 'CHECKLIST_AUDIT' || b.type === 'CALLOUT_ALERT'
  );
  const dataBlocks = currentReport.blocks.filter(
    (b) => b.type === 'DATA_TABLE' || b.type === 'BAR_CHART' || b.type === 'PIE_CHART'
  );
  const traceSteps = currentReport.agentTrace ?? [];
  const chatCount = currentReport.chatHistory?.length ?? 0;

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    setPdfError(null);
    try {
      const token = getAuthToken ? await getAuthToken() : null;
      const res = await fetch('/api/fintable/os/report-agent/pdf', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ report: currentReport }),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errJson?.error || 'Nie udało się wygenerować pliku PDF.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const slug = (currentReport.siteNames?.[0] || 'budowy')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_');
      a.download = `Raport_PESAM_${slug}_${currentReport.monthKey || 'okres'}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Błąd pobierania PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleCleanPrint = () => {
    const html = buildStandalonePrintableReportHtml(currentReport);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
      }, 2000);
    }, 250);
  };

  return (
    <div className="rounded-2xl border-2 border-indigo-300 bg-slate-50 overflow-hidden shadow-lg print:shadow-none print:border-slate-300">
      {/* Nagłówek */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 text-white px-5 py-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-500/30 border border-purple-400/40 text-[10px] font-bold uppercase tracking-wider text-purple-100">
            <Bot className="h-3 w-3" /> Agent Raportowiec · {report.modelUsed}
          </div>
          <h3 className="text-base font-black mt-1.5">{report.title}</h3>
          <p className="text-xs text-slate-300 mt-0.5">
            {report.subtitle || `Okres: ${report.monthKey || '—'}`} · Wygenerowano:{' '}
            {fmtDateTime(report.generatedAtIso)}
            {report.schemaName ? ` · Schemat: ${report.schemaName}` : ''}
          </p>
          {report.adHocPrompt && (
            <details className="mt-2 rounded-lg bg-white/10 border border-white/15 px-2.5 py-1 text-[11px] text-amber-100 max-w-2xl">
              <summary className="cursor-pointer font-semibold select-none">
                Polecenie i zakres analizy AI
              </summary>
              <div className="mt-1 text-amber-200/95 leading-relaxed">
                „{report.adHocPrompt}”
              </div>
            </details>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => setActiveTab('CHAT')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black cursor-pointer transition ${
              activeTab === 'CHAT'
                ? 'bg-purple-500 text-white ring-2 ring-purple-300/60'
                : 'bg-purple-600/90 hover:bg-purple-500 text-white'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Zapytaj AI{chatCount > 0 ? ` (${chatCount})` : ''}</span>
          </button>
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-black text-white cursor-pointer disabled:opacity-50"
          >
            {downloadingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>{downloadingPdf ? 'Generuję PDF...' : 'Pobierz PDF'}</span>
          </button>
          <button
            type="button"
            onClick={handleCleanPrint}
            className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Drukuj czysty A4</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {pdfError && (
        <div className="mx-4 mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
          ❌ {pdfError}
        </div>
      )}

      {/* Section tabs (print always renders full report via PDF/print HTML) */}
      <div className="px-4 pt-3 pb-2 bg-white border-b border-slate-200 flex flex-wrap items-center gap-1 print:hidden">
        {(
          [
            { id: 'SUMMARY', label: 'Podsumowanie', count: summaryBlocks.length },
            { id: 'RULES', label: 'Reguły i Audyt', count: rulesBlocks.length },
            { id: 'DATA', label: 'Dane i Wykresy', count: dataBlocks.length },
            { id: 'CHAT', label: 'Czat i dowody', count: chatCount },
            { id: 'TRACE', label: 'Ślad audytu', count: traceSteps.length },
            { id: 'ALL', label: 'Pełny widok', count: currentReport.blocks.length },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                active
                  ? 'bg-indigo-700 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 rounded-full text-[10px] font-mono ${
                  active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setCommentOpen((v) => !v)}
          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-[11px] font-bold cursor-pointer"
        >
          + Dodaj komentarz
        </button>
      </div>

      {commentOpen && (
        <div className="px-4 py-3 bg-emerald-50/70 border-b border-emerald-200 flex flex-wrap items-center gap-2 print:hidden">
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Np. Potwierdzam wykonanie etapu I (500 m²) mimo braku skanu protokołu…"
            className="flex-1 min-w-[240px] rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            type="button"
            disabled={savingComment || !commentText.trim()}
            onClick={() => void handleAddDirectorComment()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            {savingComment ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            Zapisz w raporcie
          </button>
          <button
            type="button"
            onClick={() => setCommentOpen(false)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
          >
            Anuluj
          </button>
        </div>
      )}

      {/* Bloki wizualne wg zakładki */}
      <div className="p-4 space-y-4">
        {activeTab === 'SUMMARY' &&
          (summaryBlocks.length > 0 ? (
            summaryBlocks.map((block) => renderRemovableBlock(block))
          ) : (
            currentReport.blocks.map((block) => renderRemovableBlock(block))
          ))}

        {activeTab === 'RULES' &&
          (rulesBlocks.length > 0 ? (
            rulesBlocks.map((block) => renderRemovableBlock(block))
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
              Brak alertów i list kontrolnych reguł w tym raporcie.
            </div>
          ))}

        {activeTab === 'DATA' &&
          (dataBlocks.length > 0 ? (
            dataBlocks.map((block) => renderRemovableBlock(block))
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
              Brak tabel i wykresów w tym raporcie.
            </div>
          ))}

        {activeTab === 'CHAT' && (
          <ExecutiveReportChatPanel
            report={currentReport}
            getAuthToken={getAuthToken}
            onReportUpdated={handleReportUpdated}
            onJumpToFullReport={() => setActiveTab('ALL')}
          />
        )}

        {activeTab === 'ALL' && currentReport.blocks.map((block) => renderRemovableBlock(block))}

        {(activeTab === 'TRACE' || activeTab === 'ALL') &&
          (traceSteps.length > 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden print:hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <SearchCheck className="h-4 w-4 text-indigo-600" />
                Ślad audytu narzędzi i Pobieracza ({traceSteps.length} kroków)
              </div>
              <div className="divide-y divide-slate-100">
                {traceSteps.map((step, i) => (
                  <div
                    key={i}
                    className="px-4 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono font-bold text-indigo-700 mr-1.5">
                        [{step.tool}]
                      </span>
                      <span className="font-bold text-slate-800">{step.title}</span>
                      <div className="text-slate-600 mt-0.5">{step.detail}</div>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500 shrink-0">
                      {step.durationMs} ms · {step.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : activeTab === 'TRACE' ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
              Brak zapisanego śladu audytu dla tego raportu.
            </div>
          ) : null)}
      </div>
    </div>
  );
};
