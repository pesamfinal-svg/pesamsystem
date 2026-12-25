'use client';
import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  LayoutGrid,
  PinOff,
} from 'lucide-react';
import { fmtMoney } from '@/lib/fintable/mathEngine';
import { executeWorkspaceFunction } from '@/lib/fintable/workspaceFunctions';
import type {
  ConstructionSite,
  IncomingDocumentRecord,
  OperatorProfile,
  WorkspaceFunction,
} from '@/lib/fintable/types';
import type { OriginalPreviewRequest } from './OriginalDocumentModal';

interface UserWidgetCockpitProps {
  activeOperator: OperatorProfile;
  pinnedFunctions: WorkspaceFunction[];
  records: IncomingDocumentRecord[];
  sites: ConstructionSite[];
  onUnpinWidget: (fn: WorkspaceFunction) => void;
  onInspectWidget: (fn: WorkspaceFunction) => void;
  onOpenOriginal: (req: OriginalPreviewRequest) => void;
  onUpdateApproval: (
    documentId: string,
    status: 'PODPISANY_RECZNIE' | 'ZAKWESTIONOWANY'
  ) => void;
}

export const UserWidgetCockpit: React.FC<UserWidgetCockpitProps> = ({
  activeOperator,
  pinnedFunctions,
  records,
  sites,
  onUnpinWidget,
  onInspectWidget,
  onOpenOriginal,
  onUpdateApproval,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const widgetRuns = useMemo(
    () =>
      pinnedFunctions.map((fn) => ({
        fn,
        result: executeWorkspaceFunction(fn, records, sites),
      })),
    [pinnedFunctions, records, sites]
  );

  if (pinnedFunctions.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={`Pulpit widgetów użytkownika ${activeOperator.name}`}
      className="space-y-2"
    >
      {/* Crisp cockpit header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-slate-600">
          <LayoutGrid className="h-3.5 w-3.5 text-blue-700 shrink-0" />
          <span className="font-semibold text-slate-900">
            Pulpit: {activeOperator.name}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>{activeOperator.role}</span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="tabular-nums">
            {pinnedFunctions.length}{' '}
            {pinnedFunctions.length === 1
              ? 'widget'
              : pinnedFunctions.length < 5
                ? 'widgety'
                : 'widgetów'}
          </span>
          <span className="hidden lg:inline text-slate-400">
            — zmień osobę w polu „Wprowadza”, aby zobaczyć widok innego użytkownika
          </span>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
        >
          {collapsed ? (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Rozwiń widgety
            </>
          ) : (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Zwiń
            </>
          )}
        </button>
      </div>

      {!collapsed && (
        <div
          className={`grid grid-cols-1 gap-3 ${
            widgetRuns.length === 1
              ? 'md:grid-cols-1'
              : widgetRuns.length === 2
                ? 'md:grid-cols-2'
                : 'md:grid-cols-2 xl:grid-cols-3'
          }`}
        >
          {widgetRuns.map(({ fn, result }) => {
            const count =
              result.items?.length ??
              result.documents?.length ??
              result.summaryRows?.length ??
              0;

            return (
              <div
                key={fn.id}
                className="bg-white border border-slate-200 rounded-lg flex flex-col overflow-hidden"
              >
                {/* Widget Header */}
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <h3 className="text-xs font-semibold text-slate-900 truncate">
                      {fn.name}
                    </h3>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>{count} poz.</span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-semibold text-blue-700">
                        {fmtMoney(result.totalGross)} PLN
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onInspectWidget(fn)}
                      className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      title="Otwórz pełny wynik w Centrum Poleceń"
                    >
                      Pełny widok
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUnpinWidget(fn)}
                      className="rounded border border-slate-200 bg-white p-1 text-slate-400 hover:text-slate-800"
                      title="Odepnij widget z tego pulpitu"
                    >
                      <PinOff className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Live Compact Body */}
                <div className="flex-1 divide-y divide-slate-100 text-xs">
                  {count === 0 ? (
                    <div className="px-3.5 py-4 text-[11px] text-slate-400">
                      Brak pasujących danych w bazie dokumentów.
                    </div>
                  ) : result.items ? (
                    result.items.slice(0, 4).map((hit) => (
                      <div
                        key={`${hit.documentId}_${hit.lineLp}`}
                        className="flex items-center justify-between gap-2 px-3.5 py-2 hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-900">
                            {hit.productName}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">
                            {hit.documentNumber} · {hit.siteLabel}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono tabular-nums font-semibold text-slate-800">
                            {hit.grossValue !== null ? `${fmtMoney(hit.grossValue)} zł` : '—'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenOriginal({
                                documentId: hit.documentId,
                                documentNumber: hit.documentNumber,
                                supplierName: hit.supplierName,
                                highlightLabel: hit.productName,
                                highlightBbox: hit.bbox,
                                initialLoupeOpen: true,
                              })
                            }
                            className="rounded border border-slate-200 p-1 text-slate-500 hover:text-slate-900"
                            title="Otwórz skan"
                          >
                            <Eye className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))
                  ) : result.documents ? (
                    result.documents.slice(0, 4).map((doc) => {
                      const st = doc.obiegPodpisow?.status;
                      const isSigned =
                        st === 'PODPISANY_AUTOMATYCZNIE' ||
                        st === 'PODPISANY_RECZNIE' ||
                        st === 'NIE_WYMAGA_PODPISU';
                      return (
                        <div
                          key={doc.meta.documentId}
                          className="flex items-center justify-between gap-2 px-3.5 py-2 hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-900">
                              {doc.dokument.numer}{' '}
                              <span className="font-normal text-slate-400">
                                · {doc.dokument.typ}
                              </span>
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              {doc.dostawca.nazwa}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-mono tabular-nums font-semibold text-slate-800">
                              {fmtMoney(doc.podsumowanie.razemBrutto ?? 0)} zł
                            </span>
                            {!isSigned && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateApproval(doc.meta.documentId, 'PODPISANY_RECZNIE')
                                }
                                className="rounded border border-emerald-300 bg-emerald-50 p-1 text-emerald-700 hover:bg-emerald-100"
                                title="Podpisz dokument"
                              >
                                <Check className="h-3 w-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onOpenOriginal({
                                  documentId: doc.meta.documentId,
                                  documentNumber: doc.dokument.numer,
                                  supplierName: doc.dostawca.nazwa,
                                  supplierNip: doc.dostawca.nip,
                                  templateId: doc.meta.templateId,
                                  initialLoupeOpen: true,
                                })
                              }
                              className="rounded border border-slate-200 p-1 text-slate-500 hover:text-slate-900"
                              title="Otwórz skan"
                            >
                              <Eye className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : result.summaryRows ? (
                    result.summaryRows.slice(0, 4).map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between gap-2 px-3.5 py-2 hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-900">{row.label}</div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {row.docCount} dok.
                            {row.unsignedCount > 0
                              ? ` · bez podpisu: ${row.unsignedCount}`
                              : ''}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono tabular-nums font-semibold text-slate-900">
                          {fmtMoney(row.totalGross)} zł
                        </span>
                      </div>
                    ))
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
