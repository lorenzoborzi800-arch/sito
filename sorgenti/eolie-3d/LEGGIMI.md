# Modello 3D delle Isole Eolie – come è fatto e come si ricostruisce

Il modello si vede in home, nella sezione **"Scopri le Eolie"**. Il sito funziona da solo: non scarica
niente da altri siti. Questa cartella serve solo se un giorno si vuole **cambiare il modello**.
Per cambiare testi, foto e dati delle schede basta index.html, non serve questa cartella.

## Cosa c'è nel sito

| File | Cosa fa | Peso |
|---|---|---|
| `js/scopri-eolie.js` | schede, pulsanti, caricamento, scelta tra 3D e immagine | 8 KB |
| `js/eolie-3d-scena.js` | il modello 3D, si scarica solo quando si arriva alla sezione | 42 KB |
| `js/three-….js` | Three.js, in comune con l'intro 3D della home (di solito è già stato scaricato dall'intro) | 573 KB (145 KB compresso dal server) |
| `dati/eolie-terreno.png` + `.json` | il rilievo delle isole (computer) | 357 KB |
| `dati/eolie-terreno-mobile.png` | il rilievo più leggero (cellulare) | 128 KB |
| `img/eolie-3d-1600.webp`, `-800.webp` | il modello "fotografato": si vede mentre carica e sui dispositivi che non reggono il 3D | 30 KB / 7 KB |
| `img/eolie-3d-ISOLA.webp`, `-ISOLA-lato.webp` | le viste ravvicinate di ogni isola, solo per l'immagine di riserva: al clic l'immagine si avvicina all'isola e compare la sua vista (`-lato` sul computer, con la scheda a destra; l'altra sul cellulare) | 19–45 KB l'una, si scarica solo quella cliccata |

Totale della sezione: circa 0,55 MB sul computer e 0,3 MB sul cellulare (con la compressione del server).

## Da dove vengono i dati

Copernicus DEM GLO-30 (rilievo del terreno a 30 m), gratuito, dai file pubblici su
`copernicus-dem-30m.s3.amazonaws.com`. Sono stati letti solo i due riquadri
`Copernicus_DSM_COG_10_N38_00_E014_00_DEM` e `Copernicus_DSM_COG_10_N38_00_E015_00_DEM`, e di questi solo la zona
delle Eolie (14,30–15,40 E, 38,04–38,84 N).

La licenza chiede di citare la fonte: la riga sotto il modello ("Rilievo del terreno: produced using Copernicus
WorldDEM-30 © DLR e.V. …") **deve restare così**, in inglese.

Le altezze sono esagerate di 1,9 volte, per rendere le isole più scenografiche (`ESAGERA` in `scena.js`).

## Come si ricostruisce

Serve [Node.js](https://nodejs.org) (provato con la versione 26). I comandi vanno dati dalla cartella
`sorgenti` (una sola installazione per le due scene 3D, vedi `sorgenti/package.json`):

```powershell
npm install
```

1. **Il terreno** (solo se cambia la zona o la risoluzione; legge i dati Copernicus da internet, circa 10 secondi):
   ```powershell
   npm run eolie:terreno
   ```
   Riscrive `dati/eolie-terreno.png`, `dati/eolie-terreno-mobile.png` e `dati/eolie-terreno.json`.

2. **La scena** (dopo ogni modifica a `scena.js`: colori, luce, mare, fumo, inquadrature):
   ```powershell
   npm run compila
   ```
   Riscrive `js/eolie-3d-scena.js` e insieme l'intro (`js/intro-3d-scena.js`) e Three.js in comune (`js/three-….js`).

3. **Aggiornare la versione**, così i browser non tengono la copia vecchia: in `js/scopri-eolie.js` cambia
   `VERSIONE`, e in `index.html` il `?v=` di `scopri-eolie.js` (e di `style.css` se è cambiato).

4. **L'immagine di riserva**, se la vista iniziale è cambiata: con il sito aperto in locale, vai su
   `index.html?esporta3d`, scorri fino al modello e nella console del browser (F12) scrivi
   ```js
   for (const [w, h] of [[1600, 1000], [800, 500]]) {
     const { url, punti } = eolie3d.esporta(w, h, 'image/webp', 0.84);
     const a = document.createElement('a'); a.href = url; a.download = 'eolie-3d-' + w + '.webp'; a.click();
     console.log(JSON.stringify(punti));
   }
   ```
   Il browser scarica `eolie-3d-1600.webp` e `eolie-3d-800.webp`: vanno nella cartella `img`, al posto di quelli di prima.
   Per le viste ravvicinate delle isole, allo stesso modo:
   ```js
   for (const id of eolie3d.isole) for (const [w, h, x, fine] of [[1600, 1000, 288, '-lato'], [1200, 750, 0, '']]) {
     const { url } = eolie3d.esporta(w, h, 'image/webp', 0.82, id, x);
     const a = document.createElement('a'); a.href = url; a.download = 'eolie-3d-' + id + fine + '.webp'; a.click();
   }
   ```
   I numeri in `punti` sono le posizioni delle isole in percentuale: vanno in `index.html`, nei pulsanti
   `.eolie3d__punto` (`style="--x:…%;--y:…%"`).

## Per provare

- `index.html?statico3d`: mostra l'immagine con le isole cliccabili al posto del modello.
- `index.html?esporta3d`: rende disponibile `eolie3d` nella console (vola su un'isola, stato della telecamera, esporta).
