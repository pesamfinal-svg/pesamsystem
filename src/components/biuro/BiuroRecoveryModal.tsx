// src/components/biuro/BiuroRecoveryModal.tsx
'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { auth } from '@/lib/firebase/config';
import type { DriverNoteRecord } from '@/components/biuro/BiuroDriverNotesPanel';
import BiuroSmartPairingView from '@/components/biuro/BiuroSmartPairingView';
import type { SavedInvoiceRecord } from '@/components/biuro/BiuroInvoicesPanel';
import type { ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';
import type {
    AccountingGroupV2,
    OnOpenMessageV2Response,
} from '@/types/biuro/knowledgeGraph.types';
import type {
    RecoveryDraftContract,
    RecoveryDraftContractItem,
    RecoveryQueueItem,
    RecoveryQueueReason,
    RecoveryQueueStatus,
    VendorExpectedPattern,
} from '@/types/biuro/recoveryQueue.types';

const VENDOR_PATTERN_OPTIONS: Array<{ id: VendorExpectedPattern; label: string }> = [
    { id: 'WZ_THEN_INVOICE', label: '📦 Wydaje WZ → potem faktura' },
    { id: 'PRE_INVOICE_DOC_WITH_DISCOUNT', label: '📋 Inne kwity (rezerwacje/zamówienia) → na FV inny nr i rabat' },
    { id: 'CONSOLIDATED_MULTI_SITE', label: '🧮 Faktury zbiorcze z kilku budów naraz' },
    { id: 'SEPARATE_OR_ADDED_TRANSPORT', label: '🚚 Transport osobno lub dopisywany na fakturze' },
    { id: 'DIRECT_PURCHASE_NO_WZ', label: '🛒 Zakup bezpośredni bez WZ' },
    { id: 'SUBCONTRACTOR_OR_SERVICE', label: '👷 Podwykonawca / usługa' },
    { id: 'FLEXIBLE_UNKNOWN', label: '❔ Różnie bywa / jeszcze nie wiem (AI samo sprawdzi)' },
];

interface SiteOption {
    id: string;
    name: string;
    location?: string;
}

interface Props {
    isOpen: boolean;
    onClose: () => void;
    sites: SiteOption[];
    invoices?: SavedInvoiceRecord[];
    deliveries?: ReconciledDelivery[];
    v2Enabled?: boolean;
    actorUid?: string | null;
    actorName?: string | null;
    onResolved: (pendingCount: number) => void | Promise<void>;
    onOpenDriverNotesTab?: () => void;
}

function cleanDigits(raw: string): string {
    return (raw || '').replace(/\D/g, '');
}

function isValidPolishNipLocal(raw: string): boolean {
    const digits = cleanDigits(raw);
    if (digits.length !== 10) return false;
    if (/^(\d)\1{9}$/.test(digits)) return false;
    const weights = [6, 5, 7, 2, 3, 4, 5, 6, 7];
    let sum = 0;
    for (let i = 0; i < 9; i++) {
        sum += Number(digits[i]) * weights[i];
    }
    const mod = sum % 11;
    if (mod === 10) return false;
    return mod === Number(digits[9]);
}

function reasonBadgeMeta(reason: RecoveryQueueReason): { label: string; cls: string } {
    switch (reason) {
        case 'NEW_VENDOR_CONFIRMATION':
            return {
                label: '🆕 Nowy kontrahent',
                cls: 'bg-amber-100 text-amber-900 border-amber-300',
            };
        case 'DUPLICATE_COLLISION':
            return {
                label: '⚠️ Kolizja / Duplikat',
                cls: 'bg-rose-100 text-rose-900 border-rose-300',
            };
        case 'GATEKEEPER_DISCREPANCY':
            return {
                label: '⚖️ Rozbieżność kwot ≥ 0,01 zł',
                cls: 'bg-orange-100 text-orange-900 border-orange-300',
            };
        case 'INVALID_NIP_OR_WZ':
            return {
                label: '🔍 Błędny NIP lub nr WZ',
                cls: 'bg-rose-100 text-rose-800 border-rose-300',
            };
        case 'SERVICE_VS_PURCHASE_AMBIGUOUS':
            return {
                label: '❓ Materiał vs Usługa',
                cls: 'bg-indigo-100 text-indigo-900 border-indigo-300',
            };
        case 'INCOMPLETE_CONTRACT':
            return {
                label: '📝 Niepełne dane',
                cls: 'bg-amber-100 text-amber-900 border-amber-300',
            };
        case 'PROCESSING_ERROR':
            return {
                label: '❌ Błąd odczytu AI',
                cls: 'bg-red-100 text-red-900 border-red-300',
            };
    }
}

export default function BiuroRecoveryModal({
    isOpen,
    onClose,
    sites,
    invoices = [],
    deliveries = [],
    v2Enabled = false,
    actorUid,
    actorName,
    onResolved,
    onOpenDriverNotesTab,
}: Props) {
    const [activeSection, setActiveSection] = useState<'RECOVERY_QUEUE' | 'PAIRING_ALERTS' | 'DRIVER_KSEF'>('RECOVERY_QUEUE');
    const pendingPairingInvoices = invoices.filter(
        inv => Boolean(inv.pending_monika_alert) && !inv.biuro_verified?.is_verified
    );
    const [statusFilter, setStatusFilter] = useState<RecoveryQueueStatus | 'ALL'>('PENDING');
    const [items, setItems] = useState<RecoveryQueueItem[]>([]);
    const [loading, setLoading] = useState(false);

    // Niepowiązane meldunki kierowców (szczególnie DIRECT_KSEF)
    const [openDriverNotes, setOpenDriverNotes] = useState<DriverNoteRecord[]>([]);
    const [loadingDriverNotes, setLoadingDriverNotes] = useState(false);
    const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
    const [editNoteDate, setEditNoteDate] = useState('');
    const [editNoteSiteId, setEditNoteSiteId] = useState('');
    const [editNoteVendor, setEditNoteVendor] = useState('');
    const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
    const [noteStatusMsg, setNoteStatusMsg] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [draft, setDraft] = useState<RecoveryDraftContract | null>(null);
    const [rejectionReason, setRejectionReason] = useState('');
    const [zoomedPreviewUrl, setZoomedPreviewUrl] = useState<string | null>(null);
    const [v2QueueInsight, setV2QueueInsight] = useState<OnOpenMessageV2Response | null>(null);
    const [v2QueueLoading, setV2QueueLoading] = useState(false);

    const onResolvedRef = useRef(onResolved);
    useEffect(() => {
        onResolvedRef.current = onResolved;
    }, [onResolved]);

    const loadDriverNotes = useCallback(async () => {
        setLoadingDriverNotes(true);
        try {
            const res = await fetch('/api/biuro/driver-note?unmatchedOnly=true', { cache: 'no-store' });
            const json = (await res.json()) as {
                success?: boolean;
                data?: DriverNoteRecord[];
            };
            if (res.ok && json.success && Array.isArray(json.data)) {
                setOpenDriverNotes(json.data);
                return json.data;
            }
        } catch {
            // ignore
        } finally {
            setLoadingDriverNotes(false);
        }
        return [] as DriverNoteRecord[];
    }, []);

    const loadQueue = useCallback(async () => {
        setLoading(true);
        setErrorMsg(null);
        try {
            const res = await fetch(`/api/biuro/recovery-queue?status=${statusFilter}`, { cache: 'no-store' });
            const json = (await res.json()) as {
                success?: boolean;
                items?: RecoveryQueueItem[];
                pendingCount?: number;
                error?: string;
            };
            if (!res.ok || !json.success) {
                throw new Error(json.error || 'Nie udało się pobrać kolejki weryfikacji.');
            }
            const nextItems = Array.isArray(json.items) ? json.items : [];
            setItems(nextItems);
            if (typeof json.pendingCount === 'number') {
                onResolvedRef.current(json.pendingCount);
            }

            setSelectedId(prev => {
                if (prev && nextItems.some(it => it.id === prev)) return prev;
                return nextItems[0]?.id || null;
            });
            return nextItems;
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'Błąd ładowania kolejki.');
            return [] as RecoveryQueueItem[];
        } finally {
            setLoading(false);
        }
    }, [statusFilter]);

    useEffect(() => {
        if (isOpen) {
            setNoteStatusMsg(null);
            setEditingNoteId(null);
            void Promise.all([loadQueue(), loadDriverNotes()]).then(([qItems, dNotes]) => {
                if (qItems.length > 0) {
                    setActiveSection('RECOVERY_QUEUE');
                } else if (pendingPairingInvoices.length > 0) {
                    setActiveSection('PAIRING_ALERTS');
                } else if (dNotes.length > 0) {
                    setActiveSection('DRIVER_KSEF');
                } else {
                    setActiveSection('RECOVERY_QUEUE');
                }
            });
        }
    }, [isOpen, loadQueue, loadDriverNotes]);

    const selectedItem = items.find(it => it.id === selectedId) || items[0] || null;

    useEffect(() => {
        if (selectedItem) {
            setDraft(JSON.parse(JSON.stringify(selectedItem.draft_contract)) as RecoveryDraftContract);
            setRejectionReason('');
            setErrorMsg(null);
        } else {
            setDraft(null);
        }
    }, [selectedItem]);

    // Wyzwalacz V2 na otwarcie wiadomości w kolejce: działa wyłącznie w trybie Silnika V2
    useEffect(() => {
        if (!v2Enabled || !isOpen || !selectedItem?.id || selectedItem.status !== 'PENDING') {
            setV2QueueInsight(null);
            setV2QueueLoading(false);
            return;
        }
        let cancelled = false;
        setV2QueueLoading(true);
        setV2QueueInsight(null);

        void (async () => {
            try {
                const headers: Record<string, string> = { 'Content-Type': 'application/json' };
                try {
                    const token = await auth.currentUser?.getIdToken();
                    if (token) headers.Authorization = `Bearer ${token}`;
                } catch {
                    // ignore token fallback
                }
                const res = await fetch('/api/biuro/v2/on-open-message', {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        sourceCollection: 'biuro_recovery_queue',
                        sourceDocId: selectedItem.id,
                    }),
                });
                const json = (await res.json()) as OnOpenMessageV2Response;
                if (!cancelled && res.ok && json?.success) {
                    setV2QueueInsight(json);
                }
            } catch {
                // ignore background V2 classification error
            } finally {
                if (!cancelled) setV2QueueLoading(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [v2Enabled, isOpen, selectedItem?.id, selectedItem?.status]);

    const applyV2GroupChoiceToDraft = (group: AccountingGroupV2) => {
        const nextKind: RecoveryDraftContract['doc_kind'] =
            group === 'WZ_DELIVERY' || group === 'RESERVATION_PRE_DOC'
                ? 'WZ'
                : group === 'FISCAL_RECEIPT'
                ? 'PARAGON'
                : group === 'FINAL_INVOICE_FOR_WZ'
                ? 'FAKTURA_KONCOWA'
                : 'FAKTURA_BEZ_WZ';
        setDraft(prev => (prev ? { ...prev, doc_kind: nextKind } : prev));
    };

    if (!isOpen) return null;

    const updateDraftField = <K extends keyof RecoveryDraftContract>(
        key: K,
        value: RecoveryDraftContract[K]
    ) => {
        setDraft(prev => (prev ? { ...prev, [key]: value } : prev));
    };

    const updateDraftItem = (idx: number, patch: Partial<RecoveryDraftContractItem>) => {
        setDraft(prev => {
            if (!prev) return prev;
            const nextItems = prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it));
            return { ...prev, items: nextItems };
        });
    };

    const addDraftItem = () => {
        setDraft(prev => {
            if (!prev) return prev;
            const nextLp = prev.items.length + 1;
            return {
                ...prev,
                items: [
                    ...prev.items,
                    {
                        lp: nextLp,
                        raw_name: '',
                        quantity: 1,
                        raw_unit: 'szt',
                        unit_price_net: null,
                        total_net: 0,
                        vat_rate: 23,
                    },
                ],
            };
        });
    };

    const removeDraftItem = (idx: number) => {
        setDraft(prev => {
            if (!prev) return prev;
            const nextItems = prev.items
                .filter((_, i) => i !== idx)
                .map((it, i) => ({ ...it, lp: i + 1 }));
            return { ...prev, items: nextItems };
        });
    };

    const recalcSumFromItems = () => {
        setDraft(prev => {
            if (!prev) return prev;
            const sumNet = prev.items.reduce((acc, it) => acc + (Number(it.total_net) || 0), 0);
            const disc = Number(prev.discount_or_transport_net || 0);
            const totalNet = Math.round((sumNet + disc) * 100) / 100;
            const totalVat = Math.round(totalNet * 0.23 * 100) / 100;
            const totalGross = Math.round((totalNet + totalVat) * 100) / 100;
            return { ...prev, total_net: totalNet, total_vat: totalVat, total_gross: totalGross };
        });
    };

    const handleApprove = async (resolutionAction: 'APPROVED_NEW' | 'REPLACED_EXISTING') => {
        if (!selectedItem || !draft) return;
        if (
            resolutionAction === 'REPLACED_EXISTING' &&
            !confirm(
                `Czy na pewno zastąpić istniejący dokument (${selectedItem.duplicate_conflict?.existing_doc_number || ''
                }) tym nowym zgłoszeniem?`
            )
        ) {
            return;
        }

        setSubmitting(true);
        setErrorMsg(null);
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 45_000);
        try {
            const res = await fetch('/api/biuro/recovery-queue', {
                method: 'POST',
                signal: controller.signal,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'APPROVE',
                    queueId: selectedItem.id,
                    editedContract: draft,
                    resolutionAction,
                    actorUid: actorUid || null,
                    actorName: actorName || 'Biuro',
                }),
            });
            const json = (await res.json()) as {
                success?: boolean;
                error?: string;
                pendingCount?: number;
            };
            if (!res.ok || !json.success) {
                throw new Error(json.error || 'Nie udało się zatwierdzić dokumentu.');
            }
            if (typeof json.pendingCount === 'number') {
                await Promise.resolve(onResolvedRef.current(json.pendingCount));
            }
            await loadQueue();
            if (json.pendingCount === 0 && statusFilter === 'PENDING') {
                onClose();
            }
        } catch (err: unknown) {
            if (err instanceof DOMException && err.name === 'AbortError') {
                setErrorMsg('Przekroczono czas oczekiwania na zapis (45 s). Odśwież kolejkę i sprawdź, czy dokument się zapisał.');
            } else {
                setErrorMsg(err instanceof Error ? err.message : 'Błąd zatwierdzania.');
            }
        } finally {
            clearTimeout(timeoutId);
            setSubmitting(false);
        }
    };

    const handleReject = async (rejectionAction: 'REJECTED_DUPLICATE' | 'REJECTED_INVALID') => {
        if (!selectedItem) return;
        setSubmitting(true);
        setErrorMsg(null);
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30_000);
        try {
            const res = await fetch('/api/biuro/recovery-queue', {
                method: 'POST',
                signal: controller.signal,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'REJECT',
                    queueId: selectedItem.id,
                    rejectionAction,
                    rejectionReason:
                        rejectionReason.trim() ||
                        (rejectionAction === 'REJECTED_DUPLICATE'
                            ? 'Odrzucono jako duplikat w Biurze'
                            : 'Odrzucono jako nieczytelny / błędny dokument'),
                    actorUid: actorUid || null,
                    actorName: actorName || 'Biuro',
                }),
            });
            const json = (await res.json()) as {
                success?: boolean;
                error?: string;
                pendingCount?: number;
            };
            if (!res.ok || !json.success) {
                throw new Error(json.error || 'Nie udało się odrzucić zgłoszenia.');
            }
            if (typeof json.pendingCount === 'number') {
                await Promise.resolve(onResolvedRef.current(json.pendingCount));
            }
            await loadQueue();
            if (json.pendingCount === 0 && statusFilter === 'PENDING') {
                onClose();
            }
        } catch (err: unknown) {
            if (err instanceof DOMException && err.name === 'AbortError') {
                setErrorMsg('Przekroczono czas oczekiwania na odrzucenie (30 s). Spróbuj ponownie.');
            } else {
                setErrorMsg(err instanceof Error ? err.message : 'Błąd odrzucenia.');
            }
        } finally {
            clearTimeout(timeoutId);
            setSubmitting(false);
        }
    };

    const previewUrl = selectedItem?.source_file?.storage_path
        ? `/api/biuro/document-preview?path=${encodeURIComponent(selectedItem.source_file.storage_path)}`
        : null;
    const isImagePreview = Boolean(
        selectedItem?.source_file?.mime_type?.startsWith('image/') ||
        /\.(png|jpe?g|webp)$/i.test(selectedItem?.source_file?.storage_path || '')
    );

    const existingDupPreviewUrl = selectedItem?.duplicate_conflict?.existing_source_file?.storage_path
        ? `/api/biuro/document-preview?path=${encodeURIComponent(
            selectedItem.duplicate_conflict.existing_source_file.storage_path
        )}`
        : null;

    const nipValidNow = draft ? isValidPolishNipLocal(draft.vendor_nip) : false;

    return (
        <div
            className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
            onClick={onClose}
        >
            <div
                className="bg-white rounded-2xl max-w-7xl w-full h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
                onClick={e => e.stopPropagation()}
            >
                {/* Nagłówek */}
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3">
                        <span className="text-2xl">🚨</span>
                        <div>
                            <h2 className="text-base font-black text-slate-900">
                                Kolejka weryfikacji Biura (Sprawdź)
                            </h2>
                            <p className="text-xs text-slate-500">
                                Nowi kontrahenci, duplikaty WZ/FV, rozbieżności od +0,01 zł i błędy odczytu — nic nie trafia do księgowości bez zatwierdzenia.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {/* Przełącznik 3 sekcji alertów Moniki */}
                        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 mr-1">
                            <button
                                type="button"
                                onClick={() => setActiveSection('RECOVERY_QUEUE')}
                                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                                    activeSection === 'RECOVERY_QUEUE'
                                        ? 'bg-slate-900 text-white'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                Kolejka wyjątków ({items.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveSection('PAIRING_ALERTS')}
                                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                                    activeSection === 'PAIRING_ALERTS'
                                        ? 'bg-indigo-700 text-white'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                🔀 Parowanie i podział ({pendingPairingInvoices.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveSection('DRIVER_KSEF')}
                                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                                    activeSection === 'DRIVER_KSEF'
                                        ? 'bg-amber-600 text-white'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                📲 Zgłoszone na KSeF ({openDriverNotes.length})
                            </button>
                        </div>

                        {activeSection === 'RECOVERY_QUEUE' && (
                            <>
                                {(
                                    [
                                        { id: 'PENDING', label: 'Oczekujące' },
                                        { id: 'APPROVED', label: 'Zatwierdzone' },
                                        { id: 'REJECTED', label: 'Odrzucone' },
                                        { id: 'ALL', label: 'Wszystkie' },
                                    ] as const
                                ).map(tab => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setStatusFilter(tab.id)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${statusFilter === tab.id
                                                ? 'bg-slate-900 text-white border-slate-900'
                                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                            }`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </>
                        )}

                        <button
                            type="button"
                            onClick={() => {
                                void loadQueue();
                                void loadDriverNotes();
                            }}
                            disabled={loading || loadingDriverNotes}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer disabled:opacity-50"
                        >
                            {loading || loadingDriverNotes ? 'Ładowanie...' : '↻ Odśwież'}
                        </button>

                        <button
                            type="button"
                            onClick={onClose}
                            className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-bold flex items-center justify-center cursor-pointer"
                        >
                            ✕
                        </button>
                    </div>
                </div>

                {/* Treść główna */}
                {activeSection === 'PAIRING_ALERTS' ? (
                    <BiuroSmartPairingView
                        invoices={pendingPairingInvoices}
                        deliveries={deliveries}
                        sites={sites}
                        v2Enabled={v2Enabled}
                        actorUid={actorUid}
                        actorName={actorName}
                        onApproved={async () => {
                            await Promise.resolve(onResolvedRef.current(items.length));
                        }}
                    />
                ) : activeSection === 'DRIVER_KSEF' ? (
                    <div className="flex-1 min-h-0 overflow-y-auto p-5 bg-slate-50 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h3 className="text-sm font-black text-slate-900">
                                    📲 Niepowiązane meldunki kierowców (czekające na fakturę KSeF / WZ)
                                </h3>
                                <p className="text-xs text-slate-500">
                                    Możesz poprawić datę zdarzenia, budowę lub nazwę sklepu, aby ułatwić automatyczne spięcie z fakturą.
                                </p>
                            </div>
                            {onOpenDriverNotesTab && (
                                <button
                                    type="button"
                                    onClick={onOpenDriverNotesTab}
                                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                                >
                                    Otwórz pełną zakładkę Meldunki kierowców &rarr;
                                </button>
                            )}
                        </div>

                        {noteStatusMsg && (
                            <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                                {noteStatusMsg}
                            </div>
                        )}
                        {errorMsg && (
                            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                                {errorMsg}
                            </div>
                        )}

                        {loadingDriverNotes && openDriverNotes.length === 0 ? (
                            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                                Ładowanie meldunków...
                            </div>
                        ) : openDriverNotes.length === 0 ? (
                            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                                <div className="text-3xl">✅</div>
                                <div className="text-sm font-bold text-slate-800">Brak oczekujących meldunków kierowców</div>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {openDriverNotes.map(note => {
                                    const isEditing = editingNoteId === note.id;
                                    const isKsef = note.purchase_mode === 'DIRECT_KSEF';
                                    const itemsList = Array.isArray(note.items) ? note.items : [];
                                    return (
                                        <div
                                            key={note.id}
                                            className="bg-white rounded-2xl border border-amber-300 p-4 shadow-xs space-y-3"
                                        >
                                            <div className="flex flex-wrap items-start justify-between gap-3">
                                                <div className="space-y-1.5">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                                            {isKsef ? '🟡 Oczekuje na fakturę KSeF' : '🟡 Oczekuje na WZ'}
                                                        </span>
                                                        <span className="text-xs font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                                                            📅 {note.event_date || 'brak daty'}
                                                        </span>
                                                        <span className="text-xs font-semibold text-slate-700">
                                                            👷 {note.driver_name || 'Kierowca'}
                                                        </span>
                                                    </div>
                                                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                                                        <span>
                                                            <span className="text-slate-400">Budowa: </span>
                                                            <strong className="text-slate-900">{note.site_hint || note.site_id || '—'}</strong>
                                                        </span>
                                                        <span>
                                                            <span className="text-slate-400">Sklep: </span>
                                                            <strong className="text-slate-900">{note.vendor_hint || '—'}</strong>
                                                        </span>
                                                    </div>
                                                    {itemsList.length > 0 && (
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {itemsList.map((it, i) => (
                                                                <span
                                                                    key={`${note.id}-m-it-${i}`}
                                                                    className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-xs border border-slate-200"
                                                                >
                                                                    {typeof it.quantity === 'number' ? `${it.quantity}${it.unit ? ` ${it.unit}` : ''} ` : ''}
                                                                    {it.name}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                    {note.raw_text && (
                                                        <p className="text-xs text-slate-600">{note.raw_text}</p>
                                                    )}
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (isEditing) {
                                                            setEditingNoteId(null);
                                                        } else {
                                                            setEditingNoteId(note.id);
                                                            setEditNoteDate((note.event_date || '').slice(0, 10));
                                                            setEditNoteSiteId(note.site_id || '');
                                                            setEditNoteVendor(note.vendor_hint || '');
                                                            setNoteStatusMsg(null);
                                                        }
                                                    }}
                                                    className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 cursor-pointer shrink-0"
                                                >
                                                    {isEditing ? 'Anuluj' : '✏️ Popraw dane'}
                                                </button>
                                            </div>

                                            {isEditing && (
                                                <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl">
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                                            Data zdarzenia
                                                        </label>
                                                        <input
                                                            type="date"
                                                            value={editNoteDate}
                                                            onChange={e => setEditNoteDate(e.target.value)}
                                                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                                            Budowa
                                                        </label>
                                                        <select
                                                            value={editNoteSiteId}
                                                            onChange={e => setEditNoteSiteId(e.target.value)}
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
                                                            value={editNoteVendor}
                                                            onChange={e => setEditNoteVendor(e.target.value)}
                                                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                                                        />
                                                    </div>
                                                    <div className="sm:col-span-3 flex justify-end gap-2">
                                                        <button
                                                            type="button"
                                                            disabled={savingNoteId === note.id}
                                                            onClick={async () => {
                                                                setSavingNoteId(note.id);
                                                                setErrorMsg(null);
                                                                try {
                                                                    const selectedSite = sites.find(s => s.id === editNoteSiteId);
                                                                    const res = await fetch('/api/biuro/driver-note', {
                                                                        method: 'PATCH',
                                                                        headers: { 'Content-Type': 'application/json' },
                                                                        body: JSON.stringify({
                                                                            id: note.id,
                                                                            event_date: editNoteDate,
                                                                            site_id: editNoteSiteId || null,
                                                                            site_name: selectedSite?.name || note.site_hint || null,
                                                                            vendor_hint: editNoteVendor.trim() || null,
                                                                        }),
                                                                    });
                                                                    const json = (await res.json()) as { success?: boolean; error?: string };
                                                                    if (!res.ok || !json.success) {
                                                                        throw new Error(json.error || 'Nie udało się zapisać zmian.');
                                                                    }
                                                                    setEditingNoteId(null);
                                                                    setNoteStatusMsg('Zapisano poprawki w meldunku.');
                                                                    await loadDriverNotes();
                                                                    await Promise.resolve(onResolvedRef.current(items.length));
                                                                } catch (err: unknown) {
                                                                    setErrorMsg(err instanceof Error ? err.message : 'Błąd zapisu.');
                                                                } finally {
                                                                    setSavingNoteId(null);
                                                                }
                                                            }}
                                                            className="px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
                                                        >
                                                            {savingNoteId === note.id ? 'Zapisywanie...' : '💾 Zapisz zmiany'}
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                ) : (
                <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
                    {/* Lewa kolumna: lista kolejki */}
                    <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70 overflow-y-auto p-3 space-y-2 max-h-64 lg:max-h-none">
                        {loading && items.length === 0 ? (
                            <div className="p-6 text-center text-xs text-slate-500">Ładowanie kolejki...</div>
                        ) : items.length === 0 ? (
                            <div className="p-8 text-center space-y-2">
                                <div className="text-3xl">✅</div>
                                <div className="text-sm font-bold text-slate-800">Kolejka jest pusta</div>
                                <p className="text-xs text-slate-500">
                                    Brak dokumentów w widoku „{statusFilter}”.
                                </p>
                            </div>
                        ) : (
                            items.map(item => {
                                const active = selectedItem?.id === item.id;
                                const badge = reasonBadgeMeta(item.primary_reason);
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => setSelectedId(item.id)}
                                        className={`w-full text-left rounded-xl border p-3 space-y-1.5 transition cursor-pointer ${active
                                                ? 'border-blue-600 bg-white shadow-sm ring-2 ring-blue-100'
                                                : 'border-slate-200 bg-white hover:border-slate-300'
                                            }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span
                                                className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.cls}`}
                                            >
                                                {badge.label}
                                            </span>
                                            <span className="text-[10px] font-semibold text-slate-400">
                                                {item.created_at.slice(0, 16).replace('T', ' ')}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-xs font-black text-slate-900 truncate">
                                                {item.draft_contract.doc_kind} •{' '}
                                                {item.draft_contract.document_number || 'BRAK NUMERU'}
                                            </span>
                                            {item.draft_contract.total_net !== null && (
                                                <span className="font-mono text-xs font-bold text-emerald-700 shrink-0">
                                                    {item.draft_contract.total_net.toFixed(2)} zł
                                                </span>
                                            )}
                                        </div>

                                        <div className="text-xs text-slate-700 font-semibold truncate">
                                            {item.draft_contract.vendor_name || 'Nieznany sprzedawca'}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                            <span>
                                                {item.source_origin === 'DRIVER_APP'
                                                    ? `🚚 ${item.submitted_by_name || 'Kierowca'}`
                                                    : '🏢 Biuro'}
                                            </span>
                                            <span>•</span>
                                            <span className="truncate">
                                                {item.draft_contract.target_site_name || 'Brak budowy'}
                                            </span>
                                            {item.draft_contract.is_repair_expense && (
                                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">
                                                    🔧 Naprawa
                                                </span>
                                            )}
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </div>

                    {/* Prawa kolumna: szczegóły + podgląd + edytor kontraktu */}
                    <div className="lg:col-span-8 overflow-y-auto p-5 space-y-4 bg-white">
                        {errorMsg && (
                            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800 flex items-center justify-between gap-3">
                                <span>{errorMsg}</span>
                                <button
                                    type="button"
                                    onClick={() => void loadQueue()}
                                    disabled={loading}
                                    className="px-2.5 py-1 rounded-lg border border-rose-300 bg-white hover:bg-rose-100 text-rose-800 font-bold shrink-0 cursor-pointer disabled:opacity-50"
                                >
                                    ↻ Odśwież
                                </button>
                            </div>
                        )}
                        {!selectedItem || !draft ? (
                            <div className="h-full flex items-center justify-center text-sm text-slate-400">
                                Wybierz dokument z listy po lewej, aby go zweryfikować.
                            </div>
                        ) : (
                            <>

                                {/* Baner powodu + statusu */}
                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {selectedItem.reasons.map(r => {
                                                const b = reasonBadgeMeta(r);
                                                return (
                                                    <span
                                                        key={r}
                                                        className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${b.cls}`}
                                                    >
                                                        {b.label}
                                                    </span>
                                                );
                                            })}
                                        </div>
                                        <span className="font-mono text-[11px] text-slate-500">
                                            ID: {selectedItem.id}
                                        </span>
                                    </div>
                                    <p className="text-xs font-semibold text-slate-800">
                                        {selectedItem.human_summary_pl}
                                    </p>
                                    {selectedItem.second_pass_report?.triggered && (
                                        <div className="text-[11px] text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2">
                                            <strong>2. Przejście AI (Gemini Pro):</strong>{' '}
                                            {selectedItem.second_pass_report.notes || 'Wykonano głęboką weryfikację'}
                                            {selectedItem.second_pass_report.resolved_by_second_pass
                                                ? ' (częściowo rozwiązano)'
                                                : ' (wymaga decyzji człowieka)'}
                                        </div>
                                    )}
                                </div>

                                {/* Notatka kierowcy / Naprawa */}
                                {(selectedItem.driver_note_text ||
                                    selectedItem.driver_audio_transcript ||
                                    selectedItem.linked_site_expense_id) && (
                                        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-1">
                                            <div className="text-xs font-bold text-amber-900">
                                                🎙️ Uwaga kierowcy / Naprawa sprzętu
                                            </div>
                                            {(selectedItem.driver_note_text || selectedItem.driver_audio_transcript) && (
                                                <p className="text-xs text-slate-800 italic">
                                                    „{selectedItem.driver_note_text || selectedItem.driver_audio_transcript}”
                                                </p>
                                            )}
                                            {selectedItem.linked_site_expense_id && (
                                                <p className="text-[11px] font-semibold text-emerald-800">
                                                    ✅ Zapisano równolegle w kosztach napraw sprzętu (`site_expenses`:{' '}
                                                    {selectedItem.linked_site_expense_id}) — wpis nie zginie niezależnie od decyzji.
                                                </p>
                                            )}
                                        </div>
                                    )}

                                {/* Kolizja duplikatów: porównanie 1:1 */}
                                {selectedItem.duplicate_conflict && (
                                    <div className="rounded-xl border-2 border-rose-300 bg-rose-50/50 p-4 space-y-3">
                                        <div className="flex items-center justify-between gap-2">
                                            <h3 className="text-xs font-black uppercase tracking-wider text-rose-900">
                                                ⚠️ Porównanie duplikatu (Ten dokument prawdopodobnie już istnieje)
                                            </h3>
                                            {existingDupPreviewUrl && (
                                                <button
                                                    type="button"
                                                    onClick={() => setZoomedPreviewUrl(existingDupPreviewUrl)}
                                                    className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                                                >
                                                    Podgląd istniejącego skanu ↗
                                                </button>
                                            )}
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                            <div className="rounded-lg border border-rose-200 bg-white p-3 space-y-1">
                                                <div className="text-[10px] font-black uppercase text-slate-400">
                                                    JUŻ W SYSTEMIE ({selectedItem.duplicate_conflict.collection})
                                                </div>
                                                <div className="font-mono font-bold text-slate-900">
                                                    Nr: {selectedItem.duplicate_conflict.existing_doc_number}
                                                </div>
                                                <div className="text-slate-700">
                                                    Sprzedawca: {selectedItem.duplicate_conflict.existing_vendor_name || '—'}
                                                </div>
                                                <div className="text-slate-600">
                                                    Budowa: {selectedItem.duplicate_conflict.existing_site_name || '—'}
                                                </div>
                                                <div className="font-mono font-bold text-slate-900">
                                                    Netto:{' '}
                                                    {selectedItem.duplicate_conflict.existing_total_net != null
                                                        ? `${selectedItem.duplicate_conflict.existing_total_net.toFixed(2)} zł`
                                                        : '—'}
                                                </div>
                                                <div className="text-[11px] text-slate-500">
                                                    Wprowadził: {selectedItem.duplicate_conflict.existing_driver_name || '—'} •{' '}
                                                    {(selectedItem.duplicate_conflict.existing_created_at || '').slice(0, 10)}
                                                </div>
                                            </div>

                                            <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3 space-y-1">
                                                <div className="text-[10px] font-black uppercase text-blue-600">
                                                    NOWE ZGŁOSZENIE Z KOLEJKI
                                                </div>
                                                <div className="font-mono font-bold text-slate-900">
                                                    Nr: {draft.document_number || '—'}
                                                </div>
                                                <div className="text-slate-700">
                                                    Sprzedawca: {draft.vendor_name || '—'}
                                                </div>
                                                <div className="text-slate-600">
                                                    Budowa: {draft.target_site_name || '—'}
                                                </div>
                                                <div className="font-mono font-bold text-slate-900">
                                                    Netto:{' '}
                                                    {draft.total_net != null ? `${draft.total_net.toFixed(2)} zł` : '—'}
                                                </div>
                                                <div className="text-[11px] text-slate-500">
                                                    Wysłał: {selectedItem.submitted_by_name || '—'} •{' '}
                                                    {selectedItem.created_at.slice(0, 10)}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Pytanie profilujące dla Nowego Kontrahenta (miękkie wskazówki dla Agenta-Orkiestratora) */}
                                {selectedItem.reasons.includes('NEW_VENDOR_CONFIRMATION') &&
                                    selectedItem.status === 'PENDING' && (
                                        <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50/50 p-4 space-y-2.5">
                                            <div>
                                                <div className="text-xs font-black text-indigo-950">
                                                    💡 Nowy kontrahent — jak mogą wyglądać rozliczenia z tą firmą? (opcjonalna podpowiedź dla AI)
                                                </div>
                                                <p className="text-[11px] text-indigo-800/80">
                                                    Zaznacz jedno lub kilka (nic nie blokuje się na sztywno — pomoże to Orkiestratorowi szybciej parować faktury).
                                                </p>
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {VENDOR_PATTERN_OPTIONS.map(opt => {
                                                    const selectedList = draft.vendor_billing_hints?.expected_patterns || [];
                                                    const isActive = selectedList.includes(opt.id);
                                                    return (
                                                        <button
                                                            key={opt.id}
                                                            type="button"
                                                            onClick={() => {
                                                                const nextPatterns = isActive
                                                                    ? selectedList.filter(p => p !== opt.id)
                                                                    : [...selectedList, opt.id];
                                                                updateDraftField('vendor_billing_hints', {
                                                                    expected_patterns: nextPatterns,
                                                                    free_note: draft.vendor_billing_hints?.free_note ?? null,
                                                                    updated_at: new Date().toISOString(),
                                                                });
                                                            }}
                                                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                                                                isActive
                                                                    ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs'
                                                                    : 'bg-white text-slate-700 border-indigo-200 hover:bg-indigo-100/60'
                                                            }`}
                                                        >
                                                            {opt.label}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                            <input
                                                type="text"
                                                value={draft.vendor_billing_hints?.free_note || ''}
                                                onChange={e =>
                                                    updateDraftField('vendor_billing_hints', {
                                                        expected_patterns: draft.vendor_billing_hints?.expected_patterns || [],
                                                        free_note: e.target.value,
                                                        updated_at: new Date().toISOString(),
                                                    })
                                                }
                                                placeholder="Opcjonalna notatka dla AI (np. duże rabaty na fakturze końcowej, transport fakturowany osobno)..."
                                                className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
                                            />
                                        </div>
                                    )}

                                {/* Podgląd oryginalnego pliku + Formularz edycji kontraktu */}
                                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                                    {/* Podgląd zdjęcia / PDF */}
                                    <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col gap-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-slate-700">
                                                Oryginał ({selectedItem.source_file?.file_name || 'brak pliku'})
                                            </span>
                                            {previewUrl && (
                                                <button
                                                    type="button"
                                                    onClick={() => setZoomedPreviewUrl(previewUrl)}
                                                    className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                                                >
                                                    Powiększ ↗
                                                </button>
                                            )}
                                        </div>
                                        {previewUrl ? (
                                            isImagePreview ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img
                                                    src={previewUrl}
                                                    alt={selectedItem.source_file?.file_name || 'Oryginał'}
                                                    onClick={() => setZoomedPreviewUrl(previewUrl)}
                                                    className="w-full max-h-96 object-contain rounded-lg border border-slate-200 bg-white cursor-zoom-in"
                                                />
                                            ) : (
                                                <iframe
                                                    src={previewUrl}
                                                    title={selectedItem.source_file?.file_name || 'Podgląd PDF'}
                                                    className="w-full h-96 rounded-lg border border-slate-200 bg-white"
                                                />
                                            )
                                        ) : (
                                            <div className="h-48 flex items-center justify-center text-xs text-slate-400">
                                                Brak podglądu pliku
                                            </div>
                                        )}
                                    </div>

                                    {/* Edytor pól kontraktu */}
                                    <div className="xl:col-span-7 space-y-3">
                                        {/* Autoklasyfikator V2 (widoczny wyłącznie w trybie Silnika V2) */}
                                        {v2Enabled && v2QueueLoading && (
                                            <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 px-3 py-2 text-[11px] font-semibold text-indigo-800">
                                                Graf V2 analizuje sygnały z dokumentu („Do zapłaty”, przelew, VAT, otwarte WZ)...
                                            </div>
                                        )}
                                        {v2Enabled && !v2QueueLoading && v2QueueInsight?.classification && (
                                            <div
                                                className={`rounded-xl border p-3 space-y-2 ${
                                                    v2QueueInsight.classification.certainty === 'CERTAIN'
                                                        ? 'border-emerald-200 bg-emerald-50/60'
                                                        : 'border-amber-300 bg-amber-50/70'
                                                }`}
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <span className="text-[11px] font-black text-slate-900">
                                                        {v2QueueInsight.classification.certainty === 'CERTAIN'
                                                            ? `✅ Autoklasyfikacja V2: ${v2QueueInsight.classification.group}`
                                                            : '⚖️ Sytuacja dwuznaczna („tak albo tak”) — wybierz 1 z 2:'}
                                                    </span>
                                                    <span className="text-[10px] font-mono text-slate-600">
                                                        {v2QueueInsight.candidateEdgesCount} nitek Grafu
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-slate-700">
                                                    {v2QueueInsight.classification.evidence_summary_pl}
                                                </p>
                                                {v2QueueInsight.classification.certainty === 'EITHER_OR_ASK_MONIKA' &&
                                                    v2QueueInsight.classification.either_or_choices && (
                                                        <div className="flex flex-wrap gap-2 pt-0.5">
                                                            {v2QueueInsight.classification.either_or_choices.map(ch => (
                                                                <button
                                                                    key={ch.group}
                                                                    type="button"
                                                                    onClick={() => applyV2GroupChoiceToDraft(ch.group)}
                                                                    className="px-3 py-1.5 rounded-lg bg-white border border-amber-400 hover:bg-amber-100 text-[11px] font-bold text-amber-950 cursor-pointer"
                                                                >
                                                                    {ch.button_label_pl}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                            </div>
                                        )}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                                    Rodzaj dokumentu
                                                </label>
                                                <select
                                                    disabled={selectedItem.status !== 'PENDING'}
                                                    value={draft.doc_kind}
                                                    onChange={e =>
                                                        updateDraftField(
                                                            'doc_kind',
                                                            e.target.value as RecoveryDraftContract['doc_kind']
                                                        )
                                                    }
                                                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-900"
                                                >
                                                    <option value="WZ">WZ (Dostawa)</option>
                                                    <option value="FAKTURA_BEZ_WZ">Faktura bez WZ</option>
                                                    <option value="FAKTURA_KONCOWA">Faktura końcowa (rozliczająca WZ)</option>
                                                    <option value="PARAGON">Paragon</option>
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                                    Kategoria (Towar vs Usługa)
                                                </label>
                                                <select
                                                    disabled={selectedItem.status !== 'PENDING'}
                                                    value={draft.invoice_category}
                                                    onChange={e =>
                                                        updateDraftField(
                                                            'invoice_category',
                                                            e.target.value as RecoveryDraftContract['invoice_category']
                                                        )
                                                    }
                                                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-900"
                                                >
                                                    <option value="MATERIAL_PURCHASE">Zakup materiałów</option>
                                                    <option value="SUBCONTRACTOR_SERVICE">Usługa podwykonawcy</option>
                                                    <option value="UNKNOWN">Nieokreślona</option>
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                                    Numer dokumentu *
                                                </label>
                                                <input
                                                    type="text"
                                                    disabled={selectedItem.status !== 'PENDING'}
                                                    value={draft.document_number}
                                                    onChange={e => updateDraftField('document_number', e.target.value)}
                                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                                    Data wystawienia (YYYY-MM-DD)
                                                </label>
                                                <input
                                                    type="date"
                                                    disabled={selectedItem.status !== 'PENDING'}
                                                    value={draft.issue_date}
                                                    onChange={e => updateDraftField('issue_date', e.target.value)}
                                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-bold text-slate-900"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                                    Nazwa sprzedawcy *
                                                </label>
                                                <input
                                                    type="text"
                                                    disabled={selectedItem.status !== 'PENDING'}
                                                    value={draft.vendor_name}
                                                    onChange={e => updateDraftField('vendor_name', e.target.value)}
                                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-bold text-slate-900"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                                    NIP sprzedawcy (10 cyfr) *{' '}
                                                    <span className={nipValidNow ? 'text-emerald-700' : 'text-rose-600'}>
                                                        {nipValidNow ? '✓ OK' : '✗ Błędny'}
                                                    </span>
                                                </label>
                                                <input
                                                    type="text"
                                                    disabled={selectedItem.status !== 'PENDING'}
                                                    value={draft.vendor_nip}
                                                    onChange={e => updateDraftField('vendor_nip', cleanDigits(e.target.value))}
                                                    maxLength={10}
                                                    placeholder="10 cyfr bez kresek"
                                                    className={`w-full rounded-lg border px-2.5 py-2 text-xs font-mono font-bold ${nipValidNow
                                                            ? 'border-emerald-300 text-slate-900'
                                                            : 'border-rose-400 bg-rose-50 text-rose-900'
                                                        }`}
                                                />
                                            </div>

                                            <div className="sm:col-span-2">
                                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                                    Budowa docelowa *
                                                </label>
                                                <select
                                                    disabled={selectedItem.status !== 'PENDING'}
                                                    value={draft.target_site_id || ''}
                                                    onChange={e => {
                                                        const id = e.target.value || null;
                                                        const found = sites.find(s => s.id === id);
                                                        setDraft(prev =>
                                                            prev
                                                                ? {
                                                                    ...prev,
                                                                    target_site_id: id,
                                                                    target_site_name: found ? found.name : null,
                                                                }
                                                                : prev
                                                        );
                                                    }}
                                                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-900"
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
                                                    Suma netto (zł)
                                                </label>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    disabled={selectedItem.status !== 'PENDING'}
                                                    value={draft.total_net ?? ''}
                                                    onChange={e =>
                                                        updateDraftField(
                                                            'total_net',
                                                            e.target.value === '' ? null : parseFloat(e.target.value)
                                                        )
                                                    }
                                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-bold text-slate-900"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                                    Rabat / Transport netto (zł)
                                                </label>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    disabled={selectedItem.status !== 'PENDING'}
                                                    value={draft.discount_or_transport_net ?? ''}
                                                    onChange={e =>
                                                        updateDraftField(
                                                            'discount_or_transport_net',
                                                            e.target.value === '' ? null : parseFloat(e.target.value)
                                                        )
                                                    }
                                                    placeholder="np. -50.00 lub 120.00"
                                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono text-slate-900"
                                                />
                                            </div>
                                        </div>

                                        {/* Pozycje dokumentu */}
                                        <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span className="text-xs font-bold text-slate-800">
                                                    Pozycje na dokumencie ({draft.items.length})
                                                </span>
                                                {selectedItem.status === 'PENDING' && (
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={recalcSumFromItems}
                                                            className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
                                                        >
                                                            ∑ Przelicz sumę z pozycji
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={addDraftItem}
                                                            className="px-2.5 py-1 rounded bg-blue-50 hover:bg-blue-100 text-[11px] font-bold text-blue-700 cursor-pointer"
                                                        >
                                                            + Dodaj pozycję
                                                        </button>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                                {draft.items.map((it, idx) => (
                                                    <div
                                                        key={`${it.lp}-${idx}`}
                                                        className="grid grid-cols-12 gap-1.5 items-center bg-slate-50 rounded-lg p-1.5 border border-slate-200"
                                                    >
                                                        <input
                                                            type="text"
                                                            disabled={selectedItem.status !== 'PENDING'}
                                                            value={it.raw_name}
                                                            onChange={e => updateDraftItem(idx, { raw_name: e.target.value })}
                                                            placeholder="Nazwa materiału / usługi"
                                                            className="col-span-5 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900"
                                                        />
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            disabled={selectedItem.status !== 'PENDING'}
                                                            value={it.quantity}
                                                            onChange={e =>
                                                                updateDraftItem(idx, { quantity: parseFloat(e.target.value) || 0 })
                                                            }
                                                            className="col-span-2 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono text-center"
                                                        />
                                                        <input
                                                            type="text"
                                                            disabled={selectedItem.status !== 'PENDING'}
                                                            value={it.raw_unit}
                                                            onChange={e => updateDraftItem(idx, { raw_unit: e.target.value })}
                                                            className="col-span-2 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs text-center"
                                                        />
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            disabled={selectedItem.status !== 'PENDING'}
                                                            value={it.total_net ?? ''}
                                                            onChange={e =>
                                                                updateDraftItem(idx, {
                                                                    total_net:
                                                                        e.target.value === '' ? null : parseFloat(e.target.value),
                                                                })
                                                            }
                                                            placeholder="Netto"
                                                            className="col-span-2 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono text-right"
                                                        />
                                                        {selectedItem.status === 'PENDING' && (
                                                            <button
                                                                type="button"
                                                                onClick={() => removeDraftItem(idx)}
                                                                className="col-span-1 text-rose-600 hover:text-rose-800 text-xs font-bold cursor-pointer"
                                                                title="Usuń wiersz"
                                                            >
                                                                ✕
                                                            </button>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>

                                        {/* Akcje dla PENDING lub podsumowanie decyzji */}
                                        {selectedItem.status === 'PENDING' ? (
                                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                                                <input
                                                    type="text"
                                                    value={rejectionReason}
                                                    onChange={e => setRejectionReason(e.target.value)}
                                                    placeholder="Opcjonalny komentarz przy odrzuceniu (zobaczy go kierowca)..."
                                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                                                />

                                                <div className="flex flex-wrap items-center gap-2">
                                                    <button
                                                        type="button"
                                                        disabled={submitting}
                                                        onClick={() => void handleApprove('APPROVED_NEW')}
                                                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm cursor-pointer disabled:opacity-50"
                                                    >
                                                        {submitting ? 'Zapisywanie...' : '✅ Zatwierdź i zaksięguj'}
                                                    </button>

                                                    {selectedItem.duplicate_conflict && (
                                                        <button
                                                            type="button"
                                                            disabled={submitting}
                                                            onClick={() => void handleApprove('REPLACED_EXISTING')}
                                                            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shadow-sm cursor-pointer disabled:opacity-50"
                                                        >
                                                            ♻️ Zastąp istniejący dokument
                                                        </button>
                                                    )}

                                                    {selectedItem.duplicate_conflict ? (
                                                        <button
                                                            type="button"
                                                            disabled={submitting}
                                                            onClick={() => void handleReject('REJECTED_DUPLICATE')}
                                                            className="px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                                                        >
                                                            🚫 Odrzuć duplikat (nic nie zapisuj)
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            disabled={submitting}
                                                            onClick={() => void handleReject('REJECTED_INVALID')}
                                                            className="px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                                                        >
                                                            🗑️ Odrzuć błędny dokument
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                                                <strong>Rozstrzygnięcie:</strong> {selectedItem.status} (
                                                {selectedItem.resolution_action || '—'}) •{' '}
                                                {selectedItem.resolved_by_name || 'Biuro'} •{' '}
                                                {selectedItem.resolved_at?.slice(0, 16).replace('T', ' ')}
                                                {selectedItem.rejection_reason && (
                                                    <div className="mt-1 text-rose-700">
                                                        Powód: {selectedItem.rejection_reason}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </div>
                )}
            </div>

            {/* Lightbox powiększonego oryginału */}
            {zoomedPreviewUrl && (
                <div
                    className="fixed inset-0 z-[70] bg-slate-950/85 flex items-center justify-center p-4"
                    onClick={() => setZoomedPreviewUrl(null)}
                >
                    <div
                        className="bg-white rounded-2xl max-w-5xl w-full h-[88vh] flex flex-col overflow-hidden"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between">
                            <span className="text-xs font-bold">Podgląd pełnoekranowy</span>
                            <div className="flex items-center gap-2">
                                <a
                                    href={zoomedPreviewUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2.5 py-1 rounded bg-slate-800 text-xs font-semibold hover:bg-slate-700"
                                >
                                    Otwórz w nowej karcie ↗
                                </a>
                                <button
                                    type="button"
                                    onClick={() => setZoomedPreviewUrl(null)}
                                    className="px-2.5 py-1 rounded bg-rose-600 text-xs font-bold cursor-pointer"
                                >
                                    Zamknij ✕
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 bg-slate-100 p-3 overflow-auto flex items-center justify-center">
                            {/\.(png|jpe?g|webp)/i.test(zoomedPreviewUrl) || isImagePreview ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={zoomedPreviewUrl}
                                    alt="Powiększony podgląd"
                                    className="max-w-full max-h-full object-contain"
                                />
                            ) : (
                                <iframe
                                    src={zoomedPreviewUrl}
                                    title="Powiększony podgląd PDF"
                                    className="w-full h-full bg-white rounded"
                                />
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
