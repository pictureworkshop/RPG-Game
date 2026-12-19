// Pogoda i drobinki w powietrzu zależne od krainy (rysowane w przestrzeni ekranu)
import { G } from './state.js';
import { w2s } from './iso.js';
import { BIOMES, biomeAt, safeInfo } from './world.js';
import { SETTINGS } from './audio.js';

const BIOME_TYPES = {
  town: ['motes'], meadow: ['motes'], forest: ['leaves', 'firefly'], swamp: ['firefly', 'fog'],
  desert: ['sand'], snow: ['snow'], ash: ['ash', 'embers'],
};
// liczba drobinek na ekran 1920x1080
const COUNT = { motes: 45, leaves: 34, firefly: 26, fog: 8, sand: 80, snow: 380, ash: 200, embers: 55 };
const LEAF_COLS = ['#8a6a2a', '#6a7a2a', '#9a4a1a', '#5a6a2a', '#7a5020'];

const parts = [];
const weight = {};
let lastCam = null, lastT = 0;
let sprites = null;

function makeSprites() {
  const glow = (col, size) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, col[0]);
    g.addColorStop(0.35, col[1]);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, size, size);
    return c;
  };
  sprites = {
    firefly: glow(['rgba(240,255,170,1)', 'rgba(170,230,60,0.35)'], 32),
    ember: glow(['rgba(255,230,150,1)', 'rgba(255,110,20,0.4)'], 24),
    fog: glow(['rgba(190,205,170,0.55)', 'rgba(170,190,150,0.25)'], 256),
  };
}

function spawn(type, W, H, anywhere) {
  const p = { type, age: 0, dz: 0.6 + Math.random() * 0.7, ph: Math.random() * 6.28, die: false };
  p.x = Math.random() * W;
  p.y = anywhere ? Math.random() * H : -20;
  switch (type) {
    case 'snow': p.vy = 45 + Math.random() * 50; p.s = 1.6 + Math.random() * 2.6; break;
    case 'ash': p.vy = 18 + Math.random() * 25; p.s = 1.2 + Math.random() * 2.2; p.c = Math.random() < 0.5 ? '#c0b6b0' : '#8a807a'; break;
    case 'embers': p.y = anywhere ? Math.random() * H : H + 20; p.vy = -(25 + Math.random() * 45); p.s = 6 + Math.random() * 8; break;
    case 'sand': p.x = anywhere ? Math.random() * W : -40; p.y = Math.random() * H; p.vx = 380 + Math.random() * 320; p.vy = 25 + Math.random() * 40; p.len = 12 + Math.random() * 26; break;
    case 'leaves': p.vy = 22 + Math.random() * 26; p.s = 2.5 + Math.random() * 2.5; p.c = LEAF_COLS[Math.floor(Math.random() * LEAF_COLS.length)]; p.rot = Math.random() * 6.28; p.spin = 1 + Math.random() * 3; break;
    case 'firefly': p.y = Math.random() * H; p.vx = 0; p.vy = 0; p.s = 14 + Math.random() * 10; break;
    case 'fog': p.y = Math.random() * H; p.x = anywhere ? Math.random() * W : -300; p.vx = 6 + Math.random() * 10; p.s = 260 + Math.random() * 260; break;
    case 'motes': p.y = Math.random() * H; p.vy = -4 - Math.random() * 8; p.vx = 4 + Math.random() * 8; p.s = 1 + Math.random() * 1.6; break;
  }
  parts.push(p);
}

function currentTypes() {
  const p = G.player;
  if (!p) return [];
  const si = safeInfo(p.x, p.y);
  const id = si && si.wp.town ? 'town' : BIOMES[biomeAt(p.x, p.y)].id;
  return BIOME_TYPES[id] || [];
}

export function drawWeather(ctx) {
  if (!sprites) makeSprites();
  const now = performance.now() / 1000;
  const dt = Math.min(0.05, lastT ? now - lastT : 0.016);
  lastT = now;
  const { W, H } = G;
  if (!SETTINGS.weather) { parts.length = 0; return; }
  // przesunięcie kamery -> paralaksa
  const cs = w2s(G.cam.x, G.cam.y);
  const camPx = { x: cs.x * G.cam.zoom, y: cs.y * G.cam.zoom };
  const dcx = lastCam ? camPx.x - lastCam.x : 0, dcy = lastCam ? camPx.y - lastCam.y : 0;
  lastCam = camPx;
  const big = Math.abs(dcx) > 300 || Math.abs(dcy) > 300; // teleport

  // wagi typów (płynne przejścia między krainami)
  const want = currentTypes();
  for (const t in COUNT) {
    const target = want.includes(t) ? 1 : 0;
    weight[t] = (weight[t] || 0) + (target - (weight[t] || 0)) * Math.min(1, dt * 0.6);
  }
  const area = (W * H) / (1920 * 1080);
  const counts = {};
  for (const p of parts) if (!p.die) counts[p.type] = (counts[p.type] || 0) + 1;
  for (const t in COUNT) {
    const desired = Math.round(COUNT[t] * area * weight[t]);
    let have = counts[t] || 0;
    let spawnN = Math.min(6, desired - have);
    for (let i = 0; i < spawnN; i++) spawn(t, W, H, true);
    if (have > desired) {
      for (const p of parts) {
        if (have <= desired) break;
        if (p.type === t && !p.die) { p.die = true; p.dieT = 0; have--; }
      }
    }
  }

  const t = now;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.age += dt;
    if (p.die) { p.dieT += dt; if (p.dieT > 1.2) { parts.splice(i, 1); continue; } }
    if (!big) { p.x -= dcx * p.dz; p.y -= dcy * p.dz; }
    switch (p.type) {
      case 'snow': p.y += p.vy * p.dz * dt; p.x += (14 + Math.sin(t * 1.3 + p.ph) * 22) * p.dz * dt; break;
      case 'ash': p.y += p.vy * p.dz * dt; p.x += (10 + Math.sin(t * 0.9 + p.ph) * 18) * dt; break;
      case 'embers': p.y += p.vy * dt; p.x += Math.sin(t * 2 + p.ph) * 20 * dt; break;
      case 'sand': p.x += p.vx * p.dz * dt; p.y += p.vy * p.dz * dt; break;
      case 'leaves': p.y += p.vy * p.dz * dt; p.x += (18 + Math.sin(t * 1.1 + p.ph) * 34) * p.dz * dt; p.rot += p.spin * dt; break;
      case 'firefly':
        p.vx += (Math.random() - 0.5) * 60 * dt; p.vy += (Math.random() - 0.5) * 60 * dt;
        p.vx *= 0.98; p.vy *= 0.98;
        p.x += p.vx * dt; p.y += p.vy * dt; break;
      case 'fog': p.x += p.vx * dt; break;
      case 'motes': p.x += (p.vx + Math.sin(t * 0.7 + p.ph) * 6) * dt; p.y += (p.vy + Math.cos(t * 0.5 + p.ph) * 5) * dt; break;
    }
    // zawijanie na krawędziach
    const m = p.type === 'fog' ? p.s : 40;
    if (p.x < -m) p.x += W + m * 2;
    else if (p.x > W + m) p.x -= W + m * 2;
    if (p.y < -m) p.y += H + m * 2;
    else if (p.y > H + m) p.y -= H + m * 2;
  }

  // rysowanie
  for (const p of parts) {
    let a = Math.min(1, p.age * 1.5) * weight[p.type];
    if (p.die) a *= Math.max(0, 1 - p.dieT / 1.2);
    if (a <= 0.01) continue;
    switch (p.type) {
      case 'snow':
        ctx.globalAlpha = a * 0.5;
        ctx.fillStyle = '#5a6a88';
        ctx.fillRect(p.x + 1, p.y + 1, p.s * p.dz, p.s * p.dz);
        ctx.globalAlpha = a * 0.95;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(p.x, p.y, p.s * p.dz, p.s * p.dz);
        break;
      case 'ash':
        ctx.globalAlpha = a * 0.85;
        ctx.fillStyle = p.c;
        ctx.fillRect(p.x, p.y, p.s, p.s * 0.7);
        break;
      case 'embers': {
        const fl = 0.6 + 0.4 * Math.sin(t * 9 + p.ph * 5);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * fl;
        ctx.drawImage(sprites.ember, p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
        ctx.globalCompositeOperation = 'source-over';
        break;
      }
      case 'sand':
        ctx.globalAlpha = a * 0.45 * p.dz;
        ctx.strokeStyle = '#e8cc90';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.len, p.y - p.len * 0.08);
        ctx.stroke();
        break;
      case 'leaves':
        ctx.globalAlpha = a * 0.85;
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.s, Math.max(0.4, Math.abs(Math.cos(p.rot)) * p.s * 0.55), p.rot * 0.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'firefly': {
        const pulse = Math.max(0, Math.sin(t * 1.7 + p.ph * 3));
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * pulse * 0.9;
        ctx.drawImage(sprites.firefly, p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
        ctx.globalCompositeOperation = 'source-over';
        break;
      }
      case 'fog':
        ctx.globalAlpha = a * 0.16;
        ctx.drawImage(sprites.fog, p.x - p.s, p.y - p.s * 0.45, p.s * 2, p.s * 0.9);
        break;
      case 'motes':
        ctx.globalAlpha = a * (0.25 + 0.2 * Math.sin(t * 2 + p.ph));
        ctx.fillStyle = '#fff2c0';
        ctx.fillRect(p.x, p.y, p.s, p.s);
        break;
    }
  }
  ctx.globalAlpha = 1;
  // pustynny pył: lekka mgiełka
  if ((weight.sand || 0) > 0.01) {
    ctx.fillStyle = `rgba(210,170,100,${0.07 * weight.sand})`;
    ctx.fillRect(0, 0, W, H);
  }
}
