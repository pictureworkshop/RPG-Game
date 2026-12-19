// Potwory: pojawianie się, sztuczna inteligencja, bossowie
import { G, CHUNK } from './state.js';
import { MONSTERS, BIOME_MONSTERS, BOSSES, MON_MODS, MON_PREFIX, MON_SUFFIX } from './data/monsters.js';
import { getChunk, zoneLevel, isSafe, canStand, BOSS_SPOTS, T, biomeAt, randomFreeNear } from './world.js';
import { sfx } from './audio.js';
import { dealDamage, spawnProjectile, spawnDelayed, updateStatuses, popup, burst, vfx, heal, aoeDamage } from './combat.js';
import { clamp, rand, randi, pick, dist, weightedPick, chance } from './util.js';

export const monLifeMult = (L) => 1 + 0.13 * (L - 1) + 0.011 * (L - 1) ** 2;
export const monDmgMult = (L) => 1 + 0.085 * (L - 1) + 0.0042 * (L - 1) ** 2;

export function spawnMonster(typeId, x, y, level, rarity = 'normal', opts = {}) {
  const D = MONSTERS[typeId];
  const rm = { normal: 1, magic: 2.4, rare: 5.5, boss: 1 }[rarity];
  const scale = (opts.scale || (rarity === 'rare' ? 1.18 : rarity === 'magic' ? 1.08 : 1)) * D.size;
  const m = {
    kind: 'mon', type: typeId, def: D, name: D.name, x, y, home: { x, y }, level, rarity,
    r: 0.33 * scale, scale,
    maxHp: D.life * monLifeMult(level) * rm * (opts.lifeMult || 1),
    dmg: D.dmg * monDmgMult(level) * (rarity === 'magic' ? 1.15 : rarity === 'rare' ? 1.35 : 1) * (opts.dmgMult || 1),
    speed: D.speed * rand(0.92, 1.08), atkT: D.atk, range: D.range, ai: D.ai,
    status: {}, cd: rand(0.3, 1.2), action: null, aggro: false, facing: Math.random() * 6.28,
    animT: Math.random() * 10, hitFlash: 0, mods: [], res: {}, armor: 0, color: opts.color || D.color,
    el: D.el, proj: opts.proj || D.proj, boss: !!opts.boss, moving: false, detour: 0, detourAng: 0,
  };
  if (D.el) m.res[D.el] = 50;
  if (D.shape === 'golem' || D.shape === 'brute') m.armor = level * 6;
  if (D.skeleton) m.res.cold = (m.res.cold || 0) + 25;
  if (rarity === 'magic' || rarity === 'rare') {
    const n = rarity === 'magic' ? 1 : randi(2, 3);
    const pool = MON_MODS.slice();
    for (let i = 0; i < n && pool.length; i++) {
      const mod = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      m.mods.push(mod);
      applyMod(m, mod.id);
    }
    if (rarity === 'rare') m.name = pick(MON_PREFIX) + ' ' + pick(MON_SUFFIX);
  }
  if (opts.boss) {
    m.boss = opts.boss;
    m.name = opts.boss.name;
    m.abilities = opts.boss.abilities;
    m.abCd = 3;
    m.lastAb = null;
    if (opts.boss.el) m.res[opts.boss.el] = 40;
    m.res.fire = (m.res.fire || 0) + 15; m.res.cold = (m.res.cold || 0) + 15; m.res.light = (m.res.light || 0) + 15;
    m.armor = level * 10;
    m.glow = opts.boss.glow;
  }
  if (D.glow) m.glow = D.glow;
  m.hp = m.maxHp;
  G.monsters.push(m);
  return m;
}

function applyMod(m, id) {
  switch (id) {
    case 'fast': m.speed *= 1.35; m.atkT *= 0.8; break;
    case 'strong': m.dmg *= 1.3; m.maxHp *= 1.2; break;
    case 'armored': m.armor += m.level * 15; for (const e of ['fire', 'cold', 'light']) m.res[e] = (m.res[e] || 0) + 20; break;
    case 'fire': m.addEl = 'fire'; m.res.fire = (m.res.fire || 0) + 40; break;
    case 'cold': m.addEl = 'cold'; m.res.cold = (m.res.cold || 0) + 40; break;
    case 'vampiric': m.vamp = 0.3; break;
    case 'explosive': m.explosive = true; break;
    case 'regen': m.regen = 0.02; break;
  }
}

// ---------- pojawianie się ----------
let spawnTimer = 0;
export function updateSpawns(dt) {
  const p = G.player;
  if (!p) return;
  spawnTimer -= dt;
  if (spawnTimer > 0) return;
  spawnTimer = 0.4;
  const pcx = Math.floor(p.x / CHUNK), pcy = Math.floor(p.y / CHUNK);
  // wygaszanie stanu odległych chunków
  for (const [k, s] of G.chunkState) {
    const [cx, cy] = k.split(',').map(Number);
    if (Math.max(Math.abs(cx - pcx), Math.abs(cy - pcy)) > 5 && G.time - s.t > 240) G.chunkState.delete(k);
  }
  let budget = 3;
  for (let dy = -3; dy <= 3 && budget > 0; dy++) {
    for (let dx = -3; dx <= 3 && budget > 0; dx++) {
      const cx = pcx + dx, cy = pcy + dy;
      const key = cx + ',' + cy;
      if (G.chunkState.has(key)) continue;
      G.chunkState.set(key, { t: G.time });
      if (G.monsters.length < 170) { populateChunk(cx, cy); budget--; }
    }
  }
  // usuwanie odległych potworów
  G.monsters = G.monsters.filter((m) => {
    const far = dist(m.x, m.y, p.x, p.y) > 75;
    if (far && m.boss) G.bossState[m.boss.id] = { alive: false, respawnAt: G.bossState[m.boss.id]?.respawnAt || 0 };
    return !far;
  });
  updateBossSpawns();
}

function populateChunk(cx, cy) {
  const c = getChunk(cx, cy);
  const x0 = cx * CHUNK, y0 = cy * CHUNK;
  const mid = c.biome[8 * CHUNK + 8];
  const center = { x: x0 + 8, y: y0 + 8 };
  if (Math.hypot(center.x, center.y) > 990) return;
  const lvl = zoneLevel(center.x, center.y);
  const dens = mid === 0 ? 0.5 : 0.62;
  let packs = Math.random() < dens ? 1 : 0;
  if (Math.random() < 0.15) packs++;
  for (let i = 0; i < packs; i++) {
    // losowe wolne miejsce
    let pos = null;
    for (let t = 0; t < 12; t++) {
      const tx = x0 + randi(1, CHUNK - 2), ty = y0 + randi(1, CHUNK - 2);
      const k = (ty - y0) * CHUNK + (tx - x0);
      if (c.blocked[k] || c.tiles[k] === T.ICE) continue;
      if (isSafe(tx, ty)) continue;
      if (dist(tx, ty, G.player.x, G.player.y) < 15) continue;
      let nearBoss = false;
      for (const k2 in BOSS_SPOTS) if (dist(tx, ty, BOSS_SPOTS[k2].x, BOSS_SPOTS[k2].y) < 16) nearBoss = true;
      if (nearBoss) continue;
      pos = { x: tx + 0.5, y: ty + 0.5 };
      break;
    }
    if (!pos) continue;
    spawnPack(pos.x, pos.y, biomeAt(pos.x, pos.y), lvl);
  }
}

export function spawnPack(x, y, biome, lvl) {
  const table = BIOME_MONSTERS[biome].map(([k, w]) => ({ k, w }));
  const main = weightedPick(table).k;
  const r = Math.random();
  let n = randi(3, 6);
  if (lvl <= 2) n = randi(2, 3);
  let rarity = 'normal';
  if (r < 0.07 && lvl >= 2) {
    // rzadki przywódca + świta
    const leader = weightedPick(table).k;
    const pos = randomFreeNear(x, y, 1.5) || { x, y };
    spawnMonster(leader, pos.x, pos.y, Math.min(70, lvl + 1), 'rare');
  } else if (r < 0.22 && lvl >= 2) {
    rarity = 'magic';
    n = randi(2, 4);
  }
  for (let i = 0; i < n; i++) {
    const type = Math.random() < 0.75 ? main : weightedPick(table).k;
    const pos = randomFreeNear(x, y, 2.5);
    if (!pos) continue;
    spawnMonster(type, pos.x, pos.y, lvl, rarity);
  }
}

function updateBossSpawns() {
  const p = G.player;
  for (const b of BOSSES) {
    const s = BOSS_SPOTS[b.id];
    const st = G.bossState[b.id] || { alive: false, respawnAt: 0 };
    G.bossState[b.id] = st;
    if (st.alive) continue;
    if (G.time < st.respawnAt) continue;
    if (dist(p.x, p.y, s.x, s.y) < 45) {
      const lvl = Math.min(70, zoneLevel(s.x, s.y) + 2);
      const base = MONSTERS[b.base];
      const m = spawnMonster(b.base, s.x, s.y, lvl, 'boss', {
        boss: b, scale: b.scale, color: b.color, lifeMult: b.life, dmgMult: b.dmg, proj: b.proj || base.proj,
      });
      m.r = 0.33 * m.scale * 0.9;
      st.alive = true;
    }
  }
}

// ---------- AI ----------
function moveMon(m, ang, spd, dt) {
  const dx = Math.cos(ang) * spd * dt, dy = Math.sin(ang) * spd * dt;
  const r = Math.min(m.r, 0.4);
  let moved = false;
  if (canStand(m.x + dx, m.y + dy, r)) { m.x += dx; m.y += dy; moved = true; }
  else if (canStand(m.x + dx, m.y, r)) { m.x += dx; moved = true; }
  else if (canStand(m.x, m.y + dy, r)) { m.y += dy; moved = true; }
  if (!moved && m.detour <= 0) {
    m.detour = 0.6;
    m.detourAng = ang + (Math.random() < 0.5 ? 1 : -1) * (Math.PI / 2 + Math.random() * 0.6);
  }
  if (moved) m.facing = ang;
  m.moving = moved;
  return moved;
}

function packetFor(m, mult = 1, attack = true, melee = true, el = null) {
  const v = m.dmg * mult * rand(0.8, 1.2);
  const dmg = {};
  const e = el || m.el;
  if (e && !el) { dmg.phys = v * 0.5; dmg[e] = v * 0.5; }
  else if (e) dmg[e] = v;
  else dmg.phys = v;
  if (m.addEl) dmg[m.addEl] = (dmg[m.addEl] || 0) + v * 0.4;
  return { dmg, isAttack: attack, melee, src: m, level: m.level, chill: m.addEl === 'cold' || e === 'cold' ? 0.3 : 0, burn: m.addEl === 'fire' ? 0.2 : 0 };
}

function hitPlayer(m, pk) {
  const before = G.player.hp;
  const d = dealDamage(G.player, pk);
  if (m.vamp && d > 0) heal(m, d * m.vamp * 3);
  return d;
}

export function updateMonsters(dt) {
  const p = G.player;
  for (const m of G.monsters) {
    m.animT += dt;
    if (m.hitFlash > 0) m.hitFlash -= dt;
    if (m.dead) { m.deathT += dt; continue; }
    updateStatuses(m, dt);
    if (m.dead) continue;
    if (m.regen) heal(m, m.maxHp * m.regen * dt);
    if (m.status.freeze || m.status.stun) { m.moving = false; continue; }
    const slow = m.status.chill ? 1 - m.status.chill.slow : 1;
    const pd = p && !p.dead ? dist(m.x, m.y, p.x, p.y) : 999;
    const ang = p ? Math.atan2(p.y - m.y, p.x - m.x) : 0;
    if (!m.aggro && pd < (m.boss ? 13 : 9.5)) {
      m.aggro = true;
      for (const o of G.monsters) if (!o.aggro && !o.dead && dist(o.x, o.y, m.x, m.y) < 6) o.aggro = true;
    }
    if (p && p.dead) m.aggro = false;
    if (p && p.inSafe && pd > 3) m.aggro = false;
    // smycz
    const hd = dist(m.x, m.y, m.home.x, m.home.y);
    if (m.aggro && hd > (m.boss ? 30 : 40)) { m.aggro = false; m.returning = true; }
    if (m.returning) {
      if (hd < 1.5) { m.returning = false; m.hp = m.maxHp; }
      else moveMon(m, Math.atan2(m.home.y - m.y, m.home.x - m.x), m.speed * 1.3, dt);
      continue;
    }
    m.cd -= dt;
    if (m.detour > 0) {
      m.detour -= dt;
      moveMon(m, m.detourAng, m.speed * slow, dt);
      continue;
    }
    // akcja w toku (zamach / rzucanie)
    if (m.action) {
      const a = m.action;
      a.t += dt * slow;
      if (a.kind === 'charge') {
        if (a.t > a.wind) {
          const moved = moveMon(m, a.ang, a.speed, dt);
          a.d += a.speed * dt;
          if (!a.hit && pd < m.r + p.r + 0.4) { a.hit = true; hitPlayer(m, packetFor(m, a.mult || 1.5)); }
          if (a.d > a.max || !moved) m.action = null;
        } else m.facing = a.ang;
        continue;
      }
      if (a.t >= a.wind && !a.done) {
        a.done = true;
        a.fn();
      }
      if (a.t >= a.total) m.action = null;
      continue;
    }
    if (!m.aggro) {
      // wędrówka
      if (Math.random() < 0.004) m.wander = { ang: Math.random() * 6.28, t: rand(0.5, 1.5) };
      if (m.wander && m.wander.t > 0) {
        m.wander.t -= dt;
        moveMon(m, m.wander.ang, m.speed * 0.35, dt);
      } else m.moving = false;
      continue;
    }
    if (m.boss && m.abCd !== undefined) {
      m.abCd -= dt;
      if (m.abCd <= 0 && pd < 14) { bossAbility(m, ang, pd); continue; }
    }
    const reach = m.range + m.r + p.r;
    const ai = m.ai;
    if (ai === 'melee' || ai === 'charger') {
      if (ai === 'charger' && m.cd <= 0 && pd > 3 && pd < 8 && Math.random() < 0.05) {
        m.action = { kind: 'charge', t: 0, wind: 0.5, ang, speed: m.speed * 3.2, d: 0, max: 9, mult: 1.6 };
        m.cd = 3;
        continue;
      }
      if (pd <= reach) {
        m.moving = false;
        m.facing = ang;
        if (m.cd <= 0) {
          m.cd = m.atkT;
          m.action = { t: 0, wind: 0.38, total: 0.55, fn: () => {
            sfx('mswing', m, { pitch: 1.1 / Math.sqrt(m.scale || 1) });
            if (dist(m.x, m.y, p.x, p.y) <= reach + 0.45) hitPlayer(m, packetFor(m));
          } };
          m.swingT = 0;
        }
      } else moveMon(m, ang, m.speed * slow, dt);
    } else {
      // dystansowi
      const want = m.range * 0.75;
      if (pd > m.range) moveMon(m, ang, m.speed * slow, dt);
      else if (pd < 3.2) moveMon(m, ang + Math.PI + rand(-0.4, 0.4), m.speed * slow * 0.8, dt);
      else {
        m.moving = false;
        m.facing = ang;
        if (m.cd <= 0) {
          m.cd = m.atkT * rand(0.9, 1.3);
          const isCaster = ai === 'caster';
          if (isCaster && m.def.aoeCaster && Math.random() < 0.4) {
            const tx = p.x, ty = p.y;
            m.action = { t: 0, wind: 0.45, total: 0.6, fn: () => {
              sfx('mcast', m);
              spawnDelayed({ x: tx, y: ty, r: 1.8, delay: 1.0, team: 'enemy', pk: packetFor(m, 1.6, false, false, 'fire'), vis: 'enemyfire', tele: true });
            } };
          } else {
            m.action = { t: 0, wind: 0.42, total: 0.6, fn: () => {
              const a2 = Math.atan2(p.y - m.y, p.x - m.x);
              const pr = m.proj || { vis: 'arrow', speed: 12, el: 'phys' };
              sfx(pr.vis === 'arrow' ? 'mshot' : 'mcast', m);
              spawnProjectile({ x: m.x, y: m.y, ang: a2, speed: pr.speed, range: m.range + 3, team: 'enemy', radius: 0.3,
                pk: packetFor(m, 1, !isCaster, false, pr.el === 'phys' ? null : pr.el), vis: pr.vis, owner: m });
            } };
          }
        }
      }
      void want;
    }
  }
  // rozpychanie
  const ms = G.monsters;
  for (let i = 0; i < ms.length; i++) {
    const a = ms[i];
    if (a.dead) continue;
    for (let j = i + 1; j < ms.length; j++) {
      const b = ms[j];
      if (b.dead) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const rr = a.r + b.r;
      if (Math.abs(dx) > rr || Math.abs(dy) > rr) continue;
      const d = Math.hypot(dx, dy) || 0.01;
      if (d < rr) {
        const push = (rr - d) * 0.5;
        const nx = dx / d, ny = dy / d;
        const wa = a.boss ? 0.1 : 1, wb = b.boss ? 0.1 : 1;
        if (canStand(a.x - nx * push * wa, a.y - ny * push * wa, 0.25)) { a.x -= nx * push * wa; a.y -= ny * push * wa; }
        if (canStand(b.x + nx * push * wb, b.y + ny * push * wb, 0.25)) { b.x += nx * push * wb; b.y += ny * push * wb; }
      }
    }
    // gracz
    if (p && !p.dead) {
      const dx = p.x - a.x, dy = p.y - a.y;
      const rr = a.r + p.r;
      const d = Math.hypot(dx, dy) || 0.01;
      if (d < rr) {
        const push = rr - d;
        if (canStand(a.x - (dx / d) * push, a.y - (dy / d) * push, 0.25)) { a.x -= (dx / d) * push; a.y -= (dy / d) * push; }
      }
    }
  }
  G.monsters = G.monsters.filter((m) => !m.dead || m.deathT < 1.4);
}

function bossAbility(m, ang, pd) {
  const p = G.player;
  let opts = m.abilities.filter((a) => a !== m.lastAb);
  const ab = pick(opts);
  m.lastAb = ab;
  if (ab === 'summon' || ab === 'charge' || Math.random() < 0.3) sfx('bossroar', m, { pitch: rand(0.85, 1.1) });
  else if (ab === 'volley' || ab === 'nova') sfx('mcast', m, { vol: 1.6, pitch: 0.7 });
  m.abCd = rand(2.6, 3.8) * (m.hp < m.maxHp * 0.4 ? 0.75 : 1);
  const el = m.boss.el;
  const proj = m.proj || { vis: 'fireball', speed: 10, el: 'fire' };
  switch (ab) {
    case 'slam': {
      const r = 3.2;
      spawnDelayed({ x: m.x, y: m.y, r, delay: 0.95, team: 'enemy', pk: packetFor(m, 2.2, true, true), vis: 'enemyslam', tele: true });
      m.action = { t: 0, wind: 0.95, total: 1.2, fn: () => {} };
      break;
    }
    case 'charge':
      m.action = { kind: 'charge', t: 0, wind: 0.6, ang, speed: 13, d: 0, max: Math.min(10, pd + 2), mult: 1.8 };
      vfx({ vis: 'telegraphLine', x: m.x, y: m.y, ang, len: Math.min(10, pd + 2), w: m.r * 2, life: 0.6 });
      break;
    case 'summon': {
      const alive = G.monsters.filter((o) => o.summoned && !o.dead).length;
      if (alive < 8) {
        const n = randi(3, 5);
        for (let i = 0; i < n; i++) {
          const pos = randomFreeNear(m.x, m.y, 3);
          if (!pos) continue;
          const s = spawnMonster(m.boss.summon || 'imp', pos.x, pos.y, Math.max(1, m.level - 2), 'normal');
          s.summoned = true;
          s.aggro = true;
          burst(pos.x, pos.y, 10, { color: ['#602080', '#a040ff'], speed: 2, life: 0.5 });
        }
      }
      m.action = { t: 0, wind: 0.6, total: 0.8, fn: () => {} };
      break;
    }
    case 'volley':
      m.action = { t: 0, wind: 0.6, total: 0.8, fn: () => {
        const a0 = Math.atan2(p.y - m.y, p.x - m.x);
        for (let i = -3; i <= 3; i++) spawnProjectile({ x: m.x, y: m.y, ang: a0 + i * 0.16, speed: proj.speed, range: 13, team: 'enemy', radius: 0.35, pk: packetFor(m, 0.9, false, false, proj.el === 'phys' ? null : proj.el), vis: proj.vis, owner: m });
      } };
      break;
    case 'nova':
      m.action = { t: 0, wind: 0.7, total: 0.9, fn: () => {
        for (let i = 0; i < 18; i++) spawnProjectile({ x: m.x, y: m.y, ang: (i / 18) * Math.PI * 2, speed: proj.speed * 0.8, range: 12, team: 'enemy', radius: 0.35, pk: packetFor(m, 0.8, false, false, proj.el === 'phys' ? null : proj.el), vis: proj.vis, owner: m });
      } };
      break;
    case 'meteor': {
      const n = randi(3, 5);
      for (let i = 0; i < n; i++) {
        const tx = p.x + (i === 0 ? 0 : rand(-3, 3)), ty = p.y + (i === 0 ? 0 : rand(-3, 3));
        spawnDelayed({ x: tx, y: ty, r: 1.9, delay: 1.1 + i * 0.15, team: 'enemy', pk: packetFor(m, 1.5, false, false, el || 'fire'), vis: el === 'cold' ? 'enemyice' : 'enemyfire', tele: true });
      }
      m.action = { t: 0, wind: 0.5, total: 0.7, fn: () => {} };
      break;
    }
  }
}

export function monsterDeathExplode(m) {
  spawnDelayed({ x: m.x, y: m.y, r: 2.2, delay: 0.9, team: 'enemy', pk: packetFor(m, 1.8, false, false, 'fire'), vis: 'enemyfire', tele: true });
}
