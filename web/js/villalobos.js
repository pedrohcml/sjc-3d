// Av. Heitor Villa Lobos: totens, abrigos, quadro de lojas da galeria, Posto Ledz, praça dos restaurantes, mureta do viaduto e placas da Santa Casa.
// Medidas do Street View (2017 a 2025) e do satélite de 2026. s = metros da Av. São João para leste, d = distância do eixo (sul +, norte -). Os prédios ficam em tools/vias/hv.py.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';
import { via } from './cassiano.js';
import { abrigo, banco, totem } from './guilhermino.js';

const { rua, local } = via([[-2087.4, 728.4], [-2056.9, 694.0], [-1999.1, 624.9], [-1911.1, 524.9], [-1850.5, 450.5], [-1805.1, 404.0], [-1792.3, 395.6], [-1776.6, 388.0], [-1754.4, 384.7], [-1733.7, 386.0], [-1573.3, 408.9], [-1466.3, 425.8], [-1419.6, 431.0], [-1343.5, 441.1], [-1145.5, 472.4], [-1032.7, 488.2], [-994.9, 494.3], [-946.8, 505.4], [-846.3, 539.2], [-833.8, 542.3], [-824.4, 546.4], [-711.8, 583.9], [-636.4, 608.3], [-579.7, 622.2]]);
const PR = 0x26282b, MET = 0x9a9ea0, BR = 0xf3f4f2, VM = 0xc8302a, CON = 0xb4b2aa, AZ = 0x2a62b8, VD = 0x2f7a4a, AM = 0xf0c038;
const redondo = (k, s, d, r = 1.5) => { const y = k.alto(s, d); k.c(s, d, y, r, 0.5, CON); k.c(s, d, y + 0.5, r - 0.2, 0.06, 0x6a5a40); k.bloco(s, d, r * 1.7, r * 1.7); };       // banco redondo em volta da árvore
function sombra(k, s, d, hex) { const y = k.alto(s, d); k.c(s, d, y, 0.05, 2.5, MET); for (let i = 0; i < 4; i++) k.c(s, d, y + 2.3 + i * 0.13, 1.5 - i * 0.36, 0.13, hex); k.c(s, d, y, 0.4, 0.75, 0x8a6a48); }
function placa(k, s, d, h, L, H, hex, linhas, fg = '#f4f4f1') {                                                 // placa em dois postes, lida dos dois sentidos
  for (const e of [-1, 1]) k.bc(s, d + e * L * 0.4, 0, 0.1, h + H, 0.1, MET); k.bc(s, d, h, 0.12, H, L, hex); const y = k.alto(s, d);
  for (const r of ['N', 'S']) linhas.forEach((t, i) => k.f(s, d, r).s(t, 0, y + h + H - (i + 0.5) * H / linhas.length, 0.08, L * 0.92, H / linhas.length * 0.7, '#' + hex.toString(16).padStart(6, '0'), fg));
}
function oeste(k) {
  placa(k, 53.6, 8, 2.2, 1.1, 0.9, PR, ['624']); for (let i = 0; i < 3; i++) k.bc(63.5 + i * 2.2, -7.6, 0.35, 1.7, 0.5, 0.5, [0xc83a30, PR, 0x3a5a8a][i]);
  for (const s of [153, 157, 161]) { k.c(s, 7.4, k.alto(s, 7.4), 0.45, 0.75, 0x7a4a2a); for (const e of [-0.8, 0.8]) k.bc(s + e, 7.4, 0, 0.4, 0.5, 0.4, 0x6a3a22); }                // mesas do Espetinho da Ema
  for (const s of [22.4, 27.8]) k.viga([s, 14.4, k.alto(s, 14.4) + 1], [s + 4, 14.4, k.alto(s, 14.4) + 1], 0.09, VM, 0.1);
}
function tomas(k) {
  totem(k, 178, 8.8, 1.6, 5.4, PR, 'SãoPaulo'); totem(k, 236.6, -7.4, 1.3, 4.6, 0x3a3c42, 'Boulevard'); 
  const y = k.alto(238, 9); for (const a of [237, 240.4, 243.8]) k.bc(a, 8.6, 0, 0.12, 0.9, 0.12, VM); k.viga([237, 8.6, y + 0.85], [243.8, 8.6, k.alto(243.8, 8.6) + 0.85], 0.08, VM, 0.08);
}
function galeria(k) {                                                                                  // totem com o quadro das lojas da galeria
  const s = 307.6, d = 8.4, y = k.alto(s, d); for (const e of [-0.9, 0.9]) k.bc(s, d + e, 0, 0.16, 5.6, 0.16, MET); k.bc(s, d, 1.6, 0.16, 4, 2, BR);
  for (const r of ['N', 'S']) { const f = k.f(s, d, r); f.s('GALERIA', 0, y + 5.25, 0.1, 1.8, 0.5, '#f0b828', '#3a2a20'); [0xc8302a, 0x3a8ac8, 0x6ab83a, 0xe0dce4, 0x2a2624, 0xe8b0c0].forEach((c, i) => f.b(0, y + 1.7 + i * 0.54, 0.1, 1.8, 0.46, 0.03, c)); } k.bloco(s, d, 0.3, 2);
}
function ema(k) {
  for (const s of [389.4, 393, 396.6, 400.2]) sombra(k, s, -8.6, s % 2 > 1 ? 0xc84a30 : 0xe8d8b0);
  totem(k, 430, 9, 1.7, 7, 0xe8642a, 'FARMA', '#ffffff'); totem(k, 484.6, 8.6, 1.2, 4.6, VM, 'SEM PARAR'); totem(k, 446.4, 9.4, 1.5, 6.4, 0x1f4fc0, 'LEDZ'); totem(k, 429.4, -8.4, 1.4, 5.6, AZ, 'Raia');
  for (const [s, d] of [[452, 14.6], [463, 14.6], [474, 14.6]]) { k.bc(s, d, 0, 3, 0.18, 1.2, CON); for (const e of [-0.8, 0.8]) { k.bc(s + e, d, 0.18, 0.8, 1.7, 0.6, 0xe8642a); k.bc(s + e, d, 1.2, 0.82, 0.4, 0.62, PR); } k.bloco(s, d, 3, 1.2); }                                               // bombas
  totem(k, 526, 7.6, 0.9, 3.4, PR, 'JE');
}
function sanja(k) {
  abrigo(k, 621, 629, 5.4); totem(k, 709, 9, 1.2, 4.6, BR, 'filtro', '#2a7ab8'); placa(k, 580, -6.2, 2.4, 1.6, 1, AZ, ['EXCLUSIVO', 'USUÁRIOS']);
  redondo(k, 768.4, 10, 1.7); for (let i = 0; i < 6; i++) k.c(768.4 + Math.cos(i) * 0.8, 10 + Math.sin(i) * 0.8, k.alto(768.4, 10) + 0.5, 0.35, 0.8, 0x4e8a3a);
}
function praca(k) {
  for (const [s, d] of [[765.6, -8.4], [777, -8.6], [789, -8.6], [801, -8.6]]) redondo(k, s, d); for (const [s, d] of [[771, -14], [783, -14], [795, -14], [808, -10], [818, -8.6]]) banco(k, s, d);
  for (const s of [774, 792, 812]) { k.c(s, -11.6, k.alto(s, -11.6), 0.06, 3.6, PR); k.c(s, -11.6, k.alto(s, -11.6) + 3.6, 0.28, 0.4, 0xf0ecd8); }
  totem(k, 848.4, -9, 1.6, 6, PR, 'SãoPaulo'); totem(k, 855.4, 8.6, 1.1, 4, BR, 'MEDVALE', '#3a3c40');
}
function clinicas(k) { abrigo(k, 1048, 1054, 5.4); k.bc(1073, 8.6, 0, 1.3, 1.9, 0.9, 0xc8bca4); for (let i = 0; i < 3; i++) k.bc(1073, 8.6, 1.9 + i * 0.14, 1.8 - i * 0.5, 0.14, 1.3 - i * 0.36, 0xb8583a); k.bc(1073, 8.1, 0.8, 0.7, 0.8, 0.08, 0x8a8c8e); k.bloco(1073, 8.6, 1.3, 0.9); }
function saida(k) { abrigo(k, 1216, 1222, 5.4); }
function santa(k) {
  totem(k, 1487.4, 7.4, 1.1, 3.8, AZ, '1940'); totem(k, 1599.4, -7, 1.3, 4.6, AZ, 'INTERNAÇÃO'); placa(k, 1489.6, -7.6, 2.3, 1.7, 1, AZ, ['SANTA CASA', 'ESTACIONAMENTO']);
  for (const e of [-1, 1]) { const s = 1498 + e * 6, y = k.alto(s, -14.6); k.c(s, -14.6, y, 0.1, 1, AM); k.viga([s, -14.6, y + 0.95], [s - e * 3.2, -14.6, y + 0.95], 0.1, VM, 0.08); }
  { const s = 1512, y = k.alto(s, 9), n = 14; for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + Math.PI * i / n, b = a + Math.PI / n, p = t => [s + Math.sin(t) * 3, 9.4, y + 2.4 + Math.cos(t) * 0.9]; k.viga(p(a), p(b), 0.14, BR, 3); } for (const e of [-2.9, 2.9]) for (const d of [8.1, 10.7]) k.c(s + e, d, y, 0.08, 2.5, BR); }     // cobertura curva da portaria
  { const f = k.f(1550.8, 7.6), y = k.alto(1550.8, 7.6); f.s('O VALE TEM VOZ!', 3.1, y + 2.3, 0.42, 5.4, 0.7, '#23252b', '#f4f4f1'); f.s('VALE RECORDS', 3.1, y + 1.4, 0.42, 4.6, 0.6, '#23252b', '#e8b030'); f.b(-3.6, y + 0.2, 0.42, 2, 2.3, 0.04, 0x6a6e78); f.b(-3.6, y + 1.5, 0.45, 1.1, 0.9, 0.04, 0xd8b090); f.b(-3.6, y + 1.5, 0.48, 1.2, 0.4, 0.04, 0x2a2c30); }     // mural do muro preto
}
function fim(k) { totem(k, 1684.6, -8.4, 1.7, 7, 0xe8602a, '', '#fff'); k.bc(1686, -7.4, 0, 3.4, 0.7, 1.4, 0xa8a090); k.bc(1686, -7.4, 0.7, 3, 0.35, 1.1, 0x4e8a3a); k.bloco(1686, -7.4, 3.4, 1.4); }

export function addVillaLobos(scene, world) {
  for (const [fn, s, d, L] of [[oeste, 90, 6, 300], [tomas, 210, 5, 300], [galeria, 307.6, 8.4, 300], [ema, 440, 5, 380], [sanja, 680, 5, 340], [praca, 806, -8, 340], [clinicas, 1060, 7, 280], [saida, 1219, 6, 260], [santa, 1545, 2, 380], [fim, 1685, -8, 320]]) {
    const P = parts(), S = new THREE.Group(), q = rua(s, d), k = local(P, S, world, s, d); k.alto = (a, b) => { const p = rua(a, b); return world.height(p.x, p.z) + 0.12 - k.y0; };
    fn(k); S.add(P.done()); scene.add(perto(S, q.x, world.height(q.x, q.z), q.z, L));
  }
}
