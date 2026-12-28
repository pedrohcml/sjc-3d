// Monta um carro esculpido em forma.js: pintura projetada, forro, vidros, contorno, rodas, acessórios e cabine.
import * as THREE from './three.js';
import { fisico, SUP, bloco as caixa, placa, placa as rnd } from './fisico.js';
import { PINTURA, VIDRO, Molde, mix, grade, tubo, bola, cano, contato } from './models.js';
import { CARROS } from './carros.js';
import { ATLAS, carroceria, medida, lut, vistaGL } from './forma.js';
import { cabine, forro } from './cabine.js';
import { emissivo } from './fx.js';

const lat = { mat: PINTURA }, CR = 0xd5dade, PR = 0x17181c, RES = 3072, S = RES / ATLAS.M;

// ---------------------------------------------------------------- pintura
function pintor(e) {
  const A = document.createElement('canvas'), B = document.createElement('canvas'); A.width = A.height = RES; B.width = B.height = 512; const a = A.getContext('2d'), b = B.getContext('2d'), letras = [];
  a.fillStyle = e.cor; a.fillRect(0, 0, RES, RES); a.fillStyle = '#1c1d21'; a.fillRect(RES * 0.957, RES * 0.957, 200, 200); b.fillStyle = '#000'; b.fillRect(0, 0, 512, 512); let c = a, view = '', ult = null, usa = [a];
  const vista = (nome, x0, y0, w, h, ox, oy, ky = 1) => fn => { view = nome; for (const [q, s] of [[a, S], [b, 512 / ATLAS.M]]) { q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.beginPath(); q.rect(x0 * s, y0 * s, w * s, h * s); q.clip(); q.setTransform(s, 0, 0, -s * ky, ox * s, oy * s); } fn(); a.restore(); b.restore(); };
  const suave = (P, fecha) => { const n = P.length, q = i => fecha ? P[(i + n) % n] : P[Math.min(n - 1, Math.max(0, i))], o = new Path2D(); o.moveTo(...P[0]); for (let i = 0; i < (fecha ? n : n - 1); i++) { const [p0, p1, p2, p3] = [q(i - 1), q(i), q(i + 1), q(i + 2)]; o.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, ...p2); } if (fecha) o.closePath(); return o; };
  const cantos = (P, r) => { const o = new Path2D(), n = P.length, m = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]; o.moveTo(...m(P[n - 1], P[0])); for (let i = 0; i < n; i++) o.arcTo(...P[i], ...m(P[i], P[(i + 1) % n]), Math.min(r, Math.hypot(P[i][0] - P[(i + 1) % n][0], P[i][1] - P[(i + 1) % n][1]) * 0.45)); o.closePath(); return o; };
  const enche = (o, cor) => { ult = o; for (const q of usa) { q.fillStyle = cor; q.fill(o); } }, risca = (o, w, cor) => { for (const q of usa) { q.strokeStyle = cor; q.lineWidth = w; q.lineCap = 'round'; q.lineJoin = 'round'; q.stroke(o); } }, preso = fn => { a.save(); if (ult) a.clip(ult); fn(); a.restore(); };
  const p = {
    lado: vista('lado', 0, 0, ATLAS.M, ATLAS.topo, -e.z0, 2.02), topo: vista('topo', 0, ATLAS.topo, ATLAS.M, 2.2, -e.z0, ATLAS.topo + 1.1), frente: vista('frente', 0, ATLAS.pontas, 2.2, 1.35, 1.1, ATLAS.pontas + (e.H + 0.03) * e.epy, e.epy), tras: vista('tras', 2.3, ATLAS.pontas, 2.2, 1.35, 3.4, ATLAS.pontas + (e.H + 0.03) * e.epy, e.epy),
    pol: (P, cor) => { const o = new Path2D(); P.forEach((q, i) => i ? o.lineTo(...q) : o.moveTo(...q)); o.closePath(); enche(o, cor); }, sua: (P, cor) => enche(suave(P, true), cor), lin: (P, w, cor, reto) => { const o = reto || P.length < 3 ? new Path2D() : suave(P); if (reto || P.length < 3) P.forEach((q, i) => i ? o.lineTo(...q) : o.moveTo(...q)); risca(o, w, cor); },
    eli: (x, y, rx, ry, cor) => { const o = new Path2D(); o.ellipse(x, y, rx, ry, 0, 0, 7); enche(o, cor); }, anel: (x, y, r, w, cor) => { const o = new Path2D(); o.arc(x, y, r, 0, 7); risca(o, w, cor); }, ret: (x, y, w, h, cor, r = 0) => { const o = new Path2D(); r ? o.roundRect(x, y, w, h, r) : o.rect(x, y, w, h); enche(o, cor); },
    vid: (P, bd = 0.02, cor = '#101216', r = 0.035) => { const o = cantos(P, r); risca(o, bd * 2, cor); for (const q of [a, b]) { q.globalCompositeOperation = q === a ? 'destination-out' : 'source-over'; q.fillStyle = '#000'; q.fill(o); q.globalCompositeOperation = 'source-over'; } },
    par: fn => { fn(); for (const q of [a, b]) { q.save(); view === 'topo' ? q.scale(1, -1) : q.scale(-1, 1); } fn(); a.restore(); b.restore(); }, luz: (fn, f = 1) => { usa = [a, b]; b.globalAlpha = f; fn(); b.globalAlpha = 1; usa = [a]; },
    grade: (x, y, w, h, d, cor) => preso(() => { a.strokeStyle = cor; a.lineWidth = d * 0.22; a.beginPath(); for (let i = x; i < x + w + h; i += d) { a.moveTo(i, y); a.lineTo(i - h, y + h); a.moveTo(i - h, y); a.lineTo(i, y + h); } a.stroke(); }),
    colmeia: (x, y, w, h, d, cor) => preso(() => { a.strokeStyle = cor; a.lineWidth = d * 0.2; const r = d / 1.73; for (let j = 0, v = y; v < y + h + d; v += d * 0.866, j++) for (let u = x + (j % 2) * d / 2; u < x + w + d; u += d) { a.beginPath(); for (let k = 0; k < 7; k++) { const t = (k + 0.5) * Math.PI / 3; a.lineTo(u + r * Math.cos(t), v + r * Math.sin(t)); } a.stroke(); } }),
    txt: (t, x, y, h, cor, o = {}) => { if (view === 'lado') return letras.push([t, x, y, h, cor, o]); a.save(); a.translate(x, y); a.scale(h / 72 * (o.sx || 1), -h / 72); a.font = `${o.it ? 'italic ' : ''}${o.b ? '900' : '700'} 100px Arial`; a.letterSpacing = (o.esp || 0) * 1000 + 'px'; a.textAlign = 'center'; a.textBaseline = 'middle'; a.fillStyle = cor; a.fillText(t, 0, 0); a.restore(); },
    bmw: (x, y, r) => { p.eli(x, y, r, r, '#0c0d10'); p.anel(x, y, r, r * 0.1, '#c9ced3'); for (let i = 0; i < 4; i++) { const o = new Path2D(); o.moveTo(x, y); o.arc(x, y, r * 0.62, i * Math.PI / 2, (i + 1) * Math.PI / 2); o.closePath(); enche(o, i % 2 ? '#2f86d6' : '#ffffff'); } },
    escudo: (x, y, r) => { p.sua([[x + r * 1.2, y - r * 0.8], [x + r * 1.2, y + r * 0.8], [x - r * 0.3, y + r * 0.85], [x - r * 1.3, y], [x - r * 0.3, y - r * 0.85]], '#e8c23a'); p.eli(x, y, r * 0.45, r * 0.4, '#1a1a1a'); },
  };
  e.pinta(p);
  // beira das caixas de roda e do assoalho em preto: esconde o serrilhado da troca de vista
  const cl = lut(e.chao), Z = Array.from({ length: 60 }, (_, i) => e.z0 + i * 0.1), NEG = '#1c1d21'; p.lado(() => { e.eixo.forEach((z, i) => p.eli(z, e.roda, e.arco[i] + 0.016, e.arco[i] + 0.016, NEG)); p.pol([...Z.map(z => [z, cl(z) + 0.028]), [Z.at(-1), 0], [Z[0], 0]], NEG); });
  p.frente(() => p.ret(-1.1, 0, 2.2, e.chao.at(-1)[1] + 0.028, NEG)); p.tras(() => p.ret(-1.1, 0, 2.2, e.chao[0][1] + 0.028, NEG)); const tx = q => { const t = new THREE.CanvasTexture(q); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { mapa: tx(A), brilho: tx(B), letras };
}
export function letreiro(t, h, cor, o = {}, fundo = null) {
  const c = document.createElement('canvas'), q = c.getContext('2d'), f = `${o.it ? 'italic ' : ''}${o.b ? '900' : '700'} 96px Arial`; q.font = f; const w = Math.ceil(q.measureText(t).width) + 24; c.width = w; c.height = 128; if (fundo) { q.fillStyle = fundo; q.fillRect(0, 0, w, 128); } q.font = f; q.fillStyle = cor; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(t, w / 2, 68);
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(h * 1.8 * w / 128, h * 1.8), fundo ? new THREE.MeshBasicMaterial({ map: x, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) : fisico({ map: x, transparent: true, sup: SUP.liso, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); return m;
}

// ---------------------------------------------------------------- rodas: eixo x, face para +x
const torno = (P, n = 36) => new THREE.LatheGeometry(P.map(([r, x]) => new THREE.Vector2(r, x)), n).rotateZ(-Math.PI / 2), duas = P => [torno(P), torno(P.toReversed())], disco = (r, e, n = 28) => new THREE.CylinderGeometry(r, r, e, n).rotateZ(Math.PI / 2);
/** o: { R pneu, L largura, a aro, n raios, par (abertura do raio duplo), w0, w1 larguras, cor, pinca, disco, tipo } */
export function roda({ R, L, a, n = 5, par = 0, w0 = 0.05, w1 = 0.04, cor = 0xc3c9ce, face = 0, pinca = 0x8d9298, disc = 0.8, tipo = 'raio', faixa, fundo = 0x202227, giro = 0, centro = 0x24262b, borda = cor }) {
  const r = new Molde(), h = L / 2, x = h - 0.012 - face, T = [[a - 0.005, -h * 0.85], [a + 0.03, -h], [R - 0.03, -h * 0.98], [R - 0.008, -h * 0.82], [R, -h * 0.55]]; for (const q of [-0.3, 0, 0.3]) T.push([R, h * (q - 0.09)], [R - 0.007, h * (q - 0.05)], [R - 0.007, h * (q + 0.05)], [R, h * (q + 0.09)]);
  T.push([R, h * 0.55], [R - 0.008, h * 0.82], [R - 0.03, h * 0.98], [a + 0.03, h], [a - 0.005, h * 0.85]); r.poe(torno(T, 40), 0x1b1c20); if (faixa) r.poe(torno([[a + 0.07, h * 0.99 + 0.002], [a + 0.035, h + 0.002]]), faixa);
  for (const g of duas([[a - 0.03, -h * 0.8], [a - 0.022, h * 0.5], [a - 0.012, h * 0.86], [a + 0.003, h * 0.92], [a + 0.008, h * 0.86]])) r.poe(g, borda);
  if (tipo === 'raio') {
    r.poe(disco(a - 0.02, 0.01), fundo, [-0.02, 0, 0]).poe(disco(a * disc, 0.022), 0x9aa0a6, [0.005, 0, 0]).poe(disco(a * 0.42, 0.03), 0x3a3d42, [0.012, 0, 0]);
    const lado = (y0, y1, m0, m1, e) => { const g = caixa(e, y1 - y0, 1, 1, 5, 1), v = g.attributes.position; for (let i = 0; i < v.count; i++) { const t = v.getY(i) / (y1 - y0) + 0.5; v.setY(i, y0 + (y1 - y0) * t); v.setZ(i, v.getZ(i) * mix(m0, m1, t) + giro * t * t); v.setX(i, v.getX(i) + x - e / 2 - 0.028 * Math.sin(Math.PI * Math.min(1, (1 - t) * 1.2)) * (1 - t)); } return g; };
    for (let i = 0; i < n; i++) for (const s of par ? [-1, 1] : [0]) { const g = lado(0.045, a - 0.012, w0, w1, 0.034); if (par) g.rotateX(s * par); r.poe(g.rotateX(i / n * Math.PI * 2), cor); }
    r.poe(disco(0.062, 0.05, 20), cor, [x - 0.04, 0, 0]).poe(disco(0.034, 0.012, 18), centro, [x - 0.012, 0, 0]); for (let i = 0; i < 5; i++) r.poe(disco(0.007, 0.012, 6), 0x55595f, [x - 0.014, 0.048 * Math.cos(i * 1.2566), 0.048 * Math.sin(i * 1.2566)]);
  } else if (tipo === 'calota') {                                                                                                // Kombi: roda de aço pintada e calota cromada
    for (const g of duas([[0, x - 0.05], [a * 0.55, x - 0.05], [a * 0.7, x - 0.075], [a * 0.92, x - 0.07], [a - 0.015, x - 0.04]])) r.poe(g, cor); for (let i = 0; i < 10; i++) r.poe(caixa(0.006, 0.018, 0.04), 0x15161a, [x - 0.069, a * 0.8 * Math.cos(i * 0.6283), a * 0.8 * Math.sin(i * 0.6283)], { rx: i * 0.6283 });
    r.poe(torno([[a * 0.56, x - 0.045], [a * 0.5, x - 0.02], [a * 0.3, x + 0.012], [0, x + 0.024]]), CR, undefined, lat);
  } else if (tipo === 'plastica') {                                                                                              // Corsa: calota de plástico prata com janelinhas
    r.poe(torno([[a, x - 0.02], [a * 0.9, x + 0.002], [a * 0.5, x + 0.012], [a * 0.3, x + 0.002], [0, x + 0.006]]), cor); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * Math.PI * 2; r.poe(caixa(0.01, 0.05, 0.034), 0x15161a, [x + 0.002, a * 0.72 * Math.cos(t), a * 0.72 * Math.sin(t)], { rx: t }); } r.poe(disco(0.03, 0.01, 16), 0x8d9298, [x + 0.006, 0, 0]);
  } else {                                                                                                                      // Opala: roda rally, cinco rasgos e sobrearo cromado
    r.poe(torno([[a * 0.97, x - 0.075], [a * 0.8, x - 0.055], [a * 0.42, x - 0.03], [a * 0.36, x - 0.05], [0, x - 0.05]]), cor).poe(torno([[a, x], [a * 0.93, x - 0.004], [a * 0.86, x - 0.05]]), CR, undefined, lat); for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; r.poe(new THREE.CapsuleGeometry(0.026, 0.045, 4, 10).scale(0.3, 1, 1).rotateX(Math.PI / 2), 0x0c0d10, [x - 0.045, a * 0.62 * Math.cos(t), a * 0.62 * Math.sin(t)], { rx: t }); }
    r.poe(torno([[0.05, x - 0.05], [0.045, x - 0.005], [0, x + 0.004]]), CR, undefined, lat);
  }
  if (tipo === 'raio') r.poe(caixa(0.05, 0.075, 0.17), pinca, [0.03, a * disc * 0.62, a * disc * 0.62], { rx: Math.PI / 4 });     // a pinça gira com a roda: peça só decorativa, sob os raios
  return r.em(new THREE.Group());
}
const RODAS = {
  porsche: { a: 0.262, n: 10, par: 0.07, w0: 0.02, w1: 0.018, cor: 0x3a3c40, borda: 0xb9bec3, pinca: 0xe8c23a, disc: 0.88, L: [0.255, 0.315] }, kombi: { a: 0.2, tipo: 'calota', cor: 0xefe9da, L: [0.165, 0.165], faixa: 0xf1efe8 }, m5: { a: 0.245, n: 5, par: 0.17, w0: 0.03, w1: 0.028, cor: 0xaeb4ba, L: [0.255, 0.285] },
  ferrari: { a: 0.272, n: 5, w0: 0.1, w1: 0.06, cor: 0x8f959b, pinca: 0xe8c23a, disc: 0.86, giro: 0.03, centro: 0xe8c23a, L: [0.275, 0.315] }, fiat: { a: 0.208, n: 8, par: 0.12, w0: 0.02, w1: 0.018, cor: 0xc9ced3, L: [0.185, 0.185], centro: 0xa3141a }, gtr: { a: 0.258, n: 7, par: 0.1, w0: 0.024, w1: 0.022, cor: 0x4a4e54, borda: 0x8d9298, pinca: 0xd8a020, disc: 0.86, L: [0.255, 0.285] },
  rs6: { a: 0.285, n: 5, par: 0.2, w0: 0.036, w1: 0.03, cor: 0x1d1f23, borda: 0x9aa0a6, pinca: 0x1f5fc0, disc: 0.86, L: [0.285, 0.285] }, rolls: { a: 0.3, n: 10, w0: 0.03, w1: 0.05, cor: 0xc4c8cd, L: [0.255, 0.295], centro: 0x1b1c20 }, corsa: { a: 0.172, tipo: 'plastica', n: 9, cor: 0xb4b9be, L: [0.15, 0.15] }, opala: { a: 0.186, tipo: 'rally', n: 5, cor: 0x8f959b, faixa: 0xf1efe8, L: [0.2, 0.21] },
};

// ---------------------------------------------------------------- acessórios de cada carro
const EXTRAS = {
  porsche(m, k) { m.poe(k.asa(0.68, 0.3, 0.028, -1.98, 0.94, 0.07), PR, undefined, lat); for (const s of [-1, 1]) k.pe(s * 0.42, -1.94, 0.93, 0.05, 0.13); k.espelho(0.36, 0.955, 0.1, 0.068); k.limpador(0.86, 0.55); },
  kombi(m, k) {
    k.farol(0.52, 0.82, 0.1, 0.35);
    k.parachoque(1, 0.41, 0.42, 0.042, 1.6, 0xf0ede4); k.parachoque(-1, 0.41, 0.3, 0.042, 1.6, 0xf0ede4);
    for (const d of [1, -1]) { const z = k.ponta(d, 0.42, 0.45) + d * 0.075; for (const s of [-1, 1]) m.poe(caixa(0.055, 0.28, 0.05), 0xf0ede4, [s * 0.42, 0.47, z], lat); }
    for (const s of [-1, 1]) { const x = k.pele(1.15, 1.72); m.poe(cano([[s * (x - 0.02), 1.14, 1.72], [s * (x + 0.1), 1.2, 1.74], [s * (x + 0.14), 1.32, 1.72]], 0.009), CR).poe(tubo([[-0.012, 0.09, 0.09, 0.09], [0.004, 0.092, 0.092, 0.092], [0.022, 0.075, 0.075, 0.075], [0.032, 0.03, 0.03, 0.03]], { n: 28 }).rotateX(Math.PI / 2), CR, [s * (x + 0.14), 1.4, 1.72]).poe(new THREE.CylinderGeometry(0.083, 0.083, 0.004, 28).rotateX(Math.PI / 2), 0xb9d3e2, [s * (x + 0.14), 1.4, 1.705]);
      const p = (a, y) => [a, y, k.ponta(1, a, y) + 0.014]; m.poe(cano([p(s * 0.36, 1.3), p(s * 0.32, 1.4), p(s * 0.22, 1.58)], 0.006), PR); }
  },
  m5(m, k) { k.espelho(0.5, 1.05, 0.108, 0.076); k.limpador(0.98, 0.55); m.poe(tubo([[0, 0.03, 0.1, 0.11], [0.03, 0.02, 0.04, 0.09, -0.02], [0.05, 0.005, 0.005, 0.03, -0.06]]), 0xaebccb, [0, k.teto(0, -1.2) - 0.004, -1.2], lat); for (const x of [-0.6, -0.47, 0.47, 0.6]) k.escape(x, 0.285, 0.046); },
  ferrari(m, k) {
    // para-brisa solto com moldura preta e a tela corta-vento entre os dorsos
    const vid = (u, v) => { const y = mix(0.875, 1.245, v), z = mix(0.66, -0.12, v) - 0.24 * (u * mix(0.78, 0.62, v)) ** 2; return [u * mix(0.8, 0.62, v), y - 0.03 * u * u * v, z]; };
    m.poe(grade(21, 9, (i, j) => vid(i / 10 - 1, j / 8), { c: [0, 0.6, -1] }), 0xffffff, undefined, { mat: VIDRO }); const L = n => Array.from({ length: n + 1 }, (_, i) => i / n);
    m.poe(cano([...L(6).map(v => vid(-1, v)), ...L(8).slice(1, -1).map(u => vid(u * 2 - 1, 1)), ...L(6).reverse().map(v => vid(1, v))], 0.02, 10), PR).poe(cano(L(8).map(u => vid(u * 2 - 1, 0)), 0.014, 6), PR);
    k.espelho(0.12, 1.0, 0.105, 0.07, 0xc5121a, 0.84); k.limpador(0.7, 0.5); for (const x of [-0.78, -0.63, 0.63, 0.78]) k.escape(x, 0.34, 0.047); m.poe(rnd(0.42, 0.17, 0.01, 0.03), 0x2a2c31, [0, 1.07, -0.9], { sup: SUP.brilho });
  },
  fiat(m, k) { k.espelho(0.58, 1.09, 0.1, 0.082); k.limpador(1.09, 0.5); const y = k.teto(0, -0.78); m.poe(cano([[0, y, -0.78], [0, y + 0.1, -0.84], [0, y + 0.2, -0.91]], 0.004), PR).poe(bola(0.014), PR, [0, y, -0.78]); k.escape(0.42, 0.235, 0.028); k.farol(0.53, 0.745, 0.1); k.farol(0.52, 0.56, 0.052, 0.8); },
  gtr(m, k) { m.poe(k.asa(0.82, 0.29, 0.03, -2.08, 1.135, 0.05), 0x1c3fa8, undefined, lat); for (const s of [-1, 1]) k.pe(s * 0.6, -2.04, 1.13, 0.035, 0.17, 0x1c3fa8); k.espelho(0.4, 1.045, 0.11, 0.075); k.limpador(0.94, 0.52); for (const x of [-0.75, -0.59, 0.59, 0.75]) k.escape(x, 0.32, 0.058); },
  rs6(m, k) {
    k.espelho(0.55, 1.07, 0.112, 0.078, PR); k.limpador(1.08, 0.56); const y = k.teto(0, -1.45); m.poe(tubo([[0, 0.028, 0.08, 0.1], [0.03, 0.02, 0.03, 0.08, -0.02], [0.05, 0.005, 0.005, 0.03, -0.06]]), 0x7d8285, [0, y - 0.004, -1.45], lat); m.poe(k.asa(0.56, 0.26, 0.03, -1.9, 1.385, 0.1), 0x7d8285, undefined, lat);
    for (const s of [-1, 1]) { m.poe(cano(Array.from({ length: 11 }, (_, i) => { const z = 0.1 - i * 0.18, x = 0.585 - 0.03 * (i / 10) ** 2; return [s * x, k.teto(x, z) + (i % 10 ? 0.028 : -0.004), z]; }), 0.012, 10), PR); const z = k.ponta(-1, 0.64, 0.33); m.poe(tubo([[-0.05, 0.1, 0.045, 0.045], [0, 0.118, 0.058, 0.058], [0.05, 0.1, 0.045, 0.045]], { n: 28 }).rotateX(Math.PI / 2), 0x9aa0a6, [s * 0.64, 0.33, z + 0.025]).poe(tubo([[-0.04, 0.09, 0.036, 0.036], [0.055, 0.1, 0.044, 0.044]], { n: 28 }).rotateX(-Math.PI / 2), 0x050505, [s * 0.64, 0.33, z + 0.024]); }
  },
  rolls(m, k) {
    const z = 2.42, y = k.teto(0, z) - 0.004; m.poe(tubo([[0, 0.022, 0.03, 0.03], [0.012, 0.012, 0.014, 0.014], [0.045, 0.014, 0.018, 0.013], [0.075, 0.008, 0.012, 0.006, 0.012], [0.09, 0.009, 0.009, 0.009, 0.018]]), CR, [0, y, z], lat); for (const s of [-1, 1]) m.poe(caixa(0.007, 0.04, 0.055), CR, [s * 0.015, y + 0.06, z - 0.03], { ...lat, rx: -0.6, rz: s * 0.35 });   // Espírito do Êxtase
    k.espelho(0.27, 1.215, 0.118, 0.085); k.limpador(0.96, 0.58);
  },
  corsa(m, k) { k.espelho(0.55, 0.985, 0.092, 0.062, PR); k.limpador(0.97, 0.5); const y = k.teto(0, 0.1); m.poe(cano([[0, y, 0.1], [0, y + 0.14, -0.02], [0, y + 0.3, -0.17]], 0.0035), PR).poe(bola(0.013), PR, [0, y, 0.1]); k.escape(0.38, 0.24, 0.022); },
  opala(m, k) {
    for (const d of [1, -1]) { k.parachoque(d, 0.485, 0.2, 0.036, 1.7, CR); for (const s of [-1, 1]) m.poe(caixa(0.045, 0.15, 0.04), 0x24262b, [s * 0.36, 0.485, k.ponta(d, 0.36, 0.485) + d * 0.078]); }
    k.espelho(0.32, 1.0, 0.075, 0.048, CR); k.limpador(0.76, 0.5); for (const s of [-1, 1]) k.escape(s * 0.5, 0.29, 0.03); k.farol(0.6, 0.69, 0.088, 0.2);
  },
};

/** Junta a forma (do worker) num carro completo. */
export function montaCarro(id, o) {
  const e = medida(CARROS[id]), g = new THREE.Group(), { mapa, brilho, letras } = pintor(e), m = new Molde(), F = carroceria(e), yc = e.cab?.y ?? 0.86;
  const geo = idx => { const q = new THREE.BufferGeometry(); q.setAttribute('position', P); q.setAttribute('normal', N); q.setIndex(new THREE.BufferAttribute(idx, 1)); return q; }, P = new THREE.BufferAttribute(o.pos, 3), N = new THREE.BufferAttribute(o.nor, 3), casca = geo(o.idx), malha = (q, mat) => { const s = new THREE.Mesh(q, mat); g.add(s); return s; };
  // vão dos vidros por pixel: além da vista do triângulo, vale o recorte da lateral projetado de lado (por triângulo a borda do teto saía serrilhada)
  const glsl = vistaGL(e), uz = { value: e.z0 }, uy = { value: yc - 0.02 }, vaos = s => { s.uniforms.vZ0 = uz; s.uniforms.vYc = uy; s.vertexShader = 'varying vec3 vPo;\n' + s.vertexShader.replace('#include <uv_vertex>', 'vPo = position;').replace('#include <uv_pars_vertex>', ''); s.fragmentShader = s.fragmentShader.replace('#include <uv_pars_fragment>', '').replace('void main() {', `uniform float vZ0, vYc; varying vec3 vPo; ${glsl}\nbool vao() { return textureGrad(map, vUvP, vDx, vDy).a < 0.5 || abs(vNl.x) > 0.2 && vPo.y > vYc && textureGrad(map, vec2((vPo.z - vZ0) / 5.6, 1.0 - (2.02 - vPo.y) / 5.6), vec2(dFdx(vPo.z), dFdx(vPo.y)) / 5.6, vec2(dFdy(vPo.z), dFdy(vPo.y)) / 5.6).a < 0.5; }\nvoid main() { vista(vPo, normalize(vNl), dFdx(vPo), dFdy(vPo));`); };
  const cor = { value: new THREE.Color(e.cor) }, METAL = { m5: 0.6, gtr: 0.5, rs6: 0.55, rolls: 0.5, corsa: 0.45 }[id] ?? 0;
  // pintura, cromado, preto brilhante e lentes saem da cor desenhada; as linhas finas viram fresta de verdade no relevo
  const lata = malha(casca, fisico({ nome: id, map: mapa, alphaTest: 0.5, emissiveMap: brilho, emissive: 0xffffff, verniz: 1, sup: SUP.tinta, extra: s => { vaos(s); s.uniforms.cLata = cor;
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform vec3 cLata; float vinco(vec2 p) { return smoothstep(0.004, 0.09, dot(textureGrad(map, p, vDx, vDy).rgb, vec3(0.3, 0.6, 0.1))); }\nvoid main() {`)
      .replace('#include <map_fragment>', `if (vao()) discard; diffuseColor.rgb = textureGrad(map, vUvP, vDx, vDy).rgb; if (vNegro) diffuseColor.rgb = vec3(0.0115, 0.0125, 0.0155); ${e.oco ? `if (${e.oco}) diffuseColor.rgb = vec3(0.024, 0.022, 0.02);` : ''}
float lz = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)), mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), sz = (mx - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))) / max(mx, 1e-3), eTinta = 1.0 - smoothstep(0.03, 0.12, distance(diffuseColor.rgb, cLata)), eCromo = (1.0 - eTinta) * step(0.22, lz) * step(lz, 0.83) * step(sz, 0.2) * step(diffuseColor.r, diffuseColor.b + 0.01), ePreto = (1.0 - eTinta) * (1.0 - smoothstep(0.02, 0.05, lz));`)
      .replace('#include <normal_fragment_maps>', `{ float h0 = vinco(vUvP); vec2 dH = vNegro ? vec2(0.0) : clamp(vec2(vinco(vUvP + vDx), vinco(vUvP + vDy)) - h0, -0.6, 0.6) * 0.0022; vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), R1 = cross(sY, normal), R2 = cross(normal, sX); float det = dot(sX, R1); if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - sign(det) * (dH.x * R1 + dH.y * R2)); }`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= vNegro ${e.oco ? `|| (${e.oco}) ` : ''}? vec3(0.0) : textureGrad(emissiveMap, vUvP, vDx, vDy).rgb;`).replace('#include <lights_physical_fragment>', `roughnessFactor = mix(mix(mix(0.42, 0.34, eTinta), 0.18, eCromo), 0.5, ePreto); metalnessFactor = max(eCromo, eTinta * ${METAL.toFixed(2)});\n#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - 0.65 * ePreto; ${e.oco ? `if (${e.oco}) { material.clearcoat = 0.0; material.roughness = 0.95; material.specularF90 = 0.1; }` : ''}`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, vec3(dot(reflectedLight.indirectSpecular, vec3(0.333))), 0.7 * eCromo);'); } })); lata.receiveShadow = true;
  // forro por dentro (duas cores, divididas na linha da cintura): a mesma casca, com os vãos dos vidros abertos
  if (e.cab) { const [k1, k2, sup] = forro(id), c1 = new THREE.Color(k1), c2 = new THREE.Color(k2); malha(casca, fisico({ nome: id, map: mapa, side: THREE.BackSide, dentro: 1, sup, extra: s => { Object.assign(s.uniforms, { fA: { value: c1 }, fB: { value: c2 }, fY: { value: yc + 0.045 } }); vaos(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed -= normalize(normal) * 0.024;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec3 fA, fB; uniform float fY;\nvoid main() {').replace('#include <map_fragment>', 'if (vao()) discard; diffuseColor = vec4(vPl.y > fY ? fA : fB, 1.0);'); } }));
    const q = malha(geo(o.vid), fisico({ nome: id, map: mapa, color: 0x0b1013, opacity: 0.3, vidro: 1, sup: [0.015, 0, 0], extra: s => { vaos(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'if (!vao()) discard;'); } })); q.renderOrder = 3; }
  const so = malha(geo(o.idx), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide })); so.castShadow = true; so.scale.set(0.97, 0.985, 0.985); so.position.y = 0.01;
  so.onBeforeShadow = () => so.geometry.setDrawRange(0, Infinity); so.onBeforeRender = () => so.geometry.setDrawRange(0, 0);                    // só existe no mapa de sombra
  // ponto da lataria no lado +x, na altura y e posição z
  const pele = (y, z) => { let a = 0.2, b = e.W + 0.1; for (let i = 0; i < 22; i++) { const c = (a + b) / 2; F(c, y, z) < 0 ? a = c : b = c; } return a; };
  for (const [t, z, y, h, cor, op] of letras) for (const s of [-1, 1]) { const l = letreiro(t, h, cor, op), x = pele(y, z), dy = Math.atan2(pele(y + 0.04, z) - pele(y - 0.04, z), 0.08), dz = Math.atan2(pele(y, z + 0.08) - pele(y, z - 0.08), 0.16); l.position.set(s * (x + 0.006), y, z); l.rotation.order = 'YXZ'; l.rotation.set(dy, s * (Math.PI / 2 - dz), 0); g.add(l); }
  const toca = (o, d, max = 3) => { for (let t = 0, i = 0; t < max && i < 900; i++) { const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], f = F(...p); if (f < 5e-4) return p; t += Math.max(f * 0.7, 5e-4); } return null; };
  const k = {
    pele, asa: (w, prof, h, z, y, queda) => grade(24, 25, (i, j) => { const a = i / 24 * Math.PI * 2, x = (j / 12 - 1), q = x * x; const c = Math.cos(a), s = Math.sin(a); return [x * w, y - queda * 0.5 * q + s * h * 0.5 * (1 - 0.4 * q ** 4), z + 0.05 * q + c * prof * 0.5 * (1 - 0.35 * q ** 4)]; }, { fecha: true, c: [0, y, z] }),
    // tudo o que encosta na lataria pergunta à própria forma onde ela está
    teto: (x, z) => toca([x, e.H + 0.1, z], [0, -1, 0])[1], ponta: (d, x, y) => toca([x, y, d > 0 ? 3.2 : -3.4], [0, 0, -d])[2],
    pe: (x, z, y, w, d, cor = PR) => { const b = k.teto(Math.abs(x), z) - 0.02; m.poe(caixa(w, y - b, d), cor, [x, (y + b) / 2, z], lat); },
    parachoque: (d, y, volta, r, ky, cor) => { const P = [], zc = k.ponta(d, 0, y), f = r * 0.9; for (let i = -6; i <= 6; i++) { const x = i / 6 * (e.W - 0.12); P.push([x, 0, k.ponta(d, x, y) + d * f]); } for (const s of [-1, 1]) { const q = [volta, volta * 0.5].map(v => { const z = zc - d * v; return [s * (pele(y, z) + f), 0, z]; }); s < 0 ? P.unshift(...q) : P.push(...q.reverse()); } m.poe(cano(P, r, 14).scale(1, ky, 1).translate(0, y, 0), cor, undefined, lat); },
    espelho: (z, y, w, h, cor = parseInt(e.cor.slice(1), 16), x0) => { const b = x0 ?? pele(y - h - 0.02, z), x = b + w + 0.035; for (const s of [-1, 1]) m.poe(tubo([[0, 0.012, 0.02, 0.03], [w * 0.5, 0.01, 0.018, 0.026], [w * 1.1, 0.012, 0.02, 0.03]], { n: 14 }).rotateZ(-s * (Math.PI / 2 - 0.45)), PR, [s * (b - 0.025), y - h - 0.02, z + 0.01])
      .poe(tubo([[-h * 0.95, w * 0.7, 0.028, 0.04], [-h * 0.68, w * 0.95, 0.05, 0.044], [h * 0.35, w * 0.98, 0.056, 0.044], [h * 0.78, w * 0.8, 0.036, 0.04], [h * 0.95, w * 0.4, 0.012, 0.03]], { q: 0.6, n: 28 }), cor, [s * x, y, z], lat).poe(placa(w * 1.76, h * 1.52, 0.006, h * 0.5), 0x0c0d10, [s * x, y - 0.002, z - 0.043]).poe(placa(w * 1.66, h * 1.4, 0.006, h * 0.46), 0xb9d3e2, [s * x, y - 0.002, z - 0.0455]); },
    // farol redondo de verdade: aro cromado, refletor, lâmpada e lente abaulada, virado como a lata naquele ponto
    farol: (x, y, r, incl = 0.5) => { const z = k.ponta(1, x, y), h = 0.03, n = [F(x + h, y, z) - F(x - h, y, z), F(x, y + h, z) - F(x, y - h, z), F(x, y, z + h) - F(x, y, z - h)], l = Math.hypot(...n), [nx, ny, nz] = [n[0] / l * incl, n[1] / l * incl, mix(1, n[2] / l, incl)], L = emissivo(0xfff6dc, 2.2);
      for (const s of [-1, 1]) { const p = [s * x, y, z + 0.004], o = { rx: Math.atan2(-ny, nz), ry: s * Math.asin(nx / Math.hypot(nx, ny, nz)) }; m.poe(new THREE.TorusGeometry(r, r * 0.1, 12, 40), CR, p, { ...o, sup: SUP.cromo }).poe(new THREE.CylinderGeometry(r, r * 1.03, 0.06, 36, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.03), CR, p, { ...o, sup: SUP.cromo }).poe(new THREE.LatheGeometry([[0, -0.012], [0.35, -0.01], [0.7, -0.004], [1, 0.004]].map(([a, b]) => new THREE.Vector2(a * r, b)), 36).rotateX(Math.PI / 2), 0xdfe5e9, p, { ...o, sup: [0.22, 0.9, 0] }).poe(new THREE.CircleGeometry(r * 0.3, 24).translate(0, 0, 0.001), 0xffffff, p, { ...o, mat: L }).poe(new THREE.SphereGeometry(r * 1.6, 32, 12, 0, 7, 0, Math.asin(0.6)).rotateX(Math.PI / 2).translate(0, 0, -r * 1.28 + 0.004), 0xffffff, p, { ...o, mat: VIDRO }); } },
    limpador: (z, l) => { for (const x of [-0.06, 0.52]) m.poe(cano([0, 0.35, 0.7, 1].map(t => { const X = x - l * t, Z = z - 0.18 * X * X - 0.03 * Math.sin(t * 3); return [X, k.teto(Math.abs(X), Z) + 0.012, Z]; }), 0.0065), PR); },
    escape: (x, y, r) => { const q = toca([x, y, -3.4], [0, 0, 1])?.[2] ?? Math.max(...e.rabo.filter(p => p[0] < 0.45).map(p => p[1])) + 0.02, z = q + 0.055; m.poe(new THREE.CylinderGeometry(r, r, 0.16, 24, 1, true).rotateX(Math.PI / 2), 0xb9bec3, [x, y, z]).poe(new THREE.TorusGeometry(r * 0.93, r * 0.08, 8, 28), 0xc9ced3, [x, y, z - 0.08]).poe(new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.13, 24).rotateX(Math.PI / 2), 0x050505, [x, y, z]); },
  };
  EXTRAS[id](m, k);
  const cab = cabine(id, e, m, k, g); m.em(g);
  const rd = RODAS[id], wheels = []; for (const [i, z] of e.eixo.entries()) { const mod = roda({ R: e.roda, ...rd, L: rd.L[i] }); for (const s of [-1, 1]) { const w = new THREE.Group(), q = s < 0 && !i && false ? mod : mod.clone(); if (s < 0) q.rotation.y = Math.PI; w.add(q); w.rotation.order = 'YXZ'; w.position.set(s * e.bitola[i], e.roda, z); g.add(w); wheels.push(w); } }
  const z1 = lut(e.nariz)(0.45), z0 = lut(e.rabo)(0.5), sombra = contato(e.eixo, e.bitola[0], e.W - 0.03, (z1 - z0) / 2 - 0.05, (z0 + z1) / 2, 0.12); g.add(sombra);
  g.userData = { sombra, wheels, ...cab, nome: e.nome, motor: e.motor, raio: e.roda, meio: [(z1 + z0) / 2 + (z1 - z0) / 4, (z1 + z0) / 2 - (z1 - z0) / 4], entre: e.eixo[0] * 2, larg: e.W };
  return g;
}
/** Esculpe num worker e devolve uma promessa com o carro montado. */
let W = null; const espera = new Map();
export function criaCarro(id) {
  if (!W) { W = new Worker(new URL('./forma.js', import.meta.url), { type: 'module' }); W.onmessage = ({ data }) => { espera.get(data.nome)?.(data); espera.delete(data.nome); }; }
  return new Promise(r => { espera.set(id, r); W.postMessage(id); }).then(o => montaCarro(id, o));
}
