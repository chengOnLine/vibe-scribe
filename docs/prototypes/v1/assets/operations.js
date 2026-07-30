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
    const day = $(`[data-date="${date}"]`);
    if (!idea || !day) {
      showToast("该日期暂不在当前 30 天范围内");
      return;
    }

    const title = $("strong", idea)?.textContent || "选题池内容";
    const meta = $("span", idea)?.textContent || "待拆解";
    idea.className = "calendar-content-card";
    idea.dataset.status = "scheduled";
    idea.innerHTML = `<div class="content-card-meta"><span class="content-kind">已排期</span><span>小红书</span></div><h3>${title}</h3><p>${meta} · 下一步拆解结构</p>`;
    day.append(idea);
    setModal(scheduleModal, false);
    showToast(`已安排到 ${date}，可随时调整或取消`);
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
