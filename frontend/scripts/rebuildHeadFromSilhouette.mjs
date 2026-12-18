/**
 * Rebuild head from 2D silhouette/shadow, render textured+shadow comparisons, save preset.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const snapDir = path.join(root, "src/sandpit/headSculpt/snapshots");
const outPreset = path.join(root, "src/sandpit/headSculpt/autoSculpt/autoSculpted.preset.json");

async function load(rel) {
  return import(pathToFileURL(path.join(root, rel)).href);
}

async function main() {
  fs.mkdirSync(snapDir, { recursive: true });

  const { createHeadGeometry, createManualDeltas } = await load(
    "src/sandpit/headSculpt/createHeadGeometry.js"
  );
  const { applyHeadDeform } = await load("src/sandpit/headSculpt/deformEngine.js");
  const { defaultLandmarks } = await load("src/sandpit/headSculpt/landmarks.js");
  const { defaultSculptParams, cloneParams } = await load("src/sandpit/headSculpt/sculptParams.js");
  const { buildSilhouetteProfile } = await load("src/sandpit/headSculpt/autoSculpt/silhouetteData.js");
  const { softRenderHead, silhouetteIoU } = await load("src/sandpit/headSculpt/autoSculpt/softRender.js");
  const { buildAutoPreset } = await load("src/sandpit/headSculpt/autoSculpt/presets.js");
  const { paramsFromLandmarks } = await load("src/sandpit/headSculpt/autoSculpt/heuristicAnalysis.js");

  const cropPath = path.join(snapDir, "source-head-crop.png");
  const { data, info } = await sharp(cropPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const silhouette = buildSilhouetteProfile({
    data,
    width: info.width,
    height: info.height,
    channels: 4,
  });
  const tex = { data, width: info.width, height: info.height };

  const landmarks = defaultLandmarks();
  let params = paramsFromLandmarks(landmarks);
  params.advanced.meshResolution = 112;
  params.advanced.silhouetteFit = 0.92;
  params.advanced.shadeDepth = 0.032;
  params.head.width = 1.02;
  params.head.height = 1.1;
  params.head.depth = 1.06;
  params.head.skullRoundness = 0.35;
  params.head.foreheadProjection = 0.006;
  params.nose.projection = 0.034;
  params.nose.bridgeHeight = 0.018;
  params.eyes.socketDepth = -0.03;
  params.eyes.browProminence = 0.014;
  params.cheeks.prominence = 0.016;
  params.jaw.chinProjection = 0.018;

  // Coarse search on silhouetteFit / head size for best IoU
  let best = { iou: -1, params: cloneParams(params) };
  const trials = [];
  for (const fit of [0.75, 0.85, 0.92, 0.98]) {
    for (const w of [0.98, 1.02, 1.06]) {
      for (const h of [1.05, 1.1, 1.14]) {
        trials.push({ fit, w, h });
      }
    }
  }

  for (const t of trials) {
    const p = cloneParams(params);
    p.advanced.silhouetteFit = t.fit;
    p.head.width = t.w;
    p.head.height = t.h;
    const built = createHeadGeometry(96, 0.135);
    applyHeadDeform({
      geometry: built.geometry,
      basePositions: built.basePositions,
      baseNormals: built.baseNormals,
      uvs: built.uvs,
      landmarks,
      params: p,
      manualDeltas: createManualDeltas(built.vertexCount),
      silhouette,
    });
    const idx = built.geometry.index;
    const rendered = softRenderHead({
      positions: built.geometry.attributes.position.array,
      uvs: built.uvs,
      index: idx ? idx.array : null,
      vertexCount: built.vertexCount,
      texture: null,
      mode: "silhouette",
      size: 256,
      yaw: Math.PI,
      halfExtent: 0.165,
    });
    const iou = silhouetteIoU(rendered.buffer, 256, silhouette.mask, silhouette.width, silhouette.height);
    if (iou > best.iou) best = { iou, params: cloneParams(p) };
    built.geometry.dispose();
  }

  console.log("Best silhouette IoU", best.iou.toFixed(4));
  params = best.params;

  // Final high-res build
  const built = createHeadGeometry(params.advanced.meshResolution, 0.135);
  applyHeadDeform({
    geometry: built.geometry,
    basePositions: built.basePositions,
    baseNormals: built.baseNormals,
    uvs: built.uvs,
    landmarks,
    params,
    manualDeltas: createManualDeltas(built.vertexCount),
    silhouette,
  });

  const idx = built.geometry.index;
  const common = {
    positions: built.geometry.attributes.position.array,
    uvs: built.uvs,
    index: idx ? idx.array : null,
    vertexCount: built.vertexCount,
    size: 512,
    halfExtent: 0.165,
  };

  const views = [
    ["front", Math.PI],
    ["left45", Math.PI * 0.75],
    ["right45", Math.PI * 1.25],
    ["left", Math.PI * 0.5],
    ["right", -Math.PI * 0.5],
  ];

  for (const [name, yaw] of views) {
    for (const mode of ["textured", "grey", "silhouette"]) {
      const r = softRenderHead({
        ...common,
        texture: mode === "textured" ? tex : null,
        mode,
        yaw,
      });
      const file = path.join(snapDir, `match-${name}-${mode}.png`);
      await sharp(r.buffer, { raw: { width: 512, height: 512, channels: 4 } }).png().toFile(file);
    }
  }

  // Side-by-side: source | textured | silhouette shadow | grey
  const source = await sharp(cropPath).resize(512, 512).png().toBuffer();
  const texFront = await sharp(path.join(snapDir, "match-front-textured.png")).png().toBuffer();
  const silFront = await sharp(path.join(snapDir, "match-front-silhouette.png")).png().toBuffer();
  const greyFront = await sharp(path.join(snapDir, "match-front-grey.png")).png().toBuffer();
  const srcSil = await sharp(path.join(snapDir, "source-silhouette.png")).resize(512, 512).png().toBuffer();

  await sharp({
    create: { width: 1536, height: 1024, channels: 3, background: { r: 16, g: 18, b: 22 } },
  })
    .composite([
      { input: source, left: 0, top: 0 },
      { input: texFront, left: 512, top: 0 },
      { input: greyFront, left: 1024, top: 0 },
      { input: srcSil, left: 0, top: 512 },
      { input: silFront, left: 512, top: 512 },
    ])
    .png()
    .toFile(path.join(snapDir, "COMPARE-source-vs-3d.png"));

  const preset = buildAutoPreset({
    params,
    landmarks,
    manualDeltas: [],
    meta: {
      source: "silhouette+shadow+landmarks",
      silhouetteIoU: best.iou,
      createdAt: Date.now(),
    },
  });
  fs.writeFileSync(outPreset, JSON.stringify(preset, null, 2));
  fs.writeFileSync(
    path.join(snapDir, "match-summary.json"),
    JSON.stringify({ silhouetteIoU: best.iou, params, landmarks }, null, 2)
  );

  console.log("Wrote COMPARE-source-vs-3d.png and preset IoU=", best.iou.toFixed(4));
  built.geometry.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
