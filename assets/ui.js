/* ==========================================================================
   星练 Starlog · UI 基础层
   负责：转义 / 数字格式化 / 图标精灵 / 小星 / 应用外壳 / toast / dialog
   被谁用：所有页面脚本与静态 HTML 里的 data-icon / data-mascot 占位
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const VERSION = '0.1.0';

  /* ---------- 1. 小工具 ---------- */
  const q = (sel, root) => (root || document).querySelector(sel);
  const qa = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[ch]));
  }

  const pad2 = (n) => (n < 10 ? '0' + n : String(n));
  const isNum = (n) => typeof n === 'number' && isFinite(n);

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  /* ---------- 2. 数字格式 ---------- */
  const fmt = {
    int(n) {
      if (!isNum(n)) return '—';
      return Math.round(n).toLocaleString('zh-CN');
    },
    num(n, digits) {
      if (!isNum(n)) return '—';
      return n.toFixed(digits == null ? 1 : digits);
    },
    km(n) {
      if (!isNum(n)) return '—';
      return `${n.toFixed(1)} km`;
    },
    kg(n) {
      if (!isNum(n)) return '—';
      return `${Math.round(n).toLocaleString('zh-CN')} kg`;
    },
    pace(minPerKm) {
      if (!isNum(minPerKm) || minPerKm <= 0) return '—';
      const total = Math.round(minPerKm * 60);
      const m = Math.floor(total / 60);
      const s = total % 60;
      return `${m}'${pad2(s)}"/km`;
    },
    dur(min) {
      if (!isNum(min)) return '—';
      const total = Math.round(min);
      if (total < 60) return `${total} 分`;
      const h = Math.floor(total / 60);
      const m = total % 60;
      return m ? `${h} 小时 ${m} 分` : `${h} 小时`;
    },
    durShort(min) {
      if (!isNum(min)) return '—';
      return `${+((min / 60).toFixed(1))} h`;
    },
    hr(n) {
      if (!isNum(n)) return '—';
      return `${Math.round(n)} bpm`;
    },
    kcal(n) {
      if (!isNum(n)) return '—';
      return `${Math.round(n).toLocaleString('zh-CN')} kcal`;
    },
    pct(n) {
      if (!isNum(n)) return '—';
      return `${Math.round(n)}%`;
    },
    stars(n) {
      if (!isNum(n)) return '—';
      const on = clamp(Math.round(n), 0, 5);
      return '★'.repeat(on) + '☆'.repeat(5 - on);
    },
    weight(n) {
      if (!isNum(n) || n <= 0) return '自重';
      return `${+n.toFixed(1)} kg`;
    },
  };

  /* ---------- 3. 日期小工具 ---------- */
  const WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];

  function todayYmd() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function ymd(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function parseYmd(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || ''));
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0);
    if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) {
      return null;
    }
    return d;
  }

  function todayLabel() {
    const d = new Date();
    return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 · 周${WEEK_CN[d.getDay()]}`;
  }

  /* ---------- 4. 图标 ---------- */
  const ICONS = {
    home: '<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    settings:
      '<path d="M4 7h8M17 7h3M4 17h3M9 17h11"/><circle cx="15" cy="7" r="2.2"/><circle cx="7" cy="17" r="2.2"/>',
    calendar:
      '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3.5v3M16 3.5v3"/><path d="M7.5 13.5h2M12 13.5h2M16.5 13.5h2M7.5 17h2M12 17h2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    flame:
      '<path d="M12 3.2c.5 3-1.4 4.3-2.6 5.7C8 10.6 7.5 12.3 7.5 14a4.5 4.5 0 0 0 9 0c0-2.2-1.2-3.6-2.2-4.6-.8 1-1.6 1.5-2.3 1.6.6-2.6.2-5.6 0-7.5Z"/>',
    heart:
      '<path d="M20.8 8.6a5 5 0 0 0-8.8-3 5 5 0 0 0-8.8 3c0 5.3 8.8 10.4 8.8 10.4s8.8-5.1 8.8-10.4Z"/>',
    star: '<path d="M12 3.2l2.7 5.9 6.3.7-4.7 4.3 1.3 6.3L12 17.4l-5.6 3 1.3-6.3-4.7-4.3 6.3-.7z" fill="currentColor" stroke="none"/>',
    'star-o':
      '<path d="M12 3.2l2.7 5.9 6.3.7-4.7 4.3 1.3 6.3L12 17.4l-5.6 3 1.3-6.3-4.7-4.3 6.3-.7z"/>',
    'chevron-left': '<path d="M14.5 6.5 9 12l5.5 5.5"/>',
    'chevron-right': '<path d="M9.5 6.5 15 12l-5.5 5.5"/>',
    'arrow-left': '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    download: '<path d="M12 4v10M8 10.5l4 4 4-4M4.5 19.5h15"/>',
    upload: '<path d="M12 15V5M8 8.5l4-4 4 4M4.5 19.5h15"/>',
    trash:
      '<path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.9 12.2a1 1 0 0 0 1 .8h7.2a1 1 0 0 0 1-.8L17.5 7M10 11v5M14 11v5"/>',
    edit:
      '<path d="M4.5 19.5l4.4-.9L19.4 8.1a2.1 2.1 0 0 0 0-3l-1.5-1.5a2.1 2.1 0 0 0-3 0L4.4 14.1z"/><path d="M13.5 5.5l5 5"/>',
    dumbbell: '<path d="M6.5 8.5v7M4 9.5v5M17.5 8.5v7M20 9.5v5M6.5 12h11"/>',
    mountain: '<path d="M3 20h18L13.5 6 9.5 13l-2.2-2.6L3 20Z"/>',
    wave:
      '<path d="M2.5 9c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.4 2M2.5 14c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.4 2M2.5 19c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.4 2"/>',
    footprint:
      '<ellipse cx="9" cy="8" rx="3" ry="4.2" transform="rotate(-18 9 8)"/><ellipse cx="15" cy="16" rx="3" ry="4.2" transform="rotate(-18 15 16)"/>',
    sparkle:
      '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" fill="currentColor" stroke="none"/><path d="M18.5 16.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="currentColor" stroke="none"/>',
    sun:
      '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.2 5.2l1.9 1.9M16.9 16.9l1.9 1.9M18.8 5.2l-1.9 1.9M7.1 16.9l-1.9 1.9"/>',
    'cloud-sun':
      '<path d="M8.5 17.5h8.9a3.4 3.4 0 0 0 .3-6.8 5 5 0 0 0-9.6 1.2 2.9 2.9 0 0 0 .4 5.6Z"/><path d="M7 5.5V3.6M3.6 8H1.7M4.6 4.1 3.3 2.8M9.4 4.1l1.3-1.3"/>',
    cloud:
      '<path d="M7 16.5h10.2a3.8 3.8 0 0 0 .4-7.6 5.6 5.6 0 0 0-10.8 1.4A3.2 3.2 0 0 0 7 16.5Z"/>',
    rain:
      '<path d="M7 15.5h10.2a3.8 3.8 0 0 0 .4-7.6 5.6 5.6 0 0 0-10.8 1.4A3.2 3.2 0 0 0 7 15.5Z"/><path d="M8.5 18.5l-.7 2.2M12.5 18.5l-.7 2.2M16.5 18.5l-.7 2.2"/>',
    storm:
      '<path d="M7 15.5h10.2a3.8 3.8 0 0 0 .4-7.6 5.6 5.6 0 0 0-10.8 1.4A3.2 3.2 0 0 0 7 15.5Z"/><path d="M13 17.5l-2.2 3.6h2.4l-1.6 2.6"/>',
    snow:
      '<path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9M12 6l-2-2M12 6l2-2M12 18l-2 2M12 18l2 2"/>',
    fog: '<path d="M4 8h16M2.5 12h19M4 16h16M6 20h12"/>',
    pin: '<path d="M12 21s6.5-6.3 6.5-11a6.5 6.5 0 1 0-13 0C5.5 14.7 12 21 12 21Z"/><circle cx="12" cy="10" r="2.4"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    more: '<circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
    droplet:
      '<path d="M12 3.5c3 3.6 5.5 6.4 5.5 9.3A5.5 5.5 0 0 1 6.5 12.8C6.5 9.9 9 7.1 12 3.5Z"/>',
    bolt: '<path d="M13.5 2.5 5 13.5h5.5l-1 8L19 10h-5.5z"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    chart: '<path d="M4 19.5V13M9.3 19.5V8.5M14.7 19.5v-4M20 19.5V5"/>',
  };

  function icon(name, extraClass) {
    if (!ICONS[name]) {
      if (window.console) console.warn('[starlog] 未知图标:', name);
      return '';
    }
    const cls = extraClass ? ` ${extraClass}` : '';
    return `<svg class="icon${cls}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;
  }

  function ensureSprite() {
    if (document.getElementById('sl-sprite')) return;
    const symbols = Object.keys(ICONS)
      .map((name) => `<symbol id="i-${name}" viewBox="0 0 24 24">${ICONS[name]}</symbol>`)
      .join('');
    document.body.insertAdjacentHTML(
      'afterbegin',
      `<svg id="sl-sprite" aria-hidden="true" focusable="false" style="display:none">${symbols}</svg>`
    );
  }

  /* ---------- 5. 小星 ---------- */
  const STAR_PATH =
    'M60 16 L69.11 39.46 L94.24 40.88 L74.74 56.79 L81.16 81.12 L60 67.5 L38.84 81.12 L45.26 56.79 L25.76 40.88 L50.89 39.46 Z';

  const M_LEGS = '<path class="m-limb" d="M55 97 L53 107"/><path class="m-limb" d="M65 97 L67 107"/>';
  const M_BODY = '<rect class="m-body" x="47" y="76" width="26" height="22" rx="10"/>';
  const M_HEAD = `<path class="m-star" d="${STAR_PATH}"/>`;
  const M_EYES = '<circle class="m-face" cx="51.5" cy="52" r="2.9"/><circle class="m-face" cx="68.5" cy="52" r="2.9"/>';
  const M_SMILE = '<path class="m-line" d="M52 60 Q60 66.5 68 60"/>';

  const MASCOTS = {
    idle: `${M_LEGS}
      <path class="m-limb" d="M49 86 L37 94"/><circle class="m-hand" cx="36" cy="95" r="2.6"/>
      <path class="m-limb" d="M71 86 L83 94"/><circle class="m-hand" cx="84" cy="95" r="2.6"/>
      ${M_BODY}${M_HEAD}${M_EYES}${M_SMILE}`,
    cheer: `<path class="m-limb" d="M54 97 L48 107"/><path class="m-limb" d="M66 97 L72 107"/>
      <path class="m-limb" d="M48 84 L28 60"/><circle class="m-hand" cx="27" cy="58" r="2.8"/>
      <path class="m-limb" d="M72 84 L92 60"/><circle class="m-hand" cx="93" cy="58" r="2.8"/>
      ${M_BODY}${M_HEAD}
      <path class="m-line" d="M46.5 53 Q51.5 48 56.5 53"/><path class="m-line" d="M63.5 53 Q68.5 48 73.5 53"/>
      <ellipse class="m-face" cx="60" cy="61" rx="4.6" ry="5.6"/>
      <path class="m-spark" d="M22 32l1.2 3.2 3.2 1.2-3.2 1.2L22 41l-1.2-3.2L17.6 36.6l3.2-1.2z"/>
      <path class="m-spark" d="M98 26l1 2.7 2.7 1-2.7 1-1 2.7-1-2.7-2.7-1 2.7-1z"/>`,
    sleep: `${M_LEGS}
      <path class="m-limb" d="M51 87 L41 97"/><circle class="m-hand" cx="40" cy="98" r="2.4"/>
      <path class="m-limb" d="M69 87 L79 97"/><circle class="m-hand" cx="80" cy="98" r="2.4"/>
      ${M_BODY}${M_HEAD}
      <path class="m-line" d="M47 52 Q51.5 56 56 52"/><path class="m-line" d="M64 52 Q68.5 56 73 52"/>
      <path class="m-line" d="M57 61 Q60 63 63 61"/>
      <path class="m-z" d="M82 32h7l-7 7h7"/><path class="m-z" d="M91 22h5.5l-5.5 5.5h5.5"/>
      <path class="m-z" d="M98 14h4l-4 4h4"/>`,
    think: `${M_LEGS}
      <path class="m-limb" d="M48 86 L37 94"/><circle class="m-hand" cx="36" cy="95" r="2.6"/>
      <path class="m-limb" d="M72 86 L88 74 L76 62"/><circle class="m-hand" cx="75" cy="61" r="2.6"/>
      ${M_BODY}${M_HEAD}${M_EYES}
      <path class="m-line" d="M56 61h8"/>
      <path class="m-spark" d="M94 34l1.3 3.4 3.4 1.3-3.4 1.3L94 43.4l-1.3-3.4-3.4-1.3 3.4-1.3z"/>`,
  };

  function mascot(state, size) {
    const key = MASCOTS[state] ? state : 'idle';
    const s = size || 120;
    return `<svg class="mascot mascot--${key} mascot--float" width="${s}" height="${s}" viewBox="0 0 120 120" role="img" aria-label="小星">${MASCOTS[key]}</svg>`;
  }

  /* ---------- 6. 应用外壳 ---------- */
  const NAV = [
    { id: 'home', href: 'index.html', label: '看板', icon: 'home' },
    { id: 'log', href: 'log.html', label: '记录', icon: 'plus' },
    { id: 'settings', href: 'settings.html', label: '设置', icon: 'settings' },
  ];

  const ACTIVE_OF = { sport: 'home', day: 'home' };

  function navLinks(active) {
    return NAV.map(
      (item) =>
        `<a class="navlink" href="${item.href}"${active === item.id ? ' aria-current="page"' : ''}>${icon(item.icon)}<span>${item.label}</span></a>`
    ).join('');
  }

  function renderShell(page) {
    const active = ACTIVE_OF[page] || page;
    const rail = q('#sl-rail');
    const topbar = q('#sl-topbar');
    const tabbar = q('#sl-tabbar');

    if (rail) {
      rail.innerHTML = `
        <a class="brand" href="index.html" aria-label="星练 · 回看板">
          <span class="brand__mark">${icon('sparkle')}</span>
          <span class="brand__text"><strong>星练</strong><small>Starlog</small></span>
        </a>
        <nav class="rail__nav" aria-label="主导航">${navLinks(active)}</nav>
        <p class="rail__foot"><strong>练一次，亮一颗星。</strong>v${VERSION} · 本地记录</p>`;
    }

    if (topbar) {
      topbar.innerHTML = `
        <a class="brand" href="index.html" aria-label="星练 · 回看板">
          <span class="brand__mark">${icon('sparkle')}</span>
          <span class="brand__text"><strong>星练</strong><small>Starlog</small></span>
        </a>
        <nav class="topbar__nav" aria-label="主导航">${navLinks(active)}</nav>
        <a class="btn btn--primary btn--sm" href="log.html">${icon('plus')}记录</a>`;
    }

    if (tabbar) {
      tabbar.innerHTML = `
        <a class="tab" href="index.html"${active === 'home' ? ' aria-current="page"' : ''}>${icon('home')}<span>看板</span></a>
        <a class="tab tab--record" href="log.html"${active === 'log' ? ' aria-current="page"' : ''}>
          <span class="tab__plus">${icon('plus')}</span><span>记录</span>
        </a>
        <a class="tab" href="settings.html"${active === 'settings' ? ' aria-current="page"' : ''}>${icon('settings')}<span>设置</span></a>`;
    }
  }

  /* ---------- 7. Toast / Dialog ---------- */
  let toastTimer = 0;

  function toast(message, options) {
    const node = q('#sl-toast');
    if (!node) return;
    const opts = options || {};
    node.textContent = message;
    node.dataset.tone = opts.tone || 'default';
    node.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => node.classList.remove('is-on'), opts.duration || 2600);
  }

  function openDialog(target) {
    const node = typeof target === 'string' ? q(target) : target;
    if (!node) return null;
    if (typeof node.showModal === 'function') node.showModal();
    else node.setAttribute('open', '');
    return node;
  }

  function closeDialog(target) {
    const node = typeof target === 'string' ? q(target) : target;
    if (!node) return;
    if (typeof node.close === 'function') node.close();
    else node.removeAttribute('open');
  }

  function bindDialogs() {
    qa('dialog').forEach((dialog) => {
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) closeDialog(dialog);
      });
    });
  }

  /* ---------- 8. 挂载 ---------- */
  function fillPlaceholders() {
    qa('[data-icon]').forEach((node) => {
      node.innerHTML = icon(node.getAttribute('data-icon'));
    });
    qa('[data-mascot]').forEach((node) => {
      const size = parseInt(node.getAttribute('data-size'), 10) || 96;
      node.innerHTML = mascot(node.getAttribute('data-mascot'), size);
    });
    qa('[data-ui="today"]').forEach((node) => {
      node.textContent = todayLabel();
    });
  }

  function mount() {
    ensureSprite();
    fillPlaceholders();
    renderShell(document.body.getAttribute('data-page') || '');
    bindDialogs();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  SL.UI = {
    version: VERSION,
    q,
    qa,
    esc,
    icon,
    mascot,
    shell: renderShell,
    toast,
    openDialog,
    closeDialog,
    fmt,
    todayYmd,
    ymd,
    parseYmd,
    todayLabel,
    clamp,
  };
})();
