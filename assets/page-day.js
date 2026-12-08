/* 星练 · 当天记录页（Day）
   负责：?date= 解析、前后天导航、当天汇总、完整明细、行内编辑和删除。
   数据都走 SL.Store；日期工具用 SL.UI，避免和看板各算一套。 */
(function () {
  'use strict';

  const TYPE_INFO = {
    strength: { label: '力量', icon: 'dumbbell', color: 'var(--c-strength)' },
    incline: { label: '爬坡', icon: 'mountain', color: 'var(--c-incline)' },
    swim: { label: '游泳', icon: 'wave', color: 'var(--c-swim)' },
    run: { label: '跑步', icon: 'footprint', color: 'var(--c-run)' },
    yoga: { label: '普拉提 · 瑜伽', icon: 'sparkle', color: 'var(--c-custom)' },
    custom: { label: '自定义运动', icon: 'sparkle', color: 'var(--c-custom)' },
  };

  const PART_LABELS = { chest: '胸部', back: '背部', legs: '臀腿', shoulder: '肩部', arms: '手臂', core: '核心' };
  const STROKE_LABELS = { freestyle: '自由泳', breaststroke: '蛙泳', backstroke: '仰泳', butterfly: '蝶泳', medley: '混合泳' };
  const YOGA_STYLE_LABELS = { mat: '垫上', machine: '器械' };
  const WEATHER_LABELS = { clear: '晴', partly: '多云', cloudy: '阴', overcast: '阴', rain: '雨', storm: '雷雨', snow: '雪', fog: '雾' };
  const WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];

  function q(sel, root) {
    return (root || document).querySelector(sel);
  }

  function qa(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function esc(value) {
    if (SL.UI && typeof SL.UI.esc === 'function') return SL.UI.esc(value);
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function icon(name) {
    return SL.UI && typeof SL.UI.icon === 'function' ? SL.UI.icon(name) : '';
  }

  function toast(message, tone) {
    if (SL.UI && typeof SL.UI.toast === 'function') SL.UI.toast(message, { tone: tone || 'ok', duration: 2600 });
  }

  function fmt() {
    return (SL.UI && SL.UI.fmt) || {};
  }

  function isNum(value) {
    return typeof value === 'number' && isFinite(value);
  }

  function finite(value) {
    if (isNum(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
      const n = Number(value);
      return isFinite(n) ? n : null;
    }
    return null;
  }

  function parseDate(value) {
    return SL.UI && SL.UI.parseYmd ? SL.UI.parseYmd(value) : null;
  }

  function addDays(dateStr, delta) {
    const d = parseDate(dateStr);
    if (!d) return dateStr;
    d.setDate(d.getDate() + delta);
    return SL.UI.ymd(d);
  }

  function todayYmd() {
    return SL.UI && SL.UI.todayYmd ? SL.UI.todayYmd() : '';
  }

  function dateHeading(dateStr, today) {
    const d = parseDate(dateStr);
    if (!d) return dateStr;
    const todayParts = parseDate(today);
    const thisYear = todayParts ? todayParts.getFullYear() : new Date().getFullYear();
    const full = d.getFullYear() !== thisYear ? d.getFullYear() + ' 年 ' : '';
    const text = full + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · 周' + WEEK_CN[d.getDay()];
    return dateStr === today ? '今天 · ' + text : text;
  }

  function typeInfo(session, doc) {
    if (session.type !== 'custom') {
      const sport = SL.CATALOG && SL.CATALOG.byId ? SL.CATALOG.byId(session.type) : null;
      if (sport) return { label: sport.label, icon: sport.icon, color: sport.color, art: sport.art };
      return TYPE_INFO[session.type] || TYPE_INFO.strength;
    }
    const source = doc || SL.Store.read();
    const custom = (source.customTypes || []).filter(function (type) {
      return type.id === session.customTypeId;
    })[0];
    if (!custom) return TYPE_INFO.custom;
    return {
      label: custom.name || TYPE_INFO.custom.label,
      icon: custom.icon || TYPE_INFO.custom.icon,
      color: custom.color || TYPE_INFO.custom.color,
      custom: custom,
    };
  }

  function activityValue(field, value) {
    if (value == null || value === '') return '';
    if (field.type === 'number') {
      const n = Number(value);
      if (!isFinite(n)) return '';
      return String(+(n.toFixed(2))) + (field.unit ? ' ' + field.unit : '');
    }
    return String(value);
  }

  function summaryChips(session) {
    const d = session.detail || {};
    const chips = [];
    if (isNum(session.durationMin)) chips.push(fmt().dur(session.durationMin));
    if (isNum(session.calories)) chips.push(fmt().kcal(session.calories));
    if (session.type === 'strength') {
      if (isNum(d.distance)) chips.push(fmt().km(d.distance));
      if (isNum(d.avgSpeed)) chips.push(fmt().num(d.avgSpeed, 1) + ' km/h');
    } else if (session.type === 'incline') {
      if (isNum(d.distance)) chips.push(fmt().km(d.distance));
      if (isNum(d.avgGrade)) chips.push(fmt().num(d.avgGrade, 1) + '%');
    } else if (session.type === 'swim') {
      if (isNum(d.distance)) chips.push(fmt().int(d.distance) + ' m');
      if (isNum(d.avgSwolf)) chips.push('SWOLF ' + fmt().int(d.avgSwolf));
    } else if (session.type === 'run') {
      if (isNum(d.distance)) chips.push(fmt().km(d.distance));
      if (isNum(d.avgSpeed) && SL.Stats && SL.Stats.paceOf) chips.push(fmt().pace(SL.Stats.paceOf(d.avgSpeed)));
    } else if (session.type === 'yoga') {
      if (d.style) chips.push(YOGA_STYLE_LABELS[d.style] || d.style);
    } else if (SL.CATALOG && typeof SL.CATALOG.fieldsFor === 'function') {
      SL.CATALOG.fieldsFor(session.type).forEach(function (field) {
        if (chips.length >= 3) return;
        const text = activityValue(field, d[field.key]);
        if (text) chips.push(text);
      });
    }
    return chips;
  }

  function row(label, value) {
    if (value == null || value === '') return null;
    return { label: label, value: String(value) };
  }

  function detailList(session, doc) {
    const d = session.detail || {};
    const info = typeInfo(session, doc);
    const rows = [];
    if (session.startTime) rows.push(row('开始', session.startTime));
    rows.push(row('时长', fmt().dur(session.durationMin)));
    if (session.type === 'strength') {
      if (Array.isArray(d.parts) && d.parts.length) {
        rows.push(row('部位', d.parts.map(function (part) { return PART_LABELS[part] || part; }).join(' · ')));
      }
      const volume = SL.Stats && typeof SL.Stats.volumeOf === 'function' ? SL.Stats.volumeOf(session) : 0;
      if (isNum(volume) && volume > 0) rows.push(row('总容量', fmt().kg(volume)));
    } else if (session.type === 'incline') {
      rows.push(row('距离', isNum(d.distance) ? fmt().km(d.distance) : '—'));
      rows.push(row('平均坡度', isNum(d.avgGrade) ? fmt().num(d.avgGrade, 1) + '%' : '—'));
      rows.push(row('平均速度', isNum(d.avgSpeed) ? fmt().num(d.avgSpeed, 1) + ' km/h' : '—'));
    } else if (session.type === 'swim') {
      rows.push(row('距离', isNum(d.distance) ? fmt().int(d.distance) + ' m' : '—'));
      rows.push(row('泳池', isNum(d.poolLength) ? fmt().int(d.poolLength) + ' m' : '—'));
      rows.push(row('SWOLF', isNum(d.avgSwolf) ? fmt().int(d.avgSwolf) : '—'));
      rows.push(row('泳姿', STROKE_LABELS[d.stroke] || d.stroke || '—'));
    } else if (session.type === 'run') {
      rows.push(row('距离', isNum(d.distance) ? fmt().km(d.distance) : '—'));
      rows.push(row('平均速度', isNum(d.avgSpeed) ? fmt().num(d.avgSpeed, 1) + ' km/h' : '—'));
      rows.push(row('配速', isNum(d.avgSpeed) && SL.Stats && SL.Stats.paceOf ? fmt().pace(SL.Stats.paceOf(d.avgSpeed)) : '—'));
    } else if (session.type === 'yoga') {
      rows.push(row('形式', YOGA_STYLE_LABELS[d.style] || d.style || '—'));
      if (d.course) rows.push(row('课程', d.course));
    } else if (SL.CATALOG && typeof SL.CATALOG.fieldsFor === 'function') {
      SL.CATALOG.fieldsFor(session.type).forEach(function (field) {
        const text = activityValue(field, d[field.key]);
        if (text) rows.push(row(field.label, text));
      });
    }
    if (session.type === 'custom' && info.custom) {
      const metrics = Array.isArray(info.custom.metrics) ? info.custom.metrics : [];
      const values = d.values && typeof d.values === 'object' ? d.values : {};
      metrics.forEach(function (metric) {
        const value = values[metric.id];
        if (value == null || value === '') return;
        let text = String(value);
        if (metric.type === 'number' && metric.unit) text = text + ' ' + metric.unit;
        rows.push(row(metric.name, text));
      });
    }
    if (session.location) rows.push(row('地点', session.location));
    if (isNum(session.mood) && SL.UI && SL.UI.moodEmoji) rows.push(row('心情', SL.UI.moodEmoji(session.mood)));
    if (isNum(session.calories)) rows.push(row('消耗', fmt().kcal(session.calories)));
    if (isNum(session.avgHr)) rows.push(row('平均心率', fmt().hr(session.avgHr)));
    if (isNum(session.maxHr)) rows.push(row('最大心率', fmt().hr(session.maxHr)));
    if (session.weather && session.weather.code) rows.push(row('天气', WEATHER_LABELS[session.weather.code] || session.weather.code));
    return rows.filter(Boolean);
  }

  function detailRows(session, doc) {
    return detailList(session, doc)
      .map(function (item) {
        return '<div class="day-detail__row"><dt>' + esc(item.label) + '</dt><dd>' + esc(item.value) + '</dd></div>';
      })
      .join('');
  }

  function exercisesHtml(session) {
    if (session.type !== 'strength') return '';
    const list = Array.isArray(session.detail && session.detail.exercises) ? session.detail.exercises : [];
    if (!list.length) return '';
    return (
      '<div class="day-exercises"><h3 class="day-record__subtitle">动作</h3>' +
      list
        .map(function (exercise) {
          const sets = Array.isArray(exercise.sets) ? exercise.sets : [];
          return (
            '<div class="day-exercise"><span class="day-exercise__name">' + esc(exercise.name || '未命名动作') + '</span>' +
            '<span class="day-exercise__sets">' +
            (sets.length
              ? sets
                  .map(function (set) {
                    const weight = finite(set.weight);
                    const reps = finite(set.reps);
                    return (weight && weight > 0 ? fmt().num(weight, 1) + ' kg' : '自重') + ' × ' + (reps ? fmt().int(reps) : '—');
                  })
                  .join(' · ')
              : '没有组数') +
            '</span></div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function editFormHtml(session, today) {
    const performance = Math.round(finite(session.performance) || 3);
    return (
      '<form class="day-edit" data-day-edit-form="' + esc(session.id) + '" novalidate>' +
      '<div class="day-edit__grid">' +
      '<label class="field"><span class="label">日期</span><input class="input" type="date" data-edit-date value="' + esc(session.date) + '" max="' + esc(today) + '" required></label>' +
      '<label class="field"><span class="label">时长（分钟）</span><input class="input" type="number" inputmode="numeric" min="1" max="1440" step="1" data-edit-duration value="' + esc(Math.round(finite(session.durationMin) || 45)) + '" required></label>' +
      '<label class="field"><span class="label">表现</span><select class="input" data-edit-performance>' +
      [1, 2, 3, 4, 5]
        .map(function (n) {
          return '<option value="' + n + '"' + (n === performance ? ' selected' : '') + '>' + n + ' 星</option>';
        })
        .join('') +
      '</select></label>' +
      '</div>' +
      '<label class="field mt-3"><span class="label">备注</span><textarea class="textarea" rows="2" maxlength="500" data-edit-note placeholder="今天的状态、感受或想记住的事">' + esc(session.note || '') + '</textarea></label>' +
      '<p class="field__error" data-edit-error role="alert" hidden></p>' +
      '<div class="day-edit__foot"><button class="btn btn--primary btn--sm" type="submit">保存修改</button><button class="btn btn--ghost btn--sm" type="button" data-day-edit-cancel>取消</button><span class="hint">动作和距离等明细保留不动；要改明细，去记录页打开。</span></div>' +
      '</form>'
    );
  }

  function photosHtml(session) {
    const ids = Array.isArray(session.photoIds) ? session.photoIds : [];
    if (!ids.length || !SL.Photos || typeof SL.Photos.get !== 'function') return '';
    const photos = ids.map(function (id, index) {
      const data = SL.Photos.get(id);
      if (!data) return '';
      return '<button class="day-photo" type="button" data-day-photo="' + esc(id) + '" aria-label="查看第 ' + (index + 1) + ' 张训练照片">' +
        '<img src="' + esc(data) + '" alt="训练照片 ' + (index + 1) + '" loading="lazy">' +
      '</button>';
    }).filter(Boolean);
    if (!photos.length) return '';
    return '<div class="day-photos">' + photos.join('') + '</div>';
  }

  function recordHtml(session, state) {
    const info = typeInfo(session);
    const chips = summaryChips(session);
    const editing = state.editingId === session.id;
    const editLink = 'log.html?id=' + encodeURIComponent(session.id) + '&ref=' + encodeURIComponent('day.html?date=' + session.date);
    const artKey = session.art || (SL.CATALOG && SL.CATALOG.defaultArt ? SL.CATALOG.defaultArt(session.type, session.detail) : info.art);
    const mark = artKey && SL.UI && typeof SL.UI.art === 'function'
      ? SL.UI.art(artKey, { size: 'sm' })
      : icon(info.icon);
    return (
      '<article class="card day-record' + (editing ? ' is-editing' : '') + '" data-day-record="' + esc(session.id) + '">' +
      '<div class="day-record__head">' +
      '<span class="day-record__mark" style="--type: ' + esc(info.color) + '">' + mark + '</span>' +
      '<div class="day-record__title"><h2>' + esc(info.label) + '</h2><p>' + esc([session.startTime || '', chips.join(' · ')].filter(Boolean).join(' · ')) + '</p></div>' +
      '<div class="day-record__actions">' +
      '<button class="btn btn--ghost btn--sm" type="button" data-day-edit="' + esc(session.id) + '">' + (editing ? '编辑中' : '编辑') + '</button>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-day-delete="' + esc(session.id) + '">删除</button>' +
      '</div></div>' +
      (editing ? editFormHtml(session, state.today) : '<div class="day-record__body">' +
        '<dl class="day-detail">' + detailRows(session) + '</dl>' +
        exercisesHtml(session) +
        photosHtml(session) +
        (session.note ? '<p class="day-note">' + esc(session.note) + '</p>' : '') +
        '<p class="day-record__foot"><span>表现 ' + esc(fmt().stars(session.performance)) + '</span><a class="text-btn" href="' + editLink + '">在记录页打开</a></p>' +
      '</div>') +
      '</article>'
    );
  }

  function buildModel(date, doc, today) {
    const sessions = ((doc && doc.sessions) || []).filter(function (session) {
      return session.date === date;
    }).sort(function (a, b) {
      return String(b.startTime || '').localeCompare(String(a.startTime || ''));
    });
    const totalMinutes = sessions.reduce(function (total, session) {
      return total + (finite(session.durationMin) || 0);
    }, 0);
    const totalCalories = sessions.reduce(function (total, session) {
      return total + (finite(session.calories) || 0);
    }, 0);
    return {
      date: date,
      today: today,
      sessions: sessions,
      count: sessions.length,
      minutes: totalMinutes,
      calories: totalCalories,
      empty: sessions.length === 0,
      heading: dateHeading(date, today),
    };
  }

  let pageState = null;

  function render() {
    const state = pageState;
    const model = buildModel(state.date, SL.Store.read(), state.today);
    const sessions = model.sessions;
    state.sessions = sessions;
    const totalMinutes = model.minutes;
    const totalCalories = model.calories;
    const title = q('[data-day-title]');
    const sub = q('[data-day-sub]');
    if (title) title.textContent = model.heading;
    if (sub) {
      sub.textContent = sessions.length
        ? '这一天练了 ' + sessions.length + ' 次，共 ' + fmt().dur(totalMinutes) + '。'
        : '这一天还没有记录；补一条，或看看前一天。';
    }
    const stats = q('[data-day-stats]');
    const records = q('[data-day-records]');
    const empty = q('[data-day-empty]');
    if (stats) stats.hidden = sessions.length === 0;
    if (records) records.hidden = sessions.length === 0;
    if (empty) empty.hidden = sessions.length !== 0;
    if (q('[data-day-count]')) q('[data-day-count]').textContent = sessions.length;
    if (q('[data-day-minutes]')) q('[data-day-minutes]').textContent = fmt().int(totalMinutes);
    if (q('[data-day-calories]')) q('[data-day-calories]').textContent = fmt().int(totalCalories);
    if (records && sessions.length) {
      records.innerHTML = sessions.map(function (session) {
        return recordHtml(session, state);
      }).join('');
    }
    const emptyTitle = q('[data-day-empty-title]');
    if (emptyTitle) emptyTitle.textContent = state.date === state.today ? '今天还没有记录' : '这一天还没有记录';
    const add = q('[data-day-add]');
    const addEmpty = q('[data-day-add-empty]');
    const logHref = 'log.html?date=' + encodeURIComponent(state.date) + '&ref=' + encodeURIComponent('day.html?date=' + state.date);
    if (add) add.href = logHref;
    if (addEmpty) addEmpty.href = logHref;

    const prev = q('[data-day-prev]');
    const next = q('[data-day-next]');
    if (prev) prev.href = 'day.html?date=' + addDays(state.date, -1);
    if (next) {
      next.href = 'day.html?date=' + addDays(state.date, 1);
      const disabled = state.date >= state.today;
      next.classList.toggle('is-disabled', disabled);
      if (disabled) next.setAttribute('aria-disabled', 'true');
      else next.removeAttribute('aria-disabled');
    }
    const todayBtn = q('[data-day-today]');
    if (todayBtn) todayBtn.hidden = state.date === state.today;
  }

  function setDate(dateStr, push) {
    if (!parseDate(dateStr)) return;
    pageState.date = dateStr;
    pageState.editingId = null;
    if (push !== false && window.history && window.history.pushState) {
      window.history.pushState({ date: dateStr }, '', 'day.html?date=' + dateStr);
    }
    render();
  }

  function openDelete(id, trigger) {
    const session = SL.Store.getSession(id);
    if (!session) return;
    pageState.deleteId = id;
    pageState.deleteTrigger = trigger || null;
    const dialog = q('#day-delete-dialog');
    const desc = q('[data-day-delete-desc]');
    if (desc) {
      const info = typeInfo(session);
      desc.textContent = info.label + ' · ' + (session.startTime || '未记时间') + ' · ' + fmt().dur(session.durationMin) + '。删除后不能恢复，当天的统计会马上更新。';
    }
    if (dialog && SL.UI && SL.UI.openDialog) SL.UI.openDialog(dialog);
  }

  function closeDelete() {
    const dialog = q('#day-delete-dialog');
    if (dialog && SL.UI && SL.UI.closeDialog) SL.UI.closeDialog(dialog);
    else if (dialog) dialog.close();
  }

  function renderManager() {
    render();
  }

  function bind() {
    document.addEventListener('click', function (event) {
      const target = event.target.closest ? event.target : null;
      if (!target) return;
      const photo = target.closest('[data-day-photo]');
      if (photo) {
        event.preventDefault();
        const data = SL.Photos && typeof SL.Photos.get === 'function' ? SL.Photos.get(photo.getAttribute('data-day-photo')) : null;
        const dialog = q('#photo-lightbox');
        const img = q('[data-photo-lightbox-img]', dialog);
        if (!data || !dialog || !img) {
          toast('这张照片找不到了，可能被清理过。');
          return;
        }
        img.src = data;
        if (SL.UI && SL.UI.openDialog) SL.UI.openDialog(dialog);
        return;
      }
      const edit = target.closest('[data-day-edit]');
      if (edit) {
        event.preventDefault();
        const id = edit.getAttribute('data-day-edit');
        pageState.editingId = pageState.editingId === id ? null : id;
        render();
        const form = q('[data-day-edit-form="' + id + '"]');
        if (form) {
          const dateInput = q('[data-edit-date]', form);
          if (dateInput) dateInput.focus();
        }
        return;
      }
      const cancel = target.closest('[data-day-edit-cancel]');
      if (cancel) {
        event.preventDefault();
        pageState.editingId = null;
        render();
        return;
      }
      const remove = target.closest('[data-day-delete]');
      if (remove) {
        event.preventDefault();
        openDelete(remove.getAttribute('data-day-delete'), remove);
        return;
      }
      const delCancel = target.closest('[data-day-delete-cancel]');
      if (delCancel) {
        event.preventDefault();
        closeDelete();
        return;
      }
      const delConfirm = target.closest('[data-day-delete-confirm]');
      if (delConfirm) {
        event.preventDefault();
        const id = pageState.deleteId;
        pageState.deleteTrigger = null;
        closeDelete();
        if (!id) return;
        const removedSession = SL.Store.getSession(id);
        SL.Store.removeSession(id);
        if (removedSession && SL.Photos && typeof SL.Photos.removeMany === 'function') {
          try { SL.Photos.removeMany(removedSession.photoIds || []); } catch (err) { /* 记录已删，照片清理失败不阻断 */ }
        }
        pageState.editingId = null;
        render();
        toast('记录已删除');
        return;
      }
      const today = target.closest('[data-day-today]');
      if (today) {
        event.preventDefault();
        setDate(pageState.today, true);
      }
    });

    const records = q('[data-day-records]');
    if (records) {
      records.addEventListener('submit', function (event) {
        const form = event.target.closest('[data-day-edit-form]');
        if (!form) return;
        event.preventDefault();
        const id = form.getAttribute('data-day-edit-form');
        const error = q('[data-edit-error]', form);
        const fail = function (message) {
          if (error) {
            error.textContent = message;
            error.hidden = false;
          }
        };
        const date = q('[data-edit-date]', form).value;
        const duration = parseInt(q('[data-edit-duration]', form).value, 10);
        const performance = parseInt(q('[data-edit-performance]', form).value, 10);
        const note = q('[data-edit-note]', form).value.trim().slice(0, 500);
        if (!parseDate(date)) return fail('日期不对，换一个试试。');
        if (date > pageState.today) return fail('不能把记录改到未来。');
        if (!isFinite(duration) || duration < 1 || duration > 1440) return fail('时长要填 1–1440 分钟。');
        if (!isFinite(performance) || performance < 1 || performance > 5) return fail('表现要在 1–5 星之间。');
        try {
          SL.Store.updateSession(id, { date: date, durationMin: duration, performance: performance, note: note });
        } catch (err) {
          return fail('保存失败：' + (err && err.message ? err.message : err));
        }
        pageState.editingId = null;
        render();
        toast('修改已保存');
      });
    }

    const lightbox = q('#photo-lightbox');
    if (lightbox) {
      const close = q('[data-photo-lightbox-close]', lightbox);
      if (close) {
        close.addEventListener('click', function () { SL.UI.closeDialog(lightbox); });
      }
      lightbox.addEventListener('click', function (event) {
        if (event.target === lightbox) SL.UI.closeDialog(lightbox);
      });
      lightbox.addEventListener('close', function () {
        const img = q('[data-photo-lightbox-img]', lightbox);
        if (img) img.removeAttribute('src');
      });
    }

    const dialog = q('#day-delete-dialog');
    if (dialog) {
      dialog.addEventListener('close', function () {
        const trigger = pageState.deleteTrigger;
        pageState.deleteId = null;
        pageState.deleteTrigger = null;
        if (trigger && document.body.contains(trigger)) trigger.focus();
      });
    }

    const prev = q('[data-day-prev]');
    const next = q('[data-day-next]');
    [prev, next].forEach(function (link) {
      if (!link) return;
      link.addEventListener('click', function (event) {
        if (link.getAttribute('aria-disabled') === 'true') {
          event.preventDefault();
          return;
        }
        event.preventDefault();
        const delta = link === prev ? -1 : 1;
        setDate(addDays(pageState.date, delta), true);
      });
    });

    window.addEventListener('popstate', function () {
      const params = new URLSearchParams(window.location.search);
      const raw = params.get('date');
      const date = parseDate(raw) ? raw : pageState.today;
      pageState.date = date;
      pageState.editingId = null;
      render();
    });
  }

  function init() {
    if (document.body.getAttribute('data-page') !== 'day') return;
    if (!SL.Store || !SL.UI) return;
    if (SL.Seed && typeof SL.Seed.ensure === 'function') {
      try { SL.Seed.ensure(); } catch (err) { /* 种子失败不影响读写已有数据 */ }
    }
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('date');
    const today = todayYmd();
    const initial = parseDate(raw) ? raw : today;
    pageState = {
      date: initial,
      today: today,
      sessions: [],
      editingId: null,
      deleteId: null,
      deleteTrigger: null,
    };
    if (raw && raw !== initial) toast('日期参数不对，先看今天');
    bind();
    render();
    if (SL.Store.onExternalChange) {
      SL.Store.onExternalChange(function () {
        if (!pageState) return;
        if (pageState.editingId) {
          if (SL.UI) SL.UI.toast('另一个标签页更新了数据；当前修改还保留着，保存前请核对');
          return;
        }
        render();
        if (SL.UI) SL.UI.toast('另一个标签页更新了数据');
      });
    }
    if (window.history && window.history.replaceState) {
      window.history.replaceState({ date: initial }, '', 'day.html?date=' + initial);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  SL.Day = {
    version: '0.1.0',
    init: init,
    render: render,
    buildModel: buildModel,
    detailRows: detailRows,
    detailList: detailList,
    summaryChips: summaryChips,
    dateHeading: dateHeading,
    addDays: addDays,
    typeInfo: typeInfo,
  };
})();
