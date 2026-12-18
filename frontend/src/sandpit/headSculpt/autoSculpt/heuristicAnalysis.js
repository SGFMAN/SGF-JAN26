/**
 * Offline / fallback facial analysis for the Little Lad head crop.
 * Tuned from source-head-crop.png visual inspection (glasses, mustache, oval face).
 */

export function heuristicLandmarksFromAnalysis() {
  return {
    eyeL: { u: 0.38, v: 0.43 },
    eyeR: { u: 0.62, v: 0.43 },
    eyeInnerL: { u: 0.44, v: 0.435 },
    eyeOuterL: { u: 0.32, v: 0.43 },
    eyeInnerR: { u: 0.56, v: 0.435 },
    eyeOuterR: { u: 0.68, v: 0.43 },
    browL: { u: 0.37, v: 0.36 },
    browR: { u: 0.63, v: 0.36 },
    noseBridge: { u: 0.5, v: 0.46 },
    noseTip: { u: 0.5, v: 0.54 },
    nostrilL: { u: 0.46, v: 0.57 },
    nostrilR: { u: 0.54, v: 0.57 },
    cheekL: { u: 0.3, v: 0.52 },
    cheekR: { u: 0.7, v: 0.52 },
    mouthL: { u: 0.4, v: 0.66 },
    mouthR: { u: 0.6, v: 0.66 },
    lipUpper: { u: 0.5, v: 0.62 },
    lipLower: { u: 0.5, v: 0.7 },
    philtrum: { u: 0.5, v: 0.59 },
    chin: { u: 0.5, v: 0.84 },
    jawL: { u: 0.32, v: 0.76 },
    jawR: { u: 0.68, v: 0.76 },
    templeL: { u: 0.22, v: 0.38 },
    templeR: { u: 0.78, v: 0.38 },
    forehead: { u: 0.5, v: 0.24 },
  };
}

export function measureLandmarks(lm) {
  return {
    eyeSpacing: Math.abs(lm.eyeR.u - lm.eyeL.u),
    faceHeight: Math.abs(lm.chin.v - lm.forehead.v),
    noseLength: Math.abs(lm.noseTip.v - lm.noseBridge.v),
    noseWidth: Math.abs(lm.nostrilR.u - lm.nostrilL.u),
    mouthWidth: Math.abs(lm.mouthR.u - lm.mouthL.u),
    jawWidth: Math.abs(lm.jawR.u - lm.jawL.u),
    asymmetryEyeV: Math.abs(lm.eyeL.v - lm.eyeR.v),
    asymmetryMouth: Math.abs((lm.mouthL.v + lm.mouthR.v) * 0.5 - lm.lipLower.v),
  };
}

function clamp(n, a, b) {
  return Math.min(b, Math.max(a, n));
}

/** Derive initial sculpt params from landmark geometry + anatomical depth estimates. */
export function paramsFromLandmarks(lm) {
  const eyeDist = Math.abs(lm.eyeR.u - lm.eyeL.u);
  const faceH = Math.abs(lm.chin.v - lm.forehead.v);
  const noseLen = Math.abs(lm.noseTip.v - lm.noseBridge.v);
  const noseW = Math.abs(lm.nostrilR.u - lm.nostrilL.u);
  const mouthW = Math.abs(lm.mouthR.u - lm.mouthL.u);
  const jawW = Math.abs(lm.jawR.u - lm.jawL.u);
  const cheekW = Math.abs(lm.cheekR.u - lm.cheekL.u);
  const spacing = eyeDist / 0.24;
  const faceAspect = faceH / 0.6;

  return {
    head: {
      width: clamp(0.96 + (cheekW - 0.4) * 0.4, 0.9, 1.15),
      height: clamp(1.05 + (faceAspect - 1) * 0.25, 0.98, 1.25),
      depth: 1.12,
      skullRoundness: 0.48,
      foreheadProjection: 0.008,
      foreheadHeight: clamp((0.35 - lm.forehead.v) * 0.2, -0.02, 0.08),
      templeDepth: -0.022,
    },
    nose: {
      x: (lm.noseTip.u - 0.5) * 4,
      y: (lm.noseTip.v - 0.54) * 3,
      projection: clamp(0.042 + noseLen * 0.12, 0.032, 0.058),
      width: clamp(noseW / 0.08, 0.65, 1.25),
      length: clamp(noseLen / 0.08, 0.8, 1.35),
      bridgeHeight: 0.028,
      bridgeWidth: clamp(0.7 + noseW * 2, 0.55, 1.15),
      tipRoundness: 1.15,
      nostrilWidth: clamp(noseW / 0.08, 0.75, 1.3),
      nostrilDepth: -0.012,
      falloff: 1.05,
      softness: 1.35,
    },
    eyes: {
      spacing: clamp(spacing, 0.85, 1.2),
      y: (lm.eyeL.v - 0.43) * 4,
      socketDepth: -0.028,
      socketWidth: 1.1,
      socketHeight: 1.0,
      browProminence: 0.016,
      browHeight: clamp((lm.eyeL.v - lm.browL.v - 0.07) * 2, -0.02, 0.04),
      upperLid: 0.007,
      lowerLid: 0.005,
      falloff: 0.95,
      softness: 1.2,
      leftScale: 1,
      rightScale: 1,
    },
    cheeks: {
      prominence: 0.022,
      height: (lm.cheekL.v - 0.52) * 3,
      width: clamp(cheekW / 0.4, 0.9, 1.2),
      fullness: 0.02,
      depression: -0.008,
      falloff: 1.05,
      softness: 1.3,
    },
    mouth: {
      x: ((lm.mouthL.u + lm.mouthR.u) * 0.5 - 0.5) * 4,
      y: (lm.lipLower.v - 0.68) * 3,
      width: clamp(mouthW / 0.2, 0.75, 1.25),
      upperLip: 0.014,
      lowerLip: 0.016,
      fullness: 1.1,
      philtrumDepth: -0.006,
      cornerDepth: -0.008,
      falloff: 1.0,
      softness: 1.25,
    },
    jaw: {
      width: clamp(jawW / 0.36, 0.9, 1.2),
      angle: 0.65,
      definition: 0.014,
      chinProjection: 0.02,
      chinWidth: clamp(Math.abs(lm.jawR.u - lm.jawL.u) * 0.5 + 0.7, 0.85, 1.2),
      chinHeight: 1.05,
      chinY: (lm.chin.v - 0.84) * 3,
      falloff: 1.1,
      softness: 1.35,
    },
    advanced: {
      globalStrength: 1,
      globalSoftness: 1,
      meshResolution: 96,
      symmetry: true,
    },
  };
}

export function analyzeHeuristic() {
  const landmarks = heuristicLandmarksFromAnalysis();
  return {
    landmarks,
    params: paramsFromLandmarks(landmarks),
    source: "heuristic",
    measurements: measureLandmarks(landmarks),
  };
}
