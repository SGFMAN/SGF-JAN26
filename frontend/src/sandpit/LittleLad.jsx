import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import figureUrl from "./little-lad-figure.jpg";
import defaultPolygons from "./littleLadPolygons.default.json";
import {
  getApiHeaders,
  getLoggedInUserId,
  getLoggedInUserName,
  isUserAdmin,
} from "../utils/auth.js";
import { buildLittleLadGiftBody } from "../utils/littleLadGift.js";
import { UI } from "../utils/uiThemeTokens.js";

const PAGE_TEXT = UI.pageText;
const PINK = "#ff4fa3";
const PINK_FILL = "rgba(255, 79, 163, 0.28)";
const PINK_DIM = "rgba(255, 79, 163, 0.14)";
const PIVOT = "#5CE1FF";
const STORAGE_KEY = "sgf.sandpit.littleLad.polygons.v1";

/** Source figure crop size (little-lad-figure.jpg). */
const IMG_W = 520;
const IMG_H = 1310;

const SECTION_DEFS = [
  { id: "head", label: "Head" },
  { id: "torso", label: "Torso" },
  { id: "groin", label: "Groin" },
  { id: "upperArmL", label: "Upper arm L" },
  { id: "lowerArmL", label: "Lower arm L" },
  { id: "upperArmR", label: "Upper arm R" },
  { id: "lowerArmR", label: "Lower arm R" },
  { id: "upperLegL", label: "Upper leg L" },
  { id: "lowerLegL", label: "Lower leg L" },
  { id: "upperLegR", label: "Upper leg R" },
  { id: "lowerLegR", label: "Lower leg R" },
];

const EMPTY_SECTIONS = () =>
  Object.fromEntries(SECTION_DEFS.map((s) => [s.id, { points: [], pivot: null, closed: false }]));

function normalizeSection(src) {
  if (!src || typeof src !== "object") {
    return { points: [], pivot: null, closed: false };
  }
  const points = (Array.isArray(src.points) ? src.points : [])
    .filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)))
    .map((p) => ({ x: Number(p.x), y: Number(p.y) }));
  const pivot =
    src.pivot && Number.isFinite(Number(src.pivot.x)) && Number.isFinite(Number(src.pivot.y))
      ? { x: Number(src.pivot.x), y: Number(src.pivot.y) }
      : null;
  const closed = Boolean(src.closed) && points.length >= 3;
  // Every closed polygon always has a pivot (default: centroid).
  const ensuredPivot = closed ? pivot || centroid(points) : pivot;
  return { points, pivot: ensuredPivot, closed };
}

function sectionsFromParsed(parsed) {
  // Support both { sections: {...} } and legacy flat section-map saves.
  const source = parsed?.sections && typeof parsed.sections === "object" ? parsed.sections : parsed;
  const sections = EMPTY_SECTIONS();
  for (const def of SECTION_DEFS) {
    sections[def.id] = normalizeSection(source?.[def.id]);
  }
  const draft = Array.isArray(parsed?.draft)
    ? parsed.draft
        .filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)))
        .map((p) => ({ x: Number(p.x), y: Number(p.y) }))
    : [];
  const activeSection = SECTION_DEFS.some((d) => d.id === parsed?.activeSection)
    ? parsed.activeSection
    : "head";
  return { sections, draft, activeSection };
}

function hasClosedParts(sections) {
  return SECTION_DEFS.some((def) => sections?.[def.id]?.closed);
}

function readSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const local = sectionsFromParsed(JSON.parse(raw));
      // Prefer local edits when present; otherwise fall back to shipped defaults.
      if (hasClosedParts(local.sections)) return local;
    }
    return sectionsFromParsed(defaultPolygons);
  } catch {
    try {
      return sectionsFromParsed(defaultPolygons);
    } catch {
      return { sections: EMPTY_SECTIONS(), draft: [], activeSection: "head" };
    }
  }
}

function writeSavedState({ sections, draft, activeSection }) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        activeSection,
        draft: Array.isArray(draft) ? draft : [],
        sections,
      })
    );
  } catch {
    /* ignore */
  }
}

function centroid(points) {
  if (!points.length) return { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

function boundsOf(points, pad = 2) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const sx = Math.max(0, Math.floor(minX) - pad);
  const sy = Math.max(0, Math.floor(minY) - pad);
  const ex = Math.min(IMG_W, Math.ceil(maxX) + pad);
  const ey = Math.min(IMG_H, Math.ceil(maxY) + pad);
  return {
    sx,
    sy,
    sw: Math.max(1, ex - sx),
    sh: Math.max(1, ey - sy),
  };
}

function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function deg(n) {
  return (n * Math.PI) / 180;
}

/** Build drawable part from a closed polygon section. */
function partFromSection(section) {
  if (!section?.closed || section.points.length < 3) return null;
  const box = boundsOf(section.points);
  const pivot = section.pivot || centroid(section.points);
  return {
    ...box,
    pivotX: pivot.x,
    pivotY: pivot.y,
    points: section.points,
  };
}

/**
 * Assumes ctx origin is already at part.pivot.
 * Clips to the polygon and paints the figure image (overlaps keep full graphics).
 */
function drawPartAtPivot(ctx, img, part) {
  if (!part?.points?.length) return;
  const { pivotX, pivotY, points } = part;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 1) {
    const x = points[i].x - pivotX;
    const y = points[i].y - pivotY;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, -pivotX, -pivotY);
  ctx.restore();
}

function restPose() {
  return {
    hangX: 0,
    hangY: 0,
    hangRot: 0,
    stretch01: 0,
    rootX: 0,
    rootY: 0,
    rootRot: 0,
    groin: 0,
    torso: 0,
    head: 0,
    upperArmL: 0,
    lowerArmL: 0,
    upperArmR: 0,
    lowerArmR: 0,
    upperLegL: 0,
    lowerLegL: 0,
    upperLegR: 0,
    lowerLegR: 0,
  };
}

/** Full string pull winds limbs almost a full turn (~330°). */
const TENSION_MAX_DEG = 330;

function limbSpread(k, maxDeg = TENSION_MAX_DEG) {
  const out = maxDeg * k;
  const lower = out * 0.22;
  return {
    upperArmL: out,
    lowerArmL: lower,
    upperArmR: -out,
    lowerArmR: -lower,
    upperLegL: out,
    lowerLegL: -lower * 0.65,
    upperLegR: -out,
    lowerLegR: -lower * 0.65,
  };
}

/** How far the head hang cord can stretch past rest (fraction of rest length). */
const HANG_STRETCH_MAX = 0.7;

/**
 * Hang geometry: ceiling hook → head → body aligned toward ring (mouse).
 * stretch01 (0..1) lengthens the elastic top string under pull.
 * φ = angle from vertical; canvas hangRot is negated for Y-down.
 */
function hangFromChain(hook, headRest, ring, stretch01 = 0) {
  const L0 = Math.max(40, Math.hypot(headRest.x - hook.x, headRest.y - hook.y));
  const s = Math.max(0, Math.min(1, stretch01));
  // Ease-out stretch so early pull shows give, then it gets tauter.
  const stretch = (1 - (1 - s) * (1 - s)) * HANG_STRETCH_MAX;
  const L = L0 * (1 + stretch);
  const dx = ring.x - hook.x;
  const dy = Math.max(12, ring.y - hook.y);
  const phi = Math.atan2(dx, dy);
  const headWorld = {
    x: hook.x + Math.sin(phi) * L,
    y: hook.y + Math.cos(phi) * L,
  };
  return {
    hangX: headWorld.x - headRest.x,
    hangY: headWorld.y - headRest.y,
    hangRot: (-phi * 180) / Math.PI,
    headWorld,
    phiDeg: (phi * 180) / Math.PI,
    stretch01: s,
    restLen: L0,
    len: L,
  };
}

/** Ring-pull hold: limbs locked outward; hang follows chain to ring. */
function tensionPose(t, pull01 = 1, hang = null) {
  const k = Math.max(0, Math.min(1, pull01));
  const quiver = Math.sin(t * 9) * 0.5 * k;
  const lean = hang?.hangRot || 0;
  return {
    hangX: hang?.hangX || 0,
    hangY: hang?.hangY || 0,
    hangRot: lean,
    stretch01: hang?.stretch01 || 0,
    rootX: quiver * 0.25,
    rootY: Math.abs(Math.sin(t * 7)) * 0.8 * k,
    rootRot: 0,
    groin: lean * 0.04,
    torso: lean * 0.06 + quiver * 0.04,
    head: -lean * 0.12 + quiver * 0.1,
    ...limbSpread(k, TENSION_MAX_DEG),
  };
}

/** Free dance: continuous lively motion (modest limb travel), swinging from head. */
function freeDancePose(t) {
  const beat = t * 3.6;
  const sway = Math.sin(beat) * 6;
  const bob = Math.abs(Math.sin(beat * 2)) * 8;
  const flap = Math.sin(beat);
  const limbs = limbSpread(0.5, 42);
  return {
    hangX: Math.sin(beat * 0.85) * 10,
    hangY: bob * 0.15,
    hangRot: sway * 1.15,
    stretch01: Math.abs(Math.sin(beat * 2)) * 0.1,
    rootX: 0,
    rootY: 0,
    rootRot: 0,
    groin: sway * 0.15,
    torso: sway * 0.2,
    head: -sway * 0.45 + Math.sin(beat * 2) * 3,
    upperArmL: limbs.upperArmL + flap * 28,
    lowerArmL: limbs.lowerArmL + Math.sin(beat * 2 + 0.6) * 26,
    upperArmR: limbs.upperArmR - flap * 28,
    lowerArmR: limbs.lowerArmR + Math.sin(beat * 2 + Math.PI) * 26,
    upperLegL: limbs.upperLegL + flap * 14,
    lowerLegL: limbs.lowerLegL + Math.max(0, -flap) * 36,
    upperLegR: limbs.upperLegR - flap * 14,
    lowerLegR: limbs.lowerLegR + Math.max(0, flap) * 36,
  };
}

/**
 * Gravity pendulum settle for hang angle (deg).
 * Overshoots past center, then oscillates with damping until upright.
 */
function gravitySwing(t, releaseAngleDeg, releaseStretch = 0) {
  // Underdamped pendulum: θ(t) ≈ θ0 e^(-ζωt) cos(ωd t)
  // Very light damping so the last wiggles fade instead of cutting off.
  const decay = Math.exp(-0.42 * t);
  const wave = Math.cos(t * Math.PI * 1.95);
  const hangRot = releaseAngleDeg * decay * wave;
  const stretch01 = Math.max(0, releaseStretch * decay * Math.max(0, wave));
  return { hangRot, stretch01, decay, wave, amp: Math.abs(releaseAngleDeg) * decay };
}

/** Hang pose from an explicit swing angle (used by gravity settle). */
function hangFromAngle(hook, headRest, hangRotDeg, stretch01 = 0) {
  const L0 = Math.max(40, Math.hypot(headRest.x - hook.x, headRest.y - hook.y));
  const s = Math.max(0, Math.min(1, stretch01));
  const stretch = (1 - (1 - s) * (1 - s)) * HANG_STRETCH_MAX;
  const L = L0 * (1 + stretch);
  const phi = (-hangRotDeg * Math.PI) / 180;
  const headWorld = {
    x: hook.x + Math.sin(phi) * L,
    y: hook.y + Math.cos(phi) * L,
  };
  return {
    hangX: headWorld.x - headRest.x,
    hangY: headWorld.y - headRest.y,
    hangRot: hangRotDeg,
    headWorld,
    stretch01: s,
    restLen: L0,
    len: L,
  };
}

/** After release: unwind limbs with overshoot; hang supplied by gravitySwing. */
function settleLimbPose(t, pull01 = 1, hang = null) {
  const k0 = Math.max(0, Math.min(1, pull01));
  const env = Math.exp(-1.15 * t);
  const wave = Math.cos(t * Math.PI * 2.2);
  const k = k0 * env * wave;
  const lean = hang?.hangRot || 0;
  return {
    hangX: hang?.hangX || 0,
    hangY: hang?.hangY || 0,
    hangRot: lean,
    stretch01: hang?.stretch01 || 0,
    rootX: 0,
    rootY: 0,
    rootRot: 0,
    groin: lean * 0.03,
    torso: lean * 0.05,
    head: -lean * 0.1 + Math.sin(t * 8) * 3 * env * k0 * 0.35,
    ...limbSpread(k, TENSION_MAX_DEG),
  };
}

/** Keep settling until swing amp is visually negligible (avoids a hard stop). */
function settleStillGoing(t, releaseAngleDeg = 0) {
  const { amp } = gravitySwing(t, releaseAngleDeg, 0);
  return amp > 0.12;
}

function stringAnchorFromParts(parts) {
  if (parts?.groin) return { x: parts.groin.pivotX, y: parts.groin.pivotY };
  if (parts?.upperLegL && parts?.upperLegR) {
    return {
      x: (parts.upperLegL.pivotX + parts.upperLegR.pivotX) / 2,
      y: (parts.upperLegL.pivotY + parts.upperLegR.pivotY) / 2,
    };
  }
  if (parts?.torso) {
    return { x: parts.torso.pivotX, y: parts.torso.pivotY + parts.torso.sh * 0.55 };
  }
  return { x: IMG_W / 2, y: IMG_H * 0.52 };
}

/** Top-of-head attachment — body swings from here. */
function headAttachFromParts(parts) {
  if (parts?.head) {
    const h = parts.head;
    return { x: h.pivotX, y: h.pivotY - (h.sh || 100) * 0.42 };
  }
  if (parts?.torso) {
    return { x: parts.torso.pivotX, y: parts.torso.pivotY - (parts.torso.sh || 120) * 0.15 };
  }
  return { x: IMG_W / 2, y: IMG_H * 0.08 };
}

function ceilingHookFromAttach(attach) {
  return { x: attach.x, y: Math.min(-48, attach.y - 110) };
}

/** Extra drop past the figure bottom so the ring sits just below his feet at rest. */
const STRING_BELOW_FEET = 18;
/** How far past rest the cord can be pulled (drives limb wind-up). */
const PULL_TRAVEL = 240;
const RING_RADIUS = 20;

function restCordLength(parts) {
  const anchor = stringAnchorFromParts(parts);
  return Math.max(180, IMG_H - anchor.y + STRING_BELOW_FEET);
}

function maxCordLength(parts) {
  return restCordLength(parts) + PULL_TRAVEL;
}

function restRingPos(parts) {
  const base = stringAnchorFromParts(parts);
  return { x: base.x, y: base.y + restCordLength(parts) };
}

function groinWorldFromHang(headPt, base, hang) {
  const rad = ((hang?.hangRot || 0) * Math.PI) / 180;
  const dx = base.x - headPt.x;
  const dy = base.y - headPt.y;
  const hx = headPt.x + (hang?.hangX || 0);
  const hy = headPt.y + (hang?.hangY || 0);
  return {
    x: hx + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: hy + dx * Math.sin(rad) + dy * Math.cos(rad),
  };
}

/** Ring follows mouse but cannot go past max cord length from groin. */
function clampRingToCord(groin, target, L_max) {
  const dx = target.x - groin.x;
  const dy = target.y - groin.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-3) return { x: groin.x, y: groin.y + Math.min(L_max, 1) };
  if (dist <= L_max) return { x: target.x, y: target.y };
  const s = L_max / dist;
  return { x: groin.x + dx * s, y: groin.y + dy * s };
}

/**
 * Swinging pull-toy solve:
 * - Body hang angle follows ring direction (elastic chain from ceiling hook).
 * - Top string stretches with pull extent; limb wind-up from cord extension.
 * - Pull cord hard-stops at L_max.
 */
function solvePullChain(hook, headPt, base, target, L_rest, L_max) {
  let pull01 = 0;
  let hang = hangFromChain(hook, headPt, target, 0);
  let ring = target;
  for (let i = 0; i < 5; i += 1) {
    hang = hangFromChain(hook, headPt, ring, pull01);
    const groin = groinWorldFromHang(headPt, base, hang);
    ring = clampRingToCord(groin, target, L_max);
    const dist = Math.hypot(ring.x - groin.x, ring.y - groin.y);
    pull01 = Math.max(0, Math.min(1, (dist - L_rest) / Math.max(1, L_max - L_rest)));
  }
  hang = hangFromChain(hook, headPt, ring, pull01);
  const groin = groinWorldFromHang(headPt, base, hang);
  return { hang, ring, groin, pull01 };
}

function drawHangString(ctx, hook, attach, stretch01 = 0) {
  const s = Math.max(0, Math.min(1, stretch01));
  const midX = (hook.x + attach.x) / 2;
  const midY = (hook.y + attach.y) / 2;
  // Slack = slight curve; stretched = almost straight and thinner.
  const sag = (1 - s) * 10;
  ctx.save();
  ctx.strokeStyle = s > 0.55 ? "rgba(235, 215, 170, 0.98)" : "rgba(210, 195, 160, 0.92)";
  ctx.lineWidth = 2.2 - s * 0.7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(hook.x, hook.y);
  ctx.quadraticCurveTo(midX + sag * 0.15, midY + sag * 0.05, attach.x, attach.y);
  ctx.stroke();
  // ceiling knot / bead
  ctx.fillStyle = "#b89a62";
  ctx.beginPath();
  ctx.arc(hook.x, hook.y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#d8c08a";
  ctx.beginPath();
  ctx.arc(attach.x, attach.y, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPullString(ctx, anchor, ring, { pulling = false } = {}) {
  const midX = (anchor.x + ring.x) / 2 + (pulling ? Math.sin(performance.now() / 90) * 3 : 0);
  const midY = (anchor.y + ring.y) / 2;
  ctx.save();
  ctx.strokeStyle = "rgba(230, 210, 170, 0.95)";
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(anchor.x, anchor.y);
  ctx.quadraticCurveTo(midX, midY, ring.x, ring.y);
  ctx.stroke();
  // knot at groin
  ctx.fillStyle = "#c4a574";
  ctx.beginPath();
  ctx.arc(anchor.x, anchor.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // brass pull ring
  const grd = ctx.createRadialGradient(ring.x - 4, ring.y - 4, 2, ring.x, ring.y, RING_RADIUS);
  grd.addColorStop(0, "#ffe6a8");
  grd.addColorStop(0.55, "#d4a017");
  grd.addColorStop(1, "#8a5a00");
  ctx.strokeStyle = grd;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(ring.x, ring.y, RING_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ring.x - 2, ring.y - 2, RING_RADIUS * 0.72, -Math.PI * 0.9, -Math.PI * 0.1);
  ctx.stroke();
  ctx.restore();
}

function withHangRoot(ctx, pose, parts, drawFn) {
  const hang = headAttachFromParts(parts);
  ctx.save();
  ctx.translate(hang.x + (pose.hangX || 0), hang.y + (pose.hangY || 0));
  ctx.rotate(deg(pose.hangRot || 0));
  ctx.translate(-hang.x, -hang.y);
  ctx.translate(pose.rootX || 0, pose.rootY || 0);
  drawFn();
  ctx.restore();
}

/** Draw groin on top so the pull cord can sit behind it. */
function drawGroinOnly(ctx, img, pose, parts) {
  const groin = parts.groin;
  if (!groin) return;
  withHangRoot(ctx, pose, parts, () => {
    ctx.save();
    ctx.translate(groin.pivotX, groin.pivotY);
    ctx.rotate(deg(pose.groin || 0));
    drawPartAtPivot(ctx, img, groin);
    ctx.restore();
  });
}

function drawHierarchy(ctx, img, pose, parts, { skipGroin = false } = {}) {
  const torso = parts.torso;
  const groin = parts.groin;
  if (!torso && !groin) {
    // Nothing core defined yet — show full static figure.
    ctx.drawImage(img, 0, 0);
    return;
  }

  // Whole figure swings from the head hang point.
  withHangRoot(ctx, pose, parts, () => {
  /** parentPivot null = absolute image space; otherwise offsets from that pivot (already current origin). */
  const limbChain = (parentPivot, upperKey, lowerKey, upperAng, lowerAng) => {
    const upper = parts[upperKey];
    const lower = parts[lowerKey];
    if (!upper) return;
    ctx.save();
    if (parentPivot) {
      ctx.translate(upper.pivotX - parentPivot.x, upper.pivotY - parentPivot.y);
    } else {
      ctx.translate(upper.pivotX, upper.pivotY);
    }
    ctx.rotate(deg(upperAng));
    drawPartAtPivot(ctx, img, upper);
    if (lower) {
      ctx.save();
      ctx.translate(lower.pivotX - upper.pivotX, lower.pivotY - upper.pivotY);
      ctx.rotate(deg(lowerAng));
      drawPartAtPivot(ctx, img, lower);
      ctx.restore();
    }
    ctx.restore();
  };

  // Legs hang from groin when defined.
  if (groin) {
    ctx.save();
    ctx.translate(groin.pivotX, groin.pivotY);
    ctx.rotate(deg(pose.groin));
    limbChain(
      { x: groin.pivotX, y: groin.pivotY },
      "upperLegL",
      "lowerLegL",
      pose.upperLegL,
      pose.lowerLegL
    );
    limbChain(
      { x: groin.pivotX, y: groin.pivotY },
      "upperLegR",
      "lowerLegR",
      pose.upperLegR,
      pose.lowerLegR
    );
    if (!skipGroin) drawPartAtPivot(ctx, img, groin);

    if (torso) {
      ctx.save();
      ctx.translate(torso.pivotX - groin.pivotX, torso.pivotY - groin.pivotY);
      ctx.rotate(deg(pose.torso));
      drawPartAtPivot(ctx, img, torso);

      if (parts.head) {
        ctx.save();
        ctx.translate(parts.head.pivotX - torso.pivotX, parts.head.pivotY - torso.pivotY);
        ctx.rotate(deg(pose.head));
        drawPartAtPivot(ctx, img, parts.head);
        ctx.restore();
      }

      const armInTorso = (upperKey, lowerKey, upperAng, lowerAng) => {
        const upper = parts[upperKey];
        const lower = parts[lowerKey];
        if (!upper) return;
        ctx.save();
        ctx.translate(upper.pivotX - torso.pivotX, upper.pivotY - torso.pivotY);
        ctx.rotate(deg(upperAng));
        drawPartAtPivot(ctx, img, upper);
        if (lower) {
          ctx.save();
          ctx.translate(lower.pivotX - upper.pivotX, lower.pivotY - upper.pivotY);
          ctx.rotate(deg(lowerAng));
          drawPartAtPivot(ctx, img, lower);
          ctx.restore();
        }
        ctx.restore();
      };
      armInTorso("upperArmL", "lowerArmL", pose.upperArmL, pose.lowerArmL);
      armInTorso("upperArmR", "lowerArmR", pose.upperArmR, pose.lowerArmR);
      ctx.restore(); // torso
    }
    ctx.restore(); // groin
  } else {
    limbChain(null, "upperLegL", "lowerLegL", pose.upperLegL, pose.lowerLegL);
    limbChain(null, "upperLegR", "lowerLegR", pose.upperLegR, pose.lowerLegR);

    if (torso) {
      ctx.save();
      ctx.translate(torso.pivotX, torso.pivotY);
      ctx.rotate(deg(pose.torso));
      drawPartAtPivot(ctx, img, torso);

      if (parts.head) {
        ctx.save();
        ctx.translate(parts.head.pivotX - torso.pivotX, parts.head.pivotY - torso.pivotY);
        ctx.rotate(deg(pose.head));
        drawPartAtPivot(ctx, img, parts.head);
        ctx.restore();
      }

      const armInTorso = (upperKey, lowerKey, upperAng, lowerAng) => {
        const upper = parts[upperKey];
        const lower = parts[lowerKey];
        if (!upper) return;
        ctx.save();
        ctx.translate(upper.pivotX - torso.pivotX, upper.pivotY - torso.pivotY);
        ctx.rotate(deg(upperAng));
        drawPartAtPivot(ctx, img, upper);
        if (lower) {
          ctx.save();
          ctx.translate(lower.pivotX - upper.pivotX, lower.pivotY - upper.pivotY);
          ctx.rotate(deg(lowerAng));
          drawPartAtPivot(ctx, img, lower);
          ctx.restore();
        }
        ctx.restore();
      };
      armInTorso("upperArmL", "lowerArmL", pose.upperArmL, pose.lowerArmL);
      armInTorso("upperArmR", "lowerArmR", pose.upperArmR, pose.lowerArmR);
      ctx.restore(); // torso
    }
  }
  }); // hang root
}

function fitImage(viewW, viewH, view = { zoom: 1, panX: 0, panY: 0 }) {
  const baseScale = Math.min(viewW / IMG_W, viewH / IMG_H);
  const zoom = Math.min(12, Math.max(1, view.zoom || 1));
  const scale = baseScale * zoom;
  const drawW = IMG_W * scale;
  const drawH = IMG_H * scale;
  const ox = (viewW - drawW) / 2 + (view.panX || 0);
  const oy = (viewH - drawH) / 2 + (view.panY || 0);
  return { scale, ox, oy, drawW, drawH, baseScale, zoom };
}

/** Play view: smaller figure, room above for head hang string + below for pull ring. */
function fitPlayView(viewW, viewH) {
  const baseScale = Math.min(viewW / IMG_W, viewH / IMG_H);
  const scale = baseScale * 0.58;
  const drawW = IMG_W * scale;
  const drawH = IMG_H * scale;
  const ox = (viewW - drawW) / 2;
  const oy = Math.max(36, viewH * 0.07);
  return { scale, ox, oy, drawW, drawH, baseScale, zoom: 1 };
}

const WRAP_GREEN = "#0d5c3d";
const WRAP_GREEN_DEEP = "#084a30";
const WRAP_RED = "#b01030";
const WRAP_GOLD = "#d4a017";
const BOX_WHITE = "#f4f1ea";
const BOX_WHITE_SIDE = "#e4dfd4";
const BOX_EDGE = "#c8c0b0";
const LID_DRAG = 240;
const PAPER_PAD = { x: -36, y: -48, w: IMG_W + 72, h: IMG_H + 96 };
const PAPER_REVEAL_AT = 0.94; // fraction that must be peeled before the box phase

function giftBoxBounds() {
  return { x: -28, y: -40, w: IMG_W + 56, h: IMG_H + 80 };
}

/** Lid covers the whole face; hinge is the left long edge. */
function lidHitBounds() {
  const b = giftBoxBounds();
  return { x: b.x, y: b.y, w: b.w, h: b.h };
}

/** Paint full Christmas paper into an offscreen canvas (image-space coords). */
function paintChristmasPaper(pctx, w, h) {
  const x = 0;
  const y = 0;
  pctx.fillStyle = WRAP_GREEN;
  pctx.fillRect(x, y, w, h);

  pctx.save();
  pctx.strokeStyle = WRAP_RED;
  pctx.lineWidth = 22;
  pctx.globalAlpha = 0.92;
  for (let i = -h; i < w + h; i += 56) {
    pctx.beginPath();
    pctx.moveTo(x + i, y);
    pctx.lineTo(x + i + h, y + h);
    pctx.stroke();
  }
  pctx.globalAlpha = 1;
  pctx.restore();

  pctx.fillStyle = WRAP_GOLD;
  for (let i = 0; i < 48; i += 1) {
    const sx = x + 24 + ((i * 97) % (w - 40));
    const sy = y + 30 + ((i * 53) % (h - 50));
    const r = 1.6 + (i % 3);
    pctx.globalAlpha = 0.55 + (i % 4) * 0.1;
    pctx.beginPath();
    pctx.arc(sx, sy, r, 0, Math.PI * 2);
    pctx.fill();
    if (i % 5 === 0) {
      pctx.strokeStyle = "rgba(255,245,200,0.7)";
      pctx.lineWidth = 1.2;
      pctx.beginPath();
      pctx.moveTo(sx - 5, sy);
      pctx.lineTo(sx + 5, sy);
      pctx.moveTo(sx, sy - 5);
      pctx.lineTo(sx, sy + 5);
      pctx.stroke();
    }
  }
  pctx.globalAlpha = 1;

  const cx = x + w * 0.5;
  const cy = y + h * 0.38;
  pctx.fillStyle = WRAP_RED;
  pctx.fillRect(cx - 18, y, 36, h);
  pctx.fillRect(x, cy - 18, w, 36);
  pctx.fillStyle = WRAP_GOLD;
  pctx.fillRect(cx - 6, y, 12, h);
  pctx.fillRect(x, cy - 6, w, 12);

  pctx.save();
  pctx.translate(cx, cy);
  pctx.fillStyle = WRAP_RED;
  pctx.beginPath();
  pctx.ellipse(-34, -8, 36, 22, -0.35, 0, Math.PI * 2);
  pctx.ellipse(34, -8, 36, 22, 0.35, 0, Math.PI * 2);
  pctx.fill();
  pctx.fillStyle = WRAP_GOLD;
  pctx.beginPath();
  pctx.arc(0, 0, 14, 0, Math.PI * 2);
  pctx.fill();
  pctx.fillStyle = WRAP_RED;
  pctx.beginPath();
  pctx.moveTo(-8, 10);
  pctx.lineTo(-22, 48);
  pctx.lineTo(-2, 18);
  pctx.closePath();
  pctx.moveTo(8, 10);
  pctx.lineTo(22, 48);
  pctx.lineTo(2, 18);
  pctx.closePath();
  pctx.fill();
  pctx.restore();

  pctx.save();
  pctx.translate(x + w * 0.72, y + h * 0.22);
  pctx.rotate(0.18);
  pctx.fillStyle = "#f7efe0";
  pctx.strokeStyle = WRAP_GOLD;
  pctx.lineWidth = 3;
  pctx.beginPath();
  pctx.moveTo(-62, -28);
  pctx.lineTo(62, -28);
  pctx.quadraticCurveTo(70, -28, 70, -20);
  pctx.lineTo(70, 20);
  pctx.quadraticCurveTo(70, 28, 62, 28);
  pctx.lineTo(-62, 28);
  pctx.quadraticCurveTo(-70, 28, -70, 20);
  pctx.lineTo(-70, -20);
  pctx.quadraticCurveTo(-70, -28, -62, -28);
  pctx.closePath();
  pctx.fill();
  pctx.stroke();
  pctx.fillStyle = WRAP_RED;
  pctx.font = "600 18px Georgia, serif";
  pctx.textAlign = "center";
  pctx.textBaseline = "middle";
  pctx.fillText("Merry Christmas", 0, -4);
  pctx.fillStyle = WRAP_GREEN_DEEP;
  pctx.font = "14px Georgia, serif";
  pctx.fillText("The Little Lad", 0, 16);
  pctx.restore();
}

function ensurePaperLayer(gift) {
  if (gift.paperCanvas) return gift.paperCanvas;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(PAPER_PAD.w);
  canvas.height = Math.ceil(PAPER_PAD.h);
  const pctx = canvas.getContext("2d");
  paintChristmasPaper(pctx, canvas.width, canvas.height);
  gift.paperCanvas = canvas;
  gift.peeledApprox = 0;
  gift.totalArea = canvas.width * canvas.height;
  return canvas;
}

/** Random peel radius — big chunks with wide size variation. */
function randomPeelRadius() {
  // Mix of medium, large, and occasional huge scraps
  const roll = Math.random();
  if (roll < 0.15) return 55 + Math.random() * 35; // smaller scrap
  if (roll < 0.55) return 90 + Math.random() * 50; // large
  if (roll < 0.85) return 130 + Math.random() * 60; // bigger
  return 170 + Math.random() * 80; // huge tear
}

/** Stamp an irregular peeled chunk at image-space (ix, iy). */
function peelPaperChunk(gift, ix, iy, radius = null) {
  const r0 = radius ?? randomPeelRadius();
  const canvas = ensurePaperLayer(gift);
  const pctx = canvas.getContext("2d");
  const lx = ix - PAPER_PAD.x;
  const ly = iy - PAPER_PAD.y;
  const lobes = 6 + Math.floor(Math.random() * 5);
  const rot = Math.random() * Math.PI * 2;
  // Stretch the blob so chunks aren't all round
  const stretchX = 0.75 + Math.random() * 0.7;
  const stretchY = 0.75 + Math.random() * 0.7;

  pctx.save();
  pctx.globalCompositeOperation = "destination-out";
  pctx.beginPath();
  for (let i = 0; i <= lobes; i += 1) {
    const a = rot + (i / lobes) * Math.PI * 2;
    const jagged = r0 * (0.45 + Math.random() * 0.7);
    const px = lx + Math.cos(a) * jagged * stretchX;
    const py = ly + Math.sin(a) * jagged * stretchY;
    if (i === 0) pctx.moveTo(px, py);
    else pctx.lineTo(px, py);
  }
  pctx.closePath();
  pctx.fill();

  // Extra scrap tears around the chunk — random count and size
  const scraps = 2 + Math.floor(Math.random() * 5);
  for (let k = 0; k < scraps; k += 1) {
    const ang = Math.random() * Math.PI * 2;
    const dist = r0 * (0.35 + Math.random() * 0.95);
    const rr = r0 * (0.15 + Math.random() * 0.45);
    pctx.beginPath();
    pctx.arc(lx + Math.cos(ang) * dist, ly + Math.sin(ang) * dist, rr, 0, Math.PI * 2);
    pctx.fill();
  }
  pctx.restore();

  const stampArea = Math.PI * r0 * r0 * 1.15;
  gift.peeledApprox = Math.min(gift.totalArea, (gift.peeledApprox || 0) + stampArea * 0.55);
}

function peelPaperStroke(gift, from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  // Fewer stamps along the stroke so each chunk stays big and distinct
  const steps = Math.max(1, Math.ceil(len / 70));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = from.x + dx * t + (Math.random() - 0.5) * 40;
    const y = from.y + dy * t + (Math.random() - 0.5) * 40;
    peelPaperChunk(gift, x, y, randomPeelRadius());
  }
}

/** Sample remaining opaque paper (0 = gone, 1 = fully covered). */
function paperRemainingFraction(gift) {
  const canvas = ensurePaperLayer(gift);
  const pctx = canvas.getContext("2d", { willReadFrequently: true });
  const { width, height } = canvas;
  const data = pctx.getImageData(0, 0, width, height).data;
  let opaque = 0;
  let samples = 0;
  // Stride sample for speed.
  for (let i = 3; i < data.length; i += 4 * 12) {
    samples += 1;
    if (data[i] > 24) opaque += 1;
  }
  return samples ? opaque / samples : 1;
}

function drawChristmasWrap(ctx, gift) {
  const canvas = ensurePaperLayer(gift);
  if (paperRemainingFraction(gift) < 0.02) return;
  ctx.drawImage(canvas, PAPER_PAD.x, PAPER_PAD.y);
}

/**
 * White gift box. Lid hinges on the left long edge and tilts open to the left in 3D.
 * fall: optional motion offsets. parts: which pieces to draw.
 */
function drawWhiteGiftBox(ctx, lidOpen, fall = null, parts = { body: true, lid: true }) {
  const b = giftBoxBounds();
  const open = Math.max(0, Math.min(1, lidOpen));
  const alpha = fall?.alpha ?? 1;

  ctx.save();
  ctx.globalAlpha = alpha;

  if (parts.body) {
    const bx = (fall?.bodyX || 0) + b.x;
    const by = (fall?.bodyY || 0) + b.y;
    const brot = fall?.bodyRot || 0;
    const depth = Math.min(70, b.w * 0.14); // apparent inner wall depth

    ctx.save();
    ctx.translate(bx + b.w / 2, by + b.h / 2);
    ctx.rotate(brot);
    ctx.translate(-(bx + b.w / 2), -(by + b.h / 2));

    // Outer carton shell
    ctx.fillStyle = BOX_WHITE;
    ctx.strokeStyle = BOX_EDGE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(bx, by, b.w, b.h);
    ctx.fill();
    ctx.stroke();

    // —— Interior cavity (shaded for depth) ——
    const ix = bx + 8;
    const iy = by + 8;
    const iw = b.w - 16;
    const ih = b.h - 16;

    // Deep back wall
    const backGrad = ctx.createLinearGradient(ix, iy, ix, iy + ih);
    backGrad.addColorStop(0, "#d8d0c4");
    backGrad.addColorStop(0.45, "#c9c0b2");
    backGrad.addColorStop(1, "#b7ad9e");
    ctx.fillStyle = backGrad;
    ctx.fillRect(ix + depth, iy + depth * 0.55, iw - depth * 2, ih - depth * 1.15);

    // Left inner wall (trapezoid → darker toward back)
    const leftWall = ctx.createLinearGradient(ix, 0, ix + depth, 0);
    leftWall.addColorStop(0, "#ebe4d8");
    leftWall.addColorStop(0.55, "#cfc6b8");
    leftWall.addColorStop(1, "#a89f90");
    ctx.fillStyle = leftWall;
    ctx.beginPath();
    ctx.moveTo(ix, iy);
    ctx.lineTo(ix + depth, iy + depth * 0.55);
    ctx.lineTo(ix + depth, iy + ih - depth * 0.6);
    ctx.lineTo(ix, iy + ih);
    ctx.closePath();
    ctx.fill();

    // Right inner wall
    const rightWall = ctx.createLinearGradient(ix + iw, 0, ix + iw - depth, 0);
    rightWall.addColorStop(0, "#e7e0d4");
    rightWall.addColorStop(0.55, "#c8bfb0");
    rightWall.addColorStop(1, "#9f9587");
    ctx.fillStyle = rightWall;
    ctx.beginPath();
    ctx.moveTo(ix + iw, iy);
    ctx.lineTo(ix + iw - depth, iy + depth * 0.55);
    ctx.lineTo(ix + iw - depth, iy + ih - depth * 0.6);
    ctx.lineTo(ix + iw, iy + ih);
    ctx.closePath();
    ctx.fill();

    // Top inner lip / ceiling strip
    const topWall = ctx.createLinearGradient(0, iy, 0, iy + depth * 0.55);
    topWall.addColorStop(0, "#f0ebe3");
    topWall.addColorStop(1, "#bdb3a5");
    ctx.fillStyle = topWall;
    ctx.beginPath();
    ctx.moveTo(ix, iy);
    ctx.lineTo(ix + iw, iy);
    ctx.lineTo(ix + iw - depth, iy + depth * 0.55);
    ctx.lineTo(ix + depth, iy + depth * 0.55);
    ctx.closePath();
    ctx.fill();

    // Floor — darkest, with falloff from front lip to back corner
    const floorGrad = ctx.createLinearGradient(0, iy + ih - depth * 0.6, 0, iy + ih);
    floorGrad.addColorStop(0, "#8f867a");
    floorGrad.addColorStop(0.4, "#a79d8f");
    floorGrad.addColorStop(1, "#d2c9bb");
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.moveTo(ix + depth, iy + ih - depth * 0.6);
    ctx.lineTo(ix + iw - depth, iy + ih - depth * 0.6);
    ctx.lineTo(ix + iw, iy + ih);
    ctx.lineTo(ix, iy + ih);
    ctx.closePath();
    ctx.fill();

    // Corner ambient occlusion
    const ao = ctx.createRadialGradient(
      ix + iw * 0.5,
      iy + ih * 0.42,
      iw * 0.08,
      ix + iw * 0.5,
      iy + ih * 0.5,
      iw * 0.62
    );
    ao.addColorStop(0, "rgba(0,0,0,0)");
    ao.addColorStop(0.65, "rgba(0,0,0,0.05)");
    ao.addColorStop(1, "rgba(0,0,0,0.22)");
    ctx.fillStyle = ao;
    ctx.fillRect(ix + depth, iy + depth * 0.55, iw - depth * 2, ih - depth * 1.15);

    // Soft shadow pooled on the floor
    const floorShadow = ctx.createRadialGradient(
      ix + iw * 0.5,
      iy + ih - depth * 0.15,
      8,
      ix + iw * 0.5,
      iy + ih - depth * 0.1,
      iw * 0.42
    );
    floorShadow.addColorStop(0, "rgba(40,30,20,0.28)");
    floorShadow.addColorStop(1, "rgba(40,30,20,0)");
    ctx.fillStyle = floorShadow;
    ctx.beginPath();
    ctx.ellipse(ix + iw * 0.5, iy + ih - depth * 0.2, iw * 0.38, depth * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner rim highlight
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 2;
    ctx.strokeRect(ix + 1, iy + 1, iw - 2, ih - 2);
    ctx.strokeStyle = "rgba(120,110,95,0.55)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ix + depth, iy + depth * 0.55, iw - depth * 2, ih - depth * 1.15);

    // Outer side lips
    ctx.fillStyle = "rgba(0,0,0,0.04)";
    ctx.fillRect(bx, by, 10, b.h);
    ctx.fillRect(bx + b.w - 10, by, 10, b.h);
    ctx.restore();
  }

  if (parts.lid) {
    // Hinge on left long edge; free edge swings out to the left (cos: +w → −w).
    const theta = open * (Math.PI * 0.95);
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const foreshort = Math.max(0.04, Math.abs(c));
    const lx = fall?.lidX || 0;
    const ly = fall?.lidY || 0;
    const und = c < 0; // past edge-on — underside facing camera

    const hingeX = b.x + lx;
    const y0 = b.y + ly;
    const y1 = b.y + b.h + ly;
    const freeX = hingeX + b.w * c;
    const persp = s * 28; // free edge shortens vertically for depth

    ctx.save();
    if (fall?.lidSpin) {
      ctx.translate((hingeX + freeX) / 2, (y0 + y1) / 2);
      ctx.rotate(fall.lidSpin);
      ctx.translate(-(hingeX + freeX) / 2, -(y0 + y1) / 2);
    }

    ctx.beginPath();
    ctx.moveTo(hingeX, y0);
    ctx.lineTo(freeX, y0 + persp);
    ctx.lineTo(freeX, y1 - persp);
    ctx.lineTo(hingeX, y1);
    ctx.closePath();
    ctx.fillStyle = und ? BOX_WHITE_SIDE : BOX_WHITE;
    ctx.strokeStyle = BOX_EDGE;
    ctx.lineWidth = 3;
    ctx.fill();
    ctx.stroke();

    const faceGrad = ctx.createLinearGradient(hingeX, 0, freeX, 0);
    if (und) {
      faceGrad.addColorStop(0, "rgba(0,0,0,0.14)");
      faceGrad.addColorStop(1, "rgba(255,255,255,0.06)");
    } else {
      faceGrad.addColorStop(0, "rgba(0,0,0,0.1)");
      faceGrad.addColorStop(0.4, "rgba(255,255,255,0.38)");
      faceGrad.addColorStop(1, "rgba(255,255,255,0.04)");
    }
    ctx.fillStyle = faceGrad;
    ctx.fill();

    // Hinge seam on the left long edge
    ctx.strokeStyle = "rgba(160,150,135,0.9)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(hingeX, y0 + 6);
    ctx.lineTo(hingeX, y1 - 6);
    ctx.stroke();

    // Gold clasp on the free long edge
    const claspX = freeX;
    const claspY = (y0 + y1) / 2;
    const claspW = Math.max(3, 11 * foreshort);
    const claspH = 36 * (1 - s * 0.2);
    ctx.fillStyle = WRAP_GOLD;
    ctx.fillRect(claspX - claspW / 2, claspY - claspH / 2, claspW, claspH);
    ctx.fillStyle = "#8a5a00";
    ctx.beginPath();
    ctx.arc(claspX, claspY, Math.max(1.5, 3.2 * foreshort), 0, Math.PI * 2);
    ctx.fill();

    // "open here" cue near the clasp while the lid is still mostly shut
    if (open < 0.35 && foreshort > 0.35) {
      const labelX = claspX - Math.max(28, 36 * foreshort);
      ctx.save();
      ctx.translate(labelX, claspY);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = "rgba(120, 70, 20, 0.92)";
      ctx.font = `italic ${Math.max(11, 15 * foreshort)}px Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("open here", 0, 0);
      ctx.restore();
    }

    // Thickness wedge along top/bottom when open
    if (s > 0.08) {
      const thick = 12 * s;
      ctx.fillStyle = BOX_WHITE_SIDE;
      ctx.beginPath();
      ctx.moveTo(hingeX, y0);
      ctx.lineTo(freeX, y0 + persp);
      ctx.lineTo(freeX, y0 + persp + thick);
      ctx.lineTo(hingeX, y0 + thick * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(hingeX, y1);
      ctx.lineTo(freeX, y1 - persp);
      ctx.lineTo(freeX, y1 - persp - thick);
      ctx.lineTo(hingeX, y1 - thick * 0.3);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  ctx.restore();
}

/** Free edge X of the left-hinged lid (moves from right → left as it opens). */
function lidFreeEdgeX(lidOpen) {
  const b = giftBoxBounds();
  const theta = Math.max(0, Math.min(1, lidOpen)) * (Math.PI * 0.95);
  return b.x + b.w * Math.cos(theta);
}

function drawPolygonPath(ctx, points, closed) {
  if (!points.length) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  if (closed) ctx.closePath();
}

/** Cyan crosshair so pivots read clearly against pink polygons. */
function drawPivotMarker(ctx, x, y, scale, { active = false } = {}) {
  const r = (active ? 9 : 7) / scale;
  const arm = (active ? 14 : 11) / scale;
  const lw = (active ? 2.4 : 1.8) / scale;
  ctx.save();
  ctx.strokeStyle = PIVOT;
  ctx.fillStyle = PIVOT;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(x - arm, y);
  ctx.lineTo(x + arm, y);
  ctx.moveTo(x, y - arm);
  ctx.lineTo(x, y + arm);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#041018";
  ctx.lineWidth = 1 / scale;
  ctx.stroke();
  ctx.restore();
}

/** @param {{ toyOnly?: boolean }} props - toyOnly skips gift wrap/messages and starts on the dancing toy. */
export default function LittleLad({ toyOnly = false } = {}) {
  const canvasRef = useRef(null);
  const imgRef = useRef(null);
  const rafRef = useRef(0);
  const fitRef = useRef({ scale: 1, ox: 0, oy: 0, baseScale: 1, zoom: 1 });
  const viewRef = useRef({ zoom: 1, panX: 0, panY: 0 });
  const panDragRef = useRef(null);
  const pivotDragRef = useRef(null);
  const sectionsRef = useRef(null);
  const draftRef = useRef([]);
  const activeRef = useRef("head");
  const modeRef = useRef("dance"); // dance | edit
  const pointerRef = useRef(null);
  const [, setViewTick] = useState(0);

  const [ready, setReady] = useState(false);
  const [pulling, setPulling] = useState(false);
  /** paper → box → falling → open */
  const [giftPhase, setGiftPhase] = useState(() => (toyOnly ? "open" : "paper"));
  const [isAdmin, setIsAdmin] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [sendUsers, setSendUsers] = useState([]);
  const [sendLoading, setSendLoading] = useState(false);
  const [sendError, setSendError] = useState("");
  const [sendNote, setSendNote] = useState("");
  const [sendingToId, setSendingToId] = useState(null);
  const saved0 = useMemo(() => readSavedState(), []);
  const [editMode] = useState(false);
  const [activeSection, setActiveSection] = useState(saved0.activeSection);
  const [sections, setSections] = useState(saved0.sections);
  const [draft, setDraft] = useState(saved0.draft);
  const [saveNote, setSaveNote] = useState("");
  const dancingRef = useRef(false);
  const t0Ref = useRef(performance.now());
  const playModeRef = useRef(toyOnly ? "dance" : "pull");
  const toyOnlyRef = useRef(toyOnly);
  const giftPhaseRef = useRef(toyOnly ? "open" : "paper");
  toyOnlyRef.current = toyOnly;
  const giftRef = useRef({
    lidOpen: 0,
    paperDragging: false,
    lidDragging: false,
    lastX: 0,
    lastY: 0,
    lastImg: null,
    fallT0: 0,
    paperCanvas: null,
    peeledApprox: 0,
    totalArea: 0,
  });
  const pullRef = useRef({
    dragging: false,
    engaged: false,
    amount: 0,
    ringX: null,
    ringY: null,
    grabX: 0,
    grabY: 0,
  });
  const settleRef = useRef({
    active: false,
    t0: 0,
    intensity: 0,
    releaseAngle: 0,
    releaseStretch: 0,
  });
  const ringHitRef = useRef({ x: 0, y: 0, r: RING_RADIUS });
  const skipClearDraftOnceRef = useRef(Boolean(saved0.draft?.length));

  useEffect(() => {
    giftPhaseRef.current = giftPhase;
  }, [giftPhase]);

  useEffect(() => {
    if (toyOnly) return undefined;
    let cancelled = false;
    isUserAdmin()
      .then((admin) => {
        if (!cancelled) setIsAdmin(Boolean(admin));
      })
      .catch(() => {
        if (!cancelled) setIsAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, [toyOnly]);

  useEffect(() => {
    dancingRef.current = pulling && !editMode && giftPhase === "open";
    if (pulling) {
      t0Ref.current = performance.now();
      settleRef.current.active = false;
    }
  }, [pulling, editMode, giftPhase]);
  useEffect(() => {
    sectionsRef.current = sections;
  }, [sections]);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  useEffect(() => {
    activeRef.current = activeSection;
    // Don't wipe a restored in-progress draft on first mount.
    if (skipClearDraftOnceRef.current) {
      skipClearDraftOnceRef.current = false;
      return;
    }
    setDraft([]);
  }, [activeSection]);
  useEffect(() => {
    modeRef.current = editMode ? "edit" : "dance";
  }, [editMode]);

  // Persist sections + draft whenever they change.
  useEffect(() => {
    writeSavedState({ sections, draft, activeSection });
    setSaveNote("Saved");
    const t = window.setTimeout(() => setSaveNote(""), 900);
    return () => window.clearTimeout(t);
  }, [sections, draft, activeSection]);

  const parts = useMemo(() => {
    const out = {};
    for (const def of SECTION_DEFS) {
      const part = partFromSection(sections[def.id]);
      if (part) out[def.id] = part;
    }
    return out;
  }, [sections]);
  const partsRef = useRef(parts);
  useEffect(() => {
    partsRef.current = parts;
  }, [parts]);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setReady(true);
    };
    img.src = figureUrl;
  }, []);

  const eventToImage = useCallback((e) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const { scale, ox, oy } = fitRef.current;
    if (scale <= 0) return null;
    return {
      x: (x - ox) / scale,
      y: (y - oy) / scale,
    };
  }, []);

  const closeDraft = useCallback(() => {
    setDraft((pts) => {
      if (pts.length < 3) return pts;
      const closedPts = pts.slice();
      setSections((prev) => ({
        ...prev,
        [activeRef.current]: {
          points: closedPts,
          pivot: centroid(closedPts),
          closed: true,
        },
      }));
      return [];
    });
  }, []);

  const resetView = useCallback(() => {
    viewRef.current = { zoom: 1, panX: 0, panY: 0 };
    setViewTick((n) => n + 1);
  }, []);

  const movePivot = useCallback((sectionId, x, y) => {
    setSections((prev) => {
      const sec = prev[sectionId];
      if (!sec?.closed) return prev;
      return {
        ...prev,
        [sectionId]: {
          ...sec,
          pivot: { x, y },
        },
      };
    });
  }, []);

  const onCanvasPointerDown = useCallback(
    (e) => {
      e.preventDefault();

      if (!editMode) {
        if (e.button !== 0) return;
        const phase = giftPhaseRef.current;

        // Peel wrapping paper in chunks wherever you drag.
        if (phase === "paper") {
          const p = eventToImage(e);
          giftRef.current.paperDragging = true;
          giftRef.current.lastX = e.clientX;
          giftRef.current.lastY = e.clientY;
          if (p) {
            giftRef.current.lastImg = p;
            peelPaperChunk(giftRef.current, p.x, p.y);
            if (paperRemainingFraction(giftRef.current) <= 1 - PAPER_REVEAL_AT) {
              giftRef.current.paperDragging = false;
              giftPhaseRef.current = "box";
              setGiftPhase("box");
            }
          }
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* ignore */
          }
          return;
        }

        // Open the white box lid.
        if (phase === "box") {
          const p = eventToImage(e);
          if (!p) return;
          const lid = lidHitBounds();
          const pad = 24;
          if (
            p.x >= lid.x - pad &&
            p.x <= lid.x + lid.w + pad &&
            p.y >= lid.y - pad &&
            p.y <= lid.y + lid.h + pad + 30
          ) {
            giftRef.current.lidDragging = true;
            giftRef.current.lastX = e.clientX;
            giftRef.current.lastY = e.clientY;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* ignore */
            }
          }
          return;
        }

        if (phase !== "open") return;

        // Toy-only: no ring — hold to dance (free animation, no cord).
        if (toyOnlyRef.current) {
          pullRef.current.dragging = true;
          pullRef.current.engaged = true;
          setPulling(true);
          t0Ref.current = performance.now();
          settleRef.current.active = false;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* ignore */
          }
          return;
        }

        // Ring-pull mode: grab the pull ring.
        if (playModeRef.current !== "pull") return;
        const p = eventToImage(e);
        if (!p) return;
        const ring = ringHitRef.current;
        if (dist(p, ring) <= ring.r + 10) {
          // Grab only — stay idle until the pointer actually pulls.
          pullRef.current.dragging = true;
          pullRef.current.engaged = false;
          pullRef.current.grabX = p.x;
          pullRef.current.grabY = p.y;
          pullRef.current.amount = 0;
          // Keep ring at its current hang position (do not jump to click point).
          pullRef.current.ringX = ring.x;
          pullRef.current.ringY = ring.y;
          setPulling(true);
          t0Ref.current = performance.now();
          settleRef.current.active = false;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* ignore */
          }
        }
        return;
      }

      // Middle mouse (or Alt + left) pans when zoomed.
      if (e.button === 1 || (e.button === 0 && e.altKey)) {
        panDragRef.current = {
          x: e.clientX,
          y: e.clientY,
          panX: viewRef.current.panX,
          panY: viewRef.current.panY,
        };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        return;
      }
      if (e.button !== 0) return;

      const p = eventToImage(e);
      if (!p) return;
      if (p.x < -20 || p.y < -20 || p.x > IMG_W + 20 || p.y > IMG_H + 20) return;

      // Prefer dragging the active section's pivot; otherwise any nearby pivot.
      const hitR = 14 / Math.max(fitRef.current.scale, 0.001);
      const secs = sectionsRef.current || {};
      const candidates = [
        activeRef.current,
        ...SECTION_DEFS.map((d) => d.id).filter((id) => id !== activeRef.current),
      ];
      for (const id of candidates) {
        const sec = secs[id];
        if (!sec?.closed || !sec.pivot) continue;
        if (dist(sec.pivot, p) <= hitR) {
          pivotDragRef.current = { id };
          setActiveSection(id);
          movePivot(id, p.x, p.y);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            /* ignore */
          }
          return;
        }
      }

      // Close threshold stays ~12 screen pixels regardless of zoom.
      const closeThresh = 12 / Math.max(fitRef.current.scale, 0.001);
      setDraft((pts) => {
        if (pts.length >= 3 && dist(pts[0], p) <= closeThresh) {
          const closedPts = pts.slice();
          setSections((prev) => ({
            ...prev,
            [activeRef.current]: {
              points: closedPts,
              pivot: centroid(closedPts),
              closed: true,
            },
          }));
          return [];
        }
        return [...pts, p];
      });
    },
    [editMode, eventToImage, movePivot]
  );

  useEffect(() => {
    if (!ready) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const loop = (now) => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      const glow = ctx.createRadialGradient(w * 0.5, h * 0.78, 20, w * 0.5, h * 0.78, w * 0.42);
      glow.addColorStop(0, "rgba(220, 160, 70, 0.22)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const img = imgRef.current;
      if (img) {
        const editing = modeRef.current !== "dance";
        const fit = editing ? fitImage(w, h, viewRef.current) : fitPlayView(w, h);
        fitRef.current = fit;
        ctx.save();
        ctx.translate(fit.ox, fit.oy);
        ctx.scale(fit.scale, fit.scale);

        if (editing) {
          ctx.drawImage(img, 0, 0, IMG_W, IMG_H);
          const secs = sectionsRef.current || {};
          const active = activeRef.current;
          for (const def of SECTION_DEFS) {
            const sec = secs[def.id];
            if (!sec?.closed || sec.points.length < 3) continue;
            drawPolygonPath(ctx, sec.points, true);
            ctx.fillStyle = def.id === active ? PINK_FILL : PINK_DIM;
            ctx.strokeStyle = PINK;
            ctx.lineWidth = (def.id === active ? 2.5 : 1.5) / fit.scale;
            ctx.fill();
            ctx.stroke();
            if (sec.pivot) {
              drawPivotMarker(ctx, sec.pivot.x, sec.pivot.y, fit.scale, {
                active: def.id === active,
              });
            }
          }

          const draftPts = draftRef.current || [];
          if (draftPts.length) {
            drawPolygonPath(ctx, draftPts, false);
            ctx.strokeStyle = PINK;
            ctx.lineWidth = 2.2 / fit.scale;
            ctx.setLineDash([8 / fit.scale, 6 / fit.scale]);
            ctx.stroke();
            ctx.setLineDash([]);
            const ptr = pointerRef.current;
            if (ptr) {
              ctx.beginPath();
              ctx.moveTo(draftPts[draftPts.length - 1].x, draftPts[draftPts.length - 1].y);
              ctx.lineTo(ptr.x, ptr.y);
              ctx.strokeStyle = "rgba(255,79,163,0.65)";
              ctx.stroke();
            }
            for (const pt of draftPts) {
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, 4.5 / fit.scale, 0, Math.PI * 2);
              ctx.fillStyle = PINK;
              ctx.fill();
              ctx.strokeStyle = "#fff";
              ctx.lineWidth = 1 / fit.scale;
              ctx.stroke();
            }
            if (draftPts.length >= 3) {
              ctx.beginPath();
              ctx.arc(draftPts[0].x, draftPts[0].y, 8 / fit.scale, 0, Math.PI * 2);
              ctx.strokeStyle = PINK;
              ctx.lineWidth = 2 / fit.scale;
              ctx.stroke();
            }
          }
        } else {
          const built = partsRef.current;
          const pull = pullRef.current;
          const settle = settleRef.current;
          const gift = giftRef.current;
          const phase = giftPhaseRef.current;
          const playable = phase === "open";
          const headPt = headAttachFromParts(built);
          const hook = ceilingHookFromAttach(headPt);
          const base = stringAnchorFromParts(built);
          const L_rest = restCordLength(built);
          const L_max = maxCordLength(built);
          const restRing = restRingPos(built);
          if (pull.ringX == null || pull.ringY == null) {
            pull.ringX = restRing.x;
            pull.ringY = restRing.y;
          }

          let ring = restRing;
          let pose = restPose();
          let isPulling = false;
          let groinAnchor = base;

          // Advance box fall animation.
          let fall = null;
          if (phase === "falling") {
            const ft = (now - gift.fallT0) / 1000;
            const g = 0.5 * 2400 * ft * ft;
            fall = {
              bodyX: ft * 40,
              bodyY: g,
              bodyRot: ft * 0.55,
              lidX: -ft * 90,
              lidY: g * 0.85 - ft * 120,
              lidSpin: -ft * 1.4,
              alpha: Math.max(0, 1 - ft / 1.15),
            };
            if ((ft >= 1.2 || fall.alpha <= 0.02) && giftPhaseRef.current === "falling") {
              giftPhaseRef.current = "open";
              setGiftPhase("open");
              t0Ref.current = performance.now();
            }
          }

          if (!playable) {
            pose = restPose();
          } else if (toyOnlyRef.current) {
            // No string / ring — free dance while held, rest when released.
            ring = restRing;
            groinAnchor = base;
            if (pull.dragging && pull.engaged) {
              isPulling = true;
              const dance = freeDancePose((now - t0Ref.current) / 1000);
              // Stand on the ground — drop hang-from-ceiling offsets.
              pose = { ...dance, hangX: 0, hangY: 0, hangRot: 0, stretch01: 0 };
            } else {
              pose = restPose();
            }
          } else if (pull.dragging) {
            if (!pull.engaged) {
              // Clicked/held but not pulled yet — stay fully neutral.
              ring = restRing;
              groinAnchor = base;
              pull.amount = 0;
              pose = restPose();
            } else {
              // Mouse aims the ring; cord stops at L_max. Limb wind = extension past rest.
              // Hang angle = pull direction (toy swings); gravity returns it on release.
              const target = { x: pull.ringX, y: pull.ringY };
              const solved = solvePullChain(hook, headPt, base, target, L_rest, L_max);
              ring = solved.ring;
              groinAnchor = solved.groin;
              pull.amount = solved.pull01;
              pull.lastRingX = ring.x;
              pull.lastRingY = ring.y;
              pull.lastHangRot = solved.hang.hangRot || 0;
              pull.lastStretch = solved.hang.stretch01 || 0;
              isPulling = solved.pull01 > 0.03;
              pose =
                solved.pull01 > 0.02 || Math.abs(solved.hang.hangRot) > 1.5
                  ? tensionPose((now - t0Ref.current) / 1000, solved.pull01, solved.hang)
                  : restPose();
            }
          } else if (settle.active) {
            const st = (now - settle.t0) / 1000;
            if (settleStillGoing(st, settle.releaseAngle)) {
              // Pendulum gravity: over-rotate past center, oscillate until upright.
              const swing = gravitySwing(st, settle.releaseAngle, settle.releaseStretch);
              const hang = hangFromAngle(hook, headPt, swing.hangRot, swing.stretch01);
              groinAnchor = groinWorldFromHang(headPt, base, hang);
              const phi = (-swing.hangRot * Math.PI) / 180;
              ring = {
                x: groinAnchor.x + Math.sin(phi) * L_rest,
                y: groinAnchor.y + Math.cos(phi) * L_rest,
              };
              pull.ringX = ring.x;
              pull.ringY = ring.y;
              pose = settleLimbPose(st, settle.intensity, hang);
            } else {
              settle.active = false;
              pull.ringX = restRing.x;
              pull.ringY = restRing.y;
              ring = restRing;
              pull.amount = 0;
            }
          } else {
            ring = restRing;
            groinAnchor = base;
            pull.ringX = restRing.x;
            pull.ringY = restRing.y;
            pull.amount = 0;
          }

          dancingRef.current = isPulling;
          const hideGroinForCord = playable && Boolean(built.groin);

          const drawFigureClippedToBox = () => {
            const b = giftBoxBounds();
            const freeX = lidFreeEdgeX(gift.lidOpen);
            ctx.save();
            ctx.beginPath();
            // Interior shows to the right of the swinging lid's free edge.
            const left = Math.min(b.x + b.w - 8, Math.max(b.x + 12, freeX + 6));
            ctx.rect(left, b.y + 10, b.x + b.w - 10 - left, b.h - 20);
            ctx.clip();
            if (Object.keys(built).length === 0) {
              ctx.drawImage(img, 0, 0, IMG_W, IMG_H);
            } else {
              drawHierarchy(ctx, img, pose, built, { skipGroin: false });
            }
            ctx.restore();
          };

          if (phase === "paper") {
            drawWhiteGiftBox(ctx, 0, null);
            drawChristmasWrap(ctx, gift);
          } else if (phase === "box") {
            drawWhiteGiftBox(ctx, gift.lidOpen, null, { body: true, lid: false });
            if (gift.lidOpen > 0.08) drawFigureClippedToBox();
            drawWhiteGiftBox(ctx, gift.lidOpen, null, { body: false, lid: true });
          } else if (phase === "falling") {
            if (Object.keys(built).length === 0) {
              ctx.drawImage(img, 0, 0, IMG_W, IMG_H);
            } else {
              drawHierarchy(ctx, img, pose, built, { skipGroin: false });
            }
            drawWhiteGiftBox(ctx, 1, fall, { body: true, lid: true });
          } else if (playable) {
            const hideCord = hideGroinForCord && !toyOnlyRef.current;
            if (Object.keys(built).length === 0) {
              ctx.drawImage(img, 0, 0, IMG_W, IMG_H);
            } else {
              drawHierarchy(ctx, img, pose, built, { skipGroin: hideCord });
            }
            if (!toyOnlyRef.current) {
              const headWorld = {
                x: headPt.x + (pose.hangX || 0),
                y: headPt.y + (pose.hangY || 0),
              };
              drawHangString(ctx, hook, headWorld, pose.stretch01 || 0);
              ringHitRef.current = { x: ring.x, y: ring.y, r: RING_RADIUS };
              drawPullString(ctx, groinAnchor, ring, { pulling: isPulling });
              if (hideCord) drawGroinOnly(ctx, img, pose, built);
            }
          }
        }
        ctx.restore();
      }

      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);

    const onWheel = (e) => {
      if (modeRef.current === "dance") return;
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const before = fitImage(w, h, viewRef.current);
      const worldX = (mx - before.ox) / before.scale;
      const worldY = (my - before.oy) / before.scale;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextZoom = Math.min(12, Math.max(1, before.zoom * factor));
      const afterScale = before.baseScale * nextZoom;
      viewRef.current = {
        zoom: nextZoom,
        panX: mx - worldX * afterScale - (w - IMG_W * afterScale) / 2,
        panY: my - worldY * afterScale - (h - IMG_H * afterScale) / 2,
      };
      if (nextZoom <= 1.001) {
        viewRef.current = { zoom: 1, panX: 0, panY: 0 };
      }
      setViewTick((n) => n + 1);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [ready]);

  const onPointerMove = useCallback(
    (e) => {
      if (!editMode) {
        pointerRef.current = null;
        const gift = giftRef.current;
        if (giftPhaseRef.current === "paper" && gift.paperDragging) {
          gift.lastX = e.clientX;
          gift.lastY = e.clientY;
          const p = eventToImage(e);
          if (p) {
            const prev = gift.lastImg || p;
            peelPaperStroke(gift, prev, p);
            gift.lastImg = p;
            // Only sample remaining paper occasionally — getImageData is pricey.
            gift._peelTicks = (gift._peelTicks || 0) + 1;
            if (gift._peelTicks % 4 === 0 && paperRemainingFraction(gift) <= 1 - PAPER_REVEAL_AT) {
              gift.paperDragging = false;
              giftPhaseRef.current = "box";
              setGiftPhase("box");
            }
          }
          return;
        }
        if (giftPhaseRef.current === "box" && gift.lidDragging) {
          const dx = gift.lastX - e.clientX; // drag left opens (hinge on left)
          gift.lastX = e.clientX;
          gift.lastY = e.clientY;
          gift.lidOpen = Math.max(0, Math.min(1, gift.lidOpen + dx / LID_DRAG));
          if (gift.lidOpen >= 0.92) {
            gift.lidDragging = false;
            gift.lidOpen = 1;
            gift.fallT0 = performance.now();
            giftPhaseRef.current = "falling";
            setGiftPhase("falling");
          }
          return;
        }
        if (playModeRef.current === "pull" && pullRef.current.dragging) {
          const p = eventToImage(e);
          if (p) {
            const pull = pullRef.current;
            if (!pull.engaged) {
              // Require a real drag before the toy responds.
              if (Math.hypot(p.x - pull.grabX, p.y - pull.grabY) < 16) return;
              pull.engaged = true;
              t0Ref.current = performance.now();
            }
            pull.ringX = p.x;
            pull.ringY = p.y;
          }
        }
        return;
      }
      if (panDragRef.current) {
        const drag = panDragRef.current;
        viewRef.current = {
          ...viewRef.current,
          panX: drag.panX + (e.clientX - drag.x),
          panY: drag.panY + (e.clientY - drag.y),
        };
        setViewTick((n) => n + 1);
        return;
      }
      if (pivotDragRef.current) {
        const p = eventToImage(e);
        if (p) movePivot(pivotDragRef.current.id, p.x, p.y);
        return;
      }
      pointerRef.current = eventToImage(e);
    },
    [editMode, eventToImage, movePivot]
  );

  const openSendGift = useCallback(async () => {
    if (!(await isUserAdmin())) return;
    setSendOpen(true);
    setSendError("");
    setSendNote("");
    setSendLoading(true);
    try {
      const response = await fetch("/api/users", { headers: getApiHeaders() });
      const data = await response.json().catch(() => []);
      if (!response.ok) throw new Error("Failed to load users");
      const me = String(getLoggedInUserId() || "");
      const list = (Array.isArray(data) ? data : [])
        .filter((u) => String(u.id) !== me)
        .sort((a, b) =>
          (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" })
        );
      setSendUsers(list);
    } catch (err) {
      setSendError(err.message || "Failed to load users");
      setSendUsers([]);
    } finally {
      setSendLoading(false);
    }
  }, []);

  const sendGiftTo = useCallback(async (user) => {
    if (!(await isUserAdmin())) return;
    if (!user?.id || sendingToId) return;
    setSendingToId(user.id);
    setSendError("");
    setSendNote("");
    try {
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: getApiHeaders(),
        body: JSON.stringify({
          toUserId: Number(user.id),
          body: buildLittleLadGiftBody(getLoggedInUserName()),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Failed to send gift");
      setSendNote(`Gift sent to ${user.name || "user"}!`);
    } catch (err) {
      setSendError(err.message || "Failed to send gift");
    } finally {
      setSendingToId(null);
    }
  }, [sendingToId]);

  const onPointerUp = useCallback((e) => {
    giftRef.current.paperDragging = false;
    giftRef.current.lidDragging = false;
    giftRef.current.lastImg = null;
    if (pullRef.current.dragging) {
      const wasEngaged = pullRef.current.engaged;
      const release01 = Math.max(0, Math.min(1, pullRef.current.amount || 0));
      const releaseAngle = pullRef.current.lastHangRot || 0;
      const releaseStretch = pullRef.current.lastStretch || 0;
      pullRef.current.dragging = false;
      pullRef.current.engaged = false;
      setPulling(false);
      // Settle whenever he was swung or the cord was pulled — gravity pendulum + limb unwind.
      if (wasEngaged && (release01 > 0.02 || Math.abs(releaseAngle) > 1.2)) {
        settleRef.current = {
          active: true,
          t0: performance.now(),
          intensity: release01,
          releaseAngle,
          releaseStretch,
        };
      }
    }
    if (panDragRef.current || pivotDragRef.current || pullRef.current || giftRef.current) {
      panDragRef.current = null;
      pivotDragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
  }, []);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background:
          giftPhase === "open"
            ? "radial-gradient(ellipse at 50% 100%, #1a1008 0%, #0a0c12 55%, #050608 100%)"
            : "radial-gradient(ellipse at 50% 30%, #3a1020 0%, #1a0a12 45%, #07060a 100%)",
        overflow: "hidden",
      }}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={onCanvasPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onContextMenu={(e) => e.preventDefault()}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          cursor: giftPhase === "open" ? (pulling ? "grabbing" : "grab") : "grab",
          touchAction: "none",
        }}
      />

      {ready && !toyOnly && giftPhase !== "falling" ? (
        <div
          style={{
            position: "absolute",
            left: "50%",
            bottom: giftPhase === "open" ? 36 : 22,
            transform: "translateX(-50%) rotate(-2deg)",
            zIndex: 5,
            maxWidth: "min(520px, 88vw)",
            padding: "10px 18px",
            textAlign: "center",
            color: giftPhase === "open" ? "#f0d78c" : "#f7efe0",
            fontFamily: "Georgia, 'Palatino Linotype', Palatino, serif",
            fontSize: giftPhase === "open" ? "1.55rem" : "1.05rem",
            fontStyle: "italic",
            lineHeight: 1.35,
            letterSpacing: "0.02em",
            pointerEvents: "none",
            textShadow: "0 2px 12px rgba(0,0,0,0.65)",
            background:
              giftPhase === "open" ? "transparent" : "rgba(20, 8, 12, 0.35)",
            borderRadius: 12,
          }}
        >
          {giftPhase === "paper"
            ? "Mummy says click and drag to remove the festive papers!"
            : giftPhase === "box"
              ? "Just one box lid away from success!"
              : "Splendid!"}
        </div>
      ) : null}

      {ready && !toyOnly && isAdmin ? (
        <button
          type="button"
          onClick={openSendGift}
          style={{
            position: "absolute",
            top: 16,
            right: 16,
            zIndex: 8,
            color: "#f7efe0",
            fontSize: "0.82rem",
            border: "1px solid rgba(212,160,23,0.7)",
            borderRadius: 8,
            padding: "8px 14px",
            background: "rgba(80, 30, 20, 0.72)",
            cursor: "pointer",
            fontFamily: "inherit",
            fontWeight: 600,
          }}
        >
          Send as Gift
        </button>
      ) : null}

      {sendOpen && isAdmin ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Send as gift"
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 20,
            display: "grid",
            placeItems: "center",
            background: "rgba(0,0,0,0.55)",
            padding: 16,
          }}
          onClick={() => setSendOpen(false)}
        >
          <div
            style={{
              width: "min(380px, 100%)",
              maxHeight: "min(520px, 80vh)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
              padding: 16,
              borderRadius: 14,
              background: "rgba(12, 10, 16, 0.96)",
              border: "1px solid rgba(212,160,23,0.45)",
              color: PAGE_TEXT,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>Send as Gift</div>
            <div style={{ fontSize: "0.82rem", opacity: 0.75 }}>
              Choose a user to receive The Little Lad.
            </div>
            <div
              style={{
                flex: 1,
                overflow: "auto",
                display: "flex",
                flexDirection: "column",
                gap: 6,
                minHeight: 120,
              }}
            >
              {sendLoading ? <div style={{ opacity: 0.7 }}>Loading users…</div> : null}
              {!sendLoading && sendUsers.length === 0 ? (
                <div style={{ opacity: 0.7 }}>No users found.</div>
              ) : null}
              {sendUsers.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  disabled={Boolean(sendingToId)}
                  onClick={() => sendGiftTo(user)}
                  style={{
                    textAlign: "left",
                    border: "1px solid rgba(255,255,255,0.22)",
                    borderRadius: 8,
                    padding: "10px 12px",
                    background:
                      sendingToId === user.id
                        ? "rgba(212,160,23,0.22)"
                        : "rgba(255,255,255,0.06)",
                    color: PAGE_TEXT,
                    cursor: sendingToId ? "wait" : "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  {user.name || `User ${user.id}`}
                  {sendingToId === user.id ? " — sending…" : ""}
                </button>
              ))}
            </div>
            {sendError ? (
              <div style={{ color: "#ff8a8a", fontSize: "0.85rem" }}>{sendError}</div>
            ) : null}
            {sendNote ? (
              <div style={{ color: "#b8e0a8", fontSize: "0.85rem" }}>{sendNote}</div>
            ) : null}
            <button
              type="button"
              onClick={() => setSendOpen(false)}
              style={{
                alignSelf: "flex-end",
                border: "1px solid rgba(255,255,255,0.35)",
                borderRadius: 8,
                padding: "8px 14px",
                background: "rgba(255,255,255,0.08)",
                color: PAGE_TEXT,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Close
            </button>
          </div>
        </div>
      ) : null}

      {!ready ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            color: PAGE_TEXT,
            opacity: 0.7,
          }}
        >
          Loading Lad…
        </div>
      ) : null}
    </div>
  );
}

