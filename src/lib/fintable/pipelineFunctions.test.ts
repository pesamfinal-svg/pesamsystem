import assert from 'node:assert/strict';
import test from 'node:test';
import {
  executeSavedPipelineFunction,
  expandBoundingBoxNormalized,
  validateSavedPipelineFunction,
  type SavedPipelineFunction,
} from './pipelineFunctions';

test('expandBoundingBoxNormalized adds adaptive padding and clamps to [0, 1000]', () => {
  const expanded = expandBoundingBoxNormalized([100, 100, 200, 300], 0.2);
  assert.deepEqual(expanded, [80, 60, 220, 340]);

  const clamped = expandBoundingBoxNormalized([10, 5, 995, 990], 0.3);
  assert.equal(clamped[0], 0);
  assert.equal(clamped[1], 0);
  assert.equal(clamped[2], 1000);
  assert.equal(clamped[3], 1000);
});

test('validateSavedPipelineFunction accepts safe tools and rejects invalid tools / padding', () => {
  const badTool = validateSavedPipelineFunction({
    name: 'Zły',
    steps: [{ stepId: 's1', tool: 'EVAL_JS', params: {} }],
  });
  assert.equal(badTool.ok, false);

  const badPad = validateSavedPipelineFunction({
    name: 'Za duży margines',
    steps: [{ stepId: 's1', tool: 'CROP_REGION_ADAPTIVE', params: { paddingFrac: 0.9 } }],
  });
  assert.equal(badPad.ok, false);

  const tooMany = validateSavedPipelineFunction({
    name: 'Za dużo kroków',
    steps: Array.from({ length: 9 }, (_, i) => ({
      stepId: `s${i}`,
      tool: 'EXTRACT_SIGNATURE_SVG',
      params: {},
    })),
  });
  assert.equal(tooMany.ok, false);

  const ok = validateSavedPipelineFunction({
    name: 'Podpis WZ z marginesem',
    domain: 'COMPOSITE',
    steps: [
      { stepId: 's1', tool: 'CROP_REGION_ADAPTIVE', params: { paddingFrac: 0.18 } },
      { stepId: 's2', tool: 'CALL_SAVED_FUNCTION', params: { functionId: 'fn_child' } },
    ],
  });
  assert.equal(ok.ok, true);
});

test('executeSavedPipelineFunction runs CALL_SAVED_FUNCTION, detects cycles, and recommends fallback on empty ink', () => {
  const child: SavedPipelineFunction = {
    id: 'fn_child',
    name: 'Wytnij podpis',
    summary: 'Adaptacyjny wycinek podpisu',
    domain: 'LOUPE_VISUAL',
    commandTriggers: ['podpis'],
    steps: [
      {
        stepId: 'crop',
        tool: 'CROP_REGION_ADAPTIVE',
        params: { paddingFrac: 0.2, regions: [{ label: 'Odebrał', bbox: [700, 600, 900, 900] }] },
      },
      {
        stepId: 'ink',
        tool: 'EXTRACT_SIGNATURE_SVG',
        params: { minInkPixels: 50 },
      },
    ],
    runCount: 0,
    createdAtIso: '2026-12-19T12:00:00.000Z',
  };

  const parent: SavedPipelineFunction = {
    id: 'fn_parent',
    name: 'Sprawdź podpis odbioru',
    summary: 'Wywołuje fn_child',
    domain: 'COMPOSITE',
    commandTriggers: [],
    steps: [{ stepId: 'call', tool: 'CALL_SAVED_FUNCTION', params: { functionId: 'fn_child' } }],
    runCount: 0,
    createdAtIso: '2026-12-19T12:00:00.000Z',
  };

  const registry = { fn_child: child, fn_parent: parent };

  const okTrace = executeSavedPipelineFunction(parent, { inkPixels: 180 }, registry);
  assert.ok(okTrace.expandedRegions);
  assert.equal(okTrace.expandedRegions[0].bbox[0], 660);
  assert.equal(okTrace.fallbackRecommended, undefined);

  const emptyInkTrace = executeSavedPipelineFunction(parent, { inkPixels: 10 }, registry);
  assert.equal(emptyInkTrace.fallbackRecommended, 'VISION_RESCAN');

  // Cycle protection
  const cycleA: SavedPipelineFunction = {
    id: 'cyc_a',
    name: 'A',
    summary: 'A',
    domain: 'COMPOSITE',
    commandTriggers: [],
    steps: [{ stepId: 'c1', tool: 'CALL_SAVED_FUNCTION', params: { functionId: 'cyc_b' } }],
    runCount: 0,
    createdAtIso: '2026-12-19T12:00:00.000Z',
  };
  const cycleB: SavedPipelineFunction = {
    id: 'cyc_b',
    name: 'B',
    summary: 'B',
    domain: 'COMPOSITE',
    commandTriggers: [],
    steps: [{ stepId: 'c2', tool: 'CALL_SAVED_FUNCTION', params: { functionId: 'cyc_a' } }],
    runCount: 0,
    createdAtIso: '2026-12-19T12:00:00.000Z',
  };
  const cycTrace = executeSavedPipelineFunction(cycleA, {}, { cyc_a: cycleA, cyc_b: cycleB });
  assert.equal(cycTrace.stepsExecuted.some((s) => s.status === 'ERROR'), true);
});
