// Ekran tytułowy, wybór i tworzenie postaci
import { CLASSES, CLASS_ORDER, ATTR_NAMES, RES_NAMES } from '../data/classes.js';
import { SKILLS } from '../data/skills.js';
import { loadChars, deleteChar } from '../save.js';
import { drawRig, classPreviewLook, gearLook } from '../rig.js';
import { regionName } from '../world.js';
import { esc } from '../util.js';
import { showSettings } from './panels.js';
import { startTitleBg, stopTitleBg } from './title.js';

let onStart = null;
export function showMenu(startCb) {
  onStart = startCb;
  const el = document.querySelector('#menu');
  el.style.display = 'flex';
  startTitleBg();
  const chars = loadChars().sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
  if (!chars.length) return showCreate();
  el.innerHTML = `<div class="menu-box">
    <h1>Kroniki Popiołu</h1><div class="subtitle">Izometryczne RPG akcji</div>
    <div class="charlist">${chars.map((c) => `
      <div class="charcard" data-id="${c.id}">
        <canvas width="90" height="110" data-cls="${c.cls}"></canvas>
        <div><b>${esc(c.name)}</b><span>${CLASSES[c.cls].name} • poziom ${c.level}</span><small>${esc(regionName(c.pos.x, c.pos.y))}</small></div>
        <button class="play" data-play="${c.id}">Graj</button>
        <button class="del" data-del="${c.id}" title="Usuń postać">✕</button>
      </div>`).join('')}</div>
    <button class="big" id="new-char">+ Nowa postać</button>
    <button class="link" id="menu-settings">♪ Ustawienia dźwięku i efektów</button></div>`;
  el.querySelector('#menu-settings').addEventListener('click', () => showSettings());
  el.querySelectorAll('canvas[data-cls]').forEach((cv) => portrait(cv, cv.dataset.cls, 1.5, chars.find((c) => String(c.id) === cv.closest('.charcard').dataset.id)?.equip));
  el.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => {
    const c = chars.find((x) => x.id === b.dataset.play);
    hideMenu();
    onStart(c);
  }));
  el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
    const c = chars.find((x) => x.id === b.dataset.del);
    if (confirm(`Na pewno usunąć postać „${c.name}” (poziom ${c.level})? Tego nie da się cofnąć.`)) {
      deleteChar(c.id);
      showMenu(onStart);
    }
  }));
  el.querySelector('#new-char').addEventListener('click', showCreate);
}

export function hideMenu() {
  stopTitleBg();
  const el = document.querySelector('#menu');
  el.style.display = 'none';
  el.innerHTML = '';
}

function portrait(cv, cls, sc, equip) {
  const c = cv.getContext('2d');
  const C = CLASSES[cls];
  const L = C.look;
  c.clearRect(0, 0, cv.width, cv.height);
  const g = c.createRadialGradient(cv.width / 2, cv.height * 0.6, 5, cv.width / 2, cv.height * 0.6, cv.width * 0.7);
  g.addColorStop(0, 'rgba(255,200,120,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, cv.width, cv.height);
  drawRig(c, cv.width / 2, cv.height - 12, sc * L.scale, 0.8, { state: 'idle', t: performance.now() / 1000 }, equip ? gearLook(cls, equip) : classPreviewLook(cls));
}

function showCreate() {
  const el = document.querySelector('#menu');
  el.style.display = 'flex';
  let sel = 'warrior';
  const hasChars = loadChars().length > 0;
  el.innerHTML = `<div class="menu-box create">
    <h1>Kroniki Popiołu</h1><div class="subtitle">Wybierz bohatera</div>
    <div class="classes">${CLASS_ORDER.map((id) => {
      const C = CLASSES[id];
      return `<div class="classcard ${id === sel ? 'sel' : ''}" data-cls="${id}"><canvas width="150" height="170"></canvas><b>${C.name}</b><span>${C.race}</span></div>`;
    }).join('')}</div>
    <div class="classinfo"></div>
    <div class="namerow"><input id="cname" maxlength="18" placeholder="Imię bohatera" /><button class="big" id="start">Rozpocznij przygodę</button></div>
    ${hasChars ? '<button class="link" id="back">← Wróć do listy postaci</button>' : ''}</div>`;
  el.querySelectorAll('.classcard').forEach((card) => {
    portrait(card.querySelector('canvas'), card.dataset.cls, 2.4);
    card.addEventListener('click', () => {
      sel = card.dataset.cls;
      el.querySelectorAll('.classcard').forEach((c) => c.classList.toggle('sel', c === card));
      info();
    });
  });
  const info = () => {
    const C = CLASSES[sel];
    el.querySelector('.classinfo').innerHTML = `<h3>${C.name} <small>${C.race}</small></h3><div class="style">${C.style}</div><p>${C.desc}</p>
      <div class="ci-cols"><div><b>Atrybuty startowe</b>${['str', 'dex', 'int', 'vit'].map((a) => `<div>${ATTR_NAMES[a]}: ${C.base[a]}${C.primary === a ? ' ★' : ''}</div>`).join('')}<div>Zasób: ${RES_NAMES[C.resource]}</div></div>
      <div><b>Umiejętności</b>${C.skills.map((s) => `<div><span style="color:${SKILLS[s].color}">${SKILLS[s].icon}</span> ${SKILLS[s].name} <small>(poz. ${SKILLS[s].unlock})</small></div>`).join('')}</div></div>`;
  };
  info();
  const input = el.querySelector('#cname');
  input.focus();
  const go = () => {
    const name = input.value.trim() || defaultName(sel);
    hideMenu();
    onStart(null, sel, name);
  };
  el.querySelector('#start').addEventListener('click', go);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); e.stopPropagation(); });
  const back = el.querySelector('#back');
  if (back) back.addEventListener('click', () => showMenu(onStart));
}

function defaultName(cls) {
  return { warrior: 'Borys', orc: 'Gorrak', elf: 'Aelrin', wizard: 'Teodor', sorceress: 'Ilsa' }[cls] || 'Bohater';
}
