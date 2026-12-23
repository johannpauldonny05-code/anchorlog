// Shared by the supervisor app (app.js) and the office page (office.js): IRATA hour categories,
// timesheet building, and reading and writing files. Nothing here talks to a network.

// ---------- small helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const fmtH = (h) => (Math.round(h * 100) / 100) + ' h';
const fmtT = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
const round2 = (h) => Math.round(h * 100) / 100;

// ---------- IRATA hour categories ----------
// Same five areas, in the same order, as the IRATA work and safety statistics workbook.
// Entries with v: 2 store hours under these keys. They add up to the shift length, and ot is
// the part of that total paid as overtime (not extra hours on top).
// Older entries stored rope + nonrope + ot, with no onshore/offshore, so they stay uncategorised.
const CATS = [
  { k: 'onRope', label: 'Onshore on rope', csv: 'Onshore On Ropes' },
  { k: 'onOther', label: 'Onshore not on rope', csv: 'Onshore Other' },
  { k: 'offRope', label: 'Offshore on rope', csv: 'Offshore On Ropes' },
  { k: 'offOther', label: 'Offshore not on rope', csv: 'Offshore Other' },
  { k: 'training', label: 'Training', csv: 'Training' }
];
const LEVELS = ['Manager', 'L3', 'L2', 'L1', 'Other'];
const sumCats = (x) => CATS.reduce((a, c) => a + (x[c.k] || 0), 0);
const entryHours = (l) => l.v === 2 ? sumCats(l) : l.rope + l.nonrope + l.ot;
function categoryTotals(logs) {
  const t = { ot: 0, old: 0, total: 0 };
  CATS.forEach((c) => { t[c.k] = 0; });
  logs.forEach((l) => {
    t.total += entryHours(l); t.ot += l.ot || 0;
    if (l.v === 2) CATS.forEach((c) => { t[c.k] += l[c.k] || 0; }); else t.old += entryHours(l);
  });
  return t;
}

// ---------- periods ----------
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthOf = (iso) => dayKey(new Date(iso)).slice(0, 7);
const quarterOf = (iso) => { const d = new Date(iso); return d.getFullYear() + '-Q' + (Math.floor(d.getMonth() / 3) + 1); };
const periodLabel = (p) => p[5] === 'Q' ? p.slice(5) + ' ' + p.slice(0, 4) : MONTHS[+p.slice(5) - 1] + ' ' + p.slice(0, 4);
const inPeriod = (iso, p) => (p[5] === 'Q' ? quarterOf(iso) : monthOf(iso)) === p;
// Columns of a timesheet: each day of a month, or each month of a quarter. A shift counts on the day it starts.
function periodColumns(p) {
  const year = +p.slice(0, 4);
  if (p[5] === 'Q') return [0, 1, 2].map((i) => { const m = (+p[6] - 1) * 3 + i; return { label: MONTHS[m].slice(0, 3), key: year + '-' + pad(m + 1), of: monthOf }; });
  const days = new Date(year, +p.slice(5), 0).getDate();
  return Array.from({ length: days }, (_, i) => ({ label: String(i + 1), key: p + '-' + pad(i + 1), of: (iso) => dayKey(new Date(iso)) }));
}

// ---------- timesheets ----------
// Rows here are entries with their names filled in: empName, level, projectName, clientName, byName.
function groupRows(rows, keyOf) {
  const m = new Map();
  rows.forEach((r) => { const k = keyOf(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
}
function gridTable(rows, period, lead, keyOf) {
  const cols = periodColumns(period);
  const head = [...lead.map((l) => l.label), 'Total hours', 'Of which OT', 'Days worked', ...cols.map((c) => c.label)];
  const line = (group) => {
    const byCol = {}; group.forEach((r) => { const k = cols[0].of(r.start); byCol[k] = (byCol[k] || 0) + entryHours(r); });
    const t = categoryTotals(group);
    return [round2(t.total), round2(t.ot), new Set(group.map((r) => r.empId + dayKey(new Date(r.start)))).size, ...cols.map((c) => byCol[c.key] ? round2(byCol[c.key]) : '')];
  };
  const body = groupRows(rows, keyOf).map(([, g]) => [...lead.map((l) => l.get(g[0])), ...line(g)]);
  if (body.length) body.push(['Total', ...lead.slice(1).map(() => ''), ...line(rows)]);
  return [head, ...body];
}
const EMP_LEAD = [{ label: 'Employee ID', get: (r) => r.empId }, { label: 'Name', get: (r) => r.empName }, { label: 'IRATA level', get: (r) => r.level }];
const employeeTable = (rows, p) => gridTable(rows, p, EMP_LEAD, (r) => r.empId);
const projectTable = (rows, p) => gridTable(rows, p, [{ label: 'Project', get: (r) => r.project }, { label: 'Project name', get: (r) => r.projectName }, ...EMP_LEAD], (r) => r.project + ' ' + r.empId);
function irataTable(rows) {
  const old = rows.some((r) => r.v !== 2), unset = rows.some((r) => !r.level);
  const line = (name, g) => { const t = categoryTotals(g); return [name, ...CATS.map((c) => round2(t[c.k])), ...(old ? [round2(t.old)] : []), round2(t.total), round2(t.ot)]; };
  return [['Level', ...CATS.map((c) => c.csv), ...(old ? ['Not categorised'] : []), 'Total hours', 'Of which OT'],
    ...LEVELS.map((lv) => line(lv, rows.filter((r) => r.level === lv))),
    ...(unset ? [line('Level not set', rows.filter((r) => !r.level))] : []), line('Total', rows)];
}
function entryTable(rows) {
  const old = rows.some((r) => r.v !== 2); // extra columns only when older entries are present
  return [['Employee ID', 'Employee name', 'IRATA level', 'Project', 'Client', 'Start', 'End', 'Total hours', ...CATS.map((c) => c.csv), 'OT hours (part of total)', ...(old ? ['Uncategorised rope hours', 'Uncategorised non-rope hours'] : []), 'Remarks', 'Logged by', 'Logged at', 'Corrected'],
    ...rows.map((r) => { const s = new Date(r.start), e = new Date(r.end); return [r.empId, r.empName, r.level, r.project, r.client, dayKey(s) + ' ' + fmtT(s), dayKey(e) + ' ' + fmtT(e), round2(entryHours(r)), ...CATS.map((c) => r.v === 2 ? r[c.k] : ''), r.ot, ...(old ? (r.v === 2 ? ['', ''] : [r.rope, r.nonrope]) : []), r.remarks, r.byName + ' (' + r.by + ')', dayKey(new Date(r.at)) + ' ' + fmtT(new Date(r.at)), r.changed ? 'Yes' : '']; })];
}
function timesheetBook(rows, period) {
  const list = rows.filter((r) => inPeriod(r.start, period)).sort((a, b) => a.start.localeCompare(b.start) || a.empId.localeCompare(b.empId));
  return [{ name: 'By employee', rows: employeeTable(list, period), freeze: 3 }, { name: 'By project', rows: projectTable(list, period), freeze: 5 }, { name: 'IRATA hours', rows: irataTable(list), freeze: 1 }, { name: 'All entries', rows: entryTable(list), freeze: 2 }];
}

// ---------- the file a supervisor sends to the office (also the backup file) ----------
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const hoursNum = (v) => typeof v === 'number' && isFinite(v) && v >= 0 ? v : 0;
const isoDate = (v) => { const d = new Date(typeof v === 'string' ? v : NaN); return isNaN(d) ? '' : d.toISOString(); };
// Files can be edited or damaged on the way, so every field is checked before it is used.
function cleanEntry(x) {
  if (!x || typeof x !== 'object') return null;
  const l = { id: str(x.id, 60), empId: str(x.empId, 40), project: str(x.project, 40), client: str(x.client, 40), by: str(x.by, 40), start: isoDate(x.start), end: isoDate(x.end), at: isoDate(x.at), remarks: str(x.remarks, 500), ot: hoursNum(x.ot) };
  if (!l.id || !l.empId || !l.by || !l.start || !l.end || !l.at || l.end <= l.start) return null;
  if (x.v === 2) { l.v = 2; CATS.forEach((c) => { l[c.k] = hoursNum(x[c.k]); }); } else { l.rope = hoursNum(x.rope); l.nonrope = hoursNum(x.nonrope); }
  ['empName', 'level', 'projectName', 'clientName', 'byName'].forEach((k) => { l[k] = str(x[k], 120); });
  if (isoDate(x.changed)) l.changed = isoDate(x.changed);
  if (x.void && typeof x.void === 'object') l.void = { at: isoDate(x.void.at), why: str(x.void.why, 200) };
  if (Array.isArray(x.was)) l.was = x.was.slice(-20).map(cleanEntry).filter(Boolean);
  return l;
}
function cleanReport(x) {
  if (!x || typeof x !== 'object' || x.v !== 2) return null;
  const u = { v: 2, id: str(x.id, 60), by: str(x.by, 40), byName: str(x.byName, 120), at: isoDate(x.at), date: /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? x.date : '', shift: x.shift === 'Night' ? 'Night' : 'Day' };
  ['site', 'job', 'planned', 'reach', 'drop', 'leave'].forEach((k) => { u[k] = str(x[k], 120); });
  ['l3', 'l2', 'l1', 'crew', 'photos'].forEach((k) => { u[k] = hoursNum(x[k]); });
  ['days', 'mandays'].forEach((k) => { u[k] = x[k] === '' ? '' : hoursNum(x[k]); });
  u.progress = str(x.progress, 1500); u.remarks = str(x.remarks, 500);
  if (isoDate(x.changed)) u.changed = isoDate(x.changed);
  return u.id && u.by && u.at && u.date ? u : null;
}
function parseOfficeFile(text) {
  let f; try { f = JSON.parse(text); } catch (e) { f = null; }
  if (!f || f.app !== 'anchorlog' || !Array.isArray(f.logs)) throw new Error('This is not an AnchorLog office file.');
  if (f.format !== 1) throw new Error('This file was made by a newer version of AnchorLog.');
  const logs = f.logs.map(cleanEntry), ups = (Array.isArray(f.updates) ? f.updates : []).map(cleanReport);
  return { by: str(f.by, 40), byName: str(f.byName, 120), at: isoDate(f.at), logs: logs.filter(Boolean), updates: ups.filter(Boolean), skipped: [...logs, ...ups].filter((x) => !x).length };
}
const lastTouched = (x) => x.changed || x.at;
// Joins two lists of the same kind of record. The most recently changed copy of each one wins.
function mergeRecords(a, b) {
  const m = new Map(a.map((x) => [x.by + '|' + x.id, x]));
  b.forEach((x) => { const k = x.by + '|' + x.id, have = m.get(k); if (!have || lastTouched(x) > lastTouched(have)) m.set(k, x); });
  return [...m.values()];
}

// ---------- CSV ----------
// Neutralise spreadsheet formulas (CSV injection): a leading = + - @ or tab/CR is treated as text.
const csvCell = (v) => { const s = String(v ?? ''); return '"' + (/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'; };
const toCsv = (rows) => '\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
function parseCsv(text) {
  const t = text.replace(/^\ufeff/, ''), first = t.split(/\r?\n/, 10).join('\n'); // a title row may come before the headings
  const sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  return rows;
}

// ---------- Excel (.xlsx) ----------
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = (b) => { let c = 0xFFFFFFFF; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const colName = (i) => { let s = ''; for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
function zipStored(files) {
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
  const le = (spec) => { const b = new Uint8Array(spec.reduce((a, [n]) => a + n, 0)), v = new DataView(b.buffer); let o = 0; spec.forEach(([n, x]) => { if (n === 2) v.setUint16(o, x, true); else v.setUint32(o, x, true); o += n; }); return b; };
  files.forEach(([name, text]) => {
    const n = enc.encode(name), d = enc.encode(text), crc = crc32(d);
    const common = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, crc], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
    const local = le([[4, 0x04034b50], ...common]);
    parts.push(local, n, d);
    dir.push(le([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n);
    at += local.length + n.length + d.length;
  });
  const size = dir.reduce((a, b) => a + b.length, 0);
  return [...parts, ...dir, le([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])];
}
// sheets: [{ name, rows, freeze }]. Text is written as text, never as a formula.
function makeXlsx(sheets) {
  const x = (s) => esc(String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ''));
  const top = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const sheetXml = (s) => {
    const widths = s.rows[0].map((_, c) => Math.min(44, Math.max(6, ...s.rows.map((r) => String(r[c] ?? '').length + 2))));
    const corner = colName(s.freeze || 0) + '2';
    return top + '<worksheet xmlns="' + main + '"><sheetViews><sheetView workbookViewId="0"><pane ' + (s.freeze ? 'xSplit="' + s.freeze + '" ' : '') + 'ySplit="1" topLeftCell="' + corner + '" activePane="' + (s.freeze ? 'bottomRight' : 'bottomLeft') + '" state="frozen"/></sheetView></sheetViews><cols>' +
      widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols><sheetData>' +
      s.rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((v, ci) => {
        if (v === '' || v === null || v === undefined) return '';
        const ref = ' r="' + colName(ci) + (ri + 1) + '"' + (ri === 0 || r[0] === 'Total' ? ' s="1"' : '');
        return typeof v === 'number' ? '<c' + ref + '><v>' + v + '</v></c>' : '<c' + ref + ' t="inlineStr"><is><t xml:space="preserve">' + x(v) + '</t></is></c>';
      }).join('') + '</row>').join('') + '</sheetData></worksheet>';
  };
  const files = [
    ['[Content_Types].xml', top + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>'],
    ['_rels/.rels', top + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + rel + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', top + '<workbook xmlns="' + main + '" xmlns:r="' + rel + '"><sheets>' + sheets.map((s, i) => '<sheet name="' + x(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', top + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + rel + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="' + rel + '/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml', top + '<styleSheet xmlns="' + main + '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" xfId="0"/><xf fontId="1" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ...sheets.map((s, i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(s)])
  ];
  return new Blob(zipStored(files), { type: XLSX });
}
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
// Reads every sheet of a workbook as rows of text.
const MAX_UNZIPPED = 40 * 1024 * 1024;
async function readXlsx(buf) {
  const v = new DataView(buf), bytes = new Uint8Array(buf), dec = new TextDecoder(), files = {};
  let end = buf.byteLength - 22; while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('This Excel file could not be read. Save it as .xlsx or .csv and try again.');
  let p = v.getUint32(end + 16, true), budget = MAX_UNZIPPED;
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    const n = v.getUint16(p + 28, true), name = dec.decode(bytes.subarray(p + 46, p + 46 + n));
    files[name] = { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) };
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const read = async (name) => {
    const f = files[name]; if (!f) return null;
    const from = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = bytes.subarray(from, from + f.size);
    if (f.method !== 0 && typeof DecompressionStream === 'undefined') throw new Error('This phone cannot open Excel files. Save the list as .csv and try again.');
    const stream = f.method === 0 ? new Blob([raw]).stream() : new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = stream.getReader(), chunks = [];
    for (;;) { const { done, value } = await reader.read(); if (done) break; budget -= value.length; if (budget < 0) { reader.cancel(); throw new Error('This Excel file is too large.'); } chunks.push(value); }
    return new DOMParser().parseFromString(await new Blob(chunks).text(), 'application/xml');
  };
  const all = (el, tag) => [...el.getElementsByTagNameNS('*', tag)];
  // Phonetic hints (rPh) are not part of the cell's text.
  const textOf = (el) => all(el, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');
  const book = await read('xl/workbook.xml'), rels = await read('xl/_rels/workbook.xml.rels');
  if (!book || !rels) throw new Error('This Excel file could not be read. Save it as .xlsx or .csv and try again.');
  const ss = await read('xl/sharedStrings.xml'), shared = ss ? all(ss, 'si').map(textOf) : [];
  const target = Object.fromEntries(all(rels, 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const out = [];
  for (const s of all(book, 'sheet')) {
    const id = [...s.attributes].find((a) => a.localName === 'id' && a.name !== 'id'), t = id && target[id.value];
    const doc = t && await read(t[0] === '/' ? t.slice(1) : 'xl/' + t);
    if (!doc) continue;
    out.push({ name: s.getAttribute('name'), rows: all(doc, 'row').map((r) => {
      const cells = [];
      all(r, 'c').forEach((c, i) => {
        const letters = /^[A-Z]+/.exec(c.getAttribute('r') || ''), at = letters ? [...letters[0]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1 : i;
        if (at > 200) return;
        const val = all(c, 'v')[0], type = c.getAttribute('t');
        cells[at] = type === 'inlineStr' ? textOf(c) : type === 's' ? shared[+val?.textContent] ?? '' : val ? val.textContent : '';
      });
      return Array.from(cells, (x) => x ?? '');
    }) });
  }
  return out;
}

// ---------- company lists ----------
// { sup: { id: { name, site, projects, crew } }, emp: [{ id, name, projects, ... }], prj: { id: { name, clients } }, cli: { id: name } }
const LIST_NAMES = { emp: 'employees', prj: 'projects', sup: 'supervisors' };
// Accepts the column names people commonly use, in any order.
const COLS = {
  empId: ['employeeid', 'empid', 'employeeno', 'employeenumber', 'empno', 'staffid', 'badgeno'], supId: ['supervisorid', 'supid', 'supervisorno'],
  name: ['name', 'employeename', 'fullname', 'supervisorname', 'empname'], role: ['designation', 'role', 'position', 'jobtitle', 'trade'], dept: ['department', 'dept'],
  level: ['iratalevel', 'level', 'irata'], shift: ['shift'], pay: ['paytype'], site: ['site', 'location'],
  project: ['projects', 'project', 'projectnumber', 'projectno', 'projectid', 'assignedprojects'], projectName: ['projectname', 'projectdescription'], client: ['client', 'clientnumber', 'clientno', 'clientid'], clientName: ['clientname'],
  crew: ['technicians', 'technicianids', 'technician', 'crew', 'team', 'employees', 'employeeids']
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
      const ids = (k) => cols[k] === undefined ? [] : [...new Set(String(r[cols[k]] ?? '').slice(0, 20000).toUpperCase().split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean))];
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
      if (kind === 'sup') {
        const all = out.sup = out.sup || {}, old = all[key], s = all[key] = { name: v('name'), site: v('site') };
        // Without these columns nobody is limited, as in lists made before 1.5. With them, an empty cell means no projects.
        if (cols.project === undefined && cols.crew === undefined) return;
        s.projects = ids('project'); s.crew = ids('crew');
        if (s.crew.length && !s.projects.length) { bad.push(where + ' has technicians but no projects'); return; }
        if (old) { s.projects = [...new Set([...old.projects, ...s.projects])]; s.crew = old.crew.length && s.crew.length ? [...new Set([...old.crew, ...s.crew])] : []; }
        return;
      }
      const list = out.emp = out.emp || [], projects = ids('project'), had = list.find((e) => e.id === key);
      if (had) { had.projects = [...new Set([...had.projects, ...projects])]; return; }
      list.push({ id: key, name: v('name'), role: v('role'), dept: v('dept'), level: levelOf(v('level')), shift: v('shift'), pay: v('pay'), projects });
    });
  });
  return { out, bad };
}
const short = (list, n = 5) => list.slice(0, n).join(', ') + (list.length > n ? ' and ' + (list.length - n) + ' more' : '');
// What one supervisor controls. projects: the project IDs they may use. people: the technicians they may log.
// on(e): the projects they may log that person on; empty when that person is not theirs.
// A supervisor with no projects field is not limited. ALL in either column means every one.
// With the Technicians cell empty, they get everyone assigned to their projects. Someone with no projects
// of their own can go anywhere, so a limited supervisor gets them only when they are named, or with ALL.
function accessOf(lists, id) {
  const s = lists.sup[id], limited = !!(s && s.projects), every = Object.keys(lists.prj);
  const projects = !s ? [] : !limited || s.projects.includes('ALL') ? every : every.filter((p) => s.projects.includes(p));
  const crew = (s && s.crew) || [], named = crew.length && !crew.includes('ALL') ? new Set(crew) : null;
  const loose = !limited || crew.length > 0 || s.projects.includes('ALL');
  const on = (e) => named && !named.has(e.id) ? [] : !e.projects.length ? (loose ? projects : []) : e.projects.filter((p) => projects.includes(p));
  return { limited, projects, on, people: lists.emp.filter((e) => on(e).length) };
}
// Mistakes in who controls what, in words the office can act on.
function accessProblems(lists) {
  const out = [], people = new Map(lists.emp.map((e) => [e.id, e]));
  Object.entries(lists.sup).forEach(([id, s]) => {
    if (!s.projects) return;
    const noPrj = s.projects.filter((p) => p !== 'ALL' && !lists.prj[p]), noEmp = s.crew.filter((x) => x !== 'ALL' && !people.has(x)), a = accessOf(lists, id);
    if (noPrj.length) out.push(id + ' has projects that are not in the project list: ' + short(noPrj));
    if (noEmp.length) out.push(id + ' has technicians that are not in the employee list: ' + short(noEmp));
    const apart = noPrj.length ? [] : s.crew.filter((x) => people.has(x) && !a.on(people.get(x)).length);
    if (apart.length) out.push(id + ' has technicians who are not on any of their projects: ' + short(apart));
  });
  return out;
}
const lostProjects = (lists) => [...new Set(lists.emp.flatMap((e) => e.projects).filter((p) => !lists.prj[p]))];
const listSheets = (l) => [
  { name: 'Employees', rows: [['Employee ID', 'Name', 'Designation', 'Department', 'IRATA level', 'Shift', 'Pay type', 'Projects'], ...l.emp.map((e) => [e.id, e.name, e.role, e.dept, e.level, e.shift, e.pay, e.projects.join(', ')])] },
  { name: 'Projects', rows: [['Project number', 'Project name', 'Client number', 'Client name'], ...Object.entries(l.prj).flatMap(([p, x]) => x.clients.map((c) => [p, x.name, c, l.cli[c] || '']))] },
  { name: 'Supervisors', rows: [['Supervisor ID', 'Name', 'Site', 'Projects', 'Technicians'], ...Object.entries(l.sup).map(([id, x]) => [id, x.name, x.site, x.projects ? x.projects.join(', ') : 'ALL', (x.crew || []).join(', ')])] }
];
// The lists cut down to one supervisor, so their phone holds nobody else's people, projects or supervisor ID.
function listsFor(lists, id) {
  const a = accessOf(lists, id), s = lists.sup[id];
  return { sup: { [id]: { name: s.name, site: s.site, projects: a.projects, crew: [] } }, emp: a.people.map((e) => ({ ...e, projects: a.on(e) })), prj: Object.fromEntries(a.projects.map((p) => [p, lists.prj[p]])), cli: lists.cli };
}
async function readListFile(file) {
  const sheets = /\.xlsx$/i.test(file.name) ? await readXlsx(await file.arrayBuffer()) : [{ rows: parseCsv(await file.text()) }];
  const { out, bad } = readLists(sheets);
  if (bad.length) throw new Error('Nothing was loaded. Fix this in the file: ' + bad.slice(0, 4).join('; ') + (bad.length > 4 ? '; and ' + (bad.length - 4) + ' more' : '') + '.');
  return out;
}

// Opens the phone's share sheet when it can take the file, and downloads it otherwise.
// Resolves to 'shared', 'downloaded' or 'cancelled'.
async function giveFile(file, title) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a'), url = URL.createObjectURL(file);
  a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL && URL.revokeObjectURL(url), 60000);
  return 'downloaded';
}
