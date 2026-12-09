# 星练 Starlog · 技术方案

> 状态：已定稿，作为实现的唯一技术口径。任何改动先改这份文档，再改代码。
>
> 新功能（2026-12-08）：数据导入、心愿清单、训练照片见 [data-import-wishlist-photos.md](./data-import-wishlist-photos.md)。本文只记录与之相关的技术契约增量。

## 0. TL;DR

- **纯静态站点**：HTML + CSS + 原生 JS，零依赖、零构建、零外链；唯一的大资源是本地标题字体。
- **6 个页面** + 3 个开发用页面（自测页、图表画廊、视觉基线），通过相对路径互链。
- **角色**：`星星人/星星人原图/` 的实拍图，用户已用修图软件**抠成透明底**放在 `星星人/星星人已抠图/`；选中的 14 张改名落到 `assets/star/`，清单在 `SL.UI.ART`，对应关系在 `assets/star/MAPPING.md`；40px 小头像用照着照片画的 `starFace`。2026-12-08 另启用 4 张界面图（心愿主图 / 提示 / 照片 / 导入），其中「最棒的礼物」复用已有 `gift`，实际新增 3 个文件，不算运动主图。
- **字体**：标题用站酷快乐体（本地 856KB woff2），正文用系统栈。
- **数据**：`localStorage` 主文档 + 照片侧库，版本化 + JSON 导出/导入 + 合并逻辑。
- **图表**：手写 SVG（折线 / 柱状 / 环形）+ 原生 HTML 网格（日历 / 方块），无图表库。
- **部署**：GitHub Pages，`user.github.io/repo/` 子路径下可直接运行。
- **兼容**：Chrome / Edge 111+、Safari 16.4+、Firefox 113+；不使用 `oklch`、`color-mix`、`:has`、ES Module。

---

## 1. 选型与理由

| 决策 | 采用 | 理由 | 否决的方案 |
| --- | --- | --- | --- |
| 应用形态 | 多页静态站（6 个 HTML） | Pages 直接可跑、无路由服务端要求、每屏可独立验收 | SPA + hash 路由（首屏更重，check_design 难逐屏量） |
| 框架 | 无 | 6 个页面、状态简单；省去构建链；用户可自己改 | React / Vue / Vite（本机 shell 无法执行 node，无法构建） |
| 模块方式 | 经典 `<script defer>` + `window.SL` | `file://` 双击可用；无 CORS 问题 | ES Module（`file://` 下被 CORS 拦） |
| 样式 | 手写 CSS + 自定义属性 | 完全可控、体积小、无编译 | Tailwind（需要构建）、CSS-in-JS |
| 数据 | `localStorage` 主文档 + 照片侧库 | 数据量小、同步 API、易于导出 | IndexedDB（复杂且无必要）、后端 |
| 图表 | 手写 SVG + 原生网格（日历） | 视觉与设计系统一致、可访问、体积小 | Chart.js / ECharts（体积大、风格难统一） |
| 图标 | 内联 SVG symbol 表（JS 注入） | 离线可用、`file://` 下不裂、换色方便 | 外链 sprite（`file://` 失败）、图标字体 |
| 标题字体 | 站酷快乐体（本地 856KB woff2） | 用户指定可爱风格；单字重，只给展示层 | 系统字（不够可爱）、外链字体（离线不可用） |
| 正文字体 | 系统中文栈 | 数据与长文优先可读性 | 全站 webfont（体积与可读性） |
| 天气 | Open-Meteo（免费、无需 key） | 浏览器可直连、无账号 | 商业天气 API（要 key）、自己写代理（要后端） |
| 托管 | GitHub Pages | 免费、公开、够用 | Vercel / Netlify（同样可行，但用户指定 GitHub） |

---

## 2. 运行架构

```
页面 HTML（结构骨架 + 内联 script 引页脚本）
   │
   ├─ assets/store.js    SL.Store   本地读写 / CRUD / 迁移 / 导入导出 / 合并
   ├─ assets/stats.js    SL.Stats   区间 / 聚合 / 连续周 / 容量 / 配速
   ├─ assets/rules.js    SL.Rules   8 条建议规则的触发与排序
   ├─ assets/ui.js       SL.UI      图标、星人、导航、toast、弹窗、格式化、天气
   ├─ assets/charts.js   SL.Charts  折线 / 柱状 / 环形（SVG）+ 日历（HTML 网格）
   └─ assets/seed.js     SL.Seed    首次访问的示例数据
        │
        └─ page-*.js 读 store → 调 stats/rules → 用 ui/charts 渲染
```

单向数据流：**页面加载时读一次存储 → 渲染 → 用户操作 → 写存储 → 局部重渲染或跳转**。不做全局状态管理，不引入事件总线（跨标签页同步用浏览器原生 `storage` 事件）。

---

## 3. 文件结构

```
fitness-log/
├─ index.html                 看板
├─ log.html                   记录（新建 / 编辑）
├─ sport.html                 运动专属页（?type=）
├─ day.html                   当天记录（?date=）
├─ settings.html              设置
├─ import.html                数据导入（华为 / CSV / 表格）
├─ _selftest.html             自测页（不上画布、不发布导航）
├─ charts.html                 图表画廊（不上画布；设计台量不到下划线页面，所以用普通文件名）
├─ _charts.html                图表画廊的别名，跳到 charts.html（保留旧文件名）
├─ _styleguide.html           视觉基线检查页（不上画布）
├─ sgcheck.html               开发检查页入口（链到上面这些，不上画布）
├─ assets/
│  ├─ tokens.css              设计变量（颜色 / 字号 / 间距 / 圆角 / 动效）
│  ├─ app.css                 布局与组件
│  ├─ store.js
│  ├─ stats.js
│  ├─ rules.js
│  ├─ ui.js
│  ├─ charts.js
│  ├─ seed.js
│  ├─ photos.js               照片压缩 / 侧库读写（starlog.photos.v1）
│  ├─ importer.js             华为 / CSV / 表格解析（纯函数）
│  ├─ wishes.js               心愿进度（纯函数）
│  ├─ wish-ui.js              首页心愿区、弹窗、排序、领取
│  ├─ selftest.js             开发用自测运行器（_selftest.html 与 sgcheck.html 共用，不进用户页面）
│  ├─ page-index.js
│  ├─ page-log.js
│  ├─ page-sport.js
│  ├─ page-day.js
│  ├─ page-settings.js
│  ├─ page-import.js
│  ├─ star/                   抠好的透明底公仔与界面插图（22 张，页面引用这里）
│  │  ├─ README.md            文件名 / 抠图要求 / 两张改图的说明
│  │  └─ MAPPING.md           key ↔ 中文名 ↔ 文件名 对照表（素材同名对应）
│  └─ favicon.svg
├─ dsh-fonts/zcool-kuaile.woff2  标题字体（SIL OFL 1.1）
├─ 星星人/                      可选素材归档（原素材源；不进部署包、当前仓库未包含）
│  ├─ 星星人原图/               57 张商品实拍图，按标题命名（13 张实际是 JPEG → .jpg）
│  └─ 星星人已抠图/             53 张透明底抠图，同名 .png，与 key 一一对应
├─ docs/requirements.md
├─ specs/mission.md
├─ specs/tech-stack.md
├─ specs/roadmap.md
├─ specs/data-import-wishlist-photos.md
├─ .gitignore
├─ .nojekyll
├─ NOTICE.md                     素材与版权声明（实拍图个人使用，不公开分发）
└─ README.md
```

**脚本加载顺序（每个页面都按此顺序，全部 `defer`）**

```html
<script defer src="assets/store.js"></script>
<script defer src="assets/stats.js"></script>
<script defer src="assets/rules.js"></script>
<script defer src="assets/ui.js"></script>
<script defer src="assets/charts.js"></script>
<script defer src="assets/seed.js"></script>
<script defer src="assets/page-xxx.js"></script>
```

页面增量（2026-12-08）：

- 首页：`catalog → store → stats → rules → ui → charts → seed → wishes → wish-ui → page-index`
- 记录页：`catalog → store → ui → photos → page-log`
- 当天页：`catalog → store → stats → rules → ui → photos → page-day`
- 设置页：`catalog → store → ui → photos → page-settings`
- 导入页：`catalog → store → ui → importer → page-import`

开发页（`_selftest.html` / `sgcheck.html`）挂 `store.js` → `stats.js` → `rules.js` → `ui.js` → `charts.js` → `seed.js` → `photos.js` → `importer.js` → `wishes.js` → `selftest.js`。
自测运行器单独成文件，是因为设计台把下划线开头的 HTML 当片段、拍不到截图，`sgcheck.html`（无下划线）要挂同一套用例才能自动核对；用例本身只写一份。

`defer` 保证按书写顺序执行、且在 DOM 解析完后执行。页面脚本只暴露一个 `init()`，由自身在 `DOMContentLoaded` 后调用。

---

## 4. 数据模型

### 4.1 顶层文档

```js
{
  v: 1,
  settings: { ... },
  customTypes: [ ... ],
  sessions: [ ... ],
  wishes: [ ... ]
}
```

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `v` | number | schema 版本，当前 `1` |
| `settings` | object | 见 4.2 |
| `customTypes` | array | 用户自定义运动类型，见 4.4 |
| `sessions` | array | 训练记录，见 4.3，按 `date` + `startTime` 倒序展示 |
| `wishes` | array | 心愿清单，顺序即优先级，见 4.7 |

照片不放在主文档，单独存 `starlog.photos.v1`；`session.photoIds` 只存引用。

### 4.2 settings

```js
{
  weeklyGoalCount: 4,        // 每周目标次数
  weeklyGoalMinutes: 180,    // 每周目标分钟
  weekStartsOn: 1,           // 0=周日, 1=周一
  autoWeather: false,        // 是否允许自动获取天气（默认关闭）
  lastBackupAt: null,        // 上次导出时间 ISO 字符串
  demoCleared: false         // 是否已清除过示例数据（清过就不再自动灌）
}
```

### 4.3 session

```js
{
  id: "s_1759411200000_a1b2",
  type: "strength",              // strength | incline | swim | run | yoga | custom
  customTypeId: null,            // type=custom 时必填
  date: "2026-12-02",            // 本地日期字符串，绝不用 UTC 换算
  startTime: "19:30",            // 本地时间 HH:mm
  durationMin: 62,               // 分钟，整数
  calories: 480,                 // kcal，可空
  avgHr: 138,                    // bpm，可空
  maxHr: 172,                    // bpm，可空
  performance: 4,                // 1–5 星
  weather: { code: "cloudy", tempC: 18, auto: true },
  note: "",
  photoIds: [],                  // 最多 4 个照片 id，见 4.8
  demo: false,                   // 示例数据标记
  createdAt: 1759411200000,
  updatedAt: 1759411200000,
  detail: { ... }                // 见 4.5
}
```

### 4.4 customType

```js
{
  id: "ct_1759411200000_x9",
  name: "羽毛球",
  color: "#F07AA8",
  icon: "racket",                // 见 ui.js 图标表
  archived: false,
  createdAt: 1759411200000,
  updatedAt: 1759411200000,
  metrics: [
    { id: "m_1", name: "局数", unit: "局", type: "number" },
    { id: "m_2", name: "手感", unit: "", type: "select", options: ["顺", "一般", "差"] },
    { id: "m_3", name: "对手", unit: "", type: "text" }
  ]
}
```

约束：名称 1–20 字；指标 1–8 个；指标名 1–10 字；`select` 选项 2–8 个；`archived` 的类型不再出现在新建选择器，历史记录保留。

### 4.5 detail（按类型）

```js
// strength
{ parts: ["back", "chest"],
  exercises: [
    { name: "高位下拉", sets: [{ weight: 50, reps: 12 }, { weight: 55, reps: 10 }] },
    { name: "坐姿划船", sets: [{ weight: 40, reps: 12 }] }
  ] }

// incline
{ avgGrade: 8, avgSpeed: 4.2, distance: 5.1 }   // % / km/h / km

// swim
{ distance: 1500, poolLength: 50, avgSwolf: 42, stroke: "freestyle" }  // m / m / 无单位

// run
{ avgSpeed: 9.4, distance: 6.2 }                // km/h / km

// yoga（普拉提 · 瑜伽）
{ style: "mat", course: "流瑜伽 60 分钟" }      // mat 垫上 / machine 器械

// custom
{ values: { "m_1": 3, "m_2": "顺", "m_3": "老王" } }
```

### 4.6 枚举

| 枚举 | 取值 |
| --- | --- |
| `type` | `strength` 力量 · `incline` 爬坡 · `swim` 游泳 · `run` 跑步·爬山 · `yoga` 普拉提·瑜伽 · `custom` 自定义 |
| `yogaStyle` | `mat` 垫上 · `machine` 器械 |
| `parts` | `back` 背部 · `chest` 胸部 · `shoulders` 肩部 · `arms` 手臂 · `core` 腹部 · `legs` 臀腿 |
| `stroke` | `freestyle` 自由泳 · `breaststroke` 蛙泳 · `backstroke` 仰泳 · `butterfly` 蝶泳 · `medley` 混合 |
| `weather.code` | `clear` 晴 · `partly` 多云 · `cloudy` 阴 · `overcast` 霾/闷 · `rain` 雨 · `storm` 雷雨 · `snow` 雪 · `fog` 雾 |

> 枚举的 `id` 永久稳定（写进存储），中文标签只在渲染层映射。改文案不迁移数据。

### 4.7 wish

```js
{
  id: 'w_1759...',
  title: '我想买一双跑鞋',
  reward: '给自己买那双跑鞋',
  goal: { metric: 'count', period: 'week', value: 4 },
  createdAt: 1765...,
  updatedAt: 1765...,
  notifiedAt: null,
  claimedAt: null
}
```

约束：

- 最多 12 个，数组顺序即优先级；新增插到最前。
- `title` / `reward` 1–40 字。
- `metric`：`count` 次数 / `minutes` 分钟 / `streak` 连续周。
- `period`：`week` 本周 / `month` 本月 / `all` 不限；`streak` 忽略 `period`。
- `value`：次数/分钟 1–999；连续周 1–52。
- 编辑后目标变化则清空 `notifiedAt` / `claimedAt`，重新进入进行中。
- 加性字段，不升 `v`；旧文档 normalize 补 `[]`。

### 4.8 照片侧库

- 键：`starlog.photos.v1`，值：`{ [id]: dataUrl }`。
- 只接受 `data:image/(jpeg|png|webp);base64,`。
- 每条记录最多 4 个 `photoIds`；独立压缩参数见 [data-import-wishlist-photos.md](./data-import-wishlist-photos.md) 第 4.3 节。
- 备份时由设置页读取侧库，写入导出的 `data.photos`；恢复/合并/清空按 feature spec 处理。

---

## 5. 派生指标定义（必须按此实现，否则图表口径会漂）

| 指标 | 定义 | 边界 |
| --- | --- | --- |
| 组数 `sets` | Σ 每个动作的 `sets.length` | 无动作 = 0 |
| 容量 `volume` | Σ(`weight` × `reps`)，单位 kg | `weight = 0`（自重）计组数、不计容量 |
| 配速 `pace` | `60 / avgSpeed` 分钟/公里 | `avgSpeed <= 0` 时返回 null，不显示 |
| 平均表现 | 区间内 `performance` 的算术平均，保留 1 位小数 | 无记录返回 null |
| 连续周 | 从本周（或上周，若本周尚未练）往回数，连续「每周 ≥1 条记录」的周数 | 跨年按自然周；`weekStartsOn` 生效 |
| 本周次数 | 本周起始日 00:00 至今天的记录数 | 未来日期记录不计 |
| 区间 30d | 今天减 29 天 至 今天 | 含两端 |
| 区间 12w | 本周起始日往前 11 周的起始日 至 今天 | 含两端 |
| 区间 ytd | 当年 1 月 1 日 至 今天 | 含两端 |
| 区间 all | 全部 | — |
| 月频次 | 按 `YYYY-MM` 分组的记录数 | — |
| 年频次 | 按 `YYYY` 分组的记录数 | — |
| 部位最近训练 | 该部位最近一条力量记录的 `date` 距今天数 | 无记录返回 null |

---

## 6. 存储与导入导出

### 6.1 键与版本

- 主文档键：`starlog.v1`（键带版本，字段里也有 `v`，双保险）。
- 照片侧库键：`starlog.photos.v1`，只存压缩后的 data URL；主文档损坏不连带删照片，照片坏条目逐条跳过。
- 读取时：解析失败 → 把原始字符串另存为 `starlog.broken.<timestamp>` → 用默认空文档继续 → 顶部提示「本地数据损坏，已另存一份」。
- `v` 小于当前版本 → 走迁移函数链（`migrate_0_to_1`…），迁移逐级执行、幂等。
- 未知字段保留，不静默丢弃。

### 6.2 读写与失败

- 启动时做一次可用性探测（`setItem` + `removeItem` 小值）。
- 不可用（无痕模式 / 禁用）→ `SL.Store.available = false` → 内存兜底 + 全站顶部常驻提示「本次记录不会保存」。
- 写入 `try/catch`：`QuotaExceededError` → 抛 `SL.Store.QuotaError` → 提示「空间不足，先导出备份」。
- 监听跨标签页 `storage` 事件：其他标签改了数据 → 当前页提示「数据已更新」并提供刷新。

### 6.3 导出格式

文件名：`starlog-backup-2026-12-02.json`

```json
{
  "app": "starlog",
  "schema": 1,
  "exportedAt": "2026-12-02T23:40:00+08:00",
  "data": {
    "settings": { "...": "..." },
    "customTypes": [],
    "sessions": [],
    "wishes": [],
    "photos": { "ph_xxx": "data:image/jpeg;base64,..." }
  }
}
```

- 旧备份没有 `wishes` / `photos` 仍可被 `parseImport` 解析；`photos` 只在导出时由设置页从侧库注入，`Store.exportDoc` 本身保持纯函数。
- 照片会让备份变大；超过 10MB 导入上限时提示先减少照片或分两次导出。

### 6.4 导入

- 接受两种输入：带 `app/schema` 外壳的导出文件，或裸的 `data` 对象（便于手工编辑）。
- 校验：`sessions` 必须是数组；每条至少有 `id / type / date`；`customTypes` / `wishes` 数组；`settings` 对象（缺字段用默认值补齐）；`photos` 对象逐条校验 data URL。
- 大小上限 10MB；解析失败或校验失败 → 返回 `{ ok:false, errors:[...] }`，逐条列出原因，不是笼统的「导入失败」。
- 注意：按用户要求，JSON 备份的导入按钮已移除，当前只保留导出留档；华为/表格训练记录走 `import.html` 的 `SL.Importer`，不是这个入口。`parseImport` / `merge` 仍保留在数据层与自测中。
- 导入前展示预览：`N 条记录 / M 个自定义类型 / 日期范围`，再让用户选：
  - **替换**：整份覆盖（先自动导出一份当前数据）。
  - **合并**：调用 `merge(current, incoming)`。

### 6.5 合并规则（导入与未来云同步共用）

```js
merge(a, b) -> {
  doc,                                  // 合并结果
  stats: { added, updated, kept }      // 给 UI 展示
}
```

- 按 `sessions[].id` 对齐：只有一边 → 取之；两边都有 → 取 `updatedAt` 更新的；相同 → 保留 `a`。
- `customTypes` / `wishes` 同理（同样带 `updatedAt`）；心愿合并后按左数组顺序、右侧新增追加。
- `settings` 取 `b` 中非 `null/undefined` 的字段覆盖 `a`。
- `demo: true` 的记录不参与「新增」计数，但仍按 id 去重。
- 照片按 id 合并；同 id 以 `a` 为准（照片不可变）。
- 合并函数纯函数、不改入参，便于自测。

### 6.6 示例数据（`seed.js`）

- `SL.Seed.build({ today })` → `{ customTypes, sessions }`：纯函数，只吃 `today`（缺省本地今天）；同一个 `today` 两次生成逐字一致。
- `SL.Seed.ensure(options)` → `{ seeded, added, reason }`，`reason` = `seeded` / `cleared` / `occupied` / `no-store`：只在「`settings.demoCleared` 为假且 `sessions` 为空」时写入 34 条 `demo: true` 记录。
- `SL.Seed.clear()` → `{ removed, kept, customTypeRemoved, reason }`：只删 `demo: true` 的记录；示例自定义类型（带 `demo: true`）在没有记录引用时一起删；写完置 `settings.demoCleared = true`。
- `SL.Seed.demoCount(doc)` → number：给设置页判断要不要显示「清除示例」。
- id 形如 `demo_01_run`，不与 `s_<毫秒>_<4 位>` 撞；`createdAt` / `updatedAt` 由 `date + startTime` 反推，不依赖 `Date.now()`。
- 六页在 Phase 8 才真正调用 `ensure()`；本 phase 只在 `_selftest.html` / `sgcheck.html` 里跑 S 段。

---

## 7. 图表（`charts.js`）

### 7.1 公共约定

- 每个图表函数签名：`SL.Charts.xxx(el, options) -> { update(dataOrOptions), destroy() }`。
- `options`：
  ```js
  {
    data: [{ label: '10/12', value: 7400, color: 'var(--gold)' }], // 必填；只认 label + value（图表不认识 session）
    height: 180,          // px；条形图不给就按条数算（每条 30 + 8）
    aria: '近 12 周容量趋势，从 6,200 公斤到 9,300 公斤',
    format: (v) => ...,    // 数值格式化（tooltip / 数值标签 / 图例）；不给就用千分位整数
    suffix: ' kg',         // 没给 format 时的单位后缀
    min, max,              // 显式锁死数值轴（柱状默认从 0 起）
    color: 'var(--gold)',  // 单序列颜色；环形按 PALETTE 轮色
    totalLabel: '次'       // 环形中心的单位
  }
  ```
- 用 `ResizeObserver` 监听容器宽度，宽度变化超过 8px 时以实际像素宽重绘（`viewBox` 与容器同宽，文字不变形）；重绘放在 `setTimeout(0)` 里，避免 RO 循环报错。
- 共享一个 tooltip 节点（`#sl-tooltip`，`position: fixed`），`pointermove` 时定位、`pointerleave` 隐藏；触屏用 `pointerdown`。
- 空数据：不画坐标轴，由页面渲染统一空状态（星人小像 + 一句话 + CTA）；容器置 `data-empty="true"`，`update()` 有数据后自动恢复。
- 单点数据：只画点 + 数值标签，不画线（避免 `d` 路径出错）；数值轴把 0 也算进定义域，免得出现只有刻度没有内容的空轴。
- 数值轴：折线可以不从 0 起（数据都挤在高位时从 0 画会把线压成贴底的一条），柱状固定从 0 起；顶部留 8% 余量；刻度含两端 3–5 个；`tabular-nums`。
- 每个 SVG 带 `role="img"` 和 `aria-label`（例如「近 12 周容量趋势，从 6,200 到 9,300 公斤」）。

**日历（`calendar`）是目前唯一不用 SVG 的图表**：逐日 Tab 焦点、点击进当天页、读屏摘要都靠原生 `<a>`；塞进 SVG 就得自己写 `tabindex` 和键盘事件，反而更容易坏。日历也不注册 `ResizeObserver` —— 7 列是百分比宽度，不需要按像素重画。契约（Phase 7 冻结）：

```js
SL.Charts.calendar(el, {
  month: '2026-01',   // 必填 YYYY-MM；非法 → 不画网格、容器置 data-empty="true"
  today: '2026-01-18', // 金框那天；缺省用本地今天（按本地年月日取，不用 toISOString）
  days: [             // 只认「某天有哪几种运动」，不认识 session
    { date: '2026-01-05', items: [{ type: 'strength', label: '力量', color: 'var(--c-strength)' }] }
  ],
  maxDots: 3,                            // 每格最多几个色点，超出显示 +N
  href: function (date) { return 'day.html?date=' + date; }, // 缺省就是这个
  aria: '2026 年 1 月的训练日历'
})
```

- 周一开头固定 7 列；本月**每一天**都是 `<a href="day.html?date=…">`，Tab 能逐日走；相邻月补灰、不是链接、`aria-hidden="true"`。
- 每格：日号 + 最多 `maxDots` 个运动色点 + `+N`；今天加 `is-today` 与 `aria-current="date"`。
- 每格 `aria-label` = 日期 + 星期 + 当天运动（「1 月 5 日 周一，力量、跑步」），没记录写「没有记录」；hover 的 tooltip 列出全部运动，不受 `maxDots` 限制。
- 月份有效但没有记录也照常画网格（「这个月一条都没练」本身就是要看的信息）；`data-empty` 只表示月份非法。
- `update({ month, days })` 切月 / 换数据；`destroy()` 清空容器并收起 tooltip。

### 7.2 图表清单

| 函数 | 用途 | 关键点 |
| --- | --- | --- |
| `line` | 容量 / 距离 / 速度 / 心率 / 表现趋势 | 单序列 + 可选面积（平涂，不做渐变彩带）；y 轴 3–5 个刻度 |
| `bars` | 部位分布、动作 Top5、单选指标分布 | 横向条 + 标签 + 数值；按值的比例 |
| `columns` | 每月次数、每月容量 | 纵向柱；0 值也占位 |
| `donut` | 泳姿分布、自定义类型分布 | 中心显示总数；颜色用类型色 |
| `calendar` | 月历星图 | 7 列（周一开头）；每天最多 3 个运动色点，超出显示 `+N`；每天一个链接，Tab 逐日走；今天金框 |
| `tiles` | 运动频次方块 | 只负责布局与数字翻转，外观在 CSS 里按 `data-type` 定制 |

### 7.3 数字格式

| 场景 | 格式 | 示例 |
| --- | --- | --- |
| 时长 | `1 小时 12 分` / `48 分` | 列表、卡片 |
| 时长（紧凑） | `1.2 h` | 方块 hover |
| 距离 | 1 位小数 + `km` | `6.2 km` |
| 配速 | `6'23"/km` | 由速度换算 |
| 容量 | 千分位 + `kg` | `8,400 kg` |
| 心率 | 整数 + `bpm` | `138 bpm` |
| 表现 | 星形 `★★★★☆` + 数值 | — |

---

## 8. 页面与 URL

| 页面 | 参数 | 行为 |
| --- | --- | --- |
| `index.html` | `?empty=1` 预览空状态 | 看板 |
| `log.html` | `?id=` 编辑；`?type=` 预选；`?date=` 预填日期；`?ref=` 保存后回跳（白名单校验） | 记录表单 |
| `sport.html` | `?type=strength\|incline\|swim\|run\|custom`；`&id=ct_xxx` | 运动专属页；无参数默认力量 |
| `day.html` | `?date=YYYY-MM-DD`；缺省今天 | 当天记录 |
| `settings.html` | — | 设置 |
| `import.html` | — | 数据导入（华为 / CSV / 表格），导航高亮“设置” |

- 所有链接用相对路径（`index.html`，不是 `/index.html`），确保 Pages 子路径可用。
- `?ref=` 只接受同站页面白名单（`index.html` / `sport.html` / `day.html`），防止开放跳转。
- 未识别参数或非法值 → 回退默认，并在控制台 `warn`，不抛错。

---

## 9. 编码约定

### 9.1 全局

- 每个文件一个 IIFE：`(function () { 'use strict'; ... window.SL.X = {...}; })();`
- 禁止 `var`；用 `const` / `let`。目标 ES2020。
- 所有用户输入写进 HTML 前必须过 `SL.UI.esc()`；**禁止**把用户字符串直接拼进 `innerHTML`。
- 事件用委托（`document.addEventListener('click', ...)` + `data-action`），避免动态列表重复绑定。
- 不写 `onclick=""` 内联事件；CSP 友好。

### 9.2 日期与数字

- 日期统一 `YYYY-MM-DD` 字符串；解析用 `new Date(y, m-1, d)`（本地零点）；**禁止** `toISOString().slice(0,10)`（会偏一天）。
- 今天用 `SL.UI.todayYmd()`。
- 周起始日按 `settings.weekStartsOn` 计算。
- 所有数字展示走 `SL.UI.fmt.*`，不在模板里手写 `toFixed`。

### 9.3 CSS

- 颜色、字号、间距、圆角、时长一律用 `tokens.css` 里的变量，不写魔法值。
- 类名：`.card`、`.card__title`、`.card--wide`、`.is-active`；状态用 `[data-state]` / `[aria-pressed]`。
- 布局用 Grid / Flex + `gap`；不用浮动、不用负边距叠层。
- 断点：`< 720px` 单列 + 底部标签栏；`720–1023px` 单列 + 顶栏；`>= 1024px` 左侧栏 232px + 内容最大 1200px。
- 不写 `!important`；不写 `@import`。

### 9.4 注释

- 文件头写「这个文件负责什么、被谁用」。
- 复杂规则（建议引擎阈值、合并策略）必须写「为什么是这个数」。

---

## 10. 视觉实现（tokens）

```css
:root {
  /* 底与面：奶油纸 */
  --bg: #F6F2E6;
  --bg-glow: radial-gradient(900px 520px at 6% -10%, rgba(158,196,140,.22), transparent 62%),
    radial-gradient(760px 460px at 94% -6%, rgba(250,182,140,.24), transparent 60%);
  --surface: #FFFFFF;
  --surface-2: #FBF6EC;
  --surface-3: #F3EBDB;
  --line: rgba(96,72,48,.12);
  --line-strong: rgba(96,72,48,.22);

  /* 奶油贴纸 */
  --cream: #FFF4D9;
  --cream-2: #FFE9BC;
  --cream-ink: #4A3418;
  --cream-muted: #8C7248;
  --cream-line: rgba(74,52,24,.18);
  --cream-line-strong: rgba(74,52,24,.30);
  --gold-deep: #C97C2E;

  /* 字 */
  --text: #3C2C1F;
  --muted: #77624F;
  --faint: #82705D;

  /* 主色：杏桃 */
  --gold: #F5A85C;
  --gold-hi: #FFC078;
  --gold-ink: #3C2712;
  --gold-edge: #D8863C;
  --gold-soft: rgba(245,168,92,.16);
  --gold-line: rgba(245,168,92,.42);

  /* 运动色（只用于图标/圆点/条形，不用于正文） */
  --c-strength: #EE8E78;  --c-strength-soft: rgba(238,142,120,.16);
  --c-incline:  #86BE6F;  --c-incline-soft:  rgba(134,190,111,.16);
  --c-swim:     #5FBEDC;  --c-swim-soft:     rgba(95,190,220,.16);
  --c-run:      #9E85E6;  --c-run-soft:      rgba(158,133,230,.16);
  --c-custom:   #E887B0;  --c-custom-soft:   rgba(232,135,176,.16);

  /* 语义 */
  --ok: #4FBB94;    --ok-soft: rgba(79,187,148,.16);
  --warn: #E8A03C;  --warn-soft: rgba(232,160,60,.16);
  --danger: #E06868; --danger-soft: rgba(224,104,104,.16);

  /* 字号阶梯 1.25 */
  --text-xs: 12px; --text-sm: 14px; --text-md: 16px; --text-lg: 20px;
  --text-xl: 24px; --text-2xl: 32px; --text-3xl: 40px; --text-4xl: 56px;

  /* 间距 4/8 */
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px;
  --space-5: 24px; --space-6: 32px; --space-7: 48px; --space-8: 64px;

  /* 圆角 */
  --radius-xs: 8px; --radius-sm: 10px; --radius-md: 14px; --radius-lg: 20px;
  --radius-xl: 28px; --radius-full: 999px;

  /* 影：浅色靠暖棕软影，不靠黑投影 */
  --shadow-1: 0 1px 2px rgba(96,64,32,.08);
  --shadow-2: 0 8px 24px rgba(96,64,32,.10), 0 24px 56px rgba(96,64,32,.08);
  --shadow-gold: 0 4px 0 var(--gold-edge), 0 10px 20px rgba(245,168,92,.26);
  --shadow-sticker: 0 2px 0 rgba(96,64,32,.08), 0 16px 30px rgba(96,64,32,.12);
  --edge: inset 0 1px 0 rgba(255,255,255,.9);

  /* 字体 */
  --font-sans: -apple-system, BlinkMacSystemFont, "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Microsoft YaHei", system-ui, sans-serif;
  --font-display: "ZCOOL KuaiLe", "YouYuan", "Yuanti SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  --font-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;

  /* 动效 */
  --dur-fast: 120ms; --dur: 200ms; --dur-sheet: 320ms;
  --ease: cubic-bezier(.22,1,.36,1);
  --ease-sheet: cubic-bezier(.32,.72,0,1);
  --ease-spring: cubic-bezier(.34,1.4,.64,1);
}
```

> 字体：`@font-face` 由设计台写在 `assets/tokens.css` 顶部，引用 `dsh-fonts/zcool-kuaile.woff2`，已带 `font-display: swap`。只给 `--font-display` 使用（标题、品牌字、空状态标题），正文、表格与**数字**用 `--font-sans`——站酷快乐体的字形手写感强，`0` 和 `1` 单独出现时容易被看成占位符，数据要一眼可读。星人、贴纸、配色已经足够可爱，数字不参与卖萌。

- 纸纹背景：`body::before` 用 6 层极淡暖棕点阵（最大不透明度约 10%），`body::after` 是左上鼠尾草绿、右上杏桃两团柔光；`pointer-events: none`，静止不闪。
- 星星人：用**抠好的透明底公仔**（`assets/star/`）——背景、相纸边、右下角标题全部去掉，公仔本身（含手里道具）不改。路径与角色集中在一张清单里，页面只写 `data-art="magic"`：

```js
SL.UI.ART = {
  magic:       'assets/star/magic.png',        // 可爱魔法 · 首页主场景
  sunny:       'assets/star/sunny.png',        // 有你就是晴天 · 天气
  dreamcatcher:'assets/star/dreamcatcher.png', // 梦境捕手 · 本周目标
  gift:        'assets/star/gift.png',         // 最棒的礼物 · 最近记录空状态 / 心愿清单
  letter:      'assets/star/letter.png',       // 手写的礼物 · 记录页
  fortune:     'assets/star/fortune.png',      // 幸运饼干 · 训练建议
  hug:         'assets/star/hug.png',          // 大大的拥抱 · 当天页
  apple:       'assets/star/apple.png',        // 小苹果 · 保存成功
  bread:       'assets/star/bread.png',        // 强壮面包 · 力量
  run:         'assets/star/run.png',          // 跑向春天 · 跑步
  cheers:      'assets/star/cheers.png',       // 干杯（原道具版，存档）
  curious:     'assets/star/curious.png',      // 保持好奇 · 设置页
  lightup:     'assets/star/lightup.png',      // 点亮（原道具版，存档）
  yoga:        'assets/star/yoga.png',         // 敞开心扉 · 普拉提·瑜伽
  // 训练专用：按练的部位换人（2026-12-05 补）
  chest:       'assets/star/chest.png',        // 绳索练胸 · 胸部力量
  legs:        'assets/star/legs.png',         // 壶铃练腿 · 臀腿
  back:        'assets/star/back.png',         // 绳索练背 · 背部
  shoulders:   'assets/star/shoulders.png',    // 哑铃练肩 · 肩膀
  incline:     'assets/star/incline.png',      // 爬坡（单独一张，2026-12-05 换代，无水印）
  // 界面插图：2026-12-08 启用，不进入运动选择器
  // 最棒的礼物复用已有的 gift，不重复入库
  'wish-candy':'assets/star/wish-candy.png',   // 星星糖 · 心愿提示
  'photo-smile':'assets/star/photo-smile.png', // 笑一个吧 · 照片上传
  'import-slow':'assets/star/import-slow.png'  // 慢一点 · 数据导入
};
```

  `SL.UI.art(key, { size })` 输出 `<img class="art art--md" src="…" alt="" aria-hidden="true" loading="lazy" decoding="async" height>`；按**高度**分档（`sm 88` / `md 132` / `lg 188`，宽度 auto），因为每只公仔胖瘦不同，不能按宽度统一。透明底，所以不加白框、投影、描边。
  图还没到位时（`assets/star/` 空着）：`<img>` 加载失败会被换成虚线占位 `.art--pending`（框里写角色名 + 中文名），**不出现破图、也不拿假图顶替**；图一放进去自动恢复正常，代码不用改。
  **素材规格**：`assets/star/` 里是 RGBA 真透明 PNG（color type 6），单张约 1087×1430——比原图（790×818）大，是修图工具放大过的；单张 0.4–1.1MB，14 张约 8MB，而页面最大只显示 188px 高，压图排到 Phase 19/20。素材源两个目录**同名对应**（名字＝原图右下角标题），所以 key → 中文名 → 文件是一条直线：`magic` → `可爱魔法` → `星星人已抠图/可爱魔法.png` → 落位成 `assets/star/magic.png`；对照表在 `assets/star/MAPPING.md`。
- 7 天小头像：40px 放不下照片，用 `SL.UI.starFace(state)` 输出内联 SVG（照着照片的脸画：圆脸 + 星形瞳孔 + 卷边兜帽 + 腮红），睁眼 / 闭眼两态。原来的 `starPerson` 九姿势退役。
- 周目标格：7 个星人小头像，未练闭眼、练了睁眼；Phase 8 接数据。
- 奶油贴纸卡：`--cream` 底 + `--cream-ink` 字 + 金色虚线边 + `-0.6°` 倾斜，只用于「本周目标」，一屏最多一张；在奶油底上靠边线和阴影区分，不靠换色。
- 软糖主按钮：全圆角 + `0 4px 0 var(--gold-edge)` 实心底边，按下下沉 2px。
- 动效只允许：按钮/卡片 `active` 下沉、hover 上移 1px、小像轻浮、弹层淡入。`prefers-reduced-motion` 下全部归零。
- 对比度（浅色底）：正文 `--text` 对 `--surface` ≥ 11:1；`--muted` ≥ 5:1；12px 的 `--faint` ≥ 4.5:1；奶油卡 `--cream-ink` 对 `--cream` ≥ 10:1；杏桃按钮上的 `--gold-ink` ≥ 6:1。

---

## 11. 兼容与性能

- 目标：Chrome / Edge ≥ 111、Safari ≥ 16.4、Firefox ≥ 113。
- 使用：自定义属性、Grid、Flex `gap`、`clamp()`、`:focus-visible`、`<dialog>`、`ResizeObserver`、`pointer` 事件。
- 避免：`oklch()`、`color-mix()`、`:has()`、CSS 嵌套、ES Module、顶层 `await`。
- `.nojekyll` 防止 Jekyll 处理带下划线的文件（`_selftest.html`）。
- 性能预算：CSS+JS ≤ 120KB（未压缩）；外加标题字体 856KB（唯一大资源）；首屏无外部请求；500 条记录下列表渲染 ≤ 100ms（分页 10 条）。
- 字体失败时退回系统圆体栈，布局不依赖字体度量；`@font-face` 已带 `font-display: swap`。
- 图片：`favicon.svg` + `assets/star/` 里 22 张**透明底**公仔/插图（14 个角色 + 5 张训练专用 + 3 张界面插图；`最棒的礼物` 复用已有 `gift`），全部 `loading="lazy"`、显式宽高，首屏只预加载 hero 那一张。3 张界面插图缩到长边 512px 后再入库。`星星人/` 整个目录（57 张原图约 60MB + 59 张已抠图）只做素材源，**不进部署包、不被页面引用**。

---

## 12. 安全与隐私

- 无账号、无上传、无埋点、无第三方脚本。
- 唯一的外部请求：启用自动天气时，向 `api.open-meteo.com` 发送四舍五入到 2 位小数的经纬度；不带任何用户数据；可在设置里关闭。
- 导入的 JSON / 表格只在本机解析；JSON 限制 10MB；不执行其中任何内容。
- 照片只以 data URL 存在本机，不上传；导入的 `photos` 只做前缀校验，不执行。
- XSS：所有用户可控字符串（动作名、备注、类型名、指标名、选项值、心愿名、奖励）必须 `esc()`；属性值用 `esc()` 的同时加引号。
- 外链一律 `rel="noopener"`；不打开 `javascript:` 链接。

---

## 13. 测试策略

| 层 | 手段 | 覆盖 |
| --- | --- | --- |
| 数据层 | `_selftest.html` A 段（用例在 `assets/selftest.js`，跑在内存假 storage 上） | 空库、增改删、损坏自愈、迁移、配额、跨标签同步、自定义类型保护 |
| 统计层 | B 段（用例在 `assets/selftest.js`，固定 fixture 10 周 / 32 条 / 跨 2025-12-29 与 2026-01-01） | 区间条数与时长、跨年周、部位聚合、连续周、边界不出 NaN |
| 建议层 | C 段（用例在 `assets/selftest.js`，固定「今天」= 2026-01-18） | 8 条规则各一个正例 / 反例、排序与上限 3 张、R8 单独返回、每条 reason 带数字 |
| 示例数据层 | S 段（用例在 `assets/selftest.js`，固定「今天」= 2026-01-18） | 34 条 / 10 周 / 6 类型 / 两次生成一致 / 首访才灌 / 清除只删 demo / 能喂 B·C 段 |
| 图表层 | D 段 + `charts.html` 画廊 | 节点数量、单点、空数据、重绘、tooltip、0 值、整圆切片；日历的行数 / 补灰 / 今天 / 点击 / Tab / `+N` |
| 导入导出 | E 段 | 往返一致、合并去重、畸形文件被拒 |
| 新增功能 | E 段（`importer.js` / `wishes.js` / `photos.js` / store 扩展） | 表头识别、日期/时长/单位、重复键、兜底类型、心愿进度、照片校验与上限、备份往返 |
| 视觉 | `check_design` + `look_design` | 390 / 834 / 1440 三档，6 个页面 + 变体 |
| 交互 | 手动清单（每个 phase 的验收） | 记录、编辑、删除、切月、切区间、导入导出 |

自测页结果渲染成「PASS / FAIL」大字列表，失败项带断言消息（实际值 / 期望值），用截图核对。
A–D + S 段截至 Phase 7：142 条用例 / 1381 条断言。因为设计台把 `_` 开头的页面当片段、量不到也截不到图，
`sgcheck.html`（开发入口，无下划线）里挂的是**同一套**用例，改完 `store.js` 先看那页。
用例统一走 `SL.Store._setStorage()` 换成内存假 storage，绝不碰用户真实记录。

---

## 14. 部署（GitHub Pages）

1. 新建公开仓库，例如 `starlog`，把本目录**内容**（不是外层文件夹）推上去。
2. 仓库 `Settings → Pages → Build and deployment → Source: Deploy from a branch`，分支 `main`，目录 `/ (root)`。
3. 等 1–2 分钟，访问 `https://<用户名>.github.io/starlog/`。
4. 更新后浏览器可能缓存旧文件，强制刷新（`Ctrl/Cmd + Shift + R`）。

要点：
- 所有路径必须相对（`assets/app.css`），否则子路径 404。
- `.nojekyll` 必须存在。
- 免费账号的 Pages 需要公开仓库；私有仓库发布订阅 GitHub Pro；或改用 Cloudflare Pages。
- 绑定自定义域名会换 origin，旧数据不迁移 —— 先导出再换。
- 本地预览：直接双击 `index.html`；或在目录里跑任意静态服务器（`python -m http.server`）。注意 `file://` 下 `localStorage` 的 origin 是 `null`，可能与线上数据不共享。

---

## 15. 未来：云同步接缝

本期不实现，但数据层按以下方式预留，后续不改页面代码：

```js
SL.Store.engine = {
  read(),           // 返回 Promise<doc>
  write(doc)        // 返回 Promise<void>
}
```

- 默认 `LocalEngine`（同步实现包在 Promise 里）。
- 未来的 `SupabaseEngine`：`pull()` → `merge(local, remote)` → `write()` → 重渲染。
- 合并逻辑复用第 6.5 节，已由 E 段测试覆盖。

Supabase 草案（README 附录会给完整 SQL）：

```sql
create table starlog_docs (
  user_id uuid primary key references auth.users on delete cascade,
  doc jsonb not null,
  updated_at timestamptz not null default now()
);
alter table starlog_docs enable row level security;
create policy "own doc" on starlog_docs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
```

认证用邮箱魔法链接；客户端只在启用云同步时才从 CDN 加载 `@supabase/supabase-js`（这是唯一允许打破「零依赖」的例外，且是可选）。

---

## 16. 已知限制

1. **本机 shell 无法执行 node / git**，所以没有自动化浏览器测试，也没有 CI；交互路径需要人工点一遍。GitHub 仓库创建与 push 需要用户执行。
2. **抠图已由用户用修图软件做好**（`星星人/星星人已抠图/`），**不需要图像通道**；原先计划的两处改道具（干杯→哑铃、点亮→绳索 + 瑜伽垫）已于 2026-12-05 取消，对应场景改由新增的训练专用图（`chest` / `legs` / `back` / `shoulders` / `incline`）承担。所以这个项目当前**不依赖任何生成式图像服务**。
3. 单机数据：换设备、换域名、清缓存都需要导出/导入。
4. `localStorage` 上限约 5MB；按每周 3 条、10 年约 1.5k 条估算 < 1MB，够用。照片侧库软上限 3.2MB（约 60 张压缩图），两者共享同一 origin 配额；超出时提示先导出或删照片。
5. 仅浅色主题；暗色要重写 tokens 并重新校一遍对比度。
6. 华为运动健康不提供面向本页面的自动同步；只能导出/复制后到 `import.html` 粘贴。Health Kit 接入需要 Android 应用、开发者资质与 OAuth，不属于本期。
7. 没有账号，所以没有「多人共用一台设备」的数据隔离。
8. 天气依赖 Open-Meteo 可用性；失败时手动选择，不影响记录。
9. 抠图与改图都是原图的派生物，**只在本机自用**，不商用、不公开分发；公开部署前必须换成原创图。`星星人/` 整个目录（原图约 60MB + 已抠图约 30MB）不进部署包；`assets/star/` 只放页面用图：14 张角色 + 5 张训练专用 + 3 张界面插图（22 个角色 / 场景 key），加上运动物品与多角度主图共 65 张 PNG；2026-12-09 又加入「思想者」、8 张天气图标、固定器械 / 绳索 2 张图标，共 76 张 PNG；`最棒的礼物` 复用 `gift`。7 天小头像的 `starFace` 是照着脸本地手绘的 SVG 近似。
10. 标题字体 856KB，首次加载会多一次请求；只影响首屏字形，不影响数据。
