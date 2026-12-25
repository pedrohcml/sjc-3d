// Av. Barão do Rio Branco: abrigos, ponto de táxi, entrada, totem e mastros da ETEP, barracas da esquina, totens das lojas e guarda-sóis.
// Medidas do Street View (2021 a 2025) e do satélite de 2026. s = metros da R. Pascoal Moreira para a Av. São João, d = distância do eixo (lado de fora da curva +, de dentro -). Os prédios ficam em tools/vias/bb.py.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';
import { via } from './cassiano.js';
import { abrigo, banco, totem } from './guilhermino.js';

const { rua, local } = via([[-2024.8,-499.1],[-2031.3,-498.1],[-2039.1,-498.2],[-2047.9,-499.7],[-2214.1,-542.2],[-2245.3,-547.7],[-2272.7,-550.3],[-2288.6,-550.4],[-2308.0,-549.1],[-2327.2,-546.5],[-2346.7,-542.3],[-2361.8,-538.0],[-2383.7,-530.0],[-2401.3,-521.4],[-2415.2,-513.5],[-2424.7,-507.1],[-2443.5,-493.2],[-2464.5,-474.9],[-2472.8,-466.9],[-2485.2,-451.6],[-2504.8,-418.0],[-2515.4,-396.8],[-2528.2,-363.6],[-2531.2,-352.5],[-2534.1,-333.8],[-2536.0,-306.6],[-2536.2,-294.7],[-2533.7,-166.6],[-2529.7,-19.0],[-2526.5,12.5],[-2524.9,24.1],[-2523.1,31.4],[-2515.3,53.7],[-2509.4,68.2],[-2506.3,75.2],[-2497.0,92.6],[-2493.2,99.3],[-2482.5,115.4],[-2472.6,127.7],[-2464.9,136.4],[-2456.6,144.2],[-2444.4,154.6],[-2425.6,168.1],[-2415.2,174.3],[-2401.2,181.9],[-2391.1,186.7],[-2346.0,204.3]]);
const PR = 0x26282b, MET = 0x9a9ea0, BR = 0xf3f4f2, VM = 0xc8302a, CON = 0xb4b2aa, AZ = 0x2a62b8, VD = 0x2f7a4a;
const hx = c => '#' + c.toString(16).padStart(6, '0');
function sombra(k, s, d, hex, mesa = 0x8a6a48) { const y = k.alto(s, d); k.c(s, d, y, 0.05, 2.5, MET); for (let i = 0; i < 4; i++) k.c(s, d, y + 2.3 + i * 0.13, 1.5 - i * 0.36, 0.13, hex); k.c(s, d, y, 0.45, 0.75, mesa); }
function cadeira(k, s, d, hex) { k.bc(s, d, 0, 0.42, 0.45, 0.42, hex); k.bc(s, d + 0.2, 0.45, 0.42, 0.45, 0.06, hex); }
function mastros(k, S, d, h = 7) { for (const [s, hex] of S) { const y = k.alto(s, d); k.c(s, d, y, 0.05, h, 0xd8dcdc); if (hex) { k.bc(s + 0.7, d, h - 1.1, 1.3, 0.9, 0.04, hex); } } }
function marco(k, s, d, w, h, hex, linhas, fg = '#f4f4f1', y0 = 0) {                                            // totem baixo com linhas de texto nas duas faces
  k.bc(s, d, y0, 0.3, h, w, hex); if (y0) k.bc(s, d, 0, 0.2, y0, 0.2, MET); k.bloco(s, d, 0.3, w); const y = k.alto(s, d) + y0;
  for (const r of ['N', 'S']) linhas.forEach((t, i) => k.f(s, d, r).s(t, 0, y + h - 0.25 - (i + 0.5) * Math.min(0.7, (h - 0.4) / linhas.length), 0.17, w * 0.92, Math.min(0.5, (h - 0.4) / linhas.length * 0.8), hx(hex), fg));
}
function leste(k) { totem(k, 102.3, 12.6, 1.2, 5, AZ, 'Sisprime'); totem(k, 130.6, 12.6, 1.1, 4.2, 0x6a3a2a, 'Clemenza'); for (const s of [97, 101, 105]) sombra(k, s, -14.4, 0xe8d8b0); }
function urban(k) {
  marco(k, 223, 12.4, 1.2, 3.6, PR, ['Bom', 'café'], '#e8d8b0'); marco(k, 236.8, 12.6, 1, 4.4, 0x8a8e90, ['URBAN', 'ARTS']);
  for (const [s, d] of [[223.6, 23], [226, 21]]) { k.c(s, d, k.alto(s, d), 0.4, 0.75, 0x8a6a48); cadeira(k, s - 0.8, d, PR); cadeira(k, s + 0.8, d, PR); }
  for (const s of [250, 252.6, 255]) { k.c(s, -14, k.alto(s, -14), 0.4, 0.75, 0x8a6a48); cadeira(k, s - 0.7, -14, 0xa8643a); cadeira(k, s + 0.7, -14, 0xa8643a); }
}
function marinella(k) {
  abrigo(k, 291, 294.6, 10.6, VD);
  { const s = 298, d = 17, y = k.alto(s, d); for (const [a, b] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) k.bc(s + a, d + b, 0, 0.14, 2.3, 0.14, 0x8a5a38); for (let i = 0; i < 5; i++) k.bc(s, d, 2.3 + i * 0.26, 3.8 - i * 0.76, 0.26, 3.8 - i * 0.76, 0xa85a3a); }                 // quiosque do parquinho
  for (const [a, b, h] of [[295, 15, 1.5], [294.6, 18, 1.8]]) { k.bc(a, b, 0, 0.1, h, 1.2, 0xe0483a); k.viga([a, b, k.alto(a, b) + h], [a + 1.8, b, k.alto(a, b) + 0.2], 0.08, 0xf0c038, 0.6); }                                                        // escorregadores
  for (const s of [295, 299, 303.4, 307.8, 312]) { sombra(k, s, 21.8, 0xf4f0e6, 0xf0ece4); for (const e of [-0.9, 0.9]) cadeira(k, s + e, 21.8, 0xc83a30); }
  marco(k, 317.7, 13, 1.1, 5.6, 0x8a8e90, ['GRISSINI'], '#f0d060');
  { const s = 345, d = 14.6; k.bc(s, d, 0, 3.4, 0.9, 0.3, 0x8ac81e); }
}
function esplanada(k) {
  abrigo(k, 386, 391.4, -8.8, VD); marco(k, 445, 13, 1.1, 6, 0x9a9ea0, []); banco(k, 469, 11.4); mastros(k, [[479, 0x2f8a4a], [480.6, 0xf4f4f2], [482.2, 0x2456b0]], 14.6);
  marco(k, 471, -12.4, 1, 3.6, PR, ['JACUZZI']); marco(k, 504, -11.6, 1.2, 5, 0xe8541e, ['my', 'box']);
}
function gusmao(k) {
  k.bc(629.9, 12.4, 0, 0.3, 4.4, 1.1, VM); k.bc(629.9, 12.4, 0, 0.34, 1.4, 1.14, PR); k.bloco(629.9, 12.4, 0.3, 1.1); for (const r of ['N', 'S']) k.f(629.9, 12.4, r).s('Japonesa', 0, k.alto(629.9, 12.4) + 3.6, 0.17, 1, 0.4, '#c8302a', '#f4f4f1');
  for (const s of [655.6, 658, 660.4]) { const d = -15.6, y = k.alto(s, d); k.c(s, d, y + 0.9, 0.36, 0.7, 0x8a6a48); for (const e of [-0.7, 0.7]) k.bc(s + e, d, 0.9, 0.42, 0.9, 0.42, 0x3a3c40); }
  k.bc(704, 12, 0, 0.3, 6.2, 1.3, BR); k.bc(704, 12, 4, 0.34, 2.2, 1.34, 0xe8622a); k.bloco(704, 12, 0.3, 1.3); for (const r of ['N', 'S']) k.f(704, 12, r).s('SUPERA', 0, k.alto(704, 12) + 5.1, 0.18, 1.2, 0.5, '#e8622a', '#f4f4f1');
}
function etep(k) {
  { const s0 = 821, s1 = 827, d = 10.6; for (const s of [s0, 824, s1]) for (const e of [0, 1.8]) k.bc(s, d + e, 0, 0.12, 2.4, 0.12, VM); k.bc(824, d + 0.9, 2.4, 6.6, 0.5, 2.6, VM); k.bc(824, d + 1.8, 0.4, 5.6, 0.1, 0.4, 0xe8e4dc); k.parede(s0, d + 2, s1, d + 2);
    k.f(824, d - 0.4).s('ESPLANADA TÁXI', 0, k.alto(824, d) + 2.65, 0.03, 5.8, 0.36, '#c8302a', '#f4f4f1'); }                                               // ponto de táxi
  k.bc(832, 12, 0, 1.1, 1.5, 0.6, 0x9a9ea0); k.bloco(832, 12, 1.1, 0.6);
  marco(k, 848.4, 13.8, 1.8, 3.8, BR, ['ETEP', 'FACULDADES'], '#2a4a9a');
  { const c = 858.6, R = 8, n = 12; for (let i = 0; i < n; i++) { const p = t => [c - R + 2 * R * t, 17, k.alto(c, 17) + 3 + Math.sin(Math.PI * t) * 1.3]; k.viga(p(i / n), p((i + 1) / n), 0.22, 0x9aa2a6, 6.4); } for (const s of [851, 866.2]) for (const d of [14.4, 19.6]) k.c(s, d, k.alto(s, d), 0.16, 3.1, 0x8a9094);
    k.bc(858.6, 17, 0, 2, 2.7, 3.4, 0xd8dcdc); k.bc(858.6, 17, 1, 2.06, 1.1, 3.46, 0x4a5c68); k.bloco(858.6, 17, 2, 3.4); for (const [a, e] of [[857.2, -1], [860, 1]]) { const y = k.alto(a, 17); k.bc(a, 15.6, 0, 0.3, 1, 0.3, 0xe8a030); k.viga([a, 15.6, y + 0.9], [a + e * 5, 15.6, y + 0.9], 0.1, BR, 0.1); } }           // cobertura em arco, guarita e cancelas
  mastros(k, [[870, 0x2f8a4a], [871.8, 0xf4f4f2], [873.6, 0x2456b0]], 16, 8);
  k.bc(896, 16, 0, 2.4, 0.5, 2.4, CON); k.bc(896, 16, 0.5, 0.9, 2.8, 0.5, 0x8a8e90); k.c(896, 16, k.alto(896, 16) + 3.3, 0.5, 0.5, 0xb8a060); k.bloco(896, 16, 2.4, 2.4);
  for (const s of [838, 883, 912]) { const y = k.alto(s, 16); k.c(s, 16, y, 0.06, 4, MET); k.c(s, 16, y + 4, 0.3, 0.4, 0xf0ecd8); }
  abrigo(k, 912, 917.6, 10.2, VD);
  for (const s of [930.6, 933.4]) { const d = 11.2, y = k.alto(s, d); for (const a of [-1.2, 1.2]) for (const b of [-1.1, 1.1]) k.c(s + a, d + b, y, 0.04, 2.3, MET); for (let i = 0; i < 3; i++) k.bc(s, d, 2.3 + i * 0.24, 2.7 - i * 0.8, 0.24, 2.5 - i * 0.74, AZ); k.bc(s, d, 0, 2, 0.9, 0.7, 0xe8e4dc); k.bloco(s, d, 2.6, 2.4); }                                   // barracas
}
function onodera(k) {
  marco(k, 825, -11.4, 1.1, 5, 0xe88aa8, ['Onodera']); k.bc(866, -11.6, 0, 0.36, 6, 1.1, PR); k.bloco(866, -11.6, 0.36, 1.1); for (const r of ['N', 'S']) k.f(866, -11.6, r).s('Faccia', 0, k.alto(866, -11.6) + 5, 0.2, 1, 0.4, '#26282b', '#e8c86a');
  for (const s of [785, 789]) { const d = -12.4, y = k.alto(s, d); for (const a of [-1.3, 1.3]) for (const b of [-1, 1]) k.c(s + a, d + b, y, 0.04, 2.3, MET); for (let i = 0; i < 3; i++) k.bc(s, d, 2.3 + i * 0.2, 3 - i * 0.8, 0.2, 2.4 - i * 0.7, VD); k.bc(s, d, 0, 2.2, 0.9, 0.7, 0xe8e4dc); k.bloco(s, d, 2.8, 2.2); }
}
function sul(k) {
  { const s = 984.4, d = -11.6, y = k.alto(s, d); k.bc(s, d, 0, 0.4, 2.6, 0.3, PR); k.c(s, d - 0.5, y + 0.1, 0.55, 0.3, PR); k.bc(s, d - 0.5, 0.1, 0.36, 1, 1, PR); k.bc(s, d - 0.5, 1.4, 0.36, 0.9, 0.8, PR); k.bc(s, d - 0.5, 0.35, 0.4, 0.5, 0.45, 0xd0d0cc); k.bc(s, d - 0.45, 1.65, 0.4, 0.4, 0.35, 0xd0d0cc); k.bloco(s, d - 0.3, 0.5, 1.2); }        // letra B da Bontempo
  marco(k, 1027.9, 16.6, 1.2, 4.6, 0xd02a34, ['CNA']); mastros(k, [[1003.4, 0x2f8a4a], [1005, 0xf4f4f2], [1006.6, 0x2456b0]], 15.6); marco(k, 1039, -12.4, 1.1, 6, PR, ['DOM', 'DA CARNE']);
  for (const s of [1026, 1029.6, 1033]) sombra(k, s, -21.6 + 6, 0xe8d8b0);
}
function saoJoao(k) {
  k.bc(1135.6, -11.4, 0, 0.34, 5.4, 1.2, BR); k.bc(1135.6, -11.4, 3.4, 0.38, 1.6, 1.24, VM); k.bloco(1135.6, -11.4, 0.34, 1.2); for (const r of ['N', 'S']) k.f(1135.6, -11.4, r).s('ICBEU', 0, k.alto(1135.6, -11.4) + 4.2, 0.2, 1.1, 0.5, '#c8302a', '#f4f4f1');
  marco(k, 1153.5, -11.4, 1.2, 4.6, 0x34373b, ['KIKOS']); marco(k, 1186, -11.6, 1.1, 5, PR, ['1169', 'BOX']); marco(k, 1203, 12.4, 1.2, 4.6, 0x2a4a9a, ['BB', 'Estilo'], '#f0c838'); mastros(k, [[1200, 0x4a3a9a]], -11.6, 5);
  for (const e of [-1.4, 1.4]) k.bc(1106 + e, -14, 0, 0.2, 0.5, 3, CON); for (const e of [-1.4, 1.4]) k.bc(1106, -14 + e, 0, 3, 0.5, 0.2, CON); k.bloco(1106, -14, 3, 3);
}

export function addBarao(scene, world) {
  for (const [fn, s, d, L] of [[leste, 110, 5, 300], [urban, 235, 5, 300], [marinella, 305, 12, 300], [esplanada, 440, 5, 320], [gusmao, 660, 5, 300], [etep, 870, 12, 340], [onodera, 820, -11, 300], [sul, 1010, 5, 300], [saoJoao, 1160, 3, 320]]) {
    const P = parts(), S = new THREE.Group(), q = rua(s, d), k = local(P, S, world, s, d); k.alto = (a, b) => { const p = rua(a, b); return world.height(p.x, p.z) + 0.12 - k.y0; };
    fn(k); S.add(P.done()); scene.add(perto(S, q.x, world.height(q.x, q.z), q.z, L));
  }
}
