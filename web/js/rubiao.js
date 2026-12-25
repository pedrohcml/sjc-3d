// R. Dr. Rubião Júnior: praça do Museu Municipal, praça Dr. João Mendes, banca, Cemitério Padre Rodolfo Komórek, escultura da motocicleta e antena.
// Medidas do Street View (2024 e 2025) e do satélite de 2026. s = metros da R. Quinze para leste, d = distância do eixo (sul +, norte -). Os prédios ficam em tools/vias/rj.py.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';
import { via } from './cassiano.js';

const { rua, local } = via([[-688.4, -1741.4], [-424.3, -1791.2], [-51.6, -1857.3], [74.2, -1878.9], [180.6, -1895.5]]);
const ri = i => { const v = Math.sin(i * 127.1) * 43758.55; return v - Math.floor(v); };
const PR = 0x26282b, MET = 0x8e9294, BR = 0xf3f4f2, VM = 0xb82a2a, MAD = 0xb0683a, CON = 0xb4b2aa, TIJ = 0x9a4a38;
const banco = (k, s, d) => { for (const e of [-0.8, 0.8]) k.bc(s + e, d, 0.1, 0.12, 0.42, 0.5, CON); k.bc(s, d, 0.5, 2, 0.1, 0.5, 0xc8c4ba); k.bloco(s, d, 2, 0.5); };
function lampiao(k, s, d) { const y = k.alto(s, d); k.c(s, d, y, 0.16, 0.5, VM); k.c(s, d, y + 0.5, 0.07, 3.3, VM); for (const e of [-0.45, 0.45]) { k.viga([s, d, y + 3.7], [s + e, d, y + 3.95], 0.06, VM); k.c(s + e, d, y + 3.95, 0.2, 0.34, BR); k.c(s + e, d, y + 4.29, 0.24, 0.08, VM); } }
function museu(k) {
  for (const [s, d] of [[41.4, 14.4], [47.4, 13.4]]) { for (const e of [-1.7, 1.7]) k.bc(s + e, d, 0, 0.3, 0.45, 1.6, 0x7a4a2c); for (let i = 0; i < 8; i++) k.bc(s, d - 0.88 + i * 0.25, 0.45, 4.6, 0.09, 0.21, MAD); k.bloco(s, d, 4.6, 2); }                          // tablados de madeira
  for (let s = 61.6; s < 101; s += 3.95) k.bc(s, 11.9, -0.3, 4, 0.34, 6.4, 0xc8c4bc);                      // piso sob o andar avançado do Shopping Centro
  for (let i = 0; i < 5; i++) k.bc(31 + i * 6.2, 12, 0, 0.5, 0.03, 8, i % 2 ? 0xc89a8c : 0xc8a468);
  for (const [s, d, h] of [[33, 8.4, 2.6], [57, 8, 2.8]]) { k.bc(s, d, 0, 0.1, h, 0.1, MET); k.bc(s, d, h - 0.9, 0.9, 0.9, 0.06, 0x3a5a8a); }
}
function praca(k) {
  const guia = (a, b) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let i = 0; i < n; i++) { const p = [0, 1].map(j => { const t = (i + j) / n, s = a[0] + (b[0] - a[0]) * t, d = a[1] + (b[1] - a[1]) * t; return [s, d, k.alto(s, d) + 0.02]; }); k.viga(p[0], p[1], 0.3, TIJ, 0.18); } };
  for (const q of [[[146, 10.6], [193, 10.6], [172.4, 28.4], [166.6, 28.4]], [[140.4, 15], [161, 34.4], [161, 40.6], [140.4, 60]], [[198.6, 15], [178, 34.4], [178, 40.6], [198.6, 60]], [[146, 64.4], [193, 64.4], [172.4, 46.6], [166.6, 46.6]]]) q.forEach((p, i) => guia(p, q[(i + 1) % q.length]));     // canteiros de terra com guia de tijolo
  for (const [s, d] of [[158, 9.4], [180, 9.4], [187, 9.4], [146, 9.4], [153, 24], [186, 24], [153, 51], [186, 51]]) lampiao(k, s, d);
  for (const [s, d] of [[150, 9.6], [164, 9.6], [172, 9.6], [193, 9.6], [163, 33], [176, 33], [163, 42], [176, 42]]) banco(k, s, d);
  for (const [s, c] of [[155.4, 0x2f8a4a], [156.2, 0xe0b82a], [184, 0x2f8a4a]]) { k.bc(s, 9.3, 0.3, 0.5, 0.75, 0.45, c); k.bc(s, 9.3, 0, 0.1, 0.3, 0.1, MET); }
  for (const s of [165.4, 168.2, 171, 173.8]) for (const d of [35.6, 39.4]) { const y = k.alto(s, d); k.c(s, d, y, 0.2, 2.8, BR); k.bc(s, d, 2.8, 0.55, 0.14, 0.55, BR); k.bloco(s, d, 0.4, 0.4); }     // pergolado de colunas brancas
  for (const d of [35.6, 39.4]) k.bc(169.6, d, 2.94, 9.8, 0.22, 0.2, BR); for (let i = 0; i < 11; i++) k.bc(165 + i * 0.92, 37.5, 3.16, 0.12, 0.18, 5, 0xe4e4de);
  const s = 137.6, d = -8.4; k.bc(s, d, 0.55, 1.8, 0.9, 0.9, 0xc8ccce); for (const a of [-0.85, 0.85]) k.bc(s + a, d, 0.3, 0.05, 2, 0.05, MET); k.bc(s, d, 2.3, 2.6, 0.12, 1.8, 0xd83a2c); k.bc(s, d, 0.1, 0.5, 0.5, 1, PR); k.bloco(s, d, 1.8, 0.9);
}
function cemiterio(k) {
  const A = 0xf2cc2a, f = k.f(406.4, -4.1); k.bc(406.4, -5.4, 0, 4.6, 2.7, 2.4, A); k.bc(406.4, -5.4, 2.7, 5.2, 0.16, 3, 0xd8b020); k.bloco(406.4, -5.4, 4.6, 2.4);                                            // banca de jornal
  f.s('FAÇA AQUI! ANÚNCIOS', 0, 2.4, 0.13, 4.2, 0.4, '#f2cc2a', '#c8202a'); f.s('TROCA-TROCA', 0, 1.95, 0.13, 3.2, 0.36, '#f2cc2a', '#26282b'); f.b(0, 0.1, 0.05, 3, 1.5, 0.1, 0x8a8c8e); for (let i = 0; i < 5; i++) f.b(0, 0.3 + i * 0.28, 0.12, 3, 0.04, 0.05, 0x6a6c6e);
  for (let d = -11, n = 0; d > -70; d -= 5.2) for (let s = 413; s < 638; s += 3.1, n++) {                                                                                                                     // jazigos em quadras, com ruas entre elas
    if (ri(n * 1.7) < 0.14 || (s - 413) % 46 < 3 || (s > 526 && s < 551 && d < -15 && d > -34) || (s > 536 && s < 542 && d > -20)) continue;
    const c = [0xe4e2da, 0xb8b6b0, 0x8a8886, 0xc8bcae, 0x5a5856, 0xd8dcd8][Math.floor(ri(n * 3.1) * 6)], h = 0.45 + ri(n * 2.3) * 0.4, t = ri(n * 5.9);
    if (t > 0.93) { k.bc(s, d, 0, 2, 2.3, 2.4, c); k.bc(s, d, 2.3, 2.3, 0.2, 2.7, 0xd8d6ce); k.bc(s, d + 1.22, 0.1, 0.8, 1.7, 0.04, 0x4a4e52); k.bc(s, d, 2.5, 0.1, 0.7, 0.1, BR); k.bc(s, d, 2.85, 0.4, 0.1, 0.1, BR); k.bloco(s, d, 2, 2.4); }
    else { k.bc(s, d, 0, 1.4, h, 2.3, c); k.bc(s, d, h, 1.2, 0.06, 2.1, 0x9a9894); k.bc(s, d - 1, h, 1.1, 0.5 + t * 0.5, 0.18, c); if (t > 0.35) { k.bc(s, d - 1, h + 0.5 + t * 0.5, 0.1, 0.6, 0.1, BR); k.bc(s, d - 1, h + 0.75 + t * 0.5, 0.38, 0.09, 0.09, BR); } }
  }
}
function moto(k) {                                                                                    // motocicleta de sucata em cima do muro
  const y = 3.45, s = 802.8, d = -5.4, C = 0x5a4438; for (const e of [-0.8, 0.8]) for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, b = a + Math.PI / 5, Y = k.alto(s, d) + y + 0.45; k.viga([s + e + Math.cos(a) * 0.42, d, Y + Math.sin(a) * 0.42], [s + e + Math.cos(b) * 0.42, d, Y + Math.sin(b) * 0.42], 0.08, PR, 0.1); }
  const Y = k.alto(s, d) + y; k.viga([s - 0.8, d, Y + 0.45], [s, d, Y + 0.6], 0.12, C, 0.14); k.viga([s, d, Y + 0.6], [s + 0.5, d, Y + 0.95], 0.14, C, 0.16); k.viga([s + 0.8, d, Y + 0.45], [s + 0.45, d, Y + 1.25], 0.07, MET); k.viga([s + 0.42, d - 0.35, Y + 1.25], [s + 0.42, d + 0.35, Y + 1.25], 0.06, MET); k.viga([s - 0.7, d, Y + 0.9], [s + 0.05, d, Y + 0.88], 0.12, PR, 0.24); k.viga([s, d, Y + 1], [s + 0.42, d, Y + 1.05], 0.24, 0x8a3a2a, 0.24);
}
function antena(k) {                                                                                  // torre treliçada vermelha e branca atrás do muro
  const s = 803, d = 21, H = 30, N = 15, y = k.alto(s, d), L = j => 0.75 - 0.45 * j / N;
  for (let j = 0; j < N; j++) { const hex = j % 4 < 2 ? 0xc8322a : BR, a = L(j), b = L(j + 1), y0 = y + H * j / N, y1 = y + H * (j + 1) / N, P = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; P.forEach(([e, g], i) => { const [e2, g2] = P[(i + 1) % 4]; k.viga([s + e * a, d + g * a, y0], [s + e * b, d + g * b, y1], 0.09, hex); k.viga([s + e * a, d + g * a, y0], [s + e2 * b, d + g2 * b, y1], 0.05, hex); k.viga([s + e * a, d + g * a, y0], [s + e2 * a, d + g2 * a, y0], 0.05, hex); }); }
  k.bc(s, d, 0, 2, 0.3, 2, CON); k.bc(s, d, H, 0.1, 3, 0.1, MET); k.bloco(s, d, 1.8, 1.8);
}

export function addRubiao(scene, world) {
  for (const [fn, s, d, L] of [[museu, 40, 14, 320], [praca, 170, 36, 360], [cemiterio, 525, -30, 420], [moto, 803, -6, 260], [antena, 803, 21, 900]]) {
    const P = parts(), S = new THREE.Group(), q = rua(s, d), k = local(P, S, world, s, d); k.alto = (a, b) => { const p = rua(a, b); return world.height(p.x, p.z) + 0.12 - k.y0; };
    fn(k); S.add(P.done()); scene.add(perto(S, q.x, world.height(q.x, q.z), q.z, L));
  }
}
