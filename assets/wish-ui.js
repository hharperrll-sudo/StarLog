/* ==========================================================================
   星练 Starlog · 心愿清单界面（SL.WishUI）
   只负责首页那一块：堆叠、展开、排序、弹窗、领取、提醒。
   进度算在 Wish.*，增删改在 Store.*，这里不重复业务规则。
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  let root = null;
  let editingId = null;
  let expanded = false;
  let openingCelebration = false;

  function esc(value) {
    return SL.UI && SL.UI.esc ? SL.UI.esc(value) : String(value == null ? '' : value);
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function doc() {
    return SL.Store.read();
  }

  function wishesOf() {
    return doc().wishes || [];
  }

  function settingsOf() {
    return doc().settings || {};
  }

  function progressOf(wish) {
    return SL.Wishes.progress(wish, doc().sessions, settingsOf(), SL.Stats.todayYmd());
  }

  function statusText(info) {
    if (info.status === 'claimed') return '已领取';
    if (info.status === 'ready') return '可以领取';
    return '进行中';
  }

  function goalText(wish) {
    const goal = wish.goal || {};
    if (goal.metric === 'streak') return '连续 ' + goal.value + ' 周';
    const period = goal.period === 'month' ? '本月' : goal.period === 'all' ? '不限时间' : '本周';
    if (goal.metric === 'minutes') return period + ' ' + goal.value + ' 分钟';
    return period + ' ' + goal.value + ' 次';
  }

  function progressText(info) {
    if (info.unit === '周') return info.current + ' / ' + info.target + ' 周';
    if (info.unit === '分钟') return info.current + ' / ' + info.target + ' 分钟';
    return info.current + ' / ' + info.target + ' 次';
  }

  function cardHtml(wish, index, allExpanded) {
    const info = progressOf(wish);
    const ready = info.status === 'ready';
    const claimed = info.status === 'claimed';
    const actions = allExpanded
      ? `<div class="wish-actions">
          <button type="button" class="wish-action" data-wish-action="up" data-id="${esc(wish.id)}" ${index === 0 ? 'disabled' : ''} aria-label="上移">↑</button>
          <button type="button" class="wish-action" data-wish-action="down" data-id="${esc(wish.id)}" ${index === wishesOf().length - 1 ? 'disabled' : ''} aria-label="下移">↓</button>
          <button type="button" class="wish-action" data-wish-action="edit" data-id="${esc(wish.id)}">编辑</button>
          <button type="button" class="wish-action wish-action--danger" data-wish-action="delete" data-id="${esc(wish.id)}">删除</button>
        </div>`
      : '';
    return `<article class="wish-card${claimed ? ' is-claimed' : ''}" data-id="${esc(wish.id)}" data-status="${info.status}">
      <div class="wish-card-head">
        <span class="wish-rank">${pad(index + 1)}</span>
        <h3 class="wish-card-title">${esc(wish.title)}</h3>
        <span class="wish-pill">${statusText(info)}</span>
      </div>
      <p class="wish-reward">达成后：${esc(wish.reward)}</p>
      <div class="wish-goalline">
        <span>${esc(goalText(wish))}</span>
        <span>${info.remaining > 0 ? '还差 ' + info.remaining + ' ' + info.unit : '已达成'}</span>
      </div>
      <div class="wish-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${info.target}" aria-valuenow="${info.current}" aria-label="${esc(wish.title)} 进度">
        <span class="wish-progress-bar" style="width:${Math.round(info.ratio * 100)}%"></span>
      </div>
      <div class="wish-card-foot">
        <span class="wish-figure">${progressText(info)}</span>
        ${ready ? `<button type="button" class="wish-claim" data-wish-action="claim" data-id="${esc(wish.id)}">领取礼物</button>` : ''}
      </div>
      ${actions}
    </article>`;
  }

  function peekHtml(wish, index) {
    const info = progressOf(wish);
    return `<button type="button" class="wish-peek" data-wish-action="expand" aria-label="展开全部心愿：${esc(wish.title)}">
      <span class="wish-peek-rank">${pad(index + 1)}</span>
      <span class="wish-peek-title">${esc(wish.title)}</span>
      <span class="wish-peek-meta">${statusText(info)}</span>
    </button>`;
  }

  function emptyHtml() {
    return `<div class="wish-empty">
      <div class="wish-empty-art">${SL.UI.art('gift', { size: 'sm' })}</div>
      <p><strong>还没有心愿。</strong>写一个，给自律一个看得见的奖励。</p>
      <button type="button" class="btn btn--primary" data-wish-action="add">写第一个心愿</button>
    </div>`;
  }

  function alertHtml(ready) {
    return `<div class="wish-alert" id="wish-alert" role="status">
      <span class="wish-alert-dot" aria-hidden="true"></span>
      <p>有 <strong>${ready.length}</strong> 个礼物可以领啦</p>
      <button type="button" class="wish-alert-link" data-wish-action="focus-ready">去领取</button>
    </div>`;
  }

  function render() {
    if (!root) return;
    const wishes = wishesOf();
    const stack = SL.UI.q('#wish-stack', root);
    const expandBtn = SL.UI.q('#wish-expand', root);
    const addBtn = SL.UI.q('#wish-add', root);
    if (!stack) return;
    const infos = wishes.map(function (wish) { return progressOf(wish); });
    const ready = wishes.filter(function (wish, index) { return infos[index].status === 'ready'; });

    root.classList.toggle('is-ready', ready.length > 0);
    const alertNode = SL.UI.q('#wish-alert', root);
    if (alertNode) {
      alertNode.outerHTML = ready.length ? alertHtml(ready) : '<div id="wish-alert" hidden></div>';
    }

    if (!wishes.length) {
      stack.innerHTML = emptyHtml();
      if (expandBtn) expandBtn.hidden = true;
      if (addBtn) addBtn.hidden = true;
      return;
    }

    if (expanded) {
      stack.innerHTML = `<div class="wish-grid">${wishes.map(function (wish, index) {
        return cardHtml(wish, index, true);
      }).join('')}</div>`;
      if (expandBtn) {
        expandBtn.hidden = false;
        expandBtn.textContent = '收起';
      }
    } else {
      stack.innerHTML =
        cardHtml(wishes[0], 0, false) +
        wishes.slice(1).map(function (wish, index) {
          return peekHtml(wish, index + 1);
        }).join('');
      if (expandBtn) {
        expandBtn.hidden = wishes.length < 2;
        expandBtn.textContent = '展开全部';
      }
    }
    if (addBtn) {
      addBtn.hidden = false;
      addBtn.textContent = wishes.length ? '写一个心愿' : '写第一个心愿';
    }

    if (ready.length && !openingCelebration) {
      const fresh = ready.find(function (wish) { return wish.notifiedAt == null; });
      if (fresh) notifyReady(fresh);
    }
  }

  function notifyReady(wish) {
    openingCelebration = true;
    try {
      SL.Store.updateWish(wish.id, { notifiedAt: Date.now() });
    } catch (err) {
      /* 提醒写不进去也不影响用户看到卡片 */
    }
    const dialog = SL.UI.q('#wish-celebrate');
    if (dialog) {
      const name = SL.UI.q('#wish-celebrate-name', dialog);
      if (name) name.textContent = wish.title;
      const go = SL.UI.q('[data-wish-celebrate-go]', dialog);
      if (go) go.setAttribute('data-id', wish.id);
      SL.UI.openDialog(dialog);
    }
    openingCelebration = false;
    window.setTimeout(render, 0);
  }

  function openDialogFor(wish) {
    editingId = wish ? wish.id : null;
    const dialog = SL.UI.q('#wish-dialog');
    if (!dialog) return;
    const title = SL.UI.q('#wish-title-input', dialog);
    const reward = SL.UI.q('#wish-reward-input', dialog);
    const metric = SL.UI.q('#wish-metric-input', dialog);
    const period = SL.UI.q('#wish-period-input', dialog);
    const value = SL.UI.q('#wish-value-input', dialog);
    const heading = SL.UI.q('#wish-dialog-title', dialog);
    const submit = SL.UI.q('#wish-save', dialog);
    const goal = (wish && wish.goal) || { metric: 'count', period: 'week', value: 4 };
    if (title) title.value = wish ? wish.title : '';
    if (reward) reward.value = wish ? wish.reward : '';
    if (metric) metric.value = goal.metric || 'count';
    if (period) period.value = goal.period || 'week';
    if (value) value.value = goal.value || 4;
    if (heading) heading.textContent = wish ? '编辑心愿' : '写一个心愿';
    if (submit) submit.textContent = wish ? '保存修改' : '保存心愿';
    syncGoalFields(dialog);
    updatePreview();
    SL.UI.openDialog(dialog);
    if (title) window.setTimeout(function () { title.focus(); }, 30);
  }

  function syncGoalFields(scope) {
    const dialog = scope || SL.UI.q('#wish-dialog');
    if (!dialog) return;
    const metric = SL.UI.q('#wish-metric-input', dialog);
    const period = SL.UI.q('#wish-period-input', dialog);
    const value = SL.UI.q('#wish-value-input', dialog);
    const periodRow = SL.UI.q('#wish-period-row', dialog);
    if (!metric || !period || !value) return;
    const isStreak = metric.value === 'streak';
    if (periodRow) periodRow.hidden = isStreak;
    if (isStreak) period.value = 'all';
    value.max = isStreak ? '52' : '999';
    value.min = '1';
    if (Number(value.value) > Number(value.max)) value.value = value.max;
  }

  function readDraft() {
    const dialog = SL.UI.q('#wish-dialog');
    if (!dialog) return null;
    const metric = SL.UI.q('#wish-metric-input', dialog);
    const period = SL.UI.q('#wish-period-input', dialog);
    const value = SL.UI.q('#wish-value-input', dialog);
    return {
      title: (SL.UI.q('#wish-title-input', dialog) || {}).value || '',
      reward: (SL.UI.q('#wish-reward-input', dialog) || {}).value || '',
      goal: {
        metric: metric ? metric.value : 'count',
        period: metric && metric.value === 'streak' ? 'all' : period ? period.value : 'week',
        value: Math.max(1, Math.round(Number(value && value.value) || 1)),
      },
    };
  }

  function updatePreview() {
    const draft = readDraft();
    const node = SL.UI.q('#wish-dialog-preview');
    if (!draft || !node) return;
    const info = SL.Wishes.progress(
      { goal: draft.goal, claimedAt: null },
      doc().sessions,
      settingsOf(),
      SL.Stats.todayYmd()
    );
    if (info.reached) node.textContent = '这个目标已经达成，保存后就可以领取礼物。';
    else node.textContent = (info.periodLabel === '连续' ? '还差 ' : info.periodLabel + '还差 ') + info.remaining + ' ' + info.unit;
  }

  function bindForm() {
    const dialog = SL.UI.q('#wish-dialog');
    if (!dialog) return;
    const form = SL.UI.q('#wish-form', dialog);
    const metric = SL.UI.q('#wish-metric-input', dialog);
    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        const draft = readDraft();
        if (!draft) return;
        if (!draft.title.trim() || !draft.reward.trim()) {
          SL.UI.toast('心愿和奖励都要写一句，哪怕很短。', { tone: 'warn' });
          return;
        }
        try {
          if (editingId) SL.Store.updateWish(editingId, draft);
          else SL.Store.addWish(draft);
          SL.UI.closeDialog(dialog);
          SL.UI.toast(editingId ? '心愿已经更新。' : '心愿已记下，达成时星星人会提醒你。');
          editingId = null;
          render();
        } catch (err) {
          SL.UI.toast(err && err.message ? err.message : '没有保存成功，再试一次。', { tone: 'warn' });
        }
      });
    }
    if (metric) {
      metric.addEventListener('change', function () {
        syncGoalFields(dialog);
        updatePreview();
      });
    }
    SL.UI.qa('input, select', dialog).forEach(function (input) {
      input.addEventListener('input', updatePreview);
      input.addEventListener('change', updatePreview);
    });
    const cancel = SL.UI.q('[data-wish-cancel]', dialog);
    if (cancel) {
      cancel.addEventListener('click', function () {
        editingId = null;
        SL.UI.closeDialog(dialog);
      });
    }
  }

  function bindHelp() {
    const help = SL.UI.q('#wish-help');
    if (!help) return;
    const close = SL.UI.q('[data-wish-help-close]', help);
    if (close) close.addEventListener('click', function () { SL.UI.closeDialog(help); });
  }

  function bindCelebrate() {
    const dialog = SL.UI.q('#wish-celebrate');
    if (!dialog) return;
    const look = SL.UI.q('[data-wish-celebrate-look]', dialog);
    if (look) look.addEventListener('click', function () { SL.UI.closeDialog(dialog); });
    const go = SL.UI.q('[data-wish-celebrate-go]', dialog);
    if (go) {
      go.addEventListener('click', function () {
        const id = go.getAttribute('data-id');
        SL.UI.closeDialog(dialog);
        expanded = true;
        render();
        window.setTimeout(function () { focusCard(id); }, 0);
      });
    }
  }

  function focusCard(id) {
    const card = root && root.querySelector('[data-id="' + String(id).replace(/"/g, '') + '"]');
    if (!card) return;
    card.classList.add('is-highlight');
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(function () { card.classList.remove('is-highlight'); }, 1800);
  }

  function bindRoot() {
    if (!root) return;
    root.addEventListener('click', function (event) {
      const target = event.target.closest ? event.target.closest('[data-wish-action]') : null;
      if (!target || !root.contains(target)) return;
      const action = target.getAttribute('data-wish-action');
      const id = target.getAttribute('data-id');
      if (action === 'add') {
        if (wishesOf().length >= SL.Store.MAX_WISHES) {
          SL.UI.toast('最多留 ' + SL.Store.MAX_WISHES + ' 个心愿，先完成或删掉一个。', { tone: 'warn' });
          return;
        }
        openDialogFor(null);
        return;
      }
      if (action === 'help') {
        const help = SL.UI.q('#wish-help');
        if (help) SL.UI.openDialog(help);
        return;
      }
      if (action === 'expand') {
        expanded = true;
        render();
        return;
      }
      if (action === 'collapse') {
        expanded = false;
        render();
        return;
      }
      if (action === 'focus-ready') {
        const ready = wishesOf().find(function (wish) {
          return progressOf(wish).status === 'ready';
        });
        if (ready) {
          expanded = true;
          render();
          window.setTimeout(function () { focusCard(ready.id); }, 0);
        }
        return;
      }
      if (!id) return;
      if (action === 'edit') {
        const wish = wishesOf().find(function (item) { return item.id === id; });
        if (wish) openDialogFor(wish);
        return;
      }
      if (action === 'up' || action === 'down') {
        SL.Store.reorderWish(id, action === 'up' ? -1 : 1);
        render();
        return;
      }
      if (action === 'delete') {
        const wish = wishesOf().find(function (item) { return item.id === id; });
        if (!wish) return;
        if (!window.confirm('删掉「' + wish.title + '」？')) return;
        SL.Store.removeWish(id);
        SL.UI.toast('心愿已删掉。');
        render();
        return;
      }
      if (action === 'claim') {
        try {
          SL.Store.updateWish(id, { claimedAt: Date.now() });
          SL.UI.toast('礼物已领取，记得对自己好一点。');
          render();
        } catch (err) {
          SL.UI.toast('没有领取成功，再试一次。', { tone: 'warn' });
        }
      }
    });
  }

  function mount() {
    root = SL.UI.q('#wishlist');
    if (!root) return;
    if (root.getAttribute('data-wish-mounted') === '1') {
      render();
      return;
    }
    root.setAttribute('data-wish-mounted', '1');
    const expandBtn = SL.UI.q('#wish-expand', root);
    if (expandBtn) {
      expandBtn.addEventListener('click', function () {
        expanded = !expanded;
        render();
      });
    }
    bindRoot();
    bindForm();
    bindHelp();
    bindCelebrate();
    render();
  }

  SL.WishUI = {
    mount: mount,
    refresh: render,
  };
})();
