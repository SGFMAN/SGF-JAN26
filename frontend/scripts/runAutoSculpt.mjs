/**
 * Offline Auto Sculpt runner — landmark heuristics + coordinate-descent optimisation.
 * Writes Auto Sculpted preset + summary into headSculpt/autoSculpt/.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "src/sandpit/headSculpt/autoSculpt");
const snapDir = path.join(root, "src/sandpit/headSculpt/snapshots");

async function loadModule(rel) {
  return import(pathToFileURL(path.join(root, rel)).href);
}

async function main() {
  fs.mkdirSync(snapDir, { recursive: true });

  const { heuristicLandmarksFromAnalysis, paramsFromLandmarks, measureLandmarks } =
    await loadModule("src/sandpit/headSculpt/autoSculpt/heuristicAnalysis.js");
  const { runOptimisation } = await loadModule("src/sandpit/headSculpt/autoSculpt/optimiser.js");
  const { buildAutoPreset } = await loadModule("src/sandpit/headSculpt/autoSculpt/presets.js");
  const { matchScoreFromTotal } = await loadModule("src/sandpit/headSculpt/autoSculpt/score.js");
  const { createHeadGeometry, createManualDeltas } = await loadModule(
    "src/sandpit/headSculpt/createHeadGeometry.js"
  );
  const { applyHeadDeform } = await loadModule("src/sandpit/headSculpt/deformEngine.js");
  const { meshPointAtLandmark, projectFrontToImageUv } = await loadModule(
    "src/sandpit/headSculpt/autoSculpt/score.js"
  );

  const landmarks = heuristicLandmarksFromAnalysis();
  const initialParams = paramsFromLandmarks(landmarks);
  const measurements = measureLandmarks(landmarks);

  console.log("Source analysis: heuristic (offline)");
  console.log("Measurements:", measurements);

  const start = Date.now();
  const result = await runOptimisation({
    initialParams,
    landmarks,
    targetMeasurements: measurements,
    maxIterations: 160,
    precision: 3,
    onProgress: (p) => {
      if (p.phase === "start" || p.phase === "done" || p.iteration % 15 === 0) {
        console.log(
          `[${p.iteration}/${p.maxIterations}] ${p.phase} match=${p.matchScore.toFixed(1)} score=${p.score.toFixed(4)}`
        );
      }
    },
  });

  const preset = buildAutoPreset({
    params: result.params,
    landmarks,
    manualDeltas: [],
    meta: {
      source: "heuristic+optimiser",
      iterations: result.iteration,
      matchScore: result.matchScore,
      score: result.score,
      parts: result.parts,
      durationMs: Date.now() - start,
    },
  });

  const presetPath = path.join(outDir, "autoSculpted.preset.json");
  fs.writeFileSync(presetPath, JSON.stringify(preset, null, 2));
  console.log("Wrote", presetPath);

  // Geometry sample dump for silhouette / depth checks
  const built = createHeadGeometry(96, 0.135);
  const manual = createManualDeltas(built.vertexCount);
  applyHeadDeform({
    geometry: built.geometry,
    basePositions: built.basePositions,
    baseNormals: built.baseNormals,
    uvs: built.uvs,
    landmarks,
    params: result.params,
    manualDeltas: manual,
  });
  const pos = built.geometry.attributes.position.array;
  const keys = ["eyeL", "eyeR", "noseTip", "chin", "cheekL", "cheekR", "forehead", "lipLower"];
  const samples = {};
  for (const k of keys) {
    const pt = meshPointAtLandmark(built.basePositions, pos, built.uvs, landmarks[k]);
    const proj = projectFrontToImageUv(pt.x, pt.y, pt.z);
    samples[k] = { x: pt.x, y: pt.y, z: pt.z, proj };
  }

  const noseProj =
    samples.cheekL && samples.noseTip
      ? (samples.cheekL.z + samples.cheekR.z) * 0.5 - samples.noseTip.z
      : null;
  const socketRecess =
    samples.eyeL && samples.cheekL
      ? samples.eyeL.z - (samples.cheekL.z + samples.cheekR.z) * 0.5
      : null;

  const summary = {
    iterations: result.iteration,
    matchScore: result.matchScore,
    score: result.score,
    parts: result.parts,
    durationMs: Date.now() - start,
    initialMatch: matchScoreFromTotal(
      (await loadModule("src/sandpit/headSculpt/autoSculpt/optimiser.js")).evaluate(
        initialParams,
        landmarks,
        measurements,
        72
      ).total
    ),
    anatomy: { noseProj, socketRecess },
    landmarkProjections: samples,
    remainingLimitations: [
      "Offline run uses heuristic landmarks (MediaPipe runs in-browser Auto Sculpt).",
      "Side/rear depth estimated from anatomical priors, not photo evidence.",
      "Glasses/mustache may bias perceived lip and eye contours — refine manually.",
      "Hair volume is texture-only; skull width may need manual temple/cheek tweaks.",
    ],
    manualRefinementHints: [
      "Nose projection & bridge if profile looks flat or beak-like",
      "Eye socket depth with texture off (grey material)",
      "Jaw width vs hair silhouette",
      "Chin vertical (chinY) vs mustache/lip landmarks",
    ],
  };

  fs.writeFileSync(path.join(outDir, "optimisation-summary.json"), JSON.stringify(summary, null, 2));
  fs.writeFileSync(path.join(snapDir, "optimisation-summary.json"), JSON.stringify(summary, null, 2));
  console.log("Summary match score:", summary.matchScore.toFixed(2));
  console.log("Anatomy noseProj:", noseProj, "socketRecess:", socketRecess);
  built.geometry.dispose();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
