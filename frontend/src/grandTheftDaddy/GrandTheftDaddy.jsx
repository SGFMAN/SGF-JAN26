import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import openingArt from "./gta-robbie.png";

const MODEL_URL = "/models/grandTheftDaddy/pajero.glb";
const GRASS_URL = "/textures/grandTheftDaddy/grass.jpg";
const SKY_URL = "/textures/grandTheftDaddy/sky.hdr";

const ACCEL = 16;
const BRAKE = 22;
const DRAG = 2.4;
const TURN_RATE = 1.9;
const MAX_SPEED = 38;
const CAM_DIST = 8.5;
const CAM_HEIGHT = 3.2;
const CAM_LOOK_AHEAD = 4.5;
const CAM_RETURN = 4.2;

function wrapPi(a) {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

function recenterOnGround(root) {
  const box = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3();
  box.getCenter(center);
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= box.min.y;
}

function fitCarOnGround(root) {
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const longest = Math.max(size.x, size.y, size.z) || 1;
  root.scale.setScalar(4.6 / longest);
  box.setFromObject(root);
  box.getSize(size);
  // Longest horizontal axis → +Z, then flip 180° (asset faced the wrong way).
  let yaw = size.x > size.z * 1.15 ? Math.PI / 2 : 0;
  yaw += Math.PI;
  root.rotation.y = yaw;
  recenterOnGround(root);
}

/** Side window panes along length (0–1); gaps between = white pillars. */
const SIDE_WINDOW_PANES = [
  [0.26, 0.36],
  [0.40, 0.52],
  [0.56, 0.68],
  [0.72, 0.82],
];

function inSideWindowPane(along) {
  for (const [a, b] of SIDE_WINDOW_PANES) {
    if (along >= a && along <= b) return true;
  }
  return false;
}

/**
 * Photo mesh has no materials — tag faces as body / tyres / glass.
 * Call after fitCarOnGround so +Z is forward in world space.
 */
function colorizePajero(root) {
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf2f2ef,
    roughness: 0.4,
    metalness: 0.2,
    envMapIntensity: 1.2,
    side: THREE.DoubleSide,
  });
  const tyreMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0a,
    roughness: 0.92,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x2c2c2e,
    roughness: 0.18,
    metalness: 0.35,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });

  root.updateMatrixWorld(true);
  const wbox = new THREE.Box3().setFromObject(root);
  const wmin = wbox.min.clone();
  const wsize = new THREE.Vector3();
  wbox.getSize(wsize);
  const cx = wmin.x + wsize.x * 0.5;
  const wheelY = wmin.y + wsize.y * 0.13;
  const halfTrack = wsize.x * 0.4;
  const wheelR = Math.max(wsize.y * 0.18, Math.min(wsize.x, wsize.z) * 0.11);
  // Axles inset from ends so rear paint lands on the wheel, not the bumper.
  const frontZ = wmin.z + wsize.z * 0.74;
  const rearZ = wmin.z + wsize.z * 0.30;
  const wheels = [
    [cx - halfTrack, wheelY, frontZ],
    [cx + halfTrack, wheelY, frontZ],
    [cx - halfTrack, wheelY, rearZ],
    [cx + halfTrack, wheelY, rearZ],
  ];

  const toPaint = [];
  root.traverse((obj) => {
    if (obj.isMesh) toPaint.push(obj);
  });

  const tmp = new THREE.Vector3();
  const n0 = new THREE.Vector3();
  const n1 = new THREE.Vector3();
  const n2 = new THREE.Vector3();
  const nAvg = new THREE.Vector3();

  for (const mesh of toPaint) {
    const geo = mesh.geometry;
    if (!geo.attributes.position) continue;
    if (!geo.attributes.normal) geo.computeVertexNormals();

    const pos = geo.attributes.position;
    const normals = geo.attributes.normal;
    const index = geo.index;
    const triCount = index ? index.count / 3 : pos.count / 3;
    const bodyIdx = [];
    const tyreIdx = [];
    const glassIdx = [];

    for (let t = 0; t < triCount; t++) {
      let ia;
      let ib;
      let ic;
      if (index) {
        const i = t * 3;
        ia = index.getX(i);
        ib = index.getX(i + 1);
        ic = index.getX(i + 2);
      } else {
        ia = t * 3;
        ib = ia + 1;
        ic = ia + 2;
      }

      tmp.set(
        (pos.getX(ia) + pos.getX(ib) + pos.getX(ic)) / 3,
        (pos.getY(ia) + pos.getY(ib) + pos.getY(ic)) / 3,
        (pos.getZ(ia) + pos.getZ(ib) + pos.getZ(ic)) / 3
      );
      mesh.localToWorld(tmp);
      const nx = (tmp.x - wmin.x) / (wsize.x || 1);
      const ny = (tmp.y - wmin.y) / (wsize.y || 1);
      const nz = (tmp.z - wmin.z) / (wsize.z || 1);
      const sideOut = Math.abs(tmp.x - cx) / (wsize.x * 0.5 || 1);

      if (normals) {
        n0.fromBufferAttribute(normals, ia);
        n1.fromBufferAttribute(normals, ib);
        n2.fromBufferAttribute(normals, ic);
        nAvg
          .copy(n0)
          .add(n1)
          .add(n2)
          .multiplyScalar(1 / 3)
          .normalize();
        nAvg.transformDirection(mesh.matrixWorld);
      } else {
        nAvg.set(0, 1, 0);
      }

      let kind = "body";

      for (const [wx, wy, wz] of wheels) {
        const dx = tmp.x - wx;
        const dy = tmp.y - wy;
        const dz = tmp.z - wz;
        const rx = wheelR;
        const ry = wheelR * 0.95;
        const inWheel =
          (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) + (dz * dz) / (rx * rx) < 1.0;
        // Must be outer + low; skip bumper/rear faces (normal mostly along ±Z).
        if (inWheel && ny < 0.34 && sideOut > 0.55 && Math.abs(nAvg.z) < 0.72) {
          kind = "tyre";
          break;
        }
      }

      if (kind === "body" && ny > 0.56 && ny < 0.80) {
        const sideGlass = sideOut > 0.62 && inSideWindowPane(nz) && Math.abs(nAvg.y) < 0.55;
        const windshield = nz > 0.78 && nz < 0.94 && sideOut < 0.7 && nAvg.z > 0.25;
        const rearGlass = nz > 0.08 && nz < 0.24 && sideOut < 0.7 && nAvg.z < -0.25;
        if (sideGlass || windshield || rearGlass) kind = "glass";
      }

      const dest = kind === "tyre" ? tyreIdx : kind === "glass" ? glassIdx : bodyIdx;
      dest.push(ia, ib, ic);
    }

    const parent = mesh.parent;
    const parts = [
      ["body", bodyIdx, bodyMat],
      ["tyre", tyreIdx, tyreMat],
      ["glass", glassIdx, glassMat],
    ];
    for (const [name, idx, mat] of parts) {
      if (idx.length < 3) continue;
      const partGeo = new THREE.BufferGeometry();
      partGeo.setAttribute("position", pos.clone());
      if (geo.attributes.normal) partGeo.setAttribute("normal", geo.attributes.normal.clone());
      partGeo.setIndex(idx);
      partGeo.computeVertexNormals();
      const part = new THREE.Mesh(partGeo, mat);
      part.castShadow = true;
      part.receiveShadow = true;
      part.name = `pajero_${name}`;
      parent.add(part);
    }
    parent.remove(mesh);
    geo.dispose();
  }
}

export default function GrandTheftDaddy() {
  const mountRef = useRef(null);
  const [phase, setPhase] = useState("title");
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (phase !== "drive") return undefined;
    const mount = mountRef.current;
    if (!mount) return undefined;

    let alive = true;
    setStatus("Loading…");

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.cursor = "grab";
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    scene.add(new THREE.HemisphereLight(0xd7ecff, 0x3f6b32, 0.55));
    const sun = new THREE.DirectionalLight(0xfff2d6, 1.55);
    sun.position.set(30, 50, 18);
    scene.add(sun);

    const keys = { w: false, a: false, s: false, d: false };
    const car = {
      x: 0,
      z: 0,
      yaw: 0,
      speed: 0,
      group: new THREE.Group(),
    };
    scene.add(car.group);

    let camYawOffset = 0;
    let camPitchOffset = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const clock = new THREE.Clock();
    let frame = 0;
    const tmpLook = new THREE.Vector3();
    const tmpCam = new THREE.Vector3();

    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (w < 1 || h < 1) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    const onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      if (k in keys) {
        keys[k] = true;
        e.preventDefault();
      }
    };
    const onKeyUp = (e) => {
      const k = e.key.toLowerCase();
      if (k in keys) {
        keys[k] = false;
        e.preventDefault();
      }
    };
    const onPointerDown = (e) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.style.cursor = "grabbing";
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      camYawOffset -= dx * 0.005;
      camPitchOffset = THREE.MathUtils.clamp(camPitchOffset + dy * 0.0035, -0.45, 0.55);
    };
    const onPointerUp = (e) => {
      dragging = false;
      renderer.domElement.style.cursor = "grab";
      try {
        renderer.domElement.releasePointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);
    renderer.domElement.addEventListener("lostpointercapture", onPointerUp);

    const textureLoader = new THREE.TextureLoader();
    const gltfLoader = new GLTFLoader();
    const rgbeLoader = new RGBELoader();

    Promise.all([
      new Promise((resolve, reject) => {
        textureLoader.load(GRASS_URL, resolve, undefined, reject);
      }),
      new Promise((resolve, reject) => {
        rgbeLoader.load(SKY_URL, resolve, undefined, reject);
      }),
      new Promise((resolve, reject) => {
        gltfLoader.load(MODEL_URL, resolve, undefined, reject);
      }),
    ])
      .then(([grassMap, skyHdr, gltf]) => {
        if (!alive) return;

        grassMap.colorSpace = THREE.SRGBColorSpace;
        grassMap.wrapS = THREE.RepeatWrapping;
        grassMap.wrapT = THREE.RepeatWrapping;
        grassMap.repeat.set(120, 120);
        grassMap.anisotropy = renderer.capabilities.getMaxAnisotropy?.() || 8;

        const ground = new THREE.Mesh(
          new THREE.PlaneGeometry(600, 600),
          new THREE.MeshStandardMaterial({
            map: grassMap,
            roughness: 0.95,
            metalness: 0,
          })
        );
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        scene.add(ground);

        skyHdr.mapping = THREE.EquirectangularReflectionMapping;
        scene.background = skyHdr;
        scene.environment = skyHdr;

        const model = gltf.scene;
        fitCarOnGround(model);
        colorizePajero(model);
        car.group.add(model);
        setStatus("");
      })
      .catch((err) => {
        console.error(err);
        if (alive) setStatus("Failed to load car / textures");
      });

    const tick = () => {
      if (!alive) return;
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, clock.getDelta());

      let throttle = 0;
      if (keys.w) throttle += 1;
      if (keys.s) throttle -= 1;

      if (throttle > 0) car.speed += ACCEL * dt;
      else if (throttle < 0) car.speed -= BRAKE * dt;
      else {
        if (car.speed > 0) car.speed = Math.max(0, car.speed - DRAG * dt);
        else if (car.speed < 0) car.speed = Math.min(0, car.speed + DRAG * dt);
      }
      car.speed = THREE.MathUtils.clamp(car.speed, -MAX_SPEED * 0.45, MAX_SPEED);

      const steer = (keys.a ? 1 : 0) + (keys.d ? -1 : 0);
      const steerFactor = THREE.MathUtils.clamp(Math.abs(car.speed) / 8, 0, 1);
      if (steer !== 0 && Math.abs(car.speed) > 0.15) {
        const dir = car.speed >= 0 ? 1 : -1;
        car.yaw += steer * dir * TURN_RATE * steerFactor * dt;
      }

      car.x += Math.sin(car.yaw) * car.speed * dt;
      car.z += Math.cos(car.yaw) * car.speed * dt;
      car.group.position.set(car.x, 0, car.z);
      car.group.rotation.y = car.yaw;

      if (!dragging) {
        camYawOffset = THREE.MathUtils.damp(camYawOffset, 0, CAM_RETURN, dt);
        camPitchOffset = THREE.MathUtils.damp(camPitchOffset, 0, CAM_RETURN, dt);
        if (Math.abs(camYawOffset) < 0.0008) camYawOffset = 0;
        if (Math.abs(camPitchOffset) < 0.0008) camPitchOffset = 0;
      }

      const viewYaw = car.yaw + Math.PI + wrapPi(camYawOffset);
      const pitch = camPitchOffset;
      const dist = CAM_DIST;
      tmpCam.set(
        car.x + Math.sin(viewYaw) * dist * Math.cos(pitch),
        CAM_HEIGHT + Math.sin(pitch) * dist * 0.85,
        car.z + Math.cos(viewYaw) * dist * Math.cos(pitch)
      );
      tmpLook.set(
        car.x + Math.sin(car.yaw) * CAM_LOOK_AHEAD,
        1.2,
        car.z + Math.cos(car.yaw) * CAM_LOOK_AHEAD
      );
      camera.position.copy(tmpCam);
      camera.lookAt(tmpLook);

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerUp);
      renderer.domElement.removeEventListener("lostpointercapture", onPointerUp);
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose?.();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            mat.map?.dispose?.();
            mat.dispose?.();
          }
        }
      });
      if (scene.background?.dispose) scene.background.dispose();
      if (scene.environment?.dispose) scene.environment.dispose();
    };
  }, [phase]);

  if (phase === "title") {
    return (
      <button
        type="button"
        onClick={() => setPhase("drive")}
        aria-label="Start Grand Theft Daddy"
        style={{
          position: "absolute",
          inset: 0,
          border: "none",
          padding: 0,
          margin: 0,
          cursor: "pointer",
          background: "#070406",
          overflow: "hidden",
        }}
      >
        <img
          src={openingArt}
          alt="Grand Theft Daddy"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "contain",
            objectPosition: "center",
            display: "block",
            pointerEvents: "none",
          }}
        />
      </button>
    );
  }

  return (
    <div style={{ position: "absolute", inset: 0, background: "#070406" }}>
      <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />
      {status ? (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: "45%",
            textAlign: "center",
            color: "#fff",
            fontSize: "1rem",
            letterSpacing: "0.04em",
            pointerEvents: "none",
          }}
        >
          {status}
        </div>
      ) : (
        <div
          style={{
            position: "absolute",
            left: 16,
            bottom: 16,
            color: "rgba(255,255,255,0.78)",
            fontSize: "0.8rem",
            letterSpacing: "0.03em",
            pointerEvents: "none",
          }}
        >
          WASD drive · drag mouse to look · release to return
        </div>
      )}
    </div>
  );
}
