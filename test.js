'use strict';
const C = require('./core.js');
let n = 0, fail = 0;
const ok = (cond, msg) => { n++; if (!cond) { fail++; console.error('FAIL', msg); } };
const eq = (a, b, msg) => ok(a === b, msg + ' got=' + a + ' want=' + b);

// time
eq(C.parseTime('13:30'), 810, 'parse');
eq(C.parseTime('24:00'), 1440, 'midnight');
eq(C.parseTime('25:30'), 1530, 'past midnight');
eq(C.parseTime('abc'), null, 'bad time');
eq(C.parseTime('9:5'), null, 'bad format');
eq(C.fmtTime(810), '13:30', 'fmt');
eq(C.fmtTime(1530), '25:30', 'fmt late');
eq(C.fmtDur(240), '4小时', 'dur');
eq(C.fmtDur(90), '1小时30分', 'dur2');
ok(C.overlaps(0, 10, 10, 20) === false, 'touching no overlap');
ok(C.overlaps(0, 11, 10, 20) === true, 'overlap');

function base() {
  return C.normalise({
    turnover: 30, roomCost: 80, openStart: '10:00', openEnd: '24:00',
    scripts: [{ id: 's1', name: 'A本', genre: '推理', minP: 5, maxP: 6, dur: 240, price: 100, deposit: 30 },
              { id: 's2', name: 'B本', genre: '欢乐', minP: 6, maxP: 8, dur: 180, price: 90, deposit: 30 }],
    rooms: [{ id: 'r1', name: '房1', cap: 8, kind: '普通' }, { id: 'r2', name: '房2', cap: 5, kind: '小房' }],
    dms: [{ id: 'd1', name: 'DM甲', fee: 150, maxPerDay: 2 }, { id: 'd2', name: 'DM乙', fee: 120, maxPerDay: 1 }],
    sessions: [], waitlist: []
  });
}
const D = '2027-01-02';
// status ladder
let st = base();
st.sessions = [{ id: 'x1', scriptId: 's1', roomId: 'r1', dmId: 'd1', date: D, start: '13:00', booked: 4, depositPaid: 4 }];
let f = C.sessionFacts(st, st.sessions[0]);
eq(f.statusKey, 'filling', 'filling'); eq(f.need, 1, 'need1'); eq(f.end, 1020, 'end 17:00');
eq(f.busyEnd, 1050, 'busy incl turnover'); eq(f.revenue, 400, 'revenue'); eq(f.cost, 230, 'cost');
eq(f.breakeven, 3, 'breakeven ceil 230/100'); eq(f.depositCollected, 120, 'deposit');
st.sessions[0].booked = 5; eq(C.sessionFacts(st, st.sessions[0]).statusKey, 'ready', 'ready at min');
st.sessions[0].booked = 6; eq(C.sessionFacts(st, st.sessions[0]).statusKey, 'full', 'full at max');
st.sessions[0].booked = 7; eq(C.sessionFacts(st, st.sessions[0]).statusKey, 'over', 'over');
st.sessions[0].cancelled = true; eq(C.sessionFacts(st, st.sessions[0]).statusKey, 'cancelled', 'cancelled');
// deposit paid capped at booked
st.sessions[0].cancelled = false; st.sessions[0].booked = 2; st.sessions[0].depositPaid = 5;
eq(C.sessionFacts(st, st.sessions[0]).depositCollected, 60, 'deposit capped');

// conflicts: room overlap incl turnover, DM overlap, back-to-back after turnover ok
st = base();
st.sessions = [
  { id: 'a', scriptId: 's1', roomId: 'r1', dmId: 'd1', date: D, start: '13:00', booked: 6, depositPaid: 6 },
  { id: 'b', scriptId: 's2', roomId: 'r1', dmId: 'd2', date: D, start: '17:15', booked: 6, depositPaid: 6 }, // inside turnover (busy till 17:30)
  { id: 'c', scriptId: 's2', roomId: 'r2', dmId: 'd1', date: D, start: '16:00', booked: 6, depositPaid: 6 }  // DM clash with a; room2 cap5<8 warn
];
let an = C.analyse(st, D);
ok(an.issues.some(i => i.kind === 'room' && i.level === 'error'), 'room clash in turnover');
ok(an.issues.some(i => i.kind === 'dm' && i.level === 'error'), 'dm clash');
ok(an.issues.some(i => i.kind === 'cap'), 'capacity warn');
st.sessions[1].start = '17:30'; // exactly after turnover
an = C.analyse(st, D);
ok(!an.issues.some(i => i.kind === 'room'), 'back-to-back after turnover ok');
// different date no clash
st.sessions[1].date = '2027-01-03'; st.sessions[1].start = '13:00';
ok(!C.analyse(st).issues.some(i => i.kind === 'room'), 'different date no clash');
// cancelled ignored
st.sessions[1].date = D; st.sessions[1].cancelled = true;
ok(!C.analyse(st, D).issues.some(i => i.kind === 'room'), 'cancelled ignored');
// DM overload
st = base();
st.sessions = [0, 1].map(i => ({ id: 'y' + i, scriptId: 's2', roomId: 'r1', dmId: 'd2', date: D, start: i ? '18:00' : '13:00', booked: 6, depositPaid: 6 }));
ok(C.analyse(st, D).issues.some(i => i.kind === 'dmload'), 'dm overload warn');
// need + money warnings
st = base();
st.sessions = [{ id: 'z', scriptId: 's1', roomId: 'r1', dmId: 'd1', date: D, start: '13:00', booked: 5, depositPaid: 5 }];
st.roomCost = 1000; // breakeven 12 > booked
ok(C.analyse(st, D).issues.some(i => i.kind === 'money'), 'money warn when ready but under breakeven');

// summary
st = base();
st.sessions = [
  { id: 'a', scriptId: 's1', roomId: 'r1', dmId: 'd1', date: D, start: '13:00', booked: 6, depositPaid: 6 },
  { id: 'b', scriptId: 's2', roomId: 'r2', dmId: 'd2', date: D, start: '14:00', booked: 3, depositPaid: 2 },
  { id: 'c', scriptId: 's2', roomId: 'r1', dmId: 'd2', date: '2027-01-03', start: '14:00', booked: 8, depositPaid: 8 }
];
const sum = C.daySummary(st, D);
eq(sum.sessions, 2, 'summary sessions'); eq(sum.ready, 1, 'summary ready'); eq(sum.filling, 1, 'summary filling');
eq(sum.players, 9, 'summary players'); eq(sum.revenue, 600 + 270, 'summary revenue');
eq(sum.fullRevenue, 600 + 720, 'summary full revenue');
ok(sum.utilisation > 0 && sum.utilisation <= 1, 'utilisation range');

// waitlist matching: exact combo preferred, window/script filters
st = base();
st.sessions = [{ id: 'a', scriptId: 's1', roomId: 'r1', dmId: 'd1', date: D, start: '13:00', booked: 2, depositPaid: 2 }]; // need 3
st.waitlist = [
  { id: 'w1', name: '甲', size: 2, scriptId: '', date: D, earliest: '12:00', latest: '14:00' },
  { id: 'w2', name: '乙', size: 1, scriptId: 's1', date: D, earliest: '12:00', latest: '14:00' },
  { id: 'w3', name: '丙', size: 3, scriptId: 's2', date: D, earliest: '12:00', latest: '14:00' }, // wrong script
  { id: 'w4', name: '丁', size: 3, scriptId: '', date: D, earliest: '18:00', latest: '20:00' }  // window misses
];
let sug = C.matchSuggestions(st, D);
eq(sug.length, 1, 'one suggestion');
eq(sug[0].combo.sum, 3, 'combo sums to need'); ok(sug[0].combo.exact, 'combo exact');
eq(sug[0].candidates.length, 2, 'filters applied');
// bestCombo partial
let bc = C.bestCombo([{ size: 2 }, { size: 2 }], 3);
eq(bc.sum, 2, 'partial fill'); ok(!bc.exact, 'partial not exact');
eq(C.bestCombo([], 3).sum, 0, 'empty combo');
eq(C.bestCombo([{ size: 5 }], 3).sum, 0, 'oversize not picked');

// free slots
st = base();
st.sessions = [{ id: 'a', scriptId: 's1', roomId: 'r1', dmId: 'd1', date: D, start: '13:00', booked: 6, depositPaid: 6 }];
let slots = C.freeSlots(st, D, 's2', 'r1', 'd2'); // 180min + turnover, room busy 13:00-17:30
ok(!slots.includes('13:00') && !slots.includes('15:00'), 'busy slots excluded');
ok(slots.includes('17:30'), 'slot after turnover included');
ok(slots.includes('10:00') === false, '10:00+3.5h hits 13:00 session'); // 10:00-13:30 busy overlaps
eq(C.freeSlots(st, D, 'nope', 'r1', 'd2').length, 0, 'unknown script no slots');

// board + csv
const board = C.boardText(st, D);
ok(board.includes('A本') && board.includes('已满'), 'board text');
ok(C.boardText(base(), D).includes('暂无场次'), 'board empty');
const csv = C.toCSV(st, D);
ok(csv.includes('A本') && csv.split('\n').length === 2, 'csv rows');
ok(csv.charCodeAt(0) === 0xFEFF, 'csv BOM for Excel');

// normalise guards
const weird = C.normalise({ scripts: [{ name: 'x', minP: 8, maxP: 3, dur: 99999, price: -5 }], sessions: [{ date: 'bad', start: 'xx', booked: -2 }] });
eq(weird.scripts[0].maxP, 8, 'maxP raised to minP');
eq(weird.scripts[0].dur, 720, 'dur clamped'); eq(weird.scripts[0].price, 0, 'price floored');
eq(weird.sessions[0].date, '', 'bad date cleared'); eq(weird.sessions[0].booked, 0, 'booked floored');
eq(C.normalise(null).scripts.length, 0, 'null state');

// fuzz: random states, invariants
let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
for (let round = 0; round < 600; round++) {
  const s = base();
  const cnt = 1 + Math.floor(rnd() * 8);
  for (let i = 0; i < cnt; i++) s.sessions.push({
    id: 'f' + i, scriptId: rnd() < .5 ? 's1' : 's2', roomId: rnd() < .5 ? 'r1' : 'r2',
    dmId: rnd() < .5 ? 'd1' : 'd2', date: D,
    start: C.fmtTime(600 + Math.floor(rnd() * 24) * 30),
    booked: Math.floor(rnd() * 10), depositPaid: Math.floor(rnd() * 10), cancelled: rnd() < .1
  });
  for (let i = 0; i < 5; i++) s.waitlist.push({ id: 'fw' + i, name: '客' + i, size: 1 + Math.floor(rnd() * 4),
    scriptId: '', date: D, earliest: '10:00', latest: '24:00' });
  const a = C.analyse(s, D), sm = C.daySummary(s, D);
  ok(a.facts.some(x => x.statusKey === 'over') || sm.revenue <= sm.fullRevenue, 'fuzz revenue bound r' + round);
  ok(sm.utilisation >= 0 && sm.utilisation <= 1, 'fuzz utilisation r' + round);
  a.facts.forEach(fact => {
    ok(fact.end > fact.start && fact.busyEnd >= fact.end, 'fuzz times r' + round);
    ok(fact.need >= 0 && fact.seatsLeft >= 0, 'fuzz seats r' + round);
    if (fact.ready) ok(fact.ses.booked >= fact.minP && fact.ses.booked <= fact.maxP, 'fuzz ready r' + round);
  });
  C.matchSuggestions(s, D).forEach(m => {
    ok(m.combo.sum <= m.fact.need, 'fuzz combo not over need r' + round);
    eq(m.combo.parties.reduce((t, w) => t + w.size, 0), m.combo.sum, 'fuzz combo sum r' + round);
  });
  // conflict symmetry: any room error pair truly overlaps
  a.issues.filter(i => i.kind === 'room').forEach(i => {
    const fa = a.facts.find(x => x.ses.id === i.ids[0]), fb = a.facts.find(x => x.ses.id === i.ids[1]);
    ok(C.overlaps(fa.start, fa.busyEnd, fb.start, fb.busyEnd) && fa.ses.roomId === fb.ses.roomId, 'fuzz room pair r' + round);
  });
}
console.log(fail ? ('FAILED ' + fail + '/' + n) : ('ALL PASS ' + n + ' assertions'));
process.exit(fail ? 1 : 0);
