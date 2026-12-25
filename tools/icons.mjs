// Procedural antique brass & walnut balance scale icon generator (4x4 supersampled).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function distSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const wx = px - ax, wy = py - ay;
  const len2 = vx * vx + vy * vy;
  const t = len2 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / len2)) : 0;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function blend(bg, fg, alpha) {
  return [
    bg[0] * (1 - alpha) + fg[0] * alpha,
    bg[1] * (1 - alpha) + fg[1] * alpha,
    bg[2] * (1 - alpha) + fg[2] * alpha
  ];
}

// Colors: deep warm walnut background, brushed brass, warm wood, cream highlight
const BG = [44, 39, 33];         // #2c2721
const BG_CENTER = [59, 51, 41];  // subtle warm radial glow
const BRASS = [212, 168, 79];    // #d4a84f
const BRASS_HI = [238, 206, 130];
const BRASS_LO = [154, 114, 44];
const CREAM = [244, 241, 234];   // #f4f1ea
const WOOD = [180, 132, 82];

function sample(u, v) {
  // Normalized coordinates [0..1]
  const rad = Math.hypot((u - 0.5) * 1.15, (v - 0.44) * 1.15);
  const glow = Math.max(0, 1 - rad * 1.35);
  let col = blend(BG, BG_CENTER, glow);

  // Subtle brass outer bezel ring
  const frameD = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5));
  if (frameD > 0.445 && frameD < 0.455) {
    col = blend(col, BRASS_LO, 0.25);
  }

  // Walnut base slab
  if (v >= 0.72 && v <= 0.79 && Math.abs(u - 0.5) <= 0.26) {
    const shade = (v - 0.72) / 0.07;
    col = blend(WOOD, [130, 92, 54], shade * 0.65);
    if (v < 0.735) col = blend(col, BRASS_HI, 0.28);
  }
  // Base bevel lip
  if (v >= 0.705 && v < 0.72 && Math.abs(u - 0.5) <= 0.21) {
    col = blend(BRASS, BRASS_HI, 0.35);
  }

  // Central pillar
  const pillarHalf = 0.022 + Math.max(0, (v - 0.56) * 0.06);
  if (v >= 0.27 && v <= 0.705 && Math.abs(u - 0.5) <= pillarHalf) {
    const xShade = Math.abs(u - 0.5) / pillarHalf;
    col = blend(BRASS_HI, BRASS_LO, xShade * 0.85);
  }

  // Fulcrum ring & collar
  const fulcrumD = Math.hypot(u - 0.5, v - 0.27);
  if (fulcrumD <= 0.052) {
    col = blend(BRASS, BRASS_LO, Math.min(1, fulcrumD / 0.052) * 0.5);
  }
  if (fulcrumD <= 0.024) {
    col = CREAM;
  }

  // Arched zero-gauge dial behind fulcrum
  const archD = Math.hypot(u - 0.5, v - 0.34);
  if (archD >= 0.095 && archD <= 0.118 && v <= 0.355 && Math.abs(u - 0.5) <= 0.115) {
    col = blend(col, BRASS, 0.75);
  }
  // Zero notch highlight
  if (v >= 0.205 && v <= 0.232 && Math.abs(u - 0.5) <= 0.008) {
    col = CREAM;
  }

  // Crossbeam (horizontal, balanced!)
  const beamD = distSegment(u, v, 0.18, 0.27, 0.82, 0.27);
  if (beamD <= 0.017) {
    const hi = v < 0.27 ? 0.55 : 0.0;
    col = blend(BRASS, BRASS_HI, hi);
  }

  // End finials
  for (const cx of [0.18, 0.82]) {
    const fd = Math.hypot(u - cx, v - 0.27);
    if (fd <= 0.028) col = blend(BRASS, BRASS_HI, (0.27 - v) * 14);
  }

  // Left & Right stirrup chains + shallow brass pans
  for (const cx of [0.22, 0.78]) {
    const leftChain = distSegment(u, v, cx, 0.29, cx - 0.105, 0.535);
    const rightChain = distSegment(u, v, cx, 0.29, cx + 0.105, 0.535);
    if (leftChain <= 0.008 || rightChain <= 0.008) {
      col = blend(col, BRASS_HI, 0.85);
    }
    // Shallow curved pan arc
    const py = v - 0.535;
    if (py >= 0 && py <= 0.055 && Math.abs(u - cx) <= 0.13) {
      const rx = (u - cx) / 0.13;
      const bowl = Math.sqrt(Math.max(0, 1 - rx * rx)) * 0.048;
      if (py <= bowl + 0.006 && py >= bowl - 0.022) {
        col = blend(BRASS_LO, BRASS_HI, Math.max(0, 1 - (py / 0.055)));
      }
    }
    // Flat pan rim highlight
    if (v >= 0.528 && v <= 0.543 && Math.abs(u - cx) <= 0.132) {
      col = BRASS_HI;
    }
  }

  // Left pan: wooden mystery block (cream/beechwood square)
  if (u >= 0.17 && u <= 0.27 && v >= 0.425 && v <= 0.528) {
    const border = u < 0.18 || u > 0.26 || v < 0.435 || v > 0.518;
    col = border ? [196, 178, 148] : CREAM;
    // Crisp engraved X stroke inside block
    const x1 = distSegment(u, v, 0.197, 0.453, 0.243, 0.501);
    const x2 = distSegment(u, v, 0.243, 0.453, 0.197, 0.501);
    if (x1 <= 0.0075 || x2 <= 0.0075) col = BG;
  }

  // Right pan: twin machined brass weights
  for (const [wx, wh] of [[0.735, 0.088], [0.818, 0.062]]) {
    const wyTop = 0.528 - wh;
    if (Math.abs(u - wx) <= 0.033 && v >= wyTop && v <= 0.528) {
      col = blend(BRASS, BRASS_HI, (0.528 - v) / wh * 0.4);
    }
    if (Math.hypot(u - wx, v - (wyTop - 0.006)) <= 0.013) {
      col = BRASS_HI;
    }
  }

  return col.map(c => Math.max(0, Math.min(255, Math.round(c))));
}

mkdirSync('icons', { recursive: true });
const SS = 4;
for (const n of [180, 192, 512]) {
  const out = 'icons/app-' + n + '.png';
  if (existsSync(out) && !process.argv.includes('--force')) continue;
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    const rowOff = y * (n * 3 + 1);
    data[rowOff] = 0;
    for (let x = 0; x < n; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const [cr, cg, cb] = sample((x + (sx + 0.5) / SS) / n, (y + (sy + 0.5) / SS) / n);
          r += cr; g += cg; b += cb;
        }
      }
      const inv = 1 / (SS * SS);
      const off = rowOff + 1 + x * 3;
      data[off] = Math.round(r * inv);
      data[off + 1] = Math.round(g * inv);
      data[off + 2] = Math.round(b * inv);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync(out, png);
  console.log('wrote', out, png.length, 'bytes');
}
