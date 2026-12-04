/* Small language helper. Two JSON files, no library. */
var I18n = (function () {
  var dict = {};
  var lang = 'en';

  function lookup(obj, key) {
    var parts = String(key).split('.');
    var cur = obj;
    for (var i = 0; i < parts.length; i++) {
      if (!cur || typeof cur !== 'object') return null;
      cur = cur[parts[i]];
    }
    return typeof cur === 'string' ? cur : null;
  }

  function storedLang() {
    try { return localStorage.getItem('kitting_lang') || ''; } catch (e) { return ''; }
  }

  async function load(next) {
    lang = next === 'es' ? 'es' : 'en';
    try { localStorage.setItem('kitting_lang', lang); } catch (e) {}
    document.documentElement.lang = lang;
    try {
      var res = await fetch('locales/' + lang + '.json');
      if (!res.ok) throw new Error('lang');
      dict = await res.json();
    } catch (e) {
      dict = {};
    }
  }

  function t(key, vars) {
    var s = lookup(dict, key);
    if (s == null) return key;
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        s = s.split('{' + k + '}').join(String(vars[k]));
      });
    }
    return s;
  }

  return {
    load: load,
    t: t,
    lang: function () { return lang; },
    storedLang: storedLang
  };
})();
