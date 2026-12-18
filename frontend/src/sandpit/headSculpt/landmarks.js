/**
 * Facial landmarks in image/texture UV space (0–1):
 * u = left→right, v = top→bottom (same as the 2D landmark editor).
 *
 * With frontal planar UVs on the head mesh, image UV ≈ mesh UV (no V flip).
 */

/** Convert image-space landmark UV → mesh UV (identity for frontal mapping). */
export function imageUvToMeshUv(u, v) {
  return { u, v };
}

/** Convert mesh UV → image-space landmark UV. */
export function meshUvToImageUv(u, v) {
  return { u, v };
}

export const LANDMARK_DEFS = [
  { id: "eyeL", label: "Left eye centre", group: "eyes" },
  { id: "eyeR", label: "Right eye centre", group: "eyes" },
  { id: "eyeInnerL", label: "Left inner eye", group: "eyes" },
  { id: "eyeOuterL", label: "Left outer eye", group: "eyes" },
  { id: "eyeInnerR", label: "Right inner eye", group: "eyes" },
  { id: "eyeOuterR", label: "Right outer eye", group: "eyes" },
  { id: "browL", label: "Left brow", group: "eyes" },
  { id: "browR", label: "Right brow", group: "eyes" },
  { id: "noseBridge", label: "Nose bridge", group: "nose" },
  { id: "noseTip", label: "Nose tip", group: "nose" },
  { id: "nostrilL", label: "Left nostril", group: "nose" },
  { id: "nostrilR", label: "Right nostril", group: "nose" },
  { id: "cheekL", label: "Left cheekbone", group: "cheeks" },
  { id: "cheekR", label: "Right cheekbone", group: "cheeks" },
  { id: "mouthL", label: "Mouth left", group: "mouth" },
  { id: "mouthR", label: "Mouth right", group: "mouth" },
  { id: "lipUpper", label: "Upper lip", group: "mouth" },
  { id: "lipLower", label: "Lower lip", group: "mouth" },
  { id: "philtrum", label: "Philtrum", group: "mouth" },
  { id: "chin", label: "Chin", group: "jaw" },
  { id: "jawL", label: "Jaw left", group: "jaw" },
  { id: "jawR", label: "Jaw right", group: "jaw" },
  { id: "templeL", label: "Temple left", group: "head" },
  { id: "templeR", label: "Temple right", group: "head" },
  { id: "forehead", label: "Forehead", group: "head" },
];

/**
 * Default landmarks tuned from source-head-crop.png (glasses, mustache, oval face).
 */
export function defaultLandmarks() {
  return {
    eyeL: { u: 0.37, v: 0.42 },
    eyeR: { u: 0.63, v: 0.42 },
    eyeInnerL: { u: 0.43, v: 0.425 },
    eyeOuterL: { u: 0.3, v: 0.42 },
    eyeInnerR: { u: 0.57, v: 0.425 },
    eyeOuterR: { u: 0.7, v: 0.42 },
    browL: { u: 0.36, v: 0.35 },
    browR: { u: 0.64, v: 0.35 },
    noseBridge: { u: 0.5, v: 0.45 },
    noseTip: { u: 0.5, v: 0.55 },
    nostrilL: { u: 0.455, v: 0.575 },
    nostrilR: { u: 0.545, v: 0.575 },
    cheekL: { u: 0.28, v: 0.52 },
    cheekR: { u: 0.72, v: 0.52 },
    mouthL: { u: 0.39, v: 0.66 },
    mouthR: { u: 0.61, v: 0.66 },
    lipUpper: { u: 0.5, v: 0.63 },
    lipLower: { u: 0.5, v: 0.7 },
    philtrum: { u: 0.5, v: 0.6 },
    chin: { u: 0.5, v: 0.84 },
    jawL: { u: 0.3, v: 0.76 },
    jawR: { u: 0.7, v: 0.76 },
    templeL: { u: 0.2, v: 0.38 },
    templeR: { u: 0.8, v: 0.38 },
    forehead: { u: 0.5, v: 0.22 },
  };
}
