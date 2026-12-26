// R. Manoel Borba Gato: portões e muros do Mater, Laboratório Oswaldo Cruz, Casa Vista, Arcanjo Casa, arco da Academia de Taekwondo, mural da Peça Rara, muro da Arena Pôr do Sol, Bike Joe, fundos do Colégio Opção, muro listrado da esquina e o caminho do talude.
// Medidas do Street View (abr/2024 a ago/2025) e do satélite de 2026. s = metros da Av. São João para oeste, d = distância do eixo (norte +, sul -). Os prédios ficam em tools/vias/bg.py.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';
import { via } from './cassiano.js';
import { banco } from './guilhermino.js';

const { rua, local, sd } = via([[-1364.4, -826.6], [-1453.5, -829.2], [-1668.6, -833], [-2182.8, -845.7], [-2280.9, -843.6], [-2344.6, -844.6], [-2409.5, -815.1], [-2414.6, -812.2], [-2417.1, -810.7], [-2452.1, -781.1]]);
// altura lisa da beira da rua a cada 20 m (a mesma que tools/replica.py usa no piso dos lotes): o terreno de 10 em 10 m passa até 1 m abaixo dela
const BEIRA = [599.1, 598.76, 598, 597.71, 597.37, 596.4, 595.19, 594.14, 593.23, 592.49, 591.86, 591.28, 590.73, 590.21, 589.77, 589.4, 589.08, 588.83, 588.65, 588.49, 588.33, 588.16, 587.97, 587.74, 587.42, 586.94, 586.31, 585.51, 584.67, 583.9, 583.24, 582.76, 582.42, 582.14, 581.92, 581.75, 581.64, 581.57, 581.56, 581.6, 581.66, 581.77, 582.04, 582.32, 582.63, 583.38, 584.38, 582.75, 581.78, 581.1, 579.98, 581.17, 581.39, 581.7, 581.54, 579.8, 579.71];
const alisado = world => Object.assign(Object.create(world), { height: (x, z) => { const h = world.height(x, z), [s, d] = sd(x, z); if (d < 4.4 && s < 924) return h;       // talude do lado sul: terreno mesmo
  const i = Math.max(0, Math.min(BEIRA.length - 2, Math.floor(s / 20))), t = Math.max(0, Math.min(1, s / 20 - i)), e = Math.max(0, Math.abs(d) - 7), f = Math.max(0, e - 14); return Math.max(h, BEIRA[i] * (1 - t) + BEIRA[i + 1] * t + 0.015 * Math.min(e, 14) - 0.08 * f - 0.004 * f * f); } });
const PR = 0x1e2022, BR = 0xf3f4f2, MET = 0x9a9ea0, VD = 0x2f7a3e, AM = 0xe8b830, OC = 0xc8a83a;
const FT = 'bold $px Arial, sans-serif';
const txt = (g, t, x, y, tam, cor, fonte = FT, max) => { g.fillStyle = cor; g.font = fonte.replace('$', Math.round(tam)); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y, max); };
const fundo = (g, W, H, c) => { g.fillStyle = c; g.fillRect(0, 0, W, H); };
const giz = (g, c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); };
// fachada em pé sobre a linha (s0, d0) → (s1, d1), virada para a rua; altura contada do nível da rua
function pano(k, s0, d0, s1, d1) { const a = rua(s0, d0), b = rua(s1, d1), l = Math.hypot(b.x - a.x, b.z - a.z), c = rua((s0 + s1) / 2, 0), m = [(a.x + b.x) / 2, (a.z + b.z) / 2]; let n = [-(b.z - a.z) / l, (b.x - a.x) / l]; if (n[0] * (c.x - m[0]) + n[1] * (c.z - m[1]) < 0) n = n.map(v => -v); return { f: k.f((s0 + s1) / 2, (d0 + d1) / 2, n), l, y: -0.18 - k.alto((s0 + s1) / 2, (d0 + d1) / 2) + k.alto((s0 + s1) / 2, 5 * Math.sign(d0)) }; }
const placaRua = (k, s, d, h, hex = MET) => k.c(s, d, k.alto(s, d), 0.05, h, hex);
const lixeira = (k, s, d) => { placaRua(k, s, d, 1.5, VD); k.c(s, d, k.alto(s, d) + 0.7, 0.2, 0.75, VD); };

function laboratorio(k) {
  for (const [s, h, c] of [[5, 7, 0x2a62b8], [6.4, 7.4, VD], [7.8, 7, 0x2a62b8]]) { const y = k.alto(s, 11.4) - 1; k.c(s, 11.4, y, 0.05, h + 1, 0xe0e2e2); k.bc(s, 11.4, h - 2.4, 0.3, 2.2, 0.06, c); }                // três mastros atrás do portão azul
  { const s = 5.6, d = 10.6, y = k.alto(s, d); for (const e of [-1.4, 1.4]) for (const g of [-1.4, 1.4]) k.c(s + e, d + g, y - 1, 0.04, 3.3, 0xd8dada); for (let i = 0; i < 5; i++) k.bc(s, d, 2.3 + i * 0.18, 3.2 - i * 0.66, 0.2, 3.2 - i * 0.66, 0xd8362c); }     // tenda vermelha
  for (let i = 0; i < 5; i++) k.bc(3.4 + i * 2.6, 7.75, 2.5, 0.05, 0.9, 0.05, PR);                                                                                                                      // hastes da cerca elétrica
  // totem do laboratório, de lado para a rua
  k.bc(51.4, 8.2, 0, 0.42, 5.1, 0.7, 0xe8e6e0); for (let i = 0; i < 16; i++) k.bc(51.4, 7.9 + (i % 2) * 0.3, i * 0.31, 0.46, 0.16, 0.2, 0xb8aca0); k.bc(51.2, 9.1, 1, 0.34, 3.4, 1.2, 0x5a3028); k.bloco(51.4, 8.7, 0.5, 1.9);
  for (const r of ['N', 'S']) k.f(51.2, 9.1, r).arte(0, -0.18 + 1.15, 0.19, 1.1, 3.1, (g, W, H) => { fundo(g, W, H, '#5a3028'); g.save(); g.translate(W * 0.5, H * 0.42); g.rotate(-Math.PI / 2); txt(g, 'LABORATÓRIO', 0, -W * 0.22, W * 0.2, '#f3f0ea', FT, H * 0.74); txt(g, 'OSWALDO CRUZ', 0, W * 0.12, W * 0.32, '#f3f0ea', FT, H * 0.78); g.restore(); g.strokeStyle = '#f3f0ea'; g.lineWidth = W * 0.05; g.strokeRect(W * 0.25, H * 0.85, W * 0.5, W * 0.32); });
  k.bc(52, 7.9, 0, 0.7, 1, 0.9, BR); for (const e of [-0.2, 0.2]) k.bc(51.6, 7.9 + e, 0.35, 0.06, 0.3, 0.3, 0x6a6e72);
  // muro branco do lado leste: letreiro, canteiro florido, banco e caixa verde
  { const f = k.f(36.95, 9.3, 'N'), y = -0.18; f.arte(0, y + 3, 0.12, 4.2, 0.72, (g, W, H) => { fundo(g, W, H, '#5a3a30'); g.strokeStyle = '#f3f0ea'; g.lineWidth = H * 0.06; g.strokeRect(H * 0.2, H * 0.2, H * 0.6, H * 0.6); txt(g, 'LABORATÓRIO', W * 0.36, H * 0.28, H * 0.26, '#f3f0ea'); txt(g, 'OSWALDO CRUZ', W * 0.56, H * 0.66, H * 0.46, '#f3f0ea', FT, W * 0.8); }); }
  k.bc(37.7, 10.6, 0, 1.3, 0.5, 6.4, 0xe8e6e0); for (let i = 0; i < 20; i++) { const d = 7.7 + i * 0.31; k.c(37.7 + (i % 3 - 1) * 0.3, d, k.alto(37.7, d) + 0.45, 0.24, 0.4, i % 3 ? 0x4e8a3a : [0xe0a030, 0xd8483a][i % 2]); }
  banco(k, 38.4, 15.4); k.bc(37.8, 18.6, 0, 1.4, 1.5, 1.4, 0x2f9a4a); for (const [s, d] of [[47, 12], [47.6, 14.4], [48.4, 17], [38.8, 13.8]]) { k.bc(s, d, 0, 0.36, 0.04, 0.36, PR); k.bc(s, d, 0.04, 0.16, 0.6, 0.16, 0xe87a2a); }     // cones
}
function casaVista(k) {
  const { f, l, y } = pano(k, 85.9, 13.4, 59.8, 24.2), a0 = -l / 2;
  f.b(0, y - 2, 0.06, l, 4.4, 0.12, 0x16161a); f.b(0, y + 2.4, 0.14, l, 4, 0.28, 0xe4e0d8); for (let i = 0; i <= 22; i++) f.b(a0 + l * i / 22, y + 2.4, 0.3, 0.05, 4, 0.03, 0x4a4642); for (const h of [2.4, 3.75, 5.1, 6.36]) f.b(0, y + h, 0.3, l, 0.05, 0.03, 0x4a4642);
  f.arte(a0 + 2.6, y + 2.75, 0.33, 2.5, 2.9, (g, W, H) => { fundo(g, W, H, '#e4e0d8'); g.strokeStyle = '#b8923c'; g.lineWidth = W * 0.035; g.beginPath(); g.moveTo(W * 0.42, H * 0.42); g.lineTo(W * 0.42, H * 0.3); g.arc(W * 0.66, H * 0.3, W * 0.24, Math.PI, 0); g.lineTo(W * 0.9, H * 0.95); g.lineTo(W * 0.1, H * 0.95); g.stroke(); txt(g, 'casa', W * 0.34, H * 0.58, H * 0.2, '#b8923c'); txt(g, 'vista', W * 0.4, H * 0.78, H * 0.2, '#b8923c'); });
  f.b(0, y - 1, 0.9, l - 1, 1.4, 1, 0x2a2826); for (let i = 0; i < 22; i++) f.b(a0 + 1.4 + i * 1.2, y + 0.4, 0.9, 0.55, 0.35 + i % 3 * 0.2, 0.5, [0x4e8a3a, 0x3f7a34, 0x6a9a44][i % 3]);                                       // jardineira junto da parede
  for (const [s, d, u] of [[72, 14, 'd'], [67.6, 15.4, 'd'], [57, 17, 's'], [56.6, 12.6, 'd']]) k.carro(s, d, u, s);
  for (let i = 0; i < 12; i++) { const s = 54.4 + i * 2.7; k.bc(s, 8, 0, 0.09, 1, 0.09, PR); if (i < 11) for (const [m, n, h, q] of [[0, 1.35, 0.9, 0.66], [1.35, 2.7, 0.66, 0.9]]) k.viga([s + m, 8, k.alto(s + m, 8) + h], [s + n, 8, k.alto(s + n, 8) + q], 0.04, 0x3a3c40, 0.04); }      // mourões e corrente
}
function arcanjo(k) {
  const { f, l, y } = pano(k, 100.1, 9, 90.1, 13.3), JA = 0x3a4246;
  for (const [a, w] of [[-4, 2.6], [0.1, 4.9], [4, 1.5]]) { f.b(a, y + 0.7, 0.05, w, 2.3, 0.1, 0x26282b); f.b(a, y + 0.8, 0.09, w - 0.2, 2.1, 0.1, JA); for (let i = 0; i < w; i++) f.b(a - w / 2 + 0.5 + i * 0.95, y + 0.85, 0.15, 0.5, 0.7 + i % 3 * 0.25, 0.04, [0xd8c8a8, 0x8a6a4a, 0x6a8a5a][i % 3]); }
  for (const [h, e, hh] of [[5, 0.16, 0.3], [4.7, 0.08, 0.1], [3.15, 0.06, 0.1]]) f.b(0, y + h, e, l + e, hh, e * 2, 0xdcd4ce); for (const a of [-5.2, -2.55, 2.9, 5.2]) f.b(a, y - 1, 0.05, 0.4, 6.1, 0.1, 0xd8d0ca);
  f.arte(0.4, y + 3.3, 0.12, 3.2, 1.35, (g, W, H) => { fundo(g, W, H, '#cfc6c0'); giz(g, '#7a7a74', H * 0.05, [W * 0.42, H * 0.6], [W * 0.5, H * 0.1], [W * 0.58, H * 0.6]); g.beginPath(); g.arc(W * 0.5, H * 0.34, H * 0.29, Math.PI * 0.8, Math.PI * 2.25); g.stroke(); giz(g, '#7a7a74', H * 0.07, [W * 0.44, H * 0.5], [W * 0.53, H * 0.42], [W * 0.6, H * 0.62]); txt(g, 'ARCANJO CASA', W / 2, H * 0.83, H * 0.22, '#6e6e68', '500 $px Georgia, serif', W * 0.94); });
  f.b(0, y, 0.6, l, 0.3, 0.7, 0x5a7a40);
  for (const a of [-5.4, -2.55, 2.9, 5.3]) for (let i = 0; i < 9; i++) f.b(a, y + i * 0.78, 0.75, [0.5, 0.8, 0.86, 0.84, 0.78, 0.68, 0.54, 0.38, 0.2][i], 0.82, [0.5, 0.8, 0.86, 0.84, 0.78, 0.68, 0.54, 0.38, 0.2][i], i % 2 ? 0x2c5230 : 0x33603a);      // ciprestes em coluna
  for (const s of [88.6, 91.4, 94.2, 97]) k.viga([s, 7.9, k.alto(s, 7.9) + 0.08], [s - 1.4, 11.2, k.alto(s - 1.4, 11.2) + 0.08], 0.03, AM, 0.12); k.carro(89.6, 9.8, 's', 7);
  k.c(107.6, 9.6, k.alto(107.6, 9.6), 0.55, 6.2, 0x3a4a48); { const y1 = k.alto(108, 8) + 3.9; for (const d of [9, 14, 19]) k.c(108.2, d, y1 - 0.4, 0.03, 1, PR); }                                                              // reservatório de aço atrás do muro
  { const g = k.f(127.45, 7.62); g.s('54', 0, -0.18 + 1.95, 0.12, 0.5, 0.32, '#e8e4d8', '#26282b'); for (let i = 1; i < 12; i++) g.b(0, -0.18 + i * 0.2, 0.09, 0.9, 0.02, 0.02, 0x9a9488); }
  { const g = k.f(140.3, 7.62), y = -0.18; g.b(0, y + 1.4, 0.1, 0.8, 0.5, 0.04, AM); g.s('VENDE', 0, y + 1.65, 0.13, 0.74, 0.3, '#e8b830', '#8a2a1a'); }
}
function taekwondo(k) {                                                                                         // muro ocre em painéis, portão em meia-lua e o disco vermelho
  for (const [a, z] of [[142.2, 145.2], [151.8, 187.2]]) { const n = Math.round((z - a) / 1.95); for (let i = 0; i <= n; i++) k.bc(a + (z - a) * i / n, 7.66, 0, 0.2, 1.8, 0.24, 0xb89a34); for (let i = 0; i < n; i++) k.fita(a + (z - a) * i / n, 7.66, a + (z - a) * (i + 1) / n, 7.66, 1.72, 0.1, 0.26, 0xd8c890); }
  const N = 24; for (let i = 0; i < N; i++) { const t = (i + 0.5) / N * 2 - 1, h = 1.72 - 1.55 * Math.sqrt(1 - t * t), s = 148.5 + t * 3.15; k.bc(s, 7.66, 0, 6.3 / N + 0.01, h, 0.2, OC); k.bc(s, 7.56, h, 6.3 / N + 0.01, 0.09, 0.14, 0xd8c890); }
  { const f = k.f(155.5, 7.5), y = -0.18 + 0.72, P = Array.from({ length: 33 }, (_, i) => [Math.cos(i * Math.PI / 16) * 0.98, y + 0.98 + Math.sin(i * Math.PI / 16) * 0.98]); f.poli(P, 0.1, 0xa8283a);
    f.arte(0, y, 0.12, 1.96, 1.96, (g, W) => { g.beginPath(); g.arc(W / 2, W / 2, W * 0.49, 0, 7); g.fillStyle = '#a8283a'; g.fill(); giz(g, '#f3f4f2', W * 0.07, [W * 0.46, W * 0.2], [W * 0.5, W * 0.36], [W * 0.42, W * 0.52]); giz(g, '#f3f4f2', W * 0.06, [W * 0.36, W * 0.34], [W * 0.5, W * 0.36], [W * 0.62, W * 0.26]); g.beginPath(); g.arc(W * 0.46, W * 0.14, W * 0.055, 0, 7); g.fillStyle = '#f3f4f2'; g.fill(); txt(g, 'Fabiano Morciani', W / 2, W * 0.64, W * 0.12, '#f3f4f2', FT, W * 0.92); txt(g, 'ACADEMIA DE TAEKWONDO', W / 2, W * 0.75, W * 0.055, '#f3f4f2', FT, W * 0.7); }, true); }
  k.f(145, 7.55).s('155', 0, -0.18 + 1.35, 0.03, 0.5, 0.24, '#c8a83a', '#8a2a1a');
}
function coloniais(k) {
  for (const [s, d] of [[190, 5.6], [235.6, 5.4]]) lixeira(k, s, d); for (const s of [194.4, 196.4]) { k.bc(s, 5.5, 0, 1.9, 0.05, 1.5, 0xd0cec6); for (let i = 0; i < 9; i++) k.bc(s - 0.8 + i * 0.2, 4.75, 0.02, 0.06, 0.05, 0.4, PR); }       // tampas e grelhas da boca de lobo
  { const s = 234.9, d = 7.9; k.bc(s, d, 1.6, 1.4, 1.5, 0.12, 0x5a5e5c); k.c(s - 0.5, d, k.alto(s, d), 0.07, 5.4, 0x4a4038); }
  for (let i = 0; i <= 5; i++) k.bc(223 + i * 0.95, 13.6, 2.5, 0.1, 0.14, 3, 0x7a4a30); for (const s of [223, 227.6]) for (const d of [12.2, 14.9]) k.bc(s, d, -3.4, 0.16, 5.9, 0.16, 0x7a4a30); for (const d of [12.2, 14.9]) k.bc(225.3, d, 2.36, 4.9, 0.16, 0.14, 0x7a4a30);
  { const g = k.f(333.6, 7.62), y = -0.18; g.b(0, y + 0.9, 0.1, 1.5, 0.95, 0.04, 0xc8282c); g.s('VENDE', 0, y + 1.38, 0.13, 1.4, 0.5, '#c8282c', '#f3f4f2'); }
}
function tijolinho(k) {
  { const f = k.f(378.4, 12.6), y = -0.18; f.b(0, y + 2.6, 0, 9.4, 0.16, 6.4, 0x2a2c2f); for (const a of [-4.4, 0, 4.4]) for (const e of [-2.9, 2.9]) f.b(a, y, e, 0.12, 2.6, 0.12, 0x2a2c2f); }                  // cobertura preta das vagas
  for (const [s, d] of [[376, 13], [379.6, 13], [369, 15]]) k.carro(s, d, 'd', s); { const s = 381, d = 6.2, y = k.alto(s, d); k.c(s, d, y, 0.05, 1.3, PR); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; k.viga([s + 0.5 * Math.cos(a), d + 0.5 * Math.sin(a), y + 1.3], [s + 0.5 * Math.cos(a + 0.53), d + 0.5 * Math.sin(a + 0.53), y + 1.3], 0.06, 0x3a3c40, 0.06); k.viga([s + 0.5 * Math.cos(a), d + 0.5 * Math.sin(a), y + 1.55], [s + 0.5 * Math.cos(a + 0.53), d + 0.5 * Math.sin(a + 0.53), y + 1.55], 0.05, 0x3a3c40, 0.05); } }      // cesto de lixo
}
const folhas = (g, W, H, n, cores) => { for (let i = 0; i < n; i++) { const x = W * ((i * 0.377) % 1), y = H * (0.2 + (i * 0.613) % 0.7), r = H * (0.12 + (i % 4) * 0.06); g.save(); g.translate(x, y); g.rotate(i * 1.7); g.fillStyle = cores[i % cores.length]; g.beginPath(); g.ellipse(0, 0, r * 1.9, r * 0.6, 0, 0, 7); g.fill(); g.restore(); } };
function pecaRara(k) {
  // mureta da frente e parede com as folhas douradas, cinza-azul e pretas do mural
  k.fita(436, 8.5, 447.6, 8.5, 0, 1.1, 0.2, 0xb8c0c4); k.parede(436, 8.5, 447.6, 8.5); k.f(441.8, 8.4).arte(0, -0.18, 0.03, 11.6, 1.08, (g, W, H) => { fundo(g, W, H, '#b8c4cc'); g.fillStyle = '#c89a3c'; g.fillRect(0, 0, W * 0.1, H); g.fillRect(W * 0.9, 0, W * 0.1, H); for (const [x, c] of [[0.2, '#1c1e22'], [0.24, '#d8b060'], [0.72, '#c89a3c'], [0.8, '#1c1e22'], [0.62, '#e8e4d8']]) { g.fillStyle = c; g.beginPath(); g.ellipse(W * x, H * 0.7, W * 0.07, H * 0.24, x * 5 - 2, 0, 7); g.fill(); } });
  k.f(439.4 + 7.4, 11).arte(0.3, -0.18 + 0.4, 0.07, 4.2, 3.4, (g, W, H) => { fundo(g, W, H, '#1c1e22'); folhas(g, W, H, 7, ['#c89a3c', '#7a94a8', '#e0b860']); }); k.f(437.7, 11).arte(0, -0.18 + 0.4, 0.07, 3.8, 3.4, (g, W, H) => { fundo(g, W, H, '#1c1e22'); folhas(g, W, H, 8, ['#c89a3c', '#8aa0b0', '#d8b060', '#4a6a80']); });
  { const s = 437.4, d = 7.9; k.bc(s, d, 0.4, 1.3, 3.2, 0.24, 0xe8a030); k.f(s, d - 0.14).arte(0, -0.18 + 0.5, 0.03, 1.2, 3, (g, W, H) => { fundo(g, W, H, '#e8a030'); g.save(); g.translate(W * 0.5, H * 0.5); g.rotate(-Math.PI / 2); txt(g, 'peçarara', 0, 0, W * 0.62, '#3a2a18', 'bold $px Arial Rounded MT Bold, Arial, sans-serif', H * 0.86); g.restore(); }); k.bloco(s, d, 1.3, 0.3); }
  k.bc(451, 7.9, 0, 0.5, 4.2, 0.5, 0xe4e6e6); k.viga([450.7, 7.6, k.alto(450.7, 7.6) + 0.3], [450.7, 7.6, k.alto(450.7, 7.6) + 3], 0.1, 0xc8302a, 0.1);
  // lado leste: mural de rosto e cores, faixa azul e a lona do brechó
  { const f = k.f(435.4, 21, 'S'), y = -0.18 - k.alto(435.4, 21) + k.alto(435.4, 6); f.b(0, y + 4, 0.1, 22, 1.4, 0.16, 0x2c4878); f.arte(5.4, y + 1.2, 0.08, 11, 2.8, (g, W, H) => { fundo(g, W, H, '#c8b48a'); folhas(g, W, H, 16, ['#e8b83a', '#2a4a78', '#d86a3a', '#6a3a7a', '#3a8a8a', '#e8dcc0', '#c83a4a']); g.fillStyle = '#c88a5c'; g.beginPath(); g.ellipse(W * 0.24, H * 0.55, H * 0.3, H * 0.4, 0.1, 0, 7); g.fill(); g.fillStyle = '#26180f'; g.beginPath(); g.ellipse(W * 0.21, H * 0.26, H * 0.34, H * 0.22, 0.2, 0, 7); g.fill(); for (const x of [0.215, 0.265]) { g.beginPath(); g.arc(W * x, H * 0.52, H * 0.03, 0, 7); g.fill(); } });
    f.arte(-4.4, y + 3.9, 0.2, 5.4, 1.4, (g, W, H) => { fundo(g, W, H, '#e8e4d4'); g.fillStyle = '#c88a5c'; g.beginPath(); g.arc(W * 0.13, H * 0.5, H * 0.32, 0, 7); g.fill(); g.fillStyle = '#e8a030'; g.fillRect(W * 0.26, 0, W * 0.05, H); txt(g, 'BRECHÓ', W * 0.64, H * 0.52, H * 0.6, '#2c4878', FT, W * 0.62); }); }
}
function arena(k) {
  const cz = '#6e7378', bc = '#e4e8ea', muro = (s, w, fn) => k.f(s, 7.6).arte(0, -0.18 + 0.12, 0.04, w, 1.75, (g, W, H) => { fundo(g, W, H, cz); fn(g, W, H); });
  muro(480, 9, (g, W, H) => { g.strokeStyle = bc; g.lineWidth = H * 0.04; g.beginPath(); g.arc(W * 0.1, H * 0.5, H * 0.38, 0, 7); g.stroke(); giz(g, bc, H * 0.05, [W * 0.1, H * 0.8], [W * 0.105, H * 0.4]); for (const e of [-1, 1]) for (const v of [0.1, -0.05]) giz(g, bc, H * 0.04, [W * 0.105, H * 0.4], [W * 0.105 + e * H * 0.2, H * (0.42 + v)]); txt(g, 'ARENA PÔR DO SOL', W * 0.58, H * 0.36, H * 0.4, bc, FT, W * 0.76); txt(g, 'BEACH SPORTS', W * 0.58, H * 0.74, H * 0.26, bc); });
  muro(469.4, 11, (g, W, H) => { txt(g, 'BEACH TENNIS  •  FUTEVÔLEI  •  VÔLEI', W / 2, H * 0.34, H * 0.28, bc, FT, W * 0.96); txt(g, 'ESPAÇO FUNCIONAL', W / 2, H * 0.72, H * 0.26, bc); });
  { const s = 551.4, d = 9.4; k.bc(s, d, 2.2, 0.16, 3.6, 2, 0x5a9ac0); for (const e of [-0.8, 0.8]) k.bc(s, d + e, 0, 0.1, 2.2, 0.1, MET); for (const r of ['N', 'S']) k.f(s, d, r).arte(0, -0.18 + 2.3, 0.1, 1.9, 3.4, (g, W, H) => { const c = g.createLinearGradient(0, 0, 0, H); c.addColorStop(0, '#c8dce4'); c.addColorStop(1, '#4a9ac8'); g.fillStyle = c; g.fillRect(0, 0, W, H); g.fillStyle = '#f0b83a'; g.beginPath(); g.arc(W * 0.5, H * 0.18, W * 0.2, 0, 7); g.fill(); giz(g, '#2f6a4a', W * 0.05, [W * 0.56, H * 0.3], [W * 0.52, H * 0.14]); txt(g, 'blue beach', W / 2, H * 0.88, W * 0.17, '#f3f8fa'); }); }       // faixa da entrada
  for (let i = 0; i < 4; i++) { const s = 536 + i * 2.6; k.bc(s, 7.9, 0, 0.09, 1, 0.09, PR); if (i < 3) for (const [m, n, h, q] of [[0, 1.3, 0.9, 0.66], [1.3, 2.6, 0.66, 0.9]]) k.viga([s + m, 7.9, k.alto(s + m, 7.9) + h], [s + n, 7.9, k.alto(s + n, 7.9) + q], 0.04, 0x3a3c40, 0.04); }
  { const s = 536.6, d = 11.6, y = k.alto(s, d); k.c(s, d, y, 0.04, 2.3, MET); for (let i = 0; i < 4; i++) k.c(s, d, y + 2.1 + i * 0.14, 1.4 - i * 0.36, 0.14, i % 2 ? 0xf0f0ec : 0xd83a30); k.bc(s + 0.5, d + 0.5, 0, 0.5, 0.45, 0.5, BR); }                         // guarda-sol do vigia
  for (const s of [544, 547.4]) k.carro(s, 10.8, 'd', s);
}
function naf(k) {
  for (const s of [862, 874.6]) k.carro(s, 13, s > 870 ? 'd' : 's', s); placaRua(k, 715, 5.2, 2.6); k.bc(715, 5.14, 2.1, 0.55, 0.55, 0.05, 0xd83a30); k.f(715, 5.1).s('50', 0, -0.18 + 2.38, 0.03, 0.4, 0.36, '#f3f4f2', '#1e2022');
  // muro do residencial: pilastras, chapim branco e os nichos com plantas
  for (let s = 885.8; s <= 900.4; s += 2.43) k.bc(s, 10, 0, 0.36, 2.72, 0.34, 0x8e9297); for (const [a, z] of [[885.6, 900.4], [909.2, 922.8]]) for (let s = a; s < z; s += 2.4) k.fita(s, 10, Math.min(z, s + 2.4), 10, 2.62, 0.1, 0.34, BR);
  for (const s of [887, 891.9, 896.8, 912, 918]) { k.bc(s, 9.6, 0, 2, 0.42, 0.6, 0x6e7277); for (let i = 0; i < 9; i++) k.bc(s - 0.8 + i * 0.2, 9.6 + (i % 2) * 0.15, 0.4, 0.07, 0.4 + (i * 5 % 4) * 0.12, 0.2, [0x4e8a3a, 0x3f7a34][i % 2]); }
  k.bc(906.4, 9.6, 0, 4, 0.55, 1.3, 0x8e9297); for (let i = 0; i < 10; i++) k.c(904.8 + i * 0.36, 9.6 + (i % 3 - 1) * 0.3, k.alto(906, 9.6) + 0.5, 0.22, 0.35, i % 3 ? 0x4e8a3a : 0x6a9a44); for (const s of [888, 894, 900, 912, 920]) k.bc(s, 10.1, 2.7, 0.05, 0.8, 0.05, PR);
  k.bc(899.6, 5.2, 0, 0.12, 2.9, 0.34, 0x1f5a4a); k.bc(899.6, 5.2, 2.1, 0.14, 0.6, 0.36, 0xe8ece8);                                                                                                                   // ponto de ônibus
  { const g = k.f(958.4, 9), y = -0.18; g.b(0, y + 1.1, 0.14, 0.8, 0.5, 0.05, 0x7a3a8a); } lixeira(k, 967.9, 5.4); placaRua(k, 963.6, 5.2, 3);
}
function escolas(k) {
  // sul: muro alto de nichos com respiro redondo
  for (let s = 951.4; s < 985; s += 2.42) { const f = k.f(s, -12.8), y = -0.18; f.b(1.21, y, 0.14, 0.34, 4.9, 0.28, 0x5f6367); f.b(0, y + 2.9, 0.09, 1.9, 1.5, 0.04, 0x474b4f); f.poli(Array.from({ length: 21 }, (_, i) => [Math.cos(i * Math.PI / 10) * 0.55, y + 3.62 + Math.sin(i * Math.PI / 10) * 0.55]), 0.13, 0x3a3e42); for (let i = -4; i < 5; i++) f.b(0, y + 3.58 + i * 0.11, 0.15, 2 * Math.sqrt(0.3 - i * i * 0.0121), 0.03, 0.02, 0x6a6e72); for (const e of [-0.6, 0.3]) f.b(e, y + 1.2 + (e > 0 ? 0.7 : 0), 0.1, 0.1, 0.1, 0.03, 0x34383a); }
  for (let s = 950.2; s < 985; s += 3) k.fita(s, -12.7, Math.min(986, s + 3), -12.7, 4.9, 0.12, 0.5, 0xdcdcd8); placaRua(k, 963.8, -7, 2.6); k.bc(963.8, -7, 1.7, 0.5, 0.8, 0.05, BR); k.bc(963.8, -6.96, 2.02, 0.42, 0.42, 0.06, 0xd83a30); lixeira(k, 964, -7.6);
  // fundos do Colégio Opção: vigias redondas, toldos brancos, faixa azul e a testada cinza
  const { f, l, y } = pano(k, 998.1, -16.3, 1018.4, -12.9), T = 12.2; f.b(0, y - 1, 0.06, l, T + 1, 0.3, 0xeef0f0); f.b(0, y + 8.4, 0.24, l, 2, 0.06, 0x2458d0); f.b(0, y + 10.4, 0.24, l, T - 10.3, 0.06, 0x85898c); f.b(0, y + 7, 0.24, l, 1.4, 0.06, 0x3a4046); for (let i = 0; i < 4; i++) { const a = -l / 2 + l * (i + 0.5) / 4; f.b(a, y + 7.9, 0.7, l / 4 - 0.5, 0.12, 1, 0xf4f4f2); f.b(a, y + 7.5, 1.2, l / 4 - 0.5, 0.42, 0.06, 0xf4f4f2); }
  const roda = (a, h, r, hex, d) => f.poli(Array.from({ length: 25 }, (_, i) => [a + Math.cos(i * Math.PI / 12) * r, y + h + Math.sin(i * Math.PI / 12) * r]), d, hex);
  for (const a of [-8.4, -6, -3.6, 3.6, 6, 8.4]) for (const h of [5.1, 2.1]) if (h > 3 || a < 3) { roda(a, h, 0.84, 0xc4c8ca, 0.23); roda(a, h, 0.7, 0x3a6a64, 0.25); }
  f.arte(-0.3, y + 4.4, 0.25, 3.9, 1.7, (g, W, H) => { fundo(g, W, H, '#eef0f0'); for (const [c, w] of [['#24408a', 0.22], ['#e8892a', 0.02]]) { g.lineJoin = 'round'; g.font = `900 ${Math.round(H * 0.62)}px Arial Black, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = c; g.lineWidth = H * w; g.strokeText('Opção', W / 2, H * 0.58, W * 0.86); g.fillStyle = '#e8892a'; g.fillText('Opção', W / 2, H * 0.58, W * 0.86); } });
  f.b(0, y, 0.25, 2.8, 2.9, 0.06, 0xb8d0cc); for (const a of [-1.4, -0.45, 0.45, 1.4]) f.b(a, y, 0.29, 0.08, 2.9, 0.05, 0xe8eaea);
  f.arte(6, y + 2.6, 0.25, 5.2, 1.8, (g, W, H) => { fundo(g, W, H, '#eef0f0'); ['Ensino Fundamental I e II', 'Ensino Médio', 'Ensino Técnico', '12 3922-7388'].forEach((t, i) => { g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#2458b0'; g.font = `bold ${Math.round(H * 0.2)}px Arial`; g.fillText(t, W * 0.02, H * (0.14 + i * 0.24), W * 0.96); }); });
  for (let i = 0; i < 7; i++) k.carro(998.8 + i * 2.75, -11.6 + i * 0.32, 'd', 31 + i);
}
function brasCubas(k) {                                                                                         // zebrado em V que separa a rua da boca da R. Brás Cubas; travessia de pedestres e avisos da R. Antônio Dias Adamo
  const PISTA = [581.7, 581.57, 581.44, 581.28, 581.19, 581.15, 581.15, 581.15, 581.07, 580.89, 580.52, 580.26, 580.17, 580.18];   // altura medida da pista a cada 3 m, de 962 a 1001
  const cota = s => { const q = Math.min(12.999, Math.max(0, (s - 962) / 3)), i = Math.floor(q); return PISTA[i] + (PISTA[i + 1] - PISTA[i]) * (q - i) + 0.012 - k.y0; }, tinta = (s0, d0, s1, d1, w, c = 0xecebe4) => k.viga([s0, d0, cota(s0)], [s1, d1, cota(s1)], 0.014, c, w), dir = s => 1 + (s - 962) * 0.1, esq = 0.8, meio = s => (dir(s) + esq) / 2;
  for (let s = 962; s < 1001; s += 3) { tinta(s, esq, s + 3, esq, 0.16); tinta(s, dir(s), s + 3, dir(s + 3), 0.16); }
  for (let s = 967; s < 1000; s += 2.9) { const a = meio(s) - esq; tinta(s, meio(s), s + a * 0.7, esq, 0.36); tinta(s, meio(s), s + a * 0.7, dir(s + a * 0.7), 0.36); }
  { const s = 929, d = -5.4, y = k.alto(s, d); k.c(s, d, y, 0.09, 5.6, MET); k.viga([s, d, y + 5.6], [s, d + 2.6, y + 5.9], 0.12, MET, 0.12); const f = k.f(s + 0.1, d + 2.2, 'N'); f.b(0, 5.2, 0, 2.6, 1.5, 0.06, BR); f.arte(0, 5.2, 0.05, 2.6, 1.5, (g, W, H) => { fundo(g, W, H, '#f3f4f2'); g.fillStyle = '#e8892a'; g.fillRect(0, 0, W, H * 0.3); txt(g, 'ATENÇÃO', W / 2, H * 0.16, H * 0.2, '#1e2022'); txt(g, 'Espaço Compartilhado', W / 2, H * 0.45, H * 0.17, '#1e2022', FT, W * 0.92); g.strokeStyle = '#c8282c'; g.lineWidth = H * 0.05; g.beginPath(); g.arc(W * 0.8, H * 0.78, H * 0.15, 0, 7); g.stroke(); txt(g, '40', W * 0.8, H * 0.79, H * 0.16, '#1e2022'); }); }
  for (const [s, d, h] of [[913, 5.3, 2.7], [1006.4, 6.8, 2.6]]) { placaRua(k, s, d, h); const f = k.f(s - 0.06, d, 'S'); f.poli(Array.from({ length: 21 }, (_, i) => [Math.cos(i * Math.PI / 10) * 0.34, h - 0.5 + Math.sin(i * Math.PI / 10) * 0.34]), 0.06, 0xc8282c); f.poli(Array.from({ length: 21 }, (_, i) => [Math.cos(i * Math.PI / 10) * 0.26, h - 0.5 + Math.sin(i * Math.PI / 10) * 0.26]), 0.07, BR); f.b(0, h - 0.62, 0.08, 0.26, 0.2, 0.01, PR); }
}
function esquina(k) {                                                                                           // Bike Joe e o muro branco de listras retrô
  { const f = k.f(1052.4, 11.5), y = -0.18; f.arte(0, y + 2.75, 0.1, 4.4, 1.5, (g, W, H) => { g.save(); g.transform(1, 0, -0.16, 1, W * 0.06, 0); for (const [t, x, yy, h, w] of [['Bike', W * 0.26, H * 0.26, H * 0.4, W * 0.4], ['Joe', W * 0.6, H * 0.56, H * 0.86, W * 0.66]]) { g.font = `italic 900 ${Math.round(h)}px Arial Black, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#16181a'; g.lineWidth = H * 0.1; g.strokeText(t, x, yy, w); g.fillStyle = '#f3f4f2'; g.fillText(t, x, yy, w); } g.restore(); }, true); }
  k.f(1038.4, 12.3).s('Bike JOE', 0, -0.18 + 1.3, 0.05, 3.2, 0.9, '#222426', '#f3f4f2'); for (let i = 0; i < 3; i++) { const s = 1047 + i * 1.3, d = 12.6, y = k.alto(s, d) + 0.36; for (const e of [-0.45, 0.45]) for (let j = 0; j < 10; j++) { const a = j * Math.PI / 5; k.viga([s + e + 0.32 * Math.cos(a), d, y + 0.32 * Math.sin(a)], [s + e + 0.32 * Math.cos(a + 0.63), d, y + 0.32 * Math.sin(a + 0.63)], 0.04, PR, 0.04); } k.viga([s - 0.45, d, y], [s + 0.3, d, y + 0.55], 0.05, 0xc8302a, 0.05); k.viga([s - 0.1, d, y], [s - 0.25, d, y + 0.6], 0.05, 0xc8302a, 0.05); }
  const Q = [[1017.8, -5.5], [1025.9, -5.5]], C = [[1029.4, -6], [1035.6, -6.5], [1042.5, -7.3], [1045.6, -8.1], [1048, -9.4], [1049.9, -11], [1051.6, -13.2], [1052.6, -15.2]], H = 3.1;
  const parede = p => { for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]]; k.fita(...a, ...b, -0.3, H + 0.3, 0.24, 0xf2f1ec); k.fita(...a, ...b, H, 0.1, 0.34, 0xe0ded8); k.parede(...a, ...b); } }; parede(Q); parede(C);
  const ROXO = 0x4a3a78, TUR = 0x4ab8b0, LIL = 0xc8a0cc, AMA = 0xf0c038, LAR = 0xe8924a, faixa = (p, h, e, c) => { for (let i = 1; i < p.length; i++) k.fita(p[i - 1][0], p[i - 1][1] + 0.1, p[i][0], p[i][1] + 0.1, h, e, 0.1, c); };
  [ROXO, TUR, ROXO, LIL, ROXO].forEach((c, i) => faixa(C.slice(0, 7), 1.75 - i * 0.24, 0.24, c)); [AMA, TUR, AMA, LAR, AMA].forEach((c, i) => { const s = 1050.3 + i * 0.26, d = -11.5 - i * 0.36; k.bc(s, d + 0.14, 0, 0.3, H, 0.24, c); });
  { const f = k.f(1021.85, -5.4), y = -0.18; f.arte(0, y + 0.02, 0.03, 8.1, 3, (g, W, H) => { fundo(g, W, H, '#f2f1ec'); const L = H * 0.07, cano = (cs, p, r) => cs.forEach((c, i) => { const o = (i - (cs.length - 1) / 2) * L; g.strokeStyle = c; g.lineWidth = L * 1.04; g.lineCap = 'butt'; g.beginPath(); p(o, r); g.stroke(); });
      cano(['#f0c038', '#4ab8b0', '#f0c038', '#e8924a', '#f0c038'], o => { g.moveTo(0, H * 0.27 + o); g.lineTo(W * 0.56, H * 0.27 + o); g.arc(W * 0.56, H * 0.27 + H * 0.24, H * 0.24 - o, -Math.PI / 2, 0); g.lineTo(W * 0.56 + H * 0.24 - o, H); });
      cano(['#4a3a78', '#4ab8b0', '#4a3a78', '#c8a0cc', '#4a3a78'], o => { g.moveTo(W * 0.42 + o, 0); g.lineTo(W * 0.42 + o, H * 0.52); g.arc(W * 0.42 + H * 0.22, H * 0.52, H * 0.22 - o, Math.PI, Math.PI / 2, true); g.lineTo(W, H * 0.74 - o); }); }); }
  k.fita(1025.9, -5.6, 1029.4, -6.1, 0, 2.7, 0.14, 0x5a4a90); for (let i = 0; i < 6; i++) k.bc(1026.3 + i * 0.56, -5.62 - i * 0.07, 0.1, 0.05, 2.5, 0.12, 0x46387a); k.parede(1025.9, -5.6, 1029.4, -6.1);
  { const { f, l, y } = pano(k, 1022, -10.5, 1031, -8.4), T = 7.2; f.b(0, y - 0.5, 0, l, T + 0.5, 0.3, 0xeceeee); for (const h of [3, 6.4]) { f.b(0, y + h + 0.5, 0.4, l, 0.24, 0.8, 0xe88a2a); f.b(0, y + h - 1, 0.18, l - 0.8, 1.4, 0.06, 0x46525a); for (let i = 0; i <= 5; i++) f.b(-l / 2 + 0.5 + i * (l - 1) / 5, y + h - 1, 0.22, 0.09, 1.4, 0.05, BR); for (let i = 0; i < 6; i++) { f.b(-l / 2 + 0.9 + i * (l - 1.6) / 5.6, y + h + 0.74 - (h > 5 ? 0.6 : 0), 0.6, 0.86, 0.6, 0.34, 0xe4e6e6); f.poli(Array.from({ length: 13 }, (_, j) => [-l / 2 + 0.8 + i * (l - 1.6) / 5.6 + Math.cos(j * Math.PI / 6) * 0.23, y + h + 1.04 - (h > 5 ? 0.6 : 0) + Math.sin(j * Math.PI / 6) * 0.23]), 0.79, 0x3a3e42); } } }        // sala de aula com os condensadores
  placaRua(k, 1033, -5.4, 2.7); k.bc(1033, -5.36, 2.1, 0.5, 0.5, 0.05, 0x26282b);
}
// laje fina deitada no talude: acompanha a subida da rua e o caimento de lado
function laje(k, s0, s1, d0, d1, hex) { const p = (s, d) => k.at(s, d, k.alto(s, d)), n = (a, b) => { const v = b.map((q, i) => q - a[i]), l = Math.hypot(...v); return [v.map(q => q / l), l]; }, s = (s0 + s1) / 2, d = (d0 + d1) / 2, [u, L] = n(p(s0, d), p(s1, d)), [w, W] = n(p(s, d1), p(s, d0)), c = p(s, d); c[1] -= 0.16;
  const up = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]]; k.P.box(c, u, w, L / 2 + 0.03, 0.12, W / 2, hex, up[1] < 0 ? up.map(q => -q) : up); }
const talude = (a, z) => k => {                                                                                  // caminho estreito de concreto no pé do talude, lixeiras e caixas de drenagem
  for (let s = a; s < z; s += 2.5) laje(k, s, Math.min(z, s + 2.5), -6.75, -8.05, 0xb4b0a6);
  for (let s = a + 23; s < z; s += 64) { lixeira(k, s, -6.2); k.bc(s + 20, -5.6, 0, 1.6, 0.12, 1, 0xa8a69c); k.bc(s + 20, -5.6, 0.12, 1, 0.02, 0.5, PR); }
};

export function addBorbaGato(scene, world) {
  world = alisado(world);
  for (const [fn, s, d, L] of [[laboratorio, 30, 8, 260], [casaVista, 72, 12, 280], [arcanjo, 104, 10, 260], [taekwondo, 155, 8, 260], [coloniais, 240, 8, 260], [tijolinho, 378, 9, 240], [pecaRara, 443, 9, 280], [arena, 505, 8, 280], [naf, 890, 9, 280], [escolas, 985, -10, 320], [brasCubas, 960, 2, 260], [esquina, 1036, 0, 300], ...[100, 240, 380, 520, 660, 790].map(a => [talude(a, Math.min(a + 140, 914)), a + 70, -7, 300])]) {
    const P = parts(), S = new THREE.Group(), q = rua(s, d), k = local(P, S, world, s, d); k.alto = (a, b) => { const p = rua(a, b); return world.height(p.x, p.z) + 0.12 - k.y0; };
    k.P = P; fn(k); S.add(P.done()); scene.add(perto(S, q.x, world.height(q.x, q.z), q.z, L));
  }
}
