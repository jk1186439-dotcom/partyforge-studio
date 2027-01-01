'use strict';
/* 拼场台 PartyForge core — pure logic, no DOM. UMD for browser + node tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PartyCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : (d || 0); };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const pad = n => String(n).padStart(2, '0');

  function parseTime(s) { // "HH:MM" -> minutes, null if invalid
    if (typeof s !== 'string') return null;
    const m = s.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const h = +m[1], mi = +m[2];
    if (h > 29 || mi > 59) return null; // allow past-midnight notation up to 29:59
    return h * 60 + mi;
  }
  function fmtTime(min) {
    min = Math.round(num(min));
    const h = Math.floor(min / 60), m = min % 60;
    return pad(h) + ':' + pad(m);
  }
  function fmtDur(min) {
    min = Math.round(num(min));
    if (min < 60) return min + '分钟';
    const h = Math.floor(min / 60), m = min % 60;
    return m ? h + '小时' + m + '分' : h + '小时';
  }
  const overlaps = (aS, aE, bS, bE) => aS < bE && bS < aE;

  // Normalise raw state, dropping nothing but coercing types; ids kept as strings.
  function normalise(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const arr = k => Array.isArray(raw[k]) ? raw[k] : [];
    const s = {
      turnover: clamp(num(raw.turnover, 30), 0, 240),
      roomCost: Math.max(0, num(raw.roomCost, 80)),
      openStart: parseTime(raw.openStart) != null ? raw.openStart : '10:00',
      openEnd: parseTime(raw.openEnd) != null ? raw.openEnd : '24:00',
      scripts: arr('scripts').map((x, i) => ({
        id: String(x.id || 's' + i), name: String(x.name || '未命名剧本'),
        genre: String(x.genre || '推理'), minP: clamp(Math.round(num(x.minP, 4)), 1, 30),
        maxP: clamp(Math.round(num(x.maxP, 6)), 1, 30),
        dur: clamp(Math.round(num(x.dur, 240)), 30, 720),
        price: Math.max(0, num(x.price, 128)), deposit: Math.max(0, num(x.deposit, 30))
      })),
      rooms: arr('rooms').map((x, i) => ({
        id: String(x.id || 'r' + i), name: String(x.name || '房间' + (i + 1)),
        cap: clamp(Math.round(num(x.cap, 8)), 1, 60), kind: String(x.kind || '普通房')
      })),
      dms: arr('dms').map((x, i) => ({
        id: String(x.id || 'd' + i), name: String(x.name || 'DM' + (i + 1)),
        fee: Math.max(0, num(x.fee, 150)), maxPerDay: clamp(Math.round(num(x.maxPerDay, 2)), 1, 6)
      })),
      sessions: arr('sessions').map((x, i) => ({
        id: String(x.id || 'x' + i), scriptId: String(x.scriptId || ''), roomId: String(x.roomId || ''),
        dmId: String(x.dmId || ''), date: /^\d{4}-\d{2}-\d{2}$/.test(x.date || '') ? x.date : '',
        start: parseTime(x.start) != null ? x.start : '14:00',
        booked: clamp(Math.round(num(x.booked, 0)), 0, 60),
        depositPaid: clamp(Math.round(num(x.depositPaid, 0)), 0, 60),
        cancelled: !!x.cancelled
      })),
      waitlist: arr('waitlist').map((x, i) => ({
        id: String(x.id || 'w' + i), name: String(x.name || '客人' + (i + 1)),
        size: clamp(Math.round(num(x.size, 1)), 1, 20),
        scriptId: String(x.scriptId || ''), date: /^\d{4}-\d{2}-\d{2}$/.test(x.date || '') ? x.date : '',
        earliest: parseTime(x.earliest) != null ? x.earliest : '10:00',
        latest: parseTime(x.latest) != null ? x.latest : '24:00'
      }))
    };
    s.scripts.forEach(sc => { if (sc.maxP < sc.minP) sc.maxP = sc.minP; });
    return s;
  }

  const byId = (list, id) => list.find(x => x.id === id) || null;

  // Enrich one session with derived facts (no conflict info yet).
  function sessionFacts(state, ses) {
    const sc = byId(state.scripts, ses.scriptId);
    const room = byId(state.rooms, ses.roomId);
    const dm = byId(state.dms, ses.dmId);
    const start = parseTime(ses.start);
    const dur = sc ? sc.dur : 0;
    const end = start + dur;
    const busyEnd = end + state.turnover; // room/DM blocked incl. turnover
    const minP = sc ? sc.minP : 0, maxP = sc ? sc.maxP : 0;
    const need = Math.max(0, minP - ses.booked);
    const seatsLeft = Math.max(0, maxP - ses.booked);
    const price = sc ? sc.price : 0;
    const revenue = ses.booked * price;
    const fullRevenue = maxP * price;
    const cost = (dm ? dm.fee : 0) + state.roomCost;
    const breakeven = price > 0 ? Math.ceil(cost / price) : Infinity;
    let status, statusKey;
    if (ses.cancelled) { status = '已取消'; statusKey = 'cancelled'; }
    else if (!sc || !room || !dm) { status = '信息不全'; statusKey = 'broken'; }
    else if (ses.booked > maxP) { status = '超员' + (ses.booked - maxP) + '人'; statusKey = 'over'; }
    else if (ses.booked >= maxP) { status = '已满员'; statusKey = 'full'; }
    else if (need > 0) { status = '拼场中·还差' + need + '人'; statusKey = 'filling'; }
    else { status = '可开场·还能加' + seatsLeft + '人'; statusKey = 'ready'; }
    return {
      ses, sc, room, dm, start, end, busyEnd, dur, minP, maxP, need, seatsLeft,
      price, revenue, fullRevenue, cost, breakeven,
      depositDue: sc ? ses.booked * sc.deposit : 0,
      depositCollected: sc ? Math.min(ses.depositPaid, ses.booked) * sc.deposit : 0,
      margin: revenue - cost, status, statusKey,
      ready: !ses.cancelled && !!sc && ses.booked >= minP && ses.booked <= maxP
    };
  }

  // All conflicts/warnings for sessions on one date (or all dates if date omitted).
  function analyse(state, date) {
    const list = state.sessions.filter(s => !date || s.date === date);
    const facts = list.map(s => sessionFacts(state, s));
    const issues = [];
    const active = facts.filter(f => !f.ses.cancelled);
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i], b = active[j];
        if (a.ses.date !== b.ses.date) continue;
        if (!overlaps(a.start, a.busyEnd, b.start, b.busyEnd)) continue;
        const label = f => (f.sc ? f.sc.name : '未命名') + ' ' + fmtTime(f.start);
        if (a.ses.roomId && a.ses.roomId === b.ses.roomId)
          issues.push({ level: 'error', kind: 'room', ids: [a.ses.id, b.ses.id],
            text: '房间撞场：' + (a.room ? a.room.name : '') + '「' + label(a) + '」与「' + label(b) + '」时间重叠（含' + state.turnover + '分钟清场）' });
        if (a.ses.dmId && a.ses.dmId === b.ses.dmId)
          issues.push({ level: 'error', kind: 'dm', ids: [a.ses.id, b.ses.id],
            text: 'DM撞场：' + (a.dm ? a.dm.name : '') + ' 同时主持「' + label(a) + '」与「' + label(b) + '」' });
      }
    }
    active.forEach(f => {
      const label = (f.sc ? f.sc.name : '未命名') + ' ' + fmtTime(f.start);
      if (!f.sc || !f.room || !f.dm)
        issues.push({ level: 'error', kind: 'broken', ids: [f.ses.id], text: '「' + label + '」缺少剧本/房间/DM，请补全' });
      if (f.room && f.sc && f.room.cap < f.maxP)
        issues.push({ level: 'warn', kind: 'cap', ids: [f.ses.id],
          text: '「' + label + '」房间' + f.room.name + '只能坐' + f.room.cap + '人，剧本上限' + f.maxP + '人，满员坐不下' });
      if (f.ses.booked > f.maxP && f.sc)
        issues.push({ level: 'error', kind: 'over', ids: [f.ses.id], text: '「' + label + '」已报' + f.ses.booked + '人超过上限' + f.maxP + '人' });
      if (f.need > 0)
        issues.push({ level: 'warn', kind: 'need', ids: [f.ses.id], text: '「' + label + '」还差' + f.need + '人才够最低开场人数' });
      if (f.ready && f.breakeven > f.ses.booked)
        issues.push({ level: 'warn', kind: 'money', ids: [f.ses.id],
          text: '「' + label + '」能开但没回本：需' + f.breakeven + '人才覆盖DM+房间成本，现' + f.ses.booked + '人' });
      const openS = parseTime(state.openStart), openE = parseTime(state.openEnd);
      if (f.start < openS || f.end > openE + 360) // allow 6h past close for late games, flag beyond
        issues.push({ level: 'warn', kind: 'hours', ids: [f.ses.id], text: '「' + label + '」时间超出营业时段较多，请确认' });
      if (f.ses.depositPaid > f.ses.booked)
        issues.push({ level: 'warn', kind: 'deposit', ids: [f.ses.id], text: '「' + label + '」交定金人数多于已报人数，请核对' });
    });
    // DM daily overload
    const dmCount = {};
    active.forEach(f => { if (f.dm) dmCount[f.ses.dmId] = (dmCount[f.ses.dmId] || 0) + 1; });
    Object.keys(dmCount).forEach(id => {
      const dm = byId(state.dms, id);
      if (dm && dmCount[id] > dm.maxPerDay)
        issues.push({ level: 'warn', kind: 'dmload', ids: active.filter(f => f.ses.dmId === id).map(f => f.ses.id),
          text: dm.name + ' 当天排了' + dmCount[id] + '场，超过其每日上限' + dm.maxPerDay + '场' });
    });
    return { facts, issues };
  }

  function daySummary(state, date) {
    const { facts, issues } = analyse(state, date);
    const active = facts.filter(f => !f.ses.cancelled);
    const openMin = Math.max(1, parseTime(state.openEnd) - parseTime(state.openStart));
    const roomBusy = {};
    active.forEach(f => { roomBusy[f.ses.roomId] = (roomBusy[f.ses.roomId] || 0) + f.dur + state.turnover; });
    const utilisation = state.rooms.length
      ? state.rooms.reduce((t, r) => t + Math.min(1, (roomBusy[r.id] || 0) / openMin), 0) / state.rooms.length : 0;
    return {
      date, sessions: active.length,
      ready: active.filter(f => f.ready).length,
      filling: active.filter(f => f.statusKey === 'filling').length,
      full: active.filter(f => f.statusKey === 'full').length,
      players: active.reduce((t, f) => t + f.ses.booked, 0),
      revenue: active.reduce((t, f) => t + f.revenue, 0),
      fullRevenue: active.reduce((t, f) => t + f.fullRevenue, 0),
      margin: active.reduce((t, f) => t + f.margin, 0),
      depositCollected: active.reduce((t, f) => t + f.depositCollected, 0),
      errors: issues.filter(i => i.level === 'error').length,
      warns: issues.filter(i => i.level === 'warn').length,
      utilisation
    };
  }

  // Waitlist parties that could join a session (date/script/window/size compatible).
  function candidatesFor(state, fact) {
    return state.waitlist.filter(w =>
      w.date === fact.ses.date &&
      (!w.scriptId || w.scriptId === fact.ses.scriptId) &&
      parseTime(w.earliest) <= fact.start && fact.start <= parseTime(w.latest) &&
      w.size <= Math.max(fact.need, fact.seatsLeft));
  }
  // Best subset of candidates summing to exactly `target`, else max fill <= target.
  function bestCombo(cands, target) {
    const pool = cands.slice(0, 16);
    let best = [], bestSum = -1;
    const n = pool.length;
    for (let mask = 0; mask < (1 << n); mask++) {
      let sum = 0; const picked = [];
      for (let i = 0; i < n; i++) if (mask & (1 << i)) { sum += pool[i].size; picked.push(pool[i]); }
      if (sum > target) continue;
      if (sum > bestSum || (sum === bestSum && picked.length < best.length)) { bestSum = sum; best = picked; }
      if (bestSum === target && best.length === 1) break;
    }
    return { parties: best, sum: Math.max(0, bestSum), exact: bestSum === target };
  }
  function matchSuggestions(state, date) {
    const { facts } = analyse(state, date);
    return facts.filter(f => !f.ses.cancelled && f.need > 0).map(f => {
      const cands = candidatesFor(state, f);
      const combo = bestCombo(cands, f.need);
      return { fact: f, candidates: cands, combo, remaining: f.need - combo.sum };
    });
  }

  // Free start slots (30-min grid) where both room and DM are free for dur+turnover.
  function freeSlots(state, date, scriptId, roomId, dmId) {
    const sc = byId(state.scripts, scriptId);
    if (!sc) return [];
    const busy = state.sessions.filter(s => s.date === date && !s.cancelled && (s.roomId === roomId || s.dmId === dmId))
      .map(s => sessionFacts(state, s)).map(f => [f.start, f.busyEnd]);
    const slots = [];
    const from = parseTime(state.openStart), to = parseTime(state.openEnd);
    for (let t = from; t + sc.dur <= to + 360; t += 30) {
      if (!busy.some(([a, b]) => overlaps(t, t + sc.dur + state.turnover, a, b))) slots.push(fmtTime(t));
    }
    return slots;
  }

  function boardText(state, date) {
    const { facts } = analyse(state, date);
    const lines = ['🎭 ' + date + ' 拼场公告'];
    const active = facts.filter(f => !f.ses.cancelled).sort((a, b) => a.start - b.start);
    if (!active.length) lines.push('今日暂无场次，欢迎约本～');
    active.forEach(f => {
      const tag = f.statusKey === 'full' ? '【已满】' : f.need > 0 ? '【缺' + f.need + '人】' : '【可上车】';
      lines.push(tag + fmtTime(f.start) + '《' + (f.sc ? f.sc.name : '?') + '》' +
        (f.sc ? f.sc.genre + '·' + f.minP + '-' + f.maxP + '人·' + fmtDur(f.dur) + '·¥' + f.price + '/人' : '') +
        ' 已报' + f.ses.booked + '/' + f.maxP + (f.room ? ' @' + f.room.name : ''));
    });
    lines.push('定金锁位，跳车定金不退（以店内规则为准）。私聊报名～');
    return lines.join('\n');
  }

  function toCSV(state, date) {
    const { facts } = analyse(state, date);
    const esc = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const rows = [['日期', '开始', '结束', '剧本', '房间', 'DM', '已报', '最低', '上限', '状态', '票价', '预计收入', '成本', '毛利']];
    facts.sort((a, b) => a.start - b.start).forEach(f => rows.push([
      f.ses.date, fmtTime(f.start), fmtTime(f.end), f.sc ? f.sc.name : '', f.room ? f.room.name : '',
      f.dm ? f.dm.name : '', f.ses.booked, f.minP, f.maxP, f.status, f.price, f.revenue, f.cost, f.margin
    ]));
    return '﻿' + rows.map(r => r.map(esc).join(',')).join('\n');
  }

  return { parseTime, fmtTime, fmtDur, overlaps, normalise, byId, sessionFacts, analyse, daySummary,
           candidatesFor, bestCombo, matchSuggestions, freeSlots, boardText, toCSV };
});
