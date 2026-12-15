// src/app/api/site-expenses/route.ts
// API do pobierania oraz zatwierdzania / odrzucania / edycji wpisów `site_expenses`
// przez Magazyniera / Konserwatora (niezależnie od rozliczeń WZ i KSeF w Biurze).

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import type { SiteExpenseRecord } from '@/types/shared/siteExpense.types';
import { recordBlackboxEvent } from '@/lib/shared/blackbox-ledger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const statusFilter = searchParams.get('status');
    const siteIdFilter = searchParams.get('siteId');

    const snap = await adminDb
      .collection('site_expenses')
      .limit(400)
      .get();

    let records: SiteExpenseRecord[] = snap.docs.map(d => ({
      id: d.id,
      ...(d.data() as Omit<SiteExpenseRecord, 'id'>),
    }));

    if (statusFilter) {
      records = records.filter(r => r.approval_status === statusFilter);
    }
    if (siteIdFilter) {
      records = records.filter(r => r.siteId === siteIdFilter);
    }

    records.sort((a, b) => {
      const da = a.createdAt || a.date || '';
      const dbStr = b.createdAt || b.date || '';
      return dbStr.localeCompare(da);
    });

    return NextResponse.json(
      {
        success: true,
        count: records.length,
        data: records,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err: any) {
    console.error('[API /api/site-expenses GET] Error:', err);
    return NextResponse.json(
      { success: false, data: [], error: err?.message || 'Błąd pobierania wydatków budowy.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const {
      id,
      action,
      title,
      category,
      amount,
      notes,
      rejectedReason,
      actorUid,
      actorName,
    } = body as {
      id: string;
      action: 'APPROVE' | 'REJECT' | 'UPDATE';
      title?: string;
      category?: string;
      amount?: number;
      notes?: string;
      rejectedReason?: string;
      actorUid?: string;
      actorName?: string;
    };

    if (!id || !action) {
      return NextResponse.json(
        { success: false, error: 'Wymagane pola: id, action.' },
        { status: 400 }
      );
    }

    const ref = adminDb.collection('site_expenses').doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { success: false, error: 'Nie znaleziono wpisu wydatku.' },
        { status: 404 }
      );
    }

    const nowIso = new Date().toISOString();
    const updates: Record<string, any> = {
      updatedAt: nowIso,
    };

    if (title !== undefined) updates.title = String(title).trim();
    if (category !== undefined) updates.category = String(category).trim();
    if (notes !== undefined) updates.notes = String(notes).trim();
    if (typeof amount === 'number' && Number.isFinite(amount) && amount >= 0) {
      updates.amount = Math.round(amount * 100) / 100;
      if (updates.amount > 0) updates.awaiting_amount = false;
    }

    if (action === 'APPROVE') {
      updates.approval_status = 'APPROVED';
      updates.approvedByUid = actorUid || '';
      updates.approvedByName = actorName || 'Konserwator / Magazyn';
      updates.approvedAt = nowIso;
      updates.rejectedReason = null;
    } else if (action === 'REJECT') {
      updates.approval_status = 'REJECTED';
      updates.rejectedByUid = actorUid || '';
      updates.rejectedByName = actorName || 'Konserwator / Magazyn';
      updates.rejectedAt = nowIso;
      updates.rejectedReason = (rejectedReason || '').trim() || null;
    }

    const prevData = snap.data() as Partial<SiteExpenseRecord>;
    await ref.update(updates);
    const updatedSnap = await ref.get();

    if (action === 'APPROVE' || action === 'REJECT' || action === 'UPDATE') {
      void recordBlackboxEvent({
        document_date: prevData.date || nowIso,
        actor: action === 'UPDATE' ? 'BIURO' : 'CONSERVATOR',
        event_type:
          action === 'APPROVE'
            ? 'CONSERVATOR_APPROVED'
            : action === 'REJECT'
            ? 'CONSERVATOR_REJECTED'
            : 'HUMAN_OVERRIDE',
        entity: {
          kind: 'SITE_EXPENSE',
          id,
          number: prevData.linked_doc_no ?? id,
          site_id: prevData.siteId ?? null,
        },
        reason_code: action,
        before_snapshot: { approval_status: prevData.approval_status, amount: prevData.amount },
        after_snapshot: updates,
      });
    }

    return NextResponse.json({
      success: true,
      data: { id: updatedSnap.id, ...updatedSnap.data() },
    });
  } catch (err: any) {
    console.error('[API /api/site-expenses PATCH] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd aktualizacji wydatku.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Wymagany parametr query: id.' },
        { status: 400 }
      );
    }

    const ref = adminDb.collection('site_expenses').doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { success: false, error: 'Nie znaleziono wpisu wydatku.' },
        { status: 404 }
      );
    }

    await ref.delete();
    return NextResponse.json({
      success: true,
      message: `Usunięto paragon / wydatek (${id}).`,
    });
  } catch (err: any) {
    console.error('[API /api/site-expenses DELETE] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd usuwania wydatku.' },
      { status: 500 }
    );
  }
}
