/* ==========================================================================
   星练 Starlog · 自测运行器（SL.SelfTest）
   负责：在浏览器里跑数据层断言，把 PASS / FAIL 列出来
   被谁用：_selftest.html（正式自测页）与 sgcheck.html（开发入口，方便自动截图核对）

   A 段 = 存储层（Phase 2）、B 段 = 统计聚合（Phase 3）、C 段 = 训练建议（Phase 4）、
   D 段 = 图表基础件 + 日历星图（Phase 6 / 7）、S 段 = 示例数据（Phase 5）；
   E 段随 Phase 17 接入，现在只占一行说明，不写假结果。
   所有用例都在内存里的假 storage 上跑，绝不碰用户真实记录。
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});
  const S = SL.Store;

  /* ---------- 1. 运行器 ---------- */
  const suite = { groups: [], asserts: 0, fatal: null };
  let currentGroup = null;

  function msgOf(err) {
    if (!err) return '未知错误';
    if (err.message) return err.message;
    return String(err);
  }

  function short(value) {
    let text;
    try {
      text = JSON.stringify(value);
    } catch (err) {
      text = String(value);
    }
    if (text === undefined) text = String(value);
    return text.length > 90 ? text.slice(0, 90) + '…' : text;
  }

  function group(title, fn) {
    currentGroup = { title: title, tests: [] };
    suite.groups.push(currentGroup);
    fn();
    currentGroup = null;
  }

  /* 只登记，不执行：用例共用 SL.Store，必须一条跑完再跑下一条，
     否则异步用例 await 期间别的用例换掉 storage，读回来就是错的 */
  function test(name, fn) {
    if (!currentGroup) throw new Error('用例要写在 group() 里');
    currentGroup.tests.push({ name: name, fn: fn, pass: true, message: '', done: false });
  }

  function runOne(record) {
    return Promise.resolve()
      .then(function () {
        return record.fn();
      })
      .then(
        function () {
          record.pass = true;
          record.message = '';
          record.done = true;
        },
        function (err) {
          record.pass = false;
          record.message = msgOf(err);
          record.done = true;
        }
      );
  }

  function runGroups() {
    let chain = Promise.resolve();
    suite.groups.forEach(function (g) {
      g.tests.forEach(function (t) {
        chain = chain.then(function () {
          return runOne(t);
        });
      });
    });
    return chain;
  }

  function assert(condition, message) {
    suite.asserts += 1;
    if (!condition) throw new Error(message || '断言失败');
  }

  function eq(actual, expected, message) {
    suite.asserts += 1;
    if (actual !== expected) {
      throw new Error(message + '（实际 ' + short(actual) + '，期望 ' + short(expected) + '）');
    }
  }

  function deepEq(actual, expected, message) {
    suite.asserts += 1;
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a !== b) {
      throw new Error(message + '（实际 ' + short(actual) + '，期望 ' + short(expected) + '）');
    }
  }

  function throws(fn, expectedName, message) {
    suite.asserts += 1;
    let thrown = null;
    try {
      fn();
    } catch (err) {
      thrown = err;
    }
    if (!thrown) throw new Error(message + '（没有抛错）');
    if (expectedName) {
      const name = thrown.name || (thrown.constructor && thrown.constructor.name) || '';
      if (name !== expectedName) {
        throw new Error(message + '（抛的是 ' + name + '：' + msgOf(thrown) + '）');
      }
    }
    return thrown;
  }

  /* ---------- 2. 假 storage ---------- */
  /* 用例绝不写用户的 localStorage：每个用例换一个 FakeStorage，跑完再换回来 */
  function FakeStorage(options) {
    const opts = options || {};
    this.map = Object.create(null);
    this.failAll = !!opts.failAll;
    this.failSet = opts.failSet || null;
    this.ignoreWrites = !!opts.ignoreWrites;
  }

  FakeStorage.prototype.getItem = function (key) {
    if (this.failAll) throw new Error('storage 已禁用');
    return Object.prototype.hasOwnProperty.call(this.map, key) ? this.map[key] : null;
  };

  FakeStorage.prototype.setItem = function (key, value) {
    if (this.failAll) throw new Error('storage 已禁用');
    if (this.ignoreWrites) return;
    if (typeof this.failSet === 'function') this.failSet(key);
    else if (this.failSet) throw this.failSet;
    this.map[key] = String(value);
  };

  FakeStorage.prototype.removeItem = function (key) {
    if (this.failAll) throw new Error('storage 已禁用');
    delete this.map[key];
  };

  FakeStorage.prototype.key = function (index) {
    return Object.keys(this.map)[index] || null;
  };

  Object.defineProperty(FakeStorage.prototype, 'length', {
    get: function () {
      return Object.keys(this.map).length;
    },
  });

  function keysOf(fake) {
    return Object.keys(fake.map);
  }

  function brokenKeys(fake) {
    return keysOf(fake).filter(function (key) {
      return key.indexOf('starlog.broken.') === 0;
    });
  }

  function quotaError() {
    const err = new Error('模拟配额爆掉');
    err.name = 'QuotaExceededError';
    err.code = 22;
    return err;
  }

  /* 换 storage → 跑用例 → 换回来；用例返回 Promise 时等它跑完再换 */
  function withStore(options, fn) {
    const fake = new FakeStorage(options);
    S._setStorage(fake);
    const restore = function () {
      S._setStorage(null);
    };
    let out = null;
    try {
      out = fn(fake);
    } catch (err) {
      restore();
      throw err;
    }
    if (out && typeof out.then === 'function') {
      return out.then(
        function (value) {
          restore();
          return value;
        },
        function (err) {
          restore();
          throw err;
        }
      );
    }
    restore();
    return out;
  }

  function sampleSession(patch) {
    const base = {
      id: 's_test_1',
      type: 'strength',
      date: '2026-12-02',
      startTime: '19:30',
      durationMin: 60,
      performance: 4,
      detail: {
        parts: ['back'],
        exercises: [{ name: '高位下拉', sets: [{ weight: 50, reps: 12 }] }],
      },
    };
    return Object.assign(base, patch || {});
  }

  function makeStorageEvent(key, newValue) {
    try {
      return new StorageEvent('storage', { key: key, newValue: newValue, oldValue: null });
    } catch (err) {
      const event = document.createEvent('StorageEvent');
      event.initStorageEvent('storage', false, false, key, null, newValue, null, null);
      return event;
    }
  }

  /* ---------- 3. B 段 fixture ---------- */
  /* 固定 10 周 / 32 条，跨 2025-12-29 与 2026-01-01，钉死「今天」= 2026-01-18（周日）。
     时长、表现、部位都按手算排好，下面的断言写的是推算结果，不是从实现里抄出来的：
       all  32 条 / 2070 分       12w 32 条 / 2070 分
       30d  16 条 / 1080 分       ytd  9 条 /  615 分
     力量 13 条 / 870 分 / 27 组 / 12,640 kg */
  const FIXTURE_TODAY = '2026-01-18';

  const FIXTURE_ROWS = [
    /* [日期, 类型, 时长分钟, 表现星, 部位] */
    ['2025-11-10', 'strength', 60, 4, 'core'],
    ['2025-11-12', 'run', 60, 5],
    ['2025-11-14', 'incline', 60, 3],
    ['2025-11-17', 'strength', 60, 4, 'core'],
    ['2025-11-19', 'swim', 60, 4],
    ['2025-11-21', 'yoga', 60, 2],
    ['2025-11-24', 'strength', 60, 4, 'core'],
    ['2025-11-26', 'run', 60, 5],
    ['2025-11-28', 'incline', 60, 3],
    ['2025-12-01', 'strength', 60, 4, 'arms'],
    ['2025-12-03', 'strength', 60, 4, 'chest'],
    ['2025-12-05', 'swim', 60, 4],
    ['2025-12-08', 'strength', 60, 4, 'back'],
    ['2025-12-10', 'run', 60, 5],
    ['2025-12-12', 'yoga', 60, 2],
    ['2025-12-15', 'strength', 90, 4, 'shoulders'],
    ['2025-12-20', 'strength', 60, 4, 'legs'],
    ['2025-12-21', 'run', 90, 5],
    ['2025-12-22', 'incline', 60, 3],
    ['2025-12-24', 'strength', 90, 4, 'shoulders'],
    ['2025-12-27', 'swim', 60, 4],
    ['2025-12-29', 'run', 45, 5],
    ['2025-12-31', 'incline', 60, 3],
    ['2026-01-02', 'strength', 90, 4, 'chest'],
    ['2026-01-04', 'strength', 60, 4, 'legs'],
    ['2026-01-06', 'run', 60, 5],
    ['2026-01-08', 'strength', 60, 4, 'back'],
    ['2026-01-10', 'incline', 90, 3],
    ['2026-01-12', 'custom', 90, 5],
    ['2026-01-14', 'strength', 60, 4, 'chest'],
    ['2026-01-16', 'yoga', 60, 2],
    ['2026-01-18', 'custom', 45, 5],
  ];

  function fixtureOptions(patch) {
    return Object.assign({ today: FIXTURE_TODAY, weekStartsOn: 1 }, patch || {});
  }

  function fixtureDetail(row) {
    const date = row[0];
    const type = row[1];
    const part = row[4];
    if (type === 'strength') {
      /* 2026-01-04 那条故意给两个动作、3 组，验证「一组都不漏」 */
      if (date === '2026-01-04') {
        return {
          parts: [part],
          exercises: [
            { name: '深蹲', sets: [{ weight: 100, reps: 5 }, { weight: 100, reps: 5 }] },
            { name: '腿弯举', sets: [{ weight: 30, reps: 12 }] },
          ],
        };
      }
      return {
        parts: [part],
        exercises: [{ name: '主项', sets: [{ weight: 50, reps: 10 }, { weight: 55, reps: 8 }] }],
      };
    }
    if (type === 'run') return { avgSpeed: 9.4, distance: 6.2 };
    if (type === 'incline') return { avgGrade: 8, avgSpeed: 4.2, distance: 5.1 };
    if (type === 'swim') return { distance: 1500, poolLength: 50, avgSwolf: 42, stroke: 'freestyle' };
    if (type === 'yoga') return { style: 'mat', course: '流瑜伽 60 分钟' };
    return { values: { m_1: 3 } };
  }

  function fixtureSessions() {
    return FIXTURE_ROWS.map(function (row, index) {
      return {
        id: 'fx_' + (index + 1),
        type: row[1],
        date: row[0],
        startTime: '19:30',
        durationMin: row[2],
        performance: row[3],
        calories: row[1] === 'run' ? 300 : null,
        customTypeId: row[1] === 'custom' ? 'ct_test' : null,
        demo: false,
        note: '',
        createdAt: 1,
        updatedAt: 1,
        detail: fixtureDetail(row),
      };
    });
  }

  function fixtureInRange(kind) {
    const range = SL.Stats.rangeOf(kind, fixtureOptions());
    return fixtureSessions().filter(function (session) {
      return SL.Stats.inRange(session, range);
    });
  }

  function minutesOf(sessions) {
    return sessions.reduce(function (total, session) {
      return total + session.durationMin;
    }, 0);
  }

  /* ---------- 4. C 段 fixture：训练建议 ---------- */
  /* 「今天」固定 2026-01-18（周日），本周 = 01-12（周一）至 01-18。
     默认一条力量记录 = 1 组 100 kg × 10 次 = 1,000 kg 容量，方便手算。 */
  const RULES_TODAY = '2026-01-18';

  function cSession(date, type, options) {
    const opts = options || {};
    const session = {
      id: 'c_' + date + '_' + type + (opts.tag || ''),
      type: type,
      date: date,
      startTime: '19:30',
      durationMin: opts.minutes == null ? 60 : opts.minutes,
      performance: opts.perf == null ? 4 : opts.perf,
      calories: null,
      demo: false,
      note: '',
      createdAt: 1,
      updatedAt: 1,
      detail: opts.detail || {},
    };
    if (type === 'strength' && !opts.detail) {
      session.detail = {
        parts: opts.parts || [],
        exercises: [{ name: '主项', sets: [{ weight: 100, reps: 10 }] }],
      };
    }
    if (type === 'run' && !opts.detail) session.detail = { avgSpeed: 9.4, distance: 6.2 };
    if (type === 'yoga' && !opts.detail) session.detail = { style: 'mat', course: '流瑜伽' };
    return session;
  }

  function cDoc(sessions, settings) {
    return {
      v: 1,
      settings: Object.assign(
        {
          weeklyGoalCount: 4,
          weeklyGoalMinutes: 180,
          weekStartsOn: 1,
          autoWeather: false,
          lastBackupAt: null,
          demoCleared: false,
        },
        settings || {}
      ),
      customTypes: [],
      sessions: sessions,
    };
  }

  function buildRules(sessions, options) {
    const opts = options || {};
    return SL.Rules.build(cDoc(sessions, opts.settings), {
      today: opts.today || RULES_TODAY,
      weekStartsOn: 1,
    });
  }

  function idsOf(cards) {
    return cards.map(function (card) {
      return card.id;
    });
  }

  function hasRule(cards, id) {
    return idsOf(cards).indexOf(id) >= 0;
  }

  function findRule(cards, id) {
    const found = cards.filter(function (card) {
      return card.id === id;
    });
    return found.length ? found[0] : null;
  }

  /* ---------- 5. S 段 fixture：示例数据（Phase 5） ---------- */
  /* 「今天」钉在 2026-01-18（周日）：每个 7 天桶正好落进一个周一到周日的自然周，
     streakWeeks 才能精确断言成 10，rangeOf('30d') 的条数也才是定值。 */
  const SEED_TODAY = '2026-01-18';

  function seedBuild() {
    return SL.Seed.build({ today: SEED_TODAY });
  }

  function seedDoc() {
    const built = seedBuild();
    const doc = cDoc(built.sessions);
    doc.customTypes = built.customTypes;
    return doc;
  }

  function typeCounts(sessions) {
    const out = Object.create(null);
    sessions.forEach(function (session) {
      out[session.type] = (out[session.type] || 0) + 1;
    });
    return out;
  }

  function dateCounts(sessions) {
    const out = Object.create(null);
    sessions.forEach(function (session) {
      out[session.date] = (out[session.date] || 0) + 1;
    });
    return out;
  }

  /* ---------- 6. D 段 fixture：图表（Phase 6） ---------- */
  /* 图表要量真实像素宽，所以挂一个定宽容器：放在贴边的 0 高度 stage 里，
     不进页面排版（也就不会把 check_design 的「超出屏幕」量出来），宽度仍是真实的 */
  function chartStage() {
    let stage = document.getElementById('sl-selftest-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.id = 'sl-selftest-stage';
      stage.style.cssText =
        'position:absolute;left:0;top:0;width:100%;height:0;overflow:hidden;pointer-events:none;';
      document.body.appendChild(stage);
    }
    return stage;
  }

  function chartHost(width) {
    const host = document.createElement('div');
    host.style.width = (width || 320) + 'px';
    chartStage().appendChild(host);
    return host;
  }

  function dropHost(host) {
    if (host && host.parentNode) host.parentNode.removeChild(host);
    const stage = document.getElementById('sl-selftest-stage');
    if (stage && !stage.childElementCount) stage.parentNode.removeChild(stage);
  }

  /* 记录页表单的最小 DOM：字段名和 log.html 一致，但不依赖整页 */
  function logFormHost() {
    const form = document.createElement('form');
    form.innerHTML = [
      '<button type="button" class="chip is-active" data-type="strength" aria-pressed="true">力量</button>',
      '<button type="button" class="chip" data-type="run" aria-pressed="false">跑步</button>',
      '<input data-field="date">',
      '<input data-field="startTime">',
      '<input data-field="durationMin">',
      '<input data-field="calories">',
      '<input data-field="avgHr">',
      '<input data-field="maxHr">',
      '<textarea data-field="note"></textarea>',
      '<div data-field="performance" data-value="3">',
      '<button type="button" class="perf-btn" data-perf="1" aria-checked="false" tabindex="-1"></button>',
      '<button type="button" class="perf-btn" data-perf="2" aria-checked="false" tabindex="-1"></button>',
      '<button type="button" class="perf-btn is-on" data-perf="3" aria-checked="true" tabindex="0"></button>',
      '<button type="button" class="perf-btn" data-perf="4" aria-checked="false" tabindex="-1"></button>',
      '<button type="button" class="perf-btn" data-perf="5" aria-checked="false" tabindex="-1"></button>',
      '<span data-perf-label></span>',
      '</div>',
      '<span data-error-for="date" hidden></span>',
      '<span data-error-for="startTime" hidden></span>',
      '<span data-error-for="durationMin" hidden></span>',
      '<span data-error-for="calories" hidden></span>',
      '<span data-error-for="avgHr" hidden></span>',
      '<span data-error-for="maxHr" hidden></span>',
      '<span data-error-for="performance" hidden></span>',
      '<span data-error-for="note" hidden></span>',
      '<p data-log-status hidden></p>',
      '<div data-weather-block>',
      '<select data-weather-code><option value="">不填</option><option value="clear">晴</option><option value="partly">多云</option><option value="cloudy">阴</option><option value="overcast">闷 / 霾</option><option value="rain">雨</option><option value="storm">雷雨</option><option value="snow">雪</option><option value="fog">雾</option></select>',
      '<input data-weather-temp type="number">',
      '<button type="button" data-weather-auto><span data-weather-auto-label>自动获取</span></button>',
      '<p data-weather-status></p>',
      '</div>',
    ].join('');
    document.body.appendChild(form);
    return form;
  }

  function strengthFormHost() {
    const form = logFormHost();
    const wrap = document.createElement('div');
    wrap.setAttribute('data-field', 'strength');
    wrap.setAttribute('tabindex', '-1');
    wrap.innerHTML = [
      '<button type="button" class="chip part-chip" data-part="back" aria-pressed="false">背部</button>',
      '<button type="button" class="chip part-chip" data-part="chest" aria-pressed="false">胸部</button>',
      '<button type="button" class="chip part-chip" data-part="shoulders" aria-pressed="false">肩部</button>',
      '<button type="button" class="chip part-chip" data-part="arms" aria-pressed="false">手臂</button>',
      '<button type="button" class="chip part-chip" data-part="core" aria-pressed="false">腹部</button>',
      '<button type="button" class="chip part-chip" data-part="legs" aria-pressed="false">臀腿</button>',
      '<div data-exercises></div>',
      '<p data-ex-empty></p>',
      '<div class="strength-total">',
      '<span>总组数 <b data-strength-sets>0</b> 组</span>',
      '<span>总容量 <b data-strength-volume>0</b> kg</span>',
      '<span data-strength-note></span>',
      '</div>',
      '<span data-error-for="strength" hidden></span>',
      '<datalist data-ex-names></datalist>',
    ].join('');
    form.appendChild(wrap);
    return form;
  }

  function customFormHost() {
    const form = logFormHost();
    const wrap = document.createElement('div');
    wrap.innerHTML = [
      '<span data-custom-types></span>',
      '<div data-field="custom" data-custom-section hidden>',
      '<span data-custom-badge></span>',
      '<p data-custom-hint></p>',
      '<div data-custom-fields></div>',
      '<span data-error-for="custom" hidden></span>',
      '</div>',
    ].join('');
    form.appendChild(wrap);
    return form;
  }

  function cardioFormHost() {
    const form = logFormHost();
    const wrap = document.createElement('div');
    wrap.innerHTML = [
      '<button type="button" class="chip" data-type="incline" aria-pressed="false">爬坡</button>',
      '<button type="button" class="chip" data-type="swim" aria-pressed="false">游泳</button>',
      '<span data-type-hint></span>',
      '<div data-field="incline" data-cardio-section="incline" hidden>',
      '<input data-cardio-field="distance">',
      '<input data-cardio-field="avgGrade">',
      '<input data-cardio-field="avgSpeed">',
      '<span data-summary="incline-distance"></span>',
      '<span data-summary="incline-grade"></span>',
      '<span data-summary="incline-climb"></span>',
      '</div>',
      '<div data-field="run" data-cardio-section="run" hidden>',
      '<input data-cardio-field="distance">',
      '<input data-cardio-field="avgSpeed">',
      '<input data-cardio-field="pace">',
      '<span data-summary="run-distance"></span>',
      '<span data-summary="run-pace"></span>',
      '<span data-summary="run-speed"></span>',
      '</div>',
      '<div data-field="swim" data-cardio-section="swim" hidden>',
      '<input data-cardio-field="distance">',
      '<input data-cardio-field="avgSwolf">',
      '<button type="button" data-pool="25" aria-pressed="true">25 m</button>',
      '<button type="button" data-pool="50" aria-pressed="false">50 m</button>',
      '<button type="button" data-pool="custom" aria-pressed="false">自定义</button>',
      '<label data-pool-custom hidden><input data-cardio-field="poolLength"></label>',
      '<button type="button" data-stroke="freestyle" aria-pressed="true">自由泳</button>',
      '<button type="button" data-stroke="breaststroke" aria-pressed="false">蛙泳</button>',
      '<span data-summary="swim-distance"></span>',
      '<span data-summary="swim-laps"></span>',
      '<span data-summary="swim-swolf"></span>',
      '</div>',
      '<span data-error-for="incline" hidden></span>',
      '<span data-error-for="run" hidden></span>',
      '<span data-error-for="swim" hidden></span>',
      '<p data-log-status hidden></p>',
    ].join('');
    form.appendChild(wrap);
    return form;
  }

  function waitFor(predicate, timeout) {
    const limit = Date.now() + (timeout || 1000);
    return new Promise(function (resolve) {
      function tick() {
        let ok = false;
        try {
          ok = !!predicate();
        } catch (err) {
          ok = false;
        }
        if (ok) return resolve(true);
        if (Date.now() > limit) return resolve(false);
        setTimeout(tick, 40);
      }
      tick();
    });
  }

  function svgOf(host) {
    return host.querySelector('svg');
  }

  function chartData(values) {
    return values.map(function (value, index) {
      return { label: '第 ' + (index + 1) + ' 周', value: value };
    });
  }

  function dAttrs(nodes, fn) {
    Array.prototype.forEach.call(nodes, function (node) {
      fn(node.getAttribute('d') || '', node);
    });
  }

  /* ---------- 4. 用例：A 段存储层 + B 段统计聚合 ---------- */
  function defineGroups() {
    group('A1 · 默认文档与读写', function () {
      test('空库读出来是合法的默认文档', function () {
        withStore(null, function () {
          const doc = S.read();
          eq(doc.v, 1, 'v 应为 1');
          deepEq(doc.sessions, [], 'sessions 应为空数组');
          deepEq(doc.customTypes, [], 'customTypes 应为空数组');
          eq(doc.settings.weeklyGoalCount, 4, '默认每周 4 次');
          eq(doc.settings.weeklyGoalMinutes, 180, '默认每周 180 分钟');
          eq(doc.settings.weekStartsOn, 1, '默认周一开头');
          eq(doc.settings.autoWeather, false, '默认关闭自动天气');
          eq(doc.settings.demoCleared, false, '默认没清过示例');
        });
      });

      test('空库只读不写：存储里不凭空出现文档', function () {
        withStore(null, function (fake) {
          S.read();
          eq(fake.getItem(S.KEY), null, '读空库不应该写 starlog.v1');
        });
      });

      test('新增 1 条后能读回，计数为 1', function () {
        withStore(null, function (fake) {
          const created = S.addSession(sampleSession());
          eq(created.id, 's_test_1', 'id 应保留传入值');
          assert(typeof created.createdAt === 'number', 'createdAt 应是数字');
          const back = S.read();
          eq(back.sessions.length, 1, '读回来应有 1 条');
          eq(back.sessions[0].id, 's_test_1', 'id 应一致');
          assert(fake.getItem(S.KEY) !== null, '应写进 starlog.v1');
        });
      });

      test('新增时补全缺省字段', function () {
        withStore(null, function () {
          const created = S.addSession({ type: 'run', date: '2026-12-03' });
          assert(/^s_\d+_[0-9a-f]{4}$/.test(created.id), '缺 id 时应生成 s_<毫秒>_<4 位>，实际 ' + created.id);
          assert(/^([01]\d|2[0-3]):[0-5]\d$/.test(created.startTime), 'startTime 应是 HH:mm，实际 ' + created.startTime);
          eq(created.durationMin, 0, '缺时长补 0');
          eq(created.performance, 3, '缺表现补 3 星');
          eq(created.note, '', '缺备注补空串');
          eq(created.demo, false, '缺 demo 补 false');
          eq(created.customTypeId, null, 'customTypeId 缺省为 null');
          eq(created.weather, null, '没天气就是 null');
          deepEq(created.detail, { avgSpeed: null, distance: null }, 'run 的 detail 补默认结构');
        });
      });

      test('更新后 updatedAt 变大，内容读回一致', function () {
        withStore(null, function () {
          const created = S.addSession(sampleSession());
          const updated = S.updateSession(created.id, { note: '今天状态好', durationMin: 75 });
          assert(updated !== null, '更新应返回记录');
          assert(updated.updatedAt > created.updatedAt, 'updatedAt 应严格变大');
          eq(updated.createdAt, created.createdAt, 'createdAt 不动');
          const back = S.read().sessions[0];
          eq(back.note, '今天状态好', '备注应读回');
          eq(back.durationMin, 75, '时长应读回');
        });
      });

      test('更新不存在的 id：返回 null，不改计数', function () {
        withStore(null, function () {
          S.addSession(sampleSession());
          eq(S.updateSession('s_nope', { note: 'x' }), null, '应返回 null');
          eq(S.read().sessions.length, 1, '计数不应变化');
        });
      });

      test('删除后计数归零；删不存在的 id 返回 false', function () {
        withStore(null, function () {
          S.addSession(sampleSession());
          eq(S.removeSession('s_nope'), false, '删不存在应返回 false');
          eq(S.read().sessions.length, 1, '计数不应变化');
          eq(S.removeSession('s_test_1'), true, '删存在的应返回 true');
          eq(S.read().sessions.length, 0, '删完计数应为 0');
        });
      });

      test('getSession 给的是副本，改它不影响存储', function () {
        withStore(null, function () {
          S.addSession(sampleSession({ note: '原件' }));
          const copy = S.getSession('s_test_1');
          copy.note = '改副本';
          eq(S.getSession('s_test_1').note, '原件', '存储里的记录不应被副本改动');
          eq(S.getSession('s_nope'), null, '不存在返回 null');
        });
      });

      test('updateSettings 合并设置并落库', function () {
        withStore(null, function () {
          const settings = S.updateSettings({ weeklyGoalCount: 5 });
          eq(settings.weeklyGoalCount, 5, '目标次数应更新');
          eq(settings.weeklyGoalMinutes, 180, '没传的字段保持默认');
          eq(S.read().settings.weeklyGoalCount, 5, '读回来也是 5');
        });
      });
    });

    group('A2 · normalize：补字段、过滤枚举、去重', function () {
      test('非法 type 的记录被丢弃，合法的留下', function () {
        const doc = S.normalize({
          sessions: [sampleSession({ id: 'a' }), sampleSession({ id: 'b', type: 'not-a-sport' })],
        });
        eq(doc.sessions.length, 1, '只留合法的 1 条');
        eq(doc.sessions[0].id, 'a', '留的是合法那条');
      });

      test('缺 id 或缺日期的记录被丢弃', function () {
        const doc = S.normalize({
          sessions: [
            sampleSession({ id: '  ' }),
            sampleSession({ id: 'c', date: '2026-02-30' }),
            sampleSession({ id: 'd', date: '12/03/2026' }),
          ],
        });
        eq(doc.sessions.length, 0, '三条都不合法');
      });

      test('部位过滤非法值并去重', function () {
        const doc = S.normalize({
          sessions: [sampleSession({ detail: { parts: ['back', 'legs', 'back', 'wings'], exercises: [] } })],
        });
        deepEq(doc.sessions[0].detail.parts, ['back', 'legs'], '只留合法且去重');
      });

      test('表现星夹到 1–5，缺失补 3', function () {
        const doc = S.normalize({
          sessions: [
            sampleSession({ id: 'a', performance: 9 }),
            sampleSession({ id: 'b', performance: 0 }),
            sampleSession({ id: 'c', performance: undefined }),
          ],
        });
        eq(doc.sessions.length, 3, '三条都在');
        eq(doc.sessions[0].performance, 5, '9 夹到 5');
        eq(doc.sessions[1].performance, 1, '0 夹到 1');
        eq(doc.sessions[2].performance, 3, '缺省补 3');
      });

      test('未知字段保留，不静默丢弃', function () {
        const doc = S.normalize({ sessions: [sampleSession({ feel: '很顺', mood: 5 })], futureFlag: 'x' });
        eq(doc.sessions[0].feel, '很顺', 'session 上的未知字段要留着');
        eq(doc.sessions[0].mood, 5, 'session 上的心情字段要留着');
        eq(doc.futureFlag, 'x', '文档上的未知字段要留着');
      });

      test('重复 id 去重，留 updatedAt 新的那条', function () {
        const doc = S.normalize({
          sessions: [
            sampleSession({ id: 'dup', note: '旧的', updatedAt: 100 }),
            sampleSession({ id: 'dup', note: '新的', updatedAt: 200 }),
          ],
        });
        eq(doc.sessions.length, 1, '同 id 只留一条');
        eq(doc.sessions[0].note, '新的', '留 updatedAt 更新的');
      });

      test('settings 合法才留，越界回落', function () {
        const doc = S.normalize({
          settings: { weeklyGoalCount: 99, weeklyGoalMinutes: -5, weekStartsOn: 0, autoWeather: 'nope', lastBackupAt: 5 },
        });
        eq(doc.settings.weeklyGoalCount, 14, '99 夹到上限 14');
        eq(doc.settings.weeklyGoalMinutes, 0, '负数夹到 0');
        eq(doc.settings.weekStartsOn, 0, '周日起始是合法的 0');
        eq(doc.settings.autoWeather, false, '非法布尔值回落默认 false');
        eq(doc.settings.lastBackupAt, null, '不是字符串的备份时间回落 null');
      });

      test('天气：合法码留下，非法码整段丢弃', function () {
        const ok = S.normalize({
          sessions: [sampleSession({ id: 'a', weather: { code: 'rain', tempC: 18.26, auto: true } })],
        });
        deepEq(ok.sessions[0].weather, { code: 'rain', tempC: 18.3, auto: true }, '保留并留 1 位小数');
        const bad = S.normalize({
          sessions: [sampleSession({ id: 'b', weather: { code: 'hail', tempC: 3 } })],
        });
        eq(bad.sessions[0].weather, null, '不认识的天气码整段丢掉');
      });

      test('自定义类型：指标过滤与颜色预设', function () {
        const doc = S.normalize({
          customTypes: [
            {
              id: 'ct_1',
              name: '羽毛球',
              color: 'red',
              updatedAt: 1,
              metrics: [
                { id: 'm_1', name: '局数', type: 'number', unit: '局' },
                { id: 'm_2', name: '手感', type: 'select', options: ['顺', '一般', '差'] },
              ],
            },
          ],
        });
        eq(doc.customTypes.length, 1, '类型保留');
        eq(doc.customTypes[0].color, '#E887B0', '非法颜色回落预设色');
        eq(doc.customTypes[0].metrics.length, 2, '两个指标都在');
        eq(doc.customTypes[0].metrics[1].type, 'select', 'select 类型保留');
        deepEq(doc.customTypes[0].metrics[1].options, ['顺', '一般', '差'], '选项保留');
      });
    });

    group('A3 · migrate：链式、幂等、不改入参', function () {
      test('v0 的旧字段名搬到 v1', function () {
        const legacy = {
          v: 0,
          logs: [{ id: 's_1', type: 'strength', date: '2026-01-05' }],
          types: [{ id: 'ct_1', name: '羽毛球', updatedAt: 1 }],
          config: { weeklyGoalCount: 5 },
        };
        const doc = S.migrate(legacy);
        eq(doc.v, 1, '迁移后 v = 1');
        eq(doc.sessions.length, 1, 'logs → sessions');
        eq(doc.customTypes.length, 1, 'types → customTypes');
        eq(doc.settings.weeklyGoalCount, 5, 'config → settings');
        eq(doc.logs, undefined, '旧字段要删掉');
        eq(doc.types, undefined, '旧类型字段要删掉');
        eq(doc.config, undefined, '旧设置字段要删掉');
      });

      test('迁移幂等：跑第二遍完全一样', function () {
        const first = S.migrate({ v: 0, logs: [{ id: 's_1', type: 'run', date: '2026-01-05' }] });
        const second = S.migrate(first);
        deepEq(second, first, '第二次迁移不应改变文档');
      });

      test('不改入参', function () {
        const input = { v: 0, logs: [{ id: 's_1' }], config: { weeklyGoalCount: 5 } };
        S.migrate(input);
        eq(input.v, 0, '入参 v 不变');
        eq(input.logs.length, 1, '入参 logs 还在');
        eq(input.config.weeklyGoalCount, 5, '入参 config 还在');
      });

      test('没有 v 的文档按 0 处理', function () {
        const doc = S.migrate({ records: [{ id: 's_2', type: 'swim', date: '2026-01-06' }] });
        eq(doc.v, 1, '补上 v = 1');
        eq(doc.sessions.length, 1, 'records → sessions');
      });

      test('未来版本（v > 1）原样保留', function () {
        const doc = S.migrate({ v: 3, sessions: [], futureThing: 1 });
        eq(doc.v, 3, '不擅自降级');
        eq(doc.futureThing, 1, '未来字段保留');
      });
    });

    group('A4 · 坏数据自愈', function () {
      test('坏 JSON：读不抛错，返回空文档', function () {
        withStore(null, function (fake) {
          fake.setItem(S.KEY, '"{坏 JSON');
          const doc = S.read();
          deepEq(doc.sessions, [], '坏数据当作空库');
          eq(doc.v, 1, '返回的是合法默认文档');
        });
      });

      test('坏 JSON 原文另存为 starlog.broken.<时间戳>', function () {
        withStore(null, function (fake) {
          fake.setItem(S.KEY, '"{坏 JSON');
          S.read();
          const keys = brokenKeys(fake);
          eq(keys.length, 1, '应生成一个 broken 键');
          assert(/^starlog\.broken\.\d+$/.test(keys[0]), '键名形如 starlog.broken.<时间戳>，实际 ' + keys[0]);
          eq(fake.getItem(keys[0]), '"{坏 JSON', '另存的是原始串');
        });
      });

      test('recovered 标记带键名与原因', function () {
        withStore(null, function (fake) {
          fake.setItem(S.KEY, 'not json at all');
          S.read();
          const info = S.recovered;
          assert(info && info.key, 'recovered 应有 key');
          assert(/JSON/.test(info.reason), '原因要说明 JSON 解析失败，实际 ' + info.reason);
        });
      });

      test('顶层是数组也按坏数据处理', function () {
        withStore(null, function (fake) {
          fake.setItem(S.KEY, '[1,2,3]');
          const doc = S.read();
          eq(doc.sessions.length, 0, '当作空库');
          eq(brokenKeys(fake).length, 1, '也另存了一份');
        });
      });

      test('正常读之后 recovered 是空的', function () {
        withStore(null, function () {
          eq(S.recovered, null, '一开始没有 recovered');
          S.read();
          eq(S.recovered, null, '正常读不受影响');
        });
      });
    });

    group('A5 · 导入 parseImport', function () {
      test('合法外壳：ok，条数与日期范围正确', function () {
        const text = JSON.stringify({
          app: 'starlog',
          schema: 1,
          exportedAt: '2026-12-02T23:40:00+08:00',
          data: {
            settings: { weeklyGoalCount: 5 },
            customTypes: [],
            sessions: [
              { id: 's_1', type: 'strength', date: '2026-11-01' },
              { id: 's_2', type: 'run', date: '2026-12-03' },
            ],
          },
        });
        const result = S.parseImport(text);
        eq(result.ok, true, '应导入成功');
        eq(result.doc.sessions.length, 2, '两条记录');
        eq(result.summary.dateFrom, '2026-11-01', '最早日期');
        eq(result.summary.dateTo, '2026-12-03', '最晚日期');
        eq(result.doc.settings.weeklyGoalCount, 5, '设置带过来了');
      });

      test('裸 data 也能导入，缺的字段补默认', function () {
        const result = S.parseImport(
          JSON.stringify({ sessions: [{ id: 's_1', type: 'run', date: '2026-12-03' }] })
        );
        eq(result.ok, true, '裸 data 应成功');
        eq(result.doc.sessions[0].durationMin, 0, '缺时长补 0');
        eq(result.doc.sessions[0].performance, 3, '缺表现补 3');
        eq(result.doc.settings.weeklyGoalCount, 4, '缺 settings 用默认');
      });

      test('缺 sessions 数组：ok=false，原因点明 sessions', function () {
        const result = S.parseImport(JSON.stringify({ data: { settings: {} } }));
        eq(result.ok, false, '应拒绝');
        assert(
          result.errors.join(' ').indexOf('sessions') >= 0,
          '错误里要点明 sessions，实际 ' + result.errors.join(' ')
        );
        eq(result.doc, null, '不返回半成品文档');
      });

      test('缺字段的记录逐条报错（带序号）', function () {
        const result = S.parseImport(
          JSON.stringify({
            sessions: [
              { type: 'run', date: '2026-12-03' },
              { id: 's_2', type: 'run', date: '2026-13-03' },
              { id: 's_3', type: 'dance', date: '2026-12-04' },
            ],
          })
        );
        eq(result.ok, false, '应拒绝');
        eq(result.errorsTotal, 3, '三条各一条原因');
        assert(result.errors[0].indexOf('第 1 条') === 0, '第 1 条要有序号，实际 ' + result.errors[0]);
        assert(result.errors[2].indexOf('不认识') >= 0, '非法类型要说不认识，实际 ' + result.errors[2]);
      });

      test('空文本 / 坏 JSON / 顶层数组：都被拒且有原因', function () {
        const empty = S.parseImport('   ');
        eq(empty.ok, false, '空文本应拒绝');
        assert(empty.errors[0].indexOf('空') >= 0, '原因要说文件空，实际 ' + empty.errors[0]);

        const bad = S.parseImport('{oops');
        eq(bad.ok, false, '坏 JSON 应拒绝');
        assert(bad.errors[0].indexOf('JSON') >= 0, '原因要说 JSON，实际 ' + bad.errors[0]);

        const arr = S.parseImport('[1,2]');
        eq(arr.ok, false, '顶层数组应拒绝');
      });

      test('超过大小上限被拒', function () {
        const huge = '{"sessions":[]' + ' '.repeat(1024 * 1024) + '}';
        const result = S.parseImport(huge, { maxBytes: 1024 });
        eq(result.ok, false, '应拒绝');
        assert(result.errors.join(' ').indexOf('上限') >= 0, '原因要说超过上限，实际 ' + result.errors.join(' '));
      });

      test('外壳 app 不是 starlog 时拒绝', function () {
        const result = S.parseImport(JSON.stringify({ app: 'other', schema: 1, data: { sessions: [] } }));
        eq(result.ok, false, '应拒绝');
        assert(result.errors.join(' ').indexOf('不是星练') >= 0, '原因要说不是星练的备份');
      });

      test('customTypes / settings 类型不对时拒绝', function () {
        const result = S.parseImport(JSON.stringify({ sessions: [], customTypes: 'x', settings: [] }));
        eq(result.ok, false, '应拒绝');
        eq(result.errorsTotal, 2, '两条原因');
      });
    });

    group('A6 · 合并 merge', function () {
      test('同 id 取 updatedAt 新的；一样新留 a', function () {
        const newer = S.merge(
          { sessions: [sampleSession({ id: 's_1', note: 'a 版', updatedAt: 100 })] },
          { sessions: [sampleSession({ id: 's_1', note: 'b 版', updatedAt: 200 })] }
        );
        eq(newer.doc.sessions[0].note, 'b 版', 'b 更新就取 b');
        eq(newer.stats.updated, 1, 'updated 计 1');

        const same = S.merge(
          { sessions: [sampleSession({ id: 's_1', note: 'a 版', updatedAt: 100 })] },
          { sessions: [sampleSession({ id: 's_1', note: 'b 版', updatedAt: 100 })] }
        );
        eq(same.doc.sessions[0].note, 'a 版', '一样新就留 a');
        eq(same.stats.kept, 1, 'kept 计 1');
      });

      test('只在一边的记录都保留，added / updated 计数正确', function () {
        const result = S.merge(
          { sessions: [sampleSession({ id: 's_a', updatedAt: 10 })] },
          {
            sessions: [
              sampleSession({ id: 's_b', updatedAt: 10 }),
              sampleSession({ id: 's_a', updatedAt: 20 }),
            ],
          }
        );
        eq(result.doc.sessions.length, 2, '合并后两条');
        eq(result.stats.added, 1, '只在 b 的算新增 1');
        eq(result.stats.updated, 1, '两边都有、b 更新算更新 1');
        eq(result.stats.kept, 0, '没有原样保留的');
      });

      test('demo 记录不计入 added', function () {
        const result = S.merge(
          { sessions: [] },
          {
            sessions: [
              sampleSession({ id: 's_demo', demo: true, updatedAt: 5 }),
              sampleSession({ id: 's_real', updatedAt: 5 }),
            ],
          }
        );
        eq(result.doc.sessions.length, 2, '两条都进文档');
        eq(result.stats.added, 1, '只有真实记录算新增');
        eq(result.stats.demoAdded, 1, '示例数据单独计数');
      });

      test('merge 是纯函数：两个入参都不改', function () {
        const a = { sessions: [sampleSession({ id: 's_1', note: 'a', updatedAt: 10 })] };
        const b = { sessions: [sampleSession({ id: 's_1', note: 'b', updatedAt: 20 })] };
        const snapshotA = JSON.stringify(a);
        const snapshotB = JSON.stringify(b);
        S.merge(a, b);
        eq(JSON.stringify(a), snapshotA, 'a 不应被改');
        eq(JSON.stringify(b), snapshotB, 'b 不应被改');
      });

      test('settings：b 的非空字段覆盖，null 不覆盖', function () {
        const result = S.merge(
          { settings: { weeklyGoalCount: 4, weeklyGoalMinutes: 180, lastBackupAt: '2026-01-01T00:00:00+08:00' } },
          { settings: { weeklyGoalCount: 6, weeklyGoalMinutes: null, lastBackupAt: null } }
        );
        eq(result.doc.settings.weeklyGoalCount, 6, 'b 的非空值覆盖');
        eq(result.doc.settings.weeklyGoalMinutes, 180, 'null 不覆盖');
        eq(result.doc.settings.lastBackupAt, '2026-01-01T00:00:00+08:00', 'null 时间也不覆盖');
      });

      test('自定义类型按 updatedAt 合并并计数', function () {
        const result = S.merge(
          { customTypes: [{ id: 'ct_1', name: '羽毛球', updatedAt: 10 }] },
          {
            customTypes: [
              { id: 'ct_1', name: '羽毛球2', updatedAt: 20 },
              { id: 'ct_2', name: '攀岩', updatedAt: 20 },
            ],
          }
        );
        eq(result.doc.customTypes.length, 2, '两个类型');
        eq(result.doc.customTypes[0].name, '羽毛球2', '取 updatedAt 新的');
        eq(result.stats.typesUpdated, 1, '类型更新 1');
        eq(result.stats.typesAdded, 1, '类型新增 1');
      });
    });

    group('A7 · 写失败与不可用兜底', function () {
      test('配额异常：write 抛 QuotaError', function () {
        withStore(
          {
            failSet: function (key) {
              if (key === S.KEY) throw quotaError();
            },
          },
          function () {
            const err = throws(function () {
              S.write(S.defaults());
            }, 'QuotaError', 'write 应抛 QuotaError');
            assert(err instanceof S.QuotaError, '应该是 SL.Store.QuotaError 的实例');
          }
        );
      });

      test('localStorage 全挂：available 变 false', function () {
        withStore({ failAll: true }, function () {
          eq(S.available, false, 'available 应为 false');
          eq(S.probe(), false, '再探一次还是 false');
        });
      });

      test('不可用时 read 走内存兜底、write 不抛错', function () {
        withStore({ failAll: true }, function () {
          eq(S.read().sessions.length, 0, '空内存文档');
          const written = S.write({ v: 1, settings: {}, customTypes: [], sessions: [sampleSession()] });
          eq(written.sessions.length, 1, 'write 应正常返回 1 条');
          eq(S.read().sessions.length, 1, 'read 从内存里拿回来也是 1 条');
        });
      });

      test('换回能用的 storage 后可用性重新判定', function () {
        withStore({ failAll: true }, function () {
          eq(S.available, false, '先确认不可用');
          S._setStorage(new FakeStorage());
          eq(S.available, true, '换成能用的 storage 后 available 应为 true');
          S.addSession(sampleSession());
          eq(S.read().sessions.length, 1, '新 storage 能正常写读');
        });
      });

      test('静默写失败（回读不一致）：判为不可用、不抛错', function () {
        withStore({ ignoreWrites: true }, function () {
          eq(S.probe(), false, '写进去读不回来应判不可用');
          const written = S.write({ v: 1, settings: {}, customTypes: [], sessions: [sampleSession()] });
          eq(written.sessions.length, 1, '内存里有数据');
          eq(S.available, false, 'available 应为 false');
        });
      });

      test('engine 读写返回 Promise，配额时 reject', async function () {
        await withStore(null, async function () {
          S.addSession(sampleSession());
          const doc = await S.engine.read();
          eq(doc.sessions.length, 1, 'engine.read 应 resolve 出文档');
          const written = await S.engine.write(doc);
          eq(written.sessions.length, 1, 'engine.write 应 resolve 出写入后的文档');
        });
        await withStore(
          {
            failSet: function (key) {
              if (key === S.KEY) throw quotaError();
            },
          },
          async function () {
            let rejected = null;
            try {
              await S.engine.write(S.defaults());
            } catch (err) {
              rejected = err;
            }
            assert(rejected && rejected.name === 'QuotaError', 'engine.write 在配额爆掉时应 reject QuotaError');
          }
        );
      });
    });

    group('A8 · 导出与跨标签监听', function () {
      test('exportDoc 结构完整，带时区偏移', function () {
        withStore(null, function () {
          S.addSession(sampleSession());
          const envelope = S.exportDoc();
          eq(envelope.app, 'starlog', 'app 应为 starlog');
          eq(envelope.schema, 1, 'schema 应为 1');
          assert(
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/.test(envelope.exportedAt),
            'exportedAt 要带时区偏移，实际 ' + envelope.exportedAt
          );
          eq(envelope.data.sessions.length, 1, 'data.sessions 带过去');
          assert(Array.isArray(envelope.data.customTypes), 'data.customTypes 应是数组');
          eq(envelope.data.settings.weeklyGoalCount, 4, 'data.settings 带过去');
        });
      });

      test('导出 → 导入：sessions / customTypes / settings 深度相等', function () {
        withStore(null, function () {
          S.addSession(sampleSession());
          S.addSession(
            sampleSession({
              id: 's_test_2',
              type: 'swim',
              date: '2026-12-04',
              detail: { distance: 1500, poolLength: 50, avgSwolf: 42, stroke: 'freestyle' },
            })
          );
          S.addCustomType({
            name: '羽毛球',
            metrics: [{ id: 'm_1', name: '局数', unit: '局', type: 'number' }],
          });
          const before = S.read();
          const text = S.exportText();
          const result = S.parseImport(text);
          eq(result.ok, true, '导出的文件应能导入');
          deepEq(result.doc.sessions, before.sessions, 'sessions 往返一致');
          deepEq(result.doc.customTypes, before.customTypes, 'customTypes 往返一致');
          deepEq(result.doc.settings, before.settings, 'settings 往返一致');
        });
      });

      test('exportFileName 按本地日期', function () {
        const name = S.exportFileName(new Date(2026, 11, 2));
        eq(name, 'starlog-backup-2026-12-02.json', '文件名按本地日期，实际 ' + name);
      });

      test('onExternalChange 收到跨标签变更，取消订阅后不再收到', function () {
        withStore(null, function () {
          let calls = 0;
          const off = S.onExternalChange(function (info) {
            calls += 1;
            assert(info && info.doc && info.doc.v === 1, '回调应收到读回来的文档');
          });
          window.dispatchEvent(makeStorageEvent(S.KEY, '{}'));
          eq(calls, 1, '应收到一次');
          off();
          window.dispatchEvent(makeStorageEvent(S.KEY, '{}'));
          eq(calls, 1, '取消后不再收到');
          window.dispatchEvent(makeStorageEvent('other.key', 'x'));
          eq(calls, 1, '别的键不触发');
        });
      });

      test('坏数据自愈后能继续写，且原文还在', function () {
        withStore(null, function (fake) {
          fake.setItem(S.KEY, 'broken{');
          S.read();
          S.addSession(sampleSession());
          eq(S.read().sessions.length, 1, '自愈后能正常写读');
          eq(brokenKeys(fake).length, 1, '坏数据原文还在，没被新写入覆盖');
        });
      });
    });

    group('A9 · 自定义类型 CRUD 与保护', function () {
      test('新增：生成 id、预设色、指标一起落库', function () {
        withStore(null, function () {
          const type = S.addCustomType({
            name: '羽毛球',
            metrics: [{ id: 'm_1', name: '局数', unit: '局', type: 'number' }],
          });
          assert(/^ct_\d+_[0-9a-f]{4}$/.test(type.id), 'id 形如 ct_<毫秒>_<4 位>，实际 ' + type.id);
          eq(type.color, '#E887B0', '默认用预设色');
          eq(type.archived, false, '默认不归档');
          eq(S.read().customTypes.length, 1, '已落库');
          eq(S.getCustomType(type.id).metrics.length, 1, '指标一起存下');
        });
      });

      test('没有名字的自定义类型被拦下', function () {
        withStore(null, function () {
          throws(
            function () {
              S.addCustomType({ name: '   ' });
            },
            null,
            '空名字应抛错'
          );
          eq(S.read().customTypes.length, 0, '不应落库');
        });
      });

      test('更新：改名、updatedAt 变大、未知 id 返回 null', function () {
        withStore(null, function () {
          const type = S.addCustomType({ name: '羽毛球' });
          const updated = S.updateCustomType(type.id, {
            name: '羽毛球双打',
            metrics: [{ id: 'm_9', name: '回合', unit: '', type: 'text' }],
          });
          assert(updated !== null, '更新应返回类型');
          assert(updated.updatedAt > type.updatedAt, 'updatedAt 应变大');
          eq(updated.name, '羽毛球双打', '名字更新');
          eq(updated.metrics.length, 1, '指标整体替换');
          eq(S.updateCustomType('ct_nope', { name: 'x' }), null, '未知 id 返回 null');
        });
      });

      test('归档与取消归档', function () {
        withStore(null, function () {
          const type = S.addCustomType({ name: '攀岩' });
          eq(S.archiveCustomType(type.id).archived, true, '归档后 archived = true');
          eq(S.read().customTypes[0].archived, true, '归档状态落库');
          eq(S.archiveCustomType(type.id, false).archived, false, '可以取消归档');
        });
      });

      test('有记录在用的类型删不掉，force 才删', function () {
        withStore(null, function () {
          const type = S.addCustomType({ name: '羽毛球' });
          S.addSession(
            sampleSession({
              id: 's_custom',
              type: 'custom',
              customTypeId: type.id,
              detail: { values: { m_1: 3 } },
            })
          );
          const refused = S.removeCustomType(type.id);
          eq(refused.ok, false, '有记录时拒绝');
          eq(refused.used, 1, '带回占用条数');
          eq(S.read().customTypes.length, 1, '拒绝后类型还在');
          const forced = S.removeCustomType(type.id, { force: true });
          eq(forced.ok, true, 'force 可以删');
          eq(S.read().customTypes.length, 0, '类型已删');
        });
      });
    });

    group('A10 · 记录后的点亮标记', function () {
      test('标记能读回，且不碰主文档', function () {
        withStore(null, function (fake) {
          eq(S.markReveal('2026-12-08'), true, '写标记成功');
          const got = S.peekReveal();
          eq(got.date, '2026-12-08', '日期原样读回');
          assert(typeof got.at === 'number' && got.at > 0, 'at 是正数时间戳');
          assert(fake.getItem('starlog.reveal') !== null, '标记写在独立小键里');
          eq(fake.getItem('starlog.v1'), null, '不创建 / 不修改主文档');
        });
      });

      test('非法日期不写，也不会覆盖已有标记', function () {
        withStore(null, function () {
          S.markReveal('2026-12-08');
          eq(S.markReveal('2026-13-40'), false, '不存在的日期被拒绝');
          eq(S.markReveal(''), false, '空串被拒绝');
          eq(S.peekReveal().date, '2026-12-08', '旧标记保持不变');
        });
      });

      test('清除后读不到，重复清除也不报错', function () {
        withStore(null, function () {
          S.markReveal('2026-12-08');
          eq(S.clearReveal(), true, '清除成功');
          eq(S.peekReveal(), null, '清除后读不到');
          eq(S.clearReveal(), true, '重复清除仍是成功');
        });
      });

      test('坏 JSON / 坏日期读取时自愈删掉', function () {
        withStore(null, function (fake) {
          fake.setItem('starlog.reveal', 'broken{');
          eq(S.peekReveal(), null, '坏 JSON 返回 null');
          eq(fake.getItem('starlog.reveal'), null, '坏 JSON 被清掉');
          fake.setItem('starlog.reveal', JSON.stringify({ date: '2026-02-31' }));
          eq(S.peekReveal(), null, '不存在的日期返回 null');
          eq(fake.getItem('starlog.reveal'), null, '坏日期被清掉');
        });
      });

      test('storage 不可用时写读清都安全返回', function () {
        withStore({ failAll: true }, function () {
          eq(S.markReveal('2026-12-08'), false, '写失败返回 false');
          eq(S.peekReveal(), null, '读失败返回 null');
          eq(S.clearReveal(), false, '清除失败返回 false');
        });
      });

      test('同一天再标记会覆盖上一条', function () {
        withStore(null, function () {
          S.markReveal('2026-12-08');
          S.markReveal('2026-12-09');
          eq(S.peekReveal().date, '2026-12-09', '以最后一次为准');
        });
      });
    });

    group('B1 · 区间与跨年日期', function () {
      test('四种区间的起止与天数', function () {
        const ST = SL.Stats;
        const opts = fixtureOptions();
        const d30 = ST.rangeOf('30d', opts);
        eq(d30.from, '2025-12-20', '30d 从今天减 29 天开始');
        eq(d30.to, '2026-01-18', '30d 到今天');
        eq(d30.days, 30, '30d 共 30 天');
        const w12 = ST.rangeOf('12w', opts);
        eq(w12.from, '2025-10-27', '12w 从本周起始日往前 11 周的周一');
        eq(w12.days, 84, '12w 共 84 天');
        const ytd = ST.rangeOf('ytd', opts);
        eq(ytd.from, '2026-01-01', 'ytd 从当年 1 月 1 日');
        eq(ytd.days, 18, 'ytd 到今天共 18 天');
        const all = ST.rangeOf('all', opts);
        eq(all.from, null, 'all 没有下界');
        eq(all.to, '2026-01-18', 'all 的上界是今天');
      });

      test('跨年周：周四和周日都归到 2025-12-29 那一周', function () {
        const ST = SL.Stats;
        eq(ST.weekStart('2026-01-01', 1), '2025-12-29', '2026-01-01 是周四，归 12-29 那周');
        eq(ST.weekStart('2025-12-31', 1), '2025-12-29', '12-31 同周');
        eq(ST.weekStart('2026-01-04', 1), '2025-12-29', '周日归上一周（周一起始）');
        eq(ST.weekStart('2025-12-29', 1), '2025-12-29', '周一自己就是周首');
        eq(ST.weekStart('2026-01-04', 0), '2026-01-04', '周日起始时，周日是周首');
        eq(ST.weekStart('2026-01-01', 0), '2025-12-28', '周日起始时，周四归 12-28 那周');
      });

      test('区间含两端，未来和坏日期都不算', function () {
        const ST = SL.Stats;
        const range = ST.rangeOf('30d', fixtureOptions());
        eq(ST.inRange('2025-12-20', range), true, '起点当天要算进来');
        eq(ST.inRange('2025-12-19', range), false, '起点前一天不算');
        eq(ST.inRange('2026-01-18', range), true, '今天要算进来');
        eq(ST.inRange('2026-01-19', range), false, '明天不算');
        eq(ST.inRange(' 2026-01-02 ', range), true, '首尾空格不影响');
        eq(ST.inRange({ date: '2026-01-02' }, range), true, '也接受记录对象');
        eq(ST.inRange({}, range), false, '没有日期的记录不算');
        eq(ST.inRange('2026-02-30', range), false, '不存在的日期不算');
      });

      test('日期工具跨月、跨年、闰年', function () {
        const ST = SL.Stats;
        eq(ST.addDays('2025-12-31', 1), '2026-01-01', '跨年 +1 天');
        eq(ST.addDays('2026-01-01', -1), '2025-12-31', '跨年 -1 天');
        eq(ST.diffDays('2025-12-31', '2026-01-01'), 1, '跨年相差 1 天');
        eq(ST.diffDays('2025-12-29', '2026-01-18'), 20, '跨年相差 20 天');
        eq(ST.addDays('2024-02-28', 1), '2024-02-29', '闰年 2 月 29 日存在');
        eq(ST.addDays('2024-02-29', 1), '2024-03-01', '闰年 2 月 29 日之后是 3 月 1 日');
      });
    });

    group('B2 · 组数与容量', function () {
      test('力量：组数按 sets.length 累加，容量按 重量 × 次数', function () {
        const ST = SL.Stats;
        const session = {
          type: 'strength',
          detail: {
            parts: ['legs'],
            exercises: [
              { name: '深蹲', sets: [{ weight: 100, reps: 5 }, { weight: 100, reps: 5 }] },
              { name: '腿弯举', sets: [{ weight: 30, reps: 12 }] },
            ],
          },
        };
        eq(ST.setsOf(session), 3, '3 组');
        eq(ST.volumeOf(session), 1360, '1000 + 360 = 1360 kg');
      });

      test('自重（0kg）计组数、不计容量', function () {
        const ST = SL.Stats;
        const session = {
          type: 'strength',
          detail: { parts: ['core'], exercises: [{ name: '卷腹', sets: [{ weight: 0, reps: 20 }, { weight: 0, reps: 15 }] }] },
        };
        eq(ST.setsOf(session), 2, '自重也算 2 组');
        eq(ST.volumeOf(session), 0, '自重不算容量');
      });

      test('没有动作 / 不是力量：组数与容量都是 0', function () {
        const ST = SL.Stats;
        eq(ST.setsOf({ type: 'strength', detail: { parts: ['chest'], exercises: [] } }), 0, '没有动作 = 0 组');
        eq(ST.volumeOf({ type: 'strength', detail: {} }), 0, '没有 detail.exercises = 0');
        eq(ST.setsOf({ type: 'run', detail: { avgSpeed: 9.4 } }), 0, '跑步没有组数');
        eq(ST.volumeOf({ type: 'swim', detail: { distance: 1500 } }), 0, '游泳没有容量');
        eq(ST.setsOf(null), 0, 'null 不爆');
        eq(ST.volumeOf(undefined), 0, 'undefined 不爆');
      });
    });

    group('B3 · 固定 fixture 聚合（10 周 / 32 条 / 跨年）', function () {
      test('四个区间的条数与时长精确匹配', function () {
        const expected = { '30d': [16, 1080], '12w': [32, 2070], ytd: [9, 615], all: [32, 2070] };
        Object.keys(expected).forEach(function (kind) {
          const list = fixtureInRange(kind);
          eq(list.length, expected[kind][0], kind + ' 的条数');
          eq(minutesOf(list), expected[kind][1], kind + ' 的总时长');
        });
      });

      test('byType：每种运动的条数 / 时长 / 组数 / 容量', function () {
        const types = SL.Stats.byType(fixtureSessions());
        eq(types.strength.sessions, 13, '力量 13 条');
        eq(types.strength.minutes, 870, '力量 870 分钟');
        eq(types.strength.sets, 27, '力量 27 组');
        eq(types.strength.volume, 12640, '力量容量 12,640 kg');
        eq(types.strength.avgPerf, 4, '力量平均表现 4');
        eq(types.strength.lastAt, '2026-01-14', '力量最近一次 01-14');
        eq(types.run.sessions, 6, '跑步 6 条');
        eq(types.run.minutes, 375, '跑步 375 分钟');
        eq(types.run.calories, 1800, '跑步热量 1800 kcal');
        eq(types.incline.sessions, 5, '爬坡 5 条');
        eq(types.incline.minutes, 330, '爬坡 330 分钟');
        eq(types.swim.sessions, 3, '游泳 3 条');
        eq(types.yoga.sessions, 3, '瑜伽 3 条');
        eq(types['custom:ct_test'].sessions, 2, '自定义类型按 ct_test 分组');
        eq(types['custom:ct_test'].minutes, 135, '自定义 135 分钟');
        eq(types['custom:ct_test'].customTypeId, 'ct_test', '分组里带 customTypeId');
      });

      test('byPart：六个部位的 sessions / sets / volume / lastAt', function () {
        const parts = SL.Stats.byPart(fixtureSessions());
        eq(parts.chest.sessions, 3, '胸 3 次');
        eq(parts.chest.sets, 6, '胸 6 组');
        eq(parts.chest.volume, 2820, '胸 2820 kg');
        eq(parts.chest.lastAt, '2026-01-14', '胸最近 01-14');
        eq(parts.back.sessions, 2, '背 2 次');
        eq(parts.back.sets, 4, '背 4 组');
        eq(parts.back.volume, 1880, '背 1880 kg');
        eq(parts.back.lastAt, '2026-01-08', '背最近 01-08');
        eq(parts.legs.sessions, 2, '腿 2 次');
        eq(parts.legs.sets, 5, '腿 5 组（有一条是 3 组）');
        eq(parts.legs.volume, 2300, '腿 2300 kg');
        eq(parts.legs.lastAt, '2026-01-04', '腿最近 01-04');
        eq(parts.shoulders.sessions, 2, '肩 2 次');
        eq(parts.shoulders.sets, 4, '肩 4 组');
        eq(parts.shoulders.volume, 1880, '肩 1880 kg');
        eq(parts.shoulders.lastAt, '2025-12-24', '肩最近 12-24');
        eq(parts.arms.sessions, 1, '手臂 1 次');
        eq(parts.arms.volume, 940, '手臂 940 kg');
        eq(parts.core.sessions, 3, '腹部 3 次');
        eq(parts.core.volume, 2820, '腹部 2820 kg');
        eq(parts.core.lastAt, '2025-11-24', '腹部最近 11-24');
      });

      test('monthly：跨 3 个月 / 2 年', function () {
        const ST = SL.Stats;
        const months = ST.monthly(fixtureSessions());
        eq(months.length, 3, '跨 3 个月');
        eq(months[0].key, '2025-11', '按时间升序，先 11 月');
        eq(months[0].sessions, 9, '11 月 9 条');
        eq(months[0].minutes, 540, '11 月 540 分钟');
        eq(months[1].key, '2025-12', '再 12 月');
        eq(months[1].sessions, 14, '12 月 14 条');
        eq(months[1].minutes, 915, '12 月 915 分钟');
        eq(months[2].key, '2026-01', '再 1 月');
        eq(months[2].sessions, 9, '1 月 9 条');
        eq(months[2].minutes, 615, '1 月 615 分钟');

        const years = ST.monthly(fixtureSessions(), { unit: 'year' });
        eq(years.length, 2, '跨 2 年');
        eq(years[0].key, '2025', '先 2025');
        eq(years[0].sessions, 23, '2025 共 23 条');
        eq(years[0].minutes, 1455, '2025 共 1455 分钟');
        eq(years[1].key, '2026', '再 2026');
        eq(years[1].sessions, 9, '2026 共 9 条');
        eq(years[1].minutes, 615, '2026 共 615 分钟');
      });

      test('avgPerf 与 lastTrainedOf', function () {
        const ST = SL.Stats;
        const sessions = fixtureSessions();
        eq(ST.avgPerf(sessions), 3.9, '全部 32 条平均 3.9');
        eq(ST.avgPerf(fixtureInRange('30d')), 4, '30d 平均 4');
        eq(ST.avgPerf(fixtureInRange('ytd')), 4, 'ytd 平均 4');
        const opts = fixtureOptions();
        eq(ST.lastTrainedOf('chest', sessions, opts), 4, '胸 4 天前');
        eq(ST.lastTrainedOf('back', sessions, opts), 10, '背 10 天前');
        eq(ST.lastTrainedOf('legs', sessions, opts), 14, '腿 14 天前');
        eq(ST.lastTrainedOf('shoulders', sessions, opts), 25, '肩 25 天前');
        eq(ST.lastTrainedOf('arms', sessions, opts), 48, '手臂 48 天前');
        eq(ST.lastTrainedOf('core', sessions, opts), 55, '腹部 55 天前');
        eq(ST.lastTrainedOf('wings', sessions, opts), null, '不认识的部位返回 null');
      });
    });

    group('B4 · 连续周', function () {
      test('本周练了：从本周往回数 10 周', function () {
        eq(SL.Stats.streakWeeks(fixtureSessions(), fixtureOptions()), 10, '10 周每周都有记录');
      });

      test('本周还没练：从上周起算', function () {
        eq(
          SL.Stats.streakWeeks(fixtureSessions(), { today: '2026-01-20', weekStartsOn: 1 }),
          10,
          '本周（01-19 那一周）空的，从上周起算仍是 10'
        );
      });

      test('中间断了一周：只数到断点', function () {
        const sessions = [
          { id: 'g1', type: 'run', date: '2026-01-14', durationMin: 30, performance: 4 },
          { id: 'g2', type: 'run', date: '2026-01-07', durationMin: 30, performance: 4 },
          { id: 'g3', type: 'run', date: '2025-12-24', durationMin: 30, performance: 4 },
        ];
        eq(SL.Stats.streakWeeks(sessions, fixtureOptions()), 2, '断在 12-29 那一周，只连 2 周');
      });

      test('离得久了 / 没有记录 / 只有未来记录都是 0', function () {
        eq(SL.Stats.streakWeeks(fixtureSessions(), { today: '2026-03-01', weekStartsOn: 1 }), 0, '两周都没练就是 0');
        eq(SL.Stats.streakWeeks([], fixtureOptions()), 0, '没有记录就是 0');
        eq(
          SL.Stats.streakWeeks([{ id: 'f', type: 'run', date: '2026-01-25', durationMin: 30, performance: 4 }], fixtureOptions()),
          0,
          '未来那一周不算'
        );
      });
    });

    group('B5 · 空数据与边界不返回 NaN / Infinity', function () {
      test('空数组：给 null 或 0，不是 NaN', function () {
        const ST = SL.Stats;
        eq(ST.avgPerf([]), null, '没有记录时平均表现是 null');
        deepEq(ST.byType([]), {}, 'byType 空对象');
        deepEq(ST.byPart([]), {}, 'byPart 空对象');
        deepEq(ST.monthly([]), [], 'monthly 空数组');
        eq(ST.streakWeeks([], fixtureOptions()), 0, '连续周 0');
        eq(ST.lastTrainedOf('chest', [], fixtureOptions()), null, '没练过返回 null');
        eq(ST.setsOf({}), 0, '空对象组数 0');
        eq(ST.volumeOf({}), 0, '空对象容量 0');
      });

      test('单条记录：聚合值就是它自己', function () {
        const ST = SL.Stats;
        const one = {
          id: 'x',
          type: 'strength',
          date: '2026-01-18',
          durationMin: 45,
          performance: 3,
          detail: { parts: ['chest'], exercises: [{ name: '卧推', sets: [{ weight: 60, reps: 10 }] }] },
        };
        eq(ST.avgPerf([one]), 3, '平均表现 = 3');
        eq(ST.byType([one]).strength.sessions, 1, '1 条');
        eq(ST.byType([one]).strength.volume, 600, '600 kg');
        eq(ST.streakWeeks([one], fixtureOptions()), 1, '当周练了 = 1 周');
        eq(ST.diffDays(one.date, fixtureOptions().today), 0, '就是今天');
        eq(ST.lastTrainedOf('chest', [one], fixtureOptions()), 0, '今天练的，距今天 0 天');
      });

      test('avgSpeed = 0 / 负数 / 缺失：配速是 null，不是 Infinity', function () {
        const ST = SL.Stats;
        eq(ST.paceOf(0), null, '0 速度没有配速');
        eq(ST.paceOf(-5), null, '负速度没有配速');
        eq(ST.paceOf(null), null, '没有速度');
        eq(ST.paceOf(''), null, '空串');
        eq(ST.paceOf(NaN), null, 'NaN 速度');
        const pace = ST.paceOf(9.4);
        assert(Number.isFinite(pace), '正常速度给出有限数');
        eq(Math.round(pace * 60), 383, '9.4 km/h → 6 分 23 秒每公里');
      });

      test('所有聚合输出的数字都是有限的', function () {
        const ST = SL.Stats;
        const sessions = fixtureSessions();
        const types = ST.byType(sessions);
        Object.keys(types).forEach(function (key) {
          ['sessions', 'minutes', 'calories', 'sets', 'volume'].forEach(function (field) {
            assert(Number.isFinite(types[key][field]), key + '.' + field + ' 应是有限数，实际 ' + types[key][field]);
          });
          assert(
            types[key].avgPerf === null || Number.isFinite(types[key].avgPerf),
            key + '.avgPerf 应是有限数或 null'
          );
        });
        const parts = ST.byPart(sessions);
        Object.keys(parts).forEach(function (part) {
          ['sessions', 'sets', 'volume'].forEach(function (field) {
            assert(Number.isFinite(parts[part][field]), part + '.' + field + ' 应是有限数');
          });
        });
        ST.monthly(sessions).forEach(function (entry) {
          assert(Number.isFinite(entry.minutes) && Number.isFinite(entry.volume), entry.key + ' 的分钟 / 容量应是有限数');
        });
      });
    });

    group('C1 · R8 数据不足', function () {
      test('少于 3 条记录只返回 R8，不占 3 张的位置', function () {
        const empty = buildRules([]);
        eq(empty.length, 1, '空库只给一张');
        eq(empty[0].id, 'r8_not_enough', '空库给 R8');
        assert(empty[0].reason.indexOf('再记 3 次') >= 0, '0 条时说再记 3 次，实际 ' + empty[0].reason);
        eq(empty[0].cta.href, 'log.html', 'R8 的按钮去记录');

        const one = buildRules([cSession('2026-01-18', 'run')]);
        eq(one.length, 1, '1 条也只给一张');
        eq(one[0].id, 'r8_not_enough', '1 条仍是 R8');
        assert(one[0].reason.indexOf('再记 2 次') >= 0, '1 条时说再记 2 次，实际 ' + one[0].reason);

        const two = buildRules([cSession('2026-01-18', 'run'), cSession('2026-01-17', 'run')]);
        eq(two[0].id, 'r8_not_enough', '2 条还是 R8');

        const three = buildRules([
          cSession('2026-01-18', 'run'),
          cSession('2026-01-17', 'run'),
          cSession('2026-01-16', 'run'),
        ]);
        eq(hasRule(three, 'r8_not_enough'), false, '3 条以后不再出 R8');
      });
    });

    group('C2 · R1 休息', function () {
      test('连练 6 天给休息建议，reason 带天数', function () {
        const cards = buildRules(
          ['2026-01-13', '2026-01-14', '2026-01-15', '2026-01-16', '2026-01-17', '2026-01-18'].map(function (date) {
            return cSession(date, 'run');
          })
        );
        const card = findRule(cards, 'r1_rest');
        assert(card, '应给出休息建议，实际 ' + idsOf(cards).join(','));
        eq(card.level, 'warn', '休息是 warn');
        eq(idsOf(cards)[0], 'r1_rest', 'R1 优先级最高');
        assert(card.reason.indexOf('连练 6 天') >= 0, 'reason 带天数，实际 ' + card.reason);
      });

      test('连练 5 天 / 中间断一天 / 今天没练都不提醒', function () {
        const five = ['2026-01-14', '2026-01-15', '2026-01-16', '2026-01-17', '2026-01-18'].map(function (date) {
          return cSession(date, 'run');
        });
        eq(hasRule(buildRules(five), 'r1_rest'), false, '连练 5 天不提醒');

        const broken = ['2026-01-13', '2026-01-14', '2026-01-15', '2026-01-16', '2026-01-18'].map(function (date) {
          return cSession(date, 'run');
        });
        eq(hasRule(buildRules(broken), 'r1_rest'), false, '中间断一天不提醒');

        const restToday = ['2026-01-12', '2026-01-13', '2026-01-14', '2026-01-15', '2026-01-16', '2026-01-17'].map(function (date) {
          return cSession(date, 'run');
        });
        eq(hasRule(buildRules(restToday), 'r1_rest'), false, '今天没练就不用再劝休息');
      });
    });

    group('C3 · R2 表现下滑', function () {
      test('近两周平均低 0.5 星以上，reason 数字与 fixture 一致', function () {
        const cards = buildRules([
          cSession('2025-12-20', 'run', { perf: 5 }),
          cSession('2025-12-28', 'run', { perf: 5 }),
          cSession('2026-01-03', 'run', { perf: 4 }),
          cSession('2026-01-15', 'run', { perf: 3 }),
          cSession('2026-01-16', 'run', { perf: 3 }),
          cSession('2026-01-17', 'run', { perf: 3 }),
        ]);
        const card = findRule(cards, 'r2_perf_drop');
        assert(card, '应给出表现下滑，实际 ' + idsOf(cards).join(','));
        assert(card.reason.indexOf('最近 14 天平均 3 星') >= 0, '近两周平均 3，实际 ' + card.reason);
        assert(card.reason.indexOf('4.7 星') >= 0, '之前 28 天 4.7，实际 ' + card.reason);
        assert(card.reason.indexOf('低了 1.7 星') >= 0, '差 1.7 星，实际 ' + card.reason);
      });

      test('差得不够 0.5 星 / 样本不足都不提醒', function () {
        const flat = buildRules([
          cSession('2025-12-20', 'run', { perf: 4 }),
          cSession('2025-12-28', 'run', { perf: 4 }),
          cSession('2026-01-03', 'run', { perf: 5 }),
          cSession('2026-01-15', 'run', { perf: 4 }),
          cSession('2026-01-16', 'run', { perf: 4 }),
          cSession('2026-01-17', 'run', { perf: 4 }),
        ]);
        eq(hasRule(flat, 'r2_perf_drop'), false, '只差 0.3 星不提醒');

        const few = buildRules([
          cSession('2025-12-20', 'run', { perf: 5 }),
          cSession('2025-12-28', 'run', { perf: 5 }),
          cSession('2026-01-03', 'run', { perf: 5 }),
          cSession('2026-01-15', 'run', { perf: 1 }),
          cSession('2026-01-16', 'run', { perf: 1 }),
        ]);
        eq(hasRule(few, 'r2_perf_drop'), false, '近两周只有 2 条评分不提醒');
      });
    });

    group('C4 · R3 负荷激增', function () {
      test('本周容量比前四周均值高 30% 以上，reason 带公斤与百分比', function () {
        const cards = buildRules([
          cSession('2025-12-16', 'strength', { parts: ['legs'] }),
          cSession('2025-12-23', 'strength', { parts: ['legs'] }),
          cSession('2025-12-30', 'strength', { parts: ['legs'] }),
          cSession('2026-01-06', 'strength', { parts: ['legs'] }),
          cSession('2026-01-13', 'strength', { parts: ['chest'] }),
          cSession('2026-01-15', 'strength', { parts: ['chest'] }),
        ]);
        const card = findRule(cards, 'r3_load_spike');
        assert(card, '应给出负荷提醒，实际 ' + idsOf(cards).join(','));
        assert(card.reason.indexOf('本周容量 2,000 kg') >= 0, '本周 2,000 kg，实际 ' + card.reason);
        assert(card.reason.indexOf('高 100%') >= 0, '高 100%，实际 ' + card.reason);
      });

      test('没超 30% / 本周只有 1 次力量都不提醒', function () {
        const light = buildRules([
          cSession('2025-12-16', 'strength', { parts: ['legs'] }),
          cSession('2025-12-23', 'strength', { parts: ['legs'] }),
          cSession('2025-12-30', 'strength', { parts: ['legs'] }),
          cSession('2026-01-06', 'strength', { parts: ['legs'] }),
          cSession('2026-01-13', 'strength', {
            detail: { parts: ['chest'], exercises: [{ name: 'a', sets: [{ weight: 60, reps: 10 }] }] },
          }),
          cSession('2026-01-15', 'strength', {
            detail: { parts: ['chest'], exercises: [{ name: 'a', sets: [{ weight: 60, reps: 10 }] }] },
          }),
        ]);
        eq(hasRule(light, 'r3_load_spike'), false, '1,200 没到 1,300 不提醒');

        const single = buildRules([
          cSession('2025-12-16', 'strength', { parts: ['legs'] }),
          cSession('2025-12-23', 'strength', { parts: ['legs'] }),
          cSession('2025-12-30', 'strength', { parts: ['legs'] }),
          cSession('2026-01-06', 'strength', { parts: ['legs'] }),
          cSession('2026-01-13', 'strength', {
            detail: { parts: ['chest'], exercises: [{ name: 'a', sets: [{ weight: 500, reps: 10 }] }] },
          }),
        ]);
        eq(hasRule(single, 'r3_load_spike'), false, '本周只有 1 次力量，不做容量对比');
      });
    });

    group('C5 · R4 目标缺口', function () {
      test('差几次、还剩几天写在 reason 里', function () {
        const cards = SL.Rules.build(
          cDoc([
            cSession('2025-12-20', 'run'),
            cSession('2026-01-12', 'run'),
            cSession('2026-01-14', 'run'),
          ]),
          {
            today: '2026-01-15',
            weekStartsOn: 1,
          }
        );
        const card = findRule(cards, 'r4_goal_gap');
        assert(card, '应给出目标缺口，实际 ' + idsOf(cards).join(','));
        eq(card.level, 'info', '目标缺口是 info');
        assert(card.reason.indexOf('本周 2 / 4 次') >= 0, '本周 2 / 4 次，实际 ' + card.reason);
        assert(card.reason.indexOf('还差 2 次，剩 3 天') >= 0, '还差 2 次剩 3 天，实际 ' + card.reason);
      });

      test('最后一天用「今天是本周最后一天」的说法', function () {
        const cards = buildRules([
          cSession('2026-01-12', 'run'),
          cSession('2026-01-14', 'run'),
          cSession('2026-01-16', 'run'),
        ]);
        const card = findRule(cards, 'r4_goal_gap');
        assert(card, '周日还差 1 次，应给缺口');
        assert(card.reason.indexOf('今天是本周最后一天，还差 1 次') >= 0, '实际 ' + card.reason);
      });

      test('目标达成时不再给缺口，改出达成', function () {
        const cards = buildRules([
          cSession('2026-01-12', 'run'),
          cSession('2026-01-13', 'run'),
          cSession('2026-01-14', 'run'),
          cSession('2026-01-15', 'run'),
        ]);
        eq(hasRule(cards, 'r4_goal_gap'), false, '4 / 4 不出缺口');
        eq(hasRule(cards, 'r7_goal_met'), true, '改出达成');
      });
    });

    group('C6 · R5 部位空窗', function () {
      test('最久没练的部位够了 14 天就提醒，标题点名部位和天数', function () {
        const cards = buildRules([
          cSession('2026-01-18', 'strength', { parts: ['chest'] }),
          cSession('2026-01-14', 'strength', { parts: ['legs'] }),
          cSession('2026-01-10', 'strength', { parts: ['shoulders'] }),
          cSession('2026-01-06', 'strength', { parts: ['arms'] }),
          cSession('2025-12-31', 'strength', { parts: ['back'] }),
        ]);
        const card = findRule(cards, 'r5_part_gap');
        assert(card, '应给出部位空窗，实际 ' + idsOf(cards).join(','));
        eq(card.title, '背部 18 天没练了', '标题点名部位和天数，实际 ' + card.title);
        assert(card.reason.indexOf('18 天') >= 0, 'reason 带 18 天，实际 ' + card.reason);
        eq(card.cta.href, 'log.html?type=strength', '按钮去记力量');
      });

      test('力量记录太少 / 没有超过 14 天的部位都不提醒', function () {
        const few = buildRules([
          cSession('2026-01-18', 'strength', { parts: ['chest'] }),
          cSession('2026-01-14', 'strength', { parts: ['legs'] }),
          cSession('2026-01-10', 'strength', { parts: ['shoulders'] }),
          cSession('2025-12-31', 'strength', { parts: ['back'] }),
        ]);
        eq(hasRule(few, 'r5_part_gap'), false, '只有 4 条力量记录不提醒');

        const recent = buildRules([
          cSession('2026-01-18', 'strength', { parts: ['chest'] }),
          cSession('2026-01-14', 'strength', { parts: ['legs'] }),
          cSession('2026-01-10', 'strength', { parts: ['shoulders'] }),
          cSession('2026-01-08', 'strength', { parts: ['arms'] }),
          cSession('2026-01-06', 'strength', { parts: ['back'] }),
        ]);
        eq(hasRule(recent, 'r5_part_gap'), false, '最久只有 12 天，不提醒');
      });
    });

    group('C7 · R6 有氧缺口', function () {
      test('有氧空了两周就提醒，并说出上次是几天前', function () {
        const cards = buildRules([
          cSession('2026-01-09', 'yoga'),
          cSession('2026-01-11', 'yoga'),
          cSession('2026-01-15', 'yoga'),
          cSession('2025-12-20', 'run'),
        ]);
        const card = findRule(cards, 'r6_cardio_gap');
        assert(card, '应给出有氧缺口，实际 ' + idsOf(cards).join(','));
        assert(card.reason.indexOf('最近 14 天没有') >= 0, '说明最近 14 天没有，实际 ' + card.reason);
        assert(card.reason.indexOf('29 天前') >= 0, '上次有氧 29 天前，实际 ' + card.reason);
      });

      test('近期跑过 / 从没练过有氧都不提醒', function () {
        const recent = buildRules([
          cSession('2026-01-09', 'yoga'),
          cSession('2026-01-11', 'yoga'),
          cSession('2026-01-15', 'yoga'),
          cSession('2026-01-10', 'run'),
        ]);
        eq(hasRule(recent, 'r6_cardio_gap'), false, '8 天前跑过，不算缺口');

        const none = buildRules([
          cSession('2026-01-09', 'yoga'),
          cSession('2026-01-11', 'yoga'),
          cSession('2026-01-13', 'yoga'),
          cSession('2026-01-15', 'yoga'),
          cSession('2026-01-17', 'yoga'),
        ]);
        eq(hasRule(none, 'r6_cardio_gap'), false, '从来没练过有氧，不提「缺口」');
      });
    });

    group('C8 · R7 达成', function () {
      test('本周达成：一句庆祝 + 次数与分钟', function () {
        const cards = buildRules([
          cSession('2026-01-12', 'run'),
          cSession('2026-01-13', 'run'),
          cSession('2026-01-14', 'run'),
          cSession('2026-01-15', 'run'),
        ]);
        const card = findRule(cards, 'r7_goal_met');
        assert(card, '应给出达成，实际 ' + idsOf(cards).join(','));
        eq(card.level, 'cheer', '达成是 cheer');
        eq(card.title, '本周的星，全亮了。', '用固定文案');
        assert(card.reason.indexOf('本周 4 / 4 次') >= 0, '4 / 4 次，实际 ' + card.reason);
        assert(card.reason.indexOf('240 分钟') >= 0, '共 240 分钟，实际 ' + card.reason);
      });

      test('没到目标时不给达成', function () {
        const cards = buildRules([
          cSession('2026-01-12', 'run'),
          cSession('2026-01-13', 'run'),
          cSession('2026-01-14', 'run'),
        ]);
        eq(hasRule(cards, 'r7_goal_met'), false, '3 / 4 不算达成');
      });
    });

    group('C9 · 排序、上限与纯函数', function () {
      test('同时触发多条时按 R1 → R7 排序，最多 3 张', function () {
        const sessions = [];
        ['2026-01-13', '2026-01-14', '2026-01-15', '2026-01-16', '2026-01-17', '2026-01-18'].forEach(function (date) {
          sessions.push(cSession(date, 'strength', { parts: ['chest'], perf: 3 }));
        });
        [['2025-12-20', 5], ['2025-12-28', 5], ['2026-01-03', 5]].forEach(function (pair) {
          sessions.push(cSession(pair[0], 'strength', { parts: ['back'], perf: pair[1] }));
        });
        sessions.push(cSession('2025-12-01', 'run', { perf: 4 }));

        const cards = buildRules(sessions, { settings: { weeklyGoalCount: 8 } });
        eq(cards.length, 3, '最多 3 张');
        deepEq(idsOf(cards), ['r1_rest', 'r2_perf_drop', 'r3_load_spike'], '顺序是 R1 → R2 → R3');
        eq(hasRule(cards, 'r4_goal_gap'), false, '第 4 张（目标缺口）被截掉');
        eq(hasRule(cards, 'r5_part_gap'), false, '第 5 张（部位空窗）被截掉');
        eq(hasRule(cards, 'r6_cardio_gap'), false, '第 6 张（有氧缺口）被截掉');
      });

      test('build 不改入参', function () {
        const doc = cDoc([
          cSession('2026-01-18', 'strength', { parts: ['chest'] }),
          cSession('2026-01-16', 'run'),
        ]);
        const snapshot = JSON.stringify(doc);
        SL.Rules.build(doc, { today: RULES_TODAY, weekStartsOn: 1 });
        eq(JSON.stringify(doc), snapshot, '文档不应被改');
      });
    });

    group('C10 · 卡片结构与文案契约', function () {
      test('每张卡的字段、level、icon、href 都合规', function () {
        const cards = buildRules([
          cSession('2026-01-13', 'strength', { parts: ['chest'], perf: 3 }),
          cSession('2026-01-14', 'strength', { parts: ['chest'], perf: 3 }),
          cSession('2026-01-15', 'strength', { parts: ['chest'], perf: 3 }),
          cSession('2026-01-16', 'strength', { parts: ['chest'], perf: 3 }),
          cSession('2026-01-17', 'strength', { parts: ['chest'], perf: 3 }),
          cSession('2026-01-18', 'strength', { parts: ['chest'], perf: 3 }),
          cSession('2025-12-20', 'strength', { parts: ['back'], perf: 5 }),
          cSession('2025-12-28', 'strength', { parts: ['back'], perf: 5 }),
          cSession('2026-01-03', 'strength', { parts: ['back'], perf: 5 }),
        ]);
        assert(cards.length > 0, 'fixture 应至少给出一张卡');
        assert(cards.length <= 3, '最多 3 张');
        cards.forEach(function (card) {
          assert(typeof card.id === 'string' && card.id, 'id 是非空字符串');
          assert(['warn', 'info', 'cheer'].indexOf(card.level) >= 0, 'level 合法：' + card.level);
          assert(typeof card.title === 'string' && card.title, 'title 非空');
          assert(typeof card.reason === 'string' && card.reason, 'reason 非空');
          assert(/[0-9]/.test(card.reason), card.id + ' 的 reason 要带数字：' + card.reason);
          assert(card.cta && typeof card.cta.label === 'string' && card.cta.label, card.id + ' 的 cta.label');
          assert(/\.html(\?|$)/.test(card.cta.href), card.id + ' 的 href 指向站内页面：' + card.cta.href);
          eq(card.cta.href.charAt(0) !== '/', true, card.id + ' 的 href 必须是相对路径');
          assert(
            ['heart', 'chart', 'bolt', 'target', 'dumbbell', 'footprint', 'star', 'sparkle'].indexOf(card.icon) >= 0,
            card.id + ' 的 icon 在图标表里：' + card.icon
          );
        });
      });

      test('8 条规则的 reason 都带数字', function () {
        const cases = {
          r1_rest: ['2026-01-13', '2026-01-14', '2026-01-15', '2026-01-16', '2026-01-17', '2026-01-18'].map(function (date) {
            return cSession(date, 'run');
          }),
          r2_perf_drop: [
            cSession('2025-12-20', 'run', { perf: 5 }),
            cSession('2025-12-28', 'run', { perf: 5 }),
            cSession('2026-01-03', 'run', { perf: 4 }),
            cSession('2026-01-15', 'run', { perf: 3 }),
            cSession('2026-01-16', 'run', { perf: 3 }),
            cSession('2026-01-17', 'run', { perf: 3 }),
          ],
          r3_load_spike: [
            cSession('2025-12-16', 'strength', { parts: ['legs'] }),
            cSession('2025-12-23', 'strength', { parts: ['legs'] }),
            cSession('2025-12-30', 'strength', { parts: ['legs'] }),
            cSession('2026-01-06', 'strength', { parts: ['legs'] }),
            cSession('2026-01-13', 'strength', { parts: ['chest'] }),
            cSession('2026-01-15', 'strength', { parts: ['chest'] }),
          ],
          r4_goal_gap: [
            cSession('2025-12-20', 'run'),
            cSession('2026-01-12', 'run'),
            cSession('2026-01-14', 'run'),
          ],
          r5_part_gap: [
            cSession('2026-01-18', 'strength', { parts: ['chest'] }),
            cSession('2026-01-14', 'strength', { parts: ['legs'] }),
            cSession('2026-01-10', 'strength', { parts: ['shoulders'] }),
            cSession('2026-01-06', 'strength', { parts: ['arms'] }),
            cSession('2025-12-31', 'strength', { parts: ['back'] }),
          ],
          r6_cardio_gap: [
            cSession('2026-01-09', 'yoga'),
            cSession('2026-01-11', 'yoga'),
            cSession('2026-01-15', 'yoga'),
            cSession('2025-12-20', 'run'),
          ],
          r7_goal_met: [
            cSession('2026-01-12', 'run'),
            cSession('2026-01-13', 'run'),
            cSession('2026-01-14', 'run'),
            cSession('2026-01-15', 'run'),
          ],
          r8_not_enough: [cSession('2026-01-18', 'run')],
        };
        Object.keys(cases).forEach(function (id) {
          const options = id === 'r4_goal_gap' ? { today: '2026-01-15' } : {};
          const cards = buildRules(cases[id], options);
          const card = findRule(cards, id);
          assert(card, id + ' 应该被触发，实际 ' + idsOf(cards).join(','));
          assert(/[0-9]/.test(card.reason), id + ' 的 reason 要带数字：' + card.reason);
        });
      });
    });

    /* ===== S 段 · 示例数据（Phase 5） ===== */
    group('S1 · 生成：条数、类型、跨度', function () {
      test('34 条记录全部标了 demo，id 唯一且带 demo_ 前缀', function () {
        const built = seedBuild();
        eq(built.sessions.length, 34, '示例数据 34 条');
        assert(built.sessions.length >= 30, '验收要求 30 条以上');
        const ids = built.sessions.map(function (session) {
          return session.id;
        });
        eq(new Set(ids).size, ids.length, 'id 不重复');
        built.sessions.forEach(function (session) {
          eq(session.demo, true, session.id + ' 要标 demo');
          assert(/^demo_\d{2}_/.test(session.id), session.id + ' 用 demo_<序号>_<类型>，不和真实记录撞');
        });
      });

      test('覆盖 6 个内置类型，羽毛球走内置不再造自定义类型', function () {
        const built = seedBuild();
        const counts = typeCounts(built.sessions);
        eq(counts.strength, 13, '力量 13 条');
        eq(counts.run, 8, '跑步 8 条');
        eq(counts.incline, 3, '爬坡 3 条');
        eq(counts.swim, 3, '游泳 3 条');
        eq(counts.yoga, 4, '普拉提·瑜伽 4 条');
        eq(counts.badminton, 3, '羽毛球 3 条');
        eq(counts.custom, undefined, '不再有自定义类型');

        eq(built.customTypes.length, 0, '示例不再带自定义类型');
        built.sessions.forEach(function (session) {
          eq(session.customTypeId, null, session.id + ' 的 customTypeId 应为 null');
          if (session.type === 'badminton') {
            assert(session.detail && session.detail.rounds >= 1, session.id + ' 要有局数');
            assert(/^\d+:\d+$/.test(session.detail.score), session.id + ' 要有比分');
          }
        });
      });

      test('时间跨 10 周、最近就是今天、没有未来日期', function () {
        const sessions = seedBuild().sessions;
        const offsets = sessions.map(function (session) {
          return SL.Stats.diffDays(session.date, SEED_TODAY);
        });
        eq(Math.min.apply(null, offsets), 0, '最近一条就是今天');
        eq(Math.max.apply(null, offsets), 67, '最远一条 67 天前');
        const weeks = new Set(
          sessions.map(function (session) {
            return SL.Stats.weekStart(session.date, 1);
          })
        );
        eq(weeks.size, 10, '横跨 10 个自然周');
        sessions.forEach(function (session) {
          assert(session.date <= SEED_TODAY, session.id + ' 不能是未来日期');
        });
        for (let k = 0; k < 10; k += 1) {
          const inBucket = offsets.filter(function (offset) {
            return offset >= k * 7 && offset < (k + 1) * 7;
          });
          assert(inBucket.length >= 3, '第 ' + (k + 1) + ' 个 7 天桶至少 3 条，实际 ' + inBucket.length);
        }
      });

      test('确定性：同一天生成两次，id 与数值完全一致', function () {
        deepEq(seedBuild(), seedBuild(), '两次 build 的整份数据应完全相同');
        eq(JSON.stringify(seedBuild().sessions), JSON.stringify(seedBuild().sessions), 'sessions 的 JSON 逐字一致');
      });

      test('重量有小数、动作 ≥ 8 种、部位覆盖全部 6 个', function () {
        const sessions = seedBuild().sessions;
        const names = Object.create(null);
        const parts = Object.create(null);
        let decimalWeight = 0;
        let totalSets = 0;
        sessions.forEach(function (session) {
          if (session.type !== 'strength') return;
          session.detail.parts.forEach(function (part) {
            parts[part] = true;
          });
          session.detail.exercises.forEach(function (exercise) {
            names[exercise.name] = true;
            exercise.sets.forEach(function (set) {
              totalSets += 1;
              if (set.weight > 0 && Math.round(set.weight) !== set.weight) decimalWeight += 1;
            });
          });
        });
        eq(Object.keys(parts).length, 6, '6 个部位都有记录');
        assert(Object.keys(names).length >= 8, '至少 8 种动作，实际 ' + Object.keys(names).length);
        assert(decimalWeight >= 5, '带小数的重量至少 5 组，实际 ' + decimalWeight);
        assert(totalSets >= 40, '总组数够翻一页，实际 ' + totalSets);
      });

      test('通用字段合法：时间 / 时长 / 表现 / 心率 / 天气 / 时间戳', function () {
        seedBuild().sessions.forEach(function (session) {
          assert(/^([01]\d|2[0-3]):[0-5]\d$/.test(session.startTime), session.id + ' 的 startTime 是 HH:mm');
          assert(session.durationMin > 0 && session.durationMin <= 180, session.id + ' 时长在 1–180 分钟');
          assert(session.performance >= 1 && session.performance <= 5, session.id + ' 表现 1–5 星');
          assert(session.avgHr >= 60 && session.avgHr <= 180, session.id + ' 平均心率合理');
          assert(session.maxHr >= session.avgHr, session.id + ' 最高心率不低于平均');
          assert(session.calories > 0, session.id + ' 有热量');
          assert(
            session.weather && SL.Store.WEATHER_CODES.indexOf(session.weather.code) >= 0,
            session.id + ' 天气码合法'
          );
          eq(session.weather.auto, true, session.id + ' 天气是自动获取');
          assert(session.createdAt > 0 && session.createdAt === session.updatedAt, session.id + ' 时间戳由日期反推且稳定');
        });
      });

      test('每种类型的 detail 字段齐全', function () {
        const sessions = seedBuild().sessions;
        let checked = 0;
        sessions.forEach(function (session) {
          const detail = session.detail;
          if (session.type === 'strength') {
            assert(detail.parts.length >= 1, session.id + ' 力量要有部位');
            assert(detail.exercises.length >= 2, session.id + ' 至少 2 个动作');
            detail.exercises.forEach(function (exercise) {
              assert(exercise.sets.length >= 3, session.id + ' 每个动作至少 3 组');
            });
          } else if (session.type === 'incline') {
            assert(detail.avgGrade > 0 && detail.avgSpeed > 0 && detail.distance > 0, session.id + ' 爬坡三个字段都 > 0');
          } else if (session.type === 'swim') {
            assert(detail.distance >= 1000, session.id + ' 游泳距离 ≥ 1000m');
            assert(detail.poolLength === 25 || detail.poolLength === 50, session.id + ' 泳池 25 / 50m');
            assert(detail.avgSwolf > 0, session.id + ' 有 SWOLF');
            assert(SL.Store.STROKES.indexOf(detail.stroke) >= 0, session.id + ' 泳姿合法');
          } else if (session.type === 'run') {
            assert(detail.avgSpeed > 0 && detail.avgSpeed < 20, session.id + ' 跑步速度合理');
            assert(detail.distance > 0, session.id + ' 跑步距离 > 0');
          } else if (session.type === 'yoga') {
            assert(SL.Store.YOGA_STYLES.indexOf(detail.style) >= 0, session.id + ' 垫上 / 器械');
            assert(detail.course.length > 0, session.id + ' 有课程名');
          }
          checked += 1;
        });
        eq(checked, 34, '每条都检查到了');
      });

      test('跑步与爬坡的时长和「距离 ÷ 速度」对得上', function () {
        seedBuild().sessions.forEach(function (session) {
          if (session.type !== 'run' && session.type !== 'incline') return;
          const detail = session.detail;
          const expected = (detail.distance / detail.avgSpeed) * 60;
          assert(
            Math.abs(session.durationMin - expected) <= 1,
            session.id + ' 时长应与距离 ÷ 速度一致（实际 ' + session.durationMin + '，推算 ' + Math.round(expected) + '）'
          );
        });
      });

      test('有一天两条记录，日历「+N」有东西可演示', function () {
        const counts = dateCounts(seedBuild().sessions);
        const doubles = Object.keys(counts).filter(function (date) {
          return counts[date] >= 2;
        });
        eq(doubles.length, 1, '正好一天两练');
        eq(counts[doubles[0]], 2, '那天是 2 条');
      });
    });

    group('S2 · ensure：首次访问才灌，绝不污染', function () {
      test('空库首访：灌入 34 条，全部 demo', function () {
        withStore(null, function () {
          const info = SL.Seed.ensure({ today: SEED_TODAY });
          eq(info.seeded, true, '空库首访要灌');
          eq(info.added, 34, '灌 34 条');
          const doc = S.read();
          eq(doc.sessions.length, 34, '读回来 34 条');
          eq(SL.Seed.demoCount(doc), 34, '全部是示例数据');
          eq(doc.settings.demoCleared, false, '没清过示例');
          eq(doc.customTypes.length, 0, '示例不再带自定义类型');
        });
      });

      test('再调一次不重复灌，条数不变', function () {
        withStore(null, function () {
          SL.Seed.ensure({ today: SEED_TODAY });
          const info = SL.Seed.ensure({ today: SEED_TODAY });
          eq(info.seeded, false, '第二次不灌');
          eq(info.reason, 'occupied', '原因是库里已有记录');
          eq(S.read().sessions.length, 34, '条数还是 34');
          eq(S.read().customTypes.length, 0, '也没有多出自定义类型');
        });
      });

      test('库里已有真实记录时一条都不加', function () {
        withStore(null, function () {
          S.addSession({ type: 'run', date: SEED_TODAY, durationMin: 32, performance: 4 });
          const info = SL.Seed.ensure({ today: SEED_TODAY });
          eq(info.seeded, false, '有真实记录就不灌');
          eq(info.reason, 'occupied', '原因是库里已有记录');
          const doc = S.read();
          eq(doc.sessions.length, 1, '只有用户那一条');
          eq(SL.Seed.demoCount(doc), 0, '没有示例数据');
          eq(doc.settings.demoCleared, false, '不乱改设置');
        });
      });

      test('demoCleared 为真时，空库也不灌', function () {
        withStore(null, function () {
          const doc = S.read();
          doc.settings.demoCleared = true;
          S.write(doc);
          const info = SL.Seed.ensure({ today: SEED_TODAY });
          eq(info.seeded, false, '清过示例就不再回来');
          eq(info.reason, 'cleared', '原因是清过示例');
          eq(S.read().sessions.length, 0, '仍然是空的');
        });
      });

      test('灌进来的数据能通过 Store 的 normalize，字段不丢', function () {
        withStore(null, function () {
          SL.Seed.ensure({ today: SEED_TODAY });
          const doc = S.read();
          eq(doc.v, 1, 'schema 版本 1');
          doc.sessions.forEach(function (session) {
            assert(/^\d{4}-\d{2}-\d{2}$/.test(session.date), session.id + ' 日期格式');
            assert(session.detail && typeof session.detail === 'object', session.id + ' detail 还在');
          });
          const badminton = doc.sessions.filter(function (session) {
            return session.type === 'badminton';
          });
          eq(badminton.length, 3, '羽毛球 3 条都在');
          badminton.forEach(function (session) {
            assert(session.detail.rounds >= 1, session.id + ' 的局数还在');
            assert(/^\d+:\d+$/.test(session.detail.score), session.id + ' 的比分还在');
          });
        });
      });
    });

    group('S3 · clear：只删示例，真实记录留着', function () {
      test('只删 demo: true，真实记录一条不少', function () {
        withStore(null, function () {
          SL.Seed.ensure({ today: SEED_TODAY });
          const real = S.addSession({ type: 'run', date: SEED_TODAY, durationMin: 28, performance: 5 });
          const info = SL.Seed.clear();
          eq(info.removed, 34, '删掉 34 条示例');
          eq(info.kept, 1, '留下 1 条真实记录');
          const doc = S.read();
          eq(doc.sessions.length, 1, '库里只剩真实记录');
          eq(doc.sessions[0].id, real.id, '留下的是刚才那条');
          eq(doc.settings.demoCleared, true, '写上「已清过示例」');
          eq(SL.Seed.demoCount(doc), 0, '没有示例数据了');
        });
      });

      test('清除后刷新（再 ensure）不再自动生成', function () {
        withStore(null, function () {
          SL.Seed.ensure({ today: SEED_TODAY });
          S.addSession({ type: 'yoga', date: SEED_TODAY, durationMin: 50, performance: 4 });
          SL.Seed.clear();
          const info = SL.Seed.ensure({ today: SEED_TODAY });
          eq(info.seeded, false, '清过就不再灌');
          eq(info.reason, 'cleared', '原因是清过示例');
          eq(S.read().sessions.length, 1, '还是只有那 1 条真实记录');
        });
      });

      test('没灌过也能点清除：0 条被删，标记照样写上', function () {
        withStore(null, function () {
          const info = SL.Seed.clear();
          eq(info.removed, 0, '没有示例可删');
          eq(info.kept, 0, '也没留下什么');
          eq(S.read().settings.demoCleared, true, '标记写上了');
        });
      });

      test('清除示例不误删用户自己的自定义类型', function () {
        withStore(null, function () {
          SL.Seed.ensure({ today: SEED_TODAY });
          const mine = S.addCustomType({
            name: '飞盘',
            metrics: [{ id: 'm_1', name: '局数', unit: '局', type: 'number' }],
          });
          const info = SL.Seed.clear();
          eq(info.removed, 34, '示例记录删干净');
          eq(info.customTypeRemoved, 0, '用户的类型不能删');
          eq(S.read().customTypes.length, 1, '类型还在');
          eq(S.read().customTypes[0].id, mine.id, '留下的是用户那个类型');
        });
      });

      test('清除不动用户的设置', function () {
        withStore(null, function () {
          SL.Seed.ensure({ today: SEED_TODAY });
          S.updateSettings({ weeklyGoalCount: 5, weekStartsOn: 0 });
          SL.Seed.clear();
          const settings = S.read().settings;
          eq(settings.weeklyGoalCount, 5, '每周目标还是 5');
          eq(settings.weekStartsOn, 0, '周起始日还是周日');
          eq(settings.demoCleared, true, '只改了 demoCleared');
        });
      });
    });

    group('S4 · 示例数据能直接喂给统计层与建议层', function () {
      test('30 天区间 16 条，连续 10 周，平均表现不是 NaN', function () {
        const sessions = seedBuild().sessions;
        const opts = { today: SEED_TODAY, weekStartsOn: 1 };
        const range = SL.Stats.rangeOf('30d', opts);
        const recent = sessions.filter(function (session) {
          return SL.Stats.inRange(session, range);
        });
        eq(recent.length, 16, '最近 30 天 16 条');
        eq(SL.Stats.streakWeeks(sessions, opts), 10, '连续 10 周没断');
        const avg = SL.Stats.avgPerf(sessions);
        assert(avg !== null && avg >= 1 && avg <= 5, '平均表现在 1–5 之间，实际 ' + avg);
        eq(SL.Stats.monthly(sessions).length, 3, '跨 3 个月（11 月 / 12 月 / 1 月）');
      });

      test('byType 六种类型都出数，custom 用 custom:<id> 作 key', function () {
        const sessions = seedBuild().sessions;
        const types = SL.Stats.byType(sessions);
        eq(types.strength.sessions, 13, '力量 13 次');
        eq(types.run.sessions, 8, '跑步 8 次');
        eq(types.incline.sessions, 3, '爬坡 3 次');
        eq(types.swim.sessions, 3, '游泳 3 次');
        eq(types.yoga.sessions, 4, '瑜伽 4 次');
        eq(types.badminton.sessions, 3, '羽毛球 3 次');
        assert(!types['custom:ct_demo_badminton'], '不再出现示例自定义 key');
        const totalMinutes = Object.keys(types).reduce(function (sum, key) {
          return sum + types[key].minutes;
        }, 0);
        assert(totalMinutes > 1000, '总时长像真的，实际 ' + totalMinutes + ' 分钟');
      });

      test('byPart 六个部位都有容量，且没有 NaN', function () {
        const parts = SL.Stats.byPart(seedBuild().sessions);
        ['back', 'chest', 'shoulders', 'arms', 'core', 'legs'].forEach(function (part) {
          assert(parts[part], '部位 ' + part + ' 要有记录');
          assert(parts[part].sessions > 0, part + ' 的次数 > 0');
          assert(isFinite(parts[part].volume) && parts[part].volume > 0, part + ' 容量有限且 > 0');
          assert(isFinite(parts[part].sets) && parts[part].sets > 0, part + ' 组数有限且 > 0');
        });
        eq(
          SL.Stats.volumeOf({ type: 'strength', detail: { parts: ['back'], exercises: [] } }),
          0,
          '空动作容量是 0（不返回 NaN）'
        );
      });

      test('建议层能吃：1–3 张卡，文案里没有 NaN / undefined', function () {
        const cards = SL.Rules.build(seedDoc(), { today: SEED_TODAY, weekStartsOn: 1 });
        assert(cards.length >= 1, '示例数据应该至少给出一条建议');
        assert(cards.length <= 3, '最多 3 张');
        cards.forEach(function (card) {
          const text = card.title + card.reason + card.cta.label;
          assert(
            text.indexOf('NaN') < 0 && text.indexOf('undefined') < 0,
            card.id + ' 的文案不能有 NaN / undefined：' + text
          );
          assert(/[0-9]/.test(card.reason), card.id + ' 的 reason 要带数字');
        });
      });
    });
    /* ===== D 段 · 图表基础件（Phase 6） ===== */
    group('D1 · 折线：点数、单点、空、重绘', function () {
      test('7 个点：有 path，d 里没有 NaN，点圆和 aria 都在', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.line(host, { data: chartData([62, 68, 71, 69, 74, 79, 76]), suffix: ' kg' });
          const svg = svgOf(host);
          assert(svg, '应该画出一个 svg');
          eq(svg.getAttribute('role'), 'img', 'svg 带 role="img"');
          assert((svg.getAttribute('aria-label') || '').length > 0, 'svg 有 aria-label');
          const paths = host.querySelectorAll('path');
          assert(paths.length >= 1, '折线要有 path，实际 ' + paths.length);
          dAttrs(paths, function (d) {
            assert(d && d.indexOf('NaN') < 0, 'path 的 d 不能含 NaN：' + d.slice(0, 40));
          });
          eq(host.querySelectorAll('circle.chart__dot').length, 7, '7 个数据点各一个圆');
          eq(host.querySelectorAll('circle.chart__hit').length, 7, '7 个命中区');
          handle.destroy();
          eq(host.querySelectorAll('svg').length, 0, 'destroy 后不留 svg');
        } finally {
          dropHost(host);
        }
      });

      test('单点：不画线，只有圆点和数值标签', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.line(host, { data: [{ label: '本周', value: 8400 }], suffix: ' kg' });
          eq(host.querySelectorAll('path').length, 0, '单点没有折线 path');
          eq(host.querySelectorAll('circle.chart__dot').length, 1, '有一个圆点');
          const values = host.querySelectorAll('text.chart__value');
          eq(values.length, 1, '有一个数值标签');
          assert(values[0].textContent.indexOf('8,400') >= 0, '数值标签写 8,400，实际 ' + values[0].textContent);
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });

      test('空数组：不抛错、不画 svg，update 能补上也能再清空', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.line(host, { data: [] });
          eq(host.querySelectorAll('svg').length, 0, '空数据不画图');
          eq(host.getAttribute('data-empty'), 'true', '容器标了 data-empty');
          handle.update([{ label: '本周', value: 6200 }]);
          eq(host.querySelectorAll('svg').length, 1, 'update 后补上 svg');
          eq(host.getAttribute('data-empty'), null, '有数据后去掉 data-empty');
          handle.update([]);
          eq(host.querySelectorAll('svg').length, 0, '再 update 成空又清掉');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });

      test('容器变宽：按实际像素重绘，viewBox 跟着容器', function () {
        const host = chartHost(260);
        let handle = null;
        return Promise.resolve()
          .then(function () {
            handle = SL.Charts.line(host, { data: chartData([1, 2, 3, 4, 5]) });
            const svg = svgOf(host);
            assert(svg, '先要有 svg');
            eq(Math.round(Number(svg.getAttribute('width'))), 260, '初始宽 260');
            host.style.width = '320px';
            return waitFor(function () {
              const node = svgOf(host);
              return node && Math.round(Number(node.getAttribute('width'))) === 320;
            }, 1500);
          })
          .then(function (ok) {
            assert(ok, '宽度变化后应重绘成 320px');
            const box = svgOf(host).getAttribute('viewBox').split(' ');
            eq(Math.round(Number(box[2])), 320, 'viewBox 宽度 = 容器宽');
            handle.destroy();
            dropHost(host);
          })
          .catch(function (err) {
            if (handle) handle.destroy();
            dropHost(host);
            throw err;
          });
      });
    });

    group('D2 · 条形：条数、长标签、高度', function () {
      test('5 条：每条一个 rect，长标签截断，高度随条数', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.bars(host, {
            data: [
              { label: '哑铃飞鸟（上斜 30°）', value: 128 },
              { label: '罗马尼亚硬拉', value: 96 },
              { label: '高位下拉（宽握）', value: 84 },
              { label: '绳索卷腹', value: 62 },
              { label: '侧平举', value: 41 },
            ],
            suffix: ' 组',
          });
          eq(host.querySelectorAll('rect.chart__bar').length, 5, '5 条各一个 rect');
          eq(host.querySelectorAll('rect.chart__track').length, 5, '5 条各一条底轨');
          eq(Number(svgOf(host).getAttribute('height')), 158, '5 条 → 5 × 30 + 8 = 158');
          const labels = host.querySelectorAll('text.chart__label');
          eq(labels.length, 5, '5 个标签');
          assert(labels[0].textContent.indexOf('…') >= 0, '长标签要截断：' + labels[0].textContent);
          assert(svgOf(host).textContent.indexOf('NaN') < 0, '不出现 NaN');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });
    });

    group('D3 · 柱状：0 值占位与刻度', function () {
      test('12 个月含 2 个 0：每根柱都占位，0 高度也保留', function () {
        const host = chartHost(360);
        try {
          const months = ['1 月', '2 月', '3 月', '4 月', '5 月', '6 月', '7 月', '8 月', '9 月', '10 月', '11 月', '12 月'];
          const values = [3, 4, 2, 0, 5, 4, 3, 6, 5, 0, 4, 7];
          const handle = SL.Charts.columns(host, {
            data: months.map(function (label, index) {
              return { label: label, value: values[index] };
            }),
            aria: '今年每月训练次数，最高 7 次',
          });
          const bars = host.querySelectorAll('rect.chart__bar');
          eq(bars.length, 12, '12 个月各一根柱');
          const zero = Array.prototype.filter.call(bars, function (node) {
            return Number(node.getAttribute('height')) === 0;
          });
          eq(zero.length, 2, '两个月没练 → 两根 0 高度柱');
          eq(svgOf(host).getAttribute('aria-label'), '今年每月训练次数，最高 7 次', 'aria 用页面给的那句');
          assert(svgOf(host).textContent.indexOf('NaN') < 0, '刻度文字不出现 NaN');
          assert(host.querySelectorAll('text').length > 4, '至少画了刻度与月份标签');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });
    });

    group('D4 · 环形：切片、合计、图例', function () {
      test('3 片：切片数对，中心是合计，图例 3 项', function () {
        const host = chartHost(360);
        try {
          const handle = SL.Charts.donut(host, {
            data: [
              { label: '自由泳', value: 18 },
              { label: '蛙泳', value: 9 },
              { label: '仰泳', value: 3 },
            ],
            suffix: ' 次',
            totalLabel: '次',
          });
          eq(host.querySelectorAll('path.chart__slice').length, 3, '3 个切片');
          const total = host.querySelector('text.chart__total');
          assert(total && total.textContent === '30', '中心合计 30，实际 ' + (total && total.textContent));
          eq(host.querySelectorAll('.chart__legend li').length, 3, '图例 3 项');
          assert(host.textContent.indexOf('60%') >= 0, '自由泳占 60%，图例里要写');
          dAttrs(host.querySelectorAll('path.chart__slice'), function (d) {
            assert(d.indexOf('NaN') < 0, '环形 path 不能含 NaN');
          });
          handle.destroy();
          eq(host.querySelectorAll('svg').length, 0, 'destroy 后清空');
        } finally {
          dropHost(host);
        }
      });

      test('单一切片画成整圆；总量 0 也不崩', function () {
        const host = chartHost(320);
        try {
          const one = SL.Charts.donut(host, { data: [{ label: '自由泳', value: 32 }], suffix: ' 次' });
          const slice = host.querySelector('path.chart__slice');
          assert(slice, '单一切片也要画');
          const d = slice.getAttribute('d');
          assert(d.indexOf('NaN') < 0, 'd 不含 NaN');
          eq((d.match(/A/g) || []).length, 4, '外圈两段弧 + 内圈两段弧，正好一整圆');
          one.destroy();

          const empty = SL.Charts.donut(host, { data: [{ label: '自由泳', value: 0 }] });
          eq(host.querySelectorAll('path.chart__slice').length, 0, '总量 0 不画切片');
          eq(host.querySelector('text.chart__total').textContent, '0', '中心写 0');
          empty.destroy();
        } finally {
          dropHost(host);
        }
      });
    });

    group('D5 · tooltip 与无障碍', function () {
      test('pointermove 出 tooltip，pointerleave 收起', function () {
        const host = chartHost(320);
        const tip = document.getElementById('sl-tooltip');
        assert(tip, '页面里要有 #sl-tooltip');
        try {
          const handle = SL.Charts.line(host, { data: chartData([62, 68, 71]), suffix: ' kg' });
          const hit = host.querySelector('circle.chart__hit');
          assert(hit, '要有命中区');
          hit.dispatchEvent(new Event('pointermove', { bubbles: true }));
          eq(tip.hidden, false, '移上去 tooltip 出现');
          assert(tip.textContent.indexOf('第 1 周') >= 0, 'tooltip 带标签，实际 ' + tip.textContent);
          assert(tip.textContent.indexOf('62 kg') >= 0, 'tooltip 带数值，实际 ' + tip.textContent);
          hit.dispatchEvent(new Event('pointerleave', { bubbles: true }));
          eq(tip.hidden, true, '移开 tooltip 收起');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });

      test('四种图都有 role="img" 与 aria-label，destroy 清干净', function () {
        const host = chartHost(320);
        try {
          const kinds = [
            ['line', { data: chartData([1, 2, 3]) }],
            ['bars', { data: [{ label: '背部', value: 3 }] }],
            ['columns', { data: [{ label: '1 月', value: 2 }] }],
            ['donut', { data: [{ label: '自由泳', value: 5 }] }],
          ];
          kinds.forEach(function (pair) {
            const handle = SL.Charts[pair[0]](host, pair[1]);
            const svg = host.querySelector('svg');
            assert(svg, pair[0] + ' 要画出 svg');
            eq(svg.getAttribute('role'), 'img', pair[0] + ' 带 role="img"');
            assert((svg.getAttribute('aria-label') || '').length > 5, pair[0] + ' 的 aria-label 不能太短');
            handle.destroy();
            eq(host.querySelectorAll('svg').length, 0, pair[0] + ' destroy 后清空');
          });
        } finally {
          dropHost(host);
        }
      });
    });
    /* ===== D 段 · 日历星图（Phase 7） ===== */
    group('D6 · 日历：月份行数、跨年、闰年', function () {
      test('2026-02：28 天、周日起始 → 5 行 35 格', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.calendar(host, { month: '2026-02', today: '2026-02-10' });
          const cells = host.querySelectorAll('.cal__day');
          eq(cells.length, 35, '6 个补灰 + 28 天 = 34，补到 5 行 35 格');
          eq(host.querySelectorAll('a.cal__day').length, 28, '本月 28 天都是链接');
          eq(host.querySelectorAll('.cal__day.is-other').length, 7, '补灰 6 个上月 + 1 个下月');
          const links = host.querySelectorAll('a.cal__day');
          eq(links[0].getAttribute('data-date'), '2026-02-01', '第一格是 2 月 1 日');
          eq(links[27].getAttribute('data-date'), '2026-02-28', '最后一格是 2 月 28 日');
          eq(host.querySelectorAll('.cal__head .cal__wd').length, 7, '表头 7 列');
          eq(host.querySelector('.cal__head .cal__wd').textContent, '周一', '第一列是周一');
          eq(host.querySelectorAll('.cal__head .cal__wd')[6].textContent, '周日', '最后一列是周日');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });

      test('2026-03：31 天 → 6 行 42 格', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.calendar(host, { month: '2026-03', today: '2026-03-10' });
          eq(host.querySelectorAll('.cal__day').length, 42, '6 个补灰 + 31 天 = 37，补到 6 行 42 格');
          eq(host.querySelectorAll('a.cal__day').length, 31, '3 月 31 天');
          const links = host.querySelectorAll('a.cal__day');
          eq(links[0].getAttribute('data-date'), '2026-03-01', '第一格是 3 月 1 日');
          eq(links[30].getAttribute('data-date'), '2026-03-31', '最后一格是 3 月 31 日');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });

      test('2025-12 → 2026-01 跨年：切月后日期不串', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.calendar(host, { month: '2025-12', today: '2025-12-20' });
          eq(host.querySelectorAll('.cal__day').length, 35, '2025-12 从周一开始，31 天 → 5 行 35 格');
          eq(host.querySelectorAll('.cal__day.is-other').length, 4, '只有结尾 4 个补灰');
          eq(host.querySelector('a.cal__day').getAttribute('data-date'), '2025-12-01', '第一格是 12 月 1 日（周一）');

          handle.update({ month: '2026-01', today: '2026-01-18' });
          eq(host.querySelectorAll('.cal__day').length, 35, '2026-01：3 + 31 = 34 → 5 行 35 格');
          const links = host.querySelectorAll('a.cal__day');
          eq(links[0].getAttribute('data-date'), '2026-01-01', '切月后第一格是 1 月 1 日');
          eq(links[links.length - 1].getAttribute('data-date'), '2026-01-31', '最后一格是 1 月 31 日');
          const others = host.querySelectorAll('.cal__day.is-other');
          eq(others.length, 4, '开头 3 个（12/29–31）+ 结尾 1 个');
          eq(others[0].textContent, '29', '补灰从上月 29 日开始');
          eq(others[2].textContent, '31', '开头补到 31 日');
          let stale = 0;
          Array.prototype.forEach.call(links, function (link) {
            if (link.getAttribute('data-date').indexOf('2025') === 0) stale += 1;
          });
          eq(stale, 0, '切到 2026-01 后没有 2025 的链接');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });

      test('2024-02 闰年：29 天都在，最后一格是 02-29', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.calendar(host, { month: '2024-02', today: '2024-02-15' });
          eq(host.querySelectorAll('.cal__day').length, 35, '3 个补灰 + 29 天 = 32，补到 5 行 35 格');
          const links = host.querySelectorAll('a.cal__day');
          eq(links.length, 29, '闰年 2 月 29 天');
          eq(links[28].getAttribute('data-date'), '2024-02-29', '最后一格是 2 月 29 日');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });
    });

    group('D7 · 日历：今天高亮、点击命中、Tab 逐日走', function () {
      test('今天只高亮一格，且带 aria-current', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.calendar(host, { month: '2026-01', today: '2026-01-18' });
          const today = host.querySelectorAll('.cal__day.is-today');
          eq(today.length, 1, '只有一格是今天');
          eq(today[0].getAttribute('data-date'), '2026-01-18', '金框落在 1 月 18 日');
          eq(today[0].getAttribute('aria-current'), 'date', '今天带 aria-current="date"');
          eq(host.querySelectorAll('[aria-current]').length, 1, '整张图只有一个 aria-current');
          assert(today[0].getAttribute('aria-label').indexOf('周日') >= 0, '1 月 18 日是周日');
          handle.update({ month: '2026-02' });
          eq(host.querySelectorAll('.cal__day.is-today').length, 0, '换到不含今天的月份就没有金框');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });

      test('每天链接都指向当天页，点击命中正确日期', function () {
        const host = chartHost(320);
        const seen = [];
        function onClick(event) {
          const link = event.target.closest ? event.target.closest('a.cal__day') : null;
          if (!link) return;
          event.preventDefault();
          seen.push(link.getAttribute('data-date'));
        }
        host.addEventListener('click', onClick);
        try {
          const handle = SL.Charts.calendar(host, { month: '2026-01', today: '2026-01-18' });
          const links = host.querySelectorAll('a.cal__day');
          eq(links.length, 31, '1 月 31 天都是链接');
          let wrong = 0;
          Array.prototype.forEach.call(links, function (link) {
            if (link.getAttribute('href') !== 'day.html?date=' + link.getAttribute('data-date')) wrong += 1;
          });
          eq(wrong, 0, '31 个 href 都等于 day.html?date=当天');
          host.querySelector('a.cal__day[data-date="2026-01-07"]').dispatchEvent(
            new MouseEvent('click', { bubbles: true, cancelable: true })
          );
          eq(seen.length, 1, '点击命中一格');
          eq(seen[0], '2026-01-07', '命中 1 月 7 日');
          handle.destroy();
        } finally {
          host.removeEventListener('click', onClick);
          dropHost(host);
        }
      });

      test('Tab 能逐日聚焦：本月每天都是可聚焦链接，补灰格子不进 Tab', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.calendar(host, { month: '2026-01', today: '2026-01-18' });
          const links = host.querySelectorAll('a.cal__day');
          let blocked = 0;
          Array.prototype.forEach.call(links, function (link) {
            if (!link.hasAttribute('href') || link.getAttribute('tabindex') === '-1') blocked += 1;
          });
          eq(blocked, 0, '31 天都不带 tabindex="-1"，Tab 能走到');
          const target = host.querySelector('a.cal__day[data-date="2026-01-09"]');
          target.focus({ preventScroll: true });
          eq(document.activeElement, target, '聚焦后 activeElement 就是 1 月 9 日那格');
          let focusableOthers = 0;
          Array.prototype.forEach.call(host.querySelectorAll('.cal__day.is-other'), function (cell) {
            if (cell.hasAttribute('href') || cell.hasAttribute('tabindex')) focusableOthers += 1;
            if (!cell.hasAttribute('aria-hidden')) focusableOthers += 1;
          });
          eq(focusableOthers, 0, '补灰格子不可聚焦，且对读屏隐藏');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });
    });

    group('D8 · 日历：+N、aria、空白月与销毁', function () {
      const FOUR = [
        {
          date: '2026-01-09',
          items: [
            { type: 'strength', label: '力量' },
            { type: 'run', label: '跑步' },
            { type: 'swim', label: '游泳' },
            { type: 'incline', label: '爬坡' },
          ],
        },
      ];

      test('一天 4 种运动 → 3 个色点 + +1，aria 与 tooltip 列全部', function () {
        const host = chartHost(320);
        const tip = document.getElementById('sl-tooltip');
        try {
          const handle = SL.Charts.calendar(host, { month: '2026-01', today: '2026-01-18', days: FOUR });
          const day = host.querySelector('a.cal__day[data-date="2026-01-09"]');
          eq(day.querySelectorAll('.cal__dot').length, 3, '最多 3 个色点');
          eq(day.querySelector('.cal__more').textContent, '+1', '第 4 种显示 +1');
          assert(day.className.indexOf('has-items') >= 0, '有记录的日子带 has-items');
          ['力量', '跑步', '游泳', '爬坡'].forEach(function (label) {
            assert(day.getAttribute('aria-label').indexOf(label) >= 0, 'aria-label 含「' + label + '」');
          });
          day.dispatchEvent(new Event('pointermove', { bubbles: true }));
          eq(tip.hidden, false, 'hover 出 tooltip');
          assert(tip.textContent.indexOf('1 月 9 日') >= 0, 'tooltip 带日期，实际 ' + tip.textContent);
          assert(tip.textContent.indexOf('爬坡') >= 0, 'tooltip 不受 3 个点限制，列出全部');
          day.dispatchEvent(new Event('pointerleave', { bubbles: true }));
          eq(tip.hidden, true, '移开收起 tooltip');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });

      test('没记录的日子写「没有记录」，没有色点也没有 +N', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.calendar(host, { month: '2026-01', today: '2026-01-18', days: FOUR });
          const blank = host.querySelector('a.cal__day[data-date="2026-01-10"]');
          eq(blank.querySelectorAll('.cal__dot').length, 0, '没有记录就没有色点');
          assert(blank.getAttribute('aria-label').indexOf('没有记录') >= 0, 'aria-label 写没有记录');
          eq(blank.querySelectorAll('.cal__more').length, 0, '没有 +N');
          eq(host.querySelectorAll('.cal__day.has-items').length, 1, '只有 1 月 9 日有 has-items');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });

      test('空白月照样画网格；月份非法才置 data-empty；destroy 清干净', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.calendar(host, { month: '2026-01', days: [] });
          eq(host.querySelectorAll('.cal__grid').length, 1, '一条记录都没有也画网格');
          eq(host.getAttribute('data-empty'), null, '空白月不置 data-empty');
          eq(host.querySelectorAll('a.cal__day').length, 31, '31 天照样是链接');
          assert((host.getAttribute('aria-label') || '').indexOf('还没有记录') >= 0, '总标签写还没有记录');

          handle.update({ month: '2026-13' });
          eq(host.querySelectorAll('.cal__grid').length, 0, '非法月份不画网格');
          eq(host.getAttribute('data-empty'), 'true', '非法月份置 data-empty');

          handle.update({ month: '2026-03' });
          eq(host.getAttribute('data-empty'), null, '改回有效月份后移除 data-empty');
          eq(host.querySelectorAll('a.cal__day').length, 31, '3 月 31 天');

          handle.destroy();
          eq(host.childElementCount, 0, 'destroy 清空容器');
          eq(host.hasAttribute('data-chart'), false, 'destroy 摘掉 data-chart');
          eq(host.hasAttribute('role'), false, 'destroy 摘掉 role');
          eq(host.hasAttribute('aria-label'), false, 'destroy 摘掉 aria-label');
        } finally {
          dropHost(host);
        }
      });

      test('7 列、日期不重复；自定义 href 与 aria 生效', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.calendar(host, {
            month: '2026-01',
            href: function (date) {
              return 'day.html?date=' + date + '&ref=calendar';
            },
            aria: '自定义 aria',
          });
          const columns = window.getComputedStyle(host.querySelector('.cal__grid')).gridTemplateColumns;
          eq(columns.split(' ').length, 7, '网格是 7 列，实际 ' + columns);
          const links = host.querySelectorAll('a.cal__day');
          const seen = Object.create(null);
          let dup = 0;
          Array.prototype.forEach.call(links, function (link) {
            const date = link.getAttribute('data-date');
            if (seen[date]) dup += 1;
            seen[date] = true;
            if (link.getAttribute('href').indexOf('&ref=calendar') < 0) dup += 1;
          });
          eq(dup, 0, '31 个日期都不重复，自定义 href 生效');
          eq(host.getAttribute('role'), 'group', '容器 role="group"');
          eq(host.getAttribute('aria-label'), '自定义 aria', 'aria 用页面给的那句');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });
    });

    group('D9 · 频次方块：类型卡、0 次、空态与销毁', function () {
      test('按类型出卡：次数 / 时长 / href / 色值 / aria 都对', function () {
        const host = chartHost(360);
        try {
          const handle = SL.Charts.tiles(host, {
            periodLabel: '本月',
            data: [
              { key: 'strength', type: 'strength', label: '力量', count: 3, minutes: 125, href: 'sport.html?type=strength' },
              { key: 'run', type: 'run', label: '跑步', count: 0, minutes: 0, href: 'sport.html?type=run' },
              { key: 'gym', type: 'custom:gym', label: '健身房', count: 0, minutes: 0, href: 'sport.html?type=custom%3Agym', color: '#123456' },
            ],
          });

          eq(host.getAttribute('data-chart'), 'tiles', '容器标记 data-chart="tiles"');
          eq(host.getAttribute('role'), 'group', '容器 role="group"');
          eq(host.querySelectorAll('.tiles__item').length, 3, '3 种运动 3 张卡');
          eq(host.querySelectorAll('a.tile').length, 3, '每张卡都是链接');

          const strength = host.querySelector('a.tile[data-type="strength"]');
          eq(strength.getAttribute('href'), 'sport.html?type=strength', '链接指向专属页');
          eq(strength.querySelector('.tile__face--count .tile__num').textContent, '3', '正面写次数');
          eq(strength.querySelector('.tile__face--time .tile__num').textContent, '2.1', '125 分钟折成 2.1h');
          eq(strength.querySelector('.tile__face--time .tile__unit').textContent, 'h', '超过 1 小时用小时');
          assert(strength.style.getPropertyValue('--tile-color').indexOf('--c-strength') >= 0, '力量用力量色');
          const aria = strength.getAttribute('aria-label');
          assert(aria.indexOf('本月') >= 0, 'aria 带区间：' + aria);
          assert(aria.indexOf('3 次') >= 0, 'aria 带次数：' + aria);
          assert(aria.indexOf('2 小时 5 分钟') >= 0, 'aria 带完整时长：' + aria);
          assert(aria.indexOf('打开力量专属页') >= 0, 'aria 说明打开哪里：' + aria);

          const run = host.querySelector('a.tile[data-type="run"]');
          eq(run.querySelector('.tile__face--count .tile__num').textContent, '0', '0 次也保留卡片');
          eq(run.querySelector('.tile__face--time .tile__num').textContent, '0', '0 分钟写 0，不写 NaN');
          eq(run.querySelector('.tile__face--time .tile__unit').textContent, '分', '不足 1 小时用分');

          const gym = host.querySelector('a.tile[data-type="custom:gym"]');
          eq(gym.getAttribute('data-key'), 'gym', 'data-key 保留调用方的 key');
          eq(gym.style.getPropertyValue('--tile-color'), '#123456', '自定义色原样落到 --tile-color');
          assert(gym.getAttribute('aria-label').indexOf('健身房') >= 0, '自定义类型 aria 用自定义名');
          eq(gym.querySelector('.tile__label').textContent, '健身房', '卡片标签用自定义名');

          const rootAria = host.getAttribute('aria-label');
          assert(rootAria.indexOf('3 种运动') >= 0, '根 aria 说几种运动：' + rootAria);
          assert(rootAria.indexOf('本月') >= 0, '根 aria 带区间：' + rootAria);
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });

      test('自定义名字与 icon / art 兜底，没有空图也没有破图', function () {
        const host = chartHost(360);
        try {
          const handle = SL.Charts.tiles(host, {
            data: [
              { type: 'strength', label: '力量', count: 1, minutes: 30, art: 'magic', href: 'sport.html?type=strength' },
              { type: 'custom:gym', label: '拉伸', count: 1, minutes: 10, icon: 'sparkle', href: 'sport.html?type=custom%3Agym' },
            ],
          });
          const art = host.querySelector('a.tile[data-type="strength"] img.tile__art');
          assert(art, '有 art 的类型出 <img>');
          eq(art.getAttribute('data-art'), 'magic', 'img 标了 art 名');
          eq(art.getAttribute('alt'), '', '装饰图 alt 为空');

          const icon = host.querySelector('a.tile[data-type="custom:gym"] .tile__icon');
          assert(icon && icon.querySelector('svg'), '有 icon 的类型用 SVG 图标');
          eq(host.querySelectorAll('img.tile__art').length, 1, '不该多出别的图');
          eq(host.querySelectorAll('.tile__label').length, 2, '两张卡都有名字');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });

      test('空数据是空态：不画 0、不留 role；update 出卡、再清空、destroy 干净', function () {
        const host = chartHost(360);
        try {
          const handle = SL.Charts.tiles(host, { data: [], periodLabel: '今年' });
          eq(host.getAttribute('data-empty'), 'true', '空数据置 data-empty');
          eq(host.querySelectorAll('a.tile').length, 0, '空数据不画卡');
          eq(host.hasAttribute('role'), false, '空态不留 role');
          eq(host.hasAttribute('data-chart'), false, '空态不标 data-chart');

          handle.update([
            { type: 'run', label: '跑步', count: 1, minutes: 30, href: 'sport.html?type=run' },
          ]);
          eq(host.getAttribute('data-empty'), null, '有数据后摘掉 data-empty');
          eq(host.getAttribute('data-chart'), 'tiles', '有数据后标 data-chart');
          eq(host.getAttribute('role'), 'group', '有数据后补 role');
          eq(host.querySelectorAll('a.tile').length, 1, 'update 出一张卡');
          assert(host.getAttribute('aria-label').indexOf('今年') >= 0, 'update 保留区间');
          assert(host.querySelector('a.tile').getAttribute('aria-label').indexOf('30 分钟') >= 0, '30 分钟写完整时长');

          handle.update({ data: [] });
          eq(host.getAttribute('data-empty'), 'true', '再清空回到空态');
          eq(host.querySelectorAll('a.tile').length, 0, '再清空不剩卡');

          handle.destroy();
          eq(host.childElementCount, 0, 'destroy 清空容器');
          eq(host.hasAttribute('data-chart'), false, 'destroy 摘 data-chart');
          eq(host.hasAttribute('data-empty'), false, 'destroy 摘 data-empty');
          eq(host.hasAttribute('role'), false, 'destroy 摘 role');
          eq(host.hasAttribute('aria-label'), false, 'destroy 摘 aria-label');
        } finally {
          dropHost(host);
        }
      });

      test('负数 / 脏数据不写 NaN，次数归 0、分钟归 0', function () {
        const host = chartHost(320);
        try {
          const handle = SL.Charts.tiles(host, {
            data: [
              { type: 'swim', label: '游泳', count: -2, minutes: -20, href: 'sport.html?type=swim' },
              { type: 'run', label: '跑步', count: 'x', minutes: 'y', href: 'sport.html?type=run' },
            ],
          });
          const text = host.textContent + ' ' + host.getAttribute('aria-label') + ' ' +
            Array.prototype.map.call(host.querySelectorAll('a.tile'), function (a) {
              return a.getAttribute('aria-label');
            }).join(' ');
          assert(text.indexOf('NaN') < 0, '不能出现 NaN：' + text);
          assert(text.indexOf('undefined') < 0, '不能出现 undefined：' + text);
          eq(host.querySelectorAll('a.tile[data-type="swim"] .tile__num')[0].textContent, '0', '负数次数归 0');
          eq(host.querySelectorAll('a.tile[data-type="swim"] .tile__num')[1].textContent, '0', '负数分钟归 0');
          handle.destroy();
        } finally {
          dropHost(host);
        }
      });
    });

    /* ===== D 段 · 记录页（Phase 9） ===== */
    group('D10 · 记录页：参数白名单、校验、表单读写与保存', function () {
      test('readParams 只认三个回跳目标，非法 ref / date 回落', function () {
        eq(SL.Log.safeRef('index.html'), 'index.html', 'index.html 合法');
        eq(SL.Log.safeRef('sport.html?type=run'), 'sport.html?type=run', 'sport + query 合法');
        eq(SL.Log.safeRef('day.html?date=2026-12-07#top'), 'day.html?date=2026-12-07#top', 'day + hash 合法');
        eq(SL.Log.safeRef('https://evil.example/'), null, '外站不合法');
        eq(SL.Log.safeRef('//evil.example/'), null, '协议相对不合法');
        eq(SL.Log.safeRef('index.html/../../evil'), null, '路径穿越不合法');
        eq(SL.Log.safeRef('log.html'), null, '记录页自己不在白名单');

        const ok = SL.Log.readParams('?type=run&date=2026-12-03&ref=' + encodeURIComponent('sport.html?type=run'));
        eq(ok.type, 'run', 'type 原样带回');
        eq(ok.date, '2026-12-03', '合法 date 保留');
        eq(ok.ref, 'sport.html?type=run', '合法 ref 保留');

        const bad = SL.Log.readParams('?date=2026-02-30&ref=' + encodeURIComponent('https://evil.example/'));
        eq(bad.date, '', '不存在的日期丢掉');
        eq(bad.ref, 'index.html', '非法 ref 回落首页');
      });

      test('validate：必填、未来日期、时长 / 心率 / 热量 / 表现边界', function () {
        const base = {
          type: 'strength', date: '2026-12-07', startTime: '19:30', durationMin: 45,
          calories: null, avgHr: null, maxHr: null, performance: 4, note: '',
        };
        const today = { today: '2026-12-07' };
        eq(SL.Log.validate(base, today).ok, true, '基准值通过');

        const missing = Object.assign({}, base, { date: '', startTime: '', durationMin: null, performance: 0 });
        const m = SL.Log.validate(missing, today);
        eq(m.ok, false, '空必填不通过');
        assert(!!m.errors.date && !!m.errors.startTime && !!m.errors.durationMin && !!m.errors.performance, '四个必填都报错');
        eq(m.first, 'date', '第一处错误按字段顺序');

        eq(!!SL.Log.validate(Object.assign({}, base, { date: '2026-12-08' }), today).errors.date, true, '未来日期被拦');
        eq(!!SL.Log.validate(Object.assign({}, base, { date: '2026-02-30' }), today).errors.date, true, '不存在的日期被拦');
        eq(!!SL.Log.validate(Object.assign({}, base, { startTime: '9:30' }), today).errors.startTime, true, '时间格式被拦');
        eq(!!SL.Log.validate(Object.assign({}, base, { durationMin: 0 }), today).errors.durationMin, true, '0 分钟被拦');
        eq(!!SL.Log.validate(Object.assign({}, base, { durationMin: 1441 }), today).errors.durationMin, true, '超过 1440 被拦');
        eq(!!SL.Log.validate(Object.assign({}, base, { durationMin: 1.5 }), today).errors.durationMin, true, '小数分钟被拦');
        eq(!!SL.Log.validate(Object.assign({}, base, { calories: -1 }), today).errors.calories, true, '负热量被拦');
        eq(!!SL.Log.validate(Object.assign({}, base, { avgHr: 29 }), today).errors.avgHr, true, '心率下限被拦');
        eq(!!SL.Log.validate(Object.assign({}, base, { maxHr: 251 }), today).errors.maxHr, true, '心率上限被拦');
        eq(!!SL.Log.validate(Object.assign({}, base, { avgHr: 150, maxHr: 140 }), today).errors.maxHr, true, '心率倒挂被拦');
        eq(!!SL.Log.validate(Object.assign({}, base, { performance: 6 }), today).errors.performance, true, '星级上限被拦');
        eq(!!SL.Log.validate(Object.assign({}, base, { note: '星'.repeat(2001) }), today).errors.note, true, '备注超长被拦');
      });

      test('fillForm / readForm 往返：类型、数字、可选空值、星级文字', function () {
        const form = logFormHost();
        try {
          SL.Log.fillForm(form, {
            type: 'strength', date: '2026-12-02', startTime: '19:30', durationMin: 60,
            calories: 0, avgHr: 120, maxHr: 150, performance: 4, note: '背部状态好',
          });
          const values = SL.Log.readForm(form);
          eq(values.type, 'strength', '类型读回');
          eq(values.date, '2026-12-02', '日期读回');
          eq(values.startTime, '19:30', '时间读回');
          eq(values.durationMin, 60, '时长是数字');
          eq(values.calories, 0, '0 热量保留，不当作空');
          eq(values.avgHr, 120, '平均心率读回');
          eq(values.maxHr, 150, '最高心率读回');
          eq(values.performance, 4, '星级读回');
          eq(values.note, '背部状态好', '备注读回');
          eq(form.querySelector('[data-field="performance"]').getAttribute('data-value'), '4', '星级写入 data-value');
          eq(form.querySelector('.perf-btn[data-perf="4"]').getAttribute('aria-checked'), 'true', '第 4 颗星选中');
          eq(form.querySelector('.perf-btn[data-perf="3"]').getAttribute('aria-checked'), 'false', '旧星取消');
          eq(form.querySelector('[data-perf-label]').textContent, '很好', '星级文字跟着走');

          SL.Log.fillForm(form, { type: 'strength', performance: 3 });
          const blank = SL.Log.readForm(form);
          eq(blank.durationMin, null, '空数字读成 null');
          eq(blank.calories, null, '空热量读成 null');
          eq(blank.avgHr, null, '空心率读成 null');
          eq(blank.note, '', '空备注读成空串');
        } finally {
          dropHost(form);
        }
      });

      test('保存新建 / 编辑：id、updatedAt、createdAt 与空详情', function () {
        withStore({}, function () {
          const values = {
            type: 'strength', date: '2026-12-07', startTime: '19:30', durationMin: 45,
            calories: null, avgHr: 120, maxHr: 150, performance: 4, note: '第一次',
          };
          const created = SL.Log.save(values, '');
          assert(!!created.id, '新建有 id');
          eq(created.type, 'strength', '类型写对');
          eq(created.durationMin, 45, '时长写对');
          eq(created.performance, 4, '表现写对');
          eq(created.note, '第一次', '备注写对');
          deepEq(created.detail, { parts: [], exercises: [] }, '力量详情默认空结构');
          eq(SL.Store.getSession(created.id).id, created.id, '能从 Store 读回');

          const updated = SL.Log.save(Object.assign({}, values, { durationMin: 50, performance: 5 }, { note: '第二次' }), created.id);
          eq(updated.id, created.id, '编辑不换 id');
          eq(updated.createdAt, created.createdAt, 'createdAt 不变');
          assert(updated.updatedAt >= created.updatedAt, 'updatedAt 不倒退');
          eq(SL.Store.getSession(created.id).durationMin, 50, 'Store 里是新时长');
          eq(SL.Store.getSession(created.id).performance, 5, 'Store 里是新表现');
          eq(SL.Store.read().sessions.length, 1, '编辑不新增记录');

          throws(function () {
            SL.Log.save(values, 's_missing');
          }, 'Error', '编辑不存在的 id 抛错');
        });
      });
    });

    group('D11 · 力量编辑器：部位、组次合计、回填与历史联想', function () {
      test('2 个动作 5 组的总组数 / 总容量精确，部位顺序与公仔图跟随', function () {
        const form = strengthFormHost();
        try {
          const detail = {
            parts: ['chest', 'back'],
            exercises: [
              { name: '高位下拉', sets: [{ weight: 50, reps: 12 }, { weight: 55, reps: 10 }] },
              { name: '坐姿划船', sets: [{ weight: 40, reps: 12 }, { weight: 30, reps: 15 }, { weight: 20, reps: 10 }] },
            ],
          };
          SL.Log.fillStrength(form, detail);
          const values = SL.Log.readForm(form).detail;
          deepEq(values, detail, '力量细节回读一致');
          const totals = SL.Log.strengthTotals(values);
          eq(totals.sets, 5, '两组动作共 5 组');
          eq(totals.volume, 2280, '总容量 = 600+550+480+450+200');
          eq(SL.Log.strengthTotals({ exercises: [{ sets: [{ weight: null, reps: 10 }] }] }).selfWeight, false, '缺重量不当作自重');
          eq(form.querySelector('[data-strength-sets]').textContent, '5', '总组数写进 DOM');
          eq(form.querySelector('[data-strength-volume]').textContent, '2,280', '总容量写进 DOM');
          eq(form.querySelector('[data-strength-note]').getAttribute('data-self-weight'), 'false', '默认没有自重组');
          eq(SL.Log.partArtKey(values.parts), 'chest', '第一个勾选的胸部决定公仔');
          eq(form.querySelector('[data-part="chest"]').getAttribute('data-order'), '1', '胸部标第 1 个重点');
          eq(form.querySelector('[data-part="back"]').getAttribute('data-order'), '2', '背部标第 2 个重点');
          eq(form.querySelector('[data-part="legs"]').getAttribute('aria-pressed'), 'false', '未选部位不标');

          SL.Log.addExercise(form, false);
          eq(SL.Log.readForm(form).detail.exercises.length, 2, '空白动作不计入详情');
        } finally {
          dropHost(form);
        }
      });

      test('自重 0 kg 只计组数；删组后总组数 / 总容量同步', function () {
        const form = strengthFormHost();
        try {
          SL.Log.fillStrength(form, {
            parts: ['legs'],
            exercises: [
              { name: '深蹲', sets: [{ weight: 60, reps: 10 }, { weight: 70, reps: 8 }] },
              { name: '臀桥', sets: [{ weight: 0, reps: 15 }] },
            ],
          });
          const exercises = form.querySelectorAll('[data-exercise]');
          SL.Log.addSet(exercises[1], { weight: 0, reps: 12 }, null, false);
          let totals = SL.Log.strengthTotals(SL.Log.readForm(form).detail);
          eq(totals.sets, 4, '自重两组也计组数');
          eq(totals.volume, 1160, '自重不计容量：600+560');
          eq(totals.selfWeight, true, '标记存在自重组');
          assert(form.querySelector('[data-strength-note]').textContent.indexOf('不计容量') >= 0, '提示不计容量');
          eq(exercises[1].querySelector('[data-ex-stat]').getAttribute('data-self-weight'), 'true', '动作行也标自重');

          const rows = exercises[1].querySelectorAll('[data-set]');
          rows[rows.length - 1].remove();
          SL.Log.syncStrengthTotals(form);
          totals = SL.Log.strengthTotals(SL.Log.readForm(form).detail);
          eq(totals.sets, 3, '删组后组数同步');
          eq(totals.volume, 1160, '删自重不改变容量');
          eq(form.querySelector('[data-strength-sets]').textContent, '3', 'DOM 组数同步');
        } finally {
          dropHost(form);
        }
      });

      test('validateStrength：空动作、缺重量、缺次数、负数与 0 次边界', function () {
        eq(SL.Log.validateStrength({ exercises: [] }), '', '没有动作不拦');
        eq(SL.Log.validateStrength({ exercises: [{ name: '', sets: [{ weight: 10, reps: 5 }] }] }), '第 1 个动作还没填名称', '空名称被拦');
        eq(SL.Log.validateStrength({ exercises: [{ name: '深蹲', sets: [] }] }), '给「深蹲」加一组', '有动作无组被拦');
        eq(SL.Log.validateStrength({ exercises: [{ name: '深蹲', sets: [{ weight: null, reps: 5 }] }] }), '「深蹲」第 1 组缺重量（自重用 0）', '缺重量被拦');
        eq(SL.Log.validateStrength({ exercises: [{ name: '深蹲', sets: [{ weight: 10, reps: null }] }] }), '「深蹲」第 1 组补上次数', '缺次数被拦');
        eq(SL.Log.validateStrength({ exercises: [{ name: '深蹲', sets: [{ weight: -1, reps: 5 }] }] }), '「深蹲」第 1 组重量不能为负', '负重量被拦');
        assert(SL.Log.validateStrength({ exercises: [{ name: '深蹲', sets: [{ weight: 10, reps: 0 }] }] }).indexOf('次数要是') >= 0, '0 次被拦');
        eq(SL.Log.validateStrength({ exercises: [{ name: '深蹲', sets: [{ weight: 0, reps: 12 }] }] }), '', '自重 0 kg 合法');

        const base = {
          type: 'strength', date: '2026-12-07', startTime: '19:30', durationMin: 45,
          calories: null, avgHr: null, maxHr: null, performance: 4, note: '',
          detail: { parts: [], exercises: [{ name: '深蹲', sets: [{ weight: null, reps: 10 }] }] },
        };
        eq(SL.Log.validate(base, { today: '2026-12-07' }).ok, false, '带非法力量细节的整体校验不通过');
        eq(SL.Log.validate(base, { today: '2026-12-07' }).first, 'strength', '力量错误会被整体校验识别');
      });

      test('编辑已存记录完整回填并保存；历史动作名按频次聚合', function () {
        withStore({}, function () {
          const form = strengthFormHost();
          try {
            const created = SL.Store.addSession({
              type: 'strength', date: '2026-12-07', startTime: '19:30', durationMin: 45, performance: 4,
              detail: {
                parts: ['legs', 'back'],
                exercises: [
                  { name: '深蹲', sets: [{ weight: 60, reps: 10 }] },
                  { name: '硬拉', sets: [{ weight: 80, reps: 5 }] },
                ],
              },
            });
            SL.Log.fillForm(form, created);
            const values = SL.Log.readForm(form);
            deepEq(values.detail, created.detail, '编辑回填完整');
            eq(form.querySelectorAll('[data-set]').length, 2, '两组都回到 DOM');
            eq(form.querySelector('[data-ex-name]').value, '深蹲', '动作名回填');

            values.note = '编辑后';
            values.detail.exercises[0].sets[0].weight = 62.5;
            const saved = SL.Log.save(values, created.id);
            eq(saved.id, created.id, '编辑不换 id');
            eq(saved.detail.exercises[0].sets[0].weight, 62.5, '重量修改落库');
            eq(SL.Store.read().sessions.length, 1, '编辑不新增记录');

            const sessions = [
              { detail: { parts: [], exercises: [{ name: 'Squat' }, { name: 'Bench' }] } },
              { detail: { parts: [], exercises: [{ name: 'Squat' }] } },
            ];
            deepEq(SL.Log.collectExerciseNames(sessions), ['Squat', 'Bench'], '按出现次数聚合，同一次不重复');

            SL.Store.addSession({ type: 'strength', date: '2026-12-07', startTime: '10:00', durationMin: 30, performance: 3, detail: { parts: [], exercises: [{ name: 'Squat' }] } });
            SL.Store.addSession({ type: 'strength', date: '2026-12-07', startTime: '10:30', durationMin: 30, performance: 3, detail: { parts: [], exercises: [{ name: 'Squat' }] } });
            SL.Store.addSession({ type: 'strength', date: '2026-12-07', startTime: '11:00', durationMin: 30, performance: 3, detail: { parts: [], exercises: [{ name: 'Bench' }] } });
            const list = strengthFormHost();
            try {
              SL.Log.fillExerciseNames(list);
              const options = Array.prototype.map.call(list.querySelectorAll('[data-ex-names] option'), function (o) { return o.value; });
              eq(options[0], 'Squat', '出现次数最多的动作排最前');
              assert(options.indexOf('Bench') >= 0 && options.indexOf('深蹲') >= 0, '历史动作都写进 datalist');
            } finally {
              dropHost(list);
            }
          } finally {
            dropHost(form);
          }
        });
      });
    });

    group('D12 · 有氧表单：爬坡/跑步/游泳摘要、回填与保存', function () {
      test('爬坡累计爬升与跑步配速摘要、保存细节', function () {
        withStore({}, function () {
          const form = cardioFormHost();
          try {
            SL.Log.fillForm(form, {
              type: 'incline', date: '2026-12-07', startTime: '19:30', durationMin: 45, performance: 4,
              detail: { distance: 5.1, avgGrade: 8, avgSpeed: 4.2 },
            });
            eq(form.querySelector('[data-summary="incline-distance"]').textContent, '5.1 km', '爬坡距离摘要');
            eq(form.querySelector('[data-summary="incline-grade"]').textContent, '8%', '爬坡坡度摘要');
            eq(form.querySelector('[data-summary="incline-climb"]').textContent, '408 m', '5.1 km × 8% = 408 m 累计爬升');
            let values = SL.Log.readForm(form);
            eq(values.type, 'incline', '读回爬坡类型');
            eq(values.detail.distance, 5.1, '读回距离');
            eq(values.detail.avgGrade, 8, '读回坡度');
            eq(values.detail.avgSpeed, 4.2, '读回速度');
            const incline = SL.Log.save(values);
            eq(incline.type, 'incline', '保存爬坡类型');
            eq(incline.detail.distance, 5.1, '爬坡细节落库');
            eq(incline.detail.avgGrade, 8, '爬坡坡度落库');

            SL.Log.fillForm(form, {
              type: 'run', date: '2026-12-07', startTime: '20:00', durationMin: 30, performance: 4,
              detail: { distance: 6.2, avgSpeed: 9.4 },
            });
            eq(form.querySelector('[data-cardio-field="pace"]').value, "6'23\"", '9.4 km/h 自动换算配速');
            eq(form.querySelector('[data-summary="run-pace"]').textContent, "6'23\"/km", '配速摘要带 /km');
            eq(form.querySelector('[data-summary="run-speed"]').textContent, '9.4 km/h', '速度摘要');
            eq(SL.Log.speedToPace(9.4), "6'23\"", '速度转配速');
            eq(SL.Log.paceToSpeed('6:23').toFixed(1), '9.4', '配速转速度');
            values = SL.Log.readForm(form);
            eq(values.type, 'run', '读回跑步类型');
            eq(values.detail.avgSpeed, 9.4, '读回速度');
            const run = SL.Log.save(values);
            eq(run.type, 'run', '保存跑步类型');
            eq(run.detail.avgSpeed, 9.4, '跑步速度落库');
            eq(run.detail.distance, 6.2, '跑步距离落库');
            eq(SL.Store.read().sessions.length, 2, '爬坡与跑步各存一条');
          } finally {
            dropHost(form);
          }
        });
      });

      test('游泳池长、趟数、泳姿与自定义池长', function () {
        withStore({}, function () {
          const form = cardioFormHost();
          try {
            SL.Log.fillForm(form, {
              type: 'swim', date: '2026-12-07', startTime: '18:00', durationMin: 40, performance: 3,
              detail: { distance: 1500, poolLength: 50, avgSwolf: 42, stroke: 'breaststroke' },
            });
            eq(form.querySelector('[data-pool="50"]').getAttribute('aria-pressed'), 'true', '50 m 池长选中');
            eq(form.querySelector('[data-pool-custom]').hidden, true, '50 m 时不显示自定义池长');
            eq(form.querySelector('[data-summary="swim-laps"]').textContent, '30 趟', '1500 m / 50 m = 30 趟');
            eq(form.querySelector('[data-summary="swim-swolf"]').textContent, '42', 'SWOLF 摘要');
            eq(form.querySelector('[data-stroke="breaststroke"]').getAttribute('aria-pressed'), 'true', '蛙泳选中');
            let values = SL.Log.readForm(form);
            eq(values.type, 'swim', '读回游泳类型');
            eq(values.detail.poolLength, 50, '读回池长');
            eq(values.detail.distance, 1500, '读回距离');
            eq(values.detail.stroke, 'breaststroke', '读回泳姿');
            eq(SL.Log.validate(values, { today: '2026-12-07' }).ok, true, '游泳表单可保存');

            SL.Log.setPool(form, 'custom');
            eq(form.querySelector('[data-pool-custom]').hidden, false, '自定义池长显示');
            SL.Log.fillForm(form, {
              type: 'swim', date: '2026-12-07', startTime: '18:00', durationMin: 40, performance: 3,
              detail: { distance: 1500, poolLength: 33, avgSwolf: 44, stroke: 'freestyle' },
            });
            eq(form.querySelector('[data-cardio-field="poolLength"]').value, '33', '自定义池长回填');
            eq(form.querySelector('[data-summary="swim-laps"]').textContent, '约 45 趟', '1500/33 显示约 45 趟');
            eq(SL.Log.validateCardio('swim', { distance: 1500, poolLength: 150, stroke: 'freestyle' }), '泳池长度要是 10–100 的整数', '池长越界被拦');
            const swim = SL.Log.save(SL.Log.readForm(form));
            eq(swim.type, 'swim', '保存游泳类型');
            eq(swim.detail.poolLength, 33, '自定义池长落库');
            eq(swim.detail.stroke, 'freestyle', '泳姿落库');
            eq(swim.detail.distance, 1500, '游泳距离落库');
            eq(SL.Log.validateCardio('swim', { distance: 1500, poolLength: 50, stroke: 'nope' }), '选一个泳姿', '非法泳姿被拦');
            eq(SL.Log.validateCardio('incline', { avgGrade: 101 }), '坡度要在 0–100% 之间', '坡度越界被拦');
            eq(SL.Log.validateCardio('run', { avgSpeed: 0 }), '平均速度要是正数；配速请填 6:23 这样', '0 速度被拦');
          } finally {
            dropHost(form);
          }
        });
      });

      test('空有氧值无 NaN、配速可填，整体校验识别有氧字段', function () {
        withStore({}, function () {
          const form = cardioFormHost();
          try {
            SL.Log.fillForm(form, {
              type: 'run', date: '2026-12-07', startTime: '19:30', durationMin: 45, performance: 4,
              detail: {},
            });
            eq(form.querySelector('[data-summary="run-distance"]').textContent, '—', '空距离显示破折号');
            eq(form.querySelector('[data-summary="run-pace"]').textContent, '—', '空配速显示破折号');
            const empty = SL.Log.readForm(form);
            eq(empty.detail.avgSpeed, null, '空速度不是 NaN');
            eq(SL.Log.validate(empty, { today: '2026-12-07' }).ok, true, '空有氧指标可留空保存');

            const pace = form.querySelector('[data-cardio-field="pace"]');
            pace.value = '6:23';
            form.__runPaceTyping = true;
            SL.Log.syncCardioSummary(form);
            eq(form.querySelector('[data-summary="run-pace"]').textContent, "6'23\"/km", '配速填写后摘要同步');

            const base = {
              type: 'incline', date: '2026-12-07', startTime: '19:30', durationMin: 45,
              calories: null, avgHr: null, maxHr: null, performance: 4, note: '',
              detail: { distance: 5.1, avgGrade: 101, avgSpeed: 4.2 },
            };
            const bad = SL.Log.validate(base, { today: '2026-12-07' });
            eq(bad.ok, false, '非法坡度整体校验不通过');
            eq(bad.first, 'incline', '非法坡度被归到 incline');
            eq(bad.errors.incline, '坡度要在 0–100% 之间', '非法坡度错误文案');
          } finally {
            dropHost(form);
          }
        });
      });
    });

    /* ===== D 段 · 自定义运动（Phase 12） ===== */
    group('D13 · 自定义运动：类型增删改归档、动态字段、保存与占用', function () {
      test('自定义类型：新建、改名、归档过滤、指标占用与删除拦截', function () {
        withStore({}, function () {
          const type = SL.Store.addCustomType({
            name: '羽毛球',
            color: SL.Settings.COLORS[0],
            icon: SL.Settings.ICONS[0],
            metrics: [
              { name: '局数', unit: '局', type: 'number' },
              { name: '手感', type: 'select', options: ['顺', '一般', '差'] },
              { name: '对手', type: 'text' },
            ],
          });
          assert(!!type.id, '新建后有 id');
          eq(type.name, '羽毛球', '名称落库');
          eq(type.metrics.length, 3, '3 个指标落库');
          eq(type.metrics[1].options.join('/'), '顺/一般/差', 'select 选项落库');

          const renamed = SL.Store.updateCustomType(type.id, { name: '羽球' });
          eq(renamed.name, '羽球', '改名成功');
          eq(renamed.metrics.length, 3, '改名不丢指标');
          eq(SL.Store.metricUsage(type.id, renamed.metrics[0].id), 0, '没有记录时占用为 0');

          SL.Store.addSession({
            type: 'custom', customTypeId: type.id, date: '2026-12-07', startTime: '19:30',
            durationMin: 60, performance: 4, detail: { values: { [renamed.metrics[0].id]: 3 } },
          });
          eq(SL.Store.metricUsage(type.id, renamed.metrics[0].id), 1, '指标占用统计正确');
          eq(SL.Store.metricUsage(type.id, renamed.metrics[2].id), 0, '没填的指标占用为 0');
          eq(SL.Store.removeCustomType(type.id).ok, false, '有记录时删除被拦截');
          eq(SL.Store.removeCustomType(type.id, { force: true }).ok, true, 'force 才允许删除');
          eq(SL.Store.getCustomType(type.id), null, '删除后查不到');

          const second = SL.Store.addCustomType({
            name: '攀岩', color: SL.Settings.COLORS[1], icon: SL.Settings.ICONS[1],
            metrics: [{ name: '难度', unit: '级', type: 'text' }],
          });
          SL.Store.archiveCustomType(second.id, true);
          eq(SL.Store.getCustomType(second.id).archived, true, '归档标记落库');
          eq(SL.Store.read().customTypes.filter(function (item) { return !item.archived; }).length, 0, '归档后不在可用列表');
        });
      });

      test('自定义记录：动态字段生成、读写、校验与保存', function () {
        withStore({}, function () {
          const type = SL.Store.addCustomType({
            name: '羽毛球', color: SL.Settings.COLORS[0], icon: SL.Settings.ICONS[0],
            metrics: [
              { id: 'm_1', name: '局数', unit: '局', type: 'number' },
              { id: 'm_2', name: '手感', type: 'select', options: ['顺', '一般', '差'] },
              { id: 'm_3', name: '对手', type: 'text' },
            ],
          });
          const form = customFormHost();
          try {
            SL.Log.fillForm(form, {
              type: 'custom', customTypeId: type.id, date: '2026-12-07', startTime: '19:30',
              durationMin: 60, performance: 4,
              detail: { values: { m_1: 3, m_2: '顺', m_3: '老王' } },
            });
            eq(form.querySelector('.chip[data-custom-type="' + type.id + '"]').getAttribute('aria-pressed'), 'true', '自定义类型选中');
            eq(form.querySelectorAll('[data-custom-metric]').length, 3, '按指标生成 3 个字段');
            eq(form.querySelector('[data-custom-metric="m_1"]').value, '3', '数字字段回填');
            eq(form.querySelector('[data-custom-metric="m_2"]').value, '顺', 'select 字段回填');
            eq(form.querySelector('[data-custom-metric="m_3"]').value, '老王', '文本字段回填');
            const values = SL.Log.readForm(form);
            eq(values.type, 'custom', '读回自定义类型');
            eq(values.customTypeId, type.id, '读回 customTypeId');
            eq(values.detail.values.m_1, 3, '读回数字');
            eq(values.detail.values.m_2, '顺', '读回选项');
            eq(values.detail.values.m_3, '老王', '读回文本');
            eq(SL.Log.validate(values, { today: '2026-12-07' }).ok, true, '自定义表单可保存');

            eq(SL.Log.validateCustom({
              type: 'custom', customTypeId: type.id, detail: { values: { m_1: NaN } },
            }), '「局数」要填数字', '非法数字被拦');
            eq(SL.Log.validateCustom({
              type: 'custom', customTypeId: type.id, detail: { values: { m_2: '不存在' } },
            }), '「手感」的选项不在列表里', '非法选项被拦');

            const saved = SL.Log.save(values);
            eq(saved.type, 'custom', '保存自定义类型');
            eq(saved.customTypeId, type.id, 'customTypeId 落库');
            eq(saved.detail.values.m_1, 3, '自定义值落库');
            eq(SL.Store.getSession(saved.id).detail.values.m_3, '老王', '重新读取仍在');
          } finally {
            dropHost(form);
          }
        });
      });

      test('设置表单：草稿校验与选项拆分', function () {
        const base = {
          name: '羽毛球', color: SL.Settings.COLORS[0], icon: SL.Settings.ICONS[0],
          metrics: [{ id: 'm_1', name: '局数', unit: '局', type: 'number' }],
        };
        eq(SL.Settings.validateDraft(base).ok, true, '合法草稿');
        eq(SL.Settings.validateDraft(Object.assign({}, base, { name: '' })).ok, false, '名称必填');
        eq(SL.Settings.validateDraft(Object.assign({}, base, { color: '#000000' })).ok, false, '颜色必须在预设里');
        eq(SL.Settings.validateDraft(Object.assign({}, base, { metrics: [] })).ok, false, '至少要一个指标');
        eq(SL.Settings.splitOptions('顺 / 一般/差').join('|'), '顺|一般|差', '斜杠拆选项并去空格');
        eq(SL.Settings.splitOptions('顺，一般，差').join('|'), '顺|一般|差', '中文逗号也能拆');
        eq(SL.Settings.validateDraft(Object.assign({}, base, {
          metrics: [{ id: 'm_1', name: '手感', type: 'select', options: '顺' }],
        })).ok, false, 'select 少于两个选项被拦');
      });
    });

    /* ===== D 段 · 运动专属页（Phase 13） ===== */
    group('D14 · 运动专属页：类型回退、区间数字、分页展开与删除归档', function () {
      /* 只搭页面真正读到的节点，不整页复制 sport.html；dialog 在 main 外面 */
      function sportHost() {
        const host = document.createElement('div');
        host.innerHTML = [
          '<span data-sport-kind></span><h1 data-sport-title></h1><p data-sport-sub></p>',
          '<span data-sport-mark></span>',
          '<span data-sport-total></span><span data-sport-last></span>',
          '<a data-sport-log href="#"><span data-sport-log-label></span></a>',
          '<div data-sport-archived hidden></div>',
          '<section data-sport-trend>',
          '<div data-sport-ranges>',
          '<button type="button" data-action="sport-range" data-range="30d" aria-pressed="true">近 30 天</button>',
          '<button type="button" data-action="sport-range" data-range="12w" aria-pressed="false">近 12 周</button>',
          '<button type="button" data-action="sport-range" data-range="ytd" aria-pressed="false">今年</button>',
          '</div>',
          '<p data-sport-summary></p><span data-sport-range-badge></span>',
          '<div data-sport-kpis></div><p data-sport-chart-copy></p>',
          '</section>',
          '<section data-sport-history>',
          '<p data-sport-count></p><ol data-sport-list></ol>',
          '<div data-sport-more hidden><button type="button" data-action="sport-more">加载更多</button><p data-sport-more-hint></p></div>',
          '<div data-sport-list-empty hidden></div>',
          '</section>',
          '<section data-sport-missing hidden>这个自定义运动不在了</section>',
        ].join('');
        const stage = document.getElementById('sl-selftest-stage') || document.body;
        stage.appendChild(host);
        return host;
      }

      function sportDialog() {
        const dialog = document.createElement('dialog');
        dialog.innerHTML = [
          '<p data-sport-delete-desc></p>',
          '<button type="button" data-action="sport-delete-cancel">取消</button>',
          '<button type="button" data-action="sport-delete-confirm">删除</button>',
        ].join('');
        document.body.appendChild(dialog);
        return dialog;
      }

      function records(host) {
        return Array.prototype.slice.call(host.querySelectorAll('.sport-record'));
      }

      test('URL 与类型：非法回退力量、自定义缺失走 missing、归档标记', function () {
        const parsed = SL.Sport.parseQuery('?type=run&range=12w&empty=1');
        eq(parsed.typeRaw, 'run', '解析 type');
        eq(parsed.range, '12w', '解析 range');
        eq(parsed.empty, true, '解析 empty');
        eq(SL.Sport.parseQuery('?range=bad').range, '30d', '非法 range 回退 30 天');
        eq(SL.Sport.parseQuery('?type=RUN').typeRaw, 'run', 'type 统一小写');

        const strength = SL.Sport.resolveType('', '', {});
        eq(strength.type, 'strength', '缺省类型是力量');
        eq(strength.fallback, false, '缺省不算回退');
        const typo = SL.Sport.resolveType('weights', '', {});
        eq(typo.type, 'strength', '未知类型回退力量');
        eq(typo.fallback, true, '未知类型标记 fallback');
        eq(typo.label, '力量训练', '回退后标题是力量训练');

        const doc = {
          customTypes: [{
            id: 'ct_x', name: '攀岩', color: '#86BE6F', icon: 'mountain', archived: true,
            metrics: [{ id: 'm_1', name: '难度', unit: '级', type: 'text' }],
          }],
        };
        const custom = SL.Sport.resolveType('custom', 'ct_x', doc);
        eq(custom.label, '攀岩', '自定义名称');
        eq(custom.archived, true, '归档标记到 info');
        eq(custom.logHref, 'log.html?type=custom&customTypeId=ct_x', '自定义记录链接');
        const missing = SL.Sport.resolveType('custom', 'nope', doc);
        eq(missing.missing, true, '不存在的自定义标记 missing');
        eq(missing.label, '自定义运动', 'missing 用通用标题');
      });

      test('区间数字与摘要：力量容量、跑步距离、游泳米数、自定义平均', function () {
        const doc = {
          customTypes: [{
            id: 'ct_test', name: '羽毛球', color: '#E887B0', icon: 'sparkle',
            metrics: [{ id: 'm_1', name: '局数', unit: '局', type: 'number' }],
          }],
        };
        const all = fixtureSessions();
        const strengthInfo = SL.Sport.resolveType('strength', '', doc);
        const strength = SL.Sport.filterSessions(all, strengthInfo, { today: FIXTURE_TODAY });
        eq(strength.length, 13, '力量 13 条');

        const s30 = SL.Sport.summarize(strength, '30d', {
          today: FIXTURE_TODAY, weekStartsOn: 1, type: 'strength',
        });
        eq(s30.count, 6, '30 天力量 6 次');
        eq(s30.minutes, 420, '30 天力量 420 分');
        eq(s30.perf, 4, '30 天平均表现 4');
        eq(s30.key.label, '总容量', '力量看容量');
        eq(s30.key.value, '6,060', '容量 6,060 kg');
        eq(s30.key.unit, 'kg', '容量单位');

        const ytd = SL.Sport.summarize(strength, 'ytd', {
          today: FIXTURE_TODAY, weekStartsOn: 1, type: 'strength',
        });
        eq(ytd.count, 4, '今年力量 4 次');
        eq(ytd.minutes, 270, '今年力量 270 分');
        const twelve = SL.Sport.summarize(strength, '12w', {
          today: FIXTURE_TODAY, weekStartsOn: 1, type: 'strength',
        });
        eq(twelve.count, 13, '12 周力量 13 次');
        eq(twelve.minutes, 870, '12 周力量 870 分');

        const runInfo = SL.Sport.resolveType('run', '', doc);
        const runs = SL.Sport.filterSessions(all, runInfo, { today: FIXTURE_TODAY });
        const run30 = SL.Sport.summarize(runs, '30d', {
          today: FIXTURE_TODAY, weekStartsOn: 1, type: 'run',
        });
        eq(run30.count, 3, '30 天跑步 3 次');
        eq(run30.minutes, 195, '30 天跑步 195 分');
        eq(run30.key.value, '18.6', '30 天跑步 18.6 km');
        eq(run30.key.unit, 'km', '跑步单位 km');

        const swimInfo = SL.Sport.resolveType('swim', '', doc);
        const swims = SL.Sport.filterSessions(all, swimInfo, { today: FIXTURE_TODAY });
        const swim30 = SL.Sport.summarize(swims, '30d', {
          today: FIXTURE_TODAY, weekStartsOn: 1, type: 'swim',
        });
        eq(swim30.count, 1, '30 天游泳 1 次');
        eq(swim30.key.value, '1500', '游泳按米汇总');
        eq(swim30.key.unit, 'm', '游泳单位 m');

        const customInfo = SL.Sport.resolveType('custom', 'ct_test', doc);
        const customs = SL.Sport.filterSessions(all, customInfo, { today: FIXTURE_TODAY });
        eq(customs.length, 2, '自定义 2 条');
        const custom30 = SL.Sport.summarize(customs, '30d', {
          today: FIXTURE_TODAY, weekStartsOn: 1, type: 'custom',
        });
        eq(custom30.key.label, '平均每次', '自定义看平均每次');
        eq(custom30.key.value, '68', '135 分 / 2 次 = 68 分');
        eq(custom30.key.unit, '分', '平均单位');

        eq(SL.Sport.recordSummary(strength[0], strengthInfo), '胸部 · 2 组 · 940 kg', '力量摘要');
        eq(SL.Sport.recordSummary(runs[0], runInfo), '6.2 km · 9.4 km/h', '跑步摘要');
        eq(SL.Sport.recordSummary(swims[0], swimInfo), '1500 m · 自由泳', '游泳摘要');
        eq(SL.Sport.recordSummary(customs[0], customInfo), '局数 3 局', '自定义摘要');

        const runRows = SL.Sport.detailRows(runs[0], runInfo);
        assert(runRows.some(function (row) { return row.label === '配速' && row.value === '6\'23"/km'; }), '跑步明细有配速');
        const swimRows = SL.Sport.detailRows(swims[0], swimInfo);
        assert(swimRows.some(function (row) { return row.label === '趟数' && row.value === '30 趟'; }), '游泳明细有趟数');
        const customRows = SL.Sport.detailRows(customs[0], customInfo);
        assert(customRows.some(function (row) { return row.label === '局数' && row.value === '3 局'; }), '自定义明细有指标');

        const page = SL.Sport.paginate(23, 10);
        eq(page.shown, 10, '首屏 10 条');
        eq(page.hasMore, true, '还有更多');
        eq(page.remaining, 13, '剩余 13 条');
      });

      test('列表：首屏 10 条、加载更多、展开明细、区间切换', function () {
        const sessions = [];
        for (let i = 0; i < 23; i += 1) {
          sessions.push({
            id: 'r_' + i,
            type: 'run',
            date: SL.Stats.addDays('2026-12-07', -i),
            startTime: '19:00',
            durationMin: 40,
            performance: 4,
            note: i === 0 ? '清晨的河边' : '',
            createdAt: 100 - i,
            detail: { distance: 5, avgSpeed: 10 },
          });
        }
        const host = sportHost();
        const view = SL.Sport.mount(host, {
          doc: { settings: { weekStartsOn: 1 }, customTypes: [], sessions: sessions },
          today: '2026-12-07',
          search: '?type=run',
        });
        try {
          eq(records(host).length, 10, '首屏渲染 10 条');
          eq(host.querySelector('.sport-record__summary').textContent, '5.0 km · 10.0 km/h', '列表摘要');
          eq(host.querySelector('[data-sport-count]').textContent, '共 23 次 · 按时间倒序', '总条数提示');
          const more = host.querySelector('[data-sport-more]');
          eq(more.hidden, false, '还有更多按钮');
          eq(host.querySelector('[data-sport-more-hint]').textContent, '已显示 10 / 23 次', '首屏分页提示');

          more.querySelector('[data-action="sport-more"]').click();
          eq(records(host).length, 20, '加载到 20 条');
          eq(host.querySelector('[data-sport-more-hint]').textContent, '已显示 20 / 23 次', '第二次分页提示');
          host.querySelector('[data-action="sport-more"]').click();
          eq(records(host).length, 23, '加载到 23 条');
          eq(host.querySelector('[data-sport-more]').hidden, true, '全部加载后按钮隐藏');

          const first = host.querySelector('.sport-record__head');
          const detail = first.parentNode.querySelector('.sport-record__detail');
          eq(detail.hidden, true, '默认收起');
          first.click();
          eq(detail.hidden, false, '点击展开');
          eq(first.getAttribute('aria-expanded'), 'true', 'aria 同步展开');
          assert(detail.textContent.indexOf('清晨的河边') >= 0, '备注出现在明细');
          first.click();
          eq(detail.hidden, true, '再点收起');

          host.querySelector('[data-range="12w"]').click();
          eq(host.querySelector('[data-range="12w"]').getAttribute('aria-pressed'), 'true', '区间按钮选中');
          eq(host.querySelector('[data-range="30d"]').getAttribute('aria-pressed'), 'false', '旧区间取消选中');
          eq(
            host.querySelector('[data-sport-summary]').textContent,
            '近 12 周练了 23 次，一共 15 小时 20 分，平均表现 4.0。',
            '区间摘要跟着切换'
          );
        } finally {
          view.destroy();
          dropHost(host);
        }
      });

      test('删除：确认框删除后列表和统计同步，归档/删除类型切到 missing', function () {
        withStore({}, function () {
          const type = SL.Store.addCustomType({
            name: '羽毛球',
            color: SL.Settings.COLORS[0],
            icon: SL.Settings.ICONS[0],
            metrics: [{ id: 'm_1', name: '局数', unit: '局', type: 'number' }],
          });
          SL.Store.addSession({
            type: 'custom', customTypeId: type.id, date: '2026-12-06', startTime: '19:00',
            durationMin: 60, performance: 4, detail: { values: { m_1: 3 } },
          });
          SL.Store.addSession({
            type: 'custom', customTypeId: type.id, date: '2026-12-07', startTime: '19:00',
            durationMin: 90, performance: 5, detail: { values: { m_1: 4 } },
          });

          const dialog = sportDialog();
          const host = sportHost();
          const view = SL.Sport.mount(host, {
            doc: SL.Store.read(),
            today: '2026-12-07',
            search: '?type=custom&id=' + type.id,
            dialog: dialog,
          });
          try {
            eq(records(host).length, 2, '自定义 2 条记录');
            host.querySelector('.sport-delete').click();
            eq(dialog.open, true, '删除确认框打开');
            assert(dialog.querySelector('[data-sport-delete-desc]').textContent.indexOf('局数 4 局') >= 0, '确认框带记录摘要');
            dialog.querySelector('[data-action="sport-delete-confirm"]').click();
            eq(SL.Store.read().sessions.length, 1, '删除后剩 1 条');
            eq(records(host).length, 1, '列表同步剩 1 条');
            eq(dialog.open, false, '删除后关闭确认框');
            eq(view.state.pendingDelete, null, '待删 id 清空');

            eq(host.querySelector('[data-sport-archived]').hidden, true, '未归档不显示横幅');
            SL.Store.archiveCustomType(type.id, true);
            view.refresh();
            eq(host.querySelector('[data-sport-archived]').hidden, false, '归档后显示横幅');

            SL.Store.removeCustomType(type.id, { force: true });
            view.refresh();
            eq(host.querySelector('[data-sport-missing]').hidden, false, '类型删除后显示 missing');
            eq(host.querySelector('[data-sport-trend]').hidden, true, 'missing 隐藏趋势');
            eq(host.querySelector('[data-sport-history]').hidden, true, 'missing 隐藏历史');
          } finally {
            view.destroy();
            dropHost(host);
            dialog.remove();
          }
        });
      });

      test('空状态：未知类型回退力量、empty=1 不落种子也显示引导', function () {
        const fallbackHost = sportHost();
        const fallback = SL.Sport.mount(fallbackHost, {
          doc: { settings: {}, customTypes: [], sessions: [] },
          today: '2026-12-07',
          search: '?type=weights',
        });
        try {
          eq(fallback.state.info.type, 'strength', '未知类型回退力量');
          eq(fallbackHost.querySelector('[data-sport-title]').textContent, '力量训练', '回退后标题');
          eq(fallbackHost.querySelector('[data-sport-list-empty]').hidden, false, '空状态出现');
          assert(
            fallbackHost.querySelector('[data-sport-list-empty]').textContent.indexOf('还没有力量记录') >= 0,
            '空状态文案匹配类型'
          );
        } finally {
          fallback.destroy();
          dropHost(fallbackHost);
        }

        const emptyHost = sportHost();
        const empty = SL.Sport.mount(emptyHost, {
          doc: {
            settings: {},
            customTypes: [],
            sessions: fixtureSessions(),
          },
          today: '2026-12-07',
          search: '?type=strength&empty=1',
        });
        try {
          eq(records(emptyHost).length, 0, 'empty=1 不渲染记录');
          eq(emptyHost.querySelector('[data-sport-trend]').hidden, true, '没有记录时隐藏空趋势');
          eq(emptyHost.querySelector('[data-sport-list-empty]').hidden, false, 'empty=1 显示引导');
          eq(emptyHost.querySelector('[data-sport-count]').textContent, '按时间倒序', '空列表提示');
        } finally {
          empty.destroy();
          dropHost(emptyHost);
        }
      });
    });

    /* ===== D 段 · 运动图表（Phase 14 / 15） ===== */
    group('D15 · 运动图表：六类规格、数据、排序与空态', function () {
      const doc = {
        customTypes: [{
          id: 'ct_test', name: '羽毛球', color: '#E887B0', icon: 'sparkle',
          metrics: [
            { id: 'm_1', name: '局数', unit: '局', type: 'number' },
            { id: 'm_2', name: '手感', type: 'select', options: ['顺', '一般', '差'] },
          ],
        }],
        sessions: [],
      };
      const all = fixtureSessions();

      function bundle(type, customId) {
        const info = SL.Sport.resolveType(type, customId || '', doc);
        const list = SL.Sport.filterSessions(all, info, { today: FIXTURE_TODAY });
        return { info: info, list: list, specs: SL.Sport.buildCharts(info, list, '12w') };
      }

      test('图表规格：六类页面的图表数量、key 与 full/half 布局', function () {
        const strength = bundle('strength');
        eq(strength.specs.length, 6, '力量 6 张图');
        eq(strength.specs.map(function (spec) { return spec.key; }).join('|'),
          'volume|monthly-sets|parts|exercises|performance|performance-trend', '力量图表顺序');
        eq(strength.specs[0].span, 'full', '容量趋势整行');
        eq(strength.specs[1].span, 'half', '每月组数半行');
        eq(strength.specs[2].span, 'half', '部位分布半行');
        eq(strength.specs[3].span, 'full', '动作 Top 5 整行');
        eq(strength.specs[4].span, 'half', '表现分布半行');
        eq(strength.specs[5].span, 'half', '平均表现趋势半行');

        const incline = bundle('incline');
        eq(incline.specs.length, 2, '爬坡 2 张图');
        eq(incline.specs[0].key, 'metric', '爬坡默认指标图');
        eq(incline.specs[0].title, '坡度趋势', '默认看坡度');
        const speed = SL.Sport.buildCharts(incline.info, incline.list, '12w', { metric: 'speed' });
        eq(speed[0].title, '速度趋势', '切到速度');
        eq(speed[0].metric, 'speed', '规格带 metric');
        const distance = SL.Sport.buildCharts(incline.info, incline.list, '12w', { metric: 'distance' });
        eq(distance[0].title, '距离趋势', '切到距离');
        const bad = SL.Sport.buildCharts(incline.info, incline.list, '12w', { metric: 'nope' });
        eq(bad[0].metric, 'grade', '非法 metric 回退坡度');

        const swim = bundle('swim');
        eq(swim.specs.length, 3, '游泳 3 张图');
        eq(swim.specs.map(function (spec) { return spec.key; }).join('|'), 'swolf|stroke|monthly-distance', '游泳图表顺序');

        const run = bundle('run');
        eq(run.specs.length, 3, '跑步 3 张图');
        eq(run.specs.map(function (spec) { return spec.key; }).join('|'), 'distance|pace|cumulative', '跑步图表顺序');

        const yoga = bundle('yoga');
        eq(yoga.specs.length, 2, '瑜伽 2 张图');
        eq(yoga.specs[1].kind, 'donut', '瑜伽形式用环图');

        const custom = bundle('custom', 'ct_test');
        const customList = custom.list.map(function (session) {
          return Object.assign({}, session, { detail: { values: { m_1: 3, m_2: '顺' } } });
        });
        const customSpecs = SL.Sport.buildCharts(custom.info, customList, '12w');
        eq(customSpecs.length, 2, '自定义 2 张图');
        eq(customSpecs[0].key, 'metric-m_1', '数字指标出折线');
        eq(customSpecs[1].key, 'select-m_2', '选项指标出环图');
        eq(customSpecs[0].span, 'half', '数字图半行');
      });

      test('图表数据：按时间升序、数字有限、空列表不出图', function () {
        const run = bundle('run');
        const data = run.specs[0].data;
        assert(data.length > 1, '跑步有多个点');
        const dates = run.list.map(function (session) { return session.date; }).sort();
        const firstDate = dates[0].split('-');
        eq(data[0].label, parseInt(firstDate[1], 10) + '/' + parseInt(firstDate[2], 10), '折线首个点是区间最早记录');
        const lastDate = dates[dates.length - 1].split('-');
        eq(data[data.length - 1].label, parseInt(lastDate[1], 10) + '/' + parseInt(lastDate[2], 10), '折线最后点是区间最晚记录');
        const encoded = JSON.stringify(run.specs.map(function (spec) { return spec.data; }));
        assert(encoded.indexOf('NaN') < 0 && encoded.indexOf('Infinity') < 0, '图表数据没有 NaN / Infinity');

        const strength = bundle('strength');
        const volume = strength.specs[0].data;
        assert(volume.every(function (item) { return item.value >= 0; }), '容量不为负');
        assert(strength.specs[3].data.length > 0 && strength.specs[3].data.length <= 5, '动作 Top 5 最多 5 条');
        assert(strength.specs[4].data.length === 5, '表现 5 档全部占位');

        const custom = bundle('custom', 'ct_test');
        const customList = custom.list.map(function (session) {
          return Object.assign({}, session, { detail: { values: { m_1: 3, m_2: '顺' } } });
        });
        const customSpecs = SL.Sport.buildCharts(custom.info, customList, '12w');
        assert(customSpecs[0].data.length === customList.length, '自定义数值每条记录一个点');
        eq(customSpecs[1].data.reduce(function (sum, item) { return sum + item.value; }, 0), customList.length, '环图合计等于记录数');

        eq(SL.Sport.buildCharts(run.info, [], '12w').length, 0, '空列表不出图');
        eq(SL.Sport.buildCharts({ missing: true }, run.list, '12w').length, 0, 'missing 不出图');
      });
    });

    /* ===== D 段 · 当天记录页（Phase 16） ===== */
    group('D16 · 当天记录页：日期、当天汇总、完整明细与快改数据', function () {
      test('日期工具：跨月、跨年、闰年与标题', function () {
        eq(SL.Day.addDays('2026-12-07', 1), '2026-12-08', '加一天');
        eq(SL.Day.addDays('2026-12-07', -1), '2026-12-06', '减一天');
        eq(SL.Day.addDays('2026-03-01', -1), '2026-02-28', '跨月');
        eq(SL.Day.addDays('2026-01-01', -1), '2025-12-31', '跨年');
        eq(SL.Day.addDays('2024-03-01', -1), '2024-02-29', '闰年 2 月');
        eq(SL.Day.dateHeading('2026-12-07', '2026-12-07'), '今天 · 12 月 7 日 · 周一', '今天的标题');
        eq(SL.Day.dateHeading('2026-12-06', '2026-12-07'), '12 月 6 日 · 周日', '非今天的标题');
        eq(SL.Day.dateHeading('2025-12-07', '2026-12-07'), '2025 年 12 月 7 日 · 周日', '跨年带年份');
      });

      test('当天模型：只取当天、按时间倒序、汇总时长与消耗', function () {
        const doc = {
          sessions: [
            { id: 'a', date: '2026-12-07', startTime: '08:00', durationMin: 30, calories: 100 },
            { id: 'b', date: '2026-12-07', startTime: '20:00', durationMin: 45, calories: 250 },
            { id: 'c', date: '2026-12-06', startTime: '12:00', durationMin: 60, calories: 300 },
            { id: 'd', date: '2026-12-07', startTime: '12:00', durationMin: 15 },
          ],
          customTypes: [],
        };
        const model = SL.Day.buildModel('2026-12-07', doc, '2026-12-07');
        eq(model.count, 3, '只算当天 3 条');
        eq(model.sessions.map(function (session) { return session.id; }).join('|'), 'b|d|a', '按开始时间倒序');
        eq(model.minutes, 90, '时长 90 分');
        eq(model.calories, 350, '消耗 350 kcal');
        eq(model.empty, false, '非空');
        eq(model.heading, '今天 · 12 月 7 日 · 周一', '模型带标题');

        const empty = SL.Day.buildModel('2026-12-08', doc, '2026-12-07');
        eq(empty.count, 0, '没有记录');
        eq(empty.empty, true, '空状态');
        eq(empty.minutes, 0, '空时长是 0');
      });

      test('完整明细与摘要：力量容量、游泳摘要、自定义指标', function () {
        const doc = {
          customTypes: [{
            id: 'ct_test', name: '羽毛球', color: '#E887B0', icon: 'sparkle',
            metrics: [
              { id: 'm_1', name: '局数', unit: '局', type: 'number' },
              { id: 'm_2', name: '手感', type: 'select', options: ['顺', '一般', '差'] },
            ],
          }],
        };
        const strength = {
          id: 's1', type: 'strength', date: '2026-12-07', startTime: '19:30',
          durationMin: 60, performance: 4, calories: 300,
          detail: {
            parts: ['back', 'core'],
            exercises: [{ name: '高位下拉', sets: [{ weight: 42.5, reps: 13 }, { weight: 45, reps: 11 }] }],
          },
        };
        const sRows = SL.Day.detailList(strength, doc);
        const find = function (rows, label) {
          return rows.filter(function (item) { return item.label === label; })[0];
        };
        assert(!!find(sRows, '部位'), '有部位');
        eq(find(sRows, '部位').value, '背部 · 核心', '部位翻译');
        eq(find(sRows, '总容量').value, '1,048 kg', '容量按重量 × 次数');
        const chips = SL.Day.summaryChips(strength);
        assert(chips.indexOf('1 小时') >= 0, '摘要含时长');
        assert(chips.indexOf('300 kcal') >= 0, '摘要含消耗');

        const swim = {
          id: 's2', type: 'swim', date: '2026-12-07', startTime: '18:00',
          durationMin: 45, performance: 4, calories: 320,
          detail: { distance: 1500, poolLength: 50, avgSwolf: 42, stroke: 'freestyle' },
        };
        const swimChips = SL.Day.summaryChips(swim);
        assert(swimChips.indexOf('1,500 m') >= 0, '游泳摘要含米数');
        assert(swimChips.indexOf('SWOLF 42') >= 0, '游泳摘要含 SWOLF');
        const swimRows = SL.Day.detailList(swim, doc);
        eq(find(swimRows, '泳姿').value, '自由泳', '泳姿中文');

        const custom = {
          id: 's3', type: 'custom', customTypeId: 'ct_test', date: '2026-12-07',
          startTime: '19:00', durationMin: 60, performance: 4,
          detail: { values: { m_1: 3, m_2: '顺' } },
        };
        const info = SL.Day.typeInfo(custom, doc);
        eq(info.label, '羽毛球', '自定义名称');
        const cRows = SL.Day.detailList(custom, doc);
        eq(find(cRows, '局数').value, '3 局', '自定义数字带单位');
        eq(find(cRows, '手感').value, '顺', '自定义选项');
        eq(SL.Day.typeInfo({ type: 'custom', customTypeId: 'nope' }, doc).label, '自定义运动', '缺失类型回退');
      });
    });

    /* ===== D 段 · 设置页目标与备份（Phase 17） ===== */
    group('D17 · 设置页：目标回填、备份状态与示例清理提醒', function () {
      test('目标表单：回填保存后的次数与分钟', function () {
        withStore({}, function () {
          SL.Store.updateSettings({ weeklyGoalCount: 6, weeklyGoalMinutes: 240 });
          const host = document.createElement('div');
          host.innerHTML = [
            '<input data-goal-count type="number">',
            '<input data-goal-minutes type="number">',
            '<select data-goal-week-start><option value="1">周一</option><option value="0">周日</option></select>',
            '<p data-goals-hint></p>',
            '<span data-goals-badge></span>',
          ].join('');
          (document.getElementById('sl-selftest-stage') || document.body).appendChild(host);
          try {
            SL.Settings.renderGoals();
            eq(host.querySelector('[data-goal-count]').value, '6', '回填每周次数');
            eq(host.querySelector('[data-goal-minutes]').value, '240', '回填每周分钟');
            eq(host.querySelector('[data-goal-week-start]').value, '1', '回填周起始');
            eq(host.querySelector('[data-goals-hint]').textContent, '本周目标：6 次 · 240 分钟', '目标摘要');
            eq(host.querySelector('[data-goals-badge]').textContent, '每周 6 次', '目标徽标');
          } finally {
            host.remove();
          }
        });
      });

      test('备份状态：上次备份、记录数、示例数与过期提醒', function () {
        const old = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString();
        withStore({}, function () {
          for (let i = 0; i < 6; i += 1) {
            SL.Store.addSession({
              type: 'run', date: '2026-12-07', startTime: '0' + i + ':00',
              durationMin: 30, performance: 4, demo: i === 0,
              detail: { distance: 5, avgSpeed: 10 },
            });
          }
          SL.Store.updateSettings({ lastBackupAt: old });
          const host = document.createElement('div');
          host.innerHTML = [
            '<p data-backup-status></p><p data-backup-reminder hidden></p>',
            '<p data-backup-count></p><p data-demo-count></p>',
            '<button data-backup-demo hidden></button><span data-backup-badge></span>',
          ].join('');
          (document.getElementById('sl-selftest-stage') || document.body).appendChild(host);
          const realStats = SL.Photos && SL.Photos.stats;
          if (SL.Photos) SL.Photos.stats = function () { return { count: 0, bytes: 0 }; };
          try {
            SL.Settings.renderBackup();
            assert(host.querySelector('[data-backup-status]').textContent.indexOf('上次备份') === 0, '有上次备份时间');
            assert(host.querySelector('[data-backup-status]').textContent.indexOf('天前') > 0, '显示多少天前');
            eq(host.querySelector('[data-backup-count]').textContent, '6 条记录', '记录数');
            eq(host.querySelector('[data-demo-count]').textContent, '1 条示例', '示例数');
            eq(host.querySelector('[data-backup-demo]').hidden, false, '有示例时显示清除按钮');
            eq(host.querySelector('[data-backup-badge]').textContent, '已备份', '备份徽标');
            eq(host.querySelector('[data-backup-reminder]').hidden, false, '超过 14 天提醒');
            assert(host.querySelector('[data-backup-reminder]').textContent.indexOf('6 条记录') > 0, '提醒带记录数');
          } finally {
            if (SL.Photos && realStats) SL.Photos.stats = realStats;
            host.remove();
          }
        });
      });
    });

    group('D18 · 天气：WMO 映射、表单读写、关闭时不发请求', function () {
      test('mapWmo：8 个代表码 + 未知码', function () {
        eq(SL.UI.mapWmo(0), 'clear', '0 → 晴');
        eq(SL.UI.mapWmo(1), 'partly', '1 → 多云');
        eq(SL.UI.mapWmo(2), 'partly', '2 → 多云');
        eq(SL.UI.mapWmo(3), 'cloudy', '3 → 阴');
        eq(SL.UI.mapWmo(45), 'fog', '45 → 雾');
        eq(SL.UI.mapWmo(61), 'rain', '61 → 雨');
        eq(SL.UI.mapWmo(71), 'snow', '71 → 雪');
        eq(SL.UI.mapWmo(95), 'storm', '95 → 雷雨');
        eq(SL.UI.mapWmo(999), null, '未知码回 null');
        eq(SL.UI.weatherLabel('overcast'), '闷 / 霾', '显示名');
      });

      test('天气表单：on/off、自动标记与保存往返', function () {
        withStore({}, function () {
          const form = logFormHost();
          try {
            SL.Log.fillForm(form, {
              type: 'strength', date: '2026-12-07', startTime: '19:30', durationMin: 45,
              performance: 3, weather: { code: 'rain', tempC: 18.5, auto: true },
            });
            const values = SL.Log.readForm(form);
            deepEq(values.weather, { code: 'rain', tempC: 18.5, auto: true }, '自动天气读回');

            SL.Log.setWeather(form, { code: 'clear', tempC: 0, auto: false });
            deepEq(SL.Log.readForm(form).weather, { code: 'clear', tempC: 0, auto: false }, '0 度不被丢掉');
            eq(form.getAttribute('data-weather-source'), 'false', '手动标记为 false');

            const saved = SL.Log.save(values, '');
            deepEq(SL.Store.getSession(saved.id).weather, { code: 'rain', tempC: 18.5, auto: true }, '天气落库');
          } finally {
            dropHost(form);
          }
        });
      });

      test('autoWeather 关闭：fetchWeather 直接拒绝且不调用 fetch', function () {
        return withStore({}, function () {
          SL.Store.updateSettings({ autoWeather: false });
          const oldFetch = window.fetch;
          let calls = 0;
          window.fetch = function () { calls += 1; return Promise.reject(new Error('不应发请求')); };
          return SL.UI.fetchWeather().then(function () {
            window.fetch = oldFetch;
            throw new Error('关闭时不应成功');
          }, function (err) {
            window.fetch = oldFetch;
            eq(err && err.reason, 'off', '拒绝原因是 off');
            eq(calls, 0, 'fetch 调用 0 次');
          });
        });
      });
    });

    group('E1 · 导入：华为 / CSV / 表格文本', function () {
      test('华为式表头：时长、热量、心率、备注都能识别，重复行被跳过', function () {
        return withStore({}, function () {
          const text = [
            '日期,运动类型,运动时长,总消耗热量,平均心率,备注',
            '2026-12-01,户外跑步,00:35:00,320,145,晨跑',
            '2026-12-02,力量训练,45分钟,210,110,',
            '2026-12-02,力量训练,45分钟,210,110,',
          ].join('\n');
          const parsed = SL.Importer.parse(text);
          eq(parsed.summary.total, 3, '应有 3 行数据');
          eq(parsed.summary.importable, 2, '应导入 2 条');
          eq(parsed.summary.duplicates, 1, '第 3 行应判为重复');
          eq(parsed.rows[0].type, 'run', '户外跑步映射成 run');
          eq(parsed.rows[0].durationMin, 35, '00:35:00 解析成 35 分钟');
          eq(parsed.rows[0].calories, 320, '热量识别');
          eq(parsed.rows[0].note, '晨跑', '备注识别');
          eq(parsed.rows[1].type, 'strength', '力量训练映射成 strength');
          eq(parsed.rows[1].durationMin, 45, '中文分钟识别');
        });
      });

      test('列顺序变化 + 引号里的逗号 + 未知类型降级', function () {
        const text = [
          '运动类型\t日期\t开始时间\t结束时间\t距离(公里)\t备注',
          '户外骑行\t2026-12-03\t08:00\t09:10\t24.5\t"沿江，逆风"',
          '飞盘\t2026-12-04\t18:00\t18:40\t\t第一次',
        ].join('\n');
        const parsed = SL.Importer.parse(text);
        eq(parsed.sessions.length, 2, '两条都应能导入');
        eq(parsed.rows[0].durationMin, 70, '用开始/结束时间算时长');
        eq(parsed.rows[0].note, '沿江，逆风', '引号内逗号不拆列');
        eq(parsed.rows[0].session.detail.distance, 24.5, '距离进 detail');
        eq(parsed.rows[1].status, 'unknownType', '未知类型给出提示');
        eq(parsed.rows[1].type, 'strength', '未知类型按兜底类型 strength 导入');
      });

      test('apply 只写有效行，失败输入不会动存储', function () {
        return withStore({}, function () {
          const parsed = SL.Importer.parse([
            '日期,运动类型,运动时长',
            '2026-12-05,瑜伽,40',
          ].join('\n'));
          const added = SL.Importer.apply(parsed);
          eq(added.length, 1, '写入 1 条');
          eq(S.read().sessions.length, 1, '存储里 1 条');
          eq(S.read().sessions[0].demo, false, '导入的记录不是示例');
          throws(function () { SL.Importer.apply({ sessions: [] }); }, 'Error', '空数据应拒绝');
          eq(S.read().sessions.length, 1, '拒绝后不写存储');
        });
      });
    });

    group('E2 · 心愿：进度、排序、CRUD', function () {
      test('按本周次数计算，达到目标后 ready', function () {
        const wish = { goal: { metric: 'count', value: 2, period: 'week' } };
        const sessions = [
          { date: '2026-12-07', durationMin: 30, demo: false },
          { date: '2026-12-08', durationMin: 45, demo: false },
        ];
        const info = SL.Wishes.progress(wish, sessions, { weekStartsOn: 1 }, new Date(2026, 11, 8));
        eq(info.current, 2, '本周 2 次');
        eq(info.ratio, 1, '进度拉满');
        eq(info.status, 'ready', '可以领取');
        eq(SL.Wishes.textOf(info), '可以领取', '文案正确');
      });

      test('按分钟计算、连续周、已领取状态', function () {
        const sessions = [
          { date: '2026-12-07', durationMin: 60, demo: false },
          { date: '2026-12-08', durationMin: 50, demo: false },
        ];
        const minutes = SL.Wishes.progress(
          { goal: { metric: 'minutes', value: 120, period: 'week' } },
          sessions,
          { weekStartsOn: 1 },
          new Date(2026, 11, 8)
        );
        eq(minutes.current, 110, '本周 110 分钟');
        eq(minutes.status, 'active', '还差 10 分钟');
        const streak = SL.Wishes.progress(
          { goal: { metric: 'streak', value: 1 } },
          sessions,
          { weekStartsOn: 1 },
          new Date(2026, 11, 8)
        );
        eq(streak.current, 1, '连续 1 周');
        const claimed = SL.Wishes.progress(
          { goal: { metric: 'count', value: 1, period: 'week' }, claimedAt: 1 },
          sessions,
          { weekStartsOn: 1 },
          new Date(2026, 11, 8)
        );
        eq(claimed.status, 'claimed', '已领取');
      });

      test('CRUD：默认值、排序、修改、删除、上限', function () {
        return withStore({}, function () {
          const first = S.addWish({ title: '新耳机', reward: '跑步 2 次', goal: { metric: 'count', value: 2 } });
          const second = S.addWish({ title: '新书', reward: '读完 3 次', goal: { metric: 'count', value: 3, period: 'month' } });
          eq(S.read().wishes.length, 2, '两个心愿');
          eq(S.read().wishes[0].title, '新书', '后加的心愿排在最上面');
          S.reorderWish(first.id, -1);
          eq(S.read().wishes[0].id, first.id, '上移生效');
          eq(S.read().wishes[0].goal.period, 'week', '默认本周');
          S.updateWish(first.id, { title: '降噪耳机' });
          eq(S.getWish(first.id).title, '降噪耳机', '修改生效');
          S.removeWish(second.id);
          eq(S.read().wishes.length, 1, '删除生效');
          for (let i = 0; i < S.MAX_WISHES; i += 1) {
            try { S.addWish({ title: '备选 ' + i, reward: '奖励', goal: { metric: 'count', value: 1 } }); } catch (err) { /* 上限内 */ }
          }
          throws(function () {
            S.addWish({ title: '多出来的', reward: '奖励', goal: { metric: 'count', value: 1 } });
          }, 'Error', '超过上限应拒绝');
        });
      });
    });

    group('E3 · 照片字段与备份', function () {
      test('normalize 只保留合法、最多 4 个 photoIds', function () {
        const doc = S.normalize({
          sessions: [{
            id: 's1', type: 'run', date: '2026-12-08', startTime: '08:00', durationMin: 30,
            photoIds: ['p1', '', 'p2', '../bad', 'p3', 'p4'],
          }],
        });
        eq(doc.sessions[0].photoIds.join(','), 'p1,p2,p3,p4', '过滤空值并截到 4 个');
      });

      test('exportText 能带照片，parseImport 能把照片带回来', function () {
        return withStore({}, function () {
          S.addSessions([{ type: 'run', date: '2026-12-08', startTime: '08:00', durationMin: 30, photoIds: ['p1'] }]);
          const text = S.exportText(S.read(), { photos: { p1: 'data:image/jpeg;base64,AAAA' } });
          const parsed = S.parseImport(text);
          eq(parsed.ok, true, '备份可解析');
          eq(parsed.photos.p1, 'data:image/jpeg;base64,AAAA', '照片回到 parsed.photos');
          eq(parsed.doc.sessions[0].photoIds[0], 'p1', 'photoIds 保留');
        });
      });
    });
  }

  /* ---------- 4. 渲染 ---------- */
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function summarize() {
    let total = 0;
    let failed = 0;
    suite.groups.forEach(function (g) {
      g.tests.forEach(function (t) {
        total += 1;
        if (!t.pass) failed += 1;
      });
    });
    return { total: total, failed: failed, passed: total - failed, asserts: suite.asserts };
  }

  function buildHead() {
    const head = element('div', 'selftest__head');
    const left = element('div');
    left.appendChild(element('h2', 'card__title', '自测结果'));
    left.appendChild(
      element('p', 'card__hint', 'A–E + S 段自测，跑在内存 storage 与临时容器里，不碰真实记录。')
    );
    /* 结果很长（36 组），给一段跳到各段的快捷入口，免得从头滚到尾 */
    const index = element('nav', 'selftest__index');
    index.setAttribute('aria-label', '按段跳转');
    [
      ['A1', 'A 存储'],
      ['B1', 'B 统计'],
      ['C1', 'C 建议'],
      ['D1', 'D 图表'],
      ['S1', 'S 示例'],
      ['E1', 'E 新功能'],
    ].forEach(function (pair) {
      const link = element('a', null, pair[1]);
      link.href = '#sl-g-' + pair[0];
      index.appendChild(link);
    });
    left.appendChild(index);
    head.appendChild(left);

    const right = element('div', 'selftest__side');
    const score = element('p', 'selftest__score');
    score.setAttribute('data-selftest-score', '');
    right.appendChild(score);
    const rerun = element('button', 'btn btn--ghost btn--sm', '重新跑一遍');
    rerun.type = 'button';
    rerun.setAttribute('data-selftest-rerun', '');
    right.appendChild(rerun);
    head.appendChild(right);
    return head;
  }

  function fillScore(card, summary) {
    const score = card.querySelector('[data-selftest-score]');
    if (score) score.textContent = summary.passed + ' / ' + summary.total + ' 通过';
  }

  function render(container, summary, pending) {
    if (!container) return;
    container.textContent = '';
    const card = element('section', 'card selftest');
    card.appendChild(buildHead());

    const status = element(
      'p',
      'selftest__summary ' + (pending ? '' : summary.failed ? 'is-fail' : 'is-pass'),
      pending
        ? '正在跑自测 · 共 ' + summary.total + ' 条用例，结果会逐条更新'
        : summary.failed
        ? '有 ' + summary.failed + ' 条没通过 · 共 ' + summary.total + ' 条用例 / ' + summary.asserts + ' 条断言'
        : '全部通过 · ' + summary.total + ' 条用例 / ' + summary.asserts + ' 条断言'
    );
    card.appendChild(status);
    if (!pending) fillScore(card, summary);

    if (suite.fatal) {
      card.appendChild(element('p', 'selftest__msg', '运行器自身出错：' + suite.fatal));
    }

    suite.groups.forEach(function (g) {
      const section = element('div', 'selftest__group');
      /* 给每段第一组一个锚点（A1 / B1 / …），头部导航用它跳转 */
      const code = String(g.title).split(' ')[0];
      if (/^[A-Z]\d+$/.test(code)) section.id = 'sl-g-' + code;
      section.appendChild(element('h3', 'selftest__gtitle', g.title));
      const list = element('ol', 'selftest__list');
      g.tests.forEach(function (t) {
        const waiting = pending && !t.done;
        const row = element('li', 'selftest__row ' + (waiting ? '' : t.pass ? 'is-pass' : 'is-fail'));
        row.appendChild(element('span', 'selftest__mark', waiting ? '···' : t.pass ? '通过' : '失败'));
        row.appendChild(element('span', 'selftest__name', t.name));
        if (!waiting && !t.pass) row.appendChild(element('span', 'selftest__msg', t.message || '断言失败'));
        list.appendChild(row);
      });
      section.appendChild(list);
      card.appendChild(section);
    });

    container.appendChild(card);
  }

  function runAll(container) {
    if (!container) return Promise.resolve(null);
    suite.groups = [];
    suite.asserts = 0;
    suite.fatal = null;
    currentGroup = null;
    try {
      defineGroups();
    } catch (err) {
      suite.fatal = msgOf(err);
    }
    /* 先把所有组和用例画出来（状态「···」），跑的过程中页面不会忽高忽低，
       设计台量尺寸/无障碍时也能量到最终结构 */
    render(container, summarize(), true);
    return runGroups().then(function () {
      const summary = summarize();
      render(container, summary);
      return summary;
    });
  }

  function mount() {
    const containers = Array.prototype.slice.call(document.querySelectorAll('[data-selftest]'));
    containers.forEach(function (node) {
      const missing = [];
      if (!SL.Store) missing.push('store.js');
      if (!SL.Stats) missing.push('stats.js');
      if (!SL.Rules) missing.push('rules.js');
      if (!SL.Charts) missing.push('charts.js');
      if (!SL.Seed) missing.push('seed.js');
      if (missing.length) {
        node.textContent = '';
        node.appendChild(
          element('p', 'selftest__summary is-fail', '没有找到 ' + missing.join(' / ') + '：脚本没加载或加载顺序不对')
        );
        return;
      }
      /* runAll 会先把所有用例画成「···」再逐条跑：D 段有一条异步用例（重绘），
         跑的过程中页面不该是一片空白 */
      runAll(node);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  /* 重新跑：按钮在卡片里，重新渲染会把按钮换掉 */
  document.addEventListener('click', function (event) {
    const target = event.target;
    if (!target || !target.closest) return;
    const button = target.closest('[data-selftest-rerun]');
    if (!button) return;
    const container = button.closest('[data-selftest]');
    if (container) runAll(container);
  });

  SL.SelfTest = {
    run: runAll,
    summary: summarize,
    get groups() {
      return suite.groups;
    },
    FakeStorage: FakeStorage,
  };
})();
