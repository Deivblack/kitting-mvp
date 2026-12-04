/* Pick and build. Scan the part, then scan the quantity. */
(function () {
  var flow = { moId: '', phase: 'pn', pn: '', lot: '', look: [], typed: '', askAck: false, rule: '', suggested: 0, lineId: '' };

  function reset(moId) {
    flow = { moId: moId, phase: 'pn', pn: '', lot: '', look: [], typed: '', askAck: false, rule: '', suggested: 0, lineId: '' };
  }

  function ruleBadge(rule) {
    if (!rule) return '';
    var cls = rule === 'REQUIRED_PACKAGE' ? 'red' : rule === 'CONFIRM_ONLY' ? 'green' : 'blue';
    return ' <span class="badge ' + cls + '">' + App.esc(rule) + '</span>';
  }

  function hideBlocker() {
    var el = document.getElementById('blocker');
    if (el) { el.hidden = true; el.innerHTML = ''; }
  }

  function showBlocker(pn) {
    var el = document.getElementById('blocker');
    if (!el) return;
    el.hidden = false;
    el.innerHTML = '<p>' + App.esc(I18n.t('pick.stop')) + '</p><h2>' + App.esc(I18n.t('pick.wrongTitle')) + '</h2><p>' +
      App.esc(I18n.t('pick.wrongBody')) + '</p><p class="mono">' + App.esc(pn) + '</p>' +
      '<button type="button" data-act="dismiss-blocker">' + App.esc(I18n.t('pick.dismiss')) + '</button>';
    Sound.bad();
  }

  Pages.pick = async function (r, user) {
    if (['admin', 'supervisor', 'operator'].indexOf(user.role) === -1) return App.forbidden();
    var moId = r.parts[1];
    if (flow.moId !== moId) reset(moId);
    hideBlocker();
    var res = await Api.getMo(moId);
    if (res.error === 'SESSION') { Api.logout(); location.hash = '#/login'; return ''; }
    if (!res.ok) return '<div class="card badbox"><p>' + App.esc(App.errText(res)) + '</p></div>';
    var mo = res.mo;
    var pct = res.progress.need ? Math.round(100 * res.progress.done / res.progress.need) : 0;
    var next = null;
    res.lines.forEach(function (line) {
      if (next) return;
      if (line.flags && line.flags.indexOf('shortage') !== -1) return;
      if (Number(line.qty_picked) < Number(line.total_qty)) next = line;
    });
    var phaseCard = '';
    if (flow.phase === 'confirm') {
      phaseCard = '<div class="card warnbox"><h2>' + App.esc(I18n.t('pick.lookTitle')) + '</h2><p>' +
        App.esc(I18n.t('pick.lookBody', { pn: flow.pn, others: flow.look.join(', ') })) + '</p>' +
        '<button type="button" class="warn" data-act="confirm-look">' + App.esc(I18n.t('pick.lookYes')) + '</button>' +
        '<button type="button" data-act="cancel-scan">' + App.esc(I18n.t('pick.cancel')) + '</button></div>';
    } else if (flow.phase === 'confirm_only') {
      phaseCard = '<div class="card okbox"><h2>' + App.esc(I18n.t('pick.picked')) + '</h2><p class="mono">' + App.esc(flow.pn) +
        '</p><p>' + App.esc(I18n.t('pick.confirmOnly')) + '</p>' +
        '<button type="button" class="good" data-act="picked" data-id="' + App.esc(flow.lineId) + '">' + App.esc(I18n.t('pick.picked')) + '</button>' +
        '<button type="button" data-act="cancel-scan">' + App.esc(I18n.t('pick.cancel')) + '</button></div>';
    } else if (flow.phase === 'qty') {
      var qtyTitle = flow.rule === 'REQUIRED_LINE' ? I18n.t('pick.lineQty') : I18n.t('pick.nowQty');
      phaseCard = '<div class="card okbox"><h2>' + App.esc(qtyTitle) + '</h2><p class="mono">' + App.esc(flow.pn) +
        '</p><p>' + App.esc(flow.typed || '0') + '</p>' +
        '<div class="keys">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, 'OK'].map(function (n) {
          var act = n === 'C' ? 'key-clear' : n === 'OK' ? 'key-add' : 'key';
          return '<button type="button" data-act="' + act + '" data-key="' + n + '">' + n + '</button>';
        }).join('') + '</div>' +
        '<button type="button" data-act="cancel-scan">' + App.esc(I18n.t('pick.cancel')) + '</button></div>';
    }
    var nextCard = next ? '<div class="card"><p class="muted">' + App.esc(I18n.t('pick.next')) + '</p><div class="bin">' +
      App.esc(next.bin_no) + '</div><div class="mono">' + App.esc(next.component_pn) + '</div><p>' + App.esc(next.description) +
      '</p><p>' + App.esc(next.qty_picked + ' / ' + next.total_qty) + '</p>' + App.flagBadges(next.flags) + ruleBadge(next.scan_rule) +
        (next.scan_rule === 'CONFIRM_ONLY' ? '<button type="button" class="good" data-act="picked" data-id="' + App.esc(next.id) + '">' + App.esc(I18n.t('pick.picked')) + '</button>' : '') +
        '</div>' : 
      '<div class="card okbox"><p>' + App.esc(I18n.t('pick.binsDone')) + '</p></div>';
    var rows = res.lines.map(function (line) {
      var have = Number(line.qty_picked);
      var need = Number(line.total_qty);
      var cls = line.flags && line.flags.indexOf('shortage') !== -1 ? 'badbox' : have > need ? 'badbox' : have >= need ? 'okbox' : '';
      var tap = line.scan_rule === 'CONFIRM_ONLY' && have < need
        ? '<button type="button" class="good" data-act="picked" data-id="' + App.esc(line.id) + '">' + App.esc(I18n.t('pick.picked')) + '</button>'
        : '';
      return '<div class="line ' + cls + '"><div class="bin">' + App.esc(line.bin_no || '—') + '</div><div><div class="mono">' +
        App.esc(line.component_pn) + '</div><div>' + App.esc(have + ' / ' + need) + ' · ' + App.esc(line.description) + '</div>' +
        App.flagBadges(line.flags) + ruleBadge(line.scan_rule) + tap + '</div></div>';
    }).join('');
    var build = '';
    if (res.progress.done >= res.progress.need && ['created', 'picking'].indexOf(mo.status) !== -1) {
      build = '<button type="button" class="good" data-act="build" data-ack="' + (flow.askAck ? 'yes' : 'no') + '">' +
        App.esc(flow.askAck ? I18n.t('pick.buildAck') : I18n.t('pick.build')) + '</button>';
    }
    var options = res.lines.map(function (line) {
      return '<option value="' + App.esc(line.id) + '">' + App.esc(line.bin_no + ' ' + line.component_pn) + '</option>';
    }).join('');
    return '<h1>' + App.esc(mo.pick_list_no) + '</h1>' + App.statusChip(mo.status) +
      '<p>' + App.esc(I18n.t('mo.progress', res.progress)) + '</p>' +
      '<div class="progress"><span style="width:' + pct + '%"></span></div>' +
      (App.getNotice() ? '<div class="card"><p>' + App.esc(App.getNotice()) + '</p></div>' : '') +
      nextCard + phaseCard +
      '<div class="scanbar"><label for="wedge">' + App.esc(I18n.t('scan.label')) + '</label>' +
      '<input id="wedge" type="text" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" placeholder="' + App.esc(I18n.t('scan.placeholder')) + '">' +
      '<button type="button" data-act="camera">' + App.esc(I18n.t('scan.camera')) + '</button>' +
      '<div id="cam"></div><p id="cammsg" class="tiny"></p></div>' +
      build +
      '<button type="button" data-act="demo-fill">' + App.esc(I18n.t('pick.demoFill')) + '</button>' +
      '<form class="card stack" data-form="override"><h2>' + App.esc(I18n.t('pick.fixTitle')) + '</h2><p class="muted">' + App.esc(I18n.t('pick.fixHelp')) + '</p>' +
      '<select name="lineId">' + options + '</select>' +
      '<input name="qty" type="text" inputmode="numeric" placeholder="' + App.esc(I18n.t('pick.fixQty')) + '">' +
      '<input name="reason" type="text" placeholder="' + App.esc(I18n.t('pick.fixReason')) + '">' +
      '<button type="submit">' + App.esc(I18n.t('pick.fixSend')) + '</button></form>' +
      '<h2>' + App.esc(I18n.t('mo.lines')) + '</h2><div class="card">' + rows + '</div>';
  };

  var prevAfter = Pages.afterRender;
  Pages.afterRender = function (r) {
    if (prevAfter) prevAfter(r);
    if (r.name === 'pick') Scanner.attach(onScan);
    else Scanner.stop();
  };

  async function onScan(raw) {
    Sound.unlock();
    var kind = Scanner.classify(raw);
    if (kind.type === 'empty') return;
    if (kind.type === 'lot') {
      flow.lot = kind.value;
      App.setNotice(I18n.t('pick.lotSaved', { lot: kind.value }));
      Sound.ok();
      App.render();
      return;
    }
    if (flow.phase === 'pn') {
      if (kind.type === 'qty') {
        App.setNotice(I18n.t('pick.partFirst'));
        Sound.warn();
        App.render();
        return;
      }
      var res = await Api.scanPick({ moId: flow.moId, pn: kind.value, lot: flow.lot });
      if (res.error === 'SESSION') { Api.logout(); location.hash = '#/login'; return; }
      if (!res.ok) { App.setNotice(App.errText(res)); App.render(); return; }
      if (res.result === 'wrong_pn') {
        App.setNotice('');
        await App.render();
        showBlocker(kind.value);
        return;
      }
      flow.pn = kind.value;
      flow.lineId = res.line ? res.line.id : '';
      flow.rule = res.rule || '';
      flow.suggested = res.suggested_qty || 0;
      flow.look = res.lookalikes || [];
      if (flow.look.length) flow.phase = 'confirm';
      else if (res.result === 'confirm_only') flow.phase = 'confirm_only';
      else {
        flow.phase = 'qty';
        flow.typed = flow.rule === 'REQUIRED_LINE' ? String(flow.suggested || '') : '';
      }
      App.setNotice('');
      if (flow.phase === 'confirm') Sound.warn(); else Sound.ok();
      App.render();
      return;
    }
    if (flow.phase === 'confirm') {
      App.setNotice(I18n.t('pick.confirmFirst'));
      Sound.warn();
      App.render();
      return;
    }
    if (kind.type === 'pn') {
      App.setNotice(I18n.t('pick.finishQty'));
      Sound.warn();
      App.render();
      return;
    }
    await addQty(kind.value);
  }

  async function addQty(qty) {
    var res = await Api.scanPick({ moId: flow.moId, pn: flow.pn, qty: qty, lot: flow.lot });
    if (res.error === 'SESSION') { Api.logout(); location.hash = '#/login'; return; }
    if (!res.ok) { App.setNotice(App.errText(res)); App.render(); return; }
    var pn = flow.pn;
    flow.phase = 'pn';
    flow.pn = '';
    flow.look = [];
    flow.typed = '';
    flow.lot = '';
    App.setNotice(I18n.t(res.result === 'extra' ? 'pick.extra' : 'pick.added', { qty: qty, pn: pn }));
    if (res.result === 'extra') Sound.warn(); else Sound.ok();
    App.render();
  }

  Actions['dismiss-blocker'] = function () {
    hideBlocker();
    var input = document.getElementById('wedge');
    if (input) input.focus();
  };
  Actions['confirm-look'] = function () {
    flow.phase = flow.rule === 'CONFIRM_ONLY' ? 'confirm_only' : 'qty';
    flow.typed = flow.rule === 'REQUIRED_LINE' ? String(flow.suggested || '') : '';
    App.setNotice('');
    Sound.ok();
    App.render();
  };
  Actions['cancel-scan'] = function () { flow.phase = 'pn'; flow.pn = ''; flow.look = []; flow.typed = ''; flow.lineId = ''; App.setNotice(''); App.render(); };
  Actions.picked = async function (btn) {
    var res = await Api.confirmLine({ moId: flow.moId, lineId: btn.getAttribute('data-id') || flow.lineId });
    if (res.error === 'SESSION') { Api.logout(); location.hash = '#/login'; return; }
    if (!res.ok) { App.setNotice(App.errText(res)); Sound.warn(); App.render(); return; }
    flow.phase = 'pn';
    flow.pn = '';
    flow.look = [];
    flow.typed = '';
    flow.lineId = '';
    App.setNotice(I18n.t('pick.pickedDone'));
    Sound.ok();
    App.render();
  };
  Actions.key = function (btn) { flow.typed = (flow.typed + btn.getAttribute('data-key')).replace(/^0+(\d)/, '$1').slice(0, 5); App.render(); };
  Actions['key-clear'] = function () { flow.typed = ''; App.render(); };
  Actions['key-add'] = function () { if (!flow.typed) return; addQty(Number(flow.typed)); };
  Actions.camera = function () { Sound.unlock(); Scanner.startCamera(); };
  Actions['demo-fill'] = async function () {
    var res = await Api.demoFill(flow.moId);
    if (!res.ok) { App.setNotice(App.errText(res)); App.render(); return; }
    flow.phase = 'pn';
    App.setNotice(I18n.t('pick.filled', { n: res.filled, s: res.skipped_shortage }));
    Sound.ok();
    App.render();
  };
  Actions.build = async function (btn) {
    var res = await Api.completeBuild(flow.moId, btn.getAttribute('data-ack') === 'yes');
    if (res && res.needs_ack) { flow.askAck = true; App.setNotice(I18n.t('pick.needAck')); App.render(); return; }
    if (!res.ok) { App.setNotice(App.errText(res)); App.render(); return; }
    Sound.ok();
    App.setNotice(I18n.t('pick.built'));
    App.go('#/mos/' + flow.moId);
  };
  Forms.override = async function (form) {
    var res = await Api.requestOverride({ moId: flow.moId, lineId: form.lineId.value, qty: form.qty.value, reason: form.reason.value });
    if (!res.ok) { App.setNotice(App.errText(res)); App.render(); return; }
    App.setNotice(res.applied ? I18n.t('pick.fixApplied') : I18n.t('pick.fixPending'));
    Sound.ok();
    App.render();
  };
})();
