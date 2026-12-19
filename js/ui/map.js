// Minimapa i mapa świata
import { G, CHUNK } from '../state.js';
import { chunkMini, WAYPOINTS, BOSS_SPOTS, BIOMES, regionName } from '../world.js';
import { BOSSES } from '../data/monsters.js';

let mm, mctx;
export function initMinimap() {
  mm = document.querySelector('#minimap');
  const d = devicePixelRatio || 1;
  mm.width = 210 * d;
  mm.height = 210 * d;
  mctx = mm.getContext('2d');
}

function isoTransform(ctx, k, cx, cy, ox, oy, d) {
  // tile(x,y) -> ((x-y)*k, (x+y)*k/2) wokół środka
  ctx.setTransform(k * d, (k / 2) * d, -k * d, (k / 2) * d, (ox - (cx - cy) * k) * d, (oy - ((cx + cy) * k) / 2) * d);
}
function isoPt(k, cx, cy, ox, oy, x, y) {
  return { x: ox + ((x - y) - (cx - cy)) * k, y: oy + (((x + y) - (cx + cy)) * k) / 2 };
}

export function drawMinimap() {
  if (!mctx || !G.player) return;
  const p = G.player;
  const d = devicePixelRatio || 1;
  const W = 210, H = 210, k = 2.2;
  mctx.setTransform(d, 0, 0, d, 0, 0);
  mctx.clearRect(0, 0, W, H);
  mctx.save();
  mctx.beginPath();
  mctx.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2);
  mctx.clip();
  mctx.fillStyle = '#050608';
  mctx.fillRect(0, 0, W, H);
  mctx.imageSmoothingEnabled = false;
  isoTransform(mctx, k, p.x, p.y, W / 2, H / 2, d);
  const pcx = Math.floor(p.x / CHUNK), pcy = Math.floor(p.y / CHUNK);
  for (let cy = pcy - 4; cy <= pcy + 4; cy++)
    for (let cx = pcx - 4; cx <= pcx + 4; cx++) {
      if (!G.explored.has(cx + ',' + cy)) continue;
      mctx.drawImage(chunkMini(cx, cy), cx * CHUNK, cy * CHUNK, CHUNK + 0.05, CHUNK + 0.05);
    }
  mctx.setTransform(d, 0, 0, d, 0, 0);
  const pt = (x, y) => isoPt(k, p.x, p.y, W / 2, H / 2, x, y);
  for (const m of G.monsters) {
    if (m.dead) continue;
    const q = pt(m.x, m.y);
    mctx.fillStyle = m.boss ? '#ff3030' : m.rarity === 'rare' ? '#ffd040' : m.rarity === 'magic' ? '#6080ff' : '#d04040';
    const sz = m.boss ? 5 : m.rarity !== 'normal' ? 3 : 2;
    mctx.fillRect(q.x - sz / 2, q.y - sz / 2, sz, sz);
  }
  for (const w of WAYPOINTS) {
    const q = pt(w.x, w.y);
    if (Math.abs(q.x - W / 2) > W || Math.abs(q.y - H / 2) > H) continue;
    diamond(mctx, q.x, q.y, 4, p.save.waypoints.includes(w.id) ? '#60c0ff' : '#506070');
  }
  for (const n of G.npcs) {
    const q = pt(n.x, n.y);
    mctx.fillStyle = '#ffd870';
    mctx.fillRect(q.x - 1.5, q.y - 1.5, 3, 3);
  }
  for (const g of G.groundItems) {
    if (!g.item || g.item.rarity === 'normal') continue;
    const q = pt(g.x, g.y);
    mctx.fillStyle = g.item.rarity === 'unique' ? '#e8862a' : g.item.rarity === 'rare' ? '#ffe066' : '#7a9cff';
    mctx.fillRect(q.x - 1, q.y - 1, 2, 2);
  }
  // gracz
  mctx.fillStyle = '#ffffff';
  mctx.beginPath();
  mctx.arc(W / 2, H / 2, 3, 0, Math.PI * 2);
  mctx.fill();
  mctx.restore();
  mctx.strokeStyle = '#6a5a3a';
  mctx.lineWidth = 3;
  mctx.beginPath();
  mctx.arc(W / 2, H / 2, W / 2 - 2, 0, Math.PI * 2);
  mctx.stroke();
}

function diamond(c, x, y, r, col) {
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + r, y);
  c.lineTo(x, y + r);
  c.lineTo(x - r, y);
  c.fill();
  c.strokeStyle = '#000';
  c.lineWidth = 1;
  c.stroke();
}

// ---------- mapa świata ----------
let wm, wctx, view = { x: 0, y: 0, k: 1.2 }, drag = null;
export function openMap() {
  const el = document.querySelector('#worldmap');
  el.style.display = 'block';
  el.innerHTML = `<canvas></canvas><div class="map-top"><b>Mapa świata — Eldmar</b><small>przeciągnij: przesuń • kółko: zoom • M/Tab: zamknij</small><button id="map-x">✕</button></div>
  <div class="map-legend">${BIOMES.map((b) => `<span><i style="background:${b.ground}"></i>${b.name} (${b.lvl[0]}–${b.lvl[1]})</span>`).join('')}</div>`;
  wm = el.querySelector('canvas');
  wctx = wm.getContext('2d');
  view.x = G.player.x;
  view.y = G.player.y;
  el.querySelector('#map-x').onclick = () => G.togglePanel('map', false);
  wm.addEventListener('mousedown', (e) => { drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; });
  wm.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const dx = (e.clientX - drag.x) / view.k, dy = (e.clientY - drag.y) / view.k;
    // odwrotność izometrii
    view.x = drag.vx - (dx + 2 * dy) / 2;
    view.y = drag.vy - (2 * dy - dx) / 2;
    drawWorldMap();
  });
  addEventListener('mouseup', () => (drag = null));
  wm.addEventListener('wheel', (e) => {
    e.preventDefault();
    view.k = Math.min(6, Math.max(0.25, view.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
    drawWorldMap();
  }, { passive: false });
  drawWorldMap();
}
export function closeMap() {
  const el = document.querySelector('#worldmap');
  if (!el) return;
  el.style.display = 'none';
  el.innerHTML = '';
  wm = null;
}

export function drawWorldMap() {
  if (!wm) return;
  const d = devicePixelRatio || 1;
  const W = innerWidth, H = innerHeight;
  wm.width = W * d;
  wm.height = H * d;
  wm.style.width = W + 'px';
  wm.style.height = H + 'px';
  const c = wctx;
  c.setTransform(d, 0, 0, d, 0, 0);
  c.fillStyle = '#0a0908';
  c.fillRect(0, 0, W, H);
  c.imageSmoothingEnabled = false;
  const k = view.k;
  isoTransform(c, k, view.x, view.y, W / 2, H / 2, d);
  for (const key of G.explored) {
    const [cx, cy] = key.split(',').map(Number);
    c.drawImage(chunkMini(cx, cy), cx * CHUNK, cy * CHUNK, CHUNK + 0.05, CHUNK + 0.05);
  }
  c.setTransform(d, 0, 0, d, 0, 0);
  const pt = (x, y) => isoPt(k, view.x, view.y, W / 2, H / 2, x, y);
  c.font = 'bold 12px Georgia';
  c.textAlign = 'center';
  const p = G.player;
  for (const w of WAYPOINTS) {
    const known = p.save.waypoints.includes(w.id);
    const q = pt(w.x, w.y);
    diamond(c, q.x, q.y, 6, known ? '#60c0ff' : '#405060');
    if (known) {
      c.fillStyle = '#000';
      c.fillText(w.name, q.x + 1, q.y - 9);
      c.fillStyle = '#cfe8ff';
      c.fillText(w.name, q.x, q.y - 10);
    }
  }
  for (const b of BOSSES) {
    const s = BOSS_SPOTS[b.id];
    const ck = Math.floor(s.x / CHUNK) + ',' + Math.floor(s.y / CHUNK);
    if (!G.explored.has(ck)) continue;
    const q = pt(s.x, s.y);
    const dead = p.save.bossKills[b.id];
    c.fillStyle = dead ? '#806060' : '#ff3030';
    c.font = 'bold 16px serif';
    c.fillText('☠', q.x, q.y + 5);
    c.font = '11px Georgia';
    c.fillStyle = '#ffb0a0';
    c.fillText(b.name.split(',')[0], q.x, q.y + 18);
  }
  const q = pt(p.x, p.y);
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(q.x, q.y, 5, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#000';
  c.stroke();
  c.font = 'bold 13px Georgia';
  c.fillStyle = '#ffe8a0';
  c.fillText(`${regionName(p.x, p.y)}`, q.x, q.y + 20);
}
