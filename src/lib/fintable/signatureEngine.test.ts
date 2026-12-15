import assert from 'node:assert/strict';
import test from 'node:test';
import {
  autoAlignSignaturePoints,
  buildSignatureVectorFromGrayscale,
  fitSimilarity,
  matchReferenceAgainstCandidateVector,
  type GrayscaleImage,
} from './signatureEngine';

function drawSyntheticSignature(
  width: number,
  height: number,
  opts: { scale?: number; angleDeg?: number; dx?: number; dy?: number; addDots?: boolean }
): GrayscaleImage {
  const data = new Uint8Array(width * height).fill(250);
  const scale = opts.scale ?? 1;
  const rad = ((opts.angleDeg ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = width / 2 + (opts.dx ?? 0);
  const cy = height / 2 + (opts.dy ?? 0);

  const paintDisk = (x: number, y: number, r = 2) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const px = ix + dx;
        const py = iy + dy;
        if (px >= 0 && px < width && py >= 0 && py < height) {
          data[py * width + px] = 20;
        }
      }
    }
  };

  // Distinctive handwritten loop + slash curve
  for (let t = 0; t <= 1; t += 0.004) {
    const localX = -45 + 90 * t + 14 * Math.sin(t * Math.PI * 3);
    const localY = -18 * Math.sin(t * Math.PI * 2) + (t > 0.65 ? (t - 0.65) * 70 : 0);
    const rx = (localX * cos - localY * sin) * scale + cx;
    const ry = (localX * sin + localY * cos) * scale + cy;
    paintDisk(rx, ry, 2);
  }

  // Optional tiny dotted line noise (should be stripped by minAreaFrac connected-component filter)
  if (opts.addDots) {
    for (let x = 15; x < width - 15; x += 12) {
      data[Math.floor(height * 0.75) * width + x] = 30;
    }
  }

  return { width, height, data };
}

test('fitSimilarity recovers exact scale, rotation, and translation on complex point sets', () => {
  const src: [number, number][] = [
    [10, 5],
    [40, 10],
    [25, 35],
    [5, 25],
  ];
  const scale = 1.25;
  const rad = (18 * Math.PI) / 180;
  const aRe = scale * Math.cos(rad);
  const aIm = scale * Math.sin(rad);
  const tRe = 12;
  const tIm = -7;
  const dst: [number, number][] = src.map(([x, y]) => [
    aRe * x - aIm * y + tRe,
    aRe * y + aIm * x + tIm,
  ]);

  const fitted = fitSimilarity(src, dst);
  assert.ok(Math.abs(fitted.a.re - aRe) < 1e-6);
  assert.ok(Math.abs(fitted.a.im - aIm) < 1e-6);
  assert.ok(Math.abs(fitted.t.re - tRe) < 1e-6);
  assert.ok(Math.abs(fitted.t.im - tIm) < 1e-6);
});

test('buildSignatureVectorFromGrayscale strips tiny noise dots and produces valid SVG path + points', () => {
  const img = drawSyntheticSignature(180, 100, { addDots: true });
  const vec = buildSignatureVectorFromGrayscale(img, { nPoints: 260 });
  assert.ok(vec.inkPixels > 100);
  assert.ok(vec.svgPath.startsWith('M'));
  assert.ok(vec.svgMarkup.includes('<svg'));
  assert.equal(vec.points.length, 260);
});

test('autoAlign + matchReferenceAgainstCandidateVector achieves high score for rotated/scaled same signature and low score for different signature', () => {
  const refImg = drawSyntheticSignature(180, 100, { scale: 1.0, angleDeg: 0 });
  const sameTransformed = drawSyntheticSignature(210, 120, {
    scale: 1.18,
    angleDeg: 14,
    dx: 12,
    dy: -6,
    addDots: true,
  });

  // Completely different straight cross signature
  const diffData = new Uint8Array(180 * 100).fill(250);
  for (let i = 25; i < 155; i++) {
    for (let t = -2; t <= 2; t++) {
      diffData[(50 + t) * 180 + i] = 20;
    }
  }
  for (let j = 15; j < 85; j++) {
    for (let t = -2; t <= 2; t++) {
      diffData[j * 180 + (90 + t)] = 20;
    }
  }
  const diffImg: GrayscaleImage = { width: 180, height: 100, data: diffData };

  const refVec = buildSignatureVectorFromGrayscale(refImg, { nPoints: 240 });
  const sameVec = buildSignatureVectorFromGrayscale(sameTransformed, { nPoints: 240 });
  const diffVec = buildSignatureVectorFromGrayscale(diffImg, { nPoints: 240 });

  const sameMatch = matchReferenceAgainstCandidateVector(refVec, sameVec);
  const diffMatch = matchReferenceAgainstCandidateVector(refVec, diffVec);

  assert.ok(
    sameMatch.score > 0.72,
    `Expected high score for rotated/scaled same signature, got ${sameMatch.score}`
  );
  assert.ok(
    Math.abs(sameMatch.angleDeg - 14) < 6,
    `Expected recovered angle near 14°, got ${sameMatch.angleDeg}`
  );
  assert.ok(
    sameMatch.score > diffMatch.score + 0.15,
    `Expected same signature (${sameMatch.score}) to beat different signature (${diffMatch.score})`
  );
  assert.ok(sameMatch.overlaySvg.includes('fill="#dc2626"'));

  const direct = autoAlignSignaturePoints(refVec.points, sameVec.points);
  assert.ok(direct.scale > 1.05 && direct.scale < 1.32);
});
