# HANDOFF · 当前进度与恢复点

> 更新 2026-12-05。**Phase 1 已由用户验收通过（done）**；**Phase 2 已实现并自测通过，等用户确认**。

## 一句话状态

Phase 2 完成：`SL.Store` 存储层 + A 段自测（58 条用例 / 190 条断言全绿），`check_design` 0 问题。
下一阶段是 **Phase 3 · 统计聚合**（`assets/stats.js` + B 段），开始前等用户发话。

## 已完成

| 项 | 位置 | 状态 |
| --- | --- | --- |
| 存储层 `SL.Store` | `assets/store.js` | ✅ Phase 2 |
| 自测运行器（A 段） | `assets/selftest.js` | ✅ Phase 2 |
| 自测页 | `_selftest.html` | ✅ Phase 2 |
| 开发入口挂自测 | `sgcheck.html` | ✅ Phase 2 |
| 浅色设计变量 | `assets/tokens.css` | ✅ Phase 1 |
| 浅色化 + `.art` 图组件 | `assets/app.css`（新增 21.5 自测样式节） | ✅ |
| `SL.UI.ART` / `art()` / `starFace` | `assets/ui.js` | ✅ Phase 1 |
| 五页 `data-art` 图位（8 处） | `index/log/sport/day/settings.html` | ✅ Phase 1 |
| 视觉检查页 / 开发入口 | `_styleguide.html` / `sgcheck.html` | ✅ Phase 1 |
| 原图 / 抠图按标题改名 | `星星人/星星人原图/`、`星星人/星星人已抠图/` | ✅ |
| 素材对照表 | `assets/star/MAPPING.md` | ✅ |
| spec / 文档同步 | `specs/*`、`docs/requirements.md`、`NOTICE.md`、`assets/star/README.md` | ✅ |

## Phase 2 交付细节（下一阶段会直接用）

- 存储键 `starlog.v1`；`SL.Store.available`（getter）与 `SL.Store.recovered`（getter）是页面要看的两个状态。
- 页面脚本加载顺序（Phase 8/9 起）：`store.js` → `stats.js` → `rules.js` → `ui.js` → `charts.js` → `seed.js` → `page-*.js`。
- 读写 API：`read()` / `write(doc)` / `engine.read()` / `engine.write(doc)`（Promise，给云同步留的接缝）。
- CRUD：`addSession` / `updateSession` / `removeSession` / `getSession` / `updateSettings`；
  `addCustomType` / `updateCustomType` / `archiveCustomType` / `removeCustomType(id, {force})` / `getCustomType`。
- 导入导出：`exportDoc()` / `exportText()` / `exportFileName(date)` / `parseImport(text, {maxBytes})` / `merge(a, b)`。
- 跨标签：`onExternalChange(cb)` 返回取消订阅函数。
- 自测：`_selftest.html` 与 `sgcheck.html` 跑同一套用例（`assets/selftest.js`），改完 `store.js` 先看这两页。

## 下一步

1. **等待**：用户确认 Phase 2 后再开 Phase 3（写 `assets/stats.js`，然后在 `assets/selftest.js` 里加 B 段）。
2. Phase 3 口径按 tech-stack 第 5 节：禁用 `toISOString`，日期一律走本地日期分量；`avgSpeed <= 0` 时配速返回 `null` 而不是 `Infinity`。
3. 不要在 Phase 3 里提前接页面（Phase 8/9 才接），保持验收边界。

## 待确认 / 已知债务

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
