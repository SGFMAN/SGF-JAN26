import * as THREE from "three";
import { imageUvToMeshUv } from "../landmarks.js";

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/**
 * Sample deformed mesh position nearest to an image-space landmark UV.
 */
export function meshPointAtLandmark(basePositions, deformedPositions, uvs, landmark) {
  const target = imageUvToMeshUv(landmark.u, landmark.v);
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < uvs.length / 2; i += 1) {
    const du = uvs[i * 2] - target.u;
    const dv = uvs[i * 2 + 1] - target.v;
    const d = du * du + dv * dv;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const i3 = best * 3;
  return {
    index: best,
    x: deformedPositions[i3],
    y: deformedPositions[i3 + 1],
    z: deformedPositions[i3 + 2],
    bx: basePositions[i3],
    by: basePositions[i3 + 1],
    bz: basePositions[i3 + 2],
    uvErr: Math.sqrt(bestD),
  };
}

/** Displacement along face forward relative to undeformed sphere. */
function extraForward(forward, p) {
  return along(forward, p) - along(forward, { x: p.bx, y: p.by, z: p.bz });
}

/** Face forward ≈ average of nose/cheek direction from origin (expect −Z). */
function faceForward(samples) {
  const pts = [samples.noseTip, samples.cheekL, samples.cheekR, samples.lipUpper].filter(Boolean);
  if (!pts.length) return new THREE.Vector3(0, 0, -1);
  const f = new THREE.Vector3();
  pts.forEach((p) => f.add(_a.set(p.x, p.y, p.z).normalize()));
  f.normalize();
  // Prefer −Z if ambiguous
  if (f.lengthSq() < 1e-6) return new THREE.Vector3(0, 0, -1);
  return f;
}

function dist3(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function along(forward, p) {
  return p.x * forward.x + p.y * forward.y + p.z * forward.z;
}

/**
 * Anatomical plausibility — lower is better (penalty).
 */
export function anatomyPenalty(params, samples) {
  let p = 0;
  const forward = faceForward(samples);
  const nose = samples.noseTip;
  const cheekL = samples.cheekL;
  const cheekR = samples.cheekR;
  const eyeL = samples.eyeL;
  const eyeR = samples.eyeR;
  const chin = samples.chin;
  const brow = samples.browL;

  if (nose && cheekL && cheekR) {
    const cheekExtra = (extraForward(forward, cheekL) + extraForward(forward, cheekR)) * 0.5;
    const noseExtra = extraForward(forward, nose);
    const noseProj = noseExtra - cheekExtra;
    // Added projection beyond sphere, target ~0.02–0.045
    if (noseProj < 0.018) p += (0.018 - noseProj) * 45;
    if (noseProj > 0.048) p += (noseProj - 0.048) * 55;
    if (noseProj < 0) p += 0.5;
  }

  if (eyeL && eyeR && cheekL && cheekR) {
    const cheekExtra = (extraForward(forward, cheekL) + extraForward(forward, cheekR)) * 0.5;
    const eyeExtra = (extraForward(forward, eyeL) + extraForward(forward, eyeR)) * 0.5;
    // Sockets should push inward (negative extra) vs cheeks outward
    const recess = cheekExtra - eyeExtra;
    if (recess < 0.02) p += (0.02 - recess) * 50;
    if (recess > 0.07) p += (recess - 0.07) * 15;
  }

  if (brow && eyeL) {
    const browRidge = extraForward(forward, brow) - extraForward(forward, eyeL);
    if (browRidge < 0.004) p += 0.1;
  }

  if (chin && nose) {
    const chinExtra = extraForward(forward, chin);
    const noseExtra = extraForward(forward, nose);
    if (chinExtra > noseExtra + 0.01) p += 0.12;
  }

  if (params.nose.projection > 0.08) p += (params.nose.projection - 0.08) * 8;
  if (params.eyes.socketDepth < -0.055) p += (-0.055 - params.eyes.socketDepth) * 12;
  if (params.head.width > 1.22 || params.head.width < 0.88) p += 0.15;
  if (params.head.depth < 0.95) p += (0.95 - params.head.depth) * 1.5;
  if (params.head.height < 0.98) p += (0.98 - params.head.height) * 1.2;

  return p;
}

export function meshSmoothnessPenalty(positions, vertexCount, sampleStride = 17) {
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let i = 0; i < vertexCount - 1; i += sampleStride) {
    const i3 = i * 3;
    const j3 = (i + 1) * 3;
    const len = Math.hypot(
      positions[i3] - positions[j3],
      positions[i3 + 1] - positions[j3 + 1],
      positions[i3 + 2] - positions[j3 + 2]
    );
    sum += len;
    sumSq += len * len;
    n += 1;
  }
  if (n < 2) return 0;
  const mean = sum / n;
  const variance = sumSq / n - mean * mean;
  return Math.max(0, variance * 800);
}

/**
 * Overall score — lower is better.
 * Uses 3D landmark geometry ratios + anatomical depth (not pixel similarity).
 */
export function scoreConfiguration({
  geometry,
  basePositions,
  uvs,
  landmarks,
  params,
  targetMeasurements,
}) {
  const pos = geometry.attributes.position.array;
  const count = geometry.attributes.position.count;
  const keys = [
    "eyeL",
    "eyeR",
    "noseTip",
    "noseBridge",
    "lipUpper",
    "lipLower",
    "chin",
    "mouthL",
    "mouthR",
    "cheekL",
    "cheekR",
    "browL",
    "browR",
    "forehead",
    "jawL",
    "jawR",
  ];

  const samples = {};
  let uvFit = 0;
  let uvN = 0;
  for (const key of keys) {
    const lm = landmarks[key];
    if (!lm) continue;
    const pt = meshPointAtLandmark(basePositions, pos, uvs, lm);
    samples[key] = pt;
    uvFit += pt.uvErr;
    uvN += 1;
  }
  const landmarkAlign = uvN ? uvFit / uvN : 1;

  // Proportion: 3D distances vs image-derived targets (scale-free ratios)
  let proportion = 0;
  if (samples.eyeL && samples.eyeR && samples.forehead && samples.chin) {
    const eyeSpan = dist3(samples.eyeL, samples.eyeR);
    const faceH = dist3(samples.forehead, samples.chin);
    const ratio = eyeSpan / Math.max(1e-6, faceH);
    const targetRatio =
      (targetMeasurements?.eyeSpacing || 0.24) / Math.max(0.05, targetMeasurements?.faceHeight || 0.6);
    proportion += Math.abs(ratio - targetRatio) * 4;
  }
  if (samples.noseTip && samples.noseBridge && samples.eyeL && samples.eyeR) {
    const nLen = dist3(samples.noseTip, samples.noseBridge);
    const eyeSpan = dist3(samples.eyeL, samples.eyeR);
    const ratio = nLen / Math.max(1e-6, eyeSpan);
    const targetRatio =
      (targetMeasurements?.noseLength || 0.08) / Math.max(0.05, targetMeasurements?.eyeSpacing || 0.24);
    proportion += Math.abs(ratio - targetRatio) * 3;
  }
  if (samples.mouthL && samples.mouthR && samples.eyeL && samples.eyeR) {
    const mW = dist3(samples.mouthL, samples.mouthR);
    const eyeSpan = dist3(samples.eyeL, samples.eyeR);
    const ratio = mW / Math.max(1e-6, eyeSpan);
    const targetRatio =
      (targetMeasurements?.mouthWidth || 0.2) / Math.max(0.05, targetMeasurements?.eyeSpacing || 0.24);
    proportion += Math.abs(ratio - targetRatio) * 2.5;
  }

  // Silhouette: jaw/cheek width vs face height
  let silhouette = 0;
  if (samples.jawL && samples.jawR && samples.forehead && samples.chin) {
    const jawW = dist3(samples.jawL, samples.jawR);
    const faceH = dist3(samples.forehead, samples.chin);
    const ratio = jawW / Math.max(1e-6, faceH);
    const targetRatio =
      (targetMeasurements?.jawWidth || 0.36) / Math.max(0.05, targetMeasurements?.faceHeight || 0.6);
    silhouette += Math.abs(ratio - targetRatio) * 2.2;
  }

  // Vertical order on face (Y): forehead > eyes > nose > mouth > chin
  let order = 0;
  const yOf = (s) => s?.y ?? 0;
  if (yOf(samples.forehead) < yOf(samples.eyeL) - 0.01) order += 0.15;
  if (yOf(samples.eyeL) < yOf(samples.noseTip) - 0.005) order += 0.1;
  if (yOf(samples.noseTip) < yOf(samples.lipLower) - 0.005) order += 0.1;
  if (yOf(samples.lipLower) < yOf(samples.chin) - 0.005) order += 0.1;

  const anatomy = anatomyPenalty(params, samples);
  const smooth = meshSmoothnessPenalty(pos, count);

  let integrity = 0;
  for (let i = 0; i < Math.min(count, 400); i += 7) {
    const i3 = i * 3;
    const len = Math.hypot(pos[i3], pos[i3 + 1], pos[i3 + 2]);
    if (!Number.isFinite(len) || len > 0.45 || len < 0.04) integrity += 1;
  }
  integrity *= 0.04;

  const textureDistortion = landmarkAlign * 0.5 + smooth * 0.1;

  const total =
    landmarkAlign * 1.2 +
    silhouette * 1.4 +
    proportion * 2.0 +
    textureDistortion * 0.8 +
    anatomy * 2.2 +
    smooth * 0.7 +
    integrity * 4.0 +
    order * 1.5;

  return {
    total,
    parts: {
      landmarkAlign,
      silhouette,
      proportion,
      textureDistortion,
      anatomy,
      smooth,
      integrity,
      order,
    },
    samples,
  };
}

/** Match score 0–100 for UI (higher = better). Calibrated for typical totals ~0.5–8. */
export function matchScoreFromTotal(total) {
  return Math.max(0, Math.min(100, 100 * Math.exp(-Math.max(0, total) * 0.35)));
}

/** Orthographic helper kept for snapshot overlays / debug. */
export function projectFrontToImageUv(x, y, z, radius = 0.15) {
  const u = 0.5 + x / (radius * 2.1);
  const v = 0.5 - y / (radius * 2.2);
  return {
    u: Math.min(1, Math.max(0, u)),
    v: Math.min(1, Math.max(0, v)),
    depth: -z,
  };
}
