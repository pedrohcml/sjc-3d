// Sinalização horizontal: linhas, acostamentos, faixas de pedestre, retenção, PARE, setas e semáforos.
// Tudo sai dos eixos das ruas do chunk (+ 20 m dos vizinhos, `ghosts`) e das travessias/semáforos reais (data/sinais.json).
// Mão direita: `u` = metros à esquerda do eixo; quem anda no sentido do registro usa u < 0.
import * as THREE from './three.js';
import { share } from './pack.js';
import { toon, pull } from './materials.js';
import { pistaUnica } from './streetscape.js';

const K = { white: 0, dash: 1, dashFast: 2, yellow: 3, zebra: 4, curb: 5, cont: 6, decal: 7, sobre: 8 };   // sobre: faixa de pedestre por cima da ciclofaixa
const isCar = c => c <= 8 || c === 15;
const isRamp = r => r[0] <= 4 && r[1] < 6;                     // alça: 1 faixa de 4,8 m
const CELL = 8, key = (x, z) => (Math.floor(x / CELL) + 5000) * 20000 + Math.floor(z / CELL) + 5000;

// ---------------------------------------------------------------- pontos reais
export const nearCrossing = (x, z, R) => pts('c', x, z, R).length > 0;
const near = { c: new Map(), s: new Map() };                     // travessias, semáforos: célula de 40 m -> [[x, z]]
const nk = (x, z) => Math.floor(x / 40) + ',' + Math.floor(z / 40);
let RINGS = [];                                                 // rotatórias [x, z, raio]
export async function loadSignals() {
  const d = await (await fetch(new URL('../data/sinais.json', import.meta.url))).json();
  for (let i = 0; i < d.r.length; i += 3) RINGS.push(d.r.slice(i, i + 3));
  for (const k of ['c', 's']) for (let i = 0; i < d[k].length; i += 2) { const q = nk(d[k][i], d[k][i + 1]); (near[k].get(q) || near[k].set(q, []).get(q)).push([d[k][i], d[k][i + 1]]); }
}
function pts(kind, x, z, r) {
  const o = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of near[kind].get(nk(x + a * 40, z + b * 40)) || []) if (Math.hypot(p[0] - x, p[1] - z) < r) o.push(p);
  return o;
}

// ---------------------------------------------------------------- correntes: registros partidos (chunk, ponte) viram uma linha só
function chains(list, ghosts) {
  const R = [...list.map(r => [r, true]), ...ghosts.map(r => [r, false])].filter(([r]) => isCar(r[0]) && r[4].length > 5);
  const at = new Map(), ek = (x, z) => Math.round(x * 2) + ',' + Math.round(z * 2);
  R.forEach(([r], i) => { const k = ek(r[4][0], r[4][2]); (at.get(k) || at.set(k, []).get(k)).push(i); });
  const nxt = R.map(([r], i) => {
    if (r[2] & 16) return -1;                                      // ponta real da rua, não costura
    const q = r[4], n = q.length, x = q[n - 3], y = q[n - 2], z = q[n - 1];
    for (let a = -0.5; a <= 0.5; a += 0.5) for (let b = -0.5; b <= 0.5; b += 0.5) for (const j of at.get(ek(x + a, z + b)) || []) {
      const s = R[j][0], p = s[4];
      if (j !== i && !(s[2] & 8) && s[0] === r[0] && Math.abs(s[1] - r[1]) < 0.55 && s[3] === r[3] && (s[2] & 32770) === (r[2] & 32770) && Math.hypot(p[0] - x, p[2] - z) < 0.4 && Math.abs(p[1] - y) < 0.6) return j;
    }
    return -1;
  });
  const hasPrev = new Set(nxt), used = new Set(), out = [];
  const run = i => {
    const [r] = R[i], c = { cls: r[0], w: r[1], one: !!(r[2] & 2), lot: !!(r[2] & 32768), nid: r[3], ramp: isRamp(r), p: [], own: [], fl: [], wi: [] }; let lm = 0;   // wi: meia largura por ponto (emenda que afina)
    for (let j = i; j >= 0 && !used.has(j); j = nxt[j]) {
      used.add(j); const q = R[j][0][4], h = R[j][0][1] / 2; { let l = 0; for (let k = 3; k < q.length; k += 3) l += Math.hypot(q[k] - q[k - 3], q[k + 2] - q[k - 1]); if (l > lm) { lm = l; c.w = R[j][0][1]; c.ramp = isRamp(R[j][0]); } }
      if (c.wi.length) c.wi[c.wi.length - 1] = (c.wi[c.wi.length - 1] + h) / 2;
      for (let k = c.p.length ? 3 : 0; k < q.length; k += 3) { if (c.p.length) { c.own.push(R[j][1]); } c.p.push([q[k], q[k + 1], q[k + 2]]); c.wi.push(h); }
    }
    if (c.own.some(Boolean) || !c.own.length || true) out.push(c);
  };
  R.forEach((_, i) => { if (!hasPrev.has(i)) run(i); });
  R.forEach((_, i) => { if (!used.has(i)) run(i); });              // anel fechado
  return out;
}

// anel de rotatória: mão única e preferência sobre toda entrada
function isRing(c) {
  const m = c.p[c.p.length >> 1];
  for (const [x, z, r] of RINGS) { if (Math.hypot(m[0] - x, m[2] - z) > r * 1.6 + 4) continue;
    let on = 0, all = 0; for (let i = 1; i < c.p.length; i++) { const a = c.p[i - 1], b = c.p[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]); all += l; if (Math.abs(Math.hypot((a[0] + b[0]) / 2 - x, (a[2] + b[2]) / 2 - z) - r) < r * 0.2 + 0.5) on += l; }
    if (on > all * 0.7) return true; }
  return false;
}

function prepare(cs) {
  const E = new Map(), ek = (x, z) => Math.round(x) + ',' + Math.round(z);
  cs.forEach((c, i) => { const n = c.p.length;
    c.id = i; c.hw = c.w / 2; c.ring = isRing(c); if (c.ring) c.one = true; c.rank = c.ring ? -1 : c.cls + (c.ramp ? 4.5 : 0); c.imp = c.rank + (c.nid < 0 ? 0.9 : c.nid / 1e4);
    for (const [e, a, b] of [[0, 0, 1], [1, n - 1, n - 2]]) { const k = ek(c.p[a][0], c.p[a][2]); (E.get(k) || E.set(k, []).get(k)).push([c, e, c.p[a], c.p[b]]); } });
  for (const c of cs) {
    const n = c.p.length; c.S = [0]; c.nx = []; c.nz = []; c.cont = [];
    for (let i = 1; i < n; i++) c.S.push(c.S[i - 1] + Math.hypot(c.p[i][0] - c.p[i - 1][0], c.p[i][2] - c.p[i - 1][2]));
    c.len = c.S[n - 1];
    const ext = [null, null];
    for (const [e, a, b] of [[0, 0, 1], [1, n - 1, n - 2]]) {      // vizinho mais reto na ponta: mesma normal de junta da pista (world.js)
      const A = c.p[a], B = c.p[b], ux = A[0] - B[0], uz = A[2] - B[2], ul = Math.hypot(ux, uz) || 1; let bc = 0.5;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [o, , P, Q] of E.get((Math.round(A[0]) + i) + ',' + (Math.round(A[2]) + j)) || []) {
        if (o === c || Math.hypot(P[0] - A[0], P[2] - A[2]) > 0.4 || Math.abs(P[1] - A[1]) > 0.6) continue;
        const cos = (ux * (Q[0] - P[0]) + uz * (Q[2] - P[2])) / (ul * (Math.hypot(Q[0] - P[0], Q[2] - P[2]) || 1));
        if (cos > bc) { bc = cos; ext[e] = Q; c.cont[e] = o.id; }
      }
    }
    for (let i = 0; i < n; i++) {
      const a = i ? c.p[i - 1] : ext[0] || c.p[0], b = i < n - 1 ? c.p[i + 1] : ext[1] || c.p[n - 1];
      const tx = b[0] - a[0], tz = b[2] - a[2], l = Math.hypot(tx, tz) || 1; c.nx.push(tz / l); c.nz.push(-tx / l);
    }
  }
}

// a rua acaba neste ponto (haste do T), sem outra que a continue reto?
const stem = (c, s, m) => c.cont[0] === undefined && s < m || c.cont[1] === undefined && s > c.len - m;
// me dá preferência a o? classe maior manda; entre iguais, quem acaba para e quem passa segue; no cruzamento em X, a ordem do nome
function yields(me, s, o) {
  if (o.c.rank !== me.rank) return o.c.rank < me.rank;
  const m = me.hw + o.c.hw + 2, a = stem(me, s, m), b = stem(o.c, o.s, m);
  return a !== b ? a : o.c.imp < me.imp;
}

function pos(c, s, u) {
  let i = 1; const S = c.S, n = S.length;
  if (n > 8) { let lo = 1, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (S[m] < s) lo = m + 1; else hi = m; } i = lo; } else while (i < n - 1 && S[i] < s) i++;
  const t = Math.max(0, Math.min(1, (s - S[i - 1]) / (S[i] - S[i - 1] || 1))), a = c.p[i - 1], b = c.p[i];
  const ua = u * c.wi[i - 1] / c.hw, ub = u * c.wi[i] / c.hw, ax = a[0] + c.nx[i - 1] * ua, az = a[2] + c.nz[i - 1] * ua, bx = b[0] + c.nx[i] * ub, bz = b[2] + c.nz[i] * ub;
  return { x: ax + (bx - ax) * t, y: a[1] + (b[1] - a[1]) * t, z: az + (bz - az) * t, i, s, own: c.own[i - 1] };
}

// lista de [início, fim, valor máximo] onde f(s) > 0; buracos menores que `gap` se juntam
function runs(len, f, gap = 0) {
  const o = [], n = Math.max(1, Math.ceil(len)); let cur = null;
  for (let k = 0; k <= n; k++) { const s = len * k / n, v = f(s);
    if (v) { if (!cur && o.length && s - o[o.length - 1][1] < gap) cur = o.pop(); if (!cur) cur = [Math.max(0, s - 0.5), s, 0]; cur[1] = Math.min(len, s + 0.5); cur[2] = Math.max(cur[2], v); }
    else if (cur) { o.push(cur); cur = null; } }
  if (cur) o.push(cur);
  return o;
}
function minus(iv, holes) {                                         // iv [a,b] menos buracos
  let o = [iv];
  for (const [a, b] of holes) o = o.flatMap(([p, q]) => b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]].filter(([u, v]) => v - u > 0.05));
  return o;
}

// med: segmentos [ax, az, bx, bz] de canteiro, mureta ou defensa entre pistas: com eles não há dupla amarela, e sim linha de bordo
function twin(me, over, tan, len, med) {
  const by = new Map(), n = Math.max(3, Math.ceil(len / 6));
  for (let k = 0; k < n; k++) { const p = pos(me, len * (k + 0.5) / n, 0), [tx, tz] = tan(p.i);
    for (const o of over(p, me, tx, tz, -me.hw)) if (o.c.nid === me.nid && me.nid >= 0 && o.cos > 0.97 && !o.c.ramp && o.c.one) (by.get(o.c.cls + '|' + (o.dot > 0)) || by.set(o.c.cls + '|' + (o.dot > 0), []).get(o.c.cls + '|' + (o.dot > 0))).push([o.side, o.dot, o.c.hw]); }
  for (const L of by.values()) {
    const d = L.reduce((a, b) => a + b[0], 0) / L.length, touch = me.hw + L[0][2] - Math.abs(d);
    if (L.length >= n * 0.6 && Math.abs(d) > 3 && touch > 0.5 && L.every(q => Math.abs(q[0] - d) < (L[0][1] < 0 ? 0.8 : 2))) {
      const wall = [0.2, 0.35, 0.5, 0.65, 0.8].filter(t => { const p = pos(me, len * t, d / 2); return med.some(([ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * u - p.x, az + dz * u - p.z) < 1.6; }); }).length > 1;
      return { d, dot: L[0][1], wall };
    }
  }
  return null;
}

export function buildMarkings(list, ghosts = [], med = [], ci = []) {
  const cs = chains(list, ghosts); prepare(cs);
  const G = new Map();
  for (const c of cs) for (let i = 1; i < c.p.length; i++) {
    const a = c.p[i - 1], b = c.p[i], h = c.hw, sg = [a, b, c, i === 1, i === c.p.length - 1, c.S[i - 1]];
    for (let x = Math.floor((Math.min(a[0], b[0]) - h) / CELL); x <= Math.floor((Math.max(a[0], b[0]) + h) / CELL); x++)
      for (let z = Math.floor((Math.min(a[2], b[2]) - h) / CELL); z <= Math.floor((Math.max(a[2], b[2]) + h) / CELL); z++) {
        const k = key(x * CELL + 1, z * CELL + 1); (G.get(k) || G.set(k, []).get(k)).push(sg); }
  }
  // pistas que cobrem o ponto (pontas retas), com cota e ângulo em relação ao eixo de `me`
  const over = (p, me, tx, tz, inset = 0.1) => {
    const o = [];
    for (const [a, b, c, e0, e1, s0] of G.get(key(p.x, p.z)) || []) {
      if (c === me || c.id === me.cont[0] && p.s < me.hw + 2 || c.id === me.cont[1] && p.s > me.len - me.hw - 2) continue;
      const dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz || 1, l = Math.sqrt(l2), t0 = ((p.x - a[0]) * dx + (p.z - a[2]) * dz) / l2;
      if (e0 && t0 * l < (c.cont[0] >= 0 ? 0 : 0.3) || e1 && (1 - t0) * l < (c.cont[1] >= 0 ? 0 : 0.3)) continue;
      const t = Math.max(0, Math.min(1, t0)), y = a[1] + (b[1] - a[1]) * t;
      if (Math.hypot(a[0] + dx * t - p.x, a[2] + dz * t - p.z) > c.hw - inset || Math.abs(y - p.y) > 1.5) continue;
      o.push({ c, y, s: s0 + t * l, dot: (dx * tx + dz * tz) / l, cos: Math.abs((dx * tx + dz * tz) / l), side: ((a[0] + dx * t - p.x) * tz - (a[2] + dz * t - p.z) * tx) });   // side: metros do eixo dela à esquerda de p
    }
    return o;
  };
  const P = [], F = [], KD = [];
  const lights = [];
  // ciclovia sobre as pistas: por via, [s, |cosseno| entre as duas] a cada meio metro das bordas da fita
  const bike = new Map(), zebras = [], naVia = (x, y, z) => { const o = []; for (const [a, b, c, , , s0] of G.get(key(x, z)) || []) { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, t = ((x - a[0]) * dx + (z - a[2]) * dz) / l / l;
    if (t * l < -0.4 || (t - 1) * l > 0.4) continue; const u = ((x - a[0]) * dz - (z - a[2]) * dx) / l; if (Math.abs(u) < c.hw && Math.abs(a[1] + (b[1] - a[1]) * t - y) < 1.5) o.push([c, s0 + t * l, u, dx / l, dz / l]); } return o; };
  const fita = f => { for (const [, , q] of ci) for (let i = 0; i + 15 < q.length; i += 8) { const dx = q[i + 8] - q[i], dz = q[i + 10] - q[i + 2], l = Math.hypot(dx, dz) || 1, n = Math.max(1, Math.round(l / 0.5));
    for (let k = 0; k < n; k++) f((m, v) => [0, 1, 2].map(j => (q[i + j] * (1 - v) + q[i + 4 + j] * v) * (1 - (k + m) / n) + (q[i + 8 + j] * (1 - v) + q[i + 12 + j] * v) * (k + m) / n), dx / l, dz / l); } };
  fita((p, dx, dz) => { for (const v of [0, 1]) for (const [c, s, , tx, tz] of naVia(...p(0, v))) (bike.get(c) || bike.set(c, []).get(c)).push([s, Math.abs(dx * tx + dz * tz)]); });
  // faixa de pedestre em [s0, s1]: metros a recuar no sentido `dir` para ficar ao lado da travessia da ciclovia, e não debaixo dela
  const recuo = (me, z0, z1, dir) => { const S = (bike.get(me) || []).filter(([s, c]) => c < 0.5 && s > z0 - 1 && s < z1 + 1).map(b => dir > 0 ? b[0] - z0 : z1 - b[0]);
    const r = S.length ? Math.max(...(bike.get(me).filter(([s, c]) => c < 0.5 && s > z0 - 4 && s < z1 + 4).map(b => dir > 0 ? b[0] - z0 : z1 - b[0]))) + 0.4 : 0; return r > 0 && r < 8 ? r : 0; };
  const vert = (p, a, b, k) => { P.push(p.x, p.y + 0.03, p.z); F.push(a, b); KD.push(k); };
  const quad = (a, b, c, d, fa, fb, fc, fd, k) => {                 // a,b = direita/esquerda do começo; c,d = do fim
    vert(a, ...fa, k); vert(c, ...fc, k); vert(b, ...fb, k); vert(b, ...fb, k); vert(c, ...fc, k); vert(d, ...fd, k);
  };

  for (const me of cs) {
    if (!me.own.some(Boolean)) continue;
    const { cls, w, hw, one, len } = me, tan = i => [-me.nz[Math.min(i, me.nz.length - 1)], me.nx[Math.min(i, me.nx.length - 1)]];
    const lift = p => { for (const o of over(p, me, 0, 1)) if (o.y > p.y && o.y - p.y < 0.6) p.y = o.y; return p; };
    // cobertura: há outra pista perto deste metro? (o resto do trecho dispensa as consultas)
    const busy = []; for (let s = 0; s <= Math.ceil(len); s++) { const q = pos(me, Math.min(s, len), 0), [tx, tz] = tan(q.i); let b = false;
      for (const u of [-hw, -hw / 2, 0, hw / 2, hw]) if (over({ ...pos(me, Math.min(s, len), u) }, me, tx, tz, -0.3).length) { b = true; break; } busy.push(b); }
    const isBusy = s => busy[Math.floor(s)] || busy[Math.ceil(s)];
    const strip = (s0, s1, u0, u1, kind) => {
      if (s1 - s0 < 0.05) return;
      const st = [s0, ...me.S.filter(s => s > s0 + 0.05 && s < s1 - 0.05), s1];
      for (let s = Math.ceil(s0 + 0.05); s < s1 - 0.05; s++) if (isBusy(s)) st.push(s);
      st.sort((a, b) => a - b);
      let A = null;
      for (const s of st) {
        const B = [pos(me, s, u0), pos(me, s, u1), s]; if (isBusy(s)) { lift(B[0]); lift(B[1]); }
        if (A && kind === K.zebra && B[2] - A[2] > 0.01) { const [a, b, c, d] = [[A[0], u0, A[2]], [A[1], u1, A[2]], [B[0], u0, s], [B[1], u1, s]]; zebras.push([a, c, b], [b, c, d]); }
        if (A && B[2] - A[2] > 0.01 && pos(me, (A[2] + s) / 2, 0).own) quad(A[0], A[1], B[0], B[1], [u0, A[2]], [u1, A[2]], [u0, s], [u1, s], kind);
        A = B;
      }
    };
    const line = (s0, s1, u, wd, kind) => {
      const [T, on] = kind === K.dash ? [6, 2.52] : kind === K.dashFast ? [12, 4.56] : [0, 0];   // mesmos traços do shader
      if (T) { const f = s0 % T, g = s1 % T; if (f < on && on - f < 1) s0 += on - f; if (g < 1) s1 -= g; }   // sem ponta de traço menor que 1 m
      strip(s0, s1, u - wd / 2, u + wd / 2, kind); };
    const decal = (s, u, lw, ll, cell, dir) => {                      // figura do atlas (4 colunas) lida por quem vai no sentido dir
      const p = pos(me, s, u); if (!p.own) return;
      const v = (ds, du) => { const q = pos(me, s + ds * dir, u + du * dir); return isBusy(Math.max(0, Math.min(len, s))) ? lift(q) : q; };
      const a = v(-ll / 2, -lw / 2), b = v(-ll / 2, lw / 2), c = v(ll / 2, -lw / 2), d = v(ll / 2, lw / 2), x0 = cell / 4, x1 = x0 + 0.25;
      if (dir > 0 || true) quad(a, b, c, d, [x1, 0], [x0, 0], [x1, 1], [x0, 1], K.decal);
    };

    const fast = cls <= 1 && w > 8, shoulder = fast ? cls === 0 ? Math.min(2.6, w - 7.4) : 0.5 : 0;   // trunk = Anel Viário: sem acostamento
    // pistas gêmeas encostadas (duas mãos únicas lado a lado sem canteiro): a faixa vai só até o meio entre os eixos
    const tw = one && cls <= 4 && !me.ramp ? twin(me, over, tan, len, med) : null;
    let eL = hw - (fast ? 0.5 : 0.45), eR = -hw + (fast ? shoulder : 0.45);
    if (tw) { const m = Math.sign(tw.d) * (Math.abs(tw.d) / 2 - (tw.wall ? 0.9 : 0)); tw.d > 0 ? eL = m : eR = m; }
    const nl = pistaUnica(...(p => [p.x, p.z])(pos(me, 0, 0))) ? 1 : Math.max(1, Math.round((eL - eR) / (fast ? cls === 0 ? 3.6 : 3.2 : 3.1)));   // linhas de bordo, nº de faixas
    // ---- cruzamentos: 3 = rua mais importante atravessa, 2 = só ruas menores, 1 = junção em ângulo raso (alça)
    const drives = cls !== 8 && cls !== 15;
    const X = drives && !me.ring ? runs(len, s => {
      if (!isBusy(s)) return 0;
      let v = 0; const minor = [false, false];
      for (const u of [-hw * 0.8, -Math.min(1, hw / 2), Math.min(1, hw / 2), hw * 0.8]) {
        const p = pos(me, s, u), [tx, tz] = tan(p.i);
        for (const o of over(p, me, tx, tz)) {
          if (o.c.cls === 8 || o.c.cls === 15) continue;
          if (o.cos > 0.75) { if ((o.c.imp < me.imp || o.c.imp === me.imp && me.nid < 0 && o.c.id < me.id) && Math.abs(u) < hw * 0.7) v = Math.max(v, 1); }
          else if (yields(me, s, o)) v = 3;
          else minor[u > 0 ? 1 : 0] = true;
        }
      }
      if (v) return v;
      if (minor[0] && minor[1]) return 2;
      if (minor[0] || minor[1]) { const p = pos(me, s, 0); return pts('s', p.x, p.z, 16).length ? 2 : 0; }   // T com semáforo: a avenida também para
      return 0;
    }, 9) : [];
    const real = [];                                                   // travessias reais sobre esta rua: posição s
    if (drives || cls === 8) for (let i = 1; i < me.p.length; i++) {
      const a = me.p[i - 1], b = me.p[i], dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz || 1;
      for (const [x, z] of pts('c', (a[0] + b[0]) / 2, (a[2] + b[2]) / 2, Math.sqrt(l2) / 2 + 4)) {
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / l2));
        const s = me.S[i - 1] + Math.sqrt(l2) * t;
        if (Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z) < Math.min(2.5, hw) && !real.some(q => Math.abs(q - s) < 5)) real.push(s);
      }
    }
    const zl = cls <= 4 ? 4 : 3, holes = [], stops = [], used = new Set(), sigAt = new Set();
    for (const [xi, [a, b, type]] of X.entries()) {
      if (type === 1) { holes.push([a, b]); continue; }
      const m = pos(me, (a + b) / 2, 0), sig = cls <= 7 && pts('s', m.x, m.z, (b - a) / 2 + 16).length > 0;
      let h0 = a, h1 = b;
      for (const [e, dir] of [[a, 1], [b, -1]]) {                      // dir = sentido de quem CHEGA ao cruzamento por este lado
        const pv = X.slice(0, xi).reverse().find(x => x[2] > 1), nx = X.slice(xi + 1).find(x => x[2] > 1);
        const room = dir > 0 ? a - (pv ? pv[1] : 0) : (nx ? nx[0] : len) - b, inner = room < (sig ? 22 : 10) && !!(dir > 0 ? pv : nx);   // inner: miolo entre dois cruzamentos colados
        if (room < 7) { if (dir > 0) h0 = Math.max(0, a - 0.8); else h1 = Math.min(len, b + 0.8); continue; }
        const rk = real.findIndex((s, k) => !used.has(k) && (dir > 0 ? s > a - 9 && s < (a + b) / 2 + 1 : s < b + 9 && s >= (a + b) / 2 - 1));
        if (rk >= 0) used.add(rk);
        const far = rk < 0 ? real.findIndex((s, k) => !used.has(k) && (dir > 0 ? s < a && s > a - 24 : s > b && s < b + 24)) : -1;
        if (far >= 0) {                                                  // a travessia real fica um pouco adiante: ela serve de faixa e retenção deste lado
          if (sig) sigAt.add(far); if (dir > 0) h0 = Math.max(0, Math.min(a, real[far])); else h1 = Math.min(len, Math.max(b, real[far])); continue; }
        const arrive = !one || dir > 0, zebra = rk >= 0 || sig && !me.ramp && !inner;
        let d = 0.8;
        if (zebra || arrive && type === 3) { const f = d + (zebra ? zl : 4.6), ao = recuo(me, Math.min(e - dir * d, e - dir * f), Math.max(e - dir * d, e - dir * f), -dir); if (room > f + ao + 2) d += ao; }   // faixa, retenção e PARE antes da ciclovia
        if (zebra) { const z0 = e - dir * d, z1 = e - dir * (d + zl); strip(Math.min(z0, z1), Math.max(z0, z1), -hw + 0.35, hw - 0.35, K.zebra); d += zl + 1; }
        if (arrive && (zebra || !inner && (type === 3 || sig))) {
          const s0 = e - dir * d, s1 = e - dir * (d + 0.45);
          strip(Math.min(s0, s1), Math.max(s0, s1), ...(one ? [-hw + 0.35, hw - 0.35] : dir > 0 ? [-hw + 0.35, -0.05] : [0.05, hw - 0.35]), K.white);
          d += 0.45; stops.push([s1, dir]);
          if (type === 3 && !sig && cls >= 4 && !me.ramp && room > d + 6) for (let k = 0; k < (one ? nl : 1); k++) decal(e - dir * (d + 2.9), one ? eR + (k + 0.5) * (eL - eR) / nl : -dir * hw / 2, Math.min(3, one ? (eL - eR) / nl * 0.8 : hw * 0.8), 2.6, 0, dir);
          if (sig && !inner) { const u = -dir * (hw + 0.9), p = pos(me, s1, u); if (p.own && !over(p, me, 0, 1, -0.3).length) lights.push([p.x, p.y, p.z, ...tan(p.i).map(v => v * dir), Math.min(hw, 5)]); }
          if (cls <= 4 && one && !me.ramp && room > d + 16) { for (let k = 0; k < nl; k++) { const u = eR + (k + 0.5) * (eL - eR) / nl, sa = e - dir * (d + 11); if (![-2, 0, 2].some(q => over(pos(me, sa + q, u), me, 0, 1, -0.6).length)) decal(sa, u, 1.1, 4.2, 1, dir); } }
        }
        if (dir > 0) h0 = e - d; else h1 = e + d;
      }
      holes.push([h0, h1]);
    }
    real.forEach((s, k) => {                                            // meio de quadra
      if (used.has(k) || X.some(([a, b, t]) => t > 1 && s > a - 2 && s < b + 2)) return;
      const f = recuo(me, s - zl / 2, s + zl / 2, 1), t = recuo(me, s - zl / 2, s + zl / 2, -1); s += f && (f <= t || !t) ? f : -t;
      const z0 = Math.max(0, s - zl / 2), z1 = Math.min(len, s + zl / 2);
      strip(z0, z1, -hw + 0.35, hw - 0.35, K.zebra);
      if (z0 > 3) strip(z0 - 1.45, z0 - 1, -hw + 0.35, one ? hw - 0.35 : -0.05, K.white);
      if (!one && z1 < len - 3) strip(z1 + 1, z1 + 1.45, 0.05, hw - 0.35, K.white);
      const sig = sigAt.has(k) || pts('s', pos(me, s, 0).x, pos(me, s, 0).z, 12).length > 0;
      if (z0 > 3) stops.push([z0 - 1.45, 1]); if (!one && z1 < len - 3) stops.push([z1 + 1.45, -1]);
      if (sig) for (const dir of one ? [1] : [1, -1]) { const q = pos(me, s - dir * (zl / 2 + 1.2), -dir * (hw + 0.9)); if (q.own && !over(q, me, 0, 1, -0.3).length) lights.push([q.x, q.y, q.z, ...tan(q.i).map(v => v * dir), Math.min(hw, 5)]); }
      holes.push([z0 - 1.45, z1 + (one ? 0.5 : 1.45)]);
    });

    // ---- linhas ao longo da via
    const free = minus([0, len], holes).filter(([a, b]) => b - a > 5 || b - a > len - 0.2);   // sem cotoco de linha no miolo do cruzamento
    const lanes = n => { for (let k = 1; k < n; k++) for (const [a, b] of free) {
      const u = eR + (eL - eR) * k / n, st = stops.filter(([s, d]) => d > 0 && Math.abs(s - b) < 1).length ? Math.max(a, b - 15) : b;
      line(a, st, u, 0.14, fast ? K.dashFast : K.dash); line(st, b, u, 0.14, K.white); } };
    if (cls <= 4 && !me.ramp) {
      if (one) { lanes(nl); if (tw) for (const [a, b] of free) if (tw.wall) line(a, b, tw.d > 0 ? eL : eR, 0.14, K.white); else if (tw.dot < 0) line(a, b, tw.d / 2 - Math.sign(tw.d) * 0.15, 0.13, K.yellow); else if (tw.d > 0) line(a, b, eL, 0.14, K.dash); }
      else for (const [a, b] of free) { line(a, b, 0.15, 0.13, K.yellow); line(a, b, -0.15, 0.13, K.yellow); }
    } else if ((cls === 5 || cls === 6) && one && !me.ring && w >= 6) lanes(2);
    else if (cls >= 5 && cls <= 7 && !one)                                // rua local: a dupla amarela só aparece na chegada do PARE
      for (const [s, d] of stops) for (const [a, b] of free) if (s >= a - 0.1 && s <= b + 0.1) { const q = d > 0 ? [Math.max(a, s - 14), s] : [s, Math.min(b, s + 14)]; line(...q, 0.13, 0.11, K.yellow); line(...q, -0.13, 0.11, K.yellow); }
    // bordas: sarjeta em toda rua, linha branca de bordo nas vias principais; somem onde outra pista entra
    for (const sd of [1, -1]) {
      const cov = u => runs(len, s => { if (!isBusy(s)) return 0; const p = pos(me, s, u), [tx, tz] = tan(p.i); const o = over(p, me, tx, tz, 0.05); return o.length ? o.every(q => q.cos > 0.75 && (q.c.ramp || q.cos > 0.985)) ? 1 : 2 : 0; });
      if (!me.lot) for (const [a, b] of minus([0, len], cov(sd * (hw - 0.12)))) line(a, b, sd * (hw - 0.12), 0.24, K.curb);
      if (cls > 4) continue;
      if (tw && (tw.d > 0) === (sd > 0)) continue;
      const u = sd > 0 ? eL : eR, cv = cov(u);
      for (const [a, b] of minus([0, len], [...cv, ...holes.filter(h => X.some(x => x[2] > 1 && x[0] >= h[0] && x[1] <= h[1]) || real.some(s => s > h[0] && s < h[1]))])) line(a, b, u, 0.14, K.white);
      if (!me.ramp) for (const [a, b, t] of cv) if (t === 1) for (const [p, q] of minus([a, b], holes)) line(p, q, u, 0.14, K.cont);   // entrada/saída de alça: tracejado curto
    }
  }
  // ciclovia que passa por uma faixa de pedestre, em qualquer ângulo: a faixa (listras e asfalto) fica por cima, recortada no contorno exato das duas
  const sobre = zebras.map(t => { const [[a], [b], [c]] = t, D = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
    return { t, D, y: a.y, x0: Math.min(a.x, b.x, c.x), x1: Math.max(a.x, b.x, c.x), z0: Math.min(a.z, b.z, c.z), z1: Math.max(a.z, b.z, c.z) }; }).filter(o => Math.abs(o.D) > 1e-4);
  if (sobre.length) fita(p => { const m = p(0.5, 0.5), R = Math.hypot(...p(0, 0).map((v, j) => v - m[j])) + 0.6;
    for (const { t: [a, b, c], D, y, x0, x1, z0, z1 } of sobre) { if (m[0] < x0 - R || m[0] > x1 + R || m[2] < z0 - R || m[2] > z1 + R || Math.abs(m[1] - y) > 1.5) continue;
      for (let v = 0; v < 1; v += 0.25) {
        let g = [[0, v], [0, v + 0.25], [1, v + 0.25], [1, v]].map(q => { const [x, h, z] = p(...q), wb = ((x - a[0].x) * (c[0].z - a[0].z) - (c[0].x - a[0].x) * (z - a[0].z)) / D, wc = ((b[0].x - a[0].x) * (z - a[0].z) - (x - a[0].x) * (b[0].z - a[0].z)) / D; return [x, h, z, 1 - wb - wc, wb, wc]; });
        for (const e of [3, 4, 5]) g = g.flatMap((q, j) => { const o = g[(j + 1) % g.length], r = q[e] >= 0 ? [q] : []; if (q[e] * o[e] < 0) { const k = q[e] / (q[e] - o[e]); r.push(q.map((n, i) => n + (o[i] - n) * k)); } return r; });
        for (let j = 1; j + 1 < g.length; j++) for (const [x, h, z, wa, wb, wc] of [g[0], g[j], g[j + 1]]) vert({ x, y: h + 0.02, z }, a[1] * wa + b[1] * wb + c[1] * wc, a[2] * wa + b[2] * wb + c[2] * wc, K.sobre); } } });
  const out = new THREE.Group();
  if (P.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    g.setAttribute('fac', new THREE.Float32BufferAttribute(F, 2));
    g.setAttribute('kind', new THREE.Float32BufferAttribute(KD, 1));
    const m = new THREE.Mesh(g, paintMat); m.receiveShadow = true; m.renderOrder = 1; out.add(m);
  }
  if (lights.length) out.add(buildLights(lights));
  return out;
}

// ---------------------------------------------------------------- tinta
function atlas() {                                                   // 4 figuras: PARE, seta em frente
  const c = new OffscreenCanvas(1024, 256), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.save(); x.translate(128, 128); x.scale(1, 2.6); x.font = '900 84px Arial, sans-serif'; x.fillText('PARE', 0, 4, 236); x.restore();
  x.save(); x.translate(256, 0); x.beginPath(); for (const [a, b] of [[128, 8], [226, 104], [160, 104], [160, 248], [96, 248], [96, 104], [30, 104]]) x.lineTo(a, b); x.fill(); x.restore();
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
const paintMat = share('paint', (() => {
  const m = toon({ classe: 'pista', side: THREE.DoubleSide }), map = atlas();
  m.onBeforeCompile = s => {
    s.uniforms.atl = { value: map };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 fac; attribute float kind; varying vec2 vF; varying float vK;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = fac; vK = kind;').replace('#include <project_vertex>', pull('(kind > 7.5 ? 0.009 : 0.0035)'));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vF; varying float vK; uniform sampler2D atl;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);')
      .replace('#include <color_fragment>', `#include <color_fragment>
      int k = int(vK + 0.5);
      vec3 c = vec3(0.93, 0.93, 0.9);
      if (k == 1 && fract(vF.y / 6.0) > 0.42) discard;
      if (k == 2 && fract(vF.y / 12.0) > 0.38) discard;
      if (k == 6 && fract(vF.y / 2.0) > 0.5) discard;
      if (k == 4 && fract(vF.x / 0.95 + 0.25) > 0.52) discard;
      if (k == 3) c = vec3(0.98, 0.66, 0.06);
      if (k == 5) c = vec3(0.47, 0.47, 0.47);
      if (k == 8 && fract(vF.x / 0.95 + 0.25) > 0.52) c = vec3(0.225, 0.235, 0.26);
      if (k == 7 && texture2D(atl, vF).a < 0.5) discard;
      diffuseColor.rgb = c;`);
  };
  return m;
})());

// ---------------------------------------------------------------- semáforo: poste, braço sobre a pista e grupo focal
const LIGHT = share('light', (() => {
  const P = [], N = [], C = [], col = new THREE.Color();
  const add = (g, hex) => { g = g.toNonIndexed(); col.setHex(hex); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) C.push(col.r, col.g, col.b); };
  // origem no pé do poste; +z = sentido de quem chega; braço para -x·… lado da pista = +x
  const head = (x, y) => {
    add(new THREE.BoxGeometry(0.42, 1.15, 0.26).translate(x, y, 0), 0x24272b);
    add(new THREE.BoxGeometry(0.62, 1.35, 0.05).translate(x, y, 0.1), 0x111315);
    [[0.36, 0xff3b30], [0, 0x5a4a10], [-0.36, 0x124a24]].forEach(([dy, h]) => {
      add(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12).rotateX(Math.PI / 2).translate(x, y + dy, -0.15), h);
      add(new THREE.BoxGeometry(0.32, 0.04, 0.2).translate(x, y + dy + 0.16, -0.2), 0x24272b); });
  };
  add(new THREE.CylinderGeometry(0.09, 0.12, 6, 8).translate(0, 3, 0), 0x6f767c);
  add(new THREE.CylinderGeometry(0.2, 0.24, 0.3, 8).translate(0, 0.15, 0), 0x555b60);
  add(new THREE.CylinderGeometry(0.05, 0.07, 4.2, 6).rotateZ(-Math.PI / 2).translate(2.1, 5.8, 0), 0x6f767c);
  head(3.9, 5.5); head(0.32, 3.1);
  const g = new THREE.BufferGeometry(); g.userData.own = false;
  for (const [n, a] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
  return g;
})());
const lightMat = share('lightMat', toon({ vertexColors: true }));
function buildLights(L) {
  const m = new THREE.InstancedMesh(LIGHT, lightMat, L.length), M = new THREE.Matrix4();
  L.forEach(([x, y, z, tx, tz, arm], i) => {                          // z local = (tx,tz); x local = esquerda de quem chega (tz,-tx)
    const k = Math.max(0.7, arm / 5); M.set(tz * k, 0, tx, x, 0, 1, 0, y, -tx * k, 0, tz, z, 0, 0, 0, 1); m.setMatrixAt(i, M); });
  m.castShadow = true; m.computeBoundingSphere?.();
  return m;
}
