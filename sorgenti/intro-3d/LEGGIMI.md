# Intro 3D della home – come è fatta e come si ricostruisce

L'intro è la prima cosa della home. Al primo scroll verso il basso va avanti da sola
(durata in `js/intro.js`, `DURATA`, in secondi) e si ferma sulla mappa; lo scroll successivo
porta da solo alla prima sezione. Tornando su, l'intro segue lo scorrimento all'indietro.
1. la Terra dallo spazio (giorno, luci delle città nel lato in ombra, nuvole che girano, atmosfera, stelle)
   e un aereo bianco che le passa davanti;
2. l'aereo vira e si allontana lasciando la scia, la telecamera scende tra le nuvole e inquadra
   Italia, Sicilia, Etna e Catania (coordinate vere);
3. la vista diventa la mappa di Misterbianco, cade il segnaposto dell'agenzia, compaiono nome,
   indirizzo e i pulsanti "Richiedi un preventivo" e "Scrivici su WhatsApp";
4. tutto si schiarisce ed entra la prima sezione del sito.

Il sito funziona da solo: non scarica niente da altri siti. Questa cartella serve solo se un giorno
si vuole **cambiare la scena** (inquadrature, colori, mappa, posizione dell'agenzia).
Testi, scritte e tempi delle scritte sono in `index.html` (attributi `data-da` / `data-a`, da 0 a 1).

## Cosa c'è nel sito

| File | Cosa fa | Peso |
|---|---|---|
| `js/intro.js` | riproduzione automatica al primo scroll, scritte, segnaposto, caricamento, versione semplice e ferma | 23 KB |
| `js/intro-3d-scena.js` | la scena 3D; si scarica subito, con la barra di avanzamento | 27 KB |
| `js/three-….js` | Three.js, in comune con "Scopri le Eolie" (si scarica una volta sola) | 573 KB (circa 145 KB compresso dal server) |
| `dati/intro/terra-giorno-4096/2048/1024.webp` | la Terra di giorno (computer / cellulare / riserva) | 535 / 195 / 63 KB |
| `dati/intro/terra-notte-….webp` | le luci delle città | 117 / 30 / 8 KB |
| `dati/intro/terra-nuvole-2048/1024.webp` | le nuvole | 350 / 103 KB |
| `dati/intro/italia-2048/1024.webp`, `sicilia-1056.webp` | Italia e Sicilia più dettagliate | 365 / 110 KB, 40 KB |
| `dati/intro/etna-1536/1024.webp` | Etna e Catania con il rilievo | 120 / 71 KB |
| `dati/intro/mappa.json` | la mappa di Misterbianco (strade, edifici, nomi), disegnata dal browser | 905 KB (circa 340 KB compresso) |
| `img/intro-terra / italia / etna / mappa(-verticale).webp` | fotogrammi della scena: prima immagine mentre carica, versione semplice, versione ferma | 44–136 KB l'una |

In totale: circa 3 MB sul computer e 2,1 MB sul cellulare, senza contare la compressione del server
(il limite chiesto era 8 MB). Le altre immagini fisse si scaricano solo nella versione semplice.

## Le tre versioni

- **3D**: dove c'è WebGL 2 e non è attivo il "risparmio dati". Sul cellulare texture più leggere,
  meno nuvole, risoluzione più bassa.
- **Semplice** (quattro immagini fisse che si alternano scorrendo, stesse scritte e stesso finale):
  senza WebGL 2, se la scena non si carica, o se dopo i primi 50 fotogrammi il dispositivo risulta lento.
- **Ferma**: con "riduci movimento" attivo nel sistema, subito la mappa finale con segnaposto e pulsanti.
- Senza JavaScript: la mappa finale ferma.

Per provarle: `index.html?semplice`, `index.html?fermo`. `index.html?esporta3d` carica sempre la scena
appena compilata e rende disponibile `intro3d` nella console (vedi sotto).

## Da dove vengono i dati (licenze: le fonti in basso nell'intro **non vanno tolte né tradotte**)

| Dato | Fonte | Licenza / citazione |
|---|---|---|
| Terra di giorno | NASA Visible Earth, Blue Marble Next Generation, luglio 2004, con topografia e batimetria (`world.topo.bathy.200407.3x5400x2700.jpg`) | pubblico dominio, "NASA Visible Earth" |
| Luci delle città | NASA Visible Earth, Black Marble 2016 (`BlackMarble_2016_3km.jpg`) | pubblico dominio |
| Nuvole | NASA Visible Earth, "Blue Marble: Clouds" (VE-IMG-2432), dalla copia dell'Internet Archive: `https://archive.org/download/VE-IMG-2432/cloud_combined_2048.jpg` (la versione a 8192 px non è più disponibile) | pubblico dominio |
| Italia, Sicilia, colori dell'Etna | NASA GIBS (servizio WMS), livelli `BlueMarble_ShadedRelief_Bathymetry` e `BlueMarble_NextGeneration` | pubblico dominio |
| Rilievo dell'Etna | Copernicus DEM GLO-30, riquadri N37E014 e N37E015, letti da `copernicus-dem-30m.s3.amazonaws.com` | riga "produced using Copernicus WorldDEM-30 © DLR e.V. …" |
| Mappa di Misterbianco | OpenStreetMap (servizio Overpass) | ODbL, "© OpenStreetMap contributors" con link alla pagina del copyright |

Richieste usate (in `zone.mjs` ci sono le stesse zone):

- **NASA** (il vecchio server `eoimages.gsfc.nasa.gov` non risponde più, i file ora sono qui):
  - `terra-giorno-5400.jpg`: `https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x5400x2700.jpg`
  - `terra-notte-13500.jpg`: `https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_3km.jpg`
  - `nuvole-2048.jpg`: `https://archive.org/download/VE-IMG-2432/cloud_combined_2048.jpg`

- **GIBS**: `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326&STYLES=&LAYERS=…&BBOX=…&WIDTH=…&HEIGHT=…&FORMAT=image/jpeg`
  - `italia-rilievo.jpg`: `BlueMarble_ShadedRelief_Bathymetry`, BBOX `6,35,20,48`, 2048×1902
  - `sicilia-rilievo.jpg`: `BlueMarble_ShadedRelief_Bathymetry`, BBOX `12,36.4,16.4,38.6`, 1056×528
  - `etna-colore.png`: `BlueMarble_NextGeneration`, BBOX `14.5,37.3,15.3,38.0`, 192×168, `FORMAT=image/png`
- **Overpass** (`https://overpass-api.de/api/interpreter`, campo `data`), tre richieste salvate come
  `osm-esterno.json`, `osm-misterbianco.json`, `osm-edifici.json`:

```
[out:json][timeout:180];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link)$"](37.38,14.86,37.64,15.18);
  way["railway"~"^(rail|light_rail|subway|narrow_gauge)$"](37.38,14.86,37.64,15.18);
  way["natural"="coastline"](37.30,14.86,37.70,15.30);
  way["aeroway"~"^(runway|taxiway|aerodrome|apron)$"](37.38,14.86,37.64,15.18);
  way["natural"="water"](37.38,14.86,37.64,15.18);
  way["waterway"="river"](37.38,14.86,37.64,15.18);
  way["landuse"~"^(residential|industrial|commercial|retail)$"](37.38,14.86,37.64,15.18);
  relation["landuse"~"^(residential|industrial|commercial|retail)$"](37.38,14.86,37.64,15.18);
  node["place"~"^(city|town|village|suburb|hamlet|quarter|neighbourhood)$"](37.38,14.86,37.64,15.18);
);
out geom qt;
```

```
[out:json][timeout:180];
(
  way["highway"](37.47,14.94,37.55,15.05);
  nwr["addr:street"](37.47,14.94,37.55,15.05);
  way["leisure"~"^(park|pitch|garden|playground)$"](37.47,14.94,37.55,15.05);
  way["landuse"~"^(grass|recreation_ground|cemetery)$"](37.47,14.94,37.55,15.05);
);
out geom qt;
```

```
[out:json][timeout:180];
(
  way["building"](37.5064,14.9800,37.5352,15.0170);
  way["landuse"~"^(orchard|farmland|meadow|grass|forest|vineyard|farmyard|construction|brownfield)$"](37.488,14.955,37.550,15.042);
  way["natural"~"^(wood|scrub|grassland)$"](37.488,14.955,37.550,15.042);
  way["amenity"~"^(parking|school|place_of_worship)$"](37.5064,14.9800,37.5352,15.0170);
);
out geom qt;
```

I file scaricati vanno in `sorgenti/intro-3d/scaricati/` (non servono al sito: non vanno pubblicati).
Se un file JSON di Overpass ha le lettere accentate rovinate (ò che diventa Ã²), `mappa.mjs` le ripara da solo.

## Il segnaposto dell'agenzia

Su OpenStreetMap il numero 3 di Via Nunzio Caudullo non c'è. Il segnaposto è all'inizio della via,
sul lato dei numeri dispari, vicino all'incrocio con Via Giuseppe Garibaldi: **37.52078 N, 14.99856 E**.
Da verificare. Per spostarlo, cambia le coordinate in tre punti:
`zone.mjs` (`AGENZIA`), `scena.js` (`AGENZIA`) e `js/intro.js` (`AGENZIA`), poi rifai la mappa,
la scena e le immagini fisse (passi 2, 3 e 5 qui sotto).

## Come si ricostruisce

Serve [Node.js](https://nodejs.org). I comandi vanno dati dalla cartella `sorgenti` (una sola
installazione per le due scene 3D):

```powershell
npm install
```

1. **Rilievo dell'Etna** (solo se cambia la zona; legge i dati Copernicus da internet):
   `npm run intro:rilievo` → scrive `scaricati/etna-dem.bin` e `etna-dem.json`.
2. **Texture e mappa** (dopo aver cambiato i file scaricati, `zone.mjs` o i colori in `texture.mjs`):
   `npm run intro:texture` e `npm run intro:mappa` → riscrivono i file in `dati/intro/`.
3. **La scena** (dopo ogni modifica a `scena.js`, e anche dopo `eolie-3d/scena.js`):
   `npm run compila` → riscrive `js/intro-3d-scena.js`, `js/eolie-3d-scena.js` e `js/three-….js`
   (il vecchio `three-….js` viene tolto da solo).
4. **Aggiornare la versione**, così i browser non tengono la copia vecchia: `VERSIONE` in `js/intro.js`
   e in `js/scopri-eolie.js`, e il `?v=` di `intro.js`, `scopri-eolie.js` e `style.css` nelle pagine.
5. **Le immagini fisse**, se le inquadrature sono cambiate. Con il sito aperto in locale, vai su
   `index.html?esporta3d` e nella console del browser (F12) scrivi:
   ```js
   const salva = async (nome, w, h, p, q = 0.82) => {
     const b = await intro3d.esporta(w, h, p, 'image/webp', q);
     const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nome; a.click();
   };
   await salva('intro-terra.webp', 1600, 900, 0);
   await salva('intro-italia.webp', 1600, 900, 0.52);
   await salva('intro-etna.webp', 1600, 900, 0.735);
   await salva('intro-mappa.webp', 2400, 1350, 0.93, 0.86);
   ```
   Le versioni `-verticale` (900×1600, stessi punti) vanno fatte con la finestra del browser
   in formato cellulare (strumenti per sviluppatori, vista "dispositivo"), così la scena usa le
   impostazioni del cellulare e le scritte della mappa hanno la misura giusta.
   I file vanno nella cartella `img`, al posto di quelli di prima.
   Se cambia lo spostamento finale dell'inquadratura (`spostamento()` in `scena.js`), cambia anche la
   posizione del segnaposto sulle immagini fisse in `js/intro.js` (`pinSullaMappa`: 0.63 / 0.49 orizzontale,
   0.5 / 0.35 verticale).

## Dove si regola cosa (in `scena.js`)

- `fotogrammi()`: le inquadrature (punto dello scorrimento, longitudine, latitudine, quanti km far stare).
- `spostamento()` / `spostamentoIniziale()`: dove sta il centro dell'inquadratura sullo schermo
  (all'inizio la Terra lascia spazio al nome; alla fine il segnaposto lascia spazio alla scheda).
- `SOLE`: da dove arriva la luce (deve illuminare bene Mediterraneo e Italia).
- `preparaRotta()`: la traiettoria dell'aereo; `aggiornaScia()`: la scia.
- `STILE` e `SPESSORI`: colori e larghezze della mappa (palette "Pomice e ossidiana").
- I tempi delle parti HTML (scritte, segnaposto, scheda, schiarimento) sono in `js/intro.js`, in alto.
