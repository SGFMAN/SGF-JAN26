import { cloneParams } from "../sculptParams.js";
import { createHeadGeometry, createManualDeltas } from "../createHeadGeometry.js";
import { applyHeadDeform } from "../deformEngine.js";
import { OPT_STAGES, PARAM_RANGES, getPath, setPath } from "./paramRanges.js";
import { scoreConfiguration, matchScoreFromTotal } from "./score.js";

/**
 * Apply params+landmarks to a fresh/high-res head mesh and return score.
 */
export function evaluate(params, landmarks, targetMeasurements, resolution = 72) {
  const built = createHeadGeometry(resolution, 0.135);
  const manual = createManualDeltas(built.vertexCount);
  applyHeadDeform({
    geometry: built.geometry,
    basePositions: built.basePositions,
    baseNormals: built.baseNormals,
    uvs: built.uvs,
    landmarks,
    params,
    manualDeltas: manual,
  });
  const scored = scoreConfiguration({
    geometry: built.geometry,
    basePositions: built.basePositions,
    uvs: built.uvs,
    landmarks,
    params,
    targetMeasurements,
  });
  built.geometry.dispose();
  return scored;
}

/**
 * Coordinate-descent / coarse-to-fine optimiser.
 * Yields progress events; respects abort via `state.stop`.
 */
export async function runOptimisation({
  initialParams,
  landmarks,
  targetMeasurements,
  maxIterations = 80,
  precision = 1,
  onProgress = null,
  state = { stop: false },
}) {
  let params = cloneParams(initialParams);
  // Lower res during search for speed; precision 1=coarse, 2=normal, 3=fine
  const res = precision >= 3 ? 96 : precision >= 2 ? 72 : 56;
  const stepScale = precision >= 3 ? 0.5 : precision >= 2 ? 1 : 1.5;

  let best = evaluate(params, landmarks, targetMeasurements, res);
  let bestParams = cloneParams(params);
  let iteration = 0;
  let stagnant = 0;

  const report = (extra = {}) => {
    const payload = {
      iteration,
      maxIterations,
      score: best.total,
      matchScore: matchScoreFromTotal(best.total),
      currentMatch: matchScoreFromTotal(best.total),
      bestMatch: matchScoreFromTotal(best.total),
      parts: best.parts,
      params: cloneParams(bestParams),
      stopped: state.stop,
      ...extra,
    };
    onProgress?.(payload);
    return payload;
  };

  report({ phase: "start" });

  const perStageBudget = Math.max(24, Math.floor(maxIterations / OPT_STAGES.length));

  for (let stageIdx = 0; stageIdx < OPT_STAGES.length; stageIdx += 1) {
    const stage = OPT_STAGES[stageIdx];
    if (state.stop || iteration >= maxIterations) break;
    let stageIters = 0;
    let improvedStage = true;
    let passes = 0;
    while (improvedStage && iteration < maxIterations && !state.stop && stageIters < perStageBudget && passes < 4) {
      improvedStage = false;
      passes += 1;
      for (const path of stage) {
        if (state.stop || iteration >= maxIterations || stageIters >= perStageBudget) break;
        const range = PARAM_RANGES[path];
        if (!range) continue;
        const [min, max, baseStep] = range;
        const step = baseStep * stepScale;
        const current = getPath(params, path);
        const candidates = [current - step, current, current + step]
          .map((v) => Math.min(max, Math.max(min, Number(v.toFixed(5)))))
          .filter((v, i, a) => a.indexOf(v) === i);

        let localBest = current;
        let localScore = best.total;

        for (const value of candidates) {
          if (value === current) continue;
          const trial = setPath(params, path, value);
          const scored = evaluate(trial, landmarks, targetMeasurements, res);
          iteration += 1;
          stageIters += 1;
          if (scored.total + 1e-6 < localScore) {
            localScore = scored.total;
            localBest = value;
          }
          if (iteration % 4 === 0) {
            report({
              phase: `s${stageIdx}:${path}`,
              trialScore: scored.total,
              trialMatch: matchScoreFromTotal(scored.total),
            });
            await yieldTick();
          }
          if (iteration >= maxIterations || state.stop || stageIters >= perStageBudget) break;
        }

        if (localBest !== current && localScore < best.total - 1e-6) {
          params = setPath(params, path, localBest);
          best = evaluate(params, landmarks, targetMeasurements, res);
          bestParams = cloneParams(params);
          improvedStage = true;
          stagnant = 0;
          report({ phase: `accept:${path}`, value: localBest });
        } else {
          stagnant += 1;
        }
      }
    }
    report({ phase: `stage-done:${stageIdx}`, stageIters });
  }

  // Final evaluate at full resolution for best params
  const finalEval = evaluate(bestParams, landmarks, targetMeasurements, 96);
  best = finalEval;
  const final = report({ phase: "done", stagnant });
  return {
    ...final,
    params: bestParams,
    landmarks,
    scoreDetail: best,
  };
}

function yieldTick() {
  return new Promise((r) => setTimeout(r, 0));
}
