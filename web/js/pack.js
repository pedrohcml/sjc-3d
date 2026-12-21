// Leva grupos prontos do worker para a página: malhas viram arrays transferidos (sem cópia); materiais e geometrias comuns
// a todos os quarteirões vão só pelo nome (share), porque os dois lados carregam os mesmos módulos.
import * as THREE from './three.js';

const shared = new Map();
export const share = (id, o) => { o.userData.sid = id; shared.set(id, o); return o; };
const get = id => { const o = shared.get(id); if (!o) throw new Error('sem share: ' + id); return o; };

export function pack(o, move) {
  const d = { ud: o.userData, cast: o.castShadow, recv: o.receiveShadow, order: o.renderOrder, ch: o.children.map(c => pack(c, move)) };
  if (!o.geometry) return d;
  const send = a => (move.push(a.buffer), a), g = o.geometry;
  d.kind = o.isInstancedMesh ? 'i' : o.isLineSegments ? 'l' : 'm';
  d.mat = o.material.userData.sid; d.depth = o.customDepthMaterial?.userData.sid;
  if (!d.mat) throw new Error('material sem share');
  if (g.userData.sid) d.geo = g.userData.sid;
  else { g.computeBoundingSphere(); d.at = Object.entries(g.attributes).map(([n, a]) => [n, send(a.array), a.itemSize]); d.ix = g.index && send(g.index.array); d.sph = [...g.boundingSphere.center, g.boundingSphere.radius]; }
  if (o.isInstancedMesh) { o.computeBoundingSphere(); d.n = o.count; d.sph = [...o.boundingSphere.center, o.boundingSphere.radius]; d.im = send(o.instanceMatrix.array); d.ic = o.instanceColor && send(o.instanceColor.array); }
  return d;
}

export function unpack(d) {
  const sph = d.sph && new THREE.Sphere(new THREE.Vector3(...d.sph), d.sph[3]);
  let o;
  if (!d.kind) o = new THREE.Group();
  else {
    let g;
    if (d.geo) g = get(d.geo);
    else { g = new THREE.BufferGeometry(); for (const [n, a, z] of d.at) g.setAttribute(n, new THREE.BufferAttribute(a, z)); if (d.ix) g.setIndex(new THREE.BufferAttribute(d.ix, 1)); g.boundingSphere = sph; }
    const m = get(d.mat);
    if (d.kind === 'i') { o = new THREE.InstancedMesh(g, m, 0); o.count = d.n; o.instanceMatrix = new THREE.InstancedBufferAttribute(d.im, 16); if (d.ic) o.instanceColor = new THREE.InstancedBufferAttribute(d.ic, 3); o.boundingSphere = sph; }
    else o = new (d.kind === 'l' ? THREE.LineSegments : THREE.Mesh)(g, m);
    if (d.depth) o.customDepthMaterial = get(d.depth);
  }
  o.userData = d.ud; o.castShadow = d.cast; o.receiveShadow = d.recv; o.renderOrder = d.order;
  for (const c of d.ch) o.add(unpack(c));
  return o;
}
