// Obliczanie statystyk postaci i obrażeń umiejętności
import { CLASSES } from './data/classes.js';
import { SKILLS } from './data/skills.js';
import { FLAG_STATS, RANGE_STATS } from './data/statdefs.js';
import { passiveStats } from './passives.js';
import { clamp } from './util.js';

export const ELEMS = ['phys', 'fire', 'cold', 'light', 'arcane'];
export const RES_CAP = 75;

function addInto(mods, obj, mult = 1) {
  for (const k in obj) {
    const v = obj[k];
    if (RANGE_STATS.has(k)) {
      const cur = mods[k] || [0, 0];
      mods[k] = [cur[0] + v[0] * mult, cur[1] + v[1] * mult];
    } else if (FLAG_STATS.has(k)) {
      mods[k] = 1;
    } else {
      mods[k] = (mods[k] || 0) + v * mult;
    }
  }
}

export function itemStatObjects(item) {
  const out = [];
  if (item.implicit) out.push(item.implicit);
  if (item.mods) for (const m of item.mods) out.push({ [m.stat]: m.v });
  return out;
}

export function computeStats(p) {
  const s = p.save;
  const cls = CLASSES[s.cls];
  const mods = {};
  const lvl = s.level;
  let itemArmor = 0, itemEva = 0;
  for (const slot in s.equip) {
    const it = s.equip[slot];
    if (!it) continue;
    for (const o of itemStatObjects(it)) addInto(mods, o);
    if (it.def) {
      itemArmor += it.def.armor || 0;
      itemEva += it.def.evasion || 0;
    }
  }
  for (const o of passiveStats(new Set(s.passives))) addInto(mods, o);
  for (const b of p.buffs || []) if (b.mods) addInto(mods, b.mods);
  if (p.shrine && p.shrine.t > 0) addInto(mods, p.shrine.mods);

  const all = mods.allAttr || 0;
  const str = cls.base.str + s.attrs.str + (mods.str || 0) + all;
  const dex = cls.base.dex + s.attrs.dex + (mods.dex || 0) + all;
  const int = cls.base.int + s.attrs.int + (mods.int || 0) + all;
  const vit = cls.base.vit + s.attrs.vit + (mods.vit || 0) + all;

  const st = { str, dex, int, vit, mods, lvl };
  st.maxLife = Math.max(1, Math.round((cls.life + cls.lifePer * (lvl - 1) + vit * 4 + str * 0.5 + (mods.life || 0)) * (1 + (mods.lifePct || 0) / 100)));
  st.resource = cls.resource;
  if (cls.resource === 'mana') {
    st.maxRes = Math.round((cls.mana + cls.manaPer * (lvl - 1) + int * 1.2 + (mods.mana || 0)) * (1 + (mods.manaPct || 0) / 100));
    st.resRegen = (2 + st.maxRes * 0.025 + (mods.manaRegen || 0)) * (1 + (mods.manaRegenPct || 0) / 100);
  } else {
    st.maxRes = Math.round(100 + (mods.rageMax || 0));
    st.resRegen = 0;
  }
  st.rageGen = 1 + (mods.rageGen || 0) / 100;
  st.armor = Math.round((itemArmor + (mods.armor || 0) + str * 0.8) * (1 + (mods.armorPct || 0) / 100));
  st.evasion = mods.ks_noEvasion ? 0 : Math.round((itemEva + (mods.evasion || 0) + dex * 1.5) * (1 + (mods.evasionPct || 0) / 100));
  st.block = clamp(mods.block || 0, 0, 60);
  const ra = (mods.resAll || 0) + int * 0.08;
  st.resRaw = { fire: (mods.resFire || 0) + ra, cold: (mods.resCold || 0) + ra, light: (mods.resLight || 0) + ra };
  st.res = { fire: Math.min(RES_CAP, st.resRaw.fire), cold: Math.min(RES_CAP, st.resRaw.cold), light: Math.min(RES_CAP, st.resRaw.light), phys: 0, arcane: 0 };
  st.dr = clamp(mods.dr || 0, 0, 75);
  st.lifeRegen = mods.ks_noRegen ? 0 : (mods.lifeRegen || 0) + st.maxLife * ((mods.lifeRegenPct || 0) / 100);
  st.atkMult = 1 + (mods.atkSpeed || 0) / 100;
  st.castMult = 1 + (mods.castSpeed || 0) / 100;
  st.moveMult = clamp(1 + (mods.moveSpeed || 0) / 100, 0.5, 1.9);
  st.cdr = clamp(mods.cdr || 0, 0, 50);
  st.costRed = clamp(mods.costRed || 0, 0, 60);
  st.thorns = mods.thorns || 0;
  st.primaryBonus = (cls.primary === 'str' ? str : cls.primary === 'dex' ? dex : int) * 0.25;
  st.skillLevels = Math.floor(mods.skillLevels || 0);
  st.goldFind = mods.goldFind || 0;
  st.magicFind = mods.magicFind || 0;
  st.xpPct = mods.xpPct || 0;
  st.potionPct = mods.potionPct || 0;

  // broń
  const w = s.equip.weapon;
  if (w && w.weapon) {
    st.weapon = { ...w.weapon };
  } else {
    st.weapon = { min: 2, max: 5, aps: 1.2, crit: 5, spellMin: 0, spellMax: 0 };
  }
  st.dmgTakenMult = 1 + (mods.dmgTakenMore || 0) / 100;
  return st;
}

// Efektywne parametry umiejętności (ranga + ulepszenie)
export function skillParams(p, id) {
  const def = SKILLS[id];
  const sk = p.save.skills[id] || { rank: 0, upg: -1 };
  const P = { ...def, id };
  P.el = { ...(def.el || {}) };
  P.rank = sk.rank;
  P.effRank = sk.rank > 0 ? sk.rank + (p.stats ? p.stats.skillLevels : 0) : 0;
  if (sk.upg >= 0 && def.upgrades && def.upgrades[sk.upg] && sk.rank >= 5) {
    const u = def.upgrades[sk.upg];
    if (u.add) for (const k in u.add) P[k] = (P[k] || 0) + u.add[k];
    if (u.mul) for (const k in u.mul) P[k] = (P[k] || 0) * u.mul[k];
    if (u.set) for (const k in u.set) P[k] = typeof u.set[k] === 'object' && !Array.isArray(u.set[k]) ? { ...u.set[k] } : u.set[k];
    if (u.buffAdd) {
      P.buff = { ...(P.buff || {}) };
      for (const k in u.buffAdd) P.buff[k] = (P.buff[k] || 0) + u.buffAdd[k];
    }
  }
  // skalowanie wzmocnień z rangą
  if (P.buff) {
    const sc = 1 + 0.05 * Math.max(0, P.effRank - 1);
    const b = {};
    for (const k in P.buff) b[k] = Math.round(P.buff[k] * sc * 10) / 10;
    P.buff = b;
  }
  const aoe = 1 + ((p.stats?.mods.aoePct) || 0) / 100;
  if (P.radius) P.radius *= Math.sqrt(aoe);
  if (P.explode) P.explode *= Math.sqrt(aoe);
  if (P.arriveNova) P.arriveNova *= Math.sqrt(aoe);
  if (P.endNova) P.endNova *= Math.sqrt(aoe);
  if (P.kind === 'projectile' && p.stats) {
    P.count = (P.count || 1) + Math.floor(p.stats.mods.projCount || 0);
    P.pierce = (P.pierce || 0) + Math.floor(p.stats.mods.pierce || 0);
    if (P.count > 1 && !P.spread) P.spread = 10 * P.count;
  }
  if (P.cd) P.cd *= 1 - (p.stats?.cdr || 0) / 100;
  if (P.cost) P.cost = Math.round(P.cost * (1 - (p.stats?.costRed || 0) / 100));
  return P;
}

// Zakres obrażeń trafienia (bez trafienia krytycznego)
export function calcDamage(p, P) {
  const S = p.stats, M = S.mods;
  const base = { phys: [0, 0], fire: [0, 0], cold: [0, 0], light: [0, 0], arcane: [0, 0] };
  const el = P.el || { phys: 1 };
  const isAttack = P.type === 'attack';
  if (isAttack) {
    const w = S.weapon;
    let phys = [w.min, w.max];
    if (M.addPhys) phys = [phys[0] + M.addPhys[0], phys[1] + M.addPhys[1]];
    // konwersja fizycznych na żywioły wg el
    const physShare = el.phys ?? 0;
    for (const e of ELEMS) {
      const share = e === 'phys' ? physShare : el[e] || 0;
      base[e][0] += phys[0] * share;
      base[e][1] += phys[1] * share;
    }
    const add = { fire: M.addFire, cold: M.addCold, light: M.addLight };
    for (const e in add) if (add[e]) { base[e][0] += add[e][0]; base[e][1] += add[e][1]; }
  }
  if (P.base) {
    const sc = 1 + 0.16 * (S.lvl - 1);
    let b = [P.base[0] * sc, P.base[1] * sc];
    if (!isAttack) {
      b[0] += (S.weapon.spellMin || 0) + (M.addSpell ? M.addSpell[0] : 0);
      b[1] += (S.weapon.spellMax || 0) + (M.addSpell ? M.addSpell[1] : 0);
    }
    for (const e of ELEMS) {
      const share = el[e] || 0;
      base[e][0] += b[0] * share;
      base[e][1] += b[1] * share;
    }
  }
  const tags = P.tags || [];
  let incAll = (M.dmgPct || 0) + S.primaryBonus;
  if (isAttack) incAll += M.attackPct || 0;
  else incAll += M.spellPct || 0;
  if (tags.includes('melee')) incAll += M.meleePct || 0;
  if (tags.includes('proj')) incAll += M.projPct || 0;
  const rankMult = 1 + 0.1 * Math.max(0, (P.effRank || 1) - 1);
  const more = (1 + (M.dmgMore || 0) / 100) * rankMult * (P.mult ?? 1);
  const out = {};
  let total = [0, 0];
  for (const e of ELEMS) {
    let inc = incAll + (M[e + 'Pct'] || 0);
    if (e !== 'phys' && e !== 'arcane') inc += M.elemPct || 0;
    let m = (1 + inc / 100) * more;
    if (e === 'phys' && M.ks_noPhys) m *= 0.4;
    out[e] = [base[e][0] * m, base[e][1] * m];
    total[0] += out[e][0];
    total[1] += out[e][1];
  }
  out.total = total;
  const baseCrit = isAttack ? S.weapon.crit || 5 : 6;
  out.critChance = M.ks_noCrit ? 0 : clamp((baseCrit + (M.critChance || 0) + S.dex * 0.02) * (1 + (M.critPct || 0) / 100), 0, 95);
  out.critMult = 1.5 + (M.critMult || 0) / 100;
  return out;
}

export function rollPacket(p, P, dmgMult = 1) {
  const D = calcDamage(p, P);
  const M = p.stats.mods;
  const crit = Math.random() * 100 < D.critChance;
  const cm = crit ? D.critMult : 1;
  const dmg = {};
  for (const e of ELEMS) {
    const [a, b] = D[e];
    dmg[e] = (a + Math.random() * (b - a)) * cm * dmgMult;
  }
  return {
    dmg,
    crit,
    isAttack: P.type === 'attack',
    melee: (P.tags || []).includes('melee'),
    src: p,
    level: p.save.level,
    burn: (P.burn || 0) + (M.burnChance || 0) / 100,
    chill: (P.chill || 0) + (M.chillChance || 0) / 100,
    shock: (P.shock || 0) + (M.shockChance || 0) / 100,
    bleed: (P.bleed || 0) + (M.bleedChance || 0) / 100,
    stun: (P.stun || 0) + (M.stunChance || 0) / 100,
    freeze: P.freeze || 0,
    dotMult: 1 + (M.dotPct || 0) / 100,
    ignoreRes: M.ks_avatar ? 30 : 0,
    skill: P.id,
  };
}

// czas akcji (sekundy)
export function actionTime(p, P) {
  if (P.type === 'attack') return (P.time || 1) / (p.stats.weapon.aps * p.stats.atkMult);
  return (P.time || 0.6) / p.stats.castMult;
}

export function xpForLevel(l) {
  return Math.round(60 * Math.pow(l, 1.65) + 40);
}
export const MAX_LEVEL = 70;
