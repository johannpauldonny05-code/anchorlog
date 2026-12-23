{
// Office page: joins the files supervisors send into one timesheet for operations (by project)
// and accounts (by employee). Everything stays in this page's memory.
const $ = (id) => document.getElementById(id);
let logs = [], reports = [], sources = {}; // sources: supervisor id -> their newest file
let period = '', view = 'emp';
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
function tableHtml(rows) {
  const [head, ...body] = rows, isNum = head.map((_, c) => body.some((r) => typeof r[c] === 'number'));
  if (!body.length) return '<tbody><tr><td class="empty">Nothing in this period.</td></tr></tbody>';
  const cells = (r, tag) => r.map((v, c) => '<' + tag + (isNum[c] ? ' class="n"' : '') + (tag === 'th' ? ' scope="col"' : '') + '>' + esc(v) + '</' + tag + '>').join('');
  return '<thead><tr>' + cells(head, 'th') + '</tr></thead><tbody>' + body.map((r) => '<tr' + (r[0] === 'Total' ? ' class="total"' : '') + '>' + cells(r, 'td') + '</tr>').join('') + '</tbody>';
}
function render() {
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
  if (!period) { $('grid').innerHTML = tableHtml([['']]); $('warn').innerHTML = ''; return; }
  const rows = live.filter((l) => inPeriod(l.start, period)), twice = overlaps(rows);
  const line = (l) => esc(l.project + ' ' + when(l.start) + '–' + fmtT(new Date(l.end)) + ' by ' + (l.byName || l.by));
  $('warn').innerHTML = twice.length ? '<div class="err"><strong>' + twice.length + (twice.length === 1 ? ' overlap' : ' overlaps') + ' to check in ' + periodLabel(period) + '.</strong> These hours are counted twice until a supervisor corrects one of them.<ul class="warnlist">' + twice.slice(0, 20).map(([a, b]) => '<li>' + esc(a.empName || a.empId) + ' (' + esc(a.empId) + '): ' + line(a) + ', and ' + line(b) + '</li>').join('') + '</ul>' + (twice.length > 20 ? 'And ' + (twice.length - 20) + ' more.' : '') + '</div>' : '';
  $('grid').innerHTML = tableHtml(view === 'emp' ? employeeTable(rows, period) : view === 'prj' ? projectTable(rows, period) : view === 'irata' ? irataTable(rows) : view === 'site' ? reportTable(reportsIn(period)) : entryTable(rows));
}
async function add(files) {
  const bad = []; let skipped = 0;
  for (const file of files) {
    try {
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
$('files').onchange = async () => { const f = [...$('files').files]; await add(f); $('files').value = ''; };
const drop = $('drop');
addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) drop.classList.remove('over'); });
addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); add([...e.dataTransfer.files]); });
$('period').onchange = () => { period = $('period').value; render(); };
$('views').onclick = (e) => { const b = e.target.closest('[data-view]'); if (b) { view = b.dataset.view; render(); } };
$('book').onclick = () => giveFile(new File([makeXlsx([...timesheetBook(logs.filter((l) => !l.void), period), { name: 'Site updates', rows: reportTable(reportsIn(period)), freeze: 1 }])], 'anchorlog-all-' + period + '.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'AnchorLog timesheet');
}
