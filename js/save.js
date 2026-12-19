// Zapis i odczyt gry (localStorage)
import { G } from './state.js';

const KEY = 'kroniki_popiolu_chars_v1';
const STASH_KEY = 'kroniki_popiolu_stash_v1';

export function loadChars() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
}

export function storeChars(list) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function loadStash() {
  try {
    const s = JSON.parse(localStorage.getItem(STASH_KEY));
    return Array.isArray(s) ? s : [];
  } catch {
    return [];
  }
}

export function saveGame() {
  const p = G.player;
  if (!p) return;
  const s = p.save;
  s.pos = { x: p.x, y: p.y };
  s.explored = [...G.explored];
  s.lastPlayed = Date.now();
  const list = loadChars();
  const i = list.findIndex((c) => c.id === s.id);
  if (i >= 0) list[i] = s;
  else list.push(s);
  try {
    storeChars(list);
    localStorage.setItem(STASH_KEY, JSON.stringify(G.stash));
  } catch (e) {
    console.warn('Błąd zapisu', e);
  }
}

export function deleteChar(id) {
  storeChars(loadChars().filter((c) => c.id !== id));
}
