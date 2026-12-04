import fs from 'fs';
import vm from 'vm';
import crypto from 'crypto';

const context = {
  console,
  Intl,
  Date,
  Math,
  JSON,
  Object,
  Array,
  String,
  Number,
  Error,
  isFinite,
  RegExp
};
vm.createContext(context);
vm.runInContext(
  fs.readFileSync('js/sha256.js', 'utf8') + '\n' +
  fs.readFileSync('js/engine.js', 'utf8') + '\n' +
  fs.readFileSync('js/seed.js', 'utf8'),
  context
);

const Engine = context.Engine;
const SEED = context.SEED;
let failed = 0;
function check(name, cond) {
  if (!cond) {
    failed++;
    console.error('FAIL', name);
  }
}

const passwords = {};
const readme = fs.readFileSync('README.md', 'utf8');
for (const match of readme.matchAll(/\|\s*([a-z]+@demo)\s*\|\s*([A-Za-z0-9-]+)\s*\|/g)) {
  passwords[match[1]] = match[2];
}
check('readme lists six demo passwords', Object.keys(passwords).length === 6);
for (const [email, password] of Object.entries(passwords)) {
  const user = SEED.users.find((u) => u.email === email);
  const hash = crypto.createHash('sha256').update(password).digest('hex');
  check('hash ' + email, user && user.password_hash === hash && context.sha256Hex(password) === hash);
  check('no plain password stored', !JSON.stringify(SEED).includes(password));
}

function fresh() { return Engine.clone(SEED); }
function user(state, role) { return state.users.find((u) => u.role === role); }

{
  const state = fresh();
  const rack = state.mos.find((m) => m.kit_type === 'Rack');
  const lines = state.mo_lines.filter((l) => l.mo_id === rack.id);
  check('rack line count', lines.length === 45);
  const view = Engine.getMo(state, user(state, 'supervisor'), rack.id);
  const codes = view.warnings.map((w) => w.code);
  check('rack shortage', codes.includes('shortage'));
  check('rack numeric', codes.includes('numeric_bin'));
  check('rack shared', codes.includes('shared_bin'));
  check('rack hv', codes.includes('hv'));
  check('rack qty mismatch', codes.includes('qty_mismatch'));
  const server = state.mos.find((m) => m.kit_type === 'Server');
  const sview = Engine.getMo(state, user(state, 'supervisor'), server.id);
  const scodes = sview.warnings.map((w) => w.code);
  check('server duplicate', scodes.includes('duplicate_pn'));
  check('server shortage', scodes.filter((c) => c === 'shortage').length >= 2);
  check('server numeric', scodes.includes('numeric_bin'));
  check('server shared', scodes.includes('shared_bin'));
  const bins = sview.lines.map((l) => l.bin_no);
  check('walk order area before hv', bins.indexOf('AREA15') < bins.indexOf('HVAREA11'));
  check('shortage last', bins[bins.length - 1] === 'SHORTAGE' || bins[bins.length - 2] === 'SHORTAGE');
}

{
  const state = fresh();
  const op = user(state, 'operator');
  const rack = state.mos.find((m) => m.kit_type === 'Rack');
  const server = state.mos.find((m) => m.kit_type === 'Server');
  const visible = Engine.listMos(state, op).mos.map((m) => m.id);
  check('operator sees only assigned', visible.length === 1 && visible[0] === rack.id);
  let blocked = false;
  try { Engine.getMo(state, op, server.id); } catch (e) { blocked = e.code === 'FORBIDDEN'; }
  check('operator cannot open other mo', blocked);
  let noExport = false;
  try { Engine.listMovements(state, op, 'pending'); } catch (e) { noExport = e.code === 'FORBIDDEN'; }
  check('operator cannot list movements', noExport);
  let noDash = false;
  try { Engine.dashboard(state, op); } catch (e) { noDash = e.code === 'FORBIDDEN'; }
  check('operator cannot dashboard', noDash);
}

{
  const state = fresh();
  const op = user(state, 'operator');
  const rack = state.mos.find((m) => m.kit_type === 'Rack');
  const wrong = Engine.scanPick(state, op, { moId: rack.id, pn: '6060B0000199', qty: 1 });
  check('wrong pn blocked', wrong.result === 'wrong_pn');
  const good = Engine.scanPick(state, op, { moId: rack.id, pn: '6060B0000101', qty: 4, lot: 'LOT-DEMO-A1' });
  check('good scan', good.result === 'ok' && good.lookalikes.length >= 1);
  check('status picking', good.mo_status === 'picking');
  const fill = Engine.demoFill(state, op, rack.id);
  check('demo fill skips shortage', fill.skipped_shortage >= 1 && fill.progress.done === fill.progress.need);
  const ack = Engine.completeBuild(state, op, rack.id, false);
  check('shortage ack required', ack.needs_ack === true);
  const built = Engine.completeBuild(state, op, rack.id, true);
  check('built', built.mo.status === 'built');
  check('movements created', state.movements.length >= 40);
  const checker = user(state, 'checker');
  let okBlocked = false;
  try { Engine.setCheckpoint(state, checker, { moId: rack.id, stage: 'cp1', decision: 'ok' }); }
  catch (e) { okBlocked = e.code === 'HAS_DISCREPANCY'; }
  check('checker cannot ok with missing', okBlocked);
  const held = Engine.setCheckpoint(state, checker, { moId: rack.id, stage: 'cp1', decision: 'hold', reason: 'missing', note: 'short line' });
  check('on hold', held.mo.status === 'on_hold_cp1');
  let opRelease = false;
  try { Engine.releaseHold(state, op, { moId: rack.id, how: 'forward' }); } catch (e) { opRelease = e.code === 'FORBIDDEN'; }
  check('operator cannot release', opRelease);
  const sup = user(state, 'supervisor');
  const released = Engine.releaseHold(state, sup, { moId: rack.id, how: 'forward' });
  check('released to checked', released.mo.status === 'checked');
  const delivered = Engine.deliver(state, sup, rack.id);
  check('delivered', delivered.mo.status === 'delivered');
  const pending = Engine.listMovements(state, user(state, 'sap'), 'pending').movements;
  check('sap sees pending', pending.length > 0 && pending.every((m) => m.updated_sap !== 'yes'));
  const one = pending[0];
  let opSap = false;
  try { Engine.updateMovement(state, op, { id: one.id, patch: { updated_sap: 'yes' } }); } catch (e) { opSap = e.code === 'FORBIDDEN'; }
  check('operator cannot mark sap', opSap);
  Engine.updateMovement(state, user(state, 'sap'), { id: one.id, patch: { updated_sap: 'yes' } });
  const still = Engine.listMovements(state, user(state, 'sap'), 'pending').movements;
  check('one less pending', still.length === pending.length - 1);
  const dash = Engine.dashboard(state, sup);
  const row = dash.times.find((t) => t.id === rack.id);
  check('time per kit', row && row.minutes >= 0);
  check('shortages on dash', dash.shortages.some((s) => s.pick_list_no === rack.pick_list_no));
  check('hold counted today', dash.holds_today >= 1);
}

{
  const state = fresh();
  const op = user(state, 'operator');
  const sup = user(state, 'supervisor');
  const rack = state.mos.find((m) => m.kit_type === 'Rack');
  const excess = Engine.createReturn(state, op, { moId: rack.id, type: 'excess', pn: '6060B0000101', qty: 1, reason: 'extra', details: 'One piece left over' });
  check('excess recorded', excess.return_row.status === 'recorded' && excess.movement.location_to === 'STOCK');
  const dmg = Engine.createReturn(state, op, { moId: rack.id, type: 'damaged', pn: '6060B0000102', qty: 1, reason: 'broken', details: 'Bent bracket demo' });
  check('damaged pending', dmg.return_row.status === 'pending' && !dmg.movement);
  let opApprove = false;
  try { Engine.decideReturn(state, op, { id: dmg.return_row.id, decision: 'approve' }); } catch (e) { opApprove = e.code === 'FORBIDDEN'; }
  check('operator cannot approve damage', opApprove);
  const approved = Engine.decideReturn(state, sup, { id: dmg.return_row.id, decision: 'approve' });
  check('damage approved', approved.return_row.status === 'approved' && approved.movement.location_to === 'DAMAGED-CAGE');
  const line = state.mo_lines.find((l) => l.mo_id === rack.id && l.component_pn === '6060B0000101');
  const pending = Engine.requestOverride(state, op, { moId: rack.id, lineId: line.id, qty: 3, reason: 'Label was wrong' });
  check('override waits', pending.pending === true && line.qty_picked === '0');
  Engine.decideOverride(state, sup, { scanId: pending.scan.id, decision: 'approve' });
  check('override applied', line.qty_picked === '3');
}

{
  const state = fresh();
  const text = fs.readFileSync('data/sample-mo-server.csv', 'utf8');
  const parsed = Engine.parseMoCsv(text);
  check('csv lines', parsed.lines.length === 22);
  check('csv model comma', parsed.header.model_rack.indexOf('SERVER DEMO') !== -1);
  const semi = text.replace(/,/g, ';');
  const parsedSemi = Engine.parseMoCsv(semi);
  check('semicolon csv', parsedSemi.lines.length === 22);
  let exists = false;
  try { Engine.createMo(state, user(state, 'supervisor'), parsed.header, parsed.lines); }
  catch (e) { exists = e.code === 'EXISTS' && e.moId; }
  check('duplicate pick list flagged', exists);
  let checkerCreate = false;
  try { Engine.createMo(state, user(state, 'checker'), { pick_list_no: 'PULK6DEMO0099', mo_no: 'MO:100099990099', fg_pn: '5R90FG0009099', kit_type: 'Rack', build_qty: '1', model_rack: 'RACK DEMO' }, [{ component_pn: '6060B0000198', qty_per: '1', total_qty: '1', bin_no: '1A-1', description: 'x' }]); }
  catch (e) { checkerCreate = e.code === 'FORBIDDEN'; }
  check('checker cannot load', checkerCreate);
}

{
  const state = fresh();
  const admin = user(state, 'admin');
  let bad = false;
  try { Engine.resetDemo(state, admin, SEED, 'nope'); } catch (e) { bad = e.code === 'BAD_INPUT'; }
  check('reset needs word', bad);
  Engine.scanPick(state, user(state, 'operator'), { moId: state.mos[0].id, pn: '6060B0000101', qty: 1 });
  Engine.resetDemo(state, admin, SEED, 'RESET');
  check('reset clears scans', state.scans.length === 0);
  check('reset keeps users', state.users.length === 6);
  check('audit has reset', state.audit_log.some((a) => a.action === 'reset_demo'));
  check('audit hides hash', !JSON.stringify(state.audit_log).includes(admin.password_hash));
}

{
  const state = fresh();
  const sup = user(state, 'supervisor');
  const op = user(state, 'operator');
  const rack = state.mos.find((m) => m.kit_type === 'Rack');
  const view = Engine.getMo(state, sup, rack.id);
  const alike = view.lines.find((l) => l.component_pn === '6060B0000101');
  const hv = view.lines.find((l) => l.component_pn === '9N22E0000501');
  const screw = view.lines.find((l) => l.component_pn === '8W10N0001302');
  check('lookalike is one scan', alike && alike.scan_rule === 'REQUIRED_LINE' && alike.flags.includes('shared_bin'));
  check('hv is package scan', hv && hv.scan_rule === 'REQUIRED_PACKAGE' && hv.in_check);
  check('screws are tap only', screw && screw.scan_rule === 'CONFIRM_ONLY' && !screw.in_check);
  const forced = Engine.saveScanRule(state, sup, { pn: '6060B0000101', rule: 'CONFIRM_ONLY', reason: 'try to skip' });
  check('rule saved', forced.scan_rule.rule === 'CONFIRM_ONLY');
  const again = Engine.getMo(state, sup, rack.id).lines.find((l) => l.component_pn === '6060B0000101');
  check('shared bin stays REQUIRED_LINE', again.scan_rule === 'REQUIRED_LINE');
  let opRule = false;
  try { Engine.saveScanRule(state, op, { pn: '8W10N0001302', rule: 'REQUIRED_PACKAGE', reason: 'no' }); }
  catch (e) { opRule = e.code === 'FORBIDDEN'; }
  check('operator cannot edit rule', opRule);
  const tapped = Engine.confirmLine(state, op, { moId: rack.id, lineId: screw.id });
  check('one tap fills screws', tapped.result === 'ok' && state.mo_lines.find((l) => l.id === screw.id).qty_picked === screw.total_qty);
  const blocked = Engine.scanPick(state, op, { moId: rack.id, pn: '6060B0000199' });
  check('blocked scan keeps step', blocked.result === 'wrong_pn' && state.scans.some((s) => s.result === 'wrong_pn' && String(s.note).includes('step:pick')));
  const checkLines = view.lines.filter((l) => l.in_check);
  check('checkpoint is a sample', checkLines.length > 0 && checkLines.length < view.lines.length);
  check('sample includes hv and shared', checkLines.some((l) => l.flags.includes('hv')) && checkLines.some((l) => l.flags.includes('shared_bin')));
  Engine.demoFill(state, op, rack.id);
  Engine.completeBuild(state, op, rack.id, true);
  const checker = user(state, 'checker');
  const opened = Engine.findKit(state, checker, 'PULK6DEMO0001');
  check('kit id opens the mo', opened.mo.id === rack.id);
  let stillBlocked = false;
  try { Engine.setCheckpoint(state, checker, { moId: rack.id, stage: 'cp1', decision: 'ok' }); }
  catch (e) { stillBlocked = e.code === 'HAS_DISCREPANCY'; }
  check('sample must be rescanned', stillBlocked);
  const sample = Engine.getMo(state, checker, rack.id).lines.filter((l) => l.in_check);
  sample.forEach((line) => {
    Engine.scanCheckpoint(state, checker, { moId: rack.id, stage: 'cp1', pn: line.component_pn, qty: Number(line.total_qty) });
  });
  const passed = Engine.setCheckpoint(state, checker, { moId: rack.id, stage: 'cp1', decision: 'ok' });
  check('kit passes without scanning every line', passed.mo.status === 'checked');
  const dash = Engine.dashboard(state, sup);
  check('top error parts', dash.top_parts.some((row) => row.key === '6060B0000199' && row.count >= 1));
}

{
  const state = fresh();
  const op = user(state, 'operator');
  const rack = state.mos.find((m) => m.kit_type === 'Rack');
  Engine.scanPick(state, op, { moId: rack.id, pn: '9N22E0000501', lot: 'LOTDEMO77', qty: 1 });
  const sup = user(state, 'supervisor');
  const foundPn = Engine.searchScans(state, sup, '9n22e0000501');
  check('supervisor search by pn', foundPn.scans.some((row) => row.pn === '9N22E0000501' && row.lot === 'LOTDEMO77' && row.qty === '1' && row.step === 'pick' && row.kit.indexOf(rack.pick_list_no) !== -1 && row.who === 'Demo Operator'));
  const foundLot = Engine.searchScans(state, user(state, 'checker'), 'lotdemo77');
  check('checker search by lot', foundLot.scans.some((row) => row.lot === 'LOTDEMO77' && row.step === 'pick'));
  ['operator', 'sap', 'mpchecker', 'admin'].forEach((role) => {
    let denied = false;
    try { Engine.searchScans(state, user(state, role), '9N22E0000501'); }
    catch (e) { denied = e.code === 'FORBIDDEN'; }
    check(role + ' cannot search parts', denied);
  });
}

console.log(failed ? failed + ' failed' : 'ALL OK');
process.exit(failed ? 1 : 0);
