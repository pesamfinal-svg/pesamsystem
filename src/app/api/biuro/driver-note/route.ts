// src/app/api/biuro/driver-note/route.ts
// Zapisuje notatkę kierowcy (tekst lub transkrypt audio) powiązaną z numerem WZ
// LUB z zakupem bezpośrednim bez WZ („kupiłem w punkcie A na budowę X, faktura na KSeF”).
// Zapis do Firestore: driver_wz_notes/{auto-id} przez adminDb.

import { NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { adminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';

const ai = new GoogleGenAI({
    vertexai: true,
    project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
    location: 'global'
});

export const runtime = 'nodejs';

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { wz_ref, raw_text, driver_name, site_id } = body as {
            wz_ref?: string;       // opcjonalne (brak = zakup bezpośredni na fakturę KSeF)
            raw_text: string;      // co kierowca powiedział / napisał
            driver_name?: string;
            site_id?: string;
        };

        if (!raw_text || !raw_text.trim()) {
            return NextResponse.json({ error: 'Wymagane pole: raw_text' }, { status: 400 });
        }

        const effectiveWzRef = wz_ref?.trim() ? wz_ref.trim().toUpperCase() : 'DIRECT_KSEF';
        const isDirectKsef = effectiveWzRef === 'DIRECT_KSEF' || /ksef|na\s+faktur/i.test(raw_text);

        // Gemini Flash-Lite wyciąga pozycje, dostawcę oraz budowę z tekstu kierowcy
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash-lite',
            contents: [{
                role: 'user',
                parts: [{
                    text: `Kierowca budowy napisał/powiedział:\n"${raw_text}"\n\nWyciągnij:\n1. vendor_hint: nazwę hurtowni / punktu zakupu jeśli padła (np. "CMB", "SIG", "Castorama").\n2. site_hint: nazwę budowy / miejscowości jeśli padła (np. "Kielce", "Ryglice").\n3. items: listę materiałów/towarów (potoczne nazwy tak jak padły, liczby zamieniaj na cyfry).`
                }]
            }],
            config: {
                temperature: 0.1,
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        vendor_hint: { type: Type.STRING },
                        site_hint: { type: Type.STRING },
                        items: {
                            type: Type.ARRAY,
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    name: { type: Type.STRING, description: 'Nazwa materiału tak jak padła w wypowiedzi kierowcy.' },
                                    quantity: { type: Type.NUMBER, description: 'Ilość. 0 jeśli nie podano.' },
                                    unit: { type: Type.STRING, description: 'Jednostka (szt, mb, m2, kg, op, rolka, worek). Jeśli brak — "szt".' }
                                },
                                required: ['name', 'quantity', 'unit']
                            }
                        }
                    },
                    required: ['items']
                }
            }
        });

        let parsedItems: { name: string; quantity: number; unit: string }[] = [];
        let vendorHint: string | null = null;
        let siteHint: string | null = null;
        try {
            const aiJson = JSON.parse(response.text || '{}');
            parsedItems = aiJson.items || [];
            vendorHint = aiJson.vendor_hint?.trim() || null;
            siteHint = aiJson.site_hint?.trim() || null;
        } catch {
            parsedItems = [];
        }

        const docRef = await adminDb.collection('driver_wz_notes').add({
            wz_ref: effectiveWzRef,
            purchase_mode: isDirectKsef ? 'DIRECT_KSEF' : 'WZ_DELIVERY',
            raw_text,
            vendor_hint: vendorHint,
            site_hint: siteHint,
            items: parsedItems,
            driver_name: driver_name || 'Kierowca',
            site_id: site_id || null,
            source: 'MANUAL_TEXT',
            created_at_iso: new Date().toISOString(),
            createdAt: FieldValue.serverTimestamp()
        });

        return NextResponse.json({
            success: true,
            note_id: docRef.id,
            wz_ref: effectiveWzRef,
            purchase_mode: isDirectKsef ? 'DIRECT_KSEF' : 'WZ_DELIVERY',
            vendor_hint: vendorHint,
            site_hint: siteHint,
            extracted_items: parsedItems
        });

    } catch (error: any) {
        console.error('[driver-note] Błąd:', error);
        return NextResponse.json({ error: error.message || 'Błąd serwera' }, { status: 500 });
    }
}
