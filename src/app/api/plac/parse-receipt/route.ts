// src/app/api/plac/parse-receipt/route.ts
// Obsługuje Ścieżkę C (🧾 Paragon):
// - previewOnly=true: odczytuje zdjęcie paragonu lub nagranie głosowe/tekst (Gemini Vision/Flash)
// - zapis: wgrywa skompresowany JPEG do Firebase Storage (`biuro_originals/{yyyy-MM}/PAR_{id}.jpg`)
//   i tworzy wpis w `site_expenses` ze statusem `PENDING_CONSERVATOR`.

import { NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { adminStorage } from '@/lib/firebase/admin';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import { createPendingSiteExpense } from '@/lib/biuro/site-expense-sync';
import type { SiteExpenseSourceFile } from '@/types/biuro/siteExpense.types';

const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GCP_PROJECT_ID || 'pesam-system-81165',
  location: 'global',
});

export const runtime = 'nodejs';

const VALID_CATEGORIES = ['NAPRAWA', 'MATERIAL', 'PALIWO', 'NARZĘDZIA', 'INNE'] as const;
type ReceiptCategory = (typeof VALID_CATEGORIES)[number];

async function extractReceiptWithAi(opts: {
  imageBuffer?: Buffer | null;
  imageMime?: string;
  audioBuffer?: Buffer | null;
  audioMime?: string;
  text?: string;
}): Promise<{
  amount_gross: number;
  vendor_name: string | null;
  description: string;
  category: ReceiptCategory;
  transcript: string;
}> {
  const parts: any[] = [];
  if (opts.imageBuffer && opts.imageBuffer.length > 0) {
    parts.push({
      inlineData: {
        mimeType: opts.imageMime || 'image/jpeg',
        data: opts.imageBuffer.toString('base64'),
      },
    });
  }
  if (opts.audioBuffer && opts.audioBuffer.length > 0) {
    parts.push({
      inlineData: {
        mimeType: opts.audioMime || 'audio/webm',
        data: opts.audioBuffer.toString('base64'),
      },
    });
  }

  parts.push({
    text: `Jesteś asystentem rozliczeń budowlanych PESAM. Przeanalizuj paragon lub głosowy/tekstowy meldunek o drobnym wydatku kierowcy.
${opts.text ? `Dodatkowy tekst/notatka kierowcy: "${opts.text}"` : ''}

Wyciągnij dokładnie:
1. amount_gross: łączna kwota brutto do zapłaty w PLN (liczba, np. 149.99; jeśli brak -> 0).
2. vendor_name: nazwa sklepu / stacji / punktu (lub null jeśli brak).
3. description: krótki, czytelny opis co kupiono lub czego dotyczy wydatek (po polsku, maks 100 znaków).
4. category: jedna z wartości dokładnie z listy: "NAPRAWA", "MATERIAL", "PALIWO", "NARZĘDZIA", "INNE".
5. transcript: pełna transkrypcja nagrania (lub podsumowanie tekstu jeśli brak audio).`,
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
            amount_gross: { type: Type.NUMBER },
            vendor_name: { type: Type.STRING, nullable: true },
            description: { type: Type.STRING },
            category: { type: Type.STRING },
            transcript: { type: Type.STRING },
          },
          required: ['amount_gross', 'description', 'category'],
        },
      },
    },
    { label: 'parse-receipt' }
  );

  const parsed = JSON.parse(response.text || '{}');
  const rawCat = String(parsed.category || 'INNE').toUpperCase();
  const category: ReceiptCategory = (VALID_CATEGORIES as readonly string[]).includes(rawCat)
    ? (rawCat as ReceiptCategory)
    : 'INNE';

  return {
    amount_gross:
      typeof parsed.amount_gross === 'number' && Number.isFinite(parsed.amount_gross)
        ? Math.max(0, Math.round(parsed.amount_gross * 100) / 100)
        : 0,
    vendor_name: parsed.vendor_name ? String(parsed.vendor_name).trim() : null,
    description: parsed.description ? String(parsed.description).trim() : opts.text || 'Wydatek z paragonu',
    category,
    transcript: parsed.transcript ? String(parsed.transcript).trim() : opts.text || '',
  };
}

async function uploadReceiptOriginal(buffer: Buffer, mimeType: string): Promise<SiteExpenseSourceFile | null> {
  try {
    const now = new Date();
    const yyyyMm = now.toISOString().slice(0, 7);
    const expiresAt = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000).toISOString();
    const uniqueId = `${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const storagePath = `biuro_originals/${yyyyMm}/PAR_${uniqueId}.jpg`;
    const bucketName = process.env.STORAGE_BUCKET || 'pesam-system-81165.firebasestorage.app';

    await adminStorage.bucket(bucketName).file(storagePath).save(buffer, {
      contentType: mimeType || 'image/jpeg',
      resumable: false,
    });

    return {
      storage_path: storagePath,
      file_name: `PAR_${uniqueId}.jpg`,
      mime_type: mimeType || 'image/jpeg',
      uploaded_at: now.toISOString(),
      expires_at: expiresAt,
    };
  } catch (err) {
    console.warn('[parse-receipt] Błąd zapisu zdjęcia paragonu w Storage:', err);
    return null;
  }
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const previewOnly = formData.get('previewOnly') === 'true';
    const siteId = String(formData.get('siteId') || '').trim();
    const siteName = String(formData.get('siteName') || '').trim();
    const eventDate = String(formData.get('eventDate') || '').trim() || new Date().toISOString().slice(0, 10);
    const driverName = String(formData.get('driverName') || 'Kierowca').trim();
    const driverNoteComment = String(formData.get('driverNoteComment') || '').trim();
    const text = String(formData.get('text') || '').trim();
    const preParsedRaw = formData.get('preParsed') as string | null;

    const imageFile = formData.get('image') as File | null;
    const audioFile = formData.get('audio') as File | null;

    const imageBuffer = imageFile && imageFile.size > 0 ? Buffer.from(await imageFile.arrayBuffer()) : null;
    const audioBuffer = audioFile && audioFile.size > 0 ? Buffer.from(await audioFile.arrayBuffer()) : null;

    let extracted: {
      amount_gross: number;
      vendor_name: string | null;
      description: string;
      category: ReceiptCategory;
      transcript: string;
    };

    if (preParsedRaw) {
      const pre = JSON.parse(preParsedRaw);
      const rawCat = String(pre.category || 'INNE').toUpperCase();
      extracted = {
        amount_gross: Math.max(0, Number(pre.amount_gross) || 0),
        vendor_name: pre.vendor_name ? String(pre.vendor_name).trim() : null,
        description: pre.description ? String(pre.description).trim() : 'Paragon / wydatek',
        category: (VALID_CATEGORIES as readonly string[]).includes(rawCat)
          ? (rawCat as ReceiptCategory)
          : 'INNE',
        transcript: pre.transcript ? String(pre.transcript).trim() : text || '',
      };
    } else {
      if (!imageBuffer && !audioBuffer && !text && !driverNoteComment) {
        return NextResponse.json(
          { success: false, error: 'Wymagane jest zdjęcie paragonu, nagranie głosowe lub opis wydatku.' },
          { status: 400 }
        );
      }
      extracted = await extractReceiptWithAi({
        imageBuffer,
        imageMime: imageFile?.type || 'image/jpeg',
        audioBuffer,
        audioMime: audioFile?.type || 'audio/webm',
        text: [text, driverNoteComment].filter(Boolean).join(' • '),
      });
    }

    if (previewOnly) {
      return NextResponse.json({
        success: true,
        previewOnly: true,
        data: extracted,
      });
    }

    if (!siteId) {
      return NextResponse.json(
        { success: false, error: 'Wybierz budowę przed wysłaniem paragonu.' },
        { status: 400 }
      );
    }

    let sourceFile: SiteExpenseSourceFile | null = null;
    if (imageBuffer && imageBuffer.length > 0) {
      sourceFile = await uploadReceiptOriginal(imageBuffer, imageFile?.type || 'image/jpeg');
    }

    const combinedNotes = [driverNoteComment, extracted.transcript]
      .filter(Boolean)
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .join(' • ');

    const expenseId = await createPendingSiteExpense({
      siteId,
      siteName: siteName || siteId,
      title: extracted.description || 'Paragon',
      category: extracted.category,
      amount: extracted.amount_gross,
      awaitingAmount: extracted.amount_gross <= 0,
      date: eventDate,
      notes: combinedNotes,
      sourceType: 'PARAGON',
      linkedDocType: 'PARAGON',
      linkedDocId: null,
      linkedDocNo: sourceFile?.file_name || null,
      vendorName: extracted.vendor_name,
      sourceFile,
      reportedByName: driverName,
    });

    return NextResponse.json({
      success: true,
      expense_id: expenseId,
      data: extracted,
      source_file: sourceFile,
    });
  } catch (error: any) {
    console.error('[parse-receipt] Błąd:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Błąd przetwarzania paragonu.' },
      { status: 500 }
    );
  }
}
