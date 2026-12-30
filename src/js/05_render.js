// ---------------------------------------------------------------------------
// WebGL2 renderer: shadow map, HDR scene target, bloom, particles and beams.
// ---------------------------------------------------------------------------
class ParticleBuffer {
  constructor(max) { this.max = max; this.data = new Float32Array(max * 13); this.count = 0; }
  begin() { this.count = 0; }
  push(x, y, z, sx, sy, cr, cg, cb, ca, rot, shape, seed, extra = 0) {
    if (this.count >= this.max) return;
    const o = this.count * 13, d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = sx; d[o + 4] = sy;
    d[o + 5] = cr; d[o + 6] = cg; d[o + 7] = cb; d[o + 8] = ca;
    d[o + 9] = rot; d[o + 10] = shape; d[o + 11] = seed; d[o + 12] = extra;
    this.count++;
  }
}
class BeamBuffer {
  constructor(max) { this.max = max; this.data = new Float32Array(max * 24); this.count = 0; }
  begin() { this.count = 0; }
  push(mat, color, opacity, seed) {
    if (this.count >= this.max) return;
    const o = this.count * 24, d = this.data;
    for (let i = 0; i < 16; i++) d[o + i] = mat[i];
    d[o + 16] = color[0]; d[o + 17] = color[1]; d[o + 18] = color[2]; d[o + 19] = color[3] === undefined ? 1 : color[3];
    d[o + 20] = opacity; d[o + 21] = seed; d[o + 22] = 0; d[o + 23] = 0;
    this.count++;
  }
}
const FX = { add: new ParticleBuffer(3800), alpha: new ParticleBuffer(3000), beams: new BeamBuffer(16) };

function initRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL 2 is not available on this device.');
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) < 700;
  const extCBF = gl.getExtension('EXT_color_buffer_float');
  const extCBHF = gl.getExtension('EXT_color_buffer_half_float');
  const hdr = !!(extCBF || extCBHF);
  const colorInternal = hdr ? gl.RGBA16F : gl.RGBA8;
  const colorType = hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

  const prog = {
    bg: makeProgram(gl, FS_VS, BG_FS),
    voxel: makeProgram(gl, VOXEL_VS, VOXEL_FS),
    shadow: makeProgram(gl, SHADOW_VS, SHADOW_FS),
    water: makeProgram(gl, WATER_VS, WATER_FS),
    glass: makeProgram(gl, GLASS_VS, GLASS_FS),
    prop: makeProgram(gl, PROP_VS, PROP_FS),
    basin: makeProgram(gl, BASIN_VS, BASIN_FS),
    beam: makeProgram(gl, BEAM_VS, BEAM_FS),
    part: makeProgram(gl, PART_VS, PART_FS),
    bright: makeProgram(gl, FS_VS, BRIGHT_FS),
    blur: makeProgram(gl, FS_VS, BLUR_FS),
    comp: makeProgram(gl, FS_VS, COMP_FS),
  };

  const I4 = m4Identity();
  const emptyVAO = gl.createVertexArray();
  const cube = buildBevelCube(0.07);
  const cubePosBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cubePosBuf); gl.bufferData(gl.ARRAY_BUFFER, cube.pos, gl.STATIC_DRAW);
  const cubeNrmBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cubeNrmBuf); gl.bufferData(gl.ARRAY_BUFFER, cube.nrm, gl.STATIC_DRAW);

  function makeVoxelVAO(batch) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, cubePosBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, cubeNrmBuf); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, batch.data, batch.dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    const stride = 24 * 4;
    for (let i = 0; i < 4; i++) { const loc = 2 + i; gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, stride, i * 16); gl.vertexAttribDivisor(loc, 1); }
    gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, stride, 16 * 4); gl.vertexAttribDivisor(6, 1);
    gl.enableVertexAttribArray(7); gl.vertexAttribPointer(7, 4, gl.FLOAT, false, stride, 20 * 4); gl.vertexAttribDivisor(7, 1);
    gl.bindVertexArray(null);
    batch.vao = vao; batch.vbo = vbo; batch.gpuCount = batch.count; batch.dirty = false;
  }
  function syncBatch(b) {
    if (!b.vao) { makeVoxelVAO(b); return; }
    if (b.dynamic && b.dirty) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.data, 0, b.count * 24);
      b.dirty = false;
    }
  }
  // create all batch buffers up-front
  const voxelBatches = [
    WORLD.staticBatch, WORLD.craneBoomBatch, WORLD.craneCableBatch, WORLD.craneWinchBatch, WORLD.platformRadarBatch,
    WORLD.shipBatch, WORLD.shipCraneMain, WORLD.shipCraneJib, WORLD.shipDyn, WORLD.shipRadar1, WORLD.shipRadar2, WORLD.shipProp,
    WORLD.heliBatch, WORLD.heliRotor, WORLD.heliTail, WORLD.heliDyn, WORLD.rovBatch, WORLD.rovProp, WORLD.rovTether,
    WORLD.buoyBatch, WORLD.dolphinBatch, WORLD.jellyBatch, WORLD.fishBatch,
  ];
  for (const b of voxelBatches) makeVoxelVAO(b);

  // water mesh
  const waterGeo = buildWaterGeometry(128, 42);
  const waterVAO = gl.createVertexArray(); gl.bindVertexArray(waterVAO);
  const wPos = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, wPos); gl.bufferData(gl.ARRAY_BUFFER, waterGeo.pos, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const wPar = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, wPar); gl.bufferData(gl.ARRAY_BUFFER, waterGeo.param, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
  const wIdx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, wIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, waterGeo.idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const waterCount = waterGeo.idx.length;

  // basin mesh
  const basinGeo = buildBasinGeometry();
  const basinVAO = gl.createVertexArray(); gl.bindVertexArray(basinVAO);
  const bPos = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bPos); gl.bufferData(gl.ARRAY_BUFFER, basinGeo.pos, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const bNrm = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bNrm); gl.bufferData(gl.ARRAY_BUFFER, basinGeo.nrm, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  // glass meshes
  const glassGeo = buildGlassGeometries();
  function makePNVAO(g) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, g.pos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const nb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferData(gl.ARRAY_BUFFER, g.nrm, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return { vao, count: g.count };
  }
  const glassOuter = makePNVAO(glassGeo.outer);
  const glassInner = makePNVAO(glassGeo.inner);

  // lathe props (cork, binding, brass)
  const propGeo = buildPropsGeometry();
  const propVAO = gl.createVertexArray(); gl.bindVertexArray(propVAO);
  const pBufs = [
    [0, 3, propGeo.pos], [1, 3, propGeo.nrm], [2, 4, propGeo.cols], [3, 4, propGeo.mats],
  ];
  for (const [loc, size, arr] of pBufs) {
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }
  gl.bindVertexArray(null);

  // beams
  const cone = buildCone(26);
  const beamVAO = gl.createVertexArray(); gl.bindVertexArray(beamVAO);
  const cPos = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cPos); gl.bufferData(gl.ARRAY_BUFFER, cone.pos, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const cNrm = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cNrm); gl.bufferData(gl.ARRAY_BUFFER, cone.nrm, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  const beamInst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, beamInst); gl.bufferData(gl.ARRAY_BUFFER, FX.beams.data.byteLength, gl.DYNAMIC_DRAW);
  {
    const stride = 24 * 4;
    for (let i = 0; i < 4; i++) { const loc = 2 + i; gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, stride, i * 16); gl.vertexAttribDivisor(loc, 1); }
    gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, stride, 16 * 4); gl.vertexAttribDivisor(6, 1);
    gl.enableVertexAttribArray(7); gl.vertexAttribPointer(7, 4, gl.FLOAT, false, stride, 20 * 4); gl.vertexAttribDivisor(7, 1);
  }
  gl.bindVertexArray(null);

  // particles
  const quadData = new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
  const partVAO = gl.createVertexArray(); gl.bindVertexArray(partVAO);
  const qBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qBuf); gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const partInst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, partInst); gl.bufferData(gl.ARRAY_BUFFER, FX.add.data.byteLength, gl.DYNAMIC_DRAW);
  {
    const stride = 13 * 4;
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 0); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 12); gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 20); gl.vertexAttribDivisor(3, 1);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, stride, 36); gl.vertexAttribDivisor(4, 1);
  }
  gl.bindVertexArray(null);

  // shadow map
  const shadowSize = isMobile ? 1024 : 2048;
  const shadowTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, shadowSize, shadowSize, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const shadowFBO = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) console.warn('Shadow framebuffer incomplete');
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const targets = { scene: null, bloomA: null, bloomB: null, w: 0, h: 0, bw: 0, bh: 0 };
  function makeColorTarget(w, h, withDepth) {
    const tex = createTexture(gl, w, h, colorInternal, gl.RGBA, colorType, gl.LINEAR);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let rb = null;
    if (withDepth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, rb, ok };
  }
  function freeTarget(t) { if (!t) return; gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex); if (t.rb) gl.deleteRenderbuffer(t.rb); }
  function resize(w, h) {
    w = Math.max(64, Math.floor(w)); h = Math.max(64, Math.floor(h));
    if (targets.w === w && targets.h === h) return;
    targets.w = w; targets.h = h;
    freeTarget(targets.scene); freeTarget(targets.bloomA); freeTarget(targets.bloomB);
    targets.scene = makeColorTarget(w, h, true);
    if (!targets.scene.ok) {
      // safe fallback to 8-bit targets
      freeTarget(targets.scene);
      const tex = createTexture(gl, w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
      const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      targets.scene = { fbo, tex, rb, ok: true };
    }
    targets.bw = Math.max(32, Math.floor(w / 2)); targets.bh = Math.max(32, Math.floor(h / 2));
    targets.bloomA = makeColorTarget(targets.bw, targets.bh, false);
    targets.bloomB = makeColorTarget(targets.bw, targets.bh, false);
  }

  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);
  gl.frontFace(gl.CCW);

  function bindTex(unit, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); }
  function drawBatch(b, model) {
    if (!b || b.count === 0) return;
    syncBatch(b);
    gl.bindVertexArray(b.vao);
    prog.voxel.uM4('uModel', model || I4);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, cube.count, b.count);
  }
  function drawBatchShadow(b, model) {
    if (!b || b.count === 0) return;
    syncBatch(b);
    gl.bindVertexArray(b.vao);
    prog.shadow.uM4('uModel', model || I4);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, cube.count, b.count);
  }
  function drawFullscreen() { gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  function setLights(p, S) {
    p.u1i('uNumLights', S.numLights);
    p.u4fv('uLightPos', S.lightPos);
    p.u4fv('uLightColor', S.lightColor);
  }

  function render(S, cam, fx) {
    if (!targets.scene) return;
    const w = targets.w, h = targets.h;
    const M = S.mats;
    // --- shadow pass ---
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO);
    gl.viewport(0, 0, shadowSize, shadowSize);
    gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.clearDepth(1.0); gl.clear(gl.DEPTH_BUFFER_BIT);
    prog.shadow.use();
    prog.shadow.uM4('uShadowVP', S.shadowVP); prog.shadow.u1f('uTime', S.simTime);
    drawBatchShadow(WORLD.staticBatch);
    drawBatchShadow(WORLD.craneBoomBatch, M.Mboom);
    drawBatchShadow(WORLD.craneCableBatch);
    drawBatchShadow(WORLD.craneWinchBatch, M.Mwinch);
    drawBatchShadow(WORLD.platformRadarBatch, M.MpRadar);
    drawBatchShadow(WORLD.shipBatch, M.Mship);
    drawBatchShadow(WORLD.shipCraneMain, M.MshipCraneMain);
    drawBatchShadow(WORLD.shipCraneJib, M.MshipCraneJib);
    drawBatchShadow(WORLD.shipDyn, M.Mship);
    drawBatchShadow(WORLD.shipRadar1, M.MshipRadar1);
    drawBatchShadow(WORLD.shipRadar2, M.MshipRadar2);
    drawBatchShadow(WORLD.heliBatch, M.Mheli);
    drawBatchShadow(WORLD.heliRotor, M.MheliRotor);
    drawBatchShadow(WORLD.heliTail, M.MheliTail);
    drawBatchShadow(WORLD.heliDyn, M.Mheli);
    drawBatchShadow(WORLD.rovBatch, M.Mrov);
    drawBatchShadow(WORLD.buoyBatch, M.Mbuoy);
    drawBatchShadow(WORLD.dolphinBatch);

    // --- scene target ---
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.scene.fbo);
    gl.viewport(0, 0, w, h);
    gl.depthMask(true); gl.clearColor(0.004, 0.01, 0.025, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    bindTex(0, shadowTex);

    // background
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    prog.bg.use();
    const uwCam = Math.min(1, Math.max(0, (0.12 - cam.eye[1]) / 0.28));
    prog.bg.u1f('uTime', S.simTime).u1f('uLoop', S.loopT).u1f('uNight', S.env.night).u1f('uStorm', S.env.storm)
      .u1f('uFlash', S.lightning.flash).u1f('uBoltSeed', S.lightning.seed).u1f('uAspect', cam.aspect).u1f('uUnderwater', uwCam);
    drawFullscreen();

    // glass inner (far wall) before the opaque world
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    prog.glass.use();
    prog.glass.uM4('uViewProj', cam.viewProj).u3fv('uCamPos', cam.eye).u3fv('uSunDir', S.sunDir).u3fv('uSunColor', S.sunColor)
      .u3fv('uSkyTop', S.skyTop).u3fv('uSkyHorizon', S.skyHorizon).u3fv('uTint', S.glassTint)
      .u1f('uNight', S.env.night).u1f('uFlash', S.lightning.flash).u1f('uInnerPass', 1).u1f('uEmissive', S.emissive).u1f('uTime', S.simTime).u1f('uStorm', S.env.storm);
    gl.bindVertexArray(glassInner.vao); gl.drawArrays(gl.TRIANGLES, 0, glassInner.count);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);

    // opaque voxels
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    const vp = prog.voxel.use();
    vp.uM4('uViewProj', cam.viewProj).u3fv('uCamPos', cam.eye).u3fv('uSunDir', S.sunDir).u3fv('uSunColor', S.sunColor)
      .u3fv('uSkyColor', S.skyColor).u3fv('uGroundColor', S.groundColor).u3fv('uUnderTint', S.underTint)
      .u1f('uTime', S.simTime).u1f('uFlash', S.lightning.flash).u1f('uWaterLevel', 0).u1f('uUnderLight', S.underLight)
      .u1f('uEmissive', S.emissive).u1f('uNight', S.env.night)
      .uM4('uShadowVP', S.shadowVP).u2f('uShadowTexel', 1 / shadowSize, 1 / shadowSize).u1i('uShadowMap', 0);
    setLights(vp, S);
    drawBatch(WORLD.staticBatch);
    drawBatch(WORLD.craneBoomBatch, M.Mboom);
    drawBatch(WORLD.craneCableBatch);
    drawBatch(WORLD.craneWinchBatch, M.Mwinch);
    drawBatch(WORLD.platformRadarBatch, M.MpRadar);
    drawBatch(WORLD.shipBatch, M.Mship);
    drawBatch(WORLD.shipCraneMain, M.MshipCraneMain);
    drawBatch(WORLD.shipCraneJib, M.MshipCraneJib);
    drawBatch(WORLD.shipDyn, M.Mship);
    drawBatch(WORLD.shipRadar1, M.MshipRadar1);
    drawBatch(WORLD.shipRadar2, M.MshipRadar2);
    drawBatch(WORLD.shipProp, M.MshipProp);
    drawBatch(WORLD.heliBatch, M.Mheli);
    drawBatch(WORLD.heliRotor, M.MheliRotor);
    drawBatch(WORLD.heliTail, M.MheliTail);
    drawBatch(WORLD.heliDyn, M.Mheli);
    drawBatch(WORLD.rovBatch, M.Mrov);
    drawBatch(WORLD.rovProp, M.MrovProp);
    drawBatch(WORLD.rovTether);
    drawBatch(WORLD.buoyBatch, M.Mbuoy);
    drawBatch(WORLD.dolphinBatch);
    drawBatch(WORLD.jellyBatch);
    drawBatch(WORLD.fishBatch);

    // sand basin
    gl.disable(gl.CULL_FACE);
    const bp = prog.basin.use();
    bp.uM4('uViewProj', cam.viewProj).u3fv('uCamPos', cam.eye).u3fv('uSunDir', S.sunDir).u3fv('uSunColor', S.sunColor)
      .u3fv('uSkyColor', S.skyColor).u3fv('uGroundColor', S.groundColor).u3fv('uBasinDeep', S.basinDeep).u3fv('uBasinSand', S.basinSand)
      .u3fv('uUnderTint', S.underTint).u1f('uTime', S.simTime).u1f('uFlash', S.lightning.flash).u1f('uUnderLight', S.underLight).u1f('uWaterLevel', 0);
    setLights(bp, S);
    gl.bindVertexArray(basinVAO); gl.drawArrays(gl.TRIANGLES, 0, basinGeo.count);

    // cork, orange binding, brass rings
    const pp = prog.prop.use();
    pp.uM4('uViewProj', cam.viewProj).u3fv('uCamPos', cam.eye).u3fv('uSunDir', S.sunDir).u3fv('uSunColor', S.sunColor)
      .u3fv('uSkyColor', S.skyColor).u3fv('uGroundColor', S.groundColor).u1f('uTime', S.simTime).u1f('uFlash', S.lightning.flash).u1f('uNight', S.env.night);
    setLights(pp, S);
    gl.bindVertexArray(propVAO); gl.drawArrays(gl.TRIANGLES, 0, propGeo.count);

    // water surface
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    const wp = prog.water.use();
    wp.uM4('uViewProj', cam.viewProj).u3fv('uCamPos', cam.eye).u3fv('uSunDir', S.sunDir).u3fv('uSunColor', S.sunColor)
      .u3fv('uSkyTop', S.skyTop).u3fv('uSkyHorizon', S.skyHorizon).u3fv('uDeepColor', S.waterDeep).u3fv('uShallowColor', S.waterShallow)
      .u3fv('uFoamColor', S.foamColor).u3fv('uFoamTint', S.foamTint)
      .u3fv('uShipPos', S.ship.pos).u3fv('uShipDir', S.ship.dir)
      .u1f('uTime', S.simTime).u1f('uWaveAmp', S.waveAmp).u1f('uStorm', S.env.storm).u1f('uNight', S.env.night).u1f('uSwell', S.env.swell)
      .u1f('uUnderLight', S.underLight).u1f('uFlash', S.lightning.flash).u1f('uShipSpeed', S.ship.speed).u1f('uWaterLevel', 0)
      .u4fv('uWake', S.wake).u4fv('uRipples', S.ripples);
    setLights(wp, S);
    gl.bindVertexArray(waterVAO); gl.drawElements(gl.TRIANGLES, waterCount, gl.UNSIGNED_INT, 0);

    // volumetric light cones (additive)
    gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    if (fx.beams.count > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, beamInst);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, fx.beams.data, 0, fx.beams.count * 24);
      const bp2 = prog.beam.use();
      bp2.uM4('uViewProj', cam.viewProj).u3fv('uCamPos', cam.eye).u1f('uTime', S.simTime);
      gl.bindVertexArray(beamVAO); gl.drawArraysInstanced(gl.TRIANGLES, 0, cone.count, fx.beams.count);
    }

    // particles: alpha first, then additive
    gl.depthMask(false); gl.disable(gl.CULL_FACE);
    const part = prog.part.use();
    part.uM4('uViewProj', cam.viewProj).u3fv('uCamRight', cam.right).u3fv('uCamUp', cam.up);
    gl.bindVertexArray(partVAO);
    if (fx.alpha.count > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindBuffer(gl.ARRAY_BUFFER, partInst);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, fx.alpha.data, 0, fx.alpha.count * 13);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, fx.alpha.count);
    }
    if (fx.add.count > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.bindBuffer(gl.ARRAY_BUFFER, partInst);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, fx.add.data, 0, fx.add.count * 13);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, fx.add.count);
    }

    // glass outer shell
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    const gp = prog.glass.use();
    gp.uM4('uViewProj', cam.viewProj).u3fv('uCamPos', cam.eye).u3fv('uSunDir', S.sunDir).u3fv('uSunColor', S.sunColor)
      .u3fv('uSkyTop', S.skyTop).u3fv('uSkyHorizon', S.skyHorizon).u3fv('uTint', S.glassTint)
      .u1f('uNight', S.env.night).u1f('uFlash', S.lightning.flash).u1f('uInnerPass', 0).u1f('uEmissive', S.emissive).u1f('uTime', S.simTime).u1f('uStorm', S.env.storm);
    gl.bindVertexArray(glassOuter.vao); gl.drawArrays(gl.TRIANGLES, 0, glassOuter.count);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.CULL_FACE);

    // --- bloom ---
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.bloomA.fbo); gl.viewport(0, 0, targets.bw, targets.bh);
    bindTex(0, targets.scene.tex);
    prog.bright.use().u1i('uScene', 0).u1f('uThreshold', hdr ? 0.92 : 0.68).u1f('uIntensity', 1.0);
    drawFullscreen();
    for (let pass = 0; pass < 2; pass++) {
      const spread = pass === 0 ? 1.0 : 2.15;
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.bloomB.fbo);
      bindTex(0, targets.bloomA.tex);
      prog.blur.use().u1i('uTex', 0).u2f('uDir', spread / targets.bw, 0);
      drawFullscreen();
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.bloomA.fbo);
      bindTex(0, targets.bloomB.tex);
      prog.blur.use().u1i('uTex', 0).u2f('uDir', 0, spread / targets.bh);
      drawFullscreen();
    }

    // --- composite to canvas ---
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    bindTex(0, targets.scene.tex); bindTex(1, targets.bloomA.tex);
    prog.comp.use().u1i('uScene', 0).u1i('uBloom', 1)
      .u1f('uBloomStrength', S.bloomStrength).u1f('uExposure', S.exposure).u1f('uTime', S.realTime)
      .u1f('uFlash', S.lightning.flash).u1f('uVignette', 1.0).u2f('uRes', w, h);
    drawFullscreen();
    gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
  }

  return { gl, canvas, prog, resize, render, targets, shadowSize, hdr, isMobile, waterCount };
}
