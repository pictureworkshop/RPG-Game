// Ekran powitalny: animowana scena zmierzchu nad Popielnymi Pustkowiami,
// pięciu bohaterów na skalnej półce przy ognisku, żar i popiół w powietrzu.
import { G } from '../state.js';
import { drawRig, classPreviewLook } from '../rig.js';
import { CLASSES } from '../data/classes.js';
import { fbm } from '../util.js';
import { sfx, initAudio } from '../audio.js';

const TAU = Math.PI * 2;
const BACK = -0.75 * Math.PI; // postać zwrócona plecami do widza

const QUOTES = [
  'Z popiołów starego świata powstanie nowy bohater.',
  'Gdy gaśnie ostatnie ognisko, budzą się Ci, którzy pamiętają.',
  'Pan Popiołów czeka na skraju świata. Nikt nie wraca w jednym kawałku.',
  'Każda blizna to rozdział kroniki. Zapisz swój.',
  'Ogień oczyszcza. Popiół pamięta.',
];

let cv = null, ctx = null, running = false, raf = 0, last = 0, t0 = 0;
let W = 0, H = 0, dpr = 1;
let layers = [], sky = null, clouds = [], embers = [], ash = [], birds = [], stars = [];
let mouse = { x: 0, y: 0, tx: 0, ty: 0 };
let flash = 0, nextFlash = 6, bolt = null;
const heroes = [
  { cls: 'elf', x: 0.355, f: BACK - 0.55, d: 0.0 },
  { cls: 'wizard', x: 0.415, f: BACK - 0.25, d: 0.6 },
  { cls: 'warrior', x: 0.5, f: BACK + 0.05, d: 1.2 },
  { cls: 'orc', x: 0.585, f: BACK + 0.3, d: 1.8 },
  { cls: 'sorceress', x: 0.65, f: BACK + 0.6, d: 2.4 },
];
let heroLooks = null, heroLayer = null, heroCtx = null;

// ---------- tło: start / stop ----------
export function startTitleBg() {
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'titlebg';
    document.body.insertBefore(cv, document.querySelector('#menu'));
    ctx = cv.getContext('2d');
    addEventListener('resize', () => { if (running) resize(); });
    addEventListener('mousemove', (e) => { mouse.tx = e.clientX / innerWidth - 0.5; mouse.ty = e.clientY / innerHeight - 0.5; });
  }
  if (!heroLooks) heroLooks = heroes.map((h) => classPreviewLook(h.cls));
  cv.style.display = 'block';
  document.body.classList.add('titlebg-on');
  if (running) return;
  running = true;
  resize();
  last = performance.now();
  if (!t0) t0 = last;
  const loop = (now) => {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frame(dt, (now - t0) / 1000);
  };
  raf = requestAnimationFrame(loop);
}
export function stopTitleBg() {
  running = false;
  cancelAnimationFrame(raf);
  if (cv) cv.style.display = 'none';
  document.body.classList.remove('titlebg-on');
}

// ---------- ekran „naciśnij dowolny klawisz” ----------
export function showTitle(onDone) {
  startTitleBg();
  const el = document.querySelector('#menu');
  el.style.display = 'flex';
  const q = QUOTES[Math.floor(Math.random() * QUOTES.length)];
  el.innerHTML = `<div class="title-screen">
    <div class="t-emblem"><img src="ikona.svg" alt=""></div>
    <div class="t-pre">Saga Eldmaru</div>
    <h1 class="t-logo" data-text="Kroniki Popiołu">Kroniki Popiołu</h1>
    <div class="t-orn"><span></span><i>✦</i><span></span></div>
    <div class="t-sub">Izometryczne RPG akcji</div>
    <div class="t-quote">„${q}”</div>
    <div class="t-press">— Naciśnij dowolny klawisz —</div>
    <div class="t-foot">5 bohaterów · 6 krain · 1 wielki świat &nbsp;|&nbsp; <b>H</b> sterowanie · <b>\`</b> widok z oczu</div>
  </div>`;
  let done = false;
  const go = (e) => {
    if (done) return;
    if (e && e.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
    done = true;
    if (e && e.stopPropagation) { e.stopPropagation(); e.preventDefault(); }
    removeEventListener('keydown', go, true);
    el.removeEventListener('pointerdown', go);
    initAudio();
    setTimeout(() => sfx('discover'), 30);
    flash = Math.max(flash, 0.35);
    el.querySelector('.title-screen').classList.add('leaving');
    setTimeout(onDone, 650);
  };
  addEventListener('keydown', go, true);
  el.addEventListener('pointerdown', go);
}

// ---------- budowa warstw ----------
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = innerWidth;
  H = innerHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  cv.style.width = W + 'px';
  cv.style.height = H + 'px';
  buildSky();
  buildLayers();
  buildClouds();
  const area = (W * H) / (1280 * 800);
  embers = Array.from({ length: Math.round(90 * area) }, () => newEmber(true));
  ash = Array.from({ length: Math.round(120 * area) }, () => newAsh(true));
  stars = Array.from({ length: Math.round(160 * area) }, () => ({ x: Math.random() * W, y: Math.random() * H * 0.45, r: Math.random() * 1.2 + 0.3, p: Math.random() * TAU }));
  birds = [];
  heroLayer = document.createElement('canvas');
  heroLayer.width = cv.width;
  heroLayer.height = cv.height;
  heroCtx = heroLayer.getContext('2d');
}
const HOR = () => H * 0.6; // linia horyzontu

function buildSky() {
  sky = document.createElement('canvas');
  sky.width = cv.width;
  sky.height = cv.height;
  const c = sky.getContext('2d');
  c.scale(dpr, dpr);
  const g = c.createLinearGradient(0, 0, 0, HOR() + 40);
  g.addColorStop(0, '#0c0714');
  g.addColorStop(0.35, '#2a1028');
  g.addColorStop(0.62, '#6a1e24');
  g.addColorStop(0.85, '#c4482a');
  g.addColorStop(1, '#f08a3a');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}

// grzbiety gór: [wysokość bazowa, amplituda, częstotliwość, kolor, mgła, głębia paralaksy]
const LAYERS = [
  [0.47, 0.13, 2.2, '#4a2030', 'rgba(220,90,50,0.35)', 0.15],
  [0.53, 0.12, 3.4, '#2e1220', 'rgba(170,60,40,0.3)', 0.3],
  [0.62, 0.09, 5.0, '#1a0a12', 'rgba(120,40,30,0.25)', 0.55],
];
function buildLayers() {
  layers = LAYERS.map(([base, amp, freq, col, fog, depth], li) => {
    const m = 60;
    const c = document.createElement('canvas');
    c.width = (W + m * 2) * dpr;
    c.height = cv.height;
    const x = c.getContext('2d');
    x.scale(dpr, dpr);
    const pts = [];
    for (let i = 0; i <= W + m * 2; i += 4) {
      const u = i / (W + m * 2);
      const n = fbm(u * freq, li * 7.3, 911 + li, 4);
      const jag = Math.abs(Math.sin(u * freq * 9.7 + li)) * 0.012;
      pts.push([i, H * (base - (n - 0.35) * amp * 2.2 - jag)]);
    }
    x.beginPath();
    x.moveTo(0, H);
    for (const [px, py] of pts) x.lineTo(px, py);
    x.lineTo(W + m * 2, H);
    x.closePath();
    x.fillStyle = col;
    x.fill();
    // mgła u podnóża
    x.globalCompositeOperation = 'source-atop';
    const g = x.createLinearGradient(0, H * (base - amp), 0, H * (base + 0.12));
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, fog);
    x.fillStyle = g;
    x.fillRect(0, 0, W + m * 2, H);
    // oświetlone krawędzie grzbietu
    x.globalCompositeOperation = 'source-over';
    x.strokeStyle = li === 0 ? 'rgba(255,140,80,0.22)' : 'rgba(255,110,60,0.12)';
    x.lineWidth = 1.5;
    x.beginPath();
    pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
    x.stroke();
    // ruiny zamku na środkowej warstwie
    if (li === 1) {
      const cxp = (W + m * 2) * 0.24;
      const top = pts[Math.round(cxp / 4)][1];
      drawCastle(x, cxp, top + 4, H * 0.0011, col);
      layerCastle = { x: cxp, y: top + 4, s: H * 0.0011 };
    }
    return { c, depth, m };
  });
}
let layerCastle = null;
function drawCastle(x, cx, base, s, col) {
  x.fillStyle = col;
  const r = (px, py, w, h) => x.fillRect(cx + px * s, base - (py + h) * s, w * s, h * s);
  r(-60, 0, 120, 40);
  r(-70, 0, 26, 110);
  r(44, 0, 26, 85);
  r(-14, 0, 30, 150);
  r(-34, 0, 70, 60);
  // blanki
  for (let i = 0; i < 4; i++) { r(-70 + i * 7, 110, 4, 8); r(44 + i * 7, 85, 4, 8); r(-14 + i * 8, 150, 5, 9); }
  // ułamana wieża
  x.beginPath();
  x.moveTo(cx + 90 * s, base);
  x.lineTo(cx + 90 * s, base - 70 * s);
  x.lineTo(cx + 100 * s, base - 95 * s);
  x.lineTo(cx + 108 * s, base - 76 * s);
  x.lineTo(cx + 114 * s, base - 82 * s);
  x.lineTo(cx + 114 * s, base);
  x.fill();
}

function buildClouds() {
  clouds = [];
  for (let i = 0; i < 7; i++) {
    const w = W * (0.35 + Math.random() * 0.4), h = H * (0.03 + Math.random() * 0.04);
    const c = document.createElement('canvas');
    c.width = Math.ceil(w);
    c.height = Math.ceil(h * 3);
    const x = c.getContext('2d');
    for (let k = 0; k < 14; k++) {
      const rr = h * (0.6 + Math.random() * 0.8), px = rr + Math.random() * (w - rr * 2), py = h * 1.5 + (Math.random() - 0.5) * h;
      const g = x.createRadialGradient(px, py, 0, px, py, rr);
      const lit = Math.random() < 0.5;
      g.addColorStop(0, lit ? 'rgba(200,80,60,0.18)' : 'rgba(60,20,40,0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      x.fillRect(px - rr, py - rr, rr * 2, rr * 2);
    }
    clouds.push({ c, x: Math.random() * W * 1.4 - W * 0.2, y: H * (0.08 + Math.random() * 0.38), v: 4 + Math.random() * 8, d: 0.05 + i * 0.02 });
  }
}

function newEmber(init) {
  return { x: W * (0.2 + Math.random() * 0.8), y: init ? Math.random() * H : H + 10, vx: -8 - Math.random() * 18, vy: -(18 + Math.random() * 40), r: 0.8 + Math.random() * 2, life: 0, max: 4 + Math.random() * 6, p: Math.random() * TAU };
}
function newAsh(init) {
  return { x: Math.random() * W * 1.2, y: init ? Math.random() * H : -10, vx: -10 - Math.random() * 14, vy: 12 + Math.random() * 20, r: 0.8 + Math.random() * 1.6, p: Math.random() * TAU, rot: Math.random() * TAU };
}
// iskra z ogniska
function fireEmber() {
  const f = firePos();
  return { x: f.x + (Math.random() - 0.5) * 14, y: f.y - 10, vx: -6 - Math.random() * 14, vy: -(40 + Math.random() * 50), r: 0.8 + Math.random() * 1.4, life: 0, max: 1.5 + Math.random() * 2.5, p: Math.random() * TAU };
}
const cliffY = () => H * 0.865;
const firePos = () => ({ x: W * 0.5 + mouse.x * -42, y: cliffY() + 6 });

// ---------- klatka ----------
function frame(dt, t) {
  if (!G.running) G.time = (G.time || 0) + dt; // powiewanie peleryn w szkielecie postaci
  mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 2);
  mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 2);
  const c = ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(sky, 0, 0);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  // gwiazdy
  for (const s of stars) {
    const a = 0.25 + 0.35 * Math.sin(t * 1.3 + s.p);
    c.fillStyle = `rgba(255,235,220,${a * (1 - s.y / (H * 0.45))})`;
    c.fillRect(s.x - mouse.x * 6, s.y - mouse.y * 4, s.r, s.r);
  }
  // słońce za górami
  const sx = W * 0.66 - mouse.x * 10, sy = H * 0.43 - mouse.y * 6, sr = H * 0.11;
  let g = c.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 4.2);
  g.addColorStop(0, 'rgba(255,150,70,0.45)');
  g.addColorStop(1, 'rgba(255,80,40,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  g = c.createRadialGradient(sx, sy - sr * 0.2, 0, sx, sy, sr);
  g.addColorStop(0, '#fff0c0');
  g.addColorStop(0.5, '#ffb060');
  g.addColorStop(1, '#e8502a');
  c.fillStyle = g;
  c.beginPath();
  c.arc(sx, sy, sr, 0, TAU);
  c.fill();
  // pasy na tarczy słońca
  c.fillStyle = 'rgba(120,30,30,0.25)';
  for (let i = 0; i < 4; i++) c.fillRect(sx - sr, sy + sr * (0.2 + i * 0.18), sr * 2, sr * 0.05);
  // chmury
  for (const cl of clouds) {
    cl.x -= cl.v * dt;
    if (cl.x + cl.c.width < -W * 0.1) { cl.x = W * 1.1; }
    c.drawImage(cl.c, cl.x - mouse.x * cl.d * 200, cl.y - cl.c.height / 2 - mouse.y * cl.d * 60);
  }
  // błyskawica w oddali
  nextFlash -= dt;
  if (nextFlash <= 0) {
    nextFlash = 7 + Math.random() * 10;
    flash = 0.55;
    const bx = W * (0.08 + Math.random() * 0.3);
    bolt = { pts: [[bx, H * 0.12]], t: 0.22 };
    let x = bx, y = H * 0.12;
    while (y < H * 0.48) { x += (Math.random() - 0.5) * 40; y += 14 + Math.random() * 22; bolt.pts.push([x, y]); }
    if (Math.random() < 0.6) setTimeout(() => sfx('quake', null, { vol: 0.25, pitch: 0.5 }), 600 + Math.random() * 900);
  }
  if (bolt) {
    bolt.t -= dt;
    c.strokeStyle = `rgba(255,230,255,${Math.max(0, bolt.t * 4)})`;
    c.lineWidth = 2;
    c.beginPath();
    bolt.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
    if (bolt.t <= 0) bolt = null;
  }
  // góry (paralaksa za kursorem)
  layers.forEach((L, i) => {
    const ox = -L.m - mouse.x * L.depth * 120, oy = -mouse.y * L.depth * 30;
    c.drawImage(L.c, ox, oy, L.c.width / dpr, L.c.height / dpr);
    if (i === 1 && layerCastle) {
      // migające okno w ruinach
      const fl = 0.6 + Math.sin(t * 7) * 0.15 + Math.sin(t * 13.1) * 0.1;
      const wx = layerCastle.x + ox + 1 * layerCastle.s, wy = layerCastle.y + oy - 110 * layerCastle.s;
      c.fillStyle = `rgba(255,170,60,${fl})`;
      c.fillRect(wx, wy, 5 * layerCastle.s * 1.6, 12 * layerCastle.s * 1.4);
      const gg = c.createRadialGradient(wx, wy, 0, wx, wy, 22);
      gg.addColorStop(0, `rgba(255,150,60,${fl * 0.35})`);
      gg.addColorStop(1, 'rgba(255,150,60,0)');
      c.fillStyle = gg;
      c.fillRect(wx - 22, wy - 22, 44, 44);
    }
    if (i === 1) drawBirds(c, dt, t);
  });
  // łuna ognia w dolinie
  g = c.createLinearGradient(0, H * 0.7, 0, H);
  g.addColorStop(0, 'rgba(255,90,30,0)');
  g.addColorStop(1, `rgba(255,90,30,${0.22 + Math.sin(t * 0.8) * 0.04})`);
  c.fillStyle = g;
  c.fillRect(0, H * 0.7, W, H * 0.3);
  drawCliff(c, t);
  drawHeroes(c, t);
  drawFire(c, t, dt);
  drawParticles(c, dt, t);
  // błysk
  if (flash > 0) {
    c.fillStyle = `rgba(255,220,240,${flash * 0.35})`;
    c.fillRect(0, 0, W, H);
    flash = Math.max(0, flash - dt * 2.2);
  }
  // winieta
  g = c.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.8);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.75)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}

function drawCliff(c, t) {
  const y0 = cliffY(), ox = -mouse.x * 42, oy = -mouse.y * 12;
  c.save();
  c.translate(ox, oy);
  c.fillStyle = '#0d0608';
  c.beginPath();
  c.moveTo(-60, H + 20);
  c.lineTo(-60, y0 + 20);
  for (let x = -60; x <= W + 60; x += 12) {
    const u = x / W;
    const edge = Math.abs(u - 0.5) < 0.24 ? 0 : (Math.abs(u - 0.5) - 0.24) * H * 0.35;
    c.lineTo(x, y0 + edge + Math.sin(x * 0.09) * 2.5 + Math.sin(x * 0.023) * 6);
  }
  c.lineTo(W + 60, H + 20);
  c.closePath();
  c.fill();
  // poświata ogniska na skale
  const f = { x: W * 0.5, y: y0 + 6 };
  const fl = 0.85 + Math.sin(t * 11) * 0.06 + Math.sin(t * 17.3) * 0.05;
  c.globalCompositeOperation = 'source-atop';
  const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, H * 0.35 * fl);
  g.addColorStop(0, 'rgba(255,140,60,0.35)');
  g.addColorStop(1, 'rgba(255,140,60,0)');
  c.fillStyle = g;
  c.fillRect(0, y0 - 20, W, H);
  c.globalCompositeOperation = 'source-over';
  // sztandar wbity w skałę
  const px = W * 0.74, top = y0 - H * 0.3;
  c.strokeStyle = '#1a1010';
  c.lineWidth = 4;
  c.beginPath(); c.moveTo(px, y0 + 4); c.lineTo(px, top); c.stroke();
  c.fillStyle = '#c9a94a';
  c.beginPath(); c.arc(px, top - 3, 4, 0, TAU); c.fill();
  const fw = H * 0.12, fh = H * 0.16;
  c.beginPath();
  c.moveTo(px, top + 4);
  const seg = 14;
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    c.lineTo(px - u * fw, top + 4 + Math.sin(t * 3.2 - u * 5) * u * 7);
  }
  for (let i = seg; i >= 0; i--) {
    const u = i / seg;
    const cut = i === seg ? fh * 0.75 : fh;
    c.lineTo(px - u * fw, top + 4 + cut + Math.sin(t * 3.2 - u * 5 + 0.4) * u * 7);
  }
  c.closePath();
  const fg = c.createLinearGradient(px - fw, 0, px, 0);
  fg.addColorStop(0, '#4a0c0c');
  fg.addColorStop(1, '#8a1a16');
  c.fillStyle = fg;
  c.fill();
  // herb: miecz w płomieniu
  const ex = px - fw * 0.48, ey = top + 4 + fh * 0.45 + Math.sin(t * 3.2 - 2.4) * 3.4;
  c.fillStyle = 'rgba(230,140,40,0.85)';
  c.beginPath(); c.ellipse(ex, ey, fw * 0.2, fh * 0.26, 0, 0, TAU); c.fill();
  c.strokeStyle = '#e8dcc0';
  c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(ex, ey - fh * 0.24); c.lineTo(ex, ey + fh * 0.22); c.stroke();
  c.beginPath(); c.moveTo(ex - fw * 0.12, ey + fh * 0.1); c.lineTo(ex + fw * 0.12, ey + fh * 0.1); c.stroke();
  c.restore();
}

function drawHeroes(c, t) {
  if (!heroLooks) return;
  const hc = heroCtx;
  hc.setTransform(1, 0, 0, 1, 0, 0);
  hc.clearRect(0, 0, heroLayer.width, heroLayer.height);
  hc.setTransform(dpr, 0, 0, dpr, 0, 0);
  const y0 = cliffY() + 2 - mouse.y * 12, sc = (H * 0.2) / 42;
  heroes.forEach((h, i) => {
    const x = W * h.x - mouse.x * 42;
    const k = CLASSES[h.cls].look.scale || 1;
    drawRig(hc, x, y0 + (i % 2) * 3, sc * k, h.f + Math.sin(t * 0.4 + h.d) * 0.08, { state: 'idle', t: t + h.d }, heroLooks[i]);
  });
  // przyciemnienie pod światło zachodu + czerwone obrysy od strony ogniska
  hc.setTransform(1, 0, 0, 1, 0, 0);
  hc.globalCompositeOperation = 'source-atop';
  const g = hc.createLinearGradient(0, (y0 - H * 0.25) * dpr, 0, y0 * dpr);
  g.addColorStop(0, 'rgba(40,14,22,0.55)');
  g.addColorStop(1, 'rgba(10,4,8,0.72)');
  hc.fillStyle = g;
  hc.fillRect(0, 0, heroLayer.width, heroLayer.height);
  const fp = firePos();
  const fl = 0.85 + Math.sin(t * 11) * 0.06;
  const rg = hc.createRadialGradient(fp.x * dpr, fp.y * dpr, 0, fp.x * dpr, fp.y * dpr, H * 0.32 * dpr * fl);
  rg.addColorStop(0, 'rgba(255,140,60,0.4)');
  rg.addColorStop(1, 'rgba(255,140,60,0)');
  hc.fillStyle = rg;
  hc.fillRect(0, 0, heroLayer.width, heroLayer.height);
  hc.globalCompositeOperation = 'source-over';
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(heroLayer, 0, 0);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawFire(c, t) {
  const f = firePos();
  const fy = f.y - mouse.y * 12;
  const fl = 0.85 + Math.sin(t * 11) * 0.06 + Math.sin(t * 17.3) * 0.05;
  let g = c.createRadialGradient(f.x, fy - 10, 0, f.x, fy - 10, H * 0.2 * fl);
  g.addColorStop(0, 'rgba(255,160,70,0.42)');
  g.addColorStop(1, 'rgba(255,100,40,0)');
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = g;
  c.fillRect(f.x - H * 0.2, fy - H * 0.2, H * 0.4, H * 0.4);
  // języki ognia
  for (let i = 0; i < 9; i++) {
    const ph = (t * 1.7 + i / 9) % 1;
    const x = f.x + Math.sin(i * 2.3 + t * 4) * 6 * (1 - ph);
    const y = fy - 4 - ph * H * 0.075;
    const r = H * 0.026 * (1 - ph) + 3;
    g = c.createRadialGradient(x, y, 0, x, y, r * 2);
    g.addColorStop(0, `rgba(255,240,180,${0.9 * (1 - ph)})`);
    g.addColorStop(0.4, `rgba(255,140,40,${0.7 * (1 - ph)})`);
    g.addColorStop(1, 'rgba(255,60,20,0)');
    c.fillStyle = g;
    c.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
  }
  c.globalCompositeOperation = 'source-over';
  // polana
  c.strokeStyle = '#2a1408';
  c.lineWidth = 6;
  c.lineCap = 'round';
  for (const a of [-0.5, 0.5]) { c.beginPath(); c.moveTo(f.x - 20, fy + 6 - a * 8); c.lineTo(f.x + 20, fy + 6 + a * 8); c.stroke(); }
  // kamienie wokół ogniska
  c.fillStyle = '#1e1214';
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; c.beginPath(); c.ellipse(f.x + Math.cos(a) * 30, fy + 8 + Math.sin(a) * 7, 7, 4.5, 0, 0, TAU); c.fill(); }
}

function drawParticles(c, dt, t) {
  // popiół (opada)
  for (const a of ash) {
    a.x += (a.vx - 8 + Math.sin(t * 0.7 + a.p) * 6) * dt;
    a.y += a.vy * dt;
    a.rot += dt;
    if (a.y > H + 10 || a.x < -10) Object.assign(a, newAsh(false));
    c.fillStyle = 'rgba(190,175,170,0.55)';
    c.fillRect(a.x, a.y, a.r * (1 + Math.sin(a.rot) * 0.5), a.r);
  }
  // żar (unosi się)
  if (Math.random() < dt * 12) embers.push(fireEmber());
  c.globalCompositeOperation = 'lighter';
  for (let i = embers.length - 1; i >= 0; i--) {
    const e = embers[i];
    e.life += dt;
    e.x += (e.vx + Math.sin(t * 2 + e.p) * 10) * dt;
    e.y += e.vy * dt;
    const k = 1 - e.life / e.max;
    if (k <= 0 || e.y < -10) {
      if (embers.length > 160) embers.splice(i, 1);
      else Object.assign(e, newEmber(false));
      continue;
    }
    const a = k * (0.6 + 0.4 * Math.sin(t * 9 + e.p));
    const r = e.r * 3;
    const g = c.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
    g.addColorStop(0, `rgba(255,220,140,${a})`);
    g.addColorStop(0.4, `rgba(255,120,40,${a * 0.6})`);
    g.addColorStop(1, 'rgba(255,80,20,0)');
    c.fillStyle = g;
    c.fillRect(e.x - r, e.y - r, r * 2, r * 2);
  }
  c.globalCompositeOperation = 'source-over';
}

function drawBirds(c, dt, t) {
  if (Math.random() < dt * 0.12 && birds.length < 6) {
    const n = 2 + Math.floor(Math.random() * 4), y = H * (0.2 + Math.random() * 0.2);
    for (let i = 0; i < n; i++) birds.push({ x: -20 - i * 26, y: y + (Math.random() - 0.5) * 30, v: 40 + Math.random() * 15, p: Math.random() * TAU, s: 4 + Math.random() * 2 });
  }
  c.strokeStyle = 'rgba(20,8,12,0.85)';
  c.lineWidth = 1.6;
  for (let i = birds.length - 1; i >= 0; i--) {
    const b = birds[i];
    b.x += b.v * dt;
    b.y += Math.sin(t * 0.8 + b.p) * 4 * dt;
    if (b.x > W + 40) { birds.splice(i, 1); continue; }
    const w = Math.sin(t * 9 + b.p) * b.s * 0.8;
    c.beginPath();
    c.moveTo(b.x - b.s, b.y - w);
    c.quadraticCurveTo(b.x - b.s * 0.4, b.y - w * 0.3, b.x, b.y);
    c.quadraticCurveTo(b.x + b.s * 0.4, b.y - w * 0.3, b.x + b.s, b.y - w);
    c.stroke();
  }
}
