# HANDOFF · 当前进度与恢复点

> 写于 2026-12-03 15:2x。**工作已暂停**，下次从这里接着做，不用重新问背景。

## 一句话状态

Phase 1 的**代码全部写完并自测通过**；唯一卡住的是 `assets/star/` 里那 14 张透明底公仔——
本机没有任何可用的**图像生成/分割通道**，所以抠图和两张改图都还没做。

## 已完成（不用重做）

| 项 | 文件 | 状态 |
| --- | --- | --- |
| 浅色设计变量（specs §10） | `assets/tokens.css` | ✅ 全量替换，含 `--art-sm/md/lg` |
| 浅色化 + 图组件 | `assets/app.css` | ✅ 纸纹、导航、输入框、toast、弹层遮罩、chip/badge/star/progress 全部改浅；掉 `starPerson` 遗留样式 17 条；新增 `.art` / `.art--pending` |
| ART 层 | `assets/ui.js` | ✅ `SL.UI.ART` 14 条、`art()`、`hydrateArt()`（缺图换虚线占位，含屏幕外懒加载预载）、`starFace` 浅色版；`starPerson` 已删；`VERSION 0.3.0` |
| 五页图位 | `index/log/sport/day/settings.html` | ✅ 8 个 `data-art` 位：magic / dreamcatcher / fortune / gift / letter / hug / bread / curious；theme-color 全部 `#F6F2E6` |
| 视觉检查页 | `_styleguide.html` | ✅ 色板换新值、14 格公仔图库、脸部两态（注意：`_` 前缀被设计台当片段，**拍不到截图**） |
| 开发页入口 | `sgcheck.html` | ✅ 原来的 meta 跳转改成「开发检查页」入口（跳转会打断测量） |
| favicon | `assets/favicon.svg` | ✅ 奶油底 + 杏桃兜帽 |
| 素材说明 | `assets/star/README.md` | ✅ 14 个文件名对照表 + 抠图要求 |
| 文档同步 | `docs/requirements.md`、`NOTICE.md`、`specs/roadmap.md`、`specs/tech-stack.md` | ✅ 全部改成「抠图后用」口径 |

**自测记录**：`check_design` 六屏（五个产品页 + sgcheck）× 三尺寸（390/834/1440）= **0 问题**，
含对比度、文字截断、点击区、固定栏、脚本报错、字体/样式加载。五页 `grep` 无「今晚/晚上/夜里/深夜/睡前」。

## 卡点（下次开工先解决这个）

1. **`assets/star/` 是空的**，8 个图位显示虚线占位「缺图 · key」。占位是设计好的降级，不是 bug；
   14 张 PNG 一放进去（文件名见 `assets/star/README.md`）页面立刻正常，**代码不用改**。
2. **两张改图没做**：`cheers`（杯 → 哑铃）、`lightup`（蜡烛 → 龙门架绳索、火柴盒 → 卷起瑜伽垫）。
   specs 要求**先改道具再抠图**。
3. 本机图像通道现状（都已实测，别再重复踩）：
   - `edit_image` → 无 provider（默认 google 未配 key）；带 `background: transparent` 会直接报
     `background is only supported with provider=openai or openai-compat`。
   - `decompose_image_layers`（Seedream 分层）→ 缺 Seedream key。
   - 本机 `python` 起不来（`WindowsApps\python.exe: Not a directory`），没法用 Pillow 兜底。
   - Vision Router：`vision_bootstrap` 被设置关掉；`vision_describe/ground` 本轮 **网络失败**
     （`http:ovh/Qwen3.5-397B…: fetch failed`，四个后端全挂）。
   - `vision_extract_foreground` 是**洪水填充**，只适合纯色底。已对
     `星星人/1796261092081.png`（可爱魔法，790×818）实测：背景是彩色条纹 + 星星 + 相纸边，
     抠不掉（产物等于原图）。

## 恢复后的三条路（任选其一）

1. **配图像通道**（最省事）：设置 → 插件 → 图像生成，填 Google 或 Seedream 的 key，
   然后对 14 张依次 `edit_image`：「保持这个公仔的脸/帽子/配色/姿势完全不变，去掉背景
   （墙、地面、相纸边、星星、右下角中英文标题），输出透明底 PNG」；改图先做 `cheers`/`lightup`。
   产出落到 `assets/star/<key>.png` 即可。
2. **等 vision 网络恢复**：`vision_*` 能看之后，用它逐张核对抠图边缘（残留桌面 / 白边 / 毛刺），
   但仍**不能**用它生成透明底——它只读不生成。
3. **你自己抠**：按 `assets/star/README.md` 的表把 14 个文件丢进去，我来做逐张验收
   （边缘、落位、不变形、不压字）和四轮截图。

## 恢复后的验收清单（Phase 1 收尾就靠这些）

- [ ] 14 张逐张看：边缘干净、无残留桌面/文字/相纸边、无白边光晕，浅色卡片上不露方框
- [ ] `cheers`/`lightup` 与原图并排：除道具外，脸、帽子、构图、配色都没变
- [ ] 8 个图位：不变形、不糊、不压字（`check_design` 三尺寸复跑）
- [ ] `_styleguide.html` 公仔图库截一张图（或改成 `styleguide.html` 去掉下划线才能进测量）
- [ ] roadmap 进度表把 Phase 1 从 🟡 改成 ✅

## 其它已知小债

- `sgcheck.html` 曾经删不掉（沙箱拒绝对 workspace 内文件 `rm`），现在被改造成开发页入口，可留可删。
- `_styleguide.html` 用下划线前缀 → 设计台当片段，`look_design`/`check_design` 都找不到它；
  要纳入自动测量就改名 `styleguide.html` 并同步 `specs/tech-stack.md` 的文件树。
- `docs/requirements.md` 与 `specs/` 已同步到 v1.2 抠图口径。
