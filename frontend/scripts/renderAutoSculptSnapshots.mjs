/**
 * Render orthographic depth/albedo snapshot PNGs of the Auto Sculpted mesh (no WebGL).
 */
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const snapDir = path.join(root, "src/sandpit/headSculpt/snapshots");

async function load(rel) {
  return import(pathToFileURL(path.join(root, rel)).href);
}

function renderView(positions, count, { yaw, size, mode }) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const half = 0.2;
  const buf = Buffer.alloc(size * size * 4);
  const zbuf = new Float32Array(size * size);
  zbuf.fill(-Infinity);

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const x0 = positions[i3];
    const y0 = positions[i3 + 1];
    const z0 = positions[i3 + 2];
    // rotate around Y
    const x = x0 * cos + z0 * sin;
    const z = -x0 * sin + z0 * cos;
    const y = y0;
    const u = (x / half + 1) * 0.5;
    const v = 1 - (y / half + 1) * 0.5;
    const px = Math.floor(u * (size - 1));
    const py = Math.floor(v * (size - 1));
    if (px < 0 || py < 0 || px >= size || py >= size) continue;
    const idx = py * size + px;
    if (z <= zbuf[idx]) continue;
    zbuf[idx] = z;
    const o = idx * 4;
    if (mode === "grey") {
      // shade by facing: use z as lighting proxy
      const shade = Math.max(40, Math.min(220, 120 + z * 600));
      buf[o] = shade;
      buf[o + 1] = shade;
      buf[o + 2] = shade;
      buf[o + 3] = 255;
    } else {
      // depth tint
      const t = Math.max(0, Math.min(1, (z + 0.15) / 0.3));
      buf[o] = Math.floor(40 + t * 180);
      buf[o + 1] = Math.floor(60 + t * 140);
      buf[o + 2] = Math.floor(80 + t * 100);
      buf[o + 3] = 255;
    }
  }

  // fill empty with bg
  for (let i = 0; i < size * size; i += 1) {
    if (zbuf[i] === -Infinity) {
      const o = i * 4;
      buf[o] = 42;
      buf[o + 1] = 48;
      buf[o + 2] = 56;
      buf[o + 3] = 255;
    }
  }
  return buf;
}

async function main() {
  fs.mkdirSync(snapDir, { recursive: true });
  const { createHeadGeometry, createManualDeltas } = await load(
    "src/sandpit/headSculpt/createHeadGeometry.js"
  );
  const { applyHeadDeform } = await load("src/sandpit/headSculpt/deformEngine.js");
  const preset = JSON.parse(
    fs.readFileSync(path.join(root, "src/sandpit/headSculpt/autoSculpt/autoSculpted.preset.json"), "utf8")
  );

  const built = createHeadGeometry(96, 0.135);
  applyHeadDeform({
    geometry: built.geometry,
    basePositions: built.basePositions,
    baseNormals: built.baseNormals,
    uvs: built.uvs,
    landmarks: preset.landmarks,
    params: preset.params,
    manualDeltas: createManualDeltas(built.vertexCount),
  });

  const pos = built.geometry.attributes.position.array;
  const count = built.vertexCount;
  const size = 512;
  const views = [
    ["front", Math.PI],
    ["left45", Math.PI * 0.75],
    ["right45", Math.PI * 1.25],
    ["left", Math.PI * 0.5],
    ["right", -Math.PI * 0.5],
    ["rear", 0],
  ];

  for (const [name, yaw] of views) {
    for (const mode of ["grey", "depth"]) {
      const buf = renderView(pos, count, { yaw, size, mode });
      const file = path.join(snapDir, `auto-${name}-${mode}.png`);
      await sharp(buf, { raw: { width: size, height: size, channels: 4 } }).png().toFile(file);
      console.log("wrote", file);
    }
  }

  // Side-by-side source vs front grey
  const source = path.join(snapDir, "source-head-crop.png");
  if (fs.existsSync(source)) {
    const front = path.join(snapDir, "auto-front-grey.png");
    await sharp({
      create: { width: 1024, height: 512, channels: 4, background: { r: 20, g: 24, b: 30, alpha: 1 } },
    })
      .composite([
        { input: await sharp(source).resize(512, 512).png().toBuffer(), left: 0, top: 0 },
        { input: await sharp(front).resize(512, 512).png().toBuffer(), left: 512, top: 0 },
      ])
      .png()
      .toFile(path.join(snapDir, "compare-source-vs-front-grey.png"));
    console.log("wrote compare-source-vs-front-grey.png");
  }

  built.geometry.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
