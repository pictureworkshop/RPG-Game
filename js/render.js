// Renderowanie świata
import { G, CHUNK } from './state.js';
import { w2s, fromScreen, toScreen, HW, HH, RX, RY } from './iso.js';
import { getChunk, chunkCanvasReady, renderChunkCanvas, STRUCTURES, HOUSES, BIOMES, biomeAt, T } from './world.js';
import { drawHumanoid, drawMonster, drawDecor, drawStructure, drawHouseBack, drawHouseFront, drawFurniture, playerLook, playerRigLook, playerAnim, shadow, roundRect } from './figures.js';
import { drawRig, legacyLook } from './rig.js';
import { rarityColor } from './items.js';
import { shrineType } from './loot.js';
import { rgba, shade, clamp, fmt } from './util.js';
import { SETTINGS } from './audio.js';
import { drawWeather } from './weather.js';
import { renderFPV, drawFpvOverlay } from './fpv.js';

const TAU = Math.PI * 2;

export function render() {
  const { ctx, W, H, cam, dpr } = G;
  const z = cam.zoom;
  // widok z oczu postaci: świat rysuje WebGL, tu tylko nakładka
  if (G.fpv && G.fpv.on && renderFPV()) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawFpvOverlay(ctx);
    drawWeather(ctx);
    drawHurt(ctx);
    drawGearPreview();
    return;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#07080b';
  ctx.fillRect(0, 0, W, H);
  let shx = 0, shy = 0;
  if (G.shake > 0 && SETTINGS.shake) {
    shx = (Math.random() - 0.5) * G.shake * 30;
    shy = (Math.random() - 0.5) * G.shake * 30;
  }
  const cs = w2s(cam.x, cam.y);
  const ox = W / 2 - cs.x * z + shx, oy = H / 2 - cs.y * z + shy;
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy);
  // widoczny obszar w pikselach izometrycznych
  const vx0 = -ox / z, vy0 = -oy / z, vx1 = (W - ox) / z, vy1 = (H - oy) / z;
  const inView = (sx, sy, m = 80) => sx > vx0 - m && sx < vx1 + m && sy > vy0 - m && sy < vy1 + m * 1.6;

  // zakres chunków
  const corners = [fromScreen(0, 0), fromScreen(W, 0), fromScreen(0, H), fromScreen(W, H)];
  let wx0 = 1e9, wy0 = 1e9, wx1 = -1e9, wy1 = -1e9;
  for (const c of corners) { wx0 = Math.min(wx0, c.x); wy0 = Math.min(wy0, c.y); wx1 = Math.max(wx1, c.x); wy1 = Math.max(wy1, c.y); }
  const cx0 = Math.floor(wx0 / CHUNK) - 1, cy0 = Math.floor(wy0 / CHUNK) - 1;
  const cx1 = Math.floor(wx1 / CHUNK) + 1, cy1 = Math.floor(wy1 / CHUNK) + 1;
  let budget = 4;
  const visChunks = [];
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const o = w2s(cx * CHUNK, cy * CHUNK);
      const left = o.x - CHUNK * HW, top = o.y;
      if (left > vx1 || left + CHUNK * 64 < vx0 || top > vy1 + 80 || top + CHUNK * 32 < vy0 - 80) continue;
      visChunks.push([cx, cy]);
      let cv = chunkCanvasReady(cx, cy);
      if (!cv && budget > 0) { cv = renderChunkCanvas(cx, cy); budget--; }
      if (cv) ctx.drawImage(cv, left, top);
      else {
        // zastępczy romb
        const c = getChunk(cx, cy);
        ctx.fillStyle = BIOMES[c.biome[136]].ground;
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(o.x + CHUNK * HW, o.y + CHUNK * HH);
        ctx.lineTo(o.x, o.y + CHUNK * HH * 2);
        ctx.lineTo(o.x - CHUNK * HW, o.y + CHUNK * HH);
        ctx.fill();
      }
    }
  }
  drawDecals(ctx, inView);
  // animowana ciecz (połysk)
  drawGroundEffects(ctx, inView);
  drawGroundItems(ctx, inView);

  // obiekty do sortowania
  const list = [];
  for (const [cx, cy] of visChunks) {
    const c = getChunk(cx, cy);
    for (const d of c.decor) {
      const s = w2s(d.x, d.y);
      if (!inView(s.x, s.y, 90)) continue;
      list.push({ z: d.x + d.y, k: 'decor', o: d, sx: s.x, sy: s.y, b: c.biome[Math.floor(d.y - cy * CHUNK) * CHUNK + Math.floor(d.x - cx * CHUNK)] });
    }
  }
  const p = G.player;
  // otwieranie domów: dach i przednie ściany znikają, gdy gracz jest w środku
  for (const h of HOUSES) {
    const inside = p && p.x > h.x && p.x < h.x + h.w && p.y > h.y && p.y < h.y + h.h;
    h.open += ((inside ? 1 : 0) - h.open) * 0.14;
    if (h.open < 0.005) h.open = 0;
  }
  for (const s of STRUCTURES) {
    const b = w2s(s.x, s.y);
    if (!inView(b.x, b.y, 220)) continue;
    if (s.type === 'house' && s.open > 0.02) {
      list.push({ z: s.x + s.y - 0.5, k: 'hback', o: s });
      for (const f of s.furn) list.push({ z: f.x + f.w / 2 + f.y + f.h / 2, k: 'furn', o: f });
      list.push({ z: s.x + s.w + s.y + s.h, k: 'hfront', o: s });
      continue;
    }
    const depth = s.type === 'house' || s.type === 'tent' ? s.x + s.w + s.y + s.h - 1 : s.x + s.y + (s.type === 'waypoint' ? 1 : 0);
    if (s.type === 'waypoint') s.active = G.player && G.player.save.waypoints.includes(s.wp.id);
    list.push({ z: depth, k: 'struct', o: s });
  }
  for (const n of G.npcs) {
    if (n.house && n.house.open < 0.5) continue; // postać wewnątrz zamkniętego budynku
    const s = w2s(n.x, n.y);
    if (inView(s.x, s.y)) list.push({ z: frontOfHouses(n.x, n.y), k: 'npc', o: n, sx: s.x, sy: s.y });
  }
  for (const m of G.monsters) {
    const s = w2s(m.x, m.y);
    if (inView(s.x, s.y)) list.push({ z: m.x + m.y + (m.dead ? -0.5 : 0), k: 'mon', o: m, sx: s.x, sy: s.y });
  }
  if (p) {
    const s = w2s(p.x, p.y);
    list.push({ z: frontOfHouses(p.x, p.y), k: 'player', o: p, sx: s.x, sy: s.y });
  }
  for (const pr of G.projectiles) {
    const s = w2s(pr.x, pr.y);
    if (inView(s.x, s.y)) list.push({ z: pr.x + pr.y + 0.3, k: 'proj', o: pr, sx: s.x, sy: s.y });
  }
  list.sort((a, b) => a.z - b.z);
  // podświetlenie
  const hovD = G.hoverDecor;
  for (const it of list) {
    switch (it.k) {
      case 'decor': {
        const d = it.o;
        if (d.k === 'shrine') d.col = shrineType(d).color;
        const used = d.id && G.usedDecor.has(d.id);
        if (hovD === d && !used) ctx.filter = 'brightness(1.5)';
        drawDecor(ctx, d, it.sx, it.sy, it.b, used);
        ctx.filter = 'none';
        // prześwitywanie drzew zasłaniających gracza
        break;
      }
      case 'struct': drawStructure(ctx, it.o); break;
      case 'hback': drawHouseBack(ctx, it.o); break;
      case 'hfront': drawHouseFront(ctx, it.o); break;
      case 'furn': drawFurniture(ctx, it.o); break;
      case 'npc': drawNpc(ctx, it.o, it.sx, it.sy); break;
      case 'mon': drawMonster(ctx, it.o, it.sx, it.sy); break;
      case 'player': drawPlayer(ctx, it.o, it.sx, it.sy); break;
      case 'proj': drawProjectile(ctx, it.o, it.sx, it.sy); break;
    }
  }
  // sylwetka gracza za przeszkodami
  if (p && !p.dead) {
    const s = w2s(p.x, p.y);
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#9fd0ff';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y - 22 - p.z, 7, 20, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  drawVfx(ctx);
  drawParticles(ctx, inView);
  drawLights(ctx, inView);

  // ---- przestrzeń ekranu
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawLighting(ctx);
  drawWeather(ctx);
  drawHurt(ctx);
  drawBars(ctx);
  drawLabels(ctx);
  drawPopups(ctx);
  drawGearPreview();
}

// podgląd postaci w oknie ekwipunku (obraca się powoli)
function drawGearPreview() {
  const cv = document.getElementById('inv-preview');
  const p = G.player;
  if (!cv || !p) return;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, cv.width, cv.height);
  const g = c.createRadialGradient(cv.width / 2, cv.height * 0.75, 4, cv.width / 2, cv.height * 0.75, cv.width * 0.8);
  g.addColorStop(0, 'rgba(255,200,120,0.16)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, cv.width, cv.height);
  const sc = Math.min(cv.width / 64, cv.height / 70);
  drawRig(c, cv.width / 2, cv.height - 40, sc, 0.8 + Math.sin(G.time * 0.5) * 1.1, { state: 'idle', t: G.time }, playerRigLook(p));
}

// ---------- gracz i NPC ----------
function drawPlayer(ctx, p, sx, sy) {
  const L = playerRigLook(p);
  const anim = playerAnim(p);
  if (p.dead) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    drawRig(ctx, sx, sy, p.cls.look.scale, p.facing, anim, L);
    ctx.restore();
    return;
  }
  // okrąg pod stopami
  ctx.strokeStyle = 'rgba(120,200,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(sx, sy, 14, 7, 0, 0, TAU);
  ctx.stroke();
  if (p.hitFlash > 0) ctx.filter = 'brightness(2)';
  if (p.invuln > 0 && p.dodge) ctx.globalAlpha = 0.8;
  if (p.spin) {
    ctx.save();
    ctx.translate(sx, sy - 20);
    ctx.scale(1, 0.5);
    ctx.rotate(G.time * 18);
    ctx.strokeStyle = 'rgba(220,220,255,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 40, 0, 4);
    ctx.stroke();
    ctx.restore();
  }
  drawRig(ctx, sx, sy - (p.z || 0), p.cls.look.scale, p.spin ? G.time * 14 : p.facing, anim, L);
  ctx.filter = 'none';
  ctx.globalAlpha = 1;
  // aury wzmocnień
  for (const b of p.buffs) {
    ctx.strokeStyle = rgba(b.color || '#ffd060', 0.35 + Math.sin(G.time * 4) * 0.15);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx, sy - 2, 18, 9, 0, 0, TAU);
    ctx.stroke();
  }
}

function drawNpc(ctx, n, sx, sy) {
  if (n.chest) {
    shadow(ctx, sx, sy, 18, 8, 0.35);
    ctx.fillStyle = '#5a3418';
    ctx.fillRect(sx - 16, sy - 18, 32, 18);
    ctx.fillStyle = '#7a4a24';
    ctx.beginPath();
    ctx.ellipse(sx, sy - 18, 16, 7, 0, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#d8b040';
    ctx.fillRect(sx - 16, sy - 12, 32, 2.5);
    ctx.fillRect(sx - 3, sy - 16, 6, 7);
  } else {
    if (!n._rig) n._rig = legacyLook(n.look);
    drawRig(ctx, sx, sy, 1, n.facing || 0.8, { state: 'idle', t: G.time + sx * 0.01 }, n._rig);
  }
  const hov = G.hoverNpc === n;
  ctx.font = 'bold 12px Georgia';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillText(n.name, sx + 1, sy - 61);
  ctx.fillStyle = hov ? '#ffffff' : '#ffd870';
  ctx.fillText(n.name, sx, sy - 62);
  if (n.title) {
    ctx.font = '10px Georgia';
    ctx.fillStyle = '#c8b890';
    ctx.fillText(n.title, sx, sy - 50);
  }
}

// ---------- pociski ----------
function drawProjectile(ctx, p, sx, sy) {
  const zz = p.z;
  const y = sy - zz;
  const dir = w2s(Math.cos(p.ang), Math.sin(p.ang));
  const dl = Math.hypot(dir.x, dir.y) || 1;
  const dx = dir.x / dl, dy = dir.y / dl;
  if (zz > 0) shadow(ctx, sx, sy, 6, 3, 0.2);
  const glow = (r, col) => {
    const g = ctx.createRadialGradient(sx, y, 0, sx, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.35, col);
    g.addColorStop(1, rgba(col, 0));
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, y, r, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  };
  switch (p.vis) {
    case 'arrow':
    case 'frostarrow':
    case 'stormarrow': {
      if (p.vis === 'frostarrow') glow(12, '#60c0ff');
      if (p.vis === 'stormarrow') glow(13, '#ffff60');
      ctx.strokeStyle = '#d8c8a0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - dx * 14, y - dy * 14);
      ctx.lineTo(sx + dx * 6, y + dy * 6);
      ctx.stroke();
      ctx.fillStyle = p.vis === 'frostarrow' ? '#c0f0ff' : '#e0e0e0';
      ctx.beginPath();
      ctx.moveTo(sx + dx * 10, y + dy * 10);
      ctx.lineTo(sx + dx * 4 - dy * 3, y + dy * 4 + dx * 3);
      ctx.lineTo(sx + dx * 4 + dy * 3, y + dy * 4 - dx * 3);
      ctx.fill();
      break;
    }
    case 'fireball':
      glow(18, '#ff7020');
      if (Math.random() < 0.6) G.particles.push({ x: p.x, y: p.y, z: zz, vx: 0, vy: 0, vz: 10, g: 0, life: 0.35, t: 0, color: Math.random() < 0.5 ? '#ff8020' : '#ffd050', size: 4, add: true });
      break;
    case 'ice':
      glow(12, '#80d8ff');
      ctx.fillStyle = '#e8f8ff';
      ctx.beginPath();
      ctx.moveTo(sx + dx * 12, y + dy * 12);
      ctx.lineTo(sx - dy * 3, y + dx * 3);
      ctx.lineTo(sx - dx * 8, y - dy * 8);
      ctx.lineTo(sx + dy * 3, y - dx * 3);
      ctx.fill();
      break;
    case 'spark':
      glow(10, '#ffff60');
      ctx.strokeStyle = '#ffffc0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx - 5, y + (Math.random() - 0.5) * 6);
      ctx.lineTo(sx, y + (Math.random() - 0.5) * 8);
      ctx.lineTo(sx + 5, y + (Math.random() - 0.5) * 6);
      ctx.stroke();
      break;
    case 'arcane':
      glow(12, '#b060ff');
      if (Math.random() < 0.5) G.particles.push({ x: p.x, y: p.y, z: zz, vx: 0, vy: 0, vz: 0, g: 0, life: 0.3, t: 0, color: '#c080ff', size: 3, add: true });
      break;
    case 'shadowbolt':
      glow(13, '#8020c0');
      break;
    case 'poison':
      glow(13, '#60e020');
      break;
    case 'axe': {
      ctx.save();
      ctx.translate(sx, y);
      ctx.rotate(G.time * 20);
      ctx.fillStyle = '#5a3a20';
      ctx.fillRect(-1.5, -10, 3, 20);
      ctx.fillStyle = '#c8ccd4';
      ctx.beginPath();
      ctx.moveTo(1, -10);
      ctx.quadraticCurveTo(12, -5, 1, 2);
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'quake': {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = shade('#7a6248', -0.1 * i);
        ctx.beginPath();
        const ox = (Math.random() - 0.5) * 24, oy = (Math.random() - 0.5) * 10;
        ctx.moveTo(sx + ox - 6, sy + oy);
        ctx.lineTo(sx + ox, sy + oy - 12 - Math.random() * 10);
        ctx.lineTo(sx + ox + 6, sy + oy);
        ctx.fill();
      }
      if (Math.random() < 0.7) G.particles.push({ x: p.x + (Math.random() - 0.5), y: p.y + (Math.random() - 0.5), z: 2, vx: 0, vy: 0, vz: 40, g: 120, life: 0.5, t: 0, color: '#8a7050', size: 4, add: false });
      break;
    }
    default:
      glow(10, p.color || '#ffffff');
  }
}

// ---------- efekty naziemne ----------
function ell(ctx, x, y, r) {
  const s = w2s(x, y);
  ctx.beginPath();
  ctx.ellipse(s.x, s.y, r * RX, r * RY, 0, 0, TAU);
  return s;
}

function drawGroundEffects(ctx) {
  for (const e of G.effects) {
    if (e.type === 'delayed') {
      const k = clamp(e.t / e.delay, 0, 1);
      if (e.tele) {
        ell(ctx, e.x, e.y, e.r);
        ctx.fillStyle = `rgba(200,30,20,${0.12 + k * 0.18})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255,60,40,${0.5 + k * 0.4})`;
        ctx.lineWidth = 2;
        ctx.stroke();
        ell(ctx, e.x, e.y, e.r * k);
        ctx.fillStyle = 'rgba(255,80,40,0.25)';
        ctx.fill();
      } else {
        ell(ctx, e.x, e.y, e.r);
        ctx.strokeStyle = e.vis === 'star' ? `rgba(200,150,255,${0.3 + k * 0.4})` : `rgba(255,140,40,${0.3 + k * 0.4})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // spadający obiekt
        if (e.vis === 'meteor' || e.vis === 'star') {
          const s = w2s(e.x, e.y);
          const hgt = (1 - k) * 420;
          const xo = (1 - k) * 160;
          const col = e.vis === 'meteor' ? '#ff6010' : '#c090ff';
          const g = ctx.createRadialGradient(s.x - xo, s.y - hgt, 0, s.x - xo, s.y - hgt, e.vis === 'meteor' ? 26 : 14);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.3, col);
          g.addColorStop(1, rgba(col, 0));
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(s.x - xo, s.y - hgt, e.vis === 'meteor' ? 26 : 14, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = rgba(col, 0.5);
          ctx.lineWidth = e.vis === 'meteor' ? 8 : 3;
          ctx.beginPath();
          ctx.moveTo(s.x - xo, s.y - hgt);
          ctx.lineTo(s.x - xo - 60, s.y - hgt - 150);
          ctx.stroke();
          ctx.globalCompositeOperation = 'source-over';
        }
      }
    } else if (e.type === 'zone') {
      const a = Math.min(1, e.t * 4, (e.dur + (e.delay || 0) - e.t) * 3);
      if (e.vis === 'blizzard') {
        ell(ctx, e.x, e.y, e.r);
        ctx.fillStyle = `rgba(160,210,255,${0.18 * a})`;
        ctx.fill();
        for (let i = 0; i < 3; i++) {
          const an = Math.random() * TAU, d = Math.sqrt(Math.random()) * e.r;
          G.particles.push({ x: e.x + Math.cos(an) * d, y: e.y + Math.sin(an) * d, z: 120, vx: 1.5, vy: 0.5, vz: -220, g: 0, life: 0.5, t: 0, color: Math.random() < 0.5 ? '#e8f8ff' : '#a0d8ff', size: 2.5, add: true });
        }
      } else if (e.vis === 'fireground') {
        ell(ctx, e.x, e.y, e.r);
        ctx.fillStyle = `rgba(255,${90 + Math.sin(G.time * 10) * 30},20,${0.22 * a})`;
        ctx.fill();
        if (Math.random() < 0.5) {
          const an = Math.random() * TAU, d = Math.sqrt(Math.random()) * e.r;
          G.particles.push({ x: e.x + Math.cos(an) * d, y: e.y + Math.sin(an) * d, z: 2, vx: 0, vy: 0, vz: 40, g: -20, life: 0.6, t: 0, color: Math.random() < 0.5 ? '#ff6010' : '#ffb030', size: 4, add: true });
        }
      } else if (e.vis === 'arrowrain') {
        ell(ctx, e.x, e.y, e.r);
        ctx.strokeStyle = `rgba(220,210,170,${0.4 * a})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        for (let i = 0; i < 3; i++) {
          const an = Math.random() * TAU, d = Math.sqrt(Math.random()) * e.r;
          G.particles.push({ x: e.x + Math.cos(an) * d, y: e.y + Math.sin(an) * d, z: 160, vx: 0, vy: 0, vz: -500, g: 0, life: 0.3, t: 0, color: '#e0d8b8', size: 2, add: false, streak: true });
        }
      } else {
        ell(ctx, e.x, e.y, e.r);
        ctx.fillStyle = `rgba(255,255,255,${0.1 * a})`;
        ctx.fill();
      }
    }
  }
}

// ---------- efekty wizualne ----------
function drawVfx(ctx) {
  for (const e of G.effects) {
    if (e.type !== 'vfx') continue;
    const k = clamp(e.t / e.life, 0, 1);
    if (e.follow) { e.x = e.follow.x; e.y = e.follow.y; }
    const s = w2s(e.x, e.y);
    switch (e.vis) {
      case 'slash': {
        const half = ((e.arc || 90) * Math.PI) / 360;
        ctx.save();
        ctx.translate(s.x, s.y - 18);
        ctx.scale(1, 0.5);
        const a0 = Math.atan2(w2s(Math.cos(e.ang), Math.sin(e.ang)).y * 2, w2s(Math.cos(e.ang), Math.sin(e.ang)).x);
        const r = e.r * RX * 0.9;
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`;
        ctx.lineWidth = 6 * (1 - k) + 1;
        ctx.beginPath();
        const sweep = -half + k * 2 * half;
        ctx.arc(0, 0, r, a0 - half, a0 + Math.min(half, sweep + 0.3));
        ctx.stroke();
        ctx.strokeStyle = rgba(e.color || '#c0c0ff', 0.6 * (1 - k));
        ctx.lineWidth = 14 * (1 - k);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, a0 - half, a0 + Math.min(half, sweep + 0.3));
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        ctx.restore();
        break;
      }
      case 'whirl':
      case 'whirlhit': {
        ctx.save();
        ctx.translate(s.x, s.y - 14);
        ctx.scale(1, 0.5);
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(230,230,255,${0.7 * (1 - k)})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * RX * (0.7 + k * 0.3), k * 6, k * 6 + 4.5);
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        ctx.restore();
        break;
      }
      case 'quakering':
      case 'quake':
      case 'roar':
      case 'firering':
      case 'frostnova':
      case 'buffring':
      case 'iceburst':
      case 'shockburst':
      case 'explosion':
      case 'starburst':
      case 'arcaneburst': {
        const col = {
          quakering: '#c0a070', quake: '#c0a070', roar: '#a0ff60', firering: '#ff6020', frostnova: '#a0e0ff', buffring: e.color || '#ffd060',
          iceburst: '#a0e0ff', shockburst: '#ffff80', explosion: '#ff7020', starburst: '#d0a0ff', arcaneburst: '#c080ff',
        }[e.vis];
        const rr = e.r * (0.3 + k * 0.7);
        ctx.globalCompositeOperation = 'lighter';
        ell(ctx, e.x, e.y, rr);
        const fillA = e.vis === 'explosion' || e.vis === 'iceburst' || e.vis === 'shockburst' || e.vis === 'starburst' ? 0.45 : 0.18;
        ctx.fillStyle = rgba(col, fillA * (1 - k));
        ctx.fill();
        ctx.strokeStyle = rgba(col, 0.9 * (1 - k));
        ctx.lineWidth = 4 * (1 - k) + 1;
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        break;
      }
      case 'zap': {
        const a = w2s(e.x, e.y), b = w2s(e.x2, e.y2);
        ctx.globalCompositeOperation = 'lighter';
        for (let pass = 0; pass < 2; pass++) {
          ctx.strokeStyle = pass ? `rgba(255,255,255,${1 - k})` : rgba(e.color || '#ffff80', 0.6 * (1 - k));
          ctx.lineWidth = pass ? 1.5 : 5;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y - 20);
          const n = 7;
          for (let i = 1; i < n; i++) {
            const t = i / n;
            ctx.lineTo(a.x + (b.x - a.x) * t + (Math.random() - 0.5) * 16, a.y - 20 + (b.y - a.y) * t + (Math.random() - 0.5) * 16);
          }
          ctx.lineTo(b.x, b.y - 20);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
        break;
      }
      case 'beam': {
        const a = Math.min(1, (e.life - e.t) * 1.5);
        const g = ctx.createLinearGradient(s.x, s.y - 160, s.x, s.y);
        g.addColorStop(0, rgba(e.color, 0));
        g.addColorStop(1, rgba(e.color, 0.55 * a));
        ctx.fillStyle = g;
        ctx.fillRect(s.x - 5, s.y - 160, 10, 160);
        break;
      }
      case 'levelup': {
        const g = ctx.createLinearGradient(s.x, s.y - 200, s.x, s.y);
        g.addColorStop(0, 'rgba(255,220,100,0)');
        g.addColorStop(1, `rgba(255,220,100,${0.5 * (1 - k)})`);
        ctx.fillStyle = g;
        ctx.fillRect(s.x - 26, s.y - 200, 52, 200);
        ell(ctx, e.x, e.y, 1 + k * 2);
        ctx.strokeStyle = `rgba(255,220,100,${1 - k})`;
        ctx.lineWidth = 3;
        ctx.stroke();
        break;
      }
      case 'telegraphLine': {
        const L = e.len;
        const ex = e.x + Math.cos(e.ang) * L, ey = e.y + Math.sin(e.ang) * L;
        const nx = -Math.sin(e.ang) * e.w * 0.5, ny = Math.cos(e.ang) * e.w * 0.5;
        const pts = [w2s(e.x + nx, e.y + ny), w2s(ex + nx, ey + ny), w2s(ex - nx, ey - ny), w2s(e.x - nx, e.y - ny)];
        ctx.fillStyle = `rgba(220,40,30,${0.3 * (1 - k * 0.5)})`;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (const q of pts) ctx.lineTo(q.x, q.y);
        ctx.fill();
        break;
      }
      case 'shadow':
      case 'arcaneblink':
      case 'lightningblink': {
        const b = w2s(e.x2, e.y2);
        const col = e.vis === 'shadow' ? '#6050c0' : e.vis === 'lightningblink' ? '#ffff80' : '#c080ff';
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(col, 0.7 * (1 - k));
        ctx.lineWidth = 10 * (1 - k);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - 22);
        ctx.lineTo(b.x, b.y - 22);
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        break;
      }
    }
  }
}

function drawParticles(ctx, inView) {
  for (const p of G.particles) {
    const s = w2s(p.x, p.y);
    const y = s.y - p.z;
    if (!inView(s.x, y, 20)) continue;
    const a = 1 - p.t / p.life;
    if (p.add) ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, a);
    ctx.fillStyle = p.color;
    if (p.streak) {
      ctx.fillRect(s.x - 0.7, y - 10, 1.4, 12);
    } else {
      const sz = p.size * (p.add ? 0.6 + a * 0.6 : 1);
      ctx.fillRect(s.x - sz / 2, y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

// ---------- przedmioty na ziemi ----------
function drawGroundItems(ctx, inView) {
  for (const g of G.groundItems) {
    const s = w2s(g.x, g.y);
    if (!inView(s.x, s.y)) continue;
    const drop = Math.max(0, 1 - g.t * 3);
    const y = s.y - Math.sin(drop * Math.PI) * 20;
    if (g.gold) {
      ctx.fillStyle = '#e8c040';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(s.x + (i % 2) * 5 - 3, y - (i >> 1) * 2, 3.5, 2, 0, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#fff4a0';
      ctx.fillRect(s.x - 2, y - 4, 1.5, 1.5);
    } else {
      const col = rarityColor(g.item);
      const r = g.item.rarity;
      if (r === 'rare' || r === 'unique' || r === 'magic') lootGlow(ctx, g, s, col, r);
      shadow(ctx, s.x, s.y, 8, 3, 0.3);
      ctx.fillStyle = shade(col, -0.45);
      ctx.save();
      ctx.translate(s.x, y - 4);
      ctx.rotate(0.6);
      ctx.fillRect(-9, -3, 18, 6);
      ctx.fillStyle = col;
      ctx.fillRect(-9, -3, 18, 2);
      ctx.restore();
    }
  }
}

function drawLabels(ctx) {
  G.labelRects = [];
  const p = G.player;
  if (!p) return;
  const items = G.groundItems.filter((g) => Math.abs(g.x - p.x) < 30 && Math.abs(g.y - p.y) < 30);
  const showAll = G.keys.alt;
  const rects = [];
  ctx.font = '12px Georgia';
  ctx.textAlign = 'center';
  items.sort((a, b) => a.x + a.y - (b.x + b.y));
  for (const g of items) {
    if (g.gold && !showAll) continue;
    const it = g.item;
    if (it && it.rarity === 'normal' && !showAll && G.hideNormal) continue;
    const s = toScreen(g.x, g.y);
    if (s.x < -50 || s.y < -50 || s.x > G.W + 50 || s.y > G.H + 50) continue;
    const text = g.gold ? `${g.gold} zł` : it.name;
    const w = ctx.measureText(text).width + 12;
    let r = { x: s.x - w / 2, y: s.y - 34, w, h: 17, g };
    // unikanie nakładania
    let moved = true, guard = 0;
    while (moved && guard++ < 20) {
      moved = false;
      for (const o of rects) {
        if (r.x < o.x + o.w && r.x + r.w > o.x && r.y < o.y + o.h && r.y + r.h > o.y) {
          r.y = o.y - r.h - 2;
          moved = true;
        }
      }
    }
    rects.push(r);
  }
  for (const r of rects) {
    const g = r.g;
    const hov = G.hoverItem === g;
    ctx.fillStyle = hov ? 'rgba(40,40,60,0.95)' : 'rgba(10,10,14,0.82)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    const col = g.gold ? '#e8c040' : rarityColor(g.item);
    ctx.strokeStyle = g.item && g.item.rarity !== 'normal' ? col : 'rgba(120,120,120,0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    ctx.fillStyle = col;
    ctx.fillText(g.gold ? `${g.gold} zł` : g.item.name, r.x + r.w / 2, r.y + 12.5);
  }
  G.labelRects = rects;
}

// ---------- paski życia ----------
function drawBars(ctx) {
  for (const m of G.monsters) {
    if (m.dead || m.boss) continue;
    const show = m.hp < m.maxHp || m.rarity !== 'normal' || G.hoverMonster === m;
    if (!show) continue;
    const s = toScreen(m.x, m.y);
    const top = s.y - (48 * m.scale + 10) * G.cam.zoom;
    const w = m.rarity === 'normal' ? 36 : 54;
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(s.x - w / 2 - 1, top - 1, w + 2, 6);
    ctx.fillStyle = m.rarity === 'rare' ? '#e0a020' : m.rarity === 'magic' ? '#5070e0' : '#c02020';
    ctx.fillRect(s.x - w / 2, top, w * Math.max(0, m.hp / m.maxHp), 4);
    if (m.rarity !== 'normal' || G.hoverMonster === m) {
      ctx.font = m.rarity === 'normal' ? '11px Georgia' : 'bold 12px Georgia';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillText(m.name, s.x + 1, top - 4);
      ctx.fillStyle = m.rarity === 'rare' ? '#ffe066' : m.rarity === 'magic' ? '#8aa8ff' : '#e8e0d0';
      ctx.fillText(m.name, s.x, top - 5);
    }
  }
}

function drawPopups(ctx) {
  ctx.textAlign = 'center';
  for (const p of G.popups) {
    const s = toScreen(p.x, p.y);
    const k = p.t / p.life;
    const y = s.y - 50 - k * 40;
    const sc = p.big ? 1 + Math.max(0, 0.4 - k) : 1;
    ctx.font = `bold ${Math.round(p.size * sc)}px Georgia`;
    ctx.globalAlpha = Math.min(1, (1 - k) * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillText(p.text, s.x + p.ox + 1.5, y + 1.5);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, s.x + p.ox, y);
    ctx.globalAlpha = 1;
  }
}

// głębia postaci przy domach: stojąc przed ścianą frontową, postać musi być rysowana po domu
function frontOfHouses(x, y) {
  let z = x + y;
  for (const h of HOUSES) {
    if (h.open > 0.02) continue;
    const X1 = h.x + h.w, Y1 = h.y + h.h;
    if (x < h.x - 2 || y < h.y - 2 || x > X1 + 3 || y > Y1 + 3) continue;
    if (y >= Y1 || x >= X1) z = Math.max(z, X1 + Y1 - 1 + 0.01);
  }
  return z;
}

// słup światła i poświata nad cennym łupem
function lootGlow(ctx, g, s, col, r) {
  const pulse = 0.75 + 0.25 * Math.sin(G.time * 3 + g.x * 2);
  ctx.globalCompositeOperation = 'lighter';
  const gr = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r === 'magic' ? 16 : 26);
  gr.addColorStop(0, rgba(col, (r === 'magic' ? 0.25 : 0.45) * pulse));
  gr.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = gr;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.scale(1, 0.5);
  ctx.translate(-s.x, -s.y);
  ctx.fillRect(s.x - 30, s.y - 30, 60, 60);
  ctx.restore();
  if (r !== 'magic') {
    const h = (r === 'unique' ? 170 : 120) * Math.min(1, g.t * 2);
    const lg = ctx.createLinearGradient(0, s.y - h, 0, s.y);
    lg.addColorStop(0, rgba(col, 0));
    lg.addColorStop(1, rgba(col, 0.28 * pulse));
    ctx.fillStyle = lg;
    ctx.fillRect(s.x - 6, s.y - h, 12, h);
    const core = ctx.createLinearGradient(0, s.y - h, 0, s.y);
    core.addColorStop(0, rgba(col, 0));
    core.addColorStop(1, rgba('#ffffff', 0.35 * pulse));
    ctx.fillStyle = core;
    ctx.fillRect(s.x - 1.5, s.y - h, 3, h);
    if (Math.random() < 0.06) G.particles.push({ x: g.x + (Math.random() - 0.5) * 0.3, y: g.y + (Math.random() - 0.5) * 0.3, z: 4, vx: 0, vy: 0, vz: 40 + Math.random() * 40, g: 0, life: 1.4, t: 0, color: col, size: 2.5, add: true });
  }
  ctx.globalCompositeOperation = 'source-over';
}

// ---------- plamy krwi ----------
function drawDecals(ctx, inView) {
  if (!G.decals) return;
  for (const d of G.decals) {
    const s = w2s(d.x, d.y);
    if (!inView(s.x, s.y)) continue;
    const a = Math.min(1, d.t * 5) * (d.t > 17 ? Math.max(0, 1 - (d.t - 17) / 8) : 1) * 0.7;
    const grow = Math.min(1, 0.3 + d.t * 3);
    ctx.globalAlpha = a;
    ctx.fillStyle = d.col;
    for (let i = 0; i < d.n; i++) {
      const k = i === 0 ? 0 : 1;
      const ang = d.rot + i * 2.1 + Math.sin(d.seed * 50 + i) * 0.8;
      const off = k * d.r * (0.5 + 0.5 * Math.abs(Math.sin(d.seed * 90 + i * 7)));
      const rr = d.r * (i === 0 ? 1 : 0.25 + 0.3 * Math.abs(Math.sin(d.seed * 33 + i))) * grow;
      const x = s.x + Math.cos(ang) * off * 32, y = s.y + Math.sin(ang) * off * 16;
      ctx.beginPath();
      ctx.ellipse(x, y, rr * 30, rr * 15, 0, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// ---------- dynamiczne światła ----------
const PROJ_GLOW = { fireball: '#ff8020', arcane: '#b070ff', spark: '#ffff80', ice: '#80d0ff', shadowbolt: '#9040ff', poison: '#80ff40', frostarrow: '#80d0ff', stormarrow: '#ffff90' };
function glow(ctx, x, y, r, col, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a));
  g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function drawLights(ctx, inView) {
  ctx.globalCompositeOperation = 'lighter';
  const boost = 0.7 + (G.amb || 0);
  if (G.lights) {
    for (const l of G.lights) {
      const s = w2s(l.x, l.y);
      if (!inView(s.x, s.y, 200)) continue;
      const k = 1 - l.t / l.life;
      glow(ctx, s.x, s.y - 8, l.r * 34 * (0.8 + 0.2 * k), l.color, 0.5 * k * k * boost);
    }
  }
  for (const pr of G.projectiles) {
    const c = PROJ_GLOW[pr.vis];
    if (!c) continue;
    const s = w2s(pr.x, pr.y);
    if (!inView(s.x, s.y)) continue;
    glow(ctx, s.x, s.y - pr.z, pr.vis === 'fireball' ? 46 : 30, c, 0.3 * boost);
  }
  for (const st of STRUCTURES) {
    if (st.type !== 'fire') continue;
    const s = w2s(st.x + 0.4, st.y + 0.4);
    if (!inView(s.x, s.y, 150)) continue;
    const fl = 0.85 + Math.sin(G.time * 11 + st.x) * 0.06 + Math.sin(G.time * 17.3) * 0.05;
    glow(ctx, s.x, s.y - 10, 110 * fl, '#ff9a40', 0.22 * fl * boost);
  }
  for (const h of HOUSES) {
    if (h.open < 0.05) continue;
    for (const f of h.furn) {
      if (f.k !== 'hearth' && f.k !== 'forge' && f.k !== 'table') continue;
      const s = w2s(f.x + f.w / 2, f.y + f.h);
      const fl = 0.85 + Math.sin(G.time * 11 + f.x) * 0.06 + Math.sin(G.time * 17.3 + f.y) * 0.05;
      const big = f.k !== 'table';
      glow(ctx, s.x, s.y - (big ? 10 : 18), (big ? 130 : 50) * fl, big ? '#ff8a30' : '#ffc060', (big ? 0.25 : 0.16) * fl * h.open);
    }
  }
  for (const e of G.effects) {
    if (e.type === 'zone' && e.vis === 'fireground') {
      const s = w2s(e.x, e.y);
      if (inView(s.x, s.y)) glow(ctx, s.x, s.y, e.r * 38, '#ff6010', 0.18 * boost);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

// czerwony błysk krawędzi ekranu przy otrzymaniu obrażeń
function drawHurt(ctx) {
  const k = G.hurtFlash || 0;
  if (k <= 0.01) return;
  const R = Math.max(G.W, G.H);
  const g = ctx.createRadialGradient(G.W / 2, G.H / 2, G.H * 0.25, G.W / 2, G.H / 2, R * 0.72);
  g.addColorStop(0, 'rgba(160,0,0,0)');
  g.addColorStop(1, `rgba(170,0,0,${0.45 * k})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, G.W, G.H);
}

// ---------- światło i klimat ----------
let lightCache = { key: '', grad: null };
function drawLighting(ctx) {
  const p = G.player;
  if (!p) return;
  const b = biomeAt(p.x, p.y);
  const B = BIOMES[b];
  // płynne przejście jasności między biomami
  G.amb = G.amb === undefined ? B.amb : G.amb + (B.amb - G.amb) * 0.02;
  const s = toScreen(p.x, p.y);
  const R = Math.max(G.W, G.H);
  const g = ctx.createRadialGradient(s.x, s.y - 20, 120 * G.cam.zoom, s.x, s.y - 20, R * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${0.35 + G.amb})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, G.W, G.H);
  if (B.tint) {
    ctx.fillStyle = B.tint;
    ctx.fillRect(0, 0, G.W, G.H);
  }
  // czerwony błysk przy niskim życiu
  if (p.hp / p.maxHp < 0.3 && !p.dead) {
    const a = 0.25 + Math.sin(G.time * 6) * 0.1;
    const g2 = ctx.createRadialGradient(G.W / 2, G.H / 2, G.H * 0.3, G.W / 2, G.H / 2, R * 0.7);
    g2.addColorStop(0, 'rgba(120,0,0,0)');
    g2.addColorStop(1, `rgba(150,0,0,${a})`);
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, G.W, G.H);
  }
  void lightCache;
}
