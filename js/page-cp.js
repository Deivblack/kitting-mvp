/* Checkpoint 1 and checkpoint 2. Scan again, then pass or hold. */
(function () {
  var flow = { moId: '', stage: 'cp1', phase: 'pn', pn: '', typed: '' };

  function allowed(user, stage) {
    if (stage === 'cp2') return ['admin', 'supervisor', 'mpchecker'].indexOf(user.role) !== -1;
    return ['admin', 'supervisor', 'checker'].indexOf(user.role) !== -1;
  }

  Pages.queue = async function (r, user) {
    var stage = r.parts[1] === '2' ? 'cp2' : 'cp1';
    if (!allowed(user, stage)) return App.forbidden();
    var res = await Api.listMos();
    if (res.error === 'SESSION') { Api.logout(); location.hash = '#/login'; return ''; }
    if (!res.ok) return '<div class="card badbox"><p>' + App.esc(App.errText(res)) + '</p></div>';
    var wanted = stage === 'cp1' ? ['built', 'on_hold_cp1'] : ['checked', 'on_hold_cp2'];
    var cards = res.mos.filter(function (mo) { return wanted.indexOf(mo.status) !== -1; }).map(function (mo) {
      return '<a class="card" href="#/cp/' + (stage === 'cp1' ? '1' : '2') + '/' + App.esc(mo.id) + '"><strong>' +
        App.esc(mo.pick_list_no) + '</strong> ' + App.statusChip(mo.status) + '<p>' + App.esc(mo.model_rack) + '</p></a>';
    }).join('');
    if (!cards) cards = '<div class="card"><p>' + App.esc(I18n.t('cp.empty')) + '</p></div>';
    return '<h1>' + App.esc(I18n.t(stage === 'cp1' ? 'home.cp1' : 'home.cp2')) + '</h1><div class="stack">' + cards + '</div>';
  };

  Pages.cp = async function (r, user) {
    var stage = r.parts[1] === '2' ? 'cp2' : 'cp1';
    var moId = r.parts[2];
    if (!allowed(user, stage)) return App.forbidden();
    if (flow.moId !== moId || flow.stage !== stage) flow = { moId: moId, stage: stage, phase: 'pn', pn: '', typed: '' };
    var blocker = document.getElementById('blocker');
    if (blocker) { blocker.hidden = true; blocker.innerHTML = ''; }
    var res = await Api.getMo(moId);
    if (res.error === 'SESSION') { Api.logout(); location.hash = '#/login'; return ''; }
    if (!res.ok) return '<div class="card badbox"><p>' + App.esc(App.errText(res)) + '</p></div>';
    var summary = stage === 'cp1' ? res.cp1 : res.cp2;
    var field = stage === 'cp1' ? 'qty_cp1' : 'qty_cp2';
    var phase = '';
    if (flow.phase === 'qty') {
      phase = '<div class="card okbox"><h2>' + App.esc(I18n.t('pick.nowQty')) + '</h2><p class="mono">' + App.esc(flow.pn) +
        '</p><p>' + App.esc(flow.typed || '0') + '</p><div class="keys">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, 'OK'].map(function (n) {
          var act = n === 'C' ? 'cp-clear' : n === 'OK' ? 'cp-add' : 'cp-key';
          return '<button type="button" data-act="' + act + '" data-key="' + n + '">' + n + '</button>';
        }).join('') + '</div><button type="button" data-act="cp-cancel">' + App.esc(I18n.t('pick.cancel')) + '</button></div>';
    }
    var rows = res.lines.map(function (line) {
      var have = Number(line[field]);
      var need = Number(line.total_qty);
      var state = have < need ? 'missing' : have > need ? 'extra' : 'ok';
      var cls = state === 'ok' ? 'okbox' : 'badbox';
      return '<div class="line ' + cls + '"><div class="bin">' + App.esc(line.bin_no || '—') + '</div><div><div class="mono">' +
        App.esc(line.component_pn) + '</div><div>' + App.esc(I18n.t('cp.row', { have: have, need: need, state: I18n.t('cp.' + state) })) +
        ' · ' + App.esc(line.description) + '</div></div></div>';
    }).join('');
    var reasons = ['missing', 'extra', 'damaged', 'qty', 'other'].map(function (code) {
      return '<button type="button" class="bad" data-act="hold" data-reason="' + code + '">' + App.esc(I18n.t('reason.' + code)) + '</button>';
    }).join('');
    return '<h1>' + App.esc(I18n.t(stage === 'cp1' ? 'home.cp1' : 'home.cp2')) + '</h1><p>' + App.esc(res.mo.pick_list_no) + '</p>' +
      App.statusChip(res.mo.status) +
      (App.getNotice() ? '<div class="card"><p>' + App.esc(App.getNotice()) + '</p></div>' : '') +
      '<div class="counts"><div class="count"><b>' + summary.missing + '</b>' + App.esc(I18n.t('cp.missing')) + '</div>' +
      '<div class="count"><b>' + summary.extra + '</b>' + App.esc(I18n.t('cp.extra')) + '</div>' +
      '<div class="count"><b>' + summary.ok_lines + '</b>' + App.esc(I18n.t('cp.ok')) + '</div></div>' +
      phase +
      '<div class="scanbar"><label for="wedge">' + App.esc(I18n.t('scan.label')) + '</label>' +
      '<input id="wedge" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="' + App.esc(I18n.t('scan.placeholder')) + '">' +
      '<button type="button" data-act="camera">' + App.esc(I18n.t('scan.camera')) + '</button><div id="cam"></div><p id="cammsg" class="tiny"></p></div>' +
      '<button type="button" class="good" data-act="cp-ok">' + App.esc(I18n.t('cp.markOk')) + '</button>' +
      '<div class="card stack"><h2>' + App.esc(I18n.t('cp.holdTitle')) + '</h2>' +
      '<input id="holdnote" type="text" placeholder="' + App.esc(I18n.t('cp.holdNote')) + '">' + reasons + '</div>' +
      '<div class="card">' + rows + '</div>';
  };

  var prev = Pages.afterRender;
  Pages.afterRender = function (r) {
    if (prev) prev(r);
    if (r.name === 'cp') Scanner.attach(onScan);
  };

  async function onScan(raw) {
    Sound.unlock();
    var kind = Scanner.classify(raw);
    if (kind.type === 'empty' || kind.type === 'lot') return;
    if (flow.phase === 'pn') {
      if (kind.type === 'qty') { App.setNotice(I18n.t('pick.partFirst')); Sound.warn(); App.render(); return; }
      var res = await Api.scanCheckpoint({ moId: flow.moId, stage: flow.stage, pn: kind.value });
      if (!res.ok) { App.setNotice(App.errText(res)); App.render(); return; }
      if (res.result === 'wrong_pn') { await App.render(); block(kind.value); return; }
      flow.pn = kind.value;
      flow.phase = 'qty';
      flow.typed = '';
      Sound.ok();
      App.render();
      return;
    }
    if (kind.type !== 'qty') { App.setNotice(I18n.t('pick.finishQty')); Sound.warn(); App.render(); return; }
    await addQty(kind.value);
  }

  async function addQty(qty) {
    var res = await Api.scanCheckpoint({ moId: flow.moId, stage: flow.stage, pn: flow.pn, qty: qty });
    if (!res.ok) { App.setNotice(App.errText(res)); App.render(); return; }
    var pn = flow.pn;
    flow.phase = 'pn';
    flow.pn = '';
    flow.typed = '';
    App.setNotice(I18n.t('pick.added', { qty: qty, pn: pn }));
    Sound.ok();
    App.render();
  }

  function block(pn) {
    var el = document.getElementById('blocker');
    if (!el) return;
    el.hidden = false;
    el.innerHTML = '<p>' + App.esc(I18n.t('pick.stop')) + '</p><h2>' + App.esc(I18n.t('pick.wrongTitle')) + '</h2><p>' +
      App.esc(I18n.t('pick.wrongBody')) + '</p><p class="mono">' + App.esc(pn) + '</p><button type="button" data-act="dismiss-blocker">' +
      App.esc(I18n.t('pick.dismiss')) + '</button>';
    Sound.bad();
  }

  Actions['cp-key'] = function (btn) { flow.typed = (flow.typed + btn.getAttribute('data-key')).replace(/^0+(\d)/, '$1').slice(0, 5); App.render(); };
  Actions['cp-clear'] = function () { flow.typed = ''; App.render(); };
  Actions['cp-add'] = function () { if (flow.typed) addQty(Number(flow.typed)); };
  Actions['cp-cancel'] = function () { flow.phase = 'pn'; flow.pn = ''; flow.typed = ''; App.render(); };
  Actions['cp-ok'] = async function () {
    var res = await Api.setCheckpoint({ moId: flow.moId, stage: flow.stage, decision: 'ok' });
    App.setNotice(res.ok ? I18n.t('cp.passed') : App.errText(res));
    if (res.ok) Sound.ok(); else Sound.warn();
    App.render();
  };
  Actions.hold = async function (btn) {
    var noteEl = document.getElementById('holdnote');
    var res = await Api.setCheckpoint({
      moId: flow.moId,
      stage: flow.stage,
      decision: 'hold',
      reason: btn.getAttribute('data-reason'),
      note: noteEl ? noteEl.value : ''
    });
    App.setNotice(res.ok ? I18n.t('cp.held') : App.errText(res));
    if (res.ok) Sound.warn();
    App.render();
  };
})();
