(function () {
  'use strict';
  const { openScene, schedule, explain, csv, ics, clock, minutes, STEP } = RoomWeaver;
  let lang = 'zh',
    scene = openScene(exampleDay),
    result = schedule(scene);
  let list = false,
    dirty = false,
    sample = true;
  const t = (zh, en) => (lang === 'zh' ? zh : en);
  const $ = (id) => document.getElementById(id);
  function el(tag, className = '', text = '') {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }
  const paths = {
    lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
    calendar: 'M3 6h18v15H3zM3 11h18M8 3v5m8-5v5',
    plus: 'M12 4v16M4 12h16',
    save: 'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
    open: 'M3 19V5h7l2 3h9v3M3 19l3-8h16l-3 8z',
    arrow: 'M7 10l5 5 5-5',
    edit: 'm4 16 12-12 4 4L8 20H4zm10-10 4 4',
    grid: 'M3 5h10v4H3zm8 10h10v4H11zM3 15h4M17 7h4',
    list: 'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',
    alert: 'M12 3 2 21h20zM12 10v4m0 3v.3',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7v5l4 2',
  };
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'icon');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', paths[name]);
    svg.append(path);
    return svg;
  }
  function button(id, title, action, symbol, style = '') {
    const b = el('button', style, title);
    b.type = 'button';
    if (id) b.id = id;
    if (symbol) b.prepend(icon(symbol));
    b.onclick = action;
    return b;
  }
  function download(type) {
    const file = {
      json: ['application/json', () => JSON.stringify(scene, null, 2)],
      csv: ['text/csv', () => csv(scene, result, lang)],
      ics: ['text/calendar', () => ics(scene, result)],
    }[type];
    const blob = new Blob([file[1]()], { type: file[0] + ';charset=utf-8' });
    const a = el('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = 'roomweaver-' + scene.date + '.' + type;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    $('notice').textContent = t('已请求下载，请检查下载目录。', 'Download requested. Check your downloads.');
  }

  function status() {
    const state = dirty
      ? t('有修改，请确认 JSON 已保存', 'Edited · check your saved JSON')
      : sample
        ? t('示例日程', 'Sample day')
        : t('本地日程', 'Local day');
    $('foot').replaceChildren(
      el('span', 'state', state),
      el(
        'span',
        '',
        t(
          '每次应用后重新排程 · 关闭页面不保留修改 · ICS 使用本地时间',
          'Replans on apply · No browser storage · ICS uses local time'
        )
      ),
      button('clear', t('清空会议和场地', 'Clear meetings and rooms'), () => {
        if (
          confirm(
            t(
              '移除全部会议和会议室？如需保留，请先保存 JSON。',
              'Remove all meetings and rooms? Save JSON first to keep a copy.'
            )
          )
        ) {
          apply({ ...scene, rooms: [], meetings: [] });
        }
      })
    );
  }

  function render() {
    document.documentElement.lang = t('zh-CN', 'en');
    $('subtitle').textContent = t('会议室排程', 'Room scheduling');
    document.title = 'RoomWeaver · ' + $('subtitle').textContent;
    $('files').replaceChildren(
      button('load', t('打开 JSON', 'Open JSON'), load, 'open'),
      button('save', t('保存 JSON', 'Save JSON'), () => download('json'), 'save'),
      button('language', t('EN', '中文'), () => {
        lang = t('en', 'zh');
        render();
      })
    );
    const date = new Date(scene.date + 'T12:00:00Z').toLocaleDateString(t('zh-CN', 'en-GB'), {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'short',
    });
    const day = button('settings', date, () => edit('day'), 'calendar');
    day.append(icon('arrow'));
    $('day').replaceChildren(
      day,
      button('hours', scene.start + ' – ' + scene.end, () => edit('day'), 'clock')
    );
    const cal = button('ics', t('日历 ICS', 'Calendar ICS'), () => download('ics'), 'calendar');
    cal.disabled = !result.bookings.length;
    cal.title = t('仅已排入的会议，使用本地时间', 'Scheduled meetings only, local time');
    $('actions').replaceChildren(
      button('csv', t('导出 CSV', 'Export CSV'), () => download('csv'), 'save'),
      cal,
      button('add', t('添加会议', 'Add meeting'), () => edit('meetings'), 'plus', 'primary')
    );
    $('views').replaceChildren(
      button(
        'timeline',
        t('时间轴', 'Timeline'),
        () => {
          list = false;
          render();
        },
        'grid'
      ),
      button(
        'meetings',
        t('会议清单', 'Meetings'),
        () => {
          list = true;
          render();
        },
        'list'
      )
    );
    $('timeline').setAttribute('aria-pressed', !list);
    $('meetings').setAttribute('aria-pressed', list);
    const n = result.bookings.length,
      total = scene.meetings.length,
      waiting = result.waiting.length;
    $('counts').replaceChildren(
      el('span', 'ready', n + ' / ' + total + t(' 已排入', ' scheduled')),
      el('a', 'pending', waiting + t(' 待调整', ' conflicts'))
    );
    $('counts').lastChild.href = '#conflicts';
    $('notice').textContent = '';
    $('grid').hidden = list;
    $('table').hidden = !list;
    $('legend').replaceChildren(
      icon('lock'), t('固定场地和开场', 'Fixed room and start'),
      el('span', 'stripe'), t('布置与撤场', 'Setup and teardown')
    );
    $('legend').hidden = list || !scene.meetings.some((m) => m.fixed || m.setup || m.teardown);
    if (list) drawTable();
    else drawGrid();
    drawIssues();
    status();
  }

  const range = (s) => clock(s.start) + '–' + clock(s.end);
  const summary = (m) => m.size + t(' 人', ' people') + ' · ' + m.duration + t(' 分钟', ' min');
  function roomUse(s) {
    return t('场地占用 ', 'Room use ') + clock(s.roomStart) + '–' + clock(s.roomEnd);
  }
  function drawGrid() {
    const start = minutes(scene.start),
      span = minutes(scene.end) - start;
    const board = el('div', 'lanes');
    board.style.setProperty('--width', Math.max(420, (span / 60) * 121) + 'px');

    const header = el('div', 'corner');
    header.append(
      el('strong', '', t('会议室', 'Rooms') + ' · ' + scene.rooms.length),
      button('newRoom', t('新增', 'Add'), () => edit('rooms'), 'plus')
    );
    const axis = el('div', 'axis');
    function tick(i) {
      const text = el('span', '', clock(start + i));
      text.style.left = (100 * i) / span + '%';
      axis.append(text);
    }
    tick(0);
    for (let i = 60; i <= span - 30; i += 60) tick(i);
    tick(span);
    board.append(header, axis);
    scene.rooms.forEach((room, i) => {
      const roomButton = button('room' + i, '', () => edit('rooms', i), '', 'room');
      const title = el('strong', '', room.name);
      title.append(icon('edit'));
      const capacity = room.capacity + t(' 座', ' seats');
      const equipment = room.equipment.join(' · ');
      const info = el('span', '', capacity + (equipment ? ' · ' + equipment : ''));
      roomButton.title = room.name + ' · ' + info.textContent;
      roomButton.append(title, info);
      const lane = el('div', 'lane tone' + (i % 4));
      for (let j = STEP; j < span; j += STEP) {
        const mark = el('span', j % 60 === 0 ? 'tick hour' : 'tick');
        mark.style.left = (100 * j) / span + '%';
        lane.append(mark);
      }
      for (const s of result.bookings.filter((x) => x.room === i)) {
        const m = scene.meetings[s.index];
        const b = button('event' + s.index, '', () => edit('meetings', s.index), '', 'event');
        b.title = [
          m.title, range(s), summary(m), room.name, roomUse(s),
          ...(m.fixed ? [t('固定', 'Fixed')] : []), ...m.people, ...m.equipment,
        ].join(' · ');
        const buffer = (from, to, phase) => {
          if (from === to) return;
          const mark = el('span', 'stripe buffer');
          mark.style.left = (100 * (from - start)) / span + '%';
          mark.style.width = (100 * (to - from)) / span + '%';
          mark.title = [m.title, phase, clock(from) + '–' + clock(to)].join(' · ');
          lane.append(mark);
        };
        buffer(s.roomStart, s.start, t('布置', 'Setup'));
        buffer(s.end, s.roomEnd, t('撤场', 'Teardown'));
        b.setAttribute('aria-label', b.title);
        b.style.left = (100 * (s.start - start)) / span + '%';
        b.style.width = (100 * m.duration) / span + '%';
        if (m.duration < 60 && span > 240) b.classList.add('short');
        const label = el('strong', '', m.title);
        if (m.fixed) label.prepend(icon('lock'));
        b.append(label, el('span', '', range(s)));
        lane.append(b);
      }
      board.append(roomButton, lane);
    });
    $('grid').replaceChildren(board);
    if (!scene.rooms.length)
      $('grid').append(
        el('p', 'empty', t('点「新增」添加第一间会议室。', 'Use Add to create your first room.'))
      );
  }

  function drawTable() {
    $('table').replaceChildren();
    for (const s of [...result.bookings, ...result.waiting]) {
      const m = scene.meetings[s.index];
      const b = button('item' + s.index, '', () => edit('meetings', s.index), '', 'row');
      b.append(
        el('strong', '', m.title),
        el('span', '', summary(m)),
        el('span', '', m.people.join(' · ')),
        el('span', '', m.equipment.join(' · ')),
        el(
          'span',
          s.kind ? 'unplaced' : '',
          s.kind ? t('待调整', 'Unscheduled') : range(s) + ' · ' + scene.rooms[s.room].name
        ),
        icon('edit')
      );
      if (m.fixed) b.firstChild.prepend(icon('lock'));
      if (!s.kind && (m.setup || m.teardown)) {
        b.children[4].append(el('small', 'hold', roomUse(s)));
      }
      $('table').append(b);
    }
    if (!scene.meetings.length) $('table').append(el('p', 'empty', t('还没有会议。', 'No meetings yet.')));
  }

  function drawIssues() {
    const count = result.waiting.length;
    const h = el(
      'h2',
      '',
      count ? t('待调整', 'Unscheduled') : t('没有待调整的会议', 'No scheduling conflicts')
    );
    if (count) h.append(el('span', 'badge', count));
    $('conflicts').replaceChildren(h);
    if (result.limited) {
      $('conflicts').append(
        el(
          'p',
          'warning',
          t(
            '已达到搜索上限，当前结果可能还有改进空间。可缩小部分会议的时间窗再试。',
            'Search limit reached. More meetings may fit. Try narrowing some windows.'
          )
        )
      );
    }
    const types = {
      buffer: t('转场冲突', 'Room buffer'),
      fixedHours: t('场地未开放', 'Closed'),
      fixedWindow: t('开场不符', 'Fixed time'),
      capacity: t('座位不足', 'Capacity'),
      equipment: t('缺少设备', 'Equipment'),
      people: t('人员冲突', 'Attendee'),
      room: t('场地冲突', 'Room busy'),
      window: t('时段不足', 'Window'),
      limit: t('搜索上限', 'Limit'),
    };
    for (const issue of result.waiting) {
      const m = scene.meetings[issue.index];
      const row = el('div', 'issue');
      const title = el('div', 'issueTitle');
      title.append(
        el('strong', '', m.title),
        el('span', '', m.earliest + '–' + m.latest + ' · ' + summary(m))
      );
      if (m.fixed) {
        title.firstChild.prepend(icon('lock'));
        title.append(el('span', 'unplaced', m.fixed.room + ' · ' + m.fixed.start));
      }
      const kind = el('span', 'kind', types[issue.kind]);
      kind.prepend(icon('alert'));
      row.append(
        title,
        kind,
        el('span', 'detail', explain(scene, issue, lang)),
        button('fix' + issue.index, t('调整', 'Edit'), () => edit('meetings', issue.index), 'edit')
      );
      $('conflicts').append(row);
    }
  }

  function apply(data, imported = false) {
    const next = openScene(data, lang);
    const scheduleNext = schedule(next, lang);
    scene = next;
    result = scheduleNext;
    dirty = !imported;
    sample = false;
    if ($('dialog').open) $('dialog').close();
    render();
  }
  function field(name, title, value, type = 'text', attrs = {}) {
    const label = el('label', '', title);
    const input = el(type === 'textarea' ? 'textarea' : 'input');
    if (type !== 'textarea') input.type = type;
    input.id = name;
    Object.assign(input, attrs);
    input.value = value;
    label.append(input);
    return label;
  }
  function pair(...fields) {
    const row = el('div', 'pair');
    row.append(...fields);
    return row;
  }
  function dialog(title, fields, confirmAction, removeAction) {
    $('heading').textContent = title;
    $('close').ariaLabel = t('关闭', 'Close');
    $('error').textContent = '';
    $('fields').replaceChildren(...fields);
    const submit = el('button', 'primary', t('应用并排程', 'Apply & schedule'));
    submit.id = 'apply';
    submit.type = 'submit';
    $('buttons').replaceChildren(
      button('cancel', t('取消', 'Cancel'), () => $('dialog').close()),
      submit
    );
    if (removeAction)
      $('buttons').prepend(
        button(
          'remove',
          t('移除', 'Remove'),
          () => {
            if (confirm(t('从日程中移除此项？', 'Remove this entry from the day?'))) removeAction();
          },
          '',
          'danger'
        )
      );
    $('editor').onsubmit = (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      try {
        confirmAction();
      } catch (err) {
        $('error').textContent = err.message;
      }
    };
    $('dialog').showModal();
    $('fields').querySelector('input,textarea').focus();
  }
  const value = (name) => $(name).value;
  const entries = (name) =>
    value(name)
      .split(/[,，、]/)
      .map((x) => x.trim())
      .filter(Boolean);
  const timeField = (name, title, time) => field(name, title, time, 'time', { step: STEP * 60 });
  const numberField = (name, title, n) => field(name, title, n, 'number', { min: 1, max: 9999 });
  function edit(type, index) {
    if (type === 'day') {
      dialog(
        t('日期与开放时段', 'Date & opening hours'),
        [
          field('date', t('会议日期', 'Day'), scene.date, 'date'),
          pair(
            timeField('start', t('开放', 'Opens'), scene.start),
            timeField('end', t('关闭', 'Closes'), scene.end)
          ),
          el(
            'p',
            '',
            t(
              '修改日期会整天平移。调整开放时段会保留每场会议原有的时间窗。',
              'Changing the date moves the entire day. Opening hours do not change individual meeting windows.'
            )
          ),
        ],
        () => apply({ ...scene, date: value('date'), start: value('start'), end: value('end') })
      );
      return;
    }
    const adding = index === undefined,
      room = type === 'rooms';
    const item = scene[type][index] || {
      name: '',
      title: '',
      capacity: 12,
      size: 6,
      equipment: [],
      people: [],
      duration: 60,
      earliest: scene.start,
      latest: scene.end,
    };
    const fields = [];
    if (room) {
      fields.push(
        field('name', t('会议室名称', 'Room name'), item.name),
        numberField('capacity', t('座位数', 'Seats'), item.capacity)
      );
    } else {
      fields.push(
        field('title', t('会议名称', 'Meeting title'), item.title),
        pair(
          numberField('size', t('参会总人数', 'Headcount'), item.size),
          field('duration', t('时长（分钟）', 'Duration (min)'), item.duration, 'number', {
            min: STEP,
            step: STEP,
          })
        ),
        pair(
          timeField('earliest', t('最早开始', 'Earliest start'), item.earliest),
          timeField('latest', t('最晚结束', 'Latest end'), item.latest)
        )
      );
      const booking = result.bookings.find((x) => x.index === index);
      const fixedRoom = el('label', '', t('固定会议室', 'Fixed room'));
      const select = el('select');
      select.id = 'fixedRoom';
      select.add(new Option(t('自动排程', 'Automatic'), ''));
      for (const r of scene.rooms) select.add(new Option(r.name, r.name));
      select.value = item.fixed?.room || '';
      fixedRoom.append(select);
      const startField = timeField('fixedStart', t('固定开场', 'Fixed start'),
        item.fixed?.start || (booking ? clock(booking.start) : item.earliest));
      const startInput = startField.querySelector('input');
      select.onchange = () => { startInput.disabled = !select.value; };
      select.onchange();
      const bufferAttrs = { min: 0, max: 1425, step: STEP };
      fields.push(
        pair(
          field('setup', t('布置（分钟）', 'Setup (min)'), item.setup ?? 0, 'number', bufferAttrs),
          field('teardown', t('撤场（分钟）', 'Teardown (min)'), item.teardown ?? 0, 'number', bufferAttrs)
        ),
        pair(fixedRoom, startField),
        el('p', '', t('布置和撤场只占用会议室。选择场地后，开场时刻也会固定。',
          'Setup and teardown reserve only the room. Choosing a room also fixes the start time.'))
      );
      const issue = result.waiting.find((x) => x.index === index);
      if (issue?.alternative) {
        const free = issue.alternative;
        fields.push(
          button(
            'suggest',
            t('试用空档 ', 'Use free slot ') + range(free),
            () => {
              $('earliest').value = clock(free.start);
              $('latest').value = clock(free.end);
              startInput.value = clock(free.start);
            },
            'clock'
          )
        );
      }
      fields.push(
        field('people', t('需避开撞期的参会人', 'Attendees to check for conflicts'), item.people.join(', '))
      );
    }
    fields.push(
      field(
        'equipment',
        room ? t('现有设备', 'Available equipment') : t('所需设备', 'Required equipment'),
        item.equipment.join(', ')
      ),
      el(
        'p',
        '',
        t(
          '人名和设备用逗号分隔，可留空。按名称匹配，忽略大小写。',
          'Use commas between people or equipment. Both fields are optional. Names ignore case.'
        )
      )
    );
    const gear = [...new Set(scene.rooms.flatMap((x) => x.equipment))];
    if (!room && gear.length) fields.push(el('p', '', t('场地已有 ', 'On site · ') + gear.join(' / ')));
    const label = room
      ? adding
        ? t('添加会议室', 'Add room')
        : t('编辑会议室', 'Edit room')
      : adding
        ? t('添加会议', 'Add meeting')
        : t('编辑会议', 'Edit meeting');
    dialog(
      label,
      fields,
      () => {
        const equipment = entries('equipment');
        const changed = room
          ? { name: value('name'), capacity: Number(value('capacity')), equipment }
          : {
              title: value('title'),
              size: Number(value('size')),
              duration: Number(value('duration')),
              setup: $('setup').valueAsNumber,
              teardown: $('teardown').valueAsNumber,
              fixed: value('fixedRoom') ? { room: value('fixedRoom'), start: value('fixedStart') } : null,
              earliest: value('earliest'),
              latest: value('latest'),
              people: entries('people'),
              equipment,
            };
        const next = scene[type].slice();
        next[adding ? next.length : index] = changed;
        const data = { ...scene, [type]: next };
        if (room && !adding && changed.name !== item.name) {
          data.meetings = scene.meetings.map((m) => m.fixed?.room === item.name
            ? { ...m, fixed: { ...m.fixed, room: changed.name } } : m);
        }
        apply(data);
      },
      adding ? null : () => {
        if (room && scene.meetings.some((m) => m.fixed?.room === item.name)) {
          $('error').textContent = t('有会议固定在此处，请先解除固定或改换会议室。',
            'Release or move fixed bookings before removing this room.');
          return;
        }
        apply({ ...scene, [type]: scene[type].filter((_, i) => i !== index) });
      }
    );
  }

  function load() {
    const file = field('file', t('选择场景文件', 'Choose scene file'), '', 'file', {
      accept: '.json,application/json',
    });
    const raw = field(
      'raw',
      t('也可以在这里编辑 JSON', 'Or edit JSON here'),
      JSON.stringify(scene, null, 2),
      'textarea',
      { spellcheck: false }
    );
    const input = file.querySelector('input');
    const text = raw.querySelector('textarea');
    let loadedText = null;
    text.oninput = () => {
      input.value = '';
      $('apply').disabled = false;
      $('error').textContent = '';
    };
    input.onchange = async () => {
      const selected = input.files[0];
      if (!selected) return;
      const submit = $('apply');
      submit.disabled = text.disabled = input.disabled = true;
      try {
        if (selected.size > 1024 * 1024) throw new Error();
        const content = new TextDecoder('utf-8', { fatal: true }).decode(await selected.arrayBuffer());
        if (!input.isConnected) return;
        text.value = content;
        loadedText = text.value;
        submit.disabled = false;
        $('error').textContent = '';
      } catch {
        loadedText = null;
        if (input.isConnected)
          $('error').textContent = t(
            '未读入新文件。请另选 1 MiB 以内的 UTF-8 文件，或手动修改下方原文。',
            'File not loaded. Choose UTF-8 up to 1 MiB or edit the previous text below.'
          );
      } finally {
        text.disabled = input.disabled = false;
      }
    };
    dialog(
      t('打开或编辑场景', 'Open or edit scene'),
      [
        file,
        raw,
        el(
          'p',
          '',
          t(
            '应用会替换当前日程。关闭窗口可保留原内容。',
            'Apply replaces the current day. Cancel to keep it.'
          )
        ),
      ],
      () => {
        if (new Blob([text.value]).size > 1024 * 1024) throw new Error(t('JSON 过长', 'JSON too large'));
        let data;
        try {
          data = JSON.parse(text.value);
        } catch {
          throw new Error(
            t('JSON 格式错误，请检查引号、逗号和括号。', 'Invalid JSON. Check quotes, commas and brackets.')
          );
        }
        apply(data, loadedText === text.value);
      }
    );
  }
  window.addEventListener('beforeunload', event => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  $('close').onclick = () => $('dialog').close();
  render();
})();
