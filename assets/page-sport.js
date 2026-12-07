/* 星练 Starlog · 运动专属页（最小占位）
   Phase 12 只保证入口不 404，并让自定义运动的名字 / 指标 / 记录入口能打开；
   趋势、分布和记录列表留到 Phase 13。 */
(function () {
  'use strict';
  const SL = (window.SL = window.SL || {});
  const LABELS = { strength: '力量', incline: '爬坡', swim: '游泳', run: '跑步', yoga: '普拉提 · 瑜伽' };

  function q(sel) {
    return document.querySelector(sel);
  }

  function text(node, value) {
    if (node) node.textContent = value;
  }

  function safeType() {
    const params = new URLSearchParams(window.location.search);
    const type = String(params.get('type') || '').trim();
    const id = String(params.get('id') || '').trim();
    return { type: type || 'strength', id: id };
  }

  function init() {
    if (document.body.getAttribute('data-page') !== 'sport') return;
    if (!SL.Store || !SL.UI) return;
    const query = safeType();
    const title = q('[data-sport-title]');
    const sub = q('[data-sport-sub]');
    const emptyTitle = q('[data-sport-empty-title]');
    const emptyDesc = q('[data-sport-empty-desc]');
    const action = q('[data-sport-action]');
    let name = LABELS[query.type] || '';
    let custom = null;

    if (query.type === 'custom') {
      custom = query.id ? SL.Store.getCustomType(query.id) : null;
      if (!custom) {
        text(title, '这个自定义运动不在了');
        text(sub, '可能被删除了。去设置里看看还有哪些自定义运动。');
        text(emptyTitle, '先建一个自定义运动');
        text(emptyDesc, '比如羽毛球、攀岩或骑行，定义自己的指标后再回来记录。');
        if (action) {
          action.textContent = '去设置';
          action.href = 'settings.html#ct-manager';
        }
        return;
      }
      name = custom.name;
    }

    text(title, name || '运动专属页');
    text(
      sub,
      custom
        ? '这是「' + custom.name + '」的专属页。现在可以先记录，趋势墙会在后续版本接上。'
        : '上面是趋势，下面是每一次记录。现在先占个位，趋势墙会在后续版本接上。'
    );
    text(emptyTitle, custom ? '还没有记录' : '从看板的方块进来');
    text(
      emptyDesc,
      custom
        ? '先记一次，之后这里会放「' + custom.name + '」的趋势和记录。'
        : '力量、爬坡、游泳、跑步和自定义运动，每个都有自己的趋势图、分布图和记录列表。'
    );
    if (action) {
      action.textContent = custom ? '记一次' : '回看板';
      action.href = custom
        ? 'log.html?type=custom&customTypeId=' + encodeURIComponent(custom.id)
        : 'index.html';
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  SL.Sport = { init: init };
})();
