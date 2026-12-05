# HANDOFF · 当前进度与恢复点

> 更新 2026-12-05。**Phase 1 已由用户验收通过（done）**；Phase 2 尚未开工。

## 一句话状态

Phase 1 完成：五页骨架 + 浅色视觉基线 + `SL.UI` + 19 张抠图公仔 + 文档全同步，`check_design` 五页 × 三尺寸 0 问题。
**下一阶段是 Phase 2 · 存储层，但用户明确要求先不要开始**，等发话再动。

## 已完成

| 项 | 位置 | 状态 |
| --- | --- | --- |
| 浅色设计变量 | `assets/tokens.css` | ✅ |
| 浅色化 + `.art` 图组件 | `assets/app.css` | ✅ |
| `SL.UI.ART` / `art()` / `starFace`，`starPerson` 退役 | `assets/ui.js` | ✅ |
| 五页 `data-art` 图位（8 处） | `index/log/sport/day/settings.html` | ✅ |
| 视觉检查页 / 开发入口 | `_styleguide.html` / `sgcheck.html` | ✅ |
| 原图按标题改名 | `星星人/星星人原图/`（57 张，13 张 .jpg） | ✅ |
| 抠图按标题改名 | `星星人/星星人已抠图/`（53 张，.png） | ✅ |
| 素材对照表 | `assets/star/MAPPING.md` | ✅ |
| spec / 文档同步 | `specs/*`、`docs/requirements.md`、`NOTICE.md`、`assets/star/README.md` | ✅ |

自测：`check_design` 六屏 × 三尺寸 0 问题（含对比度、图片加载、固定栏、脚本报错）。

## 下一步

1. **等待**：用户要求 Phase 2 先不开始，不要主动动 `store.js`、不要改 `log.html` 的数据逻辑。
2. 收到开工指令后：Phase 2 · 存储层（`SL.Store`、`starlog.v1`、schema 迁移、坏数据兜底、导入导出），
   同时补 `_selftest.html` 自测页。
3. （已取消）原计划的「干杯 / 点亮」改道具不再做，由训练专用 5 张承担。

## 待确认 / 已知债务

- `爬坡`（`incline`）2026-12-05 已换成用户重导的单张（936×1024，RGBA，无水印）；旧版留在 `星星人/爬坡-旧版（带水印）.png`，不进部署包。

- `cheers.png`、`lightup.png` 保留**原道具版**（2026-12-05 决定不改造型），仅作素材存档；对应场景由训练专用 5 张承担。
- `我的脑子呢？.png`（已抠图带全角问号）与原图 `我的脑子呢.png` 不同名，不影响使用。
- `倾听`、`披萨的永恒`、`抹茶奶油雪`、`慢慢大王-2` 只有原图、没有抠图（不是 14 个 key，不影响上线）。
- 抠图单张 0.4–1.1MB、1087×1430，最大只显示 188px 高；压图排到 Phase 19/20（本机没有缩放工具）。
- `_styleguide.html` 因下划线前缀被设计台当片段，拍不到截图；要纳入自动测量就改名 `styleguide.html`。
- `tmp-rename-test.txt` 是测试残留，沙箱删不掉，需要手动删。
