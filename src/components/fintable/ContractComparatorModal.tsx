'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  FileText,
  Loader2,
  Save,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getDocumentOriginalFile } from '@/lib/fintable/documentImageStore';
import {
  getContractProtocolPolicy,
  normalizeContractBlankFields,
  syncBlankFieldsIntoContractRecord,
  verifyContractTableMath,
  type ContextDocumentRecord,
  type ContractBlankField,
  type ContractLineItem,
  type ContractSettlementModel,
} from '@/lib/fintable/contextDocumentTypes';
import type { BoundingBox, ConstructionSite } from '@/lib/fintable/types';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

interface RenderedPdfPage {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
  textChunks: Array<{ text: string; norm: string; bbox: BoundingBox }>;
}

interface ActiveHighlight {
  fieldId: string;
  pageNumber: number;
  bbox: BoundingBox;
  label: string;
}

export interface ContractComparatorModalProps {
  open: boolean;
  onClose: () => void;
  record: ContextDocumentRecord;
  effectiveStoragePath?: string | null;
  previewDataUrl?: string | null;
  previewMimeType?: string | null;
  constructionSites: ConstructionSite[];
  canManageTemplates: boolean;
  isFieldOnly: boolean;
  duplicateCount?: number;
  getAuthToken: () => Promise<string | null>;
  onRecordUpdated: (
    updated: ContextDocumentRecord,
    addedAlias?: { siteId: string; alias: string }
  ) => void;
  onRecordDeleted?: (documentId: string) => void;
  initialWizardStep?: 1 | 2 | 3;
  initialFocusFieldId?: string | null;
}

const MODEL_LABELS: Record<ContractSettlementModel, string> = {
  ETAPOWY: 'Rozliczanie etapami (faktury częściowe)',
  RYCZALT: 'Ryczałt całościowy',
  STAWKI_JEDNOSTKOWE: 'Stawki jednostkowe × obmiar',
  KOSZTORYS_POWYKONAWCZY: 'Kosztorys powykonawczy',
  NIEOKRESLONY: 'Do określenia',
};

function fmtPln(v: number | null | undefined): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  return `${v.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

function parsePlNumber(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, '').replace(',', '.').trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function normStr(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/\s+/g, ' ')
    .trim();
}

function findHighlightInPdfText(
  pages: RenderedPdfPage[],
  label: string,
  paragraf?: string
): { pageNumber: number; bbox: BoundingBox } | null {
  const keywords: string[] = [];
  if (paragraf) {
    const cleanPar = normStr(paragraf).replace(/\s*pkt\s*\d+/g, '').trim();
    if (cleanPar) keywords.push(cleanPar);
  }
  const normLabel = normStr(label);
  const stopWords = new Set(['w', 'z', 'i', 'do', 'za', 'na', 'od', 'lub', 'oraz', 'dni', 'netto', 'pkt', 'umowy']);
  const tokens = normLabel
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(' ')
    .filter((t) => t.length >= 4 && !stopWords.has(t));
  keywords.push(...tokens.slice(0, 3));
  if (keywords.length === 0) return null;

  let best: { pageNumber: number; bbox: BoundingBox; score: number } | null = null;
  for (const p of pages) {
    for (let i = 0; i < p.textChunks.length; i++) {
      const windowChunks = p.textChunks.slice(i, i + 4);
      const combined = windowChunks.map((c) => c.norm).join(' ');
      let score = 0;
      for (const kw of keywords) {
        if (combined.includes(kw)) score += kw.startsWith('§') ? 3 : 1;
      }
      if (score > 0 && (!best || score > best.score)) {
        const y1 = Math.max(0, Math.min(...windowChunks.map((c) => c.bbox[0])) - 8);
        const x1 = Math.max(0, Math.min(...windowChunks.map((c) => c.bbox[1])) - 8);
        const y2 = Math.min(1000, Math.max(...windowChunks.map((c) => c.bbox[2])) + 10);
        const x2 = Math.min(1000, Math.max(...windowChunks.map((c) => c.bbox[3])) + 14);
        best = { pageNumber: p.pageNumber, bbox: [y1, x1, y2, x2], score };
      }
    }
  }
  return best ? { pageNumber: best.pageNumber, bbox: best.bbox } : null;
}

export function ContractComparatorModal({
  open,
  onClose,
  record,
  effectiveStoragePath,
  previewDataUrl,
  previewMimeType,
  constructionSites,
  canManageTemplates,
  isFieldOnly,
  duplicateCount = 0,
  getAuthToken,
  onRecordUpdated,
  onRecordDeleted,
  initialWizardStep = 1,
  initialFocusFieldId = null,
}: ContractComparatorModalProps) {
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(initialWizardStep);
  const [selectedSiteId, setSelectedSiteId] = useState<string>(record.budowa.budowaId || '');
  const [addAliasChecked, setAddAliasChecked] = useState<boolean>(false);
  const [docNumber, setDocNumber] = useState<string>(record.dokument.numer || '');
  const [limitNetInput, setLimitNetInput] = useState<string>(
    record.warunkiFinansowe.limitKwotyNetto !== null
      ? String(record.warunkiFinansowe.limitKwotyNetto)
      : ''
  );
  const [paymentDaysInput, setPaymentDaysInput] = useState<string>(
    record.warunkiFinansowe.terminPlatnosciDni !== null
      ? String(record.warunkiFinansowe.terminPlatnosciDni)
      : ''
  );
  const [protocolPolicy, setProtocolPolicy] = useState<'WARN' | 'NONE' | 'REQUIRED'>(
    getContractProtocolPolicy(record)
  );
  const [items, setItems] = useState<ContractLineItem[]>(
    record.tabelaPozycjiUmownych?.length ? record.tabelaPozycjiUmownych : []
  );
  const [blankFields, setBlankFields] = useState<ContractBlankField[]>(() =>
    normalizeContractBlankFields(record)
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Original scan / multi-page PDF state
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceMime, setSourceMime] = useState<string>('image/png');
  const [loadingSource, setLoadingSource] = useState(false);
  const [pdfPages, setPdfPages] = useState<RenderedPdfPage[]>([]);
  const [renderingPdf, setRenderingPdf] = useState(false);
  const [pdfRenderFailed, setPdfRenderFailed] = useState(false);
  const [zoom, setZoom] = useState<number>(100);
  const [activeHighlight, setActiveHighlight] = useState<ActiveHighlight | null>(null);
  const [mappingRegions, setMappingRegions] = useState(false);
  const [mappingProgress, setMappingProgress] = useState(0);
  const [mappingStatusNote, setMappingStatusNote] = useState<string | null>(null);
  const [pendingFocusFieldId, setPendingFocusFieldId] = useState<string | null>(null);
  const [askMappingField, setAskMappingField] = useState<ContractBlankField | null>(null);
  const [declinedMappingForDoc, setDeclinedMappingForDoc] = useState<string | null>(null);
  const pendingFocusFieldIdRef = useRef<string | null>(null);
  const blankFieldsRef = useRef<ContractBlankField[]>(blankFields);
  blankFieldsRef.current = blankFields;
  const mappingAbortRef = useRef<AbortController | null>(null);
  const viewerScrollRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});

  // Sync local state when opening a different contract record
  const initialFocusAppliedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!open) {
      initialFocusAppliedRef.current = null;
      return;
    }
    setWizardStep(initialWizardStep);
    setSelectedSiteId(record.budowa.budowaId || '');
    setDocNumber(record.dokument.numer || '');
    setLimitNetInput(
      record.warunkiFinansowe.limitKwotyNetto !== null
        ? String(record.warunkiFinansowe.limitKwotyNetto)
        : ''
    );
    setPaymentDaysInput(
      record.warunkiFinansowe.terminPlatnosciDni !== null
        ? String(record.warunkiFinansowe.terminPlatnosciDni)
        : ''
    );
    setProtocolPolicy(getContractProtocolPolicy(record));
    setItems(record.tabelaPozycjiUmownych?.length ? record.tabelaPozycjiUmownych : []);
    setBlankFields(normalizeContractBlankFields(record));
    setActiveHighlight(null);
    setAskMappingField(null);
    setDeclinedMappingForDoc(null);
    setErrorMsg(null);
    mappingAbortRef.current?.abort();
    mappingAbortRef.current = null;
  }, [open, record, initialWizardStep]);

  // Load original scan (prop -> IndexedDB -> Firebase Storage)
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let createdBlobUrl: string | null = null;
    setLoadingSource(true);

    (async () => {
      try {
        if (previewDataUrl) {
          const resolvedMime =
            previewMimeType ||
            (previewDataUrl.includes('application/pdf') ? 'application/pdf' : 'image/png');
          const normalizedUrl =
            /^(data:|blob:|https?:|\/)/i.test(previewDataUrl)
              ? previewDataUrl
              : `data:${resolvedMime};base64,${previewDataUrl}`;
          if (!cancelled) {
            setSourceUrl(normalizedUrl);
            setSourceMime(resolvedMime);
          }
          return;
        }
        const local = await getDocumentOriginalFile(record.meta.documentId).catch(() => null);
        if (local?.dataUrl) {
          if (!cancelled) {
            setSourceUrl(local.dataUrl);
            setSourceMime(local.mimeType || 'image/png');
          }
          return;
        }
        const path = effectiveStoragePath || record.meta.storagePath;
        if (path) {
          const token = await getAuthToken();
          const res = await fetch(
            `/api/shared/document-preview?path=${encodeURIComponent(path)}`,
            { headers: token ? { Authorization: `Bearer ${token}` } : {} }
          );
          if (res.ok) {
            const blob = await res.blob();
            createdBlobUrl = URL.createObjectURL(blob);
            if (!cancelled) {
              setSourceUrl(createdBlobUrl);
              setSourceMime(blob.type || (path.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png'));
            }
            return;
          }
        }
        if (!cancelled) {
          setSourceUrl(null);
        }
      } finally {
        if (!cancelled) setLoadingSource(false);
      }
    })();

    return () => {
      cancelled = true;
      if (createdBlobUrl) URL.revokeObjectURL(createdBlobUrl);
    };
  }, [open, previewDataUrl, previewMimeType, record.meta.documentId, record.meta.storagePath, effectiveStoragePath, getAuthToken]);

  // Render ALL pages of PDF + collect text positions for 0ms paragraph highlighting
  useEffect(() => {
    if (!open || !sourceUrl || !sourceMime.toLowerCase().includes('pdf')) return;
    let cancelled = false;
    setPdfPages([]);
    setRenderingPdf(true);
    setPdfRenderFailed(false);
    (async () => {
      try {
        let docSource: { url: string } | { data: Uint8Array } = { url: sourceUrl };
        if (sourceUrl.startsWith('data:') && sourceUrl.includes('base64,')) {
          const b64 = sourceUrl.split('base64,')[1] || '';
          const bin = window.atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          docSource = { data: bytes };
        }
        const loadingTask = pdfjsLib.getDocument(docSource);
        const pdf = await loadingTask.promise;
        const maxPages = Math.min(pdf.numPages, 12);
        const rendered: RenderedPdfPage[] = [];
        for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
          const page = await pdf.getPage(pageNo);
          const viewport = page.getViewport({ scale: 1.6 });
          const canvas = window.document.createElement('canvas');
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;

          const textChunks: RenderedPdfPage['textChunks'] = [];
          try {
            const tc = await page.getTextContent();
            const unscaled = page.getViewport({ scale: 1 });
            for (const item of tc.items as Array<{ str?: string; transform?: number[]; width?: number; height?: number }>) {
              if (!item.str || !item.str.trim() || !Array.isArray(item.transform)) continue;
              const [, , , , tx, ty] = item.transform;
              const xNorm = Math.max(0, Math.min(1000, Math.round((tx / unscaled.width) * 1000)));
              const yBottom = unscaled.height - ty;
              const hPx = Math.max(10, Math.abs(item.height || 12));
              const wPx = Math.max(10, item.width || 40);
              const y1 = Math.max(0, Math.min(1000, Math.round(((yBottom - hPx) / unscaled.height) * 1000)));
              const y2 = Math.max(0, Math.min(1000, Math.round(((yBottom + 4) / unscaled.height) * 1000)));
              const x2 = Math.max(x1OrZero(xNorm), Math.min(1000, Math.round(((tx + wPx) / unscaled.width) * 1000)));
              textChunks.push({
                text: item.str,
                norm: normStr(item.str),
                bbox: [y1, xNorm, y2, x2],
              });
            }
          } catch {
            // image-only PDF fallback
          }

          rendered.push({
            pageNumber: pageNo,
            dataUrl: canvas.toDataURL('image/png'),
            width: canvas.width,
            height: canvas.height,
            textChunks,
          });
        }
        if (!cancelled) {
          if (rendered.length > 0) {
            setPdfPages(rendered);
          } else {
            setPdfRenderFailed(true);
          }
        }
      } catch (err) {
        console.warn('[ContractComparatorModal] PDF render fallback:', err);
        if (!cancelled) setPdfRenderFailed(true);
      } finally {
        if (!cancelled) setRenderingPdf(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, sourceUrl, sourceMime]);

  // On-demand region mapping triggered ONLY after user explicitly confirms "Tak, zmapuj"
  const runRegionMapping = useCallback(
    async (targetFieldId?: string) => {
      const currentFields = blankFieldsRef.current;
      if (!sourceUrl || sourceMime.toLowerCase().includes('pdf')) return;
      if (currentFields.length === 0 || mappingRegions) return;

      mappingAbortRef.current?.abort();
      const controller = new AbortController();
      mappingAbortRef.current = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 30000);

      if (targetFieldId) {
        pendingFocusFieldIdRef.current = targetFieldId;
        setPendingFocusFieldId(targetFieldId);
      }
      setAskMappingField(null);
      setMappingRegions(true);
      setMappingProgress(12);
      setMappingStatusNote(null);
      const progressTimer = window.setInterval(() => {
        setMappingProgress((p) => (p >= 90 ? 90 : p + 8));
      }, 350);

      try {
        const token = await getAuthToken();
        const isDataUrl = sourceUrl.startsWith('data:');
        const res = await fetch('/api/fintable/os/contract-field-regions', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            documentId: record.meta.documentId,
            ...(isDataUrl
              ? { imageBase64: sourceUrl, mimeType: sourceMime }
              : { storagePath: effectiveStoragePath || record.meta.storagePath }),
            fields: currentFields.map((b) => ({
              id: b.id,
              label: b.label,
              paragraf: b.paragraf,
            })),
          }),
        });
        const json = (await res.json().catch(() => null)) as {
          success?: boolean;
          cachedInFirestore?: boolean;
          regions?: Array<{ id: string; pageNumber: number; bbox: BoundingBox }>;
        } | null;
        if (res.ok && json?.success && Array.isArray(json.regions) && json.regions.length > 0) {
          const byId = new Map(json.regions.map((r) => [r.id, r]));
          setMappingProgress(100);
          setMappingStatusNote(
            `Zmapowano ${json.regions.length}/${currentFields.length} paragrafów${json.cachedInFirestore ? ' i zapisano w JSON umowy (0 ms dla kolejnych otwarć i Dyrekcji).' : '.'}`
          );
          setBlankFields((prev) => {
            const next = prev.map((b) => {
              const hit = byId.get(b.id);
              return hit ? { ...b, bbox: hit.bbox, pageNumber: hit.pageNumber } : b;
            });
            const pendingId = pendingFocusFieldIdRef.current;
            if (pendingId) {
              const target = next.find((b) => b.id === pendingId && b.bbox);
              if (target?.bbox) {
                setActiveHighlight({
                  fieldId: target.id,
                  pageNumber: target.pageNumber || 1,
                  bbox: target.bbox,
                  label: target.paragraf ? `${target.paragraf} · ${target.label}` : target.label,
                });
              }
              pendingFocusFieldIdRef.current = null;
              setPendingFocusFieldId(null);
            }
            return next;
          });
        } else {
          setMappingStatusNote('Nie udało się zmapować paragrafów na tym skanie.');
        }
      } catch (err) {
        const isAbort = err instanceof DOMException && err.name === 'AbortError';
        if (mappingAbortRef.current === controller) {
          setMappingStatusNote(
            isAbort
              ? 'Mapowanie trwało zbyt długo (timeout 30 s). Spróbuj ponownie.'
              : 'Błąd połączenia podczas mapowania paragrafów.'
          );
        }
      } finally {
        window.clearTimeout(timeoutId);
        window.clearInterval(progressTimer);
        if (mappingAbortRef.current === controller) {
          mappingAbortRef.current = null;
          setMappingRegions(false);
        }
      }
    },
    [sourceUrl, sourceMime, mappingRegions, getAuthToken, record.meta.documentId, record.meta.storagePath, effectiveStoragePath]
  );

  // Abort mapping cleanly if modal closes
  useEffect(() => {
    if (!open && mappingAbortRef.current) {
      mappingAbortRef.current.abort();
      mappingAbortRef.current = null;
      setMappingRegions(false);
    }
  }, [open]);

  // Smoothly auto-scroll left pane to highlighted region
  useEffect(() => {
    if (!activeHighlight) return;
    const container = viewerScrollRef.current;
    const pageEl = pageRefs.current[activeHighlight.pageNumber] ?? pageRefs.current[1];
    if (!container || !pageEl) return;
    const [ymin, , ymax] = activeHighlight.bbox;
    const centerRatio = (ymin + ymax) / 2000;
    const targetTop = Math.max(
      0,
      pageEl.offsetTop + centerRatio * pageEl.offsetHeight - container.clientHeight / 2
    );
    container.scrollTo({ top: targetTop, behavior: 'smooth' });
  }, [activeHighlight]);

  const focusFieldOnScan = useCallback(
    (field: ContractBlankField) => {
      if (Array.isArray(field.bbox) && field.bbox.length === 4) {
        pendingFocusFieldIdRef.current = null;
        setPendingFocusFieldId(null);
        setActiveHighlight({
          fieldId: field.id,
          pageNumber: field.pageNumber || 1,
          bbox: field.bbox,
          label: field.paragraf ? `${field.paragraf} · ${field.label}` : field.label,
        });
        return;
      }
      if (mappingRegions) {
        pendingFocusFieldIdRef.current = field.id;
        setPendingFocusFieldId(field.id);
        return;
      }
      if (pdfPages.length > 0) {
        const hit = findHighlightInPdfText(pdfPages, field.label, field.paragraf);
        if (hit) {
          setActiveHighlight({
            fieldId: field.id,
            pageNumber: hit.pageNumber,
            bbox: hit.bbox,
            label: field.paragraf ? `${field.paragraf} · ${field.label}` : field.label,
          });
        }
        return;
      }
      if (
        sourceUrl &&
        !sourceMime.toLowerCase().includes('pdf') &&
        declinedMappingForDoc !== record.meta.documentId
      ) {
        setAskMappingField(field);
      }
    },
    [pdfPages, mappingRegions, sourceUrl, sourceMime, declinedMappingForDoc, record.meta.documentId]
  );

  // Auto-focus requested field once document/PDF pages are ready
  useEffect(() => {
    if (!open || !initialFocusFieldId) return;
    const isPdfDoc = sourceMime.toLowerCase().includes('pdf');
    if (isPdfDoc && pdfPages.length === 0) return;
    if (!isPdfDoc && !sourceUrl) return;
    const focusKey = `${record.meta.documentId}::${initialFocusFieldId}`;
    if (initialFocusAppliedRef.current === focusKey) return;
    const target = blankFields.find((b) => b.id === initialFocusFieldId);
    if (!target) return;
    initialFocusAppliedRef.current = focusKey;
    focusFieldOnScan(target);
  }, [open, initialFocusFieldId, sourceMime, pdfPages.length, sourceUrl, record.meta.documentId, blankFields, focusFieldOnScan]);

  const focusStageOnScan = useCallback(
    (it: ContractLineItem, idx: number) => {
      if (Array.isArray(it.bbox) && it.bbox.length === 4) {
        setActiveHighlight({
          fieldId: `stage_${idx}`,
          pageNumber: 1,
          bbox: it.bbox,
          label: `Etap ${it.lp || idx + 1} · ${it.opis}`,
        });
        return;
      }
      const relatedBlank = blankFields.find(
        (b) => b.target === 'STAGE_DEADLINE' && b.stageLp === (it.lp || idx + 1)
      );
      if (relatedBlank) {
        focusFieldOnScan(relatedBlank);
        return;
      }
      if (pdfPages.length > 0) {
        const hit = findHighlightInPdfText(pdfPages, it.opis, '§ 2');
        if (hit) {
          setActiveHighlight({
            fieldId: `stage_${idx}`,
            pageNumber: hit.pageNumber,
            bbox: hit.bbox,
            label: `Etap ${it.lp || idx + 1} · ${it.opis}`,
          });
        }
      }
    },
    [blankFields, focusFieldOnScan, pdfPages]
  );

  const selectedSiteObj = useMemo(
    () => constructionSites.find((s) => s.id === selectedSiteId) ?? null,
    [constructionSites, selectedSiteId]
  );
  const rawAliasCandidate = (record.budowa.surowyTekstZBudowy || '').trim();
  const aliasAlreadyExists = useMemo(() => {
    if (!rawAliasCandidate || !selectedSiteObj) return false;
    const n = rawAliasCandidate.toLowerCase();
    if ((selectedSiteObj.name || '').trim().toLowerCase() === n) return true;
    return (selectedSiteObj.aliases ?? []).some((a) => String(a || '').trim().toLowerCase() === n);
  }, [rawAliasCandidate, selectedSiteObj]);

  const settlementBlanks = useMemo(
    () => blankFields.filter((f) => f.requiredForSettlement),
    [blankFields]
  );
  const formalBlanks = useMemo(
    () => blankFields.filter((f) => !f.requiredForSettlement),
    [blankFields]
  );
  const filledBlanksCount = useMemo(
    () => blankFields.filter((f) => Boolean(f.value && f.value.trim())).length,
    [blankFields]
  );

  const parsedLimit = parsePlNumber(limitNetInput);
  const liveAudit = useMemo(() => verifyContractTableMath(items, parsedLimit), [items, parsedLimit]);

  const applyUnitRateToAllStages = (rawRate: string) => {
    const rate = parsePlNumber(rawRate);
    if (rate === null || rate <= 0) return;
    const nextItems = items.map((it) => {
      const qty = typeof it.ilosc === 'number' && Number.isFinite(it.ilosc) ? it.ilosc : null;
      return {
        ...it,
        cenaJednNetto: rate,
        wartoscNetto: qty !== null ? Number((qty * rate).toFixed(2)) : it.wartoscNetto,
      };
    });
    setItems(nextItems);
    const totalSum = nextItems.reduce(
      (acc, it) => acc + (typeof it.wartoscNetto === 'number' ? it.wartoscNetto : 0),
      0
    );
    if (totalSum > 0) setLimitNetInput(totalSum.toFixed(2));
  };

  const handleBlankFieldChange = (field: ContractBlankField, rawVal: string) => {
    setBlankFields((prev) =>
      prev.map((f) => (f.id === field.id ? { ...f, value: rawVal || null } : f))
    );
    if (field.target === 'CONTRACT_NUMBER') setDocNumber(rawVal);
    else if (field.target === 'UNIT_RATE_NET') applyUnitRateToAllStages(rawVal);
    else if (field.target === 'TOTAL_LIMIT_NET') setLimitNetInput(rawVal);
    else if (field.target === 'PAYMENT_DAYS') setPaymentDaysInput(rawVal);
  };

  const handleItemChange = (
    idx: number,
    field: 'opis' | 'cenaJednNetto',
    rawVal: string
  ) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        if (field === 'opis') return { ...it, opis: rawVal };
        const n = parsePlNumber(rawVal);
        const updated = { ...it, cenaJednNetto: n };
        if (typeof updated.ilosc === 'number' && typeof n === 'number') {
          updated.wartoscNetto = Number((updated.ilosc * n).toFixed(2));
        }
        return updated;
      })
    );
  };

  const handleSave = async () => {
    if (!selectedSiteObj) {
      setErrorMsg('Wybierz budowę przed zapisaniem umowy.');
      setWizardStep(1);
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const storageToPersist = record.meta.storagePath || effectiveStoragePath || undefined;
      const baseRecord: ContextDocumentRecord = {
        ...record,
        meta: {
          ...record.meta,
          ...(storageToPersist ? { storagePath: storageToPersist } : {}),
        },
        dokument: {
          ...record.dokument,
          numer: docNumber.trim() || record.dokument.numer,
        },
        budowa: {
          przypisanaBudowa: selectedSiteObj.name,
          budowaId: selectedSiteObj.id,
          statusDopasowania: 'AUTO_MATCHED',
          surowyTekstZBudowy: record.budowa.surowyTekstZBudowy,
        },
        warunkiFinansowe: {
          ...record.warunkiFinansowe,
          limitKwotyNetto: parsedLimit,
          terminPlatnosciDni: parsePlNumber(paymentDaysInput),
        },
        tabelaPozycjiUmownych: items.map((it, idx) => ({ ...it, lp: it.lp || idx + 1 })),
        audytMatematycznyKontraktu: liveAudit,
        protocolPolicy,
      };
      const updatedRecord = syncBlankFieldsIntoContractRecord(baseRecord, blankFields);

      const wantAlias = Boolean(
        addAliasChecked &&
          !aliasAlreadyExists &&
          canManageTemplates &&
          !isFieldOnly &&
          rawAliasCandidate
      );

      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/context-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'UPDATE_RECORD',
          record: updatedRecord,
          ...(wantAlias
            ? { addSiteAlias: { siteId: selectedSiteObj.id, alias: rawAliasCandidate } }
            : {}),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        record?: ContextDocumentRecord;
        addedAlias?: string | null;
        error?: string;
      } | null;

      if (!res.ok || !json?.success || !json.record) {
        throw new Error(json?.error || 'Nie udało się zapisać zmian w umowie.');
      }

      onRecordUpdated(
        json.record,
        json.addedAlias ? { siteId: selectedSiteObj.id, alias: json.addedAlias } : undefined
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Błąd zapisu umowy.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!onRecordDeleted) return;
    if (!window.confirm(`Usunąć umowę „${record.dokument.numer}” (${record.dostawca.nazwa})?`)) return;
    setDeleting(true);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/fintable/os/context-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: 'DELETE', documentId: record.meta.documentId }),
      });
      if (res.ok) {
        onRecordDeleted(record.meta.documentId);
        onClose();
      }
    } finally {
      setDeleting(false);
    }
  };

  if (!open) return null;

  const isPdf = sourceMime.toLowerCase().includes('pdf');

  return (
    <div
      className="fixed inset-0 z-[160] bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-[96vw] max-w-7xl h-[90vh] rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Top bar (dark Creator aesthetic) */}
        <header className="px-4 py-2.5 bg-slate-900 text-white shrink-0 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-amber-200" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-black truncate">
                  Porównywarka-Kreator: {record.dokument.typ}
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-bold text-amber-200 shrink-0">
                  {filledBlanksCount}/{blankFields.length} pól
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate">
                {record.dostawca.nazwa} · kliknij pole po prawej, aby podświetlić jego miejsce na dokumencie po lewej
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onRecordDeleted && (
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={deleting}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white cursor-pointer"
                title="Usuń umowę"
              >
                {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
            >
              <X className="w-4 h-4" />
              Zamknij
            </button>
          </div>
        </header>

        {/* Split-screen body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[52%_48%] overflow-hidden">
          {/* LEFT: Multi-page live original viewer */}
          <div className="min-h-0 flex flex-col border-r border-slate-200 bg-slate-100">
            <div className="px-3 py-1.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2 text-[11px] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-slate-800 truncate">
                  Oryginał dokumentu
                  {isPdf && pdfPages.length > 0 ? ` (${pdfPages.length} str.)` : ''}
                </span>
                {!mappingRegions &&
                  sourceUrl &&
                  !isPdf &&
                  blankFields.length > 0 &&
                  !blankFields.every((b) => Array.isArray(b.bbox) && b.bbox.length === 4) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeclinedMappingForDoc(null);
                        void runRegionMapping();
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-bold text-[10px] cursor-pointer"
                      title="Uruchom jednorazowe mapowanie paragrafów na skanie"
                    >
                      <Crosshair className="w-3 h-3 shrink-0" />
                      Mapuj paragrafy
                    </button>
                  )}
                {mappingRegions && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold text-[10px]">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Mapuję paragrafy…
                  </span>
                )}
                {activeHighlight && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-950 font-bold text-[10px] truncate max-w-[210px]">
                    <Crosshair className="w-3 h-3 shrink-0" />
                    {activeHighlight.label}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(60, z - 15))}
                  className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
                  title="Pomniejsz"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-[10px] w-10 text-center font-bold">{zoom}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(220, z + 15))}
                  className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
                  title="Powiększ"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(100)}
                  className="px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[10px] font-semibold cursor-pointer"
                >
                  100%
                </button>
              </div>
            </div>

            <div
              ref={viewerScrollRef}
              className="flex-1 min-h-0 overflow-auto p-3 space-y-3 relative"
            >
              {mappingRegions && (
                <div className="sticky top-0 z-30 rounded-xl border border-indigo-300 bg-indigo-50/95 backdrop-blur-xs p-2.5 shadow-sm space-y-1.5 text-[11px] text-indigo-950">
                  <div className="flex items-center justify-between gap-2 font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                      AI jednorazowo lokalizuje paragrafy na skanie ({blankFields.length} pól)…
                    </span>
                    <span className="font-mono text-[10px]">{mappingProgress}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-indigo-200 overflow-hidden">
                    <div
                      style={{ width: `${mappingProgress}%` }}
                      className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                    />
                  </div>
                  <div className="text-[10px] text-indigo-800">
                    Po zakończeniu współrzędne zapiszą się w JSON umowy — każde kolejne otwarcie (także u Dyrekcji) podświetla od razu bez użycia AI.
                  </div>
                </div>
              )}
              {!mappingRegions && mappingStatusNote && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-900 flex items-center justify-between gap-2">
                  <span>{mappingStatusNote}</span>
                  <button
                    type="button"
                    onClick={() => setMappingStatusNote(null)}
                    className="text-emerald-700 hover:underline cursor-pointer text-[10px]"
                  >
                    OK
                  </button>
                </div>
              )}
              {loadingSource ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Ładuję oryginał dokumentu…
                </div>
              ) : !sourceUrl ? (
                <div className="h-full flex flex-col items-center justify-center text-xs text-slate-500 text-center px-6 gap-2">
                  <FileText className="w-8 h-8 text-slate-300" />
                  <div className="font-bold text-slate-700">Brak podglądu pliku dla tego wpisu</div>
                  <p className="text-[11px] max-w-sm">
                    Starsze wpisy utworzone przed uruchomieniem zapisu do chmury nie mają pliku w Storage. Możesz uzupełnić dane obok lub wgrać skan ponownie.
                  </p>
                </div>
              ) : isPdf && pdfPages.length === 0 ? (
                pdfRenderFailed ? (
                  <iframe
                    src={sourceUrl}
                    title="Oryginał umowy PDF"
                    className="w-full h-[72vh] bg-white rounded border border-slate-300"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center py-24 text-slate-500 gap-2">
                    <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                    <span className="text-xs font-medium">
                      {renderingPdf ? 'Renderuję strony PDF…' : 'Ładuję podgląd PDF…'}
                    </span>
                  </div>
                )
              ) : isPdf && pdfPages.length > 0 ? (
                pdfPages.map((pg) => (
                  <div
                    key={pg.pageNumber}
                    ref={(el) => {
                      pageRefs.current[pg.pageNumber] = el;
                    }}
                    style={{ width: `${zoom}%` }}
                    className="relative mx-auto bg-white shadow-md rounded border border-slate-300 overflow-hidden"
                  >
                    <span className="absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded bg-slate-900/75 text-white font-mono text-[10px]">
                      Str. {pg.pageNumber}/{pdfPages.length}
                    </span>
                    <img src={pg.dataUrl} alt={`Strona ${pg.pageNumber}`} className="w-full h-auto block" />
                    {activeHighlight && activeHighlight.pageNumber === pg.pageNumber && (() => {
                      const top = Math.max(0, activeHighlight.bbox[0] / 10 - 0.35);
                      const left = Math.max(0, activeHighlight.bbox[1] / 10 - 1.5);
                      const rawH = (activeHighlight.bbox[2] - activeHighlight.bbox[0]) / 10 + 0.7;
                      const rawW = (activeHighlight.bbox[3] - activeHighlight.bbox[1]) / 10 + 3;
                      const height = Math.min(100 - top, Math.max(1.8, rawH));
                      const width = Math.min(100 - left, Math.max(14, rawW));
                      return (
                        <div
                          style={{
                            top: `${top}%`,
                            left: `${left}%`,
                            height: `${height}%`,
                            width: `${width}%`,
                          }}
                          className="absolute z-20 rounded-md border-2 border-amber-500/90 bg-amber-300/20 shadow-[0_0_0_3px_rgba(245,158,11,0.18)] pointer-events-none transition-all duration-200"
                          title={activeHighlight.label}
                        />
                      );
                    })()}
                  </div>
                ))
              ) : (
                <div
                  ref={(el) => {
                    pageRefs.current[1] = el;
                  }}
                  style={{ width: `${zoom}%` }}
                  className="relative mx-auto bg-white shadow-md rounded border border-slate-300 overflow-hidden"
                >
                  <img src={sourceUrl} alt="Oryginał umowy" className="w-full h-auto block" />
                  {activeHighlight && (() => {
                    const top = Math.max(0, activeHighlight.bbox[0] / 10 - 0.35);
                    const left = Math.max(0, activeHighlight.bbox[1] / 10 - 1.5);
                    const rawH = (activeHighlight.bbox[2] - activeHighlight.bbox[0]) / 10 + 0.7;
                    const rawW = (activeHighlight.bbox[3] - activeHighlight.bbox[1]) / 10 + 3;
                    const height = Math.min(100 - top, Math.max(1.8, rawH));
                    const width = Math.min(100 - left, Math.max(14, rawW));
                    return (
                      <div
                        style={{
                          top: `${top}%`,
                          left: `${left}%`,
                          height: `${height}%`,
                          width: `${width}%`,
                        }}
                        className="absolute z-20 rounded-md border-2 border-amber-500/90 bg-amber-300/20 shadow-[0_0_0_3px_rgba(245,158,11,0.18)] pointer-events-none transition-all duration-200"
                        title={activeHighlight.label}
                      />
                    );
                  })()}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: 3-Step Contract Creator */}
          <div className="min-h-0 flex flex-col bg-white">
            {/* Stepper */}
            <div className="px-4 py-2.5 bg-slate-800 grid grid-cols-3 gap-1.5 text-[11px] shrink-0">
              {[
                { n: 1 as const, label: '1. Budowa' },
                { n: 2 as const, label: `2. Pola (${blankFields.length})` },
                { n: 3 as const, label: '3. Etapy i protokół' },
              ].map((s) => (
                <button
                  key={s.n}
                  type="button"
                  onClick={() => setWizardStep(s.n)}
                  className={`px-2.5 py-1.5 rounded-lg font-bold text-left truncate cursor-pointer transition ${
                    wizardStep === s.n
                      ? 'bg-amber-400 text-amber-950'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {errorMsg && (
              <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs font-semibold text-rose-800 shrink-0">
                {errorMsg}
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 text-xs">
              {wizardStep === 1 && (
                <div className="space-y-3.5">
                  {duplicateCount > 0 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-950 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div className="text-[11px]">
                        <strong>Wykryto {duplicateCount} starszych kopii roboczych tej umowy.</strong>{' '}
                        Możesz je scalić i usunąć jednym kliknięciem na liście <em>Umowy i protokoły</em>.
                      </div>
                    </div>
                  )}

                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-1">
                    <div className="font-bold text-indigo-950 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                      {MODEL_LABELS[record.warunkiFinansowe.modelRozliczenia]} ({items.length} etapów)
                    </div>
                    <p className="text-[11px] text-slate-700 leading-relaxed">{record.streszczeniePl}</p>
                    {(record.warunkiFinansowe.formaPlatnosci ||
                      record.warunkiFinansowe.kaucjaGwarancyjna ||
                      record.warunkiFinansowe.gwarancjaMiesiace ||
                      (record.zobowiazaniaIAlertyDlaRozliczenia?.length ?? 0) > 0) && (
                      <div className="pt-2 space-y-1.5 border-t border-indigo-200/70">
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                          {record.warunkiFinansowe.formaPlatnosci && (
                            <span className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-slate-800">
                              Płatność: {record.warunkiFinansowe.formaPlatnosci}
                            </span>
                          )}
                          {record.warunkiFinansowe.kaucjaGwarancyjna && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900">
                              Kaucja: {record.warunkiFinansowe.kaucjaGwarancyjna}
                            </span>
                          )}
                          {typeof record.warunkiFinansowe.gwarancjaMiesiace === 'number' && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900">
                              Gwarancja: {record.warunkiFinansowe.gwarancjaMiesiace} mies.
                            </span>
                          )}
                        </div>
                        {(record.zobowiazaniaIAlertyDlaRozliczenia?.length ?? 0) > 0 && (
                          <ul className="list-disc pl-4 space-y-0.5 text-[10px] text-slate-700">
                            {record.zobowiazaniaIAlertyDlaRozliczenia.slice(0, 4).map((ob, i) => (
                              <li key={i}>{ob}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-extrabold text-slate-900">
                      Przypisz umowę do budowy (wymagane)
                    </label>
                    <select
                      value={selectedSiteId}
                      onChange={(e) => setSelectedSiteId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                    >
                      <option value="">— Wybierz budowę —</option>
                      {constructionSites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    {rawAliasCandidate && selectedSiteObj && !isFieldOnly && canManageTemplates && (
                      aliasAlreadyExists ? (
                        <div className="flex items-center gap-1.5 pt-1 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Nazwa <strong>„{rawAliasCandidate}”</strong> jest już zapisana jako alias budowy{' '}
                            <strong>{selectedSiteObj.name}</strong>.
                          </span>
                        </div>
                      ) : (
                        <label className="flex items-start gap-2 pt-1 cursor-pointer text-[11px] text-slate-700">
                          <input
                            type="checkbox"
                            checked={addAliasChecked}
                            onChange={(e) => setAddAliasChecked(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                          />
                          <span>
                            Dopisz odczytaną nazwę <strong>„{rawAliasCandidate}”</strong> jako alias wybranej budowy
                          </span>
                        </label>
                      )
                    )}
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="space-y-3">
                  <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
                    <Crosshair className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>
                      Kliknij dowolne pole — na dokumencie po lewej podświetli się właściwy fragment umowy.
                    </span>
                  </div>

                  {mappingRegions && (
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-[11px] text-indigo-900 space-y-1">
                      <div className="flex items-center gap-1.5 font-bold">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600 shrink-0" />
                        <span>
                          {pendingFocusFieldId
                            ? 'Szukam wybranego paragrafu na skanie — zaznaczy się automatycznie…'
                            : 'Trwa jednorazowe mapowanie paragrafów na skanie…'}
                        </span>
                      </div>
                      <div className="h-1 rounded-full bg-indigo-200 overflow-hidden">
                        <div
                          style={{ width: `${mappingProgress}%` }}
                          className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                        />
                      </div>
                    </div>
                  )}

                  {blankFields.length === 0 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-1.5">
                      <div className="font-extrabold">
                        Dla tego zapisu nie wyodrębniono pól ze wzoru (0/0).
                      </div>
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        {record.dokument.typ === 'INNY_KONTEKSTOWY'
                          ? 'Dokument został zapisany jako pusty lub niepełny odczyt (INNY_KONTEKSTOWY / Nieznany kontrahent). Usuń ten wpis ikoną kosza w górnym rogu i wgraj skan ponownie — poprawiliśmy obsługę fallbacku modeli, żeby nie zapisywał pustego JSON-a.'
                          : 'Nie wykryto wykropkowanych miejsc do uzupełnienia w tym dokumencie.'}
                      </p>
                    </div>
                  )}

                  {settlementBlanks.length > 0 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3 space-y-2">
                      <div className="text-[10px] font-extrabold uppercase text-amber-950">
                        Kluczowe do rozliczania faktur ({settlementBlanks.length})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {settlementBlanks.map((field) => {
                          const isActive = activeHighlight?.fieldId === field.id;
                          return (
                            <div
                              key={field.id}
                              onClick={() => focusFieldOnScan(field)}
                              className={`rounded-lg p-1.5 transition ${
                                isActive ? 'bg-amber-200/70 ring-2 ring-amber-500' : ''
                              }`}
                            >
                              <label className="flex items-center justify-between gap-1 text-[10px] font-bold text-amber-950 mb-0.5 cursor-pointer">
                                <span className="truncate">
                                  {field.label} {field.paragraf ? `(${field.paragraf})` : ''}
                                </span>
                                <Crosshair className="w-3 h-3 text-amber-700 shrink-0 opacity-70" />
                              </label>
                              <input
                                type="text"
                                value={field.value ?? ''}
                                onFocus={() => focusFieldOnScan(field)}
                                onChange={(e) => handleBlankFieldChange(field, e.target.value)}
                                placeholder={
                                  field.target === 'UNIT_RATE_NET'
                                    ? 'np. 12,50'
                                    : field.target === 'CONTRACT_NUMBER'
                                      ? 'np. UM/01/11/2026'
                                      : 'Wpisz…'
                                }
                                className="w-full rounded border border-amber-300 bg-white px-2 py-1 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {formalBlanks.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                      <div className="text-[10px] font-extrabold uppercase text-slate-600">
                        Pozostałe pola formalne ({formalBlanks.length}) — można uzupełnić później
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {formalBlanks.map((field) => {
                          const isActive = activeHighlight?.fieldId === field.id;
                          return (
                            <div
                              key={field.id}
                              onClick={() => focusFieldOnScan(field)}
                              className={`rounded-lg p-1.5 transition ${
                                isActive ? 'bg-amber-100 ring-2 ring-amber-400' : ''
                              }`}
                            >
                              <label className="flex items-center justify-between gap-1 text-[10px] font-bold text-slate-700 mb-0.5 cursor-pointer">
                                <span className="truncate">
                                  {field.label} {field.paragraf ? `(${field.paragraf})` : ''}
                                </span>
                                <Crosshair className="w-3 h-3 text-slate-400 shrink-0" />
                              </label>
                              <input
                                type="text"
                                value={field.value ?? ''}
                                onFocus={() => focusFieldOnScan(field)}
                                onChange={(e) => handleBlankFieldChange(field, e.target.value)}
                                placeholder="—"
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400/40"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {wizardStep === 3 && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-[11px] border-collapse">
                      <thead className="bg-slate-100 text-slate-600">
                        <tr>
                          <th className="px-2 py-1.5 text-left w-7">Lp</th>
                          <th className="px-2 py-1.5 text-left">Etap</th>
                          <th className="px-2 py-1.5 text-right w-16">Ilość</th>
                          <th className="px-2 py-1.5 text-right w-20">Stawka</th>
                          <th className="px-2 py-1.5 text-right w-24">Netto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {items.map((it, idx) => (
                          <tr
                            key={`st-${idx}`}
                            onClick={() => focusStageOnScan(it, idx)}
                            className="hover:bg-amber-50/60 cursor-pointer"
                          >
                            <td className="px-2 py-1.5 font-mono text-slate-500">{it.lp || idx + 1}</td>
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                value={it.opis}
                                onFocus={() => focusStageOnScan(it, idx)}
                                onChange={(e) => handleItemChange(idx, 'opis', e.target.value)}
                                className="w-full bg-transparent focus:bg-white rounded px-1 py-0.5 focus:outline-none focus:ring-1 focus:ring-amber-400"
                              />
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono">
                              {it.ilosc ?? '—'} {it.jm ?? ''}
                            </td>
                            <td className="px-2 py-1.5 text-right">
                              <input
                                type="text"
                                value={it.cenaJednNetto ?? ''}
                                onFocus={() => focusStageOnScan(it, idx)}
                                onChange={(e) => handleItemChange(idx, 'cenaJednNetto', e.target.value)}
                                placeholder="brak"
                                className="w-16 text-right font-mono bg-amber-50 border border-amber-200 rounded px-1 py-0.5"
                              />
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono font-bold text-slate-900">
                              {fmtPln(it.wartoscNetto)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-extrabold text-slate-900">
                      Zasada protokołów odbioru w Rozliczeniach
                    </div>
                    {(
                      [
                        { code: 'WARN' as const, title: 'Przypominaj informacyjnie (zalecane)', desc: 'Nie blokuje spięcia — Biuro może zatwierdzić bez protokołu.' },
                        { code: 'NONE' as const, title: 'Nie wymagaj protokołów', desc: 'Rozlicza faktury bezpośrednio z etapami umowy.' },
                        { code: 'REQUIRED' as const, title: 'Wymagaj skanu protokołu odbioru', desc: 'Blokuje zamknięcie spięcia do wgrania protokołu.' },
                      ]
                    ).map((opt) => (
                      <label
                        key={opt.code}
                        className={`rounded-xl border p-2 flex items-start gap-2 cursor-pointer ${
                          protocolPolicy === opt.code
                            ? 'border-indigo-500 bg-indigo-50'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          checked={protocolPolicy === opt.code}
                          onChange={() => setProtocolPolicy(opt.code)}
                          className="mt-0.5"
                        />
                        <div>
                          <div className="font-bold text-slate-900">{opt.title}</div>
                          <div className="text-[10px] text-slate-600">{opt.desc}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <footer className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
              <div>
                {wizardStep > 1 && (
                  <button
                    type="button"
                    onClick={() => setWizardStep((s) => (s === 3 ? 2 : 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Wstecz
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving || !selectedSiteObj}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 disabled:opacity-50 text-emerald-800 text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Zapisz
                </button>
                {wizardStep < 3 ? (
                  <button
                    type="button"
                    disabled={wizardStep === 1 && !selectedSiteId}
                    onClick={() => setWizardStep((s) => (s === 1 ? 2 : 3))}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Dalej
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={saving || !selectedSiteObj}
                    onClick={() => void handleSave()}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    Zatwierdź i zapisz umowę
                  </button>
                )}
              </div>
            </footer>
          </div>
        </div>

        {/* Centered confirmation dialog: Ask user before mapping PNG/JPG scan */}
        {askMappingField && !mappingRegions && (
          <div className="fixed inset-0 z-[105] bg-slate-950/45 backdrop-blur-[1px] flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                <span className="p-2 rounded-xl bg-amber-100 text-amber-800 shrink-0">
                  <Crosshair className="w-5 h-5" />
                </span>
                <div className="space-y-1">
                  <h4 className="text-sm font-black text-slate-900">
                    Zmapować dokument?
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Aby podświetlić pole <strong>„{askMappingField.label}”</strong> (oraz pozostałe pola) na tym skanie, mogę raz zmapować paragrafy przez AI i zapisać ich pozycje w JSON umowy.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDeclinedMappingForDoc(record.meta.documentId);
                    setAskMappingField(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Nie
                </button>
                <button
                  type="button"
                  onClick={() => void runRegionMapping(askMappingField.id)}
                  className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer"
                >
                  Tak, zmapuj
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Centered progress bar overlay while mapping paragraphs */}
        {mappingRegions && (
          <div className="fixed inset-0 z-[110] bg-slate-950/45 backdrop-blur-[1px] flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white border border-indigo-200 shadow-2xl p-5 space-y-3 text-center">
              <Loader2 className="w-7 h-7 animate-spin text-indigo-600 mx-auto" />
              <div className="space-y-1">
                <div className="text-sm font-black text-slate-900">
                  Mapuję paragrafy na skanie…
                </div>
                <div className="text-[11px] text-slate-500">
                  {pendingFocusFieldId
                    ? 'Po zakończeniu wybrane pole podświetli się automatycznie i zapisze w JSON.'
                    : 'Pozycje zapiszą się raz w JSON umowy.'}
                </div>
              </div>
              <div className="space-y-1">
                <div className="h-2.5 w-full rounded-full bg-indigo-100 overflow-hidden">
                  <div
                    style={{ width: `${mappingProgress}%` }}
                    className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                  />
                </div>
                <div className="text-[11px] font-mono font-bold text-indigo-700">
                  {mappingProgress}%
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function x1OrZero(v: number): number {
  return Number.isFinite(v) ? v : 0;
}
