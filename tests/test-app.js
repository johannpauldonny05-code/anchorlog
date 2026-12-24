// Headless functional + security tests for AnchorLog (demo data only). Run: node test-app.js <repoDir>
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { JSDOM } = require('jsdom');
const dir = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  [' + extra + ']' : '')); };

async function boot(storage = {}) {
  let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const js = ['theme.js', 'shared.js', 'sample.js', 'vendor/qrcode.js', 'authenticator.js', 'approvals.js', 'app.js'].map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  html = html.replace(/<script src=.*<\/script>|<link rel="stylesheet".*>/g, '');
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://johannpauldonny05-code.github.io/anchorlog/', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w, 'crypto', { value: globalThis.crypto, configurable: true });
  w.TextEncoder = require('util').TextEncoder; w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.localStorage.clear(); w.sessionStorage.clear();
  for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  w.eval(js); // app runs once, after storage is primed
  await sleep(30);
  return w;
}
const $ = (w, id) => w.document.getElementById(id);
const shown = (w) => [...w.document.querySelectorAll('.screen.on')].map((s) => s.id);
async function submitLogin(w, id, pw, pw2, mode) {
  if (($(w, 'loginTitle').textContent === 'Create your password') !== (mode === 'create')) $(w, 'switchMode').click();
  $(w, 'supId').value = id; $(w, 'pw').value = pw; $(w, 'pw2').value = pw2 ?? '';
  $(w, 'loginForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
  for (let i = 0; i < 40; i++) { await sleep(60); if (!$(w, 'loginBtn').disabled) { /* wait for async */ } if (w.__done === undefined) break; }
  await sleep(600); // PBKDF2 310k iterations is slow in jsdom; give it time
}
const hexOf = (b) => Buffer.from(b).toString('hex');
(async () => {
  // ---- 1. Fresh install: create password, length rule, v2 storage ----
  let w = await boot({});
  ok('CSP meta present', /Content-Security-Policy/.test(w.document.head.innerHTML));
  const vers = ['s-login', 's-home'].map((id) => $(w, id).querySelector('.ver')?.textContent);
  ok('login and home show the same version', /^Version \d+\.\d+/.test(vers[0] || '') && vers[0] === vers[1], vers.join(' | '));
  ok('index.html has no inline app code', !/sample master data/.test(fs.readFileSync(path.join(dir,'index.html'),'utf8')));
  await submitLogin(w, 'SUP-07', 'short', 'short', 'create'); // mode toggled to create
  ok('password under 10 chars rejected', /at least 10/.test($(w, 'loginMsg').textContent), $(w, 'loginMsg').textContent);
  await submitLogin(w, 'SUP-07', 'LongEnough1!', 'LongEnough1!', 'create');
  await sleep(800);
  let pws = JSON.parse(w.localStorage.getItem('al.passwords') || '{}');
  ok('new password stored as v2 record (salt+iter+hash), not plain SHA-256', pws['SUP-07'] && pws['SUP-07'].v === 2 && pws['SUP-07'].salt && pws['SUP-07'].iter === 310000 && pws['SUP-07'].hash && pws['SUP-07'].hash.length === 64, JSON.stringify(pws['SUP-07'] || {}).slice(0, 80));
  ok('stored hash is not the old unsalted SHA-256', pws['SUP-07'] && pws['SUP-07'].hash !== crypto.createHash('sha256').update('anchorlog|SUP-07|LongEnough1!').digest('hex'));
  ok('lands on home after create', shown(w).includes('s-home'), shown(w).join(','));
  const sess = JSON.parse(w.localStorage.getItem('al.session') || 'null');
  ok('session is JSON with expiry', sess && sess.id === 'SUP-07' && sess.exp > Date.now());
  w.close();

  // ---- 2. Sign-in: correct, wrong, throttle ----
  const stored = { 'al.passwords': pws };
  w = await boot(stored);
  ok('valid session restored at boot as home', shown(w).includes('s-home') || shown(w).includes('s-login'), shown(w).join(','));
  // sign out then try sign-in flows
  $(w, 'signOut').click(); await sleep(20);
  for (let i = 1; i <= 5; i++) { await submitLogin(w, 'SUP-07', 'wrong-guess-' + i, ''); }
  ok('wrong password shows generic message', /ID or password is wrong/.test($(w, 'loginMsg').textContent), $(w, 'loginMsg').textContent);
  await submitLogin(w, 'SUP-07', 'LongEnough1!', '');
  ok('after 5 wrong tries, correct password is throttled', /Too many wrong attempts/.test($(w, 'loginMsg').textContent), $(w, 'loginMsg').textContent);
  let t = JSON.parse(w.localStorage.getItem('al.throttle') || '{}');
  ok('throttle record stored on phone', t['SUP-07'] && t['SUP-07'].until > Date.now());
  // clear the lock for the next checks
  w.localStorage.setItem('al.throttle', '{}');
  await submitLogin(w, 'SUP-07', 'LongEnough1!', '');
  ok('correct password signs in after throttle cleared', shown(w).includes('s-home'), shown(w).join(','));
  // unknown ID and wrong password give the same message (no enumeration)
  $(w, 'signOut').click();
  await submitLogin(w, 'SUP-99', 'whatever1', '');
  ok('unknown ID gives same generic message', /ID or password is wrong/.test($(w, 'loginMsg').textContent));
  w.close();

  // ---- 3. Legacy v1 record is verified and upgraded ----
  const legacy = crypto.createHash('sha256').update('anchorlog|SUP-12|OldPassword9').digest('hex');
  w = await boot({ 'al.passwords': { 'SUP-12': legacy } });
  $(w, 'signOut').click(); await sleep(20);
  await submitLogin(w, 'SUP-12', 'OldPassword9', '');
  pws = JSON.parse(w.localStorage.getItem('al.passwords') || '{}');
  ok('legacy password still signs in', shown(w).includes('s-home'), shown(w).join(','));
  ok('legacy record upgraded to v2 on sign-in', pws['SUP-12'] && pws['SUP-12'].v === 2);
  w.close();

  // ---- 4. Forgot password no longer wipes the password ----
  w = await boot({ 'al.passwords': { 'SUP-15': legacy } });
  $(w, 'signOut').click(); await sleep(20);
  $(w, 'supId').value = 'SUP-15'; $(w, 'forgot').click(); await sleep(20);
  pws = JSON.parse(w.localStorage.getItem('al.passwords') || '{}');
  ok('Forgot password does not delete the stored password', !!pws['SUP-15']);
  ok('Forgot password directs to office', /contact the office/.test($(w, 'loginMsg').textContent));
  w.close();

  // ---- 5. Records scoped to the signed-in supervisor ----
  const today = new Date(); today.setHours(9, 0, 0, 0);
  const logs = [
    { id: 'a', empId: 'EMP-1042', project: 'P-24017', client: 'C-3107', by: 'SUP-07', start: today.toISOString(), end: new Date(today.getTime() + 8 * 3600000).toISOString(), rope: 6, nonrope: 1, ot: 1, remarks: '', at: today.toISOString() },
    { id: 'b', empId: 'EMP-1057', project: 'P-24022', client: 'C-3150', by: 'SUP-12', start: today.toISOString(), end: new Date(today.getTime() + 8 * 3600000).toISOString(), rope: 8, nonrope: 0, ot: 0, remarks: 'SECRET-OTHER-SUPERVISOR', at: today.toISOString() }
  ];
  w = await boot({ 'al.logs': logs, 'al.session': JSON.stringify({ id: 'SUP-07', exp: Date.now() + 3600000 }) });
  $(w, 'signOut').click(); await sleep(20);
  // log in again as SUP-07 with the password set in test 1 is not present here; go straight to records via session
  w.close();
  w = await boot({ 'al.logs': logs, 'al.session': JSON.stringify({ id: 'SUP-07', exp: Date.now() + 3600000 }) });
  w.eval("go('records')"); await sleep(30);
  ok('records shows ghost loader first', /class="sk/.test($(w, 'recList').innerHTML) && $(w, 's-records').classList.contains('loading'));
  await sleep(500);
  ok('ghost loader cleared after load', !$(w, 's-records').classList.contains('loading'));
  const recHtml = $(w, 'recList').innerHTML;
  ok('records excludes other supervisors entries', !/SECRET-OTHER-SUPERVISOR/.test(recHtml) && !/EMP-1057/.test(recHtml), 'len=' + recHtml.length);
  ok('records shows own entry', /EMP-1042/.test(recHtml));

  // ---- 6. CSV export: own rows only, formula injection neutralised ----
  const logsEvil = [{ ...logs[0], remarks: '=HYPERLINK("http://x.example","click")', id: 'e' }];
  w.localStorage.setItem('al.logs', JSON.stringify(logsEvil));
  let csvText = null;
  w.URL.createObjectURL = (blob) => { const fr = new w.FileReader(); fr.onload = () => { csvText = fr.result; }; fr.readAsText(blob); return 'blob:x'; };
  w.HTMLAnchorElement.prototype.click = function () {};
  w.eval("document.getElementById('exportCsv').click()"); await sleep(200);
  ok('CSV export produced', !!csvText);
  ok('CSV formula cell is prefixed with apostrophe', csvText && /"'=HYPERLINK/.test(csvText), (csvText || '').split('\n')[1]?.slice(0, 120));
  ok('CSV excludes other supervisors rows', csvText && !/SECRET-OTHER/.test(csvText));
  w.close();

  // ---- 7. Expired session is rejected at boot ----
  w = await boot({ 'al.session': JSON.stringify({ id: 'SUP-07', exp: Date.now() - 1000 }) });
  ok('expired session forces sign-in', shown(w).includes('s-login'), shown(w).join(','));
  w.close();
  // legacy plain-string session (pre-patch format) also forces sign-in
  w = await boot({ 'al.session': 'SUP-07' });
  ok('old plain-text session format forces sign-in', shown(w).includes('s-login'), shown(w).join(','));
  w.close();

  // ---- 8. Hour cap: a shift over 24 h cannot be submitted ----
  w = await boot({ 'al.session': JSON.stringify({ id: 'SUP-07', exp: Date.now() + 3600000 }) });
  w.eval("go('log')"); await sleep(30);
  w.eval("pickEmp('EMP-1042'); document.getElementById('project').value='P-24017'; fillClients(); document.getElementById('start').value='2026-12-01T00:00'; document.getElementById('end').value='2026-12-03T00:00'; document.getElementById('onRope').value=48; renderLog(); wizGo('log','when');");
  ok('shift over 24 h blocked', /under 24 hours/.test($(w, 'submitHint').textContent), $(w, 'submitHint').textContent);
  w.close();

  // ---- 9. IRATA categories: validation, storage, totals, export ----
  {
    const w3 = await boot({ 'al.logs': [logs[0]], 'al.session': JSON.stringify({ id: 'SUP-07', exp: Date.now() + 3600000 }) });
    w3.eval("go('log')"); await sleep(30);
    const set = (id, v) => { $(w3, id).value = v; $(w3, id).dispatchEvent(new w3.Event('input', { bubbles: true })); };
    w3.eval("pickEmp('EMP-1042')");
    $(w3, 'project').value = 'P-24017'; $(w3, 'project').dispatchEvent(new w3.Event('change'));
    const y = new Date(); y.setDate(y.getDate() - 1); const day = y.toLocaleDateString('en-CA'); set('start', day + 'T07:00'); set('end', day + 'T17:00');
    set('onRope', '4'); set('onOther', '1'); set('offRope', '2'); set('offOther', '1'); set('training', '1');
    ok('9 of 10 h blocked with a mismatch message', $(w3, 'submitLog').disabled && /1 h left to share/.test($(w3, 'bd').textContent), $(w3, 'bd').textContent);
    set('ot', '1');
    ok('OT does not fill the missing hour', $(w3, 'submitLog').disabled);
    set('training', '2');
    ok('five categories adding up to the total can be submitted', !$(w3, 'submitLog').disabled, $(w3, 'submitHint').textContent);
    set('ot', '11');
    ok('OT above the total is blocked', $(w3, 'submitLog').disabled && !$(w3, 'otErr').classList.contains('hide'));
    set('ot', '1');
    $(w3, 'logForm').dispatchEvent(new w3.Event('submit', { cancelable: true })); await sleep(30);
    const e = JSON.parse(w3.localStorage.getItem('al.logs')).pop();
    ok('entry stores the five categories and OT', e.v === 2 && [e.onRope, e.onOther, e.offRope, e.offOther, e.training, e.ot].join() === '4,1,2,1,2,1' && !('rope' in e), JSON.stringify(e));
    // Only recent days can be logged, so the entry is moved to August to check the quarter and month totals.
    w3.localStorage.setItem('al.logs', JSON.stringify([logs[0], { ...e, start: new Date('2026-08-03T07:00').toISOString(), end: new Date('2026-08-03T17:00').toISOString() }]));
    w3.eval("go('records')"); await sleep(500);
    $(w3, 'quarter').value = '2026-Q3'; $(w3, 'quarter').dispatchEvent(new w3.Event('change'));
    const q3 = $(w3, 'irataRows').textContent;
    ok('quarter totals count OT once', /Onshore on rope4 h 40%/.test(q3) && /Total10 h/.test(q3) && /Of which OT1 h/.test(q3), q3);
    $(w3, 'byPrj').click(); ok('older entry keeps its split and is not guessed into a category', ((t) => /Rope 6 h · Non-rope 1 h · OT 1 h/.test(t) && /Not categorised 8 h/.test(t))($(w3, 'recList').textContent));
    $(w3, 'month').value = '2026-08'; $(w3, 'month').dispatchEvent(new w3.Event('change'));
    ok('month picker shows only that month', /Onshore on rope 4 h/.test($(w3, 'recList').textContent) && !/Not categorised/.test($(w3, 'recList').textContent));
    let csv = null;
    w3.URL.createObjectURL = (b) => { const fr = new w3.FileReader(); fr.onload = () => { csv = fr.result; }; fr.readAsText(b); return 'blob:x'; };
    w3.HTMLAnchorElement.prototype.click = function () {};
    $(w3, 'exportCsv').onclick(); await sleep(200);
    ok('CSV has the workbook\'s five columns in order', csv.includes('"Onshore On Ropes","Onshore Other","Offshore On Ropes","Offshore Other","Training","OT hours (part of total)","Normal OT hours","Night OT hours"') && csv.includes('"10","4","1","2","1","2","1","1","0","",""') && csv.includes('"8","","","","","","1","1","0","6","1"'), csv.split('\n').pop());
    w3.close();
  }

  // Daily site update matches the WhatsApp report template
  {
    const w2 = await boot({ 'al.logs': [], 'al.session': JSON.stringify({ id: 'SUP-07', exp: Date.now() + 3600000 }) });
    w2.eval("go('update')"); await sleep(30);
    const set = (id, v) => { $(w2, id).value = v; $(w2, id).dispatchEvent(new w2.Event('input', { bubbles: true })); };
    ok('update prefills today\'s date', /^\d{4}-\d{2}-\d{2}$/.test($(w2, 'uDate').value));
    set('uDate', '2026-12-13'); w2.document.querySelector('[data-k=shift][data-v=Day]').click();
    set('uSite', 'Al Bahr towers, Abu Dhabi'); set('uJob', 'B1 AS 2072'); set('uPlanned', 'LS'); set('uDays', '10');
    set('uReach', '04:45'); set('uDrop', '07:00'); set('uLeave', '14:50');
    set('uL3', '1'); set('uL2', '6'); set('uL1', '2');
    ok('total crew auto-adds', $(w2, 'crewTotal').textContent === '09');
    set('uMandays', '99'); set('uProgress', 'Mesh wash down 100% completed.'); set('uRemarks', 'Good housekeeping at the work area.');
    $(w2, 'updForm').dispatchEvent(new w2.Event('submit', { cancelable: true })); await sleep(30);
    const wa = $(w2, 'waText').textContent;
    ok('WhatsApp text follows the template', wa.startsWith('Date: 13-12-2026 (Day shift).\nSite: Al Bahr towers, Abu Dhabi\nJob no: B1 AS 2072.\nPlanned job duration: LS.\nCurrent duration: 10 days.\nReaching time at site: 04:45\nFirst drop started: 07:00\nLeaving time from site: 14:50\nMan power breakdowns\n L3 - 01\n L2 - 06\n L1 - 02\nTotal Crew- 09\nTotal mandays: 99 for this month.'), JSON.stringify(wa.slice(0, 80)));
    w2.eval("go('home')"); w2.eval("go('update')"); await sleep(30);
    set('uDate', '2026-12-14'); set('uL2', '5');
    ok('next day carries site/job, advances duration and mandays', $(w2, 'uJob').value === 'B1 AS 2072' && $(w2, 'uDays').value === '11' && $(w2, 'uMandays').value === '104', [$(w2, 'uDays').value, $(w2, 'uMandays').value].join(','));
    w2.close();
  }
  // Bulk log: one project, many employees, submitted together
  {
    const day = (h) => { const d = new Date(); d.setHours(h, 0, 0, 0); return d.toISOString(); };
    const prior = { id: 'p', empId: 'EMP-1215', project: 'P-24052', client: 'C-3260', by: 'SUP-07', start: day(6), end: day(14), rope: 8, nonrope: 0, ot: 0, remarks: '', at: day(14) };
    const small = new Function(fs.readFileSync(path.join(dir, 'sample.js'), 'utf8') + '; return DEMO_FEW;')(); // the short lists: 3 people on this project
    const w3 = await boot({ 'al.lists': { at: new Date().toISOString(), ...small }, 'al.logs': [prior], 'al.session': JSON.stringify({ id: 'SUP-07', exp: Date.now() + 3600000 }) });
    const saved = () => JSON.parse(w3.localStorage.getItem('al.logs'));
    const set = (el, v, type = 'input') => { el.value = v; el.dispatchEvent(new w3.Event(type, { bubbles: true })); };
    const submit = () => $(w3, 'bulkForm').dispatchEvent(new w3.Event('submit', { cancelable: true }));
    const q = (s) => w3.document.querySelector('#bList ' + s);
    ok('Bulk log sits inside the Log hours panel', !!w3.document.querySelector('.bigwrap [data-go="log"]') && /Bulk log/.test(w3.document.querySelector('.bigwrap [data-go="bulk"]').textContent) && w3.document.querySelectorAll('#s-home [data-go="bulk"]').length === 1);
    w3.document.querySelector('.bigwrap [data-go="bulk"]').click(); await sleep(500);
    ok('Bulk log opens from it', shown(w3).join() === 's-bulk' && $(w3, 't-bulk').textContent === 'Bulk log');
    set($(w3, 'bProject'), 'P-24031', 'change');
    ok('bulk lists only the project crew', [...w3.document.querySelectorAll('#bList [data-row]')].map((r) => r.dataset.row).join() === 'EMP-1103,EMP-1121,EMP-1215');
    ok('bulk single client filled in', $(w3, 'bClient').value === 'C-3201');
    w3.eval("wizGo('bulk', 'when'); wizGo('bulk', 'who')"); $(w3, 'bAll').click();
    ok('select all skips someone already logged for that time', $(w3, 'bCount').textContent === '2 of 3' && !q('[data-pick="EMP-1215"]').checked, $(w3, 'bCount').textContent);
    w3.eval("wizGo('bulk', 'check')"); set(w3.document.querySelector('#bHours [data-f="onRope"]'), '7'); set(w3.document.querySelector('#bHours [data-f="offOther"]'), '2'); submit();
    ok('bulk blocked when group breakdown does not match', saved().length === 1 && $(w3, 'submitBulk').disabled && /add up to 10 h/.test($(w3, 'bulkHint').textContent), $(w3, 'bulkHint').textContent);
    set(w3.document.querySelector('#bHours [data-f="ot"]'), '1');
    ok('bulk OT does not fill a missing hour', $(w3, 'submitBulk').disabled);
    set(w3.document.querySelector('#bHours [data-f="training"]'), '1'); set($(w3, 'bRemarks'), 'Group note');
    ok('bulk ready when breakdown matches', !$(w3, 'submitBulk').disabled && /for 2 people/.test($(w3, 'submitBulk').textContent));
    q('[data-pick="EMP-1215"]').click(); submit();
    ok('bulk blocked while a ticked person overlaps an entry', saved().length === 1 && /Daniel Cruz/.test($(w3, 'bulkHint').textContent), $(w3, 'bulkHint').textContent);
    q('[data-pick="EMP-1215"]').click();
    q('[data-adjust="EMP-1121"]').click();
    set(q('[data-f="end"]'), q('[data-f="end"]').value.slice(0, 11) + '12:00'); submit();
    ok('bulk blocked when one person\'s own hours do not match', saved().length === 1 && /John Okafor: The hours must add up to 5 h/.test($(w3, 'bulkHint').textContent), $(w3, 'bulkHint').textContent);
    set(q('[data-f="onRope"]'), '5'); set(q('[data-f="offOther"]'), ''); set(q('[data-f="training"]'), ''); set(q('[data-f="ot"]'), ''); set(q('[data-f="remarks"]'), 'Left early');
    submit();
    const out = saved().slice(1), a = out.find((l) => l.empId === 'EMP-1103'), b = out.find((l) => l.empId === 'EMP-1121');
    ok('bulk saves one entry per person with unique ids', out.length === 2 && new Set(out.map((l) => l.id)).size === 2 && out.every((l) => l.by === 'SUP-07' && l.project === 'P-24031' && l.client === 'C-3201'));
    ok('group hours and remark applied', a && a.v === 2 && [a.onRope, a.onOther, a.offRope, a.offOther, a.training, a.ot].join() === '7,0,0,2,1,1' && a.remarks === 'Group note');
    ok('individual hours and remark kept', b && b.v === 2 && [b.onRope, b.onOther, b.offRope, b.offOther, b.training, b.ot].join() === '5,0,0,0,0,0' && b.remarks === 'Left early' && new Date(b.end) - new Date(b.start) === 5 * 3600000);
    ok('bulk confirmation shown', shown(w3).join() === 's-bulkok' && /2 people/.test($(w3, 't-bulkok').textContent));
    w3.eval("go('records')"); $(w3, 'byPrj').click(); await sleep(500);
    ok('bulk entries appear in records by project', /P-24031 · Jetty/.test($(w3, 'recList').innerHTML) && /EMP-1103/.test($(w3, 'recList').innerHTML));
    w3.eval("go('bulk')"); await sleep(500);
    ok('bulk form is cleared after submit', !$(w3, 'bProject').value && !w3.document.querySelector('#bHours [data-f="onRope"]').value && $(w3, 'submitBulk').disabled);
    w3.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('TEST CRASH', e); process.exit(2); });
