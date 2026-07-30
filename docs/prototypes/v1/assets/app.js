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

  $$("[data-coming]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      showToast(`${link.dataset.coming}将在下一批原型中补充`);
    });
  });

  $$("[data-toast]").forEach((button) => {
    button.addEventListener("click", () => showToast(button.dataset.toast));
  });

  const drawer = $("#recommendation-drawer");
  const drawerScrim = $("#drawer-scrim");

  function toggleDrawer(open) {
    setOpen(drawer, open);
    setOpen(drawerScrim, open);
    document.body.style.overflow = open ? "hidden" : "";
  }

  $$("[data-open-drawer]").forEach((button) => {
    button.addEventListener("click", () => toggleDrawer(true));
  });
  $$("[data-close-drawer]").forEach((button) => {
    button.addEventListener("click", () => toggleDrawer(false));
  });

  const todayCandidates = [
    {
      origin: "热点驱动 · 热点雷达", stage: "快速上升", title: "Claude 新增文档整理能力",
      subtitle: "普通职场人，如何把混乱会议记录整理成可执行清单", score: 86, match: 94,
      window: "预计窗口 2 天", sources: "3 个可信来源",
      advice: "避开功能介绍，聚焦‘会后没人跟进’的真实痛点。",
      summary: "它正在上升、与你的‘会议效率’内容支柱匹配，并且现有内容很少解释如何从摘要走到执行。",
      breakdown: [["热度与增长", 88, 22], ["账号匹配", 94, 24], ["用户价值", 90, 18], ["竞争机会", 70, 7], ["时效窗口", 80, 8], ["证据可信", 70, 7]],
      sourceItems: [["官方产品公告", "一手来源 · 24 分钟前核验"], ["官方更新日志", "一手来源 · 与公告内容一致"], ["小红书相关公开内容样本", "需求信号 · 18 条 · 仅用于平台适配判断"]],
    },
    {
      origin: "个人灵感 · 灵感收件箱", stage: "适合今天完成", title: "我用 AI 整理一周零碎工作的方法",
      subtitle: "从语音、截图和临时想法出发，建立一个真正能坚持的整理流程", score: 82, match: 97,
      window: "常青 · 本周可发", sources: "个人经历 + 2 份资料",
      advice: "先补充你真实使用过的步骤，再让 AI 帮你整理成清单。",
      summary: "该选题来自你的灵感收件箱，账号匹配很高且不依赖短期热点，适合在碎片时间内逐步完成。",
      breakdown: [["个人真实性", 90, 18], ["账号匹配", 97, 25], ["用户价值", 88, 18], ["可创作性", 86, 13], ["证据完整", 64, 8]],
      sourceItems: [["个人灵感原始记录", "用户确认 · 保留原始语境"], ["个人经历待补充", "创作前需由用户确认真实步骤"], ["两份方法资料", "辅助证据 · 不替代个人体验"]],
    },
    {
      origin: "常青选题 · 内容策略", stage: "长期需求", title: "AI 办公工具到底该怎么选",
      subtitle: "小白先看任务类型，不要从模型参数和工具数量开始", score: 79, match: 91,
      window: "常青 · 无紧迫窗口", sources: "策略库 + 历史复盘",
      advice: "用‘写作、整理、搜索、自动化’四类任务帮助读者做选择。",
      summary: "当前没有更高可信的新热点时，系统用内容策略和历史复盘推荐常青选题，并明确标识它不是热点。",
      breakdown: [["长期需求", 82, 16], ["账号匹配", 91, 23], ["用户价值", 86, 17], ["可创作性", 82, 12], ["历史表现", 78, 11]],
      sourceItems: [["当前内容策略", "AI 办公效率 · 小白受众"], ["历史内容复盘", "同类教程表现中上"], ["常青问题库", "长期需求 · 非实时热点"]],
    },
  ];
  let todayCandidateIndex = 0;

  function renderTodayCandidate(candidate) {
    const setText = (selector, value) => {
      const element = $(selector);
      if (element) element.textContent = value;
    };
    setText("#lead-origin", candidate.origin);
    setText("#lead-stage", candidate.stage);
    setText("#lead-title", candidate.title);
    setText("#lead-subtitle", candidate.subtitle);
    setText("#lead-score", String(candidate.score));
    setText("#lead-match", `账号匹配 ${candidate.match}`);
    setText("#lead-window", candidate.window);
    setText("#lead-sources", candidate.sources);
    setText("#lead-advice", candidate.advice);
    setText("#drawer-title", `为什么推荐“${candidate.title}”？`);
    setText("#drawer-summary", candidate.summary);
    const scoreList = $("#drawer-score-list");
    if (scoreList) {
      scoreList.innerHTML = candidate.breakdown
        .map(([label, width, points]) => `<div class="score-item"><span>${label}</span><span class="score-bar"><span style="width: ${width}%"></span></span><strong>${points}</strong></div>`)
        .join("");
    }
    const sourceList = $("#drawer-sources");
    if (sourceList) {
      sourceList.innerHTML = candidate.sourceItems
        .map(([label, detail]) => `<li>${label}<small>${detail}</small></li>`)
        .join("");
    }
    const orbit = $("#lead-score-orbit");
    if (orbit) {
      orbit.style.setProperty("--score", `${candidate.score}%`);
      orbit.setAttribute("aria-label", `值得创作指数 ${candidate.score} 分`);
    }
  }

  $("#switch-lead")?.addEventListener("click", () => {
    todayCandidateIndex = (todayCandidateIndex + 1) % todayCandidates.length;
    renderTodayCandidate(todayCandidates[todayCandidateIndex]);
    showToast(`已切换：${todayCandidates[todayCandidateIndex].origin}`);
  });

  const captureModal = $("#capture-modal");
  $$("[data-open-capture]").forEach((button) => {
    button.addEventListener("click", () => {
      setOpen(captureModal, true);
      document.body.style.overflow = "hidden";
      setTimeout(() => $("#capture-input")?.focus(), 0);
    });
  });
  $$("[data-close-capture]").forEach((button) => {
    button.addEventListener("click", () => {
      setOpen(captureModal, false);
      document.body.style.overflow = "";
    });
  });
  $("#save-capture")?.addEventListener("click", () => {
    const input = $("#capture-input");
    if (!input?.value.trim()) {
      showToast("先写下一句话、链接或想法");
      input?.focus();
      return;
    }
    input.value = "";
    setOpen(captureModal, false);
    document.body.style.overflow = "";
    showToast("已保存到灵感收件箱，等待你确认 AI 归类");
  });

  const taskTitle = $("#time-task-title");
  const taskDescription = $("#time-task-description");
  const timeTasks = {
    "5": ["确认一个创作角度", "只需选择推荐角度，系统会在后台准备证据包。"],
    "15": ["完成当前图文卡片", "继续“AI 会议纪要”草稿，完成卡片排版与检查。"],
    "30": ["完成一篇笔记并导出", "从推荐选题开始，完成正文、图文和发布检查。"],
  };

  $$(".time-option").forEach((button) => {
    button.addEventListener("click", () => {
      $$(".time-option").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      const task = timeTasks[button.dataset.minutes];
      if (taskTitle && taskDescription && task) {
        taskTitle.textContent = task[0];
        taskDescription.textContent = task[1];
      }
      showToast(`已按 ${button.dataset.minutes} 分钟重新安排下一步`);
    });
  });

  $$(".step").forEach((step) => {
    step.addEventListener("click", () => {
      const current = Number(step.dataset.step);
      $$(".step").forEach((item) => {
        const index = Number(item.dataset.step);
        item.classList.toggle("active", index === current);
        item.classList.toggle("done", index < current);
        const marker = $(".step-index", item);
        if (marker) marker.textContent = index < current ? "✓" : String(index);
      });
      showToast(`已切换到“${step.dataset.label}”步骤（静态原型示意）`);
    });
  });

  const editableParagraph = $("#editable-paragraph");
  $$(".rewrite-action").forEach((button) => {
    button.addEventListener("click", () => {
      if (!editableParagraph) return;
      const mode = button.dataset.mode;
      const replacements = {
        rewrite:
          "我把原始会议记录交给 Claude，再要求它按任务、负责人、截止时间和风险重新整理。最后得到的是一张能直接跟进的行动表。",
        shorten:
          "我让 Claude 按任务、负责人、截止时间和风险整理会议记录，直接生成可跟进的行动表。",
        casual:
          "我把会议记录丢给 Claude，让它把谁负责、什么时候做完、有什么风险都列清楚，结果比普通摘要实用得多。",
        lock:
          editableParagraph.textContent,
      };
      if (mode !== "lock") editableParagraph.textContent = replacements[mode];
      editableParagraph.classList.toggle("locked", mode === "lock");
      showToast(mode === "lock" ? "事实已锁定，后续改写不会更改" : "已应用局部改写");
    });
  });

  $("#apply-advice")?.addEventListener("click", () => {
    const target = $("#opening-paragraph");
    if (target) {
      target.textContent =
        "会议结束后，最容易被遗漏的不是记录，而是“谁在什么时候完成什么”。一旦这三件事没有写清楚，会议纪要很快就会失去作用。";
    }
    $("#expression-advice")?.remove();
    showToast("已应用编辑建议，可从版本记录中恢复");
  });

  $("#ignore-advice")?.addEventListener("click", () => {
    $("#expression-advice")?.remove();
    showToast("已忽略本条建议，不会自动修改正文");
  });

  $("#confirm-memory")?.addEventListener("click", () => {
    const card = $("#memory-prompt");
    if (card) {
      card.innerHTML =
        "<h3>已记住</h3><p>以后避免使用“狠狠提升效率”这类夸张表述。</p>";
      card.classList.add("confirmed");
    }
    showToast("偏好已写入创作者记忆，可随时删除");
  });

  $("#once-memory")?.addEventListener("click", () => {
    $("#memory-prompt")?.remove();
    showToast("仅本次采用，不写入创作者记忆");
  });

  const experienceModal = $("#experience-modal");
  $("#answer-experience")?.addEventListener("click", () => {
    setOpen(experienceModal, true);
    document.body.style.overflow = "hidden";
  });
  $$("[data-close-experience]").forEach((button) => {
    button.addEventListener("click", () => {
      setOpen(experienceModal, false);
      document.body.style.overflow = "";
    });
  });
  $$("[data-experience-choice]").forEach((button) => {
    button.addEventListener("click", () => {
      const used = button.dataset.experienceChoice === "used";
      const status = $("#experience-status");
      if (status) {
        status.className = `evidence-status ${used ? "" : "amber"}`.trim();
        status.textContent = used ? "已确认真实使用" : "将改为客观表述";
      }
      $("#truth-warning")?.remove();
      setOpen(experienceModal, false);
      document.body.style.overflow = "";
      showToast(used ? "已记录真实经历" : "正文将避免第一人称亲测表述");
    });
  });

  $$(".mobile-pane-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      $$(".mobile-pane-tab").forEach((item) => item.classList.remove("active"));
      tab.classList.add("active");
      $$(".editor-pane").forEach((pane) => pane.classList.remove("mobile-active"));
      $(`#${tab.dataset.pane}`)?.classList.add("mobile-active");
    });
  });

  $$(".state-button").forEach((button) => {
    button.addEventListener("click", () => {
      $$(".state-button").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      showToast(`验收状态切换为：${button.textContent.trim()}`);
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    toggleDrawer(false);
    setOpen(captureModal, false);
    setOpen(experienceModal, false);
    document.body.style.overflow = "";
  });
})();
