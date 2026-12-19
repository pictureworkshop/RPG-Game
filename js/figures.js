// Rysowanie postaci, potworów, dekoracji i budowli (proceduralna grafika 2.5D)
import { G } from './state.js';
import { w2s, HW, HH, RX, RY } from './iso.js';
import { shade, rgba, mix } from './util.js';
import { drawRig, legacyLook, gearLook, attackType } from './rig.js';

const TAU = Math.PI * 2;

export function shadow(ctx, x, y, rx, ry = rx * 0.5, a = 0.35) {
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

// kierunek świata -> kierunek ekranowy
export function screenFacing(ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return { x: (c - s), y: (c + s) * 0.5 };
}

// ---------- humanoid ----------
// o: { skin, armor, trim, cape, hair, weapon, shield, robe, hat, beard, ears, tusks, longHair, skeleton, hunched, bulk, wrapped, horns, offhand }
export function drawHumanoid(ctx, x, y, sc, facing, walk, atk, o) {
  const f = screenFacing(facing);
  const flip = f.x < 0 ? -1 : 1;
  const back = f.y < -0.05; // odwrócony plecami
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc * flip, sc);
  const bulk = o.bulk || 1;
  const ph = Math.sin(walk * 10);
  const bob = Math.abs(Math.cos(walk * 10)) * 1.5;
  const hunch = o.hunched ? 4 : 0;
  shadow(ctx, 0, 0, 11 * bulk, 5 * bulk);
  const skin = o.skin, armor = o.armor;
  const legC = o.skeleton ? o.skin : shade(armor, -0.35);
  // nogi
  ctx.strokeStyle = legC;
  ctx.lineCap = 'round';
  ctx.lineWidth = o.skeleton ? 2.5 : 4.5 * bulk;
  ctx.beginPath();
  ctx.moveTo(-3 * bulk, -16);
  ctx.lineTo(-3 * bulk + ph * 5, -1);
  ctx.moveTo(3 * bulk, -16);
  ctx.lineTo(3 * bulk - ph * 5, -1);
  ctx.stroke();
  const ty = -bob + hunch * 0.3;
  // peleryna z tyłu (gdy patrzy w dół)
  if (o.cape && !back) {
    ctx.fillStyle = shade(o.cape, -0.2);
    ctx.beginPath();
    ctx.moveTo(-7 * bulk, -34 + ty);
    ctx.lineTo(7 * bulk, -34 + ty);
    ctx.lineTo(9 * bulk - ph * 1.5, -8 + ty);
    ctx.lineTo(-9 * bulk - ph * 1.5, -8 + ty);
    ctx.fill();
  }
  // broń w tle (plecy)
  const swing = atk >= 0 ? atk : -1;
  if (back) drawWeapon(ctx, o, swing, ty, bulk, true);
  // tułów
  ctx.fillStyle = armor;
  if (o.robe) {
    ctx.beginPath();
    ctx.moveTo(-7 * bulk, -35 + ty + hunch);
    ctx.lineTo(7 * bulk, -35 + ty + hunch);
    ctx.lineTo(10 * bulk, -2);
    ctx.lineTo(-10 * bulk, -2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = o.trim || shade(armor, 0.3);
    ctx.fillRect(-10 * bulk, -5, 20 * bulk, 2.5);
    ctx.fillRect(-1.2, -34 + ty + hunch, 2.4, 30);
  } else if (o.skeleton) {
    ctx.strokeStyle = skin;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -35 + ty);
    ctx.lineTo(0, -16 + ty);
    for (let i = 0; i < 4; i++) {
      ctx.moveTo(-5, -32 + i * 4 + ty);
      ctx.lineTo(5, -32 + i * 4 + ty);
    }
    ctx.stroke();
  } else {
    roundRect(ctx, -7.5 * bulk, -36 + ty + hunch, 15 * bulk, 22, 4 * bulk);
    ctx.fill();
    if (o.wrapped) {
      ctx.strokeStyle = 'rgba(80,60,30,0.5)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(-7 * bulk, -33 + i * 4 + ty);
        ctx.lineTo(7 * bulk, -31 + i * 4 + ty);
        ctx.stroke();
      }
    }
    ctx.fillStyle = o.trim || shade(armor, 0.25);
    ctx.fillRect(-7.5 * bulk, -18 + ty, 15 * bulk, 3);
    if (o.shoulders !== false && !o.wrapped) {
      ctx.fillStyle = shade(armor, 0.15);
      ctx.beginPath();
      ctx.ellipse(-7 * bulk, -33 + ty + hunch, 3.5 * bulk, 3, 0, 0, TAU);
      ctx.ellipse(7 * bulk, -33 + ty + hunch, 3.5 * bulk, 3, 0, 0, TAU);
      ctx.fill();
    }
  }
  // tarcza / fokus (lewa ręka, z przodu gdy patrzy w dół)
  if (o.shield && !back) {
    ctx.fillStyle = o.trim || '#888';
    ctx.beginPath();
    ctx.ellipse(-9 * bulk, -22 + ty, 6, 8.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = o.cape || '#933';
    ctx.beginPath();
    ctx.ellipse(-9 * bulk, -22 + ty, 4.3, 6.8, 0, 0, TAU);
    ctx.fill();
  }
  if (o.offhand === 'focus') {
    ctx.fillStyle = 'rgba(150,200,255,0.9)';
    ctx.beginPath();
    ctx.arc(-9 * bulk, -22 + ty + Math.sin(walk * 3) * 1.5, 3.2, 0, TAU);
    ctx.fill();
  }
  // głowa
  const hy = -41 + ty + hunch * 1.2;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, hy, 6 * Math.min(1.2, bulk), 0, TAU);
  ctx.fill();
  if (o.ears) {
    ctx.beginPath();
    ctx.moveTo(4, hy - 1);
    ctx.lineTo(10, hy - 5);
    ctx.lineTo(5, hy + 2);
    ctx.moveTo(-4, hy - 1);
    ctx.lineTo(-10, hy - 5);
    ctx.lineTo(-5, hy + 2);
    ctx.fill();
  }
  if (o.hair && !o.hat) {
    ctx.fillStyle = o.hair;
    ctx.beginPath();
    ctx.arc(0, hy - 1.5, 6.2 * Math.min(1.2, bulk), Math.PI * (back ? 0 : 1.05), Math.PI * (back ? 2 : 1.95));
    ctx.fill();
    if (o.longHair) {
      ctx.fillRect(-6, hy - 2, 3, 12);
      ctx.fillRect(3, hy - 2, 3, 12);
    }
  }
  if (o.horns) {
    ctx.fillStyle = '#2a1a10';
    ctx.beginPath();
    ctx.moveTo(-4, hy - 4); ctx.lineTo(-8, hy - 12); ctx.lineTo(-2, hy - 5);
    ctx.moveTo(4, hy - 4); ctx.lineTo(8, hy - 12); ctx.lineTo(2, hy - 5);
    ctx.fill();
  }
  if (o.helm) {
    ctx.fillStyle = o.helm;
    ctx.beginPath();
    ctx.arc(0, hy - 1, 6.6, Math.PI, TAU);
    ctx.fill();
    ctx.fillRect(-1, hy - 2, 2, 6);
  }
  if (o.hat) {
    ctx.fillStyle = o.armor;
    ctx.beginPath();
    ctx.ellipse(0, hy - 4, 10, 3, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-6, hy - 5);
    ctx.lineTo(3, hy - 22);
    ctx.lineTo(6, hy - 5);
    ctx.fill();
    ctx.fillStyle = o.trim;
    ctx.fillRect(-6, hy - 7, 12, 2);
  }
  if (o.hood) {
    ctx.fillStyle = o.armor;
    ctx.beginPath();
    ctx.arc(0, hy - 1, 7.5, Math.PI * 0.9, Math.PI * 2.1);
    ctx.lineTo(7, hy + 4);
    ctx.lineTo(-7, hy + 4);
    ctx.fill();
  }
  if (!back) {
    // oczy
    ctx.fillStyle = o.eyes || (o.skeleton ? '#ff3030' : '#1a1010');
    ctx.fillRect(1.5, hy - 1.5, 1.8, 1.8);
    ctx.fillRect(-3.3, hy - 1.5, 1.8, 1.8);
    if (o.beard) {
      ctx.fillStyle = o.hair || '#ccc';
      ctx.beginPath();
      ctx.moveTo(-4.5, hy + 2);
      ctx.lineTo(4.5, hy + 2);
      ctx.lineTo(0, hy + 11);
      ctx.fill();
    }
    if (o.tusks) {
      ctx.fillStyle = '#f0e8d0';
      ctx.fillRect(-3.5, hy + 2, 1.5, 3);
      ctx.fillRect(2, hy + 2, 1.5, 3);
    }
  }
  if (!back) drawWeapon(ctx, o, swing, ty, bulk, false);
  ctx.restore();
}

function drawWeapon(ctx, o, swing, ty, bulk, behind) {
  const w = o.weapon;
  // ramię z bronią: kąt zamachu
  let a = -0.4;
  if (swing >= 0) a = -2.2 + swing * 3.2;
  const sx = 7 * bulk, sy = -31 + ty;
  const len = 11 * bulk;
  const hx = sx + Math.cos(a + Math.PI / 2) * len * 0.2 + Math.sin(-a) * 2, hy2 = sy + len * Math.cos(a * 0.5) * 0.9;
  ctx.strokeStyle = o.skeleton ? o.skin : o.skin;
  ctx.lineWidth = 3.5 * Math.min(1.3, bulk);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(hx, hy2);
  ctx.stroke();
  // lewa ręka
  ctx.beginPath();
  ctx.moveTo(-sx, sy);
  ctx.lineTo(-sx - 1, sy + 12);
  ctx.stroke();
  if (!w) return;
  ctx.save();
  ctx.translate(hx, hy2);
  if (w === 'bow') {
    const draw = swing >= 0 ? Math.sin(swing * Math.PI) : 0;
    ctx.rotate(-0.1);
    ctx.strokeStyle = '#6a4a2a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(-4, -4, 13, -1.2, 1.2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(230,230,210,0.8)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-4 + Math.cos(-1.2) * 13, -4 + Math.sin(-1.2) * 13);
    ctx.lineTo(-4 - draw * 6, -4);
    ctx.lineTo(-4 + Math.cos(1.2) * 13, -4 + Math.sin(1.2) * 13);
    ctx.stroke();
  } else {
    ctx.rotate(a * 0.9 + 0.3);
    if (w === 'sword') {
      ctx.fillStyle = '#d8dce4';
      ctx.fillRect(-1.3, -22, 2.6, 20);
      ctx.fillStyle = '#c9a94a';
      ctx.fillRect(-4, -3, 8, 2);
      ctx.fillStyle = '#5a3a20';
      ctx.fillRect(-1, -1, 2, 5);
    } else if (w === 'axe' || w === 'axe2h') {
      const L = w === 'axe2h' ? 30 : 18;
      ctx.fillStyle = '#5a3a20';
      ctx.fillRect(-1.3, -L, 2.6, L + 5);
      ctx.fillStyle = '#b8bcc4';
      ctx.beginPath();
      ctx.moveTo(1, -L + 1);
      ctx.quadraticCurveTo(w === 'axe2h' ? 13 : 9, -L + 7, 1, -L + (w === 'axe2h' ? 14 : 10));
      ctx.fill();
      if (w === 'axe2h') {
        ctx.beginPath();
        ctx.moveTo(-1, -L + 1);
        ctx.quadraticCurveTo(-11, -L + 7, -1, -L + 13);
        ctx.fill();
      }
    } else if (w === 'mace' || w === 'mace2h') {
      const L = w === 'mace2h' ? 28 : 16;
      ctx.fillStyle = '#5a3a20';
      ctx.fillRect(-1.3, -L, 2.6, L + 4);
      ctx.fillStyle = '#8a8e96';
      ctx.beginPath();
      ctx.arc(0, -L, w === 'mace2h' ? 6 : 4.5, 0, TAU);
      ctx.fill();
    } else if (w === 'staff') {
      ctx.fillStyle = '#5a3a20';
      ctx.fillRect(-1.2, -34, 2.4, 44);
      const g = ctx.createRadialGradient(0, -36, 0, 0, -36, 7);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.4, o.orb || '#ff9030');
      g.addColorStop(1, 'rgba(255,120,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -36, 7, 0, TAU);
      ctx.fill();
    } else if (w === 'wand') {
      ctx.fillStyle = '#3a2a3a';
      ctx.fillRect(-1, -14, 2, 16);
      const g = ctx.createRadialGradient(0, -15, 0, 0, -15, 5);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.5, o.orb || '#80c0ff');
      g.addColorStop(1, 'rgba(100,150,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -15, 5, 0, TAU);
      ctx.fill();
    } else if (w === 'claw') {
      ctx.strokeStyle = '#ddd';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = -1; i <= 1; i++) { ctx.moveTo(i * 2, 0); ctx.lineTo(i * 3, -7); }
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------- potwory ----------
export function drawMonster(ctx, m, sx, sy) {
  const D = m.def;
  const sc = m.scale;
  const walk = m.moving ? m.animT : 0;
  const atk = m.action && !m.action.kind ? Math.min(1, m.action.t / (m.action.wind || 0.4)) : -1;
  const col = m.color;
  // aura elity
  if (m.rarity !== 'normal') {
    const ac = m.rarity === 'boss' ? '#ff5020' : m.rarity === 'rare' ? '#ffcc30' : '#5080ff';
    ctx.strokeStyle = rgba(ac, 0.55 + Math.sin(G.time * 5) * 0.2);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 16 * sc, 8 * sc, 0, 0, TAU);
    ctx.stroke();
  }
  if (m.glow) {
    const g = ctx.createRadialGradient(sx, sy - 20 * sc, 0, sx, sy - 20 * sc, 40 * sc);
    g.addColorStop(0, rgba(m.glow, 0.35));
    g.addColorStop(1, rgba(m.glow, 0));
    ctx.fillStyle = g;
    ctx.fillRect(sx - 40 * sc, sy - 60 * sc, 80 * sc, 80 * sc);
  }
  let alpha = 1;
  if (m.dead) alpha = Math.max(0, 1 - m.deathT / 1.4);
  ctx.save();
  ctx.globalAlpha = alpha;
  const rigged = D.shape === 'humanoid' || D.shape === 'brute' || D.shape === 'imp';
  if (m.dead && !rigged) {
    // przewrócony
    ctx.translate(sx, sy);
    ctx.scale(1, 0.55);
    ctx.translate(-sx, -sy + 8 * sc);
  }
  if (m.hitFlash > 0 && !m.dead) ctx.filter = 'brightness(2.4)';
  else if (m.status.freeze) ctx.filter = 'saturate(0.3) brightness(1.4) hue-rotate(160deg)';
  switch (D.shape) {
    case 'humanoid':
    case 'brute':
    case 'imp':
      if (!m._look) m._look = legacyLook(monLook(m));
      drawRig(ctx, sx, sy, sc, m.facing, monsterAnim(m), m._look);
      break;
    case 'beast': drawBeast(ctx, sx, sy, sc, m.facing, walk, col, D, atk); break;
    case 'spider': drawSpider(ctx, sx, sy, sc, m.facing, walk, col, D); break;
    case 'blob': drawBlob(ctx, sx, sy, sc, m.animT, col); break;
    case 'wraith': drawWraith(ctx, sx, sy, sc, m.animT, col, m.facing); break;
    case 'golem': drawGolem(ctx, sx, sy, sc, m.facing, walk, col, m.glow, atk); break;
  }
  ctx.filter = 'none';
  ctx.restore();
  // stany
  if (!m.dead) {
    if (m.status.chill || m.status.freeze) {
      ctx.fillStyle = 'rgba(140,200,255,0.25)';
      ctx.beginPath();
      ctx.ellipse(sx, sy - 18 * sc, 14 * sc, 22 * sc, 0, 0, TAU);
      ctx.fill();
    }
    if (m.status.shock && Math.random() < 0.3) {
      ctx.strokeStyle = '#ffff90';
      ctx.lineWidth = 1;
      ctx.beginPath();
      let px = sx + (Math.random() - 0.5) * 20 * sc, py = sy - Math.random() * 40 * sc;
      ctx.moveTo(px, py);
      for (let i = 0; i < 3; i++) { px += (Math.random() - 0.5) * 10; py += (Math.random() - 0.5) * 10; ctx.lineTo(px, py); }
      ctx.stroke();
    }
    if (m.status.stun) {
      ctx.fillStyle = '#ffe060';
      for (let i = 0; i < 3; i++) {
        const a = G.time * 5 + (i * TAU) / 3;
        ctx.fillRect(sx + Math.cos(a) * 9 - 1.5, sy - 52 * sc + Math.sin(a) * 3 - 1.5, 3, 3);
      }
    }
  }
}

// stan animacji potwora humanoidalnego
function monsterAnim(m) {
  const hit = m.hitFlash > 0 ? Math.min(1, m.hitFlash * 8) : 0;
  if (m.dead) return { state: 'dead', t: m.deathT };
  if (m.status.freeze) return { state: 'idle', t: 0 };
  if (m.status.stun) return { state: 'stun', t: m.animT, hit };
  const A = m.action;
  if (A && A.kind === 'charge') return { state: 'dash', phase: m.animT * 13, hit };
  if (A && A.total) {
    const w = m.def.weapon;
    const type = m.def.robe || m.proj ? (w === 'bow' ? 'bow' : 'cast') : m.def.shape === 'brute' || m.boss ? 'overhead' : 'slash';
    return { state: 'attack', u: Math.min(1, A.t / A.total), h: (A.wind || 0.4) / A.total, type, hit };
  }
  if (m.moving) return { state: 'walk', phase: m.animT * 9 * (m.speed > 3 ? 1.2 : 1), run: m.speed > 3, hit };
  return { state: 'idle', t: m.animT + m.x * 1.7, hit };
}

function monLook(m) {
  const D = m.def;
  const c = m.color;
  const o = { skin: c, armor: shade(c, -0.3), trim: shade(c, 0.2), weapon: D.weapon, bulk: 1 };
  if (D.shape === 'brute') { o.bulk = 1.45; o.weapon = 'mace'; o.skin = c; o.armor = shade(c, -0.25); o.shoulders = false; }
  if (D.shape === 'imp') { o.horns = true; o.weapon = 'claw'; o.armor = shade(c, -0.2); o.eyes = '#ffe040'; }
  if (D.skeleton) { o.skeleton = true; o.skin = c; o.armor = shade(c, -0.4); }
  if (D.robe) { o.robe = true; o.hood = true; o.armor = c; o.skin = '#b09080'; o.trim = shade(c, 0.4); o.weapon = 'wand'; o.orb = m.el === 'cold' || m.proj?.el === 'cold' ? '#80d0ff' : m.proj?.el === 'fire' ? '#ff8030' : '#c060ff'; o.eyes = '#ff4040'; }
  if (D.hunched) { o.hunched = true; o.weapon = 'claw'; o.armor = shade(c, -0.25); }
  if (D.wrapped) { o.wrapped = true; o.armor = c; o.skin = c; o.eyes = '#40ffa0'; o.weapon = null; }
  if (m.type === 'bandit' || m.type === 'bandit_archer' || m.type === 'nomad') { o.skin = '#d8a888'; o.armor = c; o.hood = true; }
  if (m.boss) o.bulk = (o.bulk || 1) * 1.1;
  return o;
}

function drawBeast(ctx, x, y, sc, facing, walk, col, D, atk) {
  const f = screenFacing(facing);
  const flip = f.x < 0 ? -1 : 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc * flip, sc);
  shadow(ctx, 0, 0, 16, 6);
  const ph = Math.sin(walk * 12);
  const lunge = atk >= 0 ? Math.sin(atk * Math.PI) * 5 : 0;
  ctx.strokeStyle = shade(col, -0.35);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [lx, p] of [[-9, ph], [-5, -ph], [6, -ph], [10, ph]]) {
    ctx.moveTo(lx, -10);
    ctx.lineTo(lx + p * 4, -1);
  }
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.ellipse(lunge * 0.4, -14, 15, 7, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = shade(col, 0.15);
  ctx.beginPath();
  ctx.ellipse(13 + lunge, -18, 6.5, 5.5, 0.2, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(17 + lunge, -18);
  ctx.lineTo(23 + lunge, -15);
  ctx.lineTo(16 + lunge, -13);
  ctx.fill();
  // uszy
  ctx.fillStyle = shade(col, -0.2);
  ctx.beginPath();
  ctx.moveTo(10 + lunge, -22);
  ctx.lineTo(12 + lunge, -28);
  ctx.lineTo(14 + lunge, -22);
  ctx.fill();
  // ogon
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-14, -15);
  ctx.quadraticCurveTo(-21, -18 + ph * 2, -24, -12);
  ctx.stroke();
  ctx.fillStyle = '#ff4020';
  ctx.fillRect(15 + lunge, -20, 2, 2);
  if (D.tusks) {
    ctx.fillStyle = '#f0e8d0';
    ctx.fillRect(18 + lunge, -15, 4, 1.5);
  }
  ctx.restore();
}

function drawSpider(ctx, x, y, sc, facing, walk, col, D) {
  const f = screenFacing(facing);
  const flip = f.x < 0 ? -1 : 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc * flip, sc);
  shadow(ctx, 0, 0, 16, 7);
  const ph = walk * 16;
  ctx.strokeStyle = shade(col, -0.3);
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) {
      const o = Math.sin(ph + i * 1.3 + (side > 0 ? 0 : Math.PI)) * 3;
      const bx = -4 + i * 3;
      ctx.beginPath();
      ctx.moveTo(bx, -9);
      ctx.lineTo(bx + side * 2 + o, -16 + Math.abs(o));
      ctx.lineTo(bx + (i - 1.5) * 6 + o, -1 + side * 2);
      ctx.stroke();
    }
  }
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.ellipse(-7, -11, 9, 7, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = shade(col, 0.15);
  ctx.beginPath();
  ctx.ellipse(5, -10, 6, 5, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ff3030';
  ctx.fillRect(8, -12, 1.8, 1.8);
  ctx.fillRect(10, -11, 1.8, 1.8);
  if (D.sting) {
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, -12);
    ctx.quadraticCurveTo(-22, -26, -10, -30);
    ctx.stroke();
    ctx.fillStyle = '#3a2a10';
    ctx.beginPath();
    ctx.arc(-9, -30, 2.5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawBlob(ctx, x, y, sc, t, col) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  shadow(ctx, 0, 0, 13, 5);
  const w = 1 + Math.sin(t * 5) * 0.08;
  ctx.fillStyle = rgba(col, 0.85);
  ctx.beginPath();
  ctx.ellipse(0, -9 * w, 12 / w, 10 * w, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.ellipse(-4, -14 * w, 3.5, 2.5, -0.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#101010';
  ctx.fillRect(-4, -11 * w, 2.5, 2.5);
  ctx.fillRect(2, -11 * w, 2.5, 2.5);
  ctx.restore();
}

function drawWraith(ctx, x, y, sc, t, col, facing) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  shadow(ctx, 0, 0, 10, 4, 0.25);
  const fl = Math.sin(t * 3) * 3;
  ctx.globalAlpha *= 0.85;
  const g = ctx.createLinearGradient(0, -48, 0, -4);
  g.addColorStop(0, col);
  g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -50 + fl);
  ctx.quadraticCurveTo(12, -46 + fl, 11, -24 + fl);
  for (let i = 0; i < 5; i++) ctx.lineTo(11 - i * 5.5, -8 + fl + (i % 2) * 5 + Math.sin(t * 6 + i) * 2);
  ctx.quadraticCurveTo(-12, -46 + fl, 0, -50 + fl);
  ctx.fill();
  ctx.fillStyle = '#101018';
  ctx.beginPath();
  ctx.ellipse(0, -40 + fl, 5, 5.5, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 1;
  ctx.fillStyle = col === '#ff7020' ? '#ffff80' : '#a0e0ff';
  ctx.fillRect(-3, -41 + fl, 2, 2);
  ctx.fillRect(1, -41 + fl, 2, 2);
  ctx.restore();
}

function drawGolem(ctx, x, y, sc, facing, walk, col, glow, atk) {
  const f = screenFacing(facing);
  const flip = f.x < 0 ? -1 : 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc * flip, sc);
  shadow(ctx, 0, 0, 14, 6);
  const ph = Math.sin(walk * 7);
  const stone = (cx, cy, rx, ry) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = shade(col, 0.2);
    ctx.beginPath();
    ctx.ellipse(cx - rx * 0.3, cy - ry * 0.3, rx * 0.5, ry * 0.4, 0, 0, TAU);
    ctx.fill();
  };
  stone(-5 + ph * 2, -6, 4, 6);
  stone(5 - ph * 2, -6, 4, 6);
  stone(0, -22, 11, 11);
  const arm = atk >= 0 ? Math.sin(atk * Math.PI) * -12 : 0;
  stone(-12, -20 + ph, 4.5, 8);
  stone(12, -20 - ph + arm, 4.5, 8);
  stone(0, -37, 6, 5.5);
  if (glow) {
    ctx.strokeStyle = glow;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-6, -28); ctx.lineTo(0, -20); ctx.lineTo(5, -26); ctx.lineTo(3, -14);
    ctx.stroke();
  }
  ctx.fillStyle = glow || '#40e0ff';
  ctx.fillRect(1, -39, 2, 2);
  ctx.fillRect(-3, -39, 2, 2);
  ctx.restore();
}

// ---------- gracz ----------
// wygląd gracza z ekwipunku (pamiętany, dopóki ekwipunek się nie zmieni)
export function playerRigLook(p) {
  const e = p.save.equip;
  let key = p.cls.id;
  for (const k in e) if (e[k]) key += '|' + k + ':' + (e[k].uid || e[k].base);
  if (p._lookKey !== key) { p._lookKey = key; p._rigLook = gearLook(p.cls.id, e); }
  return p._rigLook;
}

// stan animacji gracza
export function playerAnim(p) {
  const hit = p.hitFlash > 0 ? Math.min(1, p.hitFlash * 8) : 0;
  if (p.dead) {
    if (p._deadAt == null) p._deadAt = G.time;
    return { state: 'dead', t: G.time - p._deadAt };
  }
  p._deadAt = null;
  const wk = p.save.equip.weapon ? p.save.equip.weapon.base : null;
  if (p.leap) return { state: 'leap' };
  if (p.dash) return { state: 'dash', phase: p.animT * 16 };
  if (p.dodge) return { state: 'roll', u: p.dodge.t / p.dodge.dur };
  if (p.spin) return { state: 'spin' };
  const A = p.action;
  if (A) return { state: 'attack', u: Math.min(1, A.t / Math.max(0.01, A.total)), h: A.hitAt / Math.max(0.01, A.total), type: attackType(A.P, wk), hit };
  if (p.moving) {
    const mm = p.stats ? p.stats.moveMult || 1 : 1;
    return { state: 'walk', phase: p.animT * 9.5 * Math.min(1.6, mm), run: mm > 1.25, hit };
  }
  return { state: 'idle', t: G.time, hit };
}

export function playerLook(p) {
  const L = { ...p.cls.look };
  const e = p.save.equip;
  const o = {
    skin: L.skin, armor: L.armor, trim: L.trim, cape: L.cape, hair: L.hair, ears: L.ears, tusks: L.tusks, beard: L.beard,
    robe: L.robe, hat: L.hat, longHair: L.longHair, bulk: L.scale > 1.1 ? 1.25 : 1,
  };
  o.weapon = e.weapon ? weaponKind(e.weapon.base) : null;
  o.shield = e.offhand && e.offhand.base === 'shield';
  o.offhand = e.offhand ? e.offhand.base : null;
  if (e.helm && !L.hat) o.helm = e.helm.base === 'helm_heavy' ? '#9aa0aa' : e.helm.base === 'helm_light' ? null : null;
  if (e.helm && e.helm.base === 'helm_light') o.hood = true, o.armor = o.armor;
  if (p.cls.id === 'wizard') o.orb = '#ff9030';
  if (p.cls.id === 'sorceress') o.orb = '#80d0ff';
  return o;
}
function weaponKind(b) {
  return { sword: 'sword', axe: 'axe', mace: 'mace', axe2h: 'axe2h', mace2h: 'mace2h', bow: 'bow', wand: 'wand', staff: 'staff' }[b] || null;
}

// ---------- dekoracje ----------
export function drawDecor(ctx, d, sx, sy, biome, used) {
  const s = d.s;
  switch (d.k) {
    case 'tree': {
      const dark = biome === 1;
      shadow(ctx, sx + 6, sy, 22 * s, 9 * s, 0.3);
      ctx.fillStyle = '#4a3420';
      ctx.fillRect(sx - 3 * s, sy - 26 * s, 6 * s, 26 * s);
      const base = dark ? (d.v < 0.5 ? '#2a4024' : '#304a28') : d.v < 0.5 ? '#3f6a2a' : '#4a7a30';
      const blobs = [[0, -48, 18], [-11, -38, 13], [11, -38, 13], [0, -60, 12]];
      for (const [bx, by, br] of blobs) {
        ctx.fillStyle = shade(base, -0.15);
        ctx.beginPath();
        ctx.arc(sx + bx * s, sy + by * s, br * s, 0, TAU);
        ctx.fill();
      }
      for (const [bx, by, br] of blobs) {
        ctx.fillStyle = shade(base, 0.12);
        ctx.beginPath();
        ctx.arc(sx + bx * s - 3 * s, sy + by * s - 3 * s, br * s * 0.6, 0, TAU);
        ctx.fill();
      }
      break;
    }
    case 'pine': {
      shadow(ctx, sx + 4, sy, 16 * s, 7 * s, 0.3);
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(sx - 2.5 * s, sy - 14 * s, 5 * s, 14 * s);
      for (let i = 0; i < 4; i++) {
        const w = (20 - i * 4) * s, yb = sy - (10 + i * 15) * s;
        ctx.fillStyle = i % 2 ? '#1e3a2e' : '#24443a';
        ctx.beginPath();
        ctx.moveTo(sx - w, yb);
        ctx.lineTo(sx, yb - 24 * s);
        ctx.lineTo(sx + w, yb);
        ctx.fill();
        ctx.fillStyle = 'rgba(240,248,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(sx - w * 0.5, yb - 12 * s);
        ctx.lineTo(sx, yb - 24 * s);
        ctx.lineTo(sx + w * 0.4, yb - 13 * s);
        ctx.fill();
      }
      break;
    }
    case 'deadtree':
    case 'burnt': {
      shadow(ctx, sx, sy, 12 * s, 5 * s, 0.25);
      ctx.strokeStyle = d.k === 'burnt' ? '#1a1414' : '#4a3e34';
      ctx.lineCap = 'round';
      ctx.lineWidth = 5 * s;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 2 * s, sy - 40 * s);
      ctx.stroke();
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.moveTo(sx + 1 * s, sy - 22 * s); ctx.lineTo(sx - 12 * s, sy - 36 * s);
      ctx.moveTo(sx + 2 * s, sy - 30 * s); ctx.lineTo(sx + 14 * s, sy - 44 * s);
      ctx.moveTo(sx + 2 * s, sy - 40 * s); ctx.lineTo(sx - 4 * s, sy - 52 * s);
      ctx.moveTo(sx - 6 * s, sy - 30 * s); ctx.lineTo(sx - 14 * s, sy - 30 * s);
      ctx.stroke();
      if (d.k === 'burnt' && d.v < 0.5) {
        ctx.fillStyle = `rgba(255,90,20,${0.5 + Math.sin(G.time * 3 + d.v * 9) * 0.3})`;
        ctx.fillRect(sx, sy - 18 * s, 2, 4);
      }
      break;
    }
    case 'bush': {
      shadow(ctx, sx, sy, 12 * s, 5 * s, 0.25);
      const c = d.v < 0.5 ? '#3a6a2a' : '#4a7030';
      for (const [bx, by, br] of [[-6, -6, 7], [6, -6, 7], [0, -11, 8]]) {
        ctx.fillStyle = shade(c, by < -8 ? 0.1 : -0.1);
        ctx.beginPath();
        ctx.arc(sx + bx * s, sy + by * s, br * s, 0, TAU);
        ctx.fill();
      }
      if (d.v > 0.7) {
        ctx.fillStyle = '#d02040';
        ctx.fillRect(sx - 3, sy - 10 * s, 2, 2);
        ctx.fillRect(sx + 4, sy - 7 * s, 2, 2);
      }
      break;
    }
    case 'rock':
    case 'obsidian': {
      const c = d.k === 'obsidian' ? '#1c1820' : biome === 3 ? '#a08a60' : biome === 4 ? '#8a94a0' : '#7a7a74';
      shadow(ctx, sx + 3, sy, 16 * s, 6 * s, 0.3);
      ctx.fillStyle = shade(c, -0.15);
      ctx.beginPath();
      ctx.moveTo(sx - 15 * s, sy);
      ctx.lineTo(sx - 11 * s, sy - 14 * s);
      ctx.lineTo(sx - 2 * s, sy - 20 * s);
      ctx.lineTo(sx + 10 * s, sy - 15 * s);
      ctx.lineTo(sx + 15 * s, sy - 2 * s);
      ctx.lineTo(sx + 4 * s, sy + 4 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = shade(c, 0.12);
      ctx.beginPath();
      ctx.moveTo(sx - 11 * s, sy - 14 * s);
      ctx.lineTo(sx - 2 * s, sy - 20 * s);
      ctx.lineTo(sx + 10 * s, sy - 15 * s);
      ctx.lineTo(sx + 1 * s, sy - 9 * s);
      ctx.closePath();
      ctx.fill();
      if (biome === 4) {
        ctx.fillStyle = 'rgba(245,250,255,0.9)';
        ctx.beginPath();
        ctx.moveTo(sx - 9 * s, sy - 14 * s);
        ctx.lineTo(sx - 2 * s, sy - 19 * s);
        ctx.lineTo(sx + 8 * s, sy - 15 * s);
        ctx.lineTo(sx, sy - 12 * s);
        ctx.fill();
      }
      if (d.k === 'obsidian') {
        ctx.strokeStyle = 'rgba(200,120,255,0.35)';
        ctx.beginPath();
        ctx.moveTo(sx - 5 * s, sy - 15 * s);
        ctx.lineTo(sx + 2 * s, sy - 8 * s);
        ctx.stroke();
      }
      break;
    }
    case 'stump':
      shadow(ctx, sx, sy, 9 * s, 4 * s, 0.3);
      ctx.fillStyle = '#5a4028';
      ctx.fillRect(sx - 6 * s, sy - 8 * s, 12 * s, 8 * s);
      ctx.fillStyle = '#8a6a48';
      ctx.beginPath();
      ctx.ellipse(sx, sy - 8 * s, 6 * s, 3 * s, 0, 0, TAU);
      ctx.fill();
      break;
    case 'cactus': {
      shadow(ctx, sx + 3, sy, 10 * s, 4 * s, 0.3);
      ctx.fillStyle = '#4a7a3a';
      roundRect(ctx, sx - 4 * s, sy - 38 * s, 8 * s, 38 * s, 4 * s);
      ctx.fill();
      roundRect(ctx, sx - 13 * s, sy - 28 * s, 5 * s, 14 * s, 2.5 * s);
      ctx.fill();
      ctx.fillRect(sx - 12 * s, sy - 16 * s, 9 * s, 4 * s);
      roundRect(ctx, sx + 8 * s, sy - 32 * s, 5 * s, 14 * s, 2.5 * s);
      ctx.fill();
      ctx.fillRect(sx + 3 * s, sy - 21 * s, 8 * s, 4 * s);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(sx - 3 * s, sy - 36 * s, 2 * s, 34 * s);
      break;
    }
    case 'pillar': {
      shadow(ctx, sx + 3, sy, 12 * s, 5 * s, 0.3);
      const hh = (30 + d.v * 30) * s;
      ctx.fillStyle = '#b89a68';
      ctx.fillRect(sx - 7 * s, sy - hh, 14 * s, hh);
      ctx.fillStyle = '#c8aa78';
      ctx.fillRect(sx - 7 * s, sy - hh, 5 * s, hh);
      ctx.fillStyle = '#d8ba88';
      ctx.beginPath();
      ctx.ellipse(sx, sy - hh, 7 * s, 3.5 * s, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#a08a58';
      ctx.fillRect(sx - 9 * s, sy - 5 * s, 18 * s, 5 * s);
      break;
    }
    case 'bones':
    case 'skull': {
      ctx.fillStyle = '#e0d8c0';
      if (d.k === 'skull') {
        ctx.beginPath();
        ctx.arc(sx, sy - 4, 4 * s, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#1a1a1a';
        ctx.fillRect(sx - 2.5, sy - 5, 1.8, 1.8);
        ctx.fillRect(sx + 0.7, sy - 5, 1.8, 1.8);
      } else {
        ctx.save();
        ctx.translate(sx, sy - 2);
        ctx.rotate(d.v * 3);
        ctx.fillRect(-7 * s, -1, 14 * s, 2);
        ctx.beginPath();
        ctx.arc(-7 * s, 0, 2, 0, TAU);
        ctx.arc(7 * s, 0, 2, 0, TAU);
        ctx.fill();
        ctx.rotate(1.2);
        ctx.fillRect(-5 * s, -1, 10 * s, 2);
        ctx.restore();
      }
      break;
    }
    case 'crystal': {
      shadow(ctx, sx, sy, 10 * s, 4 * s, 0.25);
      const g = ctx.createLinearGradient(sx, sy - 30 * s, sx, sy);
      g.addColorStop(0, '#e8f8ff');
      g.addColorStop(1, '#5ab0e0');
      ctx.fillStyle = g;
      for (const [ox, h, w] of [[-5, 26, 5], [3, 34, 6], [8, 18, 4]]) {
        ctx.beginPath();
        ctx.moveTo(sx + (ox - w) * s, sy);
        ctx.lineTo(sx + ox * s, sy - h * s);
        ctx.lineTo(sx + (ox + w) * s, sy);
        ctx.fill();
      }
      break;
    }
    case 'mushroom': {
      const c = biome === 2 ? '#a060c0' : '#c03030';
      for (const [ox, oy, r] of [[0, 0, 5], [6, 2, 3.5], [-5, 3, 3]]) {
        ctx.fillStyle = '#e8e0d0';
        ctx.fillRect(sx + ox * s - 1, sy + oy - r * 1.6 * s, 2, r * 1.6 * s);
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.ellipse(sx + ox * s, sy + oy - r * 1.6 * s, r * s, r * 0.6 * s, 0, Math.PI, TAU);
        ctx.fill();
        if (biome === 2) {
          ctx.fillStyle = 'rgba(200,120,255,0.15)';
          ctx.beginPath();
          ctx.arc(sx + ox * s, sy + oy - r * 1.6 * s, r * 2.2 * s, 0, TAU);
          ctx.fill();
        }
      }
      break;
    }
    case 'reeds': {
      ctx.strokeStyle = '#6a7a3a';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const ox = (i - 2.5) * 3 * s, sway = Math.sin(G.time * 1.5 + i + d.v * 5) * 2;
        ctx.beginPath();
        ctx.moveTo(sx + ox, sy);
        ctx.lineTo(sx + ox + sway, sy - (16 + (i % 3) * 5) * s);
        ctx.stroke();
        if (i % 2) {
          ctx.fillStyle = '#4a3420';
          ctx.fillRect(sx + ox + sway - 1.2, sy - (16 + (i % 3) * 5) * s, 2.4, 6);
        }
      }
      break;
    }
    case 'shrine': {
      shadow(ctx, sx, sy, 16, 7, 0.35);
      ctx.fillStyle = '#6a6460';
      ctx.fillRect(sx - 12, sy - 10, 24, 10);
      ctx.fillStyle = '#8a847e';
      ctx.fillRect(sx - 9, sy - 34, 18, 24);
      ctx.fillStyle = '#5a5450';
      ctx.fillRect(sx - 11, sy - 38, 22, 5);
      const col = d.col || '#80c0ff';
      if (!used) {
        const g = ctx.createRadialGradient(sx, sy - 48, 0, sx, sy - 48, 22);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.3, col);
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy - 48 + Math.sin(G.time * 2) * 2, 22, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = '#3a3a3a';
        ctx.beginPath();
        ctx.arc(sx, sy - 45, 5, 0, TAU);
        ctx.fill();
      }
      break;
    }
    case 'chest': {
      shadow(ctx, sx, sy, 14, 6, 0.35);
      ctx.fillStyle = '#6a4020';
      ctx.fillRect(sx - 12, sy - 14, 24, 14);
      ctx.fillStyle = '#c9a040';
      ctx.fillRect(sx - 12, sy - 9, 24, 2);
      ctx.fillRect(sx - 2, sy - 12, 4, 6);
      ctx.fillStyle = '#7a4a24';
      if (!used) {
        ctx.beginPath();
        ctx.ellipse(sx, sy - 14, 12, 5, 0, Math.PI, TAU);
        ctx.fill();
        ctx.fillStyle = `rgba(255,220,100,${0.2 + Math.sin(G.time * 3) * 0.1})`;
        ctx.beginPath();
        ctx.arc(sx, sy - 10, 20, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillRect(sx - 12, sy - 28, 24, 6);
      }
      break;
    }
  }
}

// ---------- budowle ----------
function P(x, y, z = 0) {
  const s = w2s(x, y);
  return { x: s.x, y: s.y - z };
}
function poly(ctx, pts, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}

export function drawStructure(ctx, s) {
  if (s.type === 'house') {
    const { x, y, w, h, hgt } = s;
    const sh = [P(x + 0.3, y + h + 0.3), P(x + w + 0.8, y + h + 0.3), P(x + w + 0.8, y + 0.3), P(x + w, y)];
    poly(ctx, [P(x, y + h), P(x + w + 1, y + h + 0.6), P(x + w + 1.2, y), P(x + w, y)], 'rgba(0,0,0,0.25)');
    void sh;
    // ściany: prawa (x+w) i przednia (y+h)
    poly(ctx, [P(x + w, y), P(x + w, y + h), P(x + w, y + h, hgt), P(x + w, y, hgt)], shade(s.wall, -0.25), 'rgba(0,0,0,0.3)');
    poly(ctx, [P(x, y + h), P(x + w, y + h), P(x + w, y + h, hgt), P(x, y + h, hgt)], s.wall, 'rgba(0,0,0,0.3)');
    // belki
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 2;
    for (const t of [0, 0.5, 1]) {
      const a = P(x + w * t, y + h), b = P(x + w * t, y + h, hgt);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // drzwi i okna
    const d0 = P(s.door.x0, y + h), d1 = P(s.door.x1, y + h);
    poly(ctx, [d0, d1, { x: d1.x, y: d1.y - 30 }, { x: d0.x, y: d0.y - 30 }], '#3a2414');
    poly(ctx, [P(s.door.x0 + 0.08, y + h), P(s.door.x1 - 0.08, y + h), P(s.door.x1 - 0.08, y + h, 27), P(s.door.x0 + 0.08, y + h, 27)], '#5a3a1e', 'rgba(0,0,0,0.4)');
    const kn = P(s.door.x1 - 0.25, y + h, 13);
    ctx.fillStyle = '#c9a94a';
    ctx.fillRect(kn.x - 1.5, kn.y - 1.5, 3, 3);
    const wl = P(x + w * 0.1, y + h, hgt * 0.55), wr = P(x + w * 0.22, y + h, hgt * 0.55);
    poly(ctx, [wl, wr, { x: wr.x, y: wr.y - 10 }, { x: wl.x, y: wl.y - 10 }], `rgba(255,200,90,${0.6 + Math.sin(G.time * 2 + x) * 0.15})`);
    const wl2 = P(x + w * 0.78, y + h, hgt * 0.55), wr2 = P(x + w * 0.9, y + h, hgt * 0.55);
    poly(ctx, [wl2, wr2, { x: wr2.x, y: wr2.y - 10 }, { x: wl2.x, y: wl2.y - 10 }], `rgba(255,200,90,${0.6 + Math.sin(G.time * 2.3 + y) * 0.15})`);
    // dach dwuspadowy (kalenica wzdłuż osi x)
    const rh = hgt + 30, o = 0.25;
    const back = [P(x - o, y - o, hgt), P(x + w + o, y - o, hgt), P(x + w + o, y + h / 2, rh), P(x - o, y + h / 2, rh)];
    const front = [P(x - o, y + h / 2, rh), P(x + w + o, y + h / 2, rh), P(x + w + o, y + h + o, hgt), P(x - o, y + h + o, hgt)];
    poly(ctx, back, shade(s.roof, -0.3));
    poly(ctx, front, s.roof, 'rgba(0,0,0,0.35)');
    // szczyt boczny (prawy)
    poly(ctx, [P(x + w, y, hgt), P(x + w, y + h, hgt), P(x + w, y + h / 2, rh)], shade(s.wall, -0.15), 'rgba(0,0,0,0.3)');
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    for (let i = 1; i < 6; i++) {
      const a = P(x - o + (w + 2 * o) * (i / 6), y + h / 2, rh), b = P(x - o + (w + 2 * o) * (i / 6), y + h + o, hgt);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    if (s.chimney) {
      const c0 = P(x + w * 0.7, y + h * 0.3, rh - 8);
      ctx.fillStyle = '#5a5050';
      ctx.fillRect(c0.x - 5, c0.y - 22, 10, 22);
      if (Math.random() < 0.15) G.particles.push({ x: x + w * 0.7, y: y + h * 0.3, z: rh + 18, vx: 0.2, vy: -0.2, vz: 25, g: -5, life: 2.5, t: 0, color: 'rgba(120,120,120,0.5)', size: 5, add: false });
    }
    // szyld
    const sp = P(x + w * 0.5, y + h, hgt + 6);
    ctx.font = 'bold 11px Georgia';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillText(s.name, sp.x + 1, sp.y + 1);
    ctx.fillStyle = '#e8d8b0';
    ctx.fillText(s.name, sp.x, sp.y);
  } else if (s.type === 'post') {
    const b = P(s.x, s.y);
    shadow(ctx, b.x + 3, b.y, 6, 3, 0.3);
    ctx.fillStyle = '#5a4028';
    ctx.fillRect(b.x - 3.5, b.y - 34, 7, 34);
    ctx.fillStyle = '#6a5034';
    ctx.fillRect(b.x - 3.5, b.y - 34, 3, 34);
    ctx.beginPath();
    ctx.moveTo(b.x - 3.5, b.y - 34);
    ctx.lineTo(b.x, b.y - 42);
    ctx.lineTo(b.x + 3.5, b.y - 34);
    ctx.fill();
  } else if (s.type === 'tent') {
    const { x, y, w, h } = s;
    poly(ctx, [P(x, y + h), P(x + w, y + h), P(x + w, y), P(x, y)], 'rgba(0,0,0,0.2)');
    poly(ctx, [P(x, y + h), P(x + w, y + h), P(x + w, y + h / 2, 40), P(x, y + h / 2, 40)], s.color, 'rgba(0,0,0,0.3)');
    poly(ctx, [P(x + w, y), P(x + w, y + h), P(x + w, y + h / 2, 40)], shade(s.color, -0.25), 'rgba(0,0,0,0.3)');
    const d0 = P(x + w * 0.45, y + h), d1 = P(x + w * 0.55, y + h);
    poly(ctx, [d0, d1, P(x + w * 0.5, y + h * 0.75, 26)], '#2a1a10');
  } else if (s.type === 'fire') {
    const b = P(s.x, s.y);
    ctx.fillStyle = '#4a3020';
    ctx.fillRect(b.x - 9, b.y - 3, 18, 4);
    ctx.fillRect(b.x - 3, b.y - 6, 6, 9);
    for (let i = 0; i < 3; i++) {
      const fl = Math.sin(G.time * 12 + i * 2) * 3;
      ctx.fillStyle = ['#ff4010', '#ff9020', '#ffe070'][i];
      ctx.beginPath();
      ctx.moveTo(b.x - 8 + i * 3, b.y - 2);
      ctx.quadraticCurveTo(b.x + fl, b.y - 30 + i * 7, b.x + 8 - i * 3, b.y - 2);
      ctx.fill();
    }
    if (Math.random() < 0.3) G.particles.push({ x: s.x + (Math.random() - 0.5) * 0.3, y: s.y, z: 15, vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3, vz: 50, g: -10, life: 1, t: 0, color: '#ffa030', size: 2, add: true });
  } else if (s.type === 'waypoint') {
    const b = P(s.x + 0.5, s.y + 0.5);
    const active = s.active;
    ctx.strokeStyle = active ? 'rgba(100,190,255,0.7)' : 'rgba(120,120,140,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y, 2.2 * RX, 2.2 * RY, 0, 0, TAU);
    ctx.stroke();
    shadow(ctx, b.x + 4, b.y, 14, 6, 0.35);
    ctx.fillStyle = '#4a4e5a';
    ctx.beginPath();
    ctx.moveTo(b.x - 10, b.y);
    ctx.lineTo(b.x - 6, b.y - 58);
    ctx.lineTo(b.x, b.y - 66);
    ctx.lineTo(b.x + 6, b.y - 58);
    ctx.lineTo(b.x + 10, b.y);
    ctx.fill();
    ctx.fillStyle = '#5e6270';
    ctx.beginPath();
    ctx.moveTo(b.x - 10, b.y);
    ctx.lineTo(b.x - 6, b.y - 58);
    ctx.lineTo(b.x, b.y - 66);
    ctx.lineTo(b.x, b.y);
    ctx.fill();
    const glow = active ? '#60c0ff' : '#606070';
    ctx.fillStyle = glow;
    ctx.font = 'bold 14px serif';
    ctx.textAlign = 'center';
    ctx.fillText('ᛟ', b.x, b.y - 30);
    if (active) {
      const g = ctx.createRadialGradient(b.x, b.y - 34, 0, b.x, b.y - 34, 30);
      g.addColorStop(0, 'rgba(100,190,255,0.35)');
      g.addColorStop(1, 'rgba(100,190,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(b.x - 30, b.y - 64, 60, 60);
    }
  }
}


// ---------- wnętrza budynków ----------
// prostopadłościan: widoczne ściany górna, przednia (y1) i prawa (x1)
function box(ctx, x0, y0, x1, y1, z0, z1, col, line = 'rgba(0,0,0,0.25)') {
  poly(ctx, [P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], shade(col, -0.28), line);
  poly(ctx, [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], shade(col, -0.12), line);
  poly(ctx, [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], shade(col, 0.08), line);
}

function plank(ctx, a, b, col) {
  ctx.strokeStyle = col;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

// podłoga i tylne ściany (od środka), rysowane przed graczem i meblami
export function drawHouseBack(ctx, s) {
  const X0 = s.x, Y0 = s.y, X1 = s.x + s.w, Y1 = s.y + s.h, H = s.hgt;
  const a = Math.min(1, s.open * 1.5);
  ctx.globalAlpha = a;
  // podłoga z desek
  poly(ctx, [P(X0, Y0), P(X1, Y0), P(X1, Y1), P(X0, Y1)], '#6b4a2c');
  for (let i = 1; i < s.w * 3; i++) {
    const t = X0 + i / 3;
    plank(ctx, P(t, Y0), P(t, Y1), 'rgba(30,18,8,0.35)');
  }
  for (let j = 0; j < s.h; j++) {
    for (let i = 0; i < s.w * 3; i++) {
      if (((i * 7 + j * 3) % 5) !== 0) continue;
      const t = X0 + i / 3, yy = Y0 + j + ((i * 13) % 7) / 7;
      plank(ctx, P(t, yy), P(t + 1 / 3, yy), 'rgba(30,18,8,0.3)');
    }
  }
  // dywan w domach i karczmie
  if (s.kind === 'dom' || s.kind === 'karczma' || s.kind === 'dom2') {
    const cx = X0 + s.w * 0.55, cy = Y0 + s.h * 0.62;
    poly(ctx, [P(cx - 0.9, cy - 0.6), P(cx + 0.9, cy - 0.6), P(cx + 0.9, cy + 0.6), P(cx - 0.9, cy + 0.6)], '#7a2a24', 'rgba(220,180,90,0.5)');
    poly(ctx, [P(cx - 0.7, cy - 0.42), P(cx + 0.7, cy - 0.42), P(cx + 0.7, cy + 0.42), P(cx - 0.7, cy + 0.42)], null, 'rgba(220,180,90,0.45)');
  }
  // cień wewnątrz przy ścianach
  poly(ctx, [P(X0, Y0), P(X1, Y0), P(X1, Y0 + 0.35), P(X0 + 0.35, Y0 + 0.35), P(X0 + 0.35, Y1), P(X0, Y1)], 'rgba(0,0,0,0.25)');
  const inner = mix(s.wall, '#d8c8a8', 0.35);
  // tylna ściana (y = Y0) i lewa (x = X0) — wewnętrzne strony
  poly(ctx, [P(X0, Y0), P(X1, Y0), P(X1, Y0, H), P(X0, Y0, H)], inner, 'rgba(0,0,0,0.3)');
  poly(ctx, [P(X0, Y0), P(X0, Y1), P(X0, Y1, H), P(X0, Y0, H)], shade(inner, -0.18), 'rgba(0,0,0,0.3)');
  // dolny pas boazerii
  poly(ctx, [P(X0, Y0), P(X1, Y0), P(X1, Y0, 12), P(X0, Y0, 12)], '#5a3a20');
  poly(ctx, [P(X0, Y0), P(X0, Y1), P(X0, Y1, 12), P(X0, Y0, 12)], '#4a2e18');
  // belki
  ctx.lineWidth = 3;
  for (let i = 0; i <= s.w; i += Math.max(1, Math.round(s.w / 3))) plank3(ctx, P(X0 + i, Y0), P(X0 + i, Y0, H));
  for (let j = 0; j <= s.h; j += Math.max(1, Math.round(s.h / 3))) plank3(ctx, P(X0, Y0 + j), P(X0, Y0 + j, H));
  // poprzeczna belka u góry
  ctx.strokeStyle = '#3a2614';
  ctx.lineWidth = 4;
  ctx.beginPath();
  let q = P(X0, Y1, H - 3); ctx.moveTo(q.x, q.y);
  q = P(X0, Y0, H - 3); ctx.lineTo(q.x, q.y);
  q = P(X1, Y0, H - 3); ctx.lineTo(q.x, q.y);
  ctx.stroke();
  // okno w tylnej ścianie (światło dzienne)
  const wx = X0 + s.w * 0.72;
  if (!s.furn.some((f) => f.y < Y0 + 0.6 && f.x < wx + 0.4 && f.x + f.w > wx - 0.4 && (f.k === 'hearth' || f.k === 'rack' || f.k === 'shelf'))) {
    const w0 = P(wx - 0.35, Y0, H * 0.45), w1 = P(wx + 0.35, Y0, H * 0.45);
    poly(ctx, [w0, w1, { x: w1.x, y: w1.y - 16 }, { x: w0.x, y: w0.y - 16 }], '#a8c8e0', '#3a2614');
    plank(ctx, { x: (w0.x + w1.x) / 2, y: (w0.y + w1.y) / 2 }, { x: (w0.x + w1.x) / 2, y: (w0.y + w1.y) / 2 - 16 }, '#3a2614');
    // smuga światła na podłodze
    ctx.globalCompositeOperation = 'lighter';
    poly(ctx, [w0, w1, P(wx + 0.6, Y0 + 1.6), P(wx - 0.1, Y0 + 1.6)], 'rgba(255,240,200,0.06)');
    ctx.globalCompositeOperation = 'source-over';
  }
  // górne krawędzie ścian (grubość)
  const t = 0.14;
  poly(ctx, [P(X0 - t, Y0 - t, H), P(X1 + t, Y0 - t, H), P(X1, Y0, H), P(X0, Y0, H)], shade(s.wall, -0.4));
  poly(ctx, [P(X0 - t, Y0 - t, H), P(X0, Y0, H), P(X0, Y1, H), P(X0 - t, Y1 + t, H)], shade(s.wall, -0.45));
  ctx.globalAlpha = 1;
}
function plank3(ctx, a, b) {
  ctx.strokeStyle = '#3a2614';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

// przednie ściany (obniżone, gdy gracz jest w środku) i zanikający dach
export function drawHouseFront(ctx, s) {
  const X0 = s.x, Y0 = s.y, X1 = s.x + s.w, Y1 = s.y + s.h, H = s.hgt;
  const o = s.open;
  const hf = H * (1 - o) + 14 * o;
  const t = 0.14;
  // prawa ściana (x = X1)
  poly(ctx, [P(X1, Y0), P(X1, Y1), P(X1, Y1, hf), P(X1, Y0, hf)], shade(s.wall, -0.25), 'rgba(0,0,0,0.3)');
  poly(ctx, [P(X1, Y0, hf), P(X1, Y1, hf), P(X1 + t, Y1 + t, hf), P(X1 + t, Y0 - t, hf)], shade(s.wall, -0.45));
  // przednia ściana (y = Y1) z przerwą na drzwi
  for (const [a, b] of [[X0, s.door.x0], [s.door.x1, X1]]) {
    poly(ctx, [P(a, Y1), P(b, Y1), P(b, Y1, hf), P(a, Y1, hf)], s.wall, 'rgba(0,0,0,0.3)');
    poly(ctx, [P(a, Y1, hf), P(b, Y1, hf), P(b + (b === X1 ? t : 0), Y1 + t, hf), P(a - (a === X0 ? t : 0), Y1 + t, hf)], shade(s.wall, -0.35));
  }
  // futryny drzwi
  ctx.lineWidth = 3;
  plank3(ctx, P(s.door.x0, Y1), P(s.door.x0, Y1, Math.min(hf, 30)));
  plank3(ctx, P(s.door.x1, Y1), P(s.door.x1, Y1, Math.min(hf, 30)));
  // dach i reszta elewacji znikają stopniowo
  const ra = Math.pow(1 - o, 2);
  if (ra > 0.01) {
    ctx.globalAlpha = ra;
    const rh = H + 30, ov = 0.25;
    poly(ctx, [P(X0 - ov, Y0 - ov, H), P(X1 + ov, Y0 - ov, H), P(X1 + ov, Y0 + s.h / 2, rh), P(X0 - ov, Y0 + s.h / 2, rh)], shade(s.roof, -0.3));
    poly(ctx, [P(X0 - ov, Y0 + s.h / 2, rh), P(X1 + ov, Y0 + s.h / 2, rh), P(X1 + ov, Y1 + ov, H), P(X0 - ov, Y1 + ov, H)], s.roof, 'rgba(0,0,0,0.35)');
    poly(ctx, [P(X1, Y0, H), P(X1, Y1, H), P(X1, Y0 + s.h / 2, rh)], shade(s.wall, -0.15), 'rgba(0,0,0,0.3)');
    ctx.globalAlpha = 1;
  }
}

// meble i sprzęty
export function drawFurniture(ctx, f) {
  const a = Math.min(1, f.house.open * 1.5);
  if (a <= 0.01) return;
  ctx.globalAlpha = a;
  const { x, y, w, h } = f;
  const x1 = x + w, y1 = y + h;
  const c = P(x + w / 2, y + h / 2);
  switch (f.k) {
    case 'bed': {
      box(ctx, x, y, x1, y1, 0, 9, '#6a4020');
      const along = h > w;
      box(ctx, x + 0.06, y + 0.06, x1 - 0.06, y1 - 0.06, 9, 13, '#d8d0c0', null);
      if (along) {
        box(ctx, x + 0.1, y + 0.1, x1 - 0.1, y + 0.45, 13, 16, '#f0ece0', null);
        box(ctx, x + 0.04, y + h * 0.42, x1 - 0.04, y1 - 0.04, 9, 14.5, '#8a2a2a', null);
      } else {
        box(ctx, x + 0.1, y + 0.1, x + 0.45, y1 - 0.1, 13, 16, '#f0ece0', null);
        box(ctx, x + w * 0.42, y + 0.04, x1 - 0.04, y1 - 0.04, 9, 14.5, '#2a4a7a', null);
      }
      box(ctx, x, y, along ? x1 : x + 0.12, along ? y + 0.12 : y1, 0, 22, '#5a3418');
      break;
    }
    case 'table': {
      for (const [lx, ly] of [[x + 0.05, y + 0.05], [x1 - 0.13, y + 0.05], [x + 0.05, y1 - 0.13], [x1 - 0.13, y1 - 0.13]]) box(ctx, lx, ly, lx + 0.08, ly + 0.08, 0, 14, '#4a3018', null);
      box(ctx, x, y, x1, y1, 14, 17, '#7a5532');
      // kufel i świeca
      const m = P(x + w * 0.3, y + h * 0.4, 17);
      ctx.fillStyle = '#8a8070';
      ctx.fillRect(m.x - 2.5, m.y - 6, 5, 6);
      const cd = P(x + w * 0.65, y + h * 0.55, 17);
      ctx.fillStyle = '#e8e0c8';
      ctx.fillRect(cd.x - 1.5, cd.y - 8, 3, 8);
      ctx.fillStyle = `rgba(255,${190 + Math.sin(G.time * 13 + x) * 30},80,0.95)`;
      ctx.beginPath();
      ctx.ellipse(cd.x, cd.y - 11, 1.8, 3.2, 0, 0, TAU);
      ctx.fill();
      break;
    }
    case 'stool':
      box(ctx, x, y, x1, y1, 0, 9, '#6a4a2a');
      break;
    case 'barrel':
    case 'tub': {
      const r = 8.5, hh = f.k === 'tub' ? 12 : 20;
      shadow(ctx, c.x, c.y, r + 2, (r + 2) / 2, 0.3);
      ctx.fillStyle = '#6a4424';
      ctx.fillRect(c.x - r, c.y - hh, r * 2, hh);
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, r, r / 2, 0, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(c.x + r * 0.3, c.y - hh, r * 0.7, hh);
      ctx.fillStyle = '#3a3a3e';
      for (const z of f.k === 'tub' ? [3, 9] : [4, 15]) ctx.fillRect(c.x - r, c.y - z - 1.5, r * 2, 2);
      ctx.fillStyle = f.k === 'tub' ? '#3a6a8a' : '#8a5a30';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y - hh, r, r / 2, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#4a2e18';
      ctx.stroke();
      break;
    }
    case 'chest':
      box(ctx, x, y, x1, y1, 0, 11, '#6a3a1a');
      box(ctx, x, y + h * 0.45, x1, y + h * 0.55, 0, 11.5, '#a08040', null);
      break;
    case 'crate': {
      box(ctx, x, y, x1, y1, 0, w * 24, '#9a7040');
      const A = P(x, y1, 0), Bq = P(x1, y1, w * 24), C2 = P(x1, y1, 0), D = P(x, y1, w * 24);
      plank(ctx, A, Bq, 'rgba(60,40,20,0.6)');
      plank(ctx, C2, D, 'rgba(60,40,20,0.6)');
      break;
    }
    case 'hay':
      box(ctx, x, y, x1, y1, 0, 14, '#c8a040', null);
      ctx.strokeStyle = 'rgba(120,90,20,0.6)';
      for (let i = 0; i < 14; i++) {
        const p0 = P(x + ((i * 37) % 100) / 100 * w, y + ((i * 61) % 100) / 100 * h, 14);
        plank(ctx, p0, { x: p0.x + 5, y: p0.y - 2 }, 'rgba(120,90,20,0.6)');
      }
      break;
    case 'hearth':
    case 'forge': {
      const hz = f.k === 'forge' ? 20 : 30;
      box(ctx, x, y, x1, y1, 0, hz, '#6a6460');
      // kamienie
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      for (const z of [8, 16, 24]) if (z < hz) plank(ctx, P(x, y1, z), P(x1, y1, z), 'rgba(0,0,0,0.25)');
      const fl = Math.sin(G.time * 12 + x) * 2;
      if (f.k === 'hearth') {
        const o0 = P(x + w * 0.25, y1, 0), o1 = P(x + w * 0.75, y1, 0);
        poly(ctx, [o0, o1, { x: o1.x, y: o1.y - 18 }, { x: o0.x, y: o0.y - 18 }], '#1a1008');
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = ['#ff4010', '#ff9020', '#ffe070'][i];
          const mx = (o0.x + o1.x) / 2, my = (o0.y + o1.y) / 2;
          ctx.beginPath();
          ctx.moveTo(mx - 9 + i * 3, my);
          ctx.quadraticCurveTo(mx + fl, my - 17 + i * 4, mx + 9 - i * 3, my);
          ctx.fill();
        }
        // komin do sufitu
        box(ctx, x + w * 0.2, y, x1 - w * 0.2, y + h * 0.6, hz, f.house.hgt, '#5a5450');
      } else {
        // żarzące się węgle i okap
        const top = [P(x + 0.15, y + 0.15, hz), P(x1 - 0.15, y + 0.15, hz), P(x1 - 0.15, y1 - 0.15, hz), P(x + 0.15, y1 - 0.15, hz)];
        poly(ctx, top, `rgba(255,${100 + Math.sin(G.time * 5) * 40},20,0.95)`);
        ctx.globalCompositeOperation = 'lighter';
        poly(ctx, top, `rgba(255,200,80,${0.3 + Math.sin(G.time * 9) * 0.15})`);
        ctx.globalCompositeOperation = 'source-over';
        box(ctx, x + w * 0.25, y + 0.05, x1 - w * 0.25, y + h * 0.5, f.house.hgt - 18, f.house.hgt, '#4a4440');
        if (Math.random() < 0.25) G.particles.push({ x: x + w / 2 + (Math.random() - 0.5) * 0.6, y: y + h / 2, z: hz + 2, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, vz: 40, g: -10, life: 0.7, t: 0, color: '#ffb040', size: 2, add: true });
      }
      break;
    }
    case 'anvil':
      box(ctx, x + w * 0.3, y + h * 0.2, x1 - w * 0.3, y1 - h * 0.2, 0, 4, '#5a3a20');
      box(ctx, x + w * 0.35, y + h * 0.25, x1 - w * 0.35, y1 - h * 0.25, 4, 10, '#3a3a3e');
      box(ctx, x, y + h * 0.1, x1, y1 - h * 0.1, 10, 15, '#5a5a62');
      break;
    case 'bench':
      box(ctx, x, y, x1, y1, 0, 15, '#6a4a2a');
      for (let i = 0; i < 3; i++) {
        const t0 = P(x + w * 0.5, y + h * (0.2 + i * 0.3), 15);
        ctx.fillStyle = ['#8a8a92', '#5a3a20', '#9a9aa2'][i];
        ctx.fillRect(t0.x - 6, t0.y - 2, 12, 2.5);
      }
      break;
    case 'rack': {
      box(ctx, x, y, x1, y1, 30, 34, '#5a3a20');
      for (let i = 0; i < 5; i++) {
        const xx = x + w * (0.12 + i * 0.19);
        const b0 = P(xx, y + h * 0.7, 4), b1 = P(xx, y + h * 0.7, 44);
        ctx.lineWidth = 2.5;
        plank(ctx, b0, b1, i % 2 ? '#b8bcc8' : '#8a6a3a');
        ctx.lineWidth = 1;
        ctx.fillStyle = '#c9a94a';
        ctx.fillRect(b1.x - 4, b1.y + 8, 8, 2);
      }
      break;
    }
    case 'shelf': {
      const cols = ['#8a3030', '#3a6a3a', '#c0a060', '#4a5a8a', '#e0d8c8'];
      for (const z of [14, 28, 42]) {
        box(ctx, x, y, x1, y1, z, z + 2.5, '#5a3a20');
        const n = Math.round(Math.max(w, h) * 4);
        for (let i = 0; i < n; i++) {
          const tt = (i + 0.5) / n;
          const it = P(f.side ? x + w / 2 : x + w * tt, f.side ? y + h * tt : y + h / 2, z + 2.5);
          ctx.fillStyle = cols[(i * 3 + z) % cols.length];
          ctx.fillRect(it.x - 2, it.y - 7, 4, 7);
        }
      }
      break;
    }
    case 'counter': {
      box(ctx, x, y, x1, y1, 0, 20, '#5a3a20');
      box(ctx, x - 0.05, y - 0.05, x1 + 0.05, y1 + 0.05, 20, 23, '#7a5030');
      for (let i = 0; i < 4; i++) {
        const m = P(x + w * (0.15 + i * 0.22), y + h * 0.5, 23);
        ctx.fillStyle = i % 2 ? '#8a8070' : '#a08a50';
        ctx.fillRect(m.x - 2.5, m.y - 6, 5, 6);
      }
      break;
    }
  }
  ctx.globalAlpha = 1;
}
