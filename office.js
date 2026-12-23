{
// Office page: joins the files supervisors send into one timesheet for operations (by project)
// and accounts (by employee). Everything stays in this page's memory.
const $ = (id) => document.getElementById(id);
let logs = [], reports = [], sources = {}; // sources: supervisor id -> their newest file
let period = '', view = 'emp';
let lists = null; // the company lists, when loaded: who controls what
const VIEWS = { emp: 'By employee', prj: 'By project', irata: 'IRATA hours', site: 'Site updates', all: 'All entries' };
const when = (iso) => iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

function reportTable(list) {
  return [['Date', 'Shift', 'Site', 'Job no', 'L3', 'L2', 'L1', 'Total crew', 'Mandays this month', 'Progress', 'Remarks', 'Sent by'],
    ...list.slice().sort((a, b) => a.date.localeCompare(b.date)).map((u) => [u.date, u.shift, u.site, u.job, u.l3, u.l2, u.l1, u.crew, u.mandays, u.progress, u.remarks, u.byName + ' (' + u.by + ')'])];
}
const reportsIn = (p) => reports.filter((u) => inPeriod(u.date + 'T12:00', p));
// The same person logged for overlapping times, usually by two supervisors.
function overlaps(rows) {
  const out = [];
  groupRows(rows, (r) => r.empId).forEach(([, g]) => {
    g.sort((a, b) => a.start.localeCompare(b.start));
    g.forEach((r, i) => { for (let j = i + 1; j < g.length && g[j].start < r.end; j++) out.push([r, g[j]]); });
  });
  return out;
}
// Hours a supervisor logged for a person or project they do not control, going by the company lists loaded now.
function outside(rows) {
  if (!lists) return [];
  const reach = {};
  return rows.filter((r) => {
    if (!lists.sup[r.by]) return true;
    const a = reach[r.by] = reach[r.by] || accessOf(lists, r.by), e = lists.emp.find((x) => x.id === r.empId);
    return a.limited && !(e && a.on(e).includes(r.project));
  });
}
const whyOutside = (r) => { const s = lists.sup[r.by], e = lists.emp.find((x) => x.id === r.empId); return !s ? 'Supervisor is not in the lists' : !e ? 'Technician is not in the lists' : !accessOf(lists, r.by).on(e).length ? 'Not their technician' : !accessOf(lists, r.by).projects.includes(r.project) ? 'Not their project' : 'Technician is not on this project'; };
const outsideTable = (rows) => [['Supervisor', 'Technician', 'Project', 'Start', 'Hours', 'Why'], ...rows.map((r) => [(r.byName || '') + ' (' + r.by + ')', (r.empName || '') + ' (' + r.empId + ')', r.project, when(r.start), round2(entryHours(r)), whyOutside(r)])];
function renderAccess() {
  $('access').classList.toggle('hide', !lists);
  if (!lists) return;
  const open = Object.keys(lists.sup).filter((id) => !lists.sup[id].projects);
  $('accessNote').innerHTML = open.length ? '<div class="err"><strong>' + (open.length === Object.keys(lists.sup).length ? 'Nobody is limited yet.' : 'Not limited: ' + esc(short(open)) + '.') + '</strong> Add the columns Projects and Technicians to the Supervisors sheet, then load the file again.</div>' : '';
  $('accessRows').innerHTML = '<thead><tr><th scope="col">Supervisor</th><th scope="col">Projects</th><th scope="col">Technicians</th><th scope="col"></th></tr></thead><tbody>' + Object.entries(lists.sup).map(([id, s]) => {
    const a = accessOf(lists, id), names = a.people.map((e) => e.name);
    return '<tr><td>' + esc(s.name) + ' (' + esc(id) + ')</td><td class="wrap">' + (!a.limited ? 'All' : esc(a.projects.join(', ')) || 'None') + '</td><td class="wrap">' + (!a.limited ? 'All' : names.length ? names.length + ': ' + esc(names.join(', ')) : 'None') + '</td><td>' + (a.limited ? '<button type="button" class="btn ghost small" data-make="' + esc(id) + '"' + (names.length ? '' : ' disabled') + ' aria-label="Make the phone file for ' + esc(s.name) + '">Make phone file</button>' : '') + '</td></tr>';
  }).join('') + '</tbody>';
}
async function loadCompany(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error('This file is too large.');
  const out = await readListFile(file), missing = Object.keys(LIST_NAMES).filter((k) => !out[k]);
  if (missing.length) throw new Error('Nothing was loaded. The Excel file needs a sheet for ' + missing.map((k) => LIST_NAMES[k]).join(' and ') + '.');
  const lost = lostProjects(out), wrong = accessProblems(out);
  if (lost.length) wrong.unshift('Employees are assigned to projects that are not in the project list: ' + short(lost));
  if (wrong.length) throw new Error('Nothing was loaded. Fix this in the file: ' + short(wrong, 6) + '.');
  lists = out;
}
function tableHtml(rows) {
  const [head, ...body] = rows, isNum = head.map((_, c) => body.some((r) => typeof r[c] === 'number'));
  if (!body.length) return '<tbody><tr><td class="empty">Nothing in this period.</td></tr></tbody>';
  const cells = (r, tag) => r.map((v, c) => '<' + tag + (isNum[c] ? ' class="n"' : '') + (tag === 'th' ? ' scope="col"' : '') + '>' + esc(v) + '</' + tag + '>').join('');
  return '<thead><tr>' + cells(head, 'th') + '</tr></thead><tbody>' + body.map((r) => '<tr' + (r[0] === 'Total' ? ' class="total"' : '') + '>' + cells(r, 'td') + '</tr>').join('') + '</tbody>';
}
function render() {
  renderAccess();
  const live = logs.filter((l) => !l.void), got = Object.values(sources);
  $('work').classList.toggle('hide', !got.length);
  if (!got.length) return;
  const months = [...new Set([...live.map((l) => monthOf(l.start)), ...reports.map((u) => u.date.slice(0, 7))])].sort().reverse();
  const quarters = [...new Set(months.map((m) => quarterOf(m + '-15T12:00')))];
  if (![...months, ...quarters].includes(period)) period = months[0] || '';
  const opts = (list) => list.map((p) => '<option value="' + p + '"' + (p === period ? ' selected' : '') + '>' + periodLabel(p) + '</option>').join('');
  $('period').innerHTML = '<optgroup label="Month">' + opts(months) + '</optgroup><optgroup label="Quarter">' + opts(quarters) + '</optgroup>';
  $('views').innerHTML = Object.entries(VIEWS).map(([k, t]) => '<button type="button" class="chip" data-view="' + k + '" aria-pressed="' + (k === view) + '">' + t + '</button>').join('');
  $('loaded').innerHTML = tableHtml([['Supervisor', 'File made', 'Hour entries', 'Corrected', 'Removed', 'Site updates'],
    ...got.sort((a, b) => a.by.localeCompare(b.by)).map((f) => { const own = logs.filter((l) => l.by === f.by); return [f.byName + ' (' + f.by + ')', when(f.at), own.filter((l) => !l.void).length, own.filter((l) => l.changed && !l.void).length, own.filter((l) => l.void).length, reports.filter((u) => u.by === f.by).length]; })]);
  $('book').disabled = !period;
  if (!period) { $('grid').innerHTML = tableHtml([['']]); $('warn').innerHTML = ''; $('outside').innerHTML = ''; return; }
  const rows = live.filter((l) => inPeriod(l.start, period)), twice = overlaps(rows);
  const line = (l) => esc(l.project + ' ' + when(l.start) + '–' + fmtT(new Date(l.end)) + ' by ' + (l.byName || l.by));
  $('warn').innerHTML = twice.length ? '<div class="err"><strong>' + twice.length + (twice.length === 1 ? ' overlap' : ' overlaps') + ' to check in ' + periodLabel(period) + '.</strong> These hours are counted twice until a supervisor corrects one of them.<ul class="warnlist">' + twice.slice(0, 20).map(([a, b]) => '<li>' + esc(a.empName || a.empId) + ' (' + esc(a.empId) + '): ' + line(a) + ', and ' + line(b) + '</li>').join('') + '</ul>' + (twice.length > 20 ? 'And ' + (twice.length - 20) + ' more.' : '') + '</div>' : '';
  const out = outside(rows);
  $('outside').innerHTML = !lists ? '<p class="hint">Load the company lists above to check that supervisors only logged their own technicians and projects.</p>' : out.length ? '<div class="err"><strong>' + plural(out.length, 'entry', 'entries') + ' outside a supervisor\'s control in ' + periodLabel(period) + '.</strong> They are still counted below. Check them with the supervisor. A technician who has moved since then also shows here.<div class="scroll"><table>' + tableHtml(outsideTable(out.slice(0, 20))) + '</table></div>' + (out.length > 20 ? 'And ' + (out.length - 20) + ' more. The Excel download has them all.' : '') + '</div>' : '<div class="ok">Every entry in ' + periodLabel(period) + ' is inside its supervisor\'s control.</div>';
  $('grid').innerHTML = tableHtml(view === 'emp' ? employeeTable(rows, period) : view === 'prj' ? projectTable(rows, period) : view === 'irata' ? irataTable(rows) : view === 'site' ? reportTable(reportsIn(period)) : entryTable(rows));
}
async function add(files) {
  const bad = []; let skipped = 0;
  for (const file of files) {
    try {
      if (/\.(xlsx|csv)$/i.test(file.name)) { await loadCompany(file); continue; }
      if (file.size > 50 * 1024 * 1024) throw new Error('This file is too large.');
      const f = parseOfficeFile(await file.text());
      logs = mergeRecords(logs, f.logs); reports = mergeRecords(reports, f.updates); skipped += f.skipped;
      if (!sources[f.by] || f.at > sources[f.by].at) sources[f.by] = { by: f.by, byName: f.byName, at: f.at };
    } catch (e) { bad.push(file.name + ': ' + e.message); }
  }
  if (skipped) bad.push(skipped + ' damaged records were left out.');
  $('msg').innerHTML = bad.length ? '<div class="err">' + bad.map(esc).join('<br>') + '</div>' : '';
  render();
}
$('pick').onclick = () => $('files').click();
$('pickLists').onclick = () => $('listFile').click();
$('listFile').onchange = async () => { const f = [...$('listFile').files]; $('listFile').value = ''; await add(f); };
$('accessRows').onclick = async (e) => {
  const b = e.target.closest('[data-make]'); if (!b) return;
  const id = b.dataset.make;
  await giveFile(new File([makeXlsx(listSheets(listsFor(lists, id)))], 'anchorlog-lists-' + id.replace(/[^A-Z0-9-]+/g, '-') + '.xlsx', { type: XLSX }), 'AnchorLog lists for ' + lists.sup[id].name);
};
$('files').onchange = async () => { const f = [...$('files').files]; await add(f); $('files').value = ''; };
const drop = $('drop');
addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) drop.classList.remove('over'); });
addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); add([...e.dataTransfer.files]); });
$('period').onchange = () => { period = $('period').value; render(); };
$('views').onclick = (e) => { const b = e.target.closest('[data-view]'); if (b) { view = b.dataset.view; render(); } };
$('book').onclick = () => giveFile(new File([makeXlsx([...timesheetBook(logs.filter((l) => !l.void), period), { name: 'Site updates', rows: reportTable(reportsIn(period)), freeze: 1 }, ...(lists ? [{ name: 'Outside control', rows: outsideTable(outside(logs.filter((l) => !l.void && inPeriod(l.start, period)))), freeze: 1 }] : [])])], 'anchorlog-all-' + period + '.xlsx', { type: XLSX }), 'AnchorLog timesheet');
}
