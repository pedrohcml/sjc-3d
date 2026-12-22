// Shoppings de SJC: edifício-garagem do CenterVale (5 níveis, rampas dirigíveis) e as entradas/letreiros de cada shopping.
// Medidas do satélite e cores do Street View. A massa dos prédios vem dos chunks (tools/shopping.py: parede cega, seed 5xx).
import * as THREE from './three.js';
import { toon } from './materials.js';
import { parts } from './buildings.js';
import { H } from './landmarks.js';

// ---------------------------------------------------------------- garagem: u = comprimento (noroeste -> sudeste), v = largura (sudoeste -> Rua Viena)
export const G = { ox: -166.3, oz: -140.6, ux: 0.7214, uz: 0.6925, vx: 0.6925, vz: -0.7214, L: 106, W: 56, F: 3.4, N: 4,
  r: { u0: 50.5, u1: 80.5, v0: 24.5, v1: 32.5 }, core: { u0: 44.7, u1: 65, v0: 24.5, v1: 40.3 } };
const uvG = (x, z) => [(x - G.ox) * G.ux + (z - G.oz) * G.uz, (x - G.ox) * G.vx + (z - G.oz) * G.vz];
const xzG = (u, v) => [G.ox + u * G.ux + v * G.vx, G.oz + u * G.uz + v * G.vz];
// alturas dos pisos (em andares, 0 = térreo) num ponto; na faixa da rampa cada andar sobe até o próximo
export function niveis(u, v) {
  const { r } = G, o = [];
  if (u < 0 || v < 0 || u > G.L || v > G.W) return o;
  if (u > r.u0 && u < r.u1 && v > r.v0 && v < r.v1) { const t = (u - r.u0) / (r.u1 - r.u0); for (let k = 0; k < G.N; k++) o.push(k + t); }
  else for (let k = 1; k <= G.N; k++) o.push(k);
  return o;
}

function garagem(scene, world) {
  const { L, W, F, N, r, core } = G, U = [G.ux, 0, G.uz], V = [G.vx, 0, G.vz];
  const y0 = world.height(...xzG(r.u0 - 3, 28.5)) + 0.3, Y = k => y0 + k * F, top = Y(N);
  world.decks.push({ dentro: (x, z) => { const [u, v] = uvG(x, z); return u > 0 && v > 0 && u < L && v < W; }, ys: (x, z) => niveis(...uvG(x, z)).map(Y),
    prende: p => { const [u, v] = uvG(p.x, p.z), [x, z] = xzG(Math.min(Math.max(u, 0.8), L - 0.8), Math.min(Math.max(v, 0.8), W - 0.8)); p.x = x; p.z = z; } });
  const far = parts(), near = parts();
  const at = (u, v, y) => { const [x, z] = xzG(u, v); return [x, y, z]; };
  const box = (p, u0, u1, v0, v1, y, h, hex) => p.box(at((u0 + u1) / 2, (v0 + v1) / 2, y), U, V, (u1 - u0) / 2, h, (v1 - v0) / 2, hex);
  const wall = (u0, v0, u1, v1, k = null) => { const a = xzG(u0, v0), b = xzG(u1, v1); if (k === null) world.addStaticWall(...a, ...b); else world.addDeckWall(...a, ...b, Y(k), Y(k)); };
  const loop = (u0, u1, v0, v1, k) => { wall(u0, v0, u1, v0, k); wall(u1, v0, u1, v1, k); wall(u1, v1, u0, v1, k); wall(u0, v1, u0, v0, k); };
  const CON = 0x9d988c, WHT = 0xf1eee7, TETO = 0xb9b4a8, YEL = 0xf5c518, BLK = 0x2b2c30, PIN = 0xf7f5ee;

  // lajes: retângulo menos a faixa da rampa
  const pecas = [[0, r.u0, 0, W], [r.u1, L, 0, W], [r.u0, r.u1, 0, r.v0], [r.u0, r.u1, r.v1, W]];
  for (let k = 1; k <= N; k++) for (const [a, b, c, d] of pecas) { box(far, a, b, c, d, Y(k) - 0.3, 0.3, CON); }
  const forro = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8d8a83 }), N * pecas.length + N), base = new THREE.Matrix4(), esc = new THREE.Matrix4();   // forro claro das lâmpadas (a luz do céu não chega embaixo)
  pecas.forEach(([a, b, c, d], i) => { for (let k = 1; k <= N; k++) forro.setMatrixAt(i * N + k - 1, base.makeBasis(new THREE.Vector3(...U), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-G.vx, 0, -G.vz)).setPosition(...at((a + b) / 2, (c + d) / 2, Y(k) - 0.31)).multiply(esc.makeScale(b - a, 1, d - c))); });
  for (let k = 0; k < N; k++) forro.setMatrixAt(N * pecas.length + k, base.makeBasis(new THREE.Vector3(G.ux, F / (r.u1 - r.u0), G.uz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-G.vx, 0, -G.vz)).setPosition(...at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2, Y(k) + F / 2 - 0.32)).multiply(esc.makeScale(r.u1 - r.u0, 1, r.v1 - r.v0)));
  scene.add(forro); forro.frustumCulled = false;
  for (let k = 0; k < N; k++) {                                              // rampas empilhadas (caixa inclinada)
    const n = r.u1 - r.u0, s = F / n; far.box(at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2, Y(k) + F / 2 - 0.3), [G.ux, s, G.uz], V, n / 2, 0.3, (r.v1 - r.v0) / 2, 0x8f8a7f);
    for (let u = r.u0 + 2; u < r.u1 - 1; u += 4) near.box(at(u, 28.5, Y(k) + (u - r.u0) * s + 0.01), [G.ux, s, G.uz], V, 1, 0.02, 0.08, YEL);   // eixo
  }
  // fachada: peitoris brancos corridos e colunas com mísula; térreo aberto só nas entradas
  const faixa = (y, h, hex = WHT, t = 0.3) => { box(far, -t, L + t, -t, 0, y, h, hex); box(far, -t, L + t, W, W + t, y, h, hex); box(far, -t, 0, 0, W, y, h, hex); box(far, L, L + t, 0, W, y, h, hex); };
  for (let k = 1; k <= N; k++) { faixa(Y(k) - 0.95, 0.95 + (k === N ? 1.3 : 1.05)); loop(0, L, 0, W, k); }
  const cu = 10.6, cv = 11.2, col = (u, v, au) => {
    box(far, u - 0.35, u + 0.35, v - 0.35, v + 0.35, y0 - 1.5, top - y0 + 1.5, WHT);
    for (let k = 1; k <= N; k++) for (const [w, h] of [[0.9, 0.35], [0.6, 0.7]]) au ? box(far, u - w, u + w, v - 0.34, v + 0.34, Y(k) - 0.95 - h, h, WHT) : box(far, u - 0.34, u + 0.34, v - w, v + w, Y(k) - 0.95 - h, h, WHT);
  };
  for (let u = 0; u <= L + 0.1; u += cu) for (const v of [0, W]) { col(u, v, true); if (u > 1 && u < L - 1) { const a = xzG(u - 0.4, v), b = xzG(u + 0.4, v); world.addStaticWall(...a, ...b); } }
  for (let v = cv; v < W - 1; v += cv) for (const u of [0, L]) col(u, v, false);
  // mureta preta e amarela do térreo, com os vãos das entradas (Av. Lisboa, pátio e Rua Viena)
  const mureta = (lado, a, b) => { const e = lado === 'v0' ? [a, b, -0.1, 0.1] : lado === 'v1' ? [a, b, W - 0.1, W + 0.1] : lado === 'u0' ? [-0.1, 0.1, a, b] : [L - 0.1, L + 0.1, a, b];
    const m = [(e[0] + e[1]) / 2, (e[2] + e[3]) / 2], g = world.height(...xzG(...m)) + 0.3; box(far, ...e, g - 0.8, 1.4, BLK); box(far, ...e, g + 0.6, 0.3, YEL);
    lado[0] === 'v' ? wall(a, m[1], b, m[1]) : wall(m[0], a, m[0], b); };
  for (const [l, a, b] of [['v0', 10.6, 31.8], ['v0', 42.4, 63.6], ['v0', 74.2, L], ['v1', 0, 31.8], ['v1', 42.4, 63.6], ['v1', 74.2, L], ['u0', 0, 22.4], ['u0', 44.8, W], ['u1', 0, W]]) mureta(l, a, b);

  // miolo: paredes da rampa, escadas/elevadores e as duas coberturas escuras que aparecem no satélite
  for (const v of [r.v0, r.v1]) { box(far, r.u0, r.u1, v - 0.12, v + 0.12, y0 - 1, top - y0 + (v === r.v0 ? 4 : 3.9), WHT); wall(r.u0, v, r.u1, v); box(near, r.u0, r.u1, v - 0.14, v + 0.14, y0 - 0.1, 0.9, BLK); box(near, r.u0, r.u1, v - 0.14, v + 0.14, y0 + 0.8, 0.3, YEL); }
  box(far, r.u1 - 0.2, r.u1, r.v0, r.v1, y0 - 1, F + 0.7, WHT); wall(r.u1, r.v0, r.u1, r.v1, 0);           // vão sob a primeira rampa
  box(far, core.u0, core.u1, r.v1, core.v1, y0 - 1, top - y0 + 4.9, WHT); wall(core.u0, r.v1, core.u0, core.v1); wall(core.u0, core.v1, core.u1, core.v1); wall(core.u1, core.v1, core.u1, r.v1);
  box(far, core.u0, r.u0, core.v0 - 0.12, core.v0 + 0.12, y0 - 1, top - y0 + 4.9, WHT); wall(core.u0, core.v0, r.u0, core.v0);
  box(far, core.u0 - 0.12, core.u0 + 0.12, core.v0, r.v1, top, 3.9, WHT); wall(core.u0, core.v0, core.u0, r.v1, N); wall(r.u0, r.v0, r.u0, r.v1, N);
  box(far, core.u0 - 0.3, core.u1 + 0.3, core.v0 - 0.3, core.v1 + 0.3, top + 3.9, 0.35, 0x55565c);
  box(far, core.u1, r.u1 + 0.3, r.v0 - 0.3, r.v1 + 0.3, top + 3.0, 0.3, 0x55565c);
  for (let k = 0; k <= N; k++) for (const u of [48, 52]) box(near, u, u + 1.8, core.v1, core.v1 + 0.08, (k ? Y(k) : y0), 2.2, 0x8fa3ad);       // portas dos elevadores

  // vagas em fileiras duplas entre os corredores, colunas internas, lâmpadas e setas
  const noMiolo = (u0, u1, v0, v1, k) => u1 > core.u0 - (k < N ? 6.5 : 0.2) && u0 < r.u1 + 2.5 && v1 > core.v0 - 0.4 && v0 < core.v1 + 0.4 && !(u0 > r.u1 + 2.5) && !(u0 > core.u1 && v0 > r.v1 + 0.3);
  const seta = (u, v, y, ao, s) => { const l = (a0, a1, b0, b1) => ao ? box(near, u + Math.min(a0 * s, a1 * s), u + Math.max(a0 * s, a1 * s), v + b0, v + b1, y, 0.03, PIN) : box(near, u + b0, u + b1, v + Math.min(a0 * s, a1 * s), v + Math.max(a0 * s, a1 * s), y, 0.03, PIN);
    l(-1.6, 0.6, -0.1, 0.1); for (let i = 0; i < 5; i++) l(0.6 + i * 0.22, 0.82 + i * 0.22, -0.5 + i * 0.1, 0.5 - i * 0.1); };
  for (let k = 0; k <= N; k++) {
    const y = (u, v) => k ? Y(k) + 0.005 : world.height(...xzG(u, v)) + 0.36;
    for (let c = 12.5, i = 0; c < L - 5; c += 16, i++) {
      for (const [a, b] of [[0.6, 8.6], [15.4, 43], [49.8, 55.4]]) {
        const n = Math.floor((b - a) / 2.5), w = (b - a) / n;
        for (let j = 0; j <= n; j++) { const v = a + j * w; for (const s of [-1, 1]) { const u0 = s < 0 ? c - 5 : c, u1 = u0 + 5; if (!noMiolo(u0, u1, v - 0.1, v + 0.1, k)) box(near, u0, u1, v - 0.06, v + 0.06, y(c, v), 0.02, PIN); } }
        for (let j = 0; j < n; j++) if (!noMiolo(c - 5, c + 5, a + j * w, a + (j + 1) * w, k)) box(near, c - 0.06, c + 0.06, a + j * w, a + (j + 1) * w, y(c, a + j * w), 0.02, PIN);
        if (k < N) for (const v of b - a > 20 ? [a, a + 13.8, b] : [b < 20 ? b : a]) if (!noMiolo(c - 0.4, c + 0.4, v - 0.4, v + 0.4, k)) {
          const g = k ? Y(k) : world.height(...xzG(c, v)) + 0.3, h = Y(k + 1) - 0.3 - g;
          box(near, c - 0.3, c + 0.3, v - 0.3, v + 0.3, g, h, WHT); box(near, c - 0.32, c + 0.32, v - 0.32, v + 0.32, g, 0.9, BLK); box(near, c - 0.32, c + 0.32, v - 0.32, v + 0.32, g + 0.9, 0.35, YEL);
          box(near, c - 0.8, c + 0.8, v - 0.3, v + 0.3, g + h - 0.45, 0.45, WHT);
          for (const d of [-0.3, 0.3]) { wall(c - 0.3, v + d, c + 0.3, v + d, k); wall(c + d, v - 0.3, c + d, v + 0.3, k); }
        }
      }
    }
    for (let u = 20.5, i = 0; u < L - 4; u += 16, i++) for (const v of [20, 37, 52.5]) if (!noMiolo(u - 3, u + 3, v - 2, v + 2, k)) seta(u, v, y(u, v), false, i % 2 ? 1 : -1);
    for (const u of [28, 60, 92]) { seta(u, 12, y(u, 12), true, 1); seta(u, 46.4, y(u, 46.4), true, -1); }
    if (k < N) { for (let u = 4.5; u < L; u += 16) for (let v = 4; v < W; v += 12) if (!noMiolo(u - 1, u + 1, v - 2, v + 2, k)) box(near, u - 0.12, u + 0.12, v - 1.2, v + 1.2, Y(k + 1) - 0.5, 0.1, 0xfffde8); }
    else for (const [u, v] of [[12.5, 28], [12.5, 8], [92.5, 8], [92.5, 48], [28.5, 48]]) { near.cyl(at(u, v, top), 0.09, 7, 0xb9bdc0); box(near, u - 1.1, u + 1.1, v - 0.15, v + 0.15, top + 7, 0.12, 0xe8eaea); }   // postes do teto
  }
  // piso de concreto do térreo, acompanhando o chão do pátio
  const geo = new THREE.PlaneGeometry(L, W, 26, 14), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const [x, z] = xzG(p.getX(i) + L / 2, p.getY(i) + W / 2); p.setXYZ(i, x, world.height(x, z) + 0.34, z); }
  geo.computeVertexNormals(); if (geo.attributes.normal.getY(0) < 0) { const q = geo.index.array; for (let i = 0; i < q.length; i += 3) [q[i], q[i + 1]] = [q[i + 1], q[i]]; geo.computeVertexNormals(); }
  const chao = new THREE.Mesh(geo, toon({ color: CON })); chao.receiveShadow = true;
  const c = xzG(L / 2, W / 2);
  scene.add(far.done(), chao, perto(near.done(), c[0], top, c[1], 380));
  // placa sobre a saída do pátio
  const s = new THREE.Group(), q = xzG(-0.4, 33.6); H.sign(s, 'SAÍDA DE VEÍCULOS', 9, 0.8, '#f1eee7', '#3a3a3e', q[0], Y(1) - 0.2, q[1], Math.atan2(-G.ux, -G.uz)); scene.add(perto(s, q[0], y0, q[1], 250));
}
export function perto(g, x, y, z, d) { const l = new THREE.LOD(); l.position.set(x, y, z); g.position.set(-x, -y, -z); l.addLevel(g, 0); l.addLevel(new THREE.Object3D(), d); return l; }

// ---------------------------------------------------------------- fachadas: frente em (x,z) olhando para o rumo da normal
export function frente(P, S, world, x, z, nx, nz) {
  const l = Math.hypot(nx, nz); nx /= l; nz /= l; const tx = nz, tz = -nx, y0 = world.height(x + nx * 2, z + nz * 2) + 0.3;   // tangente: direita de quem olha a fachada
  const at = (a, y, d) => [x + tx * a + nx * d, y0 + y, z + tz * a + nz * d];
  return {
    b: (a, y, d, w, h, t, hex) => P.box(at(a, y, d), [tx, 0, tz], [nx, 0, nz], w / 2, h, t / 2, hex),
    c: (a, y, d, r, h, hex) => P.cyl(at(a, y, d), r, h, hex),
    s: (txt, a, y, d, w, h, bg, fg) => H.sign(S, txt, w, h, bg, fg, ...at(a, y, d), Math.atan2(nx, nz)),
    solido: (a, w, d0, d1) => { const q = [[a - w / 2, d0], [a + w / 2, d0], [a + w / 2, d1], [a - w / 2, d1]].map(([i, d]) => { const p = at(i, 0, d); return [p[0], p[2]]; }); for (let i = 0; i < 4; i++) world.addStaticWall(...q[i], ...q[(i + 1) % 4]); },
  };
}
export const RED = 0xc8232c, GLASS = 0x5fa8d0, GRAF = 0x3a3b40;
export function portas(f, a, w, h, d = 0.15) { f.b(a, 0, d, w, h, 0.2, GLASS); for (let i = 0; i <= Math.round(w / 2); i++) f.b(a - w / 2 + i * w / Math.round(w / 2), 0, d + 0.12, 0.12, h, 0.1, 0x4a4d52); f.b(a, h, d + 0.1, w + 0.4, 0.3, 0.4, 0x4a4d52); }
// CenterVale: duas torres cinza, grade de brises brancos, o "C" vermelho, letreiro sobre as portas
function porticoCV(f) {
  for (const a of [-7.2, 7.2]) { f.b(a, 0, 1.2, 4, 14.5, 2.6, 0xd4d3d0); f.solido(a, 4, 0, 2.5); }
  for (let i = 0; i < 15; i++) f.b(0, 5.8 + i * 0.75, 1.6 + Math.sin(i / 14 * Math.PI) * 0.7, 10.6, 0.22, 0.5, 0xf6f5f1);
  for (const a of [-4.6, 0, 4.6]) f.b(a, 4.4, 1.1, 0.25, 12.4, 0.25, 0xbfc1c3);
  f.b(0, 4.1, 2.6, 11, 0.4, 5, 0xbfc1c3); portas(f, 0, 10, 4);
  for (const [a, y, w, h] of [[0.1, 14.1, 2, 0.6], [-0.95, 13.6, 0.8, 0.7], [-1.3, 12.5, 0.7, 1.3], [-0.95, 12, 0.8, 0.7], [0.1, 11.6, 2, 0.6], [0.7, 13, 1.1, 0.45]]) f.b(a, y, 2.9, w, h, 0.3, RED);
  f.s('CENTERVALE', 0, 5.15, 5.2, 9, 1.3, '#f6f5f1', '#26262a'); f.s('SHOPPING', 1.4, 4.2, 5.21, 5.6, 0.6, '#f6f5f1', '#c8232c');
}
function centervale(P, S, w) {
  const F = (x, z, a, b) => frente(P, S, w, x, z, a, b), n = [1, 1];
  porticoCV(F(-89.4, 101.6, ...n)); porticoCV(F(-44.5, 56.5, ...n));
  { const [x, z] = xzG(77.4, -14); porticoCV(F(x, z, -G.ux, -G.uz)); }                       // entradas do pátio dos fundos
  { const [x, z] = xzG(20, -74.6); porticoCV(F(x, z, G.vx, G.vz)); }
  const v = F(-44.5, 56.5, ...n);                                                                   // âncoras na parede da avenida
  [['C&A', 17, 4], ['RENNER', 30, 7.5], ['ZARA', 43.5, 6.5], ['RIACHUELO', 57, 8.5]].forEach(([t, a, l]) => v.s(t, a, 8.6, 0.25, l, 1.5, '#e4d9c6', '#26262a'));
  const e = F(-89.4, 101.6, ...n); for (const a of [16, 27]) { e.b(a, 5.6, 0.2, 9.5, 4, 0.15, 0xf4f3f0); for (const k of [0, 1, 2]) e.b(a - 2.6, 6.2 + k * 1.05, 0.32, 2.6 - k * 0.5, 0.5, 0.1, RED); }
  { const t = F(-70, 109, ...n); t.b(0, 0, 0, 2.4, 15, 0.7, RED); t.solido(0, 2.4, -0.4, 0.4); 'CINEMARK'.split('').forEach((c, i) => t.s(c, 0, 13.2 - i * 1.45, 0.37, 1.4, 1.4, '#c8232c', '#ffffff')); }
  { const t = F(-18, 50.6, ...n); t.c(0, 0, 0, 0.45, 13, 0x8d9196); t.b(0, 11.6, 0, 6, 3.4, 0.7, GRAF); t.s('C&A', 0, 13.3, 0.37, 4.6, 2.2, '#3a3b40', '#ffffff'); t.solido(0, 0.9, -0.45, 0.45); }
  { const t = F(36.8, -17.3, 0.75, 0.66); t.b(0, 1, 0.5, 2.6, 12.5, 0.5, RED); 'CENTERVALE'.split('').forEach((c, i) => t.s(c, 0, 12.4 - i * 1.13, 0.77, 1.1, 1.1, '#c8232c', '#ffffff')); }
  for (let v0 = -71; v0 <= -29; v0 += 8.4) { const [x, z] = xzG(55.6, v0), m = F(x, z, -G.ux, -G.uz); m.b(0, 0, 0.1, 0.45, 14.2, 0.45, 0xf7f5f0); }   // mastros do bloco de canto
  { const [x, z] = xzG(56, -50), m = F(x, z, -G.ux, -G.uz); m.b(4, 0.8, 0.2, 9, 3, 0.15, 0xe9c9a8); m.b(-9, 0.8, 0.2, 7, 3, 0.15, 0xc9b6d6); }
}
function valesul(P, S, w) {
  const F = (x, z, a, b) => frente(P, S, w, x, z, a, b);
  { const f = F(-1430.5, 1858, -1, -0.022); f.b(0, 0, 0.6, 30, 10.5, 1, GLASS); for (let i = -10; i <= 10; i++) f.b(i * 1.5, 0, 1.15, 0.12, 10.5, 0.12, 0xe8edf0); for (const y of [3.4, 6.8, 10.3]) f.b(0, y, 1.15, 30, 0.2, 0.14, 0xe8edf0);
    for (let i = -7; i <= 7; i++) f.b(i * 2, 4.2, 4.4 + Math.cos(i / 7 * 1.45) * 2.6, 2.05, 0.9, 6.6, 0xf6f5f1);                                                                  // marquise curva branca
    for (const a of [-12, -4, 4, 12]) { f.c(a, 0, 6.4, 0.35, 4.3, 0xf6f5f1); f.solido(a, 0.7, 6.05, 6.75); } portas(f, 0, 9, 3, 1.3);
    for (const [a, y, l] of [[0, 9.3, 0.9], [-0.8, 8.7, 0.8], [0.8, 8.7, 0.8], [0, 8.2, 1.7]]) f.b(a, y, 1.6, l, 0.7, 0.2, RED); f.s('VALE SUL', 0, 7.2, 1.72, 8, 1.5, '#5fa8d0', '#ffffff'); }
  { const f = F(-1049.3, 1883.3, 1, -1); const L = 41;                                          // frente da Av. Cidade Jardim: 3 pavimentos, base laranja, vidro no meio
    f.b(24.5, 0, 0.1, L, 15.5, 1.4, 0xf7f1e2); f.b(24.5, 15.5, 0.6, L + 1, 0.6, 1.4, 0xffffff); f.b(24.5, 10.2, 0.7, L, 0.4, 0.6, 0xffffff);
    for (let i = 0; i < 9; i++) { const a = 24.5 + (i - 4) * 4.6; if (i > 2 && i < 6) continue; f.b(a, 0, 0.9, 3.4, 5.4, 0.3, i % 2 ? 0xf0b23c : 0xe8842c); for (const y of [6.4, 11.4]) for (const d of [-0.9, 0.9]) f.b(a + d, y, 0.85, 1.15, 2, 0.12, GLASS); f.b(a + 2.3, 0, 1, 0.9, 15.5, 0.6, 0xfffaf0); }
    f.b(24.5, 0, 1, 8, 15, 0.6, 0x3f86b4); for (let i = -2; i <= 2; i++) f.b(24.5 + i * 2, 0, 1.35, 0.14, 15, 0.12, 0xe8edf0); for (const y of [4, 8, 12]) f.b(24.5, y, 1.35, 8, 0.16, 0.12, 0xe8edf0); portas(f, 24.5, 7, 3.2, 1.45); f.solido(24.5, L, 0, 1.2); }
  { const f = F(-1410, 1901.2, -0.05, 1); f.s('VALE SUL', 0, 7, 0.2, 5, 1.6, '#c8232c', '#ffffff'); }                                                                                 // placa vinho da ponta oeste
  // claraboias do teto (satélite)
  const y = 598.9 + 12.05, sk = (x, z, a, b, h = 0.9) => P.box([x, y, z], [1, 0, 0], [0, 0, 1], a / 2, h, b / 2, 0x4c6678);
  for (const [x, z, a, b] of [[-1352, 1814, 20, 10], [-1257, 1815, 27, 8], [-1195, 1824, 26, 7], [-1360, 1884, 18, 6], [-1214, 1892, 26, 9], [-1215, 1932, 27, 9]]) sk(x, z, a, b);
  for (const [x, z] of [[-1321, 1813], [-1321, 1838], [-1321, 1852], [-1321, 1868], [-1321, 1885], [-1278, 1886], [-1278, 1898], [-1214, 1910], [-1376, 1850], [-1284, 1796]]) for (const [l, h] of [[8, 0.6], [5.5, 1.3], [3, 2], [1, 2.6]]) sk(x, z, l, l, h);
  for (let i = -6; i <= 6; i++) { const q = Math.sqrt(1 - (i / 6.5) ** 2); P.box([-1174, y, 1908 + i * 2], [1, 0, 0], [0, 0, 1], 8.5 * q, 1, 1, 0xf2f0ea); P.box([-1174, y, 1908 + i * 2], [1, 0, 0], [0, 0, 1], 5.5 * q, 1.7, 1, 0x4c6678); }   // oval da praça central
}
function colinas(P, S, w) {
  const F = (x, z, a, b) => frente(P, S, w, x, z, a, b);
  const f = F(-2885, 475, 0.735, -0.68);                                                         // torre de vidro com laterais avermelhadas, cubo escuro em losango e pórtico vermelho
  f.b(0, 0, 1.4, 9, 19, 2.8, 0x6fa9c4); for (const a of [-5.3, 5.3]) f.b(a, 0, 1.4, 1.7, 18.5, 3.2, 0xcf957c); for (let i = -2; i <= 2; i++) f.b(i * 1.9, 4, 2.86, 0.12, 15, 0.1, 0x46525c); for (let i = 0; i < 6; i++) f.b(0, 4.5 + i * 2.5, 2.86, 9, 0.12, 0.1, 0x46525c);
  for (let i = -6; i <= 6; i++) f.b(0, 19.4 + i * 0.42, 1.7, 5.4 - Math.abs(i) * 0.78, 0.43, 3, GRAF);
  for (const a of [-6.4, -3.4, 3.4]) { f.b(a, 0, 8.6, 0.6, 4, 0.6, RED); f.solido(a, 0.6, 8.3, 8.9); } for (let i = -7; i <= 7; i++) f.b(i, 4 + (7 - Math.abs(i)) * 0.18, 5.6, 1.02, 0.7, 7, RED); portas(f, 0, 6.5, 3.4, 2.9); f.s('COLINAS SHOPPING', 0, 4.95, 9.15, 6.5, 0.7, '#c8232c', '#ffffff');
  f.solido(0, 12, 0, 3);
  F(-2912, 405, 0.715, -0.7).s('CINEMARK', 0, 8.4, 0.25, 11, 1.9, '#f1ece0', '#c8232c');
  P.box([-2872, 641.6, 571], [0.72, 0, 0.69], [-0.69, 0, 0.72], 11, 0.6, 11, 0x3d74b8); for (const [a, l, m] of [[-2.5, 0.5, 4], [2.5, 0.5, 4], [0, 2.5, 0.5]]) P.box([-2872 + 0.72 * a, 642.2, 571 + 0.69 * a], [0.72, 0, 0.69], [-0.69, 0, 0.72], l, 0.05, m, 0xffffff);   // heliponto da torre
}
function oriente(P, S, w) {
  const f = frente(P, S, w, -1617.4, 4063, 1, -0.02);                                             // testeira vermelha com o letreiro branco; Shibata azul ao lado
  f.b(0, 5.2, 1.8, 52, 6.2, 3.6, RED); f.b(0, 0, 0.3, 50, 5.2, 0.5, 0xf1ece0); for (let i = -4; i <= 4; i++) { f.b(i * 6, 0, 3, 1, 5.2, 1, 0xf6f4ee); f.solido(i * 6, 1, 2.5, 3.5); } portas(f, 0, 11, 4, 0.6);
  f.s('SHOPPING', -3, 9.6, 3.68, 8, 1.2, '#c8232c', '#ffffff'); f.s('JARDIM ORIENTE', 0, 7.9, 3.68, 17, 2.1, '#c8232c', '#ffffff');
  for (const [a, y, l] of [[-1, 10.6, 3.2], [0.8, 10.9, 1.4], [-2.4, 10.95, 1.2]]) f.b(a + 5.5, y - 0.9, 3.72, l, 0.35, 0.12, 0xffffff);
  const s = frente(P, S, w, -1631.5, 4122.1, 1, -0.05); s.b(0, 5, 0.6, 26, 4.2, 1.2, 0xf4f3ee); s.s('SHIBATA', 0, 7.1, 1.25, 15, 2.6, '#f4f3ee', '#1c4fa0'); portas(s, 0, 9, 3.6);
}
function centro(P, S, w) {
  const f = frente(P, S, w, -602.3, -1751.4, -0.203, -0.982);                                       // Rua Rubião Júnior: faixa vermelha e marquise branca
  f.b(0, 5.2, 0.5, 31, 2.6, 0.9, RED); f.s('SHOPPING CENTRO', 0, 6.5, 0.98, 15, 1.7, '#c8232c', '#ffffff'); f.b(0, 4.3, 1.6, 30, 0.25, 3.2, 0xf4f3f0); for (let i = -7; i <= 7; i++) f.b(i * 2, 4.55, 1.6, 0.12, 0.45, 3.2, 0xdfe0e0);
  for (const a of [-12, -6, 0, 6, 12]) f.b(a, 0, 0.3, 0.9, 4.3, 0.6, 0xcdb79a); portas(f, 0, 5, 3.4); portas(f, -9, 4.6, 3.2); f.b(9, 0, 0.2, 5, 3.4, 0.3, 0x8c1f22);
}
function faro(P, S, w) {
  const f = frente(P, S, w, -494.4, -2037.1, 0.965, -0.26);                                         // Rua Vilaça: pórtico grafite entre duas faixas de vidro
  f.b(0, 0, 0.5, 9, 7.8, 1, GRAF); f.s('FARO', 0, 6.4, 1.02, 3.8, 1.3, '#3a3b40', '#ffffff'); f.s('SHOPPING', 0, 5.4, 1.02, 5, 0.7, '#3a3b40', '#ffffff'); f.b(0, 3.7, 1.8, 8, 0.18, 2.4, 0x2d2e33); portas(f, 0, 5.5, 3.3, 1.1);
  for (const a of [-8.8, 8.8]) { f.b(a, 4.4, 0.3, 8.4, 2.4, 0.5, 0x7fa9c0); f.b(a, 6.8, 0.4, 8.6, 0.9, 0.7, 0x77797f); f.b(a, 0.9, 0.25, 7, 2.7, 0.3, 0x38505e); for (const d of [-2.1, 0, 2.1]) f.b(a + d, 4.4, 0.58, 0.12, 2.4, 0.1, 0x55575c); }
}
function esplanada(P, S, w) {
  const f = frente(P, S, w, -1893.6, -326, 0.742, 0.67), BR = 0xb79a7c;                            // Av. São João: térreo bege, pórtico de tijolinho, mesas com toldo preto
  f.b(0, 0, 0.6, 8, 7.4, 1.4, BR); f.b(0, 0, 1.35, 5, 4.8, 0.1, GRAF); portas(f, 0, 4.4, 4.2, 1.45); f.b(0, 6, 1.36, 1.6, 0.35, 0.1, 0x7a2c2c); f.b(-0.3, 6.5, 1.36, 1.2, 0.3, 0.1, 0x7a2c2c);
  for (const a of [-11.5, 11.5]) { f.b(a, 0, 0.15, 14, 3.4, 0.3, 0x46545c); f.b(a, 3.4, 0.4, 15, 0.9, 0.8, 0x4c4a47); f.b(a, 4.3, 0.5, 15, 2.2, 1, 0xe9e1d2); }
  f.s('ESPLANADA', -10, 5.75, 1.03, 6.4, 0.85, '#e9e1d2', '#4a4642'); f.s('SHOPPING', -10, 4.95, 1.03, 5.6, 0.5, '#e9e1d2', '#4a4642');
  f.b(-11.5, 2.9, 2.6, 11, 0.15, 3.6, 0x2b2c30); for (const a of [-16.8, -11.5, -6.2]) f.b(a, 0, 4.2, 0.12, 2.9, 0.12, 0x2b2c30);
}
function madrid(P, S, w) {
  const f = frente(P, S, w, -6203, 445.6, -0.716, -0.698), T = 0xc9713f;                             // pórtico de tijolo à vista, resto grafite com vidro
  for (const a of [-3.9, 3.9]) { f.b(a, 0, 2, 1.7, 9.4, 4, T); f.solido(a, 1.7, 0, 4); } f.b(0, 7, 2, 9.5, 2.6, 4, T); f.b(0, 3.7, 2, 6.2, 0.9, 4, T); f.b(0, 0, 0.1, 6, 7, 0.2, 0x56748a);
  f.s('Madrid', 1.2, 8.7, 4.03, 4.2, 1, '#c9713f', '#ffffff'); f.s('Open Mall', 1.4, 7.8, 4.03, 4, 0.7, '#c9713f', '#ffffff'); f.b(-2.6, 7.7, 4.08, 1, 1.3, 0.1, 0xd43a4a); f.b(-1.7, 7.7, 4.08, 0.7, 1.1, 0.1, 0xf2b632); f.b(-3.4, 7.6, 4.08, 0.6, 1, 0.1, 0x3f7fc0);
  f.b(-13, 6.2, 1, 17, 2.2, 2, 0x33363b); for (const a of [-20.5, -13, -6]) f.b(a, 0, 1, 1.4, 6.2, 1.8, 0x33363b);
}

export function addShoppings(scene, world) {
  garagem(scene, world);
  for (const [fn, x, y, z] of [[centervale, -80, 605, 20], [valesul, -1220, 606, 1880], [colinas, -2900, 590, 480], [oriente, -1620, 620, 4080], [centro, -602, 605, -1752], [faro, -495, 604, -2037], [esplanada, -1893, 604, -326], [madrid, -6203, 566, 446]]) {
    const P = parts(), S = new THREE.Group(); fn(P, S, world); S.add(P.done()); scene.add(perto(S, x, y, z, 1300));
  }
}
