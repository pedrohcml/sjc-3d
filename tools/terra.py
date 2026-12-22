# terreno por cima do asfalto, na largura toda da pista.  terra.py web/data
import json, glob, numpy as np, sys
def amostra(q, w, passo=2.0):
    """pontos (x, z, y) cobrindo o leito: q = [(x, y, z)], largura w"""
    q = np.asarray(q, float); o = []
    for a, b in zip(q[:-1], q[1:]):
        d = b[[0, 2]] - a[[0, 2]]; L = np.hypot(*d)
        if L < 0.05: continue
        n = np.array([d[1], -d[0]]) / L
        t = np.linspace(0, 1, int(L / passo) + 2); s = np.linspace(-w / 2, w / 2, int(w / passo) + 2)
        T, S = [g.ravel() for g in np.meshgrid(t, s)]
        o.append(np.c_[a[0] + d[0] * T + n[0] * S, a[2] + d[1] * T + n[1] * S, a[1] + (b[1] - a[1]) * T])
    return np.concatenate(o) if o else np.zeros((0, 3))
def malha(H, m, P):
    """por ponto, os nós e pesos do triângulo desenhado pelo cliente (gridIndex: a-c-b, b-c-d)"""
    fx = np.clip((P[:, 0] - m['gx0']) / m['cell'], 0, m['nx'] - 1.001); fz = np.clip((P[:, 1] - m['gz0']) / m['cell'], 0, m['nz'] - 1.001)
    i, j = fx.astype(int), fz.astype(int); u, v = fx - i, fz - j; a = j * m['nx'] + i; t = u + v <= 1
    k = np.stack([np.where(t, a, a + m['nx'] + 1), a + 1, a + m['nx']], 1)
    return k, np.where(t[:, None], np.stack([1 - u - v, u, v], 1), np.stack([u + v - 1, 1 - v, 1 - u], 1))
def baixa(H, m, P, folga=0.12, teto=3.0):
    """baixa os nós de H (1D, no lugar) até a malha ficar folga abaixo de P; mais de teto acima é túnel/passagem: não mexe"""
    k, w = malha(H, m, P); g = (H[k] * w).sum(1) - P[:, 2] + folga; s = (g > 0) & (g < teto); H0 = H.copy()
    near = (H[k] * w).sum(1) - P[:, 2] < teto; k, w, y = k[near], w[near], P[near, 2] - folga; q = (w ** 2).sum(1)
    for _ in range(200):
        g = (H[k] * w).sum(1) - y; b = g > 0.005
        if not b.any(): break
        k, w, y, q, g = k[b], w[b], y[b], q[b], g[b]                     # o terreno só desce: ponto resolvido não volta
        d = np.zeros_like(H); np.maximum.at(d, k, (g / q)[:, None] * w); H -= d
    return int((H < H0 - 0.02).sum())
def chao(W):
    """altura do terreno em (x, z) lida do mapa pronto"""
    m = json.load(open(f'{W}/meta.json', encoding='utf-8')); H = np.fromfile(f'{W}/height.bin', '<u2').astype(np.float32) * m['hscale'] + m['hmin']
    def f(x, z): k, w = malha(H, m, np.c_[np.atleast_1d(x), np.atleast_1d(z)]); return (H[k] * w).sum(1) if np.ndim(x) else float((H[k] * w).sum())
    return f
if __name__ == '__main__':
    W = sys.argv[1]; m = json.load(open(f'{W}/meta.json', encoding='utf-8'))
    H = (np.fromfile(f'{W}/height.bin', '<u2').astype(np.float32) * m['hscale'] + m['hmin'])
    R = []
    for f in glob.glob(f'{W}/chunks/*.json'):
        for n, r in enumerate(json.load(open(f, encoding='utf-8')).get('r', [])):
            if r[0] > 8: continue
            P = amostra(np.array(r[4]).reshape(-1, 3), r[1])
            if not len(P): continue
            k, w = malha(H, m, P); g = (H[k] * w).sum(1) - P[:, 2]; b = (g > 0.02) & (g < 3)
            if b.any(): i = int(np.where(b, g, -9).argmax()); R.append((int(b.sum()), round(float(g[i]), 2), f[-10:-5], n, r[0], r[2], P[i, :2].round().tolist()))
    print('terreno acima do asfalto: pistas', len(R), 'pontos', sum(r[0] for r in R), '| acima de 0,2 m:', sum(r[1] > .2 for r in R))
    for r in sorted(R, reverse=True)[:int(sys.argv[2]) if len(sys.argv) > 2 else 25]: print('  ', *r)
    P = np.concatenate([amostra(np.array(r[4]).reshape(-1, 3), r[1]) for f in glob.glob(f'{W}/chunks/*.json')[:60] for r in json.load(open(f, encoding='utf-8')).get('r', []) if r[0] <= 8])
    h = H.copy(); n = baixa(h, m, P); k, w = malha(h, m, P); g = (h[k] * w).sum(1) - P[:, 2]
    assert not ((g > 0) & (g < 2.5)).any(), 'baixa() deixou terreno sobre a pista'   # autoteste da correção
