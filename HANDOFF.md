# HANDOFF · 当前进度与恢复点

> 更新 2026-12-05。**Phase 1 已由用户验收通过（done）**；**Phase 2 已实现并自测通过，等用户确认**；
> **Phase 3 已实现并自测通过，等用户确认**。

## 一句话状态

Phase 3 完成：`SL.Stats` 统计聚合层 + B 段自测（全站自测合计 78 条用例 / 385 条断言全绿），`check_design` 0 问题。
下一阶段是 **Phase 4 · 训练建议规则**（`assets/rules.js` + C 段），开始前等用户发话。

## 已完成

| 项 | 位置 | 状态 |
| --- | --- | --- |
| 存储层 `SL.Store` | `assets/store.js` | ✅ Phase 2 |
| 统计聚合 `SL.Stats` | `assets/stats.js` | ✅ Phase 3 |
| 自测运行器（A + B 段） | `assets/selftest.js` | ✅ Phase 2 / 3 |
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

## Phase 2 交付细节（Phase 4 起会直接用）

- 存储键 `starlog.v1`；`SL.Store.available`（getter）与 `SL.Store.recovered`（getter）是页面要看的两个状态。
- 页面脚本加载顺序（Phase 8/9 起）：`store.js` → `stats.js` → `rules.js` → `ui.js` → `charts.js` → `seed.js` → `page-*.js`。
- 读写 API：`read()` / `write(doc)` / `engine.read()` / `engine.write(doc)`（Promise，给云同步留的接缝）。
- CRUD：`addSession` / `updateSession` / `removeSession` / `getSession` / `updateSettings`；
  `addCustomType` / `updateCustomType` / `archiveCustomType` / `removeCustomType(id, {force})` / `getCustomType`。
- 导入导出：`exportDoc()` / `exportText()` / `exportFileName(date)` / `parseImport(text, {maxBytes})` / `merge(a, b)`。
- 跨标签：`onExternalChange(cb)` 返回取消订阅函数。

## Phase 3 交付细节（Phase 4 会用）

- 所有函数都收可选 `{ today, weekStartsOn }`（`today` 让测试钉死「今天」，页面从 `settings.weekStartsOn` 取值）。
- 区间：`rangeOf(kind, opts)` → `{ kind, from, to, days }`，`kind` = `30d` / `12w` / `ytd` / `all`；`all` 的 `from` / `days` 是 `null`。
- 单项：`setsOf` / `volumeOf`（自重计组数不计容量）/ `paceOf`（速度 ≤ 0 → `null`）/ `avgPerf`（保留 1 位小数，无记录 `null`）。
- 聚合：`byType`（key = 类型或 `custom:<id>`）、`byPart`（只算力量）、`monthly(sessions, {unit})`、`streakWeeks`、`lastTrainedOf`。
- 约定：计数类字段叫 `sessions`（是条数，不是数组）；没有记录给 `null` 或 `0`，绝不出 `NaN` / `Infinity`。
- 自测：`_selftest.html` 与 `sgcheck.html` 跑同一套用例（`assets/selftest.js`），改完 `store.js` / `stats.js` 先看这两页。

## 下一步

1. **等待**：用户确认 Phase 3 后再开 Phase 4（写 `assets/rules.js`，然后在 `assets/selftest.js` 里加 C 段）。
2. Phase 4 口径按 tech-stack：8 条规则（R1 休息 > R2 表现下滑 > R3 负荷激增 > R4 目标缺口 > R5 部位空窗 > R6 有氧缺口 > R7 达成），最多 3 张，R8 数据不足单独返回；
   每条 `reason` 必须带具体数字（天数 / 次数 / 百分比 / 公斤），阈值写死并注释「为什么是这个数」。
3. 不要在 Phase 4 里提前接页面（Phase 8 才接），保持验收边界。

## 待确认 / 已知债务

- 2026-12-05 出现过一次工作区整批回滚（Phase 2 的 `store.js` / `selftest.js` / `_selftest.html` 与文档改动被还原成 Phase 1 版本），
  用户已手动修复。若再次出现「文件无故回到旧版本」，先确认本机同步工具 / 编辑器撤销 / DSH 回滚，再动手重写。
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
