'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BottomCta } from './WizardShell';
import {
  DEFAULT_VENDOR_TILES,
  type ParsedItem,
  type SiteOption,
} from './types';
import {
  parseQuickItemInput,
  validateKsefNoPaperDraft,
} from '@/lib/plac/ksef-no-paper';
import {
  finalizeTeleprompterSegments,
  type TeleprompterCardId,
  type TeleprompterSegment,
} from '@/lib/plac/teleprompter';
import type { EquipmentCatalogItem } from '@/lib/plac/equipment-catalog';

type KsefSubView =
  | 'MODE_SELECT'
  | 'TELEPROMPTER'
  | 'MANUAL_VENDOR'
  | 'MANUAL_ITEMS'
  | 'CONTRACT_REVIEW';

interface TeleprompterCardDef {
  id: TeleprompterCardId;
  title: string;
  prompt: string;
  examples: string;
}

const TELEPROMPTER_CARDS: TeleprompterCardDef[] = [
  {
    id: 'VENDOR',
    title: '1. Sklep / hurtownia',
    prompt: 'Powiedz, gdzie robiłeś zakupy',
    examples: 'np. „Kupiłem w Ruciaku”, „CMB Dębica”, „Brico”',
  },
  {
    id: 'ITEMS',
    title: '2. Pozycje i ilości',
    prompt: 'Wymień kupione rzeczy i ilości',
    examples: 'np. „1 akryl biały, 1 pasek klinowy do zagęszczarki, 5 wiader”',
  },
  {
    id: 'REPAIR_OR_NOTE',
    title: '3. Naprawa sprzętu lub uwaga (opcjonalnie)',
    prompt: 'Czy coś jest częścią / naprawą sprzętu lub auta? Dodaj ważną uwagę.',
    examples: 'np. „Pasek do zagęszczarki Wacker, bo stary pękł” albo „Pilne na dach”',
  },
];

interface KsefNoPaperStepProps {
  siteId: string;
  siteName: string;
  sites: SiteOption[];
  eventDate: string;
  onChangeEventDate?: (dateStr: string) => void;
  vendorHint: string;
  onChangeVendorHint: (val: string) => void;
  items: ParsedItem[];
  onSetItems: (items: ParsedItem[]) => void;
  onAddItems: (newItems: ParsedItem[]) => void;
  onRemoveItem: (idx: number) => void;
  draftItemText: string;
  onChangeDraftItemText: (val: string) => void;
  extraNote: string;
  onChangeExtraNote: (val: string) => void;
  isRepairExpense: boolean;
  onToggleRepairExpense: (checked: boolean) => void;
  repairItemNames: string[];
  onChangeRepairItemNames: (names: string[]) => void;
  repairAssetId: string | null;
  repairAssetLabel: string | null;
  onChangeRepairAsset: (assetId: string | null, assetLabel: string | null) => void;
  repairReason: string;
  onChangeRepairReason: (val: string) => void;
  submitting: boolean;
  isOnline: boolean;
  onSubmitOnline: (effectiveItems: ParsedItem[], isRepairOverride?: boolean) => void;
  onSaveOffline: (effectiveItems: ParsedItem[], isRepairOverride?: boolean) => void;
}

function formatItemBadge(item: ParsedItem): string {
  if (typeof item.quantity === 'number' && Number.isFinite(item.quantity)) {
    return item.unit
      ? `${item.name} · ${item.quantity} ${item.unit}`
      : `${item.name} · ${item.quantity}`;
  }
  return item.name;
}

export function KsefNoPaperStep({
  siteId,
  siteName,
  sites,
  eventDate,
  onChangeEventDate,
  vendorHint,
  onChangeVendorHint,
  items,
  onSetItems,
  onAddItems,
  onRemoveItem,
  draftItemText,
  onChangeDraftItemText,
  extraNote,
  onChangeExtraNote,
  isRepairExpense,
  onToggleRepairExpense,
  repairItemNames,
  onChangeRepairItemNames,
  repairAssetId,
  repairAssetLabel,
  onChangeRepairAsset,
  repairReason,
  onChangeRepairReason,
  submitting,
  isOnline,
  onSubmitOnline,
  onSaveOffline,
}: KsefNoPaperStepProps) {
  const [subView, setSubView] = useState<KsefSubView>('MODE_SELECT');
  const [showValidation, setShowValidation] = useState(false);

  // Quick edit states on Contract Review
  const [isEditingVendorOnContract, setIsEditingVendorOnContract] = useState(false);
  const [isAddingItemOnContract, setIsAddingItemOnContract] = useState(false);

  // Equipment catalog
  const [catalog, setCatalog] = useState<EquipmentCatalogItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [useCustomAsset, setUseCustomAsset] = useState(false);

  // Teleprompter state
  const [cardIdx, setCardIdx] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isParsingAi, setIsParsingAi] = useState(false);
  const [teleprompterError, setTeleprompterError] = useState<string | null>(null);
  const [transcriptPreview, setTranscriptPreview] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStartMsRef = useRef<number>(0);
  const segmentsRef = useRef<TeleprompterSegment[]>([]);
  const parseInFlightRef = useRef<boolean>(false);
  const cancelledRef = useRef<boolean>(false);

  // Load equipment catalog for selected site
  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    setCatalogLoading(true);
    fetch(`/api/plac/equipment-catalog?siteId=${encodeURIComponent(siteId || '')}`)
      .then(r => r.json())
      .then((json: { success?: boolean; items?: EquipmentCatalogItem[] }) => {
        if (active && json.success && Array.isArray(json.items)) {
          setCatalog(json.items);
        }
      })
      .catch(() => {
        // Silent fallback - driver can always type custom equipment name
      })
      .finally(() => {
        if (active) setCatalogLoading(false);
      });
    return () => {
      active = false;
    };
  }, [siteId, isOnline]);

  // Cleanup media stream & timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  const validation = useMemo(
    () => validateKsefNoPaperDraft({ siteId, vendorHint, items, draftItemText }),
    [siteId, vendorHint, items, draftItemText]
  );

  const repairSectionError = useMemo(() => {
    if (!isRepairExpense) return null;
    if (repairItemNames.length === 0) {
      return 'Zaznacz przynajmniej jedną pozycję z koszyka, która dotyczy naprawy lub części.';
    }
    return null;
  }, [isRepairExpense, repairItemNames]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      c =>
        c.label.toLowerCase().includes(q) ||
        (c.category && c.category.toLowerCase().includes(q)) ||
        (c.code && c.code.toLowerCase().includes(q))
    );
  }, [catalog, catalogSearch]);

  const onSiteCatalog = useMemo(
    () => filteredCatalog.filter(c => c.source === 'INVENTORY' && c.on_this_site),
    [filteredCatalog]
  );
  const vehicleCatalog = useMemo(
    () => filteredCatalog.filter(c => c.source === 'VEHICLE'),
    [filteredCatalog]
  );
  const otherCatalog = useMemo(
    () => filteredCatalog.filter(c => c.source === 'INVENTORY' && !c.on_this_site),
    [filteredCatalog]
  );

  const handleCommitDraftText = () => {
    const parsed = parseQuickItemInput(draftItemText);
    if (parsed.length === 0) return;
    onAddItems(parsed);
    onChangeDraftItemText('');
  };

  const handleUpdateItemField = (
    idx: number,
    patch: Partial<Pick<ParsedItem, 'name' | 'quantity' | 'unit'>>
  ) => {
    const oldItem = items[idx];
    const next = items.map((it, i) => (i === idx ? { ...it, ...patch } : it));
    onSetItems(next);
    if (oldItem && patch.name && repairItemNames.includes(oldItem.name)) {
      onChangeRepairItemNames(
        repairItemNames.map(n => (n === oldItem.name ? patch.name! : n))
      );
    }
  };

  const toggleRepairItemName = (name: string) => {
    const exists = repairItemNames.includes(name);
    if (exists) {
      onChangeRepairItemNames(repairItemNames.filter(n => n !== name));
    } else {
      onChangeRepairItemNames([...repairItemNames, name]);
    }
  };

  // --- TELEPROMPTER LOGIC ---
  const stopMediaTracks = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  };

  const sendTeleprompterAudio = async (
    blob: Blob,
    finalSegments: TeleprompterSegment[]
  ) => {
    if (parseInFlightRef.current) return;
    parseInFlightRef.current = true;
    setIsParsingAi(true);
    setTeleprompterError(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 45000);

    try {
      const fd = new FormData();
      fd.append('step', 'FOLLOWUP');
      fd.append('siteId', siteId);
      fd.append('activeSites', JSON.stringify(sites));
      fd.append('knownVendors', JSON.stringify(DEFAULT_VENDOR_TILES.map(v => v.label)));
      fd.append('teleprompter_segments', JSON.stringify(finalSegments));
      fd.append(
        'currentDraft',
        JSON.stringify({
          site_id: siteId || null,
          site_hint: siteName,
          vendor_hint: vendorHint || null,
          purchase_mode: 'DIRECT_KSEF',
          items,
          is_repair_expense: isRepairExpense,
        })
      );
      fd.append('audio', blob, 'teleprompter.webm');

      // Single call: timeout 45000ms, maxRetries: 0
      const res = await fetch('/api/plac/driver-wizard-parse', {
        method: 'POST',
        body: fd,
        signal: controller.signal,
      });

      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        transcript?: string;
        vendor_hint?: string | null;
        items?: ParsedItem[];
        is_repair_expense?: boolean;
        purpose_note?: string | null;
        extra_comment_suggestion?: string | null;
        resolved_event_date?: string | null;
      };

      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Nie udało się rozpoznać nagrania.');
      }

      if (json.transcript) {
        setTranscriptPreview(json.transcript);
      }
      if (json.vendor_hint) {
        onChangeVendorHint(json.vendor_hint);
      }

      const parsedItems = Array.isArray(json.items) ? json.items : [];
      if (parsedItems.length > 0) {
        onSetItems(parsedItems);
      }

      if (
        json.resolved_event_date &&
        /^\d{4}-\d{2}-\d{2}$/.test(json.resolved_event_date) &&
        onChangeEventDate
      ) {
        onChangeEventDate(json.resolved_event_date);
      }

      if (json.extra_comment_suggestion && !extraNote.trim()) {
        onChangeExtraNote(json.extra_comment_suggestion);
      }

      const suggestedRepairItems = parsedItems.filter(it => Boolean(it.suggested_repair));
      const hasRepairSuggestion =
        suggestedRepairItems.length > 0 || Boolean(json.is_repair_expense);

      if (hasRepairSuggestion) {
        onToggleRepairExpense(true);
        if (suggestedRepairItems.length > 0) {
          onChangeRepairItemNames(suggestedRepairItems.map(it => it.name));
        }
        const firstWithAsset = suggestedRepairItems.find(
          it => it.suggested_asset_id || it.suggested_asset_label
        );
        if (firstWithAsset) {
          onChangeRepairAsset(
            firstWithAsset.suggested_asset_id || null,
            firstWithAsset.suggested_asset_label || null
          );
          if (!firstWithAsset.suggested_asset_id && firstWithAsset.suggested_asset_label) {
            setUseCustomAsset(true);
          }
        }
        const reasonFromItem = suggestedRepairItems.find(it => it.repair_reason_suggestion)
          ?.repair_reason_suggestion;
        if (json.purpose_note || reasonFromItem) {
          onChangeRepairReason(json.purpose_note || reasonFromItem || '');
        }
      }

      setSubView('CONTRACT_REVIEW');
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      setTeleprompterError(
        isAbort
          ? 'Przekroczono czas oczekiwania na analizę nagrania (45s). Możesz przejść do trybu ręcznego bez utraty danych.'
          : err instanceof Error
            ? err.message
            : 'Błąd połączenia podczas analizy nagrania.'
      );
    } finally {
      clearTimeout(timeoutId);
      parseInFlightRef.current = false;
      setIsParsingAi(false);
    }
  };

  const startTeleprompterRecording = async () => {
    if (!isOnline) {
      setTeleprompterError('Brak połączenia z internetem. Użyj trybu ręcznego.');
      setSubView('TELEPROMPTER');
      return;
    }

    setTeleprompterError(null);
    setCardIdx(0);
    setRecordingSec(0);
    cancelledRef.current = false;
    setSubView('TELEPROMPTER');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recordStartMsRef.current = Date.now();
      segmentsRef.current = [
        {
          cardId: TELEPROMPTER_CARDS[0].id,
          cardIndex: 0,
          label: TELEPROMPTER_CARDS[0].title,
          startSec: 0,
          endSec: null,
        },
      ];

      recorder.ondataavailable = e => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const totalSec = Math.max(
          0,
          Math.round(((Date.now() - recordStartMsRef.current) / 1000) * 10) / 10
        );
        stopMediaTracks();
        setIsRecording(false);
        if (cancelledRef.current) return;

        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size === 0) {
          setTeleprompterError('Nagranie jest puste. Spróbuj ponownie lub wpisz ręcznie.');
          return;
        }
        const finalized = finalizeTeleprompterSegments(segmentsRef.current, totalSec);
        void sendTeleprompterAudio(blob, finalized);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setRecordingSec(Math.floor((Date.now() - recordStartMsRef.current) / 1000));
      }, 500);
    } catch {
      stopMediaTracks();
      setIsRecording(false);
      setTeleprompterError(
        'Brak dostępu do mikrofonu. Możesz przejść od razu do trybu ręcznego.'
      );
    }
  };

  const switchTeleprompterCard = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= TELEPROMPTER_CARDS.length) return;
    const nowSec = Math.max(
      0,
      Math.round(((Date.now() - recordStartMsRef.current) / 1000) * 10) / 10
    );
    const updated = [...segmentsRef.current];
    if (updated.length > 0 && updated[updated.length - 1].endSec === null) {
      updated[updated.length - 1] = {
        ...updated[updated.length - 1],
        endSec: nowSec,
      };
    }
    const card = TELEPROMPTER_CARDS[nextIdx];
    updated.push({
      cardId: card.id,
      cardIndex: nextIdx,
      label: card.title,
      startSec: nowSec,
      endSec: null,
    });
    segmentsRef.current = updated;
    setCardIdx(nextIdx);
  };

  const stopAndAnalyzeTeleprompter = () => {
    if (parseInFlightRef.current) return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelTeleprompterToManual = () => {
    cancelledRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopMediaTracks();
      setIsRecording(false);
    }
    setTeleprompterError(null);
    setSubView('MANUAL_VENDOR');
  };

  // --- SUBMIT ---
  const handleFinalSubmit = () => {
    if (draftItemText.trim()) {
      const parsed = parseQuickItemInput(draftItemText);
      if (parsed.length > 0) {
        onAddItems(parsed);
        onChangeDraftItemText('');
      }
    }

    if (!validation.valid || repairSectionError) {
      setShowValidation(true);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    if (isOnline) {
      onSubmitOnline(validation.effectiveItems, isRepairExpense);
    } else {
      onSaveOffline(validation.effectiveItems, isRepairExpense);
    }
  };

  // --- VIEW 1: MODE_SELECT (No splash) ---
  if (subView === 'MODE_SELECT') {
    return (
      <main className="max-w-md mx-auto w-full flex-1 flex flex-col p-4 space-y-5">
        <div className="space-y-1">
          <h1 className="text-[26px] leading-tight font-black text-slate-100">
            Faktura poszła na KSeF
          </h1>
          <p className="text-sm text-[#9fb3d1]">
            Budowa: <span className="font-bold text-slate-100">{siteName}</span> · {eventDate}
          </p>
        </div>

        <div className="space-y-3.5">
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => void startTeleprompterRecording()}
            className="w-full min-h-[132px] rounded-3xl border-2 border-[#38bdf8]/70 hover:border-[#38bdf8] bg-[#111b2e] p-5 text-left flex items-start gap-4 active:scale-[0.98] transition shadow-lg disabled:opacity-45"
          >
            <span className="text-4xl shrink-0 pt-1">🎤</span>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-xl font-black text-[#38bdf8]">
                Nagrywam ciągiem (Teleprompter)
              </div>
              <p className="text-sm text-[#9fb3d1] leading-snug">
                Mówisz raz, klikając „Dalej” między kartami: sklep, pozycje i ewentualna naprawa sprzętu.
              </p>
              {!isOnline && (
                <p className="text-xs font-bold text-amber-300 pt-1">
                  Offline — użyj trybu ręcznego poniżej.
                </p>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSubView('MANUAL_VENDOR')}
            className="w-full min-h-[124px] rounded-3xl border-2 border-[#33415c] hover:border-slate-400 bg-[#111b2e] p-5 text-left flex items-start gap-4 active:scale-[0.98] transition shadow-lg"
          >
            <span className="text-4xl shrink-0 pt-1">✍️</span>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-xl font-black text-slate-100">
                Wpisuję ręcznie (krok po kroku, 0 AI)
              </div>
              <p className="text-sm text-[#9fb3d1] leading-snug">
                Wybierasz sklep, wpisujesz pozycje i sprawdzasz podsumowanie przed wysłaniem.
              </p>
            </div>
          </button>
        </div>
      </main>
    );
  }

  // --- VIEW 2: TELEPROMPTER ---
  if (subView === 'TELEPROMPTER') {
    const activeCard = TELEPROMPTER_CARDS[cardIdx];
    const isLastCard = cardIdx === TELEPROMPTER_CARDS.length - 1;

    return (
      <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
        <div className="flex-1 p-4 space-y-5 pb-36">
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-0.5">
              <h1 className="text-xl font-black text-slate-100">Teleprompter</h1>
              <p className="text-xs text-[#9fb3d1]">
                Karta {cardIdx + 1} z {TELEPROMPTER_CARDS.length}
              </p>
            </div>
            {isRecording && (
              <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/70 bg-rose-500/20 px-3 py-1.5 text-xs font-black text-rose-200 animate-pulse">
                <span className="w-2 h-2 rounded-full bg-rose-400" />
                Nagrywam · {recordingSec}s
              </div>
            )}
          </div>

          {/* Card progress */}
          <div className="flex gap-1.5">
            {TELEPROMPTER_CARDS.map((c, idx) => (
              <div
                key={c.id}
                className={`h-2 flex-1 rounded-full transition-colors ${
                  idx <= cardIdx ? 'bg-[#38bdf8]' : 'bg-[#1e293b]'
                }`}
              />
            ))}
          </div>

          {isParsingAi ? (
            <div className="min-h-[240px] rounded-3xl border border-[#38bdf8]/50 bg-[#111b2e] p-6 flex flex-col items-center justify-center text-center gap-3">
              <span className="text-4xl animate-pulse">✨</span>
              <div className="text-lg font-black text-[#38bdf8]">
                Analizuję nagranie i sprawdzam katalog sprzętu...
              </div>
              <p className="text-xs text-[#9fb3d1]">
                Za chwilę zobaczysz ekran podsumowania do zatwierdzenia.
              </p>
            </div>
          ) : teleprompterError ? (
            <div className="rounded-3xl border-2 border-rose-500/70 bg-rose-950/60 p-5 space-y-4">
              <div className="text-base font-black text-rose-200">
                ⚠️ {teleprompterError}
              </div>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => void startTeleprompterRecording()}
                  className="w-full min-h-[52px] rounded-2xl border border-[#38bdf8] bg-[#38bdf8]/15 text-[#38bdf8] text-sm font-black px-4 py-3"
                >
                  🔄 Spróbuj nagrać ponownie
                </button>
                <button
                  type="button"
                  onClick={cancelTeleprompterToManual}
                  className="w-full min-h-[54px] rounded-2xl bg-[#fbbf24] text-slate-950 text-sm font-black px-4 py-3"
                >
                  ✍️ Przejdź do trybu ręcznego (bez utraty danych)
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border-2 border-[#38bdf8]/60 bg-[#111b2e] p-6 space-y-4 shadow-xl">
              <div className="text-xs font-black uppercase tracking-wider text-[#38bdf8]">
                {activeCard.title}
              </div>
              <h2 className="text-2xl font-black text-slate-100 leading-snug">
                {activeCard.prompt}
              </h2>
              <p className="text-sm text-[#9fb3d1] leading-relaxed bg-[#0B1220] rounded-2xl p-3.5 border border-[#33415c]">
                {activeCard.examples}
              </p>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={cardIdx === 0 || !isRecording}
                  onClick={() => switchTeleprompterCard(cardIdx - 1)}
                  className="min-h-[48px] rounded-2xl border border-[#33415c] bg-[#0B1220] px-4 text-xs font-black text-slate-200 disabled:opacity-35"
                >
                  ← Wstecz
                </button>
                {!isLastCard && (
                  <button
                    type="button"
                    disabled={!isRecording}
                    onClick={() => switchTeleprompterCard(cardIdx + 1)}
                    className="flex-1 min-h-[52px] rounded-2xl bg-[#38bdf8] text-slate-950 text-sm font-black px-4 active:scale-[0.98] transition disabled:opacity-40"
                  >
                    Dalej →
                  </button>
                )}
              </div>
            </div>
          )}

          {!isParsingAi && !teleprompterError && (
            <button
              type="button"
              onClick={cancelTeleprompterToManual}
              className="w-full py-2 text-xs font-bold text-[#9fb3d1] hover:text-white text-center"
            >
              Przejdź do trybu ręcznego
            </button>
          )}
        </div>

        {!isParsingAi && !teleprompterError && (
          <BottomCta
            label={isRecording ? '⏹ Stop i analizuj' : '🎤 Rozpocznij nagranie'}
            onClick={isRecording ? stopAndAnalyzeTeleprompter : () => void startTeleprompterRecording()}
            variant={isRecording ? 'amber' : 'sky'}
            disabled={isParsingAi}
          />
        )}
      </main>
    );
  }

  // --- VIEW 3: MANUAL_VENDOR ---
  if (subView === 'MANUAL_VENDOR') {
    const canNext = vendorHint.trim().length > 0;
    return (
      <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
        <div className="flex-1 p-4 space-y-5 pb-36">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-[#38bdf8]">
                Tryb ręczny · Krok 1 z 3
              </div>
              <h1 className="text-2xl font-black text-slate-100">Sklep / hurtownia</h1>
            </div>
            <button
              type="button"
              onClick={() => setSubView('MODE_SELECT')}
              className="text-xs font-bold text-[#9fb3d1] hover:text-white px-2 py-1"
            >
              Zmień tryb
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {DEFAULT_VENDOR_TILES.map(tile => {
              const active = vendorHint.trim().toLowerCase() === tile.vendor_hint.toLowerCase();
              return (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() => onChangeVendorHint(tile.vendor_hint)}
                  className={`min-h-[52px] rounded-2xl border px-3 py-2 text-left text-xs font-black transition active:scale-[0.98] ${
                    active
                      ? 'border-[#38bdf8] bg-[#38bdf8]/20 text-[#38bdf8]'
                      : 'border-[#33415c] bg-[#111b2e] text-slate-100 hover:border-slate-500'
                  }`}
                >
                  {tile.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ksef-vendor-input"
              className="text-xs font-black uppercase tracking-wider text-[#9fb3d1]"
            >
              Lub wpisz inny sklep / hurtownię
            </label>
            <input
              id="ksef-vendor-input"
              type="text"
              value={vendorHint}
              onChange={e => onChangeVendorHint(e.target.value)}
              placeholder="np. Mrówka, PSB, hurtownia..."
              className="w-full min-h-[54px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-3 text-base font-bold text-white placeholder:text-[#9fb3d1]/60"
            />
          </div>
        </div>

        <BottomCta
          label="Dalej: Pozycje →"
          disabled={!canNext}
          onClick={() => setSubView('MANUAL_ITEMS')}
          variant="sky"
        />
      </main>
    );
  }

  // --- VIEW 4: MANUAL_ITEMS ---
  if (subView === 'MANUAL_ITEMS') {
    const effectiveCount =
      items.length + (draftItemText.trim() ? parseQuickItemInput(draftItemText).length : 0);

    return (
      <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
        <div className="flex-1 p-4 space-y-5 pb-36">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-[#38bdf8]">
                Tryb ręczny · Krok 2 z 3
              </div>
              <h1 className="text-2xl font-black text-slate-100">Kupione pozycje</h1>
              <p className="text-xs text-[#9fb3d1]">Sklep: {vendorHint}</p>
            </div>
            <button
              type="button"
              onClick={() => setSubView('MANUAL_VENDOR')}
              className="text-xs font-bold text-[#9fb3d1] hover:text-white px-2 py-1"
            >
              ← Sklep
            </button>
          </div>

          <section className="space-y-3 rounded-3xl border border-[#38bdf8]/40 bg-[#111b2e] p-4">
            <label
              htmlFor="ksef-item-input"
              className="text-xs font-black uppercase tracking-wider text-[#38bdf8] block"
            >
              Dodaj pozycję (min. 1)
            </label>
            <div className="flex gap-2">
              <input
                id="ksef-item-input"
                type="text"
                value={draftItemText}
                onChange={e => onChangeDraftItemText(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCommitDraftText();
                  }
                }}
                placeholder="np. 1 akryl biały, pasek klinowy"
                className="flex-1 min-w-0 min-h-[52px] rounded-2xl border border-[#33415c] bg-[#0B1220] px-3.5 py-2.5 text-sm font-bold text-white placeholder:text-[#9fb3d1]/60"
              />
              <button
                type="button"
                onClick={handleCommitDraftText}
                disabled={!draftItemText.trim()}
                className="min-h-[52px] rounded-2xl border border-[#38bdf8] bg-[#38bdf8]/15 px-4 text-sm font-black text-[#38bdf8] disabled:opacity-40 shrink-0"
              >
                Dodaj
              </button>
            </div>
            <p className="text-[11px] text-[#9fb3d1] leading-snug">
              Możesz wpisać kilka pozycji po przecinku. Ilość i jednostkę poprawisz poniżej.
            </p>
          </section>

          {items.length > 0 && (
            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  className="rounded-2xl border border-[#33415c] bg-[#111b2e] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={e => handleUpdateItemField(idx, { name: e.target.value })}
                      className="flex-1 min-w-0 rounded-xl border border-[#33415c]/70 bg-[#0B1220] px-3 py-1.5 text-sm font-bold text-white"
                    />
                    <button
                      type="button"
                      aria-label={`Usuń pozycję ${item.name}`}
                      onClick={() => onRemoveItem(idx)}
                      className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500/40 text-xs font-black shrink-0"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={item.quantity ?? ''}
                      onChange={e => {
                        const val = e.target.value;
                        handleUpdateItemField(idx, {
                          quantity: val === '' ? null : Number(val),
                        });
                      }}
                      placeholder="Ilość"
                      className="w-24 rounded-xl border border-[#33415c]/70 bg-[#0B1220] px-3 py-1.5 text-xs font-bold text-slate-100"
                    />
                    <input
                      type="text"
                      value={item.unit ?? ''}
                      onChange={e =>
                        handleUpdateItemField(idx, {
                          unit: e.target.value ? e.target.value : null,
                        })
                      }
                      placeholder="Jedn. (np. szt)"
                      className="flex-1 min-w-0 rounded-xl border border-[#33415c]/70 bg-[#0B1220] px-3 py-1.5 text-xs font-bold text-slate-100"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <BottomCta
          label="Dalej: Przegląd Kontraktu →"
          disabled={effectiveCount === 0}
          onClick={() => {
            if (draftItemText.trim()) handleCommitDraftText();
            setSubView('CONTRACT_REVIEW');
          }}
          variant="sky"
        />
      </main>
    );
  }

  // --- VIEW 5: CONTRACT_REVIEW ---
  return (
    <main className="max-w-md mx-auto w-full flex-1 flex flex-col">
      <div className="flex-1 p-4 space-y-5 pb-36">
        <div className="space-y-1">
          <div className="text-xs font-black uppercase tracking-wider text-[#38bdf8]">
            Przegląd Kontraktu
          </div>
          <h1 className="text-2xl font-black text-slate-100">
            Sprawdź przed wysyłką do Biura
          </h1>
          {transcriptPreview && (
            <p className="text-xs text-[#9fb3d1] bg-[#111b2e] border border-[#33415c] rounded-2xl p-2.5 leading-snug">
              🎤 Rozpoznano: „{transcriptPreview}”
            </p>
          )}
        </div>

        {showValidation && (!validation.valid || repairSectionError) && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-500/70 bg-rose-950/70 p-3.5 space-y-1 text-xs font-bold text-rose-200"
          >
            {validation.errors.map(err => (
              <div key={err}>• {err}</div>
            ))}
            {repairSectionError && <div>• {repairSectionError}</div>}
          </div>
        )}

        {/* Budowa, data, sklep */}
        <section className="rounded-3xl border border-[#33415c] bg-[#111b2e] p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9fb3d1]">Budowa i data</span>
            <span className="font-bold text-slate-100">
              {siteName} · {eventDate}
            </span>
          </div>

          <div className="border-t border-[#33415c]/70 pt-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#9fb3d1]">Sklep / hurtownia</span>
              <div className="flex items-center gap-2">
                <span className="font-black text-[#38bdf8]">
                  {vendorHint || 'Brak'}
                </span>
                <button
                  type="button"
                  onClick={() => setIsEditingVendorOnContract(v => !v)}
                  className="rounded-lg border border-[#33415c] px-2 py-0.5 text-[11px] font-bold text-slate-200"
                >
                  {isEditingVendorOnContract ? 'Gotowe' : 'Popraw'}
                </button>
              </div>
            </div>
            {isEditingVendorOnContract && (
              <input
                type="text"
                value={vendorHint}
                onChange={e => onChangeVendorHint(e.target.value)}
                placeholder="Wpisz nazwę sklepu..."
                className="w-full min-h-[44px] rounded-xl border border-[#38bdf8]/50 bg-[#0B1220] px-3 text-sm font-bold text-white"
              />
            )}
          </div>
        </section>

        {/* Lista pozycji z opcją szybkiej poprawy */}
        <section className="rounded-3xl border border-[#33415c] bg-[#111b2e] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-[#38bdf8]">
              Pozycje ({validation.effectiveItems.length})
            </span>
            <button
              type="button"
              onClick={() => setIsAddingItemOnContract(v => !v)}
              className="rounded-lg border border-[#38bdf8]/50 bg-[#38bdf8]/10 px-2.5 py-1 text-[11px] font-black text-[#38bdf8]"
            >
              {isAddingItemOnContract ? 'Ukryj dodawanie' : '+ Dodaj / popraw'}
            </button>
          </div>

          {isAddingItemOnContract && (
            <div className="flex gap-2">
              <input
                type="text"
                value={draftItemText}
                onChange={e => onChangeDraftItemText(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCommitDraftText();
                  }
                }}
                placeholder="np. 2 szt akryl biały"
                className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-[#33415c] bg-[#0B1220] px-3 text-sm font-bold text-white"
              />
              <button
                type="button"
                onClick={handleCommitDraftText}
                disabled={!draftItemText.trim()}
                className="min-h-[44px] rounded-xl bg-[#38bdf8] text-slate-950 px-3 text-xs font-black disabled:opacity-40"
              >
                Dodaj
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {items.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="inline-flex items-center gap-2 rounded-2xl border border-[#38bdf8]/40 bg-[#0B1220] pl-3 pr-1.5 py-1.5 text-xs font-bold text-slate-100"
              >
                <span>{formatItemBadge(item)}</span>
                <button
                  type="button"
                  aria-label={`Usuń ${item.name}`}
                  onClick={() => {
                    onRemoveItem(idx);
                    if (repairItemNames.includes(item.name)) {
                      onChangeRepairItemNames(repairItemNames.filter(n => n !== item.name));
                    }
                  }}
                  className="w-6 h-6 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500/40 text-xs font-black flex items-center justify-center"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Dodatkowa uwaga */}
        <section className="space-y-1.5">
          <label
            htmlFor="ksef-extra-note"
            className="text-xs font-black uppercase tracking-wider text-[#9fb3d1]"
          >
            Dodatkowa uwaga (opcjonalnie)
          </label>
          <input
            id="ksef-extra-note"
            type="text"
            value={extraNote}
            onChange={e => onChangeExtraNote(e.target.value)}
            placeholder="np. pilne na dach, odebrał Mirek..."
            className="w-full min-h-[48px] rounded-2xl border border-[#33415c] bg-[#111b2e] px-4 py-2.5 text-sm font-medium text-white placeholder:text-[#9fb3d1]/60"
          />
        </section>

        {/* Sekcja: Koszt naprawy / części do sprzętu (do Konserwatora) */}
        <section
          className={`rounded-3xl border-2 p-4 space-y-4 transition ${
            isRepairExpense
              ? 'border-[#fbbf24]/80 bg-[#111b2e]'
              : 'border-[#33415c] bg-[#111b2e]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-[#fbbf24]">
                🔧 Naprawa / część do sprzętu lub auta (do Konserwatora)
              </div>
              <p className="text-[11px] text-[#9fb3d1] mt-0.5">
                Zaznacz tylko wtedy, gdy wśród pozycji jest część zamienna, serwis lub naprawa sprzętu/auta.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !isRepairExpense;
                onToggleRepairExpense(next);
                if (!next) {
                  onChangeRepairItemNames([]);
                }
              }}
              className={`min-h-[40px] rounded-xl px-3 text-xs font-black shrink-0 transition ${
                isRepairExpense
                  ? 'bg-[#fbbf24] text-slate-950'
                  : 'border border-[#fbbf24]/60 bg-[#fbbf24]/15 text-[#fbbf24]'
              }`}
            >
              {isRepairExpense ? 'Aktywne ✓' : 'Jest tu naprawa'}
            </button>
          </div>

          {isRepairExpense && (
            <div className="space-y-4 pt-2 border-t border-[#33415c]/70">
              {/* 1. Wybór konkretnych pozycji z koszyka */}
              <div className="space-y-2">
                <div className="text-xs font-black text-slate-100">
                  1. Które pozycje to naprawa / część? *
                </div>
                <div className="flex flex-wrap gap-2">
                  {validation.effectiveItems.map((it, idx) => {
                    const selected = repairItemNames.includes(it.name);
                    return (
                      <button
                        key={`rep-${it.name}-${idx}`}
                        type="button"
                        onClick={() => toggleRepairItemName(it.name)}
                        className={`min-h-[42px] rounded-2xl border px-3 py-1.5 text-xs font-black transition active:scale-[0.98] ${
                          selected
                            ? 'border-[#fbbf24] bg-[#fbbf24]/25 text-[#fbbf24]'
                            : 'border-[#33415c] bg-[#0B1220] text-slate-300'
                        }`}
                      >
                        {selected ? '✓ ' : ''}
                        {formatItemBadge(it)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Wybór sprzętu / pojazdu z katalogu */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-black text-slate-100">
                    2. Którego sprzętu lub auta dotyczy?
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUseCustomAsset(v => !v);
                      if (!useCustomAsset) {
                        onChangeRepairAsset(null, repairAssetLabel);
                      }
                    }}
                    className="text-[11px] font-bold text-[#38bdf8] hover:underline"
                  >
                    {useCustomAsset ? 'Wybierz z listy' : 'Wpisz własny sprzęt'}
                  </button>
                </div>

                {repairAssetLabel && (
                  <div className="rounded-xl border border-[#fbbf24]/50 bg-[#fbbf24]/10 px-3 py-2 text-xs font-bold text-[#fbbf24] flex items-center justify-between gap-2">
                    <span>Wybrano: {repairAssetLabel}</span>
                    <button
                      type="button"
                      onClick={() => onChangeRepairAsset(null, null)}
                      className="text-xs font-black px-1"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {useCustomAsset ? (
                  <input
                    type="text"
                    value={repairAssetLabel || ''}
                    onChange={e => onChangeRepairAsset(null, e.target.value || null)}
                    placeholder="np. Zagęszczarka Wacker, Bus Iveco..."
                    className="w-full min-h-[46px] rounded-xl border border-[#33415c] bg-[#0B1220] px-3 text-sm font-bold text-white"
                  />
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={catalogSearch}
                      onChange={e => setCatalogSearch(e.target.value)}
                      placeholder="Szukaj sprzętu lub rejestracji..."
                      className="w-full min-h-[42px] rounded-xl border border-[#33415c] bg-[#0B1220] px-3 text-xs font-bold text-white"
                    />
                    <div className="max-h-44 overflow-y-auto space-y-2 rounded-2xl border border-[#33415c] bg-[#0B1220] p-2">
                      {catalogLoading && (
                        <div className="text-xs text-[#9fb3d1] p-2">Ładowanie katalogu...</div>
                      )}
                      {!catalogLoading && filteredCatalog.length === 0 && (
                        <div className="text-xs text-[#9fb3d1] p-2">
                          Brak pasującego sprzętu na liście. Użyj „Wpisz własny sprzęt”.
                        </div>
                      )}
                      {onSiteCatalog.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-black uppercase text-[#34d399] px-1">
                            Na tej budowie
                          </div>
                          {onSiteCatalog.map(item => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => onChangeRepairAsset(item.id, item.label)}
                              className={`w-full text-left rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                                repairAssetId === item.id
                                  ? 'bg-[#fbbf24] text-slate-950'
                                  : 'bg-[#111b2e] text-slate-100 hover:bg-slate-800'
                              }`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      )}
                      {vehicleCatalog.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-black uppercase text-[#38bdf8] px-1">
                            Pojazdy / Flota
                          </div>
                          {vehicleCatalog.map(item => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => onChangeRepairAsset(item.id, item.label)}
                              className={`w-full text-left rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                                repairAssetId === item.id
                                  ? 'bg-[#fbbf24] text-slate-950'
                                  : 'bg-[#111b2e] text-slate-100 hover:bg-slate-800'
                              }`}
                            >
                              🚐 {item.label}
                            </button>
                          ))}
                        </div>
                      )}
                      {otherCatalog.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-black uppercase text-[#9fb3d1] px-1">
                            Pozostały sprzęt
                          </div>
                          {otherCatalog.slice(0, 30).map(item => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => onChangeRepairAsset(item.id, item.label)}
                              className={`w-full text-left rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                                repairAssetId === item.id
                                  ? 'bg-[#fbbf24] text-slate-950'
                                  : 'bg-[#111b2e] text-slate-100 hover:bg-slate-800'
                              }`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Krótki opis co się stało */}
              <div className="space-y-1.5">
                <label
                  htmlFor="ksef-repair-reason"
                  className="text-xs font-black text-slate-100"
                >
                  3. Co się stało / do czego (opcjonalnie)
                </label>
                <input
                  id="ksef-repair-reason"
                  type="text"
                  value={repairReason}
                  onChange={e => onChangeRepairReason(e.target.value)}
                  placeholder="np. Pasek pękł podczas zagęszczania..."
                  className="w-full min-h-[46px] rounded-xl border border-[#33415c] bg-[#0B1220] px-3 text-sm font-medium text-white placeholder:text-[#9fb3d1]/60"
                />
              </div>
            </div>
          )}
        </section>
      </div>

      <BottomCta
        label={
          submitting
            ? 'Wysyłam do Biura...'
            : isOnline
              ? 'Wyślij do Biura (leci na KSeF)'
              : 'Zapisz w kolejce offline'
        }
        disabled={submitting}
        onClick={handleFinalSubmit}
        variant={isOnline ? 'sky' : 'offline'}
      />
    </main>
  );
}
