// Terrenos dos shoppings: cercas e portões no contorno, cancelas (a haste sobe quando se chega perto), coberturas de vaga,
// as demais entradas de cada prédio e as construções internas. Cores e formas do Street View, posições do satélite.
import * as THREE from './three.js';
import D from './shoppings_dados.js';
import { parts, buildBuildings } from './buildings.js';
import { buildPalms } from './world.js';
import { H } from './landmarks.js';
import { frente, portas, perto, RED, GLASS, GRAF, JARDIM, FOSSO } from './shoppings.js';

const WHT = 0xf6f5f1, CREME = 0xf7f1e2, LAR = 0xe8842c, AZ = 0x2f4fa8;
const EST = {
  VS: { muro: 0x8d97a6, hm: 0.75, grade: 0x2c2d31, hg: 1.5, meio: [-1230, 1850] },
  CV: { muro: 0x8a8078, hm: 0.6, grade: 0x2b5548, hg: 1.6, meio: [-150, 0], alto: (x, z) => (x > -42 && z < -20 ? 1.3 : 0) },   // Rua Viena: muro de arrimo
  COL: { muro: 0xb3aa9a, hm: 0.45, grade: 0x2c5a46, hg: 1.6, meio: [-2950, 450] },
  JO: { muro: 0x9a9a98, hm: 0.45, grade: 0x2a5cc0, hg: 1.7, meio: [-1700, 4050] },
};

function cercas(scene, world, P, k) {
  const E = EST[k], B = [], no = () => {}, M = world.meta.muro?.[k] || [];
  const g = (x, z) => { let d = 9, y = world.height(x, z) + 0.3; for (let i = 0; i < M.length; i += 3) { const e = Math.abs(M[i] - x) + Math.abs(M[i + 1] - z); if (e < d) { d = e; y = M[i + 2]; } } return y - 0.15; };   // pé da cerca no piso mais alto dos dois lados (tools/estac.py)
  const pano = (ax, az, bx, bz, grade, tij) => {                                       // mureta e grade: anel fino
    const L = Math.hypot(bx - ax, bz - az), n = [-(bz - az) / L * 0.1, (bx - ax) / L * 0.1], a = g(ax, az), b = g(bx, bz), t = Math.max(a, b) + E.hm + (E.alto ? E.alto(ax, az) : 0) + (tij ? 0.75 : 0), f = Math.min(a, b) - 2.6;
    const anel = e => [ax - n[0] * e, az - n[1] * e, bx - n[0] * e, bz - n[1] * e, bx + n[0] * e, bz + n[1] * e, ax + n[0] * e, az + n[1] * e];
    if (!grade) B.push([8, f, t - f, 0, 0, anel(1), tij ? 0xa8705c : E.muro]); if (tij) B.push([8, t - 0.02, 0.09, 0, 0, anel(1.4), E.muro]);
    B.push([9, grade ? t - E.hm : t - 0.45, grade ? E.hm + E.hg - 0.2 : (tij ? 1 : E.hg) + 0.45, 0, 0, anel(0.35), E.grade]); return t;
  };
  for (const c of D[k].c) for (let i = 0; i + 3 < c.length; i += 2) {
    const [ax, az, bx, bz] = c.slice(i, i + 4), L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 4));
    if (L < 0.4) continue;
    world.addStaticWall(ax, az, bx, bz);
    if (k === 'VS') continue;
    const lv = k === 'JO' && ax < -1799 && az < 3963, tij = lv && az > 3804;           // beira da Linha Verde (Street View nov/2024): 8 m só de grade, depois mureta de tijolo com grade baixa
    for (let j = 0; j < n; j++) pano(ax + (bx - ax) * j / n, az + (bz - az) * j / n, ax + (bx - ax) * (j + 1) / n, az + (bz - az) * (j + 1) / n, lv && !tij, tij);
  }
  if (k === 'VS') {                                                                  // barras de verdade, um grupo por trecho; o portão abre reto para dentro a partir dos pilares do vão
    const linha = (a, b, m) => Array.from({ length: m + 1 }, (_, j) => { const x = a[0] + (b[0] - a[0]) * j / m, z = a[1] + (b[1] - a[1]) * j / m; return [x, g(x, z), z]; }), pontas = D[k].c.flatMap(c => [c.slice(0, 2), c.slice(-2)]);
    for (const c of D[k].c) { let q = []; const pecas = [q]; for (let i = 0; i + 3 < c.length; i += 2) { const L = Math.hypot(c[i + 2] - c[i], c[i + 3] - c[i + 1]), m = Math.max(1, Math.round(L / 4)); for (const p of linha(c.slice(i, i + 2), c.slice(i + 2, i + 4), m)) { q.push(p); if (q.length > 14) pecas.push(q = [p]); } }
      for (const p of pecas) { if (p.length < 2) continue; const Q = parts(), o = p[p.length >> 1]; cercaPilar(Q, p, { h: E.hm + E.hg, hm: E.hm, grade: E.grade, mureta: E.muro }); scene.add(perto(Q.done(), o[0], o[1], o[2], 600)); } }
    for (const [x, z, , , , fechado] of D[k].p) {
      const [a, b] = pontas.map(p => [Math.hypot(p[0] - x, p[1] - z), p]).sort((p, q) => p[0] - q[0]).slice(0, 2).map(q => q[1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2 || L > 16) continue;
      let u = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; if ((E.meio[0] - x) * u[0] + (E.meio[1] - z) * u[1] < 0) u = [-u[0], -u[1]]; const l = fechado ? L : Math.min(4, L / 2); if (fechado) { u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; world.addStaticWall(...a, ...b); }     // portão do posto, sempre fechado
      for (const p of fechado ? [a] : [a, b]) { const n = Math.round(l * 6), y = g(p[0], p[1]) + 0.1, U = [u[0], 0, u[1]], W = [-u[1], 0, u[0]], b1 = (d, k0, w, h) => P.box([p[0] + u[0] * d, y + k0, p[1] + u[1] * d], U, W, w / 2, h, 0.03, E.grade); for (let i = 0; i <= n; i++) b1(0.35 + (l - 0.4) * i / n, 0.1, i % n ? 0.04 : 0.09, 1.95); for (const k0 of [0.1, 0.75, 1.75, 2]) b1(0.15 + l / 2, k0, l - 0.3, 0.07); }
    }
  } else for (const [x, z, ux, uz, w] of D[k].p) {                                 // folhas do portão abertas para dentro
    const s = (E.meio[0] - x) * ux + (E.meio[1] - z) * uz > 0 ? 3.2 : -3.2;
    for (const e of [-w, w]) { const a = x - uz * e, b = z + ux * e; pano(a, b, a + ux * s, b + uz * s, true); P.box([a, g(a, b) - 0.6, b], [ux, 0, uz], [-uz, 0, ux], 0.12, E.hm + E.hg + 0.9, 0.12, E.grade); }
  }
  const m = new THREE.Mesh(buildBuildings(B, null, no), world.bMat); m.receiveShadow = true; scene.add(perto(m, E.meio[0], world.height(...E.meio), E.meio[1], 900));
}

// grade de barras sobre mureta baixa, com pilares de capuz e pinha a cada ~10 m (Vale Sul, Leroy Merlin, Tenda): acompanha a ladeira sem degrau.
// pts = [x, y do pé, z] em sequência; tela = losangos de arame em vez de barras (igreja)
export function cercaPilar(P, pts, { h = 2.1, hm = 0.6, grade, mureta, pilar = mureta, pe = mureta, passo = 10, vao = 0.19, tela = 0 }) {
  const seg = pts.slice(1).map((b, i) => ({ a: pts[i], b, l: Math.hypot(b[0] - pts[i][0], b[2] - pts[i][2]) })).filter(s => s.l > 0.05), T = seg.reduce((s, q) => s + q.l, 0), n = Math.max(1, Math.round(T / passo));
  for (const { a, b, l } of seg) {
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l], w = [-u[2], 0, u[0]], c = (t, y) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + y, a[2] + (b[2] - a[2]) * t], fita = (y, k, e, hex) => P.box(c(0.5, y), u, w, l / 2 + 0.02, k, e / 2, hex);
    if (hm) { fita(-1.2, 1.2 + hm, 0.26, mureta); fita(hm, 0.07, 0.32, mureta); } for (const y of [hm + 0.16, h - 0.3]) fita(y, 0.06, 0.06, grade);
    if (tela && hm) for (let i = 0; i < l * 4; i++) { const r = 0.12 + (i * 7 % 5) * 0.03; P.box(c((i * 0.618) % 1, 0.02 + (i * 0.38 % 1) * (hm - 0.26)), u, w, r, r * 1.3, 0.155, [0xd0b48a, 0xa88a62, 0xc4a678, 0x957a58][i * 3 % 4]); }     // pedra rústica
    if (tela) { const m = h - hm - 0.3, k = Math.max(1, Math.round(l / 0.42)); for (let i = 0; i < k; i++) for (const s of [-1, 1]) { const q = Math.hypot(0.9, m), x = (i + 0.5) / k, d = [u[0] * 0.9 / q * s, m / q, u[2] * 0.9 / q * s], p = c(x, hm + 0.15), g = [u[0] * m / q, -0.9 / q * s, u[2] * m / q]; P.box([p[0] - u[0] * 0.45 * s, p[1], p[2] - u[2] * 0.45 * s], g, w, 0.018, q, 0.015, grade, d); } }
    else { const k = Math.max(1, Math.round(l / vao)); for (let i = 0; i < k; i++) { P.box(c((i + 0.5) / k, hm + 0.05), [u[0], 0, u[2]], w, 0.022, h - hm - 0.05, 0.022, grade); } }
  }
  for (let j = 0, s = 0, k = 0; j <= n; j++) {
    const d = T * j / n; while (k < seg.length - 1 && s + seg[k].l < d - 0.01) s += seg[k++].l; const { a, b, l } = seg[k], t = Math.min(1, (d - s) / l), u = [(b[0] - a[0]) / l, 0, (b[2] - a[2]) / l], w = [-u[2], 0, u[0]], p = y => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + y, a[2] + (b[2] - a[2]) * t], q = (y, r, e, hex) => P.box(p(y), u, w, r, e, r, hex);
    q(-1.2, 0.27, h + 1.35, pilar); if (pe !== pilar) q(-1.2, 0.29, 1.2 + hm, pe); if (tela) { q(h + 0.15, 0.36, 0.14, mureta); continue; }
    q(h + 0.15, 0.38, 0.12, WHT); q(h + 0.27, 0.3, 0.1, WHT); q(h + 0.37, 0.2, 0.1, WHT); for (const [y, r, e] of [[0.47, 0.1, 0.08], [0.55, 0.15, 0.12], [0.67, 0.17, 0.14], [0.81, 0.13, 0.12], [0.93, 0.07, 0.1]]) P.cyl(p(h + y), r, e, WHT);
  }
}

// ---------------------------------------------------------------- cancela: ilhas com totem de ticket, duas hastes e a cobertura de cada shopping
const V = new THREE.Vector3();
function haste(scene, x, y, z, ang) {
  const P = parts(); for (let i = 0; i < 6; i++) P.box([0.25 + i * 0.4, -0.05, 0], [1, 0, 0], [0, 0, 1], 0.2, 0.1, 0.04, i % 2 ? RED : 0xffffff);
  const g = P.done(), p = new THREE.Group(); p.add(g); p.rotation.y = ang;
  g.children[0].castShadow = false; g.children[0].frustumCulled = false;
  g.children[0].onBeforeRender = (r, s, cam) => { const d = V.setFromMatrixPosition(cam.matrixWorld).distanceTo(p.userData.o), a = d < 26 ? 1.45 : 0; g.rotation.z += (a - g.rotation.z) * 0.08; };
  p.userData.o = new THREE.Vector3(x, y, z); p.position.copy(p.userData.o); const l = new THREE.LOD(); l.addLevel(p, 0); l.addLevel(new THREE.Object3D(), 220); l.position.copy(p.position); p.position.set(0, 0, 0); scene.add(l);
}
function cancela(scene, P, S, world, k, [x, z, ux, uz, ...ilha]) {
  const f = frente(P, S, world, x, z, ux, uz), y = world.height(x, z) + 0.3, tx = uz, tz = -ux, A = 2.55;
  const L = [-1, 1].filter((s, i) => ilha[i]), AS = L.map(s => s * A);                  // só há ilha onde não passa outra faixa
  for (const s of L) {
    f.b(s * A, -0.3, 0, 0.7, 0.5, 5.2, 0xb9b6ae); for (const d of [-2.5, 2.5]) f.b(s * A, 0.2, d, 0.7, 0.25, 0.25, 0xf5c518); f.solido(s * A, 0.7, -2.6, 2.6);
    f.b(s * A, 0.2, s * 0.9, 0.45, 1.35, 0.4, k === 'VS' ? 0xd8d8d6 : GRAF); f.b(s * (A - 0.23), 0.95, s * 0.9, 0.03, 0.35, 0.28, 0x7fc4e8);      // ticket
    f.b(s * A, 0.2, -s * 1.5, 0.4, 0.95, 0.4, RED);
    haste(scene, x + tx * s * (A - 0.2) - ux * s * 1.5, y + 1.05, z + tz * s * (A - 0.2) - uz * s * 1.5, Math.atan2(tz * s, -tx * s));
  }
  const col = (a, d, h, r, hex) => f.b(a, 0.2, d, r, h - 0.2, r, hex);
  if (k === 'VS') {                                                                // laje branca, colunas creme com pé laranja
    for (const a of AS) for (const d of [-2, 2]) { col(a, d, 3.7, 0.62, CREME); f.b(a, 0.2, d, 0.7, 1.5, 0.7, LAR); }
    f.b(0, 3.7, 0, 9.4, 0.75, 7, WHT); f.b(0, 4.45, 0, 9.9, 0.16, 7.5, 0xffffff);
    f.s('ENTRADA', 1.8, 4.08, 3.53, 2.6, 0.5, '#c8232c', '#ffffff'); { const g = frente(P, S, world, x, z, -ux, -uz); g.s('SAÍDA', 1.8, 4.08, 3.53, 2.6, 0.5, '#c8232c', '#ffffff'); }
  } else if (k === 'JO') {                                                         // laje branca fina com o nome em vermelho
    for (const a of AS) for (const d of [-1.8, 1.8]) col(a, d, 3.8, 0.45, 0xe9e9e6);
    f.b(0, 3.8, 0, 9.2, 0.65, 5.6, 0xf4f4f1); f.s('ENTRADA', 0, 4.13, 2.83, 3, 0.5, '#f4f4f1', '#c8232c'); frente(P, S, world, x, z, -ux, -uz).s('SAÍDA', 0, 4.13, 2.83, 2.4, 0.5, '#f4f4f1', '#c8232c');
  } else if (k === 'COL') {                                                        // marquise branca atirantada em dois mastros
    f.b(0, 3.9, 0, 11, 0.7, 8, WHT); f.b(0, 3.75, 0, 10.4, 0.16, 7.4, 0xb8b2a6); for (const a of AS) { f.c(a, 0.2, 0, 0.22, 3.7, 0x8f979c); f.c(a, 4.6, 0, 0.2, 5, WHT); }
    for (const a of AS) for (const e of [-1, 1]) { const c = 0.608, n = 0.794; P.box([x + tx * a + ux * e * 1.8, y + 7.05, z + tz * a + uz * e * 1.8], [ux * e * c, -n, uz * e * c], [tx, 0, tz], 2.95, 0.07, 0.035, 0xe9eaea); }   // tirantes
    f.b(3.4, 4, 4.02, 2.6, 0.45, 0.05, LAR);
  } else {                                                                          // CenterVale: cobertura cinza leve, totem vermelho
    for (const a of AS) for (const d of [-1.8, 1.8]) f.c(a, 0.2, d, 0.1, 3, 0x2f6b57); f.b(0, 3.2, 0, 8.6, 0.22, 4.8, 0xd8d9d6); f.b(0, 3.42, 0, 6, 0.18, 3.4, 0xeeeeea);
  }
}
function totem(P, S, world, x, z, nx, nz, txt) {                                   // totem vermelho dos portões
  const f = frente(P, S, world, x, z, nx, nz); f.b(0, -0.5, 0, 1.3, 5, 0.45, RED); f.b(0, 4.5, 0, 0.95, 0.35, 0.45, RED); f.b(0, 0, 0.24, 1, 0.7, 0.04, 0xf4f3f0); f.solido(0, 1.3, -0.25, 0.25);
  if (txt) f.s(txt, 0, 3.7, 0.25, 1, 0.9, '#c8232c', '#ffffff'); else for (const [y, w] of [[3.7, 0.8], [3.3, 0.6], [2.9, 0.7]]) f.b(0, y, 0.24, w, 0.16, 0.04, 0xffffff);
}
// cobertura de vaga em pirâmides: n x m módulos de s metros, u = sentido da fileira
export function tendas(P, world, x, z, ux, uz, n, m, s, hex = AZ) {
  const l = Math.hypot(ux, uz); ux /= l; uz /= l; const u = [ux, 0, uz], w = [-uz, 0, ux];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const a = (i - (n - 1) / 2) * s, b = (j - (m - 1) / 2) * s, X = x + ux * a - uz * b, Z = z + uz * a + ux * b, y = world.height(X, Z) + 0.3;
    for (const [e, h, t] of [[1, 2.4, 0.3], [0.72, 2.7, 0.3], [0.45, 3, 0.3], [0.18, 3.3, 0.3]]) P.box([X, y + h, Z], u, w, s / 2 * e * 0.98, t, s / 2 * e * 0.98, hex);
    P.cyl([X - uz * (j - (m - 1) / 2 < 0 ? -1 : 1) * s * 0.46, y - 0.3, Z + ux * (j - (m - 1) / 2 < 0 ? -1 : 1) * s * 0.46], 0.07, 2.8, 0xb9bdc0);
  }
}
const marquise = (f, w, d, h, hex = WHT, nc = 3) => { f.b(0, h, d / 2, w, 0.45, d, hex); for (let i = 0; i < nc; i++) { const a = (i / (nc - 1) - 0.5) * (w - 1); f.b(a, 0, d - 0.4, 0.45, h, 0.45, hex); f.solido(a, 0.45, d - 0.65, d - 0.15); } };

// ---------------------------------------------------------------- Vale Sul: as três entradas da Av. Andrômeda (Street View, satélite e fotos)
const OC = 0xe3a23a, BASE = 0xe4b052, CINZA = 0xb4b8ba, VIDRO = 0x4f93c4, ESC = 0x22303a;
function barra(P, p, q, r, hex) {                                                  // barra inclinada de p até q
  const d = q.map((v, i) => v - p[i]), l = Math.hypot(...d), up = d.map(v => v / l), h = Math.hypot(up[0], up[2]), u = h > 0.01 ? [-up[2] / h, 0, up[0] / h] : [1, 0, 0];
  P.box(p, u, [u[1] * up[2] - u[2] * up[1], u[2] * up[0] - u[0] * up[2], u[0] * up[1] - u[1] * up[0]], r, l, r, hex, up);
}
function rolo(f, a, y, d, r, l, hex, ao) {                                         // cilindro deitado em fatias: ao = eixo ao longo da fachada
  const n = 7, e = 2 * r / n; for (let i = 0; i < n; i++) { const v = -r + (i + 0.5) * e, c = 2 * Math.sqrt(r * r - v * v); f.b(a, y + v - e / 2, d, ao ? l : c, e, ao ? c : l, hex); }
}
function logoVS(S, f, a, y, d, h, placa) {                                         // quadrado vinho com a flor de lapidação e o nome
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), cor = placa ? '#8b8d92' : '#ffffff';
  if (placa) { g.fillStyle = '#f1efe9'; g.fillRect(0, 0, 512, 512); }
  g.fillStyle = '#a81c33'; g.fillRect(126, 20, 260, 285); g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.lineJoin = 'round';
  for (const [x, t, b] of [[0, 62, 34], [-52, 82, 40], [52, 82, 40], [-92, 128, 36], [92, 128, 36]]) { g.beginPath(); g.moveTo(256, 268); g.lineTo(256 + x - b, t + 70); g.lineTo(256 + x, t); g.lineTo(256 + x + b, t + 70); g.closePath(); g.stroke(); }
  g.fillStyle = cor; g.textAlign = 'center'; g.font = '112px Georgia, serif'; g.fillText('VALE SUL', 256, 415, 490); g.font = 'bold 50px sans-serif'; g.fillText('SHOPPING', 256, 480, 330);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(h, h), new THREE.MeshLambertMaterial({ map: t, transparent: !placa })); m.position.set(...f.at(a, y, d)); m.rotation.y = f.ry; S.add(m);
}
const proibido = (f, a, d) => { f.c(a, -0.2, d, 0.05, 2.9, 0xb9bdc0); f.b(a, 1.95, d + 0.06, 0.75, 1, 0.05, 0xf6f6f4); f.s('E', a, 2.55, d + 0.1, 0.55, 0.55, '#ffffff', '#c8232c'); f.b(a, 2.05, d + 0.09, 0.55, 0.16, 0.02, 0x8b8d92); };
function locomotiva(f, a, d) {                                                     // maria-fumaça sobre trilhos, frente para -a
  const PRETO = 0x24262b, FER = 0x55585e, LAT = 0xd9a63a, V = 0xb3262e;
  for (let i = -12; i <= 12; i++) f.b(a + i * 0.7, 0, d, 0.25, 0.12, 2.4, 0x6b4a33); for (const e of [-0.75, 0.75]) f.b(a, 0.12, d + e, 17.4, 0.14, 0.09, FER);
  rolo(f, a - 2.6, 2.05, d, 0.78, 6.2, PRETO, true); rolo(f, a - 6.1, 2.05, d, 0.86, 0.8, FER, true); rolo(f, a - 6.52, 2.05, d, 0.42, 0.08, V, true);   // caldeira e porta da fumaça
  for (const e of [-4.4, -2.6, -0.8]) rolo(f, a + e, 2.05, d, 0.81, 0.12, LAT, true);
  f.c(a - 5.4, 2.7, d, 0.24, 1, PRETO); f.c(a - 5.4, 3.6, d, 0.42, 0.35, PRETO); f.c(a - 3.5, 2.75, d, 0.34, 0.55, LAT); f.c(a - 1.6, 2.75, d, 0.4, 0.5, PRETO); f.c(a - 1.6, 3.25, d, 0.25, 0.15, LAT); f.b(a - 6.3, 2.85, d, 0.35, 0.45, 0.4, LAT);   // chaminé, domos, farol
  f.b(a + 1.6, 1.1, d, 2.2, 1.15, 2.4, PRETO); for (const [i, j] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) f.b(a + 1.6 + i, 2.25, d + j * 1.1, 0.16, 1.2, 0.16, PRETO); f.b(a + 1.7, 3.45, d, 2.8, 0.16, 2.8, V);   // cabine
  f.b(a - 2, 0.95, d, 9.4, 0.18, 2.3, V); f.b(a - 6.9, 0.55, d, 0.35, 0.5, 2.3, V); for (let i = 0; i < 4; i++) f.b(a - 7.2 - i * 0.2, 0.25, d, 0.2, 0.5 - i * 0.1, 2 - i * 0.45, V);   // estribo e limpa-trilhos
  for (const e of [-1.02, 1.02]) { for (const x of [-3.4, -1.9, -0.4]) { rolo(f, a + x, 0.86, d + e, 0.62, 0.14, V); rolo(f, a + x, 0.86, d + e * 1.08, 0.2, 0.14, LAT); } for (const x of [-6, -5.1, 1.4, 4.2, 5.2, 6.4, 7.4]) rolo(f, a + x, 0.66, d + e, 0.4, 0.14, V); f.b(a - 1.9, 0.8, d + e * 1.18, 3.4, 0.13, 0.08, FER); f.b(a - 4.6, 0.75, d + e, 1, 0.55, 0.45, PRETO); }
  f.b(a + 5.7, 1, d, 4.6, 1.5, 2.3, PRETO); f.b(a + 5.7, 2.5, d, 4.7, 0.12, 2.4, LAT); f.b(a + 5.7, 2.5, d, 4.2, 0.3, 1.9, 0x17181b); f.solido(a, 15.4, d - 1.2, d + 1.2);   // tênder com carvão
}
function vsAndromeda(P, S, w, palmas) {
  const F = (x, z, a, b) => frente(P, S, w, x, z, a, b), palma = (x, z, h) => palmas.push(x, w.height(x, z) + 0.3, z, h);
  { const f = F(-1430.9, 1876, -1, -0.019);                                         // frente oeste: três pavimentos creme com frisos; embaixo, a loja de vidro entre pilares ocre
    f.b(-44.5, 11, -18, 104, 3.2, 37, CREME); f.b(-44.5, 14.2, -18, 105, 0.5, 38, WHT); for (const y of [5.4, 8.8]) f.b(-44.5, y, 0.15, 104, 0.6, 0.6, WHT);
    f.b(0, 4.4, 0.25, 16.6, 1, 0.9, OC); for (const a of [-7.9, 0, 4.9, 7.9]) f.b(a, 0, 0.25, 0.8, 4.5, 0.9, OC); f.b(0, 0, 0.08, 15.6, 3.7, 0.2, 0x33586f); f.b(0, 3.7, 0.1, 15.6, 0.7, 0.3, 0xe9e7e0);
    for (let i = -7; i <= 7; i++) f.b(i * 1.05, 0, 0.2, 0.08, 3.7, 0.1, ESC); portas(f, 2.4, 3.2, 2.6, 0.2); f.b(-10.2, 0, 0.12, 3.4, 5.2, 0.2, 0x7a5236); for (let i = 0; i < 12; i++) f.b(-10.2, 0.5 + i * 0.4, 0.25, 3.4, 0.14, 0.12, 0xa8764e); }   // veneziana marrom
  { const f = F(-1407.8, 1901, 0, 1);                                               // bloco da placa: volume cego sobre colunas, a entrada fica no recuo embaixo dele
    f.b(0, 4.4, -6.65, 30, 10.8, 20.7, CREME); f.b(0, 15.2, -6.65, 30.6, 0.45, 21.3, WHT); f.b(-2, 15.65, -9, 11, 1.4, 9, 0xcfc9ba); f.c(5, 15.6, -4, 0.12, 6, 0x9aa0a4); for (const a of [-0.5, 0.5]) f.b(5 + a, 19, -4, 0.3, 2, 0.3, 0xe4e6e6);   // antena
    f.b(1, 0, 0.1, 27, 4.4, 0.25, ESC); f.b(1, 3.5, 0.2, 27, 0.9, 0.3, 0xd9d4c6); portas(f, 3, 9, 3.2, 0.3); for (const a of [-9, 13]) f.b(a, 0.6, 0.25, 5, 2.6, 0.1, GLASS);
    for (const a of [-7.5, -3, 1.4, 5.8, 10.2, 14.4]) { f.b(a, -0.6, 3.1, 0.8, 5, 0.8, 0xeae4d4); f.solido(a, 0.8, 2.7, 3.5); } for (const d of [-15.5, -9.5, -3.5]) { f.b(-14.5, -0.6, d, 0.7, 5, 0.7, 0xeae4d4); f.solido(-14.5, 0.7, d - 0.35, d + 0.35); }
    f.b(7.5, 6.4, 3.72, 7.4, 7.4, 0.12, 0xf1efe9); logoVS(S, f, 7.5, 10.1, 3.82, 7.2, true); palma(-1425.6, 1890, 4); }
  { const f = F(-1312.5, 1898.2, 0.01, 1);                                          // locomotiva sob a cobertura branca
    f.b(0, 4.8, 3.9, 25, 0.5, 5, WHT); f.b(0, 4.7, 6.4, 25, 0.7, 0.15, 0xdfe0e0); for (const a of [-11.8, 0, 11.8]) for (const d of [1.7, 6.1]) { f.b(a, -0.5, d, 0.3, 5.3, 0.3, WHT); f.solido(a, 0.3, d - 0.15, d + 0.15); } locomotiva(f, 0.4, 3.9); }
  { const O = [-1285.9, 1911.4], T = [0.7, 0.714], L = 33, n = 11, C = (t, s = 8 * (t / L) * (1 - t / L)) => [O[0] + T[0] * t + 0.714 * s, O[1] + T[1] * t - 0.7 * s];   // entrada curva de vidro azul, na diagonal
    const Y = w.height(-1284, 1922) + 0.3;
    for (let i = 0; i < n; i++) {
      const p = C(i * L / n), q = C((i + 1) * L / n), l = Math.hypot(q[0] - p[0], q[1] - p[1]), f = F((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, -(q[1] - p[1]) / l, (q[0] - p[0]) / l), k = Y - f.at(0, 0, 0)[1];
      f.b(0, k - 1, -2, l, 11.4, 4, VIDRO); f.b(0, k + 10.4, -1.9, l + 0.1, 0.4, 4.3, WHT); f.b(0, k, 0.05, l, 3.9, 0.12, ESC); f.b(l / 2, k, 0.1, 0.1, 10.4, 0.14, 0x2b4a66); for (const y of [5.6, 7.2, 8.8]) f.b(0, k + y, 0.05, l, 0.08, 0.12, 0x2b4a66);
      f.b(0, k + 4, 2.6, l * 1.16, 0.85, 5.2, WHT); f.b(0, k + 3.92, 2.6, l, 0.1, 4.6, 0xd4d5d3); f.solido(0, l, -0.2, 0.2);
      if (i % 2) { f.c(0, k - 0.4, 4.2, 0.26, 4.4, 0xe6e7e6); f.solido(0, 0.5, 3.95, 4.45); } if (i > 2 && i < 8) portas(f, 0, l * 0.98, 3.1, k ? 0.16 : 0.15);
      if (i === 5) { f.b(0, k + 5.2, 0.12, 3.3, 5, 0.1, VIDRO); logoVS(S, f, 0, Y + 7.65 - f.at(0, 0, 0)[1], 0.24, 4.9, false); }
    } }
  // portaria da fachada Riachuelo/Marisa: torre de vidro no canto, brises brancos em balanço e a marquise cinza de colunas em V
  const g = F(-1168.5, 1955, 0, 1), y0 = g.at(0, 0, 0)[1];
  g.b(0, 0, 0.1, 17, 4.6, 0.2, ESC); g.b(0, 4.6, 0.15, 17, 4, 0.3, VIDRO); for (let i = -4; i <= 4; i++) g.b(i * 2.1, 4.6, 0.33, 0.1, 4, 0.1, 0x2b4a66); g.b(0, 6.6, 0.33, 17, 0.1, 0.1, 0x2b4a66);
  g.b(0, 8.6, -3.5, 17.4, 4.6, 8, CREME); g.b(0, 13.2, -3.5, 17.9, 0.4, 8.5, WHT); portas(g, 0, 13, 3.2, 0.25);
  g.b(-0.8, 4, 5.6, 16.4, 0.5, 11, CINZA); g.b(-7.5, 4, 13.6, 9, 0.5, 6.4, CINZA); for (const [a, d] of [[-7, 10.4], [5.4, 12.4], [-11.4, 16.2]]) { g.c(a, -0.5, d, 0.3, 4.6, 0x9ea3a6); g.solido(a, 0.6, d - 0.3, d + 0.3); }
  { const R = d => d < 10.6 ? 8.2 : 6 - (d - 10.6) * 0.86, E = d => d < 11 ? -8.4 : -8.4 - (d - 11) * 0.21;                                          // brises: viga diagonal com lâminas
    for (let d = 1.4; d < 30; d += 2.2) g.b((R(d) + E(d)) / 2, 9.3, d, Math.max(1.6, R(d) - E(d) + 0.8), 1.15, 0.16, WHT); barra(P, g.at(6.4, 9.5, 10.2), g.at(-11.6, 9.5, 31), 0.22, 0xe4e4e0); barra(P, g.at(-8.4, 9.5, 10.8), g.at(-12.6, 9.5, 31), 0.18, 0xe4e4e0); }
  { const D = [0.693, 0.721], f = F(-1163 + D[0] * 48, 1965 + D[1] * 48, -D[1], D[0]), X = t => t - 48;                                              // t = metros a partir da porta
    f.b(X(48), 4, 3.1, 96, 0.45, 6.2, CINZA); f.b(X(48), 3.85, 6.25, 96, 0.75, 0.16, 0x8f9498); f.b(X(20), 0, 0.1, 40, 4, 0.2, ESC); f.b(X(72), -0.4, 0.08, 63, 4.5, 0.12, BASE); for (let t = 2; t <= 40; t += 2.4) f.b(X(t), 0, 0.24, 0.1, 4, 0.1, 0x7d8488);
    f.b(X(21), 4.6, 0.12, 42, 3.2, 0.26, VIDRO); for (let t = 0; t <= 42; t += 3) f.b(X(t), 4.6, 0.3, 0.1, 3.2, 0.1, 0x2b4a66); f.b(X(21), 6.2, 0.3, 42, 0.1, 0.1, 0x2b4a66);
    for (const t of [5, 12.5, 20, 27.5, 35]) { for (const s of [-1, 1]) barra(P, f.at(X(t + s * 0.2), -0.4, 5.5), f.at(X(t + s * 2.9), 4, 5.5), 0.19, 0xa9aeb1); f.solido(X(t), 0.8, 5.1, 5.9); }                                                       // colunas em V
    for (let t = 43; t <= 95; t += 7.4) { f.b(X(t), -0.6, 5.5, 0.4, 4.7, 0.4, 0x4a4d52); f.solido(X(t), 0.4, 5.3, 5.7); } for (let t = 0; t < 96; t += 6) f.b(X(t + 3), 3.75, 3, 0.2, 0.25, 6, 0x55595e);
    f.b(X(21), 0.95, 4.2, 34, 0.07, 0.07, 0xa9aeb1); f.b(X(21), 0.5, 4.2, 34, 0.05, 0.05, 0xa9aeb1); for (let t = 4; t <= 38; t += 2) f.b(X(t), -0.3, 4.2, 0.07, 1.3, 0.07, 0xa9aeb1);                                                              // guarda-corpo
    for (const [t, a] of [[16, 0], [44, 0], [72, 0]]) proibido(F(-1163 + D[0] * t - D[1] * 6.9, 1965 + D[1] * t + D[0] * 6.9, D[0], D[1]), 0, 0);
    for (let t = 8; t < 92; t += 4) for (const [d, L, h, hex, e] of [[9.3, 4.1, 0.24, 0x5b5e64, -0.18], [11.7, 0.3, 0.36, (t / 4 | 0) % 2 ? 0xf0efe9 : 0xd8bf4a, -0.18]]) {   // faixa de embarque e meio-fio, acompanhando o chão
      const [p, q] = [t, t + 4].map(v => { const x = -1163 + D[0] * v - D[1] * d, z = 1965 + D[1] * v + D[0] * d; return [x, w.height(x, z) + 0.3 + e, z]; }), dy = (q[1] - p[1]) / 4;
      P.box([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], [D[0], dy, D[1]], [-D[1], 0, D[0]], 2.01, h, L / 2, hex); }
    for (let t = 46; t < 98; t += 7) { const x = -1163 + D[0] * t - D[1] * 18.3, z = 1965 + D[1] * t + D[0] * 18.3; palma(x, z, 8 + t % 3); P.box([x, w.height(x, z) - 0.2, z], [D[0], 0, D[1]], [-D[1], 0, D[0]], 3.52, 0.68, 0.9, WHT); P.box([x, w.height(x, z) - 0.15, z], [D[0], 0, D[1]], [-D[1], 0, D[0]], 3.52, 0.68, 0.75, 0x6f9a3c); } }   // palmeiras-imperiais no canteiro
  { const f = F(-1215, 1972.2, -0.024, 1);                                          // parede das lojas à esquerda da portaria
    f.b(-9, 0, 0.08, 81.6, 4.3, 0.12, BASE); f.b(-9, 4.3, 0.1, 81.6, 0.14, 0.2, 0xcf9a45); f.s('Barbaresco', 23, 7.3, 0.2, 6.4, 1.7, '#f4ecdb', '#1d1d20'); f.b(12.5, 5.5, 0.15, 5.4, 3.7, 0.25, 0xf3f1ec); f.s('FAST', 12.5, 7.5, 0.32, 4.4, 2.5, '#e07a95', '#ffffff');
    f.b(2, 6.2, 0.15, 5, 2, 0.2, 0x3a3b40); f.b(-9, 6.2, 0.15, 5, 2.3, 0.2, 0xc23a2e); f.b(-20, 6.2, 0.15, 3, 2.8, 0.2, 0x3a3b40);              // letreiros ilegíveis nas fotos: só as placas
    for (const a of [-1, 7, 15]) { const [x, , z] = f.at(a, 0, 3); f.c(a, 0, 3, 0.85, 0.95, 0xa9a59b); palma(x, z, 2.4); f.solido(a, 1.4, 2.3, 3.7); }
    const v = F(-1179.4, 1969.4, 0.71, 0.7); v.b(0, 0, 0.04, 10.4, 4.3, 0.12, BASE); v.b(0, 4.3, 0.06, 10.4, 0.14, 0.2, 0xcf9a45); v.b(0, 0.3, 0.1, 6.4, 3.4, 0.25, 0xd9d4c8); v.b(0, 0.5, 0.25, 5.8, 3, 0.1, 0xd8487c); v.b(-1.6, 0.9, 0.32, 1.6, 2, 0.06, 0xf0a3bb); for (const a of [-1.6, 0, 1.6]) v.b(a, 0.4, 0.7, 1.1, 0.7, 0.6, 0xf4f3ef);   // vitrine
    palma(-1184.8, 1976.4, 4.6); P.box([-1184.8, y0 - 0.3, 1976.4], [1, 0, 0], [0, 0, 1], 1.5, 0.85, 1.2, OC);
    const m = F(-1196, 1979.2, 0.6, 0.8); m.c(0, -0.2, 0, 0.09, 2.6, 0xd4d6d6); m.b(0, 2.4, 0, 1.7, 2.7, 0.3, 0xe8eaea); m.b(0, 2.65, 0.17, 1.45, 2.2, 0.04, 0xf2c230); m.b(0, 3, 0.2, 0.6, 1.1, 0.04, 0xa5512b);                                              // painel de propaganda
    m.c(3, -0.2, 0.6, 0.05, 2.6, 0xb9bdc0); P.box(m.at(3, 2.2, 0.66), [m.at(1, 0, 0)[0] - m.at(0, 0, 0)[0], 0, m.at(1, 0, 0)[2] - m.at(0, 0, 0)[2]], [Math.sin(m.ry), 0, Math.cos(m.ry)], 0.3, 0.6, 0.03, 0xf5c518); }
}

const quadro = (S, f, a, y, d, w, h, fn) => {                                      // desenho vazado na fachada: centro a, base y
  const c = document.createElement('canvas'), k = Math.min(1024 / Math.max(w, h), 90); c.width = Math.round(w * k); c.height = Math.round(h * k); fn(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide })); m.position.set(...f.at(a, y + h / 2, d)); m.rotation.y = f.ry; S.add(m); };
const letras = (g, x, W, H, y) => { g.font = `italic 900 ${H}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineWidth = H * 0.05; g.strokeStyle = g.fillStyle = '#0e6a45'; g.strokeText('ATACADÃO', x, y, W); g.fillText('ATACADÃO', x, y, W); };
// Atacadão: forma da foto da construtora (painel com o "A", marquise corrida, volume laranja à esquerda) e cores do Street View de ago/2025 (cinza, faixa laranja ondulada, letras verdes vazadas)
function atacadao(P, S, w, palmas) {
  const Q = [[-1170, 1645.8], [-1290.5, 1645.2], [-1293.1, 1774.4], [-1172.7, 1775.5]], T = 607.7, LJ = 0xe5583a, LE = 0xcc4a2f, CZ = 0x8f97a1, V = 0x26333b;   // cantos do prédio e cota do topo
  const face = i => { const p = Q[i], q = Q[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]), f = frente(P, S, w, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[1] - q[1]) / l, (q[0] - p[0]) / l); return [f, l, T - f.at(0, 0, 0)[1]]; };
  const faixa = (f, l, t, h, d = 0) => { f.b(0, t - h, d + 0.14, l + 0.5, h + 0.12, 0.28, LJ); for (let a = -l / 2 + 0.6; a < l / 2; a += 1.2) f.b(a, t - h + 0.05, d + 0.3, 0.28, h, 0.08, LE); };
  { const [f, l, t] = face(1), s = -19.8, B = 603 - f.at(0, 0, 0)[1];                                         // frente para o estacionamento; s = eixo da entrada
    faixa(f, l, t, 2.5); for (let a = -l / 2 + 7.5; a < l / 2; a += 7.5) if (Math.abs(a - s) > 15) f.b(a, -3, 0.1, 0.28, t + 0.5, 0.2, 0x7b838d);
    f.b(s, B + 0.6, 0.35, 29, t + 2 - B - 0.6, 0.7, 0xf0ead6);
    quadro(S, f, s, B + 0.9, 0.78, 28, 5, (g, W, H) => { const u = H / 5; g.fillStyle = '#d9482f'; g.beginPath(); for (const [x, y] of [[0.6, 4.7], [0.6, 4.15], [1.3, 4.15], [3.6, 0.2], [5.1, 0.2], [5.1, 4.15], [5.7, 4.15], [5.7, 4.7], [3.4, 4.7], [3.4, 4.15], [3.9, 4.15], [3.9, 3.2], [2.7, 3.2], [2.2, 4.15], [2.7, 4.15], [2.7, 4.7]]) g.lineTo(x * u, y * u); g.fill();
      g.fillStyle = '#0e6a45'; for (const y of [2.1, 2.65, 3.2]) { g.beginPath(); g.moveTo((0.2 + (3.2 - y) * 0.45) * u, (y + 0.36) * u); g.lineTo((0.45 + (3.2 - y) * 0.5) * u, y * u); g.lineTo(4 * u, y * u); g.lineTo(4 * u, (y + 0.36) * u); g.fill(); } letras(g, 17 * u, 21 * u, 3.6 * u, 4.1 * u); });
    f.b(20, B, 2.6, 88, 0.55, 5.2, 0xd9dadb); f.b(20, B - 0.08, 2.6, 87, 0.1, 5, 0xb9bcbe); f.b(s, B - 0.15, 3, 27, 0.8, 6, LJ);   // marquise corrida e o trecho laranja sobre a entrada
    f.b(18.6, -3, 0.06, 91, B + 3, 0.12, V); for (let a = -25; a <= 62; a += 3) f.b(a, -3, 0.16, 0.12, B + 3, 0.1, 0x5b636a); for (let a = -23.5; a <= 62; a += 7.6) { f.b(a, -3, 4.7, 0.5, B + 3, 0.5, 0xc9ccce); f.solido(a, 0.5, 4.45, 4.95); }
    for (const [a, L] of [[s, 11], [4, 6], [27, 6]]) { const y = w.height(f.at(a, 0, 3)[0], f.at(a, 0, 3)[2]) - f.at(0, 0, 0)[1]; f.b(a, y, 0.24, L, 3.1, 0.12, GLASS); f.b(a, y + 3.1, 0.28, L + 0.4, 0.4, 0.3, LJ); for (let i = 0; i <= L / 2; i++) f.b(a - L / 2 + i * 2, y, 0.34, 0.1, 3.1, 0.1, 0x4a4d52); }
    f.b(-55, -5, 2.5, 12.6, t + 2, 5, LJ); f.solido(-55, 12.6, 0, 5); f.b(-45.5, B - 1, 1.6, 6, 0.5, 3.2, LJ); { const [x, , z] = f.at(-52.5, 0, 6.6); palmas.push(x, w.height(x, z), z, 4.5); }   // volume cego laranja e a palmeira
    f.b(47, B + 0.75, 0.4, 9, 2.3, 0.5, 0x1f3fb0); f.b(47, B + 1, 0.68, 8.3, 1.8, 0.1, 0xf4f4f2); quadro(S, f, 47, B + 1, 0.78, 8, 1.8, (g, W, H) => { g.textAlign = 'left'; g.font = `900 ${H * 0.62}px Arial`; const m = g.measureText('blue').width, n = g.measureText('fit').width, x = (W - m - n) / 2; g.fillStyle = '#1b2fd0'; g.fillText('blue', x, H * 0.6); g.fillStyle = '#3a3b40'; g.fillText('fit', x + m, H * 0.6); g.font = `bold ${H * 0.18}px Arial`; g.textAlign = 'center'; g.fillText('A SUA ACADEMIA', W / 2, H * 0.88); }); }
  { const [f, l, t] = face(3); faixa(f, l, t, 2.5); quadro(S, f, l / 2 - 15, t - 3.1, 0.5, 26, 4.4, (g, W, H) => letras(g, W / 2, W * 0.96, H * 0.86, H * 0.86)); f.b(l / 2 - 12, 2.5, 0.4, 1.6, 0.9, 0.7, 0xd9dadb);   // fundos para a Av. Cidade Jardim: letras no canto norte
    const g = frente(P, S, w, -1170.4, 1738, 1, 0.02); for (let i = -3; i <= 3; i++) { g.b(i * 6, 1.1, 0.25, 3.6, 3.6, 0.2, 0xd8dadb); g.b(i * 6, 0.4, 0.5, 3.6, 0.6, 0.5, 0x2b2c30); } }   // docas
  { const [f, l, t] = face(0), h = 603.2 - f.at(0, 0, 0)[1]; faixa(f, l, t, 2.5);                                  // lado norte com o anexo baixo
    f.b(-25, -4, 3, 32.6, h + 4, 6, CZ); faixa({ b: (a, ...r) => f.b(a - 25, ...r) }, 32.6, h, 1.7, 6); for (const a of [-41.4, -8.6]) f.b(a, h - 1.7, 3, 0.3, 1.8, 6.4, LJ); f.solido(-25, 32.6, 0, 6); }
}
// lado norte do Vale Sul, junto ao Atacadão (satélite): a praça de alimentação abre para um terraço em leque com vigas brancas; ao lado, três blocos baixos e a Praça Jardim, pergolado de aço que leva à porta do canto
function pracaVS(P, S, w) {
  const f = frente(P, S, w, -1386.3, 1778.3, 0.0232, -1), OC = 0xd9952f, R = 11.5, p = (t, r) => [r * Math.cos(t), r * Math.sin(t)], n = 18;
  const arco = (r, y, h, e, hex, vao) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * Math.PI, [a, d] = p(t, r); if (vao && Math.abs(a) < vao) continue; const A = p(i / n * Math.PI, r), B = p((i + 1) / n * Math.PI, r), l = Math.hypot(A[0] - B[0], A[1] - B[1]) + e * 0.35, o = f.at(a, y, d), q = f.at(a + Math.cos(t), y, d + Math.sin(t)), u = [q[0] - o[0], 0, q[2] - o[2]]; P.box(o, u, [-u[2], 0, u[0]], e / 2, h, l / 2, hex); if (vao && y < 1) { const g = f.at(...[A[0], 0, A[1]]), k = f.at(B[0], 0, B[1]); w.addStaticWall(g[0], g[2], k[0], k[2]); } } };
  for (let d = 0.5; d < R; d++) f.b(0, -0.3, d, 2 * Math.sqrt(R * R - d * d), 0.07, 1, 0xcdbb9b);                 // piso claro
  f.b(0, -0.5, 0.1, 27, 6.2, 0.2, OC); f.b(0, 5.7, 0.14, 27, 0.35, 0.28, WHT); f.b(0, 0, 0.2, 13, 5, 0.12, 0x26333b); portas(f, 0, 8, 3.2, 0.26); for (const a of [-6.4, 6.4]) f.b(a, -0.3, 0.3, 0.5, 5.4, 0.4, WHT);
  arco(R, -0.5, 1.45, 0.35, OC, 3.2); arco(R, 0.95, 0.12, 0.5, WHT, 3.2); arco(R - 1, -0.3, 1.5, 1.1, 0x4f8a3c, 4.5); arco(R - 0.1, 4, 0.4, 0.35, WHT);
  for (const t of [0.12, 0.62, 1.12, 2.02, 2.52, 3.02]) { const [a, d] = p(t, R - 0.1); f.c(a, -0.3, d, 0.17, 4.3, WHT); f.solido(a, 0.4, d - 0.2, d + 0.2); }
  for (let i = 0; i <= 11; i++) { const t = 0.1 + i / 11 * (Math.PI - 0.2), A = p(t, 1.6), B = p(t, R + 1.1); barra(P, f.at(A[0], 5.5, A[1]), f.at(B[0], 4.35, B[1]), 0.17, WHT); }
  for (let d = 0.5; d < 5; d++) f.b(0, 4.95, d, 2 * Math.sqrt(25 - d * d), 0.08, 0.98, 0x8fb9cc);                 // vidro junto à parede
  for (const [a0, a1, D, h, teto] of [[-33.9, -13.4, 11.4, 4.7, 0xa9adb0], [-56.3, -34.1, 11.2, 4, 0xd8cdb4], [-77.4, -57.3, 11.6, 4.9, 0xf3f3f0], [17.8, 24.8, 11, 4, 0xd8cdb4]]) { const a = (a0 + a1) / 2, W = a1 - a0;
    f.b(a, -0.8, D / 2, W, h + 0.8, D, CREME); f.b(a, -0.8, D / 2 + 0.03, W + 0.12, 2.6, D, OC); f.b(a, h, D / 2, W + 0.5, 0.3, D + 0.5, teto); for (let i = 1; i < W / 5; i++) f.b(a0 + i * 5, 1.8, D + 0.04, 0.16, h - 1.8, 0.1, 0xe2d8c0); f.solido(a, W, 0, D); }
  const g = frente(P, S, w, -1301.2, 1780.35, 0.0232, -1), AC = 0x4a5057;
  g.b(0, -0.5, 0.1, 15.4, 5.6, 0.2, OC); g.b(0, 5.1, 0.14, 15.4, 0.35, 0.28, WHT); portas(g, 0, 8, 3.2, 0.26); g.b(0, 4, 2.8, 14.6, 0.45, 5.4, WHT); for (const a of [-6.6, 6.6]) { g.c(a, -0.3, 5, 0.2, 4.3, WHT); g.solido(a, 0.4, 4.8, 5.2); }
  for (const e of [1.1, 7.5]) { g.b(e, 3.9, 20.2, 0.25, 0.4, 20.8, AC); for (let i = 0; i < 5; i++) { const d = 10.2 + i * 5; g.b(e, -0.3, d, 0.25, 4.2, 0.25, AC); g.solido(e, 0.3, d - 0.15, d + 0.15); } } for (let i = 0; i <= 20; i++) g.b(4.3, 4.3, 9.9 + i * 1.03, 6.8, 0.22, 0.16, 0x9aa2a8);
  for (let i = 0; i < 4; i++) { g.b(8.4, -0.3, 12.7 + i * 5, 1, 0.6, 3.6, 0xb9a98a); g.b(8.4, 0.3, 12.7 + i * 5, 0.8, 0.7, 3.4, 0x4f8a3c); g.solido(8.4, 1, 10.9 + i * 5, 14.5 + i * 5); }
}
function valesul(P, S, w, palmas) {
  vsAndromeda(P, S, w, palmas);
  const F = (x, z, a, b) => frente(P, S, w, x, z, a, b), A = [0.719, 0.695];      // A = sentido da Av. Cidade Jardim
  // estacionamento da Av. Cidade Jardim: fileiras de coberturas azuis e a travessia com palmeiras até a entrada
  tendas(P, w, -1083, 1823, ...A, 12, 2, 5); tendas(P, w, -1061, 1815, ...A, 10, 1, 5); tendas(P, w, -1046, 1811, ...A, 4, 1, 5); tendas(P, w, -1095, 1772, ...A, 5, 2, 5);
  for (let i = 0; i < 7; i++) for (const s of [-3.4, 3.4]) { const t = i / 6, x = -1009 - 40 * t + A[0] * s, z = 1813 + 41 * t + A[1] * s; palmas.push(x, w.height(x, z) + 0.3, z, 4.5 + (i % 3)); P.box([x, w.height(x, z) + 0.2, z], [-0.7, 0, 0.72], [A[0], 0, A[1]], 2.4, 0.55, 0.6, 0x4f8a3c); }
  { const f = F(-1042, 1876, 1, -1); for (const a of [-6, -2, 2, 6]) for (const d of [0, 7]) { f.b(a, 0, d, 0.7, 5, 0.7, WHT); f.solido(a, 0.7, d - 0.35, d + 0.35); } f.b(0, 5, 3.5, 14, 0.8, 9, WHT); for (let i = -3; i <= 3; i++) f.b(i * 1.9, 5.8, 3.5, 0.3, 0.5, 9, 0xffffff); }   // pórtico branco da entrada
  { const f = F(-938, 1912, 0.7, -0.7); f.b(2, 0, -6, 9.6, 4.6, 13, 0xe9dfc8); f.b(2, 4.6, -6, 10.6, 0.5, 14, 0x55504a); for (const a of [-0.3, 4.3]) f.b(a, 0.7, 0.55, 3.8, 2.6, 0.15, 0x38505e); f.solido(2, 9.6, -12.5, 0.5); }   // prédio de canto sobre o jardim
  { const x = -905, z = 1904, y = w.height(x, z), n = [[0.72, -0.7], [0.7, 0.72]]; P.cyl([x, y, z], 1.15, 17, WHT); P.box([x, y + 17, z], [0.7, 0, 0.7], [-0.7, 0, 0.7], 1.7, 2.6, 1.7, RED); w.addStaticWall(x - 1, z, x + 1, z); w.addStaticWall(x, z - 1, x, z + 1);   // pilone da esquina
    for (const [a, b] of n) { const f = F(x, z, a, b); f.s('VALE SUL SHOPPING', 0, 9.5, 1.2, 12, 1.5, '#f6f5f1', '#26262a').rotation.z = Math.PI / 2; for (const [i, j] of [[0, 1.75], [-0.6, 1.15], [0.6, 1.15], [0, 0.55]]) f.b(i, 17.1 + j - 0.3, 1.72, 0.55, 0.55, 0.06, 0xffffff); } }
  totem(P, S, w, -1100, 1694, 0.7, -0.7, 'G5'); totem(P, S, w, -1279, 2069, -0.7, 0.7, 'G2'); totem(P, S, w, -1202, 2144, -0.7, 0.7);
  // as outras entradas do prédio
  pracaVS(P, S, w);
  { const f = F(-1062, 1998.1, 0.7, 0.716); f.b(0, 0, 0.2, 10, 3.4, 0.3, 0x1f2023); f.b(0, 3.4, 0.6, 11.4, 0.7, 1.2, WHT); for (const a of [-5.4, 0, 5.4]) f.b(a, 0, 0.7, 0.6, 3.4, 1.2, a ? WHT : 0xf5c518); for (let i = -5; i <= 5; i++) f.b(i, 3.55, 1.25, 0.5, 0.4, 0.05, i % 2 ? 0x2b2c30 : 0xf5c518); }   // rampa do estacionamento subterrâneo
  atacadao(P, S, w, palmas);
  // coberturas dos outros pátios
  tendas(P, w, -1186, 2012, 0, 1, 8, 2, 5); tendas(P, w, -1139, 2038, 0.7, -0.7, 2, 1, 4.6); tendas(P, w, -1131, 2045, 0.7, -0.7, 2, 1, 4.6); tendas(P, w, -1389, 1936, 0, 1, 4, 1, 5); tendas(P, w, -1398, 1921, 0, 1, 3, 1, 4);
  tendas(P, w, -1316, 1710.4, 1, 0, 1, 2, 5.5, 0xd5d8da); tendas(P, w, -1314, 1725.8, 1, 0, 2, 2, 5.5, 0xd5d8da); tendas(P, w, -1494, 1763, 1, 0, 6, 1, 5); tendas(P, w, -1487, 1790, 0, 1, 6, 1, 5); tendas(P, w, -1256, 2056, 1, 0, 3, 1, 6.5, WHT);
  // posto Shell da Andrômeda: duas coberturas amarelas com testeira vermelha, bombas e a conveniência
  for (const [x, z] of [[-1310, 2036], [-1323.2, 2031.9]]) { const f = F(x, z, -0.72, 0.7); f.b(0, 4.4, 0, 12, 0.9, 8, 0xf7c81e); f.b(0, 4.4, 0, 12.2, 0.3, 8.2, RED); f.b(0, 5.3, 0, 11.4, 0.1, 7.4, 0xe9e7e0); for (const a of [-3.6, 3.6]) { f.b(a, 0, 0, 0.45, 4.4, 0.45, WHT); f.b(a, -0.1, 0, 1.1, 0.3, 4, 0xb9b6ae); for (const d of [-1.2, 1.2]) { f.b(a, 0.2, d, 0.6, 1.7, 0.9, 0xf4f3f0); f.b(a, 1.4, d, 0.64, 0.5, 0.94, RED); } f.solido(a, 1.1, -2, 2); } f.s('SHELL', 0, 4.95, 4.12, 3, 0.7, '#f7c81e', '#c8232c'); }
  { const f = F(-1505, 1818, 0.7, -0.7); f.b(0, 0, 0, 9, 3, 8, 0xd8d2c4); f.b(0, 3, 0, 9.6, 0.25, 8.6, 0x9a9a98); f.b(0, 0, 4.05, 3, 2.4, 0.1, 0x8f979c); f.solido(0, 9, -4, 4); }   // pátio de serviço
  // Brescia: paredes vinho, faixa preta com o nome; coworking e revenda de carros
  for (const [x, z, a, b, L] of [[-1487, 1743.8, 0.682, 0.731, 18]]) { const f = F(x, z, a, b); f.b(0, 3.6, 0.35, L, 1.8, 0.7, 0x1f1f22); f.s('BRESCIA', 0, 4.5, 0.75, 9, 1.4, '#1f1f22', '#ffffff'); marquise(f, 6, 3, 3, 0x1f1f22, 2); }
  F(-1487.2, 1810, -1, 0).s('ESPAÇO COWORKING', 0, 5.8, 0.3, 11, 1, '#e9e2d2', '#3a3a3e');
  { const f = F(-1093.7, 2091.3, -0.709, -0.705); f.b(-10, 4.1, 0.6, 84, 0.8, 1.2, WHT); for (let i = -5; i <= 3; i++) f.b(i * 9.4 + 2, 3.6, 0.9, 3.2, 0.45, 1.8, RED); f.s('CAPITAL VEÍCULOS', 8, 4.5, 1.22, 9, 0.7, '#f6f5f1', '#c8232c'); }
  // abrigos de ônibus verdes
  for (const [x, z, a, b] of [[-1020, 1773, 0.7, -0.72], [-1246, 2116, -0.7, 0.71]]) { const f = F(x, z, a, b); f.b(0, 2.5, 0, 6, 0.14, 2.2, 0x1f5c46); f.b(0, 0.3, -0.9, 6, 2.2, 0.08, 0x7fa9a0); for (const e of [-2.8, 2.8]) f.b(e, 0, -0.9, 0.14, 2.5, 0.14, 0x1f5c46); f.b(0, 0.35, -0.4, 4, 0.12, 0.5, 0x1f5c46); }
}
function centervale(P, S, w, palmas) {
  const F = (x, z, a, b) => frente(P, S, w, x, z, a, b);
  { const f = F(-82.5, -65.9, -0.705, -0.709); marquise(f, 8, 3, 3.4, WHT, 2); portas(f, 0, 6, 3); }                                            // ligação garagem–shopping
  { const f = F(-107, 119.2, 1, 1); f.b(0, 4.6, 2.4, 26, 0.8, 4.8, 0xe9e1d2); for (let i = -3; i <= 3; i++) { f.b(i * 4, 0, 4.4, 0.8, 4.6, 0.8, 0xe4d9c6); f.solido(i * 4, 0.8, 4, 4.8); } f.b(0, 0.8, 0.12, 24, 3, 0.2, 0x38505e); portas(f, 5, 4, 3.2, 0.3); f.s('M', -9.5, 8.4, 0.25, 2.4, 2, '#e4d9c6', '#26262a'); }   // varanda do McDonald's
  { const f = F(-212.3, -82.2, 0.668, -0.744); f.b(-2, 3.2, 1.3, 84, 0.35, 2.6, WHT); f.b(-2, 2.9, 2.55, 84, 0.3, 0.12, RED); }                  // marquise dos fundos
  { const f = F(-246, -144.2, 0.686, 0.728); f.b(-6, 5.2, 0.3, 40, 2.4, 0.5, 0xf7c600); f.s('TOK&STOK', 0, 6.4, 0.6, 12, 1.9, '#f7c600', '#26262a'); marquise(f, 9, 3, 3.6, GRAF, 2); portas(f, 0, 7, 3.2); }
  F(-293.7, -93.7, 0.685, 0.728).s('VANGUARDA', 0, 6.4, 0.3, 11, 1.5, '#e6e4de', '#1c4fa0');
  tendas(P, w, -52, -127, 0.72, 0.69, 2, 1, 5, WHT);
  { const T = [0.7214, 0.6925], N = [0.6925, -0.7214], X = (u, v) => [-166.3 + u * T[0] + v * N[0], -140.6 + u * T[1] + v * N[1]];                     // saída da Rua Viena: faixa de pedestres no recuo, cobertura única e palmeiras (Street View)
    { const [x, z] = X(61, 66.5), f = F(x, z, N[0], N[1]); f.b(0, 3.75, -4.4, 40, 0.3, 7, 0xe3e4e0); f.b(0, 3.6, -1, 40, 0.5, 0.2, 0xc9cbc8); }
    for (const [u, v] of [[69, 74], [49.5, 73], [88, 73]]) { const [x, z] = X(u, v); palmas.push(x, w.height(x, z) + 0.3, z, 6); } }
  totem(P, S, w, -66.5, -147.5, 0.69, -0.72); totem(P, S, w, -161, 136.5, -0.7, 0.7); totem(P, S, w, 48, -9, 0.7, 0.7); totem(P, S, w, -309, -143.5, -0.7, -0.7);
  for (let i = 0; i < 4; i++) { const f = F(-200 + i * 6, 78 + i * 6, -0.7, 0.7); f.b(0, 6, 0, 3, 1.6, 3, 0xb9bdc0); f.b(0, 7.6, 0, 2, 0.25, 2, 0x55575c); }                       // torres de resfriamento na casa de máquinas
}
function logoCol(S, f, a, y, d, l) {                                               // COLINAS SHOPPING roxo com a bola laranja no I
  const c = document.createElement('canvas'); c.width = 1024; c.height = 560; const g = c.getContext('2d');
  g.fillStyle = '#f6f5f1'; g.fillRect(0, 0, 1024, 560); g.fillStyle = '#4a3f8c'; g.textAlign = 'center'; g.font = 'bold 230px "Trebuchet MS", sans-serif'; g.fillText('COLINAS', 512, 350, 920);
  g.fillStyle = '#d9583b'; g.beginPath(); g.arc(520, 120, 44, 0, 7); g.fill(); g.font = 'bold 84px "Trebuchet MS", sans-serif'; g.fillText('SHOPPING', 735, 465, 440);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(l, l * 0.547), new THREE.MeshLambertMaterial({ map: t })); m.position.set(...f.at(a, y, d)); m.rotation.y = f.ry; S.add(m);
}
function colHotel(P, S, F, w, palma) {                                             // Golden Tulip: torre de 9 andares sobre a base, colada ao shopping
  const BG = 0xdcb98a, JAN = 0x3c4048, y0 = 11.5, h = 3.05;
  for (const [x, z, a, b] of [[-3027, 401.5, -0.72, -0.69], [-3012, 414.5, 0.72, 0.69]]) {   // lados compridos: 8 colunas de janela com guarda-corpo branco entre pilares bege
    const f = F(x, z, a, b), k = F(-3027, 401.5, -0.72, -0.69).at(0, 0, 0)[1] - f.at(0, 0, 0)[1];
    for (let i = 0; i < 8; i++) { const c = -13.6 + i * 3.9; f.b(c + 1.8, k + y0 - 0.2, 0.25, 1.1, h * 9 + 0.2, 0.7, BG); for (let j = 0; j < 9; j++) { f.b(c, k + y0 + j * h + 1.25, 0.08, 1.9, 1.55, 0.16, JAN); f.b(c, k + y0 + j * h, 0.12, 2, 1.2, 0.24, 0xf7f5ef); } }
    f.b(0, k + y0 + h * 9, -0.2, 32.6, 1.5, 1.6, 0xf5f0e4);
  }
  for (const [x, z, a, b, n] of [[-3030.5, 419.5, -0.66, 0.75, 1], [-3008.5, 396.5, 0.66, -0.75, 0]]) {   // empenas cegas com o rasgo das janelinhas
    const f = F(x, z, a, b), k = F(-3027, 401.5, -0.72, -0.69).at(0, 0, 0)[1] - f.at(0, 0, 0)[1];
    f.b(4.7, k + y0, 0.25, 9.4, h * 9, 0.7, 0xf3efe6); f.b(-0.7, k + y0, 0.2, 1.5, h * 9, 0.5, 0xb58f63); for (let j = 0; j < 9; j++) f.b(-0.7, k + y0 + j * h + 1, 0.4, 1.1, 1.3, 0.2, JAN); f.b(0, k + y0 + h * 9, -0.2, 20.4, 1.5, 1.6, 0xf5f0e4);
    if (n) { [...'GOLDEN TULIP'].forEach((c, i) => c > ' ' && f.s(c, 5, k + y0 + h * 9 - 2 - i * 1.75, 0.64, 1.5, 1.6, '#f3efe6', '#24508a')); f.b(-7.6, k + y0 + h * 9 - 1.6, 0.8, 2.2, 2.8, 0.2, 0x24508a); }
  }
  const f = F(-3027, 401.5, -0.72, -0.69), yt = y0 + h * 9 + 1.5;
  f.b(-3, yt, -9, 15, 4.6, 9, 0xf1ebdf); f.b(1.2, yt + 0.2, -4.4, 6, 4.8, 0.3, 0x24508a); f.s('GOLDEN', 1.2, yt + 2.3, -4.2, 5, 1.1, '#24508a', '#ffffff'); f.s('TULIP', 1.2, yt + 1.1, -4.2, 4, 1.1, '#24508a', '#ffffff'); f.b(1.2, yt + 3.2, -4.2, 1, 1.1, 0.1, 0xf0b23c);   // casa de máquinas e o letreiro azul
  f.b(9, -1, 2.7, 14, 12.2, 5.5, 0xf1ece0); f.b(9, 11.2, 2.7, 14.3, 0.4, 5.8, WHT); f.solido(9, 14, 0, 5.4); for (const a of [-12, -4]) { f.b(a, 3, 0.9, 3.4, 0.35, 1.7, 0x2f6fa8); f.b(a, 2.7, 1.7, 3.4, 0.5, 0.15, 0x245a8c); f.b(a, 0.8, 0.1, 2.6, 2, 0.15, ESC); }   // base avançada e toldos azuis
  const c = F(-3030.5, 419.5, -0.66, 0.75);                                         // Cassiano e a cobertura de embarque
  c.b(1, -0.6, 2.7, 22, 6.8, 5.4, 0xf4f2ec); c.b(1, 0, 5.45, 21, 3.6, 0.14, 0x4b3d33); for (let i = -5; i <= 5; i++) c.b(1 + i * 2.05, 0, 5.56, 0.12, 3.6, 0.12, 0xd8cfc0); portas(c, -3, 4, 3, 5.6); c.s('Cassiano', 8.6, 5, 5.45, 5, 1.2, '#f4f2ec', '#c8322c'); c.solido(1, 22, 0, 5.4);
  c.b(-5, 4.5, 11, 13, 0.8, 11.2, WHT); c.b(-5, 4.4, 11, 12.2, 0.12, 10.4, 0xd9b98a); for (const a of [-10.5, 0.5]) for (const d of [6.5, 16]) { c.c(a, -0.6, d, 0.22, 5.2, 0xd9dcdc); c.solido(a, 0.4, d - 0.2, d + 0.2); }
}
function colRestaurantes(P, S, F, w, palma) {                                      // Coco Bambu na esquina, Vasto na ala da Av. Maj. Miguel Naked
  const BR = 0x6a4636, VD = 0x23262b, TJ = 0xa9664a, faixa = (f, a, d, l, t) => { f.b(a, 3.3, d - t / 2, l, 2.9, t, BR); for (let y = 3.75; y < 6; y += 0.5) f.b(a, y, d + 0.02, l, 0.06, 0.06, 0x553628); f.b(a, 6.2, d - t / 2, l + 0.2, 0.2, t + 0.2, 0x3a2a22); };
  { const f = F(-2821, 696.5, -0.726, 0.688); faixa(f, -0.5, 1.5, 25, 3); f.b(-0.5, -0.8, 0.1, 25, 4.1, 0.3, VD); for (let i = -8; i <= 8; i++) f.b(i * 1.45 - 0.5, 0, 0.3, 0.1, 3.3, 0.1, 0x50555c); portas(f, -6, 4, 2.9, 0.35);
    f.b(-6, 2.9, 2, 9, 0.6, 3.4, 0x1a1b1e); f.s('VASTO', -8, 4.75, 1.62, 4.6, 1.3, '#6a4636', '#f4f2ee'); f.b(-9, 6.3, -5, 8, 1.8, 6, 0x37322f); f.b(6.4, -0.8, 2.6, 8, 1.7, 1.7, 0x77716a); f.b(6.4, 0.9, 2.6, 7.6, 0.4, 1.3, 0x5b8c34); f.solido(6.4, 8, 1.8, 3.4); }
  { const f = F(-2790, 691, 0.78, 0.625); faixa(f, 0.5, 3, 37, 4); f.b(0.5, -0.8, 1.2, 36, 4.1, 2.6, VD); for (let i = -12; i <= 12; i++) f.b(i * 1.45 + 0.5, 0, 2.55, 0.1, 3.3, 0.1, 0x50555c); f.s('COCO BAMBU', -11, 4.75, 3.12, 8, 1.3, '#6a4636', '#f0b21e'); f.solido(0.5, 36, 0, 2.5);
    for (let i = -3; i <= 3; i++) { const [x, , z] = f.at(i * 5.4 + 1, 0, 6.4); palma(x, z, 2.6 + (i + 3) % 2 * 0.6); f.b(i * 5.4 + 1, -0.6, 6.4, 2.2, 0.75, 1.4, 0x4f8030); } }
  { const f = F(-2808, 706.7, -0.1, 1);                                             // pórtico da esquina: pilares de tijolo, vidro com o nome, marquise e escada
    for (const a of [-5.3, 5.3]) { f.b(a, -1, -1.9, 3.1, 10.8, 6.8, TJ); for (let y = 0.6; y < 9.6; y += 0.9) f.b(a, y, -1.9, 3.14, 0.05, 6.84, 0x8c5038); f.solido(a, 3.1, 0, 1.5); }
    f.b(0, 4.4, -0.2, 7.6, 5.2, 1.4, 0x3f5262); for (const a of [-2.5, 0, 2.5]) f.b(a, 4.4, 0.52, 0.1, 5.2, 0.08, ESC); f.b(0, 6.6, 0.52, 7.6, 0.1, 0.08, ESC); f.b(0, 9.6, -1.9, 14, 0.35, 7.2, 0x2e2a28); f.s('COCO BAMBU', 0, 8.5, 0.62, 6.8, 1.2, '#2c3a46', '#f0b21e');
    f.b(0, 3.9, 1.9, 8.6, 0.55, 4.4, 0x2e2825); f.b(0, -0.8, -0.1, 7.6, 1.25, 0.5, 0x6d625a); f.b(0, 0.45, 0.1, 7.2, 3.3, 0.2, 0x2b3138); for (let i = -3; i <= 3; i++) f.b(i * 1.15, 0.45, 0.24, 0.1, 3.3, 0.1, 0x6b7178);
    for (let i = 0; i < 3; i++) f.b(0, -0.8, 1.1 + i * 0.55, 7.4, 1.25 - i * 0.15, 1.8, 0x8b7a6c); for (const a of [-3.4, 3.4]) f.c(a, 0, 2.8, 0.05, 1.1, 0x2b2b2e);
    f.b(-5.2, -0.4, 2.9, 1.7, 3, 0.25, 0x6b3f2a); f.s('COCO BAMBU', -5.2, 1.7, 3.05, 1.5, 0.35, '#6b3f2a', '#f0b21e'); for (const s of [-1, 1]) { f.b(s * 9.4, -0.8, 1, 4.6, 1.7, 2, 0x77716a); f.b(s * 9.4, 0.9, 1, 4.2, 0.4, 1.6, 0x5b8c34); f.b(s * 8.8, 1.3, 1, 1.4, 1.5, 1.4, 0x47752c); f.solido(s * 9.4, 4.6, 0, 2); } }
  { const f = F(-2829, 661.5, -0.68, 0.73); f.b(0, 3.2, 0.1, 19, 1.1, 0.16, ESC); f.b(0, 4.5, 0.2, 21, 0.25, 0.4, 0xc9cac8); f.b(-5, 1.2, 0.1, 3, 0.5, 0.12, 0xb23a34); }   // prédio branco ao lado: janela em fita
}
function colPatio(P, w) {                                                          // pátio de serviço um andar abaixo: muro de arrimo com cerca-viva na borda, docas, galpão e o prédio branco da ponta
  const [A, B, , D0] = FOSSO, L = Math.hypot(B[0] - A[0], B[1] - A[1]), W = Math.hypot(D0[0] - A[0], D0[1] - A[1]), u = [(B[0] - A[0]) / L, 0, (B[1] - A[1]) / L], v = [u[2], 0, -u[0]], Y0 = 565.5;
  const X = (a, b) => [A[0] + u[0] * a + v[0] * b, A[1] + u[2] * a + v[2] * b], Y = a => { const [x, z] = X(a, -5.5); return w.height(x, z) + 0.3; }, bx = (a, b, y, l, h, d, c) => { const [x, z] = X(a, b); P.box([x, y, z], u, v, l / 2, h, d / 2, c); };
  w.cut.fosA.value.set(A[0], A[1], u[0], u[2]); w.cut.fosB.value.set(L, W); w.fosso = { X, L, W };
  bx(L / 2, W / 2, Y0 - 0.3, L, 0.3, W, 0x6f7276);
  for (let i = 0; i < 15; i++) { const l = L / 15, a = (i + 0.5) * l, y = Y(a); bx(a, 0.15, Y0 - 0.4, l + 0.02, y - Y0 + 0.75, 0.3, 0xd9d5ca); if (a < 40.5 || a > 47) { bx(a, 0.95, y - 0.1, l + 0.02, 1.35, 1.2, i % 2 ? 0x4c7d2c : 0x568a32); bx(a, 0.95, y + 1.15, l * 0.7, 0.22, 0.8, i % 3 ? 0x5f9638 : 0xc9b040); bx(a, 0.95, Y0, l + 0.02, y - Y0 - 0.1, 1.2, 0xcfcabd); } }   // arrimo, floreira e cerca-viva com flor amarela
  bx(0.15, 3.6, Y0 - 0.4, 0.3, Y(0) - Y0 + 1.3, 7, 0xe9e2d0);
  { const y = Y(44); bx(43.8, 6.6, Y0, 5.6, y - Y0 + 1.1, 11.4, 0x8b6b52); bx(43.8, 6.6, y + 1.1, 5.9, 0.18, 11.7, 0x9b7a5e); for (const a of [42.6, 45]) bx(a, 6.6, y + 1.28, 0.9, 0.12, 10.6, 0xf4f1e8); bx(43.8, 0.4, y - 0.2, 5.6, 1.5, 0.5, 0xb9b6ae); }   // galpão com as duas claraboias
  bx(21, 20.6, Y0 + 4.4, 38, 0.35, 5.6, 0x4a4e54); bx(21, 17.8, Y0 + 4.2, 38, 0.8, 0.25, 0xf1ede2); for (let i = 0; i < 7; i++) { bx(5 + i * 5.4, 23.1, Y0 + 0.9, 3.4, 3, 0.2, 0x5d646b); bx(5 + i * 5.4, 22.6, Y0, 4, 0.9, 1, 0xa9a69e); }   // marquise e portas das docas
  for (const [a, b, l, c] of [[9, 13, 6.5, 0xf4f3ef], [17, 13.5, 6, 0xe9e9e4], [30, 14, 7, 0xf4f3ef]]) { bx(a, b, Y0 + 0.75, l, 2.6, 2.3, c); bx(a + l / 2 + 0.95, b, Y0 + 0.5, 1.7, 2, 2.1, 0x3b6ea5); for (const e of [-l * 0.3, l / 2 + 0.9]) bx(a + e, b, Y0, 0.9, 0.9, 2.2, 0x1d1f22); }   // caminhões
  for (const [a, b, c] of [[6, 4, 0x2f6b46], [8.4, 4, 0x2f6b46], [33, 5, 0xb5643c], [50, 6, 0x5d646b]]) bx(a, b, Y0, 1.9, 1.3, 1.5, c);
  { const y = Y(63); bx(63.2, 1.6, Y0 - 0.5, 10.6, y - Y0 + 5.7, 7.6, 0xf0eee6); bx(61.4, 7.8, Y0 - 0.5, 7, y - Y0 + 5.7, 5.4, 0xf0eee6); bx(63.2, 1.6, y + 5.2, 11, 0.3, 8, 0xfaf9f4); bx(63.2, -2.25, y + 0.1, 3, 2.6, 0.12, 0x8d9092); const c = [[57.9, -2.2], [68.5, -2.2], [68.5, 5.4], [57.9, 5.4]].map(p => X(...p)); for (let i = 0; i < 4; i++) w.addStaticWall(...c[i], ...c[(i + 1) % 4]); }   // prédio branco
  w.addStaticWall(...X(-0.2, 0), ...X(58, 0)); w.addStaticWall(...X(0, 0), ...X(0, 7));
}
function colinas(P, S, w, palmas) {
  const F = (x, z, a, b) => frente(P, S, w, x, z, a, b), palma = (x, z, h) => palmas.push(x, w.height(x, z) + 0.3, z, h), VERDE = 0x3f6b2c;
  { const f = F(-2995.1, 457.7, -0.71, 0.704); f.b(0, -0.5, 1.6, 13, 8.5, 3.2, 0xd9d6cc); f.b(0, 0, 3.25, 7, 4.4, 0.1, GRAF); portas(f, 0, 6, 3.4, 3.4); f.b(4.4, 5.6, 3.25, 1.5, 1.5, 0.1, 0xf4f3f0); f.solido(0, 13, 0, 3.2); f.b(-22, 5.4, 0.08, 18, 1.5, 0.15, 0x3d5566); }   // entrada da Av. Maj. Miguel Naked e a janela em fita
  { const f = F(-2975.2, 477.7, -0.71, 0.704); f.b(0, -0.5, 4, 12, 4.4, 8, 0x5b6a74); f.b(0, 3.9, 4, 13, 2.8, 9, WHT); for (const a of [-5.8, 0, 5.8]) f.b(a, -0.5, 8.05, 0.45, 4.4, 0.45, 0xf2eee2); f.b(0, 0, 8.02, 11, 3.7, 0.1, 0xf3dca2); portas(f, 0, 5, 3, 8.15); f.solido(0, 12, 0, 8); }   // pavilhão branco iluminado
  { const f = F(-2855, 584.3, 0.74, 0.67), g = F(-2878, 583, -0.68, 0.735);                       // base da torre: parede verde dos dois lados
    f.b(-6.6, -1, 0.15, 16, 9.2, 0.4, VERDE); for (let i = 0; i < 14; i++) f.b(-13.6 + (i * 5.3) % 14, 0.8 + (i * 2.3) % 6.4, 0.34, 2.6, 1, 0.14, [0x55852f, 0x2f5525, 0x6f8f35][i % 3]);
    f.b(8, -0.5, 2.6, 13, 9.4, 5.2, 0xf0e9d6); f.b(8, 4.9, 5.25, 8, 2.7, 0.14, 0x4b4a3e); for (let i = -2; i <= 2; i++) f.b(8 + i * 1.9, 4.9, 5.35, 0.1, 2.7, 0.08, 0xd9c98e); f.b(8, 3.5, 6.2, 11.5, 0.8, 3.2, 0xe9efe4); f.b(8, 0, 5.25, 9.4, 3.3, 0.12, ESC); portas(f, 8, 6, 3.1, 5.36); f.s('A', 4.4, 3.92, 7.82, 0.7, 0.7, '#e9efe4', '#3f4a42'); f.solido(8, 13, 0, 5.2);
    for (let i = 0; i < 9; i++) f.b(2.4 + i * 1.4, 8.1 - (i * 7 % 3) * 0.35, 5.2, 1.45, 1.3 + (i * 7 % 3) * 0.35, 0.5, i % 2 ? VERDE : 0x55852f);                                            // entrada A, com a planta pendente no alto
    g.b(0, -1, 0.15, 34.6, 8.4, 0.4, VERDE); for (let i = 0; i < 26; i++) g.b(-16 + (i * 7.3) % 32, 0.4 + (i * 1.9) % 6, 0.34, 2.8, 1, 0.14, [0x55852f, 0x2f5525, 0x6b3b34, 0x6f8f35][i % 4]);
    g.b(-1.5, -0.5, 0.6, 9.6, 5, 0.9, 0x4d6272); g.b(-1.5, 4.4, 3.4, 13, 1.5, 6.8, 0xdfe3e4); for (const a of [-6.6, 3.6]) { g.b(a, -0.6, 5.6, 1.1, 5, 1.1, 0xe0cfae); g.solido(a, 1.1, 5.1, 6.1); } portas(g, -1.5, 6, 3.2, 1.15);   // pórtico dos escritórios
    g.s('COLINAS', 11.4, 5, 0.5, 9, 1.7, '#3f6b2c', '#ffffff'); g.s('GREEN TOWER', 13, 3.5, 0.5, 5.6, 0.8, '#3f6b2c', '#ffffff'); g.b(-1.5, -0.55, 9.5, 34, 0.4, 0.3, WHT); }
  F(-2831, 566.2, 0.7, 0.716).s('Pão de Açúcar', 0, 9, 0.25, 11, 1.7, '#f1ece0', '#3a3a3c');
  colPatio(P, w); colHotel(P, S, F, w, palma); colRestaurantes(P, S, F, w, palma);
  { const f = F(-2995, 398.2, -0.66, -0.75);                                        // entrada virada para o estacionamento do hotel: marquise creme, vitrines, janela em fita e a garagem elevada
    f.b(0, -0.2, 0.1, 15.6, 3.8, 0.24, ESC); f.b(-0.5, 3.6, 2.6, 14.6, 0.95, 5.2, 0xefe6d2); f.b(-7.4, -0.3, 2.6, 0.5, 3.9, 5, 0xe9dfc8); f.solido(-7.4, 0.5, 0.1, 5); for (const a of [0.6, 3.4]) { f.b(a, -0.3, 4.6, 0.4, 3.9, 0.4, 0xe9dfc8); f.solido(a, 0.4, 4.4, 4.8); } portas(f, -3.2, 6, 3.1, 0.3); for (const [a, c] of [[2, 0xd9b27a], [4, 0xb8543f], [6, 0xe8dcc6]]) f.b(a, 0.5, 0.26, 1.6, 2.3, 0.08, c);
    f.b(0.6, 8.6, 0.1, 6, 1.9, 0.18, 0x2f3439); for (const a of [-1.4, 2.6]) f.b(a, 8.6, 0.2, 0.14, 1.9, 0.1, 0xd9d2c0);
    f.b(0.3, 15.6, -8.2, 14.6, 7.4, 15, 0x595c60); for (const y of [17.3, 20.9]) f.b(0.3, y, -8.2, 15.2, 2.1, 15.6, 0xf1ece0); for (const a of [-7.1, 0.3, 7.7]) f.b(a, 15.4, -0.5, 0.5, 6, 0.5, 0xf1ece0); f.b(0, -0.28, 3.6, 15.6, 0.36, 7, 0xd9d6cc); }
  for (let i = 0; i < 14; i++) { const x = -3045 + 3 * i * 0.99, z = 340 + 3.2 * i, y = w.height(x, z) + 0.3; P.box([x, y + 2.8, z], [0.68, 0, 0.733], [-0.733, 0, 0.68], 2.25, 0.18, 1.3, 0xf4f3ee); if (i % 2) P.cyl([x, y - 0.3, z], 0.08, 3.1, 0xc9cdcd); }   // passarela coberta entre as vagas até a faixa de pedestres
  { const X = -2956.3, Z = 529.4, SE = F(-2950, 536, 0.7, 0.7), O = F(-2964, 528, -1, 0), yt = w.height(-2950, 541) + 0.3 + 22;                                       // caixa d'água: venezianas nas faces estreitas e o letreiro de três lados no alto
    for (const [f, l] of [[SE, 3.8], [O, 4.4]]) { f.b(0, 0.6, 0.08, l, 15, 0.16, 0x8d9092); for (let y = 0.9; y < 15.4; y += 0.55) f.b(0, y, 0.2, l, 0.2, 0.18, 0xb9bcbd); f.b(0, 18.4, 0.06, l, 1.9, 0.14, 0x2c2e32); }
    for (const [a, b] of [[-0.32, 0.95], [0.98, -0.2], [-0.58, -0.82]]) { const f = F(X + a * 3.1, Z + b * 3.1, a, b), k = yt - f.at(0, 0, 0)[1]; f.b(0, k, 0, 11.6, 6.6, 0.3, 0xf6f5f1); logoCol(S, f, 0, k + 3.3, 0.2, 11.4); for (const e of [-5, 0, 5]) f.b(e, k - 1.6, -0.2, 0.25, 2, 0.25, 0x6d7074); } }
  { const f = F(-2897.2, 614.5, -0.49, 0.87); for (const a of [-4, 4]) f.b(a, -0.6, 0, 0.3, 5.2, 0.3, 0x23352c); f.b(0, 4.4, 0, 8.3, 0.25, 0.3, 0x23352c); f.b(0, 3.2, 0, 7.2, 0.75, 0.12, 0x26282c); f.s('Entrada de Veículos', 0, 3.6, 0.09, 5, 0.55, '#26282c', '#e8d9a8'); for (const a of [-3.2, 3.2]) f.b(a, 3.4, 0.09, 0.4, 0.4, 0.05, 0xf0b23c);   // portão da Av. Maj. Miguel Naked
    f.b(-6.6, 1, 0.3, 3.4, 1.2, 0.08, 0x26282c); f.s('ACESSO EXCLUSIVO DE VEÍCULOS', -6.6, 1.6, 0.36, 3.2, 0.4, '#26282c', '#ffffff'); }
  for (const [hw, ...q] of JARDIM) for (let i = 0; i + 3 < q.length; i += 2) {       // guia branca e cerca-viva dos canteiros (a grama vem do mapa)
    const [ax, az, bx, bz] = q.slice(i, i + 4), L = Math.hypot(bx - ax, bz - az); if (L < 1) continue;
    for (let n = Math.ceil(L / 4), j = 0; j < n; j++) { const p = [0, 1].map(e => { const t = (j + e) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; return [x, w.height(x, z) + 0.3, z]; }), u = [(bx - ax) / L, (p[1][1] - p[0][1]) * n / L, (bz - az) / L], v = [-u[2], 0, u[0]], m = p[0].map((c, k) => (c + p[1][k]) / 2);
      for (const s of [-1, 1]) P.box([m[0] + v[0] * hw * s, m[1] - 0.1, m[2] + v[2] * hw * s], u, v, L / n / 2 + 0.1, 0.32, 0.12, 0xf0eee8); if (hw < 2.5) P.box([m[0], m[1] + 0.1, m[2]], u, v, L / n / 2, 0.75, 0.6, 0x4c7d2c); }
  }
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, x = -2846.1 + Math.cos(a) * 3.6, z = 643.1 + Math.sin(a) * 3.6; P.box([x, w.height(x, z) + 0.2, z], [-Math.sin(a), 0, Math.cos(a)], [Math.cos(a), 0, Math.sin(a)], 0.75, 0.32, 0.12, 0xf0eee8); } palma(-2846.1, 643.1, 3); palma(-2966.1, 513.8, 5); palma(-2942.2, 541.2, 3); palma(-2912.5, 555.7, 4);   // rotatória
  for (const t of [5, 11, 17, 23, 73, 82]) palma(-3019 + 0.704 * t - 3.6, 434 + 0.71 * t + 3.5, 4.5 + t % 3); for (const [x, z] of [[-2879, 631.5], [-2870, 643.5], [-2888.5, 604], [-2876.5, 617.5]]) palma(x, z, 2);   // palmeiras dos canteiros
  for (const [x, z] of [[-3079, 233], [-3190, 288], [-2789, 522]]) { const f = F(x, z, 0.7, -0.7); f.b(0, 0, 0, 1.2, 4.2, 0.3, 0x26282c); f.b(0, 3, 0.17, 0.8, 0.8, 0.04, WHT); f.solido(0, 1.2, -0.15, 0.15); }   // placa preta dos acessos
}
function oriente(P, S, w, palmas) {                                                // prédios e fachadas: oriente.js
  tendas(P, w, -1625, 3795, 1, 0, 6, 1, 8.4, WHT); tendas(P, w, -1625, 3822, 1, 0, 6, 1, 8.4, WHT); tendas(P, w, -1784, 3869, 1, 0, 2, 1, 5, 0x8f979c); tendas(P, w, -1770, 3865, 1, 0, 2, 1, 5, 0x8f979c);
  for (let z = 3872; z < 4080; z += 13) palmas.push(-1558.5, w.height(-1558.5, z) + 0.2, z, 5 + z % 3);
}
function faro(P, S, w) {
  const F = (x, z, a, b) => frente(P, S, w, x, z, a, b);
  { const f = F(-620.8, -2043.1, -0.987, 0.158); f.b(0, 3.4, 0.4, 9, 2.6, 0.8, GRAF); f.s('FARO', 0, 5.2, 0.83, 4, 1, '#3a3b40', '#ffffff'); f.s('SHOPPING', 0, 4.2, 0.83, 5, 0.8, '#3a3b40', '#ffffff'); f.b(0, 0, 0.1, 8, 3.4, 0.2, 0x2b2c30); f.b(-4.7, 0, 0.5, 0.6, 6.4, 1, 0x9c2a34); f.b(0, 6.4, 1.6, 9.6, 0.2, 3.6, 0xcfd2cc); }   // entrada da Rua Sete de Setembro
}
function madrid(P, S, w) {
  const T = 0xc9713f;
  for (const [x, z, a, b, L] of [[-6272, 482.6, -0.412, -0.911, 66], [-6326, 480, 1, 0.016, 44]]) {                                                       // Madrid: galeria do bloco em L, tijolo e vidro sob testeira grafite
    const f = frente(P, S, w, x, z, a, b), n = Math.round(L / 8); f.b(0, 5.8, 1.6, L, 1.5, 3.2, 0x33363b); f.b(0, 0, 0.12, L - 1, 5.6, 0.2, 0x56748a);
    for (let i = 0; i <= n; i++) { const e = (i / n - 0.5) * (L - 1); f.b(e, 0, 3, 0.35, 5.8, 0.35, 0x33363b); f.solido(e, 0.35, 2.8, 3.2); if (i < n && i % 2) f.b(e + 4, 0, 0.35, 4, 5.7, 0.4, T); else if (i < n) portas(f, e + 4, 3, 2.8, 0.3); } }
}

export function addTerrenos(scene, world) {
  for (const [k, fn, x, z] of [['VS', valesul, -1230, 1850], ['CV', centervale, -150, 0], ['COL', colinas, -2950, 450], ['JO', oriente, -1700, 4050], [null, faro, -620, -2043], [null, madrid, -6290, 480]]) {
    const P = parts(), S = new THREE.Group(), palmas = [];
    if (k) { cercas(scene, world, P, k); for (const g of D[k].g) cancela(scene, P, S, world, k, g); }
    fn(P, S, world, palmas); S.add(P.done()); if (palmas.length) S.add(buildPalms(palmas));
    scene.add(perto(S, x, world.height(x, z), z, 1300));
  }
}
