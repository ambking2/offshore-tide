// ---------------------------------------------------------------------------
// Dynamic models: supply vessel, rescue helicopter, ROV, buoy, dolphin, reef life.
// ---------------------------------------------------------------------------
Object.assign(WORLD, {
  shipBatch: new VoxBatch('ship', 1300, false),
  shipCraneMain: new VoxBatch('shipCraneMain', 80, false),
  shipCraneJib: new VoxBatch('shipCraneJib', 60, false),
  shipDyn: new VoxBatch('shipDyn', 140, true),
  shipRadar1: new VoxBatch('shipRadar1', 24, false),
  shipRadar2: new VoxBatch('shipRadar2', 24, false),
  shipProp: new VoxBatch('shipProp', 24, false),
  heliBatch: new VoxBatch('heli', 300, false),
  heliRotor: new VoxBatch('heliRotor', 30, false),
  heliTail: new VoxBatch('heliTail', 24, false),
  heliDyn: new VoxBatch('heliDyn', 90, true),
  rovBatch: new VoxBatch('rov', 140, false),
  rovProp: new VoxBatch('rovProp', 20, false),
  rovTether: new VoxBatch('rovTether', 50, true),
  buoyBatch: new VoxBatch('buoy', 180, false),
  dolphinBatch: new VoxBatch('dolphin', 140, true),
  jellyBatch: new VoxBatch('jelly', 180, true),
  fishBatch: new VoxBatch('fish', 620, true),
  shipLights: [], heliLights: [], rovLights: [],
  shipCrane: { pedestal: [-0.34, 0.36, 0.28], yaw: PI - 0.22, pitch1: 0.92, pitch2: -1.82, len1: 0.56, len2: 0.42 },
  shipFunnelLocal: [0.16, 1.72, -0.22],
});

// --- Supply vessel ----------------------------------------------------------
function hullHalfWidth(x) {
  if (x < -1.28 || x > 1.32) return 0.02;
  if (x < -0.95) return lerp(0.46, 0.6, (x + 1.28) / 0.33);
  if (x < 0.15) return lerp(0.6, 0.64, (x + 0.95) / 1.1);
  if (x < 0.72) return lerp(0.64, 0.56, (x - 0.15) / 0.57);
  if (x < 1.1) return lerp(0.56, 0.3, (x - 0.72) / 0.38);
  return lerp(0.3, 0.03, (x - 1.1) / 0.22);
}
function addContainerLocal(b, cx, cy, cz, len, wid, hei, color, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const add = (lx, ly, lz, sx, sy, sz, cc, mat) => b.box(cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c, sx, sy, sz, cc, { mat, ry });
  add(0, 0, 0, len, hei, wid, color, MAT.paint);
  for (let i = -2; i <= 2; i++) {
    add(i * len * 0.17, 0, wid / 2 + 0.012, 0.034, hei * 0.8, 0.026, colShade(color, 1.16), MAT.paint);
    add(i * len * 0.17, 0, -wid / 2 - 0.012, 0.034, hei * 0.8, 0.026, colShade(color, 1.16), MAT.paint);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(sx * len / 2, 0, sz * wid / 2, 0.045, hei * 1.03, 0.045, colShade(color, 0.6), MAT.paint);
  add(0, hei / 2 + 0.012, 0, len * 1.03, 0.035, wid * 1.03, colShade(color, 0.76), MAT.paint);
  add(0, -hei / 2 - 0.012, 0, len * 1.03, 0.035, wid * 1.03, colShade(color, 0.6), MAT.paint);
  add(len * 0.18, hei * 0.08, wid / 2 + 0.032, len * 0.2, hei * 0.24, 0.02, PAL.white, MAT.paintClean);
}

function buildShip() {
  const b = WORLD.shipBatch;
  const N = 24, x0 = -1.26, x1 = 1.3, dx = (x1 - x0) / N;
  for (let i = 0; i < N; i++) {
    const x = x0 + dx * (i + 0.5), w = hullHalfWidth(x);
    const shade = 0.92 + 0.12 * hash1(i * 2.3);
    b.box(x, -0.26, 0, dx * 0.985, 0.22, 2 * w * 0.78, PAL.redDark, { mat: MAT.rust });
    b.box(x, -0.11, 0, dx * 0.99, 0.12, 2 * w * 0.94, colShade(PAL.redDark, 0.8), { mat: MAT.rust });
    b.box(x, 0.06, 0, dx * 0.995, 0.23, 2 * w, colShade(PAL.hullNavy, shade), { mat: MAT.navy });
    b.box(x, 0.2, 0, dx * 1.0, 0.06, 2 * w * 1.015, PAL.white, { mat: MAT.paint });
    b.box(x, 0.275, 0, dx * 1.0, 0.09, 2 * w * 1.02, PAL.orange, { mat: MAT.orange });
    b.box(x, 0.335, 0, dx * 1.01, 0.045, 2 * w * 0.93, colMix(PAL.steelDark, PAL.greenDark, 0.25 + 0.2 * hash1(i)), { mat: MAT.deck });
    if (x < 0.0 || x > 0.72) {
      for (const s of [-1, 1]) {
        const zz = s * (w - 0.035);
        b.box(x, 0.395, zz, dx * 1.0, 0.13, 0.052, PAL.navyDeep, { mat: MAT.navy });
        b.box(x, 0.468, zz, dx * 1.0, 0.03, 0.065, PAL.orange, { mat: MAT.orange });
      }
    }
  }
  // bow nose and stern transom accents
  b.box(1.31, 0.1, 0, 0.06, 0.42, 0.12, PAL.orange, { mat: MAT.orange });
  b.box(-1.3, 0.08, 0, 0.06, 0.38, 0.86, colShade(PAL.hullNavy, 0.85), { mat: MAT.navy });
  // hull name plates + TIDE lettering
  for (const s of [1, -1]) {
    b.box(-0.61, 0.135, s * 0.642, 0.76, 0.26, 0.03, PAL.navyDeep, { mat: MAT.navy });
    if (s > 0) addVoxelText(b, 'TIDE', -0.95, 0.02, 0.648, '+z', 0.044, PAL.white, MAT.paintClean, 0.03);
    else addVoxelText(b, 'TIDE', -0.27, 0.02, -0.648, '-z', 0.044, PAL.white, MAT.paintClean, 0.03);
    for (const px of [-1.0, -0.62, -0.24, 0.18, 0.56]) {
      const w = hullHalfWidth(px), zz = s * (w + 0.012);
      b.box(px, 0.07, zz, 0.105, 0.105, 0.03, PAL.steelDark, { mat: MAT.steel });
      b.box(px, 0.07, zz + s * 0.012, 0.062, 0.062, 0.03, PAL.warmSoft, { mat: MAT.window });
    }
  }
  // tire fenders along both sides
  for (const fx of [-1.0, -0.54, -0.08, 0.4, 0.84]) {
    const w = hullHalfWidth(fx);
    for (const s of [-1, 1]) {
      const zc = s * (w + 0.062), yc = 0.015;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU;
        b.box(fx + Math.cos(a) * 0.115, yc + Math.sin(a) * 0.115, zc, 0.082, 0.082, 0.1, k % 2 ? PAL.rubber : PAL.black, { mat: MAT.rubber, rz: a });
      }
      b.box(fx, yc, zc - s * 0.05, 0.03, 0.2, 0.08, PAL.steelDark, { mat: MAT.rubber });
    }
  }
  // --- superstructure level 1 ---
  const L1 = { cx: 0.35, cy: 0.54, cz: 0, len: 0.66, hei: 0.36, wid: 0.92 };
  b.box(L1.cx, L1.cy, 0, L1.len, L1.hei, L1.wid, PAL.orange, { mat: MAT.orange });
  b.box(L1.cx, 0.41, 0, L1.len + 0.025, 0.1, L1.wid + 0.025, PAL.white, { mat: MAT.paintClean });
  b.box(L1.cx, 0.725, 0, L1.len + 0.12, 0.055, L1.wid + 0.1, PAL.steelDark, { mat: MAT.deck });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const wx = 0.14 + k * 0.2, zz = s * 0.465;
      b.box(wx, 0.59, zz, 0.19, 0.2, 0.035, PAL.steelDark, { mat: MAT.steel });
      const wc = k === 1 ? PAL.warmSoft : PAL.warm;
      b.box(wx, 0.59, zz + s * 0.022, 0.13, 0.14, 0.028, wc, { mat: MAT.window });
      b.box(wx, 0.59, zz + s * 0.038, 0.022, 0.145, 0.012, PAL.steelDark, { mat: MAT.steel });
    }
  }
  // front lower windows
  for (const zz of [-0.25, 0.25]) {
    b.box(0.685, 0.6, zz, 0.035, 0.19, 0.22, PAL.steelDark, { mat: MAT.steel });
    b.box(0.7, 0.6, zz, 0.028, 0.13, 0.16, PAL.warmSoft, { mat: MAT.window });
  }
  // --- bridge level 2 ---
  b.box(0.37, 0.935, 0, 0.74, 0.37, 1.04, PAL.orange, { mat: MAT.orange });
  b.box(0.37, 0.79, 0, 0.765, 0.065, 1.07, PAL.white, { mat: MAT.paintClean });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const wx = 0.08 + k * 0.145, zz = s * 0.525;
      b.box(wx, 0.965, zz, 0.155, 0.225, 0.035, PAL.steelDark, { mat: MAT.steel });
      const wc = k % 2 ? PAL.warmBright : PAL.warm;
      b.box(wx, 0.965, zz + s * 0.022, 0.105, 0.17, 0.028, wc, { mat: MAT.window });
      b.box(wx, 0.965, zz + s * 0.04, 0.022, 0.175, 0.012, PAL.steelDark, { mat: MAT.steel });
    }
  }
  for (const zz of [-0.32, -0.11, 0.11, 0.32]) {
    b.box(0.745, 0.965, zz, 0.035, 0.225, 0.19, PAL.steelDark, { mat: MAT.steel });
    b.box(0.76, 0.965, zz, 0.028, 0.17, 0.135, zz > 0 ? PAL.warmBright : PAL.warm, { mat: MAT.window });
  }
  // warm interior light strips visible under roof
  b.box(0.37, 1.1, 0.3, 0.56, 0.02, 0.04, PAL.warmBright, { mat: MAT.window });
  b.box(0.37, 1.1, -0.3, 0.56, 0.02, 0.04, PAL.warmSoft, { mat: MAT.window });
  // roof and visor
  b.box(0.37, 1.155, 0, 0.88, 0.06, 1.14, PAL.white, { mat: MAT.paintClean });
  b.box(0.37, 1.125, 0, 0.84, 0.03, 1.08, PAL.orange, { mat: MAT.paint });
  b.box(0.79, 1.115, 0, 0.12, 0.035, 1.0, PAL.steelDark, { mat: MAT.deck });
  // bridge wings
  for (const s of [-1, 1]) {
    b.box(0.4, 0.89, s * 0.68, 0.38, 0.05, 0.34, PAL.steelDark, { mat: MAT.deck });
    b.box(0.4, 0.865, s * 0.68, 0.34, 0.025, 0.3, PAL.orange, { mat: MAT.paint });
    b.beam([0.36, 0.58, s * 0.5], [0.36, 0.86, s * 0.78], 0.045, PAL.steelLight, { mat: MAT.steel });
    addRailing(b, 0.22, s * 0.84, 0.58, s * 0.84, 0.915, { h: 0.22, color: PAL.white, post: PAL.steelLight });
    addRailing(b, 0.59, s * 0.52, 0.59, s * 0.84, 0.915, { h: 0.22, color: PAL.white, post: PAL.steelLight });
    addRailing(b, 0.21, s * 0.52, 0.21, s * 0.84, 0.915, { h: 0.22, color: PAL.white, post: PAL.steelLight });
    // nav light posts
    b.box(0.56, 0.99, s * 0.87, 0.04, 0.18, 0.04, PAL.steelDark, { mat: MAT.steel });
    b.box(0.56, 1.1, s * 0.87, 0.085, 0.085, 0.085, s > 0 ? PAL.beaconGreen : PAL.beaconRed, { mat: MAT.emissive });
    b.box(0.56, 1.1, s * 0.87, 0.11, 0.04, 0.11, PAL.steelDark, { mat: MAT.steel });
    WORLD.shipLights.push({ pos: [0.56, 1.1, s * 0.87], size: 0.55, color: s > 0 ? [0.2, 1.0, 0.45] : [1.0, 0.2, 0.1], kind: s > 0 ? 'navGreen' : 'navRed' });
  }
  // life rings on bridge walls
  for (const s of [-1, 1]) {
    b.box(0.66, 0.9, s * 0.535, 0.14, 0.14, 0.035, PAL.orangeBright, { mat: MAT.paint });
    b.box(0.66, 0.9, s * 0.548, 0.065, 0.065, 0.04, PAL.white, { mat: MAT.paint });
  }
  // --- mast, funnel, radar mounts ---
  b.box(0.38, 1.42, 0, 0.11, 0.5, 0.11, PAL.white, { mat: MAT.paintClean });
  b.box(0.38, 1.32, 0, 0.14, 0.1, 0.14, PAL.orange, { mat: MAT.paint });
  b.box(0.38, 1.68, 0, 0.18, 0.06, 0.18, PAL.steelDark, { mat: MAT.steel });
  b.box(0.38, 1.86, 0, 0.035, 0.34, 0.035, PAL.steelLight, { mat: MAT.steel });
  b.box(0.38, 2.02, 0, 0.075, 0.075, 0.075, PAL.beaconWhite, { mat: MAT.emissive });
  WORLD.shipLights.push({ pos: [0.38, 2.03, 0], size: 0.7, color: [1.0, 0.95, 0.82], kind: 'mast' });
  // yardarm
  b.box(0.38, 1.58, 0, 0.05, 0.045, 0.46, PAL.steelLight, { mat: MAT.steel });
  // radar 2 pedestal
  b.box(0.58, 1.31, 0, 0.1, 0.28, 0.1, PAL.steelDark, { mat: MAT.steel });
  b.box(0.58, 1.46, 0, 0.16, 0.05, 0.16, PAL.steelDark, { mat: MAT.steel });
  // funnel
  for (let i = 0; i < 4; i++) {
    const y = 1.25 + i * 0.115, cc = i === 1 ? PAL.orange : (i === 3 ? PAL.black : PAL.steelDark);
    b.box(0.15, y, -0.22, 0.28, 0.11, 0.23, cc, { mat: i === 1 ? MAT.orange : MAT.steelWorn });
    b.box(0.15, y, -0.22, 0.23, 0.11, 0.28, cc, { mat: i === 1 ? MAT.orange : MAT.steelWorn });
  }
  b.box(0.15, 1.67, -0.22, 0.11, 0.14, 0.11, PAL.black, { mat: MAT.rubber });
  b.box(0.15, 1.72, -0.22, 0.16, 0.035, 0.16, PAL.rustDark, { mat: MAT.rust });
  // antennas and searchlight
  b.box(0.1, 1.45, 0.32, 0.025, 0.52, 0.025, PAL.steelLight, { mat: MAT.steel });
  b.box(0.64, 1.38, 0.22, 0.025, 0.4, 0.025, PAL.steelLight, { mat: MAT.steel });
  b.box(0.64, 1.58, 0.22, 0.06, 0.06, 0.06, PAL.beaconAmber, { mat: MAT.emissive });
  b.box(0.5, 1.24, 0.36, 0.14, 0.13, 0.14, PAL.steelDark, { mat: MAT.steel });
  b.box(0.57, 1.24, 0.36, 0.03, 0.09, 0.1, PAL.warmBright, { mat: MAT.window });
  // life raft pods
  for (const zz of [-0.38, 0.38]) b.box(0.15, 1.25, zz, 0.26, 0.14, 0.14, PAL.white, { mat: MAT.paintClean });
  // --- foredeck gear ---
  b.box(0.94, 0.42, 0, 0.22, 0.12, 0.3, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(0.94, 0.5, 0, 0.13, 0.09, 0.26, PAL.steel, { mat: MAT.steel });
  for (const s of [-1, 1]) b.box(0.94, 0.47, s * 0.19, 0.06, 0.1, 0.06, PAL.red, { mat: MAT.paint });
  for (const [bx, bz] of [[0.76, 0.25], [0.76, -0.25], [1.06, 0.14], [1.06, -0.14]]) b.box(bx, 0.42, bz, 0.07, 0.14, 0.07, PAL.steelDark, { mat: MAT.steel });
  b.box(1.08, 0.56, 0, 0.045, 0.42, 0.045, PAL.steelLight, { mat: MAT.steel });
  b.box(1.08, 0.8, 0, 0.075, 0.075, 0.075, PAL.beaconWhite, { mat: MAT.emissive });
  WORLD.shipLights.push({ pos: [1.08, 0.8, 0], size: 0.45, color: [1.0, 0.92, 0.75], kind: 'mast' });
  addRailing(b, 0.76, 0.34, 1.18, 0.14, 0.4, { h: 0.22, color: PAL.white, post: PAL.steelLight });
  addRailing(b, 0.76, -0.34, 1.18, -0.14, 0.4, { h: 0.22, color: PAL.white, post: PAL.steelLight });
  // stern railing
  addRailing(b, -1.2, -0.44, -1.2, 0.44, 0.4, { h: 0.24, color: PAL.white, post: PAL.steelLight });
  // anchor + chain boxes
  b.box(1.2, 0.29, 0.06, 0.08, 0.12, 0.1, PAL.steelDark, { mat: MAT.steelWorn });
  // --- aft cargo deck ---
  addContainerLocal(b, -0.9, 0.535, 0.22, 0.46, 0.32, 0.34, PAL.seabedTeal, 0.02);
  addContainerLocal(b, -0.88, 0.535, -0.2, 0.42, 0.3, 0.34, PAL.orange, -0.03);
  addContainerLocal(b, -0.9, 0.875, 0.21, 0.42, 0.3, 0.32, PAL.yellow, 0.02);
  // cargo crates & pipes
  b.box(-0.18, 0.47, -0.3, 0.24, 0.2, 0.22, PAL.yellowBright, { mat: MAT.paint });
  b.box(-0.2, 0.585, -0.3, 0.2, 0.06, 0.18, PAL.steelDark, { mat: MAT.steel });
  b.box(-0.16, 0.44, -0.05, 0.16, 0.15, 0.16, PAL.steelLight, { mat: MAT.paint });
  for (let i = 0; i < 3; i++) b.box(-0.62 + i * 0.03, 0.41 + i * 0.075, -0.42, 0.42, 0.07, 0.07, i === 1 ? PAL.yellow : PAL.steelWorn, { mat: MAT.paint });
  // deck crane pedestal
  const sc = WORLD.shipCrane, [cpx, cpy, cpz] = sc.pedestal;
  b.box(cpx, cpy + 0.04, cpz, 0.3, 0.08, 0.3, PAL.steelDark, { mat: MAT.deck });
  b.box(cpx, cpy + 0.18, cpz, 0.18, 0.24, 0.18, PAL.yellow, { mat: MAT.paint });
  b.box(cpx, cpy + 0.3, cpz, 0.24, 0.06, 0.24, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(cpx - 0.14, cpy + 0.14, cpz - 0.12, 0.16, 0.16, 0.16, PAL.yellowDark, { mat: MAT.paint });
  // flag pole
  b.box(-1.22, 0.78, 0, 0.05, 0.86, 0.05, PAL.white, { mat: MAT.paintClean });
  b.box(-1.22, 1.22, 0, 0.08, 0.08, 0.08, PAL.brass, { mat: MAT.gold });
  // crew on board
  addWorker(b, 0.42, 0.915, 0.73, 0.3, PAL.white, PAL.orangeBright);
  addWorker(b, -0.24, 0.36, 0.18, -0.9, PAL.yellowBright, PAL.orangeBright);
  addWorker(b, 0.86, 0.36, -0.2, 0.8, PAL.orangeBright, PAL.yellowBright);

  // ship radar 1 (large)
  const r1 = WORLD.shipRadar1;
  r1.box(0, 0, 0, 0.14, 0.07, 0.14, PAL.steelDark, { mat: MAT.steel });
  r1.box(0, 0.055, 0, 0.54, 0.055, 0.085, PAL.white, { mat: MAT.paintClean });
  r1.box(0, 0.055, 0.03, 0.42, 0.065, 0.045, PAL.steelDark, { mat: MAT.steel });
  r1.box(0.25, 0.055, 0, 0.045, 0.08, 0.095, PAL.orange, { mat: MAT.paint });
  r1.box(-0.25, 0.055, 0, 0.045, 0.08, 0.095, PAL.orange, { mat: MAT.paint });
  // ship radar 2 (small)
  const r2 = WORLD.shipRadar2;
  r2.box(0, 0, 0, 0.1, 0.06, 0.1, PAL.steelDark, { mat: MAT.steel });
  r2.box(0, 0.045, 0, 0.32, 0.045, 0.07, PAL.white, { mat: MAT.paintClean });
  r2.box(0, 0.045, 0.025, 0.22, 0.05, 0.04, PAL.steelDark, { mat: MAT.steel });
  // ship prop
  const pr = WORLD.shipProp;
  pr.box(0, 0, 0, 0.13, 0.1, 0.1, PAL.brass, { mat: MAT.gold });
  pr.box(0, 0.16, 0, 0.035, 0.24, 0.085, PAL.brass, { mat: MAT.gold, ry: 0.5 });
  pr.box(0, -0.16, 0, 0.035, 0.24, 0.085, PAL.brass, { mat: MAT.gold, ry: 0.5 });
  pr.box(0, 0, 0.16, 0.035, 0.085, 0.24, PAL.brass, { mat: MAT.gold, ry: 0.5 });
  pr.box(0, 0, -0.16, 0.035, 0.085, 0.24, PAL.brass, { mat: MAT.gold, ry: 0.5 });
  // static rudder
  b.box(-1.36, -0.08, 0, 0.05, 0.42, 0.16, PAL.redDark, { mat: MAT.rust });
  // ship crane main boom batch
  const cm = WORLD.shipCraneMain;
  cm.box(0.28, 0, 0, 0.56, 0.085, 0.095, PAL.yellow, { mat: MAT.paint });
  cm.box(0.28, 0.052, 0, 0.52, 0.03, 0.07, PAL.yellowBright, { mat: MAT.paint });
  cm.box(0.0, 0, 0.06, 0.12, 0.13, 0.035, PAL.steelDark, { mat: MAT.steel });
  cm.box(0.0, 0, -0.06, 0.12, 0.13, 0.035, PAL.steelDark, { mat: MAT.steel });
  cm.beam([-0.08, -0.02, 0.05], [0.32, -0.02, 0.05], 0.05, PAL.steelLight, { mat: MAT.steel });
  cm.beam([-0.08, -0.02, -0.05], [0.32, -0.02, -0.05], 0.05, PAL.steelLight, { mat: MAT.steel });
  cm.box(0.53, 0.0, 0, 0.12, 0.14, 0.13, PAL.steelDark, { mat: MAT.steelWorn });
  cm.box(0.49, 0.0, 0.065, 0.1, 0.09, 0.02, PAL.yellowBright, { mat: MAT.paint });
  cm.box(0.46, 0.0, -0.065, 0.1, 0.09, 0.02, PAL.yellowBright, { mat: MAT.paint });
  // jib
  const cj = WORLD.shipCraneJib;
  cj.box(0.21, 0, 0, 0.42, 0.07, 0.08, PAL.yellowBright, { mat: MAT.paint });
  cj.box(0.21, -0.045, 0, 0.38, 0.028, 0.06, PAL.yellow, { mat: MAT.paint });
  cj.box(0.0, 0, 0.05, 0.1, 0.11, 0.03, PAL.steelDark, { mat: MAT.steel });
  cj.box(0.0, 0, -0.05, 0.1, 0.11, 0.03, PAL.steelDark, { mat: MAT.steel });
  cj.box(0.4, 0, 0, 0.1, 0.11, 0.11, PAL.steelDark, { mat: MAT.steelWorn });
  cj.box(0.3, 0.05, 0, 0.06, 0.06, 0.06, PAL.orange, { mat: MAT.paint });
}

// --- Rescue helicopter ------------------------------------------------------
function buildHeli() {
  const b = WORLD.heliBatch;
  const orange = PAL.orange, orangeB = PAL.orangeBright, white = PAL.white, dark = PAL.steelDark;
  // fuselage
  b.box(0, 0, 0, 0.72, 0.4, 0.42, orange, { mat: MAT.orange });
  b.box(0, -0.17, 0, 0.74, 0.17, 0.4, white, { mat: MAT.paintClean });
  b.box(0.04, 0.005, 0, 0.085, 0.415, 0.432, white, { mat: MAT.paintClean });
  b.box(-0.22, 0.0, 0.213, 0.3, 0.22, 0.025, orangeB, { mat: MAT.orange });
  // nose
  b.box(0.48, -0.01, 0, 0.3, 0.34, 0.38, orange, { mat: MAT.orange });
  b.box(0.66, -0.05, 0, 0.16, 0.25, 0.3, white, { mat: MAT.paintClean });
  b.box(0.76, -0.07, 0, 0.09, 0.17, 0.2, orange, { mat: MAT.orange });
  b.box(0.71, 0.075, 0, 0.035, 0.2, 0.27, colMix(PAL.glass, PAL.cyan, 0.35, 0.35), { mat: MAT.window });
  for (const s of [-1, 1]) {
    b.box(0.49, 0.07, s * 0.195, 0.24, 0.18, 0.03, colMix(PAL.glass, PAL.cyan, 0.35, 0.35), { mat: MAT.window });
    b.box(0.49, 0.17, s * 0.2, 0.27, 0.035, 0.035, orange, { mat: MAT.paint });
    b.box(0.49, -0.03, s * 0.2, 0.27, 0.035, 0.035, orange, { mat: MAT.paint });
    b.box(0.49, 0.07, s * 0.2, 0.04, 0.19, 0.035, orange, { mat: MAT.paint });
    b.box(0.19, 0.06, s * 0.215, 0.17, 0.14, 0.028, PAL.glassDark, { mat: MAT.glassDark });
    b.box(0.19, 0.06, s * 0.22, 0.025, 0.15, 0.025, white, { mat: MAT.paintClean });
    b.box(-0.1, 0.02, s * 0.22, 0.2, 0.25, 0.02, colShade(orange, 0.86), { mat: MAT.paint });
    b.box(-0.2, 0.02, s * 0.232, 0.03, 0.26, 0.02, white, { mat: MAT.paintClean });
    b.box(0.08, 0.02, s * 0.232, 0.03, 0.26, 0.02, white, { mat: MAT.paintClean });
  }
  // roof engine cowling
  b.box(0.0, 0.24, 0, 0.44, 0.13, 0.3, dark, { mat: MAT.steelWorn });
  b.box(0.14, 0.285, 0, 0.2, 0.05, 0.24, PAL.steelLight, { mat: MAT.steel });
  b.box(-0.2, 0.26, 0.11, 0.1, 0.08, 0.06, PAL.black, { mat: MAT.rubber });
  b.box(-0.2, 0.26, -0.11, 0.1, 0.08, 0.06, PAL.black, { mat: MAT.rubber });
  // rotor mast
  b.box(0, 0.34, 0, 0.12, 0.14, 0.12, dark, { mat: MAT.steel });
  b.box(0, 0.41, 0, 0.16, 0.04, 0.16, PAL.steelLight, { mat: MAT.steel });
  // tail boom
  b.box(-0.56, 0.05, 0, 0.34, 0.2, 0.2, orange, { mat: MAT.orange });
  b.box(-0.62, 0.06, 0, 0.08, 0.21, 0.21, white, { mat: MAT.paintClean });
  b.box(-0.84, 0.11, 0, 0.26, 0.14, 0.14, orange, { mat: MAT.orange });
  b.box(-1.02, 0.16, 0, 0.16, 0.11, 0.1, white, { mat: MAT.paintClean });
  b.box(-1.14, 0.22, 0, 0.12, 0.22, 0.08, orange, { mat: MAT.orange });
  // vertical fin
  b.box(-1.2, 0.39, 0, 0.18, 0.36, 0.065, orange, { mat: MAT.orange });
  b.box(-1.23, 0.4, 0, 0.07, 0.3, 0.07, white, { mat: MAT.paintClean });
  b.box(-1.14, 0.57, 0, 0.12, 0.06, 0.065, orangeB, { mat: MAT.orange });
  // horizontal stabiliser
  b.box(-1.02, 0.2, 0, 0.14, 0.04, 0.54, white, { mat: MAT.paintClean });
  b.box(-1.02, 0.2, 0.24, 0.15, 0.05, 0.09, orange, { mat: MAT.orange });
  b.box(-1.02, 0.2, -0.24, 0.15, 0.05, 0.09, orange, { mat: MAT.orange });
  // tail rotor gearbox
  b.box(-1.24, 0.34, 0.08, 0.12, 0.12, 0.1, dark, { mat: MAT.steel });
  // skids
  for (const s of [-1, 1]) {
    b.box(0.06, -0.34, s * 0.25, 0.74, 0.045, 0.055, white, { mat: MAT.paintClean });
    b.box(0.42, -0.31, s * 0.25, 0.1, 0.05, 0.055, PAL.steelLight, { mat: MAT.steel, rz: 0.5 });
    b.box(-0.26, -0.31, s * 0.25, 0.08, 0.05, 0.055, PAL.steelLight, { mat: MAT.steel, rz: -0.5 });
    b.beam([0.22, -0.18, s * 0.19], [0.24, -0.33, s * 0.25], 0.045, dark, { mat: MAT.steel });
    b.beam([-0.16, -0.18, s * 0.19], [-0.18, -0.33, s * 0.25], 0.045, dark, { mat: MAT.steel });
  }
  // rescue winch arm on starboard (+Z)
  b.box(0.12, 0.12, 0.25, 0.18, 0.13, 0.14, PAL.yellow, { mat: MAT.paint });
  b.beam([0.12, 0.15, 0.28], [0.12, 0.08, 0.41], 0.06, PAL.yellowBright, { mat: MAT.paint });
  b.box(0.12, 0.055, 0.41, 0.1, 0.09, 0.07, dark, { mat: MAT.steel });
  b.box(0.04, 0.12, 0.33, 0.06, 0.06, 0.06, PAL.beaconAmber, { mat: MAT.emissive });
  // searchlight
  b.box(0.52, -0.24, 0, 0.17, 0.13, 0.17, dark, { mat: MAT.steel });
  b.box(0.6, -0.275, 0, 0.11, 0.035, 0.11, PAL.beaconWhite, { mat: MAT.emissive });
  // nav lights
  b.box(-1.02, 0.2, -0.285, 0.075, 0.075, 0.075, PAL.beaconRed, { mat: MAT.emissive });
  b.box(-1.02, 0.2, 0.285, 0.075, 0.075, 0.075, PAL.beaconGreen, { mat: MAT.emissive });
  b.box(-1.29, 0.43, 0, 0.06, 0.075, 0.06, PAL.beaconWhite, { mat: MAT.emissive });
  b.box(0, -0.26, 0, 0.08, 0.045, 0.08, PAL.beaconRed, { mat: MAT.emissive });
  b.box(0.06, 0.37, 0, 0.06, 0.055, 0.06, PAL.beaconRed, { mat: MAT.emissive });
  WORLD.heliLights.push(
    { pos: [-1.02, 0.2, -0.285], size: 0.45, color: [1.0, 0.2, 0.1], kind: 'navRed' },
    { pos: [-1.02, 0.2, 0.285], size: 0.45, color: [0.2, 1.0, 0.45], kind: 'navGreen' },
    { pos: [-1.3, 0.44, 0], size: 0.62, color: [1.0, 0.96, 0.85], kind: 'strobe' },
    { pos: [0, -0.28, 0], size: 0.55, color: [1.0, 0.2, 0.1], kind: 'strobeRed' },
    { pos: [0.6, -0.29, 0], size: 0.7, color: [1.0, 0.95, 0.82], kind: 'search' },
  );
  // main rotor (4 blades)
  const r = WORLD.heliRotor;
  r.box(0, 0, 0, 0.2, 0.09, 0.2, dark, { mat: MAT.steel });
  r.box(0, 0.05, 0, 0.08, 0.08, 0.08, PAL.steelLight, { mat: MAT.steel });
  for (const [axis, sign] of [['x', 1], ['x', -1], ['z', 1], ['z', -1]]) {
    const bx = axis === 'x' ? sign * 0.52 : 0, bz = axis === 'z' ? sign * 0.52 : 0;
    const sx = axis === 'x' ? 0.84 : 0.105, sz = axis === 'z' ? 0.84 : 0.105;
    r.box(bx, 0.01, bz, sx, 0.026, sz, col('#2d343b'), { mat: MAT.paint });
    const tx = axis === 'x' ? sign * 0.9 : 0, tz = axis === 'z' ? sign * 0.9 : 0;
    r.box(tx, 0.012, tz, axis === 'x' ? 0.14 : 0.11, 0.03, axis === 'z' ? 0.14 : 0.11, PAL.yellowBright, { mat: MAT.paint });
  }
  // tail rotor (3 blades)
  const tr = WORLD.heliTail;
  tr.box(0, 0, 0, 0.08, 0.08, 0.06, dark, { mat: MAT.steel });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU;
    tr.box(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0, 0.26, 0.06, 0.03, k === 0 ? PAL.yellowBright : col('#30373e'), { mat: MAT.paint, rz: a });
  }
}

// --- Underwater inspection ROV ----------------------------------------------
function buildROV() {
  const b = WORLD.rovBatch;
  b.box(0, 0, 0, 0.52, 0.3, 0.38, PAL.yellow, { mat: MAT.paint });
  b.box(0, 0.2, 0, 0.42, 0.14, 0.32, PAL.yellowBright, { mat: MAT.paint });
  b.box(0, -0.18, 0, 0.46, 0.07, 0.34, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(0.27, 0.02, 0, 0.06, 0.18, 0.25, PAL.glassDark, { mat: MAT.glassDark });
  b.box(0.305, 0.03, 0, 0.025, 0.12, 0.17, PAL.cyan, { mat: MAT.window });
  b.box(0.05, 0.02, 0.193, 0.34, 0.07, 0.025, PAL.orange, { mat: MAT.paint });
  b.box(0.05, 0.02, -0.193, 0.34, 0.07, 0.025, PAL.orange, { mat: MAT.paint });
  b.box(-0.2, 0.06, 0, 0.1, 0.2, 0.3, PAL.steelDark, { mat: MAT.steelWorn });
  for (const s of [-1, 1]) {
    b.box(-0.05, 0.02, s * 0.26, 0.3, 0.16, 0.13, PAL.steelDark, { mat: MAT.steelWorn });
    b.box(0.11, 0.02, s * 0.26, 0.05, 0.13, 0.14, PAL.yellowDark, { mat: MAT.paint });
    b.box(0.3, -0.03, s * 0.11, 0.06, 0.07, 0.09, PAL.beaconWhite, { mat: MAT.emissive });
    b.box(0.27, -0.09, s * 0.14, 0.26, 0.045, 0.045, PAL.steelLight, { mat: MAT.steel, rz: -0.55 });
    b.box(0.41, -0.18, s * 0.14, 0.11, 0.05, 0.045, PAL.orangeBright, { mat: MAT.paint, rz: 0.4 });
    b.box(-0.1, -0.26, s * 0.16, 0.42, 0.045, 0.05, PAL.steelDark, { mat: MAT.steel });
    b.box(-0.16, -0.2, s * 0.16, 0.05, 0.14, 0.05, PAL.steelDark, { mat: MAT.steel });
    b.box(0.08, -0.2, s * 0.16, 0.05, 0.14, 0.05, PAL.steelDark, { mat: MAT.steel });
    b.box(-0.28, 0.06, s * 0.09, 0.07, 0.07, 0.07, PAL.beaconGreen, { mat: MAT.emissive });
  }
  b.box(0.05, 0.3, 0, 0.16, 0.07, 0.14, PAL.orange, { mat: MAT.paint });
  b.box(-0.18, 0.26, 0.08, 0.06, 0.1, 0.06, PAL.steelDark, { mat: MAT.steel });
  WORLD.rovLights.push({ pos: [0.33, 0.05, 0.11], size: 0.55, color: [0.55, 0.95, 1.0] }, { pos: [0.33, 0.05, -0.11], size: 0.55, color: [0.55, 0.95, 1.0] });
  const p = WORLD.rovProp;
  p.box(0, 0, 0, 0.06, 0.06, 0.06, PAL.steelLight, { mat: MAT.steel });
  p.box(0, 0.11, 0, 0.03, 0.18, 0.055, PAL.steelLight, { mat: MAT.steel, ry: 0.4 });
  p.box(0, -0.11, 0, 0.03, 0.18, 0.055, PAL.steelLight, { mat: MAT.steel, ry: 0.4 });
  p.box(0, 0, 0.11, 0.03, 0.055, 0.18, PAL.steelLight, { mat: MAT.steel, ry: 0.4 });
  p.box(0, 0, -0.11, 0.03, 0.055, 0.18, PAL.steelLight, { mat: MAT.steel, ry: 0.4 });
}

// --- Navigation buoy --------------------------------------------------------
function buildBuoy() {
  const b = WORLD.buoyBatch;
  const layers = [
    [-0.26, 0.2, 0.56, 0.46, PAL.redDark], [-0.16, 0.22, 0.7, 0.58, PAL.red], [-0.05, 0.24, 0.78, 0.66, PAL.red],
    [0.08, 0.2, 0.76, 0.64, PAL.orange], [0.2, 0.15, 0.68, 0.58, PAL.white], [0.3, 0.1, 0.58, 0.5, PAL.steelDark],
  ];
  for (const [y, h, a, c, cc] of layers) {
    b.box(0, y, 0, a, h, c, cc, { mat: MAT.paint });
    b.box(0, y, 0, c, h, a, cc, { mat: MAT.paint });
  }
  // tower cage
  const baseY = 0.36, topY = 0.96;
  const cornerB = [[-0.22, -0.22], [0.22, -0.22], [0.22, 0.22], [-0.22, 0.22]];
  const cornerT = [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]];
  for (let i = 0; i < 4; i++) {
    const p0 = [cornerB[i][0], baseY, cornerB[i][1]], p1 = [cornerT[i][0], topY, cornerT[i][1]];
    b.beam(p0, p1, 0.055, PAL.yellow, { mat: MAT.paint });
    const n = (i + 1) % 4, p2 = [cornerT[n][0], topY, cornerT[n][1]];
    b.beam(p1, p2, 0.045, PAL.yellow, { mat: MAT.paint });
    const mid0 = [lerp(p0[0], p1[0], 0.5), lerp(baseY, topY, 0.5), lerp(p0[2], p1[2], 0.5)];
    const midN = [lerp(cornerB[n][0], cornerT[n][0], 0.5), lerp(baseY, topY, 0.5), lerp(cornerB[n][1], cornerT[n][1], 0.5)];
    b.beam(mid0, midN, 0.038, PAL.yellowBright, { mat: MAT.paint });
    b.beam(mid0, p2, 0.032, PAL.orange, { mat: MAT.paint });
  }
  b.box(0, topY + 0.04, 0, 0.28, 0.06, 0.28, PAL.steelDark, { mat: MAT.steelWorn });
  b.box(0, topY + 0.15, 0, 0.12, 0.18, 0.12, PAL.steelDark, { mat: MAT.steel });
  b.box(0, topY + 0.28, 0, 0.13, 0.13, 0.13, PAL.beaconRed, { mat: MAT.emissive });
  b.box(0, topY + 0.37, 0, 0.18, 0.035, 0.18, PAL.redDark, { mat: MAT.paint });
  // solar panel + reflector
  b.box(-0.18, topY + 0.18, 0.02, 0.24, 0.03, 0.2, PAL.navyDeep, { mat: MAT.glassDark, rz: 0.3 });
  b.box(0.17, topY + 0.14, -0.02, 0.04, 0.3, 0.3, PAL.orange, { mat: MAT.paint, ry: 0.3 });
  // "3" numeral plate
  b.box(0, 0.02, 0.36, 0.2, 0.2, 0.03, PAL.redDark, { mat: MAT.paint });
  addVoxelText(b, '3', -0.032, -0.02, 0.378, '+z', 0.032, PAL.white, MAT.paintClean, 0.025);
  // hanging ladder + counterweight
  b.box(0.3, -0.1, 0.1, 0.04, 0.3, 0.04, PAL.steelDark, { mat: MAT.steel });
  for (let i = 0; i < 3; i++) b.box(0.33, -0.1 + i * 0.08, 0.1, 0.07, 0.025, 0.12, PAL.steelLight, { mat: MAT.steel });
  WORLD.buoyLightLocal = [0, topY + 0.28, 0];
}

// --- Reef life definitions --------------------------------------------------
const JELLIES = [
  { x: -6.8, y: -2.0, z: 2.15, color: col('#4fe3e0'), core: col('#d6fffb'), phase: 0.3, drift: 0.18 },
  { x: -3.6, y: -1.35, z: -2.35, color: col('#ff69cf'), core: col('#ffd6f4'), phase: 1.4, drift: 0.22 },
  { x: 0.15, y: -1.25, z: 2.45, color: col('#a185ff'), core: col('#e9e0ff'), phase: 2.6, drift: 0.2 },
  { x: 2.35, y: -2.55, z: -1.75, color: col('#5de8e4'), core: col('#d8fffb'), phase: 3.7, drift: 0.16 },
  { x: 5.15, y: -1.75, z: 1.45, color: col('#ff8ad8'), core: col('#ffe0f4'), phase: 4.5, drift: 0.19 },
  { x: -1.95, y: -2.75, z: -1.6, color: col('#6e9bff'), core: col('#dbe6ff'), phase: 5.2, drift: 0.17 },
  { x: 4.05, y: -2.65, z: -0.55, color: col('#ffb057'), core: col('#fff0cf'), phase: 0.9, drift: 0.15 },
];
const FISH_SCHOOLS = [
  { cx: -2.2, cy: -2.2, cz: 1.65, rx: 1.5, rz: 0.52, n: 42, cycles: 2, dir: 1, colors: [col('#b7d9e4'), col('#8fd4df'), col('#e8d7a8'), col('#5fb9cf')] },
  { cx: 3.4, cy: -1.7, cz: -1.2, rx: 1.55, rz: 0.52, n: 42, cycles: 2, dir: -1, colors: [col('#ffd166'), col('#ffb347'), col('#f6e27a'), col('#ff9a5a')] },
  { cx: 0.7, cy: -2.95, cz: 0.0, rx: 2.0, rz: 0.72, n: 40, cycles: 1, dir: 1, colors: [col('#ff9b7a'), col('#ffc38f'), col('#f77f8f'), col('#ffe0b0')] },
];
