(() => {
  const modules = [...document.querySelectorAll("[data-config-module]")];
  const navLinks = [...document.querySelectorAll("[data-config-nav]")];
  const validModules = new Set(modules.map((item) => item.dataset.configModule));
  const toast = document.querySelector("[data-toast]");
  const appShell = document.querySelector(".config-shell");
  let toastTimer;
  let dialogTrigger;

  function notify(message) {
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function showModule(name) {
    const selected = validModules.has(name) ? name : "sources";
    modules.forEach((panel) => panel.classList.toggle("active", panel.dataset.configModule === selected));
    navLinks.forEach((link) => {
      const active = link.dataset.configNav === selected;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    const activePanel = modules.find((panel) => panel.dataset.configModule === selected);
    document.title = `${activePanel.dataset.moduleTitle}｜Vibe Scribe 配置中心`;
  }

  function applyFilters(panel) {
    const query = panel.querySelector("[data-search]")?.value.trim().toLowerCase() || "";
    const status = panel.querySelector("[data-status-filter]")?.value || "all";
    let visible = 0;
    panel.querySelectorAll("[data-record]").forEach((record) => {
      const matchesQuery = record.textContent.toLowerCase().includes(query);
      const matchesStatus = status === "all" || record.dataset.status === status;
      const matches = matchesQuery && matchesStatus;
      record.hidden = !matches;
      if (matches) visible += 1;
    });
    const result = panel.querySelector("[data-result-count]");
    if (result) result.textContent = `${visible} 条结果`;
  }

  function resetGuardedTest(dialog) {
    if (!dialog.querySelector("[data-run-test]")) return;
    dialog.querySelector("[data-test-result]")?.classList.remove("visible");
    const enable = dialog.querySelector("[data-enable]");
    if (enable) enable.disabled = true;
  }

  function openDialog(overlay, trigger) {
    dialogTrigger = trigger;
    resetGuardedTest(overlay);
    overlay.classList.add("open");
    appShell.inert = true;
    const focusTarget = overlay.querySelector("input:not([disabled]), select:not([disabled]), button:not([disabled])");
    focusTarget?.focus();
  }

  function closeDialog(overlay) {
    overlay.classList.remove("open");
    appShell.inert = false;
    dialogTrigger?.focus();
    dialogTrigger = null;
  }

  window.addEventListener("hashchange", () => showModule(location.hash.replace("#", "")));
  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      showModule(link.dataset.configNav);
      if (window.innerWidth < 700) window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
  showModule(location.hash.replace("#", ""));

  document.querySelectorAll("[data-search], [data-status-filter]").forEach((control) => {
    const eventName = control.matches("input") ? "input" : "change";
    control.addEventListener(eventName, () => applyFilters(control.closest(".config-panel")));
  });

  document.querySelectorAll("[data-dialog-open]").forEach((button) => {
    button.addEventListener("click", () => {
      const overlay = document.querySelector(`[data-dialog="${button.dataset.dialogOpen}"]`);
      if (overlay) openDialog(overlay, button);
    });
  });

  document.querySelectorAll("[data-dialog-close]").forEach((button) => {
    button.addEventListener("click", () => closeDialog(button.closest(".overlay")));
  });

  document.querySelectorAll(".overlay").forEach((overlay) => {
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) closeDialog(overlay);
    });
    overlay.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const focusable = [...overlay.querySelectorAll("input:not([disabled]), select:not([disabled]), button:not([disabled])")];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    overlay.querySelectorAll("input, select").forEach((control) => {
      control.addEventListener("input", () => resetGuardedTest(overlay));
      control.addEventListener("change", () => resetGuardedTest(overlay));
    });
  });

  document.querySelectorAll("[data-run-test]").forEach((button) => {
    button.addEventListener("click", () => {
      const dialog = button.closest(".dialog");
      const required = [...dialog.querySelectorAll("[required]")];
      if (required.some((control) => !control.value.trim())) {
        notify("请先填写必填信息");
        required.find((control) => !control.value.trim())?.focus();
        return;
      }
      const result = dialog.querySelector("[data-test-result]");
      const enable = dialog.querySelector("[data-enable]");
      button.disabled = true;
      button.textContent = "测试中…";
      window.setTimeout(() => {
        result.classList.add("visible");
        if (enable) enable.disabled = false;
        button.disabled = false;
        button.textContent = "重新测试";
      }, 450);
    });
  });

  document.querySelectorAll("[data-enable]").forEach((button) => {
    button.addEventListener("click", () => {
      closeDialog(button.closest(".overlay"));
      notify(button.dataset.successMessage || "测试已通过，配置已启用，并写入变更记录");
    });
  });

  document.querySelectorAll("[data-confirm-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const message = button.dataset.confirmAction;
      const overlay = button.closest(".overlay");
      if (overlay) closeDialog(overlay);
      notify(message);
    });
  });

  document.querySelectorAll("[data-safe-retry]").forEach((button) => {
    button.addEventListener("click", () => {
      button.disabled = true;
      button.textContent = "已进入队列";
      notify("已创建新的重试任务；原失败记录保持可追溯");
    });
  });

  document.querySelectorAll("[data-memory-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const row = button.closest("[data-record]");
      const status = row.querySelector(".status");
      const isOff = status.classList.toggle("off");
      row.dataset.status = isOff ? "off" : "normal";
      status.textContent = isOff ? "已停用" : "正常";
      button.textContent = isOff ? "启用" : "停用";
      applyFilters(row.closest(".config-panel"));
      notify(isOff ? "记忆已停用，不再影响新生成" : "记忆已重新启用");
    });
  });

  document.querySelectorAll("[data-ai-suggestion]").forEach((button) => {
    button.addEventListener("click", () => {
      button.textContent = "已确认并创建新版本";
      button.disabled = true;
      notify("AI 建议已由你确认，策略 v3 已创建");
    });
  });

  const deleteConfirm = document.querySelector("[data-delete-confirm]");
  const deletePhrase = document.querySelector("[data-delete-phrase]");
  if (deleteConfirm && deletePhrase) {
    deletePhrase.addEventListener("input", () => {
      deleteConfirm.disabled = deletePhrase.value.trim() !== "永久删除";
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      const overlay = document.querySelector(".overlay.open");
      if (overlay) closeDialog(overlay);
    }
  });
})();
