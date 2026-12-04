/* Kitting rules. Keep gas/Engine.gs identical to this file. No network and no browser storage here. */
var Engine = (function () {
  var ROLES = ['admin', 'supervisor', 'operator', 'checker', 'mpchecker', 'sap'];
  var STATUSES = ['created', 'picking', 'built', 'checked', 'on_hold_cp1', 'mp_verified', 'on_hold_cp2', 'delivered'];
  var LOCKED_PLACES = ['STOCK', 'KIT-BUILD', 'CHECKPOINT-1', 'CHECKPOINT-2', 'DAMAGED-CAGE', 'PRODUCTION-P1'];
  var SCAN_RULES = ['REQUIRED_PACKAGE', 'REQUIRED_LINE', 'CONFIRM_ONLY'];

  function fail(code, message, extra) {
    var err = new Error(message || code);
    err.code = code;
    if (extra) Object.keys(extra).forEach(function (k) { err[k] = extra[k]; });
    throw err;
  }

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function nowIso() { return new Date().toISOString(); }

  function s(v) { return v == null ? '' : String(v).trim(); }

  function normEmail(v) { return s(v).toLowerCase(); }

  function normPn(v) {
    return s(v).toUpperCase().replace(/\s+/g, '').replace(/^\]C[0-9]/, '');
  }

  function normBin(v) { return s(v).toUpperCase(); }

  function num(v) {
    var n = Number(s(v));
    return isFinite(n) ? n : 0;
  }

  function chicagoDay(iso, offsetDays) {
    var d = iso ? new Date(iso) : new Date();
    if (offsetDays) d = new Date(d.getTime() + offsetDays * 86400000);
    if (isNaN(d.getTime())) return '';
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(d);
    } catch (e) {
      return d.toISOString().slice(0, 10);
    }
  }

  function scrub(value) {
    if (!value || typeof value !== 'object') return value;
    if (Object.prototype.toString.call(value) === '[object Array]') return value.map(scrub);
    var out = {};
    Object.keys(value).forEach(function (k) {
      if (k === 'password_hash' || k === 'password' || k === 'token') out[k] = '[hidden]';
      else out[k] = scrub(value[k]);
    });
    return out;
  }

  function audit(state, user, action, entity, entityId, before, after) {
    if (!state.audit_log) state.audit_log = [];
    state.audit_log.push({
      id: uid('aud'),
      user_email: user && user.email ? user.email : '',
      action: action,
      entity: entity,
      entity_id: entityId || '',
      before_json: before ? JSON.stringify(scrub(before)) : '',
      after_json: after ? JSON.stringify(scrub(after)) : '',
      created_at: nowIso()
    });
    if (state.audit_log.length > 400) state.audit_log.splice(0, state.audit_log.length - 400);
  }

  function need(user, roles) {
    if (!user || !user.email) fail('SESSION', 'Sign in required');
    if (user.active === 'no') fail('SESSION', 'This user is not active');
    if (roles.indexOf(user.role) === -1) fail('FORBIDDEN', 'Your role cannot do that');
  }

  function findUser(state, email) {
    var e = normEmail(email);
    for (var i = 0; i < state.users.length; i++) {
      if (normEmail(state.users[i].email) === e) return state.users[i];
    }
    return null;
  }

  function publicUser(u) {
    if (!u) return null;
    return { email: u.email, name: u.name, role: u.role, language: u.language || 'en', active: u.active || 'yes' };
  }

  function linesFor(state, moId) {
    return state.mo_lines.filter(function (l) { return l.mo_id === moId; });
  }

  function isShortage(bin) {
    var b = normBin(bin);
    return !b || b === 'SHORTAGE' || b === 'SHORT' || b === 'NO BIN' || b === 'NOBIN';
  }

  function isNumericBin(bin) { return /^\d+$/.test(normBin(bin)); }

  function isHv(grp) { return normBin(grp) === 'HV'; }

  function binRank(bin) {
    var b = normBin(bin);
    if (!b || isShortage(b)) return [9, 0, '', 0];
    var m = b.match(/^(\d+)([A-Z]+)-(\d+)$/);
    if (m) return [1, Number(m[1]), m[2], Number(m[3])];
    m = b.match(/^AREA(\d+)$/);
    if (m) return [2, Number(m[1]), '', 0];
    m = b.match(/^HVAREA(\d+)$/);
    if (m) return [3, Number(m[1]), '', 0];
    if (b.indexOf('HVCAGE') === 0) return [4, 0, b, 0];
    if (b === 'RFID') return [5, 0, '', 0];
    if (/^\d+$/.test(b)) return [6, Number(b), '', 0];
    return [7, 0, b, 0];
  }

  function cmpRank(a, b) {
    for (var i = 0; i < a.length; i++) {
      if (a[i] < b[i]) return -1;
      if (a[i] > b[i]) return 1;
    }
    return 0;
  }

  function analyze(lines, buildQty) {
    var warnings = [];
    var byPn = {};
    var byBin = {};
    lines.forEach(function (line) {
      line.flags = [];
      var pn = normPn(line.component_pn);
      var bin = normBin(line.bin_no);
      if (!byPn[pn]) byPn[pn] = [];
      byPn[pn].push(line);
      var key = isShortage(bin) ? 'SHORTAGE' : bin;
      if (!byBin[key]) byBin[key] = [];
      byBin[key].push(line);
      if (isShortage(line.bin_no)) {
        line.flags.push('shortage');
        warnings.push({ code: 'shortage', line_id: line.id, pn: pn, bin: bin });
      }
      if (isNumericBin(line.bin_no)) {
        line.flags.push('numeric_bin');
        warnings.push({ code: 'numeric_bin', line_id: line.id, pn: pn, bin: bin });
      }
      if (isHv(line.pn_grp)) {
        line.flags.push('hv');
        warnings.push({ code: 'hv', line_id: line.id, pn: pn, bin: bin });
      }
      if (buildQty && num(line.qty_per) && num(line.total_qty)) {
        var expected = num(line.qty_per) * num(buildQty);
        if (expected !== num(line.total_qty)) {
          line.flags.push('qty_mismatch');
          warnings.push({ code: 'qty_mismatch', line_id: line.id, pn: pn, expected: expected, total: num(line.total_qty) });
        }
      }
    });
    Object.keys(byPn).forEach(function (pn) {
      if (pn && byPn[pn].length > 1) {
        byPn[pn].forEach(function (line) { line.flags.push('duplicate_pn'); });
        warnings.push({ code: 'duplicate_pn', pn: pn, count: byPn[pn].length });
      }
    });
    var shared = [];
    Object.keys(byBin).forEach(function (bin) {
      if (bin === 'SHORTAGE') return;
      var pns = [];
      byBin[bin].forEach(function (line) {
        var pn = normPn(line.component_pn);
        if (pn && pns.indexOf(pn) === -1) pns.push(pn);
      });
      if (pns.length > 1) {
        byBin[bin].forEach(function (line) { line.flags.push('shared_bin'); });
        shared.push({ bin: bin, pns: pns });
        warnings.push({ code: 'shared_bin', bin: bin, pns: pns });
      }
    });
    return { warnings: warnings, shared: shared };
  }

  function sortedView(lines, buildQty) {
    var copy = lines.map(function (l) { return clone(l); });
    var analysis = analyze(copy, buildQty);
    copy.sort(function (a, b) {
      var c = cmpRank(binRank(a.bin_no), binRank(b.bin_no));
      if (c) return c;
      return num(a.line_no) - num(b.line_no);
    });
    return { lines: copy, analysis: analysis };
  }

  function progressOf(lines) {
    var needN = 0, done = 0, shortage = 0;
    lines.forEach(function (l) {
      if (isShortage(l.bin_no)) { shortage++; return; }
      needN++;
      if (num(l.total_qty) > 0 && num(l.qty_picked) >= num(l.total_qty)) done++;
    });
    return { need: needN, done: done, shortage: shortage };
  }

  function checkpointSummary(lines, field) {
    return summaryFor(lines, field, null);
  }

  function summaryFor(lines, field, ids) {
    var missing = 0, extra = 0, okLines = 0, skip = 0;
    lines.forEach(function (l) {
      if (ids && !ids[l.id]) { skip++; return; }
      var have = num(l[field]);
      var needQty = num(l.total_qty);
      if (have < needQty) missing++;
      else if (have > needQty) extra++;
      else okLines++;
    });
    return { missing: missing, extra: extra, ok_lines: okLines, not_in_check: skip };
  }

  function hashStr(text) {
    var h = 2166136261;
    var src = String(text);
    for (var i = 0; i < src.length; i++) {
      h ^= src.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function rulesMap(state) {
    var map = {};
    (state.scan_rules || []).forEach(function (row) {
      var pn = normPn(row.PN || row.pn);
      if (pn) map[pn] = row;
    });
    return map;
  }

  function savedRule(state, pn) {
    var row = rulesMap(state)[normPn(pn)];
    if (!row) return '';
    var rule = s(row.rule);
    return SCAN_RULES.indexOf(rule) === -1 ? '' : rule;
  }

  function effectiveRule(line, saved) {
    if (line && line.flags && line.flags.indexOf('shared_bin') !== -1) return 'REQUIRED_LINE';
    if (saved) return saved;
    if (line && (isHv(line.pn_grp) || (line.flags && line.flags.indexOf('hv') !== -1))) return 'REQUIRED_PACKAGE';
    return 'REQUIRED_LINE';
  }

  function checkPlan(lines, moId) {
    var must = [];
    var rest = [];
    lines.forEach(function (line) {
      if (isShortage(line.bin_no) || (line.flags && line.flags.indexOf('shortage') !== -1)) return;
      if (line.flags && (line.flags.indexOf('hv') !== -1 || line.flags.indexOf('shared_bin') !== -1)) must.push(line);
      else rest.push(line);
    });
    rest.sort(function (a, b) { return hashStr(moId + ':' + a.id) - hashStr(moId + ':' + b.id); });
    var want = 2 + (hashStr(moId) % 2);
    var ids = {};
    must.concat(rest.slice(0, Math.min(want, rest.length))).forEach(function (line) { ids[line.id] = true; });
    return { ids: ids };
  }

  function decorateLines(state, mo, lines) {
    var plan = checkPlan(lines, mo.id);
    lines.forEach(function (line) {
      line.saved_rule = savedRule(state, line.component_pn);
      line.scan_rule = effectiveRule(line, line.saved_rule);
      line.in_check = !!plan.ids[line.id];
    });
    return plan;
  }

  function noteBits(bin, step, extra) {
    var text = 'bin:' + normBin(bin) + ';step:' + step;
    if (extra) text += ';' + extra;
    return text.slice(0, 300);
  }

  function errorDetail(user, detail) {
    detail.user = user.email;
    detail.time = nowIso();
    return detail;
  }

  function canSeeMo(user, mo) {
    if (!mo) return false;
    if (user.role === 'admin' || user.role === 'supervisor' || user.role === 'sap') return true;
    if (user.role === 'operator') return normEmail(mo.assigned_to) === normEmail(user.email);
    if (user.role === 'checker') return ['built', 'on_hold_cp1', 'checked'].indexOf(mo.status) !== -1;
    if (user.role === 'mpchecker') return ['checked', 'on_hold_cp2', 'mp_verified', 'delivered'].indexOf(mo.status) !== -1;
    return false;
  }

  function mustMo(state, user, moId) {
    var mo = null;
    state.mos.forEach(function (m) { if (m.id === moId) mo = m; });
    if (!mo) fail('NOT_FOUND', 'Order not found');
    if (!canSeeMo(user, mo)) fail('FORBIDDEN', 'You cannot open this order');
    return mo;
  }

  function needStatus(mo, list) {
    if (list.indexOf(mo.status) === -1) fail('CONFLICT', 'That order is not in the right step');
  }

  function assertAssignedOperator(user, mo) {
    if (user.role === 'operator' && normEmail(mo.assigned_to) !== normEmail(user.email)) {
      fail('FORBIDDEN', 'This order is not assigned to you');
    }
  }

  function wholeQty(qty, min, max) {
    if (qty < min || qty > max || Math.floor(qty) !== qty) {
      fail('BAD_INPUT', 'Quantity must be a whole number from ' + min + ' to ' + max);
    }
  }

  function addScan(state, user, data) {
    var row = {
      id: uid('scn'),
      mo_id: data.mo_id,
      line_id: data.line_id || '',
      stage: data.stage,
      pn: data.pn || '',
      lot: data.lot || '',
      qty: String(data.qty || 0),
      result: data.result,
      note: s(data.note).slice(0, 300),
      user_email: user.email,
      created_at: nowIso()
    };
    state.scans.push(row);
    return row;
  }

  function addMovement(state, user, data) {
    var physical = data.checked_physically === 'yes';
    var row = {
      id: uid('mov'),
      person_name: data.person_name || user.name || user.email,
      move_date: data.move_date || chicagoDay(null, 0),
      material: data.material || '',
      description: s(data.description).slice(0, 200),
      num_boxes: String(data.num_boxes || '1'),
      qty: String(data.qty || ''),
      location_from: data.location_from || '',
      location_to: data.location_to || '',
      checked_physically: physical ? 'yes' : 'no',
      updated_sap: 'no',
      comments: s(data.comments).slice(0, 300),
      checked_by: physical ? (user.name || user.email) : '',
      checked_date: physical ? chicagoDay(null, 0) : '',
      mo_id: data.mo_id || '',
      created_by: user.email,
      created_at: nowIso()
    };
    state.movements.push(row);
    audit(state, user, 'movement_create', 'movements', row.id, null, row);
    return row;
  }

  function listUsers(state, user) {
    need(user, ['admin']);
    return { users: state.users.map(publicUser) };
  }

  function listOperators(state, user) {
    need(user, ['admin', 'supervisor']);
    return {
      users: state.users.filter(function (u) { return u.role === 'operator' && u.active !== 'no'; }).map(publicUser)
    };
  }

  function saveUser(state, actor, input) {
    need(actor, ['admin']);
    input = input || {};
    var email = normEmail(input.email);
    if (!email || email.indexOf('@') === -1) fail('BAD_INPUT', 'Enter an email');
    if (ROLES.indexOf(input.role) === -1) fail('BAD_INPUT', 'Choose a role');
    var name = s(input.name).slice(0, 80);
    if (name.length < 2) fail('BAD_INPUT', 'Enter a name');
    var lang = input.language === 'es' ? 'es' : 'en';
    var active = input.active === 'no' ? 'no' : 'yes';
    var existing = findUser(state, email);
    if (!existing) {
      if (!input.password_hash || String(input.password_hash).length < 32) fail('BAD_INPUT', 'A password is required');
      var row = { email: email, name: name, role: input.role, password_hash: String(input.password_hash), language: lang, active: active };
      state.users.push(row);
      audit(state, actor, 'user_create', 'users', email, null, publicUser(row));
      return { user: publicUser(row) };
    }
    if (existing.role === 'admin' && (input.role !== 'admin' || active === 'no')) {
      var otherAdmins = state.users.filter(function (u) {
        return u.role === 'admin' && u.active !== 'no' && normEmail(u.email) !== email;
      });
      if (!otherAdmins.length) fail('CONFLICT', 'Keep at least one active admin');
    }
    var before = publicUser(existing);
    existing.name = name;
    existing.role = input.role;
    existing.language = lang;
    existing.active = active;
    if (input.password_hash) existing.password_hash = String(input.password_hash);
    audit(state, actor, 'user_update', 'users', email, before, publicUser(existing));
    return { user: publicUser(existing) };
  }

  function setLanguage(state, user, lang) {
    need(user, ROLES);
    var row = findUser(state, user.email);
    if (!row) fail('SESSION', 'Sign in required');
    var before = publicUser(row);
    row.language = lang === 'es' ? 'es' : 'en';
    audit(state, user, 'language', 'users', row.email, before, publicUser(row));
    return { user: publicUser(row) };
  }

  function listLocations(state, user) {
    need(user, ROLES);
    return { locations: state.locations.map(function (l) { return clone(l); }) };
  }

  function saveLocation(state, user, input) {
    need(user, ['admin']);
    input = input || {};
    var code = s(input.code).toUpperCase().replace(/\s+/g, '');
    var name = s(input.name).slice(0, 80);
    var kinds = ['warehouse', 'kitting', 'checkpoint', 'damaged_cage', 'production'];
    if (!code || code.length > 30) fail('BAD_INPUT', 'Enter a short code');
    if (!name) fail('BAD_INPUT', 'Enter a name');
    if (kinds.indexOf(input.kind) === -1) fail('BAD_INPUT', 'Choose a kind of place');
    var existing = null;
    state.locations.forEach(function (l) { if (l.code === code) existing = l; });
    if (!existing) {
      var row = { id: uid('loc'), code: code, name: name, kind: input.kind, active: input.active === 'no' ? 'no' : 'yes' };
      state.locations.push(row);
      audit(state, user, 'location_create', 'locations', row.id, null, row);
      return { location: clone(row) };
    }
    if (input.active === 'no' && LOCKED_PLACES.indexOf(existing.code) !== -1) {
      fail('CONFLICT', 'This place is part of the main flow and stays active');
    }
    var before = clone(existing);
    existing.name = name;
    existing.kind = input.kind;
    existing.active = input.active === 'no' ? 'no' : 'yes';
    audit(state, user, 'location_update', 'locations', existing.id, before, existing);
    return { location: clone(existing) };
  }

  function slimMo(state, mo) {
    var view = sortedView(linesFor(state, mo.id), mo.build_qty);
    return {
      id: mo.id,
      pick_list_no: mo.pick_list_no,
      mo_no: mo.mo_no,
      mo_alt: mo.mo_alt,
      fg_pn: mo.fg_pn,
      model_rack: mo.model_rack,
      kit_type: mo.kit_type,
      build_date: mo.build_date,
      build_qty: mo.build_qty,
      status: mo.status,
      hold_reason: mo.hold_reason,
      hold_checkpoint: mo.hold_checkpoint,
      assigned_to: mo.assigned_to,
      created_at: mo.created_at,
      delivered_at: mo.delivered_at,
      progress: progressOf(view.lines),
      warning_count: view.analysis.warnings.length
    };
  }

  function listMos(state, user) {
    need(user, ROLES);
    var rows = state.mos.filter(function (mo) { return canSeeMo(user, mo); });
    rows.sort(function (a, b) { return a.pick_list_no < b.pick_list_no ? -1 : 1; });
    return { mos: rows.map(function (mo) { return slimMo(state, mo); }) };
  }

  function getMo(state, user, moId) {
    need(user, ROLES);
    var mo = mustMo(state, user, moId);
    var view = sortedView(linesFor(state, mo.id), mo.build_qty);
    var plan = decorateLines(state, mo, view.lines);
    var scans = state.scans.filter(function (sc) { return sc.mo_id === mo.id; });
    return {
      mo: clone(mo),
      lines: view.lines,
      warnings: view.analysis.warnings,
      shared: view.analysis.shared,
      progress: progressOf(view.lines),
      cp1: summaryFor(view.lines, 'qty_cp1', plan.ids),
      cp2: summaryFor(view.lines, 'qty_cp2', plan.ids),
      scans: scans.map(clone),
      overrides: scans.filter(function (sc) { return sc.stage === 'override' && sc.result === 'pending'; }).map(clone)
    };
  }

  function normalizeKit(header) {
    var kit = s(header.kit_type);
    var lower = kit.toLowerCase();
    if (lower === 'rack') return 'Rack';
    if (lower === 'server') return 'Server';
    var model = s(header.model_rack).toUpperCase();
    if (!kit && model.indexOf('SERVER') !== -1) return 'Server';
    if (!kit && model.indexOf('RACK') !== -1) return 'Rack';
    return kit;
  }

  function createMo(state, user, header, rawLines) {
    need(user, ['admin', 'supervisor']);
    header = header || {};
    var pick = s(header.pick_list_no);
    var moNo = s(header.mo_no);
    var fg = normPn(header.fg_pn);
    var bq = num(header.build_qty);
    if (!pick || !moNo || !fg || bq <= 0 || Math.floor(bq) !== bq) fail('BAD_INPUT', 'The order header is incomplete');
    var found = null;
    state.mos.forEach(function (m) {
      if (s(m.pick_list_no).toUpperCase() === pick.toUpperCase()) found = m;
    });
    if (found) fail('EXISTS', 'That pick list is already loaded', { moId: found.id, pick_list_no: pick });
    var kit = normalizeKit(header);
    if (kit !== 'Rack' && kit !== 'Server') fail('BAD_INPUT', 'Kit type must be Rack or Server');
    if (!rawLines || !rawLines.length) fail('BAD_INPUT', 'The order has no lines');
    var assigned = '';
    if (s(header.assigned_to)) {
      var op = findUser(state, header.assigned_to);
      if (!op || op.role !== 'operator' || op.active === 'no') fail('BAD_INPUT', 'Assigned person must be an active operator');
      assigned = op.email;
    }
    var mo = {
      id: uid('mo'),
      pick_list_no: pick,
      mo_no: moNo,
      mo_alt: s(header.mo_alt).slice(0, 40),
      fg_pn: fg,
      model_rack: s(header.model_rack).slice(0, 80),
      kit_type: kit,
      build_date: s(header.build_date) || chicagoDay(null, 0),
      build_qty: String(bq),
      status: 'created',
      hold_reason: '',
      hold_checkpoint: '',
      assigned_to: assigned,
      created_by: user.email,
      created_at: nowIso(),
      picking_started_at: '',
      built_at: '',
      checked_at: '',
      mp_verified_at: '',
      delivered_at: '',
      updated_at: nowIso()
    };
    var lines = [];
    rawLines.forEach(function (src, idx) {
      var pn = normPn(src.component_pn);
      if (!pn) return;
      var qtyPer = num(src.qty_per);
      var total = num(src.total_qty);
      if (!total && qtyPer) total = qtyPer * bq;
      if (!qtyPer && total) qtyPer = Math.round((total / bq) * 1000) / 1000;
      if (total <= 0) fail('BAD_INPUT', 'Each line needs a total quantity');
      var grp = normBin(src.pn_grp);
      if (grp !== 'BUILD' && grp !== 'HV') grp = '';
      lines.push({
        id: uid('ln'),
        mo_id: mo.id,
        line_no: String(src.line_no || (lines.length + 1) || (idx + 1)),
        component_pn: pn,
        hp_pn: normPn(src.hp_pn),
        description: s(src.description).slice(0, 200) || 'DEMO part',
        pn_grp: grp,
        qty_per: String(qtyPer),
        total_qty: String(total),
        bin_no: normBin(src.bin_no),
        warehouse: s(src.warehouse).toUpperCase().slice(0, 12),
        qty_picked: '0',
        qty_cp1: '0',
        qty_cp2: '0'
      });
    });
    if (!lines.length) fail('BAD_INPUT', 'The order has no part lines');
    state.mos.push(mo);
    lines.forEach(function (l) { state.mo_lines.push(l); });
    audit(state, user, 'mo_create', 'mos', mo.id, null, { pick_list_no: mo.pick_list_no, line_count: lines.length });
    var view = sortedView(lines, mo.build_qty);
    return { mo: clone(mo), warnings: view.analysis.warnings, line_count: lines.length };
  }

  function createFromSeed(state, user, which, seed) {
    need(user, ['admin', 'supervisor']);
    if (!seed || !seed.mos) fail('BAD_INPUT', 'Sample data is missing');
    var want = which === 'server' ? 'Server' : which === 'rack' ? 'Rack' : 'both';
    var created = [];
    var already = [];
    seed.mos.forEach(function (template) {
      if (want !== 'both' && template.kit_type !== want) return;
      var existing = null;
      state.mos.forEach(function (m) { if (m.pick_list_no === template.pick_list_no) existing = m; });
      if (existing) { already.push(existing.id); return; }
      var raw = (seed.mo_lines || []).filter(function (l) { return l.mo_id === template.id; });
      var result = createMo(state, user, template, raw);
      created.push(result.mo.id);
    });
    return { created: created, already: already };
  }

  function assignMo(state, user, moId, email) {
    need(user, ['admin', 'supervisor']);
    var mo = mustMo(state, user, moId);
    var before = clone(mo);
    if (!s(email)) mo.assigned_to = '';
    else {
      var op = findUser(state, email);
      if (!op || op.role !== 'operator' || op.active === 'no') fail('BAD_INPUT', 'Choose an active operator');
      mo.assigned_to = op.email;
    }
    mo.updated_at = nowIso();
    audit(state, user, 'mo_assign', 'mos', mo.id, before, mo);
    return { mo: clone(mo) };
  }

  function scanPick(state, user, input) {
    need(user, ['admin', 'supervisor', 'operator']);
    input = input || {};
    var mo = mustMo(state, user, input.moId);
    assertAssignedOperator(user, mo);
    needStatus(mo, ['created', 'picking', 'on_hold_cp1']);
    var pn = normPn(input.pn);
    var lot = normPn(input.lot);
    if (!pn) fail('BAD_INPUT', 'Scan a part number');
    var matches = linesFor(state, mo.id).filter(function (l) { return normPn(l.component_pn) === pn; });
    if (!matches.length) {
      var bad = addScan(state, user, { mo_id: mo.id, stage: 'pick', pn: pn, lot: lot, qty: 0, result: 'wrong_pn', note: noteBits('', 'pick', 'kind:blocked') });
      audit(state, user, 'scan_wrong', 'scans', bad.id, null, errorDetail(user, { pn: pn, bin: '', step: 'pick', mo_id: mo.id }));
      return { result: 'wrong_pn', pn: pn };
    }
    var line = null;
    for (var i = 0; i < matches.length; i++) {
      if (num(matches[i].qty_picked) < num(matches[i].total_qty)) { line = matches[i]; break; }
    }
    if (!line) line = matches[0];
    var peek = sortedView(linesFor(state, mo.id), mo.build_qty);
    var peekLine = null;
    peek.lines.forEach(function (l) { if (l.id === line.id) peekLine = l; });
    var rule = effectiveRule(peekLine, savedRule(state, pn));
    var suggested = Math.max(0, num(line.total_qty) - num(line.qty_picked));
    var peekOthers = [];
    if (peekLine && peekLine.flags.indexOf('shared_bin') !== -1) {
      peek.analysis.shared.forEach(function (group) {
        if (group.bin === normBin(peekLine.bin_no)) peekOthers = group.pns.filter(function (p) { return p !== pn; });
      });
    }
    var hasQty = input.qty != null && String(input.qty) !== '';
    if (!hasQty) {
      return {
        result: rule === 'CONFIRM_ONLY' ? 'confirm_only' : 'need_qty',
        pn: pn,
        line: peekLine,
        lookalikes: peekOthers,
        progress: progressOf(peek.lines),
        rule: rule,
        suggested_qty: suggested
      };
    }
    var qty = num(input.qty);
    wholeQty(qty, 1, 99999);
    var beforeLine = clone(line);
    line.qty_picked = String(num(line.qty_picked) + qty);
    if (mo.status === 'created') {
      mo.status = 'picking';
      mo.picking_started_at = nowIso();
    }
    mo.updated_at = nowIso();
    var result = num(line.qty_picked) > num(line.total_qty) ? 'extra' : 'ok';
    var bin = peekLine ? peekLine.bin_no : line.bin_no;
    addScan(state, user, { mo_id: mo.id, line_id: line.id, stage: 'pick', pn: pn, lot: lot, qty: qty, result: result, note: noteBits(bin, 'pick') });
    audit(state, user, 'scan_pick', 'mo_lines', line.id, beforeLine, line);
    if (rule === 'REQUIRED_LINE' && qty !== suggested) {
      var corr = addScan(state, user, { mo_id: mo.id, line_id: line.id, stage: 'pick', pn: pn, qty: qty, result: 'qty_correction', note: noteBits(bin, 'pick', 'suggested:' + suggested) });
      audit(state, user, 'qty_correction', 'scans', corr.id, null, errorDetail(user, { pn: pn, bin: normBin(bin), step: 'pick', suggested: suggested, qty: qty }));
    }
    if (result === 'extra') {
      audit(state, user, 'scan_extra', 'scans', line.id, null, errorDetail(user, { pn: pn, bin: normBin(bin), step: 'pick', qty: qty }));
    }
    var view = sortedView(linesFor(state, mo.id), mo.build_qty);
    var shown = null;
    view.lines.forEach(function (l) { if (l.id === line.id) shown = l; });
    var others = [];
    if (shown && shown.flags.indexOf('shared_bin') !== -1) {
      view.analysis.shared.forEach(function (group) {
        if (group.bin === normBin(shown.bin_no)) others = group.pns.filter(function (p) { return p !== pn; });
      });
    }
    return { result: result, pn: pn, qty: qty, line: shown, lookalikes: others, progress: progressOf(view.lines), mo_status: mo.status, rule: rule };
  }

  function confirmLine(state, user, input) {
    need(user, ['admin', 'supervisor', 'operator']);
    input = input || {};
    var mo = mustMo(state, user, input.moId);
    assertAssignedOperator(user, mo);
    needStatus(mo, ['created', 'picking', 'on_hold_cp1']);
    var line = null;
    linesFor(state, mo.id).forEach(function (l) { if (l.id === input.lineId) line = l; });
    if (!line) fail('NOT_FOUND', 'Line not found');
    var view = sortedView(linesFor(state, mo.id), mo.build_qty);
    var shown = null;
    view.lines.forEach(function (l) { if (l.id === line.id) shown = l; });
    var rule = effectiveRule(shown, savedRule(state, line.component_pn));
    if (rule !== 'CONFIRM_ONLY') fail('BAD_INPUT', 'This part must be scanned');
    var gap = num(line.total_qty) - num(line.qty_picked);
    if (gap <= 0) return { result: 'ok', line: shown, rule: rule, progress: progressOf(view.lines) };
    var before = clone(line);
    line.qty_picked = String(num(line.total_qty));
    if (mo.status === 'created') {
      mo.status = 'picking';
      mo.picking_started_at = nowIso();
    }
    mo.updated_at = nowIso();
    addScan(state, user, { mo_id: mo.id, line_id: line.id, stage: 'pick', pn: line.component_pn, qty: gap, result: 'ok', note: noteBits(line.bin_no, 'pick', 'confirm') });
    audit(state, user, 'confirm_line', 'mo_lines', line.id, before, line);
    return { result: 'ok', qty: gap, line: clone(line), rule: rule, progress: progressOf(linesFor(state, mo.id)), mo_status: mo.status };
  }

  function findKit(state, user, code) {
    need(user, ROLES);
    var key = s(code).toUpperCase().replace(/\s+/g, '');
    if (!key) fail('BAD_INPUT', 'Type the kit number');
    var mo = null;
    state.mos.forEach(function (m) {
      var keys = [m.id, m.pick_list_no, m.mo_no, m.mo_alt].map(function (v) { return s(v).toUpperCase().replace(/\s+/g, ''); });
      if (keys.indexOf(key) !== -1) mo = m;
    });
    if (!mo || !canSeeMo(user, mo)) fail('NOT_FOUND', 'Kit not found');
    return { mo: { id: mo.id, pick_list_no: mo.pick_list_no, mo_no: mo.mo_no, status: mo.status } };
  }

  function listScanRules(state, user) {
    need(user, ['admin', 'supervisor']);
    return { scan_rules: (state.scan_rules || []).map(clone) };
  }

  function saveScanRule(state, user, input) {
    need(user, ['admin', 'supervisor']);
    input = input || {};
    var pn = normPn(input.pn || input.PN);
    var rule = s(input.rule);
    if (!pn) fail('BAD_INPUT', 'Part number required');
    if (SCAN_RULES.indexOf(rule) === -1) fail('BAD_INPUT', 'Unknown scan rule');
    if (!state.scan_rules) state.scan_rules = [];
    var row = null;
    state.scan_rules.forEach(function (r) { if (normPn(r.PN || r.pn) === pn) row = r; });
    var before = row ? clone(row) : null;
    if (!row) {
      row = { PN: pn, rule: rule, reason: '', updated_by: '', updated_at: '' };
      state.scan_rules.push(row);
    }
    row.PN = pn;
    row.rule = rule;
    row.reason = s(input.reason).slice(0, 300);
    row.updated_by = user.email;
    row.updated_at = nowIso();
    audit(state, user, 'scan_rule', 'scan_rules', pn, before, { PN: pn, rule: rule, reason: row.reason });
    return { scan_rule: clone(row) };
  }

  function demoFill(state, user, moId) {
    need(user, ['admin', 'supervisor', 'operator']);
    var mo = mustMo(state, user, moId);
    assertAssignedOperator(user, mo);
    needStatus(mo, ['created', 'picking', 'on_hold_cp1']);
    var filled = 0;
    var skipped = 0;
    linesFor(state, mo.id).forEach(function (line) {
      if (isShortage(line.bin_no)) { skipped++; return; }
      var gap = num(line.total_qty) - num(line.qty_picked);
      if (gap <= 0) return;
      line.qty_picked = String(num(line.total_qty));
      addScan(state, user, { mo_id: mo.id, line_id: line.id, stage: 'pick', pn: line.component_pn, qty: gap, result: 'ok', note: 'demo-fill' });
      filled++;
    });
    if (mo.status === 'created') {
      mo.status = 'picking';
      mo.picking_started_at = mo.picking_started_at || nowIso();
    }
    mo.updated_at = nowIso();
    audit(state, user, 'demo_fill', 'mos', mo.id, null, { filled: filled, skipped_shortage: skipped });
    return { filled: filled, skipped_shortage: skipped, progress: progressOf(linesFor(state, mo.id)) };
  }

  function completeBuild(state, user, moId, ackShortage) {
    need(user, ['admin', 'supervisor', 'operator']);
    var mo = mustMo(state, user, moId);
    assertAssignedOperator(user, mo);
    needStatus(mo, ['created', 'picking']);
    var lines = linesFor(state, mo.id);
    var incomplete = [];
    var shortages = [];
    lines.forEach(function (line) {
      if (isShortage(line.bin_no)) {
        if (num(line.qty_picked) < num(line.total_qty)) shortages.push(line.component_pn);
        return;
      }
      if (num(line.qty_picked) < num(line.total_qty)) incomplete.push(line.component_pn);
    });
    if (incomplete.length) fail('INCOMPLETE', 'Some lines are still short', { pns: incomplete.slice(0, 8) });
    if (shortages.length && !ackShortage) return { needs_ack: true, shortages: shortages };
    var before = clone(mo);
    mo.status = 'built';
    mo.built_at = nowIso();
    mo.updated_at = mo.built_at;
    if (!mo.picking_started_at) mo.picking_started_at = mo.built_at;
    lines.forEach(function (line) {
      if (num(line.qty_picked) <= 0) return;
      addMovement(state, user, {
        material: line.component_pn,
        description: line.description,
        num_boxes: '1',
        qty: line.qty_picked,
        location_from: line.bin_no || 'SHORTAGE',
        location_to: 'KIT-BUILD',
        mo_id: mo.id,
        comments: 'Pick for ' + mo.pick_list_no
      });
    });
    audit(state, user, 'build_complete', 'mos', mo.id, before, { status: mo.status, shortages: shortages });
    return { mo: clone(mo), shortages: shortages };
  }

  function checkpointContext(state, mo, field) {
    var view = sortedView(linesFor(state, mo.id), mo.build_qty);
    var plan = decorateLines(state, mo, view.lines);
    return { view: view, plan: plan, summary: summaryFor(view.lines, field, plan.ids) };
  }

  function scanCheckpoint(state, user, input) {
    input = input || {};
    var stage = input.stage === 'cp2' ? 'cp2' : 'cp1';
    if (stage === 'cp1') need(user, ['admin', 'supervisor', 'checker']);
    else need(user, ['admin', 'supervisor', 'mpchecker']);
    var mo = mustMo(state, user, input.moId);
    if (stage === 'cp1') needStatus(mo, ['built', 'on_hold_cp1']);
    else needStatus(mo, ['checked', 'on_hold_cp2']);
    var pn = normPn(input.pn);
    var lot = normPn(input.lot);
    if (!pn) fail('BAD_INPUT', 'Scan a part number');
    var field = stage === 'cp1' ? 'qty_cp1' : 'qty_cp2';
    var ctx = checkpointContext(state, mo, field);
    var matches = linesFor(state, mo.id).filter(function (l) { return normPn(l.component_pn) === pn; });
    var hasQty = input.qty != null && String(input.qty) !== '';
    if (!matches.length) {
      var badEarly = addScan(state, user, { mo_id: mo.id, stage: stage, pn: pn, lot: lot, qty: 0, result: 'wrong_pn', note: noteBits('', stage, 'kind:blocked') });
      audit(state, user, 'scan_wrong', 'scans', badEarly.id, null, errorDetail(user, { pn: pn, bin: '', step: stage, mo_id: mo.id }));
      return { result: 'wrong_pn', pn: pn, summary: ctx.summary };
    }
    var line = null;
    for (var i = 0; i < matches.length; i++) {
      if (num(matches[i][field]) < num(matches[i].total_qty)) { line = matches[i]; break; }
    }
    if (!line) line = matches[0];
    var shown = null;
    ctx.view.lines.forEach(function (l) { if (l.id === line.id) shown = l; });
    var rule = shown ? shown.scan_rule : 'REQUIRED_LINE';
    var suggested = Math.max(0, num(line.total_qty) - num(line[field]));
    if (!hasQty) {
      return { result: 'need_qty', pn: pn, rule: rule, suggested_qty: suggested, in_check: !!(shown && shown.in_check), summary: ctx.summary };
    }
    var qty = num(input.qty);
    wholeQty(qty, 1, 99999);
    var before = clone(line);
    line[field] = String(num(line[field]) + qty);
    mo.updated_at = nowIso();
    var result = num(line[field]) > num(line.total_qty) ? 'extra' : 'ok';
    var bin = shown ? shown.bin_no : line.bin_no;
    addScan(state, user, { mo_id: mo.id, line_id: line.id, stage: stage, pn: pn, lot: lot, qty: qty, result: result, note: noteBits(bin, stage) });
    audit(state, user, 'scan_' + stage, 'mo_lines', line.id, before, line);
    if (rule !== 'REQUIRED_PACKAGE' && qty !== suggested) {
      var corr = addScan(state, user, { mo_id: mo.id, line_id: line.id, stage: stage, pn: pn, qty: qty, result: 'qty_correction', note: noteBits(bin, stage, 'suggested:' + suggested) });
      audit(state, user, 'qty_correction', 'scans', corr.id, null, errorDetail(user, { pn: pn, bin: normBin(bin), step: stage, suggested: suggested, qty: qty }));
    }
    if (result === 'extra') {
      audit(state, user, 'scan_extra', 'scans', line.id, null, errorDetail(user, { pn: pn, bin: normBin(bin), step: stage, qty: qty }));
    }
    var again = checkpointContext(state, mo, field);
    return { result: result, pn: pn, qty: qty, rule: rule, summary: again.summary };
  }

  function setCheckpoint(state, user, input) {
    input = input || {};
    var stage = input.stage === 'cp2' ? 'cp2' : 'cp1';
    if (stage === 'cp1') need(user, ['admin', 'supervisor', 'checker']);
    else need(user, ['admin', 'supervisor', 'mpchecker']);
    var mo = mustMo(state, user, input.moId);
    if (stage === 'cp1') needStatus(mo, ['built', 'on_hold_cp1']);
    else needStatus(mo, ['checked', 'on_hold_cp2']);
    var field = stage === 'cp1' ? 'qty_cp1' : 'qty_cp2';
    var ctx = checkpointContext(state, mo, field);
    var summary = ctx.summary;
    var before = clone(mo);
    if (input.decision === 'ok') {
      if (summary.missing || summary.extra) fail('HAS_DISCREPANCY', 'Fix the differences or put the kit on hold', summary);
      if (stage === 'cp1') { mo.status = 'checked'; mo.checked_at = nowIso(); }
      else { mo.status = 'mp_verified'; mo.mp_verified_at = nowIso(); }
      mo.hold_reason = '';
      mo.hold_checkpoint = '';
      mo.updated_at = nowIso();
      audit(state, user, stage === 'cp1' ? 'checkpoint_ok' : 'mp_ok', 'mos', mo.id, before, mo);
      return { mo: clone(mo), summary: summary };
    }
    var code = s(input.reason);
    if (['missing', 'extra', 'damaged', 'qty', 'other'].indexOf(code) === -1) fail('BAD_INPUT', 'Choose a reason');
    var note = s(input.note).slice(0, 300);
    if (code === 'other' && note.length < 3) fail('BAD_INPUT', 'Type a short reason');
    mo.status = stage === 'cp1' ? 'on_hold_cp1' : 'on_hold_cp2';
    mo.hold_checkpoint = stage;
    mo.hold_reason = code + (note ? '|' + note : '');
    mo.updated_at = nowIso();
    var diffs = [];
    ctx.view.lines.forEach(function (line) {
      if (!line.in_check) return;
      var have = num(line[field]);
      var needQty = num(line.total_qty);
      if (have === needQty) return;
      var kind = have < needQty ? 'missing' : 'extra';
      var row = addScan(state, user, {
        mo_id: mo.id, line_id: line.id, stage: stage, pn: line.component_pn, qty: have,
        result: 'discrepancy', note: noteBits(line.bin_no, stage, 'kind:' + kind)
      });
      diffs.push({ pn: line.component_pn, bin: normBin(line.bin_no), step: stage, kind: kind });
      audit(state, user, 'checkpoint_discrepancy', 'scans', row.id, null, errorDetail(user, diffs[diffs.length - 1]));
    });
    audit(state, user, 'hold', 'mos', mo.id, before, { status: mo.status, reason: mo.hold_reason, discrepancies: diffs });
    return { mo: clone(mo), summary: summary };
  }

  function releaseHold(state, user, input) {
    need(user, ['admin', 'supervisor']);
    input = input || {};
    var mo = mustMo(state, user, input.moId);
    var how = input.how === 'back' ? 'back' : 'forward';
    var before = clone(mo);
    if (mo.status === 'on_hold_cp1') {
      mo.status = how === 'back' ? 'picking' : 'checked';
      if (how === 'forward') mo.checked_at = nowIso();
    } else if (mo.status === 'on_hold_cp2') {
      mo.status = how === 'back' ? 'checked' : 'mp_verified';
      if (how === 'forward') mo.mp_verified_at = nowIso();
    } else fail('CONFLICT', 'This order is not on hold');
    mo.hold_reason = '';
    mo.hold_checkpoint = '';
    mo.updated_at = nowIso();
    audit(state, user, 'release_hold', 'mos', mo.id, before, { status: mo.status, how: how, note: s(input.note).slice(0, 300) });
    return { mo: clone(mo) };
  }

  function deliver(state, user, moId) {
    need(user, ['admin', 'supervisor']);
    var mo = mustMo(state, user, moId);
    needStatus(mo, ['checked', 'mp_verified']);
    var before = clone(mo);
    mo.status = 'delivered';
    mo.delivered_at = nowIso();
    mo.updated_at = mo.delivered_at;
    addMovement(state, user, {
      material: mo.fg_pn,
      description: mo.model_rack,
      num_boxes: '1',
      qty: mo.build_qty,
      location_from: 'CHECKPOINT-2',
      location_to: 'PRODUCTION-P1',
      mo_id: mo.id,
      comments: 'Delivered to production ' + mo.pick_list_no
    });
    audit(state, user, 'deliver', 'mos', mo.id, before, mo);
    return { mo: clone(mo) };
  }

  function requestOverride(state, user, input) {
    need(user, ['admin', 'supervisor', 'operator']);
    input = input || {};
    var mo = mustMo(state, user, input.moId);
    assertAssignedOperator(user, mo);
    if (mo.status === 'delivered') fail('CONFLICT', 'This kit is already delivered');
    var line = null;
    linesFor(state, mo.id).forEach(function (l) { if (l.id === input.lineId) line = l; });
    if (!line) fail('NOT_FOUND', 'Line not found');
    var qty = num(input.qty);
    wholeQty(qty, 0, 99999);
    var reason = s(input.reason);
    if (reason.length < 3) fail('BAD_INPUT', 'A reason is required');
    var pending = state.scans.some(function (sc) {
      return sc.line_id === line.id && sc.stage === 'override' && sc.result === 'pending';
    });
    if (pending) fail('CONFLICT', 'A correction is already waiting');
    if (user.role === 'supervisor' || user.role === 'admin') {
      var before = clone(line);
      line.qty_picked = String(qty);
      mo.updated_at = nowIso();
      var applied = addScan(state, user, { mo_id: mo.id, line_id: line.id, stage: 'override', pn: line.component_pn, qty: qty, result: 'approved', note: reason });
      audit(state, user, 'override_apply', 'mo_lines', line.id, before, { qty_picked: line.qty_picked, reason: reason, scan_id: applied.id });
      return { applied: true, line: clone(line) };
    }
    var scan = addScan(state, user, { mo_id: mo.id, line_id: line.id, stage: 'override', pn: line.component_pn, qty: qty, result: 'pending', note: reason });
    audit(state, user, 'override_request', 'scans', scan.id, null, scan);
    return { applied: false, pending: true, scan: clone(scan) };
  }

  function decideOverride(state, user, input) {
    need(user, ['admin', 'supervisor']);
    input = input || {};
    var scan = null;
    state.scans.forEach(function (sc) { if (sc.id === input.scanId) scan = sc; });
    if (!scan || scan.stage !== 'override') fail('NOT_FOUND', 'Request not found');
    if (scan.result !== 'pending') fail('CONFLICT', 'This request is already closed');
    if (input.decision === 'reject') {
      var beforeScan = clone(scan);
      scan.result = 'rejected';
      if (s(input.note)) scan.note = (scan.note + ' | ' + s(input.note)).slice(0, 300);
      audit(state, user, 'override_reject', 'scans', scan.id, beforeScan, scan);
      return { scan: clone(scan) };
    }
    var line = null;
    state.mo_lines.forEach(function (l) { if (l.id === scan.line_id) line = l; });
    if (!line) fail('NOT_FOUND', 'Line not found');
    var beforeLine = clone(line);
    line.qty_picked = String(num(scan.qty));
    scan.result = 'approved';
    state.mos.forEach(function (m) { if (m.id === scan.mo_id) m.updated_at = nowIso(); });
    audit(state, user, 'override_approve', 'mo_lines', line.id, beforeLine, { qty_picked: line.qty_picked, scan_id: scan.id });
    return { scan: clone(scan), line: clone(line) };
  }

  function createReturn(state, user, input) {
    need(user, ['admin', 'supervisor', 'operator']);
    input = input || {};
    var type = input.type === 'damaged' ? 'damaged' : 'excess';
    var mo = null;
    if (input.moId) {
      mo = mustMo(state, user, input.moId);
      assertAssignedOperator(user, mo);
    } else if (user.role === 'operator') fail('BAD_INPUT', 'Choose the order');
    var pn = normPn(input.pn);
    var qty = num(input.qty);
    var reason = s(input.reason);
    var details = s(input.details).slice(0, 500);
    if (!pn) fail('BAD_INPUT', 'Scan the part');
    wholeQty(qty, 1, 99999);
    var reasons = type === 'damaged' ? ['broken', 'defective', 'dirty', 'other'] : ['extra', 'wrong_kit', 'canceled', 'other'];
    if (reasons.indexOf(reason) === -1) fail('BAD_INPUT', 'Choose a reason');
    if (details.length < 3) fail('BAD_INPUT', 'Type a short description');
    var partDesc = s(input.part_description).slice(0, 200);
    var onMo = false;
    if (mo) {
      linesFor(state, mo.id).forEach(function (l) {
        if (normPn(l.component_pn) === pn) {
          onMo = true;
          if (!partDesc) partDesc = l.description;
        }
      });
    }
    var row = {
      id: uid('ret'),
      mo_id: mo ? mo.id : '',
      type: type,
      pn: pn,
      part_description: partDesc,
      qty: String(qty),
      reason: reason,
      details: details,
      status: type === 'damaged' ? 'pending' : 'recorded',
      location_to: type === 'damaged' ? 'DAMAGED-CAGE' : 'STOCK',
      requested_by: user.email,
      approved_by: '',
      decided_at: '',
      decision_note: '',
      created_at: nowIso()
    };
    state.returns.push(row);
    audit(state, user, 'return_create', 'returns', row.id, null, row);
    var movement = null;
    if (type === 'excess') {
      movement = addMovement(state, user, {
        material: pn,
        description: partDesc,
        num_boxes: '1',
        qty: String(qty),
        location_from: 'KIT-BUILD',
        location_to: 'STOCK',
        mo_id: mo ? mo.id : '',
        comments: 'Excess return ' + reason
      });
    }
    return { return_row: clone(row), movement: movement ? clone(movement) : null, on_mo: onMo };
  }

  function decideReturn(state, user, input) {
    need(user, ['admin', 'supervisor']);
    input = input || {};
    var row = null;
    state.returns.forEach(function (r) { if (r.id === input.id) row = r; });
    if (!row) fail('NOT_FOUND', 'Return not found');
    if (row.status !== 'pending') fail('CONFLICT', 'This return is already closed');
    var before = clone(row);
    row.approved_by = user.email;
    row.decided_at = nowIso();
    row.decision_note = s(input.note).slice(0, 300);
    if (input.decision !== 'approve') {
      row.status = 'rejected';
      audit(state, user, 'return_reject', 'returns', row.id, before, row);
      return { return_row: clone(row) };
    }
    row.status = 'approved';
    var movement = addMovement(state, user, {
      material: row.pn,
      description: row.part_description,
      num_boxes: '1',
      qty: row.qty,
      location_from: 'KIT-BUILD',
      location_to: 'DAMAGED-CAGE',
      mo_id: row.mo_id,
      comments: 'Damaged return approved'
    });
    audit(state, user, 'return_approve', 'returns', row.id, before, row);
    return { return_row: clone(row), movement: clone(movement) };
  }

  function listReturns(state, user) {
    need(user, ['admin', 'supervisor', 'operator']);
    var rows = state.returns.filter(function (r) {
      if (user.role === 'operator') return normEmail(r.requested_by) === normEmail(user.email);
      return true;
    });
    rows.sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
    return { returns: rows.map(clone) };
  }

  function createMovement(state, user, input) {
    need(user, ['admin', 'supervisor', 'operator']);
    input = input || {};
    var pn = normPn(input.material);
    var qty = num(input.qty);
    var from = s(input.location_from).toUpperCase();
    var to = s(input.location_to).toUpperCase();
    if (!pn) fail('BAD_INPUT', 'Scan the part');
    wholeQty(qty, 1, 99999);
    if (!from || !to) fail('BAD_INPUT', 'Choose both locations');
    if (from === to) fail('BAD_INPUT', 'From and to must be different');
    var boxes = num(input.num_boxes);
    if (boxes <= 0) boxes = 1;
    if (input.moId) {
      var mo = mustMo(state, user, input.moId);
      assertAssignedOperator(user, mo);
    } else if (user.role === 'operator') {
      /* Restock can happen before an order is open. */
    }
    var row = addMovement(state, user, {
      material: pn,
      description: s(input.description).slice(0, 200),
      num_boxes: String(Math.floor(boxes)),
      qty: String(Math.floor(qty)),
      location_from: from,
      location_to: to,
      mo_id: s(input.moId),
      comments: s(input.comments).slice(0, 300),
      checked_physically: input.checked_physically === 'yes' || input.checked_physically === true ? 'yes' : 'no'
    });
    return { movement: clone(row) };
  }

  function listMovements(state, user, filter) {
    need(user, ['admin', 'supervisor', 'sap']);
    var rows = state.movements.filter(function (m) {
      return filter === 'pending' ? m.updated_sap !== 'yes' : true;
    });
    rows.sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
    return { movements: rows.map(clone) };
  }

  function updateMovement(state, user, input) {
    input = input || {};
    var patch = input.patch || {};
    var touchesSap = patch.updated_sap != null;
    var touchesOther = patch.checked_physically != null || patch.comments != null;
    if (!touchesSap && !touchesOther) fail('BAD_INPUT', 'Nothing to update');
    if (touchesSap) need(user, ['admin', 'sap']);
    if (touchesOther) need(user, ['admin', 'supervisor', 'sap']);
    var row = null;
    state.movements.forEach(function (m) { if (m.id === input.id) row = m; });
    if (!row) fail('NOT_FOUND', 'Movement not found');
    var before = clone(row);
    if (touchesSap) row.updated_sap = (patch.updated_sap === 'yes' || patch.updated_sap === true) ? 'yes' : 'no';
    if (patch.checked_physically != null) {
      row.checked_physically = (patch.checked_physically === 'yes' || patch.checked_physically === true) ? 'yes' : 'no';
      row.checked_by = row.checked_physically === 'yes' ? (user.name || user.email) : '';
      row.checked_date = row.checked_physically === 'yes' ? chicagoDay(null, 0) : '';
    }
    if (patch.comments != null) row.comments = s(patch.comments).slice(0, 300);
    audit(state, user, 'movement_update', 'movements', row.id, before, row);
    return { movement: clone(row) };
  }

  function markAllSap(state, user) {
    need(user, ['admin', 'sap']);
    var ids = [];
    state.movements.forEach(function (m) {
      if (m.updated_sap !== 'yes') {
        m.updated_sap = 'yes';
        ids.push(m.id);
      }
    });
    audit(state, user, 'sap_mark_all', 'movements', '', null, { updated: ids.length });
    return { updated: ids.length };
  }

  function dashboard(state, user) {
    need(user, ['admin', 'supervisor']);
    var byStatus = {};
    STATUSES.forEach(function (st) { byStatus[st] = 0; });
    var holds = [];
    var times = [];
    state.mos.forEach(function (mo) {
      byStatus[mo.status] = (byStatus[mo.status] || 0) + 1;
      if (mo.status === 'on_hold_cp1' || mo.status === 'on_hold_cp2') {
        holds.push({ id: mo.id, pick_list_no: mo.pick_list_no, status: mo.status, hold_reason: mo.hold_reason, model_rack: mo.model_rack });
      }
      var minutes = null;
      if (mo.created_at && mo.delivered_at) minutes = Math.round((new Date(mo.delivered_at) - new Date(mo.created_at)) / 60000);
      times.push({ id: mo.id, pick_list_no: mo.pick_list_no, model_rack: mo.model_rack, status: mo.status, minutes: minutes, created_at: mo.created_at, delivered_at: mo.delivered_at });
    });
    var today = chicagoDay(null, 0);
    var wrongToday = 0;
    var extraToday = 0;
    state.scans.forEach(function (sc) {
      if (chicagoDay(sc.created_at, 0) !== today) return;
      if (sc.result === 'wrong_pn') wrongToday++;
      if (sc.result === 'extra') extraToday++;
    });
    var holdsToday = 0;
    state.audit_log.forEach(function (a) {
      if (a.action === 'hold' && chicagoDay(a.created_at, 0) === today) holdsToday++;
    });
    var returnsToday = state.returns.filter(function (r) { return chicagoDay(r.created_at, 0) === today; }).length;
    var shortages = [];
    state.mo_lines.forEach(function (line) {
      if (!isShortage(line.bin_no)) return;
      var mo = null;
      state.mos.forEach(function (m) { if (m.id === line.mo_id) mo = m; });
      shortages.push({ mo_id: line.mo_id, pick_list_no: mo ? mo.pick_list_no : '', pn: line.component_pn, description: line.description, total_qty: line.total_qty, status: mo ? mo.status : '' });
    });
    var cutoff = Date.now() - 7 * 86400000;
    var byPn = {};
    var byBin = {};
    (state.scans || []).forEach(function (sc) {
      if (['wrong_pn', 'qty_correction', 'extra', 'discrepancy'].indexOf(sc.result) === -1) return;
      var t = new Date(sc.created_at).getTime();
      if (isNaN(t) || t < cutoff) return;
      var pn = normPn(sc.pn) || '—';
      byPn[pn] = (byPn[pn] || 0) + 1;
      var binMatch = String(sc.note || '').match(/bin:([^;]*)/);
      var bin = binMatch ? normBin(binMatch[1]) : '';
      if (bin) byBin[bin] = (byBin[bin] || 0) + 1;
    });
    function topOf(map) {
      return Object.keys(map).map(function (key) { return { key: key, count: map[key] }; })
        .sort(function (a, b) { return b.count - a.count || (a.key < b.key ? -1 : 1); })
        .slice(0, 5);
    }
    return {
      by_status: byStatus,
      holds: holds,
      times: times,
      shortages: shortages,
      discrepancies_today: wrongToday + extraToday + holdsToday + returnsToday,
      wrong_today: wrongToday,
      extra_today: extraToday,
      holds_today: holdsToday,
      returns_today: returnsToday,
      top_parts: topOf(byPn),
      top_bins: topOf(byBin)
    };
  }

  function listAudit(state, user) {
    need(user, ['admin', 'supervisor']);
    var rows = state.audit_log.slice().sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
    return { audit: rows.slice(0, 200).map(clone) };
  }

  function searchScans(state, user, query) {
    need(user, ['supervisor', 'checker']);
    var q = normPn(query);
    if (!q) return { scans: [] };
    var mos = {};
    var names = {};
    state.mos.forEach(function (mo) { mos[mo.id] = mo; });
    state.users.forEach(function (person) { names[normEmail(person.email)] = person.name || person.email; });
    var rows = state.scans.filter(function (scan) {
      var pn = normPn(scan.pn);
      var lot = normPn(scan.lot);
      return pn.indexOf(q) !== -1 || (lot && lot.indexOf(q) !== -1);
    });
    rows.sort(function (a, b) { return String(a.created_at) < String(b.created_at) ? 1 : -1; });
    return {
      scans: rows.slice(0, 50).map(function (scan) {
        var mo = mos[scan.mo_id] || {};
        var kit = mo.pick_list_no || '';
        var moNo = mo.mo_no || '';
        return {
          pn: scan.pn || '',
          lot: scan.lot || '',
          qty: scan.qty == null ? '' : String(scan.qty),
          kit: kit && moNo ? kit + ' · ' + moNo : (kit || moNo || scan.mo_id || ''),
          step: scan.stage || '',
          who: names[normEmail(scan.user_email)] || scan.user_email || '',
          when: scan.created_at || ''
        };
      })
    };
  }

  function recordLogin(state, email, ok, role) {
    audit(state, { email: email || '' }, ok ? 'login' : 'login_failed', 'users', email || '', null, { email: email || '', role: role || '' });
  }

  function resetDemo(state, user, seed, confirmWord) {
    need(user, ['admin']);
    if (confirmWord !== 'RESET') fail('BAD_INPUT', 'Type RESET to confirm');
    if (!seed || !seed.users || !seed.mos || !seed.mo_lines || !seed.locations) fail('BAD_INPUT', 'Sample data is missing');
    ['users', 'mos', 'mo_lines', 'scans', 'movements', 'returns', 'audit_log', 'locations', 'scan_rules'].forEach(function (k) {
      state[k] = clone(seed[k] || []);
    });
    audit(state, user, 'reset_demo', 'state', '', null, { reset: true });
    return { reset: true };
  }

  var LINE_ALIASES = {
    component_pn: ['component pn', 'component', 'pn', 'part', 'part number', 'material'],
    hp_pn: ['hp pn', 'hppn', 'hp part'],
    description: ['description', 'desc'],
    pn_grp: ['pn grp', 'pn group', 'group', 'grp'],
    qty_per: ['qty per unit', 'qty per', 'quantity per unit', 'qty/unit'],
    total_qty: ['total qty', 'total quantity', 'total'],
    bin_no: ['bin no', 'bin', 'location', 'loc'],
    warehouse: ['wh', 'warehouse']
  };
  var META = {
    'pick list no': 'pick_list_no',
    'pick list': 'pick_list_no',
    'picklist': 'pick_list_no',
    'mo no': 'mo_no',
    'mo': 'mo_no',
    'mo alt': 'mo_alt',
    'fg pn': 'fg_pn',
    'fg': 'fg_pn',
    'finished good': 'fg_pn',
    'finished good pn': 'fg_pn',
    'model rack': 'model_rack',
    'model': 'model_rack',
    'kit type': 'kit_type',
    'kit': 'kit_type',
    'build date': 'build_date',
    'build qty': 'build_qty',
    'build quantity': 'build_qty',
    'assigned to': 'assigned_to'
  };

  function normHeader(h) {
    return s(h).toLowerCase().replace(/\./g, '').replace(/_/g, ' ').replace(/\s+/g, ' ');
  }

  function detectSep(text) {
    var line = String(text || '').split(/\r?\n/).filter(function (l) { return l.trim(); })[0] || '';
    var commas = (line.match(/,/g) || []).length;
    var semis = (line.match(/;/g) || []).length;
    return semis > commas ? ';' : ',';
  }

  function parseCsv(text, sep) {
    var rows = [];
    var row = [];
    var cell = '';
    var q = false;
    var src = String(text || '').replace(/^\uFEFF/, '');
    for (var i = 0; i < src.length; i++) {
      var c = src.charAt(i);
      if (q) {
        if (c === '"') {
          if (src.charAt(i + 1) === '"') { cell += '"'; i++; }
          else q = false;
        } else cell += c;
      } else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell.length || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return s(x) !== ''; }); });
  }

  function parseMoCsv(text) {
    var sep = detectSep(text);
    var rows = parseCsv(text, sep);
    if (!rows.length) fail('BAD_INPUT', 'The file is empty');
    var meta = {};
    var headerIdx = -1;
    var i;
    for (i = 0; i < rows.length; i++) {
      var cells = rows[i].map(function (c) { return s(c); });
      var norms = cells.map(normHeader);
      var isHeader = norms.some(function (n) { return LINE_ALIASES.component_pn.indexOf(n) !== -1; });
      if (isHeader) { headerIdx = i; break; }
      if (META[norms[0]]) meta[META[norms[0]]] = cells.length > 2 ? cells.slice(1).join(', ') : (cells[1] || '');
    }
    if (headerIdx === -1) fail('BAD_INPUT', 'Could not find the part table. Include a Component column.');
    var headers = rows[headerIdx].map(normHeader);
    function col(name) {
      var aliases = LINE_ALIASES[name];
      for (var c = 0; c < headers.length; c++) if (aliases.indexOf(headers[c]) !== -1) return c;
      return -1;
    }
    var idx = {};
    Object.keys(LINE_ALIASES).forEach(function (name) { idx[name] = col(name); });
    var lines = [];
    var skipped = 0;
    for (i = headerIdx + 1; i < rows.length; i++) {
      var r = rows[i];
      function cell(n) { return n < 0 || r[n] == null ? '' : s(r[n]); }
      var pn = cell(idx.component_pn);
      if (!pn) { skipped++; continue; }
      lines.push({
        line_no: String(lines.length + 1),
        component_pn: pn,
        hp_pn: cell(idx.hp_pn),
        description: cell(idx.description),
        pn_grp: cell(idx.pn_grp),
        qty_per: cell(idx.qty_per),
        total_qty: cell(idx.total_qty),
        bin_no: cell(idx.bin_no),
        warehouse: cell(idx.warehouse)
      });
    }
    return { header: meta, lines: lines, skipped: skipped };
  }

  return {
    ROLES: ROLES,
    STATUSES: STATUSES,
    clone: clone,
    normPn: normPn,
    normEmail: normEmail,
    isShortage: isShortage,
    parseMoCsv: parseMoCsv,
    analyze: analyze,
    publicUser: publicUser,
    findUser: findUser,
    recordLogin: recordLogin,
    listUsers: listUsers,
    listOperators: listOperators,
    saveUser: saveUser,
    setLanguage: setLanguage,
    listLocations: listLocations,
    saveLocation: saveLocation,
    listMos: listMos,
    getMo: getMo,
    createMo: createMo,
    createFromSeed: createFromSeed,
    assignMo: assignMo,
    scanPick: scanPick,
    confirmLine: confirmLine,
    findKit: findKit,
    listScanRules: listScanRules,
    saveScanRule: saveScanRule,
    demoFill: demoFill,
    completeBuild: completeBuild,
    scanCheckpoint: scanCheckpoint,
    setCheckpoint: setCheckpoint,
    releaseHold: releaseHold,
    deliver: deliver,
    requestOverride: requestOverride,
    decideOverride: decideOverride,
    listReturns: listReturns,
    createReturn: createReturn,
    decideReturn: decideReturn,
    listMovements: listMovements,
    createMovement: createMovement,
    updateMovement: updateMovement,
    markAllSap: markAllSap,
    dashboard: dashboard,
    listAudit: listAudit,
    searchScans: searchScans,
    resetDemo: resetDemo
  };
})();
