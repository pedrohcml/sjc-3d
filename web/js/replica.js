// Réplica 1:1 da beira das vias: fachadas, muros, vagas e palmeiras vistos no Street View. Os dados vêm de web/data/replica.json (tools/replica.py e tools/vias/).
// Cada trecho de ~90 m só é montado quando o jogador chega perto. Em toda peça, a = metros à direita do meio da fachada para quem a olha, y = altura, d = saliência.
import * as THREE from './three.js';
import { parts } from './buildings.js';
import { frente, perto } from './shoppings.js';
import { cercaPilar } from './terrenos.js';
import { buildPalms } from './world.js';

const VID = 0x2f3d47, ALU = 0xd9dcdd, PRE = 0x2a2c2f, hx = c => '#' + c.toString(16).padStart(6, '0'), ri = i => { const v = Math.sin(i * 127.1) * 43758.55; return v - Math.floor(v); };

// peças de fachada; w = 0 pega a largura toda (W)
const PECA = {
  b: (f, W, a, y, w, h, hex, d = 0.08, t = 0.16) => f.b(a, y, d, w || W, h, t, hex),
  // cilindro em pé; fino (h até 0,12) e com r até 1,8 é um disco na parede (logotipo, arco de porta), centrado em y
  c: (f, W, a, d, r, h, hex, y = 0) => { if (h > 0.12 || r > 1.8) return f.c(a, y, d, r, h, hex); const n = r > 0.5 ? 6 : 4, e = Math.PI / 2 / n; for (let i = 0; i < n; i++) f.gira(a, y, d + h / 2, 2 * r * Math.cos(e), 2 * r * Math.sin(e), h, 2 * e * i, hex); },
  // letreiro: placa com o texto; sem fundo próprio usa a cor da parede
  s: (f, W, txt, a, y, w, h, bg, fg, d = 0.2) => { const e = Math.min(d, 0.5); f.b(a, y - h / 2, d - e / 2, w, h, e, bg); if (txt) f.s(txt, a, y, d + 0.02, w, h, hx(bg), hx(fg)); },
  // pano de vidro com moldura, n montantes e m travessas
  v: (f, W, a, y, w, h, n = 0, m = 0, fr = PRE, vd = VID, d = 0.15) => { w = w || W; f.b(a, y, d, w, h, 0.1, vd); for (let i = 0; i <= n + 1; i++) f.b(a - w / 2 + w * i / (n + 1), y, d + 0.07, 0.07, h, 0.08, fr); for (let i = 0; i <= m + 1; i++) f.b(a, y + (h - 0.07) * i / (m + 1), d + 0.07, w, 0.07, 0.08, fr); },
  // janelas em grade: nc colunas e nl linhas dentro de w x h, cada uma jw x jh
  j: (f, W, a, y, w, h, nc, nl, jw = 1.4, jh = 1.2, fr = 0xf2f2f0, vd = 0x4d6d82) => { w = w || W; for (let i = 0; i < nc; i++) for (let k = 0; k < nl; k++) { const x = a + (i + 0.5 - nc / 2) * w / nc, z = y + (k + 0.5) * h / nl - jh / 2; f.b(x, z - 0.06, 0.13, jw + 0.14, jh + 0.12, 0.14, fr); f.b(x, z, 0.19, jw, jh, 0.06, vd); f.b(x, z, 0.23, 0.05, jh, 0.04, fr); } },
  // porta de enrolar
  p: (f, W, a, w, h, hex, y = 0) => { f.b(a, y, 0.15, w, h, 0.1, hex); const c = new THREE.Color(hex).multiplyScalar(0.78).getHex(); for (let k = 0.3; k < h; k += 0.3) f.b(a, y + k, 0.2, w, 0.04, 0.03, c); f.b(a, y + h, 0.12, w + 0.15, 0.25, 0.26, ALU); },
  // marquise ou toldo: prof para fora; caido inclina em degraus
  t: (f, W, a, y, w, prof, hex, e = 0.2, caido = 0) => { w = w || W; if (!caido) return f.b(a, y, prof / 2, w, e, prof, hex); for (let i = 0; i < 6; i++) f.b(a, y - caido * i / 6, prof * (i + 0.5) / 6, w, e, prof / 6 + 0.02, hex); },
  // ripas: verticais (padrão) ou deitadas
  r: (f, W, a, y, w, h, n, hex, deitada = 0, d = 0.16, e = 0.07) => { w = w || W; for (let i = 0; i < n; i++) deitada ? f.b(a, y + h * (i + 0.5) / n, d, w, h / n * 0.55, e, hex) : f.b(a - w / 2 + w * (i + 0.5) / n, y, d, w / n * 0.5, h, e, hex); },
  // coluna de sacadas: n andares de fh a partir de y
  sac: (f, W, a, y, w, prof, n, fh, laje, rail, vidro = 0x3d5566) => { for (let k = 0; k < n; k++) { const z = y + k * fh; f.b(a, z + 0.1, 0.03, w - 0.3, fh - 0.55, 0.08, vidro); f.b(a, z + 0.1, 0.07, 0.07, fh - 0.55, 0.06, 0xf4f4f2); f.b(a, z - 0.14, prof / 2, w, 0.2, prof, laje); f.b(a, z + 0.06, prof - 0.05, w, 0.85, 0.07, rail); for (const e of [-1, 1]) f.b(a + e * (w / 2 - 0.04), z + 0.06, prof / 2, 0.07, 0.85, prof, rail); f.b(a, z + 0.92, prof - 0.05, w + 0.04, 0.07, 0.1, 0xf4f4f2); } },
  // empena de duas águas virada para a rua: triângulo em lâminas e as duas abas do telhado
  gab: (f, W, a, y, w, h, hex, telha, prof = 0.8, tras = 6) => { w = w || W; const n = Math.max(8, Math.round(w / 0.5)); for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * 2 - 1; f.b(a + x * w / 2, y, 0.06, w / n + 0.01, h * (1 - Math.abs(x)), 0.14, hex); }
    const l = Math.hypot(w / 2, h); for (const e of [-1, 1]) f.tilt(a + e * w / 4, y + h / 2, (prof - tras) / 2, l + 0.5, prof + tras, e * -Math.atan2(h, w / 2), telha); },
  // totem na calçada
  tot: (f, W, a, d, w, h, hex, txt, fg, y = 0, lado = 0) => { if (y) f.c(a, 0, d, 0.08, y, 0x6a6e72); f.b(a, y, d, lado ? 0.25 : w, h, lado ? w : 0.25, hex); if (txt) f.s(txt, a, y + h * (w > h ? 0.5 : 0.78), d + (lado ? w / 2 : 0.125) + 0.02, lado ? 0.24 : w * 0.94, w > h ? h * 0.6 : Math.min(h * 0.22, w * 0.45), hx(hex), hx(fg)); },
  // hexágono de raio R centrado em (a, y): só o contorno, ou cheio
  hexa: (f, W, a, y, R, hex, cheio = 0, d = 0.12) => { for (let i = 0; i < 6; i++) { if (cheio) { const z = (i + 0.5) / 6 * 2 - 1; f.b(a, y + (z - 1 / 6) * R * 0.866, d, 2 * R - Math.abs(z) * R, R * 0.29, 0.06, hex); continue; } const g = (i + 0.5) * Math.PI / 3; f.tilt(a + Math.cos(g) * R * 0.866, y + Math.sin(g) * R * 0.866, d, R, 0.08, g + Math.PI / 2, hex); } },
  // vagas pintadas de a0 a a1, da fachada (d0) até d1
  vg: (f, W, a0, a1, n, d0, d1, hex = 0xf0c23a) => { for (let i = 0; i <= n; i++) f.chao(a0 + (a1 - a0) * i / n, d0, d1, 0.12, hex); },
  // escada e canteiro em frente
  esc: (f, W, a, w, n, hex, prof = 0.32) => { for (let i = 0; i < n; i++) f.b(a, -0.3, (n - i) * prof / 2, w, 0.3 + (i + 1) * 0.16, (n - i) * prof, hex); },
  cant: (f, W, a, d, w, prof, h, hex, planta = 0x4f8a3c) => { f.b(a, -0.2, d, w, h + 0.2, prof, hex); const n = Math.max(2, Math.round(w / 0.7)); for (let i = 0; i < n; i++) f.b(a + (i + 0.5 - n / 2) * w / n, h, d, w / n * 0.8, 0.35 + ri(i + a * 7) * 0.4, prof * 0.7, [planta, 0x5f9d45, 0x3f7634][i % 3]); },
  // ponto de ônibus, guarda-sol
  bus: (f, W, a, d, hex) => { for (const e of [-1.6, 1.6]) f.c(a + e, 0, d, 0.06, 2.5, hex); for (let i = 0; i < 5; i++) f.b(a, 2.5 + Math.sin((i + 0.5) / 5 * Math.PI) * 0.25, d - 0.7 + i * 0.4, 4, 0.08, 0.42, hex); f.b(a, 0.45, d, 2.6, 0.08, 0.4, 0xb98a55); f.b(a, 0, d - 0.1, 0.1, 0.45, 0.3, hex); },
  sol: (f, W, a, d, hex) => { f.c(a, 0, d, 0.04, 2.3, 0x8a6a48); for (let i = 0; i < 4; i++) f.c(a, 2.05 + i * 0.12, d, 1.3 - i * 0.34, 0.13, hex); f.c(a, 0, d, 0.45, 0.72, 0x6a4a34); },
  // peça solta que segura o jogador: pilar, volume avançado
  vol: (f, W, a, y, d0, w, h, prof, hex) => { f.b(a, y, d0 + prof / 2, w, h, prof, hex); if (y < 1.5) f.solido(a, w, d0, d0 + prof); },
};

function muro(P, world, [tipo, h, cor, cor2, ...q], n0) {
  const pts = []; for (let i = 0; i < q.length; i += 3) pts.push(q.slice(i, i + 3));
  if (tipo === 'q') {
    for (let i = 1; i < pts.length; i++) world.addStaticWall(pts[i - 1][0], pts[i - 1][2], pts[i][0], pts[i][2]);
    return cercaPilar(P, pts, { h, grade: cor, mureta: cor2, pilar: cor === 0xf4f4f1 ? cor : cor2 });     // Tenda: pilar branco sobre pé azul
  }
  // o lance acompanha a ladeira: b segue o pé e T segue o topo, que pode subir em diagonal até o muro vizinho mais alto (h = [altura, sobe no começo, sobe no fim])
  const [H, e0, e1] = Array.isArray(h) ? h : [h, 0, 0], D = [0], RAMPA = Math.max(3, e0, e1); for (let i = 1; i < pts.length; i++) D.push(D[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  const fim = D[D.length - 1], r = Math.min(RAMPA, fim / (e0 && e1 ? 2 : 1)), sobe = d => e0 && e1 && fim < 2 * RAMPA ? e0 + (e1 - e0) * d / fim : Math.max(e0 * (1 - d / r), e1 * (1 - (fim - d) / r), 0), P2 = [];
  pts.forEach((p, i) => { if (i) for (const q of e0 && e1 && fim < 2 * RAMPA ? [] : [e0 && r, e1 && fim - r]) if (q > D[i - 1] + 0.05 && q < D[i] - 0.05) { const t = (q - D[i - 1]) / (D[i] - D[i - 1]); P2.push([...p.map((v, k) => pts[i - 1][k] + (v - pts[i - 1][k]) * t), sobe(q)]); } P2.push([...p, sobe(D[i])]); });
  for (let i = 1; i < P2.length; i++) {
    const [ax, ay, az, ha] = P2[i - 1], [bx, by, bz, hb] = P2[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.1) continue;
    const n = [(bx - ax) / L, (bz - az) / L], w = [-n[1], 0, n[0]], h = H + (ha + hb) / 2, m = (t, k, o = 0) => [ax + (bx - ax) * t + w[0] * o, k, az + (bz - az) * t + w[2] * o];
    const faz = (a, z) => (t, k, c, e, g, hex, o) => P.box(m(t, a + (z - a) * t + k, o), [n[0], (z - a) / L, n[1]], w, c / 2, g, e / 2, hex);
    const b = faz(ay, by), T = faz(ay + H + ha, by + H + hb), em = t => H + ha + (hb - ha) * t;      // em(t): altura do muro em t
    world.addStaticWall(ax, az, bx, bz);
    const base = (alt, hex, e = 0.2) => b(0.5, -3, L + 0.02, e, 3 + alt, hex), corpo = (hex, e = 0.2) => T(0.5, -3 - H, L + 0.02, e, 3 + H, hex);
    if (tipo === 'm') { corpo(cor); T(0.5, 0, L + 0.04, 0.28, 0.08, cor2 ?? new THREE.Color(cor).multiplyScalar(0.86).getHex()); }
    else if (tipo === 'g') {                                   // grade sobre mureta, pilarete a cada lance
      const a0 = Math.min(0.5, H * 0.3); base(a0, cor2 ?? 0xd8d2c4, 0.24); const n = Math.max(1, Math.round(L / 0.24)); for (let k = 0; k < n; k++) b((k + 0.5) / n, a0, 0.05, 0.05, em((k + 0.5) / n) - a0, cor); b(0.5, a0 + 0.12, L, 0.06, 0.06, cor); T(0.5, -0.18, L, 0.06, 0.06, cor); b(0, 0, 0.24, 0.26, em(0) + 0.05, cor2 ?? cor); if (i === P2.length - 1) b(1, 0, 0.24, 0.26, em(1) + 0.05, cor2 ?? cor); }
    else if (tipo === 'b') {                                   // muro com balaústres em cima: cor = balaustrada, cor2 = parede
      const m = Math.max(0.2, H - 0.75), n = Math.max(1, Math.round(L / 0.32)); T(0.5, m - H - m - 3, L + 0.02, 0.22, m + 3, cor2 ?? cor); T(0.5, m - H, L + 0.02, 0.28, 0.08, cor); for (let k = 0; k < n; k++) { T((k + 0.5) / n, m - H + 0.08, 0.1, 0.1, 0.55, cor); T((k + 0.5) / n, m - H + 0.2, 0.17, 0.17, 0.2, cor); } T(0.5, -0.12, L + 0.02, 0.26, 0.12, cor); T(0, m - H, 0.3, 0.3, 0.82, cor); }
    else if (tipo === 'v') { base(0.45, cor2 ?? 0xeae6da, 0.24); b(0.5, 0.45, L - 0.1, 0.05, Math.min(em(0), em(1)) - 0.45, cor); if (ha !== hb) T(0.5, 0.45 - H, L - 0.1, 0.045, H - 0.45, cor); for (const e of [0, 0.5]) b(e, 0.45, 0.08, 0.1, em(e) - 0.42, PRE); T(0.5, 0, L, 0.08, 0.06, PRE); }
    else if (tipo === 's') { const n = Math.max(2, Math.round(L / 1.1)); for (let k = 0; k < n; k++) b((k + 0.5) / n, -0.3, L / n + 0.12, 0.85 + ri(k + n0 + i) * 0.25, h + 0.3 - ri(k * 3 + i + n0) * 0.12, [cor, 0x4c8238, 0x5c9446][Math.floor(ri(k + i * 5 + n0) * 3)]); }
    else if (tipo === 'p') { corpo(cor, 0.3); const n = Math.round(L * h * 2.6), c = [cor2 ?? 0xd9c9ab, 0xb9a88c, 0xe6dcc6, 0xa8987e]; for (let k = 0; k < n; k++) { const r = 0.13 + ri(k + i * 31) * 0.11, t = Math.min(0.97, Math.max(0.03, ri(k * 2 + i * 17 + n0))); b(t, ri(k * 5 + i * 11) * (em(t) - 0.42) + 0.03, r * 2.4, 0.42, r * 1.7, c[k % 4]); } }
    else if (tipo === 't') { corpo(cor, 0.08); const n = Math.round(h / 0.32); for (let k = 0; k < n; k++) T(0.5, (k + 0.4) * H / n - H, L, 0.16, H / n * 0.45, cor2 ?? new THREE.Color(cor).multiplyScalar(0.8).getHex()); }
    else if (tipo === 'c') { corpo(cor, 0.08); const n = Math.max(1, Math.round(L / 0.3)); for (let k = 0; k < n; k++) b((k + 0.5) / n, -0.2, 0.14, 0.16, em((k + 0.5) / n) + 0.2, cor2 ?? new THREE.Color(cor).multiplyScalar(0.8).getHex()); }     // chapa canelada em pé
    else if (tipo === 'x') {                                   // alambrado de terreno: mourão de concreto com a ponta dobrada para a rua, tela em losango e concertina
      const np = Math.max(1, Math.round(L / 2.7)), c = cor2 ?? 0x8d9590, chao = t => ay + (by - ay) * t;
      const vara = (x0, k0, x1, k1, e, hex, o = 0) => { const l = Math.hypot(x1 - x0, k1 - k0), s = (x1 - x0) / l, q = (k1 - k0) / l, t = x0 / L; P.box(m(t, chao(t) + k0, o), [n[0] * q, -s, n[1] * q], w, e, l, e, hex, [n[0] * s, q, n[1] * s]); };
      for (let k = 0; k < np + (i === P2.length - 1); k++) { const t = k / np; b(t, -0.4, 0.13, 0.13, H + 0.4, cor); P.box(m(t, chao(t) + H - 0.05), [n[0], 0, n[1]], [w[0] * 0.8, 0.6, w[2] * 0.8], 0.06, 0.5, 0.06, cor, [-w[0] * 0.6, 0.8, -w[2] * 0.6]); }
      for (const k of [0.04, H / 2, H - 0.06]) b(0.5, k, L, 0.02, 0.02, c);
      for (let x = 0.2 - H; x < L; x += 0.4) { const a = Math.max(x, 0), z = Math.min(x + H, L); if (z - a > 0.05) { vara(a, a - x, z, z - x, 0.008, c); vara(a, H - a + x, z, H - z + x, 0.008, c); } }
      for (let k = 0, z = Math.max(1, Math.round(L / 0.55)); k < z; k++) for (const s of [0, 1]) vara((k + s) / z * L, H + 0.1 , (k + 1 - s) / z * L, H + 0.5, 0.008, 0x9aa0a4, -0.2);
    }
    else if (tipo === 'a') { for (const e of [0, 0.5]) b(e, -0.3, 0.09, 0.09, em(e) + 0.3, cor); for (let k = 1; k <= 8; k++) T(0.5, H * (k / 8 - 1), L, 0.02, 0.025, cor); const n = Math.max(1, Math.round(L / 0.5)); for (let k = 0; k < n; k++) b((k + 0.5) / n, 0, 0.02, 0.02, em((k + 0.5) / n), cor); }
  }
}

export async function addReplica(scene, world) {
  const T = (await (await fetch('data/replica.json')).json()).map(([x, y, z, g]) => ({ x, y, z, g }));
  const monta = t => {
    const P = parts(), S = new THREE.Group();
    for (const [x, z, y, nx, nz, W, cmds] of t.g.l) {
      const f = frente(P, S, { height: () => y - 0.3, addStaticWall: (...q) => world.addStaticWall(...q) }, x, z, nx, nz), T0 = [nz, 0, -nx], N0 = [nx, 0, nz];
      const { b, c } = f, pe = (y, d) => y > -0.05 && y < 0.06 && d > 0.6 ? 1.3 : 0;      // totem, bomba, pilar: o pé entra no chão, mesmo onde o pátio desce
      f.b = (a, y, d, w, h, t, hex) => b(a, y - pe(y, d), d, w, h + pe(y, d), t, hex); f.c = (a, y, d, r, h, hex) => c(a, y - pe(y, d), d, r, h + pe(y, d), hex);
      f.gira = (a, k, d, w, h, t, ang, hex) => { const c = Math.cos(ang), s = Math.sin(ang); P.box(f.at(a + s * h / 2, k - c * h / 2, d), [T0[0] * c, s, T0[2] * c], N0, w / 2, h, t / 2, hex, [-T0[0] * s, c, -T0[2] * s]); };
      f.tilt = (a, k, d, w, prof, ang, hex) => { const c = Math.cos(ang), s = Math.sin(ang); P.box(f.at(a, k, d), [T0[0] * c, s, T0[2] * c], N0, w / 2, 0.16, prof / 2, hex, [-T0[0] * s, c, -T0[2] * s]); };
      f.chao = (a, d0, d1, w, hex) => { const n = Math.max(1, Math.round((d1 - d0) / 2)); for (let i = 0; i < n; i++) { const p = f.at(a, 0, d0 + (d1 - d0) * i / n), q = f.at(a, 0, d0 + (d1 - d0) * (i + 1) / n), h0 = world.height(p[0], p[2]), h1 = world.height(q[0], q[2]), l = Math.hypot((d1 - d0) / n, h1 - h0), v = [(q[0] - p[0]) / l, (h1 - h0) / l, (q[2] - p[2]) / l], r = [-v[1] * nx, Math.sqrt(1 - v[1] ** 2), -v[1] * nz]; P.box([(p[0] + q[0]) / 2, (h0 + h1) / 2 + 0.15, (p[2] + q[2]) / 2], T0, v, w / 2, 0.03, l / 2, hex, r); } };
      for (const [k, ...a] of cmds) PECA[k](f, W, ...a);
    }
    t.g.m.forEach((m, i) => muro(P, world, m, i * 13));
    S.add(P.done()); if (t.g.p.length) S.add(buildPalms(t.g.p)); scene.add(perto(S, t.x, t.y, t.z, 520)); t.g = null;
  };
  // um trecho por quadro, do que estiver a menos de 560 m
  return (x, z) => { const t = T.find(t => t.g && Math.hypot(t.x - x, t.z - z) < 560); if (t) monta(t); };
}
