/* ==========================================================================
   360 gradi – intro 3D (solo home)
   Al primo scroll verso il basso l'intro va avanti da sola:
   1. la Terra vista dallo spazio, con un aereo bianco che le gira intorno;
   2. l'aereo vira e si allontana lasciando la scia, la telecamera scende
      veloce, attraversa le nuvole e inquadra Italia, Sicilia, Etna e Catania;
   3. la foto diventa la mappa di Misterbianco, cade il segnaposto
      dell'agenzia e compaiono nome e pulsanti: qui si ferma;
   4. allo scroll successivo tutto si schiarisce e arriva, da sola, la prima sezione del sito.
   - Mentre va da sola lo scroll è fermo (resta "Salta intro"); la pagina scorre insieme
     all'intro, così la barra di scorrimento e il resto del sito restano allineati.
   - Tornando su con lo scroll, l'intro torna indietro seguendo lo scorrimento.
   - La scena 3D (js/intro-3d-scena.js) si scarica con una barra di avanzamento;
     intanto si vede la prima immagine fissa con il nome dell'agenzia. Se si scorre
     prima che sia pronta, si aspetta (al massimo qualche secondo) e poi parte.
   - Senza WebGL 2, con "risparmio dati" o su un dispositivo lento: la stessa storia
     con quattro immagini fisse che si alternano scorrendo.
   - Con "riduci movimento": subito la mappa finale, ferma.
   - Se nella stessa visita l'intro è già stata vista, tornando alla home si parte dal sito.
   ========================================================================== */
(function () {
  'use strict';

  var VERSIONE = '202612152100';
  var intro = document.getElementById('intro');
  if (!intro) return;

  /* Aperto con un doppio clic su index.html (indirizzo file://): il browser blocca le parti 3D.
     Solo sul computer di chi prova il sito, mai online: spiega come aprirlo bene. */
  if (window.location.protocol === 'file:') {
    var avviso = document.createElement('p');
    avviso.className = 'avviso-locale';
    avviso.setAttribute('role', 'status');
    avviso.innerHTML = '<strong>Stai aprendo il file direttamente:</strong> così il browser blocca l\'intro 3D ' +
      '(Terra, aereo e nuvole) e il modello delle Eolie. Chiudi questa pagina e fai doppio clic su ' +
      '<strong>APRI-IL-SITO.bat</strong> nella cartella del sito.';
    document.body.appendChild(avviso);
  }

  var salta = document.getElementById('salta-intro');
  var primaSezione = (salta || intro).nextElementSibling;
  while (primaSezione && primaSezione.tagName !== 'SECTION') primaSezione = primaSezione.nextElementSibling;
  var ingresso = primaSezione ? primaSezione.querySelector('[data-ingresso]') : null;
  var titoloSezione = primaSezione ? primaSezione.querySelector('h2') : null;
  var parametri = new URLSearchParams(window.location.search);
  // ?fermo mostra la versione ferma anche senza "riduci movimento" (per provarla)
  var riduci = window.matchMedia('(prefers-reduced-motion: reduce)').matches || parametri.has('fermo');

  var sticky = intro.querySelector('.intro__sticky');
  var canvas = intro.querySelector('.intro__canvas');
  var header = document.querySelector('.site-header');
  var apertura = document.getElementById('intro-apertura');
  var finale = document.getElementById('intro-finale');
  var continua = document.getElementById('intro-continua');
  var suggerimento = intro.querySelector('.intro__suggerimento');
  var bianco = intro.querySelector('.intro__bianco');
  var pin = intro.querySelector('.intro__pin');
  var caricamento = intro.querySelector('.intro__caricamento');
  var barra = caricamento ? caricamento.querySelector('.intro__barra span') : null;
  var didascalie = [].slice.call(intro.querySelectorAll('.intro__didascalia'));
  var etichette = [].slice.call(intro.querySelectorAll('.intro__etichetta'));
  var fonti = [].slice.call(intro.querySelectorAll('.intro__fonti [data-da]'));
  var quadri = [].slice.call(intro.querySelectorAll('.intro__quadro'));
  var quadroMappa = intro.querySelector('.intro__quadro--mappa');

  var AGENZIA = { lat: 37.52078, lon: 14.99856 };
  // Tempi (0 = inizio dell'intro, 1 = fine)
  var APERTURA_A = 0.05;
  var MAPPA_DA = 0.765;
  var PIN_DA = 0.835, PIN_A = 0.865;
  var FINALE_DA = 0.85, FINALE_A = 0.89;
  var BIANCO_DA = 0.935, BIANCO_A = 0.99;
  var BUIO_A = 0.775;                          // fin qui l'intestazione è chiara (sul cielo scuro)
  // Riproduzione automatica
  var FERMA_A = 0.9;                           // si ferma sulla mappa, con scheda e pulsanti
  var DURATA = 8;                              // secondi dall'inizio alla mappa (più basso = più veloce)
  var DURATA_USCITA = 1.6;                     // secondi dalla mappa alla prima sezione del sito
  var ATTESA_MAX = 5000;                       // millisecondi: quanto aspettare la scena 3D prima di partire

  function limita(x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }
  function morbido(x) { x = limita(x); return x * x * (3 - 2 * x); }
  function tratto(p, da, a) { return limita((p - da) / (a - da)); }
  var ultimi = new WeakMap();
  function imposta(el, prop, valore) {
    var m = ultimi.get(el);
    if (!m) { m = {}; ultimi.set(el, m); }
    if (m[prop] === valore) return;
    m[prop] = valore;
    el.style[prop] = valore;
  }

  /* ---------- prima sezione: arriva dal centro mentre l'intro finisce ---------- */
  function dissolvenzaIngresso() {
    if (!ingresso) return;
    ingresso.removeAttribute('style');
    if (!('IntersectionObserver' in window)) return;
    ingresso.classList.add('ingresso--dissolvenza');
    var oss = new IntersectionObserver(function (voci) {
      voci.forEach(function (v) { if (v.isIntersecting) { ingresso.classList.add('is-visibile'); oss.disconnect(); } });
    }, { threshold: 0.15 });
    oss.observe(ingresso);
  }
  function aggiornaIngresso() {
    if (!ingresso) return;
    var vh = window.innerHeight;
    var t = morbido((vh - primaSezione.getBoundingClientRect().top) / (vh * 0.75));
    imposta(ingresso, 'opacity', t >= 1 ? '' : t.toFixed(3));
    imposta(ingresso, 'transform', t >= 1 ? '' :
      'translateY(' + (-(1 - t) * 14).toFixed(2) + 'vh) scale(' + (0.88 + 0.12 * t).toFixed(4) + ')');
  }

  /* ---------- immagini fisse: l'indirizzo è in data-src, si scaricano solo quando servono ---------- */
  function caricaQuadro(q) {
    if (!q || q.classList.contains('is-caricato') && !q.querySelector('[data-src],[data-srcset]')) return;
    q.classList.add('is-caricato');
    [].forEach.call(q.querySelectorAll('[data-srcset]'), function (s) { s.srcset = s.dataset.srcset; s.removeAttribute('data-srcset'); });
    [].forEach.call(q.querySelectorAll('[data-src]'), function (i) { i.src = i.dataset.src; i.removeAttribute('data-src'); });
  }

  /* ---------- segnaposto sopra un'immagine fissa (ritagliata come "cover") ---------- */
  function puntoSuImmagine(img, fx, fy) {
    var W = sticky.clientWidth, H = sticky.clientHeight;
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return { x: W * fx, y: H * fy };
    var s = Math.max(W / iw, H / ih);
    return { x: (W - iw * s) / 2 + fx * iw * s, y: (H - ih * s) / 2 + fy * ih * s };
  }
  function pinSullaMappa() {
    var img = quadroMappa ? quadroMappa.querySelector('img') : null;
    if (!img) return null;
    var verticale = /verticale/.test(img.currentSrc || '');
    return puntoSuImmagine(img, verticale ? 0.5 : 0.63, verticale ? 0.35 : 0.49);
  }
  function mettiPin(x, y) {
    imposta(pin, 'left', x.toFixed(1) + 'px');
    imposta(pin, 'top', y.toFixed(1) + 'px');
  }

  /* ---------- versione ferma ("riduci movimento"): solo la mappa finale ---------- */
  if (riduci || !canvas) {
    intro.classList.add('intro--statica');
    var sistemaPin = function () { var q = pinSullaMappa(); if (q) mettiPin(q.x, q.y); };
    var imgMappa = quadroMappa && quadroMappa.querySelector('img');
    if (imgMappa) {
      imgMappa.addEventListener('load', sistemaPin);
      caricaQuadro(quadroMappa);
      if (imgMappa.complete && imgMappa.naturalWidth) sistemaPin();
    }
    window.addEventListener('resize', sistemaPin);
    dissolvenzaIngresso();
    return;
  }

  /* ==========================================================================
     Versione animata
     ========================================================================== */
  var modo = 'immagini';                 // 'immagini' finché la scena 3D non è pronta, poi '3d'
  var scena = null;
  var obiettivo = 0, attuale = 0, ultimoDisegno = -1;
  var rafId = 0, tempoPrima = 0;

  function corsa() { return Math.max(1, intro.offsetHeight - window.innerHeight); }
  function leggiScroll() {
    var r = intro.getBoundingClientRect();
    obiettivo = limita(-r.top / corsa());
    return r;
  }
  function puntoIntro(frazione) { return intro.offsetTop + corsa() * frazione; }

  /* ---------- riproduzione automatica ---------- */
  var radice = document.documentElement;
  var auto = null;                       // { da, a(), durata, t, sa, sd, dopo } mentre va da sola
  var attesa = null, timerAttesa = 0;    // scroll arrivato prima che la scena 3D fosse pronta
  var caricando = false;

  // Velocità che cresce piano all'inizio (sa), resta costante e cala piano alla fine (sd)
  function curva(t, sa, sd) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    var v = 1 / (1 - sa / 2 - sd / 2);
    if (t < sa) return v * t * t / (2 * sa);
    if (t > 1 - sd) return 1 - v * (1 - t) * (1 - t) / (2 * sd);
    return v * (sa / 2 + t - sa);
  }
  // Dove comincia la prima sezione, nella stessa misura di p (oltre 1: dopo la fine dell'intro)
  function pSito() {
    if (!primaSezione) return 1;
    return (primaSezione.getBoundingClientRect().top + window.pageYOffset - intro.offsetTop) / corsa();
  }
  // Che cosa farebbe uno scroll verso il basso adesso: 'viaggio' fino alla mappa, 'uscita' verso il sito
  function faseDa() {
    if (radice.classList.contains('menu-aperto')) return null;
    var r = intro.getBoundingClientRect(), vh = window.innerHeight;
    if (r.top > vh * 0.25 || r.bottom <= vh + 2) return null;   // intro non a tutto schermo, o già finita
    return -r.top / corsa() < FERMA_A - 0.003 ? 'viaggio' : 'uscita';
  }
  function avviaAutomatica(fase, dopo) {
    var p0 = limita(-intro.getBoundingClientRect().top / corsa());
    if (fase === 'viaggio') {
      auto = { da: p0, a: function () { return FERMA_A; }, sa: 0.07, sd: 0.14,
        durata: Math.max(1.2, DURATA * (FERMA_A - p0) / FERMA_A) };
    } else {
      auto = { da: p0, a: pSito, sa: 0.3, sd: 0.45, durata: DURATA_USCITA };
    }
    auto.t = 0;
    auto.dopo = dopo || null;
    radice.style.scrollBehavior = 'auto';
    avviaCiclo();
  }
  function parti(fase) {
    if (auto || attesa) return;
    if (caricando) {                     // la scena 3D sta ancora arrivando: si vede la barra, poi parte
      attesa = fase;
      timerAttesa = setTimeout(sblocca, ATTESA_MAX);
      return;
    }
    avviaAutomatica(fase);
  }
  function sblocca() {
    clearTimeout(timerAttesa);
    timerAttesa = 0;
    if (!attesa) return;
    var fase = attesa;
    attesa = null;
    avviaAutomatica(fase);
  }
  function fermaAutomatica() {
    clearTimeout(timerAttesa);
    timerAttesa = 0;
    attesa = null;
    if (!auto) return;
    auto = null;
    radice.style.scrollBehavior = '';
  }
  // Un passo: avanza nel tempo e porta la pagina allo stesso punto. Restituisce p.
  function passoAutomatico(dt) {
    auto.t = Math.min(1, auto.t + dt / auto.durata);
    var p = auto.da + (auto.a() - auto.da) * curva(auto.t, auto.sa, auto.sd);
    window.scrollTo(0, puntoIntro(p));
    if (auto.t >= 1) {
      var dopo = auto.dopo;
      fermaAutomatica();
      if (dopo) dopo();
    }
    return p;
  }

  /* ---------- immagini fisse: si alternano scorrendo ---------- */
  function aggiornaQuadri(p) {
    quadri.forEach(function (q) {
      var da = parseFloat(q.dataset.da), a = parseFloat(q.dataset.a);
      var vicino = p > da - 0.08 && p < a + 0.06;
      if (vicino) caricaQuadro(q);
      var dentro = morbido(tratto(p, da - 0.03, da + 0.01)) * (a >= 1 ? 1 : 1 - morbido(tratto(p, a - 0.01, a + 0.03)));
      if (da <= 0) dentro = a >= 1 ? 1 : 1 - morbido(tratto(p, a - 0.01, a + 0.03));
      imposta(q, 'opacity', dentro.toFixed(3));
      imposta(q, 'visibility', dentro > 0.001 ? 'visible' : 'hidden');
      var z = 1 + 0.07 * tratto(p, da, a);
      imposta(q, 'transform', 'scale(' + z.toFixed(4) + ')');
    });
  }

  /* ---------- tutte le scritte e i pulsanti, legati a p ---------- */
  function aggiornaSopra(p, r) {
    // Nome dell'agenzia all'apertura
    var a = morbido(tratto(p, 0.004, APERTURA_A));
    imposta(apertura, 'opacity', (1 - a).toFixed(3));
    imposta(apertura, 'transform', a > 0 ? 'translateY(' + (-a * 40).toFixed(1) + 'px)' : '');
    imposta(apertura, 'visibility', a >= 1 ? 'hidden' : '');

    didascalie.forEach(function (el) {
      var da = parseFloat(el.dataset.da), aa = parseFloat(el.dataset.a), bordo = (aa - da) * 0.28;
      var entra = morbido((p - da) / bordo), esce = 1 - morbido((p - (aa - bordo)) / bordo);
      imposta(el, 'opacity', Math.min(entra, esce).toFixed(3));
      imposta(el, 'transform', 'translateY(' + ((1 - entra) * 24 - (1 - esce) * 24).toFixed(1) + 'px)');
    });

    // Nomi dei luoghi sulla scena 3D
    etichette.forEach(function (el) {
      var vis = 0;
      if (scena && modo === '3d') {
        var da = parseFloat(el.dataset.da), aa = parseFloat(el.dataset.a);
        vis = Math.min(morbido(tratto(p, da, da + 0.02)), 1 - morbido(tratto(p, aa - 0.02, aa)));
        if (vis > 0) {
          var q = scena.proietta(parseFloat(el.dataset.lon), parseFloat(el.dataset.lat));
          if (!q.visibile) vis = 0;
          else imposta(el, 'transform', 'translate(' + q.x.toFixed(1) + 'px,' + q.y.toFixed(1) + 'px)');
        }
      }
      imposta(el, 'opacity', vis.toFixed(3));
      imposta(el, 'visibility', vis > 0.001 ? 'visible' : 'hidden');
    });

    // Segnaposto dell'agenzia: cade sulla mappa
    var cade = tratto(p, PIN_DA, PIN_A);
    var visPin = p >= PIN_DA ? 1 : 0;
    if (visPin) {
      var q2 = (scena && modo === '3d') ? scena.proietta(AGENZIA.lon, AGENZIA.lat) : pinSullaMappa();
      if (q2) mettiPin(q2.x, q2.y);
      // caduta con un piccolo rimbalzo
      var y = cade < 0.7 ? -(1 - Math.pow(cade / 0.7, 2)) * 70 : -Math.sin((cade - 0.7) / 0.3 * Math.PI) * 9;
      pin.style.setProperty('--caduta', y.toFixed(1) + 'px');
    }
    imposta(pin, 'opacity', visPin ? Math.min(1, cade * 4).toFixed(3) : '0');
    imposta(pin, 'visibility', visPin ? 'visible' : 'hidden');
    pin.classList.toggle('is-arrivato', cade >= 1);

    // Nome, indirizzo e pulsanti
    var f = morbido(tratto(p, FINALE_DA, FINALE_A));
    imposta(finale, 'opacity', f.toFixed(3));
    imposta(finale, 'transform', f >= 1 ? 'none' : 'translateY(' + ((1 - f) * 26).toFixed(1) + 'px)');
    imposta(finale, 'visibility', f > 0.001 ? 'visible' : 'hidden');
    finale.classList.toggle('is-attivo', f > 0.6);

    // Invito a continuare: arriva con la scheda e se ne va quando tutto si schiarisce
    if (continua) {
      var c = morbido(tratto(p, FINALE_DA + 0.015, FINALE_A + 0.005)) * (1 - morbido(tratto(p, BIANCO_DA, BIANCO_DA + 0.025)));
      imposta(continua, 'opacity', c.toFixed(3));
      imposta(continua, 'transform', c >= 1 ? 'none' : 'translateY(' + ((1 - c) * 16).toFixed(1) + 'px)');
      imposta(continua, 'visibility', c > 0.001 ? 'visible' : 'hidden');
    }

    // Schiarimento finale verso il sito
    var b = morbido(tratto(p, BIANCO_DA, BIANCO_A));
    imposta(bianco, 'opacity', b.toFixed(3));
    imposta(canvas, 'visibility', b >= 1 ? 'hidden' : '');

    // Fonti: ognuna si vede quando i suoi dati sono sullo schermo
    fonti.forEach(function (el) {
      var su = p >= parseFloat(el.dataset.da) && p < parseFloat(el.dataset.a);
      if (el.hidden === su) el.hidden = !su;
    });
    intro.classList.toggle('intro--chiara', p >= BUIO_A);

    if (suggerimento) imposta(suggerimento, 'opacity', p > 0.02 || intro.classList.contains('intro--carica') ? '0' : '1');

    // Intestazione trasparente nell'intro, con scritte chiare finché il fondo è scuro
    var dentroIntro = r.bottom > window.innerHeight * 0.5;
    if (header) {
      header.classList.toggle('is-trasparente', p < BIANCO_DA && dentroIntro);
      header.classList.toggle('is-sul-buio', p < BUIO_A && dentroIntro);
    }
    // "Salta intro" sempre a portata finché si è nell'intro
    salta.hidden = !(dentroIntro && p < 0.97);

    if (p >= 0.88) segnaVista();
  }

  /* ---------- ciclo: smorzamento e disegno ---------- */
  var lenti = [], controlloFatto = false;
  function ciclo(ora) {
    rafId = 0;
    var dt = tempoPrima ? Math.min(0.1, (ora - tempoPrima) / 1000) : 1 / 60;
    var grezzo = tempoPrima ? (ora - tempoPrima) / 1000 : 0;
    tempoPrima = ora;
    var pAuto = auto ? passoAutomatico(dt) : -1;
    var r = leggiScroll();
    aggiornaIngresso();
    var fuori = r.bottom <= 0 || r.top >= window.innerHeight;
    if (pAuto >= 0) {
      obiettivo = attuale = limita(pAuto);   // va da sola: già morbida, niente smorzamento
    } else {
      var diff = obiettivo - attuale;
      if (Math.abs(diff) < 0.0003) attuale = obiettivo;
      else attuale += diff * (1 - Math.exp(-dt * 7.5));
    }

    if (!fuori) {
      if (modo === '3d') {
        scena.disegna(attuale, ora / 1000);
        // Dispositivo troppo lento? Si passa alle immagini fisse
        if (!controlloFatto && grezzo > 0 && grezzo < 0.5 && document.visibilityState === 'visible') {
          lenti.push(grezzo);
          if (lenti.length >= 50) {
            controlloFatto = true;
            lenti.sort(function (x, y) { return x - y; });
            if (lenti[25] > 0.05) passaAImmagini();
          }
        }
      } else {
        aggiornaQuadri(attuale);
      }
      aggiornaSopra(attuale, r);
      ultimoDisegno = attuale;
    } else {
      if (header) { header.classList.remove('is-trasparente'); header.classList.remove('is-sul-buio'); }
      salta.hidden = true;
    }
    // Il ciclo continua finché l'intro è sullo schermo (le nuvole girano) o resta movimento da finire
    if (!fuori || attuale !== obiettivo || auto) rafId = window.requestAnimationFrame(ciclo);
    else tempoPrima = 0;
  }
  function avviaCiclo() { if (!rafId) rafId = window.requestAnimationFrame(ciclo); }

  function passaAImmagini() {
    if (modo === 'immagini' && !scena) return;
    modo = 'immagini';
    intro.classList.remove('intro--3d');
    if (scena) { try { scena.distruggi(); } catch (e) { /* niente */ } scena = null; }
    canvas.classList.remove('is-pronto');
    avviaCiclo();
  }

  /* ---------- scena 3D: si prova solo dove può funzionare bene ---------- */
  function supportaWebGL2() {
    try { var c = document.createElement('canvas'); return !!(window.WebGL2RenderingContext && c.getContext('webgl2')); }
    catch (e) { return false; }
  }
  var conn = navigator.connection || {};
  var mobile = window.matchMedia('(max-width: 767px), (pointer: coarse) and (max-width: 1100px)').matches;
  var prova3d = !parametri.has('semplice') && supportaWebGL2() && !conn.saveData && window.fetch && window.Promise;

  function mostraAvanzamento(f) {
    var pct = Math.round(limita(f) * 100);
    if (barra) barra.style.transform = 'scaleX(' + limita(f).toFixed(3) + ')';
    if (caricamento) caricamento.setAttribute('aria-valuenow', String(pct));
  }
  function fineCaricamento() {
    intro.classList.remove('intro--carica');
    if (caricamento) caricamento.setAttribute('aria-hidden', 'true');
  }

  if (prova3d) {
    intro.classList.add('intro--carica');
    mostraAvanzamento(0.02);
    // Il codice pesa circa un quarto: intanto la barra avanza piano
    var finto = 0.02, timerFinto = setInterval(function () { finto = Math.min(0.2, finto + 0.01); mostraAvanzamento(finto); }, 120);
    // ?esporta3d (solo per preparare le immagini fisse): sempre la versione appena compilata
    var versioneScena = parametri.has('esporta3d') ? VERSIONE + '-' + Date.now() : VERSIONE;
    var url = new URL('js/intro-3d-scena.js?v=' + versioneScena, document.baseURI).href;
    var importa;
    try { importa = new Function('u', 'return import(u)'); } catch (e) { importa = null; }
    caricando = !!importa;
    if (!importa) { clearInterval(timerFinto); fineCaricamento(); }
    else importa(url).then(function (mod) {
      clearInterval(timerFinto);
      mostraAvanzamento(0.25);
      return mod.avvia(canvas, {
        base: 'dati/intro/', versione: versioneScena, mobile: mobile, esporta: parametri.has('esporta3d'),
        suAvanzamento: function (f) { mostraAvanzamento(0.25 + 0.75 * f); },
      });
    }).then(function (s) {
      scena = s;
      modo = '3d';
      intro.classList.add('intro--3d');
      mostraAvanzamento(1);
      canvas.classList.add('is-pronto');
      setTimeout(fineCaricamento, 350);
      canvas.addEventListener('webglcontextlost', function (ev) { ev.preventDefault(); passaAImmagini(); });
      if (parametri.has('esporta3d')) window.intro3d = scena;
      ultimoDisegno = -1;
      caricando = false;
      sblocca();
      avviaCiclo();
    }).catch(function (err) {
      clearInterval(timerFinto);
      if (window.console) console.warn('Intro 3D non disponibile, uso le immagini fisse:', err);
      fineCaricamento();
      passaAImmagini();
      caricando = false;
      sblocca();
    });
  }

  /* ---------- "già vista" in questa visita ---------- */
  var CHIAVE_VISTA = '360gradi-intro-vista';
  var giaSegnata = false;
  function segnaVista() {
    if (giaSegnata) return;
    giaSegnata = true;
    try { sessionStorage.setItem(CHIAVE_VISTA, '1'); } catch (e) { /* navigazione privata */ }
  }
  function eraVista() { try { return sessionStorage.getItem(CHIAVE_VISTA) === '1'; } catch (e) { return false; } }

  function vaiA(y) {
    fermaAutomatica();
    var prima = radice.style.scrollBehavior;
    radice.style.scrollBehavior = 'auto';
    window.scrollTo(0, y);
    radice.style.scrollBehavior = prima;
    leggiScroll();
    attuale = obiettivo;                 // salto voluto: niente animazione
  }
  function vaiAlSito() {
    vaiA(primaSezione ? primaSezione.getBoundingClientRect().top + window.pageYOffset : puntoIntro(1));
  }

  salta.addEventListener('click', function () {
    segnaVista();
    vaiAlSito();
    if (titoloSezione) titoloSezione.focus({ preventScroll: true });
  });
  // "Scopri dove ti portiamo": come lo scroll sulla mappa, si va da soli fino alla prima sezione
  if (continua) continua.addEventListener('click', function (ev) {
    if (!primaSezione) return;
    ev.preventDefault();
    segnaVista();
    fermaAutomatica();
    avviaAutomatica('uscita', function () {
      if (titoloSezione) titoloSezione.focus({ preventScroll: true });
    });
  });
  // Con la tastiera i pulsanti finali si trovano già visibili
  finale.addEventListener('focusin', function () {
    if (attuale < FINALE_A) vaiA(puntoIntro(FERMA_A));
  });

  /* ---------- lo scroll verso il basso fa partire l'intro; mentre va da sola lo scroll è fermo ---------- */
  var ultimaRotella = 0;
  window.addEventListener('wheel', function (ev) {
    if (ev.ctrlKey) return;                                   // zoom con Ctrl + rotella
    var ora = Date.now(), prima = ultimaRotella;
    if (auto || attesa) { ev.preventDefault(); ultimaRotella = ora; return; }
    if (ev.deltaY <= 0 || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
    var fase = faseDa();
    if (!fase) return;
    ev.preventDefault();
    ultimaRotella = ora;
    // Rotella ancora in movimento (o inerzia del touchpad) dal gesto di prima: si aspetta un gesto nuovo
    if (ora - prima < 350) return;
    parti(fase);
  }, { passive: false });

  var tocco = null;
  window.addEventListener('touchstart', function (ev) {
    tocco = ev.touches.length === 1 ? { x: ev.touches[0].clientX, y: ev.touches[0].clientY, deciso: false } : null;
  }, { passive: true });
  window.addEventListener('touchmove', function (ev) {
    if (auto || attesa) { if (ev.cancelable) ev.preventDefault(); return; }
    if (!tocco || tocco.deciso || ev.touches.length !== 1) return;
    var dx = ev.touches[0].clientX - tocco.x, dy = ev.touches[0].clientY - tocco.y;
    if (!dx && !dy) return;
    tocco.deciso = true;                                      // la direzione si decide al primo movimento
    if (dy >= 0 || Math.abs(dx) > Math.abs(dy)) return;       // dito verso il basso o di lato: scorrimento normale
    var fase = faseDa();
    if (!fase || !ev.cancelable) return;
    ev.preventDefault();
    parti(fase);
  }, { passive: false });

  var TASTI_SCORRIMENTO = { ArrowDown: 1, ArrowUp: 1, PageDown: 1, PageUp: 1, Home: 1, End: 1, ' ': 1, Spacebar: 1 };
  document.addEventListener('keydown', function (ev) {
    if (ev.altKey || ev.ctrlKey || ev.metaKey || !TASTI_SCORRIMENTO[ev.key]) return;
    var el = ev.target;
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
    var spazio = ev.key === ' ' || ev.key === 'Spacebar';
    if (spazio && el && el.closest && el.closest('a, button, summary, [role="button"]')) return;
    if (auto || attesa) { ev.preventDefault(); return; }
    var giu = ev.key === 'ArrowDown' || ev.key === 'PageDown' || (spazio && !ev.shiftKey);
    if (!giu) return;
    var fase = faseDa();
    if (!fase) return;
    ev.preventDefault();
    parti(fase);
  });

  // Un link o un pulsante (menu, "Salta intro", preventivo…) interrompe la riproduzione
  document.addEventListener('click', function (ev) {
    if (!auto && !attesa) return;
    if (ev.target && ev.target.closest && ev.target.closest('a[href], button')) fermaAutomatica();
  }, true);

  window.addEventListener('scroll', avviaCiclo, { passive: true });
  window.addEventListener('resize', function () {
    if (scena) scena.dimensiona();
    avviaCiclo();
  });
  document.addEventListener('visibilitychange', function () { tempoPrima = 0; avviaCiclo(); });

  salta.hidden = false;
  var navigazione = window.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
  var nuovaApertura = !navigazione || navigazione.type === 'navigate';
  if (eraVista() && nuovaApertura && !window.location.hash && window.pageYOffset < 10) {
    giaSegnata = true;
    vaiAlSito();
  }
  leggiScroll();
  attuale = obiettivo;
  avviaCiclo();
})();
