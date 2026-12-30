// ---------------------------------------------------------------------------
// Simulation: deterministic 27 second choreography, vessel buoyancy, crane
// clearance state machine, rescue hoist, ROV, dolphin, reef life and lighting.
// ---------------------------------------------------------------------------
const W_CONST = TAU / 27;
function waveHeightRaw(x, z, t) {
  let h = 0;
  h += Math.sin(x * 0.55 + z * 0.28 - t * 6 * W_CONST + 0.3) * 0.15;
  h += Math.sin(-x * 0.34 + z * 0.72 + t * 9 * W_CONST + 1.7) * 0.1;
  h += Math.sin(x * 0.95 - z * 0.62 - t * 13 * W_CONST + 0.8) * 0.065;
  h += Math.sin(-x * 1.25 - z * 0.8 + t * 18 * W_CONST + 2.4) * 0.04;
  return h;
}
function waveEdge(x, z) {
  const R = BOTTLE.innerRAt(x) * 0.995;
  if (R <= 0.05) return 0;
  const zn = Math.abs(z / R);
  const edgeZ = 1 - sstep(0.8, 1.0, zn);
  const edgeX = sstep(0, 0.75, x - BOTTLE.waterXMin) * sstep(0, 0.75, BOTTLE.waterXMax - x);
  return edgeZ * edgeX;
}
function waveAt(x, z, t, amp) {
  const tt = t === undefined ? S.simTime : t, aa = amp === undefined ? S.waveAmp : amp;
  return waveHeightRaw(x, z, tt) * aa * waveEdge(x, z);
}
function beamMatrix(origin, dir, len, radius) {
  const axis = v3.norm(dir);
  const ref = Math.abs(axis[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
  const X = v3.norm(v3.cross(ref, axis));
  const Y = v3.scale(axis, -len);
  const Z = v3.norm(v3.cross(X, Y));
  return m4FromBasis(origin, v3.scale(X, radius), Y, v3.scale(Z, radius));
}
const _dayDir = v3.norm([-0.42, 0.8, 0.5]), _nightDir = v3.norm([0.36, 0.82, 0.55]), _stormDir = v3.norm([-0.1, 0.9, 0.3]);
const _dayDeep = col('#095a72'), _nightDeep = col('#022b3f'), _dayShallow = col('#22bfc0'), _nightShallow = col('#0c93aa');
const _dayBasinDeep = col('#1d7e84'), _nightBasinDeep = col('#042632'), _dayBasinSand = col('#c2b085'), _nightBasinSand = col('#19464f');
const _daySky = [0.16, 0.28, 0.46], _nightSky = [0.018, 0.032, 0.066], _stormSky = [0.038, 0.058, 0.095];
const _dayGround = [0.09, 0.11, 0.13], _nightGround = [0.007, 0.01, 0.016], _stormGround = [0.014, 0.02, 0.03];
const _dayTop = [0.05, 0.18, 0.45], _nightTop = [0.005, 0.014, 0.04];
const _dayHorizon = [0.46, 0.64, 0.8], _nightHorizon = [0.02, 0.044, 0.1];
const _daySun = [2.3, 1.95, 1.55], _nightSun = [0.4, 0.53, 0.82], _stormSun = [0.24, 0.32, 0.44];

const S = {
  simTime: 0, loopT: 0, realTime: 0, playing: true, speed: 1,
  env: { storm: 0, stormTarget: 0, swell: 0, swellTarget: 0, night: 1, nightTarget: 1, flare: 0, flareTarget: 0, hoistTimer: 0, hoistBlend: 0 },
  cameraMode: 'cinematic',
  craneHold: false, craneBlend: 0, craneCable: 1.58, craneClearance: 99, craneTip: [0, 0, 0], craneHook: [0, 0, 0], craneCrate: [0, 0, 0],
  hoistT: 0,
  dolphinOffset: 0, dolphinPrevY: -1.6, dolphinLeaping: false, dolphinP: 0, dolphinQueued: 0,
  ship: { pos: [0, 0, 0], dir: [1, 0, 0], yaw: 0, pitch: 0, roll: 0, heave: 0, speed: 0.8, matrix: m4(), funnel: [0, 0, 0], stern: [0, 0, 0], bow: [0, 0, 0] },
  crane: { Mboom: m4(), tip: [0, 0, 0], hook: [0, 0, 0] },
  heli: { pos: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, matrix: m4(), cable: 0.12, basket: [0, 0, 0], beamOrigin: [0, 0, 0], beamDir: [0, -1, 0], beamLen: 3.0, beamRadius: 0.85, hoisting: false, lower: 0 },
  rov: { pos: [0, 0, 0], matrix: m4(), yaw: 0, fwd: [1, 0, 0], lights: [] },
  buoy: { matrix: m4(), pos: [3.25, 0, 0.1], lightPos: [3.25, 1.3, 0.1], pulse: 1 },
  dolphin: { pos: [0, -1.5, 1.5], fwd: [1, 0, 0], leaping: false, y: -1.5, p: 0 },
  mats: { Mboom: m4(), Mwinch: m4(), MpRadar: m4(), Mship: m4(), MshipCraneMain: m4(), MshipCraneJib: m4(), MshipRadar1: m4(), MshipRadar2: m4(), MshipProp: m4(), Mheli: m4(), MheliRotor: m4(), MheliTail: m4(), Mrov: m4(), MrovProp: m4(), Mbuoy: m4() },
  wake: new Float32Array(40), ripples: new Float32Array(24), ripplesData: [], wakeTrail: [], wakeAcc: 0,
  numLights: 0, lightPos: new Float32Array(48), lightColor: new Float32Array(48),
  lightning: { t: 0, dur: 0.48, seed: 1, nextAt: 2.0, flash: 0, boltSeed: 1 },
  sunDir: [0, 1, 0], sunColor: [1, 1, 1], skyColor: [0.1, 0.15, 0.2], groundColor: [0.05, 0.05, 0.05], skyTop: [0, 0, 0], skyHorizon: [0, 0, 0],
  glassTint: [0.22, 0.52, 0.7], underTint: [0.1, 0.6, 0.7], waterDeep: [0, 0, 0], waterShallow: [0, 0, 0], foamColor: [0.95, 0.98, 1.0], foamTint: [1, 1, 1],
  basinDeep: [0, 0, 0], basinSand: [0, 0, 0], waveAmp: 1, underLight: 1, emissive: 1, exposure: 1, bloomStrength: 0.9, shadowVP: m4(),
  fireworks: { queue: [], rockets: [], flash: null, bursts: 0 },
  acc: { flareFire: 0, flareSpark: 0, flareSmoke: 0, shipSmoke: 0, shipSpray: 0, shipWake: 0, shipBowFoam: 0, rovBubble: 0, ventBubble: [0, 0, 0], rainSplash: 0 },
  audio: null, shake: 0, quality: 1,
  shipLightsWorld: [], heliLightsWorld: [], rovLightsWorld: [],
};

function pushLight(pos, color, intensity, radius) {
  if (S.numLights >= 12) return;
  const i = S.numLights * 4, p = S.lightPos, c = S.lightColor;
  p[i] = pos[0]; p[i + 1] = pos[1]; p[i + 2] = pos[2]; p[i + 3] = radius;
  c[i] = color[0] * intensity; c[i + 1] = color[1] * intensity; c[i + 2] = color[2] * intensity; c[i + 3] = 1;
  S.numLights++;
}
function shortAngle(from, to) { return mod(to - from + PI, TAU) - PI; }

// --- supply vessel ----------------------------------------------------------
function computeShip(sdt) {
  const R = SHIP_ROUTE, a = R.a0 + TAU * S.loopT;
  const px = R.cx + R.rx * Math.cos(a), pz = R.cz + R.rz * Math.sin(a);
  const vx = -R.rx * Math.sin(a), vz = R.rz * Math.cos(a);
  const spd = Math.hypot(vx, vz) || 1e-4;
  const dx = vx / spd, dz = vz / spd;
  const yaw = Math.atan2(-vz, vx);
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const wx = (lx, lz) => [px + lx * cs + lz * sn, pz - lx * sn + lz * cs];
  const [bx, bz] = wx(1.22, 0), [sx, sz] = wx(-1.2, 0), [stx, stz] = wx(0, 0.64), [ptx, ptz] = wx(0, -0.64);
  const hC = waveAt(px, pz), hB = waveAt(bx, bz), hS = waveAt(sx, sz), hSt = waveAt(stx, stz), hP = waveAt(ptx, ptz);
  const rough = S.env.storm + S.env.swell * 0.45;
  const heave = hC * 0.72 + 0.025 * S.env.swell;
  const pitch = Math.atan2(hB - hS, 2.42) * 0.95 + 0.024 * Math.sin(TAU * 4 * S.loopT + 0.4) * rough;
  const roll = -Math.atan2(hSt - hP, 1.26) * 0.95 + 0.036 * Math.sin(TAU * 5 * S.loopT + 1.15) * rough - 0.055 * (spd / R.rx) * (S.env.swell * 0.35 + S.env.storm * 0.6);
  const Mship = m4MulN(m4T(px, 0, pz), m4RY(yaw), m4RZ(pitch), m4RX(roll), m4T(0, heave, 0));
  S.mats.Mship = Mship; S.ship.matrix = Mship;
  S.ship.pos[0] = px; S.ship.pos[1] = heave; S.ship.pos[2] = pz;
  S.ship.dir[0] = dx; S.ship.dir[1] = 0; S.ship.dir[2] = dz;
  S.ship.yaw = yaw; S.ship.pitch = pitch; S.ship.roll = roll; S.ship.heave = heave; S.ship.speed = spd / R.rx;
  S.ship.funnel = m4Point(Mship, WORLD.shipFunnelLocal);
  S.ship.stern = m4Point(Mship, [-1.15, 0.1, 0]);
  S.ship.bow = m4Point(Mship, [1.22, 0.08, 0]);
  // radar, propeller, folding hydraulic deck crane
  S.mats.MshipRadar1 = m4MulN(Mship, m4T(0.38, 1.74, 0), m4RY(TAU * 4 * S.loopT + 0.4));
  S.mats.MshipRadar2 = m4MulN(Mship, m4T(0.58, 1.49, 0), m4RY(-TAU * 7 * S.loopT + 1.0));
  S.mats.MshipProp = m4MulN(Mship, m4T(-1.34, -0.2, 0), m4RX(TAU * 18 * S.loopT));
  const sc = WORLD.shipCrane;
  const cyaw = sc.yaw + 0.1 * Math.sin(TAU * 1 * S.loopT + 0.4);
  const cp1 = sc.pitch1 + 0.11 * Math.sin(TAU * 2 * S.loopT + 0.7) + 0.06 * S.env.storm;
  const cp2 = sc.pitch2 + 0.14 * Math.sin(TAU * 2 * S.loopT + 2.1);
  const MmainL = m4MulN(m4T(sc.pedestal[0], sc.pedestal[1] + 0.31, sc.pedestal[2]), m4RY(cyaw), m4RZ(cp1));
  const MjibL = m4MulN(MmainL, m4T(sc.len1, 0, 0), m4RZ(cp2));
  S.mats.MshipCraneMain = m4Mul(Mship, MmainL);
  S.mats.MshipCraneJib = m4Mul(Mship, MjibL);
  S._shipCraneJibLocal = MjibL;
  // dynamic local batch: flag + deck crane cable & hook
  const b = WORLD.shipDyn; b.reset();
  const ph = TAU * 12 * S.loopT;
  for (let i = 0; i < 8; i++) {
    const u = (i + 0.5) / 8, x = -1.25 - u * 0.62;
    const wz = Math.sin(ph - u * 5.2) * 0.075 * u, wy = Math.sin(ph * 0.72 - u * 4.1) * 0.032 * u;
    for (let row = 0; row < 3; row++) {
      const isCross = row === 1 || i === 3 || i === 4;
      const cc = isCross ? PAL.white : PAL.redBright;
      b.box(x, 1.13 + (1 - row) * 0.056 + wy, wz, 0.076, 0.052, 0.022, cc, { mat: MAT.paintClean, ry: Math.sin(ph - u * 5.2) * 0.28 });
    }
  }
  const jt = m4Point(MjibL, [sc.len2, 0, 0]);
  const cl = 0.33 + 0.045 * Math.sin(TAU * 4 * S.loopT + 1.2) + 0.04 * S.env.storm;
  const hx = jt[0] + Math.sin(TAU * 5 * S.loopT) * 0.03, hy = jt[1] - cl, hz = jt[2] + Math.cos(TAU * 4 * S.loopT) * 0.025;
  b.box((jt[0] + hx) / 2, (jt[1] + hy) / 2, (jt[2] + hz) / 2, 0.022, cl, 0.022, PAL.steelDark, { mat: MAT.steel });
  b.box(hx, hy - 0.04, hz, 0.1, 0.12, 0.085, PAL.yellowBright, { mat: MAT.paint });
  b.box(hx, hy - 0.12, hz, 0.055, 0.09, 0.055, PAL.steelDark, { mat: MAT.steel });
  b.box(hx, hy - 0.22, hz + 0.02, 0.2, 0.14, 0.16, PAL.orange, { mat: MAT.paint });
  b.beam([hx - 0.09, hy - 0.1, hz], [hx - 0.09, hy - 0.15, hz], 0.02, PAL.steelDark, { mat: MAT.steel });
  b.beam([hx + 0.09, hy - 0.1, hz], [hx + 0.09, hy - 0.15, hz], 0.02, PAL.steelDark, { mat: MAT.steel });
}

// --- platform crane with automatic vessel clearance --------------------------
function computeCrane(sdt) {
  const shipX = S.ship.pos[0];
  const trigger = 2.15 + S.env.storm * 0.55;
  const release = 3.05 + S.env.storm * 0.4;
  if (!S.craneHold && shipX < trigger) S.craneHold = true;
  else if (S.craneHold && shipX > release) S.craneHold = false;
  S.craneBlend = damp(S.craneBlend, S.craneHold ? 1 : 0, 3.8, Math.max(sdt, 0.0001));
  const b = sstep(0, 1, sat(S.craneBlend));
  const slew = lerp(CRANE.extSlew, CRANE.retSlew, b);
  const pitch = lerp(CRANE.extPitch, CRANE.retPitch, b) + 0.035 * S.env.storm * b;
  const cable = lerp(CRANE.extCable, CRANE.retCable, b) + 0.02 * Math.sin(TAU * 6 * S.loopT) * (1 - b);
  const Mboom = m4MulN(m4T(CRANE.pivot[0], CRANE.pivot[1], CRANE.pivot[2]), m4RY(slew), m4RZ(pitch));
  S.mats.Mboom = Mboom; S.crane.Mboom = Mboom;
  S.mats.Mwinch = m4Mul(m4T(CRANE.winchPos[0], CRANE.winchPos[1], CRANE.winchPos[2]), m4RZ(-cable * 7.2));
  const tip = m4Point(Mboom, [CRANE.boomLen, 0.06, 0]);
  const swayAmp = (0.012 + S.env.storm * 0.055) * (cable / 1.6);
  const sx = Math.sin(TAU * 9 * S.loopT + 0.5) * swayAmp, sz = Math.cos(TAU * 7 * S.loopT + 0.2) * swayAmp;
  const hx = tip[0] + sx, hy = tip[1] - cable, hz = tip[2] + sz;
  S.crane.tip = tip; S.crane.hook = [hx, hy, hz]; S.craneCable = cable;
  const cb = WORLD.craneCableBatch; cb.reset();
  // main cable
  cb.box((tip[0] + hx) / 2, (tip[1] + hy) / 2, (tip[2] + hz) / 2, 0.03, cable, 0.03, PAL.steelDark, { mat: MAT.steel });
  // hook block
  cb.box(hx, hy - 0.02, hz, 0.16, 0.2, 0.13, PAL.yellowBright, { mat: MAT.paint });
  cb.box(hx, hy - 0.02, hz + 0.07, 0.09, 0.12, 0.025, PAL.steelDark, { mat: MAT.steel });
  cb.box(hx, hy - 0.16, hz, 0.065, 0.12, 0.065, PAL.steelDark, { mat: MAT.steelWorn });
  cb.box(hx + 0.035, hy - 0.23, hz, 0.035, 0.08, 0.06, PAL.steelDark, { mat: MAT.steelWorn });
  cb.box(hx + 0.09, hy - 0.25, hz, 0.09, 0.035, 0.06, PAL.steelDark, { mat: MAT.steelWorn });
  // suspended cargo crate
  const crateY = hy - 0.52, crateX = hx, crateZ = hz;
  S.craneCrate = [crateX, crateY, crateZ];
  for (const ox of [-0.15, 0.15]) for (const oz of [-0.1, 0.1]) cb.beam([hx + ox * 0.35, hy - 0.2, hz + oz * 0.35], [crateX + ox, crateY + 0.14, crateZ + oz], 0.022, PAL.steelDark, { mat: MAT.steel });
  cb.box(crateX, crateY, crateZ, 0.38, 0.27, 0.3, PAL.orange, { mat: MAT.paint });
  cb.box(crateX, crateY + 0.05, crateZ, 0.39, 0.045, 0.31, PAL.yellowBright, { mat: MAT.paint });
  cb.box(crateX - 0.12, crateY - 0.02, crateZ + 0.155, 0.035, 0.28, 0.02, PAL.steelDark, { mat: MAT.steel });
  cb.box(crateX + 0.12, crateY - 0.02, crateZ + 0.155, 0.035, 0.28, 0.02, PAL.steelDark, { mat: MAT.steel });
  cb.box(crateX, crateY - 0.02, crateZ + 0.158, 0.14, 0.11, 0.02, PAL.white, { mat: MAT.paintClean });
  // secondary crane cable & hook
  const st = CRANE.smallTip;
  const sl = 0.82 + 0.055 * Math.sin(TAU * 9 * S.loopT + 1.0) + 0.05 * S.env.storm;
  const ssx = Math.sin(TAU * 8 * S.loopT + 1.3) * (0.012 + S.env.storm * 0.045), ssz = Math.cos(TAU * 6 * S.loopT + 0.4) * (0.012 + S.env.storm * 0.04);
  const shx = st[0] + ssx, shy = st[1] - sl, shz = st[2] + ssz;
  cb.box((st[0] + shx) / 2, (st[1] + shy) / 2, (st[2] + shz) / 2, 0.028, sl, 0.028, PAL.steelDark, { mat: MAT.steel });
  cb.box(shx, shy - 0.03, shz, 0.13, 0.16, 0.1, PAL.yellow, { mat: MAT.paint });
  cb.box(shx, shy - 0.14, shz, 0.05, 0.1, 0.05, PAL.steelDark, { mat: MAT.steelWorn });
  cb.box(shx + 0.03, shy - 0.2, shz, 0.035, 0.07, 0.05, PAL.steelDark, { mat: MAT.steelWorn });
  cb.box(shx + 0.075, shy - 0.22, shz, 0.075, 0.03, 0.05, PAL.steelDark, { mat: MAT.steelWorn });
  // conservative horizontal clearance between the hook load and the vessel
  S.craneClearance = Math.hypot(crateX - S.ship.pos[0], crateZ - S.ship.pos[2]) - 1.88;
}

// --- rescue helicopter + hoist ----------------------------------------------
function computeHeli(sdt) {
  const env = S.env;
  const active = env.hoistTimer > 0;
  S.heli.hoisting = active;
  if (active) { env.hoistTimer = Math.max(0, env.hoistTimer - sdt); S.hoistT += sdt; }
  env.hoistBlend = damp(env.hoistBlend, active ? 1 : 0, 2.6, Math.max(sdt, 0.0001));
  const blend = sstep(0, 1, sat(env.hoistBlend));
  const ha = TAU * 2 * S.loopT + 0.55;
  const pPos = [HELI_PATH.cx + HELI_PATH.rx * Math.cos(ha), HELI_PATH.y + 0.24 * Math.sin(ha * 2 + 0.4), HELI_PATH.cz + HELI_PATH.rz * Math.sin(ha)];
  const vx = -HELI_PATH.rx * Math.sin(ha), vz = HELI_PATH.rz * Math.cos(ha);
  const pathYaw = Math.atan2(-vz, vx);
  const hoverPos = [-1.68, 2.86 + 0.035 * Math.sin(TAU * 6 * S.loopT), 0.62];
  const hoverYaw = -0.55;
  const pos = mix3(pPos, hoverPos, blend);
  const yaw = pathYaw + shortAngle(pathYaw, hoverYaw) * blend;
  const rough = env.storm * 0.55 + env.swell * 0.25;
  const roll = -0.19 * (1 - blend) + 0.035 * Math.sin(TAU * 7 * S.loopT + 0.6) * (0.35 + rough) + 0.05 * blend * Math.sin(TAU * 6 * S.loopT + 1.0) * rough;
  const pitch = 0.035 * (1 - blend) + 0.02 * Math.sin(TAU * 5 * S.loopT) * rough;
  const M = m4MulN(m4T(pos[0], pos[1], pos[2]), m4RY(yaw), m4RZ(pitch), m4RX(roll));
  S.mats.Mheli = M; S.heli.matrix = M;
  S.heli.pos[0] = pos[0]; S.heli.pos[1] = pos[1]; S.heli.pos[2] = pos[2];
  S.heli.yaw = yaw; S.heli.pitch = pitch; S.heli.roll = roll;
  S.mats.MheliRotor = m4MulN(M, m4T(0, 0.42, 0), m4RY(TAU * 28 * S.loopT));
  S.mats.MheliTail = m4MulN(M, m4T(-1.29, 0.34, 0.1), m4RZ(TAU * 64 * S.loopT));
  // hoist cycle
  let lower = 0;
  if (active) {
    const u = (S.hoistT % 6.0) / 6.0;
    if (u < 0.16) lower = 0;
    else if (u < 0.3) lower = easeInOut((u - 0.16) / 0.14);
    else if (u < 0.6) lower = 1;
    else if (u < 0.76) lower = 1 - easeInOut((u - 0.6) / 0.16);
    else lower = 0;
  }
  lower *= sstep(0.55, 0.98, blend);
  S.heli.lower = lower;
  const cable = 0.12 + 0.66 * lower;
  S.heli.cable = cable;
  const db = WORLD.heliDyn; db.reset();
  const wx = 0.12, wy = 0.05, wz = 0.41;
  db.box(wx, wy - cable / 2, wz, 0.026, cable, 0.026, PAL.steelDark, { mat: MAT.steel });
  const by = wy - cable;
  if (cable > 0.22) {
    db.box(wx, by - 0.02, wz, 0.1, 0.07, 0.08, PAL.yellow, { mat: MAT.paint });
    const bc = by - 0.13;
    db.box(wx, bc, wz, 0.25, 0.045, 0.21, PAL.orangeBright, { mat: MAT.paint });
    for (const ox of [-0.115, 0.115]) for (const oz of [-0.09, 0.09]) db.box(wx + ox, bc + 0.085, wz + oz, 0.03, 0.17, 0.03, PAL.orangeBright, { mat: MAT.paint });
    db.box(wx - 0.115, bc + 0.17, wz, 0.03, 0.03, 0.21, PAL.yellowBright, { mat: MAT.paint });
    db.box(wx + 0.115, bc + 0.17, wz, 0.03, 0.03, 0.21, PAL.yellowBright, { mat: MAT.paint });
    db.box(wx, bc + 0.17, wz - 0.09, 0.24, 0.03, 0.03, PAL.yellowBright, { mat: MAT.paint });
    db.box(wx, bc + 0.17, wz + 0.09, 0.24, 0.03, 0.03, PAL.yellowBright, { mat: MAT.paint });
    db.box(wx, bc + 0.075, wz, 0.14, 0.11, 0.12, PAL.white, { mat: MAT.paintClean });
    db.box(wx, bc + 0.075, wz + 0.065, 0.09, 0.03, 0.02, PAL.redBright, { mat: MAT.paint });
    db.box(wx, bc + 0.075, wz + 0.065, 0.03, 0.09, 0.02, PAL.redBright, { mat: MAT.paint });
    S.heli.basket = m4Point(M, [wx, bc, wz]);
  } else {
    db.box(wx, by - 0.04, wz, 0.1, 0.11, 0.08, PAL.yellowBright, { mat: MAT.paint });
    db.box(wx, by - 0.11, wz, 0.05, 0.07, 0.05, PAL.steelDark, { mat: MAT.steel });
    S.heli.basket = m4Point(M, [wx, by - 0.12, wz]);
  }
  // searchlight
  const origin = m4Point(M, [0.6, -0.29, 0]);
  const fw = [Math.cos(yaw), 0, -Math.sin(yaw)];
  let target;
  if (blend > 0.5) target = [hoverPos[0] + 0.08, 1.82, hoverPos[2] + 0.12];
  else target = [origin[0] + fw[0] * 1.15, origin[1] - 2.9, origin[2] + fw[2] * 1.15];
  const d = v3.sub(target, origin), dl = v3.len(d) || 1;
  const dir = v3.scale(d, 1 / dl);
  S.heli.beamOrigin = origin; S.heli.beamDir = dir; S.heli.beamLen = clamp(dl * 1.05, 2.1, 3.6); S.heli.beamRadius = 0.62 + dl * 0.1;
}

// --- ROV ---------------------------------------------------------------------
function computeROV(sdt) {
  const a = TAU * 2 * S.loopT + 0.4;
  const x = 2.0 + 3.0 * Math.cos(a), z = 1.15 + 0.85 * Math.sin(a + 0.35), y = -2.55 + 0.22 * Math.sin(a * 2 + 0.5);
  const vx = -3.0 * Math.sin(a), vz = 0.85 * Math.cos(a + 0.35);
  const yaw = Math.atan2(-vz, vx);
  const pitch = 0.06 * Math.sin(a * 2 + 0.5), roll = 0.05 * Math.sin(a * 3 + 0.3);
  const M = m4MulN(m4T(x, y, z), m4RY(yaw), m4RZ(pitch), m4RX(roll));
  S.mats.Mrov = M; S.rov.matrix = M; S.rov.pos = [x, y, z]; S.rov.yaw = yaw;
  S.rov.fwd = v3.norm([vx, 0, vz]);
  S.mats.MrovProp = m4MulN(M, m4T(-0.3, 0.02, 0), m4RX(TAU * 22 * S.loopT));
  S.rovLightsWorld = WORLD.rovLights.map(l => m4Point(M, l.pos));
  // tether to the platform leg
  const tb = WORLD.rovTether; tb.reset();
  const start = m4Point(M, [-0.28, 0.05, 0]), anchor = [-2.62, -2.05, -1.42];
  const N = 16;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const p = v3.lerp(start, anchor, t);
    p[1] -= 0.55 * Math.sin(PI * t);
    p[2] += 0.25 * Math.sin(PI * t) * Math.sin(TAU * 2 * S.loopT + t * 3.0);
    tb.box(p[0], p[1], p[2], 0.055, 0.055, 0.055, i % 2 ? PAL.black : PAL.steelDark, { mat: MAT.rubber, ry: t * 2.0 });
  }
}

// --- buoy --------------------------------------------------------------------
function computeBuoy() {
  const w = waveAt(BUOY_POS[0], BUOY_POS[2]);
  const M = m4MulN(m4T(BUOY_POS[0], w * 0.88 + 0.02, BUOY_POS[2]), m4RY(0.3 + 0.14 * Math.sin(TAU * S.loopT)), m4RZ(0.085 * Math.sin(TAU * 6 * S.loopT + 0.5) * (0.6 + S.env.storm + S.env.swell * 0.4)), m4RX(0.075 * Math.sin(TAU * 5 * S.loopT + 1.0) * (0.6 + S.env.storm + S.env.swell * 0.4)));
  S.mats.Mbuoy = M; S.buoy.matrix = M;
  S.buoy.pos = [BUOY_POS[0], w * 0.88 + 0.02, BUOY_POS[2]];
  S.buoy.lightPos = m4Point(M, WORLD.buoyLightLocal);
  S.buoy.pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(TAU * 13 * S.loopT + 0.4), 2.2);
}

// --- dolphin -----------------------------------------------------------------
const DOLPHIN_CYCLE = 13.5;
const DOLPHIN_LEAP = { p0: 0.62, p1: 0.81, h: 3.0 };
function dolphinPosAt(p) {
  const a = TAU * p;
  const x = 1.0 + 1.7 * Math.cos(a), z = 1.55 + 0.65 * Math.sin(a), y = -1.9 + 0.35 * Math.sin(2 * a);
  const u = (p - DOLPHIN_LEAP.p0) / (DOLPHIN_LEAP.p1 - DOLPHIN_LEAP.p0);
  const lift = u > 0 && u < 1 ? DOLPHIN_LEAP.h * 4 * u * (1 - u) : 0;
  return [x, y + lift, z];
}
function computeDolphin(sdt) {
  const p = mod(S.simTime + S.dolphinOffset, DOLPHIN_CYCLE) / DOLPHIN_CYCLE;
  const pos = dolphinPosAt(p);
  const p0 = p - 0.002, p1 = p + 0.002;
  const uL = (p - DOLPHIN_LEAP.p0) / (DOLPHIN_LEAP.p1 - DOLPHIN_LEAP.p0);
  let fwd;
  if (uL > 0 && uL < 1) {
    const a = TAU * p;
    const hn = v3.norm([-Math.sin(a) * 1.7, 0, Math.cos(a) * 0.65]);
    fwd = v3.norm([hn[0], 1.0 * (1 - 2 * uL), hn[2]]);
  } else {
    fwd = v3.norm(v3.sub(dolphinPosAt(p1), dolphinPosAt(p0)));
  }
  const leaping = pos[1] > -0.02;
  // crossing the water surface: entry and exit splashes
  if (sdt > 0 || S._dolphinInit) {
    const prevY = S.dolphinPrevY;
    if (!S._dolphinInit) {
      if (prevY <= 0.04 && pos[1] > 0.04) triggerSplash(pos[0], pos[2], 1.45, 'dolphin');
      else if (prevY > 0.04 && pos[1] <= 0.04) triggerSplash(pos[0], pos[2], 1.75, 'dolphin');
    }
  }
  S.dolphinPrevY = pos[1];
  S.dolphin = { pos, fwd, leaping, y: pos[1], p };
  S.dolphinP = p;
  // articulated voxel dolphin
  const b = WORLD.dolphinBatch; b.reset();
  const up = [0, 1, 0];
  let r = v3.cross(fwd, up);
  if (v3.len(r) < 1e-3) r = [0, 0, 1];
  r = v3.norm(r); const u = v3.cross(r, fwd);
  const swimPh = TAU * 6 * S.loopT;
  const flex = (s) => {
    const w = sat((-s + 0.16) / 0.68);
    const w2 = w * w;
    if (leaping || pos[1] > -0.45) {
      const amp = 0.085 + 0.07 * sat((pos[1] + 0.45) / 0.8);
      return [u, Math.sin(swimPh * 1.0 - s * 4.2) * amp * w2, 0];
    }
    return [r, Math.sin(swimPh * 0.85 - s * 3.4) * 0.14 * w2, 0];
  };
  const spine = (s) => {
    const f = flex(s);
    return v3.add(v3.add(pos, v3.scale(fwd, s)), v3.scale(f[0], f[1]));
  };
  const basisAt = (s) => {
    const a = spine(s), c = spine(s + 0.06);
    const ff = v3.norm(v3.sub(c, a));
    let rr = v3.cross(ff, up); if (v3.len(rr) < 1e-3) rr = r;
    rr = v3.norm(rr); const uu = v3.cross(rr, ff);
    return m4FromBasis(a, ff, uu, rr);
  };
  const topC = col('#5b88a4'), topD = col('#416b87'), belly = col('#c3d9dd'), lightC = col('#7fa9bf'), finC = col('#355b76');
  const part = (s, lx, ly, lz, rx, ry, rz, sx, sy, sz, cc, mat) => {
    const B = basisAt(s);
    b.addMat(m4Mul(B, m4TRS(lx, ly, lz, rx, ry, rz, sx, sy, sz)), cc, mat || MAT.paint);
  };
  // rostrum / snout
  part(0.66, 0, -0.01, 0, 0, 0, 0, 0.2, 0.085, 0.115, lightC);
  part(0.74, 0, -0.015, 0, 0, 0, 0, 0.08, 0.06, 0.075, belly);
  // head + melon
  part(0.46, 0, 0, 0, 0, 0, 0, 0.27, 0.21, 0.24, topC);
  part(0.43, 0, 0.085, 0, 0, 0, 0, 0.21, 0.085, 0.2, topD);
  part(0.48, 0, -0.09, 0, 0, 0, 0, 0.25, 0.075, 0.2, belly);
  for (const sd of [-1, 1]) {
    part(0.55, 0.0, 0.035, sd * 0.126, 0, 0, 0, 0.045, 0.045, 0.025, PAL.black, MAT.glassDark);
    part(0.55, -0.055, 0.035, sd * 0.126, 0, 0, 0, 0.02, 0.02, 0.015, PAL.white, MAT.paintClean);
  }
  // body segments
  part(0.22, 0, 0, 0, 0, 0, 0, 0.3, 0.29, 0.33, topC);
  part(0.22, 0, -0.125, 0, 0, 0, 0, 0.3, 0.095, 0.27, belly);
  part(-0.06, 0, 0, 0, 0, 0, 0, 0.3, 0.3, 0.33, topC);
  part(-0.06, 0, -0.13, 0, 0, 0, 0, 0.3, 0.09, 0.26, belly);
  part(-0.33, 0, 0.01, 0, 0, 0, 0, 0.27, 0.23, 0.25, topC);
  part(-0.33, 0, -0.095, 0, 0, 0, 0, 0.26, 0.08, 0.2, belly);
  part(-0.55, 0, 0.02, 0, 0, 0, 0, 0.24, 0.145, 0.16, topD);
  part(-0.72, 0, 0.02, 0, 0, 0, 0, 0.18, 0.095, 0.11, topD);
  // dorsal fin
  part(-0.02, 0, 0.22, 0, 0, 0, -0.48, 0.23, 0.24, 0.06, finC);
  part(-0.1, 0, 0.33, 0, 0, 0, -0.62, 0.13, 0.13, 0.045, finC);
  // pectoral fins
  for (const sd of [-1, 1]) part(0.26, 0.02, -0.11, sd * 0.21, 0.25, sd * 0.55, sd * -0.35, 0.2, 0.045, 0.25, finC);
  // tail flukes
  for (const sd of [-1, 1]) part(-0.82, 0, 0.02, sd * 0.14, 0, sd * 0.32, 0, 0.2, 0.045, 0.27, finC);
  part(-0.8, 0, 0.02, 0, 0, 0, 0, 0.12, 0.055, 0.12, topD);
  // subtle highlight stripe
  part(0.06, 0, 0.075, 0, 0, 0, 0, 0.46, 0.035, 0.26, lightC);
}

// --- bioluminescent jellyfish -------------------------------------------------
function computeJellies() {
  const b = WORLD.jellyBatch; b.reset();
  const t = S.simTime;
  S.jellyGlows = [];
  for (let j = 0; j < JELLIES.length; j++) {
    const d = JELLIES[j], ph = TAU * 2 * S.loopT + d.phase;
    const x = d.x + Math.sin(ph * 0.5 + j) * d.drift, z = d.z + Math.cos(ph * 0.42 + j * 1.7) * d.drift * 0.8;
    const y = d.y + 0.2 * Math.sin(ph) + 0.06 * Math.sin(TAU * 8 * S.loopT + j);
    const pulse = 0.88 + 0.16 * Math.sin(TAU * 6 * S.loopT + d.phase * 2.0);
    const c = d.color, core = d.core;
    const e = 1.65 + 0.35 * Math.sin(TAU * 4 * S.loopT + j);
    const cc = colMix(c, PAL.white, 0.08, e), rim = colMix(c, PAL.white, 0.35, e * 1.25);
    // bell layers
    b.box(x, y + 0.13, z, 0.16 * pulse, 0.1, 0.16 * pulse, rim, { mat: MAT.emissive });
    b.box(x, y + 0.06, z, 0.3 * pulse, 0.09, 0.15 * pulse, cc, { mat: MAT.emissive });
    b.box(x, y + 0.06, z, 0.15 * pulse, 0.09, 0.3 * pulse, cc, { mat: MAT.emissive });
    b.box(x, y - 0.01, z, 0.37 * pulse, 0.055, 0.22 * pulse, rim, { mat: MAT.emissive });
    b.box(x, y - 0.01, z, 0.22 * pulse, 0.055, 0.37 * pulse, rim, { mat: MAT.emissive });
    b.box(x, y + 0.05, z, 0.13, 0.13, 0.13, colMix(core, PAL.white, 0.2, 2.8), { mat: MAT.emissive });
    // tentacles
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + j;
      const ox = Math.cos(a) * 0.11 * pulse, oz = Math.sin(a) * 0.11 * pulse;
      const sw = Math.sin(TAU * 5 * S.loopT + k * 1.3 + j * 2.0) * 0.06;
      const len = 0.3 + 0.12 * ((k + j) % 3) / 2;
      b.box(x + ox + sw * 0.5, y - 0.05 - len * 0.25, z + oz, 0.035, len * 0.55, 0.035, cc, { mat: MAT.emissive, rz: sw * 1.8 });
      b.box(x + ox + sw, y - 0.06 - len * 0.72, z + oz + sw * 0.4, 0.03, len * 0.5, 0.03, rim, { mat: MAT.emissive, rz: -sw * 1.5 });
    }
    // frilly oral arms
    for (const sd of [-1, 1]) b.box(x + sd * 0.05, y - 0.18 + 0.03 * Math.sin(TAU * 7 * S.loopT + j + sd), z + 0.03 * sd, 0.065, 0.24, 0.065, colMix(core, c, 0.3, 1.4), { mat: MAT.emissive });
    S.jellyGlows.push([x, y + 0.08, z, c]);
  }
}

// --- schools of fish ---------------------------------------------------------
function computeFish() {
  const b = WORLD.fishBatch; b.reset();
  const t = S.simTime, lt = S.loopT;
  for (let si = 0; si < FISH_SCHOOLS.length; si++) {
    const sc = FISH_SCHOOLS[si];
    for (let i = 0; i < sc.n; i++) {
      const h1 = hash1(i * 3.17 + si * 17.3), h2 = hash1(i * 7.31 + si * 5.1 + 2.0), h3 = hash1(i * 11.7 + si * 3.3);
      const group = i < sc.n * 0.5 ? 0 : 2.1;
      const a = TAU * sc.cycles * lt * sc.dir + group + (i % 9) * 0.085 + h1 * 0.28;
      const rad = (h2 - 0.5) * 0.5, rad2 = (h3 - 0.5) * 0.3;
      const x = sc.cx + (sc.rx + rad) * Math.cos(a);
      const z = sc.cz + (sc.rz + rad * 0.55) * Math.sin(a);
      const y = sc.cy + (h3 - 0.5) * 0.34 + 0.2 * Math.sin(2 * a + si * 1.2) + rad2 * 0.25;
      const dirS = sc.dir;
      const fwd = v3.norm([-Math.sin(a) * dirS + Math.sin(t * 2.0 + i) * 0.08, 0.22 * Math.cos(2 * a) * dirS, Math.cos(a) * 0.45 * dirS + Math.sin(t * 1.7 + i * 2.0) * 0.1]);
      const B = m4BasisFwd([x, y, z], fwd, [0, 1, 0]);
      const cc = sc.colors[(i + si) % sc.colors.length];
      const sz = 0.8 + h1 * 0.55;
      b.addMat(m4Mul(B, m4TRS(0, 0, 0, 0, 0, 0, 0.15 * sz, 0.075 * sz, 0.052 * sz)), colMix(cc, PAL.white, 0.12, 0.18), MAT.paintClean);
      const wag = Math.sin(t * 8.5 + i * 1.7 + si) * 0.65;
      b.addMat(m4Mul(B, m4TRS(-0.105 * sz, 0, 0, 0, wag, 0, 0.1 * sz, 0.065 * sz, 0.028 * sz)), colMix(cc, PAL.white, 0.25, 0.12), MAT.paintClean);
      if (i % 4 === 0) b.addMat(m4Mul(B, m4TRS(-0.01 * sz, 0.055 * sz, 0, 0, 0, 0.25, 0.075 * sz, 0.05 * sz, 0.022 * sz)), colMix(cc, PAL.white, 0.3, 0.12), MAT.paintClean);
    }
  }
}

// --- wake trail + surface ripples --------------------------------------------
function shipAtLoopT(lt) {
  const R = SHIP_ROUTE, a = R.a0 + TAU * lt;
  return { x: R.cx + R.rx * Math.cos(a), z: R.cz + R.rz * Math.sin(a), dx: -R.rx * Math.sin(a), dz: R.rz * Math.cos(a) };
}
function computeWakeRipples(sdt) {
  if (sdt > 0) {
    for (const w of S.wakeTrail) w.age += sdt;
    S.wakeTrail = S.wakeTrail.filter(w => w.age < 3.25);
    S.wakeAcc += sdt;
    if (S.wakeAcc > 0.22) {
      S.wakeAcc = 0;
      const sp = S.ship.pos, d = S.ship.dir;
      S.wakeTrail.unshift({ x: sp[0] - d[0] * 0.65, z: sp[2] - d[2] * 0.65, age: 0, strength: 0.92 });
      if (S.wakeTrail.length > 12) S.wakeTrail.length = 12;
    }
    for (const r of S.ripplesData) r.age += sdt;
    S.ripplesData = S.ripplesData.filter(r => r.age < 2.35);
  }
  S.wake.fill(0);
  for (let i = 0; i < Math.min(10, S.wakeTrail.length); i++) {
    const w = S.wakeTrail[i];
    S.wake[i * 4] = w.x; S.wake[i * 4 + 1] = w.z; S.wake[i * 4 + 2] = w.age; S.wake[i * 4 + 3] = w.strength;
  }
  S.ripples.fill(0);
  for (let i = 0; i < Math.min(6, S.ripplesData.length); i++) {
    const r = S.ripplesData[i];
    S.ripples[i * 4] = r.x; S.ripples[i * 4 + 1] = r.z; S.ripples[i * 4 + 2] = r.age; S.ripples[i * 4 + 3] = r.strength;
  }
}
function addRipple(x, z, strength) {
  S.ripplesData.push({ x, z, age: 0, strength });
  if (S.ripplesData.length > 6) S.ripplesData.shift();
}

// --- environment transitions + lighting --------------------------------------
function updateEnvironment(dt, sdt) {
  const e = S.env;
  e.storm = damp(e.storm, e.stormTarget, 1.35, dt);
  e.swell = damp(e.swell, e.swellTarget, 1.05, dt);
  e.night = damp(e.night, e.nightTarget, 0.82, dt);
  e.flare = damp(e.flare, e.flareTarget, 1.9, dt);
  S.waveAmp = 1.32 + e.swell * 1.05 + e.storm * 0.95;
  // lightning
  const L = S.lightning;
  if (e.storm > 0.3 && sdt > 0) {
    L.nextAt -= sdt;
    if (L.nextAt <= 0 && L.t <= 0) {
      L.t = L.dur; L.boltSeed = 1 + Math.floor(rand() * 9999); L.nextAt = 3.6 + rand() * 4.4;
      S.shake = Math.max(S.shake, 0.16);
      if (S.audio) S.audio.thunder(0.35 + rand() * 0.9);
    }
  }
  if (L.t > 0) {
    L.t = Math.max(0, L.t - sdt);
    const k = L.t / L.dur, u = 1 - k;
    L.flash = (0.5 + 0.5 * Math.pow(Math.abs(Math.sin(u * 29.0)), 0.6)) * Math.pow(k, 0.65);
  } else { L.flash = 0; L.nextAt = Math.max(L.nextAt, 0.8); }
  S.shake = Math.max(0, S.shake - dt * 0.9);
  const n = e.night, st = e.storm, sw = e.swell;
  const dayW = 1 - n;
  // key direction
  const base = mix3(_dayDir, _nightDir, n);
  S.sunDir = v3.norm(mix3(base, _stormDir, st * 0.45));
  S.sunColor = mix3(mix3(_daySun, _nightSun, n), _stormSun, st * 0.66);
  S.skyColor = mix3(mix3(_daySky, _nightSky, n), _stormSky, st * 0.5);
  S.groundColor = mix3(mix3(_dayGround, _nightGround, n), _stormGround, st * 0.5);
  S.skyTop = mix3(_dayTop, _nightTop, n);
  S.skyHorizon = mix3(_dayHorizon, _nightHorizon, n);
  S.skyHorizon = [S.skyHorizon[0] + 0.1 * n, S.skyHorizon[1] + 0.035 * n, S.skyHorizon[2] + 0.012 * n];
  S.waterDeep = mix3(_dayDeep, _nightDeep, n); S.waterShallow = mix3(_dayShallow, _nightShallow, n);
  S.waterDeep = [S.waterDeep[0] * (1 - 0.18 * st), S.waterDeep[1] * (1 - 0.15 * st), S.waterDeep[2] * (1 - 0.1 * st)];
  S.waterShallow = [S.waterShallow[0] * (1 - 0.22 * st), S.waterShallow[1] * (1 - 0.18 * st), S.waterShallow[2] * (1 - 0.12 * st)];
  S.foamTint = mix3([0.94, 0.94, 0.92], [0.46, 0.58, 0.78], n);
  S.foamTint = [S.foamTint[0] * (1 - 0.12 * st), S.foamTint[1] * (1 - 0.08 * st), S.foamTint[2] * (1 - 0.04 * st)];
  S.basinDeep = mix3(_dayBasinDeep, _nightBasinDeep, n);
  S.basinSand = mix3(_dayBasinSand, _nightBasinSand, n);
  S.glassTint = mix3([0.22, 0.52, 0.7], [0.13, 0.34, 0.54], n);
  S.underTint = [0.08, 0.5, 0.6];
  S.underLight = lerp(0.84, 0.6, n) * (1 - 0.1 * st) + e.flare * 0.03;
  S.emissive = lerp(0.55, 1.0, n) * (1 + 0.08 * st) + e.flare * 0.07;
  S.exposure = lerp(0.86, 0.99, n) * (1 - 0.04 * st);
  S.bloomStrength = lerp(0.32, 0.64, n) + e.flare * 0.18;
  // shadow frustum
  const target = [0.6, 0.2, 0.0];
  const eye = v3.add(target, v3.scale(S.sunDir, 26));
  const view = m4LookAt(eye, target, [0, 1, 0]);
  const proj = m4Ortho(-14, 14, -9, 9, 1, 52);
  S.shadowVP = m4Mul(proj, view);
}

// --- lightning / reset / init ------------------------------------------------
function triggerLightning() {
  const L = S.lightning;
  L.t = L.dur; L.boltSeed = 1 + Math.floor(rand() * 9999); L.nextAt = 3.8 + rand() * 4.2;
  S.shake = Math.max(S.shake, 0.16);
  if (S.audio) S.audio.thunder(0.35 + rand() * 0.9);
}
function initSim() {
  S.wakeTrail = [];
  for (let i = 0; i < 11; i++) {
    const age = 0.25 + i * 0.28, lt = S.loopT - age / LOOP;
    const q = shipAtLoopT(lt), len = Math.hypot(q.dx, q.dz) || 1;
    S.wakeTrail.push({ x: q.x - (q.dx / len) * 0.65, z: q.z - (q.dz / len) * 0.65, age, strength: 0.9 - i * 0.045 });
  }
  S._dolphinInit = true;
  computeShip(0); computeCrane(0); computeHeli(0); computeROV(0); computeBuoy(); computeDolphin(0); computeJellies(); computeFish(); computeWakeRipples(0);
  S._dolphinInit = false;
  S.dolphinPrevY = S.dolphin.pos[1];
  S.craneHold = false; S.craneBlend = 0;
}
function resetSim() {
  S.simTime = 0; S.loopT = 0; S.craneHold = false; S.craneBlend = 0; S.hoistT = 0; S.env.hoistTimer = 0; S.env.hoistBlend = 0;
  S.dolphinOffset = 0; S.dolphinQueued = 0; S.fireworks.queue.length = 0; S.fireworks.rockets.length = 0; S.fireworks.flash = null;
  S.ripplesData.length = 0; S.lightning.t = 0; S.lightning.flash = 0; S.lightning.nextAt = 1.8;
  S.acc.flareFire = 0; S.acc.flareSpark = 0; S.acc.flareSmoke = 0; S.acc.shipSmoke = 0; S.acc.shipSpray = 0; S.acc.shipWake = 0; S.acc.shipBowFoam = 0; S.acc.rovBubble = 0; S.acc.rainSplash = 0;
  initSim();
}
