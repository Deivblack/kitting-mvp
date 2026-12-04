/* Camera overlay (Code 128) plus a box you can type into. Enter submits, same as a wedge scanner. */
var Scanner = (function () {
  var onCode = null;
  var reader = null;
  var last = '';
  var lastAt = 0;
  var session = 0;
  var delivering = false;

  function classify(raw) {
    var text = Engine.normPn(raw);
    if (!text) return { type: 'empty', value: '' };
    if (/^LOT[-A-Z0-9]*$/.test(text) && text.length > 3) return { type: 'lot', value: text };
    var qtyLabel = text.match(/^QTY[:\-]?(\d+)$/);
    if (qtyLabel) return { type: 'qty', value: Number(qtyLabel[1]) };
    if (/^\d+$/.test(text)) return { type: 'qty', value: Number(text) };
    return { type: 'pn', value: text };
  }

  function overlayEl() {
    return document.getElementById('scan-overlay');
  }

  function overlayOpen() {
    var el = overlayEl();
    return !!(el && !el.hidden);
  }

  function paintOverlay() {
    var el = ensureOverlay();
    el.querySelector('[data-scan="label"]').textContent = I18n.t('scan.typeLabel');
    el.querySelector('[data-scan="hint"]').textContent = I18n.t('scan.typeHint');
    el.querySelector('[data-scan="use"]').textContent = I18n.t('scan.useCode');
    el.querySelector('[data-scan="close"]').textContent = I18n.t('scan.close');
    var input = el.querySelector('#scan-type');
    if (input) input.placeholder = I18n.t('scan.typeLabel');
  }

  function ensureOverlay() {
    var el = overlayEl();
    if (el) return el;
    el = document.createElement('div');
    el.id = 'scan-overlay';
    el.className = 'scan-overlay';
    el.hidden = true;
    el.innerHTML =
      '<button type="button" class="warn scan-close" data-scan="close"></button>' +
      '<form class="scan-type" action="#">' +
      '<label for="scan-type" data-scan="label"></label>' +
      '<p class="tiny" data-scan="hint"></p>' +
      '<input id="scan-type" type="text" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false">' +
      '<button type="submit" class="primary" data-scan="use"></button>' +
      '</form>' +
      '<div id="scan-cam"></div>' +
      '<p class="tiny scan-cammsg" data-scan="msg"></p>';
    document.body.appendChild(el);
    el.querySelector('form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      var input = document.getElementById('scan-type');
      var value = input ? input.value : '';
      if (input) input.value = '';
      emit(value);
    });
    el.querySelector('[data-scan="close"]').addEventListener('click', function () {
      closeOverlay();
    });
    return el;
  }

  function submitInput(input) {
    var value = input.value;
    input.value = '';
    emit(value);
  }

  function emit(raw) {
    var text = String(raw || '').trim();
    if (!text || delivering) return;
    var now = Date.now();
    if (text === last && now - lastAt < 1200) return;
    last = text;
    lastAt = now;
    var go = function () {
      delivering = false;
      if (onCode) onCode(text);
    };
    if (!overlayOpen()) { go(); return; }
    delivering = true;
    /* Stop the camera after this callback returns. Stopping inside it can hang the reader. */
    setTimeout(function () { closeOverlay().then(go, go); }, 0);
  }

  function attach(handler) {
    onCode = handler;
    var input = document.getElementById('wedge');
    if (!input) return;
    if (input.getAttribute('data-scan-bound') !== '1') {
      input.setAttribute('data-scan-bound', '1');
      input.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter') return;
        ev.preventDefault();
        submitInput(input);
      });
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'primary scan-use';
      btn.textContent = I18n.t('scan.useCode');
      btn.addEventListener('click', function () { submitInput(input); });
      input.insertAdjacentElement('afterend', btn);
    }
    if (!overlayOpen()) input.focus();
  }

  async function stopReader() {
    var current = reader;
    reader = null;
    if (!current) return;
    try { await current.stop(); } catch (e) {}
    try { current.clear(); } catch (e) {}
  }

  function closeOverlay() {
    session += 1;
    var el = overlayEl();
    if (el) el.hidden = true;
    var msg = el ? el.querySelector('[data-scan="msg"]') : null;
    if (msg) msg.textContent = '';
    return stopReader();
  }

  async function startCamera() {
    var el = ensureOverlay();
    paintOverlay();
    var mine = session + 1;
    session = mine;
    el.hidden = false;
    var input = document.getElementById('scan-type');
    if (input) { input.value = ''; try { input.focus({ preventScroll: true }); } catch (err) { input.focus(); } }
    var msg = el.querySelector('[data-scan="msg"]');
    if (msg) msg.textContent = '';
    await stopReader();
    if (mine !== session || !overlayOpen()) return;
    if (!window.Html5Qrcode) {
      if (msg) msg.textContent = I18n.t('scan.noLib');
      return;
    }
    try {
      reader = new Html5Qrcode('scan-cam');
      var formats = window.Html5QrcodeSupportedFormats ? [Html5QrcodeSupportedFormats.CODE_128] : undefined;
      var config = {
        fps: 8,
        qrbox: function (w, h) {
          return {
            width: Math.max(160, Math.floor(w * 0.86)),
            height: Math.max(70, Math.min(120, Math.floor(h * 0.4)))
          };
        }
      };
      if (formats) config.formatsToSupport = formats;
      await reader.start({ facingMode: 'environment' }, config, function (text) {
        if (mine !== session) return;
        emit(text);
      }, function () {});
      if (mine !== session) await stopReader();
    } catch (e) {
      if (mine !== session) return;
      if (msg) msg.textContent = I18n.t('scan.camDenied');
      reader = null;
      if (input) { try { input.focus({ preventScroll: true }); } catch (err) { input.focus(); } }
    }
  }

  return { attach: attach, startCamera: startCamera, stop: closeOverlay, classify: classify };
})();
