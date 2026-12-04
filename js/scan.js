/* One scanner for every screen: camera, a type box, and Close. A wedge scanner types into the box and presses Enter. */
var Scanner = (function () {
  var onCode = null;
  var reader = null;
  var last = '';
  var lastAt = 0;
  var session = 0;
  var delivering = false;
  var applyToken = 0;
  var closedAt = 0;

  function classify(raw) {
    var text = Engine.normPn(raw);
    if (!text) return { type: 'empty', value: '' };
    if (/^LOT[-A-Z0-9]*$/.test(text) && text.length > 3) return { type: 'lot', value: text };
    var qtyLabel = text.match(/^QTY[:\-]?(\d+)$/);
    if (qtyLabel) return { type: 'qty', value: Number(qtyLabel[1]) };
    if (/^\d+$/.test(text)) return { type: 'qty', value: Number(text) };
    return { type: 'pn', value: text };
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function launchHtml() {
    return '<div class="scanbar"><button type="button" class="primary" data-act="camera">' +
      esc(I18n.t('scan.open')) + '</button></div>';
  }

  function overlayEl() {
    return document.getElementById('scan-overlay');
  }

  function overlayOpen() {
    var el = overlayEl();
    return !!(el && !el.hidden);
  }

  function installAction() {
    if (!window.Actions) return;
    Actions.camera = function () {
      if (window.Sound) Sound.unlock();
      startCamera();
    };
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

  function userClose(ev) {
    if (ev) {
      ev.preventDefault();
      ev.stopPropagation();
    }
    closedAt = Date.now();
    closeOverlay(false);
    function swallow(e) {
      e.preventDefault();
      e.stopPropagation();
      document.removeEventListener('click', swallow, true);
    }
    document.addEventListener('click', swallow, true);
    setTimeout(function () { document.removeEventListener('click', swallow, true); }, 400);
  }

  function ensureOverlay() {
    var el = overlayEl();
    if (el) return el;
    el = document.createElement('div');
    el.id = 'scan-overlay';
    el.className = 'scan-overlay';
    el.hidden = true;
    el.innerHTML =
      '<div class="scan-popup">' +
      '<button type="button" class="warn scan-close" data-scan="close"></button>' +
      '<div id="scan-cam"></div>' +
      '<form class="scan-type" action="#">' +
      '<label for="scan-type" data-scan="label"></label>' +
      '<p class="tiny" data-scan="hint"></p>' +
      '<input id="scan-type" type="text" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false">' +
      '<button type="submit" class="primary" data-scan="use"></button>' +
      '</form>' +
      '<p class="tiny scan-cammsg" data-scan="msg"></p></div>';
    document.body.appendChild(el);
    el.querySelector('form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      var input = document.getElementById('scan-type');
      var value = input ? input.value : '';
      if (input) input.value = '';
      emit(value);
    });
    var closeBtn = el.querySelector('[data-scan="close"]');
    closeBtn.addEventListener('click', userClose);
    closeBtn.addEventListener('touchend', userClose);
    function outsideTap(ev) {
      if (ev.target !== el) return;
      userClose(ev);
    }
    el.addEventListener('click', outsideTap);
    el.addEventListener('touchend', outsideTap);
    return el;
  }

  function silenceCamera() {
    var cam = document.getElementById('scan-cam');
    if (!cam) return;
    var videos = cam.querySelectorAll('video');
    for (var i = 0; i < videos.length; i++) {
      var video = videos[i];
      try { video.pause(); } catch (e) {}
      try {
        var stream = video.srcObject;
        if (stream && stream.getTracks) {
          stream.getTracks().forEach(function (track) { try { track.stop(); } catch (err) {} });
        }
        video.srcObject = null;
      } catch (e) {}
      try { video.remove(); } catch (e) {}
    }
  }

  /* Hide the popup immediately. Do not wait for the camera library; its stop() can hang and leave the box up. */
  function concealOverlay() {
    session += 1;
    var el = overlayEl();
    if (el) {
      el.hidden = true;
      el.style.display = 'none';
    }
    document.body.classList.remove('scan-open');
    silenceCamera();
    var current = reader;
    reader = null;
    if (!current) return;
    try { current.stop(); } catch (e) {}
    try { current.clear(); } catch (e) {}
  }

  function revealOverlay(el) {
    el.hidden = false;
    el.style.display = '';
    document.body.classList.add('scan-open');
  }

  function emit(raw) {
    var text = String(raw || '').trim();
    if (!text || delivering) return;
    var now = Date.now();
    if (text === last && now - lastAt < 1200) return;
    last = text;
    lastAt = now;
    delivering = true;
    var wasOpen = overlayOpen();
    try {
      if (wasOpen) {
        applyToken += 1;
        closedAt = Date.now();
        concealOverlay();
      }
      if (onCode) onCode(text);
      if (wasOpen) concealOverlay();
    } finally {
      delivering = false;
    }
  }

  function attach(handler) {
    onCode = handler;
    installAction();
    var input = document.getElementById('wedge');
    if (!input) return;
    if (input.getAttribute('data-scan-bound') !== '1') {
      input.setAttribute('data-scan-bound', '1');
      input.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter') return;
        ev.preventDefault();
        var value = input.value;
        input.value = '';
        emit(value);
      });
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'primary scan-use';
      btn.textContent = I18n.t('scan.useCode');
      btn.addEventListener('click', function () {
        var value = input.value;
        input.value = '';
        emit(value);
      });
      input.insertAdjacentElement('afterend', btn);
    }
    if (!overlayOpen()) input.focus();
  }

  function clampCamera() {
    var cam = document.getElementById('scan-cam');
    if (!cam) return;
    var nodes = cam.querySelectorAll('video, canvas, #qr-shaded-region');
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      node.style.setProperty('position', 'absolute', 'important');
      node.style.setProperty('top', '0', 'important');
      node.style.setProperty('left', '0', 'important');
      node.style.setProperty('width', '100%', 'important');
      node.style.setProperty('height', '100%', 'important');
      node.style.setProperty('max-width', '100%', 'important');
      node.style.setProperty('max-height', '100%', 'important');
      node.style.setProperty('pointer-events', 'none', 'important');
      if (node.tagName === 'VIDEO') {
        node.setAttribute('playsinline', 'true');
        node.setAttribute('webkit-playsinline', 'true');
        node.muted = true;
      }
      if (node.id === 'qr-shaded-region') {
        node.style.setProperty('border', '0', 'important');
        node.style.setProperty('background', 'transparent', 'important');
      }
    }
  }

  async function stopReader() {
    var current = reader;
    reader = null;
    if (!current) return;
    try { await current.stop(); } catch (e) {}
    try { current.clear(); } catch (e) {}
  }

  function closeOverlay(keepApply) {
    if (!keepApply) applyToken += 1;
    concealOverlay();
    var el = overlayEl();
    var msg = el ? el.querySelector('[data-scan="msg"]') : null;
    if (msg) msg.textContent = '';
    var input = el ? el.querySelector('#scan-type') : null;
    if (input) input.value = '';
  }

  async function startCamera() {
    if (Date.now() - closedAt < 600) return;
    installAction();
    var el = ensureOverlay();
    paintOverlay();
    var mine = session + 1;
    session = mine;
    revealOverlay(el);
    var input = document.getElementById('scan-type');
    if (input) input.value = '';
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
          var width = Math.max(120, Math.min(w - 16, Math.floor(w * 0.86)));
          var height = Math.max(60, Math.min(110, h - 16, Math.floor(h * 0.45)));
          return { width: width, height: height };
        }
      };
      if (formats) config.formatsToSupport = formats;
      await reader.start({ facingMode: 'environment' }, config, function (text) {
        if (mine !== session) return;
        emit(text);
      }, function () {});
      clampCamera();
      if (mine !== session) await stopReader();
    } catch (e) {
      if (mine !== session) return;
      if (msg) msg.textContent = I18n.t('scan.camDenied');
      reader = null;
    }
  }

  return {
    attach: attach,
    startCamera: startCamera,
    stop: function () { return closeOverlay(false); },
    classify: classify,
    launchHtml: launchHtml
  };
})();
