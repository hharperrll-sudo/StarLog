/* ==========================================================================
   星练 Starlog · 表格导入（SL.Importer）
   把华为运动健康 / CSV / Excel 复制出来的表格，解析成星练的 session。

   只看文本，不联网、不上传；支持：
   - Tab / 逗号 / 两个以上空格分隔
   - 前 5 个非空行里的表头（至少 2 个已知列）
   - 带引号的逗号字段、BOM、CRLF
   - 日期 + 开始时间分开、有开始/结束没时长
   - 华为常见中文表头与英文别名
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const FIELD_ALIASES = {
    date: ['日期', '开始日期', '运动日期', 'date', 'startdate'],
    type: ['运动类型', '类型', '运动', 'activitytype', 'sport'],
    duration: ['运动时长', '时长', '持续时间', 'duration', '耗时'],
    start: ['开始时间', '开始', 'starttime'],
    end: ['结束时间', '结束', 'endtime'],
    calories: ['热量', '卡路里', '总消耗热量', 'calories', 'kcal'],
    avgHr: ['平均心率', '平均心率bpm', 'avghr', 'avgheartrate'],
    maxHr: ['最大心率', '最高心率', 'maxhr', 'maxheartrate'],
    distance: ['距离', '总距离', 'distance'],
    note: ['备注', '说明', 'notes', 'note'],
    location: ['地点', '位置', 'location'],
  };

  const FIELD_KEYS = Object.keys(FIELD_ALIASES);
  const ALIAS_TO_FIELD = {};
  FIELD_KEYS.forEach(function (field) {
    FIELD_ALIASES[field].forEach(function (alias) {
      ALIAS_TO_FIELD[alias] = field;
    });
  });

  const TYPE_RULES = [
    { re: /力量|举铁|weight|strength/, type: 'strength' },
    { re: /跑步|慢跑|run|jog/, type: 'run' },
    { re: /骑行|单车|cycle|bike|cycling/, type: 'cycle' },
    { re: /游泳|swim/, type: 'swim' },
    { re: /瑜伽|yoga/, type: 'yoga' },
    { re: /跳绳|jump|rope/, type: 'jump' },
    { re: /攀岩|climb/, type: 'climb' },
    { re: /爬山|登山|爬坡|incline|hiking|hike/, type: 'incline' },
    { re: /徒步|步行|健走|walk/, type: 'hike' },
    { re: /篮球|basketball/, type: 'basketball' },
    { re: /网球|tennis/, type: 'tennis' },
    { re: /羽毛球|badminton/, type: 'badminton' },
    { re: /拉伸|stretch/, type: 'stretch' },
  ];

  const UNIT_RE = /(分钟|分|小时|时|秒|min|mins|minute|minutes|hour|hours|sec|second|seconds)/i;

  function isJsonLike(text) {
    const trimmed = String(text || '').trim();
    return trimmed.charAt(0) === '{' || trimmed.charAt(0) === '[';
  }

  function normalizeHeader(value) {
    return String(value || '')
      .replace(/[（(][^）)]*[）)]/g, '')
      .replace(/[\s_\-]/g, '')
      .toLowerCase();
  }

  function fieldOfCell(value) {
    return ALIAS_TO_FIELD[normalizeHeader(value)] || null;
  }

  function splitCsvLine(line, delimiter) {
    const out = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line.charAt(i);
      if (ch === '"') {
        if (quoted && line.charAt(i + 1) === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = !quoted;
        }
      } else if (ch === delimiter && !quoted) {
        out.push(cell);
        cell = '';
      } else {
        cell += ch;
      }
    }
    out.push(cell);
    return out.map(function (item) { return item.trim(); });
  }

  function splitLine(line, delimiter) {
    if (delimiter === 'space') {
      return line.split(/\s{2,}/).map(function (item) { return item.trim(); });
    }
    return splitCsvLine(line, delimiter);
  }

  function candidateLines(text) {
    return String(text || '')
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n')
      .split('\n');
  }

  function detectHeader(lines) {
    const options = [
      { id: 'tab', delimiter: '\t' },
      { id: 'comma', delimiter: ',' },
      { id: 'space', delimiter: 'space' },
    ];
    let best = null;
    let seen = 0;
    for (let i = 0; i < lines.length && seen < 5; i += 1) {
      const line = lines[i];
      if (!line.trim()) continue;
      seen += 1;
      options.forEach(function (option) {
        const cells = splitLine(line, option.delimiter);
        const fields = {};
        cells.forEach(function (cell, index) {
          const field = fieldOfCell(cell);
          if (field && fields[field] == null) fields[field] = index;
        });
        const score = Object.keys(fields).length;
        if (score >= 2 && (!best || score > best.score)) {
          best = {
            index: i,
            row: cells,
            delimiter: option.delimiter,
            delimiterId: option.id,
            fields: fields,
            score: score,
          };
        }
      });
    }
    return best;
  }

  function parseTable(text) {
    const lines = candidateLines(text);
    const errors = [];
    if (!String(text || '').trim()) {
      return { rows: [], fields: {}, headers: [], errors: ['内容还是空的，先粘贴一段表格'], delimiter: null, headerIndex: -1 };
    }
    if (isJsonLike(text)) {
      return {
        rows: [],
        fields: {},
        headers: [],
        errors: ['这看起来是星练的备份 JSON；整份备份请到「设置 → 数据与备份 → 恢复备份」'],
        delimiter: null,
        headerIndex: -1,
      };
    }
    const header = detectHeader(lines);
    if (!header) {
      return {
        rows: [],
        fields: {},
        headers: [],
        errors: ['没找到表头。把表头一起复制：日期、运动类型、时长（或开始/结束时间）。'],
        delimiter: null,
        headerIndex: -1,
        lines: lines,
      };
    }

    const rows = [];
    for (let i = header.index + 1; i < lines.length; i += 1) {
      const line = lines[i];
      if (!line.trim()) continue;
      const cells = splitLine(line, header.delimiter);
      rows.push({ line: i + 1, cells: cells });
    }
    if (!rows.length) errors.push('只找到了表头，下面还没有记录。');
    return {
      rows: rows,
      fields: header.fields,
      headers: header.row,
      errors: errors,
      delimiter: header.delimiterId,
      headerIndex: header.index,
    };
  }

  function cellOf(row, fields, key) {
    const index = fields[key];
    if (index == null) return '';
    return String(row.cells[index] == null ? '' : row.cells[index]).trim();
  }

  function rawHeaderOf(headers, fields, key) {
    const index = fields[key];
    return index == null ? '' : String(headers[index] || '');
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function validYmd(year, month, day) {
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }

  function fromParts(year, month, day) {
    return validYmd(year, month, day) ? year + '-' + pad2(month) + '-' + pad2(day) : null;
  }

  function parseDate(value) {
    const text = String(value == null ? '' : value).trim();
    if (!text) return null;
    let match = text.match(/(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})/);
    if (match) return fromParts(Number(match[1]), Number(match[2]), Number(match[3]));
    match = text.match(/(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})/);
    if (match) return fromParts(Number(match[3]), Number(match[1]), Number(match[2]));
    /* Excel 里常见的日期序列号：1899-12-30 起算 */
    if (/^\d{5}(?:\.\d+)?$/.test(text)) {
      const serial = Math.floor(Number(text));
      if (serial > 20000 && serial < 80000) {
        const date = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
        return fromParts(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
      }
    }
    return null;
  }

  function parseTime(value) {
    const match = String(value == null ? '' : value).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (!match) return null;
    const h = Number(match[1]);
    const m = Number(match[2]);
    if (h > 23 || m > 59) return null;
    return pad2(h) + ':' + pad2(m);
  }

  function timeMinutes(value) {
    const time = parseTime(value);
    if (!time) return null;
    const parts = time.split(':');
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  function headerUnit(rawHeader) {
    const text = String(rawHeader || '').toLowerCase();
    if (/秒|sec|second/.test(text)) return 'second';
    if (/小时|hour|时/.test(text)) return 'hour';
    if (/分钟|分钟|分|min/.test(text)) return 'minute';
    return null;
  }

  function parseDuration(value, rawHeader) {
    const text = String(value == null ? '' : value).trim();
    if (!text) return null;
    if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(text)) {
      const parts = text.split(':').map(Number);
      if (parts.length === 3) return parts[0] * 60 + parts[1] + parts[2] / 60;
      return parts[0] + parts[1] / 60;
    }
    let minutes = 0;
    let matched = false;
    const hour = text.match(/(\d+(?:\.\d+)?)\s*(?:小时|时|hours?|hr)/i);
    if (hour) {
      minutes += Number(hour[1]) * 60;
      matched = true;
    }
    const minute = text.match(/(\d+(?:\.\d+)?)\s*(?:分钟|分|minutes?|mins?)/i);
    if (minute) {
      minutes += Number(minute[1]);
      matched = true;
    }
    const second = text.match(/(\d+(?:\.\d+)?)\s*(?:秒|seconds?|secs?)/i);
    if (second) {
      minutes += Number(second[1]) / 60;
      matched = true;
    }
    if (matched) return minutes;

    const number = text.match(/-?\d+(?:\.\d+)?/);
    if (!number) return null;
    const n = Number(number[0]);
    const unit = headerUnit(rawHeader) || UNIT_RE.exec(text);
    if (unit === 'second') return n / 60;
    if (unit === 'hour') return n * 60;
    return n;
  }

  function parseNumber(value) {
    const text = String(value == null ? '' : value).replace(/,/g, '');
    const match = text.match(/-?\d+(?:\.\d+)?/);
    if (!match) return null;
    const n = Number(match[0]);
    return isFinite(n) ? n : null;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function parseDistance(value, rawHeader) {
    const n = parseNumber(value);
    if (n == null || n <= 0) return null;
    const text = String(value == null ? '' : value).toLowerCase();
    const header = String(rawHeader || '').toLowerCase();
    if (/公里|千米|km/.test(text) || /公里|千米|km/.test(header)) return round2(n);
    if (/米|m\b/.test(text) || /米/.test(header)) return round2(n / 1000);
    return round2(n > 200 ? n / 1000 : n);
  }

  function mapType(value) {
    const text = String(value == null ? '' : value)
      .trim()
      .toLowerCase()
      .replace(/[\s_\-·]+/g, '');
    if (!text) return null;
    for (let i = 0; i < TYPE_RULES.length; i += 1) {
      if (TYPE_RULES[i].re.test(text)) return TYPE_RULES[i].type;
    }
    return null;
  }

  function typeLabel(type) {
    const catalog = SL.CATALOG;
    const sport = catalog && catalog.byId ? catalog.byId(type) : null;
    return sport ? sport.label : type;
  }

  function validType(value) {
    const catalog = SL.CATALOG;
    if (!catalog || !catalog.types) return ['strength', 'run', 'hike', 'cycle', 'swim', 'yoga', 'jump', 'incline', 'climb', 'basketball', 'tennis', 'badminton', 'stretch'].indexOf(value) >= 0;
    return catalog.types().indexOf(value) >= 0;
  }

  function dedupeKey(session) {
    return [session.type, session.date, session.startTime || '', session.durationMin, session.note || ''].join('|');
  }

  function buildSessions(text, options) {
    const opts = options || {};
    const fallback = validType(opts.fallbackType) ? opts.fallbackType : 'strength';
    const table = parseTable(text);
    const errors = table.errors.slice();
    const rows = [];
    const sessions = [];
    const existing = new Set();
    (Array.isArray(opts.existingSessions) ? opts.existingSessions : []).forEach(function (session) {
      if (session && session.type && session.date) existing.add(dedupeKey(session));
    });

    if (table.headerIndex < 0) {
      return {
        sessions: [],
        rows: [],
        errors: errors,
        summary: { total: 0, importable: 0, duplicates: 0, invalid: 0, unknown: 0, dateFrom: null, dateTo: null },
        fields: table.fields,
        headers: table.headers,
      };
    }

    if (table.fields.date == null) errors.push('表头里没有「日期」列，无法导入。');
    if (table.fields.duration == null && (table.fields.start == null || table.fields.end == null)) {
      errors.push('表头里没有「时长」，也没有成对的「开始时间 / 结束时间」。');
    }

    let stamp = Date.now();
    table.rows.forEach(function (row, index) {
      const dateCell = cellOf(row, table.fields, 'date');
      const startCell = cellOf(row, table.fields, 'start');
      const endCell = cellOf(row, table.fields, 'end');
      const date = parseDate(dateCell) || parseDate(startCell);
      const startTime = parseTime(startCell) || parseTime(dateCell);
      const endTime = parseTime(endCell);
      let durationMin = parseDuration(cellOf(row, table.fields, 'duration'), rawHeaderOf(table.headers, table.fields, 'duration'));
      if (durationMin == null && startCell && endCell) {
        const a = timeMinutes(startCell);
        const b = timeMinutes(endCell);
        if (a != null && b != null) durationMin = b >= a ? b - a : b + 1440 - a;
      }
      durationMin = durationMin == null ? null : Math.round(durationMin);

      const typeRaw = cellOf(row, table.fields, 'type');
      const mapped = mapType(typeRaw);
      const type = mapped || fallback;
      const calories = parseNumber(cellOf(row, table.fields, 'calories'));
      const avgHr = parseNumber(cellOf(row, table.fields, 'avgHr'));
      const maxHr = parseNumber(cellOf(row, table.fields, 'maxHr'));
      const distance = parseDistance(
        cellOf(row, table.fields, 'distance'),
        rawHeaderOf(table.headers, table.fields, 'distance')
      );
      const note = cellOf(row, table.fields, 'note');
      const location = cellOf(row, table.fields, 'location');

      const out = {
        line: row.line,
        date: date,
        type: type,
        typeLabel: typeLabel(type),
        durationMin: durationMin,
        calories: calories == null ? null : Math.round(calories),
        avgHr: avgHr == null ? null : Math.round(avgHr),
        maxHr: maxHr == null ? null : Math.round(maxHr),
        distance: distance,
        startTime: startTime,
        note: note || '',
        location: location || '',
        status: 'ok',
        reason: '',
        session: null,
        rawType: typeRaw,
      };

      if (!date) {
        out.status = 'missingDate';
        out.reason = '缺日期';
        errors.push('第 ' + row.line + ' 行：日期「' + (dateCell || startCell || '空') + '」认不出来');
        rows.push(out);
        return;
      }
      if (durationMin == null || durationMin < 1) {
        out.status = 'missingDuration';
        out.reason = '缺时长';
        errors.push('第 ' + row.line + ' 行：没有可用的时长');
        rows.push(out);
        return;
      }
      if (!mapped) {
        out.status = 'unknownType';
        out.reason = '类型未知，按「' + typeLabel(type) + '」导入';
      }

      const session = {
        id: 'im_' + stamp + '_' + index,
        type: type,
        date: date,
        startTime: startTime || '00:00',
        durationMin: durationMin,
        performance: 3,
        mood: null,
        demo: false,
        note: note || '',
        location: location || '',
        createdAt: stamp + index,
        updatedAt: stamp + index,
      };
      if (endTime) session.endTime = endTime;
      if (out.calories != null) session.calories = out.calories;
      if (out.avgHr != null && out.avgHr >= 30 && out.avgHr <= 250) session.avgHr = out.avgHr;
      if (out.maxHr != null && out.maxHr >= 30 && out.maxHr <= 250) session.maxHr = out.maxHr;
      if (distance != null && distance > 0) {
        if (type === 'run') {
          session.detail = {
            distance: distance,
            avgSpeed: round2(distance / (durationMin / 60)),
          };
        } else if (['hike', 'cycle', 'swim', 'incline'].indexOf(type) >= 0) {
          session.detail = { distance: distance };
        }
      }
      out.session = session;

      const key = dedupeKey(session);
      if (existing.has(key)) {
        out.status = 'duplicate';
        out.reason = '已存在';
      } else {
        existing.add(key);
        sessions.push(session);
      }
      rows.push(out);
    });

    const validRows = rows.filter(function (row) { return row.session && row.status !== 'duplicate'; });
    const dates = validRows.map(function (row) { return row.date; }).sort();
    return {
      sessions: sessions,
      rows: rows,
      errors: errors,
      fields: table.fields,
      headers: table.headers,
      delimiter: table.delimiter,
      summary: {
        total: rows.length,
        importable: sessions.length,
        duplicates: rows.filter(function (row) { return row.status === 'duplicate'; }).length,
        invalid: rows.filter(function (row) {
          return row.status === 'missingDate' || row.status === 'missingDuration';
        }).length,
        unknown: rows.filter(function (row) { return row.status === 'unknownType'; }).length,
        dateFrom: dates[0] || null,
        dateTo: dates[dates.length - 1] || null,
      },
    };
  }

  function parse(text) {
    const existing = SL.Store && SL.Store.read ? SL.Store.read().sessions : [];
    return buildSessions(text, { existingSessions: existing });
  }

  function apply(parsed) {
    if (!parsed || !Array.isArray(parsed.sessions) || !parsed.sessions.length) {
      throw new Error('没有可导入的记录');
    }
    if (!SL.Store || !SL.Store.addSessions) throw new Error('存储还没准备好');
    return SL.Store.addSessions(parsed.sessions);
  }

  SL.Importer = {
    parse: parse,
    apply: apply,
    parseTable: parseTable,
    buildSessions: buildSessions,
    parseDate: parseDate,
    parseTime: parseTime,
    parseDuration: parseDuration,
    mapType: mapType,
    _splitLine: splitLine,
  };
})();
