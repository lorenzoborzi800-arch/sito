/* ==========================================================================
   360 gradi – intro 3D della home (sorgente)
   Si compila in js/intro-3d-scena.js con esbuild: vedi LEGGIMI.md.
   Viene caricata da js/intro.js, che legge lo scorrimento e chiama disegna(p)
   con l'avanzamento già ammorbidito (0 = inizio dell'intro, 1 = fine).

   Scala: raggio della Terra = 1. Nord = +y. Longitudine 0 = +x, 90°E = -z.
   Fonti: NASA Visible Earth (Blue Marble NG luglio 2004, Black Marble 2016, nuvole
   Blue Marble), NASA GIBS (Blue Marble per Italia e Sicilia), Copernicus DEM GLO-30
   (rilievo dell'Etna), © OpenStreetMap contributors (mappa di Misterbianco).
   ========================================================================== */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Vector3, Matrix4, Quaternion, Color, Group,
  SphereGeometry, PlaneGeometry, BufferGeometry, BufferAttribute, Mesh, Points, ShaderMaterial,
  MeshStandardMaterial, DirectionalLight, HemisphereLight, Texture, CanvasTexture,
  SRGBColorSpace, NoColorSpace, LinearFilter, LinearMipmapLinearFilter, AdditiveBlending,
  BackSide, DoubleSide, CatmullRomCurve3, LatheGeometry, ExtrudeGeometry, Shape,
  CylinderGeometry, NoToneMapping, RepeatWrapping, Vector2,
} from 'three';

const R_KM = 6371;
const GRADI = Math.PI / 180;

/* ---------- zone (come in zone.mjs) ---------- */
const ZONE = {
  italia:  { lonMin: 6,     lonMax: 20,    latMin: 35,    latMax: 48 },
  sicilia: { lonMin: 12,    lonMax: 16.4,  latMin: 36.4,  latMax: 38.6 },
  etna:    { lonMin: 14.55, lonMax: 15.25, latMin: 37.35, latMax: 37.95 },
};
export const AGENZIA = { lat: 37.52078, lon: 14.99856 };
// Sole: sopra l'Atlantico, d'estate. Il Mediterraneo è in pieno giorno, l'Asia già di notte.
const SOLE = { lon: -40, lat: 21 };

/* ---------- strumenti ---------- */
const limita = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const morbido = (a, b, x) => { const t = limita((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const tratto = (p, a, b) => limita((p - a) / (b - a));
export function vettore(lon, lat, r = 1, v = new Vector3()) {
  const la = lat * GRADI, lo = lon * GRADI;
  return v.set(Math.cos(la) * Math.cos(lo) * r, Math.sin(la) * r, -Math.cos(la) * Math.sin(lo) * r);
}
function riferimento(lon, lat) {   // est, nord, su nel punto
  const la = lat * GRADI, lo = lon * GRADI;
  return {
    est: new Vector3(-Math.sin(lo), 0, -Math.cos(lo)),
    nord: new Vector3(-Math.sin(la) * Math.cos(lo), Math.cos(la), Math.sin(la) * Math.sin(lo)),
    su: vettore(lon, lat, 1),
  };
}
// Numeri casuali ripetibili
function generatore(seme) { let s = seme >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
// Interpolazione cubica monotona (Fritsch–Carlson): nessun rimbalzo tra i fotogrammi chiave
function curvaMonotona(xs, ys) {
  const n = xs.length, d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return x => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

/* ---------- caricamento con avanzamento ---------- */
async function scarica(url, suByte) {
  const r = await fetch(url, { credentials: 'same-origin' });
  if (!r.ok) throw new Error('Non trovato: ' + url);
  const totale = +r.headers.get('Content-Length') || 0;
  suByte(0, totale);
  if (!r.body || !r.body.getReader) { const b = await r.blob(); suByte(b.size, totale || b.size); return b; }
  const lettore = r.body.getReader(), pezzi = [];
  let n = 0;
  for (;;) {
    const { done, value } = await lettore.read();
    if (done) break;
    pezzi.push(value); n += value.length; suByte(n, totale);
  }
  return new Blob(pezzi, { type: r.headers.get('Content-Type') || '' });
}
async function immagineDa(blob) {
  if (window.createImageBitmap) {
    try { return await createImageBitmap(blob); } catch (e) { /* si prova con <img> */ }
  }
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  URL.revokeObjectURL(url);
  return img;
}
function texture(img, colore = true) {
  const t = new Texture(img);
  t.flipY = false;                    // la riga in alto dell'immagine è il nord
  t.colorSpace = colore ? SRGBColorSpace : NoColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/* ==========================================================================
   Mappa di Misterbianco disegnata su tre tele (zona esterna, media, vicina)
   ========================================================================== */
const STILE = {
  terra: '#ECEDE7', abitato: '#E3E3DC', commercio: '#E0DED8', industria: '#DCDBD6',
  campi: '#E5E8D8', bosco: '#D3DECB', verde: '#D6E3CD', sport: '#D3E1CC', aeroporto: '#E1E0DA',
  piazzale: '#D9D8D3', parcheggio: '#DFDED9', scuola: '#E6E1D5', chiesa: '#E2DDD3', cantiere: '#E3E1D9',
  mare: '#BCD2E2', riva: '#9FBCD2', fiume: '#A9C5DA',
  edificio: '#D7D3CB', edificioBordo: '#C6C1B8',
  pista: '#C8CAC5', ferrovia: '#8E969A',
  bordo: '#C3C8C2', strada: '#FFFFFF', grande: '#F6C7A2', grandeBordo: '#DE9F74',
  testo: '#111518', testo2: '#4A5256', alone: 'rgba(243, 244, 241, .92)',
};
// Spessori delle strade in pixel della tela, per livello
const SPESSORI = {
  esterna: { grande: 4.2, principale: 2.8, terziaria: 1.7, locale: 0, servizio: 0, pedonale: 0, bordo: 1.2 },
  media:   { grande: 8, principale: 6, terziaria: 4.4, locale: 2.6, servizio: 1.3, pedonale: 0, bordo: 1.6 },
  vicina:  { grande: 24, principale: 18, terziaria: 14, locale: 10, servizio: 4.5, pedonale: 3.2, bordo: 2.6 },
};
const ORDINE_AREE = ['abitato', 'commercio', 'industria', 'aeroporto', 'campi', 'bosco', 'verde', 'sport', 'piazzale', 'parcheggio', 'scuola', 'chiesa', 'cantiere'];
const ORDINE_STRADE = ['pedonale', 'servizio', 'locale', 'terziaria', 'principale', 'grande'];

function percorso(liste, chiudi) {
  const p = new Path2D();
  for (const a of liste) {
    let x = a[0], y = a[1];
    p.moveTo(x, y);
    for (let i = 2; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; p.lineTo(x, y); }
    if (chiudi) p.closePath();
  }
  return p;
}
function preparaMappa(dati) {
  const pz = { aree: {}, strade: {} };
  for (const [k, v] of Object.entries(dati.aree)) pz.aree[k] = percorso(v, true);
  for (const [k, v] of Object.entries(dati.strade)) pz.strade[k] = percorso(v, false);
  pz.mare = percorso(dati.mare, true);
  pz.isole = percorso(dati.isole, true);
  pz.acqua = percorso(dati.acqua, true);
  pz.fiumi = percorso(dati.fiumi, false);
  pz.ferrovie = percorso(dati.ferrovie, false);
  pz.edifici = percorso(dati.edifici, true);
  pz.piste = dati.piste.map(p => ({ l: p.l, p: percorso([p.p], false) }));
  return pz;
}
function disegnaTela(dati, pz, livello, larghezza, testoPx) {
  const [x0, y0, x1, y1] = dati.zone[livello];
  const W = larghezza, H = Math.round(larghezza * (y1 - y0) / (x1 - x0));
  const tela = document.createElement('canvas');
  tela.width = W; tela.height = H;
  let c = tela.getContext('2d');
  const s = W / (x1 - x0);                       // pixel per unità (mezzo metro)
  const sp = SPESSORI[livello];
  const px = v => v / s;                         // pixel -> unità
  c.fillStyle = STILE.terra; c.fillRect(0, 0, W, H);
  c.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
  c.lineJoin = 'round'; c.lineCap = 'round';

  for (const k of ORDINE_AREE) if (pz.aree[k]) { c.fillStyle = STILE[k] || STILE.abitato; c.fill(pz.aree[k]); }
  c.fillStyle = STILE.mare; c.fill(pz.mare); c.fill(pz.acqua);
  c.fillStyle = STILE.terra; c.fill(pz.isole);
  c.strokeStyle = STILE.riva; c.lineWidth = px(livello === 'esterna' ? 1.2 : 2); c.stroke(pz.mare);
  c.strokeStyle = STILE.fiume; c.lineWidth = px(livello === 'vicina' ? 6 : 2); c.stroke(pz.fiumi);
  if (livello === 'vicina') {
    c.fillStyle = STILE.edificio; c.fill(pz.edifici);
    c.strokeStyle = STILE.edificioBordo; c.lineWidth = px(1.2); c.stroke(pz.edifici);
  }
  c.strokeStyle = STILE.pista;
  for (const p of pz.piste) { c.lineWidth = Math.max(px(2), p.l / dati.unita); c.lineCap = 'butt'; c.stroke(p.p); }
  c.lineCap = 'round';
  // Ferrovia: linea grigia con trattini chiari
  c.strokeStyle = STILE.ferrovia; c.lineWidth = px(livello === 'vicina' ? 6 : 2.2); c.stroke(pz.ferrovie);
  if (livello !== 'esterna') {
    c.setLineDash([px(livello === 'vicina' ? 18 : 6), px(livello === 'vicina' ? 18 : 6)]);
    c.strokeStyle = STILE.terra; c.lineWidth = px(livello === 'vicina' ? 3 : 1); c.stroke(pz.ferrovie);
    c.setLineDash([]);
  }
  // Strade: prima tutti i bordi, poi il riempimento
  for (const k of ORDINE_STRADE) {
    const l = sp[k]; if (!l || !pz.strade[k]) continue;
    c.strokeStyle = k === 'grande' ? STILE.grandeBordo : STILE.bordo;
    c.lineWidth = px(l + sp.bordo * 2); c.stroke(pz.strade[k]);
  }
  for (const k of ORDINE_STRADE) {
    const l = sp[k]; if (!l || !pz.strade[k]) continue;
    c.strokeStyle = k === 'grande' ? STILE.grande : STILE.strada;
    c.lineWidth = px(l); c.stroke(pz.strade[k]);
  }

  // Scritte (in pixel della tela). Per i livelli esterno e medio vanno su una tela trasparente a parte,
  // così possono sparire prima del fondo quando arriva il livello più dettagliato.
  c.setTransform(1, 0, 0, 1, 0, 0);
  let scritte = null, base = tela;
  if (livello !== 'vicina') {
    scritte = document.createElement('canvas');
    scritte.width = W; scritte.height = H;
    c = scritte.getContext('2d');
  }
  const occupati = [];
  const libero = (r) => occupati.every(o => r.x1 < o.x0 || r.x0 > o.x1 || r.y1 < o.y0 || r.y0 > o.y1);
  const scrivi = (testo, x, y, ang, dim, font, colore, maxLarg) => {
    c.font = font.replace('#', dim + 'px');
    const w = c.measureText(testo).width;
    if (maxLarg && w > maxLarg) return false;
    const co = Math.abs(Math.cos(ang)), si = Math.abs(Math.sin(ang));
    const bw = (w * co + dim * si) / 2 + dim * 0.35, bh = (w * si + dim * co) / 2 + dim * 0.35;
    const r = { x0: x - bw, x1: x + bw, y0: y - bh, y1: y + bh };
    if (r.x0 < 0 || r.y0 < 0 || r.x1 > W || r.y1 > H || !libero(r)) return false;
    occupati.push(r);
    c.save(); c.translate(x, y); c.rotate(ang);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = dim * 0.28; c.strokeStyle = STILE.alone;
    c.strokeText(testo, 0, 0); c.fillStyle = colore; c.fillText(testo, 0, 0);
    c.restore();
    return true;
  };
  const inTela = (x, y) => [(x - x0) * s, (y - y0) * s];
  // La via dell'agenzia (la prima dei nomi): sempre scritta e più marcata, spostata lungo la strada
  // quanto basta per non finire sotto il segnaposto
  if (livello === 'vicina' && dati.nomi[0]) {
    const n = dati.nomi[0], [ax, ay] = inTela(0, 0);
    let [x, y] = inTela(n.x, n.y);
    let dx = Math.cos(n.a), dy = Math.sin(n.a);
    if ((x - ax) * dx + (y - ay) * dy < 0) { dx = -dx; dy = -dy; }          // verso: lontano dall'agenzia
    c.font = '700 ' + testoPx + 'px "Hanken Grotesk", sans-serif';
    const meta = c.measureText(n.n).width / 2 + testoPx * 2.2;           // metà scritta + spazio per il segnaposto
    const lungo = (x - ax) * dx + (y - ay) * dy;
    if (lungo < meta) { x += dx * (meta - lungo); y += dy * (meta - lungo); }
    scrivi(n.n, x, y, n.a, testoPx, '700 # "Hanken Grotesk", sans-serif', STILE.testo, 0);
  }
  // l'agenzia: niente altre scritte proprio sopra il segnaposto
  { const [ax, ay] = inTela(0, 0); const m = testoPx * 1.6; occupati.push({ x0: ax - m, x1: ax + m, y0: ay - m * 2.2, y1: ay + m * 0.6 }); }
  if (livello === 'vicina' || livello === 'media') {
    dati.nomi.forEach((n, i) => {
      if (livello === 'media' && n.cl === 'locale') return;
      if (i === 0 && livello === 'vicina') return;
      const [x, y] = inTela(n.x, n.y);
      scrivi(n.n, x, y, n.a, testoPx * (livello === 'media' ? 0.85 : 1), '500 # "Hanken Grotesk", sans-serif', STILE.testo2, n.l * s * 1.05);
    });
  }
  const RANGO = { city: 0, town: 1, village: 2, suburb: 3, quarter: 4, hamlet: 4, neighbourhood: 5 };
  const luoghi = dati.luoghi.slice().sort((a, b) => RANGO[a.t] - RANGO[b.t]);
  for (const l of luoghi) {
    const rango = RANGO[l.t];
    if (livello === 'esterna' && rango > 3) continue;
    if (livello !== 'esterna' && rango < 1) continue;
    const [x, y] = inTela(l.x, l.y);
    const grande = rango <= 1;
    const dim = testoPx * (livello === 'esterna' ? (rango === 0 ? 1.7 : rango === 1 ? 1.35 : 1.05) : (grande ? 1.45 : 1.0));
    scrivi(grande ? l.n : l.n.toUpperCase(), x, y, 0, dim,
      grande ? '600 # Literata, Georgia, serif' : '650 # "Hanken Grotesk", sans-serif', grande ? STILE.testo : STILE.testo2);
  }
  return { base, scritte };
}

/* ==========================================================================
   Aereo bianco, costruito qui (muso verso +z, ali lungo x, su = +y; lunghezza 1)
   ========================================================================== */
function creaAereo() {
  const g = new Group();
  const bianco = new MeshStandardMaterial({ color: 0xf7f8f6, roughness: 0.42, metalness: 0.08, transparent: true });
  const grigio = new MeshStandardMaterial({ color: 0xc9ced1, roughness: 0.5, metalness: 0.2, transparent: true });
  const scuro = new MeshStandardMaterial({ color: 0x23303a, roughness: 0.3, metalness: 0.1, transparent: true });
  const profilo = [[0, -0.5], [0.012, -0.49], [0.026, -0.44], [0.042, -0.34], [0.05, -0.2], [0.052, 0.0], [0.052, 0.28], [0.048, 0.36], [0.04, 0.42], [0.028, 0.465], [0.012, 0.492], [0, 0.5]]
    .map(([r, y]) => new Vector2(r, y));
  const fusoliera = new LatheGeometry(profilo, 28);
  fusoliera.rotateX(Math.PI / 2);
  fusoliera.scale(1, 1.06, 1);
  g.add(new Mesh(fusoliera, bianco));
  // finestrini della cabina di pilotaggio
  const vetro = new Mesh(new SphereGeometry(0.03, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), scuro);
  vetro.scale.set(1.25, 0.55, 1.1); vetro.position.set(0, 0.026, 0.44); vetro.rotation.x = 0.55;
  g.add(vetro);
  const piatto = (punti, spessore) => {
    const s = new Shape();
    punti.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    const geo = new ExtrudeGeometry(s, { depth: spessore, bevelEnabled: true, bevelThickness: spessore * 0.4, bevelSize: spessore * 0.5, bevelSegments: 2 });
    geo.translate(0, 0, -spessore / 2);
    return geo;
  };
  // Ali a freccia (nel piano x–z: y della forma = verso la coda)
  const ala = piatto([[0, -0.13], [0.5, 0.1], [0.52, 0.16], [0.47, 0.17], [0, 0.11]], 0.012);
  ala.rotateX(Math.PI / 2);
  const alaD = new Mesh(ala, bianco); alaD.rotation.z = 0.06; alaD.position.set(0.03, -0.018, 0.02);
  const alaS = new Mesh(ala.clone().scale(-1, 1, 1), bianco); alaS.rotation.z = -0.06; alaS.position.set(-0.03, -0.018, 0.02);
  g.add(alaD, alaS);
  // Piani di coda
  const coda = piatto([[0, -0.06], [0.17, 0.04], [0.18, 0.08], [0.15, 0.085], [0, 0.04]], 0.008);
  coda.rotateX(Math.PI / 2);
  const codaD = new Mesh(coda, bianco); codaD.position.set(0.01, 0.01, -0.4);
  const codaS = new Mesh(coda.clone().scale(-1, 1, 1), bianco); codaS.position.set(-0.01, 0.01, -0.4);
  g.add(codaD, codaS);
  // Deriva
  const deriva = piatto([[0, 0], [0.2, 0.02], [0.2, 0.1], [0.04, 0.13], [-0.03, 0.12]].map(([y, z]) => [z, y]), 0.01);
  deriva.rotateY(-Math.PI / 2);
  const der = new Mesh(deriva, bianco); der.position.set(0, 0.04, -0.33); der.rotation.x = 0;
  g.add(der);
  // Motori sotto le ali
  const motore = new CylinderGeometry(0.024, 0.02, 0.13, 20, 1, false);
  motore.rotateX(Math.PI / 2);
  for (const x of [0.17, -0.17]) {
    const m = new Mesh(motore, grigio); m.position.set(x, -0.05, 0.06); g.add(m);
    const presa = new Mesh(new CylinderGeometry(0.018, 0.018, 0.004, 20), scuro);
    presa.rotation.x = Math.PI / 2; presa.position.set(x, -0.05, 0.127); g.add(presa);
  }
  g.userData.materiali = [bianco, grigio, scuro];
  g.userData.motori = [new Vector3(0.17, -0.05, -0.02), new Vector3(-0.17, -0.05, -0.02)];
  return g;
}

/* ==========================================================================
   Scena
   ========================================================================== */
export async function avvia(canvas, opz) {
  const mobile = !!opz.mobile;
  const base = opz.base || 'dati/intro/';
  const v = opz.versione ? '?v=' + opz.versione : '';
  const suAvanzamento = opz.suAvanzamento || (() => {});

  const renderer = new WebGLRenderer({ canvas, antialias: !mobile, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opz.esporta });
  renderer.setClearColor(0x05070a, 1);
  renderer.toneMapping = NoToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.autoClear = false;
  const maxTex = renderer.capabilities.maxTextureSize;
  const grande = !mobile && maxTex >= 4096;

  /* ---------- file da scaricare (pesi stimati in KB, per la barra) ---------- */
  const FILE = grande
    ? { giorno: ['terra-giorno-4096.webp', 535], notte: ['terra-notte-4096.webp', 117], nuvole: ['terra-nuvole-2048.webp', 350], italia: ['italia-2048.webp', 365], sicilia: ['sicilia-1056.webp', 40], etna: ['etna-1536.webp', 120], mappa: ['mappa.json', 905] }
    : { giorno: ['terra-giorno-2048.webp', 195], notte: ['terra-notte-2048.webp', 30], nuvole: ['terra-nuvole-1024.webp', 103], italia: ['italia-1024.webp', 110], sicilia: ['sicilia-1056.webp', 40], etna: ['etna-1024.webp', 71], mappa: ['mappa.json', 905] };
  const stato = {};
  for (const [k, [, kb]] of Object.entries(FILE)) stato[k] = { n: 0, tot: kb * 1024 };
  const avanzamento = () => {
    let n = 0, tot = 0;
    for (const s of Object.values(stato)) { n += Math.min(s.n, s.tot); tot += s.tot; }
    suAvanzamento(tot ? n / tot : 0);
  };
  const scaricaFile = k => scarica(base + FILE[k][0] + v, (n, tot) => { if (tot) stato[k].tot = tot; stato[k].n = n; avanzamento(); });
  const promesse = {};
  for (const k of Object.keys(FILE)) promesse[k] = scaricaFile(k);
  const [bGiorno, bNotte, bNuvole, bItalia, bSicilia, bEtna, bMappa] = await Promise.all(['giorno', 'notte', 'nuvole', 'italia', 'sicilia', 'etna', 'mappa'].map(k => promesse[k]));
  const [iGiorno, iNotte, iNuvole, iItalia, iSicilia, iEtna] = await Promise.all([bGiorno, bNotte, bNuvole, bItalia, bSicilia, bEtna].map(immagineDa));
  const datiMappa = JSON.parse(await bMappa.text());

  /* ---------- scena e telecamera ---------- */
  const scena = new Scene();
  const cielo = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.01, 10);
  const camCielo = new PerspectiveCamera(38, 1, 0.1, 100);
  const dirSole = vettore(SOLE.lon, SOLE.lat, 1).normalize();

  /* ---------- stelle ---------- */
  {
    const n = mobile ? 1400 : 3200, pos = new Float32Array(n * 3), lum = new Float32Array(n);
    const rnd = generatore(7);
    for (let i = 0; i < n; i++) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      pos.set([Math.cos(a) * r * 50, u * 50, Math.sin(a) * r * 50], i * 3);
      lum[i] = Math.pow(rnd(), 3.2);
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('lum', new BufferAttribute(lum, 1));
    const mat = new ShaderMaterial({
      uniforms: { dpr: { value: 1 }, vis: { value: 1 } },
      vertexShader: `attribute float lum; varying float vL; uniform float dpr;
        void main(){ vL = lum; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_PointSize = (0.8 + lum*2.2) * dpr; }`,
      fragmentShader: `varying float vL; uniform float vis;
        void main(){ vec2 d = gl_PointCoord - .5; float a = smoothstep(.5,.15,length(d));
          gl_FragColor = vec4(mix(vec3(.75,.82,1.),vec3(1.,.97,.9),vL) * (.35 + vL*.9), a * vis); }`,
      transparent: true, depthWrite: false,
    });
    cielo.add(new Points(geo, mat));
    cielo.userData.mat = mat;
  }

  /* ---------- Terra ---------- */
  const tGiorno = texture(iGiorno), tNotte = texture(iNotte), tNuvole = texture(iNuvole, false);
  const tItalia = texture(iItalia), tSicilia = texture(iSicilia), tEtna = texture(iEtna);
  tNuvole.wrapS = RepeatWrapping;   // le nuvole girano intorno alla Terra
  const z4 = z => [z.lonMin, z.latMin, z.lonMax, z.latMax];
  const uTerra = {
    tGiorno: { value: tGiorno }, tNotte: { value: tNotte }, tItalia: { value: tItalia }, tSicilia: { value: tSicilia }, tEtna: { value: tEtna },
    zItalia: { value: z4(ZONE.italia) }, zSicilia: { value: z4(ZONE.sicilia) }, zEtna: { value: z4(ZONE.etna) },
    sole: { value: dirSole }, camPos: { value: new Vector3() }, alone: { value: 1 }, foschia: { value: 0 },
  };
  const segmenti = mobile ? [128, 64] : [192, 96];
  const terra = new Mesh(new SphereGeometry(1, segmenti[0], segmenti[1]), new ShaderMaterial({
    uniforms: uTerra,
    vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `
      uniform sampler2D tGiorno, tNotte, tItalia, tSicilia, tEtna;
      uniform vec4 zItalia, zSicilia, zEtna;
      uniform vec3 sole, camPos; uniform float alone, foschia;
      varying vec3 vPos;
      vec3 toppa(vec3 col, sampler2D t, vec4 z, vec2 ll, float bordo){
        vec2 q = vec2((ll.x - z.x)/(z.z - z.x), (z.w - ll.y)/(z.w - z.y));
        vec2 m = min(q, 1. - q) * vec2(z.z - z.x, z.w - z.y);
        float w = smoothstep(0., bordo, min(m.x, m.y));
        vec3 c = texture2D(t, clamp(q, 0., 1.)).rgb;
        return mix(col, c, w);
      }
      void main(){
        vec3 n = normalize(vPos);
        vec2 ll = vec2(degrees(atan(-n.z, n.x)), degrees(asin(clamp(n.y, -1., 1.))));
        vec2 uv = vec2(ll.x / 360. + .5, .5 - ll.y / 180.);
        vec3 col = texture2D(tGiorno, uv).rgb;
        col = toppa(col, tItalia, zItalia, ll, 1.2);
        col = toppa(col, tSicilia, zSicilia, ll, .35);
        col = toppa(col, tEtna, zEtna, ll, .07);
        vec3 V = normalize(camPos - vPos);
        float d = dot(n, sole);
        float giorno = smoothstep(-.16, .22, d);
        float acqua = smoothstep(.015, .09, col.b - max(col.r, col.g * .92));
        vec3 c = col * clamp(.3 + d * 1.02, 0., 1.18) * giorno;
        // riflesso del sole sul mare
        vec3 h = normalize(sole + V);
        c += vec3(1., .95, .86) * pow(max(dot(n, h), 0.), 90.) * acqua * .32 * giorno;
        // luce calda sul confine tra giorno e notte
        c += vec3(1., .5, .2) * .08 * exp(-pow(d / .1, 2.)) * (1. - acqua);
        // luci delle città nel lato in ombra
        float luci = texture2D(tNotte, uv).r;
        c += vec3(1., .74, .44) * luci * 1.35 * (1. - smoothstep(-.2, .06, d));
        // atmosfera sul bordo del disco
        float bordo = pow(1. - max(dot(n, V), 0.), 2.6);
        c = mix(c, vec3(.36, .6, 1.) * (.25 + giorno * .9), bordo * .75 * alone);
        c = mix(c, vec3(.62, .75, .92) * (.3 + giorno * .7), foschia);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  scena.add(terra);

  // Atmosfera intorno al disco
  const uAtmo = { sole: { value: dirSole }, vis: { value: 1 } };
  const atmosfera = new Mesh(new SphereGeometry(1.028, 96, 48), new ShaderMaterial({
    uniforms: uAtmo,
    vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(normalMatrix * normal); vW = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec3 vN; varying vec3 vW; uniform vec3 sole; uniform float vis;
      void main(){ float i = pow(clamp(.66 - dot(vN, vec3(0.,0.,1.)), 0., 1.), 3.2);
        float l = smoothstep(-.35, .45, dot(vW, sole));
        gl_FragColor = vec4(vec3(.32,.58,1.) * i * (.15 + l * 1.4) * vis, 1.);
        #include <colorspace_fragment>
      }`,
    side: BackSide, blending: AdditiveBlending, transparent: true, depthWrite: false,
  }));
  scena.add(atmosfera);

  // Nuvole: una sfera appena sopra la Terra che gira piano
  const uNuvole = { tNuvole: { value: tNuvole }, sole: { value: dirSole }, giro: { value: 0 }, vis: { value: 1 } };
  const nuvole = new Mesh(new SphereGeometry(1.007, segmenti[0], segmenti[1]), new ShaderMaterial({
    uniforms: uNuvole,
    vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tNuvole; uniform vec3 sole; uniform float giro, vis; varying vec3 vPos;
      void main(){ vec3 n = normalize(vPos);
        vec2 uv = vec2(degrees(atan(-n.z, n.x)) / 360. + .5 - giro, .5 - degrees(asin(clamp(n.y,-1.,1.))) / 180.);
        float c = texture2D(tNuvole, uv).r;
        float a = smoothstep(.12, .85, c) * .92;
        float d = dot(n, sole);
        vec3 col = vec3(1.) * clamp(.12 + d * 1.1, .03, 1.) + vec3(1., .55, .3) * .12 * exp(-pow(d / .12, 2.));
        gl_FragColor = vec4(col, a * vis * smoothstep(-.35, .05, d) + a * vis * .08);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  }));
  scena.add(nuvole);

  /* ---------- luci per l'aereo ---------- */
  const luceSole = new DirectionalLight(0xfff6ea, 2.4);
  luceSole.position.copy(dirSole).multiplyScalar(10);
  scena.add(luceSole, luceSole.target);
  scena.add(new HemisphereLight(0xbcd6ff, 0x1b2733, 0.75));

  /* ---------- telecamera: fotogrammi chiave ---------- */
  // Inquadrature: centro (lon, lat), oppure altezza fissa (in raggi), oppure zona da far stare (km)
  const orizzontale = () => camera.aspect >= 0.95;
  const largo = () => orizzontale() && larg >= 900;          // titolo a sinistra, Terra a destra
  const FINALE_KM = () => (orizzontale() ? [2.5, 1.5] : [1.25, 2.1]);
  function fotogrammi() {
    const asp = camera.aspect, fv = camera.fov * GRADI / 2, fh = Math.atan(Math.tan(fv) * asp);
    const quota = (w, h) => Math.max(h / (2 * Math.tan(fv)), w / (2 * Math.tan(fh))) / R_KM;
    const disco = 1 / Math.sin(Math.min(fv, fh) * (orizzontale() ? 0.7 : 0.84)) - 1;   // la Terra intera ben dentro lo schermo
    const [fw, fhKm] = FINALE_KM();
    return [
      { p: 0.00, lon: 40, lat: 28, h: disco * 1.0 },
      { p: 0.24, lon: 31, lat: 31, h: disco * 0.9 },
      { p: 0.40, lon: 17.5, lat: 38, h: Math.min(disco * 0.42, 1.25) },
      { p: 0.52, lon: 12.6, lat: 41.4, h: quota(1250, 1380) },        // Italia
      { p: 0.63, lon: 14.15, lat: 37.55, h: quota(330, 235) },        // Sicilia
      { p: 0.73, lon: 15.0, lat: 37.62, h: quota(76, 64) },           // Etna e Catania
      // sopra Misterbianco (spostamento finito in alto), poi giù dritti verso l'agenzia
      { p: 0.79, lon: AGENZIA.lon, lat: AGENZIA.lat, h: orizzontale() ? quota(14, 10) : quota(6.5, 11) },
      { p: 0.865, lon: AGENZIA.lon, lat: AGENZIA.lat, h: quota(fw, fhKm) },   // mappa
      { p: 1.00, lon: AGENZIA.lon, lat: AGENZIA.lat, h: quota(fw, fhKm) * 0.92 },
    ];
  }
  let curve = null;
  function preparaCurve() {
    const k = fotogrammi(), xs = k.map(f => f.p);
    curve = {
      lon: curvaMonotona(xs, k.map(f => f.lon)),
      lat: curvaMonotona(xs, k.map(f => f.lat)),
      logH: curvaMonotona(xs, k.map(f => Math.log(f.h))),
    };
  }
  // Spostamento dell'inquadratura alla fine: il segnaposto non finisce sotto la scheda
  const spostamento = () => (orizzontale() ? [0.26, 0.02] : [0, 0.3]);
  // All'inizio la Terra lascia spazio al nome dell'agenzia
  const spostamentoIniziale = () => (largo() ? [0.3, -0.02] : [0, -0.2]);

  /* ---------- aereo e scia ---------- */
  const aereo = creaAereo();
  const SCALA_AEREO = 0.15;
  aereo.scale.setScalar(SCALA_AEREO);
  scena.add(aereo);
  let rotta = null;                        // punti campionati della traiettoria (con inclinazione)
  function preparaRotta() {
    // Riferimento della prima inquadratura: x a destra, y in alto, z verso chi guarda
    const k0 = fotogrammi()[0];
    const tmp = new PerspectiveCamera();
    const rf = riferimento(k0.lon, k0.lat);
    tmp.position.copy(rf.su).multiplyScalar(1 + k0.h); tmp.up.copy(rf.nord); tmp.lookAt(0, 0, 0); tmp.updateMatrixWorld();
    const X = new Vector3().setFromMatrixColumn(tmp.matrixWorld, 0), Y = new Vector3().setFromMatrixColumn(tmp.matrixWorld, 1), Z = new Vector3().setFromMatrixColumn(tmp.matrixWorld, 2);
    const P = (x, y, z) => new Vector3().addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(Z, z);
    // Arco davanti alla Terra da sinistra (sotto le scritte) a destra, poi virata e via lontano, in alto a destra
    const punti = [
      P(-2.5, -1.15, 0.2), P(-1.7, -0.72, 0.75), P(-0.9, -0.22, 1.25), P(0.0, 0.2, 1.45), P(0.85, 0.42, 1.25),
      P(1.5, 0.62, 0.55), P(1.85, 0.95, -0.45), P(2.1, 1.35, -1.7), P(2.45, 1.85, -3.4), P(2.9, 2.5, -5.8),
    ];
    const c = new CatmullRomCurve3(punti, false, 'centripetal');
    const N = 420, pos = [], avanti = [], su = [], sinistra = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      pos.push(c.getPointAt(s)); avanti.push(c.getTangentAt(s).normalize());
    }
    // inclinazione nelle curve (come un vero aereo), ammorbidita
    const banco = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const a = avanti[Math.max(0, i - 3)], b = avanti[Math.min(N, i + 3)];
      const alto = pos[i].clone().normalize();
      const sx = new Vector3().crossVectors(alto, avanti[i]).normalize();
      banco[i] = limita(-new Vector3().subVectors(b, a).dot(sx) * 9, -0.75, 0.75);
    }
    const liscio = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) { let s = 0, n = 0; for (let j = -12; j <= 12; j++) { const q = i + j; if (q >= 0 && q <= N) { s += banco[q]; n++; } } liscio[i] = s / n; }
    for (let i = 0; i <= N; i++) {
      const f = avanti[i];
      const alto = pos[i].clone().normalize();
      const u = alto.sub(f.clone().multiplyScalar(alto.dot(f))).normalize();
      u.applyAxisAngle(f, liscio[i]);
      su.push(u); sinistra.push(new Vector3().crossVectors(u, f).normalize());
    }
    rotta = { N, pos, avanti, su, sinistra };
  }
  const posaAereo = (s, out) => {
    const f = limita(s) * rotta.N, i = Math.min(rotta.N - 1, Math.floor(f)), t = f - i;
    out.pos.copy(rotta.pos[i]).lerp(rotta.pos[i + 1], t);
    out.avanti.copy(rotta.avanti[i]).lerp(rotta.avanti[i + 1], t).normalize();
    out.su.copy(rotta.su[i]).lerp(rotta.su[i + 1], t).normalize();
    out.sinistra.copy(rotta.sinistra[i]).lerp(rotta.sinistra[i + 1], t).normalize();
    return out;
  };
  const posa = { pos: new Vector3(), avanti: new Vector3(), su: new Vector3(), sinistra: new Vector3() };
  const posa2 = { pos: new Vector3(), avanti: new Vector3(), su: new Vector3(), sinistra: new Vector3() };

  // Scia: due nastri bianchi (uno per motore) rivolti verso la telecamera, che si sfumano
  const PUNTI_SCIA = mobile ? 70 : 110;
  const geoScia = new BufferGeometry();
  const posScia = new Float32Array(PUNTI_SCIA * 2 * 2 * 3), datiScia = new Float32Array(PUNTI_SCIA * 2 * 2 * 2);
  const indiciScia = [];
  for (let m = 0; m < 2; m++) for (let i = 0; i < PUNTI_SCIA - 1; i++) {
    const a = (m * PUNTI_SCIA + i) * 2;
    indiciScia.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geoScia.setIndex(indiciScia);
  geoScia.setAttribute('position', new BufferAttribute(posScia, 3));
  geoScia.setAttribute('dati', new BufferAttribute(datiScia, 2));
  const uScia = { vis: { value: 1 } };
  const scia = new Mesh(geoScia, new ShaderMaterial({
    uniforms: uScia,
    vertexShader: `attribute vec2 dati; varying vec2 vD; void main(){ vD = dati; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec2 vD; uniform float vis;
      void main(){ float lato = 1. - pow(abs(vD.y * 2. - 1.), 2.); float a = vD.x * lato * vis;
        gl_FragColor = vec4(vec3(1.), a * .85);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: DoubleSide,
  }));
  scia.frustumCulled = false;
  scena.add(scia);
  const tmpV = new Vector3(), tmpL = new Vector3(), tmpA = new Vector3();
  function aggiornaScia(s, vis) {
    const LUNGA = 0.42, STACCO = 0.012;
    const coda = Math.max(0, s - LUNGA);
    for (let m = 0; m < 2; m++) {
      const motore = aereo.userData.motori[m];
      for (let i = 0; i < PUNTI_SCIA; i++) {
        const u = i / (PUNTI_SCIA - 1);                 // 0 = coda, 1 = vicino all'aereo
        const si = coda + (s - STACCO - coda) * u;
        posaAereo(Math.max(0, si), posa2);
        // punto del motore in quel momento
        tmpA.copy(posa2.pos)
          .addScaledVector(posa2.sinistra, motore.x * SCALA_AEREO)
          .addScaledVector(posa2.su, motore.y * SCALA_AEREO)
          .addScaledVector(posa2.avanti, motore.z * SCALA_AEREO);
        tmpV.subVectors(camera.position, tmpA).normalize();
        tmpL.crossVectors(posa2.avanti, tmpV).normalize();
        const eta = 1 - u;                               // 0 appena uscita, 1 in fondo
        const largo = SCALA_AEREO * (0.012 + 0.07 * Math.pow(eta, 0.8));
        const j = (m * PUNTI_SCIA + i) * 2;
        posScia.set([tmpA.x + tmpL.x * largo, tmpA.y + tmpL.y * largo, tmpA.z + tmpL.z * largo], j * 3);
        posScia.set([tmpA.x - tmpL.x * largo, tmpA.y - tmpL.y * largo, tmpA.z - tmpL.z * largo], (j + 1) * 3);
        const a = Math.pow(1 - eta, 1.6) * morbido(0, 0.06, u) * (si > 0.001 ? 1 : 0);
        datiScia.set([a, 0], j * 2); datiScia.set([a, 1], (j + 1) * 2);
      }
    }
    geoScia.attributes.position.needsUpdate = true;
    geoScia.attributes.dati.needsUpdate = true;
    uScia.vis.value = vis;
  }

  /* ---------- nuvole da attraversare scendendo sull'Italia ---------- */
  function telaNuvola(seme) {
    const S = 256, t = document.createElement('canvas'); t.width = t.height = S;
    const c = t.getContext('2d'), rnd = generatore(seme);
    for (let i = 0; i < 70; i++) {
      const a = rnd() * Math.PI * 2, r = Math.pow(rnd(), 0.7) * S * 0.3;
      const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r * 0.75, rr = S * (0.06 + rnd() * 0.14);
      const g = c.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.55, 'rgba(250,252,255,.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, rr, 0, Math.PI * 2); c.fill();
    }
    const tx = new CanvasTexture(t); tx.colorSpace = SRGBColorSpace;
    return tx;
  }
  const texNuvola = [telaNuvola(11), telaNuvola(23), telaNuvola(37)];
  const banchi = [];
  {
    const rnd = generatore(5), N = mobile ? 16 : 30;
    const geo = new PlaneGeometry(1, 1);
    for (let i = 0; i < N; i++) {
      const lon = 14.2 + (rnd() - 0.5) * 7, lat = 39.6 + (rnd() - 0.5) * 5.5, h = 0.33 + rnd() * 0.36;
      const mat = new ShaderMaterial({
        uniforms: { t: { value: texNuvola[i % 3] }, vis: { value: 0 }, luce: { value: 1 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: `uniform sampler2D t; uniform float vis, luce; varying vec2 vUv;
          void main(){ vec4 c = texture2D(t, vUv); gl_FragColor = vec4(mix(vec3(.78,.83,.9), vec3(1.), c.a) * luce, c.a * vis);
            #include <colorspace_fragment>
          }`,
        transparent: true, depthWrite: false, side: DoubleSide,
      });
      const m = new Mesh(geo, mat);
      const p = vettore(lon, lat, 1 + h);
      m.position.copy(p);
      m.lookAt(p.clone().multiplyScalar(2));
      m.rotateZ(rnd() * Math.PI * 2);
      const lato = 0.07 + rnd() * 0.12;
      m.scale.set(lato * (1 + rnd() * 0.6), lato, 1);
      m.userData.h = h;
      m.renderOrder = 2;
      banchi.push(m); scena.add(m);
    }
  }
  // velo bianco quando si è dentro le nuvole
  const velo = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: { vis: { value: 0 } },
    vertexShader: `void main(){ gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `uniform float vis; void main(){ gl_FragColor = vec4(vec3(.96,.97,.99), vis);
      #include <colorspace_fragment>
    }`,
    transparent: true, depthTest: false, depthWrite: false,
  }));
  velo.frustumCulled = false; velo.renderOrder = 10;
  scena.add(velo);

  /* ---------- mappa di Misterbianco ---------- */
  await (document.fonts && document.fonts.load ? Promise.all([
    document.fonts.load('600 24px Literata'), document.fonts.load('500 24px "Hanken Grotesk"'),
  ]).catch(() => {}) : Promise.resolve());
  const pz = preparaMappa(datiMappa);
  // Dimensione delle scritte nella tela vicina: circa 14 px sullo schermo nell'inquadratura finale
  const larghVicina = grande ? 4096 : 2048;
  const [zx0, , zx1] = datiMappa.zone.vicina;
  const metriTexel = (zx1 - zx0) * datiMappa.unita / larghVicina;
  const metriPxFinale = FINALE_KM()[0] * 1000 / Math.max(320, canvas.clientWidth || 1200);
  const testoVicina = Math.round(14.5 * metriPxFinale / metriTexel);
  const TESTO_MEDIA = grande ? 26 : 22, LARGO_MEDIA = grande ? 2048 : 1536;
  const PXKM_MEDIA = LARGO_MEDIA / ((datiMappa.zone.media[2] - datiMappa.zone.media[0]) * datiMappa.unita / 1000);
  const tele = {
    esterna: disegnaTela(datiMappa, pz, 'esterna', grande ? 2048 : 1536, grande ? 18 : 15),
    media: disegnaTela(datiMappa, pz, 'media', LARGO_MEDIA, TESTO_MEDIA),
    vicina: disegnaTela(datiMappa, pz, 'vicina', larghVicina, limita(testoVicina, 14, 40)),
  };
  const texMappa = {}, texScritte = {};
  const comeTexture = (t, mip) => {
    const tx = new CanvasTexture(t);
    tx.flipY = false; tx.colorSpace = SRGBColorSpace; tx.anisotropy = 4;
    tx.minFilter = mip ? LinearMipmapLinearFilter : LinearFilter;
    tx.generateMipmaps = mip;
    return tx;
  };
  for (const [k, t] of Object.entries(tele)) {
    texMappa[k] = comeTexture(t.base, true);
    if (t.scritte) texScritte[k] = comeTexture(t.scritte, false);   // scritte viste quasi 1:1, senza mipmap
  }
  const z = datiMappa.zone, U = datiMappa.unita / 1000 / R_KM;          // unità della mappa -> raggi
  const [ex0, ey0, ex1, ey1] = z.esterna;
  const uMappa = {
    tE: { value: texMappa.esterna }, tM: { value: texMappa.media }, tV: { value: texMappa.vicina },
    sE: { value: texScritte.esterna }, sM: { value: texScritte.media },
    zE: { value: z.esterna }, zM: { value: z.media }, zV: { value: z.vicina }, vis: { value: 0 },
    wM: { value: 0 }, wV: { value: 0 },        // quanto mostrare i livelli più dettagliati (dipende dalla quota)
  };
  const geoMappa = new PlaneGeometry((ex1 - ex0) * U, (ey1 - ey0) * U, 1, 1);
  const mappa = new Mesh(geoMappa, new ShaderMaterial({
    uniforms: uMappa,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tE, tM, tV, sE, sM; uniform vec4 zE, zM, zV; uniform float vis, wM, wV; varying vec2 vUv;
      vec2 q(vec2 p, vec4 z){ return (p - z.xy) / (z.zw - z.xy); }
      float dentro(vec2 u, float b){ vec2 m = min(u, 1. - u); return smoothstep(0., b, min(m.x, m.y)); }
      void main(){
        vec2 p = vec2(mix(zE.x, zE.z, vUv.x), mix(zE.w, zE.y, vUv.y));     // unità: x verso est, y verso sud
        vec2 uE = q(p, zE), uM = q(p, zM), uV = q(p, zV);
        vec3 c = texture2D(tE, uE).rgb;
        vec4 s = texture2D(sE, uE);
        c = mix(c, s.rgb, s.a * (1. - wM));                       // le scritte esterne vanno via quando arriva il livello medio
        float m = dentro(uM, .06) * wM;
        c = mix(c, texture2D(tM, clamp(uM, 0., 1.)).rgb, m);
        s = texture2D(sM, clamp(uM, 0., 1.));
        c = mix(c, s.rgb, s.a * m * (1. - smoothstep(0., .45, wV)));
        c = mix(c, texture2D(tV, clamp(uV, 0., 1.)).rgb, dentro(uV, .09) * wV);
        gl_FragColor = vec4(c, vis * dentro(uE, .05));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  }));
  {
    const rf = riferimento(AGENZIA.lon, AGENZIA.lat);
    const cx = (ex0 + ex1) / 2 * U, cy = (ey0 + ey1) / 2 * U;           // centro della zona (y verso sud)
    mappa.position.copy(rf.su).addScaledVector(rf.est, cx).addScaledVector(rf.nord, -cy);
    mappa.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(rf.est, rf.nord, rf.su));
    mappa.renderOrder = 1;
    scena.add(mappa);
  }

  /* ---------- dimensioni ---------- */
  let larg = 1, alt = 1, dpr = 1;
  function dimensiona(w, h) {
    larg = Math.max(1, Math.round(w || canvas.clientWidth));
    alt = Math.max(1, Math.round(h || canvas.clientHeight));
    dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(larg, alt, false);
    camera.aspect = camCielo.aspect = larg / alt;
    camera.fov = camCielo.fov = camera.aspect < 0.95 ? 50 : 38;
    cielo.userData.mat.uniforms.dpr.value = dpr;
    preparaCurve();
    preparaRotta();
  }
  dimensiona();

  /* ---------- disegno di un fotogramma ---------- */
  const rf0 = { est: new Vector3(), nord: new Vector3(), su: new Vector3() };
  let ultimoP = -1;
  function posiziona(p) {
    const lon = curve.lon(p), lat = curve.lat(p), h = Math.exp(curve.logH(p));
    const r = riferimento(lon, lat);
    rf0.est.copy(r.est); rf0.nord.copy(r.nord); rf0.su.copy(r.su);
    camera.position.copy(r.su).multiplyScalar(1 + h);
    camera.up.copy(r.nord);
    camera.lookAt(0, 0, 0);
    // vicino e lontano adatti alla quota (precisione della profondità)
    const orizzonte = Math.sqrt(h * (2 + h));
    camera.near = Math.max(h * 0.25, 1e-6);
    camera.far = Math.min(1 + h + 1.2, orizzonte * 1.6 + 0.05) + 0.02;
    camera.updateProjectionMatrix();
    const [sx, sy] = spostamento(), f = morbido(0.74, 0.865, p);
    const [ix, iy] = spostamentoIniziale(), fi = 1 - morbido(0.16, 0.4, p);
    camera.projectionMatrix.elements[8] = -(sx * f + ix * fi);
    camera.projectionMatrix.elements[9] = -(sy * f + iy * fi);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    // le stelle hanno la loro telecamera (stessa direzione e stesso spostamento, altra profondità)
    camCielo.quaternion.copy(camera.quaternion);
    camCielo.updateProjectionMatrix();
    camCielo.projectionMatrix.elements[8] = camera.projectionMatrix.elements[8];
    camCielo.projectionMatrix.elements[9] = camera.projectionMatrix.elements[9];
    camCielo.projectionMatrixInverse.copy(camCielo.projectionMatrix).invert();
    camCielo.updateMatrixWorld();
    return h;
  }

  function disegna(p, tempo = 0) {
    p = limita(p);
    const h = posiziona(p);
    uTerra.camPos.value.copy(camera.position);
    uTerra.alone.value = morbido(0.05, 0.6, h);
    uTerra.foschia.value = 0.1 * morbido(0.02, 0.12, h) * (1 - morbido(0.5, 1.4, h));
    uAtmo.vis.value = morbido(0.12, 0.5, h);
    uNuvole.vis.value = morbido(0.07, 0.4, h);
    uNuvole.giro.value = (tempo * 0.0012) % 1;
    cielo.userData.mat.uniforms.vis.value = morbido(0.3, 1.0, h);

    // Aereo: vola nell'arco, poi vira e si allontana lasciando la scia
    const sAereo = 0.06 + 0.94 * Math.pow(tratto(p, 0, 0.46), 0.92);
    const visAereo = 1 - morbido(0.4, 0.47, p);
    aereo.visible = visAereo > 0.002;
    if (aereo.visible) {
      posaAereo(sAereo, posa);
      aereo.position.copy(posa.pos);
      aereo.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(posa.sinistra, posa.su, posa.avanti));
      for (const m of aereo.userData.materiali) m.opacity = visAereo;
    }
    const visScia = 1 - morbido(0.42, 0.52, p);
    scia.visible = visScia > 0.002;
    if (scia.visible) aggiornaScia(sAereo, visScia);

    // Banchi di nuvole: visibili solo mentre ci si passa in mezzo
    // (finite prima dell'inquadratura dell'Italia, qualunque sia la forma dello schermo)
    const dentroNuvole = morbido(1.15, 0.8, h) * (1 - morbido(0.47, 0.505, p));
    let veloMax = 0;
    for (const b of banchi) {
      const dz = h - b.userData.h;
      const vis = dz <= 0 ? 0 : dentroNuvole * morbido(0, 0.08, dz) * (1 - morbido(0.55, 0.9, dz) * 0.5);
      b.material.uniforms.vis.value = vis * 0.95;
      b.visible = vis > 0.002;
      if (dz > 0 && dz < 0.05) veloMax = Math.max(veloMax, (1 - dz / 0.05) * dentroNuvole);
    }
    velo.material.uniforms.vis.value = Math.min(0.55, veloMax * 0.6) * morbido(0.25, 0.35, h);
    velo.visible = velo.material.uniforms.vis.value > 0.002;

    // Mappa: compare scendendo verso Misterbianco
    uMappa.vis.value = morbido(0.765, 0.83, p);
    mappa.visible = uMappa.vis.value > 0.001;
    // livello della mappa secondo i km di terreno inquadrati in larghezza: scritte sempre di misura giusta
    const fhMezzo = Math.atan(Math.tan(camera.fov * GRADI / 2) * camera.aspect);
    const kmLargo = 2 * h * R_KM * Math.tan(fhMezzo);
    // livello medio quando le sue scritte arrivano a circa 12 px sullo schermo
    const kmMedia = TESTO_MEDIA * 0.85 * larg / (PXKM_MEDIA * 12);
    uMappa.wM.value = 1 - morbido(kmMedia * 0.95, kmMedia * 1.3, kmLargo);
    const fw0 = FINALE_KM()[0];
    uMappa.wV.value = 1 - morbido(fw0 * 1.25, fw0 * 1.9, kmLargo);

    renderer.clear();
    renderer.render(cielo, camCielo);
    renderer.render(scena, camera);
    ultimoP = p;
  }

  /* ---------- da coordinate a schermo ---------- */
  const tmpP = new Vector3(), tmpN = new Vector3();
  function proietta(lon, lat, quotaM = 0) {
    vettore(lon, lat, 1 + quotaM / 1000 / R_KM, tmpP);
    tmpN.copy(tmpP).normalize();
    const visibile = tmpN.dot(tmpV.subVectors(camera.position, tmpP)) > 0;
    tmpP.project(camera);
    return { x: (tmpP.x + 1) / 2 * larg, y: (1 - tmpP.y) / 2 * alt, visibile: visibile && tmpP.z < 1 };
  }

  /* ---------- immagini fisse (per la versione semplice) ---------- */
  async function esporta(w, h, p, tipo = 'image/webp', qualita = 0.86) {
    const vecchie = [larg, alt, dpr];
    renderer.setPixelRatio(1);
    dimensiona(w, h);
    renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    disegna(p, 0);
    const blob = await new Promise(r => canvas.toBlob(r, tipo, qualita));
    dimensiona(vecchie[0], vecchie[1]);
    disegna(ultimoP < 0 ? 0 : ultimoP, 0);
    return blob;
  }

  renderer.compile(scena, camera);
  disegna(0, 0);

  return {
    disegna, proietta, esporta,
    dimensiona: () => { dimensiona(); disegna(ultimoP < 0 ? 0 : ultimoP); },
    distruggi() {
      renderer.dispose();
      scena.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const val of Object.values(o.material.uniforms || {})) if (val.value && val.value.isTexture) val.value.dispose(); o.material.dispose(); } });
      Object.values(texMappa).forEach(t => t.dispose());
      Object.values(texScritte).forEach(t => t.dispose());
      [tGiorno, tNotte, tNuvole, tItalia, tSicilia, tEtna].forEach(t => t.dispose());
    },
  };
}
