import * as THREE from "three";

export const SNAPSHOT_VIEWS = {
  front: { yaw: Math.PI, pitch: 0.02, label: "front" },
  left45: { yaw: Math.PI * 0.75, pitch: 0.05, label: "left45" },
  right45: { yaw: Math.PI * 1.25, pitch: 0.05, label: "right45" },
  left: { yaw: Math.PI * 0.5, pitch: 0.02, label: "left" },
  right: { yaw: -Math.PI * 0.5, pitch: 0.02, label: "right" },
  rear: { yaw: 0, pitch: 0.02, label: "rear" },
};

/**
 * Capture orthographic-style framed snapshots of the head mesh.
 * Returns { viewId_textured: dataURL, viewId_grey: dataURL, ... }
 */
export async function captureHeadSnapshots({
  renderer,
  scene,
  headMesh,
  headMat,
  texture,
  headY = 1.45,
  size = 512,
  dist = 0.42,
}) {
  if (!renderer || !scene || !headMesh || !headMat) return {};

  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevPixelRatio = renderer.getPixelRatio();
  const prevBg = scene.background;

  const camera = new THREE.OrthographicCamera(-0.2, 0.2, 0.22, -0.22, 0.01, 20);
  const target = new THREE.Vector3(0, headY, 0);

  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  scene.background = new THREE.Color("#2a3038");

  const out = {};
  const modes = [
    { suffix: "textured", map: texture, color: 0xffffff, grey: false },
    { suffix: "grey", map: null, color: 0xb0b0b0, grey: true },
  ];

  for (const [viewId, view] of Object.entries(SNAPSHOT_VIEWS)) {
    const back = dist * Math.cos(view.pitch);
    const lift = dist * Math.sin(view.pitch);
    camera.position.set(
      target.x + Math.sin(view.yaw) * back,
      target.y + lift,
      target.z + Math.cos(view.yaw) * back
    );
    camera.lookAt(target);
    camera.updateProjectionMatrix();

    for (const mode of modes) {
      headMat.map = mode.map;
      headMat.color.set(mode.color);
      headMat.wireframe = false;
      headMat.needsUpdate = true;
      renderer.render(scene, camera);
      out[`${view.label}_${mode.suffix}`] = renderer.domElement.toDataURL("image/png");
    }
  }

  // restore
  headMat.map = texture;
  headMat.color.set(0xffffff);
  headMat.needsUpdate = true;
  scene.background = prevBg;
  renderer.setPixelRatio(prevPixelRatio);
  renderer.setSize(prevSize.x || 1, prevSize.y || 1, false);

  return out;
}

/** Trigger browser downloads for each snapshot (dev convenience). */
export function downloadSnapshots(snapshots, prefix = "head-sculpt") {
  Object.entries(snapshots).forEach(([name, dataUrl], i) => {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${prefix}-${name}.png`;
    setTimeout(() => a.click(), i * 80);
  });
}

/** Convert dataURL map → Blob map. */
export async function snapshotsToBlobs(snapshots) {
  const out = {};
  for (const [k, dataUrl] of Object.entries(snapshots)) {
    const res = await fetch(dataUrl);
    out[k] = await res.blob();
  }
  return out;
}
