/**
 * Bake a glasses-free 204px head crop for the sculpt studio.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(__dirname, "../src/sandpit/headSculpt/snapshots/source-head-crop.png");
const OUT = path.resolve(__dirname, "../src/sandpit/little-lad-head-noglasses.png");

function pix(w, x, y) {
  return (y * w + x) * 4;
}

function lumAt(data, w, x, y) {
  const i = pix(w, x, y);
  return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
}

function markDisk(mask, w, h, cx, cy, r, value = 1) {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y += 1) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x += 1) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r2) mask[y * w + x] = value;
    }
  }
}

function markRing(mask, w, h, cx, cy, r, thickness) {
  const outer = r + thickness;
  const inner = Math.max(0.4, r - thickness);
  for (let y = Math.max(0, Math.floor(cy - outer - 1)); y <= Math.min(h - 1, Math.ceil(cy + outer + 1)); y += 1) {
    for (let x = Math.max(0, Math.floor(cx - outer - 1)); x <= Math.min(w - 1, Math.ceil(cx + outer + 1)); x += 1) {
      const d = Math.hypot(x - cx, y - cy);
      if (d >= inner && d <= outer) mask[y * w + x] = 1;
    }
  }
}

function markStroke(mask, w, h, x0, y0, x1, y1, radius) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let s = 0; s <= steps; s += 1) {
    const t = s / steps;
    markDisk(mask, w, h, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, radius, 1);
  }
}

function dilate(mask, w, h, radius) {
  const out = new Uint8Array(mask);
  const r = Math.ceil(radius);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!mask[y * w + x]) continue;
      for (let oy = -r; oy <= r; oy += 1) {
        for (let ox = -r; ox <= r; ox += 1) {
          if (ox * ox + oy * oy > radius * radius + 0.25) continue;
          const xx = x + ox;
          const yy = y + oy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          out[yy * w + xx] = 1;
        }
      }
    }
  }
  return out;
}

function median(values) {
  const a = values.slice().sort((x, y) => x - y);
  return a[Math.floor(a.length / 2)];
}

function sampleSkin(src, blocked, w, h, x, y, minL) {
  const rs = [];
  const gs = [];
  const bs = [];
  const as = [];
  for (let rad = 2; rad <= 14; rad += 1) {
    rs.length = 0;
    gs.length = 0;
    bs.length = 0;
    as.length = 0;
    for (let oy = -rad; oy <= rad; oy += 1) {
      for (let ox = -rad; ox <= rad; ox += 1) {
        const xx = x + ox;
        const yy = y + oy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        if (blocked[yy * w + xx]) continue;
        const d2 = ox * ox + oy * oy;
        if (d2 === 0 || d2 > rad * rad) continue;
        const i = pix(w, xx, yy);
        if (src[i + 3] < 16) continue;
        const L = lumAt(src, w, xx, yy);
        if (L < minL) continue;
        rs.push(src[i]);
        gs.push(src[i + 1]);
        bs.push(src[i + 2]);
        as.push(src[i + 3]);
      }
    }
    if (rs.length >= 10) break;
  }
  if (rs.length < 3) return null;
  return [median(rs), median(gs), median(bs), median(as)];
}

function inpaint(data, mask, w, h) {
  const remaining = new Uint8Array(mask);
  let left = 0;
  for (let i = 0; i < remaining.length; i += 1) if (remaining[i]) left += 1;
  let guard = 0;
  while (left > 0 && guard < 500) {
    guard += 1;
    const frontier = [];
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (!remaining[y * w + x]) continue;
        let touches = false;
        for (let oy = -1; oy <= 1 && !touches; oy += 1) {
          for (let ox = -1; ox <= 1; ox += 1) {
            const xx = x + ox;
            const yy = y + oy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            if (!remaining[yy * w + xx]) touches = true;
          }
        }
        if (touches) frontier.push([x, y]);
      }
    }
    if (!frontier.length) break;
    const filled = [];
    for (const [x, y] of frontier) {
      const minL = y < 102 ? 58 : 78;
      const rgb = sampleSkin(data, remaining, w, h, x, y, minL);
      if (rgb) filled.push([x, y, rgb]);
    }
    for (const [x, y, rgb] of filled) {
      const i = pix(w, x, y);
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = rgb[3];
      remaining[y * w + x] = 0;
      left -= 1;
    }
    if (!filled.length) break;
  }
}

function restoreUnmaskedBrows(original, data, mask, w, h) {
  for (let y = 88; y <= 103; y += 1) {
    for (let x = 60; x <= 158; x += 1) {
      if (mask[y * w + x]) continue;
      const L = lumAt(original, w, x, y);
      if (L > 105) continue;
      const i = pix(w, x, y);
      data[i] = original[i];
      data[i + 1] = original[i + 1];
      data[i + 2] = original[i + 2];
    }
  }
}

function repairTempleHair(original, data, w, h) {
  // If a temple fill painted skin across hair, restore hair from above/below.
  for (let y = 105; y <= 113; y += 1) {
    for (let x = 42; x <= 68; x += 1) {
      restoreHairPixel(original, data, w, h, x, y);
    }
    for (let x = 152; x <= 174; x += 1) {
      if (x >= w - 1) continue;
      restoreHairPixel(original, data, w, h, x, y);
    }
  }
}

function restoreHairPixel(original, data, w, h, x, y) {
  const origL = lumAt(original, w, x, y);
  const nowL = lumAt(data, w, x, y);
  const aboveL = lumAt(original, w, x, y - 4);
  const belowL = lumAt(original, w, x, Math.min(h - 2, y + 4));
  const hairAround = aboveL < 78 && belowL < 95;
  if (!hairAround) return;
  if (nowL < origL + 18 && nowL < 95) return;
  const srcY = aboveL <= belowL ? y - 4 : y + 4;
  const si = pix(w, x, srcY);
  const di = pix(w, x, y);
  data[di] = original[si];
  data[di + 1] = original[si + 1];
  data[di + 2] = original[si + 2];
}

function scrub(data, mask, w, h, lenses) {
  const blocked = new Uint8Array(w * h);
  markDisk(blocked, w, h, 83.5, 110.4, 7.4, 1);
  markDisk(blocked, w, h, 136.0, 110.4, 7.4, 1);
  for (let pass = 0; pass < 3; pass += 1) {
    const src = Buffer.from(data);
    for (let y = 90; y <= 134; y += 1) {
      for (let x = 42; x <= 174; x += 1) {
        if (blocked[y * w + x]) continue;
        let near = Boolean(mask[y * w + x]);
        for (const lens of lenses) {
          const d = Math.hypot(x - lens.cx, y - lens.cy);
          if (d >= lens.r - 7 && d <= lens.r + 7) near = true;
        }
        const temple = y >= 105 && y <= 114 && (x < 70 || x > 150);
        if (!near && !temple && !(x > 100 && x < 120 && y >= 106 && y <= 116)) continue;
        const L = lumAt(src, w, x, y);
        if (y <= 101 && L < 100) continue; // keep brows
        if (temple) {
          const above = lumAt(src, w, x, Math.max(1, y - 4));
          const below = lumAt(src, w, x, Math.min(h - 2, y + 4));
          if (L > Math.min(above, below) - 12) continue;
        }
        const rgb = sampleSkin(src, blocked, w, h, x, y, 90);
        if (!rgb) continue;
        const mL = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
        if (!temple && L > mL - 14) continue;
        const i = pix(w, x, y);
        data[i] = rgb[0];
        data[i + 1] = rgb[1];
        data[i + 2] = rgb[2];
      }
    }
  }
}

async function main() {
  const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  const original = Buffer.from(data);

  const left = { cx: 83.6, cy: 111.2, r: 19.4 };
  const right = { cx: 136.2, cy: 111.4, r: 19.2 };

  let mask = new Uint8Array(w * h);
  markRing(mask, w, h, left.cx, left.cy, left.r, 4.8);
  markRing(mask, w, h, right.cx, right.cy, right.r, 4.8);
  markStroke(mask, w, h, 102.2, 108.8, 117.8, 108.8, 2.8);
  markDisk(mask, w, h, 104.0, 111.0, 5.0, 1);
  markDisk(mask, w, h, 116.0, 111.0, 5.0, 1);
  mask = dilate(mask, w, h, 1.25);
  markStroke(mask, w, h, 64.2, 110.0, 44.0, 108.0, 1.7);
  markStroke(mask, w, h, 155.6, 110.0, 172.0, 108.8, 1.7);
  markDisk(mask, w, h, 83.5, 110.4, 7.1, 0);
  markDisk(mask, w, h, 136.0, 110.4, 7.1, 0);

  const work = Buffer.from(data);
  inpaint(work, mask, w, h);
  restoreUnmaskedBrows(original, work, mask, w, h);
  scrub(work, mask, w, h, [left, right]);
  repairTempleHair(original, work, w, h);

  await sharp(work, { raw: { width: w, height: h, channels: 4 } }).png().toFile(OUT);
  console.log("wrote", OUT, fs.statSync(OUT).size);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
