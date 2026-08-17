# AI Assistant Conversation Feedback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Improve the workbench AI assistant with an icon-led collapsible context area, immediate loading/failure feedback, and guarded manual request stopping.

**Architecture:** Keep the existing workbench API and persisted conversation model. The assistant panel owns visual context expansion and loading/stop controls; `WorkbenchPage.vue` owns request lifecycle, optimistic pending instruction state, abort controller, stale-response protection, and server reconciliation. Use inline SVG icons so no new dependency is required.

**Tech Stack:** Vue 3 `<script setup>`, TypeScript, Naive UI, Axios `AbortSignal`, Vitest, Vue Test Utils.

---

## File map

- Modify `apps/web/src/components/workbench/AiAssistantPanel.vue`: remove the description, add context expand/collapse, waiting bubble, stop action, inline status icons, and failure icon.
- Modify `apps/web/src/components/workbench/AiAssistantPanel.spec.ts`: cover the new panel states and emitted stop event.
- Modify `apps/web/src/services/workbench.api.ts`: accept an optional abort signal for rewrite proposal requests.
- Create `apps/web/src/services/workbench.api.spec.ts`: verify the signal reaches the Axios request config.
- Modify `apps/web/src/pages/WorkbenchPage.vue`: coordinate pending instructions, failure fallback, request sequence protection, abort controller cleanup, and stop handling.
- Create `apps/web/src/pages/WorkbenchPage.spec.ts`: verify failure reconciliation, duplicate-send guard, and stop behavior with mocked APIs.

### Task 1: Extend the panel tests before implementation

**Files:** `apps/web/src/components/workbench/AiAssistantPanel.spec.ts`

- [ ] **Step 1: Add a shared mount helper and failing assertions.**

Keep the existing fixtures and Naive UI stubs. The helper should pass `pendingInstruction: null` and `failureMessage: null` by default. Add tests asserting:

```ts
const wrapper = mountPanel()
expect(wrapper.text()).not.toContain('结合素材、风格和模型')
expect(wrapper.find('.context-details').exists()).toBe(true)
await wrapper.get('button.context-toggle').trigger('click')
expect(wrapper.find('.context-details').exists()).toBe(false)
expect(wrapper.get('button.context-toggle').attributes('aria-expanded')).toBe('false')
```

Mount with `{ loading: true, pendingInstruction: '优化开头' }` and assert `.pending-user-message`, `.waiting-message`, `.waiting-dots`, disabled textarea, then click `.stop-button` and assert `wrapper.emitted('stop')` has one event. Mount with `failureMessage: { content: '本次改稿失败', errorMessage: '模型调用失败' }` and assert `.failure-icon` and both messages exist.

- [ ] **Step 2: Run the focused test to verify it fails.**

Run `npm run test --workspace @vibe-scribe/web -- AiAssistantPanel.spec.ts`.

Expected: FAIL because the new props, context toggle, pending elements, stop event, and failure icon do not exist.

### Task 2: Implement panel-only interaction and icon states

**Files:** `apps/web/src/components/workbench/AiAssistantPanel.vue`, `apps/web/src/components/workbench/AiAssistantPanel.spec.ts`

- [ ] **Step 1: Add the panel contract.**

Add optional props `pendingInstruction?: string | null` and `failureMessage?: Pick<ArticleAiMessage, 'content' | 'errorMessage'> | null`, default both to `null`, and add the `stop: []` emit. Create `const contextExpanded = ref(true)` and a toggle function. Keep `loading` in `sendDisabled`.

- [ ] **Step 2: Update the template.**

Remove the description paragraph. Add AI and chevron inline SVG/icon spans in the header and a `button.context-toggle` with `aria-expanded`. Wrap the material card and style/model selectors in `.context-details` controlled by `contextExpanded`. Preserve all existing selector/material events.

After persisted messages, render a pending user article and a pending assistant article when both `pendingInstruction` and `loading` are present. The assistant article must contain an AI icon, three `.waiting-dots` elements, `AI 正在分析素材…`, and `正在生成可审阅的改写提案`. Render a failure article when `failureMessage` exists, with a circular `.failure-icon`, `生成失败`, content, and error detail.

Disable the textarea when `archived || loading`. Render a `.stop-button` with a square stop SVG and `emit('stop')` while loading; otherwise retain the existing send button.

- [ ] **Step 3: Add scoped visual states.**

Style `.context-toggle`, `.context-details`, `.ai-icon`, `.failure-icon`, `.waiting-dots`, `.waiting-dots i`, `.stop-button`, and disabled controls. Animate the dots with staggered delays and disable animation under `prefers-reduced-motion: reduce`.

- [ ] **Step 4: Run the focused panel tests.**

Run the Task 1 command. Expected: PASS, including the existing pending-proposal and role-label tests.

### Task 3: Thread AbortSignal through the rewrite API

**Files:** `apps/web/src/services/workbench.api.ts`, `apps/web/src/services/workbench.api.spec.ts`

- [ ] **Step 1: Add the failing forwarding test.**

Mock `./http` as `{ http: { post: vi.fn() } }`, call:

```ts
const signal = new AbortController().signal
const payload = { instruction: '优化开头', baseBodyHash: 'hash' }
vi.mocked(http.post).mockResolvedValue({ data: { id: 'proposal-1' } } as never)
await workbenchApi.createRewriteProposal('article-1', payload, { signal })
expect(http.post).toHaveBeenCalledWith(
  '/workbench/articles/article-1/rewrite-proposals',
  payload,
  { signal },
)
```

- [ ] **Step 2: Run the focused test to verify it fails.**

Run `npm run test --workspace @vibe-scribe/web -- workbench.api.spec.ts`. Expected: FAIL because the method currently accepts only two parameters.

- [ ] **Step 3: Implement the optional request config.**

Change `createRewriteProposal` to accept `options: { signal?: AbortSignal } = {}` and pass it as the third argument to `http.post<ArticleRewriteProposal>`; keep the payload unchanged.

- [ ] **Step 4: Run the forwarding test.**

Run the same focused command. Expected: PASS.

### Task 4: Coordinate pending, failure, stop, and stale-response state

**Files:** `apps/web/src/pages/WorkbenchPage.vue`, `apps/web/src/pages/WorkbenchPage.spec.ts`

- [ ] **Step 1: Add failing page lifecycle tests.**

Mock the router, autosave, Naive UI message service, and `workbenchApi`. Use a local deferred-promise helper. Cover these exact assertions:

1. A rejected rewrite calls `getAssistant` again and the assistant props contain a failed message; if that reload rejects, a local fallback contains the API error.
2. Calling the send handler twice while the first promise is unresolved calls `createRewriteProposal` once.
3. Calling the stop handler aborts the active signal, sets loading false, and resolving the old promise does not set `pendingProposal`.

- [ ] **Step 2: Run page tests to verify they fail.**

Run `npm run test --workspace @vibe-scribe/web -- WorkbenchPage.spec.ts`. Expected: FAIL because the page has no pending instruction, stop handler, failure reload, or request sequence guard.

- [ ] **Step 3: Add lifecycle state.**

Near `assistantLoading`, add:

```ts
const pendingInstruction = ref<string | null>(null)
const assistantFailure = ref<Pick<ArticleAiMessage, 'content' | 'errorMessage'> | null>(null)
let rewriteAbortController: AbortController | null = null
let rewriteRequestId = 0
```

Clear `assistantFailure` only after a successful `reloadAssistant()` response so a failed reload does not erase the fallback.

- [ ] **Step 4: Guard `sendRewrite`.**

Return immediately when there is no article, a loading request, or a pending proposal. On a valid send, increment `rewriteRequestId`, create an `AbortController`, set `pendingInstruction`, clear the previous fallback, and set loading true. Pass `{ signal: controller.signal }` to the API. After every await that can mutate state, return if the request id changed or the signal is aborted.

On non-abort failure, call `reloadAssistant()` so the persisted failure message appears immediately; if that reload fails, set `assistantFailure` to content `本次改稿失败，请检查模型配置后重试。` and the original error message, then show the existing global error. In `finally`, clear loading, pending instruction, and controller only if the request id is still current.

- [ ] **Step 5: Add `stopRewrite`.**

If loading, increment `rewriteRequestId`, abort the controller, clear it, set loading false, clear pending instruction, and show `message.info('已停止生成')`. Bind `:pending-instruction`, `:failure-message`, and `@stop` on `<ai-assistant-panel>` while retaining the existing loading binding.

- [ ] **Step 6: Run page tests and all web tests.**

Run:

```powershell
npm run test --workspace @vibe-scribe/web -- WorkbenchPage.spec.ts
npm run test:web
```

Expected: PASS for the new lifecycle tests and all existing frontend tests.

### Task 5: Type-check, build, review, and commit

**Files:** all files changed in Tasks 1–4.

- [ ] **Step 1: Run the frontend build.**

Run `npm run build --workspace @vibe-scribe/web`. Expected: `vue-tsc` and Vite both complete successfully.

- [ ] **Step 2: Review the final diff.**

Run `git diff --check`, `git status --short`, and `git diff --stat`. Confirm the pre-existing untracked `apps/web/public/logo.png` and `crawlers/` are not staged.

- [ ] **Step 3: Commit only the implementation files.**

```powershell
git add apps/web/src/components/workbench/AiAssistantPanel.vue apps/web/src/components/workbench/AiAssistantPanel.spec.ts apps/web/src/services/workbench.api.ts apps/web/src/services/workbench.api.spec.ts apps/web/src/pages/WorkbenchPage.vue apps/web/src/pages/WorkbenchPage.spec.ts
git commit -m "fix(工作台): 完善 AI 助手对话反馈" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```
