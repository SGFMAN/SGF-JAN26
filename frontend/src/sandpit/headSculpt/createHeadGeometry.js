import * as THREE from "three";

/**
 * High-resolution head sphere with frontal planar UVs so a portrait texture
 * maps onto the front of the head (not equirectangular wrap).
 *
 * UV space matches the 2D image: u left→right, v top→bottom.
 * Face looks toward -Z (front camera yaw = π).
 */
export function createHeadGeometry(resolution = 96, radius = 0.135) {
  const segs = Math.max(48, Math.min(160, Math.round(resolution)));
  const geometry = new THREE.SphereGeometry(radius, segs, Math.round(segs * 0.85));

  const pos = geometry.attributes.position;
  const nrm = geometry.attributes.normal;
  const uvAttr = geometry.attributes.uv;
  const count = pos.count;

  const basePositions = new Float32Array(count * 3);
  const baseNormals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);

  // How much of the sphere's front disk fills the square texture.
  // Slightly >1 so the head silhouette sits inside the portrait crop.
  const cover = 1.05;

  for (let i = 0; i < count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    basePositions[i * 3] = x;
    basePositions[i * 3 + 1] = y;
    basePositions[i * 3 + 2] = z;
    baseNormals[i * 3] = nrm.getX(i);
    baseNormals[i * 3 + 1] = nrm.getY(i);
    baseNormals[i * 3 + 2] = nrm.getZ(i);

    // Frontal orthographic projection (camera looking toward +Z at the -Z face)
    let u = 0.5 + x / (radius * cover);
    let v = 0.5 - y / (radius * cover);

    // Back hemisphere: pin UVs to the rim so the face isn't mirrored onto the occiput
    if (z > 0.02 * radius) {
      const lenXy = Math.hypot(x, y) || 1e-6;
      const rim = 0.49;
      u = 0.5 + (x / lenXy) * rim;
      v = 0.5 - (y / lenXy) * rim;
    }

    u = Math.min(0.999, Math.max(0.001, u));
    v = Math.min(0.999, Math.max(0.001, v));

    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
    uvAttr.setXY(i, u, v);
  }

  uvAttr.needsUpdate = true;
  geometry.userData.headSculpt = {
    radius,
    resolution: segs,
    uvMode: "frontal",
    cover,
  };

  return { geometry, basePositions, baseNormals, uvs, vertexCount: count, radius, cover };
}

export function createManualDeltas(vertexCount) {
  return new Float32Array(vertexCount * 3);
}
