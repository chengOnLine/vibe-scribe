(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  if (document.body.dataset.prototypePage !== "calendar") return;

  const toast = $("#prototype-toast");
  let toastTimer;

  const showToast = (message) => {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  };

  const setModal = (modal, open) => {
    if (!modal) return;
    modal.classList.toggle("open", open);
    modal.setAttribute("aria-hidden", String(!open));
    document.body.style.overflow = $$(".modal.open").length ? "hidden" : "";
  };

  const closeAllModals = () => {
    $$(".modal.open").forEach((modal) => setModal(modal, false));
    document.body.style.overflow = "";
  };

  $$('[data-calendar-view]').forEach((button) => {
    button.addEventListener("click", () => {
      const view = button.dataset.calendarView;
      $$('[data-calendar-view]').forEach((item) => {
        const selected = item === button;
        item.classList.toggle("active", selected);
        item.setAttribute("aria-pressed", String(selected));
      });
      $("#week-view").hidden = view !== "week";
      $("#month-view").hidden = view !== "month";
      $("#calendar-range").textContent = view === "month" ? "7 月 27 日—8 月 25 日" : "7 月 27 日—8 月 2 日";
    });
  });
  $$("#month-view .month-grid article").forEach((day, index) => {
    const date = new Date(Date.UTC(2026, 6, 27 + index));
    day.dataset.monthDate = date.toISOString().slice(0, 10);
  });

  const timeTasks = {
    5: ["核验一个来源", "预计结果：补齐一条可信证据。"],
    15: ["完成会议纪要的 6 张图文卡片", "预计结果：得到一组可进入发布前检查的卡片。"],
    30: ["完成卡片并执行发布前检查", "预计结果：导出可手动发布的完整发布包。"],
  };

  $$('[data-time-budget]').forEach((button) => {
    button.addEventListener("click", () => {
      const task = timeTasks[button.dataset.timeBudget];
      $$('[data-time-budget]').forEach((item) => item.classList.toggle("active", item === button));
      $("#fragment-task-title").textContent = task[0];
      $("#fragment-task-result").textContent = task[1];
      showToast(`已按 ${button.dataset.timeBudget} 分钟重新安排下一步`);
    });
  });

  const windowWarning = $("#window-warning");
  $$('[data-reschedule-urgent]').forEach((button) => {
    button.addEventListener("click", () => setModal(windowWarning, true));
  });

  const moveUrgentCardToIdeaPool = () => {
    const card = $("#urgent-card");
    const pool = $("#idea-pool .idea-pool-items");
    if (!card || !pool) return;
    card.dataset.status = "idea";
    delete card.dataset.window;
    card.classList.add("returned-idea");
    pool.append(card);
  };

  $$('[data-window-choice]').forEach((button) => {
    button.addEventListener("click", () => {
      const choice = button.dataset.windowChoice;
      const card = $("#urgent-card");
      const title = $("#urgent-card-title");
      const detail = $("#urgent-card-detail");
      const messages = {
        early: "已提前到明天 20:30，仍由你手动发布",
        evergreen: "已转为长期教程，不再受热点窗口限制",
        keep: "已保留原日期，并记录窗口风险",
        cancel: "已取消排期并移回选题池，草稿仍然保留",
      };

      if (choice === "early") {
        card.dataset.status = "scheduled";
        detail.textContent = "图文 · 提前至周三 20:30";
      }
      if (choice === "evergreen") {
        delete card.dataset.window;
        card.dataset.status = "draft";
        title.textContent = "长期教程：把会议记录变成行动清单";
        detail.textContent = "正文 · 不依赖热点时效";
      }
      if (choice === "keep") detail.textContent = "图文 · 保留周二排期，已知窗口风险";
      if (choice === "cancel") moveUrgentCardToIdeaPool();

      setModal(windowWarning, false);
      showToast(messages[choice]);
    });
  });

  const scheduleModal = $("#schedule-modal");
  $$('[data-open-schedule]').forEach((button) => {
    button.addEventListener("click", () => setModal(scheduleModal, true));
  });

  $("#confirm-schedule")?.addEventListener("click", () => {
    const selectedId = $("#schedule-content").value;
    const date = $("#schedule-date").value;
    const idea = $(`[data-idea-id="${selectedId}"]`);
    const weekDay = $(`[data-date="${date}"]`);
    const monthDay = $(`[data-month-date="${date}"]`);
    if (!idea || !monthDay) {
      showToast("该日期暂不在当前 30 天范围内");
      return;
    }

    const title = $("strong", idea)?.textContent || "选题池内容";
    const meta = $("span", idea)?.textContent || "待拆解";
    const monthItem = document.createElement("b");
    monthItem.className = "month-scheduled-item";
    monthItem.textContent = title;
    monthDay.append(monthItem);

    if (weekDay) {
      idea.className = "calendar-content-card";
      idea.dataset.status = "scheduled";
      idea.innerHTML = `<div class="content-card-meta"><span class="content-kind">已排期</span><span>小红书</span></div><h3>${title}</h3><p>${meta} · 下一步拆解结构</p>`;
      weekDay.append(idea);
    } else {
      idea.remove();
    }
    setModal(scheduleModal, false);
    showToast(`已安排到 ${date}，可在月视图查看`);
  });

  const publishModal = $("#publish-modal");
  $("[data-mark-published]")?.addEventListener("click", () => setModal(publishModal, true));

  $("#confirm-published")?.addEventListener("click", () => {
    const card = $("#publish-card");
    if (card) card.dataset.status = "published";
    $("#publish-card-status").textContent = "已发布 · 24 小时快照等待中";
    $("#snapshot-reminder").hidden = false;
    setModal(publishModal, false);
    showToast("已登记发布，24 小时后提醒补数据");
  });

  $$('[data-close-modal]').forEach((button) => {
    button.addEventListener("click", () => setModal(button.closest(".modal"), false));
  });

  $$('[data-modal-overlay]').forEach((modal) => {
    modal.addEventListener("click", (event) => {
      if (event.target === modal) setModal(modal, false);
    });
  });


  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeAllModals();
  });
})();
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  if (document.body.dataset.prototypePage !== "review") return;

  const toast = $("#prototype-toast");
  let toastTimer;
  let activeEntryMethod = "screenshot";
  let savedAtCurrentPoint = false;
  let pendingMetrics = null;

  const showToast = (message) => {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  };

  const setModal = (modal, open) => {
    if (!modal) return;
    modal.classList.toggle("open", open);
    modal.setAttribute("aria-hidden", String(!open));
    document.body.style.overflow = $$(".modal.open").length ? "hidden" : "";
  };

  const closeAllModals = () => {
    $$(".modal.open").forEach((modal) => setModal(modal, false));
    document.body.style.overflow = "";
  };

  const setEntryMethod = (method) => {
    activeEntryMethod = method;
    $$('[data-entry-method]').forEach((button) => button.classList.toggle("active", button.dataset.entryMethod === method));
    $$('[data-entry-panel]').forEach((panel) => { panel.hidden = panel.dataset.entryPanel !== method; });
    $("#save-snapshot").disabled = method === "sync";
    $("#data-entry-error").hidden = true;
  };

  $$('[data-entry-method]').forEach((button) => button.addEventListener("click", () => setEntryMethod(button.dataset.entryMethod)));
  $$('[data-fallback]').forEach((button) => button.addEventListener("click", () => setEntryMethod(button.dataset.fallback)));
  $("[data-open-data-entry]")?.addEventListener("click", () => setModal($("#data-entry-modal"), true));
  $("[data-retry-sync]")?.addEventListener("click", () => {
    $("#sync-retry-status").textContent = "重试失败：登录会话仍已过期。请改用截图或手工填写。";
  });

  const snapshots = {
    "24h": { range: "发布后 24 小时", views: 3268, likes: 186, saves: 241, comments: 32, delta: ["首日分发", "较前一快照 +31", "高于 30 天中位数", "1 项可转为选题"] },
    "72h": { range: "发布后 72 小时", views: 7240, likes: 388, saves: 502, comments: 63, delta: ["较 24h +3,972", "较 24h +202", "较 24h +261", "较 24h +31"] },
    "7d": { range: "最近 7 天 · 5 篇内容", views: 12680, likes: 642, saves: 811, comments: 109, delta: ["较 72h +5,440", "较 72h +254", "较 72h +309", "较 72h +46"] },
    "30d": { range: "最近 30 天 · 18 篇内容", views: 39820, likes: 2084, saves: 2318, comments: 341, delta: ["较 7d +27,140", "较 7d +1,442", "较 7d +1,507", "较 7d +232"] },
  };

  const formatNumber = (value) => new Intl.NumberFormat("zh-CN").format(value);
  const renderMetrics = (metrics) => {
    $("#metric-views").textContent = formatNumber(metrics.views);
    $("#metric-likes").textContent = formatNumber(metrics.likes);
    $("#metric-saves").textContent = formatNumber(metrics.saves);
    $("#metric-comments").textContent = formatNumber(metrics.comments);
    $$(".metric-grid small").forEach((item, index) => { item.textContent = metrics.delta[index]; });
  };

  const readMetrics = () => {
    if (activeEntryMethod === "sync") return null;
    const attribute = activeEntryMethod === "manual" ? "data-manual-metric" : "data-metric";
    const values = {};
    for (const key of ["views", "likes", "saves", "comments"]) {
      const input = $(`[${attribute}="${key}"]`);
      const raw = input?.value.trim() ?? "";
      if (!/^\d+$/.test(raw)) return null;
      values[key] = Number(raw);
    }
    return values;
  };

  const persistSnapshot = (choice = "new") => {
    if (!pendingMetrics) return;
    snapshots["24h"] = { ...snapshots["24h"], ...pendingMetrics };
    renderMetrics(snapshots["24h"]);
    $("#snapshot-range").textContent = snapshots["24h"].range;
    $("#review-data-source").textContent = activeEntryMethod === "manual" ? "手工录入后确认" : "截图识别后确认";
    $$('[data-snapshot]').forEach((button) => button.classList.toggle("active", button.dataset.snapshot === "24h"));
    savedAtCurrentPoint = true;
    if (choice === "overwrite") $("#snapshot-version-status").textContent = "当前快照：已覆盖原版本";
    if (choice === "version") $("#snapshot-version-status").textContent = "当前快照：已保留为新版本 v2（原版本仍可追溯）";
    pendingMetrics = null;
  };

  $("#save-snapshot")?.addEventListener("click", () => {
    const values = readMetrics();
    if (!values) {
      $("#data-entry-error").hidden = false;
      return;
    }
    $("#data-entry-error").hidden = true;
    pendingMetrics = values;
    setModal($("#data-entry-modal"), false);
    if (savedAtCurrentPoint) {
      setModal($("#duplicate-snapshot-modal"), true);
      return;
    }
    persistSnapshot();
    showToast("快照已由你确认并保存");
  });

  $$('[data-duplicate-choice]').forEach((button) => button.addEventListener("click", () => {
    const choice = button.dataset.duplicateChoice;
    persistSnapshot(choice);
    setModal($("#duplicate-snapshot-modal"), false);
    showToast(choice === "overwrite" ? "已覆盖原快照" : "已保留为新版本，原快照未改动");
  }));

  $$('[data-snapshot]').forEach((button) => button.addEventListener("click", () => {
    const key = button.dataset.snapshot;
    $$('[data-snapshot]').forEach((item) => item.classList.toggle("active", item === button));
    renderMetrics(snapshots[key]);
    $("#snapshot-range").textContent = snapshots[key].range;
  }));

  const analyses = {
    content: `<header><span>单篇表现</span><small>同一快照内比较</small></header><article><div><strong>AI 会议纪要：从记录到行动项</strong><span>会议效率 · 7 月 23 日发布</span></div><b>收藏 241</b></article><article><div><strong>Claude 文档整理入门</strong><span>会议效率 · 7 月 26 日发布</span></div><b>收藏 188</b></article><article><div><strong>本周 AI 工具新闻</strong><span>工具新闻 · 仅 1 篇</span></div><b>样本不足</b></article>`,
    topic: `<header><span>主题表现</span><small>按内容主题聚合</small></header><article><div><strong>会议效率</strong><span>4 篇 · 收藏表现稳定</span></div><b>稳定</b></article><article><div><strong>工具新闻 · 样本不足</strong><span>仅 1 篇，暂不输出趋势结论</span></div><b>需补样本</b></article>`,
    strategy: `<header><span>策略表现</span><small>观察结构，不归因</small></header><article><div><strong>清单结构</strong><span>3 篇 · 收藏率高于近 30 天中位数</span></div><b>相关性假设</b></article><article><div><strong>叙述结构</strong><span>2 篇 · 建议保持主题后再对照</span></div><b>待实验</b></article>`,
  };

  $$('[data-analysis-level]').forEach((button) => button.addEventListener("click", () => {
    $$('[data-analysis-level]').forEach((item) => item.classList.toggle("active", item === button));
    $("#analysis-panel").innerHTML = analyses[button.dataset.analysisLevel];
  }));

  $("#apply-review-advice")?.addEventListener("click", () => {
    $("#review-advice").classList.add("confirmed");
    $("#review-advice-status").textContent = "已确认 · 可撤销";
    $("#apply-review-advice").hidden = true;
    $("#undo-review-advice").hidden = false;
    showToast("后续推荐将参考这项实验，不代表因果结论");
  });

  $("#undo-review-advice")?.addEventListener("click", () => {
    $("#review-advice").classList.remove("confirmed");
    $("#review-advice-status").textContent = "未影响推荐";
    $("#apply-review-advice").hidden = false;
    $("#undo-review-advice").hidden = true;
    showToast("已撤销，后续推荐不再应用这项建议");
  });

  $("[data-send-comment-inbox]")?.addEventListener("click", () => setModal($("#comment-inbox-modal"), true));
  $("#confirm-comment-inbox")?.addEventListener("click", () => {
    $("#comment-inbox-status").textContent = "已进入灵感收件箱 · 原评论保留";
    $("[data-send-comment-inbox]").disabled = true;
    setModal($("#comment-inbox-modal"), false);
    showToast("已创建收件箱候选，仍需后续判断需求范围");
  });

  const revealReviewHashTarget = () => {
    const methodByHash = { "#screenshot-entry": "screenshot", "#sync-entry": "sync" };
    const method = methodByHash[location.hash];
    if (!method) return;
    setEntryMethod(method);
    setModal($("#data-entry-modal"), true);
  };
  revealReviewHashTarget();
  window.addEventListener("hashchange", revealReviewHashTarget);

  $$('[data-close-modal]').forEach((button) => button.addEventListener("click", () => setModal(button.closest(".modal"), false)));
  $$('[data-modal-overlay]').forEach((modal) => modal.addEventListener("click", (event) => {
    if (event.target === modal) setModal(modal, false);
  }));
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeAllModals(); });
})();