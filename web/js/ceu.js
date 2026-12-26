// Céu: azul por espalhamento, sol com halo e nuvens volumétricas.
// As nuvens são caminhadas em 3D (raymarching) para uma textura do domo do céu, uma tira por quadro: o custo não depende da tela.
import * as THREE from './three.js';
import { fx, nuvem, ceuPasse, CEU_GLSL } from './fx.js';

const VENTO = [0.012, 0.006], ALCANCE = 12;                                // km/s (uns 50 km/h) e lado do mapa de sombra em km
const LADO = 1536, TIRAS = 96;                                             // domo em projeção estereográfica: centro = zênite, borda = horizonte
const VS = 'varying vec2 uv0; void main(){ uv0 = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const NUVEM = `varying vec2 uv0; uniform vec3 sol; uniform float tempo; uniform vec2 desl;               // desl: posição da câmera no mundo + vento, em km
  float hs(ivec3 p){ uint h = uint(p.x) * 1597334677u ^ uint(p.y) * 3812015801u ^ uint(p.z) * 2798796415u; h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; h *= 3266489917u; h ^= h >> 16; return float(h) * (1.0 / 4294967295.0); }
  float n3(vec3 p){ ivec3 i = ivec3(floor(p)); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f); ivec2 e = ivec2(0, 1);
    return mix(mix(mix(hs(i), hs(i + e.yxx), f.x), mix(hs(i + e.xyx), hs(i + e.yyx), f.x), f.y), mix(mix(hs(i + e.xxy), hs(i + e.yxy), f.x), mix(hs(i + e.xyy), hs(i + e.yyy), f.x), f.y), f.z); }
  float fbm(vec3 p, int o){ float s = 0.0, a = 0.5, t = 0.0; for (int i = 0; i < o; i++) { s += a * n3(p); t += a; p = p * 2.07 + 11.3; a *= 0.5; } return s / t; }
  const float R = 6371.0, B = 1.25, T = 2.05;                              // km: raio da Terra, base e topo da camada
  float corta(float y, float h){ return (2.0 * R * h + h * h) / (sqrt(R * R * y * y + 2.0 * R * h + h * h) + R * y); }
  float dens(vec3 p, float h, int o){                                      // cúmulo: base reta, topo em couve-flor; 0.5 a 0.9 km de largura, para a sombra cobrir um bairro e não a vista toda (data/vias/nuvem_ok.py)
    vec3 q = p + vec3(desl.x, 0.0, desl.y); float cob = smoothstep(0.54, 0.7, fbm(vec3(q.xz * 1.5 + 0.22 * n3(q * 4.5), 7.0), 3) - 0.2 * h * h); if (cob <= 0.0) return 0.0;
    float prof = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(0.25 + 0.4 * cob, 0.45 + 0.55 * cob, h));
    return clamp((cob * prof - (1.0 - fbm(q * 3.8 + vec3(0.0, -tempo * 0.004, 0.0), o)) * 0.86) * 3.2, 0.0, 1.0); }
  #ifdef SOMBRA
  void main(){ vec3 p = vec3((uv0.x - 0.5) * LADO_KM, 0.0, (uv0.y - 0.5) * LADO_KM), r = sol / sol.y; float tau = 0.0, st = (T - B) / 16.0;    // do chão ao sol, através da camada
    for (float i = 0.5; i < 16.0; i++) { float y = B + st * i; tau += dens(vec3(p.x + r.x * y, y, p.z + r.z * y), (y - B) / (T - B), 4) * st; }
    gl_FragColor = vec4(vec3(mix(0.22, 1.0, exp(-tau * 15.0))), 1.0); }
  #else
  void main(){
    vec2 k = uv0 * 2.0 - 1.0; float r2 = dot(k, k); if (r2 > 1.0) { gl_FragColor = vec4(0.0); return; }
    vec3 d = vec3(2.0 * k.x, 1.0 - r2, 2.0 * k.y) / (1.0 + r2); if (d.y < 0.012) { gl_FragColor = vec4(0.0); return; }
    float a = corta(d.y, B), z = min(corta(d.y, T), a + 9.0), n = floor(mix(88.0, 44.0, d.y)), st = (z - a) / n, tr = 1.0, c = dot(d, sol);
    float fase = 1.12 + 0.6 * pow(max(c, 0.0), 8.0) - 0.12 * c, t = a + st * hs(ivec3(gl_FragCoord.xy, 3)); vec3 L = vec3(0.0);
    for (float i = 0.0; i < n && tr > 0.02; i++, t += st) { vec3 p = d * t; float alt = p.y + dot(p.xz, p.xz) / (2.0 * R), h = (alt - B) / (T - B), s = dens(vec3(p.x, alt, p.z), h, 5); if (s < 0.004) continue;
      float tau = 0.0; for (float j = 1.0; j < 5.5; j++) { vec3 q = p + sol * j * j * 0.016; float ha = q.y + dot(q.xz, q.xz) / (2.0 * R); tau += dens(vec3(q.x, ha, q.z), (ha - B) / (T - B), 3) * (2.0 * j - 1.0) * 0.016; }
      float luz = max(exp(-tau * 13.0), 0.72 * exp(-tau * 2.8)) * (1.0 - 0.2 * exp(-s * 6.0)), e = 1.0 - exp(-s * 22.0 * st);
      L += tr * e * (vec3(1.0, 0.965, 0.9) * luz * 0.72 * fase + mix(vec3(0.5, 0.56, 0.66), vec3(0.58, 0.64, 0.72), clamp(h * 1.6, 0.0, 1.0)) * 0.78); tr *= 1.0 - e; }
    float al = 1.0 - tr, longe = exp(-a * 0.028) * smoothstep(0.012, 0.07, d.y); gl_FragColor = vec4(min(L, vec3(1.0)) * longe, al * longe); }
  #endif`;   // rgb já multiplicado pelo alfa

/** Domo do céu. Devolve { malha, passo(agora) }; passo desenha mais uma tira de nuvem. */
export function criaCeu(renderer, solDir, haze) {
  const novo = () => new THREE.WebGLRenderTarget(LADO, LADO, { type: THREE.HalfFloatType, depthBuffer: false });
  let R = null, tira = 0, prontas = 0, t0 = 0;
  const U = { sol: { value: solDir }, haze: { value: new THREE.Color(haze) }, passe: ceuPasse, n0: { value: null }, n1: { value: null }, v0: { value: new THREE.Vector2() }, v1: { value: new THREE.Vector2() }, k: { value: 0 }, tem: { value: 0 } };
  const malha = new THREE.Mesh(new THREE.SphereGeometry(80000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 sol, haze; uniform sampler2D n0, n1; uniform vec2 v0, v1; uniform float k, tem; varying vec3 p; ${CEU_GLSL}
      vec2 onde(vec3 d, vec2 v){ float y = d.y * 6371.0, t = 21662.0 / (sqrt(y * y + 21662.0) + y); d = normalize(vec3(d.x * t + v.x, d.y * t, d.z * t + v.y)); return d.xz / (1.0 + d.y) * 0.5 + 0.5; }   // a nuvem (1,7 km de altura) andou v desde que foi desenhada
      void main(){ vec3 d = normalize(p); float y = max(d.y, 0.0), c = dot(d, sol), ar = 1.0 / (y + 0.11);                                     // ar = quanta atmosfera o olhar atravessa
        vec3 ceu = mix(vec3(0.13, 0.4, 0.78), vec3(0.4, 0.67, 0.91), 1.0 - exp(-0.24 * max(ar - 0.9, 0.0))); ceu = mix(ceu, haze, exp(-y * 7.5));
        ceu *= 0.94 + 0.06 * c * c; ceu += vec3(1.0, 0.9, 0.72) * (0.05 * pow(max(c, 0.0), 6.0) + 0.12 * pow(max(c, 0.0), 90.0));             // clarão em volta do sol
        vec3 astro = vec3(1.0, 0.97, 0.88) * (smoothstep(0.9997, 0.99985, c) * 1.5 + 0.45 * pow(max(c, 0.0), 1400.0));
        vec4 n = vec4(0.0); if (tem > 0.5 && d.y > 0.0) { n = mix(texture2D(n0, onde(d, v0)), texture2D(n1, onde(d, v1)), k); }
        ceu = (ceu + astro) * (1.0 - n.a) + n.rgb; ceu += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
        gl_FragColor = vec4(paraPasse(clamp(ceu, vec3(0.0), vec3(0.985, 0.98, 0.955))), 1.0); }`,
  }));
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: NUVEM, uniforms: { sol: U.sol, tempo: { value: 0 }, desl: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
  const mSol = quad.material.clone(); mSol.defines = { SOMBRA: '', LADO_KM: ALCANCE.toFixed(1) }; mSol.uniforms = quad.material.uniforms; const mCeu = quad.material; nuvem.B.set(solDir.x / solDir.y, solDir.z / solDir.y);
  quad.frustumCulled = false; const cena = new THREE.Scene().add(quad), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const D = new THREE.Vector2(), ini = new THREE.Vector2(); let cs = new THREE.Vector2();                  // D: deslocamento agora; ini: o do desenho em curso; cs: vento quando a sombra foi feita
  function passo(agora, olho) {
    if (!fx.nuvens) { if (R) { R.forEach(r => r.dispose()); R = null; prontas = 0; } U.tem.value = nuvem.A.w = 0; return; }
    const seg = agora / 1000, ox = olho.x / 1000, oz = olho.z / 1000; D.set(ox + VENTO[0] * seg, oz + VENTO[1] * seg);
    if (!R) { R = [novo(), novo(), novo()]; for (const r of R) r.d = new THREE.Vector2(); tira = 0; }
    if (ini.distanceTo(D) > 1.5) { prontas = 0; tira = 0; }                  // teleporte: refaz o céu daqui
    if (!tira) { t0 = agora; ini.copy(D); }
    const un = mCeu.uniforms; un.tempo.value = t0 / 1000; un.desl.value.copy(ini);
    const alvo = R[2], n = prontas ? 1 : 4, h = LADO / TIRAS, ac = renderer.autoClear, sa = renderer.shadowMap.autoUpdate;       // a primeira volta é mais rápida
    alvo.scissorTest = true; alvo.scissor.set(0, tira * h, LADO, n * h); renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
    if (!tira) { quad.material = mSol; renderer.setRenderTarget(nuvem.alvo); renderer.render(cena, cam); quad.material = mCeu; cs.copy(ini); }
    renderer.setRenderTarget(alvo); renderer.render(cena, cam); renderer.setRenderTarget(null); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sa;
    tira += n; if (tira >= TIRAS) { R = [R[1], R[2], R[0]]; tira = 0; prontas++; R[1].d.copy(ini); }
    const a = R[prontas > 1 ? 0 : 1]; U.v0.value.subVectors(D, a.d); U.v1.value.subVectors(D, R[1].d);
    nuvem.A.set(D.x - ox - cs.x, D.y - oz - cs.y, 1 / ALCANCE, 1);             // chão -> mapa: tira a câmera de quando ele foi feito e soma o vento de lá para cá
    U.n0.value = R[prontas > 1 ? 0 : 1].texture; U.n1.value = R[1].texture; U.k.value = tira / TIRAS; U.tem.value = +(prontas > 0);
  }
  return { malha, passo };
}
