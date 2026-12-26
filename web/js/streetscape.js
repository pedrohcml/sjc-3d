// Mobiliário urbano gerado a partir das ruas de cada chunk (referência: Street View da Av. Nove de Julho, 2023–2025):
// calçadas com guia, postes de concreto com fiação aérea, braço de iluminação, árvores e palmeiras de calçada.
import * as THREE from './three.js';
import { toon } from './materials.js';
import { share } from './pack.js';
import { nearCrossing } from './markings.js';

const SIDEWALK = { 2: 3.2, 3: 3.0, 4: 2.8, 5: 2.2, 6: 2.0, 7: 2.0, 15: 2.0 };   // classe -> largura (m)
const POLE_EVERY = 34, CELL = 10;
const rnd = (x, z, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };

// índice espacial dos eixos das ruas do chunk, para cortar calçadas/postes nos cruzamentos
function roadIndex(list, flat = false) {   // flat: ponta reta no fim do registro (sem o meio-círculo de asfalto que não existe)
  const g = new Map(), key = (i, j) => (i + 8192) * 16384 + j + 8192;   // chave numérica: esta busca roda centenas de milhares de vezes por quarteirão
  list.forEach(([cls, w, , nid, xyz], id) => {
    if (cls >= 9 && cls !== 15) return;
    for (let k = 0; k + 5 < xyz.length; k += 3) {
      const ax = xyz[k], az = xyz[k + 2], bx = xyz[k + 3], bz = xyz[k + 5], dx = bx - ax, dz = bz - az;
      const seg = { ax, az, dx, dz, l2: dx * dx + dz * dz || 1, hw: w / 2, id, nid, y: Math.max(xyz[k + 1], xyz[k + 4]), e0: k === 0, e1: k + 8 >= xyz.length };
      const cells = new Set(), S = Math.max(1, Math.ceil(Math.hypot(dx, dz) / CELL));   // células do trecho todo e as 8 em volta: a consulta olha uma célula só
      for (let s = 0; s <= S; s++) for (const [x, z] of [[ax + dx * s / S, az + dz * s / S]]) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) cells.add(key(Math.floor(x / CELL) + i, Math.floor(z / CELL) + j));
      for (const c of cells) { const a = g.get(c); if (a) a.push(seg); else g.set(c, [seg]); }
    }
  });
  // está sobre outra rua (+pad)? twin: só a outra pista da mesma via; above/below: só rua mais alta/mais baixa que isso
  return (x, z, self, pad, twin = false, above = -Infinity, below = Infinity) => {
    const a = g.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (a) for (let n = 0; n < a.length; n++) {
      const s = a[n], y = s.y;
      if (s.id === self || y < above || y > below || twin && (s.nid < 0 || s.nid !== list[self][3])) continue;
      const l2 = s.l2, t0 = ((x - s.ax) * s.dx + (z - s.az) * s.dz) / l2, t = t0 < 0 ? 0 : t0 > 1 ? 1 : t0;
      if (flat && (s.e0 && t0 < 0 && t0 * t0 * l2 > 0.04 || s.e1 && t0 > 1 && (t0 - 1) * (t0 - 1) * l2 > 0.04)) continue;
      const qx = x - s.ax - s.dx * t, qz = z - s.az - s.dz * t, h = s.hw + pad;
      if (qx * qx + qz * qz < h * h) return true;
    }
    return false;
  };
}

const POLE = new THREE.CylinderGeometry(0.11, 0.17, 9, 6).translate(0, 4.5, 0);
const ARM = new THREE.BoxGeometry(0.08, 0.08, 2.2).translate(0, 8.4, 1.0);
const LAMP = new THREE.BoxGeometry(0.35, 0.12, 0.55).translate(0, 8.35, 2.1);
const CROSS = new THREE.BoxGeometry(1.6, 0.12, 0.12).translate(0, 8.0, 0);
const POLE_GEO = share('pole', THREE.mergeGeometries([POLE, ARM, LAMP, CROSS]));
POLE_GEO.userData.own = false;
const poleMat = share('poleMat', toon({ color: 0xa8a49c }));
// fio: linha fina e translúcida que some com a distância (a, b em metros)
const fadeLine = (color, opacity, a, b) => {
  const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `#include <fog_fragment>
    gl_FragColor.a *= 1.0 - smoothstep(${a.toFixed(1)}, ${b.toFixed(1)}, vFogDepth);`); };
  return m;
};
const wireMat = share('wireMat', fadeLine(0x3a3a3a, 0.45, 60, 260));

export function buildStreetscape(list, ground, bm = [], ghosts = [], lost = null, ci = []) {
  const slab = (x, y, z) => bm.some(f => { for (let k = 0; k + 5 < f.length; k += 6) if (Math.abs(f[k + 1] - y) < 2 && Math.hypot((f[k] + f[k + 3]) / 2 - x, (f[k + 2] + f[k + 5]) / 2 - z) < Math.hypot(f[k] - f[k + 3], f[k + 2] - f[k + 5]) / 2 + 2.5) return true; return false; });
  const onOther = roadIndex(ghosts.length ? list.concat(ghosts) : list), naCiclo = sobreCiclo(ci), noPiso = (x, y, z) => lost?.goreAt?.([x, y, z]) || naCiclo(x, z);   // piso de bico ou de ilha e ciclovia: nem poste nem árvore
  const poles = [], wires = [], trees = [], palms = [];
  list.forEach(([cls, w, flags, , xyz], id) => {
    const sw = SIDEWALK[cls];
    if (!sw || flags & 1) return;
    const n = xyz.length / 3, hw = w / 2;
    let along = 0;
    for (const side of [1, -1]) {
      const L = [], R = [], A = [], ok = [];
      along = 0;
      for (let i = 0; i < n; i++) {
        const pi = Math.max(i - 1, 0), ni = Math.min(i + 1, n - 1);
        let tx = xyz[ni * 3] - xyz[pi * 3], tz = xyz[ni * 3 + 2] - xyz[pi * 3 + 2];
        const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        const x = xyz[i * 3], y = xyz[i * 3 + 1] + 0.15, z = xyz[i * 3 + 2];
        if (i) along += Math.hypot(x - xyz[i * 3 - 3], z - xyz[i * 3 - 1]);
        const px = tz * side, pz = -tx * side;   // perpendicular (lado)
        const ix = x + px * hw, iz = z + pz * hw, ox = x + px * (hw + sw), oz = z + pz * (hw + sw);
        L.push([ix, y, iz]); R.push([ox, y, oz]); A.push(along);
        const mx = (ix + ox) / 2, mz = (iz + oz) / 2;
        // canteiro central: a outra pista da mesma avenida logo ao lado -> grama e árvores grandes, sem calçada
        const med = onOther(x + px * (hw + 7), z + pz * (hw + 7), id, 4, true);
        ok.push(!med && !onOther(mx, mz, id, 0.6));
        if (med && i % 3 === 1) {
          const tx2 = x + px * (hw + 3.5), tz2 = z + pz * (hw + 3.5);
          if (!onOther(tx2, tz2, id, 1.5) && !naCiclo(tx2, tz2)) trees.push(tx2, ground(tx2, tz2), tz2, 9 + 7 * rnd(tx2, tz2, 5));
          continue;
        }
        // árvores de calçada na borda externa; postes a cada ~34 m num dos lados
        const edge = [x + px * (hw + sw - 0.5), z + pz * (hw + sw - 0.5)];
        if (ok[i] && !(flags & (side === 1 ? 32 : 64)) && !(flags & 4096) && !onOther(edge[0], edge[1], id, 6, false, y + 1) && i % 4 === 2 && cls <= 6 && !noPiso(edge[0], y, edge[1]) && rnd(edge[0], edge[1], 1) < (cls <= 4 ? 0.5 : 0.25)) {
          const yy = y;                                                  // na calçada (cota da pista + guia), não no terreno
          (rnd(edge[0], edge[1], 2) < 0.28 ? palms : trees).push(edge[0] + px * 0.1, yy, edge[1] + pz * 0.1, 6 + 8 * rnd(edge[0], edge[1], 3));
        }
      }
      // postes só do lado direito (side=1) em vias com fiação (não em rodovia nem trilha)
      if ((side === 1 && cls >= 2 && cls <= 7 || side === 1 && cls === 15) && !(flags & 131104)) {   // 131072: rua sem fiação; side 1 = normal (tz,-tx) = esquerda do registro; 32: sem calçada ali
        let next = POLE_EVERY * rnd(xyz[0], xyz[2], 4), prev = null;
        for (let i = 0; i < n; i++) {
          if (A[i] < next) continue;
          next = A[i] + POLE_EVERY;
          const pi = Math.max(i - 1, 0), ni = Math.min(i + 1, n - 1);
          const tx = xyz[ni * 3] - xyz[pi * 3], tz = xyz[ni * 3 + 2] - xyz[pi * 3 + 2];
          const tl = Math.hypot(tx, tz) || 1;
          const px = tz / tl, pz = -tx / tl, x = xyz[i * 3] + px * (hw + 0.45), z = xyz[i * 3 + 2] + pz * (hw + 0.45);
          const y = xyz[i * 3 + 1] + 0.15;                           // pé na calçada (pista erguida: não afunda no terreno)
          if (slab(x, y, z) || noPiso(x, y, z) || onOther(x, z, id, 0.3) || onOther(x, z, -1, -0.1) || onOther(x, z, id, 2.5, false, y + 1)) { prev = null; continue; }   // nem colado no muro/tabuleiro de pista mais alta
          poles.push([x, y, z, Math.atan2(-px, -pz)]);   // braço aponta para a rua
          if (prev) for (const h of [7.9, 8.1, 7.4]) wires.push(prev[0], prev[1] + h, prev[2], x, y + h, z);
          prev = [x, y, z];
        }
      }
    }
  });

  const g = new THREE.Group();
  if (poles.length) {
    const im = new THREE.InstancedMesh(POLE_GEO, poleMat, poles.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    poles.forEach(([x, y, z, a], i) => im.setMatrixAt(i, m.compose(p.set(x, y - 0.2, z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, a), s)));
    im.castShadow = true;
    g.add(im);
  }
  if (wires.length) {
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    g.add(new THREE.LineSegments(lg, wireMat));
  }
  g.userData.trees = trees; g.userData.palms = palms;
  return g;
}

// palmeira: tronco fino + 9 folhas arqueadas
const leaf = new THREE.BoxGeometry(0.5, 0.04, 3.2).translate(0, 0, 1.6);
const leaves = [];
for (let i = 0; i < 9; i++) {
  const l = leaf.clone();
  l.rotateX(0.35 + (i % 2) * 0.25); l.rotateY(i * Math.PI * 2 / 9);
  leaves.push(l);
}
export const PALM_CROWN = THREE.mergeGeometries(leaves);
export const PALM_TRUNK = new THREE.CylinderGeometry(0.16, 0.22, 1, 6, 1, true).translate(0, 0.5, 0);
PALM_CROWN.userData.own = PALM_TRUNK.userData.own = false;

// ---------------------------------------------------------------- ciclovias (tools/ciclo.py): [largura, metro inicial, estações de 8: borda esq. x y z base, borda dir. x y z base]
// fita vermelha por cima do que houver embaixo; a lateral só aparece onde ela fica acima do chão (laje na grama)
// assenta a fita no que o quarteirão desenha de fato (asfalto de estacionamento, bico de grama entre ruas, calçada, trilho): sobe o que ficou por baixo; mais de 0,65 m é mureta, não piso
// R. Manoel Borba Gato (Street View de 2024/2025): ciclofaixa só de linhas no asfalto, no lado sul até a R. Antônio Dias Adamo, cruza de vermelho e segue no lado norte até a R. Brás Cubas, onde acaba
const CRUA = [[-2268.5, -1447, 3], [-2276, -2268.5, 1], [-2341, -2276, 4], [-2354, -2341, 1], [-2362, -2354, -1], [-2368, -2362, 1]], naBorba = (x, z) => x > -2368 && x < -1447 && z > -855 && z < -825;   // [x0, x1, tipo do trecho; -1 = sem pintura, por baixo do zebrado]
export const pistaUnica = (x, z) => x > -2408 && x < -1447 && z > -850 && z < (x < -2345 ? -812 : -826);                        // a mesma rua: uma faixa só, sem tracejado
export function desviaCiclo(ci) {
  for (const r of ci || []) { const q = r[2], c = [...q], media = i => { let t = 0, n = 0; for (let j = Math.max(1, i - 80); j <= Math.min(c.length - 1, i + 80); j += 4) if (j % 4 === 1) { t += c[j]; n++; } return t / n; }; let fim = 0;
    for (let i = 0; i < q.length; i += 8) { const x = (q[i] + q[i + 4]) / 2, z = (q[i + 2] + q[i + 6]) / 2; if (x < -2368 && x > -2453 && z > -846 && z < -775) { fim = fim || i; continue; }
      if (!naBorba(x, z)) continue; const t = Math.min(1, Math.max(0, (-2268.5 - x) / 7.5)), v = 5.8 * t * t * (3 - 2 * t) + 2.6 * Math.min(1, Math.max(0, (-2347 - x) / 18)), y = 0.3 * Math.min(1, v), nx = (q[i + 4] - q[i]) / r[0], nz = (q[i + 6] - q[i + 2]) / r[0];
      for (const j of [0, 4]) { q[i + j] += nx * v; q[i + j + 2] += nz * v; if (v) { q[i + j + 1] += media(i + 1) - c[i + j + 1] - y; q[i + j + 3] = q[i + j + 1] - 0.05; } } }
    if (fim) r[2] = q.slice(0, fim); }
  return ci;                                                                                             // a cota baixa 30 cm no lado novo: pousaCiclo assenta a fita no asfalto de lá
}
export function pousaCiclo(ci, group) {
  const G = new Map(), k = (x, z) => Math.floor(x / 4) * 65536 + Math.floor(z / 4);
  const fora = (q, i, j) => { const x = q[i + j] - q[i + 4 - j], z = q[i + j + 2] - q[i + 6 - j], l = Math.hypot(x, z) || 1; return [q[i + j] + x / l * 0.7, q[i + j + 2] + z / l * 0.7]; };   // pé da rampinha, 0,7 m para fora da borda
  let piso = 0;                                                                                            // tipo do piso achado pelo último topo()
  const poe = (t, kd = 11, M = G) => { const d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]); if (Math.abs(d) < 1e-3) return;      // em pé: não é piso
    for (let x = Math.floor(Math.min(t[0], t[3], t[6]) / 4); x <= Math.floor(Math.max(t[0], t[3], t[6]) / 4); x++) for (let z = Math.floor(Math.min(t[2], t[5], t[8]) / 4); z <= Math.floor(Math.max(t[2], t[5], t[8]) / 4); z++) M.get(x * 65536 + z)?.push([t, d, kd]); };
  const topo = (x, z, y0, y1, M = G) => { let h = -Infinity;                                                     // piso mais alto entre as cotas y0 e y1
    for (const [t, d, kd] of M.get(k(x, z)) || []) { const a = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d, b = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d, c = 1 - a - b;
      if (a >= 0 && b >= 0 && c >= 0) { const y = a * t[1] + b * t[4] + c * t[7]; if (y > y0 && y < y1 && y > h) { h = y; piso = kd; } } }
    return h; };
  for (const [, , q] of ci) for (let i = 0; i < q.length; i += 8) for (const j of [0, 4]) for (const [x, z] of [[q[i + j], q[i + j + 2]], fora(q, i, j)]) G.set(k(x, z), []);
  const FT = new Map([...G.keys()].map(c => [c, []]));                                                    // a própria fita
  for (const [, , q] of ci) for (let i = 0; i + 15 < q.length; i += 8) { const p = j => [q[i + j], q[i + j + 1], q[i + j + 2]]; poe([...p(0), ...p(4), ...p(8)], 11, FT); poe([...p(4), ...p(12), ...p(8)], 11, FT); }
  for (const o of group.children) { const A = o.geometry?.attributes; if (!A?.kind || !A.width) continue;
    if (A.kind.array[0] === 21) for (let v = 0, P = A.position.array; v < P.length; v += 3) if (FT.get(k(P[v], P[v + 2]))?.length) {   // canto de calçada empinada no meio da fita: desce para baixo dela
      const h = topo(P[v], P[v + 2], P[v + 1] - 2.5, P[v + 1] - 0.25, FT); if (h > -Infinity) P[v + 1] = h - 0.04; }
    const P = A.position.array, I = o.geometry.index?.array, n = I ? I.length : A.position.count;
    for (let i = 0; i < n; i += 3) poe([0, 1, 2].flatMap(j => { const v = (I ? I[i + j] : i + j) * 3; return [P[v], P[v + 1], P[v + 2]]; }), A.kind.array[I ? I[i] : i]); }
  for (const r of ci) { const q = r[2], n = q.length / 8, borda = [0, 4].map(l => { const s = new Float32Array(n);        // altura a subir em cada borda: iguais, menos onde a fita passa entre duas pistas de cota diferente (Borba Gato)
    for (let i = 0; i < n; i++) for (const m of i + 1 < n ? [0, 0.33, 0.67] : [0]) for (let f = 0; f <= 1; f += 0.125) { if (naBorba(q[i * 8], q[i * 8 + 2]) && (l ? f < 0.5 : f > 0.5)) continue;
      const [x, y, z] = [0, 1, 2].map(j => { const e = h => q[h + j] + (q[h + 4 + j] - q[h + j]) * f; return e(i * 8) * (1 - m) + (m && e(i * 8 + 8) * m); });
      const h = topo(x, z, y - 0.025, y + 0.625) + 0.025 - y; if (h > 0) { s[i] = Math.max(s[i], h); if (m) s[i + 1] = Math.max(s[i + 1], h); } }     // mais de 0,65 m é mureta, não piso
    const cru = s.slice();
    for (let i = 1; i < n; i++) s[i] = Math.max(s[i], s[i - 1] - 0.25);                                     // rampa de 25% até o trecho erguido
    for (let i = n - 2; i >= 0; i--) s[i] = Math.max(s[i], s[i + 1] - 0.25);
    const mx = s.map((_, i) => Math.max(...s.subarray(Math.max(0, i - 2), i + 3))); for (let i = 0; i < n; i++) { const v = mx.subarray(Math.max(0, i - 2), i + 3); s[i] = v.reduce((a, b) => a + b) / v.length; } return s.map((v, i) => naBorba(q[i * 8], q[i * 8 + 2]) ? cru[i] : v); });   // sem ondinhas
    const o = r[2] = q.map((v, i) => i % 4 === 1 ? v + borda[i % 8 >> 2][i >> 3] : v);
    for (let i = 0; i < o.length; i += 8) for (const j of [0, 4]) { const [x, z] = fora(o, i, j), h = topo(x, z, o[i + j + 3], o[i + j + 1] + 0.05); if (h > -Infinity) o[i + j + 3] = Math.min(h, o[i + j + 1]); }   // a lateral desce só até o asfalto ou a calçada ao lado
    r[3] = trechos(o, (x, y, z) => { if (topo(x, z, y - 0.8, y + 0.06) === -Infinity) return 0; const a = piso % 50; return a <= 8 || a === 15 || a === 25 ? 1 : a === 20 || a === 21 || a === 9 || a === 10 ? r[3] === 1 ? 0 : 2 : 0; });
    const zona = CRUA.flatMap(([x0, x1, tp]) => { const I = []; for (let i = 0; i < n; i++) if (o[i * 8] > x0 && o[i * 8] <= x1 && naBorba(o[i * 8], o[i * 8 + 2])) I.push(i); return I.length > 1 ? [[tp, I[0], I[0], Math.min(n - 1, I.at(-1) + 1), Math.min(n - 1, I.at(-1) + 1)]] : []; });
    if (zona.length) { const a = zona[0][1], b = zona.at(-1)[3]; r[3] = [...r[3].flatMap(([tp, l0, r0, l1, r1]) => [[tp, l0, r0, Math.min(l1, a), Math.min(r1, a)], [tp, Math.max(l0, b), Math.max(r0, b), l1, r1]].filter(t => t[3] - t[1] > 0.01 && t[4] - t[2] > 0.01)), ...zona]; }
    const p = i => [o[i], o[i + 1] - 0.04, o[i + 2]];
    for (let i = 0; i + 15 < o.length; i += 8) { poe([...p(i), ...p(i + 4), ...p(i + 8)]); poe([...p(i + 4), ...p(i + 12), ...p(i + 8)]); } }   // o ramal que vem depois chega na altura desta
}
// por onde a fita passa: 0 leito próprio (vermelho inteiro), 1 travessia de pista, 2 calçada. Devolve [tipo, começo esq., começo dir., fim esq., fim dir.], em estações
function trechos(q, tipo) {
  const n = q.length / 8 - 1, at = (t, f) => { const i = Math.min(n - 1, Math.floor(t)) * 8, m = t - i / 8; return [0, 1, 2].map(j => (q[i + j] * (1 - f) + q[i + 4 + j] * f) * (1 - m) + (q[i + 8 + j] * (1 - f) + q[i + 12 + j] * f) * m); };
  if (n < 1) return [];
  const T = [0], M = [0];                                                                                 // amostras a cada ~0,4 m: estação e metro
  for (let i = 0; i < n; i++) { const a = at(i, 0.5), b = at(i + 1, 0.5), l = Math.hypot(a[0] - b[0], a[2] - b[2]), c = Math.max(1, Math.round(l / 0.4)), m0 = M[M.length - 1]; for (let j = 1; j <= c; j++) { T.push(i + j / c); M.push(m0 + l * j / c); } }
  const linha = f => { const R = [];                                                                      // [tipo, 1ª amostra]
    T.forEach((t, i) => { const v = tipo(...at(t, f)); if (!R.length || R[R.length - 1][0] !== v) R.push([v, i]); });
    for (let i = 0; i < R.length && R.length > 1;) { const fim = i + 1 < R.length ? M[R[i + 1][1]] : M[M.length - 1];
      if (fim - M[R[i][1]] >= 1.2) { i++; continue; }                                                     // retalho: some no vizinho
      if (i) R.splice(i, 1); else { R[1][1] = 0; R.shift(); }
      if (i && i < R.length && R[i][0] === R[i - 1][0]) R.splice(i, 1);
      i = Math.max(0, i - 1); }
    for (let i = 1; i + 1 < R.length;) if (R[i][0] === 0 && R[i - 1][0] === 2 && R[i + 1][0] === 2 && M[R[i + 1][1]] - M[R[i][1]] < 12) R.splice(i, 2); else i++;   // vão curto na calçada: continua calçada
    return R; };
  const c = linha(0.5), l = linha(0.08), r = linha(0.92), par = l.length === c.length && r.length === c.length && c.every((v, i) => l[i][0] === v[0] && r[i][0] === v[0] && Math.abs(M[l[i][1]] - M[r[i][1]]) < 5), [L, D] = par ? [l, r] : [c, c];
  return c.map(([v], i) => { const e = R => i + 1 < R.length ? T[R[i + 1][1]] : n, m = R => M[i + 1 < R.length ? R[i + 1][1] : M.length - 1] - M[R[i][1]];
    return [v === 1 && m(c) > 40 ? 0 : v, T[L[i][1]], T[D[i][1]], e(L), e(D)]; });                       // mais de 40 m na pista é ciclofaixa, não travessia
}
export function buildCycleways(ci) {
  const P = [], N = [], F = [], K = [], W = [];
  for (const [w, s0, q, tr] of ci) for (let i = 0, s = s0; i + 15 < q.length; i += 8) {
    const A = q.slice(i, i + 4), B = q.slice(i + 4, i + 8), C = q.slice(i + 8, i + 12), D = q.slice(i + 12, i + 16), t = s + Math.hypot(A[0] + B[0] - C[0] - D[0], A[2] + B[2] - C[2] - D[2]) / 2;
    const put = (v, k, n) => { for (const [p, u, l] of v) { P.push(p[0], p[1], p[2]); N.push(...n); F.push(...(k === 24 ? [p[0], p[2]] : [u, l])); K.push(k); W.push(w); } };
    const mix = (p, o, m) => m === 0 ? p : m === 1 ? o : p.map((v, j) => v + (o[j] - v) * m), corta = v => Math.max(0, Math.min(1, v - i / 8));
    for (const [tp, l0, r0, l1, r1] of tr || [[0, 0, 0, 1e9, 1e9]]) {
      if (tp < 0) continue;
      const la = corta(l0), lb = corta(l1), ra = corta(r0), rb = corta(r1), e = i / 8; if (Math.max(l1, r1) <= e || Math.min(l0, r0) >= e + 1) continue;
      let g = [[0, 0], [1, 0], [1, 1], [0, 1]];                                                             // célula [través, ao longo] recortada pelas retas de começo e fim do trecho: borda oblíqua sem serrilhado
      for (const [x, y, sg] of [[l0 - e, r0 - e, 1], [l1 - e, r1 - e, -1]]) { const dist = v => (v[1] - x - (y - x) * v[0]) * sg;
        g = g.flatMap((v, j) => { const o = g[(j + 1) % g.length], dv = dist(v), dO = dist(o), r = dv >= 0 ? [v] : []; if (dv * dO < 0) { const m = dv / (dv - dO); r.push([v[0] + (o[0] - v[0]) * m, v[1] + (o[1] - v[1]) * m]); } return r; }); }
      if (g.length < 3) continue;
      const a = mix(A, C, la), c = mix(A, C, lb), b = mix(B, D, ra), d = mix(B, D, rb), G = g.map(([u, v]) => [mix(mix(A, C, v), mix(B, D, v), u), u, s + (t - s) * v]);
      for (let j = 1; j + 1 < G.length; j++) put([G[0], G[j], G[j + 1]], [11, 31, 32, 35, 36][tp], [0, 1, 0]);
      for (const [p, o, g] of [[a, c, 1], [b, d, -1]]) {
        const h0 = p[3], h1 = o[3], l = Math.hypot(o[0] - p[0], o[2] - p[2]); if (l < 1e-3 || p[1] - h0 < 0.06 && o[1] - h1 < 0.06) continue;
        const nx = (o[2] - p[2]) / l * g, nz = -(o[0] - p[0]) / l * g, larga = tp !== 1 && Math.max(p[1] - h0, o[1] - h1) > 0.3, f = larga ? 0.7 : 0,   // desnível maior: rampinha de grama de 0,7 m (na travessia, face de asfalto em pé)
          p1 = [p[0] + nx * f, h0 - 0.1, p[2] + nz * f], o1 = [o[0] + nx * f, h1 - 0.1, o[2] + nz * f], v = [[p, 0, 0], [p1, 0, 0], [o, 0, 0], [o, 0, 0], [p1, 0, 0], [o1, 0, 0]];
        put(g > 0 ? v : [0, 2, 1, 3, 5, 4].map(j => v[j]), tp === 1 ? 25 : larga ? 24 : 22, larga ? [nx * 0.5, 0.85, nz * 0.5] : [nx, 0, nz]); } }
    s = t; }
  const g = new THREE.BufferGeometry();
  for (const [n, a, s] of [['position', P, 3], ['normal', N, 3], ['fac', F, 2], ['kind', K, 1], ['width', W, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  return g;
}
// eixo das ciclovias como registro de via [11, largura, 0, -1, xyz] (minimapa) e teste "está sobre a ciclovia?" (postes e árvores)
export const eixoCiclo = (ci = []) => ci.map(([w, , q]) => { const o = []; for (let i = 0; i < q.length; i += 8) o.push((q[i] + q[i + 4]) / 2, (q[i + 1] + q[i + 5]) / 2, (q[i + 2] + q[i + 6]) / 2); return [11, w, 0, -1, o]; });
export function sobreCiclo(ci, folga = 0.4) {
  const g = new Map(), k = (x, z) => Math.floor(x / 4) + ',' + Math.floor(z / 4);
  for (const [, w, , , o] of eixoCiclo(ci)) for (let i = 0; i < o.length; i += 3) { const c = k(o[i], o[i + 2]); (g.get(c) || g.set(c, []).get(c)).push([o[i], o[i + 2], w / 2 + folga, o[i + 1]]); }
  return (x, z, y) => { for (let a = -4; a <= 4; a += 4) for (let b = -4; b <= 4; b += 4) for (const [u, v, r, h] of g.get(k(x + a, z + b)) || []) if (Math.hypot(u - x, v - z) < r && (y === undefined || Math.abs(h - y) < 1)) return true;   // com cota: só no mesmo nível
    return false; };
}

// calçadas prontas do build: área contínua (tri: x,y,z) + contorno vertical (x0,z0,ytopo0,ybase0,x1,z1,ytopo1,ybase1)
export function buildSidewalks(sw, swe, swv, swb, piso = 21) {
  const P = [], N = [], F = [], K = [], W = [], fora = new Set(), ar = (a, b, c, d) => a < c || a === c && b < d ? [a, b, c, d].join() : [c, d, a, b].join();   // fora: arestas dos panos não desenhados
  const put = (x, y, z, nx, ny, nz, fa, fb, k) => { P.push(x, y, z); N.push(nx, ny, nz); F.push(fa, fb); K.push(k); W.push(1); };
  for (let i = 0; i < sw.length; i += 9) {
    const ax = sw[i], az = sw[i + 2], bx = sw[i + 3], bz = sw[i + 5], cx = sw[i + 6], cz = sw[i + 8];
    const up = (bz - az) * (cx - ax) - (bx - ax) * (cz - az) >= 0;   // vira para cima
    const ux = bx - ax, uy = sw[i + 4] - sw[i + 1], uz = bz - az, vx = cx - ax, vy = sw[i + 7] - sw[i + 1], vz = cz - az;
    const ny = Math.abs(uz * vx - ux * vz), nh = Math.hypot(uy * vz - uz * vy, ux * vy - uy * vx);
    if (nh > ny * 0.8 && Math.max(sw[i + 1], sw[i + 4], sw[i + 7]) - Math.min(sw[i + 1], sw[i + 4], sw[i + 7]) > 1) { fora.add(ar(ax, az, bx, bz)).add(ar(bx, bz, cx, cz)).add(ar(cx, cz, ax, az)); continue; }   // > 80%: ligava a calçada da via alta à de baixo (pano escorrendo no barranco)
    const o = up ? [0, 3, 6] : [0, 6, 3];
    for (const j of o) put(sw[i + j], sw[i + j + 1], sw[i + j + 2], 0, 1, 0, sw[i + j], sw[i + j + 2], piso);
  }
  for (let i = 0; i < swe.length; i += 2) {
    const u = swe[i], v = swe[i + 1]; if (u === v) continue;
    const x0 = swv[u * 3], t0 = swv[u * 3 + 1], z0 = swv[u * 3 + 2], b0 = swb[u], x1 = swv[v * 3], t1 = swv[v * 3 + 1], z1 = swv[v * 3 + 2], b1 = swb[v];
    const l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (z1 - z0) / l, nz = -(x1 - x0) / l;
    if (Math.abs(t1 - t0) > 1 && Math.abs(t1 - t0) > 0.8 * l || fora.size && fora.has(ar(x0, z0, x1, z1))) continue;
    const q = [[x0, t0, z0, 0], [x1, t1, z1, l], [x1, b1, z1, l], [x0, t0, z0, 0], [x1, b1, z1, l], [x0, b0, z0, 0]];
    // lado do contorno não é conhecido: as duas faces (barato, poucas arestas)
    for (const s of [1, -1]) for (const [x, y, z, a] of s > 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]]) put(x, y, z, nx * s, 0, nz * s, a, y, 22);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('fac', new THREE.Float32BufferAttribute(F, 2));
  geo.setAttribute('kind', new THREE.Float32BufferAttribute(K, 1));
  geo.setAttribute('width', new THREE.Float32BufferAttribute(W, 1));
  return geo;
}

// ---------------------------------------------------------------- estacionamentos (tools/estac.py)
// piso de asfalto (25; 13 = chão batido; 34 = terra laranja de obra; 22 = calçada de concreto), vagas (30: x = 0 boca .. 1 fundo, y = 0 .. 1 de linha a linha) e borda até o chão
export function buildParking({ pv, pi = [], pk, pe = [], vg = [] }) {
  const P = [], N = [], F = [], K = [], W = [];
  const put = (x, y, z, nx, ny, nz, a, b, k) => { P.push(x, y, z); N.push(nx, ny, nz); F.push(a, b); K.push(k); W.push(1); };
  const cima = (v, k) => {                                              // v: 3 x [x, y, z, fa, fb], virado para cima
    const [a, b, c] = v, up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) >= 0;
    for (const q of up ? [a, b, c] : [a, c, b]) put(q[0], q[1], q[2], 0, 1, 0, q[3], q[4], k); };
  for (let i = 0; i < pi.length; i += 3) cima([0, 1, 2].map(j => { const o = pi[i + j] * 3; return [pv[o], pv[o + 1], pv[o + 2], pv[o], pv[o + 2]]; }), [25, 13, 22, 33, 29, 34, 24][pk ? pk[pi[i]] : 0]);
  for (let i = 0; i < vg.length; i += 12) {
    const q = [[0, 0], [0, 1], [1, 1], [1, 0]].map((f, j) => [vg[i + j * 3], vg[i + j * 3 + 1], vg[i + j * 3 + 2], ...f]);
    cima([q[0], q[1], q[2]], 30); cima([q[0], q[2], q[3]], 30); }
  for (let i = 0; i < pe.length; i += 8) {
    const [x0, y0, z0, b0, x1, y1, z1, b1] = pe.slice(i, i + 8), l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (z1 - z0) / l, nz = -(x1 - x0) / l;
    const q = [[x0, y0, z0], [x1, y1, z1], [x1, b1, z1], [x0, y0, z0], [x1, b1, z1], [x0, b0, z0]];
    for (const s of [1, -1]) for (const j of s > 0 ? [0, 1, 2, 3, 4, 5] : [0, 2, 1, 3, 5, 4]) put(...q[j], nx * s, 0, nz * s, 0, q[j][1], 22); }
  const g = new THREE.BufferGeometry();
  for (const [n, a, s] of [['position', P, 3], ['normal', N, 3], ['fac', F, 2], ['kind', K, 1], ['width', W, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  return g;
}

// ---------------------------------------------------------------- linhas de transmissão
// torre treliçada de circuito duplo (referência: Street View da R. Luís Antônio de Castro, 2025), altura 1, mísulas no eixo x.
// pontas casam com TIPS6/TIPS3/TOP em tools/build.py
function bar(a, b, t) {                       // barra fina de a até b
  const d = new THREE.Vector3().subVectors(b, a), L = d.length();
  const g = new THREE.BoxGeometry(t, L, t).translate(0, L / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate(a.x, a.y, a.z);
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TOWER = (() => {
  const P = [], t = 0.008;
  const hw = y => y < 0.56 ? 0.1 - 0.11 * y : 0.035;         // meia largura do fuste
  const lv = [0, 0.14, 0.28, 0.42, 0.56, 0.62, 0.68, 0.75, 0.81, 0.88, 0.94, 1.0];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]])           // 4 montantes
    for (let i = 0; i < lv.length - 1; i++) P.push(bar(V(sx * hw(lv[i]), lv[i], sz * hw(lv[i])), V(sx * hw(lv[i + 1]) * (lv[i + 1] === 1 ? 0.2 : 1), lv[i + 1], sz * hw(lv[i + 1]) * (lv[i + 1] === 1 ? 0.2 : 1)), t));
  for (let i = 0; i < lv.length - 2; i++) {                               // contraventamento em X nas 4 faces
    const a = lv[i], b = lv[i + 1], ha = hw(a), hb = hw(b);
    for (const [ux, uz, vx, vz] of [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]]) {
      P.push(bar(V(ux * ha, a, uz * ha), V(vx * hb, b, vz * hb), t * 0.7));
      P.push(bar(V(vx * ha, a, vz * ha), V(ux * hb, b, uz * hb), t * 0.7));
    }
  }
  for (const [ax, ay] of [[0.2, 0.62], [0.24, 0.75], [0.2, 0.88]]) for (const s of [1, -1]) {   // mísulas (treliça triangular)
    P.push(bar(V(s * 0.035, ay, 0.03), V(s * ax, ay, 0), t)); P.push(bar(V(s * 0.035, ay, -0.03), V(s * ax, ay, 0), t));
    P.push(bar(V(s * 0.035, ay + 0.04, 0), V(s * ax, ay, 0), t * 0.8));
    P.push(bar(V(s * ax, ay, 0), V(s * ax, ay - 0.035, 0), t * 0.6));                // cadeia de isoladores
  }
  const g = THREE.mergeGeometries(P.map(q => q.toNonIndexed ? q.toNonIndexed() : q)); g.userData.own = false; return g;
})();
const towerMat = share('towerMat', toon({ color: 0x8f9396 }));
share('tower', TOWER);
const cableMat = share('cableMat', fadeLine(0x4a4a4a, 0.5, 300, 1600));
// pt: [x, y, z, ângulo, altura]; pw: [x0, y0, z0, x1, y1, z1] por vão de cabo (catenária aproximada por parábola)
export function buildPower(pt, pw) {
  const g = new THREE.Group();
  if (pt.length) {
    const n = pt.length / 5, im = new THREE.InstancedMesh(TOWER, towerMat, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const h = pt[i * 5 + 4]; im.setMatrixAt(i, m.compose(p.set(pt[i * 5], pt[i * 5 + 1] - 0.5, pt[i * 5 + 2]), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, pt[i * 5 + 3]), s.set(h, h, h))); }
    im.castShadow = true; g.add(im);
  }
  if (pw.length) {
    const P = [], K = 10;
    for (let i = 0; i < pw.length; i += 6) {
      const [x0, y0, z0, x1, y1, z1] = pw.slice(i, i + 6), sag = 0.03 * Math.hypot(x1 - x0, z1 - z0);
      for (let k = 0; k < K; k++) for (const u of [k / K, (k + 1) / K]) P.push(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - 4 * sag * u * (1 - u), z0 + (z1 - z0) * u);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.add(new THREE.LineSegments(geo, cableMat));
  }
  return g;
}

// ---------------------------------------------------------------- viadutos e passarelas
// referências: Street View 2025 — Viaduto Pe. Rodolfo Komorek (tabuleiro de vigas, barreira New Jersey, pilares com travessa)
// e passarela da Av. Jorge Zarur (laje fina sobre pilar único, guarda-corpo metálico).
// perfis em (deslocamento para fora da borda, altura sobre a pista); a face olha para a direita do sentido do perfil
const PROF_VIA = [[0, -1.4], [0, 0.95], [-0.2, 0.95], [-0.3, 0.3], [-0.42, 0.08], [-0.42, 0]];
const PROF_PAS = [[0, -0.6], [0, 0.15], [-0.15, 0.15], [-0.15, 0]];
const RAILS = [[0.2, 0.05], [0.55, 0.04], [1.08, 0.06]];               // gradil: altura, espessura
const FENCE = [[1.6, 0.05], [2.35, 0.06]];                             // alambrado sobre a New Jersey (Komorek)
// linha do canteiro central (defensa, mureta, grama) sem invadir pista: centrada entre as bordas internas das duas pistas e
// interrompida onde outra rua cruza e nas faixas de pedestre. Devolve os pedaços livres, como [x, y, z, ...]
function freeLine(q, all) {
  const P = []; for (let k = 0; k + 5 < q.length; k += 3) { const L = Math.hypot(q[k + 3] - q[k], q[k + 5] - q[k + 2]), S = Math.max(1, Math.ceil(L)); for (let s = k ? 1 : 0; s <= S; s++) P.push([0, 1, 2].map(d => q[k + d] + (q[k + 3 + d] - q[k + d]) * s / S)); }
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  const R = []; for (const [cls, w, , , xyz] of all) if (cls <= 8 || cls === 15) for (let k = 0; k + 5 < xyz.length; k += 3) { const a = xyz.slice(k, k + 6), m = w / 2 + 6;
    if (Math.max(a[0], a[3]) > x0 - m && Math.min(a[0], a[3]) < x1 + m && Math.max(a[2], a[5]) > z0 - m && Math.min(a[2], a[5]) < z1 + m) R.push([...a, w / 2]); }
  const shift = [], cross = P.map((p, i) => { const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, P.length - 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, tx = (b[0] - a[0]) / l, tz = (b[2] - a[2]) / l;
    let lo = -Infinity, hi = Infinity, c = false;                       // bordas internas à direita e à esquerda, em metros à esquerda da linha
    for (const [ax, ay, az, bx, by, bz, hw] of R) { const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 0.05) continue; const t = ((p[0] - ax) * dx + (p[2] - az) * dz) / (L * L); if (t < 0 || t > 1 || Math.abs(ay + (by - ay) * t - p[1]) > 1.5) continue;
      const u = (ax + dx * t - p[0]) * tz - (az + dz * t - p[2]) * tx, par = Math.abs(tx * dx + tz * dz) / L > 0.9;
      if (!par) { if (Math.hypot(ax + dx * t - p[0], az + dz * t - p[2]) < hw - 0.3) c = true; }
      else if (u > 0) hi = Math.min(hi, u - hw); else lo = Math.max(lo, u + hw); }
    const u = hi < 6 && lo > -6 ? Math.max(-2.5, Math.min(2.5, (hi + lo) / 2)) : hi < 0.3 && lo < -6 ? hi - 0.3 : lo > -0.3 && hi > 6 ? lo + 0.3 : 0;
    shift.push([u, tz, -tx, Math.max(u - hi, lo - u)]);                  // último: quanto ainda entra no asfalto
    return c || shift[i][3] > 1.6; });
  const cut = P.map((p, i) => cross.slice(Math.max(0, i - 6), i + 7).some(Boolean) || nearCrossing(p[0], p[2], 3.5));   // 6 m: faixa e retenção
  for (const I of [P.map((_, i) => i), P.map((_, i) => P.length - 1 - i)]) { let n = 0; for (const i of I) n = cut[i] ? 0 : n < 0 ? n : shift[i][3] > 0.5 && n < 25 ? (cut[i] = true, n + 1) : -1; }   // ponta que avança onde as pistas se juntam
  const out = [[]];
  P.forEach((p, i) => {
    if (cut[i]) { if (out.at(-1).length) out.push([]); return; }
    let s = 0, n = 0; for (let k = Math.max(0, i - 10); k <= Math.min(P.length - 1, i + 10); k++) { s += shift[k][0]; n++; }
    out.at(-1).push(p[0] + shift[i][1] * s / n, p[1], p[2] + shift[i][2] * s / n); });
  return out.filter(o => o.length >= 9).map(o => { const d = [...o.slice(0, 3)]; for (let k = 3; k + 3 < o.length; k += 3) if (k / 3 % 4 === 0) d.push(o[k], o[k + 1], o[k + 2]); return d.concat(o.slice(-3)); });   // volta a trechos de 4 m
}

export function buildBridges(list, bp, bm = [], hgt = () => -1e9, walls = [], all = list, lost = new Set(), bc = [], ln = []) {   // lost: 'registro,lado,trecho' com talude descartado (buildRoads)
    // walls: [ax,az,bx,bz,ya,yb]* p/ colisão
  const P = [], N = [], F = [], K = [], W = [];
  const quad = (a, b, c, d, k, out) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1; n = n.map(q => q / l);
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) { [b, d] = [d, b]; n = n.map(q => -q); }
    for (const p of [a, b, c, a, c, d]) { P.push(...p); N.push(...n); F.push(p[0], p[2]); K.push(k); W.push(1); }
  };
  const box = (x, y, z, sx, sy, sz, a, k) => {                         // caixa sem fundo, sz ao longo do rumo a
    const ux = Math.sin(a), uz = Math.cos(a), lx = uz, lz = -ux;       // ao longo / lateral
    const c = (i, j, h) => [x + lx * sx / 2 * i + ux * sz / 2 * j, y + h, z + lz * sx / 2 * i + uz * sz / 2 * j];
    for (const [i, j, o] of [[1, 0, [lx, 0, lz]], [-1, 0, [-lx, 0, -lz]], [0, 1, [ux, 0, uz]], [0, -1, [-ux, 0, -uz]]]) {
      const p = i ? [[i, -1], [i, 1]] : [[-1, j], [1, j]];
      quad(c(...p[0], 0), c(...p[1], 0), c(...p[1], sy), c(...p[0], sy), k, o);
    }
    quad(c(-1, -1, sy), c(1, -1, sy), c(1, 1, sy), c(-1, 1, sy), k, [0, 1, 0]);
  };
  let onAll = null, onFlat = null;
  const SLB = [];                                                     // laje do meio (pistas gêmeas): quadriláteros [[x,z]*4, cota]
  for (const f of bm) for (let k = 0; k + 11 < f.length; k += 6) {
    const q = [[f[k], f[k + 2]], [f[k + 6], f[k + 8]], [f[k + 9], f[k + 11]], [f[k + 3], f[k + 5]]];
    const la = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]), lb = Math.hypot(q[3][0] - q[2][0], q[3][1] - q[2][1]);
    if (Math.max(la, lb) > 0.5 && Math.min(la, lb) > 0.25 * Math.max(la, lb)) SLB.push([q, (f[k + 1] + f[k + 4] + f[k + 7] + f[k + 10]) / 4]);
  }
  const onSlab = (x, y, z) => SLB.some(([q, h]) => {                   // dentro do quadrilátero ou a até 0,35 m dele
    if (Math.abs(h - y) > 0.9) return false;
    let c = false;
    for (let i = 0, j = 3; i < 4; j = i++) { const [ax, az] = q[i], [bx, bz] = q[j], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 0.35) return true;
      if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; }
    return c; });
  for (const rec of list) {
    const [cls, w, fl, , xyz, sm, tal] = rec;
    const foot = cls >= 9 && cls <= 14, n = xyz.length / 3, hw = w / 2;
    const ramp = !(fl & 1);                                           // acesso erguido: muro de arrimo até o chão, sem alambrado
    const C = [], O = [];                                             // centro e normal à esquerda por ponto
    const nb = e => {                                                // ponta colada noutro registro: ponto vizinho dele (normal de junta, muros fecham na curva)
      const x = xyz[e * 3], y = xyz[e * 3 + 1], z = xyz[e * 3 + 2], j = e ? e - 1 : 1, ux = x - xyz[j * 3], uz = z - xyz[j * 3 + 2];
      let best = null, bc = -2;                                         // várias pontas no mesmo nó (bifurcação): a continuação mais reta
      for (const r of all) { const q = r[4]; if (r === rec || q.length < 6) continue;
        for (const [k, k2] of [[0, 3], [q.length - 3, q.length - 6]]) if (Math.hypot(q[k] - x, q[k + 2] - z) < 0.3 && Math.abs(q[k + 1] - y) < 0.5) {
          const vx = q[k2] - x, vz = q[k2 + 2] - z, c = (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1);
          if (c > bc) { bc = c; best = [q[k2], q[k2 + 2]]; } } }
      return best; };
    const nb0 = nb(0), nb1 = nb(n - 1);
    for (let i = 0; i < n; i++) {
      const pi = Math.max(i - 1, 0), ni = Math.min(i + 1, n - 1);
      let tx = xyz[ni * 3] - xyz[pi * 3], tz = xyz[ni * 3 + 2] - xyz[pi * 3 + 2];
      if (i === 0 && nb0) { tx = xyz[ni * 3] - nb0[0]; tz = xyz[ni * 3 + 2] - nb0[1]; }
      if (i === n - 1 && nb1) { tx = nb1[0] - xyz[pi * 3]; tz = nb1[1] - xyz[pi * 3 + 2]; }
      const tl = Math.hypot(tx, tz) || 1;
      C.push([xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]]); O.push([tz / tl, -tx / tl]);
    }
    const at = (i, sd, o, h) => [C[i][0] + O[i][0] * sd * (hw + o), C[i][1] + h, C[i][2] + O[i][1] * sd * (hw + o)];
    const rail = (i, sd, off) => {                                    // defensa metálica (lâmina em W + postes a cada 2 m)
      const R = [[0, 0.5], [0, 0.82], [0.08, 0.82], [0.08, 0.5], [0, 0.5]];
      for (let j = 0; j < 4; j++) {
        const [o0, h0] = R[j], [o1, h1] = R[j + 1], no = h1 - h0, nh = -(o1 - o0);
        quad(at(i, sd, off + o0, h0), at(i + 1, sd, off + o0, h0), at(i + 1, sd, off + o1, h1), at(i, sd, off + o1, h1), 23, [O[i][0] * sd * no, nh, O[i][1] * sd * no]);
      }
      const L = Math.hypot(C[i + 1][0] - C[i][0], C[i + 1][2] - C[i][2]), a = Math.atan2(C[i + 1][0] - C[i][0], C[i + 1][2] - C[i][2]);
      for (let q = 0; q < L; q += 2) { const f = q / L, p = at(i, sd, off - 0.1, 0), r = at(i + 1, sd, off - 0.1, 0);
        box(p[0] + (r[0] - p[0]) * f, p[1] + (r[1] - p[1]) * f - 0.3, p[2] + (r[2] - p[2]) * f, 0.12, 1.1, 0.08, a, 23); }
      { const a = at(i, sd, off, 0), b = at(i + 1, sd, off, 0); walls.push(a[0], a[2], b[0], b[2], a[1], b[1]); }
    };
    const prof = foot ? PROF_PAS : PROF_VIA, T = -prof[0][1];
    // muro/mureta de um trecho: so = recuo para fora da borda; d0/d1 = quanto desce em cada ponta (null: só o perfil da ponte)
    // nunca dentro da pista de outra via na mesma cota: só os pedaços livres são desenhados; devolve true se saiu inteiro
    const wallSeg = (i, sd, so = 0, d0 = null, d1 = null, so1 = so, low = false) => {   // low: só a face do barranco, rente à pista
      const idx = onFlat || (onFlat = roadIndex(all, true)), me = all.indexOf(rec), S = Math.max(1, Math.ceil(Math.hypot(C[i + 1][0] - C[i][0], C[i + 1][2] - C[i][2]))), L = (u, v, f) => u.map((e, j) => e + (v[j] - e) * f), num = (u, v, f) => u === null ? null : u + (v - u) * f;
      const a = at(i, sd, so, 0), b = at(i + 1, sd, so1, 0), ln = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, free = Array.from({ length: S }, (_, s) => { const p = L(a, b, (s + 0.5) / S); if (idx(p[0], p[2], me, -0.6, false, p[1] - 1.2, p[1] + 1.2) || lost?.ciclo?.(p[0], p[2], p[1])) return false;
        const nx = (b[2] - a[2]) / ln * 0.6, nz = (a[0] - b[0]) / ln * 0.6, solo = (x, z) => idx(x, z, -1, 0, false, p[1] - 0.8, p[1] + 0.8) || onSlab(x, p[1], z) || lost.goreAt?.([x, p[1], z]);
        return !(solo(p[0] + nx, p[2] + nz) && solo(p[0] - nx, p[2] - nz)); });   // asfalto dos dois lados: muro solto no meio do entroncamento
      const under = free.map((_, s) => { const p = L(a, b, (s + 0.5) / S); return d0 !== null && idx(p[0], p[2], me, 0.3, false, -Infinity, p[1] - 3); });   // embaixo é faixa de outra via: só viga e parapeito, sem muro até o asfalto
      for (let s = 0; s < S; s++) if (free[s]) {
        let e = s; while (free[e] && under[e] === under[s]) e++;
        const k = C.length, x = 0.4 / ln, f0 = s / S - x, f1 = e / S + x;   // 0,4 m por cima do trecho seguinte: sem fresta na emenda
         C.push(L(C[i], C[i + 1], f0), L(C[i], C[i + 1], f1)); O.push(L(O[i], O[i + 1], f0), L(O[i], O[i + 1], f1));
        if (under[s]) wallRaw(k, sd, num(so, so1, f0), null, null, num(so, so1, f1)); else if (low) { const a0 = num(so, so1, f0) + 0.05, a1 = num(so, so1, f1) + 0.05; quad(at(k, sd, a0, -num(d0, d1, f0) - 0.3), at(k + 1, sd, a1, -num(d0, d1, f1) - 0.3), at(k + 1, sd, a1, 0), at(k, sd, a0, 0), 24, [O[k][0] * sd, 0.2, O[k][1] * sd]); }
        else wallRaw(k, sd, num(so, so1, f0), num(d0, d1, f0), num(d0, d1, f1), num(so, so1, f1));
        C.length = O.length = k; s = e - 1;
      }
      return free.every(Boolean);
    };
    const wallRaw = (i, sd, so = 0, d0 = null, d1 = null, so1 = so) => {   // so1: recuo na 2ª ponta
      { const a = at(i, sd, so, 0), b = at(i + 1, sd, so1, 0); walls.push(a[0], a[2], b[0], b[2], a[1], b[1]); }
      for (let j = 0; j < prof.length - 1; j++) {
        const [o0, h0] = prof[j], [o1, h1] = prof[j + 1], no = h1 - h0, nh = -(o1 - o0);   // normal no plano do perfil
        const out = [O[i][0] * sd * no, nh, O[i][1] * sd * no], base = j === 0 && d0 !== null, b0 = base ? -d0 - 0.3 : h0, b1 = base ? -d1 - 0.3 : h0;
        if (j === 0 && fl & 1024 && !ramp) {                           // 1024: viga creme + guarda-corpo de painéis verdes (26; 25 é o disco do cruzamento)
          quad(at(i, sd, o0, b0), at(i + 1, sd, o0, b1), at(i + 1, sd, o1, 0), at(i, sd, o1, 0), 22, out);
          quad(at(i, sd, o0, 0), at(i + 1, sd, o0, 0), at(i + 1, sd, o1, h1), at(i, sd, o1, h1), 26, out);
        } else quad(at(i, sd, so + o0, b0), at(i + 1, sd, so1 + o0, b1), at(i + 1, sd, so1 + o1, h1), at(i, sd, so + o1, h1), 22, out);
      }
    };
    // borda sem talude nem muro (encostada noutra via no build) com degrau de verdade ao lado: outra pista na mesma cota a até
    // 5 m -> piso até ela (canteiro do meio); só queda -> mureta até o chão
    const expose = (i0, sd, low = false) => {                        // low: muro previsto no build que não sai porque o eixo está rente ao chão
      if (!tal || foot || cls === 16 || Math.max(tal[2 + i0 * 4 + (sd > 0 ? 0 : 2)], tal[6 + i0 * 4 + (sd > 0 ? 0 : 2)]) === 9999) return false;   // 9999: lote replicado na beira
      const me = all.indexOf(rec), k = sd > 0 ? 0 : 1, no = j => { const r = tal[1 + j * 4 + k * 2]; if (r < 1.2) return r >= 0 || low; const p = at(j, sd, Math.max(0, tal[0] - hw) + r, 0); return r < 0.8 * (p[1] - hgt(p[0], p[2])); },   // talude mais em pé que 1:0,8 = fenda
        z0 = no(i0), z1 = no(i0 + 1), gone = lost.has(me + ',' + k + ',' + i0);
      if (!z0 && !z1 && !gone) return false;
      const so = Math.max(0, tal[0] - hw), idx = onFlat || (onFlat = roadIndex(all, true)), mix = (u, v, f) => u.map((e, j) => e + (v[j] - e) * f), S = 4;
      let drew = false;
      for (let s = 0; s < S; s++) {                                     // pedaços de ~1 m: pontas provisórias n e n+1 nas listas de centro/normal
        if (!gone && (s < S / 2 ? !z0 : !z1)) continue;                  // metade com talude
        const i = n;
        for (const f of [s / S, (s + 1) / S]) { C.push(mix(C[i0], C[i0 + 1], f)); O.push(mix(O[i0], O[i0 + 1], f)); }
        const pt = (f, o) => mix(at(i, sd, o, 0), at(i + 1, sd, o, 0), f);
        if (lost.isl?.(pt(0.5, 0.6))) continue;                           // ilha com piso próprio (remates.py)
        const gap = f => { for (let o = 0.3; o <= 5; o += 0.25) { const [x, y, z] = pt(f, o); if (idx(x, z, me, 0, false, y - 1.5, y + 1.5)) return o; } return null; };
        const g = gap(0.02) === null || gap(0.98) === null ? null : gap(0.5);   // pista vizinha só em parte do trecho: mureta, não piso pela metade
        const edge = f => { if (!lost.gore?.(pt(f, 0.4))) return so; let o = 0.5; while (o < 6 && lost.gore(pt(f, o))) o += 0.2; return o - 0.1; };   // piso do bico: a mureta vai na borda dele
        const e = edge(0.5), m = pt(0.5, g === null ? e + 0.8 : g / 2);
        if (g === null && e > so) { const q = pt(0.5, e + 0.6); if (idx(q[0], q[2], me, 0.5, false, q[1] - 6, q[1] + 1.5)) continue; }   // o piso do bico vai até a outra pista: nada a fechar
        const dr = m[1] - hgt(m[0], m[2]), far = g === null ? pt(0.5, e + 2.5) : m;
        if (g !== 0.3 && (dr > 1.4 || dr > 0.9 && far[1] - hgt(far[0], far[2]) > 1.4) && !onSlab(...pt(0.5, 0.3)) && !(g !== null && lost.gore?.(m))) {
          drew = true;
          if (g !== null) {
            quad(at(i, sd, -0.1, -0.03), at(i + 1, sd, -0.1, -0.03), at(i + 1, sd, (gap(1) ?? g) + 0.3, -0.03), at(i, sd, (gap(0) ?? g) + 0.3, -0.03), g > 0.6 ? 24 : 25, [0, 1, 0]);
            (walls.floor ||= []).push([...at(i, sd, g / 2, 0), ...at(i + 1, sd, g / 2, 0), g / 2 + 0.3, 1]);
          } else {
            const e0 = edge(0.02), e1 = edge(0.98), h = (f, o) => { const p = pt(f, o + 0.3); return Math.max(0, p[1] - hgt(p[0], p[2])); };
            const over = pt(0.5, Math.max(e1, 0.6) / 2), on = e > 0.1 && idx(over[0], over[2], me, 0, false, over[1] - 1.5, over[1] + 1.5);   // embaixo já é outra pista: só o degrau, sem piso por cima dela
            if (on) quad(at(i, sd, 0, -1.2), at(i + 1, sd, 0, -1.2), at(i + 1, sd, 0, -0.01), at(i, sd, 0, -0.01), 25, [O[i][0] * sd, 0, O[i][1] * sd]);
            else if (e > 0.1) quad(at(i, sd, -0.1, -0.04), at(i + 1, sd, -0.1, -0.04), at(i + 1, sd, e1, e > so ? -0.04 : 0.1), at(i, sd, e0, e > so ? -0.04 : 0.1), e > so ? 25 : 24, [0, 1, 0]);   // piso até a mureta (sob a calçada do build, onde ela foi recortada)
            wallSeg(i, sd, e0, h(0, e0), h(1, e1), e1, true);
            if (dr > 1.5) need[sd > 0 ? 0 : 1][i0] = 1;
          }
        }
        C.length = O.length = n;
      }
      return drew;
    };
    const need = [new Int8Array(n), new Int8Array(n)];                // por lado e trecho: 1 defensa, 2 muro/mureta, 3 outra pista (aberto)
    const rails = off => {                                            // contínuas: fecha falhas de até ~20 m e tira pedaço solto de menos de 12 m
      for (const sd of [1, -1]) { const q = need[sd > 0 ? 0 : 1], m = n - 1, on = i => q[i] === 1;
        if (fl & (sd > 0 ? 8192 : 16384)) continue;                    // vias.json: borda sem defensa
        if (!(fl & (sd > 0 ? 256 : 512))) for (let i = 0; i < m; i++) if (on(i)) { const p = at(i, sd, 0, 0), q2 = at(i + 1, sd, 0, 0), x = (p[0] + q2[0]) / 2, z = (p[2] + q2[2]) / 2, y = (p[1] + q2[1]) / 2;
          if ([1.5, 3, 4.5, 6].some(o => onX(x + O[i][0] * sd * o, z + O[i][1] * sd * o, meX, 0, false, y - 2.5, y + 2.5))) q[i] = 0; }   // bico entre duas pistas: defensa só nas bordas de fora
        for (let i = 0; i < m; i++) if (!q[i]) { let e = i; while (e < m && !q[e]) e++; if (i > 0 && e < m && e - i <= 5 && (on(i - 1) || on(e))) for (let k = i; k < e; k++) if (!cross(k, sd, off)) q[k] = 1; i = e; }
        for (let i = 0; i < m; i++) if (on(i)) { let e = i; while (e < m && on(e)) e++; if (e - i >= 3 || i === 0 || e === m || q[i - 1] === 2 || q[e] === 2) for (let k = i; k < e; k++) if (!cross(k, sd, off)) defensa(k, sd, off); i = e; } } };
    const defensa = (i, sd, off) => {                                 // abre só onde a ciclovia atravessa (pedaços de ~1 m, pontas provisórias n e n+1)
      const a = at(i, sd, off, 0), b = at(i + 1, sd, off, 0), S = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]))), hit = Array.from({ length: S }, (_, s) => lost?.ciclo?.(a[0] + (b[0] - a[0]) * (s + 0.5) / S, a[2] + (b[2] - a[2]) * (s + 0.5) / S));
      if (!hit.some(Boolean)) return rail(i, sd, off);
      const mix = (u, v, f) => u.map((e, j) => e + (v[j] - e) * f);
      for (let s = 0; s < S; s++) if (!hit[s]) { for (const f of [s / S, (s + 1) / S]) { C.push(mix(C[i], C[i + 1], f)); O.push(mix(O[i], O[i + 1], f)); } rail(n, sd, off); C.length = O.length = n; } };
    const onX = onAll || (onAll = roadIndex(all)), meX = all.indexOf(rec);
    const cross = (i, sd, o) => {                                     // defensa/muro que entra noutra pista na mesma cota (alça que se funde): sai
      for (const f of [0, 0.5, 1]) { const p = at(i, sd, o, 0), q = at(i + 1, sd, o, 0), x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f, z = p[2] + (q[2] - p[2]) * f;
        if (onX(x, z, meX, -0.1, false, y - 1.5, y + 1.5)) return true; }
      return false; };
    const cut = new Set();                                            // trechos de muro recortados por outra pista: sem gradil
    const offR = tal && tal[0] > hw + 0.1 ? tal[0] - hw - 0.35 : 0.4;
    // cabeceira: onde o aterro encosta no tabuleiro, parede de frente fechada na largura toda (não se vê o aterro oco por baixo da ponte)
    if (ramp && !foot && cls !== 16) for (const e of [0, n - 1]) {
      if (C[e][1] - hgt(C[e][0], C[e][2]) < 1.2 && ![1, -1].some(sd => { const p = at(e, sd, -0.3, 0); return p[1] - hgt(p[0], p[2]) > 1.2; })) continue;
      const br = all.find(r => r !== rec && r[2] & 1 && !(r[0] >= 9 && r[0] <= 14) && [0, r[4].length - 3].some(k => Math.hypot(r[4][k] - C[e][0], r[4][k + 2] - C[e][2]) < 0.3 && Math.abs(r[4][k + 1] - C[e][1]) < 0.5));
      if (!br) continue;
      const sg = e ? 1 : -1, out = [-O[e][1] * sg, 0, O[e][0] * sg], K = 6, ext = tal ? Math.max(tal[0] - hw, 0) : 0, pt = t => at(e, 1, ext - 2 * (hw + ext) * t, -0.06);   // ext: calçada do aterro
      if (tal) for (const sd of [1, -1]) {                             // fim do talude lateral: triângulo até o chão
        const ra = tal[1 + e * 4 + (sd > 0 ? 0 : 2)]; if (ra <= 0) continue;
        const a = at(e, sd, ext, -0.04), b = at(e, sd, ext + ra, 0); b[1] = Math.min(hgt(b[0], b[2]), tal[2 + e * 4 + (sd > 0 ? 0 : 2)], a[1]) - 0.05;
        for (let q = 0; q < 4; q++) { const m = t => a.map((v, d) => v + (b[d] - v) * t), p = m(q / 4), r = m((q + 1) / 4), gd = v => [v[0], Math.min(hgt(v[0], v[2]), v[1]) - 0.3, v[2]]; quad(gd(p), gd(r), r, p, 24, out); }
      }
      if (br[2] & 2048) continue;
      for (let q = 0; q < K; q++) { const a = pt(q / K), b = pt((q + 1) / K), ga = Math.min(hgt(a[0], a[2]), a[1]) - 0.4, gb = Math.min(hgt(b[0], b[2]), b[1]) - 0.4;
        quad([a[0], ga, a[2]], [b[0], gb, b[2]], b, a, onX(C[e][0], C[e][2], meX, -0.5, false, C[e][1] - 1.5, C[e][1] - 0.02) ? 25 : 27, out); }
    }
    if (!(fl & 5)) {                                                  // via no chão: fecha degraus ao lado; defensa onde o Street View mostra ou a queda pede
      for (let i = 0; i < n - 1; i++) for (const sd of [1, -1]) { expose(i, sd); if (fl & (sd > 0 ? 256 : 512)) need[sd > 0 ? 0 : 1][i] = 1; }
      rails(offR);
      continue;
    }
    const alt = C.map(c => c[1] - hgt(c[0], c[2]));
    const open = (i, sd) => {                                         // borda dentro da pista vizinha: sem mureta
      if (!sm) return false;
      const b = sd > 0 ? 1 : 2, a0 = sm[i] & b, a1 = sm[i + 1] & b;
      if (!a0 && !a1) return false;
      // a marca do build é só indício: abre onde do lado de fora há MESMO outra pista na mesma cota ou laje do meio
      const p = at(i, sd, 0.3, 0), q = at(i + 1, sd, 0.3, 0), f = (p0, p1, t) => p0 + (p1 - p0) * t, idx = onFlat || (onFlat = roadIndex(all, true)), me = all.indexOf(rec);
      const ins = t => { const x = f(p[0], q[0], t), y = f(p[1], q[1], t), z = f(p[2], q[2], t); return idx(x, z, me, -0.3, false, y - 1.5, y + 1.5) || onSlab(x, y, z); };
      const N = 12, v = Array.from({ length: N + 1 }, (_, s) => ins(s / N));
      if (v.every(Boolean)) return true;
      if (v[0] === v[N]) return false;                                // nenhuma ponta (ou as duas) dentro: muro inteiro
      if (v[0]) { let s = 0; while (v[s + 1]) s++; return [i, s / N]; }        // entra pela ponta i: muro do ponto de saída até i+1
      let s = N; while (v[s - 1]) s--; return [i + 1, s / N];
    };
    const drawn = i => i >= 0 && i < n - 1 && !(ramp && Math.min(alt[i], alt[i + 1]) < 0.6);
    const tv = (i, sd, f) => tal[1 + i * 4 + (sd > 0 ? 0 : 2) + f];
    const wallSide = (i, sd) => tal && tv(i, sd, 0) < 0 && tv(i + 1, sd, 0) < 0;   // muro de arrimo de verdade (build); o resto é barranco: face rente + defensa
    if (ramp && tal) for (let j = 0; j < n; j++) if ((j > 0 && wallSide(j - 1, 1) && wallSide(j - 1, -1) && drawn(j - 1)) !== (j < n - 1 && wallSide(j, 1) && wallSide(j, -1) && drawn(j))) if (drawn(j - 1) !== drawn(j)) {   // fecha a ponta do muro de arrimo (não se vê o oco)
      const tx = O[j][1], tz = -O[j][0], a = at(j, 1, 0, 0), b = at(j, -1, 0, 0), a0 = at(j, 1, 0, -alt[j] - 0.3), b0 = at(j, -1, 0, -alt[j] - 0.3);
      for (const sg of [1, -1]) quad(a0, b0, b, a, 22, [-tx * sg, 0, -tz * sg]);
    }
    for (let i = 0; i < n - 1; i++) {
      if (!drawn(i)) { if (ramp) for (const sd of [1, -1]) { if (wallSide(i, sd)) { const [a, b] = [i, i + 1].map(j => { const p = at(j, sd, 0.6, 0); return Math.max(0, p[1] - hgt(p[0], p[2])); }); if (Math.max(a, b) > 1.5) { wallSeg(i, sd, 0, a, b); need[sd > 0 ? 0 : 1][i] = 2; continue; } }   // muro do build com queda ao lado: sai mesmo assim
        expose(i, sd, true); if (fl & (sd > 0 ? 256 : 512)) need[sd > 0 ? 0 : 1][i] = 1; } continue; }   // rente ao chão no eixo, mas barranco do lado
      for (const sd of [1, -1]) {
        const op = open(i, sd);
        const Q = need[sd > 0 ? 0 : 1];
        if (op === true) { Q[i] = 3; continue; }
        let back = null;                                                // corte parcial: a ponta de dentro vira o ponto de entrada
        if (op) { const [k, t] = op, L = (u, v) => u.map((e, j) => e + (v[j] - e) * t); back = [k, C[k], O[k], alt[k]];
          C[k] = L(C[i], C[i + 1]); O[k] = L(O[i], O[i + 1]); alt[k] = alt[i] + (alt[i + 1] - alt[i]) * t; }
        try {
        if (ramp && !wallSide(i, sd)) {                                 // barranco: talude do build (ou face rente onde não há) e defensa onde a queda passa de 1,5 m
          const gp = j => { const p = at(j, sd, 0.6, 0); return Math.max(0, p[1] - hgt(p[0], p[2])); };
          if (!back && expose(i, sd)) { /* já fechou */ }
          else if (back || !tal || tv(i, sd, 0) < 0 || tv(i + 1, sd, 0) < 0) { const a = gp(i), b = gp(i + 1); if (Math.max(a, b) > 0.25) wallSeg(i, sd, 0, a, b, 0, true); if (Math.min(a, b) > 1.5) Q[i] = 1; }
          if (tal && C[i][1] - tv(i, sd, 1) > 1.5 && C[i + 1][1] - tv(i + 1, sd, 1) > 1.5 || fl & (sd > 0 ? 256 : 512)) Q[i] = 1; if (tal && Math.max(tv(i, sd, 1), tv(i + 1, sd, 1)) === 9999) Q[i] = 0;
          if (back) Q[i] = 3;
          continue;
        }
        Q[i] = 2;
        if (!(ramp ? wallSeg(i, sd, 0, alt[i], alt[i + 1]) : wallSeg(i, sd))) { cut.add(i * 2 + (sd > 0)); continue; }
        const beside = () => [1, 2.5, 4, 5.5].some(o => { const p = at(i, sd, o, 0), q = at(i + 1, sd, o, 0), y = (p[1] + q[1]) / 2; return onX((p[0] + q[0]) / 2, (p[2] + q[2]) / 2, meX, 0, false, y - 2.5, y + 2.5); });   // canteiro entre pistas gêmeas: sem alambrado
        const fence = !foot && cls !== 16 && !ramp && !(fl & 128) && !beside();       // 128: só New Jersey, sem alambrado (Street View)
        if (foot || fence) for (const [h, e] of foot ? RAILS : FENCE) {                        // corrimãos: tubo quadrado
          const R = [[-0.04, h - e / 2], [-0.04, h + e / 2], [-0.04 - e, h + e / 2], [-0.04 - e, h - e / 2], [-0.04, h - e / 2]];
          for (let j = 0; j < 4; j++) {
            const [o0, h0] = R[j], [o1, h1] = R[j + 1], no = h1 - h0, nh = -(o1 - o0);
            quad(at(i, sd, o0, h0), at(i + 1, sd, o0, h0), at(i + 1, sd, o1, h1), at(i, sd, o1, h1), 23, [O[i][0] * sd * no, nh, O[i][1] * sd * no]);
          }
        }
        } finally { if (back) { const [k, c, o, a] = back; C[k] = c; O[k] = o; alt[k] = a; } }
      }
      if (!ramp) quad(at(i, 1, 0, -T), at(i + 1, 1, 0, -T), at(i + 1, -1, 0, -T), at(i, -1, 0, -T), 22, [0, -1, 0]);   // fundo da laje
      if (cls !== 16 && !ramp && !(!foot && fl & 128)) {             // montantes: gradil a cada 1,8 m, alambrado a cada 2,5 m
        const L = Math.hypot(C[i + 1][0] - C[i][0], C[i + 1][2] - C[i][2]), a = Math.atan2(C[i + 1][0] - C[i][0], C[i + 1][2] - C[i][2]);
        const [st, y0, ph] = foot ? [1.8, 0, 1.1] : [2.5, 0.95, 1.45];
        for (let s = 0; s < L; s += st) for (const sd of [1, -1]) if (!open(i, sd) && !cut.has(i * 2 + (sd > 0))) {
          const f = s / L, p = at(i, sd, -0.08, y0), q = at(i + 1, sd, -0.08, y0);
          box(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f, 0.06, ph, 0.06, a, 23);
        }
      }
    }
    if (ramp) rails(offR);
    // 2048: cabeceira em aterro (Street View, viaduto da Ricci): face de concreto sob a viga, talude de grama 1:1,5 por baixo
    // do tabuleiro até a rua de baixo e dois pilares redondos no pé do talude, um sob cada borda
    if (fl & 2048 && n >= 2) for (const e of [0, n - 1]) {
      if (e === 0 ? fl & 8 : fl & 16) continue;                     // ponta real da via: sem encontro
      const j = e === 0 ? 1 : n - 2;
      let ux = C[j][0] - C[e][0], uz = C[j][2] - C[e][2]; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
      const top = C[e][1] - T - 0.5, g0 = hgt(C[e][0], C[e][2]);
      let L = Math.max(top - g0, 0.5) * 1.5;
      const W = hw + 0.42, nx = O[e][0], nz = O[e][1];
      // talude e cones param na borda da rua de baixo (Street View: a grama termina no meio-fio da Ricci, não invade a pista)
      const onR = onAll || (onAll = roadIndex(all)), me = all.indexOf(rec);
      const clip = (x0, z0, dx, dz, R) => { for (let s_ = 0.5; s_ < R; s_ += 0.25) if (onR(x0 + dx * s_, z0 + dz * s_, me, 2.4, false, -Infinity, top - 1)) return s_; return R; };   // 2,4 m: calçada da rua de baixo também livre
      const Q = (s_, l, y) => [C[e][0] + ux * s_ + nx * l, y, C[e][2] + uz * s_ + nz * l];
      const gy = (s_, l) => hgt(C[e][0] + ux * s_ + nx * l, C[e][2] + uz * s_ + nz * l) - 0.15;
      L = Math.min(clip(C[e][0] + nx * W, C[e][2] + nz * W, ux, uz, L), clip(C[e][0] - nx * W, C[e][2] - nz * W, ux, uz, L), clip(C[e][0], C[e][2], ux, uz, L));
      quad(Q(0, W, C[e][1] - T), Q(0, -W, C[e][1] - T), Q(0, -W, top), Q(0, W, top), 27, [ux, 0, uz]);
      quad(Q(0, W, top), Q(0, -W, top), Q(L, -W, gy(L, -W)), Q(L, W, gy(L, W)), 24, [ux, 1.5, uz]);
      for (const sd of [1, -1]) {
        // quina: quarto de cone de grama (1:1,5) do talude da frente até o talude lateral do aterro da pista
        const ap = Q(0, W * sd, C[e][1] - 0.05), K = 8, ring = [];   // ápice no topo do tabuleiro: sem faixa vertical de ligação
        const pa = Q(0.5, (W + 1.2) * sd, 0);                         // tabuleiro gêmeo colado deste lado: o aterro é um só, sem cone no meio
        const twinSide = onR(pa[0], pa[2], me, 0.2, false, ap[1] - 1.5);
        for (let q = 0; q <= K; q++) {
          const th = q / K * Math.PI / 2, dx = ux * Math.cos(th) + nx * sd * Math.sin(th), dz = uz * Math.cos(th) + nz * sd * Math.sin(th);
          let R = L, cx = ap[0] + dx * R, cz = ap[2] + dz * R;
          R = Math.max(ap[1] - hgt(cx, cz), 0.3) * 1.5; R = clip(ap[0], ap[2], dx, dz, R); cx = ap[0] + dx * R; cz = ap[2] + dz * R;   // raio pelo chão, até a rua de baixo
          ring.push([cx, hgt(cx, cz) - 0.15, cz, dx, dz]);
        }
        for (let q = 0; q < K && !twinSide; q++) {
          const [x0, y0, z0, dx0, dz0] = ring[q], [x1, y1, z1] = ring[q + 1];
          quad(ap, [x0, y0, z0], [x1, y1, z1], [x1, y1, z1], 24, [dx0, 1.5, dz0]);
        }
        const ps = L * 0.75, pl = (hw - 0.9) * sd, px = C[e][0] + ux * ps + nx * pl, pz = C[e][2] + uz * ps + nz * pl;
        const f_ = n - 1 - e, DL = Math.hypot(C[f_][0] - C[e][0], C[f_][2] - C[e][2]) || 1;   // tabuleiro reto: cota pela corda
        const yt = C[e][1] + (C[f_][1] - C[e][1]) * Math.min(ps / DL, 1) - T, yb = hgt(px, pz) - 0.3;
        for (let q = 0; q < 8; q++) {                                  // pilar redondo (8 faces), ~0,95 m de diâmetro
          const a0 = q / 8 * Math.PI * 2, a1 = (q + 1) / 8 * Math.PI * 2, r = 0.48;
          const p0 = [px + Math.cos(a0) * r, 0, pz + Math.sin(a0) * r], p1 = [px + Math.cos(a1) * r, 0, pz + Math.sin(a1) * r];
          quad([p0[0], yb, p0[2]], [p1[0], yb, p1[2]], [p1[0], yt, p1[2]], [p0[0], yt, p0[2]], 22,
               [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)]);
        }
      }
    }
  }
  for (const [ax, az, bx, bz, y, ux, uz] of bc) {                     // bico onde os tabuleiros se separam: mureta fechando (build); sob piso do bico ou rente ao chão não precisa
    const x = (ax + bx) / 2, z = (az + bz) / 2, h = hgt(x + ux, z + uz);
    if (y - h < 1.4 || h < -1e8 || lost.gore?.([x + ux * 0.8, y, z + uz * 0.8])) continue;
    box(x, y - 1.4, z, 0.22, 1.37, Math.hypot(bx - ax, bz - az), Math.atan2(bx - ax, bz - az), 22);
    walls.push(ax, az, bx, bz, y, y);
  }
  const lineRail = (a, b) => {                                         // defensa dupla no meio do canteiro
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = (b[2] - a[2]) / L, nz = (a[0] - b[0]) / L, o = (p, w, h) => [p[0] + nx * w, p[1] + h, p[2] + nz * w], r = Math.atan2(b[0] - a[0], b[2] - a[2]);
    for (const w of [0.12, -0.12]) quad(o(a, w, 0.5), o(b, w, 0.5), o(b, w, 0.82), o(a, w, 0.82), 23, [nx * w, 0, nz * w]);
    quad(o(a, -0.12, 0.82), o(b, -0.12, 0.82), o(b, 0.12, 0.82), o(a, 0.12, 0.82), 23, [0, 1, 0]);
    for (let s = 0; s < L; s += 2) { const f = s / L; box(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - 0.9, a[2] + (b[2] - a[2]) * f, 0.12, 1.65, 0.08, r, 23); }
    walls.push(a[0], a[2], b[0], b[2], a[1], b[1]);
  };
  const sobe = p => { for (let k = 0; k < p.length; k += 3) { const h = hgt(p[k], p[k + 2]); if (h > p[k + 1] && h < p[k + 1] + 1.5) p[k + 1] = h; } return p; };   // canteiro largo mais alto que a pista: a defensa não fica enterrada
  const lines = ln.flatMap(([tipo, alt, ...q]) => freeLine(q, all).map(p => [tipo, alt, ...(tipo ? p : sobe(p))]));
  for (const [tipo, alt, ...q] of lines) for (let k = 0; k + 5 < q.length; k += 3) {   // linhas vistas no Street View: 0 defensa, 1 muro baixo de blocos
    const a = q.slice(k, k + 3), b = q.slice(k + 3, k + 6), L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    if (tipo > 1) { const u = [(b[2] - a[2]) / L * 0.6, (a[0] - b[0]) / L * 0.6], g = (p, w) => [p[0] + u[0] * w, p[1] + 0.08, p[2] + u[1] * w]; quad(g(a, 1), g(b, 1), g(b, -1), g(a, -1), 24, [0, 1, 0]); }   // canteiro estreito de grama
    if (tipo !== 1) { if (tipo < 3) lineRail(a, b); continue; }
    const nx = (b[2] - a[2]) / L * 0.19, nz = (a[0] - b[0]) / L * 0.19, o = (p, s, h) => [p[0] + nx * s, p[1] + h, p[2] + nz * s];
    for (const s of [1, -1]) quad(o(a, s, -2.5), o(b, s, -2.5), o(b, s, alt), o(a, s, alt), 22, [nx * s, 0, nz * s]);
    quad(o(a, -1, alt), o(b, -1, alt), o(b, 1, alt), o(a, 1, alt), 22, [0, 1, 0]);
    for (const [p, s] of [[a, -1], [b, 1]]) quad(o(p, -1, -2.5), o(p, 1, -2.5), o(p, 1, alt), o(p, -1, alt), 22, [(b[0] - a[0]) * s, 0, (b[2] - a[2]) * s]);
    walls.push(a[0], a[2], b[0], b[2], a[1], b[1]);
  }
  const NJ = [[0.42, 0], [0.3, 0.08], [0.2, 0.3], [0.1, 0.95], [0, 0.95]];     // meia New Jersey, do pé ao topo
  for (const f of bm) {                                               // pistas gêmeas: laje do meio + mureta central
    const tipo = f.length % 6, open = tipo > 0, top = tipo > 1 ? 24 : 25, m = Math.floor(f.length / 6), A = [], B = [], M = [], U = [];
    for (let i = 0; i < m; i++) {
      const a = [f[i * 6], f[i * 6 + 1], f[i * 6 + 2]], b = [f[i * 6 + 3], f[i * 6 + 4], f[i * 6 + 5]];
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      A.push(a); B.push(b); M.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]); U.push([(b[0] - a[0]) / l, (b[2] - a[2]) / l]);
    }
    for (let i = 0; i < m - 1; i++) {
      { const x = (M[i][0] + M[i + 1][0]) / 2, y = (M[i][1] + M[i + 1][1]) / 2, z = (M[i][2] + M[i + 1][2]) / 2; if (tipo > 1 && (onFlat || (onFlat = roadIndex(all, true)))(x, z, -1, -0.9, false, y - 0.8, y + 0.8)) continue; }   // canteiro sobre asfalto: outra pista cruza ali
      const dn = (p, h) => [p[0], p[1] + h, p[2]];
      quad(dn(A[i], 0.01), dn(A[i + 1], 0.01), dn(B[i + 1], 0.01), dn(B[i], 0.01), top, [0, 1, 0]);   // topo em asfalto (Street View: pistas coladas, só a New Jersey no meio)
      const w = (k, sd, h) => { const p = sd > 0 ? B[k] : A[k]; const o = tipo > 1 ? 0.5 : 1.5; return [p[0] + U[k][0] * sd * o, p[1] + h - (tipo > 1 ? 0.1 : 0), p[2] + U[k][1] * sd * o]; };   // aba sob a borda das pistas: curva não deixa fresta
      const fw = (k, sd, g) => { const p = w(k, sd, -0.06), l = Math.hypot(M[i + 1][0] - M[i][0], M[i + 1][2] - M[i][2]) || 1; return [p[0] + (M[i + 1][0] - M[i][0]) / l * g, p[1], p[2] + (M[i + 1][2] - M[i][2]) / l * g]; };   // 0,8 m a mais em cada ponta: emenda em curva não deixa fresta
      const g0 = i || tipo > 1 ? 0 : -0.8, g1 = i < m - 2 || tipo > 1 ? 0 : 0.8;
      quad(fw(i, -1, g0), fw(i + 1, -1, g1), fw(i + 1, 1, g1), fw(i, 1, g0), top, [0, 1, 0]);
      if (tipo === 2) lineRail(M[i], M[i + 1]);
      if (tipo < 2) quad(dn(A[i], -1.4), dn(A[i + 1], -1.4), dn(B[i + 1], -1.4), dn(B[i], -1.4), 22, [0, -1, 0]);
      const mx = (M[i][0] + M[i + 1][0]) / 2, my = (M[i][1] + M[i + 1][1]) / 2, mz = (M[i][2] + M[i + 1][2]) / 2;
      if (open || (onFlat || (onFlat = roadIndex(all, true)))(mx, mz, -1, -0.6, false, my - 1.2, my + 1.2)) continue;   // saída/entrada de alça: só o piso
      walls.push(M[i][0], M[i][2], M[i + 1][0], M[i + 1][2], M[i][1], M[i + 1][1]);
      const c = (k, sd, o, h) => [M[k][0] + U[k][0] * sd * o, M[k][1] + h, M[k][2] + U[k][1] * sd * o];
      for (const sd of [1, -1]) for (let j = 0; j < NJ.length - 1; j++) {
        const [o0, h0] = NJ[j], [o1, h1] = NJ[j + 1];
        quad(c(i, sd, o0, h0), c(i + 1, sd, o0, h0), c(i + 1, sd, o1, h1), c(i, sd, o1, h1), 22, [U[i][0] * sd, 0.3, U[i][1] * sd]);
      }
    }
  }
  for (let i = 0; i < bp.length; i++) {
    let [x, y, z, h, a, foot, w] = bp[i]; const lx = Math.cos(a), lz = -Math.sin(a);
    { const gy = hgt(x, z) - 0.5; if (gy > -1e8 && gy < y) { h += y - gy; y = gy; } }   // leito escavado (rio): pilar desce até o fundo
    if (foot) { box(x, y, z, 0.7, h - 0.45, 0.7, a, 22); box(x, y + h - 0.45, z, w + 0.4, 0.45, 0.9, a, 22); continue; }
    const cols = w >= 9 ? [-(w / 2 - 2.2), w / 2 - 2.2] : [0];
    for (const o of cols) box(x + lx * o, y, z + lz * o, w >= 9 ? 1.3 : 2.6, h - 1.1, 1.3, a, 22);
    box(x, y + h - 1.1, z, w - 0.6, 1.1, 1.6, a, 22);                 // travessa sob as vigas
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('fac', new THREE.Float32BufferAttribute(F, 2));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(K, 1));
  g.setAttribute('width', new THREE.Float32BufferAttribute(W, 1));
  return g;
}
