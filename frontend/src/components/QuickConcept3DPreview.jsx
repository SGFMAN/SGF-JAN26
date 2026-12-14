import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import sgfLogoUrl from "../images/SGF Homes.png";

const WALL_H = 2.55;
const WINDOW_H_M = 1.2;
const WINDOW_HEAD_M = 2.1;
const WALL_T = 0.1;
const LINE = 0xb8b8b8;
const PLAN_DOOR_W = 0.87;
const PLAN_DOOR_H = 2.1;
const BENCH_DEPTH_M = 0.6;
const BENCH_CARCASS_M = 0.58;
const BENCH_TOP_M = 0.04;
const BENCH_BAR_M = 0.9;
const BENCH_CLEAR_M = 0.9;
const BENCH_HEIGHT_M = 0.86;
const COOKTOP_M = 0.55;
const PANTRY_M = 0.6;
const PANTRY_H_M = 2.1;
const FRIDGE_ALONG_M = 1.0;
const FRIDGE_ACROSS_M = 0.75;
const FRIDGE_H_M = 1.8;
const SINK_ALONG_M = 1.155;
const SINK_ACROSS_M = 0.495;
const SINK_RIGHT_M = 0.05;
const BED_SHORT_M = 1.8;
const BED_SINGLE_M = 0.92;
const BED_LONG_M = 2.0;
const VANITY_WIDTH_M = 0.9;
const VANITY_DEPTH_M = 0.4;
const WALL_HUNG_VANITY_M = 0.45;
const WALL_HUNG_VANITY_DEPTH_M = 0.25;
const WALL_HUNG_GAP_M = 0.34;
const VANITY_H = 0.85;
const VANITY_KICK_H = 0.15;
const VANITY_KICK_INSET = 0.05;
const SHOWER_LONG_M = 1.8;
const SHOWER_SHORT_M = 0.9;
const SHOWER_LEN_MIN_M = 0.9;
const SHOWER_LEN_MAX_M = 2.1;
const SHOWER_LEN_STEP_M = 0.1;

function showerLength3D(room, span) {
  const roomMax = Number.isFinite(span) && span > 0.05 ? span : SHOWER_LEN_MAX_M;
  const maxM = Math.min(SHOWER_LEN_MAX_M, roomMax);
  const minM = Math.min(SHOWER_LEN_MIN_M, maxM);
  const step = Math.round(SHOWER_LEN_STEP_M * 1000);
  const max = Math.floor(Math.floor(maxM * 1000 + 1e-6) / step) * step;
  let min = Math.ceil(Math.ceil(minM * 1000 - 1e-6) / step) * step;
  if (min > max) min = max;
  const raw = Number(room?.showerLen);
  const baseMm = Math.round(((raw > 0 ? raw : SHOWER_LONG_M) * 1000) / step) * step;
  return Math.max(min, Math.min(max, baseMm)) / 1000;
}
const SHOWER_GLASS_H = 2.1;
const SHOWER_TILE_H = 2.4;
const TOILET_TANK_ALONG_M = 0.5;
const TOILET_TANK_DEPTH_M = 0.18;
const TOILET_BOWL_WIDTH_M = 0.32;
const TOILET_BOWL_LENGTH_M = 0.58;
const TOILET_CLEAR_ALONG_M = 0.9;
const NIGHTSTAND_M = 0.4;
const NIGHTSTAND_GAP_M = 0.06;
const ROBE_DEPTH_M = 0.6;
const ROBE_WIDTH_DEFAULT_M = 1.6;
const ROBE_MIN_M = 1.2;
const ROBE_MAX_M = 1.8;
const ROBE_DOOR_T_M = 0.02;
const ROBE_NIB_T_M = 0.1;
const ROBE_H_M = WALL_H;
const ROBE_DOOR_H_M = WALL_H;
const HYBRID_PLANK_M = 0.15;
const HYBRID_GAP_M = 0.003;
const HYBRID_TONE_HEX = [0xdcc9a8, 0xd3be9c, 0xcdb792, 0xd7c3a2];
const DECK_TONE_HEX = [0x7a5232, 0x684428, 0x57381f, 0x73502e, 0x4a301a, 0x8a5e38];
const DECK_BOARD_M = 0.09;
const DECK_GAP_M = 0.008;
const ISO_AZIMUTH = Math.PI / 4;
const WALK_EYE_HEIGHT_M = 1.5;
const EYE_LEVEL_HEIGHT_M = 1.5;
const WALK_BY_HEIGHT_M = 1.8;
const FLY_HEIGHT_M = 20;
const FLY_CORNER_MARGIN_M = 5;
const WALK_BY_MARGIN_M = 10;
const WALK_BY_SPEED_MPS = 1.8;
const FLY_LOOP_MS = 45000;
const WALK_DOOR_DISTANCE_M = 10;
const WALK_PAUSE_MS = 2000;
const WALK_SPEED_MPS = 1.2;
const WALK_LOOK_RAD = (20 * Math.PI) / 180;
const WALK_PAN_MPS = 3;
const WALK_PAN_MIN_MS = 2600;
const WALK_PAN_MAX_MS = 8000;
const WALK_LOOK_MS = 2200;
const WALK_TURN_MS = 2800;
const WALK_FOV = 76;
// 90° is straight down. 80° sits just off that, tilted back toward the front.
const ISO_ELEVATION = (80 * Math.PI) / 180;
const EYE_LEVEL_ELEVATION = (45 * Math.PI) / 180;
// Vertical field of a moderate architectural lens. Near edges read larger than far ones.
const PERSPECTIVE_FOV = 38;

function pointInPolygon(p, pts) {
  if (!pts || pts.length < 3) return false;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const a = pts[i];
    const b = pts[j];
    const hit =
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y || 1e-12) + a.x;
    if (hit) inside = !inside;
  }
  return inside;
}

function pointInRoom(p, room) {
  return p.x >= room.x && p.x <= room.x + room.w && p.y >= room.y && p.y <= room.y + room.h;
}

function roomKind(room) {
  if (room?.kind === "bathroom") return "bathroom";
  if (room?.kind === "powder") return "powder";
  if (room?.kind === "laundry") return "laundry";
  if (room?.kind === "laundryRoom") return "laundryRoom";
  if (room?.kind === "kitchen") return "kitchen";
  if (room?.kind === "porch") return "porch";
  if (room?.kind === "living") return "living";
  if (room?.kind === "meals") return "meals";
  if (room?.kind === "office") return "office";
  if (room?.kind === "customRoom") return "customRoom";
  return "bedroom";
}

/** Walled rooms only. Kitchen uses the same hybrid boards as the living floor, with no separate outline. */
function interiorRooms(rooms) {
  return (rooms || []).filter((r) => {
    const kind = roomKind(r);
    return kind !== "porch" && kind !== "living" && kind !== "meals" && kind !== "kitchen";
  });
}

const COUCH_CUSHION_M = 0.8;
const COUCH_ARM_M = 0.1;
const COUCH_BACK_M = 0.15;
const COUCH_W_M = COUCH_CUSHION_M * 3 + COUCH_ARM_M * 2;
const COUCH_D_M = COUCH_CUSHION_M + COUCH_BACK_M;
const TV_UNIT_W_M = 1.8;
const TV_UNIT_D_M = 0.4;
const TV_W_M = 1.4;
const TV_D_M = 0.06;
const COFFEE_W_M = 1.2;
const COFFEE_D_M = 0.6;

function livingSetGeom3D(room) {
  const rot = roomRotation(room);
  const tvSide = rot === 90 ? "right" : rot === 180 ? "bottom" : rot === 270 ? "left" : "top";
  const frame = roomWallFrame(room, tvSide);
  const depth = tvSide === "left" || tvSide === "right" ? room.w : room.h;
  const c = frame.wallLen / 2;
  const box = (t0, t1, d0, d1) => wallBoxRect(frame.origin, frame.along, frame.inward, t0, t1, d0, d1);
  const type = ["2", "3", "L-right", "L-left"].includes(room?.couchType) ? room.couchType : "3";
  const isL = type === "L-right" || type === "L-left";
  const A = COUCH_ARM_M;
  const C = COUCH_CUSHION_M;
  const W = type === "2" ? A * 2 + C * 2 : isL ? A + C * 3 + COUCH_BACK_M : COUCH_W_M;
  const s0 = c - W / 2;
  const s1 = c + W / 2;
  const seatD0 = depth - COUCH_D_M;
  const seatD1 = depth - COUCH_BACK_M;
  const alongIsRight = frame.along.x * frame.inward.y - frame.along.y * frame.inward.x > 0;
  const lAtEnd = type === "L-right" ? alongIsRight : !alongIsRight;
  const tOf = (u) => (lAtEnd ? s0 + u : s1 - u);
  const ubox = (u0, u1, d0, d1) => box(tOf(u0), tOf(u1), d0, d1);
  const frontOver = 0.035;
  const backOver = 0.04;
  const seam = 0.03;
  const sideOver = 0.025;
  let seats;
  let cushions;
  let backs;
  let arms;
  let tableU;
  if (isL) {
    const retD0 = seatD0 - C - A;
    const cornerU = A + C * 2;
    seats = [
      ...[0, 1, 2].map((i) => ubox(A + i * C, A + (i + 1) * C, seatD0, seatD1)),
      ubox(cornerU, cornerU + C, retD0 + A, seatD0),
    ];
    cushions = [
      ...[0, 1, 2].map((i) =>
        ubox(
          A + i * C - (i === 0 ? sideOver : seam),
          A + (i + 1) * C + (i === 2 ? backOver : seam),
          seatD0 - frontOver,
          seatD1 + backOver
        )
      ),
      ubox(cornerU - frontOver, cornerU + C + backOver, retD0 + A - sideOver, seatD0 + seam),
    ];
    backs = [ubox(0, W, seatD1, depth), ubox(W - COUCH_BACK_M, W, retD0, seatD1)];
    arms = [ubox(0, A, seatD0, seatD1), ubox(cornerU, cornerU + C, retD0, retD0 + A)];
    tableU = cornerU / 2;
  } else {
    const n = type === "2" ? 2 : 3;
    seats = Array.from({ length: n }, (_, i) => ubox(A + i * C, A + (i + 1) * C, seatD0, seatD1));
    cushions = Array.from({ length: n }, (_, i) =>
      ubox(
        A + i * C - (i === 0 ? sideOver : seam),
        A + (i + 1) * C + (i === n - 1 ? sideOver : seam),
        seatD0 - frontOver,
        seatD1 + backOver
      )
    );
    backs = [ubox(0, W, seatD1, depth)];
    arms = [ubox(0, A, seatD0, seatD1), ubox(W - A, W, seatD0, seatD1)];
    tableU = W / 2;
  }
  const tableMid = (TV_UNIT_D_M + seatD0) / 2;
  const tableT = tOf(tableU);
  return {
    tvUnit: box(c - TV_UNIT_W_M / 2, c + TV_UNIT_W_M / 2, 0, TV_UNIT_D_M),
    tv: box(c - TV_W_M / 2, c + TV_W_M / 2, 0.1, 0.1 + TV_D_M),
    table: box(
      tableT - COFFEE_W_M / 2,
      tableT + COFFEE_W_M / 2,
      tableMid - COFFEE_D_M / 2,
      tableMid + COFFEE_D_M / 2
    ),
    seats,
    cushions,
    backs,
    arms,
    inward: frame.inward,
  };
}

function externalFrontDoor(doors) {
  return (doors || []).find((d) => d.external && d.inward && d.hinge && d.closed) || null;
}

function frontDoorOutward(door) {
  const ox = -(door?.inward?.x || 0);
  const oz = -(door?.inward?.y || 0);
  const len = Math.hypot(ox, oz);
  if (len < 1e-6) return null;
  return { x: ox / len, z: oz / len };
}

function frontDoorAzimuth(doors) {
  const outward = frontDoorOutward(externalFrontDoor(doors));
  if (!outward) return ISO_AZIMUTH;
  return Math.atan2(outward.x, outward.z);
}

// Yaw that puts the building's longer plan axis left-to-right in the picture,
// so the walls run horizontal (rotate the image 90° and they run vertical).
function planCardinalAzimuth(metres) {
  const pts = metres || [];
  if (pts.length < 2) return 0;
  let bestLen = 0;
  let dx = 1;
  let dy = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey);
    if (len > bestLen) {
      bestLen = len;
      dx = ex;
      dy = ey;
    }
  }
  const edge = Math.hypot(dx, dy) || 1;
  const ux = dx / edge;
  const uy = dy / edge;
  const px = -uy;
  const py = ux;
  let minU = Infinity;
  let maxU = -Infinity;
  let minP = Infinity;
  let maxP = -Infinity;
  for (const p of pts) {
    const u = p.x * ux + p.y * uy;
    const v = p.x * px + p.y * py;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minP) minP = v;
    if (v > maxP) maxP = v;
  }
  const hx = maxU - minU >= maxP - minP ? ux : px;
  const hy = maxU - minU >= maxP - minP ? uy : py;
  return Math.atan2(-hy, hx);
}

function wrapAngle(delta) {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function walkHeading(dx, dz) {
  return Math.atan2(-dx, -dz);
}

function mirroredSplineEnd(a, b) {
  return { x: a.x * 2 - b.x, y: a.y * 2 - b.y };
}

/** Centripetal Catmull-Rom. t = 0 is p1 and t = 1 is p2, so the curve hits both. */
function catmullRom2D(p0, p1, p2, p3, t) {
  if (t <= 0) return { x: p1.x, y: p1.y };
  if (t >= 1) return { x: p2.x, y: p2.y };
  const alpha = 0.5;
  const span = (a, b) => Math.pow(Math.hypot(b.x - a.x, b.y - a.y), alpha);
  const t0 = 0;
  let t1 = t0 + span(p0, p1);
  let t2 = t1 + span(p1, p2);
  let t3 = t2 + span(p2, p3);
  if (t1 - t0 < 1e-4) t1 = t0 + 1e-4;
  if (t2 - t1 < 1e-4) t2 = t1 + 1e-4;
  if (t3 - t2 < 1e-4) t3 = t2 + 1e-4;
  const u = t1 + (t2 - t1) * t;
  const mix = (a, b, ta, tb) => {
    const f = (u - ta) / (tb - ta);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  };
  const a1 = mix(p0, p1, t0, t1);
  const a2 = mix(p1, p2, t1, t2);
  const a3 = mix(p2, p3, t2, t3);
  const b1 = mix(a1, a2, t0, t2);
  const b2 = mix(a2, a3, t1, t3);
  return mix(b1, b2, t1, t2);
}

/** Plan points {x, y} joined by one spline that passes through each of them. */
export function walkSplinePlanPoints(points) {
  const src = (points || []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
  if (src.length < 2) return src.map((p) => ({ x: p.x, y: p.y }));
  const out = [];
  for (let i = 0; i < src.length - 1; i += 1) {
    const p0 = i === 0 ? mirroredSplineEnd(src[0], src[1]) : src[i - 1];
    const p1 = src[i];
    const p2 = src[i + 1];
    const p3 = i + 2 < src.length ? src[i + 2] : mirroredSplineEnd(src[src.length - 1], src[src.length - 2]);
    const chord = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const steps = Math.max(6, Math.ceil(chord / 0.12));
    const start = out.length === 0 ? 0 : 1;
    for (let s = start; s <= steps; s += 1) {
      const at = s / steps;
      const point = catmullRom2D(p0, p1, p2, p3, at);
      out.push({
        x: point.x,
        y: point.y,
        node: at === 0 ? i : at === 1 ? i + 1 : -1,
      });
    }
  }
  return out;
}

function pushWalkSample(samples, point, az) {
  const prev = samples[samples.length - 1];
  const seg = prev ? Math.hypot(point.x - prev.x, point.z - prev.z) : 0;
  if (prev && seg < 0.012) {
    prev.az = az;
    return;
  }
  samples.push({
    x: point.x,
    y: point.y,
    z: point.z,
    az,
    dist: (prev ? prev.dist : 0) + seg,
  });
}

function splineWalkSamples(nodes) {
  const plan = nodes.map((node) => ({
    x: node.pos.x,
    y: node.pos.z,
    kind: node.kind,
    eyeY: node.pos.y,
  }));
  const curve = walkSplinePlanPoints(plan);
  const samples = [];
  for (const point of curve) {
    const node = point.node >= 0 ? plan[point.node] : null;
    pushWalkSample(
      samples,
      { x: point.x, y: node?.eyeY ?? plan[0].eyeY, z: point.y },
      0
    );
    if (node) samples[samples.length - 1].kind = node.kind;
  }
  for (let i = 0; i < samples.length; i += 1) {
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    samples[i].az =
      Math.hypot(dx, dz) > 1e-4 ? walkHeading(dx, dz) : prev.az || 0;
  }
  return samples;
}

function rebaseWalkChunk(chunk) {
  const origin = chunk[0]?.dist || 0;
  return chunk.map((sample) => ({ ...sample, dist: sample.dist - origin }));
}

function sampleWalkPath(samples, dist) {
  if (!samples.length) return null;
  if (dist <= 0) return samples[0];
  const last = samples[samples.length - 1];
  if (dist >= last.dist) return last;
  let i = 1;
  while (i < samples.length && samples[i].dist < dist) i += 1;
  const b = samples[i];
  const a = samples[i - 1];
  const span = Math.max(1e-6, b.dist - a.dist);
  const u = (dist - a.dist) / span;
  return {
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u,
    z: a.z + (b.z - a.z) * u,
    az: a.az + wrapAngle(b.az - a.az) * u,
  };
}

// Parameter along the camera path (0–1) where it crosses the door opening.
function pathCrossDoor(fromX, fromZ, toX, toZ, hingeX, hingeZ, closedX, closedZ) {
  const rx = closedX - hingeX;
  const rz = closedZ - hingeZ;
  const sx = toX - fromX;
  const sz = toZ - fromZ;
  const rxs = rx * sz - rz * sx;
  if (Math.abs(rxs) < 1e-8) return null;
  const qpx = fromX - hingeX;
  const qpz = fromZ - hingeZ;
  const t = (qpx * sz - qpz * sx) / rxs;
  const u = (qpx * rz - qpz * rx) / rxs;
  const doorLen = Math.hypot(rx, rz) || 1;
  const slack = 0.3 / doorLen;
  if (t < -slack || t > 1 + slack) return null;
  if (u < -0.01 || u > 1.01) return null;
  return Math.max(0, Math.min(1, u));
}

/** Circle radius: plan centre to the furthest corner, plus a margin. Scene XZ, centre subtracted. */
function orbitRadius(outer, cx, cz, margin) {
  let furthest = 0;
  for (const p of outer || []) {
    furthest = Math.max(furthest, Math.hypot(p.x - cx, p.y - cz));
  }
  return furthest + margin;
}

function flybyRadius(outer, cx, cz) {
  return orbitRadius(outer, cx, cz, FLY_CORNER_MARGIN_M);
}

function ringBounds(pts) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts || []) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}

function cropCanvasWhitespace(source, threshold = 248) {
  const w = source.width;
  const h = source.height;
  if (!(w > 1) || !(h > 1)) return source;
  const tmp = document.createElement("canvas");
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext("2d");
  if (!ctx) return source;
  ctx.drawImage(source, 0, 0);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const a = pixels[i + 3];
      if (a < 8) continue;
      if (pixels[i] >= threshold && pixels[i + 1] >= threshold && pixels[i + 2] >= threshold) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX) return source;
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  if (cw >= w - 1 && ch >= h - 1) return source;
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  const outCtx = out.getContext("2d");
  if (!outCtx) return source;
  outCtx.drawImage(source, minX, minY, cw, ch, 0, 0, cw, ch);
  return out;
}

function ringSignedArea(pts) {
  let sum = 0;
  for (let i = 0; i < (pts?.length || 0); i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum;
}

function inwardNormal(a, b, ring) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const nl = Math.hypot(dx, dy) || 1;
  const ccw = ringSignedArea(ring) >= 0;
  return {
    nx: (ccw ? -dy : dy) / nl,
    ny: (ccw ? dx : -dx) / nl,
    mx: (a.x + b.x) / 2,
    my: (a.y + b.y) / 2,
  };
}

function disposeObject(root) {
  root.traverse((child) => {
    child.geometry?.dispose?.();
    const mats = child.material;
    if (!mats) return;
    (Array.isArray(mats) ? mats : [mats]).forEach((m) => {
      if (m.userData?.shared) return;
      m.map?.dispose?.();
      m.dispose?.();
    });
  });
}

function addOutlined(parent, geometry, material, lineMat, x, y, z, rotY = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), lineMat);
  mesh.add(lines);
  parent.add(mesh);
  return mesh;
}

// One continuous wall (any length, any axis) with rectangular door openings
// cut out of it. Built as a single shape, so corners and junctions have no
// internal seam lines; only the real outer edges are outlined.
function addWallRun(parent, x0, z0, x1, z1, thickness, openings, fill, lineMat, extend0 = 0, extend1 = 0) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 0.04) return null;
  const ux = dx / len;
  const uz = dz / len;
  const px = -uz;
  const pz = ux;
  // Pull each end past the vertex so an inside bend (re-entrant corner) is
  // solid. Convex corners already overlap, so those ends stay put.
  const cap = Math.max(0, len - 0.05);
  const e0 = Math.min(Math.max(0, extend0) || 0, cap);
  const e1 = Math.min(Math.max(0, extend1) || 0, Math.max(0, cap - e0));
  const total = len + e0 + e1;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(total, 0);
  shape.lineTo(total, WALL_H);
  shape.lineTo(0, WALL_H);
  shape.closePath();
  const holes = [];
  for (const o of openings || []) {
    const lo = Math.max(0, Math.min(o.lo, o.hi) + e0);
    const hi = Math.min(total, Math.max(o.lo, o.hi) + e0);
    if (hi - lo < 0.05) continue;
    const y0 = Number.isFinite(o.y0) ? o.y0 : 0;
    const y1 = Number.isFinite(o.y1) ? o.y1 : PLAN_DOOR_H;
    if (y1 - y0 < 0.05) continue;
    const hole = new THREE.Path();
    hole.moveTo(lo, y0);
    hole.lineTo(hi, y0);
    hole.lineTo(hi, y1);
    hole.lineTo(lo, y1);
    hole.closePath();
    shape.holes.push(hole);
    holes.push({ lo, hi });
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness / 2);
  const sx = x0 - ux * e0;
  const sz = z0 - uz * e0;
  const ex = x1 + ux * e1;
  const ez = z1 + uz * e1;
  const mesh = addOutlined(parent, geo, fill, lineMat, sx, 0, sz, Math.atan2(-dz, dx));
  if (mesh) {
    mesh.userData.wallSeg = {
      ax: sx,
      az: sz,
      bx: ex,
      bz: ez,
      halfT: thickness / 2,
      y0: 0,
      y1: WALL_H,
    };
    mesh.userData.wallFrame = { ux, uz, px, pz, holes };
  }
  return mesh;
}

function addBox(parent, w, h, d, x, y, z, fill, lineMat, rotY = 0) {
  const bw = Math.max(0.04, Math.abs(w) || 0.04);
  const bh = Math.max(0.04, Math.abs(h) || 0.04);
  const bd = Math.max(0.04, Math.abs(d) || 0.04);
  return addOutlined(parent, new THREE.BoxGeometry(bw, bh, bd), fill, lineMat, x, y, z, rotY);
}

function addLooseBox(parent, w, h, d, x, y, z, fill, lineMat) {
  if (w < 0.008 || h < 0.008 || d < 0.008) return null;
  return addOutlined(parent, new THREE.BoxGeometry(w, h, d), fill, lineMat, x, y, z);
}

function addStoneTop(parent, w, d, x, y, z, material, lineMat) {
  const bw = Math.max(0.012, Math.abs(w) || 0.012);
  const bd = Math.max(0.012, Math.abs(d) || 0.012);
  const bh = BENCH_TOP_M;
  const geo = new THREE.BoxGeometry(bw, bh, bd);
  const uv = geo.attributes.uv;
  const tile = 0.85;
  const scales = [
    [bd / tile, bh / tile],
    [bd / tile, bh / tile],
    [bw / tile, bd / tile],
    [bw / tile, bd / tile],
    [bw / tile, bh / tile],
    [bw / tile, bh / tile],
  ];
  for (let f = 0; f < 6; f += 1) {
    const su = scales[f][0];
    const sv = scales[f][1];
    for (let i = 0; i < 4; i += 1) {
      const idx = f * 4 + i;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  return addOutlined(parent, geo, material, lineMat, x, y, z);
}

function roomRotation(room) {
  const n = ((Number(room?.rot) || 0) % 360 + 360) % 360;
  if (n === 90 || n === 180 || n === 270) return n;
  return 0;
}

function rotatedLocalRect(room, rect) {
  const rot = roomRotation(room);
  const uw = rot === 90 || rot === 270 ? room.h : room.w;
  const uh = rot === 90 || rot === 270 ? room.w : room.h;
  const cx = uw / 2;
  const cy = uh / 2;
  const corners = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.w, y: rect.y },
    { x: rect.x + rect.w, y: rect.y + rect.h },
    { x: rect.x, y: rect.y + rect.h },
  ].map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    let rdx = dx;
    let rdy = dy;
    if (rot === 90) {
      rdx = -dy;
      rdy = dx;
    } else if (rot === 180) {
      rdx = -dx;
      rdy = -dy;
    } else if (rot === 270) {
      rdx = dy;
      rdy = -dx;
    }
    return { x: rdx, y: rdy };
  });
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    x: room.x + room.w / 2 + minX,
    y: room.y + room.h / 2 + minY,
    w: Math.max(...xs) - minX,
    h: Math.max(...ys) - minY,
  };
}

function rotatedLocalPoint(room, p) {
  const rot = roomRotation(room);
  const uw = rot === 90 || rot === 270 ? room.h : room.w;
  const uh = rot === 90 || rot === 270 ? room.w : room.h;
  const dx = p.x - uw / 2;
  const dy = p.y - uh / 2;
  let rdx = dx;
  let rdy = dy;
  if (rot === 90) {
    rdx = -dy;
    rdy = dx;
  } else if (rot === 180) {
    rdx = -dx;
    rdy = -dy;
  } else if (rot === 270) {
    rdx = dy;
    rdy = -dx;
  }
  return { x: room.x + room.w / 2 + rdx, y: room.y + room.h / 2 + rdy };
}

function rotatedLocalVec(room, v) {
  const rot = roomRotation(room);
  if (rot === 90) return { x: -v.y, y: v.x };
  if (rot === 180) return { x: -v.x, y: -v.y };
  if (rot === 270) return { x: v.y, y: -v.x };
  return { x: v.x, y: v.y };
}

function subtractRect(outer, hole) {
  if (!outer || !hole) return outer ? [outer] : [];
  const ix0 = Math.max(outer.x, hole.x);
  const iy0 = Math.max(outer.y, hole.y);
  const ix1 = Math.min(outer.x + outer.w, hole.x + hole.w);
  const iy1 = Math.min(outer.y + outer.h, hole.y + hole.h);
  if (ix1 - ix0 < 0.02 || iy1 - iy0 < 0.02) return [outer];
  const parts = [];
  if (iy0 - outer.y > 0.012) parts.push({ x: outer.x, y: outer.y, w: outer.w, h: iy0 - outer.y });
  if (outer.y + outer.h - iy1 > 0.012) {
    parts.push({ x: outer.x, y: iy1, w: outer.w, h: outer.y + outer.h - iy1 });
  }
  if (ix0 - outer.x > 0.012) parts.push({ x: outer.x, y: iy0, w: ix0 - outer.x, h: iy1 - iy0 });
  if (outer.x + outer.w - ix1 > 0.012) {
    parts.push({ x: ix1, y: iy0, w: outer.x + outer.w - ix1, h: iy1 - iy0 });
  }
  return parts;
}

function kitchenLayoutKind(room) {
  const v = String(room?.kitchenLayout || "")
    .toLowerCase()
    .replace(/[_\s]+/g, "-");
  if (
    v === "cbar-right" ||
    v === "c-bar-right" ||
    v === "cshape-bar-right" ||
    v === "c-shape-bar-right" ||
    v === "wrap-c-right"
  ) {
    return "cbar-right";
  }
  if (
    v === "cbar-left" ||
    v === "c-bar-left" ||
    v === "cshape-bar-left" ||
    v === "c-shape-bar-left" ||
    v === "wrap-c-left"
  ) {
    return "cbar-left";
  }
  if (v === "cshape" || v === "c-shape" || v === "c" || v === "ushape" || v === "u-shape") {
    return "cshape";
  }
  if (
    v === "bar-right" ||
    v === "breakfast-right" ||
    v === "u-right" ||
    v === "wrap-right"
  ) {
    return "bar-right";
  }
  if (
    v === "bar-left" ||
    v === "breakfast-left" ||
    v === "u-left" ||
    v === "wrap-left" ||
    v === "bar" ||
    v === "breakfast"
  ) {
    return "bar-left";
  }
  if (v === "lshape-right" || v === "l-shape-right" || v === "l-right" || v === "lright") {
    return "lshape-right";
  }
  if (
    v === "lshape" ||
    v === "l-shape" ||
    v === "l" ||
    v === "lshape-left" ||
    v === "l-shape-left" ||
    v === "l-left" ||
    v === "lleft"
  ) {
    return "lshape-left";
  }
  if (v === "island") return "island";
  if (v === "custom") return "custom";
  return "galley";
}

/** Drawn custom bench pieces, stored in unrotated room-local metres. */
function customKitchenSegments3D(room) {
  const segs = room?.kitchenCustomBench?.segs;
  return Array.isArray(segs) ? segs : [];
}

function kitchenHasLeftReturn(kind) {
  return (
    kind === "lshape-left" ||
    kind === "bar-left" ||
    kind === "cshape" ||
    kind === "cbar-left" ||
    kind === "cbar-right"
  );
}

function kitchenHasRightReturn(kind) {
  return (
    kind === "lshape-right" ||
    kind === "bar-right" ||
    kind === "cshape" ||
    kind === "cbar-left" ||
    kind === "cbar-right"
  );
}

function kitchenHasWrap(kind) {
  return kind === "bar-left" || kind === "bar-right" || kind === "cbar-left" || kind === "cbar-right";
}

function kitchenWrapSide(kind) {
  return kind === "bar-right" || kind === "cbar-right" ? "right" : "left";
}

function roomLayoutLongIsX(room) {
  if (room?.layoutLongIsX === true) return true;
  if (room?.layoutLongIsX === false) return false;
  const rot = roomRotation(room);
  const w = rot === 90 || rot === 270 ? room.h : room.w;
  const h = rot === 90 || rot === 270 ? room.w : room.h;
  return w >= h;
}

function kitchenAlongLen(w, h, longIsX) {
  return longIsX ? w : h;
}

function defaultKitchenRun(along, kind, side, longIsX) {
  const min = 0.9;
  const half = Math.max(min, along * 0.5);
  if (kind === "island") {
    const t0 = Math.max(0, (along - half) / 2);
    return { t0, t1: Math.min(along, t0 + half) };
  }
  const fromStart = (longIsX && side === "left") || (!longIsX && side === "right");
  if (fromStart) return { t0: 0, t1: Math.min(along, half) };
  return { t0: Math.max(0, along - half), t1: along };
}

function kitchenRunRange(room, w, h, longIsX, kind, side) {
  const along = kitchenAlongLen(w, h, longIsX);
  const min = 0.9;
  const stored0 = Number(room?.kitchenRun0);
  const stored1 = Number(room?.kitchenRun1);
  let t0;
  let t1;
  if (Number.isFinite(stored0) && Number.isFinite(stored1) && stored1 - stored0 >= min - 1e-6) {
    t0 = stored0;
    t1 = stored1;
  } else {
    const d = defaultKitchenRun(along, kind, side, longIsX);
    t0 = d.t0;
    t1 = d.t1;
  }
  t0 = Math.max(0, Math.min(t0, along - min));
  t1 = Math.max(t0 + min, Math.min(along, t1));
  return { t0, t1, along };
}

function kitchenWorkBenches(room) {
  const rot = roomRotation(room);
  const w = rot === 90 || rot === 270 ? room.h : room.w;
  const h = rot === 90 || rot === 270 ? room.w : room.h;
  const depth = BENCH_DEPTH_M;
  const barDepth = BENCH_BAR_M;
  const longIsX = roomLayoutLongIsX(room);
  const kind = kitchenLayoutKind(room);
  if (kind === "custom") {
    return customKitchenSegments3D(room).map((s, i) => ({
      id: `c${i}`,
      group: "run",
      alongAxis: s.alongX ? "x" : "y",
      wall: s.wall === "minX" || s.wall === "minY" ? "min" : "max",
      ...s.rect,
      along0: s.t0,
      along1: s.t1,
    }));
  }
  const barFits = longIsX
    ? h >= depth + barDepth + BENCH_CLEAR_M
    : w >= depth + barDepth + BENCH_CLEAR_M;
  const benches = [];
  const main = longIsX
    ? { id: "main", group: "run", alongAxis: "x", wall: "max", x: 0, y: h - depth, w, h: depth, along0: 0, along1: w }
    : { id: "main", group: "run", alongAxis: "y", wall: "min", x: 0, y: 0, w: depth, h, along0: 0, along1: h };
  benches.push(main);
  if (kitchenHasLeftReturn(kind)) {
    if (longIsX) {
      benches.push({
        id: kitchenHasRightReturn(kind) ? "return-left" : "return",
        group: "run",
        alongAxis: "y",
        wall: "min",
        x: 0,
        y: 0,
        w: depth,
        h: Math.max(0, h - depth),
        along0: 0,
        along1: Math.max(0, h - depth),
      });
    } else {
      benches.push({
        id: kitchenHasRightReturn(kind) ? "return-left" : "return",
        group: "run",
        alongAxis: "x",
        wall: "max",
        x: depth,
        y: h - depth,
        w: Math.max(0, w - depth),
        h: depth,
        along0: depth,
        along1: w,
      });
    }
  }
  if (kitchenHasRightReturn(kind)) {
    if (longIsX) {
      benches.push({
        id: kitchenHasLeftReturn(kind) ? "return-right" : "return",
        group: "run",
        alongAxis: "y",
        wall: "max",
        x: w - depth,
        y: 0,
        w: depth,
        h: Math.max(0, h - depth),
        along0: 0,
        along1: Math.max(0, h - depth),
      });
    } else {
      benches.push({
        id: kitchenHasLeftReturn(kind) ? "return-right" : "return",
        group: "run",
        alongAxis: "x",
        wall: "min",
        x: depth,
        y: 0,
        w: Math.max(0, w - depth),
        h: depth,
        along0: depth,
        along1: w,
      });
    }
  }
  if (kitchenHasWrap(kind) && barFits) {
    const run = kitchenRunRange(room, w, h, longIsX, kind, kitchenWrapSide(kind));
    if (longIsX) {
      benches.push({
        id: "bar",
        group: "bar",
        alongAxis: "x",
        wall: "min",
        x: run.t0,
        y: 0,
        w: Math.max(0.01, run.t1 - run.t0),
        h: barDepth,
        along0: run.t0,
        along1: run.t1,
      });
    } else {
      benches.push({
        id: "bar",
        group: "bar",
        alongAxis: "y",
        wall: "max",
        x: w - barDepth,
        y: run.t0,
        w: barDepth,
        h: Math.max(0.01, run.t1 - run.t0),
        along0: run.t0,
        along1: run.t1,
      });
    }
  }
  if (kind === "island") {
    const run = kitchenRunRange(room, w, h, longIsX, kind, "left");
    if (longIsX) {
      const y = Math.max(0, h - depth - BENCH_CLEAR_M - depth);
      benches.push({
        id: "island",
        group: "island",
        alongAxis: "x",
        wall: "min",
        x: run.t0,
        y,
        w: Math.max(0.01, run.t1 - run.t0),
        h: depth,
        along0: run.t0,
        along1: run.t1,
      });
    } else {
      const x = Math.min(w - depth, depth + BENCH_CLEAR_M);
      benches.push({
        id: "island",
        group: "island",
        alongAxis: "y",
        wall: "max",
        x,
        y: run.t0,
        w: depth,
        h: Math.max(0.01, run.t1 - run.t0),
        along0: run.t0,
        along1: run.t1,
      });
    }
  }
  return benches.filter((b) => b.along1 - b.along0 >= 0.2);
}

function cookLocalOnBench(bench, along) {
  const half = COOKTOP_M / 2;
  const t = Math.max(bench.along0 + half, Math.min(bench.along1 - half, along));
  if (bench.alongAxis === "x") {
    return { x: t - half, y: bench.y + (bench.h - COOKTOP_M) / 2, w: COOKTOP_M, h: COOKTOP_M };
  }
  return { x: bench.x + (bench.w - COOKTOP_M) / 2, y: t - half, w: COOKTOP_M, h: COOKTOP_M };
}

function pantryLocalOnBench(bench, along) {
  const size = PANTRY_M;
  const work = BENCH_DEPTH_M;
  const pad = (work - size) / 2;
  if (bench.alongAxis === "x") {
    const y = bench.wall === "max" ? bench.y + bench.h - pad - size : bench.y + pad;
    return { x: along, y, w: size, h: size };
  }
  const x = bench.wall === "min" ? bench.x + pad : bench.x + bench.w - pad - size;
  return { x, y: along, w: size, h: size };
}

function fridgeLocalOnBench(bench, along) {
  const a = FRIDGE_ALONG_M;
  const d = FRIDGE_ACROSS_M;
  const work = BENCH_DEPTH_M;
  const extra = d - work;
  if (bench.alongAxis === "x") {
    if (bench.wall === "max") return { x: along, y: bench.y - extra, w: a, h: d };
    return { x: along, y: bench.y + bench.h - work, w: a, h: d };
  }
  if (bench.wall === "min") return { x: bench.x + bench.w - work, y: along, w: d, h: a };
  return { x: bench.x - extra, y: along, w: d, h: a };
}

function sinkRectOnBench(bench, along) {
  const inset = (BENCH_DEPTH_M - SINK_ACROSS_M) / 2;
  const t0 = Math.max(bench.along0, Math.min(bench.along1 - SINK_ALONG_M, along));
  const t = Math.max(bench.along0, Math.min(bench.along1 - SINK_ALONG_M, t0 + SINK_RIGHT_M));
  if (bench.alongAxis === "x" && bench.wall === "min") {
    const front = bench.y + bench.h - inset;
    return { x: t, y: front - SINK_ACROSS_M, w: SINK_ALONG_M, h: SINK_ACROSS_M };
  }
  if (bench.alongAxis === "x") {
    const front = bench.y + inset;
    return { x: t, y: front, w: SINK_ALONG_M, h: SINK_ACROSS_M };
  }
  if (bench.wall === "min") {
    const front = bench.x + bench.w - inset;
    return { x: front - SINK_ACROSS_M, y: t, w: SINK_ACROSS_M, h: SINK_ALONG_M };
  }
  const front = bench.x + inset;
  return { x: front, y: t, w: SINK_ACROSS_M, h: SINK_ALONG_M };
}

function resolveKitchenAppliance(room, type) {
  const benches = kitchenWorkBenches(room);
  if (!benches.length) return null;
  const main = benches.find((b) => b.id === "main") || benches[0];
  const fieldB =
    type === "cook" ? "cookBench" : type === "pantry" ? "pantryBench" : type === "fridge" ? "fridgeBench" : "sinkBench";
  const fieldA =
    type === "cook" ? "cookAlong" : type === "pantry" ? "pantryAlong" : type === "fridge" ? "fridgeAlong" : "sinkAlong";
  const storedB = String(room?.[fieldB] || "");
  const storedA = Number(room?.[fieldA]);
  let bench = benches.find((b) => b.id === storedB) || null;
  if (bench && Number.isFinite(storedA)) return { bench, along: storedA };
  if (type === "cook") {
    return { bench: main, along: main.along0 + 0.2 + COOKTOP_M / 2 };
  }
  if (type === "pantry") {
    return { bench: main, along: Math.max(main.along0, main.along1 - PANTRY_M) };
  }
  if (type === "fridge") {
    return { bench: main, along: main.along0 };
  }
  const cook = resolveKitchenAppliance(room, "cook");
  if (cook && cook.bench.id === main.id) {
    const cookStart = Number.isFinite(Number(room?.cookAlong)) ? cook.along : cook.along - COOKTOP_M / 2;
    const after = cookStart + COOKTOP_M + 0.12;
    return {
      bench: main,
      along: Math.max(main.along0, Math.min(main.along1 - SINK_ALONG_M, after)),
    };
  }
  return {
    bench: main,
    along: Math.max(main.along0, Math.min(main.along1 - SINK_ALONG_M, main.along0 + 0.2)),
  };
}

function kitchenCookRect(room) {
  const placed = resolveKitchenAppliance(room, "cook");
  if (!placed) return { x: room.x, y: room.y, w: COOKTOP_M, h: COOKTOP_M };
  return rotatedLocalRect(room, cookLocalOnBench(placed.bench, placed.along));
}

function sinkWallSpec(room) {
  const placed = resolveKitchenAppliance(room, "sink");
  if (!placed?.bench) return null;
  const bench = placed.bench;
  const rect = sinkRectOnBench(bench, placed.along);
  const scx = rect.x + rect.w / 2;
  const scy = rect.y + rect.h / 2;
  let point;
  let along;
  let outward;
  if (bench.alongAxis === "x") {
    const y = bench.wall === "min" ? bench.y : bench.y + bench.h;
    point = { x: scx, y };
    along = { x: 1, y: 0 };
    outward = { x: 0, y: bench.wall === "min" ? -1 : 1 };
  } else {
    const x = bench.wall === "min" ? bench.x : bench.x + bench.w;
    point = { x, y: scy };
    along = { x: 0, y: 1 };
    outward = { x: bench.wall === "min" ? -1 : 1, y: 0 };
  }
  return {
    point: rotatedLocalPoint(room, point),
    along: rotatedLocalVec(room, along),
    outward: rotatedLocalVec(room, outward),
  };
}

function nearestSinkWallEdge(pts, point, along, outward) {
  const al = Math.hypot(along.x, along.y) || 1;
  const ax = along.x / al;
  const ay = along.y / al;
  const ol = Math.hypot(outward.x, outward.y) || 1;
  const ox = outward.x / ol;
  const oy = outward.y / ol;
  let best = null;
  const n = pts?.length || 0;
  for (let i = 0; i < n; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.4) continue;
    const ux = dx / len;
    const uy = dy / len;
    if (Math.abs(ux * ax + uy * ay) < 0.85) continue;
    const rawT = (point.x - a.x) * ux + (point.y - a.y) * uy;
    const t = Math.max(0, Math.min(len, rawT));
    const px = a.x + ux * t;
    const py = a.y + uy * t;
    const vx = px - point.x;
    const vy = py - point.y;
    if (vx * ox + vy * oy < -0.15) continue;
    const dist = Math.hypot(vx, vy);
    if (!best || dist < best.dist) best = { index: i, t, len, dist };
  }
  if (!best || best.dist > 1.2) return null;
  return best;
}

function windowSpanOnEdge(len, centerT, blocked) {
  // Same width as the sink, centred on it. Do not slide it along the wall —
  // that is what put the window over the fridge, pantry, or a door.
  const width = SINK_ALONG_M;
  let lo = centerT - width / 2;
  let hi = centerT + width / 2;
  lo = Math.max(0, lo);
  hi = Math.min(len, hi);
  for (const block of blocked || []) {
    if (hi <= block.lo + 0.01 || lo >= block.hi - 0.01) continue;
    const keepLeft = block.lo - lo;
    const keepRight = hi - block.hi;
    if (keepLeft >= keepRight && keepLeft >= 0.25) hi = block.lo;
    else if (keepRight >= 0.25) lo = block.hi;
    else return null;
  }
  if (hi - lo < 0.25) return null;
  return { lo, hi, y0: WINDOW_HEAD_M - WINDOW_H_M, y1: WINDOW_HEAD_M, window: true };
}

function sinkWindowsForEdge(rooms, outer, edgeIndex, blocked) {
  const out = [];
  for (const room of rooms || []) {
    if (roomKind(room) !== "kitchen") continue;
    const spec = sinkWallSpec(room);
    if (!spec) continue;
    const edge = nearestSinkWallEdge(outer, spec.point, spec.along, spec.outward);
    if (!edge || edge.index !== edgeIndex) continue;
    const span = windowSpanOnEdge(edge.len, edge.t, blocked);
    if (span) out.push(span);
  }
  return out;
}

const BED_WIN_EMPTY_W = 1.51;
const BED_WIN_EMPTY_H = 1.81;
const BED_WIN_BED_W = 1.81;
const BED_WIN_BED_H = 0.45;
const BED_WIN_MARGIN = 0.05;
const OPPOSITE_SIDE = { top: "bottom", bottom: "top", left: "right", right: "left" };

function bedroomBedSide(room) {
  const stored = room?.bedSide;
  if (stored === "top" || stored === "right" || stored === "bottom" || stored === "left") return stored;
  return room.w >= room.h ? "top" : "left";
}

function bedAlongLenOf(room) {
  return room?.bedStyle === "single" ? BED_SINGLE_M : BED_SHORT_M;
}

function bedsideOf(room) {
  if (room?.bedside === "right" || room?.bedside === "none") return room.bedside;
  return "left";
}

function bedStartIsLeft(frame) {
  const leftX = -frame.inward.y;
  const leftY = frame.inward.x;
  return -frame.along.x * leftX + -frame.along.y * leftY > 0;
}

function bedsideClampKey(room, frame) {
  if (room?.bedStyle !== "single") return "both";
  const which = bedsideOf(room);
  if (which === "none") return "none";
  const startIsLeft = bedStartIsLeft(frame);
  if (which === "left") return startIsLeft ? "start" : "end";
  return startIsLeft ? "end" : "start";
}

function bedroomBedAlong(room, side) {
  const frame = roomWallFrame(room, side);
  const alongLen = bedAlongLenOf(room);
  const storedAlong = Number(room?.bedAlong);
  return clampBedAlong(
    frame.wallLen,
    Number.isFinite(storedAlong) ? storedAlong : (frame.wallLen - alongLen) / 2,
    alongLen,
    bedsideClampKey(room, frame)
  );
}

function pointOnFrame(frame, p) {
  return {
    along: (p.x - frame.origin.x) * frame.along.x + (p.y - frame.origin.y) * frame.along.y,
    across: (p.x - frame.origin.x) * frame.inward.x + (p.y - frame.origin.y) * frame.inward.y,
  };
}

function doorSpanOnSide(frame, door) {
  if (!door?.hinge || !door.closed) return null;
  const h = pointOnFrame(frame, door.hinge);
  const c = pointOnFrame(frame, door.closed);
  if (Math.abs(h.across) > 0.2 || Math.abs(c.across) > 0.2) return null;
  const lo = Math.min(h.along, c.along);
  const hi = Math.max(h.along, c.along);
  if (hi < 0.05 || lo > frame.wallLen - 0.05) return null;
  return { lo: lo - 0.05, hi: hi + 0.05 };
}

function doorSideOfRoom(room, door) {
  if (!door) return null;
  for (const side of ["top", "right", "bottom", "left"]) {
    if (doorSpanOnSide(roomWallFrame(room, side), door)) return side;
  }
  return null;
}

function bedroomDoor(room, doors) {
  const stored = room?.doorSide;
  let fallback = null;
  for (const door of doors || []) {
    if (!door?.open || !door.hinge || !door.closed) continue;
    const inside =
      door.open.x >= room.x - 0.08 &&
      door.open.x <= room.x + room.w + 0.08 &&
      door.open.y >= room.y - 0.08 &&
      door.open.y <= room.y + room.h + 0.08;
    if (!inside) continue;
    if (stored && doorSideOfRoom(room, door) === stored) return door;
    if (!fallback) fallback = door;
  }
  return fallback;
}

function bedroomRobeSide(room, door) {
  const kind = roomKind(room);
  if (kind === "office") return null;
  if (kind === "customRoom" && !room?.customIncludeRobe) return null;
  const stored = room?.robeSide;
  if (stored === "top" || stored === "right" || stored === "bottom" || stored === "left") return stored;
  const doorSide = doorSideOfRoom(room, door);
  if (doorSide === "top" || doorSide === "bottom") return "left";
  if (doorSide === "right") return "top";
  if (doorSide === "left") return "bottom";
  return room.w >= room.h ? "left" : "bottom";
}

function sideExternalEdge(outer, frame) {
  const mid = {
    x: frame.origin.x + frame.along.x * (frame.wallLen / 2),
    y: frame.origin.y + frame.along.y * (frame.wallLen / 2),
  };
  const edge = nearestSinkWallEdge(outer, mid, frame.along, {
    x: -frame.inward.x,
    y: -frame.inward.y,
  });
  if (!edge || edge.dist > 0.4) return null;
  return edge;
}

function spansMinus(spans, block) {
  const next = [];
  for (const [a, b] of spans) {
    if (block.hi <= a + 0.001 || block.lo >= b - 0.001) {
      next.push([a, b]);
      continue;
    }
    if (block.lo > a + 0.001) next.push([a, Math.min(b, block.lo)]);
    if (block.hi < b - 0.001) next.push([Math.max(a, block.hi), b]);
  }
  return next;
}

function longestWindowFit(wallLen, width, blocks) {
  let spans = [[BED_WIN_MARGIN, Math.max(BED_WIN_MARGIN, wallLen - BED_WIN_MARGIN)]];
  for (const block of blocks) spans = spansMinus(spans, block);
  spans = spans.filter(([a, b]) => b - a >= width - 0.001);
  if (!spans.length) return null;
  spans.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
  const [a, b] = spans[0];
  const lo = a + (b - a - width) / 2;
  return { lo, hi: lo + width };
}

function fitWindowNear(wallLen, width, preferLo, blocks) {
  let lo = preferLo;
  let hi = lo + width;
  const min = BED_WIN_MARGIN;
  const max = wallLen - BED_WIN_MARGIN;
  if (lo < min) {
    lo = min;
    hi = lo + width;
  }
  if (hi > max) {
    hi = max;
    lo = hi - width;
  }
  if (lo < min - 0.001) return null;
  for (const block of blocks) {
    if (hi <= block.lo + 0.001 || lo >= block.hi - 0.001) continue;
    const options = [];
    const left = block.lo - width;
    if (left >= min - 0.001 && block.lo <= max + 0.001) options.push(left);
    if (block.hi >= min - 0.001 && block.hi + width <= max + 0.001) options.push(block.hi);
    if (!options.length) return null;
    options.sort((a, b) => Math.abs(a - preferLo) - Math.abs(b - preferLo));
    lo = options[0];
    hi = lo + width;
  }
  return { lo, hi };
}

function bedroomWindowOnWall(room, side, kind, door) {
  const frame = roomWallFrame(room, side);
  const width = kind === "bed" ? BED_WIN_BED_W : BED_WIN_EMPTY_W;
  const height = kind === "bed" ? BED_WIN_BED_H : BED_WIN_EMPTY_H;
  const doorSpan = doorSpanOnSide(frame, door);
  const blocks = doorSpan ? [doorSpan] : [];
  const along =
    kind === "bed"
      ? fitWindowNear(
          frame.wallLen,
          width,
          bedroomBedAlong(room, side) + (bedAlongLenOf(room) - width) / 2,
          blocks
        )
      : longestWindowFit(frame.wallLen, width, blocks);
  if (!along) return null;
  return { frame, along, width, height };
}

function bedroomWindowSpec(room, outer, doors) {
  const door = bedroomDoor(room, doors);
  const kind = roomKind(room);
  const office = kind === "office";
  const includeBed = kind === "bedroom" ? true : kind === "customRoom" ? Boolean(room?.customIncludeBed) : false;
  const includeRobe = kind === "bedroom" ? true : kind === "customRoom" ? Boolean(room?.customIncludeRobe) : false;
  const robeSide = includeRobe ? bedroomRobeSide(room, door) : null;
  const bedSide = includeBed ? bedroomBedSide(room) : null;
  const external = ["top", "right", "bottom", "left"].filter(
    (side) => side !== robeSide && sideExternalEdge(outer, roomWallFrame(room, side))
  );
  const empty = external.filter((side) => side !== bedSide);
  empty.sort((a, b) => {
    const rank = (side) => {
      const opposite = side === OPPOSITE_SIDE[bedSide] ? 0 : 1;
      const hasDoor = doorSideOfRoom(room, door) === side ? 1 : 0;
      return opposite * 2 + hasDoor;
    };
    const diff = rank(a) - rank(b);
    if (diff) return diff;
    return roomWallFrame(room, b).wallLen - roomWallFrame(room, a).wallLen;
  });
  for (const side of empty) {
    const spec = bedroomWindowOnWall(room, side, "empty", door);
    if (spec) return spec;
  }
  if (external.includes(bedSide)) return bedroomWindowOnWall(room, bedSide, "bed", door);
  return null;
}

function bedroomWindowsForEdge(rooms, outer, edgeIndex, doors, blocked) {
  const out = [];
  for (const room of rooms || []) {
    const kind = roomKind(room);
    if (kind !== "bedroom" && kind !== "office" && kind !== "customRoom") continue;
    const spec = bedroomWindowSpec(room, outer, doors);
    if (!spec) continue;
    const mid = (spec.along.lo + spec.along.hi) / 2;
    const point = {
      x: spec.frame.origin.x + spec.frame.along.x * mid,
      y: spec.frame.origin.y + spec.frame.along.y * mid,
    };
    const edge = nearestSinkWallEdge(outer, point, spec.frame.along, {
      x: -spec.frame.inward.x,
      y: -spec.frame.inward.y,
    });
    if (!edge || edge.index !== edgeIndex || edge.dist > 0.4) continue;
    let lo = edge.t - spec.width / 2;
    let hi = edge.t + spec.width / 2;
    if (lo < 0 || hi > edge.len) {
      if (spec.width > edge.len) continue;
      if (lo < 0) {
        hi -= lo;
        lo = 0;
      }
      if (hi > edge.len) {
        lo -= hi - edge.len;
        hi = edge.len;
      }
      if (lo < -0.001) continue;
    }
    const hitsDoor = (blocked || []).some((block) => hi > block.lo + 0.02 && lo < block.hi - 0.02);
    if (hitsDoor) continue;
    out.push({
      lo,
      hi,
      y0: WINDOW_HEAD_M - spec.height,
      y1: WINDOW_HEAD_M,
      window: true,
    });
  }
  return out;
}

const BATH_WIN_TOILET_W = 0.6;
const BATH_WIN_H = 0.45;

function bathroomVanitySide(room) {
  const side = room?.vanitySide;
  if (side === "top" || side === "right" || side === "bottom" || side === "left") return side;
  return room.h >= room.w ? "top" : "right";
}

function showerEdgeOnRoomSide(room, shower, side) {
  const tol = 0.2;
  if (side === "top") return shower.y - room.y <= tol;
  if (side === "bottom") return room.y + room.h - (shower.y + shower.h) <= tol;
  if (side === "left") return shower.x - room.x <= tol;
  if (side === "right") return room.x + room.w - (shower.x + shower.w) <= tol;
  return false;
}

function showerWindowSpec(room, outer, door) {
  const shower = showerRect3D(room);
  const length = Math.max(shower.w, shower.h);
  const depth = Math.min(shower.w, shower.h);
  const width = length - 0.3;
  if (width < 0.3) return null;
  const square = Math.abs(length - depth) < 0.05;
  const longIsX = shower.w >= shower.h;
  const head = shower.rot === 0 ? "left" : shower.rot === 1 ? "top" : shower.rot === 2 ? "right" : "bottom";
  const sides = square ? ["top", "right", "bottom", "left"] : longIsX ? ["top", "bottom"] : ["left", "right"];
  for (const side of sides) {
    if (side === head || !showerEdgeOnRoomSide(room, shower, side)) continue;
    if (!sideExternalEdge(outer, roomWallFrame(room, side))) continue;
    const center =
      side === "top" || side === "bottom" ? shower.x + shower.w / 2 - room.x : shower.y + shower.h / 2 - room.y;
    const spec = bathroomWindowOnWall(room, side, width, BATH_WIN_H, WINDOW_HEAD_M, center, door);
    if (!spec) continue;
    const mid = (spec.along.lo + spec.along.hi) / 2;
    if (Math.abs(mid - center) > 0.08) continue;
    return spec;
  }
  return null;
}

function bathroomWindowOnWall(room, side, width, height, head, center, door, extraBlocks) {
  const frame = roomWallFrame(room, side);
  const doorSpan = doorSpanOnSide(frame, door);
  const blocks = [...(doorSpan ? [doorSpan] : []), ...(extraBlocks || [])];
  const along =
    center == null
      ? longestWindowFit(frame.wallLen, width, blocks)
      : fitWindowNear(frame.wallLen, width, center - width / 2, blocks);
  if (!along) return null;
  return { frame, along, width, height, head };
}

function bathroomWindowSpec(room, outer, doors) {
  const door = bedroomDoor(room, doors);
  const kind = roomKind(room);
  const showerWin =
    kind !== "customRoom" || Boolean(room?.customIncludeShower)
      ? showerWindowSpec(room, outer, door)
      : null;
  if (showerWin) return showerWin;
  const toilet = bathroomToilet3D(room);
  if (!toilet?.side || !sideExternalEdge(outer, roomWallFrame(room, toilet.side))) return null;
  return bathroomWindowOnWall(
    room,
    toilet.side,
    BATH_WIN_TOILET_W,
    BATH_WIN_H,
    WINDOW_HEAD_M,
    toilet.alongM + toilet.tankAlong / 2,
    door
  );
}

function bathroomWindowsForEdge(rooms, outer, edgeIndex, doors, blocked) {
  const out = [];
  for (const room of rooms || []) {
    const kind = roomKind(room);
    if (kind !== "bathroom" && kind !== "customRoom") continue;
    if (kind === "customRoom" && !(room?.customIncludeShower || room?.customIncludeToilet)) continue;
    const spec = bathroomWindowSpec(room, outer, doors);
    if (!spec) continue;
    const mid = (spec.along.lo + spec.along.hi) / 2;
    const point = {
      x: spec.frame.origin.x + spec.frame.along.x * mid,
      y: spec.frame.origin.y + spec.frame.along.y * mid,
    };
    const edge = nearestSinkWallEdge(outer, point, spec.frame.along, {
      x: -spec.frame.inward.x,
      y: -spec.frame.inward.y,
    });
    if (!edge || edge.index !== edgeIndex || edge.dist > 0.4) continue;
    let lo = edge.t - spec.width / 2;
    let hi = edge.t + spec.width / 2;
    if (lo < 0 || hi > edge.len) {
      if (spec.width > edge.len) continue;
      if (lo < 0) {
        hi -= lo;
        lo = 0;
      }
      if (hi > edge.len) {
        lo -= hi - edge.len;
        hi = edge.len;
      }
      if (lo < -0.001) continue;
    }
    const hitsDoor = (blocked || []).some((block) => hi > block.lo + 0.02 && lo < block.hi - 0.02);
    if (hitsDoor) continue;
    out.push({
      lo,
      hi,
      y0: spec.head - spec.height,
      y1: spec.head,
      window: true,
    });
  }
  return out;
}

const LAUNDRY_WIN_W = 0.61;
const LAUNDRY_WIN_H = 0.91;
const LAUNDRY_SINK_M = 0.45;
const LAUNDRY_WM_M = 0.6;
const LAUNDRY_WM_GAP_M = 0.075;
const LAUNDRY_TROUGH_M = 0.6;

function laundryBenchSide(room, doors) {
  const stored = room?.benchSide;
  if (stored === "top" || stored === "right" || stored === "bottom" || stored === "left") return stored;
  const doorSide = doorSideOfRoom(room, bedroomDoor(room, doors)) || room?.doorSide;
  if (doorSide === "top") return "bottom";
  if (doorSide === "bottom") return "top";
  if (doorSide === "left") return "right";
  if (doorSide === "right") return "left";
  return room.h >= room.w ? "bottom" : "right";
}

function wallDoorBlocks(room, side, doors) {
  const frame = roomWallFrame(room, side);
  const blocks = [];
  for (const door of doors || []) {
    const span = doorSpanOnSide(frame, door);
    if (span) blocks.push(span);
  }
  return blocks;
}

function laundryBenchGeom(room, doors) {
  const side = laundryBenchSide(room, doors);
  const frame = roomWallFrame(room, side);
  const door = bedroomDoor(room, doors);
  const doorSide = doorSideOfRoom(room, door) || room?.doorSide;
  let t0 = 0;
  let t1 = frame.wallLen;
  if (doorSide === side) {
    const span = doorSpanOnSide(frame, door);
    const width = span ? Math.max(0.2, span.hi - span.lo) : Math.min(0.87, Math.max(0.2, frame.wallLen - 0.05));
    const open0 = span
      ? Math.max(0, span.lo)
      : Math.max(0, Math.min(Math.max(0, frame.wallLen - width), Number(room.doorAlong) || 0));
    const before = open0;
    const after = frame.wallLen - (open0 + width);
    if (after >= before) {
      t0 = open0 + width;
      t1 = frame.wallLen;
    } else {
      t0 = 0;
      t1 = open0;
    }
  }
  const length = Math.max(0, t1 - t0);
  const wmSize = Math.min(LAUNDRY_WM_M, Math.max(0.15, length));
  const gap = length + 0.001 >= LAUNDRY_WM_M + LAUNDRY_WM_GAP_M * 2 ? LAUNDRY_WM_GAP_M : 0;
  const wmAlong = Math.max(gap, Math.min(Math.max(gap, length - gap - wmSize), Number(room?.wmAlong) || gap));
  const sinkSize = Math.min(LAUNDRY_SINK_M, Math.max(0.15, length));
  const sinkAlong = Math.max(0, Math.min(Math.max(0, length - sinkSize), Number(room?.sinkAlong) || wmAlong + wmSize + gap));
  const sinkLo = t0 + sinkAlong;
  const sinkHi = sinkLo + sinkSize;
  const wmCenter = wmAlong + wmSize / 2;
  const troughAtEnd = wmCenter < length / 2;
  let troughLo = t0 + (troughAtEnd ? Math.max(0, length - LAUNDRY_TROUGH_M) : 0);
  let troughHi = t0 + (troughAtEnd ? length : Math.min(length, LAUNDRY_TROUGH_M));
  if (troughHi > sinkLo && troughLo < sinkHi) {
    if (sinkLo - troughLo >= troughHi - sinkHi) troughHi = sinkLo;
    else troughLo = sinkHi;
  }
  const trough = troughHi - troughLo > 0.2 ? { lo: troughLo, hi: troughHi } : null;
  return { side, frame, t0, length, sinkCenter: (sinkLo + sinkHi) / 2, trough };
}

function laundryWindowSpec(room, outer, doors) {
  const bench = laundryBenchGeom(room, doors);
  const entry = doorSideOfRoom(room, bedroomDoor(room, doors)) || room?.doorSide;
  const isExternal = (side) => sideExternalEdge(outer, roomWallFrame(room, side));
  const place = (side, center) => {
    const extra = [];
    if (side === bench.side && bench.trough) extra.push(bench.trough);
    return bathroomWindowOnWall(
      room,
      side,
      LAUNDRY_WIN_W,
      LAUNDRY_WIN_H,
      WINDOW_HEAD_M,
      center,
      null,
      [...wallDoorBlocks(room, side, doors), ...extra]
    );
  };
  const clear = ["top", "right", "bottom", "left"].filter(
    (side) => side !== bench.side && isExternal(side) && wallDoorBlocks(room, side, doors).length === 0
  );
  clear.sort((a, b) => {
    const rank = (side) => (side === OPPOSITE_SIDE[entry] ? 0 : 1);
    const diff = rank(a) - rank(b);
    if (diff) return diff;
    return roomWallFrame(room, b).wallLen - roomWallFrame(room, a).wallLen;
  });
  for (const side of clear) {
    const spec = place(side, null);
    if (spec) return spec;
  }
  if (isExternal(bench.side)) {
    const spec = place(bench.side, bench.sinkCenter);
    if (spec) return spec;
  }
  const withDoor = ["top", "right", "bottom", "left"].filter(
    (side) => side !== bench.side && isExternal(side) && wallDoorBlocks(room, side, doors).length > 0
  );
  for (const side of withDoor) {
    const spec = place(side, null);
    if (spec) return spec;
  }
  return null;
}

function laundryWindowsForEdge(rooms, outer, edgeIndex, doors, blocked) {
  const out = [];
  for (const room of rooms || []) {
    if (roomKind(room) !== "laundryRoom") continue;
    const spec = laundryWindowSpec(room, outer, doors);
    if (!spec) continue;
    const mid = (spec.along.lo + spec.along.hi) / 2;
    const point = {
      x: spec.frame.origin.x + spec.frame.along.x * mid,
      y: spec.frame.origin.y + spec.frame.along.y * mid,
    };
    const edge = nearestSinkWallEdge(outer, point, spec.frame.along, {
      x: -spec.frame.inward.x,
      y: -spec.frame.inward.y,
    });
    if (!edge || edge.index !== edgeIndex || edge.dist > 0.4) continue;
    let lo = edge.t - spec.width / 2;
    let hi = edge.t + spec.width / 2;
    if (lo < 0 || hi > edge.len) {
      if (spec.width > edge.len) continue;
      if (lo < 0) {
        hi -= lo;
        lo = 0;
      }
      if (hi > edge.len) {
        lo -= hi - edge.len;
        hi = edge.len;
      }
      if (lo < -0.001) continue;
    }
    const hitsDoor = (blocked || []).some((block) => hi > block.lo + 0.02 && lo < block.hi - 0.02);
    if (hitsDoor) continue;
    out.push({
      lo,
      hi,
      y0: WINDOW_HEAD_M - LAUNDRY_WIN_H,
      y1: WINDOW_HEAD_M,
      window: true,
    });
  }
  return out;
}

function addWindowUnit(parent, x0, z0, x1, z1, opening, mats) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  const mid = (opening.lo + opening.hi) / 2;
  const width = opening.hi - opening.lo;
  const height = opening.y1 - opening.y0;
  const group = new THREE.Group();
  group.position.set(x0 + ux * mid, (opening.y0 + opening.y1) / 2, z0 + uz * mid);
  group.rotation.y = Math.atan2(-dz, dx);
  parent.add(group);
  const frame = 0.045;
  const depth = Math.min(0.07, WALL_T * 0.7);
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.08, width - frame * 2), Math.max(0.08, height - frame * 2), 0.012),
    mats.doorGlass
  );
  glass.castShadow = false;
  glass.userData.noShadow = true;
  group.add(glass);
  addOutlined(
    group,
    new THREE.BoxGeometry(width, frame, depth),
    mats.wall,
    mats.softLine,
    0,
    height / 2 - frame / 2,
    0
  );
  addOutlined(
    group,
    new THREE.BoxGeometry(width, frame, depth),
    mats.wall,
    mats.softLine,
    0,
    -height / 2 + frame / 2,
    0
  );
  addOutlined(
    group,
    new THREE.BoxGeometry(frame, Math.max(0.04, height - frame * 2), depth),
    mats.wall,
    mats.softLine,
    -width / 2 + frame / 2,
    0,
    0
  );
  addOutlined(
    group,
    new THREE.BoxGeometry(frame, Math.max(0.04, height - frame * 2), depth),
    mats.wall,
    mats.softLine,
    width / 2 - frame / 2,
    0,
    0
  );
}

function kitchenSinkRect(room) {
  const placed = resolveKitchenAppliance(room, "sink");
  if (!placed) return { x: room.x, y: room.y, w: SINK_ALONG_M, h: SINK_ACROSS_M };
  return rotatedLocalRect(room, sinkRectOnBench(placed.bench, placed.along));
}

function kitchenPantryRect(room) {
  const placed = resolveKitchenAppliance(room, "pantry");
  if (!placed) return { x: room.x, y: room.y, w: PANTRY_M, h: PANTRY_M };
  return rotatedLocalRect(room, pantryLocalOnBench(placed.bench, placed.along));
}

function kitchenFridgeRect(room) {
  const placed = resolveKitchenAppliance(room, "fridge");
  if (!placed) return { x: room.x, y: room.y, w: FRIDGE_ACROSS_M, h: FRIDGE_ALONG_M };
  return rotatedLocalRect(room, fridgeLocalOnBench(placed.bench, placed.along));
}

// Bench footprint with the fridge and pantry spans removed: those units
// stand on the floor, so no bench shows under them in 3D.
function kitchenBenchPieces(room) {
  const pieces = [];
  const units = [];
  for (const type of ["fridge", "pantry"]) {
    const placed = resolveKitchenAppliance(room, type);
    if (!placed) continue;
    const size = type === "fridge" ? FRIDGE_ALONG_M : PANTRY_M;
    units.push({ id: placed.bench.id, t0: placed.along, t1: placed.along + size });
  }
  for (const bench of kitchenWorkBenches(room)) {
    const cuts = units
      .filter((u) => u.id === bench.id)
      .sort((a, b) => a.t0 - b.t0);
    let cursor = bench.along0;
    for (const cut of cuts) {
      const lo = Math.max(cursor, cut.t0);
      const hi = Math.min(bench.along1, cut.t1);
      if (lo - cursor > 0.02) pieces.push({ ...bench, along0: cursor, along1: lo });
      cursor = Math.max(cursor, hi);
    }
    if (bench.along1 - cursor > 0.02) pieces.push({ ...bench, along0: cursor, along1: bench.along1 });
  }
  return pieces.map((b) =>
    b.alongAxis === "x"
      ? rotatedLocalRect(room, { x: b.along0, y: b.y, w: b.along1 - b.along0, h: b.h })
      : rotatedLocalRect(room, { x: b.x, y: b.along0, w: b.w, h: b.along1 - b.along0 })
  );
}

function pointOnSeg(p, a, b, eps = 0.08) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len = Math.hypot(abx, aby);
  if (len < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y) <= eps;
  const t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / (len * len);
  if (t < -0.02 || t > 1.02) return false;
  const clamped = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + abx * clamped), p.y - (a.y + aby * clamped)) <= eps;
}

function doorOnEdge(door, a, b) {
  return door?.hinge && door?.closed && pointOnSeg(door.hinge, a, b) && pointOnSeg(door.closed, a, b);
}

function edgeDoorBlocks(doors, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  return (doors || [])
    .filter((d) => d.external && doorOnEdge(d, a, b))
    .map((door) => {
      const t0 = (door.hinge.x - a.x) * ux + (door.hinge.y - a.y) * uy;
      const t1 = (door.closed.x - a.x) * ux + (door.closed.y - a.y) * uy;
      return { lo: Math.min(t0, t1), hi: Math.max(t0, t1), door };
    })
    .sort((p, q) => p.lo - q.lo);
}

function windowsOnEdge(rooms, outer, edgeIndex, doors, blocked) {
  return [
    ...sinkWindowsForEdge(rooms, outer, edgeIndex, blocked),
    ...bedroomWindowsForEdge(rooms, outer, edgeIndex, doors, blocked),
    ...bathroomWindowsForEdge(rooms, outer, edgeIndex, doors, blocked),
    ...laundryWindowsForEdge(rooms, outer, edgeIndex, doors, blocked),
  ];
}

export function planWindowQuads(rooms, outer, doors) {
  const quads = [];
  const n = outer?.length || 0;
  if (n < 3) return quads;
  for (let i = 0; i < n; i += 1) {
    const a = outer[i];
    const b = outer[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.04) continue;
    const ux = dx / len;
    const uy = dy / len;
    const hits = edgeDoorBlocks(doors, a, b);
    const { nx, ny } = inwardNormal(a, b, outer);
    for (const win of windowsOnEdge(
      rooms,
      outer,
      i,
      doors,
      hits.map((hit) => ({ lo: hit.lo, hi: hit.hi }))
    )) {
      if (win.hi - win.lo < 0.05) continue;
      const at = (t, depth) => ({
        x: a.x + ux * t + nx * depth,
        y: a.y + uy * t + ny * depth,
      });
      quads.push([at(win.lo, 0), at(win.hi, 0), at(win.hi, WALL_T), at(win.lo, WALL_T)]);
    }
  }
  return quads;
}

// Swing leaves are shown half open. A cavity slider sits in the wall, with about
// 100mm of the leaf in the opening. Panels are solid white, set back in the frame.
function addDoorLeaf(parent, door, cx, cz, mats) {
  if (!door?.hinge || !door?.open) return;
  const width = Math.max(0.2, door.doorWidth || PLAN_DOOR_W);
  const sliding = !door.external && door.sliding && door.slideTail && door.slideLead;
  let hx = (sliding ? door.slideTail.x : door.hinge.x) - cx;
  let hz = (sliding ? door.slideTail.y : door.hinge.y) - cz;
  if (sliding && door.inward) {
    hx -= door.inward.x * (WALL_T / 2);
    hz -= door.inward.y * (WALL_T / 2);
  }
  let dx = sliding ? door.slideLead.x - door.slideTail.x : door.open.x - door.hinge.x;
  let dz = sliding ? door.slideLead.y - door.slideTail.y : door.open.y - door.hinge.y;
  if (!sliding && door.closed) {
    const lo = Math.hypot(dx, dz);
    const cdx = door.closed.x - door.hinge.x;
    const cdz = door.closed.y - door.hinge.y;
    const lc = Math.hypot(cdx, cdz);
    if (lo > 1e-6 && lc > 1e-6) {
      dx = dx / lo + cdx / lc;
      dz = dz / lo + cdz / lc;
      const l = Math.hypot(dx, dz);
      if (l > 1e-6) {
        dx /= l;
        dz /= l;
      } else {
        dx = (door.open.x - door.hinge.x) / lo;
        dz = (door.open.y - door.hinge.y) / lo;
      }
    }
  }
  const l = Math.hypot(dx, dz) || 1;
  const ux = dx / l;
  const uz = dz / l;
  const rotY = Math.atan2(-uz, ux);
  if (door.external) {
    const t = 0.04;
    const glassCount = 4;
    const glassH = 0.1;
    const side = 0.1;
    const bottom = 0.3;
    const top = 0.3;
    const glassW = Math.max(0.08, width - side * 2);
    const glassSpan = PLAN_DOOR_H - bottom - top - glassCount * glassH;
    const glassGap = glassCount > 1 ? glassSpan / (glassCount - 1) : 0;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(width, 0);
    shape.lineTo(width, PLAN_DOOR_H);
    shape.lineTo(0, PLAN_DOOR_H);
    shape.closePath();
    const x0 = (width - glassW) / 2;
    const panes = [];
    for (let g = 0; g < glassCount; g += 1) {
      const y0 = bottom + g * (glassH + glassGap);
      const hole = new THREE.Path();
      hole.moveTo(x0, y0);
      hole.lineTo(x0 + glassW, y0);
      hole.lineTo(x0 + glassW, y0 + glassH);
      hole.lineTo(x0, y0 + glassH);
      hole.closePath();
      shape.holes.push(hole);
      panes.push(y0);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
    geo.translate(0, 0, -t / 2);
    const mesh = addOutlined(parent, geo, mats.doorPanel, mats.softLine, hx, 0, hz, rotY);
    if (!mesh) return null;
    mesh.userData.doorLeaf = true;
    if (door.closed && door.open) {
      const cdx = door.closed.x - door.hinge.x;
      const cdz = door.closed.y - door.hinge.y;
      const odx = door.open.x - door.hinge.x;
      const odz = door.open.y - door.hinge.y;
      const lc = Math.hypot(cdx, cdz);
      const lo = Math.hypot(odx, odz);
      if (lc > 1e-6 && lo > 1e-6) {
        const closedRot = Math.atan2(-cdz / lc, cdx / lc);
        const openRot = Math.atan2(-odz / lo, odx / lo);
        let delta = wrapAngle(openRot - closedRot);
        const mid = closedRot + delta * 0.5;
        if (Math.abs(wrapAngle(rotY - mid)) > 0.45) {
          delta += delta >= 0 ? -Math.PI * 2 : Math.PI * 2;
        }
        mesh.userData.swing = { closedRot, restRot: rotY, delta };
      }
    }
    for (const y0 of panes) {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(glassW, glassH, 0.006), mats.doorGlass);
      pane.position.set(x0 + glassW / 2, y0 + glassH / 2, 0);
      mesh.add(pane);
    }
    return mesh;
  }
  const t = 0.04;
  const inset = 0.09;
  const gap = 0.06;
  const rail = 0.16;
  const panelW = (width - inset * 2 - gap) / 2;
  const topH = (PLAN_DOOR_H - rail * 3 - gap) * 0.58;
  const botH = (PLAN_DOOR_H - rail * 3 - gap) * 0.42;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(width, 0);
  shape.lineTo(width, PLAN_DOOR_H);
  shape.lineTo(0, PLAN_DOOR_H);
  shape.closePath();
  const panel = (x0, y0, pw, ph) => {
    const hole = new THREE.Path();
    hole.moveTo(x0, y0);
    hole.lineTo(x0 + pw, y0);
    hole.lineTo(x0 + pw, y0 + ph);
    hole.lineTo(x0, y0 + ph);
    hole.closePath();
    shape.holes.push(hole);
  };
  const specs = [];
  const xs = [inset, inset + panelW + gap];
  for (const x of xs) {
    panel(x, rail, panelW, botH);
    panel(x, rail * 2 + botH, panelW, topH);
    specs.push([x, rail, panelW, botH], [x, rail * 2 + botH, panelW, topH]);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
  geo.translate(0, 0, -t / 2);
  const mesh = addOutlined(parent, geo, mats.fill, mats.softLine, hx, 0, hz, rotY);
  if (!mesh) return null;
  mesh.userData.doorLeaf = true;
  const panelT = t * 0.42;
  for (const [x0, y0, pw, ph] of specs) {
    const panelGeo = new THREE.BoxGeometry(Math.max(0.01, pw), Math.max(0.01, ph), panelT);
    const panelMesh = new THREE.Mesh(panelGeo, mats.doorPanel);
    panelMesh.position.set(x0 + pw / 2, y0 + ph / 2, 0);
    panelMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(panelGeo), mats.softLine));
    mesh.add(panelMesh);
  }
  return mesh;
}

// How far to run a wall past this vertex. An inside bend leaves a full-height
// hole the size of the wall thickness, because each wall stops on the plane
// through the outside corner. Carry the wall through that square. Outside
// corners already overlap, so they are left alone.
function reflexOverlap(prev, vert, next, ccw) {
  const d1x = vert.x - prev.x;
  const d1y = vert.y - prev.y;
  const d2x = next.x - vert.x;
  const d2y = next.y - vert.y;
  const l1 = Math.hypot(d1x, d1y);
  const l2 = Math.hypot(d2x, d2y);
  if (l1 < 1e-6 || l2 < 1e-6) return 0;
  const cross = (d1x / l1) * (d2y / l2) - (d1y / l1) * (d2x / l2);
  const reflex = ccw ? cross < -0.02 : cross > 0.02;
  if (!reflex) return 0;
  return Math.min(0.5, WALL_T / Math.max(0.25, Math.abs(cross)));
}

function addOuterEdge(parent, a, b, doors, cx, cz, nx, ny, mats, rooms, outer, edgeIndex, extend0 = 0, extend1 = 0) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.04) return null;
  const ux = dx / len;
  const uy = dy / len;
  const hits = edgeDoorBlocks(doors, a, b);
  // External wall body sits on the inside of the boundary line.
  let px = -uy;
  let pz = ux;
  if (px * nx + pz * ny < 0) {
    px = -px;
    pz = -pz;
  }
  const x0 = a.x - cx + px * (WALL_T / 2);
  const z0 = a.y - cz + pz * (WALL_T / 2);
  const x1 = b.x - cx + px * (WALL_T / 2);
  const z1 = b.y - cz + pz * (WALL_T / 2);
  const blocked = hits.map((hit) => ({ lo: hit.lo, hi: hit.hi }));
  const windows = windowsOnEdge(rooms, outer, edgeIndex, doors, blocked);
  const mesh = addWallRun(
    parent,
    x0,
    z0,
    x1,
    z1,
    WALL_T,
    [...hits, ...windows],
    mats.wall,
    mats.softLine,
    extend0,
    extend1
  );
  for (const win of windows) addWindowUnit(parent, x0, z0, x1, z1, win, mats);
  const frontDoors = [];
  for (const hit of hits) {
    const leaf = addDoorLeaf(parent, hit.door, cx, cz, mats);
    if (leaf) frontDoors.push(leaf);
  }
  if (mesh) mesh.userData.frontDoors = frontDoors;
  return mesh ? [mesh] : [];
}

// Internal partition walls: collinear segments are joined into one continuous
// run first, then each design door is cut as a real opening in that run.
function addPartitionWalls(parent, walls, doors, cx, cz, mats, drawnDoors) {
  const groups = new Map();
  for (const w of walls || []) {
    const horiz = w.axis === "h";
    const fixed = Math.round((horiz ? w.y : w.x) * 1000);
    const key = `${horiz ? "h" : "v"}:${fixed}`;
    if (!groups.has(key)) groups.set(key, { horiz, fixed: horiz ? w.y : w.x, spans: [] });
    groups.get(key).spans.push([Math.min(w.t0, w.t1), Math.max(w.t0, w.t1)]);
  }
  const runs = [];
  for (const g of groups.values()) {
    const spans = g.spans.slice().sort((a, b) => a[0] - b[0]);
    const openings = [];
    for (const door of doors || []) {
      if (door.external || !door.hinge || !door.closed) continue;
      const near = g.horiz
        ? Math.abs(door.hinge.y - g.fixed) <= 0.12 && Math.abs(door.closed.y - g.fixed) <= 0.12
        : Math.abs(door.hinge.x - g.fixed) <= 0.12 && Math.abs(door.closed.x - g.fixed) <= 0.12;
      if (!near) continue;
      const tA = g.horiz ? door.hinge.x : door.hinge.y;
      const tB = g.horiz ? door.closed.x : door.closed.y;
      const lo = Math.min(tA, tB);
      const hi = Math.max(tA, tB);
      if (hi - lo < 0.2) continue;
      openings.push({ lo, hi });
    }
    for (const opening of openings) {
      for (const span of spans) {
        if (Math.abs(span[1] - opening.lo) <= 0.08 || Math.abs(span[0] - opening.hi) <= 0.08) {
          span[0] = Math.min(span[0], opening.lo);
          span[1] = Math.max(span[1], opening.hi);
        }
      }
    }
    spans.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const [a, b] of spans) {
      const last = merged[merged.length - 1];
      if (last && a <= last[1] + 0.02) last[1] = Math.max(last[1], b);
      else merged.push([a, b]);
    }
    for (const [t0, t1] of merged) {
      runs.push({ horiz: g.horiz, fixed: g.fixed, t0, t1 });
    }
  }
  // A room corner stops each wall on the other's centreline, half a thickness
  // short of the outer face, which leaves a full-height slit. Carry an end
  // through that square only when another wall is actually there.
  const meetsWall = (x, y, self) => {
    for (const r of runs) {
      if (r === self) continue;
      if (r.horiz) {
        if (Math.abs(y - r.fixed) > WALL_T / 2 + 0.004) continue;
        if (x < r.t0 - 0.004 || x > r.t1 + 0.004) continue;
        return true;
      }
      if (Math.abs(x - r.fixed) > WALL_T / 2 + 0.004) continue;
      if (y < r.t0 - 0.004 || y > r.t1 + 0.004) continue;
      return true;
    }
    return false;
  };
  for (const run of runs) {
    const a = run.horiz ? { x: run.t0, y: run.fixed } : { x: run.fixed, y: run.t0 };
    const b = run.horiz ? { x: run.t1, y: run.fixed } : { x: run.fixed, y: run.t1 };
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (!(len > 0.04)) continue;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    const hits = (doors || [])
      .filter((d) => !d.external && doorOnEdge(d, a, b))
      .map((door) => {
        const s0 = (door.hinge.x - a.x) * ux + (door.hinge.y - a.y) * uy;
        const s1 = (door.closed.x - a.x) * ux + (door.closed.y - a.y) * uy;
        return { lo: Math.min(s0, s1), hi: Math.max(s0, s1), door };
      })
      .sort((p, q) => p.lo - q.lo);
    const overlap = WALL_T / 2;
    addWallRun(
      parent,
      a.x - cx,
      a.y - cz,
      b.x - cx,
      b.y - cz,
      WALL_T,
      hits,
      mats.wall,
      mats.softLine,
      meetsWall(a.x, a.y, run) ? overlap : 0,
      meetsWall(b.x, b.y, run) ? overlap : 0
    );
    for (const hit of hits) {
      addDoorLeaf(parent, hit.door, cx, cz, mats);
      drawnDoors?.add(hit.door);
    }
  }
}

// Hide outline segments buried inside a neighbouring wall (T/X junctions,
// corners, door-header ends) so joins read clean. Genuine outlines are never
// strictly inside another wall body, so they survive.
function cleanWallJoins(group) {
  const segs = [];
  group.traverse((o) => {
    if (o.isMesh && o.userData.wallSeg) segs.push({ mesh: o, seg: o.userData.wallSeg });
  });
  if (segs.length < 2) return;
  group.updateMatrixWorld(true);
  const TOL = 0.11;
  const v = new THREE.Vector3();
  const buriedIn = (x, y, z, self) => {
    for (const o of segs) {
      if (o.mesh === self) continue;
      const s = o.seg;
      if (y <= s.y0 + 0.003 || y >= s.y1 - 0.003) continue;
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const L2 = dx * dx + dz * dz;
      if (!(L2 > 1e-9)) continue;
      let t = ((x - s.ax) * dx + (z - s.az) * dz) / L2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = s.ax + dx * t - x;
      const ez = s.az + dz * t - z;
      const r = s.halfT + TOL;
      if (ex * ex + ez * ez < r * r) return true;
    }
    return false;
  };
  for (const { mesh } of segs) {
    for (const child of mesh.children) {
      if (!child.isLineSegments) continue;
      const attr = child.geometry?.getAttribute("position");
      if (!attr) continue;
      const src = attr.array;
      const kept = new Float32Array(src.length);
      let n = 0;
      for (let i = 0; i + 5 < src.length; i += 6) {
        v.set(
          (src[i] + src[i + 3]) / 2,
          (src[i + 1] + src[i + 4]) / 2,
          (src[i + 2] + src[i + 5]) / 2
        ).applyMatrix4(mesh.matrixWorld);
        if (buriedIn(v.x, v.y, v.z, mesh)) continue;
        kept[n++] = src[i];
        kept[n++] = src[i + 1];
        kept[n++] = src[i + 2];
        kept[n++] = src[i + 3];
        kept[n++] = src[i + 4];
        kept[n++] = src[i + 5];
      }
      if (n === src.length) continue;
      child.geometry.dispose();
      const next = new THREE.BufferGeometry();
      next.setAttribute("position", new THREE.BufferAttribute(kept.slice(0, n), 3));
      child.geometry = next;
    }
  }
}

function addThinBox(parent, w, h, d, x, y, z, fill, lineMat, rotY = 0) {
  return addOutlined(
    parent,
    new THREE.BoxGeometry(
      Math.max(0.008, Math.abs(w) || 0.008),
      Math.max(0.008, Math.abs(h) || 0.008),
      Math.max(0.008, Math.abs(d) || 0.008)
    ),
    fill,
    lineMat,
    x,
    y,
    z,
    rotY
  );
}

function addWorldRectThin(parent, rect, height, yCenter, fill, lineMat, cx, cz) {
  if (!rect || !(rect.w > 0.004) || !(rect.h > 0.004)) return;
  addThinBox(
    parent,
    rect.w,
    height,
    rect.h,
    rect.x - cx + rect.w / 2,
    yCenter,
    rect.y - cz + rect.h / 2,
    fill,
    lineMat
  );
}

function robeGeom3D(room) {
  if (roomKind(room) === "office") return null;
  const side =
    room?.robeSide === "top" ||
    room?.robeSide === "right" ||
    room?.robeSide === "bottom" ||
    room?.robeSide === "left"
      ? room.robeSide
      : room.w >= room.h
        ? "left"
        : "bottom";
  const frame = roomWallFrame(room, side);
  const robeWidth = Math.max(
    Math.min(ROBE_MIN_M, frame.wallLen),
    Math.min(
      ROBE_MAX_M,
      frame.wallLen,
      Number(room?.robeWidth) > 0 ? Number(room.robeWidth) : ROBE_WIDTH_DEFAULT_M
    )
  );
  const maxAlong = Math.max(0, frame.wallLen - robeWidth);
  const stored = Number(room?.robeAlong);
  const alongM = Number.isFinite(stored) ? Math.max(0, Math.min(maxAlong, stored)) : maxAlong;
  const anchor = {
    x: frame.origin.x + frame.along.x * alongM,
    y: frame.origin.y + frame.along.y * alongM,
  };
  const againstTol = WALL_T + 0.02;
  const leaf = Math.max(0.2, robeWidth * 0.55);
  const front = ROBE_DEPTH_M;
  const t = ROBE_DOOR_T_M;
  const nibs = [];
  if (alongM > againstTol) {
    nibs.push(wallBoxRect(anchor, frame.along, frame.inward, -ROBE_NIB_T_M, 0, 0, ROBE_DEPTH_M));
  }
  if (alongM + robeWidth < frame.wallLen - againstTol) {
    nibs.push(
      wallBoxRect(anchor, frame.along, frame.inward, robeWidth, robeWidth + ROBE_NIB_T_M, 0, ROBE_DEPTH_M)
    );
  }
  return {
    // Carcass stops behind the two sliding tracks so the mirror leaves sit in front.
    rect: wallBoxRect(
      anchor,
      frame.along,
      frame.inward,
      0,
      robeWidth,
      0,
      Math.max(0.08, front - t * 2 - 0.008)
    ),
    nibs,
    doors: [
      wallBoxRect(anchor, frame.along, frame.inward, 0, leaf, front - t * 2, front - t),
      wallBoxRect(anchor, frame.along, frame.inward, robeWidth - leaf, robeWidth, front - t, front),
    ],
  };
}

function addWorldRect(parent, rect, height, yCenter, fill, lineMat, cx, cz) {
  if (!rect || !(rect.w > 0.04) || !(rect.h > 0.04)) return;
  addBox(
    parent,
    rect.w,
    height,
    rect.h,
    rect.x - cx + rect.w / 2,
    yCenter,
    rect.y - cz + rect.h / 2,
    fill,
    lineMat
  );
}

function addRoundedWorldRect(parent, rect, height, yCenter, radius, fill, lineMat, cx, cz) {
  if (!rect || !(rect.w > 0.04) || !(rect.h > 0.04) || !(height > 0.02)) return;
  const bw = Math.max(0.04, rect.w);
  const bh = Math.max(0.04, height);
  const bd = Math.max(0.04, rect.h);
  const r = Math.max(0.01, Math.min(radius, bw / 2 - 0.001, bh / 2 - 0.001, bd / 2 - 0.001));
  const geo = new RoundedBoxGeometry(bw, bh, bd, 4, r);
  const mesh = addOutlined(
    parent,
    geo,
    fill,
    lineMat,
    rect.x - cx + rect.w / 2,
    yCenter,
    rect.y - cz + rect.h / 2
  );
  if (!mesh) return;
  for (const child of [...mesh.children]) {
    if (!child.isLineSegments) continue;
    mesh.remove(child);
    child.geometry?.dispose?.();
  }
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 40), lineMat));
}

function roomWallFrame(room, side) {
  const x0 = room.x;
  const y0 = room.y;
  const x1 = room.x + room.w;
  const y1 = room.y + room.h;
  if (side === "top") {
    return { along: { x: 1, y: 0 }, inward: { x: 0, y: 1 }, wallLen: room.w, origin: { x: x0, y: y0 } };
  }
  if (side === "right") {
    return { along: { x: 0, y: 1 }, inward: { x: -1, y: 0 }, wallLen: room.h, origin: { x: x1, y: y0 } };
  }
  if (side === "bottom") {
    return { along: { x: 1, y: 0 }, inward: { x: 0, y: -1 }, wallLen: room.w, origin: { x: x0, y: y1 } };
  }
  return { along: { x: 0, y: 1 }, inward: { x: 1, y: 0 }, wallLen: room.h, origin: { x: x0, y: y0 } };
}

function wallBoxRect(origin, along, inward, t0, t1, d0, d1) {
  const pts = [
    { x: origin.x + along.x * t0 + inward.x * d0, y: origin.y + along.y * t0 + inward.y * d0 },
    { x: origin.x + along.x * t1 + inward.x * d0, y: origin.y + along.y * t1 + inward.y * d0 },
    { x: origin.x + along.x * t1 + inward.x * d1, y: origin.y + along.y * t1 + inward.y * d1 },
    { x: origin.x + along.x * t0 + inward.x * d1, y: origin.y + along.y * t0 + inward.y * d1 },
  ];
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  };
}

function clampBedAlong(wallLen, along, alongLen = BED_SHORT_M, side = "both") {
  const pad = NIGHTSTAND_M + NIGHTSTAND_GAP_M;
  const padStart = side === "both" || side === "start" ? pad : 0;
  const padEnd = side === "both" || side === "end" ? pad : 0;
  const maxAlong = Math.max(0, wallLen - alongLen);
  const paddedMin = padStart;
  const paddedMax = wallLen - alongLen - padEnd;
  if (paddedMax >= paddedMin) {
    const raw = Number.isFinite(along) ? along : (paddedMin + paddedMax) / 2;
    return Math.max(paddedMin, Math.min(paddedMax, raw));
  }
  return maxAlong / 2;
}

function bedroomBedGroup(room) {
  const stored = room?.bedSide;
  const bedSide =
    stored === "top" || stored === "right" || stored === "bottom" || stored === "left"
      ? stored
      : room.w >= room.h
        ? "top"
        : "left";
  const frame = roomWallFrame(room, bedSide);
  const alongLen = bedAlongLenOf(room);
  const depth = BED_LONG_M;
  const storedAlong = Number(room?.bedAlong);
  const alongM = clampBedAlong(
    frame.wallLen,
    Number.isFinite(storedAlong) ? storedAlong : (frame.wallLen - alongLen) / 2,
    alongLen,
    bedsideClampKey(room, frame)
  );
  const { origin, along, inward } = frame;
  const bed = wallBoxRect(origin, along, inward, alongM, alongM + alongLen, 0, depth);
  const nsSize = NIGHTSTAND_M;
  const nsGap = NIGHTSTAND_GAP_M;
  const tableAt = (end) => {
    if (end === "start") {
      const t1 = alongM - nsGap;
      return wallBoxRect(origin, along, inward, t1 - nsSize, t1, 0.02, 0.02 + nsSize);
    }
    const t0 = alongM + alongLen + nsGap;
    return wallBoxRect(origin, along, inward, t0, t0 + nsSize, 0.02, 0.02 + nsSize);
  };
  const nightstands = [];
  if (room?.bedStyle !== "single") {
    nightstands.push(tableAt("start"), tableAt("end"));
  } else {
    const which = bedsideOf(room);
    if (which !== "none") {
      const startIsLeft = bedStartIsLeft(frame);
      const placeStart = which === "left" ? startIsLeft : !startIsLeft;
      nightstands.push(tableAt(placeStart ? "start" : "end"));
    }
  }
  const pillowDepth = Math.min(0.36, Math.max(0.22, depth * 0.18));
  const pillowInset = 0.05;
  let pillows;
  if (room?.bedStyle === "single") {
    const pillowAlong = Math.min(0.48, Math.max(0.28, alongLen * 0.52));
    const pillowStart = alongM + (alongLen - pillowAlong) / 2;
    pillows = [
      wallBoxRect(
        origin,
        along,
        inward,
        pillowStart,
        pillowStart + pillowAlong,
        pillowInset,
        pillowInset + pillowDepth
      ),
    ];
  } else {
    const pillowGap = Math.min(0.08, alongLen * 0.12);
    const pillowAlong = Math.min(0.58, Math.max(0.18, (alongLen - pillowGap) * 0.42));
    const pillowUsed = pillowAlong * 2 + pillowGap;
    const pillowStart = alongM + Math.max(0, (alongLen - pillowUsed) / 2);
    pillows = [
      wallBoxRect(
        origin,
        along,
        inward,
        pillowStart,
        pillowStart + pillowAlong,
        pillowInset,
        pillowInset + pillowDepth
      ),
      wallBoxRect(
        origin,
        along,
        inward,
        pillowStart + pillowAlong + pillowGap,
        pillowStart + pillowAlong + pillowGap + pillowAlong,
        pillowInset,
        pillowInset + pillowDepth
      ),
    ];
  }
  return { bed, nightstands, pillows, inward };
}

function bathroomTileRects(room) {
  const longIsX = room.w >= room.h;
  const tw = longIsX ? 0.6 : 0.3;
  const th = longIsX ? 0.3 : 0.6;
  const g = 0.003;
  const x0 = room.x;
  const y0 = room.y;
  const x1 = room.x + room.w;
  const y1 = room.y + room.h;
  const rects = [];
  for (let y = y0; y < y1 - 1e-9; y += th) {
    const yb = Math.min(y + th, y1);
    for (let x = x0; x < x1 - 1e-9; x += tw) {
      const xb = Math.min(x + tw, x1);
      if (xb - x < 0.05 || yb - y < 0.05) continue;
      rects.push({
        x: x + g / 2,
        y: y + g / 2,
        w: Math.max(0.04, xb - x - g),
        h: Math.max(0.04, yb - y - g),
      });
    }
  }
  return rects;
}

function showerRect3D(room) {
  const rotN = Number(room?.showerRot);
  const rot =
    rotN === 0 || rotN === 1 || rotN === 2 || rotN === 3
      ? rotN
      : room?.showerLongIsX === false
        ? 1
        : room?.showerLongIsX === true
          ? 0
          : room.h >= room.w
            ? 1
            : 0;
  const longIsX = rot % 2 === 0;
  const len = showerLength3D(room, longIsX ? room.w : room.h);
  const wide = Math.min(SHOWER_SHORT_M, longIsX ? room.h : room.w);
  const w = longIsX ? len : wide;
  const h = longIsX ? wide : len;
  const lx = Number(room?.showerX);
  const ly = Number(room?.showerY);
  const x = room.x + (Number.isFinite(lx) ? lx : 0);
  const y = room.y + (Number.isFinite(ly) ? ly : longIsX ? 0 : Math.max(0, room.h - h));
  return {
    x: Math.min(Math.max(room.x, x), room.x + Math.max(0, room.w - w)),
    y: Math.min(Math.max(room.y, y), room.y + Math.max(0, room.h - h)),
    w,
    h,
    rot,
  };
}

function showerSideAgainstInternal(shower, side, walls) {
  const spans = [];
  const horizontal = side === "top" || side === "bottom";
  const edge = horizontal
    ? side === "top"
      ? shower.y
      : shower.y + shower.h
    : side === "left"
      ? shower.x
      : shower.x + shower.w;
  const a0 = horizontal ? shower.x : shower.y;
  const a1 = horizontal ? shower.x + shower.w : shower.y + shower.h;
  for (const wall of walls || []) {
    if (horizontal) {
      if (wall.axis !== "h" || Math.abs(wall.y - edge) > 0.22) continue;
    } else if (wall.axis !== "v" || Math.abs(wall.x - edge) > 0.22) continue;
    const lo = Math.max(a0, Math.min(wall.t0, wall.t1));
    const hi = Math.min(a1, Math.max(wall.t0, wall.t1));
    if (hi - lo > 0.15) spans.push([lo, hi]);
  }
  spans.sort((p, q) => p[0] - q[0]);
  const merged = [];
  for (const [a, b] of spans) {
    const last = merged[merged.length - 1];
    if (last && a <= last[1] + 0.12) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  if (!merged.length) return [];
  const sideLen = a1 - a0;
  const covered = merged.reduce((sum, [a, b]) => sum + (b - a), 0);
  const gapStart = merged[0][0] - a0;
  const gapEnd = a1 - merged[merged.length - 1][1];
  if (covered >= sideLen * 0.5 || (covered > 0.3 && gapStart < 0.3 && gapEnd < 0.3)) {
    return [[a0, a1]];
  }
  return merged;
}

function addShowerTiles(parent, side, shower, t0, t1, cx, cz, mats) {
  const length = t1 - t0;
  if (length < 0.12) return;
  const proud = 0.004;
  const thick = 0.012;
  const along = 0.6;
  const up = 0.3;
  const g = 0.004;
  for (let y0 = g / 2; y0 < SHOWER_TILE_H - 0.02; y0 += up) {
    const th = Math.min(up - g, SHOWER_TILE_H - y0 - g / 2);
    if (th < 0.05) continue;
    for (let t = t0 + g / 2; t < t1 - 0.02; t += along) {
      const tl = Math.min(along - g, t1 - t - g / 2);
      if (tl < 0.05) continue;
      let rect;
      if (side === "left") rect = { x: shower.x + proud, y: t, w: thick, h: tl };
      else if (side === "right") rect = { x: shower.x + shower.w - proud - thick, y: t, w: thick, h: tl };
      else if (side === "top") rect = { x: t, y: shower.y + proud, w: tl, h: thick };
      else rect = { x: t, y: shower.y + shower.h - proud - thick, w: tl, h: thick };
      addWorldRectThin(parent, rect, th, y0 + th / 2, mats.wallTile, mats.groutLine, cx, cz);
    }
  }
}

function showerWallSpans(shower, room, side, walls) {
  const horizontal = side === "top" || side === "bottom";
  const a0 = horizontal ? shower.x : shower.y;
  const a1 = horizontal ? shower.x + shower.w : shower.y + shower.h;
  const gap =
    side === "left"
      ? shower.x - room.x
      : side === "right"
        ? room.x + room.w - (shower.x + shower.w)
        : side === "top"
          ? shower.y - room.y
          : room.y + room.h - (shower.y + shower.h);
  if (gap <= 0.12) return [[a0, a1]];
  return showerSideAgainstInternal(shower, side, walls);
}

function addShowerGlass(parent, side, shower, t0, t1, cx, cz, mats, againstWall) {
  const len = t1 - t0;
  if (len < 0.04) return;
  const gt = 0.005;
  const inset = againstWall ? 0.022 : 0.001;
  const mid = (t0 + t1) / 2;
  let w;
  let d;
  let x;
  let z;
  if (side === "left" || side === "right") {
    const x0 = side === "left" ? shower.x + inset : shower.x + shower.w - inset - gt;
    w = gt;
    d = len;
    x = x0 + gt / 2 - cx;
    z = mid - cz;
  } else {
    const y0 = side === "top" ? shower.y + inset : shower.y + shower.h - inset - gt;
    w = len;
    d = gt;
    x = mid - cx;
    z = y0 + gt / 2 - cz;
  }
  addOutlined(
    parent,
    new THREE.BoxGeometry(w, SHOWER_GLASS_H, d),
    mats.glass,
    mats.softLine,
    x,
    SHOWER_GLASS_H / 2,
    z
  );
}

function showerGlassChoice(shower, walls) {
  const len = Math.min(0.9, shower.rot % 2 === 0 ? shower.w : shower.h);
  const headAtMax = shower.rot === 2 || shower.rot === 3;
  const t0 = headAtMax
    ? (shower.rot % 2 === 0 ? shower.x + shower.w : shower.y + shower.h) - len
    : shower.rot % 2 === 0
      ? shower.x
      : shower.y;
  const place = (flip) => {
    const useMin = shower.rot === 0 || shower.rot === 3 ? !flip : flip;
    if (shower.rot % 2 === 0) {
      return {
        side: useMin ? "top" : "bottom",
        axis: "h",
        edge: useMin ? shower.y : shower.y + shower.h,
        t0,
        t1: t0 + len,
      };
    }
    return {
      side: useMin ? "left" : "right",
      axis: "v",
      edge: useMin ? shower.x : shower.x + shower.w,
      t0,
      t1: t0 + len,
    };
  };
  const full0 = shower.rot % 2 === 0 ? shower.x : shower.y;
  const full1 = shower.rot % 2 === 0 ? shower.x + shower.w : shower.y + shower.h;
  const overlap = (panel) => {
    let total = 0;
    for (const wall of walls || []) {
      if (panel.axis === "h") {
        if (wall.axis !== "h" || Math.abs(wall.y - panel.edge) > 0.62) continue;
      } else if (wall.axis !== "v" || Math.abs(wall.x - panel.edge) > 0.62) continue;
      const lo = Math.max(full0, Math.min(wall.t0, wall.t1));
      const hi = Math.min(full1, Math.max(wall.t0, wall.t1));
      if (hi > lo) total += hi - lo;
    }
    return total;
  };
  const primary = place(false);
  const onWall = overlap(primary);
  if (onWall < 0.2) return primary;
  const alt = place(true);
  return overlap(alt) < onWall ? alt : primary;
}

function addShowerRail(parent, shower, cx, cz, mats) {
  const into =
    shower.rot === 0
      ? { x: 1, z: 0 }
      : shower.rot === 2
        ? { x: -1, z: 0 }
        : shower.rot === 1
          ? { x: 0, z: 1 }
          : { x: 0, z: -1 };
  const wallX = shower.rot === 0 ? shower.x : shower.rot === 2 ? shower.x + shower.w : shower.x + shower.w / 2;
  const wallZ = shower.rot === 1 ? shower.y : shower.rot === 3 ? shower.y + shower.h : shower.y + shower.h / 2;
  const stand = 0.055;
  const group = new THREE.Group();
  group.position.set(wallX - cx + into.x * (0.014 + stand), 0, wallZ - cz + into.z * (0.014 + stand));
  group.rotation.y = into.x === 1 ? Math.PI / 2 : into.x === -1 ? -Math.PI / 2 : into.z === -1 ? Math.PI : 0;
  parent.add(group);

  const chrome = mats.chrome;
  const railBottom = 1.02;
  const railTop = 1.86;
  const railH = railTop - railBottom;
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, railH, 16), chrome);
  rail.position.y = (railBottom + railTop) / 2;
  group.add(rail);

  for (const y of [railBottom + 0.06, railTop - 0.06]) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.007, 18), chrome);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, y, -stand + 0.004);
    group.add(disc);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, stand - 0.012, 8), chrome);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, y, -stand / 2);
    group.add(arm);
  }

  const headY = railTop - 0.2;
  const slider = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.028, 14), chrome);
  slider.position.y = headY;
  group.add(slider);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 10), chrome);
  neck.rotation.x = Math.PI / 2;
  neck.position.set(0, headY, 0.038);
  group.add(neck);

  const faceDir = new THREE.Vector3(0, -0.32, 1).normalize();
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.028, 0.016, 24), chrome);
  rose.position.set(0, headY - 0.015, 0.082);
  rose.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), faceDir);
  group.add(rose);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.038, 24), mats.showerFace);
  face.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), faceDir);
  face.position.copy(rose.position).add(faceDir.clone().multiplyScalar(0.009));
  group.add(face);

  const hose = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.01, headY - 0.03, 0.055),
        new THREE.Vector3(0.055, headY - 0.28, 0.04),
        new THREE.Vector3(0.08, 0.82, 0.02),
        new THREE.Vector3(0.045, 1.02, -0.01),
        new THREE.Vector3(0.028, 1.16, -stand + 0.012),
      ]),
      36,
      0.0055,
      7,
      false
    ),
    chrome
  );
  group.add(hose);
  const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.012, 14, 12), chrome);
  elbow.position.set(0.028, 1.16, -stand + 0.012);
  group.add(elbow);
}

function showerScreenRunsFrom(shower, fromRaw, lenRaw) {
  const P = 2 * (shower.w + shower.h);
  if (!Number.isFinite(fromRaw) || !Number.isFinite(lenRaw) || !(lenRaw > 0) || !(P > 0)) return null;
  const len = Math.min(P, Math.max(0.15, lenRaw));
  let cursor = ((fromRaw % P) + P) % P;
  let left = len;
  const sides = [
    { side: "top", len: shower.w },
    { side: "right", len: shower.h },
    { side: "bottom", len: shower.w },
    { side: "left", len: shower.h },
  ];
  const runs = [];
  let guard = 0;
  while (left > 0.004 && guard < 8) {
    guard += 1;
    const pos = ((cursor % P) + P) % P;
    let acc = 0;
    let side = sides[0];
    let local = pos;
    for (let i = 0; i < sides.length; i += 1) {
      if (pos < acc + sides[i].len - 1e-9 || i === sides.length - 1) {
        side = sides[i];
        local = Math.max(0, pos - acc);
        break;
      }
      acc += sides[i].len;
    }
    const take = Math.min(left, Math.max(0, side.len - local));
    if (take <= 0.004) {
      cursor += 0.01;
      left -= 0.01;
      continue;
    }
    if (side.side === "top") runs.push({ side: "top", t0: shower.x + local, t1: shower.x + local + take });
    else if (side.side === "right") runs.push({ side: "right", t0: shower.y + local, t1: shower.y + local + take });
    else if (side.side === "bottom") {
      const x1 = shower.x + shower.w - local;
      runs.push({ side: "bottom", t0: x1 - take, t1: x1 });
    } else {
      const y1 = shower.y + shower.h - local;
      runs.push({ side: "left", t0: y1 - take, t1: y1 });
    }
    cursor += take;
    left -= take;
  }
  return runs;
}

function showerScreenRuns(shower, room) {
  if (Number(room?.showerScreenCount) === 2) {
    const runs = [
      ...(showerScreenRunsFrom(shower, Number(room?.showerScreenFrom), Number(room?.showerScreenLen)) || []),
      ...(showerScreenRunsFrom(shower, Number(room?.showerScreen2From), Number(room?.showerScreen2Len)) || []),
    ];
    return runs.length ? runs : null;
  }
  return showerScreenRunsFrom(shower, Number(room?.showerScreenFrom), Number(room?.showerScreenLen));
}

function addBathroomShower(parent, room, walls, cx, cz, mats) {
  const shower = showerRect3D(room);
  if (!(shower.w > 0.3) || !(shower.h > 0.3)) return;
  const panels = showerScreenRuns(shower, room) || [showerGlassChoice(shower, walls)];
  const tiled = new Set();
  for (const side of ["top", "bottom", "left", "right"]) {
    const spans = showerWallSpans(shower, room, side, walls);
    if (spans.length) tiled.add(side);
    for (const [t0, t1] of spans) addShowerTiles(parent, side, shower, t0, t1, cx, cz, mats);
  }
  for (const panel of panels) {
    addShowerGlass(
      parent,
      panel.side,
      shower,
      panel.t0,
      panel.t1,
      cx,
      cz,
      mats,
      tiled.has(panel.side)
    );
  }
  addShowerRail(parent, shower, cx, cz, mats);
}

function addBathroomFloor(parent, room, cx, cz, mats) {
  const { floorTile, grout, groutLine } = mats;
  const rx = room.x - cx + room.w / 2;
  const rz = room.y - cz + room.h / 2;
  addBox(parent, room.w, 0.04, room.h, rx, 0.02, rz, grout, groutLine);
  for (const rect of bathroomTileRects(room)) {
    addWorldRect(parent, rect, 0.05, 0.035, floorTile, groutLine, cx, cz);
  }
}

function hybridPlankAlongX(pts) {
  const b = ringBounds(pts || []);
  return b.maxX - b.minX >= b.maxY - b.minY;
}

function makeCarpetTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 188 + Math.random() * 22;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function addCarpetFloor(parent, room, cx, cz, mats) {
  const mat = mats.carpet.clone();
  mat.userData.shared = false;
  const tex = mats.carpetTex.clone();
  tex.needsUpdate = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(1, room.w / 0.32), Math.max(1, room.h / 0.32));
  mat.map = tex;
  const geo = new THREE.PlaneGeometry(room.w, room.h);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(room.x - cx + room.w / 2, 0.012, room.y - cz + room.h / 2);
  parent.add(mesh);
}

function addHybridPlankStrip(parent, rect, alongX, index, cx, cz, mats) {
  const fill = mats.hybridTones[((index % mats.hybridTones.length) + mats.hybridTones.length) % mats.hybridTones.length];
  addWorldRect(parent, rect, 0.03, 0.015, fill, mats.hybridLine, cx, cz);
}

function addPorchSteps(parent, rects, cx, cz, mats) {
  const deckTop = 0.048;
  const ground = -0.02;
  const n = rects.length || 1;
  const rise = (deckTop - ground) / n;
  const thick = 0.04;
  rects.forEach((rect, i) => {
    if (!(rect.w > 0.05) || !(rect.h > 0.05)) return;
    const top = deckTop - i * rise;
    addLooseBox(
      parent,
      rect.w,
      thick,
      rect.h,
      rect.x - cx + rect.w / 2,
      top - thick / 2,
      rect.y - cz + rect.h / 2,
      mats.deckTones[(i + 1) % mats.deckTones.length],
      mats.deckLine
    );
  });
}

function addPorchDeck(parent, room, cx, cz, mats) {
  if (!room || !(room.w > 0.05) || !(room.h > 0.05)) return;
  addLooseBox(
    parent,
    room.w,
    0.02,
    room.h,
    room.x - cx + room.w / 2,
    0.01,
    room.y - cz + room.h / 2,
    mats.deckGap,
    mats.deckLine
  );
  const longIsX = roomLayoutLongIsX(room);
  const reverse = roomRotation(room) === 180 || roomRotation(room) === 270;
  const span = longIsX ? room.h : room.w;
  const n = Math.max(2, Math.round((span + DECK_GAP_M) / (DECK_BOARD_M + DECK_GAP_M)));
  const board = (span - (n - 1) * DECK_GAP_M) / n;
  const plankH = 0.028;
  for (let i = 0; i < n; i += 1) {
    const slot = reverse ? n - 1 - i : i;
    const off = slot * (board + DECK_GAP_M);
    const rect = longIsX
      ? { x: room.x, y: room.y + off, w: room.w, h: board }
      : { x: room.x + off, y: room.y, w: board, h: room.h };
    if (rect.w < 0.012 || rect.h < 0.012) continue;
    addLooseBox(
      parent,
      rect.w,
      plankH,
      rect.h,
      rect.x - cx + rect.w / 2,
      0.02 + plankH / 2,
      rect.y - cz + rect.h / 2,
      mats.deckTones[i % mats.deckTones.length],
      mats.deckLine
    );
  }
}

function addHybridFloorRect(parent, rect, alongX, cx, cz, mats) {
  if (!rect || !(rect.w > 0.04) || !(rect.h > 0.04)) return;
  addWorldRect(parent, rect, 0.02, 0.008, mats.hybridGap, mats.hybridLine, cx, cz);
  const pitch = HYBRID_PLANK_M;
  const gap = HYBRID_GAP_M;
  if (alongX) {
    const y0 = Math.floor(rect.y / pitch) * pitch;
    let i = Math.round(y0 / pitch);
    for (let y = y0; y < rect.y + rect.h - 1e-9; y += pitch, i += 1) {
      const yb = Math.max(rect.y, y) + gap / 2;
      const ye = Math.min(rect.y + rect.h, y + pitch) - gap / 2;
      if (ye - yb < 0.02) continue;
      addHybridPlankStrip(parent, { x: rect.x, y: yb, w: rect.w, h: ye - yb }, alongX, i, cx, cz, mats);
    }
  } else {
    const x0 = Math.floor(rect.x / pitch) * pitch;
    let i = Math.round(x0 / pitch);
    for (let x = x0; x < rect.x + rect.w - 1e-9; x += pitch, i += 1) {
      const xb = Math.max(rect.x, x) + gap / 2;
      const xe = Math.min(rect.x + rect.w, x + pitch) - gap / 2;
      if (xe - xb < 0.02) continue;
      addHybridPlankStrip(parent, { x: xb, y: rect.y, w: xe - xb, h: rect.h }, alongX, i, cx, cz, mats);
    }
  }
}

function collectInsideRuns(minT, maxT, step, isInside) {
  const samples = [];
  for (let t = minT; t <= maxT + 1e-9; t += step) samples.push(t);
  if (!samples.length || samples[samples.length - 1] < maxT - 1e-6) samples.push(maxT);
  const inside = samples.map((t) => isInside(t));
  // Land on the real edge, then tuck 1mm past it so the board meets the wall
  // face instead of stopping a sample short or running past the corner.
  const edge = (tIn, tOut) => {
    let lo = tIn;
    let hi = tOut;
    for (let k = 0; k < 16; k += 1) {
      const m = (lo + hi) / 2;
      if (isInside(m)) lo = m;
      else hi = m;
    }
    const dir = Math.sign(tOut - tIn) || 1;
    return lo + dir * 0.001;
  };
  const runs = [];
  let run = null;
  for (let i = 0; i < samples.length; i += 1) {
    if (inside[i]) {
      if (!run) run = { t0: i === 0 ? samples[0] : edge(samples[i], samples[i - 1]), t1: samples[i] };
      else run.t1 = samples[i];
    } else if (run) {
      run.t1 = edge(samples[i - 1], samples[i]);
      runs.push(run);
      run = null;
    }
  }
  if (run) {
    run.t1 = samples[samples.length - 1];
    runs.push(run);
  }
  return runs;
}

function addLivingHybridFloor(parent, inner, rooms, alongX, cx, cz, mats) {
  if (!inner || inner.length < 3) return;
  const b = ringBounds(inner);
  const interiors = interiorRooms(rooms);
  const inLiving = (p) => pointInPolygon(p, inner) && !interiors.some((room) => pointInRoom(p, room));
  const pitch = HYBRID_PLANK_M;
  const gap = HYBRID_GAP_M;
  const step = 0.08;
  // The last board in a row otherwise ends on the plank grid, short of the wall.
  const boardEdge = (at, dir, isInside) => {
    const far = at + dir * (pitch / 2 + 0.02);
    if (isInside(far)) return null;
    if (!isInside(at)) return null;
    let lo = at;
    let hi = far;
    for (let k = 0; k < 16; k += 1) {
      const m = (lo + hi) / 2;
      if (isInside(m)) lo = m;
      else hi = m;
    }
    return lo + dir * 0.001;
  };
  if (alongX) {
    const y0 = Math.floor(b.minY / pitch) * pitch;
    let i = Math.round(y0 / pitch);
    for (let y = y0; y < b.maxY - 1e-9; y += pitch, i += 1) {
      const yMid = y + pitch / 2;
      const yb = y + gap / 2;
      const ye = y + pitch - gap / 2;
      if (ye - yb < 0.02) continue;
      const runs = collectInsideRuns(b.minX, b.maxX, step, (x) => inLiving({ x, y: yMid }));
      for (const run of runs) {
        const x = Math.min(run.t0, run.t1);
        const w = Math.abs(run.t1 - run.t0);
        if (w < 0.06) continue;
        const xMid = (run.t0 + run.t1) / 2;
        const yLo = boardEdge(yMid, -1, (yy) => inLiving({ x: xMid, y: yy }));
        const yHi = boardEdge(yMid, 1, (yy) => inLiving({ x: xMid, y: yy }));
        const yStart = yLo == null ? yb : yLo;
        const yEnd = yHi == null ? ye : yHi;
        if (yEnd - yStart < 0.02) continue;
        addHybridPlankStrip(parent, { x, y: yStart, w, h: yEnd - yStart }, alongX, i, cx, cz, mats);
      }
    }
  } else {
    const x0 = Math.floor(b.minX / pitch) * pitch;
    let i = Math.round(x0 / pitch);
    for (let x = x0; x < b.maxX - 1e-9; x += pitch, i += 1) {
      const xMid = x + pitch / 2;
      const xb = x + gap / 2;
      const xe = x + pitch - gap / 2;
      if (xe - xb < 0.02) continue;
      const runs = collectInsideRuns(b.minY, b.maxY, step, (y) => inLiving({ x: xMid, y }));
      for (const run of runs) {
        const y = Math.min(run.t0, run.t1);
        const h = Math.abs(run.t1 - run.t0);
        if (h < 0.06) continue;
        const yMid = (run.t0 + run.t1) / 2;
        const xLo = boardEdge(xMid, -1, (xx) => inLiving({ x: xx, y: yMid }));
        const xHi = boardEdge(xMid, 1, (xx) => inLiving({ x: xx, y: yMid }));
        const xStart = xLo == null ? xb : xLo;
        const xEnd = xHi == null ? xe : xHi;
        if (xEnd - xStart < 0.02) continue;
        addHybridPlankStrip(parent, { x: xStart, y, w: xEnd - xStart, h }, alongX, i, cx, cz, mats);
      }
    }
  }
}

const TABLE_H = 0.52;

function bedLinen(bed, inward) {
  const fromHead = 0.5;
  const foldAlong = 0.18;
  const alongX = Math.abs(inward?.x || 0) >= Math.abs(inward?.y || 0);
  const sign = alongX ? Math.sign(inward?.x || 1) || 1 : Math.sign(inward?.y || 1) || 1;
  if (alongX) {
    return {
      alongX: true,
      sheet: {
        x: sign > 0 ? bed.x : bed.x + bed.w - fromHead,
        y: bed.y,
        w: fromHead,
        h: bed.h,
      },
      fold: {
        x: sign > 0 ? bed.x + fromHead : bed.x + bed.w - fromHead - foldAlong,
        y: bed.y,
        w: foldAlong,
        h: bed.h,
      },
    };
  }
  return {
    alongX: false,
    sheet: {
      x: bed.x,
      y: sign > 0 ? bed.y : bed.y + bed.h - fromHead,
      w: bed.w,
      h: fromHead,
    },
    fold: {
      x: bed.x,
      y: sign > 0 ? bed.y + fromHead : bed.y + bed.h - fromHead - foldAlong,
      w: bed.w,
      h: foldAlong,
    },
  };
}

function roundedDrapeGeometry(length, topY, thickness, radius, floorY) {
  const R = radius;
  const t = Math.min(thickness, R * 0.55);
  const shape = new THREE.Shape();
  const cy = topY - R;
  shape.moveTo(0, floorY);
  shape.lineTo(0, cy);
  shape.absarc(R, cy, R, Math.PI, Math.PI / 2, true);
  shape.lineTo(R, topY - t);
  shape.absarc(R, cy, Math.max(0.004, R - t), Math.PI / 2, Math.PI, false);
  shape.lineTo(t, floorY);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.04, length),
    bevelEnabled: false,
    curveSegments: 14,
  });
  geo.translate(0, 0, -Math.max(0.04, length) / 2);
  geo.computeVertexNormals();
  return geo;
}

function addDrapedLinen(parent, rect, alongX, topH, topY, cx, cz, mats) {
  if (!rect) return;
  const overhang = 0.012;
  const radius = 0.036;
  const floorY = 0.012;
  const t = Math.max(0.006, topH);
  const inset = radius - overhang;
  const cap = alongX
    ? { x: rect.x, y: rect.y + inset, w: rect.w, h: Math.max(0.05, rect.h - inset * 2) }
    : { x: rect.x + inset, y: rect.y, w: Math.max(0.05, rect.w - inset * 2), h: rect.h };
  addWorldRectThin(parent, cap, t, topY - t / 2, mats.sheet, mats.softLine, cx, cz);

  const length = alongX ? rect.w : rect.h;
  const place = (geo, x, z, rotY) => {
    const mesh = new THREE.Mesh(geo, mats.sheet);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = rotY;
    parent.add(mesh);
  };
  if (alongX) {
    const x = rect.x - cx + rect.w / 2;
    place(roundedDrapeGeometry(length, topY, t, radius, floorY), x, rect.y - overhang - cz, -Math.PI / 2);
    place(
      roundedDrapeGeometry(length, topY, t, radius, floorY),
      x,
      rect.y + rect.h + overhang - cz,
      Math.PI / 2
    );
  } else {
    const z = rect.y - cz + rect.h / 2;
    place(roundedDrapeGeometry(length, topY, t, radius, floorY), rect.x - overhang - cx, z, 0);
    place(
      roundedDrapeGeometry(length, topY, t, radius, floorY),
      rect.x + rect.w + overhang - cx,
      z,
      Math.PI
    );
  }
}

function addBedsideTable(parent, ns, inward, cx, cz, mats) {
  if (!ns || !(ns.w > 0.04) || !(ns.h > 0.04)) return;
  addWorldRect(parent, ns, TABLE_H, TABLE_H / 2, mats.timber, mats.timberLine, cx, cz);
  const faceX = Math.abs(inward?.x || 0) >= Math.abs(inward?.y || 0);
  const sign = faceX ? Math.sign(inward?.x || 1) || 1 : Math.sign(inward?.y || 1) || 1;
  const nx = ns.x - cx + ns.w / 2;
  const nz = ns.y - cz + ns.h / 2;
  const half = faceX ? ns.w / 2 : ns.h / 2;
  const across = Math.max(0.12, faceX ? ns.h : ns.w);
  const drawerW = across * 0.78;
  const faceT = 0.016;
  const gap = 0.01;
  const marginY = 0.02;
  const drawerH = (TABLE_H - marginY * 2 - gap * 2) / 3;
  const front = half + faceT / 2 + 0.002;
  for (let i = 0; i < 3; i += 1) {
    const y = marginY + drawerH / 2 + i * (drawerH + gap);
    const px = faceX ? nx + sign * front : nx;
    const pz = faceX ? nz : nz + sign * front;
    addThinBox(
      parent,
      faceX ? faceT : drawerW,
      drawerH,
      faceX ? drawerW : faceT,
      px,
      y,
      pz,
      mats.timber,
      mats.timberLine
    );
    const handleOut = front + faceT / 2 + 0.006;
    const handleW = Math.min(0.11, drawerW * 0.42);
    addThinBox(
      parent,
      faceX ? 0.01 : handleW,
      0.012,
      faceX ? handleW : 0.01,
      faceX ? nx + sign * handleOut : nx,
      y,
      faceX ? nz : nz + sign * handleOut,
      mats.dark,
      mats.darkLine
    );
  }

  const baseR = 0.05;
  const base = new THREE.Mesh(new THREE.SphereGeometry(baseR, 22, 16), mats.lampBase);
  base.position.set(nx, TABLE_H + baseR * 0.96, nz);
  base.userData.noShadow = true;
  parent.add(base);

  const shadeH = 0.13;
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.09, shadeH, 24, 1, true),
    mats.lampShade
  );
  const shadeY = TABLE_H + baseR * 1.85 + shadeH / 2;
  shade.position.set(nx, shadeY, nz);
  shade.userData.noShadow = true;
  parent.add(shade);

  const glow = new THREE.PointLight(0xffb45a, 0.85, 2.2, 2);
  glow.position.set(nx, shadeY - shadeH * 0.15, nz);
  glow.castShadow = true;
  glow.shadow.mapSize.set(256, 256);
  glow.shadow.camera.near = 0.05;
  glow.shadow.camera.far = 2.2;
  glow.shadow.bias = -0.005;
  glow.shadow.normalBias = 0.04;
  parent.add(glow);
}

function bathroomVanity3D(room) {
  const side = bathroomVanitySide(room);
  const frame = roomWallFrame(room, side);
  const hung = room?.vanityWm === "hung";
  const length = Math.min(hung ? WALL_HUNG_VANITY_M : VANITY_WIDTH_M, Math.max(0.2, frame.wallLen - 0.05));
  const roomDepth = side === "left" || side === "right" ? room.w : room.h;
  const depth = Math.min(hung ? WALL_HUNG_VANITY_DEPTH_M : VANITY_DEPTH_M, Math.max(0.15, roomDepth - 0.05));
  const maxAlong = Math.max(0, frame.wallLen - length);
  const storedAlong = Number(room?.vanityAlong);
  const alongM = Math.max(0, Math.min(maxAlong, Number.isFinite(storedAlong) ? storedAlong : 0));
  return {
    rect: wallBoxRect(frame.origin, frame.along, frame.inward, alongM, alongM + length, 0, depth),
    inward: frame.inward,
    along: frame.along,
    origin: frame.origin,
    alongM,
    length,
    depth,
    hung,
  };
}

function addVanityTap(parent, x, z, inward, yTop, cx, cz, chrome) {
  const group = new THREE.Group();
  group.position.set(x - cx, yTop, z - cz);
  const ix = inward?.x || 0;
  const iz = inward?.y || 0;
  group.rotation.y = ix > 0.5 ? Math.PI / 2 : ix < -0.5 ? -Math.PI / 2 : iz < -0.5 ? Math.PI : 0;
  parent.add(group);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.012, 18), chrome);
  base.position.set(0, 0.006, 0);
  group.add(base);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.055, 14), chrome);
  stem.position.set(0, 0.038, 0);
  group.add(stem);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 12), chrome);
  spout.rotation.x = Math.PI / 2;
  spout.position.set(0, 0.062, 0.04);
  group.add(spout);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.018, 10), chrome);
  tip.position.set(0, 0.052, 0.092);
  group.add(tip);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.04, 0.008), chrome);
  lever.position.set(0, 0.086, -0.012);
  lever.rotation.x = -0.45;
  group.add(lever);
}

function addBathroomVanity(parent, room, cx, cz, mats) {
  const { rect, inward, along, origin, alongM, length, depth, hung } = bathroomVanity3D(room);
  if (!rect || !(rect.w > 0.08) || !(rect.h > 0.08)) return;
  const faceX = Math.abs(inward?.x || 0) >= Math.abs(inward?.y || 0);
  const sign = faceX ? Math.sign(inward?.x || 1) || 1 : Math.sign(inward?.y || 1) || 1;
  const faceInset = 0.018;
  const carcass = faceX
    ? sign > 0
      ? { x: rect.x, y: rect.y, w: Math.max(0.08, rect.w - faceInset), h: rect.h }
      : { x: rect.x + faceInset, y: rect.y, w: Math.max(0.08, rect.w - faceInset), h: rect.h }
    : sign > 0
      ? { x: rect.x, y: rect.y, w: rect.w, h: Math.max(0.08, rect.h - faceInset) }
      : { x: rect.x, y: rect.y + faceInset, w: rect.w, h: Math.max(0.08, rect.h - faceInset) };
  const kick = faceX
    ? {
        x: sign > 0 ? rect.x : rect.x + VANITY_KICK_INSET,
        y: rect.y,
        w: Math.max(0.08, rect.w - VANITY_KICK_INSET),
        h: rect.h,
      }
    : {
        x: rect.x,
        y: sign > 0 ? rect.y : rect.y + VANITY_KICK_INSET,
        w: rect.w,
        h: Math.max(0.08, rect.h - VANITY_KICK_INSET),
      };
  const bodyBase = hung ? WALL_HUNG_GAP_M : VANITY_KICK_H;
  const bodyH = VANITY_H - bodyBase;
  if (!hung) addWorldRect(parent, kick, VANITY_KICK_H, VANITY_KICK_H / 2, mats.fill, mats.softLine, cx, cz);
  addWorldRect(parent, carcass, bodyH, bodyBase + bodyH / 2, mats.fill, mats.softLine, cx, cz);

  const alongS = faceX ? Math.sign(along?.y || 1) || 1 : Math.sign(along?.x || 1) || 1;
  const nx = rect.x - cx + rect.w / 2;
  const nz = rect.y - cz + rect.h / 2;
  const half = faceX ? rect.w / 2 : rect.h / 2;
  const across = Math.max(0.28, faceX ? rect.h : rect.w);
  const faceT = 0.016;
  const front = half + faceT / 2 + 0.002;
  const sideM = 0.008;
  const midGap = 0.008;
  const colW = (across - sideM * 2 - midGap) / 2;
  const alongIsRight = (along?.x || 0) * (inward?.y || 0) - (along?.y || 0) * (inward?.x || 0) > 0;
  const fromStart = (t0) => (t0 === 0 ? sideM + colW / 2 : sideM + colW + midGap + colW / 2);
  const doorT0 = alongIsRight ? 0 : 0.5;
  const drawerT0 = alongIsRight ? 0.5 : 0;
  const drawerOff = (fromStart(drawerT0) - across / 2) * alongS;
  const doorOff = (fromStart(doorT0) - across / 2) * alongS;
  const marginY = 0.008;
  const gapY = 0.008;
  const drawerCount = hung ? 2 : 3;
  const drawerGaps = hung ? 1 : 2;
  const drawerH = (bodyH - marginY * 2 - gapY * drawerGaps) / drawerCount;
  const placeFront = (sizeW, sizeH, y, offset) => {
    addThinBox(
      parent,
      faceX ? faceT : sizeW,
      sizeH,
      faceX ? sizeW : faceT,
      faceX ? nx + sign * front : nx + offset,
      y,
      faceX ? nz + offset : nz + sign * front,
      mats.fill,
      mats.softLine
    );
  };
  if (hung) {
    const drawerW = across - sideM * 2;
    for (let i = 0; i < drawerCount; i += 1) {
      const y = bodyBase + marginY + drawerH / 2 + i * (drawerH + gapY);
      placeFront(drawerW, drawerH, y, 0);
    }
  } else {
    for (let i = 0; i < drawerCount; i += 1) {
      const y = bodyBase + marginY + drawerH / 2 + i * (drawerH + gapY);
      placeFront(colW, drawerH, y, drawerOff);
    }
    const doorH = bodyH - marginY * 2;
    const doorY = bodyBase + bodyH / 2;
    placeFront(colW, doorH, doorY, doorOff);
  }

  const width = length;
  const back = {
    x: origin.x + along.x * alongM,
    y: origin.y + along.y * alongM,
  };
  const topT = 0.02;
  const topY = VANITY_H + topT / 2;
  const frontDeck = Math.min(0.06, depth * 0.16);
  const backDeck = Math.min(0.11, depth * 0.3);
  const basinD = Math.max(0.08, depth - frontDeck - backDeck);
  const basinW = Math.min(0.5, Math.max(0.2, width * 0.56));
  const basinAlong0 = (width - basinW) / 2;
  const basinIn0 = backDeck;
  const slab = (t0, t1, d0, d1) => {
    if (t1 - t0 < 0.04 || d1 - d0 < 0.04) return;
    addWorldRect(
      parent,
      wallBoxRect(back, along, inward, t0, t1, d0, d1),
      topT,
      topY,
      mats.fill,
      mats.softLine,
      cx,
      cz
    );
  };
  slab(0, width, 0, basinIn0);
  slab(0, width, basinIn0 + basinD, depth);
  slab(0, basinAlong0, basinIn0, basinIn0 + basinD);
  slab(basinAlong0 + basinW, width, basinIn0, basinIn0 + basinD);

  const lip = 0.01;
  const bowlH = 0.08;
  const bowlFloor = wallBoxRect(
    back,
    along,
    inward,
    basinAlong0 + lip,
    basinAlong0 + basinW - lip,
    basinIn0 + lip,
    basinIn0 + basinD - lip
  );
  addWorldRect(parent, bowlFloor, 0.012, VANITY_H - bowlH + 0.006, mats.fill, mats.softLine, cx, cz);
  const bowlWall = (t0, t1, d0, d1) => {
    if (t1 - t0 < 0.008 || d1 - d0 < 0.008) return;
    addWorldRectThin(
      parent,
      wallBoxRect(back, along, inward, t0, t1, d0, d1),
      bowlH,
      VANITY_H - bowlH / 2,
      mats.fill,
      mats.softLine,
      cx,
      cz
    );
  };
  bowlWall(basinAlong0, basinAlong0 + lip, basinIn0, basinIn0 + basinD);
  bowlWall(basinAlong0 + basinW - lip, basinAlong0 + basinW, basinIn0, basinIn0 + basinD);
  bowlWall(basinAlong0, basinAlong0 + basinW, basinIn0, basinIn0 + lip);
  bowlWall(basinAlong0, basinAlong0 + basinW, basinIn0 + basinD - lip, basinIn0 + basinD);

  const tap = {
    x: back.x + along.x * (width / 2) + inward.x * (backDeck * 0.42),
    y: back.y + along.y * (width / 2) + inward.y * (backDeck * 0.42),
  };
  addVanityTap(parent, tap.x, tap.y, inward, VANITY_H + topT, cx, cz, mats.chrome);

  const splashH = 0.2;
  const splashY = VANITY_H + topT;
  const tileAlong = 0.3;
  const g = 0.003;
  const tileT = 0.01;
  const proud = 0.008;
  for (let t = 0; t < width - 0.001; t += tileAlong) {
    const module = Math.min(tileAlong, width - t);
    const inset = Math.min(g / 2, module * 0.08);
    const tl = module - inset * 2;
    if (tl < 0.04) continue;
    addWorldRectThin(
      parent,
      wallBoxRect(back, along, inward, t + inset, t + inset + tl, proud, proud + tileT),
      splashH - g,
      splashY + (splashH - g) / 2 + g / 2,
      mats.wallTile,
      mats.groutLine,
      cx,
      cz
    );
  }

  const mirrorW = width;
  const mirrorAlong0 = 0;
  const mirrorH = 1.0;
  const mirrorY = splashY + splashH;
  addWorldRectThin(
    parent,
    wallBoxRect(
      back,
      along,
      inward,
      mirrorAlong0,
      mirrorAlong0 + mirrorW,
      proud + 0.004,
      proud + 0.016
    ),
    mirrorH,
    mirrorY + mirrorH / 2,
    mats.mirror,
    mats.softLine,
    cx,
    cz
  );
}

function toiletStyleOf(room) {
  return room?.toiletStyle === "plain" || room?.toiletStyle === "none" ? room.toiletStyle : "clear";
}

function toiletAlongRange(wallLen, tankAlong, style = "clear") {
  const extra = style === "clear" ? Math.max(0, (TOILET_CLEAR_ALONG_M - tankAlong) / 2) : 0;
  const minAlong = extra;
  const maxAlong = Math.max(minAlong, wallLen - tankAlong - extra);
  return { minAlong, maxAlong };
}

function defaultToiletPlacement(room) {
  const side = room.h >= room.w ? "bottom" : "right";
  const wallLen = side === "left" || side === "right" ? room.h : room.w;
  const tankAlong = Math.min(TOILET_TANK_ALONG_M, Math.max(0.2, wallLen - 0.05));
  const { minAlong, maxAlong } = toiletAlongRange(wallLen, tankAlong);
  return {
    side,
    along: Math.max(minAlong, Math.min(maxAlong, wallLen - tankAlong - 0.04)),
  };
}

function bathroomToilet3D(room) {
  const kind = roomKind(room);
  if (kind === "customRoom" && !room?.customIncludeToilet) return null;
  if (kind !== "bathroom" && kind !== "powder" && kind !== "customRoom") return null;
  if (toiletStyleOf(room) === "none") return null;
  const def = defaultToiletPlacement(room);
  const stored = room?.toiletSide;
  const toiletSide =
    stored === "top" || stored === "right" || stored === "bottom" || stored === "left"
      ? stored
      : def.side;
  const frame = roomWallFrame(room, toiletSide);
  const tankAlong = Math.min(TOILET_TANK_ALONG_M, Math.max(0.2, frame.wallLen - 0.05));
  const roomDepth = toiletSide === "left" || toiletSide === "right" ? room.w : room.h;
  const tankDepth = Math.min(TOILET_TANK_DEPTH_M, Math.max(0.1, roomDepth * 0.35));
  const bowlWidth = Math.min(TOILET_BOWL_WIDTH_M, tankAlong);
  const bowlLength = Math.min(TOILET_BOWL_LENGTH_M, Math.max(0.25, roomDepth - tankDepth - 0.05));
  const { minAlong, maxAlong } = toiletAlongRange(frame.wallLen, tankAlong, toiletStyleOf(room));
  const storedAlong = Number(room?.toiletAlong);
  const alongM = Number.isFinite(storedAlong)
    ? Math.max(minAlong, Math.min(maxAlong, storedAlong))
    : Math.max(minAlong, Math.min(maxAlong, def.along));
  const { origin, along, inward } = frame;
  const tank = wallBoxRect(origin, along, inward, alongM, alongM + tankAlong, 0, tankDepth);
  const mid = alongM + tankAlong / 2;
  const overlap = Math.min(0.05, tankDepth * 0.3);
  const bowlFront = tankDepth - overlap + bowlLength;
  const bowl = wallBoxRect(
    origin,
    along,
    inward,
    mid - bowlWidth / 2,
    mid + bowlWidth / 2,
    tankDepth - overlap,
    bowlFront
  );
  return { tank, bowl, origin, along, inward, alongM, tankAlong, tankDepth, bowlWidth, bowlFront, side: toiletSide };
}

function toiletDShape(width, z0, z1) {
  const hw = width / 2;
  const yBack = -z0;
  const yFront = -z1;
  const radius = Math.min(hw * 0.98, Math.max(0.05, (z1 - z0) * 0.72));
  const straight = yFront + radius;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, yBack);
  shape.lineTo(hw, yBack);
  shape.lineTo(hw, straight);
  shape.absarc(0, straight, radius, 0, Math.PI, true);
  shape.closePath();
  return shape;
}

function addToiletPrism(parent, width, z0, z1, y0, height, bevel, material, taper = 0) {
  const b = Math.min(bevel, height * 0.35, width * 0.2);
  const geo = new THREE.ExtrudeGeometry(toiletDShape(width, z0, z1), {
    depth: Math.max(0.012, height - b * 2),
    bevelEnabled: b > 0.004,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 20,
  });
  geo.rotateX(-Math.PI / 2);
  if (taper > 0) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const pos = geo.attributes.position;
    const ySpan = Math.max(0.001, bb.max.y - bb.min.y);
    const zSpan = Math.max(0.001, bb.max.z - bb.min.z);
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const heightT = (y - bb.min.y) / ySpan;
      const frontT = (z - bb.min.z) / zSpan;
      pos.setZ(i, z - (1 - heightT) * frontT * taper);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = y0;
  parent.add(mesh);
  return mesh;
}

function addBathroomToilet(parent, room, cx, cz, mats) {
  const t = bathroomToilet3D(room);
  if (!t) return;
  const group = new THREE.Group();
  const hx = t.origin.x + t.along.x * (t.alongM + t.tankAlong / 2);
  const hz = t.origin.y + t.along.y * (t.alongM + t.tankAlong / 2);
  group.position.set(hx - cx, 0, hz - cz);
  const ix = t.inward.x;
  const iz = t.inward.y;
  group.rotation.y = ix > 0.5 ? Math.PI / 2 : ix < -0.5 ? -Math.PI / 2 : iz < -0.5 ? Math.PI : 0;
  parent.add(group);

  const cisternW = Math.min(0.38, t.tankAlong);
  const radius = Math.min(0.022, t.tankDepth / 2 - 0.008, cisternW / 2 - 0.008);
  const cisternH = 0.8;
  const cistern = new THREE.Mesh(
    new RoundedBoxGeometry(cisternW, cisternH, t.tankDepth, 4, Math.max(0.012, radius)),
    mats.ceramic
  );
  cistern.position.set(0, cisternH / 2, t.tankDepth / 2);
  group.add(cistern);

  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 20), mats.chrome);
  button.position.set(0, cisternH + 0.004, t.tankDepth * 0.58);
  group.add(button);

  const panZ0 = t.tankDepth * 0.42;
  const panZ1 = Math.max(panZ0 + 0.28, t.bowlFront);
  const panW = t.bowlWidth;
  addToiletPrism(group, panW, panZ0, panZ1, 0.015, 0.34, 0.016, mats.ceramic, 0.2);
  addToiletPrism(group, panW * 0.9, panZ0 + 0.03, panZ1 - 0.02, 0.355, 0.045, 0.014, mats.ceramic);
}

function addTvLogo(parent, rect, inward, cx, cz, material) {
  if (!rect || !inward) return;
  const faceX = Math.abs(inward.x) >= Math.abs(inward.y);
  const depth = faceX ? rect.w : rect.h;
  const across = faceX ? rect.h : rect.w;
  const sign = faceX ? Math.sign(inward.x || 1) || 1 : Math.sign(inward.y || 1) || 1;
  const aspect = 1467 / 825;
  const maxW = Math.max(0.4, across - 0.08);
  const maxH = 0.66;
  let screenW = maxW;
  let screenH = screenW / aspect;
  if (screenH > maxH) {
    screenH = maxH;
    screenW = screenH * aspect;
  }
  const nx = rect.x - cx + rect.w / 2;
  const nz = rect.y - cz + rect.h / 2;
  const proud = depth / 2 + 0.004;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), material);
  plane.position.set(faceX ? nx + sign * proud : nx, 0.825, faceX ? nz : nz + sign * proud);
  if (faceX) plane.rotation.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
  else if (sign < 0) plane.rotation.y = Math.PI;
  parent.add(plane);
}

function addCoffeeTable(parent, rect, cx, cz, timber, line) {
  if (!rect || !(rect.w > 0.2) || !(rect.h > 0.2)) return;
  const tableH = 0.4;
  const topT = 0.028;
  addWorldRectThin(parent, rect, topT, tableH - topT / 2, timber, line, cx, cz);
  const leg = 0.04;
  const inset = 0.08;
  const legH = tableH - topT;
  const xs = [rect.x + inset, rect.x + rect.w - inset];
  const zs = [rect.y + inset, rect.y + rect.h - inset];
  for (const x of xs) {
    for (const z of zs) {
      addThinBox(parent, leg, legH, leg, x - cx, legH / 2, z - cz, timber, line);
    }
  }
}

function addTvUnit(parent, rect, inward, cx, cz, timber, line) {
  if (!rect || !inward || !(rect.w > 0.2) || !(rect.h > 0.2)) return;
  const faceX = Math.abs(inward.x) >= Math.abs(inward.y);
  const sign = faceX ? Math.sign(inward.x || 1) || 1 : Math.sign(inward.y || 1) || 1;
  const depth = Math.max(0.2, faceX ? rect.w : rect.h);
  const across = Math.max(0.6, faceX ? rect.h : rect.w);
  const nx = rect.x - cx + rect.w / 2;
  const nz = rect.y - cz + rect.h / 2;
  const H = 0.45;
  const panel = 0.018;
  const topT = 0.02;
  const botT = 0.018;
  const backT = 0.012;
  const put = (su, sv, sh, u, y, v) => {
    addThinBox(
      parent,
      faceX ? sv : su,
      sh,
      faceX ? su : sv,
      nx + (faceX ? sign * v : u),
      y,
      nz + (faceX ? u : sign * v),
      timber,
      line
    );
  };

  const sideU = across / 2 - panel / 2;
  put(panel, depth, H, -sideU, H / 2, 0);
  put(panel, depth, H, sideU, H / 2, 0);
  put(across, depth, topT, 0, H - topT / 2, 0);
  put(across, depth, botT, 0, botT / 2, 0);

  const innerH = H - topT - botT;
  const innerY = botT + innerH / 2;
  const innerAcross = across - panel * 2;
  put(innerAcross, backT, innerH, 0, innerY, -depth / 2 + backT / 2);

  const bayW = (innerAcross - panel * 2) / 3;
  const leftInner = -innerAcross / 2;
  const bayCenter = (i) => leftInner + i * (bayW + panel) + bayW / 2;
  const divDepth = depth - backT;
  for (const i of [0, 1]) {
    put(panel, divDepth, innerH, leftInner + (i + 1) * bayW + panel / 2 + i * panel, innerY, backT / 2);
  }

  const shelfT = 0.016;
  const shelfDepth = Math.max(0.08, depth - backT - 0.02);
  const shelfV = (backT - 0.02) / 2;
  const shelf = (i, y) => put(Math.max(0.08, bayW - 0.006), shelfDepth, shelfT, bayCenter(i), y, shelfV);
  shelf(0, botT + innerH * 0.5);
  shelf(2, botT + innerH * 0.5);
  shelf(1, botT + innerH * 0.34);
  shelf(1, botT + innerH * 0.67);

  const doorT = 0.016;
  const gap = 0.008;
  const doorW = Math.max(0.12, bayW - gap * 2);
  const doorH = Math.max(0.12, innerH - gap * 2);
  const doorV = depth / 2 + doorT / 2 + 0.001;
  for (const i of [0, 2]) {
    put(doorW, doorT, doorH, bayCenter(i), innerY, doorV);
  }
}

function sinkPartsM(alongLen, acrossLen, mirror) {
  const sx = alongLen / 1.155;
  const sy = acrossLen / 0.495;
  const rimL = 0.02 * sx;
  const rimR = 0.02 * sx;
  const rear = 0.058 * sy;
  const bowlW = 0.34 * sx;
  const bowl1W = bowlW * 0.75;
  const bowl2W = bowlW;
  const bowlH = 0.4 * sy;
  const bowlY = Math.max(0.02 * sy, acrossLen - bowlH - rear);
  const divider = 0.035 * sx;
  const gap = 0.045 * sx;
  const drainW = Math.max(0.02 * sx, alongLen - rimL - rimR - gap - bowl1W - divider - bowl2W);
  const bowlShift = -0.03 * sx;
  let bowl1X = rimL + drainW + gap + bowlShift;
  let bowl2X = bowl1X + bowl1W + divider;
  let grooveX0 = rimL + 0.055 * sx;
  let grooveX1 = rimL + drainW - 0.055 * sx;
  const grooveY0 = 0.09 * sy;
  const grooveY1 = acrossLen - 0.09 * sy;
  if (mirror) {
    const flip = (x, w) => alongLen - x - w;
    const g0 = alongLen - grooveX1;
    grooveX1 = alongLen - grooveX0;
    grooveX0 = g0;
    const b1 = flip(bowl1X, bowl1W);
    const b2 = flip(bowl2X, bowl2W);
    bowl1X = b1;
    bowl2X = b2;
  }
  const n = Math.max(2, Math.round((grooveY1 - grooveY0) / (0.035 * sy)) + 1);
  const grooves = [];
  for (let i = 0; i < n; i += 1) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    grooves.push(grooveY0 + (grooveY1 - grooveY0) * t);
  }
  return {
    alongLen,
    acrossLen,
    bowl1X,
    bowl1W,
    bowl2X,
    bowl2W,
    bowlY,
    bowlH,
    grooveX0,
    grooveX1,
    grooves,
  };
}

function addKitchenSink(parent, room, cx, cz, mats) {
  const placed = resolveKitchenAppliance(room, "sink");
  if (!placed) return;
  const rect = sinkRectOnBench(placed.bench, placed.along);
  let frame;
  if (placed.bench.alongAxis === "x" && placed.bench.wall === "min") {
    frame = {
      origin: { x: rect.x, y: rect.y + rect.h },
      along: { x: rect.w, y: 0 },
      across: { x: 0, y: -rect.h },
    };
  } else if (placed.bench.alongAxis === "x") {
    frame = {
      origin: { x: rect.x, y: rect.y },
      along: { x: rect.w, y: 0 },
      across: { x: 0, y: rect.h },
    };
  } else if (placed.bench.wall === "min") {
    frame = {
      origin: { x: rect.x + rect.w, y: rect.y },
      along: { x: 0, y: rect.h },
      across: { x: -rect.w, y: 0 },
    };
  } else {
    frame = {
      origin: { x: rect.x, y: rect.y },
      along: { x: 0, y: rect.h },
      across: { x: rect.w, y: 0 },
    };
  }
  const origin = rotatedLocalPoint(room, frame.origin);
  const along = rotatedLocalVec(room, frame.along);
  const across = rotatedLocalVec(room, frame.across);
  const alongLen = Math.hypot(along.x, along.y) || 1;
  const acrossLen = Math.hypot(across.x, across.y) || 1;
  const au = { x: along.x / alongLen, y: along.y / alongLen };
  const av = { x: across.x / acrossLen, y: across.y / acrossLen };
  const group = new THREE.Group();
  group.position.set(origin.x - cx, 0, origin.y - cz);
  group.rotation.y = Math.atan2(-au.y, au.x);
  const ccw = -au.y * av.x + au.x * av.y;
  if (ccw < 0) group.scale.z = -1;
  parent.add(group);

  const parts = sinkPartsM(alongLen, acrossLen, Boolean(room?.sinkMirror));
  const deckT = 0.0035;
  const deckBase = BENCH_HEIGHT_M + 0.001;
  const deckY = deckBase + deckT / 2;
  const steel = mats.steel;
  const lineMat = mats.softLine;
  const sheet = (u0, v0, u1, v1, y, h, mat, lined) => {
    const su = u1 - u0;
    const sv = v1 - v0;
    if (su < 0.004 || sv < 0.004 || h < 0.001) return;
    const geo = new THREE.BoxGeometry(su, h, sv);
    if (lined) {
      addOutlined(group, geo, mat, lineMat, (u0 + u1) / 2, y, (v0 + v1) / 2);
      return;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((u0 + u1) / 2, y, (v0 + v1) / 2);
    group.add(mesh);
  };
  const bowls = [
    { u0: parts.bowl1X, u1: parts.bowl1X + parts.bowl1W },
    { u0: parts.bowl2X, u1: parts.bowl2X + parts.bowl2W },
  ].sort((a, b) => a.u0 - b.u0);
  const left = bowls[0];
  const right = bowls[1];
  const v0 = parts.bowlY;
  const v1 = parts.bowlY + parts.bowlH;
  sheet(left.u0, 0, right.u1, v0, deckY, deckT, steel, true);
  sheet(left.u0, v1, right.u1, acrossLen, deckY, deckT, steel, true);
  sheet(left.u1, v0, right.u0, v1, deckY, deckT, steel, true);

  const gu0 = Math.min(parts.grooveX0, parts.grooveX1);
  const gu1 = Math.max(parts.grooveX0, parts.grooveX1);
  const slotHalf = 0.003;
  const deckWithGrooves = (u0, v0s, u1, v1s) => {
    const band0 = Math.max(u0, gu0);
    const band1 = Math.min(u1, gu1);
    if (!(band1 - band0 > 0.01) || !parts.grooves.length) {
      sheet(u0, v0s, u1, v1s, deckY, deckT, steel, true);
      return;
    }
    if (band0 - u0 > 0.004) sheet(u0, v0s, band0, v1s, deckY, deckT, steel, true);
    if (u1 - band1 > 0.004) sheet(band1, v0s, u1, v1s, deckY, deckT, steel, true);
    let cursor = v0s;
    for (const gv of parts.grooves) {
      const a = Math.max(v0s, gv - slotHalf);
      const b = Math.min(v1s, gv + slotHalf);
      if (b - a < 0.002) continue;
      if (a - cursor > 0.004) sheet(band0, cursor, band1, a, deckY, deckT, steel, true);
      const chH = 0.008;
      const chTop = deckBase + deckT + 0.0015;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(band1 - band0, chH, b - a), mats.groove);
      mesh.position.set((band0 + band1) / 2, chTop - chH / 2, (a + b) / 2);
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      group.add(mesh);
      cursor = b;
    }
    if (v1s - cursor > 0.004) sheet(band0, cursor, band1, v1s, deckY, deckT, steel, true);
  };
  deckWithGrooves(0, 0, left.u0, acrossLen);
  deckWithGrooves(right.u1, 0, alongLen, acrossLen);

  const bowlDepth = 0.14;
  const floorT = 0.0035;
  const wallT = 0.004;
  const floorY = deckBase - bowlDepth + floorT / 2;
  const wallH = bowlDepth - floorT;
  const wallY = deckBase - wallH / 2;
  for (const b of bowls) {
    sheet(b.u0, v0, b.u1, v1, floorY, floorT, steel, true);
    sheet(b.u0, v0, b.u0 + wallT, v1, wallY, wallH, steel, false);
    sheet(b.u1 - wallT, v0, b.u1, v1, wallY, wallH, steel, false);
    sheet(b.u0 + wallT, v0, b.u1 - wallT, v0 + wallT, wallY, wallH, steel, false);
    sheet(b.u0 + wallT, v1 - wallT, b.u1 - wallT, v1, wallY, wallH, steel, false);
    const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.003, 18), mats.chrome);
    drain.position.set((b.u0 + b.u1) / 2, floorY + floorT / 2 + 0.001, v0 + (v1 - v0) * 0.58);
    group.add(drain);
  }
}

function addCooktop(parent, cook, cx, cz, mats) {
  if (!cook || !(cook.w > 0.05) || !(cook.h > 0.05)) return;
  const cookT = 0.005;
  addOutlined(
    parent,
    new THREE.BoxGeometry(cook.w, cookT, cook.h),
    mats.dark,
    mats.darkLine,
    cook.x - cx + cook.w / 2,
    BENCH_HEIGHT_M + cookT / 2,
    cook.y - cz + cook.h / 2
  );
  const radius = Math.min(cook.w, cook.h) * 0.1;
  const band = 0.028;
  const inner = Math.max(0.02, radius - band / 2);
  const outer = radius + band / 2;
  const top = BENCH_HEIGHT_M + cookT + 0.001;
  for (const fx of [0.3, 0.7]) {
    for (const fy of [0.3, 0.7]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 48), mats.cookRing);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(cook.x - cx + cook.w * fx, top, cook.y - cz + cook.h * fy);
      parent.add(ring);
    }
  }
}

function addUnderbenchOven(parent, room, cx, cz, mats) {
  const placed = resolveKitchenAppliance(room, "cook");
  const cook = kitchenCookRect(room);
  if (!placed || !(cook.w > 0.05) || !(cook.h > 0.05)) return;
  let front =
    placed.bench.alongAxis === "x"
      ? { x: 0, y: placed.bench.wall === "min" ? 1 : -1 }
      : { x: placed.bench.wall === "min" ? 1 : -1, y: 0 };
  front = rotatedLocalVec(room, front);
  const fl = Math.hypot(front.x, front.y) || 1;
  front = { x: front.x / fl, y: front.y / fl };
  const faceX = Math.abs(front.x) >= Math.abs(front.y);
  const sign = faceX ? Math.sign(front.x) || 1 : Math.sign(front.y) || 1;
  const px = cook.x - cx + cook.w / 2;
  const pz = cook.y - cz + cook.h / 2;
  const kick = 0.12;
  const gap = 0.005;
  const oven = 0.58;
  const ovenTop = BENCH_HEIGHT_M - BENCH_TOP_M - gap;
  const ovenBottom = ovenTop - oven;
  const face = (wAlong, h, t, y, proud, material, lineMat) => {
    const off = BENCH_DEPTH_M / 2 + proud + t / 2;
    addThinBox(
      parent,
      faceX ? t : wAlong,
      h,
      faceX ? wAlong : t,
      px + (faceX ? sign * off : 0),
      y,
      pz + (faceX ? 0 : sign * off),
      material,
      lineMat
    );
  };
  const bodyD = 0.54;
  const bodyOff = BENCH_DEPTH_M / 2 + 0.004 - bodyD / 2;
  addBox(
    parent,
    faceX ? bodyD : oven,
    oven,
    faceX ? oven : bodyD,
    px + (faceX ? sign * bodyOff : 0),
    ovenBottom + oven / 2,
    pz + (faceX ? 0 : sign * bodyOff),
    mats.steel,
    mats.softLine
  );
  const side = 0.018;
  const controlH = 0.07;
  const controlY = ovenTop - 0.012 - controlH / 2;
  face(oven - side * 2, controlH, 0.008, controlY, 0.006, mats.dark, mats.darkLine);
  const knobY = controlY;
  const knobAt = oven * 0.22;
  for (const shift of [-knobAt, knobAt]) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.012, 18), mats.chrome);
    const off = BENCH_DEPTH_M / 2 + 0.02;
    if (faceX) {
      knob.rotation.z = Math.PI / 2;
      knob.position.set(px + sign * off, knobY, pz + shift);
    } else {
      knob.rotation.x = Math.PI / 2;
      knob.position.set(px + shift, knobY, pz + sign * off);
    }
    parent.add(knob);
  }
  face(0.07, 0.022, 0.004, knobY, 0.014, mats.dark, mats.darkLine);
  const bottomH = 0.078;
  const doorBottom = ovenBottom + bottomH + 0.008;
  const doorTop = controlY - controlH / 2 - 0.008;
  const doorH = doorTop - doorBottom;
  const doorY = (doorTop + doorBottom) / 2;
  const doorW = oven - side * 2;
  face(doorW, doorH, 0.012, doorY, 0.006, mats.dark, mats.darkLine);
  face(doorW - 0.07, doorH - 0.07, 0.006, doorY - 0.008, 0.016, mats.doorGlass, mats.softLine);
  face(Math.min(0.42, doorW * 0.72), 0.016, 0.012, doorTop - 0.04, 0.026, mats.chrome, mats.softLine);
  const drawerTop = ovenBottom - 0.004;
  const drawerH = drawerTop - kick;
  if (drawerH > 0.04) {
    face(oven, drawerH, 0.018, kick + drawerH / 2, 0.002, mats.fill, mats.line);
    face(Math.min(0.16, oven * 0.28), 0.016, 0.012, kick + drawerH / 2, 0.022, mats.chrome, mats.softLine);
  }
}

function addFridgeCabinet(parent, room, cx, cz, mats) {
  const rect = kitchenFridgeRect(room);
  const placed = resolveKitchenAppliance(room, "fridge");
  const px = rect.x - cx + rect.w / 2;
  const pz = rect.y - cz + rect.h / 2;
  if (!placed) {
    addBox(parent, rect.w, FRIDGE_H_M, rect.h, px, FRIDGE_H_M / 2, pz, mats.steel, mats.softLine);
    return;
  }
  let front =
    placed.bench.alongAxis === "x"
      ? { x: 0, y: placed.bench.wall === "min" ? 1 : -1 }
      : { x: placed.bench.wall === "min" ? 1 : -1, y: 0 };
  front = rotatedLocalVec(room, front);
  const fl = Math.hypot(front.x, front.y) || 1;
  front = { x: front.x / fl, y: front.y / fl };
  const faceX = Math.abs(front.x) >= Math.abs(front.y);
  const sign = faceX ? Math.sign(front.x) || 1 : Math.sign(front.y) || 1;
  const across = faceX ? rect.h : rect.w;
  const depth = faceX ? rect.w : rect.h;
  const boxT = 0.02;
  const boxD = Math.min(0.6, Math.max(0.2, depth - 0.15));
  const sideGap = 0.015;
  const rearGap = 0.015;
  const topGap = 0.08;
  const fridgeH = FRIDGE_H_M;
  const boxH = fridgeH + topGap + boxT;
  const boxShift = (depth - boxD) / 2;
  const boxCx = px - (faceX ? sign * boxShift : 0);
  const boxCz = pz - (faceX ? 0 : sign * boxShift);
  const sideAt = across / 2 - boxT / 2;
  const backAt = boxD / 2 - boxT / 2;
  const innerAcross = Math.max(0.05, across - boxT * 2);
  const panel = (w, h, d, x, y, z) => addThinBox(parent, w, h, d, x, y, z, mats.fill, mats.line);
  if (faceX) {
    panel(boxD, boxH, boxT, boxCx, boxH / 2, pz - sideAt);
    panel(boxD, boxH, boxT, boxCx, boxH / 2, pz + sideAt);
    panel(boxT, boxH, innerAcross, boxCx - sign * backAt, boxH / 2, pz);
    panel(boxD, boxT, innerAcross, boxCx, boxH - boxT / 2, pz);
  } else {
    panel(boxT, boxH, boxD, px - sideAt, boxH / 2, boxCz);
    panel(boxT, boxH, boxD, px + sideAt, boxH / 2, boxCz);
    panel(innerAcross, boxH, boxT, px, boxH / 2, boxCz - sign * backAt);
    panel(innerAcross, boxT, boxD, px, boxH - boxT / 2, boxCz);
  }
  const fridgeAcross = Math.max(0.3, across - boxT * 2 - sideGap * 2);
  const fridgeDepth = Math.max(0.3, depth - boxT - rearGap);
  const fromBack = (boxT + rearGap + depth) / 2;
  const towardFront = fromBack - depth / 2;
  const fridgeCx = px + (faceX ? sign * towardFront : 0);
  const fridgeCz = pz + (faceX ? 0 : sign * towardFront);
  if (faceX) {
    addBox(parent, fridgeDepth, fridgeH, fridgeAcross, fridgeCx, fridgeH / 2, pz, mats.steel, mats.softLine);
  } else {
    addBox(parent, fridgeAcross, fridgeH, fridgeDepth, px, fridgeH / 2, fridgeCz, mats.steel, mats.softLine);
  }
  const drawerH = 0.62;
  const doorBottom = drawerH + 0.016;
  const doorH = Math.max(0.4, fridgeH - doorBottom - 0.03);
  const doorMidY = doorBottom + doorH / 2;
  const frontOff = fridgeDepth / 2 + 0.004;
  const seamX = fridgeCx + (faceX ? sign * frontOff : 0);
  const seamZ = fridgeCz + (faceX ? 0 : sign * frontOff);
  addThinBox(
    parent,
    faceX ? 0.006 : 0.008,
    doorH,
    faceX ? 0.008 : 0.006,
    faceX ? seamX : px,
    doorMidY,
    faceX ? pz : seamZ,
    mats.dark,
    mats.darkLine
  );
  addThinBox(
    parent,
    faceX ? 0.008 : Math.max(0.2, fridgeAcross - 0.04),
    0.012,
    faceX ? Math.max(0.2, fridgeAcross - 0.04) : 0.008,
    faceX ? seamX : px,
    drawerH,
    faceX ? pz : seamZ,
    mats.dark,
    mats.darkLine
  );
  const drawerFaceH = drawerH - 0.045;
  const drawerFaceY = 0.02 + drawerFaceH / 2;
  const drawerOff = fridgeDepth / 2 + 0.012;
  const drawerAcross = Math.max(0.2, fridgeAcross - 0.024);
  const drawerCx = fridgeCx + (faceX ? sign * drawerOff : 0);
  const drawerCz = fridgeCz + (faceX ? 0 : sign * drawerOff);
  addThinBox(
    parent,
    faceX ? 0.02 : drawerAcross,
    drawerFaceH,
    faceX ? drawerAcross : 0.02,
    faceX ? drawerCx : px,
    drawerFaceY,
    faceX ? pz : drawerCz,
    mats.steel,
    mats.softLine
  );
  const pullW = Math.min(0.46, drawerAcross * 0.5);
  const pullOff = drawerOff + 0.014;
  addThinBox(
    parent,
    faceX ? 0.016 : pullW,
    0.022,
    faceX ? pullW : 0.016,
    faceX ? fridgeCx + sign * pullOff : px,
    drawerFaceY + drawerFaceH / 2 - 0.07,
    faceX ? pz : fridgeCz + sign * pullOff,
    mats.chrome,
    mats.softLine
  );
  const handleLen = 0.28;
  const handleOff = 0.045;
  const handleProud = frontOff + 0.008;
  for (const dir of [-1, 1]) {
    addThinBox(
      parent,
      faceX ? 0.016 : 0.02,
      handleLen,
      faceX ? 0.02 : 0.016,
      faceX ? fridgeCx + sign * handleProud : px + dir * handleOff,
      doorMidY,
      faceX ? pz + dir * handleOff : fridgeCz + sign * handleProud,
      mats.chrome,
      mats.softLine
    );
  }
}

function addPantryCabinet(parent, room, cx, cz, mats) {
  const rect = kitchenPantryRect(room);
  const placed = resolveKitchenAppliance(room, "pantry");
  const px = rect.x - cx + rect.w / 2;
  const pz = rect.y - cz + rect.h / 2;
  addBox(parent, rect.w, PANTRY_H_M, rect.h, px, PANTRY_H_M / 2, pz, mats.fill, mats.line);
  if (!placed) return;
  let front =
    placed.bench.alongAxis === "x"
      ? { x: 0, y: placed.bench.wall === "min" ? 1 : -1 }
      : { x: placed.bench.wall === "min" ? 1 : -1, y: 0 };
  front = rotatedLocalVec(room, front);
  const fl = Math.hypot(front.x, front.y) || 1;
  front = { x: front.x / fl, y: front.y / fl };
  const faceX = Math.abs(front.x) >= Math.abs(front.y);
  const sign = faceX ? Math.sign(front.x) || 1 : Math.sign(front.y) || 1;
  const across = faceX ? rect.h : rect.w;
  const depth = faceX ? rect.w : rect.h;
  const doorT = 0.016;
  const doorAcross = Math.max(0.2, across - 0.028);
  const doorH = PANTRY_H_M - 0.04;
  const out = depth / 2 + doorT / 2 + 0.001;
  const doorX = px + (faceX ? sign * out : 0);
  const doorZ = pz + (faceX ? 0 : sign * out);
  addThinBox(
    parent,
    faceX ? doorT : doorAcross,
    doorH,
    faceX ? doorAcross : doorT,
    doorX,
    0.02 + doorH / 2,
    doorZ,
    mats.fill,
    mats.softLine
  );
  const handleLen = 0.3125;
  const handleT = 0.014;
  const handleW = 0.022;
  const shift = doorAcross / 2 - 0.08;
  const proud = doorT / 2 + handleT / 2 + 0.001;
  addThinBox(
    parent,
    faceX ? handleT : handleW,
    handleLen,
    faceX ? handleW : handleT,
    doorX + (faceX ? sign * proud : shift),
    1.15,
    doorZ + (faceX ? shift : sign * proud),
    mats.chrome,
    mats.softLine
  );
}

const MEAL_CHAIR_W = 0.45;
const MEAL_CHAIR_D = 0.48;
const MEAL_TYPES_3D = [
  { id: "r900-2", shape: "rect", w: 0.9, d: 0.9, sides: { n: 1, s: 1, e: 0, w: 0 } },
  { id: "r900-4", shape: "rect", w: 0.9, d: 0.9, sides: { n: 1, s: 1, e: 1, w: 1 } },
  { id: "r1800-4", shape: "rect", w: 1.8, d: 0.9, sides: { n: 2, s: 2, e: 0, w: 0 } },
  { id: "r1800-6", shape: "rect", w: 1.8, d: 0.9, sides: { n: 2, s: 2, e: 1, w: 1 } },
  { id: "r2400-6", shape: "rect", w: 2.4, d: 0.9, sides: { n: 3, s: 3, e: 0, w: 0 } },
  { id: "r2400-8", shape: "rect", w: 2.4, d: 0.9, sides: { n: 3, s: 3, e: 1, w: 1 } },
  { id: "c1000-2", shape: "round", dia: 1, chairs: 2 },
  { id: "c1000-4", shape: "round", dia: 1, chairs: 4 },
  { id: "c1500-4", shape: "round", dia: 1.5, chairs: 4 },
  { id: "c1500-6", shape: "round", dia: 1.5, chairs: 6 },
];

function mealType3D(room) {
  return MEAL_TYPES_3D.find((t) => t.id === room?.mealType) || MEAL_TYPES_3D[0];
}

function mealsLayout3D(room) {
  const type = mealType3D(room);
  const rot = roomRotation(room);
  const uw = rot === 90 || rot === 270 ? room.h : room.w;
  const uh = rot === 90 || rot === 270 ? room.w : room.h;
  const tcx = uw / 2;
  const tcy = uh / 2;
  const chairs = [];
  if (type.shape === "round") {
    const radius = type.dia / 2;
    for (let i = 0; i < type.chairs; i += 1) {
      const a = (i / type.chairs) * Math.PI * 2;
      chairs.push({
        cx: tcx + Math.sin(a) * radius,
        cy: tcy - Math.cos(a) * radius,
        rot: (a * 180) / Math.PI,
      });
    }
  } else {
    const centers = (span, count) => {
      const out = [];
      for (let i = 0; i < count; i += 1) out.push(-span / 2 + ((i + 0.5) * span) / count);
      return out;
    };
    const place = (count, face, cxOf, cyOf) => {
      const span = face === 0 || face === 180 ? type.w : type.d;
      for (const along of centers(span, count)) chairs.push({ cx: cxOf(along), cy: cyOf(along), rot: face });
    };
    const north = tcy - type.d / 2;
    const south = tcy + type.d / 2;
    const west = tcx - type.w / 2;
    const east = tcx + type.w / 2;
    if (type.sides.n) place(type.sides.n, 0, (along) => tcx + along, () => north);
    if (type.sides.s) place(type.sides.s, 180, (along) => tcx + along, () => south);
    if (type.sides.w) place(type.sides.w, -90, () => west, (along) => tcy + along);
    if (type.sides.e) place(type.sides.e, 90, () => east, (along) => tcy + along);
  }
  const table =
    type.shape === "round"
      ? { shape: "round", cx: tcx, cy: tcy, r: type.dia / 2 }
      : { shape: "rect", x: tcx - type.w / 2, y: tcy - type.d / 2, w: type.w, h: type.d };
  return { table, chairs };
}

function addMealChair(parent, x, z, rotDeg, mats) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = (-rotDeg * Math.PI) / 180;
  parent.add(group);
  addOutlined(group, new THREE.BoxGeometry(MEAL_CHAIR_W, 0.05, MEAL_CHAIR_D), mats.couch, mats.softLine, 0, 0.46, 0);
  addOutlined(
    group,
    new THREE.BoxGeometry(MEAL_CHAIR_W, 0.4, 0.045),
    mats.couch,
    mats.softLine,
    0,
    0.66,
    -MEAL_CHAIR_D / 2 + 0.02
  );
  for (const [lx, lz] of [
    [-0.16, -0.14],
    [0.16, -0.14],
    [-0.16, 0.12],
    [0.16, 0.12],
  ]) {
    addOutlined(group, new THREE.BoxGeometry(0.04, 0.44, 0.04), mats.timber, mats.timberLine, lx, 0.22, lz);
  }
}

function addMealsFurniture(parent, room, cx, cz, mats) {
  const g = mealsLayout3D(room);
  const rot = roomRotation(room);
  if (g.table.shape === "round") {
    const p = rotatedLocalPoint(room, { x: g.table.cx, y: g.table.cy });
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(g.table.r, g.table.r, 0.04, 40),
      mats.timber
    );
    top.position.set(p.x - cx, 0.74, p.y - cz);
    parent.add(top);
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.72, 16), mats.timber);
    pedestal.position.set(p.x - cx, 0.36, p.y - cz);
    parent.add(pedestal);
  } else {
    const rect = rotatedLocalRect(room, g.table);
    addLooseBox(
      parent,
      rect.w,
      0.04,
      rect.h,
      rect.x - cx + rect.w / 2,
      0.74,
      rect.y - cz + rect.h / 2,
      mats.timber,
      mats.timberLine
    );
    const inset = 0.12;
    const t = g.table;
    for (const leg of [
      { x: t.x + inset, y: t.y + inset },
      { x: t.x + t.w - inset, y: t.y + inset },
      { x: t.x + inset, y: t.y + t.h - inset },
      { x: t.x + t.w - inset, y: t.y + t.h - inset },
    ]) {
      const p = rotatedLocalPoint(room, leg);
      addLooseBox(parent, 0.05, 0.72, 0.05, p.x - cx, 0.36, p.y - cz, mats.timber, mats.timberLine);
    }
  }
  for (const chair of g.chairs) {
    const p = rotatedLocalPoint(room, { x: chair.cx, y: chair.cy });
    addMealChair(parent, p.x - cx, p.y - cz, chair.rot + rot, mats);
  }
}

function buildFurniture(parent, rooms, walls, cx, cz, mats, alongX) {
  const { fill, dark, glass, line, timber, couch } = mats;
  for (const room of rooms || []) {
    const kind = roomKind(room);
    const rx = room.x - cx + room.w / 2;
    const rz = room.y - cz + room.h / 2;
    if (kind === "customRoom") {
      const includeBed = Boolean(room?.customIncludeBed);
      const includeRobe = Boolean(room?.customIncludeRobe);
      const includeShower = Boolean(room?.customIncludeShower);
      const includeToilet = Boolean(room?.customIncludeToilet);
      const includeVanity = Boolean(room?.customIncludeVanity);
      const includeKitchenBench = Boolean(room?.customIncludeKitchenBench);
      const includeBath = includeShower || includeToilet || includeVanity;

      // Floor: kitchen > bathroom > carpet
      if (includeKitchenBench) addHybridFloorRect(parent, room, alongX, cx, cz, mats);
      else if (includeBath) addBathroomFloor(parent, room, cx, cz, mats);
      else addCarpetFloor(parent, room, cx, cz, mats);

      if (includeBed) {
        const { bed, nightstands, pillows, inward } = bedroomBedGroup(room);
        for (const ns of nightstands) addBedsideTable(parent, ns, inward, cx, cz, mats);
        const mattressH = 0.42;
        addRoundedWorldRect(parent, bed, mattressH, mattressH / 2, 0.1, mats.bed, line, cx, cz);
        const linen = bedLinen(bed, inward);
        const sheetH = 0.008;
        const sheetTop = mattressH + sheetH + 0.001;
        addDrapedLinen(parent, linen.sheet, linen.alongX, sheetH, sheetTop, cx, cz, mats);
        const foldH = 0.01;
        const foldTop = sheetTop + foldH - 0.002;
        addDrapedLinen(parent, linen.fold, linen.alongX, foldH, foldTop, cx, cz, mats);
        const pillowH = 0.14;
        for (const pillow of pillows) {
          addRoundedWorldRect(
            parent,
            pillow,
            pillowH,
            sheetTop + pillowH / 2 - 0.01,
            0.06,
            mats.pillow,
            line,
            cx,
            cz
          );
        }
      }

      if (includeRobe) {
        const robe = robeGeom3D(room);
        if (robe) {
          for (const nib of robe.nibs) addWorldRect(parent, nib, WALL_H, WALL_H / 2, mats.wall, mats.softLine, cx, cz);
          addWorldRect(parent, robe.rect, ROBE_H_M, ROBE_H_M / 2, fill, mats.softLine, cx, cz);
          for (const door of robe.doors) addWorldRectThin(parent, door, ROBE_DOOR_H_M, ROBE_DOOR_H_M / 2, mats.mirror, mats.softLine, cx, cz);
        }
      }

      if (includeBath) {
        if (includeShower) addBathroomShower(parent, room, walls, cx, cz, mats);
        if (includeToilet) addBathroomToilet(parent, room, cx, cz, mats);
        if (includeVanity) addBathroomVanity(parent, room, cx, cz, mats);
      }

      if (includeKitchenBench) {
        const benches = kitchenBenchPieces(room);
        const hasAppliances = Boolean(resolveKitchenAppliance(room, "cook"));
        const cook = kitchenCookRect(room);
        const sink = kitchenSinkRect(room);
        const shrink = BENCH_DEPTH_M - BENCH_CARCASS_M;
        const kick = 0.12;
        const carcassH = BENCH_HEIGHT_M - BENCH_TOP_M - kick;
        const carcassY = kick + carcassH / 2;
        for (const bench of benches) {
          const longIsX = bench.w >= bench.h;
          const carcass = longIsX
            ? { x: bench.x, y: bench.y, w: bench.w, h: Math.max(0.02, bench.h - shrink) }
            : { x: bench.x + shrink, y: bench.y, w: Math.max(0.02, bench.w - shrink), h: bench.h };
          const carcassPieces = hasAppliances ? subtractRect(carcass, sink) : [carcass];
          const topPieces = hasAppliances ? subtractRect(bench, sink) : [bench];
          for (const piece of carcassPieces) {
            if (piece.w < 0.012 || piece.h < 0.012) continue;
            addLooseBox(parent, piece.w, carcassH, piece.h, piece.x - cx + piece.w / 2, carcassY, piece.y - cz + piece.h / 2, fill, line);
            const kickInset = 0.04;
            addLooseBox(
              parent,
              Math.max(0.05, piece.w - kickInset * 2),
              kick,
              Math.max(0.05, piece.h - kickInset * 2),
              piece.x - cx + piece.w / 2,
              kick / 2,
              piece.y - cz + piece.h / 2,
              fill,
              line
            );
          }
          for (const piece of topPieces) {
            if (piece.w < 0.012 || piece.h < 0.012) continue;
            addStoneTop(
              parent,
              piece.w,
              piece.h,
              piece.x - cx + piece.w / 2,
              BENCH_HEIGHT_M - BENCH_TOP_M / 2,
              piece.y - cz + piece.h / 2,
              mats.marble,
              mats.marbleLine
            );
          }
        }
        if (hasAppliances) {
          addCooktop(parent, cook, cx, cz, mats);
          addUnderbenchOven(parent, room, cx, cz, mats);
          addKitchenSink(parent, room, cx, cz, mats);
          addPantryCabinet(parent, room, cx, cz, mats);
          addFridgeCabinet(parent, room, cx, cz, mats);
        }
      }
    } else if (kind === "bedroom" || kind === "office") {
      addCarpetFloor(parent, room, cx, cz, mats);
      if (kind === "bedroom") {
        const { bed, nightstands, pillows, inward } = bedroomBedGroup(room);
        for (const ns of nightstands) {
          addBedsideTable(parent, ns, inward, cx, cz, mats);
        }
        const mattressH = 0.42;
        addRoundedWorldRect(parent, bed, mattressH, mattressH / 2, 0.1, mats.bed, line, cx, cz);
        const linen = bedLinen(bed, inward);
        const sheetH = 0.008;
        const sheetTop = mattressH + sheetH + 0.001;
        addDrapedLinen(parent, linen.sheet, linen.alongX, sheetH, sheetTop, cx, cz, mats);
        const foldH = 0.01;
        const foldTop = sheetTop + foldH - 0.002;
        addDrapedLinen(parent, linen.fold, linen.alongX, foldH, foldTop, cx, cz, mats);
        const pillowH = 0.14;
        for (const pillow of pillows) {
          addRoundedWorldRect(
            parent,
            pillow,
            pillowH,
            sheetTop + pillowH / 2 - 0.01,
            0.06,
            mats.pillow,
            line,
            cx,
            cz
          );
        }
        const robe = robeGeom3D(room);
        if (robe) {
          for (const nib of robe.nibs) {
            addWorldRect(parent, nib, WALL_H, WALL_H / 2, mats.wall, mats.softLine, cx, cz);
          }
          addWorldRect(parent, robe.rect, ROBE_H_M, ROBE_H_M / 2, fill, mats.softLine, cx, cz);
          for (const door of robe.doors) {
            addWorldRectThin(parent, door, ROBE_DOOR_H_M, ROBE_DOOR_H_M / 2, mats.mirror, mats.softLine, cx, cz);
          }
        }
      }
    } else if (kind === "bathroom") {
      addBathroomFloor(parent, room, cx, cz, mats);
      addBathroomShower(parent, room, walls, cx, cz, mats);
      addBathroomToilet(parent, room, cx, cz, mats);
      addBathroomVanity(parent, room, cx, cz, mats);
    } else if (kind === "laundry") {
      addHybridFloorRect(parent, room, alongX, cx, cz, mats);
      const rot = roomRotation(room);
      const back = rot === 90 ? "right" : rot === 180 ? "bottom" : rot === 270 ? "left" : "top";
      const f = roomWallFrame(room, back);
      const trough = wallBoxRect(f.origin, f.along, f.inward, f.wallLen - 0.45, f.wallLen, 0, 0.6);
      addWorldRect(parent, trough, 0.86, 0.43, fill, line, cx, cz);
      addWorldRect(parent, trough, 0.04, 0.88, mats.steel, line, cx, cz);
    } else if (kind === "laundryRoom") {
      addHybridFloorRect(parent, room, alongX, cx, cz, mats);
      const side = ["top", "right", "bottom", "left"].includes(room.benchSide)
        ? room.benchSide
        : room.h >= room.w
          ? "bottom"
          : "right";
      const frame = roomWallFrame(room, side);
      let t0 = 0;
      let t1 = frame.wallLen;
      if (room.doorSide === side) {
        const width = Math.min(0.87, Math.max(0.2, frame.wallLen - 0.05));
        const open0 = Math.max(0, Math.min(Math.max(0, frame.wallLen - width), Number(room.doorAlong) || 0));
        const before = open0;
        const after = frame.wallLen - (open0 + width);
        if (after >= before) {
          t0 = open0 + width;
          t1 = frame.wallLen;
        } else {
          t0 = 0;
          t1 = open0;
        }
      }
      const length = Math.max(0.05, t1 - t0);
      const roomDepth = side === "left" || side === "right" ? room.w : room.h;
      const depth = Math.min(0.6, Math.max(0.15, roomDepth - 0.05));
      const origin = {
        x: frame.origin.x + frame.along.x * t0,
        y: frame.origin.y + frame.along.y * t0,
      };
      const bench = wallBoxRect(origin, frame.along, frame.inward, 0, length, 0, depth);
      addWorldRect(parent, bench, 0.82, 0.41, fill, line, cx, cz);
      addWorldRect(parent, bench, 0.04, 0.86, mats.doorPanel, line, cx, cz);
      const wmAlong = Math.max(0, Math.min(Math.max(0, length - 0.6), Number(room.wmAlong) || 0.075));
      const wm = wallBoxRect(
        origin,
        frame.along,
        frame.inward,
        wmAlong,
        wmAlong + Math.min(0.6, length),
        0,
        Math.min(0.6, depth)
      );
      addWorldRect(parent, wm, 0.85, 0.42, mats.doorPanel, line, cx, cz);
      const sinkSize = Math.min(0.45, depth);
      const sinkAlong = Math.max(0, Math.min(Math.max(0, length - sinkSize), Number(room.sinkAlong) || 0.75));
      const sinkD0 = Math.max(0, (depth - sinkSize) / 2);
      const sink = wallBoxRect(
        origin,
        frame.along,
        frame.inward,
        sinkAlong,
        sinkAlong + sinkSize,
        sinkD0,
        sinkD0 + sinkSize
      );
      addWorldRect(parent, sink, 0.02, 0.87, mats.steel, line, cx, cz);
    } else if (kind === "powder") {
      addHybridFloorRect(parent, room, alongX, cx, cz, mats);
      addBathroomToilet(parent, room, cx, cz, mats);
      if (room.h >= room.w) {
        addBox(parent, 0.25, 0.85, 0.6, rx - room.w / 2 + 0.125, 0.42, rz, fill, line);
      } else {
        addBox(parent, 0.6, 0.85, 0.25, rx, 0.42, rz - room.h / 2 + 0.125, fill, line);
      }
    } else if (kind === "kitchen") {
      const benches = kitchenBenchPieces(room);
      const hasAppliances = Boolean(resolveKitchenAppliance(room, "cook"));
      const cook = kitchenCookRect(room);
      const sink = kitchenSinkRect(room);
      const shrink = BENCH_DEPTH_M - BENCH_CARCASS_M;
      const kick = 0.12;
      const carcassH = BENCH_HEIGHT_M - BENCH_TOP_M - kick;
      const carcassY = kick + carcassH / 2;
      for (const bench of benches) {
        const longIsX = bench.w >= bench.h;
        const carcass = longIsX
          ? { x: bench.x, y: bench.y, w: bench.w, h: Math.max(0.02, bench.h - shrink) }
          : { x: bench.x + shrink, y: bench.y, w: Math.max(0.02, bench.w - shrink), h: bench.h };
        const carcassPieces = hasAppliances ? subtractRect(carcass, sink) : [carcass];
        const topPieces = hasAppliances ? subtractRect(bench, sink) : [bench];
        for (const piece of carcassPieces) {
          if (piece.w < 0.012 || piece.h < 0.012) continue;
          addLooseBox(
            parent,
            piece.w,
            carcassH,
            piece.h,
            piece.x - cx + piece.w / 2,
            carcassY,
            piece.y - cz + piece.h / 2,
            fill,
            line
          );
          const kickInset = 0.04;
          addLooseBox(
            parent,
            Math.max(0.05, piece.w - kickInset * 2),
            kick,
            Math.max(0.05, piece.h - kickInset * 2),
            piece.x - cx + piece.w / 2,
            kick / 2,
            piece.y - cz + piece.h / 2,
            fill,
            line
          );
        }
        for (const piece of topPieces) {
          if (piece.w < 0.012 || piece.h < 0.012) continue;
          addStoneTop(
            parent,
            piece.w,
            piece.h,
            piece.x - cx + piece.w / 2,
            BENCH_HEIGHT_M - BENCH_TOP_M / 2,
            piece.y - cz + piece.h / 2,
            mats.marble,
            mats.marbleLine
          );
        }
      }
      if (!hasAppliances) continue;
      addCooktop(parent, cook, cx, cz, mats);
      addUnderbenchOven(parent, room, cx, cz, mats);
      addKitchenSink(parent, room, cx, cz, mats);
      addPantryCabinet(parent, room, cx, cz, mats);
      addFridgeCabinet(parent, room, cx, cz, mats);
    } else if (kind === "porch") {
      const parts = room.porchParts?.length ? room.porchParts : [room];
      for (const part of parts) {
        addPorchDeck(parent, { ...part, layoutLongIsX: part.w >= part.h, rot: 0 }, cx, cz, mats);
      }
      if (room.porchStepRects?.length) addPorchSteps(parent, room.porchStepRects, cx, cz, mats);
    } else if (kind === "living") {
      const g = livingSetGeom3D(room);
      addTvUnit(parent, g.tvUnit, g.inward, cx, cz, timber, mats.timberLine);
      addWorldRect(parent, g.tv, 0.75, 0.45 + 0.375, dark, mats.darkLine, cx, cz);
      addTvLogo(parent, g.tv, g.inward, cx, cz, mats.logo);
      addCoffeeTable(parent, g.table, cx, cz, timber, mats.timberLine);
      const seatTop = 0.42;
      const cushionH = 0.14;
      const baseH = seatTop - cushionH;
      for (const seat of g.seats) {
        addRoundedWorldRect(parent, seat, baseH, baseH / 2, 0.05, couch, line, cx, cz);
      }
      for (const cushion of g.cushions) {
        addRoundedWorldRect(parent, cushion, cushionH, baseH + cushionH / 2, 0.09, mats.bed, line, cx, cz);
      }
      for (const back of g.backs) addRoundedWorldRect(parent, back, 0.8, 0.4, 0.05, couch, line, cx, cz);
      for (const arm of g.arms) addRoundedWorldRect(parent, arm, 0.6, 0.3, 0.04, couch, line, cx, cz);
    } else if (kind === "meals") {
      addMealsFurniture(parent, room, cx, cz, mats);
    }
  }
}

function makeShowerFaceTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#8b949a";
  ctx.beginPath();
  ctx.arc(64, 64, 63, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3e464c";
  const rings = [0, 16, 30, 44, 56];
  const counts = [1, 6, 12, 16, 20];
  for (let i = 0; i < rings.length; i += 1) {
    for (let k = 0; k < counts[i]; k += 1) {
      const a = (k / counts[i]) * Math.PI * 2 + (i % 2) * 0.2;
      ctx.beginPath();
      ctx.arc(64 + Math.cos(a) * rings[i], 64 + Math.sin(a) * rings[i], i === 0 ? 2.4 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  return tex;
}

function makeSgfLogoTexture() {
  const tex = new THREE.Texture();
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.userData.shared = true;
  const img = new Image();
  img.onload = () => {
    const src = document.createElement("canvas");
    src.width = img.width;
    src.height = img.height;
    const sctx = src.getContext("2d");
    if (!sctx) return;
    sctx.drawImage(img, 0, 0);
    const image = sctx.getImageData(0, 0, src.width, src.height);
    const d = image.data;
    let minX = src.width;
    let minY = src.height;
    let maxX = 0;
    let maxY = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max - min;
      const lum = (r + g + b) / 3;
      if (sat < 36) {
        if (lum > 150) {
          d[i] = d[i + 1] = d[i + 2] = 0;
        } else {
          d[i] = d[i + 1] = d[i + 2] = 255;
        }
      }
      const pr = d[i];
      const pg = d[i + 1];
      const pb = d[i + 2];
      if (pr + pg + pb > 24) {
        const px = (i / 4) % src.width;
        const py = Math.floor(i / 4 / src.width);
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
    }
    sctx.putImageData(image, 0, 0);
    if (maxX < minX) {
      minX = 0;
      minY = 0;
      maxX = src.width - 1;
      maxY = src.height - 1;
    }
    const cw = Math.max(1, maxX - minX + 1);
    const ch = Math.max(1, maxY - minY + 1);
    const canvas = document.createElement("canvas");
    canvas.width = 1467;
    canvas.height = 825;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const availW = canvas.width * 0.84;
    const availH = canvas.height * 0.72;
    const scale = Math.min(availW / cw, availH / ch);
    const dw = cw * scale;
    const dh = ch * scale;
    ctx.drawImage(src, minX, minY, cw, ch, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
    tex.image = canvas;
    tex.needsUpdate = true;
  };
  img.src = sgfLogoUrl;
  return tex;
}

function makeMarbleTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);
  let seed = 0x5a17c3;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  ctx.fillStyle = "#f4f2ee";
  ctx.fillRect(0, 0, size, size);
  const image = ctx.getImageData(0, 0, size, size);
  const px = image.data;
  for (let i = 0; i < px.length; i += 4) {
    const n = (rand() - 0.5) * 16;
    px[i] = Math.max(220, Math.min(255, px[i] + n));
    px[i + 1] = Math.max(218, Math.min(255, px[i + 1] + n));
    px[i + 2] = Math.max(210, Math.min(255, px[i + 2] + n * 0.85));
  }
  ctx.putImageData(image, 0, 0);
  const vein = (color, width, count) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let v = 0; v < count; v += 1) {
      ctx.globalAlpha = 0.35 + rand() * 0.45;
      ctx.beginPath();
      let x = rand() * size;
      let y = rand() * size;
      ctx.moveTo(x, y);
      const steps = 4 + Math.floor(rand() * 5);
      for (let s = 0; s < steps; s += 1) {
        const cx = x + (rand() - 0.45) * 180;
        const cy = y + (rand() - 0.35) * 140;
        x = Math.max(-40, Math.min(size + 40, cx + (rand() - 0.5) * 160));
        y = Math.max(-40, Math.min(size + 40, cy + (rand() - 0.25) * 120));
        ctx.quadraticCurveTo(cx, cy, x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  vein("#c8c8c6", 8, 4);
  vein("#9a9c9e", 2.4, 8);
  vein("#dededc", 3.5, 5);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.userData.shared = true;
  return tex;
}

function makeMats() {
  const line = new THREE.LineBasicMaterial({ color: LINE });
  line.userData.shared = true;
  const darkLine = new THREE.LineBasicMaterial({ color: 0x6e6e6e });
  darkLine.userData.shared = true;
  const softLine = new THREE.LineBasicMaterial({ color: 0x9a9a9a });
  softLine.userData.shared = true;
  const wall = new THREE.MeshLambertMaterial({
    color: 0xf5f2ec,
    side: THREE.DoubleSide,
  });
  wall.userData.shared = true;
  const fill = new THREE.MeshLambertMaterial({
    color: 0xf7f5f0,
    side: THREE.DoubleSide,
  });
  fill.userData.shared = true;
  const timber = new THREE.MeshLambertMaterial({ color: 0xd2ae76, side: THREE.DoubleSide });
  timber.userData.shared = true;
  const timberLine = new THREE.LineBasicMaterial({ color: 0xc2a06e });
  timberLine.userData.shared = true;
  const marbleTex = makeMarbleTexture();
  const marble = new THREE.MeshLambertMaterial({ map: marbleTex, color: 0xffffff, side: THREE.DoubleSide });
  marble.userData.shared = true;
  const marbleLine = new THREE.LineBasicMaterial({ color: 0xc9c7c2 });
  marbleLine.userData.shared = true;
  const couch = new THREE.MeshLambertMaterial({ color: 0xf2efe9, side: THREE.DoubleSide });
  couch.userData.shared = true;
  const rug = new THREE.MeshLambertMaterial({ color: 0xd4c4a4, side: THREE.DoubleSide });
  rug.userData.shared = true;
  const ghost = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.06,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  ghost.userData.shared = true;
  const glass = new THREE.MeshPhongMaterial({
    color: 0xb7d4df,
    transparent: true,
    opacity: 0.42,
    shininess: 90,
    specular: 0xffffff,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  glass.userData.shared = true;
  const doorGlass = new THREE.MeshPhongMaterial({
    color: 0x9ec9d8,
    transparent: true,
    opacity: 0.38,
    shininess: 80,
    specular: 0xffffff,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  doorGlass.userData.shared = true;
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a2a2a, side: THREE.DoubleSide });
  dark.userData.shared = true;
  const cookRing = new THREE.MeshBasicMaterial({ color: 0x6e747a, side: THREE.DoubleSide });
  cookRing.userData.shared = true;
  const groove = new THREE.MeshBasicMaterial({ color: 0x7e868e, side: THREE.DoubleSide });
  groove.userData.shared = true;
  const steel = new THREE.MeshPhongMaterial({
    color: 0xc4cad0,
    specular: 0xffffff,
    shininess: 120,
    side: THREE.DoubleSide,
  });
  steel.userData.shared = true;
  const chrome = new THREE.MeshPhongMaterial({
    color: 0x7e868c,
    specular: 0xc5ccd1,
    shininess: 90,
    side: THREE.DoubleSide,
  });
  chrome.userData.shared = true;
  const showerFace = new THREE.MeshPhongMaterial({
    map: makeShowerFaceTexture(),
    color: 0x9aa3a8,
    specular: 0xb7c0c6,
    shininess: 70,
    side: THREE.DoubleSide,
  });
  showerFace.userData.shared = true;
  const doorPanel = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  doorPanel.userData.shared = true;
  const pillow = new THREE.MeshLambertMaterial({ color: 0xfffdf8, side: THREE.DoubleSide });
  pillow.userData.shared = true;
  const lampBase = new THREE.MeshLambertMaterial({ color: 0xf4f0e8, side: THREE.DoubleSide });
  lampBase.userData.shared = true;
  const lampShade = new THREE.MeshLambertMaterial({
    color: 0xfff3d6,
    emissive: 0xffb14a,
    emissiveIntensity: 1.15,
    side: THREE.DoubleSide,
  });
  lampShade.userData.shared = true;
  const mirror = new THREE.MeshPhongMaterial({
    color: 0xc5ccd4,
    specular: 0xf2f4f7,
    shininess: 80,
    side: THREE.DoubleSide,
  });
  mirror.userData.shared = true;
  const bed = new THREE.MeshLambertMaterial({ color: 0x8d939a, side: THREE.DoubleSide });
  bed.userData.shared = true;
  const sheet = new THREE.MeshLambertMaterial({ color: 0xf6f3ec, side: THREE.DoubleSide });
  sheet.userData.shared = true;
  const ceramic = new THREE.MeshPhongMaterial({
    color: 0xf4f6f7,
    specular: 0xd5d8dc,
    shininess: 55,
    side: THREE.DoubleSide,
  });
  ceramic.userData.shared = true;
  const logoTex = makeSgfLogoTexture();
  const logo = new THREE.MeshBasicMaterial({ map: logoTex, color: 0xffffff, side: THREE.DoubleSide });
  logo.toneMapped = false;
  logo.userData.shared = true;
  const floorTile = new THREE.MeshLambertMaterial({ color: 0xc8c8c8, side: THREE.DoubleSide });
  floorTile.userData.shared = true;
  const wallTile = new THREE.MeshLambertMaterial({ color: 0xf0f0f0, side: THREE.DoubleSide });
  wallTile.userData.shared = true;
  const grout = new THREE.MeshLambertMaterial({ color: 0xb4b4b4, side: THREE.DoubleSide });
  grout.userData.shared = true;
  const groutLine = new THREE.LineBasicMaterial({ color: 0xb4b4b4 });
  groutLine.userData.shared = true;
  const hybridTones = HYBRID_TONE_HEX.map((color) => {
    const m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
    m.userData.shared = true;
    return m;
  });
  const hybridGap = new THREE.MeshLambertMaterial({ color: 0x8a7354, side: THREE.DoubleSide });
  hybridGap.userData.shared = true;
  const hybridLine = new THREE.LineBasicMaterial({ color: 0x8a7354 });
  hybridLine.userData.shared = true;
  const deckTones = DECK_TONE_HEX.map((color) => {
    const m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
    m.userData.shared = true;
    return m;
  });
  const deckGap = new THREE.MeshLambertMaterial({ color: 0x3a2618, side: THREE.DoubleSide });
  deckGap.userData.shared = true;
  const deckLine = new THREE.LineBasicMaterial({ color: 0x4a301c });
  deckLine.userData.shared = true;
  const carpetTex = makeCarpetTexture();
  carpetTex.userData.shared = true;
  const carpet = new THREE.MeshLambertMaterial({ map: carpetTex, side: THREE.DoubleSide });
  carpet.userData.shared = true;
  return {
    line,
    darkLine,
    softLine,
    wall,
    fill,
    timber,
    timberLine,
    marble,
    marbleTex,
    marbleLine,
    couch,
    rug,
    ghost,
    glass,
    doorGlass,
    dark,
    cookRing,
    groove,
    steel,
    chrome,
    ceramic,
    logo,
    logoTex,
    showerFace,
    doorPanel,
    pillow,
    lampBase,
    lampShade,
    mirror,
    bed,
    sheet,
    floorTile,
    wallTile,
    grout,
    groutLine,
    hybridTones,
    hybridGap,
    hybridLine,
    deckTones,
    deckGap,
    deckLine,
    carpet,
    carpetTex,
  };
}

export default function QuickConcept3DPreview({
  metres,
  rooms,
  innerMetres,
  walls,
  doors,
  orbit = null,
  onOrbitChange,
  captureRef,
  walkRef,
  flyByRef,
  walkByRef,
  eyeLevelRef,
  walkRoute = null,
}) {
  const mountRef = useRef(null);
  const orbitRef = useRef(orbit);
  const onOrbitChangeRef = useRef(onOrbitChange);
  const walkRouteRef = useRef(walkRoute);
  orbitRef.current = orbit;
  onOrbitChangeRef.current = onOrbitChange;
  walkRouteRef.current = walkRoute;

  useEffect(() => {
    const mount = mountRef.current;
    const outer = metres || [];
    if (!mount || outer.length < 3) return undefined;

    let renderer;
    let scene;
    let camera;
    let group;
    let ground = null;
    let canvas;
    let ro;
    let raf = 0;
    const mats = makeMats();
    const onDown = { current: null };
    const onMove = { current: null };
    const onUp = { current: null };
    const onWheel = { current: null };
    const onKeyDown = { current: null };
    const onKeyUp = { current: null };
    const onBlur = { current: null };
    let beginWalkThrough = null;
    let beginFlyBy = null;
    let beginWalkBy = null;
    let beginEyeLevel = null;

    try {
      const bounds = ringBounds(outer);
      const cx = (bounds.minX + bounds.maxX) / 2;
      const cz = (bounds.minY + bounds.maxY) / 2;
      const planDoors = doors || [];

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0xffffff);
      camera = new THREE.PerspectiveCamera(PERSPECTIVE_FOV, 1, 0.02, 4000);
      camera.up.set(0, 1, 0);
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
      renderer.setClearColor(0xffffff, 1);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      canvas = renderer.domElement;
      canvas.style.display = "block";
      canvas.style.width = "100%";
      canvas.style.height = "100%";
      canvas.style.touchAction = "none";
      canvas.style.cursor = "grab";
      mount.appendChild(canvas);

      // Realistic daylight rig: bright sky/ground bounce so white walls read
      // white, a warm-ish sun key with soft shadows, and a cool fill.
      scene.add(new THREE.HemisphereLight(0xffffff, 0xb7aa9a, 0.55));
      scene.add(new THREE.AmbientLight(0xfff8f0, 0.22));
      const key = new THREE.DirectionalLight(0xfff1dc, 1.35);
      key.position.set(8, 14, 6);
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.left = -18;
      key.shadow.camera.right = 18;
      key.shadow.camera.top = 18;
      key.shadow.camera.bottom = -18;
      key.shadow.camera.near = 1;
      key.shadow.camera.far = 100;
      key.shadow.bias = -0.0002;
      key.shadow.normalBias = 0.03;
      scene.add(key);
      const fillL = new THREE.DirectionalLight(0xdfe8f6, 0.55);
      fillL.position.set(-14, 10, -8);
      scene.add(fillL);

      group = new THREE.Group();
      scene.add(group);

      const wallMeshes = [];
      const outerCcw = ringSignedArea(outer) >= 0;
      for (let i = 0; i < outer.length; i += 1) {
        const a = outer[i];
        const b = outer[(i + 1) % outer.length];
        const prev = outer[(i - 1 + outer.length) % outer.length];
        const next = outer[(i + 2) % outer.length];
        const { nx, ny } = inwardNormal(a, b, outer);
        const meshes =
          addOuterEdge(
            group,
            a,
            b,
            planDoors,
            cx,
            cz,
            nx,
            ny,
            mats,
            rooms,
            outer,
            i,
            reflexOverlap(prev, a, b, outerCcw),
            reflexOverlap(a, b, next, outerCcw)
          ) || [];
        for (const mesh of meshes) {
          mesh.userData.outward = { x: -nx, z: -ny };
          wallMeshes.push(mesh);
        }
      }

      const frontDoorLeaves = [];
      for (const mesh of wallMeshes) {
        for (const leaf of mesh.userData.frontDoors || []) {
          if (leaf.userData.swing) frontDoorLeaves.push(leaf);
        }
      }

      const drawnDoors = new Set();
      addPartitionWalls(group, walls, planDoors, cx, cz, mats, drawnDoors);

      for (const door of planDoors) {
        if (!door.external && !drawnDoors.has(door)) addDoorLeaf(group, door, cx, cz, mats);
      }
      const alongX = hybridPlankAlongX(outer);
      addLivingHybridFloor(group, innerMetres?.length >= 3 ? innerMetres : outer, rooms, alongX, cx, cz, mats);
      buildFurniture(group, rooms, walls, cx, cz, mats, alongX);
      cleanWallJoins(group);

      const box = new THREE.Box3().setFromObject(group);
      const size = box.getSize(new THREE.Vector3());
      const target = box.getCenter(new THREE.Vector3());
      const span = Math.max(
        Number.isFinite(size.x) ? size.x : 0,
        Number.isFinite(size.y) ? size.y : 0,
        Number.isFinite(size.z) ? size.z : 0,
        4
      );
      if (!Number.isFinite(target.x) || !Number.isFinite(target.y) || !Number.isFinite(target.z)) {
        target.set(0, 0, 0);
      }
      // Aim the sun at the model (not the world origin) and keep it outside
      // the shadow camera range no matter how big the house is.
      key.position.set(target.x + 20, target.y + 30, target.z + 15);
      key.target.position.copy(target);
      scene.add(key.target);
      fillL.position.set(target.x - 16, target.y + 8, target.z - 12);
      fillL.target.position.copy(target);
      scene.add(fillL.target);
      const roomLight = new THREE.PointLight(0xfff3e4, 14, 0, 2);
      roomLight.position.set(target.x, 2.35, target.z);
      scene.add(roomLight);
      // Invisible shadow-catcher ground so the house sits in the scene instead
      // of floating on white. Same white as the background, shows shadows only.
      ground = new THREE.Mesh(
        new THREE.PlaneGeometry(300, 300),
        new THREE.MeshLambertMaterial({ color: 0xffffff })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(target.x, -0.02, target.z);
      ground.receiveShadow = true;
      scene.add(ground);
      group.traverse((o) => {
        if (!o.isMesh) return;
        o.receiveShadow = true;
        // Transparent faces (glass, ghosted walls) must not cast solid shadows.
        o.castShadow = !o.material?.transparent && !o.userData.noShadow;
      });
      const saved = orbitRef.current;
      let azimuth = Number.isFinite(saved?.azimuth) ? saved.azimuth : frontDoorAzimuth(planDoors);
      let elevation = Number.isFinite(saved?.elevation) ? saved.elevation : ISO_ELEVATION;
      const eye = new THREE.Vector3();
      let walkRun = null;
      let walkKeepsWalls = false;
      let flyRun = null;
      let flyKeepsWalls = false;
      let viewGlide = null;
      let showExteriorShell = false;
      const houseSphere = box.getBoundingSphere(new THREE.Sphere());
      const houseRadius = Math.max(
        Number.isFinite(houseSphere.radius) ? houseSphere.radius : 0,
        span * 0.35,
        2
      );
      let baseDist = houseRadius * 4;

      const fitDistanceForAspect = (aspect) => {
        const v = THREE.MathUtils.degToRad(camera.fov) / 2;
        const h = Math.atan(Math.tan(v) * Math.max(0.35, aspect));
        const tanV = Math.tan(v);
        const tanH = Math.tan(h);
        const forward = lookVector().normalize();
        const zAxis = forward.clone().negate();
        const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), zAxis);
        if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
        right.normalize();
        const camUp = new THREE.Vector3().crossVectors(zAxis, right).normalize();
        const xs = [box.min.x, box.max.x];
        const ys = [box.min.y, box.max.y];
        const zs = [box.min.z, box.max.z];
        let dist = 0;
        for (const x of xs) {
          for (const y of ys) {
            for (const z of zs) {
              const rel = new THREE.Vector3(x, y, z).sub(target);
              const hx = Math.abs(rel.dot(right));
              const hy = Math.abs(rel.dot(camUp));
              const fz = rel.dot(forward);
              dist = Math.max(dist, hx / tanH - fz, hy / tanV - fz);
            }
          }
        }
        return Math.max(0.8, dist) * 1.05;
      };

      const emitOrbit = () => {
        onOrbitChangeRef.current?.({ azimuth, elevation });
      };

      const lookVector = () => {
        const ce = Math.cos(elevation);
        return new THREE.Vector3(-ce * Math.sin(azimuth), -Math.sin(elevation), -ce * Math.cos(azimuth));
      };

      const placeEyeOnOrbit = (dist) => {
        const ce = Math.cos(elevation);
        eye.set(
          target.x + dist * ce * Math.sin(azimuth),
          target.y + dist * Math.sin(elevation),
          target.z + dist * ce * Math.cos(azimuth)
        );
      };

      const setWalkLens = (on) => {
        camera.fov = on ? WALK_FOV : PERSPECTIVE_FOV;
        camera.updateProjectionMatrix();
      };

      const updateGhostWalls = () => {
        if (walkKeepsWalls || flyKeepsWalls) {
          for (const mesh of wallMeshes) {
            mesh.visible = true;
            mesh.material = mats.wall;
            mesh.castShadow = true;
            for (const door of mesh.userData.frontDoors || []) {
              door.visible = true;
              door.castShadow = true;
            }
          }
          return;
        }
        if (showExteriorShell && pointInPolygon({ x: eye.x + cx, y: eye.z + cz }, outer)) {
          showExteriorShell = false;
        }
        const dx = eye.x - target.x;
        const dz = eye.z - target.z;
        const len = Math.hypot(dx, dz) || 1;
        const camDirX = dx / len;
        const camDirZ = dz / len;
        for (const mesh of wallMeshes) {
          const o = mesh.userData.outward;
          if (!o) continue;
          // A high view keeps the front wall. Near eye level the wall facing the camera is removed.
          // Walk-through stands outside, so the front door stays solid until the camera goes inside.
          const hidden =
            !showExteriorShell && elevation < EYE_LEVEL_ELEVATION && o.x * camDirX + o.z * camDirZ > 0.18;
          mesh.visible = !hidden;
          mesh.material = mats.wall;
          mesh.castShadow = !hidden;
          for (const door of mesh.userData.frontDoors || []) {
            door.visible = !hidden;
            door.castShadow = !hidden;
          }
        }
      };

      const placeCamera = () => {
        camera.up.set(0, 1, 0);
        camera.position.copy(eye);
        const look = lookVector();
        camera.lookAt(eye.x + look.x, eye.y + look.y, eye.z + look.z);
        camera.updateMatrixWorld(true);
      };

      const updateCamera = () => {
        placeCamera();
        updateGhostWalls();
      };

      let framed = false;
      const setSize = () => {
        const w = Math.max(1, mount.clientWidth);
        const h = Math.max(1, mount.clientHeight);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        if (!framed) {
          baseDist = fitDistanceForAspect(camera.aspect);
          placeEyeOnOrbit(baseDist);
          framed = true;
        }
        updateCamera();
      };

      setSize();

      let dragging = false;
      let lastX = 0;
      let lastY = 0;
      let doorSwung = false;
      const frontDoorForWalk = () => {
        const door = externalFrontDoor(planDoors);
        if (!door?.hinge) return [];
        const hx = door.hinge.x - cx;
        const hz = door.hinge.y - cz;
        return frontDoorLeaves.filter((leaf) => Math.hypot(leaf.position.x - hx, leaf.position.z - hz) < 0.08);
      };
      const setFrontDoorOpen = (amount) => {
        const leaves = walkRun?.doorLeaves;
        if (!leaves?.length) return;
        doorSwung = true;
        const t = Math.max(0, Math.min(1, amount));
        const eased = t * t * (3 - 2 * t);
        for (const leaf of leaves) {
          const swing = leaf.userData.swing;
          if (!swing) continue;
          leaf.rotation.y = swing.closedRot + swing.delta * eased;
        }
      };
      const resetFrontDoor = () => {
        if (!doorSwung) return;
        doorSwung = false;
        for (const leaf of frontDoorLeaves) {
          const swing = leaf.userData.swing;
          if (swing) leaf.rotation.y = swing.restRot;
        }
      };
      const cancelFly = () => {
        flyRun = null;
        flyKeepsWalls = false;
      };

      const cancelWalk = () => {
        const wasWalking = Boolean(walkRun) || walkKeepsWalls;
        walkRun = null;
        walkKeepsWalls = false;
        cancelFly();
        resetFrontDoor();
        if (wasWalking) {
          setWalkLens(false);
          updateCamera();
        }
      };

      const travelAzimuth = (from, to) => {
        const dx = to.x - from.x;
        const dz = to.z - from.z;
        if (Math.hypot(dx, dz) < 0.05) return null;
        return Math.atan2(-dx, -dz);
      };

      const beginWalkPhase = (now) => {
        if (!walkRun) return;
        while (walkRun.index < walkRun.script.length) {
          const step = walkRun.script[walkRun.index];
          if (step.op === "pause") {
            walkRun.phase = {
              kind: "pause",
              until: now + WALK_PAUSE_MS,
              eye: eye.clone(),
              az: azimuth,
            };
            return;
          }
          if (step.op === "look") {
            const base = step.az;
            const stages = [base + WALK_LOOK_RAD, base - WALK_LOOK_RAD];
            const stage = step.stage || 0;
            if (stage >= stages.length) {
              walkRun.index += 1;
              continue;
            }
            step.stage = stage + 1;
            const dAz = wrapAngle(stages[stage] - azimuth);
            if (Math.abs(dAz) < 0.02) continue;
            walkRun.phase = {
              kind: "turn",
              fromAz: azimuth,
              dAz,
              fromEl: elevation,
              toEl: 0,
              start: now,
              ms: Math.max(1600, (Math.abs(dAz) / WALK_LOOK_RAD) * WALK_LOOK_MS),
              linear: true,
            };
            return;
          }
          if (step.op === "path") {
            const length = step.samples?.[step.samples.length - 1]?.dist || 0;
            const end = step.samples?.[step.samples.length - 1];
            if (!end || length < 0.04) {
              if (end) {
                eye.set(end.x, end.y, end.z);
                azimuth = end.az;
              }
              walkRun.index += 1;
              continue;
            }
            walkRun.phase = {
              kind: "path",
              samples: step.samples,
              length,
              start: now,
              ms: Math.max(280, (length / WALK_SPEED_MPS) * 1000),
              fromEl: elevation,
            };
            return;
          }
          if (step.op === "face" || step.op === "face-point") {
            const toAz =
              step.op === "face" ? step.az() : travelAzimuth(eye, step.to) ?? azimuth;
            const dAz = wrapAngle(toAz - azimuth);
            if (Math.abs(dAz) < 0.03) {
              walkRun.index += 1;
              continue;
            }
            walkRun.phase = {
              kind: "turn",
              fromAz: azimuth,
              dAz,
              fromEl: elevation,
              toEl: 0,
              start: now,
              ms: step.slow
                ? Math.max(2800, (Math.abs(dAz) / Math.PI) * WALK_TURN_MS * 1.6)
                : Math.max(1400, (Math.abs(dAz) / Math.PI) * WALK_TURN_MS),
            };
            return;
          }
          const toEye = step.to;
          const dist = Math.hypot(toEye.x - eye.x, toEye.y - eye.y, toEye.z - eye.z);
          if (step.op === "walk" && dist < 0.05) {
            walkRun.index += 1;
            continue;
          }
          const ms =
            step.op === "pan"
              ? Math.max(WALK_PAN_MIN_MS, Math.min(WALK_PAN_MAX_MS, (dist / WALK_PAN_MPS) * 1000))
              : Math.max(500, (Math.max(dist, 0.05) / WALK_SPEED_MPS) * 1000);
          const toAz = step.op === "pan" && step.az ? step.az() : azimuth;
          walkRun.phase = {
            kind: "move",
            fromEye: eye.clone(),
            toEye,
            fromAz: azimuth,
            dAz: wrapAngle(toAz - azimuth),
            fromEl: elevation,
            toEl: 0,
            start: now,
            ms,
          };
          return;
        }
        if (walkRun?.doorAnim) setFrontDoorOpen(1);
        walkRun = null;
        walkKeepsWalls = false;
        setWalkLens(false);
        updateCamera();
        emitOrbit();
      };

      const updateWalkDoor = (now) => {
        const anim = walkRun?.doorAnim;
        if (!anim) return;
        if (anim.mode === "time") {
          if (walkRun.index <= 0) {
            setFrontDoorOpen(0);
            return;
          }
          if (anim.start == null) anim.start = now;
          setFrontDoorOpen((now - anim.start) / anim.ms);
          return;
        }
        const step = walkRun.script[walkRun.index];
        let dist = step?.routeFrom || 0;
        const phase = walkRun.phase;
        if (phase?.kind === "path" && phase.length > 0) {
          const t = Math.min(1, (now - phase.start) / Math.max(1, phase.ms));
          dist = (step.routeFrom || 0) + t * phase.length;
        } else if (phase?.kind === "move" && step?.routeLen > 0) {
          const t = Math.min(1, (now - phase.start) / Math.max(1, phase.ms));
          const ease = t * t * (3 - 2 * t);
          dist = (step.routeFrom || 0) + ease * step.routeLen;
        }
        const span = Math.max(0.05, anim.to - anim.from);
        setFrontDoorOpen((dist - anim.from) / span);
      };

      const glideDuration = (toEye) => {
        const dist = eye.distanceTo(toEye);
        return Math.max(1100, Math.min(3200, 700 + dist * 70));
      };

      const startViewGlide = ({ toEye, toAz, toEl, toFov, onDone }) => {
        walkRun = null;
        walkKeepsWalls = false;
        flyRun = null;
        flyKeepsWalls = false;
        resetFrontDoor();
        const dist = eye.distanceTo(toEye);
        const dAz = wrapAngle(toAz - azimuth);
        const dEl = toEl - elevation;
        const dFov = toFov - camera.fov;
        if (dist < 0.35 && Math.abs(dAz) < 0.08 && Math.abs(dEl) < 0.08 && Math.abs(dFov) < 2) {
          eye.copy(toEye);
          azimuth = toAz;
          elevation = toEl;
          camera.fov = toFov;
          camera.updateProjectionMatrix();
          updateCamera();
          onDone?.();
          return;
        }
        viewGlide = {
          fromEye: eye.clone(),
          toEye: toEye.clone(),
          fromAz: azimuth,
          dAz,
          fromEl: elevation,
          toEl,
          fromFov: camera.fov,
          toFov,
          start: performance.now(),
          ms: glideDuration(toEye),
          onDone,
        };
      };

      beginWalkThrough = () => {
        cancelFly();
        const door = externalFrontDoor(planDoors);
        const outward = frontDoorOutward(door);
        const route = walkRouteRef.current || {};
        let doorX = target.x;
        let doorZ = target.z;
        if (door) {
          doorX = (door.hinge.x + door.closed.x) / 2 - cx;
          doorZ = (door.hinge.y + door.closed.y) / 2 - cz;
        }
        const planPoint = (p) =>
          p && Number.isFinite(p.x) && Number.isFinite(p.y)
            ? new THREE.Vector3(p.x - cx, WALK_EYE_HEIGHT_M, p.y - cz)
            : null;
        let start = planPoint(route.start);
        if (!start && door && outward) {
          start = new THREE.Vector3(
            doorX + outward.x * WALK_DOOR_DISTANCE_M,
            WALK_EYE_HEIGHT_M,
            doorZ + outward.z * WALK_DOOR_DISTANCE_M
          );
        }
        if (!start) return;
        const stops = (Array.isArray(route.stops) ? route.stops : [])
          .map((stop) => {
            const to = planPoint(stop);
            if (!to) return null;
            return { to, kind: stop.kind === "point" ? "point" : "location" };
          })
          .filter(Boolean);
        const finish = planPoint(route.finish);
        const faceBuilding = () => {
          if (outward) return Math.atan2(outward.x, outward.z);
          const lookX = doorX - eye.x;
          const lookZ = doorZ - eye.z;
          if (Math.hypot(lookX, lookZ) > 0.05) return Math.atan2(-lookX, -lookZ);
          return azimuth;
        };
        const nodes = [{ pos: { x: start.x, y: start.y, z: start.z }, kind: "start" }];
        for (const stop of stops) {
          nodes.push({ pos: { x: stop.to.x, y: stop.to.y, z: stop.to.z }, kind: stop.kind });
        }
        if (finish) nodes.push({ pos: { x: finish.x, y: finish.y, z: finish.z }, kind: "finish" });
        const samples = splineWalkSamples(nodes);
        const firstAz = samples[0]?.az ?? faceBuilding();
        const script = [{ op: "pan", to: start, az: () => firstAz }];
        let chunk = [];
        for (let i = 0; i < samples.length; i += 1) {
          chunk.push(samples[i]);
          const atLocation = samples[i].kind === "location";
          const last = i === samples.length - 1;
          if ((atLocation || last) && chunk.length > 1) {
            script.push({ op: "path", samples: rebaseWalkChunk(chunk) });
            if (atLocation) script.push({ op: "look", az: samples[i].az });
            chunk = [samples[i]];
          }
        }
        script.push({ op: "face", az: faceBuilding, slow: false });
        const doorLeaves = frontDoorForWalk();
        let doorCross = null;
        if (door && doorLeaves.length) {
          let cursor = eye.clone();
          let travelled = 0;
          let onFoot = false;
          for (const step of script) {
            if (step.op === "path" && step.samples?.length > 1) {
              if (!onFoot) {
                travelled = 0;
                onFoot = true;
              }
              step.routeFrom = travelled;
              const local = step.samples[step.samples.length - 1].dist || 0;
              step.routeLen = local;
              if (!doorCross) {
                for (let i = 1; i < step.samples.length; i += 1) {
                  const a = step.samples[i - 1];
                  const b = step.samples[i];
                  const u = pathCrossDoor(
                    a.x,
                    a.z,
                    b.x,
                    b.z,
                    door.hinge.x - cx,
                    door.hinge.y - cz,
                    door.closed.x - cx,
                    door.closed.y - cz
                  );
                  if (u != null) {
                    doorCross = { dist: travelled + a.dist + u * (b.dist - a.dist) };
                    break;
                  }
                }
              }
              travelled += local;
              const last = step.samples[step.samples.length - 1];
              cursor = new THREE.Vector3(last.x, last.y, last.z);
              continue;
            }
            if (step.to && (step.op === "walk" || step.op === "pan")) {
              const foot =
                Math.abs(cursor.y - WALK_EYE_HEIGHT_M) < 0.8 &&
                Math.abs(step.to.y - WALK_EYE_HEIGHT_M) < 0.8;
              const segLen = Math.hypot(step.to.x - cursor.x, step.to.z - cursor.z);
              if (foot && segLen >= 0.05) {
                if (!onFoot) {
                  travelled = 0;
                  onFoot = true;
                }
                step.routeFrom = travelled;
                step.routeLen = segLen;
                if (!doorCross) {
                  const u = pathCrossDoor(
                    cursor.x,
                    cursor.z,
                    step.to.x,
                    step.to.z,
                    door.hinge.x - cx,
                    door.hinge.y - cz,
                    door.closed.x - cx,
                    door.closed.y - cz
                  );
                  if (u != null) doorCross = { dist: travelled + u * segLen };
                }
                travelled += segLen;
              } else {
                step.routeFrom = onFoot ? travelled : 0;
                step.routeLen = 0;
              }
              cursor = step.to;
            } else {
              step.routeFrom = travelled;
              step.routeLen = 0;
            }
          }
        }
        let doorAnim = null;
        if (doorCross) {
          const approach = Math.max(0.05, doorCross.dist - 0.12);
          if (approach < 1.35) {
            doorAnim = {
              mode: "time",
              start: null,
              ms: Math.max(1100, (approach / WALK_SPEED_MPS) * 1000 + 500),
            };
          } else {
            const lead = Math.min(2.5, approach);
            doorAnim = { mode: "dist", from: doorCross.dist - lead, to: doorCross.dist - 0.12 };
          }
        }
        showExteriorShell = true;
        resetFrontDoor();
        const launchWalk = () => {
          walkKeepsWalls = true;
          setWalkLens(true);
          walkRun = { script, index: script[0]?.op === "pan" ? 1 : 0, phase: null, doorLeaves, doorAnim };
          if (doorAnim) setFrontDoorOpen(0);
          beginWalkPhase(performance.now());
          updateWalkDoor(performance.now());
          updateCamera();
        };
        startViewGlide({
          toEye: start,
          toAz: firstAz,
          toEl: 0,
          toFov: WALK_FOV,
          onDone: launchWalk,
        });
      };

      beginEyeLevel = () => {
        showExteriorShell = true;
        const savedEl = elevation;
        elevation = 0;
        const stand = Math.max(fitDistanceForAspect(camera.aspect), houseRadius + 1.5);
        elevation = savedEl;
        const toAz = azimuth;
        const toEye = new THREE.Vector3(
          target.x + Math.sin(toAz) * stand,
          EYE_LEVEL_HEIGHT_M,
          target.z + Math.cos(toAz) * stand
        );
        startViewGlide({
          toEye,
          toAz,
          toEl: 0,
          toFov: PERSPECTIVE_FOV,
          onDone: () => {
            setWalkLens(false);
            emitOrbit();
          },
        });
      };

      const beginOrbit = (mode) => {
        if (flyRun?.mode === mode) {
          cancelFly();
          updateCamera();
          return;
        }
        const radius = mode === "walk" ? orbitRadius(outer, cx, cz, WALK_BY_MARGIN_M) : flybyRadius(outer, cx, cz);
        if (!(radius > 1)) return;
        const height = mode === "walk" ? WALK_BY_HEIGHT_M : FLY_HEIGHT_M;
        const loopMs =
          mode === "walk"
            ? Math.max(16000, Math.min(90000, ((Math.PI * 2 * radius) / WALK_BY_SPEED_MPS) * 1000))
            : FLY_LOOP_MS;
        showExteriorShell = true;
        const destAngle = Math.atan2(eye.z, eye.x);
        const toEye = new THREE.Vector3(Math.cos(destAngle) * radius, height, Math.sin(destAngle) * radius);
        const dx = target.x - toEye.x;
        const dy = target.y - toEye.y;
        const dz = target.z - toEye.z;
        const dist = Math.hypot(dx, dy, dz) || 1;
        const toEl = Math.asin(Math.max(-1, Math.min(1, -dy / dist)));
        const toAz = Math.atan2(-dx, -dz);
        startViewGlide({
          toEye,
          toAz,
          toEl,
          toFov: PERSPECTIVE_FOV,
          onDone: () => {
            flyKeepsWalls = true;
            setWalkLens(false);
            const now = performance.now();
            let norm = destAngle / (Math.PI * 2);
            norm = ((norm % 1) + 1) % 1;
            flyRun = {
              mode,
              radius,
              height,
              loopMs,
              start: now - norm * loopMs,
              pitchOffset: 0,
              yawOffset: 0,
            };
            updateCamera();
          },
        });
      };

      beginFlyBy = () => beginOrbit("fly");
      beginWalkBy = () => beginOrbit("walk");

      onDown.current = (e) => {
        viewGlide = null;
        if (!flyRun) cancelWalk();
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.style.cursor = "grabbing";
        canvas.setPointerCapture?.(e.pointerId);
      };
      onMove.current = (e) => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        if (flyRun) {
          flyRun.yawOffset -= dx * 0.008;
          flyRun.pitchOffset = Math.max(-1.2, Math.min(1.2, flyRun.pitchOffset + dy * 0.006));
          return;
        }
        azimuth -= dx * 0.008;
        elevation = Math.max(-1.35, Math.min(1.48, elevation + dy * 0.006));
        updateCamera();
      };
      onWheel.current = (e) => {
        e.preventDefault();
        viewGlide = null;
        if (flyRun) {
          const dist = Math.max(0.3, flyRun.radius);
          flyRun.radius = Math.max(3, flyRun.radius + e.deltaY * 0.0018 * dist);
          return;
        }
        cancelWalk();
        const look = lookVector();
        const dist = Math.max(0.3, eye.distanceTo(target));
        eye.addScaledVector(look, -e.deltaY * 0.0018 * dist);
        updateCamera();
      };
      onUp.current = () => {
        dragging = false;
        canvas.style.cursor = "grab";
        emitOrbit();
      };
      canvas.addEventListener("pointerdown", onDown.current);
      canvas.addEventListener("pointermove", onMove.current);
      canvas.addEventListener("wheel", onWheel.current, { passive: false });
      window.addEventListener("pointerup", onUp.current);

      ro = new ResizeObserver(setSize);
      ro.observe(mount);

      if (walkRef) walkRef.current = beginWalkThrough;
      if (flyByRef) flyByRef.current = beginFlyBy;
      if (walkByRef) walkByRef.current = beginWalkBy;
      if (eyeLevelRef) eyeLevelRef.current = beginEyeLevel;

      if (captureRef) {
        captureRef.current = (outW = 2200, options = {}) => {
          const prevEye = eye.clone();
          const prevTarget = target.clone();
          const prevAz = azimuth;
          const prevEl = elevation;
          try {
            if (options.defaultView) {
              azimuth = planCardinalAzimuth(outer);
              elevation = ISO_ELEVATION;
            } else {
              const shot = new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere());
              target.copy(shot.center);
            }
            const imgAspect =
              options.aspect > 0
                ? options.aspect
                : Math.max(0.4, mount.clientWidth / Math.max(1, mount.clientHeight));
            placeEyeOnOrbit(fitDistanceForAspect(imgAspect));
            camera.aspect = imgAspect;
            camera.updateProjectionMatrix();
            updateCamera();
            const w = Math.max(2, Math.round(outW));
            const h = Math.max(2, Math.round(w / imgAspect));
            renderer.setPixelRatio(1);
            renderer.setSize(w, h, false);
            renderer.render(scene, camera);
            const shotCanvas = options.crop === false ? renderer.domElement : cropCanvasWhitespace(renderer.domElement);
            return shotCanvas.toDataURL("image/png");
          } finally {
            azimuth = prevAz;
            elevation = prevEl;
            eye.copy(prevEye);
            target.copy(prevTarget);
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            setSize();
            renderer.render(scene, camera);
          }
        };
      }

      const keys = new Set();
      const typingTarget = (el) => {
        const tag = el?.tagName;
        return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(el?.isContentEditable);
      };
      onKeyDown.current = (e) => {
        if (typingTarget(e.target)) return;
        const k = String(e.key || "").toLowerCase();
        if (k !== "w" && k !== "a" && k !== "s" && k !== "d" && k !== "e" && k !== "c") return;
        viewGlide = null;
        cancelWalk();
        keys.add(k);
        e.preventDefault();
      };
      onKeyUp.current = (e) => {
        const k = String(e.key || "").toLowerCase();
        if (!keys.delete(k)) return;
        emitOrbit();
      };
      onBlur.current = () => keys.clear();
      window.addEventListener("keydown", onKeyDown.current);
      window.addEventListener("keyup", onKeyUp.current);
      window.addEventListener("blur", onBlur.current);

      let lastNav = performance.now();
      const tick = () => {
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastNav) / 1000);
        lastNav = now;
        if (viewGlide) {
          const t = Math.min(1, (now - viewGlide.start) / Math.max(1, viewGlide.ms));
          const ease = t * t * (3 - 2 * t);
          eye.lerpVectors(viewGlide.fromEye, viewGlide.toEye, ease);
          azimuth = viewGlide.fromAz + viewGlide.dAz * ease;
          elevation = viewGlide.fromEl + (viewGlide.toEl - viewGlide.fromEl) * ease;
          camera.fov = viewGlide.fromFov + (viewGlide.toFov - viewGlide.fromFov) * ease;
          camera.updateProjectionMatrix();
          updateCamera();
          if (t >= 1) {
            const done = viewGlide.onDone;
            viewGlide = null;
            done?.();
          }
        } else if (walkRun) {
          if (!walkRun.phase) beginWalkPhase(now);
          const phase = walkRun?.phase;
          if (phase?.kind === "pause") {
            eye.copy(phase.eye);
            azimuth = phase.az;
            elevation = 0;
            updateCamera();
            if (now >= phase.until) {
              walkRun.index += 1;
              walkRun.phase = null;
              beginWalkPhase(now);
            }
          } else if (phase?.kind === "path") {
            const t = Math.min(1, (now - phase.start) / Math.max(1, phase.ms));
            const along = t * phase.length;
            const posed = sampleWalkPath(phase.samples, along);
            const blend = 0.7;
            eye.set(posed.x, posed.y, posed.z);
            if (phase.entryAz == null) phase.entryAz = phase.fromAz ?? azimuth;
            const pathAz = phase.samples[0]?.az ?? posed.az;
            const offPath = Math.abs(wrapAngle(phase.entryAz - pathAz)) > 0.08;
            azimuth =
              offPath && along < blend
                ? phase.entryAz + wrapAngle(posed.az - phase.entryAz) * (along / blend)
                : posed.az;
            elevation = phase.fromEl * (1 - Math.min(1, t * 4));
            updateCamera();
            if (t >= 1 && walkRun) {
              const end = phase.samples[phase.samples.length - 1];
              eye.set(end.x, end.y, end.z);
              azimuth = end.az;
              elevation = 0;
              walkRun.index += 1;
              walkRun.phase = null;
              beginWalkPhase(now);
            }
          } else if (phase) {
            const t = Math.min(1, (now - phase.start) / Math.max(1, phase.ms));
            const ease = phase.linear ? t : t * t * (3 - 2 * t);
            if (phase.toEye) eye.lerpVectors(phase.fromEye, phase.toEye, ease);
            azimuth = phase.fromAz + phase.dAz * ease;
            elevation = phase.fromEl + (phase.toEl - phase.fromEl) * ease;
            updateCamera();
            if (t >= 1 && walkRun) {
              if (phase.toEye) eye.copy(phase.toEye);
              azimuth = phase.fromAz + phase.dAz;
              elevation = phase.toEl;
              walkRun.index += 1;
              walkRun.phase = null;
              beginWalkPhase(now);
            }
          }
          if (walkRun?.doorAnim) updateWalkDoor(now);
        } else if (flyRun) {
          const loop = flyRun.loopMs || FLY_LOOP_MS;
          const angle = (((now - flyRun.start) % loop) / loop) * Math.PI * 2;
          eye.set(
            Math.cos(angle) * flyRun.radius,
            flyRun.height || FLY_HEIGHT_M,
            Math.sin(angle) * flyRun.radius
          );
          const dx = target.x - eye.x;
          const dy = target.y - eye.y;
          const dz = target.z - eye.z;
          const dist = Math.hypot(dx, dy, dz) || 1;
          elevation = Math.max(
            -1.2,
            Math.min(1.48, Math.asin(Math.max(-1, Math.min(1, -dy / dist))) + flyRun.pitchOffset)
          );
          azimuth = Math.atan2(-dx, -dz) + flyRun.yawOffset;
          updateCamera();
        } else if (keys.size) {
          const forward = new THREE.Vector3(-Math.sin(azimuth), 0, -Math.cos(azimuth));
          const right = new THREE.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
          const move = new THREE.Vector3();
          if (keys.has("w")) move.add(forward);
          if (keys.has("s")) move.sub(forward);
          if (keys.has("d")) move.add(right);
          if (keys.has("a")) move.sub(right);
          if (keys.has("e")) move.y += 1;
          if (keys.has("c")) move.y -= 1;
          if (move.lengthSq() > 0) {
            move.normalize();
            const speed = Math.max(2.6, eye.distanceTo(target) * 0.55);
            eye.addScaledVector(move, speed * dt);
            updateCamera();
          }
        }
        renderer.render(scene, camera);
        raf = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      console.error("[QuickConcept] 3D preview failed:", err);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      if (canvas && onDown.current) canvas.removeEventListener("pointerdown", onDown.current);
      if (canvas && onMove.current) canvas.removeEventListener("pointermove", onMove.current);
      if (canvas && onWheel.current) canvas.removeEventListener("wheel", onWheel.current);
      if (onUp.current) window.removeEventListener("pointerup", onUp.current);
      if (onKeyDown.current) window.removeEventListener("keydown", onKeyDown.current);
      if (onKeyUp.current) window.removeEventListener("keyup", onKeyUp.current);
      if (onBlur.current) window.removeEventListener("blur", onBlur.current);
      if (captureRef && captureRef.current) captureRef.current = null;
      if (walkRef && walkRef.current === beginWalkThrough) walkRef.current = null;
      if (flyByRef && flyByRef.current === beginFlyBy) flyByRef.current = null;
      if (walkByRef && walkByRef.current === beginWalkBy) walkByRef.current = null;
      if (eyeLevelRef && eyeLevelRef.current === beginEyeLevel) eyeLevelRef.current = null;
      if (group) disposeObject(group);
      ground?.geometry?.dispose();
      if (Array.isArray(ground?.material)) ground.material.forEach((m) => m?.dispose?.());
      else ground?.material?.dispose?.();
      Object.values(mats).forEach((m) => {
        if (Array.isArray(m)) m.forEach((item) => item.dispose?.());
        else {
          m?.map?.dispose?.();
          m.dispose?.();
        }
      });
      renderer?.dispose();
      if (canvas && canvas.parentNode === mount) mount.removeChild(canvas);
    };
  }, [metres, rooms, innerMetres, walls, doors, captureRef, walkRef, flyByRef, walkByRef, eyeLevelRef]);

  return (
    <div
      ref={mountRef}
      style={{ width: "100%", height: "100%", minHeight: 0, background: "#fff", cursor: "grab" }}
    />
  );
}
