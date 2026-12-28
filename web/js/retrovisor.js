// Retrovisores que refletem de verdade: só os do veículo em uso, um por quadro, cada um com a própria câmera virada para trás.
import * as THREE from './three.js';
import { fisico, SUP } from './fisico.js';

let parado = null;
/** Vidro de retrovisor: a lateral da textura acompanha x, porque a câmera olha para trás (o que está à esquerda do carro aparece à esquerda). */
export function vidroEspelho(g) {
  g.computeBoundingBox(); const { min, max } = g.boundingBox, p = g.attributes.position, w = max.x - min.x, h = max.y - min.y, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - min.x) / w; uv[i * 2 + 1] = (p.getY(i) - min.y) / h; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); const c = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); g.boundingBox = null;
  const m = new THREE.Mesh(g, parado ??= fisico({ color: 0xb9d3e2, sup: SUP.espelho })); m.position.copy(c); m.userData.espelho = { aspecto: w / h }; return m;
}
export function criaRetrovisores(renderer, scene) {
  const cam = new THREE.PerspectiveCamera(), giro = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), q = new THREE.Vector3(), tronco = new THREE.Frustum(), M = new THREE.Matrix4(), bola = new THREE.Sphere(); let dono = null, L = [], vez = 0, antes = 0;
  function troca(car) {
    for (const { m, rt, mat } of L) { m.material = parado; rt.dispose(); mat.dispose(); } L = []; dono = car; car?.traverse(m => { const e = m.userData.espelho; if (!e) return;
      const w = 512, h = Math.round(w / e.aspecto), rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), mat = new THREE.MeshBasicMaterial({ map: rt.texture, color: 0xe4eaee }); L.push({ m, rt, mat, e }); });
  }
  /** `car` = veículo em uso (ou null); `olho` = câmera do jogo. */
  return { get lista() { return L; }, passo(car, olho) {
    if (car !== dono) troca(car); const agora = performance.now(); if (!L.length || agora - antes < 30) return; antes = agora; olho.updateMatrixWorld(); tronco.setFromProjectionMatrix(M.multiplyMatrices(olho.projectionMatrix, olho.matrixWorldInverse));
    for (let i = 0; i < L.length; i++) {                                                         // o próximo da fila que esteja à vista, por trás do vidro
      const { m, rt, mat, e } = L[vez = (vez + 1) % L.length]; m.updateWorldMatrix(true, false); m.getWorldPosition(v); m.getWorldQuaternion(giro); q.copy(olho.position).sub(v); if (q.length() > 9 || q.dot(cam.up.set(0, 0, -1).applyQuaternion(giro)) < 0 || !tronco.intersectsSphere(bola.set(v, 0.15))) continue;
      const lado = Math.abs(m.position.x) < 0.1 ? 0 : Math.sign(m.position.x); E.set(-0.05, -lado * (car.userData.moto ? 0.34 : 0.17), 0); cam.up.set(0, 1, 0); cam.position.copy(v); cam.quaternion.copy(giro).multiply(new THREE.Quaternion().setFromEuler(E)); cam.fov = lado ? Math.min(34, 46 / e.aspecto) : 10.5; cam.aspect = e.aspecto; cam.near = 0.06; cam.far = 350; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      const s = renderer.shadowMap.autoUpdate, alvo = renderer.getRenderTarget(); renderer.shadowMap.autoUpdate = false; for (const o of L) o.m.visible = false;
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(alvo); for (const o of L) o.m.visible = true; renderer.shadowMap.autoUpdate = s; m.material = mat; return;
    }
  } };
}
