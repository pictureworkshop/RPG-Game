// Widok z oczu postaci (FPP) — własny, mały silnik WebGL.
// Teren, drzewa, skały i budynki są budowane z prostych brył (low-poly),
// a postacie i potwory rysuje ten sam szkielet co widok z góry, tylko z poziomu oczu.
import { G, CHUNK } from './state.js';
import { getChunk, tileAt, tileColor, STRUCTURES, HOUSES, BIOMES, biomeAt, T } from './world.js';
import { drawMonster, playerRigLook, playerAnim } from './figures.js';
import { drawRig, legacyLook, setRigView, weaponColors, GLOW } from './rig.js';
import { rarityColor } from './items.js';
import { shrineType } from './loot.js';
import { SETTINGS } from './audio.js';
import { hexToRgb, clamp, lerp, rgba, shade } from './util.js';

const TAU = Math.PI * 2;
const ZS = 1 / 42; // piksele rysunku (wysokość) -> jednostki świata (kafle)
const EYE = 0.8; // wysokość oczu
const ISO_LOOK = -0.75 * Math.PI; // kierunek patrzenia kamery izometrycznej
export const FP = { on: false, yaw: 0, pitch: -0.08, locked: false, failed: false };
G.fpv = FP;

// ---------- przełączanie ----------
export function toggleFpv(force) {
  const want = force == null ? !FP.on : force;
  if (want && !ensureGL()) {
    G.notify && G.notify('Twoja przeglądarka nie obsługuje WebGL — widok z oczu niedostępny', 'warn');
    return;
  }
  FP.on = want;
  const p = G.player;
  if (FP.on) {
    if (p) FP.yaw = p.facing;
    FP.pitch = -0.08;
    cv.style.display = 'block';
    lockPointer();
    G.notify && G.notify('Widok z oczu postaci — mysz: rozglądanie, WASD: ruch, LPM: atak. ` lub V — powrót', 'info');
  } else {
    if (cv) cv.style.display = 'none';
    if (document.pointerLockElement) document.exitPointerLock();
    hint(false);
  }
}
export function lockPointer() {
  if (!FP.on || document.pointerLockElement === G.canvas) return;
  try {
    const r = G.canvas.requestPointerLock();
    if (r && r.catch) r.catch(() => {});
  } catch { /* brak blokady kursora — sterowanie kursorem */ }
}
document.addEventListener('pointerlockchange', () => { FP.locked = document.pointerLockElement === G.canvas; if (FP.locked) FP.noLock = false; });
document.addEventListener('pointerlockerror', () => { FP.noLock = true; });
addEventListener('mousemove', (e) => {
  if (!FP.on || !FP.locked) return;
  const s = 0.0011 + SETTINGS.mouseSens * 0.0042;
  FP.yaw += e.movementX * s;
  FP.pitch = clamp(FP.pitch - e.movementY * s, -1.25, 1.1);
});
let hintEl = null;
function hint(show, text) {
  if (!hintEl) {
    hintEl = document.createElement('div');
    hintEl.id = 'fpv-hint';
    document.body.appendChild(hintEl);
  }
  hintEl.style.display = show ? 'block' : 'none';
  if (text) hintEl.textContent = text;
}
// czy interfejs przejął mysz (wtedy zwalniamy kursor)
function uiBusy() {
  return G.paused || G.ui.panels.size > 0 || !!G.cursorItem || (G.player && G.player.dead);
}

// ---------- WebGL: inicjalizacja ----------
let gl = null, cv = null, progM = null, progS = null, texFx = null, texEnt = null, entCv = null, entCtx = null;
let sprBuf = null, dynBuf = null, structMesh = null, structKey = null;
const chunkMeshes = new Map();

function ensureGL() {
  if (gl) return true;
  if (FP.failed) return false;
  cv = document.createElement('canvas');
  cv.id = 'fpv-gl';
  G.canvas.parentNode.insertBefore(cv, G.canvas);
  gl = cv.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: false });
  if (!gl) { FP.failed = true; cv.remove(); cv = null; return false; }
  progM = program(MESH_VS, MESH_FS);
  progS = program(SPR_VS, SPR_FS);
  sprBuf = gl.createBuffer();
  dynBuf = gl.createBuffer();
  texFx = makeTex(buildFxAtlas(), false);
  entCv = document.createElement('canvas');
  entCv.width = ENT_W;
  entCv.height = ENT_H;
  entCtx = entCv.getContext('2d');
  texEnt = makeTex(entCv, true);
  return true;
}

function program(vs, fs) {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const info = { p, a: {}, u: {} };
  const na = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
  for (let i = 0; i < na; i++) { const a = gl.getActiveAttrib(p, i); info.a[a.name] = gl.getAttribLocation(p, a.name); }
  const nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < nu; i++) { const u = gl.getActiveUniform(p, i); const n = u.name.replace('[0]', ''); info.u[n] = gl.getUniformLocation(p, u.name); }
  return info;
}

function makeTex(src, premul) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  void premul;
  return t;
}

// ---------- shadery ----------
const NL = 8; // liczba świateł punktowych
const MESH_VS = `
attribute vec3 aPos; attribute vec4 aNor; attribute vec4 aCol;
uniform mat4 uVP; uniform vec3 uCam; uniform vec3 uSunDir; uniform vec3 uSun; uniform vec3 uAmb;
uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform float uTime; uniform vec2 uFog;
varying vec3 vCol; varying float vFog;
void main() {
  vec3 p = aPos;
  vec3 n = aNor.xyz;
  vec3 lit = uAmb + uSun * max(dot(n, uSunDir), 0.0);
  for (int i = 0; i < ${NL}; i++) {
    vec3 d = uLP[i].xyz - p;
    float dl = length(d);
    float a = clamp(1.0 - dl / uLP[i].w, 0.0, 1.0);
    lit += uLC[i] * a * a * (0.4 + 0.6 * max(dot(n, d / max(dl, 0.001)), 0.0));
  }
  vec3 c = aCol.rgb * lit;
  c = mix(c, aCol.rgb * 1.25, aCol.a);
  if (aNor.w > 0.5) c += (0.045 + aCol.a * 0.12) * sin(uTime * 1.7 + p.x * 1.3 + p.z * 1.1) + (0.03 + aCol.a * 0.08) * sin(uTime * 2.9 - p.x * 2.1 + p.z * 0.7);
  vCol = c;
  vFog = clamp((length(p - uCam) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
  gl_Position = uVP * vec4(p, 1.0);
}`;
const MESH_FS = `
precision mediump float;
varying vec3 vCol; varying float vFog; uniform vec3 uFogCol;
void main() { gl_FragColor = vec4(mix(vCol, uFogCol, vFog * vFog * (3.0 - 2.0 * vFog)), 1.0); }`;

const SPR_VS = `
attribute vec3 aPos; attribute vec2 aOff; attribute vec2 aUV; attribute vec4 aCol; attribute float aMode;
uniform mat4 uVP; uniform vec3 uCam; uniform vec3 uRight; uniform vec3 uUp; uniform vec2 uFog;
varying vec2 vUV; varying vec4 vCol; varying float vFog;
void main() {
  vec3 p = aPos;
  if (aMode < 0.5) p += uRight * aOff.x + uUp * aOff.y;
  else if (aMode < 1.5) p += normalize(vec3(uRight.x, 0.0, uRight.z)) * aOff.x + vec3(0.0, aOff.y, 0.0);
  else p += vec3(aOff.x, 0.0, aOff.y);
  vUV = aUV; vCol = aCol;
  vFog = clamp((length(p - uCam) - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
  gl_Position = uVP * vec4(p, 1.0);
}`;
const SPR_FS = `
precision mediump float;
varying vec2 vUV; varying vec4 vCol; varying float vFog;
uniform sampler2D uTex; uniform vec3 uFogCol; uniform float uAdd; uniform float uCut;
void main() {
  vec4 t = texture2D(uTex, vUV) * vCol;
  if (t.a < uCut) discard;
  float f = vFog * vFog * (3.0 - 2.0 * vFog);
  if (uAdd > 0.5) gl_FragColor = vec4(t.rgb * (1.0 - f), t.a);
  else gl_FragColor = vec4(mix(t.rgb, uFogCol * t.a, f), t.a);
}`;

// ---------- atlas efektów (poświata, pierścień, dysk, snop, kwadrat, iskra) ----------
const FXC = 128;
const FX = { glow: 0, ring: 1, disc: 2, beam: 3, solid: 4, spark: 5 };
function buildFxAtlas() {
  const c = document.createElement('canvas');
  c.width = FXC * 3;
  c.height = FXC * 2;
  const x = c.getContext('2d');
  const cell = (i) => [(i % 3) * FXC, Math.floor(i / 3) * FXC];
  const h = FXC / 2;
  let [ox, oy] = cell(FX.glow);
  let g = x.createRadialGradient(ox + h, oy + h, 0, ox + h, oy + h, h);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(ox, oy, FXC, FXC);
  [ox, oy] = cell(FX.ring);
  g = x.createRadialGradient(ox + h, oy + h, 0, ox + h, oy + h, h);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.72, 'rgba(255,255,255,0.05)');
  g.addColorStop(0.88, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(ox, oy, FXC, FXC);
  [ox, oy] = cell(FX.disc);
  g = x.createRadialGradient(ox + h, oy + h, 0, ox + h, oy + h, h);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.8, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(ox, oy, FXC, FXC);
  [ox, oy] = cell(FX.beam);
  g = x.createLinearGradient(ox, oy, ox, oy + FXC);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(255,255,255,1)');
  x.fillStyle = g;
  x.fillRect(ox, oy, FXC, FXC);
  x.globalCompositeOperation = 'destination-in';
  const gh = x.createLinearGradient(ox, 0, ox + FXC, 0);
  gh.addColorStop(0, 'rgba(0,0,0,0)');
  gh.addColorStop(0.5, 'rgba(0,0,0,1)');
  gh.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gh;
  x.fillRect(ox, oy, FXC, FXC);
  x.globalCompositeOperation = 'source-over';
  [ox, oy] = cell(FX.solid);
  x.fillStyle = '#fff';
  x.fillRect(ox + 4, oy + 4, FXC - 8, FXC - 8);
  [ox, oy] = cell(FX.spark);
  x.fillStyle = '#fff';
  x.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, r = i % 2 ? h * 0.18 : h * 0.95;
    x.lineTo(ox + h + Math.cos(a) * r, oy + h + Math.sin(a) * r);
  }
  x.fill();
  return c;
}
function fxUV(i) {
  const u0 = ((i % 3) * FXC + 1) / (FXC * 3), v0 = (Math.floor(i / 3) * FXC + 1) / (FXC * 2);
  return [u0, v0, u0 + (FXC - 2) / (FXC * 3), v0 + (FXC - 2) / (FXC * 2)];
}

// ---------- budowanie brył ----------
const colCache = new Map();
function C(hex, e = 0) {
  let c = colCache.get(hex);
  if (!c) { const [r, g, b] = hexToRgb(hex); c = [r / 255, g / 255, b / 255]; colCache.set(hex, c); }
  return [c[0], c[1], c[2], e];
}
const cmul = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), c[3]];

class MB {
  constructor() { this.p = []; this.n = []; this.c = []; }
  vert(p, n, c, water) {
    this.p.push(p[0], p[1], p[2]);
    this.n.push(n[0], n[1], n[2], water ? 1 : 0);
    this.c.push(c[0], c[1], c[2], c[3]);
  }
  // trójkąt; normalna odwrócona od punktu "ctr" (środek bryły)
  tri(a, b, c, col, ctr, cb, cc, water) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    if (ctr) {
      const mx = (a[0] + b[0] + c[0]) / 3 - ctr[0], my = (a[1] + b[1] + c[1]) / 3 - ctr[1], mz = (a[2] + b[2] + c[2]) / 3 - ctr[2];
      if (nx * mx + ny * my + nz * mz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    } else if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const n = [nx, ny, nz];
    this.vert(a, n, col, water);
    this.vert(b, n, cb || col, water);
    this.vert(c, n, cc || col, water);
  }
  quad(a, b, c, d, col, ctr, cols, water) {
    if (cols) { this.tri(a, b, c, cols[0], ctr, cols[1], cols[2], water); this.tri(a, c, d, cols[0], ctr, cols[2], cols[3], water); }
    else { this.tri(a, b, c, col, ctr, null, null, water); this.tri(a, c, d, col, ctr, null, null, water); }
  }
  box(x0, y0, z0, x1, y1, z1, col, noBottom = true) {
    const ctr = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    const P = (x, y, z) => [x, y, z];
    const top = cmul(col, 1.06);
    this.quad(P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1), top, ctr);
    this.quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), col, ctr);
    this.quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), col, ctr);
    this.quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), col, ctr);
    this.quad(P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0), col, ctr);
    if (!noBottom) this.quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), col, ctr);
  }
  // ścięty stożek / walec / stożek (rt = 0) między wysokościami y0 a y1
  cyl(x, z, y0, y1, r0, r1, col, seg = 6, cap = true, rot = 0) {
    const ctr = [x, (y0 + y1) / 2, z];
    for (let i = 0; i < seg; i++) {
      const a0 = rot + (i / seg) * TAU, a1 = rot + ((i + 1) / seg) * TAU;
      const b0 = [x + Math.cos(a0) * r0, y0, z + Math.sin(a0) * r0], b1 = [x + Math.cos(a1) * r0, y0, z + Math.sin(a1) * r0];
      const t0 = [x + Math.cos(a0) * r1, y1, z + Math.sin(a0) * r1], t1 = [x + Math.cos(a1) * r1, y1, z + Math.sin(a1) * r1];
      const sh = cmul(col, 0.92 + 0.16 * Math.cos(a0 * 3 + x));
      if (r1 > 0.001) this.quad(b0, b1, t1, t0, sh, ctr);
      else this.tri(b0, b1, [x, y1, z], sh, ctr);
      if (cap && r1 > 0.001) this.tri(t0, t1, [x, y1, z], cmul(col, 1.08), ctr);
    }
  }
  // gałąź / kończyna między dowolnymi punktami
  limb(a, b, r0, r1, col, seg = 5) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const L = Math.hypot(dx, dy, dz) || 1;
    const d = [dx / L, dy / L, dz / L];
    let u = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let v1 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    let l = Math.hypot(...v1); v1 = v1.map((q) => q / l);
    const v2 = [d[1] * v1[2] - d[2] * v1[1], d[2] * v1[0] - d[0] * v1[2], d[0] * v1[1] - d[1] * v1[0]];
    const ring = (c, r, a) => [c[0] + (v1[0] * Math.cos(a) + v2[0] * Math.sin(a)) * r, c[1] + (v1[1] * Math.cos(a) + v2[1] * Math.sin(a)) * r, c[2] + (v1[2] * Math.cos(a) + v2[2] * Math.sin(a)) * r];
    const ctr = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU;
      const sh = cmul(col, 0.9 + 0.18 * Math.cos(a0 + 1));
      if (r1 > 0.001) this.quad(ring(a, r0, a0), ring(a, r0, a1), ring(b, r1, a1), ring(b, r1, a0), sh, ctr);
      else this.tri(ring(a, r0, a0), ring(a, r0, a1), b, sh, ctr);
    }
  }
  // nieregularna kula (korona drzewa, krzak, skała)
  blob(x, y, z, rx, ry, rz, col, seed = 0, jit = 0.18, seg = 6, rings = 3) {
    const ctr = [x, y, z];
    const pts = [];
    for (let j = 0; j <= rings; j++) {
      const ph = (j / rings) * Math.PI;
      const row = [];
      for (let i = 0; i < seg; i++) {
        const th = (i / seg) * TAU + j * 0.5;
        const n = 1 + (Math.sin(seed * 91.7 + i * 12.9 + j * 7.3) * 0.5) * jit * 2;
        row.push([x + Math.sin(ph) * Math.cos(th) * rx * n, y + Math.cos(ph) * ry * (j === 0 || j === rings ? 1 : n), z + Math.sin(ph) * Math.sin(th) * rz * n]);
      }
      pts.push(row);
    }
    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < seg; i++) {
        const i1 = (i + 1) % seg;
        const k = 0.86 + 0.24 * (1 - j / rings) + Math.sin(seed * 13 + i * 2.1 + j) * 0.05;
        const cc = cmul(col, k);
        if (j === 0) this.tri(pts[0][i], pts[1][i], pts[1][i1], cc, ctr);
        else if (j === rings - 1) this.tri(pts[j][i], pts[j][i1], pts[j + 1][i], cc, ctr);
        else this.quad(pts[j][i], pts[j][i1], pts[j + 1][i1], pts[j + 1][i], cc, ctr);
      }
    }
  }
  pack() {
    const n = this.p.length / 3;
    const buf = new ArrayBuffer(n * 20);
    const f = new Float32Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf);
    for (let v = 0; v < n; v++) {
      f[v * 5] = this.p[v * 3]; f[v * 5 + 1] = this.p[v * 3 + 1]; f[v * 5 + 2] = this.p[v * 3 + 2];
      const b = v * 20;
      i8[b + 12] = Math.round(this.n[v * 4] * 127); i8[b + 13] = Math.round(this.n[v * 4 + 1] * 127);
      i8[b + 14] = Math.round(this.n[v * 4 + 2] * 127); i8[b + 15] = this.n[v * 4 + 3] ? 127 : 0;
      u8[b + 16] = Math.round(clamp(this.c[v * 4], 0, 1) * 255); u8[b + 17] = Math.round(clamp(this.c[v * 4 + 1], 0, 1) * 255);
      u8[b + 18] = Math.round(clamp(this.c[v * 4 + 2], 0, 1) * 255); u8[b + 19] = Math.round(clamp(this.c[v * 4 + 3], 0, 1) * 255);
    }
    return { buf, n };
  }
  upload(target) {
    const { buf, n } = this.pack();
    const b = target || gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, buf, target ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    return { b, n };
  }
}

// ---------- kolory biomów ----------
const FOLIAGE = ['#4f7d30', '#2d4b25', '#4b5631', '#6f7a3a', '#2c4a3a', '#2a2420'];
const ROCK = ['#7d7f78', '#5e625a', '#5f5c4a', '#b0905a', '#98a2ae', '#4a3c38'];
const BARK = ['#5a3a22', '#3e2c1e', '#3a3226', '#6a5030', '#4a3424', '#1e1816'];
const SKY = [
  { sky: '#a9c8e2', fog: [22, 52] }, { sky: '#6b827c', fog: [9, 34] }, { sky: '#7d8668', fog: [6, 28] },
  { sky: '#e6d3a6', fog: [24, 56] }, { sky: '#c9d5e3', fog: [8, 32] }, { sky: '#3c2622', fog: [8, 30] },
];

// ---------- teren i dekoracje jednego chunka ----------
const LIQ = -0.16, VOIDH = -3;
const isLiquid = (t) => t === T.WATER || t === T.LAVA;
function buildChunk(cx, cy) {
  const c = getChunk(cx, cy);
  const mb = new MB();
  const N = CHUNK, x0 = cx * N, y0 = cy * N;
  // kolory w narożnikach kafli (średnia sąsiadów -> łagodne przejścia)
  const tcol = (tx, ty) => {
    const t = tileAt(tx, ty);
    return { t: t.t, c: C(tileColor(t.t, t.b, tx, ty)) };
  };
  const tiles = [];
  for (let j = -1; j <= N; j++) for (let i = -1; i <= N; i++) tiles.push(tcol(x0 + i, y0 + j));
  const at = (i, j) => tiles[(j + 1) * (N + 2) + (i + 1)];
  const corner = (i, j) => {
    let r = 0, g = 0, b = 0, n = 0;
    for (const [a, bb] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) {
      const q = at(a, bb);
      if (isLiquid(q.t) || q.t === T.VOID) continue;
      r += q.c[0]; g += q.c[1]; b += q.c[2]; n++;
    }
    return n ? [r / n, g / n, b / n, 0] : at(i, j).c;
  };
  const cg = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) cg.push(corner(i, j));
  const cc = (i, j) => cg[j * (N + 1) + i];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const q = at(i, j);
      const X0 = x0 + i, Z0 = y0 + j, X1 = X0 + 1, Z1 = Z0 + 1;
      if (isLiquid(q.t) || q.t === T.VOID) {
        const h = q.t === T.VOID ? VOIDH : LIQ;
        const col = q.t === T.VOID ? C('#07080b') : q.t === T.LAVA ? [q.c[0] * 0.85, q.c[1] * 0.8, q.c[2], 0.85] : q.c;
        mb.quad([X0, h, Z0], [X1, h, Z0], [X1, h, Z1], [X0, h, Z1], col, null, null, q.t !== T.VOID);
        // brzegi
        const bank = q.t === T.VOID ? C('#2a2624') : cmul(C(BIOMES[c.biome[j * N + i]].dark), 0.7);
        const nb = [[0, -1, [X0, Z0], [X1, Z0]], [0, 1, [X0, Z1], [X1, Z1]], [-1, 0, [X0, Z0], [X0, Z1]], [1, 0, [X1, Z0], [X1, Z1]]];
        for (const [di, dj, A, Bp] of nb) {
          const o = at(i + di, j + dj);
          if (isLiquid(o.t) || o.t === T.VOID) continue;
          mb.quad([A[0], h, A[1]], [Bp[0], h, Bp[1]], [Bp[0], 0, Bp[1]], [A[0], 0, A[1]], bank, [X0 + 0.5, h - 1, Z0 + 0.5]);
        }
        continue;
      }
      mb.quad([X0, 0, Z0], [X1, 0, Z0], [X1, 0, Z1], [X0, 0, Z1], null, null, [cc(i, j), cc(i + 1, j), cc(i + 1, j + 1), cc(i, j + 1)]);
    }
  }
  for (const d of c.decor) {
    if (d.id) continue; // kapliczki i skrzynie są dynamiczne
    const b = c.biome[clamp(Math.floor(d.y - y0), 0, N - 1) * N + clamp(Math.floor(d.x - x0), 0, N - 1)];
    addDecor(mb, d, b);
  }
  return mb;
}

function addDecor(mb, d, b) {
  const x = d.x, z = d.y, s = d.s, v = d.v;
  const r = (k) => Math.sin(v * 977 + k * 31.3) * 0.5 + 0.5; // stała losowość
  switch (d.k) {
    case 'tree': {
      const h = (1.0 + r(1) * 0.3) * s;
      mb.limb([x, 0, z], [x + (r(2) - 0.5) * 0.15, h, z + (r(3) - 0.5) * 0.15], 0.1 * s, 0.06 * s, C(BARK[b]), 5);
      const fc = C(FOLIAGE[b]);
      mb.blob(x, h + 0.45 * s, z, 0.72 * s, 0.62 * s, 0.72 * s, fc, v, 0.2, 7, 3);
      mb.blob(x + (r(4) - 0.5) * 0.5 * s, h + 0.95 * s, z + (r(5) - 0.5) * 0.5 * s, 0.48 * s, 0.42 * s, 0.48 * s, cmul(fc, 1.12), v + 1, 0.2, 6, 3);
      break;
    }
    case 'pine': {
      const fc = C(b === 4 ? '#2c4a3c' : FOLIAGE[b]);
      mb.cyl(x, z, 0, 0.5 * s, 0.09 * s, 0.07 * s, C(BARK[b]), 5, false);
      const L = [[0.35, 1.25, 0.78], [0.85, 1.85, 0.6], [1.35, 2.45, 0.42]];
      for (const [a, bb, rr] of L) mb.cyl(x, z, a * s, bb * s, rr * s, 0, fc, 7, false, v * 5);
      if (b === 4) for (const [a, bb, rr] of L) mb.cyl(x, z, (bb - 0.28) * s, (bb + 0.02) * s, rr * 0.3 * s, 0, C('#eef3f8'), 7, false, v * 5);
      break;
    }
    case 'deadtree': case 'burnt': {
      const col = C(d.k === 'burnt' ? '#1e1816' : b === 2 ? '#3a3428' : '#4a3a2c');
      const h = 1.5 * s;
      mb.limb([x, 0, z], [x, h, z], 0.1 * s, 0.04 * s, col, 5);
      for (let i = 0; i < 4; i++) {
        const a = v * 9 + i * 1.7, y = (0.6 + i * 0.22) * s;
        mb.limb([x, y, z], [x + Math.cos(a) * 0.55 * s, y + 0.45 * s, z + Math.sin(a) * 0.55 * s], 0.05 * s, 0.01, col, 4);
      }
      break;
    }
    case 'bush': {
      const fc = cmul(C(FOLIAGE[b]), 1.15);
      mb.blob(x, 0.22 * s, z, 0.42 * s, 0.3 * s, 0.42 * s, fc, v, 0.25, 6, 3);
      if (r(7) > 0.5) mb.blob(x + 0.25 * s, 0.16 * s, z + 0.1 * s, 0.25 * s, 0.2 * s, 0.25 * s, cmul(fc, 0.9), v + 2, 0.2, 5, 3);
      break;
    }
    case 'rock': {
      mb.blob(x, 0.1 * s, z, 0.48 * s, 0.38 * s, 0.42 * s, C(ROCK[b]), v, 0.32, 6, 3);
      break;
    }
    case 'obsidian': mb.blob(x, 0.15 * s, z, 0.4 * s, 0.55 * s, 0.38 * s, C('#2a2030'), v, 0.45, 5, 3); break;
    case 'stump': mb.cyl(x, z, 0, 0.28 * s, 0.2 * s, 0.17 * s, C(BARK[b]), 7, true); break;
    case 'mushroom': {
      for (let i = 0; i < 3; i++) {
        const ox = x + (r(i) - 0.5) * 0.5, oz = z + (r(i + 4) - 0.5) * 0.5, hh = (0.12 + r(i + 8) * 0.12) * s;
        mb.cyl(ox, oz, 0, hh, 0.03, 0.03, C('#e0d8c0'), 4, false);
        mb.blob(ox, hh, oz, 0.1 * s, 0.06 * s, 0.1 * s, C(b === 2 ? '#8a9a40' : '#b0362a'), v + i, 0.1, 6, 2);
      }
      break;
    }
    case 'reeds': {
      for (let i = 0; i < 7; i++) {
        const ox = x + (r(i) - 0.5) * 0.6, oz = z + (r(i + 9) - 0.5) * 0.6;
        mb.limb([ox, 0, oz], [ox + (r(i + 3) - 0.5) * 0.2, (0.55 + r(i + 5) * 0.4) * s, oz], 0.025, 0.008, C('#7a8a4a'), 3);
      }
      break;
    }
    case 'bones': {
      for (let i = 0; i < 3; i++) {
        const a = v * 7 + i * 2.1, ox = x + (r(i) - 0.5) * 0.4, oz = z + (r(i + 3) - 0.5) * 0.4;
        mb.limb([ox, 0.03, oz], [ox + Math.cos(a) * 0.3, 0.03, oz + Math.sin(a) * 0.3], 0.03, 0.025, C('#d8d0bc'), 4);
      }
      break;
    }
    case 'skull': mb.blob(x, 0.1, z, 0.13, 0.11, 0.12, C('#e0d8c8'), v, 0.05, 6, 3); break;
    case 'cactus': {
      const col = C('#4a7a3a');
      const h = 1.15 * s;
      mb.limb([x, 0, z], [x, h, z], 0.13 * s, 0.11 * s, col, 6);
      for (const sd of [1, -1]) {
        const a = v * 3 + (sd > 0 ? 0 : Math.PI), y = (0.45 + r(sd + 3) * 0.25) * s;
        const ex = x + Math.cos(a) * 0.32 * s, ez = z + Math.sin(a) * 0.32 * s;
        mb.limb([x, y, z], [ex, y, ez], 0.08 * s, 0.08 * s, col, 5);
        mb.limb([ex, y, ez], [ex, y + 0.4 * s, ez], 0.08 * s, 0.07 * s, col, 5);
      }
      break;
    }
    case 'pillar': {
      const h = (1.0 + r(2) * 0.8) * s;
      mb.box(x - 0.32 * s, 0, z - 0.32 * s, x + 0.32 * s, 0.18, z + 0.32 * s, C('#a89068'));
      mb.cyl(x, z, 0.18, h, 0.24 * s, 0.22 * s, C('#c2a878'), 8, true, v);
      if (r(3) > 0.4) mb.box(x - 0.3 * s, h, z - 0.3 * s, x + 0.3 * s, h + 0.14, z + 0.3 * s, C('#b49c70'));
      break;
    }
    case 'crystal': {
      for (let i = 0; i < 3; i++) {
        const a = v * 6 + i * 2.1, ox = x + Math.cos(a) * 0.12, oz = z + Math.sin(a) * 0.12;
        mb.limb([ox, 0, oz], [ox + Math.cos(a) * 0.3 * s, (0.6 + r(i) * 0.5) * s, oz + Math.sin(a) * 0.3 * s], 0.1 * s, 0, C('#7ad0ff', 0.55), 5);
      }
      break;
    }
    default: mb.blob(x, 0.1, z, 0.25, 0.18, 0.25, C(ROCK[b]), v, 0.2, 5, 2);
  }
}

// ---------- budynki, palisada, obozy (raz na świat) ----------
function buildStructures() {
  const mb = new MB();
  for (const s of STRUCTURES) {
    if (s.type === 'house') addHouse(mb, s);
    else if (s.type === 'post') {
      const x = s.x, z = s.y, h = 1.55 + Math.sin(x * 3.1 + z) * 0.12;
      mb.cyl(x, z, 0, h, 0.21, 0.19, C('#6a4a2c'), 6, false, x);
      mb.cyl(x, z, h, h + 0.3, 0.19, 0, C('#7a5a38'), 6, false, x);
      // poprzeczka łącząca pale
      mb.box(x - 0.12, 0.95, z - 0.12, x + 0.12, 1.05, z + 0.12, C('#4a321c'));
    } else if (s.type === 'waypoint') {
      const x = s.x + 0.5, z = s.y + 0.5;
      mb.cyl(x, z, 0, 0.16, 0.95, 0.85, C('#7a7a82'), 8, true);
      mb.cyl(x, z, 0.16, 0.26, 0.6, 0.55, C('#8a8a94'), 8, true);
      mb.limb([x, 0.26, z], [x, 1.75, z], 0.2, 0.08, C('#6a6e7a'), 4);
    } else if (s.type === 'tent') {
      const x0 = s.x, z0 = s.y, x1 = s.x + s.w, z1 = s.y + s.h, zm = (z0 + z1) / 2, H = 1.35;
      const col = C(s.color || '#8a6a4a'), ctr = [(x0 + x1) / 2, 0.3, zm];
      mb.quad([x0, 0, z0], [x1, 0, z0], [x1, H, zm], [x0, H, zm], col, ctr);
      mb.quad([x0, 0, z1], [x1, 0, z1], [x1, H, zm], [x0, H, zm], cmul(col, 0.9), ctr);
      mb.tri([x1, 0, z0], [x1, 0, z1], [x1, H, zm], cmul(col, 0.8), ctr);
      mb.tri([x0, 0, z0], [x0, 0, z1], [x0, H, zm], C('#2a1e14'), ctr);
    } else if (s.type === 'fire') {
      const x = s.x + 0.4, z = s.y + 0.4;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; mb.blob(x + Math.cos(a) * 0.42, 0.06, z + Math.sin(a) * 0.42, 0.11, 0.08, 0.11, C('#6a6660'), i, 0.2, 5, 2); }
      for (let i = 0; i < 3; i++) { const a = i * 2.1; mb.limb([x + Math.cos(a) * 0.35, 0.04, z + Math.sin(a) * 0.35], [x, 0.22, z], 0.06, 0.05, C('#3a2414'), 5); }
      mb.blob(x, 0.04, z, 0.2, 0.05, 0.2, C('#ff6a10', 1), 0, 0.1, 6, 2);
    }
  }
  return mb;
}

function addHouse(mb, s) {
  const X0 = s.x, Z0 = s.y, X1 = s.x + s.w, Z1 = s.y + s.h;
  const WH = s.hgt / 40, TH = 0.09;
  const wall = C(s.wall), beam = C('#4a321c'), roofC = C(s.roof);
  // podłoga z desek
  for (let i = 0; i < s.w * 3; i++) {
    const xa = X0 + i / 3, xb = xa + 1 / 3;
    mb.quad([xa, 0.012, Z0], [xb, 0.012, Z0], [xb, 0.012, Z1], [xa, 0.012, Z1], C(i % 2 ? '#6a4a30' : '#5e4228'));
  }
  // ściany (z przerwą na drzwi)
  for (const w of s.walls) {
    const [ax, az, bx, bz] = w;
    const xa = Math.min(ax, bx) - TH, xb = Math.max(ax, bx) + TH, za = Math.min(az, bz) - TH, zb = Math.max(az, bz) + TH;
    mb.box(xa, 0, za, xb, WH, zb, wall);
    mb.box(xa - 0.02, 0, za - 0.02, xb + 0.02, 0.22, zb + 0.02, C('#5a5048'));
  }
  // nadproże nad drzwiami
  mb.box(s.door.x0, 1.12, Z1 - TH, s.door.x1, WH, Z1 + TH, wall);
  mb.box(s.door.x0 - 0.08, 0, Z1 - TH - 0.03, s.door.x0 + 0.02, 1.16, Z1 + TH + 0.03, beam);
  mb.box(s.door.x1 - 0.02, 0, Z1 - TH - 0.03, s.door.x1 + 0.08, 1.16, Z1 + TH + 0.03, beam);
  mb.box(s.door.x0 - 0.08, 1.12, Z1 - TH - 0.03, s.door.x1 + 0.08, 1.2, Z1 + TH + 0.03, beam);
  // belki narożne i okna
  for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) mb.box(x - 0.13, 0, z - 0.13, x + 0.13, WH + 0.02, z + 0.13, beam);
  const win = (x, z, alongX) => {
    const w = 0.32, y0 = 0.62, y1 = 1.02;
    if (alongX) { mb.box(x - w, y0, z - TH - 0.015, x + w, y1, z + TH + 0.015, C('#2a2018', 0.25)); mb.box(x - 0.025, y0, z - TH - 0.03, x + 0.025, y1, z + TH + 0.03, beam); }
    else { mb.box(x - TH - 0.015, y0, z - w, x + TH + 0.015, y1, z + w, C('#2a2018', 0.25)); mb.box(x - TH - 0.03, y0, z - 0.025, x + TH + 0.03, y1, z + 0.025, beam); }
  };
  win((X0 + X1) / 2, Z0, true);
  if (s.h >= 4) { win(X0, (Z0 + Z1) / 2, false); win(X1, (Z0 + Z1) / 2, false); }
  if (s.w >= 5) { win(X0 + 0.9, Z1, true); win(X1 - 0.9, Z1, true); }
  // dach dwuspadowy (kalenica wzdłuż osi x)
  const ov = 0.35, RH = Math.min(s.w, s.h) * 0.42 + 0.3, zm = (Z0 + Z1) / 2;
  const ctrR = [(X0 + X1) / 2, WH, zm];
  const a = [X0 - ov, WH - 0.15, Z0 - ov], b = [X1 + ov, WH - 0.15, Z0 - ov], c = [X1 + ov, WH + RH, zm], d = [X0 - ov, WH + RH, zm];
  const e = [X0 - ov, WH - 0.15, Z1 + ov], f = [X1 + ov, WH - 0.15, Z1 + ov];
  // dachówki w rzędach (jaśniejsze i ciemniejsze pasy)
  const rows = 5;
  for (let i = 0; i < rows; i++) {
    const t0 = i / rows, t1 = (i + 1) / rows, k = i % 2 ? 0.92 : 1.05;
    const L = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
    mb.quad(L(a, d, t0), L(b, c, t0), L(b, c, t1), L(a, d, t1), cmul(roofC, k), ctrR);
    mb.quad(L(e, d, t0), L(f, c, t0), L(f, c, t1), L(e, d, t1), cmul(roofC, k * 0.9), ctrR);
  }
  // szczyty
  mb.tri([X0, WH, Z0], [X0, WH, Z1], [X0, WH + RH - 0.1, zm], cmul(wall, 0.95), ctrR);
  mb.tri([X1, WH, Z0], [X1, WH, Z1], [X1, WH + RH - 0.1, zm], cmul(wall, 0.95), ctrR);
  mb.box(X0 - ov, WH + RH - 0.04, zm - 0.06, X1 + ov, WH + RH + 0.08, zm + 0.06, beam);
  if (s.chimney) mb.box(X1 - 1.3, 0, Z0 + 0.4, X1 - 0.75, WH + RH + 0.5, Z0 + 0.95, C('#6a6460'));
  // wyposażenie
  for (const fu of s.furn) addFurniture(mb, fu);
}

function addFurniture(mb, f) {
  const x0 = f.x, z0 = f.y, x1 = f.x + f.w, z1 = f.y + f.h, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const wood = C('#6a4426'), dark = C('#4a2e18');
  switch (f.k) {
    case 'bed':
      mb.box(x0, 0, z0, x1, 0.28, z1, dark);
      mb.box(x0 + 0.04, 0.28, z0 + 0.04, x1 - 0.04, 0.36, z1 - 0.04, C('#8a2a2a'));
      if (f.h > f.w) mb.box(x0 + 0.1, 0.36, z0 + 0.06, x1 - 0.1, 0.44, z0 + 0.36, C('#e8e0d0'));
      else mb.box(x0 + 0.06, 0.36, z0 + 0.1, x0 + 0.36, 0.44, z1 - 0.1, C('#e8e0d0'));
      break;
    case 'hearth':
      mb.box(x0, 0, z0, x1, 0.75, z1, C('#6a6460'));
      mb.box(x0 + 0.2, 0.08, z1 - 0.06, x1 - 0.2, 0.45, z1 + 0.01, C('#ff7a20', 0.9));
      break;
    case 'forge':
      mb.box(x0, 0, z0, x1, 0.7, z1, C('#5a5650'));
      mb.box(x0 + 0.2, 0.7, z0 + 0.2, x1 - 0.2, 0.74, z1 - 0.2, C('#ff5a10', 1));
      break;
    case 'table':
      mb.box(x0, 0.46, z0, x1, 0.52, z1, wood);
      for (const [lx, lz] of [[x0 + 0.06, z0 + 0.06], [x1 - 0.12, z0 + 0.06], [x0 + 0.06, z1 - 0.12], [x1 - 0.12, z1 - 0.12]]) mb.box(lx, 0, lz, lx + 0.06, 0.46, lz + 0.06, dark);
      mb.cyl(cx, cz, 0.52, 0.6, 0.05, 0.045, C('#e8d8a0', 0.8), 5, true);
      break;
    case 'stool': mb.cyl(cx, cz, 0, 0.3, f.w / 2, f.w / 2, wood, 6, true); break;
    case 'chest':
      mb.box(x0, 0, z0, x1, 0.34, z1, C('#6a4020'));
      mb.box(x0 - 0.01, 0.2, z0 - 0.01, x1 + 0.01, 0.25, z1 + 0.01, C('#c8a040'));
      break;
    case 'shelf':
      mb.box(x0, 0, z0, x1, 1.15, z1, dark);
      for (const y of [0.35, 0.7, 1.0]) mb.box(x0 - 0.01, y, z0 - 0.01, x1 + 0.01, y + 0.1, z1 + 0.01, C('#8a6a40'));
      break;
    case 'barrel':
      mb.cyl(cx, cz, 0, 0.58, f.w / 2 * 0.92, f.w / 2 * 0.92, C('#6a4424'), 8, true);
      mb.cyl(cx, cz, 0.12, 0.17, f.w / 2 * 0.95, f.w / 2 * 0.95, C('#3a3a3a'), 8, false);
      mb.cyl(cx, cz, 0.42, 0.47, f.w / 2 * 0.95, f.w / 2 * 0.95, C('#3a3a3a'), 8, false);
      break;
    case 'crate': mb.box(x0, 0, z0, x1, f.w * 0.85, z1, C('#8a6a40')); break;
    case 'anvil':
      mb.box(cx - 0.12, 0, cz - 0.12, cx + 0.12, 0.32, cz + 0.12, C('#3a3a3e'));
      mb.box(x0, 0.32, z0, x1, 0.46, z1, C('#4a4a50'));
      break;
    case 'rack':
      mb.box(x0, 0, z0, x1, 1.1, z0 + 0.08, dark);
      for (let i = 0; i < 4; i++) { const x = x0 + 0.25 + i * (f.w - 0.5) / 3; mb.box(x - 0.025, 0.25, z0 + 0.1, x + 0.025, 1.05, z0 + 0.14, C('#c0c4ca')); }
      break;
    case 'bench': mb.box(x0, 0, z0, x1, 0.42, z1, wood); break;
    case 'tub':
      mb.cyl(cx, cz, 0, 0.45, f.w / 2, f.w / 2, C('#5a3a20'), 8, false);
      mb.cyl(cx, cz, 0.38, 0.4, f.w / 2 - 0.04, f.w / 2 - 0.04, C('#3a6a88'), 8, true);
      break;
    case 'counter':
      mb.box(x0, 0, z0, x1, 0.62, z1, dark);
      mb.box(x0 - 0.04, 0.62, z0 - 0.04, x1 + 0.04, 0.68, z1 + 0.04, C('#8a5a30'));
      break;
    case 'hay': mb.blob(cx, 0.15, cz, f.w / 2, 0.45, f.h / 2, C('#c8a850'), 3, 0.15, 6, 3); break;
    default: mb.box(x0, 0, z0, x1, 0.4, z1, wood);
  }
}

// ---------- macierze ----------
function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
function lookAt(e, c, up) {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
  let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
}
function mul4(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}

// ---------- kamera i stan klatki ----------
const CAM = { eye: [0, 1, 0], f: [1, 0, 0], r: [0, 0, 1], u: [0, 1, 0], vp: null, tanH: 0.6, aspect: 1, roll: 0 };
const ENV = { sky: C('#a9c8e2'), fog: [22, 52], amb: 0 };

function updateCamera(p) {
  const A = playerAnim(p);
  let eyeH = EYE * (p.cls.look.scale || 1);
  let bobX = 0;
  if (SETTINGS.bob && A.state === 'walk') {
    eyeH += Math.abs(Math.sin(A.phase)) * 0.035 - 0.015;
    bobX = Math.sin(A.phase) * 0.02;
  }
  if (A.state === 'roll') eyeH -= Math.sin(Math.PI * clamp(A.u, 0, 1)) * 0.42;
  if (A.state === 'dash') eyeH -= 0.08;
  let pitch = FP.pitch, roll = 0;
  if (A.state === 'dead') {
    const k = clamp((A.t || 0) / 0.8, 0, 1);
    eyeH = lerp(eyeH, 0.18, k * k);
    roll = k * 0.9;
    pitch = lerp(pitch, 0.15, k);
  }
  eyeH += (p.z || 0) * ZS;
  const yaw = FP.yaw;
  const cp = Math.cos(pitch);
  const f = [Math.cos(yaw) * cp, Math.sin(pitch), Math.sin(yaw) * cp];
  const r = [-Math.sin(yaw), 0, Math.cos(yaw)];
  let eye = [p.x + r[0] * bobX, eyeH, p.y + r[2] * bobX];
  if (G.shake > 0 && SETTINGS.shake) {
    const k = G.shake * 0.25;
    eye = [eye[0] + (Math.random() - 0.5) * k, eye[1] + (Math.random() - 0.5) * k, eye[2] + (Math.random() - 0.5) * k];
  }
  // wektor "w górę" z przechyłem (upadek)
  let up = [-f[0] * f[1], cp * cp, -f[2] * f[1]];
  const ul = Math.hypot(...up) || 1;
  up = up.map((q) => q / ul);
  if (roll) up = [up[0] * Math.cos(roll) + r[0] * Math.sin(roll), up[1] * Math.cos(roll), up[2] * Math.cos(roll) + r[2] * Math.sin(roll)];
  const fovy = ((48 + SETTINGS.fov * 34) * Math.PI) / 180;
  CAM.aspect = G.W / Math.max(1, G.H);
  CAM.tanH = Math.tan(fovy / 2);
  const P = perspective(fovy, CAM.aspect, 0.04, 120);
  const V = lookAt(eye, [eye[0] + f[0], eye[1] + f[1], eye[2] + f[2]], up);
  CAM.vp = mul4(P, V);
  CAM.eye = eye; CAM.f = f; CAM.u = up;
  CAM.r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]];
  const rl = Math.hypot(...CAM.r) || 1;
  CAM.r = CAM.r.map((q) => q / rl);
}

// świat -> ekran (piksele CSS); null, gdy za kamerą
export function project(x, h, y) {
  const m = CAM.vp;
  if (!m) return null;
  const cx = m[0] * x + m[4] * h + m[8] * y + m[12];
  const cy = m[1] * x + m[5] * h + m[9] * y + m[13];
  const cw = m[3] * x + m[7] * h + m[11] * y + m[15];
  if (cw < 0.05) return null;
  return { x: (cx / cw * 0.5 + 0.5) * G.W, y: (1 - (cy / cw * 0.5 + 0.5)) * G.H, w: cw };
}
// promień z punktu ekranu
function rayAt(px, py) {
  const nx = (px / G.W) * 2 - 1, ny = 1 - (py / G.H) * 2;
  const d = [0, 1, 2].map((i) => CAM.f[i] + CAM.r[i] * nx * CAM.tanH * CAM.aspect + CAM.u[i] * ny * CAM.tanH);
  const l = Math.hypot(...d);
  return d.map((q) => q / l);
}

function updateEnv(p, dt) {
  const b = biomeAt(p.x, p.y);
  const tgt = SKY[b];
  const k = Math.min(1, dt * 1.5);
  const sc = C(tgt.sky);
  for (let i = 0; i < 3; i++) ENV.sky[i] = lerp(ENV.sky[i], sc[i], k);
  ENV.fog[0] = lerp(ENV.fog[0], tgt.fog[0], k);
  ENV.fog[1] = lerp(ENV.fog[1], tgt.fog[1], k);
  ENV.amb = lerp(ENV.amb, BIOMES[b].amb || 0, k);
  ENV.biome = b;
}

// ---------- światła punktowe ----------
const PROJ_GLOW = { fireball: '#ff8020', arcane: '#b070ff', spark: '#ffff80', ice: '#80d0ff', shadowbolt: '#9040ff', poison: '#80ff40', frostarrow: '#80d0ff', stormarrow: '#ffff90' };
function collectLights(p) {
  const L = [];
  const add = (x, y, z, r, col, k) => {
    const dx = x - CAM.eye[0], dz = z - CAM.eye[2];
    const d = dx * dx + dz * dz;
    if (d > 40 * 40) return;
    const c = C(col);
    L.push({ x, y, z, r, c: [c[0] * k, c[1] * k, c[2] * k], d });
  };
  for (const l of G.lights || []) { const k = 1 - l.t / l.life; add(l.x, 0.7, l.y, l.r * 2.2, l.color, 1.6 * k * k); }
  for (const pr of G.projectiles) { const c = PROJ_GLOW[pr.vis]; if (c) add(pr.x, (pr.z || 20) * ZS, pr.y, pr.vis === 'fireball' ? 4 : 2.6, c, 1.1); }
  for (const st of STRUCTURES) {
    if (st.type !== 'fire') continue;
    const fl = 0.85 + Math.sin(G.time * 11 + st.x) * 0.08 + Math.sin(G.time * 17.3) * 0.06;
    add(st.x + 0.4, 0.6, st.y + 0.4, 7 * fl, '#ff9a40', 1.1 * fl);
  }
  for (const h of HOUSES) {
    for (const f of h.furn) {
      if (f.k !== 'hearth' && f.k !== 'forge' && f.k !== 'table') continue;
      const fl = 0.85 + Math.sin(G.time * 11 + f.x) * 0.08;
      const big = f.k !== 'table';
      add(f.x + f.w / 2, big ? 0.5 : 0.75, f.y + f.h + (big ? 0.3 : 0), big ? 4 : 2.2, big ? '#ff8a30' : '#ffc060', (big ? 1.2 : 0.6) * fl);
    }
  }
  for (const e of G.effects) if (e.type === 'zone' && e.vis === 'fireground') add(e.x, 0.3, e.y, e.r * 2, '#ff6010', 0.8);
  // pochodnia w ciemnych krainach
  if (ENV.amb > 0.15 && p) add(p.x, 1.1, p.y, 5.5, '#ffb070', ENV.amb * 1.2);
  L.sort((a, b) => a.d - b.d);
  return L.slice(0, NL);
}
function lightAt(lights, x, y, z) {
  const amb = ambientCol(), sun = sunCol();
  let r = amb[0] + sun[0] * 0.55, g = amb[1] + sun[1] * 0.55, b = amb[2] + sun[2] * 0.55;
  for (const l of lights) {
    const d = Math.hypot(l.x - x, l.y - y, l.z - z);
    const a = clamp(1 - d / l.r, 0, 1);
    r += l.c[0] * a * a; g += l.c[1] * a * a; b += l.c[2] * a * a;
  }
  return [Math.min(1.3, r), Math.min(1.3, g), Math.min(1.3, b)];
}
function ambientCol() {
  const k = 1 - ENV.amb * 1.2;
  const s = ENV.sky;
  return [(0.42 + s[0] * 0.2) * k, (0.43 + s[1] * 0.2) * k, (0.46 + s[2] * 0.22) * k];
}
function sunCol() {
  const k = 1 - ENV.amb * 1.4;
  return ENV.biome === 5 ? [0.5 * k + 0.1, 0.3 * k, 0.22 * k] : [0.66 * k, 0.62 * k, 0.52 * k];
}

// ---------- sprite'y ----------
class SB {
  constructor() { this.a = []; }
  // c4: 4 narożniki przesunięcia [x,y] (lub dla trybu płaskiego [dx,dz])
  push(x, y, z, offs, uv, col, mode) {
    const [u0, v0, u1, v1] = uv;
    const uvs = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.a.push(x, y, z, offs[i][0], offs[i][1], uvs[i][0], uvs[i][1], col[0], col[1], col[2], col[3], mode);
  }
  glow(x, y, z, r, col, a, fx = FX.glow) {
    this.push(x, y, z, [[-r, -r], [r, -r], [r, r], [-r, r]], fxUV(fx), [col[0] * a, col[1] * a, col[2] * a, a], 0);
  }
  upright(x, y, z, w, h, sink, uv, col) {
    this.push(x, y, z, [[-w / 2, -sink], [w / 2, -sink], [w / 2, h - sink], [-w / 2, h - sink]], uv, col, 1);
  }
  flat(x, y, z, r, col, a, fx = FX.disc) {
    // płaskie na ziemi (UV obrócone tak, by v rosło w kierunku +z)
    this.push(x, y, z, [[-r, r], [r, r], [r, -r], [-r, -r]], fxUV(fx), [col[0] * a, col[1] * a, col[2] * a, a], 2);
  }
  flatQuad(x, y, z, pts, col, a, fx = FX.solid) {
    this.push(x, y, z, pts, fxUV(fx), [col[0] * a, col[1] * a, col[2] * a, a], 2);
  }
}

// ---------- atlas postaci ----------
const ENT_W = 2048, ENT_H = 1024, CW = 192, CH = 256, COLS = Math.floor(ENT_W / CW), ROWS = Math.floor(ENT_H / CH), MAXE = COLS * ROWS;

function entityList(p) {
  const out = [];
  const ex = CAM.eye[0], ez = CAM.eye[2];
  const fx = Math.cos(FP.yaw), fz = Math.sin(FP.yaw);
  const far = ENV.fog[1] + 4;
  const consider = (o, kind) => {
    const dx = o.x - ex, dz = o.y - ez;
    const d = Math.hypot(dx, dz);
    if (d > far || d < 0.15) return;
    if ((dx * fx + dz * fz) / d < -0.55 && d > 2) return;
    out.push({ o, kind, d });
  };
  for (const m of G.monsters) consider(m, 'mon');
  for (const n of G.npcs) if (!n.chest) consider(n, 'npc');
  out.sort((a, b) => a.d - b.d);
  return out.slice(0, MAXE);
}

function drawEntityAtlas(list) {
  const c = entCtx;
  c.clearRect(0, 0, ENT_W, ENT_H);
  setRigView(9);
  const ex = CAM.eye[0], ez = CAM.eye[2];
  list.forEach((e, i) => {
    const o = e.o;
    const ox = (i % COLS) * CW, oy = Math.floor(i / COLS) * CH;
    const sc = e.kind === 'mon' ? o.scale : 1;
    const k = Math.min(3, (CH * 0.74) / (54 * sc));
    e.k = k;
    e.cell = [ox, oy];
    c.save();
    c.beginPath();
    c.rect(ox, oy, CW, CH);
    c.clip();
    c.translate(ox + CW / 2, oy + CH - 26);
    c.scale(k, k);
    const look = Math.atan2(o.y - ez, o.x - ex);
    if (e.kind === 'mon') {
      const f0 = o.facing;
      o.facing = f0 - look + ISO_LOOK;
      if (G.hoverMonster === o) c.filter = 'brightness(1.35)';
      try { drawMonster(c, o, 0, 0); } finally { o.facing = f0; }
      c.filter = 'none';
    } else {
      if (!o._rig) o._rig = legacyLook(o.look);
      if (G.hoverNpc === o) c.filter = 'brightness(1.3)';
      drawRig(c, 0, 0, 1, (o.facing || 0.8) - look + ISO_LOOK, { state: 'idle', t: G.time + o.x }, o._rig);
      c.filter = 'none';
    }
    c.restore();
  });
  setRigView(null);
}

// ---------- rysowanie klatki ----------
let lastT = 0;
export function renderFPV() {
  if (!ensureGL()) return false;
  const p = G.player;
  if (!p) return false;
  const now = performance.now();
  const dt = Math.min(0.1, (now - lastT) / 1000 || 0.016);
  lastT = now;
  const dpr = G.dpr;
  const W = Math.round(G.W * dpr), H = Math.round(G.H * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv.style.width = G.W + 'px'; cv.style.height = G.H + 'px'; }
  cv.style.display = 'block';
  // kursor: zwolniony, gdy otwarte jest okno interfejsu
  if (uiBusy()) { if (FP.locked) document.exitPointerLock(); hint(false); }
  else hint(!FP.locked && !FP.noLock, 'Kliknij, aby sterować widokiem myszą');
  updateEnv(p, dt);
  updateCamera(p);
  gl.viewport(0, 0, W, H);
  gl.clearColor(ENV.sky[0], ENV.sky[1], ENV.sky[2], 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.disable(gl.CULL_FACE);
  gl.disable(gl.BLEND);
  gl.depthMask(true);
  const lights = collectLights(p);

  // --- bryły
  const pm = progM;
  gl.useProgram(pm.p);
  gl.uniformMatrix4fv(pm.u.uVP, false, CAM.vp);
  gl.uniform3fv(pm.u.uCam, CAM.eye);
  const sd = [0.42, 0.78, 0.46], sl = Math.hypot(...sd);
  gl.uniform3fv(pm.u.uSunDir, sd.map((q) => q / sl));
  gl.uniform3fv(pm.u.uSun, sunCol());
  gl.uniform3fv(pm.u.uAmb, ambientCol());
  gl.uniform2f(pm.u.uFog, ENV.fog[0], ENV.fog[1]);
  gl.uniform3f(pm.u.uFogCol, ENV.sky[0], ENV.sky[1], ENV.sky[2]);
  gl.uniform1f(pm.u.uTime, G.time);
  const lp = new Float32Array(NL * 4), lc = new Float32Array(NL * 3);
  lights.forEach((l, i) => { lp.set([l.x, l.y, l.z, l.r], i * 4); lc.set(l.c, i * 3); });
  for (let i = lights.length; i < NL; i++) lp.set([0, -999, 0, 0.001], i * 4);
  gl.uniform4fv(pm.u.uLP, lp);
  gl.uniform3fv(pm.u.uLC, lc);

  const drawMesh = (m) => {
    if (!m || !m.n) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
    gl.enableVertexAttribArray(pm.a.aPos);
    gl.vertexAttribPointer(pm.a.aPos, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(pm.a.aNor);
    gl.vertexAttribPointer(pm.a.aNor, 4, gl.BYTE, true, 20, 12);
    gl.enableVertexAttribArray(pm.a.aCol);
    gl.vertexAttribPointer(pm.a.aCol, 4, gl.UNSIGNED_BYTE, true, 20, 16);
    gl.drawArrays(gl.TRIANGLES, 0, m.n);
  };
  // chunki
  const pcx = Math.floor(p.x / CHUNK), pcy = Math.floor(p.y / CHUNK);
  const R = Math.ceil((ENV.fog[1] + 8) / CHUNK);
  const fx = Math.cos(FP.yaw), fz = Math.sin(FP.yaw);
  let budget = chunkMeshes.size < 6 ? 40 : 3;
  const want = [];
  for (let cy = pcy - R; cy <= pcy + R; cy++) for (let cx = pcx - R; cx <= pcx + R; cx++) {
    const mx = (cx + 0.5) * CHUNK - CAM.eye[0], mz = (cy + 0.5) * CHUNK - CAM.eye[2];
    const d = Math.hypot(mx, mz);
    if (d > ENV.fog[1] + CHUNK * 0.75) continue;
    if (d > CHUNK * 1.2 && (mx * fx + mz * fz) / d < -0.5) continue;
    want.push([cx, cy, d]);
  }
  want.sort((a, b) => a[2] - b[2]);
  for (const [cx, cy] of want) {
    const key = cx + ',' + cy;
    let m = chunkMeshes.get(key);
    if (!m && budget > 0) { m = buildChunk(cx, cy).upload(); chunkMeshes.set(key, m); budget--; }
    if (m) { m.used = G.time; drawMesh(m); }
  }
  if (chunkMeshes.size > 110) {
    const arr = [...chunkMeshes.entries()].sort((a, b) => a[1].used - b[1].used);
    for (let i = 0; i < 25; i++) { gl.deleteBuffer(arr[i][1].b); chunkMeshes.delete(arr[i][0]); }
  }
  // budowle (przebudowa, gdy świat się zmienił)
  if (structKey !== STRUCTURES[0]) { if (structMesh) gl.deleteBuffer(structMesh.b); structMesh = buildStructures().upload(); structKey = STRUCTURES[0]; }
  drawMesh(structMesh);
  // dynamiczne: kapliczki, skrzynie, łupy
  const dyn = new MB();
  const sprA = new SB(), sprAdd = new SB();
  buildDynamic(dyn, sprA, sprAdd, p, pcx, pcy);
  const dm = dyn.upload(dynBuf);
  drawMesh(dm);

  // --- sprite'y
  const ents = entityList(p);
  drawEntityAtlas(ents);
  gl.bindTexture(gl.TEXTURE_2D, texEnt);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, entCv);
  const sprE = new SB();
  for (const e of ents) {
    const o = e.o;
    const [ox, oy] = e.cell;
    const uv = [ox / ENT_W, oy / ENT_H, (ox + CW) / ENT_W, (oy + CH) / ENT_H];
    const w = (CW / e.k) * ZS, h = (CH / e.k) * ZS, sink = (26 / e.k) * ZS;
    const l = lightAt(lights, o.x, 0.6, o.y);
    sprE.upright(o.x, 0, o.y, w, h, sink, uv, [l[0], l[1], l[2], 1]);
    // cień pod postacią
    if (!o.dead) sprA.flat(o.x, 0.02, o.y, 0.34 * (o.scale || 1), [0, 0, 0], 0.38);
  }
  addEffects(sprA, sprAdd, p, lights);

  const ps = progS;
  gl.useProgram(ps.p);
  gl.uniformMatrix4fv(ps.u.uVP, false, CAM.vp);
  gl.uniform3fv(ps.u.uCam, CAM.eye);
  gl.uniform3fv(ps.u.uRight, CAM.r);
  gl.uniform3fv(ps.u.uUp, CAM.u);
  gl.uniform2f(ps.u.uFog, ENV.fog[0], ENV.fog[1]);
  gl.uniform3f(ps.u.uFogCol, ENV.sky[0], ENV.sky[1], ENV.sky[2]);
  gl.uniform1i(ps.u.uTex, 0);
  gl.activeTexture(gl.TEXTURE0);
  const drawSpr = (sb, tex, add, cut, depthWrite) => {
    if (!sb.a.length) return;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1f(ps.u.uAdd, add ? 1 : 0);
    gl.uniform1f(ps.u.uCut, cut);
    gl.enable(gl.BLEND);
    if (add) gl.blendFunc(gl.ONE, gl.ONE);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(depthWrite);
    gl.bindBuffer(gl.ARRAY_BUFFER, sprBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sb.a), gl.DYNAMIC_DRAW);
    const st = 12 * 4;
    const at = (n, size, off) => { gl.enableVertexAttribArray(ps.a[n]); gl.vertexAttribPointer(ps.a[n], size, gl.FLOAT, false, st, off * 4); };
    at('aPos', 3, 0); at('aOff', 2, 3); at('aUV', 2, 5); at('aCol', 4, 7); at('aMode', 1, 11);
    gl.drawArrays(gl.TRIANGLES, 0, sb.a.length / 12);
  };
  gl.enable(gl.POLYGON_OFFSET_FILL);
  gl.polygonOffset(-2, -2);
  drawSpr(sprA, texFx, false, 0.003, false);
  gl.disable(gl.POLYGON_OFFSET_FILL);
  drawSpr(sprE, texEnt, false, 0.45, true);
  drawSpr(sprE, texEnt, false, 0.02, false); // miękkie krawędzie
  drawSpr(sprAdd, texFx, true, 0.002, false);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
  FP.ents = ents;
  return true;
}

// kapliczki, skrzynie, przedmioty na ziemi
function buildDynamic(mb, sprA, sprAdd, p, pcx, pcy) {
  for (let cy = pcy - 2; cy <= pcy + 2; cy++) for (let cx = pcx - 2; cx <= pcx + 2; cx++) {
    for (const d of getChunk(cx, cy).decor) {
      if (!d.id) continue;
      const used = G.usedDecor.has(d.id);
      const hov = G.hoverDecor === d;
      const x = d.x, z = d.y;
      if (d.k === 'shrine') {
        const st = shrineType(d);
        mb.box(x - 0.42, 0, z - 0.42, x + 0.42, 0.18, z + 0.42, C('#7a7a80'));
        mb.limb([x, 0.18, z], [x, 1.0, z], 0.16, 0.1, C(hov ? '#a8a8b4' : '#8a8a94'), 5);
        mb.box(x - 0.2, 1.0, z - 0.2, x + 0.2, 1.08, z + 0.2, C('#9a9aa4'));
        if (!used) {
          const c = C(st.color);
          const pulse = 0.8 + Math.sin(G.time * 3 + x) * 0.2;
          sprAdd.glow(x, 1.32, z, 0.55 * pulse, c, 0.9);
          sprAdd.glow(x, 1.32, z, 0.15, [1, 1, 1], 0.9);
        }
      } else if (d.k === 'chest') {
        const wood = C(hov ? '#8a5a30' : '#6a4020');
        mb.box(x - 0.34, 0, z - 0.22, x + 0.34, 0.32, z + 0.22, wood);
        mb.box(x - 0.35, 0.14, z - 0.23, x + 0.35, 0.19, z + 0.23, C('#c8a040'));
        if (used) mb.box(x - 0.34, 0.32, z - 0.26, x + 0.34, 0.62, z - 0.2, wood);
        else {
          mb.box(x - 0.34, 0.32, z - 0.22, x + 0.34, 0.44, z + 0.22, cmul(wood, 1.1));
          mb.box(x - 0.05, 0.22, z + 0.21, x + 0.05, 0.36, z + 0.25, C('#e0c050'));
        }
      }
    }
  }
  // kamienie teleportacji i ogniska — poświaty
  for (const s of STRUCTURES) {
    if (Math.abs(s.x - p.x) > 45 || Math.abs(s.y - p.y) > 45) continue;
    if (s.type === 'waypoint') {
      const act = p.save.waypoints.includes(s.wp.id);
      const c = C(act ? '#60c0ff' : '#5a6a7a');
      const k = act ? 0.8 + Math.sin(G.time * 2.4) * 0.2 : 0.35;
      sprAdd.glow(s.x + 0.5, 1.9, s.y + 0.5, 0.6 * k + 0.2, c, k);
      if (act) sprAdd.upright(s.x + 0.5, 0.2, s.y + 0.5, 0.5, 2.8, 0, fxUV(FX.beam), [c[0] * 0.35, c[1] * 0.35, c[2] * 0.35, 0.35]);
    } else if (s.type === 'fire') {
      const x = s.x + 0.4, z = s.y + 0.4;
      for (let i = 0; i < 5; i++) {
        const t = (G.time * 1.6 + i / 5) % 1;
        const c = C(i % 2 ? '#ff7a20' : '#ffc040');
        sprAdd.glow(x + Math.sin(i * 2.3 + G.time * 3) * 0.08, 0.15 + t * 0.7, z + Math.cos(i * 1.7) * 0.08, 0.32 * (1 - t) + 0.08, c, 0.9 * (1 - t));
      }
      sprAdd.glow(x, 0.35, z, 1.1, C('#ff8a30'), 0.35);
    }
  }
  for (const h of HOUSES) {
    if (Math.abs(h.x - p.x) > 40 || Math.abs(h.y - p.y) > 40) continue;
    for (const f of h.furn) {
      if (f.k === 'hearth' || f.k === 'forge') {
        const x = f.x + f.w / 2, z = f.y + f.h + (f.k === 'hearth' ? 0.02 : -f.h / 2);
        for (let i = 0; i < 3; i++) {
          const t = (G.time * 1.4 + i / 3) % 1;
          sprAdd.glow(x + (i - 1) * 0.18, (f.k === 'forge' ? 0.78 : 0.18) + t * 0.35, z, 0.2 * (1 - t) + 0.05, C('#ff8020'), 0.8 * (1 - t));
        }
      } else if (f.k === 'table') sprAdd.glow(f.x + f.w / 2, 0.66, f.y + f.h / 2, 0.12, C('#ffd080'), 0.8);
    }
  }
  // skrytka (NPC-skrzynia)
  for (const n of G.npcs) {
    if (!n.chest) continue;
    const x = n.x, z = n.y, hov = G.hoverNpc === n;
    mb.box(x - 0.42, 0, z - 0.28, x + 0.42, 0.42, z + 0.28, C(hov ? '#7a4a24' : '#5a3418'));
    mb.box(x - 0.43, 0.42, z - 0.29, x + 0.43, 0.56, z + 0.29, C('#7a4a24'));
    mb.box(x - 0.44, 0.24, z - 0.3, x + 0.44, 0.29, z + 0.3, C('#d8b040'));
  }
  // przedmioty na ziemi
  for (const g of G.groundItems) {
    if (Math.abs(g.x - p.x) > 40 || Math.abs(g.y - p.y) > 40) continue;
    const drop = Math.max(0, 1 - g.t * 3);
    const y = Math.sin(drop * Math.PI) * 0.5;
    if (g.gold) {
      for (let i = 0; i < 4; i++) mb.cyl(g.x + (i % 2) * 0.12 - 0.06, g.y + (i >> 1) * 0.1 - 0.05, y + i * 0.015, y + i * 0.015 + 0.03, 0.07, 0.07, C('#e8c040', 0.3), 6, true);
      continue;
    }
    const col = rarityColor(g.item), r = g.item.rarity;
    const a = (g.x * 7 + g.y * 3) % TAU;
    const ca = Math.cos(a) * 0.24, sa = Math.sin(a) * 0.24, cb = -Math.sin(a) * 0.08, sb = Math.cos(a) * 0.08;
    const pts = [[g.x - ca - cb, g.y - sa - sb], [g.x + ca - cb, g.y + sa - sb], [g.x + ca + cb, g.y + sa + sb], [g.x - ca + cb, g.y - sa + sb]];
    const top = C(col, 0.35), side = cmul(C(shade(col, -0.45)), 1);
    const P = (q, h) => [q[0], y + h, q[1]];
    const ctr = [g.x, y + 0.03, g.y];
    mb.quad(P(pts[0], 0.07), P(pts[1], 0.07), P(pts[2], 0.07), P(pts[3], 0.07), top, ctr);
    for (let i = 0; i < 4; i++) mb.quad(P(pts[i], 0), P(pts[(i + 1) % 4], 0), P(pts[(i + 1) % 4], 0.07), P(pts[i], 0.07), side, ctr);
    if (r === 'rare' || r === 'unique' || r === 'magic') {
      const c = C(col);
      sprAdd.glow(g.x, 0.15, g.y, r === 'magic' ? 0.4 : 0.6, c, 0.55);
      if (r !== 'magic') sprAdd.upright(g.x, 0, g.y, r === 'unique' ? 0.45 : 0.32, r === 'unique' ? 5.5 : 4, 0, fxUV(FX.beam), [c[0] * 0.55, c[1] * 0.55, c[2] * 0.55, 0.55]);
    }
  }
}

// efekty umiejętności, cząsteczki, krew, telegrafy
const RING_COL = { quakering: '#c0a070', quake: '#c0a070', roar: '#a0ff60', firering: '#ff6020', frostnova: '#a0e0ff', iceburst: '#a0e0ff', shockburst: '#ffff80', explosion: '#ff8030', starburst: '#c090ff', arcaneburst: '#c080ff' };
function addEffects(sprA, sprAdd, p, lights) {
  void lights;
  for (const d of G.decals || []) {
    const a = Math.min(1, d.t * 5) * (d.t > 17 ? Math.max(0, 1 - (d.t - 17) / 8) : 1) * 0.75;
    const grow = Math.min(1, 0.3 + d.t * 3);
    const c = C(d.col);
    for (let i = 0; i < d.n; i++) {
      const ang = d.rot + i * 2.1 + Math.sin(d.seed * 50 + i) * 0.8;
      const off = i === 0 ? 0 : d.r * (0.5 + 0.5 * Math.abs(Math.sin(d.seed * 90 + i * 7)));
      const rr = d.r * (i === 0 ? 1 : 0.25 + 0.3 * Math.abs(Math.sin(d.seed * 33 + i))) * grow;
      sprA.flat(d.x + Math.cos(ang) * off, 0.015, d.y + Math.sin(ang) * off, rr * 0.9, c, a);
    }
  }
  for (const e of G.effects) {
    if (e.type === 'delayed') {
      const k = clamp(e.t / e.delay, 0, 1);
      if (e.tele) {
        sprA.flat(e.x, 0.03, e.y, e.r, [0.85, 0.12, 0.08], 0.16 + k * 0.2);
        sprAdd.flat(e.x, 0.035, e.y, e.r, [1, 0.25, 0.15], 0.5 + k * 0.4, FX.ring);
        sprAdd.flat(e.x, 0.04, e.y, e.r * k, [1, 0.35, 0.15], 0.3, FX.disc);
      } else {
        const col = C(e.vis === 'star' ? '#c890ff' : '#ff9030');
        sprAdd.flat(e.x, 0.035, e.y, e.r, col, 0.3 + k * 0.4, FX.ring);
        if (e.vis === 'meteor' || e.vis === 'star') {
          const hh = (1 - k) * 12, xo = (1 - k) * 4;
          const big = e.vis === 'meteor';
          sprAdd.glow(e.x - xo, hh + 0.3, e.y - xo, big ? 0.9 : 0.5, col, 1);
          sprAdd.glow(e.x - xo, hh + 0.3, e.y - xo, big ? 0.35 : 0.2, [1, 1, 1], 1);
          for (let i = 1; i < 6; i++) sprAdd.glow(e.x - xo - i * 0.35, hh + 0.3 + i * 0.9, e.y - xo - i * 0.35, (big ? 0.6 : 0.3) * (1 - i / 6), col, 0.5 * (1 - i / 6));
        }
      }
    } else if (e.type === 'zone') {
      const a = Math.min(1, e.t * 4, (e.dur + (e.delay || 0) - e.t) * 3);
      if (e.vis === 'blizzard') sprAdd.flat(e.x, 0.03, e.y, e.r, [0.55, 0.75, 1], 0.25 * a);
      else if (e.vis === 'fireground') sprAdd.flat(e.x, 0.03, e.y, e.r, [1, 0.4 + Math.sin(G.time * 10) * 0.1, 0.08], 0.35 * a);
      else if (e.vis === 'arrowrain') sprAdd.flat(e.x, 0.03, e.y, e.r, [0.85, 0.8, 0.65], 0.4 * a, FX.ring);
      else sprAdd.flat(e.x, 0.03, e.y, e.r, [1, 1, 1], 0.12 * a);
    } else if (e.type === 'vfx') {
      const k = clamp(e.t / e.life, 0, 1);
      if (e.follow) { e.x = e.follow.x; e.y = e.follow.y; }
      const ring = RING_COL[e.vis] || (e.vis === 'buffring' ? e.color || '#ffd060' : null);
      if (ring) {
        const c = C(ring);
        const rr = e.r * (0.3 + k * 0.7);
        sprAdd.flat(e.x, 0.05, e.y, rr, c, 0.9 * (1 - k), FX.ring);
        sprAdd.flat(e.x, 0.04, e.y, rr * 0.9, c, 0.25 * (1 - k), FX.disc);
        if (e.vis === 'explosion' || e.vis === 'firering') sprAdd.glow(e.x, 0.5, e.y, rr * 0.8, c, 0.6 * (1 - k));
        continue;
      }
      switch (e.vis) {
        case 'slash': case 'whirl': case 'whirlhit': {
          const c = C(e.color || '#c8c8ff');
          sprAdd.flat(e.x, 0.06, e.y, (e.r || 1.5) * (0.75 + k * 0.25), c, 0.45 * (1 - k), FX.ring);
          break;
        }
        case 'zap': case 'shadow': case 'arcaneblink': case 'lightningblink': {
          const col = C(e.vis === 'zap' ? e.color || '#ffff80' : e.vis === 'shadow' ? '#6050c0' : e.vis === 'lightningblink' ? '#ffff80' : '#c080ff');
          const n = 12;
          for (let i = 0; i <= n; i++) {
            const t = i / n;
            const jx = e.vis === 'zap' ? (Math.random() - 0.5) * 0.3 : 0;
            sprAdd.glow(lerp(e.x, e.x2, t) + jx, 0.55 + (e.vis === 'zap' ? (Math.random() - 0.5) * 0.3 : 0), lerp(e.y, e.y2, t) + jx, 0.22, col, 0.9 * (1 - k));
          }
          break;
        }
        case 'beam': {
          const c = C(e.color || '#ffffff'), a = Math.min(1, (e.life - e.t) * 1.5);
          sprAdd.upright(e.x, 0, e.y, 0.35, 4, 0, fxUV(FX.beam), [c[0] * a, c[1] * a, c[2] * a, a]);
          break;
        }
        case 'levelup': {
          const c = C('#ffdc64');
          sprAdd.upright(e.x, 0, e.y, 1.3, 5, 0, fxUV(FX.beam), [c[0] * (1 - k), c[1] * (1 - k), c[2] * (1 - k), 1 - k]);
          sprAdd.flat(e.x, 0.05, e.y, 1 + k * 2, c, 1 - k, FX.ring);
          break;
        }
        case 'telegraphLine': {
          const L = e.len, ca = Math.cos(e.ang), sa = Math.sin(e.ang), nx = -sa * e.w * 0.5, ny = ca * e.w * 0.5;
          sprA.flatQuad(e.x, 0.03, e.y, [[nx, ny], [ca * L + nx, sa * L + ny], [ca * L - nx, sa * L - ny], [-nx, -ny]], [0.86, 0.16, 0.12], 0.3 * (1 - k * 0.5));
          break;
        }
        default:
          sprAdd.glow(e.x, 0.6, e.y, e.r || 0.6, C(e.color || '#ffffff'), 0.5 * (1 - k));
      }
    }
  }
  for (const pr of G.projectiles) {
    const h = (pr.z || 0) * ZS + 0.05;
    const col = C(PROJ_GLOW[pr.vis] || pr.color || (pr.vis === 'arrow' ? '#e8dcc0' : pr.vis === 'axe' ? '#c8ccd4' : '#ffffff'));
    if (pr.vis === 'arrow' || pr.vis === 'frostarrow' || pr.vis === 'stormarrow') {
      for (let i = 0; i < 4; i++) sprAdd.glow(pr.x - Math.cos(pr.ang) * i * 0.12, h, pr.y - Math.sin(pr.ang) * i * 0.12, 0.07 + (pr.vis === 'arrow' ? 0 : 0.08), col, 0.9 - i * 0.2);
    } else if (pr.vis === 'quake') {
      sprA.flat(pr.x, 0.03, pr.y, 0.6, [0.35, 0.28, 0.2], 0.5);
    } else {
      const big = pr.vis === 'fireball' ? 0.45 : 0.3;
      sprAdd.glow(pr.x, h, pr.y, big, col, 1);
      sprAdd.glow(pr.x, h, pr.y, big * 0.35, [1, 1, 1], 0.9);
    }
  }
  for (const l of G.lights || []) {
    const k = 1 - l.t / l.life;
    sprAdd.glow(l.x, 0.5, l.y, l.r * 0.9, C(l.color), 0.35 * k * k);
  }
  for (const q of G.particles) {
    const a = Math.max(0, 1 - q.t / q.life);
    const c = C(q.color);
    const h = q.z * ZS;
    if (q.streak) { sprA.upright(q.x, h, q.y, 0.025, 0.3, 0, fxUV(FX.solid), [c[0] * a, c[1] * a, c[2] * a, a]); continue; }
    const sz = q.size * 0.012 * (q.add ? 0.8 + a * 0.6 : 1);
    if (q.add) sprAdd.glow(q.x, h, q.y, sz * 1.6, c, a);
    else sprA.glow(q.x, h, q.y, sz, c, a, FX.disc);
  }
  void p;
}

// czy ściana budynku zasłania punkt (x,y) przed kamerą
function segX(ax, ay, bx, by, cx, cy, dx, dy) {
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  return t > 0.02 && t < 0.98 && u >= 0 && u <= 1;
}
function occluded(x, y) {
  const ex = CAM.eye[0], ey = CAM.eye[2];
  for (const h of HOUSES) {
    if (Math.max(ex, x) < h.x - 0.5 || Math.min(ex, x) > h.x + h.w + 0.5 || Math.max(ey, y) < h.y - 0.5 || Math.min(ey, y) > h.y + h.h + 0.5) continue;
    for (const w of h.walls) if (segX(ex, ey, x, y, w[0], w[1], w[2], w[3])) return true;
  }
  return false;
}

// ---------- wskazywanie celownikiem ----------
export function fpvHover() {
  const M = G.mouse;
  G.hoverMonster = G.hoverItem = G.hoverNpc = G.hoverDecor = G.hoverWp = null;
  const p = G.player;
  if (!p || !CAM.vp) return;
  const sx = FP.locked ? G.W / 2 : M.px, sy = FP.locked ? G.H / 2 : M.py;
  // punkt celowania na ziemi
  const d = rayAt(sx, sy);
  let t = d[1] < -0.02 ? -CAM.eye[1] / d[1] : 1e9;
  const hl = Math.hypot(d[0], d[2]) || 1;
  if (t * hl > 24) t = 24 / hl;
  M.wx = CAM.eye[0] + d[0] * t;
  M.wy = CAM.eye[2] + d[2] * t;
  if (!FP.locked && M.overUI) return;
  if (G.uiBlocking) return;
  // etykiety przedmiotów
  for (const r of FP.labels || []) {
    if (sx >= r.x && sx <= r.x + r.w && sy >= r.y && sy <= r.y + r.h) { G.hoverItem = r.g; return; }
  }
  const hit = (x, y, h, wmul, maxD) => {
    const dd = Math.hypot(x - p.x, y - p.y);
    if (dd > maxD || occluded(x, y)) return null;
    const b = project(x, 0, y), tp = project(x, h, y);
    if (!b || !tp) return null;
    const hh = b.y - tp.y, hw = Math.max(14, hh * wmul);
    if (sx > b.x - hw && sx < b.x + hw && sy > tp.y - 6 && sy < b.y + 6) return dd;
    return null;
  };
  let best = null, bd = 1e9;
  for (const m of G.monsters) {
    if (m.dead) continue;
    const dd = hit(m.x, m.y, 0.95 * m.scale, 0.33, 40);
    if (dd != null && dd < bd) { bd = dd; best = m; }
  }
  if (best) { G.hoverMonster = best; return; }
  for (const n of G.npcs) {
    const dd = hit(n.x, n.y, n.chest ? 0.6 : 0.95, n.chest ? 0.8 : 0.33, 14);
    if (dd != null) { G.hoverNpc = n; return; }
  }
  for (const s of STRUCTURES) {
    if (s.type !== 'waypoint') continue;
    if (hit(s.x + 0.5, s.y + 0.5, 1.9, 0.3, 14) != null) { G.hoverWp = s.wp; return; }
  }
  const pcx = Math.floor(p.x / CHUNK), pcy = Math.floor(p.y / CHUNK);
  for (let cy = pcy - 1; cy <= pcy + 1; cy++) for (let cx = pcx - 1; cx <= pcx + 1; cx++) {
    for (const dd of getChunk(cx, cy).decor) {
      if (!dd.id || G.usedDecor.has(dd.id)) continue;
      if (hit(dd.x, dd.y, dd.k === 'shrine' ? 1.4 : 0.5, 0.7, 12) != null) { G.hoverDecor = dd; return; }
    }
  }
}

// ---------- nakładka 2D: celownik, paski, napisy, broń w dłoniach ----------
export function drawFpvOverlay(ctx) {
  const p = G.player;
  if (!p) return;
  // etykiety przedmiotów
  const labels = [];
  ctx.font = '12px Georgia';
  ctx.textAlign = 'center';
  const items = G.groundItems.filter((g) => Math.hypot(g.x - p.x, g.y - p.y) < 13);
  items.sort((a, b) => Math.hypot(b.x - p.x, b.y - p.y) - Math.hypot(a.x - p.x, a.y - p.y));
  for (const g of items) {
    if (g.gold && !G.keys.alt && Math.hypot(g.x - p.x, g.y - p.y) > 5) continue;
    const s = project(g.x, 0.35, g.y);
    if (!s || s.x < -60 || s.x > G.W + 60 || s.y < -20 || s.y > G.H) continue;
    const text = g.gold ? `${g.gold} zł` : g.item.name;
    const w = ctx.measureText(text).width + 12;
    const r = { x: s.x - w / 2, y: s.y - 18, w, h: 17, g, text };
    let moved = true, guard = 0;
    while (moved && guard++ < 20) {
      moved = false;
      for (const o of labels) if (r.x < o.x + o.w && r.x + r.w > o.x && r.y < o.y + o.h && r.y + r.h > o.y) { r.y = o.y - r.h - 2; moved = true; }
    }
    labels.push(r);
  }
  for (const r of labels) {
    const g = r.g;
    const hov = G.hoverItem === g;
    ctx.fillStyle = hov ? 'rgba(40,40,60,0.95)' : 'rgba(10,10,14,0.78)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    const col = g.gold ? '#e8c040' : rarityColor(g.item);
    ctx.strokeStyle = g.item && g.item.rarity !== 'normal' ? col : 'rgba(120,120,120,0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    ctx.fillStyle = col;
    ctx.fillText(r.text, r.x + r.w / 2, r.y + 12.5);
  }
  FP.labels = labels;
  G.labelRects = [];
  // paski życia potworów
  for (const e of FP.ents || []) {
    const m = e.o;
    if (e.kind !== 'mon' || m.dead || m.boss) continue;
    const show = m.hp < m.maxHp || m.rarity !== 'normal' || G.hoverMonster === m;
    if (!show || e.d > 26 || occluded(m.x, m.y)) continue;
    const s = project(m.x, 1.05 * m.scale + 0.12, m.y);
    if (!s) continue;
    const w = clamp(260 / e.d, 26, 70) * (m.rarity === 'normal' ? 1 : 1.4);
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(s.x - w / 2 - 1, s.y - 1, w + 2, 6);
    ctx.fillStyle = m.rarity === 'rare' ? '#e0a020' : m.rarity === 'magic' ? '#5070e0' : '#c02020';
    ctx.fillRect(s.x - w / 2, s.y, w * Math.max(0, m.hp / m.maxHp), 4);
    if ((m.rarity !== 'normal' && e.d < 12) || G.hoverMonster === m) {
      ctx.font = m.rarity === 'normal' ? '11px Georgia' : 'bold 12px Georgia';
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillText(m.name, s.x + 1, s.y - 4);
      ctx.fillStyle = m.rarity === 'rare' ? '#ffe066' : m.rarity === 'magic' ? '#8aa8ff' : '#e8e0d0';
      ctx.fillText(m.name, s.x, s.y - 5);
    }
  }
  // imiona postaci w mieście
  for (const n of G.npcs) {
    const dd = Math.hypot(n.x - p.x, n.y - p.y);
    if (dd > 11 || occluded(n.x, n.y)) continue;
    const s = project(n.x, n.chest ? 0.8 : 1.15, n.y);
    if (!s) continue;
    ctx.font = 'bold 12px Georgia';
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillText(n.name, s.x + 1, s.y + 1);
    ctx.fillStyle = G.hoverNpc === n ? '#ffffff' : '#ffd870';
    ctx.fillText(n.name, s.x, s.y);
    if (n.title) { ctx.font = '10px Georgia'; ctx.fillStyle = '#c8b890'; ctx.fillText(n.title, s.x, s.y + 12); }
  }
  // liczby obrażeń
  for (const q of G.popups) {
    if (occluded(q.x, q.y)) continue;
    const k = q.t / q.life;
    const s = project(q.x, 1.1 + k * 0.6, q.y);
    if (!s) continue;
    const sc = (q.big ? 1 + Math.max(0, 0.4 - k) : 1) * clamp(6 / Math.max(1, s.w), 0.7, 1.4);
    ctx.font = `bold ${Math.round(q.size * sc)}px Georgia`;
    ctx.globalAlpha = Math.min(1, (1 - k) * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillText(q.text, s.x + q.ox + 1.5, s.y + 1.5);
    ctx.fillStyle = q.color;
    ctx.fillText(q.text, s.x + q.ox, s.y);
    ctx.globalAlpha = 1;
  }
  if (!p.dead) drawHands(ctx, p);
  drawCrosshair(ctx);
}

function drawCrosshair(ctx) {
  const cx = FP.locked ? G.W / 2 : G.mouse.px, cy = FP.locked ? G.H / 2 : G.mouse.py;
  const m = G.hoverMonster, other = G.hoverNpc || G.hoverItem || G.hoverDecor || G.hoverWp;
  const col = m ? '#ff5040' : other ? '#ffd870' : 'rgba(255,255,255,0.85)';
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 3.5;
  const cross = () => {
    ctx.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(cx + dx * 4, cy + dy * 4); ctx.lineTo(cx + dx * 10, cy + dy * 10); }
    ctx.stroke();
  };
  cross();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.5;
  cross();
  let label = null;
  if (G.hoverNpc) label = `${G.hoverNpc.name} — LPM: ${G.hoverNpc.chest ? 'otwórz' : 'rozmawiaj'}`;
  else if (G.hoverItem) label = `LPM: podnieś`;
  else if (G.hoverWp) label = `${G.hoverWp.name} — LPM: teleport`;
  else if (G.hoverDecor) label = G.hoverDecor.k === 'shrine' ? 'Kapliczka — LPM: modlitwa' : 'Skrzynia — LPM: otwórz';
  if (label) {
    ctx.font = '13px Georgia';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillText(label, cx + 1, cy + 31);
    ctx.fillStyle = '#ffe8b0';
    ctx.fillText(label, cx, cy + 30);
  }
}

// ---------- broń w dłoniach ----------
const ease = (k) => k * k * (3 - 2 * k);
const sst = (a, b, u) => ease(clamp((u - a) / (b - a), 0, 1));
function drawHands(ctx, p) {
  const L = playerRigLook(p);
  const A = playerAnim(p);
  const W = G.W, H = G.H, S = Math.min(W, H * 1.4) / 1050;
  let bx = 0, by = 0;
  if (A.state === 'walk' && SETTINGS.bob) { bx = Math.sin(A.phase) * 9 * S; by = Math.abs(Math.cos(A.phase)) * 10 * S; }
  else if (A.state === 'idle') by = Math.sin(G.time * 2.2) * 2.5 * S;
  if (A.state === 'roll') by += Math.sin(Math.PI * clamp(A.u, 0, 1)) * H * 0.45;
  if (A.state === 'dash') by += 30 * S;
  const w = L.weapon;
  const kind = w ? w.kind : null;
  // parametry zamachu: obrót broni i przesunięcie dłoni
  let rot = -0.35, hx = W * 0.76, hy = H * 0.9, glow = 0, cast = 0;
  if (A.state === 'attack') {
    const u = A.u, h = A.h ?? 0.4, se = h + (1 - h) * 0.3;
    const wind = sst(0, h, u), strike = sst(h, se, u), back = sst(se + (1 - h) * 0.15, 1, u);
    const t = A.type;
    if (t === 'slash' || t === 'wide') {
      const sw = t === 'wide' ? 1.25 : 1;
      rot = lerp(lerp(-0.35, -1.25, wind), 1.15 * sw, strike);
      hx += lerp(lerp(0, W * 0.06, wind), -W * 0.36 * sw, strike) * (1 - back);
      hy += lerp(lerp(0, -H * 0.12, wind), H * 0.02, strike) * (1 - back);
      rot = lerp(rot, -0.35, back);
    } else if (t === 'overhead' || t === 'throw' || t === 'leap') {
      rot = lerp(lerp(-0.35, -2.2, wind), 0.35, strike);
      hx += lerp(lerp(0, -W * 0.08, wind), -W * 0.18, strike) * (1 - back);
      hy += lerp(lerp(0, -H * 0.3, wind), H * 0.08, strike) * (1 - back);
      rot = lerp(rot, -0.35, back);
    } else if (t === 'cast' || t === 'castUp' || t === 'roar') {
      cast = wind * (1 - back);
      glow = Math.max(wind * (1 - strike * 0.3), 0) * (1 - back);
      rot = lerp(-0.35, t === 'castUp' ? -0.05 : -0.15, cast);
      hx -= W * 0.16 * cast;
      hy -= H * (t === 'castUp' ? 0.22 : 0.1) * cast;
    }
  } else if (A.state === 'spin') {
    rot = 1.4 * Math.sin(G.time * 14);
    hx -= W * 0.2 * (0.5 + 0.5 * Math.sin(G.time * 14));
  } else if (A.state === 'leap') { rot = -2.2; hy -= H * 0.25; }
  hx += bx; hy += by;
  const sleeve = L.sleeve || '#555', glove = L.gloves ? L.gloves.col : L.skin;
  // druga ręka
  if (kind === 'bow') drawFpBow(ctx, p, L, A, W, H, S, bx, by);
  else if (L.off && L.off.kind === 'shield') drawFpShield(ctx, L.off, W * 0.14 + bx * 0.6, H * 0.93 + by * 0.8 + (A.state === 'attack' ? 20 * S : 0), S);
  else if (L.off && L.off.kind === 'focus') {
    const fx = W * 0.2 + bx, fy = H * 0.86 + by - cast * H * 0.06;
    arm(ctx, W * 0.06, H + 60 * S, fx, fy, sleeve, glove, S);
    fpGlow(ctx, fx + 10 * S, fy - 40 * S, (34 + Math.sin(G.time * 3) * 4) * S, L.off.orb || '#a0d8ff', 0.85);
  } else if (A.state === 'attack' && (A.type === 'castUp' || A.type === 'roar' || (A.type === 'cast' && !w))) {
    const fx = W * 0.26 + bx, fy = H * 0.86 - cast * H * 0.15;
    arm(ctx, W * 0.08, H + 60 * S, fx, fy, sleeve, glove, S);
    if (glow > 0.05) fpGlow(ctx, fx, fy - 20 * S, 50 * S * glow + 10 * S, w ? w.orb || '#a0d0ff' : '#ffd060', 0.4 + glow * 0.5);
  }
  if (kind === 'bow') return;
  // ręka z bronią
  arm(ctx, W * 0.98, H + 80 * S, hx, hy, sleeve, glove, S);
  if (!w || kind === 'claw') {
    if (glow > 0.05) fpGlow(ctx, hx, hy - 20 * S, 60 * S * glow, '#ffd060', 0.7);
    return;
  }
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(rot);
  drawFpWeapon(ctx, w, S, glow);
  ctx.restore();
}

function arm(ctx, x0, y0, x1, y1, sleeve, glove, S) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 58 * S;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.strokeStyle = sleeve;
  ctx.lineWidth = 54 * S;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 + (x0 - x1) * 0.18, y1 + (y0 - y1) * 0.18); ctx.stroke();
  ctx.strokeStyle = glove;
  ctx.lineWidth = 46 * S;
  ctx.beginPath(); ctx.moveTo(x1 + (x0 - x1) * 0.22, y1 + (y0 - y1) * 0.22); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.fillStyle = shade(glove, -0.1);
  ctx.beginPath(); ctx.arc(x1, y1, 26 * S, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2; ctx.stroke();
}
function fpGlow(ctx, x, y, r, col, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(255,255,255,${a})`);
  g.addColorStop(0.3, rgba(col, a * 0.85));
  g.addColorStop(1, rgba(col, 0));
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = 'source-over';
}
function poly(ctx, pts, fill, stroke = 'rgba(10,8,6,0.75)', lw = 2) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const q of pts) ctx.lineTo(q[0], q[1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
// broń w układzie dłoni: rękojeść w (0,0), ostrze w górę (-y)
function drawFpWeapon(ctx, w, S, glow) {
  const col = weaponColors(w);
  const t = w.tier || 0;
  const s = S;
  const shaft = (y0, y1, wd, c) => poly(ctx, [[-wd, y0], [wd, y0], [wd * 0.9, y1], [-wd * 0.9, y1]], c);
  switch (w.kind) {
    case 'sword': {
      const L = (320 + t * 22) * s;
      shaft(30 * s, -40 * s, 9 * s, '#3a2414');
      poly(ctx, [[-14 * s, -40 * s], [14 * s, -40 * s], [10 * s, -40 * s - L * 0.88], [0, -40 * s - L], [-10 * s, -40 * s - L * 0.88]], col.blade);
      poly(ctx, [[-2 * s, -46 * s], [2 * s, -46 * s], [1 * s, -40 * s - L * 0.85], [-1 * s, -40 * s - L * 0.85]], shade(col.blade, -0.25), null);
      poly(ctx, [[-(52 + t * 6) * s, -34 * s], [(52 + t * 6) * s, -34 * s], [(52 + t * 6) * s, -48 * s], [-(52 + t * 6) * s, -48 * s]], col.trim);
      ctx.fillStyle = col.trim;
      ctx.beginPath(); ctx.arc(0, 36 * s, 11 * s, 0, TAU); ctx.fill();
      if (col.glow) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba(col.glow, 0.4); ctx.lineWidth = 16 * s; ctx.beginPath(); ctx.moveTo(0, -50 * s); ctx.lineTo(0, -40 * s - L); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; }
      break;
    }
    case 'axe': case 'axe2h': {
      const big = w.kind === 'axe2h';
      const L = (big ? 420 : 300) * s;
      shaft(40 * s, -L, (big ? 12 : 10) * s, col.wood);
      const head = (sd) => poly(ctx, [[sd * 8 * s, -L + 10 * s], [sd * 8 * s, -L + (big ? 110 : 80) * s], [sd * (big ? 120 : 90) * s, -L + (big ? 140 : 105) * s], [sd * (big ? 135 : 100) * s, -L + 40 * s], [sd * (big ? 110 : 80) * s, -L - 30 * s]], col.blade);
      head(1);
      if (big) head(-1);
      if (col.glow) fpGlow(ctx, 50 * s, -L + 40 * s, 90 * s, col.glow, 0.4);
      break;
    }
    case 'mace': case 'mace2h': {
      const big = w.kind === 'mace2h';
      const L = (big ? 400 : 280) * s;
      shaft(40 * s, -L, (big ? 13 : 10) * s, col.wood);
      if (big) poly(ctx, [[-70 * s, -L - 10 * s], [70 * s, -L - 10 * s], [70 * s, -L + 70 * s], [-70 * s, -L + 70 * s]], shade(col.blade, -0.2));
      else {
        if (t >= 2) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; poly(ctx, [[Math.cos(a) * 30 * s, -L + Math.sin(a) * 30 * s], [Math.cos(a + 0.2) * 30 * s, -L + Math.sin(a + 0.2) * 30 * s], [Math.cos(a + 0.1) * 62 * s, -L + Math.sin(a + 0.1) * 62 * s]], col.blade); }
        ctx.fillStyle = shade(col.blade, -0.15);
        ctx.beginPath(); ctx.arc(0, -L, (42 + t * 3) * s, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(10,8,6,0.7)'; ctx.lineWidth = 2; ctx.stroke();
      }
      if (col.glow) fpGlow(ctx, 0, -L, 100 * s, col.glow, 0.4);
      break;
    }
    case 'staff': {
      const L = 520 * s;
      shaft(160 * s, -L, 11 * s, col.wood);
      if (t >= 2) { ctx.strokeStyle = col.trim; ctx.lineWidth = 6 * s; ctx.beginPath(); ctx.arc(0, -L - 10 * s, 32 * s, Math.PI * 0.15, Math.PI * 0.85, true); ctx.stroke(); }
      fpGlow(ctx, 0, -L - 30 * s, (70 + t * 8) * s * (1 + glow * 0.8), w.orb || '#ff9030', 0.75 + glow * 0.25);
      ctx.fillStyle = rgba(w.orb || '#ff9030', 0.95);
      ctx.beginPath(); ctx.arc(0, -L - 30 * s, 20 * s, 0, TAU); ctx.fill();
      break;
    }
    case 'wand': {
      const L = 200 * s;
      shaft(30 * s, -L, 7 * s, t >= 2 ? '#d8d0c0' : '#3a2a3a');
      fpGlow(ctx, 0, -L - 8 * s, (48 + t * 6) * s * (1 + glow), w.orb || '#80c0ff', 0.8);
      break;
    }
    default: break;
  }
}

function drawFpShield(ctx, o, x, y, S) {
  const t = o.tier || 0;
  const s = S * 2.2;
  const base = t === 5 ? '#2a1e36' : t === 4 ? '#3a5a7a' : t === 0 ? '#7a5430' : '#8a8e96';
  let pts;
  if (t <= 1) { pts = []; for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; pts.push([Math.cos(a) * (t ? 70 : 58) * s, Math.sin(a) * (t ? 70 : 58) * s]); } }
  else if (t === 3) pts = [[-60 * s, -90 * s], [60 * s, -90 * s], [60 * s, 70 * s], [0, 100 * s], [-60 * s, 70 * s]];
  else pts = [[0, -95 * s], [60 * s, -60 * s], [55 * s, 25 * s], [0, 115 * s], [-55 * s, 25 * s], [-60 * s, -60 * s]];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.12);
  poly(ctx, pts, base, 'rgba(10,8,6,0.8)', 3);
  ctx.strokeStyle = o.unique ? '#e8862a' : t >= 3 ? '#c9a94a' : '#b8bcc4';
  ctx.lineWidth = 6 * S;
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const q of pts) ctx.lineTo(q[0], q[1]); ctx.closePath(); ctx.stroke();
  poly(ctx, pts.map((q) => [q[0] * 0.55, q[1] * 0.55]), t === 0 ? '#b8bcc4' : o.emblem || '#933', null);
  if (GLOW[t]) fpGlow(ctx, 0, 0, 90 * S, GLOW[t], 0.5);
  ctx.restore();
}

function drawFpBow(ctx, p, L, A, W, H, S, bx, by) {
  const w = L.weapon, t = w.tier || 0;
  let draw = 0, raise = 0.35;
  if (A.state === 'attack') {
    const h = A.h ?? 0.4;
    draw = A.u < h ? ease(A.u / h) : Math.max(0, 1 - (A.u - h) * 8);
    raise = 1;
  }
  const gx = W * 0.5 + bx - (1 - raise) * W * 0.12, gy = H * 0.62 + by + (1 - raise) * H * 0.3;
  const half = (230 + t * 10) * S;
  const tilt = 0.15 + (1 - raise) * 0.5;
  const top = [gx + Math.sin(tilt) * half, gy - Math.cos(tilt) * half], bot = [gx - Math.sin(tilt) * half, gy + Math.cos(tilt) * half];
  const ctrl = [gx - 90 * S * Math.cos(tilt), gy - 90 * S * Math.sin(tilt)];
  const nock = [gx + (40 + draw * 170) * S, gy + (10 + draw * 60) * S];
  // lewa ręka trzyma łuk
  arm(ctx, W * 0.12, H + 80 * S, gx, gy, L.sleeve, L.gloves ? L.gloves.col : L.skin, S);
  ctx.strokeStyle = 'rgba(235,230,210,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(nock[0], nock[1]); ctx.lineTo(bot[0], bot[1]); ctx.stroke();
  const wood = t >= 4 ? (t === 5 ? '#4a3a7a' : '#d8e8f0') : ['#6a4a2a', '#5a3a1e', '#4a3018', '#3a2414'][t];
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(10,8,6,0.7)'; ctx.lineWidth = 22 * S;
  ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.quadraticCurveTo(ctrl[0], ctrl[1], bot[0], bot[1]); ctx.stroke();
  ctx.strokeStyle = wood; ctx.lineWidth = 16 * S;
  ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.quadraticCurveTo(ctrl[0], ctrl[1], bot[0], bot[1]); ctx.stroke();
  if (GLOW[t] || w.unique) fpGlow(ctx, gx - 40 * S, gy, 120 * S, GLOW[t] || '#e8862a', 0.3);
  if (draw > 0.05) {
    const tip = [gx - 110 * S, gy - 30 * S];
    ctx.strokeStyle = '#d8c8a0'; ctx.lineWidth = 6 * S;
    ctx.beginPath(); ctx.moveTo(nock[0], nock[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    poly(ctx, [[tip[0] - 26 * S, tip[1] - 6 * S], [tip[0] + 4 * S, tip[1] - 12 * S], [tip[0] + 2 * S, tip[1] + 8 * S]], '#c8ccd4');
  }
  // prawa ręka przy cięciwie
  arm(ctx, W * 0.95, H + 80 * S, nock[0] + 18 * S, nock[1] + 10 * S, L.sleeve, L.gloves ? L.gloves.col : L.skin, S);
}
