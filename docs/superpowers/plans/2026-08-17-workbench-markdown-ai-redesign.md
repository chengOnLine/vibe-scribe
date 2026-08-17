# 创作工作台 Markdown 与 AI 协作重设计 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将创作工作台升级为“Markdown 编辑 + 可收缩实时预览 + 可收缩 AI 助手”三栏工作区，并提供关联素材、风格、模型的对话改稿和可逐块审阅的安全应用流程。

**Architecture:** `Article.body` 和 `ArticleVersion.body` 统一保存 Markdown；后端以结构块 diff、持久化改稿提案和正文哈希校验保证 AI 不会直接覆盖文章。前端把现有大型工作台拆成页面编排、编辑预览、文章设置、素材弹窗、AI 助手和差异审阅组件，所有远程正文应用都通过单个事务提交并生成一条版本记录。

**Tech Stack:** Vue 3.5 + TypeScript + Naive UI + `md-editor-v3@6.5.6`；NestJS 11 + Prisma 6 + MySQL；Jest/Vitest/Playwright；`@vibe-scribe/shared` 提供跨端枚举和契约。

---

## File Structure

### Shared

- Modify: `packages/shared/src/enums.ts`
  - 新增提案、差异块和 AI 消息状态常量。
- Modify: `packages/shared/src/enums.test.ts`
  - 锁定新增枚举值。
- Modify: `packages/shared/src/types/workbench.ts`
  - 定义 AI 上下文、消息、结构差异、提案和接口载荷。

### Database and seed

- Modify: `apps/api/prisma/schema.prisma`
  - 新增 `ArticleRewriteProposal`、`ArticleAiConversation`、`ArticleAiMessage` 及关系。
- Create: `apps/api/prisma/migrations/20260817090000_workbench_markdown_ai_rewrite/migration.sql`
  - 建表并精确清理旧 `articles` 记录；依赖级联只清理文章从属数据。
- Modify: `apps/api/prisma/seed.ts`
  - 将演示文章正文改为 Markdown，并保持素材数据不变。

### API

- Create: `apps/api/src/modules/workbench/markdown-rewrite.ts`
- Create: `apps/api/src/modules/workbench/markdown-rewrite.spec.ts`
  - Markdown 结构分块、稳定 diff、正文哈希和服务端组装。
- Create: `apps/api/src/modules/workbench/dto/create-rewrite-proposal.dto.ts`
- Create: `apps/api/src/modules/workbench/dto/apply-rewrite-proposal.dto.ts`
- Modify: `apps/api/src/modules/workbench/dto/save-workbench.dto.ts`
- Modify: `apps/api/src/modules/ai/ai.service.ts`
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts`
  - 新增严格的改写模型选择和 Markdown 改写调用。
- Modify: `apps/api/src/modules/workbench/workbench.controller.ts`
- Modify: `apps/api/src/modules/workbench/workbench.service.ts`
- Modify: `apps/api/src/modules/workbench/workbench.service.spec.ts`
  - 创建/读取/应用/拒绝提案，恢复对话，保存文章风格。

### Web

- Modify: `apps/web/package.json`
- Modify: `package-lock.json`
  - 固定 `md-editor-v3@6.5.6`。
- Modify: `apps/web/src/main.ts`
  - 注册 XSS 插件并加载 Markdown 样式。
- Modify: `apps/web/src/services/workbench.api.ts`
- Create: `apps/web/src/utils/rewriteReview.ts`
- Create: `apps/web/src/utils/rewriteReview.spec.ts`
- Create: `apps/web/src/composables/useWorkbenchAutosave.ts`
- Create: `apps/web/src/composables/useWorkbenchAutosave.spec.ts`
- Create: `apps/web/src/components/workbench/WorkbenchHeader.vue`
- Create: `apps/web/src/components/workbench/ArticleSettingsPanel.vue`
- Create: `apps/web/src/components/workbench/MaterialCitationModal.vue`
- Create: `apps/web/src/components/workbench/CoverImageLibraryModal.vue`
- Create: `apps/web/src/components/workbench/MarkdownWorkspace.vue`
- Create: `apps/web/src/components/workbench/AiAssistantPanel.vue`
- Create: `apps/web/src/components/workbench/RewriteReviewPane.vue`
- Modify: `apps/web/src/pages/WorkbenchPage.vue`
  - 只保留加载、页面状态编排和跨组件操作。

### Verification and docs

- Modify: `e2e/core-flows.spec.ts`
  - 更新旧素材栏选择器并覆盖三栏、收缩、预览和差异应用。
- Modify: `docs/deliverables/vibe-scribe-mvp-requirements-vnext.md`
  - 用新布局取代“左侧常驻素材区”的旧说明。

---

## Task 1: Add shared rewrite contracts

**Files:**

- Modify: `packages/shared/src/enums.ts`
- Modify: `packages/shared/src/enums.test.ts`
- Modify: `packages/shared/src/types/workbench.ts`

- [ ] **Step 1: Write the failing enum contract test**

Add a second import directly after the existing imports, then append the describe block:

```ts
import {
  AiMessageRole,
  AiMessageStatus,
  RewriteChangeType,
  RewriteProposalStatus,
} from './enums'

describe('workbench rewrite enums', () => {
  it('keeps API and Prisma values stable', () => {
    expect(Object.values(RewriteProposalStatus)).toEqual([
      'pending',
      'applied',
      'rejected',
      'expired',
    ])
    expect(Object.values(RewriteChangeType)).toEqual([
      'unchanged',
      'added',
      'deleted',
      'modified',
    ])
    expect(Object.values(AiMessageRole)).toEqual(['user', 'assistant'])
    expect(Object.values(AiMessageStatus)).toEqual(['success', 'failed'])
  })
})
```

- [ ] **Step 2: Run the shared test and verify it fails**

Run:

```bash
npm run test --workspace @vibe-scribe/shared -- enums.test.ts
```

Expected: FAIL because the four constants are not exported.

- [ ] **Step 3: Add the shared constants**

Append to `packages/shared/src/enums.ts`:

```ts
export const RewriteProposalStatus = {
  Pending: 'pending',
  Applied: 'applied',
  Rejected: 'rejected',
  Expired: 'expired',
} as const
export type RewriteProposalStatus =
  (typeof RewriteProposalStatus)[keyof typeof RewriteProposalStatus]

export const RewriteChangeType = {
  Unchanged: 'unchanged',
  Added: 'added',
  Deleted: 'deleted',
  Modified: 'modified',
} as const
export type RewriteChangeType =
  (typeof RewriteChangeType)[keyof typeof RewriteChangeType]

export const AiMessageRole = {
  User: 'user',
  Assistant: 'assistant',
} as const
export type AiMessageRole =
  (typeof AiMessageRole)[keyof typeof AiMessageRole]

export const AiMessageStatus = {
  Success: 'success',
  Failed: 'failed',
} as const
export type AiMessageStatus =
  (typeof AiMessageStatus)[keyof typeof AiMessageStatus]
```

- [ ] **Step 4: Replace the rewrite portion of the workbench contracts**

Add these definitions to `packages/shared/src/types/workbench.ts`, preserving the existing draft-generation contracts until the new page no longer calls them:

```ts
import type {
  AiMessageRole,
  AiMessageStatus,
  RewriteChangeType,
  RewriteProposalStatus,
} from '../enums'

export type MarkdownBlockKind =
  | 'heading'
  | 'paragraph'
  | 'list'
  | 'quote'
  | 'code'
  | 'table'
  | 'image'

export interface RewriteDiffBlock {
  id: string
  kind: MarkdownBlockKind
  changeType: RewriteChangeType
  originalMarkdown: string
  proposedMarkdown: string
}

export interface ArticleRewriteProposal {
  id: string
  articleId: string
  baseBodyHash: string
  baseUpdatedAt: string
  proposedMarkdown: string
  diffBlocks: RewriteDiffBlock[]
  styleId?: string | null
  modelConfigId?: string | null
  generationTraceId?: string | null
  status: RewriteProposalStatus
  createdAt: string
  updatedAt: string
}

export interface ArticleAiMessage {
  id: string
  role: AiMessageRole
  content: string
  status: AiMessageStatus
  proposalId?: string | null
  errorMessage?: string | null
  createdAt: string
}

export interface WorkbenchAssistantState {
  messages: ArticleAiMessage[]
  pendingProposal?: ArticleRewriteProposal | null
}

export interface CreateRewriteProposalPayload {
  instruction: string
  modelId?: string
  baseBodyHash: string
}

export interface ApplyRewriteProposalPayload {
  acceptedBlockIds: string[]
  baseBodyHash: string
}

export interface ApplyRewriteProposalResult {
  workbench: WorkbenchArticle
  versionId: string
}
```

Also add `styleId?: string | null` to `SaveWorkbenchPayload`.

- [ ] **Step 5: Build and test shared**

Run:

```bash
npm run test --workspace @vibe-scribe/shared
npm run build --workspace @vibe-scribe/shared
```

Expected: all shared tests PASS and TypeScript build succeeds.

- [ ] **Step 6: Commit**

```bash
git add packages/shared/src/enums.ts packages/shared/src/enums.test.ts packages/shared/src/types/workbench.ts
git commit -m "feat(shared): add workbench rewrite contracts" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 2: Add persistence and perform the approved article-only cleanup

**Files:**

- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/20260817090000_workbench_markdown_ai_rewrite/migration.sql`
- Modify: `apps/api/prisma/seed.ts`

- [ ] **Step 1: Record the pre-migration scope with read-only counts**

Run from `apps/api` using Prisma Studio's configured database through a one-line Node command:

```bash
node -e "const {PrismaClient}=require('@prisma/client'); const p=new PrismaClient(); Promise.all([p.article.count(),p.material.count(),p.styleProfile.count(),p.modelConfig.count()]).then(([articles,materials,styles,models])=>console.log({articles,materials,styles,models})).finally(()=>p.$disconnect())"
```

Expected: prints exact counts. Save the output in the task notes; only `articles` and its cascading children are authorized for deletion.

- [ ] **Step 2: Add Prisma enums and relations**

Add these Prisma enums and models to `schema.prisma`:

```prisma
enum RewriteProposalStatus {
  pending
  applied
  rejected
  expired
}

enum AiMessageRole {
  user
  assistant
}

enum AiMessageStatus {
  success
  failed
}

model ArticleAiConversation {
  id        String             @id @default(uuid())
  articleId String             @unique @map("article_id")
  createdAt DateTime           @default(now()) @map("created_at")
  updatedAt DateTime           @updatedAt @map("updated_at")
  article   Article            @relation(fields: [articleId], references: [id], onDelete: Cascade)
  messages  ArticleAiMessage[]

  @@map("article_ai_conversations")
}

model ArticleAiMessage {
  id              String                @id @default(uuid())
  conversationId  String                @map("conversation_id")
  role            AiMessageRole
  content         String                @db.LongText
  status          AiMessageStatus       @default(success)
  proposalId      String?               @unique @map("proposal_id")
  contextSnapshot Json?                 @map("context_snapshot")
  errorMessage    String?               @map("error_message") @db.Text
  createdAt       DateTime              @default(now()) @map("created_at")
  conversation    ArticleAiConversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  proposal        ArticleRewriteProposal? @relation(fields: [proposalId], references: [id], onDelete: SetNull)

  @@index([conversationId, createdAt])
  @@map("article_ai_messages")
}

model ArticleRewriteProposal {
  id                String                @id @default(uuid())
  articleId         String                @map("article_id")
  baseBodyHash      String                @map("base_body_hash") @db.VarChar(64)
  baseUpdatedAt     DateTime              @map("base_updated_at")
  baseMarkdown      String                @map("base_markdown") @db.LongText
  proposedMarkdown  String                @map("proposed_markdown") @db.LongText
  diffBlocks        Json                  @map("diff_blocks")
  styleId           String?               @map("style_id")
  modelConfigId     String?               @map("model_config_id")
  generationTraceId String?               @unique @map("generation_trace_id")
  status            RewriteProposalStatus @default(pending)
  appliedAt         DateTime?             @map("applied_at")
  createdAt         DateTime              @default(now()) @map("created_at")
  updatedAt         DateTime              @updatedAt @map("updated_at")
  article           Article               @relation(fields: [articleId], references: [id], onDelete: Cascade)
  style             StyleProfile?         @relation(fields: [styleId], references: [id], onDelete: SetNull)
  modelConfig       ModelConfig?          @relation(fields: [modelConfigId], references: [id], onDelete: SetNull)
  generationTrace   GenerationTrace?      @relation(fields: [generationTraceId], references: [id], onDelete: SetNull)
  messages          ArticleAiMessage[]

  @@index([articleId, status])
  @@map("article_rewrite_proposals")
}
```

Add the inverse fields:

```prisma
// Article
aiConversation   ArticleAiConversation?
rewriteProposals ArticleRewriteProposal[]

// StyleProfile
rewriteProposals ArticleRewriteProposal[]

// ModelConfig
rewriteProposals ArticleRewriteProposal[]

// GenerationTrace
rewriteProposal ArticleRewriteProposal?
```

- [ ] **Step 3: Create the exact migration SQL**

Generate the migration, then inspect it before execution:

```bash
cd apps/api
npx prisma migrate dev --name workbench_markdown_ai_rewrite --create-only
```

Rename the generated directory to `20260817090000_workbench_markdown_ai_rewrite` if Prisma used a different timestamp. Insert this statement before the new-table DDL:

```sql
-- Approved cleanup: remove legacy Article rows only.
-- Existing FK rules cascade to article_materials, article_versions and article_variants;
-- materials, styles and model_configs are not deletion targets.
DELETE FROM `articles`;
```

Inspect the remaining generated SQL and confirm it creates exactly the three tables, indexes, unique constraints and foreign keys represented by the Prisma models.

- [ ] **Step 4: Convert seeded article bodies to Markdown**

Update only the five `prisma.article.upsert` entries. Use Markdown bodies such as:

```ts
body: [
  '# AI 办公工具盘点',
  '',
  '2026 年上半年，AI 办公产品进入密集迭代期。',
  '',
  '## 观察维度',
  '',
  '- 信息检索',
  '- 会议纪要',
  '- 文档生成',
].join('\n'),
```

Do not change `Material.body` values. Keep the existing article IDs and status coverage so article list and E2E fixtures remain stable after reseeding.

- [ ] **Step 5: Validate, execute, and verify the destructive boundary**

Run:

```bash
cd apps/api
npx prisma validate
npx prisma migrate dev
npx prisma generate
npx ts-node prisma/seed.ts
```

Expected: migration and seed succeed. Repeat the Task 2 Step 1 count command; articles are recreated by the seed, while material/style/model counts did not decrease because of the cleanup.

- [ ] **Step 6: Build the API and commit**

Run:

```bash
cd apps/api
npx nest build
```

Expected: PASS.

```bash
git add apps/api/prisma/schema.prisma apps/api/prisma/migrations/20260817090000_workbench_markdown_ai_rewrite/migration.sql apps/api/prisma/seed.ts
git commit -m "feat(workbench): add rewrite persistence" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 3: Build deterministic Markdown block diff and assembly

**Files:**

- Create: `apps/api/src/modules/workbench/markdown-rewrite.ts`
- Create: `apps/api/src/modules/workbench/markdown-rewrite.spec.ts`

- [ ] **Step 1: Write failing structure and assembly tests**

Create `markdown-rewrite.spec.ts`:

```ts
import {
  assembleRewrite,
  buildRewriteBlocks,
  hashMarkdown,
  normalizeMarkdown,
  splitMarkdownBlocks,
} from './markdown-rewrite'

describe('markdown rewrite', () => {
  const before = '# 标题\n\n第一段。\n\n- A\n- B\n\n```ts\nconst a = 1\n```'
  const after = '# 新标题\n\n第一段。\n\n- A\n- C\n\n```ts\nconst a = 1\n```'

  it('keeps lists and fenced code as atomic blocks', () => {
    expect(splitMarkdownBlocks(before).map((item) => item.kind)).toEqual([
      'heading',
      'paragraph',
      'list',
      'code',
    ])
  })

  it('creates stable modified blocks', () => {
    const first = buildRewriteBlocks(before, after)
    const second = buildRewriteBlocks(before, after)
    expect(first).toEqual(second)
    expect(first.filter((item) => item.changeType === 'modified')).toHaveLength(2)
  })

  it('assembles accepted and rejected blocks without trusting client markdown', () => {
    const blocks = buildRewriteBlocks(before, after)
    const changed = blocks.filter((item) => item.changeType !== 'unchanged')
    expect(assembleRewrite(blocks, changed.map((item) => item.id))).toBe(
      normalizeMarkdown(after),
    )
    expect(assembleRewrite(blocks, [])).toBe(normalizeMarkdown(before))
  })

  it('normalizes line endings before hashing', () => {
    expect(hashMarkdown('a\r\n\r\nb')).toBe(hashMarkdown('a\n\nb'))
  })
})
```

- [ ] **Step 2: Run the focused test and verify it fails**

Run:

```bash
cd apps/api
npx jest src/modules/workbench/markdown-rewrite.spec.ts --runInBand
```

Expected: FAIL because `markdown-rewrite.ts` does not exist.

- [ ] **Step 3: Implement the public Markdown rewrite functions**

Create `markdown-rewrite.ts` with these public contracts:

```ts
import { createHash } from 'node:crypto'
import { RewriteChangeType, type RewriteDiffBlock } from '@vibe-scribe/shared'
import type { MarkdownBlockKind } from '@vibe-scribe/shared'

export interface MarkdownBlock {
  kind: MarkdownBlockKind
  markdown: string
}

export function normalizeMarkdown(markdown: string): string {
  return markdown.replace(/\r\n?/g, '\n').trim()
}

export function hashMarkdown(markdown: string): string {
  return createHash('sha256').update(normalizeMarkdown(markdown)).digest('hex')
}

export function splitMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const source = normalizeMarkdown(markdown)
  if (!source) return []
  const lines = source.split('\n')
  const blocks: MarkdownBlock[] = []
  const heading = /^ {0,3}#{1,6}\s+/
  const list = /^ {0,3}(?:[-+*]|\d+[.)])\s+/
  const quote = /^ {0,3}>\s?/
  const image = /^\s*!\[[^\]]*\]\([^)]*\)\s*$/
  const tableDivider = /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/
  const fence = /^ {0,3}(`{3,}|~{3,})/
  let index = 0

  const push = (kind: MarkdownBlockKind, start: number, end: number) => {
    blocks.push({ kind, markdown: lines.slice(start, end).join('\n').trimEnd() })
    index = end
  }
  while (index < lines.length) {
    if (!lines[index].trim()) { index += 1; continue }
    const start = index
    const openingFence = lines[index].match(fence)?.[1]
    if (openingFence) {
      index += 1
      while (index < lines.length) {
        const closing = lines[index].match(fence)?.[1]
        index += 1
        if (closing?.[0] === openingFence[0] && closing.length >= openingFence.length) break
      }
      push('code', start, index)
      continue
    }
    if (heading.test(lines[index])) { push('heading', start, start + 1); continue }
    if (image.test(lines[index])) { push('image', start, start + 1); continue }
    if (index + 1 < lines.length && lines[index].includes('|') && tableDivider.test(lines[index + 1])) {
      index += 2
      while (index < lines.length && lines[index].trim() && lines[index].includes('|')) index += 1
      push('table', start, index)
      continue
    }
    if (list.test(lines[index])) {
      index += 1
      while (
        index < lines.length &&
        lines[index].trim() &&
        (list.test(lines[index]) || /^\s{2,}\S/.test(lines[index]))
      ) index += 1
      push('list', start, index)
      continue
    }
    if (quote.test(lines[index])) {
      index += 1
      while (index < lines.length && quote.test(lines[index])) index += 1
      push('quote', start, index)
      continue
    }
    index += 1
    while (
      index < lines.length && lines[index].trim() &&
      !heading.test(lines[index]) && !list.test(lines[index]) &&
      !quote.test(lines[index]) && !image.test(lines[index]) && !fence.test(lines[index])
    ) index += 1
    push('paragraph', start, index)
  }
  return blocks
}

export function buildRewriteBlocks(
  originalMarkdown: string,
  proposedMarkdown: string,
): RewriteDiffBlock[] {
  const before = splitMarkdownBlocks(originalMarkdown)
  const after = splitMarkdownBlocks(proposedMarkdown)
  const key = (block: MarkdownBlock) => `${block.kind}\0${block.markdown}`
  const lcs = Array.from({ length: before.length + 1 }, () =>
    Array<number>(after.length + 1).fill(0),
  )
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      lcs[i][j] = key(before[i]) === key(after[j])
        ? lcs[i + 1][j + 1] + 1
        : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    }
  }
  type Op = { type: 'same' | 'delete' | 'add'; block: MarkdownBlock }
  const operations: Op[] = []
  let i = 0
  let j = 0
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && key(before[i]) === key(after[j])) {
      operations.push({ type: 'same', block: before[i] }); i += 1; j += 1
    } else if (i < before.length && (j === after.length || lcs[i + 1][j] >= lcs[i][j + 1])) {
      operations.push({ type: 'delete', block: before[i] }); i += 1
    } else {
      operations.push({ type: 'add', block: after[j] }); j += 1
    }
  }

  const output: RewriteDiffBlock[] = []
  let opIndex = 0
  const emit = (
    kind: MarkdownBlockKind,
    changeType: RewriteDiffBlock['changeType'],
    original: string,
    proposed: string,
  ) => {
    const index = output.length
    const id = createHash('sha256')
      .update(`${index}\0${kind}\0${original}\0${proposed}`)
      .digest('hex')
      .slice(0, 16)
    output.push({ id, kind, changeType, originalMarkdown: original, proposedMarkdown: proposed })
  }
  while (opIndex < operations.length) {
    const operation = operations[opIndex]
    if (operation.type === 'same') {
      emit(operation.block.kind, RewriteChangeType.Unchanged, operation.block.markdown, operation.block.markdown)
      opIndex += 1
      continue
    }
    const removed: MarkdownBlock[] = []
    const added: MarkdownBlock[] = []
    while (opIndex < operations.length && operations[opIndex].type !== 'same') {
      const current = operations[opIndex]
      if (current.type === 'delete') removed.push(current.block)
      if (current.type === 'add') added.push(current.block)
      opIndex += 1
    }
    const original = removed.map((block) => block.markdown).join('\n\n')
    const proposed = added.map((block) => block.markdown).join('\n\n')
    emit(
      added[0]?.kind ?? removed[0]?.kind ?? 'paragraph',
      removed.length && added.length
        ? RewriteChangeType.Modified
        : removed.length
          ? RewriteChangeType.Deleted
          : RewriteChangeType.Added,
      original,
      proposed,
    )
  }
  return output
}

export function assembleRewrite(
  blocks: RewriteDiffBlock[],
  acceptedBlockIds: string[],
): string {
  const accepted = new Set(acceptedBlockIds)
  const known = new Set(blocks.filter((b) => b.changeType !== 'unchanged').map((b) => b.id))
  if (acceptedBlockIds.some((id) => !known.has(id))) {
    throw new Error('存在无效的变化块')
  }
  return normalizeMarkdown(
    blocks
      .map((block) =>
        block.changeType === RewriteChangeType.Unchanged || accepted.has(block.id)
          ? block.proposedMarkdown
          : block.originalMarkdown,
      )
      .filter(Boolean)
      .join('\n\n'),
  )
}
```

Do not split list, table or fenced code content by individual line, and do not use client-submitted Markdown during assembly.

- [ ] **Step 4: Run focused and workbench tests**

Run:

```bash
cd apps/api
npx jest src/modules/workbench/markdown-rewrite.spec.ts src/modules/workbench/workbench.service.spec.ts --runInBand
```

Expected: PASS with existing workbench tests unchanged.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/workbench/markdown-rewrite.ts apps/api/src/modules/workbench/markdown-rewrite.spec.ts
git commit -m "feat(workbench): add markdown block diff" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 4: Add strict AI Markdown rewriting

**Files:**

- Modify: `apps/api/src/modules/ai/ai.service.ts`
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts`

- [ ] **Step 1: Write failing rewrite model-selection tests**

Add focused cases to `ai.service.spec.ts`:

```ts
describe('rewriteArticle', () => {
  const model = (overrides: Record<string, unknown> = {}) => ({
    id: 'model-1',
    protocol: 'openai_compatible',
    name: '改写模型',
    modelId: 'rewrite-model',
    baseUrl: 'https://api.example.com/v1',
    apiKeyEncrypted: crypto.encrypt('sk-real-rewrite-key-abcdefgh'),
    status: 'active',
    purposes: ['rewrite'],
    createdAt: new Date('2026-01-01'),
    ...overrides,
  })
  const mockFetchMarkdown = (markdown: string) => {
    fetchSpy.mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: markdown } }] }),
    } as never)
  }
  const input = {
    articleId: 'article-1',
    markdown: '# 原文',
    instruction: '把标题改得更具体',
    materials: [{ title: '素材 A', summary: '摘要', excerpt: '正文摘录', sourceUrl: null }],
    style: { id: 'style-1', name: '简洁', prompt: '短句，结论先行' },
  }

  it('uses only active rewrite/general models in auto mode', async () => {
    prisma.modelConfig.findMany.mockResolvedValue([
      model({ id: 'summarize', purposes: ['summarize'] }),
      model({ id: 'rewrite', purposes: ['rewrite'] }),
    ])
    mockFetchMarkdown('# 新标题\n\n原文')
    await expect(service.rewriteArticle(input)).resolves.toMatchObject({
      markdown: '# 新标题\n\n原文',
      modelConfigId: 'rewrite',
    })
  })

  it('rejects an explicit disabled or incompatible model without fallback', async () => {
    prisma.modelConfig.findUnique.mockResolvedValue(
      model({ id: 'disabled', status: 'disabled', purposes: ['rewrite'] }),
    )
    await expect(
      service.rewriteArticle({ ...input, modelId: 'disabled' }),
    ).rejects.toThrow('所选模型不可用于文章改写')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('throws when every automatic candidate fails instead of returning fake prose', async () => {
    prisma.modelConfig.findMany.mockResolvedValue([
      model({ id: 'rewrite', purposes: ['rewrite'] }),
    ])
    fetchSpy.mockRejectedValue(new Error('offline'))
    await expect(service.rewriteArticle(input)).rejects.toThrow('AI 改写失败')
  })
})

it('keeps legacy draft generation Markdown-only', async () => {
  prisma.modelConfig.findMany.mockResolvedValue([])
  const result = await service.generateArticle({
    articleId: 'article-1',
    title: 'Markdown 草稿',
    materialTitles: '素材 A',
  })
  expect(result.body).toContain('# Markdown 草稿')
  expect(result.body).not.toMatch(/<h\d|<p|<ul/i)
})
```

Reuse the suite's existing Prisma/Crypto mocks and `fetchSpy` shown above.

- [ ] **Step 2: Run the AI service test and verify it fails**

Run:

```bash
cd apps/api
npx jest src/modules/ai/ai.service.spec.ts --runInBand
```

Expected: FAIL because `rewriteArticle` does not exist.

- [ ] **Step 3: Add rewrite input/result types and strict candidate resolution**

Add to `ai.service.ts`:

```ts
export interface RewriteArticleInput {
  articleId: string
  markdown: string
  instruction: string
  modelId?: string | null
  materials: {
    title: string
    summary?: string | null
    excerpt?: string | null
    sourceUrl?: string | null
  }[]
  style?: { id: string; name: string; prompt: string } | null
}

export interface RewriteArticleResult {
  markdown: string
  modelConfigId: string
}

private supportsPurpose(model: { purposes?: unknown }, purpose: ModelPurpose): boolean {
  const purposes = Array.isArray(model.purposes) ? model.purposes : []
  return purposes.includes(purpose) || purposes.includes(ModelPurpose.General)
}

private async resolveRewriteCandidates(explicitId?: string | null) {
  if (explicitId) {
    const selected = await this.prisma.modelConfig.findUnique({ where: { id: explicitId } })
    if (
      !selected ||
      selected.status !== 'active' ||
      !this.supportsPurpose(selected, ModelPurpose.Rewrite) ||
      !this.isRealKey(selected.apiKeyEncrypted)
    ) {
      throw new BadRequestException('所选模型不可用于文章改写')
    }
    return [selected]
  }
  const active = await this.prisma.modelConfig.findMany({ where: { status: 'active' } })
  return active.filter(
    (item) =>
      this.supportsPurpose(item, ModelPurpose.Rewrite) &&
      this.isRealKey(item.apiKeyEncrypted),
  )
}
```

Import `BadRequestException` and `ModelPurpose` from their existing modules/shared package.

- [ ] **Step 4: Implement the Markdown-only model call**

Add to `AIService`:

```ts
async rewriteArticle(input: RewriteArticleInput): Promise<RewriteArticleResult> {
  const candidates = await this.resolveRewriteCandidates(input.modelId)
  if (!candidates.length) throw new BadRequestException('没有可用的文章改写模型')

  const materialContext = input.materials
    .slice(0, 12)
    .map((item, index) =>
      [
        `${index + 1}. ${item.title}`,
        item.summary ? `摘要：${item.summary.slice(0, 500)}` : '',
        item.excerpt ? `摘录：${item.excerpt.slice(0, 1500)}` : '',
        item.sourceUrl ? `来源：${item.sourceUrl}` : '',
      ].filter(Boolean).join('\n'),
    )
    .join('\n\n')
  const prompt = [
    '你是文章改写助手。请严格根据用户指令修改给定文章。',
    '只返回修改后的完整 Markdown，不要解释，不要使用包裹全文的代码围栏。',
    '不得编造素材中没有的事实；无法确认时保留原文或明确表达不确定。',
    input.style ? `写作风格「${input.style.name}」：${input.style.prompt}` : '',
    materialContext ? `引用素材：\n${materialContext}` : '引用素材：无',
    `用户指令：${input.instruction}`,
    `当前文章：\n${input.markdown}`,
  ].filter(Boolean).join('\n\n')

  let lastError: unknown
  for (const candidate of candidates) {
    try {
      const markdown = (await this.callModelText(candidate, prompt, 4000))
        .trim()
        .replace(/^```(?:markdown|md)?\s*/i, '')
        .replace(/\s*```$/, '')
        .trim()
      if (!markdown) throw new Error('模型返回为空')
      return { markdown, modelConfigId: candidate.id }
    } catch (error) {
      lastError = error
      if (input.modelId) break
    }
  }
  throw new BadRequestException(
    `AI 改写失败：${lastError instanceof Error ? lastError.message : '未知错误'}`,
  )
}
```

Do not reuse `mockGenerate()` for rewrite failures. Preserve draft-generation routing and degraded-state behavior, changing only its output format to Markdown.

Also change the existing `buildPrompt()` output requirement to “返回完整 Markdown，使用 `#`/`##` 标题、列表、引用和代码围栏；不要输出 HTML 标签或包裹全文的代码围栏”。Replace `mockGenerate()`'s HTML array with:

```ts
const body = [
  `# ${title}`,
  '',
  `基于引用素材${ctx.materialTitles ? `（${ctx.materialTitles}）` : ''}生成的内容草稿。`,
  '',
  '## 正文',
  '',
  ctx.strategyPrompt ? `内容策略：${ctx.strategyPrompt}` : '',
  ctx.stylePrompt ? `风格要求：${ctx.stylePrompt}` : '',
  '这里是 AI 生成的正文。接入真实模型后，将根据素材、策略与风格生成完整正文。',
  ctx.instruction ? `用户补充要求：${ctx.instruction}` : '',
].filter(Boolean).join('\n')
```

Update existing AI service assertions that expected HTML so every draft `ArticleVersion.body` remains Markdown.

- [ ] **Step 5: Run tests and commit**

Run:

```bash
cd apps/api
npx jest src/modules/ai/ai.service.spec.ts --runInBand
```

Expected: PASS.

```bash
git add apps/api/src/modules/ai/ai.service.ts apps/api/src/modules/ai/ai.service.spec.ts
git commit -m "feat(ai): add strict markdown rewrite" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 5: Save article style and expose recoverable assistant state

**Files:**

- Modify: `apps/api/src/modules/workbench/dto/save-workbench.dto.ts`
- Modify: `apps/api/src/modules/workbench/workbench.service.ts`
- Modify: `apps/api/src/modules/workbench/workbench.service.spec.ts`

- [ ] **Step 1: Write failing style-save and assistant-state tests**

Add to `workbench.service.spec.ts`:

```ts
const article = (overrides: Record<string, unknown> = {}) => ({
  ...articleRecord,
  ...overrides,
})
const messageRecord = (overrides: Record<string, unknown> = {}) => ({
  id: 'message-1',
  role: 'assistant',
  content: '已生成修改',
  status: 'success',
  proposalId: 'proposal-1',
  errorMessage: null,
  createdAt: new Date(),
  ...overrides,
})
const proposalRecord = (overrides: Record<string, unknown> = {}) => ({
  id: 'proposal-1',
  articleId: 'article-1',
  baseBodyHash: hashMarkdown('# 原文'),
  baseUpdatedAt: new Date(),
  baseMarkdown: '# 原文',
  proposedMarkdown: '# 新标题\n\n原文',
  diffBlocks: buildRewriteBlocks('# 原文', '# 新标题\n\n原文'),
  styleId: null,
  modelConfigId: 'model-1',
  generationTraceId: 'trace-1',
  status: 'pending',
  appliedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
})

it('saves an active article style', async () => {
  prisma.article.findUnique.mockResolvedValue(article())
  prisma.styleProfile.findUnique.mockResolvedValue({ id: 'style-1', status: 'active' })
  prisma.article.update.mockResolvedValue(article({ styleId: 'style-1' }))
  await service.save('article-1', { styleId: 'style-1' })
  expect(prisma.article.update).toHaveBeenCalledWith(
    expect.objectContaining({ data: expect.objectContaining({ styleId: 'style-1' }) }),
  )
})

it('rejects disabled styles', async () => {
  prisma.article.findUnique.mockResolvedValue(article())
  prisma.styleProfile.findUnique.mockResolvedValue({ id: 'style-1', status: 'disabled' })
  await expect(service.save('article-1', { styleId: 'style-1' })).rejects.toThrow(
    '所选风格不可用',
  )
})

it('restores messages and the latest pending proposal', async () => {
  prisma.article.findUnique.mockResolvedValue(article())
  prisma.articleAiConversation.findUnique.mockResolvedValue({
    messages: [messageRecord()],
  })
  prisma.articleRewriteProposal.findFirst.mockResolvedValue(proposalRecord())
  await expect(service.getAssistantState('article-1')).resolves.toMatchObject({
    messages: [expect.objectContaining({ role: 'assistant' })],
    pendingProposal: expect.objectContaining({ status: 'pending' }),
  })
})
```

Extend the local Prisma mock with:

```ts
styleProfile: { findUnique: jest.fn() },
articleAiConversation: { findUnique: jest.fn(), upsert: jest.fn() },
articleAiMessage: { create: jest.fn() },
articleRewriteProposal: {
  findFirst: jest.fn(),
  findUnique: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  updateMany: jest.fn(),
},
```

Add `rewriteArticle: jest.fn()` to `aiMock`, and import `hashMarkdown`/`buildRewriteBlocks` at the top of the spec.

- [ ] **Step 2: Run the focused workbench test and verify it fails**

Run:

```bash
cd apps/api
npx jest src/modules/workbench/workbench.service.spec.ts --runInBand
```

Expected: FAIL on missing `styleId` DTO support and `getAssistantState`.

- [ ] **Step 3: Extend save validation and persistence**

Add to `SaveWorkbenchDto`:

```ts
@IsOptional()
@IsString()
styleId?: string | null
```

Before `article.update()` in `WorkbenchService.save()`:

```ts
if (dto.styleId) {
  const style = await this.prisma.styleProfile.findUnique({ where: { id: dto.styleId } })
  if (!style || style.status !== 'active') {
    throw new BadRequestException({ message: '所选风格不可用', field: 'styleId' })
  }
}
```

Add this field to the update data in both `save()` and `complete()`:

```ts
styleId: dto.styleId !== undefined ? dto.styleId : existing.styleId,
```

For `complete()`, load the existing article first so the same validation and fallback apply instead of relying on `update()` to raise an unstructured not-found error.

Update the existing “complete 有标题正文” test to mock `prisma.article.findUnique.mockResolvedValue(articleRecord)` before `article.update`, because completion now validates the current article and style.

- [ ] **Step 4: Add assistant-state recovery**

Add to `WorkbenchService`:

```ts
async getAssistantState(articleId: string) {
  const article = await this.prisma.article.findUnique({ where: { id: articleId } })
  if (!article) throw new NotFoundException('文章不存在')
  const [conversation, pendingProposal] = await Promise.all([
    this.prisma.articleAiConversation.findUnique({
      where: { articleId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    }),
    this.prisma.articleRewriteProposal.findFirst({
      where: { articleId, status: 'pending' },
      orderBy: { createdAt: 'desc' },
    }),
  ])
  return {
    messages: conversation?.messages ?? [],
    pendingProposal: pendingProposal
      ? { ...pendingProposal, diffBlocks: Array.isArray(pendingProposal.diffBlocks) ? pendingProposal.diffBlocks : [] }
      : null,
  }
}
```

- [ ] **Step 5: Run tests and commit**

Run:

```bash
cd apps/api
npx jest src/modules/workbench/workbench.service.spec.ts --runInBand
```

Expected: PASS.

```bash
git add apps/api/src/modules/workbench/dto/save-workbench.dto.ts apps/api/src/modules/workbench/workbench.service.ts apps/api/src/modules/workbench/workbench.service.spec.ts
git commit -m "feat(workbench): persist style and assistant state" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 6: Create AI rewrite proposals and conversation messages

**Files:**

- Create: `apps/api/src/modules/workbench/dto/create-rewrite-proposal.dto.ts`
- Modify: `apps/api/src/modules/workbench/workbench.service.ts`
- Modify: `apps/api/src/modules/workbench/workbench.service.spec.ts`

- [ ] **Step 1: Write failing proposal creation tests**

Add cases that assert all four guarantees:

```ts
it('creates a proposal without changing Article.body', async () => {
  prisma.article.findUnique.mockResolvedValue(article({ body: '# 原文', styleId: 'style-1' }))
  prisma.articleAiConversation.upsert.mockResolvedValue({ id: 'conversation-1' })
  prisma.styleProfile.findUnique.mockResolvedValue({
    id: 'style-1', name: '简洁', prompt: '短句', status: 'active',
  })
  ai.rewriteArticle.mockResolvedValue({ markdown: '# 新标题\n\n原文', modelConfigId: 'model-1' })
  prisma.generationTrace.create.mockResolvedValue({ id: 'trace-1' })
  prisma.articleRewriteProposal.create.mockResolvedValue(proposalRecord())

  await service.createRewriteProposal('article-1', {
    instruction: '修改标题',
    baseBodyHash: hashMarkdown('# 原文'),
  })

  expect(ai.rewriteArticle).toHaveBeenCalledWith(expect.objectContaining({
    markdown: '# 原文',
    materials: expect.any(Array),
    style: expect.objectContaining({ id: 'style-1' }),
  }))
  expect(prisma.article.update).not.toHaveBeenCalled()
  expect(prisma.articleVersion.create).not.toHaveBeenCalled()
})

it('records a failed assistant message and trace without a proposal', async () => {
  prisma.article.findUnique.mockResolvedValue(article({ body: '# 原文', styleId: null }))
  prisma.articleAiConversation.upsert.mockResolvedValue({ id: 'conversation-1' })
  prisma.articleAiMessage.create.mockResolvedValue(messageRecord())
  prisma.generationTrace.create.mockResolvedValue({ id: 'failed-trace' })
  ai.rewriteArticle.mockRejectedValue(new BadRequestException('AI 改写失败：offline'))

  await expect(service.createRewriteProposal('article-1', {
    instruction: '修改标题',
    baseBodyHash: hashMarkdown('# 原文'),
  })).rejects.toThrow('AI 改写失败')

  expect(prisma.articleAiMessage.create).toHaveBeenNthCalledWith(1, expect.objectContaining({
    data: expect.objectContaining({ role: 'user', content: '修改标题' }),
  }))
  expect(prisma.articleAiMessage.create).toHaveBeenLastCalledWith(expect.objectContaining({
    data: expect.objectContaining({ role: 'assistant', status: 'failed' }),
  }))
  expect(prisma.generationTrace.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ status: GenerationStatus.Failed }),
  }))
  expect(prisma.articleRewriteProposal.create).not.toHaveBeenCalled()
})

it('rejects stale client hashes before calling AI', async () => {
  prisma.article.findUnique.mockResolvedValue(article({ body: '# 当前正文' }))
  await expect(service.createRewriteProposal('article-1', {
    instruction: '修改',
    baseBodyHash: hashMarkdown('# 旧正文'),
  })).rejects.toThrow('文章内容已变化')
  expect(ai.rewriteArticle).not.toHaveBeenCalled()
})

it('requires the current pending proposal to be handled first', async () => {
  prisma.article.findUnique.mockResolvedValue(article({ body: '# 原文' }))
  prisma.articleRewriteProposal.findFirst.mockResolvedValue(proposalRecord())
  await expect(service.createRewriteProposal('article-1', {
    instruction: '再次修改',
    baseBodyHash: hashMarkdown('# 原文'),
  })).rejects.toThrow('请先处理当前改稿提案')
  expect(ai.rewriteArticle).not.toHaveBeenCalled()
})
```

The failure test must explicitly assert that the user message remains saved so the typed instruction is recoverable after refresh.

- [ ] **Step 2: Run the workbench test and verify it fails**

Run:

```bash
cd apps/api
npx jest src/modules/workbench/workbench.service.spec.ts --runInBand
```

Expected: FAIL because proposal creation is missing.

- [ ] **Step 3: Add the validated request DTO**

Create `create-rewrite-proposal.dto.ts`:

```ts
import { IsOptional, IsString, Length } from 'class-validator'

export class CreateRewriteProposalDto {
  @IsString()
  @Length(1, 4000)
  instruction!: string

  @IsOptional()
  @IsString()
  modelId?: string

  @IsString()
  @Length(64, 64)
  baseBodyHash!: string
}
```

- [ ] **Step 4: Implement proposal creation**

Add `createRewriteProposal()` to `WorkbenchService` with this exact sequence:

```ts
async createRewriteProposal(articleId: string, dto: CreateRewriteProposalDto) {
  const article = await this.prisma.article.findUnique({
    where: { id: articleId },
    include: workbenchInclude,
  })
  if (!article) throw new NotFoundException('文章不存在')
  if (article.status === ArticleStatus.Archived) throw new BadRequestException('归档文章不能使用 AI 改写')
  const baseMarkdown = normalizeMarkdown(article.body ?? '')
  if (hashMarkdown(baseMarkdown) !== dto.baseBodyHash) {
    throw new ConflictException('文章内容已变化，请刷新后重试')
  }
  const pending = await this.prisma.articleRewriteProposal.findFirst({
    where: { articleId, status: 'pending' },
    select: { id: true },
  })
  if (pending) throw new ConflictException('请先处理当前改稿提案')
  const conversation = await this.prisma.articleAiConversation.upsert({
    where: { articleId },
    update: {},
    create: { articleId },
  })
  await this.prisma.articleAiMessage.create({
    data: { conversationId: conversation.id, role: 'user', content: dto.instruction },
  })

  const style = article.styleId
    ? await this.prisma.styleProfile.findUnique({ where: { id: article.styleId } })
    : null
  const materials = article.materials.map(({ material }) => ({
    title: material.title,
    summary: material.aiSummary ?? material.description,
    excerpt: (material.body ?? '').slice(0, 1500),
    sourceUrl: material.originalUrl,
  }))

  try {
    const result = await this.ai.rewriteArticle({
      articleId,
      markdown: baseMarkdown,
      instruction: dto.instruction,
      modelId: dto.modelId,
      materials,
      style: style?.status === 'active'
        ? { id: style.id, name: style.name, prompt: style.prompt }
        : null,
    })
    const diffBlocks = buildRewriteBlocks(baseMarkdown, result.markdown)
    const trace = await this.prisma.generationTrace.create({
      data: {
        targetType: GenerationTargetType.Article,
        targetId: articleId,
        action: GenerationAction.Rewrite,
        modelConfigId: result.modelConfigId,
        requestSnapshot: {
          instruction: dto.instruction,
          baseBodyHash: dto.baseBodyHash,
          materialIds: article.materials.map(({ materialId }) => materialId),
          styleId: style?.id ?? null,
          stylePrompt: style?.prompt ?? null,
        },
        responseSnapshot: { bodyLength: result.markdown.length, blockCount: diffBlocks.length },
        status: GenerationStatus.Success,
      },
    })
    const proposal = await this.prisma.articleRewriteProposal.create({
      data: {
        articleId,
        baseBodyHash: dto.baseBodyHash,
        baseUpdatedAt: article.updatedAt,
        baseMarkdown,
        proposedMarkdown: result.markdown,
        diffBlocks,
        styleId: style?.id ?? null,
        modelConfigId: result.modelConfigId,
        generationTraceId: trace.id,
      },
    })
    await this.prisma.articleAiMessage.create({
      data: {
        conversationId: conversation.id,
        role: 'assistant',
        content: `已生成 ${diffBlocks.filter((b) => b.changeType !== 'unchanged').length} 个变化块，请审阅。`,
        proposalId: proposal.id,
        contextSnapshot: { styleId: style?.id ?? null, modelId: result.modelConfigId },
      },
    })
    return { ...proposal, diffBlocks }
  } catch (error) {
    await this.recordRewriteFailure(articleId, conversation.id, dto, error)
    throw error
  }
}
```

Import `ConflictException`, the DTO and the three Markdown helper functions. Add this private method:

```ts
private async recordRewriteFailure(
  articleId: string,
  conversationId: string,
  dto: CreateRewriteProposalDto,
  error: unknown,
) {
  const errorMessage = error instanceof Error
    ? error.message.slice(0, 1000)
    : 'AI 改写失败'
  await this.prisma.generationTrace.create({
    data: {
      targetType: GenerationTargetType.Article,
      targetId: articleId,
      action: GenerationAction.Rewrite,
      modelConfigId: dto.modelId ?? null,
      requestSnapshot: {
        instruction: dto.instruction,
        baseBodyHash: dto.baseBodyHash,
      },
      status: GenerationStatus.Failed,
      errorMessage,
    },
  })
  await this.prisma.articleAiMessage.create({
    data: {
      conversationId,
      role: 'assistant',
      content: '本次改稿失败，请检查模型配置后重试。',
      status: 'failed',
      errorMessage,
    },
  })
}
```

- [ ] **Step 5: Run tests and commit**

Run:

```bash
cd apps/api
npx jest src/modules/workbench/workbench.service.spec.ts src/modules/workbench/markdown-rewrite.spec.ts --runInBand
```

Expected: PASS.

```bash
git add apps/api/src/modules/workbench/dto/create-rewrite-proposal.dto.ts apps/api/src/modules/workbench/workbench.service.ts apps/api/src/modules/workbench/workbench.service.spec.ts
git commit -m "feat(workbench): create ai rewrite proposals" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 7: Apply or reject proposals transactionally

**Files:**

- Create: `apps/api/src/modules/workbench/dto/apply-rewrite-proposal.dto.ts`
- Modify: `apps/api/src/modules/workbench/workbench.service.ts`
- Modify: `apps/api/src/modules/workbench/workbench.service.spec.ts`

- [ ] **Step 1: Write failing transactional application tests**

Add cases for partial apply, all-reject, conflict and rollback:

```ts
it('applies accepted blocks once and creates one ai_rewrite version', async () => {
  const proposal = proposalRecord({
    baseMarkdown: '# 标题\n\n旧段落',
    diffBlocks: buildRewriteBlocks('# 标题\n\n旧段落', '# 新标题\n\n新段落'),
  })
  prisma.$transaction.mockImplementation(async (fn) => fn(prisma))
  prisma.articleRewriteProposal.findUnique.mockResolvedValue(proposal)
  prisma.article.findUnique.mockResolvedValue(article({
    body: proposal.baseMarkdown,
    updatedAt: proposal.baseUpdatedAt,
  }))
  prisma.article.update.mockResolvedValue(article({ body: '# 新标题\n\n旧段落' }))
  prisma.articleVersion.create.mockResolvedValue({ id: 'version-1' })
  const accepted = [proposal.diffBlocks[0].id]

  const result = await service.applyRewriteProposal('article-1', proposal.id, {
    acceptedBlockIds: accepted,
    baseBodyHash: proposal.baseBodyHash,
  })

  expect(prisma.articleVersion.create).toHaveBeenCalledTimes(1)
  expect(prisma.articleVersion.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ source: ArticleVersionSource.AiRewrite }),
  }))
  expect(result.versionId).toBe('version-1')
})

it('returns conflict when the current body hash differs', async () => {
  const proposal = proposalRecord({
    baseMarkdown: '# 旧',
    baseBodyHash: hashMarkdown('# 旧'),
    diffBlocks: buildRewriteBlocks('# 旧', '# 候选'),
  })
  prisma.$transaction.mockImplementation(async (fn) => fn(prisma))
  prisma.articleRewriteProposal.findUnique.mockResolvedValue(proposal)
  prisma.article.findUnique.mockResolvedValue(article({ body: '# 新' }))

  await expect(service.applyRewriteProposal('article-1', proposal.id, {
    acceptedBlockIds: proposal.diffBlocks.map((block) => block.id),
    baseBodyHash: proposal.baseBodyHash,
  })).rejects.toThrow('文章内容已变化')

  expect(prisma.article.update).not.toHaveBeenCalled()
  expect(prisma.articleVersion.create).not.toHaveBeenCalled()
  expect(prisma.articleRewriteProposal.update).not.toHaveBeenCalled()
})

it('rejecting a proposal never updates the article', async () => {
  prisma.articleRewriteProposal.updateMany.mockResolvedValue({ count: 1 })
  await expect(
    service.rejectRewriteProposal('article-1', 'proposal-1'),
  ).resolves.toEqual({ rejected: true })
  expect(prisma.articleRewriteProposal.updateMany).toHaveBeenCalledWith({
    where: { id: 'proposal-1', articleId: 'article-1', status: 'pending' },
    data: { status: 'rejected' },
  })
  expect(prisma.article.update).not.toHaveBeenCalled()
})
```

Mock `$transaction` with a callback, not the current array-only behavior, and keep existing transaction tests working.

- [ ] **Step 2: Run the focused test and verify it fails**

Run:

```bash
cd apps/api
npx jest src/modules/workbench/workbench.service.spec.ts --runInBand
```

Expected: FAIL because apply/reject methods are missing.

- [ ] **Step 3: Add the apply DTO**

Create `apply-rewrite-proposal.dto.ts`:

```ts
import { ArrayUnique, IsArray, IsString, Length } from 'class-validator'

export class ApplyRewriteProposalDto {
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  acceptedBlockIds!: string[]

  @IsString()
  @Length(64, 64)
  baseBodyHash!: string
}
```

- [ ] **Step 4: Implement apply and reject**

Add to `WorkbenchService`:

```ts
async applyRewriteProposal(
  articleId: string,
  proposalId: string,
  dto: ApplyRewriteProposalDto,
) {
  const applied = await this.prisma.$transaction(async (tx) => {
    const proposal = await tx.articleRewriteProposal.findUnique({ where: { id: proposalId } })
    if (!proposal || proposal.articleId !== articleId) throw new NotFoundException('改稿提案不存在')
    if (proposal.status !== 'pending') throw new BadRequestException('改稿提案已处理')
    const article = await tx.article.findUnique({ where: { id: articleId } })
    if (!article) throw new NotFoundException('文章不存在')
    if (
      dto.baseBodyHash !== proposal.baseBodyHash ||
      hashMarkdown(article.body ?? '') !== proposal.baseBodyHash ||
      article.updatedAt.getTime() !== proposal.baseUpdatedAt.getTime()
    ) {
      throw new ConflictException('文章内容已变化，请基于最新正文重新生成')
    }
    const blocks = proposal.diffBlocks as unknown as RewriteDiffBlock[]
    const body = assembleRewrite(blocks, dto.acceptedBlockIds)
    const updated = await tx.article.update({
      where: { id: articleId },
      data: { body, status: ArticleStatus.Draft },
      include: workbenchInclude,
    })
    const version = await tx.articleVersion.create({
      data: {
        articleId,
        title: updated.title,
        body,
        source: ArticleVersionSource.AiRewrite,
        generationTraceId: proposal.generationTraceId,
      },
    })
    await tx.articleRewriteProposal.update({
      where: { id: proposalId },
      data: { status: 'applied', appliedAt: new Date() },
    })
    return { updated, versionId: version.id }
  })
  await this.operationLogs.record({
    actorType: OperationActorType.Ai,
    module: 'workbench',
    action: 'apply_rewrite',
    targetType: 'article',
    targetId: articleId,
    metadata: { proposalId, versionId: applied.versionId },
    summary: '应用 AI 改稿提案',
  })
  return { workbench: await this.resolveView(applied.updated), versionId: applied.versionId }
}

async rejectRewriteProposal(articleId: string, proposalId: string) {
  const result = await this.prisma.articleRewriteProposal.updateMany({
    where: { id: proposalId, articleId, status: 'pending' },
    data: { status: 'rejected' },
  })
  if (result.count !== 1) throw new BadRequestException('改稿提案不存在或已处理')
  return { rejected: true }
}
```

If the transaction or operation log mocks expose type mismatches, type the test transaction client as `Prisma.TransactionClient`; do not weaken production code with `any`.

- [ ] **Step 5: Run tests and commit**

Run:

```bash
cd apps/api
npx jest src/modules/workbench/workbench.service.spec.ts src/modules/workbench/markdown-rewrite.spec.ts --runInBand
```

Expected: PASS, including rollback assertions.

```bash
git add apps/api/src/modules/workbench/dto/apply-rewrite-proposal.dto.ts apps/api/src/modules/workbench/workbench.service.ts apps/api/src/modules/workbench/workbench.service.spec.ts
git commit -m "feat(workbench): review and apply rewrite proposals" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 8: Expose proposal APIs and web client methods

**Files:**

- Modify: `apps/api/src/modules/workbench/workbench.controller.ts`
- Modify: `apps/web/src/services/workbench.api.ts`

- [ ] **Step 1: Add a failing API contract test to the existing API E2E suite**

Append a focused describe block to `apps/api/test/app.e2e-spec.ts` using the suite's existing app and request client:

```ts
// Add `ValidationPipe` to the @nestjs/common import, then before `app.init()`:
app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }))

describe('Workbench rewrite routes', () => {
  it('validates rewrite instruction and body hash', () => {
    return request(app.getHttpServer())
      .post('/workbench/articles/missing/rewrite-proposals')
      .send({ instruction: '', baseBodyHash: 'short' })
      .expect(400)
  })
})
```

- [ ] **Step 2: Run the E2E test and verify it fails with route-not-found behavior**

Run:

```bash
cd apps/api
npx jest --config test/jest-e2e.json test/app.e2e-spec.ts --runInBand
```

Expected: FAIL because the POST route is not registered as a validated workbench route.

- [ ] **Step 3: Add controller routes**

Import the two DTOs and add:

```ts
@Get(':articleId/assistant')
getAssistant(@Param('articleId') articleId: string) {
  return this.service.getAssistantState(articleId)
}

@Post(':articleId/rewrite-proposals')
createRewriteProposal(
  @Param('articleId') articleId: string,
  @Body() dto: CreateRewriteProposalDto,
) {
  return this.service.createRewriteProposal(articleId, dto)
}

@Get(':articleId/rewrite-proposals/:proposalId')
getRewriteProposal(
  @Param('articleId') articleId: string,
  @Param('proposalId') proposalId: string,
) {
  return this.service.getRewriteProposal(articleId, proposalId)
}

@Post(':articleId/rewrite-proposals/:proposalId/apply')
applyRewriteProposal(
  @Param('articleId') articleId: string,
  @Param('proposalId') proposalId: string,
  @Body() dto: ApplyRewriteProposalDto,
) {
  return this.service.applyRewriteProposal(articleId, proposalId, dto)
}

@Post(':articleId/rewrite-proposals/:proposalId/reject')
rejectRewriteProposal(
  @Param('articleId') articleId: string,
  @Param('proposalId') proposalId: string,
) {
  return this.service.rejectRewriteProposal(articleId, proposalId)
}
```

Implement `getRewriteProposal()` as a scoped `findFirst({ where: { id: proposalId, articleId } })` that normalizes `diffBlocks` to an array and throws `NotFoundException` otherwise.

- [ ] **Step 4: Add typed web client methods**

Update imports in `workbench.api.ts` and add:

```ts
getAssistant: (articleId: string) =>
  http.get<WorkbenchAssistantState>(`/workbench/articles/${articleId}/assistant`),
createRewriteProposal: (articleId: string, payload: CreateRewriteProposalPayload) =>
  http.post<ArticleRewriteProposal>(
    `/workbench/articles/${articleId}/rewrite-proposals`,
    payload,
  ),
getRewriteProposal: (articleId: string, proposalId: string) =>
  http.get<ArticleRewriteProposal>(
    `/workbench/articles/${articleId}/rewrite-proposals/${proposalId}`,
  ),
applyRewriteProposal: (
  articleId: string,
  proposalId: string,
  payload: ApplyRewriteProposalPayload,
) => http.post<ApplyRewriteProposalResult>(
  `/workbench/articles/${articleId}/rewrite-proposals/${proposalId}/apply`,
  payload,
),
rejectRewriteProposal: (articleId: string, proposalId: string) =>
  http.post<{ rejected: boolean }>(
    `/workbench/articles/${articleId}/rewrite-proposals/${proposalId}/reject`,
  ),
```

- [ ] **Step 5: Run API tests and both builds**

Run:

```bash
cd apps/api
npx jest --config test/jest-e2e.json test/app.e2e-spec.ts --runInBand
npx nest build
cd ../..
npm run build --workspace @vibe-scribe/web
```

Expected: route validation test PASS and both builds succeed.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/modules/workbench/workbench.controller.ts apps/api/test/app.e2e-spec.ts apps/web/src/services/workbench.api.ts
git commit -m "feat(workbench): expose rewrite proposal api" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 9: Add review-state and autosave utilities

**Files:**

- Create: `apps/web/src/utils/rewriteReview.ts`
- Create: `apps/web/src/utils/rewriteReview.spec.ts`
- Create: `apps/web/src/composables/useWorkbenchAutosave.ts`
- Create: `apps/web/src/composables/useWorkbenchAutosave.spec.ts`

- [ ] **Step 1: Write failing review-state tests**

Create `rewriteReview.spec.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { createReviewState, resolveReviewMarkdown, setAllDecisions } from './rewriteReview'
import type { RewriteDiffBlock } from '@vibe-scribe/shared'

const blocks: RewriteDiffBlock[] = [
  { id: 'same', kind: 'paragraph', changeType: 'unchanged', originalMarkdown: '保留', proposedMarkdown: '保留' },
  { id: 'title', kind: 'heading', changeType: 'modified', originalMarkdown: '# 旧', proposedMarkdown: '# 新' },
  { id: 'add', kind: 'paragraph', changeType: 'added', originalMarkdown: '', proposedMarkdown: '新增' },
]

describe('rewrite review state', () => {
  it('starts changed blocks as pending', () => {
    expect(createReviewState(blocks)).toEqual({ title: 'pending', add: 'pending' })
  })

  it('renders rejected pending blocks from original markdown', () => {
    expect(resolveReviewMarkdown(blocks, { title: 'accepted', add: 'rejected' }))
      .toBe('保留\n\n# 新')
  })

  it('changes only pending decisions when applying a bulk action', () => {
    expect(setAllDecisions({ title: 'rejected', add: 'pending' }, 'accepted'))
      .toEqual({ title: 'rejected', add: 'accepted' })
  })
})
```

- [ ] **Step 2: Write failing autosave state tests**

Create `useWorkbenchAutosave.spec.ts` with fake timers:

```ts
import { describe, expect, it, vi } from 'vitest'
import { createAutosaveController } from './useWorkbenchAutosave'

describe('workbench autosave', () => {
  it('does not save while hydrating or applying remote content', async () => {
    vi.useFakeTimers()
    const save = vi.fn().mockResolvedValue(undefined)
    const controller = createAutosaveController(save, 1000)
    controller.pause('hydrate')
    controller.schedule()
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).not.toHaveBeenCalled()
    controller.resume('hydrate')
    controller.pause('remote-apply')
    controller.schedule()
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).not.toHaveBeenCalled()
  })

  it('coalesces edits and reports saved state', async () => {
    vi.useFakeTimers()
    const save = vi.fn().mockResolvedValue(undefined)
    const controller = createAutosaveController(save, 1000)
    controller.schedule()
    controller.schedule()
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(1)
    expect(controller.status.value).toBe('saved')
  })

  it('flushes a pending edit before an AI request', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const controller = createAutosaveController(save, 1000)
    controller.schedule()
    await controller.flush()
    expect(save).toHaveBeenCalledTimes(1)
    expect(controller.status.value).toBe('saved')
  })
})
```

- [ ] **Step 3: Run the focused web tests and verify they fail**

Run:

```bash
npm run test --workspace @vibe-scribe/web -- rewriteReview.spec.ts useWorkbenchAutosave.spec.ts
```

Expected: FAIL because both modules are missing.

- [ ] **Step 4: Implement review-state functions**

Create `rewriteReview.ts`:

```ts
import type { RewriteDiffBlock } from '@vibe-scribe/shared'

export type ReviewDecision = 'pending' | 'accepted' | 'rejected'
export type ReviewDecisionMap = Record<string, ReviewDecision>

export function createReviewState(blocks: RewriteDiffBlock[]): ReviewDecisionMap {
  return Object.fromEntries(
    blocks
      .filter((block) => block.changeType !== 'unchanged')
      .map((block) => [block.id, 'pending' as const]),
  )
}

export function setAllDecisions(
  state: ReviewDecisionMap,
  decision: Exclude<ReviewDecision, 'pending'>,
): ReviewDecisionMap {
  return Object.fromEntries(
    Object.entries(state).map(([id, current]) => [
      id,
      current === 'pending' ? decision : current,
    ]),
  )
}

export function acceptedBlockIds(state: ReviewDecisionMap): string[] {
  return Object.entries(state)
    .filter(([, decision]) => decision === 'accepted')
    .map(([id]) => id)
}

export function resolveReviewMarkdown(
  blocks: RewriteDiffBlock[],
  state: ReviewDecisionMap,
): string {
  return blocks
    .map((block) =>
      block.changeType === 'unchanged' || state[block.id] === 'accepted'
        ? block.proposedMarkdown
        : block.originalMarkdown,
    )
    .filter(Boolean)
    .join('\n\n')
    .trim()
}
```

- [ ] **Step 5: Implement the autosave controller and composable wrapper**

Create `useWorkbenchAutosave.ts`:

```ts
import { ref } from 'vue'

export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error'
export type AutosavePauseReason = 'hydrate' | 'remote-apply' | 'archived'

export function createAutosaveController(save: () => Promise<void>, delay = 1000) {
  const status = ref<AutosaveStatus>('idle')
  const paused = new Set<AutosavePauseReason>()
  let timer: ReturnType<typeof setTimeout> | undefined

  const cancel = () => {
    if (timer) clearTimeout(timer)
    timer = undefined
  }
  const schedule = () => {
    cancel()
    if (paused.size) return
    timer = setTimeout(async () => {
      status.value = 'saving'
      try {
        await save()
        status.value = 'saved'
      } catch {
        status.value = 'error'
      }
    }, delay)
  }
  const flush = async () => {
    cancel()
    if (paused.size) return
    status.value = 'saving'
    try {
      await save()
      status.value = 'saved'
    } catch (error) {
      status.value = 'error'
      throw error
    }
  }
  return {
    status,
    schedule,
    flush,
    cancel,
    pause: (reason: AutosavePauseReason) => { paused.add(reason); cancel() },
    resume: (reason: AutosavePauseReason) => { paused.delete(reason) },
    isPaused: () => paused.size > 0,
  }
}

export function useWorkbenchAutosave(save: () => Promise<void>, delay = 1000) {
  return createAutosaveController(save, delay)
}
```

- [ ] **Step 6: Run tests and commit**

Run:

```bash
npm run test --workspace @vibe-scribe/web -- rewriteReview.spec.ts useWorkbenchAutosave.spec.ts
```

Expected: PASS.

```bash
git add apps/web/src/utils/rewriteReview.ts apps/web/src/utils/rewriteReview.spec.ts apps/web/src/composables/useWorkbenchAutosave.ts apps/web/src/composables/useWorkbenchAutosave.spec.ts
git commit -m "feat(web): add rewrite review and autosave state" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 10: Add the Markdown editor and simultaneous preview

**Files:**

- Modify: `apps/web/package.json`
- Modify: `package-lock.json`
- Modify: `apps/web/src/main.ts`
- Create: `apps/web/src/components/workbench/MarkdownWorkspace.vue`

- [ ] **Step 1: Install the reviewed, pinned editor version**

Run:

```bash
npm install md-editor-v3@6.5.6 --workspace @vibe-scribe/web
```

Expected: only `apps/web/package.json` and root `package-lock.json` change. Confirm the resolved version is exactly `6.5.6`.

- [ ] **Step 2: Configure preview sanitization globally**

Add to `apps/web/src/main.ts` before mounting the app:

```ts
import { config as configureMarkdown, XSSPlugin } from 'md-editor-v3'
import 'md-editor-v3/lib/style.css'

configureMarkdown({
  markdownItPlugins(plugins) {
    return [...plugins, { type: 'xss', plugin: XSSPlugin, options: {} }]
  },
})
```

Use the library's built-in default whitelist. Do not add event attributes, scripts, iframes or arbitrary protocols to it.

- [ ] **Step 3: Create the controlled workspace component**

Create `MarkdownWorkspace.vue` with this public interface:

```vue
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { MdEditor, MdPreview } from 'md-editor-v3'

const props = defineProps<{
  modelValue: string
  disabled?: boolean
  reviewMarkdown?: string | null
  collapsed?: boolean
}>()
const emit = defineEmits<{
  'update:modelValue': [value: string]
  uploadImages: [files: File[], done: (urls: string[]) => void]
  togglePreview: []
}>()

const previewTheme = ref<'default' | 'github' | 'smart-blue'>('default')
const mobileTab = ref<'edit' | 'preview'>('edit')
const previewMarkdown = computed(() => props.reviewMarkdown ?? props.modelValue)
const editorPane = ref<HTMLElement | null>(null)
const previewPane = ref<HTMLElement | null>(null)
let editorScroller: HTMLElement | null = null
let syncing = false

function syncScroll(source: HTMLElement, target: HTMLElement) {
  if (syncing) return
  const sourceRange = source.scrollHeight - source.clientHeight
  const targetRange = target.scrollHeight - target.clientHeight
  if (sourceRange <= 0 || targetRange <= 0) return
  syncing = true
  target.scrollTop = (source.scrollTop / sourceRange) * targetRange
  requestAnimationFrame(() => { syncing = false })
}
function onEditorScroll() {
  if (editorScroller && previewPane.value) syncScroll(editorScroller, previewPane.value)
}
function onPreviewScroll() {
  if (editorScroller && previewPane.value) syncScroll(previewPane.value, editorScroller)
}
onMounted(async () => {
  await nextTick()
  editorScroller = editorPane.value?.querySelector<HTMLElement>('.cm-scroller') ?? null
  editorScroller?.addEventListener('scroll', onEditorScroll, { passive: true })
  previewPane.value?.addEventListener('scroll', onPreviewScroll, { passive: true })
})
onBeforeUnmount(() => {
  editorScroller?.removeEventListener('scroll', onEditorScroll)
  previewPane.value?.removeEventListener('scroll', onPreviewScroll)
})
</script>

<template>
  <section
    class="markdown-workspace"
    :class="{ 'preview-collapsed': collapsed }"
    data-testid="markdown-workspace"
  >
    <div class="mobile-tabs" role="tablist">
      <button @click="mobileTab = 'edit'">编辑</button>
      <button @click="mobileTab = 'preview'">预览</button>
    </div>
    <div class="markdown-panes">
      <div ref="editorPane" class="markdown-editor-pane" :class="{ 'mobile-hidden': mobileTab !== 'edit' }">
        <slot name="editor">
          <md-editor
            :model-value="modelValue"
            :preview="false"
            :disabled="disabled"
            language="zh-CN"
            @update:model-value="emit('update:modelValue', $event)"
            @on-upload-img="(files, callback) => emit('uploadImages', files, callback)"
          />
        </slot>
      </div>
      <div
        ref="previewPane"
        class="markdown-preview-pane"
        :class="{ 'mobile-hidden': mobileTab !== 'preview' }"
      >
        <header class="preview-toolbar">
          <button
            type="button"
            :aria-label="collapsed ? '展开实时预览' : '收起实时预览'"
            @click="emit('togglePreview')"
          >
            {{ collapsed ? '展开' : '收起' }}
          </button>
          <select v-model="previewTheme" aria-label="预览主题">
            <option value="default">默认</option>
            <option value="github">GitHub</option>
            <option value="smart-blue">蓝色</option>
          </select>
        </header>
        <md-preview
          id="workbench-preview"
          :model-value="previewMarkdown"
          :preview-theme="previewTheme"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.markdown-workspace,
.markdown-panes,
.markdown-editor-pane,
.markdown-preview-pane { min-height: 0; height: 100%; }
.markdown-panes { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.markdown-editor-pane { overflow: hidden; border-right: 1px solid var(--vs-border); }
.markdown-preview-pane { overflow: auto; background: #fff; }
.preview-toolbar { position: sticky; top: 0; z-index: 2; display: flex; justify-content: flex-end; gap: 8px; padding: 8px; background: var(--vs-glass-84); border-bottom: 1px solid var(--vs-border); }
.preview-collapsed .markdown-panes { grid-template-columns: minmax(0, 1fr) 48px; }
.preview-collapsed .markdown-preview-pane :deep(.md-editor-preview) { display: none; }
.preview-collapsed .preview-toolbar { height: 100%; align-items: flex-start; padding: 8px 6px; }
.preview-collapsed .preview-toolbar select { display: none; }
.mobile-tabs { display: none; }
:deep(.md-editor) { height: 100%; border: 0; border-radius: 0; }
@media (max-width: 900px) {
  .mobile-tabs { display: flex; }
  .markdown-panes { grid-template-columns: minmax(0, 1fr); }
  .mobile-hidden { display: none; }
  .markdown-editor-pane { border-right: 0; }
}
</style>
```

The `.cm-scroller` selector is part of the pinned editor version's CodeMirror DOM. Re-run the manual scroll check when upgrading `md-editor-v3`.

- [ ] **Step 4: Build and manually verify XSS behavior**

Run:

```bash
npm run build --workspace @vibe-scribe/web
```

Expected: build succeeds. In the component harness or workbench after Task 13, paste `<img src=x onerror="alert(1)">`; preview renders no executable `onerror` attribute.

- [ ] **Step 5: Commit**

```bash
git add apps/web/package.json package-lock.json apps/web/src/main.ts apps/web/src/components/workbench/MarkdownWorkspace.vue
git commit -m "feat(web): add markdown editor and live preview" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 11: Extract article settings and lazy material citation

**Files:**

- Create: `apps/web/src/components/workbench/ArticleSettingsPanel.vue`
- Create: `apps/web/src/components/workbench/MaterialCitationModal.vue`
- Create: `apps/web/src/components/workbench/CoverImageLibraryModal.vue`

- [ ] **Step 1: Create the lazy material citation modal**

Use this component contract and state flow:

```vue
<script setup lang="ts">
import { ref, watch } from 'vue'
import { NButton, NCheckbox, NCheckboxGroup, NInput, NModal, NPagination, NSpin } from 'naive-ui'
import type { Material } from '@vibe-scribe/shared'
import { materialApi } from '@/services/material.api'

const props = defineProps<{
  show: boolean
  referencedIds: string[]
}>()
const emit = defineEmits<{
  'update:show': [value: boolean]
  confirm: [materialIds: string[]]
}>()
const loading = ref(false)
const loaded = ref(false)
const keyword = ref('')
const page = ref(1)
const total = ref(0)
const items = ref<Material[]>([])
const selected = ref<string[]>([])

async function load() {
  loading.value = true
  try {
    const response = await materialApi.list({
      page: page.value,
      pageSize: 20,
      keyword: keyword.value || undefined,
    })
    const data = response.data as { items: Material[]; total: number }
    items.value = data.items
    total.value = data.total
    loaded.value = true
  } finally {
    loading.value = false
  }
}
watch(() => props.show, (show) => {
  if (!show) return
  selected.value = [...props.referencedIds]
  if (!loaded.value) void load()
})
watch(page, () => { if (props.show) void load() })
</script>

<template>
  <n-modal :show="show" preset="card" title="从素材库引用" class="material-citation-modal"
    @update:show="emit('update:show', $event)">
    <n-input v-model:value="keyword" clearable placeholder="搜索素材" @keyup.enter="page = 1; load()" />
    <n-spin :show="loading">
      <n-checkbox-group v-model:value="selected">
        <label v-for="item in items" :key="item.id" class="citation-item">
          <n-checkbox :value="item.id" />
          <span>{{ item.title }}</span>
        </label>
      </n-checkbox-group>
    </n-spin>
    <n-pagination v-model:page="page" :page-size="20" :item-count="total" />
    <template #footer>
      <n-button @click="emit('update:show', false)">取消</n-button>
      <n-button type="primary" @click="emit('confirm', selected)">确认引用</n-button>
    </template>
  </n-modal>
</template>
```

The observable requirement is that no `materialApi.list()` call occurs before `show` first becomes true.

- [ ] **Step 2: Create the article settings panel**

`ArticleSettingsPanel.vue` receives `tags`, `coverImages`, `archived` and emits field updates plus cover actions. Its visible collapsed row always includes the first cover thumbnail, image count and tag count. Its expanded content reuses `TagInput`, renders up to six draggable cover thumbnails, and emits:

```ts
const emit = defineEmits<{
  'update:tags': [value: string[]]
  uploadCover: [files: UploadFileInfo[]]
  openCoverLibrary: []
  reorderCovers: [orderedIds: string[]]
  removeCover: [id: string]
}>()
```

Use the existing HTML5 drag/drop behavior from `WorkbenchPage.vue` unchanged: store source/target indexes, splice a copied ID list, and emit the reordered IDs only on drop. Disable upload, drag, removal and tags when `archived` is true. Do not expose an article-summary field in the workbench; the existing backend field remains only for data-model compatibility.

- [ ] **Step 3: Create the cover image library modal**

`CoverImageLibraryModal.vue` receives `show` and `selectedIds`. On the first transition to open, request `materialApi.list({ page: 1, pageSize: 50, type: 'media_pack' })`, flatten only `mediaFiles` whose `kind === 'image'`, and display them grouped by media-pack title. Copy the selected IDs on every open; clicking an image toggles it, except a seventh image shows “封面最多 6 张”. Emit `confirm` with the ordered IDs and close only after the parent successfully calls `workbenchApi.setCoverImages()`.

Use this public contract:

```ts
defineProps<{ show: boolean; selectedIds: string[]; saving?: boolean }>()
defineEmits<{
  'update:show': [value: boolean]
  confirm: [ids: string[]]
}>()
```

Render pack tabs on the left and a thumbnail grid on the right at desktop widths; stack them below 700px. Reuse the `NModal`, `NImage`, `NEmpty`, `NSpin` and `NButton` patterns already used in the current inline cover picker.

- [ ] **Step 4: Build and verify no eager material request**

Run:

```bash
npm run build --workspace @vibe-scribe/web
```

Expected: PASS. Open the browser network panel on a workbench URL; no `/api/materials` request occurs until “添加素材” or “从素材库选图” is opened.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/workbench/ArticleSettingsPanel.vue apps/web/src/components/workbench/MaterialCitationModal.vue apps/web/src/components/workbench/CoverImageLibraryModal.vue
git commit -m "feat(web): add workbench article settings" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 12: Build AI assistant and difference review components

**Files:**

- Create: `apps/web/src/components/workbench/AiAssistantPanel.vue`
- Create: `apps/web/src/components/workbench/RewriteReviewPane.vue`

- [ ] **Step 1: Create the difference review pane**

Use a controlled component so decisions remain in the page/composable state:

```vue
<script setup lang="ts">
import { computed } from 'vue'
import { NButton, NEmpty, NTag } from 'naive-ui'
import type { RewriteDiffBlock } from '@vibe-scribe/shared'
import type { ReviewDecisionMap } from '@/utils/rewriteReview'

const props = defineProps<{
  blocks: RewriteDiffBlock[]
  decisions: ReviewDecisionMap
  applying?: boolean
}>()
const emit = defineEmits<{
  decide: [id: string, decision: 'accepted' | 'rejected']
  decideAll: [decision: 'accepted' | 'rejected']
  confirm: []
  rejectProposal: []
  close: []
}>()
const changed = computed(() => props.blocks.filter((block) => block.changeType !== 'unchanged'))
const unresolved = computed(() => changed.value.filter((block) => props.decisions[block.id] === 'pending').length)
</script>

<template>
  <section class="rewrite-review-pane" data-testid="rewrite-review">
    <header>
      <strong>审阅 AI 修改</strong>
      <span>{{ changed.length }} 个变化，{{ unresolved }} 个待决定</span>
      <n-button @click="emit('decideAll', 'accepted')">全部接受</n-button>
      <n-button @click="emit('decideAll', 'rejected')">全部拒绝</n-button>
    </header>
    <n-empty v-if="!changed.length" description="AI 未修改正文" />
    <article v-for="block in changed" :key="block.id" class="rewrite-block">
      <n-tag>{{ block.changeType }}</n-tag>
      <pre class="rewrite-before">{{ block.originalMarkdown || '（无）' }}</pre>
      <pre class="rewrite-after">{{ block.proposedMarkdown || '（删除）' }}</pre>
      <n-button @click="emit('decide', block.id, 'accepted')">接受</n-button>
      <n-button @click="emit('decide', block.id, 'rejected')">拒绝</n-button>
    </article>
    <footer>
      <n-button @click="emit('rejectProposal')">拒绝整份提案</n-button>
      <n-button @click="emit('close')">稍后处理</n-button>
      <n-button type="primary" :loading="applying" :disabled="unresolved > 0" @click="emit('confirm')">
        确认应用
      </n-button>
    </footer>
  </section>
</template>
```

Style additions and deletions with green/red edge accents, keep code/table whitespace through `<pre>`, and make each action reachable by keyboard.

- [ ] **Step 2: Create the collapsible AI assistant**

`AiAssistantPanel.vue` receives current messages, pending proposal, referenced materials, active styles/models, selected IDs, collapsed/archive/loading state. Emit only user intents:

```ts
const emit = defineEmits<{
  toggleCollapsed: []
  addMaterials: []
  removeMaterial: [id: string]
  updateStyle: [id: string | null]
  updateModel: [id: string | null]
  send: [instruction: string]
  review: [proposalId: string]
}>()
```

The expanded template order is fixed:

1. “创作上下文” with referenced material chips and add/remove/detail controls;
2. style selector populated from active `StyleProfile` records;
3. model selector with `{ label: '自动（改写/通用）', value: null }` followed by active configs whose purposes include `rewrite` or `general`;
4. chronological message list with failure/retry treatment and “审阅差异” on proposal messages;
5. multiline instruction input and send button.

The collapsed template is a 52px rail containing the AI icon, pending-proposal badge and expand button. Preserve the input value and scroll position across collapse/expand. Disable send and all context mutations for archived articles; keep history readable.
While a pending proposal exists, keep the instruction draft editable but disable “发送” and show “请先应用或拒绝当前提案”, matching the server-side one-pending-proposal invariant.
Use the same light neutral/sage visual system as the writing area: a pale surface, subtle border and restrained green accents for active controls. Avoid a dark solid-color assistant panel so it remains visually integrated rather than competing with the article.

- [ ] **Step 3: Build and commit**

Run:

```bash
npm run build --workspace @vibe-scribe/web
```

Expected: PASS.

```bash
git add apps/web/src/components/workbench/AiAssistantPanel.vue apps/web/src/components/workbench/RewriteReviewPane.vue
git commit -m "feat(web): add ai assistant and rewrite review" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 13: Recompose WorkbenchPage into the approved three-column workspace

**Files:**

- Create: `apps/web/src/components/workbench/WorkbenchHeader.vue`
- Modify: `apps/web/src/pages/WorkbenchPage.vue`

- [ ] **Step 1: Create the header component**

`WorkbenchHeader.vue` displays a large borderless title input, status badge, Markdown character count, reference count, autosave status, complete action and a more menu for save-draft/archive/restore. Use this contract:

```ts
defineProps<{
  title: string
  status: ArticleStatus
  characterCount: number
  referenceCount: number
  saveStatus: AutosaveStatus
  archived: boolean
}>()
defineEmits<{
  'update:title': [value: string]
  complete: []
  saveDraft: []
  archive: []
  restore: []
}>()
```

Keep `StatusBadge` and use an actual `<input aria-label="文章标题">` so Playwright can use a stable accessible locator.

- [ ] **Step 2: Replace page-local state with orchestration state**

In `WorkbenchPage.vue`, remove `RichTextEditor`, `plainTextToHtml`, eager `fetchMaterials()`, intersection observer and the old left material surface. Keep existing cover upload/reorder API calls, but delegate UI to the new components.

Use this top-level state shape:

```ts
const form = reactive({ title: '', body: '', tags: [] as string[], styleId: null as string | null })
const article = ref<Article | null>(null)
const referencedMaterials = ref<ArticleMaterialView[]>([])
const coverImages = ref<MediaFile[]>([])
const assistant = ref<WorkbenchAssistantState>({ messages: [], pendingProposal: null })
const styles = ref<StyleProfile[]>([])
const models = ref<ModelConfig[]>([])
const selectedModelId = ref<string | null>(null)
const assistantCollapsed = ref(localStorage.getItem('workbench.ai.collapsed') === '1')
const previewCollapsed = ref(localStorage.getItem('workbench.preview.collapsed') === '1')
const reviewDecisions = ref<ReviewDecisionMap>({})
const reviewOpen = ref(false)
const applyingProposal = ref(false)
const reviewMarkdown = computed(() => {
  const blocks = assistant.value.pendingProposal?.diffBlocks ?? []
  return resolveReviewMarkdown(blocks, reviewDecisions.value)
})
```

`loadArticle()` must pause autosave with `hydrate`, request article/assistant/styles/models in parallel, assign raw `data.article.body ?? ''` without HTML conversion, initialize pending review state, then resume autosave in `finally`.

- [ ] **Step 3: Wire autosave and style changes**

Instantiate the controller with:

```ts
const autosave = useWorkbenchAutosave(async () => {
  if (!articleId.value || isArchived.value) return
  const response = await workbenchApi.save(articleId.value, { ...form })
  article.value = response.data.article
}, 1000)

watch(
  () => [form.title, form.body, form.styleId, JSON.stringify(form.tags)],
  () => autosave.schedule(),
)
```

Pause with `archived` whenever the status is archived. Persist `assistantCollapsed` and `previewCollapsed` to `localStorage`, but never persist article, messages or proposal data there.

- [ ] **Step 4: Wire proposal creation and review**

Add page handlers:

```ts
async function sendRewrite(instruction: string) {
  await autosave.flush()
  const response = await workbenchApi.createRewriteProposal(articleId.value, {
    instruction,
    modelId: selectedModelId.value ?? undefined,
    baseBodyHash: await sha256(form.body.replace(/\r\n?/g, '\n').trim()),
  })
  assistant.value.pendingProposal = response.data
  reviewDecisions.value = createReviewState(response.data.diffBlocks)
  reviewOpen.value = true
  await reloadAssistant()
}

async function confirmRewrite() {
  const proposal = assistant.value.pendingProposal
  if (!proposal) return
  applyingProposal.value = true
  autosave.pause('remote-apply')
  try {
    const response = await workbenchApi.applyRewriteProposal(articleId.value, proposal.id, {
      acceptedBlockIds: acceptedBlockIds(reviewDecisions.value),
      baseBodyHash: proposal.baseBodyHash,
    })
    article.value = response.data.workbench.article
    form.body = response.data.workbench.article.body ?? ''
    assistant.value.pendingProposal = null
    reviewOpen.value = false
  } catch (error) {
    if ((error as Error & { code?: number }).code === 40900) {
      message.error('文章内容已变化，请刷新正文并重新生成提案')
    } else {
      message.error((error as Error).message)
    }
  } finally {
    autosave.resume('remote-apply')
    applyingProposal.value = false
  }
}

function decideBlock(id: string, decision: 'accepted' | 'rejected') {
  reviewDecisions.value = { ...reviewDecisions.value, [id]: decision }
}

function decideAllBlocks(decision: 'accepted' | 'rejected') {
  reviewDecisions.value = setAllDecisions(reviewDecisions.value, decision)
}

async function rejectCurrentProposal() {
  const proposal = assistant.value.pendingProposal
  if (!proposal) return
  await workbenchApi.rejectRewriteProposal(articleId.value, proposal.id)
  assistant.value.pendingProposal = null
  reviewOpen.value = false
  await reloadAssistant()
}
```

Create `sha256()` with the browser `crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))` API and lowercase hexadecimal output so it matches the server hash.

- [ ] **Step 5: Compose the final template and layout**

The page template hierarchy must be:

```vue
<main
  class="workbench-page"
  :class="{
    'assistant-collapsed': assistantCollapsed,
    'preview-collapsed': previewCollapsed,
  }"
>
  <workbench-header v-bind="headerProps" v-model:title="form.title" />
  <div class="workbench-shell">
    <section class="writing-area">
      <article-settings-panel v-model:tags="form.tags" />
      <markdown-workspace
        v-model="form.body"
        :disabled="isArchived"
        :review-markdown="reviewOpen ? reviewMarkdown : null"
        :collapsed="previewCollapsed"
        @toggle-preview="previewCollapsed = !previewCollapsed"
      >
        <template v-if="reviewOpen" #editor>
          <rewrite-review-pane
            :blocks="assistant.pendingProposal?.diffBlocks ?? []"
            :decisions="reviewDecisions"
            :applying="applyingProposal"
            @decide="decideBlock"
            @decide-all="decideAllBlocks"
            @confirm="confirmRewrite"
            @reject-proposal="rejectCurrentProposal"
            @close="reviewOpen = false"
          />
        </template>
      </markdown-workspace>
    </section>
    <ai-assistant-panel :collapsed="assistantCollapsed" />
  </div>
  <material-citation-modal v-model:show="materialModalOpen" />
  <cover-image-library-modal
    v-model:show="coverLibraryOpen"
    :selected-ids="coverImages.map((image) => image.id)"
    @confirm="saveCoverSelection"
  />
</main>
```

Use an outer grid `minmax(0, 1fr) 320px`; collapsed uses `minmax(0, 1fr) 52px`. The writing area contains the full-width settings row and the inner 50/50 Markdown workspace. At `max-width: 1200px`, default the assistant to the rail and open it as an absolute right drawer; at `max-width: 900px`, the editor component's tabs take over. Increase the page maximum width from 1280px to 1680px while retaining the repository's `--vs-*` design tokens.

Use these layout rules as the page skeleton:

```css
.workbench-page { height: 100vh; max-width: 1680px; margin: 0 auto; padding: var(--vs-content-padding); overflow: hidden; display: flex; flex-direction: column; }
.workbench-shell { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 12px; }
.workbench-page.assistant-collapsed .workbench-shell { grid-template-columns: minmax(0, 1fr) 52px; }
.writing-area { min-width: 0; min-height: 0; display: grid; grid-template-rows: auto minmax(0, 1fr); border: 1px solid var(--vs-border); border-radius: var(--vs-radius-lg); overflow: hidden; }
@media (max-width: 1200px) {
  .workbench-shell { grid-template-columns: minmax(0, 1fr) 52px; position: relative; }
  .ai-assistant.is-expanded { position: absolute; z-index: 20; top: 0; right: 0; bottom: 0; width: min(360px, 92vw); box-shadow: var(--vs-shadow-lg); }
}
@media (max-width: 900px) {
  .workbench-page { padding: 8px; }
  .workbench-shell { gap: 8px; }
}
```

- [ ] **Step 6: Wire material, cover, archive and completion behavior**

- Material confirmation computes added IDs and removed IDs, calls `addMaterials` once for additions and `removeMaterial` per removal, then reloads the workbench view.
- Cover upload uses existing `uploadApi.upload`, then `setCoverImages`; cover-library selection keeps the six-image limit and existing order.
- Markdown image insertion uploads each file with `uploadApi.upload`, collects each returned `url`, and invokes the editor callback only after all uploads succeed; a failed upload inserts no partial Markdown.
- Completion submits the complete Markdown payload including `styleId`.
- Archived articles pause autosave, disable editor/settings/AI, keep preview/history visible, and expose restore.
- All handlers show API errors through `useMessage`; no handler silently drops a failure.

- [ ] **Step 7: Build and commit**

Run:

```bash
npm run test --workspace @vibe-scribe/web
npm run build --workspace @vibe-scribe/web
```

Expected: all Vitest tests PASS and production build succeeds.

```bash
git add apps/web/src/components/workbench/WorkbenchHeader.vue apps/web/src/pages/WorkbenchPage.vue
git commit -m "feat(web): redesign the creation workbench" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Task 14: Update E2E coverage and requirements baseline

**Files:**

- Modify: `e2e/core-flows.spec.ts`
- Modify: `docs/deliverables/vibe-scribe-mvp-requirements-vnext.md`

- [ ] **Step 1: Replace stale workbench selectors and add three-column coverage**

Update the old hotspot-to-workbench assertion:

```ts
await expect(page.getByTestId('ai-assistant')).toContainText(title)
```

Add a workbench layout test after creating an article through the API:

```ts
test('工作台同时显示 Markdown、预览并可收缩 AI', async ({ page }) => {
  const response = await page.request.post('http://localhost:3100/api/workbench/articles', {
    data: { title: 'Markdown E2E' },
  })
  const id = ((await response.json()).data as { articleId: string }).articleId
  await gotoPage(page, `/workbench/${id}`)
  await expect(page.getByTestId('markdown-workspace')).toBeVisible()
  await expect(page.locator('.markdown-editor-pane')).toBeVisible()
  await expect(page.locator('.markdown-preview-pane')).toBeVisible()
  await page.getByRole('button', { name: '收起实时预览' }).click()
  await expect(page.getByTestId('markdown-workspace')).toHaveClass(/preview-collapsed/)
  await page.getByRole('button', { name: '收起 AI 助手' }).click()
  await expect(page.locator('.workbench-page')).toHaveClass(/assistant-collapsed/)
})
```

- [ ] **Step 2: Add mocked AI proposal/review E2E coverage**

Add a deterministic browser test; adapt the `article` fixture only with fields already required by `WorkbenchArticle.article`:

```ts
test('AI 提案逐块审阅后才应用正文', async ({ page }) => {
  const create = await page.request.post('http://localhost:3100/api/workbench/articles', {
    data: { title: 'AI 审阅 E2E' },
  })
  const articleId = ((await create.json()).data as { articleId: string }).articleId
  await page.request.patch(`http://localhost:3100/api/workbench/articles/${articleId}`, {
    data: { body: '# 原标题\n\n旧段落' },
  })

  const proposal = {
    id: 'proposal-e2e',
    articleId,
    baseBodyHash: 'a'.repeat(64),
    baseUpdatedAt: new Date().toISOString(),
    proposedMarkdown: '# 新标题\n\n旧段落\n\n新增段落',
    status: 'pending',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    diffBlocks: [
      { id: 'title', kind: 'heading', changeType: 'modified', originalMarkdown: '# 原标题', proposedMarkdown: '# 新标题' },
      { id: 'same', kind: 'paragraph', changeType: 'unchanged', originalMarkdown: '旧段落', proposedMarkdown: '旧段落' },
      { id: 'added', kind: 'paragraph', changeType: 'added', originalMarkdown: '', proposedMarkdown: '新增段落' },
    ],
  }
  let applyCalls = 0
  await page.route(/\/api\/workbench\/articles\/[^/]+\/rewrite-proposals$/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ code: 0, message: 'ok', data: proposal }),
    })
  })
  await page.route(/\/api\/workbench\/articles\/[^/]+\/rewrite-proposals\/[^/]+\/apply$/, async (route) => {
    applyCalls += 1
    const current = await page.request.get(
      `http://localhost:3100/api/workbench/articles/${articleId}`,
    )
    const workbench = (await current.json()).data
    workbench.article.body = '# 新标题\n\n旧段落'
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ code: 0, message: 'ok', data: { workbench, versionId: 'version-e2e' } }),
    })
  })

  await gotoPage(page, `/workbench/${articleId}`)
  await page.getByPlaceholder('告诉 AI 你想怎样修改文章').fill('修改标题并补一段')
  await page.getByRole('button', { name: '发送' }).click()
  await expect(page.getByTestId('rewrite-review')).toBeVisible()
  await page.locator('.rewrite-block', { hasText: '# 新标题' }).getByRole('button', { name: '接受' }).click()
  await page.locator('.rewrite-block', { hasText: '新增段落' }).getByRole('button', { name: '拒绝' }).click()
  await expect(page.locator('.markdown-preview-pane')).toContainText('新标题')
  expect(applyCalls).toBe(0)
  await page.getByRole('button', { name: '确认应用' }).click()
  expect(applyCalls).toBe(1)
  await expect(page.locator('.cm-content')).toContainText('新标题')
  await expect(page.locator('.cm-content')).not.toContainText('新增段落')
})
```

Give the AI instruction input the exact placeholder used above and the assistant root `data-testid="ai-assistant"`. The test intercepts model-facing routes and never calls a paid model.

- [ ] **Step 3: Update the requirements document**

Replace the old workbench layout paragraphs with these normative points:

- top editable title and compact article settings;
- desktop Markdown editor/live preview writing area, with preview collapsible to a 48px rail;
- right 320px AI assistant with a 52px collapsed rail;
- no workbench article-summary field and no simulated phone-width preview switch;
- AI assistant uses the same light neutral/sage visual system as the writing area;
- cited materials managed in AI context and a lazy material-library modal;
- article style persisted, model selected per request;
- AI proposals require block-level or whole-document review before transactional application;
- narrow screens use edit/preview tabs and an AI drawer.

Link to `docs/superpowers/specs/2026-08-17-workbench-markdown-ai-redesign-design.md` as the detailed interaction source.

- [ ] **Step 4: Run full verification**

Start API and Web in separate terminals:

```bash
npm run dev:api
npm run dev:web
```

Then run:

```bash
cd apps/api
npx jest
npx nest build
cd ../..
npm run test --workspace @vibe-scribe/web
npm run build --workspace @vibe-scribe/web
npm run test:e2e
```

Expected: backend Jest, Nest build, frontend Vitest/build and all Playwright flows PASS. Manually verify desktop, 1100px and 390px widths; archived read-only behavior; six-cover limit; model/style filters; conflict error; and XSS payload rendering.

- [ ] **Step 5: Verify the final diff and commit**

Run:

```bash
git diff --check
git status --short
```

Expected: no whitespace errors and only intended files are modified. Existing unrelated `apps/web/public/logo.png` and `crawlers/` remain untracked and untouched.

```bash
git add e2e/core-flows.spec.ts docs/deliverables/vibe-scribe-mvp-requirements-vnext.md
git commit -m "test(workbench): cover markdown ai workflow" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

## Final acceptance checklist

- [ ] `Article.body` and `ArticleVersion.body` contain Markdown only; material bodies remain unchanged.
- [ ] The approved cleanup deleted only legacy Article rows and cascading article-owned rows.
- [ ] Desktop shows editor and preview simultaneously; preview and the right-aligned AI assistant collapse independently.
- [ ] Title, cover and tags remain fully editable outside archived state; the workbench exposes no article-summary field.
- [ ] Material library loads only when its modal is opened.
- [ ] AI requests include material excerpts, the active article style and the selected/auto model.
- [ ] Explicit invalid models fail visibly; auto mode uses rewrite/general models only.
- [ ] AI failures never create fake rewrite prose or overwrite `Article.body`.
- [ ] Every proposal supports per-block and whole-proposal accept/reject behavior.
- [ ] Only “确认应用” updates the article and creates exactly one `ai_rewrite` version.
- [ ] Stale base hashes return 409 and preserve the pending proposal.
- [ ] Refresh restores messages and the latest pending proposal.
- [ ] Markdown preview sanitizes executable HTML, collapses to a 48px rail and expands without losing editor state.
- [ ] Backend tests/build, frontend tests/build and Playwright E2E all pass.
