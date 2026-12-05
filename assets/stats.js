/* ==========================================================================
   星练 Starlog · 统计聚合（SL.Stats）
   负责：把一堆记录变成可信的周期数字——区间、按类型 / 部位 / 月份聚合、
         连续周、容量、组数、配速、平均表现、部位最近训练
   被谁用：page-*.js（Phase 8 起开始接）、_selftest.html 与 sgcheck.html 的 B 段自测

   输入：
     sessions            store.js 里那种记录对象数组（date / type / durationMin / performance / detail）
     options（可选）      { today: 'YYYY-MM-DD', weekStartsOn: 0|1 }
                          today 默认本地今天，测试靠它钉死「今天」；
                          weekStartsOn 默认 1（周一），来自 settings。

   输出：
     rangeOf(kind)       { kind, from, to, days }；all 的 from 是 null、days 是 null
     byType(sessions)    { key: { key, type, customTypeId, sessions, minutes, calories,
                                  sets, volume, avgPerf, lastAt } }（key = type 或 custom:<id>）
     byPart(sessions)    { part: { part, sessions, sets, volume, lastAt } }（只算力量）
     monthly(sessions)   [ { key, unit, sessions, minutes, calories, sets, volume } ] 按时间升序
     streakWeeks         number
     lastTrainedOf       number | null（距今天数）
     paceOf              number | null
     avgPerf             number | null（保留 1 位小数）

   两条约定：
     1. 没有记录 → null（别把「没数据」渲染成「0 分」）；计数类 → 0。
     2. 任何输出都不出现 NaN / Infinity：avgSpeed <= 0 时配速是 null（tech-stack 第 5 节）。
     数字一律四舍五入到 1 位小数（容量可能有 12.5kg × 8 这种小数）。

   这一层是纯函数：不碰 DOM、不读存储、不改入参。
   日期一律走本地日期分量（new Date(y, m-1, d) + getFullYear/getMonth/getDate），
   禁止 toISOString（会给 UTC 偏移，跨时区跨年都会错一天）。
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const STATS_VERSION = '0.1.0';
  const DEFAULT_WEEK_START = 1;
  const RANGES = ['30d', '12w', 'ytd', 'all'];

  /* ---------- 1. 日期小工具（本地分量，不用 UTC 字符串） ---------- */
  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function ymd(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function parseYmd(value) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value == null ? '' : value).trim());
    if (!m) return null;
    const y = +m[1];
    const mo = +m[2];
    const d = +m[3];
    const date = new Date(y, mo - 1, d);
    if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
    return date;
  }

  function normalizeDate(value) {
    const date = parseYmd(value);
    return date ? ymd(date) : null;
  }

  function todayYmd() {
    return ymd(new Date());
  }

  /* 加减天数用本地年月日分量重建 Date，跨月 / 跨年 / 闰年都由 Date 自己处理 */
  function addDays(dateStr, days) {
    const date = parseYmd(dateStr);
    if (!date) return null;
    return ymd(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
  }

  /* 天数差：两个日期都先拆成本地分量，再用 Date.UTC 做纯日历差，DST 不影响 */
  function diffDays(from, to) {
    const a = parseYmd(from);
    const b = parseYmd(to);
    if (!a || !b) return null;
    const aUtc = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const bUtc = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((bUtc - aUtc) / 86400000);
  }

  /* weekStartsOn：0 = 周日起始，1 = 周一起始（默认） */
  function weekStart(value, weekStartsOn) {
    const date = parseYmd(value);
    if (!date) return null;
    const first = weekStartsOn === 0 ? 0 : DEFAULT_WEEK_START;
    const offset = (date.getDay() - first + 7) % 7;
    return ymd(new Date(date.getFullYear(), date.getMonth(), date.getDate() - offset));
  }

  function optionsOf(options) {
    const opts = options || {};
    return {
      today: normalizeDate(opts.today) || todayYmd(),
      weekStartsOn: opts.weekStartsOn === 0 ? 0 : DEFAULT_WEEK_START,
    };
  }

  function finiteNumber(value) {
    const n = typeof value === 'number' ? value : parseFloat(value);
    return isFinite(n) ? n : null;
  }

  function asList(sessions) {
    return Array.isArray(sessions) ? sessions : [];
  }

  function round1(value) {
    return Math.round(value * 10) / 10;
  }

  /* ---------- 2. 区间 ---------- */
  function rangeOf(kind, options) {
    const opts = optionsOf(options);
    const today = opts.today;
    const key = RANGES.indexOf(kind) >= 0 ? kind : '30d';
    if (key !== kind && window.console) {
      window.console.warn('[starlog] 未知区间「' + kind + '」，按 30d 处理');
    }

    if (key === 'all') return { kind: 'all', from: null, to: today, days: null };

    if (key === 'ytd') {
      const from = today.slice(0, 4) + '-01-01';
      return { kind: key, from: from, to: today, days: diffDays(from, today) + 1 };
    }

    if (key === '12w') {
      /* 本周起始日往前 11 周的起始日，到 今天（含两端） */
      const from = addDays(weekStart(today, opts.weekStartsOn), -77);
      return { kind: key, from: from, to: today, days: diffDays(from, today) + 1 };
    }

    /* 30d：今天减 29 天 至 今天 */
    return { kind: '30d', from: addDays(today, -29), to: today, days: 30 };
  }

  /* 含两端；接受日期串或记录对象；没有合法日期、或比今天晚，都不算 */
  function inRange(value, range) {
    if (!range || !range.to) return false;
    const date = typeof value === 'string' ? normalizeDate(value) : normalizeDate(value && value.date);
    if (!date) return false;
    if (range.from && date < range.from) return false;
    return date <= range.to;
  }

  /* ---------- 3. 容量与组数 ---------- */
  function setsOf(session) {
    if (!session || session.type !== 'strength' || !session.detail) return 0;
    const exercises = Array.isArray(session.detail.exercises) ? session.detail.exercises : [];
    let total = 0;
    exercises.forEach(function (exercise) {
      if (exercise && Array.isArray(exercise.sets)) total += exercise.sets.length;
    });
    return total;
  }

  function volumeOf(session) {
    if (!session || session.type !== 'strength' || !session.detail) return 0;
    const exercises = Array.isArray(session.detail.exercises) ? session.detail.exercises : [];
    let total = 0;
    exercises.forEach(function (exercise) {
      if (!exercise || !Array.isArray(exercise.sets)) return;
      exercise.sets.forEach(function (set) {
        const weight = finiteNumber(set && set.weight);
        const reps = finiteNumber(set && set.reps);
        if (weight === null || reps === null) return;
        /* 自重（weight = 0）计组数、不计容量，所以这里乘出来就是 0 */
        total += weight * reps;
      });
    });
    return round1(total);
  }

  /* ---------- 4. 配速与平均表现 ---------- */
  /* 配速 = 60 / 速度（分钟每公里）；速度 <= 0 或没给 → null，页面显示「—」 */
  function paceOf(avgSpeed) {
    const speed = finiteNumber(avgSpeed);
    if (speed === null || speed <= 0) return null;
    return 60 / speed;
  }

  function avgPerf(sessions) {
    let sum = 0;
    let count = 0;
    asList(sessions).forEach(function (session) {
      const perf = finiteNumber(session && session.performance);
      if (perf === null || perf < 1 || perf > 5) return;
      sum += perf;
      count += 1;
    });
    if (!count) return null;
    return round1(sum / count);
  }

  /* ---------- 5. 按类型 / 按部位 / 按月聚合 ---------- */
  /* 自定义类型按 custom:<customTypeId> 分组；没有 id 的归到 custom:unknown */
  function typeKeyOf(session) {
    if (!session || !session.type) return null;
    if (session.type !== 'custom') return session.type;
    return 'custom:' + (session.customTypeId || 'unknown');
  }

  function byType(sessions) {
    const out = {};
    asList(sessions).forEach(function (session) {
      const key = typeKeyOf(session);
      if (!key) return;
      let entry = out[key];
      if (!entry) {
        entry = out[key] = {
          key: key,
          type: session.type,
          customTypeId: session.type === 'custom' ? session.customTypeId || null : null,
          sessions: 0,
          minutes: 0,
          calories: 0,
          sets: 0,
          volume: 0,
          avgPerf: null,
          lastAt: null,
          /* 中间量，算完 avgPerf 就删掉，不留在对外结果里 */
          _perfSum: 0,
          _perfCount: 0,
        };
      }
      entry.sessions += 1;
      entry.minutes += finiteNumber(session.durationMin) || 0;
      const calories = finiteNumber(session.calories);
      if (calories !== null) entry.calories += calories;
      entry.sets += setsOf(session);
      entry.volume = round1(entry.volume + volumeOf(session));
      const perf = finiteNumber(session.performance);
      if (perf !== null && perf >= 1 && perf <= 5) {
        entry._perfSum += perf;
        entry._perfCount += 1;
      }
      const date = normalizeDate(session.date);
      if (date && (!entry.lastAt || date > entry.lastAt)) entry.lastAt = date;
    });

    Object.keys(out).forEach(function (key) {
      const entry = out[key];
      entry.avgPerf = entry._perfCount ? round1(entry._perfSum / entry._perfCount) : null;
      delete entry._perfSum;
      delete entry._perfCount;
    });
    return out;
  }

  /* 只算力量记录；一条记录勾了多个部位时，组数 / 容量在该部位的账上都算一份（按部位看就是各自的总量） */
  function byPart(sessions) {
    const out = {};
    asList(sessions).forEach(function (session) {
      if (!session || session.type !== 'strength' || !session.detail) return;
      const parts = Array.isArray(session.detail.parts) ? session.detail.parts : [];
      if (!parts.length) return;
      const date = normalizeDate(session.date);
      const sets = setsOf(session);
      const volume = volumeOf(session);
      parts.forEach(function (part) {
        if (!part) return;
        let entry = out[part];
        if (!entry) entry = out[part] = { part: part, sessions: 0, sets: 0, volume: 0, lastAt: null };
        entry.sessions += 1;
        entry.sets += sets;
        entry.volume = round1(entry.volume + volume);
        if (date && (!entry.lastAt || date > entry.lastAt)) entry.lastAt = date;
      });
    });
    return out;
  }

  /* unit: 'month'（默认，YYYY-MM）或 'year'（YYYY）；只返回有记录的键，空月份由页面补 */
  function monthly(sessions, options) {
    const unit = options && options.unit === 'year' ? 'year' : 'month';
    const out = {};
    asList(sessions).forEach(function (session) {
      const date = normalizeDate(session && session.date);
      if (!date) return;
      const key = unit === 'year' ? date.slice(0, 4) : date.slice(0, 7);
      let entry = out[key];
      if (!entry) {
        entry = out[key] = {
          key: key,
          unit: unit,
          sessions: 0,
          minutes: 0,
          calories: 0,
          sets: 0,
          volume: 0,
        };
      }
      entry.sessions += 1;
      entry.minutes += finiteNumber(session.durationMin) || 0;
      const calories = finiteNumber(session.calories);
      if (calories !== null) entry.calories += calories;
      entry.sets += setsOf(session);
      entry.volume = round1(entry.volume + volumeOf(session));
    });
    return Object.keys(out)
      .sort()
      .map(function (key) {
        return out[key];
      });
  }

  /* ---------- 6. 连续周与部位空窗 ---------- */
  /* 从本周往回数，每周至少一条记录；本周还没练就从上周起算（tech-stack 第 5 节） */
  function streakWeeks(sessions, options) {
    const opts = optionsOf(options);
    const today = opts.today;

    const counts = Object.create(null);
    asList(sessions).forEach(function (session) {
      const date = normalizeDate(session && session.date);
      if (!date || date > today) return; /* 未来记录不算 */
      const start = weekStart(date, opts.weekStartsOn);
      counts[start] = (counts[start] || 0) + 1;
    });

    let cursor = weekStart(today, opts.weekStartsOn);
    if (!counts[cursor]) cursor = addDays(cursor, -7);

    let streak = 0;
    while (counts[cursor]) {
      streak += 1;
      cursor = addDays(cursor, -7);
    }
    return streak;
  }

  /* 该部位最近一条力量记录距今多少天；没练过返回 null（不是 -1，也不是 0） */
  function lastTrainedOf(part, sessions, options) {
    const opts = optionsOf(options);
    let last = null;
    asList(sessions).forEach(function (session) {
      if (!session || session.type !== 'strength' || !session.detail) return;
      const parts = Array.isArray(session.detail.parts) ? session.detail.parts : [];
      if (parts.indexOf(part) < 0) return;
      const date = normalizeDate(session.date);
      if (!date || date > opts.today) return;
      if (!last || date > last) last = date;
    });
    return last ? diffDays(last, opts.today) : null;
  }

  /* ---------- 7. 对外接口 ---------- */
  SL.Stats = {
    version: STATS_VERSION,
    RANGES: RANGES,
    DEFAULT_WEEK_START: DEFAULT_WEEK_START,

    /* 日期 */
    ymd: ymd,
    parseYmd: parseYmd,
    todayYmd: todayYmd,
    addDays: addDays,
    diffDays: diffDays,
    weekStart: weekStart,

    /* 区间 */
    rangeOf: rangeOf,
    inRange: inRange,

    /* 单项指标 */
    setsOf: setsOf,
    volumeOf: volumeOf,
    paceOf: paceOf,
    avgPerf: avgPerf,

    /* 聚合 */
    byType: byType,
    byPart: byPart,
    monthly: monthly,
    streakWeeks: streakWeeks,
    lastTrainedOf: lastTrainedOf,
  };
})();
