// Mundo: terreno (perto/médio/horizonte), chunks de prédios+ruas, colisão e consultas de chão.
import { recorta } from './tauste.js';
import * as THREE from './three.js';
import { buildingMaterial, roadMaterial, toon, NOISE, LOD, useLod } from './materials.js';
import { buildStreetscape, buildCycleways, pousaCiclo, desviaCiclo, eixoCiclo, sobreCiclo, buildSidewalks, buildParking, buildPower, buildBridges, PALM_CROWN, PALM_TRUNK } from './streetscape.js';
import { buildSigns } from './signs.js';
import { buildBuildings, buildDetails } from './buildings.js';
import { buildMarkings } from './markings.js';
import { share, unpack } from './pack.js';
const HALF = 350;                        // meia diagonal do chunk (as distâncias abaixo são até o centro dele)
const SIGN_DROP = 200;                   // folga para não montar e desmontar na divisa (atlas de texto por chunk)

// neblina do chão longe e das serras: igual à da cidade até 30%, depois devagar até 70 km (com duas neblinas o chão ficava branco antes das serras verdes)
const NEBLINA = 'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, max(min(smoothstep(900.0, 8000.0, vFogDepth), 0.3), smoothstep(1500.0, 70000.0, vFogDepth) * 0.9));';
const LOAD_R = 2400, DROP_R = 3000, GRID = 25;

export class World {
  constructor(scene) {
    this.scene = scene;
    this.loaded = new Map();   // key -> {group, grid, hgrid, surf, mini, ...} (build)
    this.pending = new Set();
    this.staticGrid = new Map();   // paredes dos marcos (sempre carregadas)
    this.deckGrid = new Map();     // paredes de um andar só (garagem): valem perto da altura delas
    this.fosso = null;            // recorte do Colinas: { a, u, v, L, W, y } (terrenos.js)
    this.decks = [];               // prédios com pisos dirigíveis: { dentro, ys, prende } (shoppings.js)
  }

  addStaticWall(ax, az, bx, bz) { addEdge(this.staticGrid, ax, az, bx, bz); }
  addDeckWall(ax, az, bx, bz, ya, yb) { addEdge(this.deckGrid, ax, az, bx, bz, ya, yb); }
  teto(x, z, y) { let t = Infinity; for (const d of this.decks) if (d.dentro(x, z)) for (const s of d.ys(x, z)) if (s > y + 1.3 && s < t) t = s; return t; }   // piso logo acima da cabeça

  async load(progress) {
    const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r; };
    progress('metadados');
    const m = this.meta = await (await get('data/meta.json')).json();
    progress('relevo');
    this.h = new Uint16Array(await (await get('data/height.bin')).arrayBuffer());
    this.mask = new Uint8Array(await (await get('data/mask.bin')).arrayBuffer());
    this.far = new Uint16Array(await (await get('data/far.bin')).arrayBuffer());
    progress('textura do chão');
    const tex = this.groundTex = await new THREE.TextureLoader().loadAsync('data/ground.jpg');
    tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    tex.needsUpdate = true;
    this.hasContent = new Set(m.chunks);
    const wk = this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });   // calcula a geometria sem parar o jogo
    this.jobs = new Map(); this.jobId = 0;
    wk.onmessage = ({ data: { id, out, err } }) => { const [ok, no] = this.jobs.get(id); this.jobs.delete(id); err ? no(err) : ok(out); };
    wk.onerror = e => console.error('worker', e.message, e.filename, e.lineno);
    wk.postMessage({ op: 'init', init: { meta: m, h: this.h, hasContent: this.hasContent } });
    this.W = (m.nx - 1) * m.cell; this.D = (m.nz - 1) * m.cell;
    this.groundMat = share('groundMat', toon({ classe: 'chao', map: tex }));
    this.midMat = toon({ classe: 'chao', map: tex }); this.midMat.customProgramCacheKey = () => 'longe';   // neblina própria: sem a chave o three reusa o programa do chão de perto
    // recorte do terreno dentro das valas desenhadas à parte (water.js, AGUA.can): segmentos xz + meia largura
    this.cut = { cutSeg: { value: Array.from({ length: 64 }, () => new THREE.Vector4()) }, cutA: { value: new THREE.Vector4() }, cutB: { value: new THREE.Vector4() },
                 cutN: { value: 0 }, cutW: { value: Array(64).fill(0) }, fosA: { value: new THREE.Vector4() }, fosB: { value: new THREE.Vector2() } };
    for (const mt of [this.groundMat, this.midMat]) mt.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.cut); useLod(sh);
      sh.vertexShader = 'varying vec2 vCutXZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCutXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = `${NOISE} uniform float lodN, lodM; varying vec2 vCutXZ; uniform vec4 cutSeg[64]; uniform vec4 cutA; uniform vec4 cutB; uniform int cutN; uniform float cutW[64]; uniform vec4 fosA; uniform vec2 fosB;\n` +
        sh.fragmentShader.replace('void main() {', `void main() {
  { vec2 q = vCutXZ - fosA.xy; q = vec2(dot(q, fosA.zw), dot(q, vec2(fosA.w, -fosA.z))); if (q.x > 0.0 && q.y > 0.0 && q.x < fosB.x && q.y < fosB.y) discard; }   // pátio rebaixado do Colinas
  if (cutN > 0 && dot(vCutXZ - cutA.xy, cutA.zw) > 0.0 && dot(vCutXZ - cutB.xy, cutB.zw) > 0.0)   // só entre os planos das pontas
  for (int k = 0; k < 64; k++) { if (k >= cutN) break;
    vec2 a = cutSeg[k].xy, b = cutSeg[k].zw, d = b - a; float t = clamp(dot(vCutXZ - a, d) / max(dot(d, d), 1e-6), 0.0, 1.0);
    if (length(vCutXZ - a - d * t) < cutW[k]) discard; }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
  { // grama e terra pintadas: verde mais vivo, manchas de borda macia e tufos perto da câmera
    vec3 g = diffuseColor.rgb; float gr = smoothstep(0.0, 0.05, g.g - max(g.r, g.b));
    g = mix(g * vec3(1.04, 1.0, 0.95), g * vec3(0.92, 1.16, 0.8), gr);
    if (vFogDepth < lodM) { float n = vnoise(vCutXZ * 0.09) * 0.6 + (vFogDepth < lodN ? vnoise(vCutXZ * 0.37) : 0.5) * 0.4; g *= mix(0.93 + 0.14 * smoothstep(0.44, 0.52, n), 1.0, smoothstep(lodN, lodM, vFogDepth)); }
    if (vFogDepth < 110.0) { float nr = 1.0 - smoothstep(25.0, 110.0, vFogDepth); vec2 tc = vCutXZ / 1.3, ti = floor(tc), tf = fract(tc) - 0.5 - (vec2(h21(ti), h21(ti + 5.0)) - 0.5) * 0.5;
    if (h21(ti + 11.0) > 0.45) g *= 1.0 + nr * 0.17 * gr * (1.0 - smoothstep(0.10, 0.16, abs(tf.x) + abs(tf.y + tf.x * tf.x * 3.0) * 0.8)); }
    diffuseColor.rgb = g; }`);
      if (mt === this.midMat) sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', NEBLINA);
    };
    this.bMat = share('bMat', buildingMaterial());
    this.rMat = share('rMat', roadMaterial());
    this.rMat.shadowSide = THREE.BackSide;
    this.cMat = share('cMat', roadMaterial('0.006'));                    // ciclovia: por cima do asfalto e da pintura das ruas
    // sombra das pontes sem gradil/defensa (23) e sem talude (24): peça fina ou colada no chão fazia escadinha na encosta
    this.bDepth = share('bDepth', new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
    this.bDepth.onBeforeCompile = sh => {
      sh.vertexShader = 'attribute float kind;\nvarying float vK;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vK = kind;');
      sh.fragmentShader = 'varying float vK;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n int kk = int(vK + 0.5); if (kk >= 50 && kk < 100) kk -= 50; if (kk == 23 || kk == 24) discard;');
    };                            // sombra como antes da dupla face (sem acne)
    this.addMidTerrain();
    this.addFarTerrain();
    this.addBarriers();
  }

  // ---------------------------------------------------------------- consultas
  height(x, z) {
    const m = this.meta;
    const fx = Math.min(Math.max((x - m.gx0) / m.cell, 0), m.nx - 1.001);
    const fz = Math.min(Math.max((z - m.gz0) / m.cell, 0), m.nz - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, h = this.h, n = m.nx;
    const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    return m.hmin + ((a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v) * m.hscale;
  }

  cutDepth(x, z) {                                              // quanto a vala aberta (water.js) desce o chão neste ponto
    let best = Infinity, y = 0;
    for (const [ax, az, bx, bz, ya, yb, hb, e] of this.cutProf || []) {
      const dx = bx - ax, dz = bz - az, t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
      if (t < 0 || t > 1) continue;
      const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
      if (d < best && d < e) { best = d; const bed = ya + (yb - ya) * t + 0.1, h = this.height(x, z); y = h - (d <= hb ? bed : bed + (h - bed) * (d - hb) / (e - hb)); }
    }
    return Math.max(y, 0);
  }

  inside(x, z) {
    const m = this.meta;
    const i = Math.round((x - m.gx0) / m.cell), j = Math.round((z - m.gz0) / m.cell);
    return i >= 0 && j >= 0 && i < m.nx && j < m.nz && this.mask[j * m.nx + i] === 1;
  }

  // chão sob (x,z): o terreno desenhado, a pista ou o piso por cima dele, ou o tabuleiro de ponte se estiver em cima dele
  ground(x, z, yNow = Infinity) {
    let g = this.height(x, z) + 0.02 - this.cutDepth(x, z);
    // pista primeiro: dentro do leito de uma rua o chão é a própria rua (o terreno pode estar acima ou abaixo)
    const cell = `${Math.floor(x / SURF_CELL)}_${Math.floor(z / SURF_CELL)}`, seen = new Set();
    let piso = -Infinity, road = -Infinity, best = Infinity, deck = -Infinity, bestDeck = Infinity;
    for (const ox of [-SURF_CELL, 0, SURF_CELL]) for (const oz of [-SURF_CELL, 0, SURF_CELL]) {
      const cc = this.loaded.get(this.key(x + ox, z + oz));
      if (!cc || seen.has(cc)) continue; seen.add(cc);
      for (const t of cc.surf.get('p' + cell) || []) {          // piso desenhado de estacionamento e calçada de shopping: o que se vê é o chão (folga de 6%: fresta entre peças não derruba a roda)
        const d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]), a = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d, b = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d, c = 1 - a - b;
        if (a > -0.06 && b > -0.06 && c > -0.06) { const y = a * t[1] + b * t[4] + c * t[7]; if (y > piso && yNow > y - 2.5) piso = y; }
      }
      for (const [ax, ay, az, bx, by, bz, hw, br] of cc.surf.get(cell) || []) {
        const dx = bx - ax, dz = bz - az;
        const t0 = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), t = Math.max(0, Math.min(1, t0));
        const px = ax + dx * t - x, pz = az + dz * t - z, d2 = px * px + pz * pz;
        if (d2 < hw * hw && br) {                               // ponte: o tabuleiro mais alto alcançável
          const y = ay + (by - ay) * t + 0.05;
          // eixo mais próximo no nível do carro (o mais alto dava degrau: ponta do trecho seguinte na descida)
          const sc = d2 + (t0 < 0 || t0 > 1 ? hw * hw : 0) + (yNow - y > 3 ? 1e6 : 0);
          if (sc < bestDeck && yNow > y - 2.5) { bestDeck = sc; deck = y; }
        } else if (d2 < hw * hw) {
          const y = ay + (by - ay) * t + 0.02;
          // eixo mais próximo vence (não a pista mais alta): a ponta do segmento vizinho numa ladeira dava serrilhado
          const score = d2 + (t0 < 0 || t0 > 1 ? hw * hw : 0);
          if (score < best && yNow > y - 2.5) { best = score; road = y; }
        }
      }
    }
    if (road > -Infinity) g = road; else if (piso > -Infinity) g = piso;
    if (deck > g) g = deck;
    for (const d of this.decks) if (d.dentro(x, z)) for (const s of d.ys(x, z)) if (s > g && yNow > s - 1.3) g = s;   // o andar mais alto alcançável
    return g;
  }

  key(x, z) { const m = this.meta; return `${Math.floor((x - m.gx0) / m.ch)}_${Math.floor((z - m.gz0) / m.ch)}`; }

  // empurra um círculo para fora das paredes; devolve true se colidiu. y: só bate em mureta de viaduto no mesmo nível
  collide(p, r, y) {
    let hit = false;
    const m = this.meta;
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const x = p.x + ox * GRID, z = p.z + oz * GRID;
      const c = this.loaded.get(this.key(x, z)), gk = `${Math.floor(x / GRID)}_${Math.floor(z / GRID)}`;
      for (const [e, st] of [[c && c.grid.get(gk), 4], [this.staticGrid.get(gk), 4], [y !== undefined && c && c.hgrid.get(gk), 6], [y !== undefined && this.deckGrid.get(gk), 6]]) {
      if (!e) continue;
      for (let k = 0; k < e.length; k += st) {
        const ax = e[k], az = e[k + 1], bx = e[k + 2], bz = e[k + 3];
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / L2));
        if (st === 6) { const yy = e[k + 4] + (e[k + 5] - e[k + 4]) * t; if (y < yy - 1.5 || y > yy + 1.5) continue; }
        let qx = p.x - (ax + dx * t), qz = p.z - (az + dz * t);
        const d2 = qx * qx + qz * qz;
        if (d2 < r * r) {
          const d = Math.sqrt(d2) || 1e-3;
          if (d2 === 0) { qx = -dz; qz = dx; }
          p.x += qx / d * (r - d); p.z += qz / d * (r - d);
          hit = true;
        }
      }
      }
    }
    return hit;
  }

  streetAt(x, z) {
    const c = this.loaded.get(this.key(x, z));
    let best = 18 * 18, name = null;
    if (c) for (const [, , , nid, xyz] of c.mini) {
      if (nid < 0) continue;
      for (let k = 0; k + 5 < xyz.length; k += 3) {
        const ax = xyz[k], az = xyz[k + 2], dx = xyz[k + 3] - ax, dz = xyz[k + 5] - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const qx = x - ax - dx * t, qz = z - az - dz * t, d2 = qx * qx + qz * qz;
        if (d2 < best) { best = d2; name = this.meta.names[nid]; }
      }
    }
    return name;
  }

  // ---------------------------------------------------------------- streaming
  update(px, pz) {
    const m = this.meta, ch = m.ch;
    const ci = Math.floor((px - m.gx0) / ch), cj = Math.floor((pz - m.gz0) / ch), R = Math.ceil(LOAD_R / ch), near = LOD.lodN.value, mid = LOD.lodM.value, SIGN_R = mid - 50, DET_R = mid + 200, MARK_R = mid + 600, TREE_R = mid + 800;
    const want = [];
    for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) {
      if (i < 0 || j < 0 || i * ch >= this.W || j * ch >= this.D) continue;
      const cx = m.gx0 + (i + 0.5) * ch, cz = m.gz0 + (j + 0.5) * ch, d = Math.hypot(cx - px, cz - pz);
      const k = `${i}_${j}`;
      if (d < LOAD_R && !this.loaded.has(k) && !this.pending.has(k)) want.push([d, k, i, j]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, k, i, j] of want.slice(0, Math.max(0, 3 - this.pending.size))) this.loadChunk(k, i, j);
    for (const [k, c] of this.loaded) {
      const [i, j] = k.split('_').map(Number);
      const dist = Math.hypot(m.gx0 + (i + 0.5) * ch - px, m.gz0 + (j + 0.5) * ch - pz);
      for (const o of c.group.children) if (o.userData.trees) { o.visible = dist < TREE_R; for (const q of o.children) if ('lod' in q.userData) q.geometry = TREE_TYPES[q.userData.lod][dist < near + HALF / 2 ? 'hi' : dist < mid + HALF / 2 ? 'lo' : 'far']; }
      if (c.sg && !c.signs && dist < SIGN_R) { c.signs = buildSigns(c.sg, m.sty, (x, z) => this.height(x, z)); c.group.add(c.signs); }
      if (c.signs && (dist > SIGN_R + SIGN_DROP || dist > DROP_R)) { c.group.remove(c.signs); c.signs.userData.free(); c.signs = null; }
      if (!c.marks && dist < MARK_R) this.addLayer(c, k, 'marks');
      if (!c.details && c.bl && dist < DET_R) this.addLayer(c, k, 'details');
      if (c.details) c.details.visible = dist < DET_R + 200;
      if (c.marks) c.marks.visible = dist < MARK_R + 300;
      if (dist > DROP_R) {
        this.scene.remove(c.group);
        c.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry && o.geometry.userData.own !== false) o.geometry.dispose(); });
        this.loaded.delete(k); this.worker.postMessage({ op: 'drop', k });
      }
    }
  }

  ask(op, k, i, j) { return new Promise((ok, no) => { const id = this.jobId++; this.jobs.set(id, [ok, no]); this.worker.postMessage({ id, op, k, i, j }); }); }

  async loadChunk(k, i, j) {
    this.pending.add(k);
    try {
      const c = await this.ask('chunk', k, i, j);
      c.group = unpack(c.group);
      this.scene.add(c.group); this.loaded.set(k, c); this.pending.delete(k);
    } catch (e) { console.error(e); }                                    // fica em pending: não tenta de novo a cada quadro
  }

  async addLayer(c, k, f) {                                             // pintura ('marks') e miudezas ('details'), pedidas ao chegar perto
    c[f] = { visible: false };
    try { const { group } = await this.ask(f, k); const g = unpack(group); if (this.loaded.get(k) === c) { c[f] = g; c.group.add(g); } } catch (e) { console.error(e); }
  }

  // ---------------------------------------------------------------- montagem (roda no worker)
  marks({ r, g, med, ci }) { return buildMarkings(r, g, med, ci); }
  details({ b }) { return buildDetails(b); }

  async build(k, i, j) {
    let data = { b: [], r: [] };
    try {
      if (this.hasContent.has(k)) data = await (await fetch(new URL(`../data/chunks/${k}.json`, import.meta.url))).json();
    } catch (e) { console.warn(k, e); }
    desviaCiclo(data.ci);
    const group = new THREE.Group();
    group.add(this.terrainMesh(i, j));
    const grid = new Map(), hgrid = new Map(), bridges = [], surf = new Map();
    if (data.b.length) {
      const mesh = new THREE.Mesh(buildBuildings(recorta(data.b), grid, addEdge), this.bMat);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    let lost = null;
    if (data.r.length) {
      const mesh = new THREE.Mesh(buildRoads(data.r, bridges, surf, (x, z) => this.height(x, z), (x, z) => { const m = this.meta, fx = (x - m.gx0) / m.ch, fz = (z - m.gz0) / m.ch; return Math.min(Math.abs(fx - Math.round(fx)), Math.abs(fz - Math.round(fz))) * m.ch < 0.5; }, data.g, data.il), this.rMat);
      mesh.receiveShadow = true; lost = mesh.geometry.userData.lost; lost.ciclo = sobreCiclo(data.ci, 0.2);
      group.add(mesh);
      const br = data.r.filter(r => r[2] & 773 || r[6]);                      // 1 ponte, 4 erguida, 256/512 defensa (vias.json)
      const wl = [];
      if (br.length || data.bp || data.bm || data.ln) { const bm = new THREE.Mesh(buildBridges(br, data.bp || [], data.bm || [], (x, z) => this.height(x, z), wl, data.g ? data.r.concat(data.g) : data.r, lost, data.bc, data.ln), this.rMat); bm.castShadow = bm.receiveShadow = true; bm.customDepthMaterial = this.bDepth; group.add(bm); }
      for (let k = 0; k < wl.length; k += 6) addEdge(hgrid, ...wl.slice(k, k + 6));
      for (const f of wl.floor || []) addSurf(surf, f);
      for (const f of data.il || []) f[2] && addSurf(surf, f[2]);
      for (const f of data.bm || []) for (let i = 0; i + 11 < f.length; i += 6) {   // laje do meio entre pistas gêmeas: chão (não cair no vão)
        const m0 = [(f[i] + f[i + 3]) / 2, (f[i + 1] + f[i + 4]) / 2, (f[i + 2] + f[i + 5]) / 2], m1 = [(f[i + 6] + f[i + 9]) / 2, (f[i + 7] + f[i + 10]) / 2, (f[i + 8] + f[i + 11]) / 2];
        addSurf(surf, [...m0, ...m1, Math.hypot(f[i + 3] - f[i], f[i + 5] - f[i + 2]) / 2 + 0.3, 1]);
      }
    }
    const st = buildStreetscape(data.r, (x, z) => this.height(x, z) + 0.45, data.bm || [], data.g || [], lost, data.ci);
    if (data.swv) { const sw = new THREE.Mesh(buildSidewalks(data.swi.flatMap(i => [data.swv[i * 3], data.swv[i * 3 + 1], data.swv[i * 3 + 2]]), data.swe || [], data.swv, data.swb || []), this.rMat); sw.receiveShadow = true; group.add(sw); }
    if (data.lv) { const v = data.lv, lt = new THREE.Mesh(buildSidewalks(data.li.flatMap(i => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]), data.le, v, data.lb, 29), this.rMat); lt.receiveShadow = true; group.add(lt); }   // piso dos comércios e postos
    if (data.mv) { const v = data.mv, me = new THREE.Mesh(buildSidewalks(data.mi.flatMap(i => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]), data.me, v, data.mb), this.rMat); me.receiveShadow = true; group.add(me); }   // calçada junto às cercas dos shoppings
    for (const [v, ix] of [[data.pv, data.pi], [data.mv, data.mi], [data.swv, data.swi], [data.lv, data.li]]) for (let i = 0; ix && i < ix.length; i += 3) addPiso(surf, [0, 1, 2].flatMap(k => v.slice(ix[i + k] * 3, ix[i + k] * 3 + 3)));
    for (let i = 0, v = data.vg || []; i < v.length; i += 12) { addPiso(surf, v.slice(i, i + 9)); addPiso(surf, [...v.slice(i, i + 3), ...v.slice(i + 6, i + 12)]); }   // vagas
    if (data.pi || data.vg) { const pk = new THREE.Mesh(buildParking(data), this.rMat); pk.receiveShadow = true; group.add(pk); }   // estacionamentos
    if (data.ci) { pousaCiclo(data.ci, group); const cy = new THREE.Mesh(buildCycleways(data.ci), this.cMat); cy.receiveShadow = true; group.add(cy); }
    group.add(st);
    if (data.pt || data.pw) group.add(buildPower(data.pt || [], data.pw || []));
    const t = data.t || [];
    if (t.length) group.add(buildTrees(t));
    return { group, grid, hgrid, surf, mini: data.r.concat(eixoCiclo(data.ci)), bl: data.b.length > 0, sg: data.sg?.length ? data.sg : null, signs: null, keep: { ci: data.ci, r: data.r, g: data.g || [], med: medians(data), b: data.b } };
  }

  terrainMesh(i, j) {
    const m = this.meta, n = m.ch / m.cell + 1, x0 = m.gx0 + i * m.ch, z0 = m.gz0 + j * m.ch;
    const g = this.heightGrid(x0, z0, m.cell, n, n, 0);
    const mesh = new THREE.Mesh(g, this.groundMat);
    mesh.receiveShadow = true;
    return mesh;
  }

  heightGrid(x0, z0, step, nx, nz, dy, low = false) {   // low: vértice = menor altura num raio de step (malha grossa nunca fura a fina)
    const pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * step, z = z0 + j * step, k = j * nx + i, e = 5;
      let h = this.height(x, z);
      if (low) for (let a = -step; a <= step; a += step / 4) for (let b = -step; b <= step; b += step / 4) h = Math.min(h, this.height(x + a, z + b));
      pos.set([x, h + dy, z], k * 3);
      const n = new THREE.Vector3(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize();
      nor.set([n.x, n.y, n.z], k * 3);
      uv.set([(x - this.meta.gx0) / this.W, (z - this.meta.gz0) / this.D], k * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(gridIndex(nx, nz));
    return g;
  }

  addMidTerrain() {
    const m = this.meta, s = 40;
    const nx = Math.floor(this.W / s) + 1, nz = Math.floor(this.D / s) + 1;
    this.scene.add(new THREE.Mesh(this.heightGrid(m.gx0, m.gz0, s, nx, nz, -1.5, true), this.midMat));
  }

  addFarTerrain() {
    const f = this.meta.far, n = f.n, m = this.meta;
    const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3);
    const lo = new THREE.Color(0x4f5f3a), hi = new THREE.Color(0x6d6a50);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -f.r + i * f.c, z = -f.r + j * f.c, k = j * n + i;
      let y = f.hmin + this.far[k] * f.hscale;
      if (x > m.gx0 && x < m.gx0 + this.W && z > m.gz0 && z < m.gz0 + this.D) y -= 80;
      pos.set([x, y, z], k * 3);
      const c = lo.clone().lerp(hi, Math.min(Math.max((y - 550) / 900, 0), 1));
      col.set([c.r, c.g, c.b], k * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(gridIndex(n, n));
    g.computeVertexNormals();
    const mat = toon({ classe: 'chao', vertexColors: true });
    mat.onBeforeCompile = (s) => {   // neblina própria, bem mais longa: serras visíveis no horizonte
      s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', NEBLINA);
    };
    this.scene.add(new THREE.Mesh(g, mat));
  }

  addBarriers() {
    // Barreiras de concreto (New Jersey) + placa nas saídas da cidade.
    const geo = new THREE.BoxGeometry(2, 0.9, 0.6); geo.translate(0, 0.45, 0);
    const mat = toon({ color: 0xd8d4cc });
    const stripe = toon({ color: 0xff7a00 });
    const sgeo = new THREE.BoxGeometry(2.02, 0.18, 0.62); sgeo.translate(0, 0.6, 0);
    for (const [x, y, z, ang, w] of this.meta.barriers) {
      const g = new THREE.Group();
      const n = Math.ceil((w + 4) / 2);
      for (let k = 0; k < n; k++) {
        const b = new THREE.Mesh(geo, mat), s = new THREE.Mesh(sgeo, stripe);
        b.position.x = s.position.x = (k - (n - 1) / 2) * 2.05;
        b.castShadow = true;
        g.add(b, s);
      }
      const sign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 0.08), toon({ map: signTexture() }));
      sign.position.set(0, 2.2, -0.2);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6), mat);
      pole.position.set(0, 0.9, -0.2);
      g.add(sign, pole);
      g.position.set(x, y + 0.2, z);
      g.rotation.y = ang;
      this.scene.add(g);
    }
  }
}

let _sign;
function signTexture() {
  if (_sign) return _sign;
  const c = document.createElement('canvas'); c.width = 256; c.height = 118;
  const x = c.getContext('2d');
  x.fillStyle = '#f2c200'; x.fillRect(0, 0, 256, 118);
  x.strokeStyle = '#111'; x.lineWidth = 8; x.strokeRect(4, 4, 248, 110);
  x.fillStyle = '#111'; x.font = 'bold 30px sans-serif'; x.textAlign = 'center';
  x.fillText('LIMITE DO', 128, 50); x.fillText('MAPA', 128, 90);
  _sign = new THREE.CanvasTexture(c); _sign.colorSpace = THREE.SRGBColorSpace;
  return _sign;
}

// árvores: tronco + copa instanciados; copa achatada/variada por hash
// árvores reais (mapa de copa 1 m): [x, y, z, altura, raio da copa (negativo: copa erguida sobre a pista)]; o formato sai do tamanho da copa
const TRUNK = new THREE.CylinderGeometry(0.12, 0.22, 1, 8, 1, true).translate(0, 0.5, 0);
const sph = (det) => new THREE.IcosahedronGeometry(1, det).toNonIndexed().attributes.position.array;
function lumps(parts, det) {        // junta bolas (cx, cy, cz, rx, ry, rz) numa copa de raio ~1, base em y=0, topo em y=1; normal lisa de elipsoide
  const P = [], N = [], C = [], S = sph(det);
  for (const [cx, cy, cz, rx, ry, rz] of parts) for (let i = 0; i < S.length; i += 3) {
    const x = S[i], y = S[i + 1], z = S[i + 2], l = Math.hypot(x / rx, y / ry * 0.6, z / rz) || 1, Y = cy + y * ry;
    P.push(cx + x * rx, Y, cz + z * rz); N.push(x / rx / l, y / ry * 0.6 / l, z / rz / l);
    const t = Math.min(1, Math.max(0, Y)), k = 0.66 + 0.46 * t; C.push(k * (0.94 + 0.12 * t), k, k * (1 - 0.2 * t));   // topo mais claro e amarelado
  }
  const g = new THREE.BufferGeometry();
  for (const [n, a] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
  g.userData.own = false;
  return g;
}
const TREE_TYPES = [
  // 0 pequena (copa < 5 m): bola com tufos, tronco aparente
  { lumps: [[0, 0.5, 0, 0.88, 0.48, 0.88], [0.45, 0.38, 0.3, 0.5, 0.3, 0.5], [-0.42, 0.45, -0.32, 0.52, 0.32, 0.52]], from: 0.42, trunkW: 0.8, minTr: 2.2 },
  // 1 média (5–10 m): oval em nuvem (oiti, ipê)
  { lumps: [[0, 0.42, 0, 0.8, 0.42, 0.8], [0.15, 0.78, -0.1, 0.55, 0.24, 0.55], [0.52, 0.42, 0.28, 0.46, 0.27, 0.46], [-0.5, 0.5, 0.25, 0.48, 0.28, 0.48], [-0.1, 0.4, -0.55, 0.45, 0.28, 0.45]], from: 0.35, trunkW: 1.1, minTr: 3 },
  // 2 guarda-chuva (> 10 m, baixa): copa larga e achatada em vários tufos (sibipiruna, flamboyant)
  { lumps: [[0, 0.55, 0, 0.62, 0.45, 0.62], [0.5, 0.42, 0.1, 0.5, 0.36, 0.5], [-0.45, 0.45, 0.25, 0.52, 0.38, 0.5],
            [0.05, 0.4, -0.5, 0.5, 0.36, 0.48], [-0.2, 0.38, 0.55, 0.42, 0.34, 0.42], [0.3, 0.72, -0.25, 0.36, 0.24, 0.36], [-0.3, 0.74, -0.1, 0.34, 0.22, 0.34]], from: 0.5, trunkW: 1.5, minTr: 4 },
  // 3 colunar (alta e estreita): eucalipto / pinheiro, tufos empilhados
  { lumps: [[0, 0.25, 0, 1, 0.26, 1], [0.1, 0.5, 0.05, 0.84, 0.24, 0.84], [-0.05, 0.7, 0, 0.64, 0.2, 0.64], [0, 0.88, 0, 0.42, 0.13, 0.42]], from: 0.38, trunkW: 1.2, minTr: 3 },
].map(T => ({ ...T, hi: lumps(T.lumps, 2), lo: lumps(T.lumps.slice(0, 5), 1), far: lumps(T.lumps.slice(0, 3), 0) }));
const treeType = (h, r) => h > 2.6 * r && h > 12 ? 3 : r < 2.5 ? 0 : r < 5 ? 1 : 2;
const trunkMat = share('trunkMat', toon({ color: 0x94704f }));
const crownMat = share('crownMat', toon({ classe: 'copa', vertexColors: true }));
share('trunk', TRUNK); TREE_TYPES.forEach((t, k) => share('tree' + k, t.lo));
const GREENS = [0x5fb03a, 0x74bd3f, 0x4fa03c, 0x8cc84a, 0x67b548, 0x9ccc4e, 0x3f9440].map(c => new THREE.Color(c));

function buildTrees(t) {
  const n = t.length / 5, g = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const by = TREE_TYPES.map(() => []);
  for (let i = 0; i < n; i++) by[treeType(t[i * 5 + 3], Math.abs(t[i * 5 + 4]))].push(i);
  const trunks = new THREE.InstancedMesh(TRUNK, trunkMat, n);
  let ti = 0;
  by.forEach((ids, k) => {
    if (!ids.length) return;
    const T = TREE_TYPES[k], crowns = new THREE.InstancedMesh(T.lo, crownMat, ids.length);
    ids.forEach((i, j) => {
      const x = t[i * 5], y = t[i * 5 + 1], z = t[i * 5 + 2], r = Math.abs(t[i * 5 + 4]);
      const rn = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      // tronco mínimo por modelo (copa não fecha a rua); a árvore cresce junto para a copa não achatar
      const tr = Math.max(t[i * 5 + 3] * (T.from + 0.08 * (rn - 0.5)), T.minTr + 0.6 * rn, t[i * 5 + 4] < 0 ? 4.7 : 0), h = Math.max(t[i * 5 + 3], tr + Math.max(1.5, 0.5 * r)), th = T.trunkW * (0.7 + r / 8);
      trunks.setMatrixAt(ti++, m4.compose(p.set(x, y - 0.3, z), q.identity(), s.set(th, tr + 0.6, th)));
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rn * 6.28);
      crowns.setMatrixAt(j, m4.compose(p.set(x, y + tr - 0.4, z), q, s.set(r, h - tr + 0.4, r * (0.88 + 0.24 * rn))));
      crowns.setColorAt(j, GREENS[(rn * GREENS.length) | 0]);
    });
    crowns.castShadow = true; crowns.receiveShadow = true; crowns.userData.lod = k;
    g.add(crowns);
  });
  trunks.castShadow = true;
  g.add(trunks);
  g.userData.trees = true;
  return g;
}

const palmMat = toon({ classe: 'copa', color: 0x4f7a2e, side: THREE.DoubleSide });
const palmTrunkMat = toon({ color: 0x8a7d6a });
export function buildPalms(t) {
  const n = t.length / 4, g = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const trunks = new THREE.InstancedMesh(PALM_TRUNK, palmTrunkMat, n), crowns = new THREE.InstancedMesh(PALM_CROWN, palmMat, n);
  for (let i = 0; i < n; i++) {
    const x = t[i * 4], y = t[i * 4 + 1], z = t[i * 4 + 2], h = t[i * 4 + 3] + 3;
    trunks.setMatrixAt(i, m4.compose(p.set(x, y - 0.3, z), q.identity(), s.set(1, h, 1)));
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, x * 7.1 + z);
    const k = 0.8 + 0.4 * ((x * 13.7 + z * 3.1) % 1 + 1) % 1;
    crowns.setMatrixAt(i, m4.compose(p.set(x, y + h - 0.4, z), q, s.set(k, k, k)));
  }
  trunks.castShadow = crowns.castShadow = true;
  g.add(trunks, crowns);
  g.userData.trees = true;
  return g;
}

function gridIndex(nx, nz) {
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let p = 0;
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    idx.set([a, c, b, b, c, d], p); p += 6;
  }
  return new THREE.BufferAttribute(idx, 1);
}

// ---------------------------------------------------------------- geometria
function medians(d) {                 // segmentos xz de defensa/mureta/canteiro (ln) e do meio das lajes entre pistas (bm)
  const o = [];
  for (const l of d.ln || []) for (let i = 2; i + 5 < l.length; i += 3) o.push([l[i], l[i + 2], l[i + 3], l[i + 5]]);
  for (const f of d.bm || []) for (let i = 0; i + 11 < f.length; i += 6) o.push([(f[i] + f[i + 3]) / 2, (f[i + 2] + f[i + 5]) / 2, (f[i + 6] + f[i + 9]) / 2, (f[i + 8] + f[i + 11]) / 2]);
  return o;
}

function addEdge(grid, ax, az, bx, bz, ...ys) {
  // registra a parede em todas as células de GRID m que ela cruza (amostragem a cada 5 m)
  const L = Math.hypot(bx - ax, bz - az), steps = Math.ceil(L / 5), seen = new Set();
  for (let s = 0; s <= steps; s++) {
    const t = s / steps, k = `${Math.floor((ax + (bx - ax) * t) / GRID)}_${Math.floor((az + (bz - az) * t) / GRID)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    let e = grid.get(k); if (!e) grid.set(k, e = []);
    e.push(ax, az, bx, bz, ...ys);
  }
}

const RAIL = 16;                      // índice de 'rail' em RCLS (build.py)
const SURF_CELL = 16;                 // grade (m) dos trechos de pista usados como chão
function addPiso(surf, t) {
  if (Math.abs((t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8])) < 1e-4) return;
  for (let i = Math.floor(Math.min(t[0], t[3], t[6]) / SURF_CELL); i <= Math.floor(Math.max(t[0], t[3], t[6]) / SURF_CELL); i++)
    for (let j = Math.floor(Math.min(t[2], t[5], t[8]) / SURF_CELL); j <= Math.floor(Math.max(t[2], t[5], t[8]) / SURF_CELL); j++) { const k = `p${i}_${j}`; if (!surf.has(k)) surf.set(k, []); surf.get(k).push(t); }
}

function addSurf(surf, seg) {
  const [ax, , az, bx, , bz, hw] = seg;
  for (let i = Math.floor((Math.min(ax, bx) - hw) / SURF_CELL); i <= Math.floor((Math.max(ax, bx) + hw) / SURF_CELL); i++)
    for (let j = Math.floor((Math.min(az, bz) - hw) / SURF_CELL); j <= Math.floor((Math.max(az, bz) + hw) / SURF_CELL); j++) {
      const k = `${i}_${j}`; if (!surf.has(k)) surf.set(k, []); surf.get(k).push(seg);
    }
}

function buildRoads(list, bridges, surf, hgt = null, cut = () => false, ghosts = [], isl = []) {   // cut(x,z): ponto na divisa de chunk (pista continua no vizinho)
  const P = [], N = [], F = [], K = [], W = [];
  let RI = -1;                                                      // registro sendo desenhado
  const tri = (a, b, c, k, fac = [0, 0]) => { k === 24 && RI >= 0 ? grass(a, b, c) : tri0(a, b, c, k, fac); };
  const tri0 = (a, b, c, k, fac = [0, 0]) => {                      // triângulo com normal para cima/fora calculada
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1, sn = Math.abs(n[1]) < 0.05 * l ? -0.45 * n[0] + 0.35 * n[2] : n[1];   // face em pé: frente para o sol (SUN_DIR), senão ela faz sombra em si mesma (chuvisco)
    if (sn < 0) { n = n.map(q => -q); [b, c] = [c, b]; }
    for (const p of [a, b, c]) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); F.push(...(k === 24 || k === 28 ? [p[0], p[2]] : fac)); K.push(k); W.push(1); }
  };
  // bico (Street View: zebrado no asfalto): duas pistas no chão que saem do mesmo ponto na mesma cota. Piso de asfalto entre as
  // bordas internas das duas, da separação até 6 m de folga entre elas, cada borda na cota da própria pista; nariz com meio-fio
  // até o chão; sem talude interno nesse trecho (os dois taludes se cruzavam e dobravam sobre a ilha)
  const NOTAL = new Map();
  // faixas das pistas no chão (grade de 4 m): talude cujo centro cai sobre outra pista sai (grama por cima do asfalto no entroncamento)
  const SG = new Map(), sgk = (x, z) => (Math.floor(x / 4) + 16384) * 32768 + Math.floor(z / 4) + 16384;
  [...list, ...ghosts].forEach((r, ri) => { if (r[2] & 1 || r[0] === RAIL || r[0] > 8 && r[0] !== 15) return; const q = r[4];
    for (let j = 0; j + 5 < q.length; j += 3) { const s = [q[j], q[j + 1], q[j + 2], q[j + 3], q[j + 4], q[j + 5], r[1] / 2, ri, j === 0, j + 8 >= q.length];
      for (let x = Math.min(q[j], q[j + 3]) - 8; x <= Math.max(q[j], q[j + 3]) + 8; x += 4) for (let z = Math.min(q[j + 2], q[j + 5]) - 8; z <= Math.max(q[j + 2], q[j + 5]) + 8; z += 4) {
        const k = sgk(x, z); (SG.get(k) || SG.set(k, []).get(k)).push(s); } } });
  const onOther = (c, me, m = 0.15, flat = false) => { for (const [ax, ay, az, bx, by, bz, h, ri, e0, e1] of SG.get(sgk(c[0], c[2])) || []) { if (ri === me) continue;
      const dx = bx - ax, dz = bz - az, t0 = ((c[0] - ax) * dx + (c[2] - az) * dz) / (dx * dx + dz * dz || 1), t = Math.max(0, Math.min(1, t0));
      if (flat && (e0 && t0 < 0 || e1 && t0 > 1)) continue;                        // ponta reta: a pista não existe além do fim do registro
      if (Math.hypot(ax + dx * t - c[0], az + dz * t - c[2]) < h - m && Math.abs(ay + (by - ay) * t - c[1]) < 1.5) return true; } return false; };
  // grama do barranco que chega em outra pista passa por baixo do asfalto dela (cortar abriria vão); junto da borda da própria
  // pista vira rampa de asfalto entre as duas cotas
  const grass = (a, b, c) => {
    const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), S = Math.min(24, Math.max(1, Math.ceil(Math.max(len(a, b), len(b, c), len(c, a)) / 0.8)));
    let any = false;
    const V = [], at = (i, j) => { const u = i / S, v = j / S, w = 1 - u - v, p = [0, 1, 2].map(d => a[d] * w + b[d] * u + c[d] * v); let top = null, own = false, deep = false;
      for (const [ax, ay, az, bx, by, bz, h, ri] of SG.get(sgk(p[0], p[2])) || []) { const dx = bx - ax, dz = bz - az, t0 = ((p[0] - ax) * dx + (p[2] - az) * dz) / (dx * dx + dz * dz || 1), t = Math.max(0, Math.min(1, t0)), d = Math.hypot(ax + dx * t - p[0], az + dz * t - p[2]), y = ay + (by - ay) * t;
        if (ri === RI && d < h - 0.4) deep = true; if (ri === RI && Math.abs(d - h) < 0.1 && Math.abs(t0 - 0.5) < 0.52) own = true; else if (d < (ri === RI ? h - 0.1 : h + 0.1) && Math.abs(y - p[1]) < 1.5 && (top === null || y < top)) top = y; }
      const s = (!own || deep) && top !== null && p[1] > top - 0.06; if (s) { p[1] = top - 0.06; any = true; } return [p, s ? 1 : own ? 2 : 0]; };
    for (let i = 0; i <= S; i++) { V.push([]); for (let j = 0; j <= S - i; j++) V[i].push(at(i, j)); }
    if (!any) return tri0(a, b, c, 24);
    const put = (p, q, r) => { const n = p[1] + '' + q[1] + r[1]; if (n === '111') return; tri0(p[0], q[0], r[0], n.includes('1') && n.includes('2') ? 25 : 24, n.includes('1') && n.includes('2') ? [0.5, 0] : undefined); };
    for (let i = 0; i < S; i++) for (let j = 0; j < S - i; j++) { put(V[i][j], V[i + 1][j], V[i][j + 1]); if (j < S - i - 1) put(V[i + 1][j], V[i + 1][j + 1], V[i][j + 1]); }
  };
  const MID = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const into = (p, q, r, me, flat = false) => onOther(cen(p, q, r), me, 0.15, flat) || onOther(MID(p, q), me, 1, flat) || onOther(MID(q, r), me, 1, flat) || onOther(MID(r, p), me, 1, flat);   // triângulo de grama entrando na pista vizinha
  const LOST = new Set();                                           // 'registro,lado,trecho' com talude descartado sobre outra pista: buildBridges fecha com piso ou mureta
  const NOSL = new Set();                                           // 'registro,lado,ponto' sem talude (removido): tampa da ponta também sai
  const GF = new Map(); let nGF = 0;                                                    // triângulos do piso do bico (zebrado): talude por cima sai
  const addGF = (p, q, r) => {                                       // grade de 4 m pelos limites do triângulo
    const t = { p, q, r, n: nGF++, lo: Math.min(p[1], q[1], r[1]) - 0.5, hi: Math.max(p[1], q[1], r[1]) + 0.8 };
    for (let x = Math.floor(Math.min(p[0], q[0], r[0]) / 4); x <= Math.floor(Math.max(p[0], q[0], r[0]) / 4); x++) for (let z = Math.floor(Math.min(p[2], q[2], r[2]) / 4); z <= Math.floor(Math.max(p[2], q[2], r[2]) / 4); z++) {
      const k = sgk(x * 4, z * 4), a = GF.get(k); if (a) a.push(t); else GF.set(k, [t]); } };
  const side = (c, a, b) => (c[0] - b[0]) * (a[2] - b[2]) - (a[0] - b[0]) * (c[2] - b[2]);
  const inGF = (c, max = Infinity, top = false) => {                 // ponto sobre algum piso? max: só os primeiros (ilhas); top: e não acima dele
    const a = GF.get(sgk(c[0], c[2])); if (!a) return false;
    for (const t of a) { if (t.n >= max || c[1] <= t.lo || top && c[1] >= t.hi) continue;
      const d1 = side(c, t.p, t.q), d2 = side(c, t.q, t.r), d3 = side(c, t.r, t.p);
      if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true; }
    return false; };
  for (const [k, t] of isl) for (let i = 0; i < t.length; i += 9) {   // ilha pequena entre pistas: piso no nível delas (remates.py); talude e bico por cima saem
    const v = [t.slice(i, i + 3), t.slice(i + 3, i + 6), t.slice(i + 6, i + 9)]; tri(...v, k); addGF(...v); }
  const nIsl = nGF, LOST_isl = c => nIsl > 0 && inGF(c, nIsl), onIsl = (p, q, r) => nIsl && (LOST_isl(MID(p, q)) || LOST_isl(MID(q, r)) || LOST_isl(MID(r, p)));
  const onGore = c => inGF(c);
  const cen = (p, q, r) => [(p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3, (p[2] + q[2] + r[2]) / 3];
  if (hgt) {
    const walk = (q, fromEnd) => {                                   // eixo percorrido a partir de uma ponta: pos(s), normal esquerda
      const n = q.length / 3, idx = Array.from({ length: n }, (_, k) => fromEnd ? n - 1 - k : k), S = [0];
      for (let k = 1; k < n; k++) { const a = idx[k - 1] * 3, b = idx[k] * 3; S.push(S[k - 1] + Math.hypot(q[b] - q[a], q[b + 2] - q[a + 2])); }
      const at = s => { let k = 1; while (k < n - 1 && S[k] < s) k++;
        const a = idx[k - 1] * 3, b = idx[k] * 3, t = Math.max(0, Math.min(1, (s - S[k - 1]) / (S[k] - S[k - 1] || 1)));
        let tx = q[b] - q[a], tz = q[b + 2] - q[a + 2]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        if (fromEnd) { tx = -tx; tz = -tz; }                          // normal esquerda no sentido do registro, como em L/R
        return [q[a] + (q[b] - q[a]) * t, q[a + 1] + (q[b + 1] - q[a + 1]) * t, q[a + 2] + (q[b + 2] - q[a + 2]) * t, tz, -tx]; };
      return { at, len: S[n - 1], idx, S };
    };
    const G = list.map((r, ri) => [r, ri]).filter(([r]) => r[6] && !(r[2] & 1) && r[0] !== RAIL && r[4].length > 5);
    for (let u = 0; u < G.length; u++) for (let v = u + 1; v < G.length; v++) for (const eu of [0, 1]) for (const ev of [0, 1]) {
      const [ru, iu] = G[u], [rv, iv] = G[v], qu = ru[4], qv = rv[4], pu = eu ? qu.length - 3 : 0, pv = ev ? qv.length - 3 : 0;
      if (Math.hypot(qu[pu] - qv[pv], qu[pu + 2] - qv[pv + 2]) > 1 || Math.abs(qu[pu + 1] - qv[pv + 1]) > 0.5) continue;
      const Wu = walk(qu, eu), Wv = walk(qv, ev), hu = ru[1] / 2, hv = rv[1] / 2, L = Math.min(Wu.len, Wv.len, 60);
      const c5u = Wu.at(Math.min(5, L)), c5v = Wv.at(Math.min(5, L));
      if ((c5u[0] - qu[pu]) * (c5v[0] - qu[pu]) + (c5u[2] - qu[pu + 2]) * (c5v[2] - qu[pu + 2]) <= 0) continue;   // saem para lados opostos: emenda da mesma pista, não bico
      const ku = (c5v[0] - c5u[0]) * c5u[3] + (c5v[2] - c5u[2]) * c5u[4] > 0 ? 1 : -1;   // lado de u voltado para v (+1 = esquerda)
      const kv = (c5u[0] - c5v[0]) * c5v[3] + (c5u[2] - c5v[2]) * c5v[4] > 0 ? 1 : -1;
      if (c5u[3] * c5v[3] + c5u[4] * c5v[4] < 0.8) continue;           // não seguem no mesmo sentido (continuação ou cruzamento)
      const edge = (c, h, k) => [c[0] + c[3] * h * k, c[1] - 0.02, c[2] + c[4] * h * k];
      let prev = null, sEnd = 0;
      for (let sv = 0; sv <= L; sv += 1) {
        const cu = Wu.at(sv), cv = Wv.at(sv), eu_ = edge(cu, hu, ku), ev_ = edge(cv, hv, kv);
        if (prev) { const gap = (ev_[0] - eu_[0]) * cu[3] * ku + (ev_[2] - eu_[2]) * cu[4] * ku, kg = gap > 1.5 ? 24 : gap > 0.2 ? 28 : 25;   // bico: zebrado na ponta, canteiro de grama onde abre (distância com sinal: pistas ainda sobrepostas dão negativo)
          for (const v of [[prev[0], prev[1], eu_], [prev[1], ev_, eu_]]) { const c = [0, 1, 2].map(d => (v[0][d] + v[1][d] + v[2][d]) / 3); if (!LOST_isl(c) && !(kg === 24 && onOther(c, -1))) tri(...v, kg); }   // grama do bico não passa por cima de uma terceira rua
          addGF(prev[0], prev[1], eu_); addGF(prev[1], ev_, eu_); }
        prev = [eu_, ev_]; sEnd = sv;
        if (Math.hypot(cu[0] - cv[0], cu[2] - cv[2]) - hu - hv > 6) break;
      }
      if (!prev) continue;
      { const [A, B] = prev, K = 4;                                    // nariz: meio-fio da linha de fecho até o chão
        for (let q = 0; q < K; q++) {
          const p0 = A.map((x, d) => x + (B[d] - x) * q / K), p1 = A.map((x, d) => x + (B[d] - x) * (q + 1) / K);
          { const D = 1.5 * (p0[1] - hgt(p0[0], p0[2])), w = Wu.at(sEnd), v = Wv.at(sEnd), a = Wu.at(Math.max(0, sEnd - 2)), b = Wv.at(Math.max(0, sEnd - 2)), dx = w[0] + v[0] - a[0] - b[0], dz = w[2] + v[2] - a[2] - b[2], l = Math.hypot(dx, dz);
            const c = [(p0[0] + p1[0]) / 2 + dx / l * 0.8, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2 + dz / l * 0.8];
            if (l > 0.1 && (onOther(c, -1) || LOST_isl(c))) continue;       // logo adiante já é outra pista ou ilha com piso: nada a fechar
            if (D > 0.6 && sEnd > 0 && l > 0.1) {                          // desnível: rampa de grama da linha de fecho até o chão, com os dois lados fechados
              const D2 = Math.min(14, 1.5 * (Math.max(A[1], B[1]) - Math.min(...[2, 5, 9].map(o => hgt((A[0] + B[0]) / 2 + dx / l * o, (A[2] + B[2]) / 2 + dz / l * o))))), foot = c => { const x = c[0] + dx / l * D2, z = c[2] + dz / l * D2; return [x, Math.min(c[1], hgt(x, z)) - 0.05, z]; }, f0 = foot(p0), f1 = foot(p1);
              tri(p0, p1, f1, 24); tri(p0, f1, f0, 24);
              if (q === 0) tri(p0, f0, [p0[0], hgt(p0[0], p0[2]) - 0.3, p0[2]], 24);
              if (q === K - 1) tri(p1, f1, [p1[0], hgt(p1[0], p1[2]) - 0.3, p1[2]], 24);
              continue;
            } }
          const g0 = [p0[0], Math.min(hgt(p0[0], p0[2]), p0[1]) - 0.3, p0[2]], g1 = [p1[0], Math.min(hgt(p1[0], p1[2]), p1[1]) - 0.3, p1[2]];
          tri(p0, p1, g1, 27); tri(p0, g1, g0, 27);
        } }
      for (const [W, ri, k, V, h, hV] of [[Wu, iu, ku, Wv, hu, hv], [Wv, iv, kv, Wu, hv, hu]]) {
        const m = NOTAL.get(ri) || NOTAL.set(ri, [new Set(), new Set()]).get(ri);
        W.idx.forEach((pi, t) => { const s = W.S[t], p = W.at(s), o = V.at(s);
          if (s <= sEnd + 1 && (((o[0] - p[0]) * p[3] + (o[2] - p[2]) * p[4]) * k + hV > h + 0.5 || list[ri][6][1 + pi * 4 + (k > 0 ? 0 : 2)] < 3)) m[k > 0 ? 0 : 1].add(pi); });   // enquanto a outra pista não sai de dentro desta, o talude ainda é desta
      }
    }
  }
  const ends = [];                                                  // pontas de pista no chão (aterro que continua noutra via não leva tampa)
  for (const [, , fl, , q] of list) if (!(fl & 1) && q.length > 5) ends.push([q[0], q[2]], [q[q.length - 3], q[q.length - 1]]);
  const abut = [];                                                  // cabeceira em aterro (2048): talude e cones de streetscape já fecham
  for (const [, , fl, , q] of list) if (fl & 2048 && q.length > 5) abut.push([q[0], q[2]], [q[q.length - 3], q[q.length - 1]]);
  // ponta que continua noutro registro: as duas usam a mesma normal de junta (na ponte não há chão para tapar a cunha entre elas)
  const EN = new Map(), enk = (x, z) => Math.round(x) + ',' + Math.round(z);
  for (const r of [...list, ...ghosts]) { const q = r[4], n = q.length; if (n < 6 || r[0] === RAIL) continue;
    for (const [k, k2] of [[0, 3], [n - 3, n - 6]]) { const key = enk(q[k], q[k + 2]); (EN.get(key) || EN.set(key, []).get(key)).push([r, q[k], q[k + 1], q[k + 2], q[k2], q[k2 + 2], q[k2 + 1]]); } }
  const cont = (q, k, k2) => {                                        // vizinho mais reto na ponta k (k2 = ponto anterior a ela)
    const x = q[k], z = q[k + 2], ux = x - q[k2], uz = z - q[k2 + 2], ul = Math.hypot(ux, uz) || 1; let best = null, bc = 0.5;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [r, ex, ey, ez, vx, vz] of EN.get((Math.round(x) + a) + ',' + (Math.round(z) + b)) || []) {
      if (Math.hypot(ex - x, ez - z) > 0.3 || Math.abs(ey - q[k + 1]) > 0.5) continue;
      const c = (ux * (vx - ex) + uz * (vz - ez)) / (ul * (Math.hypot(vx - ex, vz - ez) || 1)); if (c > bc) { bc = c; best = [vx, vz, r[1]]; } }
    return best; };
  // só duas ruas se encontram na ponta, em curva: disco de asfalto fecha o canto de fora
  if (hgt) for (const L of EN.values()) { if (L.length !== 2) continue;
    const [[r, x, y, z, ax, az], [s, , , , bx, bz]] = L; if (r[0] > 8 && r[0] !== 15 || s[0] > 8 && s[0] !== 15 || (r[2] | s[2]) & 1) continue;
    const c = ((ax - x) * (bx - x) + (az - z) * (bz - z)) / ((Math.hypot(ax - x, az - z) * Math.hypot(bx - x, bz - z)) || 1); if (c < -0.985 || c > 0.3) continue;
    const R = Math.min(r[1], s[1]) / 2, ga = (L[0][6] - y) / (Math.hypot(ax - x, az - z) || 1), gb = (L[1][6] - y) / (Math.hypot(bx - x, bz - z) || 1), ua = Math.atan2(az - z, ax - x), ub = Math.atan2(bz - z, bx - x),
      p = a => { const da = Math.cos(a - ua), db = Math.cos(a - ub); return [x + Math.cos(a) * R, y - 0.02 + R * (da > db ? da * ga : db * gb), z + Math.sin(a) * R]; };   // acompanha a ladeira das duas ruas
    for (let q = 0; q < 16; q++) tri([x, y - 0.02, z], p(q * Math.PI / 8), p((q + 1) * Math.PI / 8), 25); }
  for (const [cls, w, flags, , xyz, sm, tal] of list) {
    RI++;
    const isBridge = flags & 1, kcode = cls + (flags & 2 ? 50 : 0);
    const n = xyz.length / 3, hw = w / 2;
    let along = 0;
    const L = [], R = [], A = []; let he = hw;
    for (let i = 0; i < n; i++) {
      const pi = Math.max(i - 1, 0), ni = Math.min(i + 1, n - 1);
      he = hw;                                                       // ponta de fatia de emenda: largura média com a vizinha (borda sem degrau)
      let tx = xyz[ni * 3] - xyz[pi * 3], tz = xyz[ni * 3 + 2] - xyz[pi * 3 + 2];
      if (n > 1 && cls !== RAIL && (i === 0 || i === n - 1)) { const o = cont(xyz, i * 3, (i ? i - 1 : 1) * 3);
        if (o) { const ax = xyz[(i ? i - 1 : 1) * 3], az = xyz[(i ? i - 1 : 1) * 3 + 2], sg = i ? 1 : -1; tx = (o[0] - ax) * sg; tz = (o[1] - az) * sg; if (Math.abs(o[2] - w) < 0.55) he = (hw + o[2] / 2) / 2; } }
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const x = xyz[i * 3], y = xyz[i * 3 + 1], z = xyz[i * 3 + 2];
      if (i) along += Math.hypot(x - xyz[i * 3 - 3], z - xyz[i * 3 - 1]);
      // perpendicular à esquerda (vista de cima, x leste, z sul): (tz, -tx)
      L.push([x + tz * he, y, z - tx * he]); R.push([x - tz * he, y, z + tx * he]); A.push(along);
      if (isBridge && i) addSurf(surf, [xyz[i * 3 - 3], xyz[i * 3 - 2], xyz[i * 3 - 1], x, y, z, hw + 0.5, 1]);   // tabuleiro: mesma grade das ruas (vale na divisa de chunk)
      else if (i && cls !== RAIL) addSurf(surf, [xyz[i * 3 - 3], xyz[i * 3 - 2], xyz[i * 3 - 1], x, y, z, hw + 0.3]);
    }
    if (!isBridge && (cls <= 8 || cls === 15) && n > 1) for (const [j, bit] of [[0, 8], [n - 1, 16]]) {   // ponta real redonda: fecha a cunha entre pistas
      if (!(flags & bit)) continue;
      const j2 = j ? j - 1 : 1, cx = xyz[j * 3], cy = xyz[j * 3 + 1] - 0.03, cz = xyz[j * 3 + 2];
      const ex = xyz[j2 * 3] - cx, ez = xyz[j2 * 3 + 2] - cz, el = Math.hypot(ex, ez) || 1, g = (xyz[j2 * 3 + 1] - xyz[j * 3 + 1]) / el;
      const pt = a => { const px = Math.cos(a) * hw, pz = Math.sin(a) * hw; const t = (px * ex + pz * ez) / el * g; return [cx + px, cy + (px * ex + pz * ez < 0 ? Math.min(0, t) : t) - Math.abs(g) * 0.3, cz + pz]; };   // inclinado como a pista; além da ponta nunca sobe (cobria a pintura da outra via)
      for (let q = 0; q < 12; q++) tri([cx, cy, cz], pt(q / 12 * Math.PI * 2), pt((q + 1) / 12 * Math.PI * 2), 25, [0.5, 0]);
    }
    // pista erguida/em aterro: fita de asfalto 8 cm abaixo e 12 cm mais larga de cada lado — fecha a fresta entre duas pistas
    // encostadas (sem ver o muro por baixo) sem ficar no mesmo plano da pista (que piscava)
    if (!isBridge && (tal || flags & 4) && n > 1) for (let i = 0; i < n - 1; i++) {
      const sk = (P, Q, j) => [P[0] + (P[0] - Q[0]) / w * 0.12, P[1] - 0.08, P[2] + (P[2] - Q[2]) / w * 0.12];
      const a = sk(L[i], R[i]), b = sk(R[i], L[i]), c = sk(L[i + 1], R[i + 1]), d = sk(R[i + 1], L[i + 1]);
      tri(a, b, c, 25, [0.5, 0]); tri(b, d, c, 25, [0.5, 0]);
    }
    for (let i = 0; i < n - 1; i++) {
      // l0, r0, l1 / r0, r1, l1 com normal para cima
      const v = [[L[i], 0, A[i]], [R[i], 1, A[i]], [L[i + 1], 0, A[i + 1]], [R[i], 1, A[i]], [R[i + 1], 1, A[i + 1]], [L[i + 1], 0, A[i + 1]]];
      for (let t = 0; t < 6; t += 3) {
        let [a, b, c] = [v[t], v[t + 1], v[t + 2]];
        const ny = (b[0][2] - a[0][2]) * (c[0][0] - a[0][0]) - (b[0][0] - a[0][0]) * (c[0][2] - a[0][2]);
        if (ny < 0) [b, c] = [c, b];
        for (const [p, s, al] of [a, b, c]) { P.push(...p); N.push(0, 1, 0); F.push(s, al); K.push(kcode); W.push(w); }
      }
      // talude de grama (build): da borda (ou da calçada) até o pé, no terreno ou na pista vizinha mais baixa
      const done = [false, false];                                      // lado já resolvido (talude ou muro)
      if (tal && !isBridge) {
        const o = tal[0];
        for (const [k, sg] of [[0, 1], [1, -1]]) {
          const r0 = tal[1 + i * 4 + k * 2], r1 = tal[1 + (i + 1) * 4 + k * 2];
          if (r0 < 0 && r1 < 0 && flags & 4) { done[k] = true; continue; } // muro (buildBridges desenha)
          if (r0 <= 0 && r1 <= 0) continue;                                // sem talude: lateral comum abaixo
          done[k] = true;
          const top = j => { const x = xyz[j * 3], z = xyz[j * 3 + 2], t = j - i ? 1 : 0, E = t ? (sg > 0 ? L : R)[i + 1] : (sg > 0 ? L : R)[i];
            const dx = (E[0] - x) / hw, dz = (E[2] - z) / hw; return [x + dx * o, xyz[j * 3 + 1] + (o > hw + 0.1 ? 0.15 : 0), z + dz * o, dx, dz]; };
          const A = top(i), B = top(i + 1), ra = Math.max(r0, 0), rb = Math.max(r1, 0);
          const toe = (T, r, y) => { if (!hgt) return y; const h = hgt(T[0] + T[3] * r, T[2] + T[4] * r); return y - h > 1 ? h : y; };   // pé no ar (terreno escavado depois): desce até o chão
          const fa = [A[0] + A[3] * ra, ra > 0 ? Math.min(toe(A, ra, tal[2 + i * 4 + k * 2]), A[1]) - 0.05 : A[1], A[2] + A[4] * ra];
          const fb = [B[0] + B[3] * rb, rb > 0 ? Math.min(toe(B, rb, tal[2 + (i + 1) * 4 + k * 2]), B[1]) - 0.05 : B[1], B[2] + B[4] * rb];
          const a = A.slice(0, 3), b = B.slice(0, 3);
          if (o > hw + 0.1) {                                           // faixa da calçada sob a calçada do build (onde ela foi recortada não fica vão até o talude)
            const e0 = (sg > 0 ? L : R)[i], e1 = (sg > 0 ? L : R)[i + 1], s0 = [a[0], a[1] - 0.04, a[2]], s1 = [b[0], b[1] - 0.04, b[2]];
            if (!into(e0, s0, e1, RI) && !into(e1, s0, s1, RI) && !onIsl(e0, s0, e1) && !onIsl(e1, s0, s1) && ![s0, s1, cen(e0, s0, e1), cen(e1, s0, s1)].some(LOST_isl)) { tri(e0, s0, e1, 24); tri(e1, s0, s1, 24); }   // grama: onde há calçada do build ela cobre
          }
          if (NOTAL.get(RI)?.[k].has(i) && NOTAL.get(RI)[k].has(i + 1)) { NOSL.add(RI + ',' + k + ',' + i).add(RI + ',' + k + ',' + (i + 1)); LOST.add(RI + ',' + k + ',' + i); continue; }   // lado interno do bico: o piso do bico cobre
          { const c1 = cen(a, fa, b), c2 = cen(b, fa, fb), fA = ra > 0 && onOther(fa, RI, 0.8), fB = rb > 0 && onOther(fb, RI, 0.8), s1 = !fA && !into(a, fa, b, RI, ra >= 3 || rb >= 3) && !onGore(c1) && !onIsl(a, fa, b), s2 = !fA && !fB && !into(b, fa, fb, RI, ra >= 3 || rb >= 3) && !onGore(c2) && !onIsl(b, fa, fb);   // pé 0,8 m para dentro de outra pista: cobria a alça de baixo
            if (hgt && Math.max(ra, rb) >= 1.5 && (s2 !== s1 || s1 && (ra < 0.1) !== (rb < 0.1))) {   // ponta do talude (afina ou foi cortado): cortina até o chão, sem vão por baixo
              const [p, q] = ra < 0.1 || !s1 ? [a, fb] : [b, fa];
              for (let u = 0; u < 4; u++) { const m = t => p.map((v, d) => v + (q[d] - v) * t), p0 = m(u / 4), p1 = m((u + 1) / 4), g0 = [p0[0], Math.min(hgt(p0[0], p0[2]), p0[1]) - 0.2, p0[2]], g1 = [p1[0], Math.min(hgt(p1[0], p1[2]), p1[1]) - 0.2, p1[2]];
                if (p0[1] - g0[1] > 0.4 || p1[1] - g1[1] > 0.4) { tri(p0, p1, g1, 24); tri(p0, g1, g0, 24); } }
            }
            if (s1) tri(a, fa, b, 24); if (s2) tri(b, fa, fb, 24); if (!s1 || !s2) NOSL.add(RI + ',' + k + ',' + i).add(RI + ',' + k + ',' + (i + 1));
            if (!s1 || !s2) LOST.add(RI + ',' + k + ',' + i); }
        }
      }
      // lateral da pista até o chão onde ela passa acima do terreno (sem vão sob a borda)
      if (hgt && !isBridge && cls !== RAIL) for (const [E, sg, k] of [[L, 1, 0], [R, -1, 1]]) {
        if (done[k]) continue;
        const p = E[i], q = E[i + 1], hp = hgt(p[0], p[2]), hq = hgt(q[0], q[2]);
        const gr = tal && [i - 1, i, i + 1, i + 2].some(j => tal[1 + j * 4 + k * 2] > 0);   // vizinho com talude: o degrau também é de grama, sem alternar com concreto
        if (p[1] - hp < 0.25 && q[1] - hq < 0.25) continue;
        const tx = q[0] - p[0], tz = q[2] - p[2], l = Math.hypot(tx, tz) || 1, o = [tz / l * sg, 0, -tx / l * sg], kd = flags & 32768 || onOther(MID(p, q), RI, 0.1) ? 25 : gr ? 24 : 22;   // borda dentro de outra pista: degrau de asfalto
        const pb = [p[0], Math.min(hp, p[1]) - 0.3, p[2]], qb = [q[0], Math.min(hq, q[1]) - 0.3, q[2]];
        for (const v of sg > 0 ? [p, q, pb, q, qb, pb] : [p, pb, q, q, pb, qb])   // frente para fora (ao contrário o material descarta a face)
          { P.push(...v); N.push(...(kd === 25 ? [0, 1, 0] : o)); F.push(v[0], v[2]); K.push(kd); W.push(1); }
      }
    }
    // tampa das pontas do aterro: seção da pista até o chão e o fim de cada talude (sem vão para ver através). Onde a pista
    // continua no registro vizinho a tampa fica escondida dentro do aterro
    if (hgt && !isBridge && cls !== RAIL && n > 1) for (const j of [0, n - 1]) {
      const ex = xyz[j * 3], ez = xyz[j * 3 + 2];
      if (cut(ex, ez) || abut.some(([qx, qz]) => Math.hypot(qx - ex, qz - ez) < 3)) continue;                                      // divisa de chunk: o vizinho continua o aterro (duas tampas piscavam)
      if (ends.filter(([qx, qz]) => Math.hypot(qx - ex, qz - ez) < 1.5).length > 1) continue;   // ela mesma + outra via: emenda, não ponta
      const l = L[j], r = R[j], hl = hgt(l[0], l[2]), hr = hgt(r[0], r[2]);
      if (l[1] - hl < 1.0 && r[1] - hr < 1.0) continue;              // só aterro de verdade (rua comum fica ~0,1-0,6 m acima da grade)
      const gl = [l[0], Math.min(hl, l[1]) - 0.3, l[2]], gr = [r[0], Math.min(hr, r[1]) - 0.3, r[2]];
      const inn = onOther(MID(l, r), RI, 0.3); tri(l, r, gr, inn ? 25 : 27, [0.5, 0]); tri(l, gr, gl, inn ? 25 : 27, [0.5, 0]);   // dentro de outra pista: degrau de asfalto
      if (!tal) continue;
      const o = tal[0];
      for (const [k, E] of [[0, l], [1, r]]) {
        const ra = tal[1 + j * 4 + k * 2];
        if (ra <= 0 || NOSL.has(RI + ',' + k + ',' + j)) continue;
        const x = xyz[j * 3], z = xyz[j * 3 + 2], dx = (E[0] - x) / hw, dz = (E[2] - z) / hw;
        const T = [x + dx * o, E[1] + (o > hw + 0.1 ? 0.15 : 0), z + dz * o];
        const Fp = [T[0] + dx * ra, Math.min(tal[2 + j * 4 + k * 2], T[1]) - 0.05, T[2] + dz * ra];
        const gE = [E[0], Math.min(hgt(E[0], E[2]), E[1]) - 0.3, E[2]], gF = [Fp[0], Math.min(hgt(Fp[0], Fp[2]), Fp[1]) - 0.3, Fp[2]];
        if (into(gE, T, Fp, RI)) continue;
        tri(gE, E, T, 24); tri(gE, T, Fp, 24); tri(gE, Fp, gF, 24);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  LOST.gore = onGore; LOST.isl = LOST_isl; LOST.goreAt = c => inGF(c, Infinity, true); g.userData.lost = LOST;
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('fac', new THREE.Float32BufferAttribute(F, 2));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(K, 1));
  g.setAttribute('width', new THREE.Float32BufferAttribute(W, 1));
  return g;
}
