/* ==========================================================================
   星练 Starlog · 心愿进度（SL.Wishes）
   纯逻辑，不碰 DOM。心愿的「进度」只由训练记录和设置算出来，
   不单独存快照，避免记录改了、心愿进度还是旧的。
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const METRICS = ['count', 'minutes', 'streak'];
  const PERIODS = ['week', 'month', 'all'];

  function todayOf(now) {
    if (now instanceof Date && !isNaN(now.getTime())) {
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      return y + '-' + m + '-' + d;
    }
    if (typeof now === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(now)) return now;
    const stats = SL.Stats;
    return stats && stats.todayYmd ? stats.todayYmd() : new Date().toISOString().slice(0, 10);
  }

  function weekStartsOnOf(settings) {
    return settings && settings.weekStartsOn === 0 ? 0 : 1;
  }

  function realSessions(sessions) {
    return (Array.isArray(sessions) ? sessions : []).filter(function (session) {
      return session && !session.demo && /^\d{4}-\d{2}-\d{2}$/.test(String(session.date || ''));
    });
  }

  function minutesOf(session) {
    const n = Number(session && session.durationMin);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function periodRange(wish, today, settings) {
    const stats = SL.Stats;
    const period = PERIODS.indexOf(wish && wish.goal && wish.goal.period) >= 0 ? wish.goal.period : 'week';
    if (period === 'all' || (wish && wish.goal && wish.goal.metric === 'streak')) {
      return { from: null, to: today, label: '连续' };
    }
    if (period === 'month') {
      return { from: today.slice(0, 7) + '-01', to: today, label: '本月' };
    }
    const start = stats && stats.weekStart ? stats.weekStart(today, weekStartsOnOf(settings)) : today;
    return { from: start, to: today, label: '本周' };
  }

  function progress(wish, sessions, settings, now) {
    const today = todayOf(now);
    const goal = (wish && wish.goal) || {};
    const metric = METRICS.indexOf(goal.metric) >= 0 ? goal.metric : 'count';
    const target = Math.max(1, Math.round(Number(goal.value) || 1));
    const list = realSessions(sessions);
    let current = 0;
    let range = { from: null, to: today, label: '' };

    if (metric === 'streak') {
      const stats = SL.Stats;
      current =
        stats && stats.streakWeeks
          ? stats.streakWeeks(list, { today: today, weekStartsOn: weekStartsOnOf(settings) })
          : 0;
      range = { from: null, to: today, label: '连续' };
    } else {
      range = periodRange(wish, today, settings);
      list.forEach(function (session) {
        if (range.from && session.date < range.from) return;
        if (session.date > range.to) return;
        current += metric === 'minutes' ? minutesOf(session) : 1;
      });
      if (metric === 'minutes') current = Math.round(current);
    }

    const ratio = Math.min(1, Math.max(0, current / target));
    const reached = current >= target;
    const claimed = !!wish.claimedAt;
    const unit = metric === 'minutes' ? '分钟' : metric === 'streak' ? '周' : '次';
    return {
      current: current,
      target: target,
      ratio: ratio,
      reached: reached,
      claimed: claimed,
      status: claimed ? 'claimed' : reached ? 'ready' : 'active',
      remaining: Math.max(0, target - current),
      unit: unit,
      periodLabel: range.label,
      metricLabel: metric === 'minutes' ? '训练分钟' : metric === 'streak' ? '连续训练' : '训练次数',
    };
  }

  function textOf(progressInfo) {
    const info = progressInfo || {};
    if (info.status === 'claimed') return '已领取';
    if (info.reached) return '可以领取';
    return '还差 ' + info.remaining + ' ' + info.unit;
  }

  function countOf(wishes) {
    const list = Array.isArray(wishes) ? wishes : [];
    return {
      total: list.length,
      ready: list.filter(function (wish) {
        return wish && wish.claimedAt == null;
      }).length,
    };
  }

  SL.Wishes = {
    METRICS: METRICS,
    PERIODS: PERIODS,
    progress: progress,
    textOf: textOf,
    countOf: countOf,
    todayOf: todayOf,
  };
})();
