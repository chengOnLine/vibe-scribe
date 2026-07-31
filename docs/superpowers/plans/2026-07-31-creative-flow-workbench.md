# Creative Flow Workbench Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将 v1 静态原型补齐为可连续演示的七阶段创作工作台，并实现角度持续探索、顺序门控、确认和受影响状态。

**Architecture:** 以现有 `editor.html` 为唯一主流程页面，通过一个前端状态对象驱动 Stepper、中栏阶段内容、底部操作和右侧建议。每个阶段保留独立状态与版本依赖；`cards.html` 的能力迁移为 editor 的图文阶段视图，旧页面保留兼容入口。

**Tech Stack:** 原生 HTML、CSS、JavaScript；现有 `styles.css`、`extended.css`、`delivery.css`、`app.js`、`delivery.js`；静态原型通过浏览器手工验收。

---

### Task 1: 建立七阶段状态模型

**Files:**
- Modify: `docs/prototypes/v1/assets/app.js`
- Test: `docs/prototypes/v1/acceptance.html`

- [ ] **Step 1: 定义阶段数据结构**

在 `app.js` 中增加固定顺序数组 `CREATIVE_STAGES`，包含 `angle`、`interview`、`outline`、`body`、`visual`、`check`、`export`，以及 `draftWorkflow` 状态对象；每个阶段至少保存 `status`、`version`、`dependsOn`、`confirmedAt` 和 `affected`。

- [ ] **Step 2: 定义门控函数**

实现 `canEnterStage(stageId)`：角度阶段始终可进入；其他阶段只有前一阶段状态为 `confirmed` 且未被标记为 `affected` 时可进入。实现 `confirmStage(stageId)`，确认当前阶段并解锁下一阶段。

- [ ] **Step 3: 定义影响传播函数**

实现 `markDownstreamAffected(stageId)`：修改或重新确认某阶段时，将其之后的阶段标记为 `affected`，保留版本和内容，不删除数据。

- [ ] **Step 4: 在验收页增加状态验收项**

在 `acceptance.html` 增加七阶段门控、角度未确认锁定采访、前置修改传播影响和失败保留内容四项检查说明。

- [ ] **Step 5: 手工验证**

打开 `docs/prototypes/v1/acceptance.html`，确认状态说明与需求 v1.0.3 的阶段命名一致。

### Task 2: 将 editor.html 扩展为七阶段工作台

**Files:**
- Modify: `docs/prototypes/v1/editor.html`
- Modify: `docs/prototypes/v1/assets/styles.css`
- Modify: `docs/prototypes/v1/assets/extended.css`

- [ ] **Step 1: 保留现有三栏骨架**

保留证据栏、正文栏和 AI 建议栏；将中栏内容包装为 `stage-workspace`，为七个阶段准备可切换的 `stage-panel`。

- [ ] **Step 2: 增加角度探索面板**

加入候选卡片、换一个、重新生成、编辑、新建和“确认角度并进入采访”操作。未确认时采访 Stepper 显示锁定。

- [ ] **Step 3: 增加采访和大纲面板**

采访面板使用逐题卡片和回答状态；大纲面板使用结构块和上下移动操作。两个面板均展示完成条件和确认按钮。

- [ ] **Step 4: 调整正文面板**

将现有正文内容归入 `body` 阶段，并保留局部改写、事实锁定、证据引用、记忆提示和自动保存状态。

- [ ] **Step 5: 合并图文、检查和导出面板**

将 `cards.html` 的卡片缩略图、画布、主题、截图和打码能力迁入 `visual` 面板；新增 `check` 面板的阻断项/警告项清单和 `export` 面板的发布包摘要。

- [ ] **Step 6: 更新底部操作区**

底部主按钮根据阶段显示“确认并进入下一阶段”；在导出阶段显示“生成发布包”。受影响阶段显示“需要重新确认”，不可直接导出。

### Task 3: 实现阶段交互与自动保存模拟

**Files:**
- Modify: `docs/prototypes/v1/assets/app.js`
- Modify: `docs/prototypes/v1/assets/delivery.js`

- [ ] **Step 1: 绑定 Stepper 点击规则**

已确认阶段允许回看；锁定阶段阻止切换并通过 toast 解释“请先确认上一阶段”。角度候选切换不推进阶段。

- [ ] **Step 2: 绑定角度探索操作**

让“换一个”和“重新生成”替换当前候选但保持 `angle.status = editing`；编辑和新建更新候选内容；确认操作设置 `angle.status = confirmed` 并进入采访。

- [ ] **Step 3: 绑定阶段确认与回退**

每个阶段确认前检查其完成条件；确认成功后更新 Stepper 和下一阶段。返回已确认阶段修改时调用 `markDownstreamAffected`。

- [ ] **Step 4: 实现保存状态反馈**

输入事件立即更新内存状态，短暂延迟后显示“已自动保存”；模拟失败时显示“本地已保存，等待同步”，不得清空输入。

- [ ] **Step 5: 保留导出降级**

复用 `delivery.js` 的下载发布包、模板卡片和隐私检查交互；检查未确认或存在阻断项时禁用最终导出。

### Task 4: 同步草稿箱和原型验收

**Files:**
- Modify: `docs/prototypes/v1/drafts.html`
- Modify: `docs/prototypes/v1/acceptance.html`
- Modify: `docs/prototypes/v1/assets/extended.js`

- [ ] **Step 1: 更新草稿阶段进度**

草稿卡片显示七个阶段的真实状态、当前阶段、预计剩余时间和下一步；不要只显示四个压缩标签。

- [ ] **Step 2: 增加受影响状态**

当草稿前置阶段发生变化时，显示琥珀色“需要重新确认”标记和恢复入口。

- [ ] **Step 3: 增加端到端验收场景**

验收页覆盖：角度连续更换、确认后解锁采访、按顺序确认七阶段、返回角度后下游受影响、检查阻断项阻止导出、导出不自动发布。

- [ ] **Step 4: 手工回归**

按验收页顺序从 `drafts.html` 进入 `editor.html`，完成一条完整流程；再返回角度修改，确认后续状态全部正确标记。

### Task 5: 完成原型一致性检查

**Files:**
- Verify: `docs/prototypes/v1/assets/styles.css`
- Verify: `docs/prototypes/v1/assets/extended.css`
- Verify: `docs/prototypes/v1/assets/delivery.css`

- [ ] **Step 1: 检查颜色与组件复用**

确认新增面板使用现有暖白、深墨、珊瑚红、鼠尾草绿和琥珀色变量，不创建新的颜色体系。

- [ ] **Step 2: 检查响应式布局**

确认移动端仍通过现有 `mobile-pane-tabs` 切换证据、当前阶段和 AI 建议，不出现横向溢出。

- [ ] **Step 3: 完成最终验收**

检查所有按钮、锁定状态、自动保存提示、错误降级提示和链接入口均可操作，并在验收页记录结果。

### Commit Strategy

每个任务完成并通过对应手工验收后独立提交：

```text
feat: add creative workflow state model
feat: add seven-stage editor workspace
feat: wire stage confirmation and autosave
feat: sync drafts and acceptance flow
test: verify prototype visual and interaction consistency
```

## Self-review

- 已覆盖角度探索、七阶段门控、用户确认、版本影响传播、失败降级、草稿恢复、图文检查导出和视觉一致性。
- 未引入后端、真实模型或平台接口，范围保持在静态原型。
- 未发现 TBD、TODO 或未定义函数名称；后续实现必须以 `CREATIVE_STAGES`、`canEnterStage`、`confirmStage` 和 `markDownstreamAffected` 为统一接口。
