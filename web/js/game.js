// Jogador em 3ª pessoa (a pé e de carro), câmera, HUD, mapa com teleporte.
import * as THREE from './three.js';
import { World } from './world.js';
import { NOISE, LOD } from './materials.js';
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
import { addCidadeJardim } from './cidadejardim.js';
import { addGuadalupe } from './guadalupe.js';
import { addWater } from './water.js';
import { makePerson, makeCar } from './models.js';
import { criaFx, ceuPasse, CEU_GLSL } from './fx.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;                       // PCF com raio (abaixo): borda macia, sem escadinha em encosta rasante
renderer.toneMapping = THREE.NeutralToneMapping;                    // cores vivas, sem o desbotado do ACES
document.body.appendChild(renderer.domElement);

const HAZE = 0xcfe6f2;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7cc4ee);
scene.fog = new THREE.Fog(HAZE, 900, 8000);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 90000);
scene.add(new THREE.HemisphereLight(0xd6e8ff, 0xb8ac98, 2.1));
const sun = new THREE.DirectionalLight(0xfff0cf, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 1, far: 800 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.04;
sun.shadow.radius = 4; sun.shadow.blurSamples = 8;                                       // faces de uma folha só (talude, cone) sem acne
scene.add(sun, sun.target);
const SUN_DIR = new THREE.Vector3(-0.45, 0.8, 0.35).normalize();

// céu: gradiente + nuvens fofas chapadas em dois tons
const sky = new THREE.Mesh(new THREE.SphereGeometry(80000, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(0x2f8fe0) }, bot: { value: new THREE.Color(HAZE) }, passe: ceuPasse },
  vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform vec3 top, bot; varying vec3 p; ${CEU_GLSL} ${NOISE}
    float puff(vec2 q){ return vnoise(q) * 0.55 + vnoise(q * 2.3 + 9.0) * 0.3 + vnoise(q * 5.1 + 3.0) * 0.15; }
    void main(){
      vec3 c = mix(bot, top, pow(max(p.y, 0.), 0.55));
      if (p.y > 0.02) {
        vec2 q = p.xz / (p.y + 0.22) * 2.1 + 4.0;
        float d = puff(q), e = puff(q + vec2(-0.16, 0.12)), m = smoothstep(0.56, 0.59, d) * smoothstep(0.02, 0.12, p.y);
        c = mix(c, mix(vec3(0.74, 0.86, 0.96), vec3(1.0), smoothstep(-0.02, 0.03, d - e + 0.02)), m * 0.94);
      }
      gl_FragColor = vec4(paraPasse(c), 1.); }`,
}));
scene.add(sky);

const ui = (id) => document.getElementById(id);
const world = new World(scene);

// ---------------------------------------------------------------- estado
const person = makePerson(), car = makeCar();
scene.add(person, car);
const P = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, walk: 0 };           // pedestre
const C = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, speed: 0, steer: 0 }; // carro
let driving = false;
let camYaw = 0, camPitch = 0.25, camLastMouse = 0, camExtra = 0;
const keys = {};

addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' && !e.repeat && !mapOpen) return efeitos.alterna();
  if (efeitos.aberto) return;
  keys[e.code] = true;
  if (e.code === 'KeyE') toggleCar();
  if (e.code === 'KeyM') toggleMap();
  if (e.code === 'PageUp' || e.code === 'PageDown') { LOD.set(LOD.lodN.value + (e.code === 'PageUp' ? 50 : -50)); lodMsg = performance.now() + 3000; }
  if (e.code === 'KeyR' && driving) { C.speed = 0; C.vy = 0; C.y = world.ground(C.x, C.z, C.y + 2) + 1; }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
renderer.domElement.addEventListener('click', () => efeitos.aberto || renderer.domElement.requestPointerLock());
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return;
  camYaw -= e.movementX * 0.0025;
  camPitch = Math.min(1.5, Math.max(-0.35, camPitch + e.movementY * 0.0025));
  camLastMouse = performance.now();
});
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const efeitos = criaFx({ renderer, scene, camera, sun, pausar: () => { for (const k in keys) delete keys[k]; } });
function toggleCar() {
  if (driving) {
    driving = false;
    P.x = C.x + Math.cos(C.yaw) * 2.2; P.z = C.z - Math.sin(C.yaw) * 2.2;   // desce pela esquerda
    P.y = world.ground(P.x, P.z, C.y + 1); P.yaw = C.yaw;
    C.speed = 0;
  } else if (Math.hypot(P.x - C.x, P.z - C.z) < 4.5) {
    driving = true;
    camYaw = C.yaw;
  }
}

// ---------------------------------------------------------------- física
function stepPerson(dt) {
  const fwd = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), side = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const sp = keys.ShiftLeft ? 7.5 : 3.2;
  let mx = 0, mz = 0;
  if (fwd || side) {
    const a = camYaw;
    mx = Math.sin(a) * fwd - Math.cos(a) * side; mz = Math.cos(a) * fwd + Math.sin(a) * side;
    const l = Math.hypot(mx, mz); mx /= l; mz /= l;
    P.yaw = Math.atan2(mx, mz);
  }
  const nx = P.x + mx * sp * dt, nz = P.z + mz * sp * dt;
  if (world.inside(nx, nz)) { P.x = nx; P.z = nz; }
  world.collide(P, 0.4, P.y);
  const g = world.ground(P.x, P.z, P.y);
  if (keys.Space && P.y <= g + 0.05) P.vy = 5;
  P.vy -= 18 * dt; P.y += P.vy * dt;
  if (P.y < g) { P.y = g; P.vy = 0; }
  P.walk += (fwd || side) ? dt * sp * 2.2 : 0;
  person.position.set(P.x, P.y, P.z);
  person.rotation.y = P.yaw;
  const s = (fwd || side) ? Math.sin(P.walk) * 0.6 : 0, { legs, arms } = person.userData;
  legs[0].rotation.x = s; legs[1].rotation.x = -s; arms[0].rotation.x = -s; arms[1].rotation.x = s;
}

function stepCar(dt, input) {
  const thr = input ? (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) : 0;
  const steerIn = input ? (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0) : 0;
  const brake = input && keys.Space;
  if (thr > 0) C.speed += (C.speed < 0 ? 14 : 7) * dt;
  else if (thr < 0) C.speed -= (C.speed > 0 ? 14 : 4) * dt;
  C.speed -= C.speed * (0.25 + (thr ? 0 : 0.6)) * dt;            // arrasto
  if (brake) C.speed *= Math.max(0, 1 - 4 * dt);
  C.speed = Math.max(-10, Math.min(48, C.speed));
  C.steer += (steerIn * 0.6 / (1 + Math.abs(C.speed) * 0.06) - C.steer) * Math.min(1, dt * 6);
  C.yaw += C.steer * C.speed / 2.6 * dt;
  // sub-passos para não atravessar paredes em alta velocidade
  const sub = Math.ceil(Math.abs(C.speed) * dt / 0.5) || 1;
  for (let i = 0; i < sub; i++) {
    const nx = C.x + Math.sin(C.yaw) * C.speed * dt / sub, nz = C.z + Math.cos(C.yaw) * C.speed * dt / sub;
    if (!world.inside(nx, nz)) { C.speed *= -0.2; break; }
    const ox = C.x, oz = C.z;
    C.x = nx; C.z = nz;
    // carro = dois círculos (frente e trás)
    let hit = false;
    for (const off of [1.1, -1.1]) {
      const q = { x: C.x + Math.sin(C.yaw) * off, z: C.z + Math.cos(C.yaw) * off };
      if (world.collide(q, 1.0, C.y)) { hit = true; C.x += q.x - (C.x + Math.sin(C.yaw) * off); C.z += q.z - (C.z + Math.cos(C.yaw) * off); }
    }
    if (hit) { C.speed *= 0.5; if (Math.hypot(C.x - ox, C.z - oz) < 0.01) C.speed = 0; }
  }
  const g = world.ground(C.x, C.z, C.y);
  C.vy -= 18 * dt; C.y += C.vy * dt;
  if (C.y < g) { C.y = g; C.vy = 0; }
  // inclinação pelo terreno nas quatro rodas
  // roda fora do nível do carro (degrau de pista paralela, beira de viaduto) conta como plana; inclinação limitada
  const f = (dz, dx) => { const h = world.ground(C.x + Math.sin(C.yaw) * dz + Math.cos(C.yaw) * dx, C.z + Math.cos(C.yaw) * dz - Math.sin(C.yaw) * dx, C.y + 1); return Math.abs(h - C.y) > 1 ? C.y : h; };
  const lim = v => Math.max(-0.35, Math.min(0.35, v));
  const pitch = lim(Math.atan2(f(1.4, 0) - f(-1.4, 0), 2.8)), roll = lim(Math.atan2(f(0, 0.9) - f(0, -0.9), 1.8));
  car.position.set(C.x, C.y, C.z);
  car.rotation.set(0, 0, 0);
  car.rotateY(C.yaw); car.rotateX(-pitch); car.rotateZ(roll);
  for (const w of car.userData.wheels) w.rotation.x += C.speed * dt / 0.33;
  car.userData.wheels[0].rotation.y = car.userData.wheels[1].rotation.y = C.steer;
}

// ---------------------------------------------------------------- câmera
const camPos = new THREE.Vector3();
function stepCamera(dt) {
  const t = driving ? C : P;
  if (driving && performance.now() - camLastMouse > 1500 && Math.abs(C.speed) > 2) {
    let d = (C.yaw + (C.speed < 0 ? Math.PI : 0)) - camYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    camYaw += d * Math.min(1, dt * 2.5);
  }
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
  camera.lookAt(target);
  sun.position.copy(target).addScaledVector(SUN_DIR, 400);
  sun.target.position.copy(target);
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
  const t = driving ? C : P, [la, lo] = lonlat(t.x, t.z);
  ui('street').textContent = world.streetAt(t.x, t.z) || '—';
  ui('info').textContent = `${driving ? `${Math.abs(C.speed * 3.6).toFixed(0)} km/h` : 'a pé'}  •  ${la}, ${lo}  •  alt ${t.y.toFixed(0)} m${performance.now() < lodMsg ? `  •  qualidade máxima até ${LOD.lodN.value} m` : ''}`;
  ui('hint').style.display = !driving && Math.hypot(P.x - C.x, P.z - C.z) < 4.5 ? 'block' : 'none';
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
    if (driving) stepCar(dt, true); else { stepPerson(dt); stepCar(dt, false); }
    person.visible = !driving;
    if (driving) { P.x = C.x; P.z = C.z; P.y = C.y; }
  }
  stepCamera(dt);
  const t = driving ? C : P;
  world.update(t.x, t.z); replica(t.x, t.z);
  hud(dt);
  minimap();
  efeitos.desenha(now);
  requestAnimationFrame(loop);
}

await world.load((s) => ui('loading').textContent = `Carregando ${s}…`);
mapImg = world.groundTex.image;
addLandmarks(scene, world.meta, world);
addShoppings(scene, world); addTerrenos(scene, world); addComercios(scene, world); addOriente(scene, world); addLinhaVerde(scene, world); addAndromeda(scene, world); addCassiano(scene, world); addSete(scene, world); addQuinze(scene, world); addGuilhermino(scene, world); addRubiao(scene, world); addLongo(scene, world); addVillaLobos(scene, world); addBarao(scene, world); addAnchieta(scene, world); addCidadeJardim(scene, world); addGuadalupe(scene, world); const replica = await addReplica(scene, world);
addWater(scene, world);
const [sx, , sz] = world.meta.spawn;
teleport(sx, sz);
P.x = sx + 3;
ui('loading').style.display = 'none';
window.__game = { world, P, C, teleport, camera, renderer, scene, sun, efeitos, get driving() { return driving; }, cam(y, p, d) { camYaw = y; camPitch = p; camExtra = d || 0; camLastMouse = performance.now() + 1e9; } };
requestAnimationFrame(loop);
