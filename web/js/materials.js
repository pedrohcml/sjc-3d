// Materiais procedurais: fachadas (janelas, vitrines, grades, telhas) e asfalto com faixas.
import * as THREE from 'three';

function inject(mat, decl, vert, frag) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${decl.replaceAll('varying', 'varying').replace(/^/, 'attribute vec2 fac; attribute float kind;\n')}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vert}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${decl}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${frag}`);
  };
  mat.customProgramCacheKey = () => frag;   // sem isso o three reusa o mesmo programa entre materiais
  return mat;
}

const HASH = `float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 shopFront(vec3 c, vec2 m, float fy){ if (fy > 0.08 && fy < 0.82 && fract(m.x / 4.5) > 0.06 && fract(m.x / 4.5) < 0.94) c = h21(vec2(floor(m.x / 4.5), 3.0)) > 0.5 ? vec3(0.55, 0.58, 0.6) * (0.85 + 0.15 * step(0.5, fract(m.y * 8.0))) : vec3(0.16, 0.2, 0.24); return c; }`;

export function buildingMaterial() {
  return inject(new THREE.MeshLambertMaterial({ vertexColors: true }),
    `varying vec2 vFac; varying float vKind; ${HASH}`,
    `vFac = fac; vKind = kind;`,
    `{
      vec3 c = diffuseColor.rgb;
      int k = int(vKind + 0.5);
      vec2 m = vFac;
      float sdAll = floor(fract(vKind + 0.0001) * 1000.0 + 0.5);
      int tr = int(sdAll / 100.0);                                         // térreo/fachada (overrides.json)
      float fy = fract(m.y / 3.0), fl = floor(m.y / 3.0);
      if (k == 8) {                       // muro de reboco
        c *= 0.9 + 0.1 * h21(floor(m / vec2(0.6, 0.3)));
      } else if (k == 9) {                // grade: mureta + barras verticais (o resto é vazado)
        if (m.y > 0.45 && fract(m.x / 0.13) > 0.22) discard;
        if (m.y <= 0.45) c = vec3(0.78, 0.76, 0.72);
      } else if (tr == 2 && k < 6) {      // pele de vidro: caixilhos a cada 1,5 m e laje por andar
        float fx = fract(m.x / 1.5);
        c = mix(c * 0.55, vec3(0.55, 0.68, 0.78), 0.25 + 0.25 * h21(vec2(floor(m.x / 1.5), fl)));
        if (fx < 0.04 || fy < 0.06) c = vec3(0.72, 0.74, 0.76);
      } else if (k == 7) {                       // telha cerâmica: fiadas + canais
        float row = fract(m.y / 0.35), col = fract(m.x / 0.22 + step(0.5, fract(m.y / 0.7)) * 0.5);
        c *= 0.82 + 0.18 * smoothstep(0.0, 0.25, row) * (0.85 + 0.15 * sin(col * 6.283));
        c *= 0.9 + 0.2 * h21(floor(m / vec2(0.22, 0.35)));
      } else if (k == 6) {                // laje: manchas
        c *= 0.85 + 0.15 * h21(floor(m / 2.0));
      } else if (k == 3) {                // galpão: telha metálica ondulada + faixa de janelas no alto
        c *= 0.88 + 0.12 * sin(m.x * 9.0);
        if (fract(m.y / 6.0) > 0.78 && fract(m.x / 5.0) > 0.1) c = mix(c, vec3(0.25, 0.3, 0.33), 0.8);
      } else if (k == 1) {                // torre residencial (ref. Av. Nove de Julho)
        float sd = mod(sdAll, 100.0);
        float fx = fract(m.x / 3.4);
        vec3 acc = sd < 25.0 ? vec3(0.23, 0.42, 0.71) : sd < 50.0 ? vec3(0.66, 0.35, 0.24) : sd < 75.0 ? vec3(0.49, 0.52, 0.55) : vec3(0.82, 0.55, 0.43);
        bool stripe = mod(sd, 3.0) < 1.0 && fract(m.x / 17.0) < 0.17;
        if (stripe) c = acc;
        if (m.y < 3.5 && tr == 1) {
          c = shopFront(c, m, fy);
        } else if (m.y < 3.5) {                                                    // térreo: pilotis/garagem
          c = vec3(0.55, 0.55, 0.53);
          if (fract(m.x / 5.5) < 0.1) c = vec3(0.86);
        } else if (fy > 0.3 && fy < 0.82 && fx > 0.1 && fx < 0.9) {
          float wx = (fx - 0.1) / 0.8;
          if (wx < 0.55) c = mix(vec3(0.13, 0.17, 0.21), vec3(0.3, 0.38, 0.45), h21(vec2(floor(m.x / 3.4), fl)));
          else c = vec3(0.8, 0.79, 0.75) * (0.85 + 0.15 * step(0.5, fract(m.y * 7.0)));   // veneziana
          if (abs(wx - 0.55) < 0.02) c = vec3(0.85);                       // caixilho
        } else if (fy < 0.07) {
          c *= 0.88;                                                         // laje/peitoril
        }
      } else if (k != 4) {
        float bay = k == 0 ? 3.6 : 3.2;
        float fx = fract(m.x / bay);
        float cellR = h21(vec2(floor(m.x / bay), fl));
        bool shop = (k == 2 || tr == 1) && m.y < 3.6;
        bool win = fx > 0.28 && fx < 0.72 && fy > 0.32 && fy < 0.78;
        if (k == 0 && m.y < 3.0 && fx > 0.05 && fx < 0.2 && fy < 0.72) {   // porta
          c = vec3(0.42, 0.3, 0.2);
        } else if (shop) {                                                 // vitrine / porta de aço
          if (fy > 0.08 && fy < 0.82 && fract(m.x / 4.5) > 0.06 && fract(m.x / 4.5) < 0.94)
            c = cellR > 0.5 ? vec3(0.55, 0.58, 0.6) * (0.85 + 0.15 * step(0.5, fract(m.y * 8.0))) : vec3(0.16, 0.2, 0.24);
          if (fy > 0.84) c = mix(c, vec3(h21(vec2(floor(m.x / 9.0), 1.0)), 0.3, 0.2), 0.5);  // letreiro
        } else if (win) {
          vec3 glass = mix(vec3(0.14, 0.18, 0.22), vec3(0.32, 0.4, 0.48), cellR);
          if (k == 0) {                                                    // grade na janela das casas
            float bar = step(0.85, fract((fx - 0.28) / 0.44 * 5.0));
            glass = mix(glass, vec3(0.12), bar);
          }
          c = glass;
        } else if (k == 1 && fy < 0.08) {
          c *= 0.8;                                                        // laje de cada andar
        }
      }
      if (tr == 3 && k < 6 && m.y < 2.8 && fract(m.x / 3.2) > 0.08 && fract(m.x / 3.2) < 0.92)
        c = vec3(0.62, 0.63, 0.64) * (0.85 + 0.15 * step(0.5, fract(m.y * 8.0)));   // portão de garagem
      if (tr == 4 && k < 6 && m.y < 3.2) c = fract(m.x / 5.0) < 0.12 ? vec3(0.85) : vec3(0.22, 0.22, 0.24);   // pilotis
      if (k < 6 && m.y < 0.4) c *= 0.75;                                   // barrado sujo
      diffuseColor.rgb = c;
    }`);
}

// dupla face sem verso preto: no verso a normal só inverte se não ficar apontando para baixo (face vista por trás continua iluminada)
export function upLit(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => { prev && prev.call(mat, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if (!gl_FrontFacing && dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) < 0.0) normal = -normal;'); };
  return mat;
}

export function roadMaterial() {
  const m = inject(new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide }),   // dupla face: talude/muro/aterro nunca ficam transparentes por trás
    `varying vec2 vFac; varying float vKind; varying float vW; ${HASH}`,
    `vFac = fac; vKind = kind; vW = width;`,
    `{
      int k = int(vKind + 0.5);
      // dupla face só no que fecha aterro (talude, piso do bico, face verde, tampa/cabeceira); o resto como sempre, sem verso
      // (muro e lateral coincidentes piscavam com o verso)
      if (!gl_FrontFacing && k != 24 && k != 25 && k != 26 && k != 27) discard;
      bool oneway = k >= 50 && k < 100;
      if (oneway) k -= 50;
      float x = vFac.x, a = vFac.y, wx = x * vW;
      vec3 c = vec3(0.23, 0.235, 0.24) * (0.9 + 0.1 * h21(floor(vec2(wx, a) * 2.0)));
      if (k >= 9 && k <= 14 && k != 13) c = vec3(0.62, 0.6, 0.56);          // calçadão/passeio
      if (k == 12 || k == 13) c = vec3(0.52, 0.44, 0.34);                   // trilha/terra
      if (k == 16) {                                                         // trilho: brita + 2 trilhos
        c = vec3(0.4, 0.37, 0.33) * (0.85 + 0.15 * h21(floor(vec2(wx, a) * 6.0)));
        if (fract(a / 0.6) < 0.3 && abs(x - 0.5) < 0.32) c = vec3(0.3, 0.24, 0.18);
        if (abs(abs(wx - vW * 0.5) - 0.72) < 0.05) c = vec3(0.55);
      }
      if (k == 20) {                                                         // calçada: placas de concreto + guia
        c = vec3(0.64, 0.62, 0.58) * (0.9 + 0.1 * h21(floor(vec2(wx, a) / 0.9)));
        if (fract(wx / 0.9) < 0.04 || fract(a / 0.9) < 0.04) c *= 0.82;
        if (x < 0.07) c = vec3(0.78, 0.77, 0.74);
      }
      if (k == 21) {                                                         // calçada contínua: placas em coordenadas do mundo
        c = vec3(0.64, 0.62, 0.58) * (0.9 + 0.1 * h21(floor(vFac / 0.9)));
        if (fract(vFac.x / 0.9) < 0.04 || fract(vFac.y / 0.9) < 0.04) c *= 0.82;
      }
      if (k == 22 || k == 27) c = vec3(0.74, 0.73, 0.7);                   // 27: tampa/cabeceira de aterro (dupla face)
      if (k == 26) c = vec3(0.2, 0.42, 0.28) * (0.88 + 0.12 * step(0.5, fract(vFac.x / 0.6)));   // face do viaduto pintada de verde, nervurada (Ricci)
      if (k == 24) c = vec3(0.2, 0.27, 0.09) * (0.9 + 0.1 * h21(floor(vec2(wx, a) * 0.5)));   // talude de grama
      if (k == 23) c = vec3(0.46, 0.5, 0.52);                               // gradil metálico de passarela                              // meio-fio / borda da calçada
      if (k == 11) {                                                         // ciclovia vermelha com bordas brancas
        c = vec3(0.55, 0.2, 0.17) * (0.92 + 0.08 * h21(floor(vec2(wx, a) * 3.0)));
        if (wx < 0.12 || wx > vW - 0.12) c = vec3(0.88);
      }
      float dash = step(0.5, fract(a / 9.0));
      if (k <= 1) {                                                          // rodovia
        if (wx < 0.35 || wx > vW - 0.35) c = mix(c, vec3(0.9), step(0.15, min(wx, vW - wx)) );
        float lanes = max(1.0, floor(vW / 3.5 + 0.5)), lx = fract(x * lanes);
        if (lanes > 1.0 && (lx < 0.012 || lx > 0.988) && x > 0.05 && x < 0.95) c = mix(c, vec3(0.9), dash);
      } else if (k <= 4 && oneway) {                                         // mão única: faixas brancas tracejadas
        float lanes = max(1.0, floor(vW / 3.3 + 0.5)), lx = fract(x * lanes);
        if (lanes > 1.0 && (lx < 0.012 || lx > 0.988) && x > 0.05 && x < 0.95) c = mix(c, vec3(0.88), dash);
      } else if (k <= 4) {                                                   // mão dupla: eixo amarelo
        if (abs(wx - vW * 0.5) < 0.08) c = mix(c, vec3(0.85, 0.7, 0.15), k <= 2 ? 1.0 : dash);
      }
      if (k <= 8 && (wx < 0.25 || wx > vW - 0.25)) c *= 1.35;               // meio-fio
      diffuseColor.rgb = c;
    }`);
  // atributo extra só no shader de ruas
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { prev(s); s.vertexShader = s.vertexShader.replace('attribute float kind;', 'attribute float kind; attribute float width;'); };
  return upLit(m);
}
