/* ==========================================================================
   360 gradi – conversione del terreno delle Isole Eolie per il modello 3D
   Fonte: Copernicus DEM GLO-30 (archivio pubblico su Amazon, senza account).
   Legge SOLO la zona delle Eolie dalle due "tessere" N38 E014 e N38 E015,
   ritaglia ogni isola (più la costa siciliana con Milazzo) e salva:
     dati/eolie-terreno.png          (computer, 30 m)
     dati/eolie-terreno-mobile.png   (cellulare, 60 m)
     dati/eolie-terreno.json         (dove sta ogni isola nell'immagine)
   Ogni pixel: R = byte alto, G = byte basso dell'altezza codificata,
   B = 255 se in quel punto va disegnato il terreno dell'isola.
   Altezza in metri = (R*256 + G) / 50 - 100.
   Uso (da una cartella con geotiff e pngjs installati):
     node terreno.mjs "C:\percorso\del\sito\dati"
   ========================================================================== */
import { fromUrl } from 'geotiff';
import { PNG } from 'pngjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const USCITA = process.argv[2];
if (!USCITA) { console.error('Uso: node terreno.mjs <cartella dati del sito>'); process.exit(1); }
mkdirSync(USCITA, { recursive: true });

const BASE = 'https://copernicus-dem-30m.s3.amazonaws.com/';
const TESSERE = ['Copernicus_DSM_COG_10_N38_00_E014_00_DEM', 'Copernicus_DSM_COG_10_N38_00_E015_00_DEM'];

// Zona letta: dalle Eolie alla costa siciliana
const ZONA = { lonMin: 14.30, lonMax: 15.40, latMin: 38.04, latMax: 38.84 };
const PX_LON = 1 / 2400, PX_LAT = 1 / 3600;          // passo del Copernicus a questa latitudine
const COLONNE = Math.round((ZONA.lonMax - ZONA.lonMin) / PX_LON);
const RIGHE = Math.round((ZONA.latMax - ZONA.latMin) / PX_LAT);

// Centro della scena e chilometri per grado
const CENTRO = { lon: 14.80, lat: 38.55 };
const KM_LAT = 110.99;
const KM_LON = 111.32 * Math.cos(CENTRO.lat * Math.PI / 180);

// Un punto dentro ogni isola (per riconoscerla)
const ISOLE = [
  { id: 'alicudi',   lon: 14.350, lat: 38.540 },
  { id: 'filicudi',  lon: 14.565, lat: 38.570 },
  { id: 'salina',    lon: 14.840, lat: 38.560 },
  { id: 'lipari',    lon: 14.935, lat: 38.480 },
  { id: 'vulcano',   lon: 14.965, lat: 38.385 },
  { id: 'panarea',   lon: 15.066, lat: 38.636 },
  { id: 'stromboli', lon: 15.213, lat: 38.790 },
  { id: 'sicilia',   lon: 15.200, lat: 38.105 },
];
const SICILIA = ISOLE.length - 1;

// Fondale finto vicino alla costa (il DEM ha il mare piatto a zero)
const MAX_PROF = 60;      // m
const PROF_COSTA = 2;     // m, subito fuori dalla riva
const PENDENZA = 0.12;    // m di profondità per metro di distanza dalla costa
const SOGLIA_TERRA = 0.5; // m

const OFFSET = 100, SCALA = 50; // codifica altezza

/* ---------- 1. Lettura della zona dalle due tessere ---------- */
async function leggiZona() {
  const dem = new Float32Array(COLONNE * RIGHE).fill(NaN);
  for (const nome of TESSERE) {
    const tiff = await fromUrl(BASE + nome + '/' + nome + '.tif');
    const img = await tiff.getImage();
    const [ox, oy] = img.getOrigin();
    const [rx, ry] = img.getResolution();
    const W = img.getWidth(), H = img.getHeight();
    console.log(nome, 'origine', ox, oy, 'passo', rx, ry, 'dimensioni', W, H);
    const colTessera = gc => Math.round((ZONA.lonMin + (gc + 0.5) * PX_LON - ox) / rx - 0.5);
    const rigaTessera = gr => Math.round((oy - (ZONA.latMax - (gr + 0.5) * PX_LAT)) / -ry - 0.5);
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
  return dem;
}

/* ---------- strumenti ---------- */
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function riduci(src, W, H, f) {
  if (f === 1) return { dati: src, W, H };
  const w = Math.floor(W / f), h = Math.floor(H / f), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) s += src[(y * f + j) * W + x * f + i];
    out[y * w + x] = s / (f * f);
  }
  return { dati: out, W: w, H: h };
}

function componenti(terra, W, H) {
  const lab = new Int32Array(W * H), pila = new Int32Array(W * H);
  let n = 0;
  for (let i = 0; i < W * H; i++) {
    if (!terra[i] || lab[i]) continue;
    n++; let sp = 0; pila[sp++] = i; lab[i] = n;
    while (sp) {
      const p = pila[--sp], x = p % W, y = (p / W) | 0;
      if (x > 0 && terra[p - 1] && !lab[p - 1]) { lab[p - 1] = n; pila[sp++] = p - 1; }
      if (x < W - 1 && terra[p + 1] && !lab[p + 1]) { lab[p + 1] = n; pila[sp++] = p + 1; }
      if (y > 0 && terra[p - W] && !lab[p - W]) { lab[p - W] = n; pila[sp++] = p - W; }
      if (y < H - 1 && terra[p + W] && !lab[p + W]) { lab[p + W] = n; pila[sp++] = p + W; }
    }
  }
  return { lab, n };
}

// Distanza (in metri) dal pixel sorgente più vicino, con la sua etichetta
function distanze(sorgenti, W, H, dx, dy) {
  const d = new Float32Array(W * H).fill(Infinity), et = new Int32Array(W * H);
  for (let i = 0; i < W * H; i++) if (sorgenti[i]) { d[i] = 0; et[i] = sorgenti[i]; }
  const dd = Math.hypot(dx, dy);
  const prova = (p, q, c) => { if (d[q] + c < d[p]) { d[p] = d[q] + c; et[p] = et[q]; } };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x;
    if (x > 0) prova(p, p - 1, dx);
    if (y > 0) { prova(p, p - W, dy); if (x > 0) prova(p, p - W - 1, dd); if (x < W - 1) prova(p, p - W + 1, dd); }
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const p = y * W + x;
    if (x < W - 1) prova(p, p + 1, dx);
    if (y < H - 1) { prova(p, p + W, dy); if (x < W - 1) prova(p, p + W + 1, dd); if (x > 0) prova(p, p + W - 1, dd); }
  }
  return { d, et };
}

/* ---------- 2. Costruzione dei ritagli per una risoluzione ---------- */
function costruisci(demPieno, f, fSicilia) {
  const { dati: dem, W, H } = riduci(demPieno, COLONNE, RIGHE, f);
  const pLon = PX_LON * f, pLat = PX_LAT * f;
  const dx = pLon * KM_LON * 1000, dy = pLat * KM_LAT * 1000;
  const lon = x => ZONA.lonMin + (x + 0.5) * pLon;
  const lat = y => ZONA.latMax - (y + 0.5) * pLat;
  const xDi = l => Math.round((l - ZONA.lonMin) / pLon - 0.5);
  const yDi = l => Math.round((ZONA.latMax - l) / pLat - 0.5);

  const terra = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) terra[i] = dem[i] > SOGLIA_TERRA ? 1 : 0;
  const { lab, n } = componenti(terra, W, H);

  // componente principale di ogni isola: la terra più vicina al punto indicato
  const principale = new Int32Array(n + 1);  // componente -> isola+1
  ISOLE.forEach((is, k) => {
    const cx = xDi(is.lon), cy = yDi(is.lat);
    let meglio = -1, dmin = Infinity;
    const R = Math.ceil(60 / f);
    for (let y = Math.max(0, cy - R); y <= Math.min(H - 1, cy + R); y++)
      for (let x = Math.max(0, cx - R); x <= Math.min(W - 1, cx + R); x++) {
        const p = y * W + x; if (!terra[p]) continue;
        const dd = (x - cx) ** 2 + (y - cy) ** 2; if (dd < dmin) { dmin = dd; meglio = p; }
      }
    if (meglio < 0) throw new Error('Terra non trovata per ' + is.id);
    principale[lab[meglio]] = k + 1;
  });

  // gli scogli vanno all'isola principale più vicina; a sud di 38.32 tutto è Sicilia
  const sorgMain = new Int32Array(W * H);
  for (let i = 0; i < W * H; i++) if (lab[i] && principale[lab[i]]) sorgMain[i] = principale[lab[i]];
  const { d: distMain, et: vicino } = distanze(sorgMain, W, H, dx, dy);

  // via i falsi scogli in mare aperto (navi o errori del DEM): piccoli e lontani dalle isole
  const area = new Int32Array(n + 1), distMin = new Float32Array(n + 1).fill(Infinity);
  for (let i = 0; i < W * H; i++) { const c = lab[i]; if (c) { area[c]++; if (distMain[i] < distMin[c]) distMin[c] = distMain[i]; } }
  let scartati = 0;
  for (let i = 0; i < W * H; i++) {
    const c = lab[i];
    if (c && !principale[c] && area[c] * f * f < 60 && distMin[c] > 3000) { terra[i] = 0; lab[i] = 0; scartati++; }
  }
  if (scartati) console.log('  falsi scogli scartati:', scartati, 'pixel');

  const isolaComp = new Int32Array(n + 1);
  for (let i = 0; i < W * H; i++) {
    const c = lab[i]; if (!c || isolaComp[c]) continue;
    isolaComp[c] = principale[c] || (lat((i / W) | 0) < 38.32 ? SICILIA + 1 : vicino[i]);
  }
  const sorgTerra = new Int32Array(W * H);
  for (let i = 0; i < W * H; i++) if (lab[i]) sorgTerra[i] = isolaComp[lab[i]];
  const { d: dist, et: proprietario } = distanze(sorgTerra, W, H, dx, dy);

  // altezze finali: terra vera, fondale finto vicino alla costa
  const alt = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x;
    let h = terra[p] ? Math.max(dem[p], 1) : -Math.min(MAX_PROF, PROF_COSTA + PENDENZA * dist[p]);
    if (proprietario[p] === SICILIA + 1) {
      // la Sicilia sfuma verso sud, est e ovest e finisce sott'acqua
      const sf = smooth(38.045, 38.10, lat(y)) * smooth(15.40, 15.34, lon(x)) * smooth(14.56, 14.63, lon(x));
      h = -MAX_PROF + (h + MAX_PROF) * sf;
    }
    alt[p] = h;
  }
  const profondo = p => alt[p] <= -MAX_PROF + 0.01;

  const ritagli = [];
  ISOLE.forEach((is, k) => {
    const s = k === SICILIA ? fSicilia : 1;
    // griglia (eventualmente diradata per la Sicilia)
    const w0 = Math.floor(W / s), h0 = Math.floor(H / s);
    const P = (x, y) => (y * s) * W + x * s;
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    const emetti = new Uint8Array(w0 * h0);
    for (let y = 0; y < h0 - 1; y++) for (let x = 0; x < w0 - 1; x++) {
      if (proprietario[P(x, y)] !== k + 1) continue;
      if (profondo(P(x, y)) && profondo(P(x + 1, y)) && profondo(P(x, y + 1)) && profondo(P(x + 1, y + 1))) continue;
      emetti[y * w0 + x] = 1;
      if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
    }
    x1 += 1; y1 += 1;
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const valori = new Float32Array(w * h), maschera = new Uint8Array(w * h);
    let cima = { h: -Infinity, x: 0, y: 0 };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = P(x0 + x, y0 + y);
      valori[y * w + x] = alt[p];
      maschera[y * w + x] = emetti[(y0 + y) * w0 + x0 + x];
      if (proprietario[p] === k + 1 && terra[p] && alt[p] > cima.h) cima = { h: alt[p], x: x0 + x, y: y0 + y };
    }
    const lon0 = lon((x0) * s + (s - 1) / 2), lat0 = lat((y0) * s + (s - 1) / 2);
    ritagli.push({
      id: is.id, w, h, valori, maschera,
      x0: +((lon0 - CENTRO.lon) * KM_LON).toFixed(5),
      z0: +((CENTRO.lat - lat0) * KM_LAT).toFixed(5),
      dx: +(pLon * s * KM_LON).toFixed(6),
      dz: +(pLat * s * KM_LAT).toFixed(6),
      cima: {
        lon: +lon(cima.x * s).toFixed(5), lat: +lat(cima.y * s).toFixed(5), m: Math.round(cima.h),
      },
    });
  });
  return ritagli;
}

/* ---------- 3. Impacchettamento in un'unica immagine ---------- */
function impacchetta(ritagli, larghezza) {
  const ordine = [...ritagli].sort((a, b) => b.h - a.h);
  let x = 0, y = 0, rigaH = 0;
  for (const r of ordine) {
    if (x + r.w > larghezza) { x = 0; y += rigaH + 1; rigaH = 0; }
    r.ax = x; r.ay = y; x += r.w + 1; rigaH = Math.max(rigaH, r.h);
  }
  const altezza = y + rigaH;
  const png = new PNG({ width: larghezza, height: altezza, colorType: 2, inputHasAlpha: true });
  png.data.fill(0);
  for (let i = 3; i < png.data.length; i += 4) png.data[i] = 255;
  for (const r of ritagli) for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) {
    const v = Math.max(0, Math.min(65535, Math.round((r.valori[j * r.w + i] + OFFSET) * SCALA)));
    const o = ((r.ay + j) * larghezza + r.ax + i) * 4;
    png.data[o] = v >> 8; png.data[o + 1] = v & 255; png.data[o + 2] = r.maschera[j * r.w + i] ? 255 : 0;
  }
  return { buffer: PNG.sync.write(png, { colorType: 2, deflateLevel: 9 }), larghezza, altezza };
}

/* ---------- Avvio ---------- */
const dem = await leggiZona();

// Controllo: com'è il mare nel DEM (tra Salina e Panarea)
{
  const vals = [];
  for (let gr = 400; gr < 600; gr++) for (let gc = 1350; gc < 1500; gc++) vals.push(dem[gr * COLONNE + gc]);
  vals.sort((a, b) => a - b);
  console.log('Mare: min', vals[0], 'mediana', vals[vals.length >> 1], 'max', vals[vals.length - 1]);
}

const meta = {
  versione: 1,
  fonte: 'Copernicus DEM GLO-30',
  centro: CENTRO, kmLon: +KM_LON.toFixed(4), kmLat: KM_LAT,
  codifica: { offset: OFFSET, scala: SCALA }, maxProfondita: MAX_PROF,
  versioni: {},
};
for (const [nome, f, fs, larg] of [['computer', 1, 5, 1024], ['mobile', 2, 3, 512]]) {
  const ritagli = costruisci(dem, f, fs);
  const { buffer, larghezza, altezza } = impacchetta(ritagli, larg);
  const file = nome === 'computer' ? 'eolie-terreno.png' : 'eolie-terreno-mobile.png';
  writeFileSync(join(USCITA, file), buffer);
  console.log(file, larghezza + 'x' + altezza, (buffer.length / 1024).toFixed(0) + ' KB');
  meta.versioni[nome] = {
    file, larghezza, altezza,
    ritagli: ritagli.map(r => ({ id: r.id, ax: r.ax, ay: r.ay, w: r.w, h: r.h, x0: r.x0, z0: r.z0, dx: r.dx, dz: r.dz, cima: r.cima })),
  };
  for (const r of ritagli) console.log('  ', r.id.padEnd(10), r.w + 'x' + r.h, 'cima', r.cima.m, 'm', r.cima.lat, r.cima.lon);
}
writeFileSync(join(USCITA, 'eolie-terreno.json'), JSON.stringify(meta));
console.log('Fatto.');
