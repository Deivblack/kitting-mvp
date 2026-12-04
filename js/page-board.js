/* Dashboard, audit log, and admin: people, places, and demo reset. */
(function () {
  function session(res) {
    if (res && res.error === 'SESSION') { Api.logout(); location.hash = '#/login'; return true; }
    return false;
  }

  function stamp(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    try {
      return new Intl.DateTimeFormat(I18n.lang() === 'es' ? 'es-MX' : 'en-US', {
        timeZone: 'America/Chicago', dateStyle: 'medium', timeStyle: 'short'
      }).format(d) + ' (Chicago)';
    } catch (e) {
      return d.toISOString();
    }
  }

  function duration(minutes) {
    if (minutes == null) return I18n.t('dash.notDelivered');
    var h = Math.floor(minutes / 60);
    var m = minutes % 60;
    if (h <= 0) return I18n.t('dash.minutes', { n: m });
    return I18n.t('dash.hours', { h: h, m: m });
  }

  Pages.dashboard = async function (r, user) {
    if (user.role !== 'admin' && user.role !== 'supervisor') return App.forbidden();
    var res = await Api.dashboard();
    if (session(res)) return '';
    if (!res.ok) return '<div class="card badbox"><p>' + App.esc(App.errText(res)) + '</p></div>';
    var counts = Object.keys(res.by_status).map(function (key) {
      return '<div class="count"><b>' + res.by_status[key] + '</b>' + App.esc(I18n.t('status.' + key)) + '</div>';
    }).join('');
    var holds = res.holds.map(function (mo) {
      return '<a class="card badbox" href="#/mos/' + App.esc(mo.id) + '"><strong>' + App.esc(mo.pick_list_no) + '</strong><p>' +
        App.esc(mo.hold_reason) + '</p></a>';
    }).join('') || '<div class="card"><p>' + App.esc(I18n.t('dash.noHolds')) + '</p></div>';
    var times = res.times.map(function (row) {
      return '<div class="line"><div>' + App.esc(row.pick_list_no) + '</div><div>' + App.esc(duration(row.minutes)) + '<div class="tiny">' +
        App.esc(I18n.t('status.' + row.status)) + '</div></div></div>';
    }).join('');
    var shortages = res.shortages.map(function (row) {
      return '<a class="card" href="#/mos/' + App.esc(row.mo_id) + '"><strong class="mono">' + App.esc(row.pn) + '</strong><p>' +
        App.esc(row.pick_list_no + ' · ' + row.description) + '</p></a>';
    }).join('') || '<div class="card"><p>' + App.esc(I18n.t('dash.noShort')) + '</p></div>';
    return '<h1>' + App.esc(I18n.t('home.dashboard')) + '</h1>' +
      '<div class="counts">' + counts + '</div>' +
      '<div class="card"><h2>' + App.esc(I18n.t('dash.disc')) + '</h2><p class="bin">' + res.discrepancies_today + '</p>' +
      '<p class="tiny">' + App.esc(I18n.t('dash.discDetail', res)) + '</p></div>' +
      '<h2>' + App.esc(I18n.t('dash.holds')) + '</h2>' + holds +
      '<h2>' + App.esc(I18n.t('dash.time')) + '</h2><div class="card">' + times + '</div>' +
      '<h2>' + App.esc(I18n.t('dash.short')) + '</h2>' + shortages +
      '<h2>' + App.esc(I18n.t('dash.topParts')) + '</h2>' + topList(res.top_parts) +
      '<h2>' + App.esc(I18n.t('dash.topBins')) + '</h2>' + topList(res.top_bins);
  };

  function topList(rows) {
    if (!rows || !rows.length) return '<div class="card"><p>' + App.esc(I18n.t('dash.noErrors')) + '</p></div>';
    return '<div class="card">' + rows.map(function (row) {
      return '<div class="line"><div class="mono">' + App.esc(row.key) + '</div><div>' + App.esc(String(row.count)) + '</div></div>';
    }).join('') + '<p class="tiny">' + App.esc(I18n.t('dash.days')) + '</p></div>';
  }

  Pages.audit = async function (r, user) {
    if (user.role !== 'admin' && user.role !== 'supervisor') return App.forbidden();
    var res = await Api.listAudit();
    if (session(res)) return '';
    if (!res.ok) return '<div class="card badbox"><p>' + App.esc(App.errText(res)) + '</p></div>';
    var rows = res.audit.map(function (row) {
      return '<div class="line"><div class="tiny">' + App.esc(stamp(row.created_at)) + '</div><div><strong>' +
        App.esc(row.user_email || '—') + '</strong> · ' + App.esc(row.action) +
        '<div class="tiny">' + App.esc(row.entity) + ' ' + App.esc(row.entity_id) + '</div></div></div>';
    }).join('') || '<p>' + App.esc(I18n.t('audit.empty')) + '</p>';
    return '<h1>' + App.esc(I18n.t('home.audit')) + '</h1><p class="muted">' + App.esc(I18n.t('audit.lead')) + '</p><div class="card">' + rows + '</div>';
  };

  function roleOptions(selected) {
    return ['admin', 'supervisor', 'operator', 'checker', 'mpchecker', 'sap'].map(function (role) {
      return '<option value="' + role + '"' + (role === selected ? ' selected' : '') + '>' + App.esc(I18n.t('role.' + role)) + '</option>';
    }).join('');
  }

  Pages.admin = async function (r, user) {
    if (user.role !== 'admin') return App.forbidden();
    var people = await Api.listUsers();
    var locs = await Api.listLocations();
    if (session(people) || session(locs)) return '';
    if (!people.ok) return '<div class="card badbox"><p>' + App.esc(App.errText(people)) + '</p></div>';
    var cards = people.users.map(function (person) {
      return '<form class="card stack" data-form="user-save">' +
        '<input type="hidden" name="email" value="' + App.esc(person.email) + '">' +
        '<p class="mono">' + App.esc(person.email) + '</p>' +
        '<label>' + App.esc(I18n.t('admin.name')) + '</label><input name="name" type="text" value="' + App.esc(person.name) + '">' +
        '<label>' + App.esc(I18n.t('admin.role')) + '</label><select name="role">' + roleOptions(person.role) + '</select>' +
        '<label>' + App.esc(I18n.t('login.lang')) + '</label><select name="language"><option value="en"' + (person.language === 'en' ? ' selected' : '') + '>EN</option><option value="es"' + (person.language === 'es' ? ' selected' : '') + '>ES</option></select>' +
        '<label>' + App.esc(I18n.t('admin.active')) + '</label><select name="active"><option value="yes"' + (person.active !== 'no' ? ' selected' : '') + '>' + App.esc(I18n.t('admin.yes')) + '</option><option value="no"' + (person.active === 'no' ? ' selected' : '') + '>' + App.esc(I18n.t('admin.no')) + '</option></select>' +
        '<label>' + App.esc(I18n.t('admin.newPassword')) + '</label><input name="password" type="password" autocomplete="new-password">' +
        '<button type="submit">' + App.esc(I18n.t('admin.saveUser')) + '</button></form>';
    }).join('');
    var places = (locs.ok ? locs.locations : []).map(function (loc) {
      return '<form class="card stack" data-form="loc-save"><input type="hidden" name="code" value="' + App.esc(loc.code) + '">' +
        '<p class="mono">' + App.esc(loc.code) + '</p>' +
        '<input name="name" type="text" value="' + App.esc(loc.name) + '">' +
        '<select name="kind">' + ['warehouse', 'kitting', 'checkpoint', 'damaged_cage', 'production'].map(function (kind) {
          return '<option value="' + kind + '"' + (loc.kind === kind ? ' selected' : '') + '>' + App.esc(I18n.t('admin.kind.' + kind)) + '</option>';
        }).join('') + '</select>' +
        '<select name="active"><option value="yes"' + (loc.active !== 'no' ? ' selected' : '') + '>' + App.esc(I18n.t('admin.yes')) + '</option><option value="no"' + (loc.active === 'no' ? ' selected' : '') + '>' + App.esc(I18n.t('admin.no')) + '</option></select>' +
        '<button type="submit">' + App.esc(I18n.t('admin.savePlace')) + '</button></form>';
    }).join('');
    return '<h1>' + App.esc(I18n.t('home.adminBtn')) + '</h1>' +
      (App.getNotice() ? '<div class="card"><p>' + App.esc(App.getNotice()) + '</p></div>' : '') +
      '<h2>' + App.esc(I18n.t('admin.people')) + '</h2>' + cards +
      '<form class="card stack" data-form="user-save"><h2>' + App.esc(I18n.t('admin.addPerson')) + '</h2>' +
      '<input name="email" type="text" placeholder="name@demo" autocomplete="off">' +
      '<input name="name" type="text" placeholder="' + App.esc(I18n.t('admin.name')) + '">' +
      '<select name="role">' + roleOptions('operator') + '</select>' +
      '<select name="language"><option value="en">EN</option><option value="es">ES</option></select>' +
      '<input type="hidden" name="active" value="yes">' +
      '<input name="password" type="password" autocomplete="new-password" placeholder="' + App.esc(I18n.t('login.password')) + '">' +
      '<button class="primary" type="submit">' + App.esc(I18n.t('admin.addPerson')) + '</button></form>' +
      '<h2>' + App.esc(I18n.t('admin.places')) + '</h2>' + places +
      '<form class="card stack" data-form="loc-save"><h2>' + App.esc(I18n.t('admin.addPlace')) + '</h2>' +
      '<input name="code" type="text" placeholder="KITTING-C">' +
      '<input name="name" type="text" placeholder="' + App.esc(I18n.t('admin.name')) + '">' +
      '<select name="kind"><option value="kitting">' + App.esc(I18n.t('admin.kind.kitting')) + '</option><option value="warehouse">' + App.esc(I18n.t('admin.kind.warehouse')) + '</option><option value="checkpoint">' + App.esc(I18n.t('admin.kind.checkpoint')) + '</option><option value="damaged_cage">' + App.esc(I18n.t('admin.kind.damaged_cage')) + '</option><option value="production">' + App.esc(I18n.t('admin.kind.production')) + '</option></select>' +
      '<input type="hidden" name="active" value="yes">' +
      '<button type="submit">' + App.esc(I18n.t('admin.addPlace')) + '</button></form>' +
      '<form class="card badbox stack" data-form="reset"><h2>' + App.esc(I18n.t('admin.resetTitle')) + '</h2><p>' + App.esc(I18n.t('admin.resetHelp')) + '</p>' +
      '<input name="word" type="text" autocomplete="off" placeholder="RESET">' +
      '<button class="bad" type="submit">' + App.esc(I18n.t('admin.resetBtn')) + '</button></form>';
  };

  async function saveUser(form) {
    var res = await Api.saveUser({
      email: form.email.value,
      name: form.name.value,
      role: form.role.value,
      language: form.language.value,
      active: form.active.value,
      password: form.password.value
    });
    if (session(res)) return;
    App.setNotice(res.ok ? I18n.t('admin.userSaved') : App.errText(res));
    App.render();
  }

  Forms['user-save'] = saveUser;
  Forms['loc-save'] = async function (form) {
    var res = await Api.saveLocation({ code: form.code.value, name: form.name.value, kind: form.kind.value, active: form.active.value });
    if (session(res)) return;
    App.setNotice(res.ok ? I18n.t('admin.placeSaved') : App.errText(res));
    App.render();
  };
  Forms.reset = async function (form) {
    var res = await Api.resetDemo(form.word.value);
    if (session(res)) return;
    App.setNotice(res.ok ? I18n.t('admin.resetDone') : App.errText(res));
    App.render();
  };
})();
