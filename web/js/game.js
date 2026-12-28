// Jogador em 3ª pessoa (a pé e de carro), câmera, HUD, mapa com teleporte.
import * as THREE from './three.js';
import { World } from './world.js';
import { LOD } from './materials.js';
import { addLandmarks } from './landmarks.js';
import { addShoppings } from './shoppings.js';
import { addTerrenos } from './terrenos.js';
import { addComercios } from './comercios.js';
import { addOriente } from './oriente.js';
import { addLinhaVerde } from './linhaverde.js';
import { addReplica } from './replica.js';
import { addAndromeda } from './andromeda.js';
import { addCassiano } from './cassiano.js';
import { addSete } from './sete.js';
import { addQuinze } from './quinze.js';
import { addGuilhermino } from './guilhermino.js';
import { addRubiao } from './rubiao.js';
import { addLongo } from './longo.js';
import { addVillaLobos } from './villalobos.js';
import { addBarao } from './barao.js';
import { addAnchieta } from './anchieta.js';
import { addBorbaGato } from './borbagato.js';
import { addJuscelino } from './juscelino.js';
import { addTancredo } from './tancredo.js';
import { addRuiBarbosa } from './ruibarbosa.js';
import { addCidadeJardim } from './cidadejardim.js';
import { addGuadalupe } from './guadalupe.js';
import { addGaragem } from './garagem.js';
import { mundo, NX, NZ } from './tauste.js';
import { addWater } from './water.js';
import { makePerson, suave } from './models.js';
import { criaFx, nuvem } from './fx.js';
import { criaCeu } from './ceu.js';
import { criaAmbientes } from './fisico.js';
import { criaRetrovisores } from './retrovisor.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;                   // interpola entre texels: borda definida e sem escadinha
renderer.toneMapping = THREE.NeutralToneMapping;                    // cores vivas, sem o desbotado do ACES
document.body.appendChild(renderer.domElement); criaAmbientes(renderer);

const HAZE = 0xc4d9e8;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7cc4ee);
scene.fog = new THREE.Fog(HAZE, 900, 8000);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 90000);
scene.add(new THREE.HemisphereLight(0xc6dcff, 0xb8ac98, 1.5));
const sun = new THREE.DirectionalLight(0xffefd2, 3.0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 800 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.04;
                                                               // faces de uma folha só (talude, cone) sem acne
scene.add(sun, sun.target);
const SUN_DIR = new THREE.Vector3(-0.45, 0.8, 0.35).normalize();
const SOMBRA = { c: new THREE.Vector3(), qi: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(SUN_DIR, new THREE.Vector3(), new THREE.Vector3(0, 1, 0))) }; SOMBRA.q = SOMBRA.qi.clone().invert();

const ceu = criaCeu(renderer, SUN_DIR, HAZE), sky = ceu.malha;
scene.add(sky);

const ui = (id) => document.getElementById(id);
const world = new World(scene);

// ---------------------------------------------------------------- estado
// frota: cada veículo guarda o próprio estado; C e car são o último usado (todos nascem na garagem do Tauste)
const person = makePerson(), frota = [];
const estaciona = (id, m, { x = 0, y = 0, z = 0, yaw = 0 } = {}) => { const v = { id, m, x, y, z, vy: 0, yaw, speed: 0, steer: 0, incl: -0.13 }; m.position.set(x, y - 0.015, z); m.rotation.y = yaw; scene.add(m); frota.push(v); return v; };
let car = null, C = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };                       // até entrar no primeiro veículo não há nenhum
scene.add(person);
const P = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, walk: 0, vx: 0, vz: 0 };           // pedestre
let driving = false, primeira = false;                                         // primeira: câmera nos olhos (tecla V)
let camYaw = 0, camPitch = 0.25, camLastMouse = 0, camExtra = 0;
const keys = {};

addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' && !e.repeat && !mapOpen) return efeitos.alterna();
  if (efeitos.aberto) return;
  keys[e.code] = true;
  if (e.code === 'KeyE') toggleCar();
  if (e.code === 'KeyV' && !e.repeat) trocaVisao();
  if (e.code === 'KeyM') toggleMap();
  if (e.code === 'PageUp' || e.code === 'PageDown') { LOD.set(LOD.lodN.value + (e.code === 'PageUp' ? 50 : -50)); lodMsg = performance.now() + 3000; }
  if (e.code === 'KeyR' && driving) { C.speed = 0; C.vy = 0; C.y = world.ground(C.x, C.z, C.y + 2) + 1; }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
renderer.domElement.addEventListener('click', () => efeitos.aberto || renderer.domElement.requestPointerLock());
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  camYaw -= e.movementX * 0.0025;
  camPitch = Math.min(1.5, Math.max(-1.25, camPitch + e.movementY * 0.0025));
  camLastMouse = performance.now();
});
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const efeitos = criaFx({ renderer, scene, camera, sun, pausar: () => { for (const k in keys) delete keys[k]; } });
// distância de (x, z) ao eixo do veículo e o vetor que afasta dele: o corpo é uma cápsula entre os dois círculos de colisão
function afasta(v, x, z) {
  const [f, t] = v.m.userData.meio, s = Math.sin(v.yaw), c = Math.cos(v.yaw), k = Math.max(t, Math.min(f, (x - v.x) * s + (z - v.z) * c)), dx = x - v.x - s * k, dz = z - v.z - c * k;
  return [Math.hypot(dx, dz), dx, dz];
}
function bate(p, r, y, eu) {                                    // empurra o círculo para fora dos veículos parados
  let hit = false;
  for (const v of frota) {
    if (v === eu || Math.abs(v.x - p.x) > 6 || Math.abs(v.z - p.z) > 6 || Math.abs(v.y - y) > 2) continue;
    const R = r + v.m.userData.larg, [d, dx, dz] = afasta(v, p.x, p.z);
    if (d < R && d > 1e-4) { p.x += dx / d * (R - d); p.z += dz / d * (R - d); hit = true; }
  }
  return hit;
}
function aoLado() {                                             // veículo ao alcance da mão
  let m = null, dm = Infinity;                                  // entre dois carros, vale o banco do motorista mais perto
  for (const v of frota) { if (Math.abs(v.x - P.x) > 8 || Math.abs(v.z - P.z) > 8 || Math.abs(v.y - P.y) > 2) continue; const u = v.m.userData, b = u.banco, s = Math.sin(v.yaw), c = Math.cos(v.yaw); if (afasta(v, P.x, P.z)[0] - u.larg > 1.6) continue; const d = Math.hypot(v.x + c * b[0] + s * b[2] - P.x, v.z - s * b[0] + c * b[2] - P.z); if (d < dm) { dm = d; m = v; } }
  return m;
}
function toggleCar() {
  if (driving) {
    driving = false;
    const l = car.userData.larg + 0.6;
    P.x = C.x + Math.cos(C.yaw) * l; P.z = C.z - Math.sin(C.yaw) * l;       // desce pela esquerda
    P.y = world.ground(P.x, P.z, C.y + 1); P.yaw = C.yaw; P.vx = P.vz = 0;
    C.speed = C.steer = 0; person.userData.capacete.visible = false;
  } else {
    const v = aoLado(); if (!v) return;
    driving = true; C = v; car = v.m; camYaw = yawAntes = C.yaw; person.userData.capacete.visible = !!car.userData.moto;
  }
  olhos();
}

// 1ª pessoa: a cabeça some da tela mas continua fazendo sombra
const oculto = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
let yawAntes = 0, mostrador = 0;
function olhos() {
  for (const q of [person.userData.cabeca, person.userData.pescoco]) q.traverse(o => { if (o.isMesh) { o.userData.mat ??= o.material; o.material = primeira ? oculto : o.userData.mat; } });
  camPitch = !primeira ? 0.25 : driving && car.userData.moto ? 0.3 : 0.05;
  camera.fov = primeira ? 72 : 60; camera.near = primeira && driving ? 0.1 : 0.3; camera.updateProjectionMatrix();
}
function trocaVisao() { primeira = !primeira; yawAntes = C.yaw; if (driving) camYaw = C.yaw; olhos(); }

// ---------------------------------------------------------------- física
function stepPerson(dt) {
  const fwd = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), side = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const sp = keys.ShiftLeft ? 7.5 : 3.2;
  let mx = 0, mz = 0;
  if (fwd || side) {
    const a = camYaw;
    mx = Math.sin(a) * fwd - Math.cos(a) * side; mz = Math.cos(a) * fwd + Math.sin(a) * side;
    const l = Math.hypot(mx, mz); mx /= l; mz /= l;
  }
  const seg = q => 1 - Math.exp(-dt * q), ox = P.x, oz = P.z, y0 = P.yaw;                                        // ganha e perde velocidade aos poucos e vira o corpo sem estalo
  P.vx += (mx * sp - P.vx) * seg(mx || mz ? 9 : 12); P.vz += (mz * sp - P.vz) * seg(mx || mz ? 9 : 12);
  if (primeira || mx || mz) { const d = (primeira ? camYaw : Math.atan2(mx, mz)) - P.yaw; P.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * seg(11); }
  const nx = P.x + P.vx * dt, nz = P.z + P.vz * dt;
  if (world.inside(nx, nz)) { P.x = nx; P.z = nz; }
  world.collide(P, 0.4, P.y); if (bate(P, 0.3, P.y)) world.collide(P, 0.4, P.y);
  const g = world.ground(P.x, P.z, P.y);
  if (keys.Space && P.y <= g + 0.05) P.vy = 5;
  if (world.pending.has(world.key(P.x, P.z))) P.vy = 0; else P.vy -= 18 * dt; P.y += P.vy * dt;                 // o trecho ainda está carregando: espera no ar em vez de cair por baixo da calçada
  if (P.y < g) { P.y = g; P.vy = 0; }
  const anda = Math.hypot(P.x - ox, P.z - oz), v = dt ? Math.min(anda / dt, 8) : 0; P.walk = (P.walk + Math.min(anda, 0.5) / person.userData.ciclo(v)) % 1;     // distância andada de fato: encostado na parede, para
  person.position.set(P.x, P.y, P.z);
  person.rotation.y = P.yaw;
  person.userData.anima(P.walk, v < 0.05 ? 0 : v, dt, P.y > g + 0.12, dt ? (P.yaw - y0) / dt : 0);
}

function stepCar(dt, input) {
  const u = car.userData, { v: vmax, a: forca, p = 0.3 } = u.motor;          // p: até que fração da máxima a força é plena; dali em diante quem manda é a potência
  const thr = input ? (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) : 0;
  const steerIn = input ? (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0) : 0;
  const brake = input && keys.Space, corta = input && cambio(dt, thr, brake) ? 0 : 1;                      // embreagem no fundo: o motor não empurra
  if (thr > 0) C.speed += (C.speed < 0 ? 14 : corta * forca * Math.min(1, p * vmax / Math.max(C.speed, 1)) * Math.max(0, 1 - (C.speed / vmax) ** 2)) * dt;      // o fôlego acaba perto da velocidade máxima
  else if (thr < 0) C.speed -= (C.speed > 0 ? 14 : 4 * corta) * dt;
  if (thr <= 0) C.speed -= C.speed * (thr ? 0.25 : 0.5) * dt;    // arrasto
  if (brake) C.speed *= Math.max(0, 1 - 4 * dt);
  if (!thr && Math.abs(C.speed) < 0.05) C.speed = 0;
  C.speed = Math.max(u.moto ? -2 : -10, C.speed);
  const va = Math.abs(C.speed), giro = Math.min(0.6 / (1 + va * 0.06), Math.atan(u.entre * (u.moto ? 11 : 24) / (va * va + 1)));     // aderência: em alta o volante fecha menos
  C.steer += (steerIn * giro - C.steer) * Math.min(1, dt * 6);
  C.yaw += Math.tan(C.steer) * C.speed / u.entre * dt;
  // sub-passos para não atravessar paredes em alta velocidade
  const sub = Math.ceil(Math.abs(C.speed) * dt / 0.5) || 1;
  for (let i = 0; i < sub; i++) {
    const nx = C.x + Math.sin(C.yaw) * C.speed * dt / sub, nz = C.z + Math.cos(C.yaw) * C.speed * dt / sub;
    if (!world.inside(nx, nz)) { C.speed *= -0.2; break; }
    const ox = C.x, oz = C.z;
    C.x = nx; C.z = nz;
    // carro = dois círculos (frente e trás)
    let hit = false;
    for (const off of u.meio) {
      const q = { x: C.x + Math.sin(C.yaw) * off, z: C.z + Math.cos(C.yaw) * off }, muro = world.collide(q, u.larg + 0.03, C.y);
      if (bate(q, u.larg, C.y, C) || muro) { hit = true; C.x += q.x - (C.x + Math.sin(C.yaw) * off); C.z += q.z - (C.z + Math.cos(C.yaw) * off); }
    }
    if (hit) { C.speed *= 0.5; if (Math.hypot(C.x - ox, C.z - oz) < 0.01) C.speed = 0; }
  }
  const g = world.ground(C.x, C.z, C.y), noChao = C.vy === 0;
  if (world.pending.has(world.key(C.x, C.z))) C.vy = 0; else C.vy -= 18 * dt; C.y += C.vy * dt;
  if (C.y < g || noChao && C.y - g < 0.1 + Math.abs(C.speed) * dt * 0.4) { C.y = g; C.vy = 0; }      // na descida acompanha a rua (só a gravidade deixava o carro no ar)
  // inclinação pelo terreno nas quatro rodas
  // roda fora do nível do carro (degrau de pista paralela, beira de viaduto) conta como plana; inclinação limitada
  const f = (dz, dx) => { const h = world.ground(C.x + Math.sin(C.yaw) * dz + Math.cos(C.yaw) * dx, C.z + Math.cos(C.yaw) * dz - Math.sin(C.yaw) * dx, C.y + 1); return Math.abs(h - C.y) > 1 ? C.y : h; };
  const lim = v => Math.max(-0.35, Math.min(0.35, v));
  const me = u.entre / 2, pitch = lim(Math.atan2(f(me, 0) - f(-me, 0), 2 * me)), roll = u.moto ? 0 : lim(Math.atan2(f(0, 0.8) - f(0, -0.8), 1.6));
  car.position.set(C.x, C.y - 0.015, C.z);                     // a pista desenhada fica 2 cm abaixo do chão da física
  const ar = C.y - g, so = u.sombra; so.position.y = 0.035 - ar; so.material.opacity = Math.max(0, 1 - ar / 1.5);
  car.rotation.set(0, 0, 0);
  car.rotateY(C.yaw); car.rotateX(-pitch); car.rotateZ(roll);
  for (const w of u.wheels) w.rotation.x += C.speed * dt / u.raio;
  if (u.moto) {                                                // deita na curva; parada, apoia no descanso ou no pé do piloto
    const k = Math.tan(C.steer) / u.entre, alvo = input ? -Math.max(-0.8, Math.min(0.8, Math.atan(C.speed * C.speed * k / 9.8))) - 0.05 * Math.max(0, 1 - va) : -0.13;
    C.incl += (alvo - C.incl) * Math.min(1, dt * 7); u.inclina.rotation.z = C.incl; u.gira.rotation.y = C.steer;
  } else { u.wheels[0].rotation.y = u.wheels[1].rotation.y = C.steer; u.volante.rotation.z = -C.steer * 3; }
}
// marchas espaçadas até a velocidade máxima. Nos manuais a troca leva TROCA segundos: pisa na embreagem, a mão vai à alavanca, passa pelo ponto morto, engata e volta ao volante. Devolve true com a embreagem no fundo
const TROCA = 0.75, nMarchas = ({ motor, cambio }) => cambio?.n ?? (motor.v > 60 ? 6 : motor.v > 35 ? 5 : 4), fimDa = (u, i) => u.motor.v * (i / nMarchas(u)) ** 1.2;
const canal = (g, n) => g < 0 ? [n > 4 ? -1 : 1.8, -1] : [1 - (g - 1 >> 1), g % 2 ? 1 : -1];                    // H: [para a esquerda, para a frente]
function cambio(dt, thr, brake) {
  const u = car.userData, va = Math.abs(C.speed), n = nMarchas(u), p = C.ped ??= { gas: 0, freio: 0, emb: 0, pe: 0, mao: 0, gx: 1, gz: 1 }; C.g ??= 1; C.t ??= 1; let g = C.g;
  if (C.speed < -0.3 || thr < 0 && C.speed < 0.3) g = -1; else if (g < 0) { if (thr > 0) g = 1; } else { while (g < n && va > fimDa(u, g) * 0.93) g++; while (g > 1 && va < fimDa(u, g - 1) * 0.7) g--; }
  if (!u.cambio) C.g = g; else if (C.t < 1) C.t = Math.min(1, C.t + dt / TROCA); else if (g !== C.g) { C.de = C.g; C.g = g; C.t = 0; }
  const t = C.t, troca = t < 1, vai = (a, b, q) => a + Math.max(-q * dt, Math.min(q * dt, b - a)), freia = brake || thr < 0 && C.speed > 0.3;
  p.emb = !u.cambio ? 0 : troca ? Math.max(suave(0, 0.2, t) - suave(0.68, 0.95, t), p.emb - 6 * dt) : vai(p.emb, va < 1.5 && !thr ? 1 : 0, 6);      // parado, fica na embreagem com a primeira engatada
  p.pe = vai(p.pe, freia ? 1 : 0, 8); p.gas = vai(p.gas, thr && !freia && p.pe < 0.2 && !(troca && t < 0.7) ? 1 : 0, 7); p.freio = vai(p.freio, freia && p.pe > 0.8 ? 1 : 0, 8);
  if (u.cambio) { const [x0, z0] = canal(troca ? C.de : C.g, n), [x1, z1] = canal(C.g, n); p.mao = troca ? suave(0, 0.3, t) - suave(0.7, 1, t) : 0; p.gx = x0 + (x1 - x0) * suave(0.42, 0.54, t); p.gz = z0 * (1 - suave(0.32, 0.44, t)) + z1 * suave(0.52, 0.66, t); }
  return p.emb > 0.6;
}
function painel() {
  const u = car.userData, { motor, moto, instrumentos } = u, va = Math.abs(C.speed), g = Math.max(1, C.g ?? 1), emb = C.ped?.emb ?? 0;
  const corte = moto ? (motor.v > 80 ? 13500 : 8000) : motor.cv > 800 ? 9200 : motor.v > 80 ? 7000 : 5600;
  instrumentos?.({ kmh: va * 3.6, rpm: Math.max(850, corte * va / fimDa(u, g) * (1 - 0.45 * emb)) + (keys.KeyW && va < 1 ? 900 : 0), marcha: C.speed < -0.1 ? 'R' : va < 0.1 && !keys.KeyW ? (moto ? 'N' : 'P') : g });
}

// ---------------------------------------------------------------- câmera
const camPos = new THREE.Vector3();
function stepCamera(dt) {
  const t = driving ? C : P;
  if (primeira) { camYaw += driving ? C.yaw - yawAntes : 0; }                 // o olhar gira junto com o carro
  yawAntes = C.yaw;
  if (driving && performance.now() - camLastMouse > 1500 && Math.abs(C.speed) > 2) {
    let d = (C.yaw + (C.speed < 0 && !primeira ? Math.PI : 0)) - camYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    camYaw += d * Math.min(1, dt * 2.5);
  }
  if (primeira) { deDentro(t); return luzes(t); }
  const dist = (driving ? 8 + Math.abs(C.speed) * 0.06 : 4.5) + camExtra, h = driving ? 1.6 : 1.5;
  const target = new THREE.Vector3(t.x, t.y + h, t.z);
  const want = new THREE.Vector3(
    t.x - Math.sin(camYaw) * Math.cos(camPitch) * dist,
    t.y + h + Math.sin(camPitch) * dist,
    t.z - Math.cos(camYaw) * Math.cos(camPitch) * dist);
  want.y = Math.max(want.y, world.height(want.x, want.z) + 0.6);
  const teto = world.teto(t.x, t.z, t.y);
  if (teto < Infinity) {                                      // dentro da garagem: câmera fica sob a laje e entre as fachadas
    for (const d of world.decks) if (d.dentro(t.x, t.z)) d.prende(want);
    want.y = Math.max(t.y + 0.7, Math.min(want.y, Math.min(teto, world.teto(want.x, want.z, t.y)) - 0.75));
  }
  camPos.lerp(want, Math.min(1, dt * 10));
  if (camPos.distanceTo(want) > 50) camPos.copy(want);
  camera.position.copy(camPos);
  if (camPitch < -0.15) target.y += Math.tan(Math.min(1.1, -camPitch - 0.15)) * camPos.distanceTo(target);      // olhar para cima: a câmera não desce do chão, então o alvo sobe
  camera.lookAt(target);
  luzes(t);
}
const Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ');
function deDentro() {                                           // olhos do motorista, do piloto ou de quem anda
  const u = car?.userData, base = driving ? u.inclina ?? car : null;
  if (base && !u.moto) camera.position.fromArray(u.olho).applyMatrix4((base.updateWorldMatrix(true, false), base.matrixWorld));
  else { const c = person.userData.cabeca; c.updateWorldMatrix(true, false); c.getWorldPosition(camera.position); const f = base ? -0.02 : 0.14; camera.position.y += 0.15; camera.position.x += Math.sin(P.yaw) * f; camera.position.z += Math.cos(P.yaw) * f; }
  camera.quaternion.setFromEuler(E.set(-camPitch, camYaw - (driving ? C.yaw : 0) + Math.PI, 0));
  if (base) camera.quaternion.premultiply(base.getWorldQuaternion(Q));
  camPos.copy(camera.position);
}
function luzes(t) {
  // mapa de sombra um pouco à frente da câmera e preso à grade dos próprios texels: a borda não tremula quando se anda
  const tx = 180 / sun.shadow.mapSize.x, c = SOMBRA.c.set(t.x + Math.sin(camYaw) * 45, t.y, t.z + Math.cos(camYaw) * 45).applyQuaternion(SOMBRA.q);
  c.x = Math.round(c.x / tx) * tx; c.y = Math.round(c.y / tx) * tx; c.applyQuaternion(SOMBRA.qi);
  sun.target.position.copy(c); sun.position.copy(c).addScaledVector(SUN_DIR, 400);
  sky.position.copy(camera.position);
}

// ---------------------------------------------------------------- HUD e mapa
const mapC = ui('map'), mapX = mapC.getContext('2d');
let mapImg = null, mapOpen = false, mapV = null, mapRoads = null;
// ruas da cidade inteira (roads.bin: Int16 [cls, n, x, z, ...]*), um Path2D por estilo em metros
// [classes, cor, largura em px, largura real em m, zoom mínimo em px/m, tracejado]
const MAP_STY = [[c => c >= 9 && c <= 14, '#7d8a7a', 1, 2, 0.6, []], [c => c === 16, '#8a7f74', 1.5, 3, 0, [6, 4]],
  [c => (c >= 5 && c <= 8) || c === 15, '#bfc4c9', 0.7, 6, 0.06, []], [c => c >= 2 && c <= 4, '#f4f4f4', 2, 9, 0, []], [c => c <= 1, '#ffd27a', 3, 12, 0, []]];
fetch('data/roads.bin').then(r => r.arrayBuffer()).then(b => {
  const a = new Int16Array(b), P = MAP_STY.map(() => new Path2D());
  for (let k = 0; k < a.length;) {
    const c = a[k], n = a[k + 1], p = P[MAP_STY.findIndex(([f]) => f(c))];
    for (let i = 0; i < n; i++) i ? p.lineTo(a[k + 2 + i * 2], a[k + 3 + i * 2]) : p.moveTo(a[k + 2], a[k + 3]);
    k += 2 + n * 2;
  }
  mapRoads = P; if (mapOpen) drawMap();
}).catch(() => {});
function toggleMap() {
  mapOpen = !mapOpen;
  mapC.style.display = mapOpen ? 'block' : 'none';
  if (mapOpen) { document.exitPointerLock(); mapV = mapFit(); drawMap(); }
}
mapC.addEventListener('wheel', (e) => {                       // zoom no cursor
  e.preventDefault();
  const fit = mapFit(), s2 = Math.min(Math.max(mapV.s * Math.exp(-e.deltaY * 0.0015), fit.s), 20), k = s2 / mapV.s;
  mapV = { s: s2, ox: e.clientX - (e.clientX - mapV.ox) * k, oz: e.clientY - (e.clientY - mapV.oz) * k };
  drawMap();
}, { passive: false });
function mapFit() {
  const m = world.meta, s = Math.min(innerWidth * 0.92 / world.W, innerHeight * 0.92 / world.D);
  return { s, ox: (innerWidth - world.W * s) / 2 - m.gx0 * s, oz: (innerHeight - world.D * s) / 2 - m.gz0 * s };
}
function drawMap() {
  mapC.width = innerWidth; mapC.height = innerHeight;
  const { s, ox, oz } = mapV, m = world.meta;
  mapX.fillStyle = 'rgba(0,0,0,.75)'; mapX.fillRect(0, 0, innerWidth, innerHeight);
  if (mapImg) mapX.drawImage(mapImg, m.gx0 * s + ox, m.gz0 * s + oz, world.W * s, world.D * s);
  if (mapRoads) {
    mapX.setTransform(s, 0, 0, s, ox, oz); mapX.lineCap = mapX.lineJoin = 'round';
    MAP_STY.forEach(([, col, px, wm, zmin, dash], i) => {
      if (s < zmin) return;
      mapX.strokeStyle = col; mapX.lineWidth = Math.max(px / s, wm); mapX.setLineDash(dash.map(d => d / s));
      mapX.stroke(mapRoads[i]);
    });
    mapX.setTransform(1, 0, 0, 1, 0, 0); mapX.setLineDash([]);
  }
  mapX.strokeStyle = '#ffcc00'; mapX.lineWidth = 2; mapX.beginPath();
  m.area.forEach(([x, z], i) => i ? mapX.lineTo(x * s + ox, z * s + oz) : mapX.moveTo(x * s + ox, z * s + oz));
  mapX.stroke();
  mapX.fillStyle = '#ff5a00';
  for (const [x, , z] of m.barriers) mapX.fillRect(x * s + ox - 2, z * s + oz - 2, 4, 4);
  const t = driving ? C : P;
  mapX.fillStyle = '#00e5ff'; mapX.beginPath(); mapX.arc(t.x * s + ox, t.z * s + oz, 6, 0, 7); mapX.fill();
  mapX.fillStyle = '#fff'; mapX.font = '16px sans-serif';
  mapX.fillText('Roda do mouse: zoom  •  Clique para teleportar  •  M fecha  •  laranja = barreiras nas saídas', 20, 30);
}
mapC.addEventListener('click', (e) => {
  const { s, ox, oz } = mapV, x = (e.clientX - ox) / s, z = (e.clientY - oz) / s;
  if (!world.inside(x, z)) return;
  teleport(x, z);
  toggleMap();
});

function teleport(x, z) {
  const ang = driving ? C.yaw : 0;
  C.x = x; C.z = z; C.y = world.height(x, z) + 2; C.speed = 0; C.vy = 0; C.yaw = ang;
  P.x = x + 3; P.z = z; P.y = world.height(x + 3, z) + 2; P.vy = 0;
  camPos.set(x, C.y + 30, z + 30);
}

const lonlat = (x, z) => {
  const KX = 111320 * Math.cos(-23.2 * Math.PI / 180);
  return [(-z / 110574 - 23.2).toFixed(5), (x / KX - 45.88).toFixed(5)];
};
let hudT = 0, lodMsg = 0;
function hud(dt) {
  if ((hudT += dt) < 0.25) return; hudT = 0;
  let alvo; const t = driving ? C : P, [la, lo] = lonlat(t.x, t.z);
  ui('street').textContent = world.streetAt(t.x, t.z) || '—';
  ui('info').textContent = `${driving ? `${car.userData.nome}  •  ${Math.abs(C.speed * 3.6).toFixed(0)} km/h` : 'a pé'}  •  ${la}, ${lo}  •  alt ${t.y.toFixed(0)} m${performance.now() < lodMsg ? `  •  qualidade máxima até ${LOD.lodN.value} m` : ''}`;
  ui('hint').style.display = !driving && (alvo = aoLado()) ? 'block' : 'none'; if (alvo) ui('hint').textContent = `E — ${alvo.m.userData.moto ? 'pilotar' : 'dirigir'}: ${alvo.m.userData.nome}`;
}

// ---------------------------------------------------------------- minimapa: ruas até 300 m, centrado no jogador, frente para cima
const miniC = ui('mini'), miniX = miniC.getContext('2d'), MINI_R = 300;
const MINI_COL = c => c <= 1 ? '#ffd27a' : c <= 4 ? '#f4f4f4' : c <= 8 || c === 15 ? '#bfc4c9' : c === 16 ? '#8a7f74' : '#7d8a7a';
function minimap() {
  const t = driving ? C : P, W = miniC.width, cx = W / 2, R = W / 2 - 4, s = R / MINI_R;
  const sy = Math.sin(camYaw), cy = Math.cos(camYaw);         // topo do minimapa = para onde a câmera olha
  // frente do personagem = (sin, cos) vai para cima; direita = (-cos, sin)
  const px = (x, z) => cx + (-(x - t.x) * cy + (z - t.z) * sy) * s, pz = (x, z) => cx - ((x - t.x) * sy + (z - t.z) * cy) * s;
  miniX.clearRect(0, 0, W, W);
  miniX.save(); miniX.beginPath(); miniX.arc(cx, cx, R, 0, 7); miniX.clip();
  miniX.fillStyle = 'rgba(28,34,30,.82)'; miniX.fillRect(0, 0, W, W);
  miniX.lineCap = miniX.lineJoin = 'round';
  const lists = [[], []];                                    // menores primeiro, principais por cima
  for (const c of world.loaded.values()) for (const r of c.mini || []) lists[r[0] <= 4 ? 1 : 0].push(r);
  for (const L of lists) for (const [cls, w, , , xyz] of L) {
    const n = xyz.length / 3;
    let near = false;
    for (let i = 0; i < n; i += 4) if (Math.abs(xyz[i * 3] - t.x) < MINI_R + 60 && Math.abs(xyz[i * 3 + 2] - t.z) < MINI_R + 60) { near = true; break; }
    if (!near) continue;
    miniX.strokeStyle = MINI_COL(cls); miniX.lineWidth = Math.max(cls >= 9 && cls !== 15 ? 1.5 : 2.5, w * s);
    miniX.setLineDash(cls === 16 ? [6, 4] : []);
    miniX.beginPath();
    for (let i = 0; i < n; i++) { const x = xyz[i * 3], z = xyz[i * 3 + 2]; i ? miniX.lineTo(px(x, z), pz(x, z)) : miniX.moveTo(px(x, z), pz(x, z)); }
    miniX.stroke();
  }
  miniX.setLineDash([]);
  miniX.restore();
  miniX.strokeStyle = 'rgba(255,255,255,.85)'; miniX.lineWidth = 4; miniX.beginPath(); miniX.arc(cx, cx, R, 0, 7); miniX.stroke();
  miniX.fillStyle = '#00e5ff'; miniX.strokeStyle = '#003a44'; miniX.lineWidth = 3;   // jogador: seta para cima
  miniX.beginPath(); miniX.moveTo(cx, cx - 16); miniX.lineTo(cx + 11, cx + 12); miniX.lineTo(cx, cx + 6); miniX.lineTo(cx - 11, cx + 12); miniX.closePath(); miniX.fill(); miniX.stroke();
  const k = R - 18, ax = cx - sy * k, ay = cx + cy * k;      // N geográfico (-z) na borda
  miniX.fillStyle = '#e53935'; miniX.beginPath(); miniX.arc(ax, ay, 15, 0, 7); miniX.fill();
  miniX.fillStyle = '#fff'; miniX.font = 'bold 20px system-ui, sans-serif'; miniX.textAlign = 'center'; miniX.textBaseline = 'middle'; miniX.fillText('N', ax, ay + 1);
}

// ---------------------------------------------------------------- loop
let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  if (!mapOpen && !efeitos.aberto) {
    if (driving) stepCar(dt, true); else { stepPerson(dt); if (car) stepCar(dt, false); }
    const u = car?.userData, colo = driving ? u.inclina ?? car : scene; if (person.parent !== colo) colo.add(person);                       // ao volante, o boneco vai sentado no carro
    if (driving) {
      person.position.fromArray(u.banco); person.rotation.y = 0; if (u.moto) person.userData.pilota(u.pose, C.steer, Math.max(0, 1 - Math.abs(C.speed) / 1.5), -u.assento); else person.userData.dirige(C.steer, u, C.ped);
      P.x = C.x; P.z = C.z; P.y = C.y; P.yaw = C.yaw; if (primeira && now - mostrador > 80) { mostrador = now; painel(); }
    }
    for (const v of frota) { const d = v === C ? 0 : Math.hypot(v.x - P.x, v.z - P.z), perto = d < 30; v.m.visible = d < 160; if (v.perto !== perto) { v.perto = perto; v.m.traverse(o => { if (o.isMesh && o.material.userData.dentro) o.visible = perto; }); } }   // cabine de longe não se vê e é metade do peso do carro
  }
  stepCamera(dt);
  const t = driving ? C : P;
  world.update(t.x, t.z); replica(t.x, t.z); garagem(t.x, t.z, frota);
  hud(dt);
  minimap();
  ceu.passo(now, camera.position); retrovisores.passo(driving ? car : null, camera); efeitos.desenha(now);
  requestAnimationFrame(loop);
}

await world.load((s) => ui('loading').textContent = `Carregando ${s}…`);
mapImg = world.groundTex.image;
addLandmarks(scene, world.meta, world);
addShoppings(scene, world); addTerrenos(scene, world); addComercios(scene, world); addOriente(scene, world); addLinhaVerde(scene, world); addAndromeda(scene, world); addCassiano(scene, world); addSete(scene, world); addQuinze(scene, world); addGuilhermino(scene, world); addRubiao(scene, world); addLongo(scene, world); addVillaLobos(scene, world); addBarao(scene, world); addAnchieta(scene, world); addBorbaGato(scene, world); addJuscelino(scene, world); addTancredo(scene, world); addRuiBarbosa(scene, world); addCidadeJardim(scene, world); addGuadalupe(scene, world); const replica = await addReplica(scene, world);
addWater(scene, world); const retrovisores = criaRetrovisores(renderer, scene), garagem = addGaragem(scene, world, async (id, m, vaga) => {
  renderer.setRenderTarget(nuvem.alvo); const pronto = renderer.compileAsync(m, camera, scene); renderer.setRenderTarget(null); await pronto; estaciona(id, m, vaga);   // compila antes de aparecer (com alvo de render, como os passes de fx.js), senão o jogo engasga
});
// começa na calçada do Tauste, de frente para as entradas da garagem
teleport(...mundo(27, 12.5));
[P.x, P.z] = mundo(17, 6); P.y = world.height(P.x, P.z) + 2; P.yaw = camYaw = Math.atan2(-NX, -NZ);
ui('loading').style.display = 'none';
window.__game = { retrovisores, world, P, frota, person, estaciona, trocaVisao, toggleCar, keys, get C() { return C; }, get car() { return car; }, teleport, camera, renderer, scene, sun, efeitos, ceu, get driving() { return driving; }, cam(y, p, d) { camYaw = y; camPitch = p; camExtra = d || 0; camLastMouse = performance.now() + 1e9; } };
requestAnimationFrame(loop);
