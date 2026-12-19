// Panele: postać, ekwipunek, umiejętności, kupiec, skrytka, teleporty, menu
import { G } from '../state.js';
import { $, showTooltip, hideTooltip, itemTooltipHTML, compareTooltipHTML, skillTooltipHTML, itemIconHTML, notify } from './hud.js';
import { CLASSES, ATTR_NAMES, RES_NAMES } from '../data/classes.js';
import { SKILLS, SLOT_KEYS } from '../data/skills.js';
import { SLOTS, SLOT_NAMES, BASES } from '../data/items.js';
import { canEquip, slotMatches, generateItem, itemValue, baseAllowedFor } from '../items.js';
import { skillParams, calcDamage, xpForLevel } from '../stats.js';
import { INV_W, INV_SIZE, teleportTo, respawn } from '../player.js';
import { WAYPOINTS, zoneLevel } from '../world.js';
import { dropItem } from '../loot.js';
import { esc, fmt, randi } from '../util.js';
import { openTree, closeTree } from './tree.js';
import { sfx, SETTINGS, saveSettings } from '../audio.js';
import { openMap, closeMap } from './map.js';

export const STASH_SIZE = 12 * 8;
const LEFT = ['char', 'skills', 'vendor', 'stash'];

export function initPanels() {
  G.togglePanel = togglePanel;
  G.refreshPanels = refresh;
  G.onInvChange = () => refresh();
  $('#topbtns').innerHTML = [
    ['char', 'Postać', 'C'], ['inv', 'Ekwipunek', 'I'], ['skills', 'Umiejętności', 'K'], ['tree', 'Drzewo pasywne', 'P'], ['map', 'Mapa', 'M'], ['menu', 'Menu', 'Esc'],
  ].map(([id, n, k]) => `<button data-p="${id}" title="${n} (${k})">${n}<small>${k}</small><i></i></button>`).join('') + '<span id="gold-hud"></span>';
  for (const b of document.querySelectorAll('#topbtns button')) b.addEventListener('click', () => togglePanel(b.dataset.p));
  document.addEventListener('mousemove', (e) => {
    const c = $('#cursor-item');
    if (G.cursorItem) {
      c.style.left = e.clientX + 6 + 'px';
      c.style.top = e.clientY + 6 + 'px';
    }
  });
}

export function anyOpen() {
  return G.ui.panels.size > 0;
}

export function togglePanel(name, force) {
  const open = G.ui.panels.has(name);
  const want = force !== undefined ? force : !open;
  if (want !== open && name !== 'menu' && name !== 'waypoints') sfx(want ? 'open' : 'close');
  if (name === 'menu') { want ? openMenu() : closeMenu(); return; }
  if (name === 'tree') { if (want) { closeAll(); G.ui.panels.add('tree'); openTree(); } else { G.ui.panels.delete('tree'); closeTree(); } return; }
  if (name === 'map') { if (want) { G.ui.panels.add('map'); openMap(); } else { G.ui.panels.delete('map'); closeMap(); } return; }
  if (want) {
    if (LEFT.includes(name)) for (const l of LEFT) G.ui.panels.delete(l);
    G.ui.panels.add(name);
    if (name === 'vendor' || name === 'stash') G.ui.panels.add('inv');
  } else {
    G.ui.panels.delete(name);
    if (name === 'inv' && G.cursorItem) returnCursorItem();
  }
  hideTooltip();
  refresh();
}

export function closeAll() {
  for (const n of [...G.ui.panels]) togglePanel(n, false);
  G.ui.panels.clear();
  closeTree();
  closeMap();
  closeMenu();
  hideTooltip();
  refresh();
}

export function refresh() {
  const host = $('#panels');
  const ps = G.ui.panels;
  const p = G.player;
  if (!p) { host.innerHTML = ''; return; }
  let html = '';
  if (ps.has('char')) html += charPanel(p);
  if (ps.has('skills')) html += skillsPanel(p);
  if (ps.has('vendor')) html += vendorPanel(p);
  if (ps.has('stash')) html += stashPanel(p);
  if (ps.has('inv')) html += invPanel(p);
  if (ps.has('waypoints')) html += wpPanel(p);
  host.innerHTML = html;
  bind(host, p);
  renderCursor();
}

// ---------- PANEL POSTACI ----------
function charPanel(p) {
  const s = p.save, S = p.stats, C = CLASSES[s.cls];
  const row = (k, v, cls = '') => `<div class="srow ${cls}"><span>${k}</span><b>${v}</b></div>`;
  const ev = Math.min(75, (S.evasion / (S.evasion + 40 + 16 * s.level)) * 100);
  const armRed = Math.min(85, (S.armor / (S.armor + 5 * (8 * (1 + 0.085 * (s.level - 1) + 0.0042 * (s.level - 1) ** 2)))) * 100);
  const basic = s.bar[0] ? calcDamage(p, skillParams(p, s.bar[0])) : null;
  let h = `<div class="panel left" id="p-char"><div class="ph">Postać<button class="x" data-close="char">✕</button></div>
  <div class="char-head"><div class="cname">${esc(s.name)}</div><div class="csub">${C.race} • ${C.name} • poziom ${s.level}</div>
  <div class="xpl">Doświadczenie: ${fmt(s.xp)} / ${fmt(xpForLevel(s.level))}</div></div>
  <div class="sect">Atrybuty ${s.attrPoints ? `<span class="pts">${s.attrPoints} pkt do rozdania</span>` : ''}</div>`;
  const desc = { str: '+0.5 życia, +0.8 pancerza', dex: '+1.5 uniku, +0.02% szansy kryt.', int: '+1.2 many, +0.08% odporności', vit: '+4 życia' };
  for (const a of ['str', 'dex', 'int', 'vit']) {
    const prim = C.primary === a ? ' <em title="Atrybut główny: +0.25% obrażeń za punkt">★</em>' : '';
    h += `<div class="attr"><span>${ATTR_NAMES[a]}${prim}<small>${desc[a]}</small></span><b>${Math.round(S[a])}</b>${s.attrPoints ? `<button data-attr="${a}" title="Shift: +5">+</button>` : ''}</div>`;
  }
  h += `<div class="sect">Obrona</div>`;
  h += row('Życie', `${Math.ceil(p.hp)} / ${p.maxHp}`);
  h += row(RES_NAMES[S.resource], `${Math.floor(p.res)} / ${p.maxRes}`);
  h += row('Regeneracja życia', `${S.lifeRegen.toFixed(1)}/s`);
  if (S.resource === 'mana') h += row('Regeneracja many', `${S.resRegen.toFixed(1)}/s`);
  h += row('Pancerz', `${S.armor} <small>(~${armRed.toFixed(0)}% red. fiz.)</small>`);
  h += row('Unik', `${S.evasion} <small>(${ev.toFixed(0)}% szansy)</small>`);
  if (S.block) h += row('Blok', `${S.block.toFixed(0)}%`);
  if (S.dr) h += row('Redukcja obrażeń', `${S.dr.toFixed(0)}%`);
  const resCol = (v) => (v >= 75 ? 'max' : v < 0 ? 'neg' : '');
  h += row('Odp. na ogień', `${Math.round(S.resRaw.fire)}%`, 'res-f ' + resCol(S.resRaw.fire));
  h += row('Odp. na zimno', `${Math.round(S.resRaw.cold)}%`, 'res-c ' + resCol(S.resRaw.cold));
  h += row('Odp. na błyskawice', `${Math.round(S.resRaw.light)}%`, 'res-l ' + resCol(S.resRaw.light));
  h += `<div class="sect">Atak</div>`;
  if (basic) h += row(`${SKILLS[s.bar[0]].name} (LPM)`, `${fmt(basic.total[0])}–${fmt(basic.total[1])}`);
  if (basic) h += row('Szansa kryt. / mnożnik', `${basic.critChance.toFixed(1)}% / ×${basic.critMult.toFixed(2)}`);
  h += row('Broń', `${S.weapon.min}–${S.weapon.max} • ${S.weapon.aps.toFixed(2)} at/s`);
  h += row('Szybkość ataku', `+${Math.round((S.atkMult - 1) * 100)}%`);
  h += row('Szybkość czarów', `+${Math.round((S.castMult - 1) * 100)}%`);
  h += row('Szybkość ruchu', `+${Math.round((S.moveMult - 1) * 100)}%`);
  if (S.cdr) h += row('Skrócenie odnowienia', `${S.cdr.toFixed(0)}%`);
  if (S.skillLevels) h += row('Poziom umiejętności', `+${S.skillLevels}`);
  h += `<div class="sect">Inne</div>`;
  if (S.magicFind) h += row('Rzadkość przedmiotów', `+${S.magicFind}%`);
  if (S.goldFind) h += row('Znajdowane złoto', `+${S.goldFind}%`);
  h += row('Zabójstwa / śmierci', `${s.kills} / ${s.deaths}`);
  h += row('Czas gry', `${Math.floor(s.playTime / 3600)} h ${Math.floor((s.playTime % 3600) / 60)} min`);
  h += row('Pokonani bossowie', `${Object.keys(s.bossKills).length} / 6`);
  h += `</div>`;
  return h;
}

// ---------- EKWIPUNEK ----------
function invPanel(p) {
  const s = p.save;
  let h = `<div class="panel right" id="p-inv"><div class="ph">Ekwipunek<button class="x" data-close="inv">✕</button></div><div class="doll"><canvas id="inv-preview" width="220" height="420"></canvas>`;
  for (const sl of SLOTS) {
    const it = s.equip[sl];
    h += `<div class="eq eq-${sl}" data-eq="${sl}">${it ? itemIconHTML(it) : `<span class="ph-name">${SLOT_NAMES[sl]}</span>`}</div>`;
  }
  h += `</div><div class="invgrid" style="grid-template-columns:repeat(${INV_W}, 1fr)">`;
  for (let i = 0; i < INV_SIZE; i++) {
    const it = s.inv[i];
    h += `<div class="cell" data-inv="${i}">${it ? itemIconHTML(it) : ''}</div>`;
  }
  h += `</div><div class="invfoot"><span class="gold">💰 ${fmt(s.gold)} zł</span><span class="hint">LPM: podnieś/połóż • PPM: załóż/zdejmij • Ctrl+klik: sprzedaj/przenieś</span></div></div>`;
  return h;
}

// ---------- UMIEJĘTNOŚCI ----------
function skillsPanel(p) {
  const s = p.save;
  let h = `<div class="panel left wide" id="p-skills"><div class="ph">Umiejętności<button class="x" data-close="skills">✕</button></div>
  <div class="sk-pts">${s.skillPoints ? `<span class="pts">${s.skillPoints} punktów umiejętności</span>` : 'Brak wolnych punktów — zdobywasz 1 na poziom.'}</div>`;
  for (const id of p.cls.skills) {
    const d = SKILLS[id];
    const sk = s.skills[id] || { rank: 0, upg: -1 };
    const locked = s.level < d.unlock;
    const canRank = !locked && s.skillPoints > 0 && sk.rank < 20;
    h += `<div class="skrow ${locked ? 'locked' : ''}" data-skill="${id}">
      <div class="skic" style="background:radial-gradient(circle at 35% 30%, ${d.color}, #111 85%)">${d.icon}</div>
      <div class="skinfo"><b>${esc(d.name)}</b> <small>${locked ? `Poziom ${d.unlock}` : `Ranga ${sk.rank}/20`}</small><div class="skdesc">${esc(d.desc)}</div>`;
    if (sk.rank > 0) {
      h += `<div class="skslots">Przypisz: ${SLOT_KEYS.map((k, i) => `<button data-assign="${id}" data-slot="${i}" class="${s.bar[i] === id ? 'on' : ''}">${k}</button>`).join('')}</div>`;
      if (d.upgrades) {
        if (sk.rank >= 5) h += `<div class="skupg">${d.upgrades.map((u, i) => `<button data-upg="${id}" data-i="${i}" class="${sk.upg === i ? 'on' : ''}" title="${esc(u.desc)}">${esc(u.name)}</button>`).join('')}</div>`;
        else h += `<div class="skupg dim">Ulepszenie dostępne od rangi 5</div>`;
      }
    }
    h += `</div>${canRank ? `<button class="plus" data-rank="${id}">${sk.rank ? '+' : 'Naucz'}</button>` : ''}</div>`;
  }
  h += `</div>`;
  return h;
}

// ---------- KUPIEC ----------
function ensureVendor(p) {
  const v = G.vendor;
  if (v && v.lvl === p.save.level && G.time < v.refreshAt) return v;
  const stock = [];
  for (let i = 0; i < 14; i++) {
    const it = generateItem(p.save.level, { cls: p.save.cls, rarity: Math.random() < 0.25 ? 'rare' : 'magic' });
    if (it.rarity === 'unique') continue;
    stock.push(it);
  }
  G.vendor = { stock, lvl: p.save.level, refreshAt: G.time + 600 };
  return G.vendor;
}
const buyPrice = (it) => itemValue(it) * 4;
const potionCost = (p) => 80 * Math.pow(2, p.save.potions.max - 4);
const gambleCost = (p) => 25 + p.save.level * 12;
const attrResetCost = (p) => 40 * p.save.level;

function vendorPanel(p) {
  const v = ensureVendor(p);
  const s = p.save;
  let h = `<div class="panel left" id="p-vendor"><div class="ph">Kupiec Aldric<button class="x" data-close="vendor">✕</button></div>
  <div class="vend-intro">„Najlepszy towar od tej strony Popielnych Pustkowi!”</div>
  <div class="sect">Na sprzedaż</div><div class="vgrid">`;
  v.stock.forEach((it, i) => { h += `<div class="cell" data-buy="${i}">${itemIconHTML(it)}</div>`; });
  h += `</div><div class="sect">Usługi</div><div class="services">`;
  if (s.potions.max < 8) h += `<button data-svc="potion">Większy pas mikstur (${s.potions.max}→${s.potions.max + 1}) — ${potionCost(p)} zł</button>`;
  h += `<button data-svc="attr">Reset atrybutów — ${attrResetCost(p)} zł</button>`;
  h += `<button data-svc="sellnormal">Sprzedaj wszystkie zwykłe przedmioty</button></div>`;
  h += `<div class="sect">Hazard — ${gambleCost(p)} zł <small>(losowy przedmiot, większa szansa na rzadkie)</small></div><div class="gamble">`;
  const gs = [['weapon', '⚔ Broń'], ['offhand', '🛡 2. ręka'], ['helm', '⛑ Hełm'], ['chest', '🥋 Zbroja'], ['gloves', '🧤 Rękawice'], ['boots', '🥾 Buty'], ['belt', '➰ Pas'], ['amulet', '📿 Amulet'], ['ring', '💍 Pierścień']];
  h += gs.map(([k, n]) => `<button data-gamble="${k}">${n}</button>`).join('');
  h += `</div><div class="hint">Ctrl+klik lub PPM na przedmiocie w ekwipunku = sprzedaż</div></div>`;
  return h;
}

// ---------- SKRYTKA ----------
function stashPanel() {
  let h = `<div class="panel left" id="p-stash"><div class="ph">Skrytka (wspólna dla postaci)<button class="x" data-close="stash">✕</button></div><div class="invgrid stash" style="grid-template-columns:repeat(12, 1fr)">`;
  for (let i = 0; i < STASH_SIZE; i++) {
    const it = G.stash[i];
    h += `<div class="cell" data-stash="${i}">${it ? itemIconHTML(it) : ''}</div>`;
  }
  h += `</div><div class="hint">Ctrl+klik przenosi między skrytką a ekwipunkiem</div></div>`;
  return h;
}

// ---------- TELEPORTY ----------
function wpPanel(p) {
  let h = `<div class="panel center" id="p-wp"><div class="ph">Kamień Teleportacji<button class="x" data-close="waypoints">✕</button></div><div class="wplist">`;
  for (const w of WAYPOINTS) {
    const known = p.save.waypoints.includes(w.id);
    h += `<button data-wp="${w.id}" ${known ? '' : 'disabled'}>${known ? esc(w.name) : '??? (nieodkryty)'}<small>poz. ${zoneLevel(w.x, w.y)}</small></button>`;
  }
  h += `</div></div>`;
  return h;
}

// ---------- obsługa zdarzeń ----------
function bind(host, p) {
  const s = p.save;
  host.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => togglePanel(b.dataset.close, false)));
  host.querySelectorAll('[data-attr]').forEach((b) => b.addEventListener('click', (e) => {
    const n = Math.min(s.attrPoints, e.shiftKey ? 5 : 1);
    s.attrs[b.dataset.attr] += n;
    s.attrPoints -= n;
    p.recalc();
    refresh();
  }));
  // ekwipunek
  host.querySelectorAll('[data-inv]').forEach((c) => {
    const i = +c.dataset.inv;
    c.addEventListener('mouseenter', () => {
      const it = s.inv[i];
      if (!it) return;
      const opts = G.ui.panels.has('vendor') ? { price: itemValue(it), priceLabel: 'Sprzedaż' } : {};
      showTooltip(compareTooltipHTML(it, opts), c);
    });
    c.addEventListener('mouseleave', hideTooltip);
    c.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const it = s.inv[i];
      if (e.button === 2) {
        if (G.ui.panels.has('vendor') && it) return sell(p, i);
        if (it) return quickEquip(p, i);
        return;
      }
      if (e.ctrlKey && it) {
        if (G.ui.panels.has('vendor')) return sell(p, i);
        if (G.ui.panels.has('stash')) {
          const j = G.stash.findIndex((x) => !x);
          if (j < 0) return notify('Skrytka jest pełna', 'warn');
          G.stash[j] = it; s.inv[i] = null; G.saveGame && G.saveGame(); return refresh();
        }
      }
      // podnieś / połóż
      const cur = G.cursorItem;
      if (cur) { s.inv[i] = cur.item; G.cursorItem = it ? { item: it } : null; sfx('pickup', null, { vol: 0.7 }); }
      else if (it) { G.cursorItem = { item: it }; s.inv[i] = null; sfx('pickup', null, { vol: 0.7, pitch: 1.2 }); }
      hideTooltip();
      refresh();
    });
  });
  host.querySelectorAll('[data-eq]').forEach((c) => {
    const sl = c.dataset.eq;
    c.addEventListener('mouseenter', () => {
      const it = s.equip[sl];
      if (it) showTooltip(itemTooltipHTML(it, { hint: 'PPM: zdejmij' }), c, 'left');
    });
    c.addEventListener('mouseleave', hideTooltip);
    c.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const it = s.equip[sl];
      if (e.button === 2) {
        if (!it) return;
        const j = s.inv.findIndex((x) => !x);
        if (j < 0) return notify('Ekwipunek jest pełny', 'warn');
        s.inv[j] = it; delete s.equip[sl];
        sfx('pickup');
        p.recalc(); hideTooltip(); return refresh();
      }
      const cur = G.cursorItem;
      if (cur) {
        if (!slotMatches(cur.item, sl)) return notify('Ten przedmiot nie pasuje do tego miejsca', 'warn');
        const errs = canEquip(s, cur.item);
        if (errs.length) return notify(errs[0], 'warn');
        if (!handleTwoHand(p, cur.item)) return;
        s.equip[sl] = cur.item;
        G.cursorItem = it ? { item: it } : null;
        sfx('equip');
      } else if (it) {
        G.cursorItem = { item: it };
        delete s.equip[sl];
        sfx('pickup', null, { pitch: 1.2 });
      }
      p.recalc(); hideTooltip(); refresh();
    });
  });
  // skrytka
  host.querySelectorAll('[data-stash]').forEach((c) => {
    const i = +c.dataset.stash;
    c.addEventListener('mouseenter', () => { const it = G.stash[i]; if (it) showTooltip(compareTooltipHTML(it), c); });
    c.addEventListener('mouseleave', hideTooltip);
    c.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const it = G.stash[i];
      if ((e.ctrlKey || e.button === 2) && it) {
        const j = s.inv.findIndex((x) => !x);
        if (j < 0) return notify('Ekwipunek jest pełny', 'warn');
        s.inv[j] = it; G.stash[i] = null; hideTooltip(); G.saveGame && G.saveGame(); return refresh();
      }
      const cur = G.cursorItem;
      if (cur) { G.stash[i] = cur.item; G.cursorItem = it ? { item: it } : null; sfx('pickup', null, { vol: 0.7 }); }
      else if (it) { G.cursorItem = { item: it }; G.stash[i] = null; sfx('pickup', null, { vol: 0.7, pitch: 1.2 }); }
      hideTooltip(); G.saveGame && G.saveGame(); refresh();
    });
  });
  // umiejętności
  host.querySelectorAll('.skrow').forEach((r) => {
    r.addEventListener('mouseenter', () => showTooltip(skillTooltipHTML(p, r.dataset.skill), r));
    r.addEventListener('mouseleave', hideTooltip);
  });
  host.querySelectorAll('[data-rank]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const id = b.dataset.rank;
    if (s.skillPoints <= 0) return;
    const sk = s.skills[id] || (s.skills[id] = { rank: 0, upg: -1 });
    sk.rank++;
    s.skillPoints--;
    sfx('skillup');
    if (sk.rank === 1) {
      const free = s.bar.indexOf(null);
      if (free >= 0) s.bar[free] = id;
      notify(`Nauczono: ${SKILLS[id].name}`, 'good');
    }
    if (sk.rank === 5) notify(`${SKILLS[id].name}: wybierz ulepszenie!`, 'good');
    refresh();
  }));
  host.querySelectorAll('[data-assign]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const id = b.dataset.assign, i = +b.dataset.slot;
    for (let k = 0; k < s.bar.length; k++) if (s.bar[k] === id) s.bar[k] = null;
    s.bar[i] = id;
    refresh();
  }));
  host.querySelectorAll('[data-upg]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    s.skills[b.dataset.upg].upg = +b.dataset.i;
    sfx('passive');
    refresh();
  }));
  // kupiec
  host.querySelectorAll('[data-buy]').forEach((c) => {
    const i = +c.dataset.buy;
    c.addEventListener('mouseenter', () => { const it = G.vendor.stock[i]; if (it) showTooltip(compareTooltipHTML(it, { price: buyPrice(it) }), c); });
    c.addEventListener('mouseleave', hideTooltip);
    c.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const it = G.vendor.stock[i];
      if (!it) return;
      const pr = buyPrice(it);
      if (s.gold < pr) return notify('Za mało złota', 'warn');
      const j = s.inv.findIndex((x) => !x);
      if (j < 0) return notify('Ekwipunek jest pełny', 'warn');
      s.gold -= pr; s.inv[j] = it; G.vendor.stock.splice(i, 1);
      sfx('coins', null, { n: 4 });
      hideTooltip(); refresh();
    });
  });
  host.querySelectorAll('[data-svc]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.svc;
    if (k === 'potion') {
      const c = potionCost(p);
      if (s.gold < c) return notify('Za mało złota', 'warn');
      s.gold -= c; s.potions.max++; s.potions.charges = s.potions.max; s.potions.lvl++;
      notify('Pas mikstur powiększony!', 'good');
      sfx('potion');
    } else if (k === 'attr') {
      const c = attrResetCost(p);
      if (s.gold < c) return notify('Za mało złota', 'warn');
      const tot = s.attrs.str + s.attrs.dex + s.attrs.int + s.attrs.vit;
      if (!tot) return notify('Nie masz rozdanych atrybutów', 'warn');
      s.gold -= c; s.attrPoints += tot; s.attrs = { str: 0, dex: 0, int: 0, vit: 0 }; p.recalc();
      notify(`Zwrócono ${tot} punktów atrybutów`, 'good');
    } else if (k === 'sellnormal') {
      let n = 0, g = 0;
      for (let i = 0; i < s.inv.length; i++) if (s.inv[i] && s.inv[i].rarity === 'normal') { g += itemValue(s.inv[i]); s.inv[i] = null; n++; }
      s.gold += g;
      if (n) sfx('coins', null, { n: 6 });
      notify(n ? `Sprzedano ${n} przedmiotów za ${g} zł` : 'Brak zwykłych przedmiotów', n ? 'good' : 'warn');
    }
    refresh();
  }));
  host.querySelectorAll('[data-gamble]').forEach((b) => b.addEventListener('click', () => {
    const c = gambleCost(p);
    if (s.gold < c) return notify('Za mało złota', 'warn');
    const j = s.inv.findIndex((x) => !x);
    if (j < 0) return notify('Ekwipunek jest pełny', 'warn');
    const slot = b.dataset.gamble;
    let bases = Object.keys(BASES).filter((k) => BASES[k].slot === slot);
    const own = bases.filter((k) => baseAllowedFor(k, s.cls));
    if (own.length) bases = own;
    const base = bases[randi(0, bases.length - 1)];
    const r = Math.random();
    const rarity = r < 0.025 ? 'unique' : r < 0.3 ? 'rare' : 'magic';
    let it = generateItem(s.level + randi(0, 2), { base, rarity });
    if (!it) it = generateItem(s.level, { base, rarity: 'rare' });
    s.gold -= c; s.inv[j] = it;
    sfx('coins', null, { n: 3 });
    sfx({ unique: 'drop_unique', rare: 'drop_rare', magic: 'drop_magic' }[it.rarity] || 'drop');
    notify(`Hazard: ${it.name}`, it.rarity === 'unique' ? 'level' : 'good');
    refresh();
  }));
  host.querySelectorAll('[data-wp]').forEach((b) => b.addEventListener('click', () => {
    const w = WAYPOINTS.find((x) => x.id === b.dataset.wp);
    togglePanel('waypoints', false);
    teleportTo(p, w);
    G.saveGame && G.saveGame();
  }));
  host.querySelectorAll('.panel').forEach((el) => el.addEventListener('contextmenu', (e) => e.preventDefault()));
}

function handleTwoHand(p, it) {
  const s = p.save;
  if (it.slot === 'weapon' && it.weapon && it.weapon.hands === 2 && s.equip.offhand) {
    const allow = BASES[it.base].allowOff || [];
    if (!allow.includes(s.equip.offhand.base)) {
      const j = s.inv.findIndex((x) => !x);
      if (j < 0) { notify('Brak miejsca na przedmiot z drugiej ręki', 'warn'); return false; }
      s.inv[j] = s.equip.offhand;
      delete s.equip.offhand;
    }
  }
  return true;
}

function quickEquip(p, i) {
  const s = p.save;
  const it = s.inv[i];
  const errs = canEquip(s, it);
  if (errs.length) return notify(errs[0], 'warn');
  let slot = it.slot;
  if (slot === 'ring') slot = !s.equip.ring1 ? 'ring1' : !s.equip.ring2 ? 'ring2' : 'ring1';
  s.inv[i] = null;
  if (!handleTwoHand(p, it)) { s.inv[i] = it; return; }
  const old = s.equip[slot];
  s.equip[slot] = it;
  if (old) s.inv[i] = old;
  sfx('equip');
  p.recalc();
  hideTooltip();
  refresh();
}

function sell(p, i) {
  const s = p.save;
  const it = s.inv[i];
  const v = itemValue(it);
  s.gold += v;
  s.inv[i] = null;
  sfx('coins', null, { n: 4 });
  if (G.vendor) { G.vendor.stock.push(it); if (G.vendor.stock.length > 24) G.vendor.stock.shift(); }
  notify(`Sprzedano: ${it.name} (+${v} zł)`, 'good');
  hideTooltip();
  refresh();
}

export function returnCursorItem() {
  const p = G.player;
  if (!G.cursorItem || !p) return;
  const j = p.save.inv.findIndex((x) => !x);
  if (j >= 0) p.save.inv[j] = G.cursorItem.item;
  else dropItem(G.cursorItem.item, p.x, p.y);
  G.cursorItem = null;
  renderCursor();
}

export function dropCursorToGround() {
  const p = G.player;
  if (!G.cursorItem || !p) return;
  dropItem(G.cursorItem.item, p.x, p.y);
  G.cursorItem = null;
  renderCursor();
  refresh();
}

function renderCursor() {
  const c = $('#cursor-item');
  if (G.cursorItem) {
    c.innerHTML = itemIconHTML(G.cursorItem.item);
    c.style.display = 'block';
  } else {
    c.style.display = 'none';
    c.innerHTML = '';
  }
}

// ---------- MENU ESC / ŚMIERĆ / POMOC ----------
function openMenu() {
  G.ui.panels.add('menu');
  G.paused = true;
  const m = $('#overlay');
  m.innerHTML = `<div class="ovbox"><h2>Kroniki Popiołu</h2>
    <button data-m="resume">Wróć do gry</button>
    <button data-m="save">Zapisz grę</button>
    <button data-m="settings">Ustawienia</button>
    <button data-m="help">Sterowanie</button>
    <button data-m="quit">Zapisz i wyjdź do menu</button></div>`;
  m.style.display = 'flex';
  m.querySelector('[data-m=resume]').onclick = () => togglePanel('menu', false);
  m.querySelector('[data-m=save]').onclick = () => { G.saveGame(); notify('Zapisano grę', 'good'); };
  m.querySelector('[data-m=help]').onclick = () => showHelp();
  m.querySelector('[data-m=settings]').onclick = () => showSettings(() => openMenu());
  m.querySelector('[data-m=quit]').onclick = () => { G.saveGame(); closeMenu(); G.quitToMenu(); };
}
function closeMenu() {
  G.ui.panels.delete('menu');
  G.paused = false;
  const m = $('#overlay');
  if (m.dataset.kind !== 'death') { m.style.display = 'none'; m.innerHTML = ''; }
}

// ---------- USTAWIENIA ----------
export function showSettings(onBack) {
  const m = $('#overlay');
  const sl = (k, label) => `<label class="srow"><span>${label}</span><input type="range" min="0" max="100" step="1" data-s="${k}" value="${Math.round(SETTINGS[k] * 100)}"><i>${Math.round(SETTINGS[k] * 100)}%</i></label>`;
  const cb = (k, label) => `<label class="srow chk"><span>${label}</span><input type="checkbox" data-c="${k}" ${SETTINGS[k] ? 'checked' : ''}></label>`;
  m.innerHTML = `<div class="ovbox settings"><h2>Ustawienia</h2>
    ${sl('master', 'Głośność ogólna')}${sl('sfx', 'Efekty dźwiękowe')}${sl('music', 'Muzyka')}${sl('ambient', 'Odgłosy otoczenia')}
    ${cb('muted', 'Wycisz wszystko (N)')}${cb('shake', 'Wstrząsy ekranu')}${cb('weather', 'Pogoda i drobinki w powietrzu')}
    <h3 class="sub">Widok z oczu postaci (\` lub V)</h3>
    ${sl('mouseSens', 'Czułość myszy')}${sl('fov', 'Pole widzenia')}${cb('bob', 'Kołysanie kamery przy chodzie')}
    <button data-m="back">Wróć</button></div>`;
  m.style.display = 'flex';
  m.querySelectorAll('[data-s]').forEach((r) => r.addEventListener('input', () => {
    SETTINGS[r.dataset.s] = r.value / 100;
    r.nextElementSibling.textContent = r.value + '%';
    saveSettings();
  }));
  m.querySelectorAll('[data-s]').forEach((r) => r.addEventListener('change', () => sfx(r.dataset.s === 'music' ? 'passive' : 'hit')));
  m.querySelectorAll('[data-c]').forEach((c) => c.addEventListener('change', () => { SETTINGS[c.dataset.c] = c.checked; saveSettings(); }));
  m.querySelector('[data-m=back]').onclick = () => {
    if (onBack) onBack();
    else { m.style.display = 'none'; m.innerHTML = ''; }
  };
}

export function showHelp() {
  const m = $('#overlay');
  m.innerHTML = `<div class="ovbox help"><h2>Sterowanie</h2><table>
  <tr><td>WASD / LPM na ziemi</td><td>Ruch</td></tr>
  <tr><td>LPM na wrogu</td><td>Atak podstawowy (slot LPM)</td></tr>
  <tr><td>Shift + LPM</td><td>Atak w miejscu kursora</td></tr>
  <tr><td>PPM, Q, E, R, F</td><td>Umiejętności (przytrzymaj, by powtarzać)</td></tr>
  <tr><td>Spacja</td><td>Unik (przewrót z nietykalnością)</td></tr>
  <tr><td>1</td><td>Mikstura życia</td></tr>
  <tr><td>N</td><td>Wycisz / włącz dźwięk</td></tr>
  <tr><td>I / C / K / P</td><td>Ekwipunek / Postać / Umiejętności / Drzewo pasywne</td></tr>
  <tr><td>M lub Tab</td><td>Mapa świata</td></tr>
  <tr><td>Alt</td><td>Pokaż wszystkie przedmioty i złoto na ziemi</td></tr>
  <tr><td>Kółko myszy</td><td>Przybliżenie kamery</td></tr>
  <tr><td>\` (pod Esc) lub V</td><td>Widok z oczu postaci / widok z góry</td></tr>
  <tr><td>Widok z oczu</td><td>Mysz — rozglądanie, WASD — ruch, LPM — atak / rozmowa / podnoszenie</td></tr>
  <tr><td>Esc</td><td>Menu / zamknij okna</td></tr></table>
  <p>Wskazówka: każdy obszar świata ma swój poziom. Wędruj od Doliny Świtu przez Mroczny Las, Mokradła, Pustynię i Mroźne Szczyty aż po Popielne Pustkowia. Kamienie teleportacji w osadach pozwalają szybko wracać.</p>
  <button data-m="back">Wróć</button></div>`;
  m.style.display = 'flex';
  m.querySelector('[data-m=back]').onclick = () => { if (G.ui.panels.has('menu')) openMenu(); else { m.style.display = 'none'; G.paused = false; } };
}

export function showDeath() {
  const m = $('#overlay');
  m.dataset.kind = 'death';
  m.innerHTML = `<div class="ovbox death"><h2>Poległeś</h2><p>Tracisz 8% doświadczenia bieżącego poziomu.</p><button data-m="respawn">Odrodź się w najbliższej osadzie</button></div>`;
  m.style.display = 'flex';
  m.querySelector('[data-m=respawn]').onclick = () => {
    m.dataset.kind = '';
    m.style.display = 'none';
    respawn(G.player);
    G.saveGame();
  };
}
