// Personagem e carro: proporções e superfícies realistas (seções interpoladas), com materiais físicos (fisico.js).
// Eixos: y para cima, frente = +z, esquerda de quem olha para a frente = +x.
import * as THREE from './three.js';
import { vidroEspelho } from './retrovisor.js';
import { emissivo } from './fx.js';
import { fisico, SUP, palpite, bloco, placa } from './fisico.js';
export { SUP };

// ---------------------------------------------------------------- materiais: cor e superfície vêm do vértice, então cada parte móvel é uma malha só
export const FOSCO = fisico({ vertexColors: true }), PINTURA = fisico({ vertexColors: true, verniz: 1 }), DENTRO = fisico({ vertexColors: true, dentro: 1 }), VIDRO = fisico({ color: 0x0b1013, opacity: 0.3, vidro: 1, sup: SUP.espelho.with(1, 0) });

// ---------------------------------------------------------------- geometria
export const mix = (a, b, t) => a + (b - a) * t, lim = (v, a, b) => Math.min(b, Math.max(a, v)), suave = (a, b, v) => { const t = lim((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Curva suave por pontos [t, a, b, ...]: devolve t => [a, b, ...] */
export const curva = P => { const D = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; return p.map((_, j) => (b[j] - a[j]) / (b[0] - a[0])); });
  return t => { let i = 0; while (i < P.length - 2 && t > P[i + 1][0]) i++; const a = P[i], b = P[i + 1], h = b[0] - a[0], u = lim((t - a[0]) / h, 0, 1), v = u * u, w = v * u;
    return a.slice(1).map((_, j) => (2 * w - 3 * v + 1) * a[j + 1] + (w - 2 * v + u) * h * D[i][j + 1] + (3 * v - 2 * w) * b[j + 1] + (w - v) * h * D[i + 1][j + 1]); }; };
/** Superfície f(i, j) de nu × nv pontos, com as faces viradas para longe de `c`. */
export function grade(nu, nv, f, { fecha = false, c = [0, 0, 0] } = {}) {
  const p = [], I = [], mu = fecha ? nu : nu - 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) p.push(...f(i, j));
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < mu; i++) { const a = j * nu + i, b = j * nu + (i + 1) % nu; I.push(a, b, a + nu, b, b + nu, a + nu); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(I); g.computeVertexNormals();
  const n = g.attributes.normal.array; let s = 0; for (let i = 0; i < p.length; i++) s += n[i] * (p[i] - c[i % 3]);
  if (s < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I); g.computeVertexNormals(); }
  return g;
}
/** Volume de seções horizontais [y, raio x, raio à frente, raio atrás, centro z, centro x]; `q` < 1 deixa a seção mais quadrada. */
export function tubo(S, { n = 16, passos = 2, q = 1, dobra = 0 } = {}) {
  S = S.map(s => [...s, ...[0, 0, 0, 0, 0, 0].slice(s.length)]); const f = curva(S), Y = [];
  for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < passos; k++) Y.push(mix(S[i][0], S[i + 1][0], k / passos)); Y.push(S.at(-1)[0]);
  const pw = v => Math.sign(v) * Math.abs(v) ** q, m = Y.length;
  return grade(n, m + 2, (i, j) => { const y = Y[lim(j - 1, 0, m - 1)], [rx, rf, rb, cz, cx] = f(y), a = i / n * Math.PI * 2, k = j === 0 || j === m + 1 ? 0 : 1 + dobra * Math.sin(a * 3 + y * 55) * Math.sin(a * 2 - y * 38);
    return [cx + pw(Math.cos(a)) * rx * k, y, cz + pw(Math.sin(a)) * (Math.sin(a) > 0 ? rf : rb) * k]; }, { fecha: true, c: [0, (Y[0] + Y.at(-1)) / 2, S[S.length >> 1][4]] });
}
export const bola = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 12, 8).scale(sx, sy, sz), caixa = bloco;
export const cano = (P, r, n = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(...p))), P.length * 3, r, n);

/** Junta peças coloridas numa malha por material; `cor` pode ser uma função (cor, x, y, z) por vértice. */
export class Molde {
  constructor() { this.L = new Map(); }
  poe(geo, cor, [x, y, z] = [0, 0, 0], { mat = FOSCO, sup, ajusta, rx = 0, ry = 0, rz = 0 } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
    if (ajusta) { const v = g.attributes.position; for (let i = 0; i < v.count; i++) v.setX(i, ajusta(v.getX(i), v.getY(i), v.getZ(i))); }
    const c = new THREE.Color(), n = g.attributes.position.count, a = new Float32Array(n * 3), v = g.attributes.position; if (typeof cor !== 'function') c.set(cor); for (let i = 0; i < n; i++) { if (typeof cor === 'function') cor(c, v.getX(i), v.getY(i), v.getZ(i)); c.toArray(a, i * 3); }
    if (cor === 0xb9d3e2 || cor === 0xa9c3d2) { (this.espelhos ??= []).push(g); return this; }                                  // vidro de retrovisor: malha à parte (retrovisor.js)
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); sup ||= palpite(cor, mat.clearcoat); const b = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) b[i] = sup[i % 3]; g.setAttribute('sup', new THREE.BufferAttribute(b, 3)); (this.L.get(mat) || this.L.set(mat, []).get(mat)).push(g); return this;
  }
  em(g) { for (const [m, L] of this.L) { const o = new THREE.Mesh(THREE.mergeGeometries(L), m); o.castShadow = !m.transparent; o.receiveShadow = m === FOSCO || m === PINTURA; g.add(o); } for (const q of this.espelhos || []) g.add(vidroEspelho(q)); return g; }
}

// ---------------------------------------------------------------- personagem (1,78 m)
export const COXA = 0.43, CANELA = 0.4, QUADRIL = 0.92;
export function makePerson() {
  const PELE = 0xb98768, PELE2 = 0x9c6a50, CAMISA = 0x2b7fc4, CAMISA2 = 0x2269a6, CALCA = 0x2f3a55, CABELO = 0x2b1a12, TENIS = 0xeeebe4, SOLA = 0xc93a2b, MOCHILA = 0xd9602b, COURO = 0x3a2c26;
  const g = new THREE.Group(), no = (pai, x, y, z) => { const o = new THREE.Group(); o.position.set(x, y, z); pai.add(o); return o; }, PANO = { [PELE]: SUP.pele, [PELE2]: SUP.pele, [CAMISA]: SUP.tecido, [CAMISA2]: SUP.tecido, [CALCA]: SUP.jeans, [CABELO]: SUP.cabelo, [TENIS]: SUP.couro, [SOLA]: SUP.borracha, [MOCHILA]: SUP.tecido, [COURO]: SUP.couro, [0xc4511f]: SUP.tecido, [0xa8431a]: SUP.tecido },
    M = () => { const m = new Molde(), poe = m.poe; m.poe = (g, cor, p, o = {}) => poe.call(m, g, cor, p, { sup: PANO[cor], ...o }); return m; };
  const corpo = no(g, 0, QUADRIL, 0), Q = y => y - QUADRIL, tronco = no(corpo, 0, 0.06, 0), T = y => y - QUADRIL - 0.06;
  // quadril e tronco
  M().poe(tubo([[Q(0.8), 0.07, 0.08, 0.085], [Q(0.85), 0.145, 0.105, 0.115], [Q(0.9), 0.156, 0.108, 0.124, -0.004], [Q(0.94), 0.142, 0.098, 0.112, -0.004], [Q(1.0), 0.12, 0.085, 0.092]]), CALCA).em(corpo);
  const m = M().poe(tubo([[T(0.918), 0.174, 0.126, 0.138, -0.003], [T(0.945), 0.174, 0.125, 0.136, -0.003], [T(1.03), 0.154, 0.114, 0.108], [T(1.13), 0.157, 0.114, 0.106], [T(1.25), 0.176, 0.124, 0.118], [T(1.34), 0.186, 0.12, 0.126, -0.004], [T(1.41), 0.176, 0.094, 0.112, -0.008], [T(1.455), 0.118, 0.07, 0.086, -0.012], [T(1.475), 0.075, 0.062, 0.068, -0.01]], { n: 24, passos: 3, dobra: 0.012 }), CAMISA);
  m.poe(new THREE.TorusGeometry(0.066, 0.009, 8, 24).rotateX(Math.PI / 2 + 0.22), CAMISA2, [0, T(1.478), -0.004]);
  const pescoco = no(tronco, 0, 0, 0); M().poe(tubo([[T(1.42), 0.058, 0.055, 0.06, -0.012], [T(1.49), 0.052, 0.05, 0.056, -0.004], [T(1.56), 0.054, 0.05, 0.058, 0.004]]), PELE).em(pescoco);
  m.em(tronco);
  // mochila com bolso, zíper, alça de mão e tiras sobre os ombros
  const mochila = no(tronco, 0, 0, 0), b = M();
  b.poe(tubo([[T(0.99), 0.12, 0.05, 0.07, -0.18], [T(1.02), 0.145, 0.06, 0.09, -0.18], [T(1.18), 0.15, 0.062, 0.098, -0.18], [T(1.33), 0.138, 0.06, 0.085, -0.178], [T(1.41), 0.1, 0.05, 0.06, -0.17], [T(1.435), 0.05, 0.03, 0.035, -0.165]], { q: 0.62, n: 24 }), MOCHILA);
  b.poe(tubo([[T(1.03), 0.1, 0.02, 0.035, -0.265], [T(1.05), 0.112, 0.03, 0.045, -0.265], [T(1.15), 0.112, 0.03, 0.043, -0.265], [T(1.19), 0.1, 0.02, 0.028, -0.262]], { q: 0.6 }), 0xc4511f);
  b.poe(cano([[-0.095, T(1.175), -0.298], [0, T(1.185), -0.308], [0.095, T(1.175), -0.298]], 0.004), 0x2a2a30).poe(caixa(0.012, 0.035, 0.008), 0xe9b23c, [0.08, T(1.158), -0.304]);
  b.poe(cano([[-0.13, T(1.2), -0.235], [-0.115, T(1.34), -0.243], [0, T(1.39), -0.238], [0.115, T(1.34), -0.243], [0.13, T(1.2), -0.235]], 0.0045), 0x2a2a30);
  b.poe(cano([[-0.03, T(1.42), -0.19], [0, T(1.465), -0.185], [0.03, T(1.42), -0.19]], 0.008), 0x2a2a30);
  for (const s of [-1, 1]) b.poe(cano([[s * 0.075, T(1.4), -0.13], [s * 0.098, T(1.468), -0.05], [s * 0.112, T(1.445), 0.045], [s * 0.118, T(1.36), 0.112], [s * 0.13, T(1.24), 0.108], [s * 0.158, T(1.12), 0.04], [s * 0.15, T(1.05), -0.09]], 0.016, 8), 0xa8431a);
  b.em(mochila);
  // cabeça: rosto por seções; o cabelo é a mesma superfície, afastada, da linha do cabelo para cima
  const cabeca = no(tronco, 0, T(1.53), 0); cabeca.scale.setScalar(1.1);
  const R = [[-0.036, 0.022, 0.03, 0.02, 0.05], [-0.026, 0.044, 0.046, 0.05, 0.036], [0, 0.063, 0.074, 0.075, 0.017], [0.036, 0.074, 0.084, 0.088, 0.009], [0.075, 0.079, 0.088, 0.098, 0.004], [0.115, 0.08, 0.089, 0.103, 0.001], [0.155, 0.077, 0.084, 0.101, 0], [0.19, 0.062, 0.067, 0.083, -0.003], [0.212, 0.036, 0.04, 0.05, -0.006], [0.219, 0.01, 0.012, 0.014, -0.006]], rosto = curva(R), h = M();
  // rosto esculpido: órbitas, sobrancelhas, maçãs, nariz, boca e queixo como relevo sobre as seções
  const S0 = v => Math.exp(-v * v), relevo = (x, y) => { const q = Math.abs(x); return -0.0085 * S0((q - 0.032) / 0.015) * S0((y - 0.1) / 0.0115) + 0.0042 * S0((q - 0.028) / 0.022) * S0((y - 0.1215) / 0.008) + 0.0035 * S0((q - 0.05) / 0.017) * S0((y - 0.073) / 0.014) - 0.0035 * S0((q - 0.046) / 0.014) * S0((y - 0.034) / 0.017)
    + 0.0045 * S0(x / 0.027) * S0((y - 0.03) / 0.015) + 0.0028 * S0(x / 0.02) * (S0((y - 0.0345) / 0.0035) + 1.2 * S0((y - 0.0235) / 0.004)) - 0.0035 * S0(x / 0.024) * S0((y - 0.0293) / 0.0013) - 0.0042 * S0(x / 0.018) * S0((y - 0.0125) / 0.006) + 0.0055 * S0(x / 0.017) * S0((y + 0.007) / 0.011) - 0.0012 * S0(x / 0.004) * S0((y - 0.045) / 0.006)
    + (0.0215 * S0(x / mix(0.0115, 0.0075, suave(0.056, 0.1, y))) * suave(0.0505, 0.061, y) * (1 - suave(0.058, 0.122, y) * 0.9)) + 0.0065 * S0((q - 0.0125) / 0.0055) * S0((y - 0.0565) / 0.0062); };
  const tom = new THREE.Color(PELE), labio = new THREE.Color(0x9a5a4c), barba = new THREE.Color(0x7d6153), rubor = new THREE.Color(0xb87058), funda = new THREE.Color(PELE2);
  h.poe(grade(112, 86, (i, j) => { const j1 = lim(j - 1, 0, 83), k = j === 0 || j === 85 ? 0 : 1, a = i / 112 * Math.PI * 2, y = mix(R[0][0], R.at(-1)[0], j1 / 83), [rx, rf, rb, cz] = rosto(y), s = Math.sin(a), x = Math.cos(a) * rx * k, e = s > 0 ? relevo(x, y) * suave(0.05, 0.5, s) : 0; return [x, y, cz + s * ((s > 0 ? rf : rb) + e) * k]; }, { fecha: true, c: [0, 0.09, 0] }), (c, x, y, z) => {
    const q = Math.abs(x); c.copy(tom); if (z < 0.02) return; c.lerp(rubor, 0.45 * S0((q - 0.045) / 0.018) * S0((y - 0.062) / 0.016) + 0.3 * S0(x / 0.012) * S0((y - 0.062) / 0.01)); c.lerp(barba, 0.42 * suave(0.05, 0.028, y) * (1 - 0.8 * S0(x / 0.022) * S0((y - 0.029) / 0.009))); c.lerp(funda, 0.7 * S0((q - 0.032) / 0.017) * S0((y - 0.1) / 0.012));
    c.lerp(labio, 0.85 * suave(0.026, 0.021, q) * suave(0.0085 * (1 - (q / 0.027) ** 2) + 0.0012, 0.0075 * (1 - (q / 0.027) ** 2) - 0.0015, Math.abs(y - 0.029))); c.multiplyScalar(1 - 0.75 * S0((q - 0.0085) / 0.0036) * S0((y - 0.0512) / 0.0026) - 0.5 * S0((y - 0.0293) / 0.0011) * suave(0.027, 0.022, q)); }, undefined, { sup: SUP.pele });
  const NA = 44, NV = 11, linha = a => { const s = Math.sin(a), c = Math.abs(Math.cos(a)); return s > 0.55 ? 0.142 - 0.014 * Math.sin(Math.cos(a) * 5) : s > -0.05 ? mix(0.05, 0.135, suave(0.12, 0.55, s)) : mix(0.05, 0.004, suave(0.05, 0.6, -s)) + 0.012 * suave(0.7, 1, c); };
  h.poe(grade(NA, NV + 2, (i, j) => { const a = i / NA * Math.PI * 2, y0 = linha(a), t = Math.min(1, j / NV), y = mix(y0, 0.2185, 1 - (1 - t) ** 1.7), [rx, rf, rb, cz] = rosto(y), s = Math.sin(a), frente = suave(0.2, 0.9, s); if (j > NV) return [0, 0.243, -0.006];
    const e = (0.009 + 0.011 * suave(0, 0.3, t) + 0.016 * frente * suave(0.05, 0.4, t)) * (1 + 0.16 * Math.sin(a * 13 + y * 60)); return [Math.cos(a) * (rx + e), y + e * suave(0.3, 1, t) * (1.1 + 0.25 * Math.sin(a * 5)), cz + s * ((s > 0 ? rf : rb) + e)]; }, { fecha: true, c: [0, 0.1, 0] }), CABELO);
  for (const s of [-1, 1]) {
    // olho úmido na órbita, pálpebras, cílios e sobrancelha de fios
    const ex = s * 0.0315, ey = 0.0995, ez = 0.0745, o = [ex, ey, ez], palp = (t0, t1, rx) => new THREE.SphereGeometry(0.01345, 24, 8, 0, Math.PI * 2, t0, t1).scale(1.12, 0.98, 1).rotateX(rx);
    h.poe(new THREE.SphereGeometry(0.0125, 24, 16), (c, x, y, z) => { const d = Math.hypot(x - ex, y - ey); c.set(z < ez ? 0xe4ddd6 : d < 0.0024 ? 0x060505 : d < 0.0053 ? 0x4a2c18 : d < 0.006 ? 0x24140c : 0xe4ddd6); }, o, { sup: SUP.brilho }).poe(palp(0, 1.27, 0.2), PELE2, o).poe(palp(0, 1.12, Math.PI - 0.12), PELE2, o);
    h.poe(cano([[ex - 0.0125, ey + 0.0008, ez + 0.006], [ex - 0.006, ey + 0.0052, ez + 0.0126], [ex + 0.002, ey + 0.0058, ez + 0.013], [ex + 0.0125, ey + 0.001, ez + 0.0065]], 0.0008, 5), 0x140d0a, undefined, { sup: SUP.cabelo });
    for (let i = 0; i < 26; i++) { const u = i / 25, q = 0.0125 + 0.041 * u, y = 0.1205 + 0.0085 * Math.sin(u * 2.5) - 0.0025 * u, [, rf, , cz] = rosto(y), rx = rosto(y)[0], z = cz + Math.sqrt(1 - (q / rx) ** 2) * rf + relevo(q, y); for (const d of [0, 0.0022, 0.0042 * (1 - 0.6 * u)]) h.poe(new THREE.CapsuleGeometry(0.0007, 0.0062, 2, 5), CABELO, [s * q, y + d, z + 0.0004], { rz: -s * mix(0.5, 1.45, u), rx: -0.25 }); }
    h.poe(bola(0.026, 0.34, 1.05, 0.66), PELE, [s * 0.081, 0.083, -0.006], { ry: s * 0.42 }).poe(new THREE.TorusGeometry(0.0195, 0.0038, 8, 24, 4.6).rotateZ(-0.6).rotateY(Math.PI / 2).scale(1, 1.18, 0.78), PELE, [s * 0.0885, 0.086, -0.008], { ry: s * 0.42 }).poe(bola(0.011, 0.3, 1.1, 0.75), PELE2, [s * 0.0885, 0.08, -0.002], { ry: s * 0.42 });
  }
  h.em(cabeca);
  // pernas e braços articulados
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const coxa = no(corpo, s * 0.088, 0, 0), joelho = no(coxa, 0, -COXA, 0), pe = no(joelho, 0, -CANELA, 0); legs.push([coxa, joelho, pe]);
    M().poe(tubo([[-0.46, 0.03, 0.03, 0.03], [-COXA, 0.058, 0.064, 0.058], [-0.34, 0.062, 0.071, 0.064], [-0.18, 0.074, 0.084, 0.08], [-0.06, 0.08, 0.09, 0.094], [0, 0.066, 0.072, 0.08], [0.04, 0.04, 0.045, 0.055]], { dobra: 0.015 }), CALCA).em(coxa);
    M().poe(tubo([[-0.372, 0.046, 0.05, 0.05], [-0.355, 0.052, 0.056, 0.056], [-0.27, 0.05, 0.052, 0.058], [-0.13, 0.055, 0.055, 0.071], [0, 0.057, 0.062, 0.06], [0.04, 0.03, 0.035, 0.03]], { dobra: 0.022 }), CALCA).em(joelho);
    const t = M().poe(tubo([[-0.09, 0.041, 0.165, 0.062], [-0.082, 0.046, 0.172, 0.068], [-0.06, 0.046, 0.172, 0.068], [-0.056, 0.042, 0.166, 0.064]], { q: 0.82, n: 26 }), 0xf8f6f1).poe(tubo([[-0.0785, 0.0475, 0.1735, 0.0695], [-0.0715, 0.0475, 0.1735, 0.0695]], { q: 0.82, n: 26, passos: 1 }), SOLA);
    t.poe(tubo([[-0.06, 0.043, 0.164, 0.063], [-0.035, 0.043, 0.15, 0.062], [-0.008, 0.04, 0.095, 0.058], [0.02, 0.038, 0.052, 0.052], [0.035, 0.037, 0.045, 0.05]], { q: 0.9, n: 26 }), TENIS).poe(tubo([[0, 0.033, 0.036, 0.04], [0.06, 0.034, 0.036, 0.038]]), 0xf4f4f4);
    for (let i = 0; i < 4; i++) t.poe(new THREE.CapsuleGeometry(0.0032, 0.034, 3, 6).rotateZ(Math.PI / 2), SOLA, [0, 0.012 - i * 0.0135, 0.066 + i * 0.0215]);
    t.poe(bola(0.026, 0.12, 0.45, 1.25), SOLA, [s * 0.042, -0.025, 0.03], { rx: 0.35 }).em(pe);
    const ombro = no(tronco, s * 0.178, T(1.395), -0.006), cotovelo = no(ombro, 0, -0.275, 0), mao = no(cotovelo, 0, -0.245, 0); arms.push([ombro, cotovelo, mao]);
    M().poe(tubo([[-0.175, 0.049, 0.056, 0.054], [-0.168, 0.054, 0.061, 0.058], [-0.1, 0.052, 0.06, 0.058], [-0.04, 0.052, 0.061, 0.061, 0, -s * 0.002], [0.005, 0.042, 0.054, 0.056, 0, -s * 0.012], [0.032, 0.022, 0.034, 0.036, 0, -s * 0.026]], { dobra: 0.018 }), CAMISA)
      .poe(tubo([[-0.295, 0.025, 0.025, 0.025], [-0.27, 0.036, 0.037, 0.039], [-0.2, 0.039, 0.044, 0.041], [-0.12, 0.041, 0.047, 0.043]]), PELE).em(ombro);
    const a = M().poe(tubo([[-0.25, 0.021, 0.026, 0.026], [-0.2, 0.024, 0.029, 0.029], [-0.08, 0.036, 0.04, 0.038], [-0.02, 0.036, 0.039, 0.039], [0.02, 0.026, 0.028, 0.028]]), PELE);
    if (s > 0) a.poe(tubo([[-0.235, 0.0265, 0.0315, 0.0315], [-0.212, 0.0275, 0.0325, 0.0325]], { passos: 1 }), COURO).poe(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 18).rotateZ(Math.PI / 2), 0xd8dde2, [0.03, -0.223, 0]);      // relógio
    a.em(cotovelo);
    for (const fecha of [0, 1]) {                                                                                 // mão solta e mão que segura o volante ou o guidão
      const d = M().poe(tubo([[-0.092, 0.0125, 0.036, 0.035], [-0.07, 0.0155, 0.0405, 0.0375], [-0.045, 0.0165, 0.04, 0.036], [-0.02, 0.0175, 0.033, 0.031], [0.012, 0.02, 0.025, 0.025]], { q: 0.85, n: 26 }), PELE), D3 = [[0.18, 0.42, 0.62], [0.75, 1.95, 2.75]][fecha];
      const dedo = (P, r) => { d.poe(cano(P, r, 10), PELE).poe(bola(r * 1.01), PELE, P.at(-1)); };
      for (let i = 0; i < 4; i++) { const z = 0.0285 - i * 0.019, L = [0.036, 0.041, 0.038, 0.029][i], r = [0.0085, 0.0088, 0.0083, 0.0073][i], P = [[0, -0.08, z]]; for (const [n, a] of D3.entries()) { const l = L * [1, 0.72, 0.55][n], q = P.at(-1); P.push([q[0] - s * Math.sin(a) * l, q[1] - Math.cos(a) * l, z * (1 - 0.03 * n)]); } dedo(P, r); const [u, v] = [P[2], P[3]], a = D3[2]; d.poe(bola(r * 0.72, 0.35, 1.05, 0.9), 0xd0a48e, [v[0] + s * Math.cos(a) * r * 0.78, v[1] - Math.sin(a) * r * 0.78 + 0.001, v[2]], { rz: -s * a, sup: SUP.liso }); }
      dedo(fecha ? [[-s * 0.004, -0.028, 0.026], [-s * 0.016, -0.05, 0.043], [-s * 0.034, -0.066, 0.04], [-s * 0.046, -0.074, 0.028]] : [[-s * 0.002, -0.026, 0.026], [-s * 0.006, -0.05, 0.044], [-s * 0.01, -0.074, 0.051], [-s * 0.013, -0.092, 0.05]], 0.0098);
      const w = no(mao, 0, 0, 0); d.em(w); w.visible = !fecha;
    }
  }
  // Pose. `p` = fase em ciclos (0 = pé esquerdo toca o chão), `v` = velocidade em m/s, `giro` = velocidade da curva em rad/s.
  // O pé segue um trajeto (apoio reto para trás, balanço em arco) e o joelho sai por cinemática inversa: o apoio não afunda nem flutua.
  const segura = q => arms.forEach(([, , d]) => { d.children[0].visible = !q; d.children[1].visible = q; }), D = { legs, arms, corpo, mochila, cabeca, pescoco, tronco }, TAU = Math.PI * 2, PERNA = COXA + CANELA; let k = 0, ar = 0, inc = 0, mola = 0, vm = 0, tinhaAr = false;
  const passo = (p, r) => { const b = mix(0.52, 0.32, r), z0 = mix(0.33, 0.3, r), z1 = mix(-0.37, -0.52, r), sobe = mix(0.62, 0.95, r), bate = mix(-0.3, 0.02, r), curso = z1 - z0; let z, y = 0, f;
    if (p < b) { const t = p / b; z = z0 + curso * t; f = bate * (1 - suave(0, 0.22, t)) + sobe * suave(0.55, 1, t) ** 1.3; }
    else { const t = (p - b) / (1 - b), t2 = t * t, t3 = t2 * t, m = curso / b * (1 - b) * 0.6; z = (2 * t3 - 3 * t2 + 1) * z1 + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * z0 + (t3 - t2) * m;          // chega e sai do chão já na velocidade do apoio
      f = mix(sobe + 0.35 * r * Math.sin(Math.PI * Math.min(1, t * 1.6)), bate, suave(0.1, 0.92, t)); y = mix(0.045, 0.3, r) * Math.sin(Math.PI * t ** mix(0.8, 0.72, r)) ** 1.4; }
    return [z, y + (f > 0 ? 0.13 : 0.05) * Math.abs(Math.sin(f)), f]; };                                          // ponta do pé (ou calcanhar) como eixo: o tornozelo sobe
  D.anima = (p, v, dt, noAr, giro = 0) => {
    segura(false); const seg = q => 1 - Math.exp(-dt * q), t = performance.now() / 1000; k += (v - k) * seg(11); ar += ((noAr ? 1 : 0) - ar) * seg(noAr ? 12 : 18); inc += (lim(giro * k * 0.012, -0.22, 0.22) - inc) * seg(7);
    if (tinhaAr && !noAr) vm = -1.1; tinhaAr = noAr; { const h = Math.min(dt, 0.03); vm += (-mola * 190 - vm * 20) * h; mola += vm * h; }                                     // amortece a queda
    const w = suave(0, 2.2, k), r = suave(3.4, 6.8, k), c1 = Math.cos(TAU * p), s1 = Math.sin(TAU * p), c2 = a => Math.cos(2 * TAU * (p - a)), resp = Math.sin(t * 1.7); mochila.visible = true;
    const alto = mix(mix(0.908 + 0.002 * resp, mix(0.862 - 0.016 * c2(0.01), 0.862 + 0.032 * c2(0.41), r), w), 0.92, ar) + mola;
    corpo.position.set(0.016 * w * (1 - 0.5 * r) * s1, alto, 0); corpo.rotation.set(0, -mix(0.09, 0.13, r) * w * c1, mix(0.03, 0.045, r) * w * s1);
    legs.forEach(([q, j, pe], i) => { const [z, y, f] = passo((p + (i ? 0 : 0.5)) % 1, r), Z = mix(z * w, i ? 0.2 : -0.16, ar), Y = mix(0.09 + y * w - alto, i ? -0.62 : -0.7, ar), F = mix(f * w, 0.45, ar), d = PERNA * 0.99 - 0.012 * Math.log(1 + Math.exp((PERNA * 0.99 - Math.hypot(Z, Y)) / 0.012));      // perto do limite a perna estica aos poucos: sem tranco no joelho
      const a = Math.acos(lim((COXA * COXA + d * d - CANELA * CANELA) / (2 * COXA * d), -1, 1)), kn = Math.PI - Math.acos(lim((COXA * COXA + CANELA * CANELA - d * d) / (2 * COXA * CANELA), -1, 1)), hip = Math.atan2(-Z, -Y) - a;
      q.rotation.set(hip, 0, (i ? 1 : -1) * mix(0.03, 0.005, w) - corpo.rotation.z); j.rotation.x = kn; pe.rotation.x = lim(F - hip - kn, -1, 0.8); });
    arms.forEach(([o, c, d], i) => { const l = i ? 1 : -1, x = Math.cos(TAU * (p + (i ? 0 : 0.5) - 0.03)), at = Math.cos(TAU * (p + (i ? 0 : 0.5) - 0.1));                        // braço contrário à perna; antebraço e mão chegam um pouco depois
      o.rotation.set(mix(w * mix(0.4 * x - 0.02, 0.78 * x + 0.22, r) + 0.015 * resp * (1 - w), -0.5, ar), -l * (0.2 - 0.32 * x) * r * w, l * mix(mix(0.1, 0.15 + 0.07 * x, r * w), 0.55, ar));
      c.rotation.x = mix(-0.16 - w * mix(0.16 - 0.17 * at, 1.42 - 0.28 * at, r), -0.7, ar); d.rotation.set(-0.1 * w * at, 0, -l * 0.06); });
    tronco.rotation.set(mix(0, mix(0.045, 0.2 + 0.025 * c2(0.1), r), w) - mola * 1.6, mix(0.2, 0.25, r) * w * c1, -corpo.rotation.z * 1.25 - inc); tronco.scale.z = 1 + 0.009 * resp * (1 - w);
    cabeca.rotation.set(-tronco.rotation.x * 0.75 + mola * 0.8, -(corpo.rotation.y + tronco.rotation.y) * 0.9 + (1 - w) * 0.1 * Math.sin(t * 0.43) * Math.sin(t * 0.19), inc * 0.6); mochila.position.y = 0.007 * w * c2(mix(0.32, 0.12, r)) * mix(0.6, 1.6, r);
  };
  D.ciclo = v => mix(1.65, 3.15, suave(3.4, 6.8, v));                                                              // metros por ciclo (dois passos)
  // mão fechada: o centro do que ela segura fica a `w` da palma; orienta a mão, leva o pulso até lá e dobra o braço
  const mR = new THREE.Matrix4(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3(), eu = new THREE.Euler(), ponto = new THREE.Vector3(), ponto2 = new THREE.Vector3();
  const solto = (no, pais, q) => { no.quaternion.identity(); for (let i = pais.length - 1; i >= 0; i--) no.quaternion.multiply(qb.copy(pais[i].quaternion).invert()); no.quaternion.multiply(q); };      // rotação `q` dada no eixo do carro
  const agarra = (i, p, q, w) => { const s = i ? 1 : -1, [o, c, d] = arms[i]; inv.multiplyMatrices(corpo.matrix, tronco.matrix).invert(); alvo.set(s * w, 0.079, 0).applyQuaternion(q).add(p).applyMatrix4(inv); alcanca(o, c, alvo, 0.275, 0.245, polo.set(s * 0.75, -0.8, -0.25), -1); solto(d, [corpo, tronco, o, c], q); };
  // pé com a sola encostada em `p`, na inclinação `f` (0 = no chão)
  const pisa = (i, p, f, abre) => { const s = i ? 1 : -1, [q, j, pe] = legs[i]; qa.setFromEuler(eu.set(f, s * 0.06, 0, 'YXZ')); inv.copy(corpo.matrix).invert(); alvo.set(0, 0.092, -0.095).applyQuaternion(qa).add(p).applyMatrix4(inv); alcanca(q, j, alvo, COXA, CANELA, polo.set(s * abre, 1, 0.3), 1); solto(pe, [corpo, q, j], qa); };
  /** Ao volante: `e` = esterço, `u` = aro, pedais e alavanca do carro (cabine.js), `p` = o que os pés e a mão direita estão fazendo (cambio() em game.js). */
  D.dirige = (e, { mao: [my, mz, rx, r, a0, palma], pedais, cambio }, p) => {
    segura(true); k = inc = mola = vm = ar = 0; mochila.visible = false; const m = p.mao; corpo.position.set(0, QUADRIL, 0); corpo.rotation.set(-0.12, 0, 0); tronco.rotation.set(0.12 + 0.05 * m, 0.24 * m, 0); cabeca.rotation.set(0.02, lim(e, -0.5, 0.5) * 0.6 - 0.24 * m, 0); corpo.updateMatrix(); tronco.updateMatrix();
    [[p.gas, 0.14], [p.freio, 0.17], [p.emb, 0.3]].forEach(([f, a], i) => { const q = pedais[i]; if (q) q.g.rotation.x = Math.sign(q.d[0]) * a * f; });
    const face = (i, para) => { const { g, eixo, d } = pedais[i], a = g.rotation.x, c = Math.cos(a), s = Math.sin(a); return para.set(eixo[0], QUADRIL + eixo[1] + d[0] * c - d[1] * s + 0.01, eixo[2] + d[0] * s + d[1] * c - 0.003); }, f0 = 0.6 - Math.PI / 2, sobe = (v, h) => { v.y += 0.56 * h; v.z -= 0.83 * h; return v; }, abre = my < 0.35 ? 0.55 : 0.2;      // de volante deitado (Kombi) os joelhos abrem
    pisa(0, sobe(face(0, ponto).lerp(face(1, ponto2), p.pe), 0.045 * Math.sin(Math.PI * p.pe)), f0 + mix(pedais[0].g.rotation.x, pedais[1].g.rotation.x, p.pe), abre);
    { const l = pedais[2] ? suave(0, 0.3, p.emb) : 0; ponto.set(0.165, QUADRIL + pedais[0].eixo[1] + pedais[0].d[0] - 0.005, pedais[0].eixo[2] + pedais[0].d[1]); if (l) ponto.lerp(face(2, ponto2), l); pisa(1, sobe(ponto, 0.04 * Math.sin(Math.PI * l)), f0 + (l ? pedais[2].g.rotation.x * l : 0), abre); }
    const w = lim(-e * 3, -0.9, 0.9), cr = Math.cos(rx), sr = Math.sin(rx);                                       // mãos no aro, acompanhando o giro: polegar para cima, dedos por trás
    if (cambio) { cambio.g.rotation.set(p.gz * 0.045 / cambio.d[1], 0, -p.gx * 0.04 / cambio.d[1]); }
    for (const i of [0, 1]) { const s = i ? 1 : -1, a = i ? a0 + w : Math.PI - a0 + w, x = Math.cos(a), y = Math.sin(a), roda = (v, x, y, z) => v.set(x, y * cr - z * sr, y * sr + z * cr);
      mR.makeBasis(roda(vx, s * x, s * y, 0), roda(vy, 0, 0, -1), roda(vz, -s * y, s * x, 0)); qa.setFromRotationMatrix(mR).multiply(qb.setFromEuler(eu.set(-0.3, 0, s * (0.45 + 1.1 * (rx - 0.36)), 'ZXY'))); roda(ponto, x * r, y * r, 0); ponto.y += QUADRIL + my; ponto.z += mz;
      if (!i && m > 0) { const { g, eixo, d } = cambio; ponto2.set(...d).applyEuler(g.rotation); ponto2.x += eixo[0]; ponto2.y += QUADRIL + eixo[1] + 0.004; ponto2.z += eixo[2]; ponto.lerp(ponto2, m); ponto.z -= 0.07 * Math.sin(Math.PI * m); ponto.y += 0.02 * Math.sin(Math.PI * m);
        mR.makeBasis(vx.set(0, -1, 0), vy.set(0, 0, -1), vz.set(1, 0, 0)); qa.slerp(qb.setFromRotationMatrix(mR), m); const livre = m > 0.12 && m < 0.9; arms[0][2].children[0].visible = livre; arms[0][2].children[1].visible = !livre; }
      agarra(i, ponto, qa, mix(palma, 0.038, i ? 0 : m)); } };
  // capacete, só na moto
  const capacete = no(cabeca, 0, 0, 0); M().poe(tubo([[-0.03, 0.09, 0.115, 0.1, 0.005], [0.03, 0.112, 0.14, 0.13, 0.002], [0.11, 0.122, 0.135, 0.145, 0], [0.19, 0.118, 0.125, 0.14, -0.004], [0.245, 0.085, 0.092, 0.105, -0.006], [0.272, 0.02, 0.012, 0.014, -0.006]], { n: 28 }), 0xf1f1ee).poe(grade(15, 5, (i, j) => { const a = (0.14 + 0.72 * i / 14) * Math.PI, y = 0.055 + 0.1 * j / 4; return [Math.cos(a) * 0.126, y, Math.sin(a) * 0.143]; }, { c: [0, 0.1, 0] }), 0x14161c, undefined, { mat: PINTURA }).poe(grade(33, 2, (i, j) => { const a = i / 16 * Math.PI, y = 0.185 + 0.018 * j; return [Math.cos(a) * 0.122, y, Math.sin(a) * (Math.sin(a) > 0 ? 0.13 : 0.146)]; }, { fecha: false, c: [0, 0.19, 0] }), 0xc3141a).em(capacete); capacete.visible = false; D.capacete = capacete;
  // dois ossos até o alvo: `polo` é o lado para onde a junta dobra; `f` = +1 joelho, −1 cotovelo
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), m4 = new THREE.Matrix4(), alcanca = (o, j, alvo, l1, l2, polo, f) => { const d = alvo.sub(o.position), l = lim(d.length(), 0.05, (l1 + l2) * 0.995), A = Math.acos(lim((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1)); d.normalize(); Z.copy(polo).addScaledVector(d, -polo.dot(d)).normalize();
    Y.copy(d).multiplyScalar(-Math.cos(A)).addScaledVector(Z, -Math.sin(A)); Z.multiplyScalar(Math.cos(A)).addScaledVector(d, -Math.sin(A)).multiplyScalar(f); X.crossVectors(Y, Z); o.quaternion.setFromRotationMatrix(m4.makeBasis(X, Y, Z)); j.rotation.set(f * (Math.PI - Math.acos(lim((l1 * l1 + l2 * l2 - l * l) / (2 * l1 * l2), -1, 1))), 0, 0); };
  /** Na moto: `punho` e `pe` do lado +x em relação ao quadril, `curva` = inclinação do tronco, `e` = esterço, `apoia` = pé no chão (parado). */
  const alvo = new THREE.Vector3(), polo = new THREE.Vector3(), inv = new THREE.Matrix4();
  D.pilota = ({ punho, pe, curva: cv }, e, apoia = 0, chao = -0.8) => { segura(true); k = inc = mola = vm = ar = 0; mochila.visible = true; corpo.position.set(0, QUADRIL, 0); corpo.rotation.set(cv * 0.35, 0, 0); tronco.rotation.set(cv * 0.65, 0, 0); cabeca.rotation.set(-cv * 0.8, e * 0.4, 0); corpo.updateMatrix(); tronco.updateMatrix();
    legs.forEach(([q, j, p], i) => { const s = i ? 1 : -1, a = i ? apoia : 0; inv.copy(corpo.matrix).invert(); alvo.set(s * mix(pe[0], 0.3, a), QUADRIL + mix(pe[1], chao + 0.09, a), mix(pe[2], 0.08, a)).applyMatrix4(inv); alcanca(q, j, alvo, COXA, CANELA, polo.set(s * 0.45, 0.3, 1), 1); p.rotation.x = 0.35 * (1 - a) - 0.2; });
    arms.forEach(([o, c, d], i) => { const s = i ? 1 : -1; inv.multiplyMatrices(corpo.matrix, tronco.matrix).invert(); alvo.set(s * punho[0], QUADRIL + punho[1], punho[2] - s * e * punho[0]).applyMatrix4(inv); alcanca(o, c, alvo, 0.275, 0.245, polo.set(s * 0.9, -0.5, -0.4), -1); d.rotation.set(-0.5, 0, s * 0.25); }); };
  D.anima(0, 0, 0.02, false); g.userData = D;
  return g;
}

// ---------------------------------------------------------------- carro: sedã compacto sem marca (4,2 × 1,76 × 1,46 m)
const EIXOS = [1.32, -1.3], RODA = 0.33, ARCO = 0.385;
/** Contorno em planta (superelipse): q 0 = meio do lado +x, 0,5 = quina da frente, 1 = centro da frente, 2 = lado −x, 3 = centro da traseira. */
function planta(W, L, n) {
  const P = Array.from({ length: 401 }, (_, i) => { const a = i / 400 * Math.PI / 2; return [W * Math.cos(a) ** (2 / n), L * Math.sin(a) ** (2 / n)]; }), meio = 200, S = [0]; for (let i = 1; i <= 400; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  return q => { q = ((q % 4) + 4) % 4; const sx = q > 1 && q < 3 ? -1 : 1, sz = q < 2 ? 1 : -1; let u = q % 2; if (u > 1) u = 2 - u;
    const s = u < 0.5 ? S[meio] * u * 2 : S[meio] + (S[400] - S[meio]) * (u - 0.5) * 2; let i = 1; while (i < 400 && S[i] < s) i++; const t = (s - S[i - 1]) / (S[i] - S[i - 1] || 1); return [sx * mix(P[i - 1][0], P[i][0], t), sz * mix(P[i - 1][1], P[i][1], t)]; };
}
/** Sombra de contato: o vão sob o assoalho não vê o céu, e o mapa de sombra do sol não escurece isso; mais forte junto aos pneus. */
export function contato(eixos, bitola, hw, hl, zc = 0, lp = 0.1) {
  const nx = 64, nz = 128, D = new Uint8Array(nx * nz * 4), lx = hw * 2 + 1, lz = hl * 2 + 1.1, cx = (x, z, a, b, r) => Math.hypot(Math.max(Math.abs(x) - a + r, 0), Math.max(Math.abs(z) - b + r, 0)) - r;      // distância a um retângulo de canto redondo
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = ((i + 0.5) / nx - 0.5) * lx, z = ((j + 0.5) / nz - 0.5) * lz, pneu = Math.min(...eixos.map(c => cx(Math.abs(x) - bitola, z + zc - c, lp, 0.15, Math.min(lp, 0.05))));
    D[(j * nx + i) * 4 + 3] = 255 * Math.max(0.8 * (1 - suave(-0.3, 0.42, cx(x, z, hw, hl, Math.min(hw, 0.35)))), 0.92 * (1 - suave(0, 0.2, pneu))); }
  const tx = new THREE.DataTexture(D, nx, nz); tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(lx, lz).rotateX(-Math.PI / 2).scale(1, 1, -1).translate(0, 0, zc), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));
  m.renderOrder = 2; return m;                                               // depois da pintura da rua (1)
}
export function makeCar() {
  const g = new THREE.Group(), COR = 0xc4261c, PRETO = 0x17181c, BORR = 0x24262b, CROMO = 0xd5dade, FRESTA = 0x3d0d0a, m = new Molde(), lat = { mat: PINTURA };
  const W = 0.875, L = 2.1, N = 5, topo = curva([[-2.1, 0.955], [-1.9, 0.985], [-1.5, 0.99], [-0.8, 0.965], [0.2, 0.94], [0.9, 0.93], [1.3, 0.885], [1.7, 0.815], [1.95, 0.745], [2.1, 0.68]]), baixo = z => { for (const c of EIXOS) { const d = Math.abs(z - c); if (d < ARCO) return RODA + Math.sqrt(ARCO * ARCO - d * d); } return 0.2; };
  const perfil = curva([[0.18, 0.06], [0.26, 0.025], [0.36, 0.012], [0.5, 0.004], [0.66, 0], [0.76, 0.004], [0.84, 0.02], [1.05, 0.045]]), nariz = curva([[0.18, 0.1], [0.3, 0.03], [0.44, 0], [0.56, 0.015], [0.68, 0.06], [0.8, 0.13], [1, 0.2]]), rabo = curva([[0.18, 0.12], [0.3, 0.04], [0.5, 0], [0.62, 0.02], [0.75, 0.05], [0.9, 0.065], [1, 0.1]]);
  const X = z => W * (1 - Math.min(1, Math.abs(z / L)) ** N) ** (1 / N), Z = x => L * (1 - Math.min(1, Math.abs(x / W)) ** N) ** (1 / N);
  // ponto da lataria: base do contorno (x, z) e altura y; off = afastamento para fora
  const pele = (x, z, y, off = 0) => { let nx = Math.sign(x) * Math.abs(x / W) ** (N - 1) / W, nz = Math.sign(z) * Math.abs(z / L) ** (N - 1) / L; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
    let i = perfil(y)[0] - off; for (const c of EIXOS) { const d = Math.hypot(z - c, y - RODA) - ARCO; if (Math.abs(nx) > 0.6) i -= 0.022 * (1 - suave(0, 0.13, d)); }                     // para-lama saltado
    const e = suave(1.5, 2.05, Math.abs(z)) * (z > 0 ? nariz : rabo)(y)[0], q = suave(0, 0.05, topo(z)[0] - y); i += 0.045 * (1 - q) ** 2;                                                 // quina de cima arredondada
    return [x - nx * i, y, z - nz * i - Math.sign(z) * e]; };
  const CAP = z => { const d = Math.abs((z + 0.29) / 1.27); return d < 1 ? 0.7 * (1 - d ** 4) ** 0.25 : 0; };                                                                       // vão da cabine
  const lados = [], corte = 1.86; for (let z = -corte; z <= corte + 1e-6; z += 0.1) lados.push(z);
  for (const c of EIXOS) { for (let i = 0; i <= 14; i++) lados.push(c - (ARCO - 0.0004) * Math.cos(i / 14 * Math.PI)); lados.push(c - ARCO - 0.0004, c + ARCO + 0.0004); } lados.sort((a, b) => a - b);
  const ponta = Array.from({ length: 23 }, (_, i) => X(corte) * (1 - (i + 1) / 12)), base = [...lados.map(z => [X(z), z]), ...ponta.map(x => [x, Z(x)]), ...lados.toReversed().map(z => [-X(z), z]), ...ponta.map(x => [-x, -Z(x)])];
  const NP = 13, NT = 5, capo = (x, z, xt) => topo(z)[0] + 0.045 * Math.min(1, xt / 0.6) * (1 - (x / (xt || 1)) ** 2);
  const lataria = grade(base.length, NP + NT + 1, (i, j) => { const [x, z] = base[i], y0 = baixo(z), y1 = topo(z)[0]; if (j <= NP) return pele(x, z, mix(y0, y1, 1 - (1 - j / NP) ** 1.35));
    const t = pele(x, z, y1), u = (j - NP) / NT, xt = Math.abs(t[0]), xx = mix(xt, Math.min(xt, CAP(t[2])), u); return [Math.sign(t[0]) * xx, capo(xx, t[2], xt), t[2]]; }, { fecha: true, c: [0, 0.55, 0] });
  m.poe(lataria, COR, undefined, { mat: PINTURA });
  // retalho sobre a lataria, da base a à base b (contorno), entre as alturas y0(t) e y1(t)
  const contorno = [...Array.from({ length: 80 }, (_, i) => mix(0, 1.86, i / 80)).map(z => [X(z), z]), ...Array.from({ length: 61 }, (_, i) => X(1.86) * (1 - i / 60)).map(x => [x, Z(x)])], acum = [0]; contorno.forEach((p, i) => i && acum.push(acum[i - 1] + Math.hypot(p[0] - contorno[i - 1][0], p[1] - contorno[i - 1][1])));
  const noArco = s => { let i = 1; while (i < acum.length - 1 && acum[i] < s) i++; const t = (s - acum[i - 1]) / (acum[i] - acum[i - 1]); return contorno[i].map((v, j) => mix(contorno[i - 1][j], v, t)); }, FIM = acum.at(-1), arcoX = x => { let i = contorno.length - 1; while (i && contorno[i][0] < x) i--; return acum[i]; }, arcoZ = z => { let i = 0; while (contorno[i][1] < z) i++; return acum[i]; };
  const retalho = (s0, s1, y0, y1, off, lx, lz, n = 10) => grade(n + 1, 3, (i, j) => { const t = i / n, [x, z] = noArco(mix(s0, s1, t)); return pele(x * lx, z * lz, mix(y0(t), y1(t), j / 2), off); }, { c: [0, 0.55, 0] }), K = v => () => v;
  const LENTE = fisico({ color: 0xcfd8de, sup: SUP.brilho, verniz: 1 }), FAROL = emissivo(0xfff3d0), LANT = emissivo(0xc4161c, 2.5), PISCA = new THREE.MeshBasicMaterial({ color: 0xff9a2a });
  for (const s of [-1, 1]) {
    // farol: moldura preta, lente, faixa de LED e projetor
    const f0 = arcoZ(1.7), f1 = arcoX(0.4), fb = t => mix(0.66, 0.6, t), fc = t => mix(0.735, 0.685, t);
    m.poe(retalho(f0, f1, t => fb(t) - 0.012, t => fc(t) + 0.01, 0.003, s, 1), PRETO, undefined, lat).poe(retalho(f0 + 0.02, f1 - 0.02, fb, fc, 0.006, s, 1), 0xffffff, undefined, { mat: LENTE });
    m.poe(retalho(f0 + 0.1, f1 - 0.03, t => fb(t) + 0.004, t => fb(t) + 0.018, 0.009, s, 1), 0xffffff, undefined, { mat: FAROL }).poe(retalho(f0 + 0.03, f0 + 0.1, t => 0.675, t => 0.715, 0.009, s, 1), 0xffffff, undefined, { mat: PISCA });
    for (const x of [0.5, 0.62]) { const p = pele(s * x, Z(x), 0.663, 0.004); m.poe(bola(0.03, 1, 1, 0.45), 0xffffff, p, { mat: FAROL }).poe(new THREE.TorusGeometry(0.032, 0.005, 6, 18), CROMO, p); }
    // lanterna traseira, para-choque e milha
    const r0 = arcoZ(1.74), r1 = arcoX(0.36);
    m.poe(retalho(r0, r1, K(0.735), K(0.87), 0.003, s, -1), PRETO, undefined, lat).poe(retalho(r0 + 0.012, r1 - 0.012, K(0.745), K(0.86), 0.007, s, -1), 0xffffff, undefined, { mat: LANT }).poe(retalho(r1 - 0.2, r1 - 0.03, K(0.755), K(0.785), 0.01, s, -1), 0xf5efe6).poe(retalho(r0 + 0.06, r0 + 0.24, K(0.755), K(0.78), 0.01, s, -1), 0xffffff, undefined, { mat: PISCA });
    m.poe(retalho(arcoZ(1.72), FIM, K(0.2), K(0.3), 0.004, s, 1), BORR).poe(retalho(arcoZ(1.7), FIM, K(0.2), K(0.36), 0.004, s, -1), BORR);
    m.poe(retalho(arcoX(0.72), arcoX(0.56), K(0.36), K(0.46), 0.004, s, 1), PRETO).poe(bola(0.032, 1, 1, 0.4), 0xffffff, pele(s * 0.63, Z(0.63), 0.41, 0.004), { mat: LENTE }).poe(retalho(arcoX(0.7), arcoX(0.5), K(0.42), K(0.45), 0.006, s, -1), 0xa3141a);
    m.poe(retalho(arcoX(0.4), FIM, K(0.59), K(0.67), 0.004, s, 1), PRETO).poe(retalho(arcoX(0.48), FIM, K(0.33), K(0.47), 0.004, s, 1), PRETO);
    for (const y of [0.608, 0.63, 0.652]) m.poe(retalho(arcoX(0.39), FIM, K(y - 0.003), K(y + 0.003), 0.009, s, 1), 0x8f959b);
    for (const y of [0.365, 0.4, 0.435]) m.poe(retalho(arcoX(0.46), FIM, K(y - 0.004), K(y + 0.004), 0.008, s, 1), 0x3a3d43);
    m.poe(retalho(arcoX(0.34), FIM, K(0.815), K(0.83), 0.006, s, -1), CROMO);
    // saia preta, vincos, frestas das portas, maçanetas e tampa do tanque
    const fita = (z, y0, y1, l = 0.007) => m.poe(grade(2, 15, (i, j) => { const zz = z + (i - 0.5) * l * 2; return pele(s * X(zz), zz, mix(y0, y1, j / 14), 0.002); }, { c: [0, 0.55, z] }), FRESTA), faixa = (z0, z1, y0, y1, cor, off, o) => m.poe(grade(17, 2, (i, j) => { const z = mix(z0, z1, i / 16); return pele(s * X(z), z, mix(y0(i / 16), y1(i / 16), j), off); }, { c: [0, 0.55, (z0 + z1) / 2] }), cor, undefined, o);
    faixa(-0.905, 0.925, K(0.2), K(0.285), BORR, 0.006); faixa(-0.9, 0.92, K(0.335), K(0.36), 0x9e1d15, 0.008, lat);
    fita(0.86, 0.3, 0.915); fita(-0.28, 0.3, 0.94); fita(-1.02, 0.6, 0.95); faixa(-0.86, 0.86, K(0.296), K(0.304), FRESTA, 0.002);
    faixa(-1.72, 1.55, t => mix(0.792, 0.752, t), t => mix(0.8, 0.759, t), 0x8f1a13, 0.0025, lat);
    for (const z of [-0.16, -0.9]) { const p = pele(s * X(z), z, 0.815, 0.012); m.poe(bola(0.055, 0.18, 0.42, 1.25), 0x8f1a13, pele(s * X(z), z, 0.812, -0.004), lat).poe(new THREE.CapsuleGeometry(0.0115, 0.15, 4, 10).rotateX(Math.PI / 2), COR, [p[0] + s * 0.008, p[1], p[2]], lat); }
    // retrovisor
    m.poe(caixa(0.12, 0.025, 0.05), PRETO, [s * 0.83, 0.965, 0.63]).poe(tubo([[-0.06, 0.05, 0.03, 0.03], [-0.045, 0.085, 0.055, 0.04], [0.03, 0.09, 0.055, 0.042], [0.06, 0.06, 0.03, 0.03]], { q: 0.75 }), COR, [s * 0.935, 1.01, 0.63], { mat: PINTURA }).poe(placa(0.142, 0.084, 0.006, 0.028), 0xb9d3e2, [s * 0.935, 1.008, 0.587]);
    // frestas do capô e do porta-malas
    const risca = (P, l = 0.006) => m.poe(grade(2, P.length, (i, j) => { const [x, z] = P[j]; return [s * (x + (i - 0.5) * 2 * l), capo(x, z, X(z) - 0.09) + 0.004, z]; }, { c: [0, 0, 0] }), FRESTA);
    risca(Array.from({ length: 12 }, (_, i) => [mix(0.72, 0.6, i / 11), mix(1.0, 1.8, i / 11)])); risca(Array.from({ length: 6 }, (_, i) => [mix(0.62, 0.6, i / 5), mix(-1.6, -1.95, i / 5)]));
    m.poe(cano([[s * 0.42 - 0.2, 0.985, 1.0], [s * 0.42, 1.0, 0.985], [s * 0.42 + 0.28, 1.04, 0.87]], 0.007), PRETO);                                                             // limpador
  }
  m.poe(bola(0.035, 1.25, 0.8, 0.25), CROMO, pele(0, L, 0.632, 0.008));
  for (const [z, y] of [[1, 0.5], [-1, 0.62]]) { const p = pele(0, z * L, y, 0.012); m.poe(caixa(0.4, 0.13, 0.014), 0xf4f4f1, p).poe(caixa(0.4, 0.03, 0.017), 0x2456a8, [p[0], p[1] + 0.05, p[2]]); }                                    // placa sem texto
  // cabine: vidro inteiro e, por cima, colunas e teto pintados
  const cb = planta(0.745, 1.31, 4), ct = planta(0.565, 0.62, 3.4), cab = (q, v, off = 0) => { const [x0, z0] = cb(q), [x1, z1] = ct(q), za = z0 - 0.29, zb = z1 - 0.42, l = Math.hypot(x0, z0 * 0.6), b = 0.035 * Math.sin(Math.PI * v) + off; return [mix(x0, x1, v) + x0 / l * b, mix(topo(za)[0] - 0.01, 1.4, v) + off * 0.5, mix(za, zb, v) + z0 * 0.6 / l * b]; };
  const pano = (q0, q1, v0, v1, off, n = 6, k = 5) => grade(n + 1, k + 1, (i, j) => cab(mix(q0, q1, i / n), mix(v0, v1, j / k), off), { c: [0, 0.9, -0.35] });
  const vidros = grade(96, 7, (i, j) => cab(i / 24, j / 6), { fecha: true, c: [0, 0.9, -0.35] }); m.poe(vidros, 0xffffff, undefined, { mat: VIDRO });
  const teto = grade(80, 9, (i, j) => { const q = i / 20; if (j < 4) return cab(q, mix(0.93, 1, j / 3), 0.004); const u = (j - 3) / 5, p = cab(q, 1, 0.004), r = 1 - u; return [p[0] * r, p[1] + 0.058 * (1 - r ** 2.6), -0.42 + (p[2] + 0.42) * r]; }, { fecha: true, c: [0, 1, -0.4] });
  // a mesma superfície virada para dentro: forro do teto e das colunas
  const forra = q => { q = q.clone(); const I = q.index.array, n = q.attributes.normal.array, p = q.attributes.position.array; for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; for (let i = 0; i < n.length; i++) { n[i] = -n[i]; p[i] += n[i] * 0.018; } m.poe(q, 0xb9b3a6, undefined, { mat: DENTRO, sup: SUP.tecido }); };
  m.poe(teto, COR, undefined, { mat: PINTURA }); forra(teto);
  for (const e of [q => q, q => 2 - q]) {
    for (const [a, b] of [[0.44, 0.525], [-0.56, -0.385]]) m.poe(pano(e(a - 0.012), e(b + 0.012), 0, 0.96, 0.002), PRETO).poe(pano(e(a), e(b), 0, 0.96, 0.005), COR, undefined, lat), forra(pano(e(a), e(b), 0, 1, 0.002));
    m.poe(pano(e(-0.035), e(0.02), 0, 0.96, 0.003), PRETO).poe(pano(e(-0.385), e(0.45), 0.9, 0.94, 0.003, 14, 1), PRETO).poe(pano(e(-0.4), e(0.45), 0, 0.045, 0.007, 14, 1), CROMO);
  }
  m.poe(pano(0.52, 1.48, 0, 0.07, 0.003, 14, 1), PRETO).poe(pano(2.55, 3.45, 0, 0.06, 0.003, 14, 1), PRETO).poe(pano(0.52, 1.48, 0.88, 0.94, 0.003, 14, 1), PRETO);
  for (let i = 0; i < 6; i++) m.poe(pano(2.62, 3.38, 0.2 + i * 0.11, 0.206 + i * 0.11, 0.002, 12, 1), 0x6b4a3a);                                                                                           // desembaçador
  m.poe(tubo([[0, 0.022, 0.075, 0.09], [0.03, 0.014, 0.02, 0.08, -0.02], [0.055, 0.004, 0.004, 0.03, -0.055]]), COR, [0, 1.45, -0.85], lat);                                                                               // antena
  // interior, assoalho e caixas de roda
  const cab1 = { mat: DENTRO };
  m.poe(new THREE.BoxGeometry(1.42, 0.68, 2.3).scale(-1, 1, 1).toNonIndexed(), 0x4a4d55, [0, 0.62, -0.3], cab1).poe(caixa(1.2, 0.2, 3.7), PRETO, [0, 0.3, 0], cab1);
  m.poe(tubo([[0, 0.68, 0.2, 0.12], [0.1, 0.69, 0.22, 0.14], [0.17, 0.66, 0.2, 0.1]], { q: 0.6 }), 0x34363d, [0, 0.76, 0.72], cab1).poe(caixa(0.2, 0.22, 0.9), 0x34363d, [0, 0.5, 0.1], cab1);
  for (const x of [-0.52, -0.08, 0.08, 0.6]) { m.poe(placa(0.13, 0.06, 0.02, 0.012), 0x0c0d0f, [x, 0.885, 0.578], cab1); for (let i = -1; i < 2; i++) m.poe(caixa(0.116, 0.005, 0.02), 0x3c3f45, [x, 0.885 + i * 0.016, 0.57], { rx: 0.4, ...cab1 }); }                        // difusores, rádio e botões
  m.poe(placa(0.2, 0.058, 0.02, 0.008), 0x0c0d0f, [0, 0.815, 0.578], cab1).poe(caixa(0.1, 0.022, 0.006), 0x1d5a3a, [0, 0.82, 0.566], { ...cab1, sup: SUP.brilho }); for (const x of [-0.08, 0.08]) m.poe(new THREE.CylinderGeometry(0.012, 0.012, 0.022, 18).rotateX(Math.PI / 2), 0xb9bec4, [x, 0.815, 0.562], { ...cab1, sup: SUP.metal });
  for (const s of [-1, 1]) m.poe(caixa(0.06, 0.05, 0.5), 0x34363d, [s * 0.68, 0.72, 0.0], { ...cab1, sup: SUP.couro }).poe(placa(0.42, 0.2, 0.012, 0.03).rotateY(Math.PI / 2), 0x6a6259, [s * 0.703, 0.85, 0.0], { ...cab1, sup: SUP.tecido }).poe(caixa(0.02, 0.018, 0.1), 0xb9bec4, [s * 0.692, 0.86, 0.28], { ...cab1, sup: SUP.metal });   // forro das portas
  const banco = (x, z, w) => m.poe(tubo([[0, w, 0.24, 0.24], [0.08, w * 1.04, 0.26, 0.24], [0.14, w * 0.95, 0.23, 0.2]], { q: 0.6 }), 0x4a4540, [x, 0.3, z], cab1).poe(tubo([[0, w, 0.06, 0.06], [0.1, w * 1.04, 0.075, 0.06], [0.42, w * 0.95, 0.06, 0.055], [0.54, w * 0.8, 0.04, 0.04]], { q: 0.6 }), 0x544e48, [x, 0.42, z - 0.25], { rx: -0.24, mat: DENTRO });
  for (const x of [-0.36, 0.36]) { banco(x, -0.05, 0.235); m.poe(tubo([[0, 0.1, 0.035, 0.035], [0.07, 0.115, 0.045, 0.04], [0.14, 0.09, 0.03, 0.03]], { q: 0.7 }), 0x544e48, [x, 0.98, -0.43], { rx: -0.2, mat: DENTRO }); } banco(0, -0.95, 0.58);
  const volante = new THREE.Group(), vm = new Molde().poe(new THREE.TorusGeometry(0.17, 0.014, 8, 28), 0x2a2c31, undefined, cab1).poe(bola(0.055, 1, 0.8, 0.4), 0x3a3d44, undefined, cab1); for (const a of [0, Math.PI, -Math.PI / 2]) vm.poe(caixa(0.13, 0.025, 0.012).translate(0.1, 0, 0), 0x3a3d44, undefined, { rz: a, mat: DENTRO });
  vm.em(volante); volante.position.set(0.36, 0.87, 0.42); volante.rotation.order = 'YXZ'; volante.rotation.x = 0.42; g.add(volante);
  for (const c of EIXOS) for (const s of [-1, 1]) { const q = grade(19, 4, (i, j) => { const a = i / 18 * Math.PI, z = c + Math.cos(a) * ARCO, y = RODA + Math.sin(a) * ARCO; return [j ? s * mix(0.86, 0.58, (j - 1) / 2) : pele(s * X(z), z, y)[0], y, z]; }, { c: [s * 0.7, RODA, c] }); const I = q.index.array; for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; q.attributes.normal.array.forEach((v, i, a) => { a[i] = -v; });      // vista por dentro
    m.poe(q, PRETO).poe(new THREE.CircleGeometry(ARCO, 24, 0, Math.PI).rotateY(s * Math.PI / 2), PRETO, [s * 0.58, RODA, c]); }
  m.em(g);
  // roda: pneu com ombro e sulcos, aro, disco de freio e cinco raios duplos; eixo x, `YXZ` deixa esterçar sem bambolear
  const torno = (P, n = 30) => new THREE.LatheGeometry(P.map(([r, x]) => new THREE.Vector2(r, x)), n).rotateZ(-Math.PI / 2), wheels = [];
  for (const [x, z] of [[-0.765, EIXOS[0]], [0.765, EIXOS[0]], [-0.765, EIXOS[1]], [0.765, EIXOS[1]]]) {
    const w = new THREE.Group(), s = Math.sign(x), r = new Molde(); w.rotation.order = 'YXZ'; w.position.set(x, RODA, z); g.add(w); wheels.push(w);
    const lado = q => { if (s > 0) return q; if (q.index) q = q.toNonIndexed(); return q.rotateY(Math.PI); };
    r.poe(lado(torno([[0.215, -0.085], [0.25, -0.1], [0.3, -0.098], [0.323, -0.08], [0.33, -0.05], [0.33, -0.034], [0.322, -0.03], [0.322, -0.024], [0.33, -0.02], [0.33, 0.02], [0.322, 0.024], [0.322, 0.03], [0.33, 0.034], [0.33, 0.05], [0.323, 0.08], [0.3, 0.098], [0.25, 0.1], [0.215, 0.085]])), 0x1b1c20);
    r.poe(lado(torno([[0.19, -0.08], [0.195, 0.05], [0.207, 0.086], [0.219, 0.092], [0.224, 0.086]])), CROMO).poe(lado(torno([[0.224, 0.086], [0.219, 0.092], [0.207, 0.086], [0.195, 0.05], [0.19, -0.08]])), CROMO);
    r.poe(lado(torno([[0.2, 0.0], [0.0, 0.0]])), 0x202227).poe(lado(torno([[0.0, 0.0], [0.2, 0.0]])), 0x202227).poe(new THREE.CylinderGeometry(0.145, 0.145, 0.02, 28).rotateZ(Math.PI / 2), 0x8d9298, [s * 0.012, 0, 0]);
    for (let i = 0; i < 5; i++) for (const e of [-0.13, 0.13]) { const q = caixa(0.026, 0.175, 0.026, 1, 3, 1), a = q.attributes.position.array; for (let j = 0; j < a.length; j += 3) a[j] += 0.014 * Math.cos((a[j + 1] / 0.0875) * 1.4); q.translate(s * 0.06, 0.122, 0); r.poe(q.rotateX(e * 0.55).rotateX(i * Math.PI * 0.4 + e), 0xc3c9ce); }
    r.poe(new THREE.CylinderGeometry(0.042, 0.048, 0.05, 20).rotateZ(-s * Math.PI / 2), 0xc3c9ce, [s * 0.062, 0, 0]).poe(new THREE.CylinderGeometry(0.024, 0.024, 0.006, 16).rotateZ(Math.PI / 2), BORR, [s * 0.089, 0, 0]);
    for (let i = 0; i < 5; i++) r.poe(new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 6).rotateZ(Math.PI / 2), 0x4a4e54, [s * 0.088, 0.032 * Math.cos(i * 1.2566), 0.032 * Math.sin(i * 1.2566)]);
    r.em(w);
  }
  const sombra = contato(EIXOS, 0.765, 0.85, 2.05);
  // volume que só projeta sombra: a lataria é uma casca aberta e o vidro não faz sombra, então o sol vazava por dentro; 3% menor para não escurecer a própria pintura
  const so = q => { q = q.index ? q.toNonIndexed() : q.clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position') q.deleteAttribute(k); return q; };
  const macico = new THREE.Mesh(THREE.mergeGeometries([lataria, vidros, caixa(1.6, 0.06, 3.7).translate(0, 0.24, 0)].map(so)).translate(0, -0.55, 0).scale(0.97, 0.97, 0.97).translate(0, 0.55, 0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide }));
  macico.castShadow = true; g.add(macico);
  g.add(sombra);
  g.userData = { sombra, wheels, volante, banco: [0.36, 0.5 - QUADRIL, -0.12] };
  return g;
}
