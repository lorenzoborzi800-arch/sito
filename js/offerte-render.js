/* ==========================================================================
   360 gradi – costruisce le schede delle offerte a partire da js/offerte.js
   Le offerte si aggiungono e si tolgono dal pannello /admin.
   ========================================================================== */
(function () {
  'use strict';
  if (typeof OFFERTE === 'undefined' || typeof CATEGORIE === 'undefined') return;

  var ICONE = {
    luogo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    durata: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    periodo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // Evidenzia in giallo i testi ancora da compilare
  function testo(s) {
    return esc(s).replace(/\[DA COMPILARE[^\]]*\]/g, function (m) { return '<mark class="dc">' + m + '</mark>'; });
  }

  function scheda(o) {
    var cat = (o.categorie || [])[0];
    var etichetta = cat && CATEGORIE[cat] ? CATEGORIE[cat] : '';
    // parteFoto (facoltativo): quale parte della foto mostrare se viene tagliata
    var parti = { alto: 'top', centro: 'center', basso: 'bottom' };
    var posizione = parti[o.parteFoto] ? ' style="object-position:50% ' + parti[o.parteFoto] + '"' : '';
    var galleria = o.galleria || [];
    var prima = galleria[0];
    var media = prima
      ? '<img src="' + esc(prima.foto) + '" alt="' + esc(prima.alt) + '" width="640" height="480" loading="lazy" decoding="async"' + posizione + '>'
      : '<div class="ph-img"><mark class="dc">[DA COMPILARE: foto dell\'offerta]</mark></div>';
    if (galleria.length > 1) {
      media += '<button type="button" class="offerta__galleria" data-galleria="' + OFFERTE.indexOf(o) + '">Guarda ' +
        galleria.length + ' foto<span class="visually-hidden"> di ' + esc(o.titolo) + '</span></button>';
    }
    var link = 'preventivo.html?offerta=' + encodeURIComponent(o.titolo) + '#modulo';

    return '' +
      '<article class="offerta">' +
        '<div class="offerta__media">' + media +
          (etichetta ? '<span class="offerta__categoria">' + esc(etichetta) + '</span>' : '') +
          (o.esempio ? '<mark class="dc offerta__esempio">Offerta di esempio</mark>' : '') +
        '</div>' +
        '<div class="offerta__corpo">' +
          '<h3 class="offerta__titolo">' + testo(o.titolo) + '</h3>' +
          '<ul class="offerta__dettagli">' +
            '<li>' + ICONE.luogo + '<span><span class="visually-hidden">Destinazione: </span>' + testo(o.destinazione) + '</span></li>' +
            (o.durata ? '<li>' + ICONE.durata + '<span><span class="visually-hidden">Durata: </span>' + testo(o.durata) + '</span></li>' : '') +
            (o.periodo ? '<li>' + ICONE.periodo + '<span><span class="visually-hidden">Periodo: </span>' + testo(o.periodo) + '</span></li>' : '') +
          '</ul>' +
          (o.descrizione ? '<p class="offerta__desc">' + testo(o.descrizione) + '</p>' : '') +
          '<div class="offerta__piede">' +
            '<p class="prezzo"><small>a partire da</small><strong>' + testo(o.prezzo) + '</strong></p>' +
            '<a class="btn btn--primario btn--piccolo" href="' + link + '">Chiedi informazioni<span class="visually-hidden"> su ' + esc(o.titolo) + '</span></a>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  /* ---------- Galleria: si apre in una finestra sopra la pagina ---------- */
  var finestra;
  function apriGalleria(o) {
    if (!finestra) {
      finestra = document.createElement('dialog');
      finestra.className = 'galleria-offerta';
      finestra.setAttribute('aria-labelledby', 'galleria-offerta-titolo');
      document.body.appendChild(finestra);
      // chiusura con il pulsante o toccando lo sfondo (Esc è già gestito dal browser)
      finestra.addEventListener('click', function (e) {
        if (e.target === finestra || e.target.closest('[data-chiudi]')) finestra.close();
      });
    }
    finestra.innerHTML =
      '<div class="galleria-offerta__testa"><h2 id="galleria-offerta-titolo">' + testo(o.titolo) + '</h2>' +
      '<button type="button" class="btn btn--bordo btn--piccolo" data-chiudi>Chiudi</button></div>' +
      '<div class="galleria-offerta__foto">' + o.galleria.map(function (g) {
        return '<img src="' + esc(g.foto) + '" alt="' + esc(g.alt) + '" loading="lazy" decoding="async">';
      }).join('') + '</div>';
    finestra.showModal();
    finestra.scrollTop = 0;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-galleria]');
    if (b) apriGalleria(OFFERTE[+b.dataset.galleria]);
  });

  function vuoto(messaggio) {
    return '<div class="vuoto"><p>' + messaggio + '</p>' +
      '<a class="btn btn--primario" href="preventivo.html">Richiedi un preventivo su misura</a></div>';
  }

  /* Riga dell'elenco "Prossime partenze" (home): quando, cosa, prezzo */
  function partenza(o) {
    var link = 'preventivo.html?offerta=' + encodeURIComponent(o.titolo) + '#modulo';
    return '' +
      '<li class="partenza">' +
        '<p class="partenza__quando"><span class="visually-hidden">Periodo: </span>' + testo(o.periodo) + '</p>' +
        '<div class="partenza__cosa">' +
          '<h3 class="partenza__titolo"><a class="partenza__link" href="' + link + '">' + testo(o.titolo) + '</a>' +
            (o.esempio ? '<mark class="dc partenza__esempio">Offerta di esempio</mark>' : '') + '</h3>' +
          '<p class="partenza__dove"><span>' + testo(o.destinazione) + '</span><span>' + testo(o.durata) + '</span></p>' +
        '</div>' +
        '<p class="partenza__prezzo"><small>da</small>' + testo(o.prezzo) + '</p>' +
        '<span class="partenza__azione" aria-hidden="true">Chiedi informazioni</span>' +
      '</li>';
  }

  /* ---------- Home: prossime partenze (massimo 6, solo quelle in evidenza) ---------- */
  document.querySelectorAll('[data-offerte="partenze"]').forEach(function (box) {
    var lista = OFFERTE.filter(function (o) { return o.inEvidenza; }).slice(0, 6);
    box.innerHTML = lista.length ? lista.map(partenza).join('')
      : '<li class="vuoto">Stiamo preparando le nuove partenze. <a href="preventivo.html">Chiedici un preventivo su misura</a>.</li>';
  });

  /* ---------- Home (versione precedente): offerte in evidenza come schede ---------- */
  document.querySelectorAll('[data-offerte="evidenza"]').forEach(function (box) {
    var lista = OFFERTE.filter(function (o) { return o.inEvidenza; }).slice(0, 6);
    box.innerHTML = lista.length ? lista.map(scheda).join('') : vuoto('Stiamo preparando le nuove offerte.');
  });

  /* ---------- Pagine dei viaggi: offerte di una categoria ---------- */
  document.querySelectorAll('[data-offerte="categoria"]').forEach(function (box) {
    var c = box.dataset.categoria;
    var lista = OFFERTE.filter(function (o) { return (o.categorie || []).indexOf(c) !== -1; });
    box.innerHTML = lista.length
      ? lista.map(scheda).join('')
      : vuoto('Al momento non ci sono offerte pubblicate per questo tipo di viaggio. Raccontaci cosa cerchi: prepariamo una proposta su misura.');
  });

  /* ---------- Pagina Offerte: tutte, con filtri ---------- */
  var tutte = document.querySelector('[data-offerte="tutte"]');
  var filtri = document.getElementById('filtri');
  var conteggio = document.getElementById('conteggio-offerte');
  if (tutte && filtri) {
    var usate = {};
    OFFERTE.forEach(function (o) { (o.categorie || []).forEach(function (c) { usate[c] = true; }); });
    var chiavi = Object.keys(CATEGORIE).filter(function (c) { return usate[c]; });

    filtri.innerHTML = '<button type="button" class="filtro" data-filtro="">Tutte</button>' +
      chiavi.map(function (c) {
        return '<button type="button" class="filtro" data-filtro="' + c + '">' + esc(CATEGORIE[c]) + '</button>';
      }).join('');

    var parametri = new URLSearchParams(window.location.search);
    var iniziale = parametri.get('categoria') || '';
    if (iniziale && !CATEGORIE[iniziale]) iniziale = '';

    var mostra = function (cat) {
      var lista = cat ? OFFERTE.filter(function (o) { return (o.categorie || []).indexOf(cat) !== -1; }) : OFFERTE;
      tutte.innerHTML = lista.length
        ? lista.map(scheda).join('')
        : vuoto('Nessuna offerta in questa categoria al momento.');
      filtri.querySelectorAll('.filtro').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.filtro === cat));
      });
      if (conteggio) {
        conteggio.textContent = lista.length === 1 ? '1 offerta' : lista.length + ' offerte';
      }
      var url = new URL(window.location.href);
      if (cat) url.searchParams.set('categoria', cat); else url.searchParams.delete('categoria');
      window.history.replaceState(null, '', url);
    };

    filtri.addEventListener('click', function (e) {
      var b = e.target.closest('.filtro');
      if (b) mostra(b.dataset.filtro);
    });
    mostra(iniziale);
  }
})();
