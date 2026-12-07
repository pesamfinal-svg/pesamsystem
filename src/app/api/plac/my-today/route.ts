// src/app/api/plac/my-today/route.ts
//
// Zwraca listę dzisiejszych zgłoszeń kierowcy do widoku "Wysłane dzisiaj" w /plac/meldunek:
// - 🟢 Zaksięgowano (`reconciled_deliveries`, `reconciled_invoices`, `site_expenses`)
// - 🟡 Czeka w Biurze (`biuro_recovery_queue` ze statusem PENDING)
// (Błędy wysyłki z sieci 🔴 są dokładane po stronie przeglądarki z IndexedDB)

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { getTodayWarsaw } from '@/lib/biuro/date-utils';
import type { ReconciledDelivery, KSeFMatchResult } from '@/types/biuro/reconciledDelivery.types';
import type { RecoveryQueueItem } from '@/types/biuro/recoveryQueue.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface DriverTodaySubmission {
    id: string;
    doc_kind: 'WZ' | 'FAKTURA_BEZ_WZ' | 'PARAGON';
    doc_number: string | null;
    vendor_name: string | null;
    site_name: string;
    status_badge: 'BOOKED' | 'WAITING_BIURO' | 'REJECTED_BIURO';
    status_label: string;
    reason_hint?: string | null;
    created_at: string;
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
        const todayStr = getTodayWarsaw();

        const [queueSnap, delSnap, expSnap, invSnap, notesSnap] = await Promise.all([
            adminDb.collection('biuro_recovery_queue').orderBy('created_at', 'desc').limit(100).get().catch(() => null),
            adminDb.collection('reconciled_deliveries').orderBy('metadata.created_at', 'desc').limit(100).get().catch(() => null),
            adminDb.collection('site_expenses').orderBy('createdAt', 'desc').limit(100).get().catch(() => null),
            adminDb.collection('reconciled_invoices').limit(100).get().catch(() => null),
            adminDb.collection('driver_wz_notes').orderBy('created_at_iso', 'desc').limit(100).get().catch(() => null),
        ]);

        const items: DriverTodaySubmission[] = [];
        const seenKeys = new Set<string>();
        const matchedInvoiceNumbers = new Set<string>();

        // 1. Oczekujące lub zakończone w kolejce Biura ("🚨 Sprawdź") z dzisiaj
        if (queueSnap) {
            for (const doc of queueSnap.docs) {
                const q = doc.data() as RecoveryQueueItem;
                if (!(q.created_at || '').startsWith(todayStr)) continue;
                if (q.source_origin !== 'DRIVER_APP') continue;
                if (!matchesDriver(q.submitted_by_uid, q.submitted_by_name, uid, driverName)) continue;

                if (q.status === 'PENDING') {
                    items.push({
                        id: `Q_${doc.id}`,
                        doc_kind: q.draft_contract?.doc_kind === 'PARAGON' ? 'PARAGON' : q.draft_contract?.doc_kind === 'FAKTURA_BEZ_WZ' ? 'FAKTURA_BEZ_WZ' : 'WZ',
                        doc_number: q.draft_contract?.document_number || null,
                        vendor_name: q.draft_contract?.vendor_name || null,
                        site_name: q.draft_contract?.target_site_name || 'Do przypisania',
                        status_badge: 'WAITING_BIURO',
                        status_label: 'Czeka w Biurze',
                        reason_hint: q.primary_reason === 'NEW_VENDOR_CONFIRMATION' ? 'Nowy kontrahent' : q.primary_reason === 'DUPLICATE_COLLISION' ? 'Do weryfikacji w Biurze' : 'Weryfikacja danych',
                        created_at: q.created_at,
                    });
                } else if (q.status === 'REJECTED') {
                    items.push({
                        id: `Q_${doc.id}`,
                        doc_kind: q.draft_contract?.doc_kind === 'PARAGON' ? 'PARAGON' : q.draft_contract?.doc_kind === 'FAKTURA_BEZ_WZ' ? 'FAKTURA_BEZ_WZ' : 'WZ',
                        doc_number: q.draft_contract?.document_number || null,
                        vendor_name: q.draft_contract?.vendor_name || null,
                        site_name: q.draft_contract?.target_site_name || 'Budowa',
                        status_badge: 'REJECTED_BIURO',
                        status_label: 'Odrzucono w Biurze',
                        reason_hint: q.rejection_reason || null,
                        created_at: q.created_at,
                    });
                }
            }
        }

        // 2. Zaksięgowane WZ z dzisiaj
        if (delSnap) {
            for (const doc of delSnap.docs) {
                const d = doc.data() as ReconciledDelivery;
                const created = d.metadata?.created_at || '';
                if (!created.startsWith(todayStr)) continue;
                if (d.driver_audit?.verification_method !== 'DRIVER_APP_PHOTO_CONFIRMED') continue;
                if (driverName && d.driver_audit?.driver_name && d.driver_audit.driver_name.toLowerCase() !== driverName.toLowerCase()) {
                    continue;
                }
                const key = `WZ:${d.reconciliation_id || doc.id}`;
                seenKeys.add(key);
                items.push({
                    id: key,
                    doc_kind: 'WZ',
                    doc_number: d.metadata?.source_wz_id || null,
                    vendor_name: d.parties?.vendor?.name || null,
                    site_name: d.parties?.target_site || 'Budowa',
                    status_badge: 'BOOKED',
                    status_label: 'Zaksięgowano',
                    created_at: created,
                });
            }
        }

        // 3. Faktury bezpośrednie bez WZ z dzisiaj
        if (invSnap) {
            for (const doc of invSnap.docs) {
                const inv = doc.data() as KSeFMatchResult & { updated_at?: string };
                const created = inv.updated_at || inv.invoice_date || '';
                if (!created.startsWith(todayStr)) continue;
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
                    doc_kind: 'FAKTURA_BEZ_WZ',
                    doc_number: inv.invoice_number || null,
                    vendor_name: inv.vendor_name || null,
                    site_name: inv.target_site || 'Budowa',
                    status_badge: 'BOOKED',
                    status_label: 'Zaksięgowano',
                    created_at: created,
                });
            }
        }

        // 4. Paragony z dzisiaj (z pominięciem duplikatów powiązanych z kolejką lub naprawą WZ/FV)
        if (expSnap) {
            for (const doc of expSnap.docs) {
                const exp = doc.data() as Record<string, unknown>;
                const created = String(exp.createdAt || '');
                if (!created.startsWith(todayStr)) continue;
                if (exp.source_type !== 'PARAGON') continue;
                if (!matchesDriver(String(exp.reportedByUid || ''), String(exp.reportedByName || ''), uid, driverName)) continue;

                const linkedId = String(exp.linked_doc_id || '');
                if (linkedId && items.some(i => i.id === `Q_${linkedId}`)) continue;

                items.push({
                    id: `EXP_${doc.id}`,
                    doc_kind: 'PARAGON',
                    doc_number: (exp.linked_doc_no as string | null) || null,
                    vendor_name: (exp.vendor_name as string | null) || null,
                    site_name: String(exp.siteName || 'Budowa'),
                    status_badge: 'BOOKED',
                    status_label: 'Zaksięgowano',
                    created_at: created,
                });
            }
        }

        // 5. Zgłoszenia faktur na KSeF bez wydruku (DIRECT_KSEF) z driver_wz_notes
        if (notesSnap) {
            for (const doc of notesSnap.docs) {
                const note = doc.data() as Record<string, unknown>;
                const created = String(note.created_at_iso || '');
                if (!created.startsWith(todayStr)) continue;
                if (note.purchase_mode !== 'DIRECT_KSEF') continue;
                if (!matchesDriver(null, String(note.driver_name || ''), uid, driverName)) continue;

                const matchedDocNo = note.matched_document_no
                    ? String(note.matched_document_no).trim()
                    : null;
                if (matchedDocNo && matchedInvoiceNumbers.has(matchedDocNo.toUpperCase())) {
                    continue;
                }

                const noteItems = Array.isArray(note.items)
                    ? (note.items as Array<{ name?: string; quantity?: number | null; unit?: string | null }>)
                    : [];
                const reasonHint =
                    noteItems
                        .slice(0, 2)
                        .map(it =>
                            it.quantity
                                ? `${it.quantity}${it.unit ? ` ${it.unit}` : ''} ${it.name || ''}`.trim()
                                : String(it.name || '')
                        )
                        .filter(Boolean)
                        .join(', ') || null;

                items.push({
                    id: `NOTE_${doc.id}`,
                    doc_kind: 'FAKTURA_BEZ_WZ',
                    doc_number: matchedDocNo || 'Oczekuje na KSeF',
                    vendor_name: (note.vendor_hint as string | null) || null,
                    site_name: String(note.site_name || note.site_hint || 'Budowa'),
                    status_badge: matchedDocNo ? 'BOOKED' : 'WAITING_BIURO',
                    status_label: matchedDocNo ? 'Spięto z KSeF' : 'Zgłoszono na KSeF',
                    reason_hint: reasonHint,
                    created_at: created,
                });
            }
        }

        items.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

        return NextResponse.json({
            success: true,
            date: todayStr,
            items: items.slice(0, 30),
        });
    } catch (err) {
        console.error('[API /api/plac/my-today GET] Error:', err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : 'Błąd odczytu listy dzisiejszych zgłoszeń.' },
            { status: 500 }
        );
    }
}
