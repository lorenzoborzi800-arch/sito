/* ==========================================================================
   360 gradi – intro 3D: preparazione delle texture
   Dai file scaricati (NASA e Copernicus) crea le immagini leggere del sito:
     terra-giorno-*.webp   Terra di giorno (NASA Blue Marble Next Generation, luglio 2004)
     terra-notte-*.webp    luci delle città (NASA Black Marble 2016), in scala di grigi
     terra-nuvole-*.webp   nuvole (NASA Blue Marble), in scala di grigi
     italia-*.webp         Italia più dettagliata (NASA Blue Marble, servizio GIBS)
     sicilia-1056.webp     Sicilia a 500 m (NASA Blue Marble, servizio GIBS)
     etna-*.webp           Etna e Catania: colori NASA + rilievo Copernicus DEM, coste nette
   Uso:  node texture.mjs "<cartella dei file scaricati>" "<cartella dati/intro del sito>"
   File attesi nella cartella dei file scaricati: vedi LEGGIMI.md.
   ========================================================================== */
import sharp from 'sharp';
import { readFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ZONE } from './zone.mjs';

const [IN, OUT] = process.argv.slice(2);
if (!IN || !OUT) { console.error('Uso: node texture.mjs <scaricati> <uscita>'); process.exit(1); }
mkdirSync(OUT, { recursive: true });
sharp.cache(false);

/* ---------- strumenti per immagini in virgola mobile (0..1) ---------- */
async function leggi(file) {
  const { data, info } = await sharp(join(IN, file), { limitInputPixels: false }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const f = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) f[i] = data[i] / 255;
  return { w: info.width, h: info.height, c: info.channels, d: f };
}
function aByte(img) {
  const b = Buffer.alloc(img.d.length);
  for (let i = 0; i < b.length; i++) b[i] = Math.max(0, Math.min(255, Math.round(img.d[i] * 255)));
  return b;
}
async function ridimensiona(img, w, h, kernel = 'lanczos3') {
  let s = sharp(aByte(img), { raw: { width: img.w, height: img.h, channels: img.c } }).resize(w, h, { fit: 'fill', kernel });
  if (img.c === 1) s = s.toColourspace('b-w');               // altrimenti sharp restituisce 3 canali
  const { data, info } = await s.raw().toBuffer({ resolveWithObject: true });
  const f = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) f[i] = data[i] / 255;
  return { w: info.width, h: info.height, c: info.channels, d: f };
}
async function salva(img, nome, qualita) {
  let s = sharp(aByte(img), { raw: { width: img.w, height: img.h, channels: img.c } });
  if (img.c === 1) s = s.toColourspace('b-w');
  await s.webp({ quality: qualita, effort: 6, smartSubsample: true }).toFile(join(OUT, nome));
  console.log(nome.padEnd(26), img.w + 'x' + img.h, (statSync(join(OUT, nome)).size / 1024).toFixed(0) + ' KB');
}
// Ritaglio di un'immagine equirettangolare (bbox in gradi) campionata bilineare su una griglia w×h
function campiona(img, zImg, z, w, h) {
  const out = new Float32Array(w * h * img.c);
  for (let y = 0; y < h; y++) {
    const lat = z.latMax - (y + 0.5) / h * (z.latMax - z.latMin);
    const fy = (zImg.latMax - lat) / (zImg.latMax - zImg.latMin) * img.h - 0.5;
    for (let x = 0; x < w; x++) {
      const lon = z.lonMin + (x + 0.5) / w * (z.lonMax - z.lonMin);
      const fx = (lon - zImg.lonMin) / (zImg.lonMax - zImg.lonMin) * img.w - 0.5;
      const x0 = Math.max(0, Math.min(img.w - 1, Math.floor(fx))), y0 = Math.max(0, Math.min(img.h - 1, Math.floor(fy)));
      const x1 = Math.min(img.w - 1, x0 + 1), y1 = Math.min(img.h - 1, y0 + 1);
      const tx = Math.max(0, Math.min(1, fx - x0)), ty = Math.max(0, Math.min(1, fy - y0));
      for (let k = 0; k < img.c; k++) {
        const a = img.d[(y0 * img.w + x0) * img.c + k], b = img.d[(y0 * img.w + x1) * img.c + k];
        const c = img.d[(y1 * img.w + x0) * img.c + k], d = img.d[(y1 * img.w + x1) * img.c + k];
        out[(y * w + x) * img.c + k] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
      }
    }
  }
  return { w, h, c: img.c, d: out };
}
// Sfocatura larga: riduce e riallarga (passa-basso)
async function passaBasso(img, fattore) {
  const w = Math.max(2, Math.round(img.w / fattore)), h = Math.max(2, Math.round(img.h / fattore));
  const piccola = await ridimensiona(img, w, h, 'lanczos3');
  return ridimensiona(piccola, img.w, img.h, 'cubic');
}
// Porta i colori di "img" su quelli di "rif" (stessa griglia) senza toccare i dettagli fini
async function accordaColori(img, rif, fattore) {
  const a = await passaBasso(img, fattore), b = await passaBasso(rif, fattore);
  const out = new Float32Array(img.d.length);
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, img.d[i] * (b.d[i] + 0.02) / (a.d[i] + 0.02));
  return { ...img, d: out };
}
const morbido = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const MONDO = { lonMin: -180, lonMax: 180, latMin: -90, latMax: 90 };
const eAcqua = (r, g, b) => (b > r + 0.06 && b > g) ? 1 : 0;
// Fondali meno "a rilievo": il mare va verso una media larga del solo mare, la costa resta netta
async function mareCalmo(img, fattore, quanto) {
  const peso = new Float32Array(img.w * img.h), pesato = new Float32Array(img.d.length);
  for (let i = 0; i < peso.length; i++) {
    peso[i] = eAcqua(img.d[i * 3], img.d[i * 3 + 1], img.d[i * 3 + 2]);
    for (let c = 0; c < 3; c++) pesato[i * 3 + c] = img.d[i * 3 + c] * peso[i];
  }
  const sP = await passaBasso({ w: img.w, h: img.h, c: 1, d: peso }, fattore);
  const sC = await passaBasso({ ...img, d: pesato }, fattore);
  const out = new Float32Array(img.d);
  for (let i = 0; i < peso.length; i++) if (peso[i] && sP.d[i] > 0.05) {
    for (let c = 0; c < 3; c++) out[i * 3 + c] = img.d[i * 3 + c] * (1 - quanto) + (sC.d[i * 3 + c] / sP.d[i]) * quanto;
  }
  return { ...img, d: out };
}

/* ---------- 1. Terra di giorno ---------- */
const giorno = await leggi('terra-giorno-5400.jpg');
for (const w of [4096, 2048, 1024]) await salva(await ridimensiona(giorno, w, w / 2), `terra-giorno-${w}.webp`, w >= 4096 ? 80 : 82);

/* ---------- 2. Luci delle città (solo le luci, senza il fondo blu) ---------- */
{
  const notte = await leggi('terra-notte-13500.jpg');
  const luci = new Float32Array(notte.w * notte.h);
  for (let i = 0, j = 0; i < luci.length; i++, j += 3) {
    const r = notte.d[j], g = notte.d[j + 1], b = notte.d[j + 2];
    const v = Math.max(0, (r * 0.6 + g * 0.4) - Math.max(0.11, b * 0.62));
    luci[i] = Math.min(1, Math.pow(v / 0.6, 0.85));
  }
  const img = { w: notte.w, h: notte.h, c: 1, d: luci };
  for (const w of [4096, 2048, 1024]) await salva(await ridimensiona(img, w, w / 2), `terra-notte-${w}.webp`, 72);
}

/* ---------- 3. Nuvole (meno fitte sopra la Sicilia, che deve vedersi bene) ---------- */
{
  const n = await leggi('nuvole-2048.jpg');
  const out = new Float32Array(n.w * n.h);
  for (let y = 0; y < n.h; y++) {
    const lat = 90 - (y + 0.5) / n.h * 180;
    for (let x = 0; x < n.w; x++) {
      const lon = -180 + (x + 0.5) / n.w * 360;
      const dist = Math.hypot((lon - 14.5) * Math.cos(lat * Math.PI / 180), lat - 38.5);
      const via = 1 - 0.85 * (1 - morbido(4, 11, dist));
      const j = (y * n.w + x) * 3;
      out[y * n.w + x] = (n.d[j] * 0.3 + n.d[j + 1] * 0.5 + n.d[j + 2] * 0.2) * via;
    }
  }
  const img = { w: n.w, h: n.h, c: 1, d: out };
  for (const w of [2048, 1024]) await salva(w === 2048 ? img : await ridimensiona(img, w, w / 2), `terra-nuvole-${w}.webp`, 74);
}

/* ---------- 4. Italia (500 m circa) con i colori accordati alla Terra intera ---------- */
const italiaGrezza = await leggi('italia-rilievo.jpg');
const rifItalia = campiona(giorno, MONDO, ZONE.italia, italiaGrezza.w, italiaGrezza.h);
const italia = await mareCalmo(await accordaColori(italiaGrezza, rifItalia, 24), 28, 0.6);
await salva(italia, 'italia-2048.webp', 80);
await salva(await ridimensiona(italia, 1024, Math.round(italia.h / 2)), 'italia-1024.webp', 80);

/* ---------- 5. Sicilia (500 m) accordata all'Italia ---------- */
const siciliaGrezza = await leggi('sicilia-rilievo.jpg');
const sicilia = await mareCalmo(await accordaColori(siciliaGrezza, campiona(italia, ZONE.italia, ZONE.sicilia, siciliaGrezza.w, siciliaGrezza.h), 10), 16, 0.7);
await salva(sicilia, 'sicilia-1056.webp', 84);

/* ---------- 6. Etna e Catania: rilievo Copernicus + colori NASA ---------- */
{
  const Z = ZONE.etna;
  const meta = JSON.parse(readFileSync(join(IN, 'etna-dem.json'), 'utf8'));
  const dem = new Float32Array(readFileSync(join(IN, 'etna-dem.bin')).buffer.slice(0));
  const DW = meta.colonne, DH = meta.righe;
  const latC = (Z.latMin + Z.latMax) / 2;
  const kmLon = 111.32 * Math.cos(latC * Math.PI / 180), kmLat = 110.99;
  const W = 1536, H = Math.round(W * ((Z.latMax - Z.latMin) * kmLat) / ((Z.lonMax - Z.lonMin) * kmLon));

  // Mare: zona bassa collegata al bordo est (lo Ionio), così le zone basse interne restano terra
  const mare = new Uint8Array(DW * DH), pila = new Int32Array(DW * DH);
  let sp = 0;
  for (let y = 0; y < DH; y++) { const i = y * DW + DW - 1; if (dem[i] <= 0.5) { mare[i] = 1; pila[sp++] = i; } }
  while (sp) {
    const p = pila[--sp], x = p % DW, y = (p / DW) | 0;
    const vicini = [x > 0 ? p - 1 : -1, x < DW - 1 ? p + 1 : -1, y > 0 ? p - DW : -1, y < DH - 1 ? p + DW : -1];
    for (const q of vicini) if (q >= 0 && !mare[q] && dem[q] <= 0.5) { mare[q] = 1; pila[sp++] = q; }
  }

  // Ricampionamento su W×H: quota media e quanta terra c'è in ogni pixel
  const quota = new Float32Array(W * H), terra = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const xa = x / W * DW, xb = (x + 1) / W * DW, ya = y / H * DH, yb = (y + 1) / H * DH;
    let s = 0, t = 0, n = 0;
    for (let yy = Math.floor(ya); yy < Math.ceil(yb); yy++) for (let xx = Math.floor(xa); xx < Math.ceil(xb); xx++) {
      const i = Math.min(DH - 1, yy) * DW + Math.min(DW - 1, xx);
      s += dem[i]; t += mare[i] ? 0 : 1; n++;
    }
    quota[y * W + x] = s / n; terra[y * W + x] = t / n;
  }

  // Ombreggiatura del rilievo: luce da ovest-nord-ovest, rilievo un po' accentuato
  const passoX = (Z.lonMax - Z.lonMin) / W * kmLon * 1000, passoY = (Z.latMax - Z.latMin) / H * kmLat * 1000;
  const ESAGERA = 1.35, AZ = 300 * Math.PI / 180, EL = 42 * Math.PI / 180;
  const L = [Math.sin(AZ) * Math.cos(EL), Math.cos(AZ) * Math.cos(EL), Math.sin(EL)];
  const q = (x, y) => quota[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
  const ombra = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dzdx = (q(x + 1, y) - q(x - 1, y)) / (2 * passoX) * ESAGERA;
    const dzdy = (q(x, y - 1) - q(x, y + 1)) / (2 * passoY) * ESAGERA;   // y dell'immagine va verso sud
    const n = Math.hypot(dzdx, dzdy, 1);
    const d = (-dzdx * L[0] - dzdy * L[1] + L[2]) / n;
    ombra[y * W + x] = Math.max(0.32, Math.min(1.55, 0.25 + 0.75 * Math.max(0, d) / L[2]));
  }

  /* Colori separati tra terra e mare, così la costa resta netta come nel rilievo:
     - terra: NASA Blue Marble senza ombre (le ombre sono quelle del rilievo Copernicus)
     - mare: lo stesso mare della Sicilia (con i fondali), per non vedere stacchi */
  // Media pesata con una campana: usa solo i pixel con peso (terra o mare)
  const mediaPesata = (img, peso, raggio) => {
    const out = new Float32Array(img.w * img.h * 3), somma = new Float32Array(img.w * img.h);
    const R = Math.ceil(raggio * 2);
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      let s0 = 0, s1 = 0, s2 = 0, sp = 0;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const xx = x + i, yy = y + j;
        if (xx < 0 || yy < 0 || xx >= img.w || yy >= img.h) continue;
        const k = yy * img.w + xx, pe = peso[k] * Math.exp(-(i * i + j * j) / (raggio * raggio));
        s0 += img.d[k * 3] * pe; s1 += img.d[k * 3 + 1] * pe; s2 += img.d[k * 3 + 2] * pe; sp += pe;
      }
      const k = y * img.w + x;
      if (sp > 1e-6) { out[k * 3] = s0 / sp; out[k * 3 + 1] = s1 / sp; out[k * 3 + 2] = s2 / sp; }
      somma[k] = sp;
    }
    return { img: { w: img.w, h: img.h, c: 3, d: out }, somma };
  };
  // Dove una media non ha abbastanza pixel, si usa quella più larga
  const unisci = (stretta, larga, soglia) => {
    const d = new Float32Array(stretta.img.d);
    for (let k = 0; k < stretta.somma.length; k++) if (stretta.somma[k] < soglia) {
      const t = stretta.somma[k] / soglia;
      for (let c = 0; c < 3; c++) d[k * 3 + c] = stretta.img.d[k * 3 + c] * t + larga.img.d[k * 3 + c] * (1 - t);
    }
    return { ...stretta.img, d };
  };
  const col = await leggi('etna-colore.png');
  const ZC = { lonMin: 14.5, lonMax: 15.3, latMin: 37.3, latMax: 38.0 };
  const pesoTerra = new Float32Array(col.w * col.h);
  for (let i = 0; i < pesoTerra.length; i++) pesoTerra[i] = 1 - eAcqua(col.d[i * 3], col.d[i * 3 + 1], col.d[i * 3 + 2]);
  const coloreTerra = campiona(unisci(mediaPesata(col, pesoTerra, 1.1), mediaPesata(col, pesoTerra, 4), 0.8), ZC, Z, W, H);

  const pesoMare = new Float32Array(sicilia.w * sicilia.h);
  for (let i = 0; i < pesoMare.length; i++) pesoMare[i] = eAcqua(sicilia.d[i * 3], sicilia.d[i * 3 + 1], sicilia.d[i * 3 + 2]);
  const coloreMare = campiona(unisci(mediaPesata(sicilia, pesoMare, 2.5), mediaPesata(sicilia, pesoMare, 10), 1), ZONE.sicilia, Z, W, H);

  // Tono della terra uguale a quello della Sicilia (media sulle zone di terra)
  const rifSicilia = campiona(sicilia, ZONE.sicilia, Z, W, H);
  const mT = [0, 0, 0], mS = [0, 0, 0];
  for (let i = 0; i < W * H; i++) if (terra[i] > 0.99) for (let c = 0; c < 3; c++) { mT[c] += coloreTerra.d[i * 3 + c] * ombra[i]; mS[c] += rifSicilia.d[i * 3 + c]; }
  const guadagno = mT.map((v, c) => mS[c] / Math.max(1e-6, v));
  console.log('guadagno colori Etna', guadagno.map(v => v.toFixed(3)).join(' '));

  const etnaFinale = { w: W, h: H, c: 3, d: new Float32Array(W * H * 3) };
  for (let i = 0; i < W * H; i++) {
    const t = terra[i], x = i % W, y = (i / W) | 0;
    // verso i bordi del riquadro il rilievo si attenua e si torna ai colori della Sicilia: nessuno stacco
    const bordo = morbido(0, 0.2, Math.min(x / W, 1 - x / W, y / H, 1 - y / H));
    for (let c = 0; c < 3; c++) {
      const v = Math.min(1, coloreTerra.d[i * 3 + c] * ombra[i] * guadagno[c]) * t + coloreMare.d[i * 3 + c] * (1 - t);
      etnaFinale.d[i * 3 + c] = v * bordo + rifSicilia.d[i * 3 + c] * (1 - bordo);
    }
  }
  await salva(etnaFinale, 'etna-1536.webp', 82);
  await salva(await ridimensiona(etnaFinale, 1024, Math.round(H * 1024 / W)), 'etna-1024.webp', 82);
}
console.log('Texture pronte in', OUT);
