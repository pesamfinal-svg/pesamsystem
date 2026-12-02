// src/app/api/biuro/vendor-rules/route.ts
// API do zarządzania regułami dostawców w języku naturalnym (`biuro_vendor_rules`)

import { NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { adminDb } from '@/lib/firebase/admin';
import type { VendorBillingMode, VendorNaturalRule } from '@/types/biuro/vendorRule.types';

export const runtime = 'nodejs';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
  location: 'global',
});

export async function GET() {
  try {
    const snap = await adminDb
      .collection('biuro_vendor_rules')
      .orderBy('updated_at', 'desc')
      .limit(100)
      .get();

    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ success: true, count: data.length, data });
  } catch (err: any) {
    console.error('[API /api/biuro/vendor-rules GET] Error:', err);
    return NextResponse.json(
      { success: false, count: 0, data: [], error: err?.message || 'Błąd odczytu reguł dostawców.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      rule_text_pl,
      vendor_name_pattern,
      vendor_nip,
      wz_mode,
      split_by_site,
    } = body as Partial<VendorNaturalRule>;

    if (!rule_text_pl || !rule_text_pl.trim()) {
      return NextResponse.json({ error: 'Wymagane pole: rule_text_pl' }, { status: 400 });
    }

    let parsedName = vendor_name_pattern?.trim() || '';
    let parsedNip = vendor_nip?.replace(/\D/g, '') || null;
    let parsedMode: VendorBillingMode | undefined = wz_mode;
    let parsedSplit = typeof split_by_site === 'boolean' ? split_by_site : false;

    // Jeśli użytkownik wpisał samo zdanie po polsku, AI wyciąga nazwę dostawcy i tryb rozliczenia
    if (!parsedName || !parsedMode) {
      try {
        const aiRes = await ai.models.generateContent({
          model: 'gemini-2.5-flash-lite',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `Przeanalizuj instrukcję księgowej/biura dotyczącą sposobu fakturowania dostawcy:
"${rule_text_pl.trim()}"

Wyciągnij:
1. vendor_name_pattern: krótka nazwa lub fragment nazwy dostawcy (np. "CMB", "OGRODNIK", "ORLEN").
2. vendor_nip: same cyfry NIP jeśli podano, inaczej pusty string.
3. wz_mode: jeden z:
   - "REQUIRE_WZ_REF": dostawca wystawia WZ i wypisuje numery WZ na fakturze.
   - "AGGREGATE_WZ_NO_REF": dostawca wystawia WZ, ale fakturę zbiorczą robi bez numerów WZ (sumuje pozycje).
   - "DIRECT_NO_WZ": zakup bezpośredni bez WZ (np. stacja paliw, market).
   - "SUBCONTRACTOR_SERVICE": usługa podwykonawcy (robocizna, montaż, najem — nie wymaga WZ).
4. split_by_site: true jeśli w regule wspomniano podział na budowy na fakturze zbiorczej.`,
                },
              ],
            },
          ],
          config: {
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                vendor_name_pattern: { type: Type.STRING },
                vendor_nip: { type: Type.STRING },
                wz_mode: { type: Type.STRING },
                split_by_site: { type: Type.BOOLEAN },
              },
              required: ['vendor_name_pattern', 'wz_mode', 'split_by_site'],
            },
          },
        });

        const parsed = JSON.parse(aiRes.text || '{}');
        if (!parsedName && parsed.vendor_name_pattern) {
          parsedName = String(parsed.vendor_name_pattern).trim();
        }
        if (!parsedNip && parsed.vendor_nip) {
          parsedNip = String(parsed.vendor_nip).replace(/\D/g, '') || null;
        }
        if (!parsedMode && parsed.wz_mode) {
          parsedMode = parsed.wz_mode as VendorBillingMode;
        }
        if (typeof split_by_site !== 'boolean' && typeof parsed.split_by_site === 'boolean') {
          parsedSplit = parsed.split_by_site;
        }
      } catch (aiErr) {
        console.warn('[vendor-rules] AI parse fallback:', aiErr);
      }
    }

    const now = new Date().toISOString();
    const record: VendorNaturalRule = {
      vendor_name_pattern: (parsedName || 'OGÓLNA').toUpperCase(),
      vendor_nip: parsedNip,
      rule_text_pl: rule_text_pl.trim(),
      wz_mode: parsedMode || 'AGGREGATE_WZ_NO_REF',
      split_by_site: parsedSplit,
      is_active: true,
      created_at: now,
      updated_at: now,
    };

    const docRef = await adminDb.collection('biuro_vendor_rules').add(record);
    return NextResponse.json({ success: true, id: docRef.id, data: { id: docRef.id, ...record } });
  } catch (err: any) {
    console.error('[API /api/biuro/vendor-rules POST] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Błąd zapisywania reguły dostawcy.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Wymagany parametr: id' }, { status: 400 });
    }
    await adminDb.collection('biuro_vendor_rules').doc(id).delete();
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Błąd usuwania reguły.' },
      { status: 500 }
    );
  }
}
