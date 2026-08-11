# Strategy Relevance Config Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move homepage recommendation relevance keywords from hardcoded developer terms into editable content strategy configuration.

**Architecture:** Add strategy-level include/exclude keyword arrays and a relevance mode. Content strategy APIs normalize and persist the fields, dashboard recommendation filtering reads the fields, and the web strategy form lets users edit them.

**Tech Stack:** NestJS, Prisma, MySQL, Jest, Vue 3, Naive UI, TypeScript.

---

### Task 1: Backend strategy fields and normalization

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Modify: `apps/api/src/modules/content-strategies/dto/create-strategy.dto.ts`
- Modify: `apps/api/src/modules/content-strategies/dto/update-strategy.dto.ts`
- Modify: `apps/api/src/modules/content-strategies/content-strategies.service.ts`
- Test: `apps/api/src/modules/content-strategies/content-strategies.service.spec.ts`

- [ ] **Step 1: Write failing tests**

Add tests that create and update a strategy with duplicated/blank keywords and a relevance mode. Expected behavior:

```ts
expect(prisma.contentStrategy.create).toHaveBeenCalledWith({
  data: expect.objectContaining({
    includeKeywords: ['AI', 'Codex'],
    excludeKeywords: ['国际政治'],
    relevanceMode: 'strict',
  }),
})
```

- [ ] **Step 2: Run red test**

Run:

```bash
cd apps/api && npx jest src/modules/content-strategies/content-strategies.service.spec.ts -t "recommendation boundary"
```

Expected: fail because fields are not saved/normalized yet.

- [ ] **Step 3: Implement minimal backend support**

Add Prisma fields:

```prisma
includeKeywords Json?  @map("include_keywords")
excludeKeywords Json?  @map("exclude_keywords")
relevanceMode   String @default("standard") @map("relevance_mode") @db.VarChar(16)
```

Add DTO fields:

```ts
includeKeywords?: string[]
excludeKeywords?: string[]
relevanceMode?: 'loose' | 'standard' | 'strict'
```

Normalize arrays in the service: trim, remove blanks, dedupe.

- [ ] **Step 4: Run green test**

Run:

```bash
cd apps/api && npx jest src/modules/content-strategies/content-strategies.service.spec.ts
```

Expected: all strategy service tests pass.

### Task 2: Dashboard relevance filtering reads strategy config

**Files:**
- Modify: `apps/api/src/modules/dashboard/dashboard.service.ts`
- Test: `apps/api/src/modules/dashboard/dashboard.service.spec.ts`

- [ ] **Step 1: Write failing tests**

Add dashboard tests proving:

```ts
includeKeywords: ['美妆']
excludeKeywords: ['国际政治']
relevanceMode: 'strict'
```

filters in a beauty hotspot and filters out developer-only and excluded hotspots.

- [ ] **Step 2: Run red test**

Run:

```bash
cd apps/api && npx jest src/modules/dashboard/dashboard.service.spec.ts -t "strategy configured keywords"
```

Expected: fail because current code still has hardcoded developer markers.

- [ ] **Step 3: Implement config-driven scoring**

Remove hardcoded developer marker fallback. Score from:

- strategy text tokens
- `includeKeywords`
- `excludeKeywords`
- `relevanceMode`

Strict mode requires relevance score >= 2.

- [ ] **Step 4: Run dashboard tests**

Run:

```bash
cd apps/api && npx jest src/modules/dashboard/dashboard.service.spec.ts
```

Expected: all dashboard tests pass.

### Task 3: Frontend strategy form support

**Files:**
- Modify: `apps/web/src/services/config.api.ts`
- Modify: `apps/web/src/pages/StrategyPage.vue`
- Test utility if needed: `apps/web/src/utils/keywordText.ts`

- [ ] **Step 1: Add keyword parsing utility tests**

Create a small utility to parse comma/newline separated text into a deduped array.

Expected:

```ts
parseKeywordText("AI, Codex\nAI") === ['AI', 'Codex']
formatKeywordText(['AI', 'Codex']) === 'AI\nCodex'
```

- [ ] **Step 2: Run red test**

Run:

```bash
npm run test:web -- keywordText
```

Expected: fail until utility exists.

- [ ] **Step 3: Implement utility and form fields**

Add the “推荐边界” form section with include keywords, exclude keywords, and relevance mode.

- [ ] **Step 4: Run web tests/build**

Run:

```bash
npm run test:web
npm run build --workspace @vibe-scribe/web
```

Expected: web tests/build pass.

### Task 4: Migration, seed, and full verification

**Files:**
- Create: `apps/api/prisma/migrations/<timestamp>_add_strategy_relevance_config/migration.sql`
- Modify: `apps/api/prisma/seed.ts`

- [ ] **Step 1: Create migration**

Run:

```bash
cd apps/api && npx prisma migrate dev --name add_strategy_relevance_config
```

Expected: migration adds three strategy columns.

- [ ] **Step 2: Update seed**

Populate demo strategies with include/exclude keywords and relevance mode.

- [ ] **Step 3: Full backend verification**

Run:

```bash
cd apps/api && npx jest
cd apps/api && npx nest build
```

Expected: backend tests/build pass.

- [ ] **Step 4: Manual API verification**

Run:

```bash
Invoke-RestMethod -Method Post -Uri 'http://localhost:3100/api/dashboard/recommendations/refresh' -ContentType 'application/json' -Body '{"limit":5}'
```

Expected: returned recommendations use configured strategy boundaries.

- [ ] **Step 5: Commit**

Commit with:

```bash
git add apps/api apps/web packages/shared docs/superpowers/plans/2026-08-11-strategy-relevance-config.md
git commit -m "feat(策略): 支持配置推荐边界" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```
