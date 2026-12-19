// Gracz: tworzenie postaci, ruch, używanie umiejętności, poziomy
import { G } from './state.js';
import { CLASSES } from './data/classes.js';
import { SKILLS } from './data/skills.js';
import { computeStats, skillParams, actionTime, xpForLevel, MAX_LEVEL } from './stats.js';
import { startNodeFor, sanitizePassives } from './passives.js';
import { generateItem } from './items.js';
import { canStand, isSafe, safeInfo, WAYPOINTS } from './world.js';
import { screenDirToWorld } from './iso.js';
import { execSkill, updateLeap, updateDash, updateSpin, gainRes } from './skillexec.js';
import { updateStatuses, burst, popup, vfx, heal } from './combat.js';
import { dist, uid, clamp } from './util.js';
import { sfx } from './audio.js';

export const INV_W = 12, INV_H = 6, INV_SIZE = INV_W * INV_H;
export const BASE_SPEED = 4.4;
export const hooks = { interact: null };

export function newSave(clsId, name) {
  const C = CLASSES[clsId];
  const save = {
    id: uid(), name, cls: clsId, level: 1, xp: 0, gold: 15,
    attrs: { str: 0, dex: 0, int: 0, vit: 0 }, attrPoints: 0,
    passives: [startNodeFor(clsId).id], passivePoints: 0,
    skills: { [C.basic]: { rank: 1, upg: -1 } }, skillPoints: 0,
    bar: [C.basic, null, null, null, null, null],
    equip: {}, inv: Array(INV_SIZE).fill(null),
    pos: { x: 2.5, y: 3.5 }, waypoints: ['town'], explored: [],
    potions: { charges: 4, max: 4, lvl: 1 },
    created: Date.now(), playTime: 0, kills: 0, deaths: 0, opened: [], bossKills: {},
  };
  for (const b of C.start) {
    const it = generateItem(1, { base: b, rarity: 'normal' });
    it.req = { lvl: 1 };
    const slot = it.slot === 'ring' ? 'ring1' : it.slot;
    save.equip[slot] = it;
  }
  return save;
}

export function buildPlayer(save) {
  const C = CLASSES[save.cls];
  sanitizePassives(save);
  const p = {
    kind: 'player', save, cls: C, x: save.pos.x, y: save.pos.y, z: 0, r: 0.32,
    hp: 1, res: 0, buffs: [], status: {}, cds: {}, action: null, invuln: 0, dodgeCd: 0,
    facing: 0.8, animT: 0, moving: false, combatT: 0, moveTo: null, hitFlash: 0, dead: false,
    lmb: null, interact: null, potionHeal: null, approach: null, shrine: null,
  };
  p.recalc = () => {
    p.stats = computeStats(p);
    p.maxHp = p.stats.maxLife;
    p.maxRes = p.stats.maxRes;
    p.hp = Math.min(p.hp, p.maxHp);
    p.res = Math.min(p.res, p.maxRes);
  };
  p.recalc();
  p.hp = p.maxHp;
  p.res = C.resource === 'mana' ? p.maxRes : 0;
  return p;
}

// ---------- umiejętności ----------
export function tryUse(p, slot, aim, target) {
  const id = p.save.bar[slot];
  if (!id) return 'none';
  const sk = p.save.skills[id];
  if (!sk || sk.rank <= 0) return 'none';
  if (p.action || p.leap || p.dash || p.dodge || p.dead) return 'busy';
  if (p.spin && SKILLS[id].kind !== 'spin') return 'busy';
  if (p.spin) return 'busy';
  const P = skillParams(p, id);
  if ((p.cds[id] || 0) > 0) return 'cd';
  // podejście do celu dla ataków wręcz
  if (P.kind === 'melee' && target && !target.dead) {
    const d = dist(p.x, p.y, target.x, target.y);
    if (d > P.range + target.r - 0.15) {
      p.approach = { target, range: P.range + target.r - 0.3 };
      return 'approach';
    }
  }
  const cost = P.cost || 0;
  const M = p.stats.mods;
  if (cost > 0) {
    if (M.ks_blood) {
      if (p.hp <= cost * 1.5 + 1) { notifyOnce('Za mało życia!'); return 'nores'; }
    } else if (p.res < cost) {
      notifyOnce(p.stats.resource === 'rage' ? 'Za mało Furii!' : 'Za mało many!');
      return 'nores';
    }
  }
  if (cost > 0) {
    if (M.ks_blood) p.hp -= cost * 1.5;
    else p.res -= cost;
  }
  if (P.cd) p.cds[id] = P.cd;
  p.approach = null;
  p.moveTo = null;
  const total = Math.max(0.12, actionTime(p, P));
  p.facing = Math.atan2(aim.y - p.y, aim.x - p.x);
  const aimC = { x: aim.x, y: aim.y };
  p.action = { t: 0, total, hitAt: total * 0.4, done: false, P, fn: () => execSkill(p, P, aimC, target) };
  p.combatT = Math.max(p.combatT, 3);
  return 'used';
}

let lastNotify = 0;
function notifyOnce(t) {
  if (G.time - lastNotify > 1.2) {
    lastNotify = G.time;
    G.notify && G.notify(t, 'warn');
  }
}

export function startDodge(p) {
  if (p.dead || p.dodgeCd > 0 || p.leap || p.dash) return;
  if (p.action && p.action.t < p.action.hitAt) p.action = null; // przerwanie zamachu
  else if (p.action) return;
  let ang;
  const kb = kbDir();
  if (kb) ang = Math.atan2(kb.y, kb.x);
  else ang = Math.atan2(G.mouse.wy - p.y, G.mouse.wx - p.x);
  p.dodge = { ang, t: 0, dur: 0.32 };
  p.invuln = Math.max(p.invuln, 0.3);
  p.dodgeCd = 0.85;
  sfx('dodge', p);
  p.spin = null;
  p.moveTo = null;
}

export function usePotion(p) {
  const pt = p.save.potions;
  if (p.dead || pt.charges <= 0) return;
  if (p.hp >= p.maxHp) { G.notify && G.notify('Życie jest pełne', 'warn'); return; }
  pt.charges--;
  const amt = p.maxHp * 0.5 * (1 + (p.stats.potionPct || 0) / 100) + pt.lvl * 15;
  p.potionHeal = { left: amt, rate: amt / 0.8 };
  sfx('potion');
  burst(p.x, p.y, 14, { color: ['#ff4040', '#ff9090'], speed: 1.2, up: 60, gravity: -30, life: 0.7, size: 3 });
}

function kbDir() {
  const k = G.keys;
  let dx = 0, dy = 0;
  if (k.w || k.arrowup) dy -= 1;
  if (k.s || k.arrowdown) dy += 1;
  if (k.a || k.arrowleft) dx -= 1;
  if (k.d || k.arrowright) dx += 1;
  if (!dx && !dy) return null;
  if (G.fpv && G.fpv.on) {
    // widok z oczu: W = przód, D = w prawo (względem kierunku patrzenia)
    const y = G.fpv.yaw, fx = Math.cos(y), fy = Math.sin(y);
    const wx = fx * -dy - fy * dx, wy = fy * -dy + fx * dx;
    const l = Math.hypot(wx, wy) || 1;
    return { x: wx / l, y: wy / l };
  }
  return screenDirToWorld(dx, dy);
}

function tryMove(p, ang, spd, dt) {
  const dx = Math.cos(ang) * spd * dt, dy = Math.sin(ang) * spd * dt;
  let moved = false;
  if (canStand(p.x + dx, p.y + dy, p.r)) { p.x += dx; p.y += dy; moved = true; }
  else if (Math.abs(dx) > 1e-4 && canStand(p.x + dx, p.y, p.r)) { p.x += dx; moved = true; }
  else if (Math.abs(dy) > 1e-4 && canStand(p.x, p.y + dy, p.r)) { p.y += dy; moved = true; }
  if (moved) p.facing = ang;
  return moved;
}

// ---------- aktualizacja ----------
export function updatePlayer(p, dt) {
  p.animT += dt;
  if (p.hitFlash > 0) p.hitFlash -= dt;
  if (p.dead) return;
  p.save.playTime += dt;
  updateStatuses(p, dt);
  if (p.dead) return;
  p.invuln = Math.max(0, p.invuln - dt);
  p.dodgeCd = Math.max(0, p.dodgeCd - dt);
  p.combatT = Math.max(0, p.combatT - dt);
  for (const k in p.cds) { p.cds[k] -= dt; if (p.cds[k] <= 0) delete p.cds[k]; }
  // wzmocnienia
  let changed = false;
  for (const b of p.buffs) b.t -= dt;
  const nb = p.buffs.filter((b) => b.t > 0);
  if (nb.length !== p.buffs.length) { p.buffs = nb; changed = true; }
  if (p.shrine) { p.shrine.t -= dt; if (p.shrine.t <= 0) { p.shrine = null; changed = true; } }
  if (changed) p.recalc();
  // regeneracja
  const S = p.stats;
  const si = safeInfo(p.x, p.y);
  p.inSafe = !!si;
  heal(p, S.lifeRegen * dt);
  if (p.inSafe) {
    heal(p, p.maxHp * 0.12 * dt);
    if (S.resource === 'mana') p.res = Math.min(p.maxRes, p.res + p.maxRes * 0.12 * dt);
    if (p.save.potions.charges < p.save.potions.max) p.save.potions.charges = p.save.potions.max;
    if (si.wp && !p.save.waypoints.includes(si.wp.id)) {
      p.save.waypoints.push(si.wp.id);
      G.notify && G.notify(`Odkryto punkt teleportacji: ${si.wp.name}`, 'good');
      burst(si.wp.x, si.wp.y, 40, { color: ['#60c0ff', '#ffffff'], speed: 3, up: 120, life: 1, size: 3 });
      sfx('discover');
    }
  }
  if (S.resource === 'mana') p.res = Math.min(p.maxRes, p.res + S.resRegen * dt);
  else if (p.combatT <= 0 && !S.mods.ks_rageNoDecay) p.res = Math.max(0, p.res - 7 * dt);
  if (p.potionHeal) {
    const a = Math.min(p.potionHeal.left, p.potionHeal.rate * dt);
    heal(p, a);
    p.potionHeal.left -= a;
    if (p.potionHeal.left <= 0) p.potionHeal = null;
  }

  // ruchy specjalne
  if (p.leap) { updateLeap(p, dt); p.moving = false; return; }
  if (p.dash) { updateDash(p, dt); p.moving = true; return; }
  if (p.dodge) {
    const D = p.dodge;
    D.t += dt;
    tryMove(p, D.ang, 11, dt);
    p.moving = true;
    if (D.t >= D.dur) p.dodge = null;
    return;
  }
  if (p.spin) updateSpin(p, dt);

  // akcja (zamach / rzucanie)
  if (p.action) {
    const A = p.action;
    A.t += dt;
    if (!A.done && A.t >= A.hitAt) { A.done = true; A.fn(); }
    if (A.t >= A.total) p.action = null;
    p.moving = false;
    handleSkillInput(p);
    return;
  }

  handleSkillInput(p);
  if (p.action) { p.moving = false; return; }

  // ruch
  const slow = p.status.chill ? 1 - p.status.chill.slow : 1;
  const spd = BASE_SPEED * S.moveMult * slow * (p.spin ? 0.6 : 1);
  const kb = kbDir();
  p.moving = false;
  if (kb) {
    p.moveTo = null; p.approach = null; p.interact = null;
    p.moving = tryMove(p, Math.atan2(kb.y, kb.x), spd, dt);
    return;
  }
  let goal = null, stopAt = 0.12;
  if (p.interact) {
    goal = p.interact;
    stopAt = p.interact.reach || 1.3;
    if (dist(p.x, p.y, goal.x, goal.y) <= stopAt) {
      const it = p.interact;
      p.interact = null;
      hooks.interact && hooks.interact(p, it);
      return;
    }
  } else if (p.approach) {
    const t = p.approach.target;
    if (!t || t.dead) p.approach = null;
    else { goal = t; stopAt = p.approach.range; if (dist(p.x, p.y, t.x, t.y) <= stopAt) { p.approach = null; return; } }
  } else if (p.moveTo) {
    goal = p.moveTo;
  }
  if (goal) {
    const d = dist(p.x, p.y, goal.x, goal.y);
    if (d <= stopAt) { p.moveTo = null; return; }
    const ang = Math.atan2(goal.y - p.y, goal.x - p.x);
    const moved = tryMove(p, ang, Math.min(spd, d / dt), dt);
    p.moving = moved;
    if (!moved) { p.stuckT = (p.stuckT || 0) + dt; if (p.stuckT > 0.3) { p.moveTo = null; p.stuckT = 0; } }
    else p.stuckT = 0;
  }
}

function handleSkillInput(p) {
  const m = G.mouse;
  const hov = G.hoverMonster && !G.hoverMonster.dead ? G.hoverMonster : null;
  const aim = hov ? { x: hov.x, y: hov.y } : { x: m.wx, y: m.wy };
  if (G.uiBlocking) return;
  if (m.right && !m.overUI) tryUse(p, 1, aim, hov);
  const map = [['q', 2], ['e', 3], ['r', 4], ['f', 5]];
  for (const [k, s] of map) if (G.keys[k]) tryUse(p, s, aim, hov);
  // lewy przycisk
  const L = p.lmb;
  if (!L) return;
  if (L.type === 'attack') {
    const t = L.target;
    if (!t || t.dead) {
      p.lmb = m.left ? { type: 'move' } : null;
      return;
    }
    const r = tryUse(p, 0, { x: t.x, y: t.y }, t);
    if (r === 'used') L.done = true;
    if (!m.left && L.done) p.lmb = null;
  } else if (L.type === 'force') {
    tryUse(p, 0, aim, hov);
    if (!m.left) p.lmb = null;
  } else if (L.type === 'move') {
    if (m.left) {
      if (hov && G.keys.shift !== true) { p.lmb = { type: 'attack', target: hov }; return; }
      p.moveTo = { x: m.wx, y: m.wy };
      p.approach = null;
    } else p.lmb = null;
  }
}

// ---------- doświadczenie ----------
export function gainXp(p, amt) {
  const s = p.save;
  if (s.level >= MAX_LEVEL) return;
  s.xp += amt * (1 + (p.stats.xpPct || 0) / 100);
  while (s.level < MAX_LEVEL && s.xp >= xpForLevel(s.level)) {
    s.xp -= xpForLevel(s.level);
    s.level++;
    s.attrPoints += 4;
    s.passivePoints += 1;
    s.skillPoints += 1;
    p.recalc();
    p.hp = p.maxHp;
    if (p.stats.resource === 'mana') p.res = p.maxRes;
    G.notify && G.notify(`Awans! Poziom ${s.level}`, 'level');
    G.notify && G.notify('+4 atrybuty, +1 punkt pasywny, +1 punkt umiejętności', 'good');
    vfx({ vis: 'levelup', x: p.x, y: p.y, r: 2, life: 1.2, follow: p });
    sfx('levelup');
    burst(p.x, p.y, 60, { color: ['#ffd860', '#fff4c0', '#ffffff'], speed: 2.5, up: 160, gravity: 60, life: 1.2, size: 3.5 });
    const unlock = p.cls.skills.filter((id) => SKILLS[id].unlock === s.level);
    for (const id of unlock) G.notify && G.notify(`Nowa umiejętność dostępna: ${SKILLS[id].name} (K)`, 'good');
  }
}

export function respawn(p) {
  const s = p.save;
  // kara: utrata 8% doświadczenia poziomu
  s.xp = Math.max(0, s.xp - xpForLevel(s.level) * 0.08);
  s.deaths++;
  // najbliższy odkryty punkt teleportacji
  let best = WAYPOINTS[0], bd = 1e9;
  for (const w of WAYPOINTS) {
    if (!s.waypoints.includes(w.id)) continue;
    const d = dist(p.x, p.y, w.x, w.y);
    if (d < bd) { bd = d; best = w; }
  }
  p.x = best.x + 1.5;
  p.y = best.y + 1.5;
  p.dead = false;
  p.status = {};
  p.buffs = [];
  p.action = p.leap = p.dash = p.dodge = p.spin = null;
  p.recalc();
  p.hp = p.maxHp;
  p.res = p.stats.resource === 'mana' ? p.maxRes : 0;
  G.monsters = G.monsters.filter((m) => dist(m.x, m.y, p.x, p.y) > 30 || m.boss);
  for (const m of G.monsters) m.aggro = false;
}

export function teleportTo(p, wp) {
  p.x = wp.x + 1.5;
  p.y = wp.y + 1.5;
  p.moveTo = p.approach = p.interact = p.lmb = null;
  G.monsters = G.monsters.filter((m) => m.boss);
  G.projectiles = [];
  G.effects = [];
  G.chunkState.clear();
  burst(p.x, p.y, 40, { color: ['#60c0ff', '#ffffff'], speed: 3, up: 120, life: 1, size: 3 });
  sfx('teleport');
}
