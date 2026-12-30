// ---------------------------------------------------------------------------
// Fully synthesized Web Audio soundscape — no samples, no network.
// ---------------------------------------------------------------------------
class AudioEngine {
  constructor() { this.ctx = null; this.enabled = false; this.nodes = null; this.volume = 0.55; }
  _makeNoiseBuffer(seconds = 2.2) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
    }
    return buf;
  }
  _noiseSource() {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf; s.loop = true; return s;
  }
  _lfo(freq, depth, target) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq; g.gain.value = depth;
    o.connect(g); g.connect(target); o.start(); return o;
  }
  _build() {
    const ctx = this.ctx, n = this.nodes = {};
    this.noiseBuf = this._makeNoiseBuffer(2.4);
    n.master = ctx.createGain(); n.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 22; comp.ratio.value = 5; comp.attack.value = 0.02; comp.release.value = 0.3;
    n.master.connect(comp); comp.connect(ctx.destination);

    // low ocean surf bed
    n.oceanGain = ctx.createGain(); n.oceanGain.gain.value = 0.16;
    n.oceanFilter = ctx.createBiquadFilter(); n.oceanFilter.type = 'lowpass'; n.oceanFilter.frequency.value = 420; n.oceanFilter.Q.value = 0.4;
    const oc = this._noiseSource(); oc.connect(n.oceanFilter); n.oceanFilter.connect(n.oceanGain); n.oceanGain.connect(n.master);
    oc.start();
    this._lfo(0.11, 0.055, n.oceanGain.gain);
    this._lfo(0.073, 140, n.oceanFilter.frequency);
    // gentle surf hiss
    n.surfGain = ctx.createGain(); n.surfGain.gain.value = 0.035;
    const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 1300; sf.Q.value = 0.55;
    const s2 = this._noiseSource(); s2.connect(sf); sf.connect(n.surfGain); n.surfGain.connect(n.master); s2.start();
    this._lfo(0.085, 0.018, n.surfGain.gain);
    n.surfFilter = sf;
    // wind
    n.windGain = ctx.createGain(); n.windGain.gain.value = 0.015;
    n.windFilter = ctx.createBiquadFilter(); n.windFilter.type = 'bandpass'; n.windFilter.frequency.value = 460; n.windFilter.Q.value = 0.75;
    const wn = this._noiseSource(); wn.connect(n.windFilter); n.windFilter.connect(n.windGain); n.windGain.connect(n.master); wn.start();
    this._lfo(0.19, 0.25, n.windFilter.detune);
    // industrial platform hum
    n.humGain = ctx.createGain(); n.humGain.gain.value = 0.055;
    const humLP = ctx.createBiquadFilter(); humLP.type = 'lowpass'; humLP.frequency.value = 230; humLP.Q.value = 0.8;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 82.5;
    const o2g = ctx.createGain(); o2g.gain.value = 0.55;
    o1.connect(humLP); o2.connect(o2g); o2g.connect(humLP); humLP.connect(n.humGain); n.humGain.connect(n.master);
    o1.start(); o2.start();
    // warm atmospheric pad
    n.padGain = ctx.createGain(); n.padGain.gain.value = 0.018;
    const padLP = ctx.createBiquadFilter(); padLP.type = 'lowpass'; padLP.frequency.value = 520;
    for (const [f, g, det] of [[110, 0.5, -5], [164.81, 0.35, 4], [220, 0.28, 7]]) {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det; og.gain.value = g;
      o.connect(og); og.connect(padLP); o.start();
    }
    padLP.connect(n.padGain); n.padGain.connect(n.master);
    this._lfo(0.06, 0.007, n.padGain.gain);
    // helicopter rotor pulse
    n.rotorGain = ctx.createGain(); n.rotorGain.gain.value = 0.03;
    const rf = ctx.createBiquadFilter(); rf.type = 'bandpass'; rf.frequency.value = 150; rf.Q.value = 1.1;
    const rn = this._noiseSource(); rn.connect(rf); rf.connect(n.rotorGain); n.rotorGain.connect(n.master); rn.start();
    const rotorAM = ctx.createGain(); rotorAM.gain.value = 0.55;
    // amplitude modulation via LFO into a gain stage
    rn.disconnect(); rn.connect(rf); rf.disconnect(); rf.connect(rotorAM); rotorAM.connect(n.rotorGain);
    this._lfo(13.5, 0.4, rotorAM.gain);
    // fire / flare crackle bed
    n.fireGain = ctx.createGain(); n.fireGain.gain.value = 0.012;
    const ff = ctx.createBiquadFilter(); ff.type = 'bandpass'; ff.frequency.value = 1900; ff.Q.value = 0.5;
    const fn = this._noiseSource(); fn.connect(ff); ff.connect(n.fireGain); n.fireGain.connect(n.master); fn.start();
    this._lfo(7.3, 0.006, n.fireGain.gain);
    n.fireFilter = ff;
    // winch servo
    n.winchGain = ctx.createGain(); n.winchGain.gain.value = 0.0;
    const wo = ctx.createOscillator(); wo.type = 'sawtooth'; wo.frequency.value = 96;
    const wf = ctx.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 420;
    wo.connect(wf); wf.connect(n.winchGain); n.winchGain.connect(n.master); wo.start();
    n.winchOsc = wo;
  }
  async enable() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) throw new Error('AudioContext unavailable');
        this.ctx = new AC();
        this._build();
      }
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      this.enabled = true;
      this.nodes.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.nodes.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.35);
      return true;
    } catch (err) {
      console.warn('Audio unavailable:', err);
      this.enabled = false;
      return false;
    }
  }
  disable() {
    this.enabled = false;
    if (this.ctx && this.nodes) {
      this.nodes.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.nodes.master.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.18);
    }
  }
  setEnvironment(env, hoisting) {
    if (!this.ctx || !this.nodes) return;
    const n = this.nodes, now = this.ctx.currentTime, st = env.storm, sw = env.swell, fl = env.flare, ni = env.night;
    n.oceanGain.gain.setTargetAtTime(0.12 + 0.1 * sw + 0.15 * st, now, 0.5);
    n.oceanFilter.frequency.setTargetAtTime(380 + 280 * sw + 650 * st, now, 0.6);
    n.surfGain.gain.setTargetAtTime(0.03 + 0.03 * sw + 0.07 * st, now, 0.5);
    n.windGain.gain.setTargetAtTime(0.012 + 0.03 * sw + 0.26 * st, now, 0.5);
    n.windFilter.frequency.setTargetAtTime(420 + 280 * st + 120 * sw, now, 0.6);
    n.fireGain.gain.setTargetAtTime(0.01 + 0.045 * fl, now, 0.3);
    n.fireFilter.frequency.setTargetAtTime(1750 + 550 * fl, now, 0.4);
    n.humGain.gain.setTargetAtTime(0.05 + 0.015 * ni, now, 0.5);
    n.rotorGain.gain.setTargetAtTime(0.028 + 0.012 * ni, now, 0.5);
    n.winchGain.gain.setTargetAtTime(hoisting ? 0.028 : 0.0, now, 0.15);
    n.winchOsc.frequency.setTargetAtTime(hoisting ? 118 + 26 * Math.sin(now * 3.1) : 96, now, 0.1);
  }
  _burst({ delay = 0, dur = 1.0, gain = 0.4, type = 'lowpass', f0 = 400, f1 = 80, q = 0.7, attack = 0.01, sine = 0, sineF0 = 50, sineF1 = 30 }) {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(gain, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.nodes.master);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.1);
    if (sine > 0) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(sineF0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(18, sineF1), t0 + dur * 0.8);
      og.gain.setValueAtTime(0.0001, t0); og.gain.linearRampToValueAtTime(sine, t0 + attack * 2); og.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(og); og.connect(this.nodes.master); o.start(t0); o.stop(t0 + dur + 0.1);
    }
  }
  thunder(delay = 0.5) {
    if (!this.enabled) return;
    this._burst({ delay, dur: 2.8, gain: 0.55, type: 'lowpass', f0: 240, f1: 45, q: 0.6, attack: 0.06, sine: 0.3, sineF0: 44, sineF1: 24 });
    this._burst({ delay: delay + 0.18, dur: 2.1, gain: 0.35, type: 'bandpass', f0: 520, f1: 90, q: 0.8, attack: 0.03 });
  }
  boom(delay = 0.1, strength = 0.8) {
    if (!this.enabled) return;
    this._burst({ delay, dur: 0.95, gain: 0.42 * strength, type: 'lowpass', f0: 950, f1: 70, q: 0.7, attack: 0.008, sine: 0.34 * strength, sineF0: 68, sineF1: 32 });
    this._burst({ delay: delay + 0.04, dur: 0.35, gain: 0.22 * strength, type: 'bandpass', f0: 2600, f1: 900, q: 0.6, attack: 0.004 });
  }
  splash(strength = 1) {
    if (!this.enabled) return;
    this._burst({ delay: 0, dur: 0.42 + 0.12 * strength, gain: 0.11 * Math.min(1.6, strength), type: 'bandpass', f0: 1500, f1: 520, q: 0.55, attack: 0.012 });
  }
}
