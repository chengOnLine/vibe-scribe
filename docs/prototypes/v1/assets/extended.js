(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const toast = $("#prototype-toast");
  let toastTimer;

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function setOpen(element, open) {
    if (!element) return;
    element.classList.toggle("open", open);
    element.setAttribute("aria-hidden", String(!open));
  }

  function updateInboxEmpty() {
    const visible = $$(".inbox-item").filter(
      (item) => !item.classList.contains("archived") && !item.classList.contains("filtered-out"),
    );
    $("#inbox-empty")?.classList.toggle("visible", visible.length === 0);
  }

  $$(".summary-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      $$(".summary-tab").forEach((item) => item.classList.remove("active"));
      tab.classList.add("active");
      const filter = tab.dataset.inboxFilter;
      $$(".inbox-item").forEach((item) => {
        const matches = filter === "all" || item.dataset.inboxStatus === filter;
        item.classList.toggle("filtered-out", !matches);
      });
      updateInboxEmpty();
    });
  });

  $$(".confirm-classification").forEach((button) => {
    button.addEventListener("click", () => {
      const item = button.closest(".inbox-item");
      if (!item) return;
      item.classList.add("classified");
      item.dataset.inboxStatus = "classified";
      const activeFilter = $(".summary-tab.active")?.dataset.inboxFilter;
      if (activeFilter && activeFilter !== "all" && activeFilter !== "classified") {
        item.classList.add("filtered-out");
      }
      const pending = $("#pending-count");
      if (pending) pending.textContent = String(Math.max(0, Number(pending.textContent) - 1));
      updateInboxEmpty();
      showToast("已确认 AI 归类；原始内容仍然保留");
    });
  });

  $$(".convert-topic").forEach((button) => {
    button.addEventListener("click", () => {
      window.location.href = button.dataset.target || "./radar.html";
    });
  });

  $$(".archive-inbox").forEach((button) => {
    button.addEventListener("click", () => {
      const item = button.closest(".inbox-item");
      if (!item) return;
      item.classList.add("archived");
      updateInboxEmpty();
      showToast("已归档；不会删除原始记录，可在归档中恢复");
    });
  });

  const radarFilters = { origin: "all", stage: "all", source: "all", search: "" };

  function updateRadarList() {
    const cards = $$(".radar-card");
    cards.forEach((card) => {
      const originMatch = radarFilters.origin === "all" || card.dataset.origin === radarFilters.origin;
      const stageMatch = radarFilters.stage === "all" || card.dataset.stage === radarFilters.stage;
      const sourceMatch =
        radarFilters.source === "all" ||
        (card.dataset.source || "").split(/\s+/).includes(radarFilters.source);
      const searchMatch =
        !radarFilters.search ||
        (card.dataset.search || "").toLowerCase().includes(radarFilters.search);
      const dismissed = card.dataset.dismissed === "true";
      card.classList.toggle("hidden", !(originMatch && stageMatch && sourceMatch && searchMatch) || dismissed);
    });
    const hasVisible = cards.some((card) => !card.classList.contains("hidden"));
    $("#radar-empty")?.classList.toggle("visible", !hasVisible);
  }

  $$(".filter-row").forEach((row) => {
    $$(".filter-chip", row).forEach((chip) => {
      chip.addEventListener("click", () => {
        $$(".filter-chip", row).forEach((item) => item.classList.remove("active"));
        chip.classList.add("active");
        radarFilters[row.dataset.filterGroup] = chip.dataset.filterValue;
        updateRadarList();
      });
    });
  });

  $("#radar-search")?.addEventListener("input", (event) => {
    radarFilters.search = event.target.value.trim().toLowerCase();
    updateRadarList();
  });

  $$(".dismiss-radar").forEach((button) => {
    button.addEventListener("click", () => {
      const card = button.closest(".radar-card");
      if (!card) return;
      card.dataset.dismissed = "true";
      updateRadarList();
      showToast("已降低类似选题的推荐权重，可在反馈记录中恢复");
    });
  });

  $$(".save-later").forEach((button) => {
    button.addEventListener("click", () => {
      button.textContent = "已保存";
      button.disabled = true;
      showToast("已保存到稍后或内容日历，不会立即开始创作");
    });
  });

  const detailData = {
    "Claude 新增文档整理能力": {
      summary: "当前判断：正在快速上升，仍有约 2 天创作窗口。",
      stage: 1,
      events: [
        ["官方公告发布", "今天 09:10 · 一手来源"],
        ["更新日志补充能力边界", "今天 09:42 · 已交叉核验"],
        ["小红书相关讨论开始增长", "今天 11:20 · 18 条公开样本"],
      ],
      gap: "多数内容只罗列功能，没有解释负责人、截止时间和风险如何从会议记录中提取。该判断基于 18 条公开样本，不能代表全平台。",
      sources: [
        ["官方产品公告", "一手来源 · 已核验"],
        ["官方更新日志", "一手来源 · 已核验"],
        ["小红书公开内容样本", "只用于需求信号，不作为产品事实"],
      ],
      risk: "尚未提供个人真实体验；创作时必须采访确认或改为客观教程。",
    },
    "Notion AI 表格自动填充更新": {
      summary: "当前判断：刚出现，建议继续观察约 6 小时再决定是否追踪。",
      stage: 0,
      events: [
        ["开发者社区出现更新讨论", "今天 10:05 · 早期信号"],
        ["官方帮助页确认功能范围", "今天 10:48 · 一手来源"],
        ["中文需求样本仍然较少", "今天 12:10 · 继续观察"],
      ],
      gap: "现有讨论偏向功能本身，较少展示如何处理重复填表任务。中文样本量不足，当前结论仅为候选。",
      sources: [
        ["官方帮助文档", "一手来源 · 已核验"],
        ["开发者社区讨论", "早期增长信号"],
        ["中文公开内容样本", "样本不足 · 不作平台结论"],
      ],
      risk: "需求信号仍不足；可以保存观察，但不应包装成已经形成平台热点。",
    },
    "提示词如何稳定保留 Word 与表格格式": {
      summary: "当前判断：长期需求，没有紧急追热点窗口，适合进入内容日历。",
      stage: 4,
      events: [
        ["首条评论提出格式问题", "4 天前 · 用户问题"],
        ["相似问题累计到 5 条", "昨天 · 重复需求"],
        ["灵感收件箱完成归类", "今天 08:30 · 长期需求"],
      ],
      gap: "用户需要的是 Word、表格和编号三个具体场景，而不是一套泛化的万能提示词。",
      sources: [
        ["已发布内容评论", "5 条相似真实问题"],
        ["灵感收件箱记录", "用户确认归类"],
        ["历史内容表现", "格式类内容收藏率较高"],
      ],
      risk: "不要承诺任何提示词能百分之百保留格式；应明确模型、文件类型和版本条件。",
    },
  };

  function renderRadarDetail(title) {
    const data = detailData[title] || detailData["Claude 新增文档整理能力"];
    $("#radar-detail-title").textContent = title;
    $("#radar-detail-summary").textContent = data.summary;
    $("#radar-detail-gap").textContent = data.gap;
    $("#radar-detail-risk").textContent = data.risk;
    data.events.forEach(([event, time], index) => {
      $("#detail-event-" + (index + 1)).textContent = event;
      $("#detail-time-" + (index + 1)).textContent = time;
    });
    const lifecycle = $("#radar-detail-lifecycle");
    $$("span", lifecycle).forEach((segment, index) => {
      segment.className = index < data.stage ? "done" : index === data.stage ? "current" : "";
    });
    lifecycle.setAttribute("aria-label", "当前生命周期阶段索引 " + (data.stage + 1));
    const sourceList = $("#radar-detail-sources");
    sourceList.replaceChildren(
      ...data.sources.map(([name, note]) => {
        const item = document.createElement("li");
        item.append(document.createTextNode(name));
        const small = document.createElement("small");
        small.textContent = note;
        item.append(small);
        return item;
      }),
    );
  }

  const radarDrawer = $("#radar-detail-drawer");
  const radarScrim = $("#radar-drawer-scrim");

  function toggleRadarDrawer(open) {
    setOpen(radarDrawer, open);
    setOpen(radarScrim, open);
    document.body.style.overflow = open ? "hidden" : "";
  }

  $$(".open-radar-detail").forEach((button) => {
    button.addEventListener("click", () => {
      const title = button.dataset.title || "Claude 新增文档整理能力";
      renderRadarDetail(title);
      toggleRadarDrawer(true);
    });
  });

  $$("[data-close-radar-detail]").forEach((button) => {
    button.addEventListener("click", () => toggleRadarDrawer(false));
  });

  const scanModal = $("#scan-modal");
  $$("[data-open-scan]").forEach((button) => {
    button.addEventListener("click", () => {
      setOpen(scanModal, true);
      document.body.style.overflow = "hidden";
    });
  });

  $$("[data-close-scan]").forEach((button) => {
    button.addEventListener("click", () => {
      setOpen(scanModal, false);
      document.body.style.overflow = "";
    });
  });

  $("#start-scan")?.addEventListener("click", () => {
    const progress = $("#scan-progress");
    const copy = $("#scan-copy");
    const button = $("#start-scan");
    if (!progress || !copy || !button) return;
    progress.className = "scan-progress running";
    copy.textContent = "正在读取当前可见的公开结果；遇到验证会立即停止。";
    button.disabled = true;
    button.textContent = "扫描中";
    setTimeout(() => {
      progress.className = "scan-progress done";
      copy.textContent = "扫描完成：发现 2 个新增信号，未触发验证或访问限制。";
      button.textContent = "完成";
      showToast("扫描完成，新增信号已进入雷达候选");
    }, 900);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    toggleRadarDrawer(false);
    setOpen(scanModal, false);
    document.body.style.overflow = "";
  });
})();
