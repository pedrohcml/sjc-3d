// Av. Dr. João Guilhermino: abrigos verdes, praças Kennedy, São João Bosco e Dr. Maurício Cury, mural da UBS, quiosques e totens.
// Medidas do Street View (2023 a 2025) e do satélite de 2026. s = metros da R. Euclides Miragaia para nordeste, d = distância do eixo (sudeste +, noroeste -). Os prédios ficam em tools/vias/jg.py.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';
import { via } from './cassiano.js';

const { rua, local } = via([[-965.4, -908.3], [-884.1, -987.4], [-766.5, -1104.5], [-717.5, -1148.1], [-612.6, -1248.1], [-497.6, -1361.4], [-475.8, -1382.1], [-418.4, -1431.6], [-387.2, -1460.6], [-384.6, -1462.6], [-364.6, -1471.8]]);
const VD = 0x2f6a4a, PR = 0x26282b, MET = 0x8e9294, BR = 0xf3f4f2, VM = 0xc8202a, MAD = 0x9a5c3a, CON = 0xb4b2aa;
const hx = c => '#' + c.toString(16).padStart(6, '0');

export function abrigo(k, s0, s1, d, cor = VD) {                                                            // cobertura em arco: apoios da frente e de trás, banco no fundo
  const e = Math.sign(d), L = s1 - s0, n = Math.max(1, Math.round(L / 6)), arco = [[-0.5, 2.5], [0.1, 2.78], [0.8, 2.92], [1.6, 2.86], [2.2, 2.6], [2.6, 2.1]];
  for (let i = 0; i <= n; i++) { const s = s0 + 0.2 + (L - 0.4) * i / n; k.bc(s, d + e * 0.2, 0, 0.16, 2.95, 0.22, cor); k.bc(s, d + e * 2.5, 0, 0.16, 2.4, 0.22, cor); }
  for (let i = 1; i < arco.length; i++) { const [a, b] = [arco[i - 1], arco[i]], y = k.alto((s0 + s1) / 2, d) + 0.2; k.viga([(s0 + s1) / 2, d + e * a[0], y + a[1]], [(s0 + s1) / 2, d + e * b[0], y + b[1]], 0.09, cor === PR ? 0x3a3c40 : 0x5f9a7c, L); for (let j = 0; j <= n; j++) { const s = s0 + 0.2 + (L - 0.4) * j / n; k.viga([s, d + e * a[0], y + a[1] - 0.08], [s, d + e * b[0], y + b[1] - 0.08], 0.14, cor, 0.16); } }
  for (let i = 0; i < 3; i++) k.bc((s0 + s1) / 2, d + e * (1.75 + i * 0.16), 0.62, L - 1.2, 0.05, 0.12, cor); for (let i = 0; i < 2; i++) k.bc((s0 + s1) / 2, d + e * 2.3, 0.85 + i * 0.2, L - 1.2, 0.12, 0.05, cor);
  for (let i = 0; i <= n * 2; i++) k.bc(s0 + 0.7 + (L - 1.4) * i / n / 2, d + e * 1.95, 0.1, 0.08, 0.52, 0.4, cor); k.parede(s0, d + e * 2.5, s1, d + e * 2.5);
}
export const banco = (k, s, d) => { for (const e of [-0.8, 0.8]) k.bc(s + e, d, 0.1, 0.12, 0.46, 0.5, CON); for (let i = 0; i < 3; i++) k.bc(s, d - 0.16 + i * 0.16, 0.56, 2, 0.06, 0.13, MAD); k.bloco(s, d, 2, 0.5); };
export function totem(k, s, d, w, h, hex, txt, fg = '#f4f4f1', deitado) {                                    // placa nas duas faces de quem vem pela avenida
  k.bc(s, d, 0.1, 0.36, h, w, hex); k.bloco(s, d, 0.4, w); if (txt) for (const r of ['N', 'S']) { const f = k.f(s, d, r), y = k.alto(s, d) + 0.1; if (deitado) f.s(txt, 0, y + h * 0.72, 0.2, w * 0.9, w * 0.34, hx(hex), fg); else [...txt].forEach((q, i) => f.s(q, 0, y + h - 0.35 - (i + 0.5) * (h - 0.9) / txt.length, 0.2, w * 0.6, (h - 0.9) / txt.length * 0.9, hx(hex), fg)); }
}
function kennedy(k) {
  abrigo(k, 131, 150, 8.2); abrigo(k, 157, 176, 8.2); abrigo(k, 201, 213, 8.2);
  for (let i = 0; i < 6; i++) { const s = 101.4 + i * 3.1; for (const e of [-1.2, 1.2]) k.bc(s + e, 9, 0.2, 0.07, 1.1, 0.07, MET); k.bc(s, 9, 1.24, 2.46, 0.07, 0.07, MET); for (let j = 1; j < 6; j++) k.bc(s - 1.2 + j * 0.4, 9, 0.4, 0.03, 0.8, 0.03, MET); }       // gradis da esquina
  k.bc(100, 13.6, 0, 0.5, 16, 0.5, VM); k.bc(100, 13.6, 7, 0.7, 0.3, 0.7, 0xa01820); k.bloco(100, 13.6, 0.6, 0.6);
  for (const s of [181.5, 184.6]) { k.bc(s, 13.6, 0.1, 1.4, 0.75, 1.4, BR); k.bc(s, 13.6, 0.3, 1.44, 0.22, 1.44, 0x6ab04a); k.bc(s, 13.6, 0.85, 1.1, 0.35, 1.1, 0x5f9a3c); k.bloco(s, 13.6, 1.4, 1.4); }
  carrinho(k, 176.8, 11.6, VM); for (const [s, d] of [[128, 14], [138, 19], [147, 27], [160, 25], [170, 20]]) banco(k, s, d);
}
function carrinho(k, s, d, hex) {                                                                     // carrinho de lanche com toldo
  k.bc(s, d, 0.55, 1.8, 0.9, 0.9, 0xc8ccce); k.bc(s, d, 1.45, 1.7, 0.5, 0.8, 0x9ab4b8); for (const a of [-0.85, 0.85]) for (const b of [-0.4, 0.4]) k.bc(s + a, d + b, 0.5, 0.05, 1.95, 0.05, MET); k.bc(s, d, 2.4, 2.6, 0.12, 1.8, hex); k.bc(s, d, 2.5, 2, 0.14, 1.2, hex); for (const b of [-0.88, 0.88]) k.bc(s, d + b, 2.24, 2.6, 0.18, 0.05, hex);
  for (const a of [-0.6, 0.6]) for (const b of [-0.5, 0.5]) k.bc(s + a, d + b, 0.12, 0.5, 0.5, 0.08, PR); k.bloco(s, d, 1.8, 0.9);
}
function mural(k) {                                                                                   // UBS: raios verdes saindo da porta
  const f = k.f(381.6, 13.86), W = 10.3, H = 8, borda = g => { const r = Math.min(W / Math.max(1e-6, Math.abs(Math.cos(g))), H / Math.max(1e-6, Math.sin(g))); return [r * Math.cos(g), 0.1 + r * Math.sin(g)]; };
  for (let i = 0; i < 13; i++) { const g = 0.12 + i * 0.226, a = borda(g), b = borda(g + 0.11); f.poli([[0, 0.1], a, b], 0.02, [0x9ad0b8, 0x6a9a8a, 0xb8e0cc][i % 3]); }
}
function bosco(k) {
  k.bc(325, 13, 0.1, 1.5, 0.5, 1.5, CON); k.bc(325, 13, 0.6, 1, 1.1, 1, 0xd8d6ce); const y = k.alto(325, 13); k.c(325, 13, y + 1.7, 0.36, 1.25, BR); k.c(325, 13, y + 2.4, 0.42, 0.5, BR); k.c(325, 13, y + 2.95, 0.19, 0.4, BR); for (const e of [-0.42, 0.42]) k.viga([325 + e, 13, y + 2.8], [325 + e * 1.1, 12.7, y + 2.2], 0.16, BR, 0.16); k.bloco(325, 13, 1.5, 1.5);
  for (const [s, d] of [[319, 13.6], [321.4, 13.6], [330, 11.4], [335, 13]]) banco(k, s, d);
}
function cury(k) {
  for (const [s, d] of [[700, -11], [708.6, -12.6], [716, -12.6], [724, -11.2], [732, -12.4], [740.4, -13.4], [709, -22], [719, -31], [731, -20]]) banco(k, s, d);
  for (const [s, d, h, c] of [[737.6, -23.4, 4.4, 0xa8c03a], [739.6, -24.4, 3.6, 0x3aa89a], [738.4, -25.2, 5, 0xd0c040]]) { k.bc(s, d, 0.1, 1.5, h, 0.24, c); k.bloco(s, d, 1.5, 0.3); }
  for (const [s, d] of [[702, -18], [718, -20], [735, -17]]) { k.bc(s, d, 0.1, 0.14, 4.6, 0.14, PR); k.bc(s, d, 4.6, 0.5, 0.4, 0.5, 0xe8e4d8); }
}
function quiosques(k) {
  const chapa = (s, d, ls, ld, cor, teto) => { const n = Math.round(ls / 0.5); for (let i = 0; i <= n; i++) for (const e of [-1, 1]) k.bc(s - ls / 2 + ls * i / n, d + e * (ld / 2 + 0.03), 0.15, 0.06, 2.3, 0.05, cor); k.bc(s, d, 2.62, ls + 0.7, 0.14, ld + 0.7, teto); for (let i = 0; i < n * 2; i++) k.bc(s - ls / 2 + ls * (i + 0.5) / n / 2, d, 2.76, 0.1, 0.06, ld + 0.7, teto); };
  chapa(77.8, 7.5, 3.6, 2.2, 0xd8d8d4, 0x7a4a36); chapa(660, 9.4, 4, 2.4, 0xc4c8c6, 0x3a6a9a); chapa(537, -7.2, 8, 2.4, 0x6ab0ba, 0x9ac8cc);
  abrigo(k, 648, 654.6, 7.8); abrigo(k, 566.4, 572, -7.4, PR); carrinho(k, 638, 10, 0x2a5ac0);
  totem(k, 489.6, 12.6, 1.6, 5.4, VM, 'Santander'); totem(k, 516.6, -10.6, 1.1, 4.4, 0x24489a, 'DANINN'); totem(k, 670.4, -10, 1.7, 5, 0xe85a24, 'FARMACONDE'); totem(k, 343.4, -11.6, 1.6, 5.4, 0xe8eeee, 'Raia', '#c8202a', 1); totem(k, 706.3, 9.8, 0.8, 3, 0xe0b82a, 'ESTACIONE', '#26282b');
}

export function addGuilhermino(scene, world) {
  for (const [fn, s, d, L] of [[kennedy, 150, 10, 420], [bosco, 326, 12, 320], [quiosques, 560, 0, 620], [cury, 720, -18, 320], [mural, 381, 13, 420]]) {
    const P = parts(), S = new THREE.Group(), q = rua(s, d), k = local(P, S, world, s, d); k.alto = (a, b) => { const p = rua(a, b); return world.height(p.x, p.z) + 0.12 - k.y0; };
    fn(k); S.add(P.done()); scene.add(perto(S, q.x, world.height(q.x, q.z), q.z, L));
  }
}
