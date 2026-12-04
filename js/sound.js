/* Short tones and vibration. No audio files, so it still works on a weak connection. */
var Sound = (function () {
  var ctx;
  function ac() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, delay, gain) {
    try {
      var c = ac();
      if (!c) return;
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      o.connect(g);
      g.connect(c.destination);
      var t = c.currentTime + (delay || 0);
      g.gain.setValueAtTime(gain || 0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch (e) {}
  }
  function vibrate(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
  }
  return {
    unlock: function () { ac(); },
    ok: function () { tone(880, 0.12, 'sine', 0, 0.2); vibrate(40); },
    warn: function () { tone(520, 0.16, 'triangle', 0, 0.18); tone(420, 0.16, 'triangle', 0.18, 0.18); vibrate([30, 40, 30]); },
    bad: function () { tone(170, 0.28, 'square', 0, 0.22); tone(110, 0.34, 'square', 0.2, 0.22); vibrate([180, 80, 180, 80, 240]); }
  };
})();
