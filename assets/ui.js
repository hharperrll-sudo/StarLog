/* ==========================================================================
   星练 Starlog · UI 基础层
   负责：转义 / 数字格式化 / 图标精灵 / 抠图公仔 / 星人脸 / 外壳 / toast / dialog
   被谁用：所有页面脚本与静态 HTML 里的 data-icon / data-art / data-face 占位

   视觉说明（v1.2 浅色底）：
   - 主形象是 assets/star/ 里的透明底抠图公仔，只写 data-art="magic"，由本文件补 <img>；
   - 图没到位时换成虚线占位（art--pending），不留破图，也不假装有图；
   - 7 天小头像用 starFace 的内联 SVG；旧的 starPerson 九姿势已退役。
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const VERSION = '0.3.0';

  /* ---------- 1. 小工具 ---------- */
  const q = (sel, root) => (root || document).querySelector(sel);
  const qa = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const pad2 = (n) => (n < 10 ? '0' + n : String(n));
  const isNum = (n) => typeof n === 'number' && isFinite(n);

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[ch]));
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

  function ymd(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function todayYmd() {
    return ymd(new Date());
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
    copy:
      '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    shield:
      '<path d="M12 3l7 3v5c0 4.5-3 7.5-7 10-4-2.5-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
    table:
      '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 10h17M9 10v9M15 10v9"/>',
    help:
      '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.3a2.6 2.6 0 1 1 3.6 2.4c-.8.4-1.1 1-1.1 2"/><path d="M12 17h.01"/>',
    lock:
      '<rect x="4.5" y="10" width="15" height="10" rx="2"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/>',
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
    bike:
      '<circle cx="6" cy="17" r="3.2"/><circle cx="18" cy="17" r="3.2"/><path d="M6 17l4-6h5l3 6M10 11l2-3h3M14.5 8H17"/>',
    jump:
      '<path d="M8 4v7a4 4 0 0 0 8 0V4"/><path d="M6 4h4M14 4h4"/><path d="M12 15v5"/>',
    climb:
      '<path d="M4 20l5-12 4 7 2-4 5 9z"/><path d="M9 8l2-4 2 3"/>',
    stretch:
      '<circle cx="12" cy="4.5" r="2"/><path d="M12 7v5M12 12l-4 6M12 12l4 6M7 9l5 1 5-1"/>',
    basketball:
      '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5v17M6 6c3.5 3 3.5 9 0 12M18 6c-3.5 3-3.5 9 0 12"/>',
    tennis:
      '<circle cx="12" cy="12" r="8.5"/><path d="M5 8c6 0 10 4 10 10M19 16c-6 0-10-4-10-10"/>',
    badminton:
      '<path d="M4 4l7 7M8 3l5 8M13 2l3 9"/><path d="M4 4l3 3M8 3l2 4M13 2l1 5"/><circle cx="16.5" cy="16.5" r="3.5"/>',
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

  /* ---------- 5. 抠图公仔 ---------- */
  /* 22 张透明底 PNG：角色 / 训练专用 / 3 张界面插图。路径集中在这里；页面只写 data-art="magic"。 */
  const ART = SL.CATALOG && SL.CATALOG.artSrc
    ? SL.CATALOG.artSrc
    : {
        magic: 'assets/star/magic.png',
        sunny: 'assets/star/sunny.png',
        dreamcatcher: 'assets/star/dreamcatcher.png',
        gift: 'assets/star/gift.png',
        letter: 'assets/star/letter.png',
        fortune: 'assets/star/fortune.png',
        hug: 'assets/star/hug.png',
        apple: 'assets/star/apple.png',
        bread: 'assets/star/bread.png',
        run: 'assets/star/run.png',
        cheers: 'assets/star/cheers.png',
        curious: 'assets/star/curious.png',
        lightup: 'assets/star/lightup.png',
        yoga: 'assets/star/yoga.png',
        chest: 'assets/star/chest.png',
        legs: 'assets/star/legs.png',
        back: 'assets/star/back.png',
        shoulders: 'assets/star/shoulders.png',
        incline: 'assets/star/incline.png',
        'wish-candy': 'assets/star/wish-candy.png',
        'photo-smile': 'assets/star/photo-smile.png',
        'import-slow': 'assets/star/import-slow.png',
      };

  /* 按高度分档：每只公仔胖瘦不同，按宽度统一会变形 */
  const ART_H = { sm: 88, md: 132, lg: 188 };

  function artSize(size) {
    return ART_H[size] ? size : 'md';
  }

  /* 返回 <img> 字符串；图还没到位由 hydrateArt() 换成占位 */
  function art(key, options) {
    const opts = options || {};
    if (!ART[key]) {
      if (window.console) console.warn('[starlog] 未知公仔:', key);
      return '';
    }
    const size = artSize(opts.size);
    if (MISSING[key]) return pending(key, size);
    return (
      `<img class="art art--${size}" src="${ART[key]}" alt="" aria-hidden="true"` +
      ` height="${ART_H[size]}" loading="${opts.eager ? 'eager' : 'lazy'}" decoding="async" data-art="${esc(key)}">`
    );
  }

  /* 缺图占位：虚线框里写角色名，一眼看出是图没到，不是设计成一条线 */
  function pending(key, size) {
    const s = artSize(size);
    return `<span class="art art--${s} art--pending" aria-hidden="true">缺图<br>${esc(key)}</span>`;
  }

  function swapPending(img) {
    const key = img.getAttribute('data-art') || '';
    const size = (img.className.match(/art--(sm|md|lg)/) || [])[1] || 'md';
    const placeholder = document.createElement('span');
    placeholder.innerHTML = pending(key, size);
    img.replaceWith(placeholder.firstChild);
  }

  /* 已经确认缺图的角色，后面直接出占位，不用再试一次 */
  const MISSING = Object.create(null);

  /* img 加载失败 / 文件不存在时换成占位。
     lazy 图在屏幕外不会发请求，此时 complete/naturalWidth 不能当作缺图证据；
     等它进入视口后真实加载失败，error 事件会负责换占位。 */
  function hydrateArt(root) {
    qa('.art[data-art]', root || document).forEach((img) => {
      if (!(img instanceof HTMLImageElement)) return;
      const key = img.getAttribute('data-art');
      let retried = false;
      img.addEventListener('error', () => {
        /* 本地文件/网络偶发一次失败时，先重试一次再认缺图，避免把可用的图换成占位。 */
        if (!retried && img.isConnected) {
          retried = true;
          const src = img.getAttribute('src');
          if (src) {
            setTimeout(() => {
              if (img.isConnected) img.src = src + (src.indexOf('?') >= 0 ? '&' : '?') + 'retry=1';
            }, 350);
            return;
          }
        }
        swapPending(img);
      });
      if (MISSING[key] || (img.loading !== 'lazy' && img.complete && img.naturalWidth === 0)) {
        swapPending(img);
      }
    });
  }

  /* ---------- 6. 星人脸（7 天小头像） ---------- */
  /* 照着星练公仔的脸画的迷你 SVG：杏桃兜帽 + 奶油星脸 + 星形瞳孔 + 腮红。
     同一套几何，只换兜帽色；睁眼 = 练了，闭眼 = 没练。 */
  const TONES = {
    astar: { hood: '#F5A85C', deep: '#D8863C', face: '#FFF9EC', cheek: '#EE8E78', ink: '#3C2712' },
    tuanzi: { hood: '#EE8E78', deep: '#D87760', face: '#FFF3E8', cheek: '#E06868', ink: '#3F1F16' },
    shanshan: { hood: '#86BE6F', deep: '#6BA354', face: '#F8FBEF', cheek: '#EE8E78', ink: '#23301A' },
  };

  /* 36×36 画布里的一颗五角星（外径 10、内径 6） */
  const FACE_STAR_D = 'M18 7.5L21.7 12.9 28 14.8 24 19.9 24 26.5 18 24.3 12 26.5 12 19.9 8 14.8 14.3 12.9Z';

  function toneVars(c) {
    return (
      `--p-hood:${c.hood};--p-deep:${c.deep};--p-face:${c.face};` +
      `--p-cheek:${c.cheek};--p-ink:${c.ink}`
    );
  }

  function starFace(state, options) {
    const opts = options || {};
    const c = TONES[opts.tone] || TONES.astar;
    const done = state === 'done' || state === 'on';
    const eyes = done
      ? '<circle class="p-ink" cx="14.4" cy="16.6" r="1.7"/><circle class="p-ink" cx="21.6" cy="16.6" r="1.7"/>'
      : '<path class="p-line" d="M12.6 16.8q1.8 1.9 3.6 0M19.8 16.8q1.8 1.9 3.6 0" stroke-width="1.5"/>';
    return (
      `<svg class="face${done ? ' is-done' : ''}" viewBox="0 0 36 36" style="${toneVars(c)}"` +
      ' aria-hidden="true" focusable="false">' +
      '<circle class="p-hood" cx="18" cy="18.5" r="16"/>' +
      `<path class="p-rim" d="${FACE_STAR_D}" stroke-width="6"/>` +
      `<path class="p-face-star" d="${FACE_STAR_D}" stroke-width="3"/>` +
      eyes +
      '<ellipse class="p-cheek" cx="11.6" cy="20.6" rx="1.9" ry="1.2"/>' +
      '<ellipse class="p-cheek" cx="24.4" cy="20.6" rx="1.9" ry="1.2"/>' +
      '<path class="p-line" d="M16.6 20.8q1.4 1.3 2.8 0" stroke-width="1.4"/>' +
      (done ? '<path class="p-spark" d="M29 6l1 2.7 2.7 1-2.7 1-1 2.7-1-2.7-2.7-1 2.7-1z"/>' : '') +
      '</svg>'
    );
  }

  /* ---------- 7. 应用外壳 ---------- */
  const NAV = [
    { id: 'home', href: 'index.html', label: '看板', icon: 'home' },
    { id: 'log', href: 'log.html', label: '记录', icon: 'plus' },
    { id: 'settings', href: 'settings.html', label: '设置', icon: 'settings' },
  ];

  /* 运动页 / 当天页都是「从看板点进去的」，导航上仍高亮看板 */
  const ACTIVE_OF = { sport: 'home', day: 'home', import: 'settings' };

  function navLinks(active, skipId) {
    return NAV.filter(function (item) { return item.id !== skipId; }).map(
      (item) =>
        `<a class="navlink" href="${item.href}"${active === item.id ? ' aria-current="page"' : ''}>${icon(item.icon)}<span>${item.label}</span></a>`
    ).join('');
  }

  function brand() {
    return (
      '<a class="brand" href="index.html" aria-label="星练 · 回看板">' +
      `<span class="brand__mark">${icon('sparkle')}</span>` +
      '<span class="brand__text"><strong>星练</strong><small>Starlog</small></span>' +
      '</a>'
    );
  }

  function renderShell(page) {
    const active = ACTIVE_OF[page] || page;
    const rail = q('#sl-rail');
    const topbar = q('#sl-topbar');
    const tabbar = q('#sl-tabbar');

    if (rail) {
      rail.innerHTML =
        brand() +
        `<nav class="rail__nav" aria-label="主导航">${navLinks(active)}</nav>` +
        `<p class="rail__foot"><strong>练一次，亮一颗星。</strong>v${VERSION} · 本地记录</p>`;
    }

    if (topbar) {
      topbar.innerHTML =
        brand() +
        `<nav class="topbar__nav" aria-label="主导航">${navLinks(active, 'log')}</nav>` +
        `<a class="btn btn--primary btn--sm" href="log.html"${active === 'log' ? ' aria-current="page"' : ''}>${icon('plus')}记录</a>`;
    }

    if (tabbar) {
      tabbar.innerHTML =
        `<a class="tab" href="index.html"${active === 'home' ? ' aria-current="page"' : ''}>${icon('home')}<span>看板</span></a>` +
        `<a class="tab tab--record" href="log.html"${active === 'log' ? ' aria-current="page"' : ''}>` +
        `<span class="tab__plus">${icon('plus')}</span><span>记录</span></a>` +
        `<a class="tab" href="settings.html"${active === 'settings' ? ' aria-current="page"' : ''}>${icon('settings')}<span>设置</span></a>`;
    }
  }

  /* ---------- 7.5 天气（Phase 18） ---------- */
  const WEATHER_LABELS = {
    clear: '晴',
    partly: '多云',
    cloudy: '阴',
    overcast: '闷 / 霾',
    rain: '雨',
    storm: '雷雨',
    snow: '雪',
    fog: '雾',
  };
  const WEATHER_CODES = Object.keys(WEATHER_LABELS);
  const WMO_MAP = {
    0: 'clear',
    1: 'partly',
    2: 'partly',
    3: 'cloudy',
    45: 'fog',
    48: 'fog',
    51: 'rain', 53: 'rain', 55: 'rain', 56: 'rain', 57: 'rain',
    61: 'rain', 63: 'rain', 65: 'rain', 66: 'rain', 67: 'rain',
    71: 'snow', 73: 'snow', 75: 'snow', 77: 'snow',
    80: 'rain', 81: 'rain', 82: 'rain',
    85: 'snow', 86: 'snow',
    95: 'storm', 96: 'storm', 99: 'storm',
  };
  const WEATHER_GEO_KEY = 'starlog.weather.geo.v1';
  let geoCache = null;

  function mapWmo(code) {
    const n = Number(code);
    if (!isFinite(n)) return null;
    return WMO_MAP[Math.round(n)] || null;
  }

  function weatherLabel(code) {
    return WEATHER_LABELS[code] || '未知';
  }

  function readGeoCache() {
    if (geoCache) return geoCache;
    try {
      const raw = window.sessionStorage.getItem(WEATHER_GEO_KEY);
      if (raw) {
        const hit = JSON.parse(raw);
        const lat = Number(hit && hit.lat);
        const lon = Number(hit && hit.lon);
        if (isFinite(lat) && isFinite(lon)) {
          geoCache = { lat: lat, lon: lon };
          return geoCache;
        }
      }
    } catch (err) { /* 隐私模式 / file:// 下 sessionStorage 可能不可用 */ }
    return null;
  }

  function saveGeoCache(lat, lon) {
    geoCache = { lat: lat, lon: lon };
    try {
      window.sessionStorage.setItem(WEATHER_GEO_KEY, JSON.stringify(geoCache));
    } catch (err) { /* 不缓存也能用 */ }
  }

  function weatherError(reason, message) {
    const error = new Error(message || reason);
    error.reason = reason;
    return error;
  }

  function currentPosition() {
    return new Promise(function (resolve, reject) {
      if (!navigator.geolocation) {
        reject(weatherError('unsupported', '这台设备不支持定位'));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, function (error) {
        reject(weatherError(error && error.code === 1 ? 'denied' : 'timeout', error && error.message));
      }, { enableHighAccuracy: false, timeout: 2500, maximumAge: 600000 });
    });
  }

  /* 只请求 Open-Meteo；坐标四舍五入到 2 位再发出，不附带任何其他数据 */
  function fetchWeather() {
    const settings = SL.Store ? SL.Store.read().settings : { autoWeather: false };
    if (!settings || settings.autoWeather !== true) {
      return Promise.reject(weatherError('off', '设置里已关闭自动天气'));
    }
    const cached = readGeoCache();
    const position = cached ? Promise.resolve({ coords: { latitude: cached.lat, longitude: cached.lon } }) : currentPosition();
    return position.then(function (pos) {
      const lat = Math.round(Number(pos.coords.latitude) * 100) / 100;
      const lon = Math.round(Number(pos.coords.longitude) * 100) / 100;
      if (!isFinite(lat) || !isFinite(lon)) throw weatherError('unsupported', '定位结果不可用');
      saveGeoCache(lat, lon);
      const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(2) +
        '&longitude=' + lon.toFixed(2) + '&current=temperature_2m,weather_code&timezone=auto';
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      let timer = 0;
      const timed = new Promise(function (resolve, reject) {
        timer = window.setTimeout(function () {
          if (controller) controller.abort();
          reject(weatherError('timeout', '天气接口超时'));
        }, 2500);
      });
      const request = fetch(url, {
        signal: controller ? controller.signal : undefined,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
      }).then(function (response) {
        if (!response.ok) throw weatherError('network', '天气接口返回 ' + response.status);
        return response.json();
      }).then(function (json) {
        const current = (json && json.current) || {};
        const code = mapWmo(current.weather_code);
        const temp = Number(current.temperature_2m);
        if (!code) throw weatherError('weather', '没有读到天气');
        return {
          code: code,
          tempC: isFinite(temp) ? Math.round(temp * 10) / 10 : null,
          auto: true,
        };
      });
      return Promise.race([request, timed]).then(function (result) {
        clearTimeout(timer);
        return result;
      }, function (error) {
        clearTimeout(timer);
        throw error;
      });
    });
  }

  /* ---------- 8. Toast / Dialog ---------- */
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

  /* ---------- 9. 挂载 ---------- */
  function fillPlaceholders() {
    qa('[data-icon]').forEach((node) => {
      node.innerHTML = icon(node.getAttribute('data-icon'));
    });
    qa('[data-art]').forEach((node) => {
      node.innerHTML = art(node.getAttribute('data-art'), {
        size: node.getAttribute('data-size'),
        eager: node.classList.contains('card__title-art') || node.classList.contains('hero__art') || node.classList.contains('page-head__art'),
      });
    });
    qa('[data-face]').forEach((node) => {
      node.innerHTML = starFace(node.getAttribute('data-face'), {
        tone: node.getAttribute('data-tone'),
      });
    });
    qa('[data-ui="today"]').forEach((node) => {
      node.textContent = todayLabel();
    });
    hydrateArt();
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

  const MOODS = [
    { value: 1, emoji: '😞', label: '低落' },
    { value: 2, emoji: '😕', label: '有点累' },
    { value: 3, emoji: '😐', label: '一般' },
    { value: 4, emoji: '🙂', label: '不错' },
    { value: 5, emoji: '😄', label: '超好' },
  ];

  function moodEmoji(value) {
    const mood = MOODS[Math.round(Number(value)) - 1];
    return mood ? mood.emoji : '';
  }

  SL.UI = {
    version: VERSION,
    q,
    qa,
    esc,
    clamp,
    icon,
    ART,
    art,
    hydrateArt,
    starFace,
    shell: renderShell,
    toast,
    openDialog,
    closeDialog,
    fmt,
    WEATHER_LABELS,
    WEATHER_CODES,
    mapWmo,
    weatherLabel,
    fetchWeather,
    todayYmd,
    MOODS,
    moodEmoji,
    ymd,
    parseYmd,
    todayLabel,
  };
})();
