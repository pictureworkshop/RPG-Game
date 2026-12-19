// Globalny stan gry
export const CHUNK = 16;

export const G = {
  seed: 20261219,
  canvas: null,
  ctx: null,
  W: 0,
  H: 0,
  dpr: 1,
  time: 0,
  running: false,
  paused: false,
  player: null,
  save: null, // dane postaci (zapis)
  monsters: [],
  npcs: [],
  projectiles: [],
  effects: [], // efekty naziemne / wizualne z logiką
  particles: [],
  popups: [],
  groundItems: [],
  cam: { x: 0, y: 0, zoom: 1 },
  mouse: { px: 0, py: 0, wx: 0, wy: 0, left: false, right: false, overUI: false },
  keys: {},
  hoverMonster: null,
  hoverItem: null,
  hoverNpc: null,
  labelRects: [],
  cursorItem: null,
  chunkState: new Map(),
  explored: new Set(),
  currentZone: '',
  ui: { panels: new Set() },
  stash: [],
  bossState: {},
};

export function isMonster(e) {
  return e && e.kind === 'mon';
}
