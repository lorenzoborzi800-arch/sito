/* ==========================================================================
   360 gradi – "Scopri le Eolie": modello 3D delle isole (home)
   - Il modello (js/eolie-3d-scena.js, fatto con Three.js) si scarica solo
     quando la sezione si avvicina, con una piccola animazione di caricamento.
   - Senza WebGL, con "risparmio dati" o se il dispositivo è troppo lento
     resta l'immagine del modello con le isole cliccabili.
   - Clic su un'isola (nel modello, sull'immagine o sui pulsanti): si apre la
     scheda con foto, descrizione e "Richiedi un preventivo".
   - Senza JavaScript si vedono l'immagine e tutte le schede, una dopo l'altra.
   ========================================================================== */
(function () {
  'use strict';

  var box = document.querySelector('[data-eolie3d]');
  if (!box) return;
  var VERSIONE = '202612152100';
  var sezione = box.closest('section') || box.parentNode;

  function lista(l) { return Array.prototype.slice.call(l); }
  var pannello = box.querySelector('.eolie3d__schede');
  var schede = lista(sezione.querySelectorAll('.scheda-isola'));
  var pulsanti = lista(sezione.querySelectorAll('.isola-btn'));
  var punti = lista(box.querySelectorAll('.eolie3d__punto'));
  var caricamento = box.querySelector('.eolie3d__caricamento');
  var percentuale = box.querySelector('[data-percentuale]');
  var comandi = box.querySelector('.eolie3d__comandi');
  var aiuto = box.querySelector('.eolie3d__aiuto');
  var poster = box.querySelector('.eolie3d__poster');
  var quadro = box.querySelector('.eolie3d__quadro');
  var vicino = null; // vista ravvicinata dell'isola: creata al primo clic sull'immagine statica

  var riduci = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var tocco = window.matchMedia('(pointer: coarse)').matches;
  var api = null, scelta = null, origine = null, stato = 'attesa', timerChiusura = 0;

  schede.forEach(function (s) { s.hidden = true; });

  /* ---------- Schede delle isole ---------- */
  // quanto spostare la vista perché l'isola resti visibile accanto alla scheda
  function cornice() {
    if (!pannello || stato !== '3d') return { x: 0, y: 0 };
    if (window.innerWidth >= 900) return { x: Math.round((box.clientWidth - pannello.offsetLeft) / 2), y: 0 };
    return { x: 0, y: Math.round((box.clientHeight - pannello.offsetTop) / 2) };
  }

  function apri(id, daDove) {
    if (!id) return;
    clearTimeout(timerChiusura);
    scelta = id;
    origine = daDove && daDove.focus ? daDove : null;
    schede.forEach(function (s) { s.hidden = s.dataset.isola !== id; });
    pulsanti.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.isola === id)); });
    punti.forEach(function (p) { p.classList.toggle('is-scelta', p.dataset.isola === id); });
    box.classList.add('eolie3d--scheda-aperta');
    if (pannello) pannello.scrollTop = 0;
    nascondiAiuto();
    mettiInVista();
    if (api) api.vola(id, cornice());
    if (stato === 'statico') avvicinaStatico(id);
    var titolo = document.getElementById('scheda-' + id + '-titolo');
    if (titolo && origine) titolo.focus({ preventScroll: true });
  }

  // la scheda deve comparire subito e intera: il riquadro va tutto tra la barra in alto
  // e la barra Chiama / WhatsApp / Preventivo del cellulare, senza aspettare uno scorrimento lento
  function mettiInVista() {
    var testa = document.querySelector('.site-header');
    var barra = document.querySelector('.barra-azioni');
    var su = (testa ? Math.max(0, testa.getBoundingClientRect().bottom) : 0) + 8;
    var giu = window.innerHeight - 8;
    if (barra && barra.offsetHeight) giu = Math.min(giu, barra.getBoundingClientRect().top - 8);
    var r = box.getBoundingClientRect(), sposta = 0;
    // troppo alto per starci tutto, o sotto la barra in alto: si allinea in cima
    if (r.height > giu - su || r.top < su) sposta = r.top - su;
    else if (r.bottom > giu) sposta = r.bottom - giu;
    if (Math.abs(sposta) < 2) return;
    var radice = document.documentElement, prima = radice.style.scrollBehavior;
    radice.style.scrollBehavior = 'auto';
    window.scrollTo(0, window.pageYOffset + sposta);
    radice.style.scrollBehavior = prima;
  }

  /* ---------- Immagine statica: clic su un'isola ---------- */
  // l'immagine si ingrandisce verso l'isola, poi arriva la sua vista ravvicinata (fatta dal modello 3D)
  var timerVicino = 0;
  function quota(el, nome) { return parseFloat(el.style.getPropertyValue(nome)) / 100 || 0.5; }
  function avvicinaStatico(id) {
    var punto = box.querySelector('.eolie3d__punto[data-isola="' + id + '"]');
    if (!quadro || !poster || !punto) return;
    var W = quadro.clientWidth, H = quadro.clientHeight;
    // sul computer la scheda copre la parte destra: l'isola va al centro della parte libera
    var accanto = window.innerWidth >= 900 && pannello;
    var cx = accanto ? pannello.offsetLeft / 2 : W / 2, cy = H / 2;
    var s = 2.6;
    var tx = Math.min(0, Math.max(W - s * W, cx - s * quota(punto, '--x') * W));
    var ty = Math.min(0, Math.max(H - s * H, cy - s * quota(punto, '--y') * H));
    box.classList.add('eolie3d--vicino');
    if (!riduci) poster.style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + s + ')';
    if (!vicino) {
      vicino = document.createElement('img');
      vicino.className = 'eolie3d__vicino';
      vicino.alt = '';
      vicino.decoding = 'async';
      vicino.hidden = true;
      poster.parentNode.insertBefore(vicino, poster.nextSibling);
    }
    clearTimeout(timerVicino);
    var eraVisibile = vicino.classList.contains('is-visibile');
    vicino.classList.remove('is-visibile');
    var file = 'img/eolie-3d-' + id + (accanto ? '-lato' : '') + '.webp';
    timerVicino = setTimeout(function () {
      function pronto() {
        if (scelta !== id) return;
        vicino.style.transformOrigin = Math.round(cx) + 'px ' + Math.round(cy) + 'px';
        vicino.hidden = false;
        void vicino.offsetWidth;
        vicino.classList.add('is-visibile');
      }
      if (vicino.getAttribute('src') === file && vicino.complete && vicino.naturalWidth) { pronto(); return; }
      vicino.onload = pronto;
      vicino.src = file;
    }, riduci ? 0 : (eraVisibile ? 600 : 550)); // se c'era un'altra isola, prima sparisce
  }
  function allontanaStatico() {
    clearTimeout(timerVicino);
    box.classList.remove('eolie3d--vicino');
    if (poster) poster.style.transform = '';
    if (!vicino) return;
    vicino.classList.remove('is-visibile');
    timerVicino = setTimeout(function () { if (!scelta) vicino.hidden = true; }, 650);
  }
  var timerMisure = 0;
  window.addEventListener('resize', function () {
    clearTimeout(timerMisure);
    timerMisure = setTimeout(function () { if (stato === 'statico' && scelta) avvicinaStatico(scelta); }, 200);
  });

  function chiudi() {
    if (!scelta) { if (api) api.vistaCompleta(); return; }
    scelta = null;
    box.classList.remove('eolie3d--scheda-aperta');
    pulsanti.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
    punti.forEach(function (p) { p.classList.remove('is-scelta'); });
    // la scheda resta piena mentre esce
    timerChiusura = setTimeout(function () { schede.forEach(function (s) { s.hidden = true; }); }, riduci ? 0 : 450);
    if (api) api.vistaCompleta();
    if (stato === 'statico') allontanaStatico();
    if (origine) origine.focus({ preventScroll: true });
    origine = null;
  }

  pulsanti.forEach(function (b) {
    b.addEventListener('click', function () {
      if (scelta === b.dataset.isola) chiudi(); else apri(b.dataset.isola, b);
    });
  });
  punti.forEach(function (p) {
    p.addEventListener('click', function () { apri(p.dataset.isola, p); });
  });
  lista(sezione.querySelectorAll('[data-vista-completa]')).forEach(function (b) {
    b.addEventListener('click', chiudi);
  });
  lista(box.querySelectorAll('[data-zoom]')).forEach(function (b) {
    b.addEventListener('click', function () { if (api) api.zoom(+b.getAttribute('data-zoom')); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !scelta) return;
    var a = document.activeElement;
    if (!a || a === document.body || sezione.contains(a)) chiudi();
  });

  /* ---------- Suggerimenti ---------- */
  var mac = /Mac|iPhone|iPad/.test(navigator.platform || '');
  var testi = {
    inizio: tocco
      ? 'Scorri di lato per girare le isole, usa due dita per avvicinarti'
      : 'Trascina per girare le isole, clicca su un’isola per scoprirla',
    rotella: 'Per avvicinarti tieni premuto ' + (mac ? '⌘' : 'Ctrl') + ' mentre usi la rotellina',
  };
  var timerAiuto = 0;
  function mostraAiuto(chiave) {
    if (!aiuto) return;
    if (chiave === 'rotella' && aiuto.classList.contains('is-visibile') && aiuto.dataset.chiave === 'rotella') return;
    aiuto.textContent = testi[chiave] || '';
    aiuto.dataset.chiave = chiave;
    aiuto.hidden = false;
    window.requestAnimationFrame(function () { aiuto.classList.add('is-visibile'); });
    clearTimeout(timerAiuto);
    timerAiuto = setTimeout(nascondiAiuto, chiave === 'inizio' ? 5500 : 2600);
  }
  function nascondiAiuto() { if (aiuto) aiuto.classList.remove('is-visibile'); }

  /* ---------- Immagine statica (riserva) ---------- */
  function modoStatico() {
    if (api) { try { api.distruggi(); } catch (e) { /* niente */ } api = null; }
    stato = 'statico';
    box.classList.remove('eolie3d--carica', 'eolie3d--pronta');
    box.classList.add('eolie3d--statica');
    if (caricamento) caricamento.hidden = true;
    if (comandi) comandi.hidden = true;
    nascondiAiuto();
    if (poster) poster.loading = 'eager';
    if (scelta) avvicinaStatico(scelta);
  }

  /* ---------- Modello 3D ---------- */
  function progresso(p) {
    if (percentuale) percentuale.textContent = String(Math.round(Math.max(0, Math.min(1, p)) * 100));
  }

  function avvia3D() {
    stato = 'carica';
    box.classList.add('eolie3d--carica');
    if (caricamento) caricamento.hidden = false;
    progresso(0.02);
    var url = new URL('js/eolie-3d-scena.js?v=' + VERSIONE, document.baseURI).href;
    var importa;
    try { importa = new Function('u', 'return import(u)'); } catch (e) { modoStatico(); return; }
    importa(url).then(function (modulo) {
      return modulo.avvia(box, {
        base: 'dati/', versione: VERSIONE, leggera: leggera, riduci: riduci, tocco: tocco,
        progresso: progresso,
        scegli: function (id) { apri(id, null); },
        lento: modoStatico,
        aiuto: mostraAiuto,
        interazione: nascondiAiuto,
      });
    }).then(function (comandiScena) {
      if (stato !== 'carica') { comandiScena.distruggi(); return; }
      api = comandiScena;
      stato = '3d';
      box.classList.remove('eolie3d--carica');
      box.classList.add('eolie3d--pronta');
      if (caricamento) caricamento.hidden = true;
      if (comandi) comandi.hidden = false;
      if (scelta) api.vola(scelta, cornice());
      mostraAiuto('inizio');
      if (/[?&]esporta3d\b/.test(window.location.search)) window.eolie3d = api;
    }).catch(function (errore) {
      if (window.console) console.warn('Modello 3D non disponibile, mostro l’immagine.', errore);
      modoStatico();
    });
  }

  function supportaWebGL2() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
    } catch (e) { return false; }
  }

  var conn = navigator.connection || {};
  var leggera = tocco || window.innerWidth < 820 || (navigator.deviceMemory && navigator.deviceMemory < 4);

  // ?statico3d nell'indirizzo: per provare l'immagine di riserva
  var provaStatico = /[?&]statico3d\b/.test(window.location.search);
  if (provaStatico || !supportaWebGL2() || conn.saveData || !('IntersectionObserver' in window) || !window.fetch || !window.URL) {
    modoStatico();
  } else {
    var osserva = new IntersectionObserver(function (voci) {
      if (!voci[0].isIntersecting) return;
      osserva.disconnect();
      avvia3D();
    }, { rootMargin: '500px 0px' });
    osserva.observe(box);
  }
})();
