// Marcos de SJC modelados com primitivas a partir de fotos de referência (ver tools/landmarks.json).
import * as THREE from './three.js';
import { toon } from './materials.js';

const mats = new Map();
const M = (hex) => { if (!mats.has(hex)) mats.set(hex, toon({ color: hex })); return mats.get(hex); };

// helpers: todas as medidas em metros, y=0 no chão, modelo olhando para +z (fachada principal)
function box(g, w, h, d, c, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(c)); o.position.set(x, y + h / 2, z); g.add(o);
  if (y <= 0.5 && h > 1.5 && w > 0.8 && d > 0.8) (g.userData.solids ||= []).push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]);
  return o;
}
function cyl(g, r, h, c, x = 0, y = 0, z = 0, seg = 16, r2 = r) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, seg), M(c)); o.position.set(x, y + h / 2, z); g.add(o); return o;
}
function pyramid(g, w, h, d, c, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1), M(c));
  o.rotation.y = Math.PI / 4; o.scale.set(w, h, d); o.position.set(x, y + h / 2, z); g.add(o); return o;
}
// telhado de duas águas: cumeeira ao longo de z (comprimento d), largura w
function gable(g, w, h, d, c, x = 0, y = 0, z = 0, alongX = false) {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d / 2);
  const o = new THREE.Mesh(geo, M(c)); o.position.set(x, y, z); if (alongX) o.rotation.y = Math.PI / 2; g.add(o); return o;
}
function dome(g, r, c, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(c)); o.position.set(x, y, z); g.add(o); return o;
}
function windows(g, w, h, rows, cols, c, x, y, z, ww = 1.2, wh = 1.8, face = 'z') {
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const px = -w / 2 + (k + 0.5) * w / cols, py = y + (r + 0.5) * h / rows - wh / 2;
    if (face === 'z') box(g, ww, wh, 0.12, c, x + px, py, z);
    else box(g, 0.12, wh, ww, c, x, py, z + px);
  }
}
function sign(g, text, w, h, bg, fg, x, y, z, rotY = 0) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w);
  const cx = cv.getContext('2d');
  cx.fillStyle = bg; cx.fillRect(0, 0, cv.width, cv.height);
  cx.fillStyle = fg; cx.font = `bold ${Math.round(cv.height * 0.6)}px sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.fillText(text, cv.width / 2, cv.height / 2, cv.width * 0.94);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), toon({ map: t }));
  o.position.set(x, y, z); o.rotation.y = rotY; g.add(o); return o;
}

export const H = { box, cyl, pyramid, gable, dome, windows, sign, M };

const TERRA = 0xb4643e, WHITE = 0xf4f4f2, GLASS = 0x4d5c66;
const cross = (g, x, y, z, s = 1) => { box(g, 0.25 * s, 2 * s, 0.25 * s, WHITE, x, y, z); box(g, 1.1 * s, 0.25 * s, 0.25 * s, WHITE, x, y + 1.3 * s, z); };
function hipRoof(g, w, h, d, c, y, x = 0, z = 0) { pyramid(g, w, h, d, c, x, y, z); }
function pavilion(g, w, d, floors, roof, attic) {
  const hh = floors * 4.2;
  box(g, w, hh, d, 0xf1efe8);
  windows(g, w - 4, hh, floors, Math.floor(w / 4), GLASS, 0, 0, d / 2 + 0.05, 1.1, 2.0);
  windows(g, w - 4, hh, floors, Math.floor(w / 4), GLASS, 0, 0, -d / 2 - 0.05, 1.1, 2.0);
  if (roof === 'hip') hipRoof(g, w + 1, 4, d + 1, TERRA, hh);
  else gable(g, d + 1, 4, w + 1, TERRA, 0, hh, 0, true);
  // varanda com colunas finas e gradil
  box(g, w, 0.25, 3, 0xe8e6e0, 0, 3.6, d / 2 + 1.5);
  for (let x = -w / 2 + 1; x <= w / 2 - 1; x += 3.5) cyl(g, 0.12, 3.6, 0xdedad2, x, 0, d / 2 + 2.8, 6);
  box(g, w, 0.9, 0.08, 0x2c2c2c, 0, 0.3, d / 2 + 2.9);
  if (attic) box(g, 12, 4, 12, 0xf1efe8, -w / 2 + 8, hh, 0);
}
function plane(g, len, span, c, x, z, rot, accent) {
  const p = new THREE.Group();
  const f = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.35, len, 10), M(c)); f.rotation.x = Math.PI / 2; f.position.y = 1.6; p.add(f);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 10), M(0x1c1c1c)); nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.6, len / 2 + 0.7); p.add(nose);
  box(p, span, 0.15, 2.2, c, 0, 1.4, 0.3);
  box(p, span * 0.35, 0.12, 1.2, c, 0, 1.7, -len / 2 + 0.6);
  box(p, 0.12, 1.8, 1.3, accent || c, 0, 1.7, -len / 2 + 0.6);
  for (const [wx, wz] of [[-1.2, 0.5], [1.2, 0.5], [0, len / 2 - 1.2]]) cyl(p, 0.08, 1.2, 0x333333, wx, 0, wz, 6);
  p.position.set(x, 0, z); p.rotation.y = rot; g.add(p);
}

// Construtores por id. Medidas e cores: pesquisa em fotos do Wikimedia Commons + footprints do OSM/Overture.
export const BUILDERS = {
  matriz(g) {
    const BLUE = 0xc9d3e6;
    box(g, 18, 11, 35, BLUE);
    gable(g, 18.6, 5, 35.6, 0x8c8f94, 0, 11, 0);
    box(g, 18.6, 0.6, 36, WHITE, 0, 11, 0);
    box(g, 18, 14, 1.2, BLUE, 0, 0, 17.4);                              // frontão
    for (const x of [-8.6, -4.2, 4.2, 8.6]) box(g, 1, 14, 1.4, WHITE, x, 0, 17.6);
    for (const [x, y] of [[-6.5, 14], [6.5, 14], [-4, 15.5], [4, 15.5]]) box(g, 4.5, 1.2, 1, WHITE, x, y, 17.4);  // volutas (escalonadas)
    box(g, 3.2, 5.5, 0.3, 0x7fa3d0, 0, 0, 18.15);                       // porta azul
    box(g, 5, 0.3, 1.6, WHITE, 0, 6.2, 18.6);                           // sacada
    box(g, 5, 1, 0.1, WHITE, 0, 6.5, 19.35);
    for (const x of [-6.5, 6.5]) cyl(g, 0.8, 0.2, WHITE, x, 3.5, 18.1, 4).rotation.x = Math.PI / 2;  // óculos
    box(g, 5.5, 24, 5.5, BLUE, 0, 0, 15.5);                             // torre
    for (const y of [11, 17.5, 24]) box(g, 6, 0.5, 6, WHITE, 0, y, 15.5);
    box(g, 1.6, 2.6, 0.2, 0x333a44, 0, 19.5, 18.3);                     // sineira
    cyl(g, 2.4, 3, WHITE, 0, 24.5, 15.5, 8);                            // lanterna
    const clock = cyl(g, 1, 0.15, 0xffffff, 0, 25.5, 17.85, 20); clock.rotation.x = Math.PI / 2;
    dome(g, 2.4, 0xb9bdc4, 0, 27.5, 15.5);
    cross(g, 0, 29.8, 15.5);
    box(g, 22, 1, 0.3, 0x2b2b2b, 0, 0, 21.5);                           // gradil do adro
  },
  obelisco(g) {
    box(g, 3.2, 1, 3.2, 0xb7b2a8);
    cyl(g, 0.95, 9, 0xc9c4ba, 0, 1, 0, 4, 0.55).rotation.y = Math.PI / 4;
    pyramid(g, 1.1, 1.2, 1.1, 0xc9c4ba, 0, 10, 0);
  },
  camara() {},   // o museu é desenhado lote a lote em tools/vias/rj.py; aqui fica só a clareira do marco
  paco(g) {
    box(g, 48, 35, 24, 0xf5e3b3);
    windows(g, 46, 32, 10, 16, GLASS, 0, 3, 12.05, 2.2, 1.9);
    windows(g, 46, 32, 10, 16, GLASS, 0, 3, -12.05, 2.2, 1.9);
    box(g, 48.5, 1, 24.5, 0xd9c79a, 0, 35, 0);
  },
  vicentina_central(g) { pavilion(g, 94, 29, 3, 'hip', true); box(g, 10, 4, 4, 0xbfd0d8, 0, 0, 17); },
  vicentina_sjose(g) { pavilion(g, 104, 27, 2, 'gable'); },
  vicentina_sjoao(g) { pavilion(g, 108, 29, 2, 'gable'); },
  vicentina_cia(g) { pavilion(g, 68, 27, 2, 'hip'); },
  capela(g) {
    const C = 0xf2e6c2, B = 0xe3cf9a;
    box(g, 14, 7, 30, C);
    gable(g, 14.6, 4, 30.6, TERRA, 0, 7, 0);
    for (let z = -12; z <= 12; z += 4) for (const x of [-7.05, 7.05]) box(g, 0.1, 3, 1.1, GLASS, x, 2.5, z);
    box(g, 4, 14, 4, B, 0, 0, 15.5);
    box(g, 2, 3.2, 0.3, 0x7a4a2a, 0, 0, 17.6);
    pyramid(g, 4.4, 9, 4.4, 0x5a5f66, 0, 14, 15.5);
    cyl(g, 0.08, 1.8, 0x222222, 0, 23, 15.5, 4); box(g, 0.9, 0.08, 0.08, 0x222222, 0, 24.2, 15.5);
  },
  olivo(g) {
    box(g, 10, 3.5, 8, 0xd8dcdc, 6, 0, 0);                               // núcleo no térreo
    for (let x = -26; x <= 26; x += 6.5) for (const z of [-5.5, 5.5]) cyl(g, 0.3, 3.5, 0xdedede, x, 0, z, 10);
    box(g, 56, 4.5, 15, 0xe6e8e8, 0, 3.5, 0);
    box(g, 56.2, 1.6, 15.2, 0x8fa3b5, 0, 5, 0);
    for (let x = -27; x <= 27; x += 1.8) box(g, 0.08, 1.6, 15.3, 0xffffff, x, 5, 0);
    box(g, 57, 0.3, 16, 0x4a4a48, 0, 8, 0);
    box(g, 14, 0.25, 20, 0xe6e8e8, -34, 3.5, 2);                         // terraço em balanço
    for (const z of [-6, 10]) cyl(g, 0.15, 3.5, 0xdedede, -40, 0, z, 6);
    box(g, 10, 2.2, 0.1, 0x3d7fa8, -2, 0.6, 4.2);                         // painel de azulejos (Burle Marx)
  },
  arco(g, H, lm) {
    // Arco da Inovação (Ponte Estaiada Juana Blanco Gomez): arco parabólico de 100 m perpendicular aos tabuleiros,
    // pés dos dois lados; estais em leque do arco até as bordas dos tabuleiros (âncoras vêm do build: lm.anc)
    const [xa, xb] = lm.pes || [-22.5, 22.5], X0 = (xa + xb) / 2, SPAN = (xb - xa) / 2, HT = 100;
    // perfil medido na foto do Street View da Pte. Estaiada (vista de frente, média das duas pernas):
    // [altura/100 m, meia-abertura/meio-vão] — pernas quase verticais embaixo, fechando num topo ogival arredondado
    const ARC = [[0, 1], [0.099, 0.996], [0.183, 0.987], [0.268, 0.969], [0.353, 0.942], [0.437, 0.912], [0.522, 0.858], [0.607, 0.796],
      [0.691, 0.73], [0.776, 0.628], [0.861, 0.513], [0.903, 0.434], [0.945, 0.332], [0.966, 0.257], [0.985, 0.16], [1, 0]];
    const half = []; for (const [h, w] of ARC) half.push(new THREE.Vector3(-w, h, 0));
    const ctl = [...half, ...half.slice(0, -1).reverse().map(v => new THREE.Vector3(-v.x, v.y, 0))];
    const C = new THREE.CatmullRomCurve3(ctl, false, 'centripetal').getSpacedPoints(240).map(v => [X0 + v.x * SPAN, v.y * HT]);
    const P = x => { let best = C[0], bd = 1e9; for (const p of C) { const d = Math.abs(p[0] - x); if (d < bd) { bd = d; best = p; } } return best[1]; };
    const V = [], I = [];
    for (let side = 0; side < 4; side++) {
      const o = V.length / 3;
      C.forEach(([x, y], i) => {
        const [x0, y0] = C[Math.max(i - 1, 0)], [x1, y1] = C[Math.min(i + 1, C.length - 1)], tl = Math.hypot(x1 - x0, y1 - y0) || 1;
        const nx = -(y1 - y0) / tl, ny = (x1 - x0) / tl, k = Math.min(y / HT, 1), a = 1.95 - 0.15 * k, b = 1.7 - 0.2 * k;   // ~3,9 m na foto
        const q = [[a, b], [a, -b], [-a, -b], [-a, b], [a, b]];
        for (const [sa, sb] of [q[side], q[side + 1]]) V.push(x + nx * sa, y + ny * sa, sb);
      });
      for (let i = 0; i < C.length - 1; i++) { const p = o + i * 2; I.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    }
    const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); ag.setIndex(I); ag.computeVertexNormals();
    g.add(new THREE.Mesh(ag, toon({ color: 0xd3cfc6, side: THREE.DoubleSide })));
    for (const x of [xa, xb]) box(g, 4.2, 2, 4, 0xcfccc5, x, 0, 0);
    const c = Math.cos(lm.rotY), sn = Math.sin(lm.rotY), v = [];
    for (const [ax, ay, az] of lm.anc || []) {
      const dx = ax - lm.x, dz = az - lm.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c;   // mundo -> local do arco
      const x = X0 + Math.sign((lx - X0) || 1) * SPAN * (0.75 - 0.55 * Math.min(Math.abs(lz) / 62, 1));
      v.push(x, P(x), 0, lx, ay - (lm.y - 0.2), lz);
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xe6e6e6 })));
  },
  mirante(g) {
    // Mirante do Banhado (Av. Anchieta): deck de madeira de 18 x 6 m no nível da calçada, em balanço sobre a encosta, com guarda-corpo
    // metálico nos três lados abertos (+z = Banhado), bancos nas laterais (Street View ago/2025 e satélite). Topo do piso em y = 0
    const W = 18, D = 6, WOOD = 0x8d6c4c, DARK = 0x2c302d;
    box(g, W, 0.3, D, WOOD, 0, -0.3, 0);
    for (let x = -W / 2 + 0.25; x < W / 2; x += 0.5) box(g, 0.05, 0.02, D, 0x6f533a, x, -0.01, 0);   // juntas das tábuas
    for (let x = -W / 2 + 0.6; x <= W / 2; x += 2.8) for (const z of [-D / 2 + 1, 0, D / 2 - 0.4]) box(g, 0.3, 8, 0.3, 0x5e4a36, x, -8.3, z);   // pilaretes até a encosta
    for (const z of [-D / 2 + 1, D / 2 - 0.4]) box(g, W, 0.3, 0.2, 0x5e4a36, 0, -0.6, z);             // vigas
    const rail = (x0, z0, x1, z1) => {                                              // guarda-corpo: montantes a cada ~1,8 m + 4 travessas
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.8)), ang = Math.atan2(x1 - x0, z1 - z0);
      for (let i = 0; i <= n; i++) box(g, 0.07, 1.1, 0.07, DARK, x0 + (x1 - x0) * i / n, 0, z0 + (z1 - z0) * i / n);
      for (const y of [0.25, 0.5, 0.75, 1.06]) { const o = box(g, 0.05, 0.05, L, DARK, (x0 + x1) / 2, y, (z0 + z1) / 2); o.rotation.y = ang; }
    };
    const X = W / 2 - 0.08, Z = D / 2 - 0.08, L = [[-X, Z, X, Z], [-X, -D / 2, -X, Z], [X, -D / 2, X, Z]];
    for (const r of L) rail(...r);
    for (const s of [-1, 1]) { box(g, 0.45, 0.08, 3.4, WOOD, s * (X - 0.5), 0.42, 0.4); for (const z of [-1, 1.8]) box(g, 0.4, 0.42, 0.06, DARK, s * (X - 0.5), 0, z); }   // bancos
    for (const z of [0, 0.7]) cyl(g, 0.24, 0.8, 0x2e6b3a, -W / 2 - 0.8, 0, -D / 2 - 0.7 - z, 10);   // lixeiras verdes na calçada
    g.userData.piso = { w: W, d: D, muros: L };
  },
  cine(g) {
    box(g, 17, 11, 43, 0xecebe6);
    box(g, 17.2, 3, 43.2, 0x3b3b3b);
    box(g, 6, 14, 6, 0xecebe6, 5.5, 0, 19);
    box(g, 12, 0.3, 3, 0xdddddd, -2, 4, 23);
    for (const x of [-5, -2, 1]) { const m = cyl(g, 0.8, 0.15, 0xc8c4b8, x, 7.5, 21.6, 16); m.rotation.x = Math.PI / 2; }
    const s = sign(g, 'CINE SANTANA', 9, 1.4, '#ffffff', '#111111', 5.5, 8, 22.05);
    s.rotation.z = Math.PI / 2;
  },
  estacao(g) {
    const C = 0xcfc6b4;
    box(g, 45, 6, 12, C);
    box(g, 12, 8, 12.4, C);
    box(g, 45.4, 0.8, 12.4, 0xe0d8c6, 0, 6, 0);
    windows(g, 42, 6, 1, 12, GLASS, 0, 0, 6.05, 1.4, 2.6);
    hipRoof(g, 8, 1.6, 4, TERRA, 4.2, 0, 8);
    box(g, 141, 0.3, 6, 0x6f6a62, 0, 4.6, -9.5);                         // cobertura da plataforma
    for (let x = -68; x <= 68; x += 8) cyl(g, 0.12, 4.6, 0x3c3c3c, x, 0, -9.5, 6);
    box(g, 141, 0.8, 6, 0xb5aea0, 0, 0, -9.5);                            // plataforma
    sign(g, 'RFFSA', 6, 1.6, '#cfc6b4', '#1d3d7a', 0, 2.6, 6.2);
  },
  pedagio(g) {                                                           // praça de pedágio (Street View ago/2026): cobertura sobre pilares, faixas livres
    box(g, 56, 1.1, 16, 0xe8e8e6, 0, 5.6, 0);
    for (const x of [-26, -14, -2.5, 13, 26]) for (const z of [-5, 5]) cyl(g, 0.3, 5.6, 0xcfcfcf, x, 0, z, 8);
  },
  posto(g, H, lm) {                                                      // posto de gasolina: cobertura com testeira, bombas, totem de preços
    const [w, d] = lm.dim, [c, f, ft] = lm.cores, hx = v => '#' + (v >>> 0).toString(16).padStart(6, '0');
    const sh = lm.texto === 'Shell';                                      // Shell: testeira branca com faixa amarela e filete vermelho
    if (sh) { box(g, w, 1.0, d, 0xf4f4f2, 0, 4.8, 0); box(g, w + 0.08, 0.5, d + 0.08, c, 0, 4.98, 0); box(g, w + 0.1, 0.13, d + 0.1, f, 0, 4.87, 0); }
    else { box(g, w, 0.9, d, c, 0, 4.8, 0); box(g, w + 0.1, 0.22, d + 0.1, f, 0, 4.8, 0); }
    for (const x of [-w * 0.3, w * 0.3]) for (const z of d > 12 ? [-d * 0.28, d * 0.28] : [0]) {
      cyl(g, 0.22, 4.8, lm.pilar ?? 0xe8e8e6, x, 0, z, 8); box(g, 3.6, 0.18, 1.3, 0xb9b7b0, x, 0, z);
      for (const k of [-1, 1]) { box(g, 0.75, 1.7, 0.5, 0xf2f2f0, x + k, 0.18, z); box(g, 0.77, 0.4, 0.52, f, x + k, 1.5, z); }
    }
    for (const [z, r] of [[d / 2 + 0.07, 0], [-d / 2 - 0.07, Math.PI]]) sign(g, lm.texto, Math.min(w * 0.7, 9), 0.62, hx(c), hx(ft), 0, 5.36, z, r);
    const tx = w / 2 + 1.5, tz = d / 2;                                   // totem na beira da calçada
    box(g, 1.6, 6.2, 0.35, sh ? 0xf4f4f2 : f, tx, 0, tz); box(g, 1.4, 2.4, 0.39, sh ? 0x2b2d33 : 0xf4f4f2, tx, 1.4, tz);
    for (const [z, r] of [[tz + 0.21, 0], [tz - 0.21, Math.PI]]) sign(g, lm.texto, 1.5, 0.7, hx(c), hx(ft), tx, 5.2, z, r);
  },
  abrigo(g) {                                                            // ponto de ônibus: cobertura curva verde, encosto e banco
    for (const x of [-1.8, 1.8]) cyl(g, 0.06, 2.4, 0x2f7d5a, x, 0, -0.5, 6);
    const t = box(g, 4.4, 0.1, 1.7, 0x2f8f66, 0, 2.4, 0.1); t.rotation.x = -0.12;
    box(g, 3.6, 1.3, 0.05, 0x8fb8c8, 0, 0.7, -0.55); box(g, 3.2, 0.08, 0.45, 0x2f5f9a, 0, 0.45, -0.25);
  },
  placa(g, H, lm) {                                                      // placa de destino em poste
    const n = lm.texto.length, h = 0.75 * n;
    cyl(g, 0.09, 3 + h, 0x8c8f92, -1.2, 0, -0.1, 6); cyl(g, 0.09, 3 + h, 0x8c8f92, 1.2, 0, -0.1, 6);
    lm.texto.forEach((s, i) => sign(g, s, 3.4, 0.75, lm.cor, '#ffffff', 0, 3 + h - 0.38 - i * 0.75, 0));
    box(g, 3.4, h, 0.04, 0x9a9da0, 0, 3, -0.04);
  },
  coop(g) { box(g, 2.2, 13, 1.2, 0x1f4fa3); cyl(g, 1.7, 0.3, 0xf4f4f2, 0, 0, 0, 24).rotation.x = Math.PI / 2; g.children[1].position.set(0, 11, 0.6); sign(g, 'COOP', 2.6, 0.9, '#f4f4f2', '#1f4fa3', 0, 11, 0.78); },
  dcta(g) {
    box(g, 31, 0.5, 13, 0xf2f2f2, 0, 6, 0);
    for (const [x, z] of [[-13, -5], [13, -5], [-13, 5], [13, 5]]) box(g, 0.9, 6, 0.9, 0xdadada, x, 0, z);
    box(g, 3, 3, 3, 0xe8e8e8, 0, 0, 0);                                   // guarita
    sign(g, 'DCTA', 8, 1.6, '#1d3d7a', '#ffffff', 0, 7.3, 6.55);
  },
  mab(g) {
    // VLS-1 em escala real + aeronaves no gramado
    cyl(g, 0.5, 17, 0xf4f4f4, 0, 1, 0, 14);
    cyl(g, 0.5, 2.5, 0xf4f4f4, 0, 18, 0, 14, 0.02);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; cyl(g, 0.5, 8, 0xeeeeee, Math.cos(a) * 1.05, 1, Math.sin(a) * 1.05, 12, 0.15); }
    box(g, 4, 1, 4, 0x777777);
    plane(g, 13.9, 8.9, 0xb8bcc0, -18, 6, 0.6);                           // AMX
    plane(g, 11.4, 11.1, 0x2f6fb5, 18, 4, -0.5, 0xe8c44a);               // Super Tucano
    plane(g, 15.1, 15.3, 0xe6e6e6, 2, -22, 0.2, 0x2f6fb5);               // Bandeirante
  },
};

export function addLandmarks(scene, meta, world) {
  for (const lm of meta.landmarks || []) {
    const b = BUILDERS[lm.modelo || lm.id];
    if (!b) { console.warn('sem modelo:', lm.id); continue; }
    const g = new THREE.Group();
    b(g, H, lm);
    g.position.set(lm.x, lm.topo ?? lm.y - 0.2, lm.z);                 // topo: altura do piso, para marco encostado numa calçada
    g.rotation.y = lm.rotY;
    g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    if (lm.modelo) { const l = new THREE.LOD(); l.position.copy(g.position); g.position.set(0, 0, 0); l.addLevel(g, 0); l.addLevel(new THREE.Object3D(), 450); scene.add(l); }   // peça pequena: some de longe
    else scene.add(g);
    const c = Math.cos(lm.rotY), s = Math.sin(lm.rotY);
    const T = (x, z) => [lm.x + x * c + z * s, lm.z - x * s + z * c];   // mesma rotação do three (rotation.y)
    if (g.userData.piso) {                                               // deck: dá para andar em cima e o guarda-corpo segura
      const { w, d, muros } = g.userData.piso, y = lm.topo;
      world.decks.push({ dentro: (x, z) => Math.abs((x - lm.x) * c - (z - lm.z) * s) < w / 2 && Math.abs((x - lm.x) * s + (z - lm.z) * c) < d / 2 + 0.3, ys: () => [y], prende() {} });
      for (const [x0, z0, x1, z1] of muros) world.addDeckWall(...T(x0, z0), ...T(x1, z1), y, y);
    }
    for (const [x0, z0, x1, z1] of g.userData.solids || []) {
      const q = [T(x0, z0), T(x1, z0), T(x1, z1), T(x0, z1)];
      for (let i = 0; i < 4; i++) world.addStaticWall(...q[i], ...q[(i + 1) % 4]);
    }
  }
}
