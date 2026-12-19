import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import { getTodayWarsaw } from '@/lib/shared/date-utils';
import { createPendingSiteExpense, detectRepairIntentFromNote } from '@/lib/shared/site-expense-sync';
import {
  markIngestTaskAttemptError,
  markIngestTaskCompleted,
  markIngestTaskProcessing,
  sanitizeTaskId,
} from '@/lib/shared/ingest-tasks-server';

export async function GET() {
  try {
    const snap = await adminDb
      .collection('driver_wz_notes')
      .orderBy('created_at_iso', 'desc')
      .limit(20)
      .get();

    const notes = snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));
    return NextResponse.json({ success: true, notes });
  } catch (error) {
    console.error('[GET /api/plac/driver-note] Error:', error);
    return NextResponse.json({ success: false, notes: [] }, { status: 200 });
  }
}

export async function POST(req: Request) {
  const startedAt = Date.now();
  let activeTaskId = '';
  try {
    const contentType = req.headers.get('content-type') || '';
    let body: Record<string, unknown> = {};

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      formData.forEach((value, key) => {
        if (typeof value === 'string') {
          body[key] = value;
        }
      });
      if (typeof body.pre_parsed_items === 'string') {
        try {
          body.pre_parsed_items = JSON.parse(body.pre_parsed_items);
        } catch {
          body.pre_parsed_items = [];
        }
      }
      body.is_repair_expense = body.is_repair_expense === 'true';
    } else {
      body = (await req.json()) as Record<string, unknown>;
    }

    const rawText = String(body.raw_text || '').trim();
    const driverName = String(body.driver_name || 'Kierowca').trim();
    const siteId = body.site_id ? String(body.site_id).trim() : null;
    const siteName = body.site_name ? String(body.site_name).trim() : null;
    const vendorHint = body.vendor_hint ? String(body.vendor_hint).trim() : null;
    const vendorNipHint = body.vendor_nip_hint ? String(body.vendor_nip_hint).trim() : null;
    const purchaseMode = String(body.purchase_mode || 'DIRECT_KSEF');
    const wzRef = String(body.wz_ref || 'DIRECT_KSEF');
    const eventDate = String(body.event_date || getTodayWarsaw());
    const purposeNote = body.purpose_note ? String(body.purpose_note).trim() : null;
    const repairAssetId = body.repair_asset_id ? String(body.repair_asset_id).trim() : null;
    const repairAssetLabel = body.repair_asset_label ? String(body.repair_asset_label).trim() : null;
    const repairItemNames = Array.isArray(body.repair_item_names)
      ? body.repair_item_names.map(String)
      : [];
    const preParsedItems = Array.isArray(body.pre_parsed_items) ? body.pre_parsed_items : [];
    const taskId = sanitizeTaskId(String(body.taskId || body.task_id || ''));
    activeTaskId = taskId;

    if (!rawText && preParsedItems.length === 0) {
      return NextResponse.json(
        { error: 'Wymagana treść meldunku lub lista pozycji.' },
        { status: 400 }
      );
    }

    if (activeTaskId) {
      await markIngestTaskProcessing(activeTaskId, {
        source: 'ANDROID_APP',
        mode: 'NOTATKA_GLOSOWA',
        submittedByName: driverName,
        siteId,
        siteName,
        eventDate,
        wzRef,
        driverNoteComment: purposeNote || rawText,
        stage: 'DB_PERSIST',
      }).catch(() => {});
    }

    const dedupSource = `${driverName}|${eventDate}|${siteId || ''}|${vendorHint || ''}|${purchaseMode}|${rawText}`;
    const dedupHash = crypto.createHash('sha256').update(dedupSource).digest('hex');

    const existing = await adminDb
      .collection('driver_wz_notes')
      .where('dedup_hash', '==', dedupHash)
      .limit(1)
      .get();

    if (!existing.empty) {
      if (activeTaskId) {
        await markIngestTaskCompleted(activeTaskId, {
          status: 'COMPLETED',
          resultDocumentId: existing.docs[0].id,
          extractedDocNumber: wzRef,
          contractorName: vendorHint,
          durationMs: Date.now() - startedAt,
        }).catch(() => {});
      }
      return NextResponse.json({
        success: true,
        deduplicated: true,
        id: existing.docs[0].id,
      });
    }

    const isRepair =
      Boolean(body.is_repair_expense) || (rawText ? await detectRepairIntentFromNote(rawText) : false);

    const docRef = await adminDb.collection('driver_wz_notes').add({
      wz_ref: wzRef,
      purchase_mode: purchaseMode,
      declared_line_count: preParsedItems.length,
      raw_text: rawText,
      dedup_hash: dedupHash,
      vendor_hint: vendorHint,
      vendor_nip_hint: vendorNipHint,
      site_hint: siteName,
      site_id: siteId,
      items: preParsedItems,
      driver_name: driverName,
      purpose_note: purposeNote,
      is_repair_expense: isRepair,
      repair_item_names: repairItemNames,
      repair_asset_id: repairAssetId,
      repair_asset_label: repairAssetLabel,
      source: preParsedItems.length > 0 ? 'WIZARD_PARSED' : 'MANUAL_TEXT',
      event_date: eventDate,
      created_at_iso: new Date().toISOString(),
      createdAt: FieldValue.serverTimestamp(),
    });

    if (isRepair && siteId) {
      await createPendingSiteExpense({
        siteId,
        siteName: siteName || siteId,
        title: `Naprawa: ${vendorHint || 'Zakup KSeF'} (${eventDate})`,
        category: 'NAPRAWA',
        sourceType: purchaseMode === 'DIRECT_KSEF' ? 'KSEF_VOICE_REPAIR' : 'WZ_REPAIR',
        linkedDocType: 'DRIVER_NOTE',
        linkedNoteId: docRef.id,
        vendorName: vendorHint,
        vendorNip: vendorNipHint,
        date: eventDate,
        notes: purposeNote || rawText,
        reportedByName: driverName,
        repairAssetId,
        repairAssetLabel,
        repairItemNames,
        amount: 0,
        awaitingAmount: true,
      });
    }

    if (activeTaskId) {
      await markIngestTaskCompleted(activeTaskId, {
        status: 'COMPLETED',
        resultDocumentId: docRef.id,
        extractedDocNumber: wzRef,
        contractorName: vendorHint,
        durationMs: Date.now() - startedAt,
      }).catch(() => {});
    }

    return NextResponse.json({ success: true, id: docRef.id });
  } catch (error) {
    console.error('[POST /api/plac/driver-note] Error:', error);
    const errMsg = error instanceof Error ? error.message : 'Błąd zapisu meldunku.';
    if (activeTaskId) {
      await markIngestTaskAttemptError(activeTaskId, {
        status: 'FAILED',
        stage: 'DB_PERSIST',
        errorMessage: errMsg,
        httpStatus: 500,
        durationMs: Date.now() - startedAt,
      }).catch(() => {});
    }
    return NextResponse.json({ error: errMsg }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      id?: string;
      event_date?: string;
      site_id?: string | null;
      site_name?: string | null;
      vendor_hint?: string | null;
      items?: unknown[];
      purpose_note?: string | null;
      is_repair_expense?: boolean;
    };
    if (!body.id) {
      return NextResponse.json({ error: 'Wymagane id.' }, { status: 400 });
    }
    const updateData: Record<string, unknown> = {
      updated_at_iso: new Date().toISOString(),
    };
    if (body.event_date !== undefined) updateData.event_date = body.event_date;
    if (body.site_id !== undefined) updateData.site_id = body.site_id;
    if (body.site_name !== undefined) updateData.site_hint = body.site_name;
    if (body.vendor_hint !== undefined) updateData.vendor_hint = body.vendor_hint;
    if (body.items !== undefined) updateData.items = body.items;
    if (body.purpose_note !== undefined) updateData.purpose_note = body.purpose_note;
    if (body.is_repair_expense !== undefined) updateData.is_repair_expense = body.is_repair_expense;

    await adminDb.collection('driver_wz_notes').doc(body.id).set(updateData, { merge: true });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[PATCH /api/plac/driver-note] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Błąd aktualizacji meldunku.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Wymagane id.' }, { status: 400 });
    }
    await adminDb.collection('driver_wz_notes').doc(id).delete();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[DELETE /api/plac/driver-note] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Błąd usuwania meldunku.' },
      { status: 500 }
    );
  }
}
