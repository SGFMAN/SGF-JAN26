import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { cloneParams } from "./sculptParams.js";

const STORAGE_KEY = "sgf.headSculpt.config.v1";

export function serializeConfig({ params, landmarks, manualDeltas, textureAdjust }) {
  return {
    version: 1,
    savedAt: Date.now(),
    params: cloneParams(params),
    landmarks: JSON.parse(JSON.stringify(landmarks)),
    textureAdjust: { ...(textureAdjust || {}) },
    manualDeltas: manualDeltas ? Array.from(manualDeltas) : [],
  };
}

export function saveLocal(config) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function exportGlb(mesh) {
  const exporter = new GLTFExporter();
  const root = new THREE.Group();
  const clone = mesh.clone(true);
  // Bake world matrix
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, 0, 0);
  clone.scale.set(1, 1, 1);
  root.add(clone);
  return new Promise((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        const blob =
          result instanceof ArrayBuffer
            ? new Blob([result], { type: "model/gltf-binary" })
            : new Blob([JSON.stringify(result)], { type: "model/gltf+json" });
        resolve(blob);
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadJson(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  downloadBlob(blob, filename);
}
