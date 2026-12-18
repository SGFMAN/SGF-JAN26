import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import figureUrl from "./little-lad-figure.jpg";
import defaultPolygons from "./littleLadPolygons.default.json";
import { UI } from "../utils/uiThemeTokens.js";

const PAGE_TEXT = UI.pageText;

const WALK_SPEED = 2.4;
const RUN_SPEED = 4.6;
const TURN_SMOOTH = 10;
const CAM_DIST_START = 1.8;
const CAM_MOUSE_SENS = 0.005;
const WORLD_HALF = 28;
const IMG_W = 520;
const IMG_H = 1310;

const COL = {
  suit: 0xc4b49a,
  suitDark: 0xa89478,
  shirt: 0xf4f1ea,
  bow: 0xb8d4c8,
  skin: 0xd4a574,
  shoe: 0x3a2818,
};

function deg(n) {
  return (n * Math.PI) / 180;
}

function makeMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.78,
    metalness: opts.metalness ?? 0.05,
    ...opts,
  });
}

function addBox(parent, name, w, h, d, color, y = 0, z = 0, x = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), makeMat(color));
  mesh.name = `${name}Mesh`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addCapsule(parent, name, radius, length, color, y = 0) {
  const group = new THREE.Group();
  group.name = `${name}Mesh`;
  const cylH = Math.max(0.01, length - radius * 2);
  const cyl = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, cylH, 10),
    makeMat(color)
  );
  cyl.castShadow = true;
  const top = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), makeMat(color));
  top.position.y = cylH / 2;
  top.castShadow = true;
  const bot = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), makeMat(color));
  bot.position.y = -cylH / 2;
  bot.castShadow = true;
  group.add(cyl, top, bot);
  group.position.y = y;
  parent.add(group);
  return group;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

/**
 * Clip the 2D head polygon from the figure sheet into a square canvas
 * suitable for wrapping onto a sphere.
 */
function buildHeadWrapTexture(figureImg) {
  const section = defaultPolygons?.sections?.head;
  const points = Array.isArray(section?.points) ? section.points : [];
  if (points.length < 3) return null;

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

  const pad = 4;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(IMG_W, maxX + pad);
  maxY = Math.min(IMG_H, maxY + pad);
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const size = Math.ceil(Math.max(bw, bh));

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, size, size);

  // Centre the head crop in the square.
  const ox = (size - bw) / 2;
  const oy = (size - bh) / 2;

  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 1) {
    const x = ox + (points[i].x - minX);
    const y = oy + (points[i].y - minY);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(figureImg, minX, minY, bw, bh, ox, oy, bw, bh);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

const HEAD_BASE_RADIUS = 0.135;

/**
 * Sphere with the head photo wrapped on it.
 * Texture always covers the sphere UVs; offset/repeat/position are adjusted live.
 */
function addWrappedHeadSphere(parent, headTexture, y = 0.14) {
  const geo = new THREE.SphereGeometry(HEAD_BASE_RADIUS, 64, 48);
  headTexture.center.set(0.5, 0.5);
  headTexture.repeat.set(1, 1);
  headTexture.offset.set(0, 0);
  // One image only — never tile around the sphere.
  headTexture.wrapS = THREE.ClampToEdgeWrapping;
  headTexture.wrapT = THREE.ClampToEdgeWrapping;
  headTexture.needsUpdate = true;

  const mat = new THREE.MeshStandardMaterial({
    map: headTexture,
    roughness: 0.7,
    metalness: 0.02,
    transparent: true,
    alphaTest: 0.05,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "headMesh";
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.set(0, y, 0);
  mesh.userData.baseRadius = HEAD_BASE_RADIUS;
  mesh.userData.baseY = y;
  mesh.scale.set(1, 1, 1);
  parent.add(mesh);
  return mesh;
}

function buildPlaceholderLad(headTexture) {
  const root = new THREE.Group();
  root.name = "littleLad";

  const hips = new THREE.Group();
  hips.name = "hips";
  hips.position.y = 0.92;
  root.add(hips);

  const groin = new THREE.Group();
  groin.name = "groin";
  hips.add(groin);
  addBox(groin, "groin", 0.28, 0.16, 0.18, COL.suitDark, -0.02);

  const torso = new THREE.Group();
  torso.name = "torso";
  torso.position.y = 0.12;
  groin.add(torso);
  addBox(torso, "torso", 0.36, 0.48, 0.22, COL.suit, 0.24);
  addBox(torso, "shirt", 0.2, 0.12, 0.23, COL.shirt, 0.4);
  addBox(torso, "bow", 0.12, 0.05, 0.04, COL.bow, 0.42, 0.12);

  const head = new THREE.Group();
  head.name = "head";
  head.position.y = 0.52;
  torso.add(head);
  let headMesh = null;
  if (headTexture) {
    headMesh = addWrappedHeadSphere(head, headTexture, 0.14);
  } else {
    addCapsule(head, "head", 0.11, 0.28, COL.skin, 0.14);
  }

  function makeArm(side) {
    const sign = side === "L" ? 1 : -1;
    const upper = new THREE.Group();
    upper.name = `upperArm${side}`;
    upper.position.set(sign * 0.22, 0.4, 0);
    torso.add(upper);
    addCapsule(upper, `upperArm${side}`, 0.055, 0.3, COL.suit, -0.12);

    const lower = new THREE.Group();
    lower.name = `lowerArm${side}`;
    lower.position.y = -0.28;
    upper.add(lower);
    addCapsule(lower, `lowerArm${side}`, 0.045, 0.28, COL.suit, -0.12);
    addBox(lower, `hand${side}`, 0.06, 0.07, 0.05, COL.skin, -0.28);
    return { upper, lower };
  }

  function makeLeg(side) {
    const sign = side === "L" ? 1 : -1;
    const upper = new THREE.Group();
    upper.name = `upperLeg${side}`;
    upper.position.set(sign * 0.1, -0.08, 0);
    groin.add(upper);
    addCapsule(upper, `upperLeg${side}`, 0.07, 0.38, COL.suit, -0.16);

    const lower = new THREE.Group();
    lower.name = `lowerLeg${side}`;
    lower.position.y = -0.36;
    upper.add(lower);
    addCapsule(lower, `lowerLeg${side}`, 0.055, 0.36, COL.suit, -0.16);
    addBox(lower, `shoe${side}`, 0.1, 0.06, 0.18, COL.shoe, -0.36, 0.04);
    return { upper, lower };
  }

  const armL = makeArm("L");
  const armR = makeArm("R");
  const legL = makeLeg("L");
  const legR = makeLeg("R");

  return {
    root,
    headMesh,
    joints: {
      hips,
      groin,
      torso,
      head,
      upperArmL: armL.upper,
      lowerArmL: armL.lower,
      upperArmR: armR.upper,
      lowerArmR: armR.lower,
      upperLegL: legL.upper,
      lowerLegL: legL.lower,
      upperLegR: legR.upper,
      lowerLegR: legR.lower,
    },
  };
}

const btnStyle = {
  minWidth: 36,
  height: 32,
  padding: "0 8px",
  borderRadius: 6,
  border: "1px solid rgba(255,255,255,0.35)",
  background: "rgba(20, 28, 40, 0.85)",
  color: PAGE_TEXT,
  cursor: "pointer",
  fontFamily: "inherit",
  fontSize: "0.85rem",
  fontWeight: 600,
};

const panelStyle = {
  position: "absolute",
  top: 16,
  right: 16,
  zIndex: 8,
  display: "flex",
  flexDirection: "column",
  gap: 10,
  padding: 12,
  borderRadius: 10,
  background: "rgba(12, 16, 24, 0.88)",
  border: "1px solid rgba(255,255,255,0.2)",
  color: PAGE_TEXT,
  fontSize: "0.8rem",
  minWidth: 200,
  pointerEvents: "auto",
};

function NudgeRow({ label, onDown, onUp, valueText }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <span style={{ width: 52, opacity: 0.85 }}>{label}</span>
      <button type="button" style={btnStyle} onClick={onDown}>
        −
      </button>
      <span style={{ minWidth: 52, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>
        {valueText}
      </span>
      <button type="button" style={btnStyle} onClick={onUp}>
        +
      </button>
    </div>
  );
}

function idlePose(t) {
  const breath = Math.sin(t * 1.6);
  return {
    hipsY: breath * 0.008,
    torso: breath * 1.2,
    head: Math.sin(t * 1.1) * 2,
    upperArmL: 6 + breath * 2,
    lowerArmL: 8,
    upperArmR: -6 - breath * 2,
    lowerArmR: 8,
    upperLegL: 2,
    lowerLegL: 2,
    upperLegR: -2,
    lowerLegR: 2,
  };
}

function walkPose(t, speed01) {
  const cadence = 7 + speed01 * 4;
  const swing = Math.sin(t * cadence);
  const swing2 = Math.sin(t * cadence + Math.PI);
  const bob = Math.abs(Math.sin(t * cadence * 2)) * (0.02 + speed01 * 0.03);
  const armAmp = 28 + speed01 * 18;
  const legAmp = 32 + speed01 * 16;
  return {
    hipsY: bob,
    torso: swing * 3,
    head: -swing * 2,
    upperArmL: -swing * armAmp,
    lowerArmL: 10 + Math.max(0, -swing) * 25,
    upperArmR: -swing2 * armAmp,
    lowerArmR: 10 + Math.max(0, -swing2) * 25,
    upperLegL: swing * legAmp,
    lowerLegL: Math.max(0, -swing) * (30 + speed01 * 20),
    upperLegR: swing2 * legAmp,
    lowerLegR: Math.max(0, -swing2) * (30 + speed01 * 20),
  };
}

/** Hide every body placeholder; leave only the head joint visible. */
function hideBodyKeepHead(joints) {
  const hideJoint = (j) => {
    if (j) j.visible = false;
  };
  hideJoint(joints.upperArmL);
  hideJoint(joints.lowerArmL);
  hideJoint(joints.upperArmR);
  hideJoint(joints.lowerArmR);
  hideJoint(joints.upperLegL);
  hideJoint(joints.lowerLegL);
  hideJoint(joints.upperLegR);
  hideJoint(joints.lowerLegR);
  if (joints.groin) {
    for (const child of joints.groin.children) {
      if (child.name === "torso") continue;
      child.visible = false;
    }
  }
  if (joints.torso) {
    for (const child of joints.torso.children) {
      if (child.name === "head") continue;
      child.visible = false;
    }
  }
}

function applyPose(joints, pose) {
  if (joints.hips) joints.hips.position.y = 0.92 + (pose.hipsY || 0);
  const map = [
    ["torso", "torso"],
    ["head", "head"],
    ["upperArmL", "upperArmL"],
    ["lowerArmL", "lowerArmL"],
    ["upperArmR", "upperArmR"],
    ["lowerArmR", "lowerArmR"],
    ["upperLegL", "upperLegL"],
    ["lowerLegL", "lowerLegL"],
    ["upperLegR", "upperLegR"],
    ["lowerLegR", "lowerLegR"],
  ];
  const rotX = new Set([
    "upperArmL",
    "lowerArmL",
    "upperArmR",
    "lowerArmR",
    "upperLegL",
    "lowerLegL",
    "upperLegR",
    "lowerLegR",
  ]);
  for (const [id, key] of map) {
    const j = joints[id];
    if (!j) continue;
    const a = deg(pose[key] || 0);
    if (rotX.has(id)) {
      j.rotation.x = a;
      j.rotation.z = 0;
    } else {
      j.rotation.z = -a * 0.35;
      j.rotation.y = a * 0.15;
    }
  }
}

export default function LittleLad3D() {
  const hostRef = useRef(null);
  const headApiRef = useRef({ mesh: null, texture: null });
  // Read every frame from the render loop so button tweaks always stick.
  const controlsRef = useRef({
    imgX: 0,
    imgY: 0,
    imgScale: 1,
    // Sphere size axes (multipliers on the base head sphere — not position).
    sizeX: 1,
    sizeY: 1,
    sizeW: 1,
  });
  const [status, setStatus] = useState("Loading head…");
  const [imgX, setImgX] = useState(0);
  const [imgY, setImgY] = useState(0);
  const [imgScale, setImgScale] = useState(1);
  const [sizeX, setSizeX] = useState(1);
  const [sizeY, setSizeY] = useState(1);
  const [sizeW, setSizeW] = useState(1);

  controlsRef.current = { imgX, imgY, imgScale, sizeX, sizeY, sizeW };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    let disposed = false;
    let raf = 0;
    let headTexture = null;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#1a1f28");

    const camera = new THREE.PerspectiveCamera(50, 1, 0.08, 120);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.cursor = "grab";
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xdde5ff, 0x2a3038, 1.0));
    const sun = new THREE.DirectionalLight(0xfff2d6, 1.35);
    sun.position.set(6, 12, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    // Plain floor — no grass / no buildings.
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(16, 48),
      new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.95, metalness: 0.05 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    let player = null;
    let joints = {};
    const keys = new Set();
    let facing = 0;
    let camYaw = 0.4;
    let camPitch = 0.15;
    let camDist = CAM_DIST_START;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let animT = 0;
    const headWorld = new THREE.Vector3();

    const onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        e.preventDefault();
      }
      keys.add(k);
      if (e.key === "Shift") keys.add("shift");
    };
    const onKeyUp = (e) => {
      keys.delete(e.key.toLowerCase());
      if (e.key === "Shift") keys.delete("shift");
    };
    const onPointerDown = (e) => {
      if (e.button !== 0 && e.button !== 2) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.style.cursor = "grabbing";
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };
    const onPointerMove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      camYaw -= dx * CAM_MOUSE_SENS;
      camPitch += dy * CAM_MOUSE_SENS;
      // Free look — no pitch clamp.
    };
    const onPointerUp = (e) => {
      dragging = false;
      renderer.domElement.style.cursor = "grab";
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };
    const onContextMenu = (e) => e.preventDefault();
    const onWheel = (e) => {
      e.preventDefault();
      // Exponential zoom — no min/max so you can get extremely close or far.
      camDist *= Math.exp(e.deltaY * 0.0018);
      if (!Number.isFinite(camDist) || camDist === 0) camDist = CAM_DIST_START;
      // Keep sign/distance usable (avoid 0 / negative).
      if (Math.abs(camDist) < 1e-4) camDist = e.deltaY > 0 ? 1e-4 : -1e-4;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);
    renderer.domElement.addEventListener("contextmenu", onContextMenu);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    function resize() {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const clock = new THREE.Clock();
    const wish = new THREE.Vector3();
    const camFwd = new THREE.Vector3();
    const camRight = new THREE.Vector3();

    loadImage(figureUrl)
      .then((img) => {
        if (disposed) return;
        headTexture = buildHeadWrapTexture(img);
        if (headTexture) {
          headTexture.anisotropy = renderer.capabilities.getMaxAnisotropy?.() || 1;
        }
        const built = buildPlaceholderLad(headTexture);
        player = built.root;
        joints = built.joints;
        hideBodyKeepHead(joints);
        headApiRef.current = { mesh: built.headMesh, texture: headTexture };
        scene.add(player);
        setStatus("");
      })
      .catch(() => {
        if (disposed) return;
        const built = buildPlaceholderLad(null);
        player = built.root;
        joints = built.joints;
        hideBodyKeepHead(joints);
        headApiRef.current = { mesh: null, texture: null };
        scene.add(player);
        setStatus("Head wrap failed — using placeholder.");
      });

    function applyHeadControls() {
      const { mesh, texture } = headApiRef.current;
      const c = controlsRef.current;
      if (texture) {
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.center.set(0.5, 0.5);
        // Scale zooms the single image; ClampToEdge prevents a second copy.
        const rep = 1 / Math.max(0.15, c.imgScale);
        texture.repeat.set(rep, rep);
        texture.offset.set(c.imgX, c.imgY);
        texture.updateMatrix();
      }
      if (mesh) {
        // Keep sphere centred on the head joint; only change size.
        mesh.position.set(0, mesh.userData.baseY ?? 0.14, 0);
        mesh.scale.set(
          Math.max(0.2, c.sizeX),
          Math.max(0.2, c.sizeY),
          Math.max(0.2, c.sizeW)
        );
      }
    }

    const tick = () => {
      if (disposed) return;
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, clock.getDelta());
      animT += dt;
      applyHeadControls();
      if (!player) {
        renderer.render(scene, camera);
        return;
      }

      wish.set(0, 0, 0);
      camFwd.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
      camRight.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
      if (keys.has("w") || keys.has("arrowup")) wish.add(camFwd);
      if (keys.has("s") || keys.has("arrowdown")) wish.sub(camFwd);
      if (keys.has("a") || keys.has("arrowleft")) wish.sub(camRight);
      if (keys.has("d") || keys.has("arrowright")) wish.add(camRight);

      const moving = wish.lengthSq() > 0.0001;
      const running = moving && keys.has("shift");
      const speed = running ? RUN_SPEED : WALK_SPEED;

      if (moving) {
        wish.normalize();
        const targetFacing = Math.atan2(wish.x, wish.z);
        let diff = targetFacing - facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        facing += diff * Math.min(1, TURN_SMOOTH * dt);
        player.position.x += wish.x * speed * dt;
        player.position.z += wish.z * speed * dt;
        player.position.x = THREE.MathUtils.clamp(player.position.x, -WORLD_HALF + 1, WORLD_HALF - 1);
        player.position.z = THREE.MathUtils.clamp(player.position.z, -WORLD_HALF + 1, WORLD_HALF - 1);
      }

      player.rotation.y = facing;
      const speed01 = moving ? (running ? 1 : 0.55) : 0;
      applyPose(joints, moving ? walkPose(animT, speed01) : idlePose(animT));

      if (joints.head) {
        joints.head.getWorldPosition(headWorld);
      } else {
        headWorld.set(player.position.x, player.position.y + 1.5, player.position.z);
      }
      const dist = camDist;
      const cp = camPitch;
      const back = dist * Math.cos(cp);
      const lift = dist * Math.sin(cp);
      camera.position.set(
        headWorld.x + Math.sin(camYaw) * back,
        headWorld.y + lift,
        headWorld.z + Math.cos(camYaw) * back
      );
      camera.near = Math.min(0.001, Math.max(0.0001, Math.abs(dist) * 0.01));
      camera.far = Math.max(120, Math.abs(dist) * 20);
      camera.updateProjectionMatrix();
      camera.lookAt(headWorld.x, headWorld.y, headWorld.z);
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerUp);
      renderer.domElement.removeEventListener("contextmenu", onContextMenu);
      renderer.domElement.removeEventListener("wheel", onWheel);
      headApiRef.current = { mesh: null, texture: null };
      headTexture?.dispose?.();
      renderer.dispose();
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose?.();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (m.map && m.map !== headTexture) m.map.dispose?.();
            m.dispose?.();
          });
        }
      });
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };
  }, []);

  const IMG_STEP = 0.05;
  const SCALE_STEP = 0.1;
  const SIZE_STEP = 0.05;

  function stopCamDrag(e) {
    e.stopPropagation();
  }

  return (
    <div style={{ position: "absolute", inset: 0, background: "#1a1f28" }}>
      <div ref={hostRef} style={{ position: "absolute", inset: 0 }} />

      <div
        style={{ ...panelStyle, top: "auto", bottom: 16, right: 16, zIndex: 10050 }}
        onPointerDown={stopCamDrag}
        onMouseDown={stopCamDrag}
      >
        <div style={{ fontWeight: 700, marginBottom: 2 }}>Head image</div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
          <button type="button" style={btnStyle} onClick={() => setImgY((v) => +(v + IMG_STEP).toFixed(3))} title="Image up">
            ↑
          </button>
          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
            <button type="button" style={btnStyle} onClick={() => setImgX((v) => +(v - IMG_STEP).toFixed(3))} title="Image left">
              ←
            </button>
            <button type="button" style={btnStyle} onClick={() => setImgX((v) => +(v + IMG_STEP).toFixed(3))} title="Image right">
              →
            </button>
          </div>
          <button type="button" style={btnStyle} onClick={() => setImgY((v) => +(v - IMG_STEP).toFixed(3))} title="Image down">
            ↓
          </button>
        </div>
        <NudgeRow
          label="Scale"
          valueText={imgScale.toFixed(2)}
          onDown={() => setImgScale((v) => Math.max(0.2, +(v - SCALE_STEP).toFixed(2)))}
          onUp={() => setImgScale((v) => Math.min(4, +(v + SCALE_STEP).toFixed(2)))}
        />

        <div style={{ height: 1, background: "rgba(255,255,255,0.15)", margin: "4px 0" }} />
        <div style={{ fontWeight: 700, marginBottom: 2 }}>Sphere size</div>
        <NudgeRow
          label="X"
          valueText={sizeX.toFixed(2)}
          onDown={() => setSizeX((v) => Math.max(0.2, +(v - SIZE_STEP).toFixed(2)))}
          onUp={() => setSizeX((v) => Math.min(3, +(v + SIZE_STEP).toFixed(2)))}
        />
        <NudgeRow
          label="Y"
          valueText={sizeY.toFixed(2)}
          onDown={() => setSizeY((v) => Math.max(0.2, +(v - SIZE_STEP).toFixed(2)))}
          onUp={() => setSizeY((v) => Math.min(3, +(v + SIZE_STEP).toFixed(2)))}
        />
        <NudgeRow
          label="W"
          valueText={sizeW.toFixed(2)}
          onDown={() => setSizeW((v) => Math.max(0.2, +(v - SIZE_STEP).toFixed(2)))}
          onUp={() => setSizeW((v) => Math.min(3, +(v + SIZE_STEP).toFixed(2)))}
        />
      </div>

      <div
        style={{
          position: "absolute",
          left: 16,
          bottom: 16,
          zIndex: 5,
          maxWidth: "min(420px, 90vw)",
          color: PAGE_TEXT,
          fontSize: "0.84rem",
          lineHeight: 1.4,
          textShadow: "0 1px 8px rgba(0,0,0,0.65)",
          pointerEvents: "none",
        }}
      >
        Head only · Drag mouse look · Wheel zoom (no limit)
      </div>
      {status ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            color: PAGE_TEXT,
            opacity: 0.75,
            pointerEvents: "none",
          }}
        >
          {status}
        </div>
      ) : null}
    </div>
  );
}
