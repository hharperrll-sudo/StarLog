# HANDOFF · 当前进度与恢复点

> 更新 2026-12-05。**Phase 1 已由用户验收通过（done）**；**Phase 2 / 3 / 4 / 5 已实现并自测通过，等用户确认**。

## 一句话状态

Phase 5 完成：`SL.Seed` 示例数据（34 条 / 10 周 / 固定种子 / 首访才灌 / 只清 demo）+ S 段自测，全站自测合计 **121 条用例 / 1244 条断言全绿**，`check_design` 0 问题。
下一阶段是 **Phase 6 · 图表基础件**（`assets/charts.js` + `_charts.html` + D 段），开始前等用户发话。

## 已完成

| 项 | 位置 | 状态 |
| --- | --- | --- |
| 存储层 `SL.Store` | `assets/store.js` | ✅ Phase 2 |
| 统计聚合 `SL.Stats` | `assets/stats.js` | ✅ Phase 3 |
| 训练建议 `SL.Rules` | `assets/rules.js` | ✅ Phase 4 |
| 示例数据 `SL.Seed` | `assets/seed.js` | ✅ Phase 5 |
| 自测运行器（A + B + C + S 段） | `assets/selftest.js` | ✅ Phase 2 / 3 / 4 / 5 |
| 自测页 | `_selftest.html` | ✅ Phase 2 |
| 开发入口挂自测 | `sgcheck.html` | ✅ Phase 2 |
| 浅色设计变量 | `assets/tokens.css` | ✅ Phase 1 |
| 浅色化 + `.art` 图组件 | `assets/app.css`（含 21.5 自测样式节） | ✅ |
| `SL.UI.ART` / `art()` / `starFace` | `assets/ui.js` | ✅ Phase 1 |
| 五页 `data-art` 图位（8 处） | `index/log/sport/day/settings.html` | ✅ Phase 1 |
| 视觉检查页 / 开发入口 | `_styleguide.html` / `sgcheck.html` | ✅ Phase 1 |
| 原图 / 抠图按标题改名 | `星星人/星星人原图/`、`星星人/星星人已抠图/` | ✅ |
| 素材对照表 | `assets/star/MAPPING.md` | ✅ |
| spec / 文档同步 | `specs/*`、`docs/requirements.md`、`NOTICE.md`、`assets/star/README.md` | ✅ |

## Phase 2 交付细节（Phase 5 起会直接用）

- 存储键 `starlog.v1`；`SL.Store.available`（getter）与 `SL.Store.recovered`（getter）是页面要看的两个状态。
- 页面脚本加载顺序（Phase 8/9 起）：`store.js` → `stats.js` → `rules.js` → `ui.js` → `charts.js` → `seed.js` → `page-*.js`。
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

## 下一步

1. **等待**：用户确认 Phase 5 后再开 Phase 6（`assets/charts.js` + `_charts.html` + D 段）。
2. Phase 6 要点：`SL.Charts.{line,bars,columns,donut,calendar,tiles}`，统一 tooltip、`ResizeObserver` 重绘、`role="img"` + `aria-label`、空数据交给页面、单点只画点；D 段断言 `path` 的 `d` 不含 `NaN`。
3. 不要把示例数据写进自测 fixture（A/B/C 段各有固定数据），也不要为了 Phase 6 提前改 `seed.js` —— 示例数据是 UI 的测试夹具，改它必须回头看 S 段断言。

## Phase 5 交付细节（Phase 8 / 17 会直接用）

- 入口：`SL.Seed.build({ today })` → `{ customTypes, sessions }`；`ensure(options)` → `{ seeded, added, reason }`（`reason` = `seeded` / `cleared` / `occupied` / `no-store`）；`clear()` → `{ removed, kept, customTypeRemoved, reason }`；`demoCount(doc)`。
- 数据形状：34 条、10 周（最远 67 天前、最近今天）、类型计数 力量 13 / 跑步 8 / 爬坡 3 / 游泳 3 / 瑜伽 4 / 自定义 3；只带 1 个自定义类型（`ct_demo_badminton` 羽毛球，3 个指标 `m_1/m_2/m_3`）。
- 确定性：`mulberry32` + 固定 `SEED`，id 是 `demo_<序号>_<类型>`，`createdAt`/`updatedAt` 由 `date + startTime` 反推 —— 同一个 `today` 两次 `build` 的 JSON 逐字一致（S 段断言）。
- 首访语义：`settings.demoCleared` 为真、或 `sessions` 非空时**不灌**；`ensure` 是幂等的，重复调不会翻倍。
- 清除语义：`clear()` 只删 `demo: true` 的记录；示例自定义类型（带 `demo: true`）在没有记录引用时一起删；用户自己的类型（无 demo 标记）永远不动；`settings` 只改 `demoCleared`。
- 本 phase **不接页面**：五个用户页面仍然只加载 `ui.js`；`seed.js` 目前只挂进 `_selftest.html` / `sgcheck.html`，首访调用留给 Phase 8。
- 改 `seed.js` 后先看 `sgcheck.html` 的 S 段（23 条用例 / 756 条断言）。


## 待确认 / 已知债务

- **示例数据还没接页面**：`assets/seed.js` 目前只挂进 `_selftest.html` / `sgcheck.html`，五个用户页面仍只加载 `ui.js`。首访自动灌留给 Phase 8（`index.html` 里调 `SL.Seed.ensure()`），这是 roadmap 的交接要求，不是漏做。
- **腹部容量**：自重动作计组数不计容量，所以腹部第一个动作写成带重量的「绳索卷腹」（22.5kg），否则看板上 core 会是一条 0 容量。改动作池时留意这条。
- 2026-12-05 出现过一次工作区整批回滚（Phase 2 的 `store.js` / `selftest.js` / `_selftest.html` 与文档改动被还原成 Phase 1 版本），
  用户已手动修复。若再次出现「文件无故回到旧版本」，先确认本机同步工具 / 编辑器撤销 / DSH 回滚，再动手重写。
- 设计台偶发抽风：`look_design` 报 `Cannot read properties of undefined (reading 'settle')`、`check_design` 个别尺寸报
  `Inspected target navigated or closed`、自测偶发少 1 条通过。重新跑一次就好，不是页面问题；量完发现缺项要补跑一遍。
- `_selftest.html` 因下划线前缀被设计台当片段，**量不到也截不到图**；所以自测运行器抽到 `assets/selftest.js`，
  `sgcheck.html`（无下划线）挂同一套用例，自动核对走这页。`_styleguide.html` 有同样的限制（历史遗留）。
- `爬坡`（`incline`）2026-12-05 已换成用户重导的单张（936×1024，RGBA，无水印）；旧版留在 `星星人/爬坡-旧版（带水印）.png`，不进部署包。
- `cheers.png`、`lightup.png` 保留**原道具版**（2026-12-05 决定不改造型），仅作素材存档；对应场景由训练专用 5 张承担。
- `我的脑子呢？.png`（已抠图带全角问号）与原图 `我的脑子呢.png` 不同名，不影响使用。
- `倾听`、`披萨的永恒`、`抹茶奶油雪`、`慢慢大王-2` 只有原图、没有抠图（不是 14 个 key，不影响上线）。
- 抠图单张 0.4–1.1MB、1087×1430，最大只显示 188px 高；压图排到 Phase 19/20（本机没有缩放工具）。
- `tmp-rename-test.txt` 是测试残留，沙箱删不掉，需要手动删。
- 本机 shell 只能跑内建命令：`node` / `git` / `ls.exe` 之类都执行不了，也写不进工作区（ACL 拒绝）。
  所以验证一律走设计台的无头浏览器（`check_design` / `look_design` / `compare_design`），没有 node 单测。
