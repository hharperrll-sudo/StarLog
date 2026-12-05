/* ==========================================================================
   星练 Starlog · 自测运行器（SL.SelfTest）
   负责：在浏览器里跑数据层断言，把 PASS / FAIL 列出来
   被谁用：_selftest.html（正式自测页）与 sgcheck.html（开发入口，方便自动截图核对）

   A 段 = 存储层（Phase 2）。B / C / D / E 段随 Phase 3 / 4 / 6 / 17 接入，
   现在只占一行说明，不写假结果。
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
    currentGroup.tests.push({ name: name, fn: fn, pass: true, message: '' });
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
        },
        function (err) {
          record.pass = false;
          record.message = msgOf(err);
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

  /* ---------- 3. A 段 · 存储层 ---------- */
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
          eq(doc.settings.autoWeather, true, '默认自动获取天气');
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
          sessions: [sampleSession({ id: 'a' }), sampleSession({ id: 'b', type: 'basketball' })],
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
        eq(doc.sessions[0].mood, 5, 'session 上的未知数字字段要留着');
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
        eq(doc.settings.autoWeather, true, '非法布尔值回落默认 true');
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
      element('p', 'card__hint', 'A 段 · 存储层（Phase 2）。全部跑在内存假 storage 上，不碰本机真实记录。')
    );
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

  function render(container, summary) {
    if (!container) return;
    container.textContent = '';
    const card = element('section', 'card selftest');
    card.appendChild(buildHead());

    const status = element(
      'p',
      'selftest__summary ' + (summary.failed ? 'is-fail' : 'is-pass'),
      summary.failed
        ? '有 ' + summary.failed + ' 条没通过 · 共 ' + summary.total + ' 条用例 / ' + summary.asserts + ' 条断言'
        : '全部通过 · ' + summary.total + ' 条用例 / ' + summary.asserts + ' 条断言'
    );
    card.appendChild(status);
    fillScore(card, summary);

    if (suite.fatal) {
      card.appendChild(element('p', 'selftest__msg', '运行器自身出错：' + suite.fatal));
    }

    suite.groups.forEach(function (g) {
      const section = element('div', 'selftest__group');
      section.appendChild(element('h3', 'selftest__gtitle', g.title));
      const list = element('ol', 'selftest__list');
      g.tests.forEach(function (t) {
        const row = element('li', 'selftest__row ' + (t.pass ? 'is-pass' : 'is-fail'));
        row.appendChild(element('span', 'selftest__mark', t.pass ? '通过' : '失败'));
        row.appendChild(element('span', 'selftest__name', t.name));
        if (!t.pass) row.appendChild(element('span', 'selftest__msg', t.message || '断言失败'));
        list.appendChild(row);
      });
      section.appendChild(list);
      card.appendChild(section);
    });

    /* 后面几段还不存在，明确写「待接入」，不伪装成通过 */
    const later = element('div', 'selftest__group');
    later.appendChild(element('h3', 'selftest__gtitle', '后续段落'));
    const laterList = element('ul', 'selftest__later');
    [
      'B 段 · 统计聚合（Phase 3）',
      'C 段 · 训练建议（Phase 4）',
      'D 段 · 图表基础件（Phase 6）',
      'E 段 · 导出 → 清空 → 导入往返（Phase 17）',
    ].forEach(function (text) {
      laterList.appendChild(element('li', null, text + '：待接入'));
    });
    later.appendChild(laterList);
    card.appendChild(later);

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
    return runGroups().then(function () {
      const summary = summarize();
      render(container, summary);
      return summary;
    });
  }

  function mount() {
    const containers = Array.prototype.slice.call(document.querySelectorAll('[data-selftest]'));
    containers.forEach(function (node) {
      if (!S) {
        node.textContent = '';
        node.appendChild(element('p', 'selftest__summary is-fail', '没有找到 SL.Store：store.js 没加载或加载顺序不对'));
        return;
      }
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
