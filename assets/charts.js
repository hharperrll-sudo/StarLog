/* ==========================================================================
   星练 Starlog · 图表基础件（SL.Charts）
   负责：折线 / 条形 / 柱状 / 环形四种 SVG 图 + 日历星图 + 运动频次方块，手写，零依赖。
   被谁用：page-index.js（Phase 8 看板）、page-sport.js（Phase 14/15 专属页）、
           charts.html（画廊）、_selftest.html 与 sgcheck.html 的 D 段自测

   契约（specs/tech-stack.md 第 7 节，已被 Phase 6 / 7 冻结）：
   - 每个函数签名：SL.Charts.xxx(el, options) -> { update(data), destroy() }
     options = { data: [{ label, value, color? }], height?, aria?, format?, suffix?, min?, max? }
   - 数据整形在页面脚本里做：图表只认识 { label, value }，不认识 session。
   - 按容器实际像素宽重绘（viewBox 宽 = 容器宽），不靠缩放；宽度变化 > 8px 才重绘。
   - 空数组：不画任何东西（容器置 data-empty="true"），空状态由页面渲染。
   - 单点：只画点 + 数值标签，不画线（避免 path 的 d 出 NaN）。
   - 数值轴留 8% 顶部余量，刻度取整数优先；数字用 tabular-nums。
   - 每个 <svg> 带 role="img" 与 aria-label；tooltip 全站共用一个 #sl-tooltip。
   - 日历（calendar）与频次方块（tiles）是 HTML 结构，详情见第 10 / 10.5 节。

   三个实现取舍：
   1. 颜色走 CSS 变量（--gold / --c-swim …），不把十六进制写死进 JS ——
      换主题或调色只改 tokens.css；
   2. 文字用 SVG <text> 而不是 HTML 叠层：截图与打印都不会错位，读屏也能读到 aria-label；
   3. 每张图自己管 ResizeObserver，销毁时断开 —— 页面切区间反复建图不会泄漏监听。
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});
  const NS = 'http://www.w3.org/2000/svg';

  const CHART_VERSION = '0.3.0';
  const MIN_WIDTH_DELTA = 8; // 宽度变化不超过 8px 不重绘（避免抖动）
  const TOOLTIP_ID = 'sl-tooltip';

  /* 顺序与 tokens.css 的运动色一致，环形 / 多序列按它轮 */
  const PALETTE = [
    'var(--gold)',
    'var(--c-strength)',
    'var(--c-swim)',
    'var(--c-run)',
    'var(--c-incline)',
    'var(--c-custom)',
  ];

  const KIND_CN = { line: '折线图', bars: '条形图', columns: '柱状图', donut: '环形图' };

  /* ---------- 1. 小工具 ---------- */
  function num(value) {
    const n = typeof value === 'number' ? value : parseFloat(value);
    return isFinite(n) ? n : 0;
  }

  function round2(value) {
    return Math.round(value * 100) / 100;
  }

  function svgEl(name, attrs) {
    const node = document.createElementNS(NS, name);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        if (attrs[key] != null) node.setAttribute(key, String(attrs[key]));
      });
    }
    return node;
  }

  function textEl(parent, x, y, content, cls, anchor, size) {
    const node = svgEl('text', {
      x: round2(x),
      y: round2(y),
      'text-anchor': anchor || 'middle',
      'font-size': size || 11,
    });
    if (cls) node.setAttribute('class', cls);
    node.textContent = content;
    parent.appendChild(node);
    return node;
  }

  function lineEl(parent, x1, y1, x2, y2, cls) {
    const node = svgEl('line', {
      x1: round2(x1),
      y1: round2(y1),
      x2: round2(x2),
      y2: round2(y2),
    });
    if (cls) node.setAttribute('class', cls);
    parent.appendChild(node);
    return node;
  }

  function rectEl(parent, x, y, w, h, cls, fill) {
    const node = svgEl('rect', {
      x: round2(x),
      y: round2(y),
      width: Math.max(0, round2(w)),
      height: Math.max(0, round2(h)),
      rx: 3,
    });
    if (cls) node.setAttribute('class', cls);
    if (fill) node.style.fill = fill;
    parent.appendChild(node);
    return node;
  }

  function dotEl(parent, cx, cy, r, cls, fill) {
    const node = svgEl('circle', { cx: round2(cx), cy: round2(cy), r: r });
    if (cls) node.setAttribute('class', cls);
    if (fill) node.style.fill = fill;
    parent.appendChild(node);
    return node;
  }

  /* 中文按整字宽、西文按半宽估，够用来截断条形图左侧的标签 */
  function textWidth(text) {
    let width = 0;
    String(text).split('').forEach(function (ch) {
      width += ch.charCodeAt(0) > 255 ? 12 : 6.4;
    });
    return width;
  }

  function clipLabel(text, maxWidth) {
    const source = String(text);
    if (textWidth(source) <= maxWidth) return source;
    let out = '';
    for (let i = 0; i < source.length; i += 1) {
      if (textWidth(out + source[i] + '…') > maxWidth) break;
      out += source[i];
    }
    return out ? out + '…' : '…';
  }

  /* ---------- 2. 数字格式 ---------- */
  /* 页面可以传 options.format 覆盖；默认给「整数千分位、小数保留 1 位」 */
  function defaultFormat(value) {
    const n = num(value);
    if (Number.isInteger(n) || Math.abs(n) >= 1000) return Math.round(n).toLocaleString('zh-CN');
    return String(Math.round(n * 10) / 10);
  }

  function formatterOf(options) {
    const suffix = options.suffix || '';
    if (typeof options.format === 'function') {
      return function (value) {
        const out = options.format(num(value));
        return out == null || out === '' ? defaultFormat(value) + suffix : String(out);
      };
    }
    return function (value) {
      return defaultFormat(value) + suffix;
    };
  }

  /* ---------- 3. 共享 tooltip ---------- */
  /* 全站只有一个节点：#sl-tooltip（页面里已放好，没有就建一个）。
     pointermove 定位、pointerleave / pointercancel 隐藏，触屏用 pointerdown。 */
  let tipCache = null;

  function tooltipNode() {
    if (tipCache && tipCache.isConnected) return tipCache;
    tipCache = document.getElementById(TOOLTIP_ID);
    if (!tipCache) {
      tipCache = document.createElement('div');
      tipCache.id = TOOLTIP_ID;
      tipCache.className = 'tooltip';
      tipCache.hidden = true;
      if (document.body) document.body.appendChild(tipCache);
    }
    return tipCache;
  }

  function showTip(text, x, y) {
    const node = tooltipNode();
    if (!node || !node.isConnected) return;
    node.textContent = text;
    node.hidden = false;
    /* 先量尺寸再定位，贴边时翻到另一侧 */
    const pad = 12;
    const width = node.offsetWidth || 120;
    const height = node.offsetHeight || 28;
    const viewW = window.innerWidth || 0;
    const viewH = window.innerHeight || 0;
    let left = x + pad;
    let top = y + pad;
    if (viewW && left + width > viewW - 8) left = Math.max(8, x - width - pad);
    if (viewH && top + height > viewH - 8) top = Math.max(8, y - height - pad);
    node.style.left = Math.round(left) + 'px';
    node.style.top = Math.round(top) + 'px';
  }

  function hideTip() {
    const node = tooltipNode();
    if (node) node.hidden = true;
  }

  function bindHover(node, textOf) {
    node.addEventListener('pointermove', function (event) {
      showTip(textOf(), event.clientX || 0, event.clientY || 0);
    });
    node.addEventListener('pointerdown', function (event) {
      showTip(textOf(), event.clientX || 0, event.clientY || 0);
    });
    node.addEventListener('pointerleave', hideTip);
    node.addEventListener('pointercancel', hideTip);
  }

  /* ---------- 4. 刻度 ---------- */
  function niceStep(raw) {
    if (!(raw > 0)) return 1;
    const exp = Math.floor(Math.log(raw) / Math.LN10);
    const base = Math.pow(10, exp);
    const norm = raw / base;
    let step;
    if (norm <= 1) step = 1;
    else if (norm <= 2) step = 2;
    else if (norm <= 2.5) step = 2.5;
    else if (norm <= 5) step = 5;
    else step = 10;
    return step * base;
  }

  /* 数值轴：min 默认 0（容量 / 次数没有负值），顶部留 8% 余量，刻度 3–5 个 */
  /* forceZero = true（柱状 / 条形）时一定从 0 起；折线可以不从 0 起 ——
     数据都在 6000–9000 时从 0 画，线会被压成贴着底边的一条，看不出起伏。 */
  function domainOf(values, options, forceZero) {
    const dataMin = Math.min.apply(null, values);
    const dataMax = Math.max.apply(null, values);
    const nonNeg = dataMin >= 0;

    let min;
    if (options.min != null) {
      min = num(options.min);
    } else if (forceZero) {
      min = nonNeg ? 0 : dataMin;
    } else {
      const span = dataMax - dataMin;
      const pad = (span || Math.abs(dataMax) * 0.2 || 1) * 0.08;
      min = dataMin - pad;
      if (nonNeg) min = Math.max(0, min);
    }

    let top = options.max != null ? num(options.max) : dataMax;
    if (!(top > min)) top = min + 1;
    const paddedTop = options.max != null ? top : top + (top - min) * 0.08;

    let step = niceStep((paddedTop - min) / 4);
    if (!(step > 0)) step = 1;
    let lo = Math.floor(min / step) * step;
    let hi = Math.ceil(paddedTop / step) * step;
    /* 刻度含两端不超过 5 个：多了就把步长翻倍（窄屏下 11px 的字排不下） */
    let guard = 0;
    while ((hi - lo) / step > 4 && guard < 8) {
      step *= 2;
      lo = Math.floor(min / step) * step;
      hi = Math.ceil(paddedTop / step) * step;
      guard += 1;
    }

    const decimals = step >= 1 && Math.round(step) === step ? 0 : Math.round(step * 10) === step * 10 ? 1 : 2;
    const ticks = [];
    for (let value = lo; value <= hi + step / 1000; value += step) ticks.push(round2(value));
    return { min: lo, max: hi, step: step, ticks: ticks, decimals: decimals };
  }

  function tickText(value, decimals) {
    const n = num(value);
    if (decimals) return String(round2(n));
    return Math.round(n).toLocaleString('zh-CN');
  }

  /* 标签太多就隔几个画一个，但首尾一定保留 */
  function labelIndexes(count, maxLabels) {
    if (count <= maxLabels) {
      const all = [];
      for (let i = 0; i < count; i += 1) all.push(i);
      return all;
    }
    const stride = Math.ceil(count / maxLabels);
    const out = [];
    for (let i = 0; i < count; i += stride) out.push(i);
    if (out[out.length - 1] !== count - 1) {
      out[out.length - 1] = count - 1;
    }
    return out;
  }

  /* ---------- 5. 渲染骨架 ---------- */
  function normalizeOptions(raw) {
    const opts = Object.assign({}, raw || {});
    const list = Array.isArray(opts.data) ? opts.data : [];
    opts.data = list
      .map(function (item) {
        if (item == null) return null;
        return {
          label: item.label == null ? '' : String(item.label),
          value: num(item.value),
          color: item.color || null,
        };
      })
      .filter(Boolean);
    opts.height = opts.height > 0 ? Math.round(opts.height) : 0;
    return opts;
  }

  function ariaOf(kind, options) {
    if (options.aria) return options.aria;
    const data = options.data;
    if (!data.length) return KIND_CN[kind] + '，暂无数据';
    const fmt = formatterOf(options);
    const values = data.map(function (item) {
      return item.value;
    });
    return (
      KIND_CN[kind] +
      '：' +
      data.length +
      ' 项，从 ' +
      fmt(data[0].value) +
      ' 到 ' +
      fmt(data[data.length - 1].value) +
      '，最高 ' +
      fmt(Math.max.apply(null, values))
    );
  }

  function beginSvg(state, height, kind) {
    const el = state.el;
    el.textContent = '';
    if (!state.options.data.length) {
      el.setAttribute('data-empty', 'true');
      return null;
    }
    el.removeAttribute('data-empty');
    const svg = svgEl('svg', {
      width: state.width,
      height: height,
      viewBox: '0 0 ' + state.width + ' ' + height,
      role: 'img',
      'aria-label': ariaOf(kind, state.options),
      focusable: 'false',
    });
    el.appendChild(svg);
    return svg;
  }

  function tooltipText(item, options) {
    const fmt = formatterOf(options);
    return item.label ? item.label + ' · ' + fmt(item.value) : fmt(item.value);
  }

  /* ---------- 6. 折线 ---------- */
  function renderLine(state) {
    const opts = state.options;
    const data = opts.data;
    const width = state.width;
    const height = opts.height || 180;
    const svg = beginSvg(state, height, 'line');
    if (!svg) return;

    const values = data.map(function (item) {
      return item.value;
    });
    /* 单点：把 0 也算进定义域，否则会出现 8,250–8,450 这种只有刻度的空轴 */
    const domain = domainOf(data.length === 1 ? [0].concat(values) : values, opts, false);
    const showAxis = width >= 260;
    const padLeft = showAxis ? 46 : 10;
    const padRight = 12;
    const padTop = 14;
    const padBottom = 26;
    const plotW = Math.max(10, width - padLeft - padRight);
    const plotH = Math.max(10, height - padTop - padBottom);
    const color = opts.color || PALETTE[0];

    function xAt(index) {
      if (data.length === 1) return padLeft + plotW / 2;
      return padLeft + (plotW * index) / (data.length - 1);
    }

    function yAt(value) {
      const ratio = (num(value) - domain.min) / (domain.max - domain.min);
      return padTop + plotH - Math.max(0, Math.min(1, ratio)) * plotH;
    }

    /* 网格与 y 轴刻度 */
    if (showAxis) {
      domain.ticks.forEach(function (tick) {
        const y = yAt(tick);
        lineEl(svg, padLeft, y, padLeft + plotW, y, 'chart__grid');
        textEl(svg, padLeft - 8, y + 4, tickText(tick, domain.decimals), 'chart__tick', 'end', 11);
      });
    } else {
      lineEl(svg, padLeft, padTop + plotH, padLeft + plotW, padTop + plotH, 'chart__axis');
    }

    /* x 轴标签：按可用宽度决定画几个 */
    const room = Math.max(2, Math.floor(plotW / 52));
    labelIndexes(data.length, Math.max(2, Math.min(8, room))).forEach(function (index) {
      const item = data[index];
      const anchor =
        data.length === 1 ? 'middle' : index === 0 ? 'start' : index === data.length - 1 ? 'end' : 'middle';
      textEl(svg, xAt(index), height - 8, item.label, 'chart__label', anchor, 11);
    });

    if (data.length > 1) {
      const points = data.map(function (item, index) {
        return round2(xAt(index)) + ' ' + round2(yAt(item.value));
      });
      /* 面积：平涂（浅色底不做渐变彩带） */
      const area =
        'M' +
        xAt(0) +
        ' ' +
        (padTop + plotH) +
        ' L' +
        points.join(' L') +
        ' L' +
        xAt(data.length - 1) +
        ' ' +
        (padTop + plotH) +
        ' Z';
      const areaNode = svgEl('path', { d: area, class: 'chart__area' });
      areaNode.style.fill = color;
      svg.appendChild(areaNode);

      const lineNode = svgEl('path', {
        d: 'M' + points.join(' L'),
        fill: 'none',
        class: 'chart__line',
      });
      lineNode.style.stroke = color;
      svg.appendChild(lineNode);
    }

    data.forEach(function (item, index) {
      const x = xAt(index);
      const y = yAt(item.value);
      if (data.length === 1 || data.length <= 24) {
        dotEl(svg, x, y, data.length === 1 ? 4.5 : 3, 'chart__dot', color);
        if (data.length === 1) {
          textEl(svg, x, y - 12, formatterOf(opts)(item.value), 'chart__value', 'middle', 12);
        }
      }
      const hit = dotEl(svg, x, y, 12, 'chart__hit');
      bindHover(hit, function () {
        return tooltipText(item, opts);
      });
    });
  }

  /* ---------- 7. 条形（横向） ---------- */
  function renderBars(state) {
    const opts = state.options;
    const data = opts.data;
    const width = state.width;
    const rowH = 30;
    const height = opts.height || Math.max(rowH + 8, data.length * rowH + 8);
    const svg = beginSvg(state, height, 'bars');
    if (!svg) return;

    const labelW = Math.min(150, Math.max(56, Math.round(width * 0.3)));
    const valueW = Math.min(72, Math.max(44, Math.round(width * 0.16)));
    const plotLeft = labelW + 8;
    const plotW = Math.max(10, width - plotLeft - valueW - 6);
    const max = Math.max.apply(
      null,
      data.map(function (item) {
        return item.value;
      })
    );
    const scaleMax = max > 0 ? max : 1;
    const fmt = formatterOf(opts);

    data.forEach(function (item, index) {
      const centerY = 8 + index * rowH + rowH / 2 - 4;
      const rowTop = 8 + index * rowH + 6;
      const barH = rowH - 14;

      textEl(svg, 0, centerY + 4, clipLabel(item.label, labelW), 'chart__label', 'start', 12);

      rectEl(svg, plotLeft, rowTop, plotW, barH, 'chart__track');
      const barW = Math.max(item.value > 0 ? 2 : 0, (item.value / scaleMax) * plotW);
      const bar = rectEl(svg, plotLeft, rowTop, barW, barH, 'chart__bar', item.color || opts.color || PALETTE[0]);
      bindHover(bar, function () {
        return tooltipText(item, opts);
      });

      textEl(svg, width - 2, centerY + 4, fmt(item.value), 'chart__value', 'end', 12);
    });
  }

  /* ---------- 8. 柱状（纵向） ---------- */
  function renderColumns(state) {
    const opts = state.options;
    const data = opts.data;
    const width = state.width;
    const height = opts.height || 180;
    const svg = beginSvg(state, height, 'columns');
    if (!svg) return;

    const values = data.map(function (item) {
      return item.value;
    });
    const domain = domainOf(values, opts, true);
    const showAxis = width >= 260;
    const padLeft = showAxis ? 40 : 10;
    const padRight = 8;
    const padTop = 14;
    const padBottom = 26;
    const plotW = Math.max(10, width - padLeft - padRight);
    const plotH = Math.max(10, height - padTop - padBottom);
    const band = plotW / data.length;
    const barW = Math.max(4, Math.min(30, band * 0.62));
    const color = opts.color || PALETTE[0];

    function yAt(value) {
      const ratio = (num(value) - domain.min) / (domain.max - domain.min);
      return padTop + plotH - Math.max(0, Math.min(1, ratio)) * plotH;
    }

    if (showAxis) {
      domain.ticks.forEach(function (tick) {
        const y = yAt(tick);
        lineEl(svg, padLeft, y, padLeft + plotW, y, 'chart__grid');
        textEl(svg, padLeft - 8, y + 4, tickText(tick, domain.decimals), 'chart__tick', 'end', 11);
      });
    }
    lineEl(svg, padLeft, padTop + plotH, padLeft + plotW, padTop + plotH, 'chart__axis');

    const maxLabels = Math.max(2, Math.min(12, Math.floor(plotW / 40)));
    const shown = labelIndexes(data.length, maxLabels);

    data.forEach(function (item, index) {
      const x = padLeft + band * index + (band - barW) / 2;
      const y = yAt(item.value);
      /* 0 值也占位：保留一个 0 高度的 rect，tooltip 照样能说明「这月没练」 */
      const bar = rectEl(svg, x, y, barW, padTop + plotH - y, 'chart__bar', item.color || color);
      bindHover(bar, function () {
        return tooltipText(item, opts);
      });

      if (shown.indexOf(index) >= 0) {
        const anchor = index === 0 ? 'start' : index === data.length - 1 ? 'end' : 'middle';
        textEl(svg, padLeft + band * index + band / 2, height - 8, item.label, 'chart__label', anchor, 11);
      }
    });
  }

  /* ---------- 9. 环形 ---------- */
  function polar(cx, cy, radius, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return round2(cx + radius * Math.cos(rad)) + ' ' + round2(cy + radius * Math.sin(rad));
  }

  function arcPath(cx, cy, rOuter, rInner, fromDeg, toDeg) {
    const sweep = toDeg - fromDeg;
    /* 整圆：SVG 的 A 命令画不出 360°，留 0.01° 的缝 */
    const end = sweep >= 359.99 ? fromDeg + 359.99 : toDeg;
    const large = end - fromDeg > 180 ? 1 : 0;
    return (
      'M' + polar(cx, cy, rOuter, fromDeg) +
      'A' + rOuter + ' ' + rOuter + ' 0 ' + large + ' 1 ' + polar(cx, cy, rOuter, end) +
      'L' + polar(cx, cy, rInner, end) +
      'A' + rInner + ' ' + rInner + ' 0 ' + large + ' 0 ' + polar(cx, cy, rInner, fromDeg) +
      'Z'
    );
  }

  /* 精确的圆环：外圈顺时针两段弧 + 内圈逆时针两段弧，配合 evenodd 就是没有缝的整圆 */
  function fullRingPath(cx, cy, rOuter, rInner) {
    return (
      'M' + polar(cx, cy, rOuter, 0) +
      'A' + rOuter + ' ' + rOuter + ' 0 1 1 ' + polar(cx, cy, rOuter, 180) +
      'A' + rOuter + ' ' + rOuter + ' 0 1 1 ' + polar(cx, cy, rOuter, 0) +
      'Z' +
      'M' + polar(cx, cy, rInner, 0) +
      'A' + rInner + ' ' + rInner + ' 0 1 0 ' + polar(cx, cy, rInner, 180) +
      'A' + rInner + ' ' + rInner + ' 0 1 0 ' + polar(cx, cy, rInner, 0) +
      'Z'
    );
  }

  function renderDonut(state) {
    const opts = state.options;
    const data = opts.data;
    const width = state.width;
    const height = opts.height || 200;
    const svg = beginSvg(state, height, 'donut');
    if (!svg) return;

    const total = data.reduce(function (sum, item) {
      return sum + Math.max(0, item.value);
    }, 0);
    const size = Math.min(width, height);
    const cx = width / 2;
    const cy = height / 2;
    const rOuter = Math.max(20, size / 2 - 10);
    const rInner = Math.max(12, rOuter * 0.62);
    const fmt = formatterOf(opts);

    const slices = data.filter(function (item) {
      return item.value > 0;
    });

    let angle = 0;
    slices.forEach(function (item, index) {
      const span = (item.value / (total || 1)) * 360;
      const single = slices.length === 1;
      /* 100% 的整圆：两段弧拼成外圈、反向两段弧拼成内圈，fill-rule=evenodd 挖出圆环；
         用 A 命令画 360° 会留下一条缝（截图里能看见） */
      const d = single
        ? fullRingPath(cx, cy, rOuter, rInner)
        : arcPath(cx, cy, rOuter, rInner, angle, angle + span);
      const path = svgEl('path', { d: d, class: 'chart__slice' });
      if (single) path.setAttribute('fill-rule', 'evenodd');
      path.style.fill = item.color || PALETTE[index % PALETTE.length];
      svg.appendChild(path);
      bindHover(path, function () {
        return tooltipText(item, opts);
      });
      angle += span;
    });

    if (total <= 0) {
      dotEl(svg, cx, cy, rOuter * 0.5, 'chart__track');
    }

    /* 中心只写数字，单位放下面一行；图例里的数值才带单位 */
    textEl(svg, cx, cy + 2, defaultFormat(total), 'chart__total', 'middle', 20);
    textEl(svg, cx, cy + 20, opts.totalLabel || '合计', 'chart__unit', 'middle', 11);

    /* 图例放 HTML（比 SVG 文字更好换行），色块和切片同色 */
    const legend = document.createElement('ul');
    legend.className = 'chart__legend';
    data.forEach(function (item, index) {
      const li = document.createElement('li');
      const mark = document.createElement('span');
      mark.className = 'chart__mark';
      mark.style.background = item.color || PALETTE[index % PALETTE.length];
      const name = document.createElement('span');
      name.textContent = item.label;
      const value = document.createElement('b');
      const pct = total > 0 ? Math.round((Math.max(0, item.value) / total) * 100) : 0;
      value.textContent = fmt(item.value) + ' · ' + pct + '%';
      li.appendChild(mark);
      li.appendChild(name);
      li.appendChild(value);
      legend.appendChild(li);
    });
    state.el.appendChild(legend);
  }

  /* ---------- 10. 日历星图（HTML 网格，不用 SVG） ---------- */
  /* 为什么不是 SVG：每天一格要是 <a>，Tab 才能逐日走、点击才进当天页、读屏才有摘要；
     这些在 SVG 里都得手写 tabindex 与键盘事件，反而更容易坏。
     日历也不注册 ResizeObserver：7 列按百分比排，不需要按像素重画。 */

  const WEEK_CN = ['一', '二', '三', '四', '五', '六', '日'];
  const TYPE_CN = { strength: '力量', incline: '爬坡', swim: '游泳', run: '跑步', custom: '自定义' };
  const TYPE_COLOR = {
    strength: 'var(--c-strength)',
    incline: 'var(--c-incline)',
    swim: 'var(--c-swim)',
    run: 'var(--c-run)',
    custom: 'var(--c-custom)',
  };
  const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  const MONTH_RE = /^(\d{4})-(\d{2})$/;
  const CAL_HREF = 'day.html?date=';

  function pad2(value) {
    return value < 10 ? '0' + value : String(value);
  }

  function ymdOf(y, m, d) {
    return y + '-' + pad2(m) + '-' + pad2(d);
  }

  /* 本地年月日（禁止 toISOString：那是 UTC，跨时区会偏一天） */
  function todayYmd() {
    const now = new Date();
    return ymdOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  function parseMonth(value) {
    const match = MONTH_RE.exec(String(value == null ? '' : value));
    if (!match) return null;
    const y = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    if (!(y >= 1900 && y <= 2999) || m < 1 || m > 12) return null;
    return { y: y, m: m };
  }

  /* 某月天数：第 0 天是上个月最后一天，闰年也跟着对 */
  function daysInMonth(y, m) {
    return new Date(y, m, 0).getDate();
  }

  /* 周一 = 0，周日 = 6（Date.getDay() 里周日是 0） */
  function mondayIndex(y, m, d) {
    return (new Date(y, m - 1, d).getDay() + 6) % 7;
  }

  function normalizeCalendarOptions(raw) {
    const opts = Object.assign({}, raw || {});
    const month = parseMonth(opts.month);
    opts.year = month ? month.y : 0;
    opts.monthNumber = month ? month.m : 0;
    opts.monthKey = month ? ymdOf(month.y, month.m, 1).slice(0, 7) : '';
    opts.today = DAY_RE.test(String(opts.today || '')) ? String(opts.today) : todayYmd();
    opts.maxDots = opts.maxDots > 0 ? Math.min(6, Math.round(opts.maxDots)) : 3;
    opts.maxTags = opts.maxTags > 0 ? Math.min(4, Math.round(opts.maxTags)) : 2;
    opts.href = typeof opts.href === 'function' ? opts.href : null;

    const byDate = Object.create(null);
    const order = [];
    (Array.isArray(opts.days) ? opts.days : []).forEach(function (day) {
      if (!day || !DAY_RE.test(String(day.date || ''))) return;
      const date = String(day.date);
      const items = (Array.isArray(day.items) ? day.items : [])
        .map(function (item) {
          if (!item) return null;
          const type = item.type == null ? 'custom' : String(item.type);
          return {
            type: type,
            label: item.label == null || item.label === '' ? TYPE_CN[type] || '训练' : String(item.label),
            tag: item.tag == null || item.tag === '' ? (item.label == null ? '' : String(item.label)) : String(item.tag),
            color: item.color || TYPE_COLOR[type] || PALETTE[5],
            durationMin: Math.max(0, Number(item.durationMin) || 0),
            art: item.art == null ? '' : String(item.art),
          };
        })
        .filter(Boolean);
      if (!items.length) return;
      /* 同一天出现多次就合并，别让后一条覆盖前一条 */
      const bucket = byDate[date] || (byDate[date] = []);
      items.forEach(function (item) {
        bucket.push(item);
      });
      if (order.indexOf(date) < 0) order.push(date);
    });
    opts.days = order.map(function (date) {
      return { date: date, items: byDate[date] };
    });
    opts.byDate = byDate;
    return opts;
  }

  function calEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function daySummary(items) {
    if (!items || !items.length) return '没有记录';
    return items
      .map(function (item) {
        return item.label;
      })
      .join('、');
  }

  function renderCalendar(state) {
    const el = state.el;
    const opts = state.options;
    el.textContent = '';
    /* 月份非法：不画网格，空状态由页面渲染（月份有效但没记录是另一回事，照画面板） */
    if (!opts.monthKey) {
      el.setAttribute('data-empty', 'true');
      el.removeAttribute('data-chart');
      el.removeAttribute('aria-label');
      el.removeAttribute('role');
      return;
    }
    el.removeAttribute('data-empty');
    el.setAttribute('data-chart', 'calendar');
    el.setAttribute('role', 'group');

    const y = opts.year;
    const m = opts.monthNumber;
    const total = daysInMonth(y, m);
    const lead = mondayIndex(y, m, 1);
    const cells = Math.ceil((lead + total) / 7) * 7;
    const prevTotal = daysInMonth(m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1);
    let active = 0;

    const head = calEl('div', 'cal__head');
    head.setAttribute('aria-hidden', 'true');
    WEEK_CN.forEach(function (name) {
      head.appendChild(calEl('span', 'cal__wd', '周' + name));
    });

    const grid = calEl('div', 'cal__grid');
    for (let index = 0; index < cells; index += 1) {
      const dayNumber = index - lead + 1;
      /* 相邻月：补灰、不是链接（点了会跳到别的月份，和眼前这张图对不上） */
      if (dayNumber < 1) {
        const cell = calEl('span', 'cal__day is-other', String(prevTotal + dayNumber));
        cell.setAttribute('aria-hidden', 'true');
        grid.appendChild(cell);
        continue;
      }
      if (dayNumber > total) {
        const cell = calEl('span', 'cal__day is-other', String(dayNumber - total));
        cell.setAttribute('aria-hidden', 'true');
        grid.appendChild(cell);
        continue;
      }

      const date = ymdOf(y, m, dayNumber);
      const items = opts.byDate[date] || [];
      const node = calEl(
        'a',
        'cal__day' + (items.length ? ' has-items' : '') + (date === opts.today ? ' is-today' : '')
      );
      node.href = opts.href ? String(opts.href(date)) : CAL_HREF + date;
      node.setAttribute('data-date', date);
      node.setAttribute(
        'aria-label',
        m + ' 月 ' + dayNumber + ' 日 周' + WEEK_CN[index % 7] + '，' + daySummary(items)
      );
      if (date === opts.today) node.setAttribute('aria-current', 'date');

      node.appendChild(calEl('span', 'cal__num', String(dayNumber)));
      const tags = calEl('span', 'cal__tags');
      items.slice(0, opts.maxTags).forEach(function (item) {
        const tag = calEl('b', 'cal__tag', item.tag || item.label || '训练');
        tag.style.setProperty('--tag-color', item.color);
        tags.appendChild(tag);
      });
      if (items.length > opts.maxTags) {
        tags.appendChild(calEl('b', 'cal__more', '+' + (items.length - opts.maxTags)));
      }
      node.appendChild(tags);

      if (items.length) active += 1;
      grid.appendChild(node);
    }

    el.setAttribute(
      'aria-label',
      opts.aria || y + ' 年 ' + m + ' 月的训练日历' + (active ? '，' + active + ' 天有记录' : '，还没有记录')
    );
    el.appendChild(head);
    el.appendChild(grid);
  }

  function createCalendar(el, options) {
    if (!el || typeof el.appendChild !== 'function') {
      if (window.console) window.console.warn('[starlog] 日历缺少容器，忽略');
      return noopHandle(el);
    }
    el.classList.add('chart', 'cal');

    const state = { el: el, options: normalizeCalendarOptions(options), disposed: false };

    function paint() {
      if (state.disposed) return;
      renderCalendar(state);
    }

    paint();

    return {
      el: el,
      get options() {
        return state.options;
      },
      update: function (next) {
        if (state.disposed || !next) return;
        state.options = normalizeCalendarOptions(Object.assign({}, state.options, next));
        paint();
      },
      destroy: function () {
        if (state.disposed) return;
        state.disposed = true;
        hideTip();
        el.textContent = '';
        el.removeAttribute('data-chart');
        el.removeAttribute('data-empty');
        el.removeAttribute('role');
        el.removeAttribute('aria-label');
      },
    };
  }

  /* ---------- 10.5 运动频次方块（tiles） ---------- */
  /* 只负责布局与翻面：外观（纹样、颜色、动效）在 app.css 的 .tile 里按 data-type 定制。
     次数与时长都写进 DOM（两块 .tile__face），桌面 hover / focus 用 CSS 翻面，
     触屏（hover: none）两行常显 —— 不靠 JS 判断设备。 */
  const TILE_COLORS = {
    strength: 'var(--c-strength)',
    incline: 'var(--c-incline)',
    swim: 'var(--c-swim)',
    run: 'var(--c-run)',
    yoga: 'var(--c-custom)',
    custom: 'var(--c-custom)',
  };

  function tileColor(item) {
    if (item && item.color) return String(item.color);
    const type = item && item.type ? String(item.type) : 'custom';
    return TILE_COLORS[type] || TILE_COLORS.custom;
  }

  function tileCount(item) {
    const n = Math.round(num(item && item.count));
    return n > 0 ? n : 0;
  }

  function tileDuration(item) {
    const total = Math.max(0, Math.round(num(item && item.minutes)));
    if (total < 60) {
      return { value: String(total), unit: '分', full: total + ' 分钟' };
    }
    const h = Math.floor(total / 60);
    const m = total % 60;
    return {
      value: String(+((total / 60).toFixed(1))),
      unit: 'h',
      full: m ? h + ' 小时 ' + m + ' 分钟' : h + ' 小时',
    };
  }

  function normalizeTileItem(item, index) {
    const source = item && typeof item === 'object' ? item : {};
    const type = source.type ? String(source.type) : 'custom';
    const label = source.label ? String(source.label) : '运动';
    return {
      key: source.key ? String(source.key) : 'tile-' + index,
      type: type,
      label: label,
      count: tileCount(source),
      minutes: Math.max(0, Math.round(num(source.minutes))),
      href: source.href ? String(source.href) : '#',
      color: tileColor({ type: type, color: source.color }),
      art: source.art ? String(source.art) : '',
      icon: source.icon ? String(source.icon) : '',
      periodLabel: source.periodLabel ? String(source.periodLabel) : '',
    };
  }

  function normalizeTilesOptions(options) {
    const opts = options || {};
    const data = Array.isArray(opts.data)
      ? opts.data.filter(Boolean).map(normalizeTileItem)
      : [];
    return {
      data: data,
      periodLabel: opts.periodLabel ? String(opts.periodLabel) : '',
      aria: opts.aria ? String(opts.aria) : '',
    };
  }

  function tileDurationLabel(item) {
    return tileDuration(item).full;
  }

  function renderTiles(state) {
    const el = state.el;
    const opts = state.options;
    el.textContent = '';

    if (!opts.data.length) {
      el.setAttribute('data-empty', 'true');
      el.removeAttribute('data-chart');
      el.removeAttribute('role');
      el.removeAttribute('aria-label');
      return;
    }

    el.removeAttribute('data-empty');
    el.setAttribute('data-chart', 'tiles');
    el.setAttribute('role', 'group');
    el.setAttribute(
      'aria-label',
      opts.aria || '运动频次方块，共 ' + opts.data.length + ' 种运动' + (opts.periodLabel ? '，' + opts.periodLabel : '')
    );

    const list = calEl('ul', 'tiles');
    opts.data.forEach(function (item) {
      const li = calEl('li', 'tiles__item');
      const link = calEl('a', 'tile');
      link.href = item.href;
      link.setAttribute('data-type', item.type);
      link.setAttribute('data-key', item.key);
      link.style.setProperty('--tile-color', item.color);
      link.setAttribute(
        'aria-label',
        item.label + '，' + (item.periodLabel || opts.periodLabel || '') + ' ' + item.count + ' 次，共 ' +
          tileDurationLabel(item) + '，打开' + item.label + '专属页'
      );

      const visual = calEl('span', 'tile__visual');
      visual.setAttribute('aria-hidden', 'true');
      const artPath = item.art && SL.UI && SL.UI.ART ? SL.UI.ART[item.art] : '';
      if (artPath) {
        const img = document.createElement('img');
        img.className = 'tile__art art';
        img.src = artPath;
        img.alt = '';
        img.decoding = 'async';
        img.setAttribute('data-art', item.art);
        visual.appendChild(img);
      } else {
        const iconBox = calEl('span', 'tile__icon');
        if (SL.UI && typeof SL.UI.icon === 'function' && item.icon) {
          iconBox.innerHTML = SL.UI.icon(item.icon);
        }
        if (!iconBox.firstChild) iconBox.textContent = item.label.slice(0, 1);
        visual.appendChild(iconBox);
      }
      link.appendChild(visual);

      const flip = calEl('span', 'tile__flip');
      const dur = tileDuration(item);

      const countFace = calEl('span', 'tile__face tile__face--count');
      countFace.appendChild(calEl('b', 'tile__num', String(item.count)));
      countFace.appendChild(calEl('span', 'tile__unit', '次'));
      flip.appendChild(countFace);

      const timeFace = calEl('span', 'tile__face tile__face--time');
      timeFace.appendChild(calEl('b', 'tile__num', dur.value));
      timeFace.appendChild(calEl('span', 'tile__unit', dur.unit));
      flip.appendChild(timeFace);

      link.appendChild(flip);
      link.appendChild(calEl('span', 'tile__label', item.label));
      li.appendChild(link);
      list.appendChild(li);
    });

    el.appendChild(list);
    if (SL.UI && typeof SL.UI.hydrateArt === 'function') SL.UI.hydrateArt(el);
  }

  function createTiles(el, options) {
    if (!el || typeof el.appendChild !== 'function') {
      if (window.console) window.console.warn('[starlog] 频次方块缺少容器，忽略');
      return noopHandle(el);
    }

    const state = { el: el, options: normalizeTilesOptions(options), disposed: false };

    function paint() {
      if (state.disposed) return;
      renderTiles(state);
    }

    paint();

    return {
      el: el,
      get options() {
        return state.options;
      },
      update: function (next) {
        if (state.disposed || !next) return;
        state.options = normalizeTilesOptions(
          Array.isArray(next) ? Object.assign({}, state.options, { data: next }) : Object.assign({}, state.options, next)
        );
        paint();
      },
      destroy: function () {
        if (state.disposed) return;
        state.disposed = true;
        el.textContent = '';
        el.removeAttribute('data-chart');
        el.removeAttribute('data-empty');
        el.removeAttribute('role');
        el.removeAttribute('aria-label');
      },
    };
  }

  /* ---------- 11. 工厂 ---------- */
  const RENDERERS = { line: renderLine, bars: renderBars, columns: renderColumns, donut: renderDonut };

  function noopHandle(el) {
    return {
      el: el,
      update: function () {},
      destroy: function () {},
    };
  }

  function createChart(el, kind, options) {
    if (!el || typeof el.appendChild !== 'function') {
      if (window.console) window.console.warn('[starlog] 图表缺少容器，忽略：' + kind);
      return noopHandle(el);
    }
    el.classList.add('chart');

    const state = {
      el: el,
      kind: kind,
      options: normalizeOptions(options),
      width: 0,
      observer: null,
      onResize: null,
      timer: 0,
      disposed: false,
    };

    function paint() {
      if (state.disposed) return;
      const width = Math.round(el.clientWidth || el.getBoundingClientRect().width || 0);
      /* 还没布局（display:none / 首帧）：等 ResizeObserver 再画 */
      if (!width) return;
      state.width = width;
      el.setAttribute('data-chart', kind);
      RENDERERS[kind](state);
    }

    paint();

    if (typeof window.ResizeObserver === 'function') {
      state.observer = new window.ResizeObserver(function () {
        const width = Math.round(el.clientWidth || 0);
        if (!width || Math.abs(width - state.width) <= MIN_WIDTH_DELTA) return;
        /* 在 RO 回调里同步改 DOM 会报 "ResizeObserver loop completed with undelivered notifications"，
           挪到下一轮任务再画（用 setTimeout 而不是 rAF：页面在后台标签里 rAF 会被节流） */
        if (state.timer) window.clearTimeout(state.timer);
        state.timer = window.setTimeout(function () {
          state.timer = 0;
          if (state.disposed) return;
          const next = Math.round(el.clientWidth || 0);
          if (!next) return;
          state.width = next;
          RENDERERS[kind](state);
        }, 0);
      });
      state.observer.observe(el);
    } else {
      state.onResize = function () {
        const width = Math.round(el.clientWidth || 0);
        if (width && Math.abs(width - state.width) > MIN_WIDTH_DELTA) paint();
      };
      window.addEventListener('resize', state.onResize);
    }

    return {
      el: el,
      get options() {
        return state.options;
      },
      update: function (next) {
        if (state.disposed) return;
        if (Array.isArray(next)) state.options.data = normalizeOptions({ data: next }).data;
        else if (next) state.options = normalizeOptions(Object.assign({}, state.options, next));
        const width = Math.round(el.clientWidth || 0);
        if (!width) return;
        state.width = width;
        RENDERERS[kind](state);
      },
      destroy: function () {
        if (state.disposed) return;
        state.disposed = true;
        if (state.timer) window.clearTimeout(state.timer);
        if (state.observer) state.observer.disconnect();
        if (state.onResize) window.removeEventListener('resize', state.onResize);
        hideTip();
        el.textContent = '';
        el.removeAttribute('data-chart');
        el.removeAttribute('data-empty');
      },
    };
  }

  /* ---------- 12. 对外接口 ---------- */
  SL.Charts = {
    version: CHART_VERSION,
    PALETTE: PALETTE,
    /* 页面拿它做伪序列色（例如按类型上色），避免各处再写一遍 */
    colorAt: function (index) {
      return PALETTE[Math.abs(index) % PALETTE.length];
    },
    line: function (el, options) {
      return createChart(el, 'line', options);
    },
    bars: function (el, options) {
      return createChart(el, 'bars', options);
    },
    columns: function (el, options) {
      return createChart(el, 'columns', options);
    },
    donut: function (el, options) {
      return createChart(el, 'donut', options);
    },
    calendar: function (el, options) {
      return createCalendar(el, options);
    },
    tiles: function (el, options) {
      return createTiles(el, options);
    },
    hideTooltip: hideTip,
  };
})();
