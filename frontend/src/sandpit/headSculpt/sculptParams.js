/** Default procedural sculpt parameters — head sphere + nose wedge. */
export function defaultSculptParams() {
  return {
    head: {
      width: 1,
      height: 1.05,
      depth: 1,
      skullRoundness: 0.85,
    },
    nose: {
      // 0–100 studio sliders; deform maps these to modest world sizes.
      height: 50,
      width: 50,
      base: 48,
    },
    // Kept so older saves / presets still clone without crashing.
    eyes: {},
    cheeks: {},
    mouth: {},
    jaw: {},
    advanced: {
      globalStrength: 1,
      globalSoftness: 1.15,
      meshResolution: 128,
      symmetry: true,
      silhouetteFit: 0,
      shadeDepth: 0,
    },
  };
}

const NOSE_WORLD = {
  heightMin: 0.016,
  heightMax: 0.05,
  widthMin: 0.014,
  widthMax: 0.042,
  baseMax: 0.028,
};

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function worldNoseToSlider(nose) {
  const h = num(nose.height, 0.033);
  const w = num(nose.width, 0.028);
  const b = num(nose.base ?? nose.projection, 0.013);
  return {
    height: clamp(((h - NOSE_WORLD.heightMin) / (NOSE_WORLD.heightMax - NOSE_WORLD.heightMin)) * 100, 0, 100),
    width: clamp(((w - NOSE_WORLD.widthMin) / (NOSE_WORLD.widthMax - NOSE_WORLD.widthMin)) * 100, 0, 100),
    base: clamp((b / NOSE_WORLD.baseMax) * 100, 0, 100),
  };
}

/** Studio nose sliders in 0–100. */
export function resolveNoseSlider(nose = {}) {
  const defaults = defaultSculptParams().nose;
  if (!nose || typeof nose !== "object") return { ...defaults };

  const h = Number(nose.height);
  const w = Number(nose.width);
  const b = Number(nose.base);

  // Current 0–100 controls.
  if ((Number.isFinite(h) && h > 1) || (Number.isFinite(w) && w > 1) || (Number.isFinite(b) && b > 1)) {
    return {
      height: clamp(num(nose.height, defaults.height), 0, 100),
      width: clamp(num(nose.width, defaults.width), 0, 100),
      base: clamp(num(nose.base, defaults.base), 0, 100),
    };
  }

  // Previous world-unit nose from the last pass.
  if (Number.isFinite(h) && h > 0 && h < 0.2) {
    return worldNoseToSlider(nose);
  }

  // Older multiplier / projection params.
  if (nose.projection != null || nose.length != null || (Number.isFinite(w) && w > 0.3)) {
    const legacyWidth = Number.isFinite(w) && w > 0.3 ? w : 1;
    const legacyLength = nose.length != null ? Number(nose.length) || 1 : 1;
    return worldNoseToSlider({
      height: 0.033 * legacyLength,
      width: 0.028 * legacyWidth,
      base: nose.projection ?? 0.013,
    });
  }

  return {
    height: clamp(num(nose.height, defaults.height), 0, 100),
    width: clamp(num(nose.width, defaults.width), 0, 100),
    base: clamp(num(nose.base, defaults.base), 0, 100),
  };
}

/** Map 0–100 nose sliders onto world-unit height / width / base. */
export function noseSliderToWorld(nose = {}) {
  const s = resolveNoseSlider(nose);
  const ht = s.height / 100;
  const wt = s.width / 100;
  const bt = s.base / 100;
  return {
    height: NOSE_WORLD.heightMin + ht * (NOSE_WORLD.heightMax - NOSE_WORLD.heightMin),
    width: NOSE_WORLD.widthMin + wt * (NOSE_WORLD.widthMax - NOSE_WORLD.widthMin),
    base: bt * NOSE_WORLD.baseMax,
  };
}

export function cloneParams(params) {
  const next = JSON.parse(JSON.stringify(params || defaultSculptParams()));
  const defaults = defaultSculptParams();
  next.head = { ...defaults.head, ...(next.head || {}) };
  next.nose = resolveNoseSlider(next.nose);
  next.advanced = { ...defaults.advanced, ...(next.advanced || {}) };
  next.eyes = next.eyes || {};
  next.cheeks = next.cheeks || {};
  next.mouth = next.mouth || {};
  next.jaw = next.jaw || {};
  return next;
}
