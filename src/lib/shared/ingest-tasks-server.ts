// src/lib/shared/ingest-tasks-server.ts
//
// Warstwa serwerowa dla kolekcji Firestore `ingest_tasks/{taskId}`.
// Śledzi cykl życia przesyłek z aplikacji Android (`pesamplac`), PWA `/plac/meldunek` oraz Web Biuro,
// bez ingerencji w logikę silników AI/OCR, matematyki ani rozliczeń.

import { adminDb } from '@/lib/firebase/admin';
import { getTodayWarsaw } from '@/lib/shared/date-utils';
import {
  appendIngestTaskAttempt,
  hasStagedCloudFiles,
  isIngestTaskFinal,
  shouldEscalateIngestTaskToMessenger,
  type IngestTaskMode,
  type IngestTaskNetworkType,
  type IngestTaskRecord,
  type IngestTaskSource,
  type IngestTaskStage,
  type IngestTaskStagedFile,
  type IngestTaskStatus,
  type IngestTasksStatsSummary,
  type IngestTaskTrigger,
} from '@/types/shared/ingestTask.types';

export const INGEST_TASKS_COLLECTION = 'ingest_tasks';

export function sanitizeTaskId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned;
}

function normalizeTrigger(raw: unknown): IngestTaskTrigger {
  const val = String(raw || '').toUpperCase();
  if (
    val === 'INITIAL_CAPTURE' ||
    val === 'AUTO_BACKGROUND_RETRY' ||
    val === 'BIURO_REMOTE_PUSH_WAKEUP' ||
    val === 'DRIVER_MANUAL_RETRY' ||
    val === 'BIURO_CLOUD_REPROCESS'
  ) {
    return val;
  }
  return 'INITIAL_CAPTURE';
}

function normalizeStage(raw: unknown): IngestTaskStage {
  const val = String(raw || '').toUpperCase();
  if (val === 'REGISTER' || val === 'UPLOAD_FILE' || val === 'OCR_PIPELINE' || val === 'DB_PERSIST') {
    return val;
  }
  return 'UPLOAD_FILE';
}

function normalizeMode(raw: unknown): IngestTaskMode {
  const val = String(raw || '').toUpperCase();
  if (val === 'WZ' || val === 'WZ_PHOTO') return 'WZ';
  if (val === 'FAKTURA' || val === 'INVOICE_PHOTO' || val === 'FAKTURA_VAT') return 'FAKTURA';
  if (val === 'PARAGON' || val === 'PARAGON_PHOTO' || val === 'PARAGON_VOICE') return 'PARAGON';
  if (val === 'NOTATKA_GLOSOWA' || val === 'KSEF_VOICE' || val === 'WZ_VOICE') return 'NOTATKA_GLOSOWA';
  return 'BIURO_UPLOAD';
}

function normalizeSource(raw: unknown): IngestTaskSource {
  const val = String(raw || '').toUpperCase();
  if (val === 'ANDROID_APP' || val === 'ANDROID') return 'ANDROID_APP';
  if (val === 'PLAC_PWA' || val === 'PWA') return 'PLAC_PWA';
  return 'BIURO_WEB';
}

function normalizeNetworkType(raw: unknown): IngestTaskNetworkType | null {
  const val = String(raw || '').toUpperCase().trim();
  if (val === 'WIFI' || val === 'CELLULAR' || val === 'OFFLINE' || val === 'UNKNOWN') {
    return val;
  }
  return null;
}

function sanitizeShortText(raw: unknown, maxLen: number = 80): string | null {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : null;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export async function getIngestTask(taskId: string): Promise<IngestTaskRecord | null> {
  const safeId = sanitizeTaskId(taskId);
  if (!safeId) return null;
  const snap = await adminDb.collection(INGEST_TASKS_COLLECTION).doc(safeId).get().catch(() => null);
  if (!snap?.exists) return null;
  const data = snap.data() as Partial<IngestTaskRecord>;
  return {
    taskId: safeId,
    source: data.source ?? 'ANDROID_APP',
    mode: data.mode ?? 'WZ',
    status: data.status ?? 'REGISTERED',
    submittedByUid: data.submittedByUid ?? null,
    submittedByName: data.submittedByName ?? 'Kierowca',
    siteId: data.siteId ?? null,
    siteName: data.siteName ?? null,
    eventDate: data.eventDate ?? null,
    wzRef: data.wzRef ?? null,
    vendorHint: data.vendorHint ?? null,
    driverSubmissionMode: data.driverSubmissionMode ?? null,
    driverNoteComment: data.driverNoteComment ?? null,
    pageCount: Number(data.pageCount ?? 0),
    fileNames: Array.isArray(data.fileNames) ? data.fileNames.map(String) : [],
    capturedAtIso: data.capturedAtIso ?? data.registeredAtIso ?? new Date().toISOString(),
    registeredAtIso: data.registeredAtIso ?? new Date().toISOString(),
    updatedAtIso: data.updatedAtIso ?? new Date().toISOString(),
    completedAtIso: data.completedAtIso,
    resolvedAtIso: data.resolvedAtIso,
    attempts: Number(data.attempts ?? 0),
    failedAttempts: Number(data.failedAttempts ?? 0),
    lastError: data.lastError ?? null,
    stagedFiles: Array.isArray(data.stagedFiles) ? data.stagedFiles : [],
    attemptHistory: Array.isArray(data.attemptHistory) ? data.attemptHistory : [],
    resultDocumentId: data.resultDocumentId ?? null,
    resultAuditId: data.resultAuditId ?? null,
    extractedDocNumber: data.extractedDocNumber ?? null,
    contractorName: data.contractorName ?? null,
    totalGross: data.totalGross ?? null,
    lastPushRequestedAtIso: data.lastPushRequestedAtIso,
    lastPushRequestedBy: data.lastPushRequestedBy,
    pushSentCount: Number(data.pushSentCount ?? 0),
    cachedIngestResponse: data.cachedIngestResponse ?? null,
    escalated: shouldEscalateIngestTaskToMessenger({
      status: data.status ?? 'REGISTERED',
      failedAttempts: Number(data.failedAttempts ?? 0),
      registeredAtIso: data.registeredAtIso ?? new Date().toISOString(),
      capturedAtIso: data.capturedAtIso ?? new Date().toISOString(),
    }),
    hasCloudFiles: hasStagedCloudFiles({ stagedFiles: data.stagedFiles }),
    deviceManufacturer: sanitizeShortText(data.deviceManufacturer, 60),
    deviceModel: sanitizeShortText(data.deviceModel, 80),
    osVersion: sanitizeShortText(data.osVersion, 40),
    appVersion: sanitizeShortText(data.appVersion, 40),
    networkType: normalizeNetworkType(data.networkType),
  };
}

export async function registerIngestTask(input: {
  taskId: string;
  source?: string;
  mode?: string;
  submittedByUid?: string | null;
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
}): Promise<IngestTaskRecord> {
  const safeId = sanitizeTaskId(input.taskId);
  const nowIso = new Date().toISOString();
  const ref = adminDb.collection(INGEST_TASKS_COLLECTION).doc(safeId);
  const existing = await getIngestTask(safeId);

  // Nigdy nie cofamy zakończonego zadania w razie opóźnionego duplikatu rejestracji
  if (existing && isIngestTaskFinal(existing.status)) {
    return existing;
  }

  if (existing) {
    const nextHistory = appendIngestTaskAttempt(existing.attemptHistory, {
      atIso: nowIso,
      trigger: normalizeTrigger(input.trigger ?? 'INITIAL_CAPTURE'),
      stage: 'REGISTER',
      outcome: 'SUCCESS',
    });
    await ref.set(
      stripUndefinedDeep({
        updatedAtIso: nowIso,
        siteId: input.siteId ?? existing.siteId,
        siteName: input.siteName ?? existing.siteName,
        pageCount: Math.max(existing.pageCount, Number(input.pageCount ?? 0)),
        fileNames:
          Array.isArray(input.fileNames) && input.fileNames.length > 0
            ? input.fileNames
            : existing.fileNames,
        deviceManufacturer: sanitizeShortText(input.deviceManufacturer, 60) ?? existing.deviceManufacturer ?? null,
        deviceModel: sanitizeShortText(input.deviceModel, 80) ?? existing.deviceModel ?? null,
        osVersion: sanitizeShortText(input.osVersion, 40) ?? existing.osVersion ?? null,
        appVersion: sanitizeShortText(input.appVersion, 40) ?? existing.appVersion ?? null,
        networkType: normalizeNetworkType(input.networkType) ?? existing.networkType ?? null,
        attemptHistory: nextHistory,
      }),
      { merge: true }
    );
    return (await getIngestTask(safeId)) ?? existing;
  }

  const record: IngestTaskRecord = {
    taskId: safeId,
    source: normalizeSource(input.source),
    mode: normalizeMode(input.mode),
    status: 'REGISTERED',
    submittedByUid: input.submittedByUid ?? null,
    submittedByName: (input.submittedByName || 'Kierowca').trim(),
    siteId: input.siteId ?? null,
    siteName: input.siteName ?? null,
    eventDate: input.eventDate ?? getTodayWarsaw(),
    wzRef: input.wzRef ?? null,
    vendorHint: input.vendorHint ?? null,
    driverSubmissionMode: input.driverSubmissionMode ?? null,
    driverNoteComment: input.driverNoteComment ?? null,
    pageCount: Math.max(0, Number(input.pageCount ?? 0)),
    fileNames: Array.isArray(input.fileNames) ? input.fileNames.map(String) : [],
    capturedAtIso: input.capturedAtIso || nowIso,
    registeredAtIso: nowIso,
    updatedAtIso: nowIso,
    attempts: 0,
    failedAttempts: 0,
    lastError: null,
    stagedFiles: [],
    attemptHistory: appendIngestTaskAttempt([], {
      attemptNo: 1,
      atIso: nowIso,
      trigger: normalizeTrigger(input.trigger ?? 'INITIAL_CAPTURE'),
      stage: 'REGISTER',
      outcome: 'SUCCESS',
    }),
    pushSentCount: 0,
    deviceManufacturer: sanitizeShortText(input.deviceManufacturer, 60),
    deviceModel: sanitizeShortText(input.deviceModel, 80),
    osVersion: sanitizeShortText(input.osVersion, 40),
    appVersion: sanitizeShortText(input.appVersion, 40),
    networkType: normalizeNetworkType(input.networkType),
  };

  await ref.set(stripUndefinedDeep(record));
  return {
    ...record,
    escalated: false,
    hasCloudFiles: false,
  };
}

export async function markIngestTaskProcessing(
  taskId: string,
  opts: {
    source?: string;
    mode?: string;
    submittedByUid?: string | null;
    submittedByName?: string;
    siteId?: string | null;
    siteName?: string | null;
    eventDate?: string | null;
    wzRef?: string | null;
    vendorHint?: string | null;
    driverSubmissionMode?: string | null;
    driverNoteComment?: string | null;
    fileNames?: string[];
    pageCount?: number;
    stagedFiles?: IngestTaskStagedFile[];
    trigger?: string;
    stage?: IngestTaskStage;
  }
): Promise<IngestTaskRecord | null> {
  const safeId = sanitizeTaskId(taskId);
  if (!safeId) return null;
  const nowIso = new Date().toISOString();
  const ref = adminDb.collection(INGEST_TASKS_COLLECTION).doc(safeId);
  const existing = await getIngestTask(safeId);

  if (existing && isIngestTaskFinal(existing.status)) {
    return existing;
  }

  const baseHistory = existing?.attemptHistory ?? [];
  const nextHistory = appendIngestTaskAttempt(baseHistory, {
    atIso: nowIso,
    trigger: normalizeTrigger(opts.trigger),
    stage: opts.stage ?? 'OCR_PIPELINE',
    outcome: 'STARTED',
  });

  const mergedStagedFiles =
    Array.isArray(opts.stagedFiles) && opts.stagedFiles.length > 0
      ? opts.stagedFiles
      : existing?.stagedFiles ?? [];

  const updatePayload: Record<string, unknown> = {
    taskId: safeId,
    source: existing?.source ?? normalizeSource(opts.source),
    mode: existing?.mode ?? normalizeMode(opts.mode),
    status: 'PROCESSING' as IngestTaskStatus,
    submittedByUid: opts.submittedByUid ?? existing?.submittedByUid ?? null,
    submittedByName: opts.submittedByName || existing?.submittedByName || 'Kierowca',
    siteId: opts.siteId ?? existing?.siteId ?? null,
    siteName: opts.siteName ?? existing?.siteName ?? null,
    eventDate: opts.eventDate ?? existing?.eventDate ?? getTodayWarsaw(),
    wzRef: opts.wzRef ?? existing?.wzRef ?? null,
    vendorHint: opts.vendorHint ?? existing?.vendorHint ?? null,
    driverSubmissionMode: opts.driverSubmissionMode ?? existing?.driverSubmissionMode ?? null,
    driverNoteComment: opts.driverNoteComment ?? existing?.driverNoteComment ?? null,
    pageCount: Math.max(existing?.pageCount ?? 0, Number(opts.pageCount ?? 0)),
    fileNames:
      Array.isArray(opts.fileNames) && opts.fileNames.length > 0
        ? opts.fileNames
        : existing?.fileNames ?? [],
    capturedAtIso: existing?.capturedAtIso ?? nowIso,
    registeredAtIso: existing?.registeredAtIso ?? nowIso,
    updatedAtIso: nowIso,
    attempts: (existing?.attempts ?? 0) + 1,
    stagedFiles: mergedStagedFiles,
    attemptHistory: nextHistory,
    lastError: null,
  };

  await ref.set(stripUndefinedDeep(updatePayload), { merge: true });
  return getIngestTask(safeId);
}

export async function markIngestTaskCompleted(
  taskId: string,
  opts: {
    status?: 'COMPLETED' | 'NEEDS_BIURO_REVIEW';
    trigger?: string;
    resultDocumentId?: string | null;
    resultAuditId?: string | null;
    extractedDocNumber?: string | null;
    contractorName?: string | null;
    totalGross?: number | null;
    durationMs?: number;
    cachedIngestResponse?: Record<string, unknown> | null;
  }
): Promise<IngestTaskRecord | null> {
  const safeId = sanitizeTaskId(taskId);
  if (!safeId) return null;
  const nowIso = new Date().toISOString();
  const ref = adminDb.collection(INGEST_TASKS_COLLECTION).doc(safeId);
  const existing = await getIngestTask(safeId);

  const nextHistory = appendIngestTaskAttempt(existing?.attemptHistory, {
    atIso: nowIso,
    trigger: normalizeTrigger(opts.trigger),
    stage: 'DB_PERSIST',
    outcome: 'SUCCESS',
    ...(opts.durationMs !== undefined ? { durationMs: opts.durationMs } : {}),
  });

  await ref.set(
    stripUndefinedDeep({
      taskId: safeId,
      status: opts.status ?? 'COMPLETED',
      updatedAtIso: nowIso,
      completedAtIso: nowIso,
      resolvedAtIso: nowIso,
      lastError: null,
      resultDocumentId: opts.resultDocumentId ?? existing?.resultDocumentId ?? null,
      resultAuditId: opts.resultAuditId ?? existing?.resultAuditId ?? null,
      extractedDocNumber: opts.extractedDocNumber ?? existing?.extractedDocNumber ?? null,
      contractorName: opts.contractorName ?? existing?.contractorName ?? null,
      totalGross: opts.totalGross ?? existing?.totalGross ?? null,
      cachedIngestResponse: opts.cachedIngestResponse ?? existing?.cachedIngestResponse ?? null,
      attemptHistory: nextHistory,
    }),
    { merge: true }
  );
  return getIngestTask(safeId);
}

export async function markIngestTaskAttemptError(
  taskId: string,
  opts: {
    status?: 'RETRYING' | 'FAILED';
    trigger?: string;
    stage?: string;
    errorMessage: string;
    httpStatus?: number;
    durationMs?: number;
    attempts?: number;
  }
): Promise<IngestTaskRecord | null> {
  const safeId = sanitizeTaskId(taskId);
  if (!safeId) return null;
  const nowIso = new Date().toISOString();
  const ref = adminDb.collection(INGEST_TASKS_COLLECTION).doc(safeId);
  const existing = await getIngestTask(safeId);

  if (existing && isIngestTaskFinal(existing.status)) {
    return existing;
  }

  const nextFailed = (existing?.failedAttempts ?? 0) + 1;
  const nextAttempts =
    typeof opts.attempts === 'number' && opts.attempts > (existing?.attempts ?? 0)
      ? opts.attempts
      : Math.max((existing?.attempts ?? 0) + 1, nextFailed);

  const nextHistory = appendIngestTaskAttempt(existing?.attemptHistory, {
    atIso: nowIso,
    trigger: normalizeTrigger(opts.trigger ?? 'AUTO_BACKGROUND_RETRY'),
    stage: normalizeStage(opts.stage),
    outcome: 'ERROR',
    errorMessage: String(opts.errorMessage || 'Nieznany błąd').slice(0, 500),
    ...(opts.httpStatus !== undefined ? { httpStatus: opts.httpStatus } : {}),
    ...(opts.durationMs !== undefined ? { durationMs: opts.durationMs } : {}),
  });

  await ref.set(
    stripUndefinedDeep({
      taskId: safeId,
      status: opts.status ?? (nextFailed >= 3 ? 'FAILED' : 'RETRYING'),
      updatedAtIso: nowIso,
      attempts: nextAttempts,
      failedAttempts: nextFailed,
      lastError: String(opts.errorMessage || 'Nieznany błąd').slice(0, 500),
      attemptHistory: nextHistory,
      registeredAtIso: existing?.registeredAtIso ?? nowIso,
      capturedAtIso: existing?.capturedAtIso ?? nowIso,
      source: existing?.source ?? 'ANDROID_APP',
      mode: existing?.mode ?? 'WZ',
      submittedByName: existing?.submittedByName ?? 'Kierowca',
    }),
    { merge: true }
  );
  return getIngestTask(safeId);
}

export async function recordPushRequestOnTask(
  taskId: string,
  requestedByName: string,
  sentCount: number,
  note?: string
): Promise<IngestTaskRecord | null> {
  const safeId = sanitizeTaskId(taskId);
  if (!safeId) return null;
  const nowIso = new Date().toISOString();
  const ref = adminDb.collection(INGEST_TASKS_COLLECTION).doc(safeId);
  const existing = await getIngestTask(safeId);
  if (!existing) return null;

  const nextHistory = appendIngestTaskAttempt(existing.attemptHistory, {
    atIso: nowIso,
    trigger: 'BIURO_REMOTE_PUSH_WAKEUP',
    stage: 'UPLOAD_FILE',
    outcome: sentCount > 0 ? 'STARTED' : 'ERROR',
    ...(note ? { errorMessage: note.slice(0, 400) } : {}),
  });

  await ref.set(
    stripUndefinedDeep({
      updatedAtIso: nowIso,
      lastPushRequestedAtIso: nowIso,
      lastPushRequestedBy: requestedByName,
      pushSentCount: (existing.pushSentCount ?? 0) + (sentCount > 0 ? 1 : 0),
      attemptHistory: nextHistory,
    }),
    { merge: true }
  );
  return getIngestTask(safeId);
}

export async function cancelIngestTask(
  taskId: string,
  actorName: string,
  reason?: string
): Promise<IngestTaskRecord | null> {
  const safeId = sanitizeTaskId(taskId);
  if (!safeId) return null;
  const nowIso = new Date().toISOString();
  const ref = adminDb.collection(INGEST_TASKS_COLLECTION).doc(safeId);
  const existing = await getIngestTask(safeId);
  if (!existing) return null;

  const nextHistory = appendIngestTaskAttempt(existing.attemptHistory, {
    atIso: nowIso,
    trigger: 'BIURO_CLOUD_REPROCESS',
    stage: 'DB_PERSIST',
    outcome: 'ERROR',
    errorMessage: reason ? `Anulowano przez ${actorName}: ${reason}` : `Anulowano przez ${actorName}`,
  });

  await ref.set(
    stripUndefinedDeep({
      status: 'CANCELLED' as IngestTaskStatus,
      updatedAtIso: nowIso,
      resolvedAtIso: nowIso,
      lastError: reason || `Anulowano przez ${actorName}`,
      attemptHistory: nextHistory,
    }),
    { merge: true }
  );
  return getIngestTask(safeId);
}

export async function listIngestTasksWithStats(opts?: {
  limit?: number;
  staleMinutes?: number;
  onlyEscalated?: boolean;
}): Promise<{ tasks: IngestTaskRecord[]; stats: IngestTasksStatsSummary }> {
  const limit = Math.min(200, Math.max(10, opts?.limit ?? 150));
  const staleMinutes = Math.max(1, opts?.staleMinutes ?? 15);
  const nowMs = Date.now();
  const todayKey = getTodayWarsaw();
  const monthKey = todayKey.slice(0, 7);
  const weekCutoffIso = new Date(nowMs - 7 * 86_400_000).toISOString();

  const snap = await adminDb
    .collection(INGEST_TASKS_COLLECTION)
    .orderBy('updatedAtIso', 'desc')
    .limit(limit)
    .get()
    .catch(() => null);

  const stats: IngestTasksStatsSummary = {
    totalToday: 0,
    total7Days: 0,
    totalThisMonth: 0,
    totalAll: 0,
    inProgressCount: 0,
    completedCount: 0,
    needsReviewCount: 0,
    escalatedCount: 0,
    failedCount: 0,
    androidCount: 0,
    webCount: 0,
    byMode: {
      WZ: 0,
      FAKTURA: 0,
      PARAGON: 0,
      NOTATKA_GLOSOWA: 0,
      BIURO_UPLOAD: 0,
    },
  };

  if (!snap) return { tasks: [], stats };

  const allTasks: IngestTaskRecord[] = snap.docs.map((doc) => {
    const data = doc.data() as Partial<IngestTaskRecord>;
    const registeredAtIso = data.registeredAtIso ?? data.updatedAtIso ?? new Date().toISOString();
    const capturedAtIso = data.capturedAtIso ?? registeredAtIso;
    const status = (data.status ?? 'REGISTERED') as IngestTaskStatus;
    const failedAttempts = Number(data.failedAttempts ?? 0);
    const escalated = shouldEscalateIngestTaskToMessenger(
      { status, failedAttempts, registeredAtIso, capturedAtIso },
      nowMs,
      staleMinutes,
      3
    );
    const stagedFiles = Array.isArray(data.stagedFiles) ? data.stagedFiles : [];
    const mode = normalizeMode(data.mode);
    const source = normalizeSource(data.source);

    const task: IngestTaskRecord = {
      taskId: doc.id,
      source,
      mode,
      status,
      submittedByUid: data.submittedByUid ?? null,
      submittedByName: data.submittedByName ?? 'Kierowca',
      siteId: data.siteId ?? null,
      siteName: data.siteName ?? null,
      eventDate: data.eventDate ?? null,
      wzRef: data.wzRef ?? null,
      vendorHint: data.vendorHint ?? null,
      driverSubmissionMode: data.driverSubmissionMode ?? null,
      driverNoteComment: data.driverNoteComment ?? null,
      pageCount: Number(data.pageCount ?? 0),
      fileNames: Array.isArray(data.fileNames) ? data.fileNames.map(String) : [],
      capturedAtIso,
      registeredAtIso,
      updatedAtIso: data.updatedAtIso ?? registeredAtIso,
      completedAtIso: data.completedAtIso,
      resolvedAtIso: data.resolvedAtIso,
      attempts: Number(data.attempts ?? 0),
      failedAttempts,
      lastError: data.lastError ?? null,
      stagedFiles,
      attemptHistory: Array.isArray(data.attemptHistory) ? data.attemptHistory : [],
      resultDocumentId: data.resultDocumentId ?? null,
      resultAuditId: data.resultAuditId ?? null,
      extractedDocNumber: data.extractedDocNumber ?? null,
      contractorName: data.contractorName ?? null,
      totalGross: data.totalGross ?? null,
      lastPushRequestedAtIso: data.lastPushRequestedAtIso,
      lastPushRequestedBy: data.lastPushRequestedBy,
      pushSentCount: Number(data.pushSentCount ?? 0),
      escalated,
      hasCloudFiles: hasStagedCloudFiles({ stagedFiles }),
      deviceManufacturer: sanitizeShortText(data.deviceManufacturer, 60),
      deviceModel: sanitizeShortText(data.deviceModel, 80),
      osVersion: sanitizeShortText(data.osVersion, 40),
      appVersion: sanitizeShortText(data.appVersion, 40),
      networkType: normalizeNetworkType(data.networkType),
    };

    stats.totalAll += 1;
    if (registeredAtIso.slice(0, 10) === todayKey) stats.totalToday += 1;
    if (registeredAtIso >= weekCutoffIso) stats.total7Days += 1;
    if (registeredAtIso.slice(0, 7) === monthKey) stats.totalThisMonth += 1;
    if (source === 'BIURO_WEB') stats.webCount += 1;
    else stats.androidCount += 1;
    stats.byMode[mode] = (stats.byMode[mode] ?? 0) + 1;

    if (status === 'COMPLETED') stats.completedCount += 1;
    else if (status === 'NEEDS_BIURO_REVIEW') stats.needsReviewCount += 1;
    else if (status === 'FAILED') stats.failedCount += 1;
    else if (status !== 'CANCELLED') stats.inProgressCount += 1;
    if (escalated) stats.escalatedCount += 1;

    return task;
  });

  const filtered = opts?.onlyEscalated ? allTasks.filter((t) => t.escalated) : allTasks;
  return { tasks: filtered, stats };
}
