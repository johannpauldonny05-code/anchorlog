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
const K = { pw: 'al.passwords', logs: 'al.logs', upd: 'al.updates', sess: 'al.session', lists: 'al.lists', drafts: 'al.drafts', sent: 'al.sent', throttle: 'al.throttle', tip: 'al.tip', auth: 'al.authenticator' };
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
// Losing an entry gets the full error screen. Losing a draft only gets a message, because it is saved on every key press.
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { if (k === K.logs || k === K.upd) showFault('storage'); else toast('Could not save on this phone. Its storage is full or blocked.'); return false; } };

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
// undo: { label, run } adds a button to the message, and the message stays longer.
function toast(msg, undo) {
  const t = $('toast'); t.innerHTML = '<span>' + esc(msg) + '</span>' + (undo ? '<button type="button">' + esc(undo.label) + '</button>' : '');
  if (undo) t.querySelector('button').onclick = () => { t.classList.add('hide'); undo.run(); };
  t.classList.add('hide'); void t.offsetWidth; t.classList.remove('hide'); // restart the slide-in
  clearTimeout(tt); tt = setTimeout(() => t.classList.add('hide'), undo ? 6000 : 2800);
}
const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
const shake = (el) => { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); };

// ---------- error screen ----------
// Covers the app without leaving the screen underneath, so a filled-in form is still there afterwards.
const FAULTS = {
  storage: { title: 'Not saved', text: 'This phone has no room left, or it is blocking AnchorLog from saving. Free some space by deleting photos or apps, then try again. What you typed is still here.', main: 'Go back and try again' },
  crash: { title: 'Something went wrong', text: 'AnchorLog ran into a problem on this screen. Hours and site updates you already submitted are safe on this phone.', main: 'Reload AnchorLog', reload: true }
};
function showFault(kind) {
  const f = FAULTS[kind];
  $('faultTitle').textContent = f.title; $('faultText').textContent = f.text; $('faultMain').textContent = f.main;
  $('faultMain').onclick = () => { if (f.reload) location.reload(); else $('fault').classList.add('hide'); };
  $('faultBackup').classList.toggle('hide', !me);
  $('fault').classList.remove('hide'); $('faultTitle').focus(); buzz([40, 60, 40]);
}
$('faultBackup').onclick = () => sendFile('AnchorLog backup').catch(() => toast('Could not make the backup file.'));
addEventListener('error', (e) => { if (e.error) showFault('crash'); });
addEventListener('unhandledrejection', () => toast('That did not work. Please try again.'));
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
// A shift drawn as a length of rope, one stretch per category. The line under its end is the overtime.
const partsOf = (l) => l.v === 2 ? CATS.map((c) => [c.k, l[c.k] || 0, c.label]) : [['old', entryHours(l), 'Not categorised']];
function ropeHtml(l, cls = '', style = '') {
  const tot = l.total || entryHours(l);
  return '<span class="ropewrap ' + cls + '" style="' + style + '" aria-hidden="true"><span class="rope">' + partsOf(l).filter(([, h]) => h > 0).map(([k, h]) => '<i class="k-' + k + '" style="--h:' + h + '"></i>').join('') + '</span>' + (l.ot > 0 && tot ? '<u style="width:' + Math.min(100, l.ot / tot * 100) + '%"></u>' : '') + '</span>';
}
const keyHtml = (l) => partsOf(l).filter(([, h]) => h > 0).map(([k, h, t]) => '<span class="key"><i class="sw k-' + k + '"></i>' + t + ' ' + fmtH(h) + '</span>').join('') + (l.ot > 0 ? '<span class="key"><i class="otk"></i>Overtime ' + fmtH(l.ot) + '</span>' : '');
const COIL = '<svg class="coil" viewBox="0 0 120 84" fill="none" stroke="currentColor" stroke-width="5" aria-hidden="true"><ellipse cx="56" cy="46" rx="42" ry="28"/><ellipse cx="56" cy="46" rx="31" ry="19"/><ellipse cx="56" cy="46" rx="20" ry="10"/><path d="M50 14c-5 20-5 44 0 64M61 14c5 20 5 44 0 64M96 56c6 10 12 14 20 14"/></svg>';
const emptyHtml = (title, text) => '<div class="empty">' + COIL + '<strong>' + title + '</strong><p>' + text + '</p></div>';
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
let waiting = null; // { id, pw } between the password and the authenticator code at sign-in
let sel = null; // selected employee id
let upd = { shift: '' };
let groupBy = 'emp';
let quarter = ''; // quarter shown in Records, e.g. '2026-Q3'
let month = ''; // month shown in Records, e.g. '2026-08'
let editing = null; // id of the hour entry being corrected
let updEditing = null; // id of the site report being corrected
let opened = null; // id of the entry shown in full
let au = null; // authenticator screen: { step, pw, keys, next }
let day = null; // day shown on the first screen, e.g. '2026-08-03'; null means today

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
const SK_MS = 300;
const skRow = () => '<div class="entry" aria-hidden="true" style="padding:12px 0"><span class="sk" style="width:55%;height:18px"></span><span class="sk" style="width:75%"></span><span class="sk"></span></div>';
const skRows = (n) => Array.from({ length: n }, skRow).join('');
const SKELETONS = { home: { crew: () => skRows(3) }, update: { recentUpd: () => skRows(2) }, records: { recList: () => skRows(4) } };
const RENDER = { home: () => renderHome(), log: () => renderLog(), bulk: () => renderBulk(), update: () => renderUpd(), records: () => renderRecords(), setup: () => renderSetup(), auth: () => startAuth() };
const TABS = ['home', 'records', 'setup'], ORDER = ['login', 'home', 'records', 'setup'];
let loadToken = 0, screen = '';
function go(name) {
  if (editing && name !== 'log') { resetLog(); restoreDraft('log'); } // leaving a correction drops it
  if (updEditing && name !== 'update') { resetUpd(); restoreDraft('upd'); }
  if (name !== 'auth') { au = null; $('authForm').innerHTML = ''; } // forget a half-finished authenticator setup, and the password typed for it
  $('toast').classList.add('hide');
  const token = ++loadToken, from = screen, sk = SKELETONS[name] || {}, scr = $('s-' + name);
  screen = name;
  document.querySelectorAll('.screen').forEach((s) => { s.classList.toggle('on', s === scr); s.classList.remove('loading', 'from-left', 'swap'); s.removeAttribute('aria-busy'); });
  // Forward slides in from the right, back from the left. Log hours and Bulk log swap in place.
  if (['log', 'bulk'].includes(from) && ['log', 'bulk'].includes(name)) scr.classList.add('swap');
  else if (ORDER.includes(name) && (!ORDER.includes(from) || ORDER.indexOf(name) < ORDER.indexOf(from))) scr.classList.add('from-left');
  document.body.dataset.screen = name;
  $('tabbar').classList.toggle('hide', !me || !TABS.includes(name));
  $('tabbar').querySelectorAll('[data-go]').forEach((b) => { if (b.dataset.go === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  trackBack(name);
  window.scrollTo(0, 0);
  if (!RENDER[name]) return;
  if (name === 'update' && !updTouched) prefillUpd();
  if (name === 'bulk' && !$('bProject').value) resetBulk(); // untouched form: start again from today's date
  RENDER[name](); // everything is usable at once; only the lists wait
  if (!Object.keys(sk).length) return;
  scr.classList.add('loading'); scr.setAttribute('aria-busy', 'true');
  Object.keys(sk).forEach((id) => { $(id).innerHTML = sk[id](); });
  setTimeout(() => {
    if (token !== loadToken) return;
    RENDER[name]();
    scr.classList.remove('loading'); scr.removeAttribute('aria-busy');
  }, SK_MS);
}
// The phone's own back button or swipe returns to the first screen instead of closing the app.
let skipPop = false;
const rootScreen = () => me ? 'home' : 'login';
function trackBack(name) {
  const deep = !!(history.state && history.state.deep);
  if (name !== rootScreen()) { if (!deep) history.pushState({ deep: true }, ''); } else if (deep) { skipPop = true; history.back(); }
}
addEventListener('popstate', () => { if (skipPop) { skipPop = false; return; } if ($('sheet').open) $('sheet').close(); if (screen !== rootScreen()) go(rootScreen()); });
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  const to = b.dataset.go;
  if (b.dataset.reset) resetLog();
  if (to === 'home' && b.closest('#tabbar')) day = null;
  if (to === 'log' || to === 'bulk') useDay(to);
  go(to);
});

// ---------- login ----------
function setMode(m) {
  mode = m; waiting = null; $('loginCode').value = '';
  $('codeStep').classList.add('hide'); $('pwStep').classList.remove('hide');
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
function msg(t, ok) { $('loginMsg').innerHTML = t ? '<div class="' + (ok ? 'ok' : 'err shake') + '" role="alert">' + esc(t) + '</div>' : ''; if (t && !ok) buzz(40); }
const lockText = (ms) => 'Too many wrong attempts. Wait ' + Math.ceil(ms / 1000) + ' seconds and try again.';
// Counts the wait down on the button, so nobody has to guess when to try again.
let lockT;
function showLock(id) {
  clearInterval(lockT);
  const tick = () => {
    const left = throttleOf(id).until - Date.now(), here = normId($('supId').value) === id && mode === 'signin';
    if (left <= 0 || !here) { clearInterval(lockT); $('loginBtn').disabled = false; $('loginBtn').textContent = mode === 'create' ? 'Create password and sign in' : 'Sign in'; if (left <= 0 && here) msg(''); return; }
    const sec = Math.ceil(left / 1000); $('loginBtn').disabled = true; $('loginBtn').textContent = 'Try again in ' + Math.floor(sec / 60) + ':' + pad(sec % 60);
  };
  tick(); lockT = setInterval(tick, 500);
}
function wrongLogin(id) {
  recordFail(id);
  const st = throttleOf(id), left = MAX_FAILS - st.n;
  msg('ID or password is wrong.' + (left > 0 && left <= 2 ? ' ' + plural(left, 'try', 'tries') + ' left before a 30 second wait.' : ''));
  if (st.until > Date.now()) showLock(id);
}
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
  if (waiting) { codeLogin(); return; }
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
      if (st.until > Date.now()) { msg(lockText(st.until - Date.now())); showLock(id); return; }
      const pws = load(K.pw, {}), rec = SUP[id] ? pws[id] : null;
      // Same message for unknown ID, missing password and wrong password: no account enumeration.
      if (!rec) { wrongLogin(id); return; }
      if (!(await matches(id, pw, rec))) { wrongLogin(id); return; }
      if (typeof rec === 'string') { pws[id] = await newRecord(pw); save(K.pw, pws); } // upgrade v1 -> v2
    }
  } catch (err) { msg(err.message || 'Sign-in failed.'); return; }
  clearFails(id); clearInterval(lockT); $('loginBtn').disabled = false; msg('');
  if (authOn(id)) {
    waiting = { id, pw }; $('pw').value = '';
    $('loginTitle').textContent = 'Type the 6 numbers'; $('loginIntro').textContent = 'Open your authenticator app and find AnchorLog. The numbers change every 30 seconds.';
    $('pwStep').classList.add('hide'); $('codeStep').classList.remove('hide'); $('loginCode').focus();
    return;
  }
  signedIn(id);
};
// Second step of signing in, only when the authenticator is on.
async function codeLogin() {
  const mine = waiting;
  if ($('codeBtn').disabled) return;
  $('codeBtn').disabled = true;
  try {
    const { backup } = await confirmCode(mine.id, mine.pw, $('loginCode').value);
    if (waiting !== mine) return; // went back meanwhile
    if (backup && !saveAuth(mine.id, null)) return;
    setMode('signin'); signedIn(mine.id);
    if (backup) toast(BACKUP_USED);
  } catch (err) { if (waiting === mine) msg(err.message || 'That did not work. Please try again.'); }
  finally { $('codeBtn').disabled = false; }
}
$('codeBack').onclick = () => setMode('signin');
function signedIn(id) {
  me = id; day = null;
  const keep = $('keep').checked;
  const sess = JSON.stringify({ id, exp: Date.now() + (keep ? 7 * 86400000 : 12 * 3600000) });
  try { (keep ? localStorage : sessionStorage).setItem(K.sess, sess); (keep ? sessionStorage : localStorage).removeItem(K.sess); } catch (err) {}
  $('pw').value = ''; $('pw2').value = '';
  startForms();
  go('home');
}
$('signOut').onclick = () => { try { localStorage.removeItem(K.sess); sessionStorage.removeItem(K.sess); } catch (e) {} editing = null; updEditing = null; me = null; setMode('signin'); go('login'); };

// ---------- first screen: one day of the crew ----------
function todays(list) { return list.filter((x) => dayKey(new Date(x.at)) === todayKey()); }
const shownDay = () => day || todayKey();
const startDay = (l) => dayKey(new Date(l.start));
const noon = (k) => new Date(k + 'T12:00');
// A new form starts on the day being looked at. A form already in use is left alone.
function useDay(kind) {
  const [a, b] = kind === 'log' ? ['start', 'end'] : ['bStart', 'bEnd'];
  if (editing || draftNote[kind] || (kind === 'log' ? sel : $('bProject').value)) return;
  if (kind === 'bulk') resetBulk();
  [a, b].forEach((k) => { $(k).value = shownDay() + 'T' + (k === a ? '07:00' : '17:00'); });
}
function renderWeek(mine) {
  $('week').innerHTML = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - 6 + i);
    const k = dayKey(d), h = categoryTotals(mine.filter((l) => startDay(l) === k)).total;
    return '<button type="button" data-day="' + k + '" aria-pressed="' + (k === shownDay()) + '" aria-label="' + d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + (h ? fmtH(h) : 'no hours') + '">' + d.toLocaleDateString('en-GB', { weekday: 'short' }) + '<b>' + d.getDate() + '</b><i>' + (h ? fmtH(h) : '–') + '</i></button>';
  }).join('');
}
// Everyone's shift on one clock, so gaps and late finishes stand out.
function boardHtml(logs, k) {
  const zero = new Date(k + 'T00:00'), hour = (iso) => (new Date(iso) - zero) / 3600000;
  let lo = Math.min(6, ...logs.map((l) => Math.floor(hour(l.start)))), hi = Math.max(18, ...logs.map((l) => Math.ceil(hour(l.end))));
  const step = hi - lo > 14 ? 4 : 3; lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const at = (h) => (h - lo) / (hi - lo) * 100, marks = []; for (let h = lo; h <= hi; h += step) marks.push(h);
  return '<div class="axis" aria-hidden="true">' + marks.map((h) => '<span style="left:' + at(h) + '%">' + pad(((h % 24) + 24) % 24) + '</span>').join('') + '</div>' +
    logs.map((l, i) => entryHtml(l, true, '<span class="track" style="--g:' + step / (hi - lo) * 100 + '%;--l:' + at(hour(l.start)) + '%;--w:' + (at(hour(l.end)) - at(hour(l.start))) + '%;--n:' + Math.min(i, 8) + '">' + ropeHtml(l) + '</span>')).join('');
}
function renderHome() {
  const s = SUP[me], k = shownDay(), today = k === todayKey(), mine = myLogs(), logs = mine.filter((l) => startDay(l) === k).sort((a, b) => a.start.localeCompare(b.start));
  $('hWho').textContent = s.name; $('hSub').textContent = me + ' · ' + s.site;
  $('t-home').textContent = (today ? 'Today, ' : '') + noon(k).toLocaleDateString('en-GB', today ? { day: 'numeric', month: 'long' } : { weekday: 'long', day: 'numeric', month: 'long' });
  renderWeek(mine);
  const t = { v: 2, ...categoryTotals(logs) }, people = new Set(logs.map((l) => l.empId)).size;
  $('dayTotal').textContent = logs.length ? plural(people, 'person', 'people') + ', ' + fmtH(t.total) : 'Nobody logged yet' + (today ? ' today' : '');
  $('dayKeys').innerHTML = logs.length ? keyHtml(t) + (t.old ? '<span class="key"><i class="sw k-old"></i>Not categorised ' + fmtH(t.old) + '</span>' : '') : '';
  renderRepeat();
  const offer = !$('repeat').classList.contains('hide');
  $('crew').after($('hSend')); $(logs.length ? 'hSend' : 'dayTotal').after($('repeat')); // the crew offer drops below once someone is logged
  $('crew').innerHTML = logs.length ? boardHtml(logs, k) : offer ? '' : emptyHtml('Start with the crew', 'Tap Log hours for one person, or Bulk log for the whole crew.');
  const ups = load(K.upd, []).filter((u) => u.by === me && u.date === k);
  $('hUpd').textContent = ups.length ? 'Saved ' + fmtT(new Date(ups[ups.length - 1].at)) : 'Not done yet';
  $('hFoot').textContent = 'Everything is saved under your name.';
  const n = unsent().length;
  $('hSend').innerHTML = '<span>' + plural(n, 'record') + ' not sent to the office yet</span>' + ARROW; $('hSend').classList.toggle('hide', !n);
  installTip();
}
const ARROW = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
$('week').onclick = (e) => { const b = e.target.closest('[data-day]'); if (!b) return; day = b.dataset.day === todayKey() ? null : b.dataset.day; opened = null; renderHome(); $('week').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); };
function showSignal(changed) {
  $('offline').classList.toggle('hide', navigator.onLine !== false);
  if (changed && navigator.onLine) toast('Back online.');
}
addEventListener('online', () => showSignal(true)); addEventListener('offline', () => showSignal(true)); showSignal();
function installTip() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const el = $('installTip');
  if (standalone || load(K.tip, false)) { el.classList.add('hide'); return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  el.innerHTML = '<div class="grow">' + (ios ? 'Put AnchorLog on your home screen: tap Share in Safari, then "Add to Home Screen".'
    : 'Install AnchorLog: open the browser menu (⋮) and tap "Install app" or "Add to Home screen".' + (deferred ? '<button class="btn small" id="doInstall">Install now</button>' : '')) + '</div><button type="button" class="link" id="hideTip">Hide</button>';
  el.classList.remove('hide');
  $('hideTip').onclick = () => { save(K.tip, true); el.classList.add('hide'); };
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
const levelTag = (e) => '<span class="lv">' + esc({ Manager: 'Mgr', Other: 'Oth' }[e.level] || e.level || '–') + '</span>';
function renderSearch() {
  const q = $('q').value.trim().toLowerCase();
  const m = q ? EMP.filter((e) => e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q)).slice(0, 5) : [];
  $('results').innerHTML = m.map((e) => '<button type="button" role="option" data-emp="' + esc(e.id) + '">' + levelTag(e) + '<span><strong>' + esc(e.name) + '</strong><small>' + esc(e.id) + ' · ' + esc(e.role) + '</small></span></button>').join('');
  $('results').classList.toggle('hide', !m.length);
  $('noMatch').classList.toggle('hide', !q || m.length > 0);
}
// People this supervisor logged most recently, one tap away.
function renderRecent() {
  const ids = [...new Set(myLogs().sort((a, b) => b.at.localeCompare(a.at)).map((l) => l.empId))].filter(emp).slice(0, 4);
  $('recentEmp').innerHTML = ids.length && !$('q').value.trim() ? '<span class="hint">Logged recently</span>' + ids.map((id) => '<button type="button" data-emp="' + esc(id) + '">' + levelTag(emp(id)) + '<span><strong>' + esc(emp(id).name) + '</strong><small>' + esc(id) + ' · ' + esc(emp(id).role) + '</small></span></button>').join('') : '';
}
$('recentEmp').onclick = (e) => { const b = e.target.closest('[data-emp]'); if (b) pickEmp(b.dataset.emp); };
let searchT;
$('q').oninput = () => {
  clearTimeout(searchT); renderRecent();
  if (!$('q').value.trim()) { renderSearch(); return; }
  $('noMatch').classList.add('hide');
  $('results').innerHTML = Array.from({ length: 3 }, () => '<div aria-hidden="true" style="padding:10px 0"><span class="sk" style="width:50%;height:18px"></span><span class="sk" style="width:70%"></span></div>').join('');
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
  $('empCard').innerHTML = '<div class="person">' + levelTag(e) + '<div class="grow"><h3>' + esc(e.name) + '</h3><span class="hint">' + esc(e.id) + '</span></div><button type="button" class="link" id="chgEmp">Change</button></div>' +
    '<p class="facts">' + [e.role, e.dept, e.shift, e.pay].filter(Boolean).map(esc).join(' · ') + '</p>';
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
}
// Up to six choices are shown as rows to tap; longer lists use the phone's own picker. The select holds the value either way.
const openPick = {};
// Leaves the page alone when nothing changed, so rows do not replay their entrance on every key press.
const put = (el, html) => { if (el.shown !== html) { el.innerHTML = html; el.shown = html; } };
function pickRows(id, nameOf) {
  const box = $(id + 'Box'), s = $(id), opts = [...s.options].map((o) => o.value).filter(Boolean), rows = opts.length > 0 && opts.length <= 6;
  s.classList.toggle('hide', rows);
  if (!rows) { put(box, ''); return; }
  const only = s.value && !openPick[id];
  put(box, opts.filter((v) => !only || v === s.value).map((v) => '<button type="button" class="opt" data-opt="' + id + '" data-v="' + esc(v) + '" aria-pressed="' + (v === s.value) + '"><span class="dot"></span><span class="grow"><strong>' + esc(nameOf(v) || v) + '</strong><span class="hint">' + (nameOf(v) ? esc(v) : '') + '</span></span>' + (only && opts.length > 1 ? '<em>Change</em>' : '') + '</button>').join(''));
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-opt]'); if (!b) return;
  const id = b.dataset.opt, s = $(id), same = s.value === b.dataset.v;
  openPick[id] = same && !openPick[id];
  if (!same) s.value = b.dataset.v;
  if (!same) s.dispatchEvent(new Event('change', { bubbles: true })); else if (id[0] === 'b') renderBulk(); else renderLog();
  const again = $(id + 'Box').querySelector('[aria-pressed=true]'); if (again) again.focus({ preventScroll: true });
});
$('project').onchange = () => { fillClients(); renderLog(); };
$('client').onchange = renderLog;
['start', 'end'].forEach((k) => $(k).oninput = () => { const d = duration(); if (d > 0) $('slider').value = Math.min(16, Math.max(0.5, Math.round(d * 2) / 2)); renderLog(); });
$('slider').oninput = () => { const a = parseLocal($('start').value); if (!a) return; $('end').value = localInput(new Date(a.getTime() + $('slider').value * 3600000)); renderLog(); };
$('split').oninput = renderLog;
$('remarks').oninput = () => { $('rc').textContent = $('remarks').value.length + ' / 500 characters'; renderLog(); };
function check() {
  const d = duration(), split = {}, ot = num($('ot').value);
  CATS.forEach((c) => { split[c.k] = num($(c.k).value); });
  const sum = sumCats(split);
  const problems = [], need = (at, t) => problems.push({ at, t });
  if (!sel) need('#sPerson', 'choose an employee');
  if (d <= 0) need('#sTime', 'fix the working time');
  else if (d > 24) need('#sTime', 'keep the shift under 24 hours');
  else splitProblems(d, split, ot).forEach((t) => need('#sSplit', t));
  const a = parseLocal($('start').value), b = parseLocal($('end').value);
  if (d > 0 && startsLate(a)) need('#sTime', LATE);
  const clash = sel && clashOf(sel, { a, b, d }, liveLogs(), editing);
  if (clash) need('#sTime', 'change the time (already logged)');
  if (!$('project').value) need('#sProject', 'pick a project');
  if (!$('client').value) need('#sProject', 'pick a client');
  return { d, split, ot, sum, problems, clash };
}
const LATE = 'choose a start time that is not after today';
const startsLate = (a) => dayKey(a) > todayKey();
// The line above the submit button: the next thing to do, and a tap goes there.
function showNext(id, problems, ready) {
  const b = $(id), p = problems[0];
  b.textContent = p ? 'Next: ' + p.t : ready; b.dataset.at = p ? p.at : ''; b.disabled = !p;
}
const listText = (problems) => problems.map((p) => p.t).join(', ');
function jump(b) {
  const el = b.dataset.at && document.querySelector(b.dataset.at); if (!el) return;
  const box = el.closest('.sec') || el;
  el.scrollIntoView({ block: el === box ? 'start' : 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash');
}
// A greyed-out submit button lets the tap through to here, so tapping it explains what is missing.
document.addEventListener('click', (e) => {
  const bar = e.target.closest('.action'); if (!bar || !e.target.matches('.next, .action')) return;
  const n = bar.querySelector('.next'); if (n.disabled) return;
  if (e.target === bar) { shake(n); buzz(30); }
  jump(n);
});
function putRest(input, c) { input.value = round2(num(input.value) + c.d - c.sum); input.dispatchEvent(new Event('input', { bubbles: true })); }
// Updates the rope, the running total and the "put the rest here" labels of one set of hours.
function showBreakdown(box, c) {
  const d = Math.max(c.d, 0), left = round2(d - c.sum), good = c.d > 0 && Math.abs(c.sum - c.d) < 0.001, el = box.querySelector('[data-bd]'), can = c.d > 0 && c.d <= 24 && left > 0;
  if (good && el.classList.contains('bad')) buzz(15);
  el.className = 'sum ' + (good ? 'good' : c.sum > d ? 'bad' : c.sum ? 'bad' : '');
  el.textContent = good ? 'All ' + fmtH(c.sum) + ' accounted for' : c.sum > d ? 'Too many hours: ' + fmtH(c.sum) + ' of ' + fmtH(d) + ', take off ' + fmtH(-left) : c.sum ? 'Missing hours: ' + fmtH(c.sum) + ' of ' + fmtH(d) + ', ' + fmtH(left) + ' to go' : 'Share out ' + fmtH(d) + '. Tap a kind of work to put it all there.';
  const set = (i, h) => { i.style.setProperty('--h', h); i.classList.toggle('z', !(h > 0)); };
  CATS.forEach((x) => set(box.querySelector('.rope .k-' + x.k), c.split[x.k])); set(box.querySelector('.rope .k-rest'), Math.max(left, 0));
  box.querySelector('.ropewrap u').style.width = d ? Math.min(100, c.ot / Math.max(d, c.sum) * 100) + '%' : 0;
  box.querySelectorAll('[data-fill]').forEach((b) => { b.disabled = !can; b.querySelector('small').textContent = can ? '+ ' + fmtH(left) : ''; });
  box.querySelector('[data-oterr]').classList.toggle('hide', !(c.d > 0 && c.ot > c.d + 0.001));
}
const stepperHtml = (v, k, label, id) => '<span class="stepper"><button type="button" data-step="-1" aria-label="Less ' + label + '">−</button><input data-f="' + k + '"' + (id ? ' id="' + k + '"' : '') + ' value="' + esc(v[k]) + '" type="number" inputmode="decimal" min="0" step="0.5" placeholder="0" aria-label="' + label + ' hours"><button type="button" data-step="1" aria-label="More ' + label + '">+</button></span>';
// The five IRATA categories, their running total and OT. Used for one person, for a group and for each adjusted person.
function hoursHtml(v, ids) {
  return '<div class="ropewrap" aria-hidden="true"><div class="rope big">' + CATS.map((c) => '<i class="z k-' + c.k + '" style="--h:0"></i>').join('') + '<i class="k-rest" style="--h:1"></i></div><u style="width:0;margin-top:-5px;margin-bottom:8px"></u></div><p class="sum" data-bd' + (ids ? ' id="bd"' : '') + ' role="status"></p>' +
    CATS.map((c) => '<div class="split"><button type="button" class="put" data-fill="' + c.k + '"><i class="sw k-' + c.k + '"></i><span>' + c.label + '<small></small></span></button>' + stepperHtml(v, c.k, c.label, ids) + '</div>').join('') +
    '<div class="split ot"><span class="put"><i class="sw otsw"></i><span>Overtime<small>Part of the total</small></span></span>' + stepperHtml(v, 'ot', 'Overtime', ids) + '</div><div class="err hide" data-oterr' + (ids ? ' id="otErr"' : '') + '>Overtime can\'t be more than the total time.</div>';
}
$('split').innerHTML = hoursHtml(Object.fromEntries([...CATS.map((c) => c.k), 'ot'].map((k) => [k, ''])), true);
// The big times and dates are text; the phone's own date and time picker sits invisibly on top.
function paintTiles() {
  document.querySelectorAll('.tile').forEach((t) => {
    const i = t.querySelector('input'), d = i.type === 'time' ? null : parseLocal(i.value);
    t.querySelector('b').textContent = i.type === 'time' ? i.value || '--:--' : d ? fmtT(d) : '--:--';
    if (t.querySelector('em')) t.querySelector('em').textContent = d ? fmtDay(d) : 'Pick a time';
  });
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('.tile'); if (t && matchMedia('(hover: hover)').matches) { try { t.querySelector('input').showPicker(); } catch (err) {} }
  const s = e.target.closest('[data-step]'); if (!s) return;
  const i = s.parentNode.querySelector('input'), by = +s.dataset.step, own = s.closest('[data-own]');
  let add = by;
  if (by > 0 && CATS.some((c) => c.k === i.dataset.f)) { // finish on the exact total, e.g. a last half hour
    const c = own ? personHours(own.dataset.own) : s.closest('#bHours') ? hoursOf(groupHours()) : check(), left = round2(c.d - c.sum);
    if (left > 0 && left < 1) add = left;
  }
  i.value = round2(Math.max(0, num(i.value) + add)) || ''; i.dispatchEvent(new Event('input', { bubbles: true }));
});
const paintSlider = (id) => { const s = $(id); s.style.setProperty('--p', (s.value - 0.5) / 15.5 * 100 + '%'); };
function renderLog() {
  $('lBy').textContent = 'Saved under ' + supLabel(me);
  renderEmp();
  const c = check();
  $('timeErr').classList.toggle('hide', c.d > 0);
  $('durLabel').textContent = c.d > 0 ? fmtH(c.d) : '–';
  showBreakdown($('split'), c); paintTiles(); paintSlider('slider');
  $('clash').innerHTML = c.clash ? esc(clashText(c.clash)) + '. Change the time, or correct that entry instead.' + (c.clash.by === me ? '<br><button type="button" class="link" data-see="' + esc(c.clash.id) + '">Open that entry</button>' : '') : '';
  $('clash').classList.toggle('hide', !c.clash);
  pickRows('project', prjName); pickRows('client', cliName);
  $('clientWrap').classList.toggle('hide', !$('project').value);
  $('t-log').textContent = editing ? 'Correct entry' : 'Log hours';
  $('cancelEdit').classList.toggle('hide', !editing); $('lSwitch').classList.toggle('hide', !!editing);
  $('submitLog').textContent = editing ? 'Save correction' : 'Submit hours';
  showWhen('start', 'end', 'logWhen'); showDraftNote('log');
  renderRecent();
  if (!editing && (sel || c.sum > 0 || $('remarks').value.trim())) saveDraft('log');
  $('submitLog').disabled = c.problems.length > 0;
  showNext('submitHint', c.problems, 'Ready. This will be saved under your name.');
}
$('split').onclick = (e) => { const b = e.target.closest('[data-fill]'); if (b) putRest($(b.dataset.fill), check()); };
const CHEV = '<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>';
// One entry: name, times and rope; a tap opens the rest. bar replaces the plain rope, for the day's clock.
function entryHtml(l, actions, bar, byDate) {
  const e = emp(l.empId) || { name: l.empId, level: '' }, s = new Date(l.start), en = new Date(l.end), tot = entryHours(l), id = esc(l.id);
  return '<details class="entry" data-entry="' + id + '"' + (opened === l.id ? ' open' : '') + '><summary><span class="line">' + (byDate ? '' : levelTag(e)) + '<span class="grow"><strong>' + (byDate ? fmtDay(s) : esc(e.name)) + '</strong><span class="meta">' + (bar || byDate ? '' : fmtDay(s) + ' ') + fmtT(s) + '–' + fmtT(en) + ' · ' + esc(l.project) + '</span></span><span class="h">' + fmtH(tot) + '</span>' + CHEV + '</span>' + (bar || ropeHtml(l, 'solo', 'width:' + Math.min(100, Math.max(8, tot / 12 * 100)) + '%')) + '</summary>' +
    '<div class="more"><div class="keys">' + (l.v === 2 ? keyHtml(l) : esc(breakdownText(l))) + '</div>' +
    '<span class="meta">' + esc(l.empId) + ' · ' + esc(both(l.project, prjName(l.project))) + ' · ' + esc(both(l.client, cliName(l.client))) + '</span>' + (l.remarks ? '<q>' + esc(l.remarks) + '</q>' : '') +
    '<span class="meta">Logged by ' + esc(SUP[l.by] ? supLabel(l.by) : l.by) + (l.sample ? ' · sample' : '') + (l.changed && !l.void ? '<br>Corrected ' + stamp(l.changed) : '') + (l.void ? '<br>Removed ' + stamp(l.void.at) + (l.void.why ? ': ' + esc(l.void.why) : '') : '') + '</span>' +
    (actions !== true ? '' : '<div class="acts">' + (l.void ? '<button type="button" class="btn ghost small" data-act="restore" data-id="' + id + '">Put back</button>' : '<button type="button" class="btn ghost small" data-act="edit" data-id="' + id + '" aria-label="Correct entry for ' + esc(e.name) + '">Correct</button><button type="button" class="btn ghost small danger" data-act="remove" data-id="' + id + '" aria-label="Remove entry for ' + esc(e.name) + '">Remove</button>') + '</div>') + '</div></details>';
}
// Remembers which entry is open, and keeps one open at a time.
document.addEventListener('toggle', (e) => {
  const d = e.target; if (!d.dataset || !d.dataset.entry) return;
  if (d.open) { opened = d.dataset.entry; document.querySelectorAll('.screen.on details.entry[open]').forEach((x) => { if (x !== d) x.open = false; }); } else if (opened === d.dataset.entry) opened = null;
}, true);
function seeEntry(id) {
  const l = myLogs().find((x) => x.id === id); if (!l) return;
  opened = id; month = monthOf(l.start); $('recSearch').value = ''; go('records');
  setTimeout(() => { const el = document.querySelector('#recList [data-entry="' + CSS.escape(id) + '"]'); if (el) el.scrollIntoView({ block: 'center' }); }, SK_MS + 30);
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-see]'); if (b) seeEntry(b.dataset.see); });
$('logForm').onsubmit = (e) => {
  e.preventDefault();
  const c = check();
  if (c.problems.length) { $('logErr').textContent = 'Please ' + listText(c.problems) + '.'; $('logErr').classList.remove('hide'); return; }
  const old = editing && allLogs().find((l) => l.id === editing && l.by === me);
  let entry = { v: 2, id: newId('L'), empId: sel, project: $('project').value, client: $('client').value, by: me, start: parseLocal($('start').value).toISOString(), end: parseLocal($('end').value).toISOString(), ...c.split, ot: c.ot, remarks: $('remarks').value.trim().slice(0, 500), at: new Date().toISOString() };
  if (old) entry = { ...entry, id: old.id, at: old.at, changed: entry.at, was: pastOf(old) };
  if (!save(K.logs, old ? allLogs().map((l) => l.id === old.id && l.by === me ? entry : l) : allLogs().concat(entry))) return;
  $('t-logok').textContent = old ? 'Entry corrected' : 'Hours logged';
  const e2 = emp(entry.empId), s = new Date(entry.start), en = new Date(entry.end);
  $('logOkWho').textContent = e2.name + ', ' + fmtH(c.sum); $('logOkRope').innerHTML = ropeHtml(entry);
  const rows = [['Time', fmtDay(s) + ' ' + fmtT(s) + ' to ' + (dayKey(s) === dayKey(en) ? '' : fmtDay(en) + ' ') + fmtT(en)], ['Work', breakdownText(entry)], ['Project', both(entry.project, prjName(entry.project))], ['Client', both(entry.client, cliName(entry.client))]];
  if (entry.remarks) rows.push(['Remarks', entry.remarks]);
  rows.push(['Logged by', supLabel(me)]);
  $('logOkList').innerHTML = rows.map(([k, v]) => '<div><span>' + esc(k) + '</span><span>' + esc(v) + '</span></div>').join('');
  showDayOf(entry); buzz(30);
  if (!old) clearDraft('log');
  resetLog(); if (old) restoreDraft('log');
  go('logok');
};

// After saving, the first screen opens on the day that was logged, when the week strip shows it.
function showDayOf(l) { const k = startDay(l), from = new Date(); from.setDate(from.getDate() - 6); day = k !== todayKey() && k >= dayKey(from) && k < todayKey() ? k : null; }

// ---------- correcting and removing entries ----------
const stamp = (iso) => { const d = new Date(iso); return fmtDay(d) + ' ' + fmtT(d); };
const pastOf = (l) => { const { was, ...before } = l; return [...(was || []), before].slice(-20); };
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
  if (b.dataset.act === 'remove') { askRemove(id); return; }
  if (b.dataset.act === 'void') {
    const why = $('why').value.trim(); $('sheet').close();
    if (!changeLog(id, (l) => ({ ...l, changed: now, void: { at: now, why }, was: pastOf(l) }))) return;
    toast('Entry removed.', { label: 'Undo', run: () => putBack(id) });
  }
  if (b.dataset.act === 'restore') { putBack(id); return; }
  RENDER[screen]();
});
function putBack(id) {
  const l = allLogs().find((x) => x.id === id && x.by === me), clash = l && clashOf(l.empId, { a: new Date(l.start), b: new Date(l.end), d: entryHours(l) }, liveLogs());
  if (clash) { toast('Not put back. ' + clashText(clash) + '.'); return; }
  changeLog(id, (x) => { const { void: gone, ...rest } = x; return { ...rest, changed: new Date().toISOString(), was: pastOf(x) }; });
  if (RENDER[screen]) RENDER[screen]();
}

// ---------- the panel that slides up from the bottom ----------
function askRemove(id) {
  const l = allLogs().find((x) => x.id === id), e = emp(l.empId) || { name: l.empId }, s = new Date(l.start);
  $('sheetBody').innerHTML = '<h2 id="sheetTitle">Remove this entry?</h2><p>' + esc(e.name) + ', ' + fmtDay(s) + ' ' + fmtT(s) + '–' + fmtT(new Date(l.end)) + ', ' + fmtH(entryHours(l)) + '. You can put it back later.</p>' +
    '<label for="why">Why? The office will see this.</label><div class="chips">' + ['Logged by mistake', 'Wrong person', 'Logged twice'].map((t) => '<button type="button" class="chip" data-why="' + t + '">' + t + '</button>').join('') + '</div><input type="text" id="why" maxlength="200" placeholder="Or type a reason" autocomplete="off">' +
    '<div class="two"><button type="button" class="btn ghost" data-close>Keep</button><button type="button" class="btn danger" data-act="void" data-id="' + esc(id) + '">Remove</button></div>';
  $('sheet').showModal();
}
$('sheet').addEventListener('click', (e) => {
  if (e.target === $('sheet') || e.target.closest('[data-close]')) $('sheet').close(); // outside the panel, or Keep
  const w = e.target.closest('[data-why]'); if (w) $('why').value = w.dataset.why;
  $('sheet').querySelectorAll('[data-why]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.why === $('why').value));
});

// ---------- shift shortcuts ----------
// Chips above the start and end boxes. The dates move together, so a night shift still ends the next day.
const WHEN = [[['today', 'Today'], ['yest', 'Yesterday']], [['day', 'Day<small>07:00–17:00</small>'], ['night', 'Night<small>19:00–05:00</small>']]];
const clockOf = (l) => fmtT(new Date(l.start)) + '–' + fmtT(new Date(l.end));
function lastShift() { return myLogs().sort((a, b) => b.at.localeCompare(a.at))[0]; }
function showWhen(sId, eId, boxId) {
  const a = parseLocal($(sId).value), b = parseLocal($(eId).value), last = lastShift(), y = new Date(); y.setDate(y.getDate() - 1);
  const now = a && b ? fmtT(a) + '–' + fmtT(b) : '';
  const on = { today: a && dayKey(a) === todayKey(), yest: a && dayKey(a) === dayKey(y), day: now === '07:00–17:00', night: now === '19:00–05:00', last: last && now === clockOf(last) };
  const shifts = [...WHEN[1]]; if (last && !['07:00–17:00', '19:00–05:00'].includes(clockOf(last))) shifts.push(['last', 'Last used<small>' + clockOf(last) + '</small>']);
  $(boxId).innerHTML = [['Day', WHEN[0]], ['Shift', shifts]].map(([name, list]) => '<div class="seg" role="group" aria-label="' + name + '">' + list.map(([k, t]) => '<button type="button" data-when="' + k + '" aria-pressed="' + !!on[k] + '">' + t + '</button>').join('') + '</div>').join('');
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
  const crews = shownDay() === todayKey() ? lastCrews() : []; $('repeat').classList.toggle('hide', !crews.length);
  if (!crews.length) return;
  $('repeat').innerHTML = '<h2>Same crew as ' + fmtDay(new Date(crews[0].logs[0].start)) + '?</h2><p class="hint">Fills in Bulk log with the same people and times. Check it before you submit.</p><div class="stack">' +
    crews.map((c) => '<button type="button" class="goto" data-repeat="' + esc(c.project) + '"><span><strong style="font-weight:600">' + esc(c.project) + ' · ' + plural(c.logs.length, 'person', 'people') + '</strong><span class="meta">' + c.logs.map((l) => esc(emp(l.empId).name)).join(', ') + '</span></span>' + ARROW + '</button>').join('') + '</div>';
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
  return { a, b, d, split, ot, sum, problem, badTime: d <= 0 || d > 24 || startsLate(a) };
}
const personHours = (id) => hoursOf(bulk.own[id] || groupHours());
// An entry already on this phone that covers part of the same time, so nobody is logged twice.
function clashOf(id, h, logs, except) {
  return h.d > 0 ? logs.find((l) => l.empId === id && l.id !== except && new Date(l.start) < h.b && new Date(l.end) > h.a) : undefined;
}
const clashText = (l) => { const s = new Date(l.start); return 'Already logged ' + fmtDay(s) + ' ' + fmtT(s) + '–' + fmtT(new Date(l.end)) + ' on ' + l.project; };
const tileHtml = (v, k, label) => '<label class="tile"><small>' + label + '</small><b></b><em></em><input data-f="' + k + '" value="' + esc(v[k]) + '" type="datetime-local" step="300"></label>';
function ownHtml(id) {
  const v = bulk.own[id];
  return '<div class="own" data-own="' + esc(id) + '"><div class="span">' + tileHtml(v, 'start', 'Start') + tileHtml(v, 'end', 'End') + '</div><div>' + hoursHtml(v) + '</div>' +
    '<label>Remark for this person <span class="hint">Optional</span><textarea data-f="remarks" maxlength="500" style="min-height:64px;margin-top:6px" placeholder="Leave empty to use the group remark">' + esc(v.remarks) + '</textarea></label></div>';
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
  $('bList').innerHTML = !p ? '<p class="hint">Pick a project first and its crew shows up here.</p>' : visibleCrew().map((e) => {
    const on = bulk.picked.has(e.id), own = !!bulk.own[e.id];
    return '<div class="pick" data-row="' + esc(e.id) + '"><div class="pickrow"><label><input type="checkbox" data-pick="' + esc(e.id) + '"' + (on ? ' checked' : '') + '><span class="grow"><strong>' + esc(e.name) + '</strong><small>' + [e.id, e.level, e.role].filter(Boolean).map(esc).join(' · ') + '</small><small data-status></small></span></label>' +
      (on ? '<button type="button" class="link" data-adjust="' + esc(e.id) + '" aria-label="' + (own ? 'Use group hours for ' : 'Adjust hours for ') + esc(e.name) + '">' + (own ? 'Use group' : 'Adjust') + '</button>' : '') + '</div>' + (on && own ? ownHtml(e.id) : '') + '</div>';
  }).join('');
}
function bulkProblems(logs) {
  const p = [], need = (at, t) => p.push({ at, t }), ids = [...bulk.picked], row = (id) => '#bList [data-row="' + id + '"]';
  if (!$('bProject').value) need('#gProject', 'pick a project');
  else if (!$('bClient').value) need('#gProject', 'pick a client');
  if (!ids.length) need('#gCrew', 'tick at least one employee');
  const g = hoursOf(groupHours());
  if (g.problem && (!ids.length || ids.some((id) => !bulk.own[id]))) need(g.badTime ? '#gTime' : '#gSplit', g.problem);
  ids.forEach((id) => {
    const h = personHours(id);
    if (bulk.own[id] && h.problem) need(row(id), h.problem + ' for ' + emp(id).name);
    else if (clashOf(id, h, logs)) need(row(id), 'untick ' + emp(id).name + ' or change their time (already logged)');
  });
  return p;
}
function renderBulk() {
  $('bBy').textContent = 'Saved under ' + supLabel(me);
  const logs = liveLogs(), g = hoursOf(groupHours()), n = bulk.picked.size;
  $('bTimeErr').classList.toggle('hide', g.d > 0);
  $('bDur').textContent = g.d > 0 ? fmtH(g.d) : '–';
  showBreakdown($('bHours'), g); paintSlider('bSlider');
  pickRows('bProject', prjName); pickRows('bClient', cliName); $('bClientWrap').classList.toggle('hide', !$('bProject').value);
  showWhen('bStart', 'bEnd', 'bulkWhen'); showDraftNote('bulk');
  if ($('bProject').value) saveDraft('bulk'); else clearDraft('bulk');
  $('bCount').textContent = $('bProject').value ? n + ' of ' + crewOf($('bProject').value).length + ' selected' : '';
  $('bNone').disabled = !n;
  document.querySelectorAll('#bList [data-row]').forEach((row) => {
    const id = row.dataset.row, h = personHours(id), clash = clashOf(id, h, logs), st = row.querySelector('[data-status]'), box = row.querySelector('[data-own]');
    st.className = clash ? 'warn' : 'by';
    st.textContent = clash ? clashText(clash) : bulk.picked.has(id) && h.d > 0 ? (bulk.own[id] ? 'Own hours, ' : '') + fmtT(h.a) + '–' + fmtT(h.b) + ', ' + fmtH(h.d) : '';
    if (box) showBreakdown(box, h);
  });
  paintTiles();
  const p = bulkProblems(logs);
  $('submitBulk').disabled = p.length > 0;
  $('submitBulk').textContent = n ? 'Submit hours for ' + n + (n === 1 ? ' employee' : ' employees') : 'Submit hours';
  showNext('bulkHint', p, 'Ready. This will be saved under your name.');
}
$('bProject').onchange = () => { bulk = { picked: new Set(), own: {} }; openPick.bClient = false; fillBulkClients(); renderBulkList(); renderBulk(); };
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
  if (p.length) { $('bulkErr').textContent = 'Please ' + listText(p) + '.'; $('bulkErr').classList.remove('hide'); return; }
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
  showDayOf(added[0]); buzz(30);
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
function chipsHtml(key, opts) { return opts.map((o) => '<button type="button" data-k="' + key + '" data-v="' + esc(o) + '" aria-pressed="' + (upd[key] === o) + '">' + esc(o) + ' shift</button>').join(''); }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; upd[b.dataset.k] = b.dataset.v; updTouched = true; renderUpd(); });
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
  const p = [], need = (at, t) => p.push({ at, t });
  if (!$('uDate').value) need('#uDate', 'pick the date');
  if (!upd.shift) need('#shift', 'pick day or night shift');
  if (!$('uSite').value.trim()) need('#uSite', 'enter the site');
  if (!$('uJob').value.trim()) need('#uJob', 'enter the job no');
  if (!crew()) need('#uCrewSec', 'enter the crew (L3, L2, L1)');
  if (!$('uProgress').value.trim()) need('#uProgress', 'write today\'s progress');
  if ($('uDate').value > todayKey()) need('#uDate', 'choose a date that is not after today');
  if (sameReport()) need('#uDate', 'correct the report you already saved for this job, date and shift');
  return p;
}
function renderUpd() {
  paintTiles();
  $('uBy').textContent = 'Saved under ' + supLabel(me);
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
  showNext('updHint', p, 'Ready. This will be saved under your name.');
  const ups = load(K.upd, []).filter((u) => u.v === 2 && u.by === me).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)).slice(0, allReports ? undefined : 5);
  $('moreUpd').classList.toggle('hide', allReports || load(K.upd, []).filter((u) => u.v === 2 && u.by === me).length <= 5);
  $('recentUpd').innerHTML = ups.length ? ups.map((u) => '<div class="entry" style="padding:14px 0"><div class="line"><span class="grow"><strong>' + esc(u.site) + '</strong><span class="meta">' + esc(dmy(u.date)) + ', ' + esc(u.shift) + ' · Job ' + esc(u.job) + ' · Crew ' + u.crew + (u.sample ? ' · sample' : '') + '</span></span></div><p style="margin-top:6px">' + esc(u.progress) + '</p><div class="acts"><button type="button" class="btn ghost small" data-rep="open" data-id="' + esc(u.id) + '">Open message</button><button type="button" class="btn ghost small" data-rep="edit" data-id="' + esc(u.id) + '">Correct</button></div></div>').join('') : emptyHtml('No site updates yet', 'The ones you save show up here.');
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
  if (p.length) { $('updErr').textContent = 'Please ' + listText(p) + '.'; $('updErr').classList.remove('hide'); return; }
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
  $('irataRows').innerHTML = ropeHtml({ v: 2, ...t }, 'quarter') + rows.map(([k, h], i) => '<div><span><i class="sw k-' + (CATS[i] ? CATS[i].k : 'old') + '"></i>' + esc(k) + '</span><span>' + fmtH(h) + ' <small class="hint">' + pct(h) + '</small></span></div>').join('') +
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
  if (!mine.length) { $('recList').innerHTML = emptyHtml('No hours logged yet', 'Entries you submit show up here, ready to check and send.'); $('removed').classList.add('hide'); return; }
  const q = $('recSearch').value.trim().toLowerCase();
  const hit = (l) => monthOf(l.start) === month && (!q || [l.empId, emp(l.empId) && emp(l.empId).name, l.project, prjName(l.project), l.client, l.remarks].some((x) => String(x || '').toLowerCase().includes(q)));
  const g = GROUPS[groupBy], groups = groupRows(live.filter(hit), g.key); if (g.newestFirst) groups.reverse();
  $('recList').innerHTML = groups.map(([k, rows]) => '<section class="group"><h3>' + esc(g.title(k)) + '</h3><p class="hint">' + plural(rows.length, 'entry', 'entries') + ' · ' + fmtH(categoryTotals(rows).total) + '<br>' + esc(totalsText(rows)) + '</p>' + rows.map((l) => entryHtml(l, true, '', groupBy === 'emp')).join('') + '</section>').join('') || (q ? emptyHtml('Nothing matches "' + esc(q) + '"', 'Only ' + periodLabel(month) + ' is searched. Try another month, or a shorter word.') : emptyHtml('Nothing in ' + periodLabel(month), 'Entries for this month were removed.'));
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
  $('setupBack').classList.toggle('hide', !!me); $('setupHead').classList.toggle('formhead', !me);
  if (me) { $('sWho').textContent = SUP[me].name; $('sSub').textContent = me + ' · ' + SUP[me].site; }
  $('listNow').textContent = (own ? 'Your lists, loaded ' + stamp(own.at) + ': ' : 'Sample lists: ') + plural(EMP.length, 'employee') + ', ' + plural(Object.keys(PRJ).length, 'project') + ', ' + plural(Object.keys(SUP).length, 'supervisor') + '.';
  $('dropLists').classList.toggle('hide', !own || !me);
  $('pwCodeRow').classList.toggle('hide', !authOn());
  $('authNow').textContent = authOn() ? 'On. You need 6 numbers from the app to sign in and to change your password.' : 'Off. Turn it on to also need 6 numbers from an app when you sign in or change your password.';
  $('authOpen').textContent = authOn() ? 'Turn off' : 'Turn on';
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
  if (st.until > Date.now()) throw new Error(lockText(st.until - Date.now()));
  if (!rec || !(await matches(me, pw, rec))) { recordFail(me); throw new Error('Your current password is wrong.'); }
  clearFails(me);
}
// code is what confirmCode returned, or null when the authenticator is off. The key is locked with the password,
// so it is locked again with the new one. The backup number works once: using it turns the authenticator off.
async function changePassword(pw, code) {
  const old = load(K.auth, {})[me], next = code && !code.backup ? { ...(await Authenticator.seal(code.keys, pw)), last: old.last } : null, rec = await newRecord(pw);
  if (code && !saveAuth(me, next)) return false;
  if (save(K.pw, { ...load(K.pw, {}), [me]: rec })) return true;
  if (code) saveAuth(me, old);
  return false;
}
$('pwForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    if ($('newPw').value.length < 10) throw new Error('The new password must be at least 10 characters.');
    if ($('newPw').value !== $('newPw2').value) throw new Error('The two new passwords do not match.');
    await confirmPw($('oldPw').value);
    const code = authOn() ? await confirmCode(me, $('oldPw').value, $('pwCode').value) : null;
    if (!await changePassword($('newPw').value, code)) return;
    ['oldPw', 'newPw', 'newPw2', 'pwCode'].forEach((k) => { $(k).value = ''; });
    renderSetup();
    setupMsg('Password changed.' + (code && code.backup ? ' ' + BACKUP_USED : ''), true);
  } catch (err) { setupMsg(err.message); }
};
// ---------- authenticator app ----------
// Asked for at every sign-in and password change. Johann chose the supervisor's own phone for the authenticator app,
// so whoever holds that phone unlocked may be able to read the code too, unless the app has its own lock.
// This is a check made by this phone. Someone who can edit the browser's storage can still get round it;
// only the office server can close that gap.
const authOn = (id = me) => !!load(K.auth, {})[id];
function saveAuth(id, rec) { const all = load(K.auth, {}); if (rec) all[id] = rec; else delete all[id]; return save(K.auth, all); }
const BACKUP_USED = 'Your backup number is used up and the authenticator is off. Turn it on again in Settings.';
// Checks the 6 numbers, or the 10-digit backup number. pw must already be confirmed, because it unlocks the key.
// Wrong codes are counted apart from wrong passwords, so typing the right password does not reset them.
async function confirmCode(id, pw, typed) {
  const code = typed.replace(/\D/g, ''), who = id + ' code', st = throttleOf(who), rec = load(K.auth, {})[id];
  if (st.until > Date.now()) throw new Error(lockText(st.until - Date.now()));
  if (code.length !== Authenticator.DIGITS && code.length !== Authenticator.BACKUP_DIGITS) throw new Error('Type all 6 numbers from your authenticator app.');
  const keys = await Authenticator.open(rec, pw), backup = code === keys.backup;
  const step = backup ? 0 : await Authenticator.check(keys.secret, code, rec.last);
  if (!backup && !step) { recordFail(who); throw new Error('Those numbers are wrong or too old. Type the ones showing now. If it keeps failing, check that your phone shows the right time.'); }
  clearFails(who);
  if (step) saveAuth(id, { ...rec, last: step });
  return { keys, backup };
}
const AUTH_STEPS = {
  password: { title: 'Type your password', html: () => '<div class="field"><label for="auPw">Your password</label><input type="password" id="auPw" autocomplete="current-password"></div>', button: 'Next' },
  scan: { title: 'Add AnchorLog to your authenticator app', html: () => '<p>You need Google Authenticator or Microsoft Authenticator on this phone. Copy this key.</p><span class="digits key">' + au.keys.secret.replace(/(.{4})(?=.)/g, '$1 ') + '</span><button type="button" class="btn ghost" id="auCopy">Copy the key</button><p class="gap">Open the authenticator app, tap +, choose to type a key, and paste it. Name it AnchorLog.</p><p class="gap"><a class="link" href="' + esc(Authenticator.link(au.keys.secret, me)) + '">Or let this phone open the app</a></p><details><summary class="link">Use a different phone</summary><p>Scan this picture with the authenticator app on that phone.</p><div class="qr">' + Authenticator.qrSvg(Authenticator.link(au.keys.secret, me)) + '</div></details>', button: 'I added it' },
  code: { title: 'Type the 6 numbers', html: () => '<p style="margin:0 0 14px">Your authenticator app shows 6 numbers for AnchorLog. They change every 30 seconds.</p><div class="field"><label for="auCode">6 numbers</label><input type="text" class="code" id="auCode" inputmode="numeric" autocomplete="off" maxlength="12"></div>' + (authOn() ? '<p class="hint">Authenticator app gone? Type the 10-digit backup number instead.</p>' : ''), button: 'Next' },
  backup: { title: 'Write this number down', html: () => '<p>Write it on paper and keep it safe, not on this phone. It works once, if you lose the authenticator app. Without it you could be locked out.</p><div class="digits">' + au.keys.backup.replace(/^(.{5})/, '$1 ') + '</div>', button: 'I wrote it down' },
  on: { title: 'The authenticator is on', html: () => '<p>You now need 6 numbers from the app to sign in and to change your password.</p>', button: 'Done' },
  off: { title: 'The authenticator is off', html: () => '<p>You now need only your password.</p>', button: 'Done' }
};
function startAuth() { au = { flow: authOn() ? ['password', 'code', 'off'] : ['password', 'scan', 'code', 'backup', 'on'], at: 0 }; drawAuth(); }
function drawAuth() {
  const name = au.flow[au.at], s = AUTH_STEPS[name], last = au.at === au.flow.length - 1;
  $('authForm').innerHTML = (last ? '' : '<p class="hint">Step ' + (au.at + 1) + ' of ' + (au.flow.length - 1) + '</p>') + '<h2 id="auTitle" tabindex="-1">' + s.title + '</h2><div id="auMsg"></div>' + s.html() + '<button class="btn gap" type="submit">' + s.button + '</button>';
  window.scrollTo(0, 0); ($('auPw') || $('auCode') || $('auTitle')).focus();
}
$('authForm').onclick = async (e) => {
  if (e.target.id !== 'auCopy') return;
  try { await navigator.clipboard.writeText(au.keys.secret); toast('Key copied.'); } catch (err) { toast('Could not copy. Press and hold the key instead.'); }
};
$('authForm').onsubmit = async (e) => {
  e.preventDefault();
  const mine = au, name = au.flow[au.at], btn = $('authForm').querySelector('[type=submit]');
  if (btn.disabled) return;
  btn.disabled = true;
  try {
    if (name === 'password') { const pw = $('auPw').value; await confirmPw(pw); mine.pw = pw; if (!authOn()) mine.keys = Authenticator.newKeys(); }
    if (name === 'code' && authOn()) { await confirmCode(me, mine.pw, $('auCode').value); if (!saveAuth(me, null)) return; }
    else if (name === 'code') {
      mine.last = await Authenticator.check(mine.keys.secret, $('auCode').value.replace(/\D/g, ''));
      if (!mine.last) throw new Error('Those numbers are wrong or too old. Type the ones showing now. If it keeps failing, check that your phone shows the right time.');
    }
    // Turned on only now, so nobody is left without the backup number.
    if (name === 'backup' && !saveAuth(me, { ...(await Authenticator.seal(mine.keys, mine.pw)), last: mine.last })) return;
    if (au !== mine) return; // left the screen meanwhile
    if (mine.at === mine.flow.length - 1) { go('setup'); return; }
    mine.at++; drawAuth();
  } catch (err) { if (au === mine) { $('auMsg').innerHTML = '<div class="err shake" role="alert">' + esc(err.message || 'That did not work. Please try again.') + '</div>'; buzz(40); } }
  finally { btn.disabled = false; }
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
