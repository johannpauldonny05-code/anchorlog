{
// The lists in use: the made-up ones in sample.js, or the company lists loaded on this phone (see "company lists").
let SUP, EMP, PRJ, CLI;

// ---------- storage ----------
const K = { pw: 'al.passwords', logs: 'al.logs', upd: 'al.updates', sess: 'al.session', lists: 'al.lists', drafts: 'al.drafts', sent: 'al.sent', throttle: 'al.throttle', tip: 'al.tip', look: 'al.look', auth: 'al.authenticator', asks: 'al.requests' };
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
// Losing an entry gets the full error screen. Losing a draft only gets a message, because it is saved on every key press.
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { if (k === K.logs || k === K.upd) showFault('storage'); else toast('Could not save on this phone. Its storage is full or blocked.'); return false; } };

function useLists() { const l = load(K.lists, null) || DEMO; SUP = l.sup; EMP = l.emp; PRJ = l.prj; CLI = l.cli; }
useLists();
// Removed entries stay in storage, marked void, so the office can see what was taken out and why.
const allLogs = () => load(K.logs, []);
const liveLogs = () => allLogs().filter((l) => !l.void);
const myLogs = () => liveLogs().filter((l) => l.by === me);
// Admins are in the same list as supervisors, marked admin. They answer requests and log no hours.
const isAdmin = (id = me) => !!(id && SUP[id] && SUP[id].admin);
const anyAdmin = () => Object.values(SUP).some((x) => x.admin);

// ---------- helpers ----------
const $ = (id) => document.getElementById(id);
const localInput = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
const parseLocal = (s) => { if (!s) return null; const d = new Date(s); return isNaN(d) ? null : d; };
const todayKey = () => dayKey(new Date());
const fmtDay = (d) => dayKey(d) === todayKey() ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
// The date itself, never "Today", for the questions and answers about when somebody worked.
const fmtDate = (d) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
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
  $('faultBackup').classList.toggle('hide', !me || isAdmin());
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

// The two test logins have a public password, and only while the made-up lists are in use.
const testLogin = (id) => !load(K.lists, null) && Object.hasOwn(TEST_LOGINS, id) ? { test: TEST_LOGINS[id] } : null;
const recordOf = (id) => load(K.pw, {})[id] || testLogin(id);
const matches = async (id, pw, rec) => rec.test ? pw === rec.test : typeof rec === 'string' ? (await legacyHash(pw, id)) === rec : (await pbkdf2(pw, rec.salt, rec.iter)) === rec.hash;

// ---------- hour entries: text and rules ----------
function breakdownText(l) {
  if (l.v !== 2) return 'Rope ' + fmtH(l.rope) + ' · Non-rope ' + fmtH(l.nonrope) + ' · OT ' + fmtH(l.ot);
  return CATS.filter((c) => l[c.k] > 0).map((c) => c.label + ' ' + fmtH(l[c.k])).join(' · ') + (l.ot > 0 ? ' · includes OT ' + otText(l) : '');
}
// "3 h (2 h normal, 1 h night)", or "3 h normal" when it is all of one kind.
const otText = (l) => { const n = nightOt(l), d = normalOt(l); return n && d ? fmtH(l.ot) + ' (' + fmtH(d) + ' normal, ' + fmtH(n) + ' night)' : fmtH(l.ot) + (n ? ' night' : ' normal'); };
// A shift drawn as a length of rope, one stretch per category. The line under its end is the overtime.
const partsOf = (l) => l.v === 2 ? CATS.map((c) => [c.k, l[c.k] || 0, c.label]) : [['old', entryHours(l), 'Not categorised']];
function ropeHtml(l, cls = '', style = '') {
  const tot = l.total || entryHours(l);
  return '<span class="ropewrap ' + cls + '" style="' + style + '" aria-hidden="true"><span class="rope">' + partsOf(l).filter(([, h]) => h > 0).map(([k, h]) => '<i class="k-' + k + '" style="--h:' + h + '"></i>').join('') + '</span>' + (l.ot > 0 && tot ? '<u style="width:' + Math.min(100, l.ot / tot * 100) + '%"></u>' : '') + '</span>';
}
const keyHtml = (l) => partsOf(l).filter(([, h]) => h > 0).map(([k, h, t]) => '<span class="key"><i class="sw k-' + k + '"></i>' + t + ' ' + fmtH(h) + '</span>').join('') + (l.ot > 0 ? '<span class="key"><i class="otk"></i>Overtime ' + otText(l) + '</span>' : '');
const COIL = '<svg class="coil" viewBox="0 0 120 84" fill="none" stroke="currentColor" stroke-width="5" aria-hidden="true"><ellipse cx="56" cy="46" rx="42" ry="28"/><ellipse cx="56" cy="46" rx="31" ry="19"/><ellipse cx="56" cy="46" rx="20" ry="10"/><path d="M50 14c-5 20-5 44 0 64M61 14c5 20 5 44 0 64M96 56c6 10 12 14 20 14"/></svg>';
const emptyHtml = (title, text) => '<div class="empty">' + COIL + '<strong>' + title + '</strong><p>' + text + '</p></div>';
// What still needs fixing before a split can be submitted; empty when it is valid.
function splitProblems(total, split, ot) {
  const p = [];
  if (Math.abs(sumCats(split) - total) > 0.001) p.push({ at: 'work', t: Math.abs(sumCats(split)) < 0.001 ? 'Choose the kind of work' : 'The hours must add up to ' + fmtH(total) });
  if (ot > mostOt(total) + 0.001) p.push({ at: 'ot', t: mostOt(total) ? 'Overtime can\'t be more than ' + fmtH(mostOt(total)) : 'No overtime: this shift is not over ' + NORMAL_HOURS + ' hours' });
  return p;
}
// ---------- state ----------
let me = null; // supervisor id
let mode = 'signin';
let waiting = null; // { id, pw } between the password and the authenticator code at sign-in
let sel = null; // selected employee id
let upd = { shift: '' };
let groupBy = 'day';
let quarter = ''; // quarter shown in Records, e.g. '2026-Q3'
let month = ''; // month shown in Records, e.g. '2026-08'
let editing = null; // id of the hour entry being corrected
let updEditing = null; // id of the site report being corrected
let opened = null; // id of the entry shown in full
let au = null; // authenticator setup: { flow, at, pw, keys, last }
let passCode = null; // the authenticator code accepted while changing the password: { pw, typed, code }

// ---------- sample records ----------
// Put in on the first run, so the screens aren't empty. Phones that still show the first, much smaller samples
// (s1, s2 and u1) get the new ones in their place. Whatever the person saved, corrected or removed is kept.
function addSamples() {
  const fresh = !load(K.logs, null), old = (x) => x.sample && !x.changed && ['s1', 's2', 'u1'].includes(x.id);
  if (load(K.lists, null)) return;
  // Phones that got their samples before the test supervisor existed receive only that supervisor's.
  const few = !fresh && !allLogs().some(old), mine = (x) => !few || x.by === 'SUP-01';
  if (few && !(allLogs().some((l) => l.sample) && !allLogs().some((l) => l.by === 'SUP-01'))) return;
  const s = sampleRecords(new Date()), logs = allLogs().filter((l) => !old(l)), ups = load(K.upd, []).filter((u) => !old(u));
  const free = (l) => !logs.some((x) => !x.void && x.empId === l.empId && x.start < l.end && x.end > l.start);
  // A full phone goes on without samples; nothing the person entered is touched.
  try { localStorage.setItem(K.logs, JSON.stringify(s.logs.filter(mine).filter(free).concat(logs))); localStorage.setItem(K.upd, JSON.stringify(s.updates.filter(mine).concat(ups))); } catch (e) {}
}
addSamples();

// ---------- navigation ----------
// Ghost loaders: placeholder shapes shown briefly while a screen's content loads.
const SK_MS = 300;
const skRow = () => '<div class="entry" aria-hidden="true" style="padding:12px 0"><span class="sk" style="width:55%;height:18px"></span><span class="sk" style="width:75%"></span><span class="sk"></span></div>';
const skRows = (n) => Array.from({ length: n }, skRow).join('');
const SKELETONS = { home: { crew: () => skRows(2) }, records: { recList: () => skRows(4) } };
const RENDER = { home: () => renderHome(), log: () => renderLog(), bulk: () => renderBulk(), update: () => renderUpd(), records: () => renderRecords(), setup: () => renderSetup(), pass: () => renderPass(), auth: () => startAuth(), approve: () => renderApprove(), asks: () => renderAsks(), ask: () => renderAsk() };
const TABS = ['home', 'records', 'approve', 'asks', 'setup'], ORDER = ['login', 'home', 'approve', 'records', 'asks', 'setup'];
const ADMIN_SCREENS = ['login', 'approve', 'asks', 'ask', 'setup', 'pass', 'passok', 'auth'];
let loadToken = 0, screen = '';
function go(name) {
  if (isAdmin() ? !ADMIN_SCREENS.includes(name) : name === 'approve') name = rootScreen(); // each role has its own first screen
  if (editing && name !== 'log') { resetLog(); restoreDraft('log'); } // leaving a correction drops it
  if (updEditing && name !== 'update') { resetUpd(); restoreDraft('upd'); }
  if (name !== 'auth') { au = null; $('authForm').innerHTML = ''; } // forget a half-finished authenticator setup, and the password typed for it
  if (name !== 'pass') clearPass();
  $('toast').classList.add('hide');
  const token = ++loadToken, from = screen, sk = SKELETONS[name] || {}, scr = $('s-' + name);
  screen = name;
  document.querySelectorAll('.screen').forEach((s) => { s.classList.toggle('on', s === scr); s.classList.remove('loading', 'from-left'); s.removeAttribute('aria-busy'); });
  // Forward slides in from the right, back from the left.
  if (ORDER.includes(name) && (!ORDER.includes(from) || ORDER.indexOf(name) < ORDER.indexOf(from))) scr.classList.add('from-left');
  document.body.dataset.screen = name;
  $('tabbar').classList.toggle('hide', !me || !TABS.includes(name));
  const tab = name === 'asks' && !isAdmin() ? 'records' : name;
  $('tabbar').querySelectorAll('[data-go]').forEach((b) => { b.classList.toggle('hide', !!b.dataset.role && (b.dataset.role === 'admin') !== isAdmin()); if (b.dataset.go === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  trackBack(name);
  window.scrollTo(0, 0);
  if (!RENDER[name]) return;
  if (name === 'update' && !updTouched) prefillUpd();
  if (name === 'bulk' && !$('bProject').value) resetBulk(); // untouched form: start again from today's date
  if (KIND[name]) wizOpen(KIND[name]);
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
// The phone's own back button or swipe goes back one question, then to the first screen, instead of closing the app.
// history.state.deep counts how many steps away from the first screen we are.
let skipPop = false;
const rootScreen = () => !me ? 'login' : isAdmin() ? 'approve' : 'home';
const depth = () => (history.state && history.state.deep) || 0;
const deeper = () => history.pushState({ deep: depth() + 1 }, '');
function trackBack(name) {
  if (name !== rootScreen()) { if (!depth()) deeper(); } else if (depth()) { skipPop = true; history.go(-depth()); }
}
addEventListener('popstate', () => {
  if (skipPop) { skipPop = false; return; }
  if ($('sheet').open) { $('sheet').close(); deeper(); return; } // back only closes the panel
  const k = KIND[screen];
  if (k && depth() && (WIZ[k].at > 0 || WIZ[k].ret)) wizBack(k); else if (screen === 'pass') go('setup'); else if (screen === 'auth') authBack(); else if (screen === 'ask') askBack(); else if (screen !== rootScreen()) go(rootScreen());
});

// ---------- one question at a time ----------
// Each form is a list of steps. A section shows on the steps named in its data-in. tap: choosing an answer moves on by itself.
// Problems carry the step they belong to, so Next waits for that step only and Submit waits for all of them.
const KIND = { log: 'log', bulk: 'bulk', update: 'upd', pass: 'pass' };
const WIZ = {
  log: { form: 'logForm', screen: 'log', q: 'lQ', hint: 'submitHint', at: 0, problems: () => check().problems, resume: () => !!sel, steps: [
    { id: 'who', q: 'Who worked?', tap: true }, { id: 'project', q: 'Which project?', tap: true, skip: () => !!sel && projectsOf(emp(sel)).length === 1 && !!$('client').value },
    { id: 'when', q: 'When did they work?' }, { id: 'work', q: 'Share the hours' }, { id: 'ot', q: 'Any overtime?', skip: () => { const c = check(); return !c.ot && !mostOt(c.d); } }, { id: 'check', q: 'Is this right?' }] },
  bulk: { form: 'bulkForm', screen: 'bulk', q: 'bQ', hint: 'bulkHint', at: 0, problems: () => bulkProblems(liveLogs()), resume: () => !!$('bProject').value, steps: [
    { id: 'project', q: 'Which project?', tap: true }, { id: 'who', q: 'Who worked?' }, { id: 'when', q: 'When did they work?' }, { id: 'work', q: 'Share the hours' }, { id: 'ot', q: 'Any overtime?', skip: () => { const g = hoursOf(groupHours()); return !g.ot && !mostOt(g.d); } }, { id: 'check', q: 'Is this right?' }] },
  upd: { form: 'updForm', screen: 'update', q: 'uQ', hint: 'updHint', at: 0, problems: () => updProblems(), resume: () => !!draftNote.upd, steps: [
    { id: 'day', q: 'Which shift?' }, { id: 'site', q: 'Which site?' }, { id: 'times', q: 'What times?' }, { id: 'crew', q: 'How many people?' }, { id: 'done', q: 'What was done today?' }] },
  // check: runs before Next leaves the step, and stops there if it throws. To ask for more proof, add a step to this list.
  pass: { form: 'passForm', screen: 'pass', q: 'pQ', hint: 'passHint', at: 0, exit: 'setup', problems: () => passProblems(), resume: () => false, steps: [
    { id: 'old', q: 'What is your password now?', by: 'This keeps other people out.', check: () => confirmPw($('oldPw').value) }, { id: 'code', q: 'Type the 6 numbers', by: 'Open your authenticator app and find AnchorLog.', skip: () => !authOn(), check: () => checkPassCode() }, { id: 'new', q: 'Choose a new password', by: 'At least 10 letters or numbers.' }, { id: 'again', q: 'Type the new password again' }] }
};
const lastStep = (w) => w.steps.length - 1;
// Where to carry on: the first step with something missing, or the last step.
const firstOpen = (w) => { const p = w.problems(), i = w.steps.findIndex((x) => p.some((y) => y.at === x.id)); return i < 0 ? lastStep(w) : i; };
function wizOpen(kind) { const w = WIZ[kind]; w.ret = false; w.skipped = new Set(); w.at = editing && kind === 'log' ? lastStep(w) : w.resume() ? firstOpen(w) : 0; w.from = w.seen = w.at; openNote(w); }
function openNote(w) { const n = $(w.form).querySelector('[data-in=check] .note'); if (n) n.open = !!n.querySelector('textarea').value.trim(); }
function wizGo(kind, to) {
  const w = WIZ[kind], i = typeof to === 'number' ? to : w.steps.findIndex((x) => x.id === to), back = i < w.at, f = $(w.form);
  if (!back) deeper();
  w.at = i; if (i === lastStep(w)) { w.ret = false; openNote(w); }
  RENDER[w.screen]();
  f.classList.remove('fwd', 'bwd'); void f.offsetWidth; f.classList.add(back ? 'bwd' : 'fwd');
  window.scrollTo(0, 0);
}
async function wizNext(kind) {
  const w = WIZ[kind], here = w.steps[w.at].id;
  if (w.problems().some((p) => p.at === here)) { shake($(w.hint)); buzz(30); return; }
  if (w.steps[w.at].check) {
    if (w.busy) return; w.busy = true;
    try { await w.steps[w.at].check(); } catch (e) { w.fail(e); return; } finally { w.busy = false; }
    if (screen !== w.screen || w.steps[w.at].id !== here) return;
  }
  if (w.ret) { // on to anything the change left open, then back to the last step
    const open = firstOpen(w), i = open < lastStep(w) ? -1 : w.steps.findIndex((x) => w.skipped.has(x.id) && !x.skip()); // a question that was left out may matter now, such as overtime on a longer shift
    if (i >= 0) w.skipped.delete(w.steps[i].id);
    wizGo(kind, i < 0 ? open : i); return;
  }
  let i = w.at + 1; while (i < lastStep(w) && w.steps[i].skip && w.steps[i].skip()) { w.skipped.add(w.steps[i].id); i++; }
  wizGo(kind, Math.min(i, lastStep(w)));
}
function wizBack(kind) {
  const w = WIZ[kind];
  if (w.ret) { w.ret = false; wizGo(kind, lastStep(w)); return; }
  let i = w.at - 1; while (i > 0 && w.steps[i].skip && w.steps[i].skip()) i--;
  if (i < 0) go(w.exit || 'home'); else wizGo(kind, i);
}
// The X on top clears the form and goes to the first screen. If anything is filled in, it warns first.
const filled = (kind) => WIZ[kind].at > 0 || (kind === 'log' ? !!(editing || sel) : kind === 'bulk' ? !!$('bProject').value : updTouched);
function leaveForm(kind) {
  if (!filled(kind)) { startOver(kind); go('home'); return; }
  const fix = kind === 'log' ? editing : kind === 'upd' && updEditing;
  $('sheetBody').innerHTML = '<h2 id="sheetTitle">Go back to the home page?</h2><p>' + (fix ? 'Your changes will not be saved. The entry stays as it was.' : 'Everything you filled in here will be cleared. You will have to start again.') + '</p>' +
    '<div class="stack"><button type="button" class="btn" data-close>No, stay here</button><button type="button" class="btn ghost danger" data-leave="' + kind + '">' + (fix ? 'Yes, do not save' : 'Yes, clear and go home') + '</button></div>';
  $('sheet').showModal();
}
$('sheet').addEventListener('click', (e) => {
  const b = e.target.closest('[data-leave]'); if (!b) return;
  const kind = b.dataset.leave; $('sheet').close();
  if (!(kind === 'log' ? editing : kind === 'upd' && updEditing)) startOver(kind); // leaving a correction is dropped by go()
  go('home');
});
// After a tap that answers the question, wait a moment so the choice is seen, then move on.
function answered(kind) {
  const w = WIZ[kind], at = w.at;
  if (!w.steps[at].tap && w.steps[at].id !== 'ot') return;
  setTimeout(() => { if (screen === w.screen && w.at === at && !w.problems().some((p) => p.at === w.steps[at].id)) wizNext(kind); }, 260);
}
// The line of stages on top. A stage can be tapped once it has been seen and everything before it is answered,
// so nobody lands on a question whose answer depends on one they skipped. Passwords only go back this way.
function paintSteps(kind, problems) {
  const w = WIZ[kind], bad = w.steps.findIndex((x) => problems.some((p) => p.at === x.id)), open = bad < 0 ? lastStep(w) : bad;
  w.seen = Math.max(w.seen || 0, w.at);
  $(w.q + 'Steps').innerHTML = w.steps.map((x, i) => {
    const here = i === w.at, can = here || i < w.at || (kind !== 'pass' && i <= w.seen && i <= open), done = i < w.at || (can && i < open);
    return '<button type="button" class="' + (here ? 'here' : done ? 'done' : can ? 'can' : '') + '" data-kind="' + kind + '" data-stage="' + i + '" aria-label="' + esc(x.q) + '"' + (here ? ' aria-current="step"' : '') + (can ? '' : ' disabled') + '><i></i></button>';
  }).join('');
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-stage]'); if (!b) return; const w = WIZ[b.dataset.kind], i = +b.dataset.stage; if (i !== w.at) { w.ret = false; wizGo(b.dataset.kind, i); } });
function wizPaint(kind, problems) {
  const w = WIZ[kind], st = w.steps[w.at], f = $(w.form), last = w.at === lastStep(w), mine = problems.filter((p) => p.at === st.id), first = (last ? problems : mine)[0];
  f.dataset.now = st.id;
  f.querySelectorAll('[data-in]').forEach((x) => x.classList.toggle('hide', !x.dataset.in.split(' ').includes(st.id)));
  if ($(w.q).textContent !== st.q) $(w.q).textContent = st.q;
  paintSteps(kind, problems);
  const next = f.querySelector('.action [data-next]'), send = f.querySelector('.action [type=submit]'), hint = $(w.hint), wait = st.tap && mine.length;
  next.classList.toggle('hide', last); next.disabled = mine.length > 0; next.textContent = w.ret ? 'Done' : 'Next';
  send.classList.toggle('hide', !last); send.disabled = problems.length > 0;
  hint.textContent = first ? first.t : ''; hint.classList.toggle('hide', !first); hint.dataset.at = first ? first.at : '';
  f.querySelector('.action').classList.toggle('hide', !!wait);
  if (w.at !== w.from && $(kind + 'Draft')) $(kind + 'Draft').classList.add('hide');
}
// One line of the last screen: what was answered, and a tap to change it.
const answerHtml = (kind, step, name, value, small) => '<button type="button" class="answer" data-kind="' + kind + '" data-jump="' + step + '"><span class="grow"><small>' + name + '</small><strong>' + esc(value) + '</strong>' + (small ? '<small>' + esc(small) + '</small>' : '') + '</span><em>Change</em></button>';
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-next],[data-back],[data-jump],[data-x]');
  if (b && b.dataset.next) wizNext(b.dataset.next);
  else if (b && b.dataset.back) wizBack(b.dataset.back);
  else if (b && b.dataset.x) leaveForm(b.dataset.x);
  else if (b) { const w = WIZ[b.dataset.kind]; wizGo(b.dataset.kind, b.dataset.jump); w.ret = true; RENDER[w.screen](); }
  // A greyed-out button lets the tap through to the bar, which then points at what is missing.
  const bar = !b && e.target.closest('.action'); if (!bar || !e.target.matches('.next, .action')) return;
  const n = bar.querySelector('.next'), kind = KIND[screen], w = WIZ[kind]; if (!n.dataset.at) return;
  if (n.dataset.at !== w.steps[w.at].id) { wizGo(kind, n.dataset.at); w.ret = true; RENDER[w.screen](); } else { shake(n); buzz(30); }
});
// The Go key on the phone's keyboard moves on; only the button on the last step submits.
['logForm', 'bulkForm', 'updForm'].forEach((id) => $(id).addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return; e.preventDefault(); e.target.blur(); }));
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  const to = b.dataset.go;
  if (b.dataset.reset) resetLog();
  go(to);
});

// ---------- login ----------
function setMode(m) {
  mode = m; waiting = null; $('loginCode').value = '';
  $('codeStep').classList.add('hide'); $('pwStep').classList.remove('hide');
  const c = m === 'create';
  $('loginTitle').textContent = c ? 'Create your password' : 'Sign in';
  $('loginIntro').textContent = c ? 'First time on this phone? Enter your ID and choose a password.' : 'Use your ID and the password you created.';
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
const normId = (v) => v.trim().toUpperCase().replace(/^(SUP|ADMIN)(\d)/, '$1-$2');
$('loginForm').onsubmit = async (e) => {
  e.preventDefault();
  if (waiting) { codeLogin(); return; }
  const id = normId($('supId').value);
  const pw = $('pw').value;
  try {
    if (mode === 'create') {
      if (!SUP[id]) { msg('Supervisor ID not found.' + (load(K.lists, null) ? ' Ask the office to add you to the supervisor list.' : ' Demo IDs are SUP-07, SUP-12 and SUP-15.')); return; }
      const pws = load(K.pw, {});
      if (recordOf(id)) { msg(id + ' already has a password on this phone. Sign in instead.'); return; }
      if (pw.length < 10) { msg('Password must be at least 10 characters.'); return; }
      if (pw !== $('pw2').value) { msg('The two passwords do not match.'); return; }
      pws[id] = await newRecord(pw); save(K.pw, pws);
    } else {
      const st = throttleOf(id);
      if (st.until > Date.now()) { msg(lockText(st.until - Date.now())); showLock(id); return; }
      const pws = load(K.pw, {}), rec = SUP[id] ? recordOf(id) : null;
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
// The test logins are one tap, because trying out approvals means switching between them often.
$('testLogins').onclick = (e) => {
  const b = e.target.closest('[data-test]'); if (!b) return;
  setMode('signin'); $('supId').value = b.dataset.test; $('pw').value = TEST_LOGINS[b.dataset.test]; $('loginForm').requestSubmit();
};
$('codeBack').onclick = () => setMode('signin');
function signedIn(id) {
  me = id;
  const keep = $('keep').checked;
  const sess = JSON.stringify({ id, exp: Date.now() + (keep ? 7 * 86400000 : 12 * 3600000) });
  try { (keep ? localStorage : sessionStorage).setItem(K.sess, sess); (keep ? sessionStorage : localStorage).removeItem(K.sess); } catch (err) {}
  $('pw').value = ''; $('pw2').value = '';
  startForms();
  go('home');
}
$('signOut').onclick = () => { try { localStorage.removeItem(K.sess); sessionStorage.removeItem(K.sess); } catch (e) {} editing = null; updEditing = null; me = null; setMode('signin'); go('login'); };

// ---------- first screen ----------
function todays(list) { return list.filter((x) => dayKey(new Date(x.at)) === todayKey()); }
function renderHome() {
  const s = SUP[me], logs = myLogs().filter((l) => todays([l]).length || dayKey(new Date(l.start)) === todayKey()).sort((a, b) => b.at.localeCompare(a.at));
  $('hWho').textContent = s.name; $('hSub').textContent = s.site;
  $('t-home').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  $('dayTotal').innerHTML = logs.length ? 'Done today <span>' + plural(new Set(logs.map((l) => l.empId)).size, 'person', 'people') + '</span>' : 'Nobody logged yet today';
  renderRepeat();
  $('crew').innerHTML = logs.map((l) => entryHtml(l, true)).join('');
  const up = load(K.upd, []).filter((u) => u.by === me && u.date === todayKey()).pop();
  $('hUpd').textContent = up ? 'Done today' : 'Not done today';
  renderAskLink();
  const n = unsent().length;
  $('hSend').innerHTML = '<span>Send ' + plural(n, 'record') + ' to the office</span>' + ARROW; $('hSend').classList.toggle('hide', !n);
  installTip();
}
const ARROW = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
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
  el.innerHTML = '<div class="grow">' + (ios ? 'Keep this app on your phone: tap Share, then "Add to Home Screen".'
    : 'Keep this app on your phone: open the menu (⋮) and tap "Install app".' + (deferred ? '<button class="btn small" id="doInstall">Install now</button>' : '')) + '</div><button type="button" class="link" id="hideTip">Hide</button>';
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
  $('rc').textContent = '0 / 500 characters'; $('project').value = '';
  $('logErr').classList.add('hide');
  fillProjects();
}
function duration() { const a = parseLocal($('start').value), b = parseLocal($('end').value); return a && b ? (b - a) / 3600000 : 0; }
const levelTag = (e) => '<span class="lv">' + esc({ Manager: 'Mgr', Other: 'Oth' }[e.level] || e.level || '–') + '</span>';
// Everyone in the list, with the people logged most recently first, so most of the time nobody has to type.
function renderSearch() {
  const q = $('q').value.trim().toLowerCase(), MAX = 40;
  const recent = [...new Set(myLogs().sort((a, b) => b.at.localeCompare(a.at)).map((l) => l.empId))], rank = (e) => { const i = recent.indexOf(e.id); return i < 0 ? 1e6 : i; };
  const all = EMP.filter((e) => !q || e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  put($('results'), all.slice(0, MAX).map((e) => '<button type="button" data-emp="' + esc(e.id) + '" aria-pressed="' + (e.id === sel) + '"><span class="grow"><strong>' + esc(e.name) + '</strong><small>' + esc(e.id) + ' · ' + esc(e.role) + '</small></span>' + levelTag(e) + '</button>').join('') +
    (all.length > MAX ? '<p class="hint">Type a name to see more people.</p>' : '') || emptyHtml('No one found', 'Check the spelling, or type the ID number.'));
}
$('q').oninput = renderSearch;
$('results').onclick = (e) => { const b = e.target.closest('[data-emp]'); if (b) { pickEmp(b.dataset.emp); answered('log'); } };
function pickEmp(id) {
  sel = id; const e = emp(id);
  $('q').value = '';
  fillProjects();
  if (projectsOf(e).length === 1) { $('project').value = projectsOf(e)[0]; fillClients(); }
  renderLog();
}
function fillProjects() {
  const e = sel && emp(sel);
  const ids = e ? [...projectsOf(e)] : [], was = editing && allLogs().find((l) => l.id === editing);
  if (was && was.empId === sel && PRJ[was.project] && !ids.includes(was.project)) ids.push(was.project); // a replacement worker, logged on a project that is not theirs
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
// Up to twenty choices are shown as rows to tap; longer lists use the phone's own picker. The select holds the value either way.
const openPick = {};
// Leaves the page alone when nothing changed, so rows do not replay their entrance on every key press.
const put = (el, html) => { if (el.shown !== html) { el.innerHTML = html; el.shown = html; } };
function pickRows(id, nameOf) {
  const box = $(id + 'Box'), s = $(id), opts = [...s.options].map((o) => o.value).filter(Boolean), rows = opts.length > 0 && opts.length <= 20;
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
  if (!same) answered(id[0] === 'b' ? 'bulk' : 'log');
});
$('project').onchange = () => { fillClients(); renderLog(); };
$('client').onchange = renderLog;
['start', 'end'].forEach((k) => $(k).oninput = renderLog);
$('split').oninput = renderLog;
$('remarks').oninput = () => { $('rc').textContent = $('remarks').value.length + ' / 500 characters'; renderLog(); };
function check() {
  const d = duration(), split = {}, ot = num($('ot').value);
  CATS.forEach((c) => { split[c.k] = num($(c.k).value); });
  const sum = sumCats(split);
  const problems = [], need = (at, t) => problems.push({ at, t });
  if (!sel) need('who', 'Choose a person');
  if (d <= 0) need('when', 'Check the start and finish times');
  else if (d > 24) need('when', 'A shift must be under 24 hours');
  else problems.push(...splitProblems(d, split, ot));
  const a = parseLocal($('start').value), b = parseLocal($('end').value);
  const wrongDay = a && dayProblem(a, editDay()); if (wrongDay) need('when', wrongDay);
  const clash = sel && clashOf(sel, { a, b, d }, liveLogs(), editing);
  if (clash) need('when', 'This time is already logged');
  if (!$('project').value) need('project', 'Choose a project');
  if (!$('client').value) need('project', 'Choose a client');
  return { a, b, d, split, ot, sum, problems, clash };
}
const LATE = 'The start can\'t be after today';
// How many days back hours can be logged. 1 means today and the day before.
const DAYS_BACK = 1;
const daysAgo = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
// keep: the day a corrected entry already has, which stays allowed however old it is.
const dayProblem = (a, keep) => dayKey(a) > todayKey() ? LATE : dayKey(a) < dayKey(daysAgo(DAYS_BACK)) && dayKey(a) !== keep ? 'Choose the date' : '';
const editDay = () => { const l = editing && allLogs().find((x) => x.id === editing); return l ? dayKey(new Date(l.start)) : ''; };
const listText = (problems) => problems.map((p) => p.t).join('. ') + '.';
function putRest(input, c) { input.value = round2(num(input.value) + c.d - c.sum); input.dispatchEvent(new Event('input', { bubbles: true })); }
// Updates the rope, the running total and the "put the rest here" labels of one set of hours.
function showBreakdown(box, c) {
  const d = Math.max(c.d, 0), left = round2(d - c.sum), good = c.d > 0 && Math.abs(c.sum - c.d) < 0.001, el = box.querySelector('[data-bd]'), can = c.d > 0 && c.d <= 24 && left > 0;
  if (good && !el.classList.contains('good')) buzz(15);
  el.className = 'sum ' + (good ? 'good' : c.sum > d ? 'bad' : '');
  el.textContent = good ? '✓ ' + fmtH(c.sum) + ' of ' + fmtH(d) : c.sum > d ? 'Too many hours: take off ' + fmtH(-left) : c.sum ? fmtH(left) + ' left to share' : fmtH(d) + ' to share';
  const set = (i, h) => { i.style.setProperty('--h', h); i.classList.toggle('z', !(h > 0)); };
  CATS.forEach((x) => set(box.querySelector('.rope .k-' + x.k), c.split[x.k])); set(box.querySelector('.rope .k-rest'), Math.max(left, 0));
  box.classList.toggle('hasot', c.ot > 0);
  box.querySelectorAll('[data-ot]').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.ot === '1') === c.ot > 0));
  box.querySelectorAll('[data-fill]').forEach((b) => { b.disabled = !can; b.querySelector('small').textContent = can ? 'Add ' + fmtH(left) : ''; });
  const most = c.d <= 24 ? mostOt(c.d) : 0, yes = box.querySelector('[data-ot="1"]'), over = c.d > 0 && c.ot > most + 0.001;
  yes.disabled = !most; box.dataset.most = most;
  box.querySelector('[data-oterr]').classList.toggle('hide', !over);
  box.querySelector('[data-oterr]').textContent = most ? 'Overtime can\'t be more than ' + fmtH(most) + ' here. The first ' + NORMAL_HOURS + ' hours are normal work.' : 'This shift is not over ' + NORMAL_HOURS + ' hours, so it has no overtime. Tap No.';
  put(box.querySelector('[data-otbar]'), c.d > 0 && c.d <= 24 && !over ? otBarHtml(c, c.ot, most) : '');
}
// The shift as a bar from start to finish, with the overtime at its end. Night and normal overtime are worked out from the clock.
function otBarHtml(c, ot, most) {
  const parts = otParts(c.a, c.b, ot), work = round2(c.d - ot), first = new Date(c.a.getTime() + NORMAL_HOURS * 3600000);
  return '<div class="otbar" aria-hidden="true"><i style="--h:' + work + '">' + (work / c.d > 0.2 ? 'Work ' + fmtH(work) : '') + '</i>' + parts.map((p) => '<i class="' + (p.night ? 'nt' : 'dy') + '" style="--h:' + p.h + '">' + (p.h / c.d > 0.13 ? fmtH(p.h) : '') + '</i>').join('') + '</div>' +
    '<div class="otends" aria-hidden="true"><span>' + fmtT(c.a) + '</span><span>' + fmtT(c.b) + '</span></div>' +
    (parts.length ? '<ul class="otlist">' + parts.map((p) => '<li class="' + (p.night ? 'nt' : 'dy') + '"><span class="picbox">' + (p.night ? MOON : SUN) + '</span><span class="grow">' + (p.night ? 'Night overtime' : 'Normal overtime') + '<small>' + fmtT(p.from) + ' to ' + fmtT(p.to) + '</small></span><strong>' + fmtH(p.h) + '</strong></li>').join('') + '</ul>'
      : '<p class="hint">The first ' + NORMAL_HOURS + ' hours are normal work. ' + (most ? 'Overtime can start at ' + fmtT(first) + '.' : 'This shift has no overtime.') + '</p>');
}
const stepperHtml = (v, k, label, id) => '<span class="stepper"><button type="button" data-step="-1" aria-label="Less ' + label + '">−</button><input data-f="' + k + '"' + (id ? ' id="' + k + '"' : '') + ' value="' + esc(v[k]) + '" type="number" inputmode="decimal" min="0" step="0.5" placeholder="0" aria-label="' + label + ' hours"><button type="button" data-step="1" aria-label="More ' + label + '">+</button></span>';
// A small picture for each kind of work: a wall and rope, or tools, on land or over water.
const LAND = '<path d="M2 29h28"/>', SEA = '<path d="M2 28q3.500-3 7 0t7 0 7 0 7 0"/>';
const ROPER = '<path d="M7 2v21M19 2v7M19 16v5l-6 3M19 21l5 4M19 17l-8-1"/><circle cx="19" cy="12" r="3"/>', WORKER = '<circle cx="16" cy="6" r="3.300"/><path d="M16 10v8l-4 7M16 18l4 7M8 15l8-3 8 3"/>';
const pic = (d) => '<svg class="pic" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const WORK_PIC = { onRope: ROPER + LAND, onOther: WORKER + LAND, offRope: ROPER + SEA, offOther: WORKER + SEA, training: '<path d="M16 6L2 13l14 7 14-7zM8 16.500V23c4 4 12 4 16 0v-6.500M30 13v8"/>' };
// The five IRATA kinds of work, then overtime. Most shifts mix them, so all five are there with their hours; tapping a
// picture puts the hours still left on it. Used for one person, for a group and for each person with different hours.
function hoursHtml(v, ids) {
  return '<div data-part="work"><div class="share"><div class="ropewrap" aria-hidden="true"><div class="rope big">' + CATS.map((c) => '<i class="z k-' + c.k + '" style="--h:0"></i>').join('') + '<i class="k-rest" style="--h:1"></i></div></div><p class="sum" data-bd' + (ids ? ' id="bd"' : '') + ' role="status"></p></div>' +
    CATS.map((c) => '<div class="split"><button type="button" class="put" data-fill="' + c.k + '"><span class="picbox k-' + c.k + '">' + pic(WORK_PIC[c.k]) + '</span><span>' + c.label + '<small></small></span></button>' + stepperHtml(v, c.k, c.label, ids) + '</div>').join('') + '</div>' +
    '<div data-part="ot"><p class="otask">Overtime?</p><div class="seg big" role="group" aria-label="Overtime"><button type="button" data-ot="0">No</button><button type="button" data-ot="1">Yes</button></div><div class="othours"><div class="split"><span class="put"><span>Overtime hours<small>Already counted in the total</small></span></span>' + stepperHtml(v, 'ot', 'Overtime', ids) + '</div></div><div class="err hide" data-oterr' + (ids ? ' id="otErr"' : '') + '></div><div data-otbar role="status"></div></div>';
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ot]'); if (!b) return;
  const box = b.closest('[data-own], #split, #bHours'), i = box.querySelector('[data-f=ot]'), v = b.dataset.ot === '1' ? num(i.value) || +box.dataset.most : ''; // Yes starts with everything after the first 9 hours
  if (i.value !== String(v)) { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }
  if (!box.dataset.own && !v) answered(box.id === 'split' ? 'log' : 'bulk');
});
$('split').innerHTML = hoursHtml(Object.fromEntries([...CATS.map((c) => c.k), 'ot'].map((k) => [k, ''])), true);
// The big times and dates are text; the phone's own date and time picker sits invisibly on top.
const pairOf = (i) => { const own = i.closest('[data-own]'); return own ? ['start', 'end'].map((k) => own.querySelector('[data-f=' + k + ']')) : i.closest('#bulkForm') ? [$('bStart'), $('bEnd')] : [$('start'), $('end')]; };
const nextDay = (i, d) => { const [s, e] = pairOf(i), a = parseLocal(s.value); return i === e && a && dayKey(d) > dayKey(a); };
function paintTiles() {
  document.querySelectorAll('.tile').forEach((t) => {
    const i = t.querySelector('input'), d = i.type === 'time' ? null : parseLocal(i.value);
    t.querySelector('b').textContent = i.type === 'time' ? i.value || '--:--' : d ? fmtT(d) : '--:--';
    if (t.querySelector('em')) t.querySelector('em').textContent = d ? (nextDay(i, d) ? 'Next day, ' : '') + fmtDate(d) : 'Pick a time';
  });
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('label.tile'); if (t && matchMedia('(hover: hover)').matches) { try { t.querySelector('input').showPicker(); } catch (err) {} }
  const s = e.target.closest('[data-step]'); if (!s) return;
  const i = s.parentNode.querySelector('input'), by = +s.dataset.step * (s.parentNode.querySelector('[data-f=ot]') ? 0.5 : 1), // overtime goes in half hours
    own = s.closest('[data-own]');
  let add = by;
  if (by > 0 && CATS.some((c) => c.k === i.dataset.f)) { // finish on the exact total, e.g. a last half hour
    const c = own ? personHours(own.dataset.own) : s.closest('#bHours') ? hoursOf(groupHours()) : check(), left = round2(c.d - c.sum);
    if (left > 0 && left < 1) add = left;
  }
  if (i.dataset.f === 'ot' && by > 0) add = Math.max(0, Math.min(add, +i.closest('[data-own], #split, #bHours').dataset.most - num(i.value)));
  i.value = round2(Math.max(0, num(i.value) + add)) || ''; i.dispatchEvent(new Event('input', { bubbles: true }));
});
const spanText = (a, b) => fmtDate(a) + ', ' + fmtT(a) + ' to ' + (dayKey(a) === dayKey(b) ? '' : fmtDate(b) + ' ') + fmtT(b);
const workText = (split) => CATS.filter((c) => split[c.k] > 0).map((c) => c.label + ' ' + fmtH(split[c.k])).join(', ') || 'Not chosen';
function renderLog() {
  renderSearch();
  const c = check();
  const e = sel && emp(sel), a = parseLocal($('start').value), b = parseLocal($('end').value);
  $('lBy').textContent = e && WIZ.log.steps[WIZ.log.at].id !== 'who' ? [e.name, e.level, e.role].filter(Boolean).join(' · ') : '';
  $('timeErr').classList.toggle('hide', c.d > 0);
  $('durLabel').textContent = c.d > 0 ? fmtH(c.d) : '–'; showSlide('lSlide', c.d);
  showBreakdown($('split'), c); paintTiles();
  $('clash').innerHTML = c.clash ? esc(clashText(c.clash)) + '. Choose another time.' + (c.clash.by === me ? '<br><button type="button" class="link" data-see="' + esc(c.clash.id) + '">See that entry</button>' : '') : '';
  $('clash').classList.toggle('hide', !c.clash);
  pickRows('project', prjName); pickRows('client', cliName);
  $('clientWrap').classList.toggle('hide', !$('project').value);
  $('lCheck').innerHTML = '<p class="sumup"><strong>' + (c.d > 0 ? fmtH(c.d) : '–') + '</strong></p>' + ropeHtml({ v: 2, ...c.split, ot: c.ot }) + answerHtml('log', 'who', 'Person', e ? e.name : 'Not chosen') + answerHtml('log', 'project', 'Project', prjName($('project').value) || $('project').value || 'Not chosen', $('client').value && 'Client: ' + (cliName($('client').value) || $('client').value)) + answerHtml('log', 'when', 'Time', a && b ? spanText(a, b) : 'Not set') + answerHtml('log', 'work', 'Work', workText(c.split)) + answerHtml('log', 'ot', 'Overtime', c.ot && a && b ? otText({ start: a, end: b, ot: c.ot }) : 'No');
  $('t-log').textContent = editing ? 'Change entry' : 'Log hours';
  $('submitLog').textContent = editing ? 'Send for approval' : 'Submit hours';
  showWhen('start', 'end', 'logWhen'); showDraftNote('log');
  if (!editing && (sel || c.sum > 0 || $('remarks').value.trim())) saveDraft('log');
  wizPaint('log', c.problems);
}
$('split').onclick = (e) => { const b = e.target.closest('[data-fill]'); if (b) putRest($(b.dataset.fill), check()); };
const CHEV = '<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>';
// One entry: name, times and rope; a tap opens the rest. bar replaces the plain rope, for the day's clock.
function entryHtml(l, actions, bar, byDate) {
  const ask = actions === true ? Approvals.latestFor(requests(), l.id) : null, waits = ask && ask.status === 'waiting';
  const e = emp(l.empId) || { name: l.empId, level: '' }, s = new Date(l.start), en = new Date(l.end), tot = entryHours(l), id = esc(l.id);
  return '<details class="entry" data-entry="' + id + '"' + (opened === l.id ? ' open' : '') + '><summary><span class="line">' + (byDate ? '' : levelTag(e)) + '<span class="grow"><strong>' + (byDate ? fmtDay(s) : esc(e.name)) + '</strong><span class="meta">' + (bar || byDate ? '' : fmtDay(s) + ' ') + fmtT(s) + '–' + fmtT(en) + ' · ' + esc(l.project) + '</span>' + (waits ? '<span class="tag wait">Waiting for approval</span>' : '') + '</span><span class="h">' + fmtH(tot) + '</span>' + CHEV + '</span>' + (bar || ropeHtml(l, 'solo', 'width:' + Math.min(100, Math.max(8, tot / 12 * 100)) + '%')) + '</summary>' +
    '<div class="more"><div class="keys">' + (l.v === 2 ? keyHtml(l) : esc(breakdownText(l))) + '</div>' +
    '<span class="meta">' + esc(l.empId) + ' · ' + esc(both(l.project, prjName(l.project))) + ' · ' + esc(both(l.client, cliName(l.client))) + '</span>' + (l.remarks ? '<q>' + esc(l.remarks) + '</q>' : '') +
    '<span class="meta">Logged by ' + esc(SUP[l.by] ? supLabel(l.by) : l.by) + (l.sample ? ' · sample' : '') + (l.changed && !l.void ? '<br>Corrected ' + stamp(l.changed) : '') + (l.void ? '<br>Removed ' + stamp(l.void.at) + (l.void.why ? ': ' + esc(l.void.why) : '') : '') + (l.ok ? '<br>Approved by ' + esc(l.ok.byName || l.ok.by) : '') + '</span>' +
    (ask && ask.status === 'no' ? '<p class="err">Admin said no: ' + esc(ask.answer.why) + '</p>' : '') +
    (actions !== true ? '' : '<div class="acts">' + (waits ? '<button type="button" class="btn ghost small" data-ask="' + esc(ask.id) + '">See the request</button>' : l.void ? '<button type="button" class="btn ghost small" data-act="restore" data-id="' + id + '">Put back</button>' : '<button type="button" class="btn ghost small" data-act="edit" data-id="' + id + '" aria-label="Change entry for ' + esc(e.name) + '">Change</button><button type="button" class="btn ghost small danger" data-act="remove" data-id="' + id + '" aria-label="Remove entry for ' + esc(e.name) + '">Remove</button>') + '</div>') + '</div></details>';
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
  if (c.problems.length) { $('logErr').textContent = listText(c.problems); $('logErr').classList.remove('hide'); return; }
  const values = { v: 2, empId: sel, project: $('project').value, client: $('client').value, start: parseLocal($('start').value).toISOString(), end: parseLocal($('end').value).toISOString(), ...c.split, ot: c.ot, remarks: $('remarks').value.trim().slice(0, 500) };
  if (editing) { askChange(values); return; } // a saved entry only changes after an admin says yes
  const entry = { ...values, id: newId('L'), by: me, at: new Date().toISOString() };
  if (!save(K.logs, allLogs().concat(entry))) return;
  const e2 = emp(entry.empId), s = new Date(entry.start), en = new Date(entry.end);
  $('logOkWho').textContent = e2.name + ', ' + fmtH(c.sum); $('logOkRope').innerHTML = ropeHtml(entry);
  const rows = [['Time', spanText(s, en)], ['Work', breakdownText(entry)], ['Project', both(entry.project, prjName(entry.project))], ['Client', both(entry.client, cliName(entry.client))]];
  if (entry.remarks) rows.push(['Remarks', entry.remarks]);
  rows.push(['Logged by', supLabel(me)]);
  $('logOkList').innerHTML = rows.map(([k, v]) => '<div><span>' + esc(k) + '</span><span>' + esc(v) + '</span></div>').join('');
  buzz(30);
  clearDraft('log'); resetLog();
  go('logok');
};

// ---------- asking for a change ----------
// Saved hours never change here. Change, Remove and Put back each send a request with a reason (see approvals.js).
const stamp = (iso) => { const d = new Date(iso); return fmtDay(d) + ' ' + fmtT(d); };
const requests = () => load(K.asks, []);
// The only three places that write requests, so the office server can take them over later.
async function sendRequest(r) {
  if (Approvals.waitingFor(requests(), r.logId)) throw new Error('This entry already waits for approval.');
  return save(K.asks, requests().concat(r));
}
async function cancelRequest(id) { return save(K.asks, requests().map((r) => r.id === id && r.by === me && r.status === 'waiting' ? { ...r, status: 'cancelled' } : r)); }
async function answerRequest(id, yes, why) {
  const r = requests().find((x) => x.id === id), before = allLogs();
  if (!isAdmin() || !r || r.status !== 'waiting') throw new Error('This request was already answered.');
  const answer = { by: me, byName: SUP[me].name, at: new Date().toISOString(), why };
  if (yes) {
    const p = askProblem(r); if (p) throw new Error(p);
    if (!save(K.logs, before.map((l) => l.id === r.logId && l.by === r.by ? Approvals.apply(l, r, answer) : l))) return false;
  }
  if (save(K.asks, requests().map((x) => x.id === id ? { ...x, status: yes ? 'yes' : 'no', answer } : x))) return true;
  if (yes) save(K.logs, before); // never a changed entry with an unanswered request
  return false;
}
// Why an admin can't say yes, or ''.
function askProblem(r) {
  const log = allLogs().find((l) => l.id === r.logId && l.by === r.by), w = Approvals.wanted(r);
  if (Approvals.isStale(r, log)) return 'This entry was changed after the request. Say no, so the supervisor can ask again.';
  const clash = w && clashOf(w.empId, { a: new Date(w.start), b: new Date(w.end), d: entryHours(w) }, liveLogs(), r.logId);
  return clash ? 'You can\'t approve this. ' + clashText(clash) + '.' : '';
}
function editEntry(id) {
  const l = myLogs().find((x) => x.id === id); if (!l || Approvals.waitingFor(requests(), id)) return;
  if (!emp(l.empId)) { toast(l.empId + ' is no longer in the employee list.'); return; }
  resetLog(); editing = id;
  pickEmp(l.empId);
  $('start').value = localInput(new Date(l.start)); $('end').value = localInput(new Date(l.end));
  CATS.forEach((c) => { $(c.k).value = l.v === 2 && l[c.k] ? l[c.k] : ''; });
  $('ot').value = l.ot || ''; $('remarks').value = l.remarks || ''; $('rc').textContent = $('remarks').value.length + ' / 500 characters';
  $('project').value = PRJ[l.project] ? l.project : ''; fillClients();
  if ($('project').value && PRJ[l.project].clients.includes(l.client)) $('client').value = l.client;
  go('log');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.dataset.id;
  if (b.dataset.act === 'edit') editEntry(id); else if (b.dataset.act === 'remove') askRemove(id); else if (b.dataset.act === 'restore') askRestore(id);
});

// ---------- the panel that slides up from the bottom ----------
// Asks for a reason, then runs send(reason). The button waits until there is one.
let onReason = null;
function askReason({ title, text, label, chips, button, danger, back }, send) {
  $('sheetBody').innerHTML = '<h2 id="sheetTitle">' + title + '</h2>' + (text ? '<p>' + esc(text) + '</p>' : '') +
    '<label for="why">' + label + '</label><div class="chips">' + chips.map((t) => '<button type="button" class="chip" data-why="' + t + '">' + t + '</button>').join('') + '</div><input type="text" id="why" maxlength="200" placeholder="Or type a reason" autocomplete="off">' +
    '<div class="err hide" id="whyErr" role="alert"></div><div class="stack"><button type="button" class="btn' + (danger ? ' danger' : '') + '" id="whySend" disabled>' + button + '</button><button type="button" class="btn ghost" data-close>' + back + '</button></div>';
  onReason = send; $('sheet').showModal();
}
const aboutEntry = (l) => (emp(l.empId) || { name: l.empId }).name + ', ' + spanText(new Date(l.start), new Date(l.end)) + ', ' + fmtH(entryHours(l)) + '.';
async function ask(kind, log, why, next) {
  if (!await sendRequest(Approvals.make(kind, log, { id: newId('R'), by: me, at: new Date().toISOString(), why, next }))) return;
  $('sheet').close(); buzz(30);
  $('askOkText').textContent = { change: 'The hours stay as they are until an admin says yes.', remove: 'The entry stays until an admin says yes.', restore: 'The entry stays out until an admin says yes.' }[kind];
  $('askOkHint').textContent = ADMIN_HERE();
  go('askok');
}
const ADMIN_HERE = () => anyAdmin() ? 'For now, the admin has to sign in on this same phone to answer.' : 'There is no admin in your company lists yet. Ask the office to add one.';
function askChange(next) {
  const old = allLogs().find((l) => l.id === editing && l.by === me); if (!old) return;
  if (!changesHtml(old, next)) { $('logErr').textContent = 'You have not changed anything yet.'; $('logErr').classList.remove('hide'); shake($('logErr')); return; }
  $('logErr').classList.add('hide');
  askReason({ title: 'Why change it?', label: 'The admin will read this.', chips: ['Wrong time', 'Wrong hours', 'Wrong person', 'Wrong project'], button: 'Send for approval', back: 'Go back' }, (why) => ask('change', old, why, next));
}
function askRemove(id) {
  const l = myLogs().find((x) => x.id === id); if (!l) return;
  askReason({ title: 'Remove this entry?', text: aboutEntry(l), label: 'Why? The admin will read this.', chips: ['Logged by mistake', 'Wrong person', 'Logged twice'], button: 'Send for approval', danger: true, back: 'Keep the entry' }, (why) => ask('remove', l, why));
}
function askRestore(id) {
  const l = allLogs().find((x) => x.id === id && x.by === me && x.void); if (!l) return;
  const clash = clashOf(l.empId, { a: new Date(l.start), b: new Date(l.end), d: entryHours(l) }, liveLogs());
  if (clash) { toast('Can\'t put it back. ' + clashText(clash) + '.'); return; }
  askReason({ title: 'Put this entry back?', text: aboutEntry(l), label: 'Why? The admin will read this.', chips: ['Removed by mistake', 'They did work'], button: 'Send for approval', back: 'Leave it out' }, (why) => ask('restore', l, why));
}
const whyReady = () => { if ($('whySend')) $('whySend').disabled = !$('why').value.trim(); };
$('sheet').addEventListener('input', whyReady);
$('sheet').addEventListener('click', async (e) => {
  if (e.target.id !== 'whySend') return;
  e.target.disabled = true;
  try { await onReason($('why').value.trim()); } catch (err) { $('whyErr').textContent = err.message; $('whyErr').classList.remove('hide'); }
  whyReady();
});
$('sheet').addEventListener('click', (e) => {
  if (e.target === $('sheet') || e.target.closest('[data-close]')) $('sheet').close(); // outside the panel, or Keep
  const w = e.target.closest('[data-why]'); if (w) $('why').value = w.dataset.why;
  $('sheet').querySelectorAll('[data-why]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.why === $('why').value));
  if (w) whyReady();
});

// ---------- requests: the supervisor's list, and the admin's screens ----------
const ASK_KIND = { change: 'Change', remove: 'Remove', restore: 'Put back' };
const ASK_STATE = { waiting: ['wait', 'Waiting'], yes: ['yes', 'Approved'], no: ['no', 'Not approved'], cancelled: ['', 'Cancelled'] };
const askTag = (r) => '<span class="tag ' + ASK_STATE[r.status][0] + '">' + ASK_STATE[r.status][1] + '</span>';
const newestFirst = (list) => list.slice().sort((a, b) => b.at.localeCompare(a.at));
const supName = (id) => SUP[id] ? SUP[id].name : id;
let askId = null, askFrom = 'home';
const askRow = (r) => '<button type="button" class="answer askrow" data-ask="' + esc(r.id) + '"><span class="grow"><small>' + ASK_KIND[r.kind] + ' · ' + (isAdmin() ? esc(supName(r.by)) + ' · ' : '') + stamp(r.at) + '</small><strong>' + esc((emp(r.before.empId) || { name: r.before.empId }).name) + '</strong><small>' + esc(r.why) + '</small></span>' + (isAdmin() && r.status === 'waiting' ? '' : askTag(r)) + ARROW + '</button>';
// Only what is different, the old value above the new one. Empty when nothing is.
function changesHtml(a, b) {
  const h = (x) => x ? fmtH(x) : 'None', time = (l) => spanText(new Date(l.start), new Date(l.end)), rows = [
    ['Person', (emp(a.empId) || { name: a.empId }).name, (emp(b.empId) || { name: b.empId }).name], ['Project', both(a.project, prjName(a.project)), both(b.project, prjName(b.project))], ['Client', both(a.client, cliName(a.client)), both(b.client, cliName(b.client))],
    ['Time', time(a), time(b)], ['Total hours', fmtH(entryHours(a)), fmtH(entryHours(b))], ...(a.v === 2 ? CATS.map((c) => [c.label, h(a[c.k]), h(b[c.k])]) : [['Work', breakdownText(a), breakdownText(b)]]), ['Overtime', a.ot ? otText(a) : 'None', b.ot ? otText(b) : 'None'], ['Note', a.remarks || 'None', b.remarks || 'None']];
  return rows.filter(([, x, y]) => x !== y).map(([k, x, y]) => '<div><small>' + k + '</small><s>' + esc(x) + '</s><strong>' + esc(y) + '</strong></div>').join('');
}
// On the supervisor's first screen, only when there is something to say.
function renderAskLink() {
  const mine = requests().filter((r) => r.by === me), news = mine.filter((r) => r.answer && !r.read).length, wait = mine.filter((r) => r.status === 'waiting').length;
  $('hAsk').innerHTML = '<span>' + (news ? 'The admin answered ' + plural(news, 'request') : plural(wait, 'request') + ' waiting for approval') + '</span>' + ARROW;
  $('hAsk').classList.toggle('hide', !news && !wait); $('hAsk').classList.toggle('news', !!news);
}
function renderApprove() {
  const list = requests().filter((r) => r.status === 'waiting').sort((a, b) => a.at.localeCompare(b.at)); // who asked first comes first
  $('apWho').textContent = SUP[me].name;
  $('t-approve').textContent = list.length ? plural(list.length, 'request') + ' to check' : 'Nothing to check';
  $('approveList').innerHTML = list.map(askRow).join('') || emptyHtml('All done', 'When a supervisor asks to change or remove hours, it shows here.');
}
function renderAsks() {
  const admin = isAdmin(), list = newestFirst(requests().filter((r) => admin ? r.answer : r.by === me));
  $('asksBack').classList.toggle('hide', admin); $('asksHead').classList.toggle('formhead', !admin);
  $('t-asks').textContent = admin ? 'Answered' : 'My requests';
  $('asksList').innerHTML = list.map(askRow).join('') || emptyHtml('Nothing here yet', admin ? 'Requests you answer are kept here.' : 'When you ask to change or remove hours, it shows here.');
  if (!admin && list.some((r) => r.answer && !r.read)) save(K.asks, requests().map((r) => r.by === me && r.answer ? { ...r, read: true } : r));
}
function renderAsk() {
  const r = requests().find((x) => x.id === askId && (isAdmin() || x.by === me)); if (!r) { askBack(); return; }
  const open = r.status === 'waiting', decide = open && isAdmin(), l = r.before, e = emp(l.empId) || { name: l.empId }, problem = decide ? askProblem(r) : '';
  $('t-ask').textContent = ASK_KIND[r.kind] + ' request';
  $('askQ').textContent = decide ? { change: 'Change this entry?', remove: 'Remove this entry?', restore: 'Put this entry back?' }[r.kind] : open ? 'Waiting for approval' : ASK_STATE[r.status][1];
  $('askBy').textContent = (isAdmin() ? supName(r.by) + ' asked' : 'You asked') + ', ' + stamp(r.at);
  $('askBody').innerHTML = (r.answer ? '<p class="' + (r.status === 'yes' ? 'ok' : 'err') + '">' + (r.status === 'yes' ? 'Approved by ' : 'Not approved by ') + esc(r.answer.byName || r.answer.by) + ', ' + stamp(r.answer.at) + (r.answer.why ? '.<br>' + esc(r.answer.why) : '') + '</p>' : '') +
    '<p class="who"><strong>' + esc(e.name) + '</strong><span class="meta">' + spanText(new Date(l.start), new Date(l.end)) + ' · ' + fmtH(entryHours(l)) + '<br>' + esc(both(l.project, prjName(l.project))) + '</span></p>' +
    (r.kind === 'change' ? '<div class="changes">' + changesHtml(l, r.next) + '</div>' : ropeHtml(l) + '<div class="keys gap">' + (l.v === 2 ? keyHtml(l) : esc(breakdownText(l))) + '</div>' + (l.remarks ? '<p class="gap">Note: ' + esc(l.remarks) + '</p>' : '')) +
    '<h2>Why</h2><q>' + esc(r.why) + '</q>' + (problem ? '<div class="err">' + esc(problem) + '</div>' : '') + (open && !decide ? '<p class="hint gap">' + ADMIN_HERE() + '</p>' : '');
  $('askYes').disabled = !!problem;
  $('askDecide').classList.toggle('hide', !decide); $('askCancelBar').classList.toggle('hide', !open || decide);
}
function askBack() { go(askFrom); }
$('askBackBtn').onclick = askBack;
document.addEventListener('click', (e) => { const b = e.target.closest('[data-ask]'); if (!b) return; askId = b.dataset.ask; askFrom = screen; go('ask'); });
$('askYes').onclick = async () => {
  if ($('askYes').disabled) return; $('askYes').disabled = true;
  const r = requests().find((x) => x.id === askId);
  try { if (!await answerRequest(askId, true, '')) { renderAsk(); return; } } catch (err) { renderAsk(); toast(err.message); return; }
  buzz(30); go('approve'); toast({ change: 'Approved. The hours are changed.', remove: 'Approved. The entry is removed.', restore: 'Approved. The entry is back.' }[r.kind]);
};
$('askNo').onclick = () => askReason({ title: 'Say no?', text: 'The hours stay as they are.', label: 'Why? The supervisor will read this.', chips: ['Hours are right', 'Reason is not clear', 'Call me first'], button: 'Say no', danger: true, back: 'Go back' }, async (why) => {
  if (!await answerRequest(askId, false, why)) return;
  $('sheet').close(); go('approve'); toast('The supervisor will see your answer.');
});
$('askCancel').onclick = async () => { if (await cancelRequest(askId)) { askBack(); toast('Request cancelled. The hours stay as they are.'); } };

// ---------- shift shortcuts ----------
// The date and shift buttons above the start and finish. Only the day of the start is chosen; a finish that is
// earlier on the clock than the start is on the next day.
const SUN = '<svg class="pic" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="16" cy="16" r="6"/><path d="M16 3v3M16 26v3M3 16h3M26 16h3M7 7l2 2M23 23l2 2M7 25l2-2M23 9l2-2"/></svg>', MOON = '<svg class="pic" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" aria-hidden="true"><path d="M25 19.500A10.500 10.500 0 0 1 12.500 7a10.500 10.500 0 1 0 12.500 12.500z"/></svg>';
const SHIFTS = [['day', SUN + 'Day<small>07:00–17:00</small>'], ['night', MOON + 'Night<small>19:00–05:00</small>']];
const clockOf = (l) => fmtT(new Date(l.start)) + '–' + fmtT(new Date(l.end));
function lastShift() { return myLogs().sort((a, b) => b.at.localeCompare(a.at))[0]; }
function showWhen(sId, eId, boxId) {
  const a = parseLocal($(sId).value), b = parseLocal($(eId).value), last = lastShift(), keep = sId === 'start' ? editDay() : '';
  const days = Array.from({ length: DAYS_BACK + 1 }, (x, i) => daysAgo(DAYS_BACK - i)); if (keep && keep < dayKey(days[0])) days.unshift(new Date(keep + 'T12:00'));
  const now = a && b ? fmtT(a) + '–' + fmtT(b) : '';
  const on = { ...(a && { [dayKey(a)]: true }), day: now === '07:00–17:00', night: now === '19:00–05:00', last: last && now === clockOf(last) };
  const shifts = [...SHIFTS]; if (last && !['07:00–17:00', '19:00–05:00'].includes(clockOf(last))) shifts.push(['last', SUN + 'Last time<small>' + clockOf(last) + '</small>']);
  $(boxId).innerHTML = [['Date', days.map((d) => [dayKey(d), '<small>' + d.toLocaleDateString('en-GB', { weekday: 'long' }) + '</small>' + d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })])], ['Shift', shifts]].map(([name, list]) => '<div class="seg big" role="group" aria-label="' + name + '">' + list.map(([k, t]) => '<button type="button" data-when="' + k + '" aria-pressed="' + !!on[k] + '">' + t + '</button>').join('') + '</div>').join('');
}
// Start and finish, as the form keeps them, for a day and two clock times.
function shiftOn(day, from, till) {
  const a = parseLocal(dayKey(day) + 'T' + from), b = parseLocal(dayKey(day) + 'T' + till);
  if (till < from) b.setDate(b.getDate() + 1);
  return [localInput(a), localInput(b)];
}
function setWhen(sId, eId, k) {
  let a = parseLocal($(sId).value), b = parseLocal($(eId).value);
  if (!a) { a = new Date(); a.setHours(7, 0, 0, 0); }
  if (!b || b <= a) { b = new Date(a); b.setHours(a.getHours() + 10); }
  let from = fmtT(a), till = fmtT(b);
  if (/^\d{4}-/.test(k)) a = new Date(k + 'T12:00');
  else {
    [from, till] = k === 'day' ? ['07:00', '17:00'] : k === 'night' ? ['19:00', '05:00'] : clockOf(lastShift()).split('–');
    // Logged in the morning, a night shift is the one that just finished.
    if (till <= from && new Date().getHours() < 12 && dayKey(a) === todayKey()) a.setDate(a.getDate() - 1);
  }
  [$(sId).value, $(eId).value] = shiftOn(a, from, till);
  $(sId).dispatchEvent(new Event('input', { bubbles: true }));
}
$('logWhen').onclick = (e) => { const b = e.target.closest('[data-when]'); if (b) setWhen('start', 'end', b.dataset.when); };
$('bulkWhen').onclick = (e) => { const b = e.target.closest('[data-when]'); if (b) setWhen('bStart', 'bEnd', b.dataset.when); };

// ---------- the hours slider ----------
// Sets the finish by the number of hours after the start. It goes to 16 hours, or to 24 when the shift is already longer.
let sliding = false;
function showSlide(id, d) {
  const r = $(id), box = r.parentNode, most = sliding ? +r.max : d > 16 ? 24 : 16, at = (v) => (Math.min(most, Math.max(1, v)) - 1) / (most - 1);
  r.max = most; if (!sliding) r.value = d;
  box.style.setProperty('--at', at(d)); box.style.setProperty('--nine', at(NORMAL_HOURS));
  box.querySelector('.most').textContent = most + ' h'; r.setAttribute('aria-valuetext', fmtH(d));
}
[['lSlide', 'start', 'end'], ['bSlide', 'bStart', 'bEnd']].forEach(([id, s, e]) => {
  $(id).oninput = (ev) => {
    ev.stopPropagation(); sliding = true;
    const a = parseLocal($(s).value) || new Date(dayKey(new Date()) + 'T07:00');
    $(s).value = localInput(a); $(e).value = localInput(new Date(a.getTime() + $(id).value * 3600000));
    $(e).dispatchEvent(new Event('input', { bubbles: true }));
  };
  $(id).onchange = () => { sliding = false; RENDER[screen](); };
});

// ---------- the time wheel ----------
// Tapping Start or Finish opens it. Turn the hours and minutes, or type the time; only the clock changes, not the date.
const ROW_H = 46; // the height of one row, the same as in app.css
let clock = null; // { input, h, m } while it is open
// "7", "730", "0730" and "7:30" are all understood. Anything that is not a time gives null.
function readClock(t) {
  const s = t.trim(), parts = s.match(/^(\d{1,2})[:. ](\d{1,2})$/), n = s.replace(/\D/g, '');
  if (!parts && !/^\d{1,4}$/.test(s)) return null;
  const h = +(parts ? parts[1] : n.length < 3 ? n : n.slice(0, -2)), m = +(parts ? parts[2] : n.length < 3 ? 0 : n.slice(-2));
  return h < 24 && m < 60 ? { h, m } : null;
}
const wheelRows = (k) => { const step = k === 'h' ? 1 : 5, all = Array.from({ length: k === 'h' ? 24 : 12 }, (x, i) => i * step); if (!all.includes(clock[k])) all.push(clock[k]); return all.sort((a, b) => a - b); };
const wheelHtml = (k, name) => '<div class="wheel" data-wheel="' + k + '" tabindex="0" role="spinbutton" aria-label="' + name + '"' + (k === 'h' ? ' autofocus' : '') + '></div>';
function openClock(input) {
  const [s] = pairOf(input), d = parseLocal(input.value) || daysAgo(0), first = input === s;
  clock = { input, h: d.getHours(), m: d.getMinutes() };
  $('sheetBody').innerHTML = '<div class="clocktop"><h2 id="sheetTitle">' + (first ? 'Start time' : 'Finish time') + '</h2><label for="clockText">Type it<input type="text" id="clockText" inputmode="numeric" maxlength="5" autocomplete="off"></label></div>' +
    '<div class="wheels">' + wheelHtml('h', 'Hour') + '<b aria-hidden="true">:</b>' + wheelHtml('m', 'Minutes') + '</div><p class="err hide" id="clockErr" role="alert">That is not a time. Type it like 07:30.</p>' +
    '<div class="two"><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn" id="clockSet">Set time</button></div>';
  $('sheet').showModal();
  turnWheels(); showClock();
}
const wheels = () => [...document.querySelectorAll('#sheetBody [data-wheel]')];
// Puts both wheels on the chosen time.
function turnWheels() {
  wheels().forEach((w) => {
    const rows = wheelRows(w.dataset.wheel), key = rows.join();
    if (w.dataset.rows !== key) { w.dataset.rows = key; w.innerHTML = rows.map((n) => '<span data-n="' + n + '">' + pad(n) + '</span>').join(''); }
    w.scrollTop = rows.indexOf(clock[w.dataset.wheel]) * ROW_H;
  });
}
function showClock() {
  wheels().forEach((w) => { const v = clock[w.dataset.wheel]; w.setAttribute('aria-valuenow', v); w.querySelectorAll('span').forEach((x) => x.classList.toggle('on', +x.dataset.n === v)); });
  if (document.activeElement !== $('clockText')) $('clockText').value = pad(clock.h) + ':' + pad(clock.m);
  $('clockErr').classList.add('hide');
}
function setClock() {
  const t = readClock($('clockText').value);
  if (!t) { $('clockErr').classList.remove('hide'); shake($('clockErr')); buzz(30); return; }
  Object.assign(clock, t);
  const { input, h, m } = clock, [s, e] = pairOf(input), at = pad(h) + ':' + pad(m), own = input.closest('[data-own]');
  const from = input === s ? at : s.value.slice(11, 16), till = input === e ? at : e.value.slice(11, 16);
  [s.value, e.value] = own ? ownShift(from, till) : shiftOn(parseLocal(s.value) || new Date(), from, till);
  $('sheet').close();
  [s, e].forEach((i) => i.dispatchEvent(new Event('input', { bubbles: true })));
}
document.addEventListener('click', (e) => { const t = e.target.closest('button.tile'); if (t) openClock(t.querySelector('input')); });
$('sheetBody').addEventListener('scroll', (e) => {
  const w = e.target.closest && e.target.closest('[data-wheel]'); if (!w || !clock) return;
  const x = w.children[Math.max(0, Math.min(w.children.length - 1, Math.round(w.scrollTop / ROW_H)))], k = w.dataset.wheel;
  if (!x || +x.dataset.n === clock[k]) return;
  if (document.activeElement === $('clockText')) $('clockText').blur();
  clock[k] = +x.dataset.n; showClock();
}, true);
$('sheetBody').addEventListener('click', (e) => {
  if (e.target.id === 'clockSet') setClock();
  const x = e.target.closest('[data-wheel] span'); if (x) x.parentNode.scrollTo({ top: [...x.parentNode.children].indexOf(x) * ROW_H, behavior: 'smooth' });
});
$('sheetBody').addEventListener('input', (e) => { if (e.target.id !== 'clockText') return; const t = readClock(e.target.value); if (t) { Object.assign(clock, t); turnWheels(); showClock(); } });
$('sheetBody').addEventListener('focusin', (e) => { if (e.target.id === 'clockText') e.target.select(); });
$('sheetBody').addEventListener('keydown', (e) => {
  if (e.target.id === 'clockText' && e.key === 'Enter') { e.preventDefault(); setClock(); }
  const w = e.target.closest('[data-wheel]'), by = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!w || !by) return;
  e.preventDefault(); w.scrollTop = (Math.round(w.scrollTop / ROW_H) + by) * ROW_H;
});

// ---------- unfinished forms ----------
// What is typed is kept as it is typed, so a phone call or a closed app does not lose it.
const DRAFT_DAYS = 3;
const L_FIELDS = ['start', 'end', 'project', 'client', ...CATS.map((c) => c.k), 'ot', 'remarks'];
const draftNote = { log: null, bulk: null, upd: null }; // when the restored draft was last typed in
const valuesOf = (ids) => Object.fromEntries(ids.map((k) => [k, $(k).value]));
const DRAFTS = {
  log: {
    read: () => ({ sel, f: valuesOf(L_FIELDS) }),
    put: (d) => { if (d.sel && !emp(d.sel)) return; if (d.sel) pickEmp(d.sel); L_FIELDS.forEach((k) => { $(k).value = d.f[k] ?? ''; if (k === 'project') fillClients(); }); $('rc').textContent = $('remarks').value.length + ' / 500 characters'; }
  },
  bulk: {
    read: () => ({ picked: [...bulk.picked], own: bulk.own, extra: bulk.extra, project: $('bProject').value, client: $('bClient').value, group: { ...groupHours(), remarks: $('bRemarks').value } }),
    put: (d) => {
      if (!PRJ[d.project]) return;
      const extra = (d.extra || []).filter(emp), inCrew = (id) => extra.includes(id) || crewOf(d.project).some((e) => e.id === id);
      $('bProject').value = d.project; fillBulkClients(); if (PRJ[d.project].clients.includes(d.client)) $('bClient').value = d.client;
      bulk = { picked: new Set(d.picked.filter(inCrew)), own: Object.fromEntries(Object.entries(d.own).filter(([id]) => inCrew(id))), extra };
      setGroup(d.group);
    }
  },
  upd: {
    read: () => ({ shift: upd.shift, mdEdited, daysEdited, f: valuesOf(UF) }),
    put: (d) => { UF.forEach((k) => { $(k).value = d.f[k] ?? ''; }); upd.shift = d.shift; mdEdited = d.mdEdited; daysEdited = d.daysEdited; updTouched = true; }
  }
};
function setGroup(g) {
  $('bStart').value = g.start; $('bEnd').value = g.end;
  $('bHours').innerHTML = hoursHtml(g); $('bRemarks').value = g.remarks || ''; $('bRc').textContent = $('bRemarks').value.length + ' / 500 characters';
  alignOwn(); renderBulkList();
}
function saveDraft(kind) { if (!me) return; const all = load(K.drafts, {}); (all[me] = all[me] || {})[kind] = { at: new Date().toISOString(), ...DRAFTS[kind].read() }; save(K.drafts, all); }
function clearDraft(kind) { const all = load(K.drafts, {}); if (!all[me] || !all[me][kind]) return; delete all[me][kind]; save(K.drafts, all); }
function restoreDraft(kind) {
  const d = (load(K.drafts, {})[me] || {})[kind]; if (!d) return;
  if (Date.now() - new Date(d.at) > DRAFT_DAYS * 86400000) { clearDraft(kind); return; }
  DRAFTS[kind].put(d); draftNote[kind] = d.at;
  const all = load(K.drafts, {}); (all[me] = all[me] || {})[kind] = d; save(K.drafts, all); // filling the form in steps saved a half-empty draft over it
}
function startForms() { resetLog(); resetBulk(); resetUpd(); ['log', 'bulk', 'upd'].forEach(restoreDraft); }
function showDraftNote(kind) {
  const el = $(kind + 'Draft'); el.classList.toggle('hide', !draftNote[kind]);
  if (draftNote[kind]) el.innerHTML = '<span>You did not finish this one.</span><button type="button" class="link" data-fresh="' + kind + '">Start over</button>';
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-fresh]'); if (!b) return;
  const kind = b.dataset.fresh; startOver(kind);
  wizOpen(kind); RENDER[WIZ[kind].screen]();
});
function startOver(kind) { clearDraft(kind); if (kind === 'log') resetLog(); else if (kind === 'bulk') resetBulk(); else { resetUpd(); prefillUpd(); } }

// ---------- repeat the last crew ----------
// For each project this supervisor logged on their last working day: the people with no hours today.
function lastCrews() {
  const today = todayKey(), from = new Date(); from.setDate(from.getDate() - 14);
  const live = liveLogs(), day = (l) => dayKey(new Date(l.start)), done = new Set(live.filter((l) => day(l) === today).map((l) => l.empId));
  const before = live.filter((l) => l.by === me && day(l) < today && day(l) >= dayKey(from)), last = before.map(day).sort().pop();
  const groups = {};
  before.filter((l) => day(l) === last && !done.has(l.empId) && emp(l.empId) && PRJ[l.project]).forEach((l) => { (groups[l.project] = groups[l.project] || {})[l.empId] = l; });
  return Object.entries(groups).map(([project, people]) => ({ project, logs: Object.values(people) }));
}
function renderRepeat() {
  const crews = lastCrews(); $('repeat').classList.toggle('hide', !crews.length);
  if (!crews.length) return;
  $('repeat').innerHTML = crews.map((c) => '<button type="button" class="goto" data-repeat="' + esc(c.project) + '"><span><strong>Same crew as ' + fmtDay(new Date(c.logs[0].start)) + '</strong><span class="meta">' + plural(c.logs.length, 'person', 'people') + ', ' + esc(prjName(c.project) || c.project) + '</span></span>' + ARROW + '</button>').join('');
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
  bulk = { picked: new Set(shifted.map((x) => x.id)), own: Object.fromEntries(shifted.filter((x) => x.key !== top.key).map((x) => [x.id, x.v])), extra: shifted.map((x) => x.id).filter((id) => !crewOf(c.project).some((e) => e.id === id)) };
  setGroup(top.v);
  go('bulk');
};

// ---------- bulk log (one project, many employees) ----------
// bulk.picked: ticked employee ids. bulk.own: id -> that person's own times and hours, when they differ from the group.
// bulk.extra: people added by hand, such as a replacement, who are not on this project in the list.
const noCrew = () => ({ picked: new Set(), own: {}, extra: [] });
let bulk = noCrew();
const NO_HOURS = Object.fromEntries([...CATS.map((c) => c.k), 'ot'].map((k) => [k, '']));
const crewOf = (project) => project ? EMP.filter((e) => projectsOf(e).includes(project)) : [];
const bulkCrew = () => { const c = crewOf($('bProject').value); return c.concat(bulk.extra.map(emp).filter((e) => e && !c.includes(e))); };
// Every project, with the ones this supervisor logged most recently first.
function projectsByUse() {
  const recent = [...new Set(myLogs().sort((a, b) => b.at.localeCompare(a.at)).map((l) => l.project))].filter((p) => PRJ[p]);
  return [...new Set([...recent, ...Object.keys(PRJ)])];
}
function resetBulk() {
  draftNote.bulk = null; $('bFilter').value = '';
  bulk = noCrew();
  $('bProject').innerHTML = '<option value="">Select project</option>' + projectsByUse().map((p) => '<option value="' + esc(p) + '">' + esc(both(p, prjName(p))) + '</option>').join('');
  const s = new Date(); s.setHours(7, 0, 0, 0); const en = new Date(s); en.setHours(17, 0);
  $('bStart').value = localInput(s); $('bEnd').value = localInput(en);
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
  const wrongDay = a && dayProblem(a);
  const problems = d <= 0 ? [{ at: 'when', t: 'Check the start and finish times' }] : d > 24 ? [{ at: 'when', t: 'A shift must be under 24 hours' }] : wrongDay ? [{ at: 'when', t: wrongDay }] : splitProblems(d, split, ot), problem = problems.map((x) => x.t).join(' and ');
  return { a, b, d, split, ot, sum, problem, problems };
}
// One person's own times go with the group's date. On a night shift, someone who starts after midnight starts on the next day.
function ownShift(from, till) {
  const g = groupHours(), day = parseLocal(g.start) || new Date(), gs = g.start.slice(11, 16), ge = g.end.slice(11, 16);
  if (ge < gs && from < ge) day.setDate(day.getDate() + 1);
  return shiftOn(day, from, till);
}
function alignOwn() { Object.values(bulk.own).forEach((v) => { if (v.start && v.end) [v.start, v.end] = ownShift(v.start.slice(11, 16), v.end.slice(11, 16)); }); }
const personHours = (id) => hoursOf(bulk.own[id] || groupHours());
// An entry already on this phone that covers part of the same time, so nobody is logged twice.
function clashOf(id, h, logs, except) {
  return h.d > 0 ? logs.find((l) => l.empId === id && l.id !== except && new Date(l.start) < h.b && new Date(l.end) > h.a) : undefined;
}
const clashText = (l) => { const s = new Date(l.start); return 'Already logged ' + fmtDate(s) + ' ' + fmtT(s) + '–' + fmtT(new Date(l.end)) + ' on ' + l.project; };
const tileHtml = (v, k, label) => '<button type="button" class="tile"><small>' + label + '</small><b></b><em></em><input data-f="' + k + '" value="' + esc(v[k]) + '" type="hidden"></button>';
function ownHtml(id) {
  const v = bulk.own[id];
  return '<div class="own" data-own="' + esc(id) + '"><div class="span">' + tileHtml(v, 'start', 'Start') + tileHtml(v, 'end', 'Finish') + '</div>' + hoursHtml(v) +
    '<label>Note for this person<textarea data-f="remarks" maxlength="500" style="min-height:64px;margin-top:6px">' + esc(v.remarks) + '</textarea></label></div>';
}
// The project's crew, narrowed by the filter box. Ticked people always stay in view.
function visibleCrew() {
  const q = $('bFilter').value.trim().toLowerCase();
  return bulkCrew().filter((e) => !q || bulk.picked.has(e.id) || e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q));
}
$('bFilter').oninput = () => { renderBulkList(); renderBulk(); };
// Rebuilds the list. Only for ticking and opening rows: typing goes through renderBulk, which keeps the keyboard open.
function renderBulkList() {
  const p = $('bProject').value;
  $('bTools').classList.toggle('hide', !p);
  $('bFilter').classList.toggle('hide', bulkCrew().length <= 10);
  $('bList').innerHTML = !p ? '' : !visibleCrew().length ? emptyHtml('No one found', 'Tap the button below to add someone who is not on this project.') : visibleCrew().map((e) => {
    const on = bulk.picked.has(e.id), own = !!bulk.own[e.id];
    return '<div class="pick' + (on ? ' on' : '') + '" data-row="' + esc(e.id) + '"><div class="pickrow"><label><input type="checkbox" data-pick="' + esc(e.id) + '"' + (on ? ' checked' : '') + '><span class="grow"><strong>' + esc(e.name) + '</strong><small>' + [e.id, e.level, e.role, bulk.extra.includes(e.id) && 'Added by you'].filter(Boolean).map(esc).join(' · ') + '</small><small data-status></small></span></label>' +
      (on ? '<button type="button" class="link" data-adjust="' + esc(e.id) + '" aria-label="' + (own ? 'Use the same hours for ' : 'Different hours for ') + esc(e.name) + '">' + (own ? 'Same hours' : 'Different hours?') + '</button>' : '') + '</div>' + (on && own ? ownHtml(e.id) : '') + '</div>';
  }).join('');
}
// People are chosen before the time, so who is already logged only matters once the time question has been reached.
const timeAsked = () => WIZ.bulk.seen >= WIZ.bulk.steps.findIndex((x) => x.id === 'when');
const clashing = (logs) => [...bulk.picked].filter((id) => !bulk.own[id] && clashOf(id, personHours(id), logs));
function bulkProblems(logs) {
  const p = [], need = (at, t) => p.push({ at, t }), ids = [...bulk.picked];
  if (!$('bProject').value) need('project', 'Choose a project');
  else if (!$('bClient').value) need('project', 'Choose a client');
  if (!ids.length) need('who', 'Choose who worked');
  const g = hoursOf(groupHours());
  if (g.problem && (!ids.length || ids.some((id) => !bulk.own[id]) || (g.a && dayProblem(g.a)))) p.push(...g.problems);
  ids.forEach((id) => {
    const h = personHours(id);
    if (bulk.own[id] && h.problem) need('check', emp(id).name + ': ' + h.problem);
    else if (clashOf(id, h, logs)) need(bulk.own[id] ? 'check' : 'when', emp(id).name + ' is already logged for this time');
  });
  return p;
}
function renderBulk() {
  const logs = liveLogs(), n = bulk.picked.size, g = hoursOf(groupHours());
  $('bBy').textContent = WIZ.bulk.at ? prjName($('bProject').value) || $('bProject').value : '';
  $('bTimeErr').classList.toggle('hide', g.d > 0);
  $('bDur').textContent = g.d > 0 ? fmtH(g.d) : '–'; showSlide('bSlide', g.d);
  showBreakdown($('bHours'), g);
  pickRows('bProject', prjName); pickRows('bClient', cliName); $('bClientWrap').classList.toggle('hide', !$('bProject').value);
  showWhen('bStart', 'bEnd', 'bulkWhen'); showDraftNote('bulk');
  if ($('bProject').value) saveDraft('bulk'); else clearDraft('bulk');
  $('bCount').textContent = $('bProject').value ? n + ' of ' + bulkCrew().length : '';
  $('bNone').disabled = !n;
  document.querySelectorAll('#bList [data-row]').forEach((row) => {
    const id = row.dataset.row, h = personHours(id), clash = timeAsked() && clashOf(id, h, logs), st = row.querySelector('[data-status]'), box = row.querySelector('[data-own]');
    st.className = clash ? 'warn' : 'by';
    st.textContent = clash ? clashText(clash) : timeAsked() && bulk.picked.has(id) && h.d > 0 ? (bulk.own[id] ? 'Own hours, ' : '') + fmtT(h.a) + '–' + fmtT(h.b) + ', ' + fmtH(h.d) : '';
    if (box) showBreakdown(box, h);
  });
  paintTiles();
  const twice = clashing(logs), names = twice.map((id) => emp(id).name);
  $('bClash').classList.toggle('hide', !twice.length);
  $('bClash').innerHTML = !twice.length ? '' : '<strong>Already logged for this time:</strong><br>' + names.map(esc).join(', ') + '.' + (twice.length < n ? '<br><button type="button" class="btn ghost small" id="leaveOut">Leave ' + (twice.length === 1 ? esc(names[0]) : 'these ' + twice.length + ' people') + ' out</button>' : '<br>Choose another time.');
  const p = bulkProblems(logs);
  $('bCheck').innerHTML = '<p class="sumup"><strong>' + plural(n, 'person', 'people') + '</strong></p>' + ropeHtml({ v: 2, ...g.split, ot: g.ot }) + answerHtml('bulk', 'project', 'Project', prjName($('bProject').value) || $('bProject').value || 'Not chosen') + answerHtml('bulk', 'who', 'People', plural(n, 'person', 'people')) + answerHtml('bulk', 'when', 'Time', g.a && g.b ? spanText(g.a, g.b) : 'Not set') + answerHtml('bulk', 'work', 'Work', workText(g.split)) + answerHtml('bulk', 'ot', 'Overtime', g.ot && g.a && g.b ? otText({ start: g.a, end: g.b, ot: g.ot }) : 'No');
  $('submitBulk').textContent = n ? 'Submit for ' + plural(n, 'person', 'people') : 'Submit hours';
  wizPaint('bulk', p);
}
$('bProject').onchange = () => { bulk = noCrew(); openPick.bClient = false; fillBulkClients(); renderBulkList(); renderBulk(); };
$('bClient').onchange = renderBulk;
$('bAll').onclick = () => {
  const logs = liveLogs(); let skipped = 0;
  visibleCrew().forEach((e) => { if (bulk.picked.has(e.id)) return; if (timeAsked() && clashOf(e.id, personHours(e.id), logs)) skipped++; else bulk.picked.add(e.id); });
  if (skipped) toast(skipped + (skipped === 1 ? ' person is' : ' people are') + ' already logged for this time.');
  renderBulkList(); renderBulk();
};
$('bClash').onclick = (e) => { if (e.target.id !== 'leaveOut') return; clashing(liveLogs()).forEach((id) => bulk.picked.delete(id)); renderBulkList(); renderBulk(); };
$('bNone').onclick = () => { bulk = { ...noCrew(), extra: bulk.extra }; renderBulkList(); renderBulk(); };
// Someone who came in place of another worker: anyone in the company list who is not already shown.
function showOthers() {
  const q = $('addFind').value.trim().toLowerCase(), here = new Set(bulkCrew().map((e) => e.id)), MAX = 40;
  const all = EMP.filter((e) => !here.has(e.id) && (!q || e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q))).sort((a, b) => a.name.localeCompare(b.name));
  $('addList').innerHTML = all.slice(0, MAX).map((e) => '<button type="button" data-add="' + esc(e.id) + '"><span class="grow"><strong>' + esc(e.name) + '</strong><small>' + esc(e.id) + ' · ' + esc(e.role) + '</small></span>' + levelTag(e) + '</button>').join('') + (all.length > MAX ? '<p class="hint">Type a name to see more people.</p>' : '') || emptyHtml('No one found', 'Check the spelling. If they are new, ask the office to add them to the list.');
}
$('bAdd').onclick = () => {
  $('sheetBody').innerHTML = '<h2 id="sheetTitle" tabindex="-1" autofocus>Who else came?</h2><input type="text" id="addFind" class="search" placeholder="Type a name or ID" aria-label="Employee name or ID" autocomplete="off"><div class="results addlist" id="addList"></div><button type="button" class="btn ghost" data-close>Cancel</button>';
  $('addFind').oninput = showOthers; showOthers(); $('sheet').showModal();
};
$('sheetBody').addEventListener('click', (e) => {
  const b = e.target.closest('[data-add]'); if (!b) return;
  const id = b.dataset.add; bulk.extra.push(id); bulk.picked.add(id);
  $('sheet').close(); renderBulkList(); renderBulk(); toast(emp(id).name + ' added.');
  const row = document.querySelector('#bList [data-pick="' + CSS.escape(id) + '"]'); row.focus({ preventScroll: true }); row.scrollIntoView({ block: 'center' });
});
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
['bStart', 'bEnd'].forEach((k) => $(k).oninput = () => { alignOwn(); if (Object.keys(bulk.own).length) renderBulkList(); renderBulk(); });
$('bHours').addEventListener('input', renderBulk);
$('bRemarks').oninput = () => { $('bRc').textContent = $('bRemarks').value.length + ' / 500 characters'; renderBulk(); };
$('bulkForm').onsubmit = (e) => {
  e.preventDefault();
  const logs = liveLogs(), p = bulkProblems(logs);
  if (p.length) { $('bulkErr').textContent = listText(p); $('bulkErr').classList.remove('hide'); return; }
  const project = $('bProject').value, client = $('bClient').value, now = new Date(), shared = $('bRemarks').value.trim();
  // One ordinary entry per person, so records, totals and the export treat them like any other entry.
  const added = [...bulk.picked].map((id) => {
    const h = personHours(id), own = bulk.own[id];
    return { v: 2, id: newId('L'), empId: id, project, client, by: me, start: h.a.toISOString(), end: h.b.toISOString(), ...h.split, ot: h.ot, remarks: ((own && own.remarks.trim()) || shared).slice(0, 500), at: now.toISOString() };
  });
  if (!save(K.logs, allLogs().concat(added))) return;
  $('t-bulkok').textContent = 'Hours logged for ' + added.length + (added.length === 1 ? ' person' : ' people');
  $('bulkOkText').textContent = both(project, prjName(project)) + ' · ' + both(client, cliName(client));
  $('bulkOkList').innerHTML = added.map((l) => entryHtml(l)).join('');
  buzz(30);
  clearDraft('bulk'); resetBulk();
  go('bulkok');
};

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
function chipsHtml(key, opts) { return opts.map((o) => '<button type="button" data-k="' + key + '" data-v="' + esc(o) + '" aria-pressed="' + (upd[key] === o) + '">' + (o === 'Day' ? SUN : MOON) + esc(o) + '</button>').join(''); }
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
  if (!$('uDate').value) need('day', 'Choose the date');
  if (!upd.shift) need('day', 'Choose day or night');
  if (!$('uSite').value.trim()) need('site', 'Type the site name');
  if (!$('uJob').value.trim()) need('site', 'Type the job number');
  if (!crew()) need('crew', 'Add at least one person');
  if (!$('uProgress').value.trim()) need('done', 'Write what was done today');
  if ($('uDate').value > todayKey()) need('day', 'The date can\'t be after today');
  if (sameReport()) need('site', 'This job is already saved for this shift. Open Earlier updates to change it');
  return p;
}
function renderUpd() {
  paintTiles();
  $('uBy').textContent = WIZ.upd.at ? $('uSite').value.trim() : '';
  $('shift').innerHTML = chipsHtml('shift', ['Day', 'Night']);
  $('crewTotal').textContent = two(crew());
  const n = $('uPhotos').files.length; $('photoNote').textContent = (n ? n + ' photo' + (n > 1 ? 's' : '') + ' selected. ' : '') + 'Photos are not kept in the app. Send them after you save.';
  const p = updProblems();
  const lc = loggedCrew(), any = lc.L3 + lc.L2 + lc.L1;
  $('crewFromLogs').classList.toggle('hide', !any);
  $('crewFromLogs').textContent = 'Use today\'s logged crew (' + plural(any, 'person', 'people') + ')';
  $('t-update').textContent = updEditing ? 'Change update' : 'Site update';
  showDraftNote('upd');
  if (updTouched && !updEditing) saveDraft('upd');
  $('sendUpd').textContent = updEditing ? 'Save change' : 'Save and send'; wizPaint('upd', p);
  const ups = load(K.upd, []).filter((u) => u.v === 2 && u.by === me).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)).slice(0, allReports ? undefined : 5);
  $('moreUpd').classList.toggle('hide', allReports || load(K.upd, []).filter((u) => u.v === 2 && u.by === me).length <= 5);
  $('recentUpd').innerHTML = ups.length ? ups.map((u) => '<div class="entry" style="padding:14px 0"><div class="line"><span class="grow"><strong>' + esc(u.site) + '</strong><span class="meta">' + esc(dmy(u.date)) + ', ' + esc(u.shift) + ' · Job ' + esc(u.job) + ' · Crew ' + u.crew + (u.sample ? ' · sample' : '') + '</span></span></div><p style="margin-top:6px">' + esc(u.progress) + '</p><div class="acts"><button type="button" class="btn ghost small" data-rep="open" data-id="' + esc(u.id) + '">Open</button><button type="button" class="btn ghost small" data-rep="edit" data-id="' + esc(u.id) + '">Change</button></div></div>').join('') : emptyHtml('No site updates yet', 'The ones you save show up here.');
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
  if (p.length) { $('updErr').textContent = listText(p); $('updErr').classList.remove('hide'); return; }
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
    '<div><span>Total</span><span>' + fmtH(t.total) + '</span></div><div><span>Of which OT</span><span>' + fmtH(t.ot) + '</span></div><div><span>Normal OT</span><span>' + fmtH(t.ot - t.otNight) + '</span></div><div><span>Night OT</span><span>' + fmtH(t.otNight) + '</span></div>';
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
  $('recAsks').classList.toggle('hide', !requests().some((r) => r.by === me));
  $('sendHint').textContent = n ? plural(n, 'record') + ' to send.' : 'Everything has been sent.';
  if (!mine.length) { $('recList').innerHTML = emptyHtml('No hours logged yet', 'Entries you submit show up here, ready to check and send.'); $('removed').classList.add('hide'); return; }
  const q = $('recSearch').value.trim().toLowerCase();
  const hit = (l) => monthOf(l.start) === month && (!q || [l.empId, emp(l.empId) && emp(l.empId).name, l.project, prjName(l.project), l.client, l.remarks].some((x) => String(x || '').toLowerCase().includes(q)));
  const g = GROUPS[groupBy], groups = groupRows(live.filter(hit), g.key); if (g.newestFirst) groups.reverse();
  $('recList').innerHTML = groups.map(([k, rows]) => '<section class="group"><h3>' + esc(g.title(k)) + '</h3><p class="hint">' + plural(rows.length, 'entry', 'entries') + ' · ' + fmtH(categoryTotals(rows).total) + (groupBy === 'day' ? '' : '<br>' + esc(totalsText(rows))) + '</p>' + rows.map((l) => entryHtml(l, true, '', groupBy === 'emp')).join('') + '</section>').join('') || (q ? emptyHtml('Nothing matches "' + esc(q) + '"', 'Only ' + periodLabel(month) + ' is searched. Try another month, or a shorter word.') : emptyHtml('Nothing in ' + periodLabel(month), 'Entries for this month were removed.'));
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
const PHONE = '<svg class="pic" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h14v26H9zM14 25h4"/></svg>';
function renderLook() {
  const look = getLook();
  $('lookMode').innerHTML = [['light', SUN, 'Light'], ['dark', MOON, 'Dark'], ['auto', PHONE, 'Same as phone']].map(([v, p, t]) => '<button type="button" data-look="mode" data-v="' + v + '" aria-pressed="' + (look.mode === v) + '">' + p + t + '</button>').join('');
  $('lookColour').innerHTML = Object.entries(COLOURS).map(([v, [t, c]]) => '<button type="button" data-look="colour" data-v="' + v + '" aria-pressed="' + (look.colour === v) + '"><i style="background:' + c + '"></i>' + t + '</button>').join('');
}
$('lookRow').onclick = (e) => { const b = e.target.closest('[data-look]'); if (!b) return; if (save(K.look, { ...getLook(), [b.dataset.look]: b.dataset.v })) { applyLook(); renderLook(); $('lookRow').querySelector('[data-v=' + b.dataset.v + ']').focus({ preventScroll: true }); } };
function renderSetup() {
  renderLook();
  const own = load(K.lists, null);
  $('setupBack').classList.toggle('hide', !!me); $('setupHead').classList.toggle('formhead', !me);
  if (me) { $('sWho').textContent = SUP[me].name; $('sSub').textContent = me + ' · ' + (isAdmin() ? 'Admin' : SUP[me].site); }
  $('listNow').textContent = (own ? 'Your lists, loaded ' + stamp(own.at) + ': ' : 'Sample lists: ') + plural(EMP.length, 'employee') + ', ' + plural(Object.keys(PRJ).length, 'project') + ', ' + peopleText(SUP) + '.';
  $('dropLists').classList.toggle('hide', !own || !me);
  $('authNow').textContent = authOn() ? 'On' : 'Off';
  document.querySelectorAll('[data-signed]').forEach((el) => el.classList.toggle('hide', !me || (el.dataset.signed === 'crew' && isAdmin())));
}
const peopleText = (sup) => { const all = Object.values(sup), n = all.filter((x) => x.admin).length; return plural(all.length - n, 'supervisor') + ', ' + (n ? plural(n, 'admin') : 'no admin'); };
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
      if (kind === 'sup') { (out.sup = out.sup || {})[key] = { name: v('name'), site: v('site'), ...(/^(admin|approver)/i.test(v('role')) ? { admin: true } : {}) }; return; }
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
  const own = load(K.lists, null), test = Object.keys(TEST_LOGINS);
  // Anyone can read the test passwords, so the test logins and what they typed never mix with real names.
  if (!own && test.includes(me)) throw new Error('This is a test login. Sign out and sign in with your own ID first, then load the company lists.');
  // A list this file leaves out stays as it was, except that sample employees never mix with real projects.
  const next = { at: new Date().toISOString(), sup: { ...(out.sup || (own ? SUP : Object.fromEntries(Object.entries(SUP).filter(([id]) => !test.includes(id))))) }, emp: out.emp || EMP, prj: out.prj || PRJ, cli: out.cli || CLI };
  if (me && !next.sup[me]) next.sup[me] = SUP[me]; // never lock out the person signed in
  if (!own && !(out.emp && out.prj) && (out.emp || out.prj)) throw new Error('Nothing was loaded. The first time, put employees and projects in one Excel file, each on its own sheet.');
  const lost = [...new Set(next.emp.flatMap((e) => e.projects).filter((p) => !next.prj[p]))];
  if (lost.length) throw new Error('Nothing was loaded. Employees are assigned to projects that are not in the project list: ' + lost.slice(0, 5).join(', ') + (lost.length > 5 ? ' and ' + (lost.length - 5) + ' more' : '') + '.');
  if (!save(K.lists, next)) return;
  const real = (x) => !x.sample && (own || !test.includes(x.by)), kept = allLogs().filter(real);
  save(K.logs, kept); save(K.upd, load(K.upd, []).filter(real)); save(K.asks, requests().filter((r) => kept.some((l) => l.id === r.logId)));
  if (!own) [K.pw, K.auth, K.drafts, K.sent].forEach((k) => { const all = load(k, null); if (all) { test.forEach((id) => delete all[id]); save(k, all); } });
  useLists(); if (me) startForms(); renderSetup(); setLoginHelp();
  setupMsg('Loaded ' + kinds.map((k) => k === 'sup' ? peopleText(out.sup) : (k === 'emp' ? out.emp.length : Object.keys(out[k]).length) + ' ' + LIST_NAMES[k]).join(', ') + '.' + (anyAdmin() ? '' : ' Nobody can approve changes yet: write Admin in the Role column for at least one person on the Supervisors sheet.'), true);
}
async function fromInput(input, fn) { const f = input.files[0]; input.value = ''; if (!f) return; try { if (f.size > 20 * 1024 * 1024) throw new Error('This file is too large.'); await fn(f); } catch (e) { setupMsg(e.message || 'This file could not be read.'); } }
$('listFile').onchange = () => fromInput($('listFile'), loadLists);
$('pickLists').onclick = () => $('listFile').click();
$('template').onclick = () => {
  const { sup, emp, prj, cli } = load(K.lists, null) || DEMO_FEW;
  return giveFile(new File([makeXlsx([
  { name: 'Employees', rows: [['Employee ID', 'Name', 'Designation', 'Department', 'IRATA level', 'Shift', 'Pay type', 'Projects'], ...emp.map((e) => [e.id, e.name, e.role, e.dept, e.level, e.shift, e.pay, e.projects.join(', ')])] },
  { name: 'Projects', rows: [['Project number', 'Project name', 'Client number', 'Client name'], ...Object.entries(prj).flatMap(([p, x]) => x.clients.map((c) => [p, x.name, c, cli[c] || '']))] },
  { name: 'Supervisors', rows: [['Supervisor ID', 'Name', 'Site', 'Role'], ...Object.entries(sup).map(([id, x]) => [id, x.name, x.site, x.admin ? 'Admin' : 'Supervisor'])] }
])], 'anchorlog-lists.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'AnchorLog lists');
};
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
  const st = throttleOf(me), rec = recordOf(me);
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
function clearPass() { ['oldPw', 'newPw', 'newPw2'].forEach((k) => { $(k).value = ''; $(k).type = 'password'; }); $('passCode').value = ''; passCode = null; $('passShow').checked = false; $('passErr').classList.add('hide'); }
function passProblems() {
  const p = [], now = $('oldPw').value, next = $('newPw').value;
  if (!now) p.push({ at: 'old', t: 'Type your password' });
  if (authOn() && ![6, 10].includes($('passCode').value.replace(/\D/g, '').length)) p.push({ at: 'code', t: 'Type all 6 numbers' });
  if (next.length < 10) p.push({ at: 'new', t: next ? plural(10 - next.length, 'more letter or number', 'more letters or numbers') : 'Type a new password' });
  else if (next === now) p.push({ at: 'new', t: 'This is your old password. Choose a different one' });
  if (!$('newPw2').value) p.push({ at: 'again', t: 'Type it one more time' }); else if ($('newPw2').value !== next) p.push({ at: 'again', t: 'The two passwords are not the same' });
  return p;
}
// A code works only once and every check runs again at the end, so the accepted one is remembered.
async function checkPassCode() {
  if (!authOn()) return;
  const pw = $('oldPw').value, typed = $('passCode').value;
  if (!passCode || passCode.pw !== pw || passCode.typed !== typed) passCode = { pw, typed, code: await confirmCode(me, pw, typed) };
}
function renderPass() { const st = WIZ.pass.steps[WIZ.pass.at]; $('passUser').value = me; $('pBy').textContent = st.by || ''; wizPaint('pass', passProblems()); }
WIZ.pass.fail = (e) => { $('passErr').textContent = e.message; $('passErr').classList.remove('hide'); shake($('passErr')); buzz(40); };
$('passForm').addEventListener('input', () => { $('passErr').classList.add('hide'); renderPass(); });
$('passShow').onchange = () => ['oldPw', 'newPw', 'newPw2'].forEach((k) => { $(k).type = $('passShow').checked ? 'text' : 'password'; });
$('passForm').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.type !== 'checkbox' && WIZ.pass.at < lastStep(WIZ.pass)) { e.preventDefault(); wizNext('pass'); } });
$('passForm').onsubmit = async (e) => {
  e.preventDefault(); if (passProblems().length || WIZ.pass.busy) return;
  WIZ.pass.busy = true;
  try { // every check runs again, so no step can be jumped over
    for (const st of WIZ.pass.steps) if (st.check) await st.check();
    const code = authOn() ? passCode.code : null;
    if (!await changePassword($('newPw').value, code)) return;
    $('passokText').textContent = 'Use the new password next time you sign in.' + (code && code.backup ? ' ' + BACKUP_USED : '');
    go('passok');
  } catch (err) { WIZ.pass.fail(err); } finally { WIZ.pass.busy = false; }
};
// ---------- authenticator app ----------
// Asked for at every sign-in and password change. Johann chose the supervisor's own phone for the authenticator app,
// so whoever holds that phone unlocked may be able to read the code too, unless the app has its own lock.
// This is a check made by this phone. Someone who can edit the browser's storage can still get round it;
// only the office server can close that gap.
const authOn = (id = me) => !!load(K.auth, {})[id];
function saveAuth(id, rec) { const all = load(K.auth, {}); if (rec) all[id] = rec; else delete all[id]; return save(K.auth, all); }
const WRONG_CODE = 'Those numbers are wrong or too old. Type the ones showing now. If it keeps failing, check that your phone shows the right time.';
const BACKUP_USED = 'Your backup number is used up and the authenticator is off. Turn it on again in Settings.';
// Checks the 6 numbers, or the 10-digit backup number. pw must already be confirmed, because it unlocks the key.
// Wrong codes are counted apart from wrong passwords, so typing the right password does not reset them.
async function confirmCode(id, pw, typed) {
  const code = typed.replace(/\D/g, ''), who = id + ' code', st = throttleOf(who), rec = load(K.auth, {})[id];
  if (st.until > Date.now()) throw new Error(lockText(st.until - Date.now()));
  if (code.length !== Authenticator.DIGITS && code.length !== Authenticator.BACKUP_DIGITS) throw new Error('Type all 6 numbers from your authenticator app.');
  const keys = await Authenticator.open(rec, pw), backup = code === keys.backup;
  const step = backup ? 0 : await Authenticator.check(keys.secret, code, rec.last);
  if (!backup && !step) { recordFail(who); throw new Error(WRONG_CODE); }
  clearFails(who);
  if (step) saveAuth(id, { ...rec, last: step });
  return { keys, backup };
}
// One thing to do per step. Turning it off uses the first and the code step only.
const AUTH_STEPS = {
  password: { q: 'Type your password', html: () => '<input type="password" id="auPw" aria-label="Your password" autocomplete="current-password">', button: 'Next' },
  copy: { q: 'Copy this key', by: 'It joins AnchorLog to your authenticator app.', html: () => '<span class="digits key">' + au.keys.secret.replace(/(.{4})(?=.)/g, '$1 ') + '</span><button type="button" class="btn ghost" id="auCopy">Copy the key</button><details class="note gap"><summary>Use a different phone</summary><p>Scan this picture with the authenticator app on that phone.</p><div class="qr">' + Authenticator.qrSvg(Authenticator.link(au.keys.secret, me)) + '</div></details>', button: 'Next' },
  add: { q: 'Paste it in the app', by: 'Use Google Authenticator or Microsoft Authenticator.', html: () => '<ol class="todo"><li>Open the authenticator app</li><li>Tap +</li><li>Choose to type a key</li><li>Type AnchorLog as the name</li><li>Paste the key</li></ol><p class="gap"><a class="link" href="' + esc(Authenticator.link(au.keys.secret, me)) + '">Or let this phone do it</a></p>', button: 'I did it' },
  code: { q: 'Type the 6 numbers', by: 'The app shows them next to AnchorLog.', html: () => '<input type="text" class="code" id="auCode" aria-label="6 numbers from your authenticator app" inputmode="numeric" autocomplete="one-time-code" maxlength="12">' + (authOn() ? '<p class="hint gap">App gone? Type your 10-digit backup number.</p>' : ''), button: 'Next' },
  backup: { q: 'Write this on paper', by: 'You need it if you lose the app. Without it you cannot sign in.', html: () => '<div class="digits">' + au.keys.backup.replace(/^(.{5})/, '$1 ') + '</div><p>This number works one time. Do not keep it on this phone.</p>', button: 'I wrote it down' },
  on: { q: 'It is on', by: 'You now need 6 numbers from the app to sign in and to change your password.', html: () => '', button: 'Done' },
  off: { q: 'It is off', by: 'You now need only your password.', html: () => '', button: 'Done' }
};
const authLast = () => au.at === au.flow.length - 1;
function startAuth() { au = { on: authOn(), flow: authOn() ? ['password', 'code', 'off'] : ['password', 'copy', 'add', 'code', 'backup', 'on'], at: 0 }; drawAuth(); }
function drawAuth(cls = '') {
  const s = AUTH_STEPS[au.flow[au.at]], f = $('authForm');
  $('auSteps').innerHTML = au.flow.slice(0, -1).map((x, i) => '<i' + (i <= au.at ? ' class="on"' : '') + '></i>').join('');
  $('auTitle').textContent = au.on && !au.at ? 'Type your password to turn it off' : s.q; $('auBy').textContent = s.by || '';
  f.innerHTML = '<section>' + s.html() + '</section><div class="err hide" id="auMsg" role="alert"></div><div class="action"><button class="btn" type="submit">' + s.button + '</button></div>';
  f.className = cls; window.scrollTo(0, 0); ($('auPw') || $('auCode') || $('auTitle')).focus();
}
function authBack() { if (!au || !au.at || authLast()) go('setup'); else { au.at--; drawAuth('bwd'); } }
$('auBack').onclick = authBack;
$('authForm').onclick = async (e) => {
  if (e.target.id !== 'auCopy') return;
  try { await navigator.clipboard.writeText(au.keys.secret); toast('Key copied.'); } catch (err) { toast('Could not copy. Press and hold the key instead.'); }
};
$('authForm').onsubmit = async (e) => {
  e.preventDefault();
  const mine = au, name = au.flow[au.at], btn = $('authForm').querySelector('[type=submit]');
  if (btn.disabled) return;
  if (authLast()) { go('setup'); return; }
  btn.disabled = true;
  try {
    // Going back and forward keeps the same key, so the one already in the authenticator app still fits.
    if (name === 'password') { const pw = $('auPw').value; await confirmPw(pw); mine.pw = pw; if (!mine.on && !mine.keys) mine.keys = Authenticator.newKeys(); }
    if (name === 'code' && mine.on) { await confirmCode(me, mine.pw, $('auCode').value); if (au !== mine || !saveAuth(me, null)) return; }
    else if (name === 'code') {
      mine.last = await Authenticator.check(mine.keys.secret, $('auCode').value.replace(/\D/g, ''));
      if (!mine.last) throw new Error(WRONG_CODE);
    }
    if (name === 'backup') { // turned on only now, so nobody is left without the backup number
      const rec = { ...(await Authenticator.seal(mine.keys, mine.pw)), last: mine.last };
      if (au !== mine || !saveAuth(me, rec)) return;
    }
    if (au !== mine) return; // left the screen meanwhile
    deeper(); mine.at++; drawAuth('fwd');
  } catch (err) { if (au === mine) { const m = $('auMsg'); m.textContent = err.message || 'That did not work. Please try again.'; m.classList.remove('hide'); shake(m); buzz(40); } }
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
function offerUpdate(worker) { $('update').classList.remove('hide'); $('doUpdate').onclick = () => { 
  $('doUpdate').disabled = true; startUpdateScreen(); setTimeout(() => worker.postMessage('update'), 500); // so the screen is seen before the reload
  // The new version normally takes over within a second and reloads the page. If it can't, give the app back.
  setTimeout(() => { endUpdateScreen(); $('doUpdate').disabled = false; toast('The update did not finish. Please try again.'); }, 9000);
}; }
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
  $('demoHelp').classList.toggle('hide', own); $('testLogins').classList.toggle('hide', own);
  $('firstLists').classList.toggle('hide', own || Object.keys(load(K.pw, {})).length > 0);
}
setMode(Object.keys(load(K.pw, {})).length ? 'signin' : 'create'); setLoginHelp();
let saved = null; try { saved = JSON.parse(localStorage.getItem(K.sess) || sessionStorage.getItem(K.sess) || 'null'); } catch (e) {}
if (saved && SUP[saved.id] && saved.exp > Date.now()) { me = saved.id; startForms(); go('home'); } else { try { localStorage.removeItem(K.sess); sessionStorage.removeItem(K.sess); } catch (e) {} resetLog(); resetBulk(); resetUpd(); go('login'); }
// Ask the phone not to clear saved entries when it runs low on space.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
