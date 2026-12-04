/* Excess goes back to stock. Damaged waits for a supervisor. */
(function () {
  function session(res) {
    if (res && res.error === 'SESSION') { Api.logout(); location.hash = '#/login'; return true; }
    return false;
  }

  Pages.returns = async function (r, user) {
    if (['admin', 'supervisor', 'operator'].indexOf(user.role) === -1) return App.forbidden();
    var res = await Api.listReturns();
    if (session(res)) return '';
    if (!res.ok) return '<div class="card badbox"><p>' + App.esc(App.errText(res)) + '</p></div>';
    var cards = res.returns.map(function (row) {
      var actions = '';
      if (row.status === 'pending' && (user.role === 'admin' || user.role === 'supervisor')) {
        actions = '<button type="button" class="good" data-act="return-decide" data-id="' + App.esc(row.id) + '" data-decision="approve">' + App.esc(I18n.t('cp.approve')) + '</button>' +
          '<button type="button" class="bad" data-act="return-decide" data-id="' + App.esc(row.id) + '" data-decision="reject">' + App.esc(I18n.t('cp.reject')) + '</button>';
      }
      return '<div class="card"><p><strong>' + App.esc(I18n.t('ret.' + row.type)) + '</strong> · ' + App.esc(I18n.t('ret.status.' + row.status)) + '</p>' +
        '<p class="mono">' + App.esc(row.pn) + ' · ' + App.esc(row.qty) + '</p><p>' + App.esc(row.details) + '</p>' +
        '<p class="muted">' + App.esc(I18n.t('ret.to', { place: row.location_to })) + '</p>' + actions + '</div>';
    }).join('');
    if (!cards) cards = '<div class="card"><p>' + App.esc(I18n.t('ret.empty')) + '</p></div>';
    var link = '<a class="biglink" href="#/returns/new">' + App.esc(I18n.t('ret.new')) + '</a>';
    return '<h1>' + App.esc(I18n.t('home.returns')) + '</h1>' +
      (App.getNotice() ? '<div class="card"><p>' + App.esc(App.getNotice()) + '</p></div>' : '') +
      link + '<div class="stack">' + cards + '</div>';
  };

  Pages.returnNew = async function (r, user) {
    if (['admin', 'supervisor', 'operator'].indexOf(user.role) === -1) return App.forbidden();
    var res = await Api.listMos();
    if (session(res)) return '';
    if (!res.ok) return '<div class="card badbox"><p>' + App.esc(App.errText(res)) + '</p></div>';
    var options = res.mos.map(function (mo) {
      return '<option value="' + App.esc(mo.id) + '">' + App.esc(mo.pick_list_no + ' · ' + mo.model_rack) + '</option>';
    }).join('');
    function reasons(type, codes) {
      return codes.map(function (code) {
        return '<button type="button" data-act="return-go" data-type="' + type + '" data-reason="' + code + '">' + App.esc(I18n.t('ret.reason.' + code)) + '</button>';
      }).join('');
    }
    return '<h1>' + App.esc(I18n.t('ret.new')) + '</h1>' +
      (App.getNotice() ? '<div class="card"><p>' + App.esc(App.getNotice()) + '</p></div>' : '') +
      '<form class="stack" id="return-form">' +
      '<div class="card stack"><label>' + App.esc(I18n.t('ret.order')) + '</label><select name="moId">' + options + '</select>' +
      '<label for="return-pn">' + App.esc(I18n.t('ret.pn')) + '</label><input id="return-pn" name="pn" type="text" autocomplete="off" autocapitalize="characters">' +
      '<label>' + App.esc(I18n.t('ret.qty')) + '</label><input name="qty" type="text" inputmode="numeric">' +
      '<label>' + App.esc(I18n.t('ret.details')) + '</label><textarea name="details"></textarea></div>' +
      '<div class="scanbar"><label for="wedge">' + App.esc(I18n.t('scan.label')) + '</label>' +
      '<input id="wedge" type="text" autocomplete="off" autocapitalize="characters" placeholder="' + App.esc(I18n.t('scan.placeholder')) + '"></div>' +
      '<h2>' + App.esc(I18n.t('ret.excess')) + '</h2>' + reasons('excess', ['extra', 'wrong_kit', 'canceled', 'other']) +
      '<h2>' + App.esc(I18n.t('ret.damaged')) + '</h2><p class="muted">' + App.esc(I18n.t('ret.damagedHelp')) + '</p>' +
      reasons('damaged', ['broken', 'defective', 'dirty', 'other']) +
      '</form>';
  };

  var prev = Pages.afterRender;
  Pages.afterRender = function (r) {
    if (prev) prev(r);
    if (r.name === 'returns' && r.parts[1] === 'new') {
      Scanner.attach(function (raw) {
        var kind = Scanner.classify(raw);
        var input = document.getElementById('return-pn');
        if (!input || kind.type !== 'pn') return;
        input.value = kind.value;
        Sound.ok();
      });
    }
  };

  Actions['return-go'] = async function (btn) {
    var form = document.getElementById('return-form');
    var res = await Api.createReturn({
      moId: form.moId.value,
      type: btn.getAttribute('data-type'),
      pn: form.pn.value,
      qty: form.qty.value,
      reason: btn.getAttribute('data-reason'),
      details: form.details.value
    });
    if (session(res)) return;
    if (!res.ok) { App.setNotice(App.errText(res)); Sound.warn(); App.render(); return; }
    var msg = res.return_row.type === 'damaged' ? I18n.t('ret.sent') : I18n.t('ret.stock');
    if (res.on_mo === false) msg += ' ' + I18n.t('ret.notOnMo');
    App.setNotice(msg);
    Sound.ok();
    App.go('#/returns');
  };

  Actions['return-decide'] = async function (btn) {
    var res = await Api.decideReturn({ id: btn.getAttribute('data-id'), decision: btn.getAttribute('data-decision') });
    if (session(res)) return;
    App.setNotice(res.ok ? I18n.t('ret.decided') : App.errText(res));
    if (res.ok) Sound.ok();
    App.render();
  };
})();
