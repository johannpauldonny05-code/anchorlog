// End-to-end checks in Chromium at phone size (demo data only). Needs Playwright.
// Run: node tests/test-browser.js <repoDir> [screenshotDir] [group,group]
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { chromium, devices } = require('playwright');
const dir = path.resolve(process.argv[2]), shots = process.argv[3];
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (!cond && extra !== '' ? '  [' + extra + ']' : '')); };
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
// swap: lets a test serve different file contents, to stand in for a new release.
let swap = (name, body) => body;
const server = http.createServer((q, r) => {
  const name = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html', file = path.join(dir, name);
  if (!file.startsWith(dir) || !fs.existsSync(file)) { r.writeHead(404).end(); return; }
  const text = /\.(html|js|css)$/.test(name), body = fs.readFileSync(file);
  r.writeHead(200, { 'content-type': TYPES[name.split('.').pop()] || 'text/plain' }).end(text ? swap(name, body.toString()) : body);
});
const pad = (n) => String(n).padStart(2, '0');
const at = (days, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d; };
const key = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const entry = (id, empId, days, over = {}) => ({ v: 2, id, empId, project: 'P-24031', client: 'C-3201', by: 'SUP-07', start: at(days, 7).toISOString(), end: at(days, 17).toISOString(), onRope: 8, onOther: 2, offRope: 0, offOther: 0, training: 0, ot: 1, remarks: '', at: new Date(Math.min(at(days, 17), Date.now() - 60000)).toISOString(), ...over });

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = 'http://localhost:' + server.address().port + '/', browser = await chromium.launch(), errors = [];
  const watch = (page) => { page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); };
  async function phone(storage, opts = {}) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, serviceWorkers: 'block', acceptDownloads: true, ...opts });
    await ctx.addInitScript((s) => { if (!sessionStorage.getItem('primed')) { sessionStorage.setItem('primed', '1'); Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); } }, { 'al.session': { id: 'SUP-07', exp: Date.now() + 3600000 }, 'al.logs': [], ...storage });
    const page = await ctx.newPage(); watch(page); await page.goto(base); await page.waitForTimeout(550);
    return page;
  }
  const logs = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('al.logs')));
  const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); };
  const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const file = async (page, click) => { const [d] = await Promise.all([page.waitForEvent('download'), click()]); return { name: d.suggestedFilename(), path: await d.path() }; };
  const home = async (page) => { await page.evaluate("document.querySelector('.screen.on [data-go=home], #tabbar [data-go=home]').click()"); await page.waitForTimeout(550); };
  const tab = async (page, name) => { await page.click('#tabbar [data-go=' + name + ']'); await page.waitForTimeout(550); };
  const open = async (page, id) => { if (!await page.locator('.screen.on [data-entry="' + id + '"]').first().evaluate((d) => d.open)) await page.locator('.screen.on [data-entry="' + id + '"] summary').first().click(); };

  async function correcting() {
    const p = await phone({ 'al.logs': [entry('a', 'EMP-1103', -1), entry('b', 'EMP-1121', -1), entry('c', 'EMP-1215', -1, { onRope: 5, onOther: 0, ot: 0, end: at(-1, 12).toISOString() })] });
    ok('home offers yesterday\'s crew', /P-24031 · 3 people/.test(await p.textContent('#repeat')));
    ok('home counts records not sent', /3 records not sent/.test(await p.textContent('#hSend')));
    await shot(p, '1-home');
    await p.click('[data-repeat]'); await p.waitForTimeout(550);
    ok('repeat fills the crew for today', await p.textContent('#bCount') === '3 of 3 selected' && (await p.inputValue('#bStart')) === key(at(0, 7)) + 'T07:00');
    ok('someone with different hours keeps them', await p.locator('#bList [data-own]').count() === 1 && await p.inputValue('#bList [data-own="EMP-1215"] [data-f=onRope]') === '5');
    await shot(p, '2-repeat-crew');
    await p.click('#submitBulk'); await p.waitForTimeout(100);
    ok('repeat submits one entry each', (await logs(p)).length === 6);
    await home(p);
    ok('repeat offer goes away once logged', !(await p.isVisible('#repeat')));

    await p.click('[data-go=log]'); await p.waitForTimeout(550);
    await p.fill('#q', 'Ahmed'); await p.click('#results [data-emp]');
    ok('double logging blocked in the single form', /Already logged/.test(await p.textContent('#clash')) && await p.isDisabled('#submitLog'));
    await p.click('[data-when=yest]'); await p.click('[data-when=night]');
    ok('night shortcut ends the next day', (await p.inputValue('#start')).endsWith('T19:00') && (await p.inputValue('#end')).endsWith('T05:00') && (await p.inputValue('#end')).slice(0, 10) > (await p.inputValue('#start')).slice(0, 10));
    await p.fill('#onRope', '6'); await p.click('#split [data-fill=onOther]');
    ok('fill puts the missing hours in one category', await p.inputValue('#onOther') === '4' && await p.isDisabled('#split [data-fill=onOther]'));
    await p.fill('#start', '2099-01-01T07:00'); await p.fill('#end', '2099-01-01T17:00');
    ok('a start after today is blocked', /not after today/.test(await p.textContent('#submitHint')));
    await p.fill('#remarks', 'half typed'); await p.reload(); await p.waitForTimeout(550); await p.click('[data-go=log]'); await p.waitForTimeout(550);
    ok('unfinished entry survives closing the app', await p.inputValue('#remarks') === 'half typed' && await p.inputValue('#onRope') === '6' && /Ahmed/.test(await p.textContent('#empCard')) && /Unfinished/.test(await p.textContent('#logDraft')));
    await shot(p, '3-log');
    await p.click('#logDraft [data-fresh]');
    ok('start over clears it', await p.inputValue('#remarks') === '' && await p.isVisible('#q') && await p.evaluate(() => !JSON.parse(localStorage.getItem('al.drafts'))['SUP-07'].log));
    await p.fill('#q', 'Priya'); await p.click('#results [data-emp]'); await p.fill('#remarks', 'other draft');
    await home(p); await tab(p, 'records'); await open(p, 'a');
    await p.click('#recList [data-act=edit][data-id=a]'); await p.waitForTimeout(550);
    ok('correction opens with the saved values', await p.textContent('#t-log') === 'Correct entry' && await p.inputValue('#onRope') === '8' && await p.inputValue('#project') === 'P-24031' && !(await p.isDisabled('#submitLog')), await p.textContent('#submitHint'));
    await p.fill('#onRope', '7'); await p.fill('#onOther', '3'); await p.click('#submitLog'); await p.waitForTimeout(550);
    let a = (await logs(p)).find((l) => l.id === 'a');
    ok('correction replaces the entry and keeps the old values', a.onRope === 7 && a.was.length === 1 && a.was[0].onRope === 8 && !!a.changed && (await logs(p)).length === 6);
    await home(p); await p.click('[data-go=log]'); await p.waitForTimeout(550);
    ok('a correction does not disturb the unfinished entry', await p.inputValue('#remarks') === 'other draft' && await p.textContent('#t-log') === 'Log hours');
    await home(p); await tab(p, 'records'); await open(p, 'b');
    await p.click('#recList [data-act=remove][data-id=b]'); ok('removing asks in a panel first', await p.evaluate(() => document.getElementById('sheet').open)); await p.fill('#why', '<b>twice</b>'); await p.click('[data-act=void]');
    ok('removed entry leaves the list and is kept with its reason', await p.locator('#recList [data-id=b]').count() === 0 && (await logs(p)).find((l) => l.id === 'b').void.why === '<b>twice</b>' && await p.locator('#removedList b').count() === 0);
    await p.click('#removedSum'); await open(p, 'b'); await p.click('[data-act=restore]');
    await p.waitForTimeout(100);
    ok('removed entry can be put back', await p.locator('#recList [data-id=b]').count() > 0 && !(await logs(p)).find((l) => l.id === 'b').void);
    await p.click('#byDay'); ok('records group by day', await p.locator('#recList h3').count() === (at(-1, 7).getMonth() === at(0, 7).getMonth() ? 2 : 1));
    await p.fill('#recSearch', 'okafor'); ok('search narrows records', !/Ahmed/.test(await p.textContent('#recList')) && /John Okafor/.test(await p.textContent('#recList')));
    await p.fill('#recSearch', '');
    for (const s of ['home', 'log', 'bulk', 'update', 'records', 'setup', 'auth']) { await p.evaluate((n) => { go(n); }, s); await p.waitForTimeout(500); ok('no sideways scroll on ' + s, await noOverflow(p)); await shot(p, 'light-' + s); }
    await p.context().close();
  }

  async function reports() {
    const p = await phone({ 'al.logs': [entry('a', 'EMP-1103', 0), entry('b', 'EMP-1121', 0)], 'al.updates': [] });
    await p.click('[data-go=update]'); await p.waitForTimeout(550);
    await p.click('#shift [data-v=Day]'); await p.fill('#uSite', 'Test site'); await p.fill('#uJob', 'J1'); await p.click('#crewFromLogs');
    ok('crew counts come from logged hours', await p.textContent('#crewTotal') === '02' && await p.inputValue('#uL2') === '1' && await p.inputValue('#uL1') === '1');
    await p.fill('#uProgress', 'First'); await p.setInputFiles('#uPhotos', path.join(dir, 'icons/icon-192.png')); await p.click('#sendUpd'); await p.waitForTimeout(100);
    ok('photos are offered for sharing or explained', await p.isVisible('#sharePhotos') || await p.isVisible('#photoLater'));
    await home(p); await p.click('[data-go=update]'); await p.waitForTimeout(550);
    await p.click('#shift [data-v=Day]'); await p.fill('#uL3', '1'); await p.fill('#uProgress', 'Again');
    ok('second report for the same job, date and shift is blocked', await p.isDisabled('#sendUpd') && /already saved/.test(await p.textContent('#updHint')));
    await p.click('[data-rep=edit]'); await p.waitForTimeout(550); await p.fill('#uProgress', 'Corrected'); await p.click('#sendUpd'); await p.waitForTimeout(100);
    const u = await p.evaluate(() => JSON.parse(localStorage.getItem('al.updates')));
    ok('site update can be corrected', u.length === 1 && u[0].progress === 'Corrected' && u[0].was[0].progress === 'First' && u[0].photos === 1 && /Corrected/.test(await p.textContent('#waText')));
    await home(p); await p.click('[data-go=update]'); await p.waitForTimeout(550); await p.click('[data-rep=open]');
    ok('old message can be opened again', /Job no: J1/.test(await p.textContent('#waText')));
    await p.context().close();
  }

  async function lists() {
    const p = await phone({ 'al.logs': [entry('s', 'EMP-1103', 0, { sample: true }), entry('a', 'EMP-1103', -1)] });
    await p.evaluate("go('setup')");
    const t = await file(p, () => p.click('#template'));
    await p.setInputFiles('#listFile', { name: 'lists.xlsx', mimeType: '', buffer: fs.readFileSync(t.path) }); await p.waitForSelector('#setupMsg .ok');
    ok('the template loads back, and samples are cleared', /7 employees, 5 projects, 3 supervisors/.test(await p.textContent('#setupMsg')) && (await logs(p)).map((l) => l.id).join() === 'a', await p.textContent('#setupMsg'));
    const csv = async (text) => { await p.setInputFiles('#listFile', { name: 'l.csv', mimeType: 'text/csv', buffer: Buffer.from(text) }); await p.waitForTimeout(150); return p.textContent('#setupMsg'); };
    ok('CSV with other headings, extra title row and quotes loads', /Loaded 3 employees/.test(await csv('Staff list 2026\nEmp No;Full Name;Position;Level;Assigned Projects\nx1;"Test; ""One""";Tech;3;p-24031\nx2;<img src=x onerror=alert(1)>;Tech;Level 2;\nx3;=Three;Tech;IRATA L1;P-24031,P-24022')), await p.textContent('#setupMsg'));
    ok('levels and projects are read', await p.evaluate(() => JSON.parse(localStorage.getItem('al.lists')).emp.map((e) => e.level + ':' + e.projects.join('+')).join()) === 'L3:P-24031,L2:,L1:P-24031+P-24022');
    ok('unknown project is refused and nothing changes', /not in the project list: P-9/.test(await csv('Employee ID,Name,Projects\nZ1,Z,P-9')) && await p.evaluate(() => JSON.parse(localStorage.getItem('al.lists')).emp.length) === 3);
    ok('missing name is reported by row', /employees row 3 needs an ID and a name/.test(await csv('Employee ID,Name\nZ1,Z\nZ2,')), await p.textContent('#setupMsg'));
    ok('file without headings is explained', /No list was found/.test(await csv('a,b\n1,2')));
    await p.evaluate("go('bulk')"); await p.waitForTimeout(550); await p.click('[data-opt=bProject][data-v="P-24022"]');
    ok('someone with no projects can go on any project, names shown as text', await p.locator('#bList [data-row]').count() === 2 && await p.locator('#bList img').count() === 0);
    await p.context().close();
  }

  let office = null;
  async function sending() {
    const p = await phone({ 'al.logs': [entry('a', 'EMP-1103', 0), entry('b', 'EMP-1121', 0, { void: { at: at(0, 1).toISOString(), why: 'x' }, changed: at(0, 1).toISOString() }), entry('n', 'EMP-1215', 0, { remarks: '=1+1', project: 'P-24052', client: 'C-3260' })] });
    await tab(p, 'records');
    const f = await file(p, () => p.click('#sendOffice')); office = fs.readFileSync(f.path, 'utf8');
    ok('office file holds names and removed entries', /^anchorlog-office-SUP-07-.*\.txt$/.test(f.name) && JSON.parse(office).logs.length === 3 && JSON.parse(office).logs[0].empName === 'Ahmed Hassan');
    ok('nothing left to send afterwards', /Everything has been sent/.test(await p.textContent('#sendHint')));
    const x = await file(p, () => p.click('#exportXlsx')); if (shots) fs.copyFileSync(x.path, path.join(shots, 'timesheet.xlsx'));
    ok('Excel timesheet downloads', x.name.endsWith('.xlsx') && fs.readFileSync(x.path).subarray(0, 2).toString() === 'PK');
    await p.context().close();
    const q = await phone({}); await q.evaluate("go('setup')");
    await q.setInputFiles('#backupFile', { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from(office) }); await q.waitForSelector('#setupMsg div');
    ok('backup restores on another phone', /3 records added/.test(await q.textContent('#setupMsg')) && (await logs(q)).length === 3);
    await q.setInputFiles('#backupFile', { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from(office.replace(/SUP-07/g, 'SUP-12')) }); await q.waitForTimeout(150);
    ok('another supervisor\'s backup is refused', /belongs to S. Rahman/.test(await q.textContent('#setupMsg')) && (await logs(q)).length === 3);
    await q.context().close();

    const ctx = await browser.newContext({ viewport: { width: 1280, height: 850 }, serviceWorkers: 'block' }), o = await ctx.newPage(); watch(o); await o.goto(base + 'office.html');
    const other = JSON.parse(office); other.by = 'SUP-12'; other.byName = 'K. Fernandes'; other.logs = other.logs.slice(0, 1).map((l) => ({ ...l, by: 'SUP-12', byName: 'K. Fernandes', empName: '<img src=x onerror=alert(1)>', start: at(0, 12).toISOString(), end: at(0, 22).toISOString() })); other.logs.push({ id: 1 });
    const put = (list) => o.setInputFiles('#files', list.map(([name, x]) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)) })));
    await put([['a.txt', office], ['b.txt', other], ['bad.txt', 'hello']]); await o.waitForSelector('#grid tr');
    const grid = () => o.textContent('#grid');
    ok('office page combines files and flags the overlap', /1 overlap to check/.test(await o.textContent('#warn')) && /30/.test(await o.textContent('#grid tr.total')) && await o.locator('#loaded tbody tr').count() === 2);
    ok('damaged files and records are reported, names shown as text', /bad.txt: This is not/.test(await o.textContent('#msg')) && /1 damaged/.test(await o.textContent('#msg')) && await o.locator('#work img').count() === 0);
    ok('removed entry is not counted', !/EMP-1121/.test(await grid()));
    await put([['old.txt', office]]); await o.waitForTimeout(150);
    ok('loading the same file twice changes nothing', /30/.test(await o.textContent('#grid tr.total')));
    const fixed = JSON.parse(office); fixed.logs[0] = { ...fixed.logs[0], onRope: 1, changed: new Date(Date.now() + 1000).toISOString() };
    await put([['new.txt', fixed]]); await o.waitForTimeout(150); await put([['old.txt', office]]); await o.waitForTimeout(150);
    ok('a correction wins over an older file', /23/.test(await o.textContent('#grid tr.total')));
    await o.click('[data-view=irata]'); ok('IRATA hours by level', /Manager.*L3.*L2.*L1.*Other/s.test(await grid()));
    await o.click('[data-view=prj]'); ok('by project', /P-24052/.test(await grid())); if (shots) await o.screenshot({ path: path.join(shots, 'office.png') });
    await o.selectOption('#period', at(0, 1).getFullYear() + '-Q' + (Math.floor(at(0, 1).getMonth() / 3) + 1)); ok('quarter view has three month columns', (await o.locator('#grid th').count()) === 5 + 3 + 3);
    const [d] = await Promise.all([o.waitForEvent('download'), o.click('#book')]); if (shots) fs.copyFileSync(await d.path(), path.join(shots, 'office.xlsx'));
    await ctx.close();
  }

  async function account() {
    const p = await phone({ 'al.session': null });
    ok('a new phone can load lists before signing in', await p.isVisible('#firstLists'));
    await p.click('#switchMode'); await p.fill('#supId', 'sup07'); await p.fill('#pw', 'first-password'); await p.fill('#pw2', 'first-password'); await p.click('#loginBtn'); await p.waitForSelector('#s-home.on');
    await p.evaluate("go('setup')"); await p.fill('#oldPw', 'wrong'); await p.fill('#newPw', 'second-password'); await p.fill('#newPw2', 'second-password'); await p.click('#pwForm .btn'); await p.waitForSelector('#setupMsg .err');
    ok('password change needs the current password', /current password is wrong/.test(await p.textContent('#setupMsg')));
    await p.fill('#oldPw', 'first-password'); await p.click('#pwForm .btn'); await p.waitForSelector('#setupMsg .ok');
    await p.evaluate("document.getElementById('signOut').click()");
    ok('lists cannot be swapped from sign-in once a password exists', await p.evaluate(() => { setLoginHelp(); return document.getElementById('firstLists').classList.contains('hide'); }));
    await p.fill('#supId', 'SUP-07'); await p.fill('#pw', 'second-password'); await p.click('#loginBtn'); await p.waitForSelector('#s-home.on');
    ok('new password signs in', true);
    await p.evaluate("go('setup')"); await p.click('#clearAll'); await p.fill('#clearPw', 'nope'); await p.click('#clearYes'); await p.waitForSelector('#setupMsg .err');
    ok('clearing the phone needs the password', !!(await p.evaluate(() => localStorage.getItem('al.passwords'))));
    await p.fill('#clearPw', 'second-password'); await p.click('#clearYes'); await p.waitForSelector('#s-login.on');
    ok('clearing removes everything', await p.evaluate(() => !localStorage.getItem('al.passwords') && !localStorage.getItem('al.session')));
    await p.context().close();
  }

  async function dark() {
    const p = await phone({ 'al.logs': [entry('a', 'EMP-1103', 0), entry('b', 'EMP-1121', -1)] }, { colorScheme: 'dark' });
    for (const s of ['home', 'log', 'bulk', 'update', 'records', 'setup', 'auth']) { await p.evaluate((n) => { go(n); }, s); await p.waitForTimeout(500); await shot(p, 'dark-' + s); }
    ok('dark theme applies', await p.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(20, 21, 18)');
    await p.context().close();
  }

  // The first screen, the controls and the messages.
  async function controls() {
    const p = await phone({ 'al.logs': [entry('a', 'EMP-1103', 0), entry('n', 'EMP-1121', -1, { start: at(-1, 19).toISOString(), end: at(0, 5).toISOString() })] });
    ok('first screen shows today\'s crew', await p.textContent('#dayTotal') === '1 person, 10 h' && await p.locator('#crew details').count() === 1);
    const bar = () => p.locator('#crew .track').first().evaluate((t) => { const a = t.getBoundingClientRect(), r = t.querySelector('.ropewrap').getBoundingClientRect(); return [(r.left - a.left) / a.width, (r.right - a.left) / a.width].map((x) => Math.round(x * 1000) / 1000).join(); });
    ok('a 07:00 to 17:00 shift sits at the right place on the clock', await bar() === [1 / 12, 11 / 12].map((x) => Math.round(x * 1000) / 1000).join(), await bar());
    await p.click('[data-day="' + key(at(-1, 1)) + '"]');
    ok('tapping another day shows that day', /John Okafor/.test(await p.textContent('#crew')) && !/Ahmed/.test(await p.textContent('#crew')) && await p.locator('#week [aria-pressed=true]').count() === 1);
    ok('a night shift stays inside the clock', (await bar()).split(',').every((x) => +x >= 0 && +x <= 1), await bar());
    await p.click('.dock [data-go=log]'); await p.waitForTimeout(550);
    ok('a new form starts on the day being looked at', (await p.inputValue('#start')).startsWith(key(at(-1, 1))));
    await p.locator('.action').first().click({ position: { x: 180, y: 70 } }); await p.waitForTimeout(500);
    ok('tapping a greyed-out submit points at what is missing', await p.locator('#sPerson.flash').count() === 1 && /Next: choose an employee/.test(await p.textContent('#submitHint')));
    await p.fill('#q', 'priya'); await p.click('#results [data-emp]');
    await p.click('[data-when=today]'); await p.fill('#start', key(at(0, 1)) + 'T07:00'); await p.fill('#end', key(at(0, 1)) + 'T09:30');
    ok('big times follow the picker', /07:00/.test(await p.textContent('#sTime .tile:first-child b')) && await p.textContent('#durLabel') === '2.5 h');
    const plus = '#split .stepper:has(#onRope) [data-step="1"]'; await p.click(plus); await p.click(plus); await p.click(plus);
    ok('plus stops on the exact total', await p.inputValue('#onRope') === '2.5' && /All 2.5 h/.test(await p.textContent('#bd')));
    await p.click('#split .stepper:has(#onRope) [data-step="-1"]'); ok('minus takes an hour off', await p.inputValue('#onRope') === '1.5'); await p.click('#split [data-fill=training]');
    ok('one client is filled in without asking', await p.inputValue('#project') === 'P-24022' && await p.locator('[data-opt=client]').count() === 2);
    await p.click('[data-opt=client][data-v="C-3152"]'); ok('a chosen row folds the list and offers Change', await p.locator('[data-opt=client]').count() === 1 && /Change/.test(await p.textContent('#clientBox')));
    await p.click('[data-opt=client]'); ok('Change opens the list again', await p.locator('[data-opt=client]').count() === 2); await p.click('[data-opt=client][data-v="C-3150"]');
    // Storage full: the entry is not lost and nothing claims it was saved.
    await p.evaluate(() => { const real = Storage.prototype.setItem; window.__real = real; Storage.prototype.setItem = function (k, v) { if (k === 'al.logs') throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }; });
    await p.click('#submitLog'); ok('a full phone gets the Not saved screen', await p.isVisible('#fault') && await p.textContent('#faultTitle') === 'Not saved' && (await logs(p)).length === 2);
    await shot(p, 'error-storage');
    await p.evaluate(() => { Storage.prototype.setItem = window.__real; }); await p.click('#faultMain');
    ok('the form is still filled in afterwards', await p.inputValue('#training') === '1' && await p.isEnabled('#submitLog')); await p.click('#submitLog'); await p.waitForTimeout(300);
    ok('trying again saves it', (await logs(p)).length === 3 && await p.isVisible('#s-logok') && /Priya Nair, 2.5 h/.test(await p.textContent('#logOkWho')));
    await p.goBack(); await p.waitForTimeout(550); ok('the phone\'s back button returns to the first screen', await p.isVisible('#s-home'));
    await p.click('.dock [data-go=bulk]'); await p.waitForTimeout(400); await p.goBack(); await p.waitForTimeout(550); ok('and works again after that', await p.isVisible('#s-home'));
    await open(p, 'a'); await p.click('#crew [data-act=remove][data-id=a]'); await p.click('[data-why="Wrong person"]'); await p.click('[data-act=void]');
    ok('removing works from the first screen, with a reason', (await logs(p)).find((l) => l.id === 'a').void.why === 'Wrong person' && await p.locator('#crew [data-entry=a]').count() === 0);
    await p.click('#toast button'); ok('Undo puts it back', !(await logs(p)).find((l) => l.id === 'a').void && await p.locator('#crew [data-entry=a]').count() === 1);
    await p.click('.dock [data-go=log]'); await p.waitForTimeout(400); await p.fill('#q', 'Ahmed'); await p.click('#results [data-emp]');
    await p.click('#clash [data-see]'); await p.waitForTimeout(700); ok('an overlap links to the entry in the way', await p.isVisible('#s-records') && await p.locator('#recList [data-entry=a]').evaluate((d) => d.open));
    await p.fill('#recSearch', 'zzz'); ok('an empty search says so', /Nothing matches "zzz"/.test(await p.textContent('#recList')));
    await home(p); await p.context().setOffline(true); await p.waitForTimeout(100); ok('no signal is explained', await p.isVisible('#offline')); await p.context().setOffline(false); await p.waitForTimeout(100); ok('and clears', !(await p.isVisible('#offline')));
    await p.context().close();
  }

  async function failures() {
    const p = await phone({ 'al.session': null, 'al.passwords': { 'SUP-07': '00' } });
    await p.fill('#supId', 'SUP-07'); for (let i = 0; i < 5; i++) { await p.fill('#pw', 'nope' + i); await p.click('#loginBtn'); await p.waitForTimeout(60); if (i === 3) ok('warns before the wait starts', /1 try left/.test(await p.textContent('#loginMsg'))); }
    ok('the wait counts down on the button', await p.isDisabled('#loginBtn') && /Try again in 0:(30|29|28)/.test(await p.textContent('#loginBtn')), await p.textContent('#loginBtn'));
    await p.fill('#supId', 'SUP-12'); await p.waitForTimeout(600); ok('another supervisor is not held up', await p.isEnabled('#loginBtn'));
    await p.context().close();
    const q = await phone({ 'al.logs': [entry('a', 'EMP-1103', 0)] }), before = errors.length;
    await q.evaluate(() => { setTimeout(() => { throw new Error('test crash'); }, 0); }); await q.waitForSelector('#fault:not(.hide)');
    ok('a crash shows a screen with a way out', /Something went wrong/.test(await q.textContent('#faultTitle')) && await q.isVisible('#faultBackup')); await shot(q, 'error-crash');
    errors.splice(before, errors.length, ...errors.slice(before).filter((e) => e !== 'test crash'));
    await q.click('#faultMain'); await q.waitForTimeout(600); ok('reloading gets back to work', await q.isVisible('#s-home') && !(await q.isVisible('#fault')));
    await q.context().close();
  }

  // Smallest and largest phones: nothing sticks out sideways and everything is big enough to tap.
  async function sizes() {
    for (const [w, h] of [[320, 568], [360, 740], [430, 932]]) {
      const p = await phone({ 'al.logs': [entry('a', 'EMP-1103', 0), entry('b', 'EMP-1121', 0, { offRope: 7, onRope: 1, onOther: 0, offOther: 1, training: 1 })] }, { viewport: { width: w, height: h } }); let wide = [], small = [];
      for (const s of ['home', 'log', 'bulk', 'update', 'records', 'setup', 'auth']) {
        await p.evaluate((n) => { go(n); }, s); await p.waitForTimeout(350);
        if (s === 'log') await p.evaluate(() => pickEmp('EMP-1230')); if (s === 'bulk') { await p.click('[data-opt=bProject][data-v="P-24031"]'); await p.click('#bAll'); await p.click('[data-pick="EMP-1215"]').catch(() => {}); }
        if (!await noOverflow(p)) wide.push(s);
        small.push(...await p.evaluate((n) => [...document.querySelectorAll('.screen.on button, .screen.on select, .screen.on input:not([type=checkbox]), #tabbar button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.height < 36 || r.width < 36); }).map((b) => n + ':' + (b.id || b.textContent.trim())), s));
        await shot(p, w + '-' + s);
      }
      ok('fits a ' + w + ' px wide phone', !wide.length, wide.join()); ok('nothing is too small to tap at ' + w + ' px', !small.length, small.join());
      await p.context().close();
    }
  }

  async function authenticator() {
    // Stands in for the office phone: works out the code from the key, separately from the app's own code.
    const codeFor = (key, steps = 0) => {
      const bits = [...key].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join(''), msg = Buffer.alloc(8);
      msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + steps));
      const mac = crypto.createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))).update(msg).digest(), o = mac[19] & 15;
      return String((mac.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
    };
    const wrong = (key) => { const good = [-2, -1, 0, 1, 2].map((s) => codeFor(key, s)); return ['000000', '111111', '222222', '333333', '444444', '555555'].find((c) => !good.includes(c)); };
    const p = await phone({}), old = 'LongEnough1!', pw2 = 'Different22!', pw3 = 'ThirdPass33!';
    await p.evaluate(async (pw) => localStorage.setItem('al.passwords', JSON.stringify({ 'SUP-07': await newRecord(pw) })), old);
    const next = async (sel) => { await p.click('#authForm [type=submit]'); await p.waitForSelector(sel); };
    const failed = async () => { await p.click('#authForm [type=submit]'); await p.waitForSelector('#auMsg .err'); return p.textContent('#auMsg'); };
    const stored = () => p.evaluate(() => localStorage.getItem('al.authenticator') || '');
    const turnOn = async (pw) => {
      await tab(p, 'setup'); await p.click('#authOpen'); await p.fill('#auPw', pw); await next('#auCopy');
      const key = (await p.textContent('.digits.key')).replace(/ /g, '');
      return key;
    };
    await tab(p, 'setup'); ok('authenticator starts off, and no code is asked', /^Off/.test(await p.textContent('#authNow')) && !(await p.isVisible('#pwCode')));
    await p.click('#authOpen'); await p.waitForTimeout(350); await shot(p, 'auth-1-password');
    await p.fill('#auPw', 'nope nope nope'); ok('turning it on needs the right password', /password is wrong/.test(await failed()));
    await p.click('#s-auth .back'); await p.waitForTimeout(350);
    let key = await turnOn(old); await shot(p, 'auth-2-scan');
    await p.click('#authForm summary'); if (shots) await p.locator('.qr').screenshot({ path: path.join(shots, 'auth-qr.png') });
    await next('#auCode'); await p.fill('#auCode', wrong(key)); ok('a wrong first code is refused', /wrong or too old/.test(await failed())); await shot(p, 'auth-3-code');
    await p.fill('#auCode', codeFor(key, -1)); await next('.digits');
    const backup = (await p.textContent('.digits')).replace(/ /g, ''); await shot(p, 'auth-4-backup');
    ok('it is not on until the backup number was shown', /^\d{10}$/.test(backup) && !(await stored()).includes('SUP-07'));
    await p.click('#authForm [type=submit]'); await p.waitForFunction(() => /is on/.test(document.getElementById('auTitle').textContent));
    ok('key and backup number are not readable in storage', (await stored()).includes('SUP-07') && !(await stored()).includes(key) && !(await stored()).includes(backup));
    await p.click('#authForm [type=submit]'); await p.waitForTimeout(350);
    ok('Settings says it is on, and leaving wipes the steps', /^On/.test(await p.textContent('#authNow')) && await p.evaluate(() => !document.getElementById('authForm').innerHTML)); await shot(p, 'auth-5-settings');

    const change = async (from, to, code) => { await p.evaluate(() => { document.getElementById('setupMsg').innerHTML = ''; }); await p.fill('#oldPw', from); await p.fill('#newPw', to); await p.fill('#newPw2', to); if (code !== undefined) await p.fill('#pwCode', code); await p.click('#pwForm [type=submit]'); await p.waitForSelector('#setupMsg div'); return p.textContent('#setupMsg'); };
    const hash = () => p.evaluate(() => JSON.parse(localStorage.getItem('al.passwords'))['SUP-07'].hash), h0 = await hash();
    ok('password change without a code is refused', /Type all 6 numbers/.test(await change(old, pw2, '')) && await hash() === h0);
    ok('password change with a wrong code is refused', /wrong or too old/.test(await change(old, pw2, wrong(key))) && await hash() === h0);
    ok('password change with the right code works', /Password changed/.test(await change(old, pw2, codeFor(key))) && await hash() !== h0);
    const h1 = await hash();
    ok('the same code does not work twice', /wrong or too old/.test(await change(pw2, pw3, codeFor(key))) && await hash() === h1);
    for (let i = 0; i < 4; i++) await change(pw2, pw3, wrong(key));
    ok('five wrong codes start a wait, even with the right password', /Too many wrong attempts/.test(await change(pw2, pw3, codeFor(key, 1))) && await hash() === h1);
    await p.evaluate(() => localStorage.removeItem('al.throttle'));
    ok('the backup number works and turns the authenticator off', /used up/.test(await change(pw2, pw3, backup)) && await hash() !== h1 && !(await stored()).includes('SUP-07'));

    key = await turnOn(pw3); await next('#auCode'); await p.fill('#auCode', codeFor(key, -1)); await next('.digits'); await next('#auTitle:has-text("is on")'); await p.click('#authForm [type=submit]'); await p.waitForTimeout(350);
    await p.click('#authOpen'); await p.fill('#auPw', pw3); await next('#auCode'); await p.fill('#auCode', wrong(key));
    ok('turning it off needs a code too', /wrong or too old/.test(await failed()) && (await stored()).includes('SUP-07'));
    await p.fill('#auCode', codeFor(key)); await next('#auTitle:has-text("is off")'); ok('turning it off works with the code', !(await stored()).includes('SUP-07'));
    await p.click('#authForm [type=submit]'); await p.waitForTimeout(350);
    ok('password change asks for no code again', !(await p.isVisible('#pwCode')) && /Password changed/.test(await change(pw3, old)));
    key = await turnOn(old); await next('#auCode'); await p.fill('#auCode', codeFor(key, -1)); await next('.digits');
    const spare = (await p.textContent('.digits')).replace(/ /g, ''); await next('#auTitle:has-text("is on")'); await p.click('#authForm [type=submit]'); await p.waitForTimeout(350);
    const signIn = async () => { await p.fill('#supId', 'SUP-07'); await p.fill('#pw', old); await p.click('#loginBtn'); await p.waitForSelector('#loginCode', { state: 'visible' }); };
    const out = () => p.evaluate(() => document.getElementById('signOut').click());
    await out(); await signIn(); await shot(p, 'auth-6-signin');
    ok('the password alone does not sign in', !(await p.evaluate(() => localStorage.getItem('al.session') || sessionStorage.getItem('al.session'))) && !(await p.isVisible('#s-home')));
    await p.reload(); await p.waitForTimeout(550); ok('reloading does not skip the code', await p.isVisible('#pw') && !(await p.isVisible('#s-home')));
    await signIn(); await p.fill('#loginCode', wrong(key)); await p.click('#codeBtn'); await p.waitForSelector('#loginMsg .err');
    ok('a wrong code does not sign in', /wrong or too old/.test(await p.textContent('#loginMsg')) && !(await p.isVisible('#s-home')));
    await p.click('#codeBack'); ok('go back returns to the password', await p.isVisible('#pw') && !(await p.isVisible('#loginCode')));
    await signIn(); await p.fill('#loginCode', codeFor(key)); await p.click('#codeBtn'); await p.waitForSelector('#s-home.on'); ok('password and code sign in', true);
    await out(); await signIn(); await p.fill('#loginCode', spare); await p.click('#codeBtn'); await p.waitForSelector('#s-home.on');
    ok('the backup number signs in once and turns the authenticator off', /used up/.test(await p.textContent('#toast')) && !(await stored()).includes('SUP-07'));
    await p.setViewportSize({ width: 320, height: 568 }); await turnOn(old); ok('setup fits a 320 px wide phone', await noOverflow(p)); await shot(p, 'auth-320');
    await p.context().close();
  }

  async function updates() {
    const ctx = await browser.newContext(), p = await ctx.newPage(); watch(p);
    // Stand-in for the version before Update existed: old cache name, app.js served from the cache first.
    const now = swap;
    swap = (n, b) => n === 'sw.js' ? "self.addEventListener('install',e=>e.waitUntil(caches.open('anchorlog-v9').then(c=>c.add('./')).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>e.respondWith(caches.match(e.request).then(r=>e.request.mode!=='navigate'&&r||fetch(e.request))));" : b;
    await p.goto(base); await p.waitForFunction(() => navigator.serviceWorker.controller);
    swap = now; await p.reload();
    let keys = []; for (let i = 0; i < 40 && !(keys.length === 1 && keys[0].startsWith('anchorlog-app-')); i++) { await p.waitForTimeout(150); keys = await p.evaluate(() => caches.keys()); }
    ok('phones on the old version move to this one by themselves', keys.length === 1 && keys[0].startsWith('anchorlog-app-'), keys.join());
    await p.reload(); await p.waitForTimeout(300); ok('no update offered when current', !(await p.isVisible('#update')));
    await ctx.setOffline(true); await p.reload(); ok('opens offline', await p.isVisible('#s-login'));
    await p.goto(base + 'office.html'); ok('office page opens offline', await p.isVisible('#drop')); await ctx.setOffline(false); await p.goto(base);
    const v = /VERSION = '([\d.]+)'/.exec(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8'))[1];
    swap = (n, b) => /\.(html|js)$/.test(n) ? b.split(v).join('9.9') : b;
    await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update())); await p.waitForSelector('#update:not(.hide)');
    ok('new version waits for the person', /Version (?!9\.9)/.test(await p.textContent('#s-login .ver')));
    await p.reload(); await p.waitForSelector('#update:not(.hide)'); ok('until then the old version stays whole', !/9\.9/.test(await p.textContent('#s-login .ver')));
    await p.click('#doUpdate'); await p.waitForFunction(() => /9\.9/.test(document.querySelector('#s-login .ver').textContent));
    ok('Update switches to the new version', true); swap = now;
    await ctx.close();
  }

  const run = async (fn) => { try { await fn(); } catch (e) { ok(fn.name + ' finished', false, e.message.split('\n').slice(0, 3).join(' ')); } };
  const only = (process.argv[4] || '').split(',').filter(Boolean), pick = (fn) => !only.length || only.includes(fn.name); // optional: names of the groups to run
  await Promise.all([correcting, reports, lists, sending, account, dark, controls, failures, sizes, authenticator].filter(pick).map(run));
  if (pick(updates)) await run(updates); // on its own: it changes what the server sends
  ok('no page errors', !errors.length, errors.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); server.close(); process.exit(fail ? 1 : 0);
})();
