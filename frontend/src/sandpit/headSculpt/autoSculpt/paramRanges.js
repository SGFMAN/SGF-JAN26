/** Searchable sculpt parameters with [min, max, step] for coordinate descent. */
export const PARAM_RANGES = {
  "head.width": [0.94, 1.18, 0.01],
  "head.height": [1.0, 1.28, 0.01],
  "head.depth": [1.0, 1.22, 0.01],
  "head.skullRoundness": [0.25, 0.85, 0.02],
  "head.foreheadProjection": [-0.01, 0.035, 0.002],
  "head.foreheadHeight": [-0.02, 0.08, 0.005],
  "head.templeDepth": [-0.04, 0.005, 0.002],
  "nose.projection": [0.025, 0.062, 0.002],
  "nose.width": [0.55, 1.25, 0.02],
  "nose.length": [0.7, 1.4, 0.02],
  "nose.bridgeHeight": [0.008, 0.045, 0.002],
  "nose.bridgeWidth": [0.5, 1.2, 0.02],
  "nose.tipRoundness": [0.3, 1.2, 0.05],
  "nose.nostrilWidth": [0.7, 1.35, 0.02],
  "nose.nostrilDepth": [-0.03, 0.005, 0.002],
  "nose.y": [-0.4, 0.4, 0.02],
  "eyes.spacing": [0.85, 1.2, 0.01],
  "eyes.y": [-0.35, 0.35, 0.02],
  "eyes.socketDepth": [-0.055, -0.01, 0.002],
  "eyes.socketWidth": [0.75, 1.35, 0.02],
  "eyes.socketHeight": [0.7, 1.25, 0.02],
  "eyes.browProminence": [0.004, 0.035, 0.002],
  "eyes.browHeight": [-0.02, 0.04, 0.002],
  "eyes.upperLid": [0, 0.02, 0.001],
  "eyes.lowerLid": [0, 0.015, 0.001],
  "cheeks.prominence": [0.005, 0.045, 0.002],
  "cheeks.height": [-0.35, 0.35, 0.02],
  "cheeks.width": [0.85, 1.25, 0.02],
  "cheeks.fullness": [0, 0.035, 0.002],
  "cheeks.depression": [-0.025, 0.005, 0.002],
  "mouth.y": [-0.35, 0.35, 0.02],
  "mouth.width": [0.7, 1.3, 0.02],
  "mouth.upperLip": [0.004, 0.03, 0.001],
  "mouth.lowerLip": [0.004, 0.035, 0.001],
  "mouth.fullness": [0.8, 1.3, 0.02],
  "mouth.philtrumDepth": [-0.02, 0.002, 0.001],
  "mouth.cornerDepth": [-0.025, 0.002, 0.001],
  "jaw.width": [0.85, 1.25, 0.02],
  "jaw.angle": [0.3, 1.1, 0.02],
  "jaw.definition": [0.004, 0.035, 0.002],
  "jaw.chinProjection": [0.005, 0.045, 0.002],
  "jaw.chinWidth": [0.7, 1.2, 0.02],
  "jaw.chinHeight": [0.75, 1.3, 0.02],
  "jaw.chinY": [-0.35, 0.35, 0.02],
};

/** Coarse → fine optimisation stages (paths). */
export const OPT_STAGES = [
  [
    "head.width",
    "head.height",
    "head.depth",
    "head.skullRoundness",
    "jaw.width",
    "jaw.chinProjection",
  ],
  [
    "nose.projection",
    "nose.width",
    "nose.length",
    "nose.bridgeHeight",
    "nose.y",
    "eyes.spacing",
    "eyes.y",
    "eyes.socketDepth",
    "mouth.y",
    "mouth.width",
  ],
  [
    "head.foreheadProjection",
    "head.templeDepth",
    "eyes.browProminence",
    "eyes.socketWidth",
    "cheeks.prominence",
    "cheeks.fullness",
    "cheeks.depression",
    "mouth.upperLip",
    "mouth.lowerLip",
    "mouth.philtrumDepth",
    "jaw.definition",
    "jaw.angle",
    "jaw.chinWidth",
    "jaw.chinY",
    "nose.nostrilDepth",
    "nose.tipRoundness",
  ],
];

export function getPath(obj, path) {
  return path.split(".").reduce((o, k) => o?.[k], obj);
}

export function setPath(obj, path, value) {
  const keys = path.split(".");
  const next = JSON.parse(JSON.stringify(obj));
  let cur = next;
  for (let i = 0; i < keys.length - 1; i += 1) cur = cur[keys[i]];
  cur[keys[keys.length - 1]] = value;
  return next;
}
