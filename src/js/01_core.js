'use strict';
// ---------------------------------------------------------------------------
// Offshore Tide — a handcrafted WebGL2 voxel diorama in a glass bottle.
// Everything below is dependency-free vanilla JavaScript and custom GLSL.
// ---------------------------------------------------------------------------

const TAU = Math.PI * 2;
const LOOP = 27;
const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sat = (v) => clamp(v, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const fract = (x) => x - Math.floor(x);
const mod = (x, m) => ((x % m) + m) % m;
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
const dampAngle = (cur, target, lambda, dt) => {
  let d = mod(target - cur + PI, TAU) - PI;
  return cur + d * (1 - Math.exp(-lambda * dt));
};
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

function hash1(n) { return fract(Math.sin(n * 127.1 + 311.7) * 43758.5453123); }
function hash2(x, y) { return fract(Math.sin(x * 127.1 + y * 311.7 + 17.3) * 43758.5453123); }
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(27012026);
const rr = (a, b) => a + (b - a) * rand();
const pick = (arr) => arr[Math.floor(rand() * arr.length) % arr.length];

// --- vec3 (plain arrays) ---------------------------------------------------
const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  rotY: (a, ang) => { const c = Math.cos(ang), s = Math.sin(ang); return [a[0] * c + a[2] * s, a[1], -a[0] * s + a[2] * c]; },
};
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mix4 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];

// --- mat4 (column-major Float32Array) --------------------------------------
function m4() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; }
function m4Identity() { return m4(); }
function m4Mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return o;
}
function m4MulN(...ms) { let r = ms[0]; for (let i = 1; i < ms.length; i++) r = m4Mul(r, ms[i]); return r; }
function m4T(x, y, z) { const m = m4(); m[12] = x; m[13] = y; m[14] = z; return m; }
function m4S(x, y, z) { const m = m4(); m[0] = x; m[5] = y; m[10] = z; return m; }
function m4RX(a) { const m = m4(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
function m4RY(a) { const m = m4(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
function m4RZ(a) { const m = m4(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
function m4TRS(x, y, z, rx, ry, rz, sx, sy, sz) {
  let m = m4Mul(m4T(x, y, z), m4RY(ry));
  if (rx) m = m4Mul(m, m4RX(rx));
  if (rz) m = m4Mul(m, m4RZ(rz));
  return m4Mul(m, m4S(sx, sy, sz));
}
function m4FromBasis(origin, X, Y, Z) {
  const m = new Float32Array(16);
  m[0] = X[0]; m[1] = X[1]; m[2] = X[2]; m[3] = 0;
  m[4] = Y[0]; m[5] = Y[1]; m[6] = Y[2]; m[7] = 0;
  m[8] = Z[0]; m[9] = Z[1]; m[10] = Z[2]; m[11] = 0;
  m[12] = origin[0]; m[13] = origin[1]; m[14] = origin[2]; m[15] = 1;
  return m;
}
function m4BasisFwd(origin, fwd, upHint, scaleX = 1, scaleY = 1, scaleZ = 1) {
  const f = v3.norm(fwd);
  let up = upHint || [0, 1, 0];
  let r = v3.cross(f, up);
  if (v3.len(r) < 1e-4) { r = v3.cross(f, [1, 0, 0]); }
  r = v3.norm(r);
  const u = v3.cross(r, f);
  return m4FromBasis(origin, v3.scale(f, scaleX), v3.scale(u, scaleY), v3.scale(r, scaleZ));
}
function m4Between(a, b, thick, depth) {
  const d = v3.sub(b, a), len = v3.len(d) || 1e-5;
  const dir = v3.scale(d, 1 / len);
  const ref = Math.abs(dir[1]) < 0.94 ? [0, 1, 0] : [1, 0, 0];
  const x = v3.norm(v3.cross(ref, dir));
  const z = v3.cross(x, dir);
  const mid = v3.lerp(a, b, 0.5);
  return m4FromBasis(mid, v3.scale(x, thick), v3.scale(dir, len), v3.scale(z, depth === undefined ? thick : depth));
}
function m4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2), nf = 1 / (near - far), m = new Float32Array(16);
  m[0] = f / aspect; m[5] = f; m[10] = (far + near) * nf; m[11] = -1; m[14] = 2 * far * near * nf;
  return m;
}
function m4Ortho(l, r, b, t, n, f) {
  const m = new Float32Array(16);
  m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n);
  m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n); m[15] = 1;
  return m;
}
function m4LookAt(eye, target, up) {
  const z = v3.norm(v3.sub(eye, target));
  const x = v3.norm(v3.cross(up, z));
  const y = v3.cross(z, x);
  const m = new Float32Array(16);
  m[0] = x[0]; m[1] = y[0]; m[2] = z[0];
  m[4] = x[1]; m[5] = y[1]; m[6] = z[1];
  m[8] = x[2]; m[9] = y[2]; m[10] = z[2];
  m[12] = -v3.dot(x, eye); m[13] = -v3.dot(y, eye); m[14] = -v3.dot(z, eye); m[15] = 1;
  return m;
}
function m4Invert(a) {
  const o = new Float32Array(16);
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3], a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11], a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return m4();
  det = 1 / det;
  o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return o;
}
function m4Point(m, p) {
  const x = p[0], y = p[1], z = p[2];
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
}
function m4Dir(m, p) {
  const x = p[0], y = p[1], z = p[2];
  return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
}

// --- colour helpers (palette in sRGB hex, stored linear for lighting) ------
const srgbToLin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
function col(hex, em = 0) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [srgbToLin((n >> 16) & 255), srgbToLin((n >> 8) & 255), srgbToLin(n & 255), em];
}
function colShade(c, f, em) { return [c[0] * f, c[1] * f, c[2] * f, em === undefined ? c[3] : em]; }
function colMix(a, b, t, em) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), em === undefined ? lerp(a[3] || 0, b[3] || 0, t) : em]; }

const PAL = {
  oceanDeep: col('#0b4864'), oceanMid: col('#0e87a0'), turquoise: col('#25c4c2'), seafoam: col('#8fe9dc'),
  steel: col('#6e7b84'), steelDark: col('#39444d'), steelLight: col('#a7b0b3'), steelWorn: col('#7c8488'), iron: col('#4b4e52'),
  concrete: col('#9a9c98'), glassDark: col('#172a3a'),
  rust: col('#9a4a2a'), rustDark: col('#5e2c1b'),
  cream: col('#d9cfb8'), white: col('#ece5d5'), offWhite: col('#cfc7b5'),
  yellow: col('#e4ad2d'), yellowBright: col('#f4c544'), yellowDark: col('#a8761b'),
  orange: col('#e86824'), orangeBright: col('#ff8232'), orangeDark: col('#a43f17'),
  red: col('#b8382c'), redBright: col('#e04b38'), redDark: col('#7c221c'),
  navy: col('#13263f'), navyDeep: col('#0a172b'), hullNavy: col('#152c4a'), black: col('#12151a'), rubber: col('#17191c'),
  green: col('#247150'), greenBright: col('#39a56e'), greenDark: col('#164b37'),
  brass: col('#c9953f'), brassBright: col('#edc06b'), cork: col('#b3865a'), corkDark: col('#7b5433'),
  glass: col('#bfe6f0'), warm: col('#ffd18a', 2.4), warmSoft: col('#ffc06a', 1.55), warmBright: col('#fff0c9', 3.2),
  cyan: col('#5fe5e0', 2.2), cyanSoft: col('#4bc8d4', 1.2), magenta: col('#ff66c9', 2.0), violet: col('#9d7bff', 2.0),
  coralPink: col('#f27a9b'), coralOrange: col('#f39145'), coralYellow: col('#f4c95d'), coralTeal: col('#3ec8b8'), coralPurple: col('#9a6bd8'),
  sand: col('#b9aa84'), sandLight: col('#d4c69f'), sandDark: col('#7d8f83'), seabedTeal: col('#2f8b8c'), seabedDeep: col('#165c6a'),
  beaconRed: col('#ff3b28', 3.4), beaconGreen: col('#37ff8b', 2.6), beaconWhite: col('#fff7e6', 3.2), beaconAmber: col('#ffb03a', 3.0),
  seaweed: col('#1d7a58'), seaweedLight: col('#3fae6d'), seaweedDark: col('#145445'),
};

// --- WebGL helpers ---------------------------------------------------------
function glCompile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    const numbered = src.split('\n').map((l, i) => String(i + 1).padStart(4) + ': ' + l).join('\n');
    console.error('Shader compile failed:\n' + log + '\n' + numbered);
    throw new Error('Shader compile failed: ' + log);
  }
  return sh;
}
function makeProgram(gl, vsSrc, fsSrc) {
  const vs = glCompile(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = glCompile(gl, gl.FRAGMENT_SHADER, fsSrc);
  const p = gl.createProgram();
  gl.attachShader(p, vs); gl.attachShader(p, fs);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p);
    console.error('Program link failed:', log);
    throw new Error('Program link failed: ' + log);
  }
  gl.deleteShader(vs); gl.deleteShader(fs);
  const uniforms = new Map();
  return {
    prog: p,
    use() { gl.useProgram(p); return this; },
    loc(name) {
      if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(p, name));
      return uniforms.get(name);
    },
    u1f(n, v) { const l = this.loc(n); if (l) gl.uniform1f(l, v); return this; },
    u1i(n, v) { const l = this.loc(n); if (l) gl.uniform1i(l, v); return this; },
    u2f(n, x, y) { const l = this.loc(n); if (l) gl.uniform2f(l, x, y); return this; },
    u2fv(n, v) { const l = this.loc(n); if (l) gl.uniform2fv(l, v); return this; },
    u3f(n, x, y, z) { const l = this.loc(n); if (l) gl.uniform3f(l, x, y, z); return this; },
    u3fv(n, v) { const l = this.loc(n); if (l) gl.uniform3fv(l, v); return this; },
    u4f(n, x, y, z, w) { const l = this.loc(n); if (l) gl.uniform4f(l, x, y, z, w); return this; },
    u4fv(n, v) { const l = this.loc(n); if (l) gl.uniform4fv(l, v); return this; },
    uM4(n, m) { const l = this.loc(n); if (l) gl.uniformMatrix4fv(l, false, m); return this; },
  };
}
function createTexture(gl, w, h, internalFormat, format, type, filter, wrap) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter || gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter || gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE);
  return t;
}

// --- Procedural geometry ---------------------------------------------------
// A chamfered voxel cube: 6 inset faces, 12 bevels, 8 corner triangles.
function buildBevelCube(b = 0.07) {
  const h = 0.5, i = h - b;
  const pos = [], nrm = [];
  const pushTri = (p1, p2, p3, n) => {
    const g = v3.cross(v3.sub(p2, p1), v3.sub(p3, p1));
    if (v3.dot(g, n) < 0) { const t = p2; p2 = p3; p3 = t; }
    pos.push(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
    nrm.push(n[0], n[1], n[2], n[0], n[1], n[2], n[0], n[1], n[2]);
  };
  const pushQuad = (a, b2, c, d, n) => { pushTri(a, b2, c, n); pushTri(a, c, d, n); };
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    const mk = (su, sv) => { const p = [0, 0, 0]; p[a] = s * h; p[u] = su * i; p[v] = sv * i; return p; };
    const n = [0, 0, 0]; n[a] = s;
    pushQuad(mk(-1, -1), mk(1, -1), mk(1, 1), mk(-1, 1), n);
  }
  for (let a = 0; a < 3; a++) for (let b2 = a + 1; b2 < 3; b2++) {
    const c = 3 - a - b2;
    for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
      const n = [0, 0, 0]; n[a] = sa; n[b2] = sb; v3.norm(n);
      const P1 = [0, 0, 0]; P1[a] = sa * h; P1[b2] = sb * i;
      const P2 = [0, 0, 0]; P2[a] = sa * i; P2[b2] = sb * h;
      const A = P1.slice(), B = P2.slice(), C = P2.slice(), D = P1.slice();
      A[c] = -i; B[c] = -i; C[c] = i; D[c] = i;
      pushQuad(A, B, C, D, n);
    }
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const n = v3.norm([sx, sy, sz]);
    pushTri([sx * h, sy * i, sz * i], [sx * i, sy * h, sz * i], [sx * i, sy * i, sz * h], n);
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), count: pos.length / 3 };
}

// Surface of revolution around the X axis. Profile = [[x, r], ...].
// Returns interleaved-friendly arrays for the prop buffer (pos, nrm, col, mat).
function buildLathe(profile, segs, color, mat, opts = {}) {
  const pos = [], nrm = [], cols = [], mats = [];
  const n = profile.length;
  const pn = [];
  for (let i = 0; i < n; i++) {
    const a = profile[Math.max(0, i - 1)], b = profile[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dr = b[1] - a[1];
    const l = Math.hypot(dx, dr) || 1;
    pn.push([-dr / l, dx / l]);
  }
  const P = (i, ang) => {
    const r = profile[i][1], ca = Math.cos(ang), sa = Math.sin(ang);
    return [profile[i][0], r * ca, r * sa];
  };
  const N = (i, ang) => {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let nx = pn[i][0], nr = pn[i][1];
    if (opts.flipN) { nx = -nx; nr = -nr; }
    return [nx, nr * ca, nr * sa];
  };
  const pushV = (p, nn) => { pos.push(p[0], p[1], p[2]); nrm.push(nn[0], nn[1], nn[2]); cols.push(color[0], color[1], color[2], color[3] || 0); mats.push(mat[0], mat[1], mat[2] || 0, mat[3] || 0); };
  const tri = (p1, n1, p2, n2, p3, n3) => {
    const g = v3.cross(v3.sub(p2, p1), v3.sub(p3, p1));
    const avg = v3.add(v3.add(n1, n2), n3);
    if (v3.len(g) < 1e-10) return;
    if (v3.dot(g, avg) < 0) { pushV(p1, n1); pushV(p3, n3); pushV(p2, n2); }
    else { pushV(p1, n1); pushV(p2, n2); pushV(p3, n3); }
  };
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const a0 = (j / segs) * TAU, a1 = ((j + 1) / segs) * TAU;
      const p00 = P(i, a0), p10 = P(i + 1, a0), p11 = P(i + 1, a1), p01 = P(i, a1);
      const n00 = N(i, a0), n10 = N(i + 1, a0), n11 = N(i + 1, a1), n01 = N(i, a1);
      tri(p00, n00, p10, n10, p11, n11);
      tri(p00, n00, p11, n11, p01, n01);
    }
  }
  return { pos, nrm, cols, mats, count: pos.length / 3 };
}

// Unit light cone: apex at origin, axis -Y, length 1, base radius 1.
function buildCone(segs = 28) {
  const pos = [], nrm = [];
  const apex = [0, 0, 0];
  for (let j = 0; j < segs; j++) {
    const a0 = (j / segs) * TAU, a1 = ((j + 1) / segs) * TAU;
    const r0 = [Math.cos(a0), 0, Math.sin(a0)], r1 = [Math.cos(a1), 0, Math.sin(a1)];
    const b0 = [Math.cos(a0), -1, Math.sin(a0)], b1 = [Math.cos(a1), -1, Math.sin(a1)];
    const n0 = v3.norm([Math.cos(a0), 1, Math.sin(a0)]);
    const n1 = v3.norm([Math.cos(a1), 1, Math.sin(a1)]);
    // side triangle
    pos.push(...apex, ...b0, ...b1);
    nrm.push(...n0, ...n0, ...n1);
    // base fan
    pos.push(0, -1, 0, ...b1, ...b0);
    nrm.push(0, -1, 0, 0, -1, 0, 0, -1, 0);
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), count: pos.length / 3 };
}
