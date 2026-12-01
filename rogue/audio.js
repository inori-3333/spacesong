/* SPACESONG ROGUE — tiny WebAudio sound layer */
(function () {
  'use strict';
  const R = (window.Rogue = window.Rogue || {});
  const KEY = 'spacesong.rogue.muted';
  const BGM_KEY = 'spacesong.rogue.bgmVol';
  const SFX_KEY = 'spacesong.rogue.sfxVol';

  let ctx = null;
  let master = null;
  let started = false;
  let muted = false;
  let bgmVol = 0.16;
  let sfxVol = 0.62;
  let ambient = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let laserOsc = null;
  let laserGain = null;
  let noiseBuf = null;

  function safe(fn) { try { return fn(); } catch (e) { return null; } }
  function clamp01(v, d) {
    const n = Number(v);
    if (!Number.isFinite(n)) return d;
    return n < 0 ? 0 : n > 1 ? 1 : n;
  }

  function loadPrefs() {
    muted = safe(() => localStorage.getItem(KEY) === '1') || false;
    const b = safe(() => localStorage.getItem(BGM_KEY));
    const s = safe(() => localStorage.getItem(SFX_KEY));
    if (b != null && b !== '') bgmVol = clamp01(b, 0.16);
    if (s != null && s !== '') sfxVol = clamp01(s, 0.62);
  }
  loadPrefs();

  function applyGains() {
    if (master) master.gain.value = muted ? 0 : sfxVol;
    if (ambient) ambient.volume = muted ? 0 : bgmVol;
  }

  function init() {
    if (started) {
      if (ctx && ctx.state === 'suspended') safe(() => ctx.resume());
      return;
    }
    started = true;
    loadPrefs();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : sfxVol;
        master.connect(ctx.destination);
        noiseBuf = makeNoise();
        ensureEngine();
        ensureLaser();
      } catch (e) {
        ctx = null;
        master = null;
      }
    }
    ambient = new Audio('preview-ambient.mp3');
    ambient.loop = true;
    ambient.volume = muted ? 0 : bgmVol;
    ambient.play().catch(() => { /* user gesture needed */ });
  }

  function makeNoise() {
    const n = Math.floor(ctx.sampleRate * 0.7);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function ensureEngine() {
    if (!ctx || engineOsc) return;
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 40;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 180;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();
  }

  function ensureLaser() {
    if (!ctx || laserOsc) return;
    laserOsc = ctx.createOscillator();
    laserOsc.type = 'sawtooth';
    laserOsc.frequency.value = 880;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1200;
    f.Q.value = 1.2;
    laserGain = ctx.createGain();
    laserGain.gain.value = 0;
    laserOsc.connect(f).connect(laserGain).connect(master);
    laserOsc.start();
  }

  function setEngine(on, boost, speed) {
    if (!ctx || !engineGain) return;
    const t = ctx.currentTime;
    const target = !on ? 0.01 : boost ? 0.085 : 0.045;
    engineGain.gain.setTargetAtTime(target, t, 0.09);
    if (engineOsc) engineOsc.frequency.setTargetAtTime(38 + (speed || 0) * 0.075 + (boost ? 18 : 0), t, 0.12);
  }

  function laser(on) {
    if (!ctx || !laserGain) return;
    const t = ctx.currentTime;
    laserGain.gain.setTargetAtTime(on ? 0.032 : 0, t, 0.035);
    if (laserOsc) laserOsc.frequency.setTargetAtTime(on ? 760 + Math.random() * 140 : 760, t, 0.04);
  }

  function ping(freq, dur, type, vol, slide) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol == null ? 0.1 : vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function burst(dur, vol, freq, type) {
    if (!ctx || muted || !noiseBuf) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type || 'lowpass';
    f.frequency.value = freq || 700;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol == null ? 0.2 : vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  const A = {
    init,
    setEngine,
    laser,
    setMuted(m) {
      muted = !!m;
      applyGains();
      safe(() => localStorage.setItem(KEY, muted ? '1' : '0'));
      return muted;
    },
    toggleMute() { return A.setMuted(!muted); },
    isMuted() { return muted; },
    setBgmVolume(v) {
      bgmVol = clamp01(v, bgmVol);
      applyGains();
      safe(() => localStorage.setItem(BGM_KEY, String(bgmVol)));
      return bgmVol;
    },
    setSfxVolume(v) {
      sfxVol = clamp01(v, sfxVol);
      applyGains();
      safe(() => localStorage.setItem(SFX_KEY, String(sfxVol)));
      return sfxVol;
    },
    getSettings() {
      loadPrefs();
      return { muted, bgm: bgmVol, sfx: sfxVol };
    },
    ui() { ping(660, 0.06, 'triangle', 0.06); },
    hover() { ping(1080, 0.025, 'sine', 0.02); },
    warp() { ping(220, 0.28, 'sine', 0.07, 460); },
    blip(f) { ping(f || 880, 0.08, 'sine', 0.07); },
    qteStart(type) { ping(type === 'hold' ? 440 : 620, 0.1, 'triangle', 0.08); },
    qteResult(q) {
      if (q > 0.8) { ping(784, 0.18, 'sine', 0.1); setTimeout(() => ping(1175, 0.22, 'sine', 0.08), 90); }
      else if (q > 0.4) ping(523, 0.14, 'sine', 0.07);
      else { ping(180, 0.18, 'sawtooth', 0.05, 90); }
    },
    hit() { burst(0.16, 0.18, 900); ping(70, 0.16, 'sine', 0.08, 40); },
    explode() { burst(0.65, 0.24, 420); ping(58, 0.55, 'sine', 0.12, 28); },
    emp() { burst(0.45, 0.22, 1400, 'highpass'); ping(120, 0.5, 'sine', 0.1, 60); },
    hail() { ping(300, 0.18, 'square', 0.05); setTimeout(() => ping(240, 0.22, 'square', 0.04), 130); },
    alarm() { ping(880, 0.12, 'square', 0.04); setTimeout(() => ping(660, 0.15, 'square', 0.04), 140); },
    jettison() { burst(0.35, 0.12, 600); ping(140, 0.25, 'triangle', 0.05); },
    chime() { ping(523, 0.18, 'sine', 0.08); setTimeout(() => ping(784, 0.24, 'sine', 0.07), 90); },
  };

  R.Audio = A;

  document.addEventListener('pointerdown', () => { A.init(); }, { once: true });
  document.addEventListener('keydown', () => { A.init(); }, { once: true });
})();
