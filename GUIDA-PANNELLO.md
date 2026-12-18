# Pannello delle offerte: guida semplice

Indirizzo del pannello: **https://IL-TUO-SITO/admin/**

## Da fare una sola volta (tu)

1. **Sito su GitHub.** Il codice deve stare nel repository `sito`.
2. **Pubblica con Netlify.** Su https://app.netlify.com scegli *Add new project* → *Import an existing project* → GitHub → `sito` → *Deploy*. Non devi compilare nulla: le impostazioni sono già in `netlify.toml`.
3. **Crea un token GitHub.** Su https://github.com/settings/personal-access-tokens/new scegli *Only select repositories* → `sito`, poi in *Permissions* metti **Contents: Read and write**. Copia il token. È come una password: non scriverlo in nessun file del sito e non mandarlo in chat.
4. **Crea un account su https://decapbridge.com** e aggiungi il sito:
   - provider: GitHub
   - repository: `TUO-NOME-UTENTE/sito`
   - token: quello del punto 3
   - indirizzo di accesso: `https://IL-TUO-SITO/admin/index.html`
   - tipo di accesso: **Classic** (email e password)
5. DecapBridge ti mostra un testo di configurazione. Nel file `admin/config.yml` sostituisci il blocco `backend:` con quello nuovo e salva su GitHub (oppure passami il testo e lo faccio io).

Quando il token scade, creane uno nuovo e aggiornalo su DecapBridge.

## Dare l'accesso al cliente

1. Entra su https://decapbridge.com, apri il sito e vai su **Manage collaborators**.
2. Scrivi l'email del cliente e invia l'invito.
3. Il cliente apre l'email, clicca il link e **sceglie la sua password**.
4. Da quel momento entra da `https://IL-TUO-SITO/admin/` con email e password. Non gli serve un account GitHub.

Per togliere l'accesso, rimuovilo dalla stessa schermata.

## Usare il pannello

- **Nuova offerta:** *Offerte* → *Nuovo* → compila → *Pubblica* → *Pubblica ora*.
- **Modificare:** clicca l'offerta, cambia, *Pubblica*.
- **Eliminare:** apri l'offerta → *Cancella voce*.
- **Foto:** *Aggiungi foto* → *Scegli un'immagine* → *Upload*. La prima è quella della scheda. Massimo 6 MB a foto (meglio sotto 1 MB, così il sito resta veloce).

Dopo il salvataggio il sito si aggiorna da solo in circa un minuto.

## Prova sul computer (facoltativa)

Serve Node.js. Avvia `APRI-IL-SITO.bat`, poi in un terminale nella cartella del sito:

```powershell
npx decap-server
```

Apri http://localhost:8360/admin/index.html. Dopo aver salvato, per vedere le modifiche nel sito:

```powershell
node strumenti/genera-offerte.js
```
