// src/app/api/fintable/os/report-agent/pdf/route.ts
//
// Endpoint generujący i zwracający prawdziwy, wielostronicowy plik PDF A4 (`application/pdf`)
// na podstawie raportu Agenta Raportowca (`GeneratedExecutiveReport`).

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { generateExecutiveReportPdfBytes } from '@/lib/fintable/executiveReportPdf';
import type { GeneratedExecutiveReport } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

function toAsciiFileSlug(raw: string): string {
  return (
    String(raw || 'raport')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ł/g, 'l')
      .replace(/Ł/g, 'L')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'raport'
  );
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      report?: GeneratedExecutiveReport;
      reportId?: string;
    };

    let report: GeneratedExecutiveReport | null =
      body.report && Array.isArray(body.report.blocks) ? body.report : null;

    if (!report && body.reportId) {
      const safeId = String(body.reportId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      const snap = await adminDb.collection('executive_ai_reports').doc(safeId).get();
      if (snap.exists) {
        report = { ...(snap.data() as GeneratedExecutiveReport), id: snap.id };
      }
    }

    if (!report || !Array.isArray(report.blocks)) {
      return NextResponse.json(
        { success: false, error: 'Brak danych raportu do wygenerowania PDF.' },
        { status: 400 }
      );
    }

    const pdfBytes = await generateExecutiveReportPdfBytes(report);
    const sitePart = toAsciiFileSlug(report.siteNames?.[0] || 'budowy');
    const monthPart = toAsciiFileSlug(report.monthKey || report.generatedAtIso.slice(0, 7));
    const fileName = `Raport_PESAM_${sitePart}_${monthPart}.pdf`;

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  } catch (err) {
    console.error('[API /api/fintable/os/report-agent/pdf POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się wygenerować pliku PDF raportu.' },
      { status: 500 }
    );
  }
}
