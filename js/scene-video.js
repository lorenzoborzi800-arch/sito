/* ==========================================================================
   360 gradi – video a tutto schermo nella home
   - Ogni video riempie lo schermo; scorrendo, il successivo gli scorre sopra.
   - Il video parte da solo (senza audio, in loop) quando ci arrivi.
     Il file si scarica poco prima (quando la sezione si avvicina, e il
     video seguente mentre guardi quello prima), così parte subito.
   - Con "risparmio dati", connessione 2G o "riduci movimento" resta
     l'immagine di anteprima (il video parte solo con il tasto riproduci).
   - Se il browser blocca l'avvio automatico (per esempio con il risparmio
     energetico), il video parte al primo tocco o clic sulla pagina.
   - Ogni video ha il suo tasto pausa.
   - Sopra i video l'intestazione diventa trasparente (classe is-sui-video).
   ========================================================================== */
(function () {
  'use strict';

  var sezione = document.querySelector('.video-storie');
  if (!sezione) return;
  var scene = Array.prototype.slice.call(sezione.querySelectorAll('.scena'));
  if (!scene.length) return;
  var header = document.querySelector('.site-header');

  var riduci = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var rete = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  var lenta = !!(rete && (rete.saveData || /(^|-)2g$/.test(rete.effectiveType || '')));
  var soloAnteprima = riduci || lenta;

  var video = scene.map(function (s) { return s.querySelector('video'); });
  var ombre = scene.map(function (s) { return s.querySelector('.scena__ombra'); });

  /* Prepara il file di un video senza farlo partire */
  function prepara(v) {
    if (!v || soloAnteprima || v.getAttribute('src') || !v.dataset.video) return;
    v.muted = true;
    v.preload = 'auto';
    v.src = v.dataset.video;
  }
  function prossimoVideo(i) {
    for (var j = i + 1; j < video.length; j++) if (video[j]) return video[j];
    return null;
  }

  /* Quando la sezione si avvicina: le anteprime e il primo video */
  function avvicinamento() {
    video.forEach(function (v) {
      if (v && v.dataset.poster) { v.poster = v.dataset.poster; v.removeAttribute('data-poster'); }
    });
    prepara(prossimoVideo(-1));
  }
  if ('IntersectionObserver' in window) {
    var vicino = new IntersectionObserver(function (voci) {
      if (voci.some(function (v) { return v.isIntersecting; })) { avvicinamento(); vicino.disconnect(); }
    }, { rootMargin: '150% 0px' });
    vicino.observe(sezione);
  } else {
    avvicinamento();
  }

  /* Pulsante pausa / riproduci su ogni video.
     inPausa: fermato da chi guarda (o solo anteprima); bloccato: il browser non l'ha fatto partire. */
  var ICONA_PAUSA = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>';
  var ICONA_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor"/></svg>';
  var inPausa = video.map(function () { return soloAnteprima; });
  var bloccato = video.map(function () { return false; });
  var attiva = -1;

  var pulsanti = video.map(function (v, i) {
    if (!v) return null;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'scena__pausa';
    b.addEventListener('click', function () {
      if (inPausa[i] || bloccato[i]) {
        inPausa[i] = false;
        bloccato[i] = false;
        if (i === attiva) avvia(v);
      } else {
        inPausa[i] = true;
        ferma(v);
      }
      aggiornaPulsante(i);
    });
    v.parentNode.appendChild(b);
    return b;
  });
  function aggiornaPulsante(i) {
    var b = pulsanti[i];
    if (!b) return;
    var fermo = inPausa[i] || bloccato[i];
    b.innerHTML = fermo ? ICONA_PLAY : ICONA_PAUSA;
    b.setAttribute('aria-label', fermo ? 'Riproduci il video' : 'Metti in pausa il video');
  }
  video.forEach(function (v, i) { aggiornaPulsante(i); });

  /* Avvio bloccato dal browser: si riprova al primo tocco, clic o tasto */
  var inAttesa = false;
  var EVENTI_TOCCO = ['pointerdown', 'touchend', 'keydown'];
  function riprovaAlTocco() {
    inAttesa = false;
    EVENTI_TOCCO.forEach(function (t) { document.removeEventListener(t, riprovaAlTocco, true); });
    if (attiva >= 0 && video[attiva] && bloccato[attiva]) {
      bloccato[attiva] = false;
      aggiornaPulsante(attiva);
      avvia(video[attiva]);
    }
  }
  function aspettaTocco() {
    if (inAttesa) return;
    inAttesa = true;
    EVENTI_TOCCO.forEach(function (t) { document.addEventListener(t, riprovaAlTocco, true); });
  }

  function avvia(v) {
    var i = video.indexOf(v);
    if (!v || inPausa[i]) return;
    if (!v.getAttribute('src') && v.dataset.video) {
      v.muted = true;
      v.preload = 'auto';
      v.src = v.dataset.video;
    }
    var riproduzione = v.play();
    if (riproduzione && riproduzione.then) {
      riproduzione.then(function () {
        if (bloccato[i]) { bloccato[i] = false; aggiornaPulsante(i); }
      }, function (err) {
        // NotAllowedError = avvio automatico non permesso; gli altri errori sono interruzioni normali
        if (err && err.name === 'NotAllowedError' && !inPausa[i]) {
          bloccato[i] = true;
          aggiornaPulsante(i);
          aspettaTocco();
        }
      });
    }
  }
  function ferma(v) { if (v && !v.paused) v.pause(); }

  var rafId = 0;
  var ultimeOmbre = [];

  function aggiorna() {
    rafId = 0;
    var r = sezione.getBoundingClientRect();
    var vh = window.innerHeight;
    var alto = parseFloat(getComputedStyle(scene[0]).top) || 0;
    var h = scene[0].offsetHeight || 1;
    var pos = (alto - r.top) / h;          // 0 = primo video a schermo, 1 = secondo, ...
    var n = scene.length;

    var nuova = -1;
    if (r.top < vh && r.bottom > alto && pos > -0.6 && pos < n - 0.5) {
      nuova = Math.min(n - 1, Math.max(0, Math.round(pos)));
    }

    if (nuova !== attiva) {
      if (attiva >= 0) { scene[attiva].classList.remove('is-attiva'); ferma(video[attiva]); }
      if (nuova >= 0) {
        scene[nuova].classList.add('is-attiva');
        avvia(video[nuova]);
        prepara(prossimoVideo(nuova));
      }
      attiva = nuova;
    }

    // Il video che viene coperto dal successivo si scurisce un po'
    ombre.forEach(function (o, i) {
      if (!o) return;
      var c = Math.min(1, Math.max(0, pos - i));
      var valore = (c * 0.6).toFixed(3);
      if (ultimeOmbre[i] !== valore) { ultimeOmbre[i] = valore; o.style.opacity = valore; }
    });

    // Intestazione trasparente finché sotto di lei c'è un video
    if (header) {
      var hh = header.offsetHeight;
      var sopra = r.top <= hh * 0.5 && r.bottom > hh;
      if (header.classList.contains('is-sui-video') !== sopra) header.classList.toggle('is-sui-video', sopra);
    }
  }

  function richiedi() { if (!rafId) rafId = window.requestAnimationFrame(aggiorna); }
  window.addEventListener('scroll', richiedi, { passive: true });
  window.addEventListener('resize', richiedi);

  // Se la scheda del browser non è visibile, i video si fermano
  document.addEventListener('visibilitychange', function () {
    if (attiva < 0) return;
    if (document.hidden) ferma(video[attiva]); else avvia(video[attiva]);
  });

  aggiorna();
})();
