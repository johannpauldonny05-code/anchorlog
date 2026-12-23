{
// ---------- sample master data (demo) ----------
const DEMO = { sup: {
  'SUP-07': { name: 'S. Rahman', site: 'Site A – Jetty' },
  'SUP-12': { name: 'K. Fernandes', site: 'Site B – Tank farm' },
  'SUP-15': { name: 'M. Al Amin', site: 'Site C – Substation' }
}, emp: [
  { id: 'EMP-1042', level: 'L3', name: 'Rahul Menon', role: 'Pipe Fitter', dept: 'Mechanical', shift: 'Day (06:00–14:00)', pay: 'Hourly', projects: ['P-24017', 'P-24045'] },
  { id: 'EMP-1057', level: 'L2', name: 'Maria Santos', role: 'Electrician', dept: 'Electrical', shift: 'Day (06:00–14:00)', pay: 'Hourly', projects: ['P-24022', 'P-24052'] },
  { id: 'EMP-1103', level: 'L1', name: 'Ahmed Hassan', role: 'Scaffolder', dept: 'Civil', shift: 'Day (07:00–15:30)', pay: 'Hourly', projects: ['P-24031'] },
  { id: 'EMP-1121', level: 'L2', name: 'John Okafor', role: 'Welder', dept: 'Mechanical', shift: 'Night (18:00–02:00)', pay: 'Hourly', projects: ['P-24017', 'P-24031', 'P-24045'] },
  { id: 'EMP-1188', level: 'Other', name: 'Li Wei', role: 'HSE Officer', dept: 'HSE', shift: 'Day (07:00–17:00)', pay: 'Monthly + OT', projects: ['P-24022', 'P-24045', 'P-24052'] },
  { id: 'EMP-1215', level: 'L1', name: 'Daniel Cruz', role: 'Rigger', dept: 'Lifting', shift: 'Day (06:00–14:00)', pay: 'Hourly', projects: ['P-24031', 'P-24052'] },
  { id: 'EMP-1230', level: 'L3', name: 'Priya Nair', role: 'Instrument Technician', dept: 'Instrumentation', shift: 'Day (07:00–15:30)', pay: 'Hourly', projects: ['P-24022'] }
], prj: {
  'P-24017': { name: 'Tank farm upgrade – Zone A', clients: ['C-3107'] },
  'P-24022': { name: 'Substation cabling', clients: ['C-3150', 'C-3152'] },
  'P-24031': { name: 'Jetty refurbishment', clients: ['C-3201'] },
  'P-24045': { name: 'Shutdown maintenance', clients: ['C-3107', 'C-3240'] },
  'P-24052': { name: 'Fire water network', clients: ['C-3260'] }
}, cli: { 'C-3107': 'Client Alpha', 'C-3150': 'Client Bravo', 'C-3152': 'Client Bravo – East', 'C-3201': 'Client Charlie', 'C-3240': 'Client Delta', 'C-3260': 'Client Echo' } };
// The lists in use: the made-up ones above, or the company lists loaded on this phone (see "company lists").
let SUP, EMP, PRJ, CLI;

// ---------- storage ----------
const K = { pw: 'al.passwords', logs: 'al.logs', upd: 'al.updates', sess: 'al.session', lists: 'al.lists', drafts: 'al.drafts', sent: 'al.sent', throttle: 'al.throttle' };
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('Could not save on this phone (storage full or blocked).'); return false; } };

function useLists() { const l = load(K.lists, null) || DEMO; SUP = l.sup; EMP = l.emp; PRJ = l.prj; CLI = l.cli; }
useLists();
// Removed entries stay in storage, marked void, so the office can see what was taken out and why.
const allLogs = () => load(K.logs, []);
const liveLogs = () => allLogs().filter((l) => !l.void);
const myLogs = () => liveLogs().filter((l) => l.by === me);

// ---------- helpers ----------
const $ = (id) => document.getElementById(id);
const localInput = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
const parseLocal = (s) => { if (!s) return null; const d = new Date(s); return isNaN(d) ? null : d; };
const todayKey = () => dayKey(new Date());
const fmtDay = (d) => dayKey(d) === todayKey() ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const initials = (n) => n.replace(/[^A-Za-z ]/g, ' ').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const num = (v) => { const n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; };
const supLabel = (id) => (SUP[id] ? SUP[id].name + ' (' + id + ')' : id);
const prjName = (p) => (PRJ[p] ? PRJ[p].name : '');
const cliName = (c) => CLI[c] || '';
const both = (id, name) => id + (name ? ' – ' + name : '');
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
const newId = (kind) => kind + Date.now() + '-' + toHex(crypto.getRandomValues(new Uint8Array(4)).buffer);
const emp = (id) => EMP.find((e) => e.id === id);
// Someone with no projects in the list can be logged on any project.
const projectsOf = (e) => e.projects.length ? e.projects : Object.keys(PRJ);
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

const matches = async (id, pw, rec) => typeof rec === 'string' ? (await legacyHash(pw, id)) === rec : (await pbkdf2(pw, rec.salt, rec.iter)) === rec.hash;

// ---------- hour entries: text and rules ----------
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
// ---------- state ----------
let me = null; // supervisor id
let mode = 'signin';
let sel = null; // selected employee id
let upd = { shift: '' };
let groupBy = 'emp';
let quarter = ''; // quarter shown in Records, e.g. '2026-Q3'
let month = ''; // month shown in Records, e.g. '2026-08'
let editing = null; // id of the hour entry being corrected
let updEditing = null; // id of the site report being corrected
let removing = null; // id of the entry whose "Remove" question is open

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
  setup: {},
  records: { recList: () => skCard(2) + skCard(1) }
};
const RENDER = { home: () => renderHome(), log: () => renderLog(), bulk: () => renderBulk(), update: () => renderUpd(), records: () => renderRecords(), setup: () => renderSetup() };
let loadToken = 0;
function go(name) {
  if (editing && name !== 'log') { resetLog(); restoreDraft('log'); } // leaving a correction drops it
  if (updEditing && name !== 'update') { resetUpd(); restoreDraft('upd'); }
  removing = null;
  const token = ++loadToken;
  document.querySelectorAll('.screen').forEach((s) => { s.classList.toggle('on', s.id === 's-' + name); s.classList.remove('loading'); s.removeAttribute('aria-busy'); });
  window.scrollTo(0, 0);
  if (!RENDER[name]) return;
  const scr = $('s-' + name), sk = SKELETONS[name];
  scr.classList.add('loading'); scr.setAttribute('aria-busy', 'true');
  Object.keys(sk).forEach((id) => { $(id).innerHTML = sk[id](); });
  if (name === 'update' && !updTouched) prefillUpd(); // fields fill at once; only the list waits
  if (name === 'bulk' && !$('bProject').value) resetBulk(); // untouched form: start again from today's date
  if (name === 'log' || name === 'bulk' || name === 'update' || name === 'setup') { RENDER[name](); Object.keys(sk).forEach((id) => { $(id).innerHTML = sk[id](); }); } // form is usable at once; only the list waits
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
const THROTTLE_KEY = K.throttle, MAX_FAILS = 5;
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
      if (!SUP[id]) { msg('Supervisor ID not found.' + (load(K.lists, null) ? ' Ask the office to add you to the supervisor list.' : ' Demo IDs are SUP-07, SUP-12 and SUP-15.')); return; }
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
      if (!(await matches(id, pw, rec))) { recordFail(id); msg('ID or password is wrong.'); return; }
      if (typeof rec === 'string') { pws[id] = await newRecord(pw); save(K.pw, pws); } // upgrade v1 -> v2
    }
  } catch (err) { msg(err.message || 'Sign-in failed.'); return; }
  clearFails(id);
  me = id;
  const keep = $('keep').checked;
  const sess = JSON.stringify({ id, exp: Date.now() + (keep ? 7 * 86400000 : 12 * 3600000) });
  try { (keep ? localStorage : sessionStorage).setItem(K.sess, sess); (keep ? sessionStorage : localStorage).removeItem(K.sess); } catch (err) {}
  $('pw').value = ''; $('pw2').value = '';
  startForms();
  go('home');
};
$('signOut').onclick = () => { try { localStorage.removeItem(K.sess); sessionStorage.removeItem(K.sess); } catch (e) {} editing = null; updEditing = null; me = null; setMode('signin'); go('login'); };

// ---------- home ----------
function todays(list) { return list.filter((x) => dayKey(new Date(x.at)) === todayKey()); }
function renderHome() {
  const s = SUP[me];
  $('hInit').textContent = initials(s.name);
  $('t-home').textContent = 'Welcome, ' + s.name;
  $('hSub').textContent = me + ' · ' + s.site;
  $('hDate').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const logs = todays(myLogs());
  const ups = todays(load(K.upd, [])).filter((u) => u.by === me);
  const hrs = logs.reduce((a, l) => a + entryHours(l), 0);
  $('hHours').textContent = logs.length ? logs.length + ' logged by you today' : 'Nothing logged by you today';
  $('hUpd').textContent = ups.length ? 'Sent today at ' + fmtT(new Date(ups[ups.length - 1].at)) : 'Not sent today';
  $('gE').textContent = logs.length; $('gH').textContent = Math.round(hrs * 10) / 10; $('gU').textContent = ups.length ? 'Sent' : 'No';
  $('hFoot').textContent = 'Everything you submit is saved under your name, ' + supLabel(me) + '.';
  renderRepeat();
  const n = unsent().length;
  $('hSend').textContent = n ? plural(n, 'record') + ' not sent to the office yet' : '';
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
  sel = null; editing = null; draftNote.log = null; $('q').value = '';
  const s = new Date(); s.setHours(7, 0, 0, 0); const en = new Date(s); en.setHours(17, 0);
  $('start').value = localInput(s); $('end').value = localInput(en);
  [...CATS.map((c) => c.k), 'ot', 'remarks'].forEach((k) => $(k).value = '');
  $('slider').value = 10; $('rc').textContent = '0 / 500 characters'; $('project').value = '';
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
// People this supervisor logged most recently, one tap away.
function renderRecent() {
  const ids = [...new Set(myLogs().sort((a, b) => b.at.localeCompare(a.at)).map((l) => l.empId))].filter(emp).slice(0, 4);
  $('recentEmp').innerHTML = ids.length ? '<span class="hint">Recent</span>' + ids.map((id) => '<button type="button" class="chip" data-emp="' + esc(id) + '">' + esc(emp(id).name) + '</button>').join('') : '';
}
$('recentEmp').onclick = (e) => { const b = e.target.closest('[data-emp]'); if (b) pickEmp(b.dataset.emp); };
let searchT;
$('q').oninput = () => {
  clearTimeout(searchT);
  if (!$('q').value.trim()) { renderSearch(); return; }
  $('noMatch').classList.add('hide');
  $('results').innerHTML = Array.from({ length: 3 }, () => '<div class="emp" aria-hidden="true" style="padding:10px 12px;border-bottom:1px solid var(--hair)"><span class="sk av"></span><div class="grow"><span class="sk" style="width:50%;height:14px"></span><span class="sk" style="width:70%"></span></div></div>').join('');
  $('results').classList.remove('hide');
  searchT = setTimeout(renderSearch, 250);
};
$('results').onclick = (e) => { const b = e.target.closest('[data-emp]'); if (b) pickEmp(b.dataset.emp); };
function pickEmp(id) {
  sel = id; const e = emp(id);
  $('q').value = e.name; $('results').classList.add('hide');
  fillProjects();
  if (projectsOf(e).length === 1) { $('project').value = projectsOf(e)[0]; fillClients(); }
  renderLog();
}
function renderEmp() {
  const e = sel && emp(sel);
  $('empSearch').classList.toggle('hide', !!e);
  $('empCard').classList.toggle('hide', !e);
  if (!e) return;
  $('empCard').innerHTML = '<div class="emp"><span class="av">' + esc(initials(e.name)) + '</span><div class="grow"><strong>' + esc(e.name) + '</strong><div class="hint">' + esc(e.id) + '</div></div><button type="button" class="link" id="chgEmp">Change</button></div>' +
    '<div class="kv">' + [['Designation', e.role], ['IRATA level', e.level], ['Department', e.dept], ['Shift', e.shift], ['Pay type', e.pay]].filter(([, v]) => v).map(([k, v]) => '<div><span>' + k + '</span>' + esc(v) + '</div>').join('') + '</div>' +
    '<div style="margin-top:12px"><span class="hint">Assigned projects</span><div>' + (e.projects.length ? e.projects.map((p) => '<span class="tag">' + esc(p) + ' · ' + esc(prjName(p)) + '</span>').join('') : '<span class="tag">Any project</span>') + '</div></div>';
  $('chgEmp').onclick = () => { sel = null; $('q').value = ''; fillProjects(); renderLog(); $('q').focus(); };
}
function fillProjects() {
  const e = sel && emp(sel);
  const ids = e ? projectsOf(e) : [];
  const cur = $('project').value;
  $('project').innerHTML = '<option value="">' + (e ? 'Select project' : 'Select an employee first') + '</option>' + ids.map((p) => '<option value="' + esc(p) + '">' + esc(both(p, prjName(p))) + '</option>').join('');
  $('project').disabled = !e;
  if (ids.includes(cur)) $('project').value = cur;
  fillClients();
}
function fillClients() {
  const p = $('project').value; const ids = p ? PRJ[p].clients : [];
  const cur = $('client').value;
  $('client').innerHTML = '<option value="">' + (p ? 'Select client' : 'Select a project first') + '</option>' + ids.map((c) => '<option value="' + esc(c) + '">' + esc(both(c, cliName(c))) + '</option>').join('');
  $('client').disabled = !p;
  if (ids.length === 1) $('client').value = ids[0]; else if (ids.includes(cur)) $('client').value = cur;
  $('clientHint').textContent = !p ? '' : ids.length === 1 ? 'Filled in: this project has one client.' : 'This project has ' + ids.length + ' clients.';
}
$('project').onchange = () => { fillClients(); renderLog(); };
$('client').onchange = renderLog;
['start', 'end'].forEach((k) => $(k).oninput = () => { const d = duration(); if (d > 0) $('slider').value = Math.min(16, Math.max(0.5, Math.round(d * 2) / 2)); renderLog(); });
$('slider').oninput = () => { const a = parseLocal($('start').value); if (!a) return; $('end').value = localInput(new Date(a.getTime() + $('slider').value * 3600000)); renderLog(); };
[...CATS.map((c) => c.k), 'ot'].forEach((k) => $(k).oninput = renderLog);
$('remarks').oninput = () => { $('rc').textContent = $('remarks').value.length + ' / 500 characters'; renderLog(); };
function check() {
  const d = duration(), split = {}, ot = num($('ot').value);
  CATS.forEach((c) => { split[c.k] = num($(c.k).value); });
  const sum = sumCats(split);
  const problems = [];
  if (!sel) problems.push('choose an employee');
  if (d <= 0) problems.push('fix the working time');
  else if (d > 24) problems.push('keep the shift under 24 hours');
  else problems.push(...splitProblems(d, split, ot));
  const a = parseLocal($('start').value), b = parseLocal($('end').value);
  if (d > 0 && startsLate(a)) problems.push(LATE);
  const clash = sel && clashOf(sel, { a, b, d }, liveLogs(), editing);
  if (clash) problems.push('change the time (already logged)');
  if (!$('project').value) problems.push('pick a project');
  if (!$('client').value) problems.push('pick a client');
  return { d, split, ot, sum, problems, clash };
}
const LATE = 'choose a start time that is not after today';
const startsLate = (a) => dayKey(a) > todayKey();
// Buttons that put the hours still missing into one category.
const fillHtml = (c) => {
  const left = round2(c.d - c.sum);
  return c.d > 0 && c.d <= 24 && left > 0 ? '<span class="hint">Put ' + (c.sum ? 'the missing ' : 'all ') + fmtH(left) + ' in</span>' + CATS.map((x) => '<button type="button" class="chip mini" data-fill="' + x.k + '">' + x.label + '</button>').join('') : '';
};
function putRest(input, c) { input.value = round2(num(input.value) + c.d - c.sum); input.dispatchEvent(new Event('input', { bubbles: true })); }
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
  showBreakdown($('bd'), c); $('fill').innerHTML = fillHtml(c);
  $('clash').textContent = c.clash ? clashText(c.clash) + '. Change the time, or correct that entry instead.' : '';
  $('clash').classList.toggle('hide', !c.clash);
  $('t-log').textContent = editing ? 'Correct entry' : 'Log hours';
  $('cancelEdit').classList.toggle('hide', !editing); $('todayCard').classList.toggle('hide', !!editing);
  $('submitLog').textContent = editing ? 'Save correction' : 'Submit hours';
  showWhen('start', 'end', 'logWhen'); showDraftNote('log');
  renderRecent();
  if (!editing && (sel || c.sum > 0 || $('remarks').value.trim())) saveDraft('log');
  $('otErr').classList.toggle('hide', !(c.d > 0 && c.ot > c.d + 0.001));
  $('submitLog').disabled = c.problems.length > 0;
  $('submitHint').textContent = c.problems.length ? 'To submit: ' + c.problems.join(', ') + '.' : 'Ready to submit under your name.';
  renderTodayLogs();
}
$('fill').onclick = (e) => { const b = e.target.closest('[data-fill]'); if (b) putRest($(b.dataset.fill), check()); };
const removeHtml = (l) => '<div class="ask"><label for="why">Remove this entry? Say why, for the office.</label><input type="text" id="why" maxlength="200" placeholder="e.g. Logged by mistake" autocomplete="off"><div class="two"><button type="button" class="btn small danger" data-act="void" data-id="' + esc(l.id) + '">Remove</button><button type="button" class="btn ghost small" data-act="keep">Keep</button></div></div>';
function entryHtml(l, actions) {
  const e = emp(l.empId) || { name: l.empId }, s = new Date(l.start), en = new Date(l.end), tot = entryHours(l);
  return '<div class="entry"><span class="av">' + esc(initials(e.name)) + '</span><div class="grow"><strong>' + esc(e.name) + '</strong><span class="meta">' + esc(l.empId) + ' · ' + esc(l.project) + ' · ' + esc(l.client) + '</span><span class="meta">' + esc(breakdownText(l)) + '</span><div class="by">Logged by ' + esc(SUP[l.by] ? supLabel(l.by) : l.by) + (l.sample ? ' · sample' : '') + '</div>' + (l.changed && !l.void ? '<span class="meta">Corrected ' + stamp(l.changed) + '</span>' : '') + (l.void ? '<span class="meta">Removed ' + stamp(l.void.at) + (l.void.why ? ': ' + esc(l.void.why) : '') + '</span>' : '') + (l.remarks ? '<q>' + esc(l.remarks) + '</q>' : '') +
    (actions !== true ? '' : l.void ? '<div class="acts"><button type="button" class="link" data-act="restore" data-id="' + esc(l.id) + '">Put back</button></div>' : removing === l.id ? removeHtml(l) : '<div class="acts"><button type="button" class="link" data-act="edit" data-id="' + esc(l.id) + '" aria-label="Correct entry for ' + esc(e.name) + '">Correct</button><button type="button" class="link" data-act="remove" data-id="' + esc(l.id) + '" aria-label="Remove entry for ' + esc(e.name) + '">Remove</button></div>') + '</div><div class="h"><strong>' + fmtH(tot) + '</strong><small>' + fmtDay(s) + '</small><small>' + fmtT(s) + '–' + fmtT(en) + '</small></div></div>';
}
function renderTodayLogs() {
  const logs = todays(myLogs()).reverse();
  const tot = logs.reduce((a, l) => a + entryHours(l), 0);
  $('logSum').textContent = logs.length ? plural(logs.length, 'entry', 'entries') + ' · ' + fmtH(tot) : '';
  $('todayLogs').innerHTML = logs.length ? logs.map((l) => entryHtml(l, true)).join('') : '<p class="empty">No hours logged today yet.</p>';
}
$('logForm').onsubmit = (e) => {
  e.preventDefault();
  const c = check();
  if (c.problems.length) { $('logErr').textContent = 'Please ' + c.problems.join(', ') + '.'; $('logErr').classList.remove('hide'); return; }
  const old = editing && allLogs().find((l) => l.id === editing && l.by === me);
  let entry = { v: 2, id: newId('L'), empId: sel, project: $('project').value, client: $('client').value, by: me, start: parseLocal($('start').value).toISOString(), end: parseLocal($('end').value).toISOString(), ...c.split, ot: c.ot, remarks: $('remarks').value.trim().slice(0, 500), at: new Date().toISOString() };
  if (old) entry = { ...entry, id: old.id, at: old.at, changed: entry.at, was: history(old) };
  if (!save(K.logs, old ? allLogs().map((l) => l.id === old.id && l.by === me ? entry : l) : allLogs().concat(entry))) return;
  $('t-logok').textContent = old ? 'Entry corrected' : 'Hours logged';
  const e2 = emp(entry.empId), s = new Date(entry.start), en = new Date(entry.end);
  const rows = [['Logged by', supLabel(me)], ['Employee', e2.name + ' (' + e2.id + ')'], ['Time', fmtDay(s) + ' ' + fmtT(s) + ' – ' + fmtDay(en) + ' ' + fmtT(en)], ['Hours', fmtH(c.sum)], ['Breakdown', breakdownText(entry)], ['Project', both(entry.project, prjName(entry.project))], ['Client', both(entry.client, cliName(entry.client))]];
  if (entry.remarks) rows.push(['Remarks', entry.remarks]);
  $('logOkList').innerHTML = rows.map(([k, v]) => '<div><span>' + esc(k) + '</span><span>' + esc(v) + '</span></div>').join('');
  if (!old) clearDraft('log');
  resetLog(); if (old) restoreDraft('log');
  go('logok');
};

// ---------- correcting and removing entries ----------
const stamp = (iso) => { const d = new Date(iso); return fmtDay(d) + ' ' + fmtT(d); };
const history = (l) => { const { was, ...before } = l; return [...(was || []), before].slice(-20); };
function changeLog(id, fn) { return save(K.logs, allLogs().map((l) => l.id === id && l.by === me ? fn(l) : l)); }
function editEntry(id) {
  const l = myLogs().find((x) => x.id === id); if (!l) return;
  if (!emp(l.empId)) { toast(l.empId + ' is no longer in the employee list.'); return; }
  resetLog(); editing = id;
  pickEmp(l.empId);
  $('start').value = localInput(new Date(l.start)); $('end').value = localInput(new Date(l.end));
  $('slider').value = Math.min(16, Math.max(0.5, duration()));
  CATS.forEach((c) => { $(c.k).value = l.v === 2 && l[c.k] ? l[c.k] : ''; });
  $('ot').value = l.ot || ''; $('remarks').value = l.remarks || ''; $('rc').textContent = $('remarks').value.length + ' / 500 characters';
  $('project').value = projectsOf(emp(l.empId)).includes(l.project) ? l.project : ''; fillClients();
  if ($('project').value && PRJ[l.project].clients.includes(l.client)) $('client').value = l.client;
  go('log');
}
$('cancelEdit').onclick = () => go('records');
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.dataset.id, now = new Date().toISOString();
  if (b.dataset.act === 'edit') { editEntry(id); return; }
  if (b.dataset.act === 'void') { const why = $('why').value.trim(); changeLog(id, (l) => ({ ...l, changed: now, void: { at: now, why }, was: history(l) })); toast('Entry removed. You can put it back from Records.'); }
  if (b.dataset.act === 'restore') {
    const l = allLogs().find((x) => x.id === id && x.by === me), clash = l && clashOf(l.empId, { a: new Date(l.start), b: new Date(l.end), d: entryHours(l) }, liveLogs());
    if (clash) { toast('Not put back. ' + clashText(clash) + '.'); return; }
    changeLog(id, (x) => { const { void: gone, ...rest } = x; return { ...rest, changed: now, was: history(x) }; });
  }
  removing = b.dataset.act === 'remove' ? id : null;
  if ($('s-log').classList.contains('on')) renderLog(); else renderRecords();
  if (removing) $('why').focus();
});

// ---------- shift shortcuts ----------
// Chips above the start and end boxes. The dates move together, so a night shift still ends the next day.
const WHEN = [['today', 'Today'], ['yest', 'Yesterday'], ['day', 'Day 07:00–17:00'], ['night', 'Night 19:00–05:00']];
const clockOf = (l) => fmtT(new Date(l.start)) + '–' + fmtT(new Date(l.end));
function lastShift() { return myLogs().sort((a, b) => b.at.localeCompare(a.at))[0]; }
function showWhen(sId, eId, boxId) {
  const a = parseLocal($(sId).value), b = parseLocal($(eId).value), last = lastShift(), y = new Date(); y.setDate(y.getDate() - 1);
  const now = a && b ? fmtT(a) + '–' + fmtT(b) : '';
  const on = { today: a && dayKey(a) === todayKey(), yest: a && dayKey(a) === dayKey(y), day: now === '07:00–17:00', night: now === '19:00–05:00', last: last && now === clockOf(last) };
  const chips = [...WHEN]; if (last && !['07:00–17:00', '19:00–05:00'].includes(clockOf(last))) chips.push(['last', 'Last used ' + clockOf(last)]);
  $(boxId).innerHTML = chips.map(([k, t]) => '<button type="button" class="chip mini" data-when="' + k + '" aria-pressed="' + !!on[k] + '">' + t + '</button>').join('');
}
function setWhen(sId, eId, k) {
  let a = parseLocal($(sId).value), b = parseLocal($(eId).value);
  if (!a) { a = new Date(); a.setHours(7, 0, 0, 0); }
  if (!b || b <= a) { b = new Date(a); b.setHours(a.getHours() + 10); }
  const at = (d, hm) => { const [h, m] = hm.split(':'); const x = new Date(d); x.setHours(+h, +m, 0, 0); return x; };
  if (k === 'today' || k === 'yest') {
    const to = new Date(); if (k === 'yest') to.setDate(to.getDate() - 1);
    const s = at(to, fmtT(a)), len = b - a; a = s; b = new Date(s.getTime() + len);
  } else {
    const last = lastShift(), [from, till] = k === 'day' ? ['07:00', '17:00'] : k === 'night' ? ['19:00', '05:00'] : clockOf(last).split('–');
    // Logged in the morning, a night shift is the one that just finished.
    if (till <= from && new Date().getHours() < 12 && dayKey(a) === todayKey()) a.setDate(a.getDate() - 1);
    a = at(a, from); b = at(a, till); if (b <= a) b.setDate(b.getDate() + 1);
  }
  $(sId).value = localInput(a); $(eId).value = localInput(b);
  $(sId).dispatchEvent(new Event('input', { bubbles: true }));
}
$('logWhen').onclick = (e) => { const b = e.target.closest('[data-when]'); if (b) setWhen('start', 'end', b.dataset.when); };
$('bulkWhen').onclick = (e) => { const b = e.target.closest('[data-when]'); if (b) setWhen('bStart', 'bEnd', b.dataset.when); };

// ---------- unfinished forms ----------
// What is typed is kept as it is typed, so a phone call or a closed app does not lose it.
const DRAFT_DAYS = 3;
const L_FIELDS = ['start', 'end', 'project', 'client', ...CATS.map((c) => c.k), 'ot', 'remarks'];
const draftNote = { log: null, bulk: null, upd: null }; // when the restored draft was last typed in
const valuesOf = (ids) => Object.fromEntries(ids.map((k) => [k, $(k).value]));
const DRAFTS = {
  log: {
    read: () => ({ sel, f: valuesOf(L_FIELDS) }),
    put: (d) => { if (d.sel && !emp(d.sel)) return; if (d.sel) pickEmp(d.sel); L_FIELDS.forEach((k) => { $(k).value = d.f[k] ?? ''; if (k === 'project') fillClients(); }); $('slider').value = duration(); $('rc').textContent = $('remarks').value.length + ' / 500 characters'; }
  },
  bulk: {
    read: () => ({ picked: [...bulk.picked], own: bulk.own, project: $('bProject').value, client: $('bClient').value, group: { ...groupHours(), remarks: $('bRemarks').value } }),
    put: (d) => {
      if (!PRJ[d.project]) return;
      const inCrew = (id) => crewOf(d.project).some((e) => e.id === id);
      $('bProject').value = d.project; fillBulkClients(); if (PRJ[d.project].clients.includes(d.client)) $('bClient').value = d.client;
      bulk = { picked: new Set(d.picked.filter(inCrew)), own: Object.fromEntries(Object.entries(d.own).filter(([id]) => inCrew(id))) };
      setGroup(d.group);
    }
  },
  upd: {
    read: () => ({ shift: upd.shift, mdEdited, daysEdited, f: valuesOf(UF) }),
    put: (d) => { UF.forEach((k) => { $(k).value = d.f[k] ?? ''; }); upd.shift = d.shift; mdEdited = d.mdEdited; daysEdited = d.daysEdited; updTouched = true; }
  }
};
function setGroup(g) {
  $('bStart').value = g.start; $('bEnd').value = g.end; $('bSlider').value = Math.min(16, Math.max(0.5, hoursOf(g).d));
  $('bHours').innerHTML = hoursHtml(g); $('bRemarks').value = g.remarks || ''; $('bRc').textContent = $('bRemarks').value.length + ' / 500 characters';
  renderBulkList();
}
function saveDraft(kind) { if (!me) return; const all = load(K.drafts, {}); (all[me] = all[me] || {})[kind] = { at: new Date().toISOString(), ...DRAFTS[kind].read() }; save(K.drafts, all); }
function clearDraft(kind) { const all = load(K.drafts, {}); if (!all[me] || !all[me][kind]) return; delete all[me][kind]; save(K.drafts, all); }
function restoreDraft(kind) {
  const d = (load(K.drafts, {})[me] || {})[kind]; if (!d) return;
  if (Date.now() - new Date(d.at) > DRAFT_DAYS * 86400000) { clearDraft(kind); return; }
  DRAFTS[kind].put(d); draftNote[kind] = d.at;
}
function startForms() { resetLog(); resetBulk(); resetUpd(); ['log', 'bulk', 'upd'].forEach(restoreDraft); }
function showDraftNote(kind) {
  const el = $(kind + 'Draft'); el.classList.toggle('hide', !draftNote[kind]);
  if (draftNote[kind]) el.innerHTML = '<span>Unfinished from ' + stamp(draftNote[kind]) + '.</span><button type="button" class="link" data-fresh="' + kind + '">Start over</button>';
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-fresh]'); if (!b) return;
  const kind = b.dataset.fresh; clearDraft(kind);
  if (kind === 'log') { resetLog(); renderLog(); } else if (kind === 'bulk') { resetBulk(); renderBulk(); } else { resetUpd(); prefillUpd(); renderUpd(); }
});

// ---------- repeat the last crew ----------
// For each project this supervisor logged on their last working day: the people with no hours today.
function lastCrews() {
  const today = todayKey(), from = new Date(); from.setDate(from.getDate() - 14);
  const live = liveLogs(), day = (l) => dayKey(new Date(l.start)), done = new Set(live.filter((l) => day(l) === today).map((l) => l.empId));
  const before = live.filter((l) => l.by === me && day(l) < today && day(l) >= dayKey(from)), last = before.map(day).sort().pop();
  const groups = {};
  before.filter((l) => day(l) === last && !done.has(l.empId) && crewOf(l.project).some((e) => e.id === l.empId)).forEach((l) => { (groups[l.project] = groups[l.project] || {})[l.empId] = l; });
  return Object.entries(groups).map(([project, people]) => ({ project, logs: Object.values(people) }));
}
function renderRepeat() {
  const crews = lastCrews(); $('repeat').classList.toggle('hide', !crews.length);
  if (!crews.length) return;
  $('repeat').innerHTML = '<h3 style="margin-top:0">Same crew as ' + (crews[0].logs[0] ? fmtDay(new Date(crews[0].logs[0].start)) : '') + '?</h3><p class="hint" style="margin:0 0 10px">They have no hours for today yet. Check the times before you submit.</p>' +
    crews.map((c) => '<button type="button" class="btn ghost small" data-repeat="' + esc(c.project) + '">' + esc(c.project) + ' · ' + plural(c.logs.length, 'person', 'people') + '</button>').join('');
}
$('repeat').onclick = (e) => {
  const b = e.target.closest('[data-repeat]'), c = b && lastCrews().find((x) => x.project === b.dataset.repeat); if (!c) return;
  const shifted = c.logs.map((l) => {
    const a = new Date(l.start), z = new Date(), len = new Date(l.end) - a; z.setHours(a.getHours(), a.getMinutes(), 0, 0);
    const v = { start: localInput(z), end: localInput(new Date(z.getTime() + len)), remarks: '', ot: l.ot ? String(l.ot) : '' };
    CATS.forEach((x) => { v[x.k] = l.v === 2 && l[x.k] ? String(l[x.k]) : ''; });
    return { id: l.empId, v, key: JSON.stringify(v) };
  });
  // The most common hours become the group's; anyone different keeps their own.
  const count = {}; shifted.forEach((x) => { count[x.key] = (count[x.key] || 0) + 1; });
  const top = shifted.slice().sort((a, b2) => count[b2.key] - count[a.key])[0];
  resetBulk();
  $('bProject').value = c.project; fillBulkClients();
  if (PRJ[c.project].clients.includes(c.logs[0].client)) $('bClient').value = c.logs[0].client;
  bulk = { picked: new Set(shifted.map((x) => x.id)), own: Object.fromEntries(shifted.filter((x) => x.key !== top.key).map((x) => [x.id, x.v])) };
  setGroup(top.v);
  go('bulk');
};

// ---------- bulk log (one project, many employees) ----------
// bulk.picked: ticked employee ids. bulk.own: id -> that person's own times and hours, when they differ from the group.
let bulk = { picked: new Set(), own: {} };
const NO_HOURS = Object.fromEntries([...CATS.map((c) => c.k), 'ot'].map((k) => [k, '']));
const crewOf = (project) => project ? EMP.filter((e) => projectsOf(e).includes(project)) : [];
function resetBulk() {
  draftNote.bulk = null; $('bFilter').value = '';
  bulk = { picked: new Set(), own: {} };
  $('bProject').innerHTML = '<option value="">Select project</option>' + Object.keys(PRJ).map((p) => '<option value="' + esc(p) + '">' + esc(both(p, prjName(p))) + '</option>').join('');
  const s = new Date(); s.setHours(7, 0, 0, 0); const en = new Date(s); en.setHours(17, 0);
  $('bStart').value = localInput(s); $('bEnd').value = localInput(en); $('bSlider').value = 10;
  $('bHours').innerHTML = hoursHtml(NO_HOURS); $('bRemarks').value = '';
  $('bRc').textContent = '0 / 500 characters';
  $('bulkErr').classList.add('hide');
  fillBulkClients(); renderBulkList();
}
function fillBulkClients() {
  const p = $('bProject').value, ids = p ? PRJ[p].clients : [];
  $('bClient').innerHTML = '<option value="">' + (p ? 'Select client' : 'Select a project first') + '</option>' + ids.map((c) => '<option value="' + esc(c) + '">' + esc(both(c, cliName(c))) + '</option>').join('');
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
  const problem = d <= 0 ? 'fix the working time' : d > 24 ? 'keep the shift under 24 hours' : startsLate(a) ? LATE : splitProblems(d, split, ot).join(' and ');
  return { a, b, d, split, ot, sum, problem };
}
const personHours = (id) => hoursOf(bulk.own[id] || groupHours());
// An entry already on this phone that covers part of the same time, so nobody is logged twice.
function clashOf(id, h, logs, except) {
  return h.d > 0 ? logs.find((l) => l.empId === id && l.id !== except && new Date(l.start) < h.b && new Date(l.end) > h.a) : undefined;
}
const clashText = (l) => { const s = new Date(l.start); return 'Already logged ' + fmtDay(s) + ' ' + fmtT(s) + '–' + fmtT(new Date(l.end)) + ' on ' + l.project; };
const fieldHtml = (v, k, label, attrs) => '<label class="hint">' + label + '<input data-f="' + k + '" value="' + esc(v[k]) + '" ' + attrs + '></label>';
// The five IRATA categories, their running total and OT. Used for the group and for each adjusted person.
function hoursHtml(v) {
  const f = (k, label) => fieldHtml(v, k, label, 'type="number" inputmode="decimal" min="0" step="0.5" placeholder="0"');
  return '<fieldset class="cat"><legend>Onshore</legend><div class="two">' + f('onRope', 'On rope') + f('onOther', 'Other (non-rope)') + '</div></fieldset>' +
    '<fieldset class="cat"><legend>Offshore</legend><div class="two">' + f('offRope', 'On rope') + f('offOther', 'Other (non-rope)') + '</div></fieldset>' +
    '<fieldset class="cat"><legend>Training and overtime</legend><div class="two">' + f('training', 'Training') + f('ot', 'OT (part of total)') + '</div></fieldset><div class="sum" data-bd></div><div class="fill" data-fillbox></div>';
}
function ownHtml(id) {
  const v = bulk.own[id];
  return '<div class="own hours" data-own="' + esc(id) + '">' + fieldHtml(v, 'start', 'Start', 'type="datetime-local" step="300"') + fieldHtml(v, 'end', 'End', 'type="datetime-local" step="300"') + hoursHtml(v) +
    '<label class="hint">Remark for this person (optional)<textarea data-f="remarks" maxlength="500" style="min-height:64px" placeholder="Leave empty to use the group remark">' + esc(v.remarks) + '</textarea></label></div>';
}
// The project's crew, narrowed by the filter box. Ticked people always stay in view.
function visibleCrew() {
  const q = $('bFilter').value.trim().toLowerCase();
  return crewOf($('bProject').value).filter((e) => !q || bulk.picked.has(e.id) || e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q));
}
$('bFilter').oninput = () => { renderBulkList(); renderBulk(); };
// Rebuilds the list. Only for ticking and opening rows: typing goes through renderBulk, which keeps the keyboard open.
function renderBulkList() {
  const p = $('bProject').value;
  $('bTools').classList.toggle('hide', !p);
  $('bFilter').classList.toggle('hide', crewOf(p).length <= 10);
  $('bList').innerHTML = !p ? '<p class="empty">Select a project to see its employees.</p>' : visibleCrew().map((e) => {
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
  const logs = liveLogs(), g = hoursOf(groupHours()), n = bulk.picked.size;
  $('bTimeErr').classList.toggle('hide', g.d > 0);
  $('bDur').textContent = g.d > 0 ? fmtH(g.d) : '–';
  $('bMustAdd').textContent = g.d > 0 ? 'Must add up to ' + fmtH(g.d) : '';
  showBreakdown($('bHours').querySelector('[data-bd]'), g); $('bHours').querySelector('[data-fillbox]').innerHTML = fillHtml(g);
  showWhen('bStart', 'bEnd', 'bulkWhen'); showDraftNote('bulk');
  if ($('bProject').value) saveDraft('bulk'); else clearDraft('bulk');
  $('bCount').textContent = n + ' of ' + crewOf($('bProject').value).length + ' selected';
  $('bNone').disabled = !n;
  document.querySelectorAll('#bList [data-row]').forEach((row) => {
    const id = row.dataset.row, h = personHours(id), clash = clashOf(id, h, logs), st = row.querySelector('[data-status]'), bd = row.querySelector('[data-bd]');
    st.className = clash ? 'warn' : 'by';
    st.textContent = clash ? clashText(clash) : bulk.picked.has(id) && h.d > 0 ? (bulk.own[id] ? 'Own hours: ' : 'Group hours: ') + fmtT(h.a) + '–' + fmtT(h.b) + ', ' + fmtH(h.d) : '';
    if (bd) { showBreakdown(bd, h); row.querySelector('[data-fillbox]').innerHTML = fillHtml(h); }
  });
  const p = bulkProblems(logs);
  $('submitBulk').disabled = p.length > 0;
  $('submitBulk').textContent = n ? 'Submit hours for ' + n + (n === 1 ? ' employee' : ' employees') : 'Submit hours';
  $('bulkHint').textContent = p.length ? 'To submit: ' + p.join(', ') + '.' : 'Ready to submit under your name.';
}
$('bProject').onchange = () => { bulk = { picked: new Set(), own: {} }; fillBulkClients(); renderBulkList(); renderBulk(); };
$('bClient').onchange = renderBulk;
$('bAll').onclick = () => {
  const logs = liveLogs(); let skipped = 0;
  visibleCrew().forEach((e) => { if (bulk.picked.has(e.id)) return; if (clashOf(e.id, personHours(e.id), logs)) skipped++; else bulk.picked.add(e.id); });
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
$('bulkForm').addEventListener('click', (e) => {
  const b = e.target.closest('[data-fill]'); if (!b) return;
  const own = b.closest('[data-own]'), box = own || $('bHours');
  putRest(box.querySelector('[data-f="' + b.dataset.fill + '"]'), own ? personHours(own.dataset.own) : hoursOf(groupHours()));
});
['bStart', 'bEnd'].forEach((k) => $(k).oninput = () => { const d = hoursOf(groupHours()).d; if (d > 0) $('bSlider').value = Math.min(16, Math.max(0.5, Math.round(d * 2) / 2)); renderBulk(); });
$('bSlider').oninput = () => { const a = parseLocal($('bStart').value); if (!a) return; $('bEnd').value = localInput(new Date(a.getTime() + $('bSlider').value * 3600000)); renderBulk(); };
$('bHours').addEventListener('input', renderBulk);
$('bRemarks').oninput = () => { $('bRc').textContent = $('bRemarks').value.length + ' / 500 characters'; renderBulk(); };
$('bulkForm').onsubmit = (e) => {
  e.preventDefault();
  const logs = liveLogs(), p = bulkProblems(logs);
  if (p.length) { $('bulkErr').textContent = 'Please ' + p.join(', ') + '.'; $('bulkErr').classList.remove('hide'); return; }
  const project = $('bProject').value, client = $('bClient').value, now = new Date(), shared = $('bRemarks').value.trim();
  // One ordinary entry per person, so records, totals and the export treat them like any other entry.
  const added = [...bulk.picked].map((id) => {
    const h = personHours(id), own = bulk.own[id];
    return { v: 2, id: newId('L'), empId: id, project, client, by: me, start: h.a.toISOString(), end: h.b.toISOString(), ...h.split, ot: h.ot, remarks: ((own && own.remarks.trim()) || shared).slice(0, 500), at: now.toISOString() };
  });
  if (!save(K.logs, allLogs().concat(added))) return;
  $('t-bulkok').textContent = 'Hours logged for ' + added.length + (added.length === 1 ? ' employee' : ' employees');
  $('bulkOkText').textContent = both(project, prjName(project)) + ' · ' + both(client, cliName(client));
  $('bulkOkList').innerHTML = added.map((l) => entryHtml(l)).join('');
  clearDraft('bulk'); resetBulk();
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
function myReports() { return load(K.upd, []).filter((u) => u.by === me && u.v === 2 && u.id !== updEditing); }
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
  upd = { shift: '' }; updEditing = null; draftNote.upd = null; updTouched = false; mdEdited = false; daysEdited = false;
  UF.forEach((k) => $(k).value = '');
  $('uPhotos').value = '';
  $('jobHint').classList.add('hide');
  $('updErr').classList.add('hide');
}
function chipsHtml(key, opts) { return opts.map((o) => '<button type="button" class="chip" data-k="' + key + '" data-v="' + esc(o) + '" aria-pressed="' + (upd[key] === o) + '">' + esc(o) + '</button>').join(''); }
document.addEventListener('click', (e) => { const b = e.target.closest('.chip[data-k]'); if (!b) return; upd[b.dataset.k] = b.dataset.v; updTouched = true; renderUpd(); });
$('addHk').onclick = () => { const t = 'Good housekeeping at the work area.'; const r = $('uRemarks'); if (!r.value.includes(t)) r.value = (r.value.trim() ? r.value.trim() + '\n' : '') + t; updTouched = true; renderUpd(); };
const sameReport = () => myReports().find((u) => u.date === $('uDate').value && u.shift === upd.shift && u.job.toUpperCase() === $('uJob').value.trim().toUpperCase());
// L3, L2 and L1 among the people logged for that day, when the employee list has their levels.
function loggedCrew() {
  const n = { L3: 0, L2: 0, L1: 0 };
  new Set(myLogs().filter((l) => dayKey(new Date(l.start)) === $('uDate').value).map((l) => l.empId)).forEach((id) => { const e = emp(id); if (e && e.level in n) n[e.level]++; });
  return n;
}
$('crewFromLogs').onclick = () => { const n = loggedCrew(); $('uL3').value = n.L3; $('uL2').value = n.L2; $('uL1').value = n.L1; updTouched = true; updMandays(); renderUpd(); };
function updProblems() {
  const p = [];
  if (!$('uDate').value) p.push('pick the date');
  if (!upd.shift) p.push('pick day or night shift');
  if (!$('uSite').value.trim()) p.push('enter the site');
  if (!$('uJob').value.trim()) p.push('enter the job no');
  if (!crew()) p.push('enter the crew (L3, L2, L1)');
  if (!$('uProgress').value.trim()) p.push('write today\'s progress');
  if ($('uDate').value > todayKey()) p.push('choose a date that is not after today');
  if (sameReport()) p.push('correct the report you already saved for this job, date and shift');
  return p;
}
function renderUpd() {
  $('uToday').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  $('uBy').textContent = 'Sent by ' + supLabel(me);
  $('shift').innerHTML = chipsHtml('shift', ['Day', 'Night']);
  $('crewTotal').textContent = two(crew());
  const n = $('uPhotos').files.length; $('photoNote').textContent = (n ? n + ' photo' + (n > 1 ? 's' : '') + ' selected. ' : '') + 'Photos are not kept in the app. Share them right after you save.';
  const p = updProblems();
  const lc = loggedCrew(), any = lc.L3 + lc.L2 + lc.L1;
  $('crewFromLogs').classList.toggle('hide', !any);
  $('crewFromLogs').textContent = 'Use logged hours: L3 ' + lc.L3 + ', L2 ' + lc.L2 + ', L1 ' + lc.L1;
  $('t-update').textContent = updEditing ? 'Correct site update' : 'Daily site update';
  $('cancelUpd').classList.toggle('hide', !updEditing);
  showDraftNote('upd');
  if (updTouched && !updEditing) saveDraft('upd');
  $('sendUpd').disabled = p.length > 0;
  $('updHint').textContent = p.length ? 'To save: ' + p.join(', ') + '.' : 'Ready. Saved under your name.';
  const ups = load(K.upd, []).filter((u) => u.v === 2 && u.by === me).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)).slice(0, allReports ? undefined : 5);
  $('moreUpd').classList.toggle('hide', allReports || load(K.upd, []).filter((u) => u.v === 2 && u.by === me).length <= 5);
  $('recentUpd').innerHTML = ups.length ? ups.map((u) => '<div class="entry"><div class="grow"><strong>' + esc(u.site) + '</strong> <span class="hint">' + esc(dmy(u.date)) + ' · ' + esc(u.shift) + '</span><span class="meta">Job ' + esc(u.job) + ' · crew ' + two(u.crew) + ' · ' + esc(SUP[u.by] ? supLabel(u.by) : u.by) + (u.sample ? ' · sample' : '') + '</span><span class="meta" style="color:var(--ink)">' + esc(u.progress) + '</span><div class="acts"><button type="button" class="link" data-rep="open" data-id="' + esc(u.id) + '">Open message</button><button type="button" class="link" data-rep="edit" data-id="' + esc(u.id) + '">Correct</button></div></div></div>').join('') : '<p class="empty">No reports yet.</p>';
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
let allReports = false;
$('moreUpd').onclick = () => { allReports = true; renderUpd(); };
$('cancelUpd').onclick = () => { resetUpd(); restoreDraft('upd'); go('update'); };
const U_FIELDS = { uDate: 'date', uSite: 'site', uJob: 'job', uPlanned: 'planned', uDays: 'days', uReach: 'reach', uDrop: 'drop', uLeave: 'leave', uL3: 'l3', uL2: 'l2', uL1: 'l1', uMandays: 'mandays', uProgress: 'progress', uRemarks: 'remarks' };
$('recentUpd').onclick = (e) => {
  const b = e.target.closest('[data-rep]'), u = b && load(K.upd, []).find((x) => x.id === b.dataset.id && x.by === me); if (!u) return;
  if (b.dataset.rep === 'open') { showReport(u, 'Daily report', []); return; }
  resetUpd(); updEditing = u.id; updTouched = true; mdEdited = true; daysEdited = true; upd.shift = u.shift;
  UF.forEach((k) => { $(k).value = u[U_FIELDS[k]]; });
  go('update');
};
let photos = []; // photos chosen for the report on screen; never stored
function showReport(u, title, files) {
  photos = files;
  $('t-updok').textContent = title;
  $('updOkText').textContent = u.site + ' · job ' + u.job + ' · saved under ' + supLabel(me) + ', ' + stamp(u.changed || u.at);
  $('waText').textContent = waText(u);
  const can = photos.length && navigator.canShare && navigator.canShare({ files: photos });
  $('sharePhotos').classList.toggle('hide', !can);
  $('sharePhotos').textContent = 'Share ' + plural(photos.length, 'photo');
  $('photoLater').classList.toggle('hide', !photos.length || !!can);
  go('updok');
}
$('sharePhotos').onclick = async () => { try { await navigator.share({ files: photos }); } catch (e) { if (e.name !== 'AbortError') toast('Could not share the photos. Attach them in WhatsApp.'); } };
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
  const old = updEditing && load(K.upd, []).find((x) => x.id === updEditing && x.by === me), files = [...$('uPhotos').files];
  let u = { v: 2, id: newId('U'), by: me, at: new Date().toISOString(), date: v('uDate'), shift: upd.shift, site: v('uSite'), job: v('uJob'), planned: v('uPlanned'), days: v('uDays') === '' ? '' : int(v('uDays')), reach: v('uReach'), drop: v('uDrop'), leave: v('uLeave'), l3: int(v('uL3')), l2: int(v('uL2')), l1: int(v('uL1')), crew: crew(), mandays: v('uMandays') === '' ? '' : int(v('uMandays')), progress: v('uProgress'), remarks: v('uRemarks'), photos: $('uPhotos').files.length };
  if (old) { const { was, ...before } = old; u = { ...u, id: old.id, at: old.at, changed: u.at, photos: files.length || old.photos, was: [...(was || []), before].slice(-20) }; }
  const list = load(K.upd, []);
  if (!save(K.upd, old ? list.map((x) => x.id === old.id && x.by === me ? u : x) : list.concat(u))) return;
  if (!old) clearDraft('upd');
  resetUpd(); if (old) restoreDraft('upd');
  showReport(u, old ? 'Daily report corrected' : 'Daily report saved', files);
};
$('copyWa').onclick = async () => { try { await navigator.clipboard.writeText($('waText').textContent); toast('Copied. Paste it into WhatsApp.'); } catch (e) { toast('Could not copy. Press and hold the text to copy it.'); } };
$('shareWa').onclick = async () => {
  const text = $('waText').textContent;
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  location.href = 'https://wa.me/?text=' + encodeURIComponent(text);
};

// ---------- records ----------
// Hours per IRATA category for one quarter, laid out like the workbook's "Areas of Operation" table.
function renderQuarter(logs) {
  $('irata').classList.toggle('hide', !logs.length);
  if (!logs.length) return;
  const qs = [...new Set(logs.map((l) => quarterOf(l.start)))].sort().reverse();
  if (!qs.includes(quarter)) quarter = qs[0];
  $('quarter').innerHTML = qs.map((q) => '<option value="' + q + '"' + (q === quarter ? ' selected' : '') + '>' + periodLabel(q) + '</option>').join('');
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
// An entry with the names the office needs, so the file makes sense without this phone's lists.
const named = (l) => { const e = emp(l.empId); return { ...l, empName: e ? e.name : '', level: (e && e.level) || '', projectName: prjName(l.project), clientName: cliName(l.client), byName: SUP[l.by] ? SUP[l.by].name : '' }; };
const GROUPS = {
  emp: { key: (l) => l.empId, title: (k) => emp(k) ? emp(k).name + ' · ' + k : k },
  prj: { key: (l) => l.project, title: (k) => k + ' · ' + prjName(k) },
  day: { key: (l) => dayKey(new Date(l.start)), title: (k) => new Date(k + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), newestFirst: true }
};
function renderRecords() {
  $('byEmp').setAttribute('aria-pressed', groupBy === 'emp'); $('byPrj').setAttribute('aria-pressed', groupBy === 'prj'); $('byDay').setAttribute('aria-pressed', groupBy === 'day');
  // Supervisors see only the entries they saved; the office page combines everyone's.
  const mine = allLogs().filter((l) => l.by === me).sort((a, b) => b.start.localeCompare(a.start)), live = mine.filter((l) => !l.void);
  renderQuarter(live);
  const months = [...new Set(mine.map((l) => monthOf(l.start)))].sort().reverse();
  if (!months.includes(month)) month = months[0] || '';
  $('month').innerHTML = months.map((m) => '<option value="' + m + '"' + (m === month ? ' selected' : '') + '>' + periodLabel(m) + '</option>').join('');
  $('recTools').classList.toggle('hide', !mine.length);
  $('exportXlsx').textContent = month ? 'Excel timesheet for ' + periodLabel(month) : 'Excel timesheet';
  $('exportXlsx').disabled = !live.some((l) => monthOf(l.start) === month); $('exportCsv').disabled = !live.length;
  const n = unsent().length;
  $('sendOffice').disabled = !n && !load(K.sent, {})[me];
  $('sendHint').textContent = (n ? plural(n, 'new or changed record') + ' to send. ' : 'Everything has been sent. ') + 'The file holds all your hours and site updates, so sending it twice does no harm.';
  if (!mine.length) { $('recList').innerHTML = '<div class="card"><p class="empty">No hour entries yet.</p></div>'; $('removed').classList.add('hide'); return; }
  const q = $('recSearch').value.trim().toLowerCase();
  const hit = (l) => monthOf(l.start) === month && (!q || [l.empId, emp(l.empId) && emp(l.empId).name, l.project, prjName(l.project), l.client, l.remarks].some((x) => String(x || '').toLowerCase().includes(q)));
  const g = GROUPS[groupBy], groups = groupRows(live.filter(hit), g.key); if (g.newestFirst) groups.reverse();
  $('recList').innerHTML = groups.map(([k, rows]) => '<div class="card"><h3 style="margin:0 0 2px">' + esc(g.title(k)) + '</h3><p class="hint" style="margin:0 0 6px">' + plural(rows.length, 'entry', 'entries') + ' · ' + fmtH(categoryTotals(rows).total) + '<br>' + esc(totalsText(rows)) + '</p>' + rows.map((l) => entryHtml(l, true)).join('') + '</div>').join('') || '<div class="card"><p class="empty">Nothing matches in ' + periodLabel(month) + '.</p></div>';
  const gone = mine.filter((l) => l.void && hit(l));
  $('removed').classList.toggle('hide', !gone.length);
  $('removedSum').textContent = plural(gone.length, 'removed entry', 'removed entries');
  $('removedList').innerHTML = gone.map((l) => entryHtml(l, true)).join('');
}
$('byEmp').onclick = () => { groupBy = 'emp'; renderRecords(); };
$('byPrj').onclick = () => { groupBy = 'prj'; renderRecords(); };
$('byDay').onclick = () => { groupBy = 'day'; renderRecords(); };
$('month').onchange = () => { month = $('month').value; renderRecords(); };
$('recSearch').oninput = renderRecords;
const DONE = { shared: 'File shared.', downloaded: 'File saved to your downloads.' };
$('exportXlsx').onclick = async () => { const r = await giveFile(new File([makeXlsx(timesheetBook(myLogs().map(named), month))], 'anchorlog-timesheet-' + month + '-' + me + '.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'AnchorLog timesheet'); if (DONE[r]) toast(DONE[r]); };
$('exportCsv').onclick = () => giveFile(new File([toCsv(entryTable(myLogs().map(named)))], 'anchorlog-hours-' + todayKey() + '.csv', { type: 'text/csv' }), 'AnchorLog hours');

// ---------- sending to the office ----------
// Sample entries are left out. Removed entries go too, so the office copy drops them.
const mineToSend = () => ({ logs: allLogs().filter((l) => l.by === me && !l.sample), updates: load(K.upd, []).filter((u) => u.by === me && !u.sample && u.v === 2) });
function unsent() { const since = load(K.sent, {})[me] || '', m = mineToSend(); return [...m.logs, ...m.updates].filter((x) => lastTouched(x) > since); }
// A .txt name, because phones refuse to share .json files.
async function sendFile(title) {
  const at = new Date().toISOString(), m = mineToSend();
  const file = { app: 'anchorlog', format: 1, by: me, byName: SUP[me].name, at, logs: m.logs.map(named), updates: m.updates.map((u) => ({ ...u, byName: SUP[me].name })) };
  const r = await giveFile(new File([JSON.stringify(file)], 'anchorlog-office-' + me + '-' + todayKey() + '.txt', { type: 'text/plain' }), title);
  if (r === 'cancelled') return;
  save(K.sent, { ...load(K.sent, {}), [me]: at });
  toast(DONE[r] + (r === 'downloaded' ? ' Send it to the office.' : ''));
  if ($('s-records').classList.contains('on')) renderRecords();
}
$('sendOffice').onclick = () => sendFile('AnchorLog office file');

// ---------- this phone: company lists, backup, password ----------
const LIST_NAMES = { emp: 'employees', prj: 'projects', sup: 'supervisors' };
function renderSetup() {
  const own = load(K.lists, null);
  $('setupBack').dataset.go = me ? 'home' : 'login';
  $('listNow').textContent = (own ? 'Your lists, loaded ' + stamp(own.at) + ': ' : 'Sample lists: ') + plural(EMP.length, 'employee') + ', ' + plural(Object.keys(PRJ).length, 'project') + ', ' + plural(Object.keys(SUP).length, 'supervisor') + '.';
  $('dropLists').classList.toggle('hide', !own || !me);
  document.querySelectorAll('[data-signed]').forEach((el) => el.classList.toggle('hide', !me));
}
// Accepts the column names people commonly use, in any order.
const COLS = {
  empId: ['employeeid', 'empid', 'employeeno', 'employeenumber', 'empno', 'staffid', 'badgeno'], supId: ['supervisorid', 'supid', 'supervisorno'],
  name: ['name', 'employeename', 'fullname', 'supervisorname', 'empname'], role: ['designation', 'role', 'position', 'jobtitle', 'trade'], dept: ['department', 'dept'],
  level: ['iratalevel', 'level', 'irata'], shift: ['shift'], pay: ['paytype'], site: ['site', 'location'],
  project: ['projects', 'project', 'projectnumber', 'projectno', 'projectid', 'assignedprojects'], projectName: ['projectname', 'projectdescription'], client: ['client', 'clientnumber', 'clientno', 'clientid'], clientName: ['clientname']
};
const ID_OK = /^[A-Z0-9][A-Z0-9 ._\/&()-]{0,39}$/;
function levelOf(v) { const t = String(v).trim().toUpperCase(), m = /^(?:IRATA\s*)?(?:LEVEL|L)?\s*([123])$/.exec(t); return !t ? '' : m ? 'L' + m[1] : t === 'MANAGER' ? 'Manager' : 'Other'; }
// Turns sheets into lists. Each sheet is recognised by its headings: employees, projects or supervisors.
function readLists(sheets) {
  const out = {}, bad = [];
  sheets.forEach(({ rows }) => {
    let cols = null, at = -1;
    for (let i = 0; i < Math.min(10, rows.length) && !cols; i++) {
      const h = rows[i].map((x) => String(x).toLowerCase().replace(/[^a-z]/g, '')), c = {};
      Object.entries(COLS).forEach(([k, names]) => { const n = h.findIndex((x) => names.includes(x)); if (n >= 0) c[k] = n; });
      if ((c.supId !== undefined || c.empId !== undefined) && c.name !== undefined || c.project !== undefined && c.client !== undefined) { cols = c; at = i; }
    }
    if (!cols) return;
    const kind = cols.empId !== undefined ? 'emp' : cols.supId !== undefined ? 'sup' : 'prj';
    rows.slice(at + 1).forEach((r, i) => {
      const v = (k) => cols[k] === undefined ? '' : String(r[cols[k]] ?? '').trim().slice(0, 120), id = (k) => v(k).toUpperCase();
      if (!r.some((x) => String(x).trim())) return;
      const where = LIST_NAMES[kind] + ' row ' + (at + i + 2);
      if (kind === 'prj') {
        if (!ID_OK.test(id('project')) || !ID_OK.test(id('client'))) { bad.push(where + ' needs a project number and a client number'); return; }
        const p = out.prj = out.prj || {}, x = p[id('project')] = p[id('project')] || { name: v('projectName'), clients: [] };
        if (!x.clients.includes(id('client'))) x.clients.push(id('client'));
        (out.cli = out.cli || {})[id('client')] = v('clientName');
        return;
      }
      const key = id(kind === 'emp' ? 'empId' : 'supId');
      if (!ID_OK.test(key) || !v('name')) { bad.push(where + ' needs an ID and a name'); return; }
      if (kind === 'sup') { (out.sup = out.sup || {})[key] = { name: v('name'), site: v('site') }; return; }
      const list = out.emp = out.emp || [], projects = id('project').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean), had = list.find((e) => e.id === key);
      if (had) { had.projects = [...new Set([...had.projects, ...projects])]; return; }
      list.push({ id: key, name: v('name'), role: v('role'), dept: v('dept'), level: levelOf(v('level')), shift: v('shift'), pay: v('pay'), projects: [...new Set(projects)] });
    });
  });
  return { out, bad };
}
function setupMsg(t, ok) { $('setupMsg').innerHTML = t ? '<div class="' + (ok ? 'ok' : 'err') + '" role="status">' + esc(t) + '</div>' : ''; if (t) $('setupMsg').scrollIntoView({ block: 'center' }); }
async function loadLists(file) {
  const sheets = /\.xlsx$/i.test(file.name) ? await readXlsx(await file.arrayBuffer()) : [{ rows: parseCsv(await file.text()) }];
  const { out, bad } = readLists(sheets), kinds = Object.keys(LIST_NAMES).filter((k) => out[k]);
  if (bad.length) throw new Error('Nothing was loaded. Fix this in the file: ' + bad.slice(0, 4).join('; ') + (bad.length > 4 ? '; and ' + (bad.length - 4) + ' more' : '') + '.');
  if (!kinds.length) throw new Error('No list was found. The first row needs headings such as Employee ID and Name, or Project number and Client number. Download the template to see the layout.');
  const own = load(K.lists, null);
  // A list this file leaves out stays as it was, except that sample employees never mix with real projects.
  const next = { at: new Date().toISOString(), sup: { ...(out.sup || SUP) }, emp: out.emp || EMP, prj: out.prj || PRJ, cli: out.cli || CLI };
  if (me && !next.sup[me]) next.sup[me] = SUP[me]; // never lock out the person signed in
  if (!own && !(out.emp && out.prj) && (out.emp || out.prj)) throw new Error('Nothing was loaded. The first time, put employees and projects in one Excel file, each on its own sheet.');
  const lost = [...new Set(next.emp.flatMap((e) => e.projects).filter((p) => !next.prj[p]))];
  if (lost.length) throw new Error('Nothing was loaded. Employees are assigned to projects that are not in the project list: ' + lost.slice(0, 5).join(', ') + (lost.length > 5 ? ' and ' + (lost.length - 5) + ' more' : '') + '.');
  if (!save(K.lists, next)) return;
  save(K.logs, allLogs().filter((l) => !l.sample)); save(K.upd, load(K.upd, []).filter((u) => !u.sample));
  useLists(); if (me) startForms(); renderSetup(); setLoginHelp();
  setupMsg('Loaded ' + kinds.map((k) => (k === 'emp' ? out.emp.length : Object.keys(out[k]).length) + ' ' + LIST_NAMES[k]).join(', ') + '.', true);
}
async function fromInput(input, fn) { const f = input.files[0]; input.value = ''; if (!f) return; try { if (f.size > 20 * 1024 * 1024) throw new Error('This file is too large.'); await fn(f); } catch (e) { setupMsg(e.message || 'This file could not be read.'); } }
$('listFile').onchange = () => fromInput($('listFile'), loadLists);
$('pickLists').onclick = () => $('listFile').click();
$('template').onclick = () => giveFile(new File([makeXlsx([
  { name: 'Employees', rows: [['Employee ID', 'Name', 'Designation', 'Department', 'IRATA level', 'Shift', 'Pay type', 'Projects'], ...EMP.map((e) => [e.id, e.name, e.role, e.dept, e.level, e.shift, e.pay, e.projects.join(', ')])] },
  { name: 'Projects', rows: [['Project number', 'Project name', 'Client number', 'Client name'], ...Object.entries(PRJ).flatMap(([p, x]) => x.clients.map((c) => [p, x.name, c, cliName(c)]))] },
  { name: 'Supervisors', rows: [['Supervisor ID', 'Name', 'Site'], ...Object.entries(SUP).map(([id, x]) => [id, x.name, x.site])] }
])], 'anchorlog-lists.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'AnchorLog lists');
$('dropLists').onclick = () => {
  if (!DEMO.sup[me]) { setupMsg('Your ID is not in the sample lists, so going back to them would lock you out.'); return; }
  localStorage.removeItem(K.lists); useLists(); startForms(); renderSetup(); setLoginHelp(); setupMsg('Back to the sample lists. Your entries are kept.', true);
};
$('backup').onclick = () => sendFile('AnchorLog backup');
$('pickBackup').onclick = () => $('backupFile').click();
$('backupFile').onchange = () => fromInput($('backupFile'), async (file) => {
  const f = parseOfficeFile(await file.text());
  if (f.by !== me) throw new Error('This file belongs to ' + (f.byName || f.by || 'someone else') + '. Sign in as them to restore it.');
  const own = (list) => list.filter((x) => x.by === me), before = allLogs().length + load(K.upd, []).length;
  const logs = mergeRecords(allLogs(), own(f.logs)), ups = mergeRecords(load(K.upd, []), own(f.updates));
  if (!save(K.logs, logs) || !save(K.upd, ups)) return;
  setupMsg('Restored. ' + plural(logs.length + ups.length - before, 'record') + ' added to this phone.' + (f.skipped ? ' ' + plural(f.skipped, 'damaged record') + ' skipped.' : ''), true);
});
// Changing the password and clearing the phone both ask for the current password, with the sign-in limits.
async function confirmPw(pw) {
  const st = throttleOf(me), rec = load(K.pw, {})[me];
  if (st.until > Date.now()) throw new Error('Too many wrong attempts. Wait ' + Math.ceil((st.until - Date.now()) / 1000) + ' seconds and try again.');
  if (!rec || !(await matches(me, pw, rec))) { recordFail(me); throw new Error('Your current password is wrong.'); }
  clearFails(me);
}
$('pwForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    if ($('newPw').value.length < 10) throw new Error('The new password must be at least 10 characters.');
    if ($('newPw').value !== $('newPw2').value) throw new Error('The two new passwords do not match.');
    await confirmPw($('oldPw').value);
    if (!save(K.pw, { ...load(K.pw, {}), [me]: await newRecord($('newPw').value) })) return;
    ['oldPw', 'newPw', 'newPw2'].forEach((k) => { $(k).value = ''; });
    setupMsg('Password changed.', true);
  } catch (err) { setupMsg(err.message); }
};
$('clearAll').onclick = () => { $('clearConfirm').classList.remove('hide'); $('clearPw').focus(); };
$('clearNo').onclick = () => $('clearConfirm').classList.add('hide');
$('clearYes').onclick = async () => {
  try { await confirmPw($('clearPw').value); } catch (e) { setupMsg(e.message); return; }
  Object.values(K).forEach((k) => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) {} }); location.reload();
};

// ---------- app updates ----------
// A new version downloads in the background and is swapped in whole, when the person taps Update
// or the next time the app is fully closed. That way a half-filled form is never interrupted.
let swReg = null;
function offerUpdate(worker) { $('update').classList.remove('hide'); $('doUpdate').onclick = () => { $('doUpdate').disabled = true; worker.postMessage('update'); }; }
if ('serviceWorker' in navigator) addEventListener('load', async () => {
  let reloading = false; const hadOne = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading || !hadOne || !$('doUpdate').disabled) return; reloading = true; location.reload(); });
  try { swReg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); } catch (e) { return; }
  if (!swReg) return;
  if (swReg.waiting && hadOne) offerUpdate(swReg.waiting);
  swReg.addEventListener('updatefound', () => { const w = swReg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && swReg.waiting && navigator.serviceWorker.controller) offerUpdate(w); }); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) swReg.update().catch(() => {}); });
});
$('checkUpdate').onclick = async () => {
  if (!swReg) { toast('Updates are not available in this browser.'); return; }
  try { await swReg.update(); } catch (e) { toast('Could not check. Are you online?'); return; }
  toast(swReg.installing || swReg.waiting ? 'A new version is being downloaded.' : 'You have the latest version.');
};

// ---------- boot ----------
// Loading lists before signing in is only for a phone nobody has set up yet.
function setLoginHelp() {
  const own = !!load(K.lists, null);
  $('demoHelp').classList.toggle('hide', own);
  $('firstLists').classList.toggle('hide', own || Object.keys(load(K.pw, {})).length > 0);
}
setMode('signin'); setLoginHelp();
let saved = null; try { saved = JSON.parse(localStorage.getItem(K.sess) || sessionStorage.getItem(K.sess) || 'null'); } catch (e) {}
if (saved && SUP[saved.id] && saved.exp > Date.now()) { me = saved.id; startForms(); go('home'); } else { try { localStorage.removeItem(K.sess); sessionStorage.removeItem(K.sess); } catch (e) {} resetLog(); resetBulk(); resetUpd(); go('login'); }
// Ask the phone not to clear saved entries when it runs low on space.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
