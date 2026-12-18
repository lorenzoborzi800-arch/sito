# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Famiglie e coppie della zona di Catania che cercano una vacanza (soprattutto Isole Eolie e mare) o un viaggio di nozze, e preferiscono un'agenzia fisica raggiungibile di persona.
- Docenti e dirigenti scolastici che organizzano gite e viaggi d'istruzione: devono confrontare preventivi e controllare credenziali (SCIA, polizza, fondo di garanzia).
- Organizzatori di gruppi (associazioni, parrocchie, amici, aziende).
- Visitano soprattutto da cellulare; il contatto avviene per telefono, WhatsApp o modulo di preventivo.

## Product Purpose

Sito vetrina dell'agenzia viaggi e tour operator 360 gradi. Deve far capire subito chi siete e cosa fate, far venire voglia di partire e portare alla richiesta di preventivo, alla chiamata o al messaggio WhatsApp.

## Positioning

Agenzia fisica a Misterbianco (Via Nunzio Caudullo 3), con oltre 10 anni di esperienza. Specialità confermate dal cliente (dicembre 2026): Isole Eolie, gite scolastiche, viaggi di gruppo. Viaggi di nozze e crociere restano, ma in secondo piano.

## Operating Context

Le offerte si gestiscono dal pannello /admin (file in contenuti/offerte/; js/offerte.js viene creato in automatico). Il preventivo arriva con Netlify Forms o WhatsApp. Il sito non è ancora pubblicato: il cliente lo prova in locale prima.

## Capabilities and Constraints

- HTML, CSS e JavaScript puri, mobile first, testi tutti in italiano.
- Ogni foto e ogni video si usa una sola volta in tutto il sito.
- I video stanno solo nella home; il video della serata in gita non si usa senza il consenso delle persone riprese.
- Le informazioni mancanti restano come segnaposto visibili [DA COMPILARE: …], elencati in DA-COMPILARE.md.
- Caratteri ospitati sul sito, nessuna chiamata a servizi esterni senza consenso (mappa Google solo dopo consenso).

## Brand Commitments

- Nome: 360 gradi, tour operator. Il logo vero ha un "3" con uno "0" arancio (#EE7B30) e la scritta "tour operator"; il file vettoriale non è ancora disponibile.
- Slogan in uso: "Il tuo viaggio, visto a 360 gradi: dalla prima idea al ritorno a casa."
- Direzione visiva scelta dal cliente (dicembre 2026): "Pomice e ossidiana" (bianco pomice, nero ossidiana, blu mare profondo, arancio del logo come unico colore dei pulsanti).

## Evidence on Hand

- Foto in img/ (vedi la tabella in DA-COMPILARE.md), video in media/. L'intro della home è una scena 3D (Terra NASA, mappa OpenStreetMap di Misterbianco): sorgenti e istruzioni in sorgenti/intro-3d/, dati in dati/intro/.
- Mancano: recensioni vere, dati legali, numero WhatsApp, foto di gite, staff e sede, file del logo. Non inventare recensioni, prezzi, credenziali o tempi di risposta.

## Product Principles

1. Prima si capisce chi siete e cosa fate, poi arriva l'emozione.
2. Un'agenzia vera, con persone e una sede: la fiducia si mostra, non si dichiara.
3. Le specialità guidano: Eolie, scuole e gruppi.
4. Un solo invito principale per schermata; telefono e WhatsApp sempre a portata di pollice.

## Accessibility & Inclusion

WCAG 2.1 AA: contrasto, navigazione da tastiera, "riduci movimento" rispettato, video in pausa su richiesta.
