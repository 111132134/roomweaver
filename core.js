/* Times are minutes since midnight inside the solver, HH:MM in scene files. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RoomWeaver = factory();
})(globalThis, function () {
  'use strict';
  const STEP = 15,
    MAX_CHECKS = 150000,
    MAX_NODES = 20000;
  const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const pad = (n) => String(n).padStart(2, '0');
  const clock = (n) => pad(Math.floor(n / 60)) + ':' + pad(n % 60);
  const key = (name) => name.toLowerCase();

  function validate(data, lang = 'zh') {
    const t = (zh, en) => (lang === 'zh' ? zh : en);
    function requireValue(ok, path, zh, en) {
      if (!ok) throw new Error(path + ' · ' + t(zh, en));
    }
    function object(obj, path, fields) {
      requireValue(
        obj &&
          typeof obj === 'object' &&
          !Array.isArray(obj) &&
          Object.keys(obj).every((k) => fields.includes(k)),
        path,
        '对象格式错误或有多余字段',
        'Invalid object or unexpected field'
      );
    }
    function label(value, path, max) {
      requireValue(
        typeof value === 'string' && value.trim() && value.length <= max && !/[\x00-\x1f\x7f]/.test(value),
        path,
        '请填 1 至 ' + max + ' 个字符，限单行',
        'Enter 1–' + max + ' characters on one line'
      );
      return value.trim();
    }
    function array(value, path, max) {
      requireValue(
        Array.isArray(value) && value.length <= max,
        path,
        '应为数组，最多 ' + max + ' 项',
        'Expected an array of up to ' + max + ' items'
      );
      return value;
    }
    function tags(value, path) {
      const list = array(value, path, 20).map((x) => label(x, path, 40));
      requireValue(
        list.every((x) => !/[,，、]/.test(x)) && new Set(list.map(key)).size === list.length,
        path,
        '请去掉重复项，单项不能含逗号或顿号',
        'Remove duplicates and commas within entries'
      );
      return list;
    }
    function count(n, path) {
      requireValue(
        Number.isInteger(n) && n >= 1 && n <= 9999,
        path,
        '人数须为 1 至 9999 的整数',
        'Enter a headcount from 1 to 9999'
      );
      return n;
    }
    const valid = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):(00|15|30|45)$/.test(s);
    function times(a, b, path) {
      requireValue(
        valid(a) && valid(b) && a < b,
        path,
        '时间按 15 分钟对齐，结束须晚于开始',
        'Use 15-minute boundaries and end after start'
      );
    }
    object(data, 'JSON', ['version', 'date', 'start', 'end', 'rooms', 'meetings']);
    const { version, date, start, end } = data;
    requireValue(version === 1 || version === 2, 'version', '仅支持版本 1 和 2', 'Expected version 1 or 2');
    requireValue(
      typeof date === 'string' &&
        /^[1-9]\d{3}-\d\d-\d\d$/.test(date) &&
        Number.isFinite(Date.parse(date)) &&
        new Date(date).toISOString().slice(0, 10) === date,
      'date',
      '请输入有效日期 YYYY-MM-DD',
      'Use a valid date YYYY-MM-DD'
    );
    times(start, end, t('开放时段', 'Opening hours'));
    const names = new Set();
    const rooms = array(data.rooms, 'rooms', 12).map((r, i) => {
      const p = t('会议室 ', 'Room ') + (i + 1);
      object(r, p, ['name', 'capacity', 'equipment']);
      const name = label(r.name, p, 60);
      requireValue(!names.has(key(name)), p, '会议室名称重复', 'Duplicate room name');
      names.add(key(name));
      return { name, capacity: count(r.capacity, p), equipment: tags(r.equipment, p + '.equipment') };
    });
    const meetings = array(data.meetings, 'meetings', 24).map((m, i) => {
      const p = t('会议 ', 'Meeting ') + (i + 1);
      const fields = ['title', 'size', 'earliest', 'latest', 'duration', 'equipment', 'people'];
      if (version === 2) fields.push('setup', 'teardown', 'fixed');
      object(m, p, fields);
      const extra = {};
      if (version === 2) {
        for (const name of ['setup', 'teardown']) {
          const n = m[name] === undefined ? 0 : m[name];
          requireValue(
            Number.isInteger(n) && n >= 0 && n <= 1425 && n % STEP === 0,
            p + '.' + name,
            '布置和撤场时间须为 0 至 1425 分钟，按 15 分钟递增',
            'Use 0 to 1425 minutes in 15-minute increments'
          );
          extra[name] = n;
        }
        if (m.fixed !== undefined && m.fixed !== null) {
          object(m.fixed, p + '.fixed', ['room', 'start']);
          const name = label(m.fixed.room, p + '.fixed.room', 60);
          const room = rooms.find((r) => key(r.name) === key(name));
          requireValue(room, p, '固定的会议室不存在', 'Fixed room does not exist');
          requireValue(valid(m.fixed.start), p, '固定开场须按 15 分钟对齐', 'Use a 15-minute boundary for the fixed start');
          extra.fixed = { room: room.name, start: m.fixed.start };
        }
      }
      const { earliest, latest, duration } = m;
      times(earliest, latest, p);
      requireValue(
        Number.isInteger(duration) && duration >= STEP && duration <= 1425 && duration % STEP === 0,
        p,
        '时长须为 15 至 1425 分钟，按 15 分钟递增',
        'Use 15 to 1425 minutes in 15-minute increments'
      );
      return {
        title: label(m.title, p, 100),
        size: count(m.size, p),
        earliest,
        latest,
        duration,
        equipment: tags(m.equipment, p + '.equipment'),
        people: tags(m.people, p + '.people'),
        ...extra,
      };
    });
    return { version, date, start, end, rooms, meetings };
  }

  function openScene(input, lang) {
    const scene = validate(input, lang);
    if (scene.version === 2) return scene;
    return {
      ...scene,
      version: 2,
      meetings: scene.meetings.map((m) => ({ ...m, setup: 0, teardown: 0 })),
    };
  }

  function schedule(input, lang) {
    const { rooms, meetings, start, end } = openScene(input, lang);
    const open = minutes(start),
      close = minutes(end);
    const shared = meetings.map((m) =>
      meetings.map((n) => {
        const attending = new Set(n.people.map(key));
        return m.people.filter((p) => attending.has(key(p)));
      })
    );
    const gear = rooms.map((r) => new Set(r.equipment.map(key)));
    const plans = meetings.map((m, index) => {
      const fixed = m.fixed;
      const fixedRoom = fixed && rooms.find((r) => r.name === fixed.room);
      const eligible = rooms
        .map((r, room) => ({ room, missing: m.equipment.filter((x) => !gear[room].has(key(x))) }))
        .filter((x) => (!fixed || rooms[x.room] === fixedRoom) && rooms[x.room].capacity >= m.size)
        .sort(
          (a, b) =>
            a.missing.length - b.missing.length ||
            rooms[a.room].capacity - rooms[b.room].capacity ||
            a.room - b.room
        );
      const options = [];
      if (!eligible.length)
        return {
          index,
          options,
          issue: { kind: 'capacity', max: fixedRoom ? fixedRoom.capacity : Math.max(0, ...rooms.map((r) => r.capacity)) },
        };
      if (eligible[0].missing.length) return { index, options, issue: { kind: 'equipment', ...eligible[0] } };
      const fit = eligible.filter((x) => !x.missing.length);
      const first = Math.max(open + m.setup, minutes(m.earliest)),
        last = Math.min(close - m.teardown, minutes(m.latest));
      const all = [];
      for (let at = open + m.setup; at + m.duration + m.teardown <= close; at += STEP) {
        if (fixed && at !== minutes(fixed.start)) continue;
        for (const { room } of fit) {
          const slot = {
            index, room, start: at, end: at + m.duration,
            roomStart: at - m.setup, roomEnd: at + m.duration + m.teardown,
          };
          all.push(slot);
          if (at >= first && slot.end <= last) options.push(slot);
        }
      }
      if (fixed && !options.length) {
        return { index, options, issue: { kind: all.length ? 'fixedWindow' : 'fixedHours' } };
      }
      return { index, options, all, available: Math.max(0, last - first) };
    });

    const queue = plans
      .filter((p) => p.options.length && !meetings[p.index].fixed)
      .sort((a, b) => a.options.length - b.options.length || a.index - b.index);
    const overlaps = (a, b) => a.start < b.end && b.start < a.end;
    const conflict = (a, b) =>
      (a.room === b.room && a.roomStart < b.roomEnd && b.roomStart < a.roomEnd) ||
      (overlaps(a, b) && shared[a.index][b.index].length > 0);
    // Fixed bookings take precedence in input order. Never backtrack over them.
    const active = [];
    for (const p of plans) {
      if (!meetings[p.index].fixed || !p.options.length) continue;
      const slot = p.options[0];
      if (!active.some((other) => conflict(slot, other))) active.push(slot);
    }
    let best = [],
      checks = 0,
      nodes = 0,
      limited = false;
    // Try constrained meetings first. The skip branch allows one long booking
    // to give way to multiple short meetings. Keep the first maximum on ties.
    function visit(depth) {
      if (active.length > best.length) best = active.slice();
      if (active.length + queue.length - depth <= best.length) return;
      if (nodes >= MAX_NODES) {
        limited = true;
        return;
      }
      nodes++;
      for (const slot of queue[depth].options) {
        if (checks >= MAX_CHECKS) {
          limited = true;
          return;
        }
        checks++;
        if (active.some((other) => conflict(slot, other))) continue;
        active.push(slot);
        visit(depth + 1);
        active.pop();
        if (limited || active.length + queue.length - depth <= best.length) return;
      }
      visit(depth + 1);
    }
    visit(0);
    best.sort((a, b) => a.start - b.start || a.room - b.room);
    const waiting = [];
    for (const p of plans) {
      if (best.some((s) => s.index === p.index)) continue;
      if (p.issue) {
        waiting.push({ index: p.index, ...p.issue });
        continue;
      }
      const free = (slot) => !best.some((other) => conflict(slot, other));
      const alternative = p.all.find(free);
      if (!p.options.length) {
        waiting.push({ index: p.index, kind: 'window', available: p.available, alternative });
        continue;
      }
      const slot = p.options.find(free) || p.options[0];
      const other = best.find((b) => meetings[b.index].fixed && conflict(slot, b)) ||
        best.find((b) => conflict(slot, b));
      if (!other) {
        waiting.push({ index: p.index, kind: 'limit', alternative: slot });
      } else {
        const people = overlaps(slot, other) ? shared[p.index][other.index] : [];
        waiting.push({
          index: p.index,
          kind: people.length ? 'people' : overlaps(slot, other) ? 'room' : 'buffer',
          slot,
          other,
          people,
          alternative,
        });
      }
    }
    return { bookings: best, waiting, limited, checks, nodes };
  }

  function explain(scene, issue, lang = 'zh') {
    const t = (zh, en) => (lang === 'zh' ? zh : en);
    const { rooms, meetings } = scene,
      m = meetings[issue.index];
    const { kind, max, room, missing, available, people, slot, other, alternative } = issue;
    const range = (s) => clock(s.start) + '–' + clock(s.end);
    if (kind === 'fixedHours') return t(
      '含布置和撤场后超出开放时段，请检查固定开场或开放时间。',
      'The fixed session including setup and teardown exceeds opening hours.'
    );
    if (kind === 'fixedWindow') return t(
      '固定场次超出会议时间窗，请调整开场或时间窗。',
      'The fixed session falls outside its meeting window. Check the fixed start or window.'
    );
    if (kind === 'capacity' && m.fixed) return t(
      '固定会议室' + m.fixed.room + '只有 ' + max + ' 座，需 ' + m.size + ' 座。',
      'Fixed room ' + m.fixed.room + ' seats ' + max + '. Needs ' + m.size + '.'
    );
    if (kind === 'capacity')
      return max
        ? t(
            '最大会议室只有 ' + max + ' 座，需增设 ' + m.size + ' 座的场地。',
            'Largest room seats ' + max + '. Add a room for ' + m.size + '.'
          )
        : t('尚无会议室，请添加场地。', 'Add a room to begin.');
    if (kind === 'equipment')
      return t(
        rooms[room].name + '缺少' + missing.join('、') + '。补齐设备后会重新检查时段。',
        rooms[room].name + ' needs ' + missing.join(', ') + '. Adding equipment rechecks availability.'
      );
    let reason;
    if (kind === 'window' && !m.setup && !m.teardown)
      reason = t(
        '开放时段内只剩 ' + available + ' 分钟，需 ' + m.duration + ' 分钟。',
        'Only ' + available + ' min within opening hours. Needs ' + m.duration + ' min.'
      );
    if (kind === 'window' && (m.setup || m.teardown)) reason = t(
      '预留布置和撤场后，时间窗内仅余 ' + available + ' 分钟，会议需 ' + m.duration + ' 分钟。',
      'After setup and teardown, only ' + available + ' min fit the window. Needs ' + m.duration + ' min.'
    );
    if (kind === 'limit') reason = t('已达到搜索上限。', 'Search limit reached.');
    if (other && kind !== 'buffer') {
      const who = kind === 'people' ? people.join(t('、', ', ')) : rooms[slot.room].name;
      const title = meetings[other.index].title;
      reason = t(
        '例如 ' + range(slot) + '，' + who + '已有「' + title + '」。',
        'At ' + range(slot) + ', ' + who + ' is booked for “' + title + '”.'
      );
    }
    if (kind === 'buffer') {
      const hold = (s) => clock(s.roomStart) + '–' + clock(s.roomEnd);
      const title = meetings[other.index].title;
      reason = t(
        '算上布置和撤场，' + rooms[slot.room].name + '需占用 ' + hold(slot) + '，与「' + title + '」的 ' + hold(other) + ' 重叠。',
        'Room use ' + hold(slot) + ' including setup and teardown overlaps “' + title + '” at ' + hold(other) + '.'
      );
    }
    if (m.fixed) return reason + t('请修改或解除固定。', ' Edit or release the fixed booking.');
    if (alternative)
      return reason + t('可改到 ', ' Try ') + range(alternative) + ' · ' + rooms[alternative.room].name;
    return (
      reason +
      (kind === 'window'
        ? t('请调整时间窗或时长。', ' Change the window or duration.')
        : t('请调整会议时间窗或时长。', ' Adjust meeting windows or durations.'))
    );
  }

  function csv(scene, result, lang = 'zh') {
    const zh = lang === 'zh';
    const rows = [
      zh
        ? ['日期', '会议', '会议室', '开始', '结束', '人数', '设备', '参会人', '未排入原因']
        : ['Date', 'Meeting', 'Room', 'Start', 'End', 'Size', 'Equipment', 'People', 'Reason if unscheduled'],
    ];
    rows[0].push(...(zh
      ? ['布置分钟', '撤场分钟', '场地占用开始', '场地占用结束', '固定会议室', '固定开场']
      : ['Setup min', 'Teardown min', 'Room from', 'Room until', 'Fixed room', 'Fixed start']));
    for (const x of [...result.bookings, ...result.waiting]) {
      const m = scene.meetings[x.index];
      const where = x.kind ? ['', '', ''] : [scene.rooms[x.room].name, clock(x.start), clock(x.end)];
      rows.push([
        scene.date,
        m.title,
        ...where,
        m.size,
        m.equipment.join(', '),
        m.people.join(', '),
        x.kind ? explain(scene, x, lang) : '',
        m.setup ?? 0,
        m.teardown ?? 0,
        x.kind ? '' : clock(x.roomStart),
        x.kind ? '' : clock(x.roomEnd),
        m.fixed?.room || '',
        m.fixed?.start || '',
      ]);
    }
    function quote(value) {
      let s = String(value);
      if (/^[\s\u200b]*[=+@\-＝＋＠－]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return '\uFEFF' + rows.map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n';
  }

  function fold(line) {
    const encoder = new TextEncoder();
    let length = 0,
      output = '';
    for (const ch of line) {
      const bytes = encoder.encode(ch).length;
      if (length + bytes > 75) {
        output += '\r\n ';
        length = 1;
      }
      length += bytes;
      output += ch;
    }
    return output;
  }

  function ics(scene, result) {
    const escape = (s) =>
      s
        .replace(/\\/g, '\\\\')
        .replace(/\r\n?|\n/g, '\\n')
        .replace(/[,;]/g, '\\$&');
    const stamp = new Date()
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '');
    const local = (n) => scene.date.replace(/-/g, '') + 'T' + clock(n).replace(':', '') + '00';
    const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
      n.toString(16).padStart(8, '0')
    ).join('');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RoomWeaver//Schedule 1.0//EN'];
    for (const x of result.bookings) {
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + id + '-' + x.index + '@roomweaver.invalid',
        'DTSTAMP:' + stamp,
        'DTSTART:' + local(x.start),
        'DTEND:' + local(x.end),
        'SUMMARY:' + escape(scene.meetings[x.index].title),
        'LOCATION:' + escape(scene.rooms[x.room].name),
        'END:VEVENT'
      );
    }
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }
  return { STEP, MAX_CHECKS, MAX_NODES, clock, minutes, validate, openScene, schedule, explain, csv, ics };
});
