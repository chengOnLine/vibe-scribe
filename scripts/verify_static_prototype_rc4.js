const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../docs/prototypes/v1");
const calendarPath = path.join(root, "calendar.html");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function verifyStaticContract() {
  if (!fs.existsSync(calendarPath)) throw new Error("missing page: calendar.html");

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

(async () => {
  verifyStaticContract();
  await verifyCalendarInteractions();
  console.log("PASS rc4 calendar: static contract and interactions");
  if (fs.existsSync(path.join(root, "review.html"))) {
    console.log("INFO review.html detected; review checks belong to Task 4+");
  }
  console.log("PASS rc4 calendar prototype");
})().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
