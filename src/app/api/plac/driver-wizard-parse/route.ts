// src/app/api/plac/driver-wizard-parse/route.ts
//
// Lekki endpoint pomocniczy dla Kreatora Kierowcy („Najpierw Mów -> AI Wskazuje Braki”) w /plac/meldunek.
// Parsuje nagranie audio lub tekst w locie (bez zapisu do Firestore) z użyciem gemini-2.5-flash.

import { NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import { matchSiteFromHint } from '@/lib/biuro/site-matcher';
import { getTodayWarsaw, resolveRelativePolishDate } from '@/lib/biuro/date-utils';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
  location: 'global',
});

export const runtime = 'nodejs';

type WizardStep = 'FULL' | 'FOLLOWUP' | 'SITE' | 'VENDOR' | 'ITEMS';
type MissingField = 'site' | 'vendor' | 'purchase_mode' | 'items_hint';

interface SiteSummary {
  id: string;
  name: string;
  location?: string;
}

interface ParsedItem {
  name: string;
  quantity: number | null;
  unit: string | null;
}

interface CurrentDraft {
  site_id?: string | null;
  site_hint?: string | null;
  vendor_hint?: string | null;
  purchase_mode?: 'DIRECT_KSEF' | 'WZ_DELIVERY' | null;
  wz_ref?: string | null;
  declared_line_count?: number | null;
  items?: ParsedItem[];
  is_repair_expense?: boolean;
  purpose_note?: string | null;
}

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get('content-type') || '';

    let text = '';
    let step: WizardStep = 'FULL';
    let activeSites: SiteSummary[] = [];
    let knownVendors: string[] = [];
    let currentDraft: CurrentDraft | null = null;
    let audioBuffer: Buffer | null = null;
    let audioMime = 'audio/webm';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      text = String(formData.get('text') || '').trim();
      const rawStep = String(formData.get('step') || 'FULL').toUpperCase();
      if (
        rawStep === 'FULL' ||
        rawStep === 'FOLLOWUP' ||
        rawStep === 'SITE' ||
        rawStep === 'VENDOR' ||
        rawStep === 'ITEMS'
      ) {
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

      const draftRaw = formData.get('currentDraft') as string | null;
      if (draftRaw) {
        try {
          const parsed = JSON.parse(draftRaw);
          if (parsed && typeof parsed === 'object') currentDraft = parsed;
        } catch {
          currentDraft = null;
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
      if (
        rawStep === 'FULL' ||
        rawStep === 'FOLLOWUP' ||
        rawStep === 'SITE' ||
        rawStep === 'VENDOR' ||
        rawStep === 'ITEMS'
      ) {
        step = rawStep;
      }
      if (Array.isArray(body.activeSites)) activeSites = body.activeSites;
      if (Array.isArray(body.knownVendors)) knownVendors = body.knownVendors.map(String);
      if (body.currentDraft && typeof body.currentDraft === 'object') {
        currentDraft = body.currentDraft;
      }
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

    const draftContext = currentDraft
      ? `\nObecny stan formularza kierowcy (TRYB ${step} — ZACHOWAJ i SCAL pola, które kierowca już podał, a zmień lub uzupełnij TYLKO te, których dotyczy nowa wypowiedź):\n${JSON.stringify(currentDraft, null, 2)}\n`
      : '';

    const todayWarsaw = getTodayWarsaw();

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
      text: `Jesteś asystentem logistyki budowlanej PESAM. Analizujesz wypowiedź kierowcy w kreatorze meldunku (tryb: ${step}).
Aktualna data referencyjna (dziś): ${todayWarsaw}.
${text ? `Tekst kierowcy: "${text}"` : 'Przeanalizuj załączone nagranie audio kierowcy.'}
${draftContext}
Aktywne budowy:
${sitesContext}

Znane hurtownie/sklepy:
${vendorsContext}

Zasady dopasowania:
1. Dopasuj dokładnie \`site_id\` jeśli wypowiedź jednoznacznie pasuje do jednej budowy z listy (np. "na halę czterysta w Dębicy" -> TC DĘBICA H400 ŚCIANA, "na Tuchów" -> CZP TUCHÓW).
2. NIEJEDNOZNACZNA BUDOWA: Jeśli wypowiedź pasuje do WIĘCEJ NIŻ JEDNEJ budowy (np. kierowca powiedział "na TC" albo "w Dębicy", a na liście są 2+ budowy z "TC" / "Dębica"), ustaw \`site_id: null\`, wpisz w \`site_hint\` to co powiedział kierowca (np. "TC") i zwróć wszystkie pasujące obiekty w \`site_candidates\` (\`[{ id, name, location }]\`).
3. Jeśli to tryb FOLLOWUP i w \`currentDraft\` były już wybrane/rozpoznane pola (np. \`site_id\`, \`vendor_hint\`, \`purchase_mode\`, \`items\`), NIE KASUJ ich, jeśli nowa wypowiedź ich nie zmienia. Nowe towary dopisz do listy \`items\`.
4. ZAKAZ WYMYŚLANIA ILOŚCI I LICZBY POZYCJI:
   - Jeśli kierowca nie podał dokładnej liczby sztuk (powiedział np. tylko «płyty OSB», «pianka i kołki», «jakieś wkręty»), ustaw \`quantity: null\` i \`unit: null\`. NIE wpisuj domyślnego \`1\`!
   - \`declared_line_count\` ustaw WYŁĄCZNIE wtedy, gdy kierowca wyraźnie powiedział liczbę pozycji (np. "5 pozycji" -> 5), w przeciwnym razie \`null\`.

Zwróć JSON:
- transcript: dokładna transkrypcja nowej wypowiedzi po polsku.
- site_id: id jednoznacznie pasującej budowy z listy lub null.
- site_hint: nazwa budowy (z listy lub podyktowana przez kierowcę) lub null.
- site_candidates: tablica pasujących budów [{ id, name, location }] gdy budowa jest niejednoznaczna (2+ kandydatów), inaczej [].
- vendor_hint: nazwa hurtowni/sklepu (dopasuj do znanej nazwy jeśli pasuje, np. "Brico" -> "Bricoman / Brico") lub null.
- purchase_mode: "DIRECT_KSEF" (gdy mówi faktura, KSeF, bez WZ, od ręki) albo "WZ_DELIVERY" (gdy mówi WZ, wz-ka, kwit, podaje nr WZ) albo null jeśli nie określono.
- wz_ref: numer WZ jeśli został podany (np. "WZP/1653"), w przeciwnym razie null.
- declared_line_count: liczba pozycji na dokumencie lub null.
- items: tablica pozycji towarowych (np. [{ name: "płyty OSB", quantity: null, unit: null }] lub [{ name: "paca hydrochłonna", quantity: 2, unit: "szt" }]).
- is_repair_expense: boolean — true WYŁĄCZNIE wtedy, gdy kierowca wspomina o naprawie, wymianie uszkodzonego/zepsutego sprzętu, częściach serwisowych lub zwrocie uszkodzonej rzeczy z budowy (np. "do zwróconej uszkodzonej lampy z budowy", "części do naprawy rozdzielni"), w przeciwnym razie false.
- purpose_note: zwięzłe podsumowanie celu/powodu zakupu (jeśli kierowca podał kontekst naprawy/użycia), inaczej null.
- explicit_event_date: string w formacie YYYY-MM-DD lub null — wypełnij WYŁĄCZNIE wtedy, gdy kierowca wyraźnie wymienił datę zakupu/zdarzenia (np. "6 listopada", "wczoraj", "przedwczoraj", "w zeszły piątek"), obliczając ją względem dzisiejszej daty ${todayWarsaw}; w przeciwnym razie null.`,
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
              site_candidates: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    name: { type: Type.STRING },
                    location: { type: Type.STRING, nullable: true },
                  },
                  required: ['id', 'name'],
                },
              },
              vendor_hint: { type: Type.STRING, nullable: true },
              purchase_mode: { type: Type.STRING, nullable: true },
              wz_ref: { type: Type.STRING, nullable: true },
              declared_line_count: { type: Type.INTEGER, nullable: true },
              is_repair_expense: { type: Type.BOOLEAN },
              purpose_note: { type: Type.STRING, nullable: true },
              explicit_event_date: { type: Type.STRING, nullable: true },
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
            required: ['transcript', 'items'],
          },
        },
      },
      { label: 'driver-wizard-parse' }
    );

    const parsed = JSON.parse(response.text || '{}');

    // Weryfikacja site_id i niejednoznacznych budów (site_candidates)
    let resolvedSiteId: string | null = parsed.site_id ? String(parsed.site_id).trim() : null;
    let resolvedSiteHint: string | null = parsed.site_hint ? String(parsed.site_hint).trim() : null;
    let siteCandidates: SiteSummary[] = [];

    if (Array.isArray(parsed.site_candidates)) {
      siteCandidates = parsed.site_candidates
        .map((c: any) => activeSites.find(s => s.id === c?.id))
        .filter((s: SiteSummary | undefined): s is SiteSummary => Boolean(s));
    }

    if (resolvedSiteId) {
      const foundSite = activeSites.find(s => s.id === resolvedSiteId);
      if (foundSite) {
        resolvedSiteHint = foundSite.name;
        siteCandidates = [];
      } else {
        resolvedSiteId = null;
      }
    }

    // Deterministyczny fallback przez matchSiteFromHint, gdy brak pewnego site_id ale jest site_hint
    if (!resolvedSiteId && resolvedSiteHint && activeSites.length > 0 && siteCandidates.length === 0) {
      const deterministic = matchSiteFromHint(resolvedSiteHint, activeSites);
      if (deterministic.status === 'MATCHED' && deterministic.matchedSiteId) {
        resolvedSiteId = deterministic.matchedSiteId;
        resolvedSiteHint = deterministic.matchedSiteName;
      } else if (deterministic.status === 'AMBIGUOUS' && deterministic.candidates.length > 1) {
        siteCandidates = deterministic.candidates.map(c => ({
          id: c.id,
          name: c.name,
          location: c.location,
        }));
      }
    }

    // Jeśli nadal mamy 2+ kandydatów, wymuś site_id = null
    if (siteCandidates.length > 1) {
      resolvedSiteId = null;
    }

    const mode: 'DIRECT_KSEF' | 'WZ_DELIVERY' | null =
      parsed.purchase_mode === 'DIRECT_KSEF' || parsed.purchase_mode === 'WZ_DELIVERY'
        ? parsed.purchase_mode
        : currentDraft?.purchase_mode || null;

    const vendorHint =
      (parsed.vendor_hint ? String(parsed.vendor_hint).trim() : null) ||
      currentDraft?.vendor_hint ||
      null;

    const wzRef =
      (parsed.wz_ref ? String(parsed.wz_ref).trim().toUpperCase() : null) ||
      currentDraft?.wz_ref ||
      null;

    const declaredLineCount =
      typeof parsed.declared_line_count === 'number' && parsed.declared_line_count > 0
        ? parsed.declared_line_count
        : typeof currentDraft?.declared_line_count === 'number' && currentDraft.declared_line_count > 0
        ? currentDraft.declared_line_count
        : null;

    const rawItems: ParsedItem[] = Array.isArray(parsed.items)
      ? parsed.items
          .filter((it: any) => it && typeof it.name === 'string' && it.name.trim().length > 0)
          .map((it: any) => ({
            name: String(it.name).trim(),
            quantity: typeof it.quantity === 'number' && Number.isFinite(it.quantity) && it.quantity > 0 ? it.quantity : null,
            unit: typeof it.unit === 'string' && it.unit.trim().length > 0 ? it.unit.trim() : null,
          }))
      : [];

    // Scalanie z currentDraft jeśli to FOLLOWUP i Gemini pominęło istniejące pola
    if (step === 'FOLLOWUP' && currentDraft) {
      if (!resolvedSiteId && siteCandidates.length === 0 && currentDraft.site_id) {
        const prevSite = activeSites.find(s => s.id === currentDraft?.site_id);
        if (prevSite) {
          resolvedSiteId = prevSite.id;
          resolvedSiteHint = prevSite.name;
        }
      }
      if (!resolvedSiteHint && currentDraft.site_hint) {
        resolvedSiteHint = currentDraft.site_hint;
      }
    }

    const finalItems =
      rawItems.length > 0
        ? rawItems
        : Array.isArray(currentDraft?.items)
        ? currentDraft.items
        : [];

    const transcript = (parsed.transcript || text || '').trim();
    const rawExplicitDate =
      typeof parsed.explicit_event_date === 'string' ? parsed.explicit_event_date.trim() : '';
    const resolvedEventDate: string | null = /^\d{4}-\d{2}-\d{2}$/.test(rawExplicitDate)
      ? rawExplicitDate
      : resolveRelativePolishDate(transcript, todayWarsaw);

    // Deterministyczna lista braków
    const missingFields: MissingField[] = [];
    if ((!resolvedSiteId && !resolvedSiteHint) || siteCandidates.length > 1) {
      missingFields.push('site');
    }
    if (!vendorHint) {
      missingFields.push('vendor');
    }
    if (!mode) {
      missingFields.push('purchase_mode');
    }
    if (finalItems.length === 0) {
      missingFields.push('items_hint');
    }

    const isRepairExpense =
      Boolean(parsed.is_repair_expense) || Boolean(currentDraft?.is_repair_expense);
    const purposeNote =
      (parsed.purpose_note ? String(parsed.purpose_note).trim() : null) ||
      currentDraft?.purpose_note ||
      null;

    return NextResponse.json({
      success: true,
      transcript,
      site_id: resolvedSiteId,
      site_hint: resolvedSiteHint,
      site_candidates: siteCandidates,
      vendor_hint: vendorHint,
      purchase_mode: mode,
      wz_ref: wzRef,
      declared_line_count: declaredLineCount,
      items: finalItems,
      missing_fields: missingFields,
      is_repair_expense: isRepairExpense,
      purpose_note: purposeNote,
      resolved_event_date: resolvedEventDate,
    });
  } catch (error: any) {
    console.error('[driver-wizard-parse] Błąd:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Błąd analizy wypowiedzi kierowcy.' },
      { status: 500 }
    );
  }
}
