/* ==========================================================================
   星练 Starlog · 运动图鉴（纯数据）
   负责：运动类型、分组、可选用主图、详情字段、器械与网页插图 key
   被谁用：store（类型白名单）/ ui（图片路径）/ 各页面（标签、颜色、字段）
   约定：
   - 这里只放数据和小纯函数，不碰 DOM；所有页面在 store.js 之前加载
   - 新增运动/图片时只改这一处，页面不重复维护类型表
   - art key 必须存在；缺图由 UI.hydrateArt 兜底，不出现破图
   ========================================================================== */
(function () {
  'use strict';

  const SL = (window.SL = window.SL || {});

  const VERSION = '1.0.0';

  /* ---------- 1. 图片 ---------- */
  /* kind: scene 叙事插图 / sport 运动主图 / item 物品 / ui 网页插图 */
  const ARTS = {
    magic: { src: 'assets/star/magic.png', kind: 'scene', label: '星光', sub: '开场' },
    sunny: { src: 'assets/star/sunny.png', kind: 'scene', label: '晴天', sub: '心情' },
    dreamcatcher: { src: 'assets/star/dreamcatcher.png', kind: 'scene', label: '捕梦网', sub: '目标' },
    gift: { src: 'assets/star/gift.png', kind: 'scene', label: '礼物', sub: '空态' },
    letter: { src: 'assets/star/letter.png', kind: 'scene', label: '信', sub: '记录' },
    fortune: { src: 'assets/star/fortune.png', kind: 'scene', label: '好运', sub: '鼓励' },
    hug: { src: 'assets/star/hug.png', kind: 'scene', label: '抱抱', sub: '恢复' },
    apple: { src: 'assets/star/apple.png', kind: 'scene', label: '苹果', sub: '补给' },
    bread: { src: 'assets/star/bread.png', kind: 'scene', label: '面包', sub: '补给' },
    cheers: { src: 'assets/star/cheers.png', kind: 'scene', label: '干杯', sub: '庆祝' },
    curious: { src: 'assets/star/curious.png', kind: 'scene', label: '好奇', sub: '设置' },
    lightup: { src: 'assets/star/lightup.png', kind: 'scene', label: '点亮', sub: '记录' },

    run: { src: 'assets/star/run.png', kind: 'sport', label: '晨跑', types: ['run'] },
    run2: { src: 'assets/star/run2.png', kind: 'sport', label: '跑步', types: ['run'] },
    incline: { src: 'assets/star/incline.png', kind: 'sport', label: '爬坡', types: ['incline'] },
    hike: { src: 'assets/star/hike.png', kind: 'sport', label: '徒步', types: ['hike'] },
    hike2: { src: 'assets/star/hike2.png', kind: 'sport', label: '爬山', types: ['hike'] },
    cycle: { src: 'assets/star/cycle.png', kind: 'sport', label: '骑行', types: ['cycle'] },
    swim: { src: 'assets/star/swim.png', kind: 'sport', label: '自由泳', types: ['swim'] },
    swim2: { src: 'assets/star/swim2.png', kind: 'sport', label: '蛙泳', types: ['swim'] },
    climb: { src: 'assets/star/climb.png', kind: 'sport', label: '攀岩', types: ['climb'] },
    jump: { src: 'assets/star/jump.png', kind: 'sport', label: '跳绳', types: ['jump'] },
    stretch: { src: 'assets/star/stretch.png', kind: 'sport', label: '拉伸', types: ['stretch'] },
    yoga: { src: 'assets/star/yoga.png', kind: 'sport', label: '瑜伽', types: ['yoga'] },

    chest: { src: 'assets/star/chest.png', kind: 'sport', label: '绳索夹胸', types: ['strength'], parts: ['chest'] },
    chest2: { src: 'assets/star/chest2.png', kind: 'sport', label: '哑铃卧推', types: ['strength'], parts: ['chest'] },
    back: { src: 'assets/star/back.png', kind: 'sport', label: '绳索下拉', types: ['strength'], parts: ['back'] },
    back2: { src: 'assets/star/back2.png', kind: 'sport', label: '划船机', types: ['strength'], parts: ['back'] },
    back3: { src: 'assets/star/back3.png', kind: 'sport', label: '哑铃划船', types: ['strength'], parts: ['back'] },
    shoulders: { src: 'assets/star/shoulders.png', kind: 'sport', label: '哑铃推肩', types: ['strength'], parts: ['shoulders'] },
    shoulders2: { src: 'assets/star/shoulders2.png', kind: 'sport', label: '侧平举', types: ['strength'], parts: ['shoulders'] },
    arms: { src: 'assets/star/arms.png', kind: 'sport', label: '肱二头肌', types: ['strength'], parts: ['arms'] },
    arms2: { src: 'assets/star/arms2.png', kind: 'sport', label: '肱三头肌', types: ['strength'], parts: ['arms'] },
    core: { src: 'assets/star/core.png', kind: 'sport', label: '核心', types: ['strength'], parts: ['core'] },
    legs: { src: 'assets/star/legs.png', kind: 'sport', label: '壶铃臀腿', types: ['strength'], parts: ['legs'] },
    legs2: { src: 'assets/star/legs2.png', kind: 'sport', label: '杠铃', types: ['strength'], parts: ['legs'] },

    'item-dumbbell': { src: 'assets/star/item-dumbbell.png', kind: 'item', label: '哑铃' },
    'item-barbell': { src: 'assets/star/item-barbell.png', kind: 'item', label: '杠铃' },
    'item-kettlebell': { src: 'assets/star/item-kettlebell.png', kind: 'item', label: '壶铃' },
    'item-band': { src: 'assets/star/item-band.png', kind: 'item', label: '弹力带' },
    'item-foam-roller': { src: 'assets/star/item-foam-roller.png', kind: 'item', label: '泡沫轴' },
    'item-shoe': { src: 'assets/star/item-shoe.png', kind: 'item', label: '运动鞋' },
    'item-glove': { src: 'assets/star/item-glove.png', kind: 'item', label: '运动手套' },
    'item-bottle': { src: 'assets/star/item-bottle.png', kind: 'item', label: '运动水壶' },
    'item-energy-bar': { src: 'assets/star/item-energy-bar.png', kind: 'item', label: '能量棒' },
    'item-watch': { src: 'assets/star/item-watch.png', kind: 'item', label: '运动手环' },
    'item-bike': { src: 'assets/star/item-bike.png', kind: 'item', label: '自行车' },
    'item-basketball': { src: 'assets/star/item-basketball.png', kind: 'item', label: '篮球', types: ['basketball'] },
    'item-tennis': { src: 'assets/star/item-tennis.png', kind: 'item', label: '网球', types: ['tennis'] },
    'item-badminton': { src: 'assets/star/item-badminton.png', kind: 'item', label: '羽毛球', types: ['badminton'] },

    'ui-pin': { src: 'assets/star/ui-pin.png', kind: 'ui', label: '地点' },
    'ui-target': { src: 'assets/star/ui-target.png', kind: 'ui', label: '本周目标' },
    'ui-goal': { src: 'assets/star/ui-goal.png', kind: 'ui', label: '目标' },
    'ui-time': { src: 'assets/star/ui-time.png', kind: 'ui', label: '时间' },
    'ui-data': { src: 'assets/star/ui-data.png', kind: 'ui', label: '数据' },
    'ui-calendar': { src: 'assets/star/ui-calendar.png', kind: 'ui', label: '日历' },
    'ui-tip': { src: 'assets/star/ui-tip.png', kind: 'ui', label: '建议' },
    'ui-settings': { src: 'assets/star/ui-settings.png', kind: 'ui', label: '设置' },
    'ui-custom': { src: 'assets/star/ui-custom.png', kind: 'ui', label: '自定义' },
    'ui-log': { src: 'assets/star/ui-log.png', kind: 'ui', label: '记录' },
    'ui-mail': { src: 'assets/star/ui-mail.png', kind: 'ui', label: '等你的来信' },
    'ui-phone': { src: 'assets/star/ui-phone.png', kind: 'ui', label: '等你电话' },

    'wish-candy': { src: 'assets/star/wish-candy.png', kind: 'ui', label: '星星糖', sub: '心愿提示' },
    'photo-smile': { src: 'assets/star/photo-smile.png', kind: 'scene', label: '笑一个吧', sub: '照片' },
    'import-slow': { src: 'assets/star/import-slow.png', kind: 'scene', label: '慢一点', sub: '导入' },
    thinker: { src: 'assets/star/thinker.png', kind: 'scene', label: '思想者', sub: '目标' },
    'item-machine': { src: 'assets/star/item-machine.png', kind: 'item', label: '固定器械' },
    'item-cable': { src: 'assets/star/item-cable.png', kind: 'item', label: '绳索' },

    'weather-clear': { src: 'assets/star/weather-clear.png', kind: 'weather', label: '晴' },
    'weather-partly': { src: 'assets/star/weather-partly.png', kind: 'weather', label: '多云' },
    'weather-cloudy': { src: 'assets/star/weather-cloudy.png', kind: 'weather', label: '阴' },
    'weather-overcast': { src: 'assets/star/weather-overcast.png', kind: 'weather', label: '闷 / 霾' },
    'weather-rain': { src: 'assets/star/weather-rain.png', kind: 'weather', label: '雨' },
    'weather-storm': { src: 'assets/star/weather-storm.png', kind: 'weather', label: '雷雨' },
    'weather-snow': { src: 'assets/star/weather-snow.png', kind: 'weather', label: '雪' },
    'weather-fog': { src: 'assets/star/weather-fog.png', kind: 'weather', label: '雾' },
  };

  /* ---------- 2. 力量部位 → 可选主图 ---------- */
  const PART_ARTS = {
    back: ['back', 'back2', 'back3'],
    chest: ['chest', 'chest2'],
    shoulders: ['shoulders', 'shoulders2'],
    arms: ['arms', 'arms2'],
    core: ['core'],
    legs: ['legs', 'legs2'],
  };

  /* ---------- 3. 运动 ---------- */
  /* form: strength / cardio / yoga / custom / activity
     activity 用 fields 声明通用详情；其余沿用原有专属表单 */
  const SPORTS = {
    strength: {
      label: '力量训练',
      short: '力量',
      group: 'power',
      icon: 'dumbbell',
      color: 'var(--c-strength)',
      form: 'strength',
      art: 'chest',
      logo: 'bread', // 运动库入口 logo；记录默认主图仍是 chest
      emptyTitle: '还没有力量记录',
      emptyDesc: '记下第一次力量训练，容量、组数和部位会在这里慢慢长出来。',
      chartHint: '容量趋势、部位分布和动作 Top 5',
    },
    jump: {
      label: '跳绳',
      short: '跳绳',
      group: 'power',
      icon: 'jump',
      color: 'var(--c-jump)',
      form: 'activity',
      art: 'jump',
      fields: ['count'],
      emptyTitle: '还没有跳绳记录',
      emptyDesc: '先记一次，看看一分钟能跳多少、一周能跳几次。',
      chartHint: '个数、时长与频次',
    },
    run: {
      label: '跑步',
      short: '跑步',
      group: 'outdoor',
      icon: 'footprint',
      color: 'var(--c-run)',
      form: 'cardio',
      art: 'run',
      emptyTitle: '还没有跑步记录',
      emptyDesc: '记下第一次跑步，距离、配速和累计里程会在这里长出来。',
      chartHint: '距离、配速与累计里程',
    },
    incline: {
      label: '爬坡',
      short: '爬坡',
      group: 'outdoor',
      icon: 'mountain',
      color: 'var(--c-incline)',
      form: 'cardio',
      art: 'incline',
      emptyTitle: '还没有爬坡记录',
      emptyDesc: '跑步机上的坡度和距离也值得记。先记一次，之后看坡度趋势。',
      chartHint: '坡度、速度与距离',
    },
    hike: {
      label: '徒步',
      short: '徒步',
      group: 'outdoor',
      icon: 'mountain',
      color: 'var(--c-hike)',
      form: 'activity',
      art: 'hike',
      fields: ['distanceKm', 'elevationM'],
      emptyTitle: '还没有徒步记录',
      emptyDesc: '把走过的路和爬升记下来，山会替你记住。',
      chartHint: '距离、爬升与路线',
    },
    cycle: {
      label: '骑行',
      short: '骑行',
      group: 'outdoor',
      icon: 'bike',
      color: 'var(--c-cycle)',
      form: 'activity',
      art: 'cycle',
      fields: ['distanceKm', 'elevationM'],
      emptyTitle: '还没有骑行记录',
      emptyDesc: '记下第一次骑行，距离和平均速度会在这里排开。',
      chartHint: '距离、速度与爬升',
    },
    swim: {
      label: '游泳',
      short: '游泳',
      group: 'water',
      icon: 'wave',
      color: 'var(--c-swim)',
      form: 'cardio',
      art: 'swim',
      emptyTitle: '还没有游泳记录',
      emptyDesc: '记下第一次下水，SWOLF、泳姿和距离会在这里排开。',
      chartHint: 'SWOLF、泳姿占比和距离',
    },
    climb: {
      label: '攀岩',
      short: '攀岩',
      group: 'water',
      icon: 'climb',
      color: 'var(--c-climb)',
      form: 'activity',
      art: 'climb',
      fields: ['routes', 'grade'],
      emptyTitle: '还没有攀岩记录',
      emptyDesc: '线路、难度和尝试次数都值得记，下一次会更有数。',
      chartHint: '线路数、难度与频次',
    },
    basketball: {
      label: '篮球',
      short: '篮球',
      group: 'ball',
      icon: 'basketball',
      color: 'var(--c-basketball)',
      form: 'activity',
      art: 'item-basketball',
      fields: ['rounds', 'score'],
      emptyTitle: '还没有篮球记录',
      emptyDesc: '记下局数、比分和打了多久，球场的记忆不会散。',
      chartHint: '局数、时长与频次',
    },
    tennis: {
      label: '网球',
      short: '网球',
      group: 'ball',
      icon: 'tennis',
      color: 'var(--c-tennis)',
      form: 'activity',
      art: 'item-tennis',
      fields: ['rounds', 'score'],
      emptyTitle: '还没有网球记录',
      emptyDesc: '记下盘数、比分和在场上的时间，手感会留下轨迹。',
      chartHint: '盘数、时长与频次',
    },
    badminton: {
      label: '羽毛球',
      short: '羽毛球',
      group: 'ball',
      icon: 'badminton',
      color: 'var(--c-badminton)',
      form: 'activity',
      art: 'item-badminton',
      fields: ['rounds', 'score'],
      emptyTitle: '还没有羽毛球记录',
      emptyDesc: '记下局数、比分和打了多久，下次约球更有底。',
      chartHint: '局数、时长与频次',
    },
    yoga: {
      label: '瑜伽',
      short: '瑜伽',
      group: 'mind',
      icon: 'sparkle',
      color: 'var(--c-yoga)',
      form: 'yoga',
      art: 'yoga',
      emptyTitle: '还没有瑜伽记录',
      emptyDesc: '垫上、器械都算。记一次，看看一周能练几次。',
      chartHint: '出勤、课程和时长',
    },
    stretch: {
      label: '拉伸',
      short: '拉伸',
      group: 'mind',
      icon: 'stretch',
      color: 'var(--c-stretch)',
      form: 'activity',
      art: 'stretch',
      fields: [],
      emptyTitle: '还没有拉伸记录',
      emptyDesc: '十分钟也算。把身体的“松一口气”记下来。',
      chartHint: '时长、频次与恢复',
    },
    custom: {
      label: '自定义',
      short: '自定义',
      group: 'other',
      icon: 'star',
      color: 'var(--c-custom)',
      form: 'custom',
      art: 'ui-custom',
      emptyTitle: '还没有自定义记录',
      emptyDesc: '在设置里定义自己的运动与指标，这里会接住它。',
      chartHint: '按你定义的指标汇总',
    },
  };

  const TYPE_ORDER = [
    'strength', 'jump',
    'run', 'incline', 'hike', 'cycle',
    'swim', 'climb',
    'basketball', 'tennis', 'badminton',
    'yoga', 'stretch',
    'custom',
  ];

  const GROUPS = [
    { id: 'power', label: '力量与体能', sports: ['strength', 'jump'] },
    { id: 'outdoor', label: '跑步与户外', sports: ['run', 'incline', 'hike', 'cycle'] },
    { id: 'water', label: '水上与攀爬', sports: ['swim', 'climb'] },
    { id: 'ball', label: '球类', sports: ['basketball', 'tennis', 'badminton'] },
    { id: 'mind', label: '身心与恢复', sports: ['yoga', 'stretch'] },
    { id: 'other', label: '更多', sports: ['custom'] },
  ];

  /* ---------- 4. 通用详情字段 ---------- */
  const FIELDS = {
    distanceKm: { key: 'distanceKm', label: '距离', unit: 'km', type: 'number', min: 0, max: 500, step: '0.01', placeholder: '8.4' },
    elevationM: { key: 'elevationM', label: '爬升', unit: 'm', type: 'number', min: 0, max: 10000, step: '1', placeholder: '320' },
    routes: { key: 'routes', label: '完成线路', unit: '条', type: 'number', min: 0, max: 99, step: '1', placeholder: '5' },
    grade: { key: 'grade', label: '最高难度', unit: '', type: 'text', max: 20, placeholder: '5.10a / V4' },
    count: { key: 'count', label: '跳绳个数', unit: '个', type: 'number', min: 0, max: 50000, step: '1', placeholder: '1200' },
    rounds: { key: 'rounds', label: '局数', unit: '局', type: 'number', min: 0, max: 99, step: '1', placeholder: '3' },
    score: { key: 'score', label: '比分', unit: '', type: 'text', max: 20, placeholder: '21:18' },
  };

  /* ---------- 5. 器械 / 装备 / 恢复 ---------- */
  const EQUIPMENT = [
    { id: 'barbell', label: '杠铃', art: 'item-barbell' },
    { id: 'dumbbell', label: '哑铃', art: 'item-dumbbell' },
    { id: 'kettlebell', label: '壶铃', art: 'item-kettlebell' },
    { id: 'machine', label: '固定器械', art: 'item-machine' },
    { id: 'cable', label: '绳索', art: 'item-cable' },
    { id: 'band', label: '弹力带', art: 'item-band' },
    { id: 'bodyweight', label: '徒手', art: '' },
    { id: 'other', label: '其他', art: '' },
  ];

  const RECOVERY = [
    { art: 'item-foam-roller', title: '泡沫轴放松', desc: '练后 5 分钟，滚一滚大腿和背部。' },
    { art: 'item-bottle', title: '把水补回来', desc: '长时间训练后，别等口渴才喝。' },
    { art: 'item-energy-bar', title: '练后补给', desc: '30 分钟内补一点碳水和蛋白质。' },
  ];

  /* ---------- 6. 纯函数 ---------- */
  const TYPE_MAP = TYPE_ORDER.reduce(function (out, id) {
    out[id] = SPORTS[id];
    return out;
  }, {});

  function byId(id) {
    return TYPE_MAP[id] || null;
  }

  function types() {
    return TYPE_ORDER.slice();
  }

  function groups() {
    return GROUPS.map(function (group) {
      return {
        id: group.id,
        label: group.label,
        sports: group.sports.map(function (id) {
          return Object.assign({ id: id }, SPORTS[id]);
        }),
      };
    });
  }

  function partArts(parts) {
    const selected = Array.isArray(parts) ? parts : [];
    const out = [];
    selected.forEach(function (part) {
      (PART_ARTS[part] || []).forEach(function (key) {
        if (out.indexOf(key) < 0) out.push(key);
      });
    });
    return out;
  }

  function artsFor(type, detail) {
    const d = detail || {};
    if (type === 'strength') {
      const picked = partArts(d.parts);
      return picked.length ? picked : ['chest', 'chest2', 'back', 'back2', 'back3', 'shoulders', 'shoulders2', 'arms', 'arms2', 'core', 'legs', 'legs2'];
    }
    if (type === 'run') return ['run', 'run2'];
    if (type === 'hike') return ['hike', 'hike2'];
    if (type === 'swim') return d.stroke === 'breaststroke' ? ['swim2', 'swim'] : ['swim', 'swim2'];
    if (type === 'incline') return ['incline'];
    const sport = byId(type);
    return sport && sport.art ? [sport.art] : ['magic'];
  }

  function defaultArt(type, detail) {
    return artsFor(type, detail)[0] || 'magic';
  }

  function fieldsFor(type) {
    const sport = byId(type);
    if (!sport || !sport.fields) return [];
    return sport.fields.map(function (key) { return FIELDS[key]; }).filter(Boolean);
  }

  function equipment(id) {
    for (let i = 0; i < EQUIPMENT.length; i += 1) {
      if (EQUIPMENT[i].id === id) return EQUIPMENT[i];
    }
    return null;
  }

  function art(key) {
    return ARTS[key] || null;
  }

  const ART_SRC = Object.keys(ARTS).reduce(function (out, key) {
    out[key] = ARTS[key].src;
    return out;
  }, {});

  SL.CATALOG = {
    version: VERSION,
    arts: ARTS,
    artSrc: ART_SRC,
    parts: PART_ARTS,
    sports: SPORTS,
    types: types,
    groups: groups,
    byId: byId,
    fields: FIELDS,
    fieldsFor: fieldsFor,
    equipment: EQUIPMENT,
    equipmentById: equipment,
    recovery: RECOVERY,
    artsFor: artsFor,
    defaultArt: defaultArt,
    partArts: partArts,
  };
})();
