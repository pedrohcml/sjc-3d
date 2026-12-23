// Shopping Jardim Oriente, Shibata, Cobasi, Red Fit e Estação Coronel: fachadas, letreiros, marquises e jardim, das fotos de fachada e do satélite.
// A massa dos prédios e o piso em volta vêm dos chunks (tools/oriente.py). Letreiro ilegível na foto fica sem texto.
import * as THREE from './three.js';
import { toon } from './materials.js';
import { parts } from './buildings.js';
import { frente, portas, perto } from './shoppings.js';
import { buildPalms } from './world.js';

const VM = 0xd3202c, CINZA = 0xb4b8bc, LAR = 0xd08a2e, ROXO = 0x7d3f78, ESC = 0x51484a, BR = 0xf4f4f1, VID = 0x35454f, BEGE = 0xd9cfbd, TERRA = 0xb8643e, TEAL = 0x18857f, AZUL = '#1f3f95';
const css = h => '#' + h.toString(16).padStart(6, '0');

// ---- desenhos em textura
const PASSARO = [['#d8242f', [[0.38, 0.86], [0.04, 0.78], [0.1, 0.7], [0, 0.65], [0.28, 0.47], [0.55, 0.5], [0.54, 0.73]]], ['#b21c28', [[0.54, 0.73], [0.82, 1], [0.77, 0.86], [0.72, 0.53], [0.34, 0.27], [0.28, 0.47], [0.55, 0.5]]], ['#d8242f', [[0.28, 0.47], [0.34, 0.27], [0.26, 0]]], ['#7a1420', [[0.82, 1], [1, 0.93], [0.77, 0.86]]]];
const passaro = (c, x, y, s) => { for (const [cor, P] of PASSARO) { c.fillStyle = cor; c.beginPath(); P.forEach(([a, b], i) => c[i ? 'lineTo' : 'moveTo'](x + a * s, y + (1 - b) * s)); c.fill(); } };   // tsuru de origami
const texto = (c, t, x, y, tam, cor, peso = 'bold', max) => { c.fillStyle = cor; c.font = `${peso} ${tam}px "Arial Narrow", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y, max); };
const nome = (c, W, H, x, y, l, cor = '#f6f6f4') => { texto(c, 'SHOPPING', x, y, l * 0.115, cor); texto(c, 'JARDIM ORIENTE', x, y + l * 0.13, l * 0.15, cor, 'bold', l); };
const shibata = (c, x, y, h, cor = AZUL) => {                                       // disco vermelho com o S de três fios
  c.fillStyle = '#d3202c'; c.beginPath(); c.arc(x + h / 2, y + h / 2, h / 2, 0, 7); c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = h * 0.055;
  for (const d of [-0.1, 0, 0.1]) { c.beginPath(); c.moveTo(x + h * (0.68 + d), y + h * 0.1); c.bezierCurveTo(x + h * (0.2 + d), y + h * 0.2, x + h * (0.8 + d), y + h * 0.75, x + h * (0.3 + d), y + h * 0.9); c.stroke(); }
  c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = cor; c.font = `bold ${h * 0.56}px Arial, sans-serif`; c.fillText('SHIBATA', x + h * 1.18, y + h * 0.36); c.font = `bold ${h * 0.3}px Arial, sans-serif`; c.fillText('supermercados', x + h * 1.2, y + h * 0.8);
};
const dourado = (c, W, H) => {                                                      // painel de gomos dourados: losangos deitados com luz em cima e sombra embaixo
  c.fillStyle = '#c9b36c'; c.fillRect(0, 0, W, H); const h = H / 7, w = h * 2.6;
  for (let j = -1; j < 8; j++) for (let i = -1; i < W / w + 1; i++) { const x = i * w + (j % 2 ? w / 2 : 0), y = j * h, t = (cor, ...p) => { c.fillStyle = cor; c.beginPath(); p.forEach(([a, b], k) => c[k ? 'lineTo' : 'moveTo'](x + a * w, y + b * h)); c.fill(); };
    t('#eadfae', [0, 0.5], [0.62, 0], [1, 0.5]); t('#d8c587', [0, 0.5], [1, 0.5], [0.62, 0.78]); t('#94813f', [0, 0.5], [0.62, 0.78], [0.5, 1.02]); t('#7d6c33', [0.62, 0.78], [1, 0.5], [0.5, 1.02]); }
};
const mosaico = (c, W, H) => {                                                      // losangos gigantes em três vermelhos
  const k = ['#d8202c', '#8c2136', '#4c2036', '#b01c2c'], s = H * 0.62;
  for (let i = -2; i < W / s + 2; i++) for (let j = -2; j < 5; j++) { const x = (i + (j % 2 ? 0.5 : 0)) * s * 1.15, y = j * s * 0.5; c.fillStyle = k[((i * 3 + j * 5) % 4 + 4) % 4]; c.beginPath(); c.moveTo(x, y); c.lineTo(x + s * 0.575, y + s * 0.5); c.lineTo(x, y + s); c.lineTo(x - s * 0.575, y + s * 0.5); c.fill(); }
};
const tijolo = (c, W, H) => { c.fillStyle = '#c9a88c'; c.fillRect(0, 0, W, H); for (let j = 0; j < H / 8; j++) for (let i = -1; i < W / 22; i++) { c.fillStyle = ['#a8643f', '#b5764f', '#9a5836', '#bf8058'][(i * 7 + j * 13 & 0xff) % 4]; c.fillRect(i * 22 + (j % 2) * 11, j * 8, 20, 6.4); } };
const bichos = (c, W, H) => { c.fillStyle = '#18857f'; c.fillRect(0, 0, W, H); const k = ['#7cc142', '#f28c28', '#f4f4f1', '#1f3f95', '#4fc0b0', '#f6cf3a']; for (let i = 0; i < W / 40; i++) { const x = i * 40 + 22, y = H * (0.5 + 0.16 * Math.sin(i * 2.4)); c.fillStyle = k[i % 6]; c.beginPath(); c.ellipse(x, y, 13, H * 0.24, 0.5 * Math.sin(i * 5), 0, 7); c.fill(); if (i % 3 === 0) { c.fillStyle = '#23262b'; c.beginPath(); c.arc(x + 14, y - 6, 8, 0, 7); c.fill(); c.fillRect(x + 6, y, 16, H * 0.2); } } };   // folhas, flores e bichos coloridos da Cobasi

export function addOriente(scene, world) {
  const P = parts(), S = new THREE.Group(), palmas = [], F = (x, z, a, b) => frente(P, S, world, x, z, a, b), y0 = (x, z) => world.height(x, z) + 0.12;
  const arte = (f, a, y, d, w, h, fn, vaza) => {                                    // quadro desenhado: centro a, base y, afastado d da parede
    const cv = document.createElement('canvas'), k = Math.min(1024 / Math.max(w, h), 90); cv.width = Math.round(w * k); cv.height = Math.round(h * k); fn(cv.getContext('2d'), cv.width, cv.height);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), toon(vaza ? { map: t, alphaTest: 0.4, side: THREE.DoubleSide } : { map: t }));
    m.position.set(...f.at(a, y + h / 2, d)); m.rotation.y = f.ry; m.receiveShadow = true; S.add(m); };
  const placa = (f, a, y, d, w, h, bg, fn) => { f.b(a, y, d, w, h, 0.3, bg); arte(f, a, y, d + 0.17, w, h, (c, W, H) => { c.fillStyle = css(bg); c.fillRect(0, 0, W, H); fn(c, W, H); }); };
  const ave = (f, a, y, d, s) => arte(f, a, y, d, s, s, (c, W) => passaro(c, 2, 2, W - 4), true);
  const vitrine = (f, a, w, h, d = 0.12) => { f.b(a, 0.1, d, w, h, 0.1, 0x9db8c2); f.b(a, 0.1, d + 0.03, w * 0.96, h * 0.5, 0.1, 0x7d8f96); for (const e of [-0.5, 0, 0.5]) f.b(a + e * w, 0, d + 0.08, 0.1, h + 0.1, 0.1, BR); f.b(a, h, d + 0.06, w, 0.14, 0.12, BR); };

  // ---------------- frente norte: âncoras, faixa escura recuada e pilares claros
  { const f = F(-1748, 3886.75, -0.049, -0.999), L = 91.5;                            // a > 0: rumo oeste
    f.b(0, 4.6, 1.1, L, 1.1, 2.2, ESC); f.b(0, 4.45, 1.1, L - 0.3, 0.16, 2, BR); f.b(0, 0, 0.1, L, 4.5, 0.12, 0xdccfae); f.b(0, 0, 0.17, L, 0.35, 0.08, 0x8d8478);
    for (let i = -7; i <= 7; i++) { f.b(i * 6.4, 0, 1.75, 0.3, 4.5, 0.3, BR); f.b(i * 6.4, 0, 0.2, 0.25, 4.5, 0.12, 0xc4b795); }
    const s = -42; [[0, 5.4, 1.9, 0x1f3f95, (c, W, H) => shibata(c, W * 0.05, H * 0.17, H * 0.66, '#ffffff')],
      [10, 6, 2.2, 0xf0e63a, (c, W, H) => { c.fillStyle = '#1c4f9c'; c.fillRect(0, 0, W, H * 0.16); texto(c, 'PERNAMBUCANAS', W / 2, H * 0.6, H * 0.36, '#1c5fa8', 'bold', W * 0.94); }],
      [27, 5.2, 3, 0xd3202c, (c, W, H) => { c.fillStyle = '#ffffff'; for (const y of [0.24, 0.72]) c.fillRect(0, H * y, W, H * 0.05); texto(c, 'americanas', W / 2, H * 0.49, H * 0.32, '#ffffff', 'bold', W * 0.94); }],
      [36, 5, 2.6, 0x1c3f86, (c, W, H) => { c.fillStyle = '#d3202c'; c.fillRect(0, 0, W * 0.32, H); texto(c, 'Di Gaspi', W / 2, H * 0.52, H * 0.5, '#ffffff', 'bold', W * 0.94); }],
      [45, 3.4, 2.6, 0x3a3b40, (c, W, H) => ['#7cc142', '#f28c28', '#d0408c', '#2f8fd8'].forEach((k, i) => { c.fillStyle = k; c.beginPath(); c.arc(W * (0.24 + 0.17 * i), H * (0.45 + 0.12 * (i % 2)), H * 0.2, 0, 7); c.fill(); })]].forEach(([a, w, h, bg, fn]) => placa(f, s + a, 7.5, 0.16, w, h, bg, fn));
    for (let i = 0; i < 14; i++) { const r = 1.55 + (i % 2) * 0.14; const y = -1.5 + i * 3 / 13; f.b(s + 18.6, 8.7 + y, 0.2, 2 * Math.sqrt(Math.max(0.2, r * r - y * y)), 0.24, 0.3, 0x1c1c1e); }
    arte(f, s + 18.6, 7.7, 0.37, 2.4, 2, (c, W, H) => { c.fillStyle = '#1c1c1e'; c.fillRect(0, 0, W, H); texto(c, 'C&A', W / 2, H * 0.52, H * 0.55, '#ffffff', 'bold', W * 0.94); });
    for (const x of [-1705.8, -1720.8]) palmas.push(x, y0(x, 3883.5), 3882.4, 5.5); }
  // ---------------- entrada principal: parede de losangos vermelhos em diagonal e marquise branca sobre a pista de embarque
  { const f = F(-1688.5, 3896.25, 0.656, -0.754), L = 35.6;                          // a < 0: rumo sudeste
    f.b(0, 0, 0.16, L, 7.6, 0.3, 0x5e2036); arte(f, 0, 0.05, 0.33, L - 0.3, 7.4, mosaico);
    f.b(1.5, 0, 0.34, 15, 4.3, 0.1, 0x6e5a3c); f.b(1.5, 0.05, 0.37, 14.6, 4.1, 0.08, 0xe9b65a); portas(f, 1.5, 7, 3.4, 0.45); for (const a of [-4.4, 7.4]) vitrine(f, a, 3.4, 3.4, 0.45); f.b(1.5, 4.2, 0.45, 15, 0.3, 0.3, BR);
    f.b(1.5, 4.6, 5, 20, 1, 8.6, 0xe6e7e8); f.b(1.5, 4.5, 5, 19.2, 0.12, 7.8, 0xf2d9a0); f.b(1.5, 5.6, 5, 19.4, 0.12, 8, BR);
    for (const a of [-6.3, 9.3]) for (const d of [3, 7.8]) { f.c(a, 0, d, 0.38, 4.5, 0xdedfe0); f.solido(a, 0.7, d - 0.35, d + 0.35); }
    f.solido(1.5, L, 0, 0.35); }
  // ---------------- lado leste: canto com o tsuru, painel dourado e caixa cor de terra
  { const f = F(-1671.25, 3953, 1, -0.024);                                           // a > 0: rumo norte
    f.b(31.5, 0, 0.1, 18.6, 9, 0.2, 0xa9a596); for (let i = -4; i <= 4; i++) f.b(31.5 + i * 2.2, 0, 0.21, 0.05, 9, 0.02, 0xc3bfb0); for (const y of [3, 6]) f.b(31.5, y, 0.21, 18.6, 0.05, 0.02, 0xc3bfb0);
    ave(f, 32, 3.7, 0.3, 4.6); arte(f, 32, 1.7, 0.3, 6.6, 1.9, (c, W, H) => nome(c, W, H, W / 2, H * 0.28, W * 0.95), true);
    f.b(8, 0, 0.3, 28, 9, 0.6, 0x5f4d4a); arte(f, 8, 0.3, 0.62, 26, 7.6, dourado); for (let i = 0; i < 6; i++) { const a = -2 + i * 4; f.c(a, 0, 1.3, 0.38, 0.9, BR); for (const [y, r] of [[0.9, 0.4], [1.3, 0.62], [1.75, 0.45], [2.15, 0.22]]) f.c(a, y, 1.3, r, 0.42, 0x5d9c3c); }
    f.b(-22.5, 0, 1.3, 32, 6.8, 2.6, TERRA); for (let i = 0; i < 12; i++) f.b(-37 + i * 2.65, 0, 2.62, 0.07, 6.8, 0.04, 0x9c5030); f.solido(-22.5, 32, 0, 2.6); }
  // ---------------- entrada da C&A: marquise roxa em L no canto nordeste da praça de alimentação
  { const f = F(-1629, 4004.5, 1, 0), n = F(-1640.5, 3993.2, -0.014, -1);
    f.b(0, 4.1, 1.7, 23, 2.7, 3.4, ROXO); f.b(0, 4, 1.7, 22.6, 0.14, 3.2, BR); n.b(0, 4.1, 1.7, 23, 2.7, 3.4, ROXO); n.b(0, 4, 1.7, 22.6, 0.14, 3.2, BR); f.b(13, 4.1, 1.7, 3.4, 2.7, 3.4, ROXO);
    f.b(0, 0, 0.06, 22.8, 4, 0.12, BR); n.b(0, 0, 0.06, 22.8, 4, 0.12, BR); for (const a of [-8.4, -3.2, 7.4]) vitrine(f, a, 4.4, 3.3, 0.16); portas(f, 2.1, 4.2, 3.3, 0.2); for (const a of [-8, -2.7, 2.7, 8]) vitrine(n, a, 4.4, 3.3, 0.16);
    ave(f, -0.4, 5.9, 3.55, 3); arte(f, 1.4, 4.2, 3.45, 8.6, 2.2, (c, W, H) => nome(c, W, H, W / 2, H * 0.28, W * 0.95), true); f.b(2.1, 3.05, 1, 1.5, 0.95, 0.12, 0x1c1c1e); f.s('C&A', 2.1, 3.52, 1.08, 1.3, 0.75, '#1c1c1e', '#ffffff');
    const g = F(-1629, 4024, 1, 0); g.b(0, 0, 0.3, 15.4, 8.8, 0.6, 0x5f4d4a); arte(g, 0, 0.3, 0.62, 14, 7.6, dourado); }
  // ---------------- Estação Coronel e o jardim com o tsuru vermelho
  { const f = F(-1606.75, 4061.2, 1, -0.03), L = 49;                                  // a > 0: rumo norte
    arte(f, 0, 0, 0.06, L, 3.6, tijolo); f.b(0, 3.5, 0.35, L, 1.4, 0.7, 0x33456b); for (let i = 0; i <= 10; i++) f.b((i / 10 - 0.5) * L, 0, 0.2, 0.45, 3.6, 0.4, 0x8f959c); f.b(-10, 1.7, 0.14, 24, 0.3, 0.12, 0x8f959c);
    for (const [a, w] of [[22, 3.6], [12.3, 4], [7.4, 4], [-2.4, 3.6]]) { f.b(a, 0, 0.14, w, 3.4, 0.12, 0x1b2024); for (let i = 1; i < 6; i++) f.b(a - w / 2 + i * w / 6, 0, 0.22, 0.05, 3.4, 0.05, 0x59636a); for (const y of [0.8, 1.6, 2.4]) f.b(a, y, 0.22, w, 0.05, 0.05, 0x59636a); f.b(a, 2.3, 0.2, w * 0.7, 0.12, 0.04, 0xf2c66a); }
    f.b(21.5, 3.4, 0.6, 6, 1.9, 1, 0x14161c); arte(f, 21.5, 3.45, 1.12, 5.8, 1.8, (c, W, H) => { c.fillStyle = '#14161c'; c.fillRect(0, 0, W, H); texto(c, 'ESTAÇÃO', W / 2, H * 0.2, H * 0.15, '#ffffff'); c.fillStyle = '#ffffff'; c.font = `bold ${H * 0.46}px Rockwell, Georgia, serif`; c.fillText('CORONEL', W / 2, H * 0.56, W * 0.92); c.fillRect(W * 0.3, H * 0.86, W * 0.4, 3); });
    for (let i = 0; i < 5; i++) f.b(-4 - i * 3, 4.8, -2, 1.3, 1.2, 1, BR);                                                                                 // condensadoras no telhado
    const chapa = (a, b, w, hex, h = 0.1) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 2.5), u = [(b[0] - a[0]) / l, 0, (b[1] - a[1]) / l]; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; P.box([x, world.height(x, z) - 0.1, z], u, [-u[2], 0, u[0]], l / n / 2 + 0.05, 0.1 + h, w / 2, hex); } };
    chapa([-1601.5, 4048], [-1590, 4045.5], 2.6, 0xb98d80, 0.2); chapa([-1590, 4045.5], [-1586, 4033.5], 2.6, 0xb98d80, 0.2); chapa([-1590, 4045.5], [-1584, 4056], 2.6, 0xb98d80, 0.2);
    for (const [a, b, h] of [[[-1601, 4050.5], [-1601, 4062], 0.7], [[-1601, 4066], [-1601, 4083], 0.7], [[-1600, 4037], [-1592, 4036.5], 0.8], [[-1599.5, 4043.5], [-1593, 4042.6], 0.6]]) { chapa(a, b, 1.1, 0x4f8a34, h); chapa([a[0] + 0.7, a[1]], [b[0] + 0.7, b[1]], 0.35, 0xc83a4a, h * 0.5); }
    for (const [x, z] of [[-1593.5, 4048.7], [-1588.6, 4040]]) { const y = y0(x, z); P.box([x, y + 0.35, z], [1, 0, 0], [0, 0, 1], 1, 0.12, 0.25, BR); for (const e of [-0.85, 0.85]) P.box([x + e, y, z], [1, 0, 0], [0, 0, 1], 0.12, 0.4, 0.25, BR); }
    for (const [x, z] of [[-1599, 4046], [-1592, 4052], [-1587.6, 4036.5]]) { const y = y0(x, z); P.cyl([x, y, z], 0.06, 2.4, 0x1c1c1e); P.box([x, y + 2.4, z], [1, 0, 0], [0, 0, 1], 0.17, 0.42, 0.17, 0xf6eccb); P.box([x, y + 2.82, z], [1, 0, 0], [0, 0, 1], 0.24, 0.1, 0.24, 0x1c1c1e); }
    for (const [x, z] of [[-1600.5, 4040.5], [-1597, 4051], [-1601.6, 4064]]) palmas.push(x, y0(x, z), z, 0.4);
    { const x = -1596, z = 4039.6, y = y0(x, z), G = new THREE.Group(); for (const [cor, q] of PASSARO) { const s = new THREE.Shape(q.map(([a, b]) => new THREE.Vector2(a * 4.4 - 1.6, b * 4.4))), m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: false }), toon({ color: cor })); m.castShadow = true; G.add(m); } G.position.set(x, y + 0.1, z); G.rotation.y = 0.9; S.add(G); P.cyl([x + 0.4, y, z - 0.5], 0.07, 1.6, ESC); world.addStaticWall(x - 1, z + 1, x + 1, z - 1); }
    for (let x = -1626; x < -1582; x += 4.6) palmas.push(x, y0(x, 4091.4), 4091.4, 4 + (x * 7 % 3 + 3) % 3); }
  // ---------------- Shibata: chapa cinza, faixa vermelha corrida, painéis laranja, vidro e pórtico sobre a pista
  { const f = F(-1702, 4202.5, 0.0473, 0.9989), X = x => (x + 1702), L = 147.6;       // a > 0: rumo leste
    f.b(0.2, 0, 0.06, L, 3.6, 0.1, BEGE); f.b(0.2, 3.7, 1.4, L, 1.9, 2.8, VM); f.b(0.2, 3.6, 1.4, L - 0.3, 0.14, 2.6, BR);
    for (const y of [7.4, 9.1]) f.b(0.2, y, 0.05, L, 0.05, 0.06, 0x9da2a7);
    f.b(X(-1705.5), 5.6, 0.1, 13, 4.9, 0.2, LAR); f.b(X(-1671.5), 5.6, 0.1, 13, 4.9, 0.2, LAR); f.b(X(-1688.5), 5.6, 0.12, 21, 4.9, 0.2, VID); for (let i = 0; i <= 10; i++) f.b(X(-1688.5) - 10.5 + i * 2.1, 5.6, 0.24, 0.1, 4.9, 0.06, 0x9fb0b8); for (const y of [7.2, 8.9]) f.b(X(-1688.5), y, 0.24, 21, 0.08, 0.06, 0x9fb0b8);
    for (const [a, h] of [[-1729, 3.7], [-1645, 2.4]]) arte(f, X(a), 6, 0.16, h * 4.2, h, (c, W, H) => shibata(c, H * 0.06, H * 0.06, H * 0.88), true);
    const e = X(-1685.5); f.b(e, 3.7, 5, 20, 2.3, 7.8, VM); f.b(e, 3.6, 5, 19.4, 0.14, 7.2, BR); f.b(e, 6, 5, 19.4, 0.1, 7.2, 0xdadada); for (const a of [-8.6, 8.6]) { f.b(e + a, 0, 7.8, 0.6, 3.6, 0.6, 0x5a2026); f.solido(e + a, 0.6, 7.5, 8.1); }
    ave(f, e - 3.6, 5.1, 9, 2.3); arte(f, e, 3.8, 8.95, 7.6, 2, (c, W, H) => nome(c, W, H, W / 2, H * 0.28, W * 0.94), true); portas(f, e, 10, 3.2, 0.3);
    for (const [a, w, hex] of [[-1713, 5, 0xe9e4d8], [-1721, 7, 0xf6cf3a], [-1731, 7, 0x3a3b40], [-1742, 9, 0xd9583a], [-1754, 9, 0x2f6fb5]]) { vitrine(f, X(a), w, 2.7, 0.14); f.b(X(a), 2.85, 0.25, w, 0.6, 0.2, hex); }                                      // lojinhas voltadas para o estacionamento
    { const [x, , z] = f.at(X(-1693.5), 0, 21.2), c = F(x, z, 0, 1); c.b(0, 2.7, 0, 9.6, 0.25, 9.6, BR); c.b(0, 2.6, 0, 9.9, 0.3, 9.9, VM); for (const a of [-4.4, 4.4]) for (const d of [-4.4, 4.4]) c.b(a, 0, d, 0.2, 2.7, 0.2, VM); for (const a of [-3, -1, 1, 3]) c.b(a, 0.15, 0, 0.9, 0.75, 7.5, 0x9aa1a6); }   // abrigo dos carrinhos
    for (const x of [-1716.7, -1667.7, -1631]) palmas.push(x, y0(x, 4209), f.at(X(x), 0, 4.6)[2], 3.6);
    // a mesma faixa dobra pelo recuo e pelo bloco sudoeste
    const g = F(-1789.5, 4206.65, 0.045, 0.999); g.b(-0.6, 0, 0.06, 26, 3.6, 0.1, BEGE); g.b(-0.6, 3.7, 1.4, 26.6, 1.9, 2.8, VM); portas(g, 2, 4, 3); vitrine(g, 8, 4.5, 2.8, 0.14);
    const h = F(-1802, 4218.2, 0.996, -0.09); h.b(-1.4, 3.7, 0.7, 24.5, 1.9, 1.4, VM); h.b(0, 0, 0.06, 21.4, 3.6, 0.1, BEGE);
    const k = F(-1844, 4230.55, 0.035, 0.999); k.b(0.4, 3.7, 0.7, 86.8, 1.9, 1.4, VM); k.b(0, 0, 0.06, 85.6, 3.6, 0.1, BEGE); for (let i = -6; i <= 6; i++) k.b(i * 6.6, 0, 0.14, 0.3, 3.6, 0.12, 0xc4b795);
    for (const x of [-1799, -1795.4, -1791.8]) { const z = 4213.5, y = y0(x, z); for (const [a, b] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) P.cyl([x + a, y, z + b], 0.05, 2.3, BR); for (let i = 0; i < 5; i++) P.box([x, y + 2.3 + i * 0.22, z], [1, 0, 0], [0, 0, 1], 1.7 - i * 0.34, 0.24, 1.7 - i * 0.34, BR); } }   // três tendas brancas
  // lado da rua interna: parede cega cinza com condensadoras, como no satélite
  { const f = F(-1630.25, 4153, 1, -0.049); f.b(0, 0, 0.06, 92, 1, 0.1, 0x8f959b); for (const a of [34, 30, 26, 10, 6]) { f.b(a, 0, 1.2, 1.4, 1.5, 1, BR); f.b(a, 0.4, 1.72, 0.8, 0.8, 0.04, 0x8f959b); f.solido(a, 1.4, 0.6, 1.8); } }
  // ---------------- docas, pátio de carga e silos
  { for (const [x, z, a, b, w, n] of [[-1800.9, 4082, -1, 0.02, 36, 5], [-1820.6, 4051.5, -1, 0.04, 20, 3], [-1820, 4101.6, 0.02, -1, 38, 6], [-1898.8, 4171, -1, 0.03, 52, 7]]) { const f = F(x, z, a, b); f.b(0, 4.2, 1.2, w, 0.3, 2.4, 0xd5d0c4); for (let i = 0; i < n; i++) { const e = ((i + 0.5) / n - 0.5) * w; f.b(e, 1, 0.08, 3.4, 3, 0.1, 0x8d969c); for (let j = 0; j < 6; j++) f.b(e, 1.1 + j * 0.5, 0.15, 3.3, 0.05, 0.04, 0x6d757a); f.b(e, 0, 0.4, 3.6, 1, 0.8, 0x77736c); for (const o of [-1.5, 1.5]) f.b(e + o, 0.3, 0.86, 0.25, 0.6, 0.12, 0xf2b632); } }
    for (const x of [-1858, -1847.5]) { const y = y0(x, 4104.5); P.cyl([x, y - 0.5, 4104.5], 4.1, 13.5, 0xe4e2dc); for (let i = 0; i < 4; i++) P.cyl([x, y + 13 + i * 0.35, 4104.5], 4.2 - i * 1.1, 0.36, 0xcfccc4); for (const h of [3, 6.4, 9.8]) P.cyl([x, y + h, 4104.5], 4.16, 0.12, 0xb8b5ac); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, b = (i + 1) / 8 * 6.283; world.addStaticWall(x + 4.1 * Math.cos(a), 4104.5 + 4.1 * Math.sin(a), x + 4.1 * Math.cos(b), 4104.5 + 4.1 * Math.sin(b)); } } }
  // ---------------- prédio da Red Fit (canto nordeste) e da Cobasi (canto noroeste)
  { const n = F(-1650.55, 4254.5, -0.04, -0.999), l = F(-1625.65, 4281.15, 0.999, -0.04), o = F(-1673.25, 4283.05, -0.999, 0.04), s = F(-1648.35, 4309.7, 0.04, 0.999);   // n: a > 0 rumo oeste; l: a > 0 rumo norte; o: a > 0 rumo sul
    const onda = (f, a, y, w, h, hex, esc) => { f.b(a, y, 0.1, w, h, 0.2, hex); for (let i = 0; i < h / 0.42; i++) f.b(a, y + i * 0.42, 0.22, w, 0.1, 0.05, esc); };
    onda(n, 12, 0, 23.4, 6, TEAL, 0x106660); n.b(12, 6, 0.35, 24, 1.5, 0.8, BR); arte(n, 14, 3.9, 0.3, 18, 2, bichos); n.b(15.5, 3.3, 1.4, 16.4, 0.5, 2.8, BR); for (const a of [8, 13.4, 18.8, 23]) n.b(a, 0, 1, 0.6, 3.3, 0.6, LAR); for (const a of [10.7, 21]) vitrine(n, a, 4.6, 3, 0.3); portas(n, 16, 4.6, 3, 0.34);
    onda(o, -17.5, 0, 20.4, 6, TEAL, 0x106660); o.b(-17.5, 6, 0.35, 21, 1.5, 0.8, BR); o.b(-24, 3.3, 1.4, 7, 0.5, 2.8, BR); vitrine(o, -24, 6, 3, 0.3); arte(o, -24, 3.9, 0.3, 6.6, 2, bichos); onda(o, 10, 0, 34.6, 7.25, 0x2c66b4, 0x204f90);
    for (const [f, a] of [[n, 3.8], [o, -14]]) { arte(f, a, 3.7, 0.36, 6.4, 1.9, (c, W, H) => { c.fillStyle = css(TEAL); c.fillRect(0, 0, W, H); texto(c, 'Cobasi', W * 0.48, H * 0.36, H * 0.66, '#ffffff', 'italic bold'); c.fillStyle = '#f28c28'; c.fillRect(W * 0.08, H * 0.7, W * 0.84, H * 0.26); texto(c, 'PET • CASA • JARDIM', W / 2, H * 0.84, H * 0.2, '#ffffff', 'bold', W * 0.78); }); }
    for (const [f, a, w] of [[l, 0, 54.6], [n, -11.9, 23.2]]) { f.b(a, 0, 0.1, w, 5.8, 0.2, VM); onda(f, a, 5.8, w, 1.7, 0xb81c26, 0x8f141d); f.b(a, 5.8, 0.5, w, 1.6, 0.6, 0xb81c26); for (let i = 0; i < 4; i++) f.b(a, 5.95 + i * 0.42, 0.82, w, 0.1, 0.05, 0x8f141d);
      const v = Math.round(w / 7.6); for (let i = 0; i < v; i++) { const e = a + ((i + 0.5) / v - 0.5) * w; f.b(e - w / v / 2, 0, 0.24, 0.3, 5.8, 0.2, 0xb81c26); if (f === l && i === 4) { f.b(e, 0, 0.22, w / v - 0.4, 5.8, 0.12, 0xa9adb2); arte(f, e, 2.4, 0.3, 6.6, 1.9, (c, W, H) => { c.fillStyle = '#a9adb2'; c.fillRect(0, 0, W, H); c.strokeStyle = '#1c1c1e'; c.lineWidth = H * 0.09; for (let k = 0; k < 9; k++) { const t = k / 9 * 6.283; c.strokeStyle = k % 2 ? '#d3202c' : '#1c1c1e'; c.beginPath(); c.moveTo(H * 0.5 + Math.cos(t) * H * 0.14, H * 0.5 + Math.sin(t) * H * 0.14); c.lineTo(H * 0.5 + Math.cos(t + 0.5) * H * 0.4, H * 0.5 + Math.sin(t + 0.5) * H * 0.4); c.stroke(); } texto(c, 'RED', H * 1.45, H * 0.52, H * 0.66, '#d3202c', 'bold', W * 0.33); texto(c, 'FIT', H * 2.55, H * 0.52, H * 0.66, '#1c1c1e', 'bold', W * 0.28); }); }
        else { f.b(e, 0.7, 0.22, w / v - 1.6, 2.3, 0.08, 0x23292e); f.b(e, 2.98, 0.25, w / v - 1.5, 0.1, 0.1, 0x8f141d); f.b(e, 1.8, 0.27, w / v - 1.6, 0.06, 0.04, 0x59636a); } } }
    s.b(0, 0, 0.1, 47, 5.8, 0.2, VM); onda(s, 0, 5.8, 47, 1.7, 0xb81c26, 0x8f141d); }
  // ---------------- telhado: claraboias, juntas e o vão técnico (satélite)
  { const t = (x, z, y, a, b, h, hex) => P.box([x, y, z], [1, 0, 0.0], [0, 0, 1], a / 2, h, b / 2, hex), M = 615.25;
    for (const [x, z, a, b] of [[-1715, 3950, 3, 20], [-1724, 3978, 4, 10], [-1700, 4060, 3.5, 34], [-1735, 4040, 3, 40], [-1643, 4012, 4, 9]]) t(x, z, M + 9.5, a, b, 0.7, 0x9aa3a8); t(-1690, 4151, M + 10.5, 70, 1.6, 0.9, 0x9a9d9f); t(-1645, 4148.5, M + 10.5, 33, 1.6, 0.9, 0x9a9d9f); t(-1832, 4200, 613.25 + 10.5, 9, 34, 0.9, 0x8d989f); t(-1835, 4158, 613.25 + 10.5, 2.4, 40, 0.8, 0x9a9d9f); }
  // ---------------- galpões de telha preta, em duas águas
  for (const [x, z, w, l, a] of [[-1610.5, 4174.5, 11.5, 33.5, -0.045], [-1606.6, 4281, 14.6, 54, -0.035], [-1593.4, 4280.5, 14.6, 53.5, -0.035]]) { const c = Math.cos(a), n = Math.sin(a), y = world.height(x, z) + 4.9, k = 0.24, h = w / 2 * Math.tan(k);
    for (const e of [-1, 1]) P.box([x + e * c * (w / 4), y + h / 2, z + e * n * (w / 4)], [c * Math.cos(k), -e * Math.sin(k), n * Math.cos(k)], [-n, 0, c], w / 4 / Math.cos(k) + 0.25, 0.16, l / 2 + 0.4, 0x5b5552, [e * c * Math.sin(k), Math.cos(k), e * n * Math.sin(k)]);
    for (let i = 0; i < 4; i++) P.box([x, y - 0.1 + i * h / 4, z], [c, 0, n], [-n, 0, c], w / 2 * (1 - (i + 1) / 4.4), h / 4 + 0.05, l / 2, 0xe9e4d8); P.box([x, y + h + 0.02, z], [c, 0, n], [-n, 0, c], 0.3, 0.18, l / 2 + 0.4, 0xd8d4cc); }
  // ---------------- postes de duas pétalas do estacionamento, no encontro de quatro vagas
  for (const [x, z] of [[-1606.1, 3945.1], [-1738.1, 3841.3], [-1723, 3803.3], [-1628.7, 4226.3], [-1817.9, 4314.4]]) { const y = world.height(x, z) + 0.2; P.cyl([x, y, z], 0.1, 10, 0xb8bec2); for (const e of [-1, 1]) { P.box([x + e * 1.1, y + 10.1, z], [Math.cos(0.12), e * Math.sin(0.12), 0], [0, 0, 1], 1.1, 0.07, 0.04, 0xb8bec2, [-e * Math.sin(0.12), Math.cos(0.12), 0]); P.box([x + e * 2.4, y + 10.2, z], [1, 0, 0], [0, 0, 1], 0.4, 0.1, 0.16, 0xd8dcde); } }
  S.add(P.done(), buildPalms(palmas)); scene.add(perto(S, -1700, 620, 4060, 1300));
}
