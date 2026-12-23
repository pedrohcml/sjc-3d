"""Comércios da Av. Dr. João Batista de Souza Soares entre a Rua Goiânia e a Rua Itumbiara (Street View out/2025 e satélite):
acerta aqui a massa dos prédios; fachadas, muros, pátios e letreiros são desenhados em web/js/comercios.js.  Teste: python tools/comercios.py"""
import numpy as np, shapely

AREA = shapely.Polygon([(-2728, 4543), (-2698, 4543), (-2694, 4565), (-2716, 4632), (-2745, 4636), (-2743, 4664), (-2762, 4664), (-2762, 4624), (-2750, 4596), (-2728, 4590)])
# ponto dentro do prédio de hoje; None = sai (edículas e casa que tapavam a frente)
SAI = [(-2708.2, 4584), (-2704.8, 4577), (-2709.6, 4569.4), (-2713.3, 4579.4), (-2747.6, 4656)]
# ponto, tipo, altura, telhado, seed (5xx = parede lisa), contorno novo ou None, cor
MUDA = [((-2712, 4560), 2, 4.6, 0, 530, [(-2723.3, 4558.8), (-2704.6, 4553.5), (-2701.9, 4562.9), (-2720.6, 4568.2)], 0x2a55b0),       # Baterias Bacabal
        ((-2715, 4551), 2, 4.0, 0, 531, None, 0xdfe6ea),                                                                                   # Correios
        ((-2738, 4600), 0, 4.2, 1, 12, None, 0xd8c49a),                                                                                    # casa atrás do ferro-velho
        ((-2738, 4615), 3, 3.0, 0, 24, [(-2746, 4610), (-2737, 4607.6), (-2733.5, 4620), (-2742.5, 4622.5)], 0x9a9a98)]                   # galpão do ferro-velho
NOVO = [[2, 603.1, 6.6, 0, 532, [(-2702.5, 4569), (-2711, 4588), (-2717.4, 4585.1), (-2708.9, 4566.1)], 0x63656a],                         # sobrado grafite
        [2, 602.9, 3.4, 0, 533, [(-2702.5, 4569), (-2708.9, 4566.1), (-2708.5, 4565.2), (-2702.3, 4563.3), (-2700.9, 4565.4)], 0x2456b4]]  # anexo azul 1760


def aplica(chunks):
    pol = lambda b: shapely.make_valid(shapely.Polygon(np.array(b[5]).reshape(-1, 2))); n = m = 0; R = lambda q: np.round(np.array(q, float), 2).ravel().tolist()
    for c in chunks.values():
        c["b"] = B = [b for b in c.get("b", []) if not (b[0] < 8 and b[4] in (532, 533))]; S = []
        for b in B:
            g = pol(b) if len(b[5]) > 5 else None
            if g is None or not AREA.contains(g.centroid): S.append(b); continue
            if b[0] == 8 and b[6:] and b[6] == 0xcfcfcb or b[0] < 8 and any(g.contains(shapely.Point(p)) and g.area < 130 for p in SAI): n += 1; continue
            for p, k, h, hip, seed, ring, cor in MUDA:
                if b[0] < 8 and g.contains(shapely.Point(p)): b[0], b[2], b[3], b[4] = k, h, hip, seed; b[5] = R(ring) if ring else b[5]; b[6:7] = [cor]; m += 1; break
            S.append(b)
        c["b"] = S; c["sg"] = [s for s in c.get("sg", []) if s[6] != 0 or not AREA.contains(shapely.Point(s[0], s[2]))] if "sg" in c else c.pop("sg", []) or []
        if not c["sg"]: del c["sg"]
    if "19_29" in chunks: chunks["19_29"]["b"] += [[*b[:5], R(b[5]), b[6]] for b in NOVO]
    return {"saem": n, "acertados": m}


if __name__ == "__main__":
    import json, pathlib
    c = {"19_29": json.loads((pathlib.Path(__file__).parents[1] / "web/data/chunks/19_29.json").read_text(encoding="utf-8"))}; aplica(c); k = len(c["19_29"]["b"]); r = aplica(c)
    assert r["saem"] == 0 and r["acertados"] == 4 and len(c["19_29"]["b"]) == k, (r, k); print("ok", r)
