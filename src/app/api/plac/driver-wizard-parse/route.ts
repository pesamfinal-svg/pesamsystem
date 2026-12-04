// src/app/api/plac/driver-wizard-parse/route.ts
//
// Lekki endpoint pomocniczy dla Kreatora Kierowcy („Klikaj + Mów”) w /plac/meldunek.
// Parsuje nagranie audio lub tekst w locie (bez zapisu do Firestore) z użyciem gemini-2.5-flash.

import { NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
  location: 'global',
});

export const runtime = 'nodejs';

type WizardStep = 'FULL' | 'SITE' | 'VENDOR' | 'ITEMS';

interface SiteSummary {
  id: string;
  name: string;
  location?: string;
}

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get('content-type') || '';

    let text = '';
    let step: WizardStep = 'FULL';
    let activeSites: SiteSummary[] = [];
    let knownVendors: string[] = [];
    let audioBuffer: Buffer | null = null;
    let audioMime = 'audio/webm';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      text = String(formData.get('text') || '').trim();
      const rawStep = String(formData.get('step') || 'FULL').toUpperCase();
      if (rawStep === 'SITE' || rawStep === 'VENDOR' || rawStep === 'ITEMS' || rawStep === 'FULL') {
        step = rawStep;
      }

      const sitesRaw = formData.get('activeSites') as string | null;
      if (sitesRaw) {
        try {
          const parsed = JSON.parse(sitesRaw);
          if (Array.isArray(parsed)) activeSites = parsed;
        } catch {
          activeSites = [];
        }
      }

      const vendorsRaw = formData.get('knownVendors') as string | null;
      if (vendorsRaw) {
        try {
          const parsed = JSON.parse(vendorsRaw);
          if (Array.isArray(parsed)) knownVendors = parsed.map(String);
        } catch {
          knownVendors = [];
        }
      }

      const audioFile = formData.get('audio') as File | null;
      if (audioFile && audioFile.size > 0) {
        audioMime = audioFile.type || 'audio/webm';
        audioBuffer = Buffer.from(await audioFile.arrayBuffer());
      }
    } else {
      const body = await req.json();
      text = String(body.text || '').trim();
      const rawStep = String(body.step || 'FULL').toUpperCase();
      if (rawStep === 'SITE' || rawStep === 'VENDOR' || rawStep === 'ITEMS' || rawStep === 'FULL') {
        step = rawStep;
      }
      if (Array.isArray(body.activeSites)) activeSites = body.activeSites;
      if (Array.isArray(body.knownVendors)) knownVendors = body.knownVendors.map(String);
    }

    if (!text && !audioBuffer) {
      return NextResponse.json(
        { success: false, error: 'Wymagane jest nagranie audio lub tekst do analizy.' },
        { status: 400 }
      );
    }

    const sitesContext =
      activeSites.length > 0
        ? activeSites.map(s => `- id="${s.id}" | nazwa="${s.name}"${s.location ? ` (${s.location})` : ''}`).join('\n')
        : '(brak listy budów)';

    const vendorsContext =
      knownVendors.length > 0 ? knownVendors.join(', ') : 'Ogrodnik Ruciak, CMB Dębica, Bricoman / Brico, SIG, Castorama';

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
      text: `Jesteś asystentem logistyki budowlanej PESAM. Analizujesz wypowiedź kierowcy w kreatorze meldunku (krok: ${step}).
${text ? `Tekst kierowcy: "${text}"` : 'Przeanalizuj załączone nagranie audio kierowcy.'}

Aktywne budowy (dopasuj dokładnie ` + '`site_id`' + ` jeśli wypowiedź pasuje do jednej z nich, nawet jeśli kierowca używa skrótu lub odmiany, np. "na halę czterysta w Dębicy" -> TC DĘBICA H400 ŚCIANA):
${sitesContext}

Znane hurtownie/sklepy:
${vendorsContext}

Zwróć JSON:
- transcript: dokładna transkrypcja wypowiedzi po polsku.
- site_id: id pasującej budowy z powyższej listy lub null jeśli brak pewności / nowa budowa.
- site_hint: nazwa budowy (z listy lub podyktowana nowa nazwa) lub null.
- vendor_hint: nazwa hurtowni/sklepu (dopasuj do znanej nazwy jeśli pasuje) lub null.
- purchase_mode: "DIRECT_KSEF" (gdy mówi faktura, KSeF, bez WZ, od ręki) albo "WZ_DELIVERY" (gdy mówi WZ, wz-ka, kwit, podaje nr WZ) albo null jeśli nie określono.
- wz_ref: numer WZ jeśli został podany (np. "WZP/1653"), w przeciwnym razie null.
- declared_line_count: liczba pozycji na dokumencie jeśli kierowca ją podał (np. "2 pozycje" -> 2), w przeciwnym razie null.
- items: tablica pozycji towarowych (np. "dwie pace hydrochłonne" -> [{ name: "paca hydrochłonna", quantity: 2, unit: "szt" }]).`,
    });

    const response = await generateContentWithRetry(
      ai,
      {
        model: 'gemini-2.5-flash',
        contents: [{ role: 'user', parts }],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              transcript: { type: Type.STRING },
              site_id: { type: Type.STRING, nullable: true },
              site_hint: { type: Type.STRING, nullable: true },
              vendor_hint: { type: Type.STRING, nullable: true },
              purchase_mode: { type: Type.STRING, nullable: true },
              wz_ref: { type: Type.STRING, nullable: true },
              declared_line_count: { type: Type.INTEGER, nullable: true },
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
            required: ['transcript', 'items'],
          },
        },
      },
      { label: 'driver-wizard-parse' }
    );

    const parsed = JSON.parse(response.text || '{}');

    // Weryfikacja czy zwrócone site_id faktycznie istnieje na liście aktywnych budów
    let resolvedSiteId: string | null = parsed.site_id ? String(parsed.site_id).trim() : null;
    let resolvedSiteHint: string | null = parsed.site_hint ? String(parsed.site_hint).trim() : null;

    if (resolvedSiteId) {
      const foundSite = activeSites.find(s => s.id === resolvedSiteId);
      if (foundSite) {
        resolvedSiteHint = foundSite.name;
      } else {
        resolvedSiteId = null;
      }
    }

    const mode =
      parsed.purchase_mode === 'DIRECT_KSEF' || parsed.purchase_mode === 'WZ_DELIVERY'
        ? parsed.purchase_mode
        : null;

    return NextResponse.json({
      success: true,
      transcript: (parsed.transcript || text || '').trim(),
      site_id: resolvedSiteId,
      site_hint: resolvedSiteHint,
      vendor_hint: parsed.vendor_hint ? String(parsed.vendor_hint).trim() : null,
      purchase_mode: mode,
      wz_ref: parsed.wz_ref ? String(parsed.wz_ref).trim().toUpperCase() : null,
      declared_line_count:
        typeof parsed.declared_line_count === 'number' && parsed.declared_line_count > 0
          ? parsed.declared_line_count
          : null,
      items: Array.isArray(parsed.items) ? parsed.items : [],
    });
  } catch (error: any) {
    console.error('[driver-wizard-parse] Błąd:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Błąd analizy wypowiedzi kierowcy.' },
      { status: 500 }
    );
  }
}
