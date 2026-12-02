// src/app/api/biuro/driver-note/route.ts
// Zapisuje i odczytuje meldunki kierowców (tekst lub nagranie audio z mikrofonu):
// - Rozpoznaje tryb: WZ_DELIVERY ("kupiłem na WZ") vs DIRECT_KSEF ("faktura na KSeF", bez WZ)
// - Wyciąga deklarowaną liczbę pozycji (suma kontrolna, np. "6 pozycji") oraz pozycje kotwiczące.
// Zapis do Firestore: `driver_wz_notes/{auto-id}` przez adminDb.

import { NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { adminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
  location: 'global',
});

export const runtime = 'nodejs';

export async function GET() {
  try {
    const snap = await adminDb
      .collection('driver_wz_notes')
      .orderBy('created_at_iso', 'desc')
      .limit(30)
      .get();

    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ success: true, count: data.length, data });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, data: [], error: err?.message || 'Błąd odczytu meldunków kierowcy.' },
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
    let explicitPurchaseMode: 'DIRECT_KSEF' | 'WZ_DELIVERY' | '' = '';
    let audioBuffer: Buffer | null = null;
    let audioMime = 'audio/webm';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      wzRef = String(formData.get('wz_ref') || '').trim();
      rawText = String(formData.get('raw_text') || '').trim();
      driverName = String(formData.get('driver_name') || 'Kierowca').trim();
      siteId = (formData.get('site_id') as string) || null;
      siteNameHint = (formData.get('site_name') as string) || null;
      explicitPurchaseMode = String(formData.get('purchase_mode') || '') as any;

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
      siteNameHint = body.site_name || null;
      explicitPurchaseMode = body.purchase_mode || '';
    }

    if (!rawText && !audioBuffer) {
      return NextResponse.json(
        { error: 'Wymagane jest nagranie audio lub treść meldunku (raw_text).' },
        { status: 400 }
      );
    }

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
6. items: lista wymienionych materiałów/pozycji kotwiczących (np. "w tym 30 płyt OSB" -> name: "płyty OSB", quantity: 30, unit: "szt").`,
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
                  quantity: { type: Type.NUMBER },
                  unit: { type: Type.STRING },
                },
                required: ['name', 'quantity', 'unit'],
              },
            },
          },
          required: ['items'],
        },
      },
    });

    let parsedItems: { name: string; quantity: number; unit: string }[] = [];
    let vendorHint: string | null = null;
    let siteHint: string | null = siteNameHint;
    let transcript = rawText;
    let aiMode: 'DIRECT_KSEF' | 'WZ_DELIVERY' | '' = '';
    let declaredLineCount = 0;

    try {
      const aiJson = JSON.parse(response.text || '{}');
      parsedItems = aiJson.items || [];
      vendorHint = aiJson.vendor_hint?.trim() || null;
      if (aiJson.site_hint?.trim()) siteHint = aiJson.site_hint.trim();
      if (aiJson.transcript?.trim()) transcript = aiJson.transcript.trim();
      if (aiJson.purchase_mode === 'DIRECT_KSEF' || aiJson.purchase_mode === 'WZ_DELIVERY') {
        aiMode = aiJson.purchase_mode;
      }
      if (typeof aiJson.declared_line_count === 'number' && aiJson.declared_line_count > 0) {
        declaredLineCount = aiJson.declared_line_count;
      }
    } catch {
      parsedItems = [];
    }

    const finalText = transcript || rawText || '[Nagranie audio kierowcy]';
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

    const docRef = await adminDb.collection('driver_wz_notes').add({
      wz_ref: effectiveWzRef,
      purchase_mode: finalMode,
      declared_line_count: declaredLineCount || null,
      raw_text: finalText,
      vendor_hint: vendorHint,
      site_hint: siteHint,
      items: parsedItems,
      driver_name: driverName || 'Kierowca',
      site_id: siteId || null,
      source: audioBuffer ? 'VOICE_AUDIO' : 'MANUAL_TEXT',
      created_at_iso: new Date().toISOString(),
      createdAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({
      success: true,
      note_id: docRef.id,
      wz_ref: effectiveWzRef,
      purchase_mode: finalMode,
      declared_line_count: declaredLineCount || null,
      transcript: finalText,
      vendor_hint: vendorHint,
      site_hint: siteHint,
      extracted_items: parsedItems,
    });
  } catch (error: any) {
    console.error('[driver-note] Błąd:', error);
    return NextResponse.json({ error: error.message || 'Błąd serwera' }, { status: 500 });
  }
}
