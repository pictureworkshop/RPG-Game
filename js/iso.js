// Projekcja izometryczna
import { G } from './state.js';

export const TW = 64, TH = 32;
export const HW = 32, HH = 16;
export const RX = HW * Math.SQRT2; // promień elipsy na ekranie dla 1 jednostki świata (oś X)
export const RY = HH * Math.SQRT2;

export function w2s(x, y) {
  return { x: (x - y) * HW, y: (x + y) * HH };
}
export function s2w(sx, sy) {
  return { x: (sx / HW + sy / HH) / 2, y: (sy / HH - sx / HW) / 2 };
}

// współrzędne świata -> piksele płótna (CSS px)
export function toScreen(x, y) {
  const c = G.cam;
  const sx = (x - y) * HW - (c.x - c.y) * HW;
  const sy = (x + y) * HH - (c.x + c.y) * HH;
  return { x: sx * c.zoom + G.W / 2, y: sy * c.zoom + G.H / 2 };
}
export function fromScreen(px, py) {
  const c = G.cam;
  const sx = (px - G.W / 2) / c.zoom + (c.x - c.y) * HW;
  const sy = (py - G.H / 2) / c.zoom + (c.x + c.y) * HH;
  return s2w(sx, sy);
}

// kierunek ekranowy (np. WASD) -> kierunek w świecie
export function screenDirToWorld(dx, dy) {
  const wx = dx + dy, wy = -dx + dy;
  const l = Math.hypot(wx, wy) || 1;
  return { x: wx / l, y: wy / l };
}
