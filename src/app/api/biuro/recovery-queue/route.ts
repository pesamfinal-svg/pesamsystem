// src/app/api/biuro/recovery-queue/route.ts
//
// Endpoint API dla kolejki weryfikacji Biura (`biuro_recovery_queue` -> "🚨 Sprawdź (N)"):
// - GET: pobiera listę zgłoszeń oczekujących/historycznych oraz licznik `pendingCount`
// - POST: zatwierdza wyedytowany kontrakt (`APPROVE`) lub odrzuca duplikat / błędny wpis (`REJECT`)

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import {
    approveRecoveryItem,
    getPendingRecoveryCount,
    listRecoveryQueue,
    rejectRecoveryItem,
} from '@/lib/biuro/recovery-queue.service';
import type {
    RecoveryDraftContract,
    RecoveryQueueStatus,
} from '@/types/biuro/recoveryQueue.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const countOnly = searchParams.get('countOnly') === '1';

        if (countOnly) {
            const pendingCount = await getPendingRecoveryCount();
            return NextResponse.json({ success: true, pendingCount });
        }

        const rawStatus = (searchParams.get('status') || 'PENDING').toUpperCase();
        const status: RecoveryQueueStatus | 'ALL' =
            rawStatus === 'APPROVED' || rawStatus === 'REJECTED' || rawStatus === 'ALL'
                ? rawStatus
                : 'PENDING';

        const [items, pendingCount] = await Promise.all([
            listRecoveryQueue(status, 100),
            status === 'PENDING' ? Promise.resolve(-1) : getPendingRecoveryCount(),
        ]);

        return NextResponse.json({
            success: true,
            items,
            pendingCount: pendingCount === -1 ? items.length : pendingCount,
        });
    } catch (err) {
        console.error('[API /api/biuro/recovery-queue GET] Error:', err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : 'Błąd odczytu kolejki Biura.' },
            { status: 500 }
        );
    }
}

export async function POST(req: Request) {
    try {
        const body = (await req.json()) as {
            action?: 'APPROVE' | 'REJECT';
            queueId?: string;
            editedContract?: RecoveryDraftContract;
            resolutionAction?: 'APPROVED_NEW' | 'REPLACED_EXISTING';
            rejectionAction?: 'REJECTED_DUPLICATE' | 'REJECTED_INVALID';
            rejectionReason?: string | null;
            actorUid?: string | null;
            actorName?: string | null;
        };

        const queueId = (body.queueId || '').trim();
        if (!queueId) {
            return NextResponse.json({ error: 'Brak identyfikatora zgłoszenia (queueId).' }, { status: 400 });
        }

        if (body.action === 'REJECT') {
            const rejAction =
                body.rejectionAction === 'REJECTED_INVALID' ? 'REJECTED_INVALID' : 'REJECTED_DUPLICATE';
            await rejectRecoveryItem({
                queueId,
                action: rejAction,
                reason: body.rejectionReason || null,
                rejectedByUid: body.actorUid || null,
                rejectedByName: body.actorName || 'Biuro',
            });
            const pendingCount = await getPendingRecoveryCount();
            return NextResponse.json({
                success: true,
                action: rejAction,
                pendingCount,
            });
        }

        if (body.action === 'APPROVE') {
            if (!body.editedContract) {
                return NextResponse.json(
                    { error: 'Brak danych kontraktu do zapisania (editedContract).' },
                    { status: 400 }
                );
            }

            const result = await approveRecoveryItem({
                queueId,
                editedContract: body.editedContract,
                resolutionAction:
                    body.resolutionAction === 'REPLACED_EXISTING' ? 'REPLACED_EXISTING' : 'APPROVED_NEW',
                approvedByUid: body.actorUid || null,
                approvedByName: body.actorName || 'Biuro',
            });
            const pendingCount = await getPendingRecoveryCount();

            return NextResponse.json({
                success: true,
                targetCollection: result.targetCollection,
                targetId: result.targetId,
                pendingCount,
            });
        }

        return NextResponse.json(
            { error: 'Nieobsługiwana akcja (wymagane APPROVE lub REJECT).' },
            { status: 400 }
        );
    } catch (err) {
        const msg = err instanceof Error ? err.message : 'Błąd zapisu decyzji Biura.';
        const isValidation =
            msg.includes('Popraw NIP') ||
            msg.includes('Uzupełnij') ||
            msg.includes('Wybierz') ||
            msg.includes('Nie znaleziono');
        return NextResponse.json({ error: msg }, { status: isValidation ? 400 : 500 });
    }
}

export async function PATCH(req: Request) {
    try {
        const body = (await req.json()) as {
            id?: string;
            event_date?: string;
            site_id?: string | null;
            site_name?: string | null;
        };
        const id = String(body.id || '').trim();
        if (!id) {
            return NextResponse.json({ success: false, error: 'Wymagane pole: id' }, { status: 400 });
        }
        if (body.event_date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(body.event_date).trim())) {
            return NextResponse.json(
                { success: false, error: 'Nieprawidłowy format daty event_date (YYYY-MM-DD).' },
                { status: 400 }
            );
        }

        const docRef = adminDb.collection('biuro_recovery_queue').doc(id);
        const snap = await docRef.get();
        if (!snap.exists) {
            return NextResponse.json({ success: false, error: 'Nie znaleziono zgłoszenia.' }, { status: 404 });
        }
        const data = snap.data() as Record<string, any>;
        if (data.status !== 'PENDING') {
            return NextResponse.json(
                { success: false, error: 'Można edytować wyłącznie zgłoszenia ze statusem PENDING.' },
                { status: 409 }
            );
        }

        const updates: Record<string, any> = {
            updated_at: new Date().toISOString(),
        };
        if (body.event_date !== undefined) {
            updates['draft_contract.issue_date'] = String(body.event_date).trim();
        }
        if (body.site_id !== undefined) {
            updates['draft_contract.target_site_id'] = body.site_id || null;
        }
        if (body.site_name !== undefined) {
            updates['draft_contract.target_site_name'] = body.site_name || null;
        }

        await docRef.update(updates);
        const updatedSnap = await docRef.get();
        return NextResponse.json({
            success: true,
            item: { id: updatedSnap.id, ...(updatedSnap.data() || {}) },
        });
    } catch (err) {
        console.error('[API /api/biuro/recovery-queue PATCH] Error:', err);
        return NextResponse.json(
            { success: false, error: err instanceof Error ? err.message : 'Błąd edycji zgłoszenia.' },
            { status: 500 }
        );
    }
}