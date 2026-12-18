/**
 * Remove the flat photo glasses from the Little Lad head crop.
 * Circle geometry is calibrated to the studio head canvas.
 */

function lumAt(data, w, x, y) {
  const i = (y * w + x) * 4;
  return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
}

function sampleRgb(data, w, h, x, y) {
  const xi = Math.min(w - 1, Math.max(0, Math.round(x)));
  const yi = Math.min(h - 1, Math.max(0, Math.round(y)));
  const i = (yi * w + xi) * 4;
  return [data[i], data[i + 1], data[i + 2]];
}

function writeRgb(data, w, x, y, rgb) {
  const i = (y * w + x) * 4;
  data[i] = Math.round(rgb[0]);
  data[i + 1] = Math.round(rgb[1]);
  data[i + 2] = Math.round(rgb[2]);
}

function markRing(mask, w, h, cx, cy, r, thickness) {
  const outer = r + thickness;
  const inner = Math.max(0.5, r - thickness);
  for (let y = Math.max(0, Math.floor(cy - outer - 1)); y <= Math.min(h - 1, Math.ceil(cy + outer + 1)); y += 1) {
    for (let x = Math.max(0, Math.floor(cx - outer - 1)); x <= Math.min(w - 1, Math.ceil(cx + outer + 1)); x += 1) {
      const d = Math.hypot(x - cx, y - cy);
      if (d >= inner && d <= outer) mask[y * w + x] = 1;
    }
  }
}

function markRect(mask, w, h, x0, x1, y0, y1) {
  const xa = Math.max(0, Math.floor(Math.min(x0, x1)));
  const xb = Math.min(w - 1, Math.ceil(Math.max(x0, x1)));
  const ya = Math.max(0, Math.floor(Math.min(y0, y1)));
  const yb = Math.min(h - 1, Math.ceil(Math.max(y0, y1)));
  for (let y = ya; y <= yb; y += 1) {
    for (let x = xa; x <= xb; x += 1) mask[y * w + x] = 1;
  }
}

function clearDisk(mask, w, h, cx, cy, r) {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y += 1) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x += 1) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r2) mask[y * w + x] = 0;
    }
  }
}

function findClean(data, mask, w, h, x, y, dx, dy, maxStep) {
  const start = Math.hypot(dx, dy) > 1.5 ? Math.max(1, Math.round(maxStep * 0.55)) : 1;
  for (let step = start; step <= maxStep; step += 1) {
    const xx = Math.round(x + dx * step);
    const yy = Math.round(y + dy * step);
    if (xx < 0 || yy < 0 || xx >= w || yy >= h) break;
    if (mask[yy * w + xx]) continue;
    const rgb = sampleRgb(data, w, h, xx, yy);
    const L = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    if (L >= 108) return rgb;
  }
  return null;
}

function inpaintMasked(data, mask, w, h, lenses) {
  const src = new Uint8ClampedArray(data);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!mask[y * w + x]) continue;

      let best = null;
      let bestD = Infinity;
      for (const lens of lenses) {
        const d = Math.hypot(x - lens.cx, y - lens.cy);
        if (d < bestD) {
          bestD = d;
          best = lens;
        }
      }

      let rgb = null;
      if (best && bestD > 1) {
        const nx = (x - best.cx) / bestD;
        const ny = (y - best.cy) / bestD;
        // Sample well clear of the metal rim so leftover frame pixels are not reused.
        const outward = findClean(src, mask, w, h, best.cx, best.cy, nx, ny, Math.ceil(best.r + 14));
        const inward = findClean(src, mask, w, h, best.cx, best.cy, nx, ny, Math.ceil(best.r - 1));
        if (ny > 0.25) {
          rgb = findClean(src, mask, w, h, x, y, 0, 1, 12) || outward || inward;
        } else if (ny < -0.25) {
          rgb = findClean(src, mask, w, h, x, y, 0, -1, 10) || outward || inward;
        } else if (outward && inward) {
          rgb = [
            inward[0] * 0.4 + outward[0] * 0.6,
            inward[1] * 0.4 + outward[1] * 0.6,
            inward[2] * 0.4 + outward[2] * 0.6,
          ];
        } else {
          rgb = outward || inward;
        }
      }

      if (!rgb) {
        rgb = findClean(src, mask, w, h, x, y, 0, -1, 8) || findClean(src, mask, w, h, x, y, 0, 1, 8);
      }
      if (!rgb) {
        // Local fallback: average nearby unmasked pixels.
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let oy = -4; oy <= 4; oy += 1) {
          for (let ox = -4; ox <= 4; ox += 1) {
            const xx = x + ox;
            const yy = y + oy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            if (mask[yy * w + xx]) continue;
            const p = sampleRgb(src, w, h, xx, yy);
            r += p[0];
            g += p[1];
            b += p[2];
            n += 1;
          }
        }
        if (n) rgb = [r / n, g / n, b / n];
      }
      if (rgb) writeRgb(data, w, x, y, rgb);
    }
  }
}

/**
 * @param {Uint8ClampedArray|Uint8Array|Buffer} data RGBA pixels
 * @param {number} w
 * @param {number} h
 */
export function removeGlassesFromImageData(data, w, h) {
  const sx = w / 204;
  const sy = h / 204;
  const s = Math.min(sx, sy);

  const left = { cx: 83.0 * sx, cy: 110.5 * sy, r: 18.8 * s };
  const right = { cx: 135.5 * sx, cy: 110.2 * sy, r: 18.6 * s };
  const mask = new Uint8Array(w * h);

  markRing(mask, w, h, left.cx, left.cy, left.r, 4.2 * s);
  markRing(mask, w, h, right.cx, right.cy, right.r, 4.2 * s);

  const bridgeY = (left.cy + right.cy) * 0.5;
  markRect(mask, w, h, left.cx + left.r - 1, right.cx - right.r + 1, bridgeY - 4 * sy, bridgeY + 3.5 * sy);
  markRect(mask, w, h, left.cx - left.r - 16 * sx, left.cx - left.r + 1, left.cy - 4 * sy, left.cy + 3 * sy);
  markRect(mask, w, h, right.cx + right.r - 1, right.cx + right.r + 16 * sx, right.cy - 4 * sy, right.cy + 3 * sy);

  // Keep the eyes themselves.
  clearDisk(mask, w, h, left.cx, left.cy, 8.5 * s);
  clearDisk(mask, w, h, right.cx, right.cy, 8.5 * s);

  inpaintMasked(data, mask, w, h, [left, right]);

  // Lift any leftover dark rim pixels that still read as frames.
  const cleaned = new Uint8ClampedArray(data);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      if (!mask[y * w + x]) continue;
      const L = lumAt(cleaned, w, x, y);
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let oy = -3; oy <= 3; oy += 1) {
        for (let ox = -3; ox <= 3; ox += 1) {
          const ll = lumAt(cleaned, w, x + ox, y + oy);
          if (ll < 115) continue;
          const i = ((y + oy) * w + (x + ox)) * 4;
          r += cleaned[i];
          g += cleaned[i + 1];
          b += cleaned[i + 2];
          n += 1;
        }
      }
      if (n >= 4 && L < 138) writeRgb(data, w, x, y, [r / n, g / n, b / n]);
    }
  }

  return { left, right, removed: true };
}

/** Browser helper: strip glasses from a 2D canvas in place. */
export function removeGlassesFromCanvas(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  removeGlassesFromImageData(image.data, canvas.width, canvas.height);
  ctx.putImageData(image, 0, 0);
  return true;
}
