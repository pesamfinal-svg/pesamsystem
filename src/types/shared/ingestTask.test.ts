import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendIngestTaskAttempt,
  hasStagedCloudFiles,
  isIngestTaskFinal,
  shouldEscalateIngestTaskToMessenger,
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
