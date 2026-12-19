// Panel drzewa pasywnego
import { G } from '../state.js';
import { TREE, canRefund, themeColor, startNodeFor } from '../passives.js';
import { CLASSES } from '../data/classes.js';
import { statLine } from '../data/statdefs.js';
import { showTooltip, hideTooltip, notify } from './hud.js';
import { sfx } from '../audio.js';
import { esc, mix } from '../util.js';

let cv, ctx, view = { x: 0, y: 0, z: 0.7 }, hover = null, path = null, drag = null;
const refundCost = () => 10 + G.player.save.level * 5;

export function openTree() {
  const el = document.querySelector('#tree');
  el.style.display = 'block';
  el.innerHTML = `<canvas></canvas><div class="tree-top"><b>Drzewo umiejętności pasywnych</b><span id="tree-pts"></span>
  <small>LPM: przydziel (także całą ścieżkę) • PPM: zwróć węzeł (${refundCost()} zł) • przeciągnij: przesuń • kółko: zoom</small><button id="tree-x">✕</button></div>`;
  cv = el.querySelector('canvas');
  ctx = cv.getContext('2d');
  resize();
  const start = startNodeFor(G.player.save.cls);
  view.x = -start.x * view.z;
  view.y = -start.y * view.z;
  el.querySelector('#tree-x').onclick = () => G.togglePanel('tree', false);
  cv.addEventListener('mousemove', onMove);
  cv.addEventListener('mousedown', onDown);
  cv.addEventListener('mouseup', onUp);
  cv.addEventListener('mouseleave', () => { hover = null; path = null; hideTooltip(); drag = null; draw(); });
  cv.addEventListener('wheel', onWheel, { passive: false });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('resize', resize);
  draw();
}

export function closeTree() {
  const el = document.querySelector('#tree');
  if (!el) return;
  el.style.display = 'none';
  el.innerHTML = '';
  window.removeEventListener('resize', resize);
  hideTooltip();
  cv = null;
}

function resize() {
  if (!cv) return;
  const d = devicePixelRatio || 1;
  cv.width = innerWidth * d;
  cv.height = innerHeight * d;
  cv.style.width = innerWidth + 'px';
  cv.style.height = innerHeight + 'px';
  draw();
}

const toScreen = (n) => ({ x: innerWidth / 2 + view.x + n.x * view.z, y: innerHeight / 2 + view.y + n.y * view.z });
const nodeR = (n) => (n.type === 'start' ? 20 : n.type === 'keystone' ? 17 : n.type === 'notable' ? 12 : 7);

function findPath(alloc, target, cls) {
  // BFS od zbioru przydzielonych do celu
  const prev = new Map();
  const q = [];
  for (const id of alloc) { q.push(id); prev.set(id, null); }
  while (q.length) {
    const c = q.shift();
    if (c === target) break;
    const n = TREE.byId[c];
    if (n.type === 'keystone' && c !== target && !alloc.has(c)) continue;
    for (const a of n.adj) {
      if (prev.has(a)) continue;
      const an = TREE.byId[a];
      if (an.type === 'start' && an.cls !== cls) continue;
      prev.set(a, c);
      q.push(a);
    }
  }
  if (!prev.has(target)) return null;
  const out = [];
  let c = target;
  while (c && !alloc.has(c)) { out.push(c); c = prev.get(c); }
  return out.reverse();
}

function draw() {
  if (!cv) return;
  const d = devicePixelRatio || 1;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const g = ctx.createRadialGradient(innerWidth / 2, innerHeight / 2, 50, innerWidth / 2, innerHeight / 2, Math.max(innerWidth, innerHeight));
  g.addColorStop(0, '#1a1712');
  g.addColorStop(1, '#060505');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, innerWidth, innerHeight);
  const s = G.player.save;
  const alloc = new Set(s.passives);
  const pathSet = new Set(path || []);
  // krawędzie
  for (const [a, b] of TREE.edges) {
    const A = TREE.byId[a], B = TREE.byId[b];
    const pa = toScreen(A), pb = toScreen(B);
    const ia = alloc.has(a), ib = alloc.has(b);
    if (ia && ib) { ctx.strokeStyle = '#e8c060'; ctx.lineWidth = 4 * Math.max(0.6, view.z); }
    else if ((pathSet.has(a) || ia) && (pathSet.has(b) || ib)) { ctx.strokeStyle = '#80e080'; ctx.lineWidth = 3 * Math.max(0.6, view.z); }
    else if (ia || ib) { ctx.strokeStyle = '#8a7a50'; ctx.lineWidth = 2.5 * Math.max(0.6, view.z); }
    else { ctx.strokeStyle = '#3a342a'; ctx.lineWidth = 2 * Math.max(0.6, view.z); }
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }
  // węzły
  for (const n of TREE.nodes) {
    const p = toScreen(n);
    if (p.x < -40 || p.y < -40 || p.x > innerWidth + 40 || p.y > innerHeight + 40) continue;
    const r = nodeR(n) * Math.max(0.55, view.z);
    const on = alloc.has(n.id);
    const avail = !on && n.adj.some((a) => alloc.has(a)) && n.type !== 'start';
    const col = themeColor(n.theme);
    ctx.beginPath();
    if (n.type === 'keystone') {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, rr = i % 2 ? r * 0.75 : r;
        ctx.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr);
      }
      ctx.closePath();
    } else ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = on ? col : pathSet.has(n.id) ? '#2a4a2a' : mix(col, '#14120e', n.type === 'small' ? 0.78 : 0.6);
    ctx.fill();
    ctx.lineWidth = n.type === 'small' ? 2 : 3;
    ctx.strokeStyle = on ? '#ffe8a0' : avail ? '#e0e0a0' : pathSet.has(n.id) ? '#80e080' : n.type === 'start' ? col : '#5a5040';
    ctx.stroke();
    if (n.type === 'start') {
      ctx.fillStyle = on ? '#1a1410' : col;
      ctx.font = `bold ${Math.round(11 * Math.max(0.7, view.z))}px Georgia`;
      ctx.textAlign = 'center';
      ctx.fillText(CLASSES[n.cls].abbr, p.x, p.y + 4);
      ctx.fillStyle = col;
      ctx.font = `bold ${Math.round(14 * Math.max(0.7, view.z))}px Georgia`;
      const lx = p.x * 1 + (p.x - (innerWidth / 2 + view.x)) * 0.35;
      const ly = p.y + (p.y - (innerHeight / 2 + view.y)) * 0.35;
      ctx.fillText(CLASSES[n.cls].name, lx, ly);
    }
    if (hover === n) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const pts = document.querySelector('#tree-pts');
  if (pts) pts.textContent = `Punkty: ${s.passivePoints} • przydzielone: ${s.passives.length - 1}`;
}

function nodeAt(mx, my) {
  let best = null, bd = 1e9;
  for (const n of TREE.nodes) {
    const p = toScreen(n);
    const d = Math.hypot(p.x - mx, p.y - my);
    const r = nodeR(n) * Math.max(0.55, view.z) + 4;
    if (d < r && d < bd) { bd = d; best = n; }
  }
  return best;
}

function onMove(e) {
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) {
      view.x = drag.vx + dx;
      view.y = drag.vy + dy;
      draw();
      return;
    }
  }
  const n = nodeAt(e.clientX, e.clientY);
  if (n !== hover) {
    hover = n;
    const s = G.player.save;
    const alloc = new Set(s.passives);
    path = n && !alloc.has(n.id) && n.type !== 'start' ? findPath(alloc, n.id, s.cls) : null;
    if (n) showTooltip(nodeTooltip(n, alloc, path), { x: e.clientX + 10, y: e.clientY });
    else hideTooltip();
    draw();
  }
}

function nodeTooltip(n, alloc, pth) {
  const col = themeColor(n.theme);
  const kind = { small: 'Węzeł', notable: 'Węzeł znaczący', keystone: 'Kamień węgielny', start: 'Początek klasy' }[n.type];
  let h = `<div class="tt"><div class="tt-h" style="color:${col}">${esc(n.name || kind)}</div><div class="tt-sub">${kind}</div>`;
  for (const k in n.stats || {}) h += `<div class="tt-l mod">${esc(statLine(k, n.stats[k]))}</div>`;
  if (alloc.has(n.id) && n.type !== 'start') h += `<div class="tt-l hint">PPM: zwróć za ${refundCost()} zł</div>`;
  else if (pth && pth.length) h += `<div class="tt-l hint">Koszt: ${pth.length} pkt (masz ${G.player.save.passivePoints}) — kliknij, aby przydzielić</div>`;
  else if (n.type === 'start') h += `<div class="tt-l dim">Punkt startowy klasy</div>`;
  h += '</div>';
  return h;
}

function onDown(e) {
  if (e.button === 0) drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
  if (e.button === 2) {
    const n = nodeAt(e.clientX, e.clientY);
    if (!n) return;
    const s = G.player.save;
    const alloc = new Set(s.passives);
    if (!alloc.has(n.id)) return;
    if (!canRefund(alloc, n.id, s.cls)) return notify('Nie można zwrócić — odłączyłoby to inne węzły', 'warn');
    const c = refundCost();
    if (s.gold < c) return notify(`Zwrot kosztuje ${c} zł`, 'warn');
    s.gold -= c;
    s.passives = s.passives.filter((x) => x !== n.id);
    s.passivePoints++;
    sfx('coins', null, { n: 3 });
    G.player.recalc();
    hover = null;
    hideTooltip();
    draw();
  }
}

function onUp(e) {
  if (e.button !== 0) return;
  const wasDrag = drag && drag.moved;
  drag = null;
  if (wasDrag) return;
  const n = nodeAt(e.clientX, e.clientY);
  if (!n) return;
  const s = G.player.save;
  const alloc = new Set(s.passives);
  if (alloc.has(n.id) || n.type === 'start') return;
  const pth = findPath(alloc, n.id, s.cls);
  if (!pth) return;
  if (pth.length > s.passivePoints) return notify(`Potrzebujesz ${pth.length} punktów`, 'warn');
  s.passives.push(...pth);
  s.passivePoints -= pth.length;
  sfx(n.type === 'keystone' ? 'skillup' : 'passive', null, { pitch: n.type === 'keystone' ? 0.8 : undefined });
  G.player.recalc();
  path = null;
  hover = null;
  hideTooltip();
  draw();
}

function onWheel(e) {
  e.preventDefault();
  const f = e.deltaY < 0 ? 1.12 : 1 / 1.12;
  const nz = Math.min(2, Math.max(0.25, view.z * f));
  const mx = e.clientX - innerWidth / 2, my = e.clientY - innerHeight / 2;
  view.x = mx - (mx - view.x) * (nz / view.z);
  view.y = my - (my - view.y) * (nz / view.z);
  view.z = nz;
  draw();
}
