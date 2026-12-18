/* ==========================================================================
   360 gradi – intro 3D: rilievo della zona Etna–Catania
   Fonte: Copernicus DEM GLO-30 (archivio pubblico su Amazon, senza account).
   Legge SOLO la zona tra l'Etna e Catania dalle due "tessere" N37 E014 e
   N37 E015 (richieste parziali, non scarica le tessere intere) e salva le
   altezze in un file grezzo, usato poi da texture.mjs:
     <cartella>/etna-dem.bin   (Float32, righe da nord a sud)
     <cartella>/etna-dem.json  (zona e dimensioni)
   Uso:  node rilievo.mjs "<cartella dei file scaricati>"
   ========================================================================== */
import { fromUrl } from 'geotiff';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ZONE } from './zone.mjs';

const USCITA = process.argv[2];
if (!USCITA) { console.error('Uso: node rilievo.mjs <cartella>'); process.exit(1); }
mkdirSync(USCITA, { recursive: true });

const BASE = 'https://copernicus-dem-30m.s3.amazonaws.com/';
const TESSERE = ['Copernicus_DSM_COG_10_N37_00_E014_00_DEM', 'Copernicus_DSM_COG_10_N37_00_E015_00_DEM'];
const Z = ZONE.etna;
const PASSO = 1 / 3600;                      // 1 secondo d'arco in latitudine e longitudine (sotto i 50°N)
const COLONNE = Math.round((Z.lonMax - Z.lonMin) / PASSO);
const RIGHE = Math.round((Z.latMax - Z.latMin) / PASSO);

const dem = new Float32Array(COLONNE * RIGHE).fill(NaN);
for (const nome of TESSERE) {
  const tiff = await fromUrl(BASE + nome + '/' + nome + '.tif');
  const img = await tiff.getImage();
  const [ox, oy] = img.getOrigin();
  const [rx, ry] = img.getResolution();
  const W = img.getWidth(), H = img.getHeight();
  console.log(nome, 'origine', ox, oy, 'passo', rx, ry, W, 'x', H);
  const colTessera = gc => Math.round((Z.lonMin + (gc + 0.5) * PASSO - ox) / rx - 0.5);
  const rigaTessera = gr => Math.round((oy - (Z.latMax - (gr + 0.5) * PASSO)) / -ry - 0.5);
  let c0 = Infinity, c1 = -Infinity, r0 = Infinity, r1 = -Infinity;
  for (let gc = 0; gc < COLONNE; gc++) { const c = colTessera(gc); if (c >= 0 && c < W) { c0 = Math.min(c0, c); c1 = Math.max(c1, c); } }
  for (let gr = 0; gr < RIGHE; gr++) { const r = rigaTessera(gr); if (r >= 0 && r < H) { r0 = Math.min(r0, r); r1 = Math.max(r1, r); } }
  if (!isFinite(c0) || !isFinite(r0)) continue;
  const ww = c1 - c0 + 1;
  const dati = await img.readRasters({ window: [c0, r0, c1 + 1, r1 + 1], samples: [0], interleave: true });
  for (let gr = 0; gr < RIGHE; gr++) {
    const r = rigaTessera(gr); if (r < r0 || r > r1) continue;
    for (let gc = 0; gc < COLONNE; gc++) {
      const c = colTessera(gc); if (c < c0 || c > c1) continue;
      dem[gr * COLONNE + gc] = dati[(r - r0) * ww + (c - c0)];
    }
  }
}
let mancanti = 0;
for (let i = 0; i < dem.length; i++) if (Number.isNaN(dem[i])) { dem[i] = 0; mancanti++; }
if (mancanti) console.warn('Pixel mancanti:', mancanti);
writeFileSync(join(USCITA, 'etna-dem.bin'), Buffer.from(dem.buffer));
writeFileSync(join(USCITA, 'etna-dem.json'), JSON.stringify({ ...Z, colonne: COLONNE, righe: RIGHE }, null, 1));
let max = 0; for (const v of dem) if (v > max) max = v;
console.log('Fatto:', COLONNE, 'x', RIGHE, 'quota massima', max.toFixed(0), 'm');
