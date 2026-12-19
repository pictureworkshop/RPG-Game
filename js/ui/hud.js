// HUD: kule życia/zasobu, pasek umiejętności, XP, wzmocnienia, powiadomienia, podpowiedzi
import { G } from '../state.js';
import { SKILLS, SLOT_KEYS } from '../data/skills.js';
import { RES_NAMES } from '../data/classes.js';
import { skillParams, calcDamage, actionTime, xpForLevel, ELEMS } from '../stats.js';
import { itemLines, canEquip, itemValue, rarityColor, RARITY, SLOT_NAMES } from '../items.js';
import { statLine, ELEM_COLORS, ELEM_NAMES } from '../data/statdefs.js';
import { regionName, zoneLevel } from '../world.js';
import { sfx } from '../audio.js';
import { esc, fmt } from '../util.js';

export const $ = (s) => document.querySelector(s);
const cache = {};
function setText(el, key, v) {
  if (cache[key] === v) return;
  cache[key] = v;
  el.textContent = v;
}
function setStyle(el, key, prop, v) {
  const k = key + prop;
  if (cache[k] === v) return;
  cache[k] = v;
  el.style[prop] = v;
}

export function buildHud() {
  const hud = $('#hud');
  hud.innerHTML = `
    <div class="orb life" id="orb-life"><div class="fill"></div><div class="shine"></div><span></span></div>
    <div id="hud-center">
      <div id="xpbar"><div class="fill"></div><span></span></div>
      <div id="skillbar">
        ${SLOT_KEYS.map((k, i) => `<div class="slot" data-slot="${i}"><div class="ic"></div><div class="cd"></div><b>${k}</b></div>`).join('')}
        <div class="slot potion" id="potion-slot"><div class="ic">🧪</div><b>1</b><i></i></div>
      </div>
    </div>
    <div class="orb res" id="orb-res"><div class="fill"></div><div class="shine"></div><span></span></div>`;
  for (const el of hud.querySelectorAll('.slot[data-slot]')) {
    const i = +el.dataset.slot;
    el.addEventListener('mouseenter', () => {
      const id = G.player?.save.bar[i];
      if (id) showTooltip(skillTooltipHTML(G.player, id), el);
    });
    el.addEventListener('mouseleave', hideTooltip);
    el.addEventListener('click', () => G.togglePanel && G.togglePanel('skills'));
  }
  $('#potion-slot').addEventListener('mouseenter', (e) => showTooltip(`<div class="tt-h" style="color:#ff8080">Mikstura Życia</div><div class="tt-l">Leczy 50% maksymalnego życia w 0.8 s.</div><div class="tt-l dim">Ładunki odnawiają się w osadach i po zabiciu wrogów.</div>`, e.currentTarget));
  $('#potion-slot').addEventListener('mouseleave', hideTooltip);
  $('#potion-slot').addEventListener('click', () => G.usePotion && G.usePotion());
}

export function updateHud() {
  const p = G.player;
  if (!p) return;
  const s = p.save;
  const life = $('#orb-life'), res = $('#orb-res');
  setStyle(life.firstElementChild, 'lf', 'height', `${Math.max(0, (p.hp / p.maxHp) * 100).toFixed(1)}%`);
  setText(life.lastElementChild, 'lt', `${Math.ceil(Math.max(0, p.hp))} / ${p.maxHp}`);
  const rr = p.maxRes ? p.res / p.maxRes : 0;
  setStyle(res.firstElementChild, 'rf', 'height', `${(rr * 100).toFixed(1)}%`);
  setText(res.lastElementChild, 'rt', `${Math.floor(p.res)} / ${p.maxRes}`);
  if (cache.resType !== p.stats.resource) {
    cache.resType = p.stats.resource;
    res.classList.toggle('rage', p.stats.resource === 'rage');
    res.title = RES_NAMES[p.stats.resource];
  }
  const need = xpForLevel(s.level);
  setStyle($('#xpbar .fill'), 'xp', 'width', `${((s.xp / need) * 100).toFixed(2)}%`);
  setText($('#xpbar span'), 'xpt', `Poziom ${s.level} — ${fmt(s.xp)} / ${fmt(need)} PD`);
  // umiejętności
  const slots = document.querySelectorAll('#skillbar .slot[data-slot]');
  slots.forEach((el, i) => {
    const id = s.bar[i];
    const key = 'sl' + i;
    if (cache[key] !== id) {
      cache[key] = id;
      const ic = el.querySelector('.ic');
      if (id) {
        const d = SKILLS[id];
        ic.textContent = d.icon;
        ic.style.background = `radial-gradient(circle at 35% 30%, ${d.color}, #111 85%)`;
        el.classList.remove('empty');
      } else {
        ic.textContent = '';
        ic.style.background = '';
        el.classList.add('empty');
      }
    }
    if (id) {
      const P = skillParams(p, id);
      const cd = p.cds[id] || 0;
      const frac = P.cd ? cd / P.cd : 0;
      setStyle(el.querySelector('.cd'), 'cd' + i, 'background', frac > 0 ? `conic-gradient(rgba(0,0,0,0.75) ${frac * 360}deg, transparent 0)` : 'none');
      const lack = P.cost && (p.stats.mods.ks_blood ? p.hp <= P.cost * 1.5 : p.res < P.cost);
      if (cache['lk' + i] !== !!lack) { cache['lk' + i] = !!lack; el.classList.toggle('lack', !!lack); }
    }
  });
  setText($('#potion-slot i'), 'pot', `${s.potions.charges}/${s.potions.max}`);
  // wzmocnienia
  const bl = [...p.buffs];
  if (p.shrine) bl.push({ id: 'shrine', name: p.shrine.name, icon: '✧', color: p.shrine.color, t: p.shrine.t, max: p.shrine.max });
  const bkey = bl.map((b) => b.id + Math.ceil(b.t)).join('|');
  if (cache.buffs !== bkey) {
    cache.buffs = bkey;
    $('#buffs').innerHTML = bl.map((b) => `<div class="buff" style="border-color:${b.color}" title="${esc(b.name)}"><span style="color:${b.color}">${b.icon}</span><i>${Math.ceil(b.t)}</i></div>`).join('');
  }
  // strefa
  const zn = `${regionName(p.x, p.y)} — poz. ${zoneLevel(p.x, p.y)}`;
  if (cache.zone !== zn) {
    const prevRegion = cache.zone ? cache.zone.split(' — ')[0] : null;
    cache.zone = zn;
    $('#zone').textContent = zn;
    const reg = zn.split(' — ')[0];
    if (prevRegion && prevRegion !== reg) sfx('zone');
    if (prevRegion && prevRegion !== reg) bigNotice(reg, `Poziom obszaru: ${zoneLevel(p.x, p.y)}`);
  }
  // cel / boss
  const boss = G.monsters.find((m) => m.boss && !m.dead && m.aggro);
  const bb = $('#bossbar');
  if (boss) {
    bb.style.display = 'block';
    setText(bb.querySelector('b'), 'bn', `${boss.name} (poz. ${boss.level})`);
    setStyle(bb.querySelector('.fill'), 'bf', 'width', `${(boss.hp / boss.maxHp) * 100}%`);
  } else if (cache.bossShown !== false) {
    bb.style.display = 'none';
  }
  cache.bossShown = !!boss;
  const tg = G.hoverMonster;
  const te = $('#target');
  if (tg && !tg.dead && !tg.boss) {
    te.style.display = 'block';
    const mods = tg.mods.length ? tg.mods.map((m) => m.name).join(', ') : '';
    const html = `<b class="r-${tg.rarity}">${esc(tg.name)}</b> <small>poz. ${tg.level}${tg.rarity === 'rare' ? ' • ' + tg.def.name : ''}</small><div class="tbar"><div style="width:${(tg.hp / tg.maxHp) * 100}%"></div></div>${mods ? `<small class="mods">${mods}</small>` : ''}`;
    if (cache.tgt !== html) { cache.tgt = html; te.innerHTML = html; }
  } else te.style.display = 'none';
  // odznaki punktów
  const badge = (id, n) => {
    const el = document.querySelector(`#topbtns [data-p="${id}"] i`);
    if (el) setText(el, 'bdg' + id, n > 0 ? String(n) : '');
  };
  badge('char', s.attrPoints);
  badge('tree', s.passivePoints);
  badge('skills', s.skillPoints);
  setText($('#gold-hud'), 'gold', `${fmt(s.gold)} zł`);
}

// ---------- powiadomienia ----------
export function notify(text, type = 'info') {
  if (type === 'warn') sfx('error');
  const box = $('#notify');
  const d = document.createElement('div');
  d.className = 'note ' + type;
  d.textContent = text;
  box.appendChild(d);
  while (box.children.length > 6) box.firstChild.remove();
  setTimeout(() => d.classList.add('out'), 3200);
  setTimeout(() => d.remove(), 4000);
}

export function bigNotice(title, sub) {
  const el = $('#bignotice');
  el.innerHTML = `<h2>${esc(title)}</h2><p>${esc(sub || '')}</p>`;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

// ---------- podpowiedzi ----------
export function showTooltip(html, anchor, side = 'auto') {
  const tt = $('#tooltip');
  tt.innerHTML = html;
  tt.style.display = 'flex';
  const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
  const tw = tt.offsetWidth, th = tt.offsetHeight;
  let x = r.right + 10;
  if (side === 'left' || x + tw > innerWidth - 8) x = r.left - tw - 10;
  if (x < 8) x = 8;
  let y = Math.min(r.top, innerHeight - th - 8);
  if (y < 8) y = 8;
  tt.style.left = x + 'px';
  tt.style.top = y + 'px';
}
export function hideTooltip() {
  $('#tooltip').style.display = 'none';
}

export function itemTooltipHTML(it, opts = {}) {
  const p = G.player;
  const col = rarityColor(it);
  let h = `<div class="tt item r-${it.rarity}">`;
  if (opts.label) h += `<div class="tt-tag">${opts.label}</div>`;
  h += `<div class="tt-h" style="color:${col}">${esc(it.name)}</div>`;
  if (it.rarity === 'rare' || it.rarity === 'unique') h += `<div class="tt-sub" style="color:${col}">${esc(it.baseName)}</div>`;
  h += `<div class="tt-sub">${RARITY[it.rarity].name} • ${esc(it.type)} • ${SLOT_NAMES[it.slot]}</div>`;
  for (const l of itemLines(it)) {
    if (l.sep) h += '<div class="tt-sep"></div>';
    else h += `<div class="tt-l ${l.c}">${esc(l.t)}</div>`;
  }
  if (it.flavor) h += `<div class="tt-sep"></div><div class="tt-l flavor">„${esc(it.flavor)}”</div>`;
  const errs = p ? canEquip(p.save, it) : [];
  const r = it.req || {};
  const reqs = [];
  if (r.lvl > 1) reqs.push(`Poziom ${r.lvl}`);
  if (r.str) reqs.push(`Siła ${r.str}`);
  if (r.dex) reqs.push(`Zręczność ${r.dex}`);
  if (r.int) reqs.push(`Inteligencja ${r.int}`);
  if (reqs.length || errs.length) {
    h += '<div class="tt-sep"></div>';
    if (reqs.length) h += `<div class="tt-l dim">Wymaga: ${reqs.join(', ')}</div>`;
    for (const e of errs) h += `<div class="tt-l bad">${esc(e)}</div>`;
  }
  h += `<div class="tt-l dim small">Poziom przedmiotu: ${it.ilvl}</div>`;
  if (opts.price !== undefined) h += `<div class="tt-l gold">${opts.priceLabel || 'Cena'}: ${opts.price} zł</div>`;
  if (opts.hint) h += `<div class="tt-l hint">${opts.hint}</div>`;
  h += '</div>';
  return h;
}

export function compareTooltipHTML(it, opts = {}) {
  const p = G.player;
  let html = itemTooltipHTML(it, opts);
  if (!p || opts.noCompare) return html;
  const eq = p.save.equip;
  const slots = it.slot === 'ring' ? ['ring1', 'ring2'] : [it.slot];
  for (const s of slots) {
    if (eq[s] && eq[s] !== it) html += itemTooltipHTML(eq[s], { label: 'Założone' });
  }
  return html;
}

export function skillTooltipHTML(p, id, previewRank) {
  const d = SKILLS[id];
  const sk = p.save.skills[id] || { rank: 0 };
  const P = skillParams(p, id);
  if (!P.effRank) P.effRank = 1;
  let h = `<div class="tt skill"><div class="tt-h" style="color:${d.color}">${d.icon} ${esc(d.name)}</div>`;
  h += `<div class="tt-sub">${d.type === 'attack' ? 'Atak' : 'Czar'} • Ranga ${sk.rank}/20${p.stats.skillLevels && sk.rank ? ` (+${p.stats.skillLevels})` : ''} • odblokowanie: poz. ${d.unlock}</div>`;
  h += `<div class="tt-l">${esc(d.desc)}</div><div class="tt-sep"></div>`;
  const res = RES_NAMES[p.stats.resource];
  if (P.cost) h += `<div class="tt-l">Koszt: ${P.cost} ${p.stats.mods.ks_blood ? 'życia (×1.5)' : res}</div>`;
  if (P.gen && P.kind !== 'buff') h += `<div class="tt-l good">Generuje ${Math.round(P.gen * p.stats.rageGen)} ${res} przy trafieniu</div>`;
  if (P.gen && P.kind === 'buff') h += `<div class="tt-l good">Daje ${Math.round(P.gen * p.stats.rageGen)} ${res}</div>`;
  if (P.manaGen) h += `<div class="tt-l good">Odnawia ${P.manaGen} many przy użyciu</div>`;
  if (P.cd) h += `<div class="tt-l">Odnowienie: ${P.cd.toFixed(1)} s</div>`;
  h += `<div class="tt-l">Czas użycia: ${actionTime(p, P).toFixed(2)} s</div>`;
  const hasDmg = (P.mult ?? 1) > 0 && (P.type === 'attack' || P.base) && P.kind !== 'buff' && !(P.kind === 'blink' && !P.arriveNova);
  if (hasDmg) {
    const D = calcDamage(p, P);
    h += '<div class="tt-sep"></div>';
    h += `<div class="tt-l big">Obrażenia: ${fmt(D.total[0])}–${fmt(D.total[1])}${P.kind === 'spin' || P.duration ? ' / trafienie' : ''}</div>`;
    for (const e of ELEMS) if (D[e][1] >= 0.5) h += `<div class="tt-l" style="color:${ELEM_COLORS[e]}">• ${fmt(D[e][0])}–${fmt(D[e][1])} ${ELEM_NAMES[e]}</div>`;
    h += `<div class="tt-l dim">Szansa kryt.: ${D.critChance.toFixed(1)}% • mnożnik ×${D.critMult.toFixed(2)}</div>`;
  }
  const ex = [];
  if (P.kind === 'projectile') ex.push(`Pociski: ${Math.round(P.count)}`);
  if (P.pierce) ex.push(`Przebicie: ${Math.round(P.pierce)}`);
  if (P.chain) ex.push(`Przeskoki: ${Math.round(P.chain)}`);
  if (P.radius && P.kind !== 'projectile') ex.push(`Promień: ${P.radius.toFixed(1)}`);
  if (P.explode) ex.push(`Eksplozja: ${P.explode.toFixed(1)}`);
  if (P.duration && P.kind !== 'buff') ex.push(`Czas: ${P.duration.toFixed(1)} s`);
  if (P.range && ['leap', 'dash', 'blink'].includes(P.kind)) ex.push(`Zasięg: ${P.range.toFixed(1)}`);
  const st = [['burn', 'podpalenie'], ['chill', 'schłodzenie'], ['freeze', 'zamrożenie'], ['shock', 'porażenie'], ['bleed', 'krwawienie'], ['stun', 'ogłuszenie']]
    .filter(([k]) => P[k]).map(([k, n]) => `${n} ${Math.round(Math.min(1, P[k]) * 100)}%`);
  if (ex.length) h += `<div class="tt-l dim">${ex.join(' • ')}</div>`;
  if (st.length) h += `<div class="tt-l dim">Szanse: ${st.join(', ')}</div>`;
  if (P.buff) {
    h += `<div class="tt-sep"></div><div class="tt-l">Na ${P.duration.toFixed(1)} s:</div>`;
    for (const k in P.buff) h += `<div class="tt-l mod">${esc(statLine(k, P.buff[k]))}</div>`;
  }
  if (d.upgrades) {
    h += '<div class="tt-sep"></div><div class="tt-l dim">Ulepszenia (ranga 5, wybierz jedno):</div>';
    d.upgrades.forEach((u, i) => {
      const on = sk.upg === i && sk.rank >= 5;
      h += `<div class="tt-l ${on ? 'good' : 'dim'}">${on ? '✔' : '◇'} ${esc(u.name)}: ${esc(u.desc)}</div>`;
    });
  }
  h += `<div class="tt-l dim small">Każda ranga: +10% obrażeń${d.kind === 'buff' ? ', +5% siły efektu' : ''}</div>`;
  h += '</div>';
  void previewRank;
  return h;
}

export function itemIconHTML(it) {
  const col = rarityColor(it);
  return `<div class="iic r-${it.rarity}" style="border-color:${col};background:radial-gradient(circle at 40% 35%, ${col}33, #0c0c10 80%)">${it.icon || '?'}</div>`;
}
