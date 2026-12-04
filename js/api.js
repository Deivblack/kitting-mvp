/* The only door to data. Screens call Api.* and nothing else talks to the phone storage or the Sheet. */
var Api = (function () {
  var KEY = 'kitting_mvp_db_v1';
  var SESSION = 'kitting_mvp_session_v1';
  var URLKEY = 'kitting_mvp_sheet_url';
  var IDLE = 15 * 60 * 1000;
  var mode = 'local';
  var offlineReason = 'no-url';

  function sheetUrl() {
    var saved = '';
    try { saved = localStorage.getItem(URLKEY) || ''; } catch (e) { saved = ''; }
    if (saved) return saved;
    var cfg = (typeof KITTING_CONFIG !== 'undefined' && KITTING_CONFIG.appsScriptUrl) ? String(KITTING_CONFIG.appsScriptUrl).trim() : '';
    return cfg;
  }

  function allowedUrl(url) {
    try {
      var u = new URL(url);
      return u.protocol === 'https:' && (u.hostname === 'script.google.com' || u.hostname === 'script.googleusercontent.com');
    } catch (e) {
      return false;
    }
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) {
        var fresh = Engine.clone(SEED);
        localStorage.setItem(KEY, JSON.stringify(fresh));
        return fresh;
      }
      var parsed = JSON.parse(raw);
      if (!parsed.users || !parsed.mos || !parsed.mo_lines) throw new Error('bad store');
      if (!parsed.scan_rules) {
        parsed.scan_rules = Engine.clone((typeof SEED !== 'undefined' && SEED.scan_rules) || []);
        localStorage.setItem(KEY, JSON.stringify(parsed));
      }
      return parsed;
    } catch (e) {
      var again = Engine.clone(SEED);
      localStorage.setItem(KEY, JSON.stringify(again));
      return again;
    }
  }

  function saveState(state) {
    localStorage.setItem(KEY, JSON.stringify(state));
  }

  function readSession() {
    try {
      var raw = localStorage.getItem(SESSION);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writeSession(session) {
    localStorage.setItem(SESSION, JSON.stringify(session));
  }

  function clearSession() {
    localStorage.removeItem(SESSION);
  }

  function expired(session) {
    return !session || Date.now() - Number(session.lastActivity || 0) > IDLE;
  }

  function peekUser() {
    var session = readSession();
    if (expired(session)) {
      if (session) clearSession();
      return null;
    }
    return { email: session.email, name: session.name, role: session.role, language: session.language || 'en' };
  }

  function touch() {
    var session = readSession();
    if (expired(session)) {
      if (session) clearSession();
      return null;
    }
    session.lastActivity = Date.now();
    writeSession(session);
    return session;
  }

  function packError(e) {
    return {
      ok: false,
      error: (e && e.code) || 'ERROR',
      message: (e && e.message) || 'Error',
      moId: e && e.moId,
      pick_list_no: e && e.pick_list_no,
      pns: e && e.pns,
      missing: e && e.missing,
      extra: e && e.extra,
      ok_lines: e && e.ok_lines
    };
  }

  async function post(body) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
    try {
      var res = await fetch(sheetUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(body),
        signal: ctrl ? ctrl.signal : undefined
      });
      var text = await res.text();
      return JSON.parse(text);
    } finally {
      clearTimeout(timer);
    }
  }

  function status() {
    return { mode: mode, offlineReason: offlineReason, connected: mode === 'remote' };
  }

  async function init() {
    var url = sheetUrl();
    if (!url) {
      mode = 'local';
      offlineReason = 'no-url';
      loadState();
      return status();
    }
    if (!allowedUrl(url)) {
      mode = 'local';
      offlineReason = 'bad-url';
      loadState();
      return status();
    }
    try {
      var data = await post({ action: 'ping' });
      if (!data || !data.ok) throw new Error('ping');
      mode = 'remote';
      offlineReason = '';
    } catch (e) {
      mode = 'local';
      offlineReason = 'unreachable';
      loadState();
    }
    return status();
  }

  function setSheetUrl(url) {
    url = String(url || '').trim();
    if (!url) {
      localStorage.removeItem(URLKEY);
      return { ok: true };
    }
    if (!allowedUrl(url)) return { ok: false, error: 'BAD_URL' };
    localStorage.setItem(URLKEY, url);
    return { ok: true };
  }

  async function run(action, payload, localFn) {
    var degraded = false;
    if (mode === 'remote') {
      try {
        var sessionNow = readSession();
        var data = await post(Object.assign({ action: action, token: (sessionNow && sessionNow.token) || '' }, payload || {}));
        if (data && data.error === 'SESSION') clearSession();
        return data;
      } catch (net) {
        mode = 'local';
        offlineReason = 'unreachable';
        degraded = true;
      }
    }
    var session = touch();
    if (!session) return { ok: false, error: 'SESSION' };
    var state = loadState();
    var user = Engine.findUser(state, session.email);
    if (!user || user.active === 'no') {
      clearSession();
      return { ok: false, error: 'SESSION' };
    }
    try {
      var result = localFn(state, user) || {};
      saveState(state);
      var fresh = Engine.findUser(state, session.email);
      if (fresh) {
        session.name = fresh.name;
        session.role = fresh.role;
        session.language = fresh.language || 'en';
        session.lastActivity = Date.now();
        writeSession(session);
      }
      result.ok = true;
      if (degraded) result.saved_local_only = true;
      return result;
    } catch (e) {
      var packed = packError(e);
      if (degraded) packed.saved_local_only = true;
      return packed;
    }
  }

  async function login(email, password) {
    email = Engine.normEmail(email);
    password = String(password || '');
    if (mode === 'remote') {
      try {
        var data = await post({ action: 'login', email: email, password: password });
        if (data && data.ok && data.user) {
          writeSession({
            email: data.user.email,
            name: data.user.name,
            role: data.user.role,
            language: data.user.language || 'en',
            token: data.token || '',
            lastActivity: Date.now()
          });
        }
        return data || { ok: false, error: 'ERROR' };
      } catch (e) {
        mode = 'local';
        offlineReason = 'unreachable';
      }
    }
    var state = loadState();
    var user = Engine.findUser(state, email);
    var hash = sha256Hex(password);
    if (!user || user.active === 'no' || user.password_hash !== hash) {
      Engine.recordLogin(state, email, false, '');
      saveState(state);
      return { ok: false, error: 'BAD_LOGIN', offline: !!offlineReason };
    }
    Engine.recordLogin(state, user.email, true, user.role);
    saveState(state);
    writeSession({
      email: user.email,
      name: user.name,
      role: user.role,
      language: user.language || 'en',
      token: '',
      lastActivity: Date.now()
    });
    return { ok: true, user: Engine.publicUser(user), offline: !!offlineReason };
  }

  function logout() { clearSession(); }

  function parseMoCsv(text) {
    try { return Object.assign({ ok: true }, Engine.parseMoCsv(text)); }
    catch (e) { return packError(e); }
  }

  return {
    IDLE_MS: IDLE,
    init: init,
    status: status,
    setSheetUrl: setSheetUrl,
    sheetUrl: sheetUrl,
    peekUser: peekUser,
    touch: touch,
    login: login,
    logout: logout,
    parseMoCsv: parseMoCsv,
    setLanguage: function (lang) {
      return run('setLanguage', { lang: lang }, function (state, user) { return Engine.setLanguage(state, user, lang); });
    },
    listUsers: function () {
      return run('listUsers', {}, function (state, user) { return Engine.listUsers(state, user); });
    },
    listOperators: function () {
      return run('listOperators', {}, function (state, user) { return Engine.listOperators(state, user); });
    },
    saveUser: function (input) {
      input = input || {};
      var remoteUser = {
        email: input.email, name: input.name, role: input.role,
        language: input.language, active: input.active
      };
      if (input.password) remoteUser.password = input.password;
      return run('saveUser', { user: remoteUser }, function (state, user) {
        var local = {
          email: input.email, name: input.name, role: input.role,
          language: input.language, active: input.active
        };
        if (input.password) local.password_hash = sha256Hex(input.password);
        return Engine.saveUser(state, user, local);
      });
    },
    listLocations: function () {
      return run('listLocations', {}, function (state, user) { return Engine.listLocations(state, user); });
    },
    saveLocation: function (input) {
      return run('saveLocation', { location: input }, function (state, user) { return Engine.saveLocation(state, user, input); });
    },
    listMos: function () {
      return run('listMos', {}, function (state, user) { return Engine.listMos(state, user); });
    },
    getMo: function (moId) {
      return run('getMo', { moId: moId }, function (state, user) { return Engine.getMo(state, user, moId); });
    },
    createMo: function (header, lines) {
      return run('createMo', { header: header, lines: lines }, function (state, user) { return Engine.createMo(state, user, header, lines); });
    },
    createFromSeed: function (which) {
      return run('createFromSeed', { which: which, templates: { mos: SEED.mos, mo_lines: SEED.mo_lines } }, function (state, user) {
        return Engine.createFromSeed(state, user, which, SEED);
      });
    },
    assignMo: function (moId, email) {
      return run('assignMo', { moId: moId, email: email }, function (state, user) { return Engine.assignMo(state, user, moId, email); });
    },
    scanPick: function (input) {
      return run('scanPick', input, function (state, user) { return Engine.scanPick(state, user, input); });
    },
    confirmLine: function (input) {
      return run('confirmLine', input, function (state, user) { return Engine.confirmLine(state, user, input); });
    },
    findKit: function (code) {
      return run('findKit', { code: code }, function (state, user) { return Engine.findKit(state, user, code); });
    },
    saveScanRule: function (input) {
      return run('saveScanRule', input, function (state, user) { return Engine.saveScanRule(state, user, input); });
    },
    demoFill: function (moId) {
      return run('demoFill', { moId: moId }, function (state, user) { return Engine.demoFill(state, user, moId); });
    },
    completeBuild: function (moId, ackShortage) {
      return run('completeBuild', { moId: moId, ackShortage: !!ackShortage }, function (state, user) {
        return Engine.completeBuild(state, user, moId, !!ackShortage);
      });
    },
    scanCheckpoint: function (input) {
      return run('scanCheckpoint', input, function (state, user) { return Engine.scanCheckpoint(state, user, input); });
    },
    setCheckpoint: function (input) {
      return run('setCheckpoint', input, function (state, user) { return Engine.setCheckpoint(state, user, input); });
    },
    releaseHold: function (input) {
      return run('releaseHold', input, function (state, user) { return Engine.releaseHold(state, user, input); });
    },
    deliver: function (moId) {
      return run('deliver', { moId: moId }, function (state, user) { return Engine.deliver(state, user, moId); });
    },
    requestOverride: function (input) {
      return run('requestOverride', input, function (state, user) { return Engine.requestOverride(state, user, input); });
    },
    decideOverride: function (input) {
      return run('decideOverride', input, function (state, user) { return Engine.decideOverride(state, user, input); });
    },
    listReturns: function () {
      return run('listReturns', {}, function (state, user) { return Engine.listReturns(state, user); });
    },
    createReturn: function (input) {
      return run('createReturn', input, function (state, user) { return Engine.createReturn(state, user, input); });
    },
    decideReturn: function (input) {
      return run('decideReturn', input, function (state, user) { return Engine.decideReturn(state, user, input); });
    },
    listMovements: function (filter) {
      return run('listMovements', { filter: filter || '' }, function (state, user) { return Engine.listMovements(state, user, filter || ''); });
    },
    createMovement: function (input) {
      return run('createMovement', input, function (state, user) { return Engine.createMovement(state, user, input); });
    },
    updateMovement: function (id, patch) {
      return run('updateMovement', { id: id, patch: patch }, function (state, user) { return Engine.updateMovement(state, user, { id: id, patch: patch }); });
    },
    markAllSap: function () {
      return run('markAllSap', {}, function (state, user) { return Engine.markAllSap(state, user); });
    },
    dashboard: function () {
      return run('dashboard', {}, function (state, user) { return Engine.dashboard(state, user); });
    },
    listAudit: function () {
      return run('listAudit', {}, function (state, user) { return Engine.listAudit(state, user); });
    },
    searchScans: function (query) {
      return run('searchScans', { query: query || '' }, function (state, user) { return Engine.searchScans(state, user, query || ''); });
    },
    resetDemo: function (word) {
      return run('resetDemo', { confirm: word, seed: SEED }, function (state, user) { return Engine.resetDemo(state, user, SEED, word); });
    }
  };
})();
