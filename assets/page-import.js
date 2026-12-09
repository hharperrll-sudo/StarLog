/* ==========================================================================
   星练 Starlog · 导入页
   负责：粘贴 / 选择 CSV → 预览 → 追加导入
   被谁用：import.html
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const SOURCES = {
    huawei: {
      hint: '在华为运动健康里打开「运动记录」，选一次或一段记录，找「导出 / 分享」；找不到就长按表格全选复制。',
      placeholder:
        '日期\t运动类型\t运动时长\t总消耗热量\t平均心率\n2026-12-01\t户外跑步\t00:35:00\t320\t145\n2026-12-02\t力量训练\t45 分钟\t210\t110',
    },
    table: {
      hint: '从 Excel、飞书或网页表格里选中表头和内容，直接复制。逗号、Tab、两个以上空格都能分开列。',
      placeholder:
        '日期,运动类型,运动时长,热量,备注\n2026-12-03,瑜伽,30 分钟,90,睡前拉伸',
    },
    file: {
      hint: '选一份 CSV 文件，内容会填到下面；也可以直接把文件里的内容粘进来。',
      placeholder: '',
    },
  };

  const SAMPLE =
    '日期\t运动类型\t运动时长\t总消耗热量\t平均心率\t备注\n' +
    '2026-12-01\t户外跑步\t00:35:00\t320\t145\t晨跑\n' +
    '2026-12-02\t力量训练\t45 分钟\t210\t110\t练背\n' +
    '2026-12-03\t瑜伽\t30 分钟\t90\t88\t睡前拉伸\n' +
    '2026-12-04\t羽毛球\t1 小时 20 分\t460\t152\t和朋友';

  const STATUS = {
    ok: '可导入',
    duplicate: '已存在',
    missingDate: '缺日期',
    missingDuration: '缺时长',
    unknownType: '类型未知',
  };

  let source = 'huawei';
  let parsed = null;
  let timer = 0;

  function q(sel, root) {
    return (root || document).querySelector(sel);
  }

  function qa(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function esc(value) {
    if (SL.UI && SL.UI.esc) return SL.UI.esc(value);
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function fmtMinutes(min) {
    const value = Math.max(0, Math.round(Number(min) || 0));
    if (!value) return '—';
    if (value < 60) return value + ' 分';
    const h = Math.floor(value / 60);
    const m = value % 60;
    return h + ' 小时' + (m ? ' ' + m + ' 分' : '');
  }

  function shortDate(date) {
    const value = String(date || '');
    return value.length >= 10 ? value.slice(5, 10).replace('-', '/') : value;
  }

  function setError(message) {
    const box = q('[data-import-error]');
    if (!box) return;
    box.textContent = message || '';
    box.hidden = !message;
  }

  function setBadge(text, gold) {
    const badge = q('[data-import-badge]');
    if (!badge) return;
    badge.textContent = text;
    badge.classList.toggle('badge--gold', !!gold);
  }

  function setSubmit(enabled) {
    const button = q('[data-import-submit]');
    if (button) button.disabled = !enabled;
  }

  function hidePreview() {
    const box = q('[data-import-preview]');
    if (box) box.hidden = true;
  }

  function renderStats(summary) {
    const box = q('[data-import-stats]');
    if (!box) return;
    const items = [
      ['总行数', summary.total || 0, 'neutral'],
      ['可导入', summary.importable || 0, 'good'],
      ['已存在', summary.duplicates || 0, 'muted'],
      ['缺字段', (summary.invalid || 0) + (summary.unknown || 0), 'warn'],
    ];
    box.innerHTML = items
      .map(function (item) {
        return '<span class="import-stat" data-tone="' + item[2] + '"><b>' + item[1] + '</b>' + esc(item[0]) + '</span>';
      })
      .join('');
  }

  function renderRows(result) {
    const body = q('[data-import-table-body]');
    if (!body) return;
    const rows = (result.rows || []).slice(0, 12);
    body.innerHTML = rows
      .map(function (row) {
        const label = STATUS[row.status] || row.reason || '—';
        const note = row.status === 'unknownType' ? row.reason : row.reason || '—';
        return (
          '<tr>' +
          '<td>' + esc(shortDate(row.date)) + '</td>' +
          '<td>' + esc(row.typeLabel || '—') + '</td>' +
          '<td>' + esc(fmtMinutes(row.durationMin)) + '</td>' +
          '<td>' + esc(note) + '</td>' +
          '<td><span class="import-status" data-status="' + esc(row.status) + '">' + esc(label) + '</span></td>' +
          '</tr>'
        );
      })
      .join('');
  }

  function renderPreview(result) {
    const box = q('[data-import-preview]');
    const title = q('[data-import-preview-title]');
    const rows = q('[data-import-rows]');
    const warning = q('[data-import-warning]');
    if (!box) return;
    box.hidden = false;
    const summary = result.summary || {};
    if (title) {
      title.textContent = summary.importable
        ? '可以导入 ' + summary.importable + ' 条'
        : '这段表格还导不进来';
    }
    if (rows) rows.textContent = (summary.total || 0) + ' 行';
    renderStats(summary);
    renderRows(result);
    if (warning) {
      const errors = result.errors || [];
      warning.hidden = !errors.length;
      warning.textContent = errors.length
        ? errors.slice(0, 2).join('；') + (errors.length > 2 ? '；还有 ' + (errors.length - 2) + ' 条' : '')
        : '';
    }
    setSubmit(!!summary.importable);
    setBadge(summary.importable ? '可导入 ' + summary.importable + ' 条' : '需要修改', !!summary.importable);
  }

  function parseNow() {
    const textarea = q('[data-import-text]');
    if (!textarea) return;
    const text = textarea.value;
    setError('');
    if (!text.trim()) {
      parsed = null;
      hidePreview();
      setSubmit(false);
      setBadge('待导入', false);
      return;
    }
    try {
      const result = SL.Importer.parse(text);
      parsed = result;
      if (!result.summary || !result.summary.total) {
        parsed = null;
        hidePreview();
        setSubmit(false);
        setBadge('需要修改', false);
        setError((result.errors && result.errors[0]) || '没有认出表格内容，检查一下表头和分隔符。');
        return;
      }
      renderPreview(result);
    } catch (err) {
      parsed = null;
      hidePreview();
      setSubmit(false);
      setBadge('解析失败', false);
      setError('解析失败：' + (err && err.message ? err.message : err));
    }
  }

  function scheduleParse() {
    window.clearTimeout(timer);
    timer = window.setTimeout(parseNow, 160);
  }

  function applySource(next) {
    source = SOURCES[next] ? next : 'huawei';
    qa('[data-import-source]').forEach(function (button) {
      const active = button.getAttribute('data-import-source') === source;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const hint = q('[data-import-hint]');
    if (hint) hint.textContent = SOURCES[source].hint;
    const textarea = q('[data-import-text]');
    if (textarea && SOURCES[source].placeholder) textarea.placeholder = SOURCES[source].placeholder;
    const fileLabel = q('[data-import-file-label]');
    if (fileLabel) fileLabel.hidden = source !== 'file';
  }

  function readFile(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('文件超过 2MB，先拆小一点，或只复制需要的行。');
      return;
    }
    file
      .text()
      .then(function (text) {
        const textarea = q('[data-import-text]');
        if (textarea) textarea.value = text.replace(/^\uFEFF/, '');
        applySource('table');
        parseNow();
        if (SL.UI) SL.UI.toast('已读入 ' + file.name);
      })
      .catch(function (err) {
        setError('读取文件失败：' + (err && err.message ? err.message : err));
      });
  }

  function submit(event) {
    event.preventDefault();
    if (!parsed || !parsed.summary || !parsed.summary.importable) {
      setError('还没有可导入的记录，先把表格粘进来并看一眼预览。');
      return;
    }
    const button = q('[data-import-submit]');
    if (button) {
      button.disabled = true;
      button.textContent = '正在导入…';
    }
    try {
      const added = SL.Importer.apply(parsed);
      const count = Array.isArray(added) ? added.length : parsed.summary.importable;
      if (SL.UI) SL.UI.toast('已导入 ' + count + ' 条训练记录');
      window.setTimeout(function () {
        window.location.href = 'index.html';
      }, 700);
    } catch (err) {
      if (button) {
        button.disabled = false;
        button.textContent = '预览并导入';
      }
      setError('导入失败：' + (err && err.message ? err.message : err));
    }
  }

  function init() {
    if (document.body.getAttribute('data-page') !== 'import') return;
    if (!SL.Store || !SL.UI || !SL.Importer) return;
    applySource('huawei');

    qa('[data-import-source]').forEach(function (button) {
      button.addEventListener('click', function () {
        applySource(button.getAttribute('data-import-source'));
      });
    });

    const textarea = q('[data-import-text]');
    if (textarea) {
      textarea.addEventListener('input', scheduleParse);
      textarea.addEventListener('paste', function () {
        window.setTimeout(scheduleParse, 0);
      });
    }

    const form = q('#import-form');
    if (form) form.addEventListener('submit', submit);

    const sample = q('[data-import-sample]');
    if (sample) {
      sample.addEventListener('click', function () {
        if (textarea) {
          textarea.value = SAMPLE;
          textarea.focus();
        }
        applySource('huawei');
        parseNow();
      });
    }

    const file = q('[data-import-file]');
    if (file) {
      file.addEventListener('change', function () {
        const picked = file.files && file.files[0];
        file.value = '';
        readFile(picked);
      });
    }

    if (SL.Store.available === false) {
      setError('本地存储不可用，导入只会在这次页面里有效。');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  SL.ImportPage = {
    version: '0.1.0',
    SOURCES: SOURCES,
    parseNow: parseNow,
    init: init,
  };
})();
