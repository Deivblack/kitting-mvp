/* Camera (Code 128) and a keyboard-wedge box. A wedge scanner types the code and sends Enter. */
var Scanner = (function () {
  var onCode = null;
  var reader = null;
  var last = '';
  var lastAt = 0;

  function classify(raw) {
    var text = Engine.normPn(raw);
    if (!text) return { type: 'empty', value: '' };
    if (/^LOT[-A-Z0-9]*$/.test(text) && text.length > 3) return { type: 'lot', value: text };
    var qtyLabel = text.match(/^QTY[:\-]?(\d+)$/);
    if (qtyLabel) return { type: 'qty', value: Number(qtyLabel[1]) };
    if (/^\d+$/.test(text)) return { type: 'qty', value: Number(text) };
    return { type: 'pn', value: text };
  }

  function emit(raw) {
    var text = String(raw || '').trim();
    if (!text) return;
    var now = Date.now();
    if (text === last && now - lastAt < 1200) return;
    last = text;
    lastAt = now;
    if (onCode) onCode(text);
  }

  function attach(handler) {
    onCode = handler;
    var input = document.getElementById('wedge');
    if (!input) return;
    input.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      var value = input.value;
      input.value = '';
      emit(value);
    });
    input.focus();
  }

  async function startCamera() {
    var box = document.getElementById('cam');
    var msg = document.getElementById('cammsg');
    if (!box) return;
    if (!window.Html5Qrcode) {
      if (msg) msg.textContent = I18n.t('scan.noLib');
      return;
    }
    await stop();
    try {
      reader = new Html5Qrcode('cam');
      var formats = window.Html5QrcodeSupportedFormats ? [Html5QrcodeSupportedFormats.CODE_128] : undefined;
      var config = { fps: 8, qrbox: { width: 260, height: 110 } };
      if (formats) config.formatsToSupport = formats;
      await reader.start({ facingMode: 'environment' }, config, function (text) { emit(text); }, function () {});
    } catch (e) {
      if (msg) msg.textContent = I18n.t('scan.camDenied');
      reader = null;
    }
  }

  async function stop() {
    if (!reader) return;
    try { await reader.stop(); } catch (e) {}
    try { reader.clear(); } catch (e) {}
    reader = null;
  }

  return { attach: attach, startCamera: startCamera, stop: stop, classify: classify };
})();
