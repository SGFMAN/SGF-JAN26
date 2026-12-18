import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { defaultLandmarks } from "../landmarks.js";
import {
  heuristicLandmarksFromAnalysis,
  paramsFromLandmarks,
  measureLandmarks,
  analyzeHeuristic,
} from "./heuristicAnalysis.js";

export {
  heuristicLandmarksFromAnalysis,
  paramsFromLandmarks,
  measureLandmarks,
  analyzeHeuristic,
};

/** MediaPipe Face Mesh indices → sculpt landmark ids. */
const MP_MAP = {
  eyeL: 159,
  eyeR: 386,
  eyeInnerL: 133,
  eyeOuterL: 33,
  eyeInnerR: 362,
  eyeOuterR: 263,
  browL: 70,
  browR: 300,
  noseBridge: 6,
  noseTip: 1,
  nostrilL: 98,
  nostrilR: 327,
  cheekL: 234,
  cheekR: 454,
  mouthL: 61,
  mouthR: 291,
  lipUpper: 13,
  lipLower: 14,
  philtrum: 164,
  chin: 152,
  jawL: 172,
  jawR: 397,
  templeL: 54,
  templeR: 284,
  forehead: 10,
};

const IRIS = { eyeL: 468, eyeR: 473 };

let landmarkerPromise = null;

async function getLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      try {
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "/mediapipe/face_landmarker.task",
            delegate: "GPU",
          },
          runningMode: "IMAGE",
          numFaces: 1,
        });
      } catch {
        return FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "/mediapipe/face_landmarker.task",
            delegate: "CPU",
          },
          runningMode: "IMAGE",
          numFaces: 1,
        });
      }
    })();
  }
  return landmarkerPromise;
}

function mpToLandmarks(faceLms) {
  const out = { ...defaultLandmarks() };
  const pick = (id, idx) => {
    const p = faceLms[idx];
    if (!p) return;
    out[id] = {
      u: Math.min(1, Math.max(0, p.x)),
      v: Math.min(1, Math.max(0, p.y)),
    };
  };
  Object.entries(MP_MAP).forEach(([id, idx]) => pick(id, idx));
  if (faceLms.length > 473) {
    pick("eyeL", IRIS.eyeL);
    pick("eyeR", IRIS.eyeR);
  }
  return out;
}

/**
 * Analyse a HTMLImageElement / canvas / ImageBitmap.
 * Tries local MediaPipe Face Landmarker; falls back to heuristics.
 */
export async function analyzeSourceImage(image) {
  try {
    const landmarker = await getLandmarker();
    const result = landmarker.detect(image);
    if (result?.faceLandmarks?.length) {
      const landmarks = mpToLandmarks(result.faceLandmarks[0]);
      return {
        landmarks,
        params: paramsFromLandmarks(landmarks),
        source: "mediapipe",
        measurements: measureLandmarks(landmarks),
      };
    }
  } catch (err) {
    console.warn("MediaPipe face analysis failed, using heuristics.", err);
  }
  return analyzeHeuristic();
}
