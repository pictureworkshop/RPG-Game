// Dźwięk: wszystko syntezowane w Web Audio (bez plików).
// Efekty przestrzenne (głośność i panorama zależne od położenia), muzyka generatywna
// zależna od krainy i walki oraz odgłosy otoczenia.
import { G } from './state.js';
import { toScreen } from './iso.js';
import { BIOMES, biomeAt, safeInfo } from './world.js';
import { clamp, dist } from './util.js';

// ---------- ustawienia ----------
const SKEY = 'kroniki_popiolu_settings_v1';
const DEFAULTS = { master: 0.8, sfx: 0.85, music: 0.5, ambient: 0.7, muted: false, shake: true, weather: true, mouseSens: 0.5, fov: 0.5, bob: true };
function loadSettings() {
  try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(SKEY)) || {}) }; } catch { return { ...DEFAULTS }; }
}
export const SETTINGS = loadSettings();
export function saveSettings() {
  localStorage.setItem(SKEY, JSON.stringify(SETTINGS));
  applyVolumes();
}

// ---------- graf audio ----------
let ac = null;
let master, sfxBus, musicBus, ambBus, revIn, noiseBuf;
let voices = 0;
const MAX_VOICES = 36;

export function initAudio() {
  if (ac) {
    if (ac.state === 'suspended') ac.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  G.audioCtx = ac; // do debugowania
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 12;
  comp.ratio.value = 5;
  comp.attack.value = 0.003;
  comp.release.value = 0.25;
  master = ac.createGain();
  master.connect(comp);
  comp.connect(ac.destination);
  sfxBus = ac.createGain(); sfxBus.connect(master);
  musicBus = ac.createGain(); musicBus.connect(master);
  ambBus = ac.createGain(); ambBus.connect(master);
  // pogłos z wygenerowanej odpowiedzi impulsowej
  const rev = ac.createConvolver();
  rev.buffer = makeIR(2.8, 2.4);
  revIn = ac.createGain();
  revIn.gain.value = 0.8;
  revIn.connect(rev);
  rev.connect(master);
  noiseBuf = makeNoise(3);
  applyVolumes();
}
['pointerdown', 'keydown'].forEach((ev) => addEventListener(ev, initAudio, { capture: true }));

function applyVolumes() {
  if (!ac) return;
  const t = ac.currentTime;
  master.gain.setTargetAtTime(SETTINGS.muted ? 0 : SETTINGS.master, t, 0.05);
  sfxBus.gain.setTargetAtTime(SETTINGS.sfx, t, 0.05);
  musicBus.gain.setTargetAtTime(SETTINGS.music * 0.9, t, 0.05);
  ambBus.gain.setTargetAtTime(SETTINGS.ambient, t, 0.05);
}

export function toggleMute() {
  SETTINGS.muted = !SETTINGS.muted;
  saveSettings();
  return SETTINGS.muted;
}

function makeNoise(sec) {
  const n = Math.floor(ac.sampleRate * sec);
  const b = ac.createBuffer(1, n, ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function makeIR(sec, decay) {
  const n = Math.floor(ac.sampleRate * sec);
  const b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
  }
  return b;
}
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const R = (a, b) => a + Math.random() * (b - a);

// wyjście jednego dźwięku: głośność, panorama, wysyłka na pogłos
function out(bus, vol, pan, rev) {
  const g = ac.createGain();
  g.gain.value = vol;
  let last = g;
  if (ac.createStereoPanner) {
    const p = ac.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    g.connect(p);
    last = p;
  }
  last.connect(bus);
  if (rev > 0) {
    const r = ac.createGain();
    r.gain.value = rev;
    last.connect(r);
    r.connect(revIn);
  }
  return g;
}

function env(g, now, a, v, dur, hold = 0) {
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), now + a);
  if (hold > 0) g.gain.setValueAtTime(Math.max(0.0002, v), now + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(dur, a + hold + 0.01));
}

// oscylator z obwiednią
function tone(dst, o) {
  const now = ac.currentTime + (o.t || 0);
  const dur = o.dur || 0.2;
  const osc = ac.createOscillator();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(o.f, now);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), now + (o.slide || dur));
  if (o.detune) osc.detune.value = o.detune;
  const g = ac.createGain();
  env(g, now, o.a || 0.005, o.v ?? 0.3, dur, o.hold || 0);
  let n = osc;
  if (o.lp || o.bp || o.hp) {
    const f = ac.createBiquadFilter();
    f.type = o.lp ? 'lowpass' : o.bp ? 'bandpass' : 'highpass';
    f.frequency.value = o.lp || o.bp || o.hp;
    f.Q.value = o.q || 0.8;
    osc.connect(f);
    n = f;
  }
  if (o.vib) {
    const l = ac.createOscillator();
    const lg = ac.createGain();
    l.frequency.value = o.vib[0];
    lg.gain.value = o.vib[1];
    l.connect(lg);
    lg.connect(osc.frequency);
    l.start(now);
    l.stop(now + dur + 0.1);
  }
  n.connect(g);
  g.connect(dst);
  osc.start(now);
  osc.stop(now + dur + 0.05);
}

// filtrowany szum z obwiednią
function noise(dst, o) {
  const now = ac.currentTime + (o.t || 0);
  const dur = o.dur || 0.2;
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  s.playbackRate.value = o.rate || 1;
  const f = ac.createBiquadFilter();
  f.type = o.type || 'bandpass';
  f.frequency.setValueAtTime(o.f || 1000, now);
  if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, now + (o.slide || dur));
  f.Q.value = o.q ?? 1;
  const g = ac.createGain();
  env(g, now, o.a || 0.005, o.v ?? 0.3, dur, o.hold || 0);
  s.connect(f);
  f.connect(g);
  g.connect(dst);
  s.start(now, Math.random() * 2);
  s.stop(now + dur + 0.05);
}

// ---------- receptury efektów ----------
// każdy: fn(dst, p) gdzie p = wariacja wysokości; vol = domyślna głośność; gap = min odstęp; rev = pogłos
const S = {
  swing: { vol: 0.5, gap: 0.04, fn: (d, p) => noise(d, { f: 500 * p, f2: 2200 * p, q: 1.3, a: 0.05, dur: 0.2, v: 0.45 }) },
  heavyswing: { vol: 0.6, gap: 0.05, fn: (d, p) => { noise(d, { f: 260 * p, f2: 1200 * p, q: 1.1, a: 0.08, dur: 0.32, v: 0.55 }); tone(d, { type: 'sine', f: 90 * p, f2: 60, dur: 0.25, v: 0.12, a: 0.05 }); } },
  hit: { vol: 0.55, gap: 0.03, fn: (d, p) => { tone(d, { f: 150 * p, f2: 50, dur: 0.13, v: 0.6 }); noise(d, { type: 'lowpass', f: 2200 * p, f2: 500, dur: 0.09, v: 0.45 }); } },
  hit_fire: { vol: 0.45, gap: 0.04, fn: (d, p) => { noise(d, { type: 'lowpass', f: 1400 * p, f2: 300, dur: 0.28, v: 0.5 }); tone(d, { f: 110 * p, f2: 60, dur: 0.15, v: 0.35 }); } },
  hit_cold: { vol: 0.4, gap: 0.04, fn: (d, p) => { tone(d, { type: 'triangle', f: 2400 * p, f2: 1900 * p, dur: 0.14, v: 0.12 }); noise(d, { type: 'highpass', f: 4500, dur: 0.1, v: 0.3 }); tone(d, { f: 130, f2: 70, dur: 0.1, v: 0.3 }); } },
  hit_light: { vol: 0.4, gap: 0.04, fn: (d, p) => { noise(d, { type: 'highpass', f: 3000, dur: 0.07, v: 0.5 }); tone(d, { type: 'square', f: 1300 * p, f2: 260, dur: 0.06, v: 0.08 }); } },
  hit_arcane: { vol: 0.4, gap: 0.04, fn: (d, p) => { tone(d, { f: 1100 * p, f2: 500 * p, dur: 0.16, v: 0.2 }); tone(d, { f: 150, f2: 70, dur: 0.1, v: 0.35 }); } },
  crit: { vol: 0.45, gap: 0.06, rev: 0.25, fn: (d, p) => { tone(d, { type: 'triangle', f: 1750 * p, dur: 0.3, v: 0.12 }); tone(d, { type: 'triangle', f: 2630 * p, dur: 0.22, v: 0.08 }); tone(d, { f: 95, f2: 40, dur: 0.22, v: 0.6 }); } },
  hurt: { vol: 0.6, gap: 0.12, fn: (d, p) => { tone(d, { f: 120 * p, f2: 50, dur: 0.2, v: 0.6 }); noise(d, { type: 'lowpass', f: 700, f2: 200, dur: 0.14, v: 0.45 }); tone(d, { type: 'sawtooth', f: 180 * p, f2: 120, dur: 0.12, v: 0.06, lp: 800 }); } },
  block: { vol: 0.5, gap: 0.08, rev: 0.2, fn: (d, p) => { tone(d, { type: 'square', f: 1250 * p, dur: 0.25, v: 0.05 }); tone(d, { type: 'triangle', f: 2080 * p, dur: 0.3, v: 0.08 }); tone(d, { type: 'triangle', f: 3170 * p, dur: 0.18, v: 0.05 }); noise(d, { type: 'highpass', f: 5000, dur: 0.05, v: 0.3 }); } },
  evade: { vol: 0.35, gap: 0.1, fn: (d, p) => noise(d, { f: 1200 * p, f2: 400, q: 1.5, a: 0.02, dur: 0.18, v: 0.4 }) },
  dodge: { vol: 0.45, gap: 0.1, fn: (d, p) => { noise(d, { f: 900 * p, f2: 250, q: 1.2, a: 0.04, dur: 0.3, v: 0.5 }); tone(d, { f: 80, dur: 0.12, t: 0.22, v: 0.25 }); } },
  bow: { vol: 0.45, gap: 0.04, fn: (d, p) => { tone(d, { type: 'triangle', f: 240 * p, f2: 170 * p, dur: 0.16, v: 0.3 }); tone(d, { f: 480 * p, dur: 0.06, v: 0.1 }); noise(d, { type: 'highpass', f: 2200, f2: 5000, dur: 0.14, v: 0.18, a: 0.02 }); } },
  throw: { vol: 0.45, gap: 0.05, fn: (d, p) => { for (let i = 0; i < 3; i++) noise(d, { f: 600 * p, f2: 1100 * p, q: 2, a: 0.03, dur: 0.1, t: i * 0.09, v: 0.35 }); } },
  firecast: { vol: 0.5, gap: 0.05, fn: (d, p) => { noise(d, { type: 'lowpass', f: 300, f2: 2600 * p, a: 0.05, dur: 0.35, v: 0.5 }); tone(d, { type: 'sawtooth', f: 80 * p, f2: 170 * p, dur: 0.3, v: 0.12, lp: 600 }); } },
  explosion: { vol: 0.7, gap: 0.05, rev: 0.35, fn: (d, p) => { noise(d, { type: 'lowpass', f: 2400 * p, f2: 140, dur: 0.8, v: 0.8, slide: 0.6 }); tone(d, { f: 95 * p, f2: 32, dur: 0.55, v: 0.85 }); noise(d, { type: 'highpass', f: 3000, dur: 0.05, v: 0.3 }); } },
  bigboom: { vol: 0.9, gap: 0.08, rev: 0.45, fn: (d, p) => { noise(d, { type: 'lowpass', f: 3000 * p, f2: 90, dur: 1.4, v: 0.9, slide: 1.1 }); tone(d, { f: 70 * p, f2: 25, dur: 1.0, v: 1 }); noise(d, { type: 'bandpass', f: 600, q: 0.6, t: 0.1, dur: 1.2, v: 0.35 }); } },
  meteorfall: { vol: 0.4, gap: 0.1, fn: (d, p) => { noise(d, { f: 3500 * p, f2: 350, q: 1.5, a: 0.4, dur: 1.0, v: 0.4 }); tone(d, { f: 1500 * p, f2: 280, a: 0.3, dur: 1.0, v: 0.05 }); } },
  icecast: { vol: 0.4, gap: 0.05, rev: 0.2, fn: (d, p) => { tone(d, { f: 1800 * p, f2: 2700 * p, dur: 0.22, v: 0.1 }); tone(d, { f: 2400 * p, f2: 3500 * p, t: 0.03, dur: 0.2, v: 0.07 }); noise(d, { type: 'highpass', f: 6000, a: 0.03, dur: 0.18, v: 0.25 }); } },
  shatter: { vol: 0.5, gap: 0.05, rev: 0.3, fn: (d, p) => { noise(d, { f: 1700, q: 0.7, dur: 0.45, v: 0.45 }); for (let i = 0; i < 7; i++) tone(d, { type: 'triangle', f: R(2000, 5200) * p, t: R(0, 0.18), dur: R(0.06, 0.14), v: 0.07 }); tone(d, { f: 140, f2: 60, dur: 0.2, v: 0.4 }); } },
  spark: { vol: 0.3, gap: 0.05, fn: (d, p) => { tone(d, { type: 'square', f: 900 * p, f2: 2600 * p, dur: 0.07, v: 0.05 }); noise(d, { type: 'highpass', f: 4000, dur: 0.05, v: 0.2 }); noise(d, { type: 'highpass', f: 3000, t: 0.06, dur: 0.04, v: 0.15 }); } },
  zap: { vol: 0.5, gap: 0.05, rev: 0.25, fn: (d, p) => { for (let i = 0; i < 7; i++) noise(d, { type: 'highpass', f: R(2000, 4000), t: i * 0.024 + R(0, 0.01), dur: R(0.02, 0.05), v: 0.4 }); tone(d, { type: 'sawtooth', f: 65 * p, dur: 0.25, v: 0.12, lp: 1400 }); tone(d, { f: 90, f2: 40, dur: 0.3, v: 0.35 }); } },
  arcane: { vol: 0.4, gap: 0.04, rev: 0.25, fn: (d, p) => { tone(d, { f: 600 * p, f2: 1300 * p, dur: 0.2, v: 0.16, vib: [18, 30] }); tone(d, { type: 'triangle', f: 900 * p, f2: 1900 * p, dur: 0.15, v: 0.06 }); } },
  blink: { vol: 0.45, gap: 0.1, rev: 0.35, fn: (d, p) => { tone(d, { f: 300 * p, f2: 2600 * p, dur: 0.28, v: 0.16 }); noise(d, { f: 500, f2: 4500, q: 2, dur: 0.28, v: 0.3 }); } },
  shadowstep: { vol: 0.45, gap: 0.1, rev: 0.3, fn: (d, p) => { noise(d, { type: 'lowpass', f: 1400, f2: 250, dur: 0.35, v: 0.5 }); tone(d, { f: 220 * p, f2: 70, dur: 0.3, v: 0.25 }); } },
  stormstep: { vol: 0.5, gap: 0.1, rev: 0.3, fn: (d, p) => { S.zap.fn(d, p); S.blink.fn(d, p * 1.2); } },
  quake: { vol: 0.8, gap: 0.08, rev: 0.3, fn: (d, p) => { tone(d, { f: 75 * p, f2: 28, dur: 0.7, v: 0.9 }); noise(d, { type: 'lowpass', f: 500, f2: 70, dur: 0.85, v: 0.7 }); for (let i = 0; i < 5; i++) noise(d, { f: R(500, 1100), q: 3, t: R(0.05, 0.35), dur: 0.05, v: 0.25 }); } },
  roar: { vol: 0.6, gap: 0.3, rev: 0.45, fn: (d, p) => { tone(d, { type: 'sawtooth', f: 105 * p, f2: 80 * p, a: 0.06, dur: 0.85, v: 0.3, lp: 900 }); tone(d, { type: 'sawtooth', f: 158 * p, f2: 118 * p, a: 0.08, dur: 0.8, v: 0.18, bp: 700, q: 3 }); noise(d, { f: 420, q: 0.8, a: 0.05, dur: 0.75, v: 0.3 }); } },
  holy: { vol: 0.45, gap: 0.3, rev: 0.6, fn: (d, p) => { [523, 659, 784, 1047].forEach((f, i) => tone(d, { f: f * p, a: 0.06, t: i * 0.05, dur: 1.3, v: 0.08 })); noise(d, { type: 'highpass', f: 7000, a: 0.2, dur: 0.9, v: 0.08 }); } },
  blood: { vol: 0.55, gap: 0.3, rev: 0.3, fn: (d, p) => { tone(d, { f: 62, dur: 0.14, v: 0.8 }); tone(d, { f: 58, t: 0.18, dur: 0.16, v: 0.7 }); tone(d, { type: 'sawtooth', f: 90 * p, f2: 180 * p, t: 0.05, dur: 0.5, v: 0.12, lp: 700 }); } },
  shield: { vol: 0.45, gap: 0.3, rev: 0.55, fn: (d, p) => { [880, 1319, 1760].forEach((f, i) => tone(d, { f: f * p, a: 0.08, t: i * 0.06, dur: 1.0, v: 0.07, vib: [6, 6] })); noise(d, { type: 'highpass', f: 5000, a: 0.15, dur: 0.6, v: 0.12 }); } },
  firering: { vol: 0.6, gap: 0.1, rev: 0.3, fn: (d, p) => { noise(d, { type: 'lowpass', f: 400, f2: 3200 * p, a: 0.08, dur: 0.6, v: 0.6, slide: 0.25 }); tone(d, { f: 80, f2: 40, dur: 0.5, v: 0.5 }); } },
  arrowrain: { vol: 0.45, gap: 0.2, fn: (d, p) => { for (let i = 0; i < 8; i++) noise(d, { f: R(2500, 4200) * p, f2: R(900, 1400), q: 4, a: 0.05, t: R(0.2, 0.9), dur: 0.25, v: 0.15 }); } },
  blizzard: { vol: 0.5, gap: 0.2, rev: 0.4, fn: (d, p) => { noise(d, { f: 900 * p, f2: 500, q: 0.8, a: 0.25, dur: 1.6, v: 0.45 }); for (let i = 0; i < 6; i++) tone(d, { type: 'triangle', f: R(2500, 5000), t: R(0.2, 1.3), dur: 0.12, v: 0.05 }); } },
  stars: { vol: 0.45, gap: 0.15, rev: 0.5, fn: (d, p) => { for (let i = 0; i < 6; i++) tone(d, { f: R(1100, 2200) * p, f2: R(500, 800), t: i * 0.07, dur: 0.45, v: 0.07 }); } },
  leap: { vol: 0.45, gap: 0.1, fn: (d, p) => noise(d, { f: 300 * p, f2: 1400 * p, q: 1, a: 0.15, dur: 0.4, v: 0.4 }) },
  charge: { vol: 0.5, gap: 0.1, fn: (d, p) => { noise(d, { f: 400 * p, f2: 900, q: 0.9, a: 0.05, dur: 0.45, v: 0.45 }); for (let i = 0; i < 4; i++) tone(d, { f: 70, t: i * 0.09, dur: 0.07, v: 0.35 }); } },
  // potwory
  mswing: { vol: 0.3, gap: 0.08, fn: (d, p) => noise(d, { f: 400 * p, f2: 1300 * p, q: 1.3, a: 0.05, dur: 0.18, v: 0.4 }) },
  mshot: { vol: 0.3, gap: 0.1, fn: (d, p) => { tone(d, { type: 'triangle', f: 200 * p, f2: 150 * p, dur: 0.12, v: 0.25 }); noise(d, { type: 'highpass', f: 2500, dur: 0.1, v: 0.15 }); } },
  mcast: { vol: 0.3, gap: 0.12, rev: 0.3, fn: (d, p) => { tone(d, { f: 300 * p, f2: 700 * p, dur: 0.3, v: 0.15, vib: [9, 20] }); noise(d, { f: 800, q: 2, dur: 0.25, v: 0.15 }); } },
  warn: { vol: 0.35, gap: 0.25, fn: (d, p) => { tone(d, { type: 'triangle', f: 170 * p, f2: 260 * p, a: 0.05, dur: 0.45, v: 0.25 }); } },
  mdeath: { vol: 0.45, gap: 0.04, fn: (d, p) => { noise(d, { type: 'lowpass', f: 900 * p, f2: 180, dur: 0.3, v: 0.5 }); tone(d, { f: 190 * p, f2: 55, dur: 0.24, v: 0.35 }); } },
  bossroar: { vol: 0.75, gap: 1, rev: 0.5, fn: (d, p) => { tone(d, { type: 'sawtooth', f: 70 * p, f2: 52 * p, a: 0.1, dur: 1.4, v: 0.35, lp: 700 }); tone(d, { type: 'sawtooth', f: 105 * p, f2: 78 * p, a: 0.12, dur: 1.3, v: 0.2, bp: 500, q: 4 }); noise(d, { type: 'lowpass', f: 600, a: 0.1, dur: 1.2, v: 0.4 }); } },
  bossdeath: { vol: 0.9, gap: 1, rev: 0.6, fn: (d, p) => { S.bigboom.fn(d, 0.8); [220, 262, 330, 440, 523].forEach((f, i) => tone(d, { type: 'triangle', f, a: 0.05, t: 0.3 + i * 0.12, dur: 2.2, v: 0.08 })); } },
  pdeath: { vol: 0.7, gap: 1, rev: 0.6, fn: (d) => { tone(d, { type: 'sawtooth', f: 220, f2: 55, a: 0.05, dur: 1.8, v: 0.2, lp: 700 }); tone(d, { f: 110, f2: 41, dur: 2.0, v: 0.4 }); [147, 175, 220].forEach((f) => tone(d, { type: 'triangle', f, a: 0.3, t: 0.4, dur: 2.5, v: 0.06 })); } },
  // łup i postępy
  levelup: { vol: 0.55, gap: 0.5, rev: 0.55, fn: (d) => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(d, { type: 'triangle', f, t: i * 0.08, dur: 0.7, v: 0.16 })); [1047, 1568, 2093].forEach((f) => tone(d, { f, t: 0.42, a: 0.05, dur: 1.4, v: 0.06 })); } },
  drop: { vol: 0.35, gap: 0.05, fn: (d, p) => { tone(d, { type: 'triangle', f: 760 * p, dur: 0.09, v: 0.15 }); noise(d, { type: 'highpass', f: 3000, dur: 0.03, v: 0.15 }); tone(d, { f: 160, f2: 90, dur: 0.06, v: 0.2 }); } },
  drop_magic: { vol: 0.4, gap: 0.05, rev: 0.2, fn: (d, p) => { tone(d, { type: 'triangle', f: 990 * p, dur: 0.25, v: 0.12 }); tone(d, { type: 'triangle', f: 1320 * p, t: 0.07, dur: 0.3, v: 0.1 }); } },
  drop_rare: { vol: 0.5, gap: 0.1, rev: 0.5, fn: (d) => { [1319, 1760, 2637].forEach((f, i) => tone(d, { f, t: i * 0.06, dur: 1.1, v: 0.1 })); tone(d, { type: 'triangle', f: 330, dur: 0.6, v: 0.12 }); } },
  drop_unique: { vol: 0.65, gap: 0.2, rev: 0.7, fn: (d) => { tone(d, { f: 98, dur: 2.4, v: 0.35 }); tone(d, { f: 196, dur: 1.8, v: 0.12 }); [659, 988, 1319, 1976, 2637].forEach((f, i) => tone(d, { type: 'triangle', f, t: 0.1 + i * 0.09, dur: 1.6, v: 0.09 })); } },
  coins: { vol: 0.35, gap: 0.06, fn: () => {}, multi: (d, n = 4) => { for (let i = 0; i < n; i++) tone(d, { type: 'triangle', f: R(2200, 3600), t: i * R(0.03, 0.06), dur: 0.07, v: 0.1 }); } },
  pickup: { vol: 0.4, gap: 0.05, fn: (d, p) => { noise(d, { type: 'lowpass', f: 1000, dur: 0.09, v: 0.35 }); tone(d, { f: 330 * p, f2: 440 * p, dur: 0.08, v: 0.12 }); } },
  equip: { vol: 0.4, gap: 0.05, fn: (d, p) => { tone(d, { type: 'square', f: 640 * p, dur: 0.12, v: 0.04 }); tone(d, { type: 'triangle', f: 1010 * p, dur: 0.15, v: 0.06 }); noise(d, { f: 2200, q: 1.5, dur: 0.08, v: 0.25 }); } },
  potion: { vol: 0.45, gap: 0.2, rev: 0.2, fn: (d) => { for (let i = 0; i < 3; i++) tone(d, { f: 280 + i * 40, f2: 650 + i * 60, t: i * 0.09, dur: 0.08, v: 0.25 }); tone(d, { f: 880, f2: 1320, t: 0.3, a: 0.05, dur: 0.45, v: 0.06 }); } },
  shrine: { vol: 0.55, gap: 0.5, rev: 0.7, fn: (d) => { [220, 277, 330, 440, 554].forEach((f) => tone(d, { type: 'sawtooth', f, a: 0.35, dur: 1.9, v: 0.035, lp: 1400, vib: [5, 2] })); tone(d, { f: 1760, a: 0.4, dur: 1.5, v: 0.03 }); } },
  chest: { vol: 0.45, gap: 0.3, rev: 0.25, fn: (d) => { tone(d, { type: 'sawtooth', f: 85, f2: 150, a: 0.05, dur: 0.4, v: 0.12, lp: 700, vib: [22, 15] }); for (let i = 0; i < 6; i++) tone(d, { type: 'triangle', f: R(2200, 3600), t: 0.35 + i * R(0.03, 0.06), dur: 0.07, v: 0.1 }); } },
  discover: { vol: 0.5, gap: 0.5, rev: 0.6, fn: (d) => { [784, 1175, 1568, 2349].forEach((f, i) => tone(d, { f, t: i * 0.11, dur: 1.2, v: 0.1 })); } },
  teleport: { vol: 0.55, gap: 0.5, rev: 0.6, fn: (d) => { tone(d, { f: 200, f2: 3000, a: 0.1, dur: 0.7, v: 0.15 }); noise(d, { f: 300, f2: 6000, q: 2, a: 0.1, dur: 0.7, v: 0.3 }); [523, 784, 1047].forEach((f, i) => tone(d, { type: 'triangle', f, t: 0.5 + i * 0.07, dur: 0.8, v: 0.08 })); } },
  heartbeat: { vol: 0.55, gap: 0.5, fn: (d) => { tone(d, { f: 58, dur: 0.13, v: 0.8 }); tone(d, { f: 52, t: 0.19, dur: 0.16, v: 0.6 }); } },
  // interfejs
  click: { vol: 0.25, gap: 0.03, fn: (d) => { tone(d, { f: 1100, f2: 800, dur: 0.035, v: 0.2 }); noise(d, { type: 'highpass', f: 4000, dur: 0.02, v: 0.2 }); } },
  open: { vol: 0.3, gap: 0.05, fn: (d) => noise(d, { f: 1400, f2: 600, q: 1.2, a: 0.02, dur: 0.14, v: 0.4 }) },
  close: { vol: 0.3, gap: 0.05, fn: (d) => noise(d, { f: 600, f2: 1400, q: 1.2, a: 0.02, dur: 0.12, v: 0.35 }) },
  passive: { vol: 0.4, gap: 0.05, rev: 0.4, fn: (d, p) => { tone(d, { f: 660 * p, f2: 990 * p, dur: 0.25, v: 0.15 }); tone(d, { type: 'triangle', f: 1320 * p, t: 0.06, dur: 0.5, v: 0.08 }); } },
  skillup: { vol: 0.45, gap: 0.05, rev: 0.4, fn: (d) => { [587, 880, 1175].forEach((f, i) => tone(d, { type: 'triangle', f, t: i * 0.06, dur: 0.5, v: 0.12 })); } },
  error: { vol: 0.3, gap: 0.4, fn: (d) => { tone(d, { type: 'square', f: 150, dur: 0.09, v: 0.06, lp: 900 }); tone(d, { type: 'square', f: 130, t: 0.11, dur: 0.12, v: 0.06, lp: 900 }); } },
  zone: { vol: 0.4, gap: 2, rev: 0.7, fn: (d) => { [196, 294, 392].forEach((f, i) => tone(d, { type: 'triangle', f, a: 0.3, t: i * 0.15, dur: 2.2, v: 0.08 })); } },
};

const lastPlayed = {};
// odtworzenie efektu: pos = {x,y} w świecie (opcjonalnie), o = { vol, pitch, n }
export function sfx(name, pos, o = {}) {
  if (!ac || ac.state !== 'running' || SETTINGS.muted) return;
  const R0 = S[name];
  if (!R0) return;
  const now = ac.currentTime;
  if (lastPlayed[name] && now - lastPlayed[name] < R0.gap) return;
  if (voices >= MAX_VOICES) return;
  let vol = (o.vol ?? 1) * R0.vol;
  let pan = 0;
  if (pos && G.player) {
    const d = dist(pos.x, pos.y, G.player.x, G.player.y);
    vol *= clamp(1 - (d - 4) / 20, 0, 1);
    if (vol < 0.01) return;
    const s = toScreen(pos.x, pos.y);
    pan = clamp((s.x - G.W / 2) / (G.W / 2), -1, 1) * 0.65;
  }
  lastPlayed[name] = now;
  voices++;
  setTimeout(() => voices--, 400);
  const dst = out(sfxBus, vol, pan, R0.rev || 0.08);
  const pitch = o.pitch ?? R(0.92, 1.08);
  if (R0.multi) R0.multi(dst, o.n);
  else R0.fn(dst, pitch);
}

// dźwięk umiejętności gracza (wywoływany w chwili jej wykonania)
const SKILL_SFX = {
  slash: 'swing', cleave: 'heavyswing', whirlhit: 'heavyswing', charge: 'charge', warcry: 'roar', roar: 'roar', holy: 'holy',
  blood: 'blood', quake: 'quake', axe: 'throw', arrow: 'bow', frostarrow: 'bow', stormarrow: 'bow', shadow: 'shadowstep',
  arrowrain: 'arrowrain', star: 'stars', arcane: 'arcane', fireball: 'firecast', firering: 'firering', arcaneblink: 'blink',
  meteor: 'meteorfall', arcaneshield: 'shield', spark: 'spark', ice: 'icecast', lightning: 'zap', frostnova: 'shatter',
  blizzard: 'blizzard', lightningblink: 'stormstep', icearmor: 'shield', whirl: 'heavyswing',
};
export function skillSfx(P, p) {
  let n = SKILL_SFX[P.vis];
  if (P.kind === 'leap') n = 'leap';
  if (n) sfx(n, p, { pitch: n === 'shield' && P.vis === 'icearmor' ? 1.25 : undefined });
  if (P.vis === 'frostarrow') sfx('icecast', p, { vol: 0.5 });
  if (P.vis === 'stormarrow') sfx('spark', p, { vol: 0.8 });
}

export function hitSfx(t, el, crit) {
  const name = el === 'fire' ? 'hit_fire' : el === 'cold' ? 'hit_cold' : el === 'light' ? 'hit_light' : el === 'arcane' ? 'hit_arcane' : 'hit';
  sfx(name, t, { pitch: t.scale ? R(0.9, 1.1) / Math.sqrt(t.scale) : undefined });
  if (crit) sfx('crit', t);
}

// ---------- muzyka generatywna ----------
const PROFILES = {
  town:   { root: 57, scale: [0, 2, 4, 7, 9], step: 0.42, inst: 'pluck', dens: 0.42, drone: 0.035, oct: [0, 12] },
  meadow: { root: 55, scale: [0, 2, 4, 7, 9], step: 0.45, inst: 'pluck', dens: 0.35, drone: 0.04, oct: [0, 12] },
  forest: { root: 52, scale: [0, 2, 3, 7, 8], step: 0.5, inst: 'flute', dens: 0.25, drone: 0.05, oct: [12] },
  swamp:  { root: 50, scale: [0, 1, 5, 7, 8], step: 0.55, inst: 'pluck', dens: 0.22, drone: 0.055, oct: [0], lp: 300 },
  desert: { root: 53, scale: [0, 1, 4, 5, 7, 8, 10], step: 0.4, inst: 'pluck', dens: 0.38, drone: 0.05, oct: [0, 12] },
  snow:   { root: 54, scale: [0, 2, 3, 7, 10], step: 0.6, inst: 'bell', dens: 0.2, drone: 0.045, oct: [12, 24] },
  ash:    { root: 48, scale: [0, 1, 3, 6, 7, 10], step: 0.55, inst: 'horn', dens: 0.22, drone: 0.06, oct: [0], lp: 260 },
  title:  { root: 50, scale: [0, 2, 3, 5, 7, 8, 10], step: 0.62, inst: 'horn', dens: 0.3, drone: 0.06, oct: [0, 12], lp: 380 },
  boss:   { root: 45, scale: [0, 1, 3, 5, 6, 8], step: 0.32, inst: 'horn', dens: 0.3, drone: 0.06, oct: [0, 12], lp: 320 },
};
const MS = { prof: null, profId: null, drone: null, next: 0, step: 0, idx: 2, intensity: 0, boss: false };

function makeDrone(pr) {
  const g = ac.createGain();
  g.gain.value = 0.0001;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = pr.lp || 420;
  lp.Q.value = 2;
  const lfo = ac.createOscillator();
  const lfoG = ac.createGain();
  lfo.frequency.value = 0.06;
  lfoG.gain.value = (pr.lp || 420) * 0.45;
  lfo.connect(lfoG);
  lfoG.connect(lp.frequency);
  const oscs = [lfo];
  [[pr.root - 24, 'sawtooth', 0], [pr.root - 24, 'sawtooth', 9], [pr.root - 17, 'sine', 0], [pr.root - 12, 'triangle', -5]].forEach(([m, type, det]) => {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.value = mtof(m);
    o.detune.value = det;
    o.connect(lp);
    oscs.push(o);
  });
  lp.connect(g);
  g.connect(musicBus);
  const r = ac.createGain();
  r.gain.value = 0.5;
  g.connect(r);
  r.connect(revIn);
  const t = ac.currentTime;
  oscs.forEach((o) => o.start(t));
  g.gain.setTargetAtTime(pr.drone, t, 1.2);
  return { g, oscs };
}

function setProfile(id) {
  if (MS.profId === id) return;
  MS.profId = id;
  MS.prof = PROFILES[id];
  const t = ac.currentTime;
  if (MS.drone) {
    const old = MS.drone;
    old.g.gain.cancelScheduledValues(t);
    old.g.gain.setTargetAtTime(0.0001, t, 1);
    setTimeout(() => old.oscs.forEach((o) => { try { o.stop(); } catch { /* już zatrzymany */ } }), 5000);
  }
  MS.drone = makeDrone(MS.prof);
}

function instNote(inst, f, t, v) {
  const d = out(musicBus, 1, R(-0.4, 0.4), 0.55);
  if (inst === 'pluck') {
    tone(d, { type: 'triangle', f, t, a: 0.004, dur: 1.4, v: v });
    tone(d, { f: f * 2, t, a: 0.003, dur: 0.5, v: v * 0.3 });
  } else if (inst === 'bell') {
    tone(d, { f, t, a: 0.003, dur: 2.6, v: v * 0.9 });
    tone(d, { f: f * 2.76, t, a: 0.002, dur: 1.0, v: v * 0.3 });
    tone(d, { f: f * 5.4, t, a: 0.002, dur: 0.5, v: v * 0.15 });
  } else if (inst === 'flute') {
    tone(d, { f, t, a: 0.18, hold: 0.35, dur: 1.4, v: v * 0.9, vib: [5, f * 0.008] });
  } else if (inst === 'horn') {
    tone(d, { type: 'sawtooth', f, t, a: 0.25, hold: 0.4, dur: 1.7, v: v * 0.7, lp: 700 });
    tone(d, { type: 'sine', f: f / 2, t, a: 0.25, hold: 0.4, dur: 1.7, v: v * 0.4 });
  }
}

function pad(pr, t) {
  const d = out(musicBus, 1, 0, 0.7);
  const deg = [0, 2, 4].map((k) => pr.scale[k % pr.scale.length]);
  for (const s of deg) tone(d, { type: 'triangle', f: mtof(pr.root + s), t, a: 1.2, hold: 1.5, dur: 5, v: 0.022, lp: 1200 });
}

function drums(t, step, k) {
  const d = out(musicBus, 1, 0, 0.25);
  const s = step % 8;
  if (s === 0 || s === 4 || (k > 0.6 && s === 6 && Math.random() < 0.5)) {
    tone(d, { f: 120, f2: 42, t, dur: 0.35, v: 0.5 * k });
  }
  if ((s === 3 || s === 7) && Math.random() < 0.7) {
    tone(d, { f: R(140, 200), f2: 90, t, dur: 0.25, v: 0.25 * k });
    noise(d, { type: 'lowpass', f: 1200, t, dur: 0.12, v: 0.12 * k });
  }
  if (k > 0.35) noise(d, { type: 'highpass', f: 7000, t, dur: 0.04, v: (s % 2 ? 0.03 : 0.05) * k });
}

function updateMusic(profId, combat, boss) {
  setProfile(boss ? 'boss' : profId);
  const pr = MS.prof;
  // intensywność walki
  const target = boss ? 1 : combat;
  MS.intensity += (target - MS.intensity) * (target > MS.intensity ? 0.05 : 0.01);
  const now = ac.currentTime;
  if (MS.next < now) MS.next = now + 0.05;
  while (MS.next < now + 0.3) {
    const t = MS.next - now;
    const st = MS.step++;
    // melodia: błądzenie losowe po skali
    if (Math.random() < pr.dens * (st % 2 === 0 ? 1.3 : 0.6)) {
      MS.idx = clamp(MS.idx + Math.round(R(-2.4, 2.4)), 0, pr.scale.length * pr.oct.length - 1);
      const oi = Math.floor(MS.idx / pr.scale.length);
      const m = pr.root + pr.scale[MS.idx % pr.scale.length] + pr.oct[oi];
      instNote(pr.inst, mtof(m), t, 0.09);
    }
    if (st % 16 === 0 && Math.random() < 0.6) pad(pr, t);
    if (MS.intensity > 0.05) drums(t, st, MS.intensity);
    MS.next += pr.step / 2;
  }
}

// ---------- otoczenie ----------
const AMB = {
  town:   { wind: [450, 0.5, 0.03], ev: ['bird', 'anvil', 'fire'] },
  meadow: { wind: [500, 0.5, 0.045], ev: ['bird', 'bird', 'cricket'] },
  forest: { wind: [330, 0.6, 0.07], ev: ['bird', 'owl', 'creak'] },
  swamp:  { wind: [240, 0.5, 0.05], ev: ['frog', 'frog', 'insect', 'bubble'] },
  desert: { wind: [950, 0.7, 0.13], ev: ['gust', 'hawk'] },
  snow:   { wind: [700, 0.9, 0.17], ev: ['gust', 'icecreak'] },
  ash:    { wind: [190, 0.4, 0.2], ev: ['rumble', 'fire', 'fire'] },
};
const AS = { src: null, filt: null, g: null, next: 0, id: null, sway: 0 };

function ambEvent(kind) {
  const pan = R(-0.9, 0.9);
  const d = out(ambBus, 1, pan, 0.35);
  switch (kind) {
    case 'bird': {
      const b = R(2200, 3400), n = Math.floor(R(2, 5));
      for (let i = 0; i < n; i++) tone(d, { f: b * R(0.95, 1.1), f2: b * R(1.2, 1.5), t: i * R(0.09, 0.14), dur: R(0.05, 0.1), v: 0.035 });
      break;
    }
    case 'owl': tone(d, { f: 390, f2: 360, a: 0.05, dur: 0.35, v: 0.05 }); tone(d, { f: 380, f2: 350, a: 0.05, t: 0.5, dur: 0.5, v: 0.05 }); break;
    case 'creak': tone(d, { type: 'sawtooth', f: 70, f2: 110, a: 0.1, dur: 0.8, v: 0.03, lp: 500, vib: [18, 12] }); break;
    case 'cricket': for (let i = 0; i < 6; i++) tone(d, { f: 4400, t: i * 0.06, dur: 0.035, v: 0.015 }); break;
    case 'frog': { const f = R(80, 140); for (let i = 0; i < 5; i++) tone(d, { type: 'square', f, t: i * 0.055, dur: 0.045, v: 0.05, lp: 600 }); break; }
    case 'insect': tone(d, { f: R(3500, 5000), a: 0.3, dur: 1.4, v: 0.01, vib: [40, 200] }); break;
    case 'bubble': for (let i = 0; i < 3; i++) tone(d, { f: R(200, 400), f2: R(600, 900), t: i * R(0.08, 0.2), dur: 0.06, v: 0.05 }); break;
    case 'gust': noise(d, { f: R(600, 1200), f2: R(300, 600), q: 0.7, a: 0.6, dur: 2.2, v: 0.15 }); break;
    case 'hawk': tone(d, { f: 2600, f2: 1700, a: 0.05, dur: 0.7, v: 0.025, vib: [30, 60] }); break;
    case 'icecreak': for (let i = 0; i < 4; i++) noise(d, { f: R(1500, 3000), q: 6, t: i * R(0.05, 0.12), dur: 0.05, v: 0.06 }); break;
    case 'rumble': tone(d, { f: 38, f2: 30, a: 0.6, dur: 2.5, v: 0.15 }); noise(d, { type: 'lowpass', f: 160, a: 0.6, dur: 2.5, v: 0.2 }); break;
    case 'fire': for (let i = 0; i < 8; i++) noise(d, { type: 'highpass', f: R(1500, 4000), t: R(0, 0.9), dur: 0.015, v: 0.08 }); break;
    case 'anvil': for (let i = 0; i < 3; i++) { tone(d, { type: 'triangle', f: 1870, t: i * 0.55, dur: 0.5, v: 0.025 }); tone(d, { type: 'triangle', f: 2730, t: i * 0.55, dur: 0.3, v: 0.015 }); } break;
  }
}

function updateAmbient(id, dt) {
  const A = AMB[id];
  const t = ac.currentTime;
  if (!AS.src) {
    AS.src = ac.createBufferSource();
    AS.src.buffer = noiseBuf;
    AS.src.loop = true;
    AS.filt = ac.createBiquadFilter();
    AS.filt.type = 'bandpass';
    AS.g = ac.createGain();
    AS.g.gain.value = 0;
    AS.src.connect(AS.filt);
    AS.filt.connect(AS.g);
    AS.g.connect(ambBus);
    AS.src.start();
  }
  // podmuchy: wolne kołysanie głośności i barwy wiatru
  AS.sway += dt * R(0.1, 0.4);
  const sw = 0.6 + 0.4 * Math.sin(AS.sway) * Math.sin(AS.sway * 0.37 + 1);
  AS.filt.frequency.setTargetAtTime(A.wind[0] * (0.8 + sw * 0.4), t, 0.8);
  AS.filt.Q.setTargetAtTime(A.wind[1], t, 0.8);
  AS.g.gain.setTargetAtTime(A.wind[2] * sw, t, 0.8);
  if (t > AS.next) {
    AS.next = t + R(1.5, 5);
    ambEvent(A.ev[Math.floor(Math.random() * A.ev.length)]);
  }
}

// ---------- aktualizacja co klatkę ----------
let hbT = 0;
export function updateAudio(dt) {
  if (!ac || ac.state !== 'running') return;
  const p = G.player;
  if (!p || !G.running) {
    // menu: posępny motyw tytułowy, bez otoczenia
    updateMusic('title', 0, false);
    if (AS.g) AS.g.gain.setTargetAtTime(0, ac.currentTime, 0.5);
    return;
  }
  const si = safeInfo(p.x, p.y);
  const bid = si && si.wp.town ? 'town' : BIOMES[biomeAt(p.x, p.y)].id;
  let aggro = 0, boss = false;
  for (const m of G.monsters) {
    if (m.dead || !m.aggro) continue;
    if (Math.abs(m.x - p.x) > 16 || Math.abs(m.y - p.y) > 16) continue;
    aggro++;
    if (m.boss) boss = true;
  }
  const combat = aggro ? Math.min(1, 0.35 + aggro * 0.08) : 0;
  updateMusic(bid, combat, boss && !p.dead);
  updateAmbient(bid, dt);
  // bicie serca przy niskim życiu
  hbT -= dt;
  if (!p.dead && p.hp / p.maxHp < 0.3 && hbT <= 0) {
    hbT = 0.55 + (p.hp / p.maxHp) * 2;
    sfx('heartbeat');
  }
}
