// Sample data for the demo: a made-up rope access company with four weeks of records.
// Every name, project and client here is invented. This repository is public, so never put real ones in it.
// Phones hold entries that point to the numbers below, so numbers may be added but not removed or reused.

// ---------- lists ----------
const SAMPLE_SHIFTS = { A: 'Day (06:00–14:00)', B: 'Day (07:00–15:30)', C: 'Day (07:00–17:00)', N: 'Night (18:00–02:00)' };
// Number, level, name, designation, department, shift, pay type, projects. The first project is where they normally work.
const SAMPLE_PEOPLE = [
  [1042, 'L3', 'Rahul Menon', 'Pipe Fitter', 'Mechanical', 'A', 'Hourly', [24017, 24045]],
  [1057, 'L2', 'Maria Santos', 'Electrician', 'Electrical', 'A', 'Hourly', [24022, 24052]],
  [1103, 'L1', 'Ahmed Hassan', 'Scaffolder', 'Civil', 'B', 'Hourly', [24031]],
  [1121, 'L2', 'John Okafor', 'Welder', 'Mechanical', 'N', 'Hourly', [24017, 24031, 24045]],
  [1188, 'Other', 'Li Wei', 'HSE Officer', 'HSE', 'C', 'Monthly + OT', [24022, 24045, 24052]],
  [1215, 'L1', 'Daniel Cruz', 'Rigger', 'Lifting', 'A', 'Hourly', [24031, 24052]],
  [1230, 'L3', 'Priya Nair', 'Instrument Technician', 'Instrumentation', 'B', 'Hourly', [24022]],
  [1236, 'L3', 'Tomas Varga', 'Rope Access Supervisor', 'Rope Access', 'C', 'Monthly + OT', [24031, 24058]],
  [1241, 'L2', 'Bilal Qureshi', 'Rope Access Technician', 'Rope Access', 'C', 'Hourly', [24031, 24017]],
  [1244, 'L1', 'Sunil Thapa', 'Rope Access Technician', 'Rope Access', 'C', 'Hourly', [24031, 24064]],
  [1249, 'L2', 'Marco Bellini', 'Blaster and Painter', 'Coating', 'C', 'Hourly', [24031, 24070]],
  [1252, 'L1', 'Joseph Mwangi', 'Rope Access Technician', 'Rope Access', 'B', 'Hourly', [24022, 24031]],
  [1255, 'L2', 'Arjun Pillai', 'Cable Technician', 'Electrical', 'B', 'Hourly', [24022, 24081]],
  [1260, 'L1', 'Ramil Dizon', 'Rigger', 'Lifting', 'C', 'Hourly', [24017, 24052]],
  [1263, 'L2', 'Yusuf Demir', 'Rope Access Technician', 'Rope Access', 'C', 'Hourly', [24017, 24088]],
  [1267, 'Other', 'Grace Mendoza', 'Safety Watch', 'HSE', 'C', 'Hourly', [24017, 24031]],
  [1271, 'L3', 'Callum Reid', 'Rope Access Supervisor', 'Rope Access', 'C', 'Monthly + OT', [24045]],
  [1274, 'L2', 'Faisal Karimi', 'Welder', 'Mechanical', 'C', 'Hourly', [24045, 24093]],
  [1278, 'L1', 'Bikash Gurung', 'Rope Access Technician', 'Rope Access', 'C', 'Hourly', [24045, 24017]],
  [1282, 'L1', 'Kwame Boateng', 'Pipe Fitter', 'Mechanical', 'C', 'Hourly', [24045]],
  [1285, 'L2', 'Nikhil Rao', 'NDT Inspector', 'Inspection', 'C', 'Hourly', [24045, 24058]],
  [1289, 'Manager', 'Helen Marsh', 'Rope Access Manager', 'Rope Access', 'C', 'Monthly', [24045, 24031]],
  [1293, 'L3', 'Imran Sheikh', 'Rope Access Supervisor', 'Rope Access', 'C', 'Monthly + OT', [24052]],
  [1296, 'L2', 'Paolo Reyes', 'Pipe Fitter', 'Mechanical', 'C', 'Hourly', [24052, 24017]],
  [1301, 'L1', 'Dinesh Lama', 'Rope Access Technician', 'Rope Access', 'C', 'Hourly', [24052]],
  [1304, 'L3', 'Erik Lindholm', 'Rope Access Supervisor', 'Rope Access', 'C', 'Monthly + OT', [24058]],
  [1308, 'L2', 'Samuel Adeyemi', 'NDT Inspector', 'Inspection', 'C', 'Hourly', [24058, 24076, 24110]],
  [1311, 'L2', 'Vikram Shetty', 'NDT Inspector', 'Inspection', 'C', 'Hourly', [24058]],
  [1315, 'L1', 'Rowel Bautista', 'Rope Access Technician', 'Rope Access', 'C', 'Hourly', [24058, 24045]],
  [1319, 'L3', 'Hamza Saleh', 'Rope Access Supervisor', 'Rope Access', 'C', 'Monthly + OT', [24064]],
  [1322, 'L1', 'Peter Otieno', 'Window Cleaner', 'Rope Access', 'C', 'Hourly', [24064, 24099, 24110]],
  [1326, 'L1', 'Kiran Tamang', 'Window Cleaner', 'Rope Access', 'C', 'Hourly', [24064, 24099]],
  [1330, 'L2', 'Jomar Villanueva', 'Facade Technician', 'Civil', 'C', 'Hourly', [24064]],
  [1333, 'L1', 'Abdul Kareem', 'Window Cleaner', 'Rope Access', 'C', 'Hourly', [24064, 24031]],
  [1337, 'L3', 'Goran Petrov', 'Coating Foreman', 'Coating', 'C', 'Monthly + OT', [24070]],
  [1341, 'L2', 'Manoj Yadav', 'Blaster and Painter', 'Coating', 'C', 'Hourly', [24070, 24031]],
  [1344, 'L2', 'Edwin Castillo', 'Blaster and Painter', 'Coating', 'C', 'Hourly', [24070]],
  [1348, 'L1', 'Suresh Magar', 'Blaster and Painter', 'Coating', 'C', 'Hourly', [24070, 24076]],
  [1352, 'L1', 'Moses Kiprop', 'Rope Access Technician', 'Rope Access', 'C', 'Hourly', [24070]],
  [1355, 'Other', 'Anita Joseph', 'HSE Officer', 'HSE', 'C', 'Monthly + OT', [24070, 24076]],
  [1359, 'L3', 'Stefan Kruger', 'Rope Access Supervisor', 'Rope Access', 'C', 'Monthly + OT', [24076]],
  [1362, 'L2', 'Rashid Anwar', 'Welder', 'Mechanical', 'C', 'Hourly', [24076, 24045]],
  [1366, 'L1', 'Prakash Rai', 'Rigger', 'Lifting', 'C', 'Hourly', [24076]],
  [1370, 'L3', 'Leon Fischer', 'Rope Access Supervisor', 'Rope Access', 'C', 'Monthly + OT', [24081]],
  [1373, 'L2', 'Tariq Jamil', 'Electrician', 'Electrical', 'C', 'Hourly', [24081, 24022, 24110]],
  [1377, 'L1', 'Noel Aquino', 'Rope Access Technician', 'Rope Access', 'C', 'Hourly', [24081]],
  [1381, 'L3', 'Anders Holm', 'Rope Access Supervisor', 'Rope Access', 'C', 'Monthly + OT', [24088]],
  [1384, 'L2', 'Deepak Chauhan', 'Rope Access Technician', 'Rope Access', 'C', 'Hourly', [24088, 24017, 24110]],
  [1388, 'L1', 'Felix Asante', 'Rope Access Technician', 'Rope Access', 'C', 'Hourly', [24088]],
  [1392, 'L1', 'Santosh Bhatta', 'Rigger', 'Lifting', 'C', 'Hourly', [24088, 24093]],
  [1395, 'L3', 'Usman Farooq', 'Rope Access Supervisor', 'Rope Access', 'C', 'Monthly + OT', [24093]],
  [1399, 'L2', 'Gerald Pineda', 'Pipe Fitter', 'Mechanical', 'C', 'Hourly', [24093, 24045]],
  [1403, 'L1', 'Collins Wekesa', 'Rope Access Technician', 'Rope Access', 'C', 'Hourly', [24093]],
  [1406, 'L3', 'Mateo Navarro', 'Rope Access Supervisor', 'Rope Access', 'C', 'Monthly + OT', [24099, 24110]],
  [1410, 'L2', 'Ganesh Kumar', 'Facade Technician', 'Civil', 'C', 'Hourly', [24099, 24064]],
  [1414, 'L1', 'Alvin Salazar', 'Window Cleaner', 'Rope Access', 'C', 'Hourly', [24099]],
  [1417, 'L3', 'Owen Pritchard', 'Rope Access Supervisor', 'Rope Access', 'N', 'Monthly + OT', [24104]],
  [1421, 'L2', 'Junaid Malik', 'Welder', 'Mechanical', 'N', 'Hourly', [24104, 24045]],
  [1425, 'L1', 'Hari Shrestha', 'Rope Access Technician', 'Rope Access', 'N', 'Hourly', [24104]],
  [1428, 'L1', 'Emeka Nwosu', 'Rigger', 'Lifting', 'N', 'Hourly', [24104, 24017]],
  [1431, 'L3', 'Viktor Hansen', 'Rope Access Supervisor', 'Rope Access', 'C', 'Monthly + OT', [24110]],
  [1435, 'L2', 'Lakshan Perera', 'Rope Access Technician', 'Rope Access', 'C', 'Hourly', [24110]],
  [1438, 'L1', 'Benedict Owusu', 'Rope Access Technician', 'Rope Access', 'C', 'Hourly', [24110]]
];
const DEMO = {
  sup: {
    'SUP-07': { name: 'S. Rahman', site: 'Site A – Jetty' },
    'SUP-12': { name: 'K. Fernandes', site: 'Site B – Tank farm' },
    'SUP-15': { name: 'M. Al Amin', site: 'Site C – Substation' },
    'SUP-18': { name: 'D. Kowalski', site: 'Site D – Flare stack' },
    'SUP-21': { name: 'R. Villareal', site: 'Site E – Tower block' },
    'SUP-24': { name: 'A. Mbeki', site: 'Site F – Offshore platform' },
    'SUP-27': { name: 'P. Nambiar', site: 'Site G – Power station' },
    'SUP-30': { name: 'T. Haugen', site: 'Site H – Bridge' },
    'SUP-33': { name: 'J. Dela Rosa', site: 'Site J – Water plant' },
    'SUP-36': { name: 'O. Bashir', site: 'Site K – Night works' },
    'SUP-01': { name: 'Test Supervisor', site: 'Site L – Silo' },
    'ADMIN-01': { name: 'Test Admin', site: '', admin: true }
  },
  emp: SAMPLE_PEOPLE.map(([n, level, name, role, dept, shift, pay, projects]) => ({ id: 'EMP-' + n, level, name, role, dept, shift: SAMPLE_SHIFTS[shift], pay, projects: projects.map((p) => 'P-' + p) })),
  prj: {
    'P-24017': { name: 'Tank farm upgrade – Zone A', clients: ['C-3107'] },
    'P-24022': { name: 'Substation cabling', clients: ['C-3150', 'C-3152'] },
    'P-24031': { name: 'Jetty refurbishment', clients: ['C-3201'] },
    'P-24045': { name: 'Shutdown maintenance', clients: ['C-3107', 'C-3240'] },
    'P-24052': { name: 'Fire water network', clients: ['C-3260'] },
    'P-24058': { name: 'Flare stack inspection', clients: ['C-3107'] },
    'P-24064': { name: 'Tower facade cleaning', clients: ['C-3275'] },
    'P-24070': { name: 'Platform leg painting', clients: ['C-3281', 'C-3282'] },
    'P-24076': { name: 'Platform crane repairs', clients: ['C-3281'] },
    'P-24081': { name: 'Chimney lightning protection', clients: ['C-3294'] },
    'P-24088': { name: 'Bridge cable inspection', clients: ['C-3308'] },
    'P-24093': { name: 'Water plant pipe supports', clients: ['C-3260', 'C-3317'] },
    'P-24099': { name: 'Glass panel replacement', clients: ['C-3275'] },
    'P-24104': { name: 'Night conveyor repairs', clients: ['C-3326'] },
    'P-24110': { name: 'Silo cleaning', clients: ['C-3326'] }
  },
  cli: {
    'C-3107': 'Client Alpha', 'C-3150': 'Client Bravo', 'C-3152': 'Client Bravo – East', 'C-3201': 'Client Charlie', 'C-3240': 'Client Delta', 'C-3260': 'Client Echo',
    'C-3275': 'Client Foxtrot', 'C-3281': 'Client Golf', 'C-3282': 'Client Golf – North', 'C-3294': 'Client Hotel', 'C-3308': 'Client India', 'C-3317': 'Client Juliet', 'C-3326': 'Client Kilo'
  }
};
// Passwords of the two test logins. They are public, so they only work with the made-up lists above.
const TEST_LOGINS = { 'SUP-01': 'supervisor-demo', 'ADMIN-01': 'approver-demo' };
// The company list template shows a few rows as examples, not the whole sample company.
const DEMO_FEW = {
  sup: { ...Object.fromEntries(Object.entries(DEMO.sup).slice(0, 3)), 'ADMIN-05': { name: 'H. Costa', site: 'Main office', admin: true } }, emp: DEMO.emp.slice(0, 7),
  prj: Object.fromEntries(Object.entries(DEMO.prj).slice(0, 5)), cli: DEMO.cli
};

// ---------- records ----------
// Who runs which jobs, and what was done there.
const SAMPLE_JOBS = [
  { by: 'SUP-07', project: 'P-24031', site: 'Site A – Jetty', job: 'B1 AS 3031', offshore: true, work: ['Rigging and rope checks', 'Rust removal on the jetty piles', 'First coat on the jetty piles', 'Second coat on the jetty piles'] },
  { by: 'SUP-07', project: 'P-24022', site: 'Site A – Substation', job: 'B1 AS 3022', work: ['Cable tray supports fixed', 'Cable pulling on the north side', 'Cable pulling on the south side', 'Cable clamps and labels fitted'] },
  { by: 'SUP-12', project: 'P-24017', site: 'Site B – Tank farm', job: 'B1 AS 3017', work: ['Tank 1 shell bolts replaced', 'Tank 2 shell bolts replaced', 'Tank 3 pipe brackets fitted'] },
  { by: 'SUP-12', project: 'P-24052', site: 'Site B – Fire water line', job: 'B1 AS 3052', work: ['Old pipe sections removed', 'New pipe sections lifted in place', 'Pipe supports tightened'] },
  { by: 'SUP-15', project: 'P-24045', site: 'Site C – Process unit', job: 'B1 AS 3045', work: ['Column inspection from ropes', 'Weld repairs on the column', 'Insulation put back'] },
  { by: 'SUP-18', project: 'P-24058', site: 'Site D – Flare stack', job: 'B1 AS 3058', work: ['Thickness readings on the upper stack', 'Thickness readings on the lower stack', 'Weld checks on the platform brackets'] },
  { by: 'SUP-21', project: 'P-24064', site: 'Site E – Tower block', job: 'B1 AS 3064', work: ['North face cleaning', 'East face cleaning', 'South face cleaning', 'West face cleaning'] },
  { by: 'SUP-21', project: 'P-24099', site: 'Site E – Podium', job: 'B1 AS 3099', work: ['Broken glass panels removed', 'New glass panels fitted', 'Sealing around the new panels'] },
  { by: 'SUP-24', project: 'P-24070', site: 'Site F – Offshore platform', job: 'B1 AS 3070', offshore: true, work: ['Leg A blasting', 'Leg A painting', 'Leg B blasting', 'Leg B painting'] },
  { by: 'SUP-24', project: 'P-24076', site: 'Site F – Crane pedestal', job: 'B1 AS 3076', offshore: true, work: ['Crane boom inspection', 'Crane walkway repairs', 'Crane pedestal bolts replaced'] },
  { by: 'SUP-27', project: 'P-24081', site: 'Site G – Power station', job: 'B1 AS 3081', work: ['Old lightning tape removed', 'New lightning tape fixed', 'Earth connection tests'] },
  { by: 'SUP-30', project: 'P-24088', site: 'Site H – Bridge', job: 'B1 AS 3088', work: ['Cables 1 to 8 inspected', 'Cables 9 to 16 inspected', 'Cable clamps tightened'] },
  { by: 'SUP-33', project: 'P-24093', site: 'Site J – Water plant', job: 'B1 AS 3093', work: ['Pipe supports measured', 'Pipe supports welded', 'Pipe supports painted'] },
  { by: 'SUP-36', project: 'P-24104', site: 'Site K – Conveyor', job: 'B1 AS 3104', night: true, work: ['Conveyor rollers replaced', 'Belt frame repairs', 'Guard rails fitted'] },
  { by: 'SUP-01', project: 'P-24110', site: 'Site L – Silo', job: 'B1 AS 3110', work: ['Silo 1 inside cleaning', 'Silo 2 inside cleaning', 'Silo hatch repairs'] }
];
const SAMPLE_NOTES = ['Stopped one hour for wind.', 'Stayed back to de-rig.', 'Helped the second team after lunch.', 'Rope changed after the morning check.'];
const SAMPLE_WEEKS = 4;
// Four weeks of hours and site reports up to yesterday, Sundays off. The same day always gives the same records.
// Today is left open, so the demo starts like a normal morning.
function sampleRecords(now) {
  const logs = [], updates = [];
  // A number from 0 to n - 1 that looks random but never changes for the same text.
  const pick = (text, n) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; return (Math.imul(h, 2246822519) >>> 13) % n; };
  const days = [];
  for (let back = SAMPLE_WEEKS * 7; back >= 1; back--) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back); if (d.getDay() !== 0) days.push(d); }
  SAMPLE_JOBS.forEach((j) => {
    const crew = DEMO.emp.filter((e) => e.projects[0] === j.project), clients = DEMO.prj[j.project].clients, before = 3 + pick(j.job, 20), mandays = {};
    days.forEach((d, i) => {
      const day = dayKey(d), at = (h, m) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m || 0);
      const from = j.night ? 19 : 7, length = [8, 9, 10, 10, 11][pick(j.job + day, 5)], end = at(from + length), done = at(from + length, 25);
      if (done > now) return; // last night's shift is still running
      const here = crew.filter((e) => pick(e.id + day, 12) > 0); // now and then someone is off
      here.forEach((e) => {
        const l = { v: 2, id: 'sample-' + e.id + '-' + day, empId: e.id, project: j.project, client: clients[pick(day, clients.length)], by: j.by, start: at(from).toISOString(), end: end.toISOString(), onRope: 0, onOther: 0, offRope: 0, offOther: 0, training: 0, ot: Math.max(0, length - 9), remarks: '', at: done.toISOString(), sample: true };
        const onRopes = /^L\d$/.test(e.level) ? length - 2 - pick(day + e.id, 5) / 2 : 0, training = e.level === 'L1' && pick(e.id + 'training' + day, 20) === 0 ? 2 : 0;
        l[j.offshore ? 'offRope' : 'onRope'] = Math.max(0, onRopes - training); l.training = training;
        l[j.offshore ? 'offOther' : 'onOther'] = length - training - Math.max(0, onRopes - training);
        if (pick(day + 'note' + e.id, 15) === 0) l.remarks = SAMPLE_NOTES[pick(e.id + day + 'which', SAMPLE_NOTES.length)];
        logs.push(l);
      });
      const count = (lv) => here.filter((e) => e.level === lv).length, l3 = count('L3'), l2 = count('L2'), l1 = count('L1'), month = day.slice(0, 7);
      if (!(month in mandays)) mandays[month] = i ? 0 : crew.length * Math.floor((d.getDate() - 1) * 6 / 7); // work done before the first record
      mandays[month] += l3 + l2 + l1;
      const part = i / days.length * j.work.length, stage = Math.floor(part);
      updates.push({ v: 2, id: 'sample-' + j.job + '-' + day, by: j.by, at: done.toISOString(), date: day, shift: j.night ? 'Night' : 'Day', site: j.site, job: j.job, planned: 'LS', days: before + Math.round((d - days[0]) / 86400000), reach: j.night ? '18:30' : '06:30', drop: j.night ? '20:00' : '08:00', leave: fmtT(at(from + length, 15)), l3, l2, l1, crew: l3 + l2 + l1, mandays: mandays[month], progress: j.work[stage] + ', ' + Math.max(10, Math.round((part - stage) * 10) * 10) + '% completed.', remarks: 'Good housekeeping at the work area.', photos: 0, sample: true });
    });
  });
  return { logs, updates };
}
