import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import figureUrl from "../little-lad-figure.jpg";
import headTextureUrl from "../little-lad-head-noglasses.png";
import { UI } from "../../utils/uiThemeTokens.js";
import { defaultLandmarks, imageUvToMeshUv } from "./landmarks.js";
import { defaultSculptParams, cloneParams } from "./sculptParams.js";
import { createHeadGeometry, createManualDeltas } from "./createHeadGeometry.js";
import { applyHeadDeform } from "./deformEngine.js";
import { applyBrush } from "./brushEngine.js";
import SculptPanel from "./SculptPanel.jsx";
import LandmarkEditor from "./LandmarkEditor.jsx";
import {
  serializeConfig,
  saveLocal,
  loadLocal,
} from "./storage.js";
import { analyzeSourceImage } from "./autoSculpt/analyzeFace.js";
import { analyzeHeuristic } from "./autoSculpt/heuristicAnalysis.js";
import { runOptimisation } from "./autoSculpt/optimiser.js";
import { captureHeadSnapshots, downloadSnapshots } from "./autoSculpt/snapshots.js";
import {
  buildAutoPreset,
  saveAutoPresetLocal,
  loadAutoPresetLocal,
  applyPresetToState,
} from "./autoSculpt/presets.js";
import autoSculptedPreset from "./autoSculpt/autoSculpted.preset.json";

const PAGE_TEXT = UI.pageText;
const HEAD_Y = 1.45;

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

const VIEW_PRESETS = {
  front: { yaw: Math.PI, pitch: 0.05, dist: 0.55 },
  left: { yaw: Math.PI * 0.5, pitch: 0.05, dist: 0.55 },
  right: { yaw: -Math.PI * 0.5, pitch: 0.05, dist: 0.55 },
  threeQuarter: { yaw: Math.PI * 0.78, pitch: 0.12, dist: 0.6 },
  rear: { yaw: 0, pitch: 0.05, dist: 0.55 },
  free: null,
};

export default function HeadSculptStudio() {
  const hostRef = useRef(null);
  const apiRef = useRef({});
  const [status, setStatus] = useState("Building head…");
  const [params, setParams] = useState(() => cloneParams(defaultSculptParams()));
  const [landmarks, setLandmarks] = useState(() => defaultLandmarks());
  const [brush, setBrush] = useState({
    enabled: false,
    tool: "pull",
    radius: 0.04,
    strength: 0.8,
    softness: 0.9,
    symmetry: true,
  });
  const [preview, setPreview] = useState({
    view: "threeQuarter",
    wireframe: false,
    showTexture: true,
    grey: false,
    showLandmarks: false,
    showBase: false,
  });
  const [textureUrl, setTextureUrl] = useState(null);
  const [autoState, setAutoState] = useState({
    running: false,
    iteration: 0,
    maxIterations: 80,
    precision: 2,
    currentMatch: 0,
    bestMatch: 0,
    status: "",
  });
  const autoStopRef = useRef({ stop: false });
  const bestAutoRef = useRef(null);
  const historyRef = useRef([]);
  const historyIndexRef = useRef(-1);
  const paramsRef = useRef(params);
  const landmarksRef = useRef(landmarks);
  const brushRef = useRef(brush);
  const previewRef = useRef(preview);
  paramsRef.current = params;
  landmarksRef.current = landmarks;
  brushRef.current = brush;
  previewRef.current = preview;

  const pushHistory = useCallback((snapshot) => {
    const h = historyRef.current.slice(0, historyIndexRef.current + 1);
    h.push(snapshot);
    if (h.length > 40) h.shift();
    historyRef.current = h;
    historyIndexRef.current = h.length - 1;
  }, []);

  const snapshotNow = useCallback(() => {
    const manual = apiRef.current.manualDeltas;
    return {
      params: cloneParams(paramsRef.current),
      landmarks: JSON.parse(JSON.stringify(landmarksRef.current)),
      manualDeltas: manual ? Array.from(manual) : [],
    };
  }, []);

  const rebuildFromState = useCallback(() => {
    const api = apiRef.current;
    if (!api.geometry) return;
    applyHeadDeform({
      geometry: api.geometry,
      basePositions: api.basePositions,
      baseNormals: api.baseNormals,
      uvs: api.uvs,
      landmarks: landmarksRef.current,
      params: paramsRef.current,
      manualDeltas: api.manualDeltas,
    });
    if (api.baseMesh && api.geometry) {
      // keep base sphere in sync size only
    }
  }, []);

  useEffect(() => {
    rebuildFromState();
  }, [params, landmarks, rebuildFromState]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    let disposed = false;
    let raf = 0;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#1a1f28");
    const camera = new THREE.PerspectiveCamera(45, 1, 0.001, 50);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.1));
    const key = new THREE.DirectionalLight(0xfff0dd, 1.3);
    key.position.set(2, 3, 4);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x88aaff, 0.35);
    fill.position.set(-3, 1, -2);
    scene.add(fill);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(2.5, 48),
      new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    scene.add(ground);

    let camYaw = VIEW_PRESETS.threeQuarter.yaw;
    let camPitch = VIEW_PRESETS.threeQuarter.pitch;
    let camDist = VIEW_PRESETS.threeQuarter.dist;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let sculpting = false;
    const hit = new THREE.Vector3();
    const hitN = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const target = new THREE.Vector3(0, HEAD_Y, 0);
    const brushHelper = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0x66ccff, wireframe: true, transparent: true, opacity: 0.65 })
    );
    brushHelper.visible = false;
    scene.add(brushHelper);

    const landmarkGroup = new THREE.Group();
    scene.add(landmarkGroup);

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

    function setViewPreset(id) {
      const preset = VIEW_PRESETS[id];
      if (!preset) return;
      camYaw = preset.yaw;
      camPitch = preset.pitch;
      camDist = preset.dist;
    }

    function updateMaterials() {
      const api = apiRef.current;
      const prev = previewRef.current;
      if (!api.headMat) return;
      api.headMat.wireframe = Boolean(prev.wireframe);
      api.headMat.map = prev.showTexture && !prev.grey ? api.texture : null;
      api.headMat.color.set(prev.grey || !prev.showTexture ? 0xb0b0b0 : 0xffffff);
      api.headMat.needsUpdate = true;
      if (api.baseMesh) api.baseMesh.visible = Boolean(prev.showBase);
      landmarkGroup.visible = Boolean(prev.showLandmarks);
    }

    function rebuildLandmarkMarkers() {
      while (landmarkGroup.children.length) {
        const c = landmarkGroup.children[0];
        landmarkGroup.remove(c);
        c.geometry?.dispose?.();
        c.material?.dispose?.();
      }
      const api = apiRef.current;
      if (!api.uvs || !api.geometry) return;
      const lm = landmarksRef.current;
      const posAttr = api.geometry.attributes.position;
      Object.entries(lm).forEach(([, uvImg]) => {
        const uv = imageUvToMeshUv(uvImg.u, uvImg.v);
        // Find closest vertex UV (mesh space)
        let best = 0;
        let bestD = Infinity;
        for (let i = 0; i < api.uvs.length / 2; i += 1) {
          const du = api.uvs[i * 2] - uv.u;
          const dv = api.uvs[i * 2 + 1] - uv.v;
          const d = du * du + dv * dv;
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(0.004, 10, 8),
          new THREE.MeshBasicMaterial({ color: 0xe2b23a })
        );
        m.position.set(posAttr.getX(best), posAttr.getY(best) + HEAD_Y, posAttr.getZ(best));
        landmarkGroup.add(m);
      });
    }

    function rebuildMesh(resolution) {
      const api = apiRef.current;
      if (api.headMesh) {
        scene.remove(api.headMesh);
        api.geometry?.dispose?.();
      }
      if (api.baseMesh) {
        scene.remove(api.baseMesh);
        api.baseGeometry?.dispose?.();
      }
      const built = createHeadGeometry(resolution, 0.135);
      const mat = new THREE.MeshStandardMaterial({
        map: api.texture,
        roughness: 0.65,
        metalness: 0.05,
        transparent: true,
        alphaTest: 0.04,
      });
      const mesh = new THREE.Mesh(built.geometry, mat);
      mesh.position.y = HEAD_Y;
      mesh.castShadow = true;
      scene.add(mesh);

      const baseGeo = built.geometry.clone();
      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x667788,
        wireframe: true,
        transparent: true,
        opacity: 0.35,
      });
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.position.y = HEAD_Y;
      baseMesh.visible = false;
      scene.add(baseMesh);

      const manual = createManualDeltas(built.vertexCount);
      apiRef.current = {
        ...api,
        geometry: built.geometry,
        basePositions: built.basePositions,
        baseNormals: built.baseNormals,
        uvs: built.uvs,
        manualDeltas: manual,
        headMesh: mesh,
        headMat: mat,
        baseMesh,
        baseGeometry: baseGeo,
      };
      applyHeadDeform({
        geometry: built.geometry,
        basePositions: built.basePositions,
        baseNormals: built.baseNormals,
        uvs: built.uvs,
        landmarks: landmarksRef.current,
        params: paramsRef.current,
        manualDeltas: manual,
      });
      updateMaterials();
      rebuildLandmarkMarkers();
    }

    loadImage(headTextureUrl)
      .then((img) => {
        if (disposed) return;
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.flipY = false;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.needsUpdate = true;
        const url = canvas.toDataURL("image/png");
        setTextureUrl(url);
        apiRef.current.texture = texture;
        rebuildMesh(paramsRef.current.advanced.meshResolution);
        // Initial history snapshot after auto sculpt defaults
        pushHistory(snapshotNow());
        setStatus("");
      })
      .catch(() => setStatus("Failed to load head image."));

    apiRef.current.rebuildMesh = rebuildMesh;
    apiRef.current.setViewPreset = setViewPreset;
    apiRef.current.updateMaterials = updateMaterials;
    apiRef.current.rebuildLandmarkMarkers = rebuildLandmarkMarkers;
    apiRef.current.getHeadMesh = () => apiRef.current.headMesh;
    apiRef.current.scene = scene;
    apiRef.current.renderer = renderer;
    apiRef.current.captureSnapshots = async () => {
      const api = apiRef.current;
      return captureHeadSnapshots({
        renderer,
        scene,
        headMesh: api.headMesh,
        headMat: api.headMat,
        texture: api.texture,
        headY: HEAD_Y,
      });
    };

    const onPointerDown = (e) => {
      if (e.button !== 0 && e.button !== 2) return;
      if (brushRef.current.enabled) {
        sculpting = true;
        paint(e);
        return;
      }
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      previewRef.current = { ...previewRef.current, view: "free" };
      setPreview((p) => ({ ...p, view: "free" }));
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };
    const onPointerMove = (e) => {
      if (sculpting && brushRef.current.enabled) {
        paint(e);
        return;
      }
      if (!dragging) return;
      camYaw -= (e.clientX - lastX) * 0.005;
      camPitch += (e.clientY - lastY) * 0.005;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerUp = (e) => {
      if (sculpting) {
        sculpting = false;
        pushHistory(snapshotNow());
      }
      dragging = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };
    function paint(e) {
      const api = apiRef.current;
      if (!api.headMesh) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(api.headMesh, false);
      if (!hits.length) {
        brushHelper.visible = false;
        return;
      }
      const h = hits[0];
      hit.copy(h.point);
      hitN.copy(h.face.normal).transformDirection(api.headMesh.matrixWorld).normalize();
      // Convert hit to mesh local
      const localPoint = api.headMesh.worldToLocal(h.point.clone());
      const inv = new THREE.Matrix3().setFromMatrix4(
        new THREE.Matrix4().copy(api.headMesh.matrixWorld).invert()
      );
      const localNormal = hitN.clone().applyMatrix3(inv).normalize();

      const b = brushRef.current;
      brushHelper.visible = true;
      brushHelper.position.copy(h.point);
      brushHelper.scale.setScalar(b.radius);

      const pos = api.geometry.attributes.position;
      const current = pos.array;
      applyBrush({
        tool: b.tool,
        hitPoint: localPoint,
        hitNormal: localNormal,
        basePositions: api.basePositions,
        currentPositions: current,
        manualDeltas: api.manualDeltas,
        radius: b.radius,
        strength: b.strength,
        softness: b.softness,
        symmetry: b.symmetry || paramsRef.current.advanced.symmetry,
      });
      applyHeadDeform({
        geometry: api.geometry,
        basePositions: api.basePositions,
        baseNormals: api.baseNormals,
        uvs: api.uvs,
        landmarks: landmarksRef.current,
        params: paramsRef.current,
        manualDeltas: api.manualDeltas,
      });
      rebuildLandmarkMarkers();
    }

    const onWheel = (e) => {
      e.preventDefault();
      camDist *= Math.exp(e.deltaY * 0.0018);
      if (!Number.isFinite(camDist) || Math.abs(camDist) < 1e-4) camDist = 1e-4 * Math.sign(e.deltaY || 1);
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });
    renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());

    const tick = () => {
      if (disposed) return;
      raf = requestAnimationFrame(tick);
      const prev = previewRef.current;
      if (prev.view !== "free" && VIEW_PRESETS[prev.view]) {
        const preset = VIEW_PRESETS[prev.view];
        camYaw = preset.yaw;
        camPitch = preset.pitch;
        // keep user zoom if they wheeled; only set dist when switching — handled in setPreview
      }
      updateMaterials();
      const back = camDist * Math.cos(camPitch);
      const lift = camDist * Math.sin(camPitch);
      camera.near = Math.min(0.001, Math.max(0.00005, Math.abs(camDist) * 0.02));
      camera.far = Math.max(40, Math.abs(camDist) * 30);
      camera.updateProjectionMatrix();
      camera.position.set(
        target.x + Math.sin(camYaw) * back,
        target.y + lift,
        target.z + Math.cos(camYaw) * back
      );
      camera.lookAt(target);
      if (!brushRef.current.enabled) brushHelper.visible = false;
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      renderer.dispose();
      scene.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => {
            m.map?.dispose?.();
            m.dispose?.();
          });
        }
      });
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };
  }, [pushHistory, snapshotNow]);

  // Rebuild mesh when resolution changes.
  const resolution = params.advanced.meshResolution;
  useEffect(() => {
    if (apiRef.current.rebuildMesh) {
      apiRef.current.rebuildMesh(resolution);
    }
  }, [resolution]);

  useEffect(() => {
    apiRef.current.rebuildLandmarkMarkers?.();
  }, [landmarks, preview.showLandmarks]);

  useEffect(() => {
    if (preview.view !== "free") apiRef.current.setViewPreset?.(preview.view);
  }, [preview.view]);

  const onResetGroup = (group) => {
    const defaults = defaultSculptParams();
    setParams((p) => ({ ...p, [group]: defaults[group] }));
    pushHistory(snapshotNow());
  };

  const onResetAll = () => {
    setParams(defaultSculptParams());
    setLandmarks(defaultLandmarks());
    const api = apiRef.current;
    if (api.manualDeltas) api.manualDeltas.fill(0);
    rebuildFromState();
    pushHistory(snapshotNow());
  };

  const onResetManual = () => {
    const api = apiRef.current;
    if (api.manualDeltas) api.manualDeltas.fill(0);
    rebuildFromState();
    pushHistory(snapshotNow());
  };

  const onUndo = () => {
    if (historyIndexRef.current <= 0) return;
    historyIndexRef.current -= 1;
    const snap = historyRef.current[historyIndexRef.current];
    if (!snap) return;
    setParams(cloneParams(snap.params));
    setLandmarks(JSON.parse(JSON.stringify(snap.landmarks)));
    const api = apiRef.current;
    if (api.manualDeltas && snap.manualDeltas?.length === api.manualDeltas.length) {
      api.manualDeltas.set(snap.manualDeltas);
    }
  };

  const onRedo = () => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    historyIndexRef.current += 1;
    const snap = historyRef.current[historyIndexRef.current];
    if (!snap) return;
    setParams(cloneParams(snap.params));
    setLandmarks(JSON.parse(JSON.stringify(snap.landmarks)));
    const api = apiRef.current;
    if (api.manualDeltas && snap.manualDeltas?.length === api.manualDeltas.length) {
      api.manualDeltas.set(snap.manualDeltas);
    }
  };

  const configNow = () =>
    serializeConfig({
      params,
      landmarks,
      manualDeltas: apiRef.current.manualDeltas,
      textureAdjust: {},
    });

  const applyAnalysis = (analysis) => {
    setLandmarks(analysis.landmarks);
    setParams(analysis.params);
    pushHistory({
      params: cloneParams(analysis.params),
      landmarks: JSON.parse(JSON.stringify(analysis.landmarks)),
      manualDeltas: apiRef.current.manualDeltas ? Array.from(apiRef.current.manualDeltas) : [],
    });
  };

  const persistAutoPreset = (nextParams, nextLandmarks, meta) => {
    const preset = buildAutoPreset({
      params: nextParams,
      landmarks: nextLandmarks,
      manualDeltas: apiRef.current.manualDeltas,
      meta,
    });
    saveAutoPresetLocal(preset);
    return preset;
  };

  const onAnalyse = async () => {
    setAutoState((s) => ({ ...s, status: "Analysing…" }));
    try {
      const img = await loadImage(textureUrl || figureUrl);
      const analysis = await analyzeSourceImage(img);
      applyAnalysis(analysis);
      setAutoState((s) => ({
        ...s,
        status: `Analysis: ${analysis.source}`,
      }));
    } catch {
      const analysis = analyzeHeuristic();
      applyAnalysis(analysis);
      setAutoState((s) => ({ ...s, status: "Analysis: heuristic fallback" }));
    }
  };

  const onGeneratePreset = async () => {
    const analysis = analyzeHeuristic();
    applyAnalysis(analysis);
    persistAutoPreset(analysis.params, analysis.landmarks, {
      source: analysis.source,
      phase: "initial",
    });
    setAutoState((s) => ({ ...s, status: "Initial preset applied" }));
  };

  const onRunOptimisation = async () => {
    if (autoState.running) return;
    autoStopRef.current.stop = false;
    setAutoState((s) => ({ ...s, running: true, status: "Optimising…", iteration: 0 }));
    try {
      const result = await runOptimisation({
        initialParams: paramsRef.current,
        landmarks: landmarksRef.current,
        targetMeasurements: analyzeHeuristic().measurements,
        maxIterations: autoState.maxIterations,
        precision: autoState.precision,
        state: autoStopRef.current,
        onProgress: (p) => {
          bestAutoRef.current = {
            params: p.params,
            landmarks: landmarksRef.current,
            matchScore: p.bestMatch,
          };
          setAutoState((s) => ({
            ...s,
            iteration: p.iteration,
            currentMatch: p.currentMatch ?? p.matchScore,
            bestMatch: Math.max(s.bestMatch, p.bestMatch ?? 0),
            status: p.phase || "optimising",
          }));
          if (p.phase?.startsWith("accept:") || p.phase === "done") {
            setParams(cloneParams(p.params));
          }
        },
      });
      setParams(cloneParams(result.params));
      bestAutoRef.current = {
        params: result.params,
        landmarks: landmarksRef.current,
        matchScore: result.matchScore,
      };
      persistAutoPreset(result.params, landmarksRef.current, {
        source: "optimiser",
        iterations: result.iteration,
        matchScore: result.matchScore,
        score: result.score,
        parts: result.parts,
      });
      setAutoState((s) => ({
        ...s,
        running: false,
        iteration: result.iteration,
        currentMatch: result.matchScore,
        bestMatch: Math.max(s.bestMatch, result.matchScore),
        status: `Done · match ${result.matchScore.toFixed(1)}`,
      }));
      pushHistory(snapshotNow());
    } catch (err) {
      setAutoState((s) => ({
        ...s,
        running: false,
        status: err?.message || "Optimisation failed",
      }));
    }
  };

  const onRestoreBest = () => {
    const best = bestAutoRef.current || applyPresetToState(loadAutoPresetLocal());
    if (!best?.params) {
      setAutoState((s) => ({ ...s, status: "No best result yet" }));
      return;
    }
    setParams(cloneParams(best.params));
    if (best.landmarks) setLandmarks(JSON.parse(JSON.stringify(best.landmarks)));
    setAutoState((s) => ({ ...s, status: "Restored best" }));
  };

  const onCaptureSnapshots = async () => {
    setAutoState((s) => ({ ...s, status: "Capturing snapshots…" }));
    try {
      const snaps = await apiRef.current.captureSnapshots?.();
      if (!snaps || !Object.keys(snaps).length) {
        setAutoState((s) => ({ ...s, status: "Snapshot capture unavailable" }));
        return;
      }
      downloadSnapshots(snaps, "auto-sculpt");
      setAutoState((s) => ({
        ...s,
        status: `Captured ${Object.keys(snaps).length} views (downloads)`,
      }));
    } catch (err) {
      setAutoState((s) => ({ ...s, status: err?.message || "Capture failed" }));
    }
  };

  const onLoadAutoPreset = () => {
    const existing = loadLocal();
    if (existing && !window.confirm("Load Auto Sculpted preset? This will replace the current sculpt (your Save slot is unchanged).")) {
      return;
    }
    const preset = loadAutoPresetLocal() || (autoSculptedPreset?.params ? autoSculptedPreset : null);
    const applied = applyPresetToState(preset);
    if (!applied) {
      setAutoState((s) => ({ ...s, status: "No Auto Sculpted preset" }));
      return;
    }
    setParams(applied.params);
    setLandmarks(applied.landmarks);
    const api = apiRef.current;
    if (api.manualDeltas) {
      api.manualDeltas.fill(0);
      if (applied.manualDeltas?.length) {
        api.manualDeltas.set(applied.manualDeltas.slice(0, api.manualDeltas.length));
      }
    }
    setAutoState((s) => ({ ...s, status: "Loaded Auto Sculpted" }));
  };

  return (
    <div style={{ position: "absolute", inset: 0, background: "#1a1f28" }}>
      <div ref={hostRef} style={{ position: "absolute", inset: 0, right: 332 }} />
      <SculptPanel
        params={params}
        onChange={setParams}
        onCommit={() => pushHistory(snapshotNow())}
        preview={preview}
        onPreviewChange={setPreview}
        onResetGroup={onResetGroup}
        onUndo={onUndo}
        onRedo={onRedo}
        onSave={() => {
          saveLocal(configNow());
          setStatus("Saved locally.");
          setTimeout(() => setStatus(""), 1200);
        }}
        onLoad={() => {
          const cfg = loadLocal();
          if (!cfg) {
            setStatus("No save found.");
            return;
          }
          setParams(cloneParams(cfg.params));
          setLandmarks(cfg.landmarks || defaultLandmarks());
          const api = apiRef.current;
          if (api.manualDeltas && cfg.manualDeltas?.length === api.manualDeltas.length) {
            api.manualDeltas.set(cfg.manualDeltas);
          }
          setStatus("Loaded.");
          setTimeout(() => setStatus(""), 1200);
        }}
      />
      <LandmarkEditor
        textureUrl={textureUrl}
        landmarks={landmarks}
        onChange={setLandmarks}
        onCommit={() => pushHistory(snapshotNow())}
      />
      <div
        style={{
          position: "absolute",
          left: 12,
          bottom: 12,
          zIndex: 5,
          color: PAGE_TEXT,
          fontSize: "0.8rem",
          textShadow: "0 1px 6px #000",
          pointerEvents: "none",
        }}
      >
        Drag to orbit · Wheel to zoom
        {status ? ` · ${status}` : ""}
      </div>
    </div>
  );
}
