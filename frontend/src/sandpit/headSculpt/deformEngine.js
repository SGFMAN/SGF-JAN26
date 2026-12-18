import * as THREE from "three";
import { imageUvToMeshUv } from "./landmarks.js";
import { noseSliderToWorld } from "./sculptParams.js";

const _v = new THREE.Vector3();
const _radial = new THREE.Vector3();

function skullTransform(baseX, baseY, baseZ, H, radius, out) {
  out.set(baseX * H.width, baseY * H.height, baseZ * H.depth);

  const len0 = out.length() || 1;
  _radial.copy(out).multiplyScalar(1 / len0);

  const rx = radius * H.width;
  const ry = radius * H.height;
  const rz = radius * H.depth;
  const ell =
    1 /
    Math.sqrt(
      (_radial.x * _radial.x) / (rx * rx) +
        (_radial.y * _radial.y) / (ry * ry) +
        (_radial.z * _radial.z) / (rz * rz)
    );
  const round = THREE.MathUtils.clamp(H.skullRoundness, 0, 1);
  out.multiplyScalar(THREE.MathUtils.lerp(len0, ell, round) / len0);
}

function closestVertex(uvs, u, v) {
  let best = 0;
  let bestD = Infinity;
  const n = uvs.length / 2;
  for (let i = 0; i < n; i += 1) {
    const du = uvs[i * 2] - u;
    const dv = uvs[i * 2 + 1] - v;
    const d = du * du + dv * dv;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function smooth01(x) {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

/** Signed distance to triangle; negative inside. */
function sdTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const e0x = bx - ax;
  const e0y = by - ay;
  const e1x = cx - bx;
  const e1y = cy - by;
  const e2x = ax - cx;
  const e2y = ay - cy;
  const v0x = px - ax;
  const v0y = py - ay;
  const v1x = px - bx;
  const v1y = py - by;
  const v2x = px - cx;
  const v2y = py - cy;

  const pq0x = v0x - e0x * THREE.MathUtils.clamp((v0x * e0x + v0y * e0y) / (e0x * e0x + e0y * e0y || 1), 0, 1);
  const pq0y = v0y - e0y * THREE.MathUtils.clamp((v0x * e0x + v0y * e0y) / (e0x * e0x + e0y * e0y || 1), 0, 1);
  const pq1x = v1x - e1x * THREE.MathUtils.clamp((v1x * e1x + v1y * e1y) / (e1x * e1x + e1y * e1y || 1), 0, 1);
  const pq1y = v1y - e1y * THREE.MathUtils.clamp((v1x * e1x + v1y * e1y) / (e1x * e1x + e1y * e1y || 1), 0, 1);
  const pq2x = v2x - e2x * THREE.MathUtils.clamp((v2x * e2x + v2y * e2y) / (e2x * e2x + e2y * e2y || 1), 0, 1);
  const pq2y = v2y - e2y * THREE.MathUtils.clamp((v2x * e2x + v2y * e2y) / (e2x * e2x + e2y * e2y || 1), 0, 1);

  const s = Math.sign(e0x * e2y - e0y * e2x) || 1;
  const d0x = pq0x * pq0x + pq0y * pq0y;
  const d0y = s * (v0x * e0y - v0y * e0x);
  const d1x = pq1x * pq1x + pq1y * pq1y;
  const d1y = s * (v1x * e1y - v1y * e1x);
  const d2x = pq2x * pq2x + pq2y * pq2y;
  const d2y = s * (v2x * e2y - v2y * e2x);

  let dx = d0x;
  let dy = d0y;
  if (d1x < dx) {
    dx = d1x;
    dy = d1y;
  }
  if (d2x < dx) {
    dx = d2x;
    dy = d2y;
  }
  return -Math.sqrt(dx) * Math.sign(dy || 1);
}

/**
 * Head sculpt: scaled skull + one rounded right-triangle nose.
 * Nose tip landmark is the protruding corner. Height / width / base stay
 * triangular; ridges and corners are filleted.
 */
export function applyHeadDeform({
  geometry,
  basePositions,
  uvs,
  landmarks,
  params,
  manualDeltas = null,
}) {
  const pos = geometry.attributes.position;
  const nrm = geometry.attributes.normal;
  const count = pos.count;
  const strength = params.advanced?.globalStrength ?? 1;
  const H = params.head;
  const N = noseSliderToWorld(params.nose);
  const radius = geometry.userData?.headSculpt?.radius || 0.135;

  const tipImg = landmarks?.noseTip || { u: 0.5, v: 0.55 };
  const tipUv = imageUvToMeshUv(tipImg.u, tipImg.v);
  const tipIndex = closestVertex(uvs, tipUv.u, tipUv.v);
  const tipI3 = tipIndex * 3;
  skullTransform(
    basePositions[tipI3],
    basePositions[tipI3 + 1],
    basePositions[tipI3 + 2],
    H,
    radius,
    _v
  );
  const tipX = _v.x;
  const tipY = _v.y;

  const height = Math.max(1e-4, N.height);
  const halfWidth = Math.max(1e-4, N.width * 0.5);
  const base = Math.max(0, N.base);
  const fillet = Math.max(height, halfWidth * 2, base) * 0.28;
  const underR = Math.max(base * 0.85, fillet * 0.7);

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;

    skullTransform(
      basePositions[i3],
      basePositions[i3 + 1],
      basePositions[i3 + 2],
      H,
      radius,
      _v
    );
    _radial.copy(_v).normalize();

    if (base > 1e-6 && _radial.z < 0.2) {
      const x = _v.x - tipX;
      const y = _v.y - tipY;
      const dx = Math.abs(x);

      // Front outline: full inside the triangle, fillet only outside the edges.
      const sdf = sdTriangle(x, y, 0, height, -halfWidth, 0, halfWidth, 0);
      let mask = sdf <= 0 ? 1 : 1 - smooth01(sdf / fillet);

      // Rounded underside below the tip.
      if (y < 0) {
        const tipDist = Math.hypot(dx / Math.max(halfWidth, 1e-4), (-y) / underR);
        const under = 1 - smooth01(tipDist);
        mask = Math.max(mask, under);
      }

      if (mask > 1e-4) {
        // Linear hypotenuse on the centre line: 0 at the bridge, full base at the tip.
        let t;
        if (y >= 0) {
          t = THREE.MathUtils.clamp(1 - y / height, 0, 1);
        } else {
          const u = THREE.MathUtils.clamp((-y) / underR, 0, 1);
          t = Math.sqrt(Math.max(0, 1 - u * u));
        }

        // Local half-width follows the triangle, with a rounded top instead of a needle point.
        const along = THREE.MathUtils.clamp(y / height, 0, 1);
        const hw = halfWidth * (1 - along) + fillet * 0.35 * along;
        const u = hw > 1e-5 ? dx / hw : 1;
        // Cosine arch: full at the ridge, rolls off to the cheeks.
        const arch = u >= 1 ? 0 : Math.cos(u * Math.PI * 0.5);

        const protrusion = base * t * arch * mask * strength;
        _v.z -= protrusion;
      }
    }

    if (manualDeltas && manualDeltas.length >= i3 + 3) {
      _v.x += manualDeltas[i3];
      _v.y += manualDeltas[i3 + 1];
      _v.z += manualDeltas[i3 + 2];
    }

    pos.setXYZ(i, _v.x, _v.y, _v.z);
  }

  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  if (nrm) nrm.needsUpdate = true;
}
