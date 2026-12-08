# 星练 StarLog

一个**本地优先**的训练记录小工具：记下每次练了什么、练了多久、感觉如何，然后在看板、运动专属页和当天页里看到自己的节奏。没有账号、没有后端、没有构建步骤，数据只留在这台设备的浏览器里。

- 在线使用：<https://hharperrll-sudo.github.io/StarLog/>
- 本地使用：下载或克隆仓库，双击 `index.html` 即可。

## 快速开始

### 直接打开

1. 下载仓库（`Code → Download ZIP`）并解压，或 `git clone https://github.com/hharperrll-sudo/StarLog.git`。
2. 双击 `index.html`。
3. 先随便记一次，或留着示例数据熟悉界面；示例数据可以在「设置 → 数据与备份 → 清除示例记录」一次清掉。

不需要安装 Node、不需要 `npm install`、不需要起本地服务器。页面里的脚本、字体、图标、公仔图都是相对路径，`file://` 下可直接运行。

### 部署到 GitHub Pages

仓库已带 `.nojekyll`，按 GitHub 的 **Settings → Pages → Deploy from a branch → main / (root)** 发布即可，不需要 Actions。发布后打开：

<https://hharperrll-sudo.github.io/StarLog/>

如果换了仓库名或用户名，上面的地址要相应替换。页面不使用前端路由，所有跳转都是普通 `.html` 文件 + 查询参数（`?type=`、`?date=`），静态托管不需要额外 rewrite。

## 能做什么

- **看板**：本周目标进度、连续训练周、月历、运动库（13 个内置运动按练习次数排序）、最近记录、建议卡片；新记录后的第一次看板，捕星人会挥起星棒，用一串金色星光点亮刚记下的那颗星。
- **记录**：新建或编辑一次训练；默认把当前时间当作结束时间，填完时长自动倒推开始时间；类型、日期、时长必填，地点、热量、天气、备注（默认折叠成信箱插画，点开再写）、表现星与今日心情（emoji）、部位/动作、距离/配速等按类型出现；同部位有多张主图时可以自己挑；支持从看板、当天页、专属页带参数进入。
- **运动专属页**：力量、跑步、爬坡、徒步、骑行、游泳、攀岩、跳绳、篮球、网球、羽毛球、瑜伽、拉伸和自定义运动各自有趋势图、关键数字和记录列表；可按近 30 天 / 近 12 周 / 今年切换。
- **当天页**：按日期回看一天的训练，支持前一天/后一天、回到今天、补记，以及直接编辑或删除当天记录。
- **设置**：自定义运动类型与指标、每周目标、一周从哪天开始、自动天气开关、导出/导入备份、清空示例或全部数据。

## 数据在哪里

- 存储位置：浏览器 `localStorage`，键名 `starlog.v1`。
- 数据范围：训练记录、自定义运动类型、设置（目标、周起始日、自动天气、上次备份时间等）。
- **不上传、不联网同步**；换浏览器、换设备、清缓存、无痕窗口关闭，都可能看不到原来的数据。
- 换设备或清理浏览器前，先在「设置 → 数据与备份 → 导出备份」保存一份 JSON；在新设备用「导入备份」恢复。导入会先显示记录数、自定义类型数、示例数和日期范围，再让你选择「合并导入」或「替换全部」。
- 清空全部数据需要输入「删除」确认；这一步不可撤销。清空或替换前，页面会自动先导出一份当前数据作为兜底。

## 自动天气

自动天气**默认关闭**，在「设置 → 每周目标」里打开后，记录页才会出现「自动获取」。

- 使用 Open-Meteo 的免费接口，不需要 API key。
- 只发送四舍五入到 2 位小数的经纬度，不发送任何训练数据或身份信息。
- 浏览器拒绝定位、请求超时、离线时，天气留空，不影响保存。
- 不想用随时关掉；手动选择天气始终可用。

## 技术栈

- 原生 HTML + CSS + JavaScript，无框架、无打包器、无第三方运行时。
- 多页静态站点：`index.html`、`log.html`、`sport.html`、`day.html`、`settings.html`。
- 设计变量在 `assets/tokens.css`，组件与响应式在 `assets/app.css`。
- 数据层 `assets/store.js`，统计 `assets/stats.js`，建议规则 `assets/rules.js`，UI 外壳/格式化/天气 `assets/ui.js`，SVG 图表 `assets/charts.js`。
- 标题字体为本地 ZCOOL KuaiLe（SIL OFL 1.1），正文用系统中文栈；图标是内联 SVG symbol；所有公仔图都是本地文件。
- 首次访问的示例数据由 `assets/seed.js` 写入，可一键清除。

更细的架构、数据模型和设计取舍见 [`specs/tech-stack.md`](specs/tech-stack.md)、[`specs/roadmap.md`](specs/roadmap.md)、[`docs/requirements.md`](docs/requirements.md)。

## 文件结构

```
StarLog/
├─ index.html                 看板
├─ log.html                   记录（新建 / 编辑）
├─ sport.html                 运动专属页（?type=）
├─ day.html                   当天记录（?date=）
├─ settings.html              设置
├─ _selftest.html             自测页（开发用，不上导航）
├─ charts.html                图表画廊（开发用）
├─ _charts.html               图表画廊旧入口，跳到 charts.html
├─ _styleguide.html           视觉基线检查页（开发用）
├─ sgcheck.html               开发检查页入口
├─ assets/
│  ├─ tokens.css              设计变量
│  ├─ app.css                 布局与组件
│  ├─ store.js                本地读写 / CRUD / 迁移 / 导入导出 / 合并
│  ├─ stats.js                区间 / 聚合 / 连续周 / 容量 / 配速
│  ├─ rules.js                8 条建议规则的触发与排序
│  ├─ ui.js                   图标、星人、导航、toast、弹窗、格式化、天气
│  ├─ charts.js               折线 / 柱状 / 环形 / 日历
│  ├─ seed.js                 首次访问的示例数据
│  ├─ selftest.js             自测运行器
│  ├─ page-index.js
│  ├─ page-log.js
│  ├─ page-sport.js
│  ├─ page-day.js
│  ├─ page-settings.js
│  ├─ star/                   页面使用的透明底公仔（14 张）
│  └─ favicon.svg
├─ dsh-fonts/zcool-kuaile.woff2
├─ 星星人/                     可选素材归档（不参与部署，当前仓库未包含）
├─ specs/                     需求、技术栈、路线图、设计规范
├─ docs/requirements.md       需求清单
├─ NOTICE.md                  素材与版权说明
└─ .nojekyll                  GitHub Pages 关闭 Jekyll
```

`assets/star/` 里是页面实际引用的 62 张透明底素材（力量动作、运动主图、运动物品和工作台插图）；商品实拍原图与抠图源文件不参与部署，仓库不再携带（如需查看来源说明见 `NOTICE.md` 和 `assets/star/README.md`）。

## 自测

开发时打开 `_selftest.html`，页面会依次跑存储、迁移、统计、规则、图表、四个页面和每一条 Phase 验收用例，并在页面上显示通过数；也可以打开 `sgcheck.html` 跳到自测、图表画廊和视觉基线页。

当前自测覆盖 181 个用例、1806 条断言，全部通过。测试是浏览器内的轻量自测，不依赖 Node 或测试框架；命令行的无头浏览器检查只用于发布前的回归。

## 已知边界

- 纯本地单机工具：不提供账号、云同步、多人共享或服务端 API。
- 数据存在浏览器里，清缓存/换设备不会自动带走，必须手动导出备份。
- 自动天气依赖 Open-Meteo 的网络与定位权限；失败时静默留空，不阻断记录。
- 示例数据首次访问才写入；清除后不会自动重建。
- 记录日期不能晚于今天；时长 1–1440 分钟；单条备注最多 2000 字；心情和表现都按 1–5 级保存。
- 图表是项目内的轻量 SVG 实现，交互为悬停提示和指标切换，不做缩放、框选或导出图片。
- 500 条记录的规模在目标设备上验证过（页面加载约 60ms，列表分页 10 条/页）；更大规模未专门优化。

## 素材与许可

- 代码按仓库现状提供，供个人自用。
- 标题字体 ZCOOL KuaiLe 为 SIL Open Font License 1.1。
- 公仔图来自用户自持的商品实拍照片，只在本机/本仓库自用，不商用、不公开分发；公开部署前请阅读 [`NOTICE.md`](NOTICE.md)，必要时把 `assets/star/` 换成原创插图。
- 无第三方脚本、无埋点、无 CDN；唯一外部请求是手动开启自动天气后的 Open-Meteo。
