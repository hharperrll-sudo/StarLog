/* ==========================================================================
   星练 Starlog · UI 基础层
   负责：转义 / 数字格式化 / 图标精灵 / 星人小队 / 应用外壳 / toast / dialog
   被谁用：所有页面脚本与静态 HTML 里的 data-icon / data-person / data-face 占位
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const VERSION = '0.2.0';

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

  /* ---------- 5. 星人小队 ---------- */
  /* 三个兜帽星人共用一套几何，只换兜帽色、体型宽窄、道具；姿势 9 个。 */
  const PEOPLE = {
    astar: {
      hood: '#FFCF66', deep: '#DFA136', line: '#B4781C',
      face: '#FFF6E4', cheek: '#FF9F87', ink: '#3F2A0A', wide: 1.02,
    },
    tuanzi: {
      hood: '#FF9F87', deep: '#E2836B', line: '#B85C46',
      face: '#FFF3DC', cheek: '#FF7E8A', ink: '#402018', wide: 1.1,
    },
    shanshan: {
      hood: '#8EE3C4', deep: '#7ACFAF', line: '#3E9D80',
      face: '#FFF9EE', cheek: '#FF9F87', ink: '#123C33', wide: 0.95,
    },
  };

  /* 五角星脸：外径 27、内径 16.5，圆心 (60,52)，靠粗描边把尖角磨圆 */
  const STAR_D =
    'M60 25L69.7 38.6 85.7 43.7 75.7 57.1 75.9 73.8 60 68.5 44.1 73.8 44.3 57.1 34.3 43.7 50.3 38.6Z';
  const FACE_STAR_D = 'M18 7.5L21.7 12.9 28 14.8 24 19.9 24 26.5 18 24.3 12 26.5 12 19.9 8 14.8 14.3 12.9Z';

  const HOOD_D =
    'M60 15c1 6 8 8 15 13 13 8 18 21 18 32 0 12-15 22-33 22s-33-10-33-22c0-11 5-24 18-32 7-5 14-7 15-13Z';
  const CLOAK_D =
    'M38 76c-13 8-15 24-10 34 1 4 4 6 8 6h48c4 0 7-2 8-6 5-10 3-26-10-34Z';

  /* 脸：眼睛 / 腮红 / 嘴 */
  const EYES =
    '<circle class="p-ink" cx="51.5" cy="47" r="3.1"/><circle class="p-ink" cx="68.5" cy="47" r="3.1"/>';
  const EYES_HAPPY =
    '<path class="p-line" d="M48 48q3.5-4.2 7 0M65 48q3.5-4.2 7 0" stroke-width="2.7"/>';
  const EYES_SHUT =
    '<path class="p-line" d="M48 46.6q3.5 3.6 7 0M65 46.6q3.5 3.6 7 0" stroke-width="2.7"/>';
  const CHEEKS =
    '<ellipse class="p-cheek" cx="47" cy="55.5" rx="3.2" ry="2.2"/><ellipse class="p-cheek" cx="73" cy="55.5" rx="3.2" ry="2.2"/>';
  const MOUTH = '<path class="p-line" d="M56.6 57.6q3.4 3.2 6.8 0" stroke-width="2.4"/>';
  const MOUTH_OPEN = '<ellipse class="p-ink" cx="60" cy="58.6" rx="3" ry="3.6"/>';
  const MOUTH_FLAT = '<path class="p-line" d="M57 58.6h6" stroke-width="2.4"/>';
  const MOUTH_SLEEP = '<ellipse class="p-ink" cx="60" cy="58.4" rx="2.2" ry="2.8"/>';
  const GOGGLES =
    '<path class="p-line" d="M40 45h-6M80 45h6" stroke-width="3.2"/>' +
    '<circle class="p-goggle" cx="50" cy="47" r="5.6"/><circle class="p-goggle" cx="70" cy="47" r="5.6"/>' +
    '<circle class="p-goggle-hi" cx="48.4" cy="45.2" r="1.6"/>' +
    '<path class="p-line" d="M55.6 47h8.8" stroke-width="2.8"/>';

  const FACES = {
    smile: EYES + CHEEKS + MOUTH,
    happy: EYES_HAPPY + CHEEKS + MOUTH_OPEN,
    calm: EYES_SHUT + CHEEKS + MOUTH,
    sleep: EYES_SHUT + CHEEKS + MOUTH_SLEEP,
    flat: EYES + CHEEKS + MOUTH_FLAT,
    swim: GOGGLES + CHEEKS + MOUTH,
  };

  /* 腿 */
  const LEGS_STAND =
    '<path class="p-deep-line" d="M53 110v18M67 110v18" stroke-width="11"/>' +
    '<ellipse class="p-shoe" cx="52" cy="132" rx="8" ry="5"/><ellipse class="p-shoe" cx="68" cy="132" rx="8" ry="5"/>';
  const LEGS_WIDE =
    '<path class="p-deep-line" d="M52 110l-7 17M68 110l7 17" stroke-width="11"/>' +
    '<ellipse class="p-shoe" cx="44" cy="130" rx="8" ry="5" transform="rotate(-14 44 130)"/>' +
    '<ellipse class="p-shoe" cx="76" cy="130" rx="8" ry="5" transform="rotate(14 76 130)"/>';
  const LEGS_STRIDE =
    '<path class="p-deep-line" d="M52 108l-9 20M68 108l9 20" stroke-width="11"/>' +
    '<ellipse class="p-shoe" cx="42" cy="131" rx="8.5" ry="5" transform="rotate(-16 42 131)"/>' +
    '<ellipse class="p-shoe" cx="78" cy="131" rx="8.5" ry="5" transform="rotate(16 78 131)"/>';
  const LEGS_FOLD =
    '<ellipse class="p-shoe" cx="46" cy="127" rx="13" ry="6.5"/><ellipse class="p-shoe" cx="74" cy="127" rx="13" ry="6.5"/>';

  /* 手臂：一笔画到手腕，手单独画，方便被道具盖住 */
  const ARM = (d) => `<path class="p-deep-line" d="${d}" stroke-width="9"/>`;
  const HAND = (x, y, r) => `<circle class="p-face" cx="${x}" cy="${y}" r="${r || 5}"/>`;

  const POSES = {
    wave: {
      face: 'smile',
      body:
        LEGS_STAND +
        ARM('M40 84c-9 8-12 18-12 26') +
        HAND(28, 112) +
        ARM('M80 84c10-8 16-24 19-42') +
        HAND(100, 42),
    },
    cheer: {
      face: 'happy',
      body:
        LEGS_WIDE +
        ARM('M40 84C24 78 15 60 14 40') +
        ARM('M80 84c16-6 25-24 26-44') +
        HAND(14, 36) +
        HAND(106, 36),
      front:
        '<path class="p-spark" d="M20 12l1.6 4.4 4.4 1.6-4.4 1.6L20 24l-1.6-4.4L14 18l4.4-1.6Z"/>' +
        '<path class="p-spark" d="M104 14l1.4 3.8 3.8 1.4-3.8 1.4-1.4 3.8-1.4-3.8-3.8-1.4 3.8-1.4Z"/>' +
        '<path class="p-spark" d="M110 62l1 2.7 2.7 1-2.7 1-1 2.7-1-2.7-2.7-1 2.7-1Z"/>',
    },
    lift: {
      face: 'smile',
      body: LEGS_STAND + ARM('M40 84c-8 8-9 16-7 22') + HAND(34, 108) + ARM('M80 84c11-14 17-36 19-52'),
      front:
        '<rect class="p-metal-dark" x="83" y="17" width="11" height="27" rx="4.5"/>' +
        '<rect class="p-metal-dark" x="107" y="17" width="11" height="27" rx="4.5"/>' +
        '<rect class="p-metal" x="90" y="28" width="22" height="4.5" rx="2.25"/>' +
        HAND(101, 30, 4.6),
    },
    run: {
      face: 'smile',
      body:
        LEGS_STRIDE +
        ARM('M40 84c-10-4-18-12-22-20') +
        ARM('M80 84c10-8 16-18 18-30') +
        HAND(18, 70) +
        HAND(98, 58),
      front:
        '<path class="p-run-line" d="M44 43L60 31 76 43" stroke-width="5"/>' +
        '<circle class="p-dust" cx="16" cy="133" r="3.6"/><circle class="p-dust" cx="24" cy="128" r="2.6"/>',
    },
    swim: {
      face: 'swim',
      body:
        LEGS_FOLD +
        ARM('M40 84c-10 2-18 2-26-2') +
        HAND(13, 82) +
        ARM('M80 84c10 2 18 2 26-2'),
      front:
        '<path class="p-swim-fill" fill-rule="evenodd" d="M15 101a45 15 0 1 0 90 0a45 15 0 1 0-90 0M35 101a25 8 0 1 0 50 0a25 8 0 1 0-50 0"/>' +
        '<path class="p-swim-line" d="M32 91a43 13 0 0 1 12-4M98 95a43 13 0 0 1-9 5" stroke-width="4"/>' +
        HAND(107, 82),
    },
    stretch: {
      face: 'calm',
      tilt: 8,
      body:
        LEGS_STAND +
        ARM('M40 82c-11-14-16-32-16-48') +
        HAND(22, 30) +
        ARM('M80 84c8 8 9 16 7 22') +
        HAND(88, 108),
    },
    sleep: {
      face: 'sleep',
      body: LEGS_FOLD,
      front:
        '<path class="p-z" d="M86 32h9l-9 9h9"/><path class="p-z" d="M97 20h7l-7 7h7"/>' +
        '<path class="p-z" d="M106 11h5l-5 5h5"/>',
    },
    think: {
      face: 'flat',
      tilt: -7,
      body:
        LEGS_STAND +
        ARM('M40 84c-8 8-9 16-7 22') +
        HAND(34, 108) +
        ARM('M80 84c8-4 9-12 6-16') +
        HAND(86, 68),
      front:
        '<path class="p-spark" d="M98 26l1.6 4.4 4.4 1.6-4.4 1.6L98 38l-1.6-4.4L92 32l4.4-1.6Z"/>' +
        '<path class="p-spark" d="M108 46l1 2.7 2.7 1-2.7 1-1 2.7-1-2.7-2.7-1 2.7-1Z"/>',
    },
    peek: {
      face: 'smile',
      body: LEGS_FOLD + ARM('M46 86v8') + ARM('M74 86v8'),
      front:
        '<rect class="p-panel" x="4" y="100" width="112" height="40" rx="14"/>' +
        HAND(45, 100, 5) +
        HAND(75, 100, 5),
    },
  };

  function personVars(c) {
    return `--p-hood:${c.hood};--p-deep:${c.deep};--p-line:${c.line};--p-face:${c.face};--p-cheek:${c.cheek};--p-ink:${c.ink}`;
  }

  function starPerson(pose, opts) {
    const o = opts || {};
    const tone = PEOPLE[o.tone] ? o.tone : 'astar';
    const c = PEOPLE[tone];
    const p = POSES[pose] || POSES.wave;
    const s = o.size || 120;
    const h = Math.round((s * 140) / 120);
    return (
      `<svg class="person${o.float === false ? '' : ' person--float'}" width="${s}" height="${h}"` +
      ` viewBox="0 0 120 140" style="${personVars(c)}" aria-hidden="true" focusable="false">` +
      `<g transform="translate(60 74) scale(${c.wide} 1) rotate(${p.tilt || 0}) translate(-60 -74)">` +
      `<path class="p-hood" d="${HOOD_D}"/>` +
      p.body +
      `<path class="p-deep" d="${CLOAK_D}"/>` +
      `<path class="p-rim" d="${STAR_D}" stroke-width="11"/>` +
      `<path class="p-face-star" d="${STAR_D}" stroke-width="5"/>` +
      FACES[p.face] +
      (p.front || '') +
      '</g></svg>'
    );
  }

  /* 周目标用的小头像：状态 done 睁眼，其余闭眼 */
  function starFace(state, opts) {
    const o = opts || {};
    const c = PEOPLE[o.tone] || PEOPLE.astar;
    const done = state === 'done';
    const eyes = done
      ? '<circle class="p-ink" cx="14.4" cy="16.6" r="1.7"/><circle class="p-ink" cx="21.6" cy="16.6" r="1.7"/>'
      : '<path class="p-line" d="M12.6 16.8q1.8 1.9 3.6 0M19.8 16.8q1.8 1.9 3.6 0" stroke-width="1.5"/>';
    return (
      `<svg class="face${done ? ' is-done' : ''}" viewBox="0 0 36 36" style="${personVars(c)}"` +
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
    qa('[data-person]').forEach((node) => {
      const size = parseInt(node.getAttribute('data-size'), 10) || 120;
      node.innerHTML = starPerson(node.getAttribute('data-pose'), {
        tone: node.getAttribute('data-person'),
        size: size,
        float: node.getAttribute('data-float') !== 'false',
      });
    });
    qa('[data-face]').forEach((node) => {
      node.innerHTML = starFace(node.getAttribute('data-face'), { tone: node.getAttribute('data-tone') });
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
    starPerson,
    starFace,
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
