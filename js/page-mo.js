/* Load an order and review the warnings. */
(function () {
  function guard(res) {
    if (res && res.error === 'SESSION') {
      Api.logout();
      location.hash = '#/login';
      return true;
    }
    return false;
  }

  Pages.mos = async function () {
    var res = await Api.listMos();
    if (guard(res)) return '';
    if (!res.ok) return '<div class="card badbox"><p>' + App.esc(App.errText(res)) + '</p></div>';
    App.noteLocal(res);
    var cards = res.mos.map(function (mo) {
      return '<a class="card" href="#/mos/' + App.esc(mo.id) + '"><strong>' + App.esc(mo.pick_list_no) + '</strong> ' +
        App.statusChip(mo.status) +
        '<p>' + App.esc(mo.model_rack) + '</p>' +
        '<p class="muted">' + App.esc(mo.mo_no) + ' · ' + App.esc(I18n.t('mo.kit.' + mo.kit_type)) +
        ' · ' + App.esc(I18n.t('mo.progress', mo.progress)) + '</p></a>';
    }).join('');
    if (!cards) cards = '<div class="card"><p>' + App.esc(I18n.t('mo.empty')) + '</p></div>';
    return '<h1>' + App.esc(I18n.t('mo.listTitle')) + '</h1>' +
      (App.getNotice() ? '<div class="card warnbox"><p>' + App.esc(App.getNotice()) + '</p></div>' : '') +
      '<div class="stack">' + cards + '</div>';
  };

  Pages.load = async function (r, user) {
    if (user.role !== 'admin' && user.role !== 'supervisor') return App.forbidden();
    return '<h1>' + App.esc(I18n.t('mo.loadTitle')) + '</h1>' +
      (App.getNotice() ? '<div class="card warnbox"><p>' + App.esc(App.getNotice()) + '</p></div>' : '') +
      '<div class="stack">' +
      '<button type="button" class="primary" data-act="seed" data-which="rack">' + App.esc(I18n.t('mo.seedRack')) + '</button>' +
      '<button type="button" data-act="seed" data-which="server">' + App.esc(I18n.t('mo.seedServer')) + '</button>' +
      '</div>' +
      '<form class="card stack" data-form="upload"><h2>' + App.esc(I18n.t('mo.upload')) + '</h2>' +
      '<input name="file" type="file" accept=".csv,text/csv">' +
      '<button class="primary" type="submit">' + App.esc(I18n.t('mo.uploadBtn')) + '</button></form>' +
      '<form class="card stack" data-form="paste"><h2>' + App.esc(I18n.t('mo.paste')) + '</h2>' +
      '<textarea name="csv" placeholder="pick_list_no,PULK6DEMO0001"></textarea>' +
      '<button type="submit">' + App.esc(I18n.t('mo.pasteBtn')) + '</button></form>';
  };

  Pages.mo = async function (r, user) {
    var res = await Api.getMo(r.parts[1]);
    if (guard(res)) return '';
    if (!res.ok) return '<div class="card badbox"><p>' + App.esc(App.errText(res)) + '</p></div>';
    App.noteLocal(res);
    var mo = res.mo;
    var warn = warningBlock(res.warnings);
    var lines = res.lines.map(function (line) {
      return '<div class="line"><div class="bin">' + App.esc(line.bin_no || '—') + '</div><div><div class="mono">' +
        App.esc(line.component_pn) + '</div><div>' + App.esc(line.description) + '</div>' +
        App.flagBadges(line.flags) +
        '<div class="tiny">' + App.esc(I18n.t('mo.qtyLine', { per: line.qty_per, total: line.total_qty, wh: line.warehouse || '—' })) +
        (line.hp_pn ? ' · HP ' + App.esc(line.hp_pn) : '') + '</div></div></div>';
    }).join('');
    var assign = '';
    if (user.role === 'admin' || user.role === 'supervisor') {
      var ops = await Api.listOperators();
      var options = '<option value="">' + App.esc(I18n.t('mo.unassigned')) + '</option>';
      if (ops.ok) {
        options += ops.users.map(function (op) {
          var sel = op.email === mo.assigned_to ? ' selected' : '';
          return '<option value="' + App.esc(op.email) + '"' + sel + '>' + App.esc(op.name) + '</option>';
        }).join('');
      }
      assign = '<form class="card stack" data-form="assign"><h2>' + App.esc(I18n.t('mo.assign')) + '</h2>' +
        '<input type="hidden" name="moId" value="' + App.esc(mo.id) + '">' +
        '<select name="email">' + options + '</select>' +
        '<button type="submit">' + App.esc(I18n.t('mo.assignSave')) + '</button></form>';
    }
    var pickLink = '';
    if (['admin', 'supervisor', 'operator'].indexOf(user.role) !== -1 && ['created', 'picking', 'on_hold_cp1'].indexOf(mo.status) !== -1 && Pages.pick) {
      pickLink = '<a class="biglink" href="#/pick/' + App.esc(mo.id) + '">' + App.esc(I18n.t('pick.open')) + '</a>';
    }
    if (Pages.cp && ['built', 'on_hold_cp1'].indexOf(mo.status) !== -1 && ['admin', 'supervisor', 'checker'].indexOf(user.role) !== -1) {
      pickLink += '<a class="biglink" href="#/cp/1/' + App.esc(mo.id) + '">' + App.esc(I18n.t('home.cp1')) + '</a>';
    }
    if (Pages.cp && ['checked', 'on_hold_cp2'].indexOf(mo.status) !== -1 && ['admin', 'supervisor', 'mpchecker'].indexOf(user.role) !== -1) {
      pickLink += '<a class="biglink" href="#/cp/2/' + App.esc(mo.id) + '">' + App.esc(I18n.t('home.cp2')) + '</a>';
    }
    if (['admin', 'supervisor'].indexOf(user.role) !== -1 && (mo.status === 'on_hold_cp1' || mo.status === 'on_hold_cp2')) {
      pickLink += '<button type="button" class="good" data-act="release" data-id="' + App.esc(mo.id) + '" data-how="forward">' + App.esc(I18n.t('cp.release')) + '</button>';
      pickLink += '<button type="button" data-act="release" data-id="' + App.esc(mo.id) + '" data-how="back">' + App.esc(I18n.t('cp.sendBack')) + '</button>';
    }
    if (['admin', 'supervisor'].indexOf(user.role) !== -1 && (mo.status === 'checked' || mo.status === 'mp_verified')) {
      pickLink += '<button type="button" class="good" data-act="deliver" data-id="' + App.esc(mo.id) + '">' + App.esc(I18n.t('cp.deliver')) + '</button>';
    }
    var overrides = '';
    if (['admin', 'supervisor'].indexOf(user.role) !== -1 && res.overrides && res.overrides.length) {
      overrides = '<h2>' + App.esc(I18n.t('cp.fixes')) + '</h2>' + res.overrides.map(function (row) {
        return '<div class="card warnbox"><p class="mono">' + App.esc(row.pn) + '</p><p>' + App.esc(I18n.t('cp.fixQty', { qty: row.qty })) + ' · ' + App.esc(row.note) + '</p>' +
          '<button type="button" class="good" data-act="override-do" data-id="' + App.esc(row.id) + '" data-decision="approve">' + App.esc(I18n.t('cp.approve')) + '</button>' +
          '<button type="button" class="bad" data-act="override-do" data-id="' + App.esc(row.id) + '" data-decision="reject">' + App.esc(I18n.t('cp.reject')) + '</button></div>';
      }).join('');
    }
    var hold = mo.hold_reason ? '<div class="card badbox"><p><strong>' + App.esc(I18n.t('mo.onHold')) + '</strong> ' +
      App.esc(holdText(mo.hold_reason)) + '</p></div>' : '';
    return '<h1>' + App.esc(mo.pick_list_no) + '</h1>' + App.statusChip(mo.status) + hold +
      (App.getNotice() ? '<div class="card warnbox"><p>' + App.esc(App.getNotice()) + '</p></div>' : '') +
      '<div class="card kvs">' +
      kv(I18n.t('mo.moNo'), mo.mo_no + (mo.mo_alt ? ', ' + mo.mo_alt : '')) +
      kv(I18n.t('mo.fg'), mo.fg_pn) +
      kv(I18n.t('mo.model'), mo.model_rack) +
      kv(I18n.t('mo.kitLabel'), I18n.t('mo.kit.' + mo.kit_type)) +
      kv(I18n.t('mo.build'), mo.build_date + ' · ' + mo.build_qty) +
      kv(I18n.t('mo.progressLabel'), I18n.t('mo.progress', res.progress)) +
      '</div>' + pickLink + overrides + warn + assign + ruleForm(user, res.lines) +
      '<h2>' + App.esc(I18n.t('mo.lines')) + '</h2><div class="card">' + lines + '</div>';
  };

  function ruleForm(user, lines) {
    if (['admin', 'supervisor'].indexOf(user.role) === -1) return '';
    var seen = {};
    var options = (lines || []).filter(function (line) {
      if (seen[line.component_pn]) return false;
      seen[line.component_pn] = true;
      return true;
    }).map(function (line) {
      return '<option value="' + App.esc(line.component_pn) + '">' + App.esc(line.component_pn + ' · ' + (line.scan_rule || '')) + '</option>';
    }).join('');
    return '<form class="card stack" data-form="scan-rule"><h2>' + App.esc(I18n.t('rule.title')) + '</h2><p class="muted">' +
      App.esc(I18n.t('rule.help')) + '</p><select name="pn">' + options + '</select>' +
      '<select name="rule"><option>REQUIRED_PACKAGE</option><option>REQUIRED_LINE</option><option>CONFIRM_ONLY</option></select>' +
      '<input name="reason" type="text" placeholder="' + App.esc(I18n.t('rule.reason')) + '">' +
      '<p class="tiny">' + App.esc(I18n.t('rule.forced')) + '</p>' +
      '<button type="submit">' + App.esc(I18n.t('rule.save')) + '</button></form>';
  }

  function kv(label, value) {
    return '<b>' + App.esc(label) + '</b><span>' + App.esc(value) + '</span>';
  }

  function holdText(raw) {
    var bits = String(raw || '').split('|');
    var label = I18n.t('reason.' + bits[0]);
    if (label === 'reason.' + bits[0]) label = bits[0];
    return bits[1] ? label + ' — ' + bits[1] : label;
  }

  function warningBlock(warnings) {
    if (!warnings || !warnings.length) {
      return '<div class="card okbox"><p>' + App.esc(I18n.t('mo.noWarnings')) + '</p></div>';
    }
    var items = warnings.map(function (w) {
      var cls = w.code === 'shortage' ? 'badbox' : 'warnbox';
      var detail = w.pn ? ' ' + w.pn : '';
      if (w.bin) detail += ' · ' + w.bin;
      if (w.pns) detail += ' · ' + w.pns.join(', ');
      if (w.code === 'qty_mismatch') detail += ' · ' + w.total + ' / ' + w.expected;
      return '<div class="card ' + cls + '"><p><strong>' + App.esc(I18n.t('flag.' + w.code)) + '</strong>' +
        App.esc(detail) + '</p><p>' + App.esc(I18n.t('warn.' + w.code)) + '</p></div>';
    }).join('');
    return '<h2>' + App.esc(I18n.t('mo.warnings')) + '</h2>' + items;
  }

  async function openCreated(res) {
    App.noteLocal(res);
    if (res.ok && res.mo) {
      App.setNotice('');
      App.go('#/mos/' + res.mo.id);
      return;
    }
    if (res.error === 'EXISTS' && res.moId) {
      App.setNotice(I18n.t('error.EXISTS'));
      App.go('#/mos/' + res.moId);
      return;
    }
    if (res.ok && res.already && res.already.length && (!res.created || !res.created.length)) {
      App.setNotice(I18n.t('error.EXISTS'));
      App.go('#/mos/' + res.already[0]);
      return;
    }
    if (res.ok && res.created && res.created.length) {
      App.setNotice('');
      App.go('#/mos/' + res.created[0]);
      return;
    }
    App.setNotice(App.errText(res));
    App.render();
  }

  Actions.seed = async function (btn) {
    var res = await Api.createFromSeed(btn.getAttribute('data-which'));
    if (guard(res)) return;
    await openCreated(res);
  };

  async function ingest(text) {
    var parsed = Api.parseMoCsv(text);
    if (!parsed.ok) {
      App.setNotice(App.errText(parsed));
      App.render();
      return;
    }
    var res = await Api.createMo(parsed.header, parsed.lines);
    if (guard(res)) return;
    await openCreated(res);
  }

  Forms.upload = async function (form) {
    var file = form.file.files && form.file.files[0];
    if (!file) { App.setNotice(I18n.t('mo.needFile')); App.render(); return; }
    var text = await file.text();
    await ingest(text);
  };

  Forms.paste = async function (form) {
    await ingest(form.csv.value);
  };

  Actions.release = async function (btn) {
    var res = await Api.releaseHold({ moId: btn.getAttribute('data-id'), how: btn.getAttribute('data-how') });
    if (res.error === 'SESSION') { Api.logout(); location.hash = '#/login'; return; }
    App.noteLocal(res);
    App.setNotice(res.ok ? I18n.t('cp.released') : App.errText(res));
    if (res.ok) Sound.ok();
    App.render();
  };
  Actions.deliver = async function (btn) {
    var res = await Api.deliver(btn.getAttribute('data-id'));
    if (res.error === 'SESSION') { Api.logout(); location.hash = '#/login'; return; }
    App.noteLocal(res);
    App.setNotice(res.ok ? I18n.t('cp.delivered') : App.errText(res));
    if (res.ok) Sound.ok();
    App.render();
  };
  Actions['override-do'] = async function (btn) {
    var res = await Api.decideOverride({ scanId: btn.getAttribute('data-id'), decision: btn.getAttribute('data-decision') });
    if (res.error === 'SESSION') { Api.logout(); location.hash = '#/login'; return; }
    App.setNotice(res.ok ? I18n.t('cp.fixDone') : App.errText(res));
    App.render();
  };
  Forms['scan-rule'] = async function (form) {
    var res = await Api.saveScanRule({ pn: form.pn.value, rule: form.rule.value, reason: form.reason.value });
    if (guard(res)) return;
    App.noteLocal(res);
    App.setNotice(res.ok ? I18n.t('rule.saved') : App.errText(res));
    if (res.ok) Sound.ok();
    App.render();
  };

  Forms.assign = async function (form) {
    var res = await Api.assignMo(form.moId.value, form.email.value);
    if (guard(res)) return;
    App.noteLocal(res);
    App.setNotice(res.ok ? I18n.t('mo.assigned') : App.errText(res));
    App.render();
  };
})();
