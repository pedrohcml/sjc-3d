// Personagem e carro em estilo de animação: formas arredondadas, cores chapadas e contorno escuro fino.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon } from './materials.js';

const mat = new Map(), M = c => mat.get(c) || mat.set(c, toon({ color: c })).get(c);
const ink = new THREE.MeshBasicMaterial({ color: 0x1b1a24, side: THREE.BackSide });
ink.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * 0.014;').replace('#include <common>', '#include <common>\n'); };
const add = (g, geo, c, x = 0, y = 0, z = 0, line = true) => {
  const o = new THREE.Mesh(geo, typeof c === 'number' ? M(c) : c); o.position.set(x, y, z); o.castShadow = true; g.add(o);
  if (line) { const k = new THREE.Mesh(geo, ink); o.add(k); }
  return o;
};
const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 14).scale(sx, sy, sz);
const pill = (r, len) => new THREE.CapsuleGeometry(r, len, 5, 14);

export function makePerson() {
  const g = new THREE.Group(), SKIN = 0xd39a6a, SHIRT = 0x2f8fd8, PANTS = 0x35405c, HAIR = 0x3a2418, SHOE = 0xf2f0ea;
  add(g, pill(0.2, 0.3).scale(1.05, 1, 0.78), SHIRT, 0, 1.1, 0);
  add(g, pill(0.185, 0.02).scale(1.02, 0.8, 0.8), PANTS, 0, 0.84, 0);
  add(g, new THREE.CylinderGeometry(0.07, 0.08, 0.12, 12), SKIN, 0, 1.42, 0, false);
  add(g, ball(0.2, 0.96, 1.05, 0.96), SKIN, 0, 1.62, 0);
  add(g, new THREE.SphereGeometry(0.215, 18, 10, 0, Math.PI * 2, 0, 1.45).scale(1, 1.05, 1.02).rotateX(-0.42), HAIR, 0, 1.645, -0.012);
  add(g, ball(0.09, 1.5, 0.7, 0.8), HAIR, 0.03, 1.79, 0.13);                       // topete
  for (const s of [-1, 1]) {
    add(g, ball(0.045, 0.6, 1, 0.8), SKIN, s * 0.195, 1.61, 0, false);              // orelha
    add(g, ball(0.034, 0.85, 1.25, 0.4), 0xffffff, s * 0.07, 1.64, 0.178, false);
    add(g, ball(0.018, 0.9, 1.3, 0.5), 0x20160f, s * 0.068, 1.638, 0.192, false);
    add(g, new THREE.BoxGeometry(0.06, 0.014, 0.02), HAIR, s * 0.07, 1.705, 0.18, false);
  }
  add(g, ball(0.026), 0xc4875a, 0, 1.59, 0.2, false);
  add(g, new THREE.TorusGeometry(0.045, 0.008, 6, 12, Math.PI).rotateZ(Math.PI), 0x7a3326, 0, 1.55, 0.185, false);
  add(g, new THREE.BoxGeometry(0.3, 0.38, 0.14, 2, 2, 2), 0xe8632c, 0, 1.14, -0.21); // mochila
  add(g, new THREE.BoxGeometry(0.2, 0.14, 0.05), 0xf7b733, 0, 1.06, -0.29, false);
  for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.15, 0.02, 6, 12, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1.15, 1), 0xb8481c, s * 0.12, 1.2, 0.0, false);
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Group(); l.position.set(s * 0.105, 0.84, 0); g.add(l); legs.push(l);
    add(l, pill(0.085, 0.5), PANTS, 0, -0.36, 0);
    add(l, ball(0.1, 0.85, 0.62, 1.45), SHOE, 0, -0.78, 0.045);
    add(l, ball(0.1, 0.9, 0.2, 1.5), 0xd8412f, 0, -0.825, 0.045, false);
    const a = new THREE.Group(); a.position.set(s * 0.25, 1.33, 0); g.add(a); arms.push(a);
    add(a, pill(0.068, 0.12).rotateZ(s * 0.12), SHIRT, 0.012 * s, -0.08, 0);
    add(a, pill(0.05, 0.3), SKIN, 0.035 * s, -0.28, 0);
    add(a, ball(0.065), SKIN, 0.04 * s, -0.5, 0.01);
  }
  g.userData = { legs, arms };
  return g;
}

export function makeCar() {
  const g = new THREE.Group(), PAINT = 0xe8432e, DARK = 0x23262d, CHROME = 0xdfe4e8;
  const glass = toon({ color: 0x8fd0ea }), shape = P => { const s = new THREE.Shape(); P.forEach(([z, y], i) => i ? s.lineTo(-z, y) : s.moveTo(-z, y)); return s; };
  // perfil (z para a frente, y) extrudado na largura, com quina arredondada
  const slab = (P, w, b) => new THREE.ExtrudeGeometry(shape(P), { depth: w - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 6 }).translate(0, 0, -(w - 2 * b) / 2).rotateY(Math.PI / 2);
  const arch = (z, r = 0.4) => Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI; return [z + Math.cos(a) * r, 0.33 + Math.sin(a) * r]; });
  add(g, slab([[-1.93, 0.42], [-2.0, 0.72], [-1.93, 0.92], [-1.2, 0.97], [0.85, 0.95], [1.5, 0.87], [1.88, 0.74], [1.95, 0.55], [1.92, 0.36], ...arch(1.32), ...arch(-1.3)], 1.72, 0.08), PAINT);
  add(g, slab([[-1.72, 0.95], [-1.42, 1.38], [0.12, 1.42], [0.92, 0.95]], 1.42, 0.05), glass);
  add(g, slab([[-1.5, 1.4], [-1.36, 1.47], [-0.1, 1.5], [0.12, 1.42]], 1.44, 0.05), PAINT);
  for (const s of [-1, 1]) {                                                         // colunas, frisos, maçanetas, retrovisores
    const bar = (z0, y0, z1, y1, t) => { const L = Math.hypot(z1 - z0, y1 - y0), o = add(g, new THREE.BoxGeometry(0.05, t, L), PAINT, s * 0.7, (y0 + y1) / 2, (z0 + z1) / 2, false); o.rotation.x = -Math.atan2(y1 - y0, z1 - z0); };
    bar(0.93, 0.95, 0.13, 1.43, 0.07); bar(-1.72, 0.97, -1.42, 1.43, 0.16); bar(-0.42, 0.95, -0.47, 1.43, 0.09);
    add(g, new THREE.BoxGeometry(0.03, 0.035, 0.2), CHROME, s * 0.87, 0.8, -0.32, false);
    add(g, new THREE.BoxGeometry(0.03, 0.035, 0.2), CHROME, s * 0.87, 0.8, -1.05, false);
    add(g, new THREE.BoxGeometry(0.02, 0.42, 0.018), 0xa82a1c, s * 0.865, 0.7, -0.45, false);
    add(g, new THREE.BoxGeometry(0.02, 0.42, 0.018), 0xa82a1c, s * 0.865, 0.7, 0.55, false);
    add(g, new THREE.BoxGeometry(0.05, 0.1, 1.72), DARK, s * 0.85, 0.36, 0.01, false);
    add(g, ball(0.1, 1.1, 0.75, 0.6), PAINT, s * 0.93, 1.0, 0.62);
    add(g, ball(0.17, 0.9, 0.72, 0.4), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }), s * 0.6, 0.72, 1.94);
    add(g, ball(0.06, 1, 1, 0.4), new THREE.MeshBasicMaterial({ color: 0xffa726 }), s * 0.8, 0.6, 1.95, false);
    add(g, new THREE.BoxGeometry(0.2, 0.26, 0.06), new THREE.MeshBasicMaterial({ color: 0xd3202a }), s * 0.7, 0.76, -2.05);
    add(g, new THREE.BoxGeometry(0.2, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: 0xffe2b0 }), s * 0.7, 0.76, -2.055, false);
  }
  for (const z of [2.0, -2.03]) add(g, new THREE.BoxGeometry(1.66, 0.17, 0.16, 1, 1, 1), DARK, 0, 0.43, z);   // para-choques
  add(g, new THREE.BoxGeometry(0.62, 0.11, 0.05), DARK, 0, 0.66, 2.02, false);     // grade
  add(g, new THREE.BoxGeometry(0.12, 0.05, 0.03), CHROME, 0, 0.66, 2.05, false);
  for (const z of [2.09, -2.1]) add(g, new THREE.BoxGeometry(0.42, 0.13, 0.02), 0xf4f4f0, 0, 0.45, z, false);   // placa sem texto
  for (const x of [-0.35, 0.35]) { const o = add(g, new THREE.BoxGeometry(0.018, 0.018, 0.5), DARK, x, 1.02, 0.86, false); o.rotation.set(0.5, 0.75, 0); }
  add(g, new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6).rotateX(-0.5), DARK, 0, 1.68, -1.25, false);          // antena
  // roda: pneu, aro claro e 5 raios; geometria já no eixo x, `YXZ` deixa esterçar sem bambolear
  const tire = new THREE.TorusGeometry(0.235, 0.095, 10, 22).rotateY(Math.PI / 2).scale(1.15, 1, 1), hub = new THREE.CylinderGeometry(0.2, 0.2, 0.15, 18).rotateZ(Math.PI / 2);
  const spokes = mergeGeometries([0, 1, 2, 3, 4].map(i => new THREE.BoxGeometry(0.19, 0.17, 0.055).translate(0, 0.09, 0).rotateX(i * Math.PI * 0.4)));
  const wheels = [];
  for (const [x, z] of [[-0.78, 1.32], [0.78, 1.32], [-0.78, -1.3], [0.78, -1.3]]) {
    const w = new THREE.Group(); w.rotation.order = 'YXZ'; w.position.set(x, 0.33, z); g.add(w); wheels.push(w);
    add(w, tire, 0x1c1d22); add(w, hub, 0x3a3e46, 0, 0, 0, false); add(w, spokes, CHROME, 0, 0, 0, false);
  }
  add(g, new THREE.BoxGeometry(1.5, 0.3, 3.4), 0x15161a, 0, 0.5, 0, false);         // assoalho: caixas de roda escuras
  g.userData.wheels = wheels;
  return g;
}
