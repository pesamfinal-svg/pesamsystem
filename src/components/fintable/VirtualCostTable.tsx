'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Big from 'big.js';
import { Calculator, CheckCircle2, Info, Lock, Plus, Send, Trash2, X } from 'lucide-react';
import { materializeVirtualLineFields } from '@/lib/fintable/formulaEvaluator';
import { fmtMoney, parsePolishNumber, parseVatRate } from '@/lib/fintable/mathEngine';
import { buildOrderedTableColumns, type VirtualTableColumnDef } from '@/lib/fintable/tableColumns';
import type {
  ContractorTemplate,
  ExtractedFinancialDocument,
  FinancialLineItem,
  IncomingDocumentRecord,
  MathVerificationReport,
  OperatorProfile,
} from '@/lib/fintable/types';

interface VirtualCostTableProps {
  document: ExtractedFinancialDocument;
  template?: ContractorTemplate | null;
  mathReport?: MathVerificationReport | null;
  selectedLineNo?: number | null;
  onSelectLine?: (lineNo: number | null) => void;
  onUpdateDocument: (updated: ExtractedFinancialDocument) => void;
  canEditAmounts?: boolean;
  canApproveCorrections?: boolean;
  canSendToAccountingReview?: boolean;
  activeOperator?: OperatorProfile;
  activeRecord?: IncomingDocumentRecord | null;
  hasPendingEdits?: boolean;
  onSendToAccountingReview?: (reason: string) => void;
  onSaveAndApproveCorrection?: (note?: string) => void;
}

function round2Big(n: Big): number {
  return Number(n.round(2, Big.roundHalfUp).toFixed(2));
}

function recalculateLineWithBig(
  line: FinancialLineItem,
  mode: ExtractedFinancialDocument['mathMode'],
  changedField?: keyof FinancialLineItem
): FinancialLineItem {
  if (mode === 'QUANTITY_ONLY') return line;

  const qty = new Big(line.quantity || 0);
  const discMult = new Big(1).minus(new Big(line.discountPercent ?? 0).div(100));
  const vatDec = new Big(line.vatRateDecimal ?? 0);

  if (changedField === 'vatValue' && line.netValue !== undefined && line.vatValue !== undefined) {
    return {
      ...line,
      grossValue: round2Big(new Big(line.netValue).plus(line.vatValue)),
    };
  }
  if (changedField === 'netValue' && line.netValue !== undefined) {
    const net = new Big(line.netValue);
    const vat =
      line.vatValue !== undefined
        ? net.times(vatDec).round(2, Big.roundHalfUp)
        : net.times(vatDec).round(2, Big.roundHalfUp);
    return {
      ...line,
      ...(line.vatValue !== undefined ? { vatValue: round2Big(vat) } : {}),
      ...(line.grossValue !== undefined ? { grossValue: round2Big(net.plus(vat)) } : {}),
    };
  }
  if (changedField === 'grossValue' && line.grossValue !== undefined) {
    const gross = new Big(line.grossValue);
    const net = gross.div(new Big(1).plus(vatDec)).round(2, Big.roundHalfUp);
    const vat = gross.minus(net);
    return {
      ...line,
      ...(line.netValue !== undefined || mode === 'BRUTTO_DRIVEN' ? { netValue: round2Big(net) } : {}),
      ...(line.vatValue !== undefined ? { vatValue: round2Big(vat) } : {}),
    };
  }
  if (changedField === 'unitGrossPrice' && mode === 'NETTO_DRIVEN') {
    const unitGross = new Big(line.unitGrossPrice ?? 0);
    const gross = qty.times(unitGross).times(discMult).round(2, Big.roundHalfUp);
    const net = new Big(line.netValue ?? 0);
    const vat = gross.minus(net);
    return {
      ...line,
      ...(line.grossValue !== undefined ? { grossValue: round2Big(gross) } : {}),
      ...(line.vatValue !== undefined ? { vatValue: round2Big(vat) } : {}),
    };
  }

  if (mode === 'BRUTTO_DRIVEN') {
    const unitGross = new Big(line.unitGrossPrice ?? 0);
    const gross = qty.times(unitGross).times(discMult).round(2, Big.roundHalfUp);
    const net = gross.div(new Big(1).plus(vatDec)).round(2, Big.roundHalfUp);
    const vat = gross.minus(net);
    return {
      ...line,
      grossValue: round2Big(gross),
      ...(line.netValue !== undefined ? { netValue: round2Big(net) } : {}),
      ...(line.vatValue !== undefined ? { vatValue: round2Big(vat) } : {}),
    };
  }

  // NETTO_DRIVEN
  const unitNet = new Big(line.unitNetPrice ?? 0);
  const net = qty.times(unitNet).times(discMult).round(2, Big.roundHalfUp);
  const nextUnitGross =
    line.unitGrossPrice !== undefined
      ? round2Big(unitNet.times(new Big(1).plus(vatDec)))
      : undefined;
  const gross =
    nextUnitGross !== undefined && line.grossValue !== undefined
      ? qty.times(nextUnitGross).times(discMult).round(2, Big.roundHalfUp)
      : net.plus(net.times(vatDec).round(2, Big.roundHalfUp));
  const vat =
    nextUnitGross !== undefined && line.grossValue !== undefined
      ? gross.minus(net)
      : net.times(vatDec).round(2, Big.roundHalfUp);

  return {
    ...line,
    netValue: round2Big(net),
    ...(nextUnitGross !== undefined ? { unitGrossPrice: nextUnitGross } : {}),
    ...(line.vatValue !== undefined ? { vatValue: round2Big(vat) } : {}),
    ...(line.grossValue !== undefined ? { grossValue: round2Big(gross) } : {}),
  };
}

function recalculateSummaryFromLines(
  lines: FinancialLineItem[],
  doc: ExtractedFinancialDocument
): ExtractedFinancialDocument['summary'] {
  if (doc.mathMode === 'QUANTITY_ONLY') return doc.summary;
  let sumNet = new Big(0);
  let sumVat = new Big(0);
  let sumGross = new Big(0);
  const bucketMap = new Map<
    string,
    { vatRateLabel: string; vatRateDecimal: number; net: Big; vat: Big; gross: Big }
  >();

  for (const l of lines) {
    const net = new Big(l.netValue ?? 0);
    const vat =
      l.vatValue !== undefined
        ? new Big(l.vatValue)
        : net.times(l.vatRateDecimal ?? 0).round(2, Big.roundHalfUp);
    const gross = l.grossValue !== undefined ? new Big(l.grossValue) : net.plus(vat);
    sumNet = sumNet.plus(net);
    sumVat = sumVat.plus(vat);
    sumGross = sumGross.plus(gross);

    const rateLabel = l.vatRateLabel || `${Math.round((l.vatRateDecimal ?? 0) * 100)}%`;
    const rateDec = l.vatRateDecimal ?? 0;
    const prev = bucketMap.get(rateLabel) ?? {
      vatRateLabel: rateLabel,
      vatRateDecimal: rateDec,
      net: new Big(0),
      vat: new Big(0),
      gross: new Big(0),
    };
    bucketMap.set(rateLabel, {
      vatRateLabel: rateLabel,
      vatRateDecimal: rateDec,
      net: prev.net.plus(net),
      vat: prev.vat.plus(vat),
      gross: prev.gross.plus(gross),
    });
  }

  const nextVatBuckets =
    doc.summary.vatBuckets.length > 0
      ? Array.from(bucketMap.values()).map((b) => {
          const bNet = b.net.round(2, Big.roundHalfUp);
          const bVat =
            doc.vatAggregationMode === 'PER_BUCKET'
              ? bNet.times(b.vatRateDecimal).round(2, Big.roundHalfUp)
              : b.vat.round(2, Big.roundHalfUp);
          const bGross =
            doc.vatAggregationMode === 'PER_BUCKET'
              ? bNet.plus(bVat).round(2, Big.roundHalfUp)
              : b.gross.round(2, Big.roundHalfUp);
          return {
            vatRateLabel: b.vatRateLabel,
            vatRateDecimal: b.vatRateDecimal,
            netTotal: round2Big(bNet),
            vatTotal: round2Big(bVat),
            grossTotal: round2Big(bGross),
          };
        })
      : doc.summary.vatBuckets;

  return {
    ...doc.summary,
    totalNet: round2Big(sumNet),
    totalVat: round2Big(sumVat),
    totalGross: round2Big(sumGross),
    vatBuckets: nextVatBuckets,
  };
}

export function VirtualCostTable({
  document,
  template,
  mathReport,
  selectedLineNo,
  onSelectLine,
  onUpdateDocument,
  canEditAmounts = true,
  canApproveCorrections = true,
  canSendToAccountingReview = true,
  activeOperator,
  activeRecord = null,
  hasPendingEdits = false,
  onSendToAccountingReview,
  onSaveAndApproveCorrection,
}: VirtualCostTableProps) {
  const [autoRecalc, setAutoRecalc] = useState(true);
  const [showSendCorrectionBox, setShowSendCorrectionBox] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');
  const [approvalNote, setApprovalNote] = useState('');
  const [openVirtualInfo, setOpenVirtualInfo] = useState<{
    col: VirtualTableColumnDef;
    top: number;
    left: number;
  } | null>(null);
  const tableWrapperRef = useRef<HTMLElement>(null);

  const isBruttoDriven = document.mathMode === 'BRUTTO_DRIVEN';
  const isQuantityOnly = document.mathMode === 'QUANTITY_ONLY';

  const columns = useMemo(
    () => buildOrderedTableColumns(document, template),
    [document, template]
  );

  const firstVirtualIdx = columns.findIndex((c) => c.isVirtual);

  // Close virtual column popover when clicking outside or resizing
  useEffect(() => {
    if (!openVirtualInfo) return;
    const handleDocMouseDown = (e: MouseEvent) => {
      if (tableWrapperRef.current && !tableWrapperRef.current.contains(e.target as Node)) {
        setOpenVirtualInfo(null);
      }
    };
    window.document.addEventListener('mousedown', handleDocMouseDown);
    return () => window.document.removeEventListener('mousedown', handleDocMouseDown);
  }, [openVirtualInfo]);

  const handleToggleVirtualPopover = (
    col: VirtualTableColumnDef,
    triggerEl: HTMLElement
  ) => {
    if (openVirtualInfo?.col.field === col.field) {
      setOpenVirtualInfo(null);
      return;
    }
    const wrapperRect = tableWrapperRef.current?.getBoundingClientRect();
    const btnRect = triggerEl.getBoundingClientRect();
    if (!wrapperRect) return;
    const popoverWidth = 288;
    const rawLeft =
      col.align === 'right'
        ? btnRect.right - wrapperRect.left - popoverWidth
        : btnRect.left - wrapperRect.left;
    const clampedLeft = Math.max(
      8,
      Math.min(wrapperRect.width - popoverWidth - 8, rawLeft)
    );
    setOpenVirtualInfo({
      col,
      top: btnRect.bottom - wrapperRect.top + 6,
      left: clampedLeft,
    });
  };

  const emitUpdatedDoc = (nextDoc: ExtractedFinancialDocument) => {
    onUpdateDocument(template ? materializeVirtualLineFields(nextDoc, template) : nextDoc);
  };

  const updateLine = (
    index: number,
    patch: Partial<FinancialLineItem>,
    changedField?: keyof FinancialLineItem
  ) => {
    if (!canEditAmounts) return;
    const nextLines = document.lineItems.map((line, i) => {
      if (i !== index) return line;
      const merged = { ...line, ...patch };
      return autoRecalc ? recalculateLineWithBig(merged, document.mathMode, changedField) : merged;
    });
    const nextSummary = autoRecalc
      ? recalculateSummaryFromLines(nextLines, document)
      : document.summary;
    emitUpdatedDoc({ ...document, lineItems: nextLines, summary: nextSummary });
  };

  const recalculateAllNow = () => {
    if (!canEditAmounts) return;
    const nextLines = document.lineItems.map((l) =>
      recalculateLineWithBig(l, document.mathMode)
    );
    const nextSummary = recalculateSummaryFromLines(nextLines, document);
    emitUpdatedDoc({ ...document, lineItems: nextLines, summary: nextSummary });
  };

  const addLine = () => {
    if (!canEditAmounts) return;
    const nextNo =
      document.lineItems.reduce((max, item) => Math.max(max, item.lineNo), 0) + 1;
    const newLine: FinancialLineItem = {
      lineNo: nextNo,
      productName: 'Nowa pozycja kosztowa',
      quantity: 1,
      unit: 'szt',
      vatRateLabel: '23%',
      vatRateDecimal: 0.23,
      ...(isBruttoDriven
        ? { unitGrossPrice: 0, grossValue: 0 }
        : isQuantityOnly
          ? {}
          : { unitNetPrice: 0, netValue: 0 }),
    };
    const nextLines = [...document.lineItems, newLine];
    emitUpdatedDoc({
      ...document,
      lineItems: nextLines,
      summary: autoRecalc ? recalculateSummaryFromLines(nextLines, document) : document.summary,
    });
    onSelectLine?.(nextNo);
  };

  const removeLine = (index: number) => {
    if (!canEditAmounts) return;
    const nextLines = document.lineItems
      .filter((_, i) => i !== index)
      .map((l, idx) => ({ ...l, lineNo: idx + 1 }));
    emitUpdatedDoc({
      ...document,
      lineItems: nextLines,
      summary: autoRecalc ? recalculateSummaryFromLines(nextLines, document) : document.summary,
    });
    onSelectLine?.(null);
  };

  const updateSummaryField = (field: 'totalNet' | 'totalVat' | 'totalGross', raw: string) => {
    if (!canEditAmounts) return;
    const parsed = parsePolishNumber(raw);
    onUpdateDocument({
      ...document,
      summary: {
        ...document.summary,
        [field]: parsed ?? 0,
      },
    });
  };

  const renderCell = (
    col: VirtualTableColumnDef,
    line: FinancialLineItem,
    idx: number,
    colIdx: number
  ) => {
    const isFirstVirtual = colIdx === firstVirtualIdx && firstVirtualIdx > 0;
    const cellDividerClass = isFirstVirtual ? 'border-l-2 border-slate-300' : '';
    const virtualCellBg = col.isVirtual ? 'bg-slate-50/75' : '';
    const baseTdClass = `py-1.5 px-1.5 align-middle ${cellDividerClass} ${virtualCellBg}`;
    const colKey = col.customKey ? `${col.field}-${col.customKey}` : col.field;

    switch (col.field) {
      case 'lineNo':
        return (
          <td key={colKey} className={`${baseTdClass} font-mono tabular-nums text-slate-500 w-7`}>
            {line.lineNo}
          </td>
        );

      case 'codePkwiu':
        return (
          <td key={col.field} className={`${baseTdClass} w-14`}>
            <input
              type="text"
              aria-label={`Kod pozycji ${line.lineNo}`}
              value={line.codePkwiu ?? ''}
              onFocus={() => onSelectLine?.(line.lineNo)}
              onChange={(e) => updateLine(idx, { codePkwiu: e.target.value })}
              className="w-14 font-mono text-[11px] bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded px-1 py-1 text-slate-600 focus:outline-none"
            />
          </td>
        );

      case 'productName': {
        const rows = Math.min(3, Math.max(1, Math.ceil(line.productName.length / 22)));
        return (
          <td key={col.field} className={`${baseTdClass} min-w-[135px]`}>
            <textarea
              rows={rows}
              aria-label={`Nazwa pozycji ${line.lineNo}`}
              value={line.productName}
              onFocus={() => onSelectLine?.(line.lineNo)}
              onChange={(e) => updateLine(idx, { productName: e.target.value })}
              className="w-full min-w-[130px] resize-none overflow-hidden leading-snug bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded px-1 py-0.5 text-[11px] font-medium text-slate-900 focus:outline-none"
            />
          </td>
        );
      }

      case 'quantity':
        return (
          <td key={col.field} className={`${baseTdClass} text-right w-12`}>
            <input
              type="number"
              step="0.01"
              aria-label={`Ilość pozycji ${line.lineNo}`}
              value={line.quantity}
              onFocus={() => onSelectLine?.(line.lineNo)}
              onChange={(e) =>
                updateLine(idx, { quantity: Number(e.target.value) || 0 }, 'quantity')
              }
              className="w-12 text-right font-mono tabular-nums text-[11px] bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded px-1 py-1 text-slate-900 focus:outline-none"
            />
          </td>
        );

      case 'unit':
        return (
          <td key={col.field} className={`${baseTdClass} w-10`}>
            <input
              type="text"
              aria-label={`Jednostka pozycji ${line.lineNo}`}
              value={line.unit}
              onFocus={() => onSelectLine?.(line.lineNo)}
              onChange={(e) => updateLine(idx, { unit: e.target.value })}
              className="w-10 font-mono text-[11px] bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded px-1 py-1 text-slate-700 focus:outline-none"
            />
          </td>
        );

      case 'unitNetPrice': {
        const virtualVal = line.virtualValues?.unitNetPrice;
        if (col.isVirtual && line.unitNetPrice === undefined && typeof virtualVal === 'number') {
          return (
            <td
              key={col.field}
              title="Wartość wirtualna wyliczona deterministycznie ze wzoru schematu"
              className={`${baseTdClass} text-right w-14 font-mono tabular-nums text-[11px] text-slate-600`}
            >
              {fmtMoney(virtualVal)}
            </td>
          );
        }
        return (
          <td key={col.field} className={`${baseTdClass} text-right w-14`}>
            <input
              type="number"
              step="0.01"
              aria-label={`Cena netto pozycji ${line.lineNo}`}
              value={line.unitNetPrice ?? 0}
              onFocus={() => onSelectLine?.(line.lineNo)}
              onChange={(e) =>
                updateLine(idx, { unitNetPrice: Number(e.target.value) || 0 }, 'unitNetPrice')
              }
              className="w-14 text-right font-mono tabular-nums text-[11px] bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded px-1 py-1 text-slate-900 focus:outline-none"
            />
          </td>
        );
      }

      case 'netValue': {
        const virtualVal = line.virtualValues?.netValue;
        if (col.isVirtual && line.netValue === undefined && typeof virtualVal === 'number') {
          return (
            <td
              key={col.field}
              title="Wartość wirtualna wyliczona deterministycznie ze wzoru schematu"
              className={`${baseTdClass} text-right w-15 font-mono tabular-nums text-[11px] font-medium text-slate-600`}
            >
              {fmtMoney(virtualVal)}
            </td>
          );
        }
        return (
          <td key={col.field} className={`${baseTdClass} text-right w-15`}>
            <input
              type="number"
              step="0.01"
              aria-label={`Wartość netto pozycji ${line.lineNo}`}
              value={line.netValue ?? 0}
              onFocus={() => onSelectLine?.(line.lineNo)}
              onChange={(e) =>
                updateLine(idx, { netValue: Number(e.target.value) || 0 }, 'netValue')
              }
              className="w-15 text-right font-mono tabular-nums text-[11px] font-medium bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded px-1 py-1 text-slate-900 focus:outline-none"
            />
          </td>
        );
      }

      case 'unitGrossPrice': {
        const virtualVal = line.virtualValues?.unitGrossPrice;
        if (col.isVirtual && line.unitGrossPrice === undefined && typeof virtualVal === 'number') {
          return (
            <td
              key={col.field}
              title="Wartość wirtualna wyliczona deterministycznie ze wzoru schematu"
              className={`${baseTdClass} text-right w-14 font-mono tabular-nums text-[11px] text-slate-600`}
            >
              {fmtMoney(virtualVal)}
            </td>
          );
        }
        return (
          <td key={col.field} className={`${baseTdClass} text-right w-14`}>
            <input
              type="number"
              step="0.01"
              aria-label={`Cena brutto pozycji ${line.lineNo}`}
              value={line.unitGrossPrice ?? 0}
              onFocus={() => onSelectLine?.(line.lineNo)}
              onChange={(e) =>
                updateLine(
                  idx,
                  { unitGrossPrice: Number(e.target.value) || 0 },
                  'unitGrossPrice'
                )
              }
              className="w-14 text-right font-mono tabular-nums text-[11px] bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded px-1 py-1 text-slate-900 focus:outline-none"
            />
          </td>
        );
      }

      case 'grossValue': {
        const virtualVal = line.virtualValues?.grossValue;
        if (col.isVirtual && line.grossValue === undefined && typeof virtualVal === 'number') {
          return (
            <td
              key={col.field}
              title="Wartość wirtualna wyliczona deterministycznie ze wzoru schematu"
              className={`${baseTdClass} text-right w-15 font-mono tabular-nums text-[11px] font-medium text-slate-600`}
            >
              {fmtMoney(virtualVal)}
            </td>
          );
        }
        return (
          <td key={col.field} className={`${baseTdClass} text-right w-15`}>
            <input
              type="number"
              step="0.01"
              aria-label={`Wartość brutto pozycji ${line.lineNo}`}
              value={line.grossValue ?? 0}
              onFocus={() => onSelectLine?.(line.lineNo)}
              onChange={(e) =>
                updateLine(idx, { grossValue: Number(e.target.value) || 0 }, 'grossValue')
              }
              className="w-15 text-right font-mono tabular-nums text-[11px] font-medium bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded px-1 py-1 text-slate-900 focus:outline-none"
            />
          </td>
        );
      }

      case 'vatValue': {
        const virtualVal = line.virtualValues?.vatValue;
        if (col.isVirtual && line.vatValue === undefined && typeof virtualVal === 'number') {
          return (
            <td
              key={col.field}
              title="Wartość wirtualna wyliczona deterministycznie ze wzoru schematu"
              className={`${baseTdClass} text-right w-14 font-mono tabular-nums text-[11px] text-slate-600`}
            >
              {fmtMoney(virtualVal)}
            </td>
          );
        }
        return (
          <td key={col.field} className={`${baseTdClass} text-right w-14`}>
            <input
              type="number"
              step="0.01"
              aria-label={`Kwota VAT pozycji ${line.lineNo}`}
              value={line.vatValue ?? 0}
              onFocus={() => onSelectLine?.(line.lineNo)}
              onChange={(e) =>
                updateLine(idx, { vatValue: Number(e.target.value) || 0 }, 'vatValue')
              }
              className="w-14 text-right font-mono tabular-nums text-[11px] bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded px-1 py-1 text-slate-700 focus:outline-none"
            />
          </td>
        );
      }

      case 'vatRate':
        return (
          <td key={col.field} className={`${baseTdClass} text-right w-12`}>
            <input
              type="text"
              aria-label={`Stawka VAT pozycji ${line.lineNo}`}
              value={line.vatRateLabel || String(line.virtualValues?.vatRate ?? '')}
              onFocus={() => onSelectLine?.(line.lineNo)}
              onChange={(e) => {
                const parsed = parseVatRate(e.target.value);
                updateLine(
                  idx,
                  {
                    vatRateLabel: e.target.value,
                    vatRateDecimal: parsed.decimal,
                  },
                  'vatRateLabel'
                );
              }}
              className="w-11 text-right font-mono tabular-nums text-[11px] bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded px-1 py-1 text-slate-700 focus:outline-none"
            />
          </td>
        );

      case 'discountPercent':
        return (
          <td key={col.field} className={`${baseTdClass} text-right w-12`}>
            <input
              type="number"
              step="0.1"
              aria-label={`Rabat pozycji ${line.lineNo}`}
              value={line.discountPercent ?? 0}
              onFocus={() => onSelectLine?.(line.lineNo)}
              onChange={(e) =>
                updateLine(
                  idx,
                  { discountPercent: Number(e.target.value) || 0 },
                  'discountPercent'
                )
              }
              className="w-11 text-right font-mono tabular-nums text-[11px] bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded px-1 py-1 text-slate-600 focus:outline-none"
            />
          </td>
        );

      case 'custom': {
        const keyName = col.customKey ?? col.fullTitle;
        const customVal = line.customFields?.[keyName] ?? '';
        return (
          <td key={colKey} className={`${baseTdClass} w-20`}>
            <input
              type="text"
              aria-label={`${col.fullTitle} pozycji ${line.lineNo}`}
              value={String(customVal)}
              onFocus={() => onSelectLine?.(line.lineNo)}
              onChange={(e) =>
                updateLine(idx, {
                  customFields: {
                    ...(line.customFields ?? {}),
                    [keyName]: e.target.value,
                  },
                })
              }
              className="w-20 text-[11px] bg-transparent border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white rounded px-1 py-1 text-slate-700 focus:outline-none"
            />
          </td>
        );
      }

      default:
        return null;
    }
  };

  return (
    <section
      ref={tableWrapperRef}
      aria-label="Wirtualna tabela pozycji kosztowych"
      className="relative bg-white"
    >
      {/* Role Permissions & Accounting Correction Workflow Bar */}
      {(!canEditAmounts ||
        activeRecord?.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ' ||
        activeRecord?.obiegKorekty?.status === 'ZATWIERDZONY_PO_KOREKCIE' ||
        (canEditAmounts && hasPendingEdits && Boolean(activeRecord))) && (
        <div
          className={`px-4 py-2.5 border-b text-xs ${
            activeRecord?.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ'
              ? 'bg-amber-50/90 border-amber-200 text-amber-950'
              : !canEditAmounts
                ? 'bg-slate-50 border-slate-200 text-slate-800'
                : activeRecord?.obiegKorekty?.status === 'ZATWIERDZONY_PO_KOREKCIE' && !hasPendingEdits
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : 'bg-blue-50/70 border-blue-200 text-blue-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {!canEditAmounts ? (
                <Lock className="w-3.5 h-3.5 shrink-0 text-slate-600" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
              )}
              <span className="leading-snug">
                {!canEditAmounts ? (
                  <>
                    <strong>Tryb podglądu kwot</strong>
                    {activeOperator ? ` (${activeOperator.name})` : ''} · edycję i zatwierdzanie
                    korekt wykonuje Księgowość.
                  </>
                ) : activeRecord?.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ' ? (
                  <>
                    <strong>Do weryfikacji księgowej</strong> · zgłosił:{' '}
                    {activeRecord.obiegKorekty.requestedByName || 'użytkownik'}
                    {activeRecord.obiegKorekty.requestReason
                      ? ` („${activeRecord.obiegKorekty.requestReason}”)`
                      : ''}
                  </>
                ) : hasPendingEdits ? (
                  <>
                    <strong>Wprowadzono zmiany w tabeli</strong> · zapisz i zatwierdź korektę, aby
                    zaktualizować bazę dokumentów.
                  </>
                ) : (
                  <>
                    <strong>Korekta zatwierdzona</strong>
                    {activeRecord?.obiegKorekty?.approvedByName
                      ? ` przez ${activeRecord.obiegKorekty.approvedByName}`
                      : ''}
                    {activeRecord?.obiegKorekty?.correctionNote
                      ? ` · ${activeRecord.obiegKorekty.correctionNote}`
                      : ''}
                  </>
                )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {!canEditAmounts &&
                canSendToAccountingReview &&
                onSendToAccountingReview &&
                activeRecord?.obiegKorekty?.status !== 'DO_WERYFIKACJI_KSIEGOWEJ' && (
                  <button
                    type="button"
                    onClick={() => setShowSendCorrectionBox((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-amber-900 bg-white border border-amber-300 rounded-md hover:bg-amber-50 whitespace-nowrap"
                  >
                    <Send className="w-3 h-3" />
                    Wyślij do Księgowości (korekta)
                  </button>
                )}

              {!canEditAmounts &&
                activeRecord?.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ' && (
                  <span className="text-[11px] font-semibold text-amber-800 whitespace-nowrap">
                    Oczekuje na Księgowość
                  </span>
                )}

              {canEditAmounts &&
                canApproveCorrections &&
                onSaveAndApproveCorrection &&
                activeRecord &&
                (activeRecord.obiegKorekty?.status === 'DO_WERYFIKACJI_KSIEGOWEJ' ||
                  hasPendingEdits) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="text"
                      value={approvalNote}
                      onChange={(e) => setApprovalNote(e.target.value)}
                      placeholder="Notatka księgowa (opcjonalnie)..."
                      className="w-44 px-2 py-1 text-[11px] bg-white border border-slate-300 rounded-md text-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onSaveAndApproveCorrection(approvalNote);
                        setApprovalNote('');
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Zapisz i zatwierdź korektę
                    </button>
                  </div>
                )}
            </div>
          </div>

          {showSendCorrectionBox && onSendToAccountingReview && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSendToAccountingReview(
                  correctionReason.trim() || 'Proszę o sprawdzenie i korektę kwot na dokumencie.'
                );
                setCorrectionReason('');
                setShowSendCorrectionBox(false);
              }}
              className="mt-2 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80"
            >
              <input
                type="text"
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="Co Księgowość ma sprawdzić lub poprawić? (np. błędna stawka VAT w poz. 2)"
                className="flex-1 min-w-[220px] px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-md text-slate-900"
              />
              <button
                type="submit"
                className="px-3 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap"
              >
                Przekaż do Księgowości
              </button>
              <button
                type="button"
                onClick={() => setShowSendCorrectionBox(false)}
                className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900"
              >
                Anuluj
              </button>
            </form>
          )}
        </div>
      )}

      <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">
            Wirtualna tabela pozycji ({document.lineItems.length})
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            Kolejność kolumn jak na dokumencie{firstVirtualIdx > 0 ? ' · kolumny po prawej (fx) wyliczone wirtualnie' : ''}
            {!canEditAmounts ? ' · podgląd tylko do odczytu' : ''}
          </p>
        </div>

        {canEditAmounts && (
          <div className="flex flex-wrap items-center gap-1.5">
            {!isQuantityOnly && (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer select-none px-2 py-1 rounded border border-slate-200 bg-slate-50">
                <input
                  type="checkbox"
                  checked={autoRecalc}
                  onChange={(e) => setAutoRecalc(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span className="whitespace-nowrap">Przeliczaj automatycznie</span>
              </label>
            )}

            {!isQuantityOnly && !autoRecalc && (
              <button
                type="button"
                onClick={recalculateAllNow}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
              >
                <Calculator className="w-3.5 h-3.5" />
                Przelicz wg wzoru
              </button>
            )}

            <select
              id="math-mode-select"
              aria-label="Podstawa liczenia"
              value={document.mathMode}
              onChange={(e) =>
                onUpdateDocument({
                  ...document,
                  mathMode: e.target.value as ExtractedFinancialDocument['mathMode'],
                })
              }
              className="text-[11px] border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="NETTO_DRIVEN">Od cen Netto</option>
              <option value="BRUTTO_DRIVEN">Od cen Brutto</option>
              <option value="QUANTITY_ONLY">Tylko ilościowa (WZ)</option>
            </select>

            <button
              type="button"
              onClick={addLine}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Dodaj
            </button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              {columns.map((col, colIdx) => {
                const isFirstVirtual = colIdx === firstVirtualIdx && firstVirtualIdx > 0;
                const alignClass =
                  col.align === 'right'
                    ? 'text-right'
                    : col.align === 'center'
                      ? 'text-center'
                      : 'text-left';

                return (
                  <th
                    key={col.customKey ? `${col.field}-${col.customKey}` : col.field}
                    title={
                      col.isVirtual
                        ? `${col.fullTitle} — pole wirtualne (kliknij, aby zobaczyć źródło)`
                        : col.sourceHeader
                          ? `Kolumna z dokumentu: ${col.sourceHeader}`
                          : col.fullTitle
                    }
                    className={`relative py-2 px-1.5 font-medium align-bottom text-[11px] leading-tight ${alignClass} ${
                      isFirstVirtual ? 'border-l-2 border-slate-300' : ''
                    } ${col.isVirtual ? 'bg-slate-100/80 text-slate-700' : ''}`}
                  >
                    {col.isVirtual ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleVirtualPopover(col, e.currentTarget);
                        }}
                        aria-expanded={openVirtualInfo?.col.field === col.field}
                        className={`inline-flex flex-col ${
                          col.align === 'right' ? 'items-end text-right' : 'items-start text-left'
                        } group cursor-pointer focus:outline-none`}
                      >
                        <span className="inline-flex items-center gap-0.5 border-b border-dotted border-slate-400 group-hover:border-blue-600 group-hover:text-blue-700">
                          <span>{col.line1}</span>
                          <Info className="w-3 h-3 text-slate-500 group-hover:text-blue-700 shrink-0" />
                        </span>
                        <span className="text-[10px] text-slate-500 font-normal">
                          {col.line2 ? `${col.line2} ` : ''}
                          <span className="font-mono text-[9px] text-slate-500">fx</span>
                        </span>
                      </button>
                    ) : (
                      <div className="whitespace-nowrap">
                        <div>{col.line1}</div>
                        {col.line2 && (
                          <div className="text-[10px] text-slate-500 font-normal">{col.line2}</div>
                        )}
                      </div>
                    )}
                  </th>
                );
              })}

              {canEditAmounts && (
                <th className="py-2 px-1 font-medium w-7 text-center">
                  <span className="sr-only">Akcje</span>
                </th>
              )}
            </tr>
          </thead>

          <tbody
            className={`divide-y divide-slate-200 ${
              !canEditAmounts ? '[&_input]:pointer-events-none [&_input]:select-none' : ''
            }`}
          >
            {document.lineItems.map((line, idx) => {
              const isSelected = selectedLineNo === line.lineNo;
              return (
                <tr
                  key={`${line.lineNo}-${idx}`}
                  onClick={() => onSelectLine?.(line.lineNo)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? 'bg-blue-50/90' : 'hover:bg-slate-50/80'
                  }`}
                >
                  {columns.map((col, colIdx) => renderCell(col, line, idx, colIdx))}

                  {canEditAmounts && (
                    <td className="py-1.5 px-1 text-center align-middle">
                      <button
                        type="button"
                        aria-label={`Usuń pozycję ${line.lineNo}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeLine(idx);
                        }}
                        className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Floating Unclipped Popover ("dymek") for Clicked Virtual Column */}
      {openVirtualInfo && (
        <div
          role="dialog"
          aria-label={`Informacja o kolumnie wirtualnej ${openVirtualInfo.col.fullTitle}`}
          style={{ top: openVirtualInfo.top, left: openVirtualInfo.left }}
          onClick={(e) => e.stopPropagation()}
          className="absolute z-30 w-72 bg-white border border-slate-300 rounded-md shadow-lg p-3 text-left"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-semibold text-slate-900">
              {openVirtualInfo.col.fullTitle} (pole wirtualne)
            </div>
            <button
              type="button"
              aria-label="Zamknij informację"
              onClick={() => setOpenVirtualInfo(null)}
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-700 leading-relaxed">
            {openVirtualInfo.col.virtualReason}
          </p>
          {openVirtualInfo.col.virtualFormulaHint && (
            <div className="mt-2 font-mono text-[11px] bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-700">
              {openVirtualInfo.col.virtualFormulaHint}
            </div>
          )}
        </div>
      )}

      {/* Document Summary Footer */}
      {!isQuantityOnly && (
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-slate-600">
              Podsumowanie dokumentu{' '}
              {autoRecalc ? '(przeliczane automatycznie)' : '(tryb ręczny / testy)'}:
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 text-slate-700">
                <span>Netto:</span>
                <input
                  type="number"
                  step="0.01"
                  disabled={!canEditAmounts}
                  aria-label="Razem Netto na dokumencie"
                  placeholder="—"
                  value={document.summary.totalNet ?? ''}
                  onChange={(e) => updateSummaryField('totalNet', e.target.value)}
                  className="w-22 text-right font-mono tabular-nums font-semibold bg-white border border-slate-300 rounded px-2 py-1 text-slate-900 disabled:bg-slate-100 disabled:text-slate-700"
                />
              </label>
              <label className="flex items-center gap-1.5 text-slate-700">
                <span>VAT:</span>
                <input
                  type="number"
                  step="0.01"
                  disabled={!canEditAmounts}
                  aria-label="Razem VAT na dokumencie"
                  placeholder="—"
                  value={document.summary.totalVat ?? ''}
                  onChange={(e) => updateSummaryField('totalVat', e.target.value)}
                  className="w-22 text-right font-mono tabular-nums font-semibold bg-white border border-slate-300 rounded px-2 py-1 text-slate-900 disabled:bg-slate-100 disabled:text-slate-700"
                />
              </label>
              <label className="flex items-center gap-1.5 text-slate-700">
                <span>Brutto:</span>
                <input
                  type="number"
                  step="0.01"
                  disabled={!canEditAmounts}
                  aria-label="Razem Brutto na dokumencie"
                  placeholder="—"
                  value={document.summary.totalGross ?? ''}
                  onChange={(e) => updateSummaryField('totalGross', e.target.value)}
                  className="w-22 text-right font-mono tabular-nums font-semibold bg-white border border-slate-300 rounded px-2 py-1 text-slate-900 disabled:bg-slate-100 disabled:text-slate-700"
                />
              </label>
            </div>
          </div>

          {mathReport && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 text-slate-600">
              <span className="font-mono tabular-nums">
                Kontrola big.js: Netto {fmtMoney(mathReport.computedTotalNet)} · VAT{' '}
                {fmtMoney(mathReport.computedTotalVat)} · Brutto{' '}
                {fmtMoney(mathReport.computedTotalGross)} {document.currency}
              </span>
              <span
                className={`font-semibold ${
                  mathReport.isVerified ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {mathReport.documentStatus}
              </span>
            </div>
          )}
        </div>
      )}

      {document.summary.vatBuckets.length > 0 && !isQuantityOnly && (
        <div className="px-4 py-2 border-t border-slate-200 bg-white flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <span className="font-medium text-slate-700">Rozbicie wg stawek VAT:</span>
          {document.summary.vatBuckets.map((b, i) => (
            <span key={i} className="font-mono tabular-nums">
              {b.vatRateLabel}: Netto {fmtMoney(b.netTotal)} · VAT {fmtMoney(b.vatTotal)} · Brutto{' '}
              {fmtMoney(b.grossTotal)}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
