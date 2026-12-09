/* ==========================================================================
   星练 Starlog · 存储层（SL.Store）
   负责：localStorage 单文档读写 / schema 迁移 / 坏数据自愈 / CRUD / 导入导出 / 合并
   被谁用：所有 page-*.js（Phase 8 起开始接）、_selftest.html 与 sgcheck.html 的 A 段自测

   口径全部来自 specs/tech-stack.md 第 4 / 6 / 15 节：
   - 存储键 starlog.v1，文档里还有 v，双保险；
   - 读到坏数据不崩：原文另存 starlog.broken.<ts>，返回空文档并置 recovered 标记；
   - 写入失败：配额爆掉抛 QuotaError，其他写不进去的情况退内存兜底并标记不可用；
   - engine 的 read / write 返回 Promise，给以后的云同步留接缝（LocalEngine 即刻 resolve）。

   这一层不认识任何 DOM，也不做格式化——数字怎么显示是 ui.js 的事。
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const STORE_VERSION = '0.1.0';
  const KEY = 'starlog.v1';
  const SCHEMA = 1;
  const PROBE_KEY = 'starlog.probe';
  /* 记录后的点亮仪式是一次性 UI 标记，单独放，不进主文档，丢了也不影响任何记录 */
  const REVEAL_KEY = 'starlog.reveal';
  const BROKEN_PREFIX = 'starlog.broken.';
  const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
  const MAX_NOTE = 2000;
  const MAX_LOCATION = 60;
  const MAX_WISHES = 12;
  const MAX_PHOTO_IDS = 4;
  const WISH_METRICS = ['count', 'minutes', 'streak'];
  const WISH_PERIODS = ['week', 'month', 'all'];
  /* 照片本体不进主文档，但备份里会带 data URL；只收这几种可显示的格式 */
  const PHOTO_DATA_RE = /^data:image\/(?:jpeg|jpg|png|webp);base64,/i;

  /* 枚举的 id 永久稳定（写进存储），中文标签只在渲染层映射（tech-stack 4.6） */
  const CATALOG = SL.CATALOG || null;
  const TYPES = CATALOG
    ? CATALOG.types()
    : ['strength', 'incline', 'swim', 'run', 'yoga', 'custom'];
  const ACTIVITY_TYPES = [
    'hike',
    'cycle',
    'jump',
    'climb',
    'basketball',
    'tennis',
    'badminton',
    'stretch',
  ];
  const ACTIVITY_NUMBERS = ['distanceKm', 'elevationM'];
  const ACTIVITY_COUNTS = ['routes', 'count', 'rounds'];
  const ACTIVITY_TEXTS = ['grade', 'score'];
  const PARTS = ['back', 'chest', 'shoulders', 'arms', 'core', 'legs'];
  const STROKES = ['freestyle', 'breaststroke', 'backstroke', 'butterfly', 'medley'];
  const WEATHER_CODES = ['clear', 'partly', 'cloudy', 'overcast', 'rain', 'storm', 'snow', 'fog'];
  const YOGA_STYLES = ['mat', 'machine'];
  const METRIC_TYPES = ['number', 'select', 'text'];
  /* 自定义类型只给 5 个预设色（就是 tokens.css 里的运动色），
     不让用户自己调，免得调出低对比度的组合（Phase 12） */
  const TYPE_COLORS = ['#EE8E78', '#86BE6F', '#5FBEDC', '#9E85E6', '#E887B0'];
  const DEFAULT_TYPE_COLOR = '#E887B0';

  /* ---------- 1. 基础小工具 ---------- */
  function isObj(value) {
    return value != null && typeof value === 'object' && !Array.isArray(value);
  }

  function clone(value) {
    if (value == null || typeof value !== 'object') return value;
    try {
      return JSON.parse(JSON.stringify(value));
    } catch (err) {
      return Array.isArray(value) ? value.slice() : Object.assign({}, value);
    }
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function ymd(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function todayYmd() {
    return ymd(new Date());
  }

  function nowTime() {
    const d = new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function num(value, fallback) {
    const n = typeof value === 'number' ? value : parseFloat(value);
    return isFinite(n) ? n : fallback;
  }

  function intIn(value, min, max, fallback) {
    const n = num(value, NaN);
    if (!isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function nonNeg(value) {
    const n = num(value, NaN);
    return isFinite(n) && n >= 0 ? n : null;
  }

  function roundOrNull(value) {
    const n = nonNeg(value);
    return n === null ? null : Math.round(n);
  }

  function round2OrNull(value) {
    const n = nonNeg(value);
    return n === null ? null : Math.round(n * 100) / 100;
  }

  function hrOrNull(value) {
    const n = num(value, NaN);
    return isFinite(n) && n >= 30 && n <= 250 ? Math.round(n) : null;
  }

  function str(value, fallback) {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' && isFinite(value)) return String(value);
    return fallback == null ? '' : fallback;
  }

  function bool(value, fallback) {
    if (value === true || value === false) return value;
    if (value === 'true') return true;
    if (value === 'false') return false;
    return fallback === undefined ? false : fallback;
  }

  function oneOf(value, list, fallback) {
    const v = str(value).trim().toLowerCase();
    return list.indexOf(v) >= 0 ? v : fallback;
  }

  function truncate(value, max) {
    const text = str(value);
    return text.length > max ? text.slice(0, max) + '…' : text;
  }

  /* 日期只认本地日期字符串；new Date(y, m-1, d) 校验是真实日期（2 月 30 日会被拨回去） */
  function normalizeDate(value) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(value).trim());
    if (!m) return null;
    const y = +m[1];
    const mo = +m[2];
    const d = +m[3];
    if (y < 1900 || y > 2200) return null;
    const probeDate = new Date(y, mo - 1, d);
    if (probeDate.getFullYear() !== y || probeDate.getMonth() !== mo - 1 || probeDate.getDate() !== d) {
      return null;
    }
    return y + '-' + pad2(mo) + '-' + pad2(d);
  }

  function normalizeTime(value) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(str(value).trim());
    return m ? m[1] + ':' + m[2] : null;
  }

  /* id 形如 s_1759411200000_a1b2 / ct_… / m_…；加序号是为了同一毫秒批量建也不撞 */
  let idSeq = 0;

  function uniqId(prefix) {
    idSeq = (idSeq + 1) % 65536;
    const rand = Math.random().toString(16).slice(2, 4);
    return prefix + '_' + Date.now() + '_' + rand + (idSeq % 256).toString(16).padStart(2, '0');
  }

  function byteLength(text) {
    try {
      if (typeof TextEncoder === 'function') return new TextEncoder().encode(text).length;
    } catch (err) {
      /* 老浏览器没有 TextEncoder，下面按字符数粗估 */
    }
    return text.length * 2;
  }

  /* ---------- 2. 默认文档 ---------- */
  function defaultSettings() {
    return {
      weeklyGoalCount: 4,
      weeklyGoalMinutes: 180,
      weekStartsOn: 1,
      autoWeather: false,
      lastBackupAt: null,
      demoCleared: false,
    };
  }

  function defaultDoc() {
    return { v: SCHEMA, settings: defaultSettings(), customTypes: [], sessions: [], wishes: [] };
  }

  /* ---------- 3. normalize：补全缺字段、过滤非法枚举、去重 id ---------- */
  function normalizeSettings(raw) {
    const src = isObj(raw) ? clone(raw) : {};
    /* 先铺一层未知字段（tech-stack 6.1：未知字段保留，不静默丢弃），再覆盖已知字段 */
    const out = Object.assign(defaultSettings(), src);
    out.weeklyGoalCount = intIn(src.weeklyGoalCount, 1, 14, 4);
    out.weeklyGoalMinutes = intIn(src.weeklyGoalMinutes, 0, 7 * 24 * 60, 180);
    out.weekStartsOn = num(src.weekStartsOn, 1) === 0 ? 0 : 1;
    out.autoWeather = bool(src.autoWeather, false);
    out.lastBackupAt = typeof src.lastBackupAt === 'string' && src.lastBackupAt.trim() ? src.lastBackupAt : null;
    out.demoCleared = bool(src.demoCleared, false);
    return out;
  }

  function normalizeWeather(raw) {
    if (!isObj(raw)) return null;
    const code = oneOf(raw.code, WEATHER_CODES, null);
    if (!code) return null;
    const tempC = num(raw.tempC, NaN);
    return {
      code: code,
      tempC: isFinite(tempC) ? Math.round(tempC * 10) / 10 : null,
      auto: bool(raw.auto, false),
    };
  }

  function normalizeExercise(raw) {
    if (!isObj(raw)) return null;
    const name = str(raw.name).trim().slice(0, 40) || '未命名动作';
    const sets = (Array.isArray(raw.sets) ? raw.sets : [])
      .map(function (set) {
        if (!isObj(set)) return null;
        const weight = nonNeg(set.weight);
        return { weight: weight === null ? 0 : weight, reps: intIn(set.reps, 0, 999, 0) };
      })
      .filter(Boolean);
    return { name: name, sets: sets };
  }

  function normalizeDetail(type, raw) {
    const src = isObj(raw) ? clone(raw) : {};

    if (type === 'strength') {
      const picked = (Array.isArray(src.parts) ? src.parts : [])
        .map(function (part) {
          return oneOf(part, PARTS, null);
        })
        .filter(Boolean);
      src.parts = picked.filter(function (part, index) {
        return picked.indexOf(part) === index;
      });
      src.exercises = (Array.isArray(src.exercises) ? src.exercises : [])
        .map(normalizeExercise)
        .filter(Boolean);
      const equipmentIds = CATALOG
        ? CATALOG.equipment.map(function (item) { return item.id; })
        : ['barbell', 'dumbbell', 'kettlebell', 'machine', 'cable', 'band', 'bodyweight', 'other'];
      const equipment = (Array.isArray(src.equipment) ? src.equipment : [])
        .map(function (item) { return oneOf(item, equipmentIds, null); })
        .filter(Boolean);
      const uniqueEquipment = equipment.filter(function (item, index) {
        return equipment.indexOf(item) === index;
      });
      if (uniqueEquipment.length) src.equipment = uniqueEquipment;
      else delete src.equipment;
      return src;
    }

    if (type === 'incline') {
      src.avgGrade = nonNeg(src.avgGrade);
      src.avgSpeed = nonNeg(src.avgSpeed);
      src.distance = nonNeg(src.distance);
      return src;
    }

    if (type === 'swim') {
      src.distance = nonNeg(src.distance);
      const pool = nonNeg(src.poolLength);
      src.poolLength = pool === null || pool === 0 ? 25 : pool;
      src.avgSwolf = nonNeg(src.avgSwolf);
      src.stroke = oneOf(src.stroke, STROKES, 'freestyle');
      return src;
    }

    if (type === 'run') {
      src.avgSpeed = nonNeg(src.avgSpeed);
      src.distance = nonNeg(src.distance);
      return src;
    }

    if (type === 'yoga') {
      src.style = oneOf(src.style, YOGA_STYLES, 'mat');
      src.course = str(src.course).slice(0, 60);
      src.intensity = intIn(src.intensity, 1, 5, 3);
      return src;
    }

    if (ACTIVITY_TYPES.indexOf(type) >= 0) {
      /* 只保留这个运动真正用到的字段：骑行不该在库里挂一串 round 字段的空值 */
      const allowed = CATALOG && CATALOG.fieldsFor
        ? CATALOG.fieldsFor(type).map(function (field) { return field.key; })
        : ACTIVITY_NUMBERS.concat(ACTIVITY_COUNTS, ACTIVITY_TEXTS);
      allowed.forEach(function (key) {
        if (ACTIVITY_NUMBERS.indexOf(key) >= 0) src[key] = round2OrNull(src[key]);
        else if (ACTIVITY_COUNTS.indexOf(key) >= 0) src[key] = roundOrNull(src[key]);
        else if (ACTIVITY_TEXTS.indexOf(key) >= 0) src[key] = str(src[key]).trim().slice(0, 20);
      });
      return src;
    }

    /* custom：只留 JSON 能表达的值，函数 / 嵌套对象一律丢掉 */
    const values = isObj(src.values) ? src.values : {};
    const clean = {};
    Object.keys(values).forEach(function (key) {
      const value = values[key];
      if (
        value === null ||
        typeof value === 'number' ||
        typeof value === 'string' ||
        typeof value === 'boolean'
      ) {
        clean[key] = value;
      }
    });
    src.values = clean;
    return src;
  }

  function normalizeSession(raw) {
    if (!isObj(raw)) return null;
    const id = str(raw.id).trim();
    if (!id) return null;
    const type = oneOf(raw.type, TYPES, null);
    if (!type) return null;
    const date = normalizeDate(raw.date);
    if (!date) return null;

    /* 从克隆开始，未知字段原样带过去 */
    const out = clone(raw);
    out.id = id;
    out.type = type;
    out.date = date;
    out.startTime = normalizeTime(raw.startTime) || '00:00';
    out.customTypeId = str(raw.customTypeId).trim() || null;
    out.durationMin = intIn(raw.durationMin, 0, 24 * 60, 0);
    out.calories = roundOrNull(raw.calories);
    out.avgHr = hrOrNull(raw.avgHr);
    out.maxHr = hrOrNull(raw.maxHr);
    /* 缺失的表现星按中间值 3 补：0 会把平均表现拖成假的「很差」（Phase 3 用得到） */
    out.performance = intIn(raw.performance, 1, 5, 3);
    out.mood = intIn(raw.mood, 1, 5, null);
    out.weather = normalizeWeather(raw.weather);
    out.note = str(raw.note).slice(0, MAX_NOTE);
    out.location = str(raw.location).replace(/\s+/g, ' ').trim().slice(0, MAX_LOCATION);
    const photoIds = (Array.isArray(raw.photoIds) ? raw.photoIds : [])
      .map(function (id) { return str(id).trim(); })
      .filter(function (id) { return /^[A-Za-z0-9_-]{1,80}$/.test(id); })
      .filter(function (id, index, list) { return list.indexOf(id) === index; });
    out.photoIds = photoIds.slice(0, MAX_PHOTO_IDS);
    out.demo = bool(raw.demo, false);
    out.createdAt = num(raw.createdAt, NaN);
    if (!isFinite(out.createdAt)) out.createdAt = Date.now();
    out.updatedAt = num(raw.updatedAt, NaN);
    if (!isFinite(out.updatedAt)) out.updatedAt = out.createdAt;
    out.detail = normalizeDetail(type, raw.detail);
    /* 主图只认这一项运动允许的 key；旧记录 / 坏数据自动回落到默认图 */
    const allowed = CATALOG
      ? CATALOG.artsFor(type, out.detail)
      : [CATALOG && CATALOG.defaultArt ? CATALOG.defaultArt(type, out.detail) : 'magic'];
    out.art = allowed.indexOf(str(raw.art)) >= 0
      ? str(raw.art)
      : CATALOG
        ? CATALOG.defaultArt(type, out.detail)
        : 'magic';
    return out;
  }

  function normalizeMetric(raw, index) {
    if (!isObj(raw)) return null;
    const type = oneOf(raw.type, METRIC_TYPES, 'number');
    const out = {
      id: str(raw.id).trim() || 'm_' + index,
      name: str(raw.name).trim().slice(0, 10) || '指标',
      unit: str(raw.unit).trim().slice(0, 6),
      type: type,
    };
    if (type === 'select') {
      const options = (Array.isArray(raw.options) ? raw.options : [])
        .map(function (option) {
          return str(option).trim().slice(0, 20);
        })
        .filter(Boolean);
      out.options = options.slice(0, 8);
    }
    return out;
  }

  function normalizeCustomType(raw) {
    if (!isObj(raw)) return null;
    const id = str(raw.id).trim();
    if (!id) return null;
    const out = clone(raw);
    out.id = id;
    out.name = str(raw.name).trim().slice(0, 20) || '自定义运动';
    out.color = /^#[0-9a-fA-F]{6}$/.test(str(raw.color).trim())
      ? str(raw.color).trim().toUpperCase()
      : DEFAULT_TYPE_COLOR;
    out.icon = str(raw.icon).trim() || 'sparkle';
    out.archived = bool(raw.archived, false);
    /* 旧版示例里的「羽毛球」自定义类型，现在已经是内置运动；自动归档，避免运动库里出现两张同名卡 */
    if (!out.archived && out.demo === true && CATALOG) {
      const clash = CATALOG.types().some(function (id) {
        const sport = CATALOG.byId(id);
        return sport && sport.label === out.name;
      });
      if (clash) out.archived = true;
    }
    out.metrics = (Array.isArray(raw.metrics) ? raw.metrics : [])
      .map(normalizeMetric)
      .filter(Boolean)
      .slice(0, 8);
    out.createdAt = num(raw.createdAt, NaN);
    if (!isFinite(out.createdAt)) out.createdAt = Date.now();
    out.updatedAt = num(raw.updatedAt, NaN);
    if (!isFinite(out.updatedAt)) out.updatedAt = out.createdAt;
    return out;
  }

  function normalizeWish(raw) {
    if (!isObj(raw)) return null;
    const title = str(raw.title).replace(/\s+/g, ' ').trim().slice(0, 40);
    const reward = str(raw.reward).replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!title || !reward) return null;
    const srcGoal = isObj(raw.goal) ? raw.goal : {};
    const metric = oneOf(srcGoal.metric, WISH_METRICS, 'count');
    /* 连续周没有“本周 / 本月”的概念，周期固定为不限 */
    const period = metric === 'streak' ? 'all' : oneOf(srcGoal.period, WISH_PERIODS, 'week');
    const maxValue = metric === 'streak' ? 52 : 999;
    const value = intIn(srcGoal.value, 1, maxValue, 1);
    const now = Date.now();
    const out = clone(raw);
    out.id = str(raw.id).trim() || uniqId('w');
    out.title = title;
    out.reward = reward;
    out.goal = { metric: metric, period: period, value: value };
    out.createdAt = num(raw.createdAt, NaN);
    if (!isFinite(out.createdAt)) out.createdAt = now;
    out.updatedAt = num(raw.updatedAt, NaN);
    if (!isFinite(out.updatedAt)) out.updatedAt = out.createdAt;
    out.notifiedAt = num(raw.notifiedAt, NaN);
    if (!isFinite(out.notifiedAt)) out.notifiedAt = null;
    out.claimedAt = num(raw.claimedAt, NaN);
    if (!isFinite(out.claimedAt)) out.claimedAt = null;
    return out;
  }

  /* 同 id 的两条只留一条：留 updatedAt 更新的（和合并规则一致，别把新数据丢掉） */
  function dedupeById(list) {
    const seen = Object.create(null);
    const out = [];
    list.forEach(function (item) {
      const prev = seen[item.id];
      if (!prev) {
        seen[item.id] = item;
        out.push(item);
        return;
      }
      if (num(item.updatedAt, 0) > num(prev.updatedAt, 0)) {
        const index = out.indexOf(prev);
        if (index >= 0) out[index] = item;
        seen[item.id] = item;
      }
    });
    return out;
  }

  function normalize(raw) {
    const src = isObj(raw) ? clone(raw) : {};
    src.v = SCHEMA;
    src.settings = normalizeSettings(raw && raw.settings);
    src.customTypes = dedupeById(
      (Array.isArray(raw && raw.customTypes) ? raw.customTypes : [])
        .map(normalizeCustomType)
        .filter(Boolean)
    );
    src.sessions = dedupeById(
      (Array.isArray(raw && raw.sessions) ? raw.sessions : [])
        .map(normalizeSession)
        .filter(Boolean)
    );
    src.wishes = dedupeById(
      (Array.isArray(raw && raw.wishes) ? raw.wishes : [])
        .map(normalizeWish)
        .filter(Boolean)
    ).slice(0, MAX_WISHES);
    return src;
  }

  /* ---------- 4. migrate：v0 的旧字段名搬到 v1 ---------- */
  /* 最早的草案把记录叫 logs / records、自定义类型叫 types、设置叫 config。
     迁移只搬字段、不删数据，也不会跑第二遍（v 已经是 1 就整个跳过）。 */
  const MIGRATIONS = {
    0: function migrate0to1(doc) {
      if (!Array.isArray(doc.sessions)) {
        if (Array.isArray(doc.logs)) doc.sessions = doc.logs;
        else if (Array.isArray(doc.records)) doc.sessions = doc.records;
      }
      if (!Array.isArray(doc.customTypes) && Array.isArray(doc.types)) {
        doc.customTypes = doc.types;
      }
      if (!isObj(doc.settings) && isObj(doc.config)) {
        doc.settings = doc.config;
      }
      delete doc.logs;
      delete doc.records;
      delete doc.types;
      delete doc.config;
      return doc;
    },
  };

  function migrate(raw) {
    if (!isObj(raw)) return defaultDoc();
    let doc = clone(raw);
    let v = Math.max(0, Math.floor(num(doc.v, 0)));
    if (v > SCHEMA) {
      /* 来自更新的版本：不认识的字段原样留着，别擅自降级删数据 */
      if (window.console) window.console.warn('[starlog] 文档版本 v' + v + ' 比当前 v' + SCHEMA + ' 新，按原样保留');
      return doc;
    }
    while (v < SCHEMA) {
      const step = MIGRATIONS[v];
      if (typeof step === 'function') {
        const next = step(doc);
        if (isObj(next)) doc = next;
      }
      v += 1;
      doc.v = v;
    }
    doc.v = SCHEMA;
    return doc;
  }

  /* ---------- 5. 存储引擎与失败兜底 ---------- */
  const state = { doc: null, recovered: null, probed: false, available: true };
  let customStorage = null;

  class StoreQuotaError extends Error {
    constructor(cause) {
      super('本地空间不足，先导出备份再继续');
      this.name = 'QuotaError';
      this.cause = cause || null;
    }
  }

  function getStorage() {
    if (customStorage) return customStorage;
    try {
      return window.localStorage || null;
    } catch (err) {
      /* 隐私模式里连访问都会抛 */
      return null;
    }
  }

  function probe() {
    const store = getStorage();
    if (!store) {
      state.available = false;
      state.probed = true;
      return false;
    }
    try {
      store.setItem(PROBE_KEY, '1');
      const back = store.getItem(PROBE_KEY);
      store.removeItem(PROBE_KEY);
      state.available = back === '1';
    } catch (err) {
      state.available = false;
    }
    state.probed = true;
    return state.available;
  }

  function ensureProbe() {
    if (!state.probed) probe();
    return state.available;
  }

  function recoverBroken(store, text, reason) {
    /* 同一条坏原文只归档一次：读 → 写之间会再次 read，不能每次读都复制一份 */
    if (state.recovered && state.recovered.text === text) {
      state.doc = defaultDoc();
      return clone(state.doc);
    }
    const key = BROKEN_PREFIX + Date.now();
    let saved = false;
    try {
      if (store) {
        store.setItem(key, text);
        saved = true;
      }
    } catch (err) {
      saved = false;
    }
    state.recovered = {
      key: saved ? key : null,
      reason: reason,
      at: Date.now(),
      chars: text.length,
      saved: saved,
      text: text,
    };
    if (window.console) {
      window.console.warn('[starlog] 本地数据损坏（' + reason + '），已另存一份：' + (saved ? key : '另存也失败了'));
    }
    state.doc = defaultDoc();
    return clone(state.doc);
  }

  function read() {
    if (!ensureProbe()) {
      if (!state.doc) state.doc = defaultDoc();
      return clone(state.doc);
    }
    const store = getStorage();
    let text = null;
    try {
      text = store ? store.getItem(KEY) : null;
    } catch (err) {
      state.available = false;
      if (!state.doc) state.doc = defaultDoc();
      return clone(state.doc);
    }
    if (text == null) {
      state.doc = defaultDoc();
      state.recovered = null;
      return clone(state.doc);
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      return recoverBroken(store, text, 'JSON 解析失败：' + (err && err.message ? err.message : err));
    }
    if (!isObj(parsed)) {
      return recoverBroken(store, text, '顶层不是对象：' + Object.prototype.toString.call(parsed));
    }
    state.doc = normalize(migrate(parsed));
    state.recovered = null;
    return clone(state.doc);
  }

  function isQuotaError(err) {
    if (!err) return false;
    return (
      err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22 ||
      err.code === 1014
    );
  }

  function write(doc) {
    const next = normalize(doc);
    state.doc = clone(next);
    if (!ensureProbe()) return clone(next);

    const store = getStorage();
    let text = '';
    try {
      text = JSON.stringify(next);
    } catch (err) {
      /* 理论上进不来（数据只从 JSON / 表单来），但别让一个坏对象把整页卡死 */
      throw new Error('文档里有无法序列化的内容，没有保存');
    }
    try {
      store.setItem(KEY, text);
      /* 有的浏览器（无痕 / 私有模式）setItem 不抛错但也没写进去，回读一次才靠得住 */
      if (store.getItem(KEY) !== text) throw new Error('写入后回读不一致');
    } catch (err) {
      if (isQuotaError(err)) throw new StoreQuotaError(err);
      /* 其他写失败：当不可用处理，内存兜底，别把页面卡死 */
      state.available = false;
      if (window.console) window.console.warn('[starlog] 写入失败（' + (err.message || err) + '），本次数据只在内存里');
      return clone(next);
    }
    state.recovered = null;
    return clone(next);
  }

  /* 给以后的云同步留的接缝（tech-stack 第 15 节）：接口是 Promise，LocalEngine 即刻 resolve */
  const LocalEngine = {
    name: 'local',
    read: function () {
      return Promise.resolve().then(function () {
        return read();
      });
    },
    write: function (doc) {
      return Promise.resolve().then(function () {
        return write(doc);
      });
    },
  };

  /* ---------- 6. CRUD ---------- */
  /* undefined 表示「这个字段没改」，不要把已有值抹掉；null 是「清空」，照写 */
  function mergeDefined(base, patch) {
    if (!isObj(patch)) return clone(base);
    const out = clone(base);
    Object.keys(patch).forEach(function (key) {
      if (patch[key] === undefined) return;
      out[key] = clone(patch[key]);
    });
    return out;
  }

  /* 同一毫秒里连改两次也要能分出新旧（合并规则只认 updatedAt） */
  function nextStamp(base) {
    return Math.max(Date.now(), num(base && base.updatedAt, 0) + 1);
  }

  function addSession(partial) {
    const doc = read();
    const now = Date.now();
    const seed = mergeDefined(
      {
        id: uniqId('s'),
        date: todayYmd(),
        startTime: nowTime(),
        durationMin: 0,
        performance: 3,
        createdAt: now,
        updatedAt: now,
      },
      partial
    );
    const session = normalizeSession(seed);
    if (!session) throw new Error('记录缺少有效的类型或日期，存不进去');
    doc.sessions.unshift(session);
    write(doc);
    return clone(session);
  }

  function addSessions(list) {
    if (!Array.isArray(list) || !list.length) return [];
    const doc = read();
    const now = Date.now();
    const added = [];
    list.forEach(function (partial, index) {
      const seed = mergeDefined(
        {
          id: uniqId('s'),
          date: todayYmd(),
          startTime: nowTime(),
          durationMin: 0,
          performance: 3,
          createdAt: now + index,
          updatedAt: now + index,
        },
        partial
      );
      const session = normalizeSession(seed);
      if (!session) return;
      if (doc.sessions.some(function (item) { return item.id === session.id; })) {
        session.id = uniqId('s');
      }
      added.push(session);
    });
    if (!added.length) throw new Error('没有可导入的有效记录');
    doc.sessions = added.concat(doc.sessions);
    write(doc);
    return clone(added);
  }

  function updateSession(id, patch) {
    const doc = read();
    const index = doc.sessions.findIndex(function (session) {
      return session.id === id;
    });
    if (index < 0) return null;
    const base = doc.sessions[index];
    const merged = mergeDefined(base, patch);
    merged.id = base.id;
    merged.createdAt = base.createdAt;
    merged.updatedAt = nextStamp(base);
    const session = normalizeSession(merged);
    if (!session) throw new Error('更新后的记录不合法（类型或日期），没有保存');
    doc.sessions[index] = session;
    write(doc);
    return clone(session);
  }

  function removeSession(id) {
    const doc = read();
    const before = doc.sessions.length;
    doc.sessions = doc.sessions.filter(function (session) {
      return session.id !== id;
    });
    if (doc.sessions.length === before) return false;
    write(doc);
    return true;
  }

  function getSession(id) {
    const found = read().sessions.filter(function (session) {
      return session.id === id;
    })[0];
    return found ? clone(found) : null;
  }

  function getWish(id) {
    const found = read().wishes.filter(function (wish) {
      return wish.id === id;
    })[0];
    return found ? clone(found) : null;
  }

  function updateSettings(patch) {
    const doc = read();
    doc.settings = mergeDefined(doc.settings, patch);
    write(doc);
    return clone(doc.settings);
  }

  function addWish(partial) {
    const doc = read();
    if (doc.wishes.length >= MAX_WISHES) throw new Error('最多只能放 ' + MAX_WISHES + ' 个心愿');
    const now = Date.now();
    const seed = mergeDefined(
      {
        id: uniqId('w'),
        title: '',
        reward: '',
        goal: { metric: 'count', period: 'week', value: 1 },
        createdAt: now,
        updatedAt: now,
        notifiedAt: null,
        claimedAt: null,
      },
      partial
    );
    const wish = normalizeWish(seed);
    if (!wish) throw new Error('心愿和奖励都要填写（各 1–40 字）');
    if (doc.wishes.some(function (item) { return item.id === wish.id; })) wish.id = uniqId('w');
    doc.wishes.unshift(wish);
    write(doc);
    return clone(wish);
  }

  function updateWish(id, patch) {
    const doc = read();
    const index = doc.wishes.findIndex(function (wish) {
      return wish.id === id;
    });
    if (index < 0) return null;
    const base = doc.wishes[index];
    const merged = mergeDefined(base, patch);
    merged.id = base.id;
    merged.createdAt = base.createdAt;
    merged.updatedAt = nextStamp(base);
    const nextGoal = normalizeWish(merged);
    if (!nextGoal) throw new Error('心愿和奖励都要填写（各 1–40 字）');
    const changed =
      nextGoal.goal.metric !== base.goal.metric ||
      nextGoal.goal.period !== base.goal.period ||
      nextGoal.goal.value !== base.goal.value;
    if (changed) {
      merged.notifiedAt = null;
      merged.claimedAt = null;
    }
    const wish = normalizeWish(merged);
    doc.wishes[index] = wish;
    write(doc);
    return clone(wish);
  }

  function removeWish(id) {
    const doc = read();
    const before = doc.wishes.length;
    doc.wishes = doc.wishes.filter(function (wish) {
      return wish.id !== id;
    });
    if (doc.wishes.length === before) return false;
    write(doc);
    return true;
  }

  function reorderWish(id, delta) {
    const doc = read();
    const index = doc.wishes.findIndex(function (wish) {
      return wish.id === id;
    });
    if (index < 0) return false;
    const target = Math.max(0, Math.min(doc.wishes.length - 1, index + (delta < 0 ? -1 : 1)));
    if (target === index) return false;
    const moved = doc.wishes.splice(index, 1)[0];
    doc.wishes.splice(target, 0, moved);
    write(doc);
    return true;
  }

  /* ---------- 6.5 记录后的点亮仪式 ---------- */
  /* 新记录落库时写一个日期；看板第一次打开读到后，让捕星人挥棒点亮那颗星。
     用独立小键而不是文档字段：它不参与导入导出，也不值得为它升 schema。 */
  function markReveal(date) {
    const ymd = normalizeDate(date);
    const store = getStorage();
    if (!ymd || !store) return false;
    try {
      store.setItem(REVEAL_KEY, JSON.stringify({ date: ymd, at: Date.now() }));
      return true;
    } catch (err) {
      return false;
    }
  }

  function peekReveal() {
    const store = getStorage();
    if (!store) return null;
    let raw = null;
    try {
      raw = store.getItem(REVEAL_KEY);
    } catch (err) {
      return null;
    }
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      const date = normalizeDate(data && data.date);
      if (!date) {
        store.removeItem(REVEAL_KEY);
        return null;
      }
      return { date: date, at: num(data.at, 0) };
    } catch (err) {
      try {
        store.removeItem(REVEAL_KEY);
      } catch (ignore) {
        /* 清不掉就算了，下次读到仍旧走这里 */
      }
      return null;
    }
  }

  function clearReveal() {
    const store = getStorage();
    if (!store) return false;
    try {
      store.removeItem(REVEAL_KEY);
      return true;
    } catch (err) {
      return false;
    }
  }

  function getCustomType(id) {
    const found = read().customTypes.filter(function (type) {
      return type.id === id;
    })[0];
    return found ? clone(found) : null;
  }

  function addCustomType(partial) {
    if (!str(partial && partial.name).trim()) throw new Error('自定义类型要有名字');
    const doc = read();
    const now = Date.now();
    const seed = mergeDefined(
      {
        id: uniqId('ct'),
        color: DEFAULT_TYPE_COLOR,
        icon: 'sparkle',
        archived: false,
        metrics: [],
        createdAt: now,
        updatedAt: now,
      },
      partial
    );
    const type = normalizeCustomType(seed);
    if (!type) throw new Error('自定义类型不合法，存不进去');
    const taken = doc.customTypes.some(function (item) {
      return item.id === type.id;
    });
    if (taken) type.id = uniqId('ct');
    doc.customTypes.push(type);
    write(doc);
    return clone(type);
  }

  function updateCustomType(id, patch) {
    const doc = read();
    const index = doc.customTypes.findIndex(function (type) {
      return type.id === id;
    });
    if (index < 0) return null;
    const base = doc.customTypes[index];
    const merged = mergeDefined(base, patch);
    merged.id = base.id;
    merged.createdAt = base.createdAt;
    merged.updatedAt = nextStamp(base);
    const type = normalizeCustomType(merged);
    if (!type) throw new Error('更新后的自定义类型不合法，没有保存');
    doc.customTypes[index] = type;
    write(doc);
    return clone(type);
  }

  function archiveCustomType(id, archived) {
    return updateCustomType(id, { archived: archived === undefined ? true : !!archived });
  }

  /* 某个指标被多少条自定义记录真正填过（0 也算填过）。
     设置页删指标前用它拦一下：字段可以不填，但填过就不能悄悄丢。 */
  function metricUsage(customTypeId, metricId) {
    const doc = read();
    const typeId = str(customTypeId).trim();
    const key = str(metricId).trim();
    if (!typeId || !key) return 0;
    return doc.sessions.reduce(function (count, session) {
      if (session.type !== 'custom' || session.customTypeId !== typeId) return count;
      const values = session.detail && session.detail.values;
      return values && Object.prototype.hasOwnProperty.call(values, key) ? count + 1 : count;
    }, 0);
  }

  /* 删有记录的指标 / 类型要先拦下来（Phase 12 的规则）：
     有记录在用的类型，除非 force，否则拒绝，并把占用条数带回去给 UI 说 */
  function removeCustomType(id, options) {
    const doc = read();
    const index = doc.customTypes.findIndex(function (type) {
      return type.id === id;
    });
    if (index < 0) return { ok: false, reason: '没有这个自定义类型' };
    const used = doc.sessions.filter(function (session) {
      return session.type === 'custom' && session.customTypeId === id;
    }).length;
    if (used > 0 && !(options && options.force)) {
      return {
        ok: false,
        reason: '还有 ' + used + ' 条记录在用这个类型，先删记录或改成归档',
        used: used,
      };
    }
    doc.customTypes.splice(index, 1);
    write(doc);
    return { ok: true, removed: id, used: used };
  }

  /* ---------- 7. 导出 / 导入 / 合并 ---------- */
  function isoLocal(date) {
    const offsetMin = -date.getTimezoneOffset();
    const sign = offsetMin >= 0 ? '+' : '-';
    const abs = Math.abs(offsetMin);
    return (
      ymd(date) +
      'T' +
      pad2(date.getHours()) +
      ':' +
      pad2(date.getMinutes()) +
      ':' +
      pad2(date.getSeconds()) +
      sign +
      pad2(Math.floor(abs / 60)) +
      ':' +
      pad2(abs % 60)
    );
  }

  function sanitizePhotoMap(raw, stats) {
    const out = {};
    if (!isObj(raw)) {
      if (stats) stats.invalid += 1;
      return out;
    }
    let count = 0;
    Object.keys(raw).forEach(function (id) {
      const key = str(id).trim();
      const data = raw[id];
      if (!key || typeof data !== 'string' || !PHOTO_DATA_RE.test(data)) {
        if (stats) stats.invalid += 1;
        return;
      }
      if (count >= 200) {
        if (stats) stats.invalid += 1;
        return;
      }
      out[key] = data;
      count += 1;
    });
    return out;
  }

  function photoBytes(map) {
    return Object.keys(map).reduce(function (sum, id) {
      return sum + byteLength(map[id]);
    }, 0);
  }

  function exportDoc(source, options) {
    const doc = normalize(source || read());
    const photos = sanitizePhotoMap(options && options.photos, null);
    return {
      app: 'starlog',
      schema: SCHEMA,
      exportedAt: isoLocal(new Date()),
      data: {
        settings: clone(doc.settings),
        customTypes: clone(doc.customTypes),
        sessions: clone(doc.sessions),
        wishes: clone(doc.wishes),
        photos: photos,
      },
    };
  }

  function exportText(source, options) {
    return JSON.stringify(exportDoc(source, options), null, 2);
  }

  function exportFileName(date) {
    return 'starlog-backup-' + ymd(date || new Date()) + '.json';
  }

  function summarize(doc, photoMap) {
    const dates = doc.sessions
      .map(function (session) {
        return session.date;
      })
      .sort();
    const photos = isObj(photoMap) ? photoMap : {};
    return {
      sessions: doc.sessions.length,
      customTypes: doc.customTypes.length,
      wishes: doc.wishes.length,
      demoCount: doc.sessions.filter(function (session) {
        return session.demo;
      }).length,
      dateFrom: dates.length ? dates[0] : null,
      dateTo: dates.length ? dates[dates.length - 1] : null,
      photos: Object.keys(photos).length,
      photoBytes: photoBytes(photos),
    };
  }

  /* 校验只做「这份文件能不能收」：结构 + 每条记录的身份字段；
     收下之后一律走 normalize，缺的字段补默认值 */
  function parseImport(input, options) {
    const maxBytes = (options && options.maxBytes) || MAX_IMPORT_BYTES;
    const errors = [];
    const fail = function (extra) {
      const list = errors.concat(extra || []);
      return {
        ok: false,
        errors: list.slice(0, 20),
        errorsTotal: list.length,
        doc: null,
        photos: {},
        summary: null,
      };
    };

    let text = input;
    if (isObj(input) || Array.isArray(input)) {
      text = JSON.stringify(input);
    } else if (typeof text !== 'string') {
      return fail(['导入内容既不是文本，也不是可识别的数据对象']);
    }
    if (!text.trim()) return fail(['文件是空的，没有可导入的内容']);

    const bytes = byteLength(text);
    if (bytes > maxBytes) {
      return fail([
        '文件 ' +
          (bytes / 1024 / 1024).toFixed(1) +
          'MB，超过 ' +
          (maxBytes / 1024 / 1024).toFixed(1) +
          'MB 上限',
      ]);
    }

    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      return fail(['不是合法的 JSON：' + (err && err.message ? err.message : err)]);
    }
    if (!isObj(parsed)) return fail(['顶层不是对象；星练的备份应该是一个 JSON 对象']);

    /* 两种输入：带 app / schema / data 外壳的导出文件，或裸的 data 对象 */
    let data = parsed;
    const hasShell =
      Object.prototype.hasOwnProperty.call(parsed, 'data') ||
      Object.prototype.hasOwnProperty.call(parsed, 'app') ||
      Object.prototype.hasOwnProperty.call(parsed, 'schema');
    if (hasShell) {
      if (parsed.app != null && parsed.app !== 'starlog') {
        errors.push('不是星练的备份（app = ' + truncate(parsed.app, 20) + '）');
      }
      if (!isObj(parsed.data)) errors.push('外壳里没有 data 对象');
      else data = parsed.data;
    }

    if (isObj(data)) {
      if (!Array.isArray(data.sessions)) {
        errors.push('缺少 sessions 数组');
      } else {
        data.sessions.forEach(function (session, index) {
          const at = '第 ' + (index + 1) + ' 条记录';
          if (!isObj(session)) {
            errors.push(at + '不是对象');
            return;
          }
          if (!str(session.id).trim()) errors.push(at + '缺少 id');
          if (TYPES.indexOf(str(session.type).trim().toLowerCase()) < 0) {
            errors.push(at + '的 type「' + truncate(session.type, 12) + '」不认识');
          }
          if (!normalizeDate(session.date)) {
            errors.push(at + '的日期「' + truncate(session.date, 12) + '」不是 YYYY-MM-DD');
          }
        });
      }
      if (data.customTypes != null && !Array.isArray(data.customTypes)) {
        errors.push('customTypes 不是数组');
      }
      if (data.settings != null && !isObj(data.settings)) {
        errors.push('settings 不是对象');
      }
      if (data.wishes != null && !Array.isArray(data.wishes)) {
        errors.push('wishes 不是数组');
      }
      if (data.photos != null && !isObj(data.photos)) {
        errors.push('photos 不是对象');
      }
    }

    if (errors.length) return fail();
    const photoStats = { invalid: 0 };
    const photos = isObj(data) ? sanitizePhotoMap(data.photos, photoStats) : {};
    /* photos 是侧库，不属于主文档；normalize 前摘掉，别把 data URL 写进 starlog.v1 */
    const clean = isObj(data) ? clone(data) : {};
    delete clean.photos;
    const doc = normalize(clean);
    return {
      ok: true,
      errors: [],
      errorsTotal: 0,
      doc: doc,
      photos: photos,
      photoErrors: photoStats.invalid,
      summary: summarize(doc, photos),
    };
  }

  /* 按 id 对齐：一边有就留着；两边都有取 updatedAt 新的（相同就留 a）；
     demo: true 的记录照常去重，但不计入「新增」（tech-stack 6.5） */
  function mergeList(listA, listB, keys, stats) {
    const byB = Object.create(null);
    listB.forEach(function (item) {
      byB[item.id] = item;
    });
    const byA = Object.create(null);
    const out = [];

    listA.forEach(function (item) {
      byA[item.id] = item;
      const other = byB[item.id];
      if (!other) {
        out.push(clone(item));
        return;
      }
      if (num(other.updatedAt, 0) > num(item.updatedAt, 0)) {
        out.push(clone(other));
        stats[keys.updated] += 1;
      } else {
        out.push(clone(item));
        stats[keys.kept] += 1;
      }
    });

    listB.forEach(function (item) {
      if (byA[item.id]) return;
      out.push(clone(item));
      if (keys.demoAdded && item.demo) stats[keys.demoAdded] += 1;
      else stats[keys.added] += 1;
    });

    return out;
  }

  function mergeSettings(a, b) {
    const out = clone(a || defaultSettings());
    Object.keys(b || {}).forEach(function (key) {
      if (b[key] == null) return;
      out[key] = clone(b[key]);
    });
    return out;
  }

  function merge(a, b) {
    const left = normalize(a);
    const right = normalize(b);
    const stats = {
      added: 0,
      updated: 0,
      kept: 0,
      demoAdded: 0,
      typesAdded: 0,
      typesUpdated: 0,
      typesKept: 0,
      wishesAdded: 0,
      wishesUpdated: 0,
      wishesKept: 0,
    };
    const doc = clone(left);
    doc.v = SCHEMA;
    doc.sessions = mergeList(left.sessions, right.sessions, {
      added: 'added',
      updated: 'updated',
      kept: 'kept',
      demoAdded: 'demoAdded',
    }, stats);
    doc.customTypes = mergeList(left.customTypes, right.customTypes, {
      added: 'typesAdded',
      updated: 'typesUpdated',
      kept: 'typesKept',
    }, stats);
    doc.wishes = mergeList(left.wishes, right.wishes, {
      added: 'wishesAdded',
      updated: 'wishesUpdated',
      kept: 'wishesKept',
    }, stats).slice(0, MAX_WISHES);
    doc.settings = mergeSettings(left.settings, right.settings);
    return { doc: doc, stats: stats };
  }

  /* ---------- 8. 跨标签页同步 ---------- */
  const listeners = [];
  let storageBound = false;

  function bindStorageEvent() {
    if (storageBound) return;
    storageBound = true;
    if (typeof window === 'undefined' || !window.addEventListener) return;
    window.addEventListener('storage', function (event) {
      if (!event || event.key !== KEY) return;
      const info = { key: event.key, removed: event.newValue == null, doc: clone(read()) };
      listeners.slice().forEach(function (callback) {
        try {
          callback(info);
        } catch (err) {
          if (window.console) window.console.warn('[starlog] 外部变更回调出错', err);
        }
      });
    });
  }

  function onExternalChange(callback) {
    if (typeof callback !== 'function') return function () {};
    if (listeners.indexOf(callback) < 0) listeners.push(callback);
    bindStorageEvent();
    return function off() {
      const index = listeners.indexOf(callback);
      if (index >= 0) listeners.splice(index, 1);
    };
  }

  /* ---------- 9. 自测注入点 ---------- */
  /* 只给 _selftest.html 用：换掉底层 storage（模拟无痕模式 / 配额爆掉），传 null 恢复真实 storage */
  function setStorage(impl) {
    customStorage = impl || null;
    reset();
  }

  function reset() {
    state.doc = null;
    state.recovered = null;
    state.probed = false;
    state.available = true;
  }

  /* ---------- 10. 对外接口 ---------- */
  /* 启动时先探一次：页面一进来就知道能不能存（无痕模式 / 禁用 localStorage），
     不用等第一次 read() 才发现，顶部的常驻提示能早一步挂出来。 */
  try {
    probe();
  } catch (err) {
    state.available = false;
    state.probed = true;
  }

  SL.Store = {
    version: STORE_VERSION,
    KEY: KEY,
    SCHEMA: SCHEMA,
    MAX_IMPORT_BYTES: MAX_IMPORT_BYTES,
    MAX_LOCATION: MAX_LOCATION,
    MAX_WISHES: MAX_WISHES,
    MAX_PHOTO_IDS: MAX_PHOTO_IDS,
    WISH_METRICS: WISH_METRICS,
    WISH_PERIODS: WISH_PERIODS,
    TYPES: TYPES,
    PARTS: PARTS,
    STROKES: STROKES,
    WEATHER_CODES: WEATHER_CODES,
    YOGA_STYLES: YOGA_STYLES,
    METRIC_TYPES: METRIC_TYPES,
    TYPE_COLORS: TYPE_COLORS,
    QuotaError: StoreQuotaError,
    engine: LocalEngine,

    /* 可用性：无痕模式 / 禁用 localStorage 时为 false，页面要挂顶部常驻提示 */
    get available() {
      return ensureProbe();
    },
    /* 读到坏数据时的信息：{ key, reason, at, chars, saved }，没有就是 null */
    get recovered() {
      return clone(state.recovered);
    },

    probe: probe,
    read: read,
    write: write,
    defaults: function () {
      return defaultDoc();
    },
    normalize: normalize,
    migrate: migrate,

    addSession: addSession,
    addSessions: addSessions,
    updateSession: updateSession,
    removeSession: removeSession,
    getSession: getSession,
    getWish: getWish,
    updateSettings: updateSettings,
    addWish: addWish,
    updateWish: updateWish,
    removeWish: removeWish,
    reorderWish: reorderWish,
    normalizeWish: normalizeWish,
    sanitizePhotoMap: sanitizePhotoMap,
    markReveal: markReveal,
    peekReveal: peekReveal,
    clearReveal: clearReveal,

    addCustomType: addCustomType,
    updateCustomType: updateCustomType,
    removeCustomType: removeCustomType,
    archiveCustomType: archiveCustomType,
    getCustomType: getCustomType,
    metricUsage: metricUsage,

    exportDoc: exportDoc,
    exportText: exportText,
    exportFileName: exportFileName,
    parseImport: parseImport,
    merge: merge,

    onExternalChange: onExternalChange,

    _setStorage: setStorage,
    _reset: reset,
  };
})();
