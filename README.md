# São José dos Campos 3D

Mapa de mundo aberto da zona urbana de SJC. Versão bruta em Three.js; o polimento final será no Unreal 5.

## Jogar

```powershell
python -m http.server 8781 --directory web
```

Abra http://localhost:8781 e use estes controles:

- Clique na tela para controlar a câmera com o mouse.
- WASD: andar ou dirigir. Shift: correr.
- Espaço: pular (a pé) ou freio de mão (no carro).
- E: entrar ou sair do carro. R: desvirar o carro.
- M: abre o mapa; clicar nele teleporta.

## Regerar os dados

```powershell
.venv\Scripts\python tools\fetch_overture.py
.venv\Scripts\python tools\build.py
```

- `fetch_overture.py` baixa as camadas do Overture Maps para `data/raw/`.
- `build.py` lê `data/raw/` e gera `web/data/`.

Também ficam em `data/raw/`, baixados manualmente:

- Copernicus GLO-30 (4 tiles `dem_S2x_00_W04x_00.tif`);
- GHSL `GHS_BUILT_H_ANBH_E2018` (tile R12_C14), em `ghsl/`.

## Fontes

| Dado | Fonte | Licença |
|---|---|---|
| Ruas, prédios, uso do solo, água | Overture Maps (OSM, Google Open Buildings, Microsoft ML Buildings) | ODbL / CDLA |
| Relevo | Copernicus DEM GLO-30. É um modelo de superfície (DSM); o terreno (DTM) sai por abertura morfológica de 150 m. | — |
| Altura dos prédios | GHSL (média de cada célula de 100 m) + tipo e área do prédio. Torres: diferença entre o DSM e o terreno. | — |
| Árvores | Copa medida no DSM + parques e praças do OSM | — |
| Marcos | Fotos do Wikimedia Commons e footprints do OSM | — |

## Arquivos de configuração

- `tools/urban_area.json`: polígono do recorte urbano (lon, lat). Ele é cortado pelo limite do município.
- `tools/landmarks.json`: marcos modelados à mão.
  - `facing`: direção da fachada, com 0 = Norte e 90 = Leste.
  - `clear`: retângulo onde os prédios automáticos são removidos.
- Os modelos dos marcos ficam em `web/js/landmarks.js`.
