// ---------------------------------------------------------------------------
// Bottle profile, mesh generators, voxel batches and the static world:
// seabed, coral reef, offshore platform, helipad, flare boom and pipelines.
// ---------------------------------------------------------------------------
const MAT = {
  paint: [0.62, 0.12, 0.46, 0],
  paintClean: [0.54, 0.1, 0.26, 0],
  steel: [0.42, 0.72, 0.3, 0],
  steelWorn: [0.56, 0.55, 0.56, 0],
  rust: [0.84, 0.15, 0.72, 0],
  concrete: [0.93, 0.0, 0.55, 0],
  deck: [0.72, 0.3, 0.48, 0],
  yellow: [0.55, 0.18, 0.42, 0],
  orange: [0.58, 0.15, 0.34, 0],
  white: [0.68, 0.08, 0.36, 0],
  navy: [0.5, 0.2, 0.38, 0],
  rubber: [0.94, 0.0, 0.1, 0],
  glassDark: [0.14, 0.55, 0.04, 0],
  window: [0.3, 0.0, 0.0, 0],
  emissive: [0.42, 0.0, 0.0, 0],
  coral: [0.84, 0.0, 0.08, 0],
  gold: [0.3, 0.88, 0.16, 0],
  sway: [0.84, 0.0, 0.1, 0.22],
  sand: [0.9, 0.0, 0.2, 0],
};

class VoxBatch {
  constructor(name, capacity, dynamic = false) {
    this.name = name; this.cap = capacity; this.count = 0; this.dynamic = dynamic;
    this.data = new Float32Array(capacity * 24);
    this.dirty = true;
  }
  reset() { this.count = 0; this.dirty = true; }
  addMat(m, c, mat) {
    if (this.count >= this.cap) return;
    const o = this.count * 24, d = this.data;
    for (let i = 0; i < 16; i++) d[o + i] = m[i];
    d[o + 16] = c[0]; d[o + 17] = c[1]; d[o + 18] = c[2]; d[o + 19] = c[3] || 0;
    const mm = mat || MAT.paint;
    d[o + 20] = mm[0]; d[o + 21] = mm[1]; d[o + 22] = mm[2]; d[o + 23] = mm[3] || 0;
    this.count++; this.dirty = true;
  }
  box(cx, cy, cz, sx, sy, sz, c, opt = {}) {
    this.addMat(m4TRS(cx, cy, cz, opt.rx || 0, opt.ry || 0, opt.rz || 0, sx, sy, sz), c, opt.mat);
  }
  beam(a, b, thick, c, opt = {}) {
    this.addMat(m4Between(a, b, thick, opt.depth === undefined ? thick : opt.depth), c, opt.mat);
  }
}

// --- Bottle dimensions ------------------------------------------------------
const BOTTLE = (() => {
  const bodyR = 5.35, innerR = 5.18, capStart = -8.6, capLen = 2.52, innerCapLen = 2.12;
  const shoulderStart = 6.15, shoulderEnd = 8.85, neckEnd = 10.42, lipEnd = 10.98;
  const neckR = 2.32, innerNeckR = 2.14, lipMax = 2.7;
  const shoulder = (t, rBody, rNeck) => rNeck + (rBody - rNeck) * (0.5 + 0.5 * Math.cos(PI * sat(t)));
  function innerRAt(x) {
    if (x <= capStart) {
      const u = (x - capStart) / innerCapLen;
      return (u < -1 || u > 0) ? 0 : innerR * Math.sqrt(Math.max(0, 1 - u * u));
    }
    if (x <= shoulderStart) return innerR;
    if (x <= shoulderEnd) return shoulder((x - shoulderStart) / (shoulderEnd - shoulderStart), innerR, innerNeckR);
    return innerNeckR;
  }
  function outerRAt(x) {
    if (x <= capStart) {
      const u = (x - capStart) / capLen;
      return (u < -1 || u > 0) ? 0 : bodyR * Math.sqrt(Math.max(0, 1 - u * u));
    }
    if (x <= shoulderStart) return bodyR;
    if (x <= shoulderEnd) return shoulder((x - shoulderStart) / (shoulderEnd - shoulderStart), bodyR, neckR);
    if (x <= neckEnd) return neckR;
    if (x <= lipEnd) {
      const t = (x - neckEnd) / (lipEnd - neckEnd);
      return neckR + (lipMax - neckR) * Math.pow(Math.max(0, Math.sin(PI * t)), 0.72);
    }
    return 0;
  }
  const outerProfile = [], innerProfile = [], rimProfile = [];
  for (let i = 0; i <= 22; i++) { const th = -PI / 2 + (PI / 2) * (i / 22); outerProfile.push([capStart + capLen * Math.sin(th), bodyR * Math.cos(th)]); }
  for (let i = 1; i <= 10; i++) outerProfile.push([lerp(capStart, shoulderStart, i / 10), bodyR]);
  for (let i = 1; i <= 30; i++) { const t = i / 30; outerProfile.push([lerp(shoulderStart, shoulderEnd, t), shoulder(t, bodyR, neckR)]); }
  for (let i = 1; i <= 5; i++) outerProfile.push([lerp(shoulderEnd, neckEnd, i / 5), neckR]);
  for (let i = 1; i <= 24; i++) { const t = i / 24; outerProfile.push([lerp(neckEnd, lipEnd, t), neckR + (lipMax - neckR) * Math.pow(Math.max(0, Math.sin(PI * t)), 0.72)]); }
  for (let i = 0; i <= 20; i++) { const th = -PI / 2 + (PI / 2) * (i / 20); innerProfile.push([capStart + innerCapLen * Math.sin(th), innerR * Math.cos(th)]); }
  for (let i = 1; i <= 10; i++) innerProfile.push([lerp(capStart, shoulderStart, i / 10), innerR]);
  for (let i = 1; i <= 30; i++) { const t = i / 30; innerProfile.push([lerp(shoulderStart, shoulderEnd, t), shoulder(t, innerR, innerNeckR)]); }
  for (let i = 1; i <= 5; i++) innerProfile.push([lerp(shoulderEnd, neckEnd, i / 5), innerNeckR]);
  for (let i = 1; i <= 18; i++) { const t = i / 18; innerProfile.push([lerp(neckEnd, lipEnd - 0.07, t), innerNeckR + 0.24 * Math.pow(Math.max(0, Math.sin(PI * t)), 0.75)]); }
  rimProfile.push([lipEnd, 2.32], [lipEnd + 0.004, 2.27], [lipEnd - 0.02, 2.2], [lipEnd - 0.06, 2.15], [lipEnd - 0.07, 2.14]);
  // water / basin extent: where the inner bottle is wide enough to hold the sand bed
  let xMin = -8.6, xMax = 6.15;
  while (xMin > -10.7 && innerRAt(xMin) * 0.995 < 3.9) xMin -= 0.005;
  while (xMax < 8.6 && innerRAt(xMax) * 0.995 < 3.9) xMax += 0.005;
  return { bodyR, innerR, capStart, shoulderStart, shoulderEnd, neckEnd, lipEnd, outerRAt, innerRAt, outerProfile, innerProfile, rimProfile,
    basinXMin: xMin + 0.02, basinXMax: xMax - 0.02, waterXMin: -10.58, waterXMax: 8.66 };
})();

function mergeLathes(lathes) {
  let pos = [], nrm = [], cols = [], mats = [];
  for (const l of lathes) { pos = pos.concat(l.pos); nrm = nrm.concat(l.nrm); cols = cols.concat(l.cols); mats = mats.concat(l.mats); }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), cols: new Float32Array(cols), mats: new Float32Array(mats), count: pos.length / 3 };
}
function buildGlassGeometries() {
  const dummyC = [1, 1, 1, 0], dummyM = [0.1, 0.5, 0, 0];
  const outer = buildLathe(BOTTLE.outerProfile, 72, dummyC, dummyM);
  const inner = buildLathe(BOTTLE.innerProfile, 72, dummyC, dummyM);
  const rim = buildLathe(BOTTLE.rimProfile, 72, dummyC, dummyM);
  const merge = (a, b) => ({ pos: new Float32Array(a.pos.concat(b.pos)), nrm: new Float32Array(a.nrm.concat(b.nrm)), count: a.pos.length / 3 + b.pos.length / 3 });
  return { outer: merge(outer, rim), inner: { pos: new Float32Array(inner.pos), nrm: new Float32Array(inner.nrm), count: inner.pos.length / 3 } };
}
function buildPropsGeometry() {
  const lathes = [];
  // natural cork stopper
  const cork = [[10.72, 0], [10.74, 1.55], [10.86, 1.98], [10.99, 2.12], [11.12, 2.17], [11.55, 2.2], [12.2, 2.22], [12.72, 2.22], [12.94, 2.2], [13.1, 2.12], [13.23, 1.94], [13.32, 1.62], [13.37, 1.05], [13.39, 0.0]];
  lathes.push(buildLathe(cork, 56, col('#b98b5d'), [0.95, 0, 1, 0]));
  // woven orange binding around the neck
  const bindCol = col('#e46522');
  const binding = [[9.48, 2.30], [9.48, 2.41], [9.505, 2.47], [9.56, 2.50], [10.08, 2.50], [10.135, 2.47], [10.16, 2.41], [10.16, 2.30]];
  lathes.push(buildLathe(binding, 64, bindCol, [0.82, 0, 2, 0]));
  const cordXs = [9.60, 9.74, 9.88, 10.02];
  for (let ci = 0; ci < cordXs.length; ci++) {
    const prof = [], xc = cordXs[ci], cc = ci % 2 ? col('#c65319') : col('#f07a31');
    for (let k = 0; k <= 10; k++) { const a = (k / 10) * TAU; prof.push([xc + 0.043 * Math.cos(a), 2.495 + 0.043 * Math.sin(a)]); }
    lathes.push(buildLathe(prof, 64, cc, [0.86, 0, 2, 0]));
  }
  // polished brass rings flanking the binding
  const brass = col('#f2c66d');
  for (const x0 of [9.25, 10.21]) {
    const x1 = x0 + 0.17;
    const prof = [[x0, 2.30], [x0, 2.51], [x0 + 0.025, 2.57], [x0 + 0.06, 2.60], [x1 - 0.06, 2.60], [x1 - 0.025, 2.57], [x1, 2.51], [x1, 2.30]];
    lathes.push(buildLathe(prof, 64, brass, [0.16, 0.97, 3, 0]));
  }
  return mergeLathes(lathes);
}

function buildWaterGeometry(nx = 116, nz = 40) {
  const xmin = BOTTLE.waterXMin, xmax = BOTTLE.waterXMax;
  const verts = [], params = [], idx = [];
  for (let i = 0; i <= nx; i++) {
    const tx = i / nx, x = lerp(xmin, xmax, tx);
    const R = BOTTLE.innerRAt(x) * 0.995;
    const edgeX = sstep(0, 0.9, x - xmin) * sstep(0, 0.9, xmax - x);
    for (let j = 0; j <= nz; j++) {
      const zn = -1 + 2 * (j / nz);
      verts.push(x, 0, zn * R); params.push(zn, edgeX);
    }
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = i * (nz + 1) + j, b = a + 1, c = a + nz + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return { pos: new Float32Array(verts), param: new Float32Array(params), idx: new Uint32Array(idx) };
}

function basinDune(x, z) { return 0.035 * Math.sin(x * 2.7 + z * 3.1) + 0.022 * Math.sin(x * 6.1 - z * 4.3); }
function basinHeightAt(x, z) {
  const R = BOTTLE.innerRAt(x) * 0.995;
  if (R < 3.88) return -3.86;
  const zt = Math.sqrt(Math.max(0, R * R - 3.86 * 3.86));
  const cz = clamp(z, -zt, zt);
  return -3.86 + basinDune(x, cz) * (1 - Math.pow(Math.abs(cz) / Math.max(zt, 1e-4), 4));
}
function buildBasinGeometry(nx = 78, nt = 10, ns = 22) {
  const pos = [], nrm = [];
  const xmin = BOTTLE.basinXMin, xmax = BOTTLE.basinXMax;
  const tri = (p1, p2, p3, n1, n2, n3) => {
    pos.push(...p1, ...p2, ...p3);
    nrm.push(...n1, ...n2, ...n3);
  };
  const xs = [];
  for (let i = 0; i <= nx; i++) xs.push(lerp(xmin, xmax, i / nx));
  // top sand strip
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nt; j++) {
      const quad = [];
      for (const [ii, jj] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) {
        const x = xs[ii], R = BOTTLE.innerRAt(x) * 0.995;
        const zt = R > 3.88 ? Math.sqrt(Math.max(0, R * R - 3.86 * 3.86)) : 0;
        const t = -1 + 2 * (jj / nt);
        const z = t * zt;
        const y = -3.86 + basinDune(x, z) * (1 - Math.pow(Math.abs(t), 4));
        const e = 0.02;
        const yx = (basinDune(x + e, z) - basinDune(x - e, z)) / (2 * e) * (1 - Math.pow(Math.abs(t), 4));
        const yz = (basinDune(x, z + e) - basinDune(x, z - e)) / (2 * e) * (1 - Math.pow(Math.abs(t), 4));
        quad.push({ p: [x, y, z], n: v3.norm([-yx, 1, -yz]) });
      }
      tri(quad[0].p, quad[1].p, quad[2].p, quad[0].n, quad[1].n, quad[2].n);
      tri(quad[0].p, quad[2].p, quad[3].p, quad[0].n, quad[2].n, quad[3].n);
    }
  }
  // curved underside of the sand trough (visible through the glass / at grazing angles)
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ns; j++) {
      const quad = [];
      for (const [ii, jj] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) {
        const x = xs[ii], R = BOTTLE.innerRAt(x) * 0.995;
        const phi0 = Math.acos(clamp(3.86 / Math.max(R, 3.88), -1, 1));
        const phi = (-1 + 2 * (jj / ns)) * phi0;
        const z = R * Math.sin(phi), y = -R * Math.cos(phi);
        quad.push({ p: [x, y, z], n: v3.norm([0, Math.cos(phi), -Math.sin(phi)]) });
      }
      tri(quad[0].p, quad[1].p, quad[2].p, quad[0].n, quad[1].n, quad[2].n);
      tri(quad[0].p, quad[2].p, quad[3].p, quad[0].n, quad[2].n, quad[3].n);
    }
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), count: pos.length / 3 };
}

// --- Shared layout constants ------------------------------------------------
const DECK = 1.02;
const LEGS = [[-8.05, -1.55], [-8.05, 1.55], [-2.65, -1.55], [-2.65, 1.55]];
const HELIPAD = { x: -1.65, y: 1.72, z: 0.55, r: 0.98 };
const FLARE_TIP = [-8.92, 3.9, -0.92];
const CRANE = {
  pivot: [-2.58, 2.02, 1.72],
  extSlew: -0.16, retSlew: PI - 0.56,
  extPitch: 0.52, retPitch: 1.23,
  extCable: 1.58, retCable: 0.44,
  boomLen: 2.58,
  winchPos: [-2.24, 1.36, 1.74],
  smallTip: [-8.22, 2.58, 2.12],
};
const SHIP_ROUTE = { cx: 3.25, cz: 0.10, rx: 2.35, rz: 1.35, a0: 1.73 };
const HELI_PATH = { cx: -0.4, cz: 0.1, rx: 2.7, rz: 1.35, y: 2.78 };
const BUOY_POS = [SHIP_ROUTE.cx, 0, SHIP_ROUTE.cz];
const WORLD = {
  helipadLights: [], platformLamps: [], beacons: [], spotlights: [],
  staticBatch: new VoxBatch('static', 5600, false),
  craneBoomBatch: new VoxBatch('craneBoom', 260, false),
  craneCableBatch: new VoxBatch('craneCable', 90, true),
  craneWinchBatch: new VoxBatch('craneWinch', 40, false),
  platformRadarBatch: new VoxBatch('platformRadar', 20, false),
};

// --- Tiny voxel font (3 x 5) ------------------------------------------------
const FONT = {
  A: ['010', '101', '111', '101', '101'], C: ['011', '100', '100', '100', '011'], D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'], F: ['111', '100', '110', '100', '100'], H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'], L: ['100', '100', '100', '100', '111'], N: ['101', '111', '111', '101', '101'],
  O: ['111', '101', '101', '101', '111'], P: ['111', '101', '111', '100', '100'], R: ['110', '101', '110', '101', '101'],
  S: ['011', '100', '010', '001', '110'], T: ['111', '010', '010', '010', '010'], U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'], '0': ['111', '101', '101', '101', '111'], '3': ['111', '001', '011', '001', '111'],
  '7': ['111', '001', '010', '010', '010'], '-': ['000', '000', '111', '000', '000'], ' ': ['000', '000', '000', '000', '000'],
  '4': ['101', '101', '111', '001', '001'], '1': ['010', '110', '010', '010', '111'], '2': ['110', '001', '010', '100', '111'],
};
function addVoxelText(b, text, x, y, z, facing, px, color, mat, depth) {
  const axes = {
    '+z': { r: [1, 0, 0], o: [0, 0, 1] }, '-z': { r: [-1, 0, 0], o: [0, 0, -1] },
    '+x': { r: [0, 0, -1], o: [1, 0, 0] }, '-x': { r: [0, 0, 1], o: [-1, 0, 0] },
  }[facing];
  const d = depth || px * 0.85;
  let cursor = 0;
  for (const ch of text) {
    const glyph = FONT[ch] || FONT[' '];
    for (let row = 0; row < 5; row++) for (let cix = 0; cix < 3; cix++) {
      if (glyph[row][cix] !== '1') continue;
      const u = (cursor + cix + 0.5) * px, v = (4 - row + 0.5) * px;
      b.box(x + axes.r[0] * u + axes.o[0] * (d * 0.5), y + v, z + axes.r[2] * u + axes.o[2] * (d * 0.5), 0, 0, 0, color, { mat });
      // replace the zero-size box with an axis-aware one
      const idx = (b.count - 1) * 24, data = b.data, m = data.subarray(idx, idx + 16);
      if (facing === '+z' || facing === '-z') {
        m[0] = px * 0.92; m[5] = px * 0.92; m[10] = d; m[12] = x + axes.r[0] * u + axes.o[0] * (d * 0.5); m[13] = y + v; m[14] = z + axes.o[2] * (d * 0.5);
      } else {
        m[0] = d; m[5] = px * 0.92; m[10] = px * 0.92; m[12] = x + axes.o[0] * (d * 0.5); m[13] = y + v; m[14] = z + axes.r[2] * u + axes.o[2] * (d * 0.5);
      }
    }
    cursor += 4;
  }
}

// --- Structural helpers -----------------------------------------------------
function addRailing(b, x1, z1, x2, z2, y, opt = {}) {
  const h = opt.h || 0.30, colr = opt.color || PAL.yellow, postCol = opt.post || PAL.steelLight;
  const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(len / 0.38));
  for (let i = 0; i <= n; i++) { const t = i / n; b.box(x1 + dx * t, y + h * 0.5, z1 + dz * t, 0.038, h, 0.038, postCol, { mat: MAT.steel }); }
  b.beam([x1, y + h, z1], [x2, y + h, z2], 0.046, colr, { mat: MAT.paint });
  b.beam([x1, y + h * 0.52, z1], [x2, y + h * 0.52, z2], 0.03, colr, { mat: MAT.paint });
}
function addLadder(b, x, y0, y1, z, color, opt = {}) {
  const w = opt.w || 0.22, step = opt.step || 0.16, c2 = opt.post || PAL.steelDark;
  b.box(x - w / 2, (y0 + y1) / 2, z, 0.03, y1 - y0, 0.03, c2, { mat: MAT.steel });
  b.box(x + w / 2, (y0 + y1) / 2, z, 0.03, y1 - y0, 0.03, c2, { mat: MAT.steel });
  for (let y = y0 + 0.1; y < y1; y += step) b.box(x, y, z + 0.02, w, 0.026, 0.026, color, { mat: MAT.paint });
}
function addLadderZ(b, x, y0, y1, z, color) {
  b.box(x, (y0 + y1) / 2, z - 0.09, 0.03, y1 - y0, 0.03, PAL.steelDark, { mat: MAT.steel });
  b.box(x, (y0 + y1) / 2, z + 0.09, 0.03, y1 - y0, 0.03, PAL.steelDark, { mat: MAT.steel });
  for (let y = y0 + 0.1; y < y1; y += 0.16) b.box(x + 0.02, y, z, 0.026, 0.026, 0.2, color, { mat: MAT.paint });
}
function addStairsX(b, x0, y0, x1, y1, z, width, opt = {}) {
  const steps = Math.max(3, Math.round(Math.abs(y1 - y0) / 0.1));
  const stepCol = opt.step || PAL.steel, railCol = opt.rail || PAL.yellow;
  const dx = (x1 - x0) / steps;
  for (let i = 0; i < steps; i++) {
    const x = x0 + dx * (i + 0.5), y = y0 + (y1 - y0) * ((i + 1) / steps);
    b.box(x, y, z, Math.abs(dx) * 1.12, 0.036, width, stepCol, { mat: MAT.deck });
  }
  for (const s of [-1, 1]) {
    const zz = z + s * (width * 0.5 + 0.025);
    b.beam([x0, y0 + 0.03, zz], [x1, y1 + 0.03, zz], 0.05, PAL.steelDark, { mat: MAT.steel });
    const posts = Math.max(2, Math.round(steps / 2));
    for (let i = 0; i <= posts; i++) { const t = i / posts; b.box(lerp(x0, x1, t), lerp(y0, y1, t) + 0.2, zz, 0.034, 0.36, 0.034, railCol, { mat: MAT.paint }); }
    b.beam([x0, y0 + 0.38, zz], [x1, y1 + 0.38, zz], 0.04, railCol, { mat: MAT.paint });
    b.beam([x0, y0 + 0.2, zz], [x1, y1 + 0.2, zz], 0.028, railCol, { mat: MAT.paint });
  }
}
function addStairsZ(b, x, y0, z0, y1, z1, width, opt = {}) {
  const steps = Math.max(3, Math.round(Math.abs(y1 - y0) / 0.1));
  const stepCol = opt.step || PAL.steel, railCol = opt.rail || PAL.yellow;
  const dz = (z1 - z0) / steps;
  for (let i = 0; i < steps; i++) {
    const z = z0 + dz * (i + 0.5), y = y0 + (y1 - y0) * ((i + 1) / steps);
    b.box(x, y, z, width, 0.036, Math.abs(dz) * 1.12, stepCol, { mat: MAT.deck });
  }
  for (const s of [-1, 1]) {
    const xx = x + s * (width * 0.5 + 0.025);
    b.beam([xx, y0 + 0.03, z0], [xx, y1 + 0.03, z1], 0.05, PAL.steelDark, { mat: MAT.steel });
    const posts = Math.max(2, Math.round(steps / 2));
    for (let i = 0; i <= posts; i++) { const t = i / posts; b.box(xx, lerp(y0, y1, t) + 0.2, lerp(z0, z1, t), 0.034, 0.36, 0.034, railCol, { mat: MAT.paint }); }
    b.beam([xx, y0 + 0.38, z0], [xx, y1 + 0.38, z1], 0.04, railCol, { mat: MAT.paint });
    b.beam([xx, y0 + 0.2, z0], [xx, y1 + 0.2, z1], 0.028, railCol, { mat: MAT.paint });
  }
}
function addPipeLine(b, p1, p2, thick, color, flangeColor, spacing = 0.6, opt = {}) {
  b.beam(p1, p2, thick, color, { mat: opt.mat || MAT.paint });
  const d = v3.sub(p2, p1), len = v3.len(d), dir = v3.scale(d, 1 / len);
  const n = Math.floor(len / spacing);
  for (let i = 1; i <= n; i++) {
    const c = v3.lerp(p1, p2, i / (n + 1));
    b.beam(v3.add(c, v3.scale(dir, -thick * 0.32)), v3.add(c, v3.scale(dir, thick * 0.32)), thick * 1.5, flangeColor, { mat: MAT.steelWorn });
    if (opt.groundY !== undefined) {
      const gy = opt.groundY;
      b.box(c[0], (gy + c[1] - thick * 0.4) / 2, c[2], thick * 1.9, c[1] - thick * 0.4 - gy, thick * 1.9, opt.sleeper || PAL.steelDark, { mat: MAT.concrete });
    }
  }
}
function addValveWheel(b, x, y, z, color, stemTo = [0, 0, -0.12]) {
  const wx = x + stemTo[0] * 1.0, wy = y + stemTo[1] * 1.0, wz = z + stemTo[2] * 1.0;
  if (Math.abs(stemTo[2]) > 0.02) {
    b.box(x, y, (z + wz) / 2, 0.035, 0.035, Math.abs(stemTo[2]) * 1.2 + 0.1, PAL.steelDark, { mat: MAT.steel });
    b.box(wx, wy, wz, 0.27, 0.045, 0.04, color, { mat: MAT.paint });
    b.box(wx, wy, wz, 0.045, 0.27, 0.04, color, { mat: MAT.paint });
    b.box(wx, wy, wz, 0.27, 0.04, 0.04, color, { mat: MAT.paint, rz: PI / 4 });
    b.box(wx, wy, wz, 0.27, 0.04, 0.04, color, { mat: MAT.paint, rz: -PI / 4 });
    b.box(wx, wy, wz + 0.025, 0.075, 0.075, 0.055, PAL.steelDark, { mat: MAT.steel });
  } else {
    b.box((x + wx) / 2, y, z, Math.abs(stemTo[0]) * 1.2 + 0.1, 0.035, 0.035, PAL.steelDark, { mat: MAT.steel });
    b.box(wx, wy, wz, 0.04, 0.27, 0.045, color, { mat: MAT.paint });
    b.box(wx, wy, wz, 0.045, 0.045, 0.27, color, { mat: MAT.paint });
    b.box(wx, wy, wz, 0.04, 0.04, 0.27, color, { mat: MAT.paint, rx: PI / 4 });
    b.box(wx, wy, wz, 0.04, 0.04, 0.27, color, { mat: MAT.paint, rx: -PI / 4 });
    b.box(wx + 0.025, wy, wz, 0.055, 0.075, 0.075, PAL.steelDark, { mat: MAT.steel });
  }
}
function addWorker(b, x, y, z, ry, helmet, vest, pants = PAL.navy) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
  const skin = col('#c99870');
  const add = (lx, ly, lz, sx, sy, sz, cc, mat) => { const p = P(lx, ly, lz); b.box(p[0], p[1], p[2], sx, sy, sz, cc, { mat, ry }); };
  add(-0.035, 0.07, 0, 0.052, 0.14, 0.06, pants, MAT.paint);
  add(0.035, 0.07, 0, 0.052, 0.14, 0.06, pants, MAT.paint);
  add(0, 0.205, 0, 0.145, 0.15, 0.095, vest, MAT.paintClean);
  add(0, 0.225, 0.051, 0.15, 0.035, 0.012, PAL.white, MAT.paintClean);
  add(-0.095, 0.2, 0, 0.04, 0.135, 0.05, vest, MAT.paintClean);
  add(0.095, 0.2, 0, 0.04, 0.135, 0.05, vest, MAT.paintClean);
  add(0, 0.325, 0, 0.082, 0.082, 0.082, skin, MAT.paint);
  add(0, 0.378, 0, 0.118, 0.052, 0.118, helmet, MAT.paintClean);
  add(0, 0.358, 0.02, 0.128, 0.022, 0.14, helmet, MAT.paintClean);
}
function addLifeboat(b, x, y, z, len, ry) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const add = (lx, ly, lz, sx, sy, sz, cc, mat, rz = 0) => {
    b.box(x + lx * c + lz * s, y + ly, z - lx * s + lz * c, sx, sy, sz, cc, { mat, ry, rz });
  };
  add(0, -0.02, 0, len * 0.8, 0.11, 0.2, PAL.orangeDark, MAT.paint);
  add(0, 0.045, 0, len, 0.115, 0.29, PAL.orange, MAT.paint);
  add(0, 0.105, 0, len * 1.01, 0.036, 0.305, PAL.white, MAT.paintClean);
  add(0, 0.15, 0, len * 0.98, 0.085, 0.285, PAL.orangeBright, MAT.paint);
  add(0, 0.212, 0, len * 0.84, 0.065, 0.235, PAL.white, MAT.paintClean);
  add(len * 0.51, 0.055, 0, len * 0.12, 0.15, 0.22, PAL.orange, MAT.paint);
  add(-len * 0.51, 0.055, 0, len * 0.12, 0.15, 0.22, PAL.orange, MAT.paint);
  add(len * 0.56, 0.075, 0, len * 0.06, 0.09, 0.14, PAL.orangeDark, MAT.paint);
  add(-len * 0.56, 0.075, 0, len * 0.06, 0.09, 0.14, PAL.orangeDark, MAT.paint);
  for (const sx of [-0.24, 0, 0.24]) for (const sz of [-1, 1]) add(sx, 0.155, sz * 0.146, 0.115, 0.05, 0.022, PAL.glassDark, MAT.glassDark);
  add(0, 0.27, 0, 0.12, 0.035, 0.12, PAL.beaconAmber, MAT.emissive);
  add(-len * 0.25, 0.27, 0, 0.05, 0.03, 0.16, PAL.steelDark, MAT.steel);
  add(len * 0.25, 0.27, 0, 0.05, 0.03, 0.16, PAL.steelDark, MAT.steel);
}
function addTankY(b, cx, y0, cz, r, h, body, band, opt = {}) {
  const layers = Math.max(4, Math.round(h / 0.14)), lh = h / layers;
  for (let i = 0; i < layers; i++) {
    const y = y0 + (i + 0.5) * lh;
    const isBand = i === 1 || i === layers - 2 || (opt.midBand && i === Math.floor(layers / 2));
    const cc = isBand ? band : colShade(body, 0.92 + 0.12 * hash1(i * 3.7 + cx));
    b.box(cx, y, cz, r * 2, lh * 0.99, r * 1.72, cc, { mat: MAT.paint });
    b.box(cx, y, cz, r * 1.72, lh * 0.99, r * 2, cc, { mat: MAT.paint });
  }
  b.box(cx, y0 + h + 0.025, cz, r * 1.55, 0.055, r * 1.55, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(cx, y0 + h + 0.075, cz, r * 0.65, 0.045, r * 0.65, band, { mat: MAT.paint });
  // ladder + top ring
  const lx = cx - r * 0.35;
  b.box(lx - 0.07, y0 + h / 2, cz + r + 0.03, 0.028, h, 0.028, PAL.steelDark, { mat: MAT.steel });
  b.box(lx + 0.07, y0 + h / 2, cz + r + 0.03, 0.028, h, 0.028, PAL.steelDark, { mat: MAT.steel });
  for (let y = y0 + 0.14; y < y0 + h; y += 0.16) b.box(lx, y, cz + r + 0.045, 0.17, 0.025, 0.025, PAL.yellow, { mat: MAT.paint });
  for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    b.box(cx + ox * r * 0.7, y0 + h + 0.16, cz + oz * r * 0.7, 0.03, 0.24, 0.03, PAL.yellow, { mat: MAT.paint });
  }
  addRailing(b, cx - r * 0.72, cz - r * 0.72, cx + r * 0.72, cz - r * 0.72, y0 + h + 0.06, { h: 0.22, color: PAL.yellow });
  addRailing(b, cx - r * 0.72, cz + r * 0.72, cx + r * 0.72, cz + r * 0.72, y0 + h + 0.06, { h: 0.22, color: PAL.yellow });
  addRailing(b, cx - r * 0.72, cz - r * 0.72, cx - r * 0.72, cz + r * 0.72, y0 + h + 0.06, { h: 0.22, color: PAL.yellow });
}
function addTankX(b, x0, x1, y, z, r, body, band) {
  const layers = Math.max(4, Math.round((x1 - x0) / 0.14)), lh = (x1 - x0) / layers;
  for (let i = 0; i < layers; i++) {
    const x = x0 + (i + 0.5) * lh, isBand = i === 1 || i === layers - 2;
    const cc = isBand ? band : colShade(body, 0.92 + 0.12 * hash1(i * 2.3 + 9));
    b.box(x, y, z, lh * 0.99, r * 2, r * 1.72, cc, { mat: MAT.paint });
    b.box(x, y, z, lh * 0.99, r * 1.72, r * 2, cc, { mat: MAT.paint });
  }
  b.box(x0 - 0.03, y, z, 0.06, r * 1.5, r * 1.5, PAL.steelDark, { mat: MAT.steel });
  b.box(x1 + 0.03, y, z, 0.06, r * 1.5, r * 1.5, PAL.steelDark, { mat: MAT.steel });
  for (const sx of [x0 + 0.25, x1 - 0.25]) {
    b.box(sx, y - r * 0.85, z, 0.16, r * 0.7, r * 1.8, PAL.steelDark, { mat: MAT.steelWorn });
    b.box(sx, y - r * 1.25, z, 0.3, 0.12, r * 2.2, PAL.concrete ? PAL.steel : PAL.steelDark, { mat: MAT.concrete });
  }
}

// --- Coral, seaweed, rocks --------------------------------------------------
function addCoral(b, x, z, type, color, scale, glow) {
  const y0 = -3.74;
  const c2 = colMix(color, PAL.white, 0.25);
  const mat = MAT.coral;
  if (type === 0) { // branching staghorn
    b.box(x, y0 + 0.12 * scale, z, 0.16 * scale, 0.26 * scale, 0.16 * scale, color, { mat });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + x * 1.3, r = (0.12 + 0.09 * hash1(i + x)) * scale;
      const bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r, by = y0 + (0.32 + 0.14 * hash1(i * 3.1 + z)) * scale;
      b.beam([x, y0 + 0.2 * scale, z], [bx, by, bz], 0.07 * scale, color, { mat });
      const tip = [bx + Math.cos(a) * 0.1 * scale, by + (0.16 + 0.1 * hash1(i * 7 + x)) * scale, bz + Math.sin(a) * 0.1 * scale];
      b.beam([bx, by, bz], tip, 0.055 * scale, c2, { mat });
      if (glow) b.box(tip[0], tip[1], tip[2], 0.075 * scale, 0.075 * scale, 0.075 * scale, colMix(color, PAL.warmBright, 0.4, 0.9), { mat: MAT.emissive });
    }
  } else if (type === 1) { // sea fan
    for (let i = -2; i <= 2; i++) {
      const ang = i * 0.28;
      b.beam([x, y0, z], [x + Math.sin(ang) * 0.42 * scale, y0 + (0.5 - Math.abs(i) * 0.06) * scale, z + 0.05 * i], 0.055 * scale, i % 2 ? color : c2, { mat });
    }
    b.box(x, y0 + 0.06 * scale, z, 0.22 * scale, 0.12 * scale, 0.18 * scale, colShade(color, 0.7), { mat });
    if (glow) for (let i = -1; i <= 1; i++) b.box(x + i * 0.16 * scale, y0 + 0.5 * scale, z + 0.03, 0.06 * scale, 0.06 * scale, 0.06 * scale, colMix(color, PAL.white, 0.45, 1.0), { mat: MAT.emissive });
  } else if (type === 2) { // brain coral dome
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const w = (0.46 - i * 0.085) * scale;
      b.box(x, y0 + (0.06 + i * 0.085) * scale, z, w, 0.09 * scale, w * 0.9, colShade(color, 0.85 + i * 0.06), { mat, ry: i * 0.2 });
      b.box(x + (i % 2 ? 0.04 : -0.04) * scale, y0 + (0.06 + i * 0.085) * scale, z + (i % 2 ? -0.03 : 0.04) * scale, w * 0.72, 0.095 * scale, w * 0.68, c2, { mat, ry: 0.5 + i * 0.2 });
    }
    if (glow) b.box(x, y0 + 0.4 * scale, z, 0.1 * scale, 0.06 * scale, 0.1 * scale, colMix(color, PAL.white, 0.4, 0.8), { mat: MAT.emissive });
  } else { // tube / kelp coral cluster
    for (let i = 0; i < 4; i++) {
      const ox = (hash1(i * 5.3 + x) - 0.5) * 0.34 * scale, oz = (hash1(i * 8.1 + z) - 0.5) * 0.3 * scale;
      const hh = (0.28 + 0.34 * hash1(i * 2.7 + x + z)) * scale;
      b.box(x + ox, y0 + hh / 2, z + oz, 0.12 * scale, hh, 0.12 * scale, colShade(color, 0.8 + i * 0.06), { mat });
      b.box(x + ox, y0 + hh + 0.025 * scale, z + oz, 0.15 * scale, 0.055 * scale, 0.15 * scale, colMix(color, PAL.white, 0.45, glow ? 0.85 : 0.2), { mat: glow ? MAT.emissive : mat });
    }
  }
}
function addSeaweed(b, x, z, height, phase, light) {
  const segs = Math.max(4, Math.round(height / 0.3));
  const y0 = -3.74, sh = height / segs;
  const c1 = light ? PAL.seaweedLight : PAL.seaweed, c2 = light ? PAL.seaweed : PAL.seaweedDark;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const ox = Math.sin(i * 0.9 + phase) * 0.09 * t, oz = Math.cos(i * 0.7 + phase) * 0.06 * t;
    const w = 0.12 - 0.045 * t;
    b.box(x + ox, y0 + sh * (i + 0.5), z + oz, w, sh * 1.06, 0.07, i % 2 ? c1 : c2, { mat: [0.84, 0.0, 0.1, 0.2 + 0.06 * (i % 2)], ry: phase + i * 0.2, rz: Math.sin(i * 0.8 + phase) * 0.16 });
    if (i > 1 && i % 2 === 0) b.box(x + ox + 0.08, y0 + sh * (i + 0.4), z + oz, 0.14, 0.035, 0.045, c1, { mat: [0.84, 0, 0.1, 0.28], ry: phase + 0.9 + i, rz: 0.35 });
  }
}

// --- Offshore platform ------------------------------------------------------
function buildPlatform(b) {
  // foundations, legs, bracing
  for (const [lx, lz] of LEGS) {
    b.box(lx, -3.66, lz, 1.0, 0.36, 1.0, PAL.steelWorn, { mat: MAT.concrete });
    b.box(lx, -3.48, lz, 0.82, 0.14, 0.82, PAL.steelDark, { mat: MAT.concrete });
    const bands = [
      [-3.4, -0.34, PAL.redDark, MAT.rust], [-0.34, 0.26, PAL.yellow, MAT.paint], [0.26, 0.9, PAL.cream, MAT.paint],
    ];
    for (const [ya, yb, cc, mm] of bands) {
      const n = Math.round((yb - ya) / 0.3);
      for (let i = 0; i < n; i++) {
        const y0 = lerp(ya, yb, i / n), y1 = lerp(ya, yb, (i + 1) / n), isHz = (cc === PAL.yellow && i % 2 === 1);
        b.box(lx, (y0 + y1) / 2, lz, 0.56, (y1 - y0) * 0.99, 0.56, isHz ? PAL.black : colShade(cc, 0.9 + 0.15 * hash1(i + lx)), { mat: mm });
      }
    }
    // hazard stripes at waterline
    for (let i = 0; i < 4; i++) b.box(lx + 0.29, -0.32 + i * 0.15 + 0.07, lz + 0.02, 0.035, 0.075, 0.5, i % 2 ? PAL.black : PAL.yellowBright, { mat: MAT.paint });
    // riser pipe + bolts
    b.box(lx + (lx > -5 ? -0.36 : 0.36), -1.55, lz + 0.18, 0.12, 4.2, 0.12, PAL.yellowDark, { mat: MAT.paint });
    for (let i = 0; i < 5; i++) b.box(lx + (lx > -5 ? -0.36 : 0.36), -3.2 + i * 0.92, lz + 0.18, 0.18, 0.07, 0.18, PAL.steelDark, { mat: MAT.steel });
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.box(lx + s * 0.29, -2.9 + i * 0.72, lz + 0.14, 0.045, 0.045, 0.045, PAL.steelDark, { mat: MAT.steel });
    b.box(lx, 0.9, lz, 0.68, 0.1, 0.68, PAL.steelDark, { mat: MAT.steel });
  }
  // underwater X bracing
  const braceMat = MAT.rust, braceCol = PAL.steelWorn;
  const braceLevels = [[-3.25, -2.2], [-2.2, -1.05], [-1.05, -0.05]];
  for (const [ya, yb] of braceLevels) {
    for (const zz of [-1.55, 1.55]) {
      b.beam([-8.05, ya, zz], [-2.65, yb, zz], 0.13, braceCol, { mat: braceMat });
      b.beam([-8.05, yb, zz], [-2.65, ya, zz], 0.13, braceCol, { mat: braceMat });
      b.beam([-8.05, yb, zz], [-2.65, yb, zz], 0.15, PAL.steelDark, { mat: braceMat });
    }
    for (const xx of [-8.05, -2.65]) {
      b.beam([xx, ya, -1.55], [xx, yb, 1.55], 0.13, braceCol, { mat: braceMat });
      b.beam([xx, yb, -1.55], [xx, ya, 1.55], 0.13, braceCol, { mat: braceMat });
      b.beam([xx, yb, -1.55], [xx, yb, 1.55], 0.15, PAL.steelDark, { mat: braceMat });
    }
  }
  // above-water K bracing
  for (const zz of [-1.55, 1.55]) {
    b.beam([-8.05, 0.35, zz], [-5.35, 0.84, zz], 0.14, PAL.steelWorn, { mat: MAT.paint });
    b.beam([-2.65, 0.35, zz], [-5.35, 0.84, zz], 0.14, PAL.steelWorn, { mat: MAT.paint });
    b.beam([-8.05, 0.35, zz], [-2.65, 0.35, zz], 0.15, PAL.steelDark, { mat: MAT.steelWorn });
    b.beam([-8.05, 0.82, zz], [-2.65, 0.82, zz], 0.18, PAL.yellow, { mat: MAT.paint });
  }
  for (const xx of [-8.05, -2.65]) {
    b.beam([xx, 0.35, -1.55], [xx, 0.86, 0], 0.13, PAL.steelWorn, { mat: MAT.paint });
    b.beam([xx, 0.35, 1.55], [xx, 0.86, 0], 0.13, PAL.steelWorn, { mat: MAT.paint });
    b.beam([xx, 0.82, -1.55], [xx, 0.82, 1.55], 0.17, PAL.yellow, { mat: MAT.paint });
  }
  // conductor pipes + wellhead manifold on the seabed
  for (const ox of [-0.28, 0, 0.28]) {
    const px = -5.55 + ox, pz = -0.55 + ox * 0.35;
    for (let i = 0; i < 15; i++) {
      const y = -3.35 + i * 0.29;
      b.box(px, y, pz, 0.11, 0.29, 0.11, i % 4 === 1 ? PAL.yellowDark : PAL.steel, { mat: MAT.steelWorn });
      if (i % 4 === 1) b.box(px, y, pz, 0.16, 0.06, 0.16, PAL.red, { mat: MAT.paint });
    }
  }
  b.box(-5.55, -3.58, -0.55, 0.92, 0.3, 0.68, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(-5.55, -3.38, -0.55, 0.68, 0.14, 0.48, PAL.yellow, { mat: MAT.paint });
  addValveWheel(b, -5.2, -3.3, -0.22, PAL.red, [0, 0, 0.08]);
  addValveWheel(b, -5.9, -3.3, -0.22, PAL.red, [0, 0, 0.08]);
  // seabed scour rocks around the feet
  for (const [lx, lz] of LEGS) for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + lx, r = 0.7 + 0.25 * hash1(i + lz * 3);
    const rx = lx + Math.cos(a) * r, rz = lz + Math.sin(a) * r;
    if (Math.abs(rz) > 3.3) continue;
    b.box(rx, -3.72 + 0.05 * hash1(i + lx), rz, 0.28 + 0.18 * hash1(i * 2.1), 0.18, 0.24 + 0.16 * hash1(i * 4.3), colMix(PAL.seabedTeal, PAL.steelDark, 0.5), { mat: MAT.concrete, ry: a });
  }

  // main deck slab
  for (let ix = 0; ix < 4; ix++) for (let iz = 0; iz < 3; iz++) {
    const sx = 1.6, sz = 1.5;
    const cx = -8.55 + sx * (ix + 0.5), cz = -2.25 + sz * (iz + 0.5);
    const cc = colMix(PAL.steelDark, PAL.steel, 0.25 + 0.35 * hash2(ix, iz));
    b.box(cx, 0.93, cz, sx * 0.99, 0.18, sz * 0.99, cc, { mat: MAT.deck });
  }
  // under-deck girders
  for (const zz of [-2.2, -0.75, 0.75, 2.2]) b.beam([-8.55, 0.8, zz], [-2.15, 0.8, zz], 0.16, PAL.steelDark, { mat: MAT.steelWorn });
  for (const xx of [-8.5, -6.4, -4.3, -2.2]) b.beam([xx, 0.8, -2.25], [xx, 0.8, 2.25], 0.16, PAL.steelDark, { mat: MAT.steelWorn });
  // yellow / black hazard trim around the deck edge
  for (let i = 0; i < 26; i++) {
    const x = -8.45 + i * 0.245;
    b.box(x, 1.005, 2.29, 0.23, 0.075, 0.055, i % 2 ? PAL.black : PAL.yellowBright, { mat: MAT.paint });
    b.box(x, 1.005, -2.29, 0.23, 0.075, 0.055, i % 2 ? PAL.yellowBright : PAL.black, { mat: MAT.paint });
  }
  for (let i = 0; i < 18; i++) {
    const z = -2.2 + i * 0.25;
    b.box(-8.58, 1.005, z, 0.055, 0.075, 0.23, i % 2 ? PAL.black : PAL.yellowBright, { mat: MAT.paint });
    b.box(-2.12, 1.005, z, 0.055, 0.075, 0.23, i % 2 ? PAL.yellowBright : PAL.black, { mat: MAT.paint });
  }
  // deck grating walkways
  for (let i = 0; i < 9; i++) b.box(-6.6 + i * 0.42, DECK + 0.018, 2.02, 0.36, 0.036, 0.34, i % 2 ? PAL.steel : PAL.steelDark, { mat: MAT.deck });
  for (let i = 0; i < 6; i++) b.box(-4.65 + i * 0.42, DECK + 0.018, 0.16, 0.36, 0.036, 0.36, i % 2 ? PAL.steelDark : PAL.steel, { mat: MAT.deck });
  for (let i = 0; i < 5; i++) b.box(-4.75 + i * 0.38, DECK + 0.018, -0.25, 0.32, 0.036, 0.32, i % 2 ? PAL.steel : PAL.steelDark, { mat: MAT.deck });
  // safety railings
  addRailing(b, -8.5, 2.25, -2.2, 2.25, DECK, { color: PAL.yellow, post: PAL.steelLight });
  addRailing(b, -8.5, -2.25, -2.2, -2.25, DECK, { color: PAL.yellow, post: PAL.steelLight });
  addRailing(b, -8.52, -2.25, -8.52, 2.25, DECK, { color: PAL.yellow, post: PAL.steelLight });
  addRailing(b, -2.18, -2.25, -2.18, -1.15, DECK, { color: PAL.yellow, post: PAL.steelLight });
  addRailing(b, -2.18, 1.55, -2.18, 2.25, DECK, { color: PAL.yellow, post: PAL.steelLight });
  // life rings on the railings
  for (const [lx, lz] of [[-7.0, 2.32], [-3.3, 2.32], [-7.2, -2.32]]) {
    b.box(lx, DECK + 0.17, lz, 0.2, 0.2, 0.055, PAL.orangeBright, { mat: MAT.paint });
    b.box(lx, DECK + 0.17, lz + 0.006, 0.09, 0.09, 0.065, PAL.white, { mat: MAT.paint });
  }

  // --- accommodation block ---
  const ax0 = -8.45, ax1 = -6.75, az0 = -2.12, az1 = -0.92, acx = (ax0 + ax1) / 2, acz = (az0 + az1) / 2;
  const floors = 3, fh = 0.6, ay0 = DECK + 0.06;
  b.box(acx, DECK + 0.04, acz, 1.82, 0.08, 1.34, PAL.steelDark, { mat: MAT.deck });
  for (let f = 0; f < floors; f++) {
    const yb = ay0 + f * fh, cy = yb + fh / 2;
    b.box(acx, cy, acz, 1.66, fh - 0.04, 1.16, colShade(PAL.cream, 0.94 + f * 0.03), { mat: MAT.paint });
    b.box(acx, yb + 0.09, acz, 1.69, 0.12, 1.19, f === 0 ? PAL.orange : PAL.white, { mat: MAT.paint });
    b.box(acx, yb + fh - 0.025, acz, 1.76, 0.055, 1.26, PAL.steelDark, { mat: MAT.steelWorn });
    for (const [ox, oz] of [[-0.82, -0.57], [0.82, -0.57], [0.82, 0.57], [-0.82, 0.57]]) {
      b.box(acx + ox, cy, acz + oz, 0.085, fh, 0.085, PAL.steelDark, { mat: MAT.steelWorn });
    }
    // windows on the +Z (camera-facing) wall and +X wall
    for (let w = 0; w < 4; w++) {
      const wx = ax0 + 0.25 + w * 0.36, wy = yb + 0.34;
      const lit = hash2(f * 4 + w, 2.7) > 0.22;
      const wc = lit ? (w % 2 ? PAL.warm : PAL.warmSoft) : PAL.glassDark;
      b.box(wx, wy, az1 + 0.015, 0.255, 0.235, 0.04, PAL.steelDark, { mat: MAT.steel });
      b.box(wx, wy, az1 + 0.04, 0.19, 0.17, 0.03, wc, { mat: lit ? MAT.window : MAT.glassDark });
      b.box(wx, wy, az1 + 0.058, 0.03, 0.18, 0.012, PAL.steelDark, { mat: MAT.steel });
    }
    for (let w = 0; w < 2; w++) {
      const wz = az0 + 0.36 + w * 0.48, wy = yb + 0.34;
      const lit = hash2(f * 3 + w, 8.1) > 0.3;
      const wc = lit ? PAL.warmSoft : PAL.glassDark;
      b.box(ax1 + 0.015, wy, wz, 0.04, 0.235, 0.25, PAL.steelDark, { mat: MAT.steel });
      b.box(ax1 + 0.04, wy, wz, 0.03, 0.17, 0.18, wc, { mat: lit ? MAT.window : MAT.glassDark });
    }
  }
  // entrance door + canopy
  b.box(-7.8, DECK + 0.34, az1 + 0.035, 0.26, 0.44, 0.055, PAL.orange, { mat: MAT.paint });
  b.box(-7.8, DECK + 0.36, az1 + 0.065, 0.12, 0.2, 0.03, PAL.warm, { mat: MAT.window });
  b.box(-7.8, DECK + 0.63, az1 + 0.12, 0.42, 0.055, 0.28, PAL.yellow, { mat: MAT.paint });
  b.box(-7.8, DECK + 0.66, az1 + 0.2, 0.36, 0.04, 0.12, PAL.warmBright, { mat: MAT.window });
  // roof
  const roofY = ay0 + floors * fh;
  b.box(acx, roofY + 0.03, acz, 1.82, 0.07, 1.32, PAL.steelDark, { mat: MAT.deck });
  addRailing(b, ax0 - 0.05, az1 + 0.06, ax1 + 0.05, az1 + 0.06, roofY + 0.06, { h: 0.26, color: PAL.white });
  addRailing(b, ax0 - 0.05, az0 - 0.06, ax0 - 0.05, az1 + 0.06, roofY + 0.06, { h: 0.26, color: PAL.white });
  addRailing(b, ax1 + 0.05, az0 - 0.06, ax1 + 0.05, az1 + 0.06, roofY + 0.06, { h: 0.26, color: PAL.white });
  // roof equipment: AC units, satellite dome, antenna mast, beacon, life raft
  b.box(-8.1, roofY + 0.18, -1.7, 0.34, 0.2, 0.3, PAL.steelLight, { mat: MAT.steelWorn });
  b.box(-8.1, roofY + 0.19, -1.54, 0.24, 0.14, 0.03, PAL.steelDark, { mat: MAT.steel });
  b.box(-7.0, roofY + 0.17, -1.65, 0.3, 0.18, 0.26, PAL.white, { mat: MAT.paint });
  b.box(-7.0, roofY + 0.17, -1.5, 0.18, 0.1, 0.03, PAL.steelDark, { mat: MAT.steel });
  // sat dome
  const sd = [[0.3, 0.04], [0.26, 0.1], [0.19, 0.17], [0.1, 0.21], [0, 0.23]];
  for (let i = 0; i < sd.length - 1; i++) b.box(-8.05, roofY + 0.1 + sd[i][1], -1.1, sd[i][0] * 2, 0.07, sd[i][0] * 2, PAL.cream, { mat: MAT.paint });
  b.box(-8.05, roofY + 0.11, -1.1, 0.28, 0.12, 0.28, PAL.steelDark, { mat: MAT.steel });
  // mast
  b.box(-7.3, roofY + 0.48, -1.75, 0.055, 0.84, 0.055, PAL.steelLight, { mat: MAT.steel });
  b.box(-7.3, roofY + 0.56, -1.75, 0.32, 0.035, 0.035, PAL.steelLight, { mat: MAT.steel });
  b.box(-7.3, roofY + 0.74, -1.75, 0.22, 0.03, 0.03, PAL.steelLight, { mat: MAT.steel });
  b.box(-7.3, roofY + 0.93, -1.75, 0.085, 0.085, 0.085, PAL.beaconRed, { mat: MAT.emissive });
  WORLD.beacons.push({ pos: [-7.3, roofY + 0.95, -1.75], size: 0.55, color: [1.0, 0.18, 0.08], phase: 0.1, rate: 0.9 });
  // life raft canisters
  for (const ox of [-0.3, 0.0]) b.box(-7.9 + ox, roofY + 0.16, -0.98, 0.22, 0.17, 0.22, PAL.white, { mat: MAT.paintClean });
  // roof floodlight
  b.box(-6.86, roofY + 0.52, -0.86, 0.05, 0.86, 0.05, PAL.steelDark, { mat: MAT.steel });
  b.box(-6.86, roofY + 0.98, -0.78, 0.2, 0.12, 0.2, PAL.steelDark, { mat: MAT.steel });
  b.box(-6.86, roofY + 0.98, -0.67, 0.15, 0.085, 0.035, PAL.warmBright, { mat: MAT.window });
  WORLD.platformLamps.push({ pos: [-6.86, roofY + 0.96, -0.6], size: 0.44, color: [1.0, 0.72, 0.38], light: true });
  // stairs to upper landing on the +X side
  addStairsZ(b, -6.45, DECK, 0.22, ay0 + fh, -0.82, 0.34, { step: PAL.steel, rail: PAL.yellow });
  b.box(-6.45, ay0 + fh, -0.72, 0.48, 0.055, 0.42, PAL.steel, { mat: MAT.deck });
  addRailing(b, -6.68, -0.52, -6.22, -0.52, ay0 + fh, { h: 0.28, color: PAL.yellow });
  addRailing(b, -6.68, -0.52, -6.68, -0.9, ay0 + fh, { h: 0.28, color: PAL.yellow });
  b.box(-6.73, ay0 + fh + 0.28, -0.88, 0.05, 0.44, 0.26, PAL.orange, { mat: MAT.paint });
  b.box(-6.705, ay0 + fh + 0.3, -0.88, 0.03, 0.17, 0.16, PAL.warm, { mat: MAT.window });

  // --- pump / generator house ---
  const px0 = -5.15, px1 = -3.72, pz0 = 0.46, pz1 = 1.74, pcx = (px0 + px1) / 2, pcz = (pz0 + pz1) / 2;
  b.box(pcx, DECK + 0.035, pcz, 1.5, 0.07, 1.36, PAL.steelDark, { mat: MAT.deck });
  b.box(pcx, DECK + 0.38, pcz, 1.38, 0.62, 1.24, PAL.cream, { mat: MAT.paint });
  b.box(pcx, DECK + 0.16, pcz, 1.4, 0.16, 1.26, PAL.orange, { mat: MAT.paint });
  b.box(pcx, DECK + 0.7, pcz, 1.5, 0.07, 1.34, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(pcx, DECK + 0.745, pcz, 1.42, 0.025, 1.26, PAL.yellow, { mat: MAT.paint });
  // louver vents and lit porthole windows on +Z face
  for (let i = 0; i < 4; i++) b.box(px0 + 0.24, DECK + 0.28 + i * 0.075, pz1 + 0.02, 0.32, 0.045, 0.045, PAL.steelDark, { mat: MAT.steel });
  b.box(px1 - 0.26, DECK + 0.42, pz1 + 0.025, 0.25, 0.24, 0.045, PAL.steelDark, { mat: MAT.steel });
  b.box(px1 - 0.26, DECK + 0.42, pz1 + 0.05, 0.18, 0.17, 0.03, PAL.warm, { mat: MAT.window });
  // name plate + voxel lettering NS-07
  b.box(pcx + 0.18, DECK + 0.5, pz1 + 0.015, 0.78, 0.22, 0.035, PAL.navyDeep, { mat: MAT.paint });
  addVoxelText(b, 'NS-07', pcx - 0.11, DECK + 0.42, pz1 + 0.03, '+z', 0.033, PAL.white, MAT.paintClean, 0.028);
  // roof kit: exhaust stack, AC, vent pipes, ladder
  b.box(px0 + 0.34, DECK + 0.94, pz0 + 0.35, 0.2, 0.42, 0.2, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(px0 + 0.34, DECK + 1.18, pz0 + 0.35, 0.26, 0.06, 0.26, PAL.rustDark, { mat: MAT.rust });
  b.box(pcx + 0.3, DECK + 0.86, pcz - 0.15, 0.48, 0.2, 0.42, PAL.steelLight, { mat: MAT.steelWorn });
  for (let i = 0; i < 4; i++) b.box(pcx + 0.12 + i * 0.11, DECK + 0.865, pcz + 0.07, 0.05, 0.16, 0.03, PAL.steelDark, { mat: MAT.steel });
  addLadder(b, px1 + 0.03, DECK, DECK + 0.76, pz0 + 0.3, PAL.yellow);
  // floodlight on pump house corner
  b.box(px1 - 0.08, DECK + 0.99, pz1 - 0.08, 0.06, 0.5, 0.06, PAL.steelDark, { mat: MAT.steel });
  b.box(px1 - 0.08, DECK + 1.23, pz1 - 0.02, 0.18, 0.1, 0.16, PAL.steelDark, { mat: MAT.steel });
  b.box(px1 - 0.08, DECK + 1.23, pz1 + 0.065, 0.13, 0.07, 0.03, PAL.warmBright, { mat: MAT.window });
  WORLD.platformLamps.push({ pos: [px1 - 0.08, DECK + 1.2, pz1 + 0.13], size: 0.4, color: [1.0, 0.72, 0.38], light: true });

  // --- storage tanks ---
  addTankY(b, -4.28, DECK, -1.66, 0.38, 0.98, PAL.cream, PAL.yellow, { midBand: true });
  addTankY(b, -3.42, DECK, -1.72, 0.31, 0.82, PAL.white, PAL.orange, {});
  addTankX(b, -7.82, -6.84, DECK + 0.34, 1.38, 0.24, PAL.cream, PAL.orange);
  b.box(-4.28, DECK + 1.07, -1.66, 0.1, 0.05, 0.1, PAL.red, { mat: MAT.paint });
  // vertical pipes linking tanks to pump house
  addPipeLine(b, [-4.28, DECK + 0.4, -1.28], [-4.28, DECK + 0.4, 0.46], 0.075, PAL.yellow, PAL.steelDark, 0.45);
  addPipeLine(b, [-3.42, DECK + 0.34, -1.4], [-3.42, DECK + 0.34, 0.46], 0.065, PAL.steelLight, PAL.steelDark, 0.4);
  addPipeLine(b, [-3.42, DECK + 0.34, 0.46], [-3.42, DECK + 0.86, 0.46], 0.065, PAL.steelLight, PAL.steelDark, 0.4);
  b.box(-4.28, DECK + 0.4, -1.28, 0.17, 0.17, 0.17, PAL.steelDark, { mat: MAT.steel });
  // long deck pipe run along front edge
  addPipeLine(b, [-8.2, DECK + 0.16, 2.06], [-2.4, DECK + 0.16, 2.06], 0.09, PAL.yellow, PAL.steelDark, 0.55, { mat: MAT.paint });
  addValveWheel(b, -7.15, DECK + 0.16, 2.06, PAL.red, [0, 0, 0.16]);
  addValveWheel(b, -5.62, DECK + 0.16, 2.06, PAL.red, [0, 0, 0.16]);
  addValveWheel(b, -3.65, DECK + 0.16, 2.06, PAL.yellowBright, [0, 0, 0.16]);
  b.box(-4.9, DECK + 0.16, 2.06, 0.24, 0.24, 0.24, PAL.steelDark, { mat: MAT.steel });
  b.box(-4.9, DECK + 0.36, 2.06, 0.18, 0.16, 0.18, PAL.red, { mat: MAT.paint });

  // --- derrick ---
  const dcx = -5.55, dcz = -0.55, dBot = DECK + 0.08, dTop = 4.55;
  const halfAt = (y) => lerp(0.74, 0.3, sat((y - dBot) / (dTop - dBot)));
  const corner = (i, y) => {
    const h = halfAt(y);
    return [dcx + (i === 0 || i === 3 ? -h : h), y, dcz + (i < 2 ? -h : h)];
  };
  b.box(dcx, DECK + 0.05, dcz, 1.88, 0.1, 1.88, PAL.steelDark, { mat: MAT.deck });
  b.box(dcx, DECK + 0.11, dcz, 1.78, 0.035, 1.78, PAL.yellow, { mat: MAT.paint });
  // drill floor rotary table
  for (let i = 0; i < 3; i++) {
    const r = 0.24 - i * 0.045;
    b.box(dcx, DECK + 0.16 + i * 0.045, dcz, r * 2, 0.045, r * 1.72, i === 1 ? PAL.red : PAL.steelDark, { mat: MAT.steelWorn });
    b.box(dcx, DECK + 0.16 + i * 0.045, dcz, r * 1.72, 0.045, r * 2, i === 1 ? PAL.red : PAL.steelDark, { mat: MAT.steelWorn });
  }
  // central drill string
  for (let i = 0; i < 13; i++) {
    const y = DECK + 0.35 + i * 0.3;
    b.box(dcx, y, dcz, 0.105, 0.3, 0.105, i % 3 === 0 ? PAL.yellowDark : PAL.steel, { mat: MAT.steelWorn });
    if (i % 3 === 0) b.box(dcx, y, dcz, 0.15, 0.06, 0.15, PAL.steelDark, { mat: MAT.steel });
  }
  // 8 lattice sections
  const nLev = 8;
  for (let j = 0; j < nLev; j++) {
    const y0 = lerp(dBot, dTop, j / nLev), y1 = lerp(dBot, dTop, (j + 1) / nLev);
    const colA = j % 2 === 0 ? PAL.red : PAL.white, colB = j % 2 === 0 ? PAL.white : PAL.red;
    for (let i = 0; i < 4; i++) {
      const c0 = corner(i, y0), c1 = corner(i, y1), c2 = corner((i + 1) % 4, y1), c3 = corner((i + 1) % 4, y0);
      b.beam(c0, c1, 0.085, colA, { mat: MAT.paint });
      b.beam([c1[0], y1, c1[2]], [c2[0], y1, c2[2]], 0.055, colA, { mat: MAT.paint });
      b.beam(c0, c2, 0.042, colB, { mat: MAT.paint });
      b.beam(c3, c1, 0.042, colB, { mat: MAT.paint });
    }
    // mid-level horizontal ring
    for (let i = 0; i < 4; i++) {
      const a = corner(i, (y0 + y1) / 2), c = corner((i + 1) % 4, (y0 + y1) / 2);
      b.beam(a, c, 0.034, PAL.steelLight, { mat: MAT.steelWorn });
    }
  }
  // base gussets
  for (let i = 0; i < 4; i++) {
    const c = corner(i, dBot + 0.02);
    b.box(c[0], dBot + 0.06, c[2], 0.2, 0.12, 0.2, PAL.steelDark, { mat: MAT.steel });
  }
  // monkey board
  const mbY = 3.06;
  b.box(dcx, mbY, dcz, 1.12, 0.055, 1.12, PAL.steel, { mat: MAT.deck });
  b.box(dcx, mbY + 0.045, dcz + 0.53, 1.12, 0.06, 0.055, PAL.yellow, { mat: MAT.paint });
  b.box(dcx + 0.53, mbY + 0.045, dcz, 0.055, 0.06, 1.12, PAL.yellow, { mat: MAT.paint });
  addRailing(b, dcx - 0.52, dcz + 0.55, dcx + 0.52, dcz + 0.55, mbY + 0.03, { h: 0.24, color: PAL.yellow });
  addRailing(b, dcx + 0.55, dcz - 0.5, dcx + 0.55, dcz + 0.55, mbY + 0.03, { h: 0.24, color: PAL.yellow });
  addRailing(b, dcx - 0.55, dcz - 0.5, dcx - 0.55, dcz + 0.55, mbY + 0.03, { h: 0.24, color: PAL.yellow });
  addLadder(b, dcx + 0.28, DECK + 0.14, mbY - 0.04, dcz + 0.62, PAL.yellow);
  addLadder(b, dcx + 0.28, mbY + 0.05, dTop - 0.08, dcz + 0.4, PAL.yellow);
  // crown block + sheaves + warning beacon
  b.box(dcx, dTop + 0.04, dcz, 0.82, 0.08, 0.82, PAL.steelDark, { mat: MAT.deck });
  b.box(dcx, dTop + 0.19, dcz, 0.46, 0.26, 0.32, PAL.yellow, { mat: MAT.paint });
  b.box(dcx, dTop + 0.19, dcz + 0.17, 0.32, 0.18, 0.04, PAL.steelDark, { mat: MAT.steel });
  b.box(dcx, dTop + 0.36, dcz, 0.07, 0.22, 0.07, PAL.steelDark, { mat: MAT.steel });
  b.box(dcx, dTop + 0.49, dcz, 0.1, 0.1, 0.1, PAL.beaconRed, { mat: MAT.emissive });
  WORLD.beacons.push({ pos: [dcx, dTop + 0.5, dcz], size: 0.8, color: [1.0, 0.16, 0.07], phase: 0.4, rate: 1.0 });
  addRailing(b, dcx - 0.4, dcz + 0.41, dcx + 0.4, dcz + 0.41, dTop + 0.08, { h: 0.2, color: PAL.yellow });
  // derrick floodlights
  b.box(dcx + 0.36, 3.62, dcz + 0.3, 0.2, 0.12, 0.16, PAL.steelDark, { mat: MAT.steel });
  b.box(dcx + 0.36, 3.62, dcz + 0.39, 0.15, 0.085, 0.03, PAL.warmBright, { mat: MAT.window });
  b.box(dcx - 0.36, 3.62, dcz + 0.3, 0.2, 0.12, 0.16, PAL.steelDark, { mat: MAT.steel });
  b.box(dcx - 0.36, 3.62, dcz + 0.39, 0.15, 0.085, 0.03, PAL.warmBright, { mat: MAT.window });
  WORLD.platformLamps.push({ pos: [dcx, 3.55, dcz + 0.5], size: 0.58, color: [1.0, 0.68, 0.34], light: true });

  // --- main crane base + winch housing ---
  const [cx, cy, cz] = CRANE.pivot;
  b.box(cx, DECK + 0.05, cz, 0.64, 0.1, 0.64, PAL.steelDark, { mat: MAT.deck });
  for (let i = 0; i < 4; i++) b.box(cx + (i - 1.5) * 0.15, DECK + 0.08, cz + 0.33, 0.14, 0.1, 0.035, i % 2 ? PAL.black : PAL.yellowBright, { mat: MAT.paint });
  const pedLayers = 6;
  for (let i = 0; i < pedLayers; i++) {
    const y = DECK + 0.1 + (i + 0.5) * 0.135;
    const cc = i === 0 || i === pedLayers - 1 ? PAL.yellowDark : (i % 2 ? PAL.yellow : PAL.yellowBright);
    b.box(cx, y, cz, 0.5, 0.135, 0.42, cc, { mat: MAT.paint });
    b.box(cx, y, cz, 0.42, 0.135, 0.5, cc, { mat: MAT.paint });
  }
  b.box(cx, cy - 0.05, cz, 0.62, 0.1, 0.62, PAL.steelDark, { mat: MAT.steelWorn });
  // small service platform + ladder around pedestal
  b.box(cx + 0.1, DECK + 0.46, cz + 0.38, 0.58, 0.055, 0.34, PAL.steel, { mat: MAT.deck });
  addRailing(b, cx - 0.18, cz + 0.55, cx + 0.38, cz + 0.55, DECK + 0.49, { h: 0.24, color: PAL.yellow });
  addLadder(b, cx + 0.33, DECK, DECK + 0.48, cz + 0.38, PAL.yellow);
  // winch motor housing & bracket
  b.box(cx + 0.34, DECK + 0.32, cz + 0.04, 0.3, 0.5, 0.42, PAL.yellowDark, { mat: MAT.paint });
  b.box(cx + 0.34, DECK + 0.6, cz + 0.04, 0.34, 0.07, 0.46, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(CRANE.winchPos[0], CRANE.winchPos[1] - 0.18, CRANE.winchPos[2], 0.42, 0.34, 0.32, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(CRANE.winchPos[0], CRANE.winchPos[1] + 0.06, CRANE.winchPos[2] + 0.17, 0.44, 0.08, 0.04, PAL.yellow, { mat: MAT.paint });
  // winch drum (rotating, built in craneWinchBatch)
  const wb = WORLD.craneWinchBatch;
  wb.box(0, 0, 0, 0.27, 0.27, 0.24, PAL.steelDark, { mat: MAT.steelWorn });
  wb.box(0, 0.02, 0.125, 0.24, 0.045, 0.015, PAL.yellow, { mat: MAT.paint });
  wb.box(0, -0.02, -0.125, 0.24, 0.045, 0.015, PAL.yellow, { mat: MAT.paint });
  wb.box(0.12, 0, 0, 0.035, 0.24, 0.015, PAL.steelLight, { mat: MAT.steel });
  wb.box(-0.12, 0, 0, 0.035, 0.24, 0.015, PAL.steelLight, { mat: MAT.steel });
  wb.box(0, 0, 0.15, 0.38, 0.38, 0.035, PAL.yellow, { mat: MAT.paint });
  wb.box(0, 0, -0.15, 0.38, 0.38, 0.035, PAL.yellow, { mat: MAT.paint });

  // --- secondary small crane (front-left) ---
  const scx = -8.08, scz = 1.72, scy = DECK;
  b.box(scx, scy + 0.05, scz, 0.46, 0.1, 0.46, PAL.steelDark, { mat: MAT.deck });
  b.box(scx, scy + 0.34, scz, 0.34, 0.52, 0.34, PAL.yellow, { mat: MAT.paint });
  b.box(scx, scy + 0.62, scz, 0.42, 0.06, 0.42, PAL.steelDark, { mat: MAT.steel });
  const sBase = [scx, scy + 0.65, scz];
  const sTip = CRANE.smallTip;
  const sDir = v3.norm(v3.sub(sTip, sBase)), sLen = v3.len(v3.sub(sTip, sBase));
  const sPerp = v3.norm(v3.cross(sDir, [0, 1, 0]));
  for (const side of [-1, 1]) {
    const o = v3.scale(sPerp, 0.11 * side);
    b.beam(v3.add(sBase, o), v3.add(sTip, v3.scale(o, 0.5)), 0.05, PAL.yellow, { mat: MAT.paint });
    b.beam(v3.add(sBase, v3.scale(o, 0.55)), v3.add(v3.lerp(sBase, sTip, 0.5), o), 0.04, PAL.yellowBright, { mat: MAT.paint });
    b.beam(v3.add(v3.lerp(sBase, sTip, 0.5), o), v3.add(sTip, v3.scale(o, 0.5)), 0.04, PAL.yellowBright, { mat: MAT.paint });
  }
  for (let i = 1; i < 6; i++) {
    const t = i / 6, p = v3.lerp(sBase, sTip, t), w = 0.11 * (1 - t * 0.5);
    b.beam(v3.add(p, v3.scale(sPerp, -w)), v3.add(p, v3.scale(sPerp, w)), 0.032, PAL.yellowDark, { mat: MAT.paint });
  }
  b.box(sTip[0], sTip[1] + 0.03, sTip[2], 0.16, 0.16, 0.16, PAL.steelDark, { mat: MAT.steel });
  b.box(scx + 0.2, scy + 0.72, scz - 0.12, 0.26, 0.26, 0.24, PAL.yellowBright, { mat: MAT.paint });
  b.box(scx + 0.32, scy + 0.73, scz - 0.12, 0.025, 0.15, 0.17, PAL.glassDark, { mat: MAT.glassDark });
  b.box(scx + 0.2, scy + 0.89, scz - 0.12, 0.08, 0.08, 0.08, PAL.beaconAmber, { mat: MAT.emissive });
  WORLD.beacons.push({ pos: [scx + 0.2, scy + 0.9, scz - 0.12], size: 0.5, color: [1.0, 0.55, 0.12], phase: 0.7, rate: 0.75 });
  addLadder(b, scx + 0.2, DECK, DECK + 0.62, scz, PAL.yellow);

  // --- helipad ---
  const hp = HELIPAD, step = 0.16;
  for (let ix = -7; ix <= 7; ix++) for (let iz = -7; iz <= 7; iz++) {
    const dx = (ix + 0.5) * step, dz = (iz + 0.5) * step, r = Math.hypot(dx, dz);
    if (r > hp.r) continue;
    let cc;
    if (r > hp.r - 0.055) cc = PAL.steelDark;
    else if (r > 0.84) cc = (Math.floor((Math.atan2(dz, dx) + PI) / (PI / 6)) % 2 === 0) ? PAL.yellowBright : PAL.white;
    else {
      const onH = ((Math.abs(Math.abs(dx) - 0.2) < 0.07 && Math.abs(dz) < 0.31) || (Math.abs(dx) < 0.2 && Math.abs(dz) < 0.07));
      if (onH) cc = PAL.white;
      else {
        const n = hash2(ix * 1.7 + 3, iz * 2.3 + 1);
        cc = n > 0.72 ? PAL.greenBright : (n > 0.25 ? PAL.green : PAL.greenDark);
      }
    }
    b.box(hp.x + dx, hp.y + 0.03 + (r > 0.84 ? 0.012 : 0), hp.z + dz, step * 0.96, 0.065, step * 0.96, cc, { mat: r > 0.84 ? MAT.paint : MAT.deck });
  }
  // safety net rim ring
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU, r = hp.r + 0.065;
    b.box(hp.x + Math.cos(a) * r, hp.y - 0.02, hp.z + Math.sin(a) * r, 0.3, 0.03, 0.045, i % 2 ? PAL.yellow : PAL.steelDark, { mat: MAT.paint, ry: -a + PI / 2 });
  }
  // pad support trusses
  b.box(hp.x, hp.y - 0.09, hp.z, 1.86, 0.09, 0.24, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(hp.x, hp.y - 0.09, hp.z, 0.24, 0.09, 1.86, PAL.steelDark, { mat: MAT.steelWorn });
  b.beam([-2.2, 0.92, 0.55], [-1.2, hp.y - 0.12, 0.55], 0.13, PAL.steelWorn, { mat: MAT.paint });
  b.beam([-2.65, 0.4, 1.55], [-1.55, hp.y - 0.14, 0.95], 0.13, PAL.yellow, { mat: MAT.paint });
  b.beam([-2.65, 0.4, -1.55], [-1.55, hp.y - 0.14, 0.15], 0.13, PAL.yellow, { mat: MAT.paint });
  b.beam([-2.65, 0.84, 0.55], [-1.65, hp.y - 0.14, 0.55], 0.15, PAL.steelWorn, { mat: MAT.paint });
  b.beam([-1.65, DECK, 0.55], [-1.65, hp.y - 0.12, 0.55], 0.16, PAL.yellowDark, { mat: MAT.paint });
  addStairsZ(b, -2.3, DECK, -0.96, hp.y, -0.43, 0.28, { step: PAL.steel, rail: PAL.yellow });
  // helipad perimeter lights
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2, r = hp.r - 0.03;
    const lx = hp.x + Math.cos(a) * r, lz = hp.z + Math.sin(a) * r;
    b.box(lx, hp.y + 0.085, lz, 0.075, 0.05, 0.075, PAL.beaconGreen, { mat: MAT.emissive });
    WORLD.helipadLights.push([lx, hp.y + 0.1, lz]);
  }
  WORLD.beacons.push({ pos: [hp.x, hp.y + 0.22, hp.z - hp.r + 0.12], size: 0.62, color: [0.25, 1.0, 0.55], phase: 0.2, rate: 1.2, green: true });

  // --- lifeboats with davits ---
  addLifeboat(b, -6.15, 1.38, 2.53, 0.86, 0.03);
  addLifeboat(b, -4.72, 1.38, -2.53, 0.86, -0.03);
  for (const [bx, bz, sgn] of [[-6.15, 2.53, 1], [-4.72, -2.53, -1]]) {
    for (const ox of [-0.32, 0.32]) {
      b.box(bx + ox, DECK + 0.44, bz - sgn * 0.3, 0.07, 0.88, 0.07, PAL.yellow, { mat: MAT.paint });
      b.beam([bx + ox, DECK + 0.86, bz - sgn * 0.3], [bx + ox, DECK + 0.95, bz + sgn * 0.02], 0.065, PAL.yellow, { mat: MAT.paint });
      b.beam([bx + ox, DECK + 0.78, bz - sgn * 0.3], [bx + ox, DECK + 0.84, bz - sgn * 0.14], 0.04, PAL.steelDark, { mat: MAT.steel });
      b.box(bx + ox, DECK + 0.7, bz + sgn * 0.01, 0.025, 0.46, 0.025, PAL.steelDark, { mat: MAT.steel });
    }
  }

  // --- flare boom ---
  const fb = [-8.36, DECK + 0.16, -0.36], ft = [-8.92, 3.7, -0.92];
  const fdir = v3.norm(v3.sub(ft, fb)), flen = v3.len(v3.sub(ft, fb));
  const fside = v3.norm(v3.cross(fdir, [0.2, 0, 1]));
  for (const s of [-1, 1]) {
    const o = v3.scale(fside, 0.13 * s);
    b.beam(v3.add(fb, o), v3.add(ft, v3.scale(o, 0.45)), 0.06, PAL.yellow, { mat: MAT.paint });
    for (let i = 0; i < 8; i++) {
      const t0 = i / 8, t1 = (i + 1) / 8, p0 = v3.lerp(fb, ft, t0), p1 = v3.lerp(fb, ft, t1);
      const w0 = 0.13 * (1 - t0 * 0.55), w1 = 0.13 * (1 - t1 * 0.55);
      b.beam(v3.add(p0, v3.scale(fside, s * w0)), v3.add(p1, v3.scale(fside, -s * w1)), 0.038, i % 2 ? PAL.red : PAL.white, { mat: MAT.paint });
      b.beam(v3.add(p0, v3.scale(fside, -s * w0)), v3.add(p1, v3.scale(fside, s * w1)), 0.038, i % 2 ? PAL.white : PAL.red, { mat: MAT.paint });
    }
  }
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, p = v3.lerp(fb, ft, t), w = 0.13 * (1 - t * 0.55);
    b.beam(v3.add(p, v3.scale(fside, -w)), v3.add(p, v3.scale(fside, w)), 0.036, PAL.yellowBright, { mat: MAT.paint });
  }
  b.box(-8.42, DECK + 0.16, -0.36, 0.48, 0.14, 0.48, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(ft[0], ft[1] + 0.02, ft[2], 0.2, 0.22, 0.2, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(ft[0], ft[1] + 0.16, ft[2], 0.14, 0.16, 0.14, PAL.rustDark, { mat: MAT.rust });
  b.box(ft[0] + 0.12, ft[1] + 0.1, ft[2] + 0.1, 0.07, 0.1, 0.07, PAL.red, { mat: MAT.paint });
  // flare tip pilot light (visible as a small glow even when quiet)
  WORLD.beacons.push({ pos: [FLARE_TIP[0], FLARE_TIP[1] + 0.12, FLARE_TIP[2]], size: 0.55, color: [1.0, 0.5, 0.18], phase: 0.0, rate: 1.4 });

  // --- underwater inspection spotlights ---
  for (const [lx, ly, lz, tx, ty, tz] of [[-2.42, -1.1, 1.25, 1.1, -2.9, 1.6], [-2.42, -2.25, -1.3, 1.0, -2.9, -0.6]]) {
    b.box(lx, ly, lz, 0.24, 0.2, 0.24, PAL.steelDark, { mat: MAT.steelWorn });
    b.box(lx + 0.14, ly, lz, 0.04, 0.14, 0.14, PAL.cyan, { mat: MAT.emissive });
    WORLD.spotlights.push({ pos: [lx + 0.16, ly, lz], dir: v3.norm(v3.sub([tx, ty, tz], [lx + 0.16, ly, lz])), len: 2.7, radius: 0.75, color: [0.35, 0.92, 1.0], intensity: 0.5 });
  }
  // underwater power cables
  for (const [lx, lz, ex, ez] of [[-8.05, -1.55, -8.7, -2.6], [-2.65, 1.55, -1.9, 2.9], [-2.65, -1.55, -1.5, -3.0]]) {
    b.beam([lx, -3.72, lz], [ex, -3.7, ez], 0.09, PAL.black, { mat: MAT.rubber });
    b.beam([ex, -3.7, ez], [ex + (ex < -5 ? -0.4 : 0.6), -3.72, ez + (ez < 0 ? -0.3 : 0.3)], 0.075, PAL.black, { mat: MAT.rubber });
  }

  // --- deck clutter: crates, barrels, gas bottles, hose reel, signs ---
  const clutter = [
    [-4.65, 0.7, 0.38, 0.3, 0.26, 0.26, PAL.orange], [-4.3, 0.72, 0.62, 0.28, 0.22, 0.3, PAL.yellow],
    [-6.05, 0.62, 0.72, 0.3, 0.26, 0.3, PAL.steelLight], [-6.3, 0.66, 0.9, 0.22, 0.2, 0.22, PAL.orangeBright],
    [-3.15, 1.0, 0.5, 0.26, 0.24, 0.26, PAL.yellowDark], [-3.45, 1.04, 0.82, 0.22, 0.28, 0.22, PAL.red],
    [-8.18, 0.36, 0.86, 0.22, 0.24, 0.22, PAL.navy], [-8.2, 0.92, -0.74, 0.26, 0.2, 0.24, PAL.yellow],
  ];
  for (const [x, z, y0, sx, sy, sz, cc] of clutter) {
    b.box(x, y0 + sy / 2 + 0.02, z, sx, sy, sz, cc, { mat: MAT.paint, ry: 0.2 });
    b.box(x, y0 + sy + 0.04, z, sx * 1.03, 0.03, sz * 1.03, PAL.steelDark, { mat: MAT.steel });
  }
  // hose reel
  for (const s of [-1, 1]) b.box(-3.2, DECK + 0.2, 1.78, 0.05, 0.32, 0.32, PAL.steelDark, { mat: MAT.steel, ry: 0 });
  for (let i = 0; i < 4; i++) b.box(-3.2, DECK + 0.2 + i * 0.075, 1.78, 0.16, 0.06, 0.25, i % 2 ? PAL.orangeDark : PAL.steelDark, { mat: MAT.rubber });
  // gas bottles near pump house
  for (let i = 0; i < 3; i++) {
    b.box(-5.28, DECK + 0.17, 0.75 + i * 0.16, 0.12, 0.3, 0.12, i === 1 ? PAL.red : PAL.steelLight, { mat: MAT.paint });
    b.box(-5.28, DECK + 0.34, 0.75 + i * 0.16, 0.055, 0.07, 0.055, PAL.steelDark, { mat: MAT.steel });
  }
  // floodlight masts at corners
  for (const [mx, mz, ry] of [[-8.32, 1.95, 0.35], [-2.38, -1.98, -2.5]]) {
    b.box(mx, DECK + 0.72, mz, 0.06, 1.44, 0.06, PAL.steelLight, { mat: MAT.steel });
    b.box(mx, DECK + 1.48, mz, 0.26, 0.12, 0.2, PAL.steelDark, { mat: MAT.steel, ry });
    const dx = Math.sin(ry) * 0.12, dz = Math.cos(ry) * 0.12;
    b.box(mx + dx, DECK + 1.48, mz + dz, 0.18, 0.085, 0.035, PAL.warmBright, { mat: MAT.window, ry });
    WORLD.platformLamps.push({ pos: [mx + dx * 2, DECK + 1.46, mz + dz * 2], size: 0.42, color: [1.0, 0.7, 0.36], light: true });
  }
  // platform rotating radar (separate batch, local coords)
  const rb = WORLD.platformRadarBatch;
  rb.box(0, 0, 0, 0.12, 0.16, 0.12, PAL.steelDark, { mat: MAT.steel });
  rb.box(0, 0.08, 0, 0.78, 0.07, 0.1, PAL.white, { mat: MAT.paintClean });
  rb.box(0, 0.08, 0.02, 0.6, 0.085, 0.055, PAL.steelDark, { mat: MAT.steel });
  rb.box(0.36, 0.08, 0, 0.05, 0.11, 0.12, PAL.orange, { mat: MAT.paint });
  b.box(-7.55, roofY + 0.2, -1.95, 0.16, 0.34, 0.16, PAL.steelDark, { mat: MAT.steel });

  // --- tiny workers in helmets ---
  addWorker(b, -4.55, DECK + 0.01, 0.28, 0.4, PAL.yellowBright, PAL.orangeBright);
  addWorker(b, -3.2, DECK + 0.01, 0.92, -0.6, PAL.white, PAL.yellowBright);
  addWorker(b, -6.55, DECK + 0.01, 1.72, 0.2, PAL.white, PAL.orangeBright);
  addWorker(b, -7.28, roofY + 0.065, -1.34, 0.5, PAL.yellowBright, PAL.orangeBright);
  addWorker(b, -2.12, hp.y + 0.065, -0.12, 2.4, PAL.yellowBright, PAL.orangeBright);
  addWorker(b, -5.15, mbY + 0.03, -0.9, 0.1, PAL.white, PAL.yellowBright, PAL.steelDark);
  addWorker(b, -8.15, DECK + 0.01, 0.96, 1.2, PAL.orangeBright, PAL.yellowBright);
}

// --- Static crane boom (local to slew pivot) --------------------------------
function buildCraneBoom() {
  const b = WORLD.craneBoomBatch, L = CRANE.boomLen;
  // slew ring + counterweight + operator cab
  b.box(0, -0.04, 0, 0.62, 0.1, 0.62, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(0, 0.04, 0, 0.52, 0.09, 0.52, PAL.yellow, { mat: MAT.paint });
  b.box(-0.34, 0.16, 0, 0.34, 0.3, 0.44, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(-0.34, 0.16, 0.225, 0.28, 0.07, 0.02, PAL.yellowBright, { mat: MAT.paint });
  b.box(-0.34, 0.16, -0.225, 0.28, 0.07, 0.02, PAL.yellowBright, { mat: MAT.paint });
  b.box(0.16, 0.27, 0.2, 0.4, 0.36, 0.36, PAL.yellow, { mat: MAT.paint });
  b.box(0.16, 0.47, 0.2, 0.44, 0.055, 0.4, PAL.yellowBright, { mat: MAT.paint });
  b.box(0.365, 0.3, 0.2, 0.03, 0.19, 0.27, PAL.glassDark, { mat: MAT.glassDark });
  b.box(0.16, 0.3, 0.385, 0.3, 0.19, 0.03, PAL.glassDark, { mat: MAT.glassDark });
  b.box(0.16, 0.3, 0.4, 0.04, 0.2, 0.015, PAL.steelDark, { mat: MAT.steel });
  b.box(0.16, 0.54, 0.2, 0.1, 0.09, 0.1, PAL.beaconAmber, { mat: MAT.emissive });
  WORLD.beacons.push({ pos: [0, 0, 0], dynamic: 'crane', size: 0.5, color: [1.0, 0.58, 0.15], phase: 0.3, rate: 0.8, offset: [0.16, 0.57, 0.2] });
  // A-frame mast
  const afTop = [-0.08, 0.72, 0];
  b.beam([-0.22, 0.12, 0.16], afTop, 0.055, PAL.yellow, { mat: MAT.paint });
  b.beam([-0.22, 0.12, -0.16], afTop, 0.055, PAL.yellow, { mat: MAT.paint });
  b.beam([0.1, 0.12, 0.15], afTop, 0.05, PAL.yellow, { mat: MAT.paint });
  b.beam([0.1, 0.12, -0.15], afTop, 0.05, PAL.yellow, { mat: MAT.paint });
  b.box(afTop[0], afTop[1], 0, 0.12, 0.12, 0.12, PAL.steelDark, { mat: MAT.steel });
  // boom lattice, built along +X
  const x0 = 0.22, x1 = L;
  const botA = (x) => [x, 0.03, -0.16], botB = (x) => [x, 0.03, 0.16], top = (x) => [x, 0.34 - 0.1 * (x - x0) / (x1 - x0), 0];
  b.beam(botA(x0), botA(x1), 0.065, PAL.yellow, { mat: MAT.paint });
  b.beam(botB(x0), botB(x1), 0.065, PAL.yellow, { mat: MAT.paint });
  b.beam(top(x0), top(x1), 0.065, PAL.yellowBright, { mat: MAT.paint });
  const bays = 9;
  for (let i = 0; i <= bays; i++) {
    const t = i / bays, x = lerp(x0, x1, t);
    b.beam(botA(x), top(x), 0.036, i % 2 ? PAL.yellowBright : PAL.yellow, { mat: MAT.paint });
    b.beam(botB(x), top(x), 0.036, i % 2 ? PAL.yellow : PAL.yellowBright, { mat: MAT.paint });
    if (i < bays) {
      const xn = lerp(x0, x1, (i + 1) / bays);
      b.beam(botA(x), top(xn), 0.036, PAL.yellow, { mat: MAT.paint });
      b.beam(botB(x), top(xn), 0.036, PAL.yellow, { mat: MAT.paint });
      b.beam(botA(x), botB(xn), 0.032, PAL.yellowDark, { mat: MAT.paint });
      b.beam(botB(x), botA(xn), 0.032, PAL.yellowDark, { mat: MAT.paint });
    }
  }
  // tie rods from A-frame to boom
  b.beam(afTop, [1.25, 0.29, 0], 0.026, PAL.steelDark, { mat: MAT.steel });
  b.beam(afTop, [2.05, 0.22, 0], 0.026, PAL.steelDark, { mat: MAT.steel });
  b.beam(afTop, [L - 0.08, 0.15, 0], 0.024, PAL.steelDark, { mat: MAT.steel });
  // tip sheave block
  b.box(x1, 0.06, 0, 0.16, 0.26, 0.22, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(x1 - 0.05, 0.08, 0.12, 0.2, 0.16, 0.04, PAL.yellowBright, { mat: MAT.paint });
  b.box(x1 - 0.05, 0.08, -0.12, 0.2, 0.16, 0.04, PAL.yellowBright, { mat: MAT.paint });
  b.box(x1 + 0.04, 0.06, 0, 0.06, 0.12, 0.12, PAL.steel, { mat: MAT.steel });
}

// --- Seabed terrain, reef, pipelines ----------------------------------------
function buildSeabed(b) {
  // sand mosaic tiles
  const tile = 0.42;
  for (let x = -9.65; x <= 7.05; x += tile) {
    for (let z = -3.5; z <= 3.5; z += tile) {
      const R = BOTTLE.innerRAt(x) * 0.995;
      if (R < 3.96) continue;
      const zt = Math.sqrt(Math.max(0, R * R - 3.88 * 3.88));
      if (Math.abs(z) > zt - 0.05) continue;
      const n = hash2(x * 3.1 + 2, z * 4.3 + 1);
      const n2 = hash2(x * 7.7, z * 2.9 + 5);
      let cc = colMix(PAL.seabedDeep, PAL.seabedTeal, sat(n * 1.05 - 0.15) * 0.72);
      if (n2 > 0.76) cc = colMix(cc, PAL.sand, 0.36);
      else if (n > 0.6) cc = colMix(cc, PAL.turquoise, 0.14);
      else if (n < 0.2) cc = colMix(cc, PAL.sandDark, 0.45);
      const yy = basinHeightAt(x, z) + 0.025 + 0.015 * n2;
      b.box(x, yy, z, tile * 0.94, 0.085 + 0.04 * n2, tile * 0.94, cc, { mat: MAT.sand, ry: (n - 0.5) * 0.12 });
    }
  }
  // scattered boulders
  const rockCols = [colMix(PAL.seabedTeal, PAL.steelDark, 0.55), colMix(PAL.sandDark, PAL.seabedDeep, 0.45), colMix(PAL.steel, PAL.seabedTeal, 0.55)];
  for (let i = 0; i < 34; i++) {
    const x = rr(-9.2, 6.6), z = rr(-3.2, 3.2);
    const R = BOTTLE.innerRAt(x) * 0.99, zt = Math.sqrt(Math.max(0, R * R - 3.9 * 3.9));
    if (Math.abs(z) > zt - 0.2) continue;
    const cc = pick(rockCols), s = rr(0.16, 0.38);
    const y = basinHeightAt(x, z) + 0.06;
    b.box(x, y + s * 0.25, z, s, s * 0.55, s * rr(0.7, 1.1), cc, { mat: MAT.concrete, ry: rr(0, TAU) });
    b.box(x + s * 0.25, y + s * 0.14, z + s * 0.1, s * 0.6, s * 0.36, s * 0.55, colShade(cc, 0.82), { mat: MAT.concrete, ry: rr(0, TAU) });
    if (rand() > 0.4) b.box(x - s * 0.2, y + s * 0.18, z - s * 0.15, s * 0.5, s * 0.3, s * 0.45, colShade(cc, 1.12), { mat: MAT.concrete, ry: rr(0, TAU) });
  }
  // coral gardens
  const gardens = [
    [-9.15, 1.0, 1, PAL.coralPink, 1.05, 1], [-8.95, -0.9, 3, PAL.coralTeal, 1.0, 1], [-7.7, 2.55, 0, PAL.coralOrange, 0.95, 0],
    [-6.7, 2.85, 2, PAL.coralYellow, 1.05, 1], [-5.2, 2.95, 1, PAL.coralPink, 1.0, 1], [-3.75, 2.75, 0, PAL.coralPurple, 0.9, 1],
    [-2.4, 2.85, 3, PAL.coralTeal, 1.05, 1], [-0.8, 2.65, 2, PAL.coralOrange, 0.95, 0], [0.9, 2.95, 1, PAL.coralPink, 0.9, 1],
    [2.6, 2.7, 0, PAL.coralYellow, 0.95, 1], [4.25, 2.65, 2, PAL.coralTeal, 1.0, 1], [5.7, 2.2, 3, PAL.coralPurple, 0.92, 1],
    [6.6, 0.55, 0, PAL.coralOrange, 0.85, 0], [5.95, -1.15, 1, PAL.coralPink, 0.9, 1], [4.55, -2.45, 2, PAL.coralYellow, 0.95, 1],
    [2.35, -2.85, 0, PAL.coralTeal, 0.9, 1], [0.15, -2.65, 3, PAL.coralPurple, 0.95, 1], [-2.25, -2.8, 1, PAL.coralPink, 0.88, 1],
    [-5.45, -2.95, 2, PAL.coralOrange, 0.9, 0], [-8.2, -2.55, 3, PAL.coralTeal, 0.92, 1],
  ];
  for (const [x, z, type, cc, sc, glow] of gardens) addCoral(b, x, z, type, cc, sc, glow);
  // swaying seaweed
  const weeds = [
    [-9.35, 0.25, 1.2], [-9.0, 1.65, 0.95], [-8.5, 2.5, 1.1], [-7.15, 2.95, 1.25], [-5.95, 2.75, 0.85], [-4.65, 3.0, 1.1],
    [-3.0, 2.95, 0.95], [-1.6, 2.75, 1.25], [-0.1, 2.95, 0.9], [1.65, 2.85, 1.2], [3.45, 2.85, 1.0], [5.05, 2.65, 1.15],
    [6.35, 1.55, 0.95], [6.75, -0.25, 1.05], [6.1, -1.75, 1.15], [4.95, -2.75, 0.9], [3.25, -2.85, 1.15], [1.35, -2.85, 0.95],
    [-0.95, -2.85, 1.1], [-3.35, -2.95, 0.9], [-6.55, -2.85, 1.0], [-8.55, -1.95, 1.1], [6.9, 0.95, 0.8], [2.35, 3.05, 0.75],
  ];
  for (let i = 0; i < weeds.length; i++) {
    const [x, z, h] = weeds[i];
    addSeaweed(b, x, z, h * (0.9 + 0.25 * hash1(i * 2.1)), i * 1.7, i % 3 === 0);
  }
  // seabed pipelines
  const py = -3.62;
  const mainRoute = [[-5.55, py, -1.92], [-3.2, py, -2.52], [-0.6, py, -2.6], [2.2, py, -2.52], [4.55, py, -1.92], [5.9, py, -0.62], [6.12, py, 0.55]];
  for (let i = 0; i < mainRoute.length - 1; i++) {
    addPipeLine(b, mainRoute[i], mainRoute[i + 1], 0.16, PAL.yellow, PAL.steelDark, 0.62, { groundY: -3.8, sleeper: PAL.steelWorn });
    b.box(mainRoute[i + 1][0], mainRoute[i + 1][1], mainRoute[i + 1][2], 0.24, 0.24, 0.24, PAL.yellowDark, { mat: MAT.paint });
  }
  const branchRoute = [[-2.65, py, -1.45], [-1.35, py, -0.25], [0.35, py, 0.12], [2.5, py, -0.15], [4.7, py, -0.42], [6.18, py, -0.22]];
  for (let i = 0; i < branchRoute.length - 1; i++) {
    addPipeLine(b, branchRoute[i], branchRoute[i + 1], 0.12, PAL.steelLight, PAL.steelDark, 0.58, { groundY: -3.8, sleeper: PAL.steelDark });
    b.box(branchRoute[i + 1][0], branchRoute[i + 1][1], branchRoute[i + 1][2], 0.19, 0.19, 0.19, PAL.steel, { mat: MAT.steelWorn });
  }
  // seabed valve stations and wellhead trees
  b.box(2.25, py + 0.06, -2.52, 0.36, 0.3, 0.36, PAL.red, { mat: MAT.paint });
  b.box(2.25, py + 0.26, -2.52, 0.22, 0.14, 0.22, PAL.yellow, { mat: MAT.paint });
  addValveWheel(b, 2.25, py + 0.12, -2.28, PAL.yellowBright, [0, 0, 0.1]);
  b.box(0.35, py + 0.04, 0.12, 0.3, 0.24, 0.3, PAL.steelDark, { mat: MAT.steelWorn });
  addValveWheel(b, 0.35, py + 0.2, 0.28, PAL.red, [0, 0, 0.1]);
  // extra wellhead + manifold at the platform base
  b.box(-1.35, -3.56, -0.25, 0.46, 0.42, 0.42, PAL.yellowDark, { mat: MAT.paint });
  b.box(-1.35, -3.3, -0.25, 0.24, 0.22, 0.24, PAL.red, { mat: MAT.paint });
  addValveWheel(b, -1.35, -3.35, 0.0, PAL.yellowBright, [0, 0, 0.1]);
  b.box(5.9, -3.5, -0.62, 0.38, 0.38, 0.38, PAL.steelDark, { mat: MAT.steelWorn });
  addValveWheel(b, 5.9, -3.42, -0.38, PAL.red, [0, 0, 0.1]);
  // riser pipes from seabed to the platform legs
  addPipeLine(b, [-5.55, -3.48, -1.9], [-5.55, -0.6, -1.55], 0.12, PAL.yellowDark, PAL.steelDark, 0.5);
  addPipeLine(b, [-2.65, -3.45, -1.45], [-2.65, -0.7, -1.55], 0.11, PAL.steelLight, PAL.steelDark, 0.5);
}

function buildWorldGeometry() {
  const b = WORLD.staticBatch;
  buildSeabed(b);
  buildPlatform(b);
  buildCraneBoom();
  return WORLD;
}
