const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../docs/prototypes/v1");
const calendarPath = path.join(root, "calendar.html");
const reviewPath = path.join(root, "review.html");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function verifyStaticContract() {
  if (!fs.existsSync(calendarPath)) throw new Error("missing page: calendar.html");
  if (!fs.existsSync(reviewPath)) throw new Error("missing page: review.html");

  for (const file of fs.readdirSync(root).filter((name) => name.endsWith(".html"))) {
    const html = fs.readFileSync(path.join(root, file), "utf8");
    if (!html.includes('content="v1.0.0-rc.4"')) throw new Error(`wrong version: ${file}`);
  }

  const calendar = fs.readFileSync(calendarPath, "utf8");
  for (const id of [
    "REQ-CALENDAR-01",
    "REQ-CALENDAR-02",
    "REQ-CALENDAR-03",
    "REQ-CALENDAR-04",
    "REQ-CALENDAR-05",
    "REQ-CALENDAR-06",
  ]) {
    if (!calendar.includes(`data-requirement-id="${id}"`)) throw new Error(`calendar marker missing: ${id}`);
  }

  const review = fs.readFileSync(reviewPath, "utf8");
  for (const id of ["REQ-REVIEW-01", "REQ-REVIEW-02", "REQ-REVIEW-03", "REQ-REVIEW-04", "REQ-REVIEW-05", "REQ-REVIEW-06", "REQ-REVIEW-07"]) {
    if (!review.includes(`data-requirement-id="${id}"`)) throw new Error(`review marker missing: ${id}`);
  }
}

async function verifyCalendarInteractions() {
  const executablePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
  const browser = await chromium.launch({ headless: true, executablePath });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const browserErrors = [];
  page.on("pageerror", (error) => browserErrors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") browserErrors.push(`console: ${message.text()}`);
  });

  try {
    await page.goto(pathToFileURL(calendarPath).href);

    await page.click('[data-calendar-view="month"]');
    assert(await page.locator("#month-view").isVisible(), "calendar interaction failed: month view not visible");
    assert(await page.locator("#week-view").isHidden(), "calendar interaction failed: week view not hidden");

    await page.click('[data-calendar-view="week"]');
    await page.click('[data-time-budget="5"]');
    assert((await page.locator("#fragment-task-title").textContent()).trim() === "核验一个来源", "calendar interaction failed: 5-minute task did not update");
    await page.click('[data-time-budget="30"]');
    assert((await page.locator("#fragment-task-title").textContent()).trim() === "完成卡片并执行发布前检查", "calendar interaction failed: 30-minute task did not update");
    await page.click('[data-time-budget="15"]');
    assert((await page.locator("#fragment-task-title").textContent()).trim() === "完成会议纪要的 6 张图文卡片", "calendar interaction failed: 15-minute task did not update");

    await page.click("[data-reschedule-urgent]");
    assert(await page.locator("#window-warning").evaluate((element) => element.classList.contains("open")), "calendar interaction failed: window warning not open");
    await page.click('[data-window-choice="evergreen"]');
    assert((await page.locator("#urgent-card-title").textContent()).trim() === "长期教程：把会议记录变成行动清单", "calendar interaction failed: evergreen choice did not update card");
    assert(!(await page.locator("#window-warning").evaluate((element) => element.classList.contains("open"))), "calendar interaction failed: window warning did not close");

    await page.click("[data-mark-published]");
    assert(await page.locator("#publish-modal").evaluate((element) => element.classList.contains("open")), "calendar interaction failed: publish modal not open");
    await page.click("#confirm-published");
    assert(await page.locator("#snapshot-reminder").isVisible(), "calendar interaction failed: snapshot reminder not visible");
    assert((await page.locator("#snapshot-reminder").textContent()).includes("24 小时后补数据"), "calendar interaction failed: 24-hour reminder missing");

    await page.click("[data-open-schedule]");
    assert(await page.locator("#schedule-modal").evaluate((element) => element.classList.contains("open")), "calendar interaction failed: schedule modal not open");
    await page.click("#confirm-schedule");
    assert((await page.locator('[data-date="2026-07-31"]').textContent()).includes("我的 AI 工作流踩坑记录"), "calendar interaction failed: scheduled content missing");

    await page.reload();
    await page.click("[data-reschedule-urgent]");
    await page.click('[data-window-choice="cancel"]');
    assert(await page.locator("#idea-pool #urgent-card").count() === 1, "calendar interaction failed: cancel schedule deleted the draft");

    assert(browserErrors.length === 0, `browser errors: ${browserErrors.join(" | ")}`);
  } finally {
    await browser.close();
  }
}

async function verifyReviewInteractions() {
  const executablePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
  const browser = await chromium.launch({ headless: true, executablePath });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const browserErrors = [];
  page.on("pageerror", (error) => browserErrors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") browserErrors.push(`console: ${message.text()}`);
  });

  try {
    await page.goto(pathToFileURL(reviewPath).href);
    await page.click("[data-open-data-entry]");
    assert(await page.locator('[data-entry-panel="screenshot"]').isVisible(), "review interaction failed: default screenshot panel not visible");

    await page.click('[data-entry-method="sync"]');
    assert(await page.locator('[data-entry-panel="sync"]').isVisible(), "review interaction failed: sync failure panel not visible");
    assert((await page.locator('[data-entry-panel="sync"]').textContent()).includes("上次同步失败"), "review interaction failed: sync failure reason missing");
    await page.click('[data-fallback="manual"]');
    assert(await page.locator('[data-entry-panel="manual"]').isVisible(), "review interaction failed: manual fallback not visible");

    await page.fill('[data-manual-metric="views"]', "-1");
    await page.click("#save-snapshot");
    assert(await page.locator("#data-entry-error").isVisible(), "review interaction failed: invalid metric was not rejected");
    await page.fill('[data-manual-metric="views"]', "4000");
    await page.fill('[data-manual-metric="likes"]', "210");
    await page.fill('[data-manual-metric="saves"]', "260");
    await page.fill('[data-manual-metric="comments"]', "41");
    await page.click("#save-snapshot");
    assert((await page.locator("#metric-views").textContent()).trim() === "4,000", "review interaction failed: saved metric did not update");
    assert((await page.locator("#review-data-source").textContent()).includes("手工录入后确认"), "review interaction failed: data source did not update");

    await page.click("[data-open-data-entry]");
    await page.click("#save-snapshot");
    assert(await page.locator("#duplicate-snapshot-modal").evaluate((element) => element.classList.contains("open")), "review interaction failed: duplicate snapshot decision did not open");
    await page.click('[data-duplicate-choice="version"]');
    assert((await page.locator("#snapshot-version-status").textContent()).includes("保留为新版本"), "review interaction failed: duplicate version was not retained");

    await page.click('[data-snapshot="7d"]');
    assert((await page.locator("#metric-views").textContent()).trim() === "12,680", "review interaction failed: 7d metrics did not update");
    assert((await page.locator("#snapshot-range").textContent()).includes("最近 7 天"), "review interaction failed: 7d range copy missing");
    await page.click('[data-analysis-level="topic"]');
    const topicAnalysis = await page.locator("#analysis-panel").textContent();
    assert(topicAnalysis.includes("会议效率"), "review interaction failed: topic analysis missing meeting efficiency");
    assert(topicAnalysis.includes("工具新闻 · 样本不足"), "review interaction failed: sparse topic label missing");

    assert((await page.locator("#apply-review-advice").textContent()).trim() === "确认影响后续推荐", "review feedback failed: initial advice action copy wrong");
    await page.click("#apply-review-advice");
    assert((await page.locator("#review-advice-status").textContent()).includes("已确认 · 可撤销"), "review feedback failed: advice was not confirmed");
    assert(await page.locator("#undo-review-advice").isVisible(), "review feedback failed: undo action missing");
    await page.click("#undo-review-advice");
    assert((await page.locator("#apply-review-advice").textContent()).trim() === "确认影响后续推荐", "review feedback failed: advice did not reset");

    const originalComment = (await page.locator("#source-comment").textContent()).trim();
    await page.click("[data-send-comment-inbox]");
    assert(await page.locator("#comment-inbox-modal").evaluate((element) => element.classList.contains("open")), "review feedback failed: comment confirmation did not open");
    await page.click("#confirm-comment-inbox");
    assert((await page.locator("#comment-inbox-status").textContent()).includes("已进入灵感收件箱"), "review feedback failed: inbox status missing");
    assert((await page.locator("#source-comment").textContent()).trim() === originalComment, "review feedback failed: original comment was removed");
    assert(browserErrors.length === 0, `browser errors: ${browserErrors.join(" | ")}`);
  } finally {
    await browser.close();
  }
}
(async () => {
  verifyStaticContract();
  await verifyCalendarInteractions();
  console.log("PASS rc4 calendar: static contract and interactions");
  await verifyReviewInteractions();
  console.log("PASS rc4 review: static contract and interactions");
  console.log("PASS rc4 calendar and review prototype");
})().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
