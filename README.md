# São José dos Campos 3D

Open-world map of the urban area of São José dos Campos (SJC), Brazil. This is a raw version built with Three.js; the final polish will be done in Unreal Engine 5.

## Play

```powershell
python -m http.server 8781 --directory web
```

Open http://localhost:8781 and use these controls:

- Click the screen to control the camera with the mouse.
- WASD: walk or drive. Shift: run.
- Space: jump (on foot) or handbrake (in the car).
- E: enter or leave the nearest vehicle. R: flip the car back over.
- V: first person view (on foot, in the cars and on the motorcycles).
- M: open the map; click on it to teleport.
- PageUp / PageDown: change the full-quality radius (250 m by default, 100 to 1,000 m). Detail drops with distance beyond it.

The first two bays of the Tauste supermarket (Av. São João) open into a workshop garage with ten cars and five motorcycles to drive.

## Rebuild the data

```powershell
.venv\Scripts\python tools\fetch_overture.py
.venv\Scripts\python tools\build.py
.venv\Scripts\python tools\sinais.py
```

- `fetch_overture.py` downloads the Overture Maps layers to `data/raw/`.
- `build.py` reads `data/raw/` and generates `web/data/`.
- `sinais.py` writes `web/data/sinais.json`: crosswalks, traffic signals, stop signs and roundabouts. `web/js/markings.js` uses it to paint the streets.

These files also go in `data/raw/` and are downloaded manually:

- Copernicus GLO-30 (4 tiles, `dem_S2x_00_W04x_00.tif`);
- GHSL `GHS_BUILT_H_ANBH_E2018` (tile R12_C14), in `ghsl/`.

## Sources

| Data | Source | License |
|---|---|---|
| Streets, buildings, land use, water | Overture Maps (OSM, Google Open Buildings, Microsoft ML Buildings) | ODbL / CDLA |
| Terrain | Copernicus DEM GLO-30. It is a surface model (DSM); the bare terrain (DTM) is derived with a 150 m morphological opening. | — |
| Building heights | GHSL (average of each 100 m cell) + building type and footprint area. Towers: difference between the DSM and the terrain. | — |
| Trees | Canopy measured from the DSM + OSM parks and squares | — |
| Landmarks | Wikimedia Commons photos and OSM footprints | — |

## Configuration files

- `tools/urban_area.json`: polygon of the urban area (lon, lat). It is clipped to the municipal boundary.
- `tools/landmarks.json`: hand-modeled landmarks.
  - `facing`: direction the facade faces, where 0 = North and 90 = East.
  - `clear`: rectangle where the automatic buildings are removed.
- The landmark models are in `web/js/landmarks.js`.
