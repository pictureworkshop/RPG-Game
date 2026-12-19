// Wykonywanie umiejętności gracza
import { G } from './state.js';
import { rollPacket } from './stats.js';
import { dealDamage, spawnProjectile, spawnDelayed, spawnZone, aoeDamage, vfx, burst, scaleDmg, nearestEnemy, popup } from './combat.js';
import { findFreeAlong, canStand } from './world.js';
import { dist, rand, angleDiff, clamp } from './util.js';
import { sfx, skillSfx } from './audio.js';

const DEG = Math.PI / 180;

function gainRes(p, amt) {
  if (p.stats.resource === 'rage') p.res = Math.min(p.maxRes, p.res + amt * p.stats.rageGen);
  else p.res = Math.min(p.maxRes, p.res + amt);
}

function onHitGain(p, P, hits) {
  if (hits <= 0) return;
  if (P.gen && P.kind !== 'buff' && P.kind !== 'nova') gainRes(p, P.gen);
  if (P.manaGen) gainRes(p, P.manaGen);
}

export function execSkill(p, P, aim, target) {
  const ang = Math.atan2(aim.y - p.y, aim.x - p.x);
  p.facing = ang;
  skillSfx(P, p);
  switch (P.kind) {
    case 'melee': return doMelee(p, P, ang);
    case 'projectile': return doProjectiles(p, P, ang, aim);
    case 'nova': return doNova(p, P);
    case 'aoe': return doAoe(p, P, aim);
    case 'leap': return doLeap(p, P, aim);
    case 'dash': return doDash(p, P, ang);
    case 'blink': return doBlink(p, P, aim);
    case 'buff': return doBuff(p, P);
    case 'chain': return doChain(p, P, aim, target);
    case 'spin': return doSpin(p, P);
  }
}

function doMelee(p, P, ang) {
  const half = (P.arc || 90) * DEG / 2;
  let hits = 0;
  for (const m of G.monsters.slice()) {
    if (m.dead) continue;
    const d = dist(p.x, p.y, m.x, m.y);
    if (d > P.range + m.r) continue;
    const a = Math.atan2(m.y - p.y, m.x - p.x);
    if (P.arc < 360 && Math.abs(angleDiff(ang, a)) > half + 0.25 && d > m.r + 0.3) continue;
    dealDamage(m, rollPacket(p, P));
    hits++;
  }
  vfx({ vis: P.vis === 'whirlhit' ? 'whirlhit' : 'slash', x: p.x, y: p.y, ang, arc: P.arc || 90, r: P.range, life: 0.22, color: P.color });
  if (hits) G.shake = Math.max(G.shake || 0, 0.06);
  onHitGain(p, P, hits);
}

function doProjectiles(p, P, ang) {
  const n = Math.max(1, Math.round(P.count || 1));
  const spread = (P.spread || 0) * DEG;
  for (let i = 0; i < n; i++) {
    const a = n === 1 ? ang : ang - spread / 2 + (spread * i) / (n - 1);
    const pk = rollPacket(p, P);
    const pr = spawnProjectile({
      x: p.x + Math.cos(a) * 0.4, y: p.y + Math.sin(a) * 0.4, ang: a, speed: P.speed, range: P.range, team: 'player',
      radius: P.radius || 0.3, pierce: P.pierce, chain: P.chain, explode: P.explode, homing: P.homing,
      returns: P.returns, erratic: P.erratic, vis: P.vis, pk, owner: p, groundFire: P.groundFire,
    });
    if (P.vis === 'quake') pr.z = 0;
  }
  // przyrost zasobu przy podstawowym ataku dystansowym naliczamy od razu (uproszczenie)
  if (P.manaGen) gainRes(p, P.manaGen);
  if (P.gen && P.cost === undefined) gainRes(p, P.gen);
}

function doNova(p, P) {
  const pk = rollPacket(p, P);
  const hasDmg = (P.mult ?? 1) > 0;
  let hits = 0;
  for (const m of G.monsters.slice()) {
    if (m.dead) continue;
    if (dist(p.x, p.y, m.x, m.y) > P.radius + m.r) continue;
    if (hasDmg) dealDamage(m, pk);
    else {
      if (P.shock) m.status.shock = { t: 6, amp: 0.25 };
      if (P.chill) m.status.chill = { t: 4, slow: 0.4 };
      if (P.stun) { m.status.stun = { t: m.boss ? 0.5 : 1.5 }; m.action = null; }
      m.aggro = true;
    }
    hits++;
  }
  vfx({ vis: P.vis, x: p.x, y: p.y, r: P.radius, life: 0.5 });
  const cols = { firering: ['#ff4000', '#ff9020', '#ffe070'], frostnova: ['#a0e0ff', '#ffffff'], quake: ['#8a7050', '#c0a080'], roar: ['#a0ff60', '#e0ffa0'] }[P.vis] || ['#fff'];
  burst(p.x, p.y, 26, { color: cols, speed: P.radius * 1.6, up: 30, life: 0.5, size: 3.5, add: P.vis !== 'quake' });
  if (P.vis === 'quake') G.shake = Math.max(G.shake || 0, 0.18);
  if (P.gen) gainRes(p, P.gen);
  if (P.after) spawnDelayed({ x: p.x, y: p.y, r: P.radius, delay: P.after, team: 'player', pk: rollPacket(p, P), vis: 'slam' });
  if (P.groundFire) spawnZone({ x: p.x, y: p.y, r: P.radius * 0.85, dur: P.groundFire, tick: 0.4, team: 'player', pk: { ...pk, dmg: scaleDmg(pk.dmg, 0.15), crit: false, burn: 0.2 }, vis: 'fireground' });
  void hits;
}

function clampAim(p, aim, range) {
  const d = dist(p.x, p.y, aim.x, aim.y);
  if (d <= range) return { x: aim.x, y: aim.y };
  const a = Math.atan2(aim.y - p.y, aim.x - p.x);
  return { x: p.x + Math.cos(a) * range, y: p.y + Math.sin(a) * range };
}

function doAoe(p, P, aim) {
  const t = clampAim(p, aim, P.range || 10);
  if (P.duration) {
    const pk = rollPacket(p, P);
    spawnZone({ x: t.x, y: t.y, r: P.radius, dur: P.duration, tick: P.tick || 0.3, delay: P.delay || 0, team: 'player', pk, vis: P.vis });
    return;
  }
  const n = Math.max(1, Math.round(P.count || 1));
  for (let i = 0; i < n; i++) {
    let x = t.x, y = t.y;
    if (n > 1 && (i > 0 || P.vis === 'star')) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * (P.scatter || 3);
      x += Math.cos(a) * d; y += Math.sin(a) * d;
    }
    const pk = rollPacket(p, P);
    const delay = (P.delay || 0.5) + i * (P.vis === 'star' ? 0.12 : 0.2);
    spawnDelayed({
      x, y, r: P.radius, delay, team: 'player', pk, vis: P.vis, friendly: true,
      onHit: P.groundFire ? (e) => spawnZone({ x: e.x, y: e.y, r: e.r * 0.8, dur: P.groundFire, tick: 0.4, team: 'player', pk: { ...pk, dmg: scaleDmg(pk.dmg, 0.1), crit: false, burn: 0.15 }, vis: 'fireground' }) : null,
    });
  }
}

function doLeap(p, P, aim) {
  const t = clampAim(p, aim, P.range);
  const dest = findFreeAlong(p.x, p.y, t.x, t.y, p.r);
  p.leap = { fx: p.x, fy: p.y, tx: dest.x, ty: dest.y, t: 0, dur: 0.45, P };
  p.invuln = Math.max(p.invuln, 0.45);
}

export function updateLeap(p, dt) {
  const L = p.leap;
  L.t += dt;
  const k = clamp(L.t / L.dur, 0, 1);
  p.x = L.fx + (L.tx - L.fx) * k;
  p.y = L.fy + (L.ty - L.fy) * k;
  p.z = Math.sin(k * Math.PI) * 60;
  if (k >= 1) {
    p.z = 0;
    const P = L.P;
    p.leap = null;
    const pk = rollPacket(p, P);
    const hits = aoeDamage(p.x, p.y, P.radius, 'player', pk);
    vfx({ vis: 'quakering', x: p.x, y: p.y, r: P.radius, life: 0.45 });
    sfx('quake', p);
    burst(p.x, p.y, 24, { color: ['#8a7050', '#5a4a3a', '#c0a080'], speed: 4, up: 60, life: 0.6, size: 4, add: false });
    G.shake = Math.max(G.shake || 0, 0.22);
    onHitGain(p, P, hits);
  }
}

function doDash(p, P, ang) {
  p.dash = { ang, speed: 17, left: P.range, hit: new Set(), P };
  p.invuln = Math.max(p.invuln, 0.15);
}

export function updateDash(p, dt) {
  const D = p.dash;
  const step = Math.min(D.left, D.speed * dt);
  const nx = p.x + Math.cos(D.ang) * step, ny = p.y + Math.sin(D.ang) * step;
  let stop = false;
  if (canStand(nx, ny, p.r)) { p.x = nx; p.y = ny; } else stop = true;
  D.left -= step;
  p.facing = D.ang;
  burst(p.x, p.y, 1, { color: '#e0d0a0', speed: 0.5, up: 10, life: 0.3, size: 3, add: false });
  for (const m of G.monsters.slice()) {
    if (m.dead || D.hit.has(m)) continue;
    if (dist(p.x, p.y, m.x, m.y) < (D.P.width || 1) + m.r) {
      D.hit.add(m);
      dealDamage(m, rollPacket(p, D.P));
      if (!m.dead && !m.boss) {
        // odrzut
        const kx = m.x + Math.cos(D.ang) * 0.8, ky = m.y + Math.sin(D.ang) * 0.8;
        if (canStand(kx, ky, m.r)) { m.x = kx; m.y = ky; }
      }
    }
  }
  if (D.left <= 0 || stop) {
    const P = D.P;
    p.dash = null;
    if (D.hit.size && P.gen) gainRes(p, P.gen);
    if (P.endNova) {
      aoeDamage(p.x, p.y, P.endNova, 'player', rollPacket(p, P));
      vfx({ vis: 'quakering', x: p.x, y: p.y, r: P.endNova, life: 0.4 });
      sfx('quake', p, { vol: 0.7 });
      G.shake = Math.max(G.shake || 0, 0.15);
    }
  }
}

function doBlink(p, P, aim) {
  const t = clampAim(p, aim, P.range);
  const dest = findFreeAlong(p.x, p.y, t.x, t.y, p.r);
  vfx({ vis: P.vis, x: p.x, y: p.y, x2: dest.x, y2: dest.y, r: 1, life: 0.35 });
  const col = P.vis === 'lightningblink' ? ['#ffff80', '#ffffff'] : P.vis === 'shadow' ? ['#6050c0', '#302060'] : ['#c080ff', '#ffffff'];
  burst(p.x, p.y, 14, { color: col, speed: 2, life: 0.4, size: 3 });
  p.x = dest.x;
  p.y = dest.y;
  p.moveTo = null;
  burst(p.x, p.y, 14, { color: col, speed: 2, life: 0.4, size: 3 });
  p.invuln = Math.max(p.invuln, 0.2);
  if (P.arriveNova) {
    aoeDamage(p.x, p.y, P.arriveNova, 'player', rollPacket(p, P));
    vfx({ vis: P.vis === 'lightningblink' ? 'shockburst' : 'arcaneburst', x: p.x, y: p.y, r: P.arriveNova, life: 0.4 });
  }
  if (P.buff) addBuff(p, P);
}

function addBuff(p, P) {
  p.buffs = p.buffs.filter((b) => b.id !== P.id);
  p.buffs.push({ id: P.id, name: P.name, icon: P.icon, color: P.color, t: P.duration, max: P.duration, mods: P.buff, chillAttackers: !!P.chillAttackers });
  p.recalc();
}

function doBuff(p, P) {
  addBuff(p, P);
  if (P.gen) gainRes(p, P.gen);
  const cols = { warcry: ['#ff9020', '#ffd060'], holy: ['#ffe890', '#ffffff'], blood: ['#ff2020', '#800000'], arcaneshield: ['#6080ff', '#c0d0ff'], icearmor: ['#a0e0ff', '#ffffff'] }[P.vis] || ['#fff'];
  burst(p.x, p.y, 30, { color: cols, speed: 2.5, up: 80, life: 0.7, size: 3.5 });
  vfx({ vis: 'buffring', x: p.x, y: p.y, r: 2, life: 0.5, color: cols[0] });
  if (P.fearRadius) {
    for (const m of G.monsters) {
      if (m.dead || dist(p.x, p.y, m.x, m.y) > P.fearRadius) continue;
      m.status.shock = { t: 5, amp: 0.2 };
      if (!m.boss) { m.status.stun = { t: 1.2 }; m.action = null; }
      m.aggro = true;
    }
  }
}

function doChain(p, P, aim, target) {
  let cur = target && !target.dead && dist(p.x, p.y, target.x, target.y) <= P.range + 1 ? target : null;
  if (!cur) {
    // najbliższy celowi kursora
    let bd = 3.5;
    for (const m of G.monsters) {
      if (m.dead || dist(p.x, p.y, m.x, m.y) > P.range) continue;
      const d = dist(aim.x, aim.y, m.x, m.y);
      if (d < bd) { bd = d; cur = m; }
    }
  }
  if (!cur) cur = nearestEnemy('player', p.x, p.y, P.range);
  const t0 = clampAim(p, aim, P.range);
  if (!cur) {
    vfx({ vis: 'zap', x: p.x, y: p.y, x2: t0.x, y2: t0.y, life: 0.18, color: '#ffffa0' });
    return;
  }
  const hit = new Set();
  let fx = p.x, fy = p.y;
  let jumps = 1 + Math.round(P.chain || 0);
  let mult = 1;
  while (cur && jumps-- > 0) {
    hit.add(cur);
    vfx({ vis: 'zap', x: fx, y: fy, x2: cur.x, y2: cur.y, life: 0.2, color: '#ffffa0' });
    burst(cur.x, cur.y, 6, { color: ['#ffff80', '#ffffff'], speed: 2.5, life: 0.3, size: 2.5 });
    dealDamage(cur, rollPacket(p, P, mult));
    mult *= 0.92;
    fx = cur.x; fy = cur.y;
    cur = nearestEnemy('player', fx, fy, P.chainRange || 5, hit);
  }
}

function doSpin(p, P) {
  p.spin = { t: 0, dur: P.duration, tk: 0, P };
}

export function updateSpin(p, dt) {
  const S = p.spin;
  S.t += dt;
  S.tk += dt;
  if (S.tk >= S.P.tick) {
    S.tk = 0;
    const hits = aoeDamage(p.x, p.y, S.P.radius, 'player', rollPacket(p, S.P));
    vfx({ vis: 'whirl', x: p.x, y: p.y, r: S.P.radius, life: 0.25, follow: p });
    sfx('heavyswing', p, { vol: 0.7, pitch: rand(1, 1.25) });
    if (hits) G.shake = Math.max(G.shake || 0, 0.04);
  }
  if (S.t >= S.dur) p.spin = null;
}

export { gainRes };
