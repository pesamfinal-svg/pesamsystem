// src/app/api/plac/parse-receipt/route.ts
// Obsługuje Ścieżkę C (🧾 Paragon):
// - previewOnly=true: odczytuje zdjęcie paragonu lub nagranie głosowe/tekst (Gemini Vision/Flash)
// - zapis: wgrywa skompresowany JPEG do Firebase Storage (`biuro_originals/{yyyy-MM}/PAR_{id}.jpg`)
//   i tworzy wpis w `site_expenses` ze statusem `PENDING_CONSERVATOR`.

import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { GoogleGenAI, Type } from '@google/genai';
import { adminDb, adminStorage } from '@/lib/firebase/admin';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import { createPendingSiteExpense, parsePolishCurrencyAmount } from '@/lib/shared/site-expense-sync';
import type { SiteExpenseSourceFile } from '@/types/shared/siteExpense.types';
import { calendarDaysDiff, getTodayWarsaw, resolveRelativePolishDate, toWarsawDateKey } from '@/lib/shared/date-utils';
import { evaluatePostCloseImpact } from '@/lib/shared/month-closing';
import {
  markIngestTaskAttemptError,
  markIngestTaskCompleted,
  markIngestTaskProcessing,
  sanitizeTaskId,
} from '@/lib/shared/ingest-tasks-server';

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
  vendor_nip: string | null;
  receipt_date: string | null;
  has_buyer_nip_pesam: boolean;
  is_refund: boolean;
  amount_needs_confirmation: boolean;
  description: string;
  category: ReceiptCategory;
  transcript: string;
}> {
  const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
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
1. amount_gross: łączna kwota brutto do zapłaty w PLN (liczba, może być ujemna przy zwrocie, np. -120.00; jeśli brak -> 0).
2. vendor_name: nazwa sklepu / stacji / punktu (lub null jeśli brak).
3. vendor_nip: NIP sprzedawcy (same cyfry lub null).
4. receipt_date: data wystawienia paragonu w formacie YYYY-MM-DD (lub null jeśli nieczytelna).
5. has_buyer_nip_pesam: true jeśli na paragonie widnieje NIP nabywcy firmy PESAM (paragon z NIP / faktura uproszczona).
6. is_refund: true jeśli to zwrot towaru lub korekta z ujemną kwotą.
7. amount_needs_confirmation: true jeśli kwota z głosu różni się od paragonu albo wypowiedź liczebnikowa jest niejednoznaczna.
8. description: krótki, czytelny opis co kupiono lub czego dotyczy wydatek (po polsku, maks 100 znaków).
9. category: jedna z wartości dokładnie z listy: "NAPRAWA", "MATERIAL", "PALIWO", "NARZĘDZIA", "INNE".
10. transcript: pełna transkrypcja nagrania (lub podsumowanie tekstu jeśli brak audio).`,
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
            vendor_nip: { type: Type.STRING, nullable: true },
            receipt_date: { type: Type.STRING, nullable: true },
            has_buyer_nip_pesam: { type: Type.BOOLEAN },
            is_refund: { type: Type.BOOLEAN },
            amount_needs_confirmation: { type: Type.BOOLEAN },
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

  const parsedAmount = parsePolishCurrencyAmount(parsed.amount_gross);
  const isRefund = Boolean(parsed.is_refund || parsedAmount < 0);

  return {
    amount_gross: parsedAmount,
    vendor_name: parsed.vendor_name ? String(parsed.vendor_name).trim() : null,
    vendor_nip: parsed.vendor_nip ? String(parsed.vendor_nip).replace(/\D/g, '') || null : null,
    receipt_date: toWarsawDateKey(parsed.receipt_date),
    has_buyer_nip_pesam: Boolean(parsed.has_buyer_nip_pesam),
    is_refund: isRefund,
    amount_needs_confirmation: Boolean(parsed.amount_needs_confirmation),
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
  const startedAt = Date.now();
  let activeTaskId = '';
  let activeReprocessTrigger = 'INITIAL_CAPTURE';
  try {
    const formData = await req.formData();
    const previewOnly = formData.get('previewOnly') === 'true';
    const taskId = sanitizeTaskId(String(formData.get('taskId') || ''));
    const reprocessTrigger = String(formData.get('reprocessTrigger') || 'INITIAL_CAPTURE').trim();
    activeTaskId = !previewOnly ? taskId : '';
    activeReprocessTrigger = reprocessTrigger;
    const rawSiteId = String(formData.get('siteId') || '').trim();
    const rawSiteName = String(formData.get('siteName') || '').trim();
    const vehicleId = String(formData.get('vehicleId') || '').trim() || null;
    const vehicleLabel = String(formData.get('vehicleLabel') || '').trim() || null;
    const explicitEventDate = String(formData.get('eventDate') || '').trim();
    const driverName = String(formData.get('driverName') || 'Kierowca').trim();
    const driverNoteComment = String(formData.get('driverNoteComment') || '').trim();
    const text = String(formData.get('text') || '').trim();
    const preParsedRaw = formData.get('preParsed') as string | null;

    const imageFile = formData.get('image') as File | null;
    const audioFile = formData.get('audio') as File | null;

    const imageBuffer = imageFile && imageFile.size > 0 ? Buffer.from(await imageFile.arrayBuffer()) : null;
    const audioBuffer = audioFile && audioFile.size > 0 ? Buffer.from(await audioFile.arrayBuffer()) : null;

    // Storage-First: zapisz oryginał paragonu zanim ruszy AI Vision
    let preUploadedSourceFile: SiteExpenseSourceFile | null = null;
    if (!previewOnly && activeTaskId && imageBuffer && imageBuffer.length > 0) {
      preUploadedSourceFile = await uploadReceiptOriginal(imageBuffer, imageFile?.type || 'image/jpeg').catch(() => null);
      await markIngestTaskProcessing(activeTaskId, {
        source: reprocessTrigger === 'BIURO_CLOUD_REPROCESS' ? undefined : 'ANDROID_APP',
        mode: 'PARAGON',
        submittedByName: driverName,
        siteId: rawSiteId || null,
        siteName: rawSiteName || null,
        eventDate: explicitEventDate || null,
        driverNoteComment,
        pageCount: 1,
        fileNames: imageFile?.name ? [imageFile.name] : ['paragon.jpg'],
        stagedFiles: preUploadedSourceFile
          ? [
              {
                storagePath: preUploadedSourceFile.storage_path,
                fileName: preUploadedSourceFile.file_name,
                mimeType: preUploadedSourceFile.mime_type || 'image/jpeg',
              },
            ]
          : [],
        trigger: reprocessTrigger,
        stage: 'OCR_PIPELINE',
      }).catch(() => {});
    } else if (!previewOnly && activeTaskId) {
      await markIngestTaskProcessing(activeTaskId, {
        mode: 'PARAGON',
        submittedByName: driverName,
        siteId: rawSiteId || null,
        siteName: rawSiteName || null,
        eventDate: explicitEventDate || null,
        driverNoteComment,
        trigger: reprocessTrigger,
        stage: 'OCR_PIPELINE',
      }).catch(() => {});
    }

    let extracted: {
      amount_gross: number;
      vendor_name: string | null;
      vendor_nip: string | null;
      receipt_date: string | null;
      has_buyer_nip_pesam: boolean;
      is_refund: boolean;
      amount_needs_confirmation: boolean;
      description: string;
      category: ReceiptCategory;
      transcript: string;
    };

    if (preParsedRaw) {
      const pre = JSON.parse(preParsedRaw);
      const rawCat = String(pre.category || 'INNE').toUpperCase();
      const parsedAmount = parsePolishCurrencyAmount(pre.amount_gross);
      extracted = {
        amount_gross: parsedAmount,
        vendor_name: pre.vendor_name ? String(pre.vendor_name).trim() : null,
        vendor_nip: pre.vendor_nip ? String(pre.vendor_nip).replace(/\D/g, '') || null : null,
        receipt_date: toWarsawDateKey(pre.receipt_date),
        has_buyer_nip_pesam: Boolean(pre.has_buyer_nip_pesam),
        is_refund: Boolean(pre.is_refund || parsedAmount < 0),
        amount_needs_confirmation: Boolean(pre.amount_needs_confirmation),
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

    const todayWarsaw = getTodayWarsaw();
    const resolvedRelativeDate = resolveRelativePolishDate(
      [text, driverNoteComment, extracted.transcript].filter(Boolean).join(' '),
      todayWarsaw
    );
    const eventDate =
      toWarsawDateKey(explicitEventDate) ||
      extracted.receipt_date ||
      resolvedRelativeDate ||
      todayWarsaw;

    if (previewOnly) {
      return NextResponse.json({
        success: true,
        previewOnly: true,
        data: { ...extracted, receipt_date: eventDate },
      });
    }

    // C8: Paliwo na pojazd bez przypisanej budowy jest dozwolone (UNASSIGNED_FUEL)
    if (!rawSiteId && extracted.category !== 'PALIWO') {
      return NextResponse.json(
        { success: false, error: 'Wybierz budowę przed wysłaniem paragonu.' },
        { status: 400 }
      );
    }

    const siteId = rawSiteId || 'UNASSIGNED_FUEL';
    const siteName = rawSiteName || vehicleLabel || (siteId === 'UNASSIGNED_FUEL' ? 'Paliwo (pojazd)' : siteId);

    // C4: Deduplikacja SHA-256 obrazu oraz (siteId + date + amount + vendor)
    const imageHash = imageBuffer
      ? createHash('sha256').update(imageBuffer).digest('hex')
      : null;
    if (imageHash) {
      try {
        const dupImg = await adminDb
          .collection('site_expenses')
          .where('image_hash', '==', imageHash)
          .limit(1)
          .get();
        if (!dupImg.empty) {
          return NextResponse.json({
            success: true,
            deduplicated: true,
            duplicate_reason: 'IMAGE_HASH_MATCH',
            expense_id: dupImg.docs[0].id,
            data: extracted,
          });
        }
      } catch {
        // ignore query error
      }
    }

    try {
      const sameDaySnap = await adminDb
        .collection('site_expenses')
        .where('siteId', '==', siteId)
        .where('date', '==', eventDate)
        .limit(50)
        .get();
      const dupMeta = sameDaySnap.docs.find(d => {
        const data = d.data() as { amount?: number; vendor_name?: string; approval_status?: string };
        return (
          Math.abs(Number(data.amount || 0) - extracted.amount_gross) <= 0.01 &&
          (data.vendor_name || '').toLowerCase().trim() === (extracted.vendor_name || '').toLowerCase().trim() &&
          data.approval_status !== 'REJECTED'
        );
      });
      if (dupMeta) {
        return NextResponse.json({
          success: true,
          deduplicated: true,
          duplicate_reason: 'METADATA_MATCH',
          expense_id: dupMeta.id,
          data: extracted,
        });
      }
    } catch {
      // ignore query error
    }

    // C3: Ostrzeżenie RECEIPT_WITH_BUYER_NIP + zbieżność z fakturą KSeF
    let receiptAlert: string | null = null;
    if (extracted.has_buyer_nip_pesam) {
      receiptAlert = 'RECEIPT_WITH_BUYER_NIP';
      if (extracted.vendor_nip) {
        try {
          const ksefSnap = await adminDb
            .collection('reconciled_invoices')
            .where('vendor_nip', '==', extracted.vendor_nip)
            .limit(30)
            .get();
          const matchingInv = ksefSnap.docs.find(d => {
            const inv = d.data() as { invoice_date?: string; total_net_ksef?: number };
            const days = calendarDaysDiff(inv.invoice_date, eventDate);
            const grossApprox = Number(inv.total_net_ksef || 0) * 1.23;
            return (
              days <= 2 &&
              (Math.abs(Number(inv.total_net_ksef || 0) - extracted.amount_gross) <= 2 ||
                Math.abs(grossApprox - extracted.amount_gross) <= 5)
            );
          });
          if (matchingInv) {
            receiptAlert = `RECEIPT_WITH_BUYER_NIP_DUPLICATE_KSEF:${matchingInv.data()?.invoice_number || matchingInv.id}`;
          }
        } catch {
          // ignore
        }
      }
    }

    // C7: Wpływ zamkniętego miesiąca
    let postCloseAdjustment = false;
    try {
      const closedSnap = await adminDb.collection('biuro_closed_months').get();
      const closedMonths = closedSnap.docs.map(d => d.id);
      const impact = evaluatePostCloseImpact({ documentDate: eventDate, closedMonths });
      postCloseAdjustment = impact.post_close_adjustment;
    } catch {
      postCloseAdjustment = false;
    }

    let sourceFile: SiteExpenseSourceFile | null = preUploadedSourceFile;
    if (!sourceFile && imageBuffer && imageBuffer.length > 0) {
      sourceFile = await uploadReceiptOriginal(imageBuffer, imageFile?.type || 'image/jpeg');
    }

    const combinedNotes = [driverNoteComment, extracted.transcript]
      .filter(Boolean)
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .join(' • ');

    const expenseId = await createPendingSiteExpense({
      siteId,
      siteName,
      title: extracted.description || 'Paragon',
      category: extracted.category,
      amount: extracted.amount_gross,
      awaitingAmount: extracted.amount_gross === 0,
      isRefund: extracted.is_refund,
      amountNeedsConfirmation: extracted.amount_needs_confirmation,
      date: eventDate,
      notes: combinedNotes,
      sourceType: 'PARAGON',
      linkedDocType: 'PARAGON',
      linkedDocId: null,
      linkedDocNo: sourceFile?.file_name || null,
      vendorName: extracted.vendor_name,
      vendorNip: extracted.vendor_nip,
      hasBuyerNipPesam: extracted.has_buyer_nip_pesam,
      imageHash,
      vehicleId,
      vehicleLabel,
      receiptAlert,
      postCloseAdjustment,
      sourceFile,
      reportedByName: driverName,
    });

    if (activeTaskId) {
      await markIngestTaskCompleted(activeTaskId, {
        status: 'COMPLETED',
        trigger: activeReprocessTrigger,
        resultDocumentId: expenseId,
        extractedDocNumber: sourceFile?.file_name || 'PARAGON',
        contractorName: extracted.vendor_name || null,
        totalGross: extracted.amount_gross || null,
        durationMs: Date.now() - startedAt,
      }).catch(() => {});
    }

    return NextResponse.json({
      success: true,
      expense_id: expenseId,
      data: { ...extracted, receipt_date: eventDate },
      receipt_alert: receiptAlert,
      post_close_adjustment: postCloseAdjustment,
      source_file: sourceFile,
    });
  } catch (error: unknown) {
    console.error('[parse-receipt] Błąd:', error);
    const errMsg = error instanceof Error ? error.message : 'Błąd przetwarzania paragonu.';
    if (activeTaskId) {
      await markIngestTaskAttemptError(activeTaskId, {
        status: 'FAILED',
        trigger: activeReprocessTrigger,
        stage: 'OCR_PIPELINE',
        errorMessage: errMsg,
        httpStatus: 500,
        durationMs: Date.now() - startedAt,
      }).catch(() => {});
    }
    return NextResponse.json({ success: false, error: errMsg }, { status: 500 });
  }
}
