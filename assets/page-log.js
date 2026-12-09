/* ==========================================================================
   星练 Starlog · 记录页
   负责：新建 / 编辑一条记录；URL 参数、通用字段、力量编辑、校验、保存与回跳
   被谁用：log.html
   说明：Phase 10 开放力量编辑（部位 / 动作 / 组次）；Phase 11 加入爬坡 / 游泳 / 跑步
         三个有氧分支。读写拆成 readForm / fillForm，校验拆成 validate；力量细节另有
         readStrength / strengthTotals / validateStrength，有氧细节见 readCardio / validateCardio。
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const PERF_WORDS = ['', '差', '一般', '还行', '很好', '爆棚'];
  const CATALOG = SL.CATALOG || null;
  const FIELD_ORDER = [
    'type', 'date', 'endTime', 'durationMin', 'calories', 'location',
    'strength', 'incline', 'swim', 'run', 'yoga', 'activity', 'custom',
    'avgHr', 'maxHr', 'performance', 'mood', 'note',
  ];
  const KNOWN_TYPES = CATALOG
    ? CATALOG.types()
    : ['strength', 'incline', 'swim', 'run', 'yoga', 'custom'];
  const CARDIO_TYPES = ['incline', 'swim', 'run'];
  const ACTIVITY_TYPES = ['hike', 'cycle', 'jump', 'climb', 'basketball', 'tennis', 'badminton', 'stretch'];
  const SUPPORTED_TYPES = CATALOG
    ? CATALOG.types()
    : ['strength', 'custom'].concat(CARDIO_TYPES, ACTIVITY_TYPES, ['yoga']);
  const STROKES = ['freestyle', 'breaststroke', 'backstroke', 'butterfly', 'medley'];
  const TYPE_LABELS = KNOWN_TYPES.reduce(function (out, id) {
    const sport = CATALOG && CATALOG.byId(id);
    out[id] = sport ? sport.short : id;
    return out;
  }, {});
  const PART_KEYS = ['back', 'chest', 'shoulders', 'arms', 'core', 'legs'];
  const PART_LABELS = {
    back: '背部',
    chest: '胸部',
    shoulders: '肩部',
    arms: '手臂',
    core: '腹部',
    legs: '臀腿',
  };
  /* 记录卡公仔：优先按已选部位挑，没有就用力量的默认图 */
  const REF_PATTERN = /^(?:index|sport|day)\.html(?:[?#][^"'\s\\]*)?$/;

  let pageState = null;
  let photoState = { ids: [], added: [], original: [], saved: true, busy: false };

  function warn(message) {
    if (window.console && typeof window.console.warn === 'function') {
      window.console.warn('[starlog] ' + message);
    }
  }

  function q(sel, root) {
    return (root || document).querySelector(sel);
  }

  function qa(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function escText(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function nowTime() {
    const d = new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function valueOf(form, name) {
    const input = q('[data-field="' + name + '"]', form);
    return input ? String(input.value == null ? '' : input.value).trim() : '';
  }

  function numberOf(form, name) {
    const raw = valueOf(form, name);
    if (!raw) return null;
    const n = Number(raw);
    return isFinite(n) ? n : NaN;
  }

  function perfValue(form) {
    const group = q('[data-field="performance"]', form);
    if (!group) return 0;
    const raw = Number(group.getAttribute('data-value'));
    if (isFinite(raw) && raw >= 1 && raw <= 5) return Math.round(raw);
    const checked = q('.perf-btn[aria-checked="true"]', group);
    return checked ? Number(checked.getAttribute('data-perf')) || 0 : 0;
  }

  function moodValue(form) {
    const group = q('[data-field="mood"]', form);
    if (!group) return null;
    const raw = Number(group.getAttribute('data-value'));
    return isFinite(raw) && raw >= 1 && raw <= 5 ? Math.round(raw) : null;
  }

  function setMood(form, value) {
    const group = q('[data-field="mood"]', form);
    if (!group) return;
    let next = Math.round(Number(value));
    if (!isFinite(next) || next < 1 || next > 5) next = null;
    group.setAttribute('data-value', next == null ? '' : String(next));
    qa('.mood-btn', group).forEach(function (button, index) {
      const on = next != null && Number(button.getAttribute('data-mood')) === next;
      button.setAttribute('aria-checked', on ? 'true' : 'false');
      button.classList.toggle('is-on', on);
      button.tabIndex = on || (next == null && index === 0) ? 0 : -1;
    });
  }

  /* 五颗表现星：1 难过 → 5 超开心，表情直接画在星形里 */
  function perfFace(level) {
    const lv = Math.max(1, Math.min(5, Math.round(Number(level) || 3)));
    const eyes = lv === 5
      ? '<path class="perf-ink" d="M12.4 17q1.8-2 3.6 0M20 17q1.8-2 3.6 0" stroke-width="1.5" fill="none"/>'
      : '<circle class="perf-ink" cx="14.2" cy="16.8" r="1.45"/><circle class="perf-ink" cx="21.8" cy="16.8" r="1.45"/>';
    const brows = lv <= 2
      ? '<path class="perf-ink" d="M12.1 14.1l3.2 1.1M23.9 14.1l-3.2 1.1" stroke-width="1.2" fill="none"/>'
      : '';
    const mouths = [
      '',
      'M14.4 23.7q3.6-3.2 7.2 0',
      'M14.6 23.1q3.4-1.7 6.8 0',
      'M14.8 22.6h6.4',
      'M14.4 21.9q3.6 3 7.2 0',
      'M13.8 21.2q4.2 5 8.4 0',
    ];
    const tear = lv === 1
      ? '<path class="perf-ink" d="M24.8 18.3c.8 1.3 1 2 0 2.7-.9-.7-.8-1.4 0-2.7z"/>'
      : '';
    const blush = lv >= 4
      ? '<ellipse class="perf-blush" cx="11.4" cy="20.7" rx="1.8" ry="1.1"/><ellipse class="perf-blush" cx="24.6" cy="20.7" rx="1.8" ry="1.1"/>'
      : '';
    return '<svg class="perf-face-svg" viewBox="0 0 36 36" aria-hidden="true" focusable="false">' +
      '<path class="perf-star" d="M18 2.8l4.9 10 11 1.6-8 7.8 1.9 11L18 27.9 8.2 33.2l2-11L2.1 14.4l11-1.6z"/>' +
      eyes + brows +
      '<path class="perf-mouth" d="' + mouths[lv] + '" stroke-width="1.7" fill="none"/>' +
      tear + blush +
    '</svg>';
  }

  function renderPerfFaces(form) {
    qa('.perf-btn[data-perf]', form).forEach(function (button) {
      const host = q('[data-perf-face]', button);
      if (host) host.innerHTML = perfFace(button.getAttribute('data-perf'));
    });
  }

  /* ---------- 1. 力量细节的纯函数 ---------- */
  function partArtKey(parts) {
    if (CATALOG) return CATALOG.defaultArt('strength', { parts: parts || [] });
    const first = Array.isArray(parts) && parts.length ? parts[0] : '';
    return first === 'chest' || first === 'legs' || first === 'back' || first === 'shoulders' ? first : 'bread';
  }

  /* 24 小时制时间 → 分钟；无效返回 null */
  function timeToMin(value) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value == null ? '' : value).trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }

  function minToTime(total) {
    if (!isFinite(total)) return '';
    const mins = ((Math.round(total) % 1440) + 1440) % 1440;
    return pad2(Math.floor(mins / 60)) + ':' + pad2(mins % 60);
  }

  function syncStartPreview(form) {
    const node = q('[data-start-preview]', form);
    if (!node) return;
    const start = startTimeFrom(valueOf(form, 'endTime'), numberOf(form, 'durationMin'));
    node.textContent = start || '—';
  }

  /* 结束时间 − 时长 = 开始时间；跨午夜自动回绕 */
  function startTimeFrom(endTime, durationMin) {
    const end = timeToMin(endTime);
    const duration = Number(durationMin);
    if (end == null || !isFinite(duration) || duration <= 0) return '';
    return minToTime(end - duration);
  }

  /* 开始时间 + 时长 = 结束时间；用于编辑旧记录时回填 */
  function endTimeFrom(startTime, durationMin) {
    const start = timeToMin(startTime);
    const duration = Number(durationMin);
    if (start == null || !isFinite(duration) || duration <= 0) return startTime || '';
    return minToTime(start + duration);
  }

  function strengthTotals(detail) {
    const strength = detail || {};
    const exercises = strength && Array.isArray(strength.exercises) ? strength.exercises : [];
    let sets = 0;
    let volume = 0;
    let selfWeight = false;
    exercises.forEach(function (exercise) {
      const rows = exercise && Array.isArray(exercise.sets) ? exercise.sets : [];
      rows.forEach(function (set) {
        sets += 1;
        const weightRaw = set && set.weight;
        const weight = Number(weightRaw);
        const reps = Number(set && set.reps);
        if ((weightRaw === 0 || weightRaw === '0') && reps > 0) selfWeight = true;
        if (isFinite(weight) && isFinite(reps) && weight > 0 && reps > 0) {
          volume += weight * reps;
        }
      });
    });
    return { sets: sets, volume: Math.round(volume * 10) / 10, selfWeight: selfWeight };
  }

  /* 历史动作名：按出现次数降序，次数相同按名称；同一次记录里同名只算一次 */
  function collectExerciseNames(sessions) {
    const seen = {};
    const order = [];
    (Array.isArray(sessions) ? sessions : []).forEach(function (session) {
      const strength = session && session.detail;
      const exercises = strength && Array.isArray(strength.exercises) ? strength.exercises : [];
      const inSession = {};
      exercises.forEach(function (exercise) {
        const name = String((exercise && exercise.name) || '').trim();
        if (!name || inSession[name]) return;
        inSession[name] = true;
        if (!seen[name]) {
          seen[name] = 0;
          order.push(name);
        }
        seen[name] += 1;
      });
    });
    return order.sort(function (a, b) {
      if (seen[b] !== seen[a]) return seen[b] - seen[a];
      return a.localeCompare(b, 'zh-CN');
    });
  }

  function validateStrength(detail) {
    const exercises = detail && Array.isArray(detail.exercises) ? detail.exercises : [];
    for (let i = 0; i < exercises.length; i += 1) {
      const exercise = exercises[i] || {};
      const name = String(exercise.name == null ? '' : exercise.name).trim();
      const rows = Array.isArray(exercise.sets) ? exercise.sets : [];
      const label = name ? '「' + name + '」' : '第 ' + (i + 1) + ' 个动作';
      if (!name) return '第 ' + (i + 1) + ' 个动作还没填名称';
      if (name.length > 40) return '动作名最多 40 字';
      if (!rows.length) return '给' + label + '加一组';

      for (let j = 0; j < rows.length; j += 1) {
        const set = rows[j] || {};
        const weight = set.weight;
        const reps = set.reps;
        const where = label + '第 ' + (j + 1) + ' 组';
        if (weight == null || weight === '' || !isFinite(Number(weight))) {
          return where + '缺重量（自重用 0）';
        }
        if (Number(weight) < 0) return where + '重量不能为负';
        if (reps == null || reps === '' || !isFinite(Number(reps))) {
          return where + '补上次数';
        }
        const n = Number(reps);
        if (!Number.isInteger(n) || n < 1 || n > 999) return where + '次数要是 1–999 的整数';
      }
    }
    return '';
  }

  function readStrength(form) {
    const selected = Array.isArray(form.__strengthParts)
      ? form.__strengthParts.slice()
      : qa('[data-part][aria-pressed="true"]', form).map(function (button) {
          return button.getAttribute('data-part');
        });
    const parts = selected.filter(function (key, index) {
      return PART_KEYS.indexOf(key) >= 0 && selected.indexOf(key) === index;
    });

    const exercises = [];
    qa('[data-exercise]', form).forEach(function (node) {
      const nameInput = q('[data-ex-name]', node);
      const name = nameInput ? nameInput.value.trim() : '';
      const sets = [];
      let touched = false;
      qa('[data-set]', node).forEach(function (row) {
        const weightInput = q('[data-set-weight]', row);
        const repsInput = q('[data-set-reps]', row);
        const weightRaw = weightInput ? String(weightInput.value).trim() : '';
        const repsRaw = repsInput ? String(repsInput.value).trim() : '';
        if (!weightRaw && !repsRaw) return;
        touched = true;
        sets.push({
          weight: weightRaw === '' ? null : Number(weightRaw),
          reps: repsRaw === '' ? null : Number(repsRaw),
        });
      });
      if (name || touched) exercises.push({ name: name, sets: sets });
    });

    const equipment = qa('[data-equip][aria-pressed="true"]', form).map(function (button) {
      return button.getAttribute('data-equip');
    }).filter(function (key, index, list) {
      return key && list.indexOf(key) === index;
    });

    const detail = { parts: parts, exercises: exercises };
    if (equipment.length) detail.equipment = equipment;
    return detail;
  }

  /* ---------- 2. 力量编辑器 DOM ---------- */
  function textEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function iconButton(name, label, attr) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'icon-btn set__tool';
    button.setAttribute(attr, '');
    button.setAttribute('aria-label', label);
    button.title = label;
    button.innerHTML = SL.UI && SL.UI.icon ? SL.UI.icon(name) : name.slice(0, 1);
    return button;
  }

  function setBox(unit, placeholder, value, options) {
    const opts = options || {};
    const box = document.createElement('label');
    box.className = 'set__box';
    const input = document.createElement('input');
    input.className = 'set__input';
    input.type = 'number';
    input.inputMode = opts.decimal ? 'decimal' : 'numeric';
    input.min = '0';
    input.max = opts.max || '999';
    input.step = opts.step || '1';
    input.placeholder = placeholder;
    input.setAttribute(opts.attr, '');
    input.setAttribute('aria-label', opts.label || unit);
    if (value !== null && value !== undefined && value !== '') input.value = String(value);
    box.appendChild(input);
    box.appendChild(textEl('span', 'set__unit', unit));
    return { box: box, input: input };
  }

  function createSetRow(values, index) {
    const row = textEl('div', 'set', null);
    row.setAttribute('data-set', '');
    const no = textEl('span', 'set__no', String(index || 1));
    no.setAttribute('aria-hidden', 'true');
    row.appendChild(no);

    const weight = setBox('kg', '0', values && values.weight, {
      attr: 'data-set-weight',
      decimal: true,
      step: '0.5',
      max: '9999',
      label: '第 ' + (index || 1) + ' 组重量，公斤',
    });
    const reps = setBox('次', '0', values && values.reps, {
      attr: 'data-set-reps',
      step: '1',
      max: '999',
      label: '第 ' + (index || 1) + ' 组次数',
    });
    row.appendChild(weight.box);
    row.appendChild(textEl('span', 'set__times', '×'));
    row.appendChild(reps.box);

    const tools = textEl('span', 'set__tools', null);
    tools.appendChild(iconButton('copy', '复制这一组', 'data-copy-set'));
    tools.appendChild(iconButton('trash', '删除这一组', 'data-remove-set'));
    row.appendChild(tools);
    return row;
  }

  function createExercise(exercise) {
    const source = exercise || {};
    const node = textEl('div', 'exercise', null);
    node.setAttribute('data-exercise', '');

    const head = textEl('div', 'exercise__head', null);
    const nameField = document.createElement('label');
    nameField.className = 'exercise__name';
    nameField.appendChild(textEl('span', 'exercise__label', '动作'));
    const input = document.createElement('input');
    input.className = 'input exercise__input';
    input.type = 'text';
    input.maxLength = 40;
    input.placeholder = '例如：高位下拉';
    input.autocomplete = 'off';
    input.setAttribute('list', 'log-ex-names');
    input.setAttribute('data-ex-name', '');
    input.setAttribute('aria-label', '动作名称');
    if (source.name) input.value = source.name;
    nameField.appendChild(input);
    head.appendChild(nameField);
    head.appendChild(iconButton('trash', '删除这个动作', 'data-remove-exercise'));
    node.appendChild(head);

    const sets = textEl('div', 'sets', null);
    sets.setAttribute('data-sets', '');
    const rows = Array.isArray(source.sets) ? source.sets : [];
    rows.forEach(function (set, index) {
      sets.appendChild(createSetRow(set, index + 1));
    });
    node.appendChild(sets);

    const foot = textEl('div', 'exercise__foot', null);
    const addSet = document.createElement('button');
    addSet.type = 'button';
    addSet.className = 'link exercise__add';
    addSet.setAttribute('data-add-set', '');
    addSet.textContent = '+ 加一组';
    foot.appendChild(addSet);
    const stat = textEl('span', 'exercise__stat', '还没加组');
    stat.setAttribute('data-ex-stat', '');
    foot.appendChild(stat);
    node.appendChild(foot);
    return node;
  }

  function syncPartButtons(form) {
    const order = Array.isArray(form.__strengthParts) ? form.__strengthParts : [];
    qa('[data-part]', form).forEach(function (button) {
      const key = button.getAttribute('data-part');
      const index = order.indexOf(key);
      const on = index >= 0;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) button.setAttribute('data-order', String(index + 1));
      else button.removeAttribute('data-order');
    });
  }

  function setPart(form, key, on) {
    if (PART_KEYS.indexOf(key) < 0) return;
    let order = Array.isArray(form.__strengthParts)
      ? form.__strengthParts.slice()
      : qa('[data-part][aria-pressed="true"]', form).map(function (button) {
          return button.getAttribute('data-part');
        });
    order = order.filter(function (part) {
      return part !== key;
    });
    if (on) order.push(key);
    form.__strengthParts = order.filter(function (part, index) {
      return PART_KEYS.indexOf(part) >= 0 && order.indexOf(part) === index;
    });
    syncPartButtons(form);
    syncStrengthTotals(form);
    renderArtPicker(form);
  }

  /* ---------- 1.5 主图 ---------- */
  function activeFormType(form) {
    const chip = q('.chip.is-active[data-type]', form);
    return chip ? chip.getAttribute('data-type') : 'strength';
  }

  function artDetail(form) {
    const type = activeFormType(form);
    if (type === 'strength') return { parts: Array.isArray(form.__strengthParts) ? form.__strengthParts : [] };
    if (type === 'swim') return { stroke: activeStroke(form) };
    return {};
  }

  function artCandidates(form) {
    if (!CATALOG) return ['magic'];
    const type = activeFormType(form);
    return CATALOG.artsFor(type, artDetail(form));
  }

  function ensureArt(form) {
    const keys = artCandidates(form);
    let key = form.__artKey;
    if (!key || keys.indexOf(key) < 0) key = keys[0] || (CATALOG ? CATALOG.defaultArt(activeFormType(form), artDetail(form)) : 'magic');
    form.__artKey = key;
    return { keys: keys, key: key };
  }

  function artLabel(key) {
    const item = CATALOG && CATALOG.arts[key];
    return item ? item.label : '';
  }

  function setArt(form, key) {
    if (!key) return;
    const keys = artCandidates(form);
    if (keys.indexOf(key) < 0) return;
    form.__artKey = key;
    renderArtPicker(form);
  }

  function syncArtPreview(form, key) {
    const picker = q('[data-art-picker]', form);
    const host = picker ? q('[data-art-preview]', picker) : null;
    if (host && host.getAttribute('data-art-key') !== key) {
      host.setAttribute('data-art-key', key);
      host.innerHTML = SL.UI && SL.UI.art ? SL.UI.art(key, { size: 'sm' }) : '';
      if (SL.UI && SL.UI.hydrateArt) SL.UI.hydrateArt(host);
    }
  }

  function renderArtPicker(form) {
    const picker = q('[data-art-picker]', form);
    if (!picker) return;
    const info = ensureArt(form);
    syncArtPreview(form, info.key);
    if (activeFormType(form) === 'strength') updatePartArt(form);
    const hint = q('[data-art-hint]', picker);
    if (hint) {
      hint.textContent = activeFormType(form) === 'strength' && !(form.__strengthParts || []).length
        ? '先勾部位会缩小范围；也可以直接挑一张。'
        : '同一部位有多张图时，可以自己挑一张。';
    }
    if (info.keys.length < 2) {
      picker.hidden = true;
      return;
    }
    picker.hidden = false;
    const options = q('[data-art-options]', picker);
    if (!options) return;
    options.innerHTML = '';
    info.keys.forEach(function (key) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'art-option' + (key === info.key ? ' is-active' : '');
      button.setAttribute('data-art-key', key);
      button.setAttribute('aria-pressed', key === info.key ? 'true' : 'false');
      button.setAttribute('aria-label', '主图：' + artLabel(key));
      button.innerHTML = '<span class="art-option__img">' + (SL.UI && SL.UI.art ? SL.UI.art(key, { size: 'sm' }) : '') + '</span>' +
        '<span class="art-option__label">' + escText(artLabel(key)) + '</span>';
      options.appendChild(button);
    });
    if (SL.UI && SL.UI.hydrateArt) SL.UI.hydrateArt(options);
  }

  function updatePartArt(form) {
    const host = q('[data-strength-art]', form);
    if (!host) return;
    const info = ensureArt(form);
    const key = info.key;
    if (host.getAttribute('data-art-key') === key) return;
    host.setAttribute('data-art-key', key);
    host.innerHTML = SL.UI && SL.UI.art ? SL.UI.art(key, { size: 'sm' }) : '';
    if (SL.UI && SL.UI.hydrateArt) SL.UI.hydrateArt(host);
  }

  function formatVolume(value) {
    const n = Math.round(Number(value) * 10) / 10;
    if (!isFinite(n)) return '0';
    return Number.isInteger(n) ? n.toLocaleString('zh-CN') : n.toFixed(1);
  }

  function exerciseTotals(node) {
    const totals = { sets: 0, volume: 0, selfWeight: false };
    qa('[data-set]', node).forEach(function (row) {
      const weightInput = q('[data-set-weight]', row);
      const repsInput = q('[data-set-reps]', row);
      const weightRaw = weightInput ? String(weightInput.value).trim() : '';
      const repsRaw = repsInput ? String(repsInput.value).trim() : '';
      if (!weightRaw && !repsRaw) return;
      const weight = Number(weightRaw);
      const reps = Number(repsRaw);
      totals.sets += 1;
      if (weightRaw !== '' && weight === 0 && reps > 0) totals.selfWeight = true;
      if (isFinite(weight) && isFinite(reps) && weight > 0 && reps > 0) totals.volume += weight * reps;
    });
    totals.volume = Math.round(totals.volume * 10) / 10;
    return totals;
  }

  function syncExercise(node) {
    const rows = qa('[data-set]', node);
    rows.forEach(function (row, index) {
      const no = q('.set__no', row);
      if (no) no.textContent = String(index + 1);
      const weight = q('[data-set-weight]', row);
      const reps = q('[data-set-reps]', row);
      if (weight) weight.setAttribute('aria-label', '第 ' + (index + 1) + ' 组重量，公斤');
      if (reps) reps.setAttribute('aria-label', '第 ' + (index + 1) + ' 组次数');
      const copy = q('[data-copy-set]', row);
      const remove = q('[data-remove-set]', row);
      if (copy) copy.setAttribute('aria-label', '复制第 ' + (index + 1) + ' 组');
      if (remove) remove.setAttribute('aria-label', '删除第 ' + (index + 1) + ' 组');
    });
    const stat = q('[data-ex-stat]', node);
    if (stat) {
      const totals = exerciseTotals(node);
      stat.textContent = totals.sets
        ? totals.sets + ' 组 · ' + formatVolume(totals.volume) + ' kg'
        : rows.length ? '填重量和次数' : '还没加组';
      stat.setAttribute('data-self-weight', totals.selfWeight ? 'true' : 'false');
    }
  }

  function syncStrengthTotals(form) {
    const detail = readStrength(form);
    const totals = strengthTotals(detail);
    const sets = q('[data-strength-sets]', form);
    const volume = q('[data-strength-volume]', form);
    const note = q('[data-strength-note]', form);
    if (sets) sets.textContent = String(totals.sets);
    if (volume) volume.textContent = formatVolume(totals.volume);
    if (note) {
      note.setAttribute('data-self-weight', totals.selfWeight ? 'true' : 'false');
      if (totals.selfWeight) note.textContent = '0 kg 自重组只计组数，不计容量。';
      else if (detail.exercises.length) note.textContent = '按每组的 重量 × 次数 实时合计。';
      else note.textContent = '只记整体也可以，动作留空不影响记录。';
    }
    qa('[data-exercise]', form).forEach(syncExercise);
    const empty = q('[data-ex-empty]', form);
    if (empty) empty.hidden = qa('[data-exercise]', form).length > 0;
    updatePartArt(form);
  }

  function addExercise(form, focus) {
    const host = q('[data-exercises]', form);
    if (!host) return null;
    const node = createExercise({
      name: '',
      sets: [{ weight: null, reps: null }],
    });
    host.appendChild(node);
    syncStrengthTotals(form);
    if (focus) {
      const input = q('[data-ex-name]', node);
      if (input) input.focus();
    }
    return node;
  }

  function addSet(node, values, afterRow, focus) {
    const form = node.closest('form') || document;
    const rows = qa('[data-set]', node);
    const row = createSetRow(values, rows.length + 1);
    const host = q('[data-sets]', node);
    if (host) {
      if (afterRow && afterRow.nextSibling) host.insertBefore(row, afterRow.nextSibling);
      else host.appendChild(row);
    }
    syncExercise(node);
    syncStrengthTotals(form);
    if (focus) {
      const input = q('[data-set-weight]', row);
      if (input) input.focus();
    }
    return row;
  }

  function fillStrength(form, detail) {
    const host = q('[data-exercises]', form);
    if (!host) return;
    const source = detail || {};
    const parts = Array.isArray(source.parts) ? source.parts : [];
    form.__strengthParts = [];
    parts.forEach(function (key) {
      if (PART_KEYS.indexOf(key) >= 0 && form.__strengthParts.indexOf(key) < 0) {
        form.__strengthParts.push(key);
      }
    });
    host.innerHTML = '';
    const exercises = Array.isArray(source.exercises) ? source.exercises : [];
    exercises.forEach(function (exercise) {
      host.appendChild(createExercise(exercise));
    });
    const equipment = Array.isArray(source.equipment) ? source.equipment : [];
    qa('[data-equip]', form).forEach(function (button) {
      const on = equipment.indexOf(button.getAttribute('data-equip')) >= 0;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    syncPartButtons(form);
    syncStrengthTotals(form);
  }

  function renderEquipment(form) {
    const host = q('[data-equipment]', form);
    if (!host || !CATALOG) return;
    host.innerHTML = '';
    CATALOG.equipment.forEach(function (item) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip equip-chip';
      button.setAttribute('data-equip', item.id);
      button.setAttribute('aria-pressed', 'false');
      const art = item.art && SL.UI && SL.UI.art ? SL.UI.art(item.art, { size: 'sm', eager: true }) : '';
      button.innerHTML = (art ? '<span class="equip-chip__art" aria-hidden="true">' + art + '</span>' : '') +
        '<span>' + escText(item.label) + '</span>';
      host.appendChild(button);
    });
    if (SL.UI && SL.UI.hydrateArt) SL.UI.hydrateArt(host);
  }

  function fillExerciseNames(form) {
    const list = q('[data-ex-names]', form);
    if (!list || !SL.Store || typeof SL.Store.read !== 'function') return;
    const names = collectExerciseNames(SL.Store.read().sessions);
    list.innerHTML = '';
    names.forEach(function (name) {
      const option = document.createElement('option');
      option.value = name;
      list.appendChild(option);
    });
  }

  /* ---------- 2.5 有氧细节的纯函数与 DOM 读写 ---------- */
  function cardioSection(form, type) {
    return q('[data-cardio-section="' + type + '"]', form);
  }

  function cardioRaw(form, type, name) {
    const section = cardioSection(form, type);
    const input = section ? q('[data-cardio-field="' + name + '"]', section) : null;
    return input ? String(input.value == null ? '' : input.value).trim() : '';
  }

  function cardioNumber(form, type, name) {
    const raw = cardioRaw(form, type, name);
    if (!raw) return null;
    const n = Number(raw);
    return isFinite(n) ? n : NaN;
  }

  /* 9.4 km/h → 6'23"；只返回输入框里的数字部分，后缀 /km 由 HTML 显示 */
  function speedToPace(speed) {
    const n = Number(speed);
    if (!isFinite(n) || n <= 0) return '';
    const total = Math.round((60 / n) * 60);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return minutes + "'" + pad2(seconds) + '"';
  }

  /* 6:23 / 6'23" / 6.38（分钟）→ km/h；解析不了返回 null */
  function paceToSpeed(pace) {
    const text = String(pace == null ? '' : pace).trim().replace(/[′’]/g, "'").replace(/[″”]/g, '"');
    if (!text) return null;
    let minutes = NaN;
    const clock = text.match(/^(\d{1,3})\s*[':]\s*(\d{1,2})\s*"?$/);
    if (clock) {
      const sec = Number(clock[2]);
      if (sec >= 60) return null;
      minutes = Number(clock[1]) + sec / 60;
    } else if (/^\d+(\.\d+)?$/.test(text)) {
      minutes = Number(text);
    }
    if (!isFinite(minutes) || minutes <= 0) return null;
    const speed = 60 / minutes;
    return isFinite(speed) && speed > 0 ? speed : null;
  }

  function readIncline(form) {
    return {
      avgGrade: cardioNumber(form, 'incline', 'avgGrade'),
      avgSpeed: cardioNumber(form, 'incline', 'avgSpeed'),
      distance: cardioNumber(form, 'incline', 'distance'),
    };
  }

  function readRun(form) {
    let speed = cardioNumber(form, 'run', 'avgSpeed');
    const paceRaw = cardioRaw(form, 'run', 'pace');
    if (form.__runPaceInvalid) speed = NaN;
    if (speed == null && paceRaw) {
      const parsed = paceToSpeed(paceRaw);
      speed = parsed == null ? NaN : parsed;
    }
    return { avgSpeed: speed, distance: cardioNumber(form, 'run', 'distance') };
  }

  function activeStroke(form) {
    const button = q('[data-stroke][aria-pressed="true"]', form);
    return button ? button.getAttribute('data-stroke') : 'freestyle';
  }

  function readSwim(form) {
    let pool = cardioNumber(form, 'swim', 'poolLength');
    if (pool == null) pool = 25;
    return {
      distance: cardioNumber(form, 'swim', 'distance'),
      poolLength: pool,
      avgSwolf: cardioNumber(form, 'swim', 'avgSwolf'),
      stroke: activeStroke(form),
    };
  }

  function readCardio(form, type) {
    if (type === 'incline') return readIncline(form);
    if (type === 'swim') return readSwim(form);
    if (type === 'run') return readRun(form);
    return {};
  }

  function setCardioValue(form, type, name, value) {
    const section = cardioSection(form, type);
    const input = section ? q('[data-cardio-field="' + name + '"]', section) : null;
    if (input) input.value = value == null ? '' : String(value);
  }

  function setPool(form, value) {
    const section = cardioSection(form, 'swim');
    if (!section) return;
    const requestedCustom = value === 'custom';
    let numeric = value == null || value === '' ? 25 : Number(value);
    if (requestedCustom) numeric = null;
    const custom = requestedCustom || (numeric !== 25 && numeric !== 50);
    const input = q('[data-cardio-field="poolLength"]', section);
    qa('[data-pool]', section).forEach(function (button) {
      const raw = button.getAttribute('data-pool');
      const on = raw === 'custom' ? custom : numeric != null && Number(raw) === numeric;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const field = q('[data-pool-custom]', section);
    if (field) field.hidden = !custom;
    if (input) {
      if (custom) {
        if (numeric != null) input.value = String(numeric);
      } else {
        input.value = String(numeric);
      }
    }
  }

  function setStroke(form, value) {
    const section = cardioSection(form, 'swim');
    if (!section) return;
    const wanted = STROKES.indexOf(value) >= 0 ? value : 'freestyle';
    qa('[data-stroke]', section).forEach(function (button) {
      const on = button.getAttribute('data-stroke') === wanted;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (activeFormType(form) === 'swim') renderArtPicker(form);
  }

  function syncRunPace(form, force) {
    const paceInput = q('[data-cardio-field="pace"]', form);
    if (!paceInput) return;
    if (!force && form.__runPaceTyping) return;
    const speed = cardioNumber(form, 'run', 'avgSpeed');
    paceInput.value = isFinite(speed) && speed > 0 ? speedToPace(speed) : '';
  }

  function fillCardio(form, type, detail) {
    const source = detail || {};
    if (type === 'incline') {
      setCardioValue(form, type, 'distance', source.distance);
      setCardioValue(form, type, 'avgGrade', source.avgGrade);
      setCardioValue(form, type, 'avgSpeed', source.avgSpeed);
    } else if (type === 'swim') {
      setCardioValue(form, type, 'distance', source.distance);
      setCardioValue(form, type, 'avgSwolf', source.avgSwolf);
      setPool(form, source.poolLength);
      setStroke(form, source.stroke);
    } else if (type === 'run') {
      setCardioValue(form, type, 'distance', source.distance);
      setCardioValue(form, type, 'avgSpeed', source.avgSpeed);
      form.__runPaceTyping = false;
      form.__runPaceInvalid = false;
      syncRunPace(form, true);
    }
    syncCardioSummary(form);
  }

  function validateCardio(type, detail) {
    const d = detail || {};
    if (type === 'incline') {
      if (d.avgGrade != null && (!isFinite(Number(d.avgGrade)) || d.avgGrade < 0 || d.avgGrade > 100)) {
        return '坡度要在 0–100% 之间';
      }
      if (d.avgSpeed != null && (!isFinite(Number(d.avgSpeed)) || d.avgSpeed <= 0)) {
        return '平均速度要是正数';
      }
      if (d.distance != null && (!isFinite(Number(d.distance)) || d.distance <= 0)) {
        return '距离要大于 0';
      }
      return '';
    }
    if (type === 'run') {
      if (d.avgSpeed != null && (!isFinite(Number(d.avgSpeed)) || d.avgSpeed <= 0)) {
        return '平均速度要是正数；配速请填 6:23 这样';
      }
      if (d.distance != null && (!isFinite(Number(d.distance)) || d.distance <= 0)) {
        return '距离要大于 0';
      }
      return '';
    }
    if (type === 'swim') {
      if (d.distance != null && (!isFinite(Number(d.distance)) || d.distance <= 0)) {
        return '距离要大于 0';
      }
      if (!Number.isInteger(d.poolLength) || d.poolLength < 10 || d.poolLength > 100) {
        return '泳池长度要是 10–100 的整数';
      }
      if (d.avgSwolf != null && (!Number.isInteger(d.avgSwolf) || d.avgSwolf < 1 || d.avgSwolf > 200)) {
        return 'SWOLF 要是 1–200 的整数';
      }
      if (STROKES.indexOf(d.stroke) < 0) return '选一个泳姿';
      return '';
    }
    return '';
  }

  /* ---------- 2.6 瑜伽 ---------- */
  function readYoga(form) {
    const courseInput = q('[data-yoga-course]', form);
    const course = courseInput ? String(courseInput.value || '').trim() : '';
    const active = q('[data-yoga-intensity] [data-intensity].is-active', form);
    const style = q('[data-yoga-styles] [data-yoga-style].is-active', form);
    return {
      course: course,
      intensity: active ? Number(active.getAttribute('data-intensity')) : 3,
      style: style ? style.getAttribute('data-yoga-style') : 'mat',
    };
  }

  function setYogaIntensity(form, value) {
    const n = Math.max(1, Math.min(5, Math.round(Number(value) || 3)));
    qa('[data-yoga-intensity] [data-intensity]', form).forEach(function (button) {
      const on = Number(button.getAttribute('data-intensity')) === n;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function setYogaStyle(form, value) {
    const style = value === 'machine' ? 'machine' : 'mat';
    qa('[data-yoga-styles] [data-yoga-style]', form).forEach(function (button) {
      const on = button.getAttribute('data-yoga-style') === style;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function fillYoga(form, detail) {
    const source = detail || {};
    const course = q('[data-yoga-course]', form);
    if (course) course.value = source.course || '';
    setYogaIntensity(form, source.intensity == null ? 3 : source.intensity);
    setYogaStyle(form, source.style || 'mat');
  }

  function validateYoga(detail) {
    const d = detail || {};
    if (d.course && String(d.course).length > 60) return '课程名最多 60 字';
    if (d.intensity != null && (!Number.isInteger(d.intensity) || d.intensity < 1 || d.intensity > 5)) {
      return '强度要在 1–5 之间';
    }
    if (d.style && d.style !== 'mat' && d.style !== 'machine') return '练习方式不对';
    return '';
  }

  /* ---------- 2.7 通用活动（徒步 / 骑行 / 攀岩 / 跳绳 / 球类 / 拉伸） ---------- */
  function activitySection(form) {
    return q('[data-activity-section]', form);
  }

  function readActivity(form, type) {
    const detail = {};
    if (!CATALOG) return detail;
    CATALOG.fieldsFor(type).forEach(function (field) {
      const input = q('[data-activity-field="' + field.key + '"]', form);
      const raw = input ? String(input.value == null ? '' : input.value).trim() : '';
      if (!raw) return;
      detail[field.key] = field.type === 'number' ? Number(raw) : raw;
    });
    return detail;
  }

  function renderActivity(form, type, detail) {
    const section = activitySection(form);
    if (!section || !CATALOG) return;
    const sport = CATALOG.byId(type);
    if (!sport) return;
    const title = q('[data-activity-title]', section);
    const hint = q('[data-activity-hint]', section);
    const art = q('[data-activity-art]', section);
    if (title) title.innerHTML = escText(sport.short) + '细节 <span class="label__optional">可选</span>';
    if (hint) hint.textContent = sport.form === 'activity' ? '填你知道的，空着也能保存。' : '';
    if (art) {
      const key = sport.art || 'magic';
      if (art.getAttribute('data-art-key') !== key) {
        art.setAttribute('data-art-key', key);
        art.innerHTML = SL.UI && SL.UI.art ? SL.UI.art(key, { size: 'sm' }) : '';
        if (SL.UI && SL.UI.hydrateArt) SL.UI.hydrateArt(art);
      }
    }
    const host = q('[data-activity-fields]', section);
    if (!host) return;
    host.innerHTML = '';
    const fields = CATALOG.fieldsFor(type);
    fields.forEach(function (field) {
      const label = document.createElement('label');
      label.className = 'field';
      label.setAttribute('for', 'log-activity-' + field.key);
      let control = '';
      if (field.type === 'number') {
        control = '<span class="unit-input"><input class="input" id="log-activity-' + field.key + '" type="number" inputmode="decimal" min="' + field.min + '" max="' + field.max + '" step="' + field.step + '" placeholder="' + field.placeholder + '" data-activity-field="' + field.key + '">' +
          (field.unit ? '<span class="unit-input__suffix">' + field.unit + '</span>' : '') + '</span>';
      } else {
        control = '<input class="input" id="log-activity-' + field.key + '" type="text" maxlength="' + field.max + '" placeholder="' + field.placeholder + '" data-activity-field="' + field.key + '">';
      }
      label.innerHTML = '<span class="label">' + escText(field.label) + ' <span class="label__optional">可选</span></span>' + control;
      host.appendChild(label);
    });
    fillActivity(form, type, detail);
    syncActivitySummary(form, type);
  }

  function fillActivity(form, type, detail) {
    const source = detail || {};
    if (!CATALOG) return;
    CATALOG.fieldsFor(type).forEach(function (field) {
      const input = q('[data-activity-field="' + field.key + '"]', form);
      if (!input) return;
      const value = source[field.key];
      input.value = value == null ? '' : String(value);
    });
  }

  function activitySummary(type, detail) {
    const d = detail || {};
    if (!CATALOG) return [];
    return CATALOG.fieldsFor(type).map(function (field) {
      const value = d[field.key];
      if (value == null || value === '') return { label: field.label, value: '—' };
      if (field.type === 'number') {
        const n = Number(value);
        const text = Number.isInteger(n) ? n.toLocaleString('zh-CN') : (Math.round(n * 100) / 100).toLocaleString('zh-CN');
        return { label: field.label, value: text + (field.unit ? ' ' + field.unit : '') };
      }
      return { label: field.label, value: String(value) };
    });
  }

  function syncActivitySummary(form, type) {
    const section = activitySection(form);
    if (!section) return;
    const host = q('[data-activity-summary]', section);
    if (!host) return;
    const items = activitySummary(type, readActivity(form, type));
    if (!items.length) {
      host.innerHTML = '';
      host.hidden = true;
      return;
    }
    host.hidden = false;
    host.innerHTML = items.map(function (item) {
      return '<div class="cardio-stat"><span class="cardio-stat__label">' + escText(item.label) + '</span><b>' + escText(item.value) + '</b></div>';
    }).join('');
  }

  function validateActivity(type, detail) {
    const d = detail || {};
    if (!CATALOG) return '';
    const fields = CATALOG.fieldsFor(type);
    for (let i = 0; i < fields.length; i += 1) {
      const field = fields[i];
      const value = d[field.key];
      if (value == null || value === '') continue;
      if (field.type === 'number') {
        const n = Number(value);
        if (!isFinite(n) || n < field.min || n > field.max) return field.label + '要在 ' + field.min + '–' + field.max + ' 之间';
        if (field.step === '1' && !Number.isInteger(n)) return field.label + '要是整数';
      } else if (String(value).length > field.max) {
        return field.label + '最多 ' + field.max + ' 字';
      }
    }
    return '';
  }

  /* ---------- 2.8 地点 ---------- */
  function recentPlaces(form) {
    const list = q('[data-place-list]', form);
    const wrap = q('[data-place-chips]', form);
    if (!list || !wrap || !SL.Store || typeof SL.Store.read !== 'function') return;
    const seen = [];
    SL.Store.read().sessions.forEach(function (session) {
      const place = String((session && session.location) || '').trim();
      if (place && seen.indexOf(place) < 0) seen.push(place);
    });
    const places = seen.slice(0, 4);
    wrap.hidden = !places.length;
    list.innerHTML = '';
    places.forEach(function (place) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip chip--place';
      button.setAttribute('data-place', place);
      button.textContent = place;
      list.appendChild(button);
    });
  }

  function fmtOne(value) {
    const n = Number(value);
    if (!isFinite(n)) return '—';
    return n.toFixed(1);
  }

  function cardioSummary(type, detail) {
    const d = detail || {};
    if (type === 'incline') {
      const distance = d.distance != null && isFinite(Number(d.distance)) ? d.distance : null;
      const grade = d.avgGrade != null && isFinite(Number(d.avgGrade)) ? d.avgGrade : null;
      const climb = distance != null && grade != null ? Math.round(distance * 1000 * grade / 100) : null;
      return {
        distance: distance == null ? '—' : fmtOne(distance) + ' km',
        grade: grade == null ? '—' : fmtOne(grade).replace(/\.0$/, '') + '%',
        climb: climb == null ? '—' : climb.toLocaleString('zh-CN') + ' m',
      };
    }
    if (type === 'swim') {
      const distance = d.distance != null && isFinite(Number(d.distance)) ? d.distance : null;
      const pool = d.poolLength != null && isFinite(Number(d.poolLength)) && d.poolLength > 0 ? d.poolLength : null;
      const swolf = d.avgSwolf != null && isFinite(Number(d.avgSwolf)) ? d.avgSwolf : null;
      let laps = '—';
      if (distance != null && pool != null) {
        const value = distance / pool;
        const rounded = Math.round(value);
        laps = (Math.abs(value - rounded) < 1e-6 ? '' : '约 ') + rounded + ' 趟';
      }
      return {
        distance: distance == null ? '—' : Math.round(distance).toLocaleString('zh-CN') + ' m',
        laps: laps,
        swolf: swolf == null ? '—' : String(Math.round(swolf)),
      };
    }
    if (type === 'run') {
      const distance = d.distance != null && isFinite(Number(d.distance)) ? d.distance : null;
      const speed = d.avgSpeed != null && isFinite(Number(d.avgSpeed)) && d.avgSpeed > 0 ? d.avgSpeed : null;
      return {
        distance: distance == null ? '—' : fmtOne(distance) + ' km',
        pace: speed == null ? '—' : speedToPace(speed) + '/km',
        speed: speed == null ? '—' : fmtOne(speed) + ' km/h',
      };
    }
    return {};
  }

  function syncCardioSummary(form) {
    CARDIO_TYPES.forEach(function (type) {
      const summary = cardioSummary(type, readCardio(form, type));
      Object.keys(summary).forEach(function (key) {
        const node = q('[data-summary="' + type + '-' + key + '"]', form);
        if (node) node.textContent = summary[key];
      });
    });
  }

  /* ---------- 2b. 自定义类型的动态字段 ---------- */
  function customTypeOf(id) {
    if (!id || !SL.Store || typeof SL.Store.getCustomType !== 'function') return null;
    return SL.Store.getCustomType(id);
  }

  function activeCustomType(form) {
    const chip = q('.chip.is-active[data-type="custom"][data-custom-type]', form);
    return chip ? customTypeOf(chip.getAttribute('data-custom-type')) : null;
  }

  function renderCustomChips(form, selectedId) {
    const wrap = q('[data-custom-types]', form);
    if (!wrap) return;
    const all = SL.Store && SL.Store.read ? SL.Store.read().customTypes : [];
    const activeChip = q('.chip.is-active[data-type="custom"]', form);
    const current = selectedId != null
      ? selectedId
      : (activeChip ? activeChip.getAttribute('data-custom-type') || '' : '');
    const visible = (all || []).filter(function (type) {
      return !type.archived || type.id === current;
    });
    wrap.innerHTML = visible
      .map(function (type) {
        const on = type.id === current;
        return (
          '<button type="button" class="chip' + (on ? ' is-active' : '') + '" data-type="custom" data-custom-type="' +
            escText(type.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
            (SL.UI && SL.UI.icon ? SL.UI.icon(type.icon || 'sparkle') || SL.UI.icon('sparkle') : '') +
            escText(type.name) +
            (type.archived ? '<span class="chip__soon">已归档</span>' : '') +
          '</button>'
        );
      })
      .join('');
  }

  function customFieldId(metric, index) {
    return 'log-custom-' + String(metric.id || index).replace(/[^A-Za-z0-9_-]/g, '_');
  }

  function renderCustomFields(form, typeId) {
    const type = customTypeOf(typeId);
    const fields = q('[data-custom-fields]', form);
    const section = q('[data-custom-section]', form);
    const hint = q('[data-custom-hint]', form);
    const badge = q('[data-custom-badge]', form);
    if (!type || !fields) {
      if (fields) fields.innerHTML = '';
      return;
    }
    if (section) section.style.setProperty('--ct-color', type.color || 'var(--c-custom)');
    if (hint) hint.textContent = '这是「' + type.name + '」的字段，按你定的指标填，空着也行。';
    if (badge) badge.innerHTML = SL.UI && SL.UI.icon ? SL.UI.icon(type.icon || 'sparkle') : '';
    fields.innerHTML = (type.metrics || [])
      .map(function (metric, index) {
        const id = customFieldId(metric, index);
        const name = escText(metric.name || '指标');
        const unit = metric.unit ? '<span class="unit-input__suffix">' + escText(metric.unit) + '</span>' : '';
        let control = '';
        if (metric.type === 'select') {
          control =
            '<select class="input" id="' + id + '" data-custom-metric="' + escText(metric.id) + '">' +
              '<option value="">请选择</option>' +
              (metric.options || []).map(function (option) {
                return '<option value="' + escText(option) + '">' + escText(option) + '</option>';
              }).join('') +
            '</select>';
        } else if (metric.type === 'text') {
          control = metric.unit
            ? '<span class="unit-input"><input class="input" id="' + id + '" type="text" maxlength="100" autocomplete="off" data-custom-metric="' + escText(metric.id) + '">' + unit + '</span>'
            : '<input class="input" id="' + id + '" type="text" maxlength="100" autocomplete="off" data-custom-metric="' + escText(metric.id) + '">';
        } else {
          control = metric.unit
            ? '<span class="unit-input"><input class="input" id="' + id + '" type="number" inputmode="decimal" step="any" data-custom-metric="' + escText(metric.id) + '">' + unit + '</span>'
            : '<input class="input" id="' + id + '" type="number" inputmode="decimal" step="any" data-custom-metric="' + escText(metric.id) + '">';
        }
        return (
          '<label class="field" for="' + id + '">' +
            '<span class="label">' + name + ' <span class="label__optional">可选</span></span>' +
            control +
          '</label>'
        );
      })
      .join('');
  }

  function fillCustom(form, typeId, detail) {
    const type = customTypeOf(typeId);
    if (!type) return;
    renderCustomFields(form, type.id);
    const values = detail && detail.values ? detail.values : {};
    (type.metrics || []).forEach(function (metric, index) {
      const input = q('[data-custom-metric="' + escText(metric.id) + '"]', q('[data-custom-fields]', form) || form);
      if (!input) return;
      const value = values[metric.id];
      if (metric.type === 'select') {
        input.value = (metric.options || []).indexOf(String(value == null ? '' : value)) >= 0 ? String(value) : '';
      } else {
        input.value = value == null ? '' : String(value);
      }
      if (!input.id) input.id = customFieldId(metric, index);
    });
  }

  function readCustom(form) {
    const type = activeCustomType(form);
    const values = {};
    if (type) {
      (type.metrics || []).forEach(function (metric) {
        const input = q('[data-custom-metric="' + escText(metric.id) + '"]', form);
        if (!input) return;
        const raw = String(input.value == null ? '' : input.value).trim();
        if (metric.type === 'number') {
          if (raw === '') return;
          const n = Number(raw);
          values[metric.id] = isFinite(n) ? n : NaN;
        } else if (raw !== '') {
          values[metric.id] = raw;
        }
      });
    }
    return { customTypeId: type ? type.id : null, detail: { values: values } };
  }

  function validateCustom(values) {
    if (!values || values.type !== 'custom') return '';
    const type = customTypeOf(values.customTypeId);
    if (!type) return '先选一个自定义运动类型';
    const valueMap = values.detail && values.detail.values ? values.detail.values : {};
    const metrics = type.metrics || [];
    for (let i = 0; i < metrics.length; i += 1) {
      const metric = metrics[i];
      if (!Object.prototype.hasOwnProperty.call(valueMap, metric.id)) continue;
      const value = valueMap[metric.id];
      const label = '「' + (metric.name || '指标') + '」';
      if (metric.type === 'number') {
        if (!isFinite(Number(value))) return label + '要填数字';
      } else if (metric.type === 'select') {
        if ((metric.options || []).indexOf(String(value)) < 0) return label + '的选项不在列表里';
      } else if (String(value).length > 100) {
        return label + '最多 100 字';
      }
    }
    return '';
  }

  function typeHint(type) {
    if (type === 'strength') return '带 * 的必填；填完时长再往下加部位、器械和动作。';
    if (type === 'custom') return '按你定的指标填，空着也行。';
    if (type === 'yoga') return '垫上或器械都算；课程和强度可以留空。';
    if (ACTIVITY_TYPES.indexOf(type) >= 0) return '带 * 的必填；细节能填多少填多少。';
    return '带 * 的必填；有氧指标可留空，填多少算多少。';
  }

  /* ---------- 3. URL 参数 ---------- */
  /* 只认同站三个回跳目标；query / hash 可以带，协议、外站、反斜杠一律不认 */
  function safeRef(value) {
    const raw = String(value == null ? '' : value).trim();
    if (!raw || !REF_PATTERN.test(raw)) return null;
    return raw;
  }

  function readParams(search) {
    const params = new URLSearchParams(search == null ? '' : String(search));
    const id = String(params.get('id') || '').trim();
    const typeRaw = String(params.get('type') || '').trim();
    const dateRaw = String(params.get('date') || '').trim();
    const refRaw = String(params.get('ref') || '').trim();
    const customTypeIdRaw = String(params.get('customTypeId') || '').trim();
    const out = { id: id, type: typeRaw, date: '', ref: 'index.html', customTypeId: '' };

    if (dateRaw) {
      const date = SL.UI && typeof SL.UI.parseYmd === 'function' ? SL.UI.parseYmd(dateRaw) : null;
      if (date) out.date = dateRaw;
      else warn('忽略非法日期参数: ' + dateRaw);
    }

    if (typeRaw && KNOWN_TYPES.indexOf(typeRaw) < 0) {
      warn('忽略未知类型参数: ' + typeRaw);
    }

    if (refRaw) {
      const ref = safeRef(refRaw);
      if (ref) out.ref = ref;
      else warn('忽略非法回跳参数: ' + refRaw);
    }

    if (customTypeIdRaw) {
      if (/^[A-Za-z0-9_-]{1,80}$/.test(customTypeIdRaw)) out.customTypeId = customTypeIdRaw;
      else warn('忽略非法自定义类型参数: ' + customTypeIdRaw);
    }

    return out;
  }

  /* ---------- 1.9 天气（Phase 18） ---------- */
  const WEATHER_FALLBACK = ['clear', 'partly', 'cloudy', 'overcast', 'rain', 'storm', 'snow', 'fog'];

  function weatherCodes() {
    return SL.UI && Array.isArray(SL.UI.WEATHER_CODES) ? SL.UI.WEATHER_CODES : WEATHER_FALLBACK;
  }

  function weatherText(code) {
    if (SL.UI && typeof SL.UI.weatherLabel === 'function') return SL.UI.weatherLabel(code);
    return code || '';
  }

  function weatherArt(code) {
    if (!code || !SL.CATALOG || !SL.CATALOG.artSrc) return '';
    return SL.CATALOG.artSrc['weather-' + code] || '';
  }

  function weatherPickerHtml(current) {
    const codes = weatherCodes();
    const entries = [{ code: '', label: '不填', art: '' }].concat(codes.map(function (code) {
      return { code: code, label: weatherText(code), art: weatherArt(code) };
    }));
    return '<input type="hidden" data-weather-code value="' + escText(current || '') + '">' +
      entries.map(function (entry) {
        return '<button class="weather-chip' + (entry.code ? '' : ' weather-chip--none') + '" type="button"' +
          ' data-weather-value="' + escText(entry.code) + '" aria-pressed="false"' +
          ' aria-label="' + escText(entry.label || '不填') + '">' +
          (entry.art ? '<img class="weather-chip__art" src="' + escText(entry.art) + '" width="32" height="32" alt="" loading="lazy" decoding="async">' : '') +
          '<span class="weather-chip__label">' + escText(entry.label) + '</span>' +
        '</button>';
      }).join('');
  }

  function syncWeatherPicker(form) {
    const input = q('[data-weather-code]', form);
    const code = input ? String(input.value || '') : '';
    qa('[data-weather-value]', form).forEach(function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-weather-value') === code ? 'true' : 'false');
    });
  }

  function renderWeatherPicker(form) {
    const host = q('[data-weather-picker]', form);
    if (!host) return;
    const current = form.__weather && form.__weather.code
      ? form.__weather.code
      : (q('[data-weather-code]', form) ? q('[data-weather-code]', form).value : '');
    host.innerHTML = weatherPickerHtml(current);
    syncWeatherPicker(form);
  }

  function readWeather(form) {
    const select = q('[data-weather-code]', form);
    const tempInput = q('[data-weather-temp]', form);
    const code = select ? String(select.value || '') : '';
    if (!code || weatherCodes().indexOf(code) < 0) return null;
    const raw = tempInput ? String(tempInput.value || '').trim() : '';
    const temp = raw === '' ? NaN : Number(raw.replace(',', '.'));
    return {
      code: code,
      tempC: isFinite(temp) ? Math.round(temp * 10) / 10 : null,
      auto: form.getAttribute('data-weather-source') === 'true',
    };
  }

  function setWeather(form, weather) {
    const select = q('[data-weather-code]', form);
    const tempInput = q('[data-weather-temp]', form);
    const data = weather || {};
    const code = weatherCodes().indexOf(data.code) >= 0 ? data.code : '';
    form.__weather = data;
    if (select && select.value !== code) select.value = code;
    syncWeatherPicker(form);
    if (tempInput) tempInput.value = isFinite(Number(data.tempC)) && data.tempC !== null && data.tempC !== '' ? String(data.tempC) : '';
    form.setAttribute('data-weather-source', data.auto === true ? 'true' : 'false');
  }

  function weatherMessage(error) {
    const reason = error && error.reason;
    if (reason === 'off') return '设置里关闭了自动天气，手动选择即可。';
    if (reason === 'unsupported') return '这台设备不支持定位，手动选择即可。';
    if (reason === 'denied') return '没有拿到定位权限，手动选择即可。';
    if (reason === 'timeout') return '定位或天气服务没有响应，手动选择即可。';
    return '天气服务暂时不可用，手动选择即可。';
  }

  function bumpWeatherRequest(form) {
    const next = String((Number(form.getAttribute('data-weather-req')) || 0) + 1);
    form.setAttribute('data-weather-req', next);
    return next;
  }

  function syncWeatherAuto(form) {
    const button = q('[data-weather-auto]', form);
    const status = q('[data-weather-status]', form);
    let on = true;
    try {
      if (SL.Store) on = SL.Store.read().settings.autoWeather === true;
    } catch (err) { on = true; }
    if (button) {
      button.hidden = !on;
      button.disabled = false;
    }
    if (!on && status) status.textContent = '自动获取已在设置里关闭；手动选择始终可用。';
  }

  function bindWeather(form) {
    const block = q('[data-weather-block]', form);
    if (!block) return;
    const button = q('[data-weather-auto]', form);
    const status = q('[data-weather-status]', form);
    renderWeatherPicker(form);
    syncWeatherAuto(form);

    function markManual() {
      form.setAttribute('data-weather-source', 'false');
      bumpWeatherRequest(form);
      if (status) status.textContent = '手动填写天气。';
    }

    if (button) {
      button.addEventListener('click', function (event) {
        event.preventDefault();
        if (!SL.UI || typeof SL.UI.fetchWeather !== 'function') return;
        const token = bumpWeatherRequest(form);
        button.disabled = true;
        const label = q('[data-weather-auto-label]', button);
        if (label) label.textContent = '获取中…';
        if (status) status.textContent = '正在获取天气…';
        SL.UI.fetchWeather().then(function (weather) {
          if (form.getAttribute('data-weather-req') !== token) return;
          setWeather(form, weather);
          if (status) {
            const temp = weather && weather.tempC != null ? ' ' + weather.tempC + '°C' : '';
            status.textContent = '已自动获取：' + weatherText(weather && weather.code) + temp;
          }
        }).catch(function (error) {
          if (form.getAttribute('data-weather-req') !== token) return;
          if (status) status.textContent = weatherMessage(error);
        }).then(function () {
          /* 手动改过也要把按钮恢复，不然会一直停在「获取中…」 */
          button.disabled = false;
          if (label) label.textContent = '自动获取';
        });
      });
    }

    qa('[data-weather-value]', form).forEach(function (chip) {
      chip.addEventListener('click', function (event) {
        event.preventDefault();
        const input = q('[data-weather-code]', form);
        if (input) input.value = chip.getAttribute('data-weather-value') || '';
        syncWeatherPicker(form);
        markManual();
      });
    });

    form.addEventListener('change', function (event) {
      if (event.target.closest && event.target.closest('[data-weather-block]')) markManual();
    });
    form.addEventListener('input', function (event) {
      if (event.target.matches && event.target.matches('[data-weather-temp]')) markManual();
    });
  }

  function photoIdsOf(value) {
    const out = [];
    (Array.isArray(value) ? value : []).forEach(function (id) {
      const key = String(id || '').trim();
      if (key && out.indexOf(key) < 0) out.push(key);
    });
    return out.slice(0, 4);
  }

  function photoAddHtml() {
    return '<button class="log-photo-add" type="button" data-photo-add' +
      (photoState.busy ? ' disabled' : '') + '>' +
      '<span class="log-photo-add__plus" aria-hidden="true"></span>' +
      '<span class="log-photo-add__label">' + (photoState.busy ? '处理中…' : '加照片') + '</span>' +
    '</button>';
  }

  function renderPhotos(form) {
    const grid = q('[data-photo-grid]', form);
    if (!grid) return;
    const count = q('[data-photo-count]', form);
    const hint = q('[data-photo-hint]', form);
    const ids = photoState.ids;
    const cards = ids.map(function (id, index) {
      const data = SL.Photos && typeof SL.Photos.get === 'function' ? SL.Photos.get(id) : null;
      return '<figure class="log-photo" data-photo-id="' + escText(id) + '">' +
        (data
          ? '<img src="' + escText(data) + '" alt="训练照片 ' + (index + 1) + '">'
          : '<span class="log-photo__missing">照片找不到了</span>') +
        '<button class="log-photo__remove" type="button" data-photo-remove="' + escText(id) + '" aria-label="移除第 ' + (index + 1) + ' 张照片">×</button>' +
      '</figure>';
    });
    if (ids.length < 4) cards.push(photoAddHtml());
    grid.innerHTML = cards.join('');
    if (count) count.textContent = ids.length + ' / 4';
    if (hint) {
      hint.textContent = photoState.busy
        ? '正在压缩照片，大图会多等一两秒…'
        : ids.length >= 4
          ? '已经放满 4 张；保存后会跟这次记录一起出现。'
          : '最多 4 张；添加时会压到长边 1000px，少占一点空间。';
    }
  }

  function setPhotoIds(form, value) {
    photoState.ids = photoIdsOf(value);
    photoState.original = photoState.ids.slice();
    photoState.added = [];
    photoState.saved = true;
    photoState.busy = false;
    renderPhotos(form);
  }

  function addPhotoFiles(form, files) {
    if (!SL.Photos) {
      if (SL.UI && SL.UI.toast) SL.UI.toast('照片模块没有加载，刷新再试', { tone: 'danger' });
      return;
    }
    const list = Array.prototype.slice.call(files || []);
    if (!list.length) return;
    const room = 4 - photoState.ids.length;
    if (room <= 0) {
      if (SL.UI && SL.UI.toast) SL.UI.toast('一次最多 4 张，先移除一张再添加', { tone: 'warn' });
      return;
    }
    const chosen = list.slice(0, room);
    if (list.length > room && SL.UI && SL.UI.toast) {
      SL.UI.toast('只加了前 ' + room + ' 张，一次最多 4 张', { tone: 'warn' });
    }
    photoState.busy = true;
    renderPhotos(form);
    const tasks = chosen.reduce(function (chain, file) {
      return chain.then(function () {
        return SL.Photos.put(file).then(function (id) {
          photoState.ids.push(id);
          photoState.added.push(id);
          photoState.saved = false;
          renderPhotos(form);
        }, function (err) {
          if (SL.UI && SL.UI.toast) {
            SL.UI.toast(err && err.message ? err.message : '这张照片没有加上', { tone: 'danger' });
          }
        });
      });
    }, Promise.resolve());
    tasks.then(function () {
      photoState.busy = false;
      renderPhotos(form);
    }, function () {
      photoState.busy = false;
      renderPhotos(form);
    });
  }

  function cleanupUnsavedPhotos() {
    if (!photoState || photoState.saved || !photoState.added.length) return;
    if (SL.Photos && typeof SL.Photos.removeMany === 'function') {
      try { SL.Photos.removeMany(photoState.added); } catch (err) { /* 清理失败不影响页面 */ }
    }
    photoState.added = [];
    photoState.saved = true;
  }

  function bindPhotos(form) {
    const input = q('[data-photo-input]', form);
    const grid = q('[data-photo-grid]', form);
    if (!input || !grid) return;
    grid.addEventListener('click', function (event) {
      const add = event.target.closest ? event.target.closest('[data-photo-add]') : null;
      if (add) {
        input.click();
        return;
      }
      const remove = event.target.closest ? event.target.closest('[data-photo-remove]') : null;
      if (!remove) return;
      const id = remove.getAttribute('data-photo-remove');
      photoState.ids = photoState.ids.filter(function (item) { return item !== id; });
      renderPhotos(form);
    });
    input.addEventListener('change', function () {
      addPhotoFiles(form, input.files);
      input.value = '';
    });
    window.addEventListener('pagehide', cleanupUnsavedPhotos);
  }

  function readForm(form) {
    const type = activeFormType(form);
    const endTime = valueOf(form, 'endTime');
    const startInput = valueOf(form, 'startTime');
    const durationMin = numberOf(form, 'durationMin');
    /* 新表单只有「结束时间 + 时长」；旧测试宿主/外部调用可能仍传 startTime，两种都接 */
    const startTime = endTime ? startTimeFrom(endTime, durationMin) : startInput;
    let detail;
    if (type === 'strength') detail = readStrength(form);
    else if (type === 'custom') detail = readCustom(form).detail;
    else if (type === 'yoga') detail = readYoga(form);
    else if (ACTIVITY_TYPES.indexOf(type) >= 0) detail = readActivity(form, type);
    else detail = readCardio(form, type);

    return {
      type: type,
      date: valueOf(form, 'date'),
      endTime: endTime || (startTime ? endTimeFrom(startTime, durationMin) : ''),
      startTime: startTime,
      durationMin: durationMin,
      calories: numberOf(form, 'calories'),
      location: valueOf(form, 'location'),
      avgHr: numberOf(form, 'avgHr'),
      maxHr: numberOf(form, 'maxHr'),
      performance: perfValue(form),
      mood: moodValue(form),
      note: valueOf(form, 'note'),
      weather: readWeather(form),
      art: form.__artKey || '',
      photoIds: photoState.ids.slice(),
      customTypeId: type === 'custom' ? (activeCustomType(form) ? activeCustomType(form).id : null) : null,
      detail: detail,
    };
  }

  function setPerformance(form, value) {
    const group = q('[data-field="performance"]', form);
    if (!group) return;
    let next = Math.round(Number(value));
    if (!isFinite(next) || next < 1) next = 1;
    if (next > 5) next = 5;
    group.setAttribute('data-value', String(next));
    qa('.perf-btn', group).forEach(function (button) {
      const on = Number(button.getAttribute('data-perf')) === next;
      button.setAttribute('aria-checked', on ? 'true' : 'false');
      button.classList.toggle('is-on', on);
      button.tabIndex = on ? 0 : -1;
    });
    const label = q('[data-perf-label]', group);
    if (label) label.textContent = PERF_WORDS[next];
  }

  function setType(form, type, customTypeId) {
    const wanted = SUPPORTED_TYPES.indexOf(type) >= 0 ? type : 'strength';
    let customId = '';
    if (wanted === 'custom') {
      customId = String(customTypeId || '').trim();
      if (!customId) {
        const current = q('.chip.is-active[data-type="custom"][data-custom-type]', form);
        customId = current ? current.getAttribute('data-custom-type') || '' : '';
      }
      if (!customId && SL.Store) {
        const first = SL.Store.read().customTypes.filter(function (item) { return !item.archived; })[0];
        customId = first ? first.id : '';
      }
      renderCustomChips(form, customId);
    } else {
      renderCustomChips(form, '');
    }

    qa('.chip[data-type]', form).forEach(function (chip) {
      const isCustom = chip.getAttribute('data-type') === 'custom';
      const on = isCustom
        ? wanted === 'custom' && chip.getAttribute('data-custom-type') === customId
        : chip.getAttribute('data-type') === wanted;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    qa('[data-cardio-section]', form).forEach(function (section) {
      section.hidden = section.getAttribute('data-cardio-section') !== wanted;
    });
    const strength = q('[data-field="strength"]', form);
    if (strength) strength.hidden = wanted !== 'strength';
    const yoga = q('[data-yoga-section]', form);
    if (yoga) yoga.hidden = wanted !== 'yoga';
    const activity = activitySection(form);
    if (activity) activity.hidden = ACTIVITY_TYPES.indexOf(wanted) < 0;
    if (ACTIVITY_TYPES.indexOf(wanted) >= 0) renderActivity(form, wanted, form.__activityDetail || {});
    const custom = q('[data-custom-section]', form);
    if (custom) {
      custom.hidden = wanted !== 'custom' || !customId;
      if (wanted === 'custom' && customId) renderCustomFields(form, customId);
    }
    form.setAttribute('data-custom-type', customId || '');
    const hint = q('[data-type-hint]', form);
    if (hint) hint.textContent = typeHint(wanted);
    syncCardioSummary(form);
    renderArtPicker(form);
  }

  function setInput(form, name, value) {
    const input = q('[data-field="' + name + '"]', form);
    if (!input) return;
    input.value = value == null ? '' : String(value);
  }

  function clearErrors(form) {
    qa('[data-field]', form).forEach(function (input) {
      input.removeAttribute('aria-invalid');
    });
    qa('[data-error-for]', form).forEach(function (node) {
      node.textContent = '';
      node.hidden = true;
    });
    const status = q('[data-log-status]', form);
    if (status) {
      status.textContent = '';
      status.hidden = true;
    }
  }

  function setNoteOpen(form, open, focus) {
    if (!form) return;
    const shell = q('[data-note-shell]', form);
    const toggle = q('[data-note-toggle]', form);
    const panel = q('[data-note-panel]', form);
    const note = q('#log-note', form);
    const isOpen = !!open;
    if (shell) shell.classList.toggle('is-open', isOpen);
    if (toggle) {
      toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      toggle.setAttribute('aria-label', isOpen ? '收起备注' : '展开备注');
      toggle.setAttribute('title', isOpen ? '点击收起备注' : '点击写备注');
    }
    if (panel) {
      panel.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
      if ('inert' in panel) panel.inert = !isOpen;
    }
    if (note) note.tabIndex = isOpen ? 0 : -1;
    if (isOpen && focus && note) {
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      try { note.focus({ preventScroll: true }); } catch (err) { note.focus(); }
      window.setTimeout(function () { note.focus(); }, reduce ? 0 : 500);
    }
  }

  function fillForm(form, obj) {
    const source = obj || {};
    const type = source.type || 'strength';
    form.__artKey = source.art || '';
    form.__activityDetail = source.detail || {};
    setType(form, type, source.customTypeId);
    setInput(form, 'date', source.date || '');
    setInput(form, 'durationMin', source.durationMin);
    if (q('[data-field="endTime"]', form)) {
      setInput(form, 'endTime', source.endTime || endTimeFrom(source.startTime, source.durationMin));
    } else {
      setInput(form, 'startTime', source.startTime || startTimeFrom(source.endTime, source.durationMin));
    }
    setInput(form, 'calories', source.calories);
    setInput(form, 'location', source.location || '');
    setInput(form, 'avgHr', source.avgHr);
    setInput(form, 'maxHr', source.maxHr);
    setInput(form, 'note', source.note || '');
    setNoteOpen(form, !!(source.note && String(source.note).trim()), false);
    setPhotoIds(form, source.photoIds);
    setPerformance(form, source.performance == null ? 3 : source.performance);
    setMood(form, source.mood);
    if (type === 'strength') {
      fillStrength(form, source.detail);
    } else if (type === 'custom') {
      fillCustom(form, source.customTypeId, source.detail);
    } else if (type === 'yoga') {
      fillYoga(form, source.detail);
    } else if (ACTIVITY_TYPES.indexOf(type) >= 0) {
      fillActivity(form, type, source.detail);
      syncActivitySummary(form, type);
    } else {
      fillCardio(form, type, source.detail);
    }
    syncStartPreview(form);
    syncPartButtons(form);
    renderArtPicker(form);
    setWeather(form, source.weather || null);
    clearErrors(form);
  }

  /* ---------- 3. 校验 ---------- */
  function validate(values, options) {
    const opts = options || {};
    const today = opts.today || (SL.UI && SL.UI.todayYmd ? SL.UI.todayYmd() : '');
    const errors = {};

    if (SUPPORTED_TYPES.indexOf(values.type) < 0) {
      errors.type = '这个类型还没开放';
    }

    if (values.type === 'strength' && values.detail) {
      const strengthError = validateStrength(values.detail);
      if (strengthError) errors.strength = strengthError;
    } else if (CARDIO_TYPES.indexOf(values.type) >= 0) {
      const cardioError = validateCardio(values.type, values.detail);
      if (cardioError) errors[values.type] = cardioError;
    } else if (values.type === 'custom') {
      const customError = validateCustom(values);
      if (customError) errors.custom = customError;
    } else if (values.type === 'yoga') {
      const yogaError = validateYoga(values.detail);
      if (yogaError) errors.yoga = yogaError;
    } else if (ACTIVITY_TYPES.indexOf(values.type) >= 0) {
      const activityError = validateActivity(values.type, values.detail);
      if (activityError) errors.activity = activityError;
    }

    if (!values.date) {
      errors.date = '选一个日期';
    } else if (!SL.UI || !SL.UI.parseYmd || !SL.UI.parseYmd(values.date)) {
      errors.date = '日期格式不对';
    } else if (today && values.date > today) {
      errors.date = '日期不能晚于今天';
    }

    /* 新表单用结束时间；旧调用只给 startTime 也接受，避免把已有记录判成非法 */
    if (values.endTime) {
      if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(values.endTime)) errors.endTime = '时间格式不对';
    } else if (values.startTime) {
      if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(values.startTime)) errors.startTime = '时间格式不对';
    } else {
      errors.endTime = '补上结束时间';
      errors.startTime = '补上开始时间';
    }

    if (values.durationMin == null || Number.isNaN(values.durationMin)) {
      errors.durationMin = '填一下练了多久';
    } else if (!Number.isInteger(values.durationMin) || values.durationMin < 1 || values.durationMin > 1440) {
      errors.durationMin = '时长要是 1–1440 的整数';
    }

    if (values.calories != null && (!Number.isInteger(values.calories) || values.calories < 0)) {
      errors.calories = '热量要是 0 以上的整数';
    }

    const location = String(values.location == null ? '' : values.location).trim();
    if (location.length > 60) {
      errors.location = '地点最多 60 字';
    }

    if (values.avgHr != null && (!Number.isInteger(values.avgHr) || values.avgHr < 30 || values.avgHr > 250)) {
      errors.avgHr = '心率要是 30–250 的整数';
    }

    if (values.maxHr != null && (!Number.isInteger(values.maxHr) || values.maxHr < 30 || values.maxHr > 250)) {
      errors.maxHr = '心率要是 30–250 的整数';
    } else if (values.avgHr != null && values.maxHr != null && values.avgHr > values.maxHr) {
      errors.maxHr = '最高心率不能低于平均心率';
    }

    if (!Number.isInteger(values.performance) || values.performance < 1 || values.performance > 5) {
      errors.performance = '选一个表现星级';
    }

    if (values.note && values.note.length > 2000) {
      errors.note = '备注最多 2000 字';
    }

    const first = FIELD_ORDER.filter(function (name) {
      return !!errors[name];
    })[0] || null;

    return { ok: !first, errors: errors, first: first };
  }

  /* ---------- 4. 保存 ---------- */
  function save(values, id) {
    if (!SL.Store) throw new Error('存储层没有加载');
    const patch = {
      type: values.type,
      date: values.date,
      startTime: values.startTime,
      durationMin: values.durationMin,
      calories: values.calories,
      location: values.location || '',
      art: values.art || '',
      avgHr: values.avgHr,
      maxHr: values.maxHr,
      performance: values.performance,
      mood: values.mood == null ? null : values.mood,
      note: values.note,
      weather: values.weather || null,
    };
    if (values.type === 'custom') {
      patch.customTypeId = values.customTypeId || null;
      patch.detail = values.detail || { values: {} };
    } else if (values.detail) {
      patch.detail = values.detail;
    }
    let saved;
    if (id) {
      const updated = SL.Store.updateSession(id, patch);
      if (!updated) throw new Error('这条记录不在了');
      saved = updated;
    } else {
      saved = SL.Store.addSession(patch);
    }
    photoState.saved = true;
    const dropped = photoState.original.filter(function (photoId) {
      return (saved.photoIds || []).indexOf(photoId) < 0;
    });
    if (dropped.length && SL.Photos && typeof SL.Photos.removeMany === 'function') {
      try { SL.Photos.removeMany(dropped); } catch (err) { /* 照片清理失败不影响记录保存 */ }
    }
    photoState.original = (saved.photoIds || []).slice();
    photoState.added = [];
    return saved;
  }

  /* 只有「新记下的一天」才值得点亮：同一天的第二条不会让星星再亮一次。
     示例数据不算数——默认的 34 条演示里今天本来就有一条，不能因此吞掉真实的第一条。
     仪式标记写失败不能拦住保存后的跳转。 */
  function markRevealAfterSave(session) {
    if (!session || !session.date || pageState.editing) return;
    if (!SL.Store || typeof SL.Store.markReveal !== 'function') return;
    try {
      const sameDay = SL.Store.read().sessions.filter(function (item) {
        return item.date === session.date && item.demo !== true;
      }).length;
      if (sameDay === 1) SL.Store.markReveal(session.date);
    } catch (err) {
      /* 标记丢了顶多不播动画，不能影响记录本身 */
    }
  }

  function errorNode(form, name) {
    return q('[data-error-for="' + name + '"]', form);
  }

  function showErrors(form, errors) {
    clearErrors(form);
    const names = FIELD_ORDER.filter(function (name) {
      return !!errors[name];
    });
    names.forEach(function (name) {
      const input = q('[data-field="' + name + '"]', form);
      if (input) input.setAttribute('aria-invalid', 'true');
      const node = errorNode(form, name);
      if (node) {
        node.textContent = errors[name];
        node.hidden = false;
      }
    });
    const status = q('[data-log-status]', form);
    if (status && names.length) {
      status.textContent = names.length === 1 ? errors[names[0]] : '还有 ' + names.length + ' 项要检查';
      status.hidden = false;
    }
    if (names.length) {
      const first = names[0];
      const input = q('[data-field="' + first + '"]', form);
      let focusTarget = input;
      if (first === 'performance') {
        focusTarget = q('.perf-btn[aria-checked="true"]', input) || q('.perf-btn', input);
      } else if (first === 'strength') {
        focusTarget = q('[data-ex-name]', input) || input;
      } else if (CARDIO_TYPES.indexOf(first) >= 0) {
        focusTarget = q('[data-cardio-field]', input) || input;
      } else if (first === 'custom') {
        focusTarget = q('[data-custom-metric]', input) || input;
      } else if (first === 'yoga' || first === 'activity') {
        focusTarget = q('input:not([type="hidden"]), button', input) || input;
      }
      if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
    }
  }

  function clearFieldError(form, name) {
    const input = q('[data-field="' + name + '"]', form);
    if (input) input.removeAttribute('aria-invalid');
    const node = errorNode(form, name);
    if (node) {
      node.textContent = '';
      node.hidden = true;
    }
    const status = q('[data-log-status]', form);
    if (status) {
      status.textContent = '';
      status.hidden = true;
    }
  }

  /* ---------- 5. 页面 ---------- */
  function logHref(params, type) {
    const search = new URLSearchParams();
    if (type) search.set('type', type);
    if (params.date) search.set('date', params.date);
    if (params.ref && params.ref !== 'index.html') search.set('ref', params.ref);
    const query = search.toString();
    return 'log.html' + (query ? '?' + query : '');
  }

  function returnHref(type, customTypeId) {
    const ref = pageState && pageState.ref;
    if (ref && ref.indexOf('day.html') === 0) return ref;
    if (type === 'custom') {
      return 'sport.html?type=custom&id=' + encodeURIComponent(customTypeId || '');
    }
    if (type === 'strength') return ref || 'index.html';
    return 'sport.html?type=' + type;
  }

  function showEmpty(params, kind) {
    const layout = q('#log-layout');
    const empty = q('#log-empty');
    if (!layout || !empty) return;
    layout.hidden = true;
    empty.hidden = false;
    const title = q('[data-empty-title]', empty);
    const desc = q('[data-empty-desc]', empty);
    const action = q('[data-empty-action]', empty);
    if (title) title.textContent = '今天练点什么？';

    if (kind === 'missing') {
      if (desc) desc.textContent = '这条记录不在了，可能已经被删除。重新记一条吧。';
      if (action) {
        action.textContent = '记一条新的';
        action.href = logHref(params, 'strength');
      }
    } else if (kind === 'record-type') {
      if (desc) desc.textContent = '这条记录的类型还没开放，暂时打不开。先回看板看看别的记录。';
      if (action) {
        action.textContent = '回看板';
        action.href = 'index.html';
      }
    } else if (kind === 'custom') {
      if (desc) desc.textContent = '这个自定义运动不在了，可能被删除或已归档。去设置里新建一个，再回来记录。';
      if (action) {
        action.textContent = '去设置';
        action.href = 'settings.html#ct-manager';
      }
    } else {
      if (desc) desc.textContent = '这个运动类型还在路上。先用力量记下这次训练的整体，细节以后可以补。';
      if (action) {
        action.textContent = '记一次力量';
        action.href = logHref(params, 'strength');
      }
    }
  }

  function setMode(editing) {
    const title = q('[data-log-title]');
    const badge = q('[data-log-mode]');
    const submitLabel = q('[data-log-submit-label]');
    const cancel = q('[data-log-cancel]');
    if (title) title.textContent = editing ? '编辑这次训练' : '记录一次训练';
    if (badge) badge.textContent = editing ? '编辑中' : '新记录';
    if (submitLabel) submitLabel.textContent = editing ? '保存修改' : '保存记录';
    if (cancel) cancel.href = pageState && pageState.ref ? pageState.ref : 'index.html';
    if (editing) document.title = '编辑记录 · 星练 Starlog';
  }

  function syncCardioInput(form, target) {
    const section = target.closest ? target.closest('[data-cardio-section]') : null;
    if (!section) return false;
    const type = section.getAttribute('data-cardio-section');
    const name = target.getAttribute ? target.getAttribute('data-cardio-field') : '';
    if (type === 'run' && name === 'avgSpeed') {
      form.__runPaceTyping = false;
      form.__runPaceInvalid = false;
      syncRunPace(form, true);
    } else if (type === 'run' && name === 'pace') {
      form.__runPaceTyping = true;
      const raw = String(target.value == null ? '' : target.value).trim();
      const speed = paceToSpeed(raw);
      form.__runPaceInvalid = !!raw && speed == null;
      if (speed != null) {
        setCardioValue(form, 'run', 'avgSpeed', speed.toFixed(1));
        form.__runPaceInvalid = false;
      }
    }
    syncCardioSummary(form);
    clearFieldError(form, type);
    return true;
  }

  function bindForm(form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!pageState || pageState.submitting) return;
      if (!SL.Store || SL.Store.available === false) {
        if (SL.UI) SL.UI.toast('本地存储不可用，先允许浏览器存储再保存', { tone: 'danger' });
        return;
      }
      const values = readForm(form);
      const result = validate(values, { today: SL.UI.todayYmd() });
      if (!result.ok) {
        showErrors(form, result.errors);
        return;
      }
      pageState.submitting = true;
      const submit = q('[data-log-submit]', form);
      if (submit) submit.disabled = true;
      try {
        const saved = save(values, pageState.id);
        markRevealAfterSave(saved);
        const target = returnHref(values.type, values.customTypeId);
        if (SL.UI && SL.UI.toast) {
          SL.UI.toast(pageState.editing ? '已保存修改' : '已记下这一次', {
            tone: 'ok',
            duration: 1400,
          });
        }
        window.setTimeout(function () {
          window.location.assign(target);
        }, 900);
      } catch (err) {
        pageState.submitting = false;
        if (submit) submit.disabled = false;
        if (SL.UI && SL.UI.toast) {
          SL.UI.toast(err && err.message ? err.message : '保存失败，再试一次', { tone: 'danger' });
        }
      }
    });

    form.addEventListener('input', function (event) {
      const target = event.target;
      if (target.closest && target.closest('[data-field="endTime"], [data-field="durationMin"]')) {
        syncStartPreview(form);
        clearFieldError(form, 'endTime');
        clearFieldError(form, 'durationMin');
      }
      if (target.closest && target.closest('[data-activity-section]')) {
        syncActivitySummary(form, activeFormType(form));
        clearFieldError(form, 'activity');
        return;
      }
      if (target.closest && target.closest('[data-yoga-section]')) {
        clearFieldError(form, 'yoga');
        return;
      }
      if (target.closest && target.closest('[data-field="strength"]')) {
        syncStrengthTotals(form);
        clearFieldError(form, 'strength');
        return;
      }
      if (syncCardioInput(form, event.target)) return;
      if (event.target.closest && event.target.closest('[data-custom-section]')) {
        clearFieldError(form, 'custom');
        return;
      }
      const field = event.target && event.target.getAttribute ? event.target.getAttribute('data-field') : '';
      if (!field) return;
      clearFieldError(form, field);
      if (field === 'avgHr' || field === 'maxHr') {
        clearFieldError(form, 'avgHr');
        clearFieldError(form, 'maxHr');
      }
    });

    form.addEventListener('change', function (event) {
      if (event.target.closest && event.target.closest('[data-field="strength"]')) {
        syncStrengthTotals(form);
        clearFieldError(form, 'strength');
        return;
      }
      if (syncCardioInput(form, event.target)) {
        if (event.target.closest && event.target.closest('[data-cardio-field="pace"]')) {
          form.__runPaceTyping = false;
          if (!form.__runPaceInvalid) syncRunPace(form, true);
        }
        return;
      }
      if (event.target.closest && event.target.closest('[data-custom-section]')) {
        clearFieldError(form, 'custom');
        return;
      }
      const field = event.target && event.target.getAttribute ? event.target.getAttribute('data-field') : '';
      if (field) clearFieldError(form, field);
    });

    form.addEventListener('click', function (event) {
      const closest = event.target.closest ? event.target.closest.bind(event.target) : function () { return null; };

      const noteToggle = closest('[data-note-toggle]');
      if (noteToggle && form.contains(noteToggle)) {
        event.preventDefault();
        const shell = q('[data-note-shell]', form);
        const open = !(shell && shell.classList.contains('is-open'));
        setNoteOpen(form, open, open);
        return;
      }

      const part = closest('[data-part]');
      if (part && form.contains(part)) {
        setPart(form, part.getAttribute('data-part'), part.getAttribute('aria-pressed') !== 'true');
        clearFieldError(form, 'strength');
        return;
      }

      const equip = closest('[data-equip]');
      if (equip && form.contains(equip)) {
        const on = equip.getAttribute('aria-pressed') !== 'true';
        equip.classList.toggle('is-active', on);
        equip.setAttribute('aria-pressed', on ? 'true' : 'false');
        return;
      }

      const artOption = closest('[data-art-key]');
      if (artOption && form.contains(artOption) && artOption.closest('[data-art-options]')) {
        event.preventDefault();
        setArt(form, artOption.getAttribute('data-art-key'));
        return;
      }

      const intensity = closest('[data-intensity]');
      if (intensity && form.contains(intensity)) {
        event.preventDefault();
        setYogaIntensity(form, intensity.getAttribute('data-intensity'));
        clearFieldError(form, 'yoga');
        return;
      }

      const yogaStyle = closest('[data-yoga-style]');
      if (yogaStyle && form.contains(yogaStyle)) {
        event.preventDefault();
        setYogaStyle(form, yogaStyle.getAttribute('data-yoga-style'));
        clearFieldError(form, 'yoga');
        return;
      }

      const place = closest('[data-place]');
      if (place && form.contains(place)) {
        event.preventDefault();
        setInput(form, 'location', place.getAttribute('data-place'));
        clearFieldError(form, 'location');
        return;
      }

      const addAction = closest('[data-add-exercise]');
      if (addAction && form.contains(addAction)) {
        event.preventDefault();
        addExercise(form, true);
        clearFieldError(form, 'strength');
        return;
      }

      const removeExercise = closest('[data-remove-exercise]');
      if (removeExercise && form.contains(removeExercise)) {
        event.preventDefault();
        const exercise = removeExercise.closest('[data-exercise]');
        if (exercise) exercise.remove();
        syncStrengthTotals(form);
        return;
      }

      const addSetButton = closest('[data-add-set]');
      if (addSetButton && form.contains(addSetButton)) {
        event.preventDefault();
        const exercise = addSetButton.closest('[data-exercise]');
        if (exercise) addSet(exercise, null, null, true);
        return;
      }

      const copySet = closest('[data-copy-set]');
      if (copySet && form.contains(copySet)) {
        event.preventDefault();
        const row = copySet.closest('[data-set]');
        const exercise = copySet.closest('[data-exercise]');
        if (row && exercise) {
          const weightInput = q('[data-set-weight]', row);
          const repsInput = q('[data-set-reps]', row);
          addSet(
            exercise,
            {
              weight: weightInput && weightInput.value !== '' ? Number(weightInput.value) : null,
              reps: repsInput && repsInput.value !== '' ? Number(repsInput.value) : null,
            },
            row,
            true
          );
        }
        return;
      }

      const removeSet = closest('[data-remove-set]');
      if (removeSet && form.contains(removeSet)) {
        event.preventDefault();
        const row = removeSet.closest('[data-set]');
        const exercise = removeSet.closest('[data-exercise]');
        if (row) row.remove();
        if (exercise) syncExercise(exercise);
        syncStrengthTotals(form);
        return;
      }

      const pool = closest('[data-pool]');
      if (pool && form.contains(pool)) {
        event.preventDefault();
        setPool(form, pool.getAttribute('data-pool'));
        clearFieldError(form, 'swim');
        syncCardioSummary(form);
        const custom = q('[data-pool-custom] input', form);
        if (custom && !q('[data-pool-custom]', form).hidden) custom.focus();
        return;
      }

      const stroke = closest('[data-stroke]');
      if (stroke && form.contains(stroke)) {
        event.preventDefault();
        setStroke(form, stroke.getAttribute('data-stroke'));
        clearFieldError(form, 'swim');
        return;
      }

      const moodBtn = closest('[data-mood]');
      if (moodBtn && form.contains(moodBtn)) {
        event.preventDefault();
        const next = Number(moodBtn.getAttribute('data-mood'));
        /* 心情是可选字段：再点一次已选中的表情可以取消。 */
        setMood(form, moodValue(form) === next ? null : next);
        return;
      }

      const star = closest('[data-perf]');
      if (star && form.contains(star)) {
        setPerformance(form, star.getAttribute('data-perf'));
        clearFieldError(form, 'performance');
        return;
      }
      const chip = closest('.chip[data-type]');
      if (chip && form.contains(chip) && !chip.disabled) {
        clearErrors(form);
        setType(form, chip.getAttribute('data-type'), chip.getAttribute('data-custom-type') || '');
      }
    });

    form.addEventListener('keydown', function (event) {
      if (!event.target.closest) return;
      const perfGroup = q('[data-field="performance"]', form);
      if (perfGroup && event.target.closest('.perf-btn')) {
        const buttons = qa('.perf-btn', perfGroup);
        const index = buttons.indexOf(event.target);
        if (index < 0) return;
        let next = null;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % buttons.length;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + buttons.length) % buttons.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = buttons.length - 1;
        if (next == null) return;
        event.preventDefault();
        setPerformance(form, buttons[next].getAttribute('data-perf'));
        buttons[next].focus();
        clearFieldError(form, 'performance');
        return;
      }
      const moodGroup = q('[data-field="mood"]', form);
      if (moodGroup && event.target.closest('.mood-btn')) {
        const buttons = qa('.mood-btn', moodGroup);
        const index = buttons.indexOf(event.target);
        if (index < 0) return;
        let next = null;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % buttons.length;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + buttons.length) % buttons.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = buttons.length - 1;
        if (next == null) return;
        event.preventDefault();
        setMood(form, buttons[next].getAttribute('data-mood'));
        buttons[next].focus();
      }
    });
  }

  function init() {
    if (document.body.getAttribute('data-page') !== 'log') return;
    if (!SL.Store || !SL.UI) return;
    const form = q('#log-form');
    if (!form) return;

    const params = readParams(window.location.search);
    const today = SL.UI.todayYmd();
    let session = null;

    let customType = null;
    if (params.id) {
      session = SL.Store.getSession(params.id);
      if (!session) {
        showEmpty(params, 'missing');
        return;
      }
      if (SUPPORTED_TYPES.indexOf(session.type) < 0) {
        showEmpty(params, 'record-type');
        return;
      }
      if (session.type === 'custom') {
        customType = customTypeOf(session.customTypeId);
        if (!customType) {
          showEmpty(params, 'custom');
          return;
        }
      }
    } else if (params.type === 'custom') {
      customType = customTypeOf(params.customTypeId);
      if (!customType) {
        customType = SL.Store.read().customTypes.filter(function (type) { return !type.archived; })[0] || null;
      }
      if (!customType || customType.archived) {
        showEmpty(params, 'custom');
        return;
      }
    } else if (params.type && SUPPORTED_TYPES.indexOf(params.type) < 0) {
      if (KNOWN_TYPES.indexOf(params.type) >= 0) {
        showEmpty(params, 'type');
        return;
      }
      warn('未知类型，回退到力量: ' + params.type);
    }

    pageState = {
      id: session ? session.id : '',
      ref: params.ref,
      editing: !!session,
      submitting: false,
    };

    const initialType = session
      ? session.type
      : (params.type && SUPPORTED_TYPES.indexOf(params.type) >= 0 ? params.type : 'strength');
    const initialCustomId = customType ? customType.id : '';
    const values = session || {
      type: initialType,
      customTypeId: initialType === 'custom' ? initialCustomId : null,
      date: params.date || today,
      endTime: nowTime(),
      durationMin: 45,
      performance: 3,
      mood: null,
    };
    renderEquipment(form);
    renderPerfFaces(form);
    fillForm(form, values);
    recentPlaces(form);
    fillExerciseNames(form);
    bindWeather(form);
    bindPhotos(form);
    if (SL.Store.onExternalChange) {
      SL.Store.onExternalChange(function () {
        if (SL.UI) SL.UI.toast('另一个标签页更新了数据，保存前请核对');
      });
    }
    const dateInput = q('[data-field="date"]', form);
    if (dateInput) dateInput.max = today;
    setMode(!!session);

    if (SL.Store.available === false) {
      const banner = q('[data-log-banner]');
      if (banner) {
        banner.textContent = '本地存储不可用。请先允许浏览器保存本地数据，再记录。';
        banner.hidden = false;
      }
      const submit = q('[data-log-submit]', form);
      if (submit) submit.disabled = true;
    }

    bindForm(form);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  SL.Log = {
    version: '0.5.0',
    readParams: readParams,
    safeRef: safeRef,
    readForm: readForm,
    fillForm: fillForm,
    readWeather: readWeather,
    setWeather: setWeather,
    weatherMessage: weatherMessage,
    readCardio: readCardio,
    fillCardio: fillCardio,
    readCustom: readCustom,
    fillCustom: fillCustom,
    validateCustom: validateCustom,
    renderCustomFields: renderCustomFields,
    validateCardio: validateCardio,
    cardioSummary: cardioSummary,
    syncCardioSummary: syncCardioSummary,
    paceToSpeed: paceToSpeed,
    speedToPace: speedToPace,
    setType: setType,
    setPool: setPool,
    setStroke: setStroke,
    readStrength: readStrength,
    fillStrength: fillStrength,
    strengthTotals: strengthTotals,
    validateStrength: validateStrength,
    collectExerciseNames: collectExerciseNames,
    partArtKey: partArtKey,
    addExercise: addExercise,
    addSet: addSet,
    syncStrengthTotals: syncStrengthTotals,
    fillExerciseNames: fillExerciseNames,
    validate: validate,
    save: save,
    setPerformance: setPerformance,
    setMood: setMood,
    moodValue: moodValue,
    PERF_WORDS: PERF_WORDS,
    init: init,
  };
})();
