// Three.js num endereço só: importmap não vale dentro de Worker, e página e worker usam os mesmos módulos.
import * as THREE from 'https://unpkg.com/three@0.170.0/build/three.module.js';
export * from 'https://unpkg.com/three@0.170.0/build/three.module.js';

// junta geometrias com os mesmos atributos (o BufferGeometryUtils importa 'three' pelo importmap)
export function mergeGeometries(L) {
  const g = new THREE.BufferGeometry(), idx = []; let base = 0;
  for (const q of L) { if (q.index) for (const i of q.index.array) idx.push(i + base); base += q.attributes.position.count; }
  for (const n of Object.keys(L[0].attributes)) { const z = L[0].attributes[n].itemSize, a = new Float32Array(base * z); let o = 0; for (const q of L) { a.set(q.attributes[n].array, o); o += q.attributes[n].array.length; } g.setAttribute(n, new THREE.BufferAttribute(a, z)); }
  if (idx.length) g.setIndex(idx);
  return g;
}
