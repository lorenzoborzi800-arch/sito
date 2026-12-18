/* ==========================================================================
   360 gradi – funzioni comuni a tutte le pagine
   menu, sottomenu, comparsa delle sezioni, video caricati solo quando
   servono, banner cookie e mappa Google caricata solo con il consenso.
   ========================================================================== */
(function () {
  'use strict';

  var docEl = document.documentElement;
  var riduciMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Anno nel footer ---------- */
  document.querySelectorAll('[data-anno]').forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  /* ---------- Menu su cellulare ---------- */
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('menu');

  function impostaMenu(aperto) {
    if (!toggle || !nav) return;
    toggle.setAttribute('aria-expanded', String(aperto));
    toggle.setAttribute('aria-label', aperto ? 'Chiudi il menu' : 'Apri il menu');
    nav.classList.toggle('is-open', aperto);
    docEl.classList.toggle('menu-aperto', aperto);
  }

  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      impostaMenu(toggle.getAttribute('aria-expanded') !== 'true');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) impostaMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) {
        impostaMenu(false);
        toggle.focus();
      }
    });
    var desktop = window.matchMedia('(min-width: 1100px)');
    var suCambio = function (e) { if (e.matches) impostaMenu(false); };
    if (desktop.addEventListener) desktop.addEventListener('change', suCambio);
  }

  /* ---------- Sottomenu "Viaggi" ---------- */
  document.querySelectorAll('.ha-sotto > .nav__link').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var li = btn.parentElement;
      var aperto = li.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(aperto));
    });
  });
  document.addEventListener('click', function (e) {
    document.querySelectorAll('.ha-sotto.is-open').forEach(function (li) {
      if (!li.contains(e.target) && window.innerWidth >= 1100) {
        li.classList.remove('is-open');
        li.querySelector('.nav__link').setAttribute('aria-expanded', 'false');
      }
    });
  });

  /* ---------- Comparsa leggera delle sezioni ---------- */
  var daRivelare = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !riduciMovimento.matches) {
    var osservaComparsa = new IntersectionObserver(function (voci) {
      voci.forEach(function (v) {
        if (v.isIntersecting) {
          v.target.classList.add('is-visible');
          osservaComparsa.unobserve(v.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    daRivelare.forEach(function (el) { osservaComparsa.observe(el); });
  } else {
    daRivelare.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ---------- Video: si caricano solo quando arrivano sullo schermo ---------- */
  var video = document.querySelectorAll('video[data-src]');
  function caricaVideo(v) {
    if (v.dataset.caricato) return;
    v.src = v.dataset.src;
    v.dataset.caricato = '1';
  }
  if ('IntersectionObserver' in window) {
    var osservaVideo = new IntersectionObserver(function (voci) {
      voci.forEach(function (voce) {
        var v = voce.target;
        if (voce.isIntersecting) {
          if (riduciMovimento.matches) return; // con "riduci movimento" resta l'immagine fissa
          caricaVideo(v);
          var p = v.play();
          if (p && p.catch) p.catch(function () {});
        } else if (v.dataset.caricato) {
          v.pause();
        }
      });
    }, { rootMargin: '200px 0px', threshold: 0.01 });
    video.forEach(function (v) { osservaVideo.observe(v); });
  }

  /* ---------- Cookie e consenso ---------- */
  var CHIAVE = '360gradi-consenso-cookie';
  var banner = document.getElementById('cookie-banner');

  function leggiConsenso() {
    try { return JSON.parse(localStorage.getItem(CHIAVE)); } catch (e) { return null; }
  }
  function salvaConsenso(esterni) {
    var valore = { necessari: true, esterni: !!esterni, data: new Date().toISOString(), versione: 1 };
    try { localStorage.setItem(CHIAVE, JSON.stringify(valore)); } catch (e) { /* navigazione privata */ }
    applicaConsenso(valore);
    if (banner) banner.hidden = true;
  }
  function applicaConsenso(valore) {
    if (valore && valore.esterni) {
      document.querySelectorAll('[data-mappa]').forEach(caricaMappa);
    }
  }

  if (banner) {
    banner.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cookie]');
      if (!b) return;
      salvaConsenso(b.dataset.cookie === 'accetta');
    });
    var stato = leggiConsenso();
    if (!stato) banner.hidden = false;
    else applicaConsenso(stato);
  }
  document.querySelectorAll('[data-apri-cookie]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!banner) return;
      banner.hidden = false;
      var primo = banner.querySelector('button');
      if (primo) primo.focus();
    });
  });

  /* ---------- Mappa Google (solo dopo consenso o clic) ---------- */
  function caricaMappa(box) {
    if (!box || box.querySelector('iframe')) return;
    var f = document.createElement('iframe');
    f.src = box.dataset.mappa;
    f.title = 'Mappa: 360 gradi in Via Nunzio Caudullo 3, Misterbianco';
    f.loading = 'lazy';
    f.referrerPolicy = 'no-referrer-when-downgrade';
    f.allowFullscreen = true;
    box.appendChild(f);
    var avviso = box.querySelector('.mappa__consenso');
    if (avviso) avviso.hidden = true;
  }
  document.querySelectorAll('[data-carica-mappa]').forEach(function (b) {
    b.addEventListener('click', function () { caricaMappa(b.closest('[data-mappa]')); });
  });
})();
