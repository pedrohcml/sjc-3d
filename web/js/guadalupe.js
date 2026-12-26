// Av. Guadalupe: mureta entre as pistas, ponte de gradil verde em arcos, abrigos, totens de loja e posto, pórtico de sinalização, murais e letreiros pintados em muro.
// Medidas do Street View (2025) e do satélite de 2026. s = metros da R. Urupê para oeste, d = distância do eixo da pista norte (norte +, sul -). Os prédios ficam em tools/vias/gd.py.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { perto } from './shoppings.js';
import { via } from './cassiano.js';
import { abrigo } from './guilhermino.js';
import { marco, letra, preco } from './cidadejardim.js';

const { rua, local } = via([[-1274.2,3497.6],[-1289.3,3510.8],[-1295.2,3516.8],[-1305.8,3530.7],[-1309.6,3534.4],[-1319.4,3538.8],[-1332.2,3539.2],[-1356.1,3539.0],[-1420.4,3535.8],[-1466.3,3535.1],[-1561.3,3531.2],[-1659.4,3525.8],[-1754.5,3522.5],[-1927.2,3514.0],[-1933.7,3514.4],[-2036.4,3512.5],[-2129.0,3508.7],[-2161.5,3508.2]]);
const PR = 0x26282b, MET = 0x9a9ea0, BR = 0xf3f4f2, VM = 0xc8302a, CON = 0xb4b0a4, AZ = 0x2a62b8, VD = 0x2f7a4a;
function mureta(k, a, z, grade) {                                                                               // concreto que segura a pista sul, mais alta; guard-rail por cima onde a foto mostra
  const n = Math.ceil((z - a) / 2), l = (z - a) / n; for (let i = 0; i < n; i++) { const s = a + l * (i + 0.5); k.fita(s - l / 2, -5, s + l / 2, -5, -0.6, 1.2, 1.1, CON);
    if (grade) { k.bc(s, -5, 0.6, 0.12, 0.6, 0.12, MET); for (const y of [0.78, 1]) k.fita(s - l / 2, -4.9, s + l / 2, -4.9, y, 0.13, 0.08, 0xaab0b2); } }
  k.parede(a, -5, z, -5);
}
function leste(k) {
  for (const [d, a, z] of [[6.3, 62, 86], [-17.6, 60, 83]]) {                                                   // ponte: mureta branca e gradil verde em ondas
    const l = z - a, y = s => k.alto(s, d), n = 40; k.bc((a + z) / 2, d, -0.4, l, 1.3, 0.3, 0xd4d2ca); k.parede(a, d, z, d);
    for (let i = 0; i <= n; i++) { const s = a + l * i / n, h = 0.75 + 0.45 * Math.abs(Math.sin(i / n * Math.PI * 4)); k.c(s, d, y(s) + 0.9, 0.025, h, 0x3a8a8a); if (i % 5 === 0) k.c(s, d, y(s) + 0.9, 0.05, 1.25, 0x2f7a7a); }
    for (const f of [0, 0.5]) for (let i = 0; i < n; i++) { const p = t => [a + l * t / n, d, y((a + z) / 2) + 1.65 + 0.45 * Math.sin((t / n * 4 + f) * Math.PI * 2) * 0.99]; k.viga(p(i), p(i + 1), 0.06, 0x3a8a8a, 0.06); }
  }
  mureta(k, 110, 150, 1); mureta(k, 150, 200);
  for (const s of [122, 125, 129, 133]) { const y = k.alto(s, 7.6); k.c(s, 7.6, y - 0.1, 0.4, 0.45, 0xeceae4); }                                                            // pedras brancas do canteiro
}
function meio(k) {
  for (const [a, z] of [[213, 302], [314, 395], [406, 490]]) mureta(k, a, z);
  marco(k, 297, 6.6, 1.7, 2, PR, ['Gabi Fest', 'Kids'], '#e85a9a', 5); marco(k, 228.6, -17.4, 0.3, 3, 0xf0c03a, []);
  k.bc(310.6, 7.6, 2.6, 5.6, 2.4, 0.2, 0x1f4690); letra(k, 310.6, 7.4, 4.3, 5.2, 0.8, 'MADEIRAS AMÉRICA SUL', '#1f4690', '#f4f4f1'); letra(k, 310.6, 7.4, 3.3, 4, 0.7, '(12) 3931-9666', '#1f4690', '#f0c03a');
  for (const s of [308.4, 312.8]) k.c(s, 7.6, k.alto(s, 7.6), 0.08, 2.7, MET);
  letra(k, 323, 7, 1.2, 9, 1.3, 'AMÉRICA SUL', '#3a6ab0', '#f4f4f1'); letra(k, 331.4, 7, 1.2, 3.6, 0.7, 'CONSTRUCARD', '#f4f4f1', '#2a62b8'); abrigo(k, 350, 357, 4.7);
  marco(k, 360.4, 6.2, 1.3, 2.8, 0x5a5e2a, ['LIMPEZA', 'DE BANCO', 'R$ 50,00'], '#f4f4f1'); marco(k, 372.4, 5.4, 0.9, 1.9, PR, ['TORNADO'], '#f0a030');
  marco(k, 327.4, -17, 1, 1.6, BR, ['Fisio', 'Life'], '#4a8a3a', 3.4);
  for (const s of [358, 372]) { k.c(s, -17.4, k.alto(s, -17.4), 0.04, 3.4, MET); k.bc(s + 0.4, -17.4, 0.7, 0.7, 2.6, 0.05, 0x5a3a8a); k.bc(s + 0.4, -17.44, 1.9, 0.5, 0.5, 0.05, BR); }          // bandeiras roxas do Refri Wash
  letra(k, 471, -16.9, 1.5, 2.2, 0.8, '249', '#e0d8c0', '#5a4a3a'); letra(k, 467.2, -16.7, 1.6, 2.4, 0.6, 'VENDE', '#f4f4f1', '#c8302a'); letra(k, 450, -16.7, 1.4, 2.6, 0.9, 'VENDE-SE', '#f4f4f1', '#c8302a');
  marco(k, 487, -17.6, 2.2, 2, 0xd8302c, ['OXXO'], '#f4f4f1', 4.6);
}
function gulf(k) {
  mureta(k, 502, 534); mureta(k, 553, 668); preco(k, 503.4, 7.8, 1.9, 4.6, 0x24489a, 'Gulf', ['5,59', '3,79']);
  for (const s of [508, 523]) { const f = k.f(s, 5.4), y = -0.18 + 6.5; f.s('Gulf', 0, y, 0.1, 2.4, 1.2, '#e88a3a', '#24489a'); }
  marco(k, 533.8, 7.6, 0.9, 5, 0x2a62c8, []); abrigo(k, 632, 639.6, 4.7); k.bc(645, -17.2, 4, 0.3, 3, 6, 0x4a4e54); k.c(645, -17.2, k.alto(645, -17.2), 0.14, 4.2, MET); k.bloco(645, -17.2, 0.4, 0.4);
  for (const r of ['N', 'S']) { const f = k.f(645, -17.2, r), y = -0.18; f.s('3ªVISÃO', 0, y + 6, 0.17, 5, 1.3, '#4a4e54', '#f4f4f1'); f.s('PEÇAS E VIDROS', 0, y + 4.7, 0.17, 4.4, 0.6, '#4a4e54', '#c8302a'); }
}
function oeste(k) {
  mureta(k, 684, 782); mureta(k, 794, 876); abrigo(k, 697, 701.6, -14.1); marco(k, 755.4, 7, 0.9, 3.4, 0x9a9ea2, ['550', '548'], '#26282b');
  marco(k, 716.6, 7.2, 1, 3.6, 0x6a4a34, ['510', 'IMOBI', 'LIÁRIA']); marco(k, 708.6, 7.2, 0.9, 3.8, PR, ['Y', '2'], '#d8b070'); marco(k, 778, 8.2, 1.4, 4.6, 0x2a4aa0, ['hugle', 'EDUCATION', 'INGLÊS'], '#f4f4f1'); k.bc(778, 8.2, 0, 0.34, 0.9, 1.44, VM);
  marco(k, 793, -17, 1.6, 4.6, VM, ['Riso', 'Cor'], '#f4f4f1', 2.4); marco(k, 874.4, 8.4, 2, 10, 0xc8202c, ['', 'Bradesco', '', '', '', '', '']);
  [['E', 0x3aa04a], ['C', 0xf0c03a], ['C', 0xe85a24], ['O', 0x2a7ac8], ['S', 0xc83a7a]].forEach(([t, c], i) => { for (const s0 of [850.4, 838.4]) letra(k, s0 - i * 1.5, 7, 1.5, 1.4, 1.9, t, '#e89a5a', '#' + c.toString(16).padStart(6, '0')); });
  for (const s of [829.6, 841.4]) { const f = k.f(s, 6.98), y = -0.18; f.poli([[0.9, y + 1.5], [0.45, y + 2.2], [-0.45, y + 2.2], [-0.9, y + 1.5], [-0.45, y + 0.8], [0.45, y + 0.8]], 0.12, 0x2a5ab8); f.s('ECCOS', 0, y + 1.5, 0.15, 1.3, 0.4, '#2a5ab8', '#f4f4f1'); }
  { const f = k.f(810.8, 6.98), y = -0.18; for (let i = 0; i < 16; i++) { const a = -5 + i * 0.66, h = 0.5 + (i * 7 % 5) * 0.2; f.poli([[a, y + 0.2], [a + 0.34, y + 0.2 + h * 0.6], [a + 0.1, y + 0.3 + h * 1.4], [a - 0.24, y + 0.2 + h * 0.7]], 0.12, [0x4a9a4a, 0x7ab85a, 0x2f7a4a][i % 3]); } }
  letra(k, 810.8, 6.98, 2, 9, 0.7, 'MARIA DAS DORES', '#f0f0e4', '#2f7a4a');
  k.c(874.6, -4.4, k.alto(874.6, -4.4), 0.16, 6, MET); k.viga([874.6, -4.4, k.alto(874.6, -4.4) + 6], [874.6, -2.6, k.alto(874.6, -4.4) + 6.6], 0.2, MET, 0.2); k.viga([874.6, -2.6, k.alto(874.6, -4.4) + 6.6], [874.6, 1.6, k.alto(874.6, -4.4) + 6.6], 0.2, MET, 0.2); k.bloco(874.6, -4.4, 0.5, 0.5);
  k.bc(874.5, 0, 5.2, 0.1, 1.7, 4.4, VD); k.bc(874.48, 0, 5.2, 0.12, 0.44, 4.4, 0x2a3ab0); { const f = k.f(874.5, 0, 'N'), y = -0.18 + 5.2; ['Jd. Morumbi', 'Pq. Industrial', 'Centro'].forEach((t, i) => f.s(t, 0.2, y + 1.48 - i * 0.42, 0.09, 3.4, 0.34, '#2f7a4a', '#f4f4f1')); f.s('Dutra', 0.2, y + 0.22, 0.1, 2, 0.34, '#2a3ab0', '#f4f4f1'); }
}

export function addGuadalupe(scene, world) {
  for (const [fn, s, d, L] of [[leste, 110, 0, 380], [meio, 350, 0, 420], [gulf, 580, 0, 400], [oeste, 785, 0, 420]]) {
    const P = parts(), S = new THREE.Group(), q = rua(s, d), k = local(P, S, world, s, d); k.alto = (a, b) => { const p = rua(a, b); return world.height(p.x, p.z) + 0.12 - k.y0; };
    fn(k); S.add(P.done()); scene.add(perto(S, q.x, world.height(q.x, q.z), q.z, L));
  }
}
