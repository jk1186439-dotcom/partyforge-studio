'use strict';
const C = window.PartyCore;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
let date = today();

function demo() {
  const d = date;
  return C.normalise({
    turnover: 30, roomCost: 80, openStart: '10:00', openEnd: '24:00',
    scripts: [
      { id: 's1', name: '雾桥来信（虚构）', genre: '情感', minP: 5, maxP: 6, dur: 240, price: 138, deposit: 30 },
      { id: 's2', name: '第七码头（虚构）', genre: '硬核推理', minP: 6, maxP: 7, dur: 300, price: 158, deposit: 50 },
      { id: 's3', name: '笑场大作战（虚构）', genre: '欢乐', minP: 6, maxP: 8, dur: 180, price: 98, deposit: 30 },
      { id: 's4', name: '长夜巡逻队（虚构）', genre: '机制阵营', minP: 7, maxP: 8, dur: 360, price: 188, deposit: 50 }
    ],
    rooms: [
      { id: 'r1', name: '雾桥房', cap: 8, kind: '实景房' },
      { id: 'r2', name: '码头房', cap: 7, kind: '普通房' },
      { id: 'r3', name: '小剧场', cap: 10, kind: '大房' }
    ],
    dms: [
      { id: 'd1', name: '阿澈（虚构）', fee: 180, maxPerDay: 2 },
      { id: 'd2', name: '小满（虚构）', fee: 150, maxPerDay: 2 },
      { id: 'd3', name: '老白（虚构）', fee: 200, maxPerDay: 1 }
    ],
    sessions: [
      { id: 'x1', scriptId: 's1', roomId: 'r1', dmId: 'd1', date: d, start: '13:00', booked: 4, depositPaid: 4 },
      { id: 'x2', scriptId: 's3', roomId: 'r3', dmId: 'd2', date: d, start: '14:00', booked: 8, depositPaid: 6 },
      { id: 'x3', scriptId: 's2', roomId: 'r2', dmId: 'd3', date: d, start: '18:30', booked: 5, depositPaid: 5 },
      { id: 'x4', scriptId: 's4', roomId: 'r3', dmId: 'd1', date: d, start: '19:00', booked: 7, depositPaid: 7 }
    ],
    waitlist: [
      { id: 'w1', name: '青柠（虚构）', size: 2, scriptId: '', date: d, earliest: '12:00', latest: '15:00' },
      { id: 'w2', name: '阿哲（虚构）', size: 1, scriptId: 's2', date: d, earliest: '17:00', latest: '20:00' },
      { id: 'w3', name: '团子（虚构）', size: 3, scriptId: '', date: d, earliest: '18:00', latest: '21:00' }
    ]
  });
}
let state;
try { state = C.normalise(JSON.parse(localStorage.getItem('partyforge-v1') || 'null') || demo()); }
catch (e) { state = demo(); }
if (!state.scripts.length) state = demo();

function save() { try { localStorage.setItem('partyforge-v1', JSON.stringify(state)); } catch (e) {} }
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2400); }
const opts = (list, sel, anyLabel) => (anyLabel ? '<option value="">' + anyLabel + '</option>' : '') +
  list.map(x => '<option value="' + esc(x.id) + '"' + (x.id === sel ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('');

function render() {
  state = C.normalise(state); save();
  $('dateInput').value = date;
  const sum = C.daySummary(state, date);
  const { facts, issues } = C.analyse(state, date);
  const errIds = new Set(issues.filter(i => i.level === 'error').flatMap(i => i.ids));
  $('stats').innerHTML = [
    [sum.sessions + ' 场', '今日场次'], [sum.ready + ' 场', '可开场'], [sum.filling + ' 场', '拼场中'],
    [sum.players + ' 人', '已报名'], ['¥' + sum.revenue, '预计收入 / 满场¥' + sum.fullRevenue],
    [(sum.margin >= 0 ? '¥' : '-¥') + Math.abs(sum.margin), '预计毛利（扣DM+房间）'],
    ['¥' + sum.depositCollected, '已收定金'], [Math.round(sum.utilisation * 100) + '%', '房间利用率']
  ].map(([b, s]) => '<div class="stat glass"><b>' + b + '</b><span>' + s + '</span></div>').join('');

  $('issues').innerHTML = issues.length
    ? issues.map(i => '<div class="issue ' + i.level + '">' + (i.level === 'error' ? '🔴 ' : '🟠 ') + esc(i.text) + '</div>').join('')
    : '<p class="ok">✅ 今天排场没有冲突，缺人场次也没有。</p>';

  // timeline
  const openS = C.parseTime(state.openStart), openE = Math.max(C.parseTime(state.openEnd), openS + 60);
  const span = openE - openS;
  const color = f => errIds.has(f.ses.id) ? '#d64545' : f.statusKey === 'full' ? '#6d28a8' :
    f.statusKey === 'filling' ? '#c98a12' : f.statusKey === 'cancelled' ? '#999' : '#1d9e6c';
  $('timeline').innerHTML = state.rooms.map(r => {
    const bars = facts.filter(f => f.ses.roomId === r.id).map(f => {
      const left = Math.max(0, (f.start - openS) / span * 100);
      const width = Math.min(100 - left, (f.busyEnd - f.start) / span * 100);
      return '<div class="tl-bar" style="left:' + left + '%;width:' + width + '%;background:' + color(f) + '" title="' +
        esc((f.sc ? f.sc.name : '') + ' ' + C.fmtTime(f.start) + '-' + C.fmtTime(f.end)) + '">' +
        C.fmtTime(f.start) + ' ' + esc(f.sc ? f.sc.name : '?') + '</div>';
    }).join('');
    return '<div class="tl-row"><div class="tl-name">' + esc(r.name) + '</div><div class="tl-track">' + bars + '</div></div>';
  }).join('') + '<div class="tl-axis"><div></div><div class="ticks">' +
    [0, .25, .5, .75, 1].map(p => '<i style="left:' + p * 100 + '%">' + C.fmtTime(openS + span * p) + '</i>').join('') + '</div></div>';

  // sessions
  const dayFacts = facts.slice().sort((a, b) => a.start - b.start);
  $('sessions').innerHTML = dayFacts.length ? dayFacts.map(f => {
    const seats = Array.from({ length: f.maxP }, (_, i) =>
      '<span class="seat ' + (i < f.ses.booked ? 'on' : i < f.minP ? 'need' : '') + '">' + (i < f.ses.booked ? '✓' : i + 1) + '</span>').join('');
    return '<article class="ses" data-id="' + f.ses.id + '">' +
      '<h3>《' + esc(f.sc ? f.sc.name : '未选剧本') + '》 <span class="badge b-' + f.statusKey + '">' + esc(f.status) + '</span></h3>' +
      '<div class="meta">' + C.fmtTime(f.start) + '–' + C.fmtTime(f.end) + ' · ' + esc(f.room ? f.room.name : '?') +
      ' · DM ' + esc(f.dm ? f.dm.name : '?') + (f.sc ? ' · ' + esc(f.sc.genre) + ' · ¥' + f.price + '/人' : '') + '</div>' +
      '<div class="seats">' + seats + '</div>' +
      '<div class="grid">' +
      '<label>剧本<select data-f="scriptId">' + opts(state.scripts, f.ses.scriptId) + '</select></label>' +
      '<label>开始<input type="time" data-f="start" value="' + esc(f.ses.start) + '"></label>' +
      '<label>房间<select data-f="roomId">' + opts(state.rooms, f.ses.roomId) + '</select></label>' +
      '<label>DM<select data-f="dmId">' + opts(state.dms, f.ses.dmId) + '</select></label>' +
      '<label>已报人数<input type="number" min="0" max="60" data-f="booked" value="' + f.ses.booked + '"></label>' +
      '<label>已交定金人数<input type="number" min="0" max="60" data-f="depositPaid" value="' + f.ses.depositPaid + '"></label></div>' +
      '<div class="money">预计收入 <b>¥' + f.revenue + '</b> / 满场 ¥' + f.fullRevenue + ' · 成本 ¥' + f.cost +
      ' · 毛利 <b>' + (f.margin >= 0 ? '¥' : '-¥') + Math.abs(f.margin) + '</b> · 回本需 ' +
      (Number.isFinite(f.breakeven) ? f.breakeven + '人' : '—') + ' · 定金已收 ¥' + f.depositCollected + '</div>' +
      '<div class="rowbtns"><button class="btn" data-act="plus" type="button">＋1人报名</button>' +
      '<button class="btn ghost" data-act="cancel" type="button">' + (f.ses.cancelled ? '恢复场次' : '取消场次') + '</button>' +
      '<button class="btn ghost" data-act="del" type="button">删除</button></div></article>';
  }).join('') : '<p class="hint">这一天还没有场次，在下面加一场。</p>';

  // add-session selects + free slot hint
  const keep = { s: $('newScript').value, r: $('newRoom').value, d: $('newDm').value };
  $('newScript').innerHTML = opts(state.scripts, keep.s);
  $('newRoom').innerHTML = opts(state.rooms, keep.r);
  $('newDm').innerHTML = opts(state.dms, keep.d);
  $('wlScript').innerHTML = opts(state.scripts, $('wlScript').value, '任意本都行');
  updateSlotHint();

  // matches + waitlist
  const sug = C.matchSuggestions(state, date);
  $('matches').innerHTML = sug.length ? sug.map(m =>
    '<div class="match">《' + esc(m.fact.sc ? m.fact.sc.name : '?') + '》' + C.fmtTime(m.fact.start) + ' 还差 <b>' + m.fact.need + '人</b>：' +
    (m.combo.parties.length
      ? '候补里可凑 ' + m.combo.parties.map(w => esc(w.name) + '(' + w.size + '人)').join(' + ') +
        (m.combo.exact ? '，正好凑齐 ✅' : '，凑后还差 ' + m.remaining + '人')
      : '候补里暂时没有合适的人选') + '</div>').join('')
    : '<p class="hint">没有缺人的场次，候补不用凑局。</p>';
  const wl = state.waitlist.filter(w => w.date === date);
  $('waitlist').innerHTML = wl.length ? '<div class="tablewrap"><table><tr><th>客人</th><th>人数</th><th>想玩</th><th>可到店时段</th><th></th></tr>' +
    wl.map(w => '<tr><td>' + esc(w.name) + '</td><td>' + w.size + '</td><td>' +
      esc(w.scriptId ? (C.byId(state.scripts, w.scriptId) || {}).name || '?' : '任意') + '</td><td>' +
      w.earliest + '–' + w.latest + '</td><td><button class="btn ghost" data-wldel="' + w.id + '" type="button">移除</button></td></tr>').join('') +
    '</table></div>' : '<p class="hint">今天还没有候补客人。</p>';

  // management tables
  const tbl = (rows) => '<div class="tablewrap"><table>' + rows + '</table></div>';
  $('scripts').innerHTML = tbl('<tr><th>剧本名</th><th>类型</th><th>最低人</th><th>上限人</th><th>时长(分)</th><th>票价¥</th><th>定金¥</th><th></th></tr>' +
    state.scripts.map(s => '<tr data-kind="scripts" data-id="' + s.id + '">' +
      ['name', 'genre'].map(k => '<td><input data-k="' + k + '" value="' + esc(s[k]) + '"></td>').join('') +
      ['minP', 'maxP', 'dur', 'price', 'deposit'].map(k => '<td><input type="number" data-k="' + k + '" value="' + s[k] + '"></td>').join('') +
      '<td><button class="btn ghost" data-del type="button">删</button></td></tr>').join(''));
  $('rooms').innerHTML = tbl('<tr><th>房间</th><th>座位</th><th>类型</th><th></th></tr>' +
    state.rooms.map(r => '<tr data-kind="rooms" data-id="' + r.id + '"><td><input data-k="name" value="' + esc(r.name) + '"></td>' +
      '<td><input type="number" data-k="cap" value="' + r.cap + '"></td><td><input data-k="kind" value="' + esc(r.kind) + '"></td>' +
      '<td><button class="btn ghost" data-del type="button">删</button></td></tr>').join(''));
  $('dms').innerHTML = tbl('<tr><th>DM</th><th>每场¥</th><th>每日上限</th><th></th></tr>' +
    state.dms.map(d => '<tr data-kind="dms" data-id="' + d.id + '"><td><input data-k="name" value="' + esc(d.name) + '"></td>' +
      '<td><input type="number" data-k="fee" value="' + d.fee + '"></td><td><input type="number" data-k="maxPerDay" value="' + d.maxPerDay + '"></td>' +
      '<td><button class="btn ghost" data-del type="button">删</button></td></tr>').join(''));

  $('setTurnover').value = state.turnover; $('setRoomCost').value = state.roomCost;
  $('setOpenStart').value = state.openStart; $('setOpenEnd').value = state.openEnd;
  $('boardPreview').textContent = C.boardText(state, date);
}
function updateSlotHint() {
  const slots = C.freeSlots(state, date, $('newScript').value, $('newRoom').value, $('newDm').value);
  $('slotHint').textContent = slots.length
    ? '所选剧本/房间/DM 在这一天可开场的时段：' + slots.slice(0, 14).join('、') + (slots.length > 14 ? '…' : '')
    : '所选组合这一天没有空档（房间或 DM 全天排满），换个房间/DM 试试。';
}

// events
$('dateInput').addEventListener('change', e => { date = e.target.value || today(); render(); });
document.addEventListener('change', e => {
  const sesEl = e.target.closest('.ses');
  if (sesEl && e.target.dataset.f) {
    const ses = state.sessions.find(s => s.id === sesEl.dataset.id);
    if (ses) { ses[e.target.dataset.f] = ['booked', 'depositPaid'].includes(e.target.dataset.f) ? Number(e.target.value) : e.target.value; render(); }
    return;
  }
  const tr = e.target.closest('tr[data-kind]');
  if (tr && e.target.dataset.k) {
    const item = state[tr.dataset.kind].find(x => x.id === tr.dataset.id);
    if (item) { item[e.target.dataset.k] = e.target.type === 'number' ? Number(e.target.value) : e.target.value; render(); }
  }
});
document.addEventListener('click', e => {
  const sesEl = e.target.closest('.ses');
  if (sesEl && e.target.dataset.act) {
    const ses = state.sessions.find(s => s.id === sesEl.dataset.id);
    if (!ses) return;
    if (e.target.dataset.act === 'plus') { ses.booked++; if (ses.depositPaid < ses.booked) ses.depositPaid++; }
    if (e.target.dataset.act === 'cancel') ses.cancelled = !ses.cancelled;
    if (e.target.dataset.act === 'del') state.sessions = state.sessions.filter(s => s.id !== ses.id);
    render(); return;
  }
  if (e.target.dataset.wldel) { state.waitlist = state.waitlist.filter(w => w.id !== e.target.dataset.wldel); render(); return; }
  const tr = e.target.closest('tr[data-kind]');
  if (tr && e.target.hasAttribute('data-del')) {
    state[tr.dataset.kind] = state[tr.dataset.kind].filter(x => x.id !== tr.dataset.id); render();
  }
});
['newScript', 'newRoom', 'newDm'].forEach(id => $(id).addEventListener('change', updateSlotHint));
$('addSession').addEventListener('click', () => {
  if (!state.scripts.length || !state.rooms.length || !state.dms.length) { toast('先补齐剧本、房间和 DM'); return; }
  state.sessions.push({ id: uid('x'), scriptId: $('newScript').value, roomId: $('newRoom').value, dmId: $('newDm').value,
    date, start: $('newStart').value || '19:00', booked: Number($('newBooked').value) || 0, depositPaid: 0, cancelled: false });
  render(); toast('已加一场，守卫提醒会自动检查冲突');
});
$('addWait').addEventListener('click', () => {
  state.waitlist.push({ id: uid('w'), name: $('wlName').value.trim() || '客人', size: Number($('wlSize').value) || 1,
    scriptId: $('wlScript').value, date, earliest: $('wlEarliest').value || '10:00', latest: $('wlLatest').value || '24:00' });
  $('wlName').value = ''; render();
});
$('addScript').addEventListener('click', () => { state.scripts.push({ id: uid('s'), name: '新剧本', genre: '推理', minP: 5, maxP: 6, dur: 240, price: 128, deposit: 30 }); render(); });
$('addRoom').addEventListener('click', () => { state.rooms.push({ id: uid('r'), name: '新房间', cap: 8, kind: '普通房' }); render(); });
$('addDm').addEventListener('click', () => { state.dms.push({ id: uid('d'), name: '新DM', fee: 150, maxPerDay: 2 }); render(); });
[['setTurnover', 'turnover', 1], ['setRoomCost', 'roomCost', 1], ['setOpenStart', 'openStart', 0], ['setOpenEnd', 'openEnd', 0]]
  .forEach(([id, k, isNum]) => $(id).addEventListener('change', e => { state[k] = isNum ? Number(e.target.value) : e.target.value; render(); }));

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
$('copyBoard').addEventListener('click', async () => {
  const text = C.boardText(state, date);
  try { await navigator.clipboard.writeText(text); toast('拼场公告已复制，去群里粘贴吧'); }
  catch (e) { toast('复制失败，请长按下方公告手动复制'); }
});
$('dlCsv').addEventListener('click', () => download('partyforge-' + date + '.csv', C.toCSV(state, date), 'text/csv;charset=utf-8'));
$('dlJson').addEventListener('click', () => download('partyforge-backup.json', JSON.stringify(state, null, 2), 'application/json'));
$('importJson').addEventListener('change', e => {
  const file = e.target.files[0]; if (!file) return;
  file.text().then(t => { state = C.normalise(JSON.parse(t)); render(); toast('导入成功'); })
    .catch(() => toast('导入失败：文件不是有效的备份 JSON'));
  e.target.value = '';
});
$('printBtn').addEventListener('click', () => window.print());
$('demoBtn').addEventListener('click', () => { state = demo(); render(); toast('已恢复虚构示例数据'); });
$('themeBtn').addEventListener('click', () => {
  const cur = document.documentElement.dataset.theme;
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  $('themeBtn').textContent = next === 'dark' ? '浅色' : '深色';
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
