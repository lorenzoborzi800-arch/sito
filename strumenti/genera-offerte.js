/* ==========================================================================
   Trasforma le offerte salvate dal pannello (contenuti/offerte/*.json)
   nel file js/offerte.js che il sito legge.
   Netlify lo esegue da solo a ogni salvataggio. A mano: node strumenti/genera-offerte.js
   ========================================================================== */
const fs = require('fs');
const path = require('path');

const radice = path.join(__dirname, '..');
const cartella = path.join(radice, 'contenuti', 'offerte');

const CATEGORIE = {
  mare: 'Mare',
  eolie: 'Isole Eolie',
  crociere: 'Crociere',
  citta: 'Città',
  nozze: 'Viaggi di nozze',
  gruppi: 'Viaggi di gruppo',
  gite: 'Gite scolastiche'
};

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
  'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

const pulito = (v) => (v == null ? '' : String(v).trim());

function data(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(pulito(v));
  if (!m) return null;
  return { a: +m[1], m: +m[2], g: +m[3], utc: Date.UTC(+m[1], +m[2] - 1, +m[3]) };
}

// "12–19 giugno 2027", "28 giugno – 5 luglio 2027", "30 dicembre 2027 – 2 gennaio 2028"
function periodoDaDate(p, r) {
  const intera = (d) => d.g + ' ' + MESI[d.m - 1] + ' ' + d.a;
  if (!p) return r ? 'Ritorno il ' + intera(r) : '';
  if (!r || r.utc <= p.utc) return intera(p);
  if (p.a !== r.a) return intera(p) + ' – ' + intera(r);
  if (p.m !== r.m) return p.g + ' ' + MESI[p.m - 1] + ' – ' + intera(r);
  return p.g + '–' + intera(r);
}

function durataDaDate(p, r) {
  if (!p || !r || r.utc < p.utc) return '';
  const notti = Math.round((r.utc - p.utc) / 86400000);
  if (notti === 0) return '1 giorno';
  return (notti + 1) + ' giorni e ' + notti + (notti === 1 ? ' notte' : ' notti');
}

// "390" o "1.250" diventano "390 €"; un testo libero resta com'è
function prezzo(v) {
  const t = pulito(v);
  return /^\d[\d.\s]*(,\d{1,2})?$/.test(t) ? t + ' €' : t;
}

function leggi() {
  if (!fs.existsSync(cartella)) return [];
  return fs.readdirSync(cartella)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        return { file: f, ...JSON.parse(fs.readFileSync(path.join(cartella, f), 'utf8')) };
      } catch (e) {
        throw new Error('Offerta non leggibile (' + f + '): ' + e.message);
      }
    });
}

const posizione = (o) => (Number.isFinite(o.ordine) ? o.ordine : Infinity);

const offerte = leggi()
  .sort((a, b) =>
    (posizione(a) - posizione(b) || 0) ||
    pulito(a.data_partenza || '9999').localeCompare(pulito(b.data_partenza || '9999')) ||
    a.file.localeCompare(b.file))
  .map((o) => {
    const p = data(o.data_partenza);
    const r = data(o.data_ritorno);
    const galleria = (o.galleria || [])
      .filter((g) => g && g.foto)
      .map((g) => ({ foto: pulito(g.foto).replace(/^\//, ''), alt: pulito(g.alt) || pulito(o.titolo) }));
    return {
      titolo: pulito(o.titolo),
      destinazione: pulito(o.destinazione),
      categorie: o.categorie || [],
      durata: pulito(o.durata) || durataDaDate(p, r),
      periodo: pulito(o.periodo) || periodoDaDate(p, r),
      prezzo: prezzo(o.prezzo),
      galleria,
      parteFoto: pulito(o.parteFoto),
      descrizione: pulito(o.descrizione),
      inEvidenza: !!o.inEvidenza,
      esempio: !!o.esempio
    };
  });

const testo =
  '/* FILE CREATO IN AUTOMATICO: non modificarlo a mano.\n' +
  '   Le offerte si cambiano dal pannello /admin (file in contenuti/offerte/). */\n' +
  'var CATEGORIE = ' + JSON.stringify(CATEGORIE, null, 2) + ';\n\n' +
  'var OFFERTE = ' + JSON.stringify(offerte, null, 2) + ';\n';

fs.writeFileSync(path.join(radice, 'js', 'offerte.js'), testo);
console.log('js/offerte.js aggiornato: ' + offerte.length + ' offerte.');
