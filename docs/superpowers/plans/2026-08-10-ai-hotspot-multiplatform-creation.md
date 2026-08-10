# AI Hotspot Multiplatform Creation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build persistent AI creation opportunities from the current strategy and multiple hotspot sources, then create one master article with independently styled Xiaohongshu, Toutiao, and Baijiahao variants.

**Architecture:** The dashboard orchestrates hotspot reuse, conditional source collection, structured AI recommendation, and persistent opportunity batches. Existing `StyleProfile` records remain the single source of custom writing prompts; strategy-to-platform mappings select defaults, while each `ArticleVariant` can override its style. The existing `Article` remains the master record and keeps backward compatibility with manual single-article creation.

**Tech Stack:** Vue 3, TypeScript, Naive UI, NestJS 11, Prisma 6, MySQL 8, Jest, Vitest, Playwright, npm workspaces.

---

## File map

- `packages/shared/src/enums.ts`: publishing platform, verification, hotspot role, variant status, and variant trace target constants.
- `packages/shared/src/types/config.ts`: style platform metadata and strategy platform-style bindings.
- `packages/shared/src/types/dashboard.ts`: persistent opportunity and hotspot evidence DTOs.
- `packages/shared/src/types/workbench.ts`: article variant and multiplatform generation DTOs.
- `apps/api/prisma/schema.prisma`: platform-style mappings, opportunities, opportunity-hotspot joins, article variants, and article/opportunity relation.
- `apps/api/src/modules/styles/`: validate and persist applicable platforms.
- `apps/api/src/modules/content-strategies/`: transactionally persist platform-style mappings.
- `apps/api/src/modules/ai/ai.service.ts`: structured recommendation and platform adaptation prompts.
- `apps/api/src/modules/dashboard/`: hybrid collection, persistent batches, expanded recommendation responses, and idempotent “start writing”.
- `apps/api/src/modules/workbench/`: variant reads, saves, style overrides, generation, and retries.
- `apps/web/src/pages/StylePage.vue`: platform multi-select and platform tags.
- `apps/web/src/pages/StrategyPage.vue`: three default platform style selectors.
- `apps/web/src/pages/HomePage.vue`: expandable multi-hotspot recommendation cards.
- `apps/web/src/pages/WorkbenchPage.vue`: master/variant tabs, style selectors, generation states, and one-time auto-generation.
- `apps/web/src/utils/platformVariant.ts`: pure helpers for labels, style filtering, and auto-generation decisions.
- `e2e/core-flows.spec.ts`: end-to-end recommendation-to-workbench flow.

### Task 1: Shared contracts and Prisma schema

**Files:**
- Create: `packages/shared/src/enums.spec.ts`
- Modify: `packages/shared/src/enums.ts`
- Modify: `packages/shared/src/types/config.ts`
- Modify: `packages/shared/src/types/dashboard.ts`
- Modify: `packages/shared/src/types/workbench.ts`
- Modify: `apps/api/prisma/schema.prisma`
- Create via Prisma CLI: migration directory named `ai_hotspot_multiplatform_creation` under `apps/api/prisma/migrations/`

- [ ] **Step 1: Write the failing shared contract test**

```ts
import { describe, expect, it } from 'vitest'
import {
  PublishingPlatform,
  OpportunityVerificationStatus,
  OpportunityHotspotRole,
  VariantGenerationStatus,
  GenerationTargetType,
} from './enums'

describe('multiplatform creation enums', () => {
  it('exposes stable API and database values', () => {
    expect(Object.values(PublishingPlatform)).toEqual([
      'xiaohongshu',
      'toutiao',
      'baijiahao',
    ])
    expect(Object.values(OpportunityVerificationStatus)).toEqual([
      'verified',
      'needs_review',
      'degraded',
    ])
    expect(Object.values(OpportunityHotspotRole)).toEqual([
      'primary',
      'context',
      'evidence',
    ])
    expect(Object.values(VariantGenerationStatus)).toEqual([
      'pending',
      'generating',
      'success',
      'failed',
    ])
    expect(GenerationTargetType.ArticleVariant).toBe('article_variant')
  })
})
```

- [ ] **Step 2: Run the test and verify RED**

Run: `npm test --workspace @vibe-scribe/shared -- enums.spec.ts`

Expected: FAIL because the five new constants do not exist.

- [ ] **Step 3: Add the shared constants and types**

Add `as const` objects and derived types in `enums.ts`:

```ts
export const PublishingPlatform = {
  Xiaohongshu: 'xiaohongshu',
  Toutiao: 'toutiao',
  Baijiahao: 'baijiahao',
} as const
export type PublishingPlatform =
  (typeof PublishingPlatform)[keyof typeof PublishingPlatform]

export const OpportunityVerificationStatus = {
  Verified: 'verified',
  NeedsReview: 'needs_review',
  Degraded: 'degraded',
} as const
export type OpportunityVerificationStatus =
  (typeof OpportunityVerificationStatus)[keyof typeof OpportunityVerificationStatus]

export const OpportunityHotspotRole = {
  Primary: 'primary',
  Context: 'context',
  Evidence: 'evidence',
} as const
export type OpportunityHotspotRole =
  (typeof OpportunityHotspotRole)[keyof typeof OpportunityHotspotRole]

export const VariantGenerationStatus = {
  Pending: 'pending',
  Generating: 'generating',
  Success: 'success',
  Failed: 'failed',
} as const
export type VariantGenerationStatus =
  (typeof VariantGenerationStatus)[keyof typeof VariantGenerationStatus]
```

Add `ArticleVariant: 'article_variant'` to `GenerationTargetType`.

Define the public contracts:

```ts
// config.ts
export interface PlatformStyleBinding {
  platform: PublishingPlatform
  styleId: string
  styleName?: string
}

export interface ContentStrategy {
  // keep existing fields
  platformStyles?: PlatformStyleBinding[]
}

export interface StyleProfile {
  // keep existing fields
  applicablePlatforms?: PublishingPlatform[]
}

// dashboard.ts
export interface OpportunityHotspotEvidence {
  id: string
  title: string
  sourceText?: string | null
  sourceUrl?: string | null
  collectedAt?: string | null
  role: OpportunityHotspotRole
  relevanceScore: number
}

export interface Opportunity {
  id: string
  title: string
  angle: string
  reason?: string | null
  score: number
  verificationStatus: OpportunityVerificationStatus
  degraded: boolean
  strategyId?: string | null
  strategyName?: string | null
  hotspotCount: number
  hotspots: OpportunityHotspotEvidence[]
  warnings: string[]
  createdAt: string
}

// workbench.ts
export interface ArticleVariant {
  id: string
  articleId: string
  platform: PublishingPlatform
  styleId?: string | null
  title?: string | null
  body?: string | null
  summary?: string | null
  tags: string[]
  generationStatus: VariantGenerationStatus
  errorMessage?: string | null
  degraded: boolean
  styleFallback: boolean
}

export interface WorkbenchArticle {
  article: Article
  referencedMaterials: Article['referencedMaterials']
  coverImages: MediaFile[]
  variants: ArticleVariant[]
}
```

- [ ] **Step 4: Extend Prisma and create the migration**

Add matching Prisma enums and these models/relations:

```prisma
enum PublishingPlatform {
  xiaohongshu
  toutiao
  baijiahao
}

enum OpportunityVerificationStatus {
  verified
  needs_review
  degraded
}

enum OpportunityHotspotRole {
  primary
  context
  evidence
}

enum VariantGenerationStatus {
  pending
  generating
  success
  failed
}

model StrategyPlatformStyle {
  id         String             @id @default(uuid())
  strategyId String             @map("strategy_id")
  platform   PublishingPlatform
  styleId    String             @map("style_id")
  strategy   ContentStrategy    @relation(fields: [strategyId], references: [id], onDelete: Cascade)
  style      StyleProfile       @relation(fields: [styleId], references: [id], onDelete: Cascade)

  @@unique([strategyId, platform])
  @@map("strategy_platform_styles")
}

model CreationOpportunity {
  id                 String                        @id @default(uuid())
  batchId            String                        @map("batch_id") @db.VarChar(36)
  title              String                        @db.VarChar(255)
  angle              String                        @db.Text
  reason             String?                       @db.Text
  score              Int
  verificationStatus OpportunityVerificationStatus @map("verification_status")
  degraded           Boolean                       @default(false)
  strategyId         String?                       @map("strategy_id")
  styleSnapshot      Json?                         @map("style_snapshot")
  generationSnapshot Json?                         @map("generation_snapshot")
  warnings           Json?
  createdAt          DateTime                      @default(now()) @map("created_at")
  updatedAt          DateTime                      @updatedAt @map("updated_at")
  strategy           ContentStrategy?              @relation(fields: [strategyId], references: [id], onDelete: SetNull)
  hotspots            OpportunityHotspot[]
  article             Article?

  @@index([batchId])
  @@index([createdAt])
  @@map("creation_opportunities")
}

model OpportunityHotspot {
  opportunityId  String                 @map("opportunity_id")
  hotspotId      String                 @map("hotspot_id")
  role           OpportunityHotspotRole
  relevanceScore Int                    @map("relevance_score")
  opportunity    CreationOpportunity    @relation(fields: [opportunityId], references: [id], onDelete: Cascade)
  hotspot        Hotspot                @relation(fields: [hotspotId], references: [id], onDelete: Cascade)

  @@id([opportunityId, hotspotId])
  @@map("opportunity_hotspots")
}

model ArticleVariant {
  id               String                  @id @default(uuid())
  articleId        String                  @map("article_id")
  platform         PublishingPlatform
  styleId          String?                 @map("style_id")
  title            String?                 @db.VarChar(255)
  body             String?                 @db.LongText
  summary          String?                 @db.Text
  tags             Json?
  generationStatus VariantGenerationStatus @default(pending) @map("generation_status")
  errorMessage     String?                 @map("error_message") @db.Text
  degraded         Boolean                 @default(false)
  styleFallback    Boolean                 @default(false) @map("style_fallback")
  createdAt        DateTime                @default(now()) @map("created_at")
  updatedAt        DateTime                @updatedAt @map("updated_at")
  article          Article                 @relation(fields: [articleId], references: [id], onDelete: Cascade)
  style            StyleProfile?           @relation(fields: [styleId], references: [id], onDelete: SetNull)

  @@unique([articleId, platform])
  @@map("article_variants")
}
```

Add `applicablePlatforms Json?` to `StyleProfile`; add the corresponding relation arrays to `ContentStrategy`, `StyleProfile`, and `Hotspot`; add `opportunityId String? @unique`, `opportunity`, and `variants` to `Article`; and add `article_variant` to Prisma `GenerationTargetType`.

Run: `npm run build --workspace @vibe-scribe/shared`

Expected: PASS.

Run: `cd apps/api; npx prisma validate; npx prisma migrate dev --name ai_hotspot_multiplatform_creation`

Expected: schema valid, migration applied, Prisma Client generated.

- [ ] **Step 5: Verify GREEN and commit**

Run: `npm test --workspace @vibe-scribe/shared -- enums.spec.ts`

Expected: PASS.

```powershell
git add packages/shared/src apps/api/prisma/schema.prisma apps/api/prisma/migrations
git commit -m "feat(shared): add multiplatform creation contracts" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

### Task 2: Platform-aware style management

**Files:**
- Modify: `apps/api/src/modules/styles/dto/create-style.dto.ts`
- Modify: `apps/api/src/modules/styles/dto/update-style.dto.ts`
- Modify: `apps/api/src/modules/styles/styles.service.ts`
- Modify: `apps/api/src/modules/styles/styles.service.spec.ts`
- Modify: `apps/web/src/pages/StylePage.vue`

- [ ] **Step 1: Write the failing service test**

Add to `styles.service.spec.ts`:

```ts
it('create persists applicable platforms and defaults old payloads to []', async () => {
  prisma.styleProfile.create.mockResolvedValue({
    ...styleRecord,
    applicablePlatforms: ['xiaohongshu'],
  })
  await service.create({
    name: '小红书开发者图文',
    prompt: '结论先行，短段落表达',
    applicablePlatforms: ['xiaohongshu'],
  })
  expect(prisma.styleProfile.create).toHaveBeenCalledWith({
    data: expect.objectContaining({ applicablePlatforms: ['xiaohongshu'] }),
  })
})
```

- [ ] **Step 2: Verify RED**

Run from `apps/api`: `npx jest src/modules/styles/styles.service.spec.ts -t "applicable platforms"`

Expected: FAIL because the DTO and service do not accept `applicablePlatforms`.

- [ ] **Step 3: Implement DTO validation and persistence**

Add to both DTOs:

```ts
@IsOptional()
@IsArray()
@ArrayUnique()
@IsIn(Object.values(PublishingPlatform), { each: true })
applicablePlatforms?: PublishingPlatform[]
```

In `StylesService.create`, persist `applicablePlatforms: dto.applicablePlatforms ?? []`. In `update`, normalize an explicitly supplied array and leave the field untouched when it is `undefined`.

- [ ] **Step 4: Update the existing style UI**

Import `NSelect`, `NTag`, `PublishingPlatform`, and add `applicablePlatforms: []` to the form. Add this modal field:

```vue
<n-form-item label="适用平台">
  <n-select
    v-model:value="form.applicablePlatforms"
    multiple
    clearable
    :options="[
      { label: '小红书', value: PublishingPlatform.Xiaohongshu },
      { label: '头条号', value: PublishingPlatform.Toutiao },
      { label: '百家号', value: PublishingPlatform.Baijiahao },
    ]"
    placeholder="留空表示全部平台"
  />
</n-form-item>
```

Render platform tags on each style card; render “全部平台” when the array is empty.

- [ ] **Step 5: Verify and commit**

Run from `apps/api`: `npx jest src/modules/styles/styles.service.spec.ts`

Run: `npm run build --workspace @vibe-scribe/web`

Expected: both PASS.

```powershell
git add apps/api/src/modules/styles apps/web/src/pages/StylePage.vue
git commit -m "feat(风格): 支持配置适用平台" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

### Task 3: Strategy-to-platform style mappings

**Files:**
- Create: `apps/api/src/modules/content-strategies/dto/platform-style.dto.ts`
- Modify: `apps/api/src/modules/content-strategies/dto/create-strategy.dto.ts`
- Modify: `apps/api/src/modules/content-strategies/dto/update-strategy.dto.ts`
- Modify: `apps/api/src/modules/content-strategies/content-strategies.service.ts`
- Modify: `apps/api/src/modules/content-strategies/content-strategies.service.spec.ts`
- Modify: `apps/web/src/pages/StrategyPage.vue`
- Modify: `apps/web/src/services/config.api.ts`

- [ ] **Step 1: Write the failing transactional mapping test**

Extend `createMockPrisma()` with:

```ts
strategyPlatformStyle: {
  deleteMany: jest.fn(),
  createMany: jest.fn().mockResolvedValue({ count: 3 }),
},
styleProfile: {
  findMany: jest.fn().mockResolvedValue([
    { id: 'style-xhs', status: 'active', applicablePlatforms: ['xiaohongshu'] },
    { id: 'style-tt', status: 'active', applicablePlatforms: ['toutiao'] },
    { id: 'style-bjh', status: 'active', applicablePlatforms: ['baijiahao'] },
  ]),
},
```

```ts
it('create replaces platform style mappings in the same transaction', async () => {
  prisma.contentStrategy.create.mockResolvedValue(strategyRecord)
  await service.create({
    name: 'AI 开发者热点行动指南',
    audience: '初级开发者',
    platformStyles: [
      { platform: 'xiaohongshu', styleId: 'style-xhs' },
      { platform: 'toutiao', styleId: 'style-tt' },
      { platform: 'baijiahao', styleId: 'style-bjh' },
    ],
  })
  expect(prisma.strategyPlatformStyle.createMany).toHaveBeenCalledWith({
    data: expect.arrayContaining([
      { strategyId: 'strategy-1', platform: 'xiaohongshu', styleId: 'style-xhs' },
    ]),
  })
})
```

- [ ] **Step 2: Verify RED**

Run from `apps/api`: `npx jest src/modules/content-strategies/content-strategies.service.spec.ts -t "platform style"`

Expected: FAIL because platform mappings are unsupported.

- [ ] **Step 3: Implement validated nested DTOs and transactional replacement**

`PlatformStyleDto` must validate `platform` against `PublishingPlatform` and require a non-empty `styleId`. Add `platformStyles?: PlatformStyleDto[]` with `@ValidateNested({ each: true })`, `@Type(() => PlatformStyleDto)`, and `@ArrayUnique((item) => item.platform)` to create/update DTOs.

Create a private method:

```ts
private async replacePlatformStyles(
  tx: Prisma.TransactionClient,
  strategyId: string,
  bindings: PlatformStyleDto[],
) {
  const styleIds = bindings.map((item) => item.styleId)
  const activeStyles = await tx.styleProfile.findMany({
    where: { id: { in: styleIds }, status: StyleStatus.Active },
  })
  if (activeStyles.length !== new Set(styleIds).size) {
    throw new BadRequestException('平台写作风格必须存在且已启用')
  }
  for (const binding of bindings) {
    const style = activeStyles.find((item) => item.id === binding.styleId)!
    const platforms = Array.isArray(style.applicablePlatforms)
      ? style.applicablePlatforms as string[]
      : []
    if (platforms.length && !platforms.includes(binding.platform)) {
      throw new BadRequestException('写作风格不适用于所选平台')
    }
  }
  await tx.strategyPlatformStyle.deleteMany({ where: { strategyId } })
  if (bindings.length) {
    await tx.strategyPlatformStyle.createMany({
      data: bindings.map((item) => ({ strategyId, ...item })),
    })
  }
}
```

Use transactions for create/update. Include `platformStyles: { include: { style: true } }` in list/detail reads and map them to `{ platform, styleId, styleName }`.

- [ ] **Step 4: Add three selectors to the strategy modal**

Fetch active styles with `styleApi.list({ page: 1, pageSize: 100, status: 'active' })`. For each `PublishingPlatform`, filter styles where `applicablePlatforms` is empty or includes that platform. Submit `platformStyles` as an array of non-empty selections.

```vue
<n-form-item label="小红书默认风格">
  <n-select
    v-model:value="platformStyleIds.xiaohongshu"
    clearable
    :options="styleOptions(PublishingPlatform.Xiaohongshu)"
  />
</n-form-item>
```

Repeat the explicit field for Toutiao and Baijiahao and show the three selected style names on strategy cards.

- [ ] **Step 5: Verify and commit**

Run from `apps/api`: `npx jest src/modules/content-strategies/content-strategies.service.spec.ts`

Run: `npm run build --workspace @vibe-scribe/web`

Expected: PASS.

```powershell
git add apps/api/src/modules/content-strategies apps/web/src/pages/StrategyPage.vue apps/web/src/services/config.api.ts
git commit -m "feat(策略): 绑定各平台默认写作风格" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

### Task 4: Structured AI recommendations and hybrid source collection

**Files:**
- Modify: `apps/api/src/modules/ai/ai.service.ts`
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts`
- Modify: `apps/api/src/modules/hotspots/hotspots.service.ts`
- Modify: `apps/api/src/modules/hotspots/hotspots.service.spec.ts`
- Modify: `apps/api/src/modules/dashboard/dashboard.module.ts`
- Modify: `apps/api/src/modules/dashboard/dashboard.service.ts`
- Modify: `apps/api/src/modules/dashboard/dashboard.service.spec.ts`

- [ ] **Step 1: Write failing AI structure tests**

Add tests asserting that a JSON response with two hotspot IDs produces one suggestion and that unknown IDs are rejected:

```ts
expect(result.items[0]).toEqual(expect.objectContaining({
  hotspotIds: ['h1', 'h2'],
  verificationStatus: 'verified',
  score: 92,
}))
expect(result.degraded).toBe(false)
```

Define the desired result type in the test as:

```ts
interface OpportunitySuggestion {
  hotspotIds: string[]
  title: string
  angle: string
  reason: string
  verificationStatus: OpportunityVerificationStatus
  score: number
}
```

- [ ] **Step 2: Verify RED**

Run from `apps/api`: `npx jest src/modules/ai/ai.service.spec.ts -t "multiple hotspot ids"`

Expected: FAIL because current recommendations parse one line per hotspot.

- [ ] **Step 3: Implement strict JSON recommendation parsing**

Change `recommendOpportunities` to return `{ items, degraded }`. Prompt for JSON only with 1–3 `hotspotIds`, score 0–99, and verification status. Strip an optional Markdown fence, parse JSON, keep only known IDs, remove duplicate IDs, cap each list at three, and discard entries without a title or angle. If no valid entries remain, call the rule fallback and return `degraded: true`.

The real prompt must include strategy name, audience, pain points, angles, hotspot source, collected time, title, and summary. The fallback must never invent additional source IDs.

- [ ] **Step 4: Write failing dashboard collection tests**

Add `HotspotsService` and `AIService` mocks. Cover both branches:

```ts
it('collects enabled sources when candidates are sparse or single-source', async () => {
  prisma.hotspot.findMany
    .mockResolvedValueOnce(singleSourceHotspots)
    .mockResolvedValueOnce(multiSourceHotspots)
  hotspotsService.collect.mockResolvedValue({ collectedCount: 4, skippedCount: 1 })
  await service.refreshRecommendations({ limit: 5 })
  expect(hotspotsService.collect).toHaveBeenCalledWith(
    { keyword: expect.stringContaining('AI') },
    { skipEnrich: true },
  )
})

it('does not collect when at least 12 relevant candidates span two sources', async () => {
  prisma.hotspot.findMany.mockResolvedValue(manyRelevantHotspots)
  await service.refreshRecommendations({ limit: 5 })
  expect(hotspotsService.collect).not.toHaveBeenCalled()
})

it('returns no recommendations when collection still finds no relevant hotspots', async () => {
  prisma.hotspot.findMany.mockResolvedValue([])
  hotspotsService.collect.mockResolvedValue({
    collectedCount: 0,
    skippedCount: 0,
    failures: [],
  })
  await expect(service.refreshRecommendations({ limit: 5 })).resolves.toEqual({
    items: [],
    warnings: [],
  })
  expect(ai.recommendOpportunities).not.toHaveBeenCalled()
})
```

- [ ] **Step 5: Implement hybrid orchestration and persistence**

Import `HotspotsModule` and `AIModule` into `DashboardModule`. Inject `HotspotsService` and `AIService`. Query active hotspots from the last seven days, ignoring disabled sources. Build relevant keywords from strategy `name`, `industry`, `painPoints`, and `angles`. Collect when fewer than 12 keyword-matched candidates remain or fewer than two distinct non-null source IDs exist.

Extend `HotspotsService.collect` without changing its success behavior. Accumulate failures instead of discarding them:

```ts
const failures: { sourceId: string; sourceName: string; message: string }[] = []
try {
  fetched = await collector.collect(source, dto.keyword)
} catch (error) {
  failures.push({
    sourceId: source.id,
    sourceName: source.name,
    message: error instanceof Error ? error.message : '采集失败',
  })
  continue
}
```

Return `failures` with the existing counters. Add a hotspot service test where one collector throws and the next collector succeeds; assert one failure and one collected record.

Generate one UUID `batchId`, persist each validated suggestion plus its `OpportunityHotspot` rows in a transaction, and save platform style IDs in `styleSnapshot`. Convert collection failures to user-facing strings such as `掘金采集失败：请求超时`, persist them in `warnings`, and return them from refresh and summary. `summary()` must load the newest opportunity, read its `batchId`, and return only that batch ordered by score descending.

- [ ] **Step 6: Verify and commit**

Run from `apps/api`:

```powershell
npx jest src/modules/ai/ai.service.spec.ts
npx jest src/modules/hotspots/hotspots.service.spec.ts
npx jest src/modules/dashboard/dashboard.service.spec.ts
```

Expected: PASS, including model fallback and single-source collection failure isolation.

```powershell
git add apps/api/src/modules/ai apps/api/src/modules/dashboard
git commit -m "feat(推荐): 聚合多信源热点生成 AI 创作角度" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

### Task 5: Expandable homepage recommendation cards

**Files:**
- Modify: `apps/web/src/services/dashboard.api.ts`
- Modify: `apps/web/src/pages/HomePage.vue`
- Create: `apps/web/src/utils/opportunity.ts`
- Create: `apps/web/src/utils/opportunity.spec.ts`

- [ ] **Step 1: Write the failing formatting test**

```ts
import { describe, expect, it } from 'vitest'
import { opportunitySourceSummary } from './opportunity'

it('summarizes unique sources and review status', () => {
  expect(opportunitySourceSummary({
    verificationStatus: 'needs_review',
    hotspots: [
      { sourceText: '36氪' },
      { sourceText: '掘金' },
      { sourceText: '掘金' },
    ],
  })).toEqual({ sourceCount: 2, label: '待核验' })
})
```

- [ ] **Step 2: Verify RED**

Run: `npm test --workspace @vibe-scribe/web -- opportunity.spec.ts`

Expected: FAIL because the helper is missing.

- [ ] **Step 3: Implement the helper and homepage UI**

Implement unique non-empty source counting and labels `已核验`, `待核验`, `降级推荐`. Update `dashboardApi.refresh` default limit to 5.

On each card render score, verification badge, strategy, source count, reason, and a collapsible evidence list. Each evidence row must show title, role label, source, collection time, and an external link with `target="_blank" rel="noopener noreferrer"`. Show a warning banner when `rec.degraded` is true. Keep “去创作” enabled for degraded results but require the workbench review banner.

- [ ] **Step 4: Verify and commit**

Run:

```powershell
npm test --workspace @vibe-scribe/web -- opportunity.spec.ts
npm run build --workspace @vibe-scribe/web
```

Expected: PASS.

```powershell
git add apps/web/src/services/dashboard.api.ts apps/web/src/pages/HomePage.vue apps/web/src/utils/opportunity.ts apps/web/src/utils/opportunity.spec.ts
git commit -m "feat(首页): 展示多热点 AI 创作推荐" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

### Task 6: Idempotent master article and variant creation

**Files:**
- Modify: `apps/api/src/modules/dashboard/dashboard.service.ts`
- Modify: `apps/api/src/modules/dashboard/dashboard.service.spec.ts`

- [ ] **Step 1: Write failing start-writing tests**

Cover: three hotspots become three de-duplicated materials; all materials are linked with `addedBy: 'ai'`; the master inherits strategy and angle; three variants inherit platform style IDs; a repeated call returns the existing article.

```ts
expect(prisma.article.create).toHaveBeenCalledWith({
  data: expect.objectContaining({
    opportunityId: 'opp-1',
    strategyId: 'strategy-1',
    angle: '双模型分工',
    sourceMode: 'strategy_hotspot',
  }),
})
expect(prisma.articleVariant.createMany).toHaveBeenCalledWith({
  data: expect.arrayContaining([
    expect.objectContaining({ platform: 'xiaohongshu', styleId: 'style-xhs' }),
    expect.objectContaining({ platform: 'toutiao', styleId: 'style-tt' }),
    expect.objectContaining({ platform: 'baijiahao', styleId: 'style-bjh' }),
  ]),
})
```

- [ ] **Step 2: Verify RED**

Run from `apps/api`: `npx jest src/modules/dashboard/dashboard.service.spec.ts -t "three variants"`

Expected: FAIL because `startWriting` still parses `opp-{hotspotId}` and creates one material.

- [ ] **Step 3: Implement the transaction**

Load `CreationOpportunity` with strategy, hotspots, and hotspot source data. First query `article.findUnique({ where: { opportunityId } })`; return it when present. In one interactive transaction, upsert or reuse each hotspot material, create the master article, create all `ArticleMaterial` rows with `usageType: reference` and `addedBy: ai`, and create exactly three variants using the `styleSnapshot` platform map.

Return:

```ts
return {
  articleId: article.id,
  materialIds,
  variantPlatforms: Object.values(PublishingPlatform),
  reused: false,
}
```

Return `reused: true` for the idempotent path. Throw `NotFoundException` for an unknown recommendation ID instead of returning `articleId: null`.

- [ ] **Step 4: Verify and commit**

Run from `apps/api`: `npx jest src/modules/dashboard/dashboard.service.spec.ts`

Expected: PASS.

```powershell
git add apps/api/src/modules/dashboard
git commit -m "feat(创作): 从推荐幂等创建多平台内容项目" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

### Task 7: Backend multiplatform generation and retry

**Files:**
- Create: `apps/api/src/modules/workbench/dto/save-variant.dto.ts`
- Create: `apps/api/src/modules/workbench/dto/generate-variants.dto.ts`
- Modify: `apps/api/src/modules/workbench/workbench.controller.ts`
- Modify: `apps/api/src/modules/workbench/workbench.service.ts`
- Modify: `apps/api/src/modules/workbench/workbench.service.spec.ts`
- Modify: `apps/api/src/modules/ai/ai.service.ts`
- Modify: `apps/api/src/modules/ai/ai.service.spec.ts`

- [ ] **Step 1: Write failing prompt composition tests**

Add an AI service test that captures the prompt sent for Xiaohongshu and asserts it contains both fixed platform constraints and the selected custom style prompt:

```ts
expect(prompt).toContain('500–900 字')
expect(prompt).toContain('结论先行，像同事交流')
expect(prompt).toContain('不得编造亲测、数据或引语')
```

Add a workbench test where Toutiao generation rejects while the other two resolve. Assert successful variants remain `success`, Toutiao becomes `failed`, and the response contains all three statuses.

Add a second workbench test where the master body is empty. Assert `ai.generateArticle` runs once, the generated master is saved and versioned, and only then are the three platform prompts created from that saved content.

- [ ] **Step 2: Verify RED**

Run from `apps/api`:

```powershell
npx jest src/modules/ai/ai.service.spec.ts -t "platform constraints"
npx jest src/modules/workbench/workbench.service.spec.ts -t "failed platform"
```

Expected: FAIL because platform generation does not exist.

- [ ] **Step 3: Add AI platform generation**

Add `generatePlatformArticle(ctx)` to `AIService`. It must route through `ModelPurpose.GenerateDraft`, use the master title/body plus source titles, and append the platform rules below before `stylePrompt`:

```ts
const PLATFORM_RULES: Record<PublishingPlatform, string> = {
  xiaohongshu: '生成 500–900 字图文稿；结论先行；短段落；给出 1–3 个行动；标题自然口语化。',
  toutiao: '生成 1200–2000 字长文；交代背景、证据、影响与判断；标题准确反映正文。',
  baijiahao: '生成 1000–1800 字搜索问答稿；解释概念、适用场景与操作步骤。',
}
```

Every prompt must contain: `区分已确认事实、作者判断和待验证信息；不得编造亲测、数据或引语；结尾列出来源链接与“AI辅助创作，请人工核验”提醒。`

- [ ] **Step 4: Add variant endpoints and isolated persistence**

Add these exact controller methods:

```ts
@Put(':articleId/variants/:platform')
saveVariant(
  @Param('articleId') articleId: string,
  @Param('platform') platform: PublishingPlatform,
  @Body() dto: SaveVariantDto,
) {
  return this.service.saveVariant(articleId, platform, dto)
}

@Post(':articleId/variants/generate')
generateVariants(
  @Param('articleId') articleId: string,
  @Body() dto: GenerateVariantsDto,
) {
  return this.service.generateVariants(articleId, dto)
}

@Post(':articleId/variants/:platform/retry')
retryVariant(
  @Param('articleId') articleId: string,
  @Param('platform') platform: PublishingPlatform,
) {
  return this.service.generateVariants(articleId, { platforms: [platform] })
}
```

`GenerateVariantsDto` accepts an optional unique platform array. `SaveVariantDto` accepts `title`, `body`, `summary`, `tags`, and nullable `styleId`.

Use these DTO contracts:

```ts
export class GenerateVariantsDto {
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(Object.values(PublishingPlatform), { each: true })
  platforms?: PublishingPlatform[]
}

export class SaveVariantDto {
  @IsOptional() @IsString() title?: string
  @IsOptional() @IsString() body?: string
  @IsOptional() @IsString() summary?: string
  @IsOptional() @IsArray() @IsString({ each: true }) tags?: string[]
  @IsOptional() @IsString() styleId?: string | null
}
```

At the start of `generateVariants`, generate and persist the neutral master only when `article.body` is empty. Reuse `AIService.generateArticle` with `stylePrompt: null`, save the returned title/body/summary/tags, create an `ArticleVersion` with source `ai_generate`, and use that saved master for all platform calls. If the master already has a body, do not regenerate or overwrite it.

Before each generation set only that variant to `generating`. Resolve the selected style only when `status=active` and its platform list is empty or includes the variant platform. Missing or disabled styles use `stylePrompt: null`, persist `styleFallback: true`, and do not fail generation. Persist each result and `GenerationTrace` independently with `targetType: article_variant`; use `Promise.allSettled` so one rejection does not roll back the others.

- [ ] **Step 5: Include variants in workbench reads**

Extend `workbenchInclude` with variants and selected style. Map JSON tags to arrays. The response must always sort variants in Xiaohongshu, Toutiao, Baijiahao order.

- [ ] **Step 6: Verify and commit**

Run from `apps/api`:

```powershell
npx jest src/modules/ai/ai.service.spec.ts
npx jest src/modules/workbench/workbench.service.spec.ts
npx nest build
```

Expected: PASS.

```powershell
git add apps/api/src/modules/ai apps/api/src/modules/workbench
git commit -m "feat(工作台): 生成并独立重试多平台稿件" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

### Task 8: Workbench variant tabs and style override

**Files:**
- Create: `apps/web/src/utils/platformVariant.ts`
- Create: `apps/web/src/utils/platformVariant.spec.ts`
- Modify: `apps/web/src/services/workbench.api.ts`
- Modify: `apps/web/src/pages/WorkbenchPage.vue`

- [ ] **Step 1: Write failing pure helper tests**

```ts
import { describe, expect, it } from 'vitest'
import { canAutoGenerateVariants, filterStylesForPlatform } from './platformVariant'

it('auto-generates only when every variant is pending', () => {
  expect(canAutoGenerateVariants([
    { generationStatus: 'pending' },
    { generationStatus: 'pending' },
    { generationStatus: 'pending' },
  ])).toBe(true)
  expect(canAutoGenerateVariants([
    { generationStatus: 'success' },
    { generationStatus: 'pending' },
  ])).toBe(false)
})

it('keeps unscoped styles and styles for the active platform', () => {
  const result = filterStylesForPlatform([
    { id: 'all', applicablePlatforms: [] },
    { id: 'xhs', applicablePlatforms: ['xiaohongshu'] },
    { id: 'tt', applicablePlatforms: ['toutiao'] },
  ], 'xiaohongshu')
  expect(result.map((style) => style.id)).toEqual(['all', 'xhs'])
})
```

- [ ] **Step 2: Verify RED**

Run: `npm test --workspace @vibe-scribe/web -- platformVariant.spec.ts`

Expected: FAIL because the helper is missing.

- [ ] **Step 3: Implement APIs and state**

Add `saveVariant`, `generateVariants`, and `retryVariant` methods matching Task 7 routes. In `WorkbenchPage.vue`, maintain `variants`, `activePlatform`, `variantForms`, and `activeVariant`. Load active styles once with page size 100.

After `loadArticle()`, call `generateVariants` exactly once when `canAutoGenerateVariants(variants)` is true. Use a module-local `autoGenerationStarted` ref to prevent a second call after reactive updates.

- [ ] **Step 4: Add tabs, style selector, save, and retry UI**

Keep the existing master editor under a “母稿” tab. Add three `NTabs` panes. Each platform pane contains:

```vue
<n-select
  v-model:value="activeVariant.styleId"
  clearable
  :options="platformStyleOptions(activeVariant.platform)"
  placeholder="跟随策略或使用平台默认规则"
/>
<n-alert v-if="activeVariant.degraded" type="warning">
  AI 服务或自定义风格不可用，请人工审核后发布。
</n-alert>
<n-button
  v-if="activeVariant.generationStatus === 'failed'"
  type="primary"
  @click="retryVariant(activeVariant.platform)"
>
  重试此平台
</n-button>
```

Use a separate 1-second debounce timer for variant save. Never write a platform variant through the existing master `save` endpoint.

- [ ] **Step 5: Verify and commit**

Run:

```powershell
npm test --workspace @vibe-scribe/web -- platformVariant.spec.ts
npm run build --workspace @vibe-scribe/web
```

Expected: PASS.

```powershell
git add apps/web/src/utils/platformVariant.ts apps/web/src/utils/platformVariant.spec.ts apps/web/src/services/workbench.api.ts apps/web/src/pages/WorkbenchPage.vue
git commit -m "feat(工作台): 编辑多平台稿件并覆盖写作风格" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```

### Task 9: Personal configuration, E2E, and full regression

**Files:**
- Modify: `e2e/core-flows.spec.ts`
- Modify: `docs/deliverables/vibe-scribe-api-contract.md`

- [ ] **Step 1: Write the failing E2E scenario**

Add one serial scenario that:

1. creates three active platform styles through the API;
2. creates and selects the “AI 开发者热点行动指南” strategy with three mappings;
3. refreshes dashboard recommendations using seeded/mockable hotspots;
4. expands the first recommendation and verifies at least one source link;
5. clicks “去创作”;
6. verifies the workbench shows 母稿、小红书、头条号、百家号 tabs and a style selector.

Use exact assertions:

```ts
await expect(page.getByRole('tab', { name: '小红书' })).toBeVisible()
await expect(page.getByRole('tab', { name: '头条号' })).toBeVisible()
await expect(page.getByRole('tab', { name: '百家号' })).toBeVisible()
await expect(page.getByText('待人工审核')).toBeVisible()
```

- [ ] **Step 2: Verify RED**

With API and Web dev servers running, run: `npm run test:e2e -- --grep "多平台创作推荐"`

Expected: FAIL before the complete UI flow is available.

- [ ] **Step 3: Update the API contract**

Document these request/response changes with concrete JSON examples:

- `POST /api/dashboard/recommendations/refresh` returns persistent opportunities with `verificationStatus`, `degraded`, `warnings`, and 1–3 `hotspots`.
- `POST /api/dashboard/recommendations/:id/start-writing` returns `articleId`, `materialIds`, `variantPlatforms`, and `reused`.
- style create/update accepts `applicablePlatforms`.
- strategy create/update accepts `platformStyles`.
- workbench detail returns `variants`.
- `PUT /api/workbench/articles/:articleId/variants/:platform` saves one variant.
- `POST /api/workbench/articles/:articleId/variants/generate` generates selected or all pending variants.
- `POST /api/workbench/articles/:articleId/variants/:platform/retry` retries one platform.

Use the shared enum values exactly as defined in Task 1; document `40400` for unknown opportunities and `40002` for an invalid platform/style binding.

- [ ] **Step 4: Create the current user configuration through existing APIs**

Run after both servers are available:

```powershell
$baseUrl = 'http://localhost:3100/api'
$xhs = (Invoke-RestMethod -Method Post -Uri "$baseUrl/styles" -ContentType 'application/json' -Body (@{
  name = '小红书：开发者同事式图文'
  description = '面向初级开发者的结论先行图文'
  prompt = '像懂行同事交流；结论先行；使用短段落；突出可执行动作和收藏价值；不使用夸张承诺。'
  status = 'active'
  applicablePlatforms = @('xiaohongshu')
} | ConvertTo-Json)).data
$toutiao = (Invoke-RestMethod -Method Post -Uri "$baseUrl/styles" -ContentType 'application/json' -Body (@{
  name = '头条号：开发者热点深度解读'
  description = '完整交代背景、证据、影响与判断'
  prompt = '使用连贯论证；明确区分事实与判断；解释技术热点对初级开发者的影响；标题准确反映正文。'
  status = 'active'
  applicablePlatforms = @('toutiao')
} | ConvertTo-Json)).data
$baijiahao = (Invoke-RestMethod -Method Post -Uri "$baseUrl/styles" -ContentType 'application/json' -Body (@{
  name = '百家号：开发者搜索问答解析'
  description = '搜索友好的概念解释和操作步骤'
  prompt = '使用问题式结构；解释概念、适用场景和操作步骤；关键词自然出现；避免关键词堆砌。'
  status = 'active'
  applicablePlatforms = @('baijiahao')
} | ConvertTo-Json)).data
$strategy = (Invoke-RestMethod -Method Post -Uri "$baseUrl/content-strategies" -ContentType 'application/json' -Body (@{
  name = 'AI 开发者热点行动指南'
  industry = 'AI 编程、前端开发、Vibe Coding'
  audience = '初级开发者，以及懂一点代码、想用 AI 做产品的人'
  businessGoal = '先获得精准粉丝，再建立个人技术品牌并自然引出 Vibe Scribe'
  painPoints = '信息过多、难判断实际影响、不知道是否值得跟进、看完不会行动'
  angles = '开发者影响、可执行实验、宣传与限制、前端工作流、产品机会'
  tone = '事实优先、像同事交流、结论明确'
  status = 'active'
  platformStyles = @(
    @{ platform = 'xiaohongshu'; styleId = $xhs.id },
    @{ platform = 'toutiao'; styleId = $toutiao.id },
    @{ platform = 'baijiahao'; styleId = $baijiahao.id }
  )
} | ConvertTo-Json -Depth 5)).data
Invoke-RestMethod -Method Post -Uri "$baseUrl/content-strategies/$($strategy.id)/set-current"
```

Expected: all four create calls return `code=0`; the final strategy has `isCurrent=true` and three platform mappings.

- [ ] **Step 5: Run focused and full verification**

Run:

```powershell
npm run build --workspace @vibe-scribe/shared
Set-Location apps/api
npx jest
npx nest build
Set-Location ../..
npm test --workspace @vibe-scribe/web
npm run build --workspace @vibe-scribe/web
npm run test:e2e
```

Expected: all tests and builds PASS. If E2E cannot run because a dev server or browser is unavailable, record the exact command and error; do not mark the task complete until the environment is available and the E2E passes.

- [ ] **Step 6: Exercise the API with real local data**

Run:

```powershell
Invoke-RestMethod -Method Post -Uri 'http://localhost:3100/api/dashboard/recommendations/refresh' -ContentType 'application/json' -Body '{"limit":5}' | ConvertTo-Json -Depth 10
Invoke-RestMethod -Method Get -Uri 'http://localhost:3100/api/dashboard' | ConvertTo-Json -Depth 10
```

Expected: 3–5 persistent opportunities; every opportunity contains 1–3 `hotspots`; source failures appear as degraded metadata instead of HTTP failure.

- [ ] **Step 7: Commit**

```powershell
git add e2e/core-flows.spec.ts docs/deliverables/vibe-scribe-api-contract.md
git commit -m "test(创作推荐): 覆盖多平台推荐完整链路" -m "Co-Authored-By: Claude <noreply@anthropic.com>"
```
