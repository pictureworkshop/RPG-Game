// Łup: nagrody za potwory, przedmioty na ziemi, kapliczki i skrzynie
import { G } from './state.js';
import { generateItem, itemValue } from './items.js';
import { gainXp, INV_SIZE } from './player.js';
import { monsterDeathExplode } from './monsters.js';
import { burst, popup, vfx, heal } from './combat.js';
import { zoneLevel, randomFreeNear } from './world.js';
import { rand, randi, chance, pick, dist } from './util.js';
import { sfx } from './audio.js';

export function onMonsterDeath(m, src) {
  const p = G.player;
  burst(m.x, m.y, 14, { color: [m.color, '#5a0a0a', '#8a1a1a'], speed: 2.2, up: 50, life: 0.7, size: 3.5, add: false });
  if (m.explosive) monsterDeathExplode(m);
  if (m.summoned && !m.boss) { /* przywołańce: mniej łupu */ }
  if (!p) return;
  p.save.kills++;
  // doświadczenie
  const rx = { normal: 1, magic: 2.5, rare: 6, boss: 45 }[m.rarity];
  const diff = p.save.level - m.level;
  let pen = 1;
  if (diff > 5) pen = Math.max(0.1, 1 - (diff - 5) * 0.12);
  else if (diff < -3) pen = Math.min(1.4, 1 + (-diff - 3) * 0.05);
  const xp = (8 + m.level * 4.5) * (m.def.xp || 1) * rx * pen * (m.summoned ? 0.3 : 1);
  gainXp(p, xp);
  const M = p.stats.mods;
  if (M.lifeOnKill) heal(p, M.lifeOnKill);
  if (M.manaOnKill && p.stats.resource === 'mana') p.res = Math.min(p.maxRes, p.res + M.manaOnKill);
  if (p.stats.resource === 'rage') p.res = Math.min(p.maxRes, p.res + 3);
  // mikstury
  if (chance(m.rarity === 'normal' ? 0.07 : 0.3) && p.save.potions.charges < p.save.potions.max) {
    p.save.potions.charges++;
    popup(p.x, p.y, '+1 mikstura', '#ff8080', 12);
  }
  // łup
  const mf = p.stats.magicFind || 0;
  const ilvl = m.level;
  let nItems = 0;
  if (m.rarity === 'boss') nItems = randi(4, 6);
  else if (m.rarity === 'rare') nItems = randi(1, 3);
  else if (m.rarity === 'magic') nItems = chance(0.45) ? 1 : 0;
  else nItems = chance(0.1) ? 1 : 0;
  if (m.summoned) nItems = chance(0.03) ? 1 : 0;
  for (let i = 0; i < nItems; i++) {
    let rarity;
    if (m.rarity === 'boss') rarity = i === 0 ? (chance(0.35) ? 'unique' : 'rare') : chance(0.55) ? 'rare' : 'magic';
    else if (m.rarity === 'rare' && i === 0) rarity = chance(0.05) ? 'unique' : chance(0.5) ? 'rare' : 'magic';
    const it = generateItem(ilvl, { mf, cls: p.save.cls, rarity });
    dropItem(it, m.x, m.y);
  }
  // złoto
  const gChance = m.rarity === 'normal' ? 0.35 : 1;
  if (chance(gChance)) {
    const amt = Math.round((3 + m.level * 1.6) * rand(0.6, 1.4) * rx * (1 + (p.stats.goldFind || 0) / 100));
    dropGold(amt, m.x, m.y);
  }
  if (m.boss) {
    G.bossState[m.boss.id] = { alive: false, respawnAt: G.time + 300 };
    p.save.bossKills[m.boss.id] = (p.save.bossKills[m.boss.id] || 0) + 1;
    G.notify && G.notify(`Pokonano: ${m.name}!`, 'level');
    G.shake = 0.4;
    burst(m.x, m.y, 80, { color: ['#ffd860', '#ff8030', '#ffffff'], speed: 5, up: 150, life: 1.4, size: 4 });
    p.save.skillPoints += 1;
    G.notify && G.notify('Nagroda za bossa: +1 punkt umiejętności', 'good');
  }
}

export function dropItem(it, x, y) {
  const pos = randomFreeNear(x, y, 1.4, 10) || { x, y };
  G.groundItems.push({ item: it, x: pos.x, y: pos.y, t: 0 });
  setTimeout(() => sfx({ unique: 'drop_unique', rare: 'drop_rare', magic: 'drop_magic' }[it.rarity] || 'drop', pos), 280);
  if (it.rarity === 'unique' || it.rarity === 'rare') {
    vfx({ vis: 'beam', x: pos.x, y: pos.y, life: 2.5, color: it.rarity === 'unique' ? '#e8862a' : '#ffe066' });
  }
}

export function dropGold(amt, x, y) {
  const pos = randomFreeNear(x, y, 1.2, 10) || { x, y };
  G.groundItems.push({ gold: amt, x: pos.x, y: pos.y, t: 0 });
}

export function firstFreeInv(save) {
  return save.inv.findIndex((s) => !s);
}

export function pickup(p, gi) {
  if (gi.gold) {
    p.save.gold += gi.gold;
    popup(gi.x, gi.y, `+${gi.gold} zł`, '#ffd84a', 13);
    sfx('coins', null, { n: Math.min(7, 2 + Math.floor(Math.log2(gi.gold + 1) / 2)) });
    G.groundItems = G.groundItems.filter((g) => g !== gi);
    return true;
  }
  const idx = firstFreeInv(p.save);
  if (idx < 0) {
    G.notify && G.notify('Ekwipunek jest pełny!', 'warn');
    return false;
  }
  p.save.inv[idx] = gi.item;
  sfx('pickup');
  G.groundItems = G.groundItems.filter((g) => g !== gi);
  G.onInvChange && G.onInvChange();
  return true;
}

export function updateGroundItems(dt) {
  const p = G.player;
  for (const g of G.groundItems) g.t += dt;
  // automatyczne zbieranie złota
  if (p && !p.dead) {
    for (const g of G.groundItems.slice()) {
      if (g.gold && dist(g.x, g.y, p.x, p.y) < 1.3) pickup(p, g);
    }
  }
  // limit i czyszczenie bardzo odległych
  if (G.groundItems.length > 250) G.groundItems.splice(0, G.groundItems.length - 250);
  if (p) G.groundItems = G.groundItems.filter((g) => dist(g.x, g.y, p.x, p.y) < 120);
}

// ---------- kapliczki i skrzynie ----------
const SHRINES = [
  { name: 'Kapliczka Gniewu', mods: { dmgPct: 50 }, color: '#ff5040', desc: '+50% obrażeń' },
  { name: 'Kapliczka Kamienia', mods: { armorPct: 100, dr: 15 }, color: '#c0a070', desc: '+100% pancerza, +15% redukcji obrażeń' },
  { name: 'Kapliczka Wiatru', mods: { moveSpeed: 30, atkSpeed: 20, castSpeed: 20 }, color: '#80ffc0', desc: '+30% ruchu, +20% szybkości ataku i czarów' },
  { name: 'Kapliczka Mądrości', mods: { xpPct: 50 }, color: '#80a0ff', desc: '+50% doświadczenia' },
  { name: 'Kapliczka Fortuny', mods: { magicFind: 75, goldFind: 100 }, color: '#ffd840', desc: '+75% rzadkości przedmiotów, +100% złota' },
];

export function shrineType(d) {
  return SHRINES[Math.floor(d.v * SHRINES.length)];
}

export function interactDecor(p, d) {
  if (G.usedDecor.has(d.id)) return;
  G.usedDecor.add(d.id);
  if (d.k === 'shrine') {
    const s = shrineType(d);
    p.shrine = { name: s.name, mods: s.mods, t: 90, max: 90, color: s.color };
    p.recalc();
    G.notify && G.notify(`${s.name}: ${s.desc} na 90 s`, 'good');
    burst(d.x, d.y, 50, { color: [s.color, '#ffffff'], speed: 3, up: 140, life: 1.1, size: 3.5 });
    sfx('shrine');
  } else if (d.k === 'chest') {
    const lvl = zoneLevel(d.x, d.y);
    const n = randi(1, 3);
    for (let i = 0; i < n; i++) dropItem(generateItem(lvl, { mf: (p.stats.magicFind || 0) + 50, cls: p.save.cls }), d.x, d.y);
    dropGold(Math.round((10 + lvl * 4) * rand(0.8, 1.5)), d.x, d.y);
    burst(d.x, d.y, 30, { color: ['#ffd860', '#c08030'], speed: 3, up: 90, life: 0.8, size: 3 });
    sfx('chest', d);
    G.notify && G.notify('Otwarto skrzynię', 'good');
  }
}

export function sellValue(it) {
  return itemValue(it);
}
export { INV_SIZE };
