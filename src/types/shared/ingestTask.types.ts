// src/types/shared/ingestTask.types.ts
//
// Wspólny kontrakt rejestru zadań wgrywania dokumentów (Android `pesamplac`, PWA `/plac/meldunek`, Web Biuro).
// Kolekcja Firestore: `ingest_tasks/{taskId}`.

export type IngestTaskStatus =
  | 'REGISTERED'
  | 'UPLOADING'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'NEEDS_BIURO_REVIEW'
  | 'RETRYING'
  | 'FAILED'
  | 'CANCELLED';

export type IngestTaskSource = 'ANDROID_APP' | 'PLAC_PWA' | 'BIURO_WEB';

export type IngestTaskMode =
  | 'WZ'
  | 'FAKTURA'
  | 'PARAGON'
  | 'NOTATKA_GLOSOWA'
  | 'BIURO_UPLOAD';

export type IngestTaskTrigger =
  | 'INITIAL_CAPTURE'
  | 'AUTO_BACKGROUND_RETRY'
  | 'BIURO_REMOTE_PUSH_WAKEUP'
  | 'DRIVER_MANUAL_RETRY'
  | 'BIURO_CLOUD_REPROCESS';

export type IngestTaskStage =
  | 'REGISTER'
  | 'UPLOAD_FILE'
  | 'OCR_PIPELINE'
  | 'DB_PERSIST';

export type IngestTaskNetworkType = 'WIFI' | 'CELLULAR' | 'OFFLINE' | 'UNKNOWN';

export interface IngestTaskAttemptEntry {
  attemptNo: number;
  atIso: string;
  trigger: IngestTaskTrigger;
  stage: IngestTaskStage;
  outcome: 'STARTED' | 'SUCCESS' | 'ERROR';
  errorMessage?: string;
  httpStatus?: number;
  durationMs?: number;
}

export interface IngestTaskStagedFile {
  storagePath: string;
  fileName: string;
  mimeType: string;
}

export interface IngestTaskRecord {
  taskId: string;
  source: IngestTaskSource;
  mode: IngestTaskMode;
  status: IngestTaskStatus;
  submittedByUid?: string | null;
  submittedByName: string;
  siteId?: string | null;
  siteName?: string | null;
  eventDate?: string | null;
  wzRef?: string | null;
  vendorHint?: string | null;
  driverSubmissionMode?: string | null;
  driverNoteComment?: string | null;
  pageCount: number;
  fileNames: string[];
  capturedAtIso: string;
  registeredAtIso: string;
  updatedAtIso: string;
  completedAtIso?: string;
  resolvedAtIso?: string;
  attempts: number;
  failedAttempts: number;
  lastError?: string | null;
  stagedFiles?: IngestTaskStagedFile[];
  attemptHistory: IngestTaskAttemptEntry[];
  resultDocumentId?: string | null;
  resultAuditId?: string | null;
  extractedDocNumber?: string | null;
  contractorName?: string | null;
  totalGross?: number | null;
  lastPushRequestedAtIso?: string;
  lastPushRequestedBy?: string;
  pushSentCount?: number;
  /** Zbuforowana odpowiedź `/api/plac/ingest` do idempotentnego zwrotu przy duplikacie `taskId` */
  cachedIngestResponse?: Record<string, unknown> | null;
  /** Flaga wyliczana serwerowo / pomocniczo: czy przekroczyło próg eskalacji do Messengera */
  escalated?: boolean;
  /** Czy zadanie ma już surowy plik bezpiecznie zapisany w Firebase Storage */
  hasCloudFiles?: boolean;
  /** Telemetria urządzenia nadawcy (Android Build.* lub przeglądarka Web) */
  deviceManufacturer?: string | null;
  deviceModel?: string | null;
  osVersion?: string | null;
  appVersion?: string | null;
  networkType?: IngestTaskNetworkType | null;
}

export interface IngestUserTelemetryRow {
  userKey: string;
  uid: string | null;
  name: string;
  total: number;
  completedCount: number;
  completedFirstTry: number;
  firstTryRatePct: number;
  failedOrEscalated: number;
  needsReview: number;
  totalFailedAttempts: number;
  avgAttempts: number;
  primaryDevice: string;
  sources: IngestTaskSource[];
}

export interface IngestDeviceTelemetryRow {
  deviceKey: string;
  manufacturer: string;
  model: string;
  osVersion: string | null;
  source: IngestTaskSource;
  total: number;
  completedCount: number;
  completedFirstTry: number;
  firstTryRatePct: number;
  failedOrEscalated: number;
  needsReview: number;
  totalFailedAttempts: number;
  avgAttempts: number;
  usersCount: number;
}

export interface IngestTelemetryBreakdown {
  totalTasks: number;
  androidTasks: number;
  webTasks: number;
  overallFirstTryRatePct: number;
  byUser: IngestUserTelemetryRow[];
  byDevice: IngestDeviceTelemetryRow[];
}

export interface IngestTasksStatsSummary {
  totalToday: number;
  total7Days: number;
  totalThisMonth: number;
  totalAll: number;
  inProgressCount: number;
  completedCount: number;
  needsReviewCount: number;
  escalatedCount: number;
  failedCount: number;
  androidCount: number;
  webCount: number;
  byMode: Record<IngestTaskMode, number>;
}

const MAX_ATTEMPT_HISTORY_LENGTH = 50;

/**
 * Dopisuje nowy wpis do chronologicznej historii prób zadania (`attemptHistory`),
 * automatycznie inkrementując `attemptNo` i utrzymując limit ostatnich 50 wpisów.
 */
export function appendIngestTaskAttempt(
  history: IngestTaskAttemptEntry[] | undefined | null,
  entry: Omit<IngestTaskAttemptEntry, 'attemptNo'> & { attemptNo?: number }
): IngestTaskAttemptEntry[] {
  const base = Array.isArray(history) ? history : [];
  const lastNo = base.length > 0 ? base[base.length - 1]?.attemptNo ?? base.length : 0;
  const nextEntry: IngestTaskAttemptEntry = {
    attemptNo: entry.attemptNo && entry.attemptNo > 0 ? entry.attemptNo : lastNo + 1,
    atIso: entry.atIso,
    trigger: entry.trigger,
    stage: entry.stage,
    outcome: entry.outcome,
    ...(entry.errorMessage !== undefined ? { errorMessage: entry.errorMessage } : {}),
    ...(entry.httpStatus !== undefined ? { httpStatus: entry.httpStatus } : {}),
    ...(entry.durationMs !== undefined ? { durationMs: entry.durationMs } : {}),
  };
  const next = [...base, nextEntry];
  if (next.length > MAX_ATTEMPT_HISTORY_LENGTH) {
    return next.slice(next.length - MAX_ATTEMPT_HISTORY_LENGTH);
  }
  return next;
}

/**
 * Czy status zadania jest końcowy (nie wymaga dalszych prób ani alarmu w Messengerze).
 */
export function isIngestTaskFinal(status: IngestTaskStatus): boolean {
  return (
    status === 'COMPLETED' ||
    status === 'NEEDS_BIURO_REVIEW' ||
    status === 'CANCELLED'
  );
}

/**
 * Czy zadanie powinno trafić jako eskalacja do Messengera Biura (`/dashboard/akceptacje`).
 * Domyślnie: cisza przez pierwsze 15 min i poniżej 3 nieudanych prób (ochrona przed spamem w dziurach zasięgowych).
 */
export function shouldEscalateIngestTaskToMessenger(
  task: Pick<IngestTaskRecord, 'status' | 'failedAttempts' | 'registeredAtIso' | 'capturedAtIso'>,
  nowMs: number = Date.now(),
  staleMinutes: number = 15,
  minFailedAttempts: number = 3
): boolean {
  if (isIngestTaskFinal(task.status)) return false;
  if ((task.failedAttempts ?? 0) >= minFailedAttempts) return true;
  const refIso = task.registeredAtIso || task.capturedAtIso;
  const refMs = Date.parse(refIso);
  if (!Number.isFinite(refMs)) return false;
  return nowMs - refMs >= staleMinutes * 60_000;
}

/**
 * Czy surowy plik zadania został już bezpiecznie zapisany w Firebase Storage (Storage-First).
 */
export function hasStagedCloudFiles(
  task: Pick<IngestTaskRecord, 'stagedFiles'>
): boolean {
  return Array.isArray(task.stagedFiles) && task.stagedFiles.length > 0;
}

function formatDeviceBrand(raw: string | null | undefined, source: IngestTaskSource): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return source === 'BIURO_WEB' ? 'Biuro Web' : 'Android (brak danych)';
  }
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function formatDeviceModel(raw: string | null | undefined, source: IngestTaskSource): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return source === 'BIURO_WEB' ? 'Przeglądarka' : 'Starsza wersja aplikacji';
  }
  return trimmed;
}

/**
 * Czysta agregacja (0 zł AI) skuteczności wgrywania wg użytkowników (kierowców/kierowników/biura)
 * oraz wg marek i modeli urządzeń (np. Motorola vs Samsung vs Web).
 */
export function computeIngestTelemetryBreakdown(
  tasks: IngestTaskRecord[]
): IngestTelemetryBreakdown {
  const validTasks = (Array.isArray(tasks) ? tasks : []).filter((t) => t.status !== 'CANCELLED');

  let androidTasks = 0;
  let webTasks = 0;
  let overallFirstTry = 0;

  interface UserAcc {
    userKey: string;
    uid: string | null;
    name: string;
    total: number;
    completedCount: number;
    completedFirstTry: number;
    failedOrEscalated: number;
    needsReview: number;
    totalFailedAttempts: number;
    sumAttempts: number;
    deviceCounts: Map<string, number>;
    sources: Set<IngestTaskSource>;
  }

  interface DeviceAcc {
    deviceKey: string;
    manufacturer: string;
    model: string;
    osVersion: string | null;
    source: IngestTaskSource;
    total: number;
    completedCount: number;
    completedFirstTry: number;
    failedOrEscalated: number;
    needsReview: number;
    totalFailedAttempts: number;
    sumAttempts: number;
    users: Set<string>;
  }

  const userMap = new Map<string, UserAcc>();
  const deviceMap = new Map<string, DeviceAcc>();

  for (const task of validTasks) {
    if (task.source === 'BIURO_WEB') webTasks += 1;
    else androidTasks += 1;

    const isCompleted = task.status === 'COMPLETED' || task.status === 'NEEDS_BIURO_REVIEW';
    const failedAttempts = Number(task.failedAttempts ?? 0);
    const attempts = Number(task.attempts ?? 0);
    const isFirstTry = isCompleted && failedAttempts === 0 && attempts <= 1;
    const isFailedOrEscalated = Boolean(task.escalated || task.status === 'FAILED');
    const isNeedsReview = task.status === 'NEEDS_BIURO_REVIEW';

    if (isFirstTry) overallFirstTry += 1;

    const manufacturer = formatDeviceBrand(task.deviceManufacturer, task.source);
    const model = formatDeviceModel(task.deviceModel, task.source);
    const deviceDisplay =
      manufacturer.toLowerCase() === model.toLowerCase()
        ? manufacturer
        : `${manufacturer} ${model}`;

    const userUid = task.submittedByUid?.trim() || null;
    const userName = (task.submittedByName || 'Nieznany użytkownik').trim();
    const userKey = userUid ? `uid:${userUid}` : `name:${userName.toLowerCase()}`;

    let uAcc = userMap.get(userKey);
    if (!uAcc) {
      uAcc = {
        userKey,
        uid: userUid,
        name: userName,
        total: 0,
        completedCount: 0,
        completedFirstTry: 0,
        failedOrEscalated: 0,
        needsReview: 0,
        totalFailedAttempts: 0,
        sumAttempts: 0,
        deviceCounts: new Map<string, number>(),
        sources: new Set<IngestTaskSource>(),
      };
      userMap.set(userKey, uAcc);
    }
    uAcc.total += 1;
    if (isCompleted) uAcc.completedCount += 1;
    if (isFirstTry) uAcc.completedFirstTry += 1;
    if (isFailedOrEscalated) uAcc.failedOrEscalated += 1;
    if (isNeedsReview) uAcc.needsReview += 1;
    uAcc.totalFailedAttempts += failedAttempts;
    uAcc.sumAttempts += attempts;
    uAcc.sources.add(task.source);
    uAcc.deviceCounts.set(deviceDisplay, (uAcc.deviceCounts.get(deviceDisplay) ?? 0) + 1);

    const deviceKey = `${task.source}::${manufacturer.toLowerCase()}::${model.toLowerCase()}`;
    let dAcc = deviceMap.get(deviceKey);
    if (!dAcc) {
      dAcc = {
        deviceKey,
        manufacturer,
        model,
        osVersion: task.osVersion?.trim() || null,
        source: task.source,
        total: 0,
        completedCount: 0,
        completedFirstTry: 0,
        failedOrEscalated: 0,
        needsReview: 0,
        totalFailedAttempts: 0,
        sumAttempts: 0,
        users: new Set<string>(),
      };
      deviceMap.set(deviceKey, dAcc);
    }
    if (!dAcc.osVersion && task.osVersion?.trim()) {
      dAcc.osVersion = task.osVersion.trim();
    }
    dAcc.total += 1;
    if (isCompleted) dAcc.completedCount += 1;
    if (isFirstTry) dAcc.completedFirstTry += 1;
    if (isFailedOrEscalated) dAcc.failedOrEscalated += 1;
    if (isNeedsReview) dAcc.needsReview += 1;
    dAcc.totalFailedAttempts += failedAttempts;
    dAcc.sumAttempts += attempts;
    dAcc.users.add(userKey);
  }

  const byUser: IngestUserTelemetryRow[] = Array.from(userMap.values())
    .map((u) => {
      let primaryDevice = 'Brak danych';
      let maxDevCount = -1;
      for (const [devName, count] of u.deviceCounts.entries()) {
        if (count > maxDevCount) {
          maxDevCount = count;
          primaryDevice = devName;
        }
      }
      return {
        userKey: u.userKey,
        uid: u.uid,
        name: u.name,
        total: u.total,
        completedCount: u.completedCount,
        completedFirstTry: u.completedFirstTry,
        firstTryRatePct: u.total > 0 ? Math.round((u.completedFirstTry / u.total) * 100) : 0,
        failedOrEscalated: u.failedOrEscalated,
        needsReview: u.needsReview,
        totalFailedAttempts: u.totalFailedAttempts,
        avgAttempts: u.total > 0 ? Math.round((u.sumAttempts / u.total) * 10) / 10 : 0,
        primaryDevice,
        sources: Array.from(u.sources),
      };
    })
    .sort((a, b) => b.total - a.total || b.failedOrEscalated - a.failedOrEscalated);

  const byDevice: IngestDeviceTelemetryRow[] = Array.from(deviceMap.values())
    .map((d) => ({
      deviceKey: d.deviceKey,
      manufacturer: d.manufacturer,
      model: d.model,
      osVersion: d.osVersion,
      source: d.source,
      total: d.total,
      completedCount: d.completedCount,
      completedFirstTry: d.completedFirstTry,
      firstTryRatePct: d.total > 0 ? Math.round((d.completedFirstTry / d.total) * 100) : 0,
      failedOrEscalated: d.failedOrEscalated,
      needsReview: d.needsReview,
      totalFailedAttempts: d.totalFailedAttempts,
      avgAttempts: d.total > 0 ? Math.round((d.sumAttempts / d.total) * 10) / 10 : 0,
      usersCount: d.users.size,
    }))
    .sort((a, b) => b.total - a.total || b.firstTryRatePct - a.firstTryRatePct);

  return {
    totalTasks: validTasks.length,
    androidTasks,
    webTasks,
    overallFirstTryRatePct:
      validTasks.length > 0 ? Math.round((overallFirstTry / validTasks.length) * 100) : 0,
    byUser,
    byDevice,
  };
}
