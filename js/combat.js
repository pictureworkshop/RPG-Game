// Walka: obrażenia, stany, pociski, efekty naziemne, cząsteczki i liczby obrażeń
import { G } from './state.js';
import { ELEMS } from './stats.js';
import { ELEM_COLORS } from './data/statdefs.js';
import { clamp, rand, dist, fmt } from './util.js';
import { canStand } from './world.js';
import { sfx, hitSfx } from './audio.js';

export const hooks = { onMonsterDeath: null, onPlayerDeath: null, onPlayerHit: null };

export function enemiesOf(team) {
  if (team === 'player') return G.monsters;
  return G.player && !G.player.dead ? [G.player] : [];
}

// ---------- liczby i cząsteczki ----------
export function popup(x, y, text, color = '#fff', size = 15, opts = {}) {
  if (G.popups.length > 120) G.popups.shift();
  G.popups.push({ x, y, text, color, size, t: 0, life: opts.life || 0.9, ox: (Math.random() - 0.5) * 18, big: opts.big });
}

export function burst(x, y, n, o = {}) {
  for (let i = 0; i < n; i++) {
    if (G.particles.length > 1400) G.particles.shift();
    const a = Math.random() * Math.PI * 2;
    const sp = (o.speed || 2) * (0.4 + Math.random() * 0.8);
    G.particles.push({
      x, y, z: o.z ?? 20,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: (o.up ?? 40) * (0.5 + Math.random()),
      g: o.gravity ?? 120,
      life: (o.life || 0.6) * (0.6 + Math.random() * 0.8), t: 0,
      color: Array.isArray(o.color) ? o.color[Math.floor(Math.random() * o.color.length)] : o.color || '#fff',
      size: (o.size || 3) * (0.6 + Math.random() * 0.8),
      add: o.add !== false,
    });
  }
}

export function vfx(e) {
  e.type = 'vfx';
  e.t = 0;
  G.effects.push(e);
  return e;
}

export function heal(e, amt, show = false) {
  if (e.dead || amt <= 0) return;
  const before = e.hp;
  e.hp = Math.min(e.maxHp, e.hp + amt);
  if (show && e.hp - before >= 1) popup(e.x, e.y, '+' + Math.round(e.hp - before), '#6f6', 13);
}

// ---------- obrażenia ----------
export function dealDamage(t, pk) {
  if (!t || t.dead) return 0;
  const isPlayer = t.kind === 'player';
  if (isPlayer) {
    if (t.invuln > 0 || G.godMode) return 0;
    const S = t.stats;
    if (pk.isAttack) {
      const L = pk.level || 1;
      const ev = clamp(S.evasion / (S.evasion + 40 + 16 * L), 0, 0.75);
      if (Math.random() < ev) { popup(t.x, t.y, 'Unik', '#bbb', 13); sfx('evade', t); return 0; }
      if (S.block && Math.random() * 100 < S.block) {
        popup(t.x, t.y, 'Blok', '#dda', 13);
        sfx('block', t);
        burst(t.x, t.y, 5, { color: '#ffe8a0', speed: 2, life: 0.3 });
        return 0;
      }
    }
  }
  let total = 0, maxV = 0, maxEl = 'phys';
  const byEl = {};
  for (const e of ELEMS) {
    let v = pk.dmg[e];
    if (!v) continue;
    if (e === 'phys') {
      const armor = isPlayer ? t.stats.armor : t.armor || 0;
      if (armor > 0) v *= 1 - Math.min(0.85, armor / (armor + 5 * v));
    } else {
      let res = isPlayer ? t.stats.res[e] || 0 : (t.res && t.res[e]) || 0;
      if (!isPlayer && pk.ignoreRes) res -= pk.ignoreRes;
      v *= 1 - res / 100;
    }
    byEl[e] = v;
    total += v;
    if (v > maxV) { maxV = v; maxEl = e; }
  }
  if (t.status.shock) total *= 1 + t.status.shock.amp;
  if (isPlayer) total *= (1 - t.stats.dr / 100) * t.stats.dmgTakenMult;
  if (total > 0) {
    t.hp -= total;
    t.hitFlash = 0.12;
    if (isPlayer) {
      popup(t.x, t.y, fmt(total), '#ff4040', 15);
      t.combatT = 5;
      const frac = total / t.maxHp;
      sfx('hurt', t, { vol: clamp(0.5 + frac * 4, 0.5, 1.3) });
      G.hurtFlash = Math.min(1, (G.hurtFlash || 0) + 0.25 + frac * 3);
      if (frac > 0.08) G.shake = Math.max(G.shake || 0, Math.min(0.35, frac * 1.5));
      if (hooks.onPlayerHit) hooks.onPlayerHit(t, pk, total);
    } else {
      const col = pk.crit ? '#ffd84a' : ELEM_COLORS[maxEl];
      popup(t.x, t.y, fmt(total) + (pk.crit ? '!' : ''), col, pk.crit ? 21 : 15, { big: pk.crit });
      t.aggro = true;
      t.lastHitT = G.time;
      hitSfx(t, maxEl, pk.crit);
      if (pk.crit && pk.melee) G.hitStop = Math.max(G.hitStop || 0, 0.045);
    }
  }
  applyStatuses(t, pk, byEl);
  // efekty źródła
  const src = pk.src;
  if (src && src.kind === 'player' && !isPlayer && total > 0) {
    const M = src.stats.mods;
    let h = 0;
    if (M.lifeLeech) h += Math.min(total * M.lifeLeech / 100, src.maxHp * 0.08);
    if (M.lifeOnHit) h += M.lifeOnHit;
    if (h > 0) heal(src, h);
    src.combatT = 5;
  }
  if (isPlayer && src && !src.dead && src.kind === 'mon') {
    if (pk.melee && t.stats.thorns > 0) {
      src.hp -= t.stats.thorns;
      src.hitFlash = 0.1;
      popup(src.x, src.y, fmt(t.stats.thorns), '#c8a060', 12);
      if (src.hp <= 0) kill(src, t);
    }
    if (t.buffs.some((b) => b.chillAttackers) && !src.dead) src.status.chill = { t: 2, slow: 0.4 };
  }
  if (t.hp <= 0) kill(t, src);
  return total;
}

function applyStatuses(t, pk, byEl) {
  const bossF = t.boss ? 0.4 : 1;
  const st = t.status;
  const r = Math.random;
  if (pk.burn && (byEl.fire || 0) > 0 && r() < pk.burn) {
    const dps = (byEl.fire * 0.6 / 3) * (pk.dotMult || 1);
    if (!st.burn || st.burn.dps < dps) st.burn = { dps, t: 3, src: pk.src };
    else st.burn.t = 3;
  }
  if (pk.bleed && (byEl.phys || 0) > 0 && r() < pk.bleed) {
    const dps = (byEl.phys * 0.7 / 4) * (pk.dotMult || 1);
    if (!st.bleed || st.bleed.dps < dps) st.bleed = { dps, t: 4, src: pk.src };
    else st.bleed.t = 4;
  }
  if (pk.chill && r() < pk.chill) st.chill = { t: 2.2 * (t.boss ? 0.6 : 1), slow: 0.35 };
  if (pk.freeze && r() < pk.freeze * bossF) {
    st.freeze = { t: t.boss ? 0.5 : 1.3 };
    if (t.action) t.action = null;
  }
  if (pk.shock && r() < pk.shock) st.shock = { t: 3.5, amp: 0.2 };
  if (pk.stun && r() < pk.stun * bossF && t.kind === 'mon') {
    st.stun = { t: t.boss ? 0.3 : 0.7 };
    t.action = null;
  }
}

export function updateStatuses(e, dt) {
  const st = e.status;
  for (const k in st) {
    const s = st[k];
    s.t -= dt;
    if (k === 'burn' || k === 'bleed') {
      let d = s.dps * dt;
      if (e.kind === 'player') d *= (1 - e.stats.dr / 100);
      else if (k === 'burn' && e.res) d *= 1 - (e.res.fire || 0) / 100;
      e.hp -= d;
      s.acc = (s.acc || 0) + d;
      s.pt = (s.pt || 0) + dt;
      if (s.pt > 0.5) {
        if (s.acc >= 1) popup(e.x, e.y, fmt(s.acc), k === 'burn' ? '#ff9a40' : '#d03030', 11);
        s.pt = 0; s.acc = 0;
        if (k === 'burn') burst(e.x, e.y, 2, { color: ['#ff8020', '#ffc040'], speed: 0.6, up: 50, gravity: -20, life: 0.5, size: 3 });
        else burst(e.x, e.y, 2, { color: '#a01010', speed: 0.5, up: 10, life: 0.5, size: 2.5, add: false });
      }
      if (e.hp <= 0 && !e.dead) { kill(e, s.src); return; }
    }
    if (s.t <= 0) delete st[k];
  }
}

export function kill(t, src) {
  if (t.dead) return;
  t.dead = true;
  t.hp = 0;
  t.deathT = 0;
  if (t.kind === 'mon') {
    sfx(t.boss ? 'bossdeath' : 'mdeath', t, { pitch: rand(0.9, 1.1) / Math.sqrt(t.scale || 1) });
    // plama krwi na ziemi
    if (!G.decals) G.decals = [];
    if (G.decals.length > 90) G.decals.shift();
    G.decals.push({ x: t.x, y: t.y, r: 0.55 * (t.scale || 1) * rand(0.8, 1.3), t: 0, rot: Math.random() * 6.28, col: bloodColor(t), n: 3 + Math.floor(Math.random() * 4), seed: Math.random() });
    hooks.onMonsterDeath && hooks.onMonsterDeath(t, src);
  } else {
    sfx('pdeath');
    hooks.onPlayerDeath && hooks.onPlayerDeath(t);
  }
}

export function aoeDamage(x, y, r, team, pk, exclude) {
  let n = 0;
  for (const e of enemiesOf(team).slice()) {
    if (e.dead || e === exclude) continue;
    if (dist(x, y, e.x, e.y) <= r + e.r) {
      dealDamage(e, pk);
      n++;
    }
  }
  return n;
}

export function nearestEnemy(team, x, y, maxD, exclude) {
  let best = null, bd = maxD;
  for (const e of enemiesOf(team)) {
    if (e.dead || (exclude && exclude.has(e))) continue;
    const d = dist(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

// ---------- pociski ----------
export function spawnProjectile(o) {
  const p = {
    x: o.x, y: o.y, ang: o.ang, speed: o.speed || 10, range: o.range || 10, traveled: 0,
    team: o.team, pk: o.pk, r: o.radius || 0.3, pierce: o.pierce || 0, chain: o.chain || 0,
    explode: o.explode || 0, homing: o.homing || 0, returns: !!o.returns, erratic: !!o.erratic,
    vis: o.vis || 'arrow', color: o.color, owner: o.owner, hit: new Set(), dead: false, t: 0,
    returning: false, groundFire: o.groundFire || 0, z: o.z ?? 18,
  };
  G.projectiles.push(p);
  return p;
}

export function updateProjectiles(dt) {
  for (const p of G.projectiles) {
    if (p.dead) continue;
    p.t += dt;
    if (p.erratic) p.ang += (Math.random() - 0.5) * 10 * dt + Math.sin(p.t * 9 + p.x) * 2.5 * dt;
    if (p.homing && !p.returning) {
      const tg = nearestEnemy(p.team, p.x, p.y, 7, p.hit);
      if (tg) {
        const want = Math.atan2(tg.y - p.y, tg.x - p.x);
        let d = want - p.ang;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        p.ang += clamp(d, -p.homing * dt, p.homing * dt);
      }
    }
    if (p.returning && p.owner) {
      p.ang = Math.atan2(p.owner.y - p.y, p.owner.x - p.x);
      if (dist(p.x, p.y, p.owner.x, p.owner.y) < 0.6) { p.dead = true; continue; }
    }
    const step = p.speed * dt;
    p.x += Math.cos(p.ang) * step;
    p.y += Math.sin(p.ang) * step;
    p.traveled += step;
    if (p.traveled > p.range) {
      if (p.returns && !p.returning) { p.returning = true; p.hit.clear(); }
      else if (!p.returning) { endProjectile(p); continue; }
      if (p.traveled > p.range * 3) { p.dead = true; continue; }
    }
    if (!p.returning && !canStand(p.x, p.y, 0.05)) {
      if (p.returns) { p.returning = true; p.hit.clear(); }
      else { endProjectile(p); continue; }
    }
    // trafienia
    for (const e of enemiesOf(p.team)) {
      if (e.dead || p.hit.has(e)) continue;
      if (dist(p.x, p.y, e.x, e.y) > p.r + e.r) continue;
      p.hit.add(e);
      if (p.explode) {
        explodeAt(p);
        p.dead = true;
        break;
      }
      dealDamage(e, p.pk);
      hitSpark(p, e);
      if (p.chain > 0) {
        const nx = nearestEnemy(p.team, p.x, p.y, 6, p.hit);
        if (nx) {
          p.chain--;
          p.ang = Math.atan2(nx.y - p.y, nx.x - p.x);
          p.traveled = Math.max(0, p.range - 7);
          vfx({ vis: 'zap', x: e.x, y: e.y, x2: nx.x, y2: nx.y, life: 0.15, color: '#ffffa0' });
          continue;
        }
      }
      if (p.returns) continue;
      if (p.pierce > 0) { p.pierce--; continue; }
      p.dead = true;
      break;
    }
  }
  G.projectiles = G.projectiles.filter((p) => !p.dead);
}

function hitSpark(p, e) {
  const col = { fireball: ['#ff8020', '#ffd040'], ice: ['#a0e0ff', '#fff'], spark: ['#ffff80', '#fff'], arcane: ['#c080ff', '#fff'], shadowbolt: ['#a040ff', '#401060'], poison: ['#80ff40', '#305010'] }[p.vis] || ['#fff', '#ddd'];
  burst(e.x, e.y, 6, { color: col, speed: 2.5, life: 0.35, size: 2.5 });
}

function endProjectile(p) {
  if (p.explode) explodeAt(p);
  p.dead = true;
}

export function explodeAt(p) {
  aoeDamage(p.x, p.y, p.explode, p.team, p.pk);
  const vis = p.vis === 'fireball' ? 'explosion' : p.vis === 'frostarrow' || p.vis === 'ice' ? 'iceburst' : p.vis === 'stormarrow' ? 'shockburst' : 'explosion';
  vfx({ vis, x: p.x, y: p.y, r: p.explode, life: 0.4 });
  sfx(vis === 'explosion' ? 'explosion' : vis === 'iceburst' ? 'shatter' : 'zap', p, { vol: p.team === 'enemy' ? 0.6 : 1 });
  flash(p.x, p.y, p.explode * 1.6, vis === 'explosion' ? '#ff9030' : vis === 'iceburst' ? '#80c8ff' : '#ffff90');
  if (vis === 'explosion') burst(p.x, p.y, 18, { color: ['#ff6010', '#ffb030', '#ffe080'], speed: 3.5, life: 0.5, size: 4 });
  else if (vis === 'iceburst') burst(p.x, p.y, 16, { color: ['#a0e0ff', '#ffffff', '#60b0ff'], speed: 3, life: 0.5, size: 3 });
  else burst(p.x, p.y, 16, { color: ['#ffff80', '#ffffff'], speed: 3.5, life: 0.35, size: 2.5 });
  if (p.groundFire) spawnZone({ x: p.x, y: p.y, r: p.explode * 0.8, dur: p.groundFire, tick: 0.4, team: p.team, pk: { ...p.pk, dmg: scaleDmg(p.pk.dmg, 0.12), crit: false, burn: 0, isAttack: false }, vis: 'fireground' });
}

export function scaleDmg(d, m) {
  const o = {};
  for (const k in d) o[k] = d[k] * m;
  return o;
}

// ---------- efekty naziemne ----------
export function spawnDelayed(o) {
  // telegraf i uderzenie po czasie
  if (o.tele && o.team === 'enemy') sfx('warn', o);
  G.effects.push({ type: 'delayed', t: 0, ...o });
}
export function spawnZone(o) {
  G.effects.push({ type: 'zone', t: 0, tk: 0, ...o });
}

export function updateEffects(dt) {
  for (const e of G.effects) {
    e.t += dt;
    if (e.type === 'delayed') {
      if (e.t >= e.delay && !e.done) {
        e.done = true;
        aoeDamage(e.x, e.y, e.r, e.team, e.pk);
        if (e.onHit) e.onHit(e);
        impactVfx(e);
      }
    } else if (e.type === 'zone') {
      e.tk += dt;
      if (e.tk >= e.tick && e.t > (e.delay || 0)) {
        e.tk = 0;
        aoeDamage(e.x, e.y, e.r, e.team, e.pk);
        if (e.vis === 'arrowrain') burst(e.x + rand(-e.r, e.r) * 0.6, e.y + rand(-e.r, e.r) * 0.6, 3, { color: '#d8d0b0', speed: 1, up: 20, life: 0.3, size: 2, add: false });
      }
      if (e.follow && !e.follow.dead) { e.x = e.follow.x; e.y = e.follow.y; }
    }
  }
  G.effects = G.effects.filter((e) => {
    if (e.type === 'delayed') return !e.done || e.t < e.delay + 0.05;
    if (e.type === 'zone') return e.t < e.dur + (e.delay || 0);
    return e.t < e.life;
  });
}

function impactVfx(e) {
  const v = e.vis;
  if (v === 'meteor' || v === 'enemyfire') flash(e.x, e.y, e.r * 2, '#ff8030');
  else if (v === 'enemyice') flash(e.x, e.y, e.r * 1.8, '#80c8ff');
  const enemy = e.team === 'enemy';
  if (v === 'meteor') sfx('bigboom', e);
  else if (v === 'enemyslam' || v === 'slam') sfx('quake', e, { vol: enemy ? 0.8 : 1 });
  else if (v === 'enemyice') sfx('shatter', e);
  else if (v === 'star') sfx('hit_arcane', e);
  else sfx('explosion', e, { vol: enemy ? 0.8 : 1 });
  if (v === 'meteor') {
    vfx({ vis: 'explosion', x: e.x, y: e.y, r: e.r, life: 0.5 });
    burst(e.x, e.y, 40, { color: ['#ff4000', '#ff9020', '#ffe070', '#601000'], speed: 5, up: 90, life: 0.8, size: 5 });
    G.shake = Math.max(G.shake || 0, 0.25);
  } else if (v === 'star') {
    vfx({ vis: 'starburst', x: e.x, y: e.y, r: e.r, life: 0.4 });
    burst(e.x, e.y, 14, { color: ['#e0c0ff', '#ffffff', '#a070ff'], speed: 3, up: 60, life: 0.5, size: 3 });
  } else if (v === 'enemyslam' || v === 'slam') {
    vfx({ vis: 'quakering', x: e.x, y: e.y, r: e.r, life: 0.45 });
    burst(e.x, e.y, 20, { color: ['#8a7050', '#5a4a3a', '#c0a080'], speed: 4, up: 60, life: 0.6, size: 4, add: false });
    G.shake = Math.max(G.shake || 0, 0.2);
  } else if (v === 'enemyfire') {
    vfx({ vis: 'explosion', x: e.x, y: e.y, r: e.r, life: 0.45 });
    burst(e.x, e.y, 24, { color: ['#ff4000', '#ff9020', '#ffe070'], speed: 4, up: 70, life: 0.6, size: 4 });
  } else if (v === 'enemyice') {
    vfx({ vis: 'iceburst', x: e.x, y: e.y, r: e.r, life: 0.45 });
    burst(e.x, e.y, 20, { color: ['#a0e0ff', '#ffffff'], speed: 4, up: 60, life: 0.6, size: 3 });
  } else {
    vfx({ vis: 'explosion', x: e.x, y: e.y, r: e.r, life: 0.4 });
  }
}

function bloodColor(m) {
  const sh = m.def && m.def.shape;
  if (sh === 'blob') return shadeBlood(m.color);
  return { wraith: '#2a3550', golem: '#3c362e', spider: '#2c4012', scorpion: '#3a4010' }[sh] || '#560808';
}
function shadeBlood(c) {
  const n = parseInt(c.slice(1), 16);
  const f = (v) => Math.round(v * 0.55).toString(16).padStart(2, '0');
  return '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255);
}

// błysk światła (rysowany addytywnie w render.js)
export function flash(x, y, r, color, life = 0.35) {
  if (!G.lights) G.lights = [];
  if (G.lights.length > 40) G.lights.shift();
  G.lights.push({ x, y, r, color, t: 0, life });
}

// ---------- cząsteczki i liczby ----------
export function updateParticles(dt) {
  for (const p of G.particles) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vz -= p.g * dt;
    if (p.z < 0) { p.z = 0; p.vz *= -0.3; p.vx *= 0.6; p.vy *= 0.6; }
  }
  G.particles = G.particles.filter((p) => p.t < p.life);
  if (G.lights) {
    for (const l of G.lights) l.t += dt;
    G.lights = G.lights.filter((l) => l.t < l.life);
  }
  if (G.decals) {
    for (const d of G.decals) d.t += dt;
    G.decals = G.decals.filter((d) => d.t < 25);
  }
  for (const p of G.popups) p.t += dt;
  G.popups = G.popups.filter((p) => p.t < p.life);
}
