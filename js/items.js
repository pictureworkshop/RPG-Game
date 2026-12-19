// Generowanie przedmiotów
import { BASES, BASE_WEIGHTS, AFFIXES, UNIQUES, RARE_A, RARE_B, RARITY, SLOT_NAMES } from './data/items.js';
import { CLASSES } from './data/classes.js';
import { statLine } from './data/statdefs.js';
import { pick, rand, randi, uid, weightedPick, clamp, chance } from './util.js';

export const tierFor = (ilvl) => clamp(Math.floor((ilvl - 1) / 11), 0, 5);

export function baseAllowedFor(baseId, clsId) {
  const b = BASES[baseId];
  const c = CLASSES[clsId];
  if (b.slot === 'weapon') return c.weapons.includes(baseId);
  if (b.slot === 'offhand') return c.offhands.includes(baseId);
  return true;
}

function affixAllowed(a, base, baseId) {
  const slot = base.slot === 'ring' ? 'ring' : base.slot;
  if (!a.slots.includes(slot)) return false;
  if (a.onlyBase && a.onlyBase !== baseId) return false;
  if (!a.only) return true;
  const tok = a.only.split('|');
  if (tok.includes('any')) return true;
  if (base.slot !== 'weapon') return tok.includes('nonweapon');
  if (tok.includes('attack') && !base.caster) return true;
  if (tok.includes('caster') && base.caster) return true;
  if (tok.includes('melee') && base.melee) return true;
  if (tok.includes('ranged') && base.ranged) return true;
  return false;
}

function rollAffix(a, ilvl) {
  const avail = a.tiers.filter((t) => t[0] <= ilvl);
  if (!avail.length) return null;
  // wyższe tiery rzadsze
  const ti = Math.max(0, avail.length - 1 - (chance(0.45) ? randi(0, Math.min(2, avail.length - 1)) : 0));
  const t = avail[ti];
  let v;
  if (a.range) {
    const x = rand(t[1], t[2]);
    v = [Math.max(1, Math.round(x * 0.5)), Math.max(2, Math.round(x))];
  } else {
    const isFrac = t[1] % 1 !== 0 || t[2] % 1 !== 0;
    v = isFrac ? Math.round(rand(t[1], t[2]) * 10) / 10 : randi(t[1], t[2]);
  }
  return { id: a.id, stat: a.stat, v, name: a.name, pre: !!a.pre, tier: ti + 1 };
}

function makeBase(baseId, ilvl) {
  const b = BASES[baseId];
  const t = tierFor(ilvl);
  const it = {
    uid: uid(),
    base: baseId,
    slot: b.slot,
    baseName: b.tiers[t],
    type: b.type,
    icon: b.icon,
    ilvl,
    tier: t,
    rarity: 'normal',
    mods: [],
  };
  const sc = 1 + ilvl * 0.12;
  if (b.dmg) {
    const q = rand(0.92, 1.08);
    it.weapon = {
      min: Math.round(b.dmg[0] * sc * q),
      max: Math.round(b.dmg[1] * sc * q),
      aps: b.aps,
      crit: b.crit,
      hands: b.hands,
      spellMin: b.spell ? Math.round(b.spell[0] * sc * q) : 0,
      spellMax: b.spell ? Math.round(b.spell[1] * sc * q) : 0,
    };
  }
  if (b.def) {
    const dsc = 1 + ilvl * 0.16;
    const q = rand(0.9, 1.1);
    it.def = {};
    if (b.def.armor) it.def.armor = Math.round(b.def.armor * dsc * q);
    if (b.def.evasion) it.def.evasion = Math.round(b.def.evasion * dsc * q);
  }
  if (b.implicit) it.implicit = { ...b.implicit };
  if (b.implicitT) it.implicit = { ...(it.implicit || {}), ...b.implicitT(t) };
  // wymagania
  const rl = Math.max(1, Math.floor(ilvl * 0.85) - 1);
  it.req = { lvl: rl };
  if (b.attr && b.slot !== 'ring' && b.slot !== 'amulet') it.req[b.attr] = Math.max(0, Math.round(8 + ilvl * 1.3));
  return it;
}

export function generateItem(ilvl, opts = {}) {
  ilvl = clamp(Math.round(ilvl), 1, 70);
  // unikaty
  if (opts.rarity === 'unique' || (!opts.rarity && Math.random() < 0.004 * (1 + (opts.mf || 0) / 100))) {
    const u = makeUnique(ilvl, opts.base);
    if (u) return u;
  }
  let baseId = opts.base;
  if (!baseId) {
    const entries = Object.keys(BASE_WEIGHTS).map((k) => ({
      k,
      w: BASE_WEIGHTS[k] * (opts.cls && !baseAllowedFor(k, opts.cls) ? 0.25 : 1) * (opts.slot && BASES[k].slot !== opts.slot ? 0 : 1),
    }));
    baseId = weightedPick(entries).k;
  }
  const it = makeBase(baseId, ilvl);
  let rarity = opts.rarity;
  if (!rarity) {
    const mf = 1 + (opts.mf || 0) / 100;
    const r = Math.random();
    if (r < 0.07 * mf) rarity = 'rare';
    else if (r < 0.32 * mf) rarity = 'magic';
    else rarity = 'normal';
  }
  it.rarity = rarity;
  if (rarity === 'magic') {
    addAffixes(it, randi(1, 2), 1, 1);
  } else if (rarity === 'rare') {
    addAffixes(it, randi(3, ilvl > 30 ? 6 : 5), 3, 3);
    it.name = pick(RARE_A) + ' ' + pick(RARE_B);
  }
  finalizeName(it);
  // wymagany poziom od najwyższego afiksu
  for (const m of it.mods) {
    const a = AFFIXES.find((x) => x.id === m.id);
    const t = a.tiers.filter((tt) => tt[0] <= ilvl)[m.tier - 1];
    if (t) it.req.lvl = Math.max(it.req.lvl, Math.floor(t[0] * 0.9));
  }
  it.req.lvl = Math.min(it.req.lvl, ilvl);
  return it;
}

function addAffixes(it, n, maxPre, maxSuf) {
  const base = BASES[it.base];
  let pre = 0, suf = 0;
  const used = new Set();
  for (let tries = 0; tries < 40 && it.mods.length < n; tries++) {
    const wantPre = pre < maxPre && (suf >= maxSuf || Math.random() < 0.5);
    const pool = AFFIXES.filter((a) => !!a.pre === wantPre && !used.has(a.id) && affixAllowed(a, base, it.base) && a.tiers[0][0] <= it.ilvl);
    if (!pool.length) continue;
    const a = weightedPick(pool);
    const m = rollAffix(a, it.ilvl);
    if (!m) continue;
    used.add(a.id);
    it.mods.push(m);
    if (a.pre) pre++;
    else suf++;
  }
  // prefiksy przed sufiksami
  it.mods.sort((a, b) => (b.pre ? 1 : 0) - (a.pre ? 1 : 0));
}

function finalizeName(it) {
  if (it.rarity === 'magic') {
    const p = it.mods.find((m) => m.pre), s = it.mods.find((m) => !m.pre);
    let n = it.baseName;
    if (p && s) n += ` ${p.name} i ${s.name}`;
    else if (p || s) n += ' ' + (p || s).name;
    it.name = n;
  } else if (it.rarity === 'normal') {
    it.name = it.baseName;
  }
}

function makeUnique(ilvl, baseId) {
  const pool = UNIQUES.filter((u) => u.lvl <= ilvl && (!baseId || u.base === baseId));
  if (!pool.length) return null;
  const u = pick(pool);
  const it = makeBase(u.base, Math.max(u.lvl, Math.min(ilvl, u.lvl + 10)));
  it.rarity = 'unique';
  it.name = u.name;
  it.flavor = u.flavor;
  it.mods = [];
  for (const k in u.mods) {
    const [a, b] = u.mods[k];
    const isFrac = a % 1 !== 0 || b % 1 !== 0;
    const v = isFrac ? Math.round(rand(a, b) * 10) / 10 : randi(a, b);
    it.mods.push({ id: k, stat: k, v, name: '', pre: true, tier: 0 });
  }
  it.req.lvl = u.lvl;
  return it;
}

export function itemValue(it) {
  const r = { normal: 1, magic: 2.5, rare: 6, unique: 15 }[it.rarity];
  return Math.max(1, Math.round((3 + it.ilvl * 1.6) * r));
}

export function itemLines(it) {
  const lines = [];
  if (it.weapon) {
    const w = it.weapon;
    lines.push({ t: `Obrażenia fizyczne: ${w.min}–${w.max}`, c: 'base' });
    if (w.spellMax) lines.push({ t: `Obrażenia czarów: ${w.spellMin}–${w.spellMax}`, c: 'base' });
    lines.push({ t: `Ataki na sekundę: ${w.aps.toFixed(2)}`, c: 'base' });
    lines.push({ t: `Szansa kryt.: ${w.crit}%`, c: 'base' });
    if (w.hands === 2) lines.push({ t: 'Broń dwuręczna', c: 'dim' });
  }
  if (it.def) {
    if (it.def.armor) lines.push({ t: `Pancerz: ${it.def.armor}`, c: 'base' });
    if (it.def.evasion) lines.push({ t: `Unik: ${it.def.evasion}`, c: 'base' });
  }
  if (it.implicit) {
    lines.push({ sep: true });
    for (const k in it.implicit) lines.push({ t: statLine(k, it.implicit[k]), c: 'impl' });
  }
  if (it.mods.length) {
    lines.push({ sep: true });
    for (const m of it.mods) lines.push({ t: statLine(m.stat, m.v), c: it.rarity === 'unique' ? 'uniq' : 'mod' });
  }
  return lines;
}

export function canEquip(save, it) {
  const r = it.req || {};
  const cls = CLASSES[save.cls];
  const errs = [];
  if (r.lvl && save.level < r.lvl) errs.push(`Wymagany poziom ${r.lvl}`);
  const attrs = { str: cls.base.str + save.attrs.str, dex: cls.base.dex + save.attrs.dex, int: cls.base.int + save.attrs.int };
  // bonusy z przedmiotów też się liczą, ale dla prostoty sprawdzamy bazowe + rozdane + ekwipunek
  for (const s in save.equip) {
    const e = save.equip[s];
    if (!e || e === it) continue;
    const add = (k, v) => { if (attrs[k] !== undefined) attrs[k] += v; };
    if (e.implicit) for (const k in e.implicit) { add(k, e.implicit[k]); if (k === 'allAttr') { add('str', e.implicit[k]); add('dex', e.implicit[k]); add('int', e.implicit[k]); } }
    for (const m of e.mods || []) { add(m.stat, m.v); if (m.stat === 'allAttr') { add('str', m.v); add('dex', m.v); add('int', m.v); } }
  }
  const names = { str: 'Siła', dex: 'Zręczność', int: 'Inteligencja' };
  for (const k of ['str', 'dex', 'int']) if (r[k] && attrs[k] < r[k]) errs.push(`Wymagana ${names[k]} ${r[k]}`);
  if (it.slot === 'weapon' && !cls.weapons.includes(it.base)) errs.push(`${cls.name} nie może używać: ${it.type}`);
  if (it.slot === 'offhand') {
    if (!cls.offhands.includes(it.base)) errs.push(`${cls.name} nie może używać: ${it.type}`);
    const w = save.equip.weapon;
    if (w && w.weapon && w.weapon.hands === 2 && !(BASES[w.base].allowOff || []).includes(it.base)) errs.push('Trzymasz broń dwuręczną');
  }
  return errs;
}

export function slotFor(it, equip) {
  if (it.slot === 'ring') return !equip.ring1 ? 'ring1' : !equip.ring2 ? 'ring2' : 'ring1';
  return it.slot;
}

export function slotMatches(it, slot) {
  if (it.slot === 'ring') return slot === 'ring1' || slot === 'ring2';
  return it.slot === slot;
}

export function rarityColor(it) {
  return RARITY[it.rarity].color;
}
export { SLOT_NAMES, RARITY };
