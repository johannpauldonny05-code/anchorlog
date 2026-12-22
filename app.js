{
// ---------- sample master data (demo) ----------
const SUP = {
  'SUP-07': { name: 'S. Rahman', site: 'Site A – Jetty' },
  'SUP-12': { name: 'K. Fernandes', site: 'Site B – Tank farm' },
  'SUP-15': { name: 'M. Al Amin', site: 'Site C – Substation' }
};
const EMP = [
  { id: 'EMP-1042', name: 'Rahul Menon', role: 'Pipe Fitter', dept: 'Mechanical', shift: 'Day (06:00–14:00)', pay: 'Hourly', projects: ['P-24017', 'P-24045'] },
  { id: 'EMP-1057', name: 'Maria Santos', role: 'Electrician', dept: 'Electrical', shift: 'Day (06:00–14:00)', pay: 'Hourly', projects: ['P-24022', 'P-24052'] },
  { id: 'EMP-1103', name: 'Ahmed Hassan', role: 'Scaffolder', dept: 'Civil', shift: 'Day (07:00–15:30)', pay: 'Hourly', projects: ['P-24031'] },
  { id: 'EMP-1121', name: 'John Okafor', role: 'Welder', dept: 'Mechanical', shift: 'Night (18:00–02:00)', pay: 'Hourly', projects: ['P-24017', 'P-24031', 'P-24045'] },
  { id: 'EMP-1188', name: 'Li Wei', role: 'HSE Officer', dept: 'HSE', shift: 'Day (07:00–17:00)', pay: 'Monthly + OT', projects: ['P-24022', 'P-24045', 'P-24052'] },
  { id: 'EMP-1215', name: 'Daniel Cruz', role: 'Rigger', dept: 'Lifting', shift: 'Day (06:00–14:00)', pay: 'Hourly', projects: ['P-24031', 'P-24052'] },
  { id: 'EMP-1230', name: 'Priya Nair', role: 'Instrument Technician', dept: 'Instrumentation', shift: 'Day (07:00–15:30)', pay: 'Hourly', projects: ['P-24022'] }
];
const PRJ = {
  'P-24017': { name: 'Tank farm upgrade – Zone A', clients: ['C-3107'] },
  'P-24022': { name: 'Substation cabling', clients: ['C-3150', 'C-3152'] },
  'P-24031': { name: 'Jetty refurbishment', clients: ['C-3201'] },
  'P-24045': { name: 'Shutdown maintenance', clients: ['C-3107', 'C-3240'] },
  'P-24052': { name: 'Fire water network', clients: ['C-3260'] }
};
const CLI = { 'C-3107': 'Client Alpha', 'C-3150': 'Client Bravo', 'C-3152': 'Client Bravo – East', 'C-3201': 'Client Charlie', 'C-3240': 'Client Delta', 'C-3260': 'Client Echo' };

// ---------- storage ----------
const K = { pw: 'al.passwords', logs: 'al.logs', upd: 'al.updates', sess: 'al.session' };
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('Could not save on this phone (storage full or blocked).'); return false; } };

// ---------- helpers ----------
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const localInput = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
const parseLocal = (s) => { if (!s) return null; const d = new Date(s); return isNaN(d) ? null : d; };
const dayKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const todayKey = () => dayKey(new Date());
const fmtH = (h) => (Math.round(h * 100) / 100) + ' h';
const fmtT = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
const fmtDay = (d) => dayKey(d) === todayKey() ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const initials = (n) => n.replace(/[^A-Za-z ]/g, ' ').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const num = (v) => { const n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; };
const supLabel = (id) => SUP[id].name + ' (' + id + ')';
const emp = (id) => EMP.find((e) => e.id === id);
let tt;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hide'); clearTimeout(tt); tt = setTimeout(() => t.classList.add('hide'), 2600); }
// Password hashing (v2): PBKDF2-SHA256, random 16-byte salt per password, 310k iterations.
// The v1 format (unsalted SHA-256) is only checked on sign-in, then upgraded to v2.
const PBKDF_ITER = 310000;
const toHex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (h) => Uint8Array.from(h.match(/../g).map((x) => parseInt(x, 16)));
function needSubtle() { if (!(window.crypto && crypto.subtle)) throw new Error('Secure browser crypto is not available. Open AnchorLog over https.'); }
async function legacyHash(pw, id) {
  needSubtle();
  return toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('anchorlog|' + id + '|' + pw)));
}
async function pbkdf2(pw, saltHex, iter) {
  needSubtle();
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: fromHex(saltHex), iterations: iter, hash: 'SHA-256' }, key, 256);
  return toHex(bits);
}
function newRecord(pw) {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  return pbkdf2(pw, salt, PBKDF_ITER).then((h) => ({ v: 2, salt, iter: PBKDF_ITER, hash: h }));
}

// ---------- IRATA hour categories ----------
// Same five areas, in the same order, as the IRATA work and safety statistics workbook.
// Entries with v: 2 store hours under these keys. They add up to the shift length, and ot is
// the part of that total paid as overtime (not extra hours on top).
// Older entries stored rope + nonrope + ot, with no onshore/offshore, so they stay uncategorised.
const CATS = [
  { k: 'onRope', label: 'Onshore on rope', csv: 'Onshore On Ropes' },
  { k: 'onOther', label: 'Onshore other', csv: 'Onshore Other' },
  { k: 'offRope', label: 'Offshore on rope', csv: 'Offshore On Ropes' },
  { k: 'offOther', label: 'Offshore other', csv: 'Offshore Other' },
  { k: 'training', label: 'Training', csv: 'Training' }
];
const sumCats = (x) => CATS.reduce((a, c) => a + (x[c.k] || 0), 0);
const entryHours = (l) => l.v === 2 ? sumCats(l) : l.rope + l.nonrope + l.ot;
function breakdownText(l) {
  if (l.v !== 2) return 'Rope ' + fmtH(l.rope) + ' · Non-rope ' + fmtH(l.nonrope) + ' · OT ' + fmtH(l.ot);
  return CATS.filter((c) => l[c.k] > 0).map((c) => c.label + ' ' + fmtH(l[c.k])).join(' · ') + (l.ot > 0 ? ' · includes OT ' + fmtH(l.ot) : '');
}
// What still needs fixing before a split can be submitted; empty when it is valid.
function splitProblems(total, split, ot) {
  const p = [];
  if (Math.abs(sumCats(split) - total) > 0.001) p.push('make the five categories add up to ' + fmtH(total));
  if (ot > total + 0.001) p.push('keep OT within the total of ' + fmtH(total));
  return p;
}
function categoryTotals(logs) {
  const t = { ot: 0, old: 0, total: 0 };
  CATS.forEach((c) => { t[c.k] = 0; });
  logs.forEach((l) => {
    t.total += entryHours(l); t.ot += l.ot || 0;
    if (l.v === 2) CATS.forEach((c) => { t[c.k] += l[c.k] || 0; }); else t.old += entryHours(l);
  });
  return t;
}

// ---------- state ----------
let me = null; // supervisor id
let mode = 'signin';
let sel = null; // selected employee id
let lastLog = null, lastUpd = null;
let upd = { shift: '' };
let groupBy = 'emp';
let quarter = ''; // quarter shown in Records, e.g. '2026-Q3'

// seed sample entries on first run so lists aren't empty
if (!localStorage.getItem(K.logs)) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  const at = (h, m) => { const x = new Date(d); x.setHours(h, m); return x.toISOString(); };
  save(K.logs, [
    { v: 2, id: 's1', empId: 'EMP-1057', project: 'P-24022', client: 'C-3150', by: 'SUP-07', start: at(6, 0), end: at(14, 0), onRope: 6, onOther: 2, offRope: 0, offOther: 0, training: 0, ot: 0, remarks: '', at: at(14, 10), sample: true },
    { v: 2, id: 's2', empId: 'EMP-1103', project: 'P-24031', client: 'C-3201', by: 'SUP-07', start: at(7, 0), end: at(15, 30), onRope: 0, onOther: 0, offRope: 6.5, offOther: 2, training: 0, ot: 1.5, remarks: 'Stayed back to de-rig at Jetty B after wind stop.', at: at(15, 40), sample: true }
  ]);
  const y = new Date(d); y.setDate(y.getDate() - 1); y.setHours(17, 40);
  save(K.upd, [{ v: 2, id: 'u1', by: 'SUP-12', at: y.toISOString(), date: dayKey(y), shift: 'Day', site: 'Al Bahr Towers, Abu Dhabi', job: 'B1 AS 2072', planned: 'LS', days: 9, reach: '04:45', drop: '07:00', leave: '14:50', l3: 1, l2: 6, l1: 2, crew: 9, mandays: 90, progress: 'Tawazun car park ramp mesh wash down 80% completed.', remarks: 'Good housekeeping at the work area.', photos: 0, sample: true }]);
}

// ---------- navigation ----------
// Ghost loaders: placeholder shapes shown briefly while a screen's content loads.
const SK_MS = 450;
const skRow = () => '<div class="entry" aria-hidden="true"><span class="sk av"></span><div class="grow"><span class="sk" style="width:55%;height:14px"></span><span class="sk" style="width:80%"></span><span class="sk" style="width:40%"></span></div><div class="h"><span class="sk" style="width:44px;height:18px;margin-left:auto"></span><span class="sk" style="width:60px"></span></div></div>';
const skRows = (n) => Array.from({ length: n }, skRow).join('');
const skCard = (n) => '<div class="card" aria-hidden="true"><span class="sk" style="width:60%;height:16px"></span><span class="sk" style="width:85%;margin-bottom:10px"></span>' + skRows(n) + '</div>';
const SKELETONS = {
  home: {},
  log: { todayLogs: () => skRows(2) },
  bulk: {},
  update: { recentUpd: () => skRows(2) },
  records: { recList: () => skCard(2) + skCard(1) }
};
const RENDER = { home: () => renderHome(), log: () => renderLog(), bulk: () => renderBulk(), update: () => renderUpd(), records: () => renderRecords() };
let loadToken = 0;
function go(name) {
  const token = ++loadToken;
  document.querySelectorAll('.screen').forEach((s) => { s.classList.toggle('on', s.id === 's-' + name); s.classList.remove('loading'); s.removeAttribute('aria-busy'); });
  window.scrollTo(0, 0);
  if (!RENDER[name]) return;
  const scr = $('s-' + name), sk = SKELETONS[name];
  scr.classList.add('loading'); scr.setAttribute('aria-busy', 'true');
  Object.keys(sk).forEach((id) => { $(id).innerHTML = sk[id](); });
  if (name === 'update' && !updTouched) prefillUpd(); // fields fill at once; only the list waits
  if (name === 'bulk' && !$('bProject').value) resetBulk(); // untouched form: start again from today's date
  if (name === 'log' || name === 'bulk' || name === 'update') { RENDER[name](); Object.keys(sk).forEach((id) => { $(id).innerHTML = sk[id](); }); } // form is usable at once; only the list waits
  setTimeout(() => {
    if (token !== loadToken) return;
    RENDER[name]();
    scr.classList.remove('loading'); scr.removeAttribute('aria-busy');
  }, SK_MS);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  if (b.dataset.reset) resetLog();
  go(b.dataset.go);
});

// ---------- login ----------
function setMode(m) {
  mode = m;
  const c = m === 'create';
  $('loginTitle').textContent = c ? 'Create your password' : 'Sign in';
  $('loginIntro').textContent = c ? 'First time on this phone? Enter your supervisor ID and choose a password.' : 'Use your supervisor ID and the password you created.';
  $('pwLabel').textContent = c ? 'New password' : 'Password';
  $('pw').autocomplete = c ? 'new-password' : 'current-password';
  $('pw2Wrap').classList.toggle('hide', !c);
  $('loginBtn').textContent = c ? 'Create password and sign in' : 'Sign in';
  $('switchPrompt').textContent = c ? 'Already have a password?' : 'First time here?';
  $('switchMode').textContent = c ? 'Sign in' : 'Create your password';
  $('forgot').classList.toggle('hide', c);
  msg('');
}
function msg(t, ok) { $('loginMsg').innerHTML = t ? '<div class="' + (ok ? 'ok' : 'err') + '">' + esc(t) + '</div>' : ''; }
$('switchMode').onclick = () => setMode(mode === 'create' ? 'signin' : 'create');
$('showPw').onclick = () => { const p = $('pw'), show = p.type === 'password'; p.type = show ? 'text' : 'password'; $('pw2').type = p.type; $('showPw').textContent = show ? 'Hide' : 'Show'; };
// Self-service reset removed: it let anyone holding the phone wipe a password without proving who they are.
$('forgot').onclick = () => { msg('To reset a password, contact the office. Only the office can reset it.'); };
// Throttle: after 5 wrong passwords, wait 30 s, doubling each time (max 1 h). Stored on the phone,
// so it slows casual guessing; a real lockout must be enforced on the office server.
const THROTTLE_KEY = 'al.throttle', MAX_FAILS = 5;
const throttleOf = (id) => load(THROTTLE_KEY, {})[id] || { n: 0, until: 0 };
function recordFail(id) {
  const t = load(THROTTLE_KEY, {}), s = t[id] || { n: 0, until: 0 };
  s.n += 1;
  if (s.n >= MAX_FAILS) s.until = Date.now() + Math.min(Math.pow(2, s.n - MAX_FAILS) * 30000, 3600000);
  t[id] = s; save(THROTTLE_KEY, t);
}
function clearFails(id) { const t = load(THROTTLE_KEY, {}); delete t[id]; save(THROTTLE_KEY, t); }
const normId = (v) => v.trim().toUpperCase().replace(/^SUP(\d)/, 'SUP-$1');
$('loginForm').onsubmit = async (e) => {
  e.preventDefault();
  const id = normId($('supId').value);
  const pw = $('pw').value;
  try {
    if (mode === 'create') {
      if (!SUP[id]) { msg('Supervisor ID not found. Demo IDs are SUP-07, SUP-12 and SUP-15.'); return; }
      const pws = load(K.pw, {});
      if (pws[id]) { msg(id + ' already has a password on this phone. Sign in instead.'); return; }
      if (pw.length < 10) { msg('Password must be at least 10 characters.'); return; }
      if (pw !== $('pw2').value) { msg('The two passwords do not match.'); return; }
      pws[id] = await newRecord(pw); save(K.pw, pws);
    } else {
      const st = throttleOf(id);
      if (st.until > Date.now()) { msg('Too many wrong attempts. Wait ' + Math.ceil((st.until - Date.now()) / 1000) + ' seconds and try again.'); return; }
      const pws = load(K.pw, {}), rec = SUP[id] ? pws[id] : null;
      // Same message for unknown ID, missing password and wrong password: no account enumeration.
      if (!rec) { msg('ID or password is wrong.'); recordFail(id); return; }
      const ok = typeof rec === 'string'
        ? (await legacyHash(pw, id)) === rec
        : (await pbkdf2(pw, rec.salt, rec.iter)) === rec.hash;
      if (!ok) { recordFail(id); msg('ID or password is wrong.'); return; }
      if (typeof rec === 'string') { pws[id] = await newRecord(pw); save(K.pw, pws); } // upgrade v1 -> v2
    }
  } catch (err) { msg(err.message || 'Sign-in failed.'); return; }
  clearFails(id);
  me = id;
  const keep = $('keep').checked;
  const sess = JSON.stringify({ id, exp: Date.now() + (keep ? 7 * 86400000 : 12 * 3600000) });
  try { (keep ? localStorage : sessionStorage).setItem(K.sess, sess); (keep ? sessionStorage : localStorage).removeItem(K.sess); } catch (err) {}
  $('pw').value = ''; $('pw2').value = '';
  resetLog(); resetBulk(); resetUpd();
  go('home');
};
$('signOut').onclick = () => { try { localStorage.removeItem(K.sess); sessionStorage.removeItem(K.sess); } catch (e) {} me = null; setMode('signin'); go('login'); };

// ---------- home ----------
function todays(list) { return list.filter((x) => dayKey(new Date(x.at)) === todayKey()); }
function renderHome() {
  const s = SUP[me];
  $('hInit').textContent = initials(s.name);
  $('t-home').textContent = 'Welcome, ' + s.name;
  $('hSub').textContent = me + ' · ' + s.site;
  $('hDate').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const logs = todays(load(K.logs, [])).filter((l) => l.by === me);
  const ups = todays(load(K.upd, [])).filter((u) => u.by === me);
  const hrs = logs.reduce((a, l) => a + entryHours(l), 0);
  $('hHours').textContent = logs.length ? logs.length + ' logged by you today' : 'Nothing logged by you today';
  $('hUpd').textContent = ups.length ? 'Sent today at ' + fmtT(new Date(ups[ups.length - 1].at)) : 'Not sent today';
  $('gE').textContent = logs.length; $('gH').textContent = Math.round(hrs * 10) / 10; $('gU').textContent = ups.length ? 'Sent' : 'No';
  $('hFoot').textContent = 'Everything you submit is saved under your name, ' + supLabel(me) + '.';
  installTip();
}
function installTip() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const el = $('installTip');
  if (standalone) { el.classList.add('hide'); return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  el.innerHTML = ios ? '<strong>Add AnchorLog to your home screen:</strong> in Safari tap the Share button, then "Add to Home Screen".'
    : '<strong>Install AnchorLog:</strong> open the browser menu (⋮) and tap "Install app" or "Add to Home screen".' + (deferred ? '<button class="btn small" id="doInstall">Install now</button>' : '');
  el.classList.remove('hide');
  const b = $('doInstall'); if (b) b.onclick = async () => { deferred.prompt(); await deferred.userChoice; deferred = null; installTip(); };
}
let deferred = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; if (me) installTip(); });

// ---------- log hours ----------
function resetLog() {
  sel = null; $('q').value = '';
  const s = new Date(); s.setHours(7, 0, 0, 0); const en = new Date(s); en.setHours(17, 0);
  $('start').value = localInput(s); $('end').value = localInput(en);
  [...CATS.map((c) => c.k), 'ot', 'remarks'].forEach((k) => $(k).value = '');
  $('logErr').classList.add('hide');
  fillProjects();
}
function duration() { const a = parseLocal($('start').value), b = parseLocal($('end').value); return a && b ? (b - a) / 3600000 : 0; }
function renderSearch() {
  const q = $('q').value.trim().toLowerCase();
  const m = q ? EMP.filter((e) => e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q)).slice(0, 5) : [];
  $('results').innerHTML = m.map((e) => '<button type="button" role="option" data-emp="' + esc(e.id) + '"><span class="av">' + esc(initials(e.name)) + '</span><span><strong>' + esc(e.name) + '</strong><small>' + esc(e.id) + ' · ' + esc(e.role) + '</small></span></button>').join('');
  $('results').classList.toggle('hide', !m.length);
  $('noMatch').classList.toggle('hide', !q || m.length > 0);
}
let searchT;
$('q').oninput = () => {
  clearTimeout(searchT);
  if (!$('q').value.trim()) { renderSearch(); return; }
  $('noMatch').classList.add('hide');
  $('results').innerHTML = Array.from({ length: 3 }, () => '<div class="emp" aria-hidden="true" style="padding:10px 12px;border-bottom:1px solid #EEF1F4"><span class="sk av"></span><div class="grow"><span class="sk" style="width:50%;height:14px"></span><span class="sk" style="width:70%"></span></div></div>').join('');
  $('results').classList.remove('hide');
  searchT = setTimeout(renderSearch, 250);
};
$('results').onclick = (e) => { const b = e.target.closest('[data-emp]'); if (b) pickEmp(b.dataset.emp); };
function pickEmp(id) {
  sel = id; const e = emp(id);
  $('q').value = e.name; $('results').classList.add('hide');
  fillProjects();
  if (e.projects.length === 1) { $('project').value = e.projects[0]; fillClients(); }
  renderLog();
}
function renderEmp() {
  const e = sel && emp(sel);
  $('empSearch').classList.toggle('hide', !!e);
  $('empCard').classList.toggle('hide', !e);
  if (!e) return;
  $('empCard').innerHTML = '<div class="emp"><span class="av">' + esc(initials(e.name)) + '</span><div class="grow"><strong>' + esc(e.name) + '</strong><div class="hint">' + esc(e.id) + '</div></div><button type="button" class="link" id="chgEmp">Change</button></div>' +
    '<div class="kv"><div><span>Designation</span>' + esc(e.role) + '</div><div><span>Department</span>' + esc(e.dept) + '</div><div><span>Shift</span>' + esc(e.shift) + '</div><div><span>Pay type</span>' + esc(e.pay) + '</div></div>' +
    '<div style="margin-top:12px"><span class="hint">Assigned projects</span><div>' + e.projects.map((p) => '<span class="tag">' + esc(p) + ' · ' + esc(PRJ[p].name) + '</span>').join('') + '</div></div>';
  $('chgEmp').onclick = () => { sel = null; $('q').value = ''; fillProjects(); renderLog(); $('q').focus(); };
}
function fillProjects() {
  const e = sel && emp(sel);
  const ids = e ? e.projects : Object.keys(PRJ);
  const cur = $('project').value;
  $('project').innerHTML = '<option value="">' + (e ? 'Select project' : 'Select an employee first') + '</option>' + ids.map((p) => '<option value="' + p + '">' + p + ' – ' + esc(PRJ[p].name) + '</option>').join('');
  $('project').disabled = !e;
  if (ids.includes(cur)) $('project').value = cur;
  fillClients();
}
function fillClients() {
  const p = $('project').value; const ids = p ? PRJ[p].clients : [];
  const cur = $('client').value;
  $('client').innerHTML = '<option value="">' + (p ? 'Select client' : 'Select a project first') + '</option>' + ids.map((c) => '<option value="' + c + '">' + c + ' – ' + esc(CLI[c]) + '</option>').join('');
  $('client').disabled = !p;
  if (ids.length === 1) $('client').value = ids[0]; else if (ids.includes(cur)) $('client').value = cur;
  $('clientHint').textContent = !p ? '' : ids.length === 1 ? 'Filled in: this project has one client.' : 'This project has ' + ids.length + ' clients.';
}
$('project').onchange = () => { fillClients(); renderLog(); };
$('client').onchange = renderLog;
['start', 'end'].forEach((k) => $(k).oninput = () => { const d = duration(); if (d > 0) $('slider').value = Math.min(16, Math.max(0.5, Math.round(d * 2) / 2)); renderLog(); });
$('slider').oninput = () => { const a = parseLocal($('start').value); if (!a) return; $('end').value = localInput(new Date(a.getTime() + $('slider').value * 3600000)); renderLog(); };
[...CATS.map((c) => c.k), 'ot'].forEach((k) => $(k).oninput = renderLog);
$('remarks').oninput = () => { $('rc').textContent = $('remarks').value.length + ' / 500 characters'; };
function check() {
  const d = duration(), split = {}, ot = num($('ot').value);
  CATS.forEach((c) => { split[c.k] = num($(c.k).value); });
  const sum = sumCats(split);
  const problems = [];
  if (!sel) problems.push('choose an employee');
  if (d <= 0) problems.push('fix the working time');
  else if (d > 24) problems.push('keep the shift under 24 hours');
  else problems.push(...splitProblems(d, split, ot));
  if (!$('project').value) problems.push('pick a project');
  if (!$('client').value) problems.push('pick a client');
  return { d, split, ot, sum, problems };
}
function showBreakdown(el, c) {
  const good = c.d > 0 && Math.abs(c.sum - c.d) < 0.001;
  el.className = 'sum ' + (good ? 'good' : 'bad');
  el.textContent = good ? '✓ Categories match total: ' + fmtH(c.sum) : c.sum === 0 ? 'Enter hours in one or more categories (' + fmtH(0) + ' of ' + fmtH(Math.max(c.d, 0)) + ')' : (c.sum > c.d ? 'Too many hours: ' : 'Missing hours: ') + fmtH(c.sum) + ' of ' + fmtH(Math.max(c.d, 0)) + ' (' + (c.sum > c.d ? '+' : '−') + fmtH(Math.abs(c.d - c.sum)) + ')';
}
function renderLog() {
  $('lToday').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  $('lBy').textContent = 'Logged by ' + supLabel(me);
  renderEmp();
  const c = check();
  $('timeErr').classList.toggle('hide', c.d > 0);
  $('durLabel').textContent = c.d > 0 ? fmtH(c.d) : '–';
  $('mustAdd').textContent = c.d > 0 ? 'Must add up to ' + fmtH(c.d) : '';
  showBreakdown($('bd'), c);
  $('otErr').classList.toggle('hide', !(c.d > 0 && c.ot > c.d + 0.001));
  $('submitLog').disabled = c.problems.length > 0;
  $('submitHint').textContent = c.problems.length ? 'To submit: ' + c.problems.join(', ') + '.' : 'Ready to submit under your name.';
  renderTodayLogs();
}
function entryHtml(l) {
  const e = emp(l.empId) || { name: l.empId }, s = new Date(l.start), en = new Date(l.end), tot = entryHours(l);
  return '<div class="entry"><span class="av">' + esc(initials(e.name)) + '</span><div class="grow"><strong>' + esc(e.name) + '</strong><span class="meta">' + esc(l.empId) + ' · ' + esc(l.project) + ' · ' + esc(l.client) + '</span><span class="meta">' + esc(breakdownText(l)) + '</span><div class="by">Logged by ' + esc(SUP[l.by] ? supLabel(l.by) : l.by) + (l.sample ? ' · sample' : '') + '</div>' + (l.remarks ? '<q>' + esc(l.remarks) + '</q>' : '') + '</div><div class="h"><strong>' + fmtH(tot) + '</strong><small>' + fmtDay(s) + '</small><small>' + fmtT(s) + '–' + fmtT(en) + '</small></div></div>';
}
function renderTodayLogs() {
  const logs = todays(load(K.logs, [])).reverse();
  const tot = logs.reduce((a, l) => a + entryHours(l), 0);
  $('logSum').textContent = logs.length ? logs.length + ' entries · ' + fmtH(tot) : '';
  $('todayLogs').innerHTML = logs.length ? logs.map(entryHtml).join('') : '<p class="empty">No hours logged today yet.</p>';
}
$('logForm').onsubmit = (e) => {
  e.preventDefault();
  const c = check();
  if (c.problems.length) { $('logErr').textContent = 'Please ' + c.problems.join(', ') + '.'; $('logErr').classList.remove('hide'); return; }
  const entry = { v: 2, id: 'L' + Date.now(), empId: sel, project: $('project').value, client: $('client').value, by: me, start: parseLocal($('start').value).toISOString(), end: parseLocal($('end').value).toISOString(), ...c.split, ot: c.ot, remarks: $('remarks').value.trim().slice(0, 500), at: new Date().toISOString() };
  const logs = load(K.logs, []); logs.push(entry);
  if (!save(K.logs, logs)) return;
  lastLog = entry;
  const e2 = emp(entry.empId), s = new Date(entry.start), en = new Date(entry.end);
  const rows = [['Logged by', supLabel(me)], ['Employee', e2.name + ' (' + e2.id + ')'], ['Time', fmtDay(s) + ' ' + fmtT(s) + ' – ' + fmtDay(en) + ' ' + fmtT(en)], ['Hours', fmtH(c.sum)], ['Breakdown', breakdownText(entry)], ['Project', entry.project + ' – ' + PRJ[entry.project].name], ['Client', entry.client + ' – ' + CLI[entry.client]]];
  if (entry.remarks) rows.push(['Remarks', entry.remarks]);
  $('logOkList').innerHTML = rows.map(([k, v]) => '<div><span>' + esc(k) + '</span><span>' + esc(v) + '</span></div>').join('');
  go('logok');
};

// ---------- bulk attendance (one project, many employees) ----------
// bulk.picked: ticked employee ids. bulk.own: id -> that person's own times and hours, when they differ from the group.
let bulk = { picked: new Set(), own: {} };
const NO_HOURS = Object.fromEntries([...CATS.map((c) => c.k), 'ot'].map((k) => [k, '']));
const crewOf = (project) => EMP.filter((e) => e.projects.includes(project));
function resetBulk() {
  bulk = { picked: new Set(), own: {} };
  $('bProject').innerHTML = '<option value="">Select project</option>' + Object.keys(PRJ).map((p) => '<option value="' + esc(p) + '">' + esc(p) + ' – ' + esc(PRJ[p].name) + '</option>').join('');
  const s = new Date(); s.setHours(7, 0, 0, 0); const en = new Date(s); en.setHours(17, 0);
  $('bStart').value = localInput(s); $('bEnd').value = localInput(en); $('bSlider').value = 10;
  $('bHours').innerHTML = hoursHtml(NO_HOURS); $('bRemarks').value = '';
  $('bRc').textContent = '0 / 500 characters';
  $('bulkErr').classList.add('hide');
  fillBulkClients(); renderBulkList();
}
function fillBulkClients() {
  const p = $('bProject').value, ids = p ? PRJ[p].clients : [];
  $('bClient').innerHTML = '<option value="">' + (p ? 'Select client' : 'Select a project first') + '</option>' + ids.map((c) => '<option value="' + esc(c) + '">' + esc(c) + ' – ' + esc(CLI[c]) + '</option>').join('');
  $('bClient').disabled = !p;
  if (ids.length === 1) $('bClient').value = ids[0];
  $('bClientHint').textContent = !p ? '' : ids.length === 1 ? 'Filled in: this project has one client.' : 'This project has ' + ids.length + ' clients.';
}
function groupHours() {
  const v = { start: $('bStart').value, end: $('bEnd').value, remarks: '' };
  $('bHours').querySelectorAll('[data-f]').forEach((i) => { v[i.dataset.f] = i.value; });
  return v;
}
function hoursOf(v) {
  const a = parseLocal(v.start), b = parseLocal(v.end), d = a && b ? (b - a) / 3600000 : 0;
  const split = Object.fromEntries(CATS.map((c) => [c.k, num(v[c.k])])), ot = num(v.ot), sum = sumCats(split);
  const problem = d <= 0 ? 'fix the working time' : d > 24 ? 'keep the shift under 24 hours' : splitProblems(d, split, ot).join(' and ');
  return { a, b, d, split, ot, sum, problem };
}
const personHours = (id) => hoursOf(bulk.own[id] || groupHours());
// An entry already on this phone that covers part of the same time, so nobody is logged twice.
function clashOf(id, h, logs) {
  return h.d > 0 ? logs.find((l) => l.empId === id && new Date(l.start) < h.b && new Date(l.end) > h.a) : undefined;
}
const clashText = (l) => { const s = new Date(l.start); return 'Already logged ' + fmtDay(s) + ' ' + fmtT(s) + '–' + fmtT(new Date(l.end)) + ' on ' + l.project; };
const fieldHtml = (v, k, label, attrs) => '<label class="hint">' + label + '<input data-f="' + k + '" value="' + esc(v[k]) + '" ' + attrs + '></label>';
// The five IRATA categories, their running total and OT. Used for the group and for each adjusted person.
function hoursHtml(v) {
  const f = (k, label) => fieldHtml(v, k, label, 'type="number" inputmode="decimal" min="0" step="0.5" placeholder="0"');
  return '<fieldset class="cat"><legend>Onshore</legend><div class="two">' + f('onRope', 'On rope') + f('onOther', 'Other (non-rope)') + '</div></fieldset>' +
    '<fieldset class="cat"><legend>Offshore</legend><div class="two">' + f('offRope', 'On rope') + f('offOther', 'Other (non-rope)') + '</div></fieldset>' +
    '<fieldset class="cat"><legend>Training and overtime</legend><div class="two">' + f('training', 'Training') + f('ot', 'OT (part of total)') + '</div></fieldset><div class="sum" data-bd></div>';
}
function ownHtml(id) {
  const v = bulk.own[id];
  return '<div class="own hours" data-own="' + esc(id) + '">' + fieldHtml(v, 'start', 'Start', 'type="datetime-local" step="300"') + fieldHtml(v, 'end', 'End', 'type="datetime-local" step="300"') + hoursHtml(v) +
    '<label class="hint">Remark for this person (optional)<textarea data-f="remarks" maxlength="500" style="min-height:64px" placeholder="Leave empty to use the group remark">' + esc(v.remarks) + '</textarea></label></div>';
}
// Rebuilds the list. Only for ticking and opening rows: typing goes through renderBulk, which keeps the keyboard open.
function renderBulkList() {
  const p = $('bProject').value;
  $('bTools').classList.toggle('hide', !p);
  $('bList').innerHTML = !p ? '<p class="empty">Select a project to see its employees.</p>' : crewOf(p).map((e) => {
    const on = bulk.picked.has(e.id), own = !!bulk.own[e.id];
    return '<div class="pick" data-row="' + esc(e.id) + '"><div class="pickrow"><label><input type="checkbox" data-pick="' + esc(e.id) + '"' + (on ? ' checked' : '') + '><span class="grow"><strong>' + esc(e.name) + '</strong><small>' + esc(e.id) + ' · ' + esc(e.role) + '</small><small data-status></small></span></label>' +
      (on ? '<button type="button" class="link" data-adjust="' + esc(e.id) + '" aria-label="' + (own ? 'Use group hours for ' : 'Adjust hours for ') + esc(e.name) + '">' + (own ? 'Use group' : 'Adjust') + '</button>' : '') + '</div>' + (on && own ? ownHtml(e.id) : '') + '</div>';
  }).join('');
}
function bulkProblems(logs) {
  const p = [], ids = [...bulk.picked];
  if (!$('bProject').value) p.push('pick a project');
  else if (!$('bClient').value) p.push('pick a client');
  if (!ids.length) p.push('tick at least one employee');
  const g = hoursOf(groupHours());
  if (g.problem && (!ids.length || ids.some((id) => !bulk.own[id]))) p.push(g.problem);
  ids.forEach((id) => {
    const h = personHours(id);
    if (bulk.own[id] && h.problem) p.push(h.problem + ' for ' + emp(id).name);
    else if (clashOf(id, h, logs)) p.push('untick ' + emp(id).name + ' or change their time (already logged)');
  });
  return p;
}
function renderBulk() {
  $('bToday').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  $('bBy').textContent = 'Logged by ' + supLabel(me);
  const logs = load(K.logs, []), g = hoursOf(groupHours()), n = bulk.picked.size;
  $('bTimeErr').classList.toggle('hide', g.d > 0);
  $('bDur').textContent = g.d > 0 ? fmtH(g.d) : '–';
  $('bMustAdd').textContent = g.d > 0 ? 'Must add up to ' + fmtH(g.d) : '';
  showBreakdown($('bHours').querySelector('[data-bd]'), g);
  $('bCount').textContent = n + ' of ' + crewOf($('bProject').value).length + ' selected';
  $('bNone').disabled = !n;
  document.querySelectorAll('#bList [data-row]').forEach((row) => {
    const id = row.dataset.row, h = personHours(id), clash = clashOf(id, h, logs), st = row.querySelector('[data-status]'), bd = row.querySelector('[data-bd]');
    st.className = clash ? 'warn' : 'by';
    st.textContent = clash ? clashText(clash) : bulk.picked.has(id) && h.d > 0 ? (bulk.own[id] ? 'Own hours: ' : 'Group hours: ') + fmtT(h.a) + '–' + fmtT(h.b) + ', ' + fmtH(h.d) : '';
    if (bd) showBreakdown(bd, h);
  });
  const p = bulkProblems(logs);
  $('submitBulk').disabled = p.length > 0;
  $('submitBulk').textContent = n ? 'Submit hours for ' + n + (n === 1 ? ' employee' : ' employees') : 'Submit hours';
  $('bulkHint').textContent = p.length ? 'To submit: ' + p.join(', ') + '.' : 'Ready to submit under your name.';
}
$('bProject').onchange = () => { bulk = { picked: new Set(), own: {} }; fillBulkClients(); renderBulkList(); renderBulk(); };
$('bClient').onchange = renderBulk;
$('bAll').onclick = () => {
  const logs = load(K.logs, []); let skipped = 0;
  crewOf($('bProject').value).forEach((e) => { if (bulk.picked.has(e.id)) return; if (clashOf(e.id, personHours(e.id), logs)) skipped++; else bulk.picked.add(e.id); });
  if (skipped) toast(skipped + (skipped === 1 ? ' employee' : ' employees') + ' skipped: already logged for this time.');
  renderBulkList(); renderBulk();
};
$('bNone').onclick = () => { bulk = { picked: new Set(), own: {} }; renderBulkList(); renderBulk(); };
$('bList').addEventListener('change', (e) => {
  const id = e.target.dataset.pick; if (!id) return;
  if (e.target.checked) bulk.picked.add(id); else { bulk.picked.delete(id); delete bulk.own[id]; }
  renderBulkList(); renderBulk();
  document.querySelector('#bList [data-pick="' + id + '"]').focus();
});
$('bList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-adjust]'); if (!b) return;
  const id = b.dataset.adjust;
  if (bulk.own[id]) delete bulk.own[id]; else bulk.own[id] = groupHours();
  renderBulkList(); renderBulk();
  document.querySelector('#bList [data-adjust="' + id + '"]').focus();
});
$('bList').addEventListener('input', (e) => {
  const box = e.target.closest('[data-own]'); if (!box) return;
  bulk.own[box.dataset.own][e.target.dataset.f] = e.target.value; renderBulk();
});
['bStart', 'bEnd'].forEach((k) => $(k).oninput = () => { const d = hoursOf(groupHours()).d; if (d > 0) $('bSlider').value = Math.min(16, Math.max(0.5, Math.round(d * 2) / 2)); renderBulk(); });
$('bSlider').oninput = () => { const a = parseLocal($('bStart').value); if (!a) return; $('bEnd').value = localInput(new Date(a.getTime() + $('bSlider').value * 3600000)); renderBulk(); };
$('bHours').addEventListener('input', renderBulk);
$('bRemarks').oninput = () => { $('bRc').textContent = $('bRemarks').value.length + ' / 500 characters'; };
$('bulkForm').onsubmit = (e) => {
  e.preventDefault();
  const logs = load(K.logs, []), p = bulkProblems(logs);
  if (p.length) { $('bulkErr').textContent = 'Please ' + p.join(', ') + '.'; $('bulkErr').classList.remove('hide'); return; }
  const project = $('bProject').value, client = $('bClient').value, now = new Date(), shared = $('bRemarks').value.trim();
  // One ordinary entry per person, so records, totals and the export treat them like any other entry.
  const added = [...bulk.picked].map((id, i) => {
    const h = personHours(id), own = bulk.own[id];
    return { v: 2, id: 'L' + now.getTime() + '-' + i, empId: id, project, client, by: me, start: h.a.toISOString(), end: h.b.toISOString(), ...h.split, ot: h.ot, remarks: ((own && own.remarks.trim()) || shared).slice(0, 500), at: now.toISOString() };
  });
  if (!save(K.logs, logs.concat(added))) return;
  $('t-bulkok').textContent = 'Hours logged for ' + added.length + (added.length === 1 ? ' employee' : ' employees');
  $('bulkOkText').textContent = project + ' – ' + PRJ[project].name + ' · ' + client + ' – ' + CLI[client];
  $('bulkOkList').innerHTML = added.map(entryHtml).join('');
  resetBulk();
  go('bulkok');
};
$('bulkRecords').onclick = () => { groupBy = 'prj'; go('records'); };

// ---------- daily update (matches the WhatsApp daily report template) ----------
const UF = ['uDate', 'uSite', 'uJob', 'uPlanned', 'uDays', 'uReach', 'uDrop', 'uLeave', 'uL3', 'uL2', 'uL1', 'uMandays', 'uProgress', 'uRemarks'];
const int = (v) => { const n = parseInt(v, 10); return isFinite(n) && n > 0 ? n : 0; };
const two = (n) => String(n).padStart(2, '0');
const dmy = (iso) => { const [y, m, d] = String(iso || '').split('-'); return d && m && y ? d + '-' + m + '-' + y : ''; };
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 86400000);
let updTouched = false, mdEdited = false, daysEdited = false;
function crew() { return int($('uL3').value) + int($('uL2').value) + int($('uL1').value); }
function myReports() { return load(K.upd, []).filter((u) => u.by === me && u.v === 2); }
// Last report of mine for this job, on an earlier date than the one being written
function prevReport(job, date, sameDayOk) {
  const j = String(job || '').trim().toUpperCase();
  return myReports().filter((u) => u.job.toUpperCase() === j && (sameDayOk ? u.date <= date : u.date < date)).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at))[0];
}
function suggestMandays() {
  const date = $('uDate').value, prev = prevReport($('uJob').value, date);
  const base = prev && prev.date.slice(0, 7) === date.slice(0, 7) ? int(prev.mandays) : 0;
  return { value: base + crew(), prev: base ? prev : null };
}
function updMandays() {
  if (mdEdited) { $('mdHint').textContent = 'Typed by you.'; return; }
  const s = suggestMandays();
  $('uMandays').value = s.value || '';
  $('mdHint').textContent = s.prev ? 'Filled in: ' + s.prev.mandays + ' up to ' + dmy(s.prev.date) + ' + today\'s crew of ' + crew() + '. Change it if it\'s wrong.' : 'Filled in from today\'s crew (first report this month for this job). Change it if it\'s wrong.';
}
function updDays() {
  if (daysEdited) return;
  const prev = prevReport($('uJob').value, $('uDate').value, true);
  $('uDays').value = prev && prev.days !== '' ? int(prev.days) + daysBetween(prev.date, $('uDate').value) : '';
}
function prefillUpd() {
  const today = todayKey();
  $('uDate').value = today;
  upd.shift = new Date().getHours() >= 15 || new Date().getHours() < 3 ? 'Night' : 'Day';
  const last = myReports().sort((a, b) => b.at.localeCompare(a.at))[0];
  if (last) {
    $('uSite').value = last.site; $('uJob').value = last.job; $('uPlanned').value = last.planned;
    updDays();
    $('jobHint').textContent = 'Site and job filled in from your last report (' + dmy(last.date) + '). Change them if you moved site.';
    $('jobHint').classList.remove('hide');
  } else { $('uSite').value = SUP[me] ? SUP[me].site : ''; $('jobHint').classList.add('hide'); }
  updMandays();
}
function resetUpd() {
  upd = { shift: '' }; updTouched = false; mdEdited = false; daysEdited = false;
  UF.forEach((k) => $(k).value = '');
  $('uPhotos').value = '';
  $('jobHint').classList.add('hide');
  $('updErr').classList.add('hide');
}
function chipsHtml(key, opts) { return opts.map((o) => '<button type="button" class="chip" data-k="' + key + '" data-v="' + esc(o) + '" aria-pressed="' + (upd[key] === o) + '">' + esc(o) + '</button>').join(''); }
document.addEventListener('click', (e) => { const b = e.target.closest('.chip[data-k]'); if (!b) return; upd[b.dataset.k] = b.dataset.v; updTouched = true; renderUpd(); });
$('addHk').onclick = () => { const t = 'Good housekeeping at the work area.'; const r = $('uRemarks'); if (!r.value.includes(t)) r.value = (r.value.trim() ? r.value.trim() + '\n' : '') + t; updTouched = true; renderUpd(); };
function updProblems() {
  const p = [];
  if (!$('uDate').value) p.push('pick the date');
  if (!upd.shift) p.push('pick day or night shift');
  if (!$('uSite').value.trim()) p.push('enter the site');
  if (!$('uJob').value.trim()) p.push('enter the job no');
  if (!crew()) p.push('enter the crew (L3, L2, L1)');
  if (!$('uProgress').value.trim()) p.push('write today\'s progress');
  return p;
}
function renderUpd() {
  $('uToday').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  $('uBy').textContent = 'Sent by ' + supLabel(me);
  $('shift').innerHTML = chipsHtml('shift', ['Day', 'Night']);
  $('crewTotal').textContent = two(crew());
  const n = $('uPhotos').files.length; $('photoNote').textContent = (n ? n + ' photo' + (n > 1 ? 's' : '') + ' selected. ' : '') + 'In the demo, photos are counted but not stored. Attach them in WhatsApp.';
  const p = updProblems();
  $('sendUpd').disabled = p.length > 0;
  $('updHint').textContent = p.length ? 'To save: ' + p.join(', ') + '.' : 'Ready. Saved under your name.';
  const ups = load(K.upd, []).filter((u) => u.v === 2).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  $('recentUpd').innerHTML = ups.length ? ups.map((u) => '<div class="entry"><div class="grow"><strong>' + esc(u.site) + '</strong> <span class="hint">' + esc(dmy(u.date)) + ' · ' + esc(u.shift) + '</span><span class="meta">Job ' + esc(u.job) + ' · crew ' + two(u.crew) + ' · ' + esc(SUP[u.by] ? supLabel(u.by) : u.by) + (u.sample ? ' · sample' : '') + '</span><span class="meta" style="color:var(--ink)">' + esc(u.progress) + '</span></div></div>').join('') : '<p class="empty">No reports yet.</p>';
}
$('updForm').addEventListener('input', (e) => {
  updTouched = true;
  if (e.target.id === 'uMandays') mdEdited = $('uMandays').value !== '';
  if (e.target.id === 'uDays') daysEdited = $('uDays').value !== '';
  if (['uJob', 'uDate'].includes(e.target.id)) updDays();
  if (['uL3', 'uL2', 'uL1', 'uJob', 'uDate'].includes(e.target.id)) updMandays();
  renderUpd();
});
$('uPhotos').addEventListener('change', renderUpd);
function waText(u) {
  const L = [
    'Date: ' + dmy(u.date) + ' (' + u.shift + ' shift).',
    'Site: ' + u.site,
    'Job no: ' + u.job + '.',
    u.planned && 'Planned job duration: ' + u.planned + '.',
    u.days !== '' && 'Current duration: ' + u.days + ' days.',
    u.reach && 'Reaching time at site: ' + u.reach,
    u.drop && 'First drop started: ' + u.drop,
    u.leave && 'Leaving time from site: ' + u.leave,
    'Man power breakdowns',
    ' L3 - ' + two(u.l3),
    ' L2 - ' + two(u.l2),
    ' L1 - ' + two(u.l1),
    'Total Crew- ' + two(u.crew),
    u.mandays !== '' && 'Total mandays: ' + u.mandays + ' for this month.',
    'Today\'s progress report :- ',
    u.progress.split('\n').map((x) => '  ' + x.trim()).join('\n'),
    u.remarks,
    u.photos && '(' + u.photos + ' photo' + (u.photos > 1 ? 's' : '') + ' to follow)'
  ];
  return L.filter(Boolean).join('\n');
}
$('updForm').onsubmit = (e) => {
  e.preventDefault();
  const p = updProblems();
  if (p.length) { $('updErr').textContent = 'Please ' + p.join(', ') + '.'; $('updErr').classList.remove('hide'); return; }
  const v = (k) => $(k).value.trim();
  const u = { v: 2, id: 'U' + Date.now(), by: me, at: new Date().toISOString(), date: v('uDate'), shift: upd.shift, site: v('uSite'), job: v('uJob'), planned: v('uPlanned'), days: v('uDays') === '' ? '' : int(v('uDays')), reach: v('uReach'), drop: v('uDrop'), leave: v('uLeave'), l3: int(v('uL3')), l2: int(v('uL2')), l1: int(v('uL1')), crew: crew(), mandays: v('uMandays') === '' ? '' : int(v('uMandays')), progress: v('uProgress'), remarks: v('uRemarks'), photos: $('uPhotos').files.length };
  const list = load(K.upd, []); list.push(u);
  if (!save(K.upd, list)) return;
  lastUpd = u;
  $('updOkText').textContent = u.site + ' · job ' + u.job + ' · saved under ' + supLabel(me) + ' at ' + fmtT(new Date(u.at));
  $('waText').textContent = waText(u);
  resetUpd();
  go('updok');
};
$('copyWa').onclick = async () => { try { await navigator.clipboard.writeText($('waText').textContent); toast('Copied. Paste it into WhatsApp.'); } catch (e) { toast('Could not copy. Press and hold the text to copy it.'); } };
$('shareWa').onclick = async () => {
  const text = $('waText').textContent;
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  location.href = 'https://wa.me/?text=' + encodeURIComponent(text);
};

// ---------- records ----------
const quarterOf = (iso) => { const d = new Date(iso); return d.getFullYear() + '-Q' + (Math.floor(d.getMonth() / 3) + 1); };
const quarterLabel = (q) => q.slice(5) + ' ' + q.slice(0, 4);
// Hours per IRATA category for one quarter, laid out like the workbook's "Areas of Operation" table.
function renderQuarter(logs) {
  $('irata').classList.toggle('hide', !logs.length);
  if (!logs.length) return;
  const qs = [...new Set(logs.map((l) => quarterOf(l.start)))].sort().reverse();
  if (!qs.includes(quarter)) quarter = qs[0];
  $('quarter').innerHTML = qs.map((q) => '<option value="' + q + '"' + (q === quarter ? ' selected' : '') + '>' + quarterLabel(q) + '</option>').join('');
  const t = categoryTotals(logs.filter((l) => quarterOf(l.start) === quarter));
  const pct = (h) => t.total ? Math.round(h / t.total * 1000) / 10 + '%' : '0%';
  const rows = CATS.map((c) => [c.label, t[c.k]]);
  if (t.old) rows.push(['Not categorised (older entries)', t.old]);
  $('irataRows').innerHTML = rows.map(([k, h]) => '<div><span>' + esc(k) + '</span><span>' + fmtH(h) + ' <small class="hint">' + pct(h) + '</small></span></div>').join('') +
    '<div><span>Total</span><span>' + fmtH(t.total) + '</span></div><div><span>Of which OT</span><span>' + fmtH(t.ot) + '</span></div>';
}
$('quarter').onchange = () => { quarter = $('quarter').value; renderRecords(); };
function totalsText(logs) {
  const t = categoryTotals(logs);
  return CATS.filter((c) => t[c.k] > 0).map((c) => c.label + ' ' + fmtH(t[c.k])).concat(t.old ? ['Not categorised ' + fmtH(t.old)] : [], t.ot ? ['Includes OT ' + fmtH(t.ot)] : []).join(' · ');
}
function renderRecords() {
  $('byEmp').setAttribute('aria-pressed', groupBy === 'emp'); $('byPrj').setAttribute('aria-pressed', groupBy === 'prj');
  // Supervisors see only the entries they saved; project-wide views belong to the office server.
  const logs = load(K.logs, []).filter((l) => l.by === me).slice().sort((a, b) => b.start.localeCompare(a.start));
  renderQuarter(logs);
  if (!logs.length) { $('recList').innerHTML = '<div class="card"><p class="empty">No hour entries yet.</p></div>'; return; }
  const groups = {};
  logs.forEach((l) => { const k = groupBy === 'emp' ? l.empId : l.project; (groups[k] = groups[k] || []).push(l); });
  $('recList').innerHTML = Object.keys(groups).sort().map((k) => {
    const g = groups[k];
    const title = groupBy === 'emp' ? (emp(k) ? emp(k).name + ' · ' + k : k) : k + ' · ' + (PRJ[k] ? PRJ[k].name : '');
    return '<div class="card"><h3 style="margin:0 0 2px">' + esc(title) + '</h3><p class="hint" style="margin:0 0 6px">' + g.length + ' entries · ' + fmtH(categoryTotals(g).total) + '<br>' + esc(totalsText(g)) + '</p>' + g.map(entryHtml).join('') + '</div>';
  }).join('');
}
$('byEmp').onclick = () => { groupBy = 'emp'; renderRecords(); };
$('byPrj').onclick = () => { groupBy = 'prj'; renderRecords(); };
$('exportCsv').onclick = () => {
  const logs = load(K.logs, []).filter((l) => l.by === me);
  // Neutralise spreadsheet formulas (CSV injection): a leading = + - @ or tab/CR is treated as text.
  const safe = (v) => { const s = String(v ?? ''); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; };
  const q = (v) => '"' + safe(v).replace(/"/g, '""') + '"';
  const old = logs.some((l) => l.v !== 2); // extra columns only when older entries are present
  const head = ['Employee ID', 'Employee name', 'Project', 'Client', 'Start', 'End', 'Total hours', ...CATS.map((c) => c.csv), 'OT hours (part of total)', ...(old ? ['Uncategorised rope hours', 'Uncategorised non-rope hours'] : []), 'Remarks', 'Logged by', 'Logged at'];
  const rows = logs.map((l) => { const s = new Date(l.start), e = new Date(l.end); return [l.empId, emp(l.empId) ? emp(l.empId).name : '', l.project, l.client, dayKey(s) + ' ' + fmtT(s), dayKey(e) + ' ' + fmtT(e), entryHours(l), ...CATS.map((c) => l.v === 2 ? l[c.k] : ''), l.ot, ...(old ? (l.v === 2 ? ['', ''] : [l.rope, l.nonrope]) : []), l.remarks, SUP[l.by] ? supLabel(l.by) : l.by, l.at]; });
  const csv = '\ufeff' + [head, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
  const file = new File([csv], 'anchorlog-hours-' + todayKey() + '.csv', { type: 'text/csv' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: 'AnchorLog hours' }).catch(() => {}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
};
$('clearAll').onclick = () => $('clearConfirm').classList.remove('hide');
$('clearNo').onclick = () => $('clearConfirm').classList.add('hide');
$('clearYes').onclick = () => { Object.values(K).forEach((k) => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) {} }); location.reload(); };

// ---------- boot ----------
setMode('signin');
resetLog(); resetBulk(); resetUpd();
let saved = null; try { saved = JSON.parse(localStorage.getItem(K.sess) || sessionStorage.getItem(K.sess) || 'null'); } catch (e) {}
if (saved && SUP[saved.id] && saved.exp > Date.now()) { me = saved.id; go('home'); } else { try { localStorage.removeItem(K.sess); sessionStorage.removeItem(K.sess); } catch (e) {} go('login'); }

if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
