// Lâmina d'água de rios, córregos e lagos (data/water.json, gerado pelo build/agua.py).
// rib: [largura, x,y,z, ...] (eixo do córrego); pol: {o: [x,y,z,...], h: [[...]]} (Paraíba, lagos; y por vértice)
import * as THREE from './three.js';
import { upLit, toon } from './materials.js';
import { materialAgua, registraAgua } from './fx.js';

const MAT = materialAgua(new THREE.MeshPhongMaterial({ color: 0x5b6150, specular: 0x8a9aa0, shininess: 60, side: THREE.DoubleSide }));

const CAN = upLit(toon({ vertexColors: true, side: THREE.DoubleSide }));

// vala aberta conferida no Street View (AGUA.can): fundo de pedra, taludes de grama 1:1,5, lâmina d'água e testeiras nas pontas;
// o terreno é recortado só dentro dela (world.cut), e a borda de cima pega a cota do próprio terreno (sem degrau nem vão)
function addCanals(scene, world, cans) {
  const P = [], C = [], WP = [], segs = [], prof = [];
  const col = { g: [0.32, 0.42, 0.18], s: [0.62, 0.62, 0.58] };
  const tri = (a, b, c, k) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(...col[k]); };
  let ends = null;
  for (const cn of cans) {   // ponytail: uma vala só usa os planos das pontas (world.cut.cutA/B); várias pedem planos por vala
    const p = cn.p, n = p.length / 2, hb = cn.hb, ht = cn.ht, e = ht + 0.05, X = [], T = [];   // topo do talude na borda do recorte
    const dir = i => { const a = Math.max(i - 1, 0), b = Math.min(i + 1, n - 1);
      const tx = p[b * 2] - p[a * 2], tz = p[b * 2 + 1] - p[a * 2 + 1], l = Math.hypot(tx, tz) || 1; return [tx / l, tz / l]; };
    // fundo: rampa contínua entre o leito do córrego de fora de cada ponta (sem cova nem corcova)
    const L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]));
    const [ax, az] = dir(0), [bx, bz] = dir(n - 1);
    const y0 = world.height(p[0] - ax * 6, p[1] - az * 6), y1 = world.height(p[(n - 1) * 2] + bx * 6, p[(n - 1) * 2 + 1] + bz * 6);
    for (let i = 0; i < n; i++) {
      const [tx, tz] = dir(i), x = p[i * 2], z = p[i * 2 + 1], nx = tz, nz = -tx, bed = y0 + (y1 - y0) * L[i] / L[n - 1];
      const yl = world.height(x + nx * e, z + nz * e), yr = world.height(x - nx * e, z - nz * e);
      X.push([[x + nx * e, yl + 0.1, z + nz * e], [x + nx * hb, bed, z + nz * hb], [x - nx * hb, bed, z - nz * hb], [x - nx * e, yr + 0.1, z - nz * e],
              [x + nx * hb * 0.5, bed + 0.12, z + nz * hb * 0.5], [x - nx * hb * 0.5, bed + 0.12, z - nz * hb * 0.5]]);
      T.push([x, z, nx, nz, bed]);
    }
    for (let i = 0; i < n - 1; i++) {
      const A = X[i], B = X[i + 1];
      for (const [u, v, k] of [[0, 1, 'g'], [1, 2, 's'], [2, 3, 'g']]) { tri(A[u], A[v], B[v], k); tri(A[u], B[v], B[u], k); }
      WP.push(...A[4], ...A[5], ...B[5], ...A[4], ...B[5], ...B[4]);
      if (segs.length < 64) segs.push([p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3], ht]);
      prof.push([p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3], T[i][4], T[i + 1][4], hb, e]);
    }
    // pontas: faixa entre a seção da vala e o perfil do terreno no plano da ponta (fecha qualquer vão, sem parede)
    for (const k of [0, n - 1]) {
      const [x, z, nx, nz, bed] = T[k], K = 16, sec = [], ter = [];
      for (let q = 0; q <= K; q++) {
        const sv = -e + 2 * e * q / K, a = Math.abs(sv), px = x + nx * sv, pz = z + nz * sv, h = world.height(px, pz);
        const yc = a <= hb ? bed : bed + (h - bed) * (a - hb) / (e - hb);
        sec.push([px, yc, pz]); ter.push([px, h - 0.05, pz]);
      }
      for (let q = 0; q < K; q++) { tri(sec[q], sec[q + 1], ter[q + 1], 'g'); tri(sec[q], ter[q + 1], ter[q], 'g'); }
    }
    ends = [p[0], p[1], ax, az, p[(n - 1) * 2], p[(n - 1) * 2 + 1], -bx, -bz];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, CAN); m.receiveShadow = true; scene.add(m);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(WP, 3)); wg.computeVertexNormals();
  const lamina = new THREE.Mesh(wg, MAT); scene.add(lamina); registraAgua(lamina);
  const U = world.cut;
  segs.forEach(([ax, az, bx, bz, w], k) => { U.cutSeg.value[k].set(ax, az, bx, bz); U.cutW.value[k] = w; });
  if (ends) { U.cutA.value.set(...ends.slice(0, 4)); U.cutB.value.set(...ends.slice(4)); }
  U.cutN.value = segs.length; world.cutProf = prof;
}

export async function addWater(scene, world) {
  const r = await fetch('data/water.json');
  if (!r.ok) return;
  const W = await r.json(), P = [];
  if (W.can && world) addCanals(scene, world, W.can);
  for (const rb of W.rib) {
    const h = rb[0] / 2, a = rb.slice(1), n = a.length / 3;
    for (let i = 0; i + 1 < n; i++) {
      const [x0, y0, z0, x1, y1, z1] = a.slice(i * 3, i * 3 + 6), l = Math.hypot(x1 - x0, z1 - z0) || 1;
      const nx = -(z1 - z0) / l * h, nz = (x1 - x0) / l * h;
      P.push(x0 + nx, y0, z0 + nz, x0 - nx, y0, z0 - nz, x1 + nx, y1, z1 + nz,
             x0 - nx, y0, z0 - nz, x1 - nx, y1, z1 - nz, x1 + nx, y1, z1 + nz);
    }
  }
  for (const pg of W.pol) {
    const rings = [pg.o, ...pg.h], v2 = rings.map(rg => { const o = []; for (let i = 0; i < rg.length; i += 3) o.push(new THREE.Vector2(rg[i], rg[i + 2])); return o; });
    const all = rings.flatMap(rg => { const o = []; for (let i = 0; i < rg.length; i += 3) o.push([rg[i], rg[i + 1], rg[i + 2]]); return o; });
    for (const t of THREE.ShapeUtils.triangulateShape(v2[0], v2.slice(1))) for (const k of t) P.push(...all[k]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, MAT);
  m.receiveShadow = true;
  scene.add(m); registraAgua(m);
}
