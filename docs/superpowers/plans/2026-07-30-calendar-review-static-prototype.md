# 内容日历与数据复盘静态原型 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在现有 `v1` 多页面静态原型中新增内容日历和数据复盘，形成“排期—手动发布—数据快照—AI 复盘—确认反馈”的可点击闭环。

**Architecture:** 延续现有无构建、多页面 HTML 架构。新增 `calendar.html`、`review.html` 和一组独立的运营闭环 CSS/JavaScript；复用 `styles.css`、`extended.css` 的导航、按钮、卡片、弹窗和提示反馈。原型数据固定在页面和脚本中，所有操作只更新当前 DOM，不调用网络、平台或模型。

**Tech Stack:** HTML5、CSS3、原生 JavaScript、Playwright + 系统 Chrome（验证）、Git。

---

## 文件结构

- Create: `docs/prototypes/v1/calendar.html` — 周/月日历、内容排期、热点窗口和发布登记。
- Create: `docs/prototypes/v1/review.html` — 数据概览、三级复盘和三种数据录入。
- Create: `docs/prototypes/v1/assets/operations.css` — 日历与复盘专属布局、状态和响应式规则。
- Create: `docs/prototypes/v1/assets/operations.js` — 两页交互状态与弹窗行为。
- Modify: `docs/prototypes/v1/index.html` — 日历与复盘导航入口。
- Modify: `docs/prototypes/v1/inbox.html` — 日历与复盘导航入口。
- Modify: `docs/prototypes/v1/radar.html` — 日历与复盘导航入口。
- Modify: `docs/prototypes/v1/drafts.html` — 日历与复盘导航入口。
- Modify: `docs/prototypes/v1/editor.html` — 快捷导航增加日历入口。
- Modify: `docs/prototypes/v1/acceptance.html` — 新页面入口、13 个需求映射、响应式说明。
- Modify: `docs/superpowers/specs/2026-07-29-hotspot-radar-ai-content-coach-design.md` — 候选版本和当前原型范围。
- Test temporarily: `scripts/verify_static_prototype_rc4.js` — `file://` 浏览器回归；验证完成后删除。

## Task 1: 建立候选版本与静态验收骨架

**Files:**
- Modify: `docs/superpowers/specs/2026-07-29-hotspot-radar-ai-content-coach-design.md:928`
- Modify: `docs/prototypes/v1/acceptance.html:6`
- Test temporarily: `scripts/verify_static_prototype_rc4.js`

- [ ] **Step 1: 写入预期失败的页面存在性检查**

创建临时验证脚本，先只检查两个新页面和候选版本：

```js
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "../docs/prototypes/v1");
for (const file of ["calendar.html", "review.html"]) {
  if (!fs.existsSync(path.join(root, file))) {
    throw new Error(`missing page: ${file}`);
  }
}

for (const file of fs.readdirSync(root).filter((name) => name.endsWith(".html"))) {
  const html = fs.readFileSync(path.join(root, file), "utf8");
  if (!html.includes('content="v1.0.0-rc.4"')) {
    throw new Error(`wrong version: ${file}`);
  }
}
```

- [ ] **Step 2: 运行检查并确认失败**

Run:

```powershell
& 'C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' scripts/verify_static_prototype_rc4.js
```

Expected: FAIL，首先报告 `missing page: calendar.html`。

- [ ] **Step 3: 更新候选版本和验收页入口骨架**

把所有 `docs/prototypes/v1/*.html` 的：

```html
<meta name="prototype-version" content="v1.0.0-rc.3" />
```

改为：

```html
<meta name="prototype-version" content="v1.0.0-rc.4" />
```

把主规格的候选版本改为 `v1.0.0-rc.4`。在 `acceptance.html` 的“本批页面”中加入：

```html
<a class="button button-ghost" href="./calendar.html">内容日历</a>
<a class="button button-ghost" href="./review.html">数据复盘</a>
```

- [ ] **Step 4: 暂不提交页面检查，先验证版本检查只剩页面缺失**

Run:

```powershell
& 'C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' scripts/verify_static_prototype_rc4.js
```

Expected: FAIL，仅报告新页面缺失，不再报告现有页面版本错误。

## Task 2: 内容日历布局与静态数据

**Files:**
- Create: `docs/prototypes/v1/calendar.html`
- Create: `docs/prototypes/v1/assets/operations.css`
- Modify: `scripts/verify_static_prototype_rc4.js`

- [ ] **Step 1: 扩展失败检查，声明日历需求标记**

在临时脚本中加入：

```js
const calendar = fs.readFileSync(path.join(root, "calendar.html"), "utf8");
for (const id of [
  "REQ-CALENDAR-01",
  "REQ-CALENDAR-02",
  "REQ-CALENDAR-03",
  "REQ-CALENDAR-04",
  "REQ-CALENDAR-05",
  "REQ-CALENDAR-06",
]) {
  if (!calendar.includes(`data-requirement-id="${id}"`)) {
    throw new Error(`calendar marker missing: ${id}`);
  }
}
```

Run the script.

Expected: FAIL，因为 `calendar.html` 尚不存在。

- [ ] **Step 2: 创建日历页面的完整信息层级**

`calendar.html` 必须使用现有应用壳和以下稳定选择器：

```html
<body data-prototype-page="calendar">
  <div class="app-shell">
    <aside class="side-nav" aria-label="主导航">
      <a class="brand" href="./index.html"><span class="brand-kicker">VIBE</span><span class="brand-name">Scribe</span></a>
      <nav class="nav-list primary-nav">
        <a class="nav-link" href="./index.html"><span class="nav-dot"></span><span>今日</span></a>
        <a class="nav-link" href="./inbox.html"><span class="nav-dot"></span><span>灵感收件箱</span></a>
        <a class="nav-link" href="./radar.html"><span class="nav-dot"></span><span>热点雷达</span></a>
        <a class="nav-link" href="./drafts.html"><span class="nav-dot"></span><span>草稿箱</span></a>
        <a class="nav-link active" href="./calendar.html" aria-current="page"><span class="nav-dot"></span><span>内容日历</span></a>
        <a class="nav-link" href="./review.html"><span class="nav-dot"></span><span>数据复盘</span></a>
      </nav>
    </aside>
    <main class="app-main">
      <header class="topbar">
        <div class="context-switcher">
          <strong>AI 小白成长</strong><span class="slash">／</span><span class="muted">小红书</span>
        </div>
        <button class="button button-dark" type="button" data-open-schedule>＋ 安排内容</button>
      </header>
      <div class="page operations-page">
        <section class="calendar-heading"><div><span class="eyebrow">30 天冷启动 · 第 2 周</span><h1>把有限时间留给最该推进的内容。</h1></div><div class="date-controls"><button type="button">←</button><strong>7 月 27 日—8 月 2 日</strong><button type="button">→</button></div></section>
        <nav class="view-switch" data-requirement-id="REQ-CALENDAR-01">
          <button class="active" data-calendar-view="week">周</button>
          <button data-calendar-view="month">月</button>
        </nav>
        <section id="week-view" class="calendar-layout">
          <div id="calendar-board" class="week-board">
            <section class="calendar-day" data-date="2026-07-27"><h2>周一 <small>27</small></h2><article class="calendar-content-card" data-status="draft">长期教程 · 正文<br />下一步 15 分钟</article></section>
            <section class="calendar-day" data-date="2026-07-28"><h2>周二 <small>28</small></h2><article class="calendar-content-card" data-window="urgent">快速上升 · 图文<br />窗口剩 2 天</article></section>
            <section class="calendar-day" data-date="2026-07-29"><h2>周三 <small>29</small></h2><article class="calendar-content-card" data-status="ready">待发布 · 发布包已准备</article></section>
            <section class="calendar-day" data-date="2026-07-30"><h2>周四 <small>30</small></h2><article class="calendar-content-card" data-status="published">已发布 · 等待 24h 数据</article></section>
            <section class="calendar-day" data-date="2026-07-31"><h2>周五 <small>31</small></h2><button type="button" data-open-schedule>＋ 从选题池安排</button></section>
            <section class="calendar-day" data-date="2026-08-01"><h2>周六 <small>01</small></h2><p>预留复盘</p></section>
            <section class="calendar-day" data-date="2026-08-02"><h2>周日 <small>02</small></h2><p>休息或补位</p></section>
          </div>
          <aside class="calendar-assistant">
            <h2>本周节奏</h2><p>热点 2 篇 · 长期内容 2 篇</p><p>教程 50% · 清单 25% · 成长记录 25%</p>
            <h3>即将过期</h3><button type="button" data-reschedule-urgent>会议纪要更新 · 剩 2 天</button>
            <h3>我现在有</h3><div><button data-time-budget="5">5 分钟</button><button data-time-budget="15">15 分钟</button><button data-time-budget="30">30 分钟</button></div>
            <strong id="fragment-task-title">核验一个来源</strong>
          </aside>
        </section>
        <section id="month-view" class="month-board" hidden><div class="month-summary"><strong>7 月 27 日—8 月 25 日</strong><span>计划 12 篇 · 已发布 3 篇 · 热点 4 篇</span></div><div class="month-grid" aria-label="30 天内容概览"></div></section>
      </div>
    </main>
  </div>
</body>
```

固定演示内容至少包括：

- 周一：长期教程，正文阶段，15 分钟下一步。
- 周二：快速上升热点，图文阶段，窗口剩 2 天。
- 周三：待发布内容，可下载发布包。
- 周四：已发布内容，等待 24h 数据。
- 周五：空档，可从选题池安排。
- 助理栏：热点 2 篇、长期内容 2 篇、教程/清单/成长记录比例。

页面必须引用：

```html
<link rel="stylesheet" href="./assets/styles.css" />
<link rel="stylesheet" href="./assets/extended.css" />
<link rel="stylesheet" href="./assets/operations.css" />
<script src="./assets/app.js"></script>
<script src="./assets/operations.js"></script>
```

并包含可点击的 `Created By Deerflow` 链接。

- [ ] **Step 3: 编写日历视觉规则**

`operations.css` 至少定义：

```css
.calendar-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 290px;
  gap: 20px;
}

.week-board {
  display: grid;
  grid-template-columns: repeat(7, minmax(130px, 1fr));
  overflow-x: auto;
}

.calendar-content-card[data-window="urgent"] {
  border-left: 3px solid var(--coral);
}

.calendar-content-card[data-status="published"] {
  background: color-mix(in srgb, var(--sage) 10%, var(--panel));
}

.month-board[hidden],
.week-board[hidden] {
  display: none;
}

@media (max-width: 1119px) {
  .calendar-layout { grid-template-columns: 1fr; }
}

@media (max-width: 860px) {
  .week-board {
    display: block;
    overflow: visible;
  }
  .calendar-day { margin-bottom: 12px; }
}
```

保持现有暖白、墨色、珊瑚和鼠尾草配色，不引入新的设计系统。

- [ ] **Step 4: 运行静态检查**

Run:

```powershell
& 'C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' scripts/verify_static_prototype_rc4.js
```

Expected: 日历标记检查通过，下一项因 `review.html` 缺失而失败。

- [ ] **Step 5: 提交日历静态结构**

```powershell
git add docs/prototypes/v1/calendar.html docs/prototypes/v1/assets/operations.css docs/prototypes/v1/acceptance.html docs/prototypes/v1/*.html docs/superpowers/specs/2026-07-29-hotspot-radar-ai-content-coach-design.md
git commit -m "docs: add calendar prototype structure"
```

## Task 3: 内容日历交互与异常状态

**Files:**
- Create: `docs/prototypes/v1/assets/operations.js`
- Modify: `docs/prototypes/v1/calendar.html`
- Modify: `scripts/verify_static_prototype_rc4.js`

- [ ] **Step 1: 写浏览器失败用例**

将 Playwright 引入临时脚本，并声明以下交互：

```js
const { chromium } = require("playwright");

// 打开 calendar.html 后：
// 1. 点击 [data-calendar-view="month"]，#month-view 可见，#week-view 隐藏。
// 2. 点击 [data-time-budget="15"]，#fragment-task-title 变为“完成会议纪要的 6 张图文卡片”。
// 3. 点击 [data-reschedule-urgent]，#window-warning 打开。
// 4. 选择 [data-window-choice="evergreen"]，卡片更新为“长期教程”，弹窗关闭。
// 5. 点击 [data-mark-published]，#publish-modal 打开。
// 6. 点击 #confirm-published，页面出现“24 小时后补数据”的提醒。
```

Run the Playwright script.

Expected: FAIL，首个视图切换断言不成立。

- [ ] **Step 2: 实现日历交互状态**

`operations.js` 使用页面隔离的初始化方式：

```js
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  if (document.body.dataset.prototypePage !== "calendar") return;

  const setModal = (modal, open) => {
    modal.classList.toggle("open", open);
    modal.setAttribute("aria-hidden", String(!open));
    document.body.style.overflow = open ? "hidden" : "";
  };

  $$("[data-calendar-view]").forEach((button) => {
    button.addEventListener("click", () => {
      $$("[data-calendar-view]").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      $("#week-view").hidden = button.dataset.calendarView !== "week";
      $("#month-view").hidden = button.dataset.calendarView !== "month";
    });
  });
})();
```

在同一闭包中实现：

- `timeTasks` 映射：
  - `5` → 核验一个来源。
  - `15` → 完成会议纪要的 6 张图文卡片。
  - `30` → 完成卡片并执行发布前检查。
- `#window-warning` 的提前发布、转长期内容、保留原日期和取消排期。
- `#schedule-modal` 从选题池选择内容和日期。
- `#publish-modal` 明确“不自动发布”，确认后把卡片状态改为已发布，并显示 24h 快照提醒。
- 取消排期只把卡片移入 `#idea-pool`，不得删除对应 DOM。
- `Escape`、遮罩和取消按钮关闭弹窗。

- [ ] **Step 3: 运行交互检查**

Run:

```powershell
$env:NODE_PATH='C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules'
& 'C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' scripts/verify_static_prototype_rc4.js
```

Expected: 日历 6 项交互全部 PASS。

- [ ] **Step 4: 提交日历交互**

```powershell
git add docs/prototypes/v1/calendar.html docs/prototypes/v1/assets/operations.js scripts/verify_static_prototype_rc4.js
git commit -m "docs: add calendar prototype interactions"
```

## Task 4: 数据复盘布局与数据录入

**Files:**
- Create: `docs/prototypes/v1/review.html`
- Modify: `docs/prototypes/v1/assets/operations.css`
- Modify: `docs/prototypes/v1/assets/operations.js`
- Modify: `scripts/verify_static_prototype_rc4.js`

- [ ] **Step 1: 写复盘页面失败检查**

在临时脚本中要求：

```js
const review = fs.readFileSync(path.join(root, "review.html"), "utf8");
for (const id of [
  "REQ-REVIEW-01",
  "REQ-REVIEW-02",
  "REQ-REVIEW-03",
  "REQ-REVIEW-04",
  "REQ-REVIEW-05",
  "REQ-REVIEW-06",
  "REQ-REVIEW-07",
]) {
  if (!review.includes(`data-requirement-id="${id}"`)) {
    throw new Error(`review marker missing: ${id}`);
  }
}
```

Expected: FAIL，因为 `review.html` 尚不存在。

- [ ] **Step 2: 创建复盘页面**

`review.html` 使用以下稳定结构：

```html
<body data-prototype-page="review">
  <div class="app-shell">
    <aside class="side-nav" aria-label="主导航">
      <a class="brand" href="./index.html"><span class="brand-kicker">VIBE</span><span class="brand-name">Scribe</span></a>
      <nav class="nav-list primary-nav">
        <a class="nav-link" href="./index.html"><span class="nav-dot"></span><span>今日</span></a>
        <a class="nav-link" href="./inbox.html"><span class="nav-dot"></span><span>灵感收件箱</span></a>
        <a class="nav-link" href="./radar.html"><span class="nav-dot"></span><span>热点雷达</span></a>
        <a class="nav-link" href="./drafts.html"><span class="nav-dot"></span><span>草稿箱</span></a>
        <a class="nav-link active" href="./calendar.html" aria-current="page"><span class="nav-dot"></span><span>内容日历</span></a>
        <a class="nav-link" href="./review.html"><span class="nav-dot"></span><span>数据复盘</span></a>
      </nav>
    </aside>
    <main class="app-main">
      <header class="topbar">
        <div class="context-switcher">AI 小白成长／小红书</div>
        <button class="button button-dark" type="button" data-open-data-entry>＋ 录入数据</button>
      </header>
      <div class="page operations-page">
        <section class="review-hero" data-requirement-id="REQ-REVIEW-01"><span class="eyebrow">最近 7 天 · 5 篇内容</span><h1>清单型内容更容易被收藏，但样本还不足以证明原因。</h1><p>更新于 7 月 30 日 10:20 · 截图识别后确认</p></section>
        <section class="metric-grid"><article><span>阅读</span><strong id="metric-views">12,680</strong></article><article><span>点赞</span><strong id="metric-likes">642</strong></article><article><span>收藏</span><strong id="metric-saves">811</strong></article><article><span>评论</span><strong id="metric-comments">109</strong></article></section>
        <nav class="summary-tabs" data-requirement-id="REQ-REVIEW-02"><button data-snapshot="24h">24h</button><button data-snapshot="72h">72h</button><button class="active" data-snapshot="7d">7d</button><button data-snapshot="30d">30d</button></nav>
        <nav class="summary-tabs" data-requirement-id="REQ-REVIEW-03"><button class="active" data-analysis-level="content">单篇</button><button data-analysis-level="topic">主题</button><button data-analysis-level="strategy">策略</button></nav>
        <section id="analysis-panel"><article>AI 会议纪要 · 收藏 241 · 7 天</article><article>Claude 文档整理 · 收藏 188 · 7 天</article></section>
        <aside class="review-insight" data-requirement-id="REQ-REVIEW-06"><h2>下一轮只测试一个变量</h2><p><strong>现象：</strong>清单型内容收藏率更高。</p><p><strong>证据：</strong>3 篇清单对比 2 篇非清单。</p><p><strong>可能解释：</strong>步骤更方便保存，仍需更多样本。</p><p><strong>实验：</strong>下周保持主题不变，只调整内容结构。</p></aside>
      </div>
    </main>
  </div>
</body>
```

固定演示数据必须明确：

- 5 篇已发布内容，观察区间为最近 7 天。
- 收藏率高于账号近 30 天中位数，但样本仍不足以证明因果。
- “会议效率”主题表现稳定，“工具新闻”只有 1 篇，标记样本不足。
- 数据更新时间和录入方式可见。

- [ ] **Step 3: 创建三种数据入口弹窗**

`#data-entry-modal` 包含：

```html
<nav class="entry-methods">
  <button class="active" data-entry-method="screenshot">截图识别（推荐）</button>
  <button data-entry-method="sync">半自动同步</button>
  <button data-entry-method="manual">手工录入</button>
</nav>
<section data-entry-panel="screenshot" data-requirement-id="REQ-REVIEW-04">
  <div class="screenshot-preview">小红书数据截图演示</div>
  <label>阅读 <input data-metric="views" value="3268" /></label>
  <label>点赞 <input data-metric="likes" value="186" /></label>
  <label>收藏 <input data-metric="saves" value="241" /></label>
  <label>评论 <input data-metric="comments" value="32" /></label>
  <p>“评论”置信度较低，请确认。</p>
</section>
<section data-entry-panel="sync" data-requirement-id="REQ-REVIEW-05" hidden>
  <p>上次同步失败：本地登录会话已过期。</p>
  <button data-fallback="screenshot">改用截图</button>
  <button data-fallback="manual">手工填写</button>
</section>
<section data-entry-panel="manual" hidden>
  <label>阅读 <input data-manual-metric="views" inputmode="numeric" value="0" /></label>
  <label>点赞 <input data-manual-metric="likes" inputmode="numeric" value="0" /></label>
  <label>收藏 <input data-manual-metric="saves" inputmode="numeric" value="0" /></label>
  <label>评论 <input data-manual-metric="comments" inputmode="numeric" value="0" /></label>
</section>
```

保存按钮必须写明“确认并保存快照”，不得出现“自动同步后直接保存”。

- [ ] **Step 4: 实现录入和层级切换**

在 `operations.js` 添加 `review` 页面闭包，完成：

- 数据录入弹窗打开、关闭。
- 截图/同步/手工三种方式切换。
- 同步失败按钮切换到对应降级面板。
- 截图识别字段可编辑。
- 保存前检查四个字段都是非负整数。
- 保存后更新指标卡和“数据来源：截图识别后确认”。
- 同一时间点再次保存时打开 `#duplicate-snapshot-modal`，提供覆盖或保留版本。
- 24h/72h/7d/30d 快照切换更新指标。
- 单篇/主题/策略切换更新 `#analysis-panel`。

- [ ] **Step 5: 运行复盘交互检查**

Playwright 至少断言：

```js
// 默认截图识别面板可见。
// 进入同步面板后显示失败状态。
// 点击“改用手工填写”后手工面板可见。
// 修改阅读为 4000 并保存后，阅读指标卡显示 4,000。
// 切到 7d 快照后，指标和区间文案改变。
// 切到主题层级后，出现“会议效率”与“工具新闻 · 样本不足”。
```

Expected: 全部 PASS，控制台无错误。

- [ ] **Step 6: 提交复盘结构和录入交互**

```powershell
git add docs/prototypes/v1/review.html docs/prototypes/v1/assets/operations.css docs/prototypes/v1/assets/operations.js scripts/verify_static_prototype_rc4.js
git commit -m "docs: add data review prototype"
```

## Task 5: AI 复盘反馈闭环

**Files:**
- Modify: `docs/prototypes/v1/review.html`
- Modify: `docs/prototypes/v1/assets/operations.js`
- Modify: `scripts/verify_static_prototype_rc4.js`

- [ ] **Step 1: 写确认式反馈失败用例**

Playwright 声明：

```js
// 点击 #apply-review-advice 前，按钮文字为“确认影响后续推荐”。
// 点击后，建议卡显示“已确认 · 可撤销”，并出现撤销按钮。
// 点击撤销后恢复未确认状态。
// 点击 [data-send-comment-inbox] 打开评论确认弹窗。
// 点击 #confirm-comment-inbox 后显示“已进入灵感收件箱”，原评论仍保留。
```

Expected: FAIL，因为按钮尚未绑定。

- [ ] **Step 2: 实现建议确认与撤销**

页面建议固定为：

```html
<article id="review-advice" data-requirement-id="REQ-REVIEW-07">
  <h2>下一轮只测试一个变量</h2>
  <dl>
    <dt>现象</dt><dd>清单型内容收藏率高于近 30 天中位数。</dd>
    <dt>证据</dt><dd>最近 7 天 3 篇清单内容，对比 2 篇非清单内容。</dd>
    <dt>可能解释</dt><dd>读者更愿意保存可直接执行的步骤；样本仍然较少。</dd>
    <dt>建议实验</dt><dd>下周保持主题不变，只把其中两篇改成清单结构。</dd>
  </dl>
  <button id="apply-review-advice">确认影响后续推荐</button>
</article>
```

JavaScript 只改变原型状态：

```js
$("#apply-review-advice")?.addEventListener("click", () => {
  $("#review-advice").classList.add("confirmed");
  $("#review-advice-status").textContent = "已确认 · 可撤销";
  $("#undo-review-advice").hidden = false;
});
```

撤销必须恢复原始状态。评论转收件箱必须经过确认弹窗，不删除评论。

- [ ] **Step 3: 运行反馈闭环检查**

Run the Playwright script.

Expected: 确认、撤销和评论转入收件箱全部 PASS。

- [ ] **Step 4: 提交反馈闭环**

```powershell
git add docs/prototypes/v1/review.html docs/prototypes/v1/assets/operations.js scripts/verify_static_prototype_rc4.js
git commit -m "docs: connect review feedback loop"
```

## Task 6: 全站导航、需求映射与规格范围

**Files:**
- Modify: `docs/prototypes/v1/index.html`
- Modify: `docs/prototypes/v1/inbox.html`
- Modify: `docs/prototypes/v1/radar.html`
- Modify: `docs/prototypes/v1/drafts.html`
- Modify: `docs/prototypes/v1/editor.html`
- Modify: `docs/prototypes/v1/calendar.html`
- Modify: `docs/prototypes/v1/review.html`
- Modify: `docs/prototypes/v1/acceptance.html`
- Modify: `docs/superpowers/specs/2026-07-29-hotspot-radar-ai-content-coach-design.md`
- Modify: `scripts/verify_static_prototype_rc4.js`

- [ ] **Step 1: 写导航和需求映射检查**

临时脚本扫描：

```js
const htmlFiles = fs.readdirSync(root).filter((name) => name.endsWith(".html"));
const allHtml = htmlFiles.map((file) => fs.readFileSync(path.join(root, file), "utf8")).join("\n");
const markers = [...allHtml.matchAll(/data-requirement-id="([^"]+)"/g)].map((match) => match[1]);
const acceptance = fs.readFileSync(path.join(root, "acceptance.html"), "utf8");

for (const marker of new Set(markers)) {
  if (!acceptance.includes(`<td class="req-id">${marker}</td>`)) {
    throw new Error(`unmapped requirement: ${marker}`);
  }
}
```

另检查所有本地 `href/src` 目标存在，以及所有普通侧栏页面都包含 `calendar.html` 与 `review.html`。

Expected: FAIL，报告新需求尚未映射或导航仍为 `data-coming`。

- [ ] **Step 2: 更新所有导航**

将普通侧栏中的占位链接替换为：

```html
<a class="nav-link" href="./calendar.html"><span class="nav-dot"></span><span>内容日历</span></a>
<a class="nav-link" href="./review.html"><span class="nav-dot"></span><span>数据复盘</span></a>
```

当前页面增加 `active` 和 `aria-current="page"`。编辑器快捷导航的“历”链接改为 `./calendar.html`。

- [ ] **Step 3: 在验收页加入 13 个需求**

为 `REQ-CALENDAR-01` 至 `REQ-CALENDAR-06`、`REQ-REVIEW-01` 至 `REQ-REVIEW-07` 分别添加一行，使用设计规格中的通过条件，并链接到对应页面的具体区域。

更新响应式说明：

- 桌面：日历主区+助理栏；复盘概览+分析+建议。
- 平板：核心操作可达，次要说明折叠。
- 手机：逐日列表和指标卡，无页面级横向溢出。

- [ ] **Step 4: 更新主规格当前范围**

在第 25.5 节加入：

```markdown
- 内容日历、周/月切换、热点窗口、碎片任务和发布登记。
- 数据快照、三种录入方式、三级复盘和确认式反馈。
```

把后续批次说明改为只剩配置中心。

- [ ] **Step 5: 运行映射和链接检查**

Run:

```powershell
& 'C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' scripts/verify_static_prototype_rc4.js
```

Expected: 所有需求映射、本地链接和版本检查 PASS。

- [ ] **Step 6: 提交全站契约更新**

```powershell
git add docs/prototypes/v1 docs/superpowers/specs/2026-07-29-hotspot-radar-ai-content-coach-design.md scripts/verify_static_prototype_rc4.js
git commit -m "docs: integrate operations prototype navigation"
```

## Task 7: 三档响应式与完整流程验证

**Files:**
- Modify: `docs/prototypes/v1/assets/operations.css`
- Modify: `scripts/verify_static_prototype_rc4.js`

- [ ] **Step 1: 加入三档浏览器断言**

对 `calendar.html` 和 `review.html` 使用 1440×1000、768×900、390×844，断言：

```js
const dimensions = await page.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  clientWidth: document.documentElement.clientWidth,
}));
if (dimensions.scrollWidth > dimensions.clientWidth + 1) {
  throw new Error(`horizontal overflow: ${dimensions.scrollWidth}/${dimensions.clientWidth}`);
}
```

并断言：

- 1440px 日历助理栏可见。
- 768px 排期按钮和录入数据按钮可达。
- 390px 周视图是逐日列表，复盘指标卡单列或双列。
- 所有交互弹窗不超出视口。
- 浏览器控制台与 `pageerror` 均为空。

- [ ] **Step 2: 运行测试并记录失败**

Run:

```powershell
$env:NODE_PATH='C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules'
& 'C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' scripts/verify_static_prototype_rc4.js
```

Expected: 若存在断点或弹窗问题，脚本明确报告页面和宽度；不得跳过失败。

- [ ] **Step 3: 修复最小响应式规则**

只修改 `operations.css` 中对应断点，不改变已确认桌面信息层级。确保：

```css
@media (max-width: 860px) {
  .operations-page { padding-inline: 16px; }
  .metric-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .review-layout { grid-template-columns: 1fr; }
  .modal-card { max-height: calc(100vh - 32px); overflow-y: auto; }
}

@media (max-width: 430px) {
  .metric-grid { grid-template-columns: 1fr; }
}
```

- [ ] **Step 4: 完整回归**

Run:

```powershell
& 'C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' --check docs/prototypes/v1/assets/app.js
& 'C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' --check docs/prototypes/v1/assets/extended.js
& 'C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' --check docs/prototypes/v1/assets/delivery.js
& 'C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' --check docs/prototypes/v1/assets/operations.js
$env:NODE_PATH='C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules'
& 'C:\Users\城\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' scripts/verify_static_prototype_rc4.js
git diff --check
```

Expected:

```text
PASS rc4 static prototype: calendar, data entry, review feedback, 390/768/1440
```

- [ ] **Step 5: 删除临时脚本并提交最终修正**

验证脚本依赖本机 Codex Playwright 运行时，不作为产品或原型契约提交。确认绝对路径位于工作区后删除：

```powershell
$target = (Resolve-Path 'scripts/verify_static_prototype_rc4.js').Path
$root = (Resolve-Path '.').Path
if (-not $target.StartsWith($root + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw 'Refusing to remove outside workspace'
}
Remove-Item -LiteralPath $target
git add docs/prototypes/v1
git commit -m "docs: finalize responsive operations prototype"
```

## Task 8: 独立审查与交付

**Files:**
- Review: `docs/prototypes/v1/calendar.html`
- Review: `docs/prototypes/v1/review.html`
- Review: `docs/prototypes/v1/assets/operations.css`
- Review: `docs/prototypes/v1/assets/operations.js`
- Review: `docs/prototypes/v1/acceptance.html`

- [ ] **Step 1: 请求独立审查**

审查范围从计划执行前基线到当前 `HEAD`，重点检查：

- 13 个需求是否都有可操作的原型和验收映射。
- 是否存在自动发布、未经确认的数据保存或确定性因果结论。
- 取消排期是否保留草稿。
- 数据同步失败是否能降级。
- 关键控件在 390px 和 768px 是否可达。

Expected: 审查报告给出 Critical、Important、Minor 和 Ready 结论。

- [ ] **Step 2: 修复所有 Critical 和 Important**

每个修复都必须重新运行 Task 7 的完整回归。不得以“只是原型”为由忽略数据覆盖、操作死路或移动端不可达问题。

- [ ] **Step 3: 最终状态检查**

Run:

```powershell
git status --short
git log -5 --oneline
```

Expected: 工作树干净，最近提交完整覆盖日历、复盘、导航和响应式收口。

- [ ] **Step 4: 交付审阅入口**

最终回复提供以下本地链接：

- `docs/prototypes/v1/calendar.html`
- `docs/prototypes/v1/review.html`
- `docs/prototypes/v1/acceptance.html`
- `docs/prototypes/v1/index.html`

说明候选版本为 `v1.0.0-rc.4`，列出浏览器验证结果和提交哈希，并请用户按静态 HTML 原型进行确认。

