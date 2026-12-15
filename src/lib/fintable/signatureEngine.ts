/**
 * Pure TypeScript port of signature_tool.py (0 PLN AI, runs natively in browser & Node):
 *  1) Grayscale + 3x3 Gaussian blur + Otsu binarization (BINARY_INV)
 *  2) 8-connected component filtering (minAreaFrac removes dotted signature lines & dust)
 *     + optional top printed-label trim + 3x3 morphological closing
 *  3) Mask -> Vector SVG path (contour tracing + Ramer-Douglas-Peucker simplification)
 *  4) Deterministic point cloud sampling (complex x + iy)
 *  5) Multi-start similarity alignment (angles -45°..+45° x scales 0.7..1.4) + trimmed ICP
 *     solving closed-form z' = a*z + t with symmetric Chamfer distance
 *  6) Score = exp(-12 * cost / diagSize) + black/red overlay comparison SVG
 */

export interface GrayscaleImage {
  width: number;
  height: number;
  /** Length = width * height, values 0..255 */
  data: Uint8Array;
}

export interface BinaryMask {
  width: number;
  height: number;
  /** Length = width * height, values 0 or 1 */
  data: Uint8Array;
  inkCount: number;
}

export interface BuiltSignatureVector {
  width: number;
  height: number;
  svgPath: string;
  svgMarkup: string;
  points: [number, number][];
  inkPixels: number;
}

export interface ComplexNum {
  re: number;
  im: number;
}

export interface SignatureAlignmentMetrics {
  a: ComplexNum;
  t: ComplexNum;
  scale: number;
  angleDeg: number;
  costPx: number;
  signatureDiagPx: number;
  errorPercent: number;
  score: number;
  overlaySvg: string;
}

export const DEFAULT_N_POINTS = 520;
export const DEFAULT_MIN_AREA_FRAC = 0.0008;

// ---------------------------------------------------------------------------
// 1. Image preprocessing: Gaussian 3x3, Otsu threshold, Connected Components, Closing
// ---------------------------------------------------------------------------

export function rgbaToGrayscale(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): GrayscaleImage {
  const data = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < data.length; i++, p += 4) {
    // Standard ITU-R BT.601 luminance
    data[i] = Math.round(0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]);
  }
  return { width, height, data };
}

export function gaussianBlur3x3(img: GrayscaleImage): GrayscaleImage {
  const { width: w, height: h, data: src } = img;
  const dst = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y + 1 < h ? y + 1 : h - 1;
    const row0 = ym1 * w;
    const row1 = y * w;
    const row2 = yp1 * w;
    for (let x = 0; x < w; x++) {
      const xm1 = x > 0 ? x - 1 : 0;
      const xp1 = x + 1 < w ? x + 1 : w - 1;
      const sum =
        src[row0 + xm1] +
        2 * src[row0 + x] +
        src[row0 + xp1] +
        2 * src[row1 + xm1] +
        4 * src[row1 + x] +
        2 * src[row1 + xp1] +
        src[row2 + xm1] +
        2 * src[row2 + x] +
        src[row2 + xp1];
      dst[row1 + x] = (sum + 8) >> 4;
    }
  }
  return { width: w, height: h, data: dst };
}

export function computeOtsuThreshold(gray: GrayscaleImage): number {
  const hist = new Uint32Array(256);
  const total = gray.data.length;
  for (let i = 0; i < total; i++) {
    hist[gray.data[i]]++;
  }
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const diff = mB - mF;
    const betweenVar = wB * wF * diff * diff;
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      threshold = t;
    }
  }
  return threshold;
}

export function extractInkMask(
  gray: GrayscaleImage,
  options?: {
    minAreaFrac?: number;
    trimTopFraction?: number;
  }
): BinaryMask {
  const minAreaFrac = options?.minAreaFrac ?? DEFAULT_MIN_AREA_FRAC;
  const trimTopFraction = Math.max(0, Math.min(0.45, options?.trimTopFraction ?? 0));

  const blurred = gaussianBlur3x3(gray);
  const w = blurred.width;
  const h = blurred.height;
  const total = w * h;
  const thresh = computeOtsuThreshold(blurred);

  const raw = new Uint8Array(total);
  const startY = Math.floor(h * trimTopFraction);
  for (let y = startY; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      // BINARY_INV: dark ink pixels become 1
      if (blurred.data[row + x] <= thresh) {
        raw[row + x] = 1;
      }
    }
  }

  // 8-connectivity connected components to strip dots (".......") & dust
  const labels = new Int32Array(total);
  const areas: number[] = [0];
  const queue = new Int32Array(total);
  let nextLabel = 1;

  for (let idx = 0; idx < total; idx++) {
    if (raw[idx] === 0 || labels[idx] !== 0) continue;
    const lbl = nextLabel++;
    let head = 0;
    let tail = 0;
    queue[tail++] = idx;
    labels[idx] = lbl;

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % w;
      const cy = (cur - cx) / w;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= h) continue;
        const nrow = ny * w;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          if (nx < 0 || nx >= w) continue;
          const nidx = nrow + nx;
          if (raw[nidx] === 1 && labels[nidx] === 0) {
            labels[nidx] = lbl;
            queue[tail++] = nidx;
          }
        }
      }
    }
    areas[lbl] = tail;
  }

  const minArea = Math.max(8, Math.floor(minAreaFrac * total));
  const clean = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const lbl = labels[i];
    if (lbl > 0 && areas[lbl] >= minArea) {
      clean[i] = 1;
    }
  }

  // 3x3 morphological closing (dilate -> erode) to bridge micro-gaps in ink strokes
  const dilated = new Uint8Array(total);
  for (let y = 0; y < h; y++) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y + 1 < h ? y + 1 : h - 1;
    for (let x = 0; x < w; x++) {
      const xm1 = x > 0 ? x - 1 : 0;
      const xp1 = x + 1 < w ? x + 1 : w - 1;
      let hit = 0;
      outer: for (let ny = ym1; ny <= yp1; ny++) {
        const nrow = ny * w;
        for (let nx = xm1; nx <= xp1; nx++) {
          if (clean[nrow + nx] === 1) {
            hit = 1;
            break outer;
          }
        }
      }
      dilated[y * w + x] = hit;
    }
  }

  const closed = new Uint8Array(total);
  let inkCount = 0;
  for (let y = 0; y < h; y++) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y + 1 < h ? y + 1 : h - 1;
    for (let x = 0; x < w; x++) {
      const xm1 = x > 0 ? x - 1 : 0;
      const xp1 = x + 1 < w ? x + 1 : w - 1;
      let all = 1;
      outer: for (let ny = ym1; ny <= yp1; ny++) {
        const nrow = ny * w;
        for (let nx = xm1; nx <= xp1; nx++) {
          if (dilated[nrow + nx] === 0) {
            all = 0;
            break outer;
          }
        }
      }
      if (all === 1) {
        closed[y * w + x] = 1;
        inkCount++;
      }
    }
  }

  return { width: w, height: h, data: closed, inkCount };
}

// ---------------------------------------------------------------------------
// 2. Binary Mask -> Vector SVG Path (boundary edge loops + RDP simplification)
// ---------------------------------------------------------------------------

function perpDist(pt: [number, number], a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(pt[0] - a[0], pt[1] - a[1]);
  const num = Math.abs(dy * pt[0] - dx * pt[1] + b[0] * a[1] - b[1] * a[0]);
  return num / Math.sqrt(lenSq);
}

function simplifyClosedPolygon(pts: [number, number][], epsilon = 0.85): [number, number][] {
  if (pts.length <= 4) return pts;

  const rdp = (arr: [number, number][], start: number, end: number, out: [number, number][]) => {
    let maxD = 0;
    let maxIdx = start;
    const a = arr[start];
    const b = arr[end];
    for (let i = start + 1; i < end; i++) {
      const d = perpDist(arr[i], a, b);
      if (d > maxD) {
        maxD = d;
        maxIdx = i;
      }
    }
    if (maxD > epsilon && maxIdx !== start) {
      rdp(arr, start, maxIdx, out);
      rdp(arr, maxIdx, end, out);
    } else {
      out.push(a);
    }
  };

  // Split loop at farthest point from pts[0] so closed simplification stays symmetric
  let farIdx = 1;
  let farDist = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > farDist) {
      farDist = d;
      farIdx = i;
    }
  }
  const out1: [number, number][] = [];
  const out2: [number, number][] = [];
  rdp(pts, 0, farIdx, out1);
  const secondHalf = pts.slice(farIdx);
  secondHalf.push(pts[0]);
  rdp(secondHalf, 0, secondHalf.length - 1, out2);
  return [...out1, ...out2];
}

/**
 * Extracts exact directed boundary loops of a binary mask using pixel-crack edge chaining
 * (produces both outer contours and inner holes cleanly for fill-rule="evenodd").
 */
export function maskToSvgPath(mask: BinaryMask, epsilon = 0.85): string {
  const { width: w, height: h, data } = mask;
  if (mask.inkCount === 0) return '';

  const at = (x: number, y: number): number =>
    x >= 0 && x < w && y >= 0 && y < h ? data[y * w + x] : 0;

  // Directed boundary edges around ink pixels (clockwise outer, CCW holes)
  const stride = w + 1;
  const edgeMap = new Map<number, number[]>();
  const addEdge = (x1: number, y1: number, x2: number, y2: number) => {
    const k1 = y1 * stride + x1;
    const k2 = y2 * stride + x2;
    const list = edgeMap.get(k1);
    if (list) list.push(k2);
    else edgeMap.set(k1, [k2]);
  };

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (data[row + x] === 0) continue;
      if (at(x, y - 1) === 0) addEdge(x, y, x + 1, y); // top
      if (at(x + 1, y) === 0) addEdge(x + 1, y, x + 1, y + 1); // right
      if (at(x, y + 1) === 0) addEdge(x + 1, y + 1, x, y + 1); // bottom
      if (at(x - 1, y) === 0) addEdge(x, y + 1, x, y); // left
    }
  }

  const parts: string[] = [];
  const popNext = (key: number): number | undefined => {
    const arr = edgeMap.get(key);
    if (!arr || arr.length === 0) return undefined;
    const next = arr.pop()!;
    if (arr.length === 0) edgeMap.delete(key);
    return next;
  };

  while (edgeMap.size > 0) {
    const startKey = edgeMap.keys().next().value as number;
    const loop: [number, number][] = [];
    let cur = startKey;
    let safety = 0;
    const maxSteps = w * h * 4 + 16;

    while (safety++ < maxSteps) {
      const next = popNext(cur);
      if (next === undefined) break;
      const x = cur % stride;
      const y = (cur - x) / stride;
      loop.push([x, y]);
      cur = next;
      if (cur === startKey) break;
    }

    if (loop.length < 3) continue;

    // Collapse collinear straight segments first
    const corners: [number, number][] = [];
    const n = loop.length;
    for (let i = 0; i < n; i++) {
      const prev = loop[(i - 1 + n) % n];
      const curr = loop[i];
      const nxt = loop[(i + 1) % n];
      const dx1 = curr[0] - prev[0];
      const dy1 = curr[1] - prev[1];
      const dx2 = nxt[0] - curr[0];
      const dy2 = nxt[1] - curr[1];
      if (dx1 * dy2 !== dy1 * dx2) {
        corners.push(curr);
      }
    }

    const simplified = simplifyClosedPolygon(corners.length >= 3 ? corners : loop, epsilon);
    if (simplified.length < 3) continue;

    const coords = simplified.map(([px, py]) => `${px},${py}`).join(' L');
    parts.push(`M${coords} Z`);
  }

  return parts.join(' ');
}

export function buildSvgMarkup(
  width: number,
  height: number,
  svgPath: string,
  fill = '#0f172a'
): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><path d="${svgPath}" fill="${fill}" fill-rule="evenodd"/></svg>`;
}

// ---------------------------------------------------------------------------
// 3. Deterministic Point Sampling
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleMaskPoints(
  mask: BinaryMask,
  n = DEFAULT_N_POINTS,
  seed = 0
): [number, number][] {
  const { width: w, height: h, data } = mask;
  const allX: number[] = [];
  const allY: number[] = [];
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (data[row + x] === 1) {
        allX.push(x);
        allY.push(y);
      }
    }
  }
  const total = allX.length;
  if (total === 0) return [];
  const target = Math.min(n, total);

  if (target === total) {
    return allX.map((x, i) => [x, allY[i]]);
  }

  // Deterministic partial Fisher-Yates
  const rng = mulberry32(seed);
  const indices = new Int32Array(total);
  for (let i = 0; i < total; i++) indices[i] = i;
  const pts: [number, number][] = new Array(target);
  for (let i = 0; i < target; i++) {
    const j = i + Math.floor(rng() * (total - i));
    const chosen = indices[j];
    indices[j] = indices[i];
    pts[i] = [allX[chosen], allY[chosen]];
  }
  return pts;
}

// ---------------------------------------------------------------------------
// 4. Similarity Transform z' = a*z + t + Trimmed ICP + Multi-Start Auto-Align
// ---------------------------------------------------------------------------

export function fitSimilarity(
  src: [number, number][],
  dst: [number, number][]
): { a: ComplexNum; t: ComplexNum } {
  const n = Math.min(src.length, dst.length);
  if (n === 0) return { a: { re: 1, im: 0 }, t: { re: 0, im: 0 } };

  let msRe = 0;
  let msIm = 0;
  let mdRe = 0;
  let mdIm = 0;
  for (let i = 0; i < n; i++) {
    msRe += src[i][0];
    msIm += src[i][1];
    mdRe += dst[i][0];
    mdIm += dst[i][1];
  }
  msRe /= n;
  msIm /= n;
  mdRe /= n;
  mdIm /= n;

  let denom = 0;
  let numRe = 0;
  let numIm = 0;
  for (let i = 0; i < n; i++) {
    const sx = src[i][0] - msRe;
    const sy = src[i][1] - msIm;
    const dx = dst[i][0] - mdRe;
    const dy = dst[i][1] - mdIm;
    denom += sx * sx + sy * sy;
    // conj(s) * d = (sx - i*sy) * (dx + i*dy)
    numRe += sx * dx + sy * dy;
    numIm += sx * dy - sy * dx;
  }

  if (denom < 1e-9) {
    return { a: { re: 1, im: 0 }, t: { re: mdRe - msRe, im: mdIm - msIm } };
  }

  const aRe = numRe / denom;
  const aIm = numIm / denom;
  const tRe = mdRe - (aRe * msRe - aIm * msIm);
  const tIm = mdIm - (aRe * msIm + aIm * msRe);
  return { a: { re: aRe, im: aIm }, t: { re: tRe, im: tIm } };
}

function transformPoints(
  pts: [number, number][],
  a: ComplexNum,
  t: ComplexNum
): [number, number][] {
  const out: [number, number][] = new Array(pts.length);
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i][0];
    const y = pts[i][1];
    out[i] = [a.re * x - a.im * y + t.re, a.re * y + a.im * x + t.im];
  }
  return out;
}

// Fast 2D KD-tree for exact nearest-neighbor queries during ICP
interface KdNode {
  x: number;
  y: number;
  idx: number;
  axis: 0 | 1;
  left: KdNode | null;
  right: KdNode | null;
}

function buildKdTree(pts: [number, number][]): KdNode | null {
  const items = pts.map((p, idx) => ({ x: p[0], y: p[1], idx }));
  const build = (start: number, end: number, depth: number): KdNode | null => {
    if (start >= end) return null;
    const axis = (depth & 1) as 0 | 1;
    const slice = items.slice(start, end);
    slice.sort((u, v) => (axis === 0 ? u.x - v.x : u.y - v.y));
    for (let i = 0; i < slice.length; i++) items[start + i] = slice[i];
    const mid = (start + end) >> 1;
    const node = items[mid];
    return {
      x: node.x,
      y: node.y,
      idx: node.idx,
      axis,
      left: build(start, mid, depth + 1),
      right: build(mid + 1, end, depth + 1),
    };
  };
  return build(0, items.length, 0);
}

function queryKdNearest(
  root: KdNode | null,
  qx: number,
  qy: number
): { idx: number; dist: number } {
  let bestIdx = 0;
  let bestDistSq = Infinity;

  const search = (node: KdNode | null) => {
    if (!node) return;
    const dx = qx - node.x;
    const dy = qy - node.y;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = node.idx;
    }
    const diff = node.axis === 0 ? dx : dy;
    const first = diff <= 0 ? node.left : node.right;
    const second = diff <= 0 ? node.right : node.left;
    search(first);
    if (diff * diff < bestDistSq) {
      search(second);
    }
  };

  search(root);
  return { idx: bestIdx, dist: Math.sqrt(bestDistSq) };
}

function symmetricCost(
  refT: [number, number][],
  cand: [number, number][],
  treeC: KdNode | null
): number {
  let sum1 = 0;
  for (let i = 0; i < refT.length; i++) {
    sum1 += queryKdNearest(treeC, refT[i][0], refT[i][1]).dist;
  }
  const treeR = buildKdTree(refT);
  let sum2 = 0;
  for (let i = 0; i < cand.length; i++) {
    sum2 += queryKdNearest(treeR, cand[i][0], cand[i][1]).dist;
  }
  return 0.5 * (sum1 / Math.max(1, refT.length) + sum2 / Math.max(1, cand.length));
}

function runTrimmedIcp(
  ref: [number, number][],
  cand: [number, number][],
  treeC: KdNode | null,
  initA: ComplexNum,
  initT: ComplexNum,
  iters = 35,
  trim = 0.8
): { a: ComplexNum; t: ComplexNum; cost: number } {
  let a = { ...initA };
  let t = { ...initT };

  for (let iter = 0; iter < iters; iter++) {
    const refT = transformPoints(ref, a, t);
    const treeR = buildKdTree(refT);

    const pairs: { s: [number, number]; d: [number, number]; dist: number }[] = [];
    for (let i = 0; i < ref.length; i++) {
      const q = queryKdNearest(treeC, refT[i][0], refT[i][1]);
      pairs.push({ s: ref[i], d: cand[q.idx], dist: q.dist });
    }
    for (let j = 0; j < cand.length; j++) {
      const q = queryKdNearest(treeR, cand[j][0], cand[j][1]);
      pairs.push({ s: ref[q.idx], d: cand[j], dist: q.dist });
    }

    pairs.sort((u, v) => u.dist - v.dist);
    const keepCount = Math.max(4, Math.floor(pairs.length * trim));
    const srcKeep: [number, number][] = new Array(keepCount);
    const dstKeep: [number, number][] = new Array(keepCount);
    for (let k = 0; k < keepCount; k++) {
      srcKeep[k] = pairs[k].s;
      dstKeep[k] = pairs[k].d;
    }

    const next = fitSimilarity(srcKeep, dstKeep);
    const da = Math.hypot(next.a.re - a.re, next.a.im - a.im);
    const dt = Math.hypot(next.t.re - t.re, next.t.im - t.im);
    a = next.a;
    t = next.t;
    if (da < 1e-5 && dt < 1e-3) break;
  }

  const finalRefT = transformPoints(ref, a, t);
  const cost = symmetricCost(finalRefT, cand, treeC);
  return { a, t, cost };
}

function pointCloudCentroidAndRadius(pts: [number, number][]): {
  cx: number;
  cy: number;
  rmsRadius: number;
  diag: number;
} {
  if (pts.length === 0) return { cx: 0, cy: 0, rmsRadius: 1, diag: 1 };
  let cx = 0;
  let cy = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    cx += x;
    cy += y;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  cx /= pts.length;
  cy /= pts.length;
  let sumSq = 0;
  for (const [x, y] of pts) {
    const dx = x - cx;
    const dy = y - cy;
    sumSq += dx * dx + dy * dy;
  }
  return {
    cx,
    cy,
    rmsRadius: Math.max(1e-6, Math.sqrt(sumSq / pts.length)),
    diag: Math.max(1, Math.hypot(maxX - minX, maxY - minY)),
  };
}

/**
 * Multi-start alignment matching signature_tool.py:
 *  Coarse grid over angles (-maxAngle..+maxAngle, step) x scales (0.7, 0.85, 1.0, 1.15, 1.4),
 *  followed by trimmed ICP on the top 6 candidates.
 */
export function autoAlignSignaturePoints(
  refPoints: [number, number][],
  candPoints: [number, number][],
  options?: { maxAngleDeg?: number; angleStepDeg?: number }
): {
  a: ComplexNum;
  t: ComplexNum;
  costPx: number;
  scale: number;
  angleDeg: number;
  signatureDiagPx: number;
  errorPercent: number;
  score: number;
} {
  const maxAngle = options?.maxAngleDeg ?? 45;
  const angleStep = options?.angleStepDeg ?? 5;

  const refStats = pointCloudCentroidAndRadius(refPoints);
  const candStats = pointCloudCentroidAndRadius(candPoints);
  const baseScale = candStats.rmsRadius / refStats.rmsRadius;

  // Use subsampled clouds for ultra-fast coarse grid screening, full clouds for ICP refinement
  const coarseRef =
    refPoints.length > 160
      ? refPoints.filter((_, idx) => idx % Math.ceil(refPoints.length / 160) === 0)
      : refPoints;
  const coarseCand =
    candPoints.length > 160
      ? candPoints.filter((_, idx) => idx % Math.ceil(candPoints.length / 160) === 0)
      : candPoints;
  const coarseTreeC = buildKdTree(coarseCand);

  const starts: { cost: number; a: ComplexNum; t: ComplexNum }[] = [];
  const scaleFactors = [0.7, 0.85, 1.0, 1.15, 1.4];

  for (let deg = -maxAngle; deg <= maxAngle; deg += angleStep) {
    const rad = (deg * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    for (const f of scaleFactors) {
      const s = baseScale * f;
      const a: ComplexNum = { re: s * cosA, im: s * sinA };
      const t: ComplexNum = {
        re: candStats.cx - (a.re * refStats.cx - a.im * refStats.cy),
        im: candStats.cy - (a.re * refStats.cy + a.im * refStats.cx),
      };
      const cost = symmetricCost(transformPoints(coarseRef, a, t), coarseCand, coarseTreeC);
      starts.push({ cost, a, t });
    }
  }

  starts.sort((u, v) => u.cost - v.cost);
  const fullTreeC = buildKdTree(candPoints);

  let best: { a: ComplexNum; t: ComplexNum; cost: number } | null = null;
  for (let i = 0; i < Math.min(6, starts.length); i++) {
    const res = runTrimmedIcp(refPoints, candPoints, fullTreeC, starts[i].a, starts[i].t);
    if (!best || res.cost < best.cost) {
      best = res;
    }
  }

  const final = best ?? { a: { re: 1, im: 0 }, t: { re: 0, im: 0 }, cost: candStats.diag };
  const scale = Math.hypot(final.a.re, final.a.im);
  const angleDeg = (Math.atan2(final.a.im, final.a.re) * 180) / Math.PI;
  const score = Math.exp((-12.0 * final.cost) / candStats.diag);
  const errorPercent = (100 * final.cost) / candStats.diag;

  return {
    a: final.a,
    t: final.t,
    costPx: final.cost,
    scale,
    angleDeg,
    signatureDiagPx: candStats.diag,
    errorPercent,
    score: Math.max(0, Math.min(1, Number(score.toFixed(4)))),
  };
}

export function buildComparisonOverlaySvg(input: {
  candWidth: number;
  candHeight: number;
  candSvgPath: string;
  refSvgPath: string;
  a: ComplexNum;
  t: ComplexNum;
}): string {
  const m = `matrix(${input.a.re.toFixed(5)} ${input.a.im.toFixed(5)} ${(-input.a.im).toFixed(5)} ${input.a.re.toFixed(5)} ${input.t.re.toFixed(2)} ${input.t.im.toFixed(2)})`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${input.candWidth} ${input.candHeight}" width="${input.candWidth}" height="${input.candHeight}">` +
    `<path d="${input.candSvgPath}" fill="#0f172a" fill-opacity="0.62" fill-rule="evenodd"/>` +
    `<path d="${input.refSvgPath}" transform="${m}" fill="#dc2626" fill-opacity="0.48" fill-rule="evenodd"/>` +
    `</svg>`
  );
}

export function buildSignatureVectorFromGrayscale(
  gray: GrayscaleImage,
  options?: { minAreaFrac?: number; trimTopFraction?: number; nPoints?: number }
): BuiltSignatureVector {
  const mask = extractInkMask(gray, {
    minAreaFrac: options?.minAreaFrac ?? DEFAULT_MIN_AREA_FRAC,
    trimTopFraction: options?.trimTopFraction ?? 0,
  });
  const svgPath = maskToSvgPath(mask);
  const points = sampleMaskPoints(mask, options?.nPoints ?? DEFAULT_N_POINTS, 0);
  return {
    width: mask.width,
    height: mask.height,
    svgPath,
    svgMarkup: buildSvgMarkup(mask.width, mask.height, svgPath),
    points,
    inkPixels: mask.inkCount,
  };
}

export function matchReferenceAgainstCandidateVector(
  ref: { svgPath: string; points: [number, number][] },
  cand: BuiltSignatureVector,
  options?: { maxAngleDeg?: number }
): SignatureAlignmentMetrics {
  const aligned = autoAlignSignaturePoints(ref.points, cand.points, {
    maxAngleDeg: options?.maxAngleDeg ?? 45,
  });
  const overlaySvg = buildComparisonOverlaySvg({
    candWidth: cand.width,
    candHeight: cand.height,
    candSvgPath: cand.svgPath,
    refSvgPath: ref.svgPath,
    a: aligned.a,
    t: aligned.t,
  });
  return {
    ...aligned,
    overlaySvg,
  };
}

// ---------------------------------------------------------------------------
// 5. Browser Data URL Bridge (<canvas> -> Grayscale -> Vector / Match)
// ---------------------------------------------------------------------------

export async function dataUrlToGrayscaleImage(
  dataUrl: string,
  maxWidth = 420
): Promise<GrayscaleImage> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;
      const scale = natW > maxWidth ? maxWidth / natW : 1;
      const w = Math.max(16, Math.round(natW * scale));
      const h = Math.max(16, Math.round(natH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Brak kontekstu Canvas 2D do wektoryzacji podpisu.'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      resolve(rgbaToGrayscale(imageData.data, w, h));
    };
    img.onerror = () => reject(new Error('Nie udało się odczytać wycinka obrazu podpisu.'));
    img.src = dataUrl;
  });
}

export async function buildSignatureVectorFromDataUrl(
  dataUrl: string,
  options?: { minAreaFrac?: number; trimTopFraction?: number; nPoints?: number }
): Promise<BuiltSignatureVector> {
  const gray = await dataUrlToGrayscaleImage(dataUrl);
  return buildSignatureVectorFromGrayscale(gray, options);
}
