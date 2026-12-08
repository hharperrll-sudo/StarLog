/* ==========================================================================
   星练 Starlog · 设置页
   负责：自定义运动类型的管理（新建 / 编辑 / 归档 / 删除）与指标编辑
   被谁用：settings.html
   说明：本阶段只做类型管理；训练目标、备份留在后续段落。指标 id 一旦创建
         就沿用原值，改名只改 name，避免历史 detail.values 找不到字段。
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});
  const COLORS = ['#EE8E78', '#86BE6F', '#5FBEDC', '#9E85E6', '#E887B0'];
  const ICONS = ['sparkle', 'star', 'bolt', 'heart', 'target', 'wave', 'dumbbell', 'mountain'];
  const TYPE_LABELS = { number: '数字', text: '文字', select: '单选' };
  const MAX_METRICS = 8;

  let metricSeq = 0;
  let editor = null;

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
    if (SL.UI && typeof SL.UI.toast === 'function') {
      SL.UI.toast(message, { tone: tone || 'ok', duration: 2600 });
    }
  }

  function newMetricId() {
    metricSeq += 1;
    return 'm_' + Date.now().toString(36) + '_' + metricSeq;
  }

  function blankMetric() {
    return { id: newMetricId(), name: '', unit: '', type: 'number', options: '' };
  }

  function splitOptions(raw) {
    const seen = {};
    return String(raw == null ? '' : raw)
      .split(/[\/,，、]/)
      .map(function (part) {
        return part.trim();
      })
      .filter(function (part) {
        if (!part || seen[part]) return false;
        seen[part] = true;
        return true;
      });
  }

  function typeLabel(type) {
    return TYPE_LABELS[type] || '数字';
  }

  function metricSummary(metric) {
    const name = String(metric.name || '未命名');
    const unit = metric.unit ? ' · ' + metric.unit : '';
    if (metric.type === 'select') {
      return name + unit + ' · ' + (metric.options || []).join(' / ');
    }
    return name + unit + ' · ' + typeLabel(metric.type);
  }

  function draftFromType(type) {
    return {
      id: type.id || '',
      name: type.name || '',
      color: COLORS.indexOf(type.color) >= 0 ? type.color : COLORS[0],
      icon: ICONS.indexOf(type.icon) >= 0 ? type.icon : 'sparkle',
      metrics: (type.metrics || []).map(function (metric) {
        return {
          id: metric.id,
          name: metric.name || '',
          unit: metric.unit || '',
          type: metric.type || 'number',
          options: (metric.options || []).join(' / '),
        };
      }),
    };
  }

  function blankDraft() {
    return { id: '', name: '', color: COLORS[0], icon: 'sparkle', metrics: [blankMetric()] };
  }

  function validateDraft(draft) {
    const d = draft || {};
    const name = String(d.name == null ? '' : d.name).trim();
    if (!name) return { ok: false, message: '给这个运动起个名字' };
    if (name.length > 20) return { ok: false, message: '名称最多 20 个字' };
    if (COLORS.indexOf(d.color) < 0) return { ok: false, message: '选一个预设颜色' };
    if (ICONS.indexOf(d.icon) < 0) return { ok: false, message: '选一个图标' };

    const metrics = Array.isArray(d.metrics) ? d.metrics : [];
    if (metrics.length < 1) return { ok: false, message: '至少加一个指标' };
    if (metrics.length > MAX_METRICS) return { ok: false, message: '指标最多 8 个' };

    const ids = {};
    for (let i = 0; i < metrics.length; i += 1) {
      const metric = metrics[i] || {};
      const label = '第 ' + (i + 1) + ' 个指标';
      const nameValue = String(metric.name == null ? '' : metric.name).trim();
      if (!nameValue) return { ok: false, message: label + '还没填名称' };
      if (nameValue.length > 10) return { ok: false, message: label + '名称最多 10 个字' };
      if (String(metric.unit || '').trim().length > 6) {
        return { ok: false, message: label + '单位最多 6 个字' };
      }
      if (['number', 'text', 'select'].indexOf(metric.type) < 0) {
        return { ok: false, message: label + '的类型不对' };
      }
      if (!metric.id) return { ok: false, message: label + '缺少 id，刷新后再试' };
      if (ids[metric.id]) return { ok: false, message: '有两个指标的 id 重复了' };
      ids[metric.id] = true;
      if (metric.type === 'select') {
        const options = splitOptions(metric.options);
        if (options.length < 2 || options.length > 8) {
          return { ok: false, message: label + '的选项要是 2–8 个，用 / 分开' };
        }
        if (options.some(function (option) { return option.length > 20; })) {
          return { ok: false, message: label + '的选项每个最多 20 个字' };
        }
      }
    }
    return { ok: true, message: '' };
  }

  function recordCount(typeId) {
    if (!SL.Store) return 0;
    return SL.Store.read().sessions.filter(function (session) {
      return session.type === 'custom' && session.customTypeId === typeId;
    }).length;
  }

  function renderManager() {
    const list = q('[data-ct-list]');
    const empty = q('[data-ct-empty]');
    const count = q('[data-ct-count]');
    if (!list || !empty) return;
    const types = SL.Store ? SL.Store.read().customTypes : [];
    if (count) count.textContent = types.length + ' 个';

    if (!types.length) {
      list.innerHTML = '';
      list.hidden = true;
      empty.hidden = false;
      return;
    }
    list.hidden = false;
    empty.hidden = true;
    list.innerHTML = types
      .map(function (type) {
        const used = recordCount(type.id);
        const metrics = (type.metrics || [])
          .map(function (metric) {
            return '<li class="ct-metric">' + esc(metricSummary(metric)) + '</li>';
          })
          .join('');
        return (
          '<article class="ct-item' + (type.archived ? ' is-archived' : '') + '" data-ct-item="' + esc(type.id) + '">' +
            '<div class="ct-item__top" style="--ct-color:' + esc(type.color) + '">' +
              '<span class="ct-item__icon" aria-hidden="true">' + icon(type.icon) + '</span>' +
              '<div class="ct-item__identity">' +
                '<h3 class="ct-item__name">' + esc(type.name) + '</h3>' +
                '<p class="ct-item__meta">' + metricsCount(type) + ' 个指标 · ' + used + ' 条记录' +
                  (type.archived ? ' · 已归档' : '') + '</p>' +
              '</div>' +
              (type.archived ? '<span class="badge">已归档</span>' : '') +
            '</div>' +
            '<ul class="ct-metric-list">' + metrics + '</ul>' +
            '<div class="ct-item__actions">' +
              '<button class="btn btn--ghost btn--sm" type="button" data-ct-edit>编辑</button>' +
              '<button class="btn btn--ghost btn--sm" type="button" data-ct-archive>' +
                (type.archived ? '恢复' : '归档') +
              '</button>' +
              '<button class="btn btn--ghost btn--sm ct-danger" type="button" data-ct-delete>删除</button>' +
            '</div>' +
          '</article>'
        );
      })
      .join('');
  }

  function metricsCount(type) {
    return Array.isArray(type.metrics) ? type.metrics.length : 0;
  }

  function setError(message) {
    const node = q('[data-ct-error]');
    if (!node) return;
    node.textContent = message || '';
    node.hidden = !message;
  }

  function setColor(color) {
    if (!editor) return;
    if (COLORS.indexOf(color) < 0) return;
    editor.color = color;
    qa('[data-ct-colors] [data-color]').forEach(function (button) {
      const on = button.getAttribute('data-color') === color;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function setIcon(name) {
    if (!editor) return;
    if (ICONS.indexOf(name) < 0) return;
    editor.icon = name;
    qa('[data-ct-icons] [data-icon-name]').forEach(function (button) {
      const on = button.getAttribute('data-icon-name') === name;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function metricRow(metric, index) {
    const optionsId = 'ct-options-' + index;
    return (
      '<div class="ct-metric-row' + (metric.type === 'select' ? ' is-select' : '') + '" data-metric-row data-metric-id="' + esc(metric.id) + '">' +
        '<span class="ct-metric-row__no">' + (index + 1) + '</span>' +
        '<label class="ct-metric-row__field">' +
          '<span class="sr-only">指标名</span>' +
          '<input class="input input--sm" type="text" data-metric-name maxlength="10" placeholder="指标名" value="' + esc(metric.name) + '">' +
        '</label>' +
        '<label class="ct-metric-row__field ct-metric-row__unit">' +
          '<span class="sr-only">单位</span>' +
          '<input class="input input--sm" type="text" data-metric-unit maxlength="6" placeholder="单位" value="' + esc(metric.unit) + '">' +
        '</label>' +
        '<label class="ct-metric-row__field ct-metric-row__type">' +
          '<span class="sr-only">类型</span>' +
          '<select class="input input--sm" data-metric-type>' +
            '<option value="number"' + (metric.type === 'number' ? ' selected' : '') + '>数字</option>' +
            '<option value="text"' + (metric.type === 'text' ? ' selected' : '') + '>文字</option>' +
            '<option value="select"' + (metric.type === 'select' ? ' selected' : '') + '>单选</option>' +
          '</select>' +
        '</label>' +
        '<label class="ct-metric-row__options" data-metric-options-wrap' + (metric.type === 'select' ? '' : ' hidden') + '>' +
          '<span class="sr-only">选项</span>' +
          '<input class="input input--sm" id="' + optionsId + '" type="text" data-metric-options placeholder="选项，用 / 分开：顺 / 一般 / 差" value="' + esc(metric.options) + '">' +
        '</label>' +
        '<button class="icon-btn ct-metric-row__remove" type="button" data-metric-remove aria-label="删除第 ' + (index + 1) + ' 个指标">' +
          icon('trash') +
        '</button>' +
      '</div>'
    );
  }

  function renderMetrics(metrics) {
    const wrap = q('[data-ct-metrics]');
    if (!wrap) return;
    wrap.innerHTML = (metrics || []).map(metricRow).join('');
    syncAddMetricButton();
  }

  function syncAddMetricButton() {
    const button = q('[data-ct-add-metric]');
    const rows = qa('[data-metric-row]');
    if (button) button.disabled = rows.length >= MAX_METRICS;
  }

  function readMetricRows() {
    return qa('[data-metric-row]').map(function (row) {
      return {
        id: row.getAttribute('data-metric-id') || '',
        name: (q('[data-metric-name]', row) || {}).value || '',
        unit: (q('[data-metric-unit]', row) || {}).value || '',
        type: (q('[data-metric-type]', row) || {}).value || 'number',
        options: (q('[data-metric-options]', row) || {}).value || '',
      };
    });
  }

  function removeMetric(button) {
    const row = button.closest ? button.closest('[data-metric-row]') : null;
    if (!row) return;
    const rows = qa('[data-metric-row]');
    if (rows.length <= 1) {
      setError('至少保留一个指标');
      return;
    }
    const id = row.getAttribute('data-metric-id');
    if (editor && editor.id && id) {
      const used = SL.Store && typeof SL.Store.metricUsage === 'function' ? SL.Store.metricUsage(editor.id, id) : 0;
      if (used > 0) {
        const metric = (editor.metrics || []).filter(function (item) { return item.id === id; })[0];
        setError('「' + ((metric && metric.name) || '这个指标') + '」已经有 ' + used + ' 条记录在用，不能删；可以改名或留着。');
        return;
      }
    }
    row.remove();
    syncAddMetricButton();
    setError('');
  }

  function openEditor(type) {
    const dialog = q('#ct-dialog');
    const form = q('#ct-form');
    if (!dialog || !form) return;
    editor = type ? draftFromType(type) : blankDraft();
    const idInput = q('[data-ct-id]', form);
    const nameInput = q('[data-ct-name]', form);
    const title = q('[data-ct-dialog-title]', form);
    if (idInput) idInput.value = editor.id;
    if (nameInput) nameInput.value = editor.name;
    if (title) title.textContent = editor.id ? '编辑运动类型' : '新建运动类型';

    const colors = q('[data-ct-colors]', form);
    if (colors) {
      colors.innerHTML = COLORS.map(function (color) {
        return (
          '<button class="ct-swatch" type="button" data-color="' + color + '" aria-label="颜色 ' + color + '"' +
            ' aria-pressed="' + (color === editor.color ? 'true' : 'false') + '"' +
            ' style="--ct-swatch:' + color + '"><span></span></button>'
        );
      }).join('');
    }
    const icons = q('[data-ct-icons]', form);
    if (icons) {
      icons.innerHTML = ICONS.map(function (name) {
        return (
          '<button class="ct-icon-choice" type="button" data-icon-name="' + name + '"' +
            ' aria-label="图标 ' + name + '" aria-pressed="' + (name === editor.icon ? 'true' : 'false') + '">' +
            icon(name) + '</button>'
        );
      }).join('');
    }
    renderMetrics(editor.metrics);
    setError('');
    if (SL.UI && SL.UI.openDialog) SL.UI.openDialog(dialog);
    if (nameInput && typeof nameInput.focus === 'function') {
      window.setTimeout(function () { nameInput.focus(); }, 30);
    }
  }

  function closeEditor() {
    const dialog = q('#ct-dialog');
    if (dialog && SL.UI && SL.UI.closeDialog) SL.UI.closeDialog(dialog);
    editor = null;
  }

  function saveEditor(event) {
    if (event) event.preventDefault();
    if (!editor) return;
    const form = q('#ct-form');
    if (!form) return;
    const metrics = readMetricRows();
    const draft = {
      id: editor.id,
      name: (q('[data-ct-name]', form) || {}).value || '',
      color: editor.color,
      icon: editor.icon,
      metrics: metrics,
    };
    const check = validateDraft(draft);
    if (!check.ok) {
      setError(check.message);
      return;
    }

    if (editor.id) {
      const existing = SL.Store.getCustomType(editor.id);
      if (!existing) {
        setError('这个类型不在了，关掉后刷新再试');
        return;
      }
      const removed = (existing.metrics || []).filter(function (metric) {
        return !metrics.some(function (next) { return next.id === metric.id; });
      });
      for (let i = 0; i < removed.length; i += 1) {
        const used = SL.Store.metricUsage(editor.id, removed[i].id);
        if (used > 0) {
          setError('「' + removed[i].name + '」已经有 ' + used + ' 条记录在用，不能删；可以改名或留着。');
          return;
        }
      }
      SL.Store.updateCustomType(editor.id, {
        name: draft.name,
        color: draft.color,
        icon: draft.icon,
        metrics: metrics,
      });
      toast('类型已更新');
    } else {
      SL.Store.addCustomType({
        name: draft.name,
        color: draft.color,
        icon: draft.icon,
        metrics: metrics,
      });
      toast('类型已创建');
    }
    closeEditor();
    renderManager();
  }

  function bindManager() {
    const manager = q('#ct-manager');
    if (!manager) return;
    manager.addEventListener('click', function (event) {
      const edit = event.target.closest ? event.target.closest('[data-ct-edit]') : null;
      if (edit) {
        const card = edit.closest('[data-ct-item]');
        const type = card && SL.Store.getCustomType(card.getAttribute('data-ct-item'));
        if (type) openEditor(type);
        return;
      }
      const archive = event.target.closest ? event.target.closest('[data-ct-archive]') : null;
      if (archive) {
        const card = archive.closest('[data-ct-item]');
        const type = card && SL.Store.getCustomType(card.getAttribute('data-ct-item'));
        if (type) {
          SL.Store.archiveCustomType(type.id, !type.archived);
          toast(type.archived ? '已恢复' : '已归档；记录页不再出现，但历史还在');
          renderManager();
        }
        return;
      }
      const remove = event.target.closest ? event.target.closest('[data-ct-delete]') : null;
      if (remove) {
        const card = remove.closest('[data-ct-item]');
        const type = card && SL.Store.getCustomType(card.getAttribute('data-ct-item'));
        if (type) {
          const result = SL.Store.removeCustomType(type.id);
          if (!result.ok) {
            toast(result.reason, 'danger');
            return;
          }
          toast('类型已删除');
          renderManager();
        }
      }
    });
  }

  function bindDialog() {
    const dialog = q('#ct-dialog');
    const form = q('#ct-form');
    if (!dialog || !form) return;

    document.addEventListener('click', function (event) {
      const add = event.target.closest ? event.target.closest('[data-ct-add]') : null;
      if (add) {
        event.preventDefault();
        openEditor(null);
        return;
      }
      const close = event.target.closest ? event.target.closest('[data-ct-close]') : null;
      if (close) {
        event.preventDefault();
        closeEditor();
      }
    });

    document.addEventListener('click', function (event) {
      const color = event.target.closest ? event.target.closest('[data-ct-colors] [data-color]') : null;
      if (color) {
        setColor(color.getAttribute('data-color'));
        return;
      }
      const iconButton = event.target.closest ? event.target.closest('[data-ct-icons] [data-icon-name]') : null;
      if (iconButton) {
        setIcon(iconButton.getAttribute('data-icon-name'));
        return;
      }
      const removeMetricButton = event.target.closest ? event.target.closest('[data-metric-remove]') : null;
      if (removeMetricButton) {
        event.preventDefault();
        removeMetric(removeMetricButton);
      }
    });

    q('[data-ct-add-metric]').addEventListener('click', function () {
      if (qa('[data-metric-row]').length >= MAX_METRICS) {
        setError('指标最多 8 个');
        return;
      }
      const metric = blankMetric();
      if (editor) editor.metrics.push(metric);
      const wrap = q('[data-ct-metrics]');
      if (wrap) wrap.insertAdjacentHTML('beforeend', metricRow(metric, qa('[data-metric-row]').length));
      syncAddMetricButton();
      setError('');
      const rows = qa('[data-metric-row]');
      const last = rows[rows.length - 1];
      const input = last && q('[data-metric-name]', last);
      if (input) input.focus();
    });

    form.addEventListener('change', function (event) {
      const type = event.target.closest ? event.target.closest('[data-metric-type]') : null;
      if (!type) return;
      const row = type.closest('[data-metric-row]');
      const options = row && q('[data-metric-options-wrap]', row);
      if (options) options.hidden = type.value !== 'select';
      row.classList.toggle('is-select', type.value === 'select');
    });

    form.addEventListener('submit', saveEditor);

    dialog.addEventListener('close', function () {
      setError('');
      editor = null;
    });
  }

  /* ---------- 训练目标 / 备份 / 清空（Phase 17） ---------- */
  let pendingImport = null;

  function settingsOf() {
    const doc = SL.Store ? SL.Store.read() : null;
    return doc && doc.settings ? doc.settings : {};
  }

  function formatWhen(iso) {
    const d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) return '';
    const pad = function (n) {
      return n < 10 ? '0' + n : String(n);
    };
    return d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function daysSince(iso) {
    const t = iso ? new Date(iso).getTime() : NaN;
    if (!isFinite(t)) return null;
    return Math.floor((Date.now() - t) / 86400000);
  }

  function renderGoals() {
    const count = q('[data-goal-count]');
    const minutes = q('[data-goal-minutes]');
    const hint = q('[data-goals-hint]');
    const badge = q('[data-goals-badge]');
    const weekStart = q('[data-goal-week-start]');
    const autoWeather = q('[data-goal-auto-weather]');
    if (!count || !minutes) return;
    const settings = settingsOf();
    if (document.activeElement !== count) count.value = settings.weeklyGoalCount != null ? settings.weeklyGoalCount : 4;
    if (document.activeElement !== minutes) minutes.value = settings.weeklyGoalMinutes != null ? settings.weeklyGoalMinutes : 180;
    if (weekStart && document.activeElement !== weekStart) weekStart.value = settings.weekStartsOn === 0 ? '0' : '1';
    if (autoWeather && document.activeElement !== autoWeather) autoWeather.checked = settings.autoWeather !== false;
    if (hint) {
      hint.textContent = '本周目标：' + (settings.weeklyGoalCount || 4) + ' 次 · ' + (settings.weeklyGoalMinutes || 0) + ' 分钟';
    }
    if (badge) badge.textContent = '每周 ' + (settings.weeklyGoalCount || 4) + ' 次';
  }

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value < 1024) return value + ' B';
    if (value < 1024 * 1024) return (value / 1024).toFixed(0) + ' KB';
    return (value / 1024 / 1024).toFixed(1) + ' MB';
  }

  function photoStats() {
    try {
      return SL.Photos && SL.Photos.stats ? SL.Photos.stats() : { count: 0, bytes: 0 };
    } catch (err) {
      return { count: 0, bytes: 0 };
    }
  }

  function renderBackup() {
    const doc = SL.Store ? SL.Store.read() : { sessions: [], settings: {} };
    const sessions = doc.sessions || [];
    const photos = photoStats();
    const demos = sessions.filter(function (session) {
      return session.demo;
    }).length;
    const status = q('[data-backup-status]');
    const reminder = q('[data-backup-reminder]');
    const count = q('[data-backup-count]');
    const demo = q('[data-demo-count]');
    const demoBtn = q('[data-backup-demo]');
    const badge = q('[data-backup-badge]');
    const last = doc.settings ? doc.settings.lastBackupAt : null;
    const days = daysSince(last);
    if (status) {
      status.textContent = last ? '上次备份：' + formatWhen(last) + (days != null ? '（' + (days === 0 ? '今天' : days + ' 天前') + '）' : '') : '还没有备份过。';
    }
    if (badge) badge.textContent = last ? '已备份' : '待备份';
    if (count) {
      count.textContent = sessions.length + ' 条记录' + (photos.count ? ' · ' + photos.count + ' 张照片' : '');
    }
    if (demo) demo.textContent = demos + ' 条示例';
    if (demoBtn) demoBtn.hidden = demos === 0;
    if (reminder) {
      const stale = sessions.length > 5 && (days == null || days > 14);
      reminder.hidden = !stale;
      if (!stale) reminder.textContent = '';
      else if (days == null) {
        reminder.textContent = '还没有备份过，现在有 ' + sessions.length + ' 条记录。先导出一份吧。';
      } else {
        reminder.textContent = '已经有 ' + days + ' 天没备份了，现在有 ' + sessions.length + ' 条记录。';
      }
    }
  }

  function renderSettings() {
    renderGoals();
    renderBackup();
  }

  function bindGoals() {
    const form = q('[data-goals-form]');
    if (!form) return;
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      const count = parseInt(q('[data-goal-count]').value, 10);
      const minutes = parseInt(q('[data-goal-minutes]').value, 10);
      const weekStartInput = q('[data-goal-week-start]');
      const weekStartsOn = weekStartInput && weekStartInput.value === '0' ? 0 : 1;
      const autoWeatherInput = q('[data-goal-auto-weather]');
      const autoWeather = !autoWeatherInput || autoWeatherInput.checked;
      const error = q('[data-goals-error]');
      const fail = function (message) {
        if (error) {
          error.textContent = message;
          error.hidden = false;
        }
      };
      if (!isFinite(count) || count < 1 || count > 14) return fail('每周次数要填 1–14 之间的整数。');
      if (!isFinite(minutes) || minutes < 0 || minutes > 10080) return fail('每周分钟要填 0–10080 之间的整数。');
      if (error) error.hidden = true;
      SL.Store.updateSettings({
        weeklyGoalCount: count,
        weeklyGoalMinutes: minutes,
        weekStartsOn: weekStartsOn,
        autoWeather: autoWeather,
      });
      renderSettings();
      toast('目标已保存');
    });
  }

  function saveFile(text, name) {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 2000);
  }

  /* 清空 / 替换前自动留一份「后悔药」；失败也不挡住主操作 */
  function exportText() {
    const options = SL.Photos && SL.Photos.exportMap ? { photos: SL.Photos.exportMap() } : undefined;
    return SL.Store.exportText(SL.Store.read(), options);
  }

  function downloadSnapshot(prefix) {
    try {
      saveFile(exportText(), 'starlog-' + prefix + '-' + SL.Store.exportFileName(new Date()).replace(/^starlog-backup-/, ''));
    } catch (err) {
      /* 下载失败时主操作继续，但用户至少看到过清空确认 */
    }
  }

  function downloadBackup() {
    try {
      saveFile(exportText(), SL.Store.exportFileName(new Date()));
      SL.Store.updateSettings({ lastBackupAt: new Date().toISOString() });
      renderBackup();
      toast('备份已导出');
    } catch (err) {
      toast('导出失败：' + (err && err.message ? err.message : err), 'danger');
    }
  }

  function summaryHtml(parsed) {
    const summary = parsed.summary || {};
    const range = summary.dateFrom ? summary.dateFrom + ' → ' + summary.dateTo : '没有记录';
    return (
      '<dl class="backup-summary__list">' +
      '<div><dt>记录</dt><dd>' + (summary.sessions || 0) + ' 条</dd></div>' +
      '<div><dt>自定义运动</dt><dd>' + (summary.customTypes || 0) + ' 个</dd></div>' +
      '<div><dt>心愿</dt><dd>' + (summary.wishes || 0) + ' 个</dd></div>' +
      '<div><dt>照片</dt><dd>' + (summary.photos || 0) + ' 张</dd></div>' +
      '<div><dt>照片占用</dt><dd>' + formatBytes(summary.photoBytes || 0) + '</dd></div>' +
      '<div class="is-wide"><dt>日期范围</dt><dd>' + esc(range) + '</dd></div>' +
      '</dl>'
    );
  }

  function openImportDialog(parsed) {
    const dialog = q('#backup-dialog');
    if (!dialog) return;
    pendingImport = parsed;
    const summary = q('[data-backup-summary]');
    const error = q('[data-backup-error]');
    if (summary) summary.innerHTML = summaryHtml(parsed);
    if (error) error.hidden = true;
    if (SL.UI && SL.UI.openDialog) SL.UI.openDialog(dialog);
  }

  function closeImportDialog() {
    const dialog = q('#backup-dialog');
    if (dialog && SL.UI && SL.UI.closeDialog) SL.UI.closeDialog(dialog);
    else if (dialog) dialog.close();
  }

  function applyImport(mode) {
    if (!pendingImport) return;
    const parsed = pendingImport;
    const error = q('[data-backup-error]');
    let photoError = null;
    let merged = null;
    try {
      if (mode === 'replace') {
        downloadSnapshot('pre-import');
        SL.Store.write(parsed.doc);
      } else {
        merged = SL.Store.merge(SL.Store.read(), parsed.doc);
        SL.Store.write(merged.doc);
      }
      try {
        if (SL.Photos) {
          if (mode === 'replace') SL.Photos.replaceMap(parsed.photos || {});
          else SL.Photos.mergeMap(parsed.photos || {});
        }
      } catch (photoErr) {
        photoError = photoErr;
      }
      pendingImport = null;
      closeImportDialog();
      renderSettings();
      renderManager();
      if (photoError) {
        toast('数据已恢复，但照片没存下：' + (photoError.message || photoError), 'danger');
      } else if (mode === 'replace') {
        toast('已替换为备份里的数据');
      } else {
        toast('已合并：新增 ' + merged.stats.added + ' 条，更新 ' + merged.stats.updated + ' 条' + (merged.stats.wishesAdded ? ' · 心愿 ' + merged.stats.wishesAdded + ' 个' : ''));
      }
    } catch (err) {
      if (error) {
        error.textContent = '导入失败：' + (err && err.message ? err.message : err);
        error.hidden = false;
      }
    }
  }

  function bindBackup() {
    const file = q('[data-backup-file]');
    const exportBtn = q('[data-backup-export]');
    const importBtn = q('[data-backup-import]');
    if (exportBtn) exportBtn.addEventListener('click', downloadBackup);
    if (importBtn && file) {
      importBtn.addEventListener('click', function () {
        file.click();
      });
      file.addEventListener('change', function () {
        const picked = file.files && file.files[0];
        file.value = '';
        if (!picked) return;
        picked
          .text()
          .then(function (text) {
            const parsed = SL.Store.parseImport(text);
            if (!parsed.ok) {
              toast(parsed.errors[0] || '这份文件不能导入', 'danger');
              return;
            }
            openImportDialog(parsed);
          })
          .catch(function (err) {
            toast('读取文件失败：' + (err && err.message ? err.message : err), 'danger');
          });
      });
    }

    const dialog = q('#backup-dialog');
    if (dialog) {
      dialog.addEventListener('click', function (event) {
        const target = event.target;
        if (target.closest && target.closest('[data-backup-cancel]')) {
          event.preventDefault();
          closeImportDialog();
          return;
        }
        if (target.closest && target.closest('[data-backup-merge]')) {
          event.preventDefault();
          applyImport('merge');
          return;
        }
        if (target.closest && target.closest('[data-backup-replace]')) {
          event.preventDefault();
          applyImport('replace');
        }
      });
      dialog.addEventListener('close', function () {
        pendingImport = null;
      });
    }

    const demoBtn = q('[data-backup-demo]');
    if (demoBtn) {
      demoBtn.addEventListener('click', function () {
        const doc = SL.Store.read();
        const before = doc.sessions.length;
        doc.sessions = doc.sessions.filter(function (session) {
          return !session.demo;
        });
        const removed = before - doc.sessions.length;
        if (!removed) return;
        doc.settings.demoCleared = true;
        SL.Store.write(doc);
        toast('已清除 ' + removed + ' 条示例记录');
        renderSettings();
        renderManager();
      });
    }
  }

  function openClearDialog() {
    const dialog = q('#clear-dialog');
    if (!dialog) return;
    const doc = SL.Store.read();
    const total = q('[data-clear-total]');
    const input = q('[data-clear-input]');
    const confirm = q('[data-clear-confirm]');
    const error = q('[data-clear-error]');
    if (total) total.textContent = doc.sessions.length;
    if (input) input.value = '';
    if (confirm) confirm.disabled = true;
    if (error) error.hidden = true;
    if (SL.UI && SL.UI.openDialog) SL.UI.openDialog(dialog);
    window.setTimeout(function () {
      if (input) input.focus();
    }, 40);
  }

  function closeClearDialog() {
    const dialog = q('#clear-dialog');
    if (dialog && SL.UI && SL.UI.closeDialog) SL.UI.closeDialog(dialog);
    else if (dialog) dialog.close();
  }

  function bindClear() {
    const open = q('[data-backup-clear]');
    const dialog = q('#clear-dialog');
    const form = q('[data-clear-form]');
    const input = q('[data-clear-input]');
    const confirm = q('[data-clear-confirm]');
    const error = q('[data-clear-error]');
    if (open) open.addEventListener('click', openClearDialog);
    if (input && confirm) {
      input.addEventListener('input', function () {
        confirm.disabled = input.value.trim() !== '删除';
      });
    }
    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (!input || input.value.trim() !== '删除') {
          if (error) {
            error.textContent = '要输入「删除」两个字才能清空。';
            error.hidden = false;
          }
          return;
        }
        downloadSnapshot('pre-clear');
        const doc = SL.Store.defaults();
        doc.settings.demoCleared = true;
        SL.Store.write(doc);
        if (SL.Photos) {
          try { SL.Photos.clearAll(); } catch (err) { /* 记录已清空；照片残留不影响使用 */ }
        }
        pendingImport = null;
        closeClearDialog();
        renderSettings();
        renderManager();
        toast('已清空全部数据');
      });
    }
    if (dialog) {
      dialog.addEventListener('click', function (event) {
        const target = event.target;
        if (target.closest && (target.closest('[data-clear-cancel]') || target.closest('[data-clear-confirm]'))) {
          if (target.closest('[data-clear-cancel]')) {
            event.preventDefault();
            closeClearDialog();
          }
        }
      });
      dialog.addEventListener('close', function () {
        if (input) input.value = '';
        if (confirm) confirm.disabled = true;
        if (error) error.hidden = true;
      });
    }
  }


  function init() {
    if (document.body.getAttribute('data-page') !== 'settings') return;
    if (!SL.Store || !SL.UI) return;
    if (SL.Seed && typeof SL.Seed.ensure === 'function') {
      try { SL.Seed.ensure(); } catch (err) { /* 已有数据优先 */ }
    }
    bindManager();
    bindDialog();
    bindGoals();
    bindBackup();
    bindClear();
    renderManager();
    renderSettings();
    if (SL.Store.onExternalChange) {
      SL.Store.onExternalChange(function () {
        const editing = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-goals-form]');
        if (editing) {
          if (SL.UI) SL.UI.toast('另一个标签页更新了数据；当前输入还保留着');
          return;
        }
        renderManager();
        renderSettings();
        if (SL.UI) SL.UI.toast('另一个标签页更新了数据');
      });
    }
    if (SL.Store.available === false) {
      toast('本地存储不可用，类型只在本次页面里有效', 'danger');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  SL.Settings = {
    version: '0.1.0',
    COLORS: COLORS,
    ICONS: ICONS,
    splitOptions: splitOptions,
    validateDraft: validateDraft,
    draftFromType: draftFromType,
    readMetricRows: readMetricRows,
    renderGoals: renderGoals,
    renderBackup: renderBackup,
    init: init,
  };
})();
