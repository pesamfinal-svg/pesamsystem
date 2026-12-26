// src/app/api/fintable/os/contract-field-regions/route.ts
//
// Pomocniczy, izolowany endpoint UI dla Porównywarki-Kreatora Umów.
// Zwraca wyłącznie współrzędne [ymin, xmin, ymax, xmax] (skala 0..1000) dla pól i etapów,
// aby kliknięcie inputu podświetliło odpowiedni fragment na skanie PNG/JPG po lewej stronie.
// NIE modyfikuje treści dokumentu ani żadnego silnika ekstrakcji.

import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { adminDb, adminStorage } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  CONTEXT_DOCUMENTS_COLLECTION,
  normalizeContractBlankFields,
  type ContextDocumentRecord,
} from '@/lib/fintable/contextDocumentTypes';
import type { BoundingBox } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    return new GoogleGenAI({ apiKey });
  }
  return getVertexAiClient();
}

function sanitizeId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      documentId?: string;
      imageBase64?: string;
      mimeType?: string;
      storagePath?: string;
      fields?: Array<{ id: string; label: string; paragraf?: string }>;
    };

    const fields = Array.isArray(body.fields) ? body.fields.filter((f) => f?.id && f?.label) : [];
    if (fields.length === 0) {
      return NextResponse.json({ success: true, regions: [] }, { headers: NO_STORE_HEADERS });
    }

    let pureBase64 = '';
    let mimeType = String(body.mimeType || 'image/png').trim();

    if (body.imageBase64) {
      const raw = String(body.imageBase64).trim();
      const idx = raw.indexOf('base64,');
      pureBase64 = idx >= 0 ? raw.slice(idx + 7) : raw;
      const mimeMatch = /^data:([^;]+);base64,/i.exec(raw);
      if (mimeMatch?.[1]) mimeType = mimeMatch[1];
    } else if (body.storagePath && body.storagePath.startsWith('biuro_originals/') && !body.storagePath.includes('..')) {
      const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';
      const file = adminStorage.bucket(bucketName).file(body.storagePath);
      const [exists] = await file.exists();
      if (exists) {
        const [[buf], [meta]] = await Promise.all([file.download(), file.getMetadata()]);
        pureBase64 = buf.toString('base64');
        if (meta?.contentType && meta.contentType !== 'application/octet-stream') {
          mimeType = meta.contentType;
        }
      }
    }

    if (!pureBase64) {
      return NextResponse.json(
        { success: false, error: 'Brak obrazu dokumentu do lokalizacji pól.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const ai = createGeminiClient();
    const fieldsListText = fields
      .slice(0, 25)
      .map((f) => `- id: "${f.id}" | label: "${f.label}"${f.paragraf ? ` | paragraf: "${f.paragraf}"` : ''}`)
      .join('\n');

    const prompt = `Znajdź na załączonym dokumencie (skanie umowy) prostokątne obszary (bbox w skali 0..1000: [ymin, xmin, ymax, xmax]) dla każdego z poniższych pól.
Zaznaczaj CAŁĄ czytelną frazę razem z etykietą i wykropkowanym miejscem (np. „Rozpoczęcie robót: ......” albo „Stawka za 1 m² wynosi ...... zł netto”), a nie same kropki. Staraj się nie zahaczać o sąsiednie linie tekstu.
Jeśli to obraz wielostronicowy w pionie, wskaż dokładną pozycję na całym obrazku i ustaw pageNumber: 1.
Zwróć wyłącznie czysty JSON w formacie:
{ "regions": [ { "id": "id_pola", "pageNumber": 1, "bbox": [ymin, xmin, ymax, xmax] } ] }

Lista pól:
${fieldsListText}`;

    const modelsToTry = [AI_MODELS.VISION_PRIMARY, AI_MODELS.VISION_FALLBACK];
    let parsed: Record<string, unknown> | null = null;
    for (const model of modelsToTry) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                { inlineData: { mimeType, data: pureBase64 } },
                { text: prompt },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            temperature: 0,
          },
        });
        const text = res.text || '';
        parsed = extractJsonObject(text);
        if (parsed && Array.isArray(parsed.regions)) break;
      } catch {
        // try fallback
      }
    }

    const rawRegions = Array.isArray(parsed?.regions)
      ? (parsed!.regions as Array<Record<string, unknown>>)
      : [];
    const validRegions: Array<{ id: string; pageNumber: number; bbox: BoundingBox }> = [];

    for (const r of rawRegions) {
      const id = String(r.id || '').trim();
      if (!id || !Array.isArray(r.bbox) || r.bbox.length !== 4) continue;
      const nums = r.bbox.map(Number);
      if (nums.some((n) => !Number.isFinite(n))) continue;
      const [y1, x1, y2, x2] = nums.map((n) => Math.max(0, Math.min(1000, Math.round(n))));
      if (y2 <= y1 || x2 <= x1) continue;
      validRegions.push({
        id,
        pageNumber: Number.isFinite(Number(r.pageNumber)) && Number(r.pageNumber) > 0 ? Number(r.pageNumber) : 1,
        bbox: [y1, x1, y2, x2],
      });
    }

    // Cache coordinates on the existing contract record (fail-soft, never alters extracted content)
    let cachedInFirestore = false;
    if (body.documentId && validRegions.length > 0) {
      try {
        const safeId = sanitizeId(body.documentId);
        const ref = adminDb.collection(CONTEXT_DOCUMENTS_COLLECTION).doc(safeId);
        const snap = await ref.get();
        if (snap.exists) {
          const data = snap.data() as ContextDocumentRecord;
          const baseBlanks = normalizeContractBlankFields(data);
          if (baseBlanks.length > 0) {
            const byId = new Map(validRegions.map((vr) => [vr.id, vr]));
            const nextBlanks = baseBlanks.map((b) => {
              const hit = byId.get(b.id);
              return hit ? { ...b, bbox: hit.bbox, pageNumber: hit.pageNumber } : b;
            });
            await ref.set({ polaWykropkowane: nextBlanks }, { merge: true });
            cachedInFirestore = true;
          }
        }
      } catch {
        // fail-soft cache write
      }
    }

    return NextResponse.json(
      { success: true, regions: validRegions, cachedInFirestore },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[POST /api/fintable/os/contract-field-regions] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zlokalizować obszarów na skanie umowy.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
