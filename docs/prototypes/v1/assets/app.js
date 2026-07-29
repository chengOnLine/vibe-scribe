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
