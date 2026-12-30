// ---------------------------------------------------------------------------
// Particle effects, rain, fireworks, splashes, light cones and dynamic lights.
// ---------------------------------------------------------------------------
class SimPool {
  constructor(max) { this.items = []; this.max = max; }
  spawn(o) {
    if (this.items.length >= this.max) return;
    this.items.push({
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, age: 0, s0: 0.1, s1: 0.2, sy: undefined, sy1: undefined,
      c0: [1, 1, 1, 1], c1: [1, 1, 1, 0], shape: 0, rot: 0, rotV: 0, grav: 0, drag: 0, windX: 0, windZ: 0,
      wobble: 0, wobAmp: 0, contain: false, popY: undefined, fadeIn: 0.08, seed: rand(), ...o,
    });
  }
  update(dt) {
    if (dt <= 0) return;
    const its = this.items;
    for (let i = its.length - 1; i >= 0; i--) {
      const p = its[i];
      p.age += dt;
      if (p.age >= p.life) { its[i] = its[its.length - 1]; its.pop(); continue; }
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy *= d; p.vz *= d;
      p.vy += p.grav * dt;
      p.x += (p.vx + p.windX) * dt; p.y += p.vy * dt; p.z += (p.vz + p.windZ) * dt;
      if (p.wobble) {
        p.x += Math.sin(p.age * p.wobble + p.seed * 12.0) * p.wobAmp * dt;
        p.z += Math.cos(p.age * p.wobble * 0.83 + p.seed * 9.0) * p.wobAmp * dt;
      }
      if (p.contain) {
        if (p.y > 4.8) { p.y = 4.8; if (p.vy > 0) p.vy *= 0.25; }
        if (p.y < -3.7) { p.y = -3.7; if (p.vy < 0) p.vy = 0; }
        const rad = Math.hypot(p.y, p.z);
        if (rad > 4.8) { const s = 4.8 / rad; p.y *= s; p.z *= s; p.vy *= 0.55; p.vz *= 0.55; }
        if (p.x < -9.05) { p.x = -9.05; p.vx = Math.abs(p.vx) * 0.2; }
        if (p.x > 6.55) { p.x = 6.55; p.vx = -Math.abs(p.vx) * 0.2; }
      }
      if (p.rotV) p.rot += p.rotV * dt;
      if (p.popY !== undefined && p.y > p.popY) p.age = p.life;
    }
  }
  drawTo(fx) {
    for (const p of this.items) {
      const t = sat(p.age / p.life);
      const e = 1 - Math.pow(1 - t, 1.8);
      const s = lerp(p.s0, p.s1, e);
      const r = lerp(p.c0[0], p.c1[0], t), g = lerp(p.c0[1], p.c1[1], t), b = lerp(p.c0[2], p.c1[2], t);
      let a = lerp(p.c0[3], p.c1[3], t);
      if (p.fadeIn) a *= Math.min(1, p.age / p.fadeIn);
      fx.push(p.x, p.y, p.z, s, p.sy !== undefined ? lerp(p.sy, p.sy1 === undefined ? p.sy : p.sy1, e) : s, r, g, b, a, p.rot, p.shape, p.seed);
    }
  }
  clear() { this.items.length = 0; }
}
const addPool = new SimPool(1900);
const alphaPool = new SimPool(2400);
S.acc.dolphinDrip = 0;

function glow(x, y, z, size, color, intensity) {
  FX.add.push(x, y, z, size, size, color[0] * intensity, color[1] * intensity, color[2] * intensity, 1.0, 0, 0, 0.5, 0);
}

function triggerSplash(x, z, strength, kind) {
  addRipple(x, z, strength);
  const wy = waveAt(x, z) + 0.05, s = strength;
  alphaPool.spawn({ x, y: wy, z, life: 1.55, s0: 0.2 * s, s1: 1.55 * s, c0: [0.8, 0.93, 1.0, 0.82], c1: [0.68, 0.88, 1.0, 0], shape: 3, rot: rand() * 3 });
  alphaPool.spawn({ x, y: wy + 0.01, z, life: 1.0, s0: 0.14 * s, s1: 0.95 * s, c0: [0.82, 0.94, 1.0, 0.55], c1: [0.68, 0.88, 1.0, 0], shape: 3, rot: rand() * 3 });
  const n = Math.round(17 * s);
  for (let i = 0; i < n; i++) {
    const a = rand() * TAU, sp = rr(0.45, 1.5) * s;
    alphaPool.spawn({
      x: x + Math.cos(a) * 0.06, y: wy + 0.03, z: z + Math.sin(a) * 0.06,
      vx: Math.cos(a) * sp, vy: rr(1.15, 2.6) * Math.sqrt(s), vz: Math.sin(a) * sp, grav: -3.4, drag: 0.25,
      life: rr(0.5, 0.95), s0: rr(0.055, 0.105), s1: 0.03, c0: [0.85, 0.95, 1.0, 0.86], c1: [0.72, 0.88, 1.0, 0], shape: 8,
    });
  }
  const nf = Math.round(7 * s);
  for (let i = 0; i < nf; i++) {
    const a = rand() * TAU, sp = rr(0.25, 0.9) * s;
    alphaPool.spawn({
      x: x + Math.cos(a) * 0.1, y: wy + 0.01, z: z + Math.sin(a) * 0.1, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, drag: 1.4,
      life: rr(0.7, 1.25), s0: 0.18 * s, s1: 0.62 * s, c0: [0.8, 0.93, 1.0, 0.55], c1: [0.7, 0.9, 1.0, 0], shape: 6,
    });
  }
  if (S.audio && kind !== 'rain') S.audio.splash(strength);
}

// --- rain --------------------------------------------------------------------
const RAIN_N = 340;
const rainDrops = [];
function respawnRainDrop(d) {
  let x = 0, y = 3.5, z = 0, ok = false;
  for (let tries = 0; tries < 10; tries++) {
    x = rr(-8.2, 6.3); y = rr(2.5, 4.45);
    const R = BOTTLE.innerRAt(x) * 0.88;
    const zz = Math.sqrt(Math.max(0, R * R - y * y));
    if (zz > 0.14) { z = rr(-1, 1) * zz * 0.85; ok = true; break; }
  }
  if (!ok) { x = 0; y = 3.4; z = 0.4; }
  d.x = x; d.y = y; d.z = z; d.vy = rr(7.6, 10.8); d.vx = -1.0 - rand() * 1.5; d.vz = rr(-0.3, 0.3); d.len = rr(0.3, 0.52); d.seed = rand();
}
for (let i = 0; i < RAIN_N; i++) { const d = {}; respawnRainDrop(d); d.y = rr(0.2, 4.45); rainDrops.push(d); }

// --- fireworks ---------------------------------------------------------------
const FW_PALETTES = [
  [[1.0, 0.24, 0.34], [1.0, 0.78, 0.34]], [[0.2, 0.86, 1.0], [0.82, 1.0, 0.9]],
  [[1.0, 0.46, 0.1], [1.0, 0.86, 0.32]], [[0.66, 0.36, 1.0], [1.0, 0.42, 0.86]],
  [[0.26, 1.0, 0.52], [0.86, 1.0, 0.42]],
];
function launchFireworks() {
  const palA = FW_PALETTES[Math.floor(rand() * FW_PALETTES.length)];
  let palB = FW_PALETTES[Math.floor(rand() * FW_PALETTES.length)];
  if (palB === palA) palB = FW_PALETTES[(FW_PALETTES.indexOf(palA) + 2) % FW_PALETTES.length];
  for (let i = 0; i < 5; i++) {
    const fuse = rr(0.8, 1.02), apex = rr(2.85, 3.4), g = 2.2;
    const vy0 = (apex - 0.08 + 0.5 * g * fuse * fuse) / fuse;
    S.fireworks.queue.push({
      delay: i * 0.27 + rr(0, 0.08), x: rr(0.35, 3.7), y: 0.06, z: rr(-0.9, 0.8),
      vx: rr(-0.16, 0.16), vy: vy0, vz: rr(-0.14, 0.14), age: 0, fuse, g, pal: i % 2 ? palB : palA, trailAcc: 0,
    });
  }
  S.fireworks.bursts = 0;
}
function explodeRocket(r) {
  const pal = r.pal, N = 116;
  for (let k = 0; k < N; k++) {
    const y = 1 - 2 * (k + 0.5) / N, rad = Math.sqrt(Math.max(0, 1 - y * y)), phi = k * 2.39996 + r.x * 3.1;
    const dx = Math.cos(phi) * rad, dz = Math.sin(phi) * rad;
    const sp = rr(1.2, 2.1), c = k % 2 ? pal[0] : pal[1];
    const isGlow = k % 3 === 0;
    addPool.spawn({
      x: r.x, y: r.y, z: r.z, vx: dx * sp + r.vx * 0.35, vy: y * sp + 0.18, vz: dz * sp + r.vz * 0.35,
      grav: -0.85, drag: 1.32, life: rr(1.4, 2.2), s0: isGlow ? 0.27 : 0.105, s1: isGlow ? 0.07 : 0.025,
      c0: [c[0] * 2.3, c[1] * 2.3, c[2] * 2.3, 1.0], c1: [c[0] * 0.65, c[1] * 0.65, c[2] * 0.65, 0], shape: isGlow ? 0 : 1, contain: true, fadeIn: 0.04,
    });
  }
  for (let k = 0; k < 18; k++) {
    const y = 1 - 2 * (k + 0.5) / 18, rad = Math.sqrt(Math.max(0, 1 - y * y)), phi = k * 2.39996 + 1.3;
    const c = pal[k % 2];
    addPool.spawn({
      x: r.x, y: r.y, z: r.z, vx: Math.cos(phi) * rad * 0.55, vy: y * 0.55, vz: Math.sin(phi) * rad * 0.55,
      grav: -0.45, drag: 0.9, life: rr(1.7, 2.4), s0: 0.075, s1: 0.02, c0: [c[0] * 2.6, c[1] * 2.6, c[2] * 2.6, 1.0], c1: [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 0], shape: 1, contain: true, fadeIn: 0.05,
    });
  }
  addPool.spawn({ x: r.x, y: r.y, z: r.z, life: 0.34, s0: 1.15, s1: 0.3, c0: [pal[0][0] * 2.2, pal[0][1] * 2.2, pal[0][2] * 2.2, 0.95], c1: [pal[1][0], pal[1][1], pal[1][2], 0], shape: 0, fadeIn: 0.01 });
  S.fireworks.flash = { t: 0.62, dur: 0.62, color: pal[0], pos: [r.x, r.y, r.z] };
  S.fireworks.bursts++;
  S.shake = Math.max(S.shake, 0.055);
  if (S.audio) S.audio.boom(0.12 + rand() * 0.1, 0.85);
}

function beaconPulse(rate, phase) {
  return 0.2 + 0.8 * Math.pow(0.5 + 0.5 * Math.sin(TAU * 13 * S.loopT * rate + phase * TAU), 4);
}

function updateFX(sdt, dt) {
  FX.add.begin(); FX.alpha.begin(); FX.beams.begin();
  const env = S.env, n = env.night, st = env.storm, sw = env.swell, boost = env.flare;
  const lt = S.loopT, t = S.simTime;
  const flick = 0.82 + 0.12 * Math.sin(TAU * 39 * lt) + 0.08 * Math.sin(TAU * 61 * lt + 1.3) + 0.06 * Math.sin(TAU * 97 * lt);
  const Mship = S.mats.Mship, Mheli = S.mats.Mheli, Mrov = S.mats.Mrov, Mboom = S.mats.Mboom;
  const tip = FLARE_TIP;

  // --- continuous emitters (simulation time) ---
  if (sdt > 0) {
    // flare fire / sparks / smoke
    S.acc.flareFire += (54 + 86 * boost) * sdt;
    while (S.acc.flareFire >= 1) {
      S.acc.flareFire -= 1;
      addPool.spawn({
        x: tip[0] + rr(-0.06, 0.06), y: tip[1] + 0.08 + rr(0, 0.12), z: tip[2] + rr(-0.06, 0.06),
        vx: rr(-0.22, 0.22), vy: rr(1.25, 2.05) + boost * 0.7, vz: rr(-0.22, 0.22), grav: 0.8, drag: 0.5,
        life: rr(0.48, 0.85) + boost * 0.16, s0: 0.22, s1: 0.58 + boost * 0.36, c0: [2.5, 1.28, 0.32, 0.95], c1: [1.0, 0.16, 0.02, 0],
        shape: 7, contain: true, windX: -0.25 * st, fadeIn: 0.04,
      });
    }
    S.acc.flareSpark += (22 + 48 * boost) * sdt;
    while (S.acc.flareSpark >= 1) {
      S.acc.flareSpark -= 1;
      const cnt = 2 + Math.floor(rand() * 2);
      for (let k = 0; k < cnt; k++) addPool.spawn({
        x: tip[0] + rr(-0.06, 0.06), y: tip[1] + 0.12, z: tip[2] + rr(-0.06, 0.06),
        vx: rr(-0.95, 0.95), vy: rr(1.2, 2.7) + boost * 0.8, vz: rr(-0.95, 0.95), grav: -2.3, drag: 0.35,
        life: rr(0.7, 1.4), s0: rr(0.05, 0.09), s1: 0.02, c0: [2.9, 1.55, 0.42, 1.0], c1: [1.2, 0.25, 0.04, 0], shape: 1, contain: true, windX: -0.3 * st,
      });
    }
    S.acc.flareSmoke += (10 + 8 * boost) * sdt;
    while (S.acc.flareSmoke >= 1) {
      S.acc.flareSmoke -= 1;
      alphaPool.spawn({
        x: tip[0] + rr(-0.05, 0.05), y: tip[1] + 0.38, z: tip[2] + rr(-0.05, 0.05),
        vx: rr(-0.12, 0.12), vy: rr(0.55, 0.95), vz: rr(-0.12, 0.12), grav: 0.18, drag: 0.25, windX: -0.45 - 0.5 * st, windZ: 0.15,
        life: rr(1.5, 2.3), s0: 0.22, s1: 0.88 + 0.22 * boost, c0: [0.04, 0.045, 0.055, 0.42], c1: [0.085, 0.095, 0.11, 0], shape: 4, contain: true, rotV: rr(-0.3, 0.3),
      });
    }
    // ship funnel smoke
    S.acc.shipSmoke += (7.0 + 4.5 * st) * sdt;
    while (S.acc.shipSmoke >= 1) {
      S.acc.shipSmoke -= 1;
      const fp = S.ship.funnel;
      alphaPool.spawn({
        x: fp[0] + rr(-0.03, 0.03), y: fp[1] + 0.06, z: fp[2] + rr(-0.03, 0.03),
        vx: rr(-0.1, 0.1), vy: rr(0.42, 0.7), vz: rr(-0.1, 0.1), grav: 0.24, drag: 0.3,
        windX: -S.ship.dir[0] * 0.52 - 0.55 * st, windZ: -S.ship.dir[2] * 0.52,
        life: rr(1.5, 2.2), s0: 0.11, s1: 0.44, c0: [0.045, 0.05, 0.062, 0.42], c1: [0.085, 0.095, 0.115, 0], shape: 4, contain: true, rotV: rr(-0.25, 0.25),
      });
    }
    // ship bow spray and foam
    const bow = S.ship.bow, dir = S.ship.dir, lat = [-dir[2], 0, dir[0]];
    const rough = st * 0.72 + sw * 0.55;
    S.acc.shipBowFoam += (9 + 12 * rough) * sdt;
    while (S.acc.shipBowFoam >= 1) {
      S.acc.shipBowFoam -= 1;
      const sd = rand() > 0.5 ? 1 : -1;
      const fx = bow[0] + lat[0] * sd * rr(0.16, 0.3) - dir[0] * rr(0.05, 0.5);
      const fz = bow[2] + lat[2] * sd * rr(0.16, 0.3) - dir[2] * rr(0.05, 0.5);
      alphaPool.spawn({
        x: fx, y: waveAt(fx, fz) + 0.045, z: fz, vx: lat[0] * sd * rr(0.15, 0.42) + dir[0] * 0.2, vz: lat[2] * sd * rr(0.15, 0.42) + dir[2] * 0.2,
        drag: 1.2, life: rr(0.65, 1.1), s0: 0.16, s1: rr(0.5, 0.78), c0: [0.8, 0.93, 1.0, 0.62], c1: [0.72, 0.9, 1.0, 0], shape: 6, rot: rand() * TAU,
      });
    }
    S.acc.shipWake += 13 * sdt;
    while (S.acc.shipWake >= 1) {
      S.acc.shipWake -= 1;
      const back = rr(0.1, 1.6), side = rr(-0.32, 0.32);
      const fx = S.ship.pos[0] - dir[0] * back + lat[0] * side, fz = S.ship.pos[2] - dir[2] * back + lat[2] * side;
      alphaPool.spawn({
        x: fx, y: waveAt(fx, fz) + 0.04, z: fz, vx: lat[0] * side * 0.5, vz: lat[2] * side * 0.5, drag: 0.8,
        life: rr(1.15, 1.9), s0: 0.24, s1: rr(0.72, 1.05), c0: [0.78, 0.92, 1.0, 0.5], c1: [0.7, 0.88, 1.0, 0], shape: 6, rot: rand() * TAU,
      });
    }
    S.acc.shipSpray += (3.5 + 34 * rough) * sdt;
    while (S.acc.shipSpray >= 1) {
      S.acc.shipSpray -= 1;
      const cnt = rough > 0.35 ? 2 : 1;
      for (let k = 0; k < cnt; k++) {
        const sd = rand() > 0.5 ? 1 : -1, spd = rr(0.5, 1.25), up = rr(0.75, 1.75) * (0.75 + 0.55 * rough);
        const fx = bow[0] + lat[0] * sd * 0.2, fz = bow[2] + lat[2] * sd * 0.2;
        alphaPool.spawn({
          x: fx, y: waveAt(fx, fz) + 0.08, z: fz,
          vx: dir[0] * spd + lat[0] * sd * rr(0.35, 0.95), vy: up, vz: dir[2] * spd + lat[2] * sd * rr(0.35, 0.95),
          grav: -3.6, drag: 0.3, life: rr(0.45, 0.82), s0: rr(0.055, 0.095), s1: 0.035, c0: [0.82, 0.94, 1.0, 0.82], c1: [0.7, 0.88, 1.0, 0], shape: 8,
        });
      }
    }
    // ROV bubbles
    S.acc.rovBubble += 7.5 * sdt;
    while (S.acc.rovBubble >= 1) {
      S.acc.rovBubble -= 1;
      const bp = m4Point(Mrov, [0.02 + rr(-0.08, 0.08), 0.3, rr(-0.08, 0.08)]);
      alphaPool.spawn({
        x: bp[0], y: bp[1], z: bp[2], vx: rr(-0.08, 0.08), vy: rr(0.45, 0.78), vz: rr(-0.08, 0.08), wobble: rr(4, 7), wobAmp: 0.12,
        life: rr(2.2, 3.1), s0: 0.065, s1: 0.12, c0: [0.5, 0.9, 1.0, 0.78], c1: [0.42, 0.85, 1.0, 0], shape: 5, popY: -0.06,
      });
    }
    // seabed vent bubble columns
    const vents = [[-4.65, 2.2], [2.95, -2.08], [5.45, 0.95]];
    for (let vi = 0; vi < vents.length; vi++) {
      S.acc.ventBubble[vi] += 4.2 * sdt;
      while (S.acc.ventBubble[vi] >= 1) {
        S.acc.ventBubble[vi] -= 1;
        alphaPool.spawn({
          x: vents[vi][0] + rr(-0.06, 0.06), y: -3.72, z: vents[vi][1] + rr(-0.06, 0.06),
          vx: rr(-0.05, 0.05), vy: rr(0.62, 0.86), vz: rr(-0.05, 0.05), wobble: rr(3, 5.5), wobAmp: 0.14,
          life: rr(3.8, 4.6), s0: 0.05, s1: 0.14, c0: [0.55, 0.9, 1.0, 0.62], c1: [0.45, 0.86, 1.0, 0], shape: 5, popY: -0.05,
        });
      }
    }
    // dolphin water droplets while airborne
    if (S.dolphin.leaping) {
      S.acc.dolphinDrip += 26 * sdt;
      while (S.acc.dolphinDrip >= 1) {
        S.acc.dolphinDrip -= 1;
        const dp = S.dolphin.pos, df = S.dolphin.fwd;
        alphaPool.spawn({
          x: dp[0] - df[0] * rr(0.3, 0.85) + rr(-0.1, 0.1), y: dp[1] - rr(0.05, 0.2), z: dp[2] - df[2] * rr(0.3, 0.85) + rr(-0.1, 0.1),
          vx: -df[0] * rr(0.2, 0.7) + rr(-0.4, 0.4), vy: rr(-0.3, 0.6), vz: -df[2] * rr(0.2, 0.7) + rr(-0.4, 0.4),
          grav: -3.2, drag: 0.2, life: rr(0.4, 0.72), s0: rr(0.045, 0.08), s1: 0.03, c0: [0.85, 0.95, 1.0, 0.75], c1: [0.72, 0.88, 1.0, 0], shape: 8,
        });
      }
    } else { S.acc.dolphinDrip = 0; }
    // fireworks queue + rockets
    for (let i = S.fireworks.queue.length - 1; i >= 0; i--) {
      const q = S.fireworks.queue[i]; q.delay -= sdt;
      if (q.delay <= 0) { S.fireworks.rockets.push(q); S.fireworks.queue.splice(i, 1); }
    }
    for (let i = S.fireworks.rockets.length - 1; i >= 0; i--) {
      const r = S.fireworks.rockets[i];
      r.age += sdt; r.vy -= r.g * sdt; r.x += r.vx * sdt; r.y += r.vy * sdt; r.z += r.vz * sdt;
      r.trailAcc += sdt;
      while (r.trailAcc >= 0.018) {
        r.trailAcc -= 0.018;
        addPool.spawn({
          x: r.x + rr(-0.03, 0.03), y: r.y + rr(-0.05, 0.02), z: r.z + rr(-0.03, 0.03),
          vx: rr(-0.25, 0.25), vy: rr(-0.5, 0.15), vz: rr(-0.25, 0.25), grav: -0.7, drag: 1.0,
          life: rr(0.32, 0.55), s0: 0.075, s1: 0.02, c0: [2.6, 1.5, 0.55, 0.95], c1: [1.2, 0.35, 0.08, 0], shape: 1, contain: true, fadeIn: 0.02,
        });
      }
      if (r.age >= r.fuse || r.y > 4.25) { explodeRocket(r); S.fireworks.rockets.splice(i, 1); }
    }
    if (S.fireworks.flash) { S.fireworks.flash.t -= sdt; if (S.fireworks.flash.t <= 0) S.fireworks.flash = null; }
    addPool.update(sdt); alphaPool.update(sdt);
  }

  // --- rain ---
  if (st > 0.02) {
    if (sdt > 0) {
      for (const d of rainDrops) {
        d.y -= d.vy * sdt; d.x += d.vx * sdt; d.z += d.vz * sdt;
        const R = BOTTLE.innerRAt(d.x) * 0.985;
        const hit = d.y < waveAt(d.x, d.z) + 0.02;
        const out = d.y < -0.04 || (d.y * d.y + d.z * d.z > R * R);
        if (hit || out) {
          if (hit && st > 0.25 && rand() < 0.22) {
            alphaPool.spawn({
              x: d.x, y: waveAt(d.x, d.z) + 0.035, z: d.z, life: rr(0.32, 0.5), s0: 0.05, s1: 0.25,
              c0: [0.72, 0.88, 1.0, 0.42], c1: [0.65, 0.85, 1.0, 0], shape: 6, rot: rand() * TAU,
            });
          }
          respawnRainDrop(d);
        }
      }
    }
    const rAlpha = 0.4 + 0.16 * st;
    for (const d of rainDrops) {
      FX.alpha.push(d.x, d.y, d.z, 0.024, d.len, 0.56, 0.74, 0.96, rAlpha * st, 0.11, 2, d.seed);
    }
  }

  // --- draw simulated pools ---
  alphaPool.drawTo(FX.alpha);
  addPool.drawTo(FX.add);

  // --- glow halos ---
  for (const b of WORLD.beacons) {
    let p;
    if (b.dynamic === 'crane') p = m4Point(Mboom, b.offset); else p = b.pos;
    const pulse = beaconPulse(b.rate, b.phase);
    const inten = b.green ? 0.2 + 0.28 * pulse : 0.22 + 0.82 * pulse;
    glow(p[0], p[1], p[2], b.size * (0.58 + 0.46 * pulse), b.color, inten * (0.65 + 0.35 * n));
  }
  for (const l of WORLD.platformLamps) {
    const fl = 0.92 + 0.08 * Math.sin(TAU * 17 * lt + l.pos[0]);
    glow(l.pos[0], l.pos[1], l.pos[2], l.size * 0.88, l.color, (0.23 + 0.22 * n) * fl);
  }
  for (const p of WORLD.helipadLights) glow(p[0], p[1], p[2], 0.17, [0.25, 1.0, 0.55], 0.24 + 0.14 * n + 0.06 * Math.sin(TAU * 9 * lt + p[0]));
  // ship lights
  const shipStrobe = Math.pow(Math.max(0, Math.sin(TAU * 27 * lt + 0.4)), 8);
  for (const l of WORLD.shipLights) {
    const p = m4Point(Mship, l.pos);
    let inten = 0.26 + 0.13 * n, size = l.size * 0.5;
    if (l.kind === 'strobe') { inten = 0.08 + 0.85 * shipStrobe; size *= 0.75 + 0.35 * shipStrobe; }
    else if (l.kind === 'mast') inten = 0.27 + 0.14 * n;
    glow(p[0], p[1], p[2], size, l.color, inten);
  }
  { const p = m4Point(Mship, [0.37, 0.95, 0.56]); glow(p[0], p[1], p[2], 0.34, [1.0, 0.62, 0.32], 0.04 + 0.07 * n); }
  { const p = m4Point(Mship, [0.37, 0.95, -0.56]); glow(p[0], p[1], p[2], 0.3, [1.0, 0.6, 0.3], 0.03 + 0.06 * n); }
  // helicopter lights
  const heliStrobe = Math.pow(Math.max(0, Math.sin(TAU * 27 * lt + 2.1)), 8);
  const heliBeacon = Math.pow(Math.max(0, Math.sin(TAU * 27 * lt + 1.2)), 6);
  for (const l of WORLD.heliLights) {
    const p = m4Point(Mheli, l.pos);
    let inten = 0.3 + 0.14 * n, size = l.size * 0.6;
    if (l.kind === 'strobe') { inten = 0.08 + 1.0 * heliStrobe; size *= 0.8 + 0.4 * heliStrobe; }
    else if (l.kind === 'strobeRed') { inten = 0.12 + 0.75 * heliBeacon; }
    else if (l.kind === 'search') { inten = 0.2 + 0.26 * n; size *= 0.76; }
    glow(p[0], p[1], p[2], size, l.color, inten);
  }
  // ROV + jellyfish + buoy + flare glows
  for (const p of S.rovLightsWorld) glow(p[0], p[1], p[2], 0.32, [0.5, 0.92, 1.0], 0.55);
  if (S.jellyGlows) for (let i = 0; i < S.jellyGlows.length; i++) {
    const jg = S.jellyGlows[i];
    glow(jg[0], jg[1], jg[2], 0.7 + 0.1 * Math.sin(TAU * 6 * lt + i), jg[3], 0.32 + 0.1 * Math.sin(TAU * 4 * lt + i * 1.3));
  }
  glow(S.buoy.lightPos[0], S.buoy.lightPos[1], S.buoy.lightPos[2], 0.45 + 0.4 * S.buoy.pulse, [1.0, 0.22, 0.08], 0.38 + 0.85 * S.buoy.pulse);
  glow(tip[0], tip[1] + 0.2 + 0.12 * boost, tip[2], 0.8 + 0.5 * boost, [1.0, 0.42, 0.12], (0.52 + 0.4 * boost) * flick);
  glow(tip[0], tip[1] + 0.14, tip[2], 0.34 + 0.16 * boost, [1.0, 0.8, 0.45], 0.62 * flick);
  if (S.fireworks.flash) {
    const f = S.fireworks.flash, k = sat(f.t / f.dur);
    glow(f.pos[0], f.pos[1], f.pos[2], 2.9 * k + 0.5, f.color, 0.9 * Math.pow(k, 1.5));
  }
  for (const sp of WORLD.spotlights) glow(sp.pos[0], sp.pos[1], sp.pos[2], 0.3, sp.color, 0.55);

  // --- volumetric beams ---
  {
    const hoistB = sstep(0.5, 0.95, env.hoistBlend);
    const op = (0.17 + 0.25 * n) * (1 + 0.22 * hoistB);
    FX.beams.push(beamMatrix(S.heli.beamOrigin, S.heli.beamDir, S.heli.beamLen, S.heli.beamRadius * 0.86), [1.0, 0.93, 0.8, 1], op, 0.2);
  }
  for (const sp of WORLD.spotlights) {
    FX.beams.push(beamMatrix(v3.add(sp.pos, v3.scale(sp.dir, 0.05)), sp.dir, sp.len, sp.radius), [sp.color[0], sp.color[1], sp.color[2], 1], 0.34 * (0.75 + 0.35 * n), 0.6);
  }
  for (const sd of [-1, 1]) {
    const o = m4Point(Mrov, [0.33, 0.03, sd * 0.11]);
    const d = v3.norm(m4Dir(Mrov, [1, -0.35, sd * 0.15]));
    FX.beams.push(beamMatrix(o, d, 2.0, 0.55), [0.42, 0.9, 1.0, 1], 0.28, 0.8);
  }

  // --- dynamic point lights (max 12) ---
  S.numLights = 0;
  pushLight([tip[0], tip[1] + 0.22 + 0.1 * boost, tip[2]], [1.0, 0.42, 0.13], (1.15 + 1.65 * boost) * flick, 4.8);
  pushLight([-5.55, 3.38, -0.12], [1.0, 0.66, 0.33], 0.72 + 0.38 * n, 3.8);
  pushLight([-3.78, 2.0, 2.05], [1.0, 0.68, 0.34], 0.55 + 0.3 * n, 3.2);
  pushLight([-6.86, 3.06, -0.2], [1.0, 0.68, 0.34], 0.48 + 0.25 * n, 3.0);
  S.heli.lightPos = v3.add(S.heli.beamOrigin, v3.scale(S.heli.beamDir, 0.85));
  pushLight(S.heli.lightPos, [1.0, 0.93, 0.8], (0.6 + 0.65 * n) * (0.9 + 0.2 * sstep(0.5, 0.95, env.hoistBlend)), 4.2);
  pushLight(m4Point(Mship, [0.37, 1.0, 0.85]), [1.0, 0.64, 0.34], 0.27 + 0.16 * n, 2.3);
  pushLight(S.buoy.lightPos, [1.0, 0.2, 0.08], 0.45 + 0.75 * S.buoy.pulse, 2.8);
  const rl = S.rovLightsWorld[0] || S.rov.pos;
  pushLight([rl[0] + S.rov.fwd[0] * 0.7, rl[1], rl[2] + S.rov.fwd[2] * 0.7], [0.32, 0.85, 1.0], 0.9, 3.2);
  for (let i = 0; i < 2; i++) {
    const sp = WORLD.spotlights[i];
    pushLight(v3.add(sp.pos, v3.scale(sp.dir, 0.9)), [0.3, 0.88, 1.0], 0.82, 3.4);
  }
  if (S.fireworks.flash) {
    const f = S.fireworks.flash, k = sat(f.t / f.dur);
    pushLight(f.pos, f.color, 2.1 * Math.pow(k, 1.5), 5.2);
  }
  pushLight(m4Point(Mship, [-0.45, 1.08, 0.1]), [1.0, 0.64, 0.3], 0.26 + 0.15 * n, 2.3);
}
