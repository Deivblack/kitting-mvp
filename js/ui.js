/* Shell, sign-in, and home. Feature screens register themselves on Pages, Actions, and Forms. */
var Pages = {};
var Actions = {};
var Forms = {};
var App = (function () {
  var notice = '';

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function route() {
    var raw = (location.hash || '#/login').replace(/^#/, '') || '/login';
    var parts = raw.split('/').filter(Boolean);
    return { name: parts[0] || 'login', parts: parts };
  }

  function go(path) { location.hash = path; }

  function setNotice(text) { notice = text || ''; }
  function getNotice() { return notice; }

  function resolve(r) {
    if (r.name === 'login') return Pages.login;
    if (r.name === 'home') return Pages.home;
    if (r.name === 'mos' && r.parts[1] === 'new') return Pages.load;
    if (r.name === 'mos' && r.parts[1]) return Pages.mo;
    if (r.name === 'mos') return Pages.mos;
    if (r.name === 'pick' && r.parts[1]) return Pages.pick;
    if (r.name === 'queue') return Pages.queue;
    if (r.name === 'cp') return Pages.cp;
    if (r.name === 'returns' && r.parts[1] === 'new') return Pages.returnNew;
    if (r.name === 'returns') return Pages.returns;
    if (r.name === 'moves' && r.parts[1] === 'new') return Pages.moveNew;
    if (r.name === 'moves') return Pages.moves;
    if (r.name === 'dashboard') return Pages.dashboard;
    if (r.name === 'admin') return Pages.admin;
    if (r.name === 'audit') return Pages.audit;
    if (r.name === 'search') return Pages.search;
    return null;
  }

  async function boot() {
    var saved = I18n.storedLang();
    var user = Api.peekUser();
    await I18n.load((user && user.language) || saved || 'en');
    await Api.init();
    window.addEventListener('hashchange', function () { render(); });
    document.body.addEventListener('click', onClick);
    document.body.addEventListener('submit', onSubmit);
    document.body.addEventListener('change', onChange);
    document.addEventListener('pointerdown', function () {
      if (window.Sound) Sound.unlock();
      Api.touch();
    }, true);
    document.addEventListener('keydown', function () { Api.touch(); });
    setInterval(function () {
      var onLogin = (location.hash || '#/login').indexOf('#/login') === 0;
      if (!Api.peekUser() && !onLogin) {
        notice = I18n.t('login.timeout');
        location.hash = '#/login';
      }
    }, 15000);
    if (!location.hash) location.hash = '#/login';
    render();
  }

  async function render() {
    var user = Api.peekUser();
    var r = route();
    if (!user && r.name !== 'login') { location.hash = '#/login'; return; }
    if (user && r.name === 'login') { location.hash = '#/home'; return; }
    paintChrome(user);
    var root = document.getElementById('app');
    var page = resolve(r);
    if (!page) {
      root.innerHTML = '<div class="card"><p>' + esc(I18n.t('error.NOT_READY')) + '</p></div>';
      return;
    }
    try {
      root.innerHTML = await page(r, user);
    } catch (e) {
      root.innerHTML = '<div class="card badbox"><p>' + esc(e.message || 'Error') + '</p></div>';
    }
    if (Pages.afterRender) Pages.afterRender(r);
  }

  function paintChrome(user) {
    var top = document.getElementById('top');
    var lang = I18n.lang();
    var homeBtn = user ? '<button type="button" data-act="go" data-go="#/home">' + esc(I18n.t('nav.home')) + '</button>' : '';
    var outBtn = user ? '<button type="button" data-act="logout">' + esc(I18n.t('home.out')) + '</button>' : '';
    top.innerHTML = '<div class="row">' + homeBtn + '<strong>' + esc(I18n.t('app.name')) + '</strong><span class="grow"></span>' +
      '<button type="button" data-act="lang" data-lang="en" aria-pressed="' + (lang === 'en') + '">EN</button>' +
      '<button type="button" data-act="lang" data-lang="es" aria-pressed="' + (lang === 'es') + '">ES</button>' +
      (user ? '<span class="rolechip">' + esc(I18n.t('role.' + user.role)) + '</span>' : '<span class="rolechip">' + esc(I18n.t('app.demo')) + '</span>') +
      outBtn + '</div>';
    paintBanner();
    paintWatermark(user);
  }

  function paintBanner() {
    var banner = document.getElementById('banner');
    var st = Api.status();
    var key = st.offlineReason === 'unreachable' ? 'banner.unreachable' : st.offlineReason === 'bad-url' ? 'banner.badUrl' : st.offlineReason === 'no-url' ? 'banner.noUrl' : '';
    if (key) {
      banner.hidden = false;
      banner.textContent = I18n.t(key);
    } else banner.hidden = true;
  }

  function paintWatermark(user) {
    var wm = document.getElementById('wm');
    if (!wm) return;
    if (!user) { wm.innerHTML = ''; wm.hidden = true; return; }
    wm.hidden = false;
    var bits = [];
    for (var i = 0; i < 28; i++) bits.push('<span>' + esc(user.name) + '</span>');
    wm.innerHTML = bits.join('');
  }

  function errText(res) {
    if (!res) return I18n.t('error.ERROR');
    var key = 'error.' + (res.error || 'ERROR');
    var text = I18n.t(key);
    if (text === key) text = res.message || key;
    return text;
  }

  function forbidden() {
    return '<div class="card badbox"><p>' + esc(I18n.t('error.FORBIDDEN')) + '</p></div>';
  }

  function statusChip(status) {
    var bad = status === 'on_hold_cp1' || status === 'on_hold_cp2';
    var good = status === 'delivered' || status === 'checked' || status === 'mp_verified';
    var cls = bad ? 'red' : good ? 'green' : 'blue';
    return '<span class="badge ' + cls + '">' + esc(I18n.t('status.' + status)) + '</span>';
  }

  function flagBadges(flags) {
    return (flags || []).map(function (flag) {
      var cls = flag === 'shortage' ? 'red' : flag === 'hv' ? 'blue' : 'amber';
      return '<span class="badge ' + cls + '">' + esc(I18n.t('flag.' + flag)) + '</span>';
    }).join('');
  }

  Pages.login = function () {
    var url = '';
    try { url = Api.sheetUrl() || ''; } catch (e) { url = ''; }
    return '<h1>' + esc(I18n.t('login.title')) + '</h1>' +
      '<p>' + esc(I18n.t('login.lead')) + '</p>' +
      (notice ? '<div class="card badbox"><p>' + esc(notice) + '</p></div>' : '') +
      '<form class="card stack" data-form="login">' +
      '<div><label for="email">' + esc(I18n.t('login.email')) + '</label><input id="email" name="email" type="text" autocomplete="username" required></div>' +
      '<div><label for="password">' + esc(I18n.t('login.password')) + '</label><input id="password" name="password" type="password" autocomplete="current-password" required></div>' +
      '<button class="primary" type="submit">' + esc(I18n.t('login.enter')) + '</button></form>' +
      '<form class="card stack" data-form="sheet"><h2>' + esc(I18n.t('login.sheet')) + '</h2><p class="muted">' + esc(I18n.t('login.sheetHelp')) + '</p>' +
      '<input name="url" type="text" value="' + esc(url) + '" placeholder="https://script.google.com/.../exec">' +
      '<button type="submit">' + esc(I18n.t('login.sheetSave')) + '</button></form>';
  };

  Pages.home = function (r, user) {
    var buttons = homeButtons(user.role).map(function (item) {
      return '<a class="biglink" href="' + esc(item[0]) + '">' + esc(I18n.t(item[1])) + '</a>';
    }).join('');
    return '<h1>' + esc(I18n.t('home.hello', { name: user.name })) + '</h1>' +
      '<p>' + esc(I18n.t('home.role', { role: I18n.t('role.' + user.role) })) + '</p>' +
      '<div class="card"><p>' + esc(I18n.t('home.' + user.role)) + '</p></div>' +
      (notice ? '<div class="card warnbox"><p>' + esc(notice) + '</p></div>' : '') +
      '<div class="stack">' + buttons + '</div>' +
      '<button type="button" class="bad" data-act="logout">' + esc(I18n.t('home.out')) + '</button>';
  };

  function homeButtons(role) {
    var map = {
      admin: [['#/dashboard', 'home.dashboard', 'dashboard'], ['#/mos', 'home.orders', 'mos'], ['#/mos/new', 'home.load', 'load'], ['#/returns', 'home.returns', 'returns'], ['#/moves', 'home.moves', 'moves'], ['#/audit', 'home.audit', 'audit'], ['#/admin', 'home.adminBtn', 'admin'], ['test-labels/', 'home.labels', 'labels']],
      supervisor: [['#/dashboard', 'home.dashboard', 'dashboard'], ['#/search', 'home.search', 'search'], ['#/mos', 'home.orders', 'mos'], ['#/mos/new', 'home.load', 'load'], ['#/returns', 'home.returns', 'returns'], ['#/moves', 'home.moves', 'moves'], ['#/audit', 'home.audit', 'audit'], ['test-labels/', 'home.labels', 'labels']],
      operator: [['#/mos', 'home.mykit', 'mos'], ['#/moves/new', 'home.restock', 'moveNew'], ['#/returns/new', 'home.excess', 'returnNew'], ['test-labels/', 'home.labels', 'labels']],
      checker: [['#/queue/1', 'home.cp1', 'queue'], ['#/search', 'home.search', 'search'], ['test-labels/', 'home.labels', 'labels']],
      mpchecker: [['#/queue/2', 'home.cp2', 'queue'], ['test-labels/', 'home.labels', 'labels']],
      sap: [['#/moves', 'home.moves', 'moves'], ['#/mos', 'home.orders', 'mos']]
    };
    return (map[role] || []).filter(function (item) {
      if (item[2] === 'labels') return !!Pages.labelsReady;
      return !!Pages[item[2]];
    });
  }

  Forms.login = async function (form) {
    notice = '';
    var res = await Api.login(form.email.value, form.password.value);
    if (!res.ok) { notice = errText(res.error === 'BAD_LOGIN' ? { error: 'BAD_LOGIN' } : res); render(); return; }
    if (res.user && res.user.language) await I18n.load(res.user.language);
    notice = '';
    go('#/home');
  };

  Forms.sheet = async function (form) {
    var saved = Api.setSheetUrl(form.url.value);
    if (!saved.ok) notice = I18n.t('login.sheetBad');
    var st = await Api.init();
    if (saved.ok) {
      notice = st.connected ? I18n.t('login.sheetOk') : st.offlineReason === 'bad-url' ? I18n.t('login.sheetBad') : st.offlineReason === 'unreachable' ? I18n.t('login.sheetDown') : I18n.t('login.sheetMissing');
    }
    render();
  };

  Actions.lang = async function (btn) {
    await I18n.load(btn.getAttribute('data-lang'));
    if (Api.peekUser()) {
      var saved = await Api.setLanguage(I18n.lang());
      if (saved && saved.saved_local_only) notice = I18n.t('banner.localOnly');
    }
    render();
  };

  Actions.logout = function () {
    Api.logout();
    notice = '';
    go('#/login');
  };

  Actions.go = function (btn) { go(btn.getAttribute('data-go')); };

  async function onSubmit(ev) {
    var form = ev.target;
    if (!form || !form.getAttribute) return;
    var kind = form.getAttribute('data-form');
    if (!kind || !Forms[kind]) return;
    ev.preventDefault();
    await Forms[kind](form);
  }

  async function onClick(ev) {
    var btn = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!btn) return;
    var act = btn.getAttribute('data-act');
    if (!Actions[act]) return;
    ev.preventDefault();
    await Actions[act](btn, ev);
  }

  function onChange(ev) {
    var el = ev.target;
    if (!el || !el.getAttribute) return;
    var act = el.getAttribute('data-change');
    if (act && Actions[act]) Actions[act](el, ev);
  }

  function noteLocal(res) {
    if (res && res.saved_local_only) notice = I18n.t('banner.localOnly');
  }

  Pages.labelsReady = true;

  return {
    boot: boot,
    render: render,
    esc: esc,
    go: go,
    setNotice: setNotice,
    getNotice: getNotice,
    errText: errText,
    forbidden: forbidden,
    statusChip: statusChip,
    flagBadges: flagBadges,
    noteLocal: noteLocal,
    route: route
  };
})();
