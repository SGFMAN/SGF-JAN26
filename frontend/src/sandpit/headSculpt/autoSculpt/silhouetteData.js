/**
 * Build silhouette radii + shadow depth hints from a head-crop ImageData / raw buffer.
 * Used to morph the sphere toward the 2D outline and shade.
 */

export function buildSilhouetteProfile({ data, width, height, channels = 4 }) {
  const w = width;
  const h = height;
  const mask = new Uint8Array(w * h);
  const shade = new Float32Array(w * h); // 0 bright … 1 dark (recess hint)

  for (let i = 0; i < w * h; i += 1) {
    const o = i * channels;
    const a = channels > 3 ? data[o + 3] : 255;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const on = a > 40 && r + g + b > 30;
    mask[i] = on ? 1 : 0;
    if (!on) {
      shade[i] = 0;
      continue;
    }
    const L = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    shade[i] = Math.max(0, Math.min(1, 1 - L));
  }

  const cx = w * 0.5;
  const cy = h * 0.5;
  const rays = 128;
  const radii = new Float32Array(rays);
  const maxR = Math.min(w, h) * 0.5;

  for (let k = 0; k < rays; k += 1) {
    // Angle: 0 = +X (right), π/2 = +Y screen-down in image… we use math angle
    // Image Y grows downward; for head mesh Y grows up, so map carefully in fit.
    const ang = (k / rays) * Math.PI * 2;
    // Image space direction: x right, y down
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    let last = 0;
    for (let t = 0; t < maxR; t += 0.5) {
      const x = Math.round(cx + dx * t);
      const y = Math.round(cy + dy * t);
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      if (mask[y * w + x]) last = t;
      else if (last > 6) break;
    }
    radii[k] = last / maxR; // 0–1 relative to half-size
  }

  // Bounding box of opaque pixels (normalized 0–1 image UV)
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!mask[y * w + x]) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }

  return {
    width: w,
    height: h,
    mask,
    shade,
    radii,
    rays,
    bbox: {
      u0: minX / w,
      v0: minY / h,
      u1: maxX / w,
      v1: maxY / h,
    },
  };
}

/** Sample silhouette radius for mesh direction (world X right, Y up). */
export function radiusAtMeshDir(profile, x, y) {
  const len = Math.hypot(x, y) || 1e-6;
  // Mesh: +X right, +Y up. Image ray angle used cos=+X, sin=+Y_down → ang_img = atan2(+y_down, x) = atan2(-y_mesh, x)
  const ang = Math.atan2(-y, x); // [-π, π]
  let t = ang / (Math.PI * 2);
  if (t < 0) t += 1;
  const idx = t * profile.rays;
  const i0 = Math.floor(idx) % profile.rays;
  const i1 = (i0 + 1) % profile.rays;
  const f = idx - Math.floor(idx);
  const r = profile.radii[i0] * (1 - f) + profile.radii[i1] * f;
  return { r, len };
}

/** Bilinear sample shade map at image UV. */
export function sampleShade(profile, u, v) {
  const w = profile.width;
  const h = profile.height;
  const x = Math.min(w - 1.001, Math.max(0, u * (w - 1)));
  const y = Math.min(h - 1.001, Math.max(0, v * (h - 1)));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const s00 = profile.shade[y0 * w + x0];
  const s10 = profile.shade[y0 * w + x1];
  const s01 = profile.shade[y1 * w + x0];
  const s11 = profile.shade[y1 * w + x1];
  return s00 * (1 - fx) * (1 - fy) + s10 * fx * (1 - fy) + s01 * (1 - fx) * fy + s11 * fx * fy;
}
