/* ==========================================================================
   星练 Starlog · 看板（Phase 8）
   负责：把「本周星图 / 本周数字 / 训练日历 / 力量部位 / 运动频次 / 建议 / 最近记录」
         拼成首页；所有数字来自 SL.Stats，建议来自 SL.Rules，示例数据来自 SL.Seed

   技术约定：
   - 只读 SL.Store.read() 的文档；只有 SL.Seed.ensure() 会写（首访灌示例）
   - ?empty=1 是设计预览用的空态：不灌示例、不读记录，页面保持只读
   - 所有用户输入 / 自定义类型名 / 建议文案进 HTML 前统一 esc()
   - 链接只允许 index / log / sport / day / settings.html，防开放跳转
   - 动态插入后调 SL.UI.hydrateArt()，图没到位就换占位，不出现破图
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});
  const VERSION = '0.1.0';

  const BUILTIN = {
    strength: {
      label: '力量',
      color: 'var(--c-strength)',
      icon: 'dumbbell',
      art: 'bread',
      href: 'sport.html?type=strength',
    },
    incline: {
      label: '爬坡',
      color: 'var(--c-incline)',
      icon: 'mountain',
      art: 'incline',
      href: 'sport.html?type=incline',
    },
    swim: {
      label: '游泳',
      color: 'var(--c-swim)',
      icon: 'wave',
      art: '',
      href: 'sport.html?type=swim',
    },
    run: {
      label: '跑步',
      color: 'var(--c-run)',
      icon: 'footprint',
      art: 'run',
      href: 'sport.html?type=run',
    },
    yoga: {
      label: '瑜伽',
      color: 'var(--c-custom)',
      icon: 'sparkle',
      art: 'yoga',
      href: 'sport.html?type=yoga',
    },
    custom: {
      label: '自定义',
      color: 'var(--c-custom)',
      icon: 'star',
      art: '',
      href: 'sport.html?type=custom',
    },
  };

  const BUILTIN_ORDER = ['strength', 'run', 'incline', 'swim', 'yoga'];
  const PART_ORDER = ['back', 'chest', 'shoulders', 'arms', 'core', 'legs'];
  const PART_LABELS = {
    back: '背部',
    chest: '胸部',
    shoulders: '肩部',
    arms: '手臂',
    core: '腹部',
    legs: '臀腿',
  };
  const WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];
  const TONES = ['astar', 'tuanzi', 'shanshan'];

  /* 记录后的点亮仪式：延迟一点，让页面先落定，再让捕星人挥棒 */
  const REVEAL_DELAY = 380;
  const REVEAL_LIGHT_AT = 1450;
  const REVEAL_CLEAN_AT = 2600;
  const SPARK_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path d="M12 0l2.8 9.2L24 12l-9.2 2.8L12 24l-2.8-9.2L0 12l9.2-2.8z" fill="currentColor"/>' +
    '<circle cx="12" cy="12" r="2.6" fill="#fff9ec"/></svg>';

  /* 页面只初始化一次；重复调 init 直接返回同一个 state */
  let appState = null;

  /* ---------- 1. 小工具 ---------- */
  function esc(value) {
    if (SL.UI && typeof SL.UI.esc === 'function') return SL.UI.esc(value);
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function q(id) {
    return document.getElementById(id);
  }

  function qa(selector) {
    return Array.prototype.slice.call(document.querySelectorAll(selector));
  }

  function icon(name) {
    return SL.UI && typeof SL.UI.icon === 'function' ? SL.UI.icon(name) : '';
  }

  function iconName(value, fallback) {
    const name = String(value || '');
    return icon(name) ? name : fallback;
  }

  function safeHref(value) {
    const href = String(value == null ? '' : value);
    return /^(?:index|log|sport|day|settings)\.html(?:[?#][^"'\s]*)?$/.test(href) ? href : 'index.html';
  }

  function safeColor(value, fallback) {
    const color = String(value || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(color)) return color;
    if (/^var\(--c-(?:strength|incline|swim|run|custom)\)$/.test(color)) return color;
    return fallback;
  }

  function typeInfo(type, customTypeId) {
    if (type === 'custom') {
      const custom = appState && appState.customs[customTypeId];
      return {
        key: 'custom:' + (customTypeId || 'unknown'),
        label: custom ? custom.name : '自定义',
        color: safeColor(custom && custom.color, 'var(--c-custom)'),
        icon: iconName(custom && custom.icon, 'star'),
        art: '',
        href: 'sport.html?type=custom' + (custom ? '&id=' + encodeURIComponent(custom.id) : ''),
      };
    }
    const sport = SL.CATALOG && SL.CATALOG.byId ? SL.CATALOG.byId(type) : null;
    if (sport) {
      return {
        key: type,
        label: sport.short || sport.label,
        color: sport.color || 'var(--c-custom)',
        icon: sport.icon || 'star',
        art: sport.art || '',
        logo: sport.logo || '',
        href: 'sport.html?type=' + type,
      };
    }
    return BUILTIN[type] || BUILTIN.custom;
  }

  function partLabel(part) {
    return PART_LABELS[part] || part;
  }

  function minutesOf(list) {
    return list.reduce(function (total, session) {
      const value = Number(session && session.durationMin);
      return total + (isFinite(value) && value > 0 ? value : 0);
    }, 0);
  }

  function compareSessions(a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    const at = String(a.startTime || '');
    const bt = String(b.startTime || '');
    if (at !== bt) return at < bt ? 1 : -1;
    return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
  }

  function dateLabel(date, today) {
    if (date === today) return '今天';
    if (date === SL.Stats.addDays(today, -1)) return '昨天';
    const d = SL.Stats.parseYmd(date);
    if (!d) return date;
    const t = SL.Stats.parseYmd(today);
    const year = t && d.getFullYear() !== t.getFullYear() ? d.getFullYear() + ' 年 ' : '';
    return year + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
  }

  function monthLabel(month) {
    const d = SL.Stats.parseYmd(month + '-01');
    return d ? d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月' : month;
  }

  function emptyState(options) {
    const opts = options || {};
    const art = opts.art && SL.UI && typeof SL.UI.art === 'function'
      ? '<span class="empty__art">' + SL.UI.art(opts.art, { size: opts.small ? 'sm' : 'md' }) + '</span>'
      : '';
    const action = opts.action
      ? '<p class="empty__action"><a class="link" href="' + esc(safeHref(opts.action.href)) + '">' +
        esc(opts.action.label) + ' <span aria-hidden="true">→</span></a></p>'
      : '';
    return '<div class="empty' + (opts.small ? ' empty--sm' : '') + '">' + art +
      '<p class="empty__title">' + esc(opts.title) + '</p>' +
      '<p class="empty__desc">' + esc(opts.desc) + '</p>' + action + '</div>';
  }

  /* ---------- 2. 数据模型 ---------- */
  function parseDoc(doc) {
    const source = doc && typeof doc === 'object' ? doc : {};
    const settings = source.settings && typeof source.settings === 'object' ? source.settings : {};
    const customs = Object.create(null);
    (Array.isArray(source.customTypes) ? source.customTypes : []).forEach(function (type) {
      if (type && type.id) customs[type.id] = type;
    });
    return {
      doc: source,
      settings: settings,
      customs: customs,
      sessions: Array.isArray(source.sessions) ? source.sessions : [],
    };
  }

  function buildModel(state) {
    const today = state.today;
    const weekStartsOn = state.weekStartsOn;
    const goal = state.goal;
    const sessions = state.sessions;

    const weekStart = SL.Stats.weekStart(today, weekStartsOn);
    const weekEnd = SL.Stats.addDays(weekStart, 6);
    const weekSessions = sessions.filter(function (session) {
      return session.date >= weekStart && session.date <= weekEnd;
    });
    const weekDays = Object.create(null);
    weekSessions.forEach(function (session) {
      weekDays[session.date] = true;
    });

    const range30 = SL.Stats.rangeOf('30d', { today: today, weekStartsOn: weekStartsOn });
    const range30Sessions = sessions.filter(function (session) {
      return SL.Stats.inRange(session, range30);
    });

    const rated = range30Sessions.filter(function (session) {
      const perf = Number(session.performance);
      return isFinite(perf) && perf >= 1 && perf <= 5;
    });

    return {
      sessions: sessions,
      today: today,
      weekStartsOn: weekStartsOn,
      goal: goal,
      goalMinutes: state.goalMinutes,
      weekStart: weekStart,
      weekEnd: weekEnd,
      weekSessions: weekSessions,
      weekMinutes: Math.round(minutesOf(weekSessions)),
      weekDays: weekDays,
      trainedDays: Object.keys(weekDays).length,
      range30Sessions: range30Sessions,
      avgPerf: SL.Stats.avgPerf(range30Sessions),
      ratedCount: rated.length,
      streakWeeks: SL.Stats.streakWeeks(sessions, { today: today, weekStartsOn: weekStartsOn }),
      calendarDays: calendarDaysOf(sessions),
    };
  }

  const PART_SHORT = {
    back: '背',
    chest: '胸',
    shoulders: '肩',
    arms: '手',
    core: '腹',
    legs: '臀',
  };

  function sortParts(parts) {
    return (Array.isArray(parts) ? parts : [])
      .filter(function (part, index, list) {
        return PART_ORDER.indexOf(part) >= 0 && list.indexOf(part) === index;
      })
      .sort(function (a, b) {
        return PART_ORDER.indexOf(a) - PART_ORDER.indexOf(b);
      });
  }

  function strengthTag(parts) {
    const list = sortParts(parts);
    if (!list.length) return '力量';
    if (list.length === 1) {
      return (list[0] === 'legs' ? '臀腿' : PART_LABELS[list[0]]) + '力量';
    }
    return list.map(function (part) { return PART_SHORT[part]; }).join('') + '力量';
  }

  function shortTag(text) {
    const value = String(text || '训练');
    return value.length > 4 ? value.slice(0, 4) : value;
  }

  function calendarDaysOf(sessions) {
    const byDate = Object.create(null);
    sessions.forEach(function (session) {
      if (!session || !session.date || !session.type) return;
      const info = typeInfo(session.type, session.customTypeId);
      const list = byDate[session.date] || (byDate[session.date] = []);
      let item = list.find(function (entry) { return entry.key === info.key; });
      if (!item) {
        item = {
          key: info.key,
          type: session.type,
          label: info.label,
          color: info.color,
          count: 0,
          durationMin: 0,
          parts: [],
          art: info.logo || info.art || '',
        };
        list.push(item);
      }
      item.count += 1;
      item.durationMin += Math.max(0, Number(session.durationMin) || 0);
      if (session.type === 'strength' && session.detail && Array.isArray(session.detail.parts)) {
        item.parts = sortParts(item.parts.concat(session.detail.parts));
      }
    });
    return Object.keys(byDate).map(function (date) {
      const items = byDate[date].map(function (item) {
        const next = {
          type: item.type,
          label: item.label,
          color: item.color,
          durationMin: item.durationMin,
          tag: shortTag(item.label),
          art: item.art || 'magic',
        };
        if (item.type === 'strength') {
          const parts = sortParts(item.parts);
          next.label = parts.length ? '力量 · ' + parts.map(partLabel).join(' / ') : '力量';
          next.tag = strengthTag(parts);
          next.art = SL.CATALOG && SL.CATALOG.defaultArt
            ? SL.CATALOG.defaultArt('strength', { parts: parts })
            : (item.art || 'magic');
        }
        return next;
      });
      return { date: date, items: items };
    });
  }

  /* ---------- 3. 本周星图 ---------- */
  /* 记录后第一次看板才有的一次性仪式；?reveal=1 是设计预览钩子，不读也不清标记 */
  function resolveReveal(options) {
    const opts = options || {};
    if (opts.emptyPreview) return null;
    let date = null;
    let preview = false;

    if (opts.params && typeof opts.params.has === 'function' && opts.params.has('reveal')) {
      const raw = String(opts.params.get('reveal') || '').trim();
      date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : opts.today;
      preview = true;
    } else if (SL.Store && typeof SL.Store.peekReveal === 'function') {
      const pending = SL.Store.peekReveal();
      if (pending && pending.date) date = pending.date;
    }

    if (!date) return null;
    /* 记录补到上一周、或日期在未来时，周卡上没有那颗星，安静跳过 */
    if (date < opts.weekStart || date > opts.weekEnd || date > opts.today) {
      if (!preview && SL.Store && typeof SL.Store.clearReveal === 'function') SL.Store.clearReveal();
      return null;
    }
    return { date: date, preview: preview, played: false };
  }

  function revealWeekday(date) {
    const parsed = SL.Stats.parseYmd(date);
    return parsed ? WEEK_CN[parsed.getDay()] : '';
  }

  function renderWeek(model) {
    const card = q('week-card');
    if (!card) return;

    const count = model.weekSessions.length;
    const goal = model.goal;
    const pct = Math.min(100, goal ? (count / goal) * 100 : 0);
    const streak = model.streakWeeks;

    let reveal = appState && appState.reveal && !appState.reveal.played ? appState.reveal : null;
    /* 记录如果在看板打开前被删掉，就不该再点亮一颗没有记录的星 */
    if (reveal && !model.weekDays[reveal.date]) {
      reveal.played = true;
      if (!reveal.preview && SL.Store && typeof SL.Store.clearReveal === 'function') SL.Store.clearReveal();
      reveal = null;
    }
    const revealDate = reveal ? reveal.date : null;

    let footTitle;
    let footSub;
    if (!count) {
      footTitle = '本周还没有记录';
      footSub = '第一次训练，就会点亮第一颗星。';
    } else if (count >= goal) {
      footTitle = '本周的星，全亮了';
      const extra = count - goal;
      const bits = [];
      if (extra > 0) bits.push('还多练了 ' + extra + ' 次');
      if (model.weekMinutes > 0) bits.push('共 ' + model.weekMinutes + ' 分钟');
      footSub = bits.length ? bits.join(' · ') : '目标达成，保持这个节奏。';
    } else {
      const left = SL.Stats.diffDays(model.today, model.weekEnd);
      footTitle = '还差 ' + (goal - count) + ' 次';
      footSub = left > 0 ? '本周还有 ' + left + ' 天' : '今天是本周最后一天';
    }

    const faces = [];
    for (let i = 0; i < 7; i += 1) {
      const date = SL.Stats.addDays(model.weekStart, i);
      const parsed = SL.Stats.parseYmd(date);
      const done = !!model.weekDays[date];
      const isToday = date === model.today;
      const willReveal = date === revealDate;
      const weekday = parsed ? WEEK_CN[parsed.getDay()] : '';
      const classes = [];
      if (isToday) classes.push('is-today');
      if (willReveal) classes.push('is-reveal-target');
      faces.push(
        '<li' + (classes.length ? ' class="' + classes.join(' ') + '"' : '') +
          ' data-date="' + date + '"' +
          (willReveal ? ' data-reveal-target="true" data-tone="' + TONES[i % 3] + '"' : '') +
          ' aria-label="周' + weekday + '，' + (willReveal ? '待点亮' : (done ? '已练' : '未练')) + '">' +
          '<span class="week__face">' + SL.UI.starFace(done && !willReveal ? 'done' : 'rest', { tone: TONES[i % 3] }) + '</span>' +
          '<span class="week__day" aria-hidden="true">' + weekday + '</span>' +
        '</li>'
      );
    }

    card.innerHTML =
      '<div class="week__head">' +
        '<div>' +
          '<h2 class="card__title" id="week-title">' + icon('target') + '本周星图</h2>' +
          '<p class="card__hint">练一次，亮一颗星 · <span class="badge">' +
            (streak > 0 ? '连续 ' + streak + ' 周' : '从本周开始') + '</span></p>' +
        '</div>' +
        '<div class="week__score">' +
          '<p class="week__count" aria-label="本周 ' + count + ' 次，目标 ' + goal + ' 次">' +
            count + ' <span>/ ' + goal + ' 次</span></p>' +
          '<div class="progress" role="progressbar" aria-label="本周目标进度" aria-valuemin="0" aria-valuemax="' +
            goal + '" aria-valuenow="' + Math.min(count, goal) + '"><span style="width: ' + pct + '%"></span></div>' +
        '</div>' +
      '</div>' +
      '<ol class="week__stars" aria-label="本周训练 ' + model.trainedDays + ' 天，共 7 天">' + faces.join('') + '</ol>' +
      '<div class="week__foot">' +
        '<span class="week__art week__catcher' + (revealDate ? ' is-waiting' : '') + '" aria-hidden="true">' +
          SL.UI.art('dreamcatcher', { size: 'sm' }) +
          '<span class="week__wand-glow"></span>' +
        '</span>' +
        '<div class="week__foot-copy"><p class="week__foot-title">' + esc(footTitle) + '</p><p class="week__foot-sub">' + esc(footSub) + '</p></div>' +
      '</div>' +
      '<p class="sr-only" role="status" aria-live="polite" data-reveal-status></p>';

    SL.UI.hydrateArt(card);
    if (revealDate) scheduleReveal(card);
  }

  /* ---------- 3.5 捕星人挥棒 + 星光点亮 ---------- */
  function scheduleReveal(card) {
    const reveal = appState && appState.reveal;
    if (!reveal || reveal.played) return;
    const target = card.querySelector('[data-reveal-target]');
    if (!target) {
      reveal.played = true;
      return;
    }
    reveal.played = true;
    /* 先清标记：动画播到一半刷新也不会二次重播 */
    if (!reveal.preview && SL.Store && typeof SL.Store.clearReveal === 'function') {
      SL.Store.clearReveal();
    }
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduce) {
      catcherReady(card);
      window.setTimeout(function () {
        lightStar(target, card, reveal.date);
      }, 80);
      return;
    }
    card.classList.add('is-revealing');
    window.setTimeout(function () {
      playReveal(card, target, reveal.date);
    }, REVEAL_DELAY);
  }

  function playReveal(card, target, date) {
    if (!target || !document.documentElement.contains(target)) return;
    const catcher = card.querySelector('.week__catcher');
    const status = card.querySelector('[data-reveal-status]');
    const weekday = revealWeekday(date);
    if (status) {
      status.textContent = '捕星人挥起了星棒，星光正飞向' + (date === appState.today ? '今天' : '周' + weekday) + '的星星。';
    }
    if (!catcher) {
      lightStar(target, card, date);
      return;
    }

    catcher.classList.add('is-waving');
    const img = catcher.querySelector('img');
    const tip = wandTipOf(img || catcher);
    const face = target.querySelector('.week__face');
    const targetRect = (face || target).getBoundingClientRect();
    const targetPoint = {
      x: targetRect.left + targetRect.width / 2,
      y: targetRect.top + targetRect.height / 2,
    };

    const fx = document.createElement('div');
    fx.className = 'week__fx';
    fx.setAttribute('aria-hidden', 'true');
    document.body.appendChild(fx);

    const colors = ['#FFD98A', '#FFAE5E', '#FFF7E2'];
    for (let i = 0; i < 18; i += 1) spawnCharge(fx, tip, i, colors[i % colors.length]);
    for (let i = 0; i < 14; i += 1) spawnFlight(fx, tip, targetPoint, i, colors[i % colors.length]);

    window.setTimeout(function () {
      lightStar(target, card, date);
    }, REVEAL_LIGHT_AT);

    window.setTimeout(function () {
      catcher.classList.remove('is-waving');
      catcher.classList.remove('is-waiting');
      card.classList.remove('is-revealing');
      if (fx.parentNode) fx.parentNode.removeChild(fx);
    }, REVEAL_CLEAN_AT);
  }

  function catcherReady(card) {
    const catcher = card.querySelector('.week__catcher');
    if (catcher) catcher.classList.remove('is-waiting');
  }

  function wandTipOf(img) {
    let rect = img.getBoundingClientRect();
    if (rect.width < 20) {
      const holder = img.closest ? img.closest('.week__catcher') : null;
      const box = holder ? holder.getBoundingClientRect() : rect;
      return { x: box.left + 10, y: box.top + 24 };
    }
    /* dreamcatcher.png 里星棒尖端约在图片的 12% / 27% */
    return { x: rect.left + rect.width * 0.12, y: rect.top + rect.height * 0.27 };
  }

  function makeSpark(fx, x, y, size, color) {
    const spark = document.createElement('span');
    spark.className = 'week__spark';
    spark.innerHTML = SPARK_SVG;
    spark.style.left = x + 'px';
    spark.style.top = y + 'px';
    spark.style.width = size + 'px';
    spark.style.height = size + 'px';
    spark.style.color = color;
    fx.appendChild(spark);
    return spark;
  }

  function spawnCharge(fx, origin, index, color) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 10 + Math.random() * 26;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist - 4;
    const spark = makeSpark(fx, origin.x, origin.y, 7 + Math.random() * 7, color);
    spark.animate(
      [
        { transform: 'translate(-50%, -50%) translate3d(0, 0, 0) scale(.15)', opacity: 0 },
        {
          offset: 0.32,
          transform: 'translate(-50%, -50%) translate3d(' + dx * 0.45 + 'px,' + dy * 0.45 + 'px, 0) scale(1)',
          opacity: 1,
        },
        {
          transform: 'translate(-50%, -50%) translate3d(' + dx + 'px,' + dy + 'px, 0) scale(.2)',
          opacity: 0,
        },
      ],
      { duration: 520 + Math.random() * 260, delay: index * 34, easing: 'ease-out', fill: 'both' }
    );
  }

  function spawnFlight(fx, origin, target, index, color) {
    const control = {
      x: origin.x + (target.x - origin.x) * 0.65 + (Math.random() * 20 - 10),
      y: Math.min(origin.y, target.y) - 48 - Math.random() * 22,
    };
    const spark = makeSpark(fx, origin.x, origin.y, 9 + Math.random() * 8, color);
    const frames = [];
    const steps = 12;
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const swing = Math.sin(t * Math.PI * 2 + index) * 5 * (1 - t);
      const x = quadratic(origin.x, control.x, target.x, t) - origin.x + swing;
      const y = quadratic(origin.y, control.y, target.y, t) - origin.y;
      const base = t < 0.18 ? 0.2 + (t / 0.18) * 0.9 : 1.1 - (t - 0.18) * 0.35;
      const shimmer = 0.78 + Math.abs(Math.sin(t * Math.PI * 4 + index)) * 0.38;
      frames.push({
        offset: t,
        transform:
          'translate(-50%, -50%) translate3d(' + x + 'px,' + y + 'px, 0) scale(' + base * shimmer + ') rotate(' +
          t * 220 + 'deg)',
        opacity: t === 0 ? 0 : t > 0.82 ? Math.max(0, (1 - t) / 0.18) : 1,
      });
    }
    spark.animate(frames, {
      duration: 680 + Math.random() * 150,
      delay: 70 + index * 48,
      easing: 'linear',
      fill: 'both',
    });
  }

  function quadratic(a, b, c, t) {
    const u = 1 - t;
    return u * u * a + 2 * u * t * b + t * t * c;
  }

  function lightStar(target, card, date) {
    if (!target || !document.documentElement.contains(target)) return;
    const face = target.querySelector('.week__face');
    const tone = target.getAttribute('data-tone') || TONES[0];
    if (face) {
      face.innerHTML = SL.UI.starFace('done', { tone: tone }) + '<span class="week__burst" aria-hidden="true"></span>';
    }
    target.classList.add('is-lit');
    target.classList.remove('is-reveal-target');
    target.removeAttribute('data-reveal-target');
    const weekday = revealWeekday(date);
    target.setAttribute('aria-label', '周' + weekday + '，已练');
    const status = card.querySelector('[data-reveal-status]');
    if (status) {
      status.textContent =
        '捕星人挥了挥星棒，' + (date === appState.today ? '今天' : '周' + weekday) + '的星星亮了。';
    }
  }

  /* ---------- 4. 四个数字 ---------- */
  function statCard(options) {
    return '<article class="card stat" aria-label="' + esc(options.aria) + '">' +
      '<p class="stat__label">' + icon(options.icon) + esc(options.label) + '</p>' +
      '<p class="stat__value">' + esc(options.value) +
        (options.unit ? '<span class="stat__unit">' + esc(options.unit) + '</span>' : '') + '</p>' +
      '<p class="stat__meta">' + esc(options.meta) + '</p>' +
    '</article>';
  }

  function renderStats(model) {
    const host = q('stats');
    if (!host) return;

    const count = model.weekSessions.length;
    const goal = model.goal;
    const gap = goal - count;
    const gapText = gap > 0 ? '还差 ' + gap + ' 次' : (gap === 0 ? '刚好达标' : '超出 ' + -gap + ' 次');
    const avg = model.avgPerf;

    host.innerHTML = [
      statCard({
        label: '本周训练',
        icon: 'list',
        value: SL.UI.fmt.int(count),
        unit: '次',
        meta: '目标 ' + goal + ' 次 · ' + gapText,
        aria: '本周训练，' + count + ' 次，目标 ' + goal + ' 次，' + gapText,
      }),
      statCard({
        label: '本周时长',
        icon: 'clock',
        value: SL.UI.fmt.int(model.weekMinutes),
        unit: '分钟',
        meta: '目标 ' + model.goalMinutes + ' 分钟',
        aria: '本周时长，' + model.weekMinutes + ' 分钟，目标 ' + model.goalMinutes + ' 分钟',
      }),
      statCard({
        label: '连续训练',
        icon: 'flame',
        value: SL.UI.fmt.int(model.streakWeeks),
        unit: '周',
        meta: '每周至少练一次',
        aria: '连续训练，' + model.streakWeeks + ' 周',
      }),
      statCard({
        label: '平均表现',
        icon: 'star',
        value: avg === null ? '—' : String(avg),
        unit: avg === null ? '' : '星',
        meta: avg === null ? '近 30 天 · 暂无评分' : '近 30 天 · ' + model.ratedCount + ' 次评分',
        aria: '近 30 天平均表现，' + (avg === null ? '暂无评分' : avg + ' 星'),
      }),
    ].join('');
  }

  /* ---------- 5. 训练日历 ---------- */
  function activeDaysIn(month, days) {
    return days.filter(function (day) {
      return day.date.slice(0, 7) === month;
    }).length;
  }

  function renderCalendar(model) {
    const host = q('calendar');
    if (!host || !SL.Charts || typeof SL.Charts.calendar !== 'function') return;

    if (appState.calendar) {
      appState.calendar.destroy();
      appState.calendar = null;
    }

    const active = activeDaysIn(appState.month, model.calendarDays);
    const label = monthLabel(appState.month);
    const navLabel = q('cal-month');
    if (navLabel) navLabel.textContent = label;
    const summary = q('cal-summary');
    if (summary) summary.innerHTML = active ? '有 <b>' + active + '</b> 天训练' : '这个月还没有记录';

    hideCalendarPopover();

    appState.calendar = SL.Charts.calendar(host, {
      month: appState.month,
      today: model.today,
      days: model.calendarDays,
      href: function (date) {
        return 'day.html?date=' + date;
      },
      aria: '训练日历，' + label + '，有 ' + active + ' 天记录',
    });
  }

  /* ---------- 5.1 日历：悬停 / 点按的当天小卡 ---------- */
  let calPopTimer = 0;

  function touchMode() {
    return !!(window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches);
  }

  function calendarDayOf(date) {
    const days = appState && appState.model && appState.model.calendarDays;
    if (!Array.isArray(days)) return null;
    return days.find(function (day) { return day.date === date; }) || null;
  }

  function popoverHtml(day, isTouch) {
    const parsed = SL.Stats.parseYmd(day.date);
    const weekday = parsed ? WEEK_CN[parsed.getDay()] : '';
    const dateText = parsed
      ? (parsed.getMonth() + 1) + ' 月 ' + parsed.getDate() + ' 日 · 周' + weekday
      : day.date;
    const items = Array.isArray(day.items) ? day.items : [];
    const total = items.reduce(function (sum, item) { return sum + (Number(item.durationMin) || 0); }, 0);
    const totalText = total > 0 ? SL.UI.fmt.dur(total) : '时长未填';
    const rows = items.length
      ? items.map(function (item) {
          const src = SL.CATALOG && SL.CATALOG.artSrc ? SL.CATALOG.artSrc[item.art] : '';
          return '<li class="cal-pop__row">' +
            (src
              ? '<img class="cal-pop__art" src="' + esc(src) + '" width="30" height="30" alt="" loading="lazy" decoding="async">'
              : '<span class="cal-pop__dot" style="--dot:' + esc(item.color) + '" aria-hidden="true"></span>') +
            '<span class="cal-pop__label">' + esc(item.label) + '</span>' +
            '<span class="cal-pop__dur">' + (item.durationMin > 0 ? esc(SL.UI.fmt.dur(item.durationMin)) : '—') + '</span>' +
          '</li>';
        }).join('')
      : '<li class="cal-pop__empty">这天还没有记录</li>';
    return '<div class="cal-pop__head">' +
        '<div><p class="cal-pop__date">' + esc(dateText) + '</p>' +
        '<p class="cal-pop__total">当日共 ' + esc(totalText) + '</p></div>' +
        (isTouch
          ? '<a class="cal-pop__more" href="day.html?date=' + encodeURIComponent(day.date) + '">查看详情</a>'
          : '') +
      '</div>' +
      '<ul class="cal-pop__list">' + rows + '</ul>';
  }

  function positionCalPopover(anchor) {
    const pop = q('cal-popover');
    if (!pop || !anchor || pop.hidden) return;
    const rect = anchor.getBoundingClientRect();
    const gap = 8;
    const width = pop.offsetWidth || 280;
    const height = pop.offsetHeight || 180;
    const viewW = window.innerWidth || 0;
    const viewH = window.innerHeight || 0;
    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(8, Math.min(left, viewW - width - 8));
    let top = rect.bottom + gap;
    if (top + height > viewH - 8) top = Math.max(8, rect.top - height - gap);
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
  }

  function showCalendarPopover(date, anchor) {
    const pop = q('cal-popover');
    const day = calendarDayOf(date);
    if (!pop || !day) return;
    window.clearTimeout(calPopTimer);
    const isTouch = touchMode();
    pop.innerHTML = popoverHtml(day, isTouch);
    pop.hidden = false;
    pop.classList.toggle('is-sheet', isTouch);
    if (isTouch) {
      pop.removeAttribute('style');
    } else {
      positionCalPopover(anchor);
    }
    pop.setAttribute('data-date', date);
  }

  function hideCalendarPopover() {
    const pop = q('cal-popover');
    if (!pop) return;
    pop.hidden = true;
    pop.classList.remove('is-sheet');
    pop.removeAttribute('data-date');
  }

  function bindCalendarPopover() {
    const host = q('calendar');
    const pop = q('cal-popover');
    if (!host || !pop) return;
    let lastDate = '';

    host.addEventListener('mouseover', function (event) {
      if (touchMode()) return;
      const cell = event.target.closest ? event.target.closest('.cal__day[data-date]') : null;
      if (!cell || !host.contains(cell)) return;
      if (pop.contains(event.relatedTarget)) return;
      const date = cell.getAttribute('data-date');
      if (!date) return;
      lastDate = date;
      showCalendarPopover(date, cell);
    });

    host.addEventListener('mouseout', function (event) {
      if (touchMode()) return;
      const cell = event.target.closest ? event.target.closest('.cal__day[data-date]') : null;
      if (!cell) return;
      if (event.relatedTarget && (cell.contains(event.relatedTarget) || pop.contains(event.relatedTarget))) return;
      window.clearTimeout(calPopTimer);
      calPopTimer = window.setTimeout(hideCalendarPopover, 90);
    });

    pop.addEventListener('pointerenter', function () {
      window.clearTimeout(calPopTimer);
    });
    pop.addEventListener('pointerleave', function () {
      if (!touchMode()) hideCalendarPopover();
    });

    host.addEventListener('focusin', function (event) {
      if (touchMode()) return;
      const cell = event.target.closest ? event.target.closest('.cal__day[data-date]') : null;
      if (cell) showCalendarPopover(cell.getAttribute('data-date'), cell);
    });

    host.addEventListener('focusout', function () {
      if (!touchMode()) window.setTimeout(hideCalendarPopover, 90);
    });

    host.addEventListener('click', function (event) {
      if (!touchMode()) return;
      const more = event.target.closest ? event.target.closest('.cal-pop__more') : null;
      if (more) return;
      const cell = event.target.closest ? event.target.closest('.cal__day[data-date]') : null;
      if (!cell) return;
      const date = cell.getAttribute('data-date');
      if (!calendarDayOf(date)) {
        hideCalendarPopover();
        return;
      }
      if (pop.hidden || pop.getAttribute('data-date') !== date) {
        event.preventDefault();
        showCalendarPopover(date, cell);
      } else {
        event.preventDefault();
        hideCalendarPopover();
      }
    });

    document.addEventListener('pointerdown', function (event) {
      if (!touchMode() || pop.hidden) return;
      if (pop.contains(event.target)) return;
      if (event.target.closest && event.target.closest('.cal__day[data-date]')) return;
      hideCalendarPopover();
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') hideCalendarPopover();
    });

    window.addEventListener('scroll', function () {
      if (!touchMode() && !pop.hidden) hideCalendarPopover();
    }, true);
  }

  function shiftMonth(delta) {
    const d = SL.Stats.parseYmd(appState.month + '-01');
    if (!d) return;
    const next = new Date(d.getFullYear(), d.getMonth() + delta, 1);
    appState.month = SL.Stats.ymd(next);
    if (appState.model) renderCalendar(appState.model);
  }

  /* ---------- 6. 力量部位 ---------- */
  function renderParts(model) {
    const host = q('parts-body');
    if (!host) return;

    const byPart = SL.Stats.byPart(model.range30Sessions);
    const rows = PART_ORDER.map(function (part) {
      const entry = byPart[part] || { sessions: 0 };
      return {
        part: part,
        label: partLabel(part),
        count: entry.sessions,
        last: SL.Stats.lastTrainedOf(part, model.sessions, { today: model.today }),
      };
    });

    const max = Math.max.apply(null, rows.map(function (row) { return row.count; }).concat([1]));
    const total = rows.reduce(function (sum, row) { return sum + row.count; }, 0);

    const list = rows.map(function (row) {
      const pct = row.count ? Math.max(4, (row.count / max) * 100) : 0;
      let lastText = '还没练过';
      if (row.last === 0) lastText = '今天练过';
      else if (row.last === 1) lastText = '昨天练过';
      else if (row.last != null) lastText = row.last + ' 天前';
      const meta = row.count
        ? '<b>' + row.count + '</b> 次 · ' + esc(lastText)
        : (row.last != null ? '0 次 · ' + esc(lastText) : '还没练过');
      const ariaLast = row.count || row.last != null ? lastText : '还没练过';
      return '<li class="part">' +
        '<span class="part__name">' + esc(row.label) + '</span>' +
        '<span class="part__track" role="img" aria-label="' + esc(row.label + '，近 30 天 ' + row.count + ' 次，' + ariaLast) + '">' +
          '<span class="part__fill" style="width: ' + pct + '%"></span>' +
        '</span>' +
        '<span class="part__meta">' + meta + '</span>' +
      '</li>';
    }).join('');

    host.innerHTML = '<ul class="parts">' + list + '</ul>' +
      (total ? '' : '<p class="parts__note">近 30 天还没有力量记录，记一次就会亮起来。</p>');
  }

  /* ---------- 7. 运动频次方块 ---------- */
  function periodStart(period, today) {
    return period === 'year' ? today.slice(0, 4) + '-01-01' : today.slice(0, 7) + '-01';
  }

  function frequencyData(model) {
    const from = periodStart(appState.period, model.today);
    const periodSessions = model.sessions.filter(function (session) {
      return session.date >= from && session.date <= model.today;
    });
    const byType = SL.Stats.byType(periodSessions);
    const allTime = SL.Stats.byType(model.sessions);
    const data = [];

    const order = SL.CATALOG && SL.CATALOG.types
      ? SL.CATALOG.types().filter(function (type) { return type !== 'custom'; })
      : BUILTIN_ORDER;
    order.forEach(function (type) {
      const def = typeInfo(type);
      const entry = byType[type] || { sessions: 0, minutes: 0 };
      data.push({
        key: type,
        type: type,
        label: def.label,
        count: entry.sessions,
        minutes: entry.minutes,
        href: safeHref(def.href),
        color: def.color,
        art: def.logo || def.art,
        icon: def.icon,
        order: data.length,
      });
    });

    const seen = Object.create(null);
    (appState.customTypes || []).forEach(function (type) {
      if (type.archived) return;
      const key = 'custom:' + type.id;
      const entry = byType[key] || { sessions: 0, minutes: 0 };
      seen[key] = true;
      data.push({
        key: key,
        type: 'custom',
        label: type.name || '自定义',
        count: entry.sessions,
        minutes: entry.minutes,
        href: safeHref('sport.html?type=custom&id=' + encodeURIComponent(type.id)),
        color: safeColor(type.color, 'var(--c-custom)'),
        art: 'ui-custom',
        icon: iconName(type.icon, 'star'),
        order: data.length,
      });
    });

    const unknown = byType['custom:unknown'];
    if (unknown && unknown.sessions) {
      data.push({
        key: 'custom:unknown',
        type: 'custom',
        label: '自定义',
        count: unknown.sessions,
        minutes: unknown.minutes,
        href: safeHref('sport.html?type=custom'),
        color: 'var(--c-custom)',
        art: '',
        icon: 'star',
        order: data.length,
      });
    }

    /* 运动库按当前区间的运动次数排序；次数相同看历史总次数，再按原有顺序兜底。
       这样新运动第一次记录后会自动往前排，久不练的慢慢沉到底部。 */
    data.sort(function (a, b) {
      const countDiff = (b.count || 0) - (a.count || 0);
      if (countDiff) return countDiff;
      const aAll = allTime[a.key] || { sessions: 0 };
      const bAll = allTime[b.key] || { sessions: 0 };
      const allDiff = (bAll.sessions || 0) - (aAll.sessions || 0);
      if (allDiff) return allDiff;
      return (a.order || 0) - (b.order || 0);
    });

    return data;
  }

  function renderFrequency(model) {
    const host = q('freq-tiles');
    if (!host) return;

    if (appState.tiles) {
      appState.tiles.destroy();
      appState.tiles = null;
    }

    const periodLabel = appState.period === 'year' ? '今年' : '本月';
    const data = frequencyData(model);
    if (!data.length || !SL.Charts || typeof SL.Charts.tiles !== 'function') {
      host.innerHTML = emptyState({
        title: '这个区间还没有记录',
        desc: '换个月看看，或者记一次新的训练。',
        action: { label: '记录一次', href: 'log.html' },
        small: true,
      });
      return;
    }

    appState.tiles = SL.Charts.tiles(host, {
      data: data,
      periodLabel: periodLabel,
      aria: '运动频次，' + periodLabel + '，共 ' + data.length + ' 种运动，点方块打开专属页',
    });
  }

  function syncPeriodButtons() {
    qa('[data-period]').forEach(function (button) {
      const on = button.getAttribute('data-period') === appState.period;
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* ---------- 8. 训练建议 ---------- */
  function renderTips(model) {
    const body = q('tips-body');
    const badge = q('tips-badge');
    if (!body) return;

    const enough = SL.Rules && SL.Rules.THRESHOLDS ? SL.Rules.THRESHOLDS.enoughSessions : 3;
    if (model.sessions.length < enough) {
      const needed = enough - model.sessions.length;
      body.innerHTML = emptyState({
        art: 'fortune',
        title: '数据还不够',
        desc: '再记 ' + needed + ' 次，就能看到你的训练建议。',
        action: { label: '记录一次', href: 'log.html' },
        small: true,
      });
      if (badge) badge.textContent = '还差 ' + needed + ' 次';
      return;
    }

    const cards = SL.Rules
      ? SL.Rules.build(Object.assign({}, appState.doc, { sessions: model.sessions }), {
        today: model.today,
        weekStartsOn: model.weekStartsOn,
      }).slice(0, SL.Rules.MAX_CARDS || 3)
      : [];

    if (!cards.length) {
      body.innerHTML = '<p class="tips__steady">最近没有需要提醒的，按自己的节奏练就好。</p>';
      if (badge) badge.textContent = '暂无提醒';
      return;
    }

    if (badge) badge.textContent = cards.length + ' 条';
    body.innerHTML = '<div class="tips">' + cards.map(function (card) {
      const level = ['warn', 'info', 'cheer'].indexOf(card.level) >= 0 ? card.level : 'info';
      const cta = card.cta && card.cta.label
        ? '<a class="tip__cta" href="' + esc(safeHref(card.cta.href)) + '">' + esc(card.cta.label) +
          ' <span aria-hidden="true">→</span></a>'
        : '';
      return '<article class="tip" data-level="' + level + '">' +
        '<span class="tip__icon" aria-hidden="true">' + icon(iconName(card.icon, 'sparkle')) + '</span>' +
        '<div class="tip__body">' +
          '<p class="tip__title">' + esc(card.title) + '</p>' +
          '<p class="tip__reason">' + esc(card.reason) + '</p>' +
          cta +
        '</div>' +
      '</article>';
    }).join('') + '</div>';
  }

  /* ---------- 9. 最近记录 ---------- */
  function recentTitle(session, info) {
    let title = info.label;
    const detail = session.detail;
    const parts = detail && Array.isArray(detail.parts) ? detail.parts : [];
    if (session.type === 'strength' && parts.length === 1) {
      title += ' · ' + partLabel(parts[0]);
    } else if (session.type === 'strength' && parts.length > 1) {
      title += ' · ' + parts.length + ' 个部位';
    }
    return title;
  }

  function renderRecent(model) {
    const host = q('recent-body');
    const badge = q('recent-badge');
    if (!host) return;

    const total = model.sessions.length;
    if (badge) badge.textContent = total ? '共 ' + total + ' 条' : '还没有记录';

    if (!total) {
      host.innerHTML = emptyState({
        art: 'gift',
        title: '星图还空着',
        desc: '第一颗星，从今天开始。',
        action: { label: '现在开始', href: 'log.html' },
        small: true,
      });
      return;
    }

    const rows = model.sessions.slice(0, 4).map(function (session) {
      const info = typeInfo(session.type, session.customTypeId);
      const minutes = Number(session.durationMin) > 0 ? Number(session.durationMin) : 0;
      const when = dateLabel(session.date, model.today) + (minutes ? ' · ' + SL.UI.fmt.dur(minutes) : '');
      const perf = Number(session.performance);
      const rated = isFinite(perf) && perf >= 1 && perf <= 5;
      const perfText = rated ? SL.UI.fmt.stars(perf) : '—';
      const perfLabel = rated ? '表现 ' + perf + ' 星' : '未评分';
      const artKey = session.art || (SL.CATALOG && SL.CATALOG.defaultArt
        ? SL.CATALOG.defaultArt(session.type, session.detail)
        : info.art);
      const mark = artKey && SL.UI && SL.UI.art
        ? SL.UI.art(artKey, { size: 'sm' })
        : icon(info.icon);
      return '<li><a class="recent__item" href="day.html?date=' + encodeURIComponent(session.date) + '">' +
        '<span class="recent__mark" style="--dot:' + safeColor(info.color, 'var(--c-custom)') + '" aria-hidden="true">' +
          mark + '</span>' +
        '<span class="recent__body">' +
          '<span class="recent__type">' + esc(recentTitle(session, info)) + '</span>' +
          '<span class="recent__when">' + esc(when) + '</span>' +
        '</span>' +
        '<span class="recent__perf" data-empty="' + (rated ? 'false' : 'true') + '" aria-label="' + esc(perfLabel) + '">' +
          perfText + '</span>' +
      '</a></li>';
    }).join('');

    host.innerHTML = '<ul class="recent">' + rows + '</ul>';
  }

  /* ---------- 10. 示例数据提示 ---------- */
  function renderDemo() {
    const bar = q('demo-bar');
    if (!bar) return;
    const count = appState.demoCount;
    if (!count) {
      bar.hidden = true;
      bar.innerHTML = '';
      return;
    }
    bar.innerHTML = '<span><strong>示例数据</strong> · 这 ' + count + ' 条是演示记录，不是你的数据。</span>' +
      '<button class="demo-bar__clear" type="button" data-action="demo-clear">清空示例</button>';
    bar.hidden = false;
  }

  /* ---------- 11. 渲染总入口 ---------- */
  function renderAll() {
    const model = buildModel(appState);
    appState.model = model;
    renderWeek(model);
    renderStats(model);
    renderCalendar(model);
    renderParts(model);
    renderFrequency(model);
    renderTips(model);
    renderRecent(model);
    renderDemo();
    syncPeriodButtons();
    if (SL.WishUI) SL.WishUI.mount();
  }

  /* ---------- 12. 事件 ---------- */
  function closeDemoDialog() {
    const dialog = q('demo-clear-dialog');
    if (dialog && SL.UI && typeof SL.UI.closeDialog === 'function') SL.UI.closeDialog(dialog);
    else if (dialog) dialog.removeAttribute('open');
  }

  function goalSettings() {
    return appState && appState.settings ? appState.settings : {};
  }

  function fillGoalDialog() {
    const dialog = q('goal-dialog');
    if (!dialog) return;
    const form = dialog.querySelector('[data-goal-form]');
    if (!form) return;
    const settings = goalSettings();
    const count = form.querySelector('[data-goal-count]');
    const minutes = form.querySelector('[data-goal-minutes]');
    const weekStart = form.querySelector('[data-goal-week-start]');
    const autoWeather = form.querySelector('[data-goal-auto-weather]');
    if (count) count.value = settings.weeklyGoalCount != null ? settings.weeklyGoalCount : 4;
    if (minutes) minutes.value = settings.weeklyGoalMinutes != null ? settings.weeklyGoalMinutes : 180;
    if (weekStart) weekStart.value = settings.weekStartsOn === 0 ? '0' : '1';
    if (autoWeather) autoWeather.checked = settings.autoWeather !== false;
    const error = form.querySelector('[data-goal-error]');
    if (error) {
      error.textContent = '';
      error.hidden = true;
    }
  }

  function openGoalDialog() {
    const dialog = q('goal-dialog');
    if (!dialog) return;
    fillGoalDialog();
    if (SL.UI && typeof SL.UI.openDialog === 'function') SL.UI.openDialog(dialog);
    else dialog.setAttribute('open', '');
  }

  function closeGoalDialog() {
    const dialog = q('goal-dialog');
    if (!dialog) return;
    if (SL.UI && typeof SL.UI.closeDialog === 'function') SL.UI.closeDialog(dialog);
    else dialog.removeAttribute('open');
  }

  function saveGoalDialog(event) {
    event.preventDefault();
    const dialog = q('goal-dialog');
    const form = dialog.querySelector('[data-goal-form]');
    if (!form) return;
    const count = parseInt(form.querySelector('[data-goal-count]').value, 10);
    const minutes = parseInt(form.querySelector('[data-goal-minutes]').value, 10);
    const weekStart = form.querySelector('[data-goal-week-start]');
    const autoWeather = form.querySelector('[data-goal-auto-weather]');
    const weekStartsOn = weekStart && weekStart.value === '0' ? 0 : 1;
    const error = form.querySelector('[data-goal-error]');
    const fail = function (message) {
      if (error) {
        error.textContent = message;
        error.hidden = false;
      }
      return false;
    };
    if (!isFinite(count) || count < 1 || count > 14) return fail('每周次数要填 1–14 之间的整数。');
    if (!isFinite(minutes) || minutes < 0 || minutes > 10080) return fail('每周分钟要填 0–10080 之间的整数。');
    try {
      appState.settings = SL.Store.updateSettings({
        weeklyGoalCount: count,
        weeklyGoalMinutes: minutes,
        weekStartsOn: weekStartsOn,
        autoWeather: !autoWeather || autoWeather.checked,
      }) || appState.settings;
      appState.doc = SL.Store.read();
      appState.goal = count;
      appState.goalMinutes = minutes;
      appState.weekStartsOn = weekStartsOn;
    } catch (err) {
      return fail('保存失败：' + (err && err.message ? err.message : '存储不可用'));
    }
    closeGoalDialog();
    renderAll();
    if (SL.UI && typeof SL.UI.toast === 'function') SL.UI.toast('目标已保存');
    return true;
  }

  function bindEvents() {
    const goalForm = document.querySelector('[data-goal-form]');
    if (goalForm) goalForm.addEventListener('submit', saveGoalDialog);
    qa('[data-goal-open]').forEach(function (button) {
      button.addEventListener('click', function (event) {
        event.preventDefault();
        openGoalDialog();
      });
    });
    qa('[data-goal-close]').forEach(function (button) {
      button.addEventListener('click', function (event) {
        event.preventDefault();
        closeGoalDialog();
      });
    });

    const prev = q('cal-prev');
    const next = q('cal-next');
    if (prev) prev.addEventListener('click', function () { shiftMonth(-1); });
    if (next) next.addEventListener('click', function () { shiftMonth(1); });

    qa('[data-period]').forEach(function (button) {
      button.addEventListener('click', function () {
        const period = button.getAttribute('data-period') === 'year' ? 'year' : 'month';
        if (period === appState.period) return;
        appState.period = period;
        syncPeriodButtons();
        if (appState.model) renderFrequency(appState.model);
      });
    });

    document.addEventListener('click', function (event) {
      const trigger = event.target.closest ? event.target.closest('[data-action]') : null;
      if (!trigger) return;
      const action = trigger.getAttribute('data-action');
      if (action === 'demo-clear') {
        event.preventDefault();
        const dialog = q('demo-clear-dialog');
        if (dialog && SL.UI && typeof SL.UI.openDialog === 'function') SL.UI.openDialog(dialog);
      } else if (action === 'demo-clear-cancel') {
        event.preventDefault();
        closeDemoDialog();
      } else if (action === 'demo-clear-confirm') {
        event.preventDefault();
        if (!SL.Seed || typeof SL.Seed.clear !== 'function') {
          if (SL.UI && SL.UI.toast) SL.UI.toast('示例数据暂时清不了，请刷新重试', { tone: 'warn' });
          return;
        }
        try {
          SL.Seed.clear();
        } catch (err) {
          if (SL.UI && SL.UI.toast) SL.UI.toast('清空失败：' + (err && err.message ? err.message : '存储不可用'), { tone: 'danger' });
          return;
        }
        window.location.reload();
      }
    });
  }

  /* ---------- 13. 初始化 ---------- */
  function init() {
    if (appState) return appState;

    const params = new URLSearchParams(window.location.search);
    const emptyPreview = params.has('empty') && params.get('empty') !== '0';

    if (!emptyPreview && SL.Seed && typeof SL.Seed.ensure === 'function') {
      try {
        SL.Seed.ensure();
      } catch (err) {
        if (window.console) window.console.warn('[starlog] 示例数据灌入失败：', err);
      }
    }

    let raw;
    try {
      raw = SL.Store && typeof SL.Store.read === 'function' ? SL.Store.read() : SL.Store && SL.Store.defaults ? SL.Store.defaults() : null;
    } catch (err) {
      raw = null;
    }
    const parsed = parseDoc(raw);
    const doc = parsed.doc;
    const settings = parsed.settings;
    const today = SL.Stats.todayYmd();
    const weekStartsOn = settings.weekStartsOn === 0 ? 0 : 1;
    const weekStart = SL.Stats.weekStart(today, weekStartsOn);
    const weekEnd = SL.Stats.addDays(weekStart, 6);
    const goalValue = Math.round(Number(settings.weeklyGoalCount));
    const goal = isFinite(goalValue) && goalValue >= 1 && goalValue <= 7 ? goalValue : 4;
    const minutesValue = Math.round(Number(settings.weeklyGoalMinutes));
    const goalMinutes = isFinite(minutesValue) && minutesValue >= 0 ? minutesValue : 180;

    appState = {
      doc: doc,
      settings: settings,
      customs: parsed.customs,
      sessions: emptyPreview ? [] : parsed.sessions
        .filter(function (session) {
          return session && /^\d{4}-\d{2}-\d{2}$/.test(String(session.date || '')) && session.date <= today;
        })
        .sort(compareSessions),
      today: today,
      emptyPreview: emptyPreview,
      weekStartsOn: weekStartsOn,
      goal: goal,
      goalMinutes: goalMinutes,
      reveal: resolveReveal({
        params: params,
        today: today,
        weekStart: weekStart,
        weekEnd: weekEnd,
        emptyPreview: emptyPreview,
      }),
      month: today.slice(0, 7),
      period: 'month',
      demoCount: emptyPreview ? 0 : (SL.Seed && typeof SL.Seed.demoCount === 'function'
        ? SL.Seed.demoCount(doc)
        : parsed.sessions.filter(function (session) { return session.demo === true; }).length),
      model: null,
      calendar: null,
      tiles: null,
    };
    appState.customTypes = Array.isArray(doc.customTypes) ? doc.customTypes : [];

    bindEvents();
    bindCalendarPopover();
    renderAll();

    if (SL.Store && typeof SL.Store.onExternalChange === 'function') {
      SL.Store.onExternalChange(function () {
        if (!appState) return;
        try {
          const fresh = parseDoc(SL.Store.read());
          appState.doc = fresh.doc;
          appState.settings = fresh.settings;
          appState.customs = fresh.customs;
          appState.customTypes = Array.isArray(fresh.doc.customTypes) ? fresh.doc.customTypes : [];
          const nextGoal = Math.round(Number(fresh.settings.weeklyGoalCount));
          appState.goal = isFinite(nextGoal) && nextGoal >= 1 && nextGoal <= 7 ? nextGoal : 4;
          const nextMinutes = Math.round(Number(fresh.settings.weeklyGoalMinutes));
          appState.goalMinutes = isFinite(nextMinutes) && nextMinutes >= 0 ? nextMinutes : 180;
          appState.weekStartsOn = fresh.settings.weekStartsOn === 0 ? 0 : 1;
          appState.demoCount = appState.emptyPreview ? 0 : (SL.Seed && typeof SL.Seed.demoCount === 'function' ? SL.Seed.demoCount(fresh.doc) : 0);
          appState.sessions = appState.emptyPreview
            ? []
            : fresh.sessions
                .filter(function (session) {
                  return session && /^\d{4}-\d{2}-\d{2}$/.test(String(session.date || '')) && session.date <= appState.today;
                })
                .sort(compareSessions);
          const nextToday = SL.Stats.todayYmd();
          if (nextToday !== appState.today) {
            appState.today = nextToday;
            appState.month = nextToday.slice(0, 7);
          }
          /* 在别的标签页记完再切回来，也算「第一次看板」 */
          const nextWeekStart = SL.Stats.weekStart(appState.today, appState.weekStartsOn);
          const pendingReveal = resolveReveal({
            params: null,
            today: appState.today,
            weekStart: nextWeekStart,
            weekEnd: SL.Stats.addDays(nextWeekStart, 6),
            emptyPreview: appState.emptyPreview,
          });
          if (pendingReveal) appState.reveal = pendingReveal;
          renderAll();
          if (SL.UI) SL.UI.toast('另一个标签页更新了数据');
        } catch (err) {
          if (window.console) window.console.warn('[starlog] 看板刷新失败：', err);
        }
      });
    }

    return appState;
  }

  SL.Index = {
    version: VERSION,
    init: init,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
