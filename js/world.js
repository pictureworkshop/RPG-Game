// Generowanie jednego, wielkiego świata: biomy, poziomy stref, drogi, osady, kolizje, cache chunków
import { CHUNK, G } from './state.js';
import { fbm, hash2, noise2, clamp, lerp, distToSegment, shade, mix, hexToRgb } from './util.js';
import { HW, HH } from './iso.js';

export const WORLD_R = 1000;
export const T = { GROUND: 0, WATER: 1, ROAD: 2, COBBLE: 3, LAVA: 4, ICE: 5, VOID: 6, ARENA: 7 };

export const BIOMES = [
  { id: 'meadow', name: 'Dolina Świtu', ground: '#5d7d38', ground2: '#6e8c42', dark: '#4a6a2c', water: '#2d6488', road: '#8a7350', lvl: [1, 8], amb: 0.0, tint: null },
  { id: 'forest', name: 'Mroczny Las', ground: '#36492a', ground2: '#43552f', dark: '#2a3a20', water: '#24404e', road: '#5e5038', lvl: [8, 22], amb: 0.25, tint: 'rgba(10,30,20,0.18)' },
  { id: 'swamp', name: 'Gnijące Mokradła', ground: '#454a30', ground2: '#52553a', dark: '#383b26', water: '#33432f', road: '#5a5038', lvl: [15, 30], amb: 0.3, tint: 'rgba(30,40,10,0.2)' },
  { id: 'desert', name: 'Pustynia Sethkar', ground: '#c9a764', ground2: '#d6b773', dark: '#b08f52', water: '#2f8aa0', road: '#a88a5a', lvl: [24, 38], amb: 0.0, tint: 'rgba(80,50,10,0.06)' },
  { id: 'snow', name: 'Mroźne Szczyty', ground: '#d4dce6', ground2: '#c3cfdc', dark: '#a8b6c8', water: '#9cc6de', road: '#8e8a86', lvl: [33, 46], amb: 0.15, tint: 'rgba(40,60,110,0.12)' },
  { id: 'ash', name: 'Popielne Pustkowia', ground: '#3a3130', ground2: '#463936', dark: '#2a2222', water: '#ff5a10', road: '#4a3a34', lvl: [45, 60], amb: 0.45, tint: 'rgba(60,10,0,0.22)' },
];

const S = () => G.seed;

// ---------- Ważne miejsca ----------
const polar = (deg, d) => ({ x: Math.round(Math.cos((deg * Math.PI) / 180) * d), y: Math.round(Math.sin((deg * Math.PI) / 180) * d) });

export const WAYPOINTS = [
  { id: 'town', name: 'Przystań Świtu', x: 0, y: 0, town: true },
  { id: 'f1', name: 'Obóz Drwali', ...polar(180, 260) },
  { id: 'f2', name: 'Ruiny Strażnicy', ...polar(180, 520) },
  { id: 's1', name: 'Chata Zielarki', ...polar(90, 260) },
  { id: 's2', name: 'Zatopiony Klasztor', ...polar(90, 520) },
  { id: 'd1', name: 'Oaza Karim', ...polar(0, 260) },
  { id: 'd2', name: 'Brama Grobowców', ...polar(0, 520) },
  { id: 'n1', name: 'Przełęcz Wiatrów', ...polar(270, 260) },
  { id: 'n2', name: 'Twierdza Mrozu', ...polar(270, 520) },
  { id: 'a1', name: 'Ostatni Bastion', ...polar(45, 820) },
  { id: 'a2', name: 'Krater Gniewu', ...polar(225, 820) },
];

export const BOSS_SPOTS = {
  b_bandit: polar(45, 95),
  b_spider: polar(205, 640),
  b_witch: polar(115, 640),
  b_pharaoh: polar(25, 640),
  b_titan: polar(295, 640),
  b_ash: polar(135, 930),
};

const TOWN_PLAZA = 13, TOWN_WALL = 19;

// Budynki i palisada miasta
export const STRUCTURES = [];
export const HOUSES = [];

// Wyposażenie wnętrz: pozycje względem lewego-górnego rogu domu (w kaflach)
const B = (x, y) => ({ k: 'barrel', x, y, w: 0.5, h: 0.5, solid: true });
const ST = (x, y) => ({ k: 'stool', x, y, w: 0.32, h: 0.32, solid: false });
const CR = (x, y, sz = 0.6) => ({ k: 'crate', x, y, w: sz, h: sz, solid: true });
const LAYOUTS = {
  dom: [
    { k: 'bed', x: 0.12, y: 0.12, w: 1.0, h: 1.7, solid: true },
    { k: 'hearth', x: 2.0, y: 0.04, w: 1.2, h: 0.55, solid: true },
    { k: 'table', x: 2.1, y: 1.6, w: 1.2, h: 0.8, solid: true }, ST(1.65, 1.85), ST(3.5, 1.85),
    { k: 'chest', x: 4.1, y: 0.15, w: 0.75, h: 0.5, solid: true }, B(4.35, 3.3),
    { k: 'shelf', x: 0.04, y: 2.4, w: 0.3, h: 1.2, solid: true, side: true },
  ],
  dom2: [
    { k: 'bed', x: 0.12, y: 0.12, w: 1.7, h: 1.0, solid: true },
    { k: 'shelf', x: 2.3, y: 0.04, w: 1.5, h: 0.3, solid: true },
    { k: 'table', x: 0.4, y: 2.2, w: 0.9, h: 1.2, solid: true }, ST(1.5, 2.65),
    B(3.35, 1.9), B(3.35, 2.55), CR(0.2, 4.15),
  ],
  kuznia: [
    { k: 'forge', x: 0.1, y: 0.1, w: 1.6, h: 1.2, solid: true },
    { k: 'anvil', x: 2.2, y: 1.9, w: 0.8, h: 0.45, solid: true },
    { k: 'rack', x: 2.9, y: 0.04, w: 1.9, h: 0.35, solid: true },
    { k: 'bench', x: 0.12, y: 2.6, w: 0.7, h: 1.6, solid: true },
    B(4.35, 2.2), CR(4.2, 3.0, 0.7), { k: 'tub', x: 3.2, y: 1.6, w: 0.6, h: 0.6, solid: true },
  ],
  karczma: [
    { k: 'counter', x: 0.3, y: 0.9, w: 2.8, h: 0.5, solid: true },
    B(0.3, 0.12), B(0.95, 0.12), B(1.6, 0.12), { k: 'shelf', x: 2.3, y: 0.04, w: 1.1, h: 0.3, solid: true },
    { k: 'hearth', x: 4.4, y: 0.04, w: 1.3, h: 0.55, solid: true },
    { k: 'table', x: 0.8, y: 2.7, w: 1.0, h: 0.8, solid: true }, ST(0.35, 2.95), ST(2.05, 2.95),
    { k: 'table', x: 4.0, y: 2.4, w: 1.0, h: 0.8, solid: true }, ST(3.55, 2.65), ST(5.25, 2.65), ST(4.35, 1.95),
    B(5.4, 4.3),
  ],
  szopa: [
    { k: 'hay', x: 0.1, y: 0.1, w: 1.3, h: 1.0, solid: true },
    CR(2.2, 0.15), CR(2.25, 0.85, 0.55), B(0.2, 1.95),
  ],
};

function setupHouse(s) {
  const X0 = s.x, Y0 = s.y, X1 = s.x + s.w, Y1 = s.y + s.h;
  s.door = { x0: X0 + s.w / 2 - 0.65, x1: X0 + s.w / 2 + 0.65 };
  // ściany jako odcinki; w przedniej (y = Y1) przerwa na drzwi
  s.walls = [[X0, Y0, X1, Y0], [X0, Y0, X0, Y1], [X1, Y0, X1, Y1], [X0, Y1, s.door.x0, Y1], [s.door.x1, Y1, X1, Y1]];
  s.furn = (LAYOUTS[s.kind] || []).map((f) => ({ ...f, x: X0 + f.x, y: Y0 + f.y, house: s }));
  s.open = 0;
  return s;
}

export function houseAt(x, y, m = 0) {
  for (const s of HOUSES) if (x > s.x - m && x < s.x + s.w + m && y > s.y - m && y < s.y + s.h + m) return s;
  return null;
}

function houseBlocks(x, y, r) {
  for (const s of HOUSES) {
    if (x < s.x - r - 0.2 || x > s.x + s.w + r + 0.2 || y < s.y - r - 0.2 || y > s.y + s.h + r + 0.2) continue;
    for (const w of s.walls) if (distToSegment(x, y, w[0], w[1], w[2], w[3]) < r + 0.1) return true;
    for (const f of s.furn) {
      if (!f.solid) continue;
      const dx = Math.max(f.x - x, 0, x - (f.x + f.w)), dy = Math.max(f.y - y, 0, y - (f.y + f.h));
      if (dx * dx + dy * dy < r * r) return true;
    }
  }
  return false;
}
function buildStructures() {
  STRUCTURES.length = 0;
  const houses = [
    { x: -12, y: -12, w: 5, h: 4, hgt: 54, wall: '#8a7a62', roof: '#7a2a20', name: 'Dom', kind: 'dom' },
    { x: 6, y: -12, w: 5, h: 5, hgt: 60, wall: '#6a5f55', roof: '#3a3a44', name: 'Kuźnia', kind: 'kuznia', chimney: true },
    { x: -12, y: 5, w: 4, h: 5, hgt: 50, wall: '#8a7a62', roof: '#5a3a20', name: 'Dom', kind: 'dom2' },
    { x: 6, y: 6, w: 6, h: 5, hgt: 58, wall: '#7e705a', roof: '#2a4a6a', name: 'Karczma', kind: 'karczma', chimney: true },
    { x: -5, y: -13, w: 3, h: 3, hgt: 40, wall: '#8a7a62', roof: '#6a3a20', name: 'Szopa', kind: 'szopa' },
  ];
  HOUSES.length = 0;
  for (const h of houses) {
    const st = setupHouse({ type: 'house', ...h });
    STRUCTURES.push(st);
    HOUSES.push(st);
  }
  // palisada
  const n = Math.round(Math.PI * 2 * TOWN_WALL / 0.85);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * TOWN_WALL, y = Math.sin(a) * TOWN_WALL;
    if (Math.abs(x) < 2.6 || Math.abs(y) < 2.6) continue; // bramy
    STRUCTURES.push({ type: 'post', x: x, y: y, w: 0.6, h: 0.6 });
  }
  // obozy (osady) — ogniska i namioty
  for (const wp of WAYPOINTS) {
    STRUCTURES.push({ type: 'waypoint', x: wp.x, y: wp.y, w: 1, h: 1, wp });
    if (wp.town) continue;
    STRUCTURES.push({ type: 'tent', x: wp.x + 3, y: wp.y - 3, w: 2, h: 2, color: '#8a6a4a' });
    STRUCTURES.push({ type: 'fire', x: wp.x - 2.5, y: wp.y + 2.5, w: 0.8, h: 0.8 });
  }
}

// ---------- Drogi ----------
export const ROADS = []; // lista odcinków [ax,ay,bx,by]
function buildRoads() {
  ROADS.length = 0;
  const wp = Object.fromEntries(WAYPOINTS.map((w) => [w.id, w]));
  const paths = [
    ['town', 'f1', 'f2', 'a2'], ['town', 's1', 's2', 'a1'], ['town', 'd1', 'd2', 'a1'], ['town', 'n1', 'n2', 'a2'],
  ];
  let k = 0;
  for (const p of paths) {
    for (let i = 0; i < p.length - 1; i++) {
      const A = wp[p[i]], B = wp[p[i + 1]];
      const len = Math.hypot(B.x - A.x, B.y - A.y);
      const steps = Math.max(2, Math.round(len / 28));
      const nx = -(B.y - A.y) / len, ny = (B.x - A.x) / len;
      let prev = { x: A.x, y: A.y };
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        let x = lerp(A.x, B.x, t), y = lerp(A.y, B.y, t);
        if (s < steps && !(A.town && s === 1)) {
          const off = (hash2(k, s, 99) - 0.5) * 18;
          x += nx * off; y += ny * off;
        }
        ROADS.push([prev.x, prev.y, x, y]);
        prev = { x, y };
      }
      k++;
    }
  }
}

export function initWorld(seed) {
  G.seed = seed;
  buildStructures();
  buildRoads();
  dataCache.clear();
  canvasCache.clear();
  miniCache.clear();
}

// ---------- Biomy i poziomy ----------
export function biomeAt(x, y) {
  const d = Math.hypot(x, y);
  const nd = (fbm(x * 0.006, y * 0.006, S() + 11, 3) - 0.5) * 70;
  if (d + nd < 130) return 0;
  if (d + nd > 720) return 5;
  const ang = Math.atan2(y, x) + (fbm(x * 0.005, y * 0.005, S() + 12, 3) - 0.5) * 1.1;
  let s = Math.round(ang / (Math.PI / 2));
  s = ((s % 4) + 4) % 4;
  return [3, 2, 1, 4][s];
}

export function zoneLevel(x, y) {
  const b = biomeAt(x, y);
  const d = Math.hypot(x, y);
  const [a, z] = BIOMES[b].lvl;
  let t;
  if (b === 0) t = d / 130;
  else if (b === 5) t = (d - 720) / 260;
  else t = (d - 130) / 560;
  return Math.round(lerp(a, z, clamp(t, 0, 1)));
}

export function regionName(x, y) {
  return BIOMES[biomeAt(x, y)].name;
}

// strefy bezpieczne (osady)
export function safeInfo(x, y) {
  for (const w of WAYPOINTS) {
    const d = Math.hypot(x - w.x, y - w.y);
    const R = w.town ? TOWN_WALL + 3 : 9;
    if (d < R) return { wp: w, d, plaza: w.town ? TOWN_PLAZA : 5.5 };
  }
  return null;
}
export function isSafe(x, y) {
  return !!safeInfo(x, y);
}

function nearBoss(x, y, r) {
  for (const k in BOSS_SPOTS) {
    const b = BOSS_SPOTS[k];
    if (Math.abs(x - b.x) < r && Math.abs(y - b.y) < r && Math.hypot(x - b.x, y - b.y) < r) return true;
  }
  return false;
}

const WATER_THR = [0.7, 0.72, 0.6, 0.78, 0.68, 0.69];

function roadDist(x, y, segs) {
  let m = 99;
  for (const s of segs) {
    const d = distToSegment(x, y, s[0], s[1], s[2], s[3]);
    if (d < m) m = d;
  }
  return m;
}

function segsNear(x0, y0, x1, y1, pad) {
  const out = [];
  for (const s of ROADS) {
    if (Math.max(s[0], s[2]) < x0 - pad || Math.min(s[0], s[2]) > x1 + pad) continue;
    if (Math.max(s[1], s[3]) < y0 - pad || Math.min(s[1], s[3]) > y1 + pad) continue;
    out.push(s);
  }
  return out;
}

// typ kafla bez dekoracji
function rawTile(tx, ty, segs) {
  const px = tx + 0.5, py = ty + 0.5;
  const d = Math.hypot(px, py);
  const b = biomeAt(px, py);
  if (d > WORLD_R) return { t: T.VOID, b };
  const si = safeInfo(px, py);
  if (si && si.d < si.plaza) return { t: T.COBBLE, b };
  if (nearBoss(px, py, 7)) return { t: T.ARENA, b };
  const rd = segs ? roadDist(px, py, segs) : 99;
  if (rd < 1.3) return { t: T.ROAD, b, rd };
  if (!si && !nearBoss(px, py, 12)) {
    const wn = fbm(px * 0.028, py * 0.028, S() + 3, 3);
    if (wn > WATER_THR[b] && rd > 2.5) {
      return { t: b === 4 ? T.ICE : b === 5 ? T.LAVA : T.WATER, b, rd };
    }
  }
  if (d > WORLD_R - 8 + noise2(px * 0.2, py * 0.2, S()) * 4) return { t: T.VOID, b };
  return { t: T.GROUND, b, rd };
}

// dekoracje dla biomów: [rodzaj, prawdopodobieństwo, czy skupiska, blokuje]
const DECOR = [
  [['tree', 0.032, 1, 1], ['bush', 0.025, 0, 0], ['rock', 0.008, 0, 1], ['stump', 0.004, 0, 1]],
  [['tree', 0.14, 1, 1], ['deadtree', 0.02, 0, 1], ['mushroom', 0.03, 0, 0], ['rock', 0.008, 0, 1], ['bush', 0.03, 1, 0]],
  [['deadtree', 0.05, 1, 1], ['reeds', 0.08, 0, 0], ['mushroom', 0.03, 0, 0], ['bones', 0.01, 0, 0], ['tree', 0.02, 1, 1]],
  [['cactus', 0.018, 0, 1], ['rock', 0.014, 0, 1], ['bones', 0.012, 0, 0], ['pillar', 0.006, 1, 1]],
  [['pine', 0.1, 1, 1], ['rock', 0.015, 0, 1], ['crystal', 0.01, 0, 1], ['deadtree', 0.008, 0, 1]],
  [['burnt', 0.04, 1, 1], ['obsidian', 0.02, 0, 1], ['bones', 0.02, 0, 0], ['skull', 0.01, 0, 0]],
];

// ---------- Dane chunków ----------
const dataCache = new Map();
export function getChunk(cx, cy) {
  const key = cx + ',' + cy;
  let c = dataCache.get(key);
  if (c) return c;
  c = genChunk(cx, cy);
  dataCache.set(key, c);
  if (dataCache.size > 900) {
    // usuwamy najstarsze
    let n = 100;
    for (const k of dataCache.keys()) {
      dataCache.delete(k);
      if (--n <= 0) break;
    }
  }
  return c;
}

function genChunk(cx, cy) {
  const N = CHUNK;
  const x0 = cx * N, y0 = cy * N;
  const segs = segsNear(x0, y0, x0 + N, y0 + N, 4);
  const tiles = new Uint8Array(N * N);
  const biome = new Uint8Array(N * N);
  const blocked = new Uint8Array(N * N);
  const decor = [];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const tx = x0 + i, ty = y0 + j;
      const r = rawTile(tx, ty, segs);
      const k = j * N + i;
      tiles[k] = r.t;
      biome[k] = r.b;
      if (r.t === T.WATER || r.t === T.LAVA || r.t === T.VOID) blocked[k] = 1;
      if (r.t !== T.GROUND) continue;
      const px = tx + 0.5, py = ty + 0.5;
      if (r.rd < 2.6) continue;
      const si = safeInfo(px, py);
      if (si && (si.wp.town ? si.d < TOWN_WALL + 1.5 : si.d < 8)) continue;
      if (nearBoss(px, py, 10)) continue;
      const h = hash2(tx, ty, S() + 7);
      const cl = fbm(px * 0.045, py * 0.045, S() + 5, 3);
      let acc = 0;
      for (const [kind, p, clus, blk] of DECOR[r.b]) {
        acc += clus ? (cl > 0.55 ? p * 3.2 : p * 0.25) : p;
        if (h < acc) {
          const ox = (hash2(tx, ty, S() + 8) - 0.5) * 0.5, oy = (hash2(tx, ty, S() + 9) - 0.5) * 0.5;
          decor.push({ x: px + ox, y: py + oy, k: kind, s: 0.8 + hash2(tx, ty, S() + 10) * 0.45, v: hash2(tx, ty, S() + 11), b: blk });
          if (blk) blocked[k] = 1;
          break;
        }
      }
    }
  }
  // struktury
  for (const s of STRUCTURES) {
    if (s.type === 'fire' || s.type === 'house') continue;
    const sx0 = Math.floor(s.x), sy0 = Math.floor(s.y);
    const sx1 = Math.ceil(s.x + (s.type === 'post' ? 0 : s.w)) - (s.type === 'post' ? 0 : 1);
    const sy1 = Math.ceil(s.y + (s.type === 'post' ? 0 : s.h)) - (s.type === 'post' ? 0 : 1);
    for (let ty = sy0; ty <= sy1; ty++)
      for (let tx = sx0; tx <= sx1; tx++) {
        const i = tx - x0, j = ty - y0;
        if (i >= 0 && j >= 0 && i < N && j < N) blocked[j * N + i] = 1;
      }
  }
  // kapliczki i skrzynie (rzadkie, deterministyczne)
  const hc = hash2(cx, cy, S() + 31);
  const ccx = x0 + 4 + Math.floor(hash2(cx, cy, S() + 32) * 8), ccy = y0 + 4 + Math.floor(hash2(cx, cy, S() + 33) * 8);
  const kk = (ccy - y0) * N + (ccx - x0);
  if (tiles[kk] === T.GROUND && !blocked[kk] && !isSafe(ccx, ccy) && Math.hypot(ccx, ccy) > 25) {
    if (hc < 0.035) {
      decor.push({ x: ccx + 0.5, y: ccy + 0.5, k: 'shrine', s: 1, v: hash2(cx, cy, S() + 34), b: 1, id: 'sh' + cx + ',' + cy });
      blocked[kk] = 1;
    } else if (hc < 0.085) {
      decor.push({ x: ccx + 0.5, y: ccy + 0.5, k: 'chest', s: 1, v: hash2(cx, cy, S() + 35), b: 1, id: 'ch' + cx + ',' + cy });
      blocked[kk] = 1;
    }
  }
  decor.sort((a, b) => a.x + a.y - (b.x + b.y));
  return { cx, cy, tiles, biome, blocked, decor };
}

export function tileAt(tx, ty) {
  const cx = Math.floor(tx / CHUNK), cy = Math.floor(ty / CHUNK);
  const c = getChunk(cx, cy);
  const k = (ty - cy * CHUNK) * CHUNK + (tx - cx * CHUNK);
  return { t: c.tiles[k], b: c.biome[k], blocked: c.blocked[k] };
}

export function isBlockedTile(tx, ty) {
  const cx = Math.floor(tx / CHUNK), cy = Math.floor(ty / CHUNK);
  const c = getChunk(cx, cy);
  return c.blocked[(ty - cy * CHUNK) * CHUNK + (tx - cx * CHUNK)] === 1;
}

export function canStand(x, y, r = 0.3) {
  if (Math.abs(x) < 25 && Math.abs(y) < 25 && houseBlocks(x, y, r)) return false;
  return (
    !isBlockedTile(Math.floor(x - r), Math.floor(y - r)) &&
    !isBlockedTile(Math.floor(x + r), Math.floor(y - r)) &&
    !isBlockedTile(Math.floor(x - r), Math.floor(y + r)) &&
    !isBlockedTile(Math.floor(x + r), Math.floor(y + r))
  );
}

// czy linia prosta jest wolna (dla teleportów)
export function findFreeAlong(x0, y0, x1, y1, r = 0.3) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.ceil(d / 0.25);
  let best = { x: x0, y: y0 };
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const x = lerp(x0, x1, t), y = lerp(y0, y1, t);
    if (canStand(x, y, r)) return { x, y };
  }
  return best;
}

// ---------- Kolory kafli ----------
export function tileColor(t, b, tx, ty) {
  const B = BIOMES[b];
  const n = noise2(tx * 0.13, ty * 0.13, S() + 21);
  const h = hash2(tx, ty, S() + 22);
  switch (t) {
    case T.GROUND: return shade(mix(B.ground, B.ground2, n), (h - 0.5) * 0.09 + (fbm(tx * 0.04, ty * 0.04, S() + 23, 2) - 0.5) * 0.25);
    case T.WATER: return shade(B.water, (n - 0.5) * 0.15);
    case T.LAVA: return shade('#e04a08', (n - 0.5) * 0.3);
    case T.ICE: return shade('#a8d4ec', (n - 0.5) * 0.12);
    case T.ROAD: return shade(B.road, (h - 0.5) * 0.12);
    case T.COBBLE: return shade('#7a766e', (h - 0.5) * 0.18);
    case T.ARENA: return shade(mix(B.dark, '#3a3030', 0.5), (h - 0.5) * 0.15);
    case T.VOID: return '#0b0d12';
  }
  return '#ff00ff';
}

// ---------- Rysowanie chunków (cache płócien) ----------
const canvasCache = new Map();
export function chunkCanvasReady(cx, cy) {
  return canvasCache.get(cx + ',' + cy);
}

export function renderChunkCanvas(cx, cy) {
  const key = cx + ',' + cy;
  const c = getChunk(cx, cy);
  const N = CHUNK;
  const cv = document.createElement('canvas');
  cv.width = N * 64;
  cv.height = N * 32 + 8;
  const g = cv.getContext('2d');
  const ox = N * HW;
  const x0 = cx * N, y0 = cy * N;
  const neighborT = (tx, ty) => {
    const i = tx - x0, j = ty - y0;
    if (i >= 0 && j >= 0 && i < N && j < N) return c.tiles[j * N + i];
    return rawTile(tx, ty, segsNear(tx, ty, tx + 1, ty + 1, 3)).t;
  };
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const t = c.tiles[k], b = c.biome[k];
      const tx = x0 + i, ty = y0 + j;
      const x = ox + (i - j) * HW, y = (i + j) * HH;
      const col = tileColor(t, b, tx, ty);
      g.fillStyle = col;
      g.strokeStyle = col;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + HW, y + HH);
      g.lineTo(x, y + HH * 2);
      g.lineTo(x - HW, y + HH);
      g.closePath();
      g.fill();
      g.stroke();
      drawTileDetail(g, t, b, tx, ty, x, y, neighborT);
    }
  }
  canvasCache.set(key, cv);
  if (canvasCache.size > 70) {
    const first = canvasCache.keys().next().value;
    canvasCache.delete(first);
  }
  return cv;
}

function drawTileDetail(g, t, b, tx, ty, x, y, nT) {
  const h = (n) => hash2(tx, ty, S() + 40 + n);
  const cxp = x, cyp = y + HH;
  const B = BIOMES[b];
  const isLiquid = (tt) => tt === T.WATER || tt === T.LAVA || tt === T.VOID;
  if (t === T.GROUND) {
    if (b === 0 || b === 1) {
      const nb = 3 + Math.floor(h(1) * 5);
      g.strokeStyle = shade(B.ground2, b === 0 ? 0.18 : 0.1);
      g.lineWidth = 1;
      for (let i = 0; i < nb; i++) {
        const gx = cxp + (h(10 + i) - 0.5) * 44, gy = cyp + (h(20 + i) - 0.5) * 20;
        g.beginPath();
        g.moveTo(gx, gy);
        g.lineTo(gx + (h(30 + i) - 0.5) * 4, gy - 3 - h(40 + i) * 4);
        g.stroke();
      }
      if (b === 0 && h(2) < 0.12) {
        const cols = ['#e8d84a', '#e86a8a', '#f0f0f0', '#9a7aff'];
        g.fillStyle = cols[Math.floor(h(3) * 4)];
        for (let i = 0; i < 4; i++) g.fillRect(cxp + (h(50 + i) - 0.5) * 36, cyp + (h(60 + i) - 0.5) * 14, 2, 2);
      }
      if (b === 1 && h(4) < 0.08) {
        g.fillStyle = 'rgba(90,60,30,0.5)';
        g.beginPath();
        g.ellipse(cxp + (h(5) - 0.5) * 20, cyp, 6, 3, 0, 0, Math.PI * 2);
        g.fill();
      }
    } else if (b === 2) {
      if (h(1) < 0.18) {
        g.fillStyle = 'rgba(40,55,35,0.75)';
        g.beginPath();
        g.ellipse(cxp + (h(2) - 0.5) * 24, cyp + (h(3) - 0.5) * 8, 8 + h(4) * 10, 4 + h(5) * 4, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(140,160,120,0.25)';
        g.fillRect(cxp + (h(6) - 0.5) * 14, cyp - 1, 5, 1);
      }
    } else if (b === 3) {
      if (h(1) < 0.35) {
        g.strokeStyle = 'rgba(150,115,60,0.35)';
        g.lineWidth = 1;
        g.beginPath();
        const yy = cyp + (h(2) - 0.5) * 12;
        g.moveTo(cxp - 16, yy);
        g.quadraticCurveTo(cxp, yy - 4, cxp + 16, yy);
        g.stroke();
      }
    } else if (b === 4) {
      if (h(1) < 0.25) {
        g.fillStyle = 'rgba(255,255,255,0.8)';
        g.fillRect(cxp + (h(2) - 0.5) * 40, cyp + (h(3) - 0.5) * 16, 1.5, 1.5);
      }
      if (h(4) < 0.1) {
        g.fillStyle = 'rgba(120,150,190,0.25)';
        g.beginPath();
        g.ellipse(cxp, cyp, 14, 5, 0, 0, Math.PI * 2);
        g.fill();
      }
    } else if (b === 5) {
      if (h(1) < 0.2) {
        g.strokeStyle = 'rgba(255,90,20,0.55)';
        g.lineWidth = 1.2;
        g.beginPath();
        let px = cxp + (h(2) - 0.5) * 30, py = cyp + (h(3) - 0.5) * 10;
        g.moveTo(px, py);
        for (let i = 0; i < 3; i++) {
          px += (h(4 + i) - 0.5) * 18;
          py += (h(8 + i) - 0.5) * 8;
          g.lineTo(px, py);
        }
        g.stroke();
      }
      if (h(12) < 0.15) {
        g.fillStyle = 'rgba(20,15,15,0.5)';
        g.beginPath();
        g.ellipse(cxp, cyp, 10, 4, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  } else if (t === T.WATER) {
    if (h(1) < 0.3) {
      g.strokeStyle = 'rgba(255,255,255,0.12)';
      g.beginPath();
      const yy = cyp + (h(2) - 0.5) * 10;
      g.moveTo(cxp - 10, yy);
      g.lineTo(cxp + 8, yy);
      g.stroke();
    }
  } else if (t === T.LAVA) {
    g.fillStyle = 'rgba(255,220,80,0.35)';
    if (h(1) < 0.4) {
      g.beginPath();
      g.ellipse(cxp + (h(2) - 0.5) * 20, cyp + (h(3) - 0.5) * 8, 6, 2.5, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else if (t === T.ICE) {
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    if (h(1) < 0.3) {
      g.beginPath();
      g.moveTo(cxp - 12, cyp - 2);
      g.lineTo(cxp + 6, cyp + 4);
      g.stroke();
    }
  } else if (t === T.COBBLE || t === T.ARENA) {
    g.strokeStyle = t === T.ARENA ? 'rgba(0,0,0,0.3)' : 'rgba(40,36,30,0.45)';
    g.lineWidth = 1;
    for (let r = 0; r < 2; r++) {
      g.beginPath();
      g.moveTo(x - HW / 2 + r * HW / 2, y + HH / 2 + r * HH / 2);
      g.lineTo(x + r * HW / 2, y + HH + r * HH / 2 - HH / 2 + HH / 2);
      g.stroke();
    }
    if (t === T.ARENA && h(2) < 0.08) {
      g.strokeStyle = 'rgba(180,30,30,0.5)';
      g.beginPath();
      g.ellipse(cxp, cyp, 8, 4, 0, 0, Math.PI * 2);
      g.stroke();
    }
  } else if (t === T.ROAD) {
    g.fillStyle = 'rgba(0,0,0,0.15)';
    for (let i = 0; i < 3; i++) g.fillRect(cxp + (h(10 + i) - 0.5) * 36, cyp + (h(20 + i) - 0.5) * 14, 2, 1.5);
  } else if (t === T.VOID) {
    g.fillStyle = 'rgba(40,50,70,0.15)';
    if (h(1) < 0.2) g.fillRect(cxp + (h(2) - 0.5) * 30, cyp, 2, 1);
  }
  // brzeg: przyciemnienie przy cieczy
  if (!isLiquid(t)) {
    const n1 = nT(tx, ty - 1), n2 = nT(tx + 1, ty), n3 = nT(tx, ty + 1), n4 = nT(tx - 1, ty);
    g.lineWidth = 3;
    g.strokeStyle = t === T.GROUND && b === 5 ? 'rgba(255,120,30,0.5)' : 'rgba(30,25,15,0.35)';
    // krawędzie romba: góra-prawo (ty-1), prawo-dół (tx+1), dół-lewo (ty+1), lewo-góra (tx-1)
    if (isLiquid(n1)) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + HW, y + HH); g.stroke(); }
    if (isLiquid(n2)) { g.beginPath(); g.moveTo(x + HW, y + HH); g.lineTo(x, y + HH * 2); g.stroke(); }
    if (isLiquid(n3)) { g.beginPath(); g.moveTo(x, y + HH * 2); g.lineTo(x - HW, y + HH); g.stroke(); }
    if (isLiquid(n4)) { g.beginPath(); g.moveTo(x - HW, y + HH); g.lineTo(x, y); g.stroke(); }
  }
}

// ---------- Minimapa: 1 piksel = 1 kafel ----------
const miniCache = new Map();
export function chunkMini(cx, cy) {
  const key = cx + ',' + cy;
  let m = miniCache.get(key);
  if (m) return m;
  const c = getChunk(cx, cy);
  m = document.createElement('canvas');
  m.width = CHUNK;
  m.height = CHUNK;
  const g = m.getContext('2d');
  const img = g.createImageData(CHUNK, CHUNK);
  for (let k = 0; k < CHUNK * CHUNK; k++) {
    let col;
    const t = c.tiles[k], b = c.biome[k];
    const B = BIOMES[b];
    if (t === T.GROUND) col = c.blocked[k] ? shade(B.dark, -0.35) : B.ground;
    else if (t === T.WATER) col = B.water;
    else if (t === T.LAVA) col = '#e04a08';
    else if (t === T.ICE) col = '#a8d4ec';
    else if (t === T.ROAD) col = '#b89a6a';
    else if (t === T.COBBLE) col = '#9a968e';
    else if (t === T.ARENA) col = '#5a2020';
    else col = '#08090c';
    const [r, gg, bb] = hexToRgb(col);
    img.data[k * 4] = r;
    img.data[k * 4 + 1] = gg;
    img.data[k * 4 + 2] = bb;
    img.data[k * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  miniCache.set(key, m);
  if (miniCache.size > 3000) miniCache.delete(miniCache.keys().next().value);
  return m;
}

// ---------- Losowe wolne miejsce w pobliżu ----------
export function randomFreeNear(x, y, r, tries = 20) {
  for (let i = 0; i < tries; i++) {
    const a = Math.random() * Math.PI * 2, d = Math.random() * r;
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    if (canStand(px, py, 0.35)) return { x: px, y: py };
  }
  return null;
}
