// Wielkie, wspólne drzewo umiejętności pasywnych (generowane deterministycznie)
import { hash2, angleDiff } from './util.js';
import { CLASSES } from './data/classes.js';

const TREE_SEED = 777;

const THEMES = {
  warrior: {
    color: '#d05050',
    small: [['str', 10], ['armorPct', 14], ['life', 12], ['meleePct', 10], ['block', 1.5], ['lifeRegen', 2], ['physPct', 10], ['resAll', 4], ['vit', 8]],
    notables: [
      ['Żelazna Postawa', { armorPct: 35, life: 20 }], ['Weteran', { life: 30, lifeRegen: 5 }], ['Mistrz Miecza', { meleePct: 22, atkSpeed: 6 }],
      ['Tarczownik', { block: 5, armorPct: 20 }], ['Hart Ducha', { resAll: 10, lifePct: 5 }], ['Wola Stali', { dr: 4, str: 15 }],
      ['Bitewny Szał', { rageGen: 20, meleePct: 12 }], ['Niezłomny', { lifePct: 8, thorns: 15 }],
    ],
  },
  orc: {
    color: '#80b040',
    small: [['str', 10], ['lifePct', 4], ['atkSpeed', 3], ['physPct', 12], ['lifeLeech', 0.3], ['critMult', 10], ['vit', 8], ['meleePct', 10], ['rageGen', 6]],
    notables: [
      ['Krwiożerczość', { lifeLeech: 1, physPct: 20 }], ['Siła Hordy', { str: 20, lifePct: 6 }], ['Berserker', { atkSpeed: 10, dmgPct: 10 }],
      ['Rzeźnik', { bleedChance: 15, physPct: 15 }], ['Gruba Skóra', { lifePct: 8, armor: 40 }], ['Gniew Przodków', { rageGen: 20, meleePct: 15 }],
      ['Łamacz Czaszek', { stunChance: 10, critMult: 25 }], ['Krew Wojowników', { lifeOnKill: 12, lifeRegen: 4 }],
    ],
  },
  elf: {
    color: '#60c070',
    small: [['dex', 10], ['projPct', 10], ['atkSpeed', 3], ['evasionPct', 14], ['critPct', 12], ['moveSpeed', 2], ['lightPct', 10], ['coldPct', 10], ['evasion', 20]],
    notables: [
      ['Sokole Oko', { critPct: 30, projPct: 15 }], ['Wiatr w Plecy', { moveSpeed: 6, atkSpeed: 6 }], ['Taniec Cieni', { evasionPct: 30, dex: 15 }],
      ['Grad Strzał', { projPct: 25 }], ['Leśna Magia', { coldPct: 15, lightPct: 15, arcanePct: 15 }], ['Przeszycie', { pierce: 1, projPct: 10 }],
      ['Zabójczy Grot', { critMult: 25, projPct: 10 }], ['Gwiezdny Pył', { arcanePct: 20, mana: 25 }],
    ],
  },
  sorceress: {
    color: '#60a0ff',
    small: [['int', 10], ['coldPct', 12], ['lightPct', 12], ['castSpeed', 3], ['manaRegen', 1.5], ['critPct', 12], ['chillChance', 4], ['shockChance', 4], ['mana', 12]],
    notables: [
      ['Serce Zimy', { coldPct: 25, chillChance: 10 }], ['Oko Burzy', { lightPct: 25, shockChance: 10 }], ['Skupienie', { castSpeed: 8, manaRegen: 4 }],
      ['Lodowa Krew', { resCold: 20, coldPct: 15, mana: 20 }], ['Przeładowanie', { critPct: 30, critMult: 15 }], ['Władczyni Żywiołów', { elemPct: 20 }],
      ['Przewodnictwo', { lightPct: 15, castSpeed: 5, cdr: 4 }], ['Zmrożona Dusza', { coldPct: 15, armorPct: 25 }],
    ],
  },
  wizard: {
    color: '#ff8040',
    small: [['int', 10], ['firePct', 12], ['arcanePct', 12], ['spellPct', 10], ['manaPct', 4], ['burnChance', 4], ['aoePct', 4], ['mana', 12], ['castSpeed', 3]],
    notables: [
      ['Żar', { firePct: 25, burnChance: 10 }], ['Arkana', { arcanePct: 25, spellPct: 10 }], ['Mędrzec', { manaPct: 10, int: 15 }],
      ['Pożoga', { aoePct: 10, firePct: 15 }], ['Strumień Mocy', { spellPct: 20, castSpeed: 5 }], ['Bariera Mistyczna', { dr: 4, mana: 30 }],
      ['Tlące się Zgliszcza', { dotPct: 30, burnChance: 8 }], ['Akademik', { cdr: 6, spellPct: 12 }],
    ],
  },
};
const NEUTRAL_NOTABLES = [
  ['Wytrwałość', { lifePct: 8 }], ['Szybkie Myślenie', { cdr: 6 }], ['Szczęściarz', { magicFind: 12, goldFind: 20 }],
  ['Pryzmat', { resAll: 12 }], ['Wszechstronność', { allAttr: 10 }], ['Adrenalina', { moveSpeed: 6, dmgPct: 8 }],
  ['Uczony', { xpPct: 6, int: 8 }], ['Alchemik', { potionPct: 30, lifeRegen: 3 }], ['Zabójca', { critMult: 20, critPct: 15 }],
];

const KEYSTONES = [
  ['Krwawa Magia', { ks_blood: 1, lifePct: 25 }],
  ['Szklana Armata', { dmgMore: 35, dmgTakenMore: 25 }],
  ['Żelazna Skóra', { armorPct: 100, ks_noEvasion: 1 }],
  ['Wampir', { lifeLeech: 2.5, ks_noRegen: 1 }],
  ['Nieskończony Gniew', { ks_rageNoDecay: 1, rageMax: 40 }],
  ['Mistrz Żywiołów', { elemPct: 50, ks_noPhys: 1 }],
  ['Stała Ręka', { ks_noCrit: 1, dmgMore: 25 }],
  ['Awatar Burzy', { ks_avatar: 1, resAll: -10 }],
  ['Zemsta', { ks_vengeance: 1, thorns: 30 }],
  ['Wiatr Stepu', { moveSpeed: 15, atkSpeed: 10, castSpeed: 10, lifePct: -15 }],
];

export const TREE = { nodes: [], byId: {}, edges: [] };

const RINGS = 10;
const ringR = (i) => 120 + (i - 1) * 78;
const ringN = (i) => 10 + 5 * (i - 1);

function themeAt(angleDeg, h) {
  // wagi zależne od odległości kątowej do klas
  const entries = Object.values(CLASSES).map((c) => {
    const d = Math.abs(angleDiff((angleDeg * Math.PI) / 180, (c.treeAngle * Math.PI) / 180));
    return [c.id, Math.pow(Math.max(0.01, 1 - d / (Math.PI * 0.45)), 2)];
  });
  const tot = entries.reduce((s, e) => s + e[1], 0);
  let r = h * tot;
  for (const [id, w] of entries) {
    r -= w;
    if (r <= 0) return id;
  }
  return entries[0][0];
}

function buildTree() {
  const nodes = [];
  const byId = {};
  const add = (n) => {
    n.adj = [];
    nodes.push(n);
    byId[n.id] = n;
    return n;
  };
  const rings = [];
  for (let r = 1; r <= RINGS; r++) {
    const N = ringN(r);
    const step = 360 / N;
    const ring = [];
    const off = r === 1 ? -90 : -90 + (hash2(r, 0, TREE_SEED) - 0.5) * step;
    const ksIdx = new Set();
    if (r === RINGS) for (let j = 0; j < KEYSTONES.length; j++) ksIdx.add(Math.round((j * N) / KEYSTONES.length + 2) % N);
    let ksCount = 0;
    for (let k = 0; k < N; k++) {
      const h = (n) => hash2(r * 100 + k, n, TREE_SEED);
      let ang = off + k * step + (r > 1 ? (h(1) - 0.5) * step * 0.35 : 0);
      const rad = ringR(r) + (r > 1 ? (h(2) - 0.5) * 22 : 0);
      const theme = themeAt(ang, h(3));
      const node = { id: `n${r}_${k}`, ring: r, k, ang, x: Math.cos((ang * Math.PI) / 180) * rad, y: Math.sin((ang * Math.PI) / 180) * rad, theme };
      // węzeł startowy klasy
      if (r === 1) {
        const cls = Object.values(CLASSES).find((c) => Math.abs(angleDiff((c.treeAngle * Math.PI) / 180, (ang * Math.PI) / 180)) < 0.05);
        if (cls) {
          node.type = 'start';
          node.cls = cls.id;
          node.name = `Początek: ${cls.name}`;
          node.theme = cls.id;
          node.stats = {};
        }
      }
      if (!node.type) {
        if (ksIdx.has(k)) {
          const ks = KEYSTONES[ksCount++ % KEYSTONES.length];
          node.type = 'keystone';
          node.name = ks[0];
          node.stats = { ...ks[1] };
        } else if (r >= 3 && r < RINGS && (k + r) % 6 === 0) {
          node.type = 'notable';
          const pool = h(4) < 0.2 ? NEUTRAL_NOTABLES : THEMES[theme].notables;
          const nt = pool[Math.floor(h(5) * pool.length)];
          node.name = nt[0];
          const sc = 1 + (r - 3) * 0.06;
          node.stats = scaleStats(nt[1], sc);
        } else {
          node.type = 'small';
          const pool = THEMES[theme].small;
          const st = pool[Math.floor(h(6) * pool.length)];
          const sc = 1 + (r - 1) * 0.05;
          node.stats = scaleStats({ [st[0]]: st[1] }, sc);
          node.name = null;
        }
      }
      ring.push(add(node));
    }
    rings.push(ring);
  }
  const edges = [];
  const link = (a, b) => {
    if (a === b || a.adj.includes(b.id)) return;
    a.adj.push(b.id);
    b.adj.push(a.id);
    edges.push([a.id, b.id]);
  };
  // połączenia na pierścieniach
  for (let ri = 0; ri < rings.length; ri++) {
    const ring = rings[ri];
    const r = ri + 1;
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k], b = ring[(k + 1) % ring.length];
      if (a.type === 'keystone' || b.type === 'keystone') continue;
      const gap = r === 1 ? 0 : r === 2 ? 0.12 : 0.24;
      if (hash2(r, k, TREE_SEED + 5) < gap) continue;
      link(a, b);
    }
  }
  // połączenia promieniste
  for (let ri = 1; ri < rings.length; ri++) {
    const ring = rings[ri], inner = rings[ri - 1];
    const r = ri + 1;
    for (let k = 0; k < ring.length; k++) {
      const n = ring[k];
      const prev = ring[(k - 1 + ring.length) % ring.length];
      const headOfSegment = !n.adj.includes(prev.id);
      const p = n.type === 'keystone' ? 1 : n.type === 'notable' ? 0.6 : 0.33;
      if (headOfSegment || hash2(r, k, TREE_SEED + 9) < p) {
        let best = null, bd = 1e9;
        for (const m of inner) {
          if (m.type === 'keystone') continue;
          const d = Math.abs(angleDiff((n.ang * Math.PI) / 180, (m.ang * Math.PI) / 180));
          if (d < bd) { bd = d; best = m; }
        }
        if (best) link(n, best);
      }
    }
  }
  // każda klasa ma własne odgałęzienia: start rozchodzi się na 3 najbliższe węzły drugiego pierścienia
  const RAD = Math.PI / 180;
  const claimed = new Set();
  for (const st of rings[0]) {
    if (st.type !== 'start') continue;
    const near = rings[1]
      .filter((m) => m.type !== 'keystone' && !claimed.has(m.id))
      .map((m) => [m, Math.abs(angleDiff(st.ang * RAD, m.ang * RAD))])
      .sort((a, b) => a[1] - b[1])
      .slice(0, 3);
    for (const [m] of near) {
      claimed.add(m.id);
      link(st, m);
      // pierwsze węzły mają motyw i statystyki klasy
      m.theme = st.cls;
      if (m.type === 'small') {
        const pool = THEMES[st.cls].small;
        const pick = pool[Math.floor(hash2(m.ring * 100 + m.k, 6, TREE_SEED) * pool.length)];
        m.stats = scaleStats({ [pick[0]]: pick[1] }, 1 + (m.ring - 1) * 0.05);
      }
    }
  }
  // spójność
  const seen = new Set([rings[0][0].id]);
  const q = [rings[0][0]];
  while (q.length) {
    const n = q.shift();
    for (const id of n.adj) if (!seen.has(id)) { seen.add(id); q.push(byId[id]); }
  }
  for (const n of nodes) {
    if (seen.has(n.id)) continue;
    const inner = rings[n.ring - 2];
    let best = null, bd = 1e9;
    for (const m of inner) {
      if (m.type === 'keystone' || !seen.has(m.id)) continue;
      const d = Math.abs(angleDiff((n.ang * Math.PI) / 180, (m.ang * Math.PI) / 180));
      if (d < bd) { bd = d; best = m; }
    }
    if (best) link(n, best);
    seen.add(n.id);
  }
  TREE.nodes = nodes;
  TREE.byId = byId;
  TREE.edges = edges;
}

function scaleStats(st, sc) {
  const o = {};
  for (const k in st) {
    const v = st[k];
    if (k.startsWith('ks_') || ['pierce', 'projCount', 'skillLevels', 'block'].includes(k)) o[k] = v;
    else o[k] = Math.round(v * sc * 10) / 10;
  }
  return o;
}

buildTree();

export function startNodeFor(cls) {
  return TREE.nodes.find((n) => n.type === 'start' && n.cls === cls);
}

export function themeColor(theme) {
  return THEMES[theme]?.color || '#aaa';
}

export function canAllocate(alloc, id) {
  const n = TREE.byId[id];
  if (!n || alloc.has(id) || n.type === 'start') return false;
  return n.adj.some((a) => alloc.has(a));
}

// czy można zwrócić węzeł (pozostałe muszą być połączone ze startem)
export function canRefund(alloc, id, cls) {
  const n = TREE.byId[id];
  if (!n || !alloc.has(id) || n.type === 'start') return false;
  const start = startNodeFor(cls).id;
  const rest = new Set(alloc);
  rest.delete(id);
  const seen = new Set([start]);
  const q = [start];
  while (q.length) {
    const c = q.shift();
    for (const a of TREE.byId[c].adj) if (rest.has(a) && !seen.has(a)) { seen.add(a); q.push(a); }
  }
  for (const a of rest) if (!seen.has(a)) return false;
  return true;
}

// usuwa węzły odcięte od startu (np. po zmianie kształtu drzewa) i zwraca za nie punkty
export function sanitizePassives(save) {
  const start = startNodeFor(save.cls).id;
  const alloc = new Set(save.passives.filter((id) => TREE.byId[id]));
  alloc.add(start);
  const seen = new Set([start]);
  const q = [start];
  while (q.length) {
    const c = q.shift();
    for (const a of TREE.byId[c].adj) if (alloc.has(a) && !seen.has(a)) { seen.add(a); q.push(a); }
  }
  const lost = save.passives.filter((id) => id !== start && !seen.has(id)).length;
  save.passives = [...seen];
  save.passivePoints += lost;
  return lost;
}

export function passiveStats(alloc) {
  const out = [];
  for (const id of alloc) {
    const n = TREE.byId[id];
    if (n && n.stats) out.push(n.stats);
  }
  return out;
}
