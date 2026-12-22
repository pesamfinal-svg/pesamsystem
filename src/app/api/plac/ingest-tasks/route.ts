// src/app/api/plac/ingest-tasks/route.ts
//
// Lekki rejestr zadań wgrywania (`ingest_tasks/{taskId}`) dla Androida (`pesamplac`), PWA i Web Biura.
// - GET: lista zadań + historia prób + liczniki wgrań
// - POST: rejestracja `taskId` PRZED startem ciężkiego uploadu zdjęcia / OCR
// - PATCH: dopisanie nieudanej próby / błędu lub anulowanie zgłoszenia przez Biuro

import { NextResponse } from 'next/server';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  cancelIngestTask,
  listIngestTasksWithStats,
  markIngestTaskAttemptError,
  markIngestTaskCompleted,
  registerIngestTask,
  sanitizeTaskId,
} from '@/lib/shared/ingest-tasks-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const limit = Number(searchParams.get('limit') || 120) || 120;
    const staleMinutes = Number(searchParams.get('staleMinutes') || 15) || 15;
    const onlyEscalated = searchParams.get('onlyEscalated') === '1';

    const { tasks, stats } = await listIngestTasksWithStats({
      limit,
      staleMinutes,
      onlyEscalated,
    });

    return NextResponse.json({ success: true, tasks, stats }, { headers: NO_STORE });
  } catch (error) {
    console.error('[GET /api/plac/ingest-tasks] Error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Błąd pobierania zadań.' },
      { status: 500, headers: NO_STORE }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      taskId?: string;
      source?: string;
      mode?: string;
      submittedByUid?: string;
      submittedByName?: string;
      siteId?: string | null;
      siteName?: string | null;
      eventDate?: string | null;
      wzRef?: string | null;
      vendorHint?: string | null;
      driverSubmissionMode?: string | null;
      driverNoteComment?: string | null;
      pageCount?: number;
      fileNames?: string[];
      capturedAtIso?: string;
      trigger?: string;
      deviceManufacturer?: string | null;
      deviceModel?: string | null;
      osVersion?: string | null;
      appVersion?: string | null;
      networkType?: string | null;
    };

    const taskId = sanitizeTaskId(body.taskId || '');
    if (!taskId) {
      return NextResponse.json(
        { success: false, error: 'Wymagane pole taskId.' },
        { status: 400, headers: NO_STORE }
      );
    }

    const task = await registerIngestTask({
      taskId,
      source: body.source,
      mode: body.mode,
      submittedByUid: body.submittedByUid || auth.actor.uid || null,
      submittedByName: body.submittedByName || auth.actor.email || 'Użytkownik',
      siteId: body.siteId ?? null,
      siteName: body.siteName ?? null,
      eventDate: body.eventDate ?? null,
      wzRef: body.wzRef ?? null,
      vendorHint: body.vendorHint ?? null,
      driverSubmissionMode: body.driverSubmissionMode ?? null,
      driverNoteComment: body.driverNoteComment ?? null,
      pageCount: body.pageCount,
      fileNames: body.fileNames,
      capturedAtIso: body.capturedAtIso,
      trigger: body.trigger,
      deviceManufacturer: body.deviceManufacturer ?? null,
      deviceModel: body.deviceModel ?? null,
      osVersion: body.osVersion ?? null,
      appVersion: body.appVersion ?? null,
      networkType: body.networkType ?? null,
    });

    return NextResponse.json({ success: true, task }, { headers: NO_STORE });
  } catch (error) {
    console.error('[POST /api/plac/ingest-tasks] Error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Błąd rejestracji zadania.' },
      { status: 500, headers: NO_STORE }
    );
  }
}

export async function PATCH(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      taskId?: string;
      status?: 'COMPLETED' | 'NEEDS_BIURO_REVIEW' | 'RETRYING' | 'FAILED' | 'CANCELLED';
      trigger?: string;
      stage?: string;
      errorMessage?: string;
      httpStatus?: number;
      durationMs?: number;
      attempts?: number;
      reason?: string;
      resultDocumentId?: string | null;
      extractedDocNumber?: string | null;
      contractorName?: string | null;
      totalGross?: number | null;
    };

    const taskId = sanitizeTaskId(body.taskId || '');
    if (!taskId) {
      return NextResponse.json(
        { success: false, error: 'Wymagane pole taskId.' },
        { status: 400, headers: NO_STORE }
      );
    }

    if (body.status === 'COMPLETED' || body.status === 'NEEDS_BIURO_REVIEW') {
      const task = await markIngestTaskCompleted(taskId, {
        status: body.status,
        trigger: body.trigger || 'INITIAL_CAPTURE',
        resultDocumentId: body.resultDocumentId ?? null,
        extractedDocNumber: body.extractedDocNumber ?? null,
        contractorName: body.contractorName ?? null,
        totalGross: body.totalGross ?? null,
        durationMs: body.durationMs,
      });
      return NextResponse.json({ success: true, task }, { headers: NO_STORE });
    }

    if (body.status === 'CANCELLED') {
      const actorName = auth.actor.email || auth.actor.uid || 'Biuro';
      const task = await cancelIngestTask(taskId, actorName, body.reason || body.errorMessage);
      if (!task) {
        return NextResponse.json(
          { success: false, error: 'Nie znaleziono zadania.' },
          { status: 404, headers: NO_STORE }
        );
      }
      return NextResponse.json({ success: true, task }, { headers: NO_STORE });
    }

    const task = await markIngestTaskAttemptError(taskId, {
      status: body.status === 'FAILED' ? 'FAILED' : 'RETRYING',
      trigger: body.trigger,
      stage: body.stage,
      errorMessage: body.errorMessage || 'Błąd przesyłania pliku',
      httpStatus: body.httpStatus,
      durationMs: body.durationMs,
      attempts: body.attempts,
    });

    return NextResponse.json({ success: true, task }, { headers: NO_STORE });
  } catch (error) {
    console.error('[PATCH /api/plac/ingest-tasks] Error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Błąd aktualizacji zadania.' },
      { status: 500, headers: NO_STORE }
    );
  }
}
