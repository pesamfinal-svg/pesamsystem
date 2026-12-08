// src/app/api/biuro/driver-note/route.ts
// Zapisuje i odczytuje meldunki kierowców (tekst lub nagranie audio z mikrofonu):
// - Rozpoznaje tryb: WZ_DELIVERY ("kupiłem na WZ") vs DIRECT_KSEF ("faktura na KSeF", bez WZ)
// - Wyciąga deklarowaną liczbę pozycji (suma kontrolna, np. "6 pozycji") oraz pozycje kotwiczące.
// Zapis do Firestore: `driver_wz_notes/{auto-id}` przez adminDb.

import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { GoogleGenAI, Type } from '@google/genai';
import { adminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import {
  createPendingSiteExpense,
  detectRepairIntentFromNote,
  syncLinkedSiteExpensesAmount,
} from '@/lib/biuro/site-expense-sync';
import { generateBatchEmbeddings } from '@/lib/biuro/normalization/item-embedding.service';
import { getTodayWarsaw } from '@/lib/biuro/date-utils';
import { classifyDriverNoteAging } from '@/lib/biuro/normalization/driver-note-matcher';
import { buildKsefNoPaperRawText } from '@/lib/plac/ksef-no-paper';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
  location: 'global',
});

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const unmatchedOnly = searchParams.get('unmatchedOnly') === 'true';
    const limitParam = Math.min(500, Math.max(10, Number(searchParams.get('limit') || 200)));
    const todayWarsaw = getTodayWarsaw();

    const [snap, delSnap] = await Promise.all([
      adminDb
        .collection('driver_wz_notes')
        .orderBy('created_at_iso', 'desc')
        .limit(limitParam)
        .get(),
      adminDb
        .collection('reconciled_deliveries')
        .select('metadata.source_wz_id')
        .get(),
    ]);

    const existingWzKeys = new Set<string>();
    for (const d of delSnap.docs) {
      existingWzKeys.add(d.id);
      const sourceWzId = (d.data() as any)?.metadata?.source_wz_id;
      if (sourceWzId) existingWzKeys.add(String(sourceWzId));
    }

    const data: any[] = [];
    for (const d of snap.docs) {
      const note = d.data() as any;
      if (
        note.matched_document_type === 'WZ' &&
        note.matched_document_no &&
        !existingWzKeys.has(String(note.matched_document_no))
      ) {
        if (note.source === 'DRIVER_APP_PHOTO') {
          // Osierocony meldunek po usuniętej WZ ze zdjęcia — nie pokazuj i posprzątaj w tle
          d.ref.delete().catch(() => {});
          continue;
        }
        note.matched_document_no = null;
        note.matched_document_type = null;
      }
      if (unmatchedOnly && note.matched_document_no) {
        continue;
      }
      data.push({
        id: d.id,
        ...note,
        aging: classifyDriverNoteAging(note, todayWarsaw),
      });
    }

    return NextResponse.json(
      { success: true, count: data.length, data },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, data: [], error: err?.message || 'Błąd odczytu meldunków kierowcy.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, error: 'Wymagany parametr: id' }, { status: 400 });
    }

    await adminDb.collection('driver_wz_notes').doc(id).delete();

    // Usuń powiązany wydatek w site_expenses jeśli nadal oczekuje u Konserwatora
    try {
      const linkedExpSnap = await adminDb
        .collection('site_expenses')
        .where('linked_note_id', '==', id)
        .get();
      await Promise.all(
        linkedExpSnap.docs
          .filter(d => d.data()?.approval_status === 'PENDING_CONSERVATOR')
          .map(d => d.ref.delete())
      );
    } catch (expErr) {
      console.warn('[driver-note DELETE] Błąd usuwania powiązanego site_expenses:', expErr);
    }

    return NextResponse.json({ success: true, message: `Usunięto meldunek (${id}).` });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd usuwania meldunku.' },
      { status: 500 }
    );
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
      items?: Array<{ name: string; quantity: number | null; unit: string | null }>;
      raw_text?: string;
      purpose_note?: string | null;
      is_repair_expense?: boolean;
      repair_item_names?: string[];
      repair_asset_id?: string | null;
      repair_asset_label?: string | null;
      link_invoice_id?: string | null;
    };

    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Wymagane pole: id' }, { status: 400 });
    }

    if (body.event_date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(body.event_date).trim())) {
      return NextResponse.json(
        { success: false, error: 'Nieprawidłowy format daty event_date (wymagane YYYY-MM-DD).' },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection('driver_wz_notes').doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json({ success: false, error: 'Nie znaleziono meldunku.' }, { status: 404 });
    }

    const existing = snap.data() as Record<string, any>;
    if (existing.matched_document_no) {
      return NextResponse.json(
        {
          success: false,
          error: 'Meldunek został już spięty z dokumentem w Biurze i nie może być edytowany.',
        },
        { status: 409 }
      );
    }

    // Ręczne spięcie meldunku kierowcy z fakturą KSeF
    if (body.link_invoice_id) {
      const invId = String(body.link_invoice_id).trim();
      const invRef = adminDb.collection('reconciled_invoices').doc(invId);
      const invSnap = await invRef.get();
      if (!invSnap.exists) {
        return NextResponse.json({ success: false, error: 'Nie znaleziono wskazanej faktury.' }, { status: 404 });
      }
      const invData = invSnap.data() as Record<string, any>;
      const invoiceNumber = String(invData.invoice_number || invId);
      const nowIso = new Date().toISOString();

      await docRef.set(
        {
          matched_document_no: invoiceNumber,
          matched_document_type: 'FAKTURA',
          matched_at: nowIso,
          updated_at_iso: nowIso,
        },
        { merge: true }
      );

      const invPatch: Record<string, any> = {
        matched_driver_note: {
          note_id: id,
          driver_name: existing.driver_name || 'Kierowca',
          raw_text: existing.raw_text || '',
          site_hint: existing.site_hint || null,
          vendor_hint: existing.vendor_hint || null,
        },
        updated_at: nowIso,
      };
      if (
        invData.overall_status === 'DIRECT_INVOICE_APPROVED' ||
        invData.overall_status === 'MISSING_WZ_ITEMS'
      ) {
        invPatch.overall_status = 'DIRECT_INVOICE_VOICE_CONFIRMED';
        invPatch.billing_bucket = 'DIRECT_NO_WZ';
      }
      if (!invData.target_site_id && existing.site_id) {
        invPatch.target_site_id = existing.site_id;
        invPatch.target_site = existing.site_hint || invData.target_site || null;
        invPatch.site_match_status = 'MATCHED';
      }
      await invRef.set(invPatch, { merge: true });

      if (Number(invData.total_net_ksef || 0) > 0) {
        await syncLinkedSiteExpensesAmount({
          linkedNoteIds: [id],
          amount: Number(invData.total_net_ksef),
          invoiceNo: invoiceNumber,
          invoiceItems: Array.isArray(invData.item_matches)
            ? invData.item_matches.map((m: any) => ({
                ksef_item_name: m.ksef_item_name,
                ksef_total_net: m.ksef_total_net,
                ksef_quantity: m.ksef_quantity,
                ksef_unit: m.ksef_unit,
              }))
            : undefined,
        }).catch(() => {});
      }

      return NextResponse.json({
        success: true,
        message: `Spięto meldunek z fakturą ${invoiceNumber}.`,
      });
    }

    const nextEventDate =
      body.event_date !== undefined ? String(body.event_date).trim() : String(existing.event_date || getTodayWarsaw());
    const nextSiteId = body.site_id !== undefined ? (body.site_id ? String(body.site_id).trim() : null) : existing.site_id || null;
    const nextSiteHint =
      body.site_name !== undefined
        ? body.site_name
          ? String(body.site_name).trim()
          : null
        : existing.site_hint || null;
    const nextVendorHint =
      body.vendor_hint !== undefined
        ? body.vendor_hint
          ? String(body.vendor_hint).trim()
          : null
        : existing.vendor_hint || null;
    const nextItems: Array<{ name: string; quantity: number | null; unit: string | null }> =
      Array.isArray(body.items)
        ? body.items
            .map(it => ({
              name: String(it?.name || '').trim(),
              quantity: typeof it?.quantity === 'number' && Number.isFinite(it.quantity) ? it.quantity : null,
              unit: it?.unit ? String(it.unit).trim() : null,
            }))
            .filter(it => it.name.length > 0)
        : Array.isArray(existing.items)
          ? existing.items
          : [];
    const nextPurposeNote =
      body.purpose_note !== undefined
        ? body.purpose_note
          ? String(body.purpose_note).trim()
          : null
        : existing.purpose_note || null;
    const nextIsRepair =
      typeof body.is_repair_expense === 'boolean'
        ? body.is_repair_expense
        : Boolean(existing.is_repair_expense);
    const nextRepairItemNames: string[] = Array.isArray(body.repair_item_names)
      ? body.repair_item_names.map(s => String(s || '').trim()).filter(Boolean)
      : Array.isArray(existing.repair_item_names)
        ? existing.repair_item_names.map((s: unknown) => String(s || '').trim()).filter(Boolean)
        : [];
    const nextRepairAssetId =
      body.repair_asset_id !== undefined
        ? body.repair_asset_id
          ? String(body.repair_asset_id).trim()
          : null
        : existing.repair_asset_id || null;
    const nextRepairAssetLabel =
      body.repair_asset_label !== undefined
        ? body.repair_asset_label
          ? String(body.repair_asset_label).trim()
          : null
        : existing.repair_asset_label || null;

    const purchaseMode = existing.purchase_mode === 'DIRECT_KSEF' ? 'DIRECT_KSEF' : 'WZ_DELIVERY';
    let nextRawText = body.raw_text !== undefined ? String(body.raw_text).trim() : String(existing.raw_text || '');
    if (
      body.raw_text === undefined &&
      purchaseMode === 'DIRECT_KSEF' &&
      nextItems.length > 0 &&
      nextVendorHint
    ) {
      nextRawText = buildKsefNoPaperRawText({
        siteName: nextSiteHint || nextSiteId || 'Budowa',
        vendorHint: nextVendorHint,
        items: nextItems,
        extraNote: nextPurposeNote || undefined,
      });
    }

    const driverName = String(existing.driver_name || 'Kierowca');
    const dedupHash = createHash('sha256')
      .update(
        [
          driverName.trim().toLowerCase(),
          nextEventDate,
          (nextSiteId || '').trim(),
          (nextVendorHint || '').trim().toLowerCase(),
          purchaseMode,
          nextRawText.trim().toLowerCase(),
        ].join('|')
      )
      .digest('hex');

    const noteEmbMap = nextRawText ? await generateBatchEmbeddings([nextRawText]) : null;
    const noteEmbedding = noteEmbMap?.get(nextRawText.trim());
    const nowIso = new Date().toISOString();

    await docRef.update({
      event_date: nextEventDate,
      site_id: nextSiteId,
      site_hint: nextSiteHint,
      vendor_hint: nextVendorHint,
      items: nextItems,
      raw_text: nextRawText,
      purpose_note: nextPurposeNote,
      is_repair_expense: nextIsRepair,
      repair_item_names: nextRepairItemNames,
      repair_asset_id: nextRepairAssetId,
      repair_asset_label: nextRepairAssetLabel,
      dedup_hash: dedupHash,
      ...(noteEmbedding ? { note_embedding: noteEmbedding } : {}),
      updated_at_iso: nowIso,
    });

    // Zsynchronizuj powiązany wpis w `site_expenses` (jeśli istnieje lub włączono/wyłączono naprawę)
    try {
      const linkedExpSnap = await adminDb
        .collection('site_expenses')
        .where('linked_note_id', '==', id)
        .get();

      const selectedRepairSet = new Set(nextRepairItemNames.map(s => s.toLowerCase()));
      const repairOnlyItems =
        selectedRepairSet.size > 0
          ? nextItems.filter(i => selectedRepairSet.has(i.name.toLowerCase()))
          : nextItems;
      const effectiveRepairItems =
        repairOnlyItems.length > 0
          ? repairOnlyItems
          : nextRepairItemNames.map(name => ({ name, quantity: null, unit: null }));

      const titleFromItems =
        effectiveRepairItems.length > 0
          ? effectiveRepairItems.slice(0, 2).map(i => i.name).join(', ')
          : nextPurposeNote || 'Zakup naprawczy (zgłoszenie kierowcy)';

      const repairItemsPreview = effectiveRepairItems.map(i => ({
        name: i.name,
        ...(i.quantity !== null && i.quantity !== undefined ? { quantity: i.quantity } : {}),
        ...(i.unit ? { unit: i.unit } : {}),
      }));

      if (!linkedExpSnap.empty) {
        await Promise.all(
          linkedExpSnap.docs.map(expDoc => {
            const expData = expDoc.data() as Record<string, any>;
            if (!nextIsRepair && expData.approval_status === 'PENDING_CONSERVATOR') {
              return expDoc.ref.delete();
            }
            return expDoc.ref.update({
              date: nextEventDate,
              siteId: nextSiteId || nextSiteHint || expData.siteId || 'UNASSIGNED',
              siteName: nextSiteHint || nextSiteId || expData.siteName || 'Budowa',
              vendor_name: nextVendorHint,
              notes: nextPurposeNote || nextRawText,
              title: titleFromItems,
              items_preview: repairItemsPreview,
              repair_item_names: nextRepairItemNames,
              repair_asset_id: nextRepairAssetId,
              repair_asset_label: nextRepairAssetLabel,
              updatedAt: nowIso,
            });
          })
        );
      } else if (nextIsRepair && (nextSiteId || nextSiteHint)) {
        await createPendingSiteExpense({
          siteId: nextSiteId || nextSiteHint || 'UNASSIGNED',
          siteName: nextSiteHint || nextSiteId || 'Budowa',
          title: titleFromItems,
          category: 'NAPRAWA',
          amount: 0,
          awaitingAmount: true,
          date: nextEventDate,
          notes: nextPurposeNote || nextRawText,
          sourceType: purchaseMode === 'DIRECT_KSEF' ? 'KSEF_VOICE_REPAIR' : 'WZ_REPAIR',
          linkedDocType: 'DRIVER_NOTE',
          linkedDocId: id,
          linkedDocNo: existing.wz_ref ? String(existing.wz_ref).toUpperCase() : null,
          linkedNoteId: id,
          vendorName: nextVendorHint,
          itemsPreview: repairItemsPreview,
          repairItemNames: nextRepairItemNames,
          repairAssetId: nextRepairAssetId,
          repairAssetLabel: nextRepairAssetLabel,
          reportedByName: driverName,
        });
      }
    } catch (expErr) {
      console.warn('[driver-note PATCH] Błąd synchronizacji site_expenses:', expErr);
    }

    return NextResponse.json({
      success: true,
      id,
      event_date: nextEventDate,
      site_id: nextSiteId,
      site_hint: nextSiteHint,
      vendor_hint: nextVendorHint,
      items: nextItems,
      raw_text: nextRawText,
      purpose_note: nextPurposeNote,
      is_repair_expense: nextIsRepair,
      updated_at_iso: nowIso,
    });
  } catch (err: any) {
    console.error('[driver-note PATCH] Błąd:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd aktualizacji meldunku.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get('content-type') || '';

    let wzRef = '';
    let rawText = '';
    let driverName = 'Kierowca';
    let siteId: string | null = null;
    let siteNameHint: string | null = null;
    let explicitVendorHint: string | null = null;
    let explicitVendorNipHint: string | null = null;
    let explicitPurchaseMode: 'DIRECT_KSEF' | 'WZ_DELIVERY' | '' = '';
    let explicitEventDate = '';
    let explicitDeclaredLineCount = 0;
    let preParsedItems: { name: string; quantity: number | null; unit: string | null }[] | null = null;
    let skipAi = false;
    let explicitIsRepairExpense: boolean | null = null;
    let explicitPurposeNote: string | null = null;
    let explicitRepairItemNames: string[] = [];
    let explicitRepairAssetId: string | null = null;
    let explicitRepairAssetLabel: string | null = null;
    let audioBuffer: Buffer | null = null;
    let audioMime = 'audio/webm';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      wzRef = String(formData.get('wz_ref') || '').trim();
      rawText = String(formData.get('raw_text') || '').trim();
      driverName = String(formData.get('driver_name') || 'Kierowca').trim();
      siteId = (formData.get('site_id') as string) || null;
      siteNameHint = ((formData.get('site_name') as string) || '').trim() || null;
      explicitVendorHint = ((formData.get('vendor_hint') as string) || '').trim() || null;
      explicitVendorNipHint = ((formData.get('vendor_nip_hint') as string) || '').replace(/\D/g, '') || null;
      explicitPurchaseMode = String(formData.get('purchase_mode') || '') as any;
      explicitEventDate = String(formData.get('event_date') || '').trim();
      const dlcRaw = formData.get('declared_line_count');
      if (dlcRaw) explicitDeclaredLineCount = parseInt(String(dlcRaw), 10) || 0;
      const preParsedRaw = formData.get('pre_parsed_items') as string | null;
      if (preParsedRaw) {
        try {
          const arr = JSON.parse(preParsedRaw);
          if (Array.isArray(arr)) preParsedItems = arr;
        } catch {
          preParsedItems = null;
        }
      }
      skipAi = formData.get('skip_ai') === 'true';
      const repairFlag = formData.get('is_repair_expense');
      if (repairFlag === 'true') explicitIsRepairExpense = true;
      else if (repairFlag === 'false') explicitIsRepairExpense = false;
      explicitPurposeNote = ((formData.get('purpose_note') as string) || '').trim() || null;
      const repairItemsRaw = formData.get('repair_item_names') as string | null;
      if (repairItemsRaw) {
        try {
          const parsed = JSON.parse(repairItemsRaw);
          if (Array.isArray(parsed)) {
            explicitRepairItemNames = parsed.map(s => String(s || '').trim()).filter(Boolean);
          }
        } catch {
          explicitRepairItemNames = repairItemsRaw
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
        }
      }
      explicitRepairAssetId = ((formData.get('repair_asset_id') as string) || '').trim() || null;
      explicitRepairAssetLabel = ((formData.get('repair_asset_label') as string) || '').trim() || null;

      const audioFile = formData.get('audio') as File | null;
      if (audioFile && audioFile.size > 0) {
        audioMime = audioFile.type || 'audio/webm';
        audioBuffer = Buffer.from(await audioFile.arrayBuffer());
      }
    } else {
      const body = await req.json();
      wzRef = String(body.wz_ref || '').trim();
      rawText = String(body.raw_text || '').trim();
      driverName = String(body.driver_name || 'Kierowca').trim();
      siteId = body.site_id || null;
      siteNameHint = (body.site_name ? String(body.site_name).trim() : '') || null;
      explicitVendorHint = (body.vendor_hint ? String(body.vendor_hint).trim() : '') || null;
      explicitVendorNipHint = (body.vendor_nip_hint ? String(body.vendor_nip_hint).replace(/\D/g, '') : '') || null;
      explicitPurchaseMode = body.purchase_mode || '';
      explicitEventDate = String(body.event_date || '').trim();
      explicitDeclaredLineCount = typeof body.declared_line_count === 'number' ? body.declared_line_count : 0;
      if (Array.isArray(body.pre_parsed_items)) {
        preParsedItems = body.pre_parsed_items;
      }
      skipAi = Boolean(body.skip_ai);
      if (typeof body.is_repair_expense === 'boolean') {
        explicitIsRepairExpense = body.is_repair_expense;
      }
      if (body.purpose_note) explicitPurposeNote = String(body.purpose_note).trim() || null;
      if (Array.isArray(body.repair_item_names)) {
        explicitRepairItemNames = body.repair_item_names
          .map((s: unknown) => String(s || '').trim())
          .filter(Boolean);
      }
      if (body.repair_asset_id) explicitRepairAssetId = String(body.repair_asset_id).trim() || null;
      if (body.repair_asset_label) explicitRepairAssetLabel = String(body.repair_asset_label).trim() || null;
    }

    if (!rawText && !audioBuffer && !(preParsedItems && preParsedItems.length > 0)) {
      return NextResponse.json(
        { error: 'Wymagane jest nagranie audio, treść meldunku (raw_text) lub pozycje.' },
        { status: 400 }
      );
    }

    const eventDate = /^\d{4}-\d{2}-\d{2}$/.test(explicitEventDate)
      ? explicitEventDate
      : getTodayWarsaw();

    let parsedItems: { name: string; quantity: number | null; unit: string | null }[] = preParsedItems || [];
    let vendorHint: string | null = explicitVendorHint;
    let siteHint: string | null = siteNameHint;
    let transcript = rawText;
    let aiMode: 'DIRECT_KSEF' | 'WZ_DELIVERY' | '' = '';
    let declaredLineCount = explicitDeclaredLineCount || 0;

    // Jeśli kreator już sparsował i kierowca potwierdził (lub podał pozycje/tekst ze skip_ai), nie płacimy drugi raz za Gemini STT
    const shouldCallGemini =
      !skipAi &&
      (Boolean(audioBuffer && !preParsedItems) || (!preParsedItems && Boolean(rawText)));

    if (shouldCallGemini) {
      const parts: any[] = [];
      if (audioBuffer) {
        parts.push({
          inlineData: {
            mimeType: audioMime,
            data: audioBuffer.toString('base64'),
          },
        });
      }

      parts.push({
        text: `Jesteś asystentem logistyki budowlanej PESAM. Przeanalizuj meldunek kierowcy${
          rawText ? `: "${rawText}"` : ' z załączonego nagrania audio.'
        }

Wyciągnij dokładnie:
1. transcript: pełna transkrypcja wypowiedzi po polsku.
2. purchase_mode:
   - "DIRECT_KSEF" jeśli kierowca mówi "faktura na KSeF", "na fakturę", "bez WZ", "zakup bezpośredni".
   - "WZ_DELIVERY" jeśli mówi "na WZ", "mam WZ", "wz-ka" albo podaje numer WZ.
   - Jeśli niejasne, zwróć "DIRECT_KSEF" gdy nie ma WZ.
3. declared_line_count: liczba pozycji jeśli kierowca ją podał (np. "6 pozycji" -> 6). Jeśli brak -> 0.
4. vendor_hint: nazwa sklepu / hurtowni (np. "CMB", "SIG", "Castorama", "Ogrodnik").
5. site_hint: nazwa budowy / miejscowości (np. "Kielce", "Ryglice").
6. items: lista wymienionych materiałów/pozycji kotwiczących (np. "w tym 30 płyt OSB" -> name: "płyty OSB", quantity: 30, unit: "szt"; jeśli nie podano ilości -> quantity: null, unit: null).`,
      });

      const response = await ai.models.generateContent({
        model: audioBuffer ? 'gemini-2.5-flash' : 'gemini-2.5-flash-lite',
        contents: [{ role: 'user', parts }],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              transcript: { type: Type.STRING },
              purchase_mode: { type: Type.STRING },
              declared_line_count: { type: Type.INTEGER },
              vendor_hint: { type: Type.STRING },
              site_hint: { type: Type.STRING },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    quantity: { type: Type.NUMBER, nullable: true },
                    unit: { type: Type.STRING, nullable: true },
                  },
                  required: ['name'],
                },
              },
            },
            required: ['items'],
          },
        },
      });

      try {
        const aiJson = JSON.parse(response.text || '{}');
        if (!preParsedItems) parsedItems = aiJson.items || [];
        // Priorytet wyborów klikniętych nad zgadywaniem z tekstu:
        if (!explicitVendorHint && aiJson.vendor_hint?.trim()) {
          vendorHint = aiJson.vendor_hint.trim();
        }
        if (!siteId && !siteNameHint && aiJson.site_hint?.trim()) {
          siteHint = aiJson.site_hint.trim();
        }
        if (!transcript && aiJson.transcript?.trim()) {
          transcript = aiJson.transcript.trim();
        } else if (audioBuffer && aiJson.transcript?.trim()) {
          transcript = aiJson.transcript.trim();
        }
        if (aiJson.purchase_mode === 'DIRECT_KSEF' || aiJson.purchase_mode === 'WZ_DELIVERY') {
          aiMode = aiJson.purchase_mode;
        }
        if (!declaredLineCount && typeof aiJson.declared_line_count === 'number' && aiJson.declared_line_count > 0) {
          declaredLineCount = aiJson.declared_line_count;
        }
      } catch {
        if (!preParsedItems) parsedItems = [];
      }
    }

    const finalText =
      transcript ||
      rawText ||
      (parsedItems.length > 0
        ? parsedItems
            .map(i => (i.quantity != null ? `${i.quantity} ${i.unit || 'szt'} ${i.name}` : i.name))
            .join(', ')
        : '[Nagranie audio kierowcy]');
    const finalMode: 'DIRECT_KSEF' | 'WZ_DELIVERY' =
      explicitPurchaseMode === 'DIRECT_KSEF' || explicitPurchaseMode === 'WZ_DELIVERY'
        ? explicitPurchaseMode
        : wzRef
        ? 'WZ_DELIVERY'
        : aiMode || (/ksef|na\s+faktur|bez\s+wz/i.test(finalText) ? 'DIRECT_KSEF' : 'WZ_DELIVERY');

    const effectiveWzRef = wzRef
      ? wzRef.toUpperCase()
      : finalMode === 'DIRECT_KSEF'
      ? 'DIRECT_KSEF'
      : 'WZ_PENDING';

    // D7: Deduplikacja meldunku (hash treści / kolejka offline Dexie)
    const dedupHash = createHash('sha256')
      .update(
        [
          (driverName || 'Kierowca').trim().toLowerCase(),
          eventDate,
          (siteId || '').trim(),
          (vendorHint || '').trim().toLowerCase(),
          finalMode,
          finalText.trim().toLowerCase(),
        ].join('|')
      )
      .digest('hex');

    try {
      const existingDup = await adminDb
        .collection('driver_wz_notes')
        .where('dedup_hash', '==', dedupHash)
        .limit(1)
        .get();
      if (!existingDup.empty) {
        const dupDoc = existingDup.docs[0];
        return NextResponse.json({
          success: true,
          deduplicated: true,
          note_id: dupDoc.id,
          ...(dupDoc.data() || {}),
        });
      }
    } catch {
      // ignore index/lookup errors and continue
    }

    const noteEmbMap = finalText ? await generateBatchEmbeddings([finalText]) : null;
    const noteEmbedding = noteEmbMap?.get(finalText.trim());

    const docRef = await adminDb.collection('driver_wz_notes').add({
      wz_ref: effectiveWzRef,
      purchase_mode: finalMode,
      declared_line_count: declaredLineCount || null,
      raw_text: finalText,
      dedup_hash: dedupHash,
      ...(noteEmbedding ? { note_embedding: noteEmbedding } : {}),
      vendor_hint: vendorHint,
      vendor_nip_hint: explicitVendorNipHint || null,
      site_hint: siteHint,
      items: parsedItems,
      driver_name: driverName || 'Kierowca',
      site_id: siteId || null,
      purpose_note: explicitPurposeNote || null,
      is_repair_expense: explicitIsRepairExpense ?? false,
      ...(explicitRepairItemNames.length > 0 ? { repair_item_names: explicitRepairItemNames } : {}),
      ...(explicitRepairAssetId ? { repair_asset_id: explicitRepairAssetId } : {}),
      ...(explicitRepairAssetLabel ? { repair_asset_label: explicitRepairAssetLabel } : {}),
      source: audioBuffer ? 'VOICE_AUDIO' : preParsedItems ? 'WIZARD_PARSED' : 'MANUAL_TEXT',
      event_date: eventDate,
      matched_document_no: null,
      matched_document_type: null,
      created_at_iso: new Date().toISOString(),
      createdAt: FieldValue.serverTimestamp(),
    });

    // Jeśli meldunek dotyczy zakupu naprawczego/serwisowego -> utwórz wpis PENDING_CONSERVATOR w site_expenses
    try {
      const repairEval =
        explicitIsRepairExpense !== null
          ? { is_repair_expense: explicitIsRepairExpense, purpose_note: explicitPurposeNote }
          : await detectRepairIntentFromNote(finalText);

      if (repairEval.is_repair_expense && (siteId || siteHint)) {
        const selectedRepairSet = new Set(explicitRepairItemNames.map(s => s.toLowerCase()));
        const repairOnlyItems =
          selectedRepairSet.size > 0
            ? parsedItems.filter(i => selectedRepairSet.has(i.name.toLowerCase()))
            : parsedItems;
        const effectiveRepairItems =
          repairOnlyItems.length > 0
            ? repairOnlyItems
            : explicitRepairItemNames.map(name => ({ name, quantity: null, unit: null }));

        const titleFromItems =
          effectiveRepairItems.length > 0
            ? effectiveRepairItems.slice(0, 2).map(i => i.name).join(', ')
            : repairEval.purpose_note || 'Zakup naprawczy (zgłoszenie kierowcy)';

        await createPendingSiteExpense({
          siteId: siteId || siteHint || 'UNASSIGNED',
          siteName: siteHint || siteId || 'Budowa',
          title: titleFromItems,
          category: 'NAPRAWA',
          amount: 0,
          awaitingAmount: true,
          date: eventDate,
          notes: repairEval.purpose_note || finalText,
          sourceType: finalMode === 'DIRECT_KSEF' ? 'KSEF_VOICE_REPAIR' : 'WZ_REPAIR',
          linkedDocType: 'DRIVER_NOTE',
          linkedDocId: docRef.id,
          linkedDocNo: wzRef ? wzRef.toUpperCase() : null,
          linkedNoteId: docRef.id,
          vendorName: vendorHint,
          itemsPreview: effectiveRepairItems.map(i => ({
            name: i.name,
            quantity: i.quantity ?? undefined,
            unit: i.unit ?? undefined,
          })),
          repairItemNames: explicitRepairItemNames,
          repairAssetId: explicitRepairAssetId,
          repairAssetLabel: explicitRepairAssetLabel,
          reportedByName: driverName || 'Kierowca',
        });
      }
    } catch (expErr) {
      console.warn('[driver-note] Błąd tworzenia wpisu site_expenses:', expErr);
    }

    return NextResponse.json({
      success: true,
      note_id: docRef.id,
      wz_ref: effectiveWzRef,
      purchase_mode: finalMode,
      declared_line_count: declaredLineCount || null,
      transcript: finalText,
      vendor_hint: vendorHint,
      vendor_nip_hint: explicitVendorNipHint || null,
      site_hint: siteHint,
      event_date: eventDate,
      extracted_items: parsedItems,
    });
  } catch (error: any) {
    console.error('[driver-note] Błąd:', error);
    return NextResponse.json({ error: error.message || 'Błąd serwera' }, { status: 500 });
  }
}
