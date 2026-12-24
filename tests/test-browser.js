// End-to-end checks in Chromium at phone size (demo data only). Needs Playwright.
// Run: node tests/test-browser.js <repoDir> [screenshotDir] [group,group]
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { chromium, devices } = require('playwright');
const dir = path.resolve(process.argv[2]), shots = process.argv[3];
const VERSION = /VERSION = '([\d.]+)'/.exec(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8'))[1];
// The short lists from the template (7 people, 5 projects), for checks that count people.
const SMALL = { at: new Date().toISOString(), ...new Function(fs.readFileSync(path.join(dir, 'sample.js'), 'utf8') + '; return DEMO_FEW;')() };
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
    await ctx.addInitScript((v) => localStorage.setItem('al.version', v), VERSION);
    const page = await ctx.newPage(); page.setDefaultTimeout(10000); watch(page); await page.goto(base); await page.waitForTimeout(550);
    return page;
  }
  const logs = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('al.logs')));
  const shot = async (page, name) => { if (shots) await page.waitForTimeout(400); if (shots) await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true }); };
  const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const file = async (page, click) => { const [d] = await Promise.all([page.waitForEvent('download'), click()]); return { name: d.suggestedFilename(), path: await d.path() }; };
  const home = async (page) => { await page.evaluate("document.querySelector('.screen.on [data-go=home], #tabbar [data-go=home]').click()"); await page.waitForTimeout(550); };
  const tab = async (page, name) => { await page.click('#tabbar [data-go=' + name + ']'); await page.waitForTimeout(550); };
  const open = async (page, id) => { if (!await page.locator('.screen.on [data-entry="' + id + '"]').first().evaluate((d) => d.open)) await page.locator('.screen.on [data-entry="' + id + '"] summary').first().click(); };

  const go = async (page, name) => { await page.click('.menu [data-go=' + name + ']'); await page.waitForTimeout(550); };
  const next = async (page) => { await page.click('.screen.on .action [data-next]'); await page.waitForTimeout(350); };
  const to = async (page, kind, step) => { await page.evaluate(([k, s]) => { wizGo(k, s); }, [kind, step]); await page.waitForTimeout(320); };
  const at_ = (page) => page.locator('.screen.on form').getAttribute('data-now');
  const project = async (page) => { for (const box of ['#projectBox', '#clientBox']) if (await at_(page) === 'project') { await page.locator(box + ' [data-opt]').first().click(); await page.waitForTimeout(600); } };
  // Someone else signs in on the same phone.
  const as = async (page, id) => { await page.evaluate((x) => localStorage.setItem('al.session', JSON.stringify({ id: x, exp: Date.now() + 3600000 })), id); await page.reload(); await page.waitForTimeout(550); };
  const asks = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('al.requests')) || []);
  const send = async (page, why) => { await page.fill('#why', why); await page.click('#whySend'); await page.waitForSelector('#s-askok.on'); };
  // The admin says yes to everything that waits, then the supervisor is back.
  const approveAll = async (page, back = 'SUP-07') => { await as(page, await page.evaluate(() => localStorage.getItem('al.lists') ? 'ADMIN-05' : 'ADMIN-01')); while (await page.locator('#approveList [data-ask]').count()) { await page.locator('#approveList [data-ask]').first().click(); await page.click('#askYes'); await page.waitForSelector('#s-approve.on'); } await as(page, back); };
  const date = (days) => '[data-when="' + key(at(days, 12)) + '"]';
  const time = async (page, input, t) => { await page.locator(input).locator('xpath=..').click(); await page.fill('#clockText', t); await page.click('#clockSet'); await page.waitForTimeout(100); };
  const unfold = (page) => page.evaluate(() => { document.querySelectorAll('.screen.on details.note').forEach((d) => { d.open = true; }); });

  // The way a person goes through it: one question at a time, only tapping.
  async function journeys() {
    const p = await phone({ 'al.lists': SMALL, 'al.logs': [entry('z', 'EMP-1230', -2)] });
    const seen = () => p.evaluate(() => [...document.querySelectorAll('#s-home main button')].filter((b) => b.getBoundingClientRect().height).map((b) => b.textContent.trim()));
    ok('the first screen starts with three big buttons', /^Log hours.*,Bulk log.*,Site update/.test((await seen()).join()), (await seen()).join());
    await go(p, 'log'); ok('Log hours opens on one question', await p.textContent('#lQ') === 'Who worked?' && await p.locator('#logForm > section:visible').count() === 1 && !(await p.isVisible('#logForm .action')));
    ok('the last person logged comes first', /Priya Nair/.test(await p.locator('#results button').first().textContent()));
    await p.click('#results [data-emp=EMP-1103]'); await p.waitForTimeout(700); ok('choosing a person moves on by itself', await at_(p) === 'when' && /Ahmed Hassan/.test(await p.textContent('#lBy')));
    await p.click(date(-1)); await next(p); ok('then the hours, split over five pictures straight away', await at_(p) === 'work' && await p.locator('#split .pic:visible').count() === 5 && await p.locator('#split input:visible').count() === 5 && await p.isDisabled('#s-log [data-next]') && /10 h to share/.test(await p.textContent('#bd')));
    await p.click('#split .stepper:has(#onRope) [data-step="1"]'); ok('it says how much is left', /^9 h left to share/.test(await p.textContent('#bd')) && /Add 9 h/.test(await p.textContent('#split [data-fill=offRope]')));
    await p.click('#split [data-fill=offRope]'); ok('tapping a picture puts the rest there', await p.inputValue('#offRope') === '9' && await p.isEnabled('#s-log [data-next]')); await next(p);
    await p.click('#split [data-ot="1"]'); await p.click('#split .stepper:has(#ot) [data-step="1"]'); await p.waitForTimeout(500); ok('Yes to overtime fills in what comes after 9 hours, and plus stops there', await at_(p) === 'ot' && await p.inputValue('#ot') === '1');
    await next(p);
    ok('the last screen sums it up', await at_(p) === 'check' && /10 h.*Ahmed Hassan.*07:00 to 17:00.*Onshore on rope 1 h, Offshore on rope 9 h.*1 h normal/.test(await p.textContent('#lCheck')) && await p.isEnabled('#submitLog'), await p.textContent('#lCheck'));
    await p.click('[data-jump=when]'); await p.waitForTimeout(350); await time(p, '#end', '19:00'); await next(p);
    ok('a longer time asks for the extra hours, then comes straight back', await at_(p) === 'work' && /^2 h left/.test(await p.textContent('#bd'))); await p.click('#split .stepper:has(#offRope) [data-step="1"]'); await p.click('#split .stepper:has(#offRope) [data-step="1"]'); await next(p); ok('and is back at the check', await at_(p) === 'check');
    await p.goBack(); await p.waitForTimeout(400); ok('the phone\'s back button goes back one question', await at_(p) === 'ot', await at_(p));
    await to(p, 'log', 'check'); await p.click('#submitLog'); await p.waitForTimeout(400);
    let l = (await logs(p)).pop(); ok('saved in the same format as before', l.v === 2 && [l.onRope, l.onOther, l.offRope, l.offOther, l.training, l.ot].join() === '1,0,11,0,0,1' && l.empId === 'EMP-1103' && l.by === 'SUP-07');
    await home(p); ok('it shows on the first screen', /Done today 1 person/.test(await p.textContent('#dayTotal')) && await p.locator('#crew details').count() === 1);

    await go(p, 'bulk'); ok('Bulk log starts with the project', await p.textContent('#bQ') === 'Which project?');
    await p.click('[data-opt=bProject][data-v="P-24031"]'); await p.waitForTimeout(700); ok('then who worked', await at_(p) === 'who' && await p.isDisabled('#s-bulk [data-next]'));
    await p.click('#bAll'); ok('everyone can be chosen before the time is asked', await p.locator('#bList input:checked').count() === 3 && !(await p.locator('#bList .warn').count()));
    await next(p); ok('then the time', await at_(p) === 'when' && await p.isEnabled('#s-bulk [data-next]')); await p.click('#bulkWhen ' + date(-1));
    ok('someone already logged for that time is named', /Ahmed Hassan/.test(await p.textContent('#bClash')) && await p.isDisabled('#s-bulk [data-next]')); await shot(p, 'bulk-clash');
    await p.click('#leaveOut'); ok('and can be left out with one tap', !(await p.isVisible('#bClash')) && await p.isEnabled('#s-bulk [data-next]') && await p.locator('#bList input:checked').count() === 2);
    await to(p, 'bulk', 'when'); await p.click('#bulkWhen ' + date(0)); await to(p, 'bulk', 'who'); await p.click('#bAll'); await to(p, 'bulk', 'when'); await next(p); await p.fill('#bHours [data-f=onRope]', '6'); await p.click('#bHours [data-fill=onOther]'); await next(p); await p.click('#bHours [data-ot="0"]'); await p.waitForTimeout(700);
    ok('the crew check lists everyone', await at_(p) === 'check' && await p.locator('#bList [data-row]:visible').count() === 3 && await p.isEnabled('#submitBulk') && await p.locator('#bList input[type=checkbox]:visible').count() === 0, await p.textContent('#bulkHint'));
    await p.click('[data-adjust=EMP-1121]'); await time(p, '[data-own=EMP-1121] [data-f=end]', '12:00'); await p.fill('[data-own=EMP-1121] [data-f=onRope]', ''); await p.fill('[data-own=EMP-1121] [data-f=onOther]', '5'); await p.waitForTimeout(100);
    ok('one person can have different hours', await p.isEnabled('#submitBulk'));
    await p.click('#submitBulk'); await p.waitForTimeout(300); ok('all are saved', (await logs(p)).length === 5 && (await logs(p)).find((x) => x.empId === 'EMP-1121').onOther === 5);
    await home(p);

    await go(p, 'update'); ok('Site update asks for the shift first', await p.textContent('#uQ') === 'Which shift?');
    await p.click('#shift [data-v=Night]'); await next(p); await p.click('.screen.on .action', { position: { x: 100, y: 60 } }); ok('Next waits for an answer and says what is missing', await at_(p) === 'site' && /Type the job number/.test(await p.textContent('#updHint')));
    await p.fill('#uSite', 'Test tower'); await p.fill('#uJob', 'J9'); await next(p); await next(p); await p.click('#crewFromLogs'); await next(p); await p.fill('#uProgress', 'Windows done'); await p.click('#sendUpd'); await p.waitForTimeout(200);
    ok('and ends with the WhatsApp message', /Night shift.*Test tower.*J9.*Windows done/s.test(await p.textContent('#waText')));
    await home(p); ok('the button says it is done', await p.textContent('#hUpd') === 'Done today');
    await p.context().close();
  }

  // Choosing the date and turning the time wheel.
  async function times() {
    const old = entry('old', 'EMP-1103', -5), p = await phone({ 'al.lists': SMALL, 'al.logs': [old] }), wheel = async (k, n) => { await p.locator('[data-wheel=' + k + '] [data-n="' + n + '"]').evaluate((x) => { x.parentNode.scrollTop = [...x.parentNode.children].indexOf(x) * 46; }); await p.waitForTimeout(200); };
    await go(p, 'log'); await p.click('#results [data-emp=EMP-1057]'); await p.waitForTimeout(700); await project(p); if (await at_(p) !== 'when') await to(p, 'log', 'when');
    const days = p.locator('#logWhen .seg').first().locator('button'), label = (n) => at(n, 12).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    ok('the days are dates: today and the day before', await days.count() === 2 && (await days.nth(0).textContent()).includes(label(-1)) && (await days.nth(1).textContent()).includes(label(0)) && !/today|yesterday/i.test(await p.textContent('#logForm [data-in=when]')));
    await p.click('button.tile:has(#start)'); ok('tapping Start opens the wheel on that time', await p.isVisible('#clockSet') && (await p.locator('.wheel .on').allTextContents()).join(':') === '07:00' && await p.evaluate(() => document.activeElement.id !== 'clockText')); await shot(p, 'wheel');
    await wheel('h', 9); await wheel('m', 35); ok('turning it changes the time', await p.inputValue('#clockText') === '09:35');
    await p.locator('[data-wheel=h] [data-n="10"]').click(); await p.waitForTimeout(700); ok('a number can be tapped too', await p.inputValue('#clockText') === '10:35');
    await p.click('#sheet [data-close]'); ok('Cancel changes nothing', (await p.inputValue('#start')).endsWith('T07:00'));
    await p.click('button.tile:has(#start)'); await wheel('h', 8); await p.click('#clockSet'); ok('Set time keeps the date', await p.inputValue('#start') === key(at(0, 1)) + 'T08:00' && await p.textContent('#durLabel') === '9 h');
    for (const [typed, want] of [['730', '07:30'], ['6', '06:00'], ['6:05', '06:05'], ['0607', '06:07']]) { await time(p, '#start', typed); ok('typing ' + typed + ' gives ' + want, (await p.inputValue('#start')).endsWith('T' + want), await p.inputValue('#start')); }
    await p.click('button.tile:has(#start)'); ok('a typed minute stays on the wheel', (await p.locator('.wheel .on').allTextContents()).join(':') === '06:07');
    await p.fill('#clockText', '2575'); await p.click('#clockSet'); ok('a time that does not exist is refused', await p.isVisible('#clockErr') && await p.isVisible('#clockSet')); await p.fill('#clockText', '20:00'); await p.press('#clockText', 'Enter');
    ok('a finish before the start is on the next day', await p.inputValue('#end') === key(at(1, 1)) + 'T17:00' && /Next day/.test(await p.textContent('button.tile:has(#end)')) && await p.textContent('#durLabel') === '21 h');
    await time(p, '#end', '20:00'); ok('the same start and finish is stopped', await p.isVisible('#timeErr') && await p.isDisabled('#s-log [data-next]')); await time(p, '#end', '06:00');
    await p.click('#logWhen ' + date(-1)); ok('changing the date moves both', await p.inputValue('#start') === key(at(-1, 1)) + 'T20:00' && await p.inputValue('#end') === key(at(0, 1)) + 'T06:00');
    await next(p); await p.click('#split [data-fill=onRope]'); await next(p); await p.click('#split [data-ot="1"]'); await p.click('#split .stepper:has(#ot) [data-step="-1"]'); ok('overtime can be half an hour', await p.inputValue('#ot') === '0.5'); await next(p); await p.click('#submitLog'); await p.waitForTimeout(300);
    const l = (await logs(p)).pop(); ok('and is saved so', l.ot === 0.5 && l.onRope === 10 && l.start === at(-1, 20).toISOString() && l.end === at(0, 6).toISOString());
    // Older than a day: refused for a new entry, kept for a correction.
    await p.click('#s-logok [data-reset]'); await p.waitForTimeout(500); await p.click('#results [data-emp=EMP-1057]'); await to(p, 'log', 'when');
    await p.evaluate((d) => { const $ = (id) => document.getElementById(id); $('start').value = d + 'T07:00'; $('end').value = d + 'T17:00'; $('start').dispatchEvent(new Event('input', { bubbles: true })); }, key(at(-2, 1))); ok('two days back asks for the date', await p.textContent('#submitHint') === 'Choose the date' && await p.isDisabled('#s-log [data-next]'));
    await home(p); await p.evaluate(() => editEntry('old')); await p.waitForTimeout(500); await to(p, 'log', 'when'); ok('an old entry can keep its own date', await days.count() === 3 && await days.nth(0).getAttribute('aria-pressed') === 'true' && await p.isEnabled('#s-log [data-next]'));
    await p.context().close();
  }

  // The hours slider, the first 9 hours, and night and normal overtime.
  async function overtime() {
    const p = await phone({ 'al.lists': SMALL }), text = (s) => p.textContent(s), slide = async (id, v) => { await p.locator(id).evaluate((x, n) => { x.value = n; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); }, v); };
    await go(p, 'log'); await p.click('#results [data-emp=EMP-1103]'); await p.waitForTimeout(700); await p.click('#logWhen ' + date(-1));
    const seen = await p.locator('#lSlide').boundingBox(), bar = await p.locator('#s-log .action').boundingBox(); ok('the slider is in view without scrolling', seen.y + seen.height <= bar.y, seen.y + seen.height + ' ' + bar.y); await shot(p, 'slider');
    await p.mouse.move(seen.x + seen.width * 0.6, seen.y + 22); await p.mouse.down(); await p.mouse.move(seen.x + seen.width - 3, seen.y + 22, { steps: 6 }); await p.mouse.up();
    ok('sliding sets the finish from the start', await p.inputValue('#start') === key(at(-1, 1)) + 'T07:00' && await p.inputValue('#end') === key(at(-1, 1)) + 'T23:00' && await text('#durLabel') === '16 h', await p.inputValue('#end'));
    await slide('#lSlide', 7.5); ok('it goes in half hours', await text('#durLabel') === '7.5 h' && /14:30/.test(await text('button.tile:has(#end)')));
    await time(p, '#end', '02:00'); ok('the slider follows the wheel, also past 16 hours', await p.inputValue('#lSlide') === '19' && await p.getAttribute('#lSlide', 'max') === '24');
    await time(p, '#end', '16:00'); await next(p); await p.click('#split [data-fill=onRope]'); await next(p); ok('a 9 hour shift is not asked about overtime', await at_(p) === 'check');
    await p.click('[data-jump=ot]'); await p.waitForTimeout(350); ok('and cannot have any', await p.isDisabled('#split [data-ot="1"]') && /first 9 hours are normal work/.test(await text('#split [data-otbar]')));
    await to(p, 'log', 'when'); await time(p, '#end', '23:30'); await to(p, 'log', 'work'); await p.click('#split [data-fill=onRope]'); await next(p); ok('a longer shift says when overtime can start', await at_(p) === 'ot' && /start at 16:00/.test(await text('#split [data-otbar]')));
    await p.click('#split [data-ot="1"]'); const rows = () => p.locator('#split .otlist li').allTextContents();
    ok('it is split at 22:00 by itself', await p.inputValue('#ot') === '7.5' && (await rows()).join('|') === 'Normal overtime16:00 to 22:006 h|Night overtime22:00 to 23:301.5 h', (await rows()).join('|')); await shot(p, 'overtime'); ok('nothing is wider than the phone', await noOverflow(p));
    await p.fill('#ot', '8'); ok('more than that is stopped', await p.isDisabled('#s-log [data-next]') && /more than 7.5 h/.test(await text('#otErr'))); await p.fill('#ot', '7.5'); await next(p);
    ok('the check shows both kinds', /7.5 h \(6 h normal, 1.5 h night\)/.test(await text('#lCheck'))); await p.click('#submitLog'); await p.waitForTimeout(400); const l = (await logs(p)).pop(); ok('the saved entry keeps its shape', l.ot === 7.5 && !('otNight' in l));
    await p.evaluate(() => go('records')); await p.waitForTimeout(500); await p.evaluate(() => { document.querySelectorAll('#s-records details').forEach((d) => { d.open = true; }); }); ok('records count both', /Normal OT6 hNight OT1.5 h/.test(await text('#irataRows')));
    const csv = fs.readFileSync((await file(p, () => p.click('#exportCsv'))).path, 'utf8').split('\r\n').map((x) => x.replace(/^\ufeff/, '').slice(1, -1).split('","')), col = (n) => csv[1][csv[0].indexOf(n)];
    ok('the export has a column for each', col('OT hours (part of total)') === '7.5' && col('Normal OT hours') === '6' && col('Night OT hours') === '1.5', csv.join(' / '));
    const f = async (s, e, ot) => p.evaluate(([a, b, o]) => { const l = { start: a, end: b, ot: o }; return [normalOt(l), nightOt(l)].join(); }, [s.toISOString(), e.toISOString(), ot]);
    ok('night is 22:00 to 04:00, across midnight', await f(at(-1, 14), at(0, 5), 6) === '1,5' && await f(at(-1, 19), at(0, 5), 1) === '1,0' && await f(at(-1, 13), at(-1, 22), 2) === '2,0' && await f(at(-1, 18), at(0, 4), 1) === '0,1');
    await p.evaluate(() => go('home')); await p.waitForTimeout(500); await go(p, 'bulk'); await p.click('[data-opt=bProject][data-v="P-24031"]'); await p.waitForTimeout(700); await p.click('[data-pick=EMP-1121]'); await next(p); await slide('#bSlide', 12); ok('Bulk log has the slider too', await text('#bDur') === '12 h' && /19:00/.test(await text('button.tile:has(#bEnd)')));
    await next(p); await p.click('#bHours [data-fill=onRope]'); await next(p); await p.click('#bHours [data-ot="1"]'); ok('and the same overtime rule', await p.inputValue('#bHours [data-f=ot]') === '3' && /16:00 to 19:00/.test(await text('#bHours .otlist')));
    await p.context().close();
  }

  // Someone who is not on the project came in place of another worker.
  async function replacements() {
    const p = await phone({ 'al.lists': SMALL }), picked = () => p.textContent('#bCount');
    const openBulk = async () => { await go(p, 'bulk'); await p.click('[data-opt=bProject][data-v="P-24031"]'); await p.waitForTimeout(700); };
    await openBulk(); await p.click('[data-pick=EMP-1103]'); await p.click('#bAdd'); ok('Add another worker lists only people not already there', await p.locator('#addList [data-add]').count() === 4 && await p.locator('#addList [data-add=EMP-1103]').count() === 0); await shot(p, 'add-worker');
    await p.fill('#addFind', 'zzz'); ok('no match says what to do', /ask the office/.test(await p.textContent('#addList'))); await p.fill('#addFind', 'EMP-1057'); await p.click('#addList [data-add]'); await p.waitForTimeout(200);
    ok('they are added and ticked', await picked() === '2 of 4' && await p.isChecked('[data-pick=EMP-1057]') && /Added by you/.test(await p.textContent('[data-row=EMP-1057]')) && !(await p.isVisible('#sheet')));
    await p.click('#bNone'); ok('Clear unticks them but keeps them in the list', await picked() === '0 of 4'); await p.click('[data-pick=EMP-1103]'); await p.click('[data-pick=EMP-1057]');
    await p.reload(); await p.waitForTimeout(550); await go(p, 'bulk'); ok('they survive closing the app', await picked() === '2 of 4');
    await to(p, 'bulk', 'when'); await p.click('#bulkWhen ' + date(-1)); await p.click('#bulkWhen [data-when=night]'); await next(p); await p.click('#bHours [data-fill=onRope]'); await next(p); await p.click('#bHours [data-ot="0"]'); await p.waitForTimeout(700);
    ok('the Add button is not on the check', await at_(p) === 'check' && !(await p.isVisible('#bAdd')));
    const own = '[data-own=EMP-1057]'; await p.click('[data-adjust=EMP-1057]'); await time(p, own + ' [data-f=start]', '01:00'); await p.fill(own + ' [data-f=onRope]', '4');
    ok('a late start on a night shift is after midnight', await p.inputValue(own + ' [data-f=start]') === key(at(0, 1)) + 'T01:00' && await p.isEnabled('#submitBulk'), await p.textContent('#bulkHint')); await shot(p, 'replacement-check');
    await p.click('#submitBulk'); await p.waitForTimeout(300); const l = (await logs(p)).find((x) => x.empId === 'EMP-1057');
    ok('and is saved like anyone else', l.project === 'P-24031' && l.client === 'C-3201' && l.start === at(0, 1).toISOString() && l.end === at(0, 5).toISOString() && l.onRope === 4);
    await p.evaluate((id) => editEntry(id), l.id); await p.waitForTimeout(500); ok('correcting it keeps the project', await p.inputValue('#project') === 'P-24031' && await p.inputValue('#client') === 'C-3201' && await p.isEnabled('#submitLog'), await p.textContent('#submitHint'));
    // Own times follow the group's date, and the next day offers the same crew with the replacement.
    await p.evaluate(() => { go('home'); }); await p.waitForTimeout(500); await openBulk(); await p.click('#bAll'); await to(p, 'bulk', 'check'); await p.click('[data-adjust=EMP-1121]'); await time(p, '[data-own=EMP-1121] [data-f=start]', '09:00'); await to(p, 'bulk', 'when'); await p.click('#bulkWhen ' + date(-1));
    ok('changing the date moves everyone', await p.inputValue('[data-own=EMP-1121] [data-f=start]') === key(at(-1, 1)) + 'T09:00');
    await p.context().close();
    const p2 = await phone({ 'al.lists': SMALL, 'al.logs': [entry('a', 'EMP-1103', -1), entry('b', 'EMP-1057', -1)] }); await p2.click('[data-repeat]'); await p2.waitForTimeout(550); ok('the same crew keeps a replacement', await p2.textContent('#bCount') === '2 of 4' && await p2.isChecked('[data-pick=EMP-1057]')); await p2.context().close();
  }

  async function stages() {
    const p = await phone({ 'al.logs': [entry('a', 'EMP-1103', -1)] }), on = (s, n) => p.locator('#' + s + ' button').nth(n), draft = (k) => p.evaluate((x) => !!((JSON.parse(localStorage.getItem('al.drafts')) || {})['SUP-07'] || {})[x], k), tap = async (l) => { await l.click(); await p.waitForTimeout(350); };
    await go(p, 'log'); ok('stages not reached yet cannot be tapped', await p.locator('#lQSteps button').count() === 6 && await p.locator('#lQSteps button:enabled').count() === 1);
    await p.click('[data-x=log]'); await p.waitForTimeout(300); ok('the X goes home at once when nothing is filled in', await p.isVisible('#s-home') && !(await p.isVisible('#sheet')));
    await go(p, 'log'); await p.click('#results [data-emp=EMP-1057]'); await p.waitForTimeout(700); ok('after the person comes the project', await at_(p) === 'project'); await project(p); ok('and then the time', await at_(p) === 'when'); await next(p); await p.click('#split [data-fill=onRope]'); await next(p);
    await tap(on('lQSteps', 0)); ok('tapping a stage goes back to it', await at_(p) === 'who'); await tap(on('lQSteps', 4)); ok('and forward to one already reached', await at_(p) === 'ot' && await p.isDisabled('#lQSteps button:last-child'));
    await tap(on('lQSteps', 3)); await p.fill('#onRope', '3'); ok('a gap in the answers closes the stages after it', await on('lQSteps', 4).isDisabled()); await shot(p, 'stages');
    await p.click('[data-back=log]'); await p.waitForTimeout(350); ok('the arrow still goes back one question', await at_(p) === 'when' && !(await p.isVisible('#sheet'))); await tap(on('lQSteps', 3));
    await p.click('[data-x=log]'); ok('with answers, the X warns first', await p.isVisible('#sheet') && /home page/.test(await p.textContent('#sheet')) && /cleared/.test(await p.textContent('#sheet'))); await shot(p, 'leave');
    await p.click('#sheet [data-close]'); ok('staying keeps everything', await at_(p) === 'work' && await p.inputValue('#onRope') === '3');
    await p.click('[data-x=log]'); await p.goBack(); await p.waitForTimeout(350); ok('the phone\'s back button only closes the warning', !(await p.isVisible('#sheet')) && await at_(p) === 'work');
    await p.click('[data-x=log]'); await p.click('[data-leave]'); await p.waitForTimeout(500); ok('leaving goes home and clears it', await p.isVisible('#s-home') && !(await draft('log')));
    await go(p, 'log'); ok('the next one starts empty', await at_(p) === 'who' && await p.locator('#results [aria-pressed=true]').count() === 0 && await p.inputValue('#onRope') === '' && !(await p.isVisible('#logDraft')));
    await home(p); await go(p, 'bulk'); await p.click('[data-opt=bProject][data-v="P-24031"]'); await p.waitForTimeout(700); await p.click('[data-x=bulk]'); await p.click('[data-leave]'); await p.waitForTimeout(500); await go(p, 'bulk'); ok('the same for Bulk log', await at_(p) === 'project' && !(await p.inputValue('#bProject')) && !(await draft('bulk')));
    await home(p); await go(p, 'update'); await next(p); await p.fill('#uJob', 'ZZ1'); await p.click('[data-x=upd]'); await p.click('[data-leave]'); await p.waitForTimeout(500); await go(p, 'update'); ok('and for Site update', await at_(p) === 'day' && await p.inputValue('#uJob') !== 'ZZ1' && !(await draft('upd')));
    await home(p); await go(p, 'log'); await p.click('#results [data-emp=EMP-1057]'); await p.waitForTimeout(600); await home(p); await tab(p, 'records'); await open(p, 'a'); await p.click('#recList [data-act=edit][data-id=a]'); await p.waitForTimeout(500); await p.click('[data-x=log]'); ok('leaving a correction says the entry stays', /stays as it was/.test(await p.textContent('#sheet')));
    await p.click('[data-leave]'); await p.waitForTimeout(500); ok('and keeps the entry and the other unfinished one', (await logs(p))[0].onRope === 8 && await draft('log'));
    await p.context().close();
  }

  async function look() {
    const p = await phone({}); await tab(p, 'setup'); await unfold(p); const css = (e, k) => p.locator(e).first().evaluate((x, y) => getComputedStyle(x)[y], k);
    await p.click('[data-look=mode][data-v=dark]'); ok('dark mode can be chosen', await css('body', 'backgroundColor') === 'rgb(20, 21, 18)' && await p.locator('[data-v=dark]').getAttribute('aria-pressed') === 'true');
    await p.click('[data-look=colour][data-v=green]'); await p.reload(); await p.waitForTimeout(500);
    ok('mode and color are remembered', await css('body', 'backgroundColor') === 'rgb(20, 21, 18)' && await css('.bigwrap', 'backgroundColor') === 'rgb(105, 212, 140)');
    await tab(p, 'setup'); await unfold(p); await p.click('[data-look=mode][data-v=light]'); ok('light mode colors the top', await css('#s-setup .slab', 'backgroundColor') === 'rgb(105, 212, 140)' && await css('body', 'backgroundColor') === 'rgb(255, 255, 255)');
    // Every color has to stay readable with the dark text that goes on it.
    const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const low = await p.evaluate(() => Object.values(COLOURS).map((c) => c[1])).then((cs) => cs.filter((c) => (lum(c) + 0.05) / (lum('#15160F') + 0.05) < 7 || (lum(c) + 0.05) / (lum('#22231D') + 0.05) < 7)); ok('every color is easy to read', !low.length, low.join());
    await p.context().close();
  }

  async function correcting() {
    const p = await phone({ 'al.lists': SMALL, 'al.logs': [entry('a', 'EMP-1103', -1), entry('b', 'EMP-1121', -1), entry('c', 'EMP-1215', -1, { onRope: 5, onOther: 0, ot: 0, end: at(-1, 12).toISOString() })] });
    ok('home offers yesterday\'s crew', /Same crew as.*3 people/.test(await p.textContent('#repeat')));
    ok('home counts records not sent', /Send 3 records/.test(await p.textContent('#hSend')));
    await shot(p, '1-home');
    await p.click('[data-repeat]'); await p.waitForTimeout(550);
    ok('repeat fills the crew for today', await p.textContent('#bCount') === '3 of 3' && (await p.inputValue('#bStart')) === key(at(0, 7)) + 'T07:00');
    ok('someone with different hours keeps them', await p.locator('#bList [data-own]').count() === 1 && await p.inputValue('#bList [data-own="EMP-1215"] [data-f=onRope]') === '5');
    await shot(p, '2-repeat-crew');
    await p.click('#submitBulk'); await p.waitForTimeout(100);
    ok('repeat submits one entry each', (await logs(p)).length === 6);
    await home(p);
    ok('repeat offer goes away once logged', !(await p.isVisible('#repeat')));

    await go(p, 'log');
    await p.fill('#q', 'Ahmed'); await p.click('#results [data-emp]'); await p.waitForTimeout(600);
    ok('double logging blocked in the single form', /already logged/i.test(await p.textContent('#clash')) && await p.isDisabled('#submitLog'));
    await p.click('#logWhen ' + date(-1)); await p.click('#logWhen [data-when=night]');
    ok('night shortcut ends the next day', (await p.inputValue('#start')).endsWith('T19:00') && (await p.inputValue('#end')).endsWith('T05:00') && (await p.inputValue('#end')).slice(0, 10) > (await p.inputValue('#start')).slice(0, 10));
    await to(p, 'log', 'work'); await p.fill('#onRope', '6'); await p.click('#split [data-fill=onOther]');
    ok('fill puts the missing hours in one category', await p.inputValue('#onOther') === '4' && await p.isDisabled('#split [data-fill=onOther]'));
    await to(p, 'log', 'when'); await p.evaluate(() => { const $ = (id) => document.getElementById(id); $('start').value = '2099-01-01T07:00'; $('end').value = '2099-01-01T17:00'; $('start').dispatchEvent(new Event('input', { bubbles: true })); });
    ok('a start after today is blocked', /can't be after today/.test(await p.textContent('#submitHint')));
    await to(p, 'log', 'check'); await unfold(p); await p.fill('#remarks', 'half typed'); await p.reload(); await p.waitForTimeout(550); await go(p, 'log');
    ok('unfinished entry survives closing the app', await p.inputValue('#remarks') === 'half typed' && await p.inputValue('#onRope') === '6' && /Ahmed/.test(await p.textContent('#lBy')) && await at_(p) === 'when' && await p.isVisible('#logDraft'));
    await shot(p, '3-log');
    await p.click('#logDraft [data-fresh]');
    ok('start over clears it', await p.inputValue('#remarks') === '' && await p.isVisible('#q') && await p.evaluate(() => !JSON.parse(localStorage.getItem('al.drafts'))['SUP-07'].log));
    await p.fill('#q', 'Priya'); await p.click('#results [data-emp]'); await p.waitForTimeout(600); await to(p, 'log', 'check'); await unfold(p); await p.fill('#remarks', 'other draft');
    await home(p); await tab(p, 'records'); await open(p, 'a');
    await p.click('#recList [data-act=edit][data-id=a]'); await p.waitForTimeout(550);
    ok('correction opens with the saved values', await p.textContent('#t-log') === 'Change entry' && await at_(p) === 'check' && await p.inputValue('#onRope') === '8' && await p.inputValue('#project') === 'P-24031' && !(await p.isDisabled('#submitLog')), await p.textContent('#submitHint'));
    await p.click('[data-jump=work]'); await p.waitForTimeout(350); await p.fill('#onRope', '7'); await p.fill('#onOther', '3'); await next(p); await p.click('#submitLog'); await send(p, 'Wrong hours');
    ok('a correction waits, and the entry stays as it was', (await logs(p)).find((l) => l.id === 'a').onRope === 8 && (await asks(p)).length === 1); await approveAll(p);
    let a = (await logs(p)).find((l) => l.id === 'a');
    ok('correction replaces the entry and keeps the old values', a.onRope === 7 && a.was.length === 1 && a.was[0].onRope === 8 && !!a.changed && (await logs(p)).length === 6);
    await home(p); await go(p, 'log');
    ok('a correction does not disturb the unfinished entry', await p.inputValue('#remarks') === 'other draft' && await p.textContent('#t-log') === 'Log hours');
    await home(p); await tab(p, 'records'); await open(p, 'b');
    await p.click('#recList [data-act=remove][data-id=b]'); ok('removing asks in a panel first', await p.evaluate(() => document.getElementById('sheet').open)); await send(p, '<b>twice</b>'); await approveAll(p); await tab(p, 'records');
    ok('removed entry leaves the list and is kept with its reason', await p.locator('#recList [data-id=b]').count() === 0 && (await logs(p)).find((l) => l.id === 'b').void.why === '<b>twice</b>' && await p.locator('#removedList b').count() === 0);
    await p.click('#removedSum'); await open(p, 'b'); await p.click('[data-act=restore]'); await send(p, 'It was right'); await approveAll(p); await tab(p, 'records');
    ok('removed entry can be put back', await p.locator('#recList [data-id=b]').count() > 0 && !(await logs(p)).find((l) => l.id === 'b').void);
    await unfold(p); await p.click('#byDay'); ok('records group by day', await p.locator('#recList h3').count() === (at(-1, 7).getMonth() === at(0, 7).getMonth() ? 2 : 1));
    await p.fill('#recSearch', 'okafor'); ok('search narrows records', !/Ahmed/.test(await p.textContent('#recList')) && /John Okafor/.test(await p.textContent('#recList')));
    await p.fill('#recSearch', '');
    for (const s of ['home', 'log', 'bulk', 'update', 'records', 'setup', 'auth']) { await p.evaluate((n) => { go(n); }, s); await p.waitForTimeout(500); ok('no sideways scroll on ' + s, await noOverflow(p)); await shot(p, 'light-' + s); }
    await p.context().close();
  }

  async function reports() {
    const p = await phone({ 'al.logs': [entry('a', 'EMP-1103', 0), entry('b', 'EMP-1121', 0)], 'al.updates': [] });
    await go(p, 'update');
    await p.click('#shift [data-v=Day]'); await to(p, 'upd', 'site'); await p.fill('#uSite', 'Test site'); await p.fill('#uJob', 'J1'); await to(p, 'upd', 'crew'); await p.click('#crewFromLogs');
    ok('crew counts come from logged hours', await p.textContent('#crewTotal') === '02' && await p.inputValue('#uL2') === '1' && await p.inputValue('#uL1') === '1');
    await to(p, 'upd', 'done'); await p.fill('#uProgress', 'First'); await p.setInputFiles('#uPhotos', path.join(dir, 'icons/icon-192.png')); await p.click('#sendUpd'); await p.waitForTimeout(100);
    ok('photos are offered for sharing or explained', await p.isVisible('#sharePhotos') || await p.isVisible('#photoLater'));
    await home(p); await go(p, 'update');
    await p.click('#shift [data-v=Day]'); await to(p, 'upd', 'crew'); await p.fill('#uL3', '1'); await to(p, 'upd', 'done'); await p.fill('#uProgress', 'Again');
    ok('second report for the same job, date and shift is blocked', await p.isDisabled('#sendUpd') && /already saved/.test(await p.textContent('#updHint')));
    await to(p, 'upd', 'day'); await unfold(p); await p.click('[data-rep=edit]'); await p.waitForTimeout(550); await to(p, 'upd', 'done'); await p.fill('#uProgress', 'Corrected'); await p.click('#sendUpd'); await p.waitForTimeout(100);
    const u = await p.evaluate(() => JSON.parse(localStorage.getItem('al.updates')));
    ok('site update can be corrected', u.length === 1 && u[0].progress === 'Corrected' && u[0].was[0].progress === 'First' && u[0].photos === 1 && /Corrected/.test(await p.textContent('#waText')));
    await home(p); await go(p, 'update'); await to(p, 'upd', 'day'); await unfold(p); await p.click('[data-rep=open]');
    ok('old message can be opened again', /Job no: J1/.test(await p.textContent('#waText')));
    await p.context().close();
  }

  // Both sides of a request, signed in with the two test logins as a person would.
  async function approvals() {
    const p = await phone({ 'al.session': null, 'al.logs': null }), test = async (id) => { await p.click('[data-test=' + id + ']'); await p.waitForTimeout(600); };
    const out = async () => { await tab(p, 'setup'); await p.click('#signOut'); await p.waitForTimeout(200); }, find = async (id) => (await logs(p)).find((l) => l.id === id);
    ok('the test logins are on the sign-in screen', /SUP-01 · password supervisor-demo/.test(await p.textContent('#testLogins')) && /ADMIN-01 · password approver-demo/.test(await p.textContent('#testLogins'))); await shot(p, 'ap-login');
    await p.evaluate(() => { document.getElementById('loginTitle').textContent.startsWith('Create') && document.getElementById('switchMode').click(); }); await p.fill('#supId', 'admin-01'); await p.fill('#pw', 'approver-wrong'); await p.click('#loginBtn'); await p.waitForTimeout(200); ok('a wrong test password is refused', await p.isVisible('#s-login') && /wrong/.test(await p.textContent('#loginMsg')));
    await p.fill('#pw', 'approver-demo'); await p.click('#loginBtn'); await p.waitForTimeout(400); ok('typing the admin login works too', await p.isVisible('#s-approve'));
    ok('the admin starts on an empty list to check', await p.textContent('#t-approve') === 'Nothing to check' && await p.locator('#tabbar button:visible').count() === 3 && !(await p.isVisible('#tabbar [data-go=records]'))); await shot(p, 'ap-empty');
    await p.evaluate("go('log')"); await p.waitForTimeout(100); ok('an admin cannot reach the logging screens', await p.isVisible('#s-approve') && !(await p.isVisible('#s-log')));
    await p.click('#tabbar [data-go=setup]'); await p.waitForTimeout(300); ok('Settings says Admin and hides the backup', /ADMIN-01 · Admin/.test(await p.textContent('#sSub')) && !(await p.isVisible('#pickBackup')) && await p.locator('summary:has-text("Backup"):visible').count() === 0); await out();

    await test('SUP-01'); ok('the test supervisor has records', await p.isVisible('#s-home') && await p.textContent('#hWho') === 'Test Supervisor' && !(await p.isVisible('#hAsk')));
    await tab(p, 'records'); const ids = await p.locator('#recList details').evaluateAll((d) => d.slice(0, 3).map((x) => x.dataset.entry)), was = await find(ids[0]);
    await open(p, ids[0]); await shot(p, 'ap-entry'); await p.click('#recList [data-act=edit][data-id="' + ids[0] + '"]'); await p.waitForTimeout(500);
    ok('the button says it goes for approval', await p.textContent('#submitLog') === 'Send for approval'); await p.click('#submitLog'); ok('sending without a change is refused', /not changed anything/.test(await p.textContent('#logErr')) && !(await p.isVisible('#sheet')));
    await p.click('[data-jump=ot]'); await p.waitForTimeout(350); await to(p, 'log', 'check'); await unfold(p); await p.fill('#remarks', 'Left for the clinic'); await p.click('#submitLog');
    ok('a reason is needed', await p.isVisible('#sheet') && await p.isDisabled('#whySend')); await p.fill('#why', '   '); ok('spaces are not a reason', await p.isDisabled('#whySend')); await p.click('[data-why="Wrong hours"]'); await shot(p, 'ap-why'); await p.click('#whySend'); await p.waitForSelector('#s-askok.on'); await shot(p, 'ap-sent');
    ok('the supervisor is told it waits, and where the admin answers', /until an admin says yes/.test(await p.textContent('#s-askok')) && /same phone/.test(await p.textContent('#askOkHint')) && JSON.stringify(await find(ids[0])) === JSON.stringify(was));
    await p.click('#s-askok [data-go=home]'); await p.waitForTimeout(500); ok('the first screen shows what waits', /1 request waiting/.test(await p.textContent('#hAsk')));
    await tab(p, 'records'); await open(p, ids[0]); ok('a waiting entry cannot be changed again', /Waiting for approval/.test(await p.textContent('#recList [data-entry="' + ids[0] + '"]')) && await p.locator('#recList [data-act][data-id="' + ids[0] + '"]').count() === 0); await shot(p, 'ap-waiting');
    for (const [i, why] of [[1, 'Logged twice'], [2, '<img src=x onerror=alert(1)>']]) { await tab(p, 'records'); await open(p, ids[i]); await p.click('#recList [data-act=remove][data-id="' + ids[i] + '"]'); await send(p, why); await home(p); }
    ok('three requests wait and nothing is removed', (await asks(p)).length === 3 && !(await find(ids[1])).void); await tab(p, 'records'); await out();

    await test('ADMIN-01'); ok('the admin sees all three, oldest first', await p.textContent('#t-approve') === '3 requests to check' && /Change · Test Supervisor/.test(await p.locator('#approveList [data-ask]').first().textContent()) && await p.locator('#approveList img').count() === 0); await shot(p, 'ap-list');
    await p.locator('#approveList [data-ask]').first().click(); await p.waitForTimeout(350);
    ok('one request shows old and new values and the reason', await p.textContent('#askQ') === 'Change this entry?' && await p.locator('#askBody .changes > div').count() === 1 && /Note.*Left for the clinic/.test(await p.textContent('#askBody .changes')) && /Wrong hours/.test(await p.textContent('#askBody q')) && await noOverflow(p)); await shot(p, 'ap-one');
    await p.goBack(); await p.waitForTimeout(400); ok('the phone\'s back button returns to the list', await p.isVisible('#s-approve')); await p.locator('#approveList [data-ask]').first().click(); await p.click('#askYes'); await p.waitForTimeout(400);
    const now = await find(ids[0]); ok('yes changes the entry, and notes who approved it', now.remarks === 'Left for the clinic' && now.by === 'SUP-01' && now.at === was.at && now.was[0].remarks === was.remarks && now.ok.by === 'ADMIN-01' && now.ok.why === 'Wrong hours' && await p.textContent('#t-approve') === '2 requests to check');
    await p.locator('#approveList [data-ask]').first().click(); await p.click('#askYes'); await p.waitForTimeout(400); ok('yes to a removal removes it', (await find(ids[1])).void.why === 'Logged twice');
    await p.locator('#approveList [data-ask]').first().click(); await p.click('#askNo'); ok('no needs a reason too', await p.isDisabled('#whySend')); await shot(p, 'ap-no'); await p.click('[data-why="Hours are right"]'); await p.click('#whySend'); await p.waitForTimeout(400);
    ok('no leaves the entry alone', !(await find(ids[2])).void && !(await find(ids[2])).changed && await p.textContent('#t-approve') === 'Nothing to check');
    await p.click('#tabbar [data-go=asks]'); await p.waitForTimeout(300); ok('answers are kept', await p.locator('#asksList [data-ask]').count() === 3 && /Not approved/.test(await p.textContent('#asksList'))); await shot(p, 'ap-answered');
    await p.locator('#asksList [data-ask]').first().click(); ok('an answered one has no buttons', !(await p.isVisible('#askYes')) && !(await p.isVisible('#askCancel'))); await p.click('#askBackBtn'); await out();

    await test('SUP-01'); ok('the supervisor hears about the answers', /admin answered 3 requests/.test(await p.textContent('#hAsk'))); await shot(p, 'ap-news'); await p.click('#hAsk'); await p.waitForTimeout(300); ok('and sees each one', await p.locator('#asksList [data-ask]').count() === 3); await shot(p, 'ap-mine');
    await p.click('#asksBack'); await p.waitForTimeout(500); ok('read answers leave the first screen', !(await p.isVisible('#hAsk')));
    await tab(p, 'records'); await open(p, ids[2]); ok('a no shows on the entry, and it can be asked again', /Admin said no: Hours are right/.test(await p.textContent('#recList [data-entry="' + ids[2] + '"]')) && await p.isVisible('#recList [data-act=remove][data-id="' + ids[2] + '"]'));
    await p.click('#recList [data-act=remove][data-id="' + ids[2] + '"]'); await send(p, 'x'); await p.click('#s-askok [data-go=asks]'); await p.waitForTimeout(200); await p.locator('#asksList [data-ask]').first().click(); await p.click('#askCancel'); await p.waitForTimeout(300); ok('a request can be cancelled', (await asks(p)).pop().status === 'cancelled' && /Cancelled/.test(await p.textContent('#asksList')));
    ok('the password change asks for the test password', await p.evaluate(() => !(JSON.parse(localStorage.getItem('al.passwords')) || {})['SUP-01']));
    await p.context().close();

    // An answer never doubles someone up, and never lands on an entry that moved on.
    const q = await phone({ 'al.logs': [entry('a', 'EMP-1103', -1), entry('b', 'EMP-1103', -2, { by: 'SUP-12' }), entry('c', 'EMP-1215', -1)] });
    await q.evaluate(() => { const l = JSON.parse(localStorage.getItem('al.logs')), { id, by, at, ...v } = l[0], mk = (rid, log, next) => ({ id: rid, kind: 'change', logId: log.id, by: 'SUP-07', at: new Date().toISOString(), why: 'x', seenAt: log.at, before: log, next, status: 'waiting' }); localStorage.setItem('al.requests', JSON.stringify([mk('R1', l[0], { ...v, start: l[1].start, end: l[1].end }), { ...mk('R2', l[2], v), seenAt: '2020-01-01T00:00:00.000Z' }])); });
    await as(q, 'ADMIN-01'); await q.locator('[data-ask=R1]').click(); ok('a time that is taken cannot be approved', await q.isDisabled('#askYes') && /Already logged/.test(await q.textContent('#askBody')) && await q.isEnabled('#askNo')); await shot(q, 'ap-clash'); await q.click('#askBackBtn');
    await q.locator('[data-ask=R2]').click(); ok('nor a request about an older version', await q.isDisabled('#askYes') && /changed after the request/.test(await q.textContent('#askBody')));
    await q.setViewportSize({ width: 320, height: 568 }); ok('it fits a small phone', await noOverflow(q)); await q.context().close();

    // Phones that already have the 1.5 samples receive the test supervisor's, once.
    const o = await phone({ 'al.logs': [entry('sample-x', 'EMP-1103', -1, { sample: true }), entry('m', 'EMP-1215', -1)] }), n = (await logs(o)).length; ok('phones from before get the test supervisor\'s records only', n > 10 && (await logs(o)).filter((l) => l.by !== 'SUP-01').length === 2, n); await o.reload(); await o.waitForTimeout(300); ok('and only once', (await logs(o)).length === n); await o.context().close();

    // Company lists: the public passwords stop working, and an admin comes from the Role column.
    const c = await phone({ 'al.lists': SMALL, 'al.session': null }); ok('no test logins with company lists', !(await c.isVisible('#testLogins'))); await c.fill('#supId', 'ADMIN-01'); await c.fill('#pw', 'approver-demo'); await c.evaluate(() => { if (document.getElementById('loginTitle').textContent !== 'Sign in') document.getElementById('switchMode').click(); }); await c.fill('#pw', 'approver-demo'); await c.click('#loginBtn'); await c.waitForTimeout(300); ok('and their passwords do not work there', await c.isVisible('#s-login'));
    await as(c, 'ADMIN-05'); ok('a person marked Admin in the lists is one', await c.isVisible('#s-approve')); await c.context().close();
    const t = await phone({ 'al.session': { id: 'ADMIN-01', exp: Date.now() + 3600000 } }); await t.evaluate("go('setup')"); await unfold(t); const tpl = await file(t, () => t.click('#template')); const load = () => t.setInputFiles('#listFile', { name: 'l.xlsx', mimeType: '', buffer: fs.readFileSync(tpl.path) });
    await load(); await t.waitForSelector('#setupMsg .err'); ok('a test login cannot load company lists', /test login/.test(await t.textContent('#setupMsg'))); await as(t, 'SUP-07'); await t.evaluate("go('setup')"); await load(); await t.waitForSelector('#setupMsg .ok'); ok('the test logins are gone once lists are loaded', await t.evaluate(() => { const s = JSON.parse(localStorage.getItem('al.lists')).sup; return !s['SUP-01'] && !s['ADMIN-01'] && s['ADMIN-05'].admin === true; })); await t.context().close();
  }

  async function lists() {
    const p = await phone({ 'al.logs': [entry('s', 'EMP-1103', 0, { sample: true }), entry('a', 'EMP-1103', -1)] });
    await p.evaluate("go('setup')"); await unfold(p);
    const t = await file(p, () => p.click('#template'));
    await p.setInputFiles('#listFile', { name: 'lists.xlsx', mimeType: '', buffer: fs.readFileSync(t.path) }); await p.waitForSelector('#setupMsg .ok');
    ok('the template loads back, and samples are cleared', /7 employees, 5 projects, 3 supervisors, 1 admin/.test(await p.textContent('#setupMsg')) && (await logs(p)).map((l) => l.id).join() === 'a', await p.textContent('#setupMsg'));
    const csv = async (text) => { await p.setInputFiles('#listFile', { name: 'l.csv', mimeType: 'text/csv', buffer: Buffer.from(text) }); await p.waitForTimeout(150); return p.textContent('#setupMsg'); };
    ok('CSV with other headings, extra title row and quotes loads', /Loaded 3 employees/.test(await csv('Staff list 2026\nEmp No;Full Name;Position;Level;Assigned Projects\nx1;"Test; ""One""";Tech;3;p-24031\nx2;<img src=x onerror=alert(1)>;Tech;Level 2;\nx3;=Three;Tech;IRATA L1;P-24031,P-24022')), await p.textContent('#setupMsg'));
    ok('levels and projects are read', await p.evaluate(() => JSON.parse(localStorage.getItem('al.lists')).emp.map((e) => e.level + ':' + e.projects.join('+')).join()) === 'L3:P-24031,L2:,L1:P-24031+P-24022');
    ok('unknown project is refused and nothing changes', /not in the project list: P-9/.test(await csv('Employee ID,Name,Projects\nZ1,Z,P-9')) && await p.evaluate(() => JSON.parse(localStorage.getItem('al.lists')).emp.length) === 3);
    ok('missing name is reported by row', /employees row 3 needs an ID and a name/.test(await csv('Employee ID,Name\nZ1,Z\nZ2,')), await p.textContent('#setupMsg'));
    ok('file without headings is explained', /No list was found/.test(await csv('a,b\n1,2')));
    await p.evaluate("go('bulk')"); await p.waitForTimeout(550); await p.click('[data-opt=bProject][data-v="P-24022"]'); await p.waitForTimeout(400);
    ok('someone with no projects can go on any project, names shown as text', await p.locator('#bList [data-row]').count() === 2 && await p.locator('#bList img').count() === 0);
    await p.context().close();
  }

  // The made-up company: big enough to look real, consistent, and never in the way of a phone's own entries.
  async function samples() {
    const p = await phone({ 'al.logs': null }), all = await logs(p), ups = await p.evaluate(() => JSON.parse(localStorage.getItem('al.updates')));
    const seen = await p.evaluate(() => ({ emp: DEMO.emp, prj: DEMO.prj, sup: DEMO.sup, cli: DEMO.cli }));
    ok('the sample company has 63 people, 15 projects, 11 supervisors and an admin', seen.emp.length === 63 && Object.keys(seen.prj).length === 15 && Object.values(seen.sup).filter((x) => !x.admin).length === 11 && Object.values(seen.sup).filter((x) => x.admin).length === 1);
    ok('sample numbers are used once and point to something', new Set(seen.emp.map((e) => e.id)).size === 63 && seen.emp.every((e) => e.projects.length && e.projects.every((x) => seen.prj[x])) && Object.keys(seen.prj).every((x) => seen.prj[x].clients.every((c) => seen.cli[c]) && seen.emp.some((e) => e.projects.includes(x))));
    ok('every supervisor has records and site reports', all.length > 1000 && Object.keys(seen.sup).filter((s) => !seen.sup[s].admin).every((s) => all.some((l) => l.by === s) && ups.some((u) => u.by === s)), String(all.length));
    const hours = (l) => l.onRope + l.onOther + l.offRope + l.offOther + l.training, ends = {};
    ok('sample hours add up and are never in the future', all.every((l) => l.sample && Math.abs(hours(l) - (new Date(l.end) - new Date(l.start)) / 3600000) < 0.001 && l.ot <= hours(l) && new Date(l.at) <= new Date() && seen.prj[l.project].clients.includes(l.client)));
    ok('nobody is in two places at once', all.slice().sort((a, b) => a.start.localeCompare(b.start)).every((l) => { const free = !(ends[l.empId] > l.start); ends[l.empId] = l.end; return free; }));
    ok('the last crew is offered on the first screen', await p.locator('#repeat [data-repeat]').count() > 0); await shot(p, 'sample-home');
    await go(p, 'bulk'); ok('all projects can be tapped, the last used first', await p.locator('[data-opt=bProject]').count() === 15 && /P-240(31|22)/.test(await p.locator('[data-opt=bProject]').first().textContent())); await shot(p, 'sample-projects');
    await p.click('[data-opt=bProject][data-v="P-24031"]'); await p.waitForTimeout(700); ok('a big crew gets the search box', await p.isVisible('#bFilter')); await shot(p, 'sample-crew');
    await home(p); await go(p, 'log'); await shot(p, 'sample-people'); await home(p); await tab(p, 'records'); ok('Records is full, and samples are never sent', await p.locator('#recList details').count() > 50 && await p.isDisabled('#sendOffice')); await shot(p, 'sample-records');
    await p.context().close();

    // A phone from an earlier version: its own entries stay, and win over a sample for the same person and time.
    const own = [entry('mine', 'EMP-1103', -1), entry('mine2', 'EMP-1215', -2, { at: at(-2, 18).toISOString() })], gone = entry('s2', 'EMP-1103', -40, { sample: true, void: { at: at(-39, 9).toISOString(), why: 'x' }, changed: at(-39, 9).toISOString() });
    const q = await phone({ 'al.logs': [entry('s1', 'EMP-1057', -30, { sample: true }), gone, ...own], 'al.updates': [{ v: 2, id: 'u1', by: 'SUP-12', sample: true }, { v: 2, id: 'keep', by: 'SUP-12' }] }), after = await logs(q);
    ok('an older phone gets the bigger samples and keeps its own entries', after.length > 1000 && !after.some((l) => l.id === 's1') && [gone, ...own].every((x) => JSON.stringify(after.find((l) => l.id === x.id)) === JSON.stringify(x)));
    ok('samples never overlap its own entries', !after.some((l) => l.sample && !l.void && own.some((o) => o.empId === l.empId && o.start < l.end && o.end > l.start)));
    const kept = await q.evaluate(() => JSON.parse(localStorage.getItem('al.updates')).filter((u) => !u.id.startsWith('sample-')).map((u) => u.id).join()); ok('the same for site reports', kept === 'keep', kept);
    await q.reload(); await q.waitForTimeout(550); ok('and it happens only once', (await logs(q)).length === after.length); await q.context().close();
    const c = await phone({ 'al.lists': SMALL, 'al.logs': [entry('s1', 'EMP-1057', -3, { sample: true })] }); ok('a phone with company lists gets no samples', (await logs(c)).length === 1); await c.context().close();
    const e = await phone({ 'al.logs': [entry('a', 'EMP-1103', -3)] }); ok('a phone without old samples is left alone', (await logs(e)).length === 1); await e.context().close();
  }

  let office = null;
  async function sending() {
    const p = await phone({ 'al.logs': [entry('a', 'EMP-1103', 0), entry('b', 'EMP-1121', 0, { void: { at: at(0, 1).toISOString(), why: 'x' }, changed: at(0, 1).toISOString() }), entry('n', 'EMP-1215', 0, { remarks: '=1+1', project: 'P-24052', client: 'C-3260' })] });
    await tab(p, 'records'); await unfold(p);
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
    await o.selectOption('#period', at(0, 1).getFullYear() + '-Q' + (Math.floor(at(0, 1).getMonth() / 3) + 1)); ok('quarter view has three month columns', (await o.locator('#grid th').count()) === 5 + 5 + 3);
    const [d] = await Promise.all([o.waitForEvent('download'), o.click('#book')]); if (shots) fs.copyFileSync(await d.path(), path.join(shots, 'office.xlsx'));
    await ctx.close();
  }

  async function account() {
    const p = await phone({ 'al.session': null });
    ok('a new phone can load lists before signing in', await p.isVisible('#firstLists'));
    ok('a phone without passwords opens on creating one', /Create/.test(await p.textContent('#loginTitle'))); await p.fill('#supId', 'sup07'); await p.fill('#pw', 'first-password'); await p.fill('#pw2', 'first-password'); await p.click('#loginBtn'); await p.waitForSelector('#s-home.on');
    await tab(p, 'setup'); ok('Settings has no password boxes, only a way to the steps', await p.locator('#s-setup #oldPw').count() === 0); await p.click('[data-go=pass]'); await p.waitForTimeout(400);
    await p.fill('#oldPw', 'wrong'); await next(p); await p.waitForSelector('#passErr:not(.hide)');
    ok('password change stops at the first step without the current password', await at_(p) === 'old' && /current password is wrong/.test(await p.textContent('#passErr')) && !(await p.isVisible('#newPw')));
    await p.fill('#oldPw', 'first-password'); await p.press('#oldPw', 'Enter'); await p.waitForSelector('#newPw:visible');
    await p.fill('#newPw', 'short'); ok('a short password is refused in plain words', await p.isDisabled('#s-pass [data-next]') && /5 more letters/.test(await p.textContent('#passHint')));
    await p.fill('#newPw', 'first-password'); ok('so is the old one again', await p.isDisabled('#s-pass [data-next]'));
    await p.fill('#newPw', 'second-password'); await next(p); await p.fill('#newPw2', 'second-passwerd'); ok('and two that differ', await p.isDisabled('#passSave'));
    await p.click('#s-pass [data-back]'); await p.waitForTimeout(350); ok('back goes one step', await at_(p) === 'new'); await next(p);
    await p.fill('#newPw2', 'second-password'); await p.click('#passSave'); await p.waitForSelector('#s-passok.on'); await p.click('#s-passok .btn');
    await p.evaluate("go('pass')"); ok('typed passwords are not kept', await p.evaluate(() => !document.getElementById('oldPw').value && !document.getElementById('newPw').value));
    await p.evaluate(() => { document.getElementById('newPw').value = document.getElementById('newPw2').value = 'sneaky-password'; wizGo('pass', 'again'); document.getElementById('oldPw').value = 'guess'; document.getElementById('passForm').requestSubmit(); }); await p.waitForSelector('#passErr:not(.hide)');
    ok('jumping to the last step still needs the current password', await p.isVisible('#s-pass')); await p.evaluate("go('setup')");
    await p.evaluate("document.getElementById('signOut').click()");
    ok('lists cannot be swapped from sign-in once a password exists', await p.evaluate(() => { setLoginHelp(); return document.getElementById('firstLists').classList.contains('hide'); }));
    await p.fill('#supId', 'SUP-07'); await p.fill('#pw', 'second-password'); await p.click('#loginBtn'); await p.waitForSelector('#s-home.on');
    ok('new password signs in', true);
    await p.evaluate("go('setup')"); await unfold(p); await p.click('#clearAll'); await p.fill('#clearPw', 'nope'); await p.click('#clearYes'); await p.waitForSelector('#setupMsg .err');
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
    ok('first screen shows today\'s work', /1 person/.test(await p.textContent('#dayTotal')) && await p.locator('#crew details').count() === 1, await p.textContent('#dayTotal'));
    await go(p, 'log'); await p.fill('#q', 'priya'); await p.click('#results [data-emp]'); await p.waitForTimeout(600);
    await to(p, 'log', 'when'); await p.click(date(0)); await time(p, '#start', '07:00'); await time(p, '#end', '09:30');
    ok('big times follow the picker', /07:00/.test(await p.textContent('#logForm .tile:first-child b')) && await p.textContent('#durLabel') === '2.5 h');
    await next(p);
    const plus = '#split .stepper:has(#onRope) [data-step="1"]'; await p.click(plus); await p.click(plus); await p.click(plus);
    ok('plus stops on the exact total', await p.inputValue('#onRope') === '2.5' && /2.5 h of 2.5 h/.test(await p.textContent('#bd')));
    await p.click('#split .stepper:has(#onRope) [data-step="-1"]'); ok('minus takes an hour off', await p.inputValue('#onRope') === '1.5');
    await to(p, 'log', 'check'); ok('the last screen says what is wrong', await p.isDisabled('#submitLog') && /must add up to 2.5 h/.test(await p.textContent('#submitHint')));
    await p.click('#submitHint'); await p.waitForTimeout(350); ok('and tapping it goes there', await at_(p) === 'work'); await p.click('#split [data-fill=training]'); await to(p, 'log', 'project');
    ok('one client is filled in without asking', await p.inputValue('#project') === 'P-24022' && await p.locator('[data-opt=client]').count() === 2);
    await p.click('[data-opt=client][data-v="C-3152"]'); await p.waitForTimeout(600); ok('choosing the last thing moves to the check', await at_(p) === 'check'); await p.click('[data-jump=project]'); await p.waitForTimeout(350); ok('a chosen row folds the list and offers Change', await p.locator('[data-opt=client]').count() === 1 && /Change/.test(await p.textContent('#clientBox')));
    await p.click('[data-opt=client]'); ok('Change opens the list again', await p.locator('[data-opt=client]').count() === 2); await p.click('[data-opt=client][data-v="C-3150"]'); await p.waitForTimeout(700);
    // Storage full: the entry is not lost and nothing claims it was saved.
    await p.evaluate(() => { const real = Storage.prototype.setItem; window.__real = real; Storage.prototype.setItem = function (k, v) { if (k === 'al.logs') throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }; });
    await p.click('#submitLog'); ok('a full phone gets the Not saved screen', await p.isVisible('#fault') && await p.textContent('#faultTitle') === 'Not saved' && (await logs(p)).length === 2);
    await shot(p, 'error-storage');
    await p.evaluate(() => { Storage.prototype.setItem = window.__real; }); await p.click('#faultMain');
    ok('the form is still filled in afterwards', await p.inputValue('#training') === '1' && await p.isEnabled('#submitLog')); await p.click('#submitLog'); await p.waitForTimeout(300);
    ok('trying again saves it', (await logs(p)).length === 3 && await p.isVisible('#s-logok') && /Priya Nair, 2.5 h/.test(await p.textContent('#logOkWho')));
    await p.goBack(); await p.waitForTimeout(550); ok('after saving, the phone\'s back button returns to the first screen', await p.isVisible('#s-home'));
    await go(p, 'bulk'); await p.goBack(); await p.waitForTimeout(550); ok('and works again after that', await p.isVisible('#s-home'));
    await open(p, 'a'); await p.click('#crew [data-act=remove][data-id=a]'); await p.click('[data-why="Wrong person"]'); await p.click('#whySend'); await p.waitForSelector('#s-askok.on'); await approveAll(p);
    ok('removing works from the first screen, with a reason', (await logs(p)).find((l) => l.id === 'a').void.why === 'Wrong person' && await p.locator('#crew [data-entry=a]').count() === 0);
    await p.evaluate(() => { const l = JSON.parse(localStorage.getItem('al.logs')); delete l.find((x) => x.id === 'a').void; localStorage.setItem('al.logs', JSON.stringify(l)); }); await p.reload(); await p.waitForTimeout(550);
    await go(p, 'log'); await p.fill('#q', 'Ahmed'); await p.click('#results [data-emp]'); await p.waitForTimeout(600);
    await p.click('#clash [data-see]'); await p.waitForTimeout(700); ok('an overlap links to the entry in the way', await p.isVisible('#s-records') && await p.locator('#recList [data-entry=a]').evaluate((d) => d.open));
    await unfold(p); await p.fill('#recSearch', 'zzz'); ok('an empty search says so', /Nothing matches "zzz"/.test(await p.textContent('#recList')));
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
      const look = async (s) => {
        if (!await noOverflow(p)) wide.push(s);
        small.push(...await p.evaluate((n) => [...document.querySelectorAll('.screen.on button, .screen.on select, .screen.on input:not([type=checkbox]), .screen.on summary, #tabbar button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && !b.matches('.next') && (r.height < 36 || r.width < 36); }).map((b) => n + ':' + (b.id || b.textContent.trim())), s));
        await shot(p, w + '-' + s);
      };
      for (const s of ['home', 'records', 'setup', 'pass', 'auth']) { await p.evaluate((n) => { go(n); }, s); await p.waitForTimeout(350); await unfold(p); await look(s); }
      await p.evaluate(() => { go('log'); pickEmp('EMP-1230'); });
      for (const s of ['who', 'when', 'work', 'ot', 'project', 'check']) { await to(p, 'log', s); if (s === 'work') await p.click('#split .stepper:has(#onRope) [data-step="1"]'); if (s === 'ot') await p.click('#split [data-ot="1"]'); await look('log-' + s); }
      await p.evaluate(() => { go('bulk'); }); await p.click('[data-opt=bProject][data-v="P-24031"]'); await p.waitForTimeout(600);
      for (const s of ['project', 'when', 'who', 'work', 'ot', 'check']) { await to(p, 'bulk', s); if (s === 'who') { await p.click('#bAll'); await p.click('[data-pick="EMP-1121"]'); } if (s === 'check') await p.click('[data-adjust="EMP-1215"]'); await look('bulk-' + s); }
      await p.evaluate(() => { go('update'); }); for (const s of ['day', 'site', 'times', 'crew', 'done']) { await to(p, 'upd', s); await look('upd-' + s); }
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
    const failed = async () => { await p.click('#authForm [type=submit]'); await p.waitForSelector('#auMsg:not(.hide)'); return p.textContent('#auMsg'); };
    const stored = () => p.evaluate(() => localStorage.getItem('al.authenticator') || '');
    const onward = async () => { await next('.todo'); await shot(p, 'auth-3-paste'); await next('#auCode'); };
    const turnOn = async (pw) => {
      await p.evaluate("go('setup')"); await p.click('[data-go=auth]'); await p.fill('#auPw', pw); await next('#auCopy');
      const key = (await p.textContent('.digits.key')).replace(/ /g, '');
      return key;
    };
    await tab(p, 'setup'); ok('authenticator starts off, and no code is asked', /^Off/.test(await p.textContent('#authNow')));
    await p.click('[data-go=auth]'); await p.waitForTimeout(350); await shot(p, 'auth-1-password');
    await p.fill('#auPw', 'nope nope nope'); ok('turning it on needs the right password', /password is wrong/.test(await failed()));
    await p.click('#s-auth .back'); await p.waitForTimeout(350);
    let key = await turnOn(old); await shot(p, 'auth-2-scan');
    await p.click('#authForm summary'); ok('nothing covers the picture to scan', await p.evaluate(() => document.querySelector('.qr').getBoundingClientRect().bottom <= document.querySelector('#authForm .action').getBoundingClientRect().top)); await shot(p, 'auth-2b-qr'); if (shots) await p.locator('.qr').screenshot({ path: path.join(shots, 'auth-qr.png') });
    await onward(); await p.fill('#auCode', wrong(key)); ok('a wrong first code is refused', /wrong or too old/.test(await failed())); await shot(p, 'auth-3-code');
    await p.fill('#auCode', codeFor(key, -1)); await next('.digits');
    const backup = (await p.textContent('.digits')).replace(/ /g, ''); await shot(p, 'auth-4-backup');
    ok('it is not on until the backup number was shown', /^\d{10}$/.test(backup) && !(await stored()).includes('SUP-07'));
    await p.click('#authForm [type=submit]'); await p.waitForFunction(() => /^It is on/.test(document.getElementById('auTitle').textContent));
    ok('key and backup number are not readable in storage', (await stored()).includes('SUP-07') && !(await stored()).includes(key) && !(await stored()).includes(backup));
    await p.click('#authForm [type=submit]'); await p.waitForTimeout(350);
    ok('Settings says it is on, and leaving wipes the steps', /^On/.test(await p.textContent('#authNow')) && await p.evaluate(() => !document.getElementById('authForm').innerHTML)); await shot(p, 'auth-5-settings');

    // Goes through the password steps; stops and returns the message when a step refuses.
    const change = async (from, to, code) => {
      await p.evaluate("go('setup')"); await p.click('[data-go=pass]'); await p.waitForTimeout(350);
      const step = async () => { const was = await at_(p); await p.click('#s-pass [data-next]', { timeout: 4000 }); await p.waitForFunction((w) => document.getElementById('passForm').dataset.now !== w || !document.getElementById('passErr').classList.contains('hide'), was); return await p.isVisible('#passErr') ? p.textContent('#passErr') : ''; };
      let bad; await p.fill('#oldPw', from); if ((bad = await step())) return bad;
      if (await at_(p) === 'code') { asked = true; if (!code) return await p.isDisabled('#s-pass [data-next]') ? p.textContent('#passHint') : 'let through'; await p.fill('#passCode', code); if (code.length === 6) await shot(p, 'auth-7-change'); if ((bad = await step())) return bad; } else asked = false;
      await p.fill('#newPw', to); if ((bad = await step())) return bad;
      await p.fill('#newPw2', to); await p.click('#passSave'); await p.waitForSelector('#s-passok.on'); return p.textContent('#s-passok');
    };
    let asked;
    const hash = () => p.evaluate(() => JSON.parse(localStorage.getItem('al.passwords'))['SUP-07'].hash), h0 = await hash();
    ok('password change without a code is refused', /Type all 6 numbers/.test(await change(old, pw2, '')) && await hash() === h0);
    ok('password change with a wrong code is refused', /wrong or too old/.test(await change(old, pw2, wrong(key))) && await hash() === h0);
    const used = codeFor(key); // kept, because the clock may move to the next code during the test
    ok('password change with the right code works', /Password changed/.test(await change(old, pw2, used)) && await hash() !== h0);
    const h1 = await hash();
    ok('the same code does not work twice', /wrong or too old/.test(await change(pw2, pw3, used)) && await hash() === h1);
    await p.evaluate(() => { document.getElementById('newPw').value = document.getElementById('newPw2').value = 'sneaky-password'; wizGo('pass', 'again'); document.getElementById('passForm').requestSubmit(); }); await p.waitForSelector('#passErr:not(.hide)');
    ok('jumping over the code step is refused', await hash() === h1);
    await p.evaluate(() => localStorage.removeItem('al.throttle'));
    for (let i = 0; i < 5; i++) await change(pw2, pw3, wrong(key));
    ok('five wrong codes start a wait, even with the right password', /Too many wrong attempts/.test(await change(pw2, pw3, codeFor(key, 1))) && await hash() === h1);
    await p.evaluate(() => localStorage.removeItem('al.throttle'));
    ok('the backup number works and turns the authenticator off', /used up/.test(await change(pw2, pw3, backup)) && await hash() !== h1 && !(await stored()).includes('SUP-07'));

    key = await turnOn(pw3); await onward(); await p.fill('#auCode', codeFor(key, -1)); await next('.digits'); await next('#auTitle:has-text("It is on")'); await p.click('#authForm [type=submit]'); await p.waitForTimeout(350);
    await p.click('[data-go=auth]'); await p.fill('#auPw', pw3); await next('#auCode'); await p.fill('#auCode', wrong(key));
    ok('turning it off needs a code too', /wrong or too old/.test(await failed()) && (await stored()).includes('SUP-07'));
    await p.fill('#auCode', codeFor(key)); await next('#auTitle:has-text("is off")'); ok('turning it off works with the code', !(await stored()).includes('SUP-07'));
    await p.click('#authForm [type=submit]'); await p.waitForTimeout(350);
    ok('password change asks for no code again', /Password changed/.test(await change(pw3, old)) && !asked);
    key = await turnOn(old); await onward(); await p.fill('#auCode', codeFor(key, -1)); await next('.digits');
    const spare = (await p.textContent('.digits')).replace(/ /g, ''); await next('#auTitle:has-text("It is on")'); await p.click('#authForm [type=submit]'); await p.waitForTimeout(350);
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
    ok('a first visit has no loading screen', !(await p.isVisible('#loadingNew')));
    await p.evaluate(() => { localStorage.removeItem('al.version'); localStorage.setItem('al.passwords', '{}'); });
    swap = now; await p.reload();
    let keys = []; for (let i = 0; i < 40 && !(keys.length === 1 && keys[0].startsWith('anchorlog-app-')); i++) { await p.waitForTimeout(150); keys = await p.evaluate(() => caches.keys()); }
    ok('someone coming from a version before this one sees it too', await p.isVisible('#loadingNew')); await p.waitForSelector('#loadingNew', { state: 'hidden' });
    ok('phones on the old version move to this one by themselves', keys.length === 1 && keys[0].startsWith('anchorlog-app-'), keys.join());
    await p.reload(); await p.waitForTimeout(300); ok('no update offered when current', !(await p.isVisible('#update')));
    await ctx.setOffline(true); await p.reload(); ok('opens offline', await p.isVisible('#s-login'));
    await p.goto(base + 'office.html'); ok('office page opens offline', await p.isVisible('#drop')); await ctx.setOffline(false); await p.goto(base);
    const v = VERSION;
    swap = (n, b) => /\.(html|js)$/.test(n) ? b.split(v).join('9.9') : b;
    await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update())); await p.waitForSelector('#update:not(.hide)');
    ok('new version waits for the person', /Version (?!9\.9)/.test(await p.textContent('#s-login .ver')));
    await p.reload(); await p.waitForSelector('#update:not(.hide)'); ok('until then the old version stays whole', !/9\.9/.test(await p.textContent('#s-login .ver')));
    const began = Date.now(); await p.click('#doUpdate'); await p.waitForTimeout(200); ok('Update shows the loading screen at once', await p.isVisible('#loadingNew'));
    await p.waitForFunction(() => /9\.9/.test(document.querySelector('#s-login .ver').textContent));
    ok('Update switches to the new version', true); ok('the loading screen goes on over the reload', await p.isVisible('#loadingNew')); if (shots) await p.screenshot({ path: path.join(shots, 'updating.png') });
    await p.waitForSelector('#loadingNew', { state: 'hidden' }); const took = Date.now() - began; ok('it lasts 4 to 7 seconds, then the app is there', took > 4000 && took < 7000 && await p.isVisible('#s-login'), took);
    await p.reload(); await p.waitForTimeout(200); ok('and does not come back', !(await p.isVisible('#loadingNew'))); swap = now;
    await ctx.close();
  }

  const run = async (fn) => { try { await fn(); } catch (e) { ok(fn.name + ' finished', false, e.message.split('\n').slice(0, 3).join(' ')); } };
  const only = (process.argv[4] || '').split(',').filter(Boolean), pick = (fn) => !only.length || only.includes(fn.name); // optional: names of the groups to run
  await Promise.all([samples, journeys, times, overtime, replacements, stages, look, correcting, approvals, reports, lists, sending, account, dark, controls, failures, sizes, authenticator].filter(pick).map(run));
  if (pick(updates)) await run(updates); // on its own: it changes what the server sends
  ok('no page errors', !errors.length, errors.join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); server.close(); process.exit(fail ? 1 : 0);
})();
