// Shared by the supervisor app (app.js) and the office page (office.js): IRATA hour categories,
// timesheet building, and reading and writing files. Nothing here talks to a network.

// ---------- small helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const fmtH = (h) => (Math.round(h * 100) / 100) + ' h';
const fmtT = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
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
const OT_HEAD = ['Of which OT', 'Normal OT', 'Night OT'];
const otCells = (t) => [round2(t.ot), round2(t.ot - t.otNight), round2(t.otNight)];
const LEVELS = ['Manager', 'L3', 'L2', 'L1', 'Other'];
const sumCats = (x) => CATS.reduce((a, c) => a + (x[c.k] || 0), 0);
const entryHours = (l) => l.v === 2 ? sumCats(l) : l.rope + l.nonrope + l.ot;
// Overtime is the last part of a shift. The first 9 hours are always normal work.
// Between 22:00 and 04:00 it counts as night overtime; at any other time it is normal overtime.
const NORMAL_HOURS = 9, NIGHT_FROM = 22, NIGHT_TO = 4;
const mostOt = (total) => Math.max(0, round2(total - NORMAL_HOURS));
// The overtime as pieces of the clock, in order: { night, from, to, h }.
function otParts(start, end, ot) {
  const to = new Date(end), from = new Date(to.getTime() - (ot || 0) * 3600000), out = [];
  for (let at = from; at < to;) {
    const h = at.getHours(), night = h >= NIGHT_FROM || h < NIGHT_TO, next = new Date(at); // the next time the kind changes
    next.setHours(night ? NIGHT_TO : NIGHT_FROM, 0, 0, 0); if (next <= at) next.setDate(next.getDate() + 1);
    const stop = next < to ? next : to;
    out.push({ night, from: at, to: stop, h: (stop - at) / 3600000 }); at = stop;
  }
  return out;
}
const nightOt = (l) => round2(otParts(l.start, l.end, l.ot).reduce((a, p) => a + (p.night ? p.h : 0), 0));
const normalOt = (l) => round2((l.ot || 0) - nightOt(l));
function categoryTotals(logs) {
  const t = { ot: 0, otNight: 0, old: 0, total: 0 };
  CATS.forEach((c) => { t[c.k] = 0; });
  logs.forEach((l) => {
    t.total += entryHours(l); t.ot += l.ot || 0; t.otNight += nightOt(l);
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
  const head = [...lead.map((l) => l.label), 'Total hours', ...OT_HEAD, 'Days worked', ...cols.map((c) => c.label)];
  const line = (group) => {
    const byCol = {}; group.forEach((r) => { const k = cols[0].of(r.start); byCol[k] = (byCol[k] || 0) + entryHours(r); });
    const t = categoryTotals(group);
    return [round2(t.total), ...otCells(t), new Set(group.map((r) => r.empId + dayKey(new Date(r.start)))).size, ...cols.map((c) => byCol[c.key] ? round2(byCol[c.key]) : '')];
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
  const line = (name, g) => { const t = categoryTotals(g); return [name, ...CATS.map((c) => round2(t[c.k])), ...(old ? [round2(t.old)] : []), round2(t.total), ...otCells(t)]; };
  return [['Level', ...CATS.map((c) => c.csv), ...(old ? ['Not categorised'] : []), 'Total hours', ...OT_HEAD],
    ...LEVELS.map((lv) => line(lv, rows.filter((r) => r.level === lv))),
    ...(unset ? [line('Level not set', rows.filter((r) => !r.level))] : []), line('Total', rows)];
}
function entryTable(rows) {
  const old = rows.some((r) => r.v !== 2); // extra columns only when older entries are present
  return [['Employee ID', 'Employee name', 'IRATA level', 'Project', 'Client', 'Start', 'End', 'Total hours', ...CATS.map((c) => c.csv), 'OT hours (part of total)', 'Normal OT hours', 'Night OT hours', ...(old ? ['Uncategorised rope hours', 'Uncategorised non-rope hours'] : []), 'Remarks', 'Logged by', 'Logged at', 'Corrected'],
    ...rows.map((r) => { const s = new Date(r.start), e = new Date(r.end); return [r.empId, r.empName, r.level, r.project, r.client, dayKey(s) + ' ' + fmtT(s), dayKey(e) + ' ' + fmtT(e), round2(entryHours(r)), ...CATS.map((c) => r.v === 2 ? r[c.k] : ''), r.ot, normalOt(r), nightOt(r), ...(old ? (r.v === 2 ? ['', ''] : [r.rope, r.nonrope]) : []), r.remarks, r.byName + ' (' + r.by + ')', dayKey(new Date(r.at)) + ' ' + fmtT(new Date(r.at)), r.changed ? 'Yes' + (r.ok ? ', approved by ' + (r.ok.byName || r.ok.by) : '') : '']; })];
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
  if (x.ok && typeof x.ok === 'object') l.ok = { by: str(x.ok.by, 40), byName: str(x.ok.byName, 120), at: isoDate(x.ok.at), why: str(x.ok.why, 200) };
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
  return new Blob(zipStored(files), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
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
