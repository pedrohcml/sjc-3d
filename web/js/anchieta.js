// Av. Anchieta: Banca Esplanada, praças, mirante do Banhado, academia ao ar livre, totens, guarda-sóis e pontos de ônibus.
// Medidas do Street View (2021 a 2025) e do satélite de 2026. s = metros da rotatória da Barão do Rio Branco para a Av. São João, d = distância do eixo (lado sul +, lado do Banhado -). Os prédios ficam em tools/vias/ac.py.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';
import { via } from './cassiano.js';
import { banco } from './guilhermino.js';

const { rua, local } = via([[-2892.6,-483.5],[-2876.6,-489.4],[-2854.4,-499.8],[-2735.3,-565.0],[-2695.1,-584.9],[-2684.0,-591.2],[-2502.9,-742.3],[-2452.1,-781.1],[-2432.4,-790.5],[-2414.8,-795.7],[-2402.0,-797.0],[-2275.9,-801.8],[-1873.8,-803.6],[-1458.5,-809.7],[-1414.7,-812.9],[-1382.7,-811.9]]);
const PR = 0x26282b, MET = 0x9a9ea0, BR = 0xf3f4f2, VM = 0xc8302a, CON = 0xb4b2aa, AZ = 0x2a62b8, VD = 0x2f7a4a, MAD = 0x8a5a38, FL = 0xc83a86, TIJ = 0xa8705a;
const hx = c => '#' + c.toString(16).padStart(6, '0');
function sombra(k, s, d, hex, mesa = 0x8a6a48) { const y = k.alto(s, d); k.c(s, d, y, 0.05, 2.5, MET); for (let i = 0; i < 4; i++) k.c(s, d, y + 2.3 + i * 0.13, 1.5 - i * 0.36, 0.13, hex); k.c(s, d, y, 0.45, 0.75, mesa); }
function cadeira(k, s, d, hex) { k.bc(s, d, 0, 0.42, 0.45, 0.42, hex); k.bc(s, d + 0.2, 0.45, 0.42, 0.45, 0.06, hex); }
function mesa(k, s, d, hex, cad = MAD) { sombra(k, s, d, hex, cad); for (const e of [-0.9, 0.9]) cadeira(k, s + e, d, cad); }
function marco(k, s, d, w, h, hex, linhas, fg = '#f4f4f1', y0 = 0) {                                            // totem com linhas de texto nas duas faces
  k.bc(s, d, y0, 0.3, h, w, hex); if (y0) k.bc(s, d, 0, 0.2, y0, 0.2, MET); k.bloco(s, d, 0.3, w); const y = k.alto(s, d) + y0;
  for (const r of ['N', 'S']) linhas.forEach((t, i) => k.f(s, d, r).s(t, 0, y + h - 0.25 - (i + 0.5) * Math.min(0.7, (h - 0.4) / linhas.length), 0.17, w * 0.92, Math.min(0.5, (h - 0.4) / linhas.length * 0.8), hx(hex), fg));
}
function parada(k, s, d) { k.bc(s, d, 0, 0.12, 2.9, 0.34, 0x1f5a4a); k.bc(s, d, 2.1, 0.14, 0.6, 0.36, 0xe8ece8); }                          // poste verde do ponto de ônibus
function florada(k, s, d, w, y0, hex = FL) { const n = Math.round(w * 3); for (let i = 0; i < n; i++) { const a = s - w / 2 + (i + 0.5) * w / n, r = 0.3 + (i * 7 % 5) * 0.07; k.c(a, d + (i * 5 % 3 - 1) * 0.3, k.alto(a, d) + y0 + (i * 3 % 4) * 0.28, r, r * 0.9, i % 3 ? hex : 0x4e8a3a); } }     // primavera em flor
function piso(k, a, z, d0, d1, hex) { const n = Math.max(1, Math.round((z - a) / 4)); for (let i = 0; i < n; i++) { const w = (z - a) / n; k.bc(a + (i + 0.5) * w, (d0 + d1) / 2, 0, w + 0.02, 0.05, Math.abs(d1 - d0), hex); } }
function guarda(k, a, z, d, hex = 0x5a5e62) { const n = Math.round((z - a) / 2); for (let i = 0; i <= n; i++) k.bc(a + (z - a) * i / n, d, 0, 0.07, 1.05, 0.07, hex); for (let i = 0; i < n; i++) for (const y of [0.5, 1]) { const s = a + (z - a) * i / n, e = a + (z - a) * (i + 1) / n; k.viga([s, d, k.alto(s, d) + y], [e, d, k.alto(e, d) + y], 0.05, hex, 0.05); } k.parede(a, d, z, d); }

function praca(k) {                                                                                             // praça de árvores inclinadas e a banca
  for (const s of [48, 92, 128, 166]) { banco(k, s, 7.4); }
  for (const [a, b, c, d] of [[24, 6, 34, 13], [70, 6, 82, 14], [112, 6, 124, 14], [146, 6, 156, 13]]) for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8; k.bc(a + (c - a) * t, b + (d - b) * t, 0, 1.7, 0.05, 1.3, 0xb08a6a); }                  // trilhas de tijolo
  const s = 207, d = 11.6; k.bc(s, d, 0, 7.6, 0.7, 4.4, CON); k.bc(s, d, 0.7, 6, 2.7, 3, 0x4a9ac8); k.bc(s, d, 3.4, 6.6, 0.25, 3.6, 0x24507a); k.bloco(s, d, 7.6, 4.4);
  const y = k.alto(s, d), f = k.f(s, d - 1.5); f.b(-1.5, y + 0.8, 0.05, 2.5, 2.3, 0.1, 0xf0d838); f.s('VALE CAP', -1.5, y + 2.75, 0.12, 2.1, 0.4, '#4ab0d8', '#ffffff'); f.s('BANCA', -1.5, y + 2.2, 0.12, 1.6, 0.4, '#f0d838', '#24507a'); f.s('ESPLANADA', -1.5, y + 1.75, 0.12, 2.3, 0.4, '#f0d838', '#24507a'); f.s('AQUI TEM', -1.5, y + 1.15, 0.12, 1.6, 0.36, '#f0d838', '#3a8a4a');
  for (const a of [0.7, 2]) { f.b(a, y + 1.3, 0.05, 1.1, 1.8, 0.08, 0x3a7aa8); for (let i = 0; i < 7; i++) f.b(a, y + 1.4 + i * 0.24, 0.1, 1, 0.05, 0.05, 0x6ab0d8); }
  for (let i = 0; i < 4; i++) k.bc(s + 4.2 + i * 0.35, d - 0.6, 0, 0.36, 0.7 - i * 0.17, 1.8, 0x9a988e);
}
function oeste(k) {
  parada(k, 76, -8); florada(k, 85, -9.6, 5, 1.8);
  for (const s of [1.6, 4, 6]) sombra(k, s, -8.6, 0x2a2c2e); marco(k, 57.2, -9.4, 0.9, 3, 0xe8e6e0, ['Da Mata'], '#3a3432');
  { const s = 173, d = -8.6; k.bc(s, d, 0, 0.1, 2.6, 0.1, MET); }
  { const s = 181.4, d = -12.6; k.bc(s, d, 1, 0.12, 1, 2.6, BR); for (const r of ['N', 'S']) { k.f(s, d, r).s('ESTACIONAMENTO', 0, k.alto(s, d) + 1.7, 0.08, 2.4, 0.3, '#f3f4f2', '#26282b'); k.f(s, d, r).s('ESPLANADA', 0, k.alto(s, d) + 1.3, 0.08, 2, 0.3, '#f3f4f2', '#26282b'); } }
  { const s = 239, d = -8.1; k.f(s, d + 0.35).s('(12) 3921.3000', 0, k.alto(s, d) + 1.2, 0.04, 2.4, 0.5, '#f3f4f2', '#2a4a8a'); }
  florada(k, 260, 11.2, 5, 2.6); florada(k, 261, 12.4, 4, 3.2);
}
function centro(k) {
  marco(k, 344.6, 11.2, 1.5, 3.4, 0xe8ecee, ['bellsub', 'CURSOS DE', 'MERGULHO'], '#24508a'); parada(k, 321, 9.4);
  marco(k, 334.2, -10.4, 1.1, 4.4, 0x26302e, ['S. Freitas', 'ADVOGADOS']);
  { const s = 404, d = -8.6, y = k.alto(s, d); k.bc(s, d, 0, 0.12, 4.2, 0.12, MET); k.c(s, d, y + 4.4, 0.9, 0.3, VM); k.bc(s, d, 2.4, 0.3, 2, 0.6, VM); k.bc(s, d, 4, 0.3, 1.5, 1.5, VM); for (const r of ['N', 'S']) k.f(s, d, r).s('CHAVEIRO', 0, y + 4.75, 0.17, 1.4, 0.4, '#c8302a', '#f4f4f1'); }     // placa em forma de chave
  marco(k, 431.6, 13.6, 1.1, 3.8, 0x8a8e92, ['rca']); marco(k, 452.8, -9.4, 0.8, 3, 0x4a2e26, ['BOU', 'DOIR'], '#e8dcc8');
  for (const d of [-12, -16]) mesa(k, 465.2, d, 0xf0ece0); parada(k, 480, -8.2); parada(k, 500, 9);
  marco(k, 505.6, -9.4, 1.5, 3, 0x2a7a90, ['Spazio', 'pediátricas'], '#e8c890', 1.6);
}
function hungaria(k) {
  marco(k, 562.4, 12.6, 0.9, 3.6, 0x1e2022, ['1039']); marco(k, 583, 11.2, 1, 6.6, 0xe0562a, ['H', 'U', 'N', 'G', 'Á', 'R', 'I', 'A']);
  k.bc(637, 10.8, 0, 0.5, 4.6, 1.2, 0xa8a69e); marco(k, 649.8, 9.8, 1.3, 3.8, 0x5a6064, ['crescere', '929']);
  { const s = 646.6, d = -14.8, y = k.alto(s, d); k.c(s, d + 0.2, y + 5, 0.1, 1.6, 0x2458b8); }
  k.bc(676, 16.6, 0, 0.5, 2.8, 0.5, 0x4a8ab0); k.bc(677.6, 16.6, 0, 0.5, 2.6, 0.5, 0x4a8ab0); k.bc(682, 16.6, 0, 0.5, 2.6, 0.5, 0x4a8ab0);
}
function banhado(k) {                                                                                           // calçadão de tijolo e o mirante
  florada(k, 764, 13.4, 14, 0.9); for (const s of [728, 746, 806, 850]) banco(k, s, -7);
  piso(k, 916, 946, -8, -17, 0xb08464); guarda(k, 916, 946, -17); for (const d of [916, 946]) { for (let i = 0; i < 4; i++) k.bc(d, -9.5 - i * 2, 0, 0.07, 1.05, 0.07, 0x5a5e62); k.viga([d, -8, k.alto(d, -8) + 1], [d, -17, k.alto(d, -17) + 1], 0.05, 0x5a5e62, 0.05); k.parede(d, -8, d, -17); }
  for (const s of [922, 931, 940]) banco(k, s, -14.6); parada(k, 908, -6.6); florada(k, 968, -8, 5, 0.4);
  marco(k, 915, 12.2, 1.2, 4, AZ, ['URO', 'CENTRO']);
  for (const s of [945, 958]) k.c(s, 9, k.alto(s, 9), 0.35, 0.9, 0xe8e6e0);
}
function yasai(k) {
  mesa(k, 1027, 10.2, 0x6ab89a, 0x9a5a30); mesa(k, 1019, 10.2, 0x6ab89a, 0x9a5a30); marco(k, 1076.6, 10.6, 1.1, 3.4, 0x1e2022, []);
  for (const s of [1064.8, 1070.4]) for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; k.c(s + Math.cos(a) * 0.35, 9.2 + Math.sin(a) * 0.35, k.alto(s, 9.2), 0.11, 3.7 + (i * 5 % 3) * 0.18, i % 2 ? 0xb8a58c : 0x9a876e); }                 // pilares de galhos da Mango
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.25 * Math.sqrt(i); k.c(1034 + Math.cos(a) * r, -10 + Math.sin(a) * r, k.alto(1034, -10), 0.06, 5 + (i * 7 % 5) * 0.6, i % 3 ? 0x7a9a3a : 0x9aae4a); }                                     // touceira de bambu
}
function fatima(k) {                                                                                            // Praça Nossa Senhora de Fátima
  const c = 1103, d = 17, y = k.alto(c, d); k.c(c, d, y - 0.1, 4.6, 0.5, 0xe8ecec); k.c(c, d, y + 0.36, 4.2, 0.08, 0x3aa8c0); k.c(c, d, y + 0.4, 0.6, 1.2, 0xd8d8d2); k.c(c, d, y + 1.6, 0.3, 1.4, 0xf0f0ee); k.c(c, d, y + 2.9, 0.22, 0.4, 0xf0f0ee); k.bloco(c, d, 8, 8);
  for (const s of [1096, 1101, 1107]) banco(k, s, 10.6); parada(k, 1108.6, 9);
  for (let i = 0; i < 5; i++) k.bc(1123 - i * 1.2, 12 + i * 1.3, 0, 2.2, 0.07, 0.8, 0xe8e6de);
}
function freitas(k) {
  for (const [s, d] of [[1202, 11.4], [1199, 12.4], [1196.4, 11.2]]) { const y = k.alto(s, d); k.c(s, d, y, 0.05, 2.6, MET); k.c(s, d, y + 1.5, 0.22, 1.1, 0x6a2a44); k.c(s, d, y, 0.5, 0.75, 0x4a3426); for (const e of [-0.9, 0.9]) cadeira(k, s + e, d, 0x4a3426); }
  marco(k, 1280.6, 10.8, 2, 4.6, 0x8a2436, ['Pizza1'], '#f0c838', 1); 
}
function mabecor(k) {
  { const d = 11.5, s = 1330; k.bc(s, d, 1, 15.6, 1.3, 0.06, PR); k.f(s, d - 0.03).s('a arte que abraça o sentir', 0, k.alto(s, d) + 1.65, 0.03, 13, 0.8, '#26282b', '#f4f4f1'); }
  { const d = 11.5, s = 1317, y = k.alto(s, d); k.bc(s, d, 1.1, 4.6, 1.2, 0.2, 0x4a4442); k.f(s, d - 0.1).s('Casa', 0, y + 2, 0.03, 1.6, 0.36, '#4a4442', '#f4f4f1'); k.f(s, d - 0.1).s('MABECOR', 0, y + 1.55, 0.03, 3.4, 0.5, '#4a4442', '#f4f4f1'); }
  marco(k, 1311.4, 10.2, 1.8, 2.6, PR, []);
  piso(k, 1345, 1361, -7.4, -14.6, 0x2f6ab0); piso(k, 1348, 1358, -9.6, -12.6, 0xe0b83a); guarda(k, 1345, 1361, -14.8);                                       // academia ao ar livre
  for (const [s, d, h] of [[1347, -9, 1.4], [1350, -12.8, 1.7], [1353.4, -9, 1.3], [1356.6, -12.8, 1.7], [1359.4, -9.4, 1.4]]) { const y = k.alto(s, d); k.bc(s, d, 0, 1.4, 0.12, 0.5, AZ); for (const e of [-0.5, 0.5]) k.c(s + e, d, y, 0.06, h, AZ); k.viga([s - 0.5, d, y + h], [s + 0.5, d, y + h], 0.08, 0xf0c838, 0.08); k.bc(s, d + 0.2, 0.5, 0.5, 0.08, 0.4, 0xf0c838); k.bloco(s, d, 1.4, 0.6); }
  marco(k, 1400.4, 11.8, 1.8, 2, AZ, ['RE/MAX', 'GT TERRA'], '#f4f4f1', 2.4); k.bc(1402.6, 10.4, 0, 0.1, 2.6, 0.8, 0x5a2a7a);
}
function diacov(k) {                                                                                            // pergolado de hera e Praça Alexandra Diacov
  for (let i = 0; i <= 6; i++) { const s = 1418.8 + i * 1.7; for (const d of [11.6, 14.8]) k.c(s, d, k.alto(s, d), 0.09, 2.7, 0x5a4030); k.bc(s, 13.2, 2.7, 0.14, 0.16, 4, 0x6a4a34); }
  for (let i = 0; i < 30; i++) k.bc(1418.9 + i * 0.35, 11.5 + (i * 7 % 5) * 0.75, 2.8, 0.7, 0.22 + (i % 3) * 0.08, 1, [0x4e6a34, 0x7a5a3a, 0x5a7a3a][i % 3]);
  { const s = 1471.6, d = 11.4, y = k.alto(s, d); k.bc(s, d, 0, 0.22, 3.4, 0.22, PR); k.bc(s, d, 3.2, 0.18, 1.5, 1.2, 0xe8dcc0); k.bc(s, d, 3.4, 0.22, 1.1, 0.8, 0x8a3a2a); }
  for (const [s, d] of [[1484, 10.6], [1494, 11.4], [1502, 10.6]]) banco(k, s, d); for (let i = 0; i < 9; i++) k.bc(1481 + i * 2.2, 13 + i * 0.7, 0, 2.4, 0.05, 1.6, 0xb0a894);
  parada(k, 1506, 9); k.bc(1420, -6.4, 0, 0.6, 1, 0.5, VD); guarda(k, 1409, 1413, -6.6, AZ);
}

export function addAnchieta(scene, world) {
  for (const [fn, s, d, L] of [[praca, 120, 9, 300], [oeste, 130, -6, 320], [centro, 420, 0, 320], [hungaria, 610, 5, 300], [banhado, 860, -4, 340], [yasai, 1045, 4, 300], [fatima, 1106, 14, 280], [freitas, 1230, 10, 280], [mabecor, 1350, 2, 300], [diacov, 1455, 8, 300]]) {
    const P = parts(), S = new THREE.Group(), q = rua(s, d), k = local(P, S, world, s, d); k.alto = (a, b) => { const p = rua(a, b); return world.height(p.x, p.z) + 0.12 - k.y0; };
    fn(k); S.add(P.done()); scene.add(perto(S, q.x, world.height(q.x, q.z), q.z, L));
  }
}
