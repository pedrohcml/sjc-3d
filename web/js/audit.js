// auditor de vãos (só desenvolvimento): (await import('/js/audit.js')).audit(window.__game, i, j)
// anda da borda de cada ponte/aterro para fora; degrau > 1 m sem muro/defensa antes dele = vão
const C = 2;
export async function audit(g, i, j) {
  const w = g.world, m = w.meta, x0 = m.gx0 + i * m.ch, z0 = m.gz0 + j * m.ch, keys = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) keys.push(`${i + a}_${j + b}`);
  g.teleport(x0 + m.ch / 2, z0 + m.ch / 2);
  w.update(x0 + m.ch / 2, z0 + m.ch / 2);                                // solta as distantes (painel oculto: o laço do jogo quase para)
  await Promise.all(keys.filter(k => w.hasContent.has(k) && !w.loaded.has(k) && !w.pending.has(k)).map(k => w.loadChunk(k, ...k.split('_').map(Number))));
  for (let q = 0; q < 100 && keys.some(k => w.pending.has(k)); q++) await new Promise(r => setTimeout(r, 50));
  const me = w.loaded.get(`${i}_${j}`); if (!me) return null;
  const G = new Map(), put = (a, b, t) => { const k = a * 100003 + b; let l = G.get(k); if (!l) G.set(k, l = []); l.push(t); };
  for (const k of keys) w.loaded.get(k)?.group.traverse(o => {
    const A = o.geometry?.attributes; if (!o.isMesh || o.isInstancedMesh || !A.kind) return;
    o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements, P = A.position.array, I = o.geometry.index?.array, KA = A.kind.array, n = I ? I.length : A.position.count;
    for (let q = 0; q < n; q += 3) {
      const t = []; for (let s = 0; s < 3; s++) { const v = (I ? I[q + s] : q + s) * 3; t.push(P[v] + e[12], P[v + 1] + e[13], P[v + 2] + e[14]); }
      t.push(KA[I ? I[q] : q] % 50 | 0);
      const a0 = Math.min(t[0], t[3], t[6]), a1 = Math.max(t[0], t[3], t[6]), b0 = Math.min(t[2], t[5], t[8]), b1 = Math.max(t[2], t[5], t[8]);
      if (a1 < x0 - 12 || a0 > x0 + m.ch + 12 || b1 < z0 - 12 || b0 > z0 + m.ch + 12) continue;
      for (let a = Math.floor(a0 / C); a <= Math.floor(a1 / C); a++) for (let b = Math.floor(b0 / C); b <= Math.floor(b1 / C); b++) put(a, b, t);
    } });
  const cell = (x, z) => G.get(Math.floor(x / C) * 100003 + Math.floor(z / C)) || [];
  let fk;
  const floor = (x, z, y) => { let f = w.height(x, z); fk = 'T';
    for (const t of cell(x, z)) { const d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]); if (Math.abs(d) < 1e-6) continue;
      const u = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d, v = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d, s = 1 - u - v;
      if (u < -1e-3 || v < -1e-3 || s < -1e-3) continue;
      const h = u * t[1] + v * t[4] + s * t[7]; if (h < y + 0.9 && h > f) { f = h; fk = t[9]; } }
    return f; };
  const hit = (x, y, z, dx, dz, L) => {                               // raio horizontal curto
    const seen = new Set();
    for (let s = 0; s <= L + 0.5; s += 0.5) for (const t of cell(x + dx * s, z + dz * s)) { if (seen.has(t)) continue; seen.add(t);
      const e1 = [t[3] - t[0], t[4] - t[1], t[5] - t[2]], e2 = [t[6] - t[0], t[7] - t[1], t[8] - t[2]];
      const p = [-dz * e2[1], dz * e2[0] - dx * e2[2], dx * e2[1]], D = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (Math.abs(D) < 1e-9) continue;
      const T = [x - t[0], y - t[1], z - t[2]], u = (T[0] * p[0] + T[1] * p[1] + T[2] * p[2]) / D; if (u < 0 || u > 1) continue;
      const q = [T[1] * e1[2] - T[2] * e1[1], T[2] * e1[0] - T[0] * e1[2], T[0] * e1[1] - T[1] * e1[0]], v = (dx * q[0] + dz * q[2]) / D; if (v < 0 || u + v > 1) continue;
      const r = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / D; if (r >= 0 && r <= L) return t[9] || 1; }
    return false; };
  const bad = []; let tested = 0;
  const X = globalThis.__X ||= [];                                     // obstáculo atravessando pista de carro (a mais de 1 m da borda): [chunk, registro, recuo, x, z, y, tipo]
  me.mini.forEach(([cls, W, fl, , q], id) => { if (!(cls <= 8 || cls === 15)) return;
    for (let k = 0; k + 5 < q.length; k += 3) { const dx = q[k + 3] - q[k], dz = q[k + 5] - q[k + 2], L = Math.hypot(dx, dz); if (L < 0.2) continue;
      for (let o = -(W / 2 - 1); o <= W / 2 - 1 + 1e-6; o += Math.max(0.8, (W - 2) / 8)) for (let s = 0; s < L; s += 2) { const f = s / L, l = Math.min(2, L - s), x = q[k] + dx * f + dz / L * o, z = q[k + 2] + dz * f - dx / L * o, y = q[k + 1] + (q[k + 4] - q[k + 1]) * f;
        const h = hit(x, y + 0.45, z, dx / L, dz / L, l); if (h) X.push([`${i}_${j}`, id, +o.toFixed(1), Math.round(x), Math.round(z), +y.toFixed(1), h]); } } });
  me.mini.forEach((r, id) => {
    const [cls, W, fl, , q] = r; if (!(cls <= 8 || cls === 15) || !(fl & 5 || r[6])) return;
    for (let k = 0; k + 5 < q.length; k += 3) {
      const dx = q[k + 3] - q[k], dz = q[k + 5] - q[k + 2], L = Math.hypot(dx, dz); if (L < 0.2) continue;
      for (let s = 0.25; s < L; s += 0.5) for (const sd of [1, -1]) {
        const f = s / L, nx = dz / L * sd, nz = -dx / L * sd, y = q[k + 1] + (q[k + 4] - q[k + 1]) * f, ox = q[k] + dx * f, oz = q[k + 2] + dz * f, a = W / 2 - 0.4;
        let prev = floor(ox + nx * a, oz + nz * a, y); tested++;
        if (Math.abs(prev - y) > 0.7) continue;
        for (let o = a + 0.25; o < W / 2 + 5; o += 0.25) {
          const h = floor(ox + nx * o, oz + nz * o, y);
          if (prev - h > 1) {
            const sx = ox + nx * (a - 0.3), sz = oz + nz * (a - 0.3), l = o - a + 0.8;
            if (![0.15, 0.4, 0.6, 0.75].some(e => hit(sx, y + e, sz, nx, nz, l)) && ![0.3, 0.6].every(e => hit(ox + nx * (o + 0.4), h + (prev - h) * e, oz + nz * (o + 0.4), -nx, -nz, o + 0.8 - a))) bad.push([id, sd, +(ox + nx * o).toFixed(1), +(oz + nz * o).toFixed(1), +(prev - h).toFixed(1), +y.toFixed(1), () => { const c = []; for (let u = a; u < W / 2 + 7; u += 0.5) { const v = floor(ox + nx * u, oz + nz * u, y); c.push((v - y).toFixed(1) + ':' + fk); } return r[1] + '/' + r[2] + ' ' + (u => u ? u[0] : '-')(r[6]) + ' ' + c.join(' '); }]);
            break;
          }
          if (h < y - 1.2) break;                                       // já desceu por talude
          prev = h;
        } } } });
  const runs = [];                                                     // junta amostras vizinhas
  for (const b of bad) { const r = runs.find(r => r.id === b[0] && r.sd === b[1] && Math.hypot(r.x1 - b[2], r.z1 - b[3]) < 1.6);
    if (r) { r.x1 = b[2]; r.z1 = b[3]; r.n++; r.drop = Math.max(r.drop, b[4]); } else runs.push({ id: b[0], sd: b[1], x: b[2], z: b[3], x1: b[2], z1: b[3], y: b[5], drop: b[4], n: 1, p: b[6]() }); }
  return { tested, runs };
}

export async function auditAll(g, only) {
  const A = window.__A = { done: 0, total: 0, res: [], err: [] }, s = k => k.split('_').map(Number); let L = only;
  if (!L) { L = []; for (const k of g.world.hasContent) { const d = await (await fetch('data/chunks/' + k + '.json')).json(); if ((d.r || []).some(r => (r[0] <= 8 || r[0] === 15) && r[2] & 5)) L.push(k); } }
  L.sort((a, b) => s(a)[0] - s(b)[0] || (s(a)[0] % 2 ? -1 : 1) * (s(a)[1] - s(b)[1])); A.total = L.length;
  for (const k of L) { try { const r = await audit(g, ...s(k)); if (r) for (const u of r.runs) A.res.push({ c: k, ...u }); else A.err.push(k); } catch (e) { A.err.push(k + e); } A.done++; }
  A.end = 1;
}
export const sum = (n = 20, p = 90) => { const A = window.__A, h = {}; for (const r of A.res) { const k = (r.drop > 3 ? '>3m' : r.drop > 1.6 ? '1.6-3m' : '<1.6m') + (r.n >= 4 ? ' longo' : r.n >= 2 ? ' curto' : ' ponto'); h[k] = (h[k] || 0) + 1; }
  return JSON.stringify([A.done, A.total, A.err, h]) + '\n' + A.res.filter(r => r.drop > 1.6).sort((a, b) => b.n * b.drop - a.n * a.drop).slice(0, n).map(r => [r.c, r.id, r.sd, r.x, r.z, r.y, 'd' + r.drop, 'n' + r.n, r.p.slice(0, p)].join(' ')).join('\n'); };
