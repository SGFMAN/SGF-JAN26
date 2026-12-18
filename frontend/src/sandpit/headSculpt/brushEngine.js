import * as THREE from "three";

const _local = new THREE.Vector3();
const _normal = new THREE.Vector3();

function falloff(dist, radius, softness) {
  if (dist >= radius) return 0;
  const t = dist / Math.max(1e-6, radius);
  const s = Math.max(0.15, softness);
  const k = Math.pow(1 - t, 1 + s * 2);
  return k;
}

/**
 * Apply a brush stroke at a hit point (mesh local space).
 * Mutates manualDeltas in place. Returns true if any vertex changed.
 */
export function applyBrush({
  tool,
  hitPoint,
  hitNormal,
  basePositions,
  currentPositions,
  manualDeltas,
  radius,
  strength,
  softness,
  symmetry,
}) {
  const count = basePositions.length / 3;
  let changed = false;
  const targets = [{ point: hitPoint.clone(), normal: hitNormal.clone() }];
  if (symmetry) {
    targets.push({
      point: new THREE.Vector3(-hitPoint.x, hitPoint.y, hitPoint.z),
      normal: new THREE.Vector3(-hitNormal.x, hitNormal.y, hitNormal.z),
    });
  }

  for (const t of targets) {
    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      _local.set(currentPositions[i3], currentPositions[i3 + 1], currentPositions[i3 + 2]);
      const dist = _local.distanceTo(t.point);
      if (dist > radius) continue;
      const w = falloff(dist, radius, softness) * strength;
      if (w <= 1e-6) continue;

      _normal.set(t.normal.x, t.normal.y, t.normal.z).normalize();
      let dx = 0;
      let dy = 0;
      let dz = 0;

      if (tool === "pull") {
        dx = _normal.x * w * 0.02;
        dy = _normal.y * w * 0.02;
        dz = _normal.z * w * 0.02;
      } else if (tool === "push") {
        dx = -_normal.x * w * 0.02;
        dy = -_normal.y * w * 0.02;
        dz = -_normal.z * w * 0.02;
      } else if (tool === "pinch" || tool === "spread") {
        const dir = _local.clone().sub(t.point);
        if (dir.lengthSq() < 1e-10) continue;
        dir.normalize();
        const sign = tool === "pinch" ? -1 : 1;
        dx = dir.x * w * 0.015 * sign;
        dy = dir.y * w * 0.015 * sign;
        dz = dir.z * w * 0.015 * sign;
      } else if (tool === "grab") {
        // Move along brush plane normal (same as pull but stronger lateral ok)
        dx = _normal.x * w * 0.025;
        dy = _normal.y * w * 0.025;
        dz = _normal.z * w * 0.025;
      } else if (tool === "smooth") {
        // Pull toward average of nearby (approx: toward hit point)
        const to = t.point.clone().sub(_local).multiplyScalar(w * 0.08);
        dx = to.x;
        dy = to.y;
        dz = to.z;
      } else if (tool === "restore") {
        // Decay manual delta toward 0
        manualDeltas[i3] *= 1 - w * 0.35;
        manualDeltas[i3 + 1] *= 1 - w * 0.35;
        manualDeltas[i3 + 2] *= 1 - w * 0.35;
        changed = true;
        continue;
      }

      manualDeltas[i3] += dx;
      manualDeltas[i3 + 1] += dy;
      manualDeltas[i3 + 2] += dz;
      changed = true;
    }
  }
  return changed;
}
