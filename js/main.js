// Kroniki Popiołu — główna pętla, wejście, start gry
import { G, CHUNK } from './state.js';
import { initWorld, getChunk, STRUCTURES, WAYPOINTS, HOUSES } from './world.js';
import { fromScreen, toScreen } from './iso.js';
import { newSave, buildPlayer, updatePlayer, startDodge, usePotion, hooks as playerHooks } from './player.js';
import { updateMonsters, updateSpawns } from './monsters.js';
import { hooks as combatHooks, updateProjectiles, updateEffects, updateParticles } from './combat.js';
import { onMonsterDeath, updateGroundItems, pickup, interactDecor } from './loot.js';
import { render } from './render.js';
import { buildHud, updateHud, notify, bigNotice, hideTooltip } from './ui/hud.js';
import { initPanels, togglePanel, closeAll, refresh, dropCursorToGround, showDeath, showHelp, STASH_SIZE, anyOpen } from './ui/panels.js';
import { initMinimap, drawMinimap } from './ui/map.js';
import { showMenu } from './ui/menu.js';
import { showTitle } from './ui/title.js';
import { saveGame, loadStash } from './save.js';
import { dist, clamp } from './util.js';
import { updateAudio, toggleMute, sfx } from './audio.js';
import { FP, toggleFpv, fpvHover, lockPointer } from './fpv.js';

const canvas = document.querySelector('#game');
G.canvas = canvas;
G.ctx = canvas.getContext('2d');
G.usedDecor = new Set();
G.notify = notify;
G.saveGame = saveGame;
G.usePotion = () => G.player && usePotion(G.player);

function resize() {
  G.dpr = Math.min(2, devicePixelRatio || 1);
  G.W = innerWidth;
  G.H = innerHeight;
  canvas.width = G.W * G.dpr;
  canvas.height = G.H * G.dpr;
  canvas.style.width = G.W + 'px';
  canvas.style.height = G.H + 'px';
}
addEventListener('resize', resize);
resize();

// ---------- NPC ----------
function setupNpcs() {
  G.npcs = [
    { id: 'vendor', name: 'Kupiec Aldric', title: 'Handel i hazard', x: 3.5, y: -4.5, facing: 2.2,
      look: { skin: '#e2b48e', armor: '#6a4a8a', trim: '#e0c060', hair: '#5a3a20', beard: true, robe: true, weapon: null } },
    { id: 'stash', name: 'Skrytka', title: 'Wspólny schowek', x: -4.5, y: 3.5, chest: true },
    { id: 'healer', name: 'Siostra Miriam', title: 'Uzdrowicielka', x: 6.5, y: 2.5, facing: 3.5,
      look: { skin: '#f0cfb0', armor: '#e8e0d0', trim: '#c03030', hair: '#3a2a1a', robe: true, longHair: true, weapon: null } },
  ];
  const inn = HOUSES.find((h) => h.kind === 'karczma');
  if (inn) {
    G.npcs.push({ id: 'innkeeper', name: 'Karczmarz Bogdan', title: 'Plotki i opowieści', x: inn.x + 2.6, y: inn.y + 0.55, facing: 1.3, house: inn,
      look: { skin: '#e8b890', armor: '#8a6a40', trim: '#e8e0d0', hair: '#6a4a2a', beard: true, weapon: null } });
  }
}

// plotki karczmarza (podpowiedzi, gdzie szukać bossów)
const RUMORS = [
  'Grimmar Rzeźnik, herszt bandytów, rozbił obóz niedaleko miasta — między drogą do Oazy Karim a drogą do Chaty Zielarki.',
  'Drwale z Obozu Drwali gadają o gnieździe Arachnei, Matki Pająków, głęboko w Mrocznym Lesie, za Ruinami Strażnicy.',
  'Morwena, Pani Mokradeł, ma swoje leże w pobliżu Zatopionego Klasztoru. Nie pij tamtejszej wody.',
  'Przy Bramie Grobowców na pustyni budzi się Sethkar, Przeklęty Faraon. Kupcy omijają to miejsce szerokim łukiem.',
  'Za Twierdzą Mrozu podobno chodzi Hrimgar, Lodowy Tytan. Weź ciepły płaszcz… i dużo mikstur.',
  'Na samym skraju świata, w Popielnych Pustkowiach, włada Azgaroth, Pan Popiołów. Nikt stamtąd nie wrócił w jednym kawałku.',
  'Kapliczki w dziczy dają potężne błogosławieństwa — ale tylko raz. Szukaj ich wszędzie.',
  'Aldric uprawia hazard przedmiotami. Czasem ktoś wyciągnie u niego coś unikatowego!',
  'Skrytka obok placu jest wspólna dla wszystkich bohaterów. Możesz tak przekazywać łupy.',
  'Siostra Miriam za darmo opatrzy rany i uzupełni mikstury. Dobra kobieta.',
];
let rumorIdx = Math.floor(Math.random() * RUMORS.length);

// ---------- start ----------
function startGame(save, cls, name) {
  if (!save) {
    save = newSave(cls, name);
  }
  initWorld(20261219);
  G.monsters = [];
  G.projectiles = [];
  G.effects = [];
  G.particles = [];
  G.popups = [];
  G.groundItems = [];
  G.chunkState.clear();
  G.bossState = {};
  G.vendor = null;
  G.usedDecor = new Set();
  G.explored = new Set(save.explored || []);
  G.stash = loadStash();
  while (G.stash.length < STASH_SIZE) G.stash.push(null);
  setupNpcs();
  G.player = buildPlayer(save);
  G.cam.x = G.player.x;
  G.cam.y = G.player.y;
  G.running = true;
  G.paused = false;
  document.querySelector('#game-ui').style.display = 'block';
  buildHud();
  initPanels();
  initMinimap();
  refresh();
  saveGame();
  bigNotice('Przystań Świtu', save.level === 1 && save.kills === 0 ? 'Witaj w Eldmarze. Naciśnij H, aby zobaczyć sterowanie.' : `Witaj ponownie, ${save.name}`);
}

G.quitToMenu = () => {
  if (FP.on) toggleFpv(false);
  G.running = false;
  G.player = null;
  closeAll();
  document.querySelector('#game-ui').style.display = 'none';
  showMenu(startGame);
};

// ---------- interakcje ----------
playerHooks.interact = (p, it) => {
  if (it.kind === 'item') {
    if (G.groundItems.includes(it.g)) pickup(p, it.g);
  } else if (it.kind === 'npc') {
    const n = it.npc;
    if (n.id === 'vendor') togglePanel('vendor', true);
    else if (n.id === 'stash') togglePanel('stash', true);
    else if (n.id === 'innkeeper') {
      const r = RUMORS[rumorIdx++ % RUMORS.length];
      notify(`Bogdan: „${r}”`, 'info');
      sfx('click');
    } else if (n.id === 'healer') {
      p.hp = p.maxHp;
      p.status = {};
      p.save.potions.charges = p.save.potions.max;
      notify('Siostra Miriam leczy twoje rany', 'good');
    }
  } else if (it.kind === 'decor') interactDecor(p, it.d);
  else if (it.kind === 'waypoint') togglePanel('waypoints', true);
};
combatHooks.onMonsterDeath = onMonsterDeath;
combatHooks.onPlayerDeath = (p) => {
  p.action = p.spin = p.dash = p.dodge = null;
  setTimeout(() => showDeath(), 900);
};

// ---------- wejście ----------
const M = G.mouse;
addEventListener('mousemove', (e) => {
  M.px = e.clientX;
  M.py = e.clientY;
  M.overUI = e.target !== canvas;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (!G.running || G.paused) return;
  const p = G.player;
  if (!p || p.dead) return;
  // widok z oczu: pierwszy klik przejmuje mysz (bez ataku)
  if (FP.on && !FP.locked && !FP.noLock && !G.cursorItem && !G.ui.panels.size) { lockPointer(); return; }
  if (e.button === 2) { M.right = true; return; }
  if (e.button !== 0) return;
  M.left = true;
  if (G.cursorItem) { dropCursorToGround(); return; }
  if (G.ui.panels.has('waypoints')) togglePanel('waypoints', false);
  if (G.hoverItem) {
    const g = G.hoverItem;
    p.interact = { kind: 'item', g, x: g.x, y: g.y, reach: 1.3 };
    p.lmb = null;
    return;
  }
  if (G.hoverNpc) {
    const n = G.hoverNpc;
    p.interact = { kind: 'npc', npc: n, x: n.x, y: n.y, reach: 2 };
    p.lmb = null;
    return;
  }
  if (G.hoverWp) {
    p.interact = { kind: 'waypoint', x: G.hoverWp.x + 0.5, y: G.hoverWp.y + 0.5, reach: 2.2 };
    p.lmb = null;
    return;
  }
  if (G.hoverDecor) {
    const d = G.hoverDecor;
    p.interact = { kind: 'decor', d, x: d.x, y: d.y, reach: 1.7 };
    p.lmb = null;
    return;
  }
  p.interact = null;
  if (G.hoverMonster) p.lmb = { type: 'attack', target: G.hoverMonster };
  else if (e.shiftKey || FP.on) p.lmb = { type: 'force' };
  else {
    p.lmb = { type: 'move' };
    p.moveTo = { x: M.wx, y: M.wy };
    p.approach = null;
  }
});
addEventListener('mouseup', (e) => {
  if (e.button === 0) M.left = false;
  if (e.button === 2) M.right = false;
});
canvas.addEventListener('wheel', (e) => {
  if (!G.running || FP.on) return;
  G.cam.zoom = clamp(G.cam.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08), 0.6, 1.6);
}, { passive: false });

addEventListener('keydown', (e) => {
  if (!G.running) return;
  if (e.target && e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === 'tab' || k === 'alt') e.preventDefault();
  if (e.repeat && !['q', 'e', 'r', 'f', 'w', 'a', 's', 'd'].includes(k)) return;
  G.keys[k] = true;
  if (k === 'shift') G.keys.shift = true;
  const p = G.player;
  if (k === 'escape') {
    if (G.cursorItem) { dropCursorToGround(); return; }
    if (anyOpen() && !G.ui.panels.has('menu')) closeAll();
    else togglePanel('menu');
    return;
  }
  if (G.paused) return;
  if (e.code === 'Backquote' || k === '`' || k === 'v') { toggleFpv(); return; }
  switch (k) {
    case 'i': togglePanel('inv'); break;
    case 'c': togglePanel('char'); break;
    case 'k': togglePanel('skills'); break;
    case 'p': togglePanel('tree'); break;
    case 'm': case 'tab': togglePanel('map'); break;
    case 'h': G.paused = true; showHelp(); break;
    case ' ': e.preventDefault(); p && startDodge(p); break;
    case '1': p && usePotion(p); break;
    case 'n': notify(toggleMute() ? 'Dźwięk wyciszony (N)' : 'Dźwięk włączony (N)', 'info'); break;
  }
});
addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  G.keys[k] = false;
});
addEventListener('blur', () => {
  G.keys = {};
  M.left = M.right = false;
});
addEventListener('beforeunload', () => { if (G.running) saveGame(); });

// ---------- wskazywanie myszą ----------
function updateHover() {
  const w = fromScreen(M.px, M.py);
  M.wx = w.x;
  M.wy = w.y;
  G.hoverMonster = G.hoverItem = G.hoverNpc = G.hoverDecor = G.hoverWp = null;
  if (M.overUI || G.ui.panels.has('tree') || G.ui.panels.has('map')) return;
  // etykiety przedmiotów
  for (const r of G.labelRects) {
    if (M.px >= r.x && M.px <= r.x + r.w && M.py >= r.y && M.py <= r.y + r.h) { G.hoverItem = r.g; return; }
  }
  const z = G.cam.zoom;
  let best = null, bd = 1e9;
  for (const m of G.monsters) {
    if (m.dead) continue;
    const s = toScreen(m.x, m.y);
    const cy = s.y - 20 * m.scale * z;
    const dx = M.px - s.x, dy = M.py - cy;
    const rr = (18 + 10 * m.scale) * z;
    const d = dx * dx + dy * dy;
    if (d < rr * rr && d < bd) { bd = d; best = m; }
  }
  if (best) { G.hoverMonster = best; return; }
  for (const n of G.npcs) {
    if (n.house && n.house.open < 0.5) continue;
    const s = toScreen(n.x, n.y);
    if (Math.abs(M.px - s.x) < 18 * z && M.py < s.y + 4 && M.py > s.y - 60 * z) { G.hoverNpc = n; return; }
  }
  for (const s of STRUCTURES) {
    if (s.type !== 'waypoint') continue;
    const q = toScreen(s.x + 0.5, s.y + 0.5);
    if (Math.abs(M.px - q.x) < 16 * z && M.py < q.y + 6 && M.py > q.y - 66 * z) { G.hoverWp = s.wp; return; }
  }
  // kapliczki/skrzynie
  const p = G.player;
  const pcx = Math.floor(w.x / CHUNK), pcy = Math.floor(w.y / CHUNK);
  for (let cy = pcy - 1; cy <= pcy + 1; cy++)
    for (let cx = pcx - 1; cx <= pcx + 1; cx++) {
      for (const d of getChunk(cx, cy).decor) {
        if (!d.id || G.usedDecor.has(d.id)) continue;
        const s = toScreen(d.x, d.y);
        if (Math.abs(M.px - s.x) < 18 * z && M.py < s.y + 6 && M.py > s.y - 50 * z) { G.hoverDecor = d; return; }
      }
    }
  void p;
}

// ---------- pętla ----------
let last = performance.now();
let exploreT = 0, saveT = 0, mmT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  updateAudio(Math.min(dt, 0.05));
  if (!G.running) return;
  dt = Math.min(dt, 0.05);
  // krótkie zatrzymanie przy mocnych trafieniach
  if (G.hitStop > 0) { G.hitStop -= dt; dt *= 0.12; }
  if (G.hurtFlash > 0) G.hurtFlash = Math.max(0, G.hurtFlash - dt * 2.5);
  const p = G.player;
  if (!G.paused) {
    G.time += dt;
    G.uiBlocking = G.ui.panels.has('tree') || G.ui.panels.has('map');
    if (FP.on) fpvHover();
    else updateHover();
    updatePlayer(p, dt);
    updateMonsters(dt);
    updateSpawns(dt);
    updateProjectiles(dt);
    updateEffects(dt);
    updateParticles(dt);
    updateGroundItems(dt);
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt);
    // kamera
    G.cam.x += (p.x - G.cam.x) * Math.min(1, dt * 8);
    G.cam.y += (p.y - G.cam.y) * Math.min(1, dt * 8);
    exploreT -= dt;
    if (exploreT <= 0) {
      exploreT = 0.5;
      const pcx = Math.floor(p.x / CHUNK), pcy = Math.floor(p.y / CHUNK);
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) G.explored.add(pcx + x + ',' + (pcy + y));
    }
    saveT += dt;
    if (saveT > 30) { saveT = 0; saveGame(); }
    // zamykanie okien kupca przy oddaleniu
    if ((G.ui.panels.has('vendor') || G.ui.panels.has('stash')) && !p.inSafe) { togglePanel('vendor', false); togglePanel('stash', false); }
  }
  render();
  updateHud();
  mmT -= dt;
  if (mmT <= 0) { mmT = 0.1; drawMinimap(); }
  canvas.style.cursor = FP.on ? (FP.locked ? 'none' : 'none') : G.hoverMonster ? 'crosshair' : G.hoverItem || G.hoverNpc || G.hoverDecor || G.hoverWp ? 'pointer' : 'default';
}
requestAnimationFrame(frame);

showTitle(() => showMenu(startGame));
window.__G = G; // pomoc przy debugowaniu w konsoli
// klik przycisków interfejsu
addEventListener('click', (e) => { if (e.target.closest && e.target.closest('button')) sfx('click'); }, true);
void WAYPOINTS; void dist; void hideTooltip;
