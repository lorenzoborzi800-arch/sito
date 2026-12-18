# Segnaposto da compilare – sito 360 gradi

Nel sito i testi mancanti compaiono evidenziati in giallo come **[DA COMPILARE: …]**.
Per trovarli tutti: apri la cartella in un editor (es. Visual Studio Code) e cerca `DA COMPILARE` in tutti i file.

## 1. Da sostituire in TUTTI i file (Cerca e sostituisci)

| Cerca | Sostituisci con | Dove compare |
|---|---|---|
| `NUMERO_WHATSAPP` | numero in formato internazionale, senza + né spazi (es. `393331234567`) | pulsanti WhatsApp di tutte le pagine, modulo preventivo |
| `https://DOMINIO-DA-COMPILARE.it` | indirizzo vero del sito (es. `https://www.360gradiviaggi.it`) | tutte le pagine (canonical, anteprime social, dati Google), sitemap.xml, robots.txt |
| `https://www.facebook.com/DA_COMPILARE` | link della pagina Facebook | footer di tutte le pagine |

## 2. Footer (uguale in tutte le pagine)
- Ragione sociale
- Partita IVA
- Estremi autorizzazione / SCIA
- Compagnia e numero della polizza assicurativa
- Fondo di garanzia
- Testo "link della pagina Facebook" (da togliere dopo aver inserito il link)

## 3. Contatti (home e contatti.html)
- Numero WhatsApp (testo visibile)
- Email per i clienti: `societa360gradi@legalmail.it` è una PEC
- Orari di sabato e domenica
- Come raggiungerci: parcheggio, punti di riferimento (solo contatti.html)

## 4. Home (index.html)
- 3 recensioni vere: testo, nome, viaggio e anno
- Link alla scheda Google con tutte le recensioni
- Video di Stromboli con il vulcano che erutta (verticale, 6-8 secondi): ora al suo posto c'è la foto dell'eruzione che si avvicina piano piano
- "Scopri le Eolie" (modello 3D): una foto per ognuna delle 7 isole nelle schede (vedi "Foto mancanti" più sotto)
- Sotto il modello 3D c'è la riga "Rilievo del terreno: produced using Copernicus WorldDEM-30…": **non va tolta né tradotta**, la licenza dei dati la richiede così

## 5. Offerte (pannello /admin, vedi GUIDA-PANNELLO.md)
- Offerta "Isole Eolie, il relax ti aspetta": periodo, prezzo, cosa è incluso
- 6 offerte di esempio: destinazione, durata, periodo, prezzo. Quando sono vere, togli la spunta "Offerta di esempio"

## 6. Pagine dei viaggi
- **gite-scolastiche.html**: documenti forniti alle scuole, condizioni per i docenti accompagnatori
- **viaggi-di-nozze.html**: se offrite la lista nozze e come funziona
- **crociere.html**: compagnie con cui lavorate

## 7. Chi siamo (chi-siamo.html)
- Storia dell'agenzia
- Didascalia della foto della sala
- Staff: nome e ruolo (×3)
- 6 loghi dei tour operator partner

## 8. Preventivo (preventivo.html e grazie.html)
- Tempi di risposta (es. "entro 24 ore lavorative")

## 9. Privacy e cookie (privacy.html, cookie.html)
- Testi definitivi di tutte le sezioni e data di aggiornamento

## 10. Fuori dalle pagine
- File del logo (SVG o PNG): ora il logo è scritto in forma di testo
- Verificare che nome, indirizzo, telefono e orari coincidano con la scheda Google (dati strutturati in index.html e contatti.html)
- Elenco degli indirizzi del vecchio sito, se volete i reindirizzamenti 301

---

# Foto: ognuna usata una sola volta

## Foto e video già usati

| File | Unico punto in cui compare |
|---|---|
| porta-gialla-bouganville | Home, "Viaggi pensati a Misterbianco" |
| panorama-isole-eolie | Home, prima foto dopo l'intro, nella sezione "Isole Eolie" |
| stromboli-eruzione | Home, sezione video: "Stromboli, il vulcano sempre acceso" |
| deserto-tramonto | Home, "Più lontano, fino a Dubai e al deserto" |
| dubai-spiaggia-burj-al-arab | Home, "Più lontano, fino a Dubai e al deserto" |
| dubai-burj-khalifa-notte | Home, "Più lontano, fino a Dubai e al deserto" |
| gruppo-egitto-tempio (vostro gruppo in Egitto) | Home, riquadro "Viaggi di gruppo" |
| sposi-tramonto-mare | Home, foto "Viaggi di nozze" |
| nave-crociera-porto | Home, foto "Crociere" |
| terrazza-idromassaggio-vista-mare | Viaggi di nozze, foto di apertura |
| acqua-cristallina | Crociere, foto di apertura |
| offerta-eolie-relax (locandina) | Scheda dell'offerta "Isole Eolie, il relax ti aspetta" |
| spiaggia-ciottoli-eolie | Isole Eolie, foto di apertura |
| tramonto-eolie-collina | Isole Eolie, galleria |
| stromboli-lava | Isole Eolie, galleria |
| barche-porticciolo | Crociere, galleria |
| pasta-scampi | Viaggi di gruppo, foto di apertura |
| incontro-presentazione | Chi siamo, "La nostra storia" |
| Video del tramonto alle Eolie | Solo sezione video della home |
| Video del mare turchese dalla barca | Solo sezione video della home |

La scheda di un'offerta compare in home, nella pagina Offerte e nella pagina del suo viaggio: è la stessa scheda, quindi conta come un solo uso.

Le immagini `img/eolie-3d-….webp` non sono foto: sono il modello 3D fotografato (la vista completa e le viste ravvicinate delle isole). Si vedono mentre il modello si carica e al suo posto sui dispositivi che non riescono a mostrarlo.

Allo stesso modo le immagini `img/intro-….webp` (Terra, Italia, Etna, mappa, ognuna in versione orizzontale e verticale) sono fotogrammi dell'intro 3D: si vedono mentre la scena si carica e nella versione semplice dell'intro. Il video della spiaggia con le sdraio non è più usato nel sito: l'originale resta nella cartella `video`, libero per un altro punto.

**Intro 3D: da verificare prima di pubblicare**
- **Posizione del segnaposto dell'agenzia.** Su OpenStreetMap il numero 3 di Via Nunzio Caudullo non c'è: il segnaposto è all'inizio della via, sul lato dei numeri dispari, vicino all'incrocio con Via Giuseppe Garibaldi (37.52078 N, 14.99856 E). Aprite l'intro fino alla mappa e controllate che sia davanti all'agenzia. Se va spostato, le coordinate sono in tre punti: `sorgenti/intro-3d/zone.mjs` (poi si rigenera la mappa, vedi `sorgenti/intro-3d/LEGGIMI.md`), `sorgenti/intro-3d/scena.js` e `js/intro.js` (`AGENZIA`).
- Le righe delle fonti in basso nell'intro ("NASA Visible Earth", "Copernicus WorldDEM-30…", "© OpenStreetMap contributors") **non vanno tolte né tradotte**: le licenze dei dati le richiedono così.

**Da verificare prima di pubblicare**
- Foto del gruppo in Egitto: si riconoscono le persone. Assicuratevi che siano d'accordo a comparire sul sito.
- Le due foto di Stromboli sembrano prese da internet: quella dell'eruzione ha un piccolo logo in alto a sinistra. Serve il permesso di chi le ha scattate, oppure sostituitele con foto vostre.

## Foto mancanti (31)

Prima le più importanti:
1. Home, riquadro "Gite scolastiche": una gita scolastica
2. Gite scolastiche, foto di apertura: una classe in visita
3. Crociere, foto di apertura: un'altra foto di una nave (ora c'è l'acqua cristallina, perché la foto della nave è in home)

Home, schede del modello 3D "Scopri le Eolie" (7 foto, una per isola, orizzontali, almeno 800 px di larghezza; nessuna delle foto già usate qui sopra):
- Lipari (diversa da quella che manca nella galleria della pagina Isole Eolie)
- Vulcano, per esempio il Gran Cratere o i fanghi
- Salina, per esempio Pollara o i vigneti
- Panarea, per esempio Cala Junco o le casette bianche
- Stromboli (diversa dalle due già usate: per esempio il paese o Strombolicchio)
- Filicudi
- Alicudi

Nelle schede la foto si vede tagliata più bassa (circa 2:1 sul computer, 3:1 sul cellulare): meglio foto con il soggetto al centro.
In index.html, per ogni isola, al posto di `<div class="ph-img scheda-isola__foto">…</div>` va
`<img class="scheda-isola__foto" src="img/NOME.webp" alt="DESCRIZIONE" width="800" height="500" loading="lazy" decoding="async">`.

Gallerie:
- Gite scolastiche: 3 foto di vostre gite
- Viaggi di gruppo: 3 foto di vostri gruppi in viaggio
- Crociere: una cabina o il ponte della nave, un'escursione
- Isole Eolie: una foto di Lipari, per esempio il porto o il centro storico (la foto dell'eruzione di Stromboli ora è in home)
- Viaggi di nozze: 3 foto, per esempio le Maldive, una coppia in viaggio o un resort, un grande viaggio (le foto di Dubai e del deserto ora sono in home)

Offerte (dal pannello, "Galleria di foto"):
- Giro delle Eolie in gruppo
- Gita scolastica: i vulcani delle Eolie
- Luna di miele su misura
- Sapori di Sicilia in gruppo
- Crociera nel Mediterraneo
- Weekend in una città d'arte

Chi siamo:
- Il locale (interno o vetrina)
- 3 foto dello staff
