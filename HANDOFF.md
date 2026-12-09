# HANDOFF · 当前进度与恢复点

> 更新 2026-12-09。**Phase 1 已由用户验收通过（done）**；**Phase 2–24 已实现并自测通过，等用户确认**；2026-12-09 的 7 条界面 / 交互修改已落盘。

## 一句话状态

Phase 21–24 完成：数据导入（华为 / CSV / 表格粘贴，预览后导入）、心愿清单（堆叠 / 排序 / 达成提醒 / 领取）、训练照片（上传 / 压缩 / 当天页灯箱 / 随备份走）、4 张新图接入（3 张新增文件 + gift 复用）。全站自测 **189 条用例 / 1841 条断言全绿**；另用无头 Chrome 跑通导入、心愿、照片、备份合并和当天页灯箱。用户 2026-12-08 的 5 条界面修改、2026-12-09 的 7 条界面 / 交互修改均已落盘。
Phase 2–24 均已落盘，等待用户验收 / 提交。

## 已完成

| 项 | 位置 | 状态 |
| --- | --- | --- |
| 存储层 `SL.Store` | `assets/store.js` | ✅ Phase 2 |
| 统计聚合 `SL.Stats` | `assets/stats.js` | ✅ Phase 3 |
| 训练建议 `SL.Rules` | `assets/rules.js` | ✅ Phase 4 |
| 示例数据 `SL.Seed` | `assets/seed.js` | ✅ Phase 5 |
| 图表基础件 `SL.Charts` | `assets/charts.js` | ✅ Phase 6 |
| 日历星图 `SL.Charts.calendar` | `assets/charts.js` + `assets/app.css` 第 23 节 | ✅ Phase 7 |
| 首页看板 `SL.Index` | `assets/page-index.js` + `assets/app.css` 第 24 节 | ✅ Phase 8 |
| 记录页骨架 `SL.Log` | `assets/page-log.js` + `assets/app.css` 第 25 节 | ✅ Phase 9 |
| 力量编辑器（`SL.Log` 力量分支） | `assets/page-log.js` + `log.html` + `assets/app.css` 第 25 节 | ✅ Phase 10 |
| 有氧三类型（`SL.Log` 有氧分支） | `assets/page-log.js` + `log.html` + `assets/app.css` 第 25 节 | ✅ Phase 11 |
| 自定义类型管理（`SL.Settings`） | `assets/page-settings.js` + `settings.html` + `assets/app.css` 第 26 节 | ✅ Phase 12 |
| 自定义记录（`SL.Log` custom 分支） | `assets/page-log.js` + `log.html` + `assets/app.css` 第 27 节 | ✅ Phase 12 |
| 运动专属页 `SL.Sport` | `assets/page-sport.js` + `sport.html` + `assets/app.css` 第 28 节 | ✅ Phase 13 |
| 力量 / 有氧 / 自定义图表 | `assets/page-sport.js` + `assets/app.css` 第 29 节 | ✅ Phase 14–15 |
| 当天页 `SL.Day` | `assets/page-day.js` + `day.html` + `assets/app.css` 第 31 节 | ✅ Phase 16 |
| 设置数据管理 `SL.Settings` | `assets/page-settings.js` + `settings.html` + `assets/app.css` 第 30 节 | ✅ Phase 17 |
| 自测运行器（A + B + C + D + E + S 段） | `assets/selftest.js` | ✅ Phase 2–24 |
| 自测页 | `_selftest.html` | ✅ Phase 2 |
| 开发入口挂自测 | `sgcheck.html` | ✅ Phase 2 |
| 图表演廊（11 个样例） | `charts.html`（`_charts.html` 为跳转别名） | ✅ Phase 6 / 7 / 8 |
| 浅色设计变量 | `assets/tokens.css` | ✅ Phase 1 |
| 浅色化 + `.art` 图组件 | `assets/app.css`（含 21.5 自测样式节） | ✅ |
| `SL.UI.ART` / `art()` / `starFace` | `assets/ui.js` | ✅ Phase 1 |
| 五页 `data-art` 图位（8 处） | `index/log/sport/day/settings.html` | ✅ Phase 1 |
| 视觉检查页 / 开发入口 | `_styleguide.html` / `sgcheck.html` | ✅ Phase 1 |
| 原图 / 抠图按标题改名 | `星星人/星星人原图/`、`星星人/星星人已抠图/` | ✅ |
| 素材对照表 | `assets/star/MAPPING.md` | ✅ |
| 导入解析 / 导入页 | `assets/importer.js`、`import.html`、`assets/page-import.js` | ✅ Phase 21–22 |
| 心愿清单 | `assets/wishes.js`、`assets/wish-ui.js`、`index.html` | ✅ Phase 23 |
| 训练照片 | `assets/photos.js`、`page-log` / `page-day` / `page-settings`、`app.css` 第 32 节 | ✅ Phase 24 |
| spec / 文档同步 | `specs/*`、`docs/requirements.md`、`NOTICE.md`、`assets/star/README.md` | ✅ |

## Phase 2 交付细节（Phase 5 起会直接用）

- 存储键 `starlog.v1`；`SL.Store.available`（getter）与 `SL.Store.recovered`（getter）是页面要看的两个状态。
- 页面脚本加载顺序：首页 `store → stats → rules → ui → charts → seed → page-index`；记录页 `store → ui → page-log`。
- 读写 API：`read()` / `write(doc)` / `engine.read()` / `engine.write(doc)`（Promise，给云同步留的接缝）。
- CRUD：`addSession` / `updateSession` / `removeSession` / `getSession` / `updateSettings`；
  `addCustomType` / `updateCustomType` / `archiveCustomType` / `removeCustomType(id, {force})` / `getCustomType`。
- 导入导出：`exportDoc()` / `exportText()` / `exportFileName(date)` / `parseImport(text, {maxBytes})` / `merge(a, b)`。
- 跨标签：`onExternalChange(cb)` 返回取消订阅函数。
- 手工写入 `write(doc)` 会先 normalize（补缺字段、过滤枚举），所以 Phase 5 灌示例数据时字段可以只给一部分。

## Phase 3 交付细节（Phase 4 起会用）

- 所有函数都收可选 `{ today, weekStartsOn }`（`today` 让测试钉死「今天」，页面从 `settings.weekStartsOn` 取值）。
- 区间：`rangeOf(kind, opts)` → `{ kind, from, to, days }`，`kind` = `30d` / `12w` / `ytd` / `all`；`all` 的 `from` / `days` 是 `null`。
- 单项：`setsOf` / `volumeOf`（自重计组数不计容量）/ `paceOf`（速度 ≤ 0 → `null`）/ `avgPerf`（保留 1 位小数，无记录 `null`）。
- 聚合：`byType`（key = 类型或 `custom:<id>`）、`byPart`（只算力量）、`monthly(sessions, {unit})`、`streakWeeks`、`lastTrainedOf`。
- 约定：计数类字段叫 `sessions`（是条数，不是数组）；没有记录给 `null` 或 `0`，绝不出 `NaN` / `Infinity`。

## Phase 4 交付细节（Phase 8 看板直接渲染）

- 入口：`SL.Rules.build(doc, { today, weekStartsOn })`；`doc = { sessions, settings }`，不传 options 时用本地今天 + `settings.weekStartsOn`。
- 卡片结构（已冻结）：`{ id, level: 'warn'|'info'|'cheer', title, reason, cta: { label, href }, icon }`。
- 规则 id：`r1_rest` / `r2_perf_drop` / `r3_load_spike` / `r4_goal_gap` / `r5_part_gap` / `r6_cardio_gap` / `r7_goal_met` / `r8_not_enough`。
- 最多 3 张，按 R1 → R7 排序取前 3；总记录 < 3 时只返回 R8（不占位）。
- 阈值全在 `SL.Rules.THRESHOLDS`（连练 6 天、表现差 0.5 星且两边各 ≥3 条、容量超 30% 且本周 ≥2 条力量、部位空窗 14 天且力量 ≥5 条、有氧空窗 14 天且总记录 ≥4 条、数据不足 3 条），每条都写了「为什么是这个数」。
- `icon` 只用 `heart` / `chart` / `bolt` / `target` / `dumbbell` / `footprint` / `star` / `sparkle`（都在 `ui.js` 图标表里）；CTA 全是相对路径（`index.html` / `log.html` / `log.html?type=…` / `sport.html?type=strength`）。

## Phase 6 交付细节（Phase 8 / 14 / 15 会直接用）

- 入口：`SL.Charts.line(el, options)` / `bars` / `columns` / `donut`，返回 `{ el, options, update(dataOrOptions), destroy() }`。
- `options`：`{ data: [{label, value, color?}], height?, aria?, format?, suffix?, min?, max?, color?, totalLabel? }`；数据只认 `label` + `value`，图表不认识 session。
- `update(array)` 换数据、`update(object)` 合 options；`destroy()` 断开 ResizeObserver、取消待画帧、清容器并收起 tooltip。
- 轴：折线可以不从 0 起（避免高位数据被压成贴底直线），柱状固定 0 起；刻度含两端 3–5 个；单点把 0 算进定义域。
- 空数组：容器清空并置 `data-empty="true"`，页面自己画空状态；`update()` 有数据后自动恢复。
- 颜色只用 tokens（`--gold` / `--c-strength` / `--c-swim` / `--c-run` / `--c-incline` / `--c-custom`）；`SL.Charts.colorAt(i)` 轮色。
- 画廊文件名是 `charts.html`：设计台量不到下划线开头的页面（`_selftest.html` 也是这个原因才有 `sgcheck.html`），`_charts.html` 只保留成跳转别名。
- 改 `charts.js` 后先看 `charts.html`（11 个样例）与 `sgcheck.html` 的 D 段（现在 29 条用例）。

## Phase 7 交付细节（Phase 8 看板会直接用）

- 入口：`SL.Charts.calendar(el, options)` → `{ el, options, update, destroy }`；`options = { month: 'YYYY-MM', today?, days: [{ date, items: [{ type, label?, color? }] }], maxDots?, href?, aria? }`。
- 日历是 HTML 网格而不是 SVG：每天一格是 `<a href="day.html?date=…">`，Tab 能逐日走、点击直接进当天页；相邻月补灰且不是链接；不注册 `ResizeObserver`（7 列按百分比排）。
- 今天：`today` 那天加 `is-today` + `aria-current="date"`；缺省取本地今天（按本地年月日，不用 `toISOString`）。
- 每格 `aria-label` = 日期 + 星期 + 当天运动；没记录写「没有记录」；hover 的 tooltip 列全部运动（不受 `maxDots` 限制）。
- 月份有效但没记录也照常画网格（「这个月没练」本身是信息）；`data-empty` 只表示 `month` 非法（例如 `2026-13`）。
- 颜色：页面可传 `color`，不传按 `type` 走 tokens（`--c-strength|incline|swim|run|custom`）；`label` 不传按类型默认中文名（力量 / 爬坡 / 游泳 / 跑步 / 自定义）。
- 画廊里的「今天」钉死在 2026-01-18，只是样例；真实页面从 `SL.UI.todayYmd()` 传。
- 改 `charts.js` 后先看 `charts.html` 与 `sgcheck.html` 的 D 段（D1–D9）；日历格子的点与 `+N` 在 390 下刚好放得下，别把 `+N` 换回普通字体（全角 `+` 会挤出去）。

## Phase 8 交付细节（Phase 16 会复用）

- 入口：`page-index.js`（`SL.Index`），加载顺序 `store → stats → rules → ui → charts → seed → page-index`；只读数据，不写记录。
- 首访：`SL.Seed.ensure()`；`?empty=1` 只读预览（不灌示例、隐藏示例条），保存 / 清空示例后 `Store.onExternalChange` 重绘。
- 页面结构：本周 7 星 + 目标进度、4 张统计卡、日历卡（`SL.Charts.calendar`）、6 部位条、频次方块（`SL.Charts.tiles`，本月 / 今年，hover 翻时长，触屏双行，点击进 `sport.html?type=`）、建议卡（最多 3）、最近 8 条（点进 `day.html?date=`）、示例数据条（`?empty` 时隐藏）。
- 方块：`SL.Charts.tiles(el, { data:[{ type,label,count,minutes,art,icon,color,key,href }], periodLabel })`；次数面 + 时长面同时在 DOM，CSS 翻转；0 次内置类型由页面补占位，自定义类型只在当前区间有记录时出卡。
- `charts.html` 新增频次方块样例（含 0 次、自定义类型）；D 段 D9 4 条用例测 tiles。
- `app.css` 第 24 节；`tokens.css` 新增 `--gold-strong`（深金文本，解决 badge / 星星 / 激活 chip 对比度）。
- 验证：`sgcheck` **146 / 146（1430 断言）**；index 默认与 `?empty=1` × 390/834/1440、charts / sgcheck / 五页共 8 屏 × 3 尺寸 `check_design` 0 问题。

## Phase 9 交付细节（Phase 10 已扩展）

- 入口：`page-log.js`（`SL.Log`），加载顺序 `store → ui → page-log`（不需要 stats / rules / charts / seed）。
- URL 参数：`id` / `type` / `date` / `ref`；`REF_PATTERN=/^(?:index|sport|day)\.html(?:[?#][^"'\s\\]*)?$/`，非法 `ref` 回退 `index.html`，不跳外站；未知 `type` 回退力量，已知非力量显示空态；`id` 优先编辑，找不到显示「这条记录不在了」。
- 表单：字段全部有 `data-field`（type / date / startTime / durationMin / calories / avgHr / maxHr / performance / note）；类型 chips 只有力量可用；日期默认今天、开始时间默认当前、时长默认 45、表现默认 3 星；校验就地显示在字段下，错误汇总在表单内；`fillForm` / `readForm` 对称，`readForm` 返回纯对象（空数字 `null`、0 热量保留）。
- 保存：`SL.Store.addSession` / `updateSession`，成功后 toast + 480ms 跳 `ref || index.html`；编辑保留 `id` / `createdAt`，`updatedAt` 由 store 推进；Phase 10 起 `detail` 写力量 `parts` / `exercises`（扁平）。
- 编辑模式：标题改「编辑这次训练」，卡头 badge 改「编辑中」，按钮「保存修改」；取消回 `ref || index.html`。
- 空态：`#log-empty` 用静态 `assets/star/letter.png`（eager）+「今天练点什么？」，不假设训练时间；`?type=run` 与 `?id=missing` 两种文案 / CTA 不同。
- 样式：`app.css` 第 25 节；390 单列、类型 chips 两列；>=720 三列；560–959 贴士卡左图右文；>=960 表单 + sticky 侧栏；对比度用 `--gold-strong`。
- 验证：Phase 9 当时 `sgcheck` **150 / 150（1489 断言）**，D10 4 条；Phase 10 后为 **154 / 154（1528 断言）**。
- 已知边界：当天页已由 Phase 16 完成；记录进 Store 后首页 / 当天页同步。真实浏览器里的「点击保存」没有自动化脚本，D10 覆盖纯逻辑与 `addSession/updateSession`。

## Phase 10 交付细节（Phase 11 已扩展）

- 入口仍是 `page-log.js`（`SL.Log`），力量分支新增：6 部位多选、第一部位顺序徽标、动作行、组行（重量 kg / 次数 / 复制 / 删除）、加组 / 加动作、实时总组数与总容量、自重 0kg 只计组数、历史动作名 `<datalist>`。
- 数据形状：`detail = { parts: string[], exercises: [{ name, sets: [{ weight, reps }] }] }`，**扁平**，和 tech-stack 4.5 / `store.js` 的 normalize 一致；不再使用 `detail.strength`。
- 部位 key：`back / chest / shoulders / arms / core / legs`；顺序存 `form.__strengthParts`（不靠 DOM 顺序），第一个部位决定编辑器右上角公仔：chest → `chest`、legs → `legs`、back → `back`、shoulders → `shoulders`，其余回退 `bread`。
- 组行：重量 `step="0.5"`、次数 1–999；`weight = 0` 视为自重，计入组数、不计容量；空组不写进 `detail`，但编辑时保留已填行；`validateStrength` 拦住空动作名、无组、缺重量 / 次数、负重量。
- 编辑器位置：类型 chips → 日期 / 开始时间 / 时长 / 热量 → 力量细节 → 心率 / 表现 / 备注；移动端长表单优先让必填项先出现。
- 样式：`app.css` 第 25 节 `.log-strength` / `.part-chip` / `.exercise*` / `.set*`；组行一行四控，移动端部位 3 列、>=720 三列、>=960 6 列；`.strength-total b` 用 `--font-sans`（display 字体缺数字）。
- URL 行为不变：`id` 优先编辑；`type` 仍只开放力量；保存成功后回 `ref || index.html`。
- 验证：`sgcheck.html` **154 / 154（1528 断言）**，D11 4 条 —— 2 动作 5 组总组数 5 / 容量 2,280、自重 0kg 只计组数、删组同步、validateStrength 边界、编辑回填 + 历史联想 + 部位顺序。`check_design` 记录页 × 390/834/1440 **0 问题**；390 / 834 / 1440 review 通过。
- 真实浏览器里的「点击保存」已用临时 iframe harness 手动验证：默认时长 45、加动作、填 60 kg × 10 → 提交后 Store 变 35 条且首条详情 weight=60；D11 覆盖纯逻辑，临时 harness 不留在产品文件。

## Phase 11 交付细节（Phase 12 起会扩展）

- 入口仍是 `page-log.js`（`SL.Log`），Phase 11 版本 `0.4.0`；类型 chips 开放力量 / 爬坡 / 游泳 / 跑步四种，`yoga` 仍标「即将支持」并禁用（`custom` 在 Phase 12 接入）；`?type=incline|swim|run` 直接预选，`?type=yoga` 走空态；未知 `type` 回退力量。
- 数据形状（与 tech-stack 4.5 一致，全部扁平）：
  - `incline { distance, avgGrade, avgSpeed }`，坡度是 0–100 的百分比，`distance` 为 km；
  - `swim { distance, poolLength, avgSwolf, stroke }`，`distance` 为 m，`poolLength` 10–100 整数（默认 25），`stroke` 取 `freestyle|breaststroke|backstroke|butterfly|medley`；
  - `run { distance, avgSpeed }`，`distance` 为 km，`avgSpeed` 为 km/h；配速只做展示 / 输入换算，不另存字段。
- 换算：`SL.Log.speedToPace(9.4) === 6'23"`，`SL.Log.paceToSpeed('6:23') ≈ 9.4`，`paceToSpeed` 接受 `6:23` / `6'23"` / `6.38`；`cardioSummary('incline', {distance:5.1, avgGrade:8})` 的累计爬升 = `Math.round(5.1*1000*8/100) = 408 m`；`cardioSummary('swim', {distance:1500, poolLength:50})` 的趟数 = `30 趟`，不能整除时写「约 N 趟」。
- 摘要卡：`[data-summary="<type>-<key>"]`，爬坡 `distance/grade/climb`、游泳 `distance/laps/swolf`、跑步 `distance/pace/speed`；初始空值一律「—」，不出 `NaN`；`SL.Log.syncCardioSummary(form)` 触发同步（`fillCardio`、`setType`、输入事件都会调用）。
- 类型提示：`data-type-hint`，力量「填完时长再往下加部位和动作」，有氧「有氧指标可留空，填多少算多少」。
- 保存：`save` 把有氧 `detail` 原样交给 `Store.addSession` / `updateSession`；`returnHref` 有氧优先回当前 `type` 的 `sport.html?type=`，若从 `day.html` 打开则回当天页；力量行为不变（`ref || index.html`）。
- 表单顺序：类型 chips → 日期 / 开始时间 → 时长 / 热量 → 力量细节或对应有氧细节 → 心率 / 表现 / 备注；移动端先出必填项。
- 样式：`app.css` 第 25 节 `.log-cardio` / `.cardio-head` / `.cardio-art` / `.cardio-icon` / `.unit-input` / `.cardio-summary` / `.cardio-stat` / `.log-pool` / `.log-strokes`；单位后缀用 `--muted` 保证对比度；`>=720px` 类型 chips 3 列，手机 2 列；390 有氧字段单列，摘要 3 列。
- 验证：`sgcheck.html` **157 / 157 通过（1578 条断言）**，D12 3 条 —— 爬坡 408m 累计、跑步 9.4 → `6'23"/km` 与双向换算、保存细节；游泳 1500/50 = 30 趟、自定义 33m = 约 45 趟、泳姿 / 池长 / 坡度 / 速度边界；空有氧值无 `NaN`、配速填写摘要同步、整体校验把错误归到 `incline`。`check_design` 记录页 + incline/swim/run/yoga 五种状态 × 390/834/1440 **0 问题**；390/834/1440 review 通过。
- 已知边界：`yoga` / `custom` 仍空态；当天页已由 Phase 16 完成；真实浏览器「点击保存」仍无提交进仓库的自动化脚本，D12 覆盖逻辑 / DOM 往返 / Store 落库，类型切换与填值用临时 harness 验证后已删。

## Phase 12 交付细节（Phase 13 起会扩展）

- 设置页：`settings.html#ct-manager` + `assets/page-settings.js`（`SL.Settings`）。新建 / 编辑对话框含名称（1–20 字）、5 个预设颜色（`#EE8E78,#86BE6F,#5FBEDC,#9E85E6,#E887B0`）、8 个图标（sparkle / star / zap / heart / target / wave / dumbbell / mountain）、1–8 个指标；指标支持数字 / 单选 / 文字，单选选项用 ` / ` 或 `，` 分隔（2–8 个），可选单位。
- 类型生命周期：`Store.addCustomType` / `updateCustomType` / `archiveCustomType` / `removeCustomType`；指标 id 创建后不变，已填过值的指标不能删（`metricUsage` 精确到 `detail.values` 的 key），有记录的类型只能归档或 force 删除。归档类型不出现在新建选择器，已有历史仍可打开。
- 记录页：`SL.Log` 版本 `0.5.0`；`?type=custom&customTypeId=...` 预选；动态 chips 按 `customTypes` 顺序生成，动态字段按 metrics 顺序生成到 `[data-custom-fields]`；值存 `detail: { values: { <metricId>: value } }`，`customTypeId` 存在 session 根上；空值可保存；校验只校验已填值（非法数字 / 非法选项 / 文本 >100 字）。
- 返回：新建 / 编辑自定义记录保存后回 `sport.html?type=custom&id=<customTypeId>`；从 `day.html` 打开仍优先回当天页。
- 首页：`page-index.js` 已识别 `custom:<id>`，频次方块与最近记录显示自定义名称 / 颜色 / 图标；自定义类型只在当前区间有记录时出卡（Phase 8 的规则不变）。
- 运动页：`sport.html` + `assets/page-sport.js` 已在 Phase 13 完成框架、Phase 14/15 接完图表；有效类型显示「记一次」，缺失显示「去设置」。
- 验证：`sgcheck.html` **160 / 160 通过（1616 条断言）**，D13 3 条 —— 类型新建 / 改名 / 归档 / 占用 / 拒删 / force；自定义字段生成 / 回填 / 读写 / 校验 / 保存；`validateDraft` 名称 / 颜色 / 指标数 / select 选项 / 中文顿号拆分。设置页真实保存用临时页面点「新建类型」→填名→提交验证（类型落库、toast、列表刷新），未留产品文件。`check_design` 10 屏 × 390/834/1440 **0 问题**，设置页 / 记录页的点击区与删除色对比度两处修复已复核。
- 已知边界：`custom` 类型当前没有色板之外的图片；当天页已由 Phase 16 完成；真实「点击保存」仍无提交进仓库的自动化脚本，D13 覆盖纯逻辑 / 表单往返 / Store 落库。

## Phase 13 交付细节（Phase 14 / 15 / 16 会复用）

- 入口：`sport.html` + `assets/page-sport.js`（`SL.Sport`，版本 `0.1.0`）；加载顺序 `store → stats → ui → seed → page-sport`；只读记录，删除走 `Store.removeSession`，`Store.onExternalChange` 会重绘。
- URL：`?type=strength|incline|swim|run|yoga|custom&id=<customTypeId>`；`type` 为空或非法回退力量（页面不报错），`type=custom` 缺 id / 类型不存在走 missing；`?range=30d|12w|ytd`、`?empty=1` 只读空预览不灌示例。
- 公开纯函数：`parseQuery` / `resolveType` / `filterSessions` / `summarize` / `lifetimeOf` / `recordSummary` / `detailRows` / `customValueText` / `paginate` / `dateLabel` / `chartCopy`；`mount(root, {doc, search, today, weekStartsOn, limit, empty, dialog})` 给测试塞 fixture 和假 dialog。
- 头部：类型图标 / 名称 / 副标题 / 累计（次数 + 总时长）/ 最近一次（日期 + 时长）/「记一次」带 `ref`；自定义类型额外显示归档横幅（去设置取消归档），缺失类型隐藏记录入口、趋势和历史，只显示 missing 卡。
- 区间数字：`30d` / `12w` / `ytd` 三档；力量第 3 格为总容量（kg），爬坡 / 跑步为总距离（km），游泳为总距离（m），瑜伽与自定义为平均每次（分）；第 4 格统一平均表现（1 位小数，无记录 `—`）；摘要句与右上徽标同步。
- 记录列表：按日期倒序（同日按 `createdAt` 倒序），首屏 10 条，「加载更多」每次 +10 并把焦点移到下一条；整行按钮展开明细（`aria-expanded` / `aria-controls`），力量显示部位 / 组数 / 容量 / 动作数与每组重量×次数，有氧显示距离 / 坡度 / 配速 / 趟数 / 泳姿 / SWOLF，自定义按指标顺序全部列出；编辑带 `ref` 回本页，删除用原生 `<dialog>` 二次确认（含日期与摘要，Esc / 取消关闭后焦点回到删除按钮）。
- 空态：该类型一条记录都没有时隐藏趋势卡（不显示一排 0 和空图表），记录区直接显示空状态与「记第一次」CTA；区间内无记录但历史有记录时保留数字卡并提示「近 30 天还没有记录」。
- 样式：`app.css` 第 28 节；头部标题行 / 类型色 mark / KPI 网格 / 斜纹占位卡 / 记录行 / 展开明细 / 归档条 / 删除对话框；桌面 4 列 KPI，<720 变 2 列，<360 再缩一档 KPI 字号；列表不做独立滚动区。
- 验证：`sgcheck.html` **165 / 165 通过（1700 条断言）**，D14 5 条 / 84 条断言 —— 非法回退、自定义缺失 / 归档、力量容量 / 跑步距离 / 游泳米数 / 自定义平均、首屏 10 条与加载更多、区间切换、删除后列表与 Store 同步、空态趋势隐藏与引导；`check_design` sport × 320/390/834/1440/1920 **0 问题**（修掉 8 处次文本对比度、320 下 `19,988 kg` 溢出 4px）；无头浏览器实跑 14 个状态 × 390/834/1440，控制台 0 错误、横向溢出 0，真实点击删除 3→2；额外用 20 字自定义名 + 8 指标在 390 / 1440 验证标题换行与明细不溢出，Esc 关闭对话框正常。
- 已知边界：图表区已由 Phase 14 / 15 接入；`yoga` 记录编辑器仍空态；当天页已由 Phase 16 完成；真实浏览器里的删除 / 展开由临时 CDP 脚本验证，未进仓库。

## Phase 14–17 交付细节

- 图表（Phase 14 / 15）：`sport.html` 的趋势卡里放 `[data-sport-charts]`，`page-sport.js` 的 `buildCharts()` 按类型产出 spec，`renderCharts()` 只调 `SL.Charts.line/bars/columns/donut`，不在页面里做聚合；`SL.Stats.setsByPart` / `volumeByPart` / `monthlySets` / `monthlyDistance` / `rangeOf` 提供数字。力量 5 类 6 图（容量折线 / 每月组数柱 / 部位横条 / 动作 Top5 / 表现分布 / 平均表现趋势），跑步（距离、配速、累计里程），游泳（SWOLF + 泳姿环 + 月距离），爬坡（坡度 / 速度 / 距离三指标切换 + 月距离），瑜伽（时长 + 形式环），自定义（每个数值指标一条趋势 + 单选环 + 文字最近值）；空数据不画空线，单点只画点，时间序列按日期升序，Top5 动作名截断带 `title`。
- 当天页（Phase 16）：`day.html` + `page-day.js`（`SL.Day`，公开 `parseDayQuery` / `dateHeading` / `summaryOf` / `detailRows` / `mount`）；URL `?date=YYYY-MM-DD`，非法 / 2026-02-30 回落今天并 toast；`前一天` / `回今天` / `后一天` 按真实日期串算跨月，今天禁用后一天；空态只给「补记一条」和回看板；记录卡复用 `.day-record*` 样式，完整显示力量 / 有氧 / 自定义明细，编辑 / 删除都在当天页完成，删除后 Store 与汇总同步。
- 设置（Phase 17）：`page-settings.js` 新增 `renderGoals` / `renderBackup` / `previewFile` / `applyImport`；目标保存 `weeklyGoalCount`、`weeklyGoalMinutes`、`weekStartsOn`；导出文件名 `starlog-backup-YYYY-MM-DD.json`；导入先预览条数 / 示例数 / 日期范围，`合并` 按 id 去重、`替换全部` 覆盖，清空示例只删 demo；清空全部必须输入「删除」，清空与替换前自动下载 `starlog-pre-clear-*` / `starlog-pre-import-*`，下载失败不阻断主操作；备份提醒按 >14 天且 >5 条，优先显示从未备份。
- 页面脚本顺序：当天页 `store → ui → stats → page-day`；设置页 `store → ui → page-settings`；运动页在 Phase 13 顺序上加 `charts` 与 `seed`。`sgcheck.html` / `_selftest.html` 都已挂 `page-day.js` 与 `page-settings.js`。
- 验证：`sgcheck.html` **172 / 172 通过（1778 条断言）**；D15–D17 覆盖图表聚合与空数据、当天页跨月 / 非法日期 / 汇总 / 编辑删除 / 补记入口回链、目标与周起始、导入数据与合并统计、清空确认；`check_design` sport / day / settings × 390/834/1440 **0 问题**；无头浏览器功能测试 29 / 29（导出 / 合并 / 清空 / 当天编辑删除）。
- 已知边界：`yoga` 记录编辑器仍是空态（Phase 15 只做图表）；导入 / 清空的下载在无头测试环境只验证流程，不校验真实文件落盘；天气仍为手填，Phase 18 接自动获取。

## Phase 18–20 交付细节

- 天气（Phase 18）：`SL.UI.WEATHER_LABELS` / `WEATHER_CODES` / `mapWmo(code)` / `weatherLabel(code)` / `fetchWeather()`；最近坐标存 `sessionStorage` 键 `starlog.weather.geo.v1`（只保留四舍五入到 2 位小数）；请求 `https://api.open-meteo.com/v1/forecast?latitude=…&longitude=…&current=temperature_2m,weather_code&timezone=auto`，定位 / 请求各 2.5s 超时。`settings.autoWeather` 默认 `false`；关闭时记录页不显示「自动获取」，手动天气照常；手动改动会让进行中的自动请求失效，失败静默，不阻断保存。
- 跨标签（Phase 19）：`Store.onExternalChange` 已在首页 / 记录 / 运动 / 当天 / 设置页注册；当天页编辑中、设置页目标表单有焦点时只提示不重绘，避免吞掉未保存输入；记录页只提示「保存前请核对」。
- 触控与动效（Phase 19）：`app.css` 末尾 `@media (max-width: 719.98px)` 把 `.btn--sm` / `.chip` / `.seg__btn` / `.perf-btn` / `.icon-btn` / `.cal-nav__btn` / `.ct-item__actions .btn` / `.link` / `.tip__cta` / `.text-btn` / `.demo-bar__clear` / `.log-type__manage .link` 抬到 44px；`@media (prefers-reduced-motion: reduce)` 统一 `transition-duration: 0.01ms` / `animation-duration: 0.01ms` / `scroll-behavior: auto`，`.art` 去掉滤镜与 transform。
- 发布（Phase 20）：README 的“本地使用”是双击 `index.html`，不是 `npm run dev`；GitHub Pages 用 `main / root` + `.nojekyll`；文件树与 `specs/tech-stack.md` §3 对齐；`星星人/` 标注为可选素材归档（当前工作区已移除，站点只用 `assets/star/` 的 76 个 art key）。
- 验证：自测 **175 / 175 通过（1794 条断言）**；功能脚本 `/tmp/check_500.py` 11/11、`/tmp/check_crosstab.py` 6/6、天气 16/16、既有 29/29；`check_design` 五页 × 390/834/1440 = 0；控制台 0 错误；键盘新建 → 保存成功；reduced-motion 生效。

## Phase 5 交付细节（Phase 8 / 17 会直接用）

- 入口：`SL.Seed.build({ today })` → `{ customTypes, sessions }`；`ensure(options)` → `{ seeded, added, reason }`（`reason` = `seeded` / `cleared` / `occupied` / `no-store`）；`clear()` → `{ removed, kept, customTypeRemoved, reason }`；`demoCount(doc)`。
- 数据形状：34 条、10 周（最远 67 天前、最近今天）、类型计数 力量 13 / 跑步 8 / 爬坡 3 / 游泳 3 / 瑜伽 4 / 自定义 3；只带 1 个自定义类型（`ct_demo_badminton` 羽毛球，3 个指标 `m_1/m_2/m_3`）。
- 确定性：`mulberry32` + 固定 `SEED`，id 是 `demo_<序号>_<类型>`，`createdAt`/`updatedAt` 由 `date + startTime` 反推 —— 同一个 `today` 两次 `build` 的 JSON 逐字一致（S 段断言）。
- 首访语义：`settings.demoCleared` 为真、或 `sessions` 非空时**不灌**；`ensure` 是幂等的，重复调不会翻倍。
- 清除语义：`clear()` 只删 `demo: true` 的记录；示例自定义类型（带 `demo: true`）在没有记录引用时一起删；用户自己的类型（无 demo 标记）永远不动；`settings` 只改 `demoCleared`。
- 本 phase 当时不接页面；Phase 8 起 `index.html` 已接 `seed.js`（`SL.Seed.ensure()`），其余四页仍不加载 seed。
- 改 `seed.js` 后先看 `sgcheck.html` 的 S 段（23 条用例 / 756 条断言）。


## Phase 21–24 交付细节（2026-12-08）

- **数据层**：`assets/store.js` 新增 `wishes`（最多 12 个）、`MAX_PHOTO_IDS=4`、`addSessions(list)`、`addWish/updateWish/removeWish/reorderWish`；`exportDoc(source, {photos})` 把照片放进 `data.photos`；`parseImport` 解析并校验 `photos`；`merge` 合并心愿。`SCHEMA` 仍为 1，新增字段全部由 normalize 补默认值。
- **照片库**：`SL.Photos` 用 IndexedDB `starlog.photos.v1`，长边压到 1000px、JPEG 0.78、单张约 3.2MB 上限、最多 60 张；记录里只存 `photoIds`（最多 4 个）。备份 / 清空 / 合并已接 `page-settings`；当天页灯箱用 `#photo-lightbox`。
- **心愿**：`SL.Wishes.progress(wish, sessions, settings, now)` 纯函数算本周 / 本月 / 累计 / 连续周；`SL.WishUI` 负责首页透明卡、堆叠、展开、排序、增删改、ready 动画、领取和帮助弹窗。达成提醒只做星星人呼吸 / 卡片高亮，不做粒子（mission 约束）。
- **导入**：`SL.Importer.parse(text, {now})` 支持逗号 / Tab / 多空格 / 引号 CSV / BOM / 多种中文表头和时长写法；`apply` 只写有效行，按「类型 + 开始时间 + 时长」去重。`import.html` 提供华为 / 表格 / CSV 三种来源、预览和示例；设置页的「数据导入」并入「数据与备份」卡，共用「慢一点」插图，备份 JSON 导入按钮已移除。
- **插图**：实际新增 3 个文件（`import-slow.png` 328×512、`photo-smile.png` 341×512、`wish-candy.png` 328×512）；「最棒的礼物」与已有 `assets/star/gift.png` 像素一致，直接复用，当时 `SL.CATALOG.arts` / `SL.UI.ART` 仍是 65 个 key、65 张 PNG（2026-12-09 已增至 76）。
- **测试**：E1 导入（3 条）、E2 心愿（3 条）、E3 照片字段与备份（2 条）；`node --check` 全部新脚本；无头 Chrome 验证了设置导出带照片、备份合并、记录页上传、当天页灯箱。
- **已知边界**：华为运动健康没有网页公开接口，导入是手动导出 / 粘贴，不是自动同步；照片多时备份 JSON 会变大；全站 390 底栏仍沿用 `env(safe-area-inset-bottom)`，headless 里 env=0 会被设计台量出 19px 伸入，真实 iPhone 上由安全区让出。


## 用户验收修改（2026-12-08）

- **心愿空态**：`assets/wish-ui.js` 的 `emptyHtml()` 去掉第二张小 `gift` 插图，只保留大插画 + 文案 +「写第一个心愿」，不再出现两个一样的星星人。
- **照片入口**：`log.html` / `assets/page-log.js` 的加照片方框改成「+ 加照片」，不再放「笑一个吧」；`assets/star/photo-smile.png` 移到照片区右下角 `.log-photos__mascot`，与提示文案同一行底部，照片满 4 张也保留。
- **数据与备份合并**：`settings.html` 把「数据导入」移进 `#backup` 卡下半段（`settings-import--inline`），共用一张 `import-slow`；删除「导入备份」按钮与文件入口，只保留「导出备份」和「开始导入」；导入文案 / 步骤 / 按钮未改。
- **导航去重**：`assets/ui.js` 顶栏 `navLinks(active, 'log')` 跳过中性「记录」，只保留深色主按钮「记录」；桌面左栏和手机底栏不变。
- **数据在哪里**：`settings.html` 删除该独立卡；`README` / `HANDOFF` / feature spec 同步更新。
- 验证：六页控制台 0 异常；自测 189/189；照片上传后 `1 / 4`、方框内无图、右下角有 mascot；平板 834 顶栏导航为「看板 / 设置 + 记录」。

## 界面修订（2026-12-09）

- **设个目标弹窗**：`index.html` 的「设个目标」改为打开 `#goal-dialog`，表单与设置页共用 `SL.Store.settings`（`weeklyGoalCount` / `weeklyGoalMinutes` / `weekStartsOn` / `autoWeather`）；右上角用 `assets/star/thinker.png`。保存后看板周目标、设置页输入框同步，不再跳转设置页。弹窗短视口用 `max-height: calc(100vh - 32px)` + 内部滚动。
- **训练日历标签**：去掉色点，改为 `.cal__tag`；`calendarDaysOf()` 按运动类型聚合，力量按部位合并成「胸部力量 / 背手力量 / 臀腹力量」等（最多 2 个标签 + `+N`）。移动端标签 10px、负字距、单元格去左右内边距，保证四个字不截断；标签文字色与背景改用 `color-mix` 加深，对比度达标。
- **日历当天弹层**：桌面悬停、移动端点按；显示日期、当日总时长、各类型（同类型合并）时长、代表主图；力量显示「力量 · 部位」。移动端是底部 sheet，右上角「查看详情」跳 `day.html?date=...`；Esc / 滚动 / 外部点击关闭。
- **天气图标**：记录页天气改 9 个 chip（不填 + 晴 / 多云 / 阴 / 闷霾 / 雨 / 雷雨 / 雪 / 雾），图片按 `天气` 文件名映射到 `assets/star/weather-*.png`；点选同步隐藏字段和 `aria-pressed`，编辑回显，仍支持自动天气。
- **器械图标**：`固定器械` → `assets/star/item-machine.png`（髋外展机），`绳索` → `assets/star/item-cable.png`（龙门架）；`.equip-chip__art` 22px → 28px。
- **照片区**：`.log-photos__body` 用 grid + `.log-photos__mascot`，「笑一个吧」在照片格右侧、与最后一格底对齐，提示文案在下方；4 张时加号隐藏、mascot 保留；移动端 4 格 55px 左右。
- **数据导入卡**：`.settings-import--inline` 的 `align-items: start` + `.settings-import` `overflow: visible`，窗口变窄时不再把下边缘裁掉；文案 / 步骤 / 按钮未改。
- **自定义运动空态**：删除卡片中间的大 `data-art="ui-custom"`，只保留卡头小图标。
- **设置页信息架构**：`settings.html` 的自定义运动卡移入 `settings-layout` 网格；桌面 `goals / backup` 一行、`custom` 跨两列在下一行；≤900px 顺序为 `训练目标 → 自定义运动 → 数据与备份`，满足手机端「目标下面就是自定义」。
- **设置页目标插图**：训练目标卡右上角加 `assets/star/thinker.png`，绝对定位 `top:8px / right:14px`（手机 40px 宽），卡头与 hint 预留右内边距，不压字；位置与看板目标弹窗一致。
- **资源**：`assets/star` 从 65 增至 76（+11：thinker、8 weather、item-machine、item-cable）；`ARTS` / `artSrc` 同步。
- **测试**：自测 189/189（1841 断言）；无头 Chrome 六页控制台 0 异常、资源失败 0；`check_design` 新功能 0 新增问题（剩余为项目原有 34px 按钮 / 390 底栏安全区）；手动验证目标弹窗保存同步、桌面 hover 弹层、移动端 sheet、天气保存回显、4 张照片、导入卡窄窗。
- **已知边界**：日历标签最多 2 个 + `+N`，避免手机格子过高；触屏设备按 `hover: none` / `pointer: coarse` 走 sheet；底栏安全区仍是项目既有的 `env(safe-area-inset-bottom)`，headless 会量出 19px。

## 下一步

1. **等待**：Phase 2–24 已全部完成，等用户验收 / 提交。
2. 发布：确认 README 的 GitHub Pages 地址、`星星人/` 源图删除是否要随本次提交（当前工作区已删除，站点不依赖）。
3. 改 `seed.js` 要回头看 S 段；改 `charts.js` 要回头看 D 段与 `charts.html`；改 `page-log.js` 要回头看 D10–D13、D18；改 `page-sport.js` 要跑 D14 / D15；改 `page-day.js` 跑 D16；改 `page-settings.js` 跑 D17 / E3；改 `store.js` / `importer.js` / `wishes.js` 跑 E1–E3；不要把示例数据写进自测 fixture。

## 待确认 / 已知债务

- **当天页已完成**：`day.html` + `page-day.js` 支持 `?date=`、前后天、汇总、完整明细、编辑 / 删除与补记回链；日历 / 最近记录点进去已读真实数据。
- **腹部容量**：自重动作计组数不计容量，所以腹部第一个动作写成带重量的「绳索卷腹」（22.5kg），否则看板上 core 会是一条 0 容量。改动作池时留意这条。
- 2026-12-05 出现过一次工作区整批回滚（Phase 2 的 `store.js` / `selftest.js` / `_selftest.html` 与文档改动被还原成 Phase 1 版本），
  用户已手动修复。若再次出现「文件无故回到旧版本」，先确认本机同步工具 / 编辑器撤销 / DSH 回滚，再动手重写。
- 设计台偶发抽风：`look_design` 报 `Cannot read properties of undefined (reading 'settle')`、`check_design` 个别尺寸报
  `Inspected target navigated or closed`、自测偶发少 1 条通过。重新跑一次就好，不是页面问题；量完发现缺项要补跑一遍。
- `_selftest.html` 因下划线前缀被设计台当片段，**量不到也截不到图**；所以自测运行器抽到 `assets/selftest.js`，
  `sgcheck.html`（无下划线）挂同一套用例，自动核对走这页。`_styleguide.html` 有同样的限制（历史遗留）。
- 图表演廊同理：正式文件是 `charts.html`（能量、能截），`_charts.html` 只剩一个跳转别名；日历样例也加在这一页，别新建带下划线的页面。
- 图表组件已接首页、运动页、当天页：`index.html` 用 `calendar` / `tiles`，`sport.html` 用 `line` / `bars` / `columns` / `donut`；新增图表页时按需加载 `charts.js`。
- `星星人/` 原图与已抠图源目录当前不在工作区（git 显示约 200 个删除），页面不依赖；需要留档时从历史提交恢复，不要和发布包一起提交。
- 日历格子的 `+N` 用等宽字（`--font-mono`）：390 宽下 3 个 5px 点 + `+N` 刚好放进 43px 的格子。若以后调大点径、字号或 `maxDots`，先回 `charts.html` 390 量一遍再改。
- `爬坡`（`incline`）2026-12-05 已换成用户重导的单张（936×1024，RGBA，无水印）；旧版留在 `星星人/爬坡-旧版（带水印）.png`，不进部署包。
- `cheers.png`、`lightup.png` 保留**原道具版**（2026-12-05 决定不改造型），仅作素材存档；对应场景由训练专用 5 张承担。
- `我的脑子呢？.png`（已抠图带全角问号）与原图 `我的脑子呢.png` 不同名，不影响使用。
- `倾听`、`披萨的永恒`、`抹茶奶油雪`、`慢慢大王-2` 只有原图、没有抠图（不是 14 个 key，不影响上线）。
- 抠图单张 0.4–1.1MB、1087×1430，最大只显示 188px 高；压图排到 Phase 19/20（本机没有缩放工具）。
- `tmp-rename-test.txt` 是测试残留，沙箱删不掉，需要手动删。
- 本机 shell 已能跑 `node` / `git` / `python3` 并写入工作区；静态检查可用 `node --check` / `git diff --check`，交互验证仍走设计台无头浏览器（`check_design` / `look_design`）。
- 记录页的真实点击保存仍没有**提交进仓库的**自动化脚本：D10 / D11 / D12 覆盖 `validate` / `save` / `fillForm` / 摘要 / `addSession` / 编辑器合计；Phase 10 的力量默认值、加动作、实时合计与一次性提交落库由临时 iframe harness 验证，Phase 11 的类型切换 / 填值 / 摘要同步也用临时 harness 验证，均未留在产品文件。
