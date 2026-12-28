// Melhorias gráficas (menu de pausa, tecla P). O que está em PADRAO vem ligado; sem efeito de tela o jogo desenha direto.
// Efeito de material entra como #define nos materiais toon (nenhum custo desligado; ligar recompila os shaders).
// Efeito de tela usa uma passada a mais: cena em HDR -> oclusão / neblina / brilho -> tom -> tela.
import * as THREE from './three.js';
import { classes, TOONS, NOISE } from './materials.js';

// [id, nome, o que faz, peso, define do material, precisa da passada final]
const LISTA = [
  ['ruido', 'Ruído procedural nas texturas', 'Grão, manchas e escorridos em paredes, asfalto e chão', 'leve', 'SJC_RUIDO', 0],
  ['relevo', 'Normal mapping', 'Relevo em telhas, janelas, juntas e reboco', 'médio', 'SJC_RELEVO', 0],
  ['rugoso', 'Roughness map', 'Vidro e lataria brilham, reboco e grama ficam foscos', 'leve', 'SJC_RUGOSO', 0],
  ['oclusao', 'Oclusão de ambiente', 'Escurece cantos, beirais e o pé das paredes', 'leve', '', 1],
  ['sombra', 'Sombras suaves', 'Borda nítida perto do objeto e macia longe dele', 'médio', 'SJC_SOMBRA', 0],
  ['copas', 'Luz atravessando as copas', 'Subsurface scattering nas árvores e palmeiras', 'leve', 'SJC_COPAS', 0],
  ['reflexo', 'Reflexo na água', 'Planar reflection em rios e lagos próximos', 'pesado perto da água', '', 1],
  ['causticas', 'Cáusticas na água', 'Desenho de luz do sol na água rasa', 'leve', '', 0],
  ['contorno', 'Luz de contorno (Fresnel)', 'Filete de luz na borda de pessoas, carros e copas', 'leve', 'SJC_CONTORNO', 0],
  ['nuvens', 'Nuvens volumétricas', 'Nuvens em 3D que andam com o vento e fazem sombra na cidade', 'leve', '', 0],
  ['nitida', 'Sombras nítidas', 'Mapa de sombra com o dobro da resolução', 'médio', '', 0],
  ['neblina', 'Raios de sol', 'Feixes de luz cortando o ar entre prédios e árvores', 'médio', '', 1],
  ['volume', 'Luzes volumétricas', 'O sol acende o ar até o horizonte: feixes descem pelas clareiras das nuvens', 'médio', '', 1],
  ['brilho', 'Bloom emissivo', 'Halo em faróis e em tudo que emite luz (pronto para o fogo da Revap)', 'leve', '', 1],
  ['aces', 'Tom de cinema (ACES)', 'ACES filmic: mais contraste e altas luzes suaves', 'leve', '', 1],
  ['grade', 'Color grading', 'Sombras azuladas, luzes douradas, mais contraste e cor, bordas da tela um pouco mais escuras', 'leve', '', 1],
];
const PADRAO = ['nuvens', 'nitida', 'neblina', 'volume', 'grade'];                            // já vêm ligados; quem desligar fica em localStorage.fxNao
export const fx = Object.fromEntries(LISTA.map(([id]) => [id, PADRAO.includes(id)]));
try { for (const id of JSON.parse(localStorage.fx || '[]')) if (id in fx) fx[id] = true; for (const id of JSON.parse(localStorage.fxNao || '[]')) if (id in fx) fx[id] = false; } catch { /* preferência antiga ou corrompida: tudo desligado */ }

// ---------------------------------------------------------------- shaders dos materiais toon
const C = THREE.ShaderChunk, tr = (k, a, b) => { if (!C[k].includes(a)) throw new Error('fx: trecho do three mudou em ' + k); C[k] = C[k].replace(a, b); };
C.normal_fragment_maps += `
#ifdef SJC_K
{
  float sjD = length(vViewPosition), sjL = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
  float sjV = smoothstep(0.05, 0.16, diffuseColor.b - diffuseColor.r) * step(sjL, 0.75);   // vidro: azulado
  #if SJC_K == 0
    sjV = max(sjV, 1.0 - smoothstep(0.01, 0.035, sjL));                   // vidro escuro das fachadas refeitas
  #elif SJC_K > 1
    sjV = 0.0;
  #endif
  vec3 sjW = cameraPosition - vViewPosition * mat3(viewMatrix), sjNw = normal * mat3(viewMatrix), sjA = abs(sjNw);
  vec3 sjT = sjA.y > 0.6 || sjA.z >= sjA.x ? vec3(1, 0, 0) : vec3(0, 0, 1), sjB = sjA.y > 0.6 ? vec3(0, 0, 1) : vec3(0, 1, 0);
  vec2 sjU = vec2(dot(sjW, sjT), dot(sjW, sjB)); float sjFw = max(length(dFdx(sjU)), length(dFdy(sjU))), sjM = 0.0;
  float sjLx = dFdx(sjL), sjLy = dFdy(sjL);
  #if SJC_K != 3
  if (sjD < 260.0) {
    #if defined(SJC_RUIDO) || defined(SJC_RUGOSO)
      sjM = sjFbm(sjU, sjFw);
    #endif
    #ifdef SJC_RUIDO
      float sjQ = 1.0 + (1.0 - 0.8 * sjV) * (1.0 - smoothstep(160.0, 260.0, sjD)) * sjM * SJC_AMP;
      #if SJC_K < 2
        if (sjA.y < 0.5) sjQ *= 1.0 - 0.16 * (1.0 - sjV) * (1.0 - smoothstep(60.0, 200.0, sjD)) * smoothstep(0.5, 0.95, sjN(vec2(sjU.x * 1.7, sjU.y * 0.13)));   // escorrido de chuva
      #endif
      diffuseColor.rgb *= sjQ;
    #endif
    #ifdef SJC_RELEVO
      float sjP = (1.0 - smoothstep(35.0, 110.0, sjD)) * (1.0 - sjV);
      if (sjP > 0.0) {
        float e = max(0.02, sjFw), h0 = sjFbm(sjU, sjFw), hx = sjFbm(sjU + vec2(e, 0.0), sjFw), hy = sjFbm(sjU + vec2(0.0, e), sjFw);
        vec3 g = (sjT * (hx - h0) + sjB * (hy - h0)) / e; g -= sjNw * dot(g, sjNw);
        g *= min(1.0, 2.5 / max(length(g), 1e-4));
        normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz * SJC_REL * sjP);
        #if SJC_K < 2
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);   // a pintura vira altura: telha, caixilho, junta
          float det = dot(px, r1); vec3 gs = sign(det) * (sjLx * r1 + sjLy * r2) * 0.035;
          float lim = 0.4 * abs(det) / max(length(gs), 1e-9);
          normal = normalize(normal - gs * min(1.0, lim) / max(abs(det), 1e-9) * sjP * (1.0 - smoothstep(0.006, 0.03, sjFw)));
        #endif
      }
    #endif
  }
  #endif
  #if SJC_K == 0
    sjcR = 0.72;
  #elif SJC_K == 1
    sjcR = 0.8;
  #elif SJC_K == 2
    sjcR = 0.6;
  #elif SJC_K == 3
    sjcR = 0.3;
  #elif SJC_K == 4
    sjcR = 0.62;
  #else
    sjcR = 0.95;
  #endif
  sjcR = clamp(mix(sjcR + sjM * 0.5, 0.1, sjV), 0.08, 1.0); sjcF0 = mix(0.04, 0.12, sjV);
}
#endif`;
tr('lights_toon_pars_fragment', 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', `reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
  #ifdef SJC_RUGOSO
  { vec3 H = normalize(directLight.direction + geometryViewDir); float a = sjcR * sjcR, a2 = a * a, nh = saturate(dot(geometryNormal, H)), d = nh * nh * (a2 - 1.0) + 1.0, nl = saturate(dot(geometryNormal, directLight.direction));
    reflectedLight.directDiffuse += directLight.color * min(a2 / (3.1416 * d * d) * (sjcF0 + (1.0 - sjcF0) * pow(1.0 - saturate(dot(H, geometryViewDir)), 5.0)) * 0.25 * nl / max(0.15, nl), 2.5) * smoothstep(0.0, 0.15, nl); }
  #endif`);
C.gradientmap_pars_fragment += `
#ifdef SJC_K
  // SJC_K: 0 geral, 1 parede, 2 pista, 3 pessoa/carro, 4 copa, 5 chão
  float sjcR = 0.8, sjcF0 = 0.04;
  float sjH(ivec2 p){ uint h = uint(p.x) * 1597334677u ^ uint(p.y) * 3812015801u; h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; h *= 3266489917u; h ^= h >> 16; return float(h) * (1.0 / 4294967295.0); }
  float sjN(vec2 p){ vec2 i = floor(p), f = p - i; ivec2 k = ivec2(i); f = f * f * (3.0 - 2.0 * f); return mix(mix(sjH(k), sjH(k + ivec2(1, 0)), f.x), mix(sjH(k + ivec2(0, 1)), sjH(k + ivec2(1, 1)), f.x), f.y); }
  float sjFbm(vec2 p, float fw){                                          // oitavas somem quando ficam menores que o pixel
    float s = 0.0, a = 0.5, q = 0.9; for (int i = 0; i < 5; i++) { float w = 1.0 - smoothstep(0.2, 0.6, fw * q); if (w > 0.0) s += a * w * (sjN(p * q + float(i) * 17.0) - 0.5); q *= 2.9; a *= 0.55; } return s; }
#endif`;
C.aomap_fragment += `
#if defined(SJC_K) && NUM_DIR_LIGHTS > 0
{
  vec3 V = geometryViewDir, L = directionalLights[0].direction, S = directionalLights[0].color * RECIPROCAL_PI; float nv = saturate(dot(normal, V));
  vec3 nw = normal * mat3(viewMatrix); float dc = length(vViewPosition);
  #ifdef SJC_RUGOSO                                                        // céu refletido: forte no vidro e na lataria, quase nada no fosco
    vec3 rw = reflect(-V, normal) * mat3(viewMatrix); float liso = (1.0 - sjcR) * (1.0 - sjcR);
    reflectedLight.indirectDiffuse += mix(vec3(0.2, 0.2, 0.19), mix(vec3(0.62, 0.79, 0.89), vec3(0.16, 0.42, 0.78), saturate(rw.y)), smoothstep(-0.1, 0.12, rw.y)) * (sjcF0 + (1.0 - sjcF0) * pow(1.0 - nv, 5.0)) * liso;
  #endif
  #if defined(SJC_COPAS) && SJC_K == 4                                     // folha contra a luz: o sol atravessa e sai amarelado
    float tras = pow(saturate(dot(V, -normalize(L + normal * 0.35))), 3.0), volta = saturate((dot(normal, L) + 0.7) / 1.7) - saturate(dot(normal, L));
    reflectedLight.directDiffuse += S * diffuseColor.rgb * vec3(1.25, 1.2, 0.45) * (tras * 1.5 + volta * 0.55) * (0.45 + 0.55 * pow(1.0 - nv, 1.5));
  #endif
  #if defined(SJC_CONTORNO) && SJC_K != 5 && SJC_K != 2
    float bor = smoothstep(0.55, 1.0, 1.0 - nv); bor *= bor * (0.35 + 0.65 * saturate(dot(normal, L) * 0.5 + 0.6)) * (1.0 - smoothstep(0.75, 0.95, nw.y)) * (1.0 - smoothstep(60.0, 220.0, dc));
    #if SJC_K < 2
      bor *= 0.18;
    #endif
    reflectedLight.directDiffuse += bor * S * vec3(1.0, 0.95, 0.85) * 0.9 * (0.4 + diffuseColor.rgb);
  #endif
}
#endif`;
// penumbra que cresce com a distância entre quem faz e quem recebe a sombra (PCSS), só com SJC_SOMBRA
tr('shadowmap_pars_fragment', 'float getShadow( sampler2D', `
  #ifdef SJC_SOMBRA
  float sjSombra(sampler2D mapa, vec2 tam, float bias, vec4 sc){
    vec3 c = sc.xyz / sc.w; vec3 dx = dFdx(c), dy = dFdy(c); if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
    float det = dx.x * dy.y - dx.y * dy.x; vec2 pl = abs(det) < 1e-12 ? vec2(0.0) : vec2(dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z) / det;   // o plano que recebe: sem ele o raio largo vira risco
    pl = clamp(pl, -5.0, 5.0); float inc = abs(pl.x) + abs(pl.y), enc = clamp(0.6 / max(inc, 0.01), 0.12, 1.0); c.z += bias - 2.2 * inc / tam.x;   // face rasante ao sol: raio menor e folga maior, senão mancha a si mesma
    float zb = 0.0, nb = 0.0; vec2 t = 1.0 / tam;
    for (int i = 0; i < 10; i++) { float r = sqrt((float(i) + 0.5) / 10.0) * 11.0 * enc, a = float(i) * 2.39996; vec2 o = vec2(cos(a), sin(a)) * r * t; float z = unpackRGBAToDepth(textureLod(mapa, c.xy + o, 0.0)); if (z < c.z + dot(pl, o) - 0.0003) { zb += z; nb += 1.0; } }
    if (nb < 0.5) return 1.0;
    float pen = clamp((c.z - zb / nb) * 799.0 * 0.14 / 180.0 * tam.x, 1.6, 11.0) * max(enc, 0.3), s = 0.0;
    for (int i = 0; i < 28; i++) { float r = sqrt((float(i) + 0.5) / 28.0) * pen, a = float(i) * 2.39996; vec2 o = vec2(cos(a), sin(a)) * r * t; s += step(c.z + dot(pl, o) - 0.0001 * pen * 0.25, unpackRGBAToDepth(textureLod(mapa, c.xy + o, 0.0))); }
    return s / 28.0; }
  #endif
  float getShadow( sampler2D`);
tr('shadowmap_pars_fragment', 'float shadow = 1.0;\n\t\tshadowCoord.xyz /= shadowCoord.w;', `
    #ifdef SJC_SOMBRA
      return mix(1.0, sjSombra(shadowMap, shadowMapSize, shadowBias, shadowCoord), shadowIntensity);
    #endif
    float shadow = 1.0;\n\t\tshadowCoord.xyz /= shadowCoord.w;`);

// ---------------------------------------------------------------- água (water.js): reflexo e cáusticas
const agua = { malhas: [], P: null, y: 0, perto: false, U: { refl: { value: null }, reflM: { value: new THREE.Matrix4() }, reflOn: { value: 0 }, tempo: { value: 0 } } };
export function materialAgua(m) {
  m.defines = classes('agua'); TOONS.add(m);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, agua.U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAg;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vAg = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAg; uniform sampler2D refl; uniform mat4 reflM; uniform float reflOn, tempo;
      #if defined(SJC_REFLEXO) || defined(SJC_CAUSTICA)
      ${NOISE}
      vec2 onda(vec2 p){ p = mod(p, 400.0); vec2 e = vec2(0.12, 0.0); float t = tempo;                  // inclinação de duas camadas de marola
        #define ALT(q) (vnoise((q) * 1.3 + vec2(t * 0.5, t * 0.2)) + 0.5 * vnoise((q) * 3.1 - vec2(t * 0.4, -t * 0.7)))
        float h = ALT(p); return vec2(ALT(p + e.xy) - h, ALT(p + e.yx) - h) / e.x; }
      #endif
      #ifdef SJC_CAUSTICA
      float rede(vec2 p){ vec2 i = floor(p), f = p - i; float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), h = vec2(h21(i + g), h21(i + g + 37.0)); float d = length(g + 0.5 + 0.42 * sin(tempo * 0.9 + 6.2832 * h) - f); if (d < a) { b = a; a = d; } else b = min(b, d); } return pow(1.0 - smoothstep(0.0, 0.32, b - a), 2.5); }
      #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float dAg = length(vAg - cameraPosition), cauA = 0.0;
      #ifdef SJC_CAUSTICA
        if (dAg < 140.0) { vec2 q = mod(vAg.xz, 600.0) + 0.35 * onda(vAg.xz * 0.6); cauA = min(rede(q * 0.62), 0.25 + rede(q * 0.83 + 11.0)) * (1.0 - smoothstep(50.0, 140.0, dAg)); diffuseColor.rgb *= 1.12; }
      #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec2 ow = vec2(0.0);
      #ifdef SJC_REFLEXO
        ow = onda(vAg.xz) * (1.0 - smoothstep(0.03, 0.5, max(length(dFdx(vAg.xz)), length(dFdy(vAg.xz)))));   // marola menor que o pixel some, senão vira chuvisco
        normal = normalize((viewMatrix * vec4(-ow.x * 0.10, 1.0, -ow.y * 0.10, 0.0)).xyz);
      #endif`)
      .replace('#include <opaque_fragment>', `
      #ifdef SJC_CAUSTICA
        outgoingLight += cauA * reflectedLight.directDiffuse * vec3(2.4, 2.7, 2.3);
      #endif
      #ifdef SJC_REFLEXO
        { vec3 v = normalize(cameraPosition - vAg); float f = 0.06 + 0.94 * pow(1.0 - clamp(dot(normalize(vec3(-ow.x * 0.06, 1.0, -ow.y * 0.06)), v), 0.0, 1.0), 4.0);
          vec4 pr = reflM * vec4(vAg, 1.0); vec2 uv = pr.xy / pr.w + ow * min(0.012, 0.11 / dAg); vec3 ceu = mix(fogColor, vec3(0.2, 0.45, 0.75), 0.35);
          outgoingLight = mix(outgoingLight, mix(ceu, texture2D(refl, clamp(uv, 0.002, 0.998)).rgb, reflOn), f); }
      #endif
      #include <opaque_fragment>`);
  };
  return m;
}
export function registraAgua(malha) { agua.malhas.push(malha); if (!agua.P || malha.geometry.attributes.position.count > agua.P.length / 3) agua.P = malha.geometry.attributes.position.array; }

// ---------------------------------------------------------------- coisas que emitem luz: farol hoje, fogo da Revap depois
const luzes = [];
/** Material que brilha com o bloom ligado. forca = quantas vezes mais claro que o branco. */
export function emissivo(hex, forca = 4, o = {}) { const m = new THREE.MeshBasicMaterial({ color: hex, ...o }); m.userData.luz = [m.color.clone(), forca]; luzes.push(m); acende(m); return m; }
export const acende = (m, k = 1) => m.color.copy(m.userData.luz[0]).multiplyScalar((fx.brilho ? m.userData.luz[1] : 1) * k);

// lâmpadas da garagem do Tauste: 3 fileiras de 3 barras, em coordenadas locais dela (garagem.js acende, pisca e liga garOn quando o jogador está perto)
export const GAR = { garI: { value: new THREE.Matrix4() }, garL: { value: new Float32Array(9).fill(1) }, garOn: { value: 0 } };
export const GAR_GLSL = `uniform float garL[9]; vec2 lampG(int i) { int k = i % 3; return vec2(k == 0 ? 17.0 : k == 1 ? 25.0 : 34.0, -3.0 - 6.0 * float(i / 3)); }\n`;

// ---------------------------------------------------------------- passadas de tela
const VS = 'varying vec2 uv0; void main(){ uv0 = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const passe = (frag, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 uv0;\n' + frag, uniforms, depthTest: false, depthWrite: false, fog: false, toneMapped: false, ...o });
const PROF = 'uniform sampler2D prof; uniform mat4 invP; float cru(vec2 u){ return texture2D(prof, u).x; } vec3 pos(vec2 u, float z){ vec4 p = invP * vec4(u * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); return p.xyz / p.w; }\n';
const IGN = 'float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n';

// cor que o céu e a neblina mostravam na tela -> valor linear que, depois do tom neutro e do sRGB, dá a mesma cor
const lin = c => c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
export function corDePasse(c) { const v = [c.r, c.g, c.b].map(q => lin(q) + 0.04), m = Math.max(...v) - 0.04, k = m > 0.76 ? (0.0576 / (1 - Math.min(m, 0.95)) - 0.24 + 0.76) / m : 1; return new THREE.Color(...v.map(q => (q - 0.04) * k + 0.04)); }
export const CEU_GLSL = `uniform float passe; vec3 paraPasse(vec3 c){ if (passe < 0.5) return c; vec3 v = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); float m = max(v.r, max(v.g, v.b)); if (m > 0.76) v *= (0.0576 / (1.0 - min(m, 0.95)) + 0.52) / m; return v + 0.04; }`;
export const ceuPasse = { value: 0 };

// sombra das nuvens: mapa visto do sol (ceu.js) aplicado à luz direta de todo material iluminado. nuvA = deslocamento (km), 1/lado, liga; nuvB = sol.xz/sol.y
export const nuvem = { alvo: new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false }), A: new THREE.Vector4(), B: new THREE.Vector2() };
const NUV = { nuvS: { value: nuvem.alvo.texture }, nuvA: { value: nuvem.A }, nuvB: { value: nuvem.B } };
for (const { value: v } of Object.values(NUV)) v.clone = () => v;             // o three clona os uniforms por material: aqui todos dividem o mesmo
nuvem.alvo.texture.isRenderTargetTexture = false;                          // com a marca ele trocaria a textura por null ao clonar
for (const k of ['toon', 'phong', 'lambert']) Object.assign(THREE.ShaderLib[k].uniforms, NUV);
const NUV_GLSL = `uniform sampler2D nuvS; uniform vec4 nuvA; uniform vec2 nuvB;
float sombraNuvem(vec3 w){ if (nuvA.w < 0.5) return 1.0; vec2 u = ((w.xz - nuvB * (w.y - 600.0)) * 0.001 + nuvA.xy) * nuvA.z, e = smoothstep(vec2(0.5), vec2(0.42), abs(u)); return mix(1.0, textureLod(nuvS, u + 0.5, 0.0).r, e.x * e.y); }
`;
C.lights_pars_begin += "\n" + NUV_GLSL;
tr('lights_fragment_begin', 'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= sombraNuvem( cameraPosition - vViewPosition * mat3( viewMatrix ) );');

export function criaFx({ renderer, scene, camera, sun, pausar }) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tam = new THREE.Vector2();
  quad.frustumCulled = false; qs.add(quad);
  const HAZE = scene.fog.color.clone(), HAZE2 = corDePasse(HAZE), V = v => ({ value: v });
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  let R = null;                                                             // alvos: criados quando algum efeito de tela liga, soltos quando todos desligam

  const mAO = passe(PROF + IGN + `uniform mat4 P; uniform vec2 px;
    void main(){ float z = cru(uv0); if (z >= 1.0) { gl_FragColor = vec4(1.0, 1e5, 0.0, 1.0); return; } vec3 p = pos(uv0, z); float d = -p.z;
      vec2 ex = vec2(px.x, 0.0), ey = vec2(0.0, px.y); vec3 r = pos(uv0 + ex, cru(uv0 + ex)) - p, l = p - pos(uv0 - ex, cru(uv0 - ex)), u = pos(uv0 + ey, cru(uv0 + ey)) - p, b = p - pos(uv0 - ey, cru(uv0 - ey));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b)); float raio = 2.2, oc = 0.0, rot = ign(gl_FragCoord.xy) * 6.2832, esc = min(raio * P[1][1] * 0.5 / d, 0.22), asp = px.x / px.y;
      if (d < 220.0) for (int i = 0; i < 14; i++) { float k = (float(i) + 0.6) / 14.0, a = float(i) * 2.39996 + rot; vec2 q = uv0 + vec2(cos(a) * asp, sin(a)) * k * esc; vec3 v = pos(q, textureLod(prof, q, 0.0).x) - p; float l2 = length(v);
        oc += max(0.0, dot(v, n) / max(l2, 1e-3) - 0.08 - (0.02 + 0.006 * d) / max(l2, 0.05)) * (1.0 - smoothstep(raio * 0.5, raio * 1.6, l2)); }
      gl_FragColor = vec4(clamp(1.0 - oc / 14.0 * 4.2 * (1.0 - smoothstep(90.0, 220.0, d)), 0.38, 1.0), d, 0.0, 1.0); }`, { prof: V(null), invP: V(null), P: V(null), px: V(new THREE.Vector2()) });
  const mBorra = passe(`uniform sampler2D t; uniform vec2 dir; void main(){ vec2 c = texture2D(t, uv0).rg; float s = c.r, w = 1.0; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 q = texture2D(t, uv0 + dir * float(i)).rg; float k = exp(-float(i * i) * 0.12) * step(abs(q.g - c.g), 0.06 * c.g + 0.1); s += q.r * k; w += k; } gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`, { t: V(null), dir: V(new THREE.Vector2()) });
  const mNeb = passe('#include <packing>\n' + PROF + IGN + NUV_GLSL + GAR_GLSL + `uniform mat4 garI; uniform float garOn; uniform mat4 camM, luzM; uniform sampler2D sombra; uniform vec3 sol, cor; uniform float chao, tempo; uniform vec2 usa;                       // usa: raios de perto, luz volumétrica de longe
    void main(){ float z0 = cru(uv0); vec3 p = pos(uv0, z0); vec3 o = camM[3].xyz, r = mat3(camM) * p; float fim = length(r), D = min(fim, 170.0); r = normalize(r);
      float g = 0.62, c = dot(r, sol), hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.25, T = 1.0, st = D / 22.0, nv = 0.15 + 0.85 * sombraNuvem(o + r * 40.0); vec3 L = vec3(0.0);
      if (usa.x > 0.5) for (int i = 0; i < 22; i++) { vec3 q = o + r * (float(i) + ign(gl_FragCoord.xy)) * st; vec4 s = luzM * vec4(q, 1.0); float lz = 1.0;
        if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && s.z < 1.0) lz = step(s.z - 0.0008, unpackRGBAToDepth(textureLod(sombra, s.xy, 0.0)));
        float den = 0.003 * exp(-max(q.y - chao, 0.0) / 28.0) * (1.0 + 0.35 * sin(q.x * 0.07 + tempo * 0.3) * sin(q.z * 0.09 - tempo * 0.2)), a = exp(-den * st);
        L += T * (1.0 - a) * (cor * 0.3 + vec3(1.0, 0.88, 0.66) * lz * nv * (0.12 + 3.4 * hg)); T *= a; }
      if (z0 >= 1.0) { L *= 0.3; T = mix(1.0, T, 0.45); }                 // o céu já traz o próprio clarão
      if (usa.y > 0.5 && nuvA.w > 0.5) {                                 // de 60 m a 6 km: o mapa de sombra das nuvens diz onde o ar está aceso; acaba na base delas
        float z1 = min(z0 >= 1.0 ? 6000.0 : fim, 6000.0); if (r.y > 0.0) z1 = min(z1, max(1850.0 - o.y, 0.0) / r.y); float j = ign(gl_FragCoord.xy), a0 = 60.0, k = pow(max(z1 / 60.0, 1.0), 1.0 / 20.0);
        if (z1 > 60.0) for (int i = 0; i < 20; i++) { float a1 = a0 * k; vec3 q = o + r * mix(a0, a1, j); float a = 1.0 - exp(-0.0001 * exp(-max(q.y - chao, 0.0) / 900.0) * (a1 - a0)); a0 = a1;
          L += T * a * vec3(1.0, 0.87, 0.64) * smoothstep(0.25, 0.95, sombraNuvem(q)) * (0.3 + 2.6 * hg); T *= 1.0 - 0.8 * a; } }
      if (garOn > 0.5) {                                                 // feixe de cada lâmpada da garagem, medido só no trecho do raio que passa dentro dela
        vec3 a = (garI * vec4(o, 1.0)).xyz, v = mat3(garI) * r, i0 = (vec3(12.6, -0.2, -30.0) - a) / v, i1 = (vec3(43.2, 3.9, -0.4) - a) / v, lo = min(i0, i1), hi = max(i0, i1); float t0 = max(max(lo.x, lo.y), max(lo.z, 0.0)), t1 = min(min(hi.x, hi.y), min(hi.z, fim)), dt = (t1 - t0) / 18.0, S = 0.0;
        if (dt > 0.0) for (int i = 0; i < 18; i++) { vec3 q = a + v * (t0 + (float(i) + ign(gl_FragCoord.xy)) * dt); float h = 3.95 - q.y, w = 0.09 + h * 0.3;
          for (int k = 0; k < 9; k++) { vec2 c = lampG(k); float da = max(abs(q.x - c.x) - 2.5, 0.0), dd = q.z - c.y; S += garL[k] * exp(-(da * da + dd * dd) * 1.7 / (w * w)) / (0.35 + h) * dt; }
          S += 0.07 * exp(-h * 1.1) * smoothstep(-20.5, -22.5, q.z) * dt; }
        L += vec3(0.86, 0.95, 1.1) * S * 0.075; }
      gl_FragColor = vec4(L, T); }`, { prof: V(null), invP: V(null), camM: V(null), luzM: V(null), sombra: V(null), sol: V(new THREE.Vector3()), cor: V(HAZE2), chao: V(0), usa: V(new THREE.Vector2()), tempo: agua.U.tempo, ...NUV, ...GAR });
  const mBaixa = passe(`uniform sampler2D t; uniform vec2 px; uniform float corte; void main(){ vec3 s = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1) * 2.0 - 1.0; vec3 c = min(texture2D(t, uv0 + o * px).rgb, vec3(12.0)); if (corte > 0.0) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(corte, corte * 1.5, m); } s += c; } gl_FragColor = vec4(s * 0.25, 1.0); }`, { t: V(null), px: V(new THREE.Vector2()), corte: V(0) });
  const mSobe = passe(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 s = texture2D(t, uv0).rgb * 4.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1) * 2.0 - 1.0; s += texture2D(t, uv0 + o * px).rgb * 1.0 + texture2D(t, uv0 + vec2(o.x * float(i < 2), o.x * float(i > 1)) * px).rgb * 2.0; } gl_FragColor = vec4(s / 16.0, 1.0); }`, { t: V(null), px: V(new THREE.Vector2()) }, );
  mSobe.blending = THREE.AdditiveBlending; mSobe.transparent = true;
  const mFim = passe(IGN + `uniform sampler2D cena, ao, neb, bri; uniform vec4 usa; uniform vec2 npx;
    vec3 grade(vec3 c){                                                  // em cor de tela, 0 a 1
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(c, c * c * (3.0 - 2.0 * c), 0.3);                                            // curva em S
      c += vec3(-0.02, 0.002, 0.03) * (1.0 - smoothstep(0.0, 0.5, l)); c *= mix(vec3(1.0), vec3(1.025, 1.005, 0.965), smoothstep(0.35, 0.9, l));    // sombras frias, luzes quentes
      float m = dot(c, vec3(0.2126, 0.7152, 0.0722)), s = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); c = mix(vec3(m), c, 1.0 + 0.2 * (1.0 - s));      // vibração: puxa mais quem tem pouca cor
      vec2 v = uv0 - 0.5; return clamp(c * (1.0 - 0.34 * smoothstep(0.18, 0.62, dot(v, v))), 0.0, 1.0); }
    void main(){ vec3 c = texture2D(cena, uv0).rgb; if (usa.x > 0.5) c *= texture2D(ao, uv0).r;
      if (usa.y > 0.5) { vec4 n = vec4(0.0); for (int i = 0; i < 4; i++) n += texture2D(neb, uv0 + (vec2(i & 1, i >> 1) - 0.5) * 2.0 * npx); n *= 0.25; c = c * n.a + n.rgb; }
      if (usa.z > 0.5) c += texture2D(bri, uv0).rgb * 0.55;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      if (usa.w > 0.5) gl_FragColor.rgb = grade(clamp(gl_FragColor.rgb, 0.0, 1.0));
      gl_FragColor.rgb += (ign(gl_FragCoord.xy) - 0.5) / 255.0; }`, { cena: V(null), ao: V(null), neb: V(null), bri: V(null), usa: V(new THREE.Vector4()), npx: V(new THREE.Vector2()) }, { toneMapped: true });
  const roda = (m, alvo, limpa = true) => { quad.material = m; renderer.setRenderTarget(alvo); const a = renderer.autoClear; renderer.autoClear = limpa; renderer.render(qs, qc); renderer.autoClear = a; };

  function alvos() {
    renderer.getDrawingBufferSize(tam); const w = tam.x, h = tam.y;
    if (R && R.w === w && R.h === h) return R;
    solta(); const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    R = { w, h, cena: rt(w, h, { depthBuffer: true, samples: 4, depthTexture: dt }), ao: rt(w / 2, h / 2), ao2: rt(w / 2, h / 2), neb: rt(w / 2, h / 2), refl: rt(w / 2, h / 2, { depthBuffer: true }), bri: [1, 2, 3, 4, 5].map(k => rt(w >> k, h >> k)) };
    return R;
  }
  function solta() { if (!R) return; for (const t of [R.cena, R.ao, R.ao2, R.neb, R.refl, ...R.bri]) { t.depthTexture?.dispose(); t.dispose(); } R = null; }

  // ---- reflexo: a mesma cena vista de baixo do espelho d'água mais próximo
  const corte = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)], cm = new THREE.PerspectiveCamera(), alvo = new THREE.Vector3(); let tAgua = -1;
  function reflexo(now) {
    if (agua.P && now - tAgua > 500) { tAgua = now; const A = agua.P, { x, z } = camera.position; let b = 260 ** 2, y = 0, ok = false; for (let i = 0; i < A.length; i += 3) { const d = (A[i] - x) ** 2 + (A[i + 2] - z) ** 2; if (d < b) { b = d; y = A[i + 1]; ok = true; } } agua.perto = ok; agua.y = y; }
    const y = agua.y, on = agua.perto && camera.position.y > y + 0.1; agua.U.reflOn.value = on ? 1 : 0; if (!on) return;
    camera.updateMatrixWorld(); camera.getWorldDirection(alvo).add(camera.position); alvo.y = 2 * y - alvo.y;
    cm.position.set(camera.position.x, 2 * y - camera.position.y, camera.position.z); cm.up.set(0, -1, 0); cm.lookAt(alvo); cm.near = camera.near; cm.far = camera.far; cm.projectionMatrix.copy(camera.projectionMatrix); cm.projectionMatrixInverse.copy(camera.projectionMatrixInverse); cm.updateMatrixWorld();
    agua.U.reflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cm.projectionMatrix).multiply(cm.matrixWorldInverse);
    const s = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; agua.malhas.forEach(m => m.visible = false); agua.U.refl.value = null;
    corte[0].constant = 0.05 - y; renderer.clippingPlanes = corte;                              // o que está abaixo do espelho não reflete
    renderer.setRenderTarget(R.refl); renderer.clear(); renderer.render(scene, cm); renderer.setRenderTarget(null); renderer.clippingPlanes = [];
    agua.malhas.forEach(m => m.visible = true); renderer.shadowMap.autoUpdate = s; agua.U.refl.value = R.refl.texture;
  }

  function desenha(now) {
    agua.U.tempo.value = now / 1000 % 3600;
    const tela = LISTA.some(([id, , , , , t]) => t && fx[id]);
    if (!tela) { renderer.render(scene, camera); return; }
    alvos(); if (fx.reflexo) reflexo(now);
    renderer.setRenderTarget(R.cena); renderer.render(scene, camera);
    const prof = R.cena.depthTexture, U = mFim.uniforms;
    if (fx.oclusao) {
      const u = mAO.uniforms; u.prof.value = prof; u.invP.value = camera.projectionMatrixInverse; u.P.value = camera.projectionMatrix; u.px.value.set(1 / R.w, 1 / R.h); roda(mAO, R.ao);
      mBorra.uniforms.t.value = R.ao.texture; mBorra.uniforms.dir.value.set(2 / R.w, 0); roda(mBorra, R.ao2); mBorra.uniforms.t.value = R.ao2.texture; mBorra.uniforms.dir.value.set(0, 2 / R.h); roda(mBorra, R.ao);
    }
    const ar = (fx.neblina || fx.volume) && !!sun.shadow.map;
    if (ar) {
      const u = mNeb.uniforms; u.prof.value = prof; u.invP.value = camera.projectionMatrixInverse; u.camM.value = camera.matrixWorld; u.luzM.value = sun.shadow.matrix; u.sombra.value = sun.shadow.map.texture;
      u.sol.value.copy(sun.position).sub(sun.target.position).normalize(); u.chao.value = sun.target.position.y - 1.5; u.usa.value.set(+fx.neblina, +fx.volume); roda(mNeb, R.neb);
    }
    if (fx.brilho) {
      let t = R.cena, L = R.bri; L.forEach((a, i) => { const u = mBaixa.uniforms; u.t.value = t.texture; u.px.value.set(0.5 / a.width, 0.5 / a.height); u.corte.value = i ? 0 : 2; roda(mBaixa, a); t = a; });
      for (let i = L.length - 1; i > 0; i--) { mSobe.uniforms.t.value = L[i].texture; mSobe.uniforms.px.value.set(1 / L[i].width, 1 / L[i].height); roda(mSobe, L[i - 1], false); }
    }
    U.cena.value = R.cena.texture; U.ao.value = R.ao.texture; U.neb.value = R.neb.texture; U.bri.value = R.bri[0].texture; U.usa.value.set(+fx.oclusao, +ar, +fx.brilho, +fx.grade); U.npx.value.set(1 / R.w, 1 / R.h);
    roda(mFim, null);
  }

  // ---- liga e desliga
  function aplica() {
    const K = { geral: 0, parede: 1, pista: 2, movel: 3, copa: 4, chao: 5 }, mat = LISTA.filter(([id, , , , d]) => d && fx[id]).map(l => l[4]);
    for (const [k, n] of Object.entries(K)) {
      const D = classes(k); for (const q in D) if (q.startsWith('SJC')) delete D[q];
      if (mat.length) { D.SJC_K = n; for (const d of mat) D[d] = ''; D.SJC_AMP = [0.55, 0.5, 0.7, 0, 0.7, 0.75][n].toFixed(2); D.SJC_REL = [0.028, 0.028, 0.045, 0, 0.1, 0.08][n].toFixed(3); }
    }
    const A = classes('agua'); delete A.SJC_REFLEXO; delete A.SJC_CAUSTICA; if (fx.reflexo) A.SJC_REFLEXO = ''; if (fx.causticas) A.SJC_CAUSTICA = '';
    const tela = LISTA.some(([id, , , , , t]) => t && fx[id]);
    ceuPasse.value = +tela; scene.fog.color.copy(tela ? HAZE2 : HAZE); if (!tela) solta();
    renderer.toneMapping = fx.aces ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping; renderer.toneMappingExposure = fx.aces ? 0.78 : 1;
    luzes.forEach(m => acende(m)); for (const m of TOONS) m.needsUpdate = true; mFim.needsUpdate = true;
    const m = fx.nitida ? Math.min(4096, renderer.capabilities.maxTextureSize) : 2048; if (sun.shadow.mapSize.x !== m) { sun.shadow.mapSize.set(m, m); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    sun.shadow.bias = fx.sombra ? -0.0005 : m > 2048 ? -0.00012 : -0.00025; sun.shadow.normalBias = m > 2048 ? 0.05 : 0.09;      // folga em proporção ao texel: maior que isso a sombra descola do pé
    localStorage.fx = JSON.stringify(Object.keys(fx).filter(id => fx[id])); localStorage.fxNao = JSON.stringify(PADRAO.filter(id => !fx[id]));
  }

  // ---- menu de pausa
  document.head.insertAdjacentHTML('beforeend', `<style>
    #pausa { position: fixed; inset: 0 auto 0 0; width: min(440px, 100vw); box-sizing: border-box; padding: 22px 24px; overflow: auto; display: none; color: #fff; background: rgba(14,20,28,.94); font-size: 14px; }
    #pausa h1 { margin: 0; font-size: 24px; } #pausa p { margin: 4px 0 14px; opacity: .8; }
    #pausa label { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; padding: 9px 0; border-top: 1px solid rgba(255,255,255,.12); cursor: pointer; }
    #pausa label:hover { background: rgba(255,255,255,.05); } #pausa b { font-weight: 600; } #pausa small { grid-column: 1; opacity: .75; font-size: 12.5px; }
    #pausa input { grid-row: 1 / 3; grid-column: 2; align-self: center; width: 20px; height: 20px; accent-color: #35b6ff; }
    #pausa button { font: inherit; color: #fff; background: #24506e; border: 0; border-radius: 6px; padding: 9px 14px; margin: 0 8px 14px 0; cursor: pointer; } #pausa button:hover { background: #2f6a92; }
    #pausa:focus { outline: none; } #pausa :focus-visible { outline: 2px solid #ffd27a; outline-offset: 2px; }</style>`);
  const el = document.createElement('div'); el.id = 'pausa'; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Jogo pausado');
  el.innerHTML = `<h1>Pausado</h1><p>Melhorias gráficas • <span id="fps"></span></p><button data-a="volta">Voltar ao jogo (P)</button><button data-a="tudo">Ligar tudo</button><button data-a="nada">Desligar tudo</button>` +
    LISTA.map(([id, n, d, p]) => `<label><b>${n}</b><input type="checkbox" data-id="${id}"><small>${d} • ${p}</small></label>`).join('');
  document.body.appendChild(el);
  const caixas = [...el.querySelectorAll('input')], mostra = () => caixas.forEach(c => c.checked = fx[c.dataset.id]); let aberto = false;
  function alterna(v = !aberto) { aberto = v; el.style.display = v ? 'block' : 'none'; if (v) { document.exitPointerLock(); mostra(); el.focus(); } else document.activeElement?.blur(); pausar(v); }
  function define(m) { Object.assign(fx, m); aplica(); mostra(); }
  el.addEventListener('change', e => define({ [e.target.dataset.id]: e.target.checked }));
  el.addEventListener('click', e => { const a = e.target.dataset?.a; if (a === 'volta') alterna(false); else if (a) define(Object.fromEntries(Object.keys(fx).map(k => [k, a === 'tudo']))); });
  let nq = 0, tq = performance.now(); const fps = el.querySelector('#fps');
  aplica();
  return { desenha: now => { desenha(now); nq++; if (now - tq > 500) { if (aberto) fps.textContent = `${Math.round(nq * 1000 / (now - tq))} quadros por segundo`; nq = 0; tq = now; } }, alterna, define, estado: fx, get aberto() { return aberto; } };
}
