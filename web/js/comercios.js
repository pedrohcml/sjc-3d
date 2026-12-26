// Comércios da Av. Dr. João Batista de Souza Soares, 1748 a 1784 (Estrada Velha): fachadas, pátios e muros vistos no Street View (out/2025).
// A massa dos prédios vem dos chunks (tools/comercios.py). Letreiro ilegível na foto fica sem texto.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { frente, perto } from './shoppings.js';

const AZ = 0x2456b4, GRAF = 0x63656a, ESC = 0x23262b, AM = 0xf2b632, OCRE = 0xd8b978, ROSA = 0xd0408c, TIJ = 0xa8493a, BR = 0xf4f4f1, VID = 0x5b7f92;
const COR = [0xe23b3b, 0xf28c28, 0xf6cf3a, 0x4fb04a, 0x2f8fd8];
const O = [-2702.5, 4569], U = [-0.41, 0.912], N = [0.912, 0.41];                      // ponta norte do sobrado, eixo da frente (rumo sul) e normal para a avenida
const em = (s, n) => [O[0] + U[0] * s + N[0] * n, O[1] + U[1] * s + N[1] * n], piso = (s, n) => 602.92 + 0.0285 * s + 0.015 * n + Math.max(0, s - 22) * 0.028;
const arco = (f, a, y, d, w) => COR.forEach((c, i) => f.b(a - w / 2 + (i + 0.5) * w / 5, y + Math.sin((i + 0.5) / 5 * Math.PI) * 0.3, d, w / 5 + 0.02, 0.34, 0.05, c));   // onda colorida da Coral

export function addComercios(scene, world) {
  const P = parts(), S = new THREE.Group();
  const caixa = ([ax, az], [bx, bz], y0, y1, e, hex, solido = true) => { const L = Math.hypot(bx - ax, bz - az), u = [(bx - ax) / L, 0, (bz - az) / L]; P.box([(ax + bx) / 2, y0, (az + bz) / 2], u, [-u[2], 0, u[0]], L / 2, y1 - y0, e / 2, hex); if (solido) world.addStaticWall(ax, az, bx, bz); };
  const muro = (pts, h, hex) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)), at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let k = 0; k < n; k++) { const p = at(k / n), q = at((k + 1) / n), y = world.height(...p) + 0.3, s = world.height(...q) + 0.3 - y, L = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / L, s / L, (q[1] - p[1]) / L]; P.box([(p[0] + q[0]) / 2, y + s / 2 - 1.5, (p[1] + q[1]) / 2], u, [-u[2], 0, u[0]], L / 2, h + 1.5, 0.1, hex); world.addStaticWall(...p, ...q); } } };
  // ---- pátio vermelho com vagas amarelas, entre o sobrado e a calçada
  for (let s = 0.5; s < 31; s++) { const d0 = s > 20.8 ? -0.4 + (s - 20.8) * 0.4 : 0; caixa(em(s, d0), em(s, 5.2), piso(s, 3) - 0.3, piso(s, 3) + 0.07, 1.02, TIJ, false); if (s % 3 === 0.5 && s > 1) caixa(em(s, d0 + 0.3), em(s + 0.9, 5), piso(s, 3), piso(s, 3) + 0.1, 0.1, AM, false); }
  for (let s = 0; s < 31; s++) caixa(em(s, 5.2), em(s + 1, 5.2), piso(s, 5) - 0.3, piso(s, 5) + 0.09, 0.14, AM, false);
  // ---- sobrado grafite: portão, Moura, sorveteria e as duas lojas da Coral (a: direita de quem olha, rumo norte)
  const f = frente(P, S, world, ...em(10.4, 0), ...N), loja = (a, w, hex) => { f.b(a, 0, 0.05, w, 2.7, 0.14, hex); f.b(a - w / 2, 0, 0.12, 0.18, 2.75, 0.2, GRAF); f.b(a + w / 2, 0, 0.12, 0.18, 2.75, 0.2, GRAF); };
  f.b(-8.2, 0, 0.05, 4, 2.6, 0.1, ESC); for (let i = 0; i <= 10; i++) f.b(-10.1 + i * 0.38, 0, 0.16, 0.06, 2.6, 0.06, BR); for (let y = 0.2; y < 2.6; y += 0.4) f.b(-8.2, y, 0.16, 3.9, 0.06, 0.06, BR);
  loja(-4.1, 3.7, ESC); f.b(-4.1, 0.05, 0.14, 1.7, 0.65, 0.06, AM); f.b(-4.1, 0.7, 0.14, 1.3, 0.5, 0.06, VID);                              // oficina com o carro amarelo lá dentro
  f.b(-4.1, 2.75, 0.35, 3.8, 1.25, 0.7, 0x2b3a86); f.s('MOURA É MOURA', -4.1, 3.4, 0.72, 3.4, 0.9, '#2b3a86', '#f6cf3a');
  loja(-0.5, 3.3, 0x6d4a5e); f.b(0.5, 0, 0.14, 1, 2.4, 0.06, VID); f.b(-1.2, 0, 0.18, 1.4, 1, 0.2, ROSA); f.b(-0.5, 2.75, 0.3, 3.4, 1.15, 0.6, ROSA); f.s('SORVETES', -0.4, 3.32, 0.62, 2.7, 0.75, '#d0408c', '#ffffff');
  f.b(5.8, 2.75, 0.35, 9.2, 1.25, 0.7, 0x2b6fd0);
  for (const a of [3.5, 8.1]) { loja(a, 4.3, VID); for (const e of [-1.45, 1.45]) { f.b(a + e, 0.1, 0.15, 1.1, 1, 0.05, BR); arco(f, a + e, 0.35, 0.2, 1); } f.b(a, 0, 0.15, 1.5, 2.3, 0.05, ESC); f.b(a, 2.35, 0.16, 4, 0.32, 0.06, 0x1f2a5a); }
  f.b(6, 2.6, 0.75, 1.5, 1.55, 0.12, 0x27408f); f.s('Coral', 6, 3.4, 0.83, 1.3, 0.6, '#27408f', '#ffffff'); f.s('Esquina das Cores', 8.6, 3.4, 0.72, 3.3, 0.8, '#2b6fd0', '#ffffff'); arco(f, 3.4, 3.2, 0.74, 2.6);
  for (const [a, w] of [[-8.3, 1.6], [-4.4, 2.6], [-0.6, 2.6], [3.4, 3], [7.8, 3]]) { f.b(a, 4.5, 0.05, w, 1.35, 0.12, 0xaeb8bc); for (let i = 0; i <= 4; i++) f.b(a + (i / 4 - 0.5) * w, 4.5, 0.12, 0.06, 1.35, 0.06, 0x5d6166); f.b(a, 5.15, 0.12, w, 0.06, 0.06, 0x5d6166); }
  f.b(-6.3, 4.6, 0.3, 0.8, 0.55, 0.5, BR); f.b(9.8, 4.5, 0.3, 0.8, 0.55, 0.5, BR);                                                         // condensadoras
  f.b(4.6, 0.02, 1, 7, 0.16, 1.4, AM);                                                                                                       // degrau amarelo na frente das tintas
  // ---- anexo azul 1760 e o muro da esquina
  const e = frente(P, S, world, -2701.7, 4567.2, ...N); e.b(0, 1.1, 0.1, 2.8, 1.3, 0.1, 0xd9c6b4); e.b(0, 2.5, 0.2, 3.6, 1.1, 0.4, 0x1f4a9c); arco(e, 0.5, 2.8, 0.43, 2.2); e.s('1760', -1.3, 2.95, 0.42, 0.8, 0.4, '#1f4a9c', '#ffffff');
  { const a = em(0, 5.2), b = em(-5.6, 4.2), c = em(-5.6, 1.4), y = world.height(...a) + 0.3; caixa(a, b, y - 0.8, y + 2.1, 0.2, AZ); caixa(b, c, y - 0.8, y + 2.1, 0.2, AZ); caixa(a, em(0, 0.4), y - 0.8, y + 1, 0.2, AZ);
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]), g = frente(P, S, world, ...m, -(b[1] - a[1]) / l, (b[0] - a[0]) / l), k = y - (world.height(m[0] - (b[1] - a[1]) / l * 2, m[1] + (b[0] - a[0]) / l * 2) + 0.3);
    g.s('EU ❤ SJC', -1.4, 1.1 + k, 0.12, 2.6, 1.1, '#2456b4', '#f2b632'); g.s('Coral', 1.5, 0.95 + k, 0.12, 2, 1, '#2456b4', '#ffffff'); arco(g, 1.4, 1.5 + k, 0.12, 1.6); }
  { const [x, z] = em(0.6, 4.6), y = piso(0.6, 4.6); P.cyl([x, y, z], 0.09, 5.4, 0x27408f); const t = frente(P, S, world, x, z, 0.98, -0.2); t.b(0, 3.2, 0, 1.3, 2.3, 0.2, 0x27408f); t.s('Coral', 0, 4.6, 0.12, 1.1, 0.7, '#27408f', '#ffffff'); arco(t, 0, 3.6, 0.13, 1); }   // totem
  // ---- Distribuidora de Baterias Bacabal: galpão aberto com o painel branco, amarelo e azul
  const b = frente(P, S, world, -2703.25, 4558.2, 0.961, -0.276), BK = 0x2a55b0;
  b.b(0.4, 0, 0.05, 7, 3.1, 0.12, 0x8f9aa2); b.b(0.4, 0, 0.12, 6.4, 0.9, 0.05, 0x5a636a); b.b(1.6, 0.35, 0.16, 2.6, 0.8, 0.06, BR); b.b(1.6, 1.1, 0.16, 1.7, 0.5, 0.06, VID);
  for (const a of [-4.7, -3.2, 4.1]) b.b(a, 0, 0.2, 0.35, 5.4, 0.4, BK); for (let i = 0; i < 6; i++) b.b(4.55, i * 0.5, 0.12, 0.6, 0.46, 0.1, BR);
  b.b(0.4, 3.2, 0.5, 8, 2.3, 0.35, BR); b.b(0.4, 3.2, 0.7, 8, 0.6, 0.08, BK); b.b(0, 3.8, 0.7, 2.6, 1.7, 0.08, AM); b.s('DISTRIBUIDORA DE BATERIAS BACABAL', 0.4, 3.5, 0.76, 7, 0.45, '#2a55b0', '#ffffff');
  for (let i = -3; i <= 3; i++) { const w = 1.5 * Math.sqrt(1 - (i / 3.6) ** 2); b.b(2.9, 4.55 + i * 0.21, 0.72, w, 0.22, 0.08, BK); } b.b(2.95, 4.65, 0.78, 0.2, 0.5, 0.06, AM); b.b(2.8, 4.3, 0.78, 0.2, 0.45, 0.06, AM);   // raio no círculo azul
  b.c(-3.6, 0, 4.6, 0.04, 3.2, BR); b.b(-3.35, 0.7, 4.6, 0.55, 2.4, 0.04, 0x4a2f7a); 'MOURA'.split('').forEach((t, i) => b.s(t, -3.35, 2.8 - i * 0.43, 4.63, 0.4, 0.4, '#4a2f7a', '#f2b632'));   // bandeira
  for (const a of [-2, 0.6, 3.2]) b.b(a, -0.05, 3, 0.1, 0.09, 4.6, AM); b.b(1.4, 0, 4.6, 0.3, 0.55, 0.3, 0xe8742c);
  // ---- Correios: azulejo claro, barra azul, toldo e totem amarelo
  const c = frente(P, S, world, -2706.1, 4548.2, 0.961, -0.276);
  c.b(0, 0, 0.06, 9.3, 0.8, 0.1, 0x3f62b0); c.b(0, 3.9, 0.1, 9.6, 0.5, 0.25, 0x3f62b0); c.b(-1, 0, 0.1, 4, 2.4, 0.1, ESC); for (const a of [-2.9, -1, 0.9]) c.b(a, 0, 0.16, 0.12, 2.4, 0.08, 0x9aa4ab); c.b(3, 1, 0.1, 1.6, 1.2, 0.1, VID);
  for (let i = 0; i < 5; i++) c.b(-0.4, 2.95 - i * 0.12, 0.3 + i * 0.35, 6.6, 0.14, 0.36, 0x3a6cc4); c.b(-0.6, 3.2, 0.25, 4.2, 0.65, 0.2, AM); c.s('Correios', -0.6, 3.52, 0.37, 3, 0.55, '#f2b632', '#27408f');
  for (const a of [-3.6, -1.6]) c.b(a, 0, 4.2, 0.14, 3.2, 0.14, AM); c.b(-2.6, 2.1, 4.2, 2.3, 1.2, 0.16, AM); c.b(-2.9, 2.75, 4.3, 0.9, 0.22, 0.04, 0x27408f); c.b(-2.3, 2.5, 4.3, 0.9, 0.22, 0.04, 0x27408f);
  // ---- muro grafite da Oggi, muro ocre do ferro-velho e o que aparece por cima dele
  muro([em(20.8, -0.4), em(31, 3.8)], 2.6, GRAF);
  { const [a, d] = [em(27.6, 2.4), Math.atan2(4.2, 10.2)], n = [N[0] * Math.cos(d) - U[0] * Math.sin(d), N[1] * Math.cos(d) - U[1] * Math.sin(d)], o = frente(P, S, world, a[0], a[1], ...n); o.b(0, 1.4, 0.2, 2.5, 1.2, 0.08, ROSA); o.s('oggi sorvetes', 0, 2, 0.26, 2.3, 0.8, '#d0408c', '#ffffff'); }
  muro([em(31, 3.8), em(56, 4)], 2.3, OCRE); muro([em(56, 4), [-2725, 4626.5], [-2730.5, 4629.8], [-2737, 4631], [-2742, 4631]], 2.3, 0xb9b8b2);
  { const r = i => { const v = Math.sin(i * 91.7) * 43758.5; return v - Math.floor(v); };
    for (let i = 0; i < 34; i++) { const s = 33 + r(i) * 20, n = 2 - r(i + 50) * 9, [x, z] = em(s, n), y = world.height(x, z) + 0.2, k = i % 4;
      if (k === 0) for (const q of [0, 0.95, 1.9]) P.cyl([x, y + q, z], 0.3, 0.9, 0x2f6fb5);
      else P.box([x, y, z], [U[0], 0, U[1]], [N[0], 0, N[1]], 0.5 + r(i + 9), 1 + r(i + 20) * 1.7, 0.4 + r(i + 30) * 0.5, [0, 0x7a5238, 0x8d9196, 0xb0a890][k]); }
    for (const n of [1.8, -1.8]) for (const s of [34, 40, 46]) { const [x, z] = em(s, n); P.box([x, world.height(x, z), z], [1, 0, 0], [0, 0, 1], 0.08, 3.5, 0.08, 0x6b5a48); } { const [x, z] = em(40, 0); P.box([x, world.height(x, z) + 3.5, z], [U[0], 0, U[1]], [N[0], 0, N[1]], 6.6, 0.15, 2.2, 0x6f665c); } }   // telheiro
  // ---- Poli-Pet: faixa vinho com o nome verde na frente da avenida
  { const p = frente(P, S, world, -2755.65, 4643, 0.963, -0.269); p.b(0, 5.5, 0.2, 33, 1.7, 0.3, 0x8a5060); p.s('POLI-PET', -8.5, 6.35, 0.38, 9, 1.4, '#8a5060', '#4fc45a'); p.s('O SHOPPING DO SEU PET', 7, 6.3, 0.38, 12, 0.9, '#8a5060', '#e0b04a'); }
  S.add(P.done()); scene.add(perto(S, -2715, 604, 4590, 700));
}
