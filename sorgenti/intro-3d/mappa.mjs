/* ==========================================================================
   360 gradi – intro 3D: mappa di Misterbianco dai dati OpenStreetMap
   Legge i tre file scaricati con Overpass (vedi LEGGIMI.md):
     osm-esterno.json      strade principali, ferrovie, costa, aeroporto, quartieri, nomi dei paesi
     osm-misterbianco.json tutte le strade e gli spazi verdi attorno a Misterbianco
     osm-edifici.json      edifici attorno all'agenzia, campi e giardini
   e scrive dati/intro/mappa.json: forme semplificate, in mezzi metri dal punto
   dell'agenzia (x verso est, y verso sud), ogni linea come [x0, y0, dx1, dy1, ...].
   La mappa vera e propria viene disegnata nel browser (scena.js).
   Dati © OpenStreetMap contributors, licenza ODbL.
   Uso:  node mappa.mjs "<cartella dei file scaricati>" "<cartella dati/intro del sito>"
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ZONE, AGENZIA } from './zone.mjs';

const [IN, OUT] = process.argv.slice(2);
if (!IN || !OUT) { console.error('Uso: node mappa.mjs <scaricati> <uscita>'); process.exit(1); }
mkdirSync(OUT, { recursive: true });
// Alcuni file scaricati hanno le lettere accentate codificate due volte (ò diventa Ã²): le riporto a posto
const CP1252 = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88,
  0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94,
  0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };
function ripara(testo) {
  if (!/Ã|Â|Å|â€/.test(testo)) return testo;
  const byte = new Uint8Array(testo.length);
  for (let i = 0; i < testo.length; i++) {
    const c = testo.charCodeAt(i);
    if (c <= 0xFF) byte[i] = c; else if (CP1252[c] !== undefined) byte[i] = CP1252[c]; else return testo;
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(byte); } catch { return testo; }
}
const leggi = f => JSON.parse(ripara(readFileSync(join(IN, f), 'utf8'))).elements;
const esterno = leggi('osm-esterno.json');
const misterbianco = leggi('osm-misterbianco.json');
const edifici = leggi('osm-edifici.json');

/* ---------- proiezione locale in mezzi metri ---------- */
const UNITA = 0.5;                                    // metri per unità
const KX = 111320 * Math.cos(AGENZIA.lat * Math.PI / 180) / UNITA;
const KY = 110990 / UNITA;
const px = p => [(p.lon - AGENZIA.lon) * KX, (AGENZIA.lat - p.lat) * KY];
const riquadro = z => ({ x0: (z.lonMin - AGENZIA.lon) * KX, x1: (z.lonMax - AGENZIA.lon) * KX, y0: (AGENZIA.lat - z.latMax) * KY, y1: (AGENZIA.lat - z.latMin) * KY });
const R = { esterna: riquadro(ZONE.esterna), media: riquadro(ZONE.media), vicina: riquadro(ZONE.vicina) };
const allarga = (r, m) => ({ x0: r.x0 - m, x1: r.x1 + m, y0: r.y0 - m, y1: r.y1 + m });

/* ---------- semplificazione (Douglas-Peucker) e taglio ---------- */
function semplifica(pt, tol) {
  if (pt.length < 3) return pt;
  const tieni = new Uint8Array(pt.length); tieni[0] = tieni[pt.length - 1] = 1;
  const pila = [[0, pt.length - 1]];
  while (pila.length) {
    const [a, b] = pila.pop();
    let max = 0, idx = -1;
    const [ax, ay] = pt[a], [bx, by] = pt[b], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy);
    for (let i = a + 1; i < b; i++) {
      // forme chiuse (primo punto = ultimo): distanza dal punto, non dalla retta
      const d = l < 1e-9 ? Math.hypot(pt[i][0] - ax, pt[i][1] - ay) : Math.abs((pt[i][0] - ax) * dy - (pt[i][1] - ay) * dx) / l;
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol) { tieni[idx] = 1; pila.push([a, idx], [idx, b]); }
  }
  return pt.filter((_, i) => tieni[i]);
}
const dentro = (p, r) => p[0] >= r.x0 && p[0] <= r.x1 && p[1] >= r.y0 && p[1] <= r.y1;
// Linee: tiene i tratti dentro il riquadro (con un punto in più ai bordi)
function tagliaLinea(pt, r) {
  const pezzi = []; let cur = [];
  for (let i = 0; i < pt.length; i++) {
    const a = dentro(pt[i], r);
    if (a || (i > 0 && dentro(pt[i - 1], r)) || (i < pt.length - 1 && dentro(pt[i + 1], r))) cur.push(pt[i]);
    else if (cur.length) { if (cur.length > 1) pezzi.push(cur); cur = []; }
  }
  if (cur.length > 1) pezzi.push(cur);
  return pezzi;
}
const tocca = (pt, r) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const [x, y] of pt) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return x1 >= r.x0 && x0 <= r.x1 && y1 >= r.y0 && y0 <= r.y1; };
function codifica(pt) {
  const out = []; let lx = 0, ly = 0;
  pt.forEach(([x, y], i) => { const X = Math.round(x), Y = Math.round(y); if (i === 0) out.push(X, Y); else out.push(X - lx, Y - ly); lx = X; ly = Y; });
  return out;
}
const area = pt => { let s = 0; for (let i = 0, j = pt.length - 1; i < pt.length; j = i++) s += (pt[j][0] + pt[i][0]) * (pt[j][1] - pt[i][1]); return Math.abs(s / 2); };

/* ---------- raccolta per categoria ---------- */
const uscita = {
  fonte: '© OpenStreetMap contributors (ODbL)',
  unita: UNITA, agenzia: AGENZIA,
  zone: Object.fromEntries(Object.entries(R).map(([k, r]) => [k, [Math.round(r.x0), Math.round(r.y0), Math.round(r.x1), Math.round(r.y1)]])),
  mare: [], isole: [], aree: {}, acqua: [], fiumi: [], piste: [], ferrovie: [], gallerie: [], strade: {}, edifici: [], nomi: [], luoghi: [],
};
const aggiungi = (gruppo, chiave, pt) => { (gruppo[chiave] = gruppo[chiave] || []).push(codifica(pt)); };
const visti = new Set();
const unaVolta = e => { const k = e.type + e.id; if (visti.has(k)) return false; visti.add(k); return true; };

const CLASSE = {
  motorway: 'grande', trunk: 'grande', motorway_link: 'grande', trunk_link: 'grande',
  primary: 'principale', primary_link: 'principale', secondary: 'principale', secondary_link: 'principale',
  tertiary: 'terziaria', tertiary_link: 'terziaria', unclassified: 'locale',
  residential: 'locale', living_street: 'locale', service: 'servizio', track: 'servizio',
  pedestrian: 'pedonale', footway: 'pedonale', steps: 'pedonale', path: 'pedonale', cycleway: 'pedonale',
};
const AREA = { residential: 'abitato', commercial: 'commercio', retail: 'commercio', industrial: 'industria', cemetery: 'verde', grass: 'verde', recreation_ground: 'verde', park: 'verde', garden: 'verde', playground: 'verde', pitch: 'sport', orchard: 'campi', farmland: 'campi', meadow: 'campi', vineyard: 'campi', farmyard: 'campi', grassland: 'campi', forest: 'bosco', wood: 'bosco', scrub: 'bosco', construction: 'cantiere', brownfield: 'cantiere', parking: 'parcheggio', school: 'scuola', place_of_worship: 'chiesa', aerodrome: 'aeroporto', apron: 'piazzale' };

// Nomi delle strade vicine all'agenzia: per ogni nome i tratti più lunghi
const tratti = new Map();

function strada(e, livello) {
  const cl = CLASSE[e.tags.highway]; if (!cl || !e.geometry) return;
  if (livello === 'esterno' && !['grande', 'principale', 'terziaria'].includes(cl)) return;
  const r = livello === 'esterno' ? allarga(R.esterna, 400) : allarga(R.media, 400);
  const tol = cl === 'grande' || cl === 'principale' ? 3 : 1.4;
  const pt = e.geometry.map(px);
  for (const pezzo of tagliaLinea(pt, r)) {
    const s = semplifica(pezzo, tol);
    const tipo = e.tags.tunnel === 'yes' ? 'galleria' : (e.tags.bridge === 'yes' ? 'ponte' : '');
    aggiungi(uscita.strade, cl + (tipo === 'galleria' ? '-galleria' : ''), s);
  }
  const nome = e.tags.name;
  if (nome && livello !== 'esterno' && cl !== 'pedonale' && cl !== 'servizio' && tocca(pt, R.vicina)) {
    if (!tratti.has(nome)) tratti.set(nome, []);
    tratti.get(nome).push({ pt: semplifica(pt, 1), cl });
  }
}

/* --- zona esterna --- */
const costa = [];
for (const e of esterno) {
  if (!unaVolta(e)) continue;
  const t = e.tags || {};
  if (e.type === 'node' && t.place && t.name) {
    const p = px(e);
    if (dentro(p, R.esterna)) uscita.luoghi.push({ n: t.name, t: t.place, x: Math.round(p[0]), y: Math.round(p[1]) });
    continue;
  }
  if (e.type === 'relation') {
    // aree con buchi: si usano i contorni esterni già chiusi
    const cl = AREA[t.landuse]; if (!cl) continue;
    for (const m of e.members || []) if (m.role === 'outer' && m.geometry && m.geometry.length > 3) {
      const g = m.geometry, chiuso = g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon;
      if (chiuso) aggiungi(uscita.aree, cl, semplifica(g.map(px), 6));
    }
    continue;
  }
  if (!e.geometry) continue;
  if (t.natural === 'coastline') { costa.push(e.geometry.map(px)); continue; }
  if (t.highway) { strada(e, 'esterno'); continue; }
  const pt = e.geometry.map(px);
  if (!tocca(pt, allarga(R.esterna, 1000))) continue;
  if (t.railway) {
    for (const pezzo of tagliaLinea(pt, allarga(R.esterna, 400))) (t.tunnel === 'yes' ? uscita.gallerie : uscita.ferrovie).push(codifica(semplifica(pezzo, 2)));
  } else if (t.aeroway === 'runway' || t.aeroway === 'taxiway') {
    uscita.piste.push({ l: t.aeroway === 'runway' ? 90 : 40, p: codifica(semplifica(pt, 2)) });
  } else if (t.aeroway) {
    aggiungi(uscita.aree, AREA[t.aeroway] || 'piazzale', semplifica(pt, 4));
  } else if (t.natural === 'water') {
    uscita.acqua.push(codifica(semplifica(pt, 3)));
  } else if (t.waterway === 'river') {
    for (const pezzo of tagliaLinea(pt, allarga(R.esterna, 400))) uscita.fiumi.push(codifica(semplifica(pezzo, 3)));
  } else if (t.landuse && AREA[t.landuse]) {
    if (area(pt) > 4 * 4 * 400) aggiungi(uscita.aree, AREA[t.landuse], semplifica(pt, 5));
  }
}

/* --- costa: si uniscono i tratti e si chiude il mare verso est --- */
{
  const chiave = p => Math.round(p[0]) + ',' + Math.round(p[1]);
  const linee = costa.slice();
  const catene = [];
  while (linee.length) {
    let c = linee.pop();
    let cambiato = true;
    while (cambiato) {
      cambiato = false;
      for (let i = 0; i < linee.length; i++) {
        const l = linee[i];
        if (chiave(l[0]) === chiave(c[c.length - 1])) { c = c.concat(l.slice(1)); linee.splice(i, 1); cambiato = true; break; }
        if (chiave(l[l.length - 1]) === chiave(c[0])) { c = l.concat(c.slice(1)); linee.splice(i, 1); cambiato = true; break; }
      }
    }
    catene.push(c);
  }
  const lim = allarga(R.esterna, 2000);
  for (const c of catene) {
    const chiusa = chiave(c[0]) === chiave(c[c.length - 1]);
    if (chiusa) { if (tocca(c, lim)) uscita.isole.push(codifica(semplifica(c, 2))); continue; }
    for (const pezzo of tagliaLinea(c, lim)) {
      if (pezzo.length < 2) continue;
      // da nord a sud, poi si chiude passando dal bordo est
      const p = pezzo[0][1] < pezzo[pezzo.length - 1][1] ? pezzo : pezzo.slice().reverse();
      const s = semplifica(p, 2);
      const est = lim.x1 + 4000;
      s.push([est, s[s.length - 1][1] + 4000], [est, s[0][1] - 4000], [s[0][0], s[0][1] - 4000]);
      uscita.mare.push(codifica(s));
    }
  }
  console.log('costa:', catene.length, 'catene,', uscita.mare.length, 'tratti di mare,', uscita.isole.length, 'isolotti');
}

/* --- zona di Misterbianco: tutte le strade e il verde --- */
for (const e of misterbianco) {
  if (e.type !== 'way' || !e.geometry) continue;
  const t = e.tags || {};
  if (!unaVolta(e)) continue;               // le strade principali ci sono già dalla zona esterna
  if (t.highway) { strada(e, 'medio'); continue; }
  const cl = AREA[t.leisure] || AREA[t.landuse];
  const pt = e.geometry.map(px);
  if (cl && tocca(pt, allarga(R.media, 400))) aggiungi(uscita.aree, cl, semplifica(pt, 1.5));
}

/* --- edifici e campi attorno all'agenzia --- */
for (const e of edifici) {
  if (e.type !== 'way' || !e.geometry || !unaVolta(e)) continue;
  const t = e.tags || {};
  const pt = e.geometry.map(px);
  if (t.building) {
    if (tocca(pt, allarga(R.vicina, 100))) uscita.edifici.push(codifica(semplifica(pt, 0.8)));
    continue;
  }
  const cl = AREA[t.landuse] || AREA[t.natural] || AREA[t.amenity];
  if (cl && tocca(pt, allarga(R.media, 400))) aggiungi(uscita.aree, cl, semplifica(pt, 1.5));
}

/* --- etichette delle strade: punto e direzione nel tratto più dritto e lungo --- */
for (const [nome, lista] of tratti) {
  const candidati = [];
  for (const { pt, cl } of lista) {
    for (let i = 0; i < pt.length - 1; i++) {
      const [ax, ay] = pt[i], [bx, by] = pt[i + 1];
      const l = Math.hypot(bx - ax, by - ay);
      const m = [(ax + bx) / 2, (ay + by) / 2];
      if (l * UNITA < 60 || !dentro(m, R.vicina)) continue;
      let ang = Math.atan2(by - ay, bx - ax);
      if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
      candidati.push({ x: Math.round(m[0]), y: Math.round(m[1]), a: +ang.toFixed(3), l: Math.round(l), cl });
    }
  }
  candidati.sort((a, b) => b.l - a.l);
  // al massimo tre etichette per via, ben distanti tra loro
  const scelti = [];
  for (const c of candidati) {
    if (scelti.length >= 3) break;
    if (scelti.every(s => Math.hypot(s.x - c.x, s.y - c.y) * UNITA > 500)) scelti.push(c);
  }
  for (const s of scelti) uscita.nomi.push({ n: nome, ...s });
}
// prima le vie più importanti e quella dell'agenzia
const PESO = { principale: 0, terziaria: 1, locale: 2 };
uscita.nomi.sort((a, b) => (b.n === 'Via Nunzio Caudullo') - (a.n === 'Via Nunzio Caudullo') || (PESO[a.cl] - PESO[b.cl]) || b.l - a.l);

const testo = JSON.stringify(uscita);
writeFileSync(join(OUT, 'mappa.json'), testo);
const conta = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.length]));
console.log('strade', conta(uscita.strade));
console.log('aree', conta(uscita.aree));
console.log('edifici', uscita.edifici.length, 'nomi', uscita.nomi.length, 'luoghi', uscita.luoghi.length, 'ferrovie', uscita.ferrovie.length, 'piste', uscita.piste.length);
console.log('mappa.json', (testo.length / 1024).toFixed(0), 'KB');
