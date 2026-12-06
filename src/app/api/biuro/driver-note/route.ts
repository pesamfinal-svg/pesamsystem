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
import { createPendingSiteExpense, detectRepairIntentFromNote } from '@/lib/biuro/site-expense-sync';
import { generateBatchEmbeddings } from '@/lib/biuro/normalization/item-embedding.service';
import { getTodayWarsaw } from '@/lib/biuro/date-utils';
import { classifyDriverNoteAging } from '@/lib/biuro/normalization/driver-note-matcher';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
  location: 'global',
});

export const runtime = 'nodejs';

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

    return NextResponse.json({ success: true, count: data.length, data });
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
    return NextResponse.json({ success: true, message: `Usunięto meldunek (${id}).` });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd usuwania meldunku.' },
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
        const titleFromItems =
          parsedItems.length > 0
            ? parsedItems.slice(0, 2).map(i => i.name).join(', ')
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
          itemsPreview: parsedItems.map(i => ({
            name: i.name,
            quantity: i.quantity ?? undefined,
            unit: i.unit ?? undefined,
          })),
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
