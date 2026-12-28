// Medidas da garagem do Tauste e o recorte do prédio (separado de garagem.js porque também roda no worker do mapa).
// Coordenadas locais: a = metros à direita do meio da fachada (olhando para ela), d = para fora (dentro é negativo).
export const X0 = -2950.84, Z0 = 1088.31, BASE = 597.74, NX = -0.9848, NZ = -0.1736, A0 = 12.6, A1 = 43.2, FD = -30, E0 = 13.2, E1 = 28.95;
export const mundo = (a, d) => [X0 + NZ * a + NX * d, Z0 - NX * a + NZ * d], local = (x, z) => [(x - X0) * NZ - (z - Z0) * NX, (x - X0) * NX + (z - Z0) * NZ];

/** Abre a boca da garagem no prédio do Tauste: o contorno ganha a reentrância e o andar de cima vira um bloco apoiado nela. */
export function recorta(list) {
  const i = list.findIndex(b => b[1] === BASE && b[2] === 12.6 && Math.hypot(b[5][0] + 2943.24, b[5][1] - 1045.21) < 1); if (i < 0) return list;
  const b = list[i], r = L => L.flatMap(([a, d]) => mundo(a, d)), boca = [[E0, 0], [E0, -0.35], [A0, -0.35], [A0, FD], [A1, FD], [A1, -0.35], [E1, -0.35], [E1, 0]];
  const casca = [...b]; casca[5] = [...b[5].slice(0, 2), ...r(boca), ...b[5].slice(2)]; const cima = [b[0], BASE + 4.6, b[2] - 4.6, 0, b[4], r(boca.toReversed()), b[6], -0.01]; return [...list.slice(0, i), casca, cima, ...list.slice(i + 1)];
}
