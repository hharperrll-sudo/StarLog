/* 星练 Starlog · 运动专属页（Phase 13）
   一种运动一面墙：上面是这一项运动的累计、区间数字和图表位置，
   下面是每一次记录——展开看细节、改、删都在这里。

   这一层只做三件事：
   1. 把 URL 上的 type / id 解析成可渲染的运动（非法 type 回退到力量）；
   2. 用纯函数把记录筛成「这一项 · 这个区间」的数字，方便自测；
   3. 把状态交给 DOM，并负责展开 / 分页 / 删除确认。
   图表本身留到 Phase 14 / 15，这里只放占位，不画假图。 */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});
  const VERSION = '0.1.0';
  const PAGE_SIZE = 10;
  const WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];
  const DEFAULT_CUSTOM_COLOR = '#E887B0';
  const CUSTOM_ICONS = ['sparkle', 'star', 'bolt', 'heart', 'target', 'wave', 'dumbbell', 'mountain'];

  const BUILTIN = (function () {
    const out = {};
    if (SL.CATALOG && typeof SL.CATALOG.types === 'function') {
      SL.CATALOG.types().forEach(function (type) {
        const sport = SL.CATALOG.byId(type);
        if (!sport) return;
        out[type] = {
          label: sport.label,
          icon: sport.icon,
          color: sport.color,
          art: sport.art,
          emptyTitle: sport.emptyTitle || '还没有记录',
          emptyDesc: sport.emptyDesc || '先记一次，这里会慢慢长出趋势。',
          chart: sport.chartHint || '',
        };
      });
    } else {
      out.strength = { label: '力量', icon: 'dumbbell', color: 'var(--c-strength)', art: 'chest', emptyTitle: '还没有力量记录', emptyDesc: '先记一次力量训练。', chart: '' };
      out.run = { label: '跑步', icon: 'footprint', color: 'var(--c-run)', art: 'run', emptyTitle: '还没有跑步记录', emptyDesc: '先记一次跑步。', chart: '' };
      out.yoga = { label: '瑜伽', icon: 'sparkle', color: 'var(--c-custom)', art: 'yoga', emptyTitle: '还没有瑜伽记录', emptyDesc: '先记一次瑜伽。', chart: '' };
      out.custom = { label: '自定义', icon: 'star', color: 'var(--c-custom)', art: 'ui-custom', emptyTitle: '还没有记录', emptyDesc: '先记一次。', chart: '' };
    }
    return out;
  })();

  const TYPE_KEYS = SL.CATALOG && typeof SL.CATALOG.types === 'function'
    ? SL.CATALOG.types()
    : ['strength', 'incline', 'swim', 'run', 'yoga', 'custom'];
  const ACTIVITY_TYPES = ['hike', 'cycle', 'climb', 'jump', 'basketball', 'tennis', 'badminton', 'stretch'];
  const RANGES = [
    { key: '30d', label: '近 30 天' },
    { key: '12w', label: '近 12 周' },
    { key: 'ytd', label: '今年' },
  ];
  const RANGE_LABELS = RANGES.reduce(function (out, item) {
    out[item.key] = item.label;
    return out;
  }, {});

  const PART_LABELS = {
    back: '背部',
    chest: '胸部',
    shoulders: '肩部',
    arms: '手臂',
    core: '核心',
    legs: '臀腿',
  };
  const STROKE_LABELS = {
    freestyle: '自由泳',
    breaststroke: '蛙泳',
    backstroke: '仰泳',
    butterfly: '蝶泳',
    medley: '混合泳',
  };
  const YOGA_STYLE_LABELS = { mat: '垫上', machine: '器械' };

  const esc = function (value) {
    return SL.UI && typeof SL.UI.esc === 'function' ? SL.UI.esc(value) : String(value == null ? '' : value);
  };
  const fmt = function () {
    return (SL.UI && SL.UI.fmt) || {
      int: function (n) { return String(n); },
      num: function (n) { return String(n); },
      dur: function (n) { return String(n) + ' 分'; },
      durShort: function (n) { return String(n) + ' 分'; },
    };
  };

  function q(sel, scope) {
    return (scope || document).querySelector(sel);
  }

  function qa(sel, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(sel));
  }

  function text(node, value) {
    if (node) node.textContent = value;
  }

  function icon(name) {
    return SL.UI && typeof SL.UI.icon === 'function' ? SL.UI.icon(name) : '';
  }

  function art(key, size) {
    return SL.UI && typeof SL.UI.art === 'function' ? SL.UI.art(key, { size: size || 'md' }) : '';
  }

  function finite(value) {
    if (value == null || value === '') return null;
    const n = typeof value === 'number' ? value : parseFloat(value);
    return isFinite(n) ? n : null;
  }

  function round1(value) {
    return Math.round(value * 10) / 10;
  }

  function numText(value, digits) {
    const n = finite(value);
    if (n === null) return '—';
    return n.toFixed(digits == null ? 1 : digits);
  }

  function trimNum(value) {
    const n = finite(value);
    if (n === null) return '—';
    return String(+n.toFixed(1));
  }

  function durationParts(minutes) {
    const n = Math.max(0, finite(minutes) || 0);
    if (n < 60) return { value: String(Math.round(n)), unit: '分' };
    return { value: String(+(n / 60).toFixed(1)).replace(/\.0$/, ''), unit: 'h' };
  }

  /* ---------- 1. URL 与类型解析 ---------- */
  function parseQuery(search) {
    const params = new URLSearchParams(search == null ? '' : String(search));
    const typeRaw = String(params.get('type') || '').trim().toLowerCase();
    const id = String(params.get('id') || '').trim().slice(0, 80);
    const rangeRaw = String(params.get('range') || '').trim();
    const range = RANGE_LABELS[rangeRaw] ? rangeRaw : '30d';
    return {
      typeRaw: typeRaw,
      id: id,
      range: range,
      empty: params.get('empty') === '1',
    };
  }

  function customIcon(value) {
    const name = String(value == null ? '' : value).trim();
    return CUSTOM_ICONS.indexOf(name) >= 0 ? name : 'sparkle';
  }

  function customColor(value) {
    const color = String(value == null ? '' : value).trim();
    return /^#[0-9a-fA-F]{6}$/.test(color) ? color : DEFAULT_CUSTOM_COLOR;
  }

  /* 纯函数：只读 doc.customTypes；非法 type 回退力量，缺失的自定义运动走 missing 分支 */
  function resolveType(rawType, rawId, doc) {
    const requested = String(rawType == null ? '' : rawType).trim().toLowerCase();
    const id = String(rawId == null ? '' : rawId).trim();
    const customs = doc && Array.isArray(doc.customTypes) ? doc.customTypes : [];

    if (requested === 'custom') {
      const custom = customs.filter(function (item) {
        return item && String(item.id) === id;
      })[0];
      if (!custom) {
        return {
          requested: requested,
          id: id,
          type: 'custom',
          isCustom: true,
          custom: null,
          label: '自定义运动',
          icon: 'sparkle',
          color: DEFAULT_CUSTOM_COLOR,
          art: 'curious',
          missing: true,
          archived: false,
          fallback: false,
          logHref: '',
        };
      }
      return {
        requested: requested,
        id: id,
        type: 'custom',
        isCustom: true,
        custom: custom,
        label: custom.name || '自定义运动',
        icon: customIcon(custom.icon),
        color: customColor(custom.color),
        art: 'lightup',
        missing: false,
        archived: !!custom.archived,
        fallback: false,
        logHref: 'log.html?type=custom&customTypeId=' + encodeURIComponent(custom.id),
      };
    }

    const type = BUILTIN[requested] ? requested : 'strength';
    const meta = BUILTIN[type];
    return {
      requested: requested,
      id: '',
      type: type,
      isCustom: false,
      custom: null,
      label: meta.label,
      icon: meta.icon,
      color: meta.color,
      art: meta.art,
      missing: false,
      archived: false,
      fallback: !!requested && !BUILTIN[requested],
      logHref: 'log.html?type=' + type,
    };
  }

  function pageHref(info) {
    if (info.type === 'custom') {
      return 'sport.html?type=custom&id=' + encodeURIComponent((info.custom && info.custom.id) || info.id || '');
    }
    return 'sport.html?type=' + info.type;
  }

  function withRef(href, info) {
    if (!href) return href;
    const joiner = href.indexOf('?') >= 0 ? '&' : '?';
    return href + joiner + 'ref=' + encodeURIComponent(pageHref(info));
  }

  /* ---------- 2. 筛选与区间数字（纯函数） ---------- */
  function matchesType(session, info) {
    if (!session || !info) return false;
    if (info.missing) return false;
    if (info.type === 'custom') {
      return session.type === 'custom' && !!info.custom && session.customTypeId === info.custom.id;
    }
    return session.type === info.type;
  }

  function sortSessions(list) {
    return list.slice().sort(function (a, b) {
      const da = String(a.date || '');
      const db = String(b.date || '');
      if (da !== db) return da < db ? 1 : -1;
      const ca = finite(a.createdAt) || 0;
      const cb = finite(b.createdAt) || 0;
      if (ca !== cb) return cb - ca;
      return String(a.id || '') < String(b.id || '') ? -1 : 1;
    });
  }

  function filterSessions(sessions, info, options) {
    const opts = options || {};
    const today = opts.today || (SL.UI && SL.UI.todayYmd ? SL.UI.todayYmd() : '');
    const list = Array.isArray(sessions) ? sessions : [];
    const out = list.filter(function (session) {
      if (!matchesType(session, info)) return false;
      if (!session.date || !today) return true;
      if (!SL.Stats || typeof SL.Stats.parseYmd !== 'function') return true;
      const date = SL.Stats.parseYmd(session.date);
      return !!date && session.date <= today;
    });
    return sortSessions(out);
  }

  function detailOf(session) {
    return session && session.detail && typeof session.detail === 'object' ? session.detail : {};
  }

  function sumBy(list, pick) {
    return list.reduce(function (total, item) {
      const n = pick(item);
      return total + (n === null ? 0 : n);
    }, 0);
  }

  function distanceOf(session) {
    const d = detailOf(session);
    const value = finite(d.distance);
    return value === null ? 0 : value;
  }

  function activityValueOf(session, key) {
    const value = finite(detailOf(session)[key]);
    return value === null ? 0 : value;
  }

  function activityFields(type) {
    return SL.CATALOG && typeof SL.CATALOG.fieldsFor === 'function' ? SL.CATALOG.fieldsFor(type) : [];
  }

  function activityText(field, value) {
    if (value == null || value === '') return '—';
    if (field.type === 'number') {
      const n = finite(value);
      if (n === null) return '—';
      return String(+(n.toFixed(2))) + (field.unit ? ' ' + field.unit : '');
    }
    return String(value);
  }

  function keyMetricOf(type, list) {
    if (type === 'strength') {
      const volume = round1(sumBy(list, function (session) {
        return SL.Stats && SL.Stats.volumeOf ? SL.Stats.volumeOf(session) : 0;
      }));
      return {
        label: '总容量',
        value: list.length ? String(Math.round(volume)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '—',
        unit: list.length ? 'kg' : '',
      };
    }
    if (type === 'hike' || type === 'cycle') {
      const distance = round1(sumBy(list, function (session) { return activityValueOf(session, 'distanceKm'); }));
      return { label: '总距离', value: list.length ? distance.toFixed(1) : '—', unit: list.length ? 'km' : '' };
    }
    if (type === 'jump') {
      const total = Math.round(sumBy(list, function (session) { return activityValueOf(session, 'count'); }));
      return { label: '总个数', value: list.length ? String(total) : '—', unit: list.length ? '个' : '' };
    }
    if (type === 'climb') {
      const total = Math.round(sumBy(list, function (session) { return activityValueOf(session, 'routes'); }));
      return { label: '完成线路', value: list.length ? String(total) : '—', unit: list.length ? '条' : '' };
    }
    if (type === 'basketball' || type === 'tennis' || type === 'badminton') {
      const total = Math.round(sumBy(list, function (session) { return activityValueOf(session, 'rounds'); }));
      return { label: '总对局', value: list.length ? String(total) : '—', unit: list.length ? '局' : '' };
    }
    if (type === 'incline' || type === 'run' || type === 'swim') {
      const distance = round1(sumBy(list, distanceOf));
      return {
        label: '总距离',
        value: list.length ? (type === 'swim' ? String(Math.round(distance)) : distance.toFixed(1)) : '—',
        unit: list.length ? (type === 'swim' ? 'm' : 'km') : '',
      };
    }
    const minutes = sumBy(list, function (session) {
      return finite(session.durationMin) || 0;
    });
    return {
      label: '平均每次',
      value: list.length ? String(Math.round(minutes / list.length)) : '—',
      unit: list.length ? '分' : '',
    };
  }

  function summarize(sessions, rangeKind, options) {
    const opts = options || {};
    const stats = SL.Stats;
    const range = stats && stats.rangeOf
      ? stats.rangeOf(rangeKind, { today: opts.today, weekStartsOn: opts.weekStartsOn })
      : { kind: rangeKind, from: null, to: opts.today || '', days: null };
    const list = (Array.isArray(sessions) ? sessions : []).filter(function (session) {
      return stats && stats.inRange ? stats.inRange(session, range) : true;
    });
    const minutes = round1(sumBy(list, function (session) {
      return finite(session.durationMin) || 0;
    }));
    const perf = stats && stats.avgPerf ? stats.avgPerf(list) : null;
    const type = opts.type || (list[0] && list[0].type) || 'strength';
    const key = keyMetricOf(type, list);
    return {
      kind: rangeKind,
      range: range,
      label: RANGE_LABELS[rangeKind] || RANGE_LABELS['30d'],
      sessions: list,
      count: list.length,
      minutes: minutes,
      perf: perf,
      key: key,
    };
  }

  function lifetimeOf(sessions) {
    const list = Array.isArray(sessions) ? sessions : [];
    const minutes = round1(sumBy(list, function (session) {
      return finite(session.durationMin) || 0;
    }));
    return {
      count: list.length,
      minutes: minutes,
      last: list[0] || null,
    };
  }

  /* ---------- 3. 记录摘要与明细（纯函数） ---------- */
  function partNames(detail) {
    const parts = Array.isArray(detail && detail.parts) ? detail.parts : [];
    return parts
      .map(function (part) {
        return PART_LABELS[part] || '';
      })
      .filter(Boolean)
      .join(' + ');
  }

  function customValueText(metric, value) {
    if (value == null || value === '') return '—';
    if (metric && metric.type === 'number') {
      const n = finite(value);
      if (n === null) return '—';
      return String(+n.toFixed(1)) + (metric.unit ? ' ' + metric.unit : '');
    }
    return String(value);
  }

  function recordSummary(session, info) {
    if (!session) return '';
    const d = detailOf(session);
    const buttons = [];

    if (session.type === 'strength') {
      const parts = partNames(d);
      const sets = SL.Stats && SL.Stats.setsOf ? SL.Stats.setsOf(session) : 0;
      const volume = SL.Stats && SL.Stats.volumeOf ? SL.Stats.volumeOf(session) : 0;
      if (parts) buttons.push(parts);
      if (sets) buttons.push(sets + ' 组');
      if (volume > 0) buttons.push(fmt().int(volume) + ' kg');
      if (!buttons.length) buttons.push('力量训练');
    } else if (session.type === 'incline') {
      const distance = finite(d.distance);
      if (distance !== null) buttons.push(numText(distance, 1) + ' km');
      if (finite(d.avgGrade) !== null) buttons.push('坡度 ' + trimNum(d.avgGrade) + '%');
      if (!buttons.length) buttons.push('爬坡');
    } else if (session.type === 'swim') {
      const distance = finite(d.distance);
      if (distance !== null) buttons.push(String(Math.round(distance)) + ' m');
      if (d.stroke) buttons.push(STROKE_LABELS[d.stroke] || d.stroke);
      if (!buttons.length) buttons.push('游泳');
    } else if (session.type === 'run') {
      const distance = finite(d.distance);
      if (distance !== null) buttons.push(numText(distance, 1) + ' km');
      if (finite(d.avgSpeed) !== null) buttons.push(numText(d.avgSpeed, 1) + ' km/h');
      if (!buttons.length) buttons.push('跑步');
    } else if (session.type === 'yoga') {
      if (d.style) buttons.push(YOGA_STYLE_LABELS[d.style] || d.style);
      if (d.course) buttons.push(String(d.course));
      if (!buttons.length) buttons.push('普拉提 · 瑜伽');
    } else if (ACTIVITY_TYPES.indexOf(session.type) >= 0) {
      activityFields(session.type).forEach(function (field) {
        if (buttons.length >= 2) return;
        const value = d[field.key];
        if (value == null || value === '') return;
        buttons.push(activityText(field, value));
      });
      if (!buttons.length) {
        const sport = SL.CATALOG && SL.CATALOG.byId(session.type);
        buttons.push(sport ? sport.short : '运动');
      }
    } else {
      const metrics = info && info.custom && Array.isArray(info.custom.metrics) ? info.custom.metrics : [];
      metrics.forEach(function (metric) {
        if (buttons.length >= 2) return;
        const value = metric && d.values ? d.values[metric.id] : null;
        if (value == null || value === '') return;
        buttons.push((metric.name || '指标') + ' ' + customValueText(metric, value));
      });
      if (!buttons.length) buttons.push('自定义记录');
    }

    return buttons.join(' · ');
  }

  function detailRows(session, info) {
    if (!session) return [];
    const rows = [];
    const d = detailOf(session);
    const push = function (label, value) {
      if (value == null || value === '' || value === '—') return;
      rows.push({ label: label, value: String(value) });
    };

    if (session.type === 'strength') {
      const parts = partNames(d);
      const sets = SL.Stats && SL.Stats.setsOf ? SL.Stats.setsOf(session) : 0;
      const volume = SL.Stats && SL.Stats.volumeOf ? SL.Stats.volumeOf(session) : 0;
      push('部位', parts);
      if (sets) push('组数', sets + ' 组');
      if (volume > 0) push('总容量', fmt().int(volume) + ' kg');
      if (Array.isArray(d.exercises) && d.exercises.length) push('动作', d.exercises.length + ' 个');
    } else if (session.type === 'incline') {
      if (finite(d.distance) !== null) push('距离', numText(d.distance, 1) + ' km');
      if (finite(d.avgGrade) !== null) {
        push('平均坡度', trimNum(d.avgGrade) + '%');
        const distance = finite(d.distance);
        if (distance !== null) push('爬升', Math.round(distance * 1000 * (finite(d.avgGrade) || 0) / 100) + ' m');
      }
      if (finite(d.avgSpeed) !== null) {
        push('平均速度', numText(d.avgSpeed, 1) + ' km/h');
        if (SL.Stats && SL.Stats.paceOf) push('配速', fmt().pace ? fmt().pace(SL.Stats.paceOf(d.avgSpeed)) : '');
      }
    } else if (session.type === 'swim') {
      if (finite(d.distance) !== null) push('距离', String(Math.round(d.distance)) + ' m');
      const pool = finite(d.poolLength) || 25;
      if (finite(d.distance) !== null && pool > 0) push('趟数', String(Math.round(d.distance / pool)) + ' 趟');
      if (d.stroke) push('泳姿', STROKE_LABELS[d.stroke] || d.stroke);
      if (finite(d.avgSwolf) !== null) push('平均 SWOLF', String(Math.round(d.avgSwolf)));
      push('池长', String(pool) + ' m');
    } else if (session.type === 'run') {
      if (finite(d.distance) !== null) push('距离', numText(d.distance, 1) + ' km');
      if (finite(d.avgSpeed) !== null) {
        push('平均速度', numText(d.avgSpeed, 1) + ' km/h');
        if (SL.Stats && SL.Stats.paceOf) push('配速', fmt().pace ? fmt().pace(SL.Stats.paceOf(d.avgSpeed)) : '');
      }
    } else if (session.type === 'yoga') {
      if (d.style) push('方式', YOGA_STYLE_LABELS[d.style] || d.style);
      push('课程', d.course);
    } else if (ACTIVITY_TYPES.indexOf(session.type) >= 0) {
      activityFields(session.type).forEach(function (field) {
        push(field.label, activityText(field, d[field.key]));
      });
    } else {
      const metrics = info && info.custom && Array.isArray(info.custom.metrics) ? info.custom.metrics : [];
      metrics.forEach(function (metric) {
        if (!metric) return;
        const value = d.values ? d.values[metric.id] : null;
        rows.push({ label: metric.name || '指标', value: customValueText(metric, value) });
      });
    }

    push('时长', fmt().dur(session.durationMin));
    if (session.location) push('地点', session.location);
    if (finite(session.calories) !== null) push('热量', fmt().kcal ? fmt().kcal(session.calories) : Math.round(session.calories) + ' kcal');
    if (finite(session.avgHr) !== null) push('平均心率', fmt().hr ? fmt().hr(session.avgHr) : Math.round(session.avgHr) + ' bpm');
    if (finite(session.maxHr) !== null) push('最大心率', fmt().hr ? fmt().hr(session.maxHr) : Math.round(session.maxHr) + ' bpm');
    if (finite(session.mood) !== null && SL.UI && SL.UI.moodEmoji) push('心情', SL.UI.moodEmoji(session.mood));
    if (finite(session.performance) !== null) push('表现', fmt().num(session.performance, 1) + ' / 5');
    return rows;
  }

  function paginate(total, limit) {
    return {
      total: total,
      shown: Math.min(Math.max(0, limit), Math.max(0, total)),
      hasMore: total > limit,
      remaining: Math.max(0, total - limit),
    };
  }

  /* ---------- 4. DOM ---------- */
  let appView = null;

  function safeId(value) {
    return String(value == null ? '' : value).replace(/[^A-Za-z0-9_-]/g, '_');
  }

  function dateLabel(ymdStr, today) {
    const date = SL.UI && SL.UI.parseYmd ? SL.UI.parseYmd(ymdStr) : null;
    if (!date) return String(ymdStr || '日期未知');
    if (SL.Stats && SL.Stats.diffDays) {
      const diff = SL.Stats.diffDays(ymdStr, today);
      if (diff === 0) return '今天';
      if (diff === 1) return '昨天';
    }
    const sameYear = String(today || '').slice(0, 4) === String(date.getFullYear());
    const prefix = sameYear ? '' : date.getFullYear() + ' 年 ';
    return prefix + (date.getMonth() + 1) + ' 月 ' + date.getDate() + ' 日 · 周' + WEEK_CN[date.getDay()];
  }

  function timeLabel(session) {
    const value = session && session.startTime;
    return value && value !== '00:00' ? value : '时间未记';
  }

  function perfBadge(session) {
    const perf = finite(session.performance);
    return perf === null ? '' : '<span class="sport-record__perf">表现 ' + esc(fmt().num(perf, 1)) + '</span>';
  }

  function exerciseHtml(session) {
    if (!session || session.type !== 'strength') return '';
    const d = detailOf(session);
    const exercises = Array.isArray(d.exercises) ? d.exercises : [];
    if (!exercises.length) return '';
    const items = exercises
      .map(function (exercise) {
        const sets = Array.isArray(exercise && exercise.sets) ? exercise.sets : [];
        const setText = sets.length
          ? sets
              .map(function (set) {
                const weight = finite(set && set.weight) || 0;
                const reps = finite(set && set.reps) || 0;
                return (weight > 0 ? fmt().weight ? fmt().weight(weight) : weight + ' kg' : '自重') + ' × ' + reps;
              })
              .join(' / ')
          : '—';
        return (
          '<li class="sport-ex">' +
          '<span class="sport-ex__name">' + esc((exercise && exercise.name) || '未命名动作') + '</span>' +
          '<span class="sport-ex__sets">' + esc(setText) + '</span>' +
          '</li>'
        );
      })
      .join('');
    return '<div class="sport-exlist"><p class="sport-detail__label">动作</p><ul>' + items + '</ul></div>';
  }

  function recordHtml(session, info, open, today) {
    const id = String(session.id || '');
    const detailId = 'sport-detail-' + safeId(id);
    const summary = recordSummary(session, info);
    const rows = detailRows(session, info)
      .map(function (row) {
        return '<div><dt>' + esc(row.label) + '</dt><dd>' + esc(row.value) + '</dd></div>';
      })
      .join('');
    const note = String(session.note || '').trim();
    const editHref = withRef('log.html?id=' + encodeURIComponent(id), info);
    const artKey = session.art || (SL.CATALOG && SL.CATALOG.defaultArt ? SL.CATALOG.defaultArt(info.type, detailOf(session)) : info.art);
    const thumb = artKey && SL.UI && typeof SL.UI.art === 'function'
      ? '<span class="sport-record__art" aria-hidden="true">' + SL.UI.art(artKey, { size: 'sm' }) + '</span>'
      : '';
    return (
      '<li class="sport-record" data-id="' + esc(id) + '" data-open="' + (open ? 'true' : 'false') + '">' +
      '<button class="sport-record__head" type="button" data-action="sport-toggle" aria-expanded="' +
      (open ? 'true' : 'false') + '" aria-controls="' + esc(detailId) + '">' +
      thumb +
      '<span class="sport-record__when"><strong>' + esc(dateLabel(session.date, today)) + '</strong>' +
      '<small>' + esc(timeLabel(session)) + ' · ' + esc(fmt().dur(session.durationMin)) + '</small></span>' +
      '<span class="sport-record__summary">' + esc(summary) + '</span>' +
      perfBadge(session) +
      '<span class="sport-record__chev">' + icon('chevron-right') + '</span>' +
      '</button>' +
      '<div class="sport-record__detail" id="' + esc(detailId) + '"' + (open ? '' : ' hidden') + '>' +
      '<dl class="sport-detail__grid">' + rows + '</dl>' +
      exerciseHtml(session) +
      (note ? '<p class="sport-note"><strong>备注</strong>' + esc(note) + '</p>' : '') +
      '<p class="sport-record__edited">记录于 ' + esc(dateLabel(session.date, today)) + ' ' + esc(timeLabel(session)) + '</p>' +
      '<div class="sport-record__actions">' +
      '<a class="btn btn--ghost btn--sm" href="' + esc(editHref) + '">' + icon('edit') + '编辑</a>' +
      '<button class="btn btn--ghost btn--sm sport-delete" type="button" data-action="sport-delete" data-id="' +
      esc(id) + '">' + icon('trash') + '删除</button>' +
      '</div>' +
      '</div></li>'
    );
  }

  function emptyHtml(info) {
    const title = info.isCustom && info.custom
      ? '还没有「' + info.custom.name + '」的记录'
      : BUILTIN[info.type]
        ? BUILTIN[info.type].emptyTitle
        : '还没有记录';
    const desc = info.isCustom && info.custom
      ? '先记一次，之后这里会放「' + info.custom.name + '」的趋势和每一次细节。'
      : BUILTIN[info.type]
        ? BUILTIN[info.type].emptyDesc
        : '先记一次，这里会慢慢长出趋势和记录。';
    return (
      '<div class="empty">' +
      '<div class="empty__art">' + art(info.art, 'md') + '</div>' +
      '<p class="empty__title">' + esc(title) + '</p>' +
      '<p class="empty__desc">' + esc(desc) + '</p>' +
      '<p class="empty__action"><a class="btn btn--primary btn--sm" href="' + esc(withRef(info.logHref, info)) + '">' +
      icon('plus') + '记第一次</a><a class="btn btn--ghost btn--sm" href="index.html">回看板</a></p>' +
      '</div>'
    );
  }

  /* ---------- 3.5 图表数据（Phase 14 / 15） ---------- */
  function shortDate(date) {
    const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(date || ''));
    if (!m) return String(date || '');
    return parseInt(m[1], 10) + '/' + parseInt(m[2], 10);
  }

  function monthKeyOf(date) {
    return /^\d{4}-\d{2}/.test(String(date || '')) ? String(date).slice(0, 7) : '';
  }

  function monthLabel(key, crossYear) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(key || ''));
    if (!m) return String(key || '');
    return crossYear ? m[1].slice(2) + '/' + parseInt(m[2], 10) : parseInt(m[2], 10) + ' 月';
  }

  function monthKeysOf(from, to) {
    const a = /^(\d{4})-(\d{2})/.exec(String(from || ''));
    const b = /^(\d{4})-(\d{2})/.exec(String(to || ''));
    if (!a || !b) return [];
    let y = parseInt(a[1], 10);
    let m = parseInt(a[2], 10);
    const endY = parseInt(b[1], 10);
    const endM = parseInt(b[2], 10);
    const keys = [];
    let guard = 0;
    while ((y < endY || (y === endY && m <= endM)) && guard < 36) {
      keys.push(y + '-' + (m < 10 ? '0' + m : m));
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
      guard += 1;
    }
    return keys;
  }

  function lineData(list, pick) {
    return list
      .slice()
      .sort(function (a, b) {
        return String(a.date || '').localeCompare(String(b.date || ''));
      })
      .map(function (session) {
        const value = finite(pick(session));
        return value === null ? null : { label: shortDate(session.date), value: value };
      })
      .filter(Boolean);
  }

  /* 力量：按月组数，空月份补 0，折线 / 柱子的 x 轴不会跳月 */
  function monthlySetsData(list, range) {
    const entries = SL.Stats && SL.Stats.monthly ? SL.Stats.monthly(list) : [];
    const byKey = {};
    entries.forEach(function (entry) {
      byKey[entry.key] = entry;
    });
    const dates = list
      .map(function (session) {
        return String(session.date || '');
      })
      .filter(Boolean)
      .sort();
    const from = (range && range.from) || dates[0] || '';
    const to = (range && range.to) || dates[dates.length - 1] || '';
    const keys = monthKeysOf(from, to);
    const source = keys.length ? keys : entries.map(function (entry) { return entry.key; });
    const crossYear = !!from && !!to && from.slice(0, 4) !== to.slice(0, 4);
    return source.map(function (key) {
      return {
        label: monthLabel(key, crossYear),
        value: byKey[key] ? byKey[key].sets : 0,
      };
    });
  }

  function exerciseData(list) {
    const map = {};
    let volumeTotal = 0;
    list.forEach(function (session) {
      const detail = detailOf(session);
      const exercises = Array.isArray(detail.exercises) ? detail.exercises : [];
      exercises.forEach(function (exercise) {
        const name = String((exercise && exercise.name) || '').trim();
        if (!name) return;
        const rows = exercise && Array.isArray(exercise.sets) ? exercise.sets : [];
        let entry = map[name];
        if (!entry) entry = map[name] = { name: name, sets: 0, volume: 0 };
        rows.forEach(function (set) {
          entry.sets += 1;
          const weight = finite(set && set.weight);
          const reps = finite(set && set.reps);
          if (weight !== null && reps !== null && weight > 0 && reps > 0) {
            entry.volume += weight * reps;
            volumeTotal += weight * reps;
          }
        });
      });
    });
    const useSets = volumeTotal <= 0;
    const rows = Object.keys(map)
      .map(function (key) {
        return map[key];
      })
      .sort(function (a, b) {
        const va = useSets ? a.sets : a.volume;
        const vb = useSets ? b.sets : b.volume;
        if (vb !== va) return vb - va;
        return a.name.localeCompare(b.name, 'zh-CN');
      })
      .slice(0, 5)
      .map(function (entry) {
        return { label: entry.name, value: useSets ? entry.sets : Math.round(entry.volume) };
      });
    return { rows: rows, useSets: useSets };
  }

  function performanceData(list) {
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    list.forEach(function (session) {
      const n = Math.round(finite(session.performance) || 0);
      if (counts[n] != null) counts[n] += 1;
    });
    return [1, 2, 3, 4, 5].map(function (n) {
      return { label: n + ' 星', value: counts[n] };
    });
  }

  function customValueOf(session, metricId) {
    const values = detailOf(session).values;
    return values && typeof values === 'object' ? values[metricId] : null;
  }

  function customNumberData(list, metric) {
    return lineData(list, function (session) {
      return customValueOf(session, metric.id);
    });
  }

  function customSelectData(list, metric) {
    const options = Array.isArray(metric.options) ? metric.options : [];
    const counts = {};
    options.forEach(function (option) {
      counts[option] = 0;
    });
    list.forEach(function (session) {
      const value = String(customValueOf(session, metric.id) == null ? '' : customValueOf(session, metric.id));
      if (value && counts[value] != null) counts[value] += 1;
    });
    return options
      .map(function (option, index) {
        return {
          label: option,
          value: counts[option],
          color: SL.Charts && SL.Charts.colorAt ? SL.Charts.colorAt(index) : null,
        };
      })
      .filter(function (item) {
        return item.value > 0;
      });
  }

  /* 纯函数：给自测和页面共用，返回图表的 kind / data / options，不碰 DOM */
  function monthlyDistanceData(list, range, unit) {
    const byKey = {};
    list.forEach(function (session) {
      const key = monthKeyOf(session.date);
      if (!key) return;
      byKey[key] = (byKey[key] || 0) + distanceOf(session);
    });
    let keys = monthKeysOf(range && range.from, range && range.to);
    if (!keys.length) keys = Object.keys(byKey).sort();
    const from = range && range.from ? range.from : '';
    const to = range && range.to ? range.to : '';
    const crossYear = !!from && !!to && from.slice(0, 4) !== to.slice(0, 4);
    return keys.map(function (key) {
      const value = byKey[key] || 0;
      return {
        label: monthLabel(key, crossYear),
        value: unit === 'm' ? Math.round(value) : round1(value),
      };
    });
  }

  function strokeData(list) {
    const counts = {};
    list.forEach(function (session) {
      const stroke = detailOf(session).stroke;
      if (!stroke) return;
      counts[stroke] = (counts[stroke] || 0) + 1;
    });
    return Object.keys(counts).map(function (key, index) {
      return {
        label: STROKE_LABELS[key] || key,
        value: counts[key],
        color: SL.Charts && SL.Charts.colorAt ? SL.Charts.colorAt(index + 1) : null,
      };
    });
  }

  function yogaStyleData(list) {
    const counts = {};
    list.forEach(function (session) {
      const style = detailOf(session).style;
      if (!style) return;
      counts[style] = (counts[style] || 0) + 1;
    });
    return Object.keys(counts).map(function (key, index) {
      return {
        label: YOGA_STYLE_LABELS[key] || key,
        value: counts[key],
        color: SL.Charts && SL.Charts.colorAt ? SL.Charts.colorAt(index + 5) : null,
      };
    });
  }

  function cumulativeDistanceData(list) {
    let total = 0;
    return list
      .slice()
      .sort(function (a, b) {
        return String(a.date || '').localeCompare(String(b.date || ''));
      })
      .map(function (session) {
      total = round1(total + distanceOf(session));
      return { label: shortDate(session.date), value: total };
    });
  }

  function customMetricsOf(info) {
    return info && info.custom && Array.isArray(info.custom.metrics) ? info.custom.metrics : [];
  }

  function latestTextSpec(list, metrics) {
    if (!list.length) return null;
    const rows = [];
    metrics.forEach(function (metric) {
      if (!metric || metric.type !== 'text') return;
      for (let i = 0; i < list.length; i += 1) {
        const value = customValueOf(list[i], metric.id);
        if (value == null || value === '') continue;
        rows.push({
          label: metric.name || '文字指标',
          value: String(value),
          date: shortDate(list[i].date),
        });
        break;
      }
    });
    if (!rows.length) return null;
    return {
      key: 'latest-text',
      kind: 'latest',
      title: '最近一次填写',
      hint: '每个文字指标最近一次有值的那条记录。',
      span: 'half',
      rows: rows,
    };
  }

  /* 半宽卡总数是奇数时，最后一张拉通，避免右侧留下一条空洞 */
  function balanceSpecs(specs) {
    const columns = specs.reduce(function (total, spec) {
      return total + (spec.span === 'full' ? 2 : 1);
    }, 0);
    if (columns % 2 === 1) {
      const last = specs[specs.length - 1];
      if (last && last.span !== 'full') last.span = 'full';
    }
    return specs;
  }

  /* 纯函数：给自测和页面共用，返回图表的 kind / data / options，不碰 DOM */
  function buildCharts(info, sessions, range, options) {
    const list = Array.isArray(sessions) ? sessions : [];
    const opts = options || {};
    const color = info && info.color ? info.color : 'var(--gold)';
    const specs = [];
    if (!info || info.missing || !list.length) return specs;

    function push(spec) {
      specs.push(spec);
      return spec;
    }

    if (info.type === 'strength') {
      push({
        key: 'volume',
        kind: 'line',
        title: '容量趋势',
        hint: '每次训练的总容量（重量 × 次数），单位 kg。',
        span: 'full',
        data: lineData(list, function (session) {
          return SL.Stats.volumeOf(session);
        }),
        options: { height: 240, color: color, suffix: ' kg', aria: '力量训练每次总容量趋势' },
      });
      push({
        key: 'monthly-sets',
        kind: 'columns',
        title: '每月组数',
        hint: '按自然月统计，空月份补 0。',
        span: 'half',
        data: monthlySetsData(list, range),
        options: { height: 190, color: color, suffix: ' 组', aria: '力量训练每月组数' },
      });
      const parts = SL.Stats && SL.Stats.byPart ? SL.Stats.byPart(list) : {};
      push({
        key: 'parts',
        kind: 'bars',
        title: '部位分布',
        hint: '按组数排；一次练多个部位会分别计入。',
        span: 'half',
        data: Object.keys(parts)
          .map(function (key) {
            return parts[key];
          })
          .sort(function (a, b) {
            return b.sets - a.sets;
          })
          .map(function (entry) {
            return { label: PART_LABELS[entry.part] || entry.part, value: entry.sets };
          }),
        options: { color: color, suffix: ' 组', aria: '力量训练部位组数分布' },
      });
      const exercise = exerciseData(list);
      push({
        key: 'exercises',
        kind: 'bars',
        title: '动作 Top 5',
        hint: exercise.useSets ? '按组数排；自重动作没有容量，所以用组数。' : '按总容量排，单位 kg。',
        span: 'full',
        data: exercise.rows,
        options: { color: color, suffix: exercise.useSets ? ' 组' : ' kg', aria: '力量训练动作前五名' },
      });
      push({
        key: 'performance',
        kind: 'bars',
        title: '表现分布',
        hint: '每次训练结束时的主观表现，1–5 星。',
        span: 'half',
        data: performanceData(list),
        options: { color: color, suffix: ' 次', aria: '力量训练表现星级分布' },
      });
      push({
        key: 'performance-trend',
        kind: 'line',
        title: '平均表现趋势',
        hint: '每次训练各部位表现的平均值，1–5 星。',
        span: 'half',
        data: lineData(list, function (session) {
          return SL.Stats.avgPerf(session);
        }),
        options: { height: 190, color: color, aria: '力量训练平均表现趋势' },
      });
      return balanceSpecs(specs);
    }

    if (info.type === 'incline') {
      const metric = ['grade', 'speed', 'distance'].indexOf(opts.metric) >= 0 ? opts.metric : 'grade';
      const dict = {
        grade: { title: '坡度趋势', hint: '每次训练的平均坡度（%），越高越陡。', pick: function (s) { return detailOf(s).avgGrade; }, suffix: '%' },
        speed: { title: '速度趋势', hint: '每次训练的平均速度（km/h）。', pick: function (s) { return detailOf(s).avgSpeed; }, suffix: ' km/h' },
        distance: { title: '距离趋势', hint: '每次爬坡的距离（km）。', pick: function (s) { return detailOf(s).distance; }, suffix: ' km' },
      }[metric];
      push({
        key: 'metric',
        kind: 'line',
        title: dict.title,
        hint: dict.hint,
        span: 'full',
        metric: metric,
        data: lineData(list, dict.pick),
        options: { height: 240, color: color, suffix: dict.suffix, aria: dict.title },
      });
      push({
        key: 'monthly-distance',
        kind: 'columns',
        title: '每月距离',
        hint: '按自然月累计爬坡距离。',
        span: 'full',
        data: monthlyDistanceData(list, range, 'km'),
        options: { height: 190, color: color, suffix: ' km', aria: '每月爬坡距离' },
      });
      return balanceSpecs(specs);
    }

    if (info.type === 'swim') {
      push({
        key: 'swolf',
        kind: 'line',
        title: 'SWOLF 趋势',
        hint: 'SWOLF 越低越好；没有填 SWOLF 的记录不会画点。',
        span: 'full',
        data: lineData(list, function (session) {
          return detailOf(session).avgSwolf;
        }),
        options: { height: 240, color: color, aria: '游泳 SWOLF 趋势，越低越好' },
      });
      const strokes = strokeData(list);
      if (strokes.length) {
        push({
          key: 'stroke',
          kind: 'donut',
          title: '泳姿占比',
          hint: '按有泳姿的记录统计，合计 100%。',
          span: 'half',
          data: strokes,
          options: { height: 210, totalLabel: '次数', format: function (value) { return Math.round(value) + ' 次'; }, aria: '游泳泳姿占比' },
        });
      }
      push({
        key: 'monthly-distance',
        kind: 'columns',
        title: '每月距离',
        hint: '按自然月累计游泳距离。',
        span: strokes.length ? 'half' : 'full',
        data: monthlyDistanceData(list, range, 'm'),
        options: { height: 190, color: color, suffix: ' m', aria: '每月游泳距离' },
      });
      return balanceSpecs(specs);
    }

    if (info.type === 'run') {
      push({
        key: 'distance',
        kind: 'line',
        title: '距离趋势',
        hint: '每次跑步的距离（km）。',
        span: 'full',
        data: lineData(list, function (session) {
          return detailOf(session).distance;
        }),
        options: { height: 240, color: color, suffix: ' km', aria: '跑步距离趋势' },
      });
      push({
        key: 'pace',
        kind: 'line',
        title: '配速趋势',
        hint: '配速越低越快；没有速度的记录不会画点。',
        span: 'half',
        data: lineData(list, function (session) {
          return SL.Stats.paceOf(detailOf(session).avgSpeed);
        }),
        options: {
          height: 200,
          color: color,
          aria: '跑步配速趋势',
          format: function (value) {
            return fmt().pace ? fmt().pace(value) : String(round1(value));
          },
        },
      });
      push({
        key: 'cumulative',
        kind: 'line',
        title: '累计里程',
        hint: '从这个区间的第一条记录开始累计。',
        span: 'half',
        data: cumulativeDistanceData(list),
        options: { height: 200, color: color, suffix: ' km', aria: '跑步累计里程' },
      });
      return balanceSpecs(specs);
    }

    if (info.type === 'yoga') {
      push({
        key: 'duration',
        kind: 'line',
        title: '时长趋势',
        hint: '每次普拉提 / 瑜伽的练习时长。',
        span: 'full',
        data: lineData(list, function (session) {
          return finite(session.durationMin);
        }),
        options: { height: 240, color: color, suffix: ' 分', aria: '普拉提瑜伽时长趋势' },
      });
      const styles = yogaStyleData(list);
      if (styles.length) {
        push({
          key: 'style',
          kind: 'donut',
          title: '垫上 / 器械',
          hint: '按有上课形式的记录统计。',
          span: 'full',
          data: styles,
          options: { height: 200, totalLabel: '次数', format: function (value) { return Math.round(value) + ' 次'; }, aria: '普拉提瑜伽垫上器械占比' },
        });
      }
      return balanceSpecs(specs);
    }

    if (ACTIVITY_TYPES.indexOf(info.type) >= 0) {
      push({
        key: 'duration',
        kind: 'line',
        title: '时长趋势',
        hint: '每次' + info.label + '的时长。',
        span: 'full',
        data: lineData(list, function (session) { return finite(session.durationMin); }),
        options: { height: 240, color: color, suffix: ' 分', aria: info.label + '时长趋势' },
      });
      const numeric = activityFields(info.type).filter(function (field) {
        return field.type === 'number';
      });
      numeric.forEach(function (field) {
        const hasValue = list.some(function (session) {
          return finite(detailOf(session)[field.key]) !== null;
        });
        if (!hasValue) return;
        push({
          key: 'metric-' + field.key,
          kind: 'line',
          title: field.label + '趋势',
          hint: '每次' + info.label + '的' + field.label + '（' + (field.unit || '数值') + '）。',
          span: 'half',
          data: lineData(list, function (session) { return finite(detailOf(session)[field.key]); }),
          options: { height: 190, color: color, suffix: field.unit ? ' ' + field.unit : '', aria: info.label + field.label + '趋势' },
        });
      });
      push({
        key: 'performance',
        kind: 'bars',
        title: '表现分布',
        hint: '每次结束时的主观表现，1–5 星。',
        span: 'half',
        data: performanceData(list),
        options: { color: color, suffix: ' 次', aria: info.label + '表现分布' },
      });
      return balanceSpecs(specs);
    }

    if (info.type === 'custom') {
      const metrics = customMetricsOf(info);
      let numeric = 0;
      metrics.forEach(function (metric) {
        if (metric && metric.type === 'select') return;
        if (metric && metric.type === 'text') return;
        const data = customNumberData(list, metric);
        if (!data.length) return;
        numeric += 1;
        push({
          key: 'metric-' + metric.id,
          kind: 'line',
          title: metric.name || '数值指标',
          hint: (metric.unit ? '单位 ' + metric.unit + '，' : '') + '每次记录的值。',
          span: 'half',
          data: data,
          options: { height: 190, color: color, suffix: metric.unit ? ' ' + metric.unit : '', aria: (metric.name || '自定义指标') + '趋势' },
        });
      });
      const selects = metrics.filter(function (metric) {
        return metric && metric.type === 'select';
      });
      selects.forEach(function (metric) {
        const data = customSelectData(list, metric);
        if (!data.length) return;
        push({
          key: 'select-' + metric.id,
          kind: 'donut',
          title: (metric.name || '选项') + '占比',
          hint: '按有该项选项的记录统计。',
          span: 'half',
          data: data,
          options: { height: 200, totalLabel: '次数', format: function (value) { return Math.round(value) + ' 次'; }, aria: (metric.name || '选项') + '分布' },
        });
      });
      const latest = latestTextSpec(list, metrics);
      if (latest) push(latest);
      return balanceSpecs(specs);
    }

    return balanceSpecs(specs);
  }

  function chartCopy(info, rangeLabel) {
    const base = info.isCustom && info.custom
      ? '「' + info.custom.name + '」的每个指标趋势和选项分布会放在这里。'
      : BUILTIN[info.type]
        ? '「' + BUILTIN[info.type].label + '」的' + BUILTIN[info.type].chart
        : '趋势和分布会放在这里。';
    return base + '图表在 Phase 14 / 15 接入。' + rangeLabel + '先看上面的数字。';
  }

  function kpiHtml(stat) {
    const duration = durationParts(stat.minutes);
    const perf = stat.perf === null ? { value: '—', unit: '' } : { value: fmt().num(stat.perf, 1), unit: '/ 5' };
    return [
      { label: '次数', value: String(stat.count), unit: '次' },
      { label: '时长', value: duration.value, unit: duration.unit },
      { label: stat.key.label, value: stat.key.value, unit: stat.key.unit },
      { label: '平均表现', value: perf.value, unit: perf.unit },
    ]
      .map(function (item) {
        return (
          '<div class="sport-kpi"><p class="sport-kpi__label">' + esc(item.label) + '</p>' +
          '<p class="sport-kpi__value">' + esc(item.value) +
          (item.unit ? '<span class="sport-kpi__unit">' + esc(item.unit) + '</span>' : '') +
          '</p></div>'
        );
      })
      .join('');
  }

  function chartCardHtml(spec, activeMetric) {
    const full = spec.span === 'full' ? ' sport-chart-card--full' : '';
    let tools = '';
    if (spec.metric) {
      tools =
        '<div class="seg seg--sm sport-chart-card__switch" role="group" aria-label="切换指标">' +
        [
          { key: 'grade', label: '坡度' },
          { key: 'speed', label: '速度' },
          { key: 'distance', label: '距离' },
        ]
          .map(function (item) {
            const active = item.key === (activeMetric || 'grade');
            return '<button class="seg__btn" type="button" data-action="sport-metric" data-metric="' + item.key +
              '" aria-pressed="' + (active ? 'true' : 'false') + '">' + item.label + '</button>';
          })
          .join('') +
        '</div>';
    }
    return (
      '<figure class="sport-chart-card' + full + '" data-chart-card="' + esc(spec.key) + '">' +
      '<figcaption class="sport-chart-card__head"><div class="sport-chart-card__copy">' +
      '<h3 class="sport-chart-card__title">' + esc(spec.title) + '</h3>' +
      '<p class="sport-chart-card__hint">' + esc(spec.hint || '') + '</p></div>' + tools + '</figcaption>' +
      '<div class="sport-chart-card__body" data-chart-body="' + esc(spec.key) + '"></div>' +
      '</figure>'
    );
  }

  function latestHtml(spec) {
    return (
      '<dl class="sport-latest">' +
      spec.rows
        .map(function (row) {
          return '<div class="sport-latest__row"><dt>' + esc(row.label) + (row.date ? '<small>' + esc(row.date) + '</small>' : '') + '</dt><dd>' + esc(row.value) + '</dd></div>';
        })
        .join('') +
      '</dl>'
    );
  }

  function mount(root, options) {
    const host = typeof root === 'string' ? q(root) : root;
    if (!host) return null;
    const opts = options || {};
    const search = opts.search != null
      ? opts.search
      : window.location && window.location.search
        ? window.location.search
        : '';
    const query = parseQuery(search);
    const today = opts.today || (SL.UI && SL.UI.todayYmd ? SL.UI.todayYmd() : '');
    let doc = opts.doc;
    if (!doc) {
      try {
        doc = SL.Store && SL.Store.read ? SL.Store.read() : null;
      } catch (err) {
        doc = null;
      }
    }
    const info = resolveType(query.typeRaw, query.id, doc || {});
    const state = {
      rawType: query.typeRaw,
      rawId: query.id,
      range: query.range,
      doc: doc || {},
      info: info,
      sessions: [],
      today: today,
      weekStartsOn: opts.weekStartsOn != null
        ? opts.weekStartsOn
        : (doc && doc.settings && doc.settings.weekStartsOn) || 1,
      limit: opts.limit || PAGE_SIZE,
      expanded: {},
      pendingDelete: null,
      deleteTrigger: null,
      chartMetric: 'grade',
      chartHandles: [],
      chartSpecs: [],
      emptyDemo: query.empty || opts.empty === true,
      dialog: opts.dialog || document.getElementById('sport-delete-dialog'),
    };

    function readDoc() {
      try {
        return SL.Store && SL.Store.read ? SL.Store.read() : state.doc;
      } catch (err) {
        return state.doc;
      }
    }

    function collect() {
      if (state.emptyDemo) return [];
      state.sessions = filterSessions(
        state.doc && Array.isArray(state.doc.sessions) ? state.doc.sessions : [],
        state.info,
        { today: state.today }
      );
      return state.sessions;
    }

    function renderHead() {
      const view = state.info;
      const lifetime = lifetimeOf(state.sessions);
      const total = view.missing
        ? '—'
        : lifetime.count
          ? lifetime.count + ' 次 · ' + fmt().dur(lifetime.minutes)
          : '还没有记录';
      const last = view.missing
        ? '—'
        : lifetime.last
          ? dateLabel(lifetime.last.date, state.today) + ' · ' + fmt().dur(lifetime.last.durationMin)
          : '—';

      text(q('[data-sport-kind]', host), view.isCustom ? '自定义' : '专属页');
      text(q('[data-sport-title]', host), view.missing ? '这个自定义运动不在了' : view.label);
      text(
        q('[data-sport-sub]', host),
        view.missing
          ? '可能被删除了。去设置里看看还有哪些自定义运动，或者回看板换一项。'
          : view.isCustom
            ? '这是「' + view.label + '」的专属页：上面看数字，下面看每一次记录。'
            : '把每一次' + view.label + '记下来：上面看变化，下面看细节。'
      );
      text(q('[data-sport-total]', host), total);
      text(q('[data-sport-last]', host), last);

      const mark = q('[data-sport-mark]', host);
      if (mark) {
        mark.style.setProperty('--dot', view.color);
        const artKey = view.missing ? 'magic' : view.art;
        if (!view.missing && artKey && SL.UI && typeof SL.UI.art === 'function') {
          mark.innerHTML = SL.UI.art(artKey, { size: 'md' });
        } else {
          mark.innerHTML = icon(view.missing ? 'sparkle' : view.icon);
        }
      }

      const log = q('[data-sport-log]', host);
      if (log) {
        log.hidden = view.missing;
        if (!view.missing) log.href = withRef(view.logHref, view);
      }
      text(q('[data-sport-log-label]', host), '记一次');

      const archived = q('[data-sport-archived]', host);
      if (archived) archived.hidden = !view.archived;

      const trend = q('[data-sport-trend]', host);
      const history = q('[data-sport-history]', host);
      const missing = q('[data-sport-missing]', host);
      if (trend) trend.hidden = view.missing;
      if (history) history.hidden = view.missing;
      if (missing) missing.hidden = !view.missing;

      if (view.missing) {
        document.title = '运动专属页 · 星练 Starlog';
      } else {
        document.title = view.label + ' · 星练 Starlog';
      }
    }

    function renderRange() {
      const stat = summarize(state.sessions, state.range, {
        today: state.today,
        weekStartsOn: state.weekStartsOn,
        type: state.info.type,
      });
      qa('[data-action="sport-range"]', host).forEach(function (button) {
        const active = button.getAttribute('data-range') === state.range;
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      const summary = q('[data-sport-summary]', host);
      if (summary) {
        if (!stat.count) {
          summary.textContent = stat.label + '还没有记录。';
        } else {
          const tail = stat.perf === null ? '' : '，平均表现 ' + fmt().num(stat.perf, 1);
          summary.textContent =
            stat.label + (state.info.isCustom ? '记了 ' : '练了 ') + stat.count + ' 次，一共 ' +
            fmt().dur(stat.minutes) + tail + '。';
        }
      }
      const badge = q('[data-sport-range-badge]', host);
      if (badge) badge.textContent = stat.label;
      const kpis = q('[data-sport-kpis]', host);
      if (kpis) kpis.innerHTML = kpiHtml(stat);
      renderCharts(stat);
    }

    function destroyCharts() {
      state.chartHandles.forEach(function (handle) {
        if (handle && handle.destroy) handle.destroy();
      });
      state.chartHandles = [];
    }

    function renderCharts(stat) {
      const container = q('[data-sport-charts]', host);
      if (!container) return;
      destroyCharts();
      const specs = buildCharts(state.info, stat.sessions, stat.range, { metric: state.chartMetric });
      state.chartSpecs = specs;
      if (!specs.length) {
        container.innerHTML =
          '<p class="sport-charts__empty">' +
          (state.info.isCustom
            ? '这个自定义运动还没有可画的数值或选项指标。去设置里给「' + esc(state.info.label) + '」加一两个指标？'
            : '这个区间还没有足够的记录，图表会随着记录慢慢长出来。') +
          '</p>';
        return;
      }
      container.innerHTML = specs
        .map(function (spec) {
          return chartCardHtml(spec, state.chartMetric);
        })
        .join('');
      specs.forEach(function (spec) {
        const body = q('[data-chart-body="' + spec.key + '"]', container);
        if (!body) return;
        if (spec.kind === 'latest') {
          body.innerHTML = latestHtml(spec);
          return;
        }
        if (!spec.data || !spec.data.length) {
          body.innerHTML = '<p class="sport-chart-card__empty">这个区间还没有可画的点。</p>';
          return;
        }
        if (SL.Charts && typeof SL.Charts[spec.kind] === 'function') {
          state.chartHandles.push(SL.Charts[spec.kind](body, Object.assign({}, spec.options, { data: spec.data })));
        }
      });
    }

    function renderList() {
      const all = state.sessions;
      const page = paginate(all.length, state.limit);
      const list = q('[data-sport-list]', host);
      if (list) {
        list.innerHTML = all
          .slice(0, page.shown)
          .map(function (session) {
            return recordHtml(session, state.info, !!state.expanded[session.id], state.today);
          })
          .join('');
      }
      const count = q('[data-sport-count]', host);
      if (count) {
        count.textContent = all.length ? '共 ' + all.length + ' 次 · 按时间倒序' : '按时间倒序';
      }
      const more = q('[data-sport-more]', host);
      if (more) {
        more.hidden = !page.hasMore;
        const hint = q('[data-sport-more-hint]', host);
        if (hint) hint.textContent = '已显示 ' + page.shown + ' / ' + page.total + ' 次';
      }
      const empty = q('[data-sport-list-empty]', host);
      if (empty) {
        empty.hidden = all.length > 0 || state.info.missing;
        if (!empty.hidden) empty.innerHTML = emptyHtml(state.info);
      }
    }

    function renderAll() {
      renderHead();
      if (!state.info.missing) {
        /* 一条记录都没有时，上面那排 0 和空图表不如把空状态提前 */
        const trend = q('[data-sport-trend]', host);
        if (trend) trend.hidden = state.sessions.length === 0;
        renderRange();
        renderList();
      }
    }

    function refresh() {
      state.doc = readDoc() || state.doc;
      state.info = resolveType(state.rawType, state.rawId, state.doc);
      state.weekStartsOn =
        state.doc && state.doc.settings && state.doc.settings.weekStartsOn != null
          ? state.doc.settings.weekStartsOn
          : state.weekStartsOn;
      collect();
      renderAll();
    }

    function openDelete(id, trigger) {
      const session = state.sessions.filter(function (item) {
        return item.id === id;
      })[0];
      if (!session) return;
      state.pendingDelete = id;
      state.deleteTrigger = trigger || null;
      const desc = q('[data-sport-delete-desc]', state.dialog);
      if (desc) {
        desc.textContent =
          dateLabel(session.date, state.today) + ' · ' + recordSummary(session, state.info) +
          '。删除后不能恢复，首页统计也会同步更新。';
      }
      if (SL.UI && SL.UI.openDialog) SL.UI.openDialog(state.dialog);
      else if (state.dialog) state.dialog.setAttribute('open', '');
    }

    function closeDelete() {
      state.pendingDelete = null;
      if (SL.UI && SL.UI.closeDialog) SL.UI.closeDialog(state.dialog);
      else if (state.dialog) state.dialog.removeAttribute('open');
    }

    function confirmDelete() {
      const id = state.pendingDelete;
      if (!id) return;
      /* 确认删除后这一行会被重绘掉，不要把焦点还给已经不存在的按钮 */
      state.deleteTrigger = null;
      let removed = false;
      let removedSession = null;
      try {
        if (SL.Store && SL.Store.getSession) removedSession = SL.Store.getSession(id);
        removed = SL.Store && SL.Store.removeSession ? SL.Store.removeSession(id) : false;
        if (removed && removedSession && SL.Photos && typeof SL.Photos.removeMany === 'function') {
          try { SL.Photos.removeMany(removedSession.photoIds || []); } catch (photoErr) { /* 记录已删，照片清理失败不阻断 */ }
        }
      } catch (err) {
        if (SL.UI && SL.UI.toast) SL.UI.toast('删除失败，请稍后再试', { tone: 'danger' });
        closeDelete();
        return;
      }
      closeDelete();
      if (!removed) {
        if (SL.UI && SL.UI.toast) SL.UI.toast('这条记录已经不在了', { tone: 'warn' });
        refresh();
        return;
      }
      delete state.expanded[id];
      if (SL.UI && SL.UI.toast) SL.UI.toast('记录已删除');
      refresh();
    }

    function onClick(event) {
      const target = event.target;
      if (!target || !target.closest) return;
      const metricButton = target.closest('[data-action="sport-metric"]');
      if (metricButton && host.contains(metricButton)) {
        state.chartMetric = metricButton.getAttribute('data-metric') || 'grade';
        renderRange();
        return;
      }
      const rangeButton = target.closest('[data-action="sport-range"]');
      if (rangeButton && host.contains(rangeButton)) {
        state.range = rangeButton.getAttribute('data-range') || '30d';
        renderRange();
        return;
      }
      const toggle = target.closest('[data-action="sport-toggle"]');
      if (toggle && host.contains(toggle)) {
        const item = toggle.closest('.sport-record');
        if (!item) return;
        const id = item.getAttribute('data-id') || '';
        const open = item.getAttribute('data-open') !== 'true';
        item.setAttribute('data-open', open ? 'true' : 'false');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        const detail = q('.sport-record__detail', item);
        if (detail) detail.hidden = !open;
        if (open) state.expanded[id] = true;
        else delete state.expanded[id];
        return;
      }
      const more = target.closest('[data-action="sport-more"]');
      if (more && host.contains(more)) {
        const before = qa('.sport-record', host).length;
        state.limit += PAGE_SIZE;
        renderList();
        const records = qa('.sport-record', host);
        const next = records[before];
        const focusTarget = next ? q('.sport-record__head', next) : q('[data-action="sport-more"]', host);
        if (focusTarget) focusTarget.focus();
        return;
      }
      const remove = target.closest('[data-action="sport-delete"]');
      if (remove && host.contains(remove)) openDelete(remove.getAttribute('data-id') || '', remove);
    }

    /* 确认框在 <main> 外面，单独接一次点击；不能只靠 host 上的委托 */
    function onDialogClick(event) {
      const target = event.target;
      if (!target || !target.closest) return;
      if (target.closest('[data-action="sport-delete-confirm"]')) {
        confirmDelete();
        return;
      }
      if (target.closest('[data-action="sport-delete-cancel"]')) closeDelete();
    }

    function onDialogClose() {
      const trigger = state.deleteTrigger;
      state.pendingDelete = null;
      state.deleteTrigger = null;
      if (trigger && document.body.contains(trigger)) trigger.focus();
    }

    host.addEventListener('click', onClick);
    if (state.dialog) {
      state.dialog.addEventListener('click', onDialogClick);
      state.dialog.addEventListener('close', onDialogClose);
    }

    collect();
    renderAll();

    const view = {
      version: VERSION,
      root: host,
      state: state,
      refresh: refresh,
      render: renderAll,
      setRange: function (range) {
        if (!RANGE_LABELS[range]) return;
        state.range = range;
        renderRange();
      },
      destroy: function () {
        destroyCharts();
        host.removeEventListener('click', onClick);
        if (state.dialog) {
          state.dialog.removeEventListener('click', onDialogClick);
          state.dialog.removeEventListener('close', onDialogClose);
        }
      },
    };
    return view;
  }

  /* ---------- 5. 页面启动 ---------- */
  function init() {
    if (!document.body || document.body.getAttribute('data-page') !== 'sport') return null;
    if (!SL.Store || !SL.UI) return null;
    if (appView) return appView;

    const root = q('[data-sport-root]') || q('main');
    if (!root) return null;

    const query = parseQuery(window.location && window.location.search);
    let doc = null;
    try {
      if (SL.Seed && SL.Seed.ensure && !query.empty) SL.Seed.ensure();
      doc = SL.Store.read();
    } catch (err) {
      if (window.console) console.warn('[starlog] 运动页读取数据失败:', err);
      doc = { settings: {}, customTypes: [], sessions: [] };
    }

    appView = mount(root, { doc: doc, search: window.location.search });
    if (SL.Store.onExternalChange) {
      SL.Store.onExternalChange(function () {
        if (appView) appView.refresh();
        if (SL.UI) SL.UI.toast('另一个标签页更新了数据');
      });
    }
    return appView;
  }

  SL.Sport = {
    version: VERSION,
    PAGE_SIZE: PAGE_SIZE,
    RANGES: RANGES,
    init: init,
    mount: mount,
    parseQuery: parseQuery,
    resolveType: resolveType,
    filterSessions: filterSessions,
    summarize: summarize,
    lifetimeOf: lifetimeOf,
    recordSummary: recordSummary,
    detailRows: detailRows,
    customValueText: customValueText,
    paginate: paginate,
    dateLabel: dateLabel,
    chartCopy: chartCopy,
    buildCharts: buildCharts,
    monthlySetsData: monthlySetsData,
    exerciseData: exerciseData,
    performanceData: performanceData,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
