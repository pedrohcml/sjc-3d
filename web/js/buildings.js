// Prédios: paredes com janelas inteiras por vão (materials.js pinta), beiral, platibanda, e detalhes 3D só perto do jogador
// (sacadas, caixas d'água, antenas, aquecedor solar, cumeeiras, condensadoras).
import * as THREE from './three.js';
import { share } from './pack.js';
import { toon } from './materials.js';

// kinds: 0 casa, 1 apto, 2 comércio, 3 indústria, 4 edícula, 5 institucional | 6 laje, 7 telhado cerâmico, 8 muro, 9 grade, 10 liso, 11 telha metálica
const PAL = [
  [0xfaf3e3, 0xffe2a0, 0xffcfa3, 0xcfe8c0, 0xbfe0f0, 0xf6c48c, 0xe28a62, 0xd8d4c8, 0xfff0a0, 0x9fd3b0, 0xf4b6a8],
  [0xf8f4ea, 0xf2ead8, 0xeee4d2, 0xfbfaf4, 0xe6d6bc, 0xdcbf9a, 0xc07f58, 0xe6eef4, 0xf6ecd6],
  [0xfbfaf2, 0xf4d68c, 0xc4e2f6, 0xf6b57e, 0xbfe0ac, 0xb0c8de, 0xffd048],
  [0xdfe5e8, 0xc8d4dc, 0xf0efe6, 0xb4cade, 0x9cbad0],
  [0xe6dcc6, 0xccbfa8, 0xf0e8d6],
  [0xf2e8cc, 0xe4d2a4, 0xd2e2ec],
  [], [],
  [0xefe9dc], [0x2b2b2b],            // 8 muro, 9 grade (cor vem do Street View)
];
const PARAPET = [0.45, 0.95, 0.8, 0.6, 0, 0.6], TILE = [0xd9663a, 0xcc5a33, 0xe27846, 0xbf5030], telha = seed => seed >= 9e5 ? 0x5a5550 : TILE[seed % 4];     // semente 900000 em diante: telhado escuro das réplicas
const col = new THREE.Color();

function writer() {
  const P = [], N = [], C = [], F = [], K = [], D = [];
  const push = (x, y, z, nx, ny, nz, fu, fv, k, h = 0, L = 0) => { P.push(x, y, z); N.push(nx, ny, nz); C.push(col.r, col.g, col.b); F.push(fu, fv); K.push(k); D.push(h, L); };
  // quadrilátero a,b,c,d com a frente virada para n
  const quad = (a, b, c, d, n, k, f = [[0, 0], [0, 0], [0, 0], [0, 0]], h = 0, L = 0) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const ok = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] > 0, q = [a, b, c, d];
    for (const o of ok ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) push(...q[o], ...n, ...f[o], k, h, L);
  };
  const tri = (a, b, c, k, fa, fb, fc) => {        // garante normal com y>=0 (tetos)
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (ny < 0) { [b, c] = [c, b]; [fb, fc] = [fc, fb]; nx = -nx; ny = -ny; nz = -nz; }
    const l = Math.hypot(nx, ny, nz) || 1;
    push(...a, nx / l, ny / l, nz / l, ...fa, k); push(...b, nx / l, ny / l, nz / l, ...fb, k); push(...c, nx / l, ny / l, nz / l, ...fc, k);
  };
  const done = () => {
    const g = new THREE.BufferGeometry();
    for (const [n, a, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['fac', F, 2], ['kind', K, 1], ['dim', D, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    return g;
  };
  return { quad, tri, done };
}

// peças 3D dos detalhes: caixa e cilindro unitários instanciados (montar triângulo a triângulo travava o jogo ~300 ms por chunk)
const UBOX = share('ubox', new THREE.BoxGeometry(2, 1, 2).translate(0, 0.5, 0)), UCYL = share('ucyl', new THREE.CylinderGeometry(1, 1, 1, 12).translate(0, 0.5, 0)), partMat = share('partMat', toon());
export function parts() {
  const B = [[], []], C = [[], []];
  const put = (k, c, u, up, w, hex) => {
    const d = u[0] * (up[1] * w[2] - up[2] * w[1]) - up[0] * (u[1] * w[2] - u[2] * w[1]) + w[0] * (u[1] * up[2] - u[2] * up[1]) < 0 ? -1 : 1;   // base destra: face para fora
    B[k].push(u[0] * d, u[1] * d, u[2] * d, 0, ...up, 0, ...w, 0, ...c, 1); col.setHex(hex); C[k].push(col.r, col.g, col.b);
  };
  // caixa: centro da base c, eixos u e w unitários, meias medidas hu/hw, altura h; up = eixo vertical dela
  const box = (c, u, w, hu, h, hw, hex, up = [0, 1, 0]) => put(0, c, [u[0] * hu, u[1] * hu, u[2] * hu], [up[0] * h, up[1] * h, up[2] * h], [w[0] * hw, w[1] * hw, w[2] * hw], hex);
  const cyl = (c, r, h, hex) => put(1, c, [r, 0, 0], [0, h, 0], [0, 0, r], hex);
  const done = () => {
    const g = new THREE.Group();
    [UBOX, UCYL].forEach((geo, k) => { const n = B[k].length / 16; if (!n) return;
      const m = new THREE.InstancedMesh(geo, partMat, n); m.instanceMatrix.array.set(B[k]); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(C[k]), 3);
      m.castShadow = m.receiveShadow = true; g.add(m); });
    return g;
  };
  return { box, cyl, done };
}

const winding = ring => { let a = 0; const n = ring.length / 2; for (let i = 0; i < n; i++) a += ring[i * 2] * ring[(i + 1) % n * 2 + 1] - ring[(i + 1) % n * 2] * ring[i * 2 + 1]; return a > 0 ? 1 : -1; };
function walls(ring) {                              // arestas com normal externa
  const n = ring.length / 2, sgn = winding(ring), o = [];
  for (let i = 0; i < n; i++) {
    const ax = ring[i * 2], az = ring[i * 2 + 1], bx = ring[(i + 1) % n * 2], bz = ring[(i + 1) % n * 2 + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    if (L >= 0.05) o.push({ ax, az, bx, bz, L, tx: dx / L, tz: dz / L, nx: sgn * dz / L, nz: -sgn * dx / L });
  }
  return o;
}
function hipShape(ring, top, over = 0) {            // retângulo -> cantos (com beiral), cumeeira
  const p = [0, 1, 2, 3].map(i => [ring[i * 2], ring[i * 2 + 1]]);
  const e0 = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), e1 = Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]);
  const [A, B] = e0 >= e1 ? [p[0], p[1]] : [p[1], p[2]], Ll = Math.max(e0, e1), Ss = Math.min(e0, e1);
  const ux = (B[0] - A[0]) / Ll, uz = (B[1] - A[1]) / Ll, cx = (p[0][0] + p[2][0]) / 2, cz = (p[0][1] + p[2][1]) / 2;
  const half = Math.max(Ll / 2 - Ss / 2, 0), rh = Ss * 0.27, R = [[cx - ux * half, top + rh, cz - uz * half], [cx + ux * half, top + rh, cz + uz * half]];
  const out = p.map(([x, z]) => { const a = (x - cx) * ux + (z - cz) * uz, b = -(x - cx) * uz + (z - cz) * ux, sa = Math.sign(a) * over, sb = Math.sign(b) * over; return [x + ux * sa - uz * sb, z + uz * sa + ux * sb]; });
  return { p, out, R, ux, uz, cx, cz, half, rh, Ss, near: q => Math.hypot(q[0] - R[0][0], q[1] - R[0][2]) <= Math.hypot(q[0] - R[1][0], q[1] - R[1][2]) ? 0 : 1 };
}
const isHip = (kind, hip, ring) => hip && ring.length === 8;

export function buildBuildings(list, grid, addEdge) {
  const { quad, tri, done } = writer(), UP = [0, 1, 0], DN = [0, -1, 0];
  for (const [kind, base, h, hip, seed, ring, wall, fund, incl] of list) {
    const top = base + h, pal = PAL[kind], W = walls(ring), hp = isHip(kind, hip, ring), k = kind + seed * 0.001;
    const ph = kind < 6 && !hp ? PARAPET[kind] : 0, bb = kind >= 8 ? base : base - (fund ?? 3);   // fundação: parede desce abaixo do chão em terreno inclinado
    const body = wall ?? pal[(seed % 100) % pal.length];
    const dy = (x, z, k) => { if (incl) for (let i = 0; i < 4; i++) if (ring[i * 2] === x && ring[i * 2 + 1] === z) return incl[i * 2 + k]; return 0; };   // muro em ladeira: base e topo de cada canto (tools/muros.py)
    col.setHex(body);
    for (const { ax, az, bx, bz, L, nx, nz } of W) {
      quad([ax, bb + dy(ax, az, 0), az], [bx, bb + dy(bx, bz, 0), bz], [bx, top + ph + dy(bx, bz, 1), bz], [ax, top + ph + dy(ax, az, 1), az], [nx, 0, nz], k, [[0, bb - base], [L, bb - base], [L, h + ph], [0, h + ph]], h, L);
      if (kind !== 10 && !(fund < 0)) addEdge(grid, ax, az, bx, bz);    // 10: cobertura, faixa e poste de loja, sem colisão; fundação negativa: bloco suspenso
    }
    if (hp) {
      const E = 0.45, S = hipShape(ring, top, E), yb = top - S.rh / (S.Ss / 2) * E, yf = yb - 0.16;
      for (let i = 0; i < 4; i++) {
        const a = S.out[i], b = S.out[(i + 1) % 4], pa = S.p[i], pb = S.p[(i + 1) % 4], ra = S.near(S.p[i]), rb = S.near(S.p[(i + 1) % 4]);
        const A3 = [a[0], yb, a[1]], B3 = [b[0], yb, b[1]], ex = b[0] - a[0], ez = b[1] - a[1], el = Math.hypot(ex, ez) || 1;
        const f = q => { const t = ((q[0] - a[0]) * ex + (q[2] - a[1]) * ez) / el; return [t, Math.hypot(q[0] - (a[0] + ex * t / el), q[2] - (a[1] + ez * t / el))]; };
        col.setHex(telha(seed));
        tri(A3, B3, S.R[rb], 7, f(A3), f(B3), f(S.R[rb]));
        if (ra !== rb) tri(A3, S.R[rb], S.R[ra], 7, f(A3), f(S.R[rb]), f(S.R[ra]));
        const mx = (a[0] + b[0]) / 2 - S.cx, mz = (a[1] + b[1]) / 2 - S.cz, s = (ez * mx - ex * mz) > 0 ? 1 : -1;
        col.setHex(0xfaf0da);
        quad([a[0], yf, a[1]], [b[0], yf, b[1]], B3, A3, [s * ez / el, 0, -s * ex / el], 10);          // testeira
        quad([a[0], yf, a[1]], [b[0], yf, b[1]], [pb[0], yf, pb[1]], [pa[0], yf, pa[1]], DN, 10);      // forro do beiral
      }
      continue;
    }
    if (kind >= 8) {                                                    // topo do muro
      if (kind !== 9) for (const [a, b, c] of cap(ring)) { tri(...[a, b, c].map(q => [q[0], top + dy(q[0], q[1], 1), q[1]]), 10, [0, 0], [0, 0], [0, 0]); if (kind === 10) quad([a[0], base, a[1]], [b[0], base, b[1]], [c[0], base, c[1]], [c[0], base, c[1]], DN, 10); }
      continue;
    }
    if (ph && W.length > 2) {                                            // platibanda: rufo claro em cima e face interna
      const n = W.length, T = 0.2, inn = W.map((w, i) => { const v = W[(i + n - 1) % n], d = Math.max(0.35, 1 + v.nx * w.nx + v.nz * w.nz); return [w.ax - (v.nx + w.nx) / d * T, w.az - (v.nz + w.nz) / d * T]; });
      W.forEach((w, i) => { const a = inn[i], b = inn[(i + 1) % n], y = top + ph;
        col.setHex(body).lerp(new THREE.Color(0xffffff), 0.45); quad([w.ax, y, w.az], [w.bx, y, w.bz], [b[0], y, b[1]], [a[0], y, a[1]], UP, 10);
        col.setHex(body).multiplyScalar(0.85); quad([a[0], top, a[1]], [b[0], top, b[1]], [b[0], y, b[1]], [a[0], y, a[1]], [-w.nx, 0, -w.nz], 10); });
    }
    col.setHex(kind === 3 ? 0xc4d4de : kind === 0 || kind === 4 ? 0xb9ab98 : 0xc4bcae);
    for (const [a, b, c] of cap(ring)) tri([a[0], top, a[1]], [b[0], top, b[1]], [c[0], top, c[1]], kind === 3 ? 11 : 6, a, b, c);
  }
  return done();
}
function cap(ring) {
  const pts = []; for (let i = 0; i < ring.length; i += 2) pts.push(new THREE.Vector2(ring[i], ring[i + 1]));
  return THREE.ShapeUtils.triangulateShape(pts, []).map(t => t.map(i => [pts[i].x, pts[i].y]));
}
const inside = (ring, x, z) => { let c = false; const n = ring.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const [xi, zi, xj, zj] = [ring[i * 2], ring[i * 2 + 1], ring[j * 2], ring[j * 2 + 1]]; if (zi > z !== zj > z && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };

export function buildDetails(list) {
  const { box, cyl, done } = parts(), V = (x, y, z) => [x, y, z];
  for (const [kind, base, h, hip, seed, ring] of list) {
    if (kind > 5 || (seed / 100 | 0) >= 5) continue;                    // 5xx/6xx: shopping, sem caixa d'água
    const top = base + h, sd = seed % 100, tr = seed / 100 | 0, W = walls(ring), rn = i => { const s = Math.sin(ring[0] * 12.99 + ring[1] * 78.23 + i * 37.7) * 43758.55; return s - Math.floor(s); };
    if (isHip(kind, hip, ring)) {
      const S = hipShape(ring, top, 0.45), yb = top - S.rh / (S.Ss / 2) * 0.45, hex = telha(seed);
      const rod = (a, b, t, c) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); if (l < 0.3) return; const u = d.map(v => v / l), q = Math.hypot(u[0], u[2]) || 1, w = [-u[2] / q, 0, u[0] / q], up = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]].map(v => -v), s = up[1] < 0 ? -1 : 1;
        box([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.03, (a[2] + b[2]) / 2], u, w, l / 2, t, 0.13, c, up.map(v => v * s)); };
      rod(S.R[0], S.R[1], 0.13, new THREE.Color(hex).multiplyScalar(0.8).getHex());                    // cumeeira e espigões
      S.out.forEach((q, i) => rod([q[0], yb, q[1]], S.R[S.near(S.p[i])], 0.12, new THREE.Color(hex).multiplyScalar(0.8).getHex()));
      if (S.Ss > 5 && rn(1) < 0.4) {                                                                  // aquecedor solar no pano comprido
        const sl = S.rh / (S.Ss / 2), c = 1 / Math.hypot(1, sl), s = rn(2) < 0.5 ? 1 : -1, w = [-S.uz * s * c, -sl * c, S.ux * s * c], up = [-S.uz * s * sl * c, c, S.ux * s * sl * c], m = S.Ss * 0.24;
        const at = V(S.cx - S.uz * s * m, top + S.rh - sl * m + 0.06, S.cz + S.ux * s * m);
        box(at, [S.ux, 0, S.uz], w, 1.5, 0.08, 0.8, 0x1f3f78, up);
        for (const o of [-1, 0, 1]) box([at[0] + S.ux * o, at[1] + 0.05, at[2] + S.uz * o], [S.ux, 0, S.uz], w, 0.03, 0.06, 0.8, 0xe8eef2, up);
      }
      if (rn(3) < 0.5) { const x = S.R[0][0], z = S.R[0][2], y = S.R[0][1]; box(V(x, y, z), [1, 0, 0], [0, 0, 1], 0.025, 1.5, 0.025, 0x6b7076); for (const [d, l] of [[1.45, 0.5], [1.25, 0.4], [1.05, 0.3]]) box(V(x, y + d, z), [S.ux, 0, S.uz], [-S.uz, 0, S.ux], l, 0.03, 0.02, 0x9aa1a8); }   // antena
      continue;
    }
    let cx = 0, cz = 0; const n = ring.length / 2; for (let i = 0; i < n; i++) { cx += ring[i * 2] / n; cz += ring[i * 2 + 1] / n; }
    const r0 = Math.min(...W.map(w => Math.abs((cx - w.ax) * w.nx + (cz - w.az) * w.nz)));          // folga até a borda
    const e = W.reduce((a, b) => b.L > a.L ? b : a, W[0]);
    if (!e) continue;
    const u = [e.tx, 0, e.tz], w = [e.nx, 0, e.nz];
    if (inside(ring, cx, cz) && r0 > 1.2) {
      if (kind === 1 && h > 9) {                                                                       // casa de máquinas, caixa d'água, para-raios
        const a = Math.min(r0 * 0.55, 3.2); box(V(cx, top, cz), u, w, a, 2.6, a * 0.8, 0xeee6d6); box(V(cx, top + 2.6, cz), u, w, a + 0.15, 0.16, a * 0.8 + 0.15, 0xffffff);
        cyl(V(cx, top + 2.76, cz), a * 0.45, 1.5, 0x3f8fd0); box(V(cx + u[0] * a * 0.8, top + 2.7, cz + u[2] * a * 0.8), u, w, 0.04, 3, 0.04, 0xd8dde0);
      } else if (kind === 3) { for (const s of [-0.5, 0, 0.5]) { const p = V(cx + u[0] * r0 * s * 1.4, top, cz + u[2] * r0 * s * 1.4); cyl(p, 0.35, 0.5, 0xb8c4cc); cyl(V(p[0], p[1] + 0.5, p[2]), 0.55, 0.3, 0xd8e2e8); } }   // exaustores
      else if (kind !== 4 || rn(4) < 0.35) {
        const p = V(cx + u[0] * r0 * 0.35, top, cz + u[2] * r0 * 0.35);
        if (rn(5) < 0.75) { box(p, u, w, 0.75, 0.5, 0.75, 0xd9cfbd); cyl(V(p[0], top + 0.5, p[2]), 0.6, 0.85, 0x3f8fd0); cyl(V(p[0], top + 1.35, p[2]), 0.66, 0.1, 0x2f75b0); }                                  // caixa d'água azul
        if (kind !== 4 && rn(6) < 0.6) { const q = V(cx - u[0] * r0 * 0.4, top, cz - u[2] * r0 * 0.4); box(q, u, w, 0.45, 0.65, 0.2, 0xf0f2f2); box(V(q[0] + w[0] * 0.21, q[1] + 0.1, q[2] + w[2] * 0.21), u, w, 0.24, 0.45, 0.015, 0x48525a); }   // condensadora
      }
    }
    if (kind === 1 && h > 6 && tr !== 2) {                                                              // sacadas nas mesmas colunas que o shader pinta
      const nf = Math.max(1, Math.floor(h / 3.1 + 0.5)), fh = h / nf, rail = [0x4f93d2, 0xd9785a, 0x9fb4c2, 0xf0b27a][Math.min(3, sd / 25 | 0)];
      for (const s of W) {
        const nb = Math.max(1, Math.floor(s.L / 3.4 + 0.5)), bw = s.L / nb; if (nb < 2) continue;
        for (let c = 0; c < nb; c++) {
          if ((c + sd) % 3 !== 1) continue;
          const x = s.ax + s.tx * (c + 0.5) * bw + s.nx * 0.5, z = s.az + s.tz * (c + 0.5) * bw + s.nz * 0.5, U = [s.tx, 0, s.tz], N = [s.nx, 0, s.nz], hw = bw * 0.43;
          for (let f = 1; f < nf; f++) {
            const y = base + f * fh; box(V(x, y - 0.1, z), U, N, hw, 0.16, 0.5, 0xfffaf0);
            box(V(x + s.nx * 0.47, y + 0.06, z + s.nz * 0.47), U, N, hw, 0.8, 0.03, rail); box(V(x + s.nx * 0.47, y + 0.9, z + s.nz * 0.47), U, N, hw + 0.03, 0.07, 0.06, 0xffffff);
            for (const g of [-1, 1]) box(V(x + s.tx * g * hw, y + 0.06, z + s.tz * g * hw), U, N, 0.03, 0.85, 0.48, rail);
          }
        }
      }
    }
  }
  return done();
}
