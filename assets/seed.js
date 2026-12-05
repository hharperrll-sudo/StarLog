/* ==========================================================================
   星练 Starlog · 示例数据（SL.Seed）
   负责：第一次打开时灌入 10 周、34 条演示记录，让首页 / 日历 / 图表有东西看；
         并保证「清除示例」只删演示数据，不碰用户的真实记录。
   被谁用：page-index.js（Phase 8 起首访调 SL.Seed.ensure()）、设置页「清除示例」（Phase 17）、
           _selftest.html 与 sgcheck.html 的 S 段自测

   口径来自 specs/roadmap.md 的 Phase 5 与 specs/tech-stack.md 第 4 节：
   - 固定种子的伪随机（mulberry32 + 固定 SEED）：同一天生成两次，id 与数值完全一致，截图稳定；
   - 覆盖 5 个内置类型 + 1 个自定义类型（羽毛球），时间跨 10 周、最远 69 天前、最近就是今天；
   - 每条记录 demo: true；settings.demoCleared 为真时不再自动灌（清过就不再回来）；
   - 库里已经有记录（真实记录或上次灌的示例）时一律不灌，避免污染与重复；
   - 清除示例 = 删掉 demo: true 的记录 + 没人在用的示例自定义类型，然后写 demoCleared。

   三条设计取舍（为什么这么写）：
   1. 计划表（PLAN）手写、只有数值走随机：类型 / 部位 / 跨度必须是可断言的事实，
      不能交给随机数碰运气，否则「覆盖 6 个部位、10 周不断」这种验收项会时灵时不灵；
   2. id 写成 demo_<序号>_<类型>，不掺时间戳 —— 「同一状态下两次生成一致」这条靠它；
   3. createdAt / updatedAt 由 date + startTime 反推，不用 Date.now()，否则两次生成就对不上。

   这一层不认识 DOM，也不做格式化；只碰 SL.Store 的 read / write。
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const SEED_VERSION = '0.1.0';
  const RNG_SEED = 20251205; // 固定种子：日期钉在同一天，两次生成完全一样
  const WEEKS = 10;
  const CUSTOM_TYPE_ID = 'ct_demo_badminton';

  /* 天气码按「常见程度」重复放几遍，取出来才像真的（晴 / 多云占大头，雨雾少一点）。
     枚举本身以 store.js 的 WEATHER_CODES 为准，这里只决定出现频率。 */
  const WEATHER_POOL = [
    'clear',
    'partly',
    'cloudy',
    'partly',
    'clear',
    'overcast',
    'cloudy',
    'clear',
    'rain',
    'partly',
    'fog',
    'cloudy',
    'overcast',
    'rain',
    'clear',
    'partly',
  ];

  /* 每个部位一个动作池：一次训练取前 2–3 个，顺序固定，保证动作名覆盖够多 */
  const EXERCISES = {
    back: ['高位下拉', '坐姿划船', '单臂哑铃划船'],
    chest: ['卧推', '上斜哑铃卧推', '哑铃飞鸟'],
    shoulders: ['哑铃推举', '侧平举', '面拉'],
    arms: ['杠铃弯举', '绳索下压', '锤式弯举'],
    /* 腹部第一个动作带重量：自重动作不计容量（tech-stack 第 5 节），
       全给自重的部位在看板上会是一条 0 容量，示例数据不该这样 */
    core: ['绳索卷腹', '卷腹', '死虫'],
    legs: ['深蹲', '罗马尼亚硬拉', '腿弯举'],
  };

  /* 起始重量：故意带 2.5 / 7.5 这种小数，演示数据不能全是整数（roadmap Phase 5 风险项）。
     0 表示自重动作：计组数、不计容量（tech-stack 第 5 节）。 */
  const BASE_WEIGHT = {
    高位下拉: 42.5,
    坐姿划船: 35,
    单臂哑铃划船: 22.5,
    卧推: 52.5,
    上斜哑铃卧推: 17.5,
    哑铃飞鸟: 12.5,
    哑铃推举: 17.5,
    侧平举: 7.5,
    面拉: 22.5,
    杠铃弯举: 22.5,
    绳索下压: 27.5,
    锤式弯举: 12.5,
    深蹲: 72.5,
    罗马尼亚硬拉: 57.5,
    腿弯举: 32.5,
    卷腹: 0,
    死虫: 0,
    绳索卷腹: 22.5,
  };

  const START_TIMES = {
    strength: ['18:40', '19:10', '19:30', '20:00'],
    run: ['06:50', '07:10', '18:20', '19:00'],
    incline: ['18:30', '19:20', '20:00'],
    swim: ['12:30', '13:00', '19:20'],
    yoga: ['12:10', '18:30', '20:10'],
    custom: ['19:00', '20:00', '20:30'],
  };

  /* 每种运动的时长 / 热量 / 心率范围，按常识给（不是随机到离谱的数字） */
  const PROFILE = {
    strength: { minutes: [52, 78], calories: [320, 520], hr: [108, 132] },
    run: { minutes: [35, 55], calories: [280, 430], hr: [142, 166] },
    incline: { minutes: [40, 60], calories: [300, 430], hr: [138, 158] },
    swim: { minutes: [40, 55], calories: [340, 500], hr: [132, 152] },
    yoga: { minutes: [50, 60], calories: [170, 260], hr: [92, 112] },
    custom: { minutes: [60, 90], calories: [380, 600], hr: [118, 142] },
  };

  const YOGA_COURSES = ['流瑜伽 60 分钟', '普拉提器械 50 分钟', '阴瑜伽 75 分钟', '基础垫上 45 分钟'];

  /* ---------- 1. 计划表：34 条，10 周 -------------------------------- */
  /* daysAgo = 距今天数（0 = 今天）。每 7 天为一个周桶，每个桶至少 3 条，
     所以连续周（streakWeeks）是满的 10 周；daysAgo 9 出现两次，
     让日历星图上有「一天两练」的日子可演示（tech-stack 7.2 的 +N）。 */
  const PLAN = [
    { daysAgo: 0, type: 'run', variant: 'easy' },
    { daysAgo: 2, type: 'strength', part: 'back' },
    { daysAgo: 4, type: 'yoga', style: 'mat' },
    { daysAgo: 5, type: 'strength', part: 'arms' },
    { daysAgo: 7, type: 'strength', part: 'chest' },
    { daysAgo: 9, type: 'incline' },
    { daysAgo: 9, type: 'run', variant: 'tempo' },
    { daysAgo: 11, type: 'swim' },
    { daysAgo: 14, type: 'strength', part: 'legs' },
    { daysAgo: 16, type: 'run', variant: 'long' },
    { daysAgo: 18, type: 'custom' },
    { daysAgo: 20, type: 'strength', part: 'core' },
    { daysAgo: 21, type: 'strength', part: 'shoulders' },
    { daysAgo: 23, type: 'yoga', style: 'machine' },
    { daysAgo: 25, type: 'run', variant: 'easy' },
    { daysAgo: 28, type: 'strength', part: 'back' },
    { daysAgo: 30, type: 'swim' },
    { daysAgo: 32, type: 'incline' },
    { daysAgo: 35, type: 'strength', part: 'arms' },
    { daysAgo: 37, type: 'run', variant: 'tempo' },
    { daysAgo: 39, type: 'custom' },
    { daysAgo: 40, type: 'run', variant: 'easy' },
    { daysAgo: 42, type: 'strength', part: 'chest' },
    { daysAgo: 44, type: 'yoga', style: 'mat' },
    { daysAgo: 46, type: 'strength', part: 'core' },
    { daysAgo: 49, type: 'run', variant: 'long' },
    { daysAgo: 51, type: 'strength', part: 'legs' },
    { daysAgo: 53, type: 'swim' },
    { daysAgo: 56, type: 'strength', part: 'shoulders' },
    { daysAgo: 58, type: 'incline' },
    { daysAgo: 60, type: 'custom' },
    { daysAgo: 63, type: 'strength', part: 'back' },
    { daysAgo: 65, type: 'run', variant: 'easy' },
    { daysAgo: 67, type: 'yoga', style: 'mat' },
  ];

  /* 自定义类型：羽毛球。指标和 detail.values 的键一一对应（m_1 / m_2 / m_3）。
     demo: true 是给「清除示例」认的标记（未知字段 store 会原样保留）。 */
  const CUSTOM_TYPE = {
    id: CUSTOM_TYPE_ID,
    name: '羽毛球',
    color: '#E887B0',
    icon: 'target',
    archived: false,
    demo: true,
    metrics: [
      { id: 'm_1', name: '局数', unit: '局', type: 'number' },
      { id: 'm_2', name: '手感', unit: '', type: 'select', options: ['顺', '一般', '差'] },
      { id: 'm_3', name: '对手', unit: '', type: 'text' },
    ],
  };

  /* 少量备注，让记录列表不像模板生成器 */
  const NOTES = {
    3: '最后一组降了重量，明天缓一缓。',
    12: '换了新路线，坡比平时陡。',
    24: '状态不错，加了一组。',
  };

  /* ---------- 2. 固定种子伪随机 -------------------------------------- */
  /* mulberry32：32 位种子、实现十几行、序列稳定，够用且不用引入依赖 */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pick(list, rnd) {
    return list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];
  }

  function randInt(min, max, rnd) {
    return min + Math.floor(rnd() * (max - min + 1));
  }

  /* 按步长取小数（0.1 / 0.5），顺便抹掉 JS 的浮点毛刺：8.5 + 3×0.1 不能变成 8.799999 */
  function randStep(min, max, step, rnd) {
    const steps = Math.round((max - min) / step);
    return Math.round((min + Math.floor(rnd() * (steps + 1)) * step) * 10) / 10;
  }

  /* ---------- 3. 日期小工具（本地分量，禁止 toISOString） ---------------- */
  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function ymd(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function todayYmd() {
    return ymd(new Date());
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

  function addDays(dateStr, days) {
    const date = parseYmd(dateStr);
    if (!date) return null;
    return ymd(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
  }

  /* createdAt / updatedAt：由日期 + 开始时间反推，保证两次生成一模一样 */
  function stampOf(dateStr, timeStr) {
    const date = parseYmd(dateStr);
    if (!date) return 0;
    const parts = String(timeStr).split(':');
    const hours = +parts[0] || 0;
    const minutes = +parts[1] || 0;
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes).getTime();
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function round1(value) {
    return Math.round(value * 10) / 10;
  }

  /* ---------- 4. 各类型的 detail ------------------------------------- */
  function strengthDetail(part, rnd) {
    const pool = EXERCISES[part] || EXERCISES.back;
    const count = 2 + (rnd() < 0.5 ? 1 : 0); // 2–3 个动作
    const exercises = pool.slice(0, count).map(function (name) {
      const base = BASE_WEIGHT[name] || 0;
      const setCount = 3 + (rnd() < 0.4 ? 1 : 0); // 3–4 组
      const sets = [];
      for (let i = 0; i < setCount; i += 1) {
        /* 组间递增 2.5kg、偶尔再多 2.5 —— 看起来像真的在加重，而且重量不是整数 */
        const jitter = rnd() < 0.35 ? 2.5 : 0;
        const weight = base === 0 ? 0 : round1(base + i * 2.5 + jitter);
        const reps = base === 0 ? randInt(12, 20, rnd) : Math.max(4, 12 - i * 2 + randInt(0, 1, rnd));
        sets.push({ weight: weight, reps: reps });
      }
      return { name: name, sets: sets };
    });
    return { parts: [part], exercises: exercises };
  }

  function runDetail(variant, rnd) {
    if (variant === 'tempo') {
      return { avgSpeed: randStep(10, 11.2, 0.1, rnd), distance: randStep(6, 8, 0.1, rnd) };
    }
    if (variant === 'long') {
      return { avgSpeed: randStep(8.8, 9.6, 0.1, rnd), distance: randStep(10, 13, 0.1, rnd) };
    }
    return { avgSpeed: randStep(8.5, 9.4, 0.1, rnd), distance: randStep(5, 7, 0.1, rnd) };
  }

  function detailOf(plan, rnd) {
    if (plan.type === 'strength') return strengthDetail(plan.part, rnd);
    if (plan.type === 'run') return runDetail(plan.variant, rnd);
    if (plan.type === 'incline') {
      return {
        avgGrade: randInt(6, 12, rnd),
        avgSpeed: randStep(3.8, 4.8, 0.1, rnd),
        /* 3–5km 才是爬坡的常见量：再长时长就奔 100 分钟去了 */
        distance: randStep(3.2, 5, 0.1, rnd),
      };
    }
    if (plan.type === 'swim') {
      return {
        distance: randInt(24, 40, rnd) * 50, // 1200–2000m，50 的倍数才像泳池里数的
        poolLength: rnd() < 0.6 ? 50 : 25,
        avgSwolf: randInt(38, 48, rnd),
        stroke: pick(['freestyle', 'freestyle', 'breaststroke', 'medley'], rnd),
      };
    }
    if (plan.type === 'yoga') {
      return { style: plan.style || 'mat', course: pick(YOGA_COURSES, rnd) };
    }
    /* custom：键必须和 CUSTOM_TYPE.metrics 的 id 对上 */
    return {
      values: {
        m_1: randInt(2, 5, rnd),
        m_2: pick(['顺', '一般', '差'], rnd),
        m_3: pick(['老王', '阿哲', '球友 A'], rnd),
      },
    };
  }

  function weatherOf(rnd) {
    return { code: pick(WEATHER_POOL, rnd), tempC: randStep(4, 26, 0.5, rnd), auto: true };
  }

  /* 跑步 / 爬坡的时长由「距离 ÷ 平均速度」算出来，不另外随机：
     否则会出现「12 公里跑了 45 分钟」这种一眼假的数据。
     其余类型没有距离与速度的关系，仍在 PROFILE 的范围里取。 */
  function durationOf(type, detail, profile, rnd) {
    if (detail && detail.distance > 0 && detail.avgSpeed > 0) {
      return Math.round((detail.distance / detail.avgSpeed) * 60);
    }
    return randInt(profile.minutes[0], profile.minutes[1], rnd);
  }

  function buildSession(plan, today, rnd, index) {
    const type = plan.type;
    const profile = PROFILE[type];
    const date = addDays(today, -plan.daysAgo);
    const startTime = pick(START_TIMES[type], rnd);
    const detail = detailOf(plan, rnd);
    const durationMin = durationOf(type, detail, profile, rnd);
    const avgHr = randInt(profile.hr[0], profile.hr[1], rnd);
    /* 表现星：多数 3–4 星，偶尔 2 星 / 5 星 —— 平均表现才有起伏 */
    const perfRoll = rnd();

    return {
      id: 'demo_' + pad2(index + 1) + '_' + type,
      type: type,
      customTypeId: type === 'custom' ? CUSTOM_TYPE_ID : null,
      date: date,
      startTime: startTime,
      durationMin: durationMin,
      calories: randInt(profile.calories[0], profile.calories[1], rnd),
      avgHr: avgHr,
      maxHr: Math.min(200, avgHr + randInt(16, 34, rnd)),
      performance: perfRoll < 0.12 ? 2 : perfRoll < 0.4 ? 3 : perfRoll < 0.76 ? 4 : 5,
      weather: weatherOf(rnd),
      note: NOTES[index] || '',
      demo: true,
      createdAt: stampOf(date, startTime),
      updatedAt: stampOf(date, startTime),
      detail: detail,
    };
  }

  /* 展示顺序：date + startTime 倒序，和 Store 的排序口径一致；同刻按 id 兜底，保证稳定 */
  function compareSessions(a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.startTime !== b.startTime) return a.startTime < b.startTime ? 1 : -1;
    if (a.id === b.id) return 0;
    return a.id < b.id ? 1 : -1;
  }

  /* ---------- 5. 生成 ------------------------------------------------- */
  /* 纯函数：只吃 options.today，不读存储、不碰 DOM。
     同一个 today 生成两次，JSON 完全相同（S 段自测断言这一条）。 */
  function build(options) {
    const opts = options || {};
    const today = normalizeDate(opts.today) || todayYmd();
    const rnd = mulberry32(RNG_SEED);
    const sessions = PLAN.map(function (plan, index) {
      return buildSession(plan, today, rnd, index);
    });
    sessions.sort(compareSessions);
    return { customTypes: [clone(CUSTOM_TYPE)], sessions: sessions };
  }

  /* ---------- 6. 首访自动灌 ------------------------------------------- */
  /* 只在「库是空的、也没清过示例」时灌：
     - demoCleared 为真 → 清过就别再回来；
     - sessions 不为空 → 已有真实记录（或上次灌的示例），一条都不加，绝不污染。 */
  function ensure(options) {
    const store = SL.Store;
    if (!store) return { seeded: false, added: 0, reason: 'no-store' };

    const doc = store.read();
    if (doc.settings && doc.settings.demoCleared) {
      return { seeded: false, added: 0, reason: 'cleared' };
    }
    if (doc.sessions.length > 0) {
      return { seeded: false, added: 0, reason: 'occupied' };
    }

    const built = build(options);
    built.customTypes.forEach(function (type) {
      const taken = doc.customTypes.some(function (item) {
        return item.id === type.id;
      });
      if (!taken) doc.customTypes.push(type);
    });
    doc.sessions = built.sessions;
    store.write(doc);
    return { seeded: true, added: built.sessions.length, reason: 'seeded' };
  }

  /* ---------- 7. 清除示例 --------------------------------------------- */
  /* 只删 demo: true 的记录；示例自定义类型（demo: true）在没有记录引用时一起删掉，
     用户自己的类型（没有 demo 标记）永远不动。清完写 demoCleared，刷新不再自动生成。 */
  function clear() {
    const store = SL.Store;
    if (!store) return { removed: 0, kept: 0, customTypeRemoved: 0, reason: 'no-store' };

    const doc = store.read();
    const before = doc.sessions.length;
    doc.sessions = doc.sessions.filter(function (session) {
      return session.demo !== true;
    });
    const removed = before - doc.sessions.length;

    const used = Object.create(null);
    doc.sessions.forEach(function (session) {
      if (session.type === 'custom' && session.customTypeId) used[session.customTypeId] = true;
    });
    const typesBefore = doc.customTypes.length;
    doc.customTypes = doc.customTypes.filter(function (type) {
      if (type.demo !== true) return true;
      return !!used[type.id];
    });
    const customTypeRemoved = typesBefore - doc.customTypes.length;

    doc.settings.demoCleared = true;
    store.write(doc);
    return {
      removed: removed,
      kept: doc.sessions.length,
      customTypeRemoved: customTypeRemoved,
      reason: 'cleared',
    };
  }

  /* 给设置页判断「要不要显示清除示例」用 */
  function demoCount(doc) {
    let source = doc;
    if (!source || !Array.isArray(source.sessions)) {
      source = SL.Store ? SL.Store.read() : null;
    }
    const list = source && Array.isArray(source.sessions) ? source.sessions : [];
    return list.filter(function (session) {
      return session.demo === true;
    }).length;
  }

  /* ---------- 8. 对外接口 --------------------------------------------- */
  SL.Seed = {
    version: SEED_VERSION,
    SEED: RNG_SEED,
    WEEKS: WEEKS,
    /* 计划表只读副本：Phase 8 的看板和 S 段自测都靠它核对条数与跨度 */
    PLAN: PLAN.map(function (plan) {
      return Object.assign({}, plan);
    }),
    CUSTOM_TYPE_ID: CUSTOM_TYPE_ID,

    build: build,
    ensure: ensure,
    clear: clear,
    demoCount: demoCount,

    /* 示例自定义类型的副本（自测与设置页只读） */
    customType: function () {
      return clone(CUSTOM_TYPE);
    },
  };
})();
