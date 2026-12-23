// Monta os quarteirões fora da página: o jogo não para enquanto a geometria é calculada.
import { World } from './world.js';
import { loadSignals } from './markings.js';
import { pack } from './pack.js';

const w = new World(), kept = new Map(), ready = loadSignals();         // kept: o que a pintura e os detalhes pedem depois
for (const id of ['groundMat', 'bMat', 'rMat', 'cMat', 'bDepth']) w[id] = { userData: { sid: id } };
onmessage = async ({ data: { id, op, k, i, j, init } }) => {
  if (op === 'init') { Object.assign(w, init); return; }
  if (op === 'drop') { kept.delete(k); return; }
  try {
    await ready;
    let out;
    if (op === 'chunk') { const { keep, ...c } = await w.build(k, i, j); kept.set(k, keep); out = c; }
    else out = { group: w[op](kept.get(k)) };                            // 'marks' ou 'details'
    const move = []; out.group = pack(out.group, move);
    postMessage({ id, out }, move);
  } catch (e) { postMessage({ id, err: `${op} ${k}: ${e.stack || e}` }); }
};
