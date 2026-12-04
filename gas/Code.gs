/* Web app bound to the demo Sheet. POST a text/plain JSON body so the browser skips the CORS preflight. */
var HEADERS = {
  users: ['email', 'name', 'role', 'password_hash', 'language', 'active'],
  mos: ['id', 'pick_list_no', 'mo_no', 'mo_alt', 'fg_pn', 'model_rack', 'kit_type', 'build_date', 'build_qty', 'status', 'hold_reason', 'hold_checkpoint', 'assigned_to', 'created_by', 'created_at', 'picking_started_at', 'built_at', 'checked_at', 'mp_verified_at', 'delivered_at', 'updated_at'],
  mo_lines: ['id', 'mo_id', 'line_no', 'component_pn', 'hp_pn', 'description', 'pn_grp', 'qty_per', 'total_qty', 'bin_no', 'warehouse', 'qty_picked', 'qty_cp1', 'qty_cp2'],
  scans: ['id', 'mo_id', 'line_id', 'stage', 'pn', 'lot', 'qty', 'result', 'note', 'user_email', 'created_at'],
  movements: ['id', 'person_name', 'move_date', 'material', 'description', 'num_boxes', 'qty', 'location_from', 'location_to', 'checked_physically', 'updated_sap', 'comments', 'checked_by', 'checked_date', 'mo_id', 'created_by', 'created_at'],
  returns: ['id', 'mo_id', 'type', 'pn', 'part_description', 'qty', 'reason', 'details', 'status', 'location_to', 'requested_by', 'approved_by', 'decided_at', 'decision_note', 'created_at'],
  audit_log: ['id', 'user_email', 'action', 'entity', 'entity_id', 'before_json', 'after_json', 'created_at'],
  locations: ['id', 'code', 'name', 'kind', 'active'],
  scan_rules: ['PN', 'rule', 'reason', 'updated_by', 'updated_at']
};

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.TEXT);
}

function doGet() {
  return jsonOut_({ ok: true, service: 'kitting-mvp' });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut_({ ok: false, error: 'BAD_INPUT', message: 'Empty body' });
    }
    var body = JSON.parse(e.postData.contents);
    return jsonOut_(handle_(body));
  } catch (err) {
    return jsonOut_({ ok: false, error: err.code || 'ERROR', message: err.message || 'Error' });
  }
}

function handle_(body) {
  var action = String(body.action || '');
  if (action === 'ping') return { ok: true, service: 'kitting-mvp' };
  if (action === 'login') return login_(body);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var state = readState_();
    var user = userFromToken_(body.token, state);
    if (body.user && body.user.password) {
      body.user.password_hash = sha256_(String(body.user.password));
      delete body.user.password;
    }
    var result = dispatch_(action, state, user, body);
    writeState_(state);
    result.ok = true;
    return result;
  } finally {
    lock.releaseLock();
  }
}

function dispatch_(action, state, user, body) {
  if (action === 'listUsers') return Engine.listUsers(state, user);
  if (action === 'listOperators') return Engine.listOperators(state, user);
  if (action === 'saveUser') return Engine.saveUser(state, user, body.user || {});
  if (action === 'setLanguage') return Engine.setLanguage(state, user, body.lang);
  if (action === 'listLocations') return Engine.listLocations(state, user);
  if (action === 'saveLocation') return Engine.saveLocation(state, user, body.location || {});
  if (action === 'listMos') return Engine.listMos(state, user);
  if (action === 'getMo') return Engine.getMo(state, user, body.moId);
  if (action === 'createMo') return Engine.createMo(state, user, body.header || {}, body.lines || []);
  if (action === 'createFromSeed') return Engine.createFromSeed(state, user, body.which, body.templates || {});
  if (action === 'assignMo') return Engine.assignMo(state, user, body.moId, body.email);
  if (action === 'scanPick') return Engine.scanPick(state, user, body);
  if (action === 'confirmLine') return Engine.confirmLine(state, user, body);
  if (action === 'findKit') return Engine.findKit(state, user, body.code);
  if (action === 'listScanRules') return Engine.listScanRules(state, user);
  if (action === 'saveScanRule') return Engine.saveScanRule(state, user, body);
  if (action === 'demoFill') return Engine.demoFill(state, user, body.moId);
  if (action === 'completeBuild') return Engine.completeBuild(state, user, body.moId, !!body.ackShortage);
  if (action === 'scanCheckpoint') return Engine.scanCheckpoint(state, user, body);
  if (action === 'setCheckpoint') return Engine.setCheckpoint(state, user, body);
  if (action === 'releaseHold') return Engine.releaseHold(state, user, body);
  if (action === 'deliver') return Engine.deliver(state, user, body.moId);
  if (action === 'requestOverride') return Engine.requestOverride(state, user, body);
  if (action === 'decideOverride') return Engine.decideOverride(state, user, body);
  if (action === 'listReturns') return Engine.listReturns(state, user);
  if (action === 'createReturn') return Engine.createReturn(state, user, body);
  if (action === 'decideReturn') return Engine.decideReturn(state, user, body);
  if (action === 'listMovements') return Engine.listMovements(state, user, body.filter || '');
  if (action === 'createMovement') return Engine.createMovement(state, user, body);
  if (action === 'updateMovement') return Engine.updateMovement(state, user, { id: body.id, patch: body.patch || {} });
  if (action === 'markAllSap') return Engine.markAllSap(state, user);
  if (action === 'dashboard') return Engine.dashboard(state, user);
  if (action === 'listAudit') return Engine.listAudit(state, user);
  if (action === 'searchScans') return Engine.searchScans(state, user, body.query);
  if (action === 'resetDemo') return Engine.resetDemo(state, user, body.seed, body.confirm);
  var err = new Error('Unknown action');
  err.code = 'BAD_INPUT';
  throw err;
}

function login_(body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var state = readState_();
    var email = Engine.normEmail(body.email);
    var user = Engine.findUser(state, email);
    var hash = sha256_(String(body.password || ''));
    if (!user || user.active === 'no' || String(user.password_hash) !== hash) {
      Engine.recordLogin(state, email, false, '');
      writeState_(state);
      return { ok: false, error: 'BAD_LOGIN', message: 'Email or password is not right' };
    }
    Engine.recordLogin(state, user.email, true, user.role);
    writeState_(state);
    return { ok: true, user: Engine.publicUser(user), token: sign_(user.email) };
  } finally {
    lock.releaseLock();
  }
}

function sheet_(name) {
  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) {
    var err = new Error('Missing tab: ' + name);
    err.code = 'SHEET';
    throw err;
  }
  return sh;
}

function normCell_(v) {
  if (v === '' || v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v.getTime())) return '';
    return v.toISOString();
  }
  if (typeof v === 'number') {
    if (isFinite(v) && Math.abs(v - Math.round(v)) < 1e-9) return String(Math.round(v));
    return String(v);
  }
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  return String(v).trim();
}

function readTable_(name) {
  var sh = sheet_(name);
  var values = sh.getDataRange().getValues();
  if (!values || !values.length) return [];
  var headers = values[0].map(function (h) { return String(h).trim(); });
  HEADERS[name].forEach(function (needed) {
    if (headers.indexOf(needed) === -1) {
      var err = new Error('Tab ' + name + ' is missing the column ' + needed);
      err.code = 'SHEET';
      throw err;
    }
  });
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var obj = {};
    var any = false;
    headers.forEach(function (h, i) {
      if (!h) return;
      obj[h] = normCell_(values[r][i]);
      if (obj[h] !== '') any = true;
    });
    if (!any) continue;
    var key = HEADERS[name][0];
    if (!obj[key]) continue;
    rows.push(obj);
  }
  return rows;
}

function readState_() {
  return {
    users: readTable_('users'),
    mos: readTable_('mos'),
    mo_lines: readTable_('mo_lines'),
    scans: readTable_('scans'),
    movements: readTable_('movements'),
    returns: readTable_('returns'),
    audit_log: readTable_('audit_log'),
    locations: readTable_('locations'),
    scan_rules: readTable_('scan_rules')
  };
}

function writeTable_(name, rows) {
  var sh = sheet_(name);
  var headers = HEADERS[name];
  var values = [headers];
  (rows || []).forEach(function (row) {
    values.push(headers.map(function (h) {
      var v = row[h];
      return v == null ? '' : String(v);
    }));
  });
  sh.clear();
  var range = sh.getRange(1, 1, values.length, headers.length);
  range.setNumberFormat('@');
  range.setValues(values);
}

function writeState_(state) {
  Object.keys(HEADERS).forEach(function (name) { writeTable_(name, state[name] || []); });
}

function toHex_(bytes) {
  return bytes.map(function (b) {
    var n = (b + 256) % 256;
    var h = n.toString(16);
    return h.length === 1 ? '0' + h : h;
  }).join('');
}

function sha256_(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8);
  return toHex_(bytes);
}

function secret_() {
  var props = PropertiesService.getScriptProperties();
  var s = props.getProperty('TOKEN_SECRET');
  if (!s) {
    s = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('TOKEN_SECRET', s);
  }
  return s;
}

function sign_(email) {
  var payload = Utilities.base64EncodeWebSafe(JSON.stringify({ email: email, exp: Date.now() + 12 * 60 * 60 * 1000 }));
  var sig = toHex_(Utilities.computeHmacSha256Signature(payload, secret_()));
  return payload + '.' + sig;
}

function decodePayload_(payload) {
  var pad = payload.length % 4;
  if (pad) payload += '===='.slice(pad);
  return Utilities.newBlob(Utilities.base64DecodeWebSafe(payload)).getDataAsString();
}

function userFromToken_(token, state) {
  function deny() {
    var err = new Error('Sign in required');
    err.code = 'SESSION';
    throw err;
  }
  var parts = String(token || '').split('.');
  if (parts.length !== 2) deny();
  var expected = toHex_(Utilities.computeHmacSha256Signature(parts[0], secret_()));
  if (expected !== parts[1]) deny();
  var data;
  try { data = JSON.parse(decodePayload_(parts[0])); } catch (e) { deny(); }
  if (!data || !data.exp || Number(data.exp) < Date.now()) deny();
  var user = Engine.findUser(state, data.email);
  if (!user || user.active === 'no') deny();
  return user;
}
