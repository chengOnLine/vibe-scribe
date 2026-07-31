(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const page = document.body.dataset.prototypePage;
  const toast = $('#prototype-toast');
  let toastTimer;

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
  }

  function setOpen(element, open) {
    if (!element) return;
    element.classList.toggle('open', open);
    element.setAttribute('aria-hidden', String(!open));
  }

  function setText(selector, value, root = document) {
    const element = $(selector, root);
    if (element) element.textContent = value;
  }

  const todayCandidates = [
    {
      origin: '热点驱动 · 热点雷达',
      stage: '快速上升',
      title: 'Claude 新增文档整理能力',
      subtitle: '普通职场人，如何把混乱会议记录整理成可执行清单',
      score: 86,
      match: 94,
      window: '预计窗口 2 天',
      sources: '3 个可信来源',
      advice: '避开功能介绍，聚焦“会后没人跟进”的真实痛点。',
      summary: '它正在上升、与你的“会议效率”内容支柱匹配，并且现有内容很少解释如何从摘要走到执行。',
      breakdown: [
        ['热度与增长', 88, 22],
        ['账号匹配', 94, 24],
        ['用户价值', 90, 18],
        ['竞争机会', 70, 7],
        ['时效窗口', 80, 8],
        ['证据可信', 70, 7],
      ],
      sourceItems: [
        ['官方产品公告', '一手来源 · 24 分钟前核验'],
        ['官方更新日志', '一手来源 · 与公告内容一致'],
        ['小红书相关公开内容样本', '需求信号 · 18 条 · 仅用于平台适配判断'],
      ],
    },
    {
      origin: '个人灵感 · 灵感收件箱',
      stage: '适合今天完成',
      title: '我用 AI 整理一周零碎工作的方法',
      subtitle: '从语音、截图和临时想法出发，建立一个真正能坚持的整理流程',
      score: 82,
      match: 97,
      window: '常青 · 本周可发',
      sources: '个人经历 + 2 份资料',
      advice: '先补充你真实使用过的步骤，再让 AI 帮你整理成清单。',
      summary: '该选题来自你的灵感收件箱，账号匹配很高且不依赖短期热点，适合在碎片时间内逐步完成。',
      breakdown: [
        ['个人真实性', 90, 18],
        ['账号匹配', 97, 25],
        ['用户价值', 88, 18],
        ['可创作性', 86, 13],
        ['证据完整', 64, 8],
      ],
      sourceItems: [
        ['个人灵感原始记录', '用户确认 · 保留原始语境'],
        ['个人经历待补充', '创作前需由用户确认真实步骤'],
        ['两份方法资料', '辅助证据 · 不替代个人体验'],
      ],
    },
    {
      origin: '常青选题 · 内容策略',
      stage: '长期需求',
      title: 'AI 办公工具到底该怎么选',
      subtitle: '小白先看任务类型，不要从模型参数和工具数量开始',
      score: 79,
      match: 91,
      window: '常青 · 无紧迫窗口',
      sources: '策略库 + 历史复盘',
      advice: '用“写作、整理、搜索、自动化”四类任务帮助读者做选择。',
      summary: '当前没有更高可信的新热点时，系统用内容策略和历史复盘推荐常青选题，并明确标识它不是热点。',
      breakdown: [
        ['长期需求', 82, 16],
        ['账号匹配', 91, 23],
        ['用户价值', 86, 17],
        ['可创作性', 82, 12],
        ['历史表现', 78, 11],
      ],
      sourceItems: [
        ['当前内容策略', 'AI 办公效率 · 小白受众'],
        ['历史内容复盘', '同类教程表现中上'],
        ['常青问题库', '长期需求 · 非实时热点'],
      ],
    },
  ];

  const CREATIVE_KEY = 'vibescribe.creative-workbench.v2';
  const CREATIVE_STAGES = [
    { id: 'angle', label: '角度' },
    { id: 'interview', label: '采访' },
    { id: 'outline', label: '大纲' },
    { id: 'body', label: '正文' },
    { id: 'visual', label: '图文' },
    { id: 'check', label: '检查' },
    { id: 'export', label: '导出' },
  ];
  const CREATIVE_DEFAULTS = {
    currentIndex: 0,
    maxVisitedIndex: 0,
    selectedAngle: 0,
    fields: {
      angleNote: '先写成教程，再回到真实经历。',
      interviewQ1: '会后总是忘了负责人和截止时间。',
      interviewQ2: '我确实用过 AI 整理会议记录，但具体字段还在整理。',
      interviewQ3: '不要写成“万能提升效率”，也不要夸大亲测结果。',
      outline1: '先说为什么会议纪要会失效',
      outline2: '再讲 AI 如何整理成行动项',
      outline3: '最后给出 3 个检查动作',
      outline4: '补上真实经历和边界说明',
      bodyLead: '这次我把原始会议记录交给 Claude，让它按“任务、负责人、截止时间、风险”四个字段重新整理。输出不是摘要，而是一张可以直接跟进的行动表。',
      check1: true,
      check2: true,
      check3: false,
      check4: true,
      check5: false,
    },
    updatedAt: null,
  };

  function cloneDefaults() {
    return JSON.parse(JSON.stringify(CREATIVE_DEFAULTS));
  }

  function loadCreativeDraft() {
    try {
      const raw = localStorage.getItem(CREATIVE_KEY);
      if (!raw) return cloneDefaults();
      const parsed = JSON.parse(raw);
      return {
        ...cloneDefaults(),
        ...parsed,
        fields: { ...cloneDefaults().fields, ...(parsed.fields || {}) },
      };
    } catch {
      return cloneDefaults();
    }
  }

  let creativeDraft = loadCreativeDraft();

  function saveCreativeDraft(statusMessage) {
    creativeDraft.updatedAt = new Date().toISOString();
    localStorage.setItem(CREATIVE_KEY, JSON.stringify(creativeDraft));
    if (statusMessage) showToast(statusMessage);
    refreshCreativeUI();
  }

  function stageIndex(stageId) {
    return CREATIVE_STAGES.findIndex((stage) => stage.id === stageId);
  }

  function stageLabel(stageId) {
    return CREATIVE_STAGES.find((stage) => stage.id === stageId)?.label || stageId;
  }

  function currentStageId() {
    return CREATIVE_STAGES[creativeDraft.currentIndex]?.id || 'angle';
  }

  function currentNextStageId() {
    return CREATIVE_STAGES[Math.min(creativeDraft.currentIndex + 1, CREATIVE_STAGES.length - 1)]?.id || 'export';
  }

  function stageStatus(index) {
    if (index < creativeDraft.currentIndex) return 'done';
    if (index === creativeDraft.currentIndex) return 'active';
    if (index <= creativeDraft.maxVisitedIndex) return 'affected';
    return 'locked';
  }

  function draftSummaryLine() {
    const current = stageLabel(currentStageId());
    const next = stageLabel(currentNextStageId());
    return `继续${current} · 下一步 ${next}`;
  }

  function updateTopSummary() {
    if (page !== 'editor') return;
    setText('#stage-label', `阶段 ${creativeDraft.currentIndex + 1} / 7 · ${stageLabel(currentStageId())}`);
    setText('#stage-summary-current', `当前：${stageLabel(currentStageId())}`);
    setText('#stage-summary-confirmed', `已确认 ${creativeDraft.currentIndex} / 7`);
    setText('#stage-summary-save', creativeDraft.updatedAt ? `已自动保存 · ${new Date(creativeDraft.updatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}` : '已自动保存到草稿');
  }

  function applyCreativeFieldsToDOM() {
    if (page !== 'editor') return;
    const root = $('#document-pane');
    if (!root) return;

    $$('[data-autosave-field]', root).forEach((field) => {
      const key = field.dataset.autosaveField;
      const value = creativeDraft.fields[key];
      if (field.type === 'checkbox') {
        field.checked = Boolean(value);
      } else if (field.isContentEditable) {
        field.textContent = value || '';
      } else {
        field.value = value ?? '';
      }
    });

    $$('.angle-card', root).forEach((card) => {
      card.classList.toggle('active', Number(card.dataset.angleIndex) === creativeDraft.selectedAngle);
    });

    $$('.stage-panel', root).forEach((panel) => {
      panel.hidden = panel.dataset.stage !== currentStageId();
      panel.classList.toggle('active', panel.dataset.stage === currentStageId());
    });

    $$('.step', document).forEach((step) => {
      const index = Number(step.dataset.step) - 1;
      const status = stageStatus(index);
      step.classList.toggle('done', status === 'done');
      step.classList.toggle('active', status === 'active');
      step.classList.toggle('affected', status === 'affected');
      const marker = $('.step-index', step);
      if (!marker) return;
      if (status === 'done') marker.textContent = '✓';
      else if (status === 'affected') marker.textContent = '!';
      else marker.textContent = String(index + 1);
    });

    const footer = $('.editor-footer small');
    if (footer) {
      footer.textContent = `✓ 已保存 · 当前停在${stageLabel(currentStageId())}`;
    }

    const nextButton = $('[data-testid="next-step"]');
    if (nextButton) {
      nextButton.textContent = currentStageId() === 'export' ? '已到导出' : `确认${stageLabel(currentStageId())}`;
      nextButton.setAttribute('href', currentStageId() === 'export' ? './cards.html' : './cards.html');
    }
  }

  function updateTodaySummary() {
    if (page !== 'today') return;
    const lead = $('[data-testid="continue-draft"]');
    if (lead) {
      const title = $('h2', lead);
      const copy = $('p', lead);
      const button = $('a', lead);
      if (title) title.textContent = 'AI 会议纪要：从记录到行动项';
      if (copy) copy.textContent = draftSummaryLine() + ' · 预计 15 分钟';
      if (button) button.textContent = creativeDraft.currentIndex >= 6 ? '查看发布包' : '继续';
      if (button) button.setAttribute('href', './editor.html');
    }

    const taskTitle = $('#time-task-title');
    const taskDescription = $('#time-task-description');
    if (taskTitle && taskDescription) {
      const tasks = {
        angle: ['确认一个创作角度', '先把主切口定住，再进入采访。'],
        interview: ['补齐采访回答', '把真实经历和不能写的边界补足。'],
        outline: ['确认内容大纲', '让结构和证据先稳定下来。'],
        body: ['完成正文草稿', '继续正文编辑并保留事实边界。'],
        visual: ['完成图文卡片', '继续生成卡片并准备检查。'],
        check: ['处理检查项', '清掉阻断项后再进入导出。'],
        export: ['生成发布包', '复制发布说明，等待手动发布。'],
      };
      const current = tasks[currentStageId()] || tasks.angle;
      taskTitle.textContent = current[0];
      taskDescription.textContent = current[1];
    }
  }

  function updateDraftsSummary() {
    if (page !== 'drafts') return;
    const firstCard = $('[data-draft-status="continue recent"]');
    if (firstCard) {
      const title = $('h2', firstCard);
      const summary = $('.draft-summary', firstCard);
      const next = $('.draft-next', firstCard);
      const footer = $('.draft-footer small', firstCard);
      const stage = $('.draft-stage', firstCard);
      if (title) title.textContent = 'AI 会议纪要：从记录到行动项';
      if (summary) summary.textContent = `当前停在${stageLabel(currentStageId())}，已确认到${stageLabel(CREATIVE_STAGES[Math.max(0, creativeDraft.currentIndex - 1)]?.id || 'angle')}。`;
      if (next) next.innerHTML = `<strong>下一步</strong>${draftSummaryLine()}。`;
      if (footer) footer.textContent = creativeDraft.updatedAt ? `刚刚编辑 · ${new Date(creativeDraft.updatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}` : footer.textContent;
      if (stage) {
        const dots = $$('span', stage);
        dots.forEach((dot, index) => {
          dot.className = index < creativeDraft.currentIndex ? 'done' : index === creativeDraft.currentIndex ? 'current' : '';
        });
      }
    }
  }

  function refreshCreativeUI() {
    updateTopSummary();
    applyCreativeFieldsToDOM();
    updateTodaySummary();
    updateDraftsSummary();
  }

  function setCreativeStage(index) {
    if (index < 0 || index >= CREATIVE_STAGES.length) return;
    if (index > creativeDraft.currentIndex) {
      showToast('请先确认当前步骤');
      return;
    }
    creativeDraft.currentIndex = index;
    creativeDraft.maxVisitedIndex = Math.max(creativeDraft.maxVisitedIndex, index);
    saveCreativeDraft();
  }

  function confirmCurrentStage() {
    const stageId = currentStageId();
    if (stageId === 'check') {
      const required = ['check1', 'check2', 'check4'];
      const blocked = required.some((key) => !creativeDraft.fields[key]);
      if (blocked) {
        showToast('还有阻断项，不能进入导出');
        return;
      }
    }
    if (stageId === 'export') {
      showToast('发布包已生成');
      return;
    }
    creativeDraft.currentIndex = Math.min(creativeDraft.currentIndex + 1, CREATIVE_STAGES.length - 1);
    creativeDraft.maxVisitedIndex = Math.max(creativeDraft.maxVisitedIndex, creativeDraft.currentIndex);
    saveCreativeDraft(`已确认${stageLabel(stageId)}，进入${stageLabel(currentStageId())}`);
  }

  function copyExportPackage() {
    const exportText = [
      '标题：会后没人跟进？我用 AI 把会议记录变成了行动清单',
      '正文：1 篇正文 · 3 个检查动作 · 6 张卡片',
      '说明：复制到小红书草稿后再手动发布',
    ].join('\n');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(exportText).then(() => showToast('已复制发布包')).catch(() => showToast('复制失败，已保留内容'));
    } else {
      showToast('浏览器不支持复制，已保留发布包');
    }
  }

  function bindCreativeEvents() {
    if (page !== 'editor') return;

    $$('[data-angle-card]').forEach((card) => {
      card.addEventListener('click', () => {
        creativeDraft.selectedAngle = Number(card.dataset.angleIndex || 0);
        saveCreativeDraft('已切换角度');
      });
    });

    $$('[data-autosave-field]').forEach((field) => {
      const handler = () => {
        const key = field.dataset.autosaveField;
        if (field.type === 'checkbox') {
          creativeDraft.fields[key] = field.checked;
        } else if (field.isContentEditable) {
          creativeDraft.fields[key] = field.textContent.trim();
        } else {
          creativeDraft.fields[key] = field.value;
        }
        saveCreativeDraft();
      };
      field.addEventListener('input', handler);
      field.addEventListener('change', handler);
    });

    $$('[data-stage-confirm]').forEach((button) => {
      button.addEventListener('click', confirmCurrentStage);
    });

    $$('[data-stage-back]').forEach((button) => {
      button.addEventListener('click', () => {
        const target = stageIndex(button.dataset.stageBack);
        if (target >= 0) setCreativeStage(target);
      });
    });

    $$('[data-stage-regenerate]').forEach((button) => {
      button.addEventListener('click', () => {
        creativeDraft.fields.angleNote = '角度已重新生成，先确认最有价值的切口。';
        creativeDraft.selectedAngle = (creativeDraft.selectedAngle + 1) % 3;
        saveCreativeDraft('已重新生成角度');
      });
    });

    $$('[data-stage-skip]').forEach((button) => {
      button.addEventListener('click', () => {
        showToast('已保留待补证据');
      });
    });

    $$('[data-copy-export]').forEach((button) => {
      button.addEventListener('click', copyExportPackage);
    });

    $$('.step').forEach((step) => {
      step.addEventListener('click', () => {
        const target = Number(step.dataset.step) - 1;
        setCreativeStage(target);
      });
    });
  }

  function initTodayPage() {
    const drawer = $('#recommendation-drawer');
    const drawerScrim = $('#drawer-scrim');

    function toggleDrawer(open) {
      setOpen(drawer, open);
      setOpen(drawerScrim, open);
      document.body.style.overflow = open ? 'hidden' : '';
    }

    $$('[data-open-drawer]').forEach((button) => {
      button.addEventListener('click', () => toggleDrawer(true));
    });
    $$('[data-close-drawer]').forEach((button) => {
      button.addEventListener('click', () => toggleDrawer(false));
    });

    let todayCandidateIndex = 0;
    function renderTodayCandidate(candidate) {
      setText('#lead-origin', candidate.origin);
      setText('#lead-stage', candidate.stage);
      setText('#lead-title', candidate.title);
      setText('#lead-subtitle', candidate.subtitle);
      setText('#lead-score', String(candidate.score));
      setText('#lead-match', `账号匹配 ${candidate.match}`);
      setText('#lead-window', candidate.window);
      setText('#lead-sources', candidate.sources);
      setText('#lead-advice', candidate.advice);
      setText('#drawer-title', `为什么推荐“${candidate.title}”？`);
      setText('#drawer-summary', candidate.summary);
      const scoreList = $('#drawer-score-list');
      if (scoreList) {
        scoreList.innerHTML = candidate.breakdown
          .map(([label, width, points]) => `<div class="score-item"><span>${label}</span><span class="score-bar"><span style="width: ${width}%"></span></span><strong>${points}</strong></div>`)
          .join('');
      }
      const sourceList = $('#drawer-sources');
      if (sourceList) {
        sourceList.innerHTML = candidate.sourceItems
          .map(([label, detail]) => `<li>${label}<small>${detail}</small></li>`)
          .join('');
      }
      const orbit = $('#lead-score-orbit');
      if (orbit) {
        orbit.style.setProperty('--score', `${candidate.score}%`);
        orbit.setAttribute('aria-label', `值得创作指数 ${candidate.score} 分`);
      }
    }

    renderTodayCandidate(todayCandidates[todayCandidateIndex]);

    $('#switch-lead')?.addEventListener('click', () => {
      todayCandidateIndex = (todayCandidateIndex + 1) % todayCandidates.length;
      renderTodayCandidate(todayCandidates[todayCandidateIndex]);
      showToast(`已切换：${todayCandidates[todayCandidateIndex].origin}`);
    });

    const captureModal = $('#capture-modal');
    $$('[data-open-capture]').forEach((button) => {
      button.addEventListener('click', () => {
        setOpen(captureModal, true);
        document.body.style.overflow = 'hidden';
        setTimeout(() => $('#capture-input')?.focus(), 0);
      });
    });
    $$('[data-close-capture]').forEach((button) => {
      button.addEventListener('click', () => {
        setOpen(captureModal, false);
        document.body.style.overflow = '';
      });
    });
    $('#save-capture')?.addEventListener('click', () => {
      const input = $('#capture-input');
      if (!input?.value.trim()) {
        showToast('先写下一句话、链接或想法');
        input?.focus();
        return;
      }
      input.value = '';
      setOpen(captureModal, false);
      document.body.style.overflow = '';
      showToast('已保存到灵感收件箱，等待你确认 AI 归类');
    });

    const timeTasks = {
      '5': ['确认一个创作角度', '只需选择推荐角度，系统会在后台准备证据包。'],
      '15': ['完成当前图文卡片', '继续“AI 会议纪要”草稿，完成卡片排版与检查。'],
      '30': ['完成一篇笔记并导出', '从推荐选题开始，完成正文、图文和发布检查。'],
    };

    $$('.time-option').forEach((button) => {
      button.addEventListener('click', () => {
        $$('.time-option').forEach((item) => item.classList.remove('active'));
        button.classList.add('active');
        const task = timeTasks[button.dataset.minutes];
        if (task) {
          setText('#time-task-title', task[0]);
          setText('#time-task-description', task[1]);
        }
        showToast(`已按 ${button.dataset.minutes} 分钟重新安排下一步`);
      });
    });

    updateTodaySummary();
  }

  function initDraftsPage() {
    const search = $('#draft-search');
    const grid = $('#draft-grid');
    const tabs = $$('.summary-tab');
    const archiveNotice = $('#archive-notice');

    function applyFilter(filter) {
      tabs.forEach((tab) => tab.classList.toggle('active', tab.dataset.draftFilter === filter));
      if (!grid) return;
      const cards = $$('.draft-card', grid);
      cards.forEach((card) => {
        const status = card.dataset.draftStatus || '';
        const visible = filter === 'all' || status.includes(filter) || (filter === 'recent' && status.includes('recent'));
        card.hidden = !visible;
      });
      const hasVisible = cards.some((card) => !card.hidden);
      const empty = $('#draft-empty');
      if (empty) empty.hidden = hasVisible;
    }

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => applyFilter(tab.dataset.draftFilter || 'all'));
    });

    search?.addEventListener('input', () => {
      const keyword = search.value.trim().toLowerCase();
      if (!grid) return;
      const cards = $$('.draft-card', grid);
      cards.forEach((card) => {
        const haystack = (card.dataset.search || card.textContent || '').toLowerCase();
        card.hidden = keyword ? !haystack.includes(keyword) : false;
      });
      const empty = $('#draft-empty');
      if (empty) empty.hidden = cards.some((card) => !card.hidden);
    });

    $$('.archive-draft').forEach((button) => {
      button.addEventListener('click', () => {
        archiveNotice?.classList.add('show');
        showToast('草稿已移入回收站，可恢复');
      });
    });

    $('.open-stale-draft')?.addEventListener('click', () => {
      const modal = $('#stale-modal');
      setOpen(modal, true);
      document.body.style.overflow = 'hidden';
    });

    $$('[data-close-stale]').forEach((button) => {
      button.addEventListener('click', () => {
        setOpen($('#stale-modal'), false);
        document.body.style.overflow = '';
      });
    });

    $$('.stale-choice').forEach((button) => {
      button.addEventListener('click', () => {
        showToast(`已选择：${button.dataset.choice}`);
        setOpen($('#stale-modal'), false);
        document.body.style.overflow = '';
      });
    });

    updateDraftsSummary();
  }

  function initAcceptancePage() {
    $$('.state-button').forEach((button) => {
      button.addEventListener('click', () => {
        $$('.state-button').forEach((item) => item.classList.remove('active'));
        button.classList.add('active');
        showToast(`验收状态切换为：${button.textContent.trim()}`);
      });
    });
  }

  function initEditorPage() {
    bindCreativeEvents();
    refreshCreativeUI();
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      setOpen($('#experience-modal'), false);
      document.body.style.overflow = '';
    });
  }

  if ($('[data-coming]')) {
    $$('[data-coming]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        showToast(`${link.dataset.coming}将在下一批原型中补充`);
      });
    });
  }

  $$('[data-toast]').forEach((button) => {
    button.addEventListener('click', () => showToast(button.dataset.toast));
  });

  if (page === 'today') initTodayPage();
  if (page === 'drafts') initDraftsPage();
  if (page === 'editor') initEditorPage();
  if (page === 'acceptance') initAcceptancePage();

  $('#apply-advice')?.addEventListener('click', () => {
    const target = $('#opening-paragraph');
    if (target) {
      target.textContent = '会议结束后，最容易被遗漏的不是记录，而是“谁在什么时候完成什么”。一旦这三件事没有写清楚，会议纪要很快就会失去作用。';
    }
    $('#expression-advice')?.remove();
    showToast('已应用编辑建议，可从版本记录中恢复');
  });

  $('#ignore-advice')?.addEventListener('click', () => {
    $('#expression-advice')?.remove();
    showToast('已忽略本条建议，不会自动修改正文');
  });

  $('#confirm-memory')?.addEventListener('click', () => {
    const card = $('#memory-prompt');
    if (card) {
      card.innerHTML = '<h3>已记住</h3><p>以后避免使用“狠狠提升效率”这类夸张表述。</p>';
      card.classList.add('confirmed');
    }
    showToast('偏好已写入创作者记忆，可随时删除');
  });

  $('#once-memory')?.addEventListener('click', () => {
    $('#memory-prompt')?.remove();
    showToast('仅本次采用，不写入创作者记忆');
  });

  $('#answer-experience')?.addEventListener('click', () => {
    const modal = $('#experience-modal');
    setOpen(modal, true);
    document.body.style.overflow = 'hidden';
  });

  $$('[data-close-experience]').forEach((button) => {
    button.addEventListener('click', () => {
      setOpen($('#experience-modal'), false);
      document.body.style.overflow = '';
    });
  });

  $$('[data-experience-choice]').forEach((button) => {
    button.addEventListener('click', () => {
      const used = button.dataset.experienceChoice === 'used';
      const status = $('#experience-status');
      if (status) {
        status.className = `evidence-status ${used ? '' : 'amber'}`.trim();
        status.textContent = used ? '已确认真实使用' : '将改为客观表述';
      }
      $('#truth-warning')?.remove();
      setOpen($('#experience-modal'), false);
      document.body.style.overflow = '';
      showToast(used ? '已记录真实经历' : '正文将避免第一人称亲测表述');
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    setOpen($('#recommendation-drawer'), false);
    setOpen($('#drawer-scrim'), false);
    setOpen($('#capture-modal'), false);
    setOpen($('#experience-modal'), false);
    setOpen($('#stale-modal'), false);
    document.body.style.overflow = '';
  });
})();