// Escultura de carrocerias: campo de distância montado com as silhuetas de cada carro (perfil, planta, seção) e malha por "surface nets".
// Sem THREE: roda num worker (no fim do arquivo), para o jogo não travar enquanto os veículos são moldados.
import { CARROS } from './carros.js';

const G = v => v > 3 || v < -3 ? 0 : Math.exp(-v * v), lim = (v, a, b) => v < a ? a : v > b ? b : v;
export const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0); return Math.max(a, b) + h * h / (4 * k); }, smin = (a, b, k) => -smax(-a, -b, k);
/** Curva por pontos [t, v] sem ultrapassar os pontos, tabelada; .n(t) = 1/√(1+inclinação²). */
export function lut(P, n = 600) {
  if (typeof P === 'number') { const f = () => P; f.n = () => 1; return f; }
  const m = P.length, S = [], D = []; for (let i = 0; i < m - 1; i++) S.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
  for (let i = 0; i < m; i++) { const a = S[Math.max(0, i - 1)], b = S[Math.min(m - 2, i)]; D.push(a * b <= 0 ? 0 : 2 * a * b / (a + b)); }
  const t0 = P[0][0], t1 = P[m - 1][0], V = new Float32Array(n + 1), N = new Float32Array(n + 1);
  for (let k = 0, i = 0; k <= n; k++) { const t = t0 + (t1 - t0) * k / n; while (i < m - 2 && t > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], u = (t - P[i][0]) / h, v = u * u, w = v * u; V[k] = (2 * w - 3 * v + 1) * P[i][1] + (w - 2 * v + u) * h * D[i] + (3 * v - 2 * w) * P[i + 1][1] + (w - v) * h * D[i + 1]; }
  for (let k = 0; k <= n; k++) { const a = Math.max(0, k - 1), b = Math.min(n, k + 1), s = (V[b] - V[a]) / ((b - a) * (t1 - t0) / n); N[k] = 1 / Math.sqrt(1 + s * s); }
  const f = t => { const q = lim((t - t0) / (t1 - t0) * n, 0, n - 1e-3), k = q | 0; return V[k] + (V[k + 1] - V[k]) * (q - k); };
  f.n = t => N[lim(Math.round((t - t0) / (t1 - t0) * n), 0, n)]; return f;
}

/** Campo da carroceria. Eixos: z para a frente, y para cima, x para o lado; z = 0 no meio do entre-eixos. */
export function carroceria(e) {
  const [topo, chao, larg, perfil, nariz, rabo] = [e.topo, e.chao, e.larg, e.perfil, e.nariz, e.rabo].map(c => lut(c)), { W } = e, { cf = 0.16, cr = 0.12, pf = 2.6, pr = 2.6, coroa = 0.04, k = 0.09, kt = k, kf = k, ks = 0.05, incha = [], calombo = [], vinco } = e, yv = vinco && lut([...vinco.y].reverse());
  const c = e.cab, cab = c && Object.fromEntries(['larg', 'para', 'vigia', 'teto'].map(q => [q, lut(c[q])])), eixos = [[e.eixo[0], e.arco[0]], [e.eixo[1], e.arco[1]]];
  return (x, y, z) => {
    x = Math.abs(x);
    let w = larg(z) - perfil(y); for (const [zc, sz, yc, sy, a] of incha) w += a * G((z - zc) / sz) * G((y - yc) / sy);
    for (const [zc, ra] of eixos) { const q = Math.hypot(z - zc, y - e.roda) - ra; w += (e.aba ?? 0.012) * G((q - 0.03) / 0.045); }
    if (vinco) w += vinco.a * Math.exp(-2 * Math.sqrt((y - yv(z)) ** 2 + 2e-3) / vinco.s);                         // linha de cintura marcada na lata
    let t = topo(z) - coroa * (x / W) ** 2; for (const [zc, sz, xc, sx, a] of calombo) t += a * G((z - zc) / sz) * G((x - xc) / sx);
    const q = x / W;
    let f = smax(smax((x - w) * 0.98, (y - t) * topo.n(z), kt), smax((z - nariz(y) + cf * q ** pf) * nariz.n(y), (rabo(y) + cr * q ** pr - z) * rabo.n(y), 0.01), kf);
    f = smax(f, (chao(z) - y) * chao.n(z), 0.05);
    if (cab) {
      const wc = cab.larg(z) - c.tomba * (y - c.y) - (c.arq ?? 0.25) * Math.max(0, y - c.y) ** 2;
      let g = smax((x - wc) * 0.95, (y - cab.teto(z) + (c.coroa ?? 0.06) * (x / 0.6) ** 2) * cab.teto.n(z), c.k ?? 0.1);
      g = smax(g, smax((z - cab.para(y) + c.vf * x * x) * cab.para.n(y), (cab.vigia(y) + c.vr * x * x - z) * cab.vigia.n(y), 0.01), c.kp ?? 0.06);
      f = smin(f, smax(g, c.y - 0.3 - y, 0.01), ks);
    }
    if (e.mais) f = e.mais(f, x, y, z, { smax, smin });
    for (const [zc, ra] of eixos) f = smax(f, Math.min(ra - Math.hypot(z - zc, y - e.roda), x - (W - 0.36)), 0.03);          // caixas de roda
    return f;
  };
}

/** Malha de f = 0 na caixa [x1, y0, y1, z0, z1], simétrica em x, passo h. */
export function esculpe(f, [x1, y0, y1, z0, z1], h) {
  const mx = Math.ceil(x1 / h) + 1, nx = 2 * mx + 1, ny = Math.ceil((y1 - y0) / h) + 3, nz = Math.ceil((z1 - z0) / h) + 3, V = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i;
  const X = i => (i - mx) * h, Y = j => y0 + (j - 1) * h, Z = k => z0 + (k - 1) * h;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i <= mx; i++) V[id(mx + i, j, k)] = V[id(mx - i, j, k)] = f(X(mx + i), Y(j), Z(k));
  const vert = new Int32Array(V.length).fill(-1), P = [], N = [], I = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], A = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], g = [0, 0, 0], e = h * 0.12;
  const grad = (x, y, z) => { g[0] = f(x + e, y, z) - f(x - e, y, z); g[1] = f(x, y + e, z) - f(x, y - e, z); g[2] = f(x, y, z + e) - f(x, y, z - e); };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; const v = C.map(([a, b, c], q) => { const u = V[id(i + a, j + b, k + c)]; if (u < 0) m |= 1 << q; return u; }); if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0; for (const [a, b] of A) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); x += C[a][0] + (C[b][0] - C[a][0]) * t; y += C[a][1] + (C[b][1] - C[a][1]) * t; z += C[a][2] + (C[b][2] - C[a][2]) * t; n++; }
    x = X(i) + x / n * h; y = Y(j) + y / n * h; z = Z(k) + z / n * h;
    for (let r = 0; r < 2; r++) { grad(x, y, z); const l = (g[0] ** 2 + g[1] ** 2 + g[2] ** 2) / (4 * e * e) || 1, d = lim(f(x, y, z) / l, -h * 0.5, h * 0.5) / (2 * e); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    grad(x, y, z); const l = Math.hypot(...g) || 1; vert[id(i, j, k)] = P.length / 3; P.push(x, y, z); N.push(g[0] / l, g[1] / l, g[2] / l);
  }
  const quad = (a, b, c, d, s) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; s ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = V[id(i, j, k)] < 0, q = (x, y, z) => vert[id(i - x, j - y, k - z)];
    if (a !== V[id(i + 1, j, k)] < 0) quad(q(0, 1, 1), q(0, 0, 1), q(0, 0, 0), q(0, 1, 0), a);
    if (a !== V[id(i, j + 1, k)] < 0) quad(q(1, 0, 1), q(1, 0, 0), q(0, 0, 0), q(0, 0, 1), a);
    if (a !== V[id(i, j, k + 1)] < 0) quad(q(1, 1, 0), q(0, 1, 0), q(0, 0, 0), q(1, 0, 0), a);
  }
  return { P, N, I };
}

// atlas da pintura: 5,6 m de largura; faixas: lado (2,1 m), topo (2,2 m), frente e traseira (1,3 m cada metade de altura restante)
export const ATLAS = { M: 5.6, lado: 0, topo: 2.05, pontas: 4.25, x0: 1.1 };
/** Malha pronta para a placa de vídeo; `vid` = triângulos que podem ter vidro. A vista da pintura é escolhida por pixel (vistaGL). */
export function projeta({ P, N, I }, e) {
  const vid = []; for (let t = 0; t < I.length; t += 3) if ((P[I[t] * 3 + 1] + P[I[t + 1] * 3 + 1] + P[I[t + 2] * 3 + 1]) / 3 > (e.yVidro ?? 0.75)) vid.push(I[t], I[t + 1], I[t + 2]);
  return { pos: new Float32Array(P), nor: new Float32Array(N), idx: new Uint32Array(I), vid: new Uint32Array(vid) };
}
/** GLSL: da posição e da normal do pixel à coordenada na pintura; sem costura serrilhada, porque a troca de vista segue a curva da lataria. */
export function vistaGL(e) {
  const [ks, kt, kf] = e.vista || [1.12, 1, 1], n = v => v.toFixed(5), M = n(ATLAS.M), H = n(e.H + 0.03);
  return `vec2 vUvP, vDx, vDy; bool vNegro;
void vista(vec3 p, vec3 q, vec3 dx, vec3 dy) {
  vec3 a = abs(q) * vec3(${n(ks)}, ${n(kt)}, ${n(kf)}); bool lado = a.x >= a.y && a.x >= a.z, topo = !lado && q.y > 0.0 && a.y >= a.z, fr = q.z > 0.0;
  vNegro = q.y < -0.8 || !lado && !topo && fr != (p.z > 0.0) || ${e.eixo.map((z, i) => `length(vec2(p.z - ${n(z)}, p.y - ${n(e.roda)})) < ${n(e.arco[i] + 0.02)}`).join(' || ')};
  float ep = ${n(e.epy)}; vec2 o = lado ? vec2(p.z - ${n(e.z0)}, 2.02 - p.y) : topo ? vec2(p.z - ${n(e.z0)}, ${n(ATLAS.topo + 1.1)} - p.x) : vec2(fr ? 1.1 + p.x : 3.4 - p.x, ${n(ATLAS.pontas)} + (${H} - p.y) * ep);
  vUvP = vec2(o.x, ${M} - o.y) / ${M}; vDx = (lado ? vec2(dx.z, dx.y) : topo ? vec2(dx.z, dx.x) : vec2(fr ? dx.x : -dx.x, dx.y * ep)) / ${M}; vDy = (lado ? vec2(dy.z, dy.y) : topo ? vec2(dy.z, dy.x) : vec2(fr ? dy.x : -dy.x, dy.y * ep)) / ${M};
}`;
}
export const medida = e => { e.z0 = e.rabo.reduce((a, q) => Math.min(a, q[1]), 0) - 0.05; e.epy = Math.min(1, 1.32 / (e.H + 0.05)); return e; };
export function molda(nome) { const e = medida(CARROS[nome]); return projeta(esculpe(carroceria(e), [e.W + 0.1, 0.08, e.H + 0.05, e.rabo.reduce((a, q) => Math.min(a, q[1]), 0) - 0.05, e.nariz.reduce((a, q) => Math.max(a, q[1]), 0) + 0.05], e.h || 0.032), e); }

if (typeof document === 'undefined' && typeof postMessage === 'function') onmessage = ({ data }) => { const o = molda(data); postMessage({ nome: data, ...o }, [o.pos.buffer, o.nor.buffer, o.idx.buffer, o.vid.buffer]); };
