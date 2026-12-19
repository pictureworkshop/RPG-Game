// Szkieletowa postać 2.5D: kości liczone w 3D i rzutowane izometrycznie.
// Dzięki temu postać obraca się płynnie w każdym kierunku, a animacje (chód, ataki, czary,
// przewrót, śmierć) i wygląd każdego przedmiotu są liczone na bieżąco.
import { G } from './state.js';
import { BASES } from './data/items.js';
import { CLASSES } from './data/classes.js';
import { shade, rgba, clamp, lerp } from './util.js';

const TAU = Math.PI * 2;
const PI = Math.PI;
const KX = 0.7071, KY = 0.3536;
const ease = (k) => k * k * (3 - 2 * k);
const sstep = (a, b, u) => ease(clamp((u - a) / (b - a), 0, 1));

// ---------- wektory (r = w prawo, f = do przodu, z = w górę; w układzie postaci) ----------
const V = (r, f, z) => ({ r, f, z });
const add = (a, b) => V(a.r + b.r, a.f + b.f, a.z + b.z);
const sub = (a, b) => V(a.r - b.r, a.f - b.f, a.z - b.z);
const mul = (a, k) => V(a.r * k, a.f * k, a.z * k);
const len = (a) => Math.hypot(a.r, a.f, a.z);
const norm = (a) => mul(a, 1 / (len(a) || 1));
const dot = (a, b) => a.r * b.r + a.f * b.f + a.z * b.z;
const cross = (a, b) => V(a.f * b.z - a.z * b.f, a.z * b.r - a.r * b.z, a.r * b.f - a.f * b.r);
const lerpV = (a, b, k) => V(lerp(a.r, b.r, k), lerp(a.f, b.f, k), lerp(a.z, b.z, k));
function rotZ(v, a) { const c = Math.cos(a), s = Math.sin(a); return V(v.r * c - v.f * s, v.r * s + v.f * c, v.z); }
function rotX(v, a) { const c = Math.cos(a), s = Math.sin(a); return V(v.r, v.f * c + v.z * s, v.z * c - v.f * s); }

// kierunek ramienia: s = odwiedzenie w bok, p = wymach do przodu, y = obrót wokół pionu
function armDir(side, s, p, y) {
  return rotZ(V(side * Math.sin(s) * Math.cos(p), Math.cos(s) * Math.sin(p), -Math.cos(s) * Math.cos(p)), side * y);
}
// kierunek broni: wp = pochylenie (0 w dół, PI/2 przód, PI w górę), wy = obrót (dodatni w lewo)
function weapDir(wp, wy) { return rotZ(V(0, Math.sin(wp), -Math.cos(wp)), wy); }

// ---------- pozy ----------
function basePose() {
  return {
    legR: { a: 0, k: 0.06 }, legL: { a: 0, k: 0.06 }, spread: 0,
    armR: { p: 0.12, s: 0.2, y: 0, e: 0.25 }, armL: { p: 0.12, s: 0.2, y: 0, e: 0.25 },
    lean: 0, twist: 0, wp: 1.2, wy: -0.25, ikL: null, ikR: null, bodyF: 0,
    pitch: 0, pz: 10, drop: 0, capeSway: 0, glowR: 0, glowL: 0, bowDraw: 0, headUp: 0, bowAim: 1.5,
  };
}
const NUM_KEYS = ['spread', 'lean', 'twist', 'wp', 'wy', 'bodyF', 'pitch', 'pz', 'drop', 'capeSway', 'glowR', 'glowL', 'bowDraw', 'headUp', 'bowAim'];
function clonePose(P) {
  return { ...P, legR: { ...P.legR }, legL: { ...P.legL }, armR: { ...P.armR }, armL: { ...P.armL } };
}
function over(P, key) {
  const o = clonePose(P);
  for (const k in key) {
    if (['legR', 'legL', 'armR', 'armL'].includes(k)) Object.assign(o[k], key[k]);
    else o[k] = key[k];
  }
  return o;
}
function mixPose(A, B, k) {
  const o = clonePose(A);
  for (const n of NUM_KEYS) o[n] = lerp(A[n], B[n], k);
  for (const g of ['legR', 'legL', 'armR', 'armL']) for (const f in A[g]) o[g][f] = lerp(A[g][f], B[g][f], k);
  o.ikL = k < 0.5 ? A.ikL : B.ikL;
  o.ikR = k < 0.5 ? A.ikR : B.ikR;
  return o;
}

const TWO_H = { axe2h: 1, mace2h: 1 };
function holdPose(P, wk) {
  switch (wk) {
    case 'sword': case 'axe': case 'mace':
      P.armR = { p: 0.55, s: 0.28, y: 0.1, e: 0.75 }; P.wp = 1.8; P.wy = -0.2; break;
    case 'axe2h': case 'mace2h':
      P.armR = { p: 0.5, s: 0.18, y: 0.35, e: 0.95 }; P.wp = 2.4; P.wy = 0.55; P.ikL = 'weapon'; break;
    case 'staff':
      P.armR = { p: 0.35, s: 0.28, y: 0, e: 0.95 }; P.wp = 3.0; P.wy = 0; break;
    case 'wand':
      P.armR = { p: 0.45, s: 0.25, y: 0, e: 0.8 }; P.wp = 1.6; P.wy = -0.2; break;
    case 'bow':
      P.armL = { p: 0.4, s: 0.25, y: 0, e: 0.35 }; P.bowAim = 0.5; break;
    case 'claw':
      P.armR = { p: 0.6, s: 0.3, y: 0, e: 1.1 }; P.armL = { p: 0.6, s: 0.3, y: 0, e: 1.1 }; break;
  }
}

// klucze animacji ataków: [zamach, uderzenie]
function attackKeys(type, wk) {
  const staff = wk === 'staff';
  switch (type) {
    case 'slash': return [
      { armR: { p: 0.9, s: 1.25, y: -1.1, e: 0.35 }, wp: 1.85, wy: -2.0, twist: -0.55, lean: -0.05, legR: { a: -0.25, k: 0.2 }, legL: { a: 0.3, k: 0.2 } },
      { armR: { p: 0.8, s: 1.2, y: 1.6, e: 0.15 }, wp: 1.6, wy: 1.1, twist: 0.6, lean: 0.22, legR: { a: 0.35, k: 0.3 }, legL: { a: -0.3, k: 0.15 }, bodyF: 2.5 }];
    case 'wide': return [
      { armR: { p: 0.9, s: 1.35, y: -1.4, e: 0.25 }, wp: 1.75, wy: -2.4, twist: -0.85, lean: -0.05, legR: { a: -0.3, k: 0.25 }, legL: { a: 0.35, k: 0.25 }, spread: 1.5 },
      { armR: { p: 0.85, s: 1.3, y: 2.1, e: 0.1 }, wp: 1.6, wy: 1.7, twist: 0.95, lean: 0.25, legR: { a: 0.4, k: 0.4 }, legL: { a: -0.35, k: 0.2 }, bodyF: 2, spread: 1.5 }];
    case 'overhead': return [
      { armR: { p: 2.85, s: 0.25, y: 0.2, e: 0.35 }, wp: 3.9, wy: 0.2, lean: -0.2, legR: { a: 0.2, k: 0.2 }, legL: { a: -0.2, k: 0.15 } },
      { armR: { p: 0.75, s: 0.2, y: 0.2, e: 0.2 }, wp: 1.25, wy: 0.15, lean: 0.42, legR: { a: 0.45, k: 0.95 }, legL: { a: -0.35, k: 0.45 }, bodyF: 2 }];
    case 'throw': return [
      { armR: { p: 2.7, s: 0.5, y: -0.4, e: 1.3 }, wp: 3.6, wy: -0.3, twist: -0.5, lean: -0.1, legR: { a: -0.25, k: 0.2 }, legL: { a: 0.3, k: 0.2 } },
      { armR: { p: 0.95, s: 0.3, y: 0.5, e: 0.1 }, wp: 1.4, wy: 0.4, twist: 0.5, lean: 0.25, legR: { a: 0.3, k: 0.3 }, legL: { a: -0.3, k: 0.1 }, bodyF: 2 }];
    case 'bow': case 'bowUp': {
      const aim = type === 'bowUp' ? 2.35 : 1.57;
      return [
        { armL: { p: aim, s: 0.12, y: 0.12, e: 0 }, ikR: 'draw', bowDraw: 1, bowAim: aim, twist: -0.2, lean: type === 'bowUp' ? -0.25 : 0, legR: { a: -0.2, k: 0.15 }, legL: { a: 0.25, k: 0.15 } },
        { armL: { p: aim, s: 0.12, y: 0.12, e: 0 }, ikR: null, armR: { p: 1.0, s: 0.7, y: -0.7, e: 1.1 }, bowDraw: 0, bowAim: aim, twist: -0.2, lean: type === 'bowUp' ? -0.25 : 0, legR: { a: -0.2, k: 0.15 }, legL: { a: 0.25, k: 0.15 } }];
    }
    case 'cast': return [
      { armR: { p: 0.9, s: 0.35, y: 0.4, e: 1.6 }, armL: { p: 0.7, s: 0.4, y: 0.3, e: 1.4 }, glowR: 0.7, glowL: 0.4, lean: -0.05, twist: -0.25, wp: staff ? 2.4 : 1.3, legR: { a: -0.15, k: 0.15 }, legL: { a: 0.2, k: 0.15 } },
      { armR: { p: 1.5, s: 0.15, y: 0.05, e: 0.05 }, armL: { p: 0.55, s: 0.45, y: 0.2, e: 1.0 }, glowR: 1, glowL: 0.2, twist: 0.3, lean: 0.15, wp: staff ? 1.95 : 1.55, wy: 0, legR: { a: 0.25, k: 0.2 }, legL: { a: -0.2, k: 0.1 }, bodyF: 1 }];
    case 'castUp': return [
      { armR: { p: 0.3, s: 2.5, y: 0.2, e: 0.3 }, armL: { p: 0.3, s: 2.5, y: 0.2, e: 0.3 }, glowR: 1, glowL: 1, lean: -0.2, headUp: 1, wp: staff ? 3.05 : 2.6, wy: 0 },
      { armR: { p: 1.0, s: 0.55, y: 0.3, e: 0.2 }, armL: { p: 1.0, s: 0.55, y: 0.3, e: 0.2 }, glowR: 0.6, glowL: 0.6, lean: 0.3, legR: { a: 0.35, k: 0.85 }, legL: { a: -0.2, k: 0.5 }, wp: staff ? 2.2 : 1.5, wy: 0 }];
    case 'roar': return [
      { armR: { p: 0.5, s: 1.3, y: -0.2, e: 0.9 }, armL: { p: 0.5, s: 1.3, y: -0.2, e: 0.9 }, lean: -0.3, headUp: 1, spread: 2, legR: { a: 0.15, k: 0.3 }, legL: { a: -0.15, k: 0.3 } },
      { armR: { p: 0.9, s: 1.45, y: -0.1, e: 0.5 }, armL: { p: 0.9, s: 1.45, y: -0.1, e: 0.5 }, lean: -0.1, headUp: 0.6, spread: 2.5, legR: { a: 0.25, k: 0.6 }, legL: { a: -0.2, k: 0.5 } }];
  }
  return attackKeys('slash', wk);
}

// anim: { state, t, u, h, type, phase, run, hit }
function computePose(anim, L) {
  const wk = L.weapon ? L.weapon.kind : null;
  let P = basePose();
  holdPose(P, wk);
  if (L.hunched) P.lean += 0.35;
  const st = anim.state;
  if (st === 'idle') {
    const t = anim.t || 0;
    P.lean += Math.sin(t * 2.2) * 0.02;
    P.armR.p += Math.sin(t * 2.2) * 0.04;
    P.armL.p += Math.sin(t * 2.2 + 1) * 0.04;
  }
  if (st === 'walk' || st === 'dash') {
    const ph = anim.phase;
    const A = st === 'dash' ? 0.85 : anim.run ? 0.68 : 0.55;
    for (const [lg, off] of [[P.legR, 0], [P.legL, PI]]) {
      lg.a = A * Math.sin(ph + off);
      lg.k = 0.15 + 1.0 * Math.max(0, Math.cos(ph + off));
    }
    const holdR = wk && wk !== 'bow' ? 0.3 : 1, holdL = wk === 'bow' || TWO_H[wk] || L.off?.kind === 'shield' ? 0.35 : 1;
    P.armR.p += -0.5 * Math.sin(ph) * holdR;
    P.armL.p += 0.5 * Math.sin(ph) * holdL;
    P.twist += 0.12 * Math.sin(ph);
    P.lean += st === 'dash' ? 0.45 : anim.run ? 0.14 : 0.08;
    P.capeSway = st === 'dash' ? 6 : 3.5;
    if (st === 'dash') { P.armL = { p: 1.3, s: 0.3, y: 0.25, e: 0.4 }; P.armR.p -= 0.3; }
  }
  if (st === 'attack') {
    const u = anim.u, h = anim.h ?? 0.4;
    const [W, S] = attackKeys(anim.type, wk);
    const Wp = over(P, W), Sp = over(Wp, S);
    const sEnd = h + (1 - h) * 0.32;
    if (u < h) P = mixPose(P, Wp, sstep(0, h, u));
    else if (u < sEnd) P = mixPose(Wp, Sp, sstep(h, sEnd, u));
    else P = mixPose(Sp, P, sstep(sEnd + (1 - h) * 0.1, 1, u));
    if (TWO_H[wk]) P.ikL = 'weapon';
  }
  if (st === 'spin') {
    P = over(P, { armR: { p: 0.9, s: 1.45, y: 0.3, e: 0.05 }, armL: { p: 0.6, s: 1.3, y: 0, e: 0.3 }, wp: 1.65, wy: -1.25, lean: 0.15,
      legR: { a: 0.25, k: 0.35 }, legL: { a: -0.25, k: 0.35 }, spread: 1.5, capeSway: 5 });
    if (TWO_H[wk]) P.ikL = 'weapon';
  }
  if (st === 'roll') {
    const u = clamp(anim.u, 0, 1);
    P = over(P, { legR: { a: 1.15, k: 2.1 }, legL: { a: 1.0, k: 2.0 }, armR: { p: 1.2, s: 0.3, y: 0.3, e: 1.8 }, armL: { p: 1.2, s: 0.3, y: 0.3, e: 1.8 }, ikL: null });
    P.pitch = ease(u) * TAU;
    P.pz = 7;
    P.drop = 6.5 * Math.sin(PI * clamp(u * 1.15, 0, 1));
    P.spread = -1.5;
    P.wp = 0.6;
  }
  if (st === 'leap') {
    P = over(P, { legR: { a: 0.9, k: 1.7 }, legL: { a: 0.35, k: 1.3 }, armR: { p: 2.85, s: 0.25, y: 0.2, e: 0.35 }, wp: 3.9, lean: -0.15, capeSway: 6 });
    if (TWO_H[wk]) P.ikL = 'weapon';
  }
  if (st === 'stun') {
    const t = anim.t || 0;
    P.lean += Math.sin(t * 6) * 0.15;
    P.twist += Math.sin(t * 4) * 0.25;
    P.armR = { p: 0.1, s: 0.3, y: 0, e: 0.2 };
  }
  if (st === 'dead') {
    const k = ease(clamp((anim.t || 0) / 0.55, 0, 1));
    P = over(P, { armR: { p: 0.6, s: 0.25 + k * 1.0, y: 0, e: 0.5 }, armL: { p: 0.6, s: 0.25 + k * 1.1, y: 0, e: 0.6 }, legR: { a: 0.25 * k, k: 0.2 }, legL: { a: -0.1 * k, k: 0.3 }, ikL: null, ikR: null });
    P.pitch = -k * 1.52 - Math.sin(k * PI) * 0.12;
    P.pz = 0;
    P.wp = 1.4;
  }
  if (anim.hit > 0 && st !== 'dead') {
    P.lean -= 0.28 * anim.hit;
    P.armR.s += 0.25 * anim.hit;
    P.armL.s += 0.25 * anim.hit;
  }
  return P;
}

// ---------- rozwiązywanie szkieletu ----------
function ik(S, T, a, b, pole) {
  let d = sub(T, S);
  let dl = len(d);
  const maxL = a + b - 0.05;
  if (dl > maxL) { d = mul(d, maxL / dl); dl = maxL; T = add(S, d); }
  if (dl < 0.5) dl = 0.5;
  const dn = norm(d);
  const x = (a * a - b * b + dl * dl) / (2 * dl);
  const h = Math.sqrt(Math.max(0, a * a - x * x));
  let pp = sub(pole, mul(dn, dot(pole, dn)));
  pp = norm(pp);
  return { elbow: add(add(S, mul(dn, x)), mul(pp, h)), hand: T };
}

function solve(P, L) {
  const b = L.bulk;
  const J = {};
  const legs = {};
  for (const side of [1, -1]) {
    const lg = side > 0 ? P.legR : P.legL;
    legs[side] = { lg, h: 8 * Math.cos(lg.a) + 8 * Math.cos(lg.a - lg.k) };
  }
  const hipZ = Math.max(legs[1].h, legs[-1].h);
  const pel = V(0, P.bodyF, hipZ);
  const tRot = (v) => rotX(rotZ(v, P.twist), P.lean);
  const T = (v) => add(pel, tRot(v));
  // ciało: obrót całej postaci (przewrót, upadek)
  const bodyRot = (v) => {
    const w = P.pitch ? add(rotX(sub(v, V(0, 0, P.pz)), P.pitch), V(0, 0, P.pz)) : v;
    return P.drop ? V(w.r, w.f, w.z - P.drop) : w;
  };
  const bodyDir = (v) => (P.pitch ? rotX(v, P.pitch) : v);
  J.pel = pel;
  for (const side of [1, -1]) {
    const lg = legs[side].lg;
    const hip = add(pel, V((3.2 * b + P.spread) * side, 0, 0));
    const knee = add(hip, mul(V(0, Math.sin(lg.a), -Math.cos(lg.a)), 8));
    const foot = add(knee, mul(V(0, Math.sin(lg.a - lg.k), -Math.cos(lg.a - lg.k)), 8));
    const toe = add(foot, V(0, 3.4, 0.2));
    J['hip' + side] = hip; J['knee' + side] = knee; J['foot' + side] = foot; J['toe' + side] = toe;
  }
  J.neck = T(V(0, 0, 17.5));
  J.head = T(V(0, 0.8, 23.5 + P.headUp * 0.4));
  J.faceDir = tRot(rotX(V(0, 1, 0), -P.headUp * 0.35));
  J.rightDir = tRot(V(1, 0, 0));
  J.fwdDir = tRot(V(0, 1, 0));
  J.upDir = tRot(V(0, 0, 1));
  // tułów (prostopadłościan)
  const tw = L.torso.kind === 'plate' ? 7.2 : 6.6;
  const bw = L.torso.kind === 'plate' ? 5.8 : 5.4;
  J.box = [V(-bw * b, 3.1, 0.3), V(bw * b, 3.1, 0.3), V(bw * b, -2.9, 0.3), V(-bw * b, -2.9, 0.3),
    V(-tw * b, 3.6, 15.6), V(tw * b, 3.6, 15.6), V(tw * b, -3.4, 15.6), V(-tw * b, -3.4, 15.6)].map(T);
  // ramiona
  for (const side of [1, -1]) {
    const ap = side > 0 ? P.armR : P.armL;
    const sh = T(V(6.6 * b * side, 0, 15.2));
    const u = tRot(armDir(side, ap.s, ap.p, ap.y));
    const fd = tRot(armDir(side, ap.s, ap.p + ap.e, ap.y));
    let elbow = add(sh, mul(u, 7));
    let hand = add(elbow, mul(fd, 7));
    J['sh' + side] = sh; J['el' + side] = elbow; J['ha' + side] = hand;
  }
  J.wdir = tRot(weapDir(P.wp, P.wy));
  // chwyt oburęczny / naciąganie cięciwy
  if (P.ikL === 'weapon') {
    const r = ik(J['sh-1'], add(J.ha1, mul(J.wdir, 5)), 7, 7, add(mul(J.rightDir, -1), V(0, 0, -1)));
    J['el-1'] = r.elbow; J['ha-1'] = r.hand;
  }
  if (P.ikR === 'draw') {
    const grip = J['ha-1'];
    const anchor = T(V(2.5, 2.5, 15));
    const target = lerpV(grip, anchor, 0.25 + 0.75 * P.bowDraw);
    const r = ik(J.sh1, target, 7, 7, add(J.rightDir, V(0, -0.5, -0.3)));
    J.el1 = r.elbow; J.ha1 = r.hand;
  }
  J.bowDir = tRot(weapDir(P.bowAim, 0));
  // peleryna i kołczan
  const sway = P.capeSway + Math.sin((G.time || 0) * 3) * 0.6;
  J.cape = [T(V(-5.6 * b, -3.6, 15)), T(V(5.6 * b, -3.6, 15)), add(T(V(7.2 * b, -3.9, 0)), V(0, -sway, -14 + hipZ * 0.05)), add(T(V(-7.2 * b, -3.9, 0)), V(0, -sway, -14 + hipZ * 0.05))];
  J.quiver = [T(V(2.2 * b, -4.4, 2)), T(V(4.6 * b, -4.8, 17))];
  // obrót ciała
  for (const k in J) {
    if (k.endsWith('Dir') || k === 'wdir') J[k] = bodyDir(J[k]);
    else if (Array.isArray(J[k])) J[k] = J[k].map(bodyRot);
    else J[k] = bodyRot(J[k]);
  }
  J.P = P;
  return J;
}

// ---------- kolory ekwipunku ----------
const METAL = ['#6e7278', '#80858c', '#9aa0a8', '#b4bac4', '#86aacc', '#4a3e5a'];
const LEATHER = ['#7a5434', '#6a4428', '#56602e', '#34343a', '#3e5a78', '#2c3240'];
const CLOTH = ['#cfc6b0', '#4a6aa8', '#6a3a8a', '#2a2a36', '#2e8aa8', '#5a1a6a'];
const BLADE = ['#a8acb2', '#c0c4ca', '#d8dce2', '#e8ecf2', '#c4e8ff', '#a888d8'];
const GEM = ['#e8e0d0', '#e8a030', '#40b060', '#3050c0', '#d03040', '#a040e0'];
export const GLOW = [null, null, null, null, '#60d0ff', '#c060ff'];
const GOLD = '#c9a94a';
const UNIQUE = '#e8862a';
const kindOf = (base) => (base.endsWith('_heavy') ? 'heavy' : base.endsWith('_light') ? 'light' : 'cloth');
const tableFor = (k) => (k === 'heavy' ? METAL : k === 'light' ? LEATHER : CLOTH);

// wygląd z ekwipunku (gracz i portrety)
export function gearLook(clsId, equip) {
  const C = CLASSES[clsId].look;
  const e = equip || {};
  const L = {
    skin: C.skin, hair: C.hair, bulk: C.scale > 1.1 ? 1.18 : 1, ears: C.ears, tusks: C.tusks, beard: C.beard, longHair: C.longHair,
    cape: C.cape, capeTrim: C.trim, eyes: null,
  };
  const ch = e.chest;
  if (ch) {
    const k = kindOf(ch.base), t = ch.tier || 0;
    const col = t === 0 ? C.armor : tableFor(k)[t];
    L.torso = { kind: k === 'heavy' ? 'plate' : k === 'light' ? 'leather' : 'robe', col, tier: t, trim: ch.rarity === 'unique' ? UNIQUE : t >= 3 ? GOLD : shade(col, 0.3), glow: GLOW[t] };
    L.sleeve = k === 'heavy' ? shade(col, -0.1) : col;
    L.pants = k === 'heavy' ? shade(METAL[Math.max(0, t - 1)], -0.15) : shade(C.armor, -0.4);
  } else {
    L.torso = { kind: C.robe ? 'robe' : 'cloth', col: C.armor, trim: C.trim, tier: 0 };
    L.sleeve = C.armor;
    L.pants = shade(C.armor, -0.4);
  }
  if (C.robe || L.torso.kind === 'robe') {
    const col = L.torso.kind === 'robe' ? L.torso.col : C.armor;
    L.robe = { col, trim: L.torso.kind === 'robe' ? L.torso.trim : C.trim };
    if (L.torso.kind !== 'plate' && L.torso.kind !== 'leather') L.torso.kind = 'robe';
  }
  const bt = e.boots;
  L.boots = bt ? { kind: kindOf(bt.base), col: tableFor(kindOf(bt.base))[bt.tier || 0], glow: GLOW[bt.tier || 0] } : { kind: 'shoe', col: '#4a3424' };
  const gl = e.gloves;
  L.gloves = gl ? { kind: kindOf(gl.base), col: tableFor(kindOf(gl.base))[gl.tier || 0], glow: GLOW[gl.tier || 0] } : null;
  const hm = e.helm;
  if (hm) {
    const k = kindOf(hm.base), t = hm.tier || 0;
    L.helm = { kind: k, tier: t, col: k === 'cloth' ? (t >= 5 ? '#3a2a4a' : GOLD) : tableFor(k)[t], glow: GLOW[t], gem: GEM[t], plume: C.cape, unique: hm.rarity === 'unique' };
  } else if (C.hat) L.helm = { kind: 'hat', col: C.armor, trim: C.trim };
  const be = e.belt;
  if (be) {
    const t = be.tier || 0;
    L.belt = { tier: t, col: ['#a08a60', '#6a4428', '#5a3a22', '#4a2e1a', '#3a3a48', '#2a1a2e'][t], buckle: t >= 5 ? '#a040e0' : t >= 3 ? GOLD : '#9aa0a8', glow: GLOW[t], unique: be.rarity === 'unique' };
  }
  if (e.amulet) L.amulet = GEM[e.amulet.tier || 0];
  const w = e.weapon;
  if (w) L.weapon = { kind: w.base, tier: w.tier || 0, unique: w.rarity === 'unique', orb: clsId === 'wizard' ? '#ff9030' : clsId === 'sorceress' ? '#80d0ff' : GEM[w.tier || 0] };
  const o = e.offhand;
  if (o) L.off = { kind: o.base, tier: o.tier || 0, emblem: C.cape, unique: o.rarity === 'unique', orb: clsId === 'wizard' ? '#ffb060' : '#a0d8ff' };
  return L;
}

// wygląd z ekwipunku startowego klasy (portrety w menu)
export function classPreviewLook(clsId) {
  const eq = {};
  for (const base of CLASSES[clsId].start) {
    const sl = BASES[base].slot;
    eq[sl === 'ring' ? 'ring1' : sl] = { base, tier: 0, rarity: 'normal' };
  }
  return gearLook(clsId, eq);
}

// konwersja starego opisu wyglądu (potwory, NPC)
export function legacyLook(o) {
  const L = {
    skin: o.skin, hair: o.hair, bulk: o.bulk || 1, ears: o.ears, tusks: o.tusks, beard: o.beard, longHair: o.longHair, horns: o.horns,
    eyes: o.eyes, cape: o.cape, capeTrim: o.trim, skeleton: o.skeleton, hunched: o.hunched,
  };
  const kind = o.skeleton ? 'bones' : o.wrapped ? 'wrapped' : o.robe ? 'robe' : 'cloth';
  L.torso = { kind, col: o.wrapped ? o.skin : o.armor, trim: o.trim || shade(o.armor, 0.25), tier: 0 };
  L.sleeve = o.wrapped ? o.skin : o.armor;
  if (o.robe) L.robe = { col: o.armor, trim: o.trim || shade(o.armor, 0.3) };
  L.pants = o.skeleton ? o.skin : o.wrapped ? o.skin : shade(o.armor, -0.35);
  L.boots = o.skeleton || o.wrapped ? { kind: 'none', col: o.skin } : { kind: 'shoe', col: shade(o.armor, -0.5) };
  if (o.hood) L.helm = { kind: 'light', tier: 0, col: o.armor };
  else if (o.helm) L.helm = { kind: 'heavy', tier: 1, col: o.helm };
  else if (o.hat) L.helm = { kind: 'hat', col: o.armor, trim: o.trim };
  if (o.weapon) L.weapon = { kind: o.weapon, tier: 0, orb: o.orb };
  if (o.shield) L.off = { kind: 'shield', tier: 1, emblem: o.cape || '#933' };
  else if (o.offhand === 'focus') L.off = { kind: 'focus', tier: 1, orb: o.orb || '#a0d8ff' };
  return L;
}

// ---------- rysowanie ----------
let ctxR, Fx, Fy, Rx, Ry;
// kamera: domyślnie izometryczna (30° nad ziemią); widok z oczu używa niskiego kąta
const VIEW = { sinE: 0.5, cosE: 0.866, zf: 1 };
export function setRigView(elevDeg) {
  if (elevDeg == null) { VIEW.sinE = 0.5; VIEW.cosE = 0.866; VIEW.zf = 1; return; }
  const e = (elevDeg * Math.PI) / 180;
  VIEW.sinE = Math.sin(e); VIEW.cosE = Math.cos(e); VIEW.zf = Math.cos(e);
}
function pr(v) {
  const X = v.r * Rx + v.f * Fx, Y = v.r * Ry + v.f * Fy;
  const dd = (X + Y) * KX;
  return { x: (X - Y) * KX, y: dd * VIEW.sinE - v.z * VIEW.zf, d: X + Y };
}
// czy kierunek jest zwrócony do kamery
function facesCam(n) {
  const X = n.r * Rx + n.f * Fx, Y = n.r * Ry + n.f * Fy;
  return (X + Y) * KX * VIEW.cosE + n.z * VIEW.sinE;
}
// jasność ściany zależnie od kierunku światła (z lewej-góry)
function lit(col, n) {
  const X = n.r * Rx + n.f * Fx;
  const l = -X * 0.35 + n.z * 0.45 + 0.1;
  return shade(col, clamp(l, -0.45, 0.35));
}
function seg(a, b, w, col, outline = true) {
  const c = ctxR;
  c.lineCap = 'round';
  if (outline) {
    c.strokeStyle = 'rgba(10,8,6,0.55)';
    c.lineWidth = w + 1.6;
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  }
  c.strokeStyle = col;
  c.lineWidth = w;
  c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
}
function fillPoly(pts, col, stroke) {
  const c = ctxR;
  c.beginPath();
  c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
  c.closePath();
  if (col) { c.fillStyle = col; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
}
function circle(p, r, col, stroke) {
  const c = ctxR;
  c.beginPath();
  c.arc(p.x, p.y, r, 0, TAU);
  if (col) { c.fillStyle = col; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
}
function glowDot(p, r, col, a = 0.8) {
  const c = ctxR;
  const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
  g.addColorStop(0, rgba('#ffffff', a));
  g.addColorStop(0.35, rgba(col, a * 0.8));
  g.addColorStop(1, rgba(col, 0));
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = g;
  c.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  c.globalCompositeOperation = 'source-over';
}
const lerpP = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
function hull(pts) {
  const p = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  up.pop(); lo.pop();
  return lo.concat(up);
}

// główna funkcja: x,y = punkt na ziemi (ekran), sc = skala, facing = kąt w świecie
export function drawRig(ctx, x, y, sc, facing, anim, L) {
  const P = computePose(anim, L);
  const J = solve(P, L);
  ctxR = ctx;
  Fx = Math.cos(facing); Fy = Math.sin(facing); Rx = -Fy; Ry = Fx;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  // cień
  const lying = Math.abs(P.pitch) > 0.8 && anim.state === 'dead';
  ctx.fillStyle = 'rgba(0,0,0,0.33)';
  ctx.beginPath();
  if (lying) { const c = pr(lerpV(J.pel, J.head, 0.5)); ctx.ellipse(c.x, c.y + 2, 15 * L.bulk, 6, 0, 0, TAU); }
  else ctx.ellipse(0, 0, 11 * L.bulk, 10 * L.bulk * VIEW.sinE + 0.5, 0, 0, TAU);
  ctx.fill();

  const parts = [];
  const add2 = (d, fn) => parts.push({ d, fn });
  const b = L.bulk;
  const hasRobe = !!L.robe;
  // nogi
  for (const side of [1, -1]) {
    const hip = pr(J['hip' + side]), knee = pr(J['knee' + side]), foot = pr(J['foot' + side]), toe = pr(J['toe' + side]);
    const bootC = L.boots.col;
    if (!hasRobe) {
      add2((hip.d + knee.d) / 2, () => seg(hip, knee, (L.skeleton ? 2.4 : 4.8 * b), L.pants));
      add2((knee.d + foot.d) / 2 + 0.01, () => {
        seg(knee, foot, L.skeleton ? 2.2 : 4.2 * b, L.pants);
        if (L.boots.kind !== 'none' && L.boots.kind !== 'shoe') {
          const top = lerpP(knee, foot, L.boots.kind === 'heavy' ? 0.25 : 0.4);
          seg(top, foot, 4.8 * b, L.boots.col, false);
          if (L.boots.kind === 'heavy') circle(knee, 2.6 * b, shade(bootC, 0.15));
          if (L.boots.glow) glowDot(lerpP(top, foot, 0.3), 4, L.boots.glow, 0.5);
        }
      });
    }
    add2((foot.d + toe.d) / 2 + 0.02, () => seg(foot, toe, (L.skeleton ? 2.2 : 3.6 * b), L.boots.kind === 'none' ? L.skin : bootC));
  }
  // peleryna
  if (L.cape && !L.skeleton) {
    const cp = J.cape.map(pr);
    const d = (cp[0].d + cp[1].d + cp[2].d + cp[3].d) / 4 - 1.5;
    add2(d, () => {
      fillPoly(cp, shade(L.cape, -0.12), 'rgba(0,0,0,0.4)');
      ctxR.strokeStyle = L.capeTrim || shade(L.cape, 0.3);
      ctxR.lineWidth = 1.5;
      ctxR.beginPath(); ctxR.moveTo(cp[2].x, cp[2].y); ctxR.lineTo(cp[3].x, cp[3].y); ctxR.stroke();
    });
  }
  // kołczan
  if (L.off && L.off.kind === 'quiver') {
    const q0 = pr(J.quiver[0]), q1 = pr(J.quiver[1]);
    add2((q0.d + q1.d) / 2 - 0.5, () => drawQuiver(q0, q1, L.off));
  }
  // spódnica szaty
  if (hasRobe) {
    const ring = [];
    const swing = (J.knee1.f + J['knee-1'].f) * 0.25;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ring.push(pr(add(J.pel, V(Math.cos(a) * 5.6 * b, Math.sin(a) * 3.4, -1))));
      ring.push(pr(V(Math.cos(a) * 8.6 * b + J.pel.r, Math.sin(a) * 6 + swing, 1.2)));
    }
    add2(pr(J.pel).d + 0.2, () => drawRobe(ring, L.robe));
  }
  // tułów
  {
    const C = J.box;
    const center = mul(C.reduce((s, v) => add(s, v), V(0, 0, 0)), 1 / 8);
    const faces = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]];
    const vis = [];
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      const fc = mul(f.reduce((s, k) => add(s, C[k]), V(0, 0, 0)), 0.25);
      const n = sub(fc, center);
      if (facesCam(n) > 0.05) vis.push({ i, f, n, d: pr(fc).d });
    }
    vis.sort((a, c) => a.d - c.d);
    const pc = C.map(pr);
    add2(pr(center).d, () => drawTorso(pc, vis, L, J));
  }
  // naramienniki
  for (const side of [1, -1]) {
    const sh = pr(J['sh' + side]), el = pr(J['el' + side]), ha = pr(J['ha' + side]);
    const sleeve = L.skeleton ? L.skin : L.sleeve;
    const longSleeve = L.torso.kind === 'robe' || L.torso.kind === 'plate' || L.torso.kind === 'leather' || L.torso.kind === 'wrapped';
    const glove = L.gloves;
    add2((sh.d + el.d) / 2 + 0.05, () => {
      seg(sh, el, L.skeleton ? 2.2 : (L.torso.kind === 'robe' ? 4.8 : 4.2) * b, sleeve);
      if (L.torso.kind === 'plate') circle(sh, 4 * b, lit(L.torso.col, V(0, 0, 1)), 'rgba(0,0,0,0.45)');
    });
    add2((el.d + ha.d) / 2 + 0.06, () => {
      const fc = L.skeleton ? L.skin : longSleeve ? sleeve : L.skin;
      seg(el, ha, L.skeleton ? 2 : (L.torso.kind === 'robe' ? 4.4 : 3.7) * b, fc);
      if (glove) {
        const g0 = lerpP(el, ha, glove.kind === 'heavy' ? 0.3 : 0.5);
        seg(g0, ha, (glove.kind === 'heavy' ? 4.6 : 4) * b, glove.col, false);
        if (glove.glow) glowDot(ha, 5, glove.glow, 0.5);
      }
      circle(ha, (glove && glove.kind === 'heavy' ? 2.6 : 2.1) * b, glove ? shade(glove.col, 0.1) : L.skin, 'rgba(0,0,0,0.4)');
      const gl = side > 0 ? P.glowR : P.glowL;
      if (gl > 0.05) glowDot(ha, 6 + gl * 7, L.weapon?.orb || '#a0d0ff', 0.4 + gl * 0.5);
    });
  }
  // głowa
  {
    const hd = pr(J.head);
    add2(hd.d + 0.3, () => drawHead(J, L, hd));
  }
  // broń
  if (L.weapon) {
    const w = L.weapon;
    if (w.kind === 'bow') {
      const g = pr(J['ha-1']);
      add2(g.d + 0.5, () => drawBow(J, L, P));
    } else {
      const ha = pr(J.ha1), tip = pr(add(J.ha1, mul(J.wdir, 14)));
      add2((ha.d + tip.d) / 2 + 0.4, () => drawWeapon(J, w));
      // smuga cięcia
      if (anim.state === 'attack' && ['slash', 'wide', 'overhead'].includes(anim.type)) {
        const h = anim.h ?? 0.4, u = anim.u;
        if (u > h - 0.02 && u < h + (1 - h) * 0.4) add2(tip.d + 1, () => drawTrail(anim, L, w));
      }
    }
  }
  // druga ręka
  if (L.off) {
    const o = L.off;
    if (o.kind === 'shield') {
      const n = norm(add(mul(J.rightDir, -0.55), mul(J.fwdDir, 0.85)));
      const c = add(lerpV(J['el-1'], J['ha-1'], 0.55), add(mul(n, 1.6), mul(J.rightDir, -1.2)));
      add2(pr(c).d + 0.2, () => drawShield(c, n, o));
    } else if (o.kind === 'focus') {
      const c = add(J['ha-1'], V(0, 1.5, 4 + Math.sin((G.time || 0) * 3) * 1.2));
      add2(pr(c).d + 0.3, () => {
        const p = pr(c);
        glowDot(p, 9, o.orb || '#a0d8ff', 0.75);
        circle(p, 2.8, rgba(o.orb || '#a0d8ff', 0.9), 'rgba(255,255,255,0.6)');
      });
    }
  }
  parts.sort((a, c) => a.d - c.d);
  for (const p of parts) p.fn();
  ctx.restore();
}

// ---------- części ----------
function drawTorso(pc, vis, L, J) {
  const t = L.torso;
  const C = ctxR;
  if (t.kind === 'bones') {
    const pel = pr(J.pel), nk = pr(J.neck);
    seg(pel, nk, 2.4, L.skin);
    for (let i = 0; i < 4; i++) {
      const z = 7 + i * 2.4;
      const off = (p) => pr(add(p, mul(J.upDir, z)));
      seg(off(add(J.pel, add(mul(J.rightDir, -4.3), mul(J.fwdDir, 1.5)))), off(add(J.pel, add(mul(J.rightDir, 4.3), mul(J.fwdDir, 1.5)))), 1.8, L.skin, false);
    }
    seg(pr(add(J.pel, mul(J.rightDir, -3.5))), pr(add(J.pel, mul(J.rightDir, 3.5))), 2.4, L.skin, false);
    return;
  }
  for (const v of vis) {
    const q = v.f.map((k) => pc[k]);
    fillPoly(q, lit(t.col, v.n), 'rgba(10,8,6,0.5)');
    const front = v.i === 0;
    const topFace = v.i === 4;
    if (topFace) continue;
    // pasy, szwy i detale
    const band = (v0, v1, col) => fillPoly([lerpP(q[0], q[3], v0), lerpP(q[1], q[2], v0), lerpP(q[1], q[2], v1), lerpP(q[0], q[3], v1)], col);
    if (t.kind === 'plate') {
      C.strokeStyle = 'rgba(0,0,0,0.3)';
      C.lineWidth = 1;
      for (const k of [0.38, 0.62]) { const a = lerpP(q[0], q[3], k), b = lerpP(q[1], q[2], k); C.beginPath(); C.moveTo(a.x, a.y); C.lineTo(b.x, b.y); C.stroke(); }
      if (t.tier === 0) { // kolczuga
        C.fillStyle = 'rgba(0,0,0,0.18)';
        for (let i = 0; i < 12; i++) { const p = lerpP(lerpP(q[0], q[1], ((i * 37) % 10) / 10), lerpP(q[3], q[2], ((i * 37) % 10) / 10), ((i * 53) % 10) / 10); C.fillRect(p.x, p.y, 1, 1); }
      }
      if (front) {
        // grzbiet napierśnika
        const a = lerpP(q[3], q[2], 0.5), b2 = lerpP(q[0], q[1], 0.5);
        C.strokeStyle = 'rgba(255,255,255,0.25)';
        C.beginPath(); C.moveTo(a.x, a.y); C.lineTo(b2.x, b2.y); C.stroke();
        if (t.tier >= 3) band(0.82, 0.9, t.trim);
      }
    } else if (t.kind === 'leather') {
      if (front) {
        C.strokeStyle = shade(t.col, -0.35);
        C.lineWidth = 2;
        const a = lerpP(q[3], q[2], 0.1), b2 = lerpP(q[0], q[1], 0.9);
        C.beginPath(); C.moveTo(a.x, a.y); C.lineTo(b2.x, b2.y); C.stroke();
        if (t.tier >= 2) {
          C.fillStyle = '#c0c0b0';
          for (let i = 0; i < 6; i++) { const p = lerpP(lerpP(q[0], q[1], 0.2 + (i % 3) * 0.3), lerpP(q[3], q[2], 0.2 + (i % 3) * 0.3), 0.35 + Math.floor(i / 3) * 0.3); C.fillRect(p.x - 0.6, p.y - 0.6, 1.3, 1.3); }
        }
      }
      band(0.84, 1, shade(t.col, -0.2));
    } else if (t.kind === 'robe') {
      if (front) {
        const a = lerpP(q[3], q[2], 0.5), m = lerpP(lerpP(q[0], q[1], 0.5), a, 0.45);
        C.strokeStyle = t.trim;
        C.lineWidth = 1.6;
        C.beginPath(); C.moveTo(lerpP(q[3], q[2], 0.2).x, lerpP(q[3], q[2], 0.2).y); C.lineTo(m.x, m.y); C.lineTo(lerpP(q[3], q[2], 0.8).x, lerpP(q[3], q[2], 0.8).y); C.stroke();
        C.beginPath(); C.moveTo(m.x, m.y); C.lineTo(lerpP(q[0], q[1], 0.5).x, lerpP(q[0], q[1], 0.5).y); C.stroke();
      }
    } else if (t.kind === 'wrapped') {
      C.strokeStyle = 'rgba(80,60,30,0.5)';
      C.lineWidth = 1;
      for (let i = 1; i < 6; i++) { const a = lerpP(q[0], q[3], i / 6), b2 = lerpP(q[1], q[2], i / 6 + 0.05); C.beginPath(); C.moveTo(a.x, a.y); C.lineTo(b2.x, b2.y); C.stroke(); }
    } else if (front) {
      // tunika
      const a = lerpP(q[3], q[2], 0.5), b2 = lerpP(q[0], q[1], 0.5);
      C.strokeStyle = t.trim;
      C.lineWidth = 1.4;
      C.beginPath(); C.moveTo(a.x, a.y); C.lineTo(b2.x, b2.y); C.stroke();
      band(0.88, 1, t.trim);
    }
    if (t.glow && front) {
      const a = lerpP(q[3], q[2], 0.5);
      glowDot(lerpP(a, lerpP(q[0], q[1], 0.5), 0.35), 6, t.glow, 0.55);
    }
    // pas
    if (L.belt) {
      const bl = L.belt;
      band(0.02, 0.17 + bl.tier * 0.012, bl.col);
      if (front) {
        const bc = lerpP(lerpP(q[0], q[1], 0.5), lerpP(q[3], q[2], 0.5), 0.1);
        const s = 1.8 + bl.tier * 0.35;
        C.fillStyle = bl.unique ? UNIQUE : bl.buckle;
        C.fillRect(bc.x - s, bc.y - s * 0.8, s * 2, s * 1.6);
        C.strokeStyle = 'rgba(0,0,0,0.5)';
        C.lineWidth = 0.8;
        C.strokeRect(bc.x - s, bc.y - s * 0.8, s * 2, s * 1.6);
        if (bl.tier === 2 || bl.tier === 3) {
          C.fillStyle = '#d8d8c8';
          for (let i = 0; i < 4; i++) { const p = lerpP(lerpP(q[0], q[1], 0.12 + i * 0.25), lerpP(q[3], q[2], 0.12 + i * 0.25), 0.09); C.fillRect(p.x - 0.6, p.y - 0.6, 1.2, 1.2); }
        }
        if (bl.glow) glowDot(bc, 6, bl.glow, 0.6);
      }
    }
    // amulet
    if (L.amulet && front && t.kind !== 'plate') {
      const top = lerpP(q[3], q[2], 0.5), p = lerpP(lerpP(q[0], q[1], 0.5), top, 0.68);
      C.strokeStyle = GOLD;
      C.lineWidth = 0.7;
      C.beginPath(); C.moveTo(lerpP(q[3], q[2], 0.32).x, lerpP(q[3], q[2], 0.32).y); C.lineTo(p.x, p.y); C.lineTo(lerpP(q[3], q[2], 0.68).x, lerpP(q[3], q[2], 0.68).y); C.stroke();
      circle(p, 1.7, L.amulet, 'rgba(0,0,0,0.5)');
    }
  }
  // sakiewka i fiolka przy pasie
  if (L.belt && L.belt.tier >= 1) {
    const pouch = pr(add(J.pel, add(mul(J.rightDir, 5.6 * L.bulk), add(mul(J.fwdDir, 1.2), mul(J.upDir, 0.5)))));
    C.fillStyle = shade(L.belt.col, 0.15);
    C.fillRect(pouch.x - 2, pouch.y - 1, 4, 3.6);
    if (L.belt.tier >= 3) {
      const v = pr(add(J.pel, add(mul(J.rightDir, -5.6 * L.bulk), add(mul(J.fwdDir, 1.2), mul(J.upDir, 0.5)))));
      C.fillStyle = '#c02020';
      C.fillRect(v.x - 1.2, v.y - 0.5, 2.4, 3.5);
      C.fillStyle = '#e0d8c0';
      C.fillRect(v.x - 0.8, v.y - 1.6, 1.6, 1.2);
    }
  }
}

function drawRobe(ring, R) {
  const h = hull(ring);
  fillPoly(h, R.col, 'rgba(10,8,6,0.5)');
  // cieniowanie i lamówka u dołu
  const bottom = ring.filter((_, i) => i % 2 === 1);
  const maxY = Math.max(...bottom.map((p) => p.y));
  const front = bottom.filter((p) => p.y > maxY - 5).sort((a, b) => a.x - b.x);
  if (front.length >= 2) {
    ctxR.strokeStyle = R.trim;
    ctxR.lineWidth = 2;
    ctxR.beginPath();
    ctxR.moveTo(front[0].x, front[0].y);
    for (const p of front) ctxR.lineTo(p.x, p.y);
    ctxR.stroke();
  }
}

function drawHead(J, L, hd) {
  const C = ctxR;
  const hb = Math.min(1.15, L.bulk);
  const R = 5.8 * hb;
  const face = J.faceDir, right = J.rightDir, up = J.upDir;
  const fv = facesCam(face);
  const at = (f, r, z) => pr(add(J.head, add(mul(face, f), add(mul(right, r), mul(up, z)))));
  // szyja
  seg(pr(J.neck), hd, 3.6 * hb, L.skin, false);
  const H = L.helm;
  const fullHelm = H && H.kind === 'heavy' && H.tier >= 1;
  // włosy z tyłu
  if (L.longHair && !fullHelm && fv > 0) {
    seg(at(-2.5, -3, 0), at(-3, -3.4, -10), 3, L.hair, false);
    seg(at(-2.5, 3, 0), at(-3, 3.4, -10), 3, L.hair, false);
  }
  // uszy elfa (za głową, gdy patrzy w bok)
  const ear = (s) => {
    const base = at(-0.5, s * 5.2, 0.5), tip = at(-2, s * 9.5, 4.5);
    fillPoly([at(-0.2, s * 5, 1.8), tip, at(-0.8, s * 5, -1.2), base], L.skin, 'rgba(0,0,0,0.35)');
  };
  if (L.ears && !fullHelm) {
    for (const s of [1, -1]) if (facesCam(mul(right, s)) < 0) ear(s);
  }
  if (L.horns) for (const s of [1, -1]) if (facesCam(mul(right, s)) < 0) seg(at(0, s * 3, 4), at(-2, s * 7.5, 11), 2.4, '#2a1a10', false);
  circle(hd, R, L.skin, 'rgba(10,8,6,0.55)');
  // twarz
  if (fv > -0.05 && !fullHelm) {
    const eyeC = L.eyes || (L.skeleton ? '#ff3030' : '#1a1010');
    for (const s of [1, -1]) {
      const e = at(4.6 * hb, s * 2.1, 0.6);
      if (facesCam(add(face, mul(right, s * 0.7))) > -0.3) { C.fillStyle = eyeC; C.fillRect(e.x - 0.9, e.y - 0.9, 1.9, 1.9); }
    }
    if (L.beard) fillPoly([at(4, -3.4, -1.5), at(4, 3.4, -1.5), at(4.6, 0, -10)], L.hair || '#ccc');
    if (L.tusks) { seg(at(5, -2, -2.5), at(5.4, -2.4, 0), 1.3, '#f0e8d0', false); seg(at(5, 2, -2.5), at(5.4, 2.4, 0), 1.3, '#f0e8d0', false); }
  }
  // włosy
  if (L.hair && (!H || H.kind === 'cloth')) {
    if (fv < 0) circle(at(-0.8, 0, 1), R * 0.98, L.hair);
    else {
      const c = at(-0.6, 0, 1.6);
      C.fillStyle = L.hair;
      C.beginPath();
      C.arc(c.x, c.y, R * 1.02, PI * 1.02, PI * 1.98);
      C.fill();
    }
  }
  if (L.ears && !fullHelm) for (const s of [1, -1]) if (facesCam(mul(right, s)) >= 0) ear(s);
  if (L.horns) for (const s of [1, -1]) if (facesCam(mul(right, s)) >= 0) seg(at(0, s * 3, 4), at(-2, s * 7.5, 11), 2.4, '#2a1a10', false);
  if (H) drawHelm(H, J, L, hd, R, at, fv);
}

function ring(center, rr, col, w) {
  ctxR.strokeStyle = col;
  ctxR.lineWidth = w;
  ctxR.beginPath();
  ctxR.ellipse(center.x, center.y, rr, rr / 2, 0, 0, TAU);
  ctxR.stroke();
}

function drawHelm(H, J, L, hd, R, at, fv) {
  const C = ctxR;
  const t = H.tier || 0;
  if (H.kind === 'heavy') {
    const col = H.col;
    if (t === 0) {
      // kapalin z rondem
      const br = at(0, 0, 1.2);
      C.fillStyle = shade(col, -0.15);
      C.beginPath(); C.ellipse(br.x, br.y, R * 1.6, R * 0.7, 0, 0, TAU); C.fill();
      C.fillStyle = col;
      C.beginPath(); C.arc(hd.x, hd.y - 1, R * 1.06, PI, TAU); C.fill();
      C.strokeStyle = 'rgba(0,0,0,0.4)'; C.lineWidth = 1; C.stroke();
      return;
    }
    circle(hd, R * 1.08, col, 'rgba(10,8,6,0.6)');
    C.fillStyle = 'rgba(255,255,255,0.18)';
    C.beginPath(); C.arc(hd.x - R * 0.3, hd.y - R * 0.35, R * 0.45, 0, TAU); C.fill();
    if (fv > 0) {
      // wizjer
      const a = at(5.2, -3.2, 0.6), b2 = at(5.2, 3.2, 0.6);
      C.strokeStyle = t >= 4 ? H.glow : '#111';
      C.lineWidth = t >= 4 ? 1.8 : 1.4;
      C.beginPath(); C.moveTo(a.x, a.y); C.lineTo(b2.x, b2.y); C.stroke();
      if (t >= 4) glowDot(at(5.4, 0, 0.6), 7, H.glow, 0.6);
      if (t >= 2) seg(at(5.6, 0, 0.6), at(6.6, 0, -2.5), 1.6, shade(col, -0.25), false);
    }
    if (t >= 3 && t < 5) seg(at(0, 0, 5.8), at(-5, 0, 11), 3, H.plume || '#a02020', false);
    if (t >= 5) for (const s of [1, -1]) seg(at(0, s * 4, 3), at(-2.5, s * 8.5, 11), 2.6, '#1a1020', false);
    if (H.unique) ring(at(0, 0, 1.5), R * 1.05, UNIQUE, 1.2);
  } else if (H.kind === 'light') {
    const col = H.col;
    if (t === 1) {
      // skórzana czapka
      C.fillStyle = col;
      C.beginPath(); C.arc(hd.x, hd.y - 1.2, R * 1.04, PI * 1.02, PI * 1.98); C.fill();
      ring(at(0, 0, 1.4), R * 1.02, shade(col, -0.3), 1.5);
      return;
    }
    // kaptur
    if (fv < 0) { circle(hd, R * 1.22, col, 'rgba(10,8,6,0.55)'); return; }
    C.fillStyle = col;
    C.beginPath(); C.arc(hd.x, hd.y - 0.6, R * 1.24, 0, TAU); C.fill();
    C.strokeStyle = 'rgba(10,8,6,0.55)'; C.lineWidth = 1; C.stroke();
    const fc = at(3.2, 0, -0.3);
    C.fillStyle = t >= 3 ? '#0c0a0e' : shade(L.skin, -0.25);
    C.beginPath(); C.ellipse(fc.x, fc.y, R * 0.62, R * 0.72, 0, 0, TAU); C.fill();
    if (t >= 3) {
      for (const s of [1, -1]) { const e = at(5, s * 1.9, 0.5); C.fillStyle = H.glow || '#e0e0e0'; C.fillRect(e.x - 0.9, e.y - 0.7, 1.8, 1.4); }
      if (H.glow) glowDot(at(5.5, 0, 0.5), 7, H.glow, 0.5);
    } else {
      for (const s of [1, -1]) { const e = at(4.8, s * 1.9, 0.6); C.fillStyle = L.eyes || '#1a1010'; C.fillRect(e.x - 0.9, e.y - 0.9, 1.8, 1.8); }
    }
    if (t === 2) seg(at(-1, 3.5, 4), at(-5, 6, 9), 1.4, '#c03030', false);
  } else if (H.kind === 'cloth') {
    const col = H.col;
    const c = at(0, 0, 1.8);
    ring(c, R * 1.02, col, t >= 3 ? 2.2 : 1.5);
    if (t >= 3) {
      for (let i = 0; i < 5; i++) {
        const a = -PI / 2 + (i - 2) * 0.5;
        const base = { x: c.x + Math.cos(a + PI / 2) * R * 0.9, y: c.y - 0.5 };
        seg(base, { x: base.x, y: base.y - 4 - (i === 2 ? 2 : 0) }, 1.6, col, false);
      }
    }
    if (fv > 0 && t >= 1) {
      const g = at(5.6, 0, 1.8 + (t === 2 ? 1.5 : 0));
      if (t === 2) seg(at(5.4, 0, 1.6), at(5.6, 0, 5), 1.6, col, false);
      circle(g, 1.5 + t * 0.15, H.gem || '#3050c0', 'rgba(0,0,0,0.4)');
      if (H.glow) glowDot(g, 6, H.glow, 0.6);
    }
  } else if (H.kind === 'hat') {
    const br = at(0, 0, 3);
    const tip = at(-3.5, 0, 20);
    C.fillStyle = shade(H.col, -0.15);
    C.beginPath(); C.ellipse(br.x, br.y, R * 1.75, R * 0.75, 0, 0, TAU); C.fill();
    C.strokeStyle = 'rgba(0,0,0,0.4)'; C.lineWidth = 1; C.stroke();
    fillPoly([{ x: br.x - R * 1.0, y: br.y }, tip, { x: br.x + R * 1.0, y: br.y }], H.col, 'rgba(0,0,0,0.4)');
    C.fillStyle = H.trim || GOLD;
    C.fillRect(br.x - R, br.y - 2.6, R * 2, 2);
  }
}

export function weaponColors(w) {
  const t = w.tier || 0;
  return { blade: BLADE[t], glow: GLOW[t] || (w.unique ? UNIQUE : null), wood: t >= 4 ? '#2a2a3a' : '#5a3a20', trim: w.unique ? UNIQUE : t >= 3 ? GOLD : '#8a8e96' };
}
function along(J, k) { return pr(add(J.ha1, mul(J.wdir, k))); }
function perp(a, b) { const dx = b.x - a.x, dy = b.y - a.y; const l = Math.hypot(dx, dy) || 1; return { x: -dy / l, y: dx / l }; }
function off(p, n, k) { return { x: p.x + n.x * k, y: p.y + n.y * k }; }

function drawWeapon(J, w) {
  const C = ctxR;
  const col = weaponColors(w);
  const t = w.tier || 0;
  switch (w.kind) {
    case 'sword': {
      const L = 15 + t * 1.3;
      const g0 = along(J, -3), g1 = along(J, 1.8), tip = along(J, 1.8 + L);
      const n = perp(g1, tip);
      seg(g0, g1, 2, '#4a2e18', true);
      fillPoly([off(g1, n, 1.6), off(along(J, 1.8 + L * 0.85), n, 1.2), tip, off(along(J, 1.8 + L * 0.85), n, -1.2), off(g1, n, -1.6)], col.blade, 'rgba(10,8,6,0.6)');
      C.strokeStyle = 'rgba(255,255,255,0.35)'; C.lineWidth = 0.7;
      C.beginPath(); C.moveTo(g1.x, g1.y); C.lineTo(tip.x, tip.y); C.stroke();
      seg(off(g1, n, 4 + t * 0.4), off(g1, n, -4 - t * 0.4), 1.8, col.trim, true);
      if (col.glow) { C.globalCompositeOperation = 'lighter'; seg(g1, tip, 3.5, rgba(col.glow, 0.35), false); C.globalCompositeOperation = 'source-over'; }
      break;
    }
    case 'axe': case 'axe2h': {
      const big = w.kind === 'axe2h';
      const L = big ? 30 : 17;
      const g0 = along(J, big ? -9 : -3), top = along(J, L);
      seg(g0, top, big ? 2.4 : 2, col.wood, true);
      const n = perp(g0, top);
      const h0 = along(J, L - (big ? 8 : 5.5)), h1 = along(J, L - 0.5);
      const head = (s) => {
        const mid = along(J, L - (big ? 4.2 : 3));
        fillPoly([off(h0, n, s * 1), off(h1, n, s * 1), off(along(J, L + 1.5), n, s * (big ? 9 : 6.5)), off(mid, n, s * (big ? 10 : 7)), off(along(J, L - (big ? 10 : 7)), n, s * (big ? 8 : 6))], col.blade, 'rgba(10,8,6,0.6)');
      };
      head(1);
      if (big) head(-1);
      if (col.glow) glowDot(along(J, L - 3), 8, col.glow, 0.5);
      break;
    }
    case 'mace': case 'mace2h': {
      const big = w.kind === 'mace2h';
      const L = big ? 26 : 15;
      const g0 = along(J, big ? -9 : -3), top = along(J, L);
      seg(g0, top, big ? 2.6 : 2.1, col.wood, true);
      if (big) {
        const n = perp(g0, top);
        fillPoly([off(along(J, L - 2), n, -6), off(along(J, L - 2), n, 6), off(along(J, L + 4), n, 6), off(along(J, L + 4), n, -6)], shade(col.blade, -0.2), 'rgba(10,8,6,0.6)');
      } else {
        const hp = along(J, L + 1);
        circle(hp, 3.8 + t * 0.25, shade(col.blade, -0.15), 'rgba(10,8,6,0.6)');
        if (t >= 2) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; seg(hp, { x: hp.x + Math.cos(a) * (6 + t * 0.3), y: hp.y + Math.sin(a) * (6 + t * 0.3) }, 1.3, col.blade, false); }
      }
      if (col.glow) glowDot(along(J, L + 1), 8, col.glow, 0.5);
      break;
    }
    case 'staff': {
      const b0 = along(J, -14), top = along(J, 28);
      seg(b0, top, 2.4, col.wood, true);
      if (t >= 2) { const n = perp(b0, top); C.strokeStyle = col.trim; C.lineWidth = 1.4; C.beginPath(); C.arc(top.x + n.x * 0.5, top.y + n.y * 0.5, 4.5, 0, PI * 1.4); C.stroke(); }
      const orb = along(J, 30.5);
      glowDot(orb, 10 + t, w.orb || '#ff9030', 0.7);
      circle(orb, 2.6 + t * 0.2, rgba(w.orb || '#ff9030', 0.95), 'rgba(255,255,255,0.5)');
      break;
    }
    case 'wand': {
      const b0 = along(J, -2), top = along(J, 12);
      seg(b0, top, 1.8, t >= 2 ? '#d8d0c0' : '#3a2a3a', true);
      const orb = along(J, 13);
      glowDot(orb, 7 + t, w.orb || '#80c0ff', 0.75);
      break;
    }
    case 'claw': {
      const n = perp(pr(J.el1), pr(J.ha1));
      for (let i = -1; i <= 1; i++) seg(off(pr(J.ha1), n, i * 1.5), off(along(J, 6), n, i * 2.2), 1, '#ddd', false);
      break;
    }
  }
}

function drawTrail(anim, L, w) {
  // smuga: końce broni w kilku poprzednich chwilach ataku
  const pts = [];
  for (let i = 0; i < 7; i++) {
    const u = Math.max(0, anim.u - i * 0.022);
    const P = computePose({ ...anim, u }, L);
    const J = solve(P, L);
    const Lw = w.kind === 'axe2h' || w.kind === 'mace2h' ? 28 : 17;
    pts.push([pr(add(J.ha1, mul(J.wdir, Lw))), pr(add(J.ha1, mul(J.wdir, Lw * 0.45)))]);
  }
  const C = ctxR;
  C.globalCompositeOperation = 'lighter';
  for (let i = 0; i < pts.length - 1; i++) {
    const [a0, a1] = pts[i], [b0, b1] = pts[i + 1];
    C.fillStyle = `rgba(230,235,255,${0.32 * (1 - i / pts.length)})`;
    C.beginPath(); C.moveTo(a0.x, a0.y); C.lineTo(b0.x, b0.y); C.lineTo(b1.x, b1.y); C.lineTo(a1.x, a1.y); C.closePath(); C.fill();
  }
  C.globalCompositeOperation = 'source-over';
}

function drawBow(J, L, P) {
  const C = ctxR;
  const w = L.weapon;
  const t = w.tier || 0;
  const grip = J['ha-1'];
  const aim = J.bowDir;
  const up = norm(cross(cross(aim, V(0, 0, 1)), aim));
  const upv = len(up) > 0.1 ? up : V(0, 0, 1);
  const half = 12 + t * 0.6;
  const top = pr(add(grip, add(mul(upv, half), mul(aim, -3.5)))), bot = pr(add(grip, add(mul(upv, -half), mul(aim, -3.5))));
  const g = pr(grip);
  const ctrl = { x: 2 * g.x - (top.x + bot.x) / 2, y: 2 * g.y - (top.y + bot.y) / 2 };
  const nock = P.bowDraw > 0.02 ? pr(J.ha1) : { x: (top.x + bot.x) / 2, y: (top.y + bot.y) / 2 };
  C.strokeStyle = 'rgba(235,230,210,0.85)';
  C.lineWidth = 0.8;
  C.beginPath(); C.moveTo(top.x, top.y); C.lineTo(nock.x, nock.y); C.lineTo(bot.x, bot.y); C.stroke();
  const wood = t >= 4 ? (t === 5 ? '#4a3a7a' : '#d8e8f0') : ['#6a4a2a', '#5a3a1e', '#4a3018', '#3a2414'][t];
  C.lineCap = 'round';
  C.strokeStyle = 'rgba(10,8,6,0.6)'; C.lineWidth = 3.6;
  C.beginPath(); C.moveTo(top.x, top.y); C.quadraticCurveTo(ctrl.x, ctrl.y, bot.x, bot.y); C.stroke();
  C.strokeStyle = wood; C.lineWidth = 2.2;
  C.beginPath(); C.moveTo(top.x, top.y); C.quadraticCurveTo(ctrl.x, ctrl.y, bot.x, bot.y); C.stroke();
  if (t >= 3) { circle(top, 1.4, GOLD); circle(bot, 1.4, GOLD); }
  if (GLOW[t] || w.unique) { C.globalCompositeOperation = 'lighter'; C.strokeStyle = rgba(GLOW[t] || UNIQUE, 0.35); C.lineWidth = 4; C.beginPath(); C.moveTo(top.x, top.y); C.quadraticCurveTo(ctrl.x, ctrl.y, bot.x, bot.y); C.stroke(); C.globalCompositeOperation = 'source-over'; }
  if (P.bowDraw > 0.1) {
    const head = pr(add(grip, mul(aim, 4)));
    seg(nock, head, 1, '#d8c8a0', false);
    C.fillStyle = '#c8ccd4';
    C.beginPath(); C.arc(head.x, head.y, 1.4, 0, TAU); C.fill();
  }
}

function drawShield(c, n, o) {
  const C = ctxR;
  const t = o.tier || 0;
  const upv = V(0, 0, 1);
  const hv = norm(cross(n, upv));
  const pt = (x, y) => pr(add(c, add(mul(hv, x), mul(upv, y))));
  let shape;
  if (t <= 1) {
    const r = t === 0 ? 5 : 6.5;
    shape = [];
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; shape.push(pt(Math.cos(a) * r, Math.sin(a) * r)); }
  } else if (t === 3) shape = [pt(-5.5, 7), pt(5.5, 7), pt(5.5, -8), pt(0, -10), pt(-5.5, -8)];
  else { const s = t >= 4 ? 1.12 : 1; shape = [pt(0, 8.5 * s), pt(5.5 * s, 5.5 * s), pt(5 * s, -2 * s), pt(0, -10.5 * s), pt(-5 * s, -2 * s), pt(-5.5 * s, 5.5 * s)]; }
  const front = facesCam(n) > 0;
  const base = t === 5 ? '#2a1e36' : t === 4 ? '#3a5a7a' : t === 0 ? '#7a5430' : '#8a8e96';
  fillPoly(shape, front ? lit(base, n) : '#5a3a1e', 'rgba(10,8,6,0.7)');
  if (front) {
    // obwódka i herb
    C.strokeStyle = o.unique ? UNIQUE : t >= 3 ? GOLD : '#b8bcc4';
    C.lineWidth = 1.4;
    C.beginPath(); C.moveTo(shape[0].x, shape[0].y); for (const p of shape) C.lineTo(p.x, p.y); C.closePath(); C.stroke();
    const cc = pr(c);
    const em = shape.map((p) => ({ x: cc.x + (p.x - cc.x) * 0.55, y: cc.y + (p.y - cc.y) * 0.55 }));
    fillPoly(em, t === 0 ? '#b8bcc4' : o.emblem || '#933');
    if (GLOW[t]) glowDot(cc, 8, GLOW[t], 0.6);
  }
}

function drawQuiver(q0, q1, o) {
  const t = o.tier || 0;
  seg(q0, q1, 4.6, ['#6a4428', '#5a3a22', '#4a5a2e', '#3a3a40', '#3a5a7a', '#3a2a4a'][t], true);
  const n = perp(q0, q1);
  for (let i = -1; i <= 1; i++) {
    const b = off(q1, n, i * 1.4);
    seg(b, { x: b.x + (q1.x - q0.x) * 0.18, y: b.y + (q1.y - q0.y) * 0.18 - 2 }, 1.2, i === 0 ? '#c03030' : '#e8e0d0', false);
  }
  if (GLOW[t] || o.unique) glowDot(q1, 6, GLOW[t] || UNIQUE, 0.5);
}

// ---------- stan animacji z postaci ----------
export function attackType(P, wk) {
  if (!P) return wk === 'bow' ? 'bow' : wk === 'wand' || wk === 'staff' ? 'cast' : TWO_H[wk] ? 'overhead' : 'slash';
  if (P.kind === 'buff') return ['warcry', 'roar', 'blood'].includes(P.vis) ? 'roar' : 'castUp';
  if (P.kind === 'nova' || P.kind === 'aoe') {
    if (P.type === 'spell') return 'castUp';
    if (wk === 'bow') return 'bowUp';
    return P.vis === 'roar' ? 'roar' : 'overhead';
  }
  if (P.kind === 'projectile') {
    if (P.type === 'spell') return 'cast';
    if (wk === 'bow') return 'bow';
    if (P.vis === 'axe') return 'throw';
    return 'overhead';
  }
  if (P.kind === 'chain' || P.kind === 'blink') return 'cast';
  if (P.kind === 'melee') return (P.arc || 90) >= 150 ? 'wide' : TWO_H[wk] ? 'overhead' : 'slash';
  return 'slash';
}
