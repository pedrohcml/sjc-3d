// Rua Quinze de Novembro: pista em bloquete, calçadas de ladrilho, sacada da Biblioteca, quina curva da Poupafarma, rampa do Itaú, bancas, bicicletário, floreiras e luminárias.
// Medidas do Street View (abril de 2024 e agosto de 2025). s = metros da praça da Matriz para o sul, d = distância do eixo (oeste +, leste -). As lojas ficam em tools/vias/qz.py.
// Luminárias: posições lidas nas fotos no lado oeste; no leste, entre s 160 e 200 e depois de 380, é estimativa pelo passo de ~28 m.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';
import { via } from './cassiano.js';
import { textura, area, fita as desenha } from './sete.js';

const { rua, local, pisa } = via([[-714.4, -2175.7], [-718.4, -2168.4], [-721.5, -2164.5], [-728.0, -2160.5], [-742.3, -2157.3], [-750.2, -2153.8], [-753.4, -2150.7], [-754.0, -2147.0], [-752.9, -2135.0], [-738.8, -2055.8], [-736.9, -2048.2], [-708.3, -1874.7], [-688.4, -1741.4]]);
const ri = i => { const v = Math.sin(i * 127.1) * 43758.55; return v - Math.floor(v); };
const MET = 0x8e9294, GRA = 0xb4b0a8, MAD = 0x9a7450, TUR = 0x2fa8a0, VM = 0xc8202a, CRE = 0xf0dca8, OCR = 0xc89838, AM = 0xf2c230, PR = 0x232528, CALC = 0.73;

// ---------------------------------------------------------------- piso
const graos = (g, W, H, q, f) => { for (let y = 0; y < H; y += q) for (let x = 0; x < W; x += q) { g.fillStyle = `rgba(${ri(x + y * 7) > 0.5 ? '255,245,225' : '40,32,26'},${ri(x * 3 + y) * f})`; g.fillRect(x, y, q, q); } g.fillStyle = 'rgba(50,42,34,.22)'; for (let y = 0; y < H; y += q) g.fillRect(0, y, W, 1.2); for (let x = 0; x < W; x += q) g.fillRect(x, 0, 1.2, H); };
const bloquete = () => textura(384, 768, g => {                                                    // blocos intertravados com a linha branca tracejada no meio
  for (let y = 0; y < 64; y++) for (let x = -1; x < 17; x++) { const e = y % 2 ? 12 : 0, c = 122 + ri(x + y * 31) * 26 | 0; g.fillStyle = `rgb(${c},${c - 4},${c - 10})`; g.fillRect(x * 24 + e, y * 12, 23, 11); g.fillStyle = 'rgba(52,50,46,.5)'; g.fillRect(x * 24 + e, y * 12 + 11, 24, 1); g.fillRect(x * 24 + e + 23, y * 12, 1, 12); }
  g.fillStyle = 'rgba(236,234,226,.85)'; for (const y of [60, 316, 572]) g.fillRect(188, y, 8, 128); });
// calçada: u = 0 na guia, 1 na fachada
const ladrilho = () => textura(384, 768, g => {
  g.fillStyle = '#c9ab6c'; g.fillRect(0, 0, 384, 768); g.fillStyle = '#9b9288'; g.fillRect(0, 0, 60, 768); g.fillStyle = '#8c5a50'; g.fillRect(60, 0, 150, 768); g.fillStyle = '#dcb23c'; g.fillRect(210, 0, 22, 768);
  area(g, '#c9ab6c', [60, 180], [210, 256], [60, 332]); area(g, '#7d7872', [60, 560], [210, 484], [210, 636]); area(g, '#8c5a50', [384, 420], [232, 512], [384, 604]); graos(g, 384, 768, 12, 0.1); });
const praca = () => textura(384, 768, g => { g.fillStyle = '#cdbd98'; g.fillRect(0, 0, 384, 768); g.fillStyle = '#d8b65a'; g.fillRect(232, 0, 20, 768); area(g, '#a5695a', [0, 60], [230, 192], [0, 324]); area(g, '#a5695a', [384, 444], [252, 576], [384, 708]); g.fillStyle = '#9b9288'; g.fillRect(0, 372, 384, 40); graos(g, 384, 768, 12, 0.09); });
const mosaico = () => textura(384, 768, g => { for (let y = 0; y < 64; y++) for (let x = 0; x < 32; x++) { const o = (x + y) % 16 < 4 ? '#3f5f94' : (x - y + 64) % 16 < 3 ? '#cbbb9a' : '#8f979d'; g.fillStyle = o; g.fillRect(x * 12, y * 12, 11.2, 11.2); } });
function piso(P, S, w) {
  const B = bloquete(), L = ladrilho(), C = praca(), k = local(P, S, w, 200, 0), anda = [], fita = (r, S, w, s0, s1, d0, d1, t, h) => { desenha(r, S, w, s0, s1, d0, d1, t, h); anda.push([s0, s1, Math.min(d0, d1), Math.max(d0, d1), h]); };
  for (const [a, b, h] of [[57, 88, 0.54], [88, 136.6, 0.46], [152.5, 317, 0.46]]) fita(rua, S, w, a, b, -2.95, 2.95, B, h);
  for (const [a, b, e, t, d = 8.7] of [[57, 137, 1, L], [57, 134.4, -1, L], [152.5, 318, 1, L], [152.5, 262, -1, L], [269.5, 318, -1, C, 9.4], [337.5, 462, 1, C, 8.4], [337.5, 462, -1, L]]) {
    const g = a > 330 ? 5.1 : 2.95; fita(rua, S, w, a, b, e * g, e * d, t, CALC);
    for (let s = a; s < b - 0.5; s += 3) { const s1 = Math.min(b, s + 3), p = rua(s, e * g), q = rua(s1, e * g); k.viga([s, e * g, w.height(p.x, p.z) + CALC + 0.02 - k.y0], [s1, e * g, w.height(q.x, q.z) + CALC + 0.02 - k.y0], 0.24, GRA, 0.26); }     // guia de granito
  }
  for (let d = 8.6; d < 43; d += 5) fita(rua, S, w, 224, 231.6, d, d + 5, L, CALC); fita(rua, S, w, 357.4, 383.7, -13, -8.6, mosaico(), CALC); fita(rua, S, w, 383.7, 395.8, -12, -8.6, L, CALC);
  for (const [a, b] of [[363, 377], [424, 433], [441, 450]]) fita(rua, S, w, a, b, 8.4, a === 363 ? 22 : 15, C, CALC);
  pisa(w, anda);
}

// ---------------------------------------------------------------- prédios: o que passa da fachada reta
function sacada(k) {                                                                               // Biblioteca: sacada de frente curva com balaústres
  const N = 16, p = (i, r = 0) => { const t = i / N * 2 - 1; return [157.4 + 3.9 * t, -8.6 + (1.5 - r) * Math.sqrt(1 - t * t * 0.86)]; };
  for (let i = 0; i < N; i++) { const [a, b] = [p(i), p(i + 1)], m = (a[0] + b[0]) / 2, prof = (a[1] + b[1]) / 2 + 8.6; k.b(m, -8.6 + prof / 2, 4.5, 0.5, 0.26, prof, 0xf0ece0); k.viga([...a, 5.6], [...b, 5.6], 0.16, OCR, 0.24); k.viga([...a, 4.76], [...b, 4.76], 0.1, CRE, 0.2); k.c(m, prof - 8.6 - 0.02, 4.84, 0.075, 0.64, 0xf4f0e8); k.c(m, prof - 8.6 - 0.02, 5, 0.11, 0.2, 0xf4f0e8); }
  for (const s of [153.9, 156, 158.8, 160.9]) { k.b(s, -8.2, 3.9, 0.22, 0.6, 0.7, 0xf4f0e8); k.b(s, -8.4, 3.4, 0.2, 0.5, 0.3, 0xf4f0e8); }
}
function quina(k) {                                                                                // Poupafarma: canto em curva com as janelas acompanhando
  const s = 133.1, d = -11, R = 2.4; k.c(s, d, 0, R, 17, 0xd0c4ac); k.c(s, d, 3.3, R + 0.16, 1.8, 0xd8242c); k.c(s, d, 3.36, R + 0.19, 0.16, AM); k.c(s, d, 4.9, R + 0.19, 0.16, 0xf0f0ee); k.c(s, d, 0.1, R + 0.06, 3.1, 0xc81c28);
  for (let n = 0; n < 4; n++) { k.c(s, d, 5.6 + 2.7 * n, R + 0.14, 0.14, 0xb8ac94); k.c(s, d, 6.05 + 2.7 * n, R + 0.05, 1.5, 0x5a6468); for (let i = 0; i <= 6; i++) { const g = i / 6 * Math.PI / 2; k.c(s + (R + 0.06) * Math.sin(g), d + (R + 0.06) * Math.cos(g), 6.05 + 2.7 * n, 0.07, 1.5, 0xb8b0a0); } }
  k.c(s, d, 16.6, R + 0.14, 0.5, 0xb8ac94);
}
function itau(k) {                                                                                 // patamar, escada no meio, rampa em Z e corrimão até a calçada
  k.b(253.8, -17.4, 0, 13.8, 0.9, 3.2, 0x8e9294); for (let i = 0; i < 5; i++) k.b(254.6, -15.6 + i * 0.34, 0, 3.4, 0.75 - i * 0.16, 0.36, 0xa8a8a4); k.bloco(248.6, -17.4, 3, 3);
  k.viga([257, -15, 0.86], [260.6, -15, 0.5], 0.16, 0xa8a8a4, 1.4); k.viga([260.6, -13.4, 0.5], [256.8, -13.4, 0.02], 0.16, 0xa8a8a4, 1.4); k.b(260.6, -14.2, 0, 1, 0.5, 3, 0x9a9a96);
  const corr = (...q) => { for (let i = 1; i < q.length; i++) for (const h of [0.5, 0.95]) k.viga([q[i - 1][0], q[i - 1][1], q[i - 1][2] + h], [q[i][0], q[i][1], q[i][2] + h], 0.05, 0xc0c4c6, 0.05); for (const [s, d, y] of q) k.c(s, d, y, 0.035, 0.97, 0xc0c4c6); };
  corr([256.6, -14.2, 0.9], [258.6, -14.2, 0.7], [259.8, -14.2, 0.55]); corr([256.6, -12.6, 0.02], [258.8, -12.6, 0.28], [261, -12.6, 0.5], [261, -15.8, 0.5]); corr([252.8, -15.8, 0.9], [252.8, -13.9, 0.05]); corr([256.4, -15.8, 0.9], [256.4, -13.9, 0.05]); corr([247.2, -15.9, 0.9], [250, -15.9, 0.9], [252.8, -15.9, 0.9]);
  k.b(249, -11.6, 0.02, 3.4, 0.02, 4.4, 0x3a6ab8); for (const s of [247.3, 250.7]) k.b(s, -11.6, 0.03, 0.12, 0.02, 4.4, 0xf0f0ee);                                    // vaga PCD
}

// ---------------------------------------------------------------- bancas e quiosques; lado do balcão virado para a rua
function banca(P, S, w, s, d, ls, ld, h, corpo, testada, txt, fg = '#ffffff', x) {
  const k = local(P, S, w, s, d), e = Math.sign(d); k.b(s, d, 0, ls, h, ld, corpo); k.b(s, d, h - 0.62, ls + 0.7, 0.62, ld + 0.7, testada); k.b(s, d, h, ls + 0.9, 0.1, ld + 0.9, 0xd8d6d0); k.bloco(s, d, ls, ld);
  const hx = '#' + testada.toString(16).padStart(6, '0');
  for (const [f, W, D] of [[k.f(s, d), ls, ld / 2], [k.f(s, d, 'N'), ld, ls / 2], [k.f(s, d, 'S'), ld, ls / 2]]) {
    if (txt) f.s(txt, 0, h - 0.31 - 0.15, D + 0.37, Math.min(W, 4.4), 0.46, hx, fg); f.b(0, 0.8, D + 0.02, W - 0.5, h - 1.75, 0.05, 0x3a3634);
    const n = Math.round((W - 0.5) / 0.5); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) f.b(-(W - 0.5) / 2 + (i + 0.5) * (W - 0.5) / n, 0.85 + j * (h - 1.8) / 3, D + 0.07, 0.4, (h - 1.8) / 3 - 0.08, 0.04, [0xe8503a, 0xf0c840, 0x3a7ac0, 0xeceae4, 0x4aa868, 0xd86a9a][ri(i * 7 + j * 3 + s) * 6 | 0]);
  }
  x?.(k, e);
}
function bancas(P, S, w) {
  banca(P, S, w, 45, 11, 5, 3, 2.9, TUR, VM, 'BANCA MATRIZ'); banca(P, S, w, 50.5, -12.5, 2.6, 2.4, 2.8, 0x5a9a90, BEGE, '');
  banca(P, S, w, 274.8, -8.6, 4.6, 2.8, 2.9, TUR, VM, 'O PREZÃO', '#f2d040', k => { k.c(278.2, -8, 0, 0.05, 3, 0xd8d8d8); k.b(278.2, -8.4, 1, 0.05, 1.9, 0.75, 0x2a5ac8); });
  banca(P, S, w, 302, -9.4, 4.4, 2.8, 2.9, TUR, VM, 'BANCA');
  banca(P, S, w, 370.5, 11.4, 6.6, 3.4, 3, 0x3f7a58, VM, 'DAS FLORES', '#ffffff', k => { for (let i = 0; i < 14; i++) { const s = 367.4 + i * 0.48, h = 0.35 + ri(i) * 0.3; k.c(s, 8.9 - (i % 2) * 0.4, 0, 0.17, 0.26, 0x9a5a3a); k.c(s, 8.9 - (i % 2) * 0.4, 0.26, 0.22, h, 0x4f8a3c); k.c(s, 8.9 - (i % 2) * 0.4, 0.26 + h, 0.19, 0.14, [0xe0407a, 0xf0c840, 0xf0f0ee, 0xc8202a][i % 4]); } });
  banca(P, S, w, 428, 10.6, 5.6, 2.8, 2.9, TUR, 0x2a5aa8, 'BANCA DOS CONCURSOS'); banca(P, S, w, 446, 10.6, 5.6, 2.8, 2.9, TUR, VM, 'Claro', '#ffffff', k => { for (let i = 0; i < 4; i++) k.b(446, 8.7 - i * 0.28, 2.2 - i * 0.1, 5.4, 0.07, 0.3, 0x2a5ac0); });
}
const BEGE = 0xd8c8a4;

// ---------------------------------------------------------------- mobiliário
function luminaria(k, s, d) {                                                                    // poste cinza de dois braços curvos: o comprido sobre a pista, o curto sobre a calçada
  const e = Math.sign(d), y = k.alto(s, d); k.c(s, d, y, 0.14, 0.5, MET); k.c(s, d, y, 0.075, 6.2, MET);
  const braco = (o, L, h0, h1) => { let a; for (let i = 0; i <= 6; i++) { const t = i / 6, q = [s, d + o * L * t ** 1.5, y + h0 + (h1 - h0) * Math.sin(t * Math.PI / 2)]; if (a) k.viga(a, q, 0.08, MET, 0.08); a = q; } k.b(s, a[1] + o * 0.25, a[2], 0.26, 0.1, 0.62, 0x5a5e60); k.b(s, a[1] + o * 0.25, a[2] - 0.02, 0.2, 0.03, 0.5, 0xf4f2e4); };
  braco(-e, 2.3, 6, 8); braco(e, 1.2, 5.4, 6.4);
}
const floreira = (k, s, d, h = 1) => { k.bc(s, d, 0.16, 1.5, 0.72, 0.95, 0x7a5a3c); for (let i = 0; i < 9; i++) for (const e of [-0.5, 0.5]) k.bc(s - 0.68 + i * 0.17, d + e, 0.18, 0.11, 0.72, 0.05, MAD); for (let i = 0; i < 9; i++) k.bc(s - 0.5 + (i % 3) * 0.5, d - 0.25 + (i / 3 | 0) * 0.25, 0.85, 0.42, (0.4 + ri(i + s) * 0.6) * h, 0.4, [0x4f8a3c, 0x5f9d45, 0x3f7634][i % 3]); k.bloco(s, d, 1.5, 0.95); };
const banco = (k, s, d) => { for (const e of [-0.8, 0.8]) k.bc(s + e, d, 0.16, 0.12, 0.44, 0.5, 0x5a5e60); for (let i = 0; i < 4; i++) k.bc(s, d - 0.21 + i * 0.14, 0.6, 2, 0.06, 0.11, MAD); k.bloco(s, d, 2, 0.5); };
function bicicleta(k, s, d) {                                                                      // atravessada: rodas no plano do eixo d
  const y = k.alto(s, d), aro = o => { for (let i = 0; i < 10; i++) { const g = i / 10 * 2 * Math.PI, h = (i + 1) / 10 * 2 * Math.PI; k.viga([s, d + o + 0.33 * Math.cos(g), y + 0.36 + 0.33 * Math.sin(g)], [s, d + o + 0.33 * Math.cos(h), y + 0.36 + 0.33 * Math.sin(h)], 0.05, PR, 0.05); } };
  aro(-0.52); aro(0.52); for (const [a, b] of [[[-0.52, 0.36], [-0.05, 0.36]], [[-0.05, 0.36], [-0.2, 0.85]], [[-0.2, 0.75], [0.36, 0.8]], [[-0.05, 0.36], [0.36, 0.75]], [[0.52, 0.36], [0.34, 1]], [[-0.52, 0.36], [-0.2, 0.75]]]) k.viga([s, d + a[0], y + a[1]], [s, d + b[0], y + b[1]], 0.06, AM, 0.06);
  k.b(s, d - 0.2, y + 0.88, 0.14, 0.06, 0.26, PR); k.b(s, d + 0.34, y + 1, 0.5, 0.04, 0.04, PR); k.b(s, d + 0.62, y + 0.78, 0.3, 0.22, 0.24, PR);
}
function mobilia(P, S, w) {
  const k = local(P, S, w, 230, 0); k.alto = (s, d) => { const q = rua(s, d); return w.height(q.x, q.z) + CALC - k.y0; };
  for (const [e, L] of [[1, [98, 128, 157, 186, 216, 246, 276, 305]], [-1, [84, 110, 133, 162, 190, 212, 240, 265, 292, 319]]]) for (const s of L) luminaria(k, s, e * 3.6);
  for (const [e, L] of [[1, [341, 369, 397, 425, 453]], [-1, [345, 372, 400, 428, 455]]]) for (const s of L) luminaria(k, s, e * 5.7);
  for (const [s, d] of [[88, 4], [119.6, 4], [200, 4.1], [235, 4], [259.6, 4.6], [289, 4], [99, -4], [128, -4], [176, -4], [229, -4], [283, -4.4], [298, -4.4], [352.4, -6.3], [380.6, -6.3], [407, -6.3], [433, -6.3]]) floreira(k, s, d);
  for (const [s, d] of [[90.4, 4], [202.4, 4.1], [262.2, 4.6], [291.4, 4], [101.4, -4], [178.4, -4], [285.4, -4.4], [300.4, -4.4], [382.8, -6.3], [409.2, -6.3]]) banco(k, s, d);
  for (const [s, d, h] of [[226, 16, 1.2], [229, 24, 1.2], [226, 32, 1.2]]) floreira(k, s, d, h);
  for (let i = 0; i < 6; i++) { const s = 251 + i * 2.2, y = k.alto(s, -4.4); let a; for (let j = 0; j <= 8; j++) { const g = j / 8 * Math.PI, q = [s + 0.42 * Math.cos(g), -4.4, y + 0.42 + 0.4 * Math.sin(g)]; if (a) k.viga(a, q, 0.07, 0x3a7a4a, 0.07); a = q; } for (const e of [-0.42, 0.42]) k.c(s + e, -4.4, y, 0.035, 0.46, 0x3a7a4a); }    // paraciclos verdes em U
  for (let i = 0; i < 6; i++) bicicleta(k, 311.6 + i * 0.95, -6.6); { const y = k.alto(318, -5); k.b(317.8, -5, y, 0.5, 2.7, 0.2, AM); const f = k.f(317.8, -5, 'N'); f.s('BIKE SJC', 0, k.alto(317.8, -5) + 2.2, 0.27, 0.5, 0.22, '#f2c230', '#232528'); }
  { const y = k.alto(316, -22); for (const o of [-1.8, 1.8]) k.c(316, -22 + o, y, 0.06, 2.5, VM); for (let i = 0; i < 5; i++) k.b(315.4 + i * 0.36, -22, y + 2.45 + Math.sin((i + 0.5) / 5 * Math.PI) * 0.22, 0.4, 0.07, 4.4, VM); k.b(315.8, -22, y + 0.45, 0.4, 0.07, 3, 0xb98a55); }     // ponto de ônibus na Cel. José Monteiro
  for (const [s, d, h, c] of [[284, -10.2, 1.4, 0xeceae4], [291, -10.2, 1.4, 0xeceae4], [376, 9.3, 1.5, 0x4a7a5a], [378, 9.3, 1.3, 0x4a7a5a], [380, 9.3, 1.5, 0x5a8a68]]) { k.bc(s, d, 0.1, 1.1, h, 0.5, c); k.bc(s, d, h + 0.1, 1.16, 0.06, 0.56, 0x8a8c8a); k.bloco(s, d, 1.1, 0.5); }
  // bordas de concreto dos canteiros
  const borda = (d, a, b, h = 0.3) => { for (let s = a; s < b - 0.3; s += 4) k.viga([s, d, k.alto(s, d) + h], [Math.min(b, s + 4), d, k.alto(Math.min(b, s + 4), d) + h], h + 0.25, 0xdcdad2, 0.24); };
  for (const [a, b] of [[338, 363], [377, 424], [433, 441], [450, 461]]) borda(8.5, a, b, 0.22); for (const [a, b] of [[279, 298], [305, 310.6]]) borda(-9.6, a, b);
  const pq = (s, d) => !((s > 247 && s < 252) || (s > 330 && s < 338)); for (let i = 0; i < 17; i++) for (const e of [-1, 1]) { const s = 343 + i * 6.7; if (ri(i * 3 + e) > 0.16 && pq(s) && s < 454) k.carro(s, e * 4.05, 's', i * 2 + e); }      // carros parados dos dois lados
}

export function addQuinze(scene, world) {
  const predios = (P, S, w) => { const k = local(P, S, w, 157, -8.6); sacada(k); quina(local(P, S, w, 134, -7)); itau(local(P, S, w, 254, -9)); };
  for (const [fn, s, d, L] of [[piso, 230, 0, 900], [predios, 200, -8, 700], [bancas, 230, 0, 600], [mobilia, 230, 0, 600]]) { const P = parts(), S = new THREE.Group(), q = rua(s, d); fn(P, S, world); S.add(P.done()); scene.add(perto(S, q.x, world.height(q.x, q.z), q.z, L)); }
}
