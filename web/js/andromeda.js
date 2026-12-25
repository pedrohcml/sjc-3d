// Marcos da Av. Andrômeda feitos à mão: Leroy Merlin, Decathlon, Tenda, Auto Shopping Andrômeda e Paróquia Espírito Santo.
// Medidas do satélite e do Street View (2020, 2024 e 2025), detalhes das fotos de visitantes; torre da igreja com a altura informada pela paróquia (39,5 m).
// A massa dos prédios vem dos chunks (MASSA em tools/vias/an.py); aqui entram fachadas, letreiros, marquises e o que fica nos pátios.
import * as THREE from './three.js';
import { toon } from './materials.js';
import { parts } from './buildings.js';
import { frente, perto, portas } from './shoppings.js';
import { tendas, cercaPilar } from './terrenos.js';
import { buildPalms } from './world.js';

const BR = 0xf3f4f2, VDL = 0x4fa86f, LARJ = 0xf08a32, AZD = 0x2a63b8, AZT = 0x1f4aa3, VMT = 0xe0383c, PR = 0x26282b, TEAL = 0x2f7f86, CONC = 0xbcb5a8, CONCL = 0xd3ccbe;
const ri = i => { const v = Math.sin(i * 127.1) * 43758.55; return v - Math.floor(v); }, css = h => '#' + h.toString(16).padStart(6, '0');

// ---------------------------------------------------------------- ferramentas de fachada
export function kit(P, S, world) {
  const F = (x, z, nx, nz) => {
    const f = frente(P, S, world, x, z, nx, nz);
    // quadro desenhado: centro a, base y, afastado d
    f.arte = (a, y, d, w, h, fn, vaza) => {
      const cv = document.createElement('canvas'), k = Math.min(1400 / Math.max(w, h), 90); cv.width = Math.round(w * k); cv.height = Math.round(h * k); fn(cv.getContext('2d'), cv.width, cv.height);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), toon(vaza ? { map: t, alphaTest: 0.4, side: THREE.DoubleSide } : { map: t })); m.position.set(...f.at(a, y + h / 2, d)); m.rotation.y = f.ry; m.receiveShadow = true; S.add(m);
    };
    // recorte liso de contorno qualquer (a, y)
    f.poli = (pts, d, hex) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p)))), toon({ color: hex, side: THREE.DoubleSide })); m.position.set(...f.at(0, 0, d)); m.rotation.y = f.ry; m.receiveShadow = true; S.add(m); };
    f.rip = (a0, a1, y, h, d, passo, hex) => { for (let a = a0; a < a1; a += passo) f.b(a, y, d, 0.07, h, 0.06, hex); };                     // telha canelada em pé
    return f;
  };
  return F;
}
const txt = (g, t, x, y, tam, cor, fonte = '900 $px Arial Black, Arial, sans-serif', max) => { g.fillStyle = cor; g.font = fonte.replace('$', Math.round(tam)); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y, max); };
const fundo = (g, W, H, c) => { g.fillStyle = c; g.fillRect(0, 0, W, H); };
const area = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill(); };
// carro parado: nariz para (ux, uz)
const CARRO = [0xe9eaec, 0x2b2d31, 0x9aa0a6, 0x5b6168, 0xc9ccd0, 0x8a2428, 0x33507e, 0xf4f4f2, 0x1d1f22];
export function carro(P, world, x, z, ux, uz, i, y = world.height(x, z) + 0.17) {
  const c = CARRO[Math.floor(ri(i + 3) * CARRO.length)], suv = ri(i * 3 + 1) > 0.6 ? 0.18 : 0, U = [ux, 0, uz], W = [-uz, 0, ux], b = (a, k, w, l, h, hex) => P.box([x + ux * a, y + k, z + uz * a], U, W, l / 2, h, w / 2, hex);
  b(0, 0.28, 1.74, 4.1, 0.5 + suv, c); b(-0.3, 0.78 + suv, 1.5, 2.3, 0.5, 0x2c3a44); b(-0.35, 1.26 + suv, 1.46, 1.8, 0.09, c); b(0, 0.2, 1.6, 4.25, 0.2, 0x232529);
  for (const e of [-1.25, 1.3]) b(e, 0, 1.78, 0.62, 0.62, 0x1b1c1f); b(2.06, 0.5, 1.5, 0.06, 0.16, 0xfff6d8); b(-2.06, 0.55, 1.5, 0.06, 0.18, 0xb0262a);
}
const palete = (P, world, x, z, ux, uz, h, hex, l = 1.2) => P.box([x, world.height(x, z) + 0.2, z], [ux, 0, uz], [-uz, 0, ux], l / 2, h, 0.55, hex);
export const poste = (P, world, x, z, h = 9) => { const y = world.height(x, z); P.cyl([x, y, z], 0.1, h, 0x8b9094); P.box([x, y + h, z], [1, 0, 0], [0, 0, 1], 1.1, 0.16, 0.2, 0xd8dadb); };

// cerca de pilares por pontos x,z; folha de portão com barras
function cercado(P, w, q, o) {
  const p = []; for (let i = 0; i + 3 < q.length; i += 2) { const [a, b, c, d] = q.slice(i, i + 4), n = Math.ceil(Math.hypot(c - a, d - b) / 3); w.addStaticWall(a, b, c, d); for (let j = i ? 1 : 0; j <= n; j++) { const x = a + (c - a) * j / n, z = b + (d - b) * j / n; p.push([x, w.height(x, z) + 0.15, z]); } }
  cercaPilar(P, p, o);
}
export function folha(P, w, x, z, ux, uz, l, h, hex, vao = 0.2) {
  const n = Math.hypot(ux, uz), u = [ux / n, 0, uz / n], v = [-u[2], 0, u[0]], y = w.height(x, z) + 0.2, b = (a, k, c, e, g = 0.06) => P.box([x + u[0] * a, y + k, z + u[2] * a], u, v, c / 2, e, g / 2, hex);
  for (const k of [0.05, h * 0.45, h - 0.12]) b(l / 2, k, l, 0.09); for (const a of [0.05, l - 0.05]) b(a, 0, 0.1, h, 0.1); for (let a = vao; a < l - 0.1; a += vao) b(a, 0.1, 0.035, h - 0.15, 0.035); w.addStaticWall(x, z, x + u[0] * l, z + u[2] * l);
}

// ---------------------------------------------------------------- grades que separam Leroy, Localiza, Decathlon e Tenda, com as portarias (satélite e Street View de ago/2025)
const G_LER = { h: 2.1, hm: 0.6, grade: 0x3f7a4a, mureta: 0x9a9ea2 }, G_DEC = { h: 2.1, hm: 0.55, grade: 0x2c2d31, mureta: 0xaca797 }, G_TEN = { h: 2.1, hm: 0.6, grade: BR, mureta: 0x2450a0, pilar: BR };
function divisas(P, S, w) {
  const F = kit(P, S, w), c = (o, ...q) => cercado(P, w, q, o), VD = 0x2f7a45;
  // Leroy: marginal da Dutra, Rua Andaraí e fundos
  c(G_LER, -1619, 1831.6, -1637, 1844.2, -1648.5, 1856.5, -1660, 1869, -1671, 1882); c(G_LER, -1678, 1890.4, -1684, 1895.3, -1690.3, 1907, -1695.1, 1919.3, -1697, 1930.2, -1695.7, 1939.9, -1693, 1945.3, -1684.5, 1955.5);
  c(G_LER, -1501.6, 1944.9, -1521.3, 1964.7, -1543.3, 1986.7, -1573.6, 2017.4, -1599.6, 2043.4); c(G_LER, -1486, 1926.2, -1490, 1929.6);
  // portaria da marginal: folhas verdes abertas, guarita verde, armação branca e totem escuro
  folha(P, w, -1671, 1882, 0.77, 0.64, 4.4, 2.3, VD); folha(P, w, -1678, 1890.4, 0.77, 0.64, 4.4, 2.3, VD); { const g = F(-1667.5, 1880.5, -0.74, -0.67); g.b(0, 0, -1.2, 2.8, 2.6, 2.4, 0x43a047); g.b(0, 2.6, -1.2, 3, 0.15, 2.6, 0x2f7a35); g.b(0.4, 1.1, 0.03, 1.2, 1, 0.06, 0x2a3a34); g.solido(0, 2.8, -2.4, 0); }
  { const g = F(-1678.6, 1897.8, -0.74, -0.67); for (const a of [-3.4, 3.4]) for (const d of [-3.4, 3.4]) g.c(a, 0, d, 0.07, 4.6, 0xf0f1f0); for (const e of [-3.4, 3.4]) { g.b(0, 4.55, e, 6.9, 0.1, 0.1, 0xf0f1f0); g.b(e, 4.55, 0, 0.1, 0.1, 6.9, 0xf0f1f0); for (let i = 0; i < 8; i++) g.b(-3 + i * 0.86, 4.6 + 1.5 * (1 - Math.abs(i - 3.5) / 3.5), e, 0.9, 0.09, 0.09, 0xf0f1f0); } g.b(5, 0, 2.5, 0.9, 4.2, 0.25, 0x2c3640); }
  // portaria da Andrômeda: folhas abertas para dentro e a flâmula "Entrada"
  folha(P, w, -1527.2, 1888.4, -0.7, 0.71, 2.9, 2.3, VD); folha(P, w, -1520.6, 1892.6, -0.7, 0.71, 2.9, 2.3, VD); { const g = F(-1531.5, 1880.9, 0.7, -0.71); g.b(0, 0, 0, 0.6, 3.6, 0.08, 0x2a2f36); g.arte(0, 0.4, 0.05, 0.56, 3.1, (x, W, H) => { fundo(x, W, H, '#2a2f36'); x.translate(W / 2, H * 0.6); x.rotate(-Math.PI / 2); txt(x, 'Entrada', 0, 0, W * 0.62, '#f3f4f2', 'bold $px Arial, sans-serif'); }); }
  // portão de pedestres da Leroy e portal "Acesso Pedestres" da Localiza
  folha(P, w, -1550.6, 1868.3, -0.7, 0.71, 1.7, 2.2, VD, 0.12); { const g = F(-1471.9, 1939.8, 0.71, -0.70); g.b(0, 2.05, 0.1, 2, 0.75, 0.1, 0x3b6a5c); g.arte(0, 2.07, 0.16, 1.9, 0.7, (x, W, H) => { fundo(x, W, H, '#3b6a5c'); txt(x, 'Tenda   Decathlon', W / 2, H * 0.34, H * 0.3, '#f3f4f2', 'bold $px Arial, sans-serif', W * 0.56); txt(x, 'Acesso Pedestres', W / 2, H * 0.74, H * 0.25, '#f3f4f2', '$px Arial, sans-serif', W * 0.56); for (const a of [0.09, 0.91]) { x.fillStyle = '#f0b429'; x.save(); x.translate(W * a, H / 2); x.rotate(Math.PI / 4); x.fillRect(-H * 0.12, -H * 0.12, H * 0.24, H * 0.24); x.restore(); txt(x, '↑', W * (a < 0.5 ? a + 0.1 : a - 0.1), H / 2, H * 0.4, '#f3f4f2', 'bold $px Arial, sans-serif'); } });
    g.b(-4, 0.75, 0.32, 4.6, 1.45, 0.06, 0x27469a); g.arte(-4, 0.78, 0.36, 4.5, 1.4, (x, W, H) => { fundo(x, W, H, '#27469a'); txt(x, 'DECATHLON', W / 2, H * 0.17, H * 0.12, '#f3f4f2', '900 $px Arial, sans-serif'); txt(x, 'Viva o lado', W * 0.46, H * 0.44, H * 0.15, '#f3f4f2', 'bold $px Arial, sans-serif'); txt(x, 'fun do esporte', W * 0.54, H * 0.6, H * 0.15, '#f3f4f2', 'bold $px Arial, sans-serif'); }); }
  // Localiza: gradil verde baixo entre o pátio dela e o estacionamento de trás
  for (const [a, b, x, z] of [[-1467.5, 1959, -1524.4, 2013.8], [-1524.4, 2013.8, -1540.1, 1998]]) { const l = Math.hypot(x - a, z - b), n = Math.round(l / 2.6); for (let i = 0; i < n; i++) folha(P, w, a + (x - a) * i / n, b + (z - b) * i / n, x - a, z - b, l / n, 1.5, VD, 0.3); }
  // Localiza | Decathlon e Leroy | Decathlon
  c(G_DEC, -1602.4, 2045.4, -1573, 2079.7); c(G_LER, -1605.5, 2042.3, -1616, 2032.6); c(G_DEC, -1691, 1961.5, -1680.5, 1975, -1660.8, 1990.8);
  // Decathlon: Rua Andaraí
  c(G_DEC, -1691, 1961.5, -1702, 1960.9, -1704.6, 1975.4, -1705, 1995.6, -1702.3, 2002.4, -1692.6, 2013.4); c(G_DEC, -1692.5, 2026, -1700.3, 2023, -1706.4, 2025.7, -1707.8, 2040.8, -1708.5, 2062.7, -1708.5, 2075, -1703.8, 2083); c(G_DEC, -1703.8, 2095.7, -1709.2, 2100.5, -1711.6, 2112.9, -1712.7, 2140.3, -1713.4, 2156.7, -1712.7, 2172, -1684, 2164, -1666, 2146, -1641, 2149.5);
  folha(P, w, -1692.6, 2013.4, 0.95, 0.3, 4.6, 2.3, 0x2c2d31); folha(P, w, -1692.5, 2026, 0.95, 0.3, 4.6, 2.3, 0x2c2d31); for (let i = 0; i < 4; i++) folha(P, w, -1703.8, 2083 + i * 3.17, 0, 1, 3.1, 2.3, 0x2c2d31);
  folha(P, w, -1684.5, 1955.5, 0.72, 0.69, 4, 2.3, VD); folha(P, w, -1691, 1961.5, 0.72, 0.69, 4, 2.3, VD);
  { const g = F(-1706.5, 2011.8, -1, -0.05); g.b(0, 0.5, 0, 1.1, 3.9, 0.14, AZD); for (const a of [-0.45, 0.45]) g.b(a, 0, 0, 0.08, 0.6, 0.08, 0xd8dadb); g.arte(0, 0.52, 0.09, 1.05, 3.8, (x, W, H) => { fundo(x, W, H, css(AZD)); txt(x, 'DECATHLON', W / 2, H * 0.06, W * 0.14, '#f3f4f2', '900 $px Arial, sans-serif'); txt(x, 'ENTRADA', W / 2, H * 0.15, W * 0.15, '#f3f4f2', 'bold $px Arial, sans-serif'); txt(x, '→', W / 2, H * 0.24, W * 0.5, '#f3f4f2', 'bold $px Arial, sans-serif'); x.fillStyle = '#e8ebee'; x.fillRect(W * 0.12, H * 0.34, W * 0.76, H * 0.2); }); }
  // Localiza | Tenda, e o muro branco de barrado azul da Rua Antares com a saída
  c(G_TEN, -1450.6, 1964, -1503.2, 2018.2, -1532.5, 2047.5, -1552, 2067.6); const A = [-1397.6, 2013.2, -1414.6, 2031.2, -1464.5, 2084, -1484.4, 2107, -1498, 2120.3, -1504.3, 2126.6], B = [-1512, 2135.2, -1517, 2145, -1549, 2178, -1581, 2210];
  for (const q of [A, B]) { c({ h: 2.35, hm: 2.1, grade: BR, mureta: BR, pe: 0x2450a0, vao: 99 }, ...q); for (let i = 0; i + 3 < q.length; i += 2) { const [a, b, x, z] = q.slice(i, i + 4), l = Math.hypot(x - a, z - b), n = Math.ceil(l / 4), u = [(x - a) / l, 0, (z - b) / l]; for (let j = 0; j < n; j++) { const X = a + (x - a) * (j + 0.5) / n, Z = b + (z - b) * (j + 0.5) / n; P.box([X, w.height(X, Z) - 0.3, Z], u, [-u[2], 0, u[0]], l / n / 2 + 0.02, 0.95, 0.15, 0x2450a0); } } }
  { const g = F(-1519, 2137, 0.72, 0.69); g.b(0, 2.9, -1.4, 7.4, 0.5, 2.8, 0x2450a0); g.b(-3.4, 0, -1.4, 0.4, 2.9, 2.4, BR); g.b(3.4, 0, -1.4, 0.4, 2.9, 2.4, BR); const s = F(-1504.6, 2124.6, 0.72, 0.69); s.b(0, 0, 0, 0.14, 2.6, 0.14, 0x8b9094); s.b(0, 2.4, 0, 1, 3.6, 0.2, AZT); s.arte(0, 2.5, 0.12, 0.95, 3.4, (x, W, H) => { fundo(x, W, H, css(AZT)); txt(x, '↙', W / 2, H * 0.13, W * 0.7, '#f3f4f2'); x.fillStyle = '#e0383c'; x.fillRect(0, H * 0.82, W, H * 0.18); x.translate(W / 2, H * 0.5); x.rotate(-Math.PI / 2); txt(x, 'SAÍDA', 0, 0, W * 0.62, '#f3f4f2', 'bold $px Arial, sans-serif'); }); }
}

// ---------------------------------------------------------------- Leroy Merlin
function leroy(P, S, w) {
  const F = kit(P, S, w), G = 0x353b3f, nome = (g, W, H) => { txt(g, 'LEROY MERLIN', W / 2, H * 0.53, H * 0.98, css(G), '900 $px Arial, sans-serif', W * 0.98); };
  // lado da Andrômeda (83 m): letreiro gigante, site, faixa verde e caçambas azuis
  const f = F(-1536.1, 1909.9, 0.7047, -0.7095); f.rip(-41.2, 41.3, 0.2, 9.6, 0.02, 0.9, 0xdfe2e2); f.b(0, 9.7, 0.1, 83.4, 0.4, 0.4, BR); f.b(17.5, 8.1, 0.1, 48, 1.15, 0.12, VDL); f.b(17.5, 6.3, 0.12, 48, 0.1, 0.1, 0xb9bdbe); f.b(0, 0, 0.06, 83, 0.7, 0.14, 0xc4c8c9);
  f.b(-22, 5.9, 0.12, 29.4, 4, 0.14, 0xe9ebea); f.arte(-22, 6, 0.23, 29, 3.7, (g, W, H) => { fundo(g, W, H, '#e9ebea'); nome(g, W, H); });
  f.arte(-24.5, 4.2, 0.2, 20, 1.5, (g, W, H) => { fundo(g, W, H, '#f3f4f2'); g.font = `bold ${H * 0.86}px Arial, sans-serif`; g.textBaseline = 'middle'; let x = W * 0.02; for (const [t, c] of [['www.', '#353b3f'], ['leroymerlin', '#58ae3c'], ['.com.br', '#353b3f']]) { g.fillStyle = c; g.fillText(t, x, H * 0.5); x += g.measureText(t).width; } });
  f.b(-27, 0, 0.12, 1.1, 2.4, 0.16, 0x3d8f4e); for (let i = 0; i < 22; i++) { const a = -5 + i * 2.05; f.b(a, 0.1, 1.5, 1.85, 1.5, 1.3, 0x27468c); f.b(a, 1.6, 1.5, 1.95, 0.12, 1.4, 0x1d3670); f.b(a, 0.95, 2.17, 1.2, 0.22, 0.04, 0xf0f2f4); }
  tendas(P, w, -1521.4, 1919.7, 0.7095, 0.7047, 1, 1, 7, TEAL);
  // frente (109 m), de cara para a Dutra: empena triangular sobre a marquise
  const e = F(-1603.65, 1919.55, -0.7135, -0.7006), A = -27.5; e.rip(-54.2, 54.3, 0.2, 9.6, 0.02, 0.9, 0xdfe2e2); e.b(0, 9.7, 0.1, 109, 0.4, 0.4, BR); e.b(0, 8.1, 0.1, 108.6, 1.15, 0.12, VDL);
  for (const [t, a] of [['CONSTRUÇÃO', -8], ['ACABAMENTO', 2]]) e.arte(a, 8.15, 0.18, 8, 1.05, (g, W, H) => { fundo(g, W, H, css(VDL)); txt(g, t, W / 2, H * 0.55, H * 0.7, '#f3f4f2', 'bold $px Arial, sans-serif'); });
  for (const i of [0, 1, 2]) e.b(A - 21 + i * 4, 2.6, 0.16, 0.14, 4.4, 0.12, 0xb9bdbe); for (const y of [2.6, 4.8, 6.9]) e.b(A - 17, y, 0.16, 8.1, 0.12, 0.12, 0xb9bdbe);                                    // moldura de painel vazia
  e.b(A - 14.8 + 6, 2.4, 0.18, 3.4, 4, 0.14, 0xd6dcda);
  e.b(A, 0, 0.12, 21, 4.4, 0.2, 0x3f9a50); e.arte(A, 3.5, 0.26, 13, 0.7, (g, W, H) => { fundo(g, W, H, '#3f9a50'); txt(g, 'www.leroymerlin.com.br', W / 2, H / 2, H * 0.72, '#f3f4f2', 'bold $px Arial, sans-serif'); }); portas(e, A, 10, 3.1, 0.35);
  e.b(A, 4.4, 4.2, 23.4, 1.9, 8.4, BR); e.b(A, 4.3, 4.2, 23.6, 0.14, 8.6, 0xc9cdcd); for (const a of [-11, 11]) { e.b(A + a, 0, 7.6, 0.7, 4.4, 0.7, 0x3f9a50); e.solido(A + a, 0.7, 7.2, 8); }
  e.arte(A, 4.6, 8.43, 16, 1.5, (g, W, H) => { fundo(g, W, H, '#f3f4f2'); txt(g, 'A casa da sua casa.', W * 0.48, H * 0.5, H * 0.9, '#2c3134', 'italic bold $px "Segoe Script", "Brush Script MT", cursive', W * 0.94); g.strokeStyle = '#c8402c'; g.lineWidth = H * 0.05; g.beginPath(); g.moveTo(W * 0.72, H * 0.96); g.quadraticCurveTo(W * 0.85, H * 0.78, W * 0.97, H * 0.9); g.stroke(); });
  for (let i = 0; i < 26; i++) { const t = (i + 0.5) / 26; e.b(A, 6.3 + 10.7 * i / 26, 6.9, 23 * (1 - t), 10.7 / 26 + 0.01, 0.8, 0xe4e7e6); }
  e.arte(A, 6.3, 7.36, 23, 10.7, (g, W, H) => {
    area(g, '#f3f4f2', [0, H], [W / 2, 0], [W, H]); area(g, '#5aa83e', [W * 0.225, H], [W / 2, H * 0.46], [W * 0.775, H]); const an = Math.atan2(H, W / 2), l = Math.hypot(H, W / 2);
    for (const [t, s] of [['LEROY', -1], ['MERLIN', 1]]) { g.save(); g.translate(W / 2 + s * W / 4, H / 2); g.rotate(s * an); txt(g, t, s * l * 0.02, H * 0.155, H * 0.2, css(G), '900 $px Arial, sans-serif', l * 0.72); g.restore(); }
  }, true);
  e.b(A - 13.5, 0.02, 3, 10, 0.1, 5.4, 0x4f9a3a); for (let i = 0; i < 4; i++) e.b(A - 17 + i * 2.2, 0.1, 3 + (i % 2), 0.7, 0.8, 0.7, 0x2c2f33); for (let i = 0; i < 9; i++) e.b(A - 18.5 + i * 1.25, 0, 5.8, 0.06, 1.1, 0.06, 0x3f7a4a); e.b(A - 13.5, 1.05, 5.8, 10, 0.06, 0.06, 0x3f7a4a);   // deque com cadeiras
  e.b(-1.5, 3.3, 2.2, 26, 0.14, 4.2, TEAL); for (let i = 0; i < 7; i++) e.c(-14 + i * 4.2, 0, 4.2, 0.06, 3.3, 0x9aa0a4); for (let i = 0; i < 9; i++) e.b(-13 + i * 2.9, 0.1, 1.3, 1.9, 1 + ri(i) * 1.3, 1.2, [0xd8d4c8, 0xc8a878, 0xb8bcc0][i % 3]);     // sombrite com paletes
  e.b(30, 10, -0.6, 32, 3.7, 0.3, 0xe9ebea); e.arte(30, 10.1, -0.42, 31.4, 3.5, (g, W, H) => { fundo(g, W, H, '#e9ebea'); nome(g, W, H); }); for (let i = 0; i < 9; i++) e.b(15 + i * 3.75, 9.9, -1.6, 0.12, 3.4, 0.12, 0x8b9094);
  // fundos: condensadoras com dutos ao longo da pista de serviço
  const h = F(-1545, 1977.2, 0.706, 0.708); for (let i = 0; i < 11; i++) { const a = -48 + i * 9.4; h.b(a, 0.1, 1.5, 2.6, 2, 2, 0xd8dadb); h.b(a, 2.1, 1.5, 0.9, 5.4, 0.9, 0xb4babd); h.b(a, 7.1, 0.7, 0.9, 0.9, 2.4, 0xb4babd); } h.b(0, 9.6, 0.05, 107, 0.4, 0.3, 0xc99a92);
  // estacionamento: tendas verde-azuladas, caixas d'água, paletes e a placa do drive-thru
  for (const [x, z, n, m] of [[-1577.8, 1871, 1, 2], [-1588.7, 1884, 1, 1], [-1600.2, 1895, 1, 2], [-1490.8, 1970, 2, 1], [-1501.7, 1980.9, 2, 1], [-1476, 1964.5, 1, 1]]) tendas(P, w, x, z, 0.7135, 0.7006, n, m, 7.4, TEAL);
  for (let i = 0; i < 46; i++) { const u = (i % 5) * 2, v = Math.floor(i / 5) * 2, x = -1651 + u * 0.72 + v * 0.7, z = 1927 - u * 0.7 + v * 1.4, k = i > 30 ? 0xe6dcc0 : 0x35509e; P.cyl([x, w.height(x, z) + 0.15, z], 0.92, 1.25, k); P.cyl([x, w.height(x, z) + 1.4, z], 0.98, 0.16, k); P.cyl([x, w.height(x, z) + 1.56, z], 0.55, 0.14, k); }
  for (let i = 0; i < 40; i++) { const x = -1682 + (i % 10) * 2.1 + Math.floor(i / 10) * 2.2, z = 1931 - (i % 10) * 1.5 + Math.floor(i / 10) * 4.4; palete(P, w, x, z, 0.8, -0.6, 0.7 + ri(i) * 1.5, [0xc58a63, 0xb97a55, 0xcfc4ac, 0xa8aaa8][i % 4], 1.7); }
  const d = F(-1674, 1921, -0.75, -0.66); d.b(0, 3, 0, 11.4, 2.5, 0.2, 0x34383c); d.arte(0, 3.1, 0.13, 11, 2.3, (g, W, H) => { fundo(g, W, H, '#34383c'); txt(g, 'Drive Thru', W * 0.33, H * 0.5, H * 0.62, '#f3f4f2', 'bold $px Arial, sans-serif', W * 0.6); }); for (const a of [-5, 0, 5]) d.b(a, 0, 0, 0.16, 3, 0.16, 0x6a6e72);
  // Localiza: quiosque verde com testeira e torre do logotipo
  const q = F(-1484.8, 1948.9, 0.7047, -0.7095); q.b(0, 0, -4.5, 9, 3.2, 8.4, 0xe8eae8); q.b(0, 3, -4.3, 13, 1.7, 10, 0x1f8f4a); q.b(4.6, 3, 0.2, 2.8, 3.3, 2.4, 0x1f8f4a); portas(q, -1, 6, 2.7, -0.2); q.arte(-1.6, 3.2, 0.75, 7.4, 1.3, (g, W, H) => { fundo(g, W, H, '#1f8f4a'); txt(g, 'Localiza', W * 0.56, H * 0.52, H * 0.8, '#f3f4f2', 'bold $px Arial, sans-serif'); area(g, '#9bd046', [W * 0.14, H * 0.2], [W * 0.27, H * 0.5], [W * 0.14, H * 0.8], [W * 0.18, H * 0.5]); }); q.solido(0, 9, -8.7, -0.3);
  for (const [x, z] of [[-1507, 1905], [-1530, 1887], [-1590, 1860], [-1620, 1885], [-1560, 1850], [-1500, 1993], [-1520, 2012]]) poste(P, w, x, z);
}

// ---------------------------------------------------------------- Decathlon
function decathlon(P, S, w, palmas) {
  const F = kit(P, S, w), D = (g, W, H) => { fundo(g, W, H, css(AZD)); g.strokeStyle = '#e6eaee'; g.lineWidth = H * 0.05; g.strokeRect(H * 0.07, H * 0.07, W - H * 0.14, H * 0.86); txt(g, 'DECATHLON', W / 2, H * 0.53, H * 0.74, '#eef1f3', '900 $px Arial, sans-serif', W * 0.9); };
  const tira = (f, a, y0, b, y1, d) => f.poli([[a, y0], [a + 0.45, y0], [b + 0.45, y1], [b, y1]], d, LARJ);                                 // friso laranja inclinado
  const f = F(-1650.15, 2081.25, -0.7, -0.714), t = v => v - 35.5; f.rip(t(0.4), t(71), 6, 6.4, 0.02, 1.2, 0xcfd3d4); f.b(0, 12.3, 0.08, 71.2, 0.35, 0.4, 0xe4e7e7);
  f.poli([[t(0), 5.8], [t(24), 5.8], [t(26), 12.3], [t(0), 12.3]], 0.09, AZD); tira(f, t(24), 5.8, t(26), 12.3, 0.1); f.poli([[t(43.6), 0], [t(71), 0], [t(71), 12.3], [t(41), 12.3]], 0.09, AZD); tira(f, t(43.3), 0, t(40.6), 12.3, 0.1);
  f.b(t(11.8), 6.7, 0.3, 20.6, 4.9, 0.4, AZD); f.arte(t(11.8), 6.75, 0.52, 20.4, 4.8, D);
  f.b(t(20), 4.5, 2.9, 40, 1.35, 5.8, 0xe6e9e9); f.b(t(20), 4.4, 2.9, 40.1, 0.12, 5.9, 0x9aa0a4); f.b(t(20), 0.02, 3.2, 41, 0.14, 6.6, 0x5a5e62); for (let i = 0; i <= 5; i++) { f.b(t(0.6 + i * 7.7), 0, 5.3, 0.4, 4.5, 0.4, 0xe6e9e9); f.solido(t(0.6 + i * 7.7), 0.4, 5.1, 5.5); }
  f.poli([[t(0), 0], [t(11.5), 0], [t(10), 4.5], [t(0), 4.5]], 0.09, AZD); tira(f, t(11.5), 0, t(10), 4.5, 0.1); f.arte(t(4.6), 1.9, 0.12, 8, 2, (g, W, H) => { fundo(g, W, H, css(AZD)); txt(g, 'ESPORTE PARA TODOS', W / 2, H * 0.3, H * 0.3, '#f3f4f2', 'bold $px Arial, sans-serif', W * 0.95); txt(g, 'TUDO PARA ESPORTE', W / 2, H * 0.68, H * 0.3, '#f3f4f2', 'bold $px Arial, sans-serif', W * 0.95); });
  for (const [a, n] of [[16, 'ENTRADA'], [23.4, 'SAÍDA']]) { portas(f, t(a), 4.6, 2.9, 0.12); f.b(t(a), 2.9, 0.3, 5, 0.8, 0.3, 0x55595e); f.s(n, t(a), 1.5, 0.3, 2.2, 0.32, '#30363b', '#f3f4f2'); }
  for (let i = 0; i < 9; i++) f.c(t(1 + i * 4.8), 0, 7, 0.24, 1, 0xf3f4f2); for (let i = 0; i < 9; i++) f.b(t(1.5 + i * 0.55), 0.15, 1.1, 0.42, 0.85, 0.9, 0x9aa3ac);
  // duas quadras encostadas na parede azul: piso verde-claro, mureta branca, alambrado azul alto, gols e cestas
  { const A0 = t(46), A1 = t(68), M = (A0 + A1) / 2, W = A1 - A0, D0 = 0.5, D1 = 7.3, az = 0x2f62b4, H = 6, L = (a, d, w_, e) => f.b(a, 0.13, d, w_, 0.02, e, 0xf3f4f2);
    f.b(M, -0.2, (D0 + D1) / 2, W + 0.6, 0.32, D1 - D0 + 0.6, 0xb9bdb8); f.b(M, 0.02, (D0 + D1) / 2, W, 0.1, D1 - D0, 0x7fb59c);
    for (const s of [-1, 1]) { const c = M + s * W / 4, l = W / 2 - 0.8; for (const d of [D0 + 0.4, D1 - 0.4]) L(c, d, l, 0.08); for (const e of [-l / 2, 0, l / 2]) L(c + e, (D0 + D1) / 2, 0.08, D1 - D0 - 0.8);
      for (const e of [-1, 1]) { const g = c + e * (l / 2 + 0.05), m = (D0 + D1) / 2; L(c + e * (l / 2 - 1.8), m, 0.08, 3.4); f.b(g, 0.1, m - 1.2, 0.09, 1.8, 0.09, 0xf3f4f2); f.b(g, 0.1, m + 1.2, 0.09, 1.8, 0.09, 0xf3f4f2); f.b(g, 1.85, m, 0.09, 0.09, 2.5, 0xf3f4f2);
        f.b(g + e * 0.12, 0.1, m, 0.14, 2.9, 0.14, 0xf3f4f2); f.b(g - e * 0.25, 2.6, m, 0.8, 0.1, 0.1, 0xf3f4f2); f.b(g - e * 0.6, 2.4, m, 0.06, 1, 1.5, 0x23314a); f.b(g - e * 0.64, 2.5, m, 0.05, 0.8, 1.3, 0xf3f4f2); f.b(g - e * 0.85, 2.55, m, 0.45, 0.05, 0.45, 0xe0632c); } }
    for (let i = 0; i <= 6; i++) for (const d of [D0, D1]) f.b(A0 + W * i / 6, 0, d, 0.1, H, 0.1, az); for (const y of [2.1, 4, H]) { for (const d of [D0, D1]) f.b(M, y, d, W, 0.07, 0.07, az); for (const a of [A0, A1]) f.b(a, y, (D0 + D1) / 2, 0.07, 0.07, D1 - D0, az); } f.b(A0 + W * 0.36, 0, D1, W * 0.72, 0.95, 0.16, 0xeceeed);
for (let a = A0 + 0.7; a < A1; a += 0.72) f.b(a, 0, D1, 0.025, H, 0.025, az); for (let d = D0 + 0.7; d < D1; d += 0.72) for (const a of [A0, A1]) f.b(a, 0, d, 0.025, H, 0.025, az); for (let y = 1.4; y < H; y += 0.72) { f.b(M, y, D1, W, 0.025, 0.025, az); for (const a of [A0, A1]) f.b(a, y, (D0 + D1) / 2, 0.025, 0.025, D1 - D0, az); }     // tela
    f.solido(A0, 0.2, D0, D1); f.solido(A1, 0.2, D0, D1); f.solido(A0 + W * 0.36, W * 0.72, D1 - 0.1, D1 + 0.1); f.solido(A1 - W * 0.08, W * 0.16, D1 - 0.1, D1 + 0.1); }
  for (const [x, z] of [[-1682.5, 2012.5], [-1679.8, 2015], [-1677.1, 2017.5]]) P.cyl([x, w.height(x, z), z], 0.08, 12, 0xe4e7e7); for (const [x, z, h] of [[-1686.5, 2008.5, 7], [-1673.5, 2019.5, 7.5], [-1669, 2022.5, 5]]) palmas.push(x, w.height(x, z) + 0.1, z, h);     // mastros e palmeiras da portaria
  // lateral da Linha Verde e a do lado da Leroy
  const g = F(-1655.6, 2126.15, -0.71, 0.704); g.rip(-28, 28, 0.2, 12.1, 0.02, 1.2, 0xcfd3d4); g.b(0, 12.3, 0.08, 56.6, 0.35, 0.4, 0xe4e7e7); g.poli([[-28.2, 0], [-22.5, 0], [-24.6, 12.3], [-28.2, 12.3]], 0.09, AZD); tira(g, -22.5, 0, -24.6, 12.3, 0.1); g.poli([[16, 0], [28.2, 0], [28.2, 12.3], [13.5, 12.3]], 0.09, AZD); g.b(23, 0, 1.6, 10.4, 4.6, 3.2, AZD); g.b(23, 0, 3.24, 7, 3.4, 0.08, 0xd8dcde); g.solido(23, 10.4, 0, 3.2);
  const h = F(-1604.9, 2076.45, 0.71, -0.704); h.rip(-28, 28, 0.2, 12.1, 0.02, 1.2, 0xcfd3d4); h.b(0, 12.3, 0.08, 56.6, 0.35, 0.4, 0xe4e7e7); h.poli([[24, 0], [28.2, 0], [28.2, 12.3], [22, 12.3]], 0.09, AZD); tira(h, 23.6, 0, 21.6, 12.3, 0.1); for (let i = 0; i < 9; i++) h.b(-22 + i * 5.2, 9.2, 0.7, 2.2, 1.5, 1.4, 0xb4babd);
  // caixa d'água cilíndrica (hoje toda branca), coberturas azuis das vagas
  const y = w.height(-1659.3, 2016.3); P.cyl([-1659.3, y - 0.5, 2016.3], 3.1, 20.5, 0xeceeed); P.cyl([-1659.3, y + 20, 2016.3], 3.25, 0.3, 0xc9cdcd); P.cyl([-1659.3, y + 20.3, 2016.3], 3.1, 2.9, 0xeceeed); P.cyl([-1659.3, y + 23.2, 2016.3], 3.25, 0.25, 0xc9cdcd); for (let i = 0; i < 26; i++) P.box([-1662.4, y + 1 + i * 0.85, 2016.3], [0, 0, 1], [1, 0, 0], 0.3, 0.06, 0.08, 0x8b9094);
  const c = []; for (let i = 0; i < 24; i++) { const a = i / 12 * Math.PI, b = (i + 1) / 12 * Math.PI; c.push([-1659.3 + 3.1 * Math.cos(a), 2016.3 + 3.1 * Math.sin(a), -1659.3 + 3.1 * Math.cos(b), 2016.3 + 3.1 * Math.sin(b)]); } for (const q of c) w.addStaticWall(...q);
  tendas(P, w, -1670.2, 2051, 0.728, 0.686, 4, 1, 7, AZD); tendas(P, w, -1621, 2051.6, 0.7, 0.714, 1, 1, 8, AZD);
  for (const [x, z] of [[-1690, 2060], [-1665, 2035], [-1690, 2090], [-1640, 2040], [-1700, 2115]]) poste(P, w, x, z);
}

// ---------------------------------------------------------------- Tenda Atacado (fundo do mesmo quarteirão, à vista da avenida)
function tenda(P, S, w) {
  const F = kit(P, S, w), AT = css(AZT), logo = (g, x, y, h) => { txt(g, 'tenda', x, y, h, '#f3f4f2', 'bold italic $px "Trebuchet MS", Arial, sans-serif'); g.fillStyle = '#e0383c'; g.fillRect(x - h * 0.95, y + h * 0.48, h * 1.9, h * 0.42); txt(g, 'atacado', x, y + h * 0.7, h * 0.34, '#f3f4f2', 'bold $px Arial, sans-serif'); };
  const faixa = (g, W, H) => { fundo(g, W, H, AT); area(g, '#eef0f0', [W * 0.08, 0], [W * 0.25, 0], [W * 0.27, H], [W * 0.12, H]); area(g, '#e0383c', [W * 0.2, 0], [W * 0.44, 0], [W * 0.47, H / 2], [W * 0.44, H], [W * 0.2, H], [W * 0.23, H / 2]); logo(g, W * 0.76, H * 0.36, H * 0.52); };
  // estacionamento coberto: 44,5 x 69 m, aberto dos lados, com a cumeeira escura no meio e faixas de telha clara
  const f = F(-1486, 2035, 0.7185, -0.6955), L = 44.5, D = 69.2; f.b(0, 6.8, -D / 2, L, 4.2, D, 0xe9ebeb); f.b(0, 10.9, -D / 2, L + 0.3, 0.3, D + 0.3, 0xc6cac9); f.b(0, 6.7, -D / 2, L - 0.4, 0.12, D - 0.4, 0x8d9396); f.arte(0, 6.8, 0.06, L, 4.2, faixa); f.b(0, 11.2, -36, L, 0.35, 0.8, 0x4a4e50);
  for (let i = 0; i < 6; i++) for (const d of [-18, -52]) f.b(-18.5 + i * 7.4, 11.2, d, 1, 0.08, 27, 0xf6f8f7);
  const l = F(-1478.4, 2059, 0.70, 0.714); l.arte(0, 6.8, 0.1, 22, 4.2, (g, W, H) => { fundo(g, W, H, AT); area(g, '#eef0f0', [0, 0], [W * 0.38, 0], [W * 0.44, H / 2], [W * 0.38, H], [0, H]); }); const r = F(-1509.3, 2026.6, -0.70, -0.714); r.b(0, 6.8, 0.05, 22, 4.2, 0.1, AZT);
  for (let i = 0; i < 6; i++) for (let k = 0; k < 7; k++) { const a = -21.5 + i * 8.6, d = -1 - k * 11; f.b(a, 0, d, 0.5, 6.8, 0.5, 0xd8dadb); f.b(a, 0, d, 0.56, 1.1, 0.56, k ? 0xf0b429 : 0xd8dadb); f.solido(a, 0.5, d - 0.25, d + 0.25); }
  for (let i = 0; i < 48; i++) { const a = -18 + (i % 12) * 3.1 + (i % 12 > 5 ? 1.6 : 0), d = [-17, -28.5, -39.5, -50.5][Math.floor(i / 12)]; if (ri(i * 11 + 5) < 0.3 || Math.abs(((a + 21.5 + 4.3) % 8.6) - 4.3) < 1.2) continue; const m = f.at(a, 0, d); carro(P, w, m[0], m[2], 0.7185, -0.6955, i + 200); }
  // prédio branco do fundo (Tenda / Expo Vale Sul): entrada em arco sob a cobertura, painéis azul e vermelho, duas fileiras de janelas na Rua Antares
  { const g = F(-1530.1, 2090.2, 0.699, -0.715); g.b(0, 0, 0.06, 37.6, 6.6, 0.12, 0xf1f2f1); g.b(3, 0, 0.1, 13, 6.4, 0.2, AZT); portas(g, 3, 9, 3.2, 0.24); g.arte(3, 3.7, 0.24, 9, 2.4, (x, W, H) => { fundo(x, W, H, AT); logo(x, W / 2, H * 0.36, H * 0.5); });
    const n = F(-1527, 2113.9, 0.702, 0.712); n.arte(1.4, 6.6, 0.08, 26.4, 3.7, (x, W, H) => { fundo(x, W, H, '#f1f2f1'); area(x, AT, [W * 0.3, 0], [W * 0.95, 0], [W, H / 2], [W * 0.95, H], [W * 0.3, H]); area(x, '#e0383c', [0, 0], [W * 0.3, 0], [W * 0.34, H / 2], [W * 0.3, H], [0, H], [W * 0.04, H / 2]); }); n.b(9, 0, 0.08, 1.2, 2.3, 0.12, 0x8b9094); n.b(4, 3.2, 0.08, 1.5, 1.3, 0.12, 0x9aa0a4);
    const m = F(-1529.7, 2132.6, 0.722, -0.692); m.b(0, 6.2, 0.08, 23, 4.9, 0.14, AZT); m.arte(1.5, 1, 0.18, 5, 7.6, (x, W, H) => { x.fillStyle = '#7d868c'; x.beginPath(); x.moveTo(0, H); x.lineTo(0, H * 0.45); x.quadraticCurveTo(W * 0.06, H * 0.12, W / 2, 0); x.quadraticCurveTo(W * 0.94, H * 0.12, W, H * 0.45); x.lineTo(W, H); x.fill(); x.strokeStyle = '#5c656b'; x.lineWidth = W * 0.02; for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(W * i / 5, H); x.lineTo(W * i / 5, H * 0.12); x.stroke(); } }, true);
    const e = F(-1553.4, 2173.5, 0.716, 0.698); e.b(0, 5.9, 0.08, 90.6, 0.25, 0.2, 0xdcdedd); e.b(0, 0, 0.05, 90.6, 0.5, 0.1, 0xd8dadb); e.poli([[45.2, 6.2], [45.2, 11.1], [30, 11.1], [27.5, 8.6], [30, 6.2]], 0.12, AZT);
    for (let i = 0; i < 14; i++) for (const y of [1.6, 4.3]) { const a = -42 + i * 6; if (a > 30 && y < 3) continue; e.b(a, y, 0.08, 3.9, 1.05, 0.12, 0xc9cdcc); e.b(a, y + 0.1, 0.15, 3.7, 0.85, 0.04, 0x39464c); for (const k of [-0.95, 0, 0.95]) e.b(a + k, y + 0.1, 0.18, 0.07, 0.85, 0.03, 0xc9cdcc); }
    for (let i = 0; i < 12; i++) e.b(31.4 - i * 0.5, 0.3 + (11 - i) * 0.33, 0.9, 0.5, 0.08, 1.1, 0xe0b32a); e.b(33.6, 4.1, 0.9, 4, 0.12, 1.2, 0xe0b32a); for (const y of [4.7, 5.2]) e.b(33.6, y, 1.45, 4, 0.06, 0.06, 0xe0b32a); for (const a of [31.8, 35.4]) e.b(a, 0, 1.4, 0.1, 5.2, 0.1, 0xe0b32a); e.b(34, 4.2, 0.08, 1.1, 2, 0.1, 0x6a7278);     // escada amarela
    for (let i = 0; i < 6; i++) e.b(-36 + i * 13.5, 10.5, -20, 1, 0.15, 26, 0xf6f8f7); }
  // totem de três faces e a placa ENTRADA
  const T = [-1453.8, 1980.9]; { const q = F(...T, 0.95, -0.3); q.b(0, -0.5, 0, 6, 0.8, 6, 0xe8b83a); for (const [k, nx, nz] of [[0, 0.95, -0.3], [1, -0.21, 0.98], [2, -0.74, -0.68]]) { const t = F(T[0] + nx * 1.5, T[1] + nz * 1.5, nx, nz); t.b(0, 0, -0.5, 3.6, 7, 1, 0xb9bec2); t.b(0, 7, -0.5, 3.6, 19, 1, 0x2a62b8); t.b(0, 21, 0.04, 3.7, 0.2, 0.1, 0xf3f4f2); t.arte(0, 8, 0.03, 3.4, 12.6, (g, W, H) => { fundo(g, W, H, '#2a62b8'); g.translate(W / 2, H / 2); g.rotate(-Math.PI / 2); logo(g, 0, -W * 0.14, W * 0.62); }); t.arte(0, 21.6, 0.03, 3.4, 3.6, (g, W, H) => { fundo(g, W, H, '#1a3a80'); logo(g, W / 2, H * 0.4, H * 0.32); }); } }
  { const [x, z] = T; for (let i = 0; i < 8; i++) { const a = i / 4 * Math.PI, b = (i + 1) / 4 * Math.PI; w.addStaticWall(x + 2 * Math.cos(a), z + 2 * Math.sin(a), x + 2 * Math.cos(b), z + 2 * Math.sin(b)); } }
  const e = F(-1421, 2004.6, 0.95, 0.1); e.b(0, 0, 0, 0.2, 2.4, 0.2, 0x8b9094); e.b(0, 2.2, 0, 1.3, 6.6, 0.3, AZT); e.arte(0, 2.4, 0.17, 1.2, 6.2, (g, W, H) => { fundo(g, W, H, AT); g.translate(W / 2, H * 0.58); g.rotate(-Math.PI / 2); txt(g, 'ENTRADA', 0, 0, W * 0.7, '#f3f4f2', 'bold $px Arial, sans-serif'); });
  for (const [x, z] of [[-1450, 2002], [-1435, 2025], [-1470, 2010], [-1445, 2045]]) { poste(P, w, x, z); const y = w.height(x, z); P.box([x + 0.5, y + 4.4, z], [1, 0, 0], [0, 0, 1], 0.5, 1.2, 0.04, VMT); P.box([x + 0.5, y + 3.4, z], [1, 0, 0], [0, 0, 1], 0.5, 1, 0.04, AZT); }
}

// ---------------------------------------------------------------- Auto Shopping Andrômeda: galpão aberto embaixo, testeira vermelha e branca
function autoshopping(P, S, w) {
  const F = kit(P, S, w), VM = 0xa83238, VMC = '#a83238', f = F(-1126.6, 2218.1, -0.7223, 0.6917), t = v => v - 29.5, L = 59, Y = 4.1, T = 9.2, COL = 0xd9d0bb;
  const canelado = (g, l) => { g.b(0, Y, -0.15, l, T - Y, 0.3, VM); for (let i = 1; i < 14; i++) g.b(0, Y + i * (T - Y) / 14, 0.02, l, 0.05, 0.05, 0x8a262c); g.b(0, T, -0.1, l + 0.2, 0.14, 0.6, 0x7a2226); };
  const nome = (g, W, H) => { fundo(g, W, H, '#eeefee'); for (let i = 1; i < 10; i++) { g.fillStyle = '#dcdedd'; g.fillRect(0, i * H / 10, W, 2); } area(g, '#2a2c30', [W * 0.02, H * 0.14], [W * 0.27, H * 0.14], [W * 0.14, H * 0.46], [W * 0.02, H * 0.46]); area(g, '#8e2a30', [W * 0.02, H * 0.52], [W * 0.14, H * 0.52], [W * 0.27, H * 0.86], [W * 0.02, H * 0.86]); area(g, '#8e2a30', [W * 0.27, H * 0.14], [W * 0.29, H * 0.14], [W * 0.17, H * 0.49], [W * 0.29, H * 0.86], [W * 0.27, H * 0.86], [W * 0.13, H * 0.49]);
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#2a2c30'; g.font = `${H * 0.4}px Arial, sans-serif`; g.fillText('Auto', W * 0.31, H * 0.36); const x = W * 0.31 + g.measureText('Auto').width; g.fillStyle = '#8e2a30'; g.font = `bold ${H * 0.27}px Arial, sans-serif`; g.fillText('Shopping', x + 4, H * 0.42, W * 0.98 - x); g.fillStyle = '#2a2c30'; g.font = `bold ${H * 0.21}px Arial, sans-serif`; g.fillText('andrômeda', W * 0.34, H * 0.74); g.fillStyle = '#8e2a30'; g.font = `${H * 0.16}px Arial, sans-serif`; g.fillText('★★★★★', W * 0.72, H * 0.74, W * 0.26); };
  const placa = (g, a, y, l, h, bg, fn) => { g.b(a, y, 0.1, l + 0.12, h + 0.12, 0.12, 0xe8e8e6); g.arte(a, y + 0.06, 0.18, l, h, (c, W, H) => { fundo(c, W, H, bg); fn(c, W, H); }); };
  const p3 = (c, W, H) => { txt(c, 'P3', W / 2, H * 0.42, H * 0.5, '#f3f4f2'); txt(c, 'AUTOMÓVEIS', W / 2, H * 0.8, H * 0.14, '#f3f4f2', 'bold $px Arial, sans-serif', W * 0.9); }, qi = (c, W, H) => { const u = Math.min(H * 1.5, W * 0.62); txt(c, 'Qi', W * 0.45 - u * 0.4, H * 0.5, u * 0.5, '#f3f4f2', 'bold italic $px Arial, sans-serif'); txt(c, 'motors', W * 0.45 + u * 0.34, H * 0.54, u * 0.27, '#f3f4f2', 'bold italic $px Arial, sans-serif'); };
  canelado(f, L); f.poli([[t(0), Y], [t(20.6), Y], [t(17.6), T - 1.2], [t(0), T - 1.2]], 0.06, 0xeeefee); f.arte(t(6.6), Y + 0.45, 0.1, 11, 3, nome);
  placa(f, t(21.6), 5.6, 2.8, 2.6, '#2f5a3a', p3); placa(f, t(26.4), 5.6, 2.9, 2.4, '#f0b429', (c, W, H) => { txt(c, 'V', W * 0.2, H * 0.42, H * 0.55, '#b3262e'); txt(c, 'ISION', W * 0.6, H * 0.46, H * 0.32, '#26282b', 'bold $px Arial, sans-serif', W * 0.6); });
  placa(f, t(37.3), 4.6, 14.2, 3.9, '#d8304a', (c, W, H) => { txt(c, 'O AUTO SHOPPING', W * 0.17, H * 0.17, H * 0.13, '#f3f4f2', 'bold $px Arial, sans-serif'); txt(c, 'pioneiro', W * 0.22, H * 0.44, H * 0.36, '#f6cf3a', 'bold italic $px "Brush Script MT", "Segoe Script", cursive', W * 0.4); txt(c, 'DO VALE', W * 0.32, H * 0.7, H * 0.14, '#f3f4f2', 'bold $px Arial, sans-serif'); c.fillStyle = '#eeefee'; c.fillRect(W * 0.62, 0, W * 0.38, H); c.fillStyle = '#f0b429'; c.fillRect(W * 0.66, H * 0.2, W * 0.29, H * 0.48); txt(c, 'TÁ BARATO,', W * 0.805, H * 0.33, H * 0.17, '#b3262e', '900 $px Arial, sans-serif', W * 0.26); txt(c, 'TÁ BARATO!', W * 0.805, H * 0.54, H * 0.17, '#b3262e', '900 $px Arial, sans-serif', W * 0.26); c.fillStyle = '#f6cf3a'; c.fillRect(0, H * 0.86, W * 0.5, H * 0.14); });
  placa(f, t(48), 5.6, 3, 2.3, '#f0f1f0', (c, W, H) => txt(c, 'SUPREMO', W * 0.55, H * 0.5, H * 0.25, '#24324a', 'bold $px Arial, sans-serif', W * 0.7)); placa(f, t(52.5), 5.6, 3.1, 2.3, '#1f2c4e', qi); placa(f, t(56.6), 5.6, 2.8, 2.3, '#9aa3ab', () => {});
  // laterais: a da Rua José Alves repete o nome; fundo e lado sul fechados
  const g = F(-1137.5, 2186.4, -0.738, -0.674); canelado(g, 28.2); g.poli([[-14.1, Y], [-3.6, Y], [-6, T - 1.2], [-14.1, T - 1.2]], 0.06, 0xeeefee); g.arte(-9.4, Y + 0.5, 0.1, 8.6, 2.5, nome); g.poli([[3.4, Y], [14.1, Y], [14.1, T - 1.2], [7.2, T - 1.2]], 0.06, 0xeeefee);
  const s = F(-1096, 2229, 0.714, 0.70); s.b(0, 0, -0.15, 28.6, T, 0.3, VM); const n = F(-1106.9, 2197.3, 0.71, -0.704); n.b(0, 0, -0.15, 60, T, 0.3, 0xcfc8b8);
  w.addStaticWall(-1128, 2176, -1085.8, 2218.6); w.addStaticWall(-1085.8, 2218.6, -1106.2, 2239.4);
  // telhado em panos de fibrocimento, pilares e as faixas penduradas entre eles
  for (let i = 0; i < 3; i++) { f.b(0, T - 0.5 - (i % 2) * 0.25, -4.9 - i * 9.4, L - 0.3, 0.3, 9.4, 0xaaa59b); f.b(0, T - 0.2, -0.6 - i * 9.4, L - 0.3, 0.5, 0.5, 0x8b8579); } for (let i = 0; i < 12; i++) f.b(t(3 + i * 4.8), T - 0.2, -14, 0.9, 0.08, 27, 0x7c776d);
  for (let i = 0; i <= 9; i++) for (let k = 0; k < 4; k++) { const a = t(0.5 + i * 6.45), d = -0.5 - k * 9.1; f.b(a, 0, d, 0.42, T - 0.6, 0.42, COL); f.solido(a, 0.42, d - 0.2, d + 0.2); }
  ['p', 'p', 'v', 'p', 'p', 'q', 'v', 'q', 'q'].forEach((k, i) => { const a = t(3.7 + i * 6.45); f.b(a, 3.1, -0.5, 5.8, 0.95, 0.1, 0x26282b); f.arte(a, 3.12, -0.43, 5.7, 0.9, (c, W, H) => { fundo(c, W, H, k === 'p' ? '#4d5a34' : k === 'q' ? '#26282b' : '#eeefee'); if (k === 'p') txt(c, 'P3  AUTOMÓVEIS', W / 2, H * 0.52, H * 0.6, '#f3f4f2', 'bold $px Arial, sans-serif', W * 0.8); else if (k === 'q') { qi(c, W, H); area(c, '#a8c83a', [W * 0.86, 0], [W, 0], [W, H], [W * 0.78, H]); } else { txt(c, 'V', W * 0.3, H * 0.5, H * 0.75, '#b3262e'); txt(c, 'ISION', W * 0.52, H * 0.52, H * 0.6, '#26282b', 'bold $px Arial, sans-serif'); } }); });
  for (let i = 0; i < 9; i++) f.b(t(3.7 + i * 6.45), 0.15, -9, 4.2, 0.9, 0.06, [0x3a6a3a, 0x8a2428, 0xe8e8e6][i % 3]);
  // cavaletes pretos de ripas na beira da calçada, com vigas, placas e a grade curva da esquina
  const D = 11.3, ripa = (a, l, d, h, e) => { for (let k = 0; k < h / 0.24; k++) f.b(a, 0.1 + k * 0.24, d, l, 0.13, e, PR); f.b(a, 0, d, l * 0.8, h, e * 0.7, 0x17181a); f.solido(a, l, d - e / 2, d + e / 2); };
  for (const [a, cor] of [[15.9, 0xe8e8e6], [25.8, 0xdfe0de], [39.2, 0x4d5a34], [51.6, 0x9aa3ab]]) { ripa(t(a), 1, D, 4.1, 0.7); f.b(t(a) - 0.2, 4.1, D, 0.1, 2.9, 0.1, PR); f.b(t(a) + 0.45, 4.9, D, 1.2, 2, 0.12, cor); } f.arte(t(39.65), 5.2, D + 0.08, 1.1, 1.3, (c, W, H) => { fundo(c, W, H, '#4d5a34'); p3(c, W, H); });
  for (const [a, b] of [[15.9, 25.8], [39.2, 51.6]]) for (const e of [-0.6, 0.6]) f.b(t((a + b) / 2), 4.1, D + e, b - a, 0.12, 0.12, PR); for (let i = 0; i < 24; i++) f.b(t(39.7 + i * 0.5), 4.2, D, 0.12, 0.06, 1.4, PR); for (let i = 0; i < 14; i++) f.b(t(16.5 + i * 0.68), 4.2, D, 0.08, 0.06, 1.4, PR); f.b(t(20.9), 3.55, D + 0.6, 2.8, 0.5, 0.08, 0xf0b429); f.arte(t(20.9), 3.57, D + 0.66, 2.7, 0.46, (c, W, H) => { fundo(c, W, H, '#f0b429'); txt(c, 'ENTRADA', W / 2, H * 0.54, H * 0.78, '#26282b', 'bold $px Arial, sans-serif'); });
  const cv = [[9, D], [3.5, D], [-0.5, D - 0.8], [-3.4, D - 2.6], [-5.2, D - 5.2], [-6, 2.5]]; for (let i = 1; i < cv.length; i++) { const A = f.at(t(cv[i - 1][0]), 0, cv[i - 1][1]), B = f.at(t(cv[i][0]), 0, cv[i][1]), l = Math.hypot(B[0] - A[0], B[2] - A[2]), u = [(B[0] - A[0]) / l, 0, (B[2] - A[2]) / l]; for (let k = 0; k < 13; k++) P.box([(A[0] + B[0]) / 2, A[1] + 0.25 + k * 0.27, (A[2] + B[2]) / 2], u, [-u[2], 0, u[0]], l / 2, 0.1, 0.03, PR); P.box(A, u, [-u[2], 0, u[0]], 0.07, 3.7, 0.07, PR); w.addStaticWall(A[0], A[2], B[0], B[2]); }
  f.b(t(61.1), 0, -14.6, 4, 5, 28.6, 0x66759c); f.solido(t(61.1), 4, -28.9, -0.3);                                     // anexo baixo de telha azulada
  for (let i = 0; i < 6; i++) { const m = g.at(-11.5 + i * 3.4, 0, 3.6); carro(P, w, m[0], m[2], -0.738, -0.674, i + 60); }
  // carros à venda no pátio e sob o galpão, todos de frente para a avenida
  let i = 0; for (const [d, k0] of [[3.6, 0], [8.4, 5], [-4.6, 0], [-9.8, 3], [-18.5, 0], [-24.5, 4]]) for (let a = 1.9 + k0 * 0.3; a < 58; a += 2.72) { i++; if (ri(i * 7) < 0.13 || (d > 6 && ((a > 17 && a < 25) || a < 1 || a > 55))) continue; const m = f.at(t(a), 0, d); if (Math.abs(((a - 0.5) % 6.45) - 0.1) < 0.9 && d < 0) continue; carro(P, w, m[0], m[2], -0.7223, 0.6917, i); w.addStaticWall(m[0] - 0.66, m[2] - 1.4, m[0] + 0.66, m[2] + 1.4); }
  for (let a = 3; a < 57; a += 5.44) for (const d of [5.8]) f.b(t(a), -0.05, d, 0.12, 0.1, 10, 0xe8b83a);
}

// ---------------------------------------------------------------- Paróquia Espírito Santo: nave em leque, átrio de arcos com anjos, torre sineira e santuário
const C = [-520, 3297.2], R = 39, RA = 44.3, pol = (r, g) => { const a = g * Math.PI / 180; return [C[0] + r * Math.sin(a), C[1] - r * Math.cos(a)]; };
function igreja(P, S, w, palmas) {
  const F = kit(P, S, w), Y0 = w.height(...pol(46, 49)) + 0.3, eixo = 49, H = 12.7;
  const seg = (A, B, y, h, e, hex, dentro = 0) => { const l = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / l, 0, (B[1] - A[1]) / l], n = [-u[2], 0, u[0]]; P.box([(A[0] + B[0]) / 2 + n[0] * dentro, Y0 + y, (A[1] + B[1]) / 2 + n[2] * dentro], u, n, l / 2, h, e / 2, hex); };
  const cyl = (p, y, r, h, hex) => P.cyl([p[0], Y0 + y, p[1]], r, h, hex), mix = (A, B, t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
  const pinaculo = (p, u, n) => { const c = [p[0] + n[0] * 0.35, p[1] + n[1] * 0.35], b = (y, l, e, h, hex = CONC) => P.box([c[0], Y0 + y, c[1]], [u[0], 0, u[1]], [n[0], 0, n[1]], l / 2, h, e / 2, hex); b(-1.5, 0.6, 0.9, H - 0.9); b(H - 2.4, 0.75, 1.2, 1.6); b(H - 0.8, 1, 1.6, 0.7); cyl(c, H - 0.1, 0.38, 0.5, CONC); cyl(c, H + 0.4, 0.56, 0.5, CONC); cyl(c, H + 0.9, 0.42, 0.35, CONC); cyl(c, H + 1.25, 0.24, 0.35, CONC); cyl(c, H + 1.6, 0.1, 0.35, CONC); };
  const anjo = (p, u, n) => { const q = [p[0] + n[0] * 0.45, p[1] + n[1] * 0.45], y = 4.7, bx = (a, k, l, h, e, hex, d = 0) => P.box([q[0] + u[0] * a + n[0] * d, Y0 + k, q[1] + u[1] * a + n[1] * d], [u[0], 0, u[1]], [n[0], 0, n[1]], l / 2, h, e / 2, hex); cyl(q, y - 0.35, 0.34, 0.35, 0xb98a4a); cyl(q, y, 0.27, 0.75, 0xb0703c); cyl(q, y + 0.75, 0.2, 0.6, 0xc07c48); cyl(q, y + 1.38, 0.14, 0.28, 0xe2c4a0); for (const e of [-1, 1]) { bx(e * 0.36, y + 0.55, 0.26, 1.15, 0.1, 0xf0ece0, -0.18); bx(e * 0.55, y + 0.85, 0.16, 1, 0.09, 0xf0ece0, -0.2); bx(e * 0.24, y + 0.75, 0.12, 0.45, 0.12, 0xc07c48, 0.1); } };
  const vitral = (A, B, y, l, h) => { const m = mix(A, B, 0.5), u = [B[0] - A[0], B[1] - A[1]], k = Math.hypot(...u), n = [u[1] / k, -u[0] / k], s = (m[0] - C[0]) * n[0] + (m[1] - C[1]) * n[1] > 0 ? 1 : -1, f = F(m[0], m[1], n[0] * s, n[1] * s), dy = Y0 - f.at(0, 0, 0)[1];
    f.arte(0, y + dy, 0.12, l, h, (g, W, Q) => { const arco = r => { g.beginPath(); g.moveTo(W / 2 - r, Q); g.lineTo(W / 2 - r, W / 2); g.arc(W / 2, W / 2, r, Math.PI, 0); g.lineTo(W / 2 + r, Q); g.closePath(); }; g.fillStyle = '#d8d0c0'; arco(W / 2); g.fill(); g.save(); arco(W * 0.4); g.clip(); const k = ['#2f6f9e', '#c8783a', '#7a2f3a', '#3f8a6a', '#d8b04a', '#3a4f8e']; for (let i = 0; i < 7; i++) for (let j = 0; j < 14; j++) { g.fillStyle = k[Math.floor(ri(i * 13 + j * 7) * 6)]; g.fillRect(i * W / 7, j * Q / 14, W / 7 - 2, Q / 14 - 2); } g.restore(); }, true); };
  // um vão: parede de dentro (A-B) e linha das colunas (a-b)
  const vao = (A, B, a, b, n, j) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], nn = j ? 0 : 0;
    for (let i = 0; i < 12; i++) { const t = (i + 0.5) / 12, y = 3.1 + 1.55 * Math.sqrt(1 - Math.min(0.999, ((t - 0.5) * 2.12) ** 2 > 1 ? 0.999 : ((t - 0.5) * 2.12) ** 2)); seg(mix(a, b, i / 12), mix(a, b, (i + 1) / 12 + 0.002), y, 5.3 - y, 0.4, CONCL); }
    seg(a, b, 5.3, 1.1, 0.45, CONCL); seg(a, b, 6.4, 0.16, 0.7, CONC); seg(a, b, 5.2, 0.12, 0.6, CONC);
    const m0 = mix(A, a, 0.5), m1 = mix(B, b, 0.5), e = Math.hypot(A[0] - a[0], A[1] - a[1]); seg(mix(m0, m1, -0.02), mix(m0, m1, 1.02), 5.35, 0.25, e, 0xc4bdb0); seg(mix(m0, m1, -0.02), mix(m0, m1, 1.02), -1.2, 1.35, e + 0.6, 0xb3aa9c);
    cyl(a, 0, 0.36, 0.5, CONC); cyl(a, 0.5, 0.22, 2.7, CONCL); cyl(a, 3.1, 0.34, 0.3, 0xb98a4a); anjo(a, u, n);
    seg(mix(A, B, 0.2), mix(A, B, 0.8), 0.1, 3.7, 0.3, 0x4a2f2a); seg(mix(A, B, 0.27), mix(A, B, 0.49), 0.15, 3.4, 0.4, 0x6e4a3a); seg(mix(A, B, 0.51), mix(A, B, 0.73), 0.15, 3.4, 0.4, 0x6e4a3a);
    if (!j) { seg(a, b, 0.95, 0.08, 0.1, 0x7c8a88); seg(a, b, 0.2, 0.72, 0.05, 0x9ab0ac); }
  };
  const G = Array.from({ length: 14 }, (_, i) => 10 + i * 6);
  for (let i = 0; i < 13; i++) { const g0 = G[i], g1 = G[i + 1], A = pol(R, g0), B = pol(R, g1), m = (g0 + g1) / 2 * Math.PI / 180, n = [Math.sin(m), -Math.cos(m)]; seg(A, B, H - 0.35, 0.55, 0.7, CONC); if (i >= 5 && i <= 7) continue; vao(A, B, pol(RA, g0), pol(RA, g1), n, i > 3 && i < 9); if ([3, 4, 8, 9].includes(i)) { const M = mix(A, B, 0.5); vitral(mix(A, M, 0.12), mix(A, M, 0.98), 7.4, 1.5, 2.9); vitral(mix(M, B, 0.02), mix(M, B, 0.88), 7.4, 1.5, 2.9); } }
  G.forEach((g, i) => { if (i === 6 || i === 7) return; const a = g * Math.PI / 180, n = [Math.sin(a), -Math.cos(a)]; pinaculo(pol(R, g), [-n[1], n[0]], n); if (i === 13 || i === 5) { const p = pol(RA, g); cyl(p, 0, 0.36, 0.5, CONC); cyl(p, 0.5, 0.22, 2.7, CONCL); anjo(p, [-n[1], n[0]], n); } });
  // lados retos do leque: poente com arcada, sul só com pilastras
  { const a = 10 * Math.PI / 180, r = [Math.sin(a), -Math.cos(a)], n = [-Math.cos(a), -Math.sin(a)], p = (k, d) => { const q = pol(k, 10); return [q[0] + n[0] * d, q[1] + n[1] * d]; }; for (let i = 0; i < 4; i++) { const k0 = R - i * 5, k1 = R - (i + 1) * 5; vao(p(k0, 0), p(k1, 0), p(k0, 5), p(k1, 5), n, 0); seg(p(k0, 0), p(k1, 0), H - 0.35, 0.55, 0.7, CONC); pinaculo(p(k1, 0), r, n); } }
  { const a = 88 * Math.PI / 180, r = [Math.sin(a), -Math.cos(a)], n = [Math.cos(a), Math.sin(a)]; for (let i = 0; i < 4; i++) { seg(pol(R - i * 5, 88), pol(R - (i + 1) * 5, 88), H - 0.35, 0.55, 0.7, CONC); pinaculo(pol(R - (i + 1) * 5, 88), r, n); } }
  // portal: abóbada de berço avançada até perto da torre
  const nE = [Math.sin(eixo * Math.PI / 180), -Math.cos(eixo * Math.PI / 180)], f = F(...pol(R, eixo), ...nE), dy = Y0 - f.at(0, 0, 0)[1], rv = 4.5, yv = 5.2 + dy;
  for (let i = 0; i < 18; i++) { const a = (i + 0.5) / 18 * Math.PI, c = Math.cos(a), s = Math.sin(a), T = [nE[1], 0, -nE[0]]; P.box(f.at(c * rv, yv + s * rv, 3.2), [T[0] * -s, c, T[2] * -s], [nE[0], 0, nE[1]], rv * Math.PI / 36 + 0.05, 0.45, 3.8, CONCL, [T[0] * c, s, T[2] * c]); }
  for (const e of [-1, 1]) { f.b(e * (rv + 0.22), dy - 1, 3.2, 0.46, 6.3, 7.6, CONCL); f.solido(e * (rv + 0.22), 0.46, -0.5, 7); f.b(e * (rv + 1.5), dy - 1, 2.6, 2.2, 7.4, 5.6, CONCL); f.b(e * (rv + 1.5), dy + 6.4, 2.6, 2.3, 0.16, 5.8, CONC); f.solido(e * (rv + 1.5), 2.2, -0.5, 5.4); }
  f.b(0, dy, 0.15, 8.8, 5.4, 0.2, 0x8c7a68); for (let i = 0; i < 10; i++) f.b(0, yv + i * 0.44, 0.15, 2 * Math.sqrt(rv * rv - (i * 0.44) ** 2) - 0.1, 0.46, 0.2, 0x8c7a68); f.b(0, dy, 0.35, 4.4, 4, 0.2, 0x4e2f22); for (const a of [-1.65, -0.55, 0.55, 1.65]) f.b(a, dy + 0.1, 0.5, 0.96, 3.7, 0.1, 0x74452e); f.arte(0, dy + 4.6, 0.4, 3.4, 3.4, (g, W) => { const k = ['#d8b04a', '#2f6f9e', '#c8783a', '#7a2f3a']; k.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(W / 2, W / 2, W / 2 * (1 - i * 0.22), 0, 7); g.fill(); }); g.fillStyle = '#f3efe2'; g.beginPath(); g.ellipse(W / 2, W * 0.52, W * 0.06, W * 0.13, 0, 0, 7); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.ellipse(W / 2 + s * W * 0.14, W * 0.44, W * 0.15, W * 0.05, s * -0.5, 0, 7); g.fill(); } }, true);     // porta e a rosácea do Espírito Santo
  for (let i = 0; i < 5; i++) f.b(0, dy - 1.2, 7.3 + i * 0.36, 9, 1.35 - i * 0.16, 0.38, 0xaaa294); f.b(0, dy - 1.2, 3.6, 9, 1.38, 7.4, 0xb3aa9c);
  { const m = new THREE.Mesh(new THREE.RingGeometry(20, 38.8, 26, 1, 2.5 * Math.PI / 180, 77 * Math.PI / 180).rotateX(-Math.PI / 2), toon({ color: 0xf1f0ec })); m.position.set(C[0], Y0 + 12.05, C[1]); m.receiveShadow = true; S.add(m); for (const g of G) seg(pol(20.5, g), pol(38.6, g), 12.05, 0.4, 0.45, 0xb9b8b6); }     // telhado branco com nervuras
  // torre: duas lâminas de concreto que afinam, vigas, cruz, gaiola da escada e o olho com os cinco sinos
  const t = F(-483.2, 3266.3, ...nE), TH = 37.5, N = 15, lx = k => 2.95 - 0.75 * k; for (const e of [-1, 1]) { for (let i = 0; i < N; i++) { const k = (i + 0.5) / N; t.b(e * lx(k), i * TH / N - (i ? 0 : 1), 0, 1.45 - 0.4 * k, TH / N + (i ? 0.02 : 1), 5.2 - 2.7 * k, i % 2 ? 0xb9b3a8 : 0xb4aea3); t.b(e * lx(k), i * TH / N, 2.62 - 1.35 * k, 0.3, TH / N + 0.02, 0.12, 0x9c968b); } t.b(e * 2.2, TH, 0, 0.95, 2, 2.1, 0xb9b3a8); t.solido(e * 2.95, 1.5, -2.6, 2.6); }
  for (const [y, h] of [[15.2, 1.9], [25.6, 1.5]]) t.b(0, y, 0, 5, h, 1.5, 0xb4aea3); t.b(-0.16, 12.6, 1, 0.22, 6.2, 0.4, 0x4b5052); t.b(0.16, 12.6, 1, 0.22, 6.2, 0.4, 0x4b5052); for (const e of [-0.16, 0.16]) t.b(0, 16.6 + e, 1, 3.5, 0.22, 0.4, 0x4b5052);
  for (let i = 0; i < 22; i++) { const a = (i + 0.5) / 22 * Math.PI * 2, x = Math.cos(a) * 2.6, y = 31.4 + Math.sin(a) * 1.75; t.b(x, y - 0.3, 0, 0.85, 0.6, 2.4, 0xaaa499); } for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 8 * Math.PI; t.b(Math.cos(a) * 1.05, 31.2 + Math.sin(a) * 1.05, 0.9, 0.42, 0.42, 0.9, 0x8f897e); } for (const e of [-1, 1]) t.b(e * 3.6, 30.6, 0, 1.6, 1.8, 2.6, 0xaaa499);
  for (const [a, r] of [[0, 0.62], [-1.5, 0.38], [1.5, 0.38], [-0.85, 0.32], [0.85, 0.32]]) { t.c(a, 30.6, -0.5, r, r * 1.3, 0xc09a45); t.c(a, 30.4, -0.5, r * 1.2, 0.2, 0xa8822e); } t.c(0, 33.2, 0, 0.5, 0.9, 0xaaa499); for (const e of [-0.7, 0.7]) t.c(e, 33.1, 0, 0.12, 1.2, 0xf0f2f4);
  for (let i = 0; i < 46; i++) { const y = 2.4 + i * 0.6; t.b(-1.75, y, 1.1, 0.7, 0.05, 0.05, i % 6 < 3 ? 0xc8ccd0 : 0xc0504a); } for (const a of [-2.1, -1.4]) t.b(a, 2.2, 1.1, 0.06, 28, 0.06, 0xb9bdc0); for (let i = 0; i < 14; i++) t.b(-1.75, 4 + i * 2, 1.5, 0.8, 0.05, 0.7, 0xb9bdc0);
  for (const [a, d] of [[-5.5, 2], [5.5, 2], [-5, -2], [5, -2]]) { t.b(a, 0, d, 2.4, 0.5, 1.6, 0x4f8a3a); t.b(a, 0.45, d, 1.9, 0.5, 1.2, 0x62a045); }
  // cerca de pedra e tela: contorna a esquina e segue pela Cassiopeia, com portões de tela e o disco da paróquia
  const cerca = (fecha, ...q) => cercado(P, w, q, { h: 2.3, hm: fecha ? 0 : 0.75, grade: 0x8a8e92, mureta: 0xb8a07a, tela: 1, passo: fecha ? 99 : 5 });
  cerca(0, -484, 3303.4, -471.2, 3302.6, -470.6, 3289.5); cerca(1, -470.6, 3289.5, -470.2, 3282.8); cerca(0, -470.2, 3282.8, -470.6, 3267); cerca(1, -470.6, 3267, -478, 3254.2); cerca(0, -478, 3254.2, -505, 3251.9); cerca(1, -505, 3251.9, -510.5, 3251.4); cerca(0, -510.5, 3251.4, -522, 3250.4); cerca(1, -522, 3250.4, -528, 3249.9); cerca(0, -528, 3249.9, -534.5, 3249.4);
  for (const [x, z, a, b] of [[-507.75, 3251.65, -0.09, -1], [-525, 3250.15, -0.09, -1], [-474.3, 3260.6, 0.87, -0.5]]) F(x, z, a, b).arte(0, 0.7, 0.08, 1, 1, (g, W) => { g.fillStyle = '#f3f4f2'; g.beginPath(); g.arc(W / 2, W / 2, W / 2, 0, 7); g.fill(); txt(g, 'PES', W / 2, W / 2, W * 0.36, '#8e2430', 'bold $px Arial, sans-serif'); }, true);
  // santuário de adoração (norte do bloco anexo): três painéis ogivais com mosaicos
  const s = F(-526.4, 3272.45, 0, -1); for (const a of [-5.3, 5.3]) for (let i = 0; i < 9; i++) s.b(a, i * 0.95, 0.12, 0.8, 0.86, 0.5, 0xcfae7a);
  s.arte(0, 0, 0.3, 11.2, 11.4, (g, W, Q) => {
    const m = W / 11.2, Yy = y => Q - y * m, ogiva = (x, l, y0, y1) => { g.beginPath(); g.moveTo(x - l / 2, Yy(0)); g.lineTo(x - l / 2, Yy(y0)); g.quadraticCurveTo(x - l * 0.42, Yy(y0 + (y1 - y0) * 0.7), x, Yy(y1)); g.quadraticCurveTo(x + l * 0.42, Yy(y0 + (y1 - y0) * 0.7), x + l / 2, Yy(y0)); g.lineTo(x + l / 2, Yy(0)); g.closePath(); };
    for (const e of [-1, 1]) { const x = W / 2 + e * 3.65 * m; g.fillStyle = '#b8a27e'; ogiva(x, 3.8 * m, 7.9, 9.7); g.fill(); g.fillStyle = '#6a6468'; ogiva(x, 3.3 * m, 7.9, 9.3); g.fill(); g.fillStyle = '#e9ddc2'; g.fillRect(x - 1.9 * m, Yy(7.9), 3.8 * m, 7.9 * m); g.fillStyle = '#cdb78e'; g.fillRect(x - 1.9 * m, Yy(8), 3.8 * m, 0.28 * m); txt(g, e < 0 ? 'A' : 'Ω', x, Yy(8.45), 1.1 * m, '#8e2430');
      for (const k of [-0.85, 0.85]) { g.fillStyle = '#f6f4ee'; g.fillRect(x + (k - 0.62) * m, Yy(5), 1.24 * m, 4.1 * m); g.fillStyle = '#2b3a40'; g.fillRect(x + (k - 0.45) * m, Yy(4.8), 0.9 * m, 3.7 * m); g.strokeStyle = '#7c93a0'; g.lineWidth = 2; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(x + (k - 0.45) * m, Yy(4.6 - i * 0.55)); g.lineTo(x + (k + 0.45) * m, Yy(4.35 - i * 0.55)); g.stroke(); } }
      g.fillStyle = '#f4f1e6'; g.strokeStyle = '#4a5a6a'; g.lineWidth = 3; g.beginPath(); g.ellipse(x - 0.55 * m, Yy(6.8), 0.7 * m, 0.28 * m, -0.9, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.ellipse(x + 0.55 * m, Yy(6.8), 0.7 * m, 0.28 * m, 0.9, 0, 7); g.fill(); g.stroke(); area(g, '#f0ead8', [x - 0.3 * m, Yy(7)], [x + 0.3 * m, Yy(7)], [x + 0.45 * m, Yy(5.6)], [x - 0.45 * m, Yy(5.6)]); g.fillStyle = '#9a2430'; g.fillRect(x - 0.08 * m, Yy(6.6), 0.16 * m, 0.9 * m); g.fillStyle = '#c89a78'; g.beginPath(); g.arc(x, Yy(7.25), 0.24 * m, 0, 7); g.fill(); }
    const x = W / 2; g.fillStyle = '#c4ab80'; ogiva(x, 4.1 * m, 8, 11.3); g.fill(); g.fillStyle = '#5c5a62'; ogiva(x, 3.3 * m, 8, 10.6); g.fill(); g.fillStyle = '#8a8c98'; ogiva(x, 1.9 * m, 8, 10.4); g.fill(); g.fillStyle = '#2d5f9c'; g.beginPath(); g.arc(x, Yy(7.9), 1.45 * m, 0, 7); g.fill(); g.fillStyle = '#d8b04a'; g.beginPath(); g.arc(x, Yy(8.35), 0.62 * m, 0, 7); g.fill(); g.fillStyle = '#4a3024'; g.beginPath(); g.arc(x, Yy(8.35), 0.42 * m, 0, 7); g.fill(); g.fillStyle = '#d0a07a'; g.beginPath(); g.arc(x, Yy(8.28), 0.27 * m, 0, 7); g.fill();
    area(g, '#a02634', [x - 0.6 * m, Yy(7.8)], [x + 0.6 * m, Yy(7.8)], [x + 0.85 * m, Yy(5)], [x - 0.85 * m, Yy(5)]); area(g, '#e8e2d0', [x - 0.15 * m, Yy(7.8)], [x + 0.3 * m, Yy(7.8)], [x + 0.35 * m, Yy(5)], [x - 0.3 * m, Yy(5)]); g.fillStyle = '#e4d8bc'; g.fillRect(x - 1.65 * m, Yy(4.3), 3.3 * m, 4.3 * m); txt(g, 'Santuário', x, Yy(3.85), 0.6 * m, '#7a6238', 'bold $px Georgia, serif', 3 * m); g.fillStyle = '#7a3c22'; g.fillRect(x - 1.2 * m, Yy(3.3), 2.4 * m, 3.3 * m); g.strokeStyle = '#542612'; g.lineWidth = 4; for (const e of [-1, 0]) for (let i = 0; i < 3; i++) g.strokeRect(x + (e * 1.2 + 0.15) * m, Yy(3.1 - i * 1.05), 0.9 * m, 0.85 * m);
  }, true);
  for (const e of [-1, 1]) { s.b(e * 3.65, 0, 1, 3.6, 0.6, 1, 0xb8b0a0); s.b(e * 3.65, 0.6, 1, 3.3, 0.35, 0.7, 0x4f8a3a); s.c(e * 1.8, 0, 1.3, 0.32, 0.8, 0xe8e8e4); s.c(e * 1.8, 0.8, 1.3, 0.14, 1.8, 0x3f7634); }
  for (const [a, d, h] of [[7.9, 10, 8], [4.9, 15, 7], [-0.6, 14.5, 7.5], [9, 3.5, 5], [23, 1, 5]]) { const q = s.at(-a, 0, d); palmas.push(q[0], w.height(q[0], q[2]) + 0.1, q[2], h); }
  for (let i = 0; i < 26; i++) { const x = -549 + (i % 2) * 8.4, z = 3276 + Math.floor(i / 2) * 2.7; if (ri(i * 5) > 0.2) carro(P, w, x, z, i % 2 ? -1 : 1, 0, i + 90); }
}

export function addAndromeda(scene, world) {
  for (const [fn, x, z] of [[divisas, -1600, 2000], [leroy, -1560, 1930], [decathlon, -1645, 2080], [tenda, -1490, 2040], [autoshopping, -1125, 2215], [igreja, -500, 3280]]) {
    const P = parts(), S = new THREE.Group(), palmas = []; fn(P, S, world, palmas); S.add(P.done()); if (palmas.length) S.add(buildPalms(palmas)); scene.add(perto(S, x, world.height(x, z), z, 1000));
  }
}
