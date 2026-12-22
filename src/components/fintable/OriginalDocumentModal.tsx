'use client';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkPlus,
  CheckCircle2,
  Code2,
  Crosshair,
  FileText,
  LayoutPanelLeft,
  Loader2,
  MapPin,
  Maximize,
  Maximize2,
  Minimize,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RefreshCw,
  RotateCw,
  Scissors,
  Search,
  Send,
  Trash2,
  Upload,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { auth } from '@/lib/fintable/firebase';
import {
  getDocumentOriginalFile,
  saveDocumentOriginalFile,
  type StoredDocumentFile,
} from '@/lib/fintable/documentImageStore';
import {
  computeFocusTransformForBbox,
  cropRegionsFromImageDataUrl,
  renderPdfFirstPageToDataUrl,
  splitDataUrl,
} from '@/lib/fintable/imageCropper';
import type {
  BoundingBox,
  ConstructionSite,
  ContractorTemplate,
  CustomMetadataRule,
  EmployeeProfile,
  EmployeeSignatureReference,
  IncomingDocumentRecord,
  ModalLoupeInspectionResult,
  PhysicalSignatureVerification,
  SignaturePolicyConfig,
  SuggestedVisualBookmark,
  VisualCommandBookmark,
  VisualCropRegion,
  VisualSchemaCandidate,
} from '@/lib/fintable/types';
import {
  buildSchemaCandidatesForDocument,
  formatBookmarkAsJsonSpec,
  getApplicableBookmarks,
  isElectronicKsefDocument,
} from '@/lib/fintable/visualBookmarks';
import { CutoutSignatureActionPanel } from './CutoutSignatureActionPanel';

export interface OriginalPreviewRequest {
  documentId: string;
  documentNumber: string;
  supplierName?: string;
  supplierNip?: string;
  templateId?: string;
  highlightLabel?: string;
  highlightBbox?: BoundingBox;
  fallbackDataUrl?: string | null;
  fallbackMimeType?: string;
  initialLoupeOpen?: boolean;
}

interface OriginalDocumentModalProps {
  request: OriginalPreviewRequest | null;
  onClose: () => void;
  record?: IncomingDocumentRecord | null;
  template?: ContractorTemplate | null;
  bookmarks?: VisualCommandBookmark[];
  onSaveBookmark?: (bookmark: VisualCommandBookmark, alsoAddTemplateRule?: CustomMetadataRule) => void;
  onUpdateBookmarkRegions?: (
    bookmarkId: string,
    regions: { label: string; bbox: BoundingBox }[]
  ) => void;
  onDeleteBookmark?: (bookmarkId: string) => void;
  onScanAttached?: (info: {
    documentId: string;
    fileName: string;
    mimeType: string;
    savedAtIso: string;
  }) => void;
  employees?: EmployeeProfile[];
  onAddEmployee?: (
    employee: Omit<EmployeeProfile, 'id' | 'signatureReferences' | 'createdAtIso'>
  ) => EmployeeProfile;
  onAddSignatureToEmployee?: (employeeId: string, ref: EmployeeSignatureReference) => void;
  onVerifyPhysicalSignature?: (
    documentId: string,
    verification: PhysicalSignatureVerification
  ) => void;
  onOpenInWorkspace?: (documentId: string) => void;
  onAddCustomRuleToTemplate?: (rule: CustomMetadataRule) => Promise<void> | void;
  constructionSites?: ConstructionSite[];
  onAssignSiteFromLoupe?: (params: {
    siteId: string;
    siteName: string;
    rawText: string;
    addAlias: boolean;
    rule?: CustomMetadataRule;
  }) => Promise<void> | void;
  signaturePolicy?: SignaturePolicyConfig;
  canApproveSignatures?: boolean;
  activeOperatorName?: string;
}

const SITE_HINT_REGEX = /budow|komentarz|uwag|dostaw|przeznacz|projekt|obiekt|adres|lokalizacj|miejsce/i;

function slugifyFieldKey(raw: string): string {
  const ascii = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const words = ascii.split(/\s+/).filter(Boolean).slice(0, 4);
  if (words.length === 0) return 'customField';
  return words
    .map((w, idx) => (idx === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join('');
}

function buildLoupeRuleFromRegion(params: {
  label: string;
  bbox: BoundingBox;
  query?: string;
}): CustomMetadataRule {
  const cleanLabel = params.label.trim() || 'Wskazane pole';
  const combined = `${cleanLabel} ${params.query ?? ''}`;
  const isSite = SITE_HINT_REGEX.test(combined);
  const fieldKey = isSite ? 'constructionSiteLocation' : slugifyFieldKey(cleanLabel);
  return {
    fieldKey,
    label: cleanLabel.slice(0, 120),
    dataType: 'string',
    verbalInstruction: params.query?.trim()
      ? `Odczytaj wartość z obszaru „${cleanLabel}” (pytanie: ${params.query.trim()}).`
      : `Odczytaj wartość z obszaru „${cleanLabel}”.`,
    regionHint: params.bbox,
  };
}

function extractAliasCandidateFromLoupe(label: string, answer?: string): string {
  const fromColon = label.includes(':') ? label.split(':').slice(1).join(':').trim() : '';
  if (fromColon && fromColon.length >= 2 && fromColon.length <= 48) return fromColon;
  const src = answer ?? '';
  const quoted = [...src.matchAll(/[„"']([^„"']{2,40})[”"']/g)].map((m) => m[1].trim());
  const nonLabelQuotes = quoted.filter(
    (q) => !/^(komentarz|uwagi|budowa|miejsce dostawy|odbiorca|nabywca|wz|fv)$/i.test(q)
  );
  if (nonLabelQuotes.length > 0) return nonLabelQuotes[nonLabelQuotes.length - 1];
  return label.trim().slice(0, 48);
}

interface LoupeHistoryEntry {
  id: string;
  query: string;
  route: 'CUT_FROM_SCHEMA' | 'VISION_SCAN_FLASH_LITE';
  found: boolean;
  regionCount: number;
  durationMs: number;
}

const MIN_SCALE = 0.5;
const MAX_SCALE = 5;

const PAPER_QUICK_STARTER_PROMPTS = [
  {
    label: 'Fizyczne podpisy',
    query: 'Pokaż czy są fizyczne, odręczne podpisy na dokumencie (wystawca i odbiorca).',
  },
  {
    label: 'Pieczątka / odbiór',
    query: 'Sprawdź czy na dokumencie jest pieczątka firmowa lub magazynowa i pokaż ją na wycinku.',
  },
  {
    label: 'Komentarz / budowa',
    query: 'Znajdź komentarz, adnotację o budowie lub miejscu dostawy na dokumencie.',
  },
];

const KSEF_QUICK_STARTER_PROMPTS = [
  {
    label: 'Komentarz / budowa',
    query: 'Znajdź komentarz, adnotację o budowie lub dodatkowy opis na e-fakturze KSeF.',
  },
  {
    label: 'Podsumowanie VAT',
    query: 'Pokaż blok podsumowania stawek podatku VAT i kwoty należności ogółem.',
  },
  {
    label: 'Numer KSeF / dane',
    query: 'Pokaż numer KSeF, datę wystawienia i dane nabywcy na dokumencie.',
  },
];

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Nie udało się odczytać wybranego pliku.'));
    reader.readAsDataURL(file);
  });
}

export const OriginalDocumentModal: React.FC<OriginalDocumentModalProps> = ({
  request,
  onClose,
  record = null,
  template = null,
  bookmarks = [],
  onSaveBookmark,
  onUpdateBookmarkRegions,
  onDeleteBookmark,
  onScanAttached,
  employees = [],
  onAddEmployee,
  onAddSignatureToEmployee,
  onVerifyPhysicalSignature,
  onOpenInWorkspace,
  onAddCustomRuleToTemplate,
  constructionSites = [],
  onAssignSiteFromLoupe,
  signaturePolicy,
  canApproveSignatures = true,
  activeOperatorName,
}) => {
  const [file, setFile] = useState<StoredDocumentFile | null>(null);
  const [renderImageUrl, setRenderImageUrl] = useState<string | null>(null);
  const [preferNativePdf, setPreferNativePdf] = useState(false);
  const [loading, setLoading] = useState(false);
  const [attachingFile, setAttachingFile] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Canvas transform state
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Lupa AI Command OS state (2 clean tabs only: Lupa & Zakładki)
  const [loupeOpen, setLoupeOpen] = useState(true);
  const [osPanel, setOsPanel] = useState<'cutouts' | 'bookmarks'>('cutouts');
  const [showBookmarkSaver, setShowBookmarkSaver] = useState(false);
  const [commandInput, setCommandInput] = useState('');
  const [isInspecting, setIsInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [result, setResult] = useState<ModalLoupeInspectionResult | null>(null);
  const [cutoutsById, setCutoutsById] = useState<Record<string, string>>({});
  const [activeRegionId, setActiveRegionId] = useState<string | null>(null);
  const [lastQuery, setLastQuery] = useState<string | undefined>(undefined);
  const [lastBookmarkId, setLastBookmarkId] = useState<string | undefined>(undefined);
  const [history, setHistory] = useState<LoupeHistoryEntry[]>([]);
  const [addedRuleLabel, setAddedRuleLabel] = useState<string | null>(null);
  const [showSiteAssigner, setShowSiteAssigner] = useState(false);
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [siteAliasDraft, setSiteAliasDraft] = useState('');
  const [isAssigningSite, setIsAssigningSite] = useState(false);

  useEffect(() => {
    setAddedRuleLabel(null);
    setShowSiteAssigner(false);
    setSelectedSiteId('');
    setSiteAliasDraft('');
    setIsAssigningSite(false);
  }, [result, activeRegionId]);

  // Bookmark save/edit & natural-language creator state
  const [draftBookmarkName, setDraftBookmarkName] = useState('');
  const [draftBookmarkScope, setDraftBookmarkScope] = useState<'SUPPLIER' | 'GLOBAL'>('SUPPLIER');
  const [draftAlsoSyncTemplate, setDraftAlsoSyncTemplate] = useState(true);
  const [showDraftJson, setShowDraftJson] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [expandedBookmarkJsonId, setExpandedBookmarkJsonId] = useState<string | null>(null);
  const [showSchemaZones, setShowSchemaZones] = useState(false);

  // Manual "+ Nowa zakładka" natural-language compiler state
  const [showNewBookmarkForm, setShowNewBookmarkForm] = useState(false);
  const [newBookmarkProse, setNewBookmarkProse] = useState('');
  const [isCompilingBookmark, setIsCompilingBookmark] = useState(false);
  const [compiledManualDraft, setCompiledManualDraft] = useState<SuggestedVisualBookmark | null>(
    null
  );
  const [manualDraftScope, setManualDraftScope] = useState<'SUPPLIER' | 'GLOBAL'>('GLOBAL');

  const modalContainerRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const attachInputRef = useRef<HTMLInputElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      const el = modalContainerRef.current;
      if (next) {
        if (el && typeof el.requestFullscreen === 'function' && !document.fullscreenElement) {
          el.requestFullscreen().catch(() => {
            // Iframe or browser may disallow native Fullscreen API; viewport-100% fullscreen still applies
          });
        }
      } else if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {
          // Ignore exit errors
        });
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement) {
        // Keep sync when user exits native fullscreen via browser Esc
        setIsFullscreen((prev) => (prev ? false : prev));
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    if (!request && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {
        // Ignore
      });
    }
    if (!request) setIsFullscreen(false);
  }, [request]);

  const effectiveSupplierNip =
    request?.supplierNip || record?.dostawca?.nip || template?.contractorNip || undefined;
  const effectiveSupplierName =
    request?.supplierName || record?.dostawca?.nazwa || template?.contractorName || undefined;
  const effectiveTemplateId =
    request?.templateId || record?.meta?.templateId || template?.id || undefined;
  const effectiveDocumentType = record?.dokument?.typ || template?.documentType || undefined;
  const isKsefInvoice = useMemo(
    () => isElectronicKsefDocument(record, template),
    [record, template]
  );

  const applicableBookmarks = useMemo(
    () =>
      getApplicableBookmarks(
        bookmarks,
        effectiveSupplierNip,
        effectiveTemplateId,
        effectiveDocumentType,
        { isKsef: isKsefInvoice }
      ),
    [bookmarks, effectiveSupplierNip, effectiveTemplateId, effectiveDocumentType, isKsefInvoice]
  );

  const cutReadyBookmarks = useMemo(
    () => applicableBookmarks.filter((bm) => bm.defaultRegions.length > 0),
    [applicableBookmarks]
  );

  const schemaCandidates = useMemo(
    () =>
      buildSchemaCandidatesForDocument({
        record,
        template,
        bookmarks,
      }),
    [record, template, bookmarks]
  );

  const nonBookmarkSchemaCandidates = useMemo(
    () => schemaCandidates.filter((c) => c.kind !== 'BOOKMARK'),
    [schemaCandidates]
  );

  const resetView = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setRotation(0);
  }, []);

  const focusOnBbox = useCallback((bbox: BoundingBox) => {
    const vp = viewportRef.current;
    const img = imgRef.current;
    if (!vp || !img) return;
    const imgW = img.clientWidth || img.naturalWidth || 800;
    const imgH = img.clientHeight || img.naturalHeight || 1100;
    const tr = computeFocusTransformForBbox(bbox, imgW, imgH, vp.clientWidth, vp.clientHeight);
    setRotation(0);
    setScale(tr.scale);
    setOffset({ x: tr.x, y: tr.y });
  }, []);

  // Load stored scan from IndexedDB whenever request changes
  useEffect(() => {
    if (!request) {
      setFile(null);
      setRenderImageUrl(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setPreferNativePdf(false);
    setLoupeOpen(request.initialLoupeOpen ?? true);
    setOsPanel('cutouts');
    setShowBookmarkSaver(false);
    setResult(null);
    setCutoutsById({});
    setInspectError(null);
    setSavedNotice(null);
    setActiveRegionId(null);
    setLastQuery(undefined);
    setLastBookmarkId(undefined);
    setHistory([]);
    setShowNewBookmarkForm(false);
    setCompiledManualDraft(null);
    resetView();

    getDocumentOriginalFile(request.documentId).then(async (stored) => {
      if (cancelled) return;
      if (stored) {
        setFile(stored);
        setLoading(false);
        return;
      }
      if (request.fallbackDataUrl) {
        setFile({
          documentId: request.documentId,
          dataUrl: request.fallbackDataUrl,
          mimeType: request.fallbackMimeType || 'image/png',
          fileName: request.documentNumber,
          savedAtIso: new Date().toISOString(),
        });
        setLoading(false);
        return;
      }
      const storagePath = typeof record?.polaDodatkowe?.storagePath === 'string' ? record.polaDodatkowe.storagePath : '';
      if (storagePath) {
        try {
          const token = auth.currentUser ? await auth.currentUser.getIdToken() : null;
          const res = await fetch(
            `/api/shared/document-preview?path=${encodeURIComponent(storagePath)}`,
            token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
          );
          if (res.ok) {
            const blob = await res.blob();
            const mimeType = blob.type || record?.meta?.originalMimeType || 'image/jpeg';
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result ?? ''));
              reader.onerror = () => reject(new Error('Błąd odczytu pliku.'));
              reader.readAsDataURL(blob);
            });
            if (!cancelled && dataUrl) {
              const fetched = {
                documentId: request.documentId,
                dataUrl,
                mimeType,
                fileName: record?.meta?.originalFileName || request.documentNumber,
                savedAtIso: new Date().toISOString(),
              };
              setFile(fetched);
              void saveDocumentOriginalFile(fetched);
              setLoading(false);
              return;
            }
          }
        } catch {
          // ignore
        }
      }
      if (!cancelled) {
        setFile(null);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [request, record, resetView]);

  // Produce raster image URL for canvas cutouts & bbox overlays (even for PDFs via pdfjs-dist)
  useEffect(() => {
    if (!file) {
      setRenderImageUrl(null);
      return;
    }
    const isPdfFile =
      file.mimeType === 'application/pdf' || file.dataUrl.startsWith('data:application/pdf');
    if (!isPdfFile) {
      setRenderImageUrl(file.dataUrl);
      return;
    }
    let cancelled = false;
    renderPdfFirstPageToDataUrl(file.dataUrl)
      .then((pngUrl) => {
        if (!cancelled) setRenderImageUrl(pngUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setRenderImageUrl(null);
          setPreferNativePdf(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  // Slice crisp <canvas> cutouts whenever result.regions or renderImageUrl updates
  useEffect(() => {
    if (!renderImageUrl || !result || result.regions.length === 0) {
      setCutoutsById({});
      return;
    }
    let cancelled = false;
    cropRegionsFromImageDataUrl(renderImageUrl, result.regions, 0.018)
      .then((crops) => {
        if (!cancelled) setCutoutsById(crops);
      })
      .catch(() => {
        if (!cancelled) setCutoutsById({});
      });
    return () => {
      cancelled = true;
    };
  }, [renderImageUrl, result]);

  // Keyboard shortcuts (guarded so typing inside command input never triggers zoom/reset)
  useEffect(() => {
    if (!request) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFullscreen) {
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
          setIsFullscreen(false);
        } else {
          onClose();
        }
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (e.key === '+' || e.key === '=') {
        setScale((s) => Math.min(MAX_SCALE, Number((s * 1.2).toFixed(2))));
      }
      if (e.key === '-') {
        setScale((s) => Math.max(MIN_SCALE, Number((s / 1.2).toFixed(2))));
      }
      if (e.key === '0') resetView();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [request, onClose, resetView, isFullscreen, toggleFullscreen]);

  // Non-passive wheel zoom toward cursor on the document viewport
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !request) return;

    const handleWheel = (e: WheelEvent) => {
      if (preferNativePdf) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left - rect.width / 2;
      const cursorY = e.clientY - rect.top - rect.height / 2;
      const zoomFactor = e.deltaY < 0 ? 1.15 : 1 / 1.15;

      setScale((prevScale) => {
        const nextScale = Math.max(
          MIN_SCALE,
          Math.min(MAX_SCALE, Number((prevScale * zoomFactor).toFixed(3)))
        );
        const ratio = nextScale / prevScale;
        setOffset((prevOffset) => ({
          x: cursorX - (cursorX - prevOffset.x) * ratio,
          y: cursorY - (cursorY - prevOffset.y) * ratio,
        }));
        return nextScale;
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [request, file, preferNativePdf]);

  const handleAttachScanFile = async (selectedFile: File | null) => {
    if (!selectedFile || !request) return;
    setAttachingFile(true);
    setInspectError(null);
    try {
      const dataUrl = await fileToDataUrl(selectedFile);
      const stored: StoredDocumentFile = {
        documentId: request.documentId,
        dataUrl,
        mimeType: selectedFile.type || 'image/png',
        fileName: selectedFile.name,
        savedAtIso: new Date().toISOString(),
      };
      await saveDocumentOriginalFile(stored);
      setFile(stored);
      setPreferNativePdf(false);
      resetView();
      onScanAttached?.({
        documentId: stored.documentId,
        fileName: stored.fileName,
        mimeType: stored.mimeType,
        savedAtIso: stored.savedAtIso,
      });
    } catch (err) {
      setInspectError(
        err instanceof Error ? err.message : 'Nie udało się podpiąć pliku skanu.'
      );
    } finally {
      setAttachingFile(false);
    }
  };

  const runLoupeCommand = useCallback(
    async (opts: {
      query: string;
      forceVisionRescan?: boolean;
      directCandidate?: VisualSchemaCandidate;
    }) => {
      const q = opts.query.trim();
      if (!q || !request) return;
      const activeDataUrl = renderImageUrl || file?.dataUrl;
      if (!activeDataUrl && !opts.directCandidate?.regions.length) {
        setInspectError('Najpierw podepnij plik skanu, aby Lupa AI mogła go przeszukać.');
        return;
      }

      setIsInspecting(true);
      setInspectError(null);
      setSavedNotice(null);
      setShowDraftJson(false);

      try {
        // Fast 0-latency local CUT when clicking a bookmark/schema zone directly that already has regions
        if (
          opts.directCandidate &&
          !opts.forceVisionRescan &&
          opts.directCandidate.regions.length > 0
        ) {
          const directRegions: VisualCropRegion[] = opts.directCandidate.regions.map((r, idx) => ({
            id: `cut_${opts.directCandidate!.id}_${idx + 1}`,
            label: r.label,
            bbox: r.bbox,
            source: 'SCHEMA_CUT',
          }));
          const localRes: ModalLoupeInspectionResult = {
            route: 'CUT_FROM_SCHEMA',
            decisionModel: 'direct-bookmark',
            decisionConfidence: 100,
            decisionRationale: `Uruchomiono zapisaną zakładkę „${opts.directCandidate.name}” — natychmiastowe wycięcie ze schematu (0 zł AI).`,
            visionModelUsed: '0 zł AI (wycinek ze schematu)',
            matchedCandidateId: opts.directCandidate.id,
            matchedBookmarkId: opts.directCandidate.bookmarkId,
            answer: `Wycięto ${directRegions.length} ${
              directRegions.length === 1 ? 'fragment' : 'fragmenty'
            } z zapisanego schematu „${opts.directCandidate.name}”. Jeśli szukany element jest w innym miejscu, kliknij poniżej „Przeszukaj cały dokument” lub wpisz „tam nie ma, przeszukaj dokument”.`,
            found: true,
            regions: directRegions,
            durationMs: 2,
          };
          setResult(localRes);
          setOsPanel('cutouts');
          setLastQuery(q);
          setLastBookmarkId(opts.directCandidate.bookmarkId);
          setActiveRegionId(directRegions[0]?.id ?? null);
          if (directRegions[0]) focusOnBbox(directRegions[0].bbox);
          setHistory((prev) => [
            {
              id: `h_${Date.now()}`,
              query: q,
              route: 'CUT_FROM_SCHEMA',
              found: true,
              regionCount: directRegions.length,
              durationMs: 2,
            },
            ...prev.slice(0, 5),
          ]);
          setIsInspecting(false);
          return;
        }

        const imageParts = activeDataUrl ? splitDataUrl(activeDataUrl, file?.mimeType) : null;
        const response = await fetch('/api/fintable/loupe/inspect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: q,
            imageBase64: imageParts?.base64,
            mimeType: imageParts?.mimeType || 'image/png',
            candidates: schemaCandidates,
            forceVisionRescan: Boolean(opts.forceVisionRescan),
            directCandidateId: opts.directCandidate?.id,
            previousQuery: lastQuery,
            previousRoute: result?.route,
            documentContext: {
              documentNumber: request.documentNumber,
              documentType: record?.dokument?.typ || template?.documentType,
              sellerName: effectiveSupplierName,
              sellerNip: effectiveSupplierNip,
            },
          }),
        });

        const data = (await response.json()) as ModalLoupeInspectionResult & { error?: string };
        if (!response.ok) {
          throw new Error(data.error || 'Nie udało się wykonać polecenia Lupy AI.');
        }

        setResult(data);
        setOsPanel('cutouts');
        setShowBookmarkSaver(false);
        setLastQuery(opts.forceVisionRescan && lastQuery ? lastQuery : q);
        if (data.matchedBookmarkId) {
          setLastBookmarkId(data.matchedBookmarkId);
        } else if (!opts.forceVisionRescan && !opts.directCandidate) {
          setLastBookmarkId(undefined);
        }

        if (data.suggestedBookmark) {
          setDraftBookmarkName(data.suggestedBookmark.name);
          setDraftBookmarkScope(effectiveSupplierNip ? 'SUPPLIER' : 'GLOBAL');
          setDraftAlsoSyncTemplate(Boolean(template));
        }

        if (data.regions.length > 0) {
          setActiveRegionId(data.regions[0].id);
          focusOnBbox(data.regions[0].bbox);
        } else {
          setActiveRegionId(null);
        }

        setHistory((prev) => [
          {
            id: `h_${Date.now()}`,
            query: q,
            route: data.route,
            found: data.found,
            regionCount: data.regions.length,
            durationMs: data.durationMs,
          },
          ...prev.slice(0, 5),
        ]);
      } catch (err) {
        setInspectError(
          err instanceof Error ? err.message : 'Błąd komunikacji z serwerem Lupy AI.'
        );
      } finally {
        setIsInspecting(false);
      }
    },
    [
      request,
      renderImageUrl,
      file,
      schemaCandidates,
      lastQuery,
      result?.route,
      record?.dokument?.typ,
      template,
      effectiveSupplierName,
      effectiveSupplierNip,
      focusOnBbox,
    ]
  );

  const handleSaveProposedBookmark = () => {
    if (!result?.suggestedBookmark || !onSaveBookmark) return;
    const cleanName = draftBookmarkName.trim() || result.suggestedBookmark.name;
    const savedRegions = result.regions.map((r) => ({ label: r.label, bbox: r.bbox }));
    const customRule: CustomMetadataRule | undefined =
      draftAlsoSyncTemplate && template && result.suggestedBookmark.customRule
        ? {
            ...result.suggestedBookmark.customRule,
            label: cleanName,
            ...(savedRegions[0]?.bbox ? { regionHint: savedRegions[0].bbox } : {}),
          }
        : undefined;

    const newBm: VisualCommandBookmark = {
      id: `vbm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      summary: result.suggestedBookmark.summary,
      commandTriggers: Array.from(
        new Set([
          cleanName.toLowerCase(),
          ...result.suggestedBookmark.commandTriggers.map((t) => t.toLowerCase()),
        ])
      ).slice(0, 8),
      searchPrompt: result.suggestedBookmark.searchPrompt,
      defaultRegions: savedRegions,
      scope: draftBookmarkScope,
      ...(draftBookmarkScope === 'SUPPLIER'
        ? {
            contractorNip: effectiveSupplierNip,
            contractorName: effectiveSupplierName,
            templateId: effectiveTemplateId,
          }
        : {}),
      ...(effectiveDocumentType ? { documentType: effectiveDocumentType } : {}),
      ...(customRule ? { customRule } : {}),
      createdAtIso: new Date().toISOString(),
    };

    onSaveBookmark(newBm, customRule);
    setLastBookmarkId(newBm.id);
    setSavedNotice(
      `Zapisano zakładkę „${newBm.name}” (${savedRegions.length} ${
        savedRegions.length === 1 ? 'wycinek' : 'wycinki'
      }${customRule ? ' + reguła JSON wzorca' : ''}).`
    );
  };

  const handleUpdateExistingBookmark = () => {
    if (!lastBookmarkId || !result || result.regions.length === 0 || !onUpdateBookmarkRegions) {
      return;
    }
    const targetBm = bookmarks.find((b) => b.id === lastBookmarkId);
    onUpdateBookmarkRegions(
      lastBookmarkId,
      result.regions.map((r) => ({ label: r.label, bbox: r.bbox }))
    );
    setSavedNotice(
      `Zaktualizowano zapisane wycinki w zakładce „${targetBm?.name || 'zakładka'}” (${
        result.regions.length
      } miejsc). Kolejne uruchomienie użyje CUT za 0 zł AI.`
    );
  };

  const handleCompileManualBookmark = async () => {
    const prose = newBookmarkProse.trim();
    if (!prose) return;
    setIsCompilingBookmark(true);
    setInspectError(null);
    try {
      const res = await fetch('/api/fintable/loupe/compile-bookmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ naturalText: prose }),
      });
      const data = (await res.json()) as {
        compiled?: SuggestedVisualBookmark;
        error?: string;
      };
      if (!res.ok || !data.compiled) {
        throw new Error(data.error || 'Nie udało się skompilować zakładki.');
      }
      setCompiledManualDraft(data.compiled);
      setManualDraftScope(effectiveSupplierNip ? 'SUPPLIER' : 'GLOBAL');
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Błąd kompilacji zakładki.');
    } finally {
      setIsCompilingBookmark(false);
    }
  };

  const handleConfirmManualBookmark = () => {
    if (!compiledManualDraft || !onSaveBookmark) return;
    const newBm: VisualCommandBookmark = {
      id: `vbm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: compiledManualDraft.name,
      summary: compiledManualDraft.summary,
      commandTriggers: compiledManualDraft.commandTriggers,
      searchPrompt: compiledManualDraft.searchPrompt,
      defaultRegions: [],
      scope: manualDraftScope,
      ...(manualDraftScope === 'SUPPLIER'
        ? {
            contractorNip: effectiveSupplierNip,
            contractorName: effectiveSupplierName,
            templateId: effectiveTemplateId,
          }
        : {}),
      ...(effectiveDocumentType ? { documentType: effectiveDocumentType } : {}),
      ...(compiledManualDraft.customRule ? { customRule: compiledManualDraft.customRule } : {}),
      createdAtIso: new Date().toISOString(),
    };
    onSaveBookmark(newBm);
    setNewBookmarkProse('');
    setCompiledManualDraft(null);
    setShowNewBookmarkForm(false);
    setSavedNotice(`Dodano zakładkę „${newBm.name}”. Kliknij ją, aby uruchomić wyszukiwanie i zapisać wycinek.`);
  };

  if (!request) return null;

  const isPdf =
    file?.mimeType === 'application/pdf' || file?.dataUrl.startsWith('data:application/pdf');
  const showInteractiveImage = Boolean(renderImageUrl && (!isPdf || !preferNativePdf));

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!showInteractiveImage || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    setOffset({
      x: dragStartRef.current.origX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.origY + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer already released
    }
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const zoomStep = (dir: 1 | -1) => {
    setScale((prev) =>
      Math.max(
        MIN_SCALE,
        Math.min(MAX_SCALE, Number((dir > 0 ? prev * 1.25 : prev / 1.25).toFixed(2)))
      )
    );
  };

  const rowBbox = request.highlightBbox;
  const activeMatchedBookmark = lastBookmarkId
    ? bookmarks.find((b) => b.id === lastBookmarkId)
    : undefined;

  const draftPreviewJson = result?.suggestedBookmark
    ? {
        nazwaZakladki: draftBookmarkName.trim() || result.suggestedBookmark.name,
        zasieg: draftBookmarkScope === 'SUPPLIER' ? 'DOSTAWCA_SCHEMAT' : 'GLOBALNA',
        ...(draftBookmarkScope === 'SUPPLIER' && effectiveSupplierNip
          ? { nipDostawcy: effectiveSupplierNip }
          : {}),
        streszczenie: result.suggestedBookmark.summary,
        poleceniaWyzwalajace: result.suggestedBookmark.commandTriggers,
        zapisaneWycinkiCut: result.regions.map((r, i) => ({
          nr: i + 1,
          etykieta: r.label,
          bbox: r.bbox,
        })),
        ...(draftAlsoSyncTemplate && template && result.suggestedBookmark.customRule
          ? {
              regulaWzorcaJson: {
                klucz: result.suggestedBookmark.customRule.fieldKey,
                typ: result.suggestedBookmark.customRule.dataType,
              },
            }
          : {}),
      }
    : null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 backdrop-blur-xs ${
        isFullscreen ? 'p-0' : 'p-1.5 sm:p-3'
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isFullscreen) onClose();
      }}
    >
      <input
        ref={attachInputRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          void handleAttachScanFile(picked);
          e.target.value = '';
        }}
      />

      <div
        ref={modalContainerRef}
        className={`flex flex-col overflow-hidden bg-white shadow-2xl ${
          isFullscreen
            ? 'h-screen w-screen max-w-none rounded-none border-0'
            : 'h-[96vh] w-[98vw] max-w-none rounded-xl border border-slate-200'
        }`}
      >
        {/* Top toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 shrink-0 text-blue-700" />
              <h3 className="truncate text-sm font-semibold text-slate-900">
                Oryginał: {request.documentNumber}
              </h3>
              {effectiveSupplierName && (
                <span className="truncate text-xs text-slate-500">· {effectiveSupplierName}</span>
              )}
              {effectiveSupplierNip && (
                <span className="hidden sm:inline text-xs font-mono text-slate-400">
                  · NIP {effectiveSupplierNip}
                </span>
              )}
            </div>
            {request.highlightLabel && (
              <p className="mt-0.5 truncate text-xs text-amber-800">
                Podświetlona pozycja: <span className="font-medium">{request.highlightLabel}</span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onOpenInWorkspace && record && (
              <button
                type="button"
                onClick={() => {
                  if (document.fullscreenElement) {
                    document.exitFullscreen().catch(() => {});
                  }
                  onClose();
                  onOpenInWorkspace(request.documentId);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
                title="Otwórz pełny widok kartki dokumentu z fiszkami (Pozycje, Matematyka, Metadane, Lupa AI)"
              >
                <LayoutPanelLeft className="h-3.5 w-3.5" />
                Otwórz kartkę i fiszki
              </button>
            )}
            {file && isPdf && renderImageUrl && (
              <button
                type="button"
                onClick={() => setPreferNativePdf((v) => !v)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                {preferNativePdf ? 'Widok Lupy (str. 1)' : 'Widok natywny PDF'}
              </button>
            )}

            {showInteractiveImage && (
              <>
                <button
                  type="button"
                  onClick={() => zoomStep(-1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  title="Oddal (-)"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="min-w-[48px] text-center text-xs font-medium text-slate-700 tabular-nums">
                  {Math.round(scale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => zoomStep(1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  title="Przybliż (+)"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={resetView}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  title="Dopasuj do okna (0)"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  Dopasuj
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  title="Obróć o 90°"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                isFullscreen
                  ? 'border-blue-700 bg-blue-700 text-white hover:bg-blue-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
              title={isFullscreen ? 'Wyjdź z pełnego ekranu (F / Esc)' : 'Pełny ekran (F)'}
            >
              {isFullscreen ? (
                <>
                  <Minimize className="h-3.5 w-3.5" />
                  Zmniejsz
                </>
              ) : (
                <>
                  <Maximize className="h-3.5 w-3.5" />
                  Pełny ekran
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setLoupeOpen((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                loupeOpen
                  ? 'border-violet-700 bg-violet-700 text-white hover:bg-violet-800'
                  : 'border-violet-300 bg-white text-violet-800 hover:bg-violet-50'
              }`}
            >
              {loupeOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
              Lupa AI ({applicableBookmarks.length})
            </button>

            <button
              type="button"
              onClick={() => {
                if (document.fullscreenElement) {
                  document.exitFullscreen().catch(() => {});
                }
                onClose();
              }}
              className="ml-0.5 inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              <X className="h-4 w-4" />
              Zamknij
            </button>
          </div>
        </div>

        {/* Main Split Body: Left Document Canvas + Right Lupa AI Command OS */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* LEFT: Interactive zoom/pan document viewport */}
          <div className="relative flex min-h-[42vh] flex-1 flex-col overflow-hidden bg-slate-900/95">
            <div
              ref={viewportRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onDoubleClick={() => {
                if (showInteractiveImage) {
                  if (scale > 1.05) resetView();
                  else setScale(2);
                }
              }}
              className={`relative flex flex-1 items-center justify-center overflow-hidden select-none ${
                showInteractiveImage ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
              }`}
            >
              {loading ? (
                <p className="text-sm text-slate-300">
                  Wczytywanie oryginału z pamięci przeglądarki...
                </p>
              ) : !file ? (
                <div className="max-w-md rounded-xl border border-slate-700 bg-slate-800/90 p-6 text-center space-y-3">
                  <FileText className="mx-auto h-8 w-8 text-slate-400" />
                  <div>
                    <p className="text-sm font-medium text-white">
                      Brak zapisanego skanu dla tego starszego rekordu
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                      Ten rekord został zapisany przed uruchomieniem magazynu skanów w przeglądarce
                      (IndexedDB)
                      {record?.meta?.originalFileName
                        ? ` — oczekiwana nazwa pliku: ${record.meta.originalFileName}`
                        : ''}
                      . Możesz podpiąć plik obrazu lub PDF bezpośrednio tutaj (bez ponownego
                      skanowania AI) albo wgrać dokument od nowa.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={attachingFile}
                    onClick={() => attachInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                  >
                    {attachingFile ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    Podepnij plik skanu / PDF do tego dokumentu
                  </button>
                </div>
              ) : isPdf && preferNativePdf ? (
                <iframe
                  src={file.dataUrl}
                  title={`Oryginał ${request.documentNumber}`}
                  className="h-full w-full bg-white"
                />
              ) : renderImageUrl ? (
                <div
                  style={{
                    transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale}) rotate(${rotation}deg)`,
                    transformOrigin: 'center center',
                  }}
                  className="relative transition-transform duration-100 ease-out will-change-transform"
                >
                  <img
                    ref={imgRef}
                    src={renderImageUrl}
                    alt={`Oryginał ${request.documentNumber}`}
                    draggable={false}
                    className={
                      isFullscreen
                        ? 'max-h-[88vh] max-w-[95vw] rounded shadow-lg'
                        : 'max-h-[82vh] max-w-[88vw] rounded shadow-lg'
                    }
                  />

                  {/* Highlighted line row bbox (amber) */}
                  {rowBbox && rowBbox.length === 4 && (
                    <div
                      style={{
                        top: `${rowBbox[0] / 10}%`,
                        left: `${rowBbox[1] / 10}%`,
                        height: `${Math.max(1.5, (rowBbox[2] - rowBbox[0]) / 10)}%`,
                        width: `${Math.max(2, (rowBbox[3] - rowBbox[1]) / 10)}%`,
                      }}
                      className="pointer-events-none absolute rounded border-2 border-amber-400 bg-amber-400/20 shadow-[0_0_0_2px_rgba(251,191,36,0.35)]"
                    />
                  )}

                  {/* Active Lupa AI / Schema CUT regions (1..6 boxes simultaneously!) */}
                  {result?.regions.map((region, idx) => {
                    const isActive = region.id === activeRegionId;
                    const isCut = region.source === 'SCHEMA_CUT';
                    return (
                      <button
                        key={region.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveRegionId(region.id);
                          focusOnBbox(region.bbox);
                        }}
                        style={{
                          top: `${region.bbox[0] / 10}%`,
                          left: `${region.bbox[1] / 10}%`,
                          height: `${Math.max(2, (region.bbox[2] - region.bbox[0]) / 10)}%`,
                          width: `${Math.max(3, (region.bbox[3] - region.bbox[1]) / 10)}%`,
                        }}
                        title={`${idx + 1}. ${region.label} — kliknij, aby przybliżyć`}
                        className={`absolute rounded border-2 text-left transition-opacity ${
                          isCut
                            ? isActive
                              ? 'border-emerald-400 bg-emerald-400/25 shadow-[0_0_0_2px_rgba(52,211,153,0.45)]'
                              : 'border-emerald-400/80 bg-emerald-400/15 hover:bg-emerald-400/25'
                            : isActive
                              ? 'border-violet-400 bg-violet-500/25 shadow-[0_0_0_2px_rgba(167,139,250,0.45)]'
                              : 'border-violet-400/80 bg-violet-500/15 hover:bg-violet-500/25'
                        }`}
                      >
                        <span
                          className={`absolute -top-5 left-0 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap shadow ${
                            isCut ? 'bg-emerald-700' : 'bg-violet-700'
                          }`}
                        >
                          {idx + 1}. {region.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-slate-300">Przygotowywanie obrazu strony...</p>
              )}
            </div>

            {/* Canvas bottom hint bar */}
            {showInteractiveImage && file && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-950/90 px-4 py-1.5 text-[11px] text-slate-400">
                <span>
                  Kółko myszy: przybliżaj pod kursorem · Przeciągnij: przesuwaj · Dwuklik: 200% / dopasuj
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => attachInputRef.current?.click()}
                    className="text-slate-300 hover:text-white underline"
                  >
                    Podmień plik skanu
                  </button>
                  <span className="truncate max-w-[200px]">{file.fileName}</span>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Streamlined 2-Tab Lupa AI Panel (Zero Nested Tabs) */}
          {loupeOpen &&
            (() => {
              const activeReg =
                result && result.regions.length > 0
                  ? result.regions.find((r) => r.id === activeRegionId) ?? result.regions[0]
                  : null;
              const activeCropUrl = activeReg ? cutoutsById[activeReg.id] : undefined;
              const canSaveOrUpdateBookmark = Boolean(
                result &&
                  result.route === 'VISION_SCAN_FLASH_LITE' &&
                  ((result.suggestedBookmark && onSaveBookmark) ||
                    (activeMatchedBookmark && result.regions.length > 0 && onUpdateBookmarkRegions))
              );

              return (
                <aside className="flex w-full lg:w-[440px] shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-slate-200 bg-white overflow-hidden">
                  {/* ZONE 1 (PINNED TOP): Clean 2-Tab Switcher */}
                  <div className="shrink-0 border-b border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                    <div
                      role="tablist"
                      aria-label="Widoki panelu Lupy AI"
                      className="grid flex-1 grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-0.5 text-xs"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={osPanel === 'cutouts'}
                        onClick={() => setOsPanel('cutouts')}
                        className={`rounded-md px-3 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                          osPanel === 'cutouts'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Lupa{result?.regions.length ? ` (${result.regions.length})` : ''}
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={osPanel === 'bookmarks'}
                        onClick={() => setOsPanel('bookmarks')}
                        className={`rounded-md px-3 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                          osPanel === 'bookmarks'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Zakładki ({applicableBookmarks.length})
                      </button>
                    </div>
                  </div>

                  {/* ZONE 2 (MIDDLE): Direct 1-Step Workspace */}
                  <div className="flex-1 min-h-0 overflow-y-auto p-3.5">
                    {osPanel === 'cutouts' && (
                      <div className="space-y-3">
                        {isInspecting ? (
                          <div className="rounded-lg border border-violet-200 bg-violet-50/40 p-6 text-center space-y-2">
                            <Loader2 className="mx-auto h-6 w-6 animate-spin text-violet-700" />
                            <div className="text-xs font-semibold text-slate-900">
                              Lupa AI analizuje dokument...
                            </div>
                            <p className="text-[11px] text-slate-500">
                              Sprawdzam zapisany wycinek CUT ze schematu lub przeszukuję cały skan.
                            </p>
                          </div>
                        ) : !result ? (
                          <div className="space-y-3">
                            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                                <Search className="h-4 w-4 text-violet-700" />
                                Czego szukamy na tym dokumencie?
                              </div>
                              <p className="text-[11px] text-slate-600 leading-relaxed">
                                {isKsefInvoice
                                  ? 'Dokument elektroniczny KSeF (bez fizycznych podpisów odręcznych). Wpisz poniżej czego szukasz albo użyj szybkiego skrótu.'
                                  : 'Wpisz polecenie na dole lub kliknij skrót. Wycięty podpis od razu przypiszesz do pracownika (istniejącego lub nowego) albo rozpoznasz wektorowo za 0 zł AI.'}
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {(isKsefInvoice
                                  ? KSEF_QUICK_STARTER_PROMPTS
                                  : PAPER_QUICK_STARTER_PROMPTS
                                ).map((item) => (
                                  <button
                                    key={item.label}
                                    type="button"
                                    disabled={isInspecting || !file}
                                    onClick={() => {
                                      setCommandInput(item.query);
                                      void runLoupeCommand({ query: item.query });
                                    }}
                                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    {item.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {cutReadyBookmarks.length > 0 && (
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] text-slate-500">
                                  <span className="font-semibold text-slate-700">
                                    Szybkie zakładki CUT dla tego szablonu
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setOsPanel('bookmarks')}
                                    className="text-violet-700 hover:underline font-medium"
                                  >
                                    Wszystkie ({applicableBookmarks.length})
                                  </button>
                                </div>
                                <div className="grid grid-cols-1 gap-1.5">
                                  {cutReadyBookmarks.slice(0, 4).map((bm) => {
                                    const cand = schemaCandidates.find(
                                      (c) => c.bookmarkId === bm.id
                                    );
                                    return (
                                      <button
                                        key={bm.id}
                                        type="button"
                                        disabled={isInspecting}
                                        onClick={() => {
                                          setCommandInput(bm.name);
                                          void runLoupeCommand({
                                            query: bm.searchPrompt || bm.name,
                                            directCandidate: cand,
                                          });
                                        }}
                                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left hover:bg-slate-50 disabled:opacity-50"
                                      >
                                        <span className="flex items-center gap-1.5 min-w-0">
                                          <Scissors className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                                          <span className="truncate text-xs font-semibold text-slate-900">
                                            {bm.name}
                                          </span>
                                        </span>
                                        <span className="shrink-0 font-mono text-[11px] text-slate-500">
                                          CUT · 0 zł
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <>
                            {/* Compact 1-line Verdict */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 min-w-0">
                                  {result.found ? (
                                    <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                                  ) : (
                                    <XCircle className="h-4 w-4 text-amber-700 shrink-0" />
                                  )}
                                  <span className="truncate">
                                    {result.route === 'CUT_FROM_SCHEMA'
                                      ? 'Wycinek ze schematu (CUT · 0 zł)'
                                      : result.found
                                        ? `Znaleziono (${result.regions.length} ${
                                            result.regions.length === 1 ? 'miejsce' : 'miejsca'
                                          })`
                                        : 'Nie znaleziono na skanie'}
                                  </span>
                                </div>
                                <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                                  {result.durationMs} ms
                                </span>
                              </div>
                              <p className="text-[11px] leading-relaxed text-slate-600">
                                {result.answer}
                              </p>
                            </div>

                            {/* Region Selector (only when >1 cutouts) */}
                            {result.regions.length > 1 && (
                              <div className="flex flex-wrap gap-1.5">
                                {result.regions.map((region, idx) => {
                                  const isSel = region.id === activeReg?.id;
                                  return (
                                    <button
                                      key={region.id}
                                      type="button"
                                      onClick={() => {
                                        setActiveRegionId(region.id);
                                        focusOnBbox(region.bbox);
                                      }}
                                      className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                        isSel
                                          ? 'border-violet-600 bg-violet-50 text-violet-900'
                                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                      }`}
                                    >
                                      {idx + 1}. {region.label}
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {/* Compact Active Cutout Preview + Inline 1-Click CUT Bookmark Toggle */}
                            {activeReg && (
                              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-1.5 text-[11px]">
                                  <span className="truncate font-semibold text-slate-900">
                                    {activeReg.label}
                                  </span>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => focusOnBbox(activeReg.bbox)}
                                      className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                                    >
                                      <Crosshair className="h-3 w-3" />
                                      Zbliż
                                    </button>
                                    {canSaveOrUpdateBookmark && (
                                      <button
                                        type="button"
                                        onClick={() => setShowBookmarkSaver((v) => !v)}
                                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold transition-colors ${
                                          showBookmarkSaver
                                            ? 'bg-violet-700 text-white'
                                            : 'text-violet-700 hover:bg-violet-50'
                                        }`}
                                      >
                                        <BookmarkPlus className="h-3 w-3" />
                                        {activeMatchedBookmark ? 'Aktualizuj CUT' : 'Zapisz CUT'}
                                      </button>
                                    )}
                                    {result.route === 'CUT_FROM_SCHEMA' && (
                                      <button
                                        type="button"
                                        disabled={isInspecting || !file}
                                        onClick={() =>
                                          void runLoupeCommand({
                                            query:
                                              lastQuery ||
                                              commandInput ||
                                              'Przeszukaj cały dokument',
                                            forceVisionRescan: true,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 font-semibold text-amber-800 hover:underline disabled:opacity-50"
                                      >
                                        <RefreshCw className="h-3 w-3" />
                                        Szukaj na całym skanie
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Optional Inline CUT Bookmark Save Bar (no separate tab!) */}
                                {showBookmarkSaver && canSaveOrUpdateBookmark && (
                                  <div className="border-b border-violet-200 bg-violet-50/40 p-2.5 space-y-2 text-xs">
                                    {activeMatchedBookmark &&
                                      result.regions.length > 0 &&
                                      onUpdateBookmarkRegions && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            handleUpdateExistingBookmark();
                                            setShowBookmarkSaver(false);
                                          }}
                                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                                        >
                                          <Scissors className="h-3.5 w-3.5" />
                                          Zapisz nowe współrzędne w „{activeMatchedBookmark.name}”
                                        </button>
                                      )}

                                    {result.suggestedBookmark && onSaveBookmark && (
                                      <div className="space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-semibold text-slate-900">
                                            Zapisz ten wycinek jako zakładkę CUT (0 zł AI)
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => setShowDraftJson((v) => !v)}
                                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
                                          >
                                            <Code2 className="h-3 w-3" />
                                            JSON
                                          </button>
                                        </div>
                                        <div className="flex gap-1.5">
                                          <input
                                            type="text"
                                            value={draftBookmarkName}
                                            onChange={(e) => setDraftBookmarkName(e.target.value)}
                                            placeholder="Nazwa zakładki..."
                                            className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => {
                                              handleSaveProposedBookmark();
                                              setShowBookmarkSaver(false);
                                            }}
                                            className="inline-flex items-center gap-1 rounded-md bg-violet-700 px-3 py-1 text-xs font-semibold text-white hover:bg-violet-800 whitespace-nowrap"
                                          >
                                            Zapisz
                                          </button>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-700">
                                          <label className="inline-flex items-center gap-1 cursor-pointer">
                                            <input
                                              type="radio"
                                              name="draftScope"
                                              checked={draftBookmarkScope === 'SUPPLIER'}
                                              disabled={!effectiveSupplierNip}
                                              onChange={() => setDraftBookmarkScope('SUPPLIER')}
                                            />
                                            Ten dostawca (CUT)
                                          </label>
                                          <label className="inline-flex items-center gap-1 cursor-pointer">
                                            <input
                                              type="radio"
                                              name="draftScope"
                                              checked={draftBookmarkScope === 'GLOBAL'}
                                              onChange={() => setDraftBookmarkScope('GLOBAL')}
                                            />
                                            Globalna
                                          </label>
                                          {template && result.suggestedBookmark.customRule && (
                                            <label className="inline-flex items-center gap-1 cursor-pointer">
                                              <input
                                                type="checkbox"
                                                checked={draftAlsoSyncTemplate}
                                                onChange={(e) =>
                                                  setDraftAlsoSyncTemplate(e.target.checked)
                                                }
                                              />
                                              + pole we wzorcu
                                            </label>
                                          )}
                                        </div>
                                        {showDraftJson && draftPreviewJson && (
                                          <div className="rounded bg-slate-950 p-2 text-[10px] font-mono text-slate-200 overflow-x-auto max-h-32">
                                            <pre className="whitespace-pre-wrap break-words">
                                              {JSON.stringify(draftPreviewJson, null, 2)}
                                            </pre>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                )}

                                <div
                                  onClick={() => focusOnBbox(activeReg.bbox)}
                                  className="cursor-pointer bg-slate-100 p-2 flex items-center justify-center min-h-[84px]"
                                  title="Kliknij, aby wycentrować na dokumencie"
                                >
                                  {activeCropUrl ? (
                                    <img
                                      src={activeCropUrl}
                                      alt={activeReg.label}
                                      className="max-h-28 w-auto max-w-full rounded border border-slate-200 bg-white object-contain"
                                    />
                                  ) : (
                                    <span className="text-[11px] text-slate-500">
                                      Wycinanie fragmentu...
                                    </span>
                                  )}
                                </div>

                                {(onAddCustomRuleToTemplate ||
                                  (constructionSites.length > 0 && onAssignSiteFromLoupe)) && (
                                  <div className="border-t border-slate-200 bg-slate-50/80 px-3 py-2.5 space-y-2">
                                    <div className="text-[11px] font-semibold text-slate-700">
                                      Co możesz zrobić z tym wycinkiem:
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {onAddCustomRuleToTemplate && (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            const rule = buildLoupeRuleFromRegion({
                                              label: activeReg.label,
                                              bbox: activeReg.bbox,
                                              query: lastQuery || commandInput,
                                            });
                                            await onAddCustomRuleToTemplate(rule);
                                            setAddedRuleLabel(rule.fieldKey);
                                            setSavedNotice(
                                              `Dopisano pole „${rule.fieldKey}” do wzorca (kolejne skany odczyta flash-lite).`
                                            );
                                          }}
                                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                            addedRuleLabel
                                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                              : 'bg-emerald-700 text-white hover:bg-emerald-800'
                                          }`}
                                        >
                                          <Plus className="h-3.5 w-3.5" />
                                          {addedRuleLabel
                                            ? '✓ Dopisano do wzorca'
                                            : '+ Dopisz do wzorca (auto)'}
                                        </button>
                                      )}
                                      {constructionSites.length > 0 && onAssignSiteFromLoupe && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setShowSiteAssigner((prev) => {
                                              const next = !prev;
                                              if (next && !siteAliasDraft) {
                                                setSiteAliasDraft(
                                                  extractAliasCandidateFromLoupe(
                                                    activeReg.label,
                                                    result.answer
                                                  )
                                                );
                                              }
                                              return next;
                                            });
                                          }}
                                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                            showSiteAssigner
                                              ? 'border-amber-500 bg-amber-100 text-amber-950'
                                              : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                                          }`}
                                        >
                                          <MapPin className="h-3.5 w-3.5" />
                                          Przypisz budowę / alias
                                        </button>
                                      )}
                                    </div>

                                    {showSiteAssigner &&
                                      constructionSites.length > 0 &&
                                      onAssignSiteFromLoupe && (
                                        <div className="rounded-md border border-amber-200 bg-white p-2.5 space-y-2 text-xs">
                                          <select
                                            value={selectedSiteId}
                                            onChange={(e) => setSelectedSiteId(e.target.value)}
                                            aria-label="Wybierz budowę"
                                            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                                          >
                                            <option value="">Wybierz budowę...</option>
                                            {constructionSites.map((s) => (
                                              <option key={s.id} value={s.id}>
                                                {s.name}
                                              </option>
                                            ))}
                                          </select>
                                          <input
                                            type="text"
                                            value={siteAliasDraft}
                                            onChange={(e) => setSiteAliasDraft(e.target.value)}
                                            placeholder="Alias ze skanu (np. TC)"
                                            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                                          />
                                          <button
                                            type="button"
                                            disabled={!selectedSiteId || isAssigningSite}
                                            onClick={async () => {
                                              const site = constructionSites.find(
                                                (s) => s.id === selectedSiteId
                                              );
                                              if (!site) return;
                                              setIsAssigningSite(true);
                                              try {
                                                const aliasText = siteAliasDraft.trim();
                                                const rule = buildLoupeRuleFromRegion({
                                                  label: activeReg.label,
                                                  bbox: activeReg.bbox,
                                                  query: lastQuery || commandInput,
                                                });
                                                await onAssignSiteFromLoupe({
                                                  siteId: site.id,
                                                  siteName: site.name,
                                                  rawText: aliasText || activeReg.label,
                                                  addAlias: Boolean(aliasText),
                                                  rule: {
                                                    ...rule,
                                                    fieldKey: 'constructionSiteLocation',
                                                  },
                                                });
                                                setAddedRuleLabel('constructionSiteLocation');
                                                setShowSiteAssigner(false);
                                                setSavedNotice(
                                                  `Przypisano budowę „${site.name}”${aliasText ? ` z aliasem „${aliasText}”` : ''} i dopisano regułę do wzorca.`
                                                );
                                              } finally {
                                                setIsAssigningSite(false);
                                              }
                                            }}
                                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                                          >
                                            {isAssigningSite ? (
                                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                              <MapPin className="h-3.5 w-3.5" />
                                            )}
                                            Przypisz budowę + alias + regułę
                                          </button>
                                        </div>
                                      )}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* DIRECT 1-STEP SIGNATURE ENROLLMENT / AUTO-MATCH RIGHT HERE (Zero nested tabs!) */}
                            {activeReg && activeCropUrl && (
                              <CutoutSignatureActionPanel
                                documentId={request.documentId}
                                documentNumber={request.documentNumber}
                                activeRegion={activeReg}
                                cropDataUrl={activeCropUrl}
                                employees={employees}
                                existingVerification={record?.weryfikacjaPodpisuFizycznego}
                                signaturePolicy={signaturePolicy}
                                canApproveSignatures={canApproveSignatures}
                                activeOperatorName={activeOperatorName}
                                onAddEmployee={onAddEmployee}
                                onAddSignatureToEmployee={onAddSignatureToEmployee}
                                onVerifyPhysicalSignature={onVerifyPhysicalSignature}
                                onNotify={(msg) => setSavedNotice(msg)}
                              />
                            )}

                            {/* Fallback escalation button when CUT returned 0 regions */}
                            {!activeReg && result.route === 'CUT_FROM_SCHEMA' && (
                              <button
                                type="button"
                                disabled={isInspecting || !file}
                                onClick={() =>
                                  void runLoupeCommand({
                                    query:
                                      lastQuery || commandInput || 'Przeszukaj cały dokument',
                                    forceVisionRescan: true,
                                  })
                                }
                                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-amber-700 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                Tam nie ma — przeszukaj cały skan (Flash Lite)
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* VIEW C: SAVED BOOKMARKS + SCHEMA ZONES + SESSION HISTORY */}
                    {osPanel === 'bookmarks' && (
                      <div className="space-y-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <Bookmark className="h-4 w-4 text-violet-700" />
                            <h4 className="text-xs font-semibold text-slate-900">
                              Zakładki funkcji ({applicableBookmarks.length})
                            </h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowNewBookmarkForm((v) => !v);
                              setCompiledManualDraft(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Plus className="h-3 w-3" />
                            Nowa zakładka
                          </button>
                        </div>

                        {showNewBookmarkForm && (
                          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                            <div className="font-medium text-slate-800">
                              Dodaj zakładkę z opisu po polsku (AI skompiluje JSON)
                            </div>
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={newBookmarkProse}
                                onChange={(e) => setNewBookmarkProse(e.target.value)}
                                placeholder="Np. Sprawdzaj odręczne podpisy i pieczątkę..."
                                className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600"
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleCompileManualBookmark();
                                  }
                                }}
                              />
                              <button
                                type="button"
                                disabled={isCompilingBookmark || !newBookmarkProse.trim()}
                                onClick={() => void handleCompileManualBookmark()}
                                className="inline-flex items-center gap-1 rounded-md bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50 whitespace-nowrap"
                              >
                                {isCompilingBookmark ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  'Kompiluj'
                                )}
                              </button>
                            </div>

                            {compiledManualDraft && (
                              <div className="rounded-md border border-slate-200 bg-white p-2.5 space-y-2">
                                <div className="font-semibold text-slate-900">
                                  {compiledManualDraft.name}
                                </div>
                                <p className="text-[11px] text-slate-600 leading-relaxed">
                                  {compiledManualDraft.summary}
                                </p>
                                <div className="text-[11px] text-slate-500">
                                  Polecenia:{' '}
                                  <span className="font-mono text-slate-700">
                                    {compiledManualDraft.commandTriggers.join(' · ')}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                  <div className="flex items-center gap-2 text-[11px] text-slate-700">
                                    <label className="inline-flex items-center gap-1 cursor-pointer">
                                      <input
                                        type="radio"
                                        name="manualBmScope"
                                        checked={manualDraftScope === 'SUPPLIER'}
                                        disabled={!effectiveSupplierNip}
                                        onChange={() => setManualDraftScope('SUPPLIER')}
                                      />
                                      Ten dostawca
                                    </label>
                                    <label className="inline-flex items-center gap-1 cursor-pointer">
                                      <input
                                        type="radio"
                                        name="manualBmScope"
                                        checked={manualDraftScope === 'GLOBAL'}
                                        onChange={() => setManualDraftScope('GLOBAL')}
                                      />
                                      Globalna
                                    </label>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={handleConfirmManualBookmark}
                                    className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                                  >
                                    <BookmarkPlus className="h-3.5 w-3.5" />
                                    Zapisz zakładkę
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {applicableBookmarks.length > 0 ? (
                          <div className="space-y-1.5">
                            {applicableBookmarks.map((bm) => {
                              const cand = schemaCandidates.find((c) => c.bookmarkId === bm.id);
                              const isJsonOpen = expandedBookmarkJsonId === bm.id;
                              const hasCuts = bm.defaultRegions.length > 0;
                              return (
                                <div
                                  key={bm.id}
                                  className="rounded-lg border border-slate-200 bg-white overflow-hidden"
                                >
                                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-slate-50 transition-colors">
                                    <button
                                      type="button"
                                      disabled={isInspecting || (!file && !hasCuts)}
                                      onClick={() => {
                                        setCommandInput(bm.name);
                                        setOsPanel('cutouts');
                                        void runLoupeCommand({
                                          query: bm.searchPrompt || bm.name,
                                          directCandidate: cand,
                                        });
                                      }}
                                      className="min-w-0 flex-1 text-left disabled:opacity-50"
                                    >
                                      <div className="flex items-center gap-1.5">
                                        {hasCuts ? (
                                          <Scissors className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                                        ) : (
                                          <Search className="h-3.5 w-3.5 shrink-0 text-violet-700" />
                                        )}
                                        <span className="truncate text-xs font-semibold text-slate-900">
                                          {bm.name}
                                        </span>
                                      </div>
                                      <div className="mt-0.5 truncate text-[11px] text-slate-500">
                                        {hasCuts
                                          ? `CUT: ${bm.defaultRegions.length} ${
                                              bm.defaultRegions.length === 1 ? 'wycinek' : 'wycinki'
                                            } (0 zł AI)`
                                          : 'Skan Flash Lite (zapisze wycinki)'}
                                        {' · '}
                                        {bm.scope === 'SUPPLIER' ? 'schemat dostawcy' : 'globalna'}
                                      </div>
                                    </button>

                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        title="Pokaż definicję JSON zakładki"
                                        onClick={() =>
                                          setExpandedBookmarkJsonId(isJsonOpen ? null : bm.id)
                                        }
                                        className={`rounded p-1 border text-slate-500 hover:text-slate-900 ${
                                          isJsonOpen
                                            ? 'border-violet-300 bg-violet-50 text-violet-800'
                                            : 'border-slate-200 bg-white'
                                        }`}
                                      >
                                        <Code2 className="h-3.5 w-3.5" />
                                      </button>
                                      {onDeleteBookmark && (
                                        <button
                                          type="button"
                                          title="Usuń zakładkę"
                                          onClick={() => onDeleteBookmark(bm.id)}
                                          className="rounded border border-slate-200 bg-white p-1 text-slate-400 hover:text-red-600"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {isJsonOpen && (
                                    <div className="border-t border-slate-200 bg-slate-950 px-3 py-2 text-[11px] font-mono text-slate-200 overflow-x-auto">
                                      <pre className="whitespace-pre-wrap break-words">
                                        {JSON.stringify(formatBookmarkAsJsonSpec(bm), null, 2)}
                                      </pre>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500 leading-relaxed">
                            Brak zapisanych zakładek. Wpisz polecenie w dolnym pasku, a wykryty
                            fragment zapiszesz jednym kliknięciem jako zakładkę CUT (0 zł AI).
                          </p>
                        )}

                        {nonBookmarkSchemaCandidates.length > 0 && (
                          <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                            <button
                              type="button"
                              onClick={() => setShowSchemaZones((v) => !v)}
                              className="text-[11px] font-medium text-slate-600 hover:text-slate-900"
                            >
                              {showSchemaZones ? 'Ukryj' : 'Pokaż'} gotowe strefy ze schematu
                              dostawcy ({nonBookmarkSchemaCandidates.length})
                            </button>
                            {showSchemaZones && (
                              <div className="flex flex-wrap gap-1.5">
                                {nonBookmarkSchemaCandidates.map((zone) => (
                                  <button
                                    key={zone.id}
                                    type="button"
                                    disabled={isInspecting || !file}
                                    onClick={() => {
                                      setCommandInput(zone.name);
                                      setOsPanel('cutouts');
                                      void runLoupeCommand({
                                        query: zone.name,
                                        directCandidate: zone,
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50/70 px-2 py-1 text-[11px] font-medium text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    <Scissors className="h-3 w-3 text-emerald-700" />
                                    {zone.name}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {history.length > 0 && (
                          <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                            <div className="text-[11px] font-semibold text-slate-500">
                              Ostatnie polecenia w tej sesji
                            </div>
                            <div className="space-y-1">
                              {history.map((h) => (
                                <button
                                  key={h.id}
                                  type="button"
                                  onClick={() => {
                                    setCommandInput(h.query);
                                    setOsPanel('cutouts');
                                    void runLoupeCommand({ query: h.query });
                                  }}
                                  className="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-600 hover:bg-slate-50"
                                >
                                  <span className="truncate">{h.query}</span>
                                  <span className="shrink-0 font-mono text-slate-400 tabular-nums">
                                    {h.route === 'CUT_FROM_SCHEMA' ? 'CUT' : 'Flash'} ·{' '}
                                    {h.regionCount} wyc.
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* ZONE 3 (PINNED BOTTOM): Always-accessible Communication Command Bar */}
                  <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-3 py-2.5 space-y-2">
                    {inspectError && (
                      <div className="flex items-start justify-between gap-2 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-800">
                        <span>{inspectError}</span>
                        <button
                          type="button"
                          onClick={() => setInspectError(null)}
                          className="text-red-500 hover:text-red-800 shrink-0"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {savedNotice && (
                      <div className="flex items-start justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-900">
                        <span>{savedNotice}</span>
                        <button
                          type="button"
                          onClick={() => setSavedNotice(null)}
                          className="text-emerald-600 hover:text-emerald-900 shrink-0"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void runLoupeCommand({ query: commandInput });
                      }}
                      className="flex gap-1.5"
                    >
                      <input
                        type="text"
                        value={commandInput}
                        onChange={(e) => setCommandInput(e.target.value)}
                        disabled={isInspecting || !file}
                        placeholder={
                          result?.route === 'CUT_FROM_SCHEMA'
                            ? 'Np. tam nie ma, przeszukaj dokument...'
                            : 'Polecenie do Lupy AI (np. pokaż podpisy)...'
                        }
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600 disabled:bg-slate-100"
                      />
                      <button
                        type="submit"
                        disabled={isInspecting || !file || !commandInput.trim()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-700 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {isInspecting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        Wykonaj
                      </button>
                    </form>
                  </div>
                </aside>
              );
            })()}
        </div>
      </div>
    </div>
  );
};
