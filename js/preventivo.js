/* ==========================================================================
   360 gradi – modulo "Richiedi un preventivo"
   - Inserisce da solo il nome dell'offerta, il tipo di viaggio o l'isola
     quando si arriva da una scheda o da una pagina dei viaggi.
   - Invio con Netlify Forms (funziona una volta pubblicato su Netlify).
   - In alternativa apre WhatsApp con il messaggio già compilato.
   Il numero WhatsApp si legge dall'attributo data-whatsapp del modulo.
   ========================================================================== */
(function () {
  'use strict';

  var modulo = document.getElementById('modulo-preventivo');
  if (!modulo) return;

  var conferma = document.getElementById('conferma-invio');
  var esito = document.getElementById('esito-invio');
  var bottoneInvio = modulo.querySelector('[type="submit"]');
  var bottoneWa = document.getElementById('invia-whatsapp');
  var campi = modulo.elements;

  modulo.setAttribute('novalidate', '');

  /* ---------- Dati arrivati dal link (offerta o tipo di viaggio) ---------- */
  var parametri = new URLSearchParams(window.location.search);
  var offerta = parametri.get('offerta');
  if (offerta) campi.offerta.value = offerta;
  // dalla scheda di un'isola nel modello 3D delle Eolie (es. ?destinazione=Lipari)
  var destinazione = parametri.get('destinazione');
  if (destinazione && campi.destinazione && !campi.destinazione.value) campi.destinazione.value = destinazione.slice(0, 80);
  var tipo = parametri.get('tipo');
  if (tipo) {
    Array.prototype.forEach.call(campi.tipo.options, function (o) {
      if (o.value.toLowerCase() === tipo.toLowerCase()) campi.tipo.value = o.value;
    });
  }

  /* ---------- Controllo dei campi ---------- */
  function valore(nome) { return (campi[nome].value || '').trim(); }

  function segnala(nome, messaggio) {
    var el = campi[nome];
    var box = document.getElementById('errore-' + nome);
    el.setAttribute('aria-invalid', messaggio ? 'true' : 'false');
    if (box) box.textContent = messaggio || '';
  }

  function valida(perWhatsApp) {
    var ok = true;
    var primo = null;
    function controlla(nome, condizione, messaggio) {
      if (condizione) { segnala(nome, ''); return; }
      segnala(nome, messaggio);
      ok = false;
      if (!primo) primo = campi[nome];
    }

    controlla('nome', valore('nome').length >= 2, 'Scrivi nome e cognome.');
    controlla('telefono', /^\+?[\d\s./-]{6,}$/.test(valore('telefono')),
      'Scrivi un numero di telefono valido, ad esempio 333 123 4567.');
    var email = valore('email');
    if (perWhatsApp) {
      controlla('email', !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
        'Controlla l\'indirizzo email, ad esempio nome@esempio.it.');
    } else {
      controlla('email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
        'Scrivi un indirizzo email valido, ad esempio nome@esempio.it.');
    }
    var p = valore('partenza'), r = valore('ritorno');
    controlla('ritorno', !(p && r && r < p), 'La data di ritorno deve essere dopo la data di partenza.');
    controlla('privacy', campi.privacy.checked, 'Per inviare la richiesta devi accettare l\'informativa sulla privacy.');

    if (primo) primo.focus();
    return ok;
  }

  function mostraEsito(testo, tipoEsito) {
    esito.textContent = testo;
    esito.className = 'modulo__esito modulo__esito--' + tipoEsito;
    esito.hidden = false;
  }

  /* ---------- Invio con Netlify Forms ---------- */
  modulo.addEventListener('submit', function (e) {
    e.preventDefault();
    esito.hidden = true;
    if (!valida(false)) return;

    var testoOriginale = bottoneInvio.textContent;
    bottoneInvio.disabled = true;
    bottoneInvio.textContent = 'Invio in corso…';

    fetch('/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(new FormData(modulo)).toString()
    })
      .then(function (risposta) {
        if (!risposta.ok) throw new Error('HTTP ' + risposta.status);
        mostraConferma();
      })
      .catch(function () {
        mostraEsito('La richiesta non è stata inviata. Controlla la connessione e riprova, oppure usa "Invia su WhatsApp".', 'errore');
      })
      .then(function () {
        bottoneInvio.disabled = false;
        bottoneInvio.textContent = testoOriginale;
      });
  });

  function mostraConferma() {
    var nome = valore('nome').split(/\s+/)[0] || '';
    var segnaNome = conferma.querySelector('[data-nome]');
    if (segnaNome) segnaNome.textContent = nome ? ', ' + nome : '';
    modulo.hidden = true;
    conferma.hidden = false;
    conferma.scrollIntoView({ block: 'start' });
    conferma.focus({ preventScroll: true });
  }

  /* ---------- Invio su WhatsApp ---------- */
  function dataLeggibile(iso) {
    if (!iso) return '';
    var parti = iso.split('-');
    return parti.length === 3 ? parti[2] + '/' + parti[1] + '/' + parti[0] : iso;
  }

  bottoneWa.addEventListener('click', function () {
    esito.hidden = true;
    if (!valida(true)) return;

    var numero = (modulo.dataset.whatsapp || '').replace(/\D/g, '');
    if (numero.length < 8) {
      mostraEsito('Il numero WhatsApp dell\'agenzia non è ancora stato inserito nel sito [DA COMPILARE].', 'errore');
      return;
    }

    var righe = ['Ciao 360 gradi, vorrei un preventivo.', ''];
    function riga(etichetta, testo) { if (testo) righe.push(etichetta + ': ' + testo); }
    riga('Offerta', valore('offerta'));
    riga('Tipo di viaggio', valore('tipo'));
    riga('Nome', valore('nome'));
    riga('Telefono', valore('telefono'));
    riga('Email', valore('email'));
    riga('Destinazione', valore('destinazione'));
    riga('Partenza', dataLeggibile(valore('partenza')));
    riga('Ritorno', dataLeggibile(valore('ritorno')));
    if (campi.date_flessibili.checked) righe.push('Date flessibili: sì');
    riga('Adulti', valore('adulti'));
    riga('Bambini', valore('bambini'));
    riga('Budget indicativo', valore('budget'));
    riga('Note', valore('note'));

    var url = 'https://wa.me/' + numero + '?text=' + encodeURIComponent(righe.join('\n'));
    window.open(url, '_blank', 'noopener');
    mostraEsito('Abbiamo aperto WhatsApp con il messaggio già scritto: premi Invia per mandarcelo.', 'ok');
  });
})();
