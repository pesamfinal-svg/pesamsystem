import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendIngestTaskAttempt,
  computeIngestTelemetryBreakdown,
  hasStagedCloudFiles,
  isIngestTaskFinal,
  shouldEscalateIngestTaskToMessenger,
  type IngestTaskRecord,
} from './ingestTask.types';

test('appendIngestTaskAttempt auto-increments attemptNo and caps history at 50 entries', () => {
  let history = appendIngestTaskAttempt([], {
    atIso: '2026-12-19T10:00:00.000Z',
    trigger: 'INITIAL_CAPTURE',
    stage: 'REGISTER',
    outcome: 'SUCCESS',
  });
  assert.equal(history.length, 1);
  assert.equal(history[0].attemptNo, 1);

  for (let i = 0; i < 55; i++) {
    history = appendIngestTaskAttempt(history, {
      atIso: `2026-12-19T10:${String(i % 60).padStart(2, '0')}:00.000Z`,
      trigger: 'AUTO_BACKGROUND_RETRY',
      stage: 'UPLOAD_FILE',
      outcome: 'ERROR',
      errorMessage: `Err ${i}`,
    });
  }

  assert.equal(history.length, 50);
  assert.equal(history[history.length - 1].attemptNo, 56);
});

test('isIngestTaskFinal identifies terminal statuses accurately', () => {
  assert.equal(isIngestTaskFinal('COMPLETED'), true);
  assert.equal(isIngestTaskFinal('NEEDS_BIURO_REVIEW'), true);
  assert.equal(isIngestTaskFinal('CANCELLED'), true);
  assert.equal(isIngestTaskFinal('REGISTERED'), false);
  assert.equal(isIngestTaskFinal('UPLOADING'), false);
  assert.equal(isIngestTaskFinal('PROCESSING'), false);
  assert.equal(isIngestTaskFinal('RETRYING'), false);
  assert.equal(isIngestTaskFinal('FAILED'), false);
});

test('shouldEscalateIngestTaskToMessenger stays silent below 15 min and 3 failed attempts', () => {
  const registeredAtIso = '2026-12-19T12:00:00.000Z';
  const now10Min = Date.parse('2026-12-19T12:10:00.000Z');
  const now15Min = Date.parse('2026-12-19T12:15:00.000Z');

  // < 15 min and < 3 errors => silence
  assert.equal(
    shouldEscalateIngestTaskToMessenger(
      { status: 'RETRYING', failedAttempts: 2, registeredAtIso, capturedAtIso: registeredAtIso },
      now10Min
    ),
    false
  );

  // >= 3 errors => escalate immediately even before 15 min
  assert.equal(
    shouldEscalateIngestTaskToMessenger(
      { status: 'FAILED', failedAttempts: 3, registeredAtIso, capturedAtIso: registeredAtIso },
      now10Min
    ),
    true
  );

  // >= 15 min => escalate even with 0 recorded errors
  assert.equal(
    shouldEscalateIngestTaskToMessenger(
      { status: 'REGISTERED', failedAttempts: 0, registeredAtIso, capturedAtIso: registeredAtIso },
      now15Min
    ),
    true
  );

  // Terminal statuses NEVER escalate
  assert.equal(
    shouldEscalateIngestTaskToMessenger(
      { status: 'COMPLETED', failedAttempts: 5, registeredAtIso, capturedAtIso: registeredAtIso },
      now15Min + 3600_000
    ),
    false
  );
  assert.equal(
    shouldEscalateIngestTaskToMessenger(
      { status: 'NEEDS_BIURO_REVIEW', failedAttempts: 4, registeredAtIso, capturedAtIso: registeredAtIso },
      now15Min + 3600_000
    ),
    false
  );
  assert.equal(
    shouldEscalateIngestTaskToMessenger(
      { status: 'CANCELLED', failedAttempts: 4, registeredAtIso, capturedAtIso: registeredAtIso },
      now15Min + 3600_000
    ),
    false
  );
});

test('hasStagedCloudFiles distinguishes cloud-staged vs phone-only tasks', () => {
  assert.equal(hasStagedCloudFiles({ stagedFiles: undefined }), false);
  assert.equal(hasStagedCloudFiles({ stagedFiles: [] }), false);
  assert.equal(
    hasStagedCloudFiles({
      stagedFiles: [
        {
          storagePath: 'biuro_originals/2026-12/WZ_1.jpg',
          fileName: 'WZ_1.jpg',
          mimeType: 'image/jpeg',
        },
      ],
    }),
    true
  );
});

function makeTask(partial: Partial<IngestTaskRecord>): IngestTaskRecord {
  return {
    taskId: partial.taskId ?? 't1',
    source: partial.source ?? 'ANDROID_APP',
    mode: partial.mode ?? 'WZ',
    status: partial.status ?? 'COMPLETED',
    submittedByUid: partial.submittedByUid ?? 'uid-1',
    submittedByName: partial.submittedByName ?? 'Jan Kowalski',
    pageCount: 1,
    fileNames: ['scan.jpg'],
    capturedAtIso: '2026-12-19T10:00:00.000Z',
    registeredAtIso: '2026-12-19T10:00:00.000Z',
    updatedAtIso: '2026-12-19T10:01:00.000Z',
    attempts: partial.attempts ?? 1,
    failedAttempts: partial.failedAttempts ?? 0,
    attemptHistory: [],
    ...partial,
  };
}

test('computeIngestTelemetryBreakdown groups by user and device manufacturer/model accurately', () => {
  const tasks: IngestTaskRecord[] = [
    makeTask({
      taskId: 't1',
      submittedByUid: 'u-jan',
      submittedByName: 'Jan Kierowca',
      deviceManufacturer: 'motorola',
      deviceModel: 'moto g84 5G',
      osVersion: 'Android 14',
      status: 'COMPLETED',
      attempts: 1,
      failedAttempts: 0,
    }),
    makeTask({
      taskId: 't2',
      submittedByUid: 'u-jan',
      submittedByName: 'Jan Kierowca',
      deviceManufacturer: 'Motorola',
      deviceModel: 'moto g84 5G',
      osVersion: 'Android 14',
      status: 'COMPLETED',
      attempts: 1,
      failedAttempts: 0,
    }),
    makeTask({
      taskId: 't3',
      submittedByUid: 'u-piotr',
      submittedByName: 'Piotr Kierownik',
      deviceManufacturer: 'samsung',
      deviceModel: 'SM-A546B',
      osVersion: 'Android 14',
      status: 'FAILED',
      attempts: 3,
      failedAttempts: 3,
      escalated: true,
    }),
    makeTask({
      taskId: 't4',
      submittedByUid: 'u-piotr',
      submittedByName: 'Piotr Kierownik',
      deviceManufacturer: 'samsung',
      deviceModel: 'SM-A546B',
      status: 'NEEDS_BIURO_REVIEW',
      attempts: 1,
      failedAttempts: 0,
    }),
    makeTask({
      taskId: 't5',
      source: 'BIURO_WEB',
      submittedByUid: 'u-biuro',
      submittedByName: 'Biuro Anna',
      deviceManufacturer: null,
      deviceModel: null,
      status: 'COMPLETED',
      attempts: 1,
      failedAttempts: 0,
    }),
    makeTask({
      taskId: 't6-cancelled',
      submittedByUid: 'u-jan',
      submittedByName: 'Jan Kierowca',
      status: 'CANCELLED',
    }),
  ];

  const breakdown = computeIngestTelemetryBreakdown(tasks);

  assert.equal(breakdown.totalTasks, 5);
  assert.equal(breakdown.androidTasks, 4);
  assert.equal(breakdown.webTasks, 1);
  assert.equal(breakdown.overallFirstTryRatePct, 80); // 4 of 5 succeeded on 1st try

  const jan = breakdown.byUser.find((u) => u.uid === 'u-jan');
  assert.ok(jan);
  assert.equal(jan.total, 2);
  assert.equal(jan.firstTryRatePct, 100);
  assert.equal(jan.primaryDevice, 'Motorola moto g84 5G');

  const piotr = breakdown.byUser.find((u) => u.uid === 'u-piotr');
  assert.ok(piotr);
  assert.equal(piotr.total, 2);
  assert.equal(piotr.firstTryRatePct, 50);
  assert.equal(piotr.failedOrEscalated, 1);
  assert.equal(piotr.needsReview, 1);
  assert.equal(piotr.totalFailedAttempts, 3);

  const moto = breakdown.byDevice.find((d) => d.manufacturer === 'Motorola');
  assert.ok(moto);
  assert.equal(moto.total, 2);
  assert.equal(moto.firstTryRatePct, 100);
  assert.equal(moto.usersCount, 1);

  const samsung = breakdown.byDevice.find((d) => d.manufacturer === 'Samsung');
  assert.ok(samsung);
  assert.equal(samsung.total, 2);
  assert.equal(samsung.firstTryRatePct, 50);
  assert.equal(samsung.failedOrEscalated, 1);

  const web = breakdown.byDevice.find((d) => d.source === 'BIURO_WEB');
  assert.ok(web);
  assert.equal(web.manufacturer, 'Biuro Web');
  assert.equal(web.model, 'Przeglądarka');
});

test('BIURO_WEB / BIURO_UPLOAD finalized statuses are terminal and never escalate', () => {
  const oldIso = '2026-12-19T10:00:00.000Z';
  const laterMs = Date.parse('2026-12-19T14:00:00.000Z');

  for (const status of ['COMPLETED', 'NEEDS_BIURO_REVIEW', 'CANCELLED'] as const) {
    const t = makeTask({
      source: 'BIURO_WEB',
      mode: 'BIURO_UPLOAD',
      status,
      registeredAtIso: oldIso,
      capturedAtIso: oldIso,
      stagedFiles: [],
      failedAttempts: 0,
    });
    assert.equal(isIngestTaskFinal(t.status), true);
    assert.equal(shouldEscalateIngestTaskToMessenger(t, laterMs), false);
    assert.equal(hasStagedCloudFiles(t), false);
  }
});
