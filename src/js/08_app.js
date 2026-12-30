// ---------------------------------------------------------------------------
// Camera, input, interface wiring, adaptive quality and the main render loop.
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const audio = new AudioEngine();
S.audio = audio;

const canvas = $('gl');
const view = {
  mode: 'cinematic',
  uYaw: 0, uPitch: 0, zoom: 1,
  free: { yaw: 0.1, pitch: 0.155, dist: 26, target: [0.9, 0.1, 0] },
  cur: { yaw: 0.1, pitch: 0.155, dist: 26, target: [0.9, 0.1, 0] },
  snap: true,
  reduced: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
};
const cam = {
  eye: [0, 3, 24], target: [0.9, 0.15, 0], fov: 36 * PI / 180, aspect: 1.6, near: 0.1, far: 160,
  view: m4(), proj: m4(), viewProj: m4(), right: [1, 0, 0], up: [0, 1, 0],
};
let renderer = null;
let cssW = 1, cssH = 1;
let renderScale = 1.0;
let scrubbing = false;
let firstFrame = true;
let fwBtnPulse = 0;
let hintTimer = 0, hintInteracted = false;
let lastPlayState = null, lastSpeedState = null, lastStatus = '', lastEnv = '', lastCraneBtn = null, lastHoistBtn = null;
let toastTimer = 0;
let audioEnvClock = 0;

function showToast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('is-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-show'), 2500);
}
function fmtTime(t) {
  const s = Math.max(0, t), m = Math.floor(s / 60), sec = Math.floor(s % 60), tenth = Math.floor((s * 10) % 10);
  return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0') + '.' + tenth;
}
function fitCinematicDist() {
  const half = cam.fov / 2;
  const fitW = 13.5 / (Math.tan(half) * Math.max(0.25, cam.aspect)) * 1.02;
  return Math.max(25.4, fitW);
}
function updateCamera(dt) {
  cam.aspect = cssW / Math.max(1, cssH);
  cam.fov = (cam.aspect < 0.85 ? 44 : 36) * PI / 180;
  const narrow = clamp(0.96 / cam.aspect, 1, 1.95);
  let target = [0.9, 0.1, 0], yaw = 0.1, pitch = 0.155, dist = fitCinematicDist();
  const lt = S.loopT, rm = view.reduced;
  if (view.mode === 'cinematic') {
    if (!rm) {
      yaw += Math.sin(TAU * lt) * 0.34;
      pitch += Math.sin(TAU * lt * 2 + 0.5) * 0.02;
      target = [0.9, 0.1 + Math.sin(TAU * lt) * 0.05, 0];
    }
  } else if (view.mode === 'platform') {
    target = [-5.15, 1.72, 0.18]; yaw = 0.36; pitch = 0.15; dist = 10.8 * narrow;
  } else if (view.mode === 'ship') {
    target = [S.ship.pos[0], S.ship.pos[1] + 0.68, S.ship.pos[2]]; yaw = 0.3 + Math.sin(TAU * lt) * 0.1; pitch = 0.19; dist = 6.5 * narrow;
  } else if (view.mode === 'heli') {
    target = [S.heli.pos[0], S.heli.pos[1] + 0.05, S.heli.pos[2]]; yaw = 0.96 + Math.sin(TAU * lt) * 0.08; pitch = 0.36; dist = 9.0 * narrow;
  } else if (view.mode === 'dolphin') {
    const d = S.dolphin.pos;
    target = [d[0], d[1] + 0.06, d[2]]; yaw = -0.5; pitch = 0.14; dist = 7.6 * narrow;
  } else if (view.mode === 'free') {
    target = view.free.target.slice();
    yaw = view.free.yaw; pitch = clamp(view.free.pitch, -0.28, 1.12); dist = clamp(view.free.dist, 5.5, 48);
  }
  if (view.mode !== 'free') {
    yaw += view.uYaw;
    pitch = clamp(pitch + view.uPitch, -0.28, 1.12);
    dist = clamp(dist * view.zoom, view.mode === 'cinematic' ? 11.5 : 3.2, view.mode === 'cinematic' ? 92 : 26);
  }
  if (view.snap) {
    view.cur.target = target.slice(); view.cur.yaw = yaw; view.cur.pitch = pitch; view.cur.dist = dist; view.snap = false;
  } else {
    const follow = view.mode === 'free' ? 14 : (view.mode === 'dolphin' || view.mode === 'heli' || view.mode === 'ship' ? 7.5 : 5.2);
    const kT = 1 - Math.exp(-follow * dt);
    const kR = 1 - Math.exp(-(view.mode === 'free' ? 20 : 4.4) * dt);
    view.cur.target = mix3(view.cur.target, target, kT);
    view.cur.yaw += shortAngle(view.cur.yaw, yaw) * kR;
    view.cur.pitch += (pitch - view.cur.pitch) * kR;
    view.cur.dist += (dist - view.cur.dist) * (1 - Math.exp(-(view.mode === 'free' ? 18 : 4.2) * dt));
  }
  const cp = Math.cos(view.cur.pitch), sp = Math.sin(view.cur.pitch);
  let ex = view.cur.target[0] + view.cur.dist * cp * Math.sin(view.cur.yaw);
  let ey = view.cur.target[1] + view.cur.dist * sp;
  let ez = view.cur.target[2] + view.cur.dist * cp * Math.cos(view.cur.yaw);
  const sh = S.shake * 0.16;
  if (sh > 0.001) {
    ex += Math.sin(S.realTime * 47.0) * sh; ey += Math.sin(S.realTime * 53.0 + 1.3) * sh; ez += Math.cos(S.realTime * 41.0) * sh;
  }
  cam.eye = [ex, ey, ez]; cam.target = view.cur.target.slice();
  cam.view = m4LookAt(cam.eye, cam.target, [0, 1, 0]);
  cam.proj = m4Perspective(cam.fov, cam.aspect, cam.near, cam.far);
  cam.viewProj = m4Mul(cam.proj, cam.view);
  cam.right = [cam.view[0], cam.view[4], cam.view[8]];
  cam.up = [cam.view[1], cam.view[5], cam.view[9]];
}
function setCameraMode(mode) {
  view.mode = mode; view.uYaw = 0; view.uPitch = 0; view.zoom = 1;
  document.querySelectorAll('.cam-btn').forEach(b => {
    const on = b.dataset.cam === mode;
    b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  dimHint();
}
function resetCamera() { setCameraMode('cinematic'); view.snap = false; }

// --- simulation scrubbing ----------------------------------------------------
function setSimTime(t, snapCrane = true) {
  S.simTime = clamp(t, 0, LOOP); S.loopT = mod(S.simTime, LOOP) / LOOP;
  computeShip(0);
  if (snapCrane) {
    const sx = S.ship.pos[0], trig = 2.15 + S.env.storm * 0.55, rel = 3.05 + S.env.storm * 0.4;
    if (S.craneHold) { if (sx > rel) S.craneHold = false; } else if (sx < trig) S.craneHold = true;
    S.craneBlend = S.craneHold ? 1 : 0;
  }
  S.wakeTrail = [];
  for (let i = 0; i < 11; i++) {
    const age = 0.25 + i * 0.28, lt = S.loopT - age / LOOP, q = shipAtLoopT(lt), len = Math.hypot(q.dx, q.dz) || 1;
    S.wakeTrail.push({ x: q.x - (q.dx / len) * 0.65, z: q.z - (q.dz / len) * 0.65, age, strength: 0.9 - i * 0.045 });
  }
  S.dolphinPrevY = dolphinPosAt(mod(S.simTime + S.dolphinOffset, DOLPHIN_CYCLE) / DOLPHIN_CYCLE)[1];
  computeCrane(0); computeHeli(0); computeROV(0); computeBuoy(); computeDolphin(0); computeJellies(); computeFish(); computeWakeRipples(0);
}

// --- water raycasting + splashes --------------------------------------------
function raycastWater(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const nx = ((clientX - rect.left) / rect.width) * 2 - 1, ny = 1 - ((clientY - rect.top) / rect.height) * 2;
  const inv = m4Invert(cam.viewProj);
  const un = (z) => {
    const x = inv[0] * nx + inv[4] * ny + inv[8] * z + inv[12], y = inv[1] * nx + inv[5] * ny + inv[9] * z + inv[13];
    const zz = inv[2] * nx + inv[6] * ny + inv[10] * z + inv[14], w = inv[3] * nx + inv[7] * ny + inv[11] * z + inv[15];
    return [x / w, y / w, zz / w];
  };
  const p0 = un(-1), p1 = un(1), d = v3.norm(v3.sub(p1, p0));
  if (Math.abs(d[1]) < 1e-4) return null;
  const t = -p0[1] / d[1];
  if (t < 0.5 || t > 120) return null;
  const x = p0[0] + d[0] * t, z = p0[2] + d[2] * t;
  if (x < BOTTLE.waterXMin + 0.15 || x > BOTTLE.waterXMax - 0.15) return null;
  const R = BOTTLE.innerRAt(x) * 0.965;
  if (Math.abs(z) > R) return null;
  return { x, z, y: waveAt(x, z) };
}
function splashAt(x, z, strength = 0.95) {
  triggerSplash(x, z, strength, 'click');
  if (!S.playing) setPlaying(true);
  dimHint();
}

// --- pointer / touch orbit controls -----------------------------------------
const pointers = new Map();
let dragInfo = null, pinchInfo = null, lastHoverCheck = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
  canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    dragInfo = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: 0, t: performance.now() };
    canvas.classList.add('is-dragging');
  } else if (pointers.size === 2) {
    const pts = [...pointers.values()];
    pinchInfo = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1 };
    if (dragInfo) dragInfo.moved = 999;
  }
  dimHint();
});
window.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) {
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinchInfo) {
      const pts = [...pointers.values()];
      const nd = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const ratio = pinchInfo.dist / nd;
      pinchInfo.dist = nd;
      if (view.mode === 'free') view.free.dist = clamp(view.free.dist * ratio, 6, 46);
      else view.zoom = clamp(view.zoom * ratio, 0.45, 1.9);
      return;
    }
    if (dragInfo && dragInfo.id === e.pointerId) {
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      dragInfo.moved += Math.abs(dx) + Math.abs(dy);
      if (dragInfo.moved > 4) {
        if (view.mode === 'cinematic') {
          view.mode = 'free';
          view.free = { yaw: view.cur.yaw, pitch: view.cur.pitch, dist: view.cur.dist, target: [0.9, 0.1, 0] };
          document.querySelectorAll('.cam-btn').forEach(b => { b.classList.remove('is-active'); b.setAttribute('aria-pressed', 'false'); });
        }
        if (view.mode === 'free') {
          view.free.yaw -= dx * 0.0055;
          view.free.pitch = clamp(view.free.pitch + dy * 0.0045, -0.28, 1.12);
        } else {
          view.uYaw -= dx * 0.0055;
          view.uPitch = clamp(view.uPitch + dy * 0.0045, -0.55, 0.95);
        }
      }
    }
    return;
  }
  if (e.pointerType === 'mouse' && e.target === canvas) {
    const now = performance.now();
    if (now - lastHoverCheck > 40) {
      lastHoverCheck = now;
      const hit = raycastWater(e.clientX, e.clientY);
      canvas.classList.toggle('is-water', !!hit);
    }
  }
});
function endPointer(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchInfo = null;
  if (dragInfo && dragInfo.id === e.pointerId) {
    const wasTap = dragInfo.moved < 7 && performance.now() - dragInfo.t < 550;
    canvas.classList.remove('is-dragging');
    if (wasTap && e.type === 'pointerup') {
      const hit = raycastWater(e.clientX, e.clientY);
      if (hit) splashAt(hit.x, hit.z, 0.95);
    }
    dragInfo = null;
  }
  if (pointers.size === 1) {
    const [id, p] = [...pointers.entries()][0];
    dragInfo = { id, x: p.x, y: p.y, sx: p.x, sy: p.y, moved: 999, t: performance.now() };
  }
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const k = Math.exp((e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY) * 0.001);
  if (view.mode === 'free') view.free.dist = clamp(view.free.dist * k, 6, 46);
  else view.zoom = clamp(view.zoom * k, 0.45, 1.9);
  dimHint();
}, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
function dimHint() {
  if (hintInteracted) return;
  hintInteracted = true;
  $('hint').classList.add('is-dim');
}

// --- interface actions -------------------------------------------------------
function setPlaying(p) {
  S.playing = p;
  const use = $('playIcon'), btn = $('btnPlay');
  use.setAttribute('href', p ? '#i-pause' : '#i-play');
  btn.setAttribute('aria-label', p ? 'Pause' : 'Play'); btn.setAttribute('data-tip', p ? 'Pause' : 'Play');
  lastPlayState = p;
}
function togglePlay() { setPlaying(!S.playing); if (S.playing) dimHint(); }
const SPEEDS = [0.5, 1, 1.5, 2];
function cycleSpeed() {
  const i = SPEEDS.indexOf(S.speed);
  S.speed = SPEEDS[(i + 1) % SPEEDS.length];
  $('btnSpeed').textContent = (S.speed === 0.5 ? '0.5' : String(S.speed)) + '×';
  $('btnSpeed').setAttribute('aria-label', 'Animation speed, ' + S.speed + ' times');
  showToast('Animation speed ' + (S.speed === 0.5 ? '0.5' : S.speed) + '×');
  lastSpeedState = S.speed;
}
function replay() {
  addPool.clear(); alphaPool.clear();
  S.fireworks.queue.length = 0; S.fireworks.rockets.length = 0; S.fireworks.flash = null;
  resetSim(); setPlaying(true); setSimTime(0);
  showToast('Replay from 00:00');
}
function ensurePlaying() { if (!S.playing) setPlaying(true); }
function triggerDolphin(force) {
  const p = S.dolphinP;
  if (!force && S.dolphin.y > -0.05 && p > 0.57 && p < 0.9) { S.dolphinQueued = 1.7; showToast('Dolphin circling for another breach'); return; }
  S.dolphinOffset = mod(DOLPHIN_CYCLE * 0.60 - S.simTime, DOLPHIN_CYCLE);
  S.dolphinPrevY = -10;
  computeDolphin(0);
  S.dolphinPrevY = S.dolphin.pos[1];
}
function syncEventButtons() {
  const env = S.env;
  const states = {
    storm: env.stormTarget > 0.5, swell: env.swellTarget > 0.5, flare: env.flareTarget > 0.5,
    daynight: env.nightTarget > 0.5, hoist: env.hoistTimer > 0,
  };
  document.querySelectorAll('.event-btn').forEach(btn => {
    const act = btn.dataset.action;
    if (act === 'fireworks' || act === 'dolphin' || act === 'clear') return;
    const on = !!states[act];
    if (btn.classList.contains('is-active') !== on) btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const fw = document.querySelector('.event-btn[data-action="fireworks"]');
  if (fw) {
    const on = fwBtnPulse > 0;
    if (fw.classList.contains('is-active') !== on) fw.classList.toggle('is-active', on);
    fw.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}
function handleEvent(act) {
  const env = S.env;
  if (act === 'storm') {
    env.stormTarget = env.stormTarget > 0.5 ? 0 : 1;
    if (env.stormTarget) { ensurePlaying(); S.lightning.nextAt = 1.3; showToast('Storm front rolling in'); }
    else showToast('Storm clearing');
  } else if (act === 'hoist') {
    env.hoistTimer = 12; S.hoistT = 0; ensurePlaying(); showToast('Rescue winch deploying to the helipad');
  } else if (act === 'flare') {
    env.flareTarget = env.flareTarget > 0.5 ? 0 : 1;
    if (env.flareTarget) { ensurePlaying(); showToast('Gas flare pressure raised'); } else showToast('Flare settling');
  } else if (act === 'fireworks') {
    launchFireworks(); ensurePlaying(); fwBtnPulse = 2.4; showToast('Fireworks aloft over the tide');
  } else if (act === 'dolphin') {
    ensurePlaying(); triggerDolphin(false); showToast('Dolphin breaching');
  } else if (act === 'daynight') {
    env.nightTarget = env.nightTarget > 0.5 ? 0 : 1;
    showToast(env.nightTarget > 0.5 ? 'Night falls over the North Sea' : 'Dawn breaks over the North Sea');
  } else if (act === 'swell') {
    env.swellTarget = env.swellTarget > 0.5 ? 0 : 1;
    if (env.swellTarget) { ensurePlaying(); showToast('Ocean swell building'); } else showToast('Swell subsiding');
  } else if (act === 'clear') {
    env.stormTarget = 0; env.swellTarget = 0; env.flareTarget = 0; env.hoistTimer = 0;
    S.lightning.t = 0; S.lightning.flash = 0;
    showToast('Seas calming · weather systems nominal');
  }
  syncEventButtons();
}
function bindUI() {
  document.querySelectorAll('.event-btn').forEach(btn => btn.addEventListener('click', () => handleEvent(btn.dataset.action)));
  document.querySelectorAll('.cam-btn').forEach(btn => btn.addEventListener('click', () => { setCameraMode(btn.dataset.cam); showToast('Camera · ' + btn.getAttribute('data-tip')); }));
  $('btnPlay').addEventListener('click', togglePlay);
  $('btnSpeed').addEventListener('click', cycleSpeed);
  $('btnReplay').addEventListener('click', replay);
  $('btnReset').addEventListener('click', () => { resetCamera(); showToast('Camera reset'); });
  const tl = $('timeline');
  const onScrubStart = () => { scrubbing = true; S.fireworks.queue.length = 0; S.fireworks.rockets.length = 0; S.fireworks.flash = null; dimHint(); };
  tl.addEventListener('pointerdown', onScrubStart);
  tl.addEventListener('touchstart', onScrubStart, { passive: true });
  tl.addEventListener('input', () => { setSimTime(parseFloat(tl.value), true); });
  const endScrub = () => { if (scrubbing) { scrubbing = false; } };
  window.addEventListener('pointerup', endScrub);
  window.addEventListener('touchend', endScrub);
  tl.addEventListener('change', endScrub);
  // sound
  $('btnSound').addEventListener('click', async () => {
    if (audio.enabled) { audio.disable(); }
    else { const ok = await audio.enable(); if (!ok) { showToast('Audio is not available in this browser'); } else showToast('Ambient sound enabled'); }
    const on = audio.enabled, btn = $('btnSound');
    $('soundIcon').setAttribute('href', on ? '#i-sound-on' : '#i-sound-off');
    btn.classList.toggle('is-on', on); btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? 'Mute sound' : 'Enable sound'); btn.setAttribute('data-tip', on ? 'Sound off' : 'Sound on');
  });
  // hide UI
  const setHidden = (hidden) => {
    document.body.classList.toggle('ui-hidden', hidden);
    $('btnHide').setAttribute('aria-label', hidden ? 'Show interface' : 'Hide interface');
    if (!hidden) { $('btnHide').focus({ preventScroll: true }); }
  };
  $('btnHide').addEventListener('click', () => setHidden(true));
  $('uiReveal').addEventListener('click', () => setHidden(false));
  // fullscreen
  $('btnFull').addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch (err) { showToast('Fullscreen is unavailable in this browser'); }
  });
  document.addEventListener('fullscreenchange', () => {
    const on = !!document.fullscreenElement, btn = $('btnFull');
    btn.classList.toggle('is-on', on); btn.setAttribute('data-tip', on ? 'Exit fullscreen' : 'Fullscreen');
    btn.setAttribute('aria-label', on ? 'Exit fullscreen' : 'Enter fullscreen');
    setTimeout(() => resize(true), 60);
  });
  // keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA';
    if (e.key === 'Escape') { if (document.body.classList.contains('ui-hidden')) setHidden(false); return; }
    if (typing) return;
    if (e.code === 'Space') { if (tag === 'BUTTON') return; e.preventDefault(); togglePlay(); }
    else if (e.key === 'h' || e.key === 'H') { e.preventDefault(); setHidden(!document.body.classList.contains('ui-hidden')); }
    else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); $('btnFull').click(); }
    else if (e.key === 'r' || e.key === 'R') { resetCamera(); showToast('Camera reset'); }
    else if (e.key >= '1' && e.key <= '5') {
      const modes = ['cinematic', 'platform', 'ship', 'heli', 'dolphin'];
      setCameraMode(modes[parseInt(e.key, 10) - 1]);
    }
  });
  window.addEventListener('resize', () => resize(true));
}

// --- resize + adaptive quality ----------------------------------------------
function resize(force) {
  const w = Math.max(320, window.innerWidth), h = Math.max(240, window.innerHeight);
  const isMobile = renderer && renderer.isMobile;
  const dprCap = isMobile ? 1.55 : 2.0;
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap) * renderScale;
  const pw = Math.max(64, Math.round(w * dpr)), ph = Math.max(64, Math.round(h * dpr));
  if (!force && pw === canvas.width && ph === canvas.height && w === cssW && h === cssH) return;
  cssW = w; cssH = h;
  canvas.width = pw; canvas.height = ph;
  if (renderer) renderer.resize(pw, ph);
}
let fpsEMA = 1 / 60, qCooldown = 2.5;
function updateQuality(dt) {
  fpsEMA = fpsEMA * 0.95 + dt * 0.05;
  qCooldown -= dt;
  if (qCooldown > 0) return;
  if (fpsEMA > 1 / 38 && renderScale > 0.68) {
    renderScale = Math.max(0.68, renderScale - 0.12); qCooldown = 2.2; resize(true);
  } else if (fpsEMA < 1 / 57 && renderScale < 1.0) {
    renderScale = Math.min(1.0, renderScale + 0.06); qCooldown = 3.5; resize(true);
  } else { qCooldown = 1.2; }
}

// --- UI refresh --------------------------------------------------------------
function updateUI(dt) {
  if (fwBtnPulse > 0) fwBtnPulse -= dt;
  syncEventButtons();
  const env = S.env;
  const craneTxt = S.craneHold ? (S.craneBlend > 0.82 ? 'Crane holding clear' : 'Crane retracting') : (S.craneBlend < 0.2 ? 'Crane loading' : 'Crane extending');
  if (craneTxt !== lastStatus) { $('statusCrane').textContent = craneTxt; lastStatus = craneTxt; }
  const envTxt = (env.night > 0.5 ? 'Night' : 'Day') + ' · ' + (env.storm > 0.35 ? 'Storm' : (env.swell > 0.35 ? 'Swell' : 'Calm sea'));
  if (envTxt !== lastEnv) { $('statusEnv').textContent = envTxt; lastEnv = envTxt; }
  if (!scrubbing) {
    const tl = $('timeline');
    if (document.activeElement !== tl || S.playing) tl.value = S.simTime.toFixed(2);
    const p = (S.simTime / LOOP) * 100;
    tl.style.setProperty('--p', p.toFixed(2) + '%');
    const ts = fmtTime(S.simTime);
    if ($('timeNow').textContent !== ts) $('timeNow').textContent = ts;
  }
  if (lastPlayState !== S.playing) setPlaying(S.playing);
  if (!hintInteracted && hintTimer < 14) {
    hintTimer += dt;
    if (hintTimer >= 14) $('hint').classList.add('is-dim');
  }
}

// --- boot + main loop --------------------------------------------------------
let lastNow = 0, started = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
  lastNow = now;
  S.realTime += dt;
  const step = (S.playing && !scrubbing) ? dt * S.speed : 0;
  if (step > 0) {
    S.simTime += step;
    if (S.simTime >= LOOP) S.simTime -= LOOP;
    S.loopT = S.simTime / LOOP;
  }
  updateEnvironment(dt, step);
  computeShip(step);
  computeCrane(step);
  computeHeli(step);
  computeROV(step);
  computeBuoy();
  computeDolphin(step);
  if (S.dolphinQueued > 0) {
    S.dolphinQueued -= dt;
    if (S.dolphinQueued <= 0 && S.dolphin.y < -0.25) { triggerDolphin(true); showToast('Dolphin breaching'); }
  }
  computeJellies(); computeFish(); computeWakeRipples(step);
  updateFX(step, dt);
  updateCamera(dt);
  renderer.render(S, cam, FX);
  updateUI(dt);
  audioEnvClock += dt;
  if (audioEnvClock > 0.15) { audioEnvClock = 0; audio.setEnvironment(S.env, S.env.hoistTimer > 0); }
  if (!started) {
    started = true;
    setTimeout(() => document.body.classList.add('ready'), 280);
    window.__OFFSHORE_READY__ = true;
  }
  if (document.visibilityState !== 'hidden') updateQuality(dt);
}

function boot() {
  try {
    buildWorldGeometry();
    buildShip(); buildHeli(); buildROV(); buildBuoy();
    console.info('[Offshore Tide] voxel batches:', WORLD.staticBatch.count, 'static,', WORLD.shipBatch.count, 'ship,', WORLD.heliBatch.count, 'heli,', WORLD.rovBatch.count, 'ROV,', WORLD.buoyBatch.count, 'buoy');
    renderer = initRenderer(canvas);
    renderScale = renderer.isMobile ? 0.86 : 1.0;
    S.loopT = 0; S.simTime = 0;
    initSim();
    resize(true);
    setPlaying(true);
    bindUI();
    updateEnvironment(0.016, 0.016);
    computeShip(0); computeCrane(0); computeHeli(0); computeROV(0); computeBuoy(); computeDolphin(0); computeJellies(); computeFish(); computeWakeRipples(0);
    updateCamera(0.016);
    for (let i = 0; i < 48; i++) { updateEnvironment(0.02, 0.02); updateFX(0.035, 0.02); }
    lastNow = performance.now();
    requestAnimationFrame(frame);
    // expose a small debug surface for verification
    window.__OFFSHORE__ = {
      S, view, cam, WORLD, FX, audio, renderer, triggerSplash, launchFireworks, triggerDolphin, setSimTime, setCameraMode,
      advance(seconds, dt = 1 / 30) {
        let left = seconds;
        while (left > 1e-5) {
          const d = Math.min(dt, left); left -= d;
          const step = d * S.speed;
          S.realTime += d; S.simTime += step; if (S.simTime >= LOOP) S.simTime -= LOOP; S.loopT = S.simTime / LOOP;
          updateEnvironment(d, step); computeShip(step); computeCrane(step); computeHeli(step); computeROV(step); computeBuoy(); computeDolphin(step);
          if (S.dolphinQueued > 0) { S.dolphinQueued -= d; if (S.dolphinQueued <= 0 && S.dolphin.y < -0.25) triggerDolphin(true); }
          computeJellies(); computeFish(); computeWakeRipples(step); updateFX(step, d); updateCamera(d);
        }
        updateUI(0.016);
      },
    };
  } catch (err) {
    console.error(err);
    document.body.classList.add('gl-error');
    $('loaderMsg').textContent = 'Offshore Tide needs WebGL 2 with hardware acceleration. Try opening this file in a current version of Chrome, Edge, Firefox or Safari. (' + (err && err.message ? err.message : 'renderer failed') + ')';
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
