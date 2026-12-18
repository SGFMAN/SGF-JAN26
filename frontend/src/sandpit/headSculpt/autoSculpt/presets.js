import { serializeConfig } from "../storage.js";
import { cloneParams } from "../sculptParams.js";

export const AUTO_PRESET_KEY = "sgf.headSculpt.preset.autoSculpted.v1";
export const AUTO_PRESET_NAME = "Auto Sculpted";

export function buildAutoPreset({ params, landmarks, manualDeltas, meta }) {
  return {
    name: AUTO_PRESET_NAME,
    ...serializeConfig({
      params,
      landmarks,
      manualDeltas: manualDeltas || [],
      textureAdjust: {},
    }),
    meta: {
      createdAt: Date.now(),
      ...meta,
    },
  };
}

export function saveAutoPresetLocal(preset) {
  localStorage.setItem(AUTO_PRESET_KEY, JSON.stringify(preset));
}

export function loadAutoPresetLocal() {
  try {
    const raw = localStorage.getItem(AUTO_PRESET_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function applyPresetToState(preset) {
  if (!preset) return null;
  return {
    params: cloneParams(preset.params),
    landmarks: JSON.parse(JSON.stringify(preset.landmarks)),
    manualDeltas: preset.manualDeltas || [],
  };
}
