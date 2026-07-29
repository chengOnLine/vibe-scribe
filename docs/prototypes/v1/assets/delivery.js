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

  function setModal(modal, open) {
    if (!modal) return;
    modal.classList.toggle("open", open);
    modal.setAttribute("aria-hidden", String(!open));
    document.body.style.overflow = open ? "hidden" : "";
  }

  const draftCards = $$(".draft-card");
  const draftSearch = $("#draft-search");

  function updateDrafts() {
    if (!draftCards.length) return;
    const filter = $("[data-draft-filter].active")?.dataset.draftFilter || "all";
    const query = draftSearch?.value.trim().toLowerCase() || "";
    let visibleCount = 0;

    draftCards.forEach((card) => {
      const archived = card.dataset.archived === "true";
      const statuses = (card.dataset.draftStatus || "").split(" ");
      const matchesStatus =
        filter === "recycle" ? archived : !archived && (filter === "all" || statuses.includes(filter));
      const matchesQuery = !query || (card.dataset.search || "").toLowerCase().includes(query);
      const visible = matchesStatus && matchesQuery;

      card.classList.toggle("hidden", !visible);
      card.classList.toggle("recycle-visible", visible && archived);
      visibleCount += Number(visible);

      const archiveButton = $(".archive-draft", card);
      if (archiveButton) {
        archiveButton.textContent = filter === "recycle" && archived ? "恢复" : "•••";
        archiveButton.setAttribute(
          "aria-label",
          filter === "recycle" && archived ? "恢复草稿" : "移入回收站",
        );
      }
    });

    $("#draft-empty")?.classList.toggle("visible", visibleCount === 0);
  }

  $$("[data-draft-filter]").forEach((tab) => {
    tab.addEventListener("click", () => {
      $$("[data-draft-filter]").forEach((item) => item.classList.remove("active"));
      tab.classList.add("active");
      updateDrafts();
    });
  });

  draftSearch?.addEventListener("input", updateDrafts);

  $$(".archive-draft").forEach((button) => {
    button.addEventListener("click", () => {
      const card = button.closest(".draft-card");
      if (!card) return;
      const restoring = card.dataset.archived === "true";
      card.dataset.archived = String(!restoring);
      $("#archive-notice")?.classList.toggle("visible", !restoring);
      updateDrafts();
      showToast(restoring ? "草稿已恢复到原来的状态" : "草稿已进入回收站，可随时恢复");
    });
  });

  const staleModal = $("#stale-modal");
  const staleCard = $(".draft-card.stale");

  const staleAction = $(".open-stale-draft");
  staleAction?.addEventListener("click", () => {
    if (staleCard && !staleCard.classList.contains("stale")) {
      window.location.href = "./editor.html";
      return;
    }
    setModal(staleModal, true);
  });
  $("[data-close-stale]")?.addEventListener("click", () => setModal(staleModal, false));

  $$(".stale-choice").forEach((button) => {
    button.addEventListener("click", () => {
      const choice = button.dataset.choice;
      if (!staleCard) return;

      if (choice === "abandon") {
        staleCard.dataset.archived = "true";
        showToast("原草稿已保留并移入回收站");
      } else {
        const status = $(".draft-platform .mini-pill", staleCard);
        const next = $(".draft-next", staleCard);
        staleCard.classList.remove("stale");
        if (status) {
          status.className = "mini-pill sage";
          status.textContent =
            choice === "evergreen" ? "长期教程" : choice === "update" ? "待更新" : "保留原稿";
        }
        if (next) {
          next.innerHTML =
            choice === "evergreen"
              ? "<strong>下一步</strong>更新大纲，移除过时热点开头。"
              : choice === "update"
                ? "<strong>下一步</strong>重新核验来源和官方能力范围。"
                : "<strong>下一步</strong>继续写作，发布前仍需确认时效风险。";
        }
        if (staleAction) staleAction.textContent = "继续更新大纲";
        showToast(
          choice === "evergreen"
            ? "已转为长期教程，原内容和检查点都已保留"
            : choice === "update"
              ? "已建立重新核验任务"
              : "已保留原稿，并记录时效风险",
        );
      }

      setModal(staleModal, false);
      updateDrafts();
    });
  });

  const slideData = [
    {
      kicker: "会议效率 · 01",
      headline: "会后没人跟进？",
      copy: "我把会议记录交给 AI，得到的不是摘要，而是一张可以直接执行的行动清单。",
      screenshot: false,
    },
    {
      kicker: "先找问题 · 02",
      headline: "问题不在记录",
      copy: "会议纪要写得再完整，如果没有负责人和截止时间，任务还是会停在聊天框里。",
      screenshot: false,
    },
    {
      kicker: "第一步 · 03",
      headline: "先整理责任",
      copy: "让 AI 从原始记录中提取任务、负责人和依赖关系，再由你确认信息是否真实。",
      screenshot: true,
    },
    {
      kicker: "第二步 · 04",
      headline: "补上截止时间",
      copy: "没有明确时间的行动项只是愿望。缺失的信息由 AI 标记，不能凭空补全。",
      screenshot: true,
    },
    {
      kicker: "第三步 · 05",
      headline: "标记执行风险",
      copy: "把无人负责、时间冲突和依赖未确认的任务单独列出，会后只处理真正的阻塞点。",
      screenshot: false,
    },
    {
      kicker: "带走清单 · 06",
      headline: "会后检查单",
      copy: "确认任务、负责人、截止时间和风险，再把清单发给参会者。AI 辅助整理，你负责确认。",
      screenshot: false,
    },
  ];

  const cardCanvas = $("#card-canvas");
  let currentSlide = 0;

  function saveCurrentSlide() {
    const slide = slideData[currentSlide];
    if (!slide || !cardCanvas) return;
    slide.headline = $("#card-headline")?.textContent.trim() || slide.headline;
    slide.copy = $("#card-copy")?.textContent.trim() || slide.copy;
    slide.screenshot = cardCanvas.classList.contains("has-screenshot");
    slide.masked = $("#mask-target")?.classList.contains("masked") || false;
  }

  function renderSlide(index) {
    const slide = slideData[index];
    if (!slide || !cardCanvas) return;
    currentSlide = index;
    $$(".slide-thumb").forEach((item) => item.classList.toggle("active", Number(item.dataset.slide) === index));
    $("#card-kicker").textContent = slide.kicker;
    $("#card-headline").textContent = slide.headline;
    $("#card-copy").textContent = slide.copy;
    $("#card-page-mark").textContent = `${String(index + 1).padStart(2, "0")} / 06`;
    cardCanvas.classList.toggle("has-screenshot", slide.screenshot);
    $("#mask-target")?.classList.toggle("masked", slide.masked || false);
    $("#mask-toggle")?.classList.toggle("active", slide.masked || false);
  }

  $$(".slide-thumb").forEach((button) => {
    button.addEventListener("click", () => {
      saveCurrentSlide();
      renderSlide(Number(button.dataset.slide));
    });
  });

  $$(".theme-swatch").forEach((button) => {
    button.addEventListener("click", () => {
      $$(".theme-swatch").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      cardCanvas?.classList.remove("theme-ink", "theme-sage");
      if (button.dataset.theme !== "paper") {
        cardCanvas?.classList.add(`theme-${button.dataset.theme}`);
      }
      showToast(`已切换到“${button.title}”主题`);
    });
  });

  function toggleSafeArea() {
    const active = !cardCanvas?.classList.contains("show-safe-area");
    cardCanvas?.classList.toggle("show-safe-area", active);
    $("#safe-area-tool")?.classList.toggle("active", active);
    $("#safe-area-toggle")?.classList.toggle("active", active);
  }

  $("#safe-area-tool")?.addEventListener("click", toggleSafeArea);
  $("#safe-area-toggle")?.addEventListener("click", toggleSafeArea);

  const screenshotModal = $("#screenshot-modal");
  $("[data-open-screenshot]")?.addEventListener("click", () => setModal(screenshotModal, true));
  $("[data-close-screenshot]")?.addEventListener("click", () => setModal(screenshotModal, false));
  $("#add-screenshot")?.addEventListener("click", () => {
    cardCanvas?.classList.add("has-screenshot");
    if (slideData[currentSlide]) slideData[currentSlide].screenshot = true;
    const chip = $("#source-chip");
    if (chip) chip.style.display = "";
    setModal(screenshotModal, false);
    showToast("截图已加入当前卡片，建议先处理姓名信息");
  });

  $("#mask-toggle")?.addEventListener("click", (event) => {
    const active = event.currentTarget.classList.toggle("active");
    $("#mask-target")?.classList.toggle("masked", active);
    if (slideData[currentSlide]) slideData[currentSlide].masked = active;
    showToast(active ? "已对检测到的姓名进行打码" : "已取消打码");
  });

  function updatePrivacyCheck() {
    const privacy = $("#privacy-check strong");
    if (!privacy) return;
    const masked = $("#mask-toggle")?.classList.contains("active");
    privacy.textContent = masked ? "✓ 已打码" : "△ 建议打码";
    privacy.style.color = masked ? "var(--sage)" : "var(--amber)";
  }

  const exportModal = $("#export-modal");
  $("[data-open-export]")?.addEventListener("click", () => {
    updatePrivacyCheck();
    setModal(exportModal, true);
  });
  $("[data-close-export]")?.addEventListener("click", () => setModal(exportModal, false));
  if (new URLSearchParams(window.location.search).get("mode") === "check") {
    updatePrivacyCheck();
    setTimeout(() => setModal(exportModal, true), 0);
  }
  $("#download-package")?.addEventListener("click", () => {
    setModal(exportModal, false);
    showToast("发布包已准备：6 张卡片、标题正文、标签与检查报告");
  });

  [staleModal, screenshotModal, exportModal].forEach((modal) => {
    modal?.addEventListener("click", (event) => {
      if (event.target === modal) setModal(modal, false);
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    [staleModal, screenshotModal, exportModal].forEach((modal) => setModal(modal, false));
  });

  updateDrafts();
})();
