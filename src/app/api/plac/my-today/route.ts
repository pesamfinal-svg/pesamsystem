// src/app/api/plac/my-today/route.ts
//
// Zwraca listę dzisiejszych zgłoszeń kierowcy do widoku "Wysłane dzisiaj" w /plac/meldunek:
// - 🟢 Zaksięgowano (`reconciled_deliveries`, `reconciled_invoices`, `site_expenses`)
// - 🟡 Czeka w Biurze (`biuro_recovery_queue` ze statusem PENDING)
// (Błędy wysyłki z sieci 🔴 są dokładane po stronie przeglądarki z IndexedDB)

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { getTodayWarsaw } from '@/lib/shared/date-utils';
import type { ReconciledDelivery, KSeFMatchResult } from '@/types/shared/reconciledDelivery.types';
import type { RecoveryQueueItem } from '@/types/shared/recoveryQueue.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface DriverTodaySubmission {
    id: string;
    source_collection:
        | 'driver_wz_notes'
        | 'biuro_recovery_queue'
        | 'reconciled_deliveries'
        | 'reconciled_invoices'
        | 'site_expenses';
    source_id: string;
    doc_kind: 'WZ' | 'FAKTURA_BEZ_WZ' | 'PARAGON';
    doc_number: string | null;
    vendor_name: string | null;
    site_id: string | null;
    site_name: string;
    event_date: string | null;
    status_badge: 'BOOKED' | 'WAITING_BIURO' | 'REJECTED_BIURO';
    status_label: string;
    reason_hint?: string | null;
    editable: boolean;
    items?: Array<{ name: string; quantity: number | null; unit: string | null }>;
    raw_text?: string | null;
    purpose_note?: string | null;
    is_repair_expense?: boolean;
    created_at: string;
}

function getCutoffDateStr(todayStr: string, days: number): string {
    const base = new Date(`${todayStr}T12:00:00Z`);
    base.setUTCDate(base.getUTCDate() - Math.max(1, days));
    return base.toISOString().slice(0, 10);
}

function matchesDriver(
    candidateUid: string | null | undefined,
    candidateName: string | null | undefined,
    reqUid: string,
    reqName: string
): boolean {
    if (!reqUid && !reqName) return true;
    if (reqUid && candidateUid && candidateUid === reqUid) return true;
    if (reqName && candidateName) {
        return candidateName.trim().toLowerCase() === reqName.trim().toLowerCase();
    }
    return false;
}

export async function GET(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const uid = (searchParams.get('uid') || '').trim();
        const driverName = (searchParams.get('driverName') || '').trim();
        const includeHistory = searchParams.get('includeHistory') === '1';
        const daysParam = Math.min(90, Math.max(1, Number(searchParams.get('days') || 30) || 30));
        const todayStr = getTodayWarsaw();
        const cutoffDateStr = getCutoffDateStr(todayStr, daysParam);

        const isInRequestedRange = (createdStr: string, eventDateStr?: string | null): boolean => {
            if (!includeHistory) {
                return createdStr.startsWith(todayStr);
            }
            const createdDay = createdStr.slice(0, 10);
            const eventDay = (eventDateStr || '').slice(0, 10);
            return (
                (createdDay.length === 10 && createdDay >= cutoffDateStr) ||
                (eventDay.length === 10 && eventDay >= cutoffDateStr)
            );
        };

        const [queueSnap, delSnap, expSnap, invSnap, notesSnap, auditsSnap] = await Promise.all([
            adminDb.collection('biuro_recovery_queue').orderBy('created_at', 'desc').limit(100).get().catch(() => null),
            adminDb.collection('reconciled_deliveries').orderBy('metadata.created_at', 'desc').limit(100).get().catch(() => null),
            adminDb.collection('site_expenses').orderBy('createdAt', 'desc').limit(100).get().catch(() => null),
            adminDb.collection('reconciled_invoices').limit(100).get().catch(() => null),
            adminDb.collection('driver_wz_notes').orderBy('created_at_iso', 'desc').limit(100).get().catch(() => null),
            adminDb.collection('documentAudits').orderBy('created_at_iso', 'desc').limit(100).get().catch(() => null),
        ]);

        const items: DriverTodaySubmission[] = [];
        const seenKeys = new Set<string>();
        const matchedInvoiceNumbers = new Set<string>();

        // 0. Dokumenty z FinTable AI (documentAudits)
        if (auditsSnap) {
            for (const doc of auditsSnap.docs) {
                const a = doc.data() as Record<string, unknown>;
                const createdIso = String(a.created_at_iso || '');
                const eventDate = a.eventDate ? String(a.eventDate) : null;
                if (!isInRequestedRange(createdIso, eventDate)) continue;
                if (a.sourceOrigin !== 'DRIVER_APP') continue;
                if (!matchesDriver(a.submittedByUid as string | null, a.driverName as string | null, uid, driverName)) continue;

                const docNumber = a.documentNumber ? String(a.documentNumber) : null;
                const docKind: DriverTodaySubmission['doc_kind'] =
                    a.documentType === 'WZ' ? 'WZ' : 'FAKTURA_BEZ_WZ';
                const statusBadge: DriverTodaySubmission['status_badge'] =
                    a.approvalStatus === 'REJECTED_BIURO'
                        ? 'REJECTED_BIURO'
                        : a.approvalStatus === 'WAITING_BIURO'
                          ? 'WAITING_BIURO'
                          : 'BOOKED';

                if (docNumber) {
                    seenKeys.add(`${docKind}_${docNumber.toUpperCase()}`);
                }
                items.push({
                    id: `FT_${doc.id}`,
                    source_collection: 'biuro_recovery_queue',
                    source_id: doc.id,
                    doc_kind: docKind,
                    doc_number: docNumber,
                    vendor_name: a.contractorName ? String(a.contractorName) : null,
                    site_id: a.siteId ? String(a.siteId) : null,
                    site_name: a.siteName ? String(a.siteName) : 'Do przypisania',
                    event_date: eventDate || createdIso.slice(0, 10) || null,
                    status_badge: statusBadge,
                    status_label:
                        statusBadge === 'BOOKED'
                            ? 'Zaksięgowane (FinTable AI)'
                            : statusBadge === 'REJECTED_BIURO'
                              ? 'Odrzucone w Biurze'
                              : 'Czeka w Biurze',
                    reason_hint: statusBadge === 'WAITING_BIURO' ? 'Weryfikacja matematyczna/NIP' : null,
                    editable: statusBadge === 'WAITING_BIURO',
                    created_at: createdIso,
                });
            }
        }

        // 1. Oczekujące lub zakończone w kolejce Biura ("🚨 Sprawdź")
        if (queueSnap) {
            for (const doc of queueSnap.docs) {
                const q = doc.data() as RecoveryQueueItem;
                if (!isInRequestedRange(q.created_at || '', q.draft_contract?.issue_date)) continue;
                if (q.source_origin !== 'DRIVER_APP') continue;
                if (!matchesDriver(q.submitted_by_uid, q.submitted_by_name, uid, driverName)) continue;

                const mappedKind: DriverTodaySubmission['doc_kind'] =
                    q.draft_contract?.doc_kind === 'PARAGON'
                        ? 'PARAGON'
                        : q.draft_contract?.doc_kind === 'FAKTURA_BEZ_WZ'
                          ? 'FAKTURA_BEZ_WZ'
                          : 'WZ';

                if (q.status === 'PENDING') {
                    items.push({
                        id: `Q_${doc.id}`,
                        source_collection: 'biuro_recovery_queue',
                        source_id: doc.id,
                        doc_kind: mappedKind,
                        doc_number: q.draft_contract?.document_number || null,
                        vendor_name: q.draft_contract?.vendor_name || null,
                        site_id: q.draft_contract?.target_site_id || null,
                        site_name: q.draft_contract?.target_site_name || 'Do przypisania',
                        event_date: q.draft_contract?.issue_date || (q.created_at || '').slice(0, 10) || null,
                        status_badge: 'WAITING_BIURO',
                        status_label: 'Czeka w Biurze',
                        reason_hint:
                            q.primary_reason === 'NEW_VENDOR_CONFIRMATION'
                                ? 'Nowy kontrahent'
                                : q.primary_reason === 'DUPLICATE_COLLISION'
                                  ? 'Do weryfikacji w Biurze'
                                  : 'Weryfikacja danych',
                        editable: true,
                        created_at: q.created_at,
                    });
                } else if (q.status === 'REJECTED') {
                    items.push({
                        id: `Q_${doc.id}`,
                        source_collection: 'biuro_recovery_queue',
                        source_id: doc.id,
                        doc_kind: mappedKind,
                        doc_number: q.draft_contract?.document_number || null,
                        vendor_name: q.draft_contract?.vendor_name || null,
                        site_id: q.draft_contract?.target_site_id || null,
                        site_name: q.draft_contract?.target_site_name || 'Budowa',
                        event_date: q.draft_contract?.issue_date || (q.created_at || '').slice(0, 10) || null,
                        status_badge: 'REJECTED_BIURO',
                        status_label: 'Odrzucono w Biurze',
                        reason_hint: q.rejection_reason || null,
                        editable: false,
                        created_at: q.created_at,
                    });
                }
            }
        }

        // 2. Zaksięgowane WZ
        if (delSnap) {
            for (const doc of delSnap.docs) {
                const d = doc.data() as ReconciledDelivery;
                const created = d.metadata?.created_at || '';
                if (!isInRequestedRange(created, d.metadata?.document_date)) continue;
                if (d.driver_audit?.verification_method !== 'DRIVER_APP_PHOTO_CONFIRMED') continue;
                if (driverName && d.driver_audit?.driver_name && d.driver_audit.driver_name.toLowerCase() !== driverName.toLowerCase()) {
                    continue;
                }
                const key = `WZ:${d.reconciliation_id || doc.id}`;
                seenKeys.add(key);
                items.push({
                    id: key,
                    source_collection: 'reconciled_deliveries',
                    source_id: doc.id,
                    doc_kind: 'WZ',
                    doc_number: d.metadata?.source_wz_id || null,
                    vendor_name: d.parties?.vendor?.name || null,
                    site_id: d.parties?.target_site_id || null,
                    site_name: d.parties?.target_site || 'Budowa',
                    event_date: d.metadata?.document_date || created.slice(0, 10) || null,
                    status_badge: 'BOOKED',
                    status_label: 'Zaksięgowano',
                    editable: false,
                    created_at: created,
                });
            }
        }

        // 3. Faktury bezpośrednie bez WZ
        if (invSnap) {
            for (const doc of invSnap.docs) {
                const inv = doc.data() as KSeFMatchResult & { updated_at?: string };
                const created = inv.updated_at || inv.invoice_date || '';
                if (!isInRequestedRange(created, inv.invoice_date)) continue;
                if (inv.site_match_method !== 'DRIVER_APP_SELECTED' && inv.overall_status !== 'DIRECT_INVOICE_VOICE_CONFIRMED') {
                    continue;
                }
                const key = `FV:${doc.id}`;
                seenKeys.add(key);
                if (inv.invoice_number) {
                    matchedInvoiceNumbers.add(inv.invoice_number.trim().toUpperCase());
                }
                items.push({
                    id: key,
                    source_collection: 'reconciled_invoices',
                    source_id: doc.id,
                    doc_kind: 'FAKTURA_BEZ_WZ',
                    doc_number: inv.invoice_number || null,
                    vendor_name: inv.vendor_name || null,
                    site_id: inv.target_site_id || null,
                    site_name: inv.target_site || 'Budowa',
                    event_date: inv.invoice_date || created.slice(0, 10) || null,
                    status_badge: 'BOOKED',
                    status_label: 'Zaksięgowano',
                    editable: false,
                    created_at: created,
                });
            }
        }

        // 4. Paragony (z pominięciem duplikatów powiązanych z kolejką lub naprawą WZ/FV)
        if (expSnap) {
            for (const doc of expSnap.docs) {
                const exp = doc.data() as Record<string, unknown>;
                const created = String(exp.createdAt || '');
                const expDate = exp.date ? String(exp.date) : null;
                if (!isInRequestedRange(created, expDate)) continue;
                if (exp.source_type !== 'PARAGON') continue;
                if (!matchesDriver(String(exp.reportedByUid || ''), String(exp.reportedByName || ''), uid, driverName)) continue;

                const linkedId = String(exp.linked_doc_id || '');
                if (linkedId && items.some(i => i.id === `Q_${linkedId}`)) continue;

                items.push({
                    id: `EXP_${doc.id}`,
                    source_collection: 'site_expenses',
                    source_id: doc.id,
                    doc_kind: 'PARAGON',
                    doc_number: (exp.linked_doc_no as string | null) || null,
                    vendor_name: (exp.vendor_name as string | null) || null,
                    site_id: (exp.siteId as string | null) || null,
                    site_name: String(exp.siteName || 'Budowa'),
                    event_date: expDate || created.slice(0, 10) || null,
                    status_badge: 'BOOKED',
                    status_label: 'Zaksięgowano',
                    editable: false,
                    created_at: created,
                });
            }
        }

        // 5. Zgłoszenia faktur na KSeF bez wydruku (DIRECT_KSEF) oraz w historii także oczekujące WZ_DELIVERY z driver_wz_notes
        if (notesSnap) {
            for (const doc of notesSnap.docs) {
                const note = doc.data() as Record<string, unknown>;
                const created = String(note.created_at_iso || '');
                const noteEventDate = note.event_date ? String(note.event_date) : null;
                if (!isInRequestedRange(created, noteEventDate)) continue;

                const isDirectKsef = note.purchase_mode === 'DIRECT_KSEF';
                const matchedDocNo = note.matched_document_no
                    ? String(note.matched_document_no).trim()
                    : null;

                if (!isDirectKsef && !(includeHistory && !matchedDocNo && note.purchase_mode === 'WZ_DELIVERY')) {
                    continue;
                }
                if (!matchesDriver(null, String(note.driver_name || ''), uid, driverName)) continue;

                if (matchedDocNo && matchedInvoiceNumbers.has(matchedDocNo.toUpperCase())) {
                    continue;
                }

                const noteItems = Array.isArray(note.items)
                    ? (note.items as Array<{ name?: string; quantity?: number | null; unit?: string | null }>).map(it => ({
                          name: String(it.name || '').trim(),
                          quantity: typeof it.quantity === 'number' && Number.isFinite(it.quantity) ? it.quantity : null,
                          unit: it.unit ? String(it.unit) : null,
                      }))
                    : [];
                const reasonHint =
                    noteItems
                        .slice(0, 2)
                        .map(it =>
                            it.quantity
                                ? `${it.quantity}${it.unit ? ` ${it.unit}` : ''} ${it.name}`.trim()
                                : it.name
                        )
                        .filter(Boolean)
                        .join(', ') || null;

                items.push({
                    id: `NOTE_${doc.id}`,
                    source_collection: 'driver_wz_notes',
                    source_id: doc.id,
                    doc_kind: isDirectKsef ? 'FAKTURA_BEZ_WZ' : 'WZ',
                    doc_number: matchedDocNo || (isDirectKsef ? 'Oczekuje na KSeF' : String(note.wz_ref || 'Oczekuje na WZ')),
                    vendor_name: (note.vendor_hint as string | null) || null,
                    site_id: (note.site_id as string | null) || null,
                    site_name: String(note.site_name || note.site_hint || 'Budowa'),
                    event_date: noteEventDate || created.slice(0, 10) || null,
                    status_badge: matchedDocNo ? 'BOOKED' : 'WAITING_BIURO',
                    status_label: matchedDocNo
                        ? isDirectKsef
                            ? 'Spięto z KSeF'
                            : 'Spięto z WZ'
                        : isDirectKsef
                          ? 'Zgłoszono na KSeF'
                          : 'Czeka w Biurze',
                    reason_hint: reasonHint,
                    editable: !matchedDocNo,
                    items: noteItems,
                    raw_text: note.raw_text ? String(note.raw_text) : null,
                    purpose_note: note.purpose_note ? String(note.purpose_note) : null,
                    is_repair_expense: Boolean(note.is_repair_expense),
                    created_at: created,
                });
            }
        }

        items.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

        return NextResponse.json(
            {
                success: true,
                date: todayStr,
                includeHistory,
                items: items.slice(0, includeHistory ? 100 : 30),
            },
            { headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
    } catch (err) {
        console.error('[API /api/plac/my-today GET] Error:', err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : 'Błąd odczytu listy dzisiejszych zgłoszeń.' },
            { status: 500 }
        );
    }
}
