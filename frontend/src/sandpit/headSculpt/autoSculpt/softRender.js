/**
 * Software orthographic renderer for front/side head previews (Node + browser).
 * Enough to compare textured front view + silhouette shadow against the 2D source.
 */

function sampleTex(tex, u, v) {
  const w = tex.width;
  const h = tex.height;
  const x = Math.min(w - 1.001, Math.max(0, u * (w - 1)));
  const y = Math.min(h - 1.001, Math.max(0, v * (h - 1)));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const at = (xx, yy) => {
    const i = (yy * w + xx) * 4;
    return [tex.data[i], tex.data[i + 1], tex.data[i + 2], tex.data[i + 3]];
  };
  const c00 = at(x0, y0);
  const c10 = at(x1, y0);
  const c01 = at(x0, y1);
  const c11 = at(x1, y1);
  const out = [0, 0, 0, 0];
  for (let k = 0; k < 4; k += 1) {
    out[k] =
      c00[k] * (1 - fx) * (1 - fy) +
      c10[k] * fx * (1 - fy) +
      c01[k] * (1 - fx) * fy +
      c11[k] * fx * fy;
  }
  return out;
}

function orient(ax, ay, bx, by, cx, cy) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

/**
 * @param {object} opts
 * @param {Float32Array} opts.positions
 * @param {Float32Array} opts.uvs
 * @param {Uint32Array|Uint16Array|null} opts.index
 * @param {number} opts.vertexCount
 * @param {{data:Uint8Array|Buffer,width:number,height:number}|null} opts.texture
 * @param {'textured'|'grey'|'silhouette'} opts.mode
 * @param {number} opts.size
 * @param {number} opts.yaw  rotation around Y before projecting
 * @param {number} opts.halfExtent  world half-size mapped to frame
 */
export function softRenderHead({
  positions,
  uvs,
  index = null,
  vertexCount,
  texture = null,
  mode = "textured",
  size = 512,
  yaw = Math.PI, // front
  halfExtent = 0.17,
}) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const zbuf = new Float32Array(size * size);
  zbuf.fill(-Infinity);
  const out = Buffer.alloc(size * size * 4);
  // background
  for (let i = 0; i < size * size; i += 1) {
    out[i * 4] = 18;
    out[i * 4 + 1] = 20;
    out[i * 4 + 2] = 24;
    out[i * 4 + 3] = 255;
  }

  const triCount = index ? index.length / 3 : 0;
  const faceCount = index ? triCount : 0;

  const project = (i) => {
    const i3 = i * 3;
    const x0 = positions[i3];
    const y0 = positions[i3 + 1];
    const z0 = positions[i3 + 2];
    const x = x0 * cos + z0 * sin;
    const z = -x0 * sin + z0 * cos;
    const y = y0;
    const px = ((x / halfExtent + 1) * 0.5) * (size - 1);
    const py = (1 - (y / halfExtent + 1) * 0.5) * (size - 1);
    return { x, y, z, px, py, u: uvs[i * 2], v: uvs[i * 2 + 1] };
  };

  const drawTri = (ia, ib, ic) => {
    let A = project(ia);
    let B = project(ib);
    let C = project(ic);
    let area = orient(A.px, A.py, B.px, B.py, C.px, C.py);
    // Ensure CCW in screen space for barycentrics (flip if needed — no cull)
    if (area < 0) {
      const tmp = B;
      B = C;
      C = tmp;
      area = -area;
    }
    if (area < 1e-6) return;

    // Prefer outward-facing: average normal ~ camera. After yaw, camera looks from +Z'.
    const faceZ = (A.z + B.z + C.z) / 3;
    // Skip triangles clearly on the far back when rendering front-ish views
    // (kept loose so we don't hollow the mesh)

    const minX = Math.max(0, Math.floor(Math.min(A.px, B.px, C.px)));
    const maxX = Math.min(size - 1, Math.ceil(Math.max(A.px, B.px, C.px)));
    const minY = Math.max(0, Math.floor(Math.min(A.py, B.py, C.py)));
    const maxY = Math.min(size - 1, Math.ceil(Math.max(A.py, B.py, C.py)));

    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const w0 = orient(B.px, B.py, C.px, C.py, px, py) / area;
        const w1 = orient(C.px, C.py, A.px, A.py, px, py) / area;
        const w2 = orient(A.px, A.py, B.px, B.py, px, py) / area;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = A.z * w0 + B.z * w1 + C.z * w2;
        const idx = py * size + px;
        // Closer to camera = larger z after yaw=π (front -Z → +z')
        if (z <= zbuf[idx]) continue;
        zbuf[idx] = z;
        void faceZ;

        const o = idx * 4;
        if (mode === "silhouette") {
          out[o] = 245;
          out[o + 1] = 245;
          out[o + 2] = 245;
          out[o + 3] = 255;
        } else if (mode === "grey") {
          const shade = Math.max(35, Math.min(230, 130 + z * 700));
          out[o] = shade;
          out[o + 1] = shade;
          out[o + 2] = shade;
          out[o + 3] = 255;
        } else if (texture) {
          const uu = A.u * w0 + B.u * w1 + C.u * w2;
          const vv = A.v * w0 + B.v * w1 + C.v * w2;
          const c = sampleTex(texture, uu, vv);
          if (c[3] < 8) {
            // keep bg
            zbuf[idx] = -Infinity;
            continue;
          }
          // simple facing shade
          const lit = Math.max(0.55, Math.min(1.15, 0.75 + z * 2.2));
          out[o] = Math.min(255, c[0] * lit);
          out[o + 1] = Math.min(255, c[1] * lit);
          out[o + 2] = Math.min(255, c[2] * lit);
          out[o + 3] = 255;
        }
      }
    }
  };

  if (index && faceCount > 0) {
    for (let t = 0; t < faceCount; t += 1) {
      drawTri(index[t * 3], index[t * 3 + 1], index[t * 3 + 2]);
    }
  } else {
    // Fallback: splat vertices
    for (let i = 0; i < vertexCount; i += 1) {
      const P = project(i);
      const px = Math.round(P.px);
      const py = Math.round(P.py);
      if (px < 0 || py < 0 || px >= size || py >= size) continue;
      const idx = py * size + px;
      if (P.z <= zbuf[idx]) continue;
      zbuf[idx] = P.z;
      const o = idx * 4;
      out[o] = 200;
      out[o + 1] = 200;
      out[o + 2] = 200;
      out[o + 3] = 255;
    }
  }

  return { buffer: out, width: size, height: size, zbuf };
}

/** Compare two silhouette masks (opaque white vs source). Returns IoU 0–1. */
export function silhouetteIoU(renderBuf, size, sourceMask, srcW, srcH) {
  // Resize-sample source mask into size×size
  let inter = 0;
  let uni = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const a = renderBuf[i * 4] > 40 ? 1 : 0;
      const sx = Math.min(srcW - 1, Math.floor((x / (size - 1)) * (srcW - 1)));
      const sy = Math.min(srcH - 1, Math.floor((y / (size - 1)) * (srcH - 1)));
      const b = sourceMask[sy * srcW + sx] ? 1 : 0;
      if (a || b) uni += 1;
      if (a && b) inter += 1;
    }
  }
  return uni ? inter / uni : 0;
}
