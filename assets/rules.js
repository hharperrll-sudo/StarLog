/* ==========================================================================
   星练 Starlog · 训练建议规则（SL.Rules）
   负责：把「记录 + 设置」算成最多 3 张能执行的建议卡（不上大模型，纯确定性规则）
   被谁用：page-index.js（Phase 8 的看板建议卡）、_selftest.html 与 sgcheck.html 的 C 段自测

   输入：
     doc        { sessions, settings }（直接传 SL.Store.read() 的文档）
     options    可选 { today: 'YYYY-MM-DD', weekStartsOn: 0|1 }
                today 让测试钉死「今天」；不传用本地今天。
                weekStartsOn 不传时取 settings.weekStartsOn。

   输出：卡片数组，每张统一结构（tech-stack / roadmap 约定，冻结）：
     { id, level: 'warn' | 'info' | 'cheer', title, reason, cta: { label, href }, icon }
   - 最多 3 张（MAX_CARDS），按优先级 R1 → R7 取前 3；
   - 总记录 < 3 时只返回 R8 一张（「数据不足」不占 3 张的位置）；
   - 每条 reason 必须带至少一个具体数字（天数 / 次数 / 百分比 / 公斤），否则宁可不出；
   - href 只用相对路径（index.html / log.html / sport.html + 已有查询参数），不做开放跳转。
   - icon 名字必须是 ui.js 图标表里有的（heart / chart / bolt / target / dumbbell / footprint / star / sparkle）。

   规则与阈值（为什么是这个数，见 THRESHOLDS 注释）：
     R1 休息 > R2 表现下滑 > R3 负荷激增 > R4 目标缺口 > R5 部位空窗 > R6 有氧缺口 > R7 达成
   这一层不碰 DOM；日期与聚合一律走 SL.Stats（本地日期分量，不用 toISOString）。
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const RULES_VERSION = '0.1.0';
  const MAX_CARDS = 3;
  const CARDIO_TYPES = ['run', 'incline', 'swim'];

  /* 阈值集中在这里，改建议口径只改这一处。
     每个数都写清「为什么是这个数」，方便以后按真实反馈调整。 */
  const THRESHOLDS = {
    /* 少于 3 条记录时任何模式都不成立（2 条可能只是同一周练了两次），直接走 R8 */
    enoughSessions: 3,

    /* 目标用户是每周 3–5 练；连练 6 天意味着 7 天里没排过休息日，恢复风险明显 */
    restConsecutiveDays: 6,

    /* 主观星级本来就会抖 ±0.5；只有「近两周 vs 之前四周」差出 0.5 星以上才值得说 */
    perfDropStars: 0.5,
    perfRecentDays: 14,
    perfBaselineDays: 28,
    /* 少于 3 条的均值会被一次情绪打分带偏 */
    perfMinSamples: 3,

    /* 8–12 周内周容量涨 10–20% 是常规；一周就比前四周均值高 30% 以上通常是加量过猛 */
    loadSpikeRatio: 1.3,
    /* 四周能抹平一次没练的空周，又不会把两个月前的状态算进来 */
    loadBaselineWeeks: 4,
    /* 一周只练 1 次时，容量对比没有意义 */
    loadMinSessions: 2,

    /* 两周没练某个部位，是业余爱好者最常见的「漏一块」 */
    partGapDays: 14,
    /* 力量记录不到 5 条时，「某部位没练」多半只是记录太少，不是真的漏 */
    partMinStrength: 5,

    /* 有氧空两周就值得提一句；同样要够 4 条记录才谈得上「缺口」 */
    cardioGapDays: 14,
    cardioMinTotal: 4,
  };

  const PART_LABELS = {
    back: '背部',
    chest: '胸部',
    shoulders: '肩部',
    arms: '手臂',
    core: '腹部',
    legs: '臀腿',
  };

  const FALLBACK_PARTS = ['back', 'chest', 'shoulders', 'arms', 'core', 'legs'];

  /* ---------- 1. 小工具 ---------- */
  function warn(message) {
    if (window.console) window.console.warn('[starlog] ' + message);
  }

  function round1(value) {
    return Math.round(value * 10) / 10;
  }

  function isNum(value) {
    return typeof value === 'number' && isFinite(value);
  }

  function card(id, level, title, reason, cta, icon) {
    return { id: id, level: level, title: title, reason: reason, cta: cta, icon: icon };
  }

  function normalizeToday(value) {
    if (value != null && SL.Stats.parseYmd(value)) return String(value).trim();
    return SL.Stats.todayYmd();
  }

  function goalOf(value) {
    const goal = parseInt(value, 10);
    return goal >= 1 && goal <= 14 ? goal : 4;
  }

  function validDate(value) {
    return !!SL.Stats.parseYmd(value);
  }

  function within(date, from, to) {
    if (!validDate(date)) return false;
    if (from && date < from) return false;
    if (to && date > to) return false;
    return true;
  }

  function partsList() {
    const parts = SL.Store && Array.isArray(SL.Store.PARTS) ? SL.Store.PARTS : null;
    return parts && parts.length ? parts : FALLBACK_PARTS;
  }

  function fmtInt(value) {
    return Math.round(value).toLocaleString('zh-CN');
  }

  function fmtStars(value) {
    return value % 1 === 0 ? String(value) : value.toFixed(1);
  }

  function sumVolume(sessions) {
    let total = 0;
    sessions.forEach(function (session) {
      total += SL.Stats.volumeOf(session);
    });
    return round1(total);
  }

  function countValidPerf(sessions) {
    let count = 0;
    sessions.forEach(function (session) {
      const perf = session && session.performance;
      if (isNum(perf) && perf >= 1 && perf <= 5) count += 1;
    });
    return count;
  }

  /* ---------- 2. 上下文 ---------- */
  function weekBounds(ctx) {
    const start = SL.Stats.weekStart(ctx.today, ctx.weekStartsOn);
    const end = SL.Stats.addDays(start, 6);
    return { start: start, end: end };
  }

  /* 本周（周首 → 今天）的记录；未来日期不算 */
  function weekSessions(ctx) {
    const week = weekBounds(ctx);
    return ctx.sessions.filter(function (session) {
      return session && session.type && within(session.date, week.start, ctx.today);
    });
  }

  function sessionsIn(ctx, from, to) {
    return ctx.sessions.filter(function (session) {
      return session && session.type && within(session.date, from, to);
    });
  }

  /* ---------- 3. R1 休息 ---------- */
  /* 今天练了、而且往回数连续 ≥ 6 天都有记录 → 提醒休息。
     今天没练的不提醒（今天本来就是休息日，再劝休息没意义）。 */
  function ruleRest(ctx) {
    const dates = Object.create(null);
    ctx.sessions.forEach(function (session) {
      if (session && validDate(session.date) && session.date <= ctx.today) dates[session.date] = true;
    });
    if (!dates[ctx.today]) return null;

    let run = 0;
    let cursor = ctx.today;
    while (dates[cursor]) {
      run += 1;
      cursor = SL.Stats.addDays(cursor, -1);
    }
    if (run < THRESHOLDS.restConsecutiveDays) return null;

    return card(
      'r1_rest',
      'warn',
      '连练 ' + run + ' 天',
      '到今天连练 ' + run + ' 天，这周先这样，休息也是训练。',
      { label: '看看这周', href: 'index.html' },
      'heart'
    );
  }

  /* ---------- 4. R2 表现下滑 ---------- */
  /* 近 14 天平均表现比之前 28 天低 0.5 星以上；两边各至少 3 条有效评分 */
  function rulePerfDrop(ctx) {
    const recentFrom = SL.Stats.addDays(ctx.today, -(THRESHOLDS.perfRecentDays - 1));
    const baseTo = SL.Stats.addDays(ctx.today, -THRESHOLDS.perfRecentDays);
    const baseFrom = SL.Stats.addDays(baseTo, -(THRESHOLDS.perfBaselineDays - 1));

    const recent = sessionsIn(ctx, recentFrom, ctx.today);
    const baseline = sessionsIn(ctx, baseFrom, baseTo);
    if (countValidPerf(recent) < THRESHOLDS.perfMinSamples) return null;
    if (countValidPerf(baseline) < THRESHOLDS.perfMinSamples) return null;

    const recentAvg = SL.Stats.avgPerf(recent);
    const baseAvg = SL.Stats.avgPerf(baseline);
    if (recentAvg === null || baseAvg === null) return null;

    const drop = round1(baseAvg - recentAvg);
    if (drop < THRESHOLDS.perfDropStars) return null;

    return card(
      'r2_perf_drop',
      'warn',
      '状态有点往下走',
      '最近 ' + THRESHOLDS.perfRecentDays + ' 天平均 ' + fmtStars(recentAvg) + ' 星，之前 ' + THRESHOLDS.perfBaselineDays +
        ' 天是 ' + fmtStars(baseAvg) + ' 星，低了 ' + fmtStars(drop) + ' 星。',
      { label: '看看趋势', href: 'sport.html?type=strength' },
      'chart'
    );
  }

  /* ---------- 5. R3 负荷激增 ---------- */
  /* 本周力量容量比前 4 周的周均值高 30% 以上；本周至少 2 条力量记录，基线非 0 */
  function ruleLoadSpike(ctx) {
    const week = weekBounds(ctx);
    const thisWeek = ctx.sessions.filter(function (session) {
      return session && session.type === 'strength' && within(session.date, week.start, ctx.today);
    });
    if (thisWeek.length < THRESHOLDS.loadMinSessions) return null;

    const weekVolume = sumVolume(thisWeek);
    const baseEnd = SL.Stats.addDays(week.start, -1);
    const baseStart = SL.Stats.addDays(baseEnd, -7 * THRESHOLDS.loadBaselineWeeks + 1);
    const baseline = ctx.sessions.filter(function (session) {
      return session && session.type === 'strength' && within(session.date, baseStart, baseEnd);
    });
    const baseAvg = sumVolume(baseline) / THRESHOLDS.loadBaselineWeeks;
    if (!(baseAvg > 0)) return null;

    const ratio = weekVolume / baseAvg;
    if (ratio < THRESHOLDS.loadSpikeRatio) return null;

    const pct = Math.round((ratio - 1) * 100);
    return card(
      'r3_load_spike',
      'warn',
      '这周加得有点快',
      '本周容量 ' + fmtInt(weekVolume) + ' kg，比前四周均值高 ' + pct + '%，加得有点快。',
      { label: '记录今天', href: 'log.html?type=strength' },
      'bolt'
    );
  }

  /* ---------- 6. R4 目标缺口 ---------- */
  /* 本周次数没到目标：报出「差几次 / 还剩几天」；最后一天就直说今天是最后一天 */
  function ruleGoalGap(ctx) {
    if (!(ctx.goal > 0)) return null;
    const list = weekSessions(ctx);
    const gap = ctx.goal - list.length;
    if (gap <= 0) return null;

    const week = weekBounds(ctx);
    const daysLeft = SL.Stats.diffDays(ctx.today, week.end);
    const tail =
      daysLeft <= 0
        ? '今天是本周最后一天，还差 ' + gap + ' 次。'
        : '还差 ' + gap + ' 次，剩 ' + daysLeft + ' 天。';

    return card(
      'r4_goal_gap',
      'info',
      '本周还差 ' + gap + ' 次',
      '本周 ' + list.length + ' / ' + ctx.goal + ' 次，' + tail,
      { label: '去记录', href: 'log.html' },
      'target'
    );
  }

  /* ---------- 7. R5 部位空窗 ---------- */
  /* 力量记录够 5 条后，挑「最久没练」的部位；够 14 天才提醒 */
  function rulePartGap(ctx) {
    const strength = ctx.sessions.filter(function (session) {
      return session && session.type === 'strength' && validDate(session.date) && session.date <= ctx.today;
    });
    if (strength.length < THRESHOLDS.partMinStrength) return null;

    let worst = null;
    partsList().forEach(function (part) {
      const days = SL.Stats.lastTrainedOf(part, ctx.sessions, { today: ctx.today, weekStartsOn: ctx.weekStartsOn });
      if (days === null) return;
      if (!worst || days > worst.days) worst = { part: part, days: days };
    });
    if (!worst || worst.days < THRESHOLDS.partGapDays) return null;

    const label = PART_LABELS[worst.part] || worst.part;
    return card(
      'r5_part_gap',
      'info',
      label + ' ' + worst.days + ' 天没练了',
      '距离上次练' + label + '已经 ' + worst.days + ' 天，今天给它一颗星？',
      { label: '去练' + label, href: 'log.html?type=strength' },
      'dumbbell'
    );
  }

  /* ---------- 8. R6 有氧缺口 ---------- */
  /* 有氧历史存在、但最近 14 天一条都没有；总记录 ≥ 4 条才这么说 */
  function ruleCardioGap(ctx) {
    const total = ctx.sessions.filter(function (session) {
      return session && validDate(session.date) && session.date <= ctx.today;
    }).length;
    if (total < THRESHOLDS.cardioMinTotal) return null;

    const cardio = ctx.sessions.filter(function (session) {
      return session && CARDIO_TYPES.indexOf(session.type) >= 0 && validDate(session.date) && session.date <= ctx.today;
    });
    if (!cardio.length) return null;

    const recentFrom = SL.Stats.addDays(ctx.today, -(THRESHOLDS.cardioGapDays - 1));
    const recent = cardio.filter(function (session) {
      return session.date >= recentFrom;
    });
    if (recent.length) return null;

    let last = null;
    cardio.forEach(function (session) {
      if (!last || session.date > last) last = session.date;
    });
    const days = SL.Stats.diffDays(last, ctx.today);

    return card(
      'r6_cardio_gap',
      'info',
      '有氧空了一段时间',
      '最近 ' + THRESHOLDS.cardioGapDays + ' 天没有跑步 / 爬坡 / 游泳，上次有氧是 ' + days + ' 天前。',
      { label: '记一次有氧', href: 'log.html?type=run' },
      'footprint'
    );
  }

  /* ---------- 9. R7 达成 ---------- */
  function ruleGoalMet(ctx) {
    if (!(ctx.goal > 0)) return null;
    const list = weekSessions(ctx);
    if (list.length < ctx.goal) return null;

    let minutes = 0;
    list.forEach(function (session) {
      if (isNum(session.durationMin)) minutes += session.durationMin;
    });

    return card(
      'r7_goal_met',
      'cheer',
      '本周的星，全亮了。',
      '本周 ' + list.length + ' / ' + ctx.goal + ' 次，共 ' + Math.round(minutes) + ' 分钟。',
      { label: '看看这周', href: 'index.html' },
      'star'
    );
  }

  /* ---------- 10. R8 数据不足 ---------- */
  function ruleNotEnough(ctx) {
    const needed = Math.max(1, THRESHOLDS.enoughSessions - ctx.sessions.length);
    return card(
      'r8_not_enough',
      'info',
      '数据还不够',
      '再记 ' + needed + ' 次，就能看到你的训练建议。',
      { label: '记录一次', href: 'log.html' },
      'sparkle'
    );
  }

  /* ---------- 11. 对外接口 ---------- */
  function build(doc, options) {
    if (!SL.Stats) {
      warn('缺少 SL.Stats，训练建议不可用');
      return [];
    }
    const source = doc || {};
    const sessions = Array.isArray(source.sessions) ? source.sessions : [];
    const settings = source.settings || {};

    const ctx = {
      sessions: sessions,
      today: normalizeToday(options && options.today),
      weekStartsOn:
        options && options.weekStartsOn != null
          ? (options.weekStartsOn === 0 ? 0 : 1)
          : (settings.weekStartsOn === 0 ? 0 : 1),
      goal: goalOf(settings.weeklyGoalCount),
    };

    /* R8 单独返回，不占 3 张的位置 */
    if (sessions.length < THRESHOLDS.enoughSessions) return [ruleNotEnough(ctx)];

    const cards = [
      ruleRest(ctx),
      rulePerfDrop(ctx),
      ruleLoadSpike(ctx),
      ruleGoalGap(ctx),
      rulePartGap(ctx),
      ruleCardioGap(ctx),
      ruleGoalMet(ctx),
    ].filter(Boolean);

    return cards.slice(0, MAX_CARDS);
  }

  SL.Rules = {
    version: RULES_VERSION,
    MAX_CARDS: MAX_CARDS,
    THRESHOLDS: THRESHOLDS,
    PART_LABELS: PART_LABELS,
    build: build,
  };
})();
