/* ==========================================================================
   星练 Starlog · 记录页
   负责：新建 / 编辑一条记录；URL 参数、通用字段、力量类型 chip、校验、保存与回跳
   被谁用：log.html
   说明：Phase 9 只开放力量类型。类型分支、力量细节编辑器分别留给 Phase 10–12；
         本文件把表单读写拆成 readForm / fillForm，校验拆成 validate，方便自测。
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const PERF_WORDS = ['', '差', '一般', '还行', '很好', '爆棚'];
  const FIELD_ORDER = ['type', 'date', 'startTime', 'durationMin', 'calories', 'avgHr', 'maxHr', 'performance', 'note'];
  const KNOWN_TYPES = ['strength', 'incline', 'swim', 'run', 'yoga', 'custom'];
  const SUPPORTED_TYPES = ['strength'];
  const REF_PATTERN = /^(?:index|sport|day)\.html(?:[?#][^"'\s\\]*)?$/;

  let pageState = null;

  function warn(message) {
    if (window.console && typeof window.console.warn === 'function') {
      window.console.warn('[starlog] ' + message);
    }
  }

  function q(sel, root) {
    return (root || document).querySelector(sel);
  }

  function qa(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function nowTime() {
    const d = new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function valueOf(form, name) {
    const input = q('[data-field="' + name + '"]', form);
    return input ? String(input.value == null ? '' : input.value).trim() : '';
  }

  function numberOf(form, name) {
    const raw = valueOf(form, name);
    if (!raw) return null;
    const n = Number(raw);
    return isFinite(n) ? n : NaN;
  }

  function perfValue(form) {
    const group = q('[data-field="performance"]', form);
    if (!group) return 0;
    const raw = Number(group.getAttribute('data-value'));
    if (isFinite(raw) && raw >= 1 && raw <= 5) return Math.round(raw);
    const checked = q('.perf-btn[aria-checked="true"]', group);
    return checked ? Number(checked.getAttribute('data-perf')) || 0 : 0;
  }

  /* ---------- 1. URL 参数 ---------- */
  /* 只认同站三个回跳目标；query / hash 可以带，协议、外站、反斜杠一律不认 */
  function safeRef(value) {
    const raw = String(value == null ? '' : value).trim();
    if (!raw || !REF_PATTERN.test(raw)) return null;
    return raw;
  }

  function readParams(search) {
    const params = new URLSearchParams(search == null ? '' : String(search));
    const id = String(params.get('id') || '').trim();
    const typeRaw = String(params.get('type') || '').trim();
    const dateRaw = String(params.get('date') || '').trim();
    const refRaw = String(params.get('ref') || '').trim();
    const out = { id: id, type: typeRaw, date: '', ref: 'index.html' };

    if (dateRaw) {
      const date = SL.UI && typeof SL.UI.parseYmd === 'function' ? SL.UI.parseYmd(dateRaw) : null;
      if (date) out.date = dateRaw;
      else warn('忽略非法日期参数: ' + dateRaw);
    }

    if (typeRaw && KNOWN_TYPES.indexOf(typeRaw) < 0) {
      warn('忽略未知类型参数: ' + typeRaw);
    }

    if (refRaw) {
      const ref = safeRef(refRaw);
      if (ref) out.ref = ref;
      else warn('忽略非法回跳参数: ' + refRaw);
    }

    return out;
  }

  /* ---------- 2. 表单读写 ---------- */
  function readForm(form) {
    const active = q('.chip.is-active[data-type]', form);
    return {
      type: active ? active.getAttribute('data-type') : 'strength',
      date: valueOf(form, 'date'),
      startTime: valueOf(form, 'startTime'),
      durationMin: numberOf(form, 'durationMin'),
      calories: numberOf(form, 'calories'),
      avgHr: numberOf(form, 'avgHr'),
      maxHr: numberOf(form, 'maxHr'),
      performance: perfValue(form),
      note: valueOf(form, 'note'),
    };
  }

  function setPerformance(form, value) {
    const group = q('[data-field="performance"]', form);
    if (!group) return;
    let next = Math.round(Number(value));
    if (!isFinite(next) || next < 1) next = 1;
    if (next > 5) next = 5;
    group.setAttribute('data-value', String(next));
    qa('.perf-btn', group).forEach(function (button) {
      const on = Number(button.getAttribute('data-perf')) === next;
      button.setAttribute('aria-checked', on ? 'true' : 'false');
      button.classList.toggle('is-on', on);
      button.tabIndex = on ? 0 : -1;
    });
    const label = q('[data-perf-label]', group);
    if (label) label.textContent = PERF_WORDS[next];
  }

  function setType(form, type) {
    const wanted = SUPPORTED_TYPES.indexOf(type) >= 0 ? type : 'strength';
    qa('.chip[data-type]', form).forEach(function (chip) {
      const on = chip.getAttribute('data-type') === wanted;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function setInput(form, name, value) {
    const input = q('[data-field="' + name + '"]', form);
    if (!input) return;
    input.value = value == null ? '' : String(value);
  }

  function clearErrors(form) {
    qa('[data-field]', form).forEach(function (input) {
      input.removeAttribute('aria-invalid');
    });
    qa('[data-error-for]', form).forEach(function (node) {
      node.textContent = '';
      node.hidden = true;
    });
    const status = q('[data-log-status]', form);
    if (status) {
      status.textContent = '';
      status.hidden = true;
    }
  }

  function fillForm(form, obj) {
    const source = obj || {};
    setType(form, source.type || 'strength');
    setInput(form, 'date', source.date || '');
    setInput(form, 'startTime', source.startTime || '');
    setInput(form, 'durationMin', source.durationMin);
    setInput(form, 'calories', source.calories);
    setInput(form, 'avgHr', source.avgHr);
    setInput(form, 'maxHr', source.maxHr);
    setInput(form, 'note', source.note || '');
    setPerformance(form, source.performance == null ? 3 : source.performance);
    clearErrors(form);
  }

  /* ---------- 3. 校验 ---------- */
  function validate(values, options) {
    const opts = options || {};
    const today = opts.today || (SL.UI && SL.UI.todayYmd ? SL.UI.todayYmd() : '');
    const errors = {};

    if (SUPPORTED_TYPES.indexOf(values.type) < 0) {
      errors.type = '这个类型还没开放';
    }

    if (!values.date) {
      errors.date = '选一个日期';
    } else if (!SL.UI || !SL.UI.parseYmd || !SL.UI.parseYmd(values.date)) {
      errors.date = '日期格式不对';
    } else if (today && values.date > today) {
      errors.date = '日期不能晚于今天';
    }

    if (!values.startTime) {
      errors.startTime = '补上开始时间';
    } else if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(values.startTime)) {
      errors.startTime = '时间格式不对';
    }

    if (values.durationMin == null || Number.isNaN(values.durationMin)) {
      errors.durationMin = '填一下练了多久';
    } else if (!Number.isInteger(values.durationMin) || values.durationMin < 1 || values.durationMin > 1440) {
      errors.durationMin = '时长要是 1–1440 的整数';
    }

    if (values.calories != null && (!Number.isInteger(values.calories) || values.calories < 0)) {
      errors.calories = '热量要是 0 以上的整数';
    }

    if (values.avgHr != null && (!Number.isInteger(values.avgHr) || values.avgHr < 30 || values.avgHr > 250)) {
      errors.avgHr = '心率要是 30–250 的整数';
    }

    if (values.maxHr != null && (!Number.isInteger(values.maxHr) || values.maxHr < 30 || values.maxHr > 250)) {
      errors.maxHr = '心率要是 30–250 的整数';
    } else if (values.avgHr != null && values.maxHr != null && values.avgHr > values.maxHr) {
      errors.maxHr = '最高心率不能低于平均心率';
    }

    if (!Number.isInteger(values.performance) || values.performance < 1 || values.performance > 5) {
      errors.performance = '选一个表现星级';
    }

    if (values.note && values.note.length > 2000) {
      errors.note = '备注最多 2000 字';
    }

    const first = FIELD_ORDER.filter(function (name) {
      return !!errors[name];
    })[0] || null;

    return { ok: !first, errors: errors, first: first };
  }

  /* ---------- 4. 保存 ---------- */
  function save(values, id) {
    if (!SL.Store) throw new Error('存储层没有加载');
    const patch = {
      type: values.type,
      date: values.date,
      startTime: values.startTime,
      durationMin: values.durationMin,
      calories: values.calories,
      avgHr: values.avgHr,
      maxHr: values.maxHr,
      performance: values.performance,
      note: values.note,
    };
    if (id) {
      const updated = SL.Store.updateSession(id, patch);
      if (!updated) throw new Error('这条记录不在了');
      return updated;
    }
    return SL.Store.addSession(patch);
  }

  function errorNode(form, name) {
    return q('[data-error-for="' + name + '"]', form);
  }

  function showErrors(form, errors) {
    clearErrors(form);
    const names = FIELD_ORDER.filter(function (name) {
      return !!errors[name];
    });
    names.forEach(function (name) {
      const input = q('[data-field="' + name + '"]', form);
      if (input) input.setAttribute('aria-invalid', 'true');
      const node = errorNode(form, name);
      if (node) {
        node.textContent = errors[name];
        node.hidden = false;
      }
    });
    const status = q('[data-log-status]', form);
    if (status && names.length) {
      status.textContent = names.length === 1 ? errors[names[0]] : '还有 ' + names.length + ' 项要检查';
      status.hidden = false;
    }
    if (names.length) {
      const first = names[0];
      const input = q('[data-field="' + first + '"]', form);
      let focusTarget = input;
      if (first === 'performance') {
        focusTarget = q('.perf-btn[aria-checked="true"]', input) || q('.perf-btn', input);
      }
      if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
    }
  }

  function clearFieldError(form, name) {
    const input = q('[data-field="' + name + '"]', form);
    if (input) input.removeAttribute('aria-invalid');
    const node = errorNode(form, name);
    if (node) {
      node.textContent = '';
      node.hidden = true;
    }
    const status = q('[data-log-status]', form);
    if (status) {
      status.textContent = '';
      status.hidden = true;
    }
  }

  /* ---------- 5. 页面 ---------- */
  function logHref(params, type) {
    const search = new URLSearchParams();
    if (type) search.set('type', type);
    if (params.date) search.set('date', params.date);
    if (params.ref && params.ref !== 'index.html') search.set('ref', params.ref);
    const query = search.toString();
    return 'log.html' + (query ? '?' + query : '');
  }

  function showEmpty(params, kind) {
    const layout = q('#log-layout');
    const empty = q('#log-empty');
    if (!layout || !empty) return;
    layout.hidden = true;
    empty.hidden = false;
    const title = q('[data-empty-title]', empty);
    const desc = q('[data-empty-desc]', empty);
    const action = q('[data-empty-action]', empty);
    if (title) title.textContent = '今天练点什么？';

    if (kind === 'missing') {
      if (desc) desc.textContent = '这条记录不在了，可能已经被删除。重新记一条吧。';
      if (action) {
        action.textContent = '记一条新的';
        action.href = logHref(params, 'strength');
      }
    } else if (kind === 'record-type') {
      if (desc) desc.textContent = '这条记录的类型还没开放，暂时打不开。先回看板看看别的记录。';
      if (action) {
        action.textContent = '回看板';
        action.href = 'index.html';
      }
    } else {
      if (desc) desc.textContent = '这个运动类型还在路上。先用力量记下这次训练的整体，细节以后可以补。';
      if (action) {
        action.textContent = '记一次力量';
        action.href = logHref(params, 'strength');
      }
    }
  }

  function setMode(editing) {
    const title = q('[data-log-title]');
    const badge = q('[data-log-mode]');
    const submitLabel = q('[data-log-submit-label]');
    const cancel = q('[data-log-cancel]');
    if (title) title.textContent = editing ? '编辑这次训练' : '记录一次训练';
    if (badge) badge.textContent = editing ? '编辑中' : '新记录';
    if (submitLabel) submitLabel.textContent = editing ? '保存修改' : '保存记录';
    if (cancel) cancel.href = pageState && pageState.ref ? pageState.ref : 'index.html';
    if (editing) document.title = '编辑记录 · 星练 Starlog';
  }

  function bindForm(form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!pageState || pageState.submitting) return;
      if (!SL.Store || SL.Store.available === false) {
        if (SL.UI) SL.UI.toast('本地存储不可用，先允许浏览器存储再保存', { tone: 'danger' });
        return;
      }
      const values = readForm(form);
      const result = validate(values, { today: SL.UI.todayYmd() });
      if (!result.ok) {
        showErrors(form, result.errors);
        return;
      }
      pageState.submitting = true;
      const submit = q('[data-log-submit]', form);
      if (submit) submit.disabled = true;
      try {
        save(values, pageState.id);
        if (SL.UI && SL.UI.toast) {
          SL.UI.toast(pageState.editing ? '已保存修改' : '已记下这一次', {
            tone: 'ok',
            duration: 1400,
          });
        }
        window.setTimeout(function () {
          window.location.assign(pageState.ref || 'index.html');
        }, 480);
      } catch (err) {
        pageState.submitting = false;
        if (submit) submit.disabled = false;
        if (SL.UI && SL.UI.toast) {
          SL.UI.toast(err && err.message ? err.message : '保存失败，再试一次', { tone: 'danger' });
        }
      }
    });

    form.addEventListener('input', function (event) {
      const field = event.target && event.target.getAttribute ? event.target.getAttribute('data-field') : '';
      if (!field) return;
      clearFieldError(form, field);
      if (field === 'avgHr' || field === 'maxHr') {
        clearFieldError(form, 'avgHr');
        clearFieldError(form, 'maxHr');
      }
    });

    form.addEventListener('change', function (event) {
      const field = event.target && event.target.getAttribute ? event.target.getAttribute('data-field') : '';
      if (field) clearFieldError(form, field);
    });

    form.addEventListener('click', function (event) {
      const star = event.target.closest ? event.target.closest('[data-perf]') : null;
      if (star && form.contains(star)) {
        setPerformance(form, star.getAttribute('data-perf'));
        clearFieldError(form, 'performance');
        return;
      }
      const chip = event.target.closest ? event.target.closest('.chip[data-type]') : null;
      if (chip && form.contains(chip) && !chip.disabled) {
        setType(form, chip.getAttribute('data-type'));
      }
    });

    form.addEventListener('keydown', function (event) {
      const group = q('[data-field="performance"]', form);
      if (!group || !event.target.closest || !event.target.closest('.perf-btn')) return;
      const buttons = qa('.perf-btn', group);
      const index = buttons.indexOf(event.target);
      if (index < 0) return;
      let next = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % buttons.length;
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + buttons.length) % buttons.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = buttons.length - 1;
      if (next == null) return;
      event.preventDefault();
      setPerformance(form, buttons[next].getAttribute('data-perf'));
      buttons[next].focus();
      clearFieldError(form, 'performance');
    });
  }

  function init() {
    if (document.body.getAttribute('data-page') !== 'log') return;
    if (!SL.Store || !SL.UI) return;
    const form = q('#log-form');
    if (!form) return;

    const params = readParams(window.location.search);
    const today = SL.UI.todayYmd();
    let session = null;

    if (params.id) {
      session = SL.Store.getSession(params.id);
      if (!session) {
        showEmpty(params, 'missing');
        return;
      }
      if (session.type !== 'strength') {
        showEmpty(params, 'record-type');
        return;
      }
    } else if (params.type && params.type !== 'strength') {
      if (KNOWN_TYPES.indexOf(params.type) >= 0) {
        showEmpty(params, 'type');
        return;
      }
      warn('未知类型，回退到力量: ' + params.type);
    }

    pageState = {
      id: session ? session.id : '',
      ref: params.ref,
      editing: !!session,
      submitting: false,
    };

    const values = session || {
      type: 'strength',
      date: params.date || today,
      startTime: nowTime(),
      performance: 3,
    };
    fillForm(form, values);
    const dateInput = q('[data-field="date"]', form);
    if (dateInput) dateInput.max = today;
    setMode(!!session);

    if (SL.Store.available === false) {
      const banner = q('[data-log-banner]');
      if (banner) {
        banner.textContent = '本地存储不可用。请先允许浏览器保存本地数据，再记录。';
        banner.hidden = false;
      }
      const submit = q('[data-log-submit]', form);
      if (submit) submit.disabled = true;
    }

    bindForm(form);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  SL.Log = {
    version: '0.1.0',
    readParams: readParams,
    safeRef: safeRef,
    readForm: readForm,
    fillForm: fillForm,
    validate: validate,
    save: save,
    setPerformance: setPerformance,
    PERF_WORDS: PERF_WORDS,
    init: init,
  };
})();
