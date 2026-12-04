/* Part and lot search. Supervisor and checker only. The server checks the role too. */
(function () {
  var view = { q: '', rows: null, error: '' };

  function whenText(iso) {
    if (!iso) return '';
    var date = new Date(iso);
    if (isNaN(date.getTime())) return iso;
    try { return date.toLocaleString(); } catch (e) { return iso; }
  }

  function stepText(step) {
    var key = 'search.steps.' + step;
    var text = I18n.t(key);
    return text === key ? step : text;
  }

  function line(label, value) {
    return '<p><span class="muted">' + App.esc(label) + '</span> ' + App.esc(value || '—') + '</p>';
  }

  Pages.search = async function (r, user) {
    if (user.role !== 'supervisor' && user.role !== 'checker') return App.forbidden();
    var cards = '';
    if (view.error) cards = '<div class="card badbox"><p>' + App.esc(view.error) + '</p></div>';
    else if (view.rows && !view.rows.length) cards = '<div class="card"><p>' + App.esc(I18n.t('search.empty')) + '</p></div>';
    else if (view.rows) {
      cards = view.rows.map(function (row) {
        return '<div class="card">' +
          line(I18n.t('search.pn'), row.pn) +
          line(I18n.t('search.lot'), row.lot) +
          line(I18n.t('search.qty'), row.qty) +
          line(I18n.t('search.kit'), row.kit) +
          line(I18n.t('search.step'), stepText(row.step)) +
          line(I18n.t('search.who'), row.who) +
          line(I18n.t('search.when'), whenText(row.when)) +
          '</div>';
      }).join('');
    }
    return '<h1>' + App.esc(I18n.t('search.title')) + '</h1>' +
      '<p>' + App.esc(I18n.t('search.hint')) + '</p>' +
      '<form class="card stack" data-form="part-search">' +
      '<label for="part-q">' + App.esc(I18n.t('search.placeholder')) + '</label>' +
      '<input id="part-q" name="q" type="text" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" value="' + App.esc(view.q) + '">' +
      '<button class="primary" type="submit">' + App.esc(I18n.t('search.go')) + '</button></form>' +
      Scanner.launchHtml() +
      '<div class="stack">' + cards + '</div>';
  };

  var prevAfter = Pages.afterRender;
  Pages.afterRender = function (r) {
    if (prevAfter) prevAfter(r);
    if (r.name === 'search') Scanner.attach(onScan);
  };

  function onScan(raw) {
    var text = String(raw || '').trim();
    if (!text) return;
    view.q = text;
    runSearch();
  }

  async function runSearch() {
    view.error = '';
    var res = await Api.searchScans(view.q);
    if (res.error === 'SESSION') { Api.logout(); location.hash = '#/login'; return; }
    if (!res.ok) { view.error = App.errText(res); view.rows = []; Sound.warn(); }
    else {
      view.rows = res.scans || [];
      if (view.rows.length) Sound.ok(); else Sound.warn();
    }
    App.render();
  }

  Forms['part-search'] = function (form) {
    view.q = form.q.value.trim();
    runSearch();
  };
})();
