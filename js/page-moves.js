/* Relocation sheet. Each row is one move. SAP export is the rows not yet updated. */
(function () {
  var filter = 'pending';
  var last = null;

  function session(res) {
    if (res && res.error === 'SESSION') { Api.logout(); location.hash = '#/login'; return true; }
    return false;
  }

  function csvCell(value) {
    var text = String(value == null ? '' : value);
    if (/[",\n]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function toCsv(rows) {
    var headers = I18n.lang() === 'es'
      ? ['Nombre', 'Fecha', 'Material', 'Descripción', 'Número de cajas', 'Cantidad', 'Ubicación origen', 'Ubicación destino', 'Revisado físicamente', 'Actualizado en SAP', 'Comentarios', 'Revisado por', 'Fecha de revisión']
      : ['Name', 'Date', 'Material', 'Description', 'Number of Boxes', 'QTY', 'Location From', 'Location To', 'Checked Physically', 'Updated SAP', 'Comments', 'Checked by', 'Checked date'];
    var lines = [headers.join(',')];
    rows.forEach(function (row) {
      lines.push([
        row.person_name, row.move_date, row.material, row.description, row.num_boxes, row.qty,
        row.location_from, row.location_to, row.checked_physically, row.updated_sap,
        row.comments, row.checked_by, row.checked_date
      ].map(csvCell).join(','));
    });
    return lines.join('\n');
  }

  Pages.moves = async function (r, user) {
    if (['admin', 'supervisor', 'sap'].indexOf(user.role) === -1) return App.forbidden();
    var res = await Api.listMovements(filter);
    if (session(res)) return '';
    if (!res.ok) return '<div class="card badbox"><p>' + App.esc(App.errText(res)) + '</p></div>';
    var canSap = user.role === 'admin' || user.role === 'sap';
    var cards = res.movements.map(function (row) {
      var sapBtn = canSap ? '<button type="button" data-act="sap-one" data-id="' + App.esc(row.id) + '" data-value="' + (row.updated_sap === 'yes' ? 'no' : 'yes') + '">' +
        App.esc(row.updated_sap === 'yes' ? I18n.t('mov.sapOff') : I18n.t('mov.sapOn')) + '</button>' : '';
      var phys = '<button type="button" data-act="phys-one" data-id="' + App.esc(row.id) + '" data-value="' + (row.checked_physically === 'yes' ? 'no' : 'yes') + '">' +
        App.esc(row.checked_physically === 'yes' ? I18n.t('mov.physOn') : I18n.t('mov.physOff')) + '</button>';
      return '<div class="card"><p class="mono">' + App.esc(row.material) + ' · ' + App.esc(row.qty) + '</p><p>' + App.esc(row.description) + '</p>' +
        '<p><strong>' + App.esc(row.location_from) + ' → ' + App.esc(row.location_to) + '</strong></p>' +
        '<p class="tiny">' + App.esc(row.person_name) + ' · ' + App.esc(row.move_date) + ' · ' + App.esc(I18n.t('mov.boxes', { n: row.num_boxes })) + '</p>' +
        '<p>' + App.esc(I18n.t('mov.sapState', { v: row.updated_sap })) + ' · ' + App.esc(I18n.t('mov.physState', { v: row.checked_physically, who: row.checked_by || '—', when: row.checked_date || '—' })) + '</p>' +
        (row.comments ? '<p>' + App.esc(row.comments) + '</p>' : '') + sapBtn + phys + '</div>';
    }).join('');
    if (!cards) cards = '<div class="card"><p>' + App.esc(I18n.t('mov.empty')) + '</p></div>';
    var bulk = canSap ? '<button type="button" data-act="sap-all">' + App.esc(I18n.t('mov.sapAll')) + '</button>' : '';
    return '<h1>' + App.esc(I18n.t('home.moves')) + '</h1>' +
      (App.getNotice() ? '<div class="card"><p>' + App.esc(App.getNotice()) + '</p></div>' : '') +
      '<div class="stack"><button type="button" data-act="move-filter" data-filter="pending">' + App.esc(I18n.t('mov.pending')) + '</button>' +
      '<button type="button" data-act="move-filter" data-filter="">' + App.esc(I18n.t('mov.all')) + '</button>' +
      '<button type="button" class="primary" data-act="export-sap">' + App.esc(I18n.t('mov.export')) + '</button>' + bulk + '</div>' +
      '<div class="stack">' + cards + '</div>';
  };

  Pages.moveNew = async function (r, user) {
    if (['admin', 'supervisor', 'operator'].indexOf(user.role) === -1) return App.forbidden();
    var locs = await Api.listLocations();
    if (session(locs)) return '';
    var mos = await Api.listMos();
    var placeOptions = (locs.ok ? locs.locations : []).filter(function (l) { return l.active !== 'no'; }).map(function (l) {
      return '<option value="' + App.esc(l.code) + '">' + App.esc(l.code + ' — ' + l.name) + '</option>';
    }).join('');
    var moOptions = '<option value="">' + App.esc(I18n.t('mov.noOrder')) + '</option>' + (mos.ok ? mos.mos : []).map(function (mo) {
      return '<option value="' + App.esc(mo.id) + '">' + App.esc(mo.pick_list_no) + '</option>';
    }).join('');
    var done = last ? '<div class="card okbox"><p>' + App.esc(I18n.t('mov.saved')) + '</p><p class="mono">' + App.esc(last.material) + '</p><p><strong>' +
      App.esc(last.location_from + ' → ' + last.location_to) + '</strong></p></div>' : '';
    return '<h1>' + App.esc(I18n.t('home.restock')) + '</h1>' + done +
      (App.getNotice() ? '<div class="card"><p>' + App.esc(App.getNotice()) + '</p></div>' : '') +
      '<form id="move-form" class="card stack">' +
      '<label for="move-pn">' + App.esc(I18n.t('ret.pn')) + '</label><input id="move-pn" name="material" type="text" autocomplete="off" autocapitalize="characters">' +
      '<label>' + App.esc(I18n.t('mov.desc')) + '</label><input name="description" type="text">' +
      '<label>' + App.esc(I18n.t('ret.qty')) + '</label><input name="qty" type="text" inputmode="numeric">' +
      '<label>' + App.esc(I18n.t('mov.boxesLabel')) + '</label><input name="num_boxes" type="text" inputmode="numeric" value="1">' +
      '<label>' + App.esc(I18n.t('mov.from')) + '</label><select name="location_from">' + placeOptions + '</select>' +
      '<label>' + App.esc(I18n.t('mov.to')) + '</label><select name="location_to">' + placeOptions + '</select>' +
      '<label>' + App.esc(I18n.t('ret.order')) + '</label><select name="moId">' + moOptions + '</select>' +
      '<label>' + App.esc(I18n.t('mov.comments')) + '</label><input name="comments" type="text">' +
      '<button type="button" data-act="move-save" data-phys="yes">' + App.esc(I18n.t('mov.saveChecked')) + '</button>' +
      '<button type="button" class="primary" data-act="move-save" data-phys="no">' + App.esc(I18n.t('mov.save')) + '</button></form>' +
      '<div class="scanbar"><label for="wedge">' + App.esc(I18n.t('scan.label')) + '</label>' +
      '<input id="wedge" type="text" autocomplete="off" autocapitalize="characters" placeholder="' + App.esc(I18n.t('scan.placeholder')) + '"></div>';
  };

  var prev = Pages.afterRender;
  Pages.afterRender = function (r) {
    if (prev) prev(r);
    if (r.name === 'moves' && r.parts[1] === 'new') {
      Scanner.attach(function (raw) {
        var kind = Scanner.classify(raw);
        var input = document.getElementById('move-pn');
        if (input && kind.type === 'pn') { input.value = kind.value; Sound.ok(); }
      });
    }
  };

  Actions['move-filter'] = function (btn) { filter = btn.getAttribute('data-filter'); App.render(); };
  Actions['sap-one'] = async function (btn) {
    var res = await Api.updateMovement(btn.getAttribute('data-id'), { updated_sap: btn.getAttribute('data-value') });
    if (session(res)) return;
    App.setNotice(res.ok ? I18n.t('mov.updated') : App.errText(res));
    App.render();
  };
  Actions['phys-one'] = async function (btn) {
    var res = await Api.updateMovement(btn.getAttribute('data-id'), { checked_physically: btn.getAttribute('data-value') });
    if (session(res)) return;
    App.setNotice(res.ok ? I18n.t('mov.updated') : App.errText(res));
    App.render();
  };
  Actions['sap-all'] = async function () {
    var res = await Api.markAllSap();
    if (session(res)) return;
    App.setNotice(res.ok ? I18n.t('mov.marked', { n: res.updated }) : App.errText(res));
    App.render();
  };
  Actions['export-sap'] = async function () {
    var res = await Api.listMovements('pending');
    if (session(res) || !res.ok) { App.setNotice(App.errText(res)); App.render(); return; }
    var csv = toCsv(res.movements);
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pending-sap.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    App.setNotice(I18n.t('mov.exported', { n: res.movements.length }));
    App.render();
  };
  Actions['move-save'] = async function (btn) {
    var form = document.getElementById('move-form');
    var res = await Api.createMovement({
      material: form.material.value,
      description: form.description.value,
      qty: form.qty.value,
      num_boxes: form.num_boxes.value,
      location_from: form.location_from.value,
      location_to: form.location_to.value,
      moId: form.moId.value,
      comments: form.comments.value,
      checked_physically: btn.getAttribute('data-phys')
    });
    if (session(res)) return;
    if (!res.ok) { App.setNotice(App.errText(res)); Sound.warn(); App.render(); return; }
    last = res.movement;
    App.setNotice(I18n.t('mov.saved'));
    Sound.ok();
    App.render();
  };
})();
