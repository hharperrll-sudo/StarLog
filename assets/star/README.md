# assets/star/ · 星星人素材

这里放页面实际引用的 **76 张透明底 PNG**。页面不直接写死文件名，统一走
`assets/catalog.js` 的 `src` / `assets/ui.js` 的 `SL.UI.ART`；改文件名时改 catalog 即可。

## 分组

| 组 | 数量 | 说明 |
| --- | --- | --- |
| `scene` | 15 | 首页、空状态、建议、设置等场景公仔（原 14 个角色里的 12 个常用款 + 导入「慢一点」、照片「笑一个吧」、目标「思想者」） |
| `sport` | 24 | 运动主图：力量部位 12 张、跑步 2 张、爬坡 2 张、徒步 / 骑行 / 攀岩 / 跳绳 / 游泳 2 张 / 瑜伽 / 拉伸 / 核心 |
| `item` | 16 | 运动相关物品：哑铃、杠铃、壶铃、弹力带、泡沫轴、运动鞋、手套、水壶、能量棒、手环、自行车、篮球、网球、羽毛球、固定器械（髋外展机）、绳索（龙门架） |
| `ui` | 13 | 工作台插图：地点、定位靶、记录、日历、时间、目标、数据、建议、设置、自定义、来信、电话、心愿提示（星星糖） |
| `weather` | 8 | 天气图标：晴 / 多云 / 阴 / 闷霾 / 雨 / 雷雨 / 雪 / 雾 |

合计 76 张，全部 RGBA 透明底、竖版或方版，长边 160–512px，单张 ≤ 260KB。
原图与中间抠图不参与部署，来源说明见 `NOTICE.md` 和 `MAPPING.md`。

## 命名约定

- 文件名是稳定的英文 key，例如 `chest.png`、`legs2.png`、`item-basketball.png`、`ui-pin.png`。
- 同一运动有多张主图时用数字后缀：`run.png` / `run2.png`、`legs.png` / `legs2.png`。
- 中文对照与用途以 `assets/catalog.js` 为准；`MAPPING.md` 保留早期 19 张的详细来源记录。

## 要求

- **透明底**：背景、桌面、相纸边、右下角标题全部去掉；不要白边、不要投影、不要描边。
- **形象不改**：脸、帽子、构图、配色、手里的道具都保持原样，只裁背景。
- **加载**：页面统一用 `SL.UI.art(key, {size})` 输出 `<img>`，默认 `loading="lazy"`（卡片标题小图 `eager`）并带 `decoding="async"`；
  缺图时显示虚线占位（`art--pending`），不会出现破图。

## 旧版说明（2026-12-05）

最早只放了 14 个角色 + 5 张训练专用图，共 19 张；当时文件名是
`magic / sunny / dreamcatcher / gift / letter / fortune / hug / apple / bread / run / cheers / curious / lightup / yoga`
加 `chest / legs / back / shoulders / incline`。这些 key 仍保留为别名，页面已改用 catalog 里的新 key，
旧记录也能正常回退到默认主图。
