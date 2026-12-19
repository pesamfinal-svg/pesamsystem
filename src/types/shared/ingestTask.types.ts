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
