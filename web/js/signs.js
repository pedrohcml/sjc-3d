// Placas de trânsito e letreiros de fachada de um chunk. Os textos de cada chunk são desenhados num atlas próprio,
// criado só quando o jogador está perto (world.update) e descartado ao se afastar.
// Registro: [x, y, z, ang, w, h, tipo, texto, estilo]; tipos: 0 loja, 1 placa de rua, 2 PARE, 3 sentido obrigatório,
// 4 velocidade, 5 nome de prédio. ang = rumo da normal (0/2/4/5) ou do eixo da placa (1/3), atan2(x, z).
import * as THREE from './three.js';
import { toon } from './materials.js';

const ROW = 64, AW = 2048, MAXH = 4096;
const POLE = new THREE.CylinderGeometry(0.035, 0.035, 1, 6).translate(0, 0.5, 0);
POLE.userData.own = false;
const poleMat = toon({ color: 0x8c8f92 });
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

function fitText(ctx, text, maxW, size, weight = 'bold') {
  let s = size;
  do { ctx.font = `${weight} ${s}px Arial, Helvetica, sans-serif`; } while (ctx.measureText(text).width > maxW && --s > 10);
}

function draw(ctx, x, y, w, kind, text, sty) {
  const h = ROW, cx = x + w / 2, cy = y + h / 2;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (kind === 2) {                                   // PARE: octógono vermelho
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; ctx.lineTo(cx + Math.cos(a) * 31, cy + Math.sin(a) * 31); }
    ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.save(); ctx.translate(cx, cy); ctx.scale(0.86, 0.86); ctx.translate(-cx, -cy);
    ctx.fillStyle = '#c1121f'; ctx.fill(); ctx.restore();
    ctx.fillStyle = '#fff'; fitText(ctx, 'PARE', 46, 20); ctx.fillText('PARE', cx, cy + 1);
  } else if (kind === 4) {                            // velocidade máxima
    ctx.beginPath(); ctx.arc(cx, cy, 31, 0, 7); ctx.fillStyle = '#c1121f'; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, 24, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.fillStyle = '#111'; fitText(ctx, text, 36, 24); ctx.fillText(text, cx, cy + 1);
    ctx.font = 'bold 8px Arial'; ctx.fillText('km/h', cx, cy + 16);
  } else if (kind === 3) {                            // sentido obrigatório: seta branca em fundo azul
    ctx.fillStyle = '#1d4f9c'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
    ctx.fillStyle = '#fff'; ctx.beginPath();
    ctx.moveTo(x + 16, cy - 7); ctx.lineTo(x + w - 46, cy - 7); ctx.lineTo(x + w - 46, cy - 18); ctx.lineTo(x + w - 14, cy);
    ctx.lineTo(x + w - 46, cy + 18); ctx.lineTo(x + w - 46, cy + 7); ctx.lineTo(x + 16, cy + 7); ctx.fill();
  } else if (kind === 1) {                            // placa azul com nome da rua
    ctx.fillStyle = '#1d4f9c'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
    ctx.fillStyle = '#fff'; fitText(ctx, text, w - 20, 34); ctx.fillText(text, cx, cy + 1);
  } else if (kind === 7) {                            // toldo: lona listrada na cor do Street View
    ctx.fillStyle = hex(sty[text[1]]?.[0] ?? 0x2b5c3a); ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; for (let i = 0; i < w; i += 24) ctx.fillRect(x + i, y, 12, h);
  } else if (kind === 6) {                            // verso cinza das placas
    ctx.fillStyle = '#9a9da0'; ctx.fillRect(x, y, w, h);
  } else {                                            // letreiro de loja / nome do prédio
    const [bg, fg] = sty[text[1]] || [0x222222, 0xffffff];
    if (bg >= 0) { ctx.fillStyle = hex(bg); ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x, y + h - 5, w, 5); }     // -1: letra pintada direto na faixa
    ctx.fillStyle = hex(fg); fitText(ctx, text[0], w - 18, kind === 5 ? 30 : 40, kind === 5 ? '600' : 'bold');
    ctx.fillText(text[0], cx, cy);
  }
}

export function buildSigns(list, sty, heightAt) {
  // 1) atlas: uma célula por (tipo, texto, estilo) distinto, empacotadas em prateleiras
  const cells = new Map(), canvas = document.createElement('canvas');
  const want = [[6, '', 0, 1]].concat(list.map(s => [s[6], s[7], s[8], s[4] / s[5]]));
  let x = 0, y = 0;
  const pos = [];
  for (const [kind, text, style, aspect] of want) {
    const key = `${kind}|${text}|${style}`;
    if (cells.has(key)) continue;
    const w = kind === 2 || kind === 4 || kind === 6 ? ROW : Math.min(AW, Math.round(ROW * aspect));
    if (x + w > AW) { x = 0; y += ROW; }
    if (y + ROW > MAXH) break;                         // atlas cheio: o resto fica sem letreiro
    cells.set(key, [x, y, w]); pos.push([key, kind, kind === 0 || kind === 5 || kind === 7 ? [text, style] : text]);
    x += w;
  }
  canvas.width = AW; canvas.height = y + ROW;
  const ctx = canvas.getContext('2d');
  for (const [key, kind, text] of pos) { const [cx, cy, w] = cells.get(key); draw(ctx, cx, cy, w, kind, text, sty); }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const H = canvas.height, uv = (key) => { const [cx, cy, w] = cells.get(key); return [cx / AW, 1 - (cy + ROW) / H, (cx + w) / AW, 1 - cy / H]; };

  // 2) quadros: centro, eixo horizontal da imagem (direita de quem olha), normal da face
  const P = [], U = [], I = [];
  const quad = (x, y, z, ux, uz, nx, nz, w, h, [u0, v0, u1, v1]) => {
    const n = P.length / 3, ox = x + nx * 0.012, oz = z + nz * 0.012, hw = w / 2, hh = h / 2;
    P.push(ox - ux * hw, y - hh, oz - uz * hw, ox + ux * hw, y - hh, oz + uz * hw, ox + ux * hw, y + hh, oz + uz * hw, ox - ux * hw, y + hh, oz - uz * hw);
    U.push(u0, v0, u1, v0, u1, v1, u0, v1);
    I.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const back = uv('6||0'), poles = new Map();
  for (const [x, y, z, ang, w, h, kind, text, style] of list) {
    const key = `${kind}|${text}|${style}`;
    if (!cells.has(key)) continue;
    const r = uv(key), s = Math.sin(ang), c = Math.cos(ang);
    if (kind === 7) {                                 // toldo inclinado: borda alta na parede, avança h e desce
      const ux = c, uz = -s, hw = w / 2, n = P.length / 3, [u0, v0, u1, v1] = r;
      const bx = x + s * h, bz = z + c * h, by = y - h * 0.45;
      P.push(x - ux * hw, y, z - uz * hw, x + ux * hw, y, z + uz * hw, bx + ux * hw, by, bz + uz * hw, bx - ux * hw, by, bz - uz * hw);
      U.push(u0, v1, u1, v1, u1, v0, u0, v0);
      I.push(n, n + 1, n + 2, n, n + 2, n + 3, n, n + 2, n + 1, n, n + 3, n + 2);
      continue;
    }
    if (kind === 1 || kind === 3) {                   // placa em pé ao longo da rua, legível dos dois lados
      quad(x, y, z, s, c, -c, s, w, h, r);
      quad(x, y, z, kind === 1 ? -s : s, kind === 1 ? -c : c, c, -s, w, h, r);
    } else {                                          // face voltada para o rumo 'ang'
      quad(x, y, z, c, -s, s, c, w, h, r);
      if (kind === 2 || kind === 4) quad(x, y, z, -c, s, -s, -c, w * 0.98, h * 0.98, back);
    }
    if (kind >= 1 && kind <= 4) {
      const px = kind === 2 || kind === 4 ? x - s * 0.05 : x, pz = kind === 2 || kind === 4 ? z - c * 0.05 : z;
      const pk = `${Math.round(px * 5)}_${Math.round(pz * 5)}`;
      poles.set(pk, [px, pz, Math.max(poles.get(pk)?.[2] ?? 0, y + h / 2)]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, color: 0xe4e4e4 });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(g, mat));
  if (poles.size) {
    const im = new THREE.InstancedMesh(POLE, poleMat, poles.size), m = new THREE.Matrix4();
    let i = 0;
    for (const [px, pz, top] of poles.values()) {
      const b = heightAt(px, pz);
      im.setMatrixAt(i++, m.makeScale(1, Math.max(0.5, top - b), 1).setPosition(px, b, pz));
    }
    im.castShadow = true;
    group.add(im);
  }
  group.userData.free = () => { g.dispose(); mat.dispose(); tex.dispose(); group.children[1]?.dispose(); };
  return group;
}
