// Linha Verde: estações, VLPs, faixas, juntas da placa de concreto, postes e ponte, das fotos da prefeitura e do satélite.
// O piso vem dos chunks e as posições de web/data/linhaverde.json (tools/linhaverde.py).
import * as THREE from './three.js';
import { toon } from './materials.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';

const CINZA = 0x9da1a4, ESC = 0x26282b, MAD = 0x9a4a2c, INOX = 0xc3c8cb, PRATA = 0xc4c9ce, VIDRO = 0x23292f, VERDE = 0x46d04a, LED = 0xf0f3f4;

// quadro de base p (eixo u ao longo, v à direita, inclinação k): b(ao longo, y, través, comprimento, altura, espessura, cor)
const base = (P, p, u, k = 0) => {
  const l = Math.hypot(1, k), U = [u[0] / l, k / l, u[1] / l], v = [-u[1], 0, u[0]], up = [-u[0] * k / l, 1 / l, -u[1] * k / l], at = (a, y, t) => [p[0] + U[0] * a + v[0] * t + up[0] * y, p[1] + U[1] * a + up[1] * y, p[2] + U[2] * a + v[2] * t + up[2] * y];
  return { at, u, v, b: (a, y, t, c, h, e, hex) => P.box(at(a, y, t), U, v, c / 2, h, e / 2, hex, up), c: (a, y, t, r, h, hex) => P.cyl(at(a, y, t), r, h, hex) };
};
const quadro = (S, w, h, fn, pos, ry, vaza) => {
  const cv = document.createElement('canvas'), e = Math.min(1024 / Math.max(w, h), 140); cv.width = Math.round(w * e); cv.height = Math.round(h * e); fn(cv.getContext('2d'), cv.width, cv.height);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), toon(vaza ? { map: t, transparent: true, depthWrite: false } : { map: t })); m.position.set(...pos); m.rotation.y = ry; S.add(m);
};
const escreve = (c, t, x, y, tam, cor, peso = 'bold', max) => { c.fillStyle = cor; c.font = `${peso} ${tam}px Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y, max); };
const folha = (c, x, y, s) => { c.fillStyle = '#46d04a'; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + s * 0.2, y + s, x + s, y + s); c.quadraticCurveTo(x + s, y, x, y); c.fill(); };

function estacao(S, world, [nome, x, y, z, ux, uz, L, W, k]) {
  const P = parts(), f = base(P, [x, y, z], [ux, uz], k), H = 3.7, m = W / 2;
  // pórticos cinza das duas pontas: dois pilares em lâminas e a viga com o nome
  for (const e of [-1, 1]) {
    const a = e * (L / 2 - 0.45);
    for (const t of [-1, 1]) { f.b(a, 0, t * (m - 0.28), 0.9, H + 0.75, 0.5, CINZA); for (const i of [1, 2]) f.b(a - e * (0.45 + i * 0.3), 0, t * (m - 0.12), 0.12, H + 0.75, 0.2, CINZA); }
    f.b(a, H, 0, 0.9, 0.75 + 0.02, W, CINZA); f.b(a, H - 0.02, 0, 0.92, 0.04, W, 0x7f8386);
    quadro(S, Math.min(W - 0.7, 3.4), 0.72, (c, w, h) => { escreve(c, 'ESTAÇÃO', w / 2, h * 0.27, h * 0.36, '#2a2c2e', 'normal'); escreve(c, nome, w / 2, h * 0.7, h * 0.42, '#1d1f21', 'bold', w * 0.98); }, f.at(a + e * 0.47, H + 0.38, 0), Math.atan2(ux * e, uz * e), true);
    // rampa com corrimão duplo de inox
    for (const t of [-1, 1]) { f.b(e * (L / 2 + 1.1), 0.78, t * (m - 0.12), 2.3, 0.05, 0.05, INOX); f.b(e * (L / 2 + 1.1), 0.5, t * (m - 0.12), 2.3, 0.05, 0.05, INOX); for (const o of [0.1, 1.1, 2.2]) f.b(e * (L / 2 + o), -0.3, t * (m - 0.12), 0.05, 1.12, 0.05, INOX); }
  }
  // cobertura: laje plana de borda preta, forro claro, células solares; aba inclinada sobre os ônibus
  const C = L - 2; f.b(0, H + 0.02, 0, C, 0.22, W, ESC); f.b(0, H - 0.05, 0, C - 0.2, 0.06, W - 0.2, 0xd9dbd8);
  const n = Math.round(C / 2.4); for (let i = 0; i < n; i++) { const a = (i + 0.5 - n / 2) * C / n; f.b(a, H + 0.24, 0, C / n - 0.25, 0.04, W - 0.8, 0x24344c); f.b(a - C / n / 2, H + 0.24, 0, 0.06, 0.06, W, 0xe6e8e6); }
  for (const t of [-1, 1]) { f.b(0, H + 0.12, t * (m + 0.45), C, 0.07, 0.95, ESC); f.b(0, H - 0.12, t * (m + 0.02), C, 0.3, 0.08, 0x34373a); for (let i = 0; i <= n; i++) f.b((i - n / 2) * C / n, H + 0.02, t * (m + 0.45), 0.07, 0.1, 0.95, 0x34373a); }
  // painéis amadeirados altos, alternados dos dois lados, pilares pretos entre eles
  const q = Math.max(2, Math.round(L / 6)), pn = [];
  for (let i = 0; i < q; i++) { const a = (i + 0.5 - q / 2) * (L - 3) / q, t = i % 2 ? 1 : -1; f.b(a, 0, t * (m - 0.12), 1.7, H + 0.62, 0.2, MAD); for (let j = 1; j < 8; j++) f.b(a, j * 0.5, t * (m - 0.12), 1.72, 0.025, 0.22, 0x7c3a22); pn.push([a, t]); f.b(a, 0, -t * (m - 0.3), 0.14, H, 0.14, ESC); }
  // guarda-corpo de vidro e inox, aberto nas portas do ônibus
  for (const t of [-1, 1]) for (let i = 0; i < q; i++) { const a = (i - q / 2) * (L - 3) / q + (L - 3) / q * 0.5 + (pn[i][1] === t ? 1.75 : -0.1), l = 1.7; if (Math.abs(a) + l / 2 > L / 2 - 1.2) continue;
    f.b(a, 0.12, t * (m - 0.12), l, 0.75, 0.03, 0x9fc4bb); f.b(a, 0.95, t * (m - 0.12), l + 0.1, 0.05, 0.06, INOX); for (const o of [-0.5, 0.5]) f.b(a + o * l, 0, t * (m - 0.12), 0.05, 0.98, 0.05, INOX); }
  // bancos de madeira, mapa e televisores
  for (const a of [-L / 5, L / 5]) { f.b(a, 0.42, 0, 2.2, 0.07, 0.42, 0xb0703f); for (const o of [-0.85, 0.85]) f.b(a + o, 0, 0, 0.08, 0.42, 0.36, ESC); }
  f.b(0, 0, 0, 1.3, 2.1, 0.12, 0x3a3d40); for (const e of [-1, 1]) quadro(S, 1.15, 1.5, (c, w, h) => { c.fillStyle = '#f3f5f2'; c.fillRect(0, 0, w, h); c.fillStyle = '#2f9e3a'; c.fillRect(0, 0, w, h * 0.16); escreve(c, 'Linha Verde', w / 2, h * 0.08, h * 0.09, '#ffffff'); c.strokeStyle = '#2f9e3a'; c.lineWidth = w * 0.03; c.beginPath(); for (let i = 0; i < 12; i++) c.lineTo(w * (0.25 + 0.045 * i), h * (0.92 - 0.06 * i)); c.stroke(); for (let i = 0; i < 12; i++) { c.fillStyle = '#1d1f21'; c.beginPath(); c.arc(w * (0.25 + 0.045 * i), h * (0.92 - 0.06 * i), w * 0.022, 0, 7); c.fill(); } }, f.at(0, 1.15, e * 0.075), Math.atan2(f.v[0] * e, f.v[2] * e));
  for (const a of [-L / 2 + 3.4, L / 2 - 3.4]) { f.b(a, 2.55, 0, 0.1, 0.6, 1, ESC); f.b(a, 3.1, 0, 0.05, 0.6, 0.05, ESC); }
  for (const [a, t] of pn) { const q1 = [-0.85, 0.85].map(o => f.at(a + o, 0, t * (m - 0.12))); world.addStaticWall(q1[0][0], q1[0][2], q1[1][0], q1[1][2]); }
  for (const e of [-1, 1]) for (const t of [-1, 1]) { const q1 = [m - 0.55, m].map(o => f.at(e * (L / 2 - 0.45), 0, t * o)); world.addStaticWall(q1[0][0], q1[0][2], q1[1][0], q1[1][2]); }
  S.add(P.done());
}

// VLP BYD/Marcopolo de 21,9 m: dois carros prateados de janela preta, sanfona clara, friso verde no teto
function vlp(S, world, q) {
  const P = parts(), [A, M, B] = [0, 3, 6].map(i => q.slice(i, i + 3));
  for (const [p0, p1, frente] of [[M, B, true], [A, M, false]]) {
    const L0 = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]), u = [(p1[0] - p0[0]) / L0, (p1[2] - p0[2]) / L0], f = base(P, p0.map((v, i) => (v + p1[i]) / 2), u, (p1[1] - p0[1]) / L0), L = L0 - 0.75, d = frente ? 0.35 : -0.35, s = frente ? 1 : -1, W = 2.55;
    f.b(d, 0.32, 0, L, 0.8, W, PRATA); f.b(d, 1.1, 0, L - 0.04, 1.72, W - 0.05, VIDRO); f.b(d, 2.8, 0, L - 0.1, 0.2, W - 0.04, PRATA); f.b(d, 3, 0, L - 0.5, 0.26, W - 0.35, 0x54585d); f.b(d, 3.24, 0, L - 3, 0.12, W - 0.9, 0x6b7076);
    for (const t of [-1, 1]) {
      f.b(d, 2.93, t * (W / 2 - 0.02), L - 0.3, 0.06, 0.05, VERDE);
      for (const a of frente ? [L / 2 - 2.6, -L / 2 + 1.7] : [L / 2 - 2.6, -L / 2 + 2.6]) { f.b(d + a, 0.02, t * (W / 2 - 0.12), 1, 0.96, 0.27, 0x17181a); f.b(d + a, 0.32, t * (W / 2 + 0.02), 0.34, 0.34, 0.03, 0xa9aeb2); }
      for (const a of frente ? [L / 2 - 0.95, 0.4] : [1.6, -L / 2 + 4.4]) { f.b(d + a, 0.36, t * (W / 2 - 0.005), 1.2, 2.3, 0.03, 0x24282d); for (const o of [-0.62, 0, 0.62]) f.b(d + a + o, 0.36, t * W / 2, 0.05, 2.3, 0.05, PRATA); }
      quadro(S, 4.6, 1.5, (c, w, h) => { if (frente) { folha(c, w * 0.02, h * 0.3, h * 0.4); escreve(c, '100%', w * 0.42, h * 0.32, h * 0.4, '#46d04a'); escreve(c, 'elétrico', w * 0.42, h * 0.72, h * 0.34, '#46d04a', 'normal'); } else { folha(c, w * 0.02, h * 0.28, h * 0.42); escreve(c, 'LinhaVerde', w * 0.56, h * 0.52, h * 0.4, '#f2f5f2', 'bold', w * 0.74); } }, f.at(d + (frente ? -2 : -1), 1.95, t * (W / 2 + 0.02)), Math.atan2(f.v[0] * t, f.v[2] * t), true);
    }
    const c = d + s * L / 2;                                                        // frente (ou traseira) escura e arredondada em degraus
    f.b(c + s * 0.1, 0.36, 0, 0.24, 0.72, W - 0.16, PRATA); f.b(c + s * 0.08, 1.05, 0, 0.2, 1.85, W - 0.2, VIDRO); f.b(c - s * 0.1, 2.85, 0, 0.36, 0.3, W - 0.3, 0x2c2f33); f.b(c + s * 0.21, 0.98, 0, 0.04, 0.05, W - 0.5, VERDE);
    for (const t of [-1, 1]) f.b(c + s * 0.21, 0.72, t * 0.98, 0.06, 0.16, 0.34, frente ? LED : 0xc22a26);
    if (frente) quadro(S, 1.9, 0.3, (g, w, h) => { g.fillStyle = '#0b0c0d'; g.fillRect(0, 0, w, h); escreve(g, 'LINHA VERDE', w / 2, h * 0.54, h * 0.78, '#f7f3d8', 'bold', w * 0.92); }, f.at(c + s * 0.2, 2.62, 0), Math.atan2(u[0], u[1]));
    const k = [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]].map(([a, t]) => f.at(d + a, 0, t)); for (let i = 0; i < 4; i++) world.addStaticWall(k[i][0], k[i][2], k[(i + 1) % 4][0], k[(i + 1) % 4][2]);
  }
  { const L0 = Math.hypot(B[0] - A[0], B[2] - A[2]), f = base(P, M, [(B[0] - A[0]) / L0, (B[2] - A[2]) / L0], (B[1] - A[1]) / L0); for (let i = -2; i <= 2; i++) f.b(i * 0.17, 0.5, 0, 0.1, 2.62, 2.4, 0xd5d8da); f.b(0, 0.55, 0, 0.8, 2.5, 2.26, 0x9ea2a6); }
  S.add(P.done());
}

const chapas = (Q, cor, fator) => {                                                 // quadriláteros pintados sobre o piso
  const v = [], n = [], ix = []; Q.forEach((q, i) => { v.push(...q); for (let j = 0; j < 4; j++) n.push(0, 1, 0); const o = i * 4, up = (q[5] - q[2]) * (q[6] - q[0]) - (q[3] - q[0]) * (q[8] - q[2]) >= 0; ix.push(...(up ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2])); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, toon({ color: cor, polygonOffset: true, polygonOffsetFactor: fator, polygonOffsetUnits: fator * 2 })); m.receiveShadow = true; return m;
};

export async function addLinhaVerde(scene, world) {
  const D = await (await fetch('data/linhaverde.json')).json(), lod = (x, y, z, d, fn) => { const S = new THREE.Group(); fn(S); scene.add(perto(S, x, y, z, d)); };
  for (const e of D.est) lod(e[1], e[2], e[3], 700, S => estacao(S, world, e));
  for (const q of D.bus) lod(q[3], q[4], q[5], 700, S => vlp(S, world, q));
  // o resto agrupado de 400 em 400 m, para sumir ao longe
  const G = new Map(), por = (n, i, o) => { for (const q of D[n]) { const k = `${Math.floor(q[i] / 400)}_${Math.floor(q[o] / 400)}`; if (!G.has(k)) G.set(k, { zebra: [], junta: [], poste: [], sinal: [] }); G.get(k)[n].push(q); } };
  for (const n of ['zebra', 'junta', 'poste', 'sinal']) por(n, 0, 2);
  for (const g of G.values()) { const a = [...g.junta, ...g.zebra, ...g.poste, ...g.sinal], c = [0, 1, 2].map(i => a.reduce((s, q) => s + q[i], 0) / a.length);
    lod(...c, 900, S => {
      if (g.junta.length) S.add(chapas(g.junta, 0x8f8d86, -1)); if (g.zebra.length) S.add(chapas(g.zebra, 0xf2f2ee, -2)); const P = parts();
      for (const [x, y, z, nx, nz] of g.poste) { P.cyl([x, y, z], 0.09, 8.4, INOX); P.box([x + nx * 0.8, y + 8.3, z + nz * 0.8], [nx, 0, nz], [-nz, 0, nx], 0.85, 0.08, 0.04, INOX); P.box([x + nx * 1.9, y + 8.28, z + nz * 1.9], [nx, 0, nz], [-nz, 0, nx], 0.42, 0.1, 0.15, 0xdfe3e4); }
      for (const [x, y, z, nx, nz] of g.sinal) { P.cyl([x, y, z], 0.07, 3.1, 0x3a3d40); P.box([x, y + 2.3, z], [nx, 0, nz], [-nz, 0, nx], 0.12, 0.95, 0.16, 0x1b1c1e); [0xd23a30, 0xe8b730, 0x37b24a].forEach((h, i) => P.box([x + nx * 0.13, y + 3.02 - i * 0.29, z + nz * 0.13], [nx, 0, nz], [-nz, 0, nx], 0.03, 0.18, 0.09, h)); }
      S.add(P.done()); }); }
  // ponte do córrego Senhorinha: laje, vigas, pilares e guarda-corpo
  lod(D.tab[0], D.tab[1], D.tab[2], 900, S => { const P = parts(), t = D.tab, n = t.length / 3;
    for (let i = 0; i + 1 < n; i++) { const a = t.slice(i * 3, i * 3 + 3), b = t.slice(i * 3 + 3, i * 3 + 6), l = Math.hypot(b[0] - a[0], b[2] - a[2]), f = base(P, a.map((v, j) => (v + b[j]) / 2), [(b[0] - a[0]) / l, (b[2] - a[2]) / l], (b[1] - a[1]) / l); f.b(0, -0.45, 0, l + 0.02, 0.35, 18.8, 0xbdbab2); for (const o of [-7, -2.4, 2.4, 7]) f.b(0, -1.2, o, l + 0.02, 0.8, 0.6, 0xaeaba3); }
    for (const [x, y, z, y1] of D.pilar) P.cyl([x, y, z], 0.55, y1 - y, 0xb4b1a9);
    D.guarda.forEach((q, j) => { for (let i = 0; i + 5 < q.length; i += 3) { const a = q.slice(i, i + 3), b = q.slice(i + 3, i + 6), l = Math.hypot(b[0] - a[0], b[2] - a[2]), f = base(P, a.map((v, o) => (v + b[o]) / 2), [(b[0] - a[0]) / l, (b[2] - a[2]) / l], (b[1] - a[1]) / l);
      if (j === 2) { f.b(0, 0, 0, l + 0.02, 0.18, 0.5, 0xcfccc4); continue; } f.b(0, -0.05, 0, l + 0.02, 0.35, 0.25, 0xcfccc4); for (const y of [0.6, 0.85, 1.1]) f.b(0, y, 0, l + 0.02, 0.05, 0.05, INOX); f.b(0, 0.3, 0, 0.07, 0.85, 0.07, INOX); world.addStaticWall(a[0], a[2], b[0], b[2]); } });
    S.add(P.done()); });
}
