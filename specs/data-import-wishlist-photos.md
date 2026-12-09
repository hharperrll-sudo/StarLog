# 星练 Starlog · 数据导入、心愿清单与训练照片

| 项 | 值 |
| --- | --- |
| 文档版本 | v1.0 |
| 记录日期 | 2026-12-08 |
| 状态 | 已实现（2026-12-08，自测与无头回归通过，等验收） |
| 上游 | 用户 2026-12-08 需求（数据导入 + 心愿清单 + 记录照片 + 4 张新插图） |
| 下游 | [tech-stack.md](./tech-stack.md)、[roadmap.md](./roadmap.md)、[requirements.md](../docs/requirements.md) |
| 目标版本 | v0.4.0 |

---

## 0. 一句话

在“本地优先、零依赖、无后端”的前提下，给星练补三件事：**一个通用的训练数据导入入口**、**一个用礼物激励自律的心愿清单**、**每次记录可带最多 4 张照片**；四张新插图分别承担入口、提示和情绪反馈。

---

## 1. 原始诉求与结论

### 1.1 用户要什么

1. 不要只写“华为运动健康”，入口统一叫 **数据导入**。
2. 看板训练日历下方加一个透明背景的心愿卡：
   - 小文案表达“坚持住，收获你最想要的那个最棒的礼物”。
   - 心愿卡片堆叠，下层露出底边；点露出的边展开平铺。
   - 按想要程度排序，最想要的在最上层。
   - 卡片包含“心愿 + 达成什么目标才能换取奖品”。
   - 达成目标时，星星人有动画提醒领取奖品。
   - 右上角问号，点开小框；`星星糖` 放框里，写指定文案。
3. 每次记录可上传照片（自己 / 健身房环境 / 风景 / 同行人），入口用 `笑一个吧`。
4. 导入数据入口用 `慢一点`。
5. 新加 4 张图：`最棒的礼物`、`星星糖`、`笑一个吧`、`慢一点`。

### 1.2 华为自动导入结论

**不做自动同步，也不做假接口。**

原因：

- 华为运动健康没有面向普通网页的公开同步 API。
- 华为 Health Kit 面向 Android 应用，需要开发者资质、应用审核、OAuth 授权与用户逐次授权；星练是纯静态网页，无法替用户完成这套流程。
- 即使以后接入，也必须先有后端或原生壳，和“本地优先、零后端”的当前架构冲突。

因此导入页明确写：

> 不是自动同步：华为还没开放给网页的接口；导出或复制后粘贴，十秒补完。

以后若要接 Health Kit，应新增独立适配器，不改本 spec 的数据模型。

### 1.3 关键设计取舍

| 取舍 | 采用 | 理由 |
| --- | --- | --- |
| 华为数据 | 导出 / 复制 → 粘贴 → 预览 → 导入 | 无后端也能用；不误导用户 |
| 导入格式 | 表头别名 + 分隔符猜测 | 华为、Excel、CSV 复制出来都能吃 |
| 未知运动类型 | 页面选“兜底类型”，默认力量 | 不丢记录，也不偷偷造类型 |
| 心愿排序 | 上移 / 下移 / 置顶，不做拖拽 | 手机和键盘都可靠 |
| 心愿上限 | 12 个 | 堆叠不失控，本地存储可控 |
| 照片存储 | 独立 `starlog.photos.v1` 侧库 | 避免大 data URL 拖慢主文档读写 |
| 照片数量 | 每条最多 4 张，长边 1000px，JPEG 0.78 | 清晰度与 5MB localStorage 的折中 |
| 达标动画 | 插画轻浮 + 提醒条 + 进度变化 | 符合“星星是隐喻，不做粒子/闪烁/飘落”的品牌原则 |
| 自动提醒 | 首次达标弹一次庆祝框；未领取期间保留提醒条 | 不反复打扰，也不容易忘 |

---

## 2. 范围

### 2.1 做

- 设置页「数据与备份」卡内新增“数据导入”区块，与导出备份共用「慢一点」插图；不再单独占一整行。
- 新页面 `import.html`：来源切换、粘贴、CSV 文件、预览、去重、兜底类型、导入。
- 首页训练日历下方新增心愿清单：堆叠、展开、排序、新增/编辑/删除、进度、达标提醒、领取、空态。
- 记录页新增照片字段：上传、压缩、缩略图、删除、预览；当天页照片条与灯箱。
- 备份 JSON 增加 `wishes` 与 `photos`；导出与清空联动；按用户验收意见移除 JSON 备份的导入按钮。
- 4 张插图中，`最棒的礼物` 复用已有 `gift`，另 3 张（`星星糖` / `笑一个吧` / `慢一点`）入库并用于对应位置。
- 自测、文档、响应式与无障碍。

### 2.2 不做

- 华为 Health Kit / OAuth / 后台同步。
- 云端相册、账号、多设备同步。
- 照片裁剪、滤镜、拼图、视频。
- 心愿拖拽排序、重复周期、提醒推送。
- 新增运动类型。
- 修改数据 schema 版本号（加性字段，旧数据自动补默认值）。

---

## 3. 页面与交互

### 3.1 设置页：数据与备份卡（含数据导入）

位置：`settings.html` 的「数据与备份」卡内，作为下半段；不再单独占整行，也不再另起一张“数据在哪里”卡。

结构：

- 上半段保留原有备份信息：说明、备份状态、`导出备份`、记录数 / 示例数、清除示例记录。
- 备份导入按钮（`导入备份` / 文件入口）按用户验收意见移除；只保留一个 `开始导入` 进入 `import.html`。
- 下半段为数据导入，内容不删改：
  - 插画：`慢一点`，卡内左侧约 96px，手机约 76px；整张卡只放一张，避免重复。
  - 标题：**数据导入**
  - 徽标：`华为 / CSV`
  - 说明：**华为运动健康、CSV、Excel 表格，都能一次搬进来。**
  - 引导：**华为没有面向网页的自动同步接口；在 App 里导出记录，回到这里粘贴一次，整段训练就能补上。不用一条条手记。**
  - 步骤：`导出记录` → `粘贴表格` → `预览确认`
  - 主按钮：**开始导入** → `import.html`
  - 小字：**只解析文本，不上传、不联网。**
- 清空全部数据说明改为：**记录、照片、心愿、自定义运动和设置都会删掉。**
- 数据卡显示：`照片 N 张 · X MB · 心愿 N 个`。

补充约束：

- 设置页不再渲染“数据在哪里”信息卡。
- 平板顶栏只保留深色主按钮「记录」，不再和导航里的「记录」重复；桌面左栏仍保留一级导航，手机底栏仍保留中间记录入口。
- 记录页照片入口的「笑一个吧」放在照片区右下角，不放进加照片方框。

### 3.2 导入页 `import.html`

`body data-page="import"`，左侧导航高亮“设置”，不新增一级导航。

#### 页头

- 标题：**把训练记录搬进来**
- 副标题：**华为运动健康、Excel、CSV 都行。先看一遍，再确认导入。**
- 右侧：`慢一点` 插画。

#### 三步说明

1. **导出或复制**：华为运动健康里打开运动记录，找导出/分享；找不到就全选表格复制。
2. **粘贴**：整段粘贴，表头一起带上。
3. **预览导入**：重复记录自动跳过，认不出的类型可以统一兜底。

#### 输入区

- 来源切换：`华为运动健康` / `CSV · Excel` / `其他表格`；只改提示文案，不改解析器。
- 大 textarea，带真实表头占位示例。
- 文件按钮：选择 `.csv` / `.txt`，读入 textarea。
- 主按钮：**识别并预览**。
- 次按钮：**清空**。

#### 说明卡

- 华为无自动同步的简短说明。
- 支持列：日期、运动类型、时长、开始时间、热量、平均/最大心率、距离、备注。
- 提示：没有表头、缺日期/时长、认不出的类型会在预览里标出来。

#### 预览区

- 汇总：`识别 6 条 · 可导入 4 条 · 跳过 2 条重复` + 日期范围。
- 表格列：日期 / 类型 / 时长 / 热量 / 心率 / 状态。
- 状态：`可导入` / `已存在` / `缺日期` / `缺时长` / `类型未知`。
- 未知类型兜底选择：**认不出的类型按：[力量训练 v]**。
- 错误列表最多显示 6 条，可展开更多。
- 主按钮：**导入 4 条**；可导入 0 条时禁用。
- 表格在手机上横向滚动，提示“左滑看更多”。

#### 成功态

- 小庆祝图用现有 `cheers` 或 `gift`。
- 文案：**已导入 4 条，去看板看看。**
- 按钮：**再去导入** / **去看板**。

### 3.3 首页心愿清单

位置：`index.html` 中 `.dash`（本周星图 + 四张统计卡）之后、运动库之前。

#### 视觉

- 外层透明：不套白卡、不描边，只用页面奶油底、礼物插画、堆叠卡片的暖棕软影形成层次。
- 桌面：左侧 `最棒的礼物` 约 220px，右侧文案 + 卡片堆。
- 手机：插画约 110px 放右上角，标题留避让；问号在插画上方。
- 标题：

> **坚持住，你最想要的那个礼物，正在来的路上。**

- 副文案：

> 把想要的东西写下来，达成目标，就去把它带回家。

- 小标签：`心愿清单 · WISH LIST`。

#### 堆叠卡

每张卡包含：

- 排序号 `01 / 02 / 03`
- 心愿名称
- 达成后奖励：`达成后：给自己买那双跑鞋`
- 进度条与数字：`3 / 4 次`、`120 / 180 分钟`、`3 / 4 周`
- 状态：进行中 / 可以领取 / 已领取

折叠行为：

- 顶层卡片完整显示。
- 下层每张露出约 24px 底边；层数越多堆叠越高。露出的底边本身是按钮，点击区不小于 32px。
- 点击任意露出的底边 → 整个堆叠平铺展开。
- 展开后桌面两列、手机一列。
- 展开后每张卡提供 `上移`、`下移`、`编辑`、`删除`；首/末位置对应按钮禁用。
- 展开按钮文案：`展开全部` / `收起`。
- 新心愿默认插到最上面。

#### 新增 / 编辑弹窗

字段：

| 字段 | 规则 |
| --- | --- |
| 心愿 | 必填，1–40 字 |
| 达成后奖励 | 必填，1–40 字 |
| 目标类型 | 训练次数 / 训练分钟 / 连续训练周 |
| 统计周期 | 本周 / 本月 / 不限时间；连续周时隐藏 |
| 目标值 | 次数/分钟 1–999；连续周 1–52 |

底部预览：`本周还差 2 次`。

按钮：`保存心愿` / `取消`。

#### 问号提示

- 右上角 30px 圆形 `?` 按钮。
- 点击打开小弹窗，`星星糖` 插画约 120px。
- 标题：**心愿怎么用？**
- 正文逐字：

> 对自己好一点！你想要什么都可以往这里写，作为你自律的奖励，当你达到你设定的目标，星星人会提醒你来领取奖品的哦～

- 按钮：`知道了`。

#### 达标提醒与领取

- 从未达标变为达标：
  - 礼物插画轻轻上下浮动（不闪烁、不撒粒子）。
  - 旁边出现提醒条：`有 1 个礼物可以领啦`。
  - 首次达标弹一次庆祝框：`心愿达成！` + 心愿名 + `去领取礼物` / `先看看`。
  - 写入 `notifiedAt`，避免每次刷新都弹。
- 未领取期间，提醒条和插画浮动持续存在。
- 点击 `领取礼物`：
  - 写入 `claimedAt`。
  - Toast：**礼物已领取，记得对自己好一点。**
  - 卡片变为 `已领取`，不再动画。
- `prefers-reduced-motion` 下取消浮动，只保留静态高亮与提醒条。

#### 空状态

- 半透明虚线卡：**还没有心愿。写一个，给自律一个看得见的奖励。**
- 按钮：**写第一个心愿**。

### 3.4 记录照片

位置：`log.html` 表单“备注/信箱”之后、保存按钮之前。

结构：

- 标题：**这次的照片**，右侧计数 `0 / 4`。
- 说明：**自己、场地、同行的人，都算这次训练的一部分。**
- 上传入口用 `笑一个吧` 插画做按钮：
  - 约 88px，下面写 **加一张照片**。
  - 点击打开文件选择，支持多选。
- 缩略图网格：
  - 桌面 4 列，手机自动 2–4 列。
  - 右上角 `×` 删除。
  - 点击看大图。
- 小字：**照片只留在这台设备上，会自动压小。**
- 最多 4 张；超出提示“一次最多 4 张，先删一张再添加”。
- 上传中禁用保存，按钮显示“正在处理照片…”。

当天页：

- 记录卡出现照片条，最多 4 张缩略图。
- 点击打开灯箱：大图、左右切换、关闭、`1 / 4` 计数。
- 没有照片时整块不出现。

### 3.5 视觉与响应式

- 颜色、字号、圆角、间距只用 `assets/tokens.css` 变量。
- 新增样式统一放 `assets/app.css` 第 32 节：
  - 32.1 心愿清单
  - 32.2 照片字段 / 灯箱
  - 32.3 设置页导入入口
  - 32.4 导入页
  - 32.5 弹窗与动效
- 断点沿用 `720px`、`640px`、`360px`。
- 手机：
  - 心愿插画缩小、标题留避让、问号不挡图。
  - 导入页输入/预览上下堆叠，预览表横向滚动。
  - 照片网格不撑破卡片。
- 动效只允许：插画轻浮、提醒条淡入、进度条变化、按钮/卡片按下。不做粒子、闪烁、飘落。
- 纯装饰图 `aria-hidden="true"`，需要语义的图给描述性 `alt`。

---

## 4. 数据模型

### 4.1 wish

顶层新增：

```js
wishes: []
```

心愿结构：

```js
{
  id: 'w_1759...',
  title: '我想买一双跑鞋',
  reward: '给自己买那双跑鞋',
  goal: {
    metric: 'count',        // count | minutes | streak
    period: 'week',         // week | month | all
    value: 4
  },
  createdAt: 1765...,
  updatedAt: 1765...,
  notifiedAt: null,         // 首次达标提醒时间
  claimedAt: null           // 领取时间
}
```

规则：

- `MAX_WISHES = 12`。
- `title` / `reward` 去空格，1–40 字。
- `metric`、`period` 白名单。
- `value` 整数：次数/分钟 1–999；连续周 1–52。
- 无标题或空奖励的心愿丢弃。
- `wishes` 数组顺序就是优先级。
- 新增心愿插入最前面。
- 编辑并修改目标后，清空 `notifiedAt` / `claimedAt`，重新进入进行中。
- 加性字段，不升级 `SCHEMA`；旧文档没有 `wishes` 时 normalize 补 `[]`。

### 4.2 session.photoIds

`normalizeSession` 增加：

```js
out.photoIds = Array.isArray(raw.photoIds)
  ? uniqueStrings(raw.photoIds).slice(0, 4)
  : [];
```

只存照片 id，不把 data URL 塞进 session。

### 4.3 照片侧库

独立 localStorage 键：`starlog.photos.v1`。

```js
{
  "ph_1759...": "data:image/jpeg;base64,..."
}
```

- 单张软上限 500KB。
- 总数软上限 3.2MB。
- 长边 1000px，JPEG 质量 0.78。
- 读取时校验 `data:image/(jpeg|png|webp);base64,` 前缀，坏数据跳过。
- 写入 quota 失败不静默丢旧照片。

### 4.4 备份格式

在现有导出外壳的 `data` 中增加：

```json
{
  "app": "starlog",
  "schema": 1,
  "exportedAt": "2026-12-08T20:00:00+08:00",
  "data": {
    "settings": {},
    "customTypes": [],
    "sessions": [],
    "wishes": [],
    "photos": {
      "ph_xxx": "data:image/jpeg;base64,..."
    }
  }
}
```

- 旧备份没有 `wishes` / `photos` 仍可导入。
- 替换模式：备份没有 `photos` 时清空现有照片；有则替换。
- 合并模式：保留现有照片，合入备份照片。
- 清空全部数据：同时清主文档与照片侧库。

---

## 5. 模块与 API

### 5.1 `assets/store.js`

新增：

```js
Store.addWish(patch)              // 返回新心愿
Store.updateWish(id, patch)       // 更新 updatedAt；目标变化清空 notifiedAt/claimedAt
Store.removeWish(id)
Store.reorderWish(id, delta)      // -1 上移 / +1 下移
Store.addSessions(list)           // 一次写入多条，返回实际加入的 session[]
```

扩展：

```js
Store.exportDoc(source, options)  // 含 wishes；options.photos 由设置页传入
Store.parseImport(input, options) // 校验 wishes/photos，返回 { ok, errors, doc, photos, summary }
Store.merge(a, b)                 // 心愿按 id + updatedAt 合并；stats 增加 wishesAdded/wishesUpdated/wishesKept
```

要求：

- `normalizeSession` 保留未知字段，新增 `photoIds`。
- `addSessions` 每条走 normalize；全无效时抛错；一次 `write`。
- `parseImport` 接受旧备份；`photos` 非法条目跳过并计数。
- 合并函数仍是纯函数，不改入参。

### 5.2 `assets/photos.js`

```js
Photos.init()
Photos.get(id)
Photos.getMany(ids)              // { id: dataUrl }
Photos.put(file)                 // Promise<id>
Photos.remove(id)
Photos.removeMany(ids)
Photos.clearAll()
Photos.stats()                   // { count, bytes, maxBytes }
Photos.exportMap()
Photos.replaceMap(map)
Photos.mergeMap(map)
```

实现要点：

- `createImageBitmap(..., { imageOrientation: 'from-image' })`，失败时回退 `Image`。
- canvas 缩放 → `toBlob('image/jpeg', 0.78)` → FileReader data URL。
- 文件类型只接受 `image/*`。
- 单张超限或 quota 失败时抛可读错误，由页面 toast。
- 页面取消编辑时，删除本次新上传但未保存的照片。
- 删除记录时，由页面先取 `photoIds` 再 `removeMany`。
- 清空全部数据时 `clearAll`。

### 5.3 `assets/wishes.js`

纯逻辑，不碰 DOM：

```js
Wishes.progress(wish, sessions, settings, now)
// -> { current, target, ratio, reached, unit, periodLabel }
```

规则：

- 排除 `demo: true`。
- `count` / `minutes` + `week`：从 `Stats.weekStart(now, settings.weekStartsOn)` 起算。
- `month`：当前自然月 1 号起算。
- `all`：全部非示例记录。
- `streak`：`Stats.streakWeeks(sessions, { today: now, weekStartsOn })`，不按周/月重置。
- `ratio = min(1, current / target)`；`reached = current >= target`。
- 已领取的愿望仍显示进度，但不再触发提醒。

### 5.4 `assets/importer.js`

```js
Importer.parseTable(text)
// -> { rows, fields, errors, delimiter, headerIndex }

Importer.buildSessions(text, options)
// -> { sessions, rows, errors, summary }
```

`options`：

```js
{
  fallbackType: 'strength',
  existingSessions: [],
  source: 'huawei' | 'csv' | 'other'
}
```

要求见第 6 节。

### 5.5 UI 与页面

- `assets/wish-ui.js`：心愿区渲染、弹窗、排序、动画、领取、空态；暴露 `SL.WishUI.mount()`。
- `assets/page-import.js`：来源切换、文件读取、预览、提交、成功态。
- `assets/page-index.js`：调用 `WishUI.mount()`，不在页面脚本里重复心愿逻辑。
- `assets/page-log.js`：照片上传/删除/取消清理/保存前等待压缩。
- `assets/page-day.js`：照片条与灯箱。
- `assets/page-settings.js`：备份带照片/心愿；恢复时处理 `pendingImport.photos`；清空时 `Photos.clearAll()`；显示照片/心愿统计。
- `assets/ui.js`：`ACTIVE_OF` 增加 `import: 'settings'`。

---

## 6. 导入解析规则

### 6.1 表头

1. 统一换行、去 BOM。
2. 在前 5 个非空行里找表头：至少匹配 2 个已知列名。
3. 分隔符优先级：Tab → 逗号 → 连续 2 个以上空格。
4. 支持带引号的逗号字段。
5. 表头别名：

| 字段 | 别名 |
| --- | --- |
| 日期 | `日期`、`开始日期`、`运动日期`、`date`、`start date` |
| 类型 | `运动类型`、`类型`、`运动`、`activity type`、`sport` |
| 时长 | `运动时长`、`时长`、`持续时间`、`duration`、`耗时` |
| 开始 | `开始时间`、`开始`、`start time` |
| 结束 | `结束时间`、`结束`、`end time` |
| 热量 | `热量`、`卡路里`、`总消耗热量`、`calories`、`kcal` |
| 平均心率 | `平均心率`、`avg heart rate` |
| 最大心率 | `最大心率`、`最高心率`、`max heart rate` |
| 距离 | `距离`、`总距离`、`distance` |
| 备注 | `备注`、`说明`、`notes` |
| 地点 | `地点`、`位置`、`location` |

### 6.2 值

- 日期：`YYYY-MM-DD`、`YYYY/MM/DD`、`YYYY.MM.DD`、`YYYY年MM月DD日`；`日期` + `开始时间` 分开时合并。
- 时长：`1:05:00`、`45:00`、`45分钟`、`1小时5分`、纯数字（按表头单位判断）。
- 有开始/结束但没时长：取差值。
- 缺日期或缺时长：跳过并给出行号错误。
- 距离：表头带“米”按米，否则按公里；无单位且数值 > 200 视为米。
- 热量、心率去单位后取整。

### 6.3 类型映射

| 来源 | 类型 |
| --- | --- |
| 力量训练 | `strength` |
| 户外跑步 / 室内跑步 / 跑步 | `run` |
| 步行 / 健走 / 徒步 | `hike` |
| 骑行 / 动感单车 | `cycle` |
| 游泳 | `swim` |
| 瑜伽 | `yoga` |
| 跳绳 | `jump` |
| 爬山 / 登山 | `incline` |
| 篮球 / 网球 / 羽毛球 / 拉伸 | 对应类型 |
| 其他 | 页面兜底类型，默认 `strength` |

### 6.4 生成 session

- `durationMin` 至少 1 分钟。
- `performance: 3`，`mood: null`，`demo: false`。
- `detail`：
  - 跑步：`{ distance, avgSpeed }`（km，km/h）。
  - 其他有氧：`distance`（按类型字段）。
  - 力量：不造动作明细。
- 去重键：`type|date|startTime|durationMin|note`，同时和现有记录、批次内记录比较。
- 新记录 id：`im_` + 时间戳 + 序号。
- 备注、地点保留；不把原始行拼进备注。

---

## 7. 文件与加载顺序

### 7.1 新文件

```
import.html
assets/importer.js
assets/page-import.js
assets/wishes.js
assets/wish-ui.js
assets/photos.js
assets/star/wish-candy.png
assets/star/photo-smile.png
assets/star/import-slow.png
```

`最棒的礼物` 不重复入库：已核对 `assets/star/gift.png` 与 `插图素材/星星人记录网页插图素材/最棒的礼物.png` 像素一致（只是 376×512 vs 753×1024 的尺寸差），心愿区直接复用 `gift` key。新增的只有 `星星糖` / `笑一个吧` / `慢一点` 三张，`assets/star/` 由 19 张变为 22 张。

### 7.2 修改文件

```
index.html
assets/page-index.js
assets/store.js
assets/catalog.js
assets/ui.js
assets/app.css
log.html
assets/page-log.js
day.html
assets/page-day.js
settings.html
assets/page-settings.js
page-settings.json
_selftest.html
assets/selftest.js
README.md
HANDOFF.md
specs/tech-stack.md
specs/mission.md
specs/roadmap.md
docs/requirements.md
```

### 7.3 脚本顺序

- 首页：`catalog → store → stats → rules → ui → charts → seed → wishes → wish-ui → page-index`
- 记录页：`catalog → store → ui → photos → page-log`
- 当天页：`catalog → store → stats → rules → ui → photos → page-day`
- 设置页：`catalog → store → ui → photos → page-settings`
- 导入页：`catalog → store → ui → importer → page-import`

### 7.4 插图登记

`assets/ui.js` 的 `ART`（`SL.UI.art()` 真正读的表）和 `assets/catalog.js` 的 `ARTS` 都要新增这 3 个 key：

```js
'wish-candy': 'assets/star/wish-candy.png',   // 星星糖 · 心愿提示
'photo-smile': 'assets/star/photo-smile.png', // 笑一个吧 · 照片上传
'import-slow': 'assets/star/import-slow.png'  // 慢一点 · 数据导入
```

`catalog.js` 的条目同时补 `kind / label / sub`：

```js
'wish-candy': { src: 'assets/star/wish-candy.png', kind: 'ui', label: '星星糖', sub: '心愿提示' },
'photo-smile': { src: 'assets/star/photo-smile.png', kind: 'scene', label: '笑一个吧', sub: '照片' },
'import-slow': { src: 'assets/star/import-slow.png', kind: 'scene', label: '慢一点', sub: '导入' }
```

`最棒的礼物` 用已有 `gift` key，两处都不新增。处理规则：保留透明通道，长边缩到 512px，PNG 优化；不改画风、不裁内容。

---

## 8. 失败与边界

- **华为导出格式变化**：只依赖表头别名；识别失败明确提示，不静默导入 0 条。
- **没有表头**：提示“先带上表头”，不猜列。
- **重复导入**：预览标“已存在”，可导入 0 条时禁用。
- **未知类型**：不丢记录；页面选兜底类型，并提示 `N 条类型已兜底`。
- **缺日期/时长**：跳过并标行号。
- **全角逗号 / 多余空格**：规范化后解析；无法解析的行进错误列表。
- **localStorage 不可用**：仍能解析预览，提交时提示“浏览器不允许本地保存”。
- **照片过大 / quota 满**：拒绝该张，不清空已有照片；提示先删几张。
- **照片格式不支持**：拒绝并提示换 JPG/PNG。
- **心愿目标非法**：表单拦截，store normalize 再兜底。
- **跨周/跨月**：按当前自然周/月重新计算；已领取不重复提醒。
- **连续周**：不按周/月重置，显示当前连续周数。
- **编辑已领取心愿并改目标**：清空 `claimedAt/notifiedAt`，重新进入进行中。
- **完成目标后刷新**：`notifiedAt` 只让庆祝框弹一次；未领取提醒条继续保留。
- **清空全部数据**：先自动导出兜底快照（含照片/心愿），再清主文档和照片库。
- **恢复备份替换模式**：明确提示“替换会清空现有照片”。
- **文件式打开**：`file://` 下核心功能可用；不依赖 fetch 或 ES Module。

---

## 9. 测试与验收

### 9.1 自动测试（E 段）

在 `_selftest.html` / `assets/selftest.js` 增加：

- 导入表头识别：Tab、逗号、带引号字段、BOM。
- 日期格式：`2026-12-08`、`2026/12/8`、`2026年12月8日`。
- 时长格式：`1:05:00`、`45:00`、`45分钟`、`1小时5分`。
- 距离单位：公里/米/无单位大数值。
- 未知类型兜底。
- 重复键识别（现有记录 + 批次内）。
- `Store.addSessions` 单次写入、跳过无效、保留 `photoIds`。
- `Store.normalizeWish` 边界：空标题、超长、非法 metric/period、value 越界。
- `Store.reorderWish` 首尾边界。
- `Store.exportDoc` 含 wishes；旧备份无 wishes 可导入；merge 心愿按 updatedAt 取新。
- `Wishes.progress`：周次数、月分钟、全量、连续周、排除 demo、周起点跟随设置。
- `Photos`：data URL 校验、数量上限、非法照片跳过。
- 现有 181 项测试全部保持通过；新增约 30–40 项。

### 9.2 手动验收

1. 设置页能看到“数据导入”卡，点进去是 `import.html`，导航高亮“设置”。
2. 粘贴 6 行华为样例，2 行重复：预览显示 6 识别 / 4 可导入 / 2 跳过。
3. 导入后看板、日历、运动页、最近记录都出现；刷新仍在。
4. 再导入同一份，全部标“已存在”，按钮禁用。
5. 新建心愿“跑鞋”，目标本周 2 次；记录 1 次进度 1/2，记录第 2 次出现提醒。
6. 领取后刷新显示“已领取”，不再弹庆祝框。
7. 问号弹窗出现“星星糖”，文案与需求一致。
8. 折叠状态点下层卡片露出的底边能展开；上移/下移后刷新顺序保持。
9. 记录页点“笑一个吧”上传 2 张照片；刷新后缩略图还在；当天页能看大图。
10. 导出备份含 `wishes` / `photos`；清空全部后恢复，照片和心愿回来。
11. 390px 宽：心愿卡、导入页、照片网格无横向滚动；问号不挡插画。
12. 1440px 宽：心愿区左右布局不空、不挤；导入页预览表不溢出。
13. `prefers-reduced-motion` 下无浮动动画，但状态和提醒仍可见。
14. 控制台无报错，`file://` 下核心功能可用。

### 9.3 视觉检查

- `check_design` 检查 `index.html`、`settings.html`、`log.html`、`day.html`、`import.html`，尺寸 `1440x900` 和 `390x844`。
- `look_design` 逐屏看整页截图：
  - 心愿区透明层次是否干净，不像白卡套白卡。
  - 堆叠底边是否看得清、点得到。
  - 四张插画是否糊、是否过大压过内容。
  - 导入页表头、按钮、错误提示在手机上的换行。

---

## 10. 实施顺序

1. **插图入库**：新增 3 张（`星星糖` / `笑一个吧` / `慢一点`）缩图、命名、登记 catalog；`最棒的礼物` 复用 `gift`。
2. **Store 扩展**：wishes、photoIds、addSessions、export/parse/merge。
3. **Photos 模块**：压缩、存取、统计、quota 处理。
4. **Importer 模块**：解析、预览、去重、兜底类型。
5. **导入页 + 设置入口**：页面、预览、提交、成功态、备份入口改名。
6. **心愿逻辑 + 首页 UI**：进度、排序、弹窗、动画、领取、空态。
7. **记录/当天照片**：上传、缩略图、灯箱、删除清理。
8. **样式与响应式**：第 32 节、720/640/360 断点、reduced motion。
9. **备份与清空联动**：照片/心愿进出备份，清空前快照。
10. **文档与全量验证**：README/HANDOFF/tech-stack、selftest、check_design、手动流程。

---

## 11. 假设与非目标

- 华为运动健康的导出/复制表格至少包含日期、类型、时长中的大部分列；不保证每次都有距离、心率、备注。
- 用户接受“导出/复制后粘贴”，不要求真正的自动同步。
- 照片最多 4 张/条，压缩后长边 1000px；这是本地存储和备份大小的折中。
- 心愿最多 12 个；排序用按钮，不做拖拽。
- 心愿进度按本机时区和设置里的“一周从哪天开始”计算。
- 不升级 schema；`wishes` 和 `photoIds` 都是加性字段，旧数据自动补默认值。
- 四张插画只做缩放和透明处理，不重新绘制、不改角色设定。
- 不新增云端、不新增第三方运行时、不新增构建步骤。

---

## 12. 变更记录

| 日期 | 版本 | 变更 |
| --- | --- | --- |
| 2026-12-08 | v1.0 | 初版：数据导入、心愿清单、训练照片、4 张插图、数据模型、接口、解析规则、测试与实施顺序 |
| 2026-12-08 | v1.1 | 按用户验收修改：心愿空态去掉重复小图；照片入口移出相框到右下角；数据导入并入数据与备份卡、移除备份导入按钮与“数据在哪里”卡；平板导航去重 |
