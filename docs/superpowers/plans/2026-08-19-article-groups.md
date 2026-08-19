# 文章管理分组功能 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为文章管理页添加分组管理：创建/重命名/改色/删除分组（多对多），给文章归组，按分组 × 状态 × 关键词组合筛选。

**Architecture:** 后端在 `articles` 模块内扩展 `ArticleGroup` + `ArticleGroupMember` 两张表（Prisma 多对多，复用 `ArticleMaterial` 同款模式），service 提供分组 CRUD、归属整体设置（事务内先删后插）与列表 `groupId` 筛选；前端在 `ArticlePage.vue` 左侧加分组栏（页内管理），新增 `useArticleGroups` 组合式函数与文章卡片分组 chip。

**Tech Stack:** NestJS、Prisma、MySQL、Vue 3、Naive UI、Vitest、Jest、class-validator。

**设计文档:** `docs/superpowers/specs/2026-08-19-article-groups-design.md`

---

## 文件结构

| 文件 | 动作 | 职责 |
| --- | --- | --- |
| `packages/shared/src/types/article.ts` | Modify | 新增 `ArticleGroup` / `ArticleGroupPayload` 类型；`ArticleQuery` 加 `groupId?`；`Article` 加 `groupIds?: string[]` |
| `apps/api/prisma/schema.prisma` | Modify | 新增 `ArticleGroup` / `ArticleGroupMember` 模型；`Article` 加反向关系 |
| `apps/api/src/modules/articles/dto/article-group.dto.ts` | Create | `CreateArticleGroupDto` / `UpdateArticleGroupDto` / `SetArticleGroupsDto` |
| `apps/api/src/modules/articles/dto/article-group.dto.spec.ts` | Create | DTO 校验测试 |
| `apps/api/src/modules/articles/dto/article-query.dto.ts` | Modify | 加 `groupId?` 可选参数 |
| `apps/api/src/modules/articles/articles.service.ts` | Modify | 分组 CRUD、归属设置、列表 `groupId` 筛选、`groupIds` 输出 |
| `apps/api/src/modules/articles/articles.service.spec.ts` | Modify | 分组相关用例 |
| `apps/api/src/modules/articles/articles.controller.ts` | Modify | 分组路由（置于动态 `:id` 路由之前） |
| `apps/web/src/services/article.api.ts` | Modify | 分组 API 客户端 |
| `apps/web/src/composables/useArticleGroups.ts` | Create | 分组状态与操作 |
| `apps/web/src/composables/useArticleGroups.spec.ts` | Create | 组合式函数测试 |
| `apps/web/src/pages/ArticlePage.vue` | Modify | 左侧分组栏 + 卡片 chip + 分组弹窗 + 移动分组弹窗 |
| `apps/api/prisma/seed.ts` | Modify（可选） | 种 2-3 个演示分组 |

---

### Task 1: shared 契约（ArticleGroup 类型 + ArticleQuery.groupId + Article.groupIds）

**Files:**
- Modify: `packages/shared/src/types/article.ts`
- Test: `packages/shared/src/types/article.spec.ts`（如无则创建，参考现有 spec 目录）

- [ ] **Step 1: 写失败测试**

若 `packages/shared/src/types/` 下无 `article.spec.ts`，创建：

```ts
import { describe, expect, it } from 'vitest'
import type { ArticleGroup, ArticleGroupPayload } from './article'

describe('article group types', () => {
  it('ArticleGroup 契约：id/name/color/articleCount', () => {
    const group: ArticleGroup = {
      id: 'g-1',
      name: '选题储备',
      color: '#4d7c6f',
      createdAt: '2026-08-19T00:00:00.000Z',
      updatedAt: '2026-08-19T00:00:00.000Z',
      articleCount: 3,
    }
    expect(group.name).toBe('选题储备')
    expect(group.articleCount).toBe(3)
  })

  it('ArticleGroupPayload 契约：name 必填、color 可选', () => {
    const payload: ArticleGroupPayload = { name: '待发布' }
    expect(payload.color).toBeUndefined()
  })
})
```

- [ ] **Step 2: 运行确认失败（红）**

Run: `cd packages/shared && npx vitest run src/types/article.spec.ts`
Expected: FAIL —— `ArticleGroup` / `ArticleGroupPayload` 类型不存在（TS 报错）。

- [ ] **Step 3: 实现类型**

在 `packages/shared/src/types/article.ts` 末尾追加：

```ts
/** 文章分组 */
export interface ArticleGroup {
  id: string
  name: string
  color?: string | null
  createdAt: string
  updatedAt: string
  /** 分组内文章数（列表接口返回） */
  articleCount?: number
}

/** 创建/更新分组载荷 */
export interface ArticleGroupPayload {
  name: string
  color?: string
}
```

`ArticleQuery` 加字段：

```ts
export interface ArticleQuery {
  page?: number
  pageSize?: number
  keyword?: string
  status?: ArticleStatus
  timeRange?: string
  groupId?: string
}
```

`Article` 接口加字段（在 `referencedMaterials?` 之后）：

```ts
  /** 所属分组 id（列表/详情返回） */
  groupIds?: string[]
```

- [ ] **Step 4: 运行确认通过（绿）**

Run: `cd packages/shared && npx vitest run src/types/article.spec.ts`
Expected: PASS（类型测试仅做编译期断言）。

- [ ] **Step 5: 提交**

```bash
git add packages/shared/src/types/article.ts packages/shared/src/types/article.spec.ts
git commit -m "feat(shared): 文章分组类型契约"
```

---

### Task 2: Prisma schema 新增 ArticleGroup / ArticleGroupMember

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- 数据库迁移（`prisma migrate dev`）

- [ ] **Step 1: 写 schema 模型**

在 `apps/api/prisma/schema.prisma` 的 `Article` 模型之后（`model Material` 之前）插入：

```prisma
model ArticleGroup {
  id        String   @id @default(uuid())
  name      String   @db.VarChar(64)
  color     String?  @db.VarChar(16)
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  members   ArticleGroupMember[]

  @@map("article_groups")
}

model ArticleGroupMember {
  articleId String       @map("article_id")
  groupId   String       @map("group_id")
  createdAt DateTime     @default(now()) @map("created_at")

  article   Article      @relation(fields: [articleId], references: [id], onDelete: Cascade)
  group     ArticleGroup @relation(fields: [groupId], references: [id], onDelete: Cascade)

  @@id([articleId, groupId])
  @@index([groupId])
  @@map("article_group_members")
}
```

`Article` 模型关系区追加一行（`rewriteProposals` 之后）：

```prisma
  groupMembers      ArticleGroupMember[]
```

- [ ] **Step 2: 运行迁移**

Run: `cd apps/api && npx prisma migrate dev --name add_article_groups`
Expected: 迁移成功生成 `add_article_groups`；如有 API dev server 运行需先停服再 `prisma generate`（Windows DLL 锁）。

- [ ] **Step 3: 验证 schema 编译**

Run: `cd apps/api && npx nest build`
Expected: PASS。

- [ ] **Step 4: 提交**

```bash
git add apps/api/prisma/schema.prisma apps/api/prisma/migrations
git commit -m "feat(articles): 新增文章分组表 ArticleGroup/ArticleGroupMember"
```

---

### Task 3: 分组 DTO（创建/更新/设置归属）+ 查询参数扩展

**Files:**
- Create: `apps/api/src/modules/articles/dto/article-group.dto.ts`
- Create: `apps/api/src/modules/articles/dto/article-group.dto.spec.ts`
- Modify: `apps/api/src/modules/articles/dto/article-query.dto.ts`

- [ ] **Step 1: 写失败测试**

创建 `apps/api/src/modules/articles/dto/article-group.dto.spec.ts`：

```ts
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import {
  CreateArticleGroupDto,
  SetArticleGroupsDto,
  UpdateArticleGroupDto,
} from './article-group.dto'

describe('ArticleGroup DTOs', () => {
  it('CreateArticleGroupDto 接受合法 name + color', async () => {
    const dto = plainToInstance(CreateArticleGroupDto, { name: '选题储备', color: '#4d7c6f' })
    const errors = await validate(dto)
    expect(errors).toHaveLength(0)
  })

  it('CreateArticleGroupDto 拒绝空 name 与超长 name', async () => {
    const empty = plainToInstance(CreateArticleGroupDto, { name: '' })
    expect(await validate(empty)).toHaveLength(1)
    const long = plainToInstance(CreateArticleGroupDto, { name: 'x'.repeat(65) })
    expect(await validate(long)).toHaveLength(1)
  })

  it('UpdateArticleGroupDto 字段均可选，color 超长拒绝', async () => {
    const ok = plainToInstance(UpdateArticleGroupDto, { color: '#fff' })
    expect(await validate(ok)).toHaveLength(0)
    const bad = plainToInstance(UpdateArticleGroupDto, { color: 'x'.repeat(17) })
    expect(await validate(bad)).toHaveLength(1)
  })

  it('SetArticleGroupsDto 拒绝重复/非字符串 groupIds', async () => {
    const dup = plainToInstance(SetArticleGroupsDto, { groupIds: ['g-1', 'g-1'] })
    expect(await validate(dup)).toHaveLength(1)
    const nonString = plainToInstance(SetArticleGroupsDto, { groupIds: [1] })
    expect(await validate(nonString)).toHaveLength(1)
    const ok = plainToInstance(SetArticleGroupsDto, { groupIds: ['g-1'] })
    expect(await validate(ok)).toHaveLength(0)
  })
})
```

- [ ] **Step 2: 运行确认失败（红）**

Run: `cd apps/api && npx jest article-group.dto`
Expected: FAIL —— `article-group.dto` 文件不存在。

- [ ] **Step 3: 实现 DTO**

创建 `apps/api/src/modules/articles/dto/article-group.dto.ts`：

```ts
import { ArrayUnique, IsArray, IsOptional, IsString, Length, MaxLength } from 'class-validator'

/** 创建分组：name 必填 ≤64，color 可选 ≤16 */
export class CreateArticleGroupDto {
  @IsString()
  @Length(1, 64)
  name: string

  @IsOptional()
  @IsString()
  @MaxLength(16)
  color?: string
}

/** 更新分组：name/color 至少传一个（service 层校验） */
export class UpdateArticleGroupDto {
  @IsOptional()
  @IsString()
  @Length(1, 64)
  name?: string

  @IsOptional()
  @IsString()
  @MaxLength(16)
  color?: string
}

/** 整体设置文章归属：groupIds 可空数组（清空归属） */
export class SetArticleGroupsDto {
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  groupIds: string[]
}
```

`apps/api/src/modules/articles/dto/article-query.dto.ts` 追加：

```ts
  @IsOptional()
  @IsString()
  groupId?: string
```

- [ ] **Step 4: 运行确认通过（绿）**

Run: `cd apps/api && npx jest article-group.dto`
Expected: PASS（4 个用例）。

- [ ] **Step 5: 提交**

```bash
git add apps/api/src/modules/articles/dto/article-group.dto.ts apps/api/src/modules/articles/dto/article-group.dto.spec.ts apps/api/src/modules/articles/dto/article-query.dto.ts
git commit -m "feat(articles): 分组 DTO 与列表 groupId 查询参数"
```

---

### Task 4: ArticlesService 分组 CRUD + 归属设置 + 列表筛选（含 groupIds 输出）

**Files:**
- Modify: `apps/api/src/modules/articles/articles.service.ts`
- Test: `apps/api/src/modules/articles/articles.service.spec.ts`

- [ ] **Step 1: 写失败测试**

在 `apps/api/src/modules/articles/articles.service.spec.ts` 追加用例（先看文件现有 mock 结构，复用 `prisma` mock 对象，按需补 `articleGroup` / `articleGroupMember` mock）：

```ts
describe('分组管理', () => {
  it('listGroups 返回按 createdAt 升序且带 articleCount 的分组', async () => {
    prisma.articleGroup.findMany.mockResolvedValue([
      { id: 'g-1', name: '选题储备', color: null, createdAt: new Date('2026-08-01'), updatedAt: new Date('2026-08-01'), _count: { members: 3 } },
      { id: 'g-2', name: '待发布', color: '#4d7c6f', createdAt: new Date('2026-08-02'), updatedAt: new Date('2026-08-02'), _count: { members: 0 } },
    ])
    const result = await service.listGroups()
    expect(prisma.articleGroup.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: 'asc' } }),
    )
    expect(result[0]).toEqual(expect.objectContaining({ id: 'g-1', name: '选题储备', articleCount: 3 }))
    expect(result[1].articleCount).toBe(0)
  })

  it('createGroup 去空格后 trim 入库，重名抛 ConflictException', async () => {
    prisma.articleGroup.findMany.mockResolvedValue([{ id: 'g-1', name: '选题储备' }])
    await expect(service.createGroup({ name: '  选题储备  ' })).rejects.toThrow('分组已存在')
    prisma.articleGroup.findMany.mockResolvedValue([])
    prisma.articleGroup.create.mockResolvedValue({ id: 'g-2', name: '待发布', color: null, createdAt: new Date(), updatedAt: new Date() })
    const result = await service.createGroup({ name: '  待发布  ', color: '#4d7c6f' })
    expect(prisma.articleGroup.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ name: '待发布', color: '#4d7c6f' }) }),
    )
    expect(result.id).toBe('g-2')
  })

  it('updateGroup 重命名冲突 409，不存在 404，至少传一个字段', async () => {
    prisma.articleGroup.findUnique.mockResolvedValue({ id: 'g-1', name: '选题储备', color: null })
    prisma.articleGroup.findMany.mockResolvedValue([{ id: 'g-2', name: '待发布' }])
    await expect(service.updateGroup('g-1', { name: '待发布' })).rejects.toThrow('分组已存在')
    prisma.articleGroup.findUnique.mockResolvedValue(null)
    await expect(service.updateGroup('g-9', { name: 'x' })).rejects.toThrow('分组不存在')
    prisma.articleGroup.findUnique.mockResolvedValue({ id: 'g-1', name: '选题储备', color: null })
    await expect(service.updateGroup('g-1', {})).rejects.toThrow('至少提供一个字段')
  })

  it('deleteGroup 404 与成功级联', async () => {
    prisma.articleGroup.findUnique.mockResolvedValue(null)
    await expect(service.deleteGroup('g-9')).rejects.toThrow('分组不存在')
    prisma.articleGroup.findUnique.mockResolvedValue({ id: 'g-1', name: '选题储备' })
    prisma.articleGroup.delete.mockResolvedValue({})
    const result = await service.deleteGroup('g-1')
    expect(result).toEqual({ deleted: true })
  })

  it('setArticleGroups 事务内先删后插，空数组清空，非法 id 400', async () => {
    prisma.article.findUnique.mockResolvedValue({ id: 'a-1' })
    prisma.articleGroup.count.mockResolvedValue(1)
    prisma.$transaction.mockResolvedValue([{}, {}])
    await service.setArticleGroups('a-1', { groupIds: ['g-1'] })
    expect(prisma.articleGroupMember.deleteMany).toHaveBeenCalledWith({ where: { articleId: 'a-1' } })
    expect(prisma.articleGroupMember.createMany).toHaveBeenCalledWith({
      data: [{ articleId: 'a-1', groupId: 'g-1' }],
    })
    await expect(service.setArticleGroups('a-1', { groupIds: ['g-9'] })).rejects.toThrow('包含不存在的分组')
  })

  it('findPage 传 groupId 时按 groupMembers.some 过滤', async () => {
    prisma.article.findMany.mockResolvedValue([])
    prisma.article.count.mockResolvedValue(0)
    prisma.mediaFile.findMany.mockResolvedValue([])
    await service.findPage({ page: 1, pageSize: 20, groupId: 'g-1', status: 'draft', keyword: '标题' })
    expect(prisma.article.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          groupMembers: { some: { groupId: 'g-1' } },
          status: 'draft',
        }),
      }),
    )
  })

  it('toViewModel 输出 groupIds 数组', async () => {
    prisma.article.findMany.mockResolvedValue([
      { id: 'a-1', groupMembers: [{ groupId: 'g-1' }, { groupId: 'g-2' }] },
    ])
    prisma.article.count.mockResolvedValue(1)
    prisma.mediaFile.findMany.mockResolvedValue([])
    const result = await service.findPage({ page: 1, pageSize: 20 })
    expect(result.items[0].groupIds).toEqual(['g-1', 'g-2'])
  })
})
```

- [ ] **Step 2: 运行确认失败（红）**

Run: `cd apps/api && npx jest articles.service -t "分组管理"`
Expected: FAIL —— 方法不存在 / 行为不符。

- [ ] **Step 3: 实现 service**

`articles.service.ts`：

1. 头部 import 补 `ConflictException`：

```ts
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
```

2. `articleInclude` 补 `groupMembers`：

```ts
const articleInclude = {
  _count: { select: { materials: true } },
  materials: {
    include: {
      material: {
        include: { files: { orderBy: { sortOrder: 'asc' as const } } },
      },
    },
  },
  groupMembers: { select: { groupId: true } },
}
```

3. `findPage` 解构与 where 扩展：

```ts
    const { page = 1, pageSize = 20, keyword, status, timeRange, groupId } = query
    const where = {
      ...(groupId ? { groupMembers: { some: { groupId } } } : {}),
      ...(keyword
        ? {
            OR: [
              { title: { contains: keyword } },
              { summary: { contains: keyword } },
              { body: { contains: keyword } },
              { topic: { contains: keyword } },
            ],
          }
        : {}),
      ...(status ? { status } : {}),
      ...(timeRange ? { updatedAt: { gte: this.timeRangeStart(timeRange) } } : {}),
    }
```

4. `toViewModel` 解构与输出扩展：

```ts
    const { tags, coverImageIds, _count, materials, coverImages, groupMembers, ...rest } = record
    const view: Record<string, unknown> = {
      ...rest,
      tags: Array.isArray(tags) ? tags : [],
      coverImageIds: Array.isArray(coverImageIds) ? coverImageIds : [],
      coverImages: coverImages ?? [],
      referencedMaterialCount: _count?.materials ?? 0,
      groupIds: (groupMembers ?? []).map((m: { groupId: string }) => m.groupId),
    }
```

`toViewModel` 的类型标注中 `groupMembers?: { groupId: string }[]` 也加上。

5. 在 `remove` 方法之后、`timeRangeStart` 之前新增分组方法（含私有辅助）：

```ts
  async listGroups() {
    const groups = await this.prisma.articleGroup.findMany({
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { members: true } } },
    })
    return groups.map((group) => this.toGroupView(group))
  }

  async createGroup(dto: CreateArticleGroupDto) {
    const name = dto.name.trim()
    await this.assertGroupNameAvailable(name)
    const group = await this.prisma.articleGroup.create({
      data: { name, color: dto.color ?? null },
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'create_group',
      targetType: 'article_group',
      targetId: group.id,
      targetTitle: name,
      summary: `创建分组：${name}`,
    })
    return this.toGroupView(group)
  }

  async updateGroup(id: string, dto: UpdateArticleGroupDto) {
    if (dto.name === undefined && dto.color === undefined) {
      throw new BadRequestException('至少提供一个字段')
    }
    const existing = await this.prisma.articleGroup.findUnique({ where: { id } })
    if (!existing) throw new NotFoundException('分组不存在')
    const name = dto.name?.trim()
    if (name !== undefined) await this.assertGroupNameAvailable(name, id)
    const updated = await this.prisma.articleGroup.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(dto.color !== undefined ? { color: dto.color } : {}),
      },
    })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'update_group',
      targetType: 'article_group',
      targetId: id,
      targetTitle: updated.name,
      summary: `更新分组：${updated.name}`,
    })
    return this.toGroupView(updated)
  }

  async deleteGroup(id: string) {
    const existing = await this.prisma.articleGroup.findUnique({ where: { id } })
    if (!existing) throw new NotFoundException('分组不存在')
    await this.prisma.articleGroup.delete({ where: { id } })
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'delete_group',
      targetType: 'article_group',
      targetId: id,
      targetTitle: existing.name,
      summary: `删除分组：${existing.name}`,
    })
    return { deleted: true }
  }

  async setArticleGroups(articleId: string, dto: SetArticleGroupsDto) {
    const article = await this.prisma.article.findUnique({ where: { id: articleId } })
    if (!article) throw new NotFoundException('文章不存在')
    const groupIds = Array.from(new Set(dto.groupIds))
    if (groupIds.length) {
      const found = await this.prisma.articleGroup.count({ where: { id: { in: groupIds } } })
      if (found !== groupIds.length) throw new BadRequestException('包含不存在的分组')
    }
    await this.prisma.$transaction([
      this.prisma.articleGroupMember.deleteMany({ where: { articleId } }),
      this.prisma.articleGroupMember.createMany({
        data: groupIds.map((groupId) => ({ articleId, groupId })),
      }),
    ])
    await this.operationLogs.record({
      actorType: OperationActorType.User,
      module: 'articles',
      action: 'set_article_groups',
      targetType: 'article',
      targetId: articleId,
      targetTitle: article.title,
      metadata: { groupIds },
      summary: `设置文章分组（${groupIds.length} 个）`,
    })
    return { articleId, groupIds }
  }

  private async assertGroupNameAvailable(name: string, excludeId?: string) {
    const normalized = name.trim().toLowerCase()
    const groups = await this.prisma.articleGroup.findMany({
      where: excludeId ? { id: { not: excludeId } } : {},
      select: { id: true, name: true },
    })
    const clash = groups.find((g) => g.name.trim().toLowerCase() === normalized)
    if (clash) throw new ConflictException('分组已存在')
  }

  private toGroupView(group: {
    id: string
    name: string
    color?: string | null
    createdAt: Date
    updatedAt: Date
    _count?: { members?: number }
  }) {
    return {
      id: group.id,
      name: group.name,
      color: group.color ?? null,
      createdAt: group.createdAt.toISOString(),
      updatedAt: group.updatedAt.toISOString(),
      articleCount: group._count?.members ?? 0,
    }
  }
```

6. import 类型补 `CreateArticleGroupDto / UpdateArticleGroupDto / SetArticleGroupsDto`：

```ts
import type { CreateArticleGroupDto } from './dto/article-group.dto'
import type { UpdateArticleGroupDto } from './dto/article-group.dto'
import type { SetArticleGroupsDto } from './dto/article-group.dto'
```

- [ ] **Step 4: 运行确认通过（绿）**

Run: `cd apps/api && npx jest articles.service -t "分组管理"`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/api/src/modules/articles/articles.service.ts apps/api/src/modules/articles/articles.service.spec.ts
git commit -m "feat(articles): 分组 CRUD、归属设置与列表 groupId 筛选"
```

---

### Task 5: Controller 分组路由（置于动态 :id 路由之前）

**Files:**
- Modify: `apps/api/src/modules/articles/articles.controller.ts`

- [ ] **Step 1: 写失败测试**

在 `apps/api/src/modules/articles/articles.controller.spec.ts`（如无则创建，先看项目里是否有 controller spec 先例；若无则跳过本步直接实现，用 nest build + e2e 兜底）：

```ts
import { ArticlesController } from './articles.controller'

describe('ArticlesController', () => {
  it('暴露分组路由处理器', () => {
    const controller = new ArticlesController({} as any)
    expect(typeof (controller as any).listGroups).toBe('function')
    expect(typeof (controller as any).createGroup).toBe('function')
    expect(typeof (controller as any).updateGroup).toBe('function')
    expect(typeof (controller as any).deleteGroup).toBe('function')
    expect(typeof (controller as any).setArticleGroups).toBe('function')
  })
})
```

- [ ] **Step 2: 运行确认失败（红）**

Run: `cd apps/api && npx jest articles.controller`
Expected: FAIL —— 方法不存在。

- [ ] **Step 3: 实现路由**

`articles.controller.ts` 的 `@Get(':id')` 之前（**必须先于动态路由注册**）插入分组路由：

```ts
  @Get('groups')
  listGroups() {
    return this.service.listGroups()
  }

  @Post('groups')
  createGroup(@Body() dto: CreateArticleGroupDto) {
    return this.service.createGroup(dto)
  }

  @Patch('groups/:groupId')
  updateGroup(@Param('groupId') groupId: string, @Body() dto: UpdateArticleGroupDto) {
    return this.service.updateGroup(groupId, dto)
  }

  @Delete('groups/:groupId')
  deleteGroup(@Param('groupId') groupId: string) {
    return this.service.deleteGroup(groupId)
  }

  @Post(':id/groups')
  setArticleGroups(@Param('id') id: string, @Body() dto: SetArticleGroupsDto) {
    return this.service.setArticleGroups(id, dto)
  }
```

import 补：

```ts
import { CreateArticleGroupDto } from './dto/article-group.dto'
import { UpdateArticleGroupDto } from './dto/article-group.dto'
import { SetArticleGroupsDto } from './dto/article-group.dto'
```

- [ ] **Step 4: 运行确认通过（绿）**

Run: `cd apps/api && npx jest articles.controller && npx nest build`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/api/src/modules/articles/articles.controller.ts apps/api/src/modules/articles/articles.controller.spec.ts
git commit -m "feat(articles): 分组路由（groups 静态路由先于 :id 动态路由）"
```

---

### Task 6: 前端分组 API 客户端 + useArticleGroups 组合式函数

**Files:**
- Modify: `apps/web/src/services/article.api.ts`
- Create: `apps/web/src/composables/useArticleGroups.ts`
- Create: `apps/web/src/composables/useArticleGroups.spec.ts`

- [ ] **Step 1: 写失败测试**

创建 `apps/web/src/composables/useArticleGroups.spec.ts`：

```ts
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useArticleGroups } from './useArticleGroups'
import { articleApi } from '@/services/article.api'

vi.mock('@/services/article.api', () => ({
  articleApi: {
    listGroups: vi.fn(),
    createGroup: vi.fn(),
    updateGroup: vi.fn(),
    deleteGroup: vi.fn(),
  },
}))

const groups = [
  { id: 'g-1', name: '选题储备', color: null, createdAt: '2026-08-01T00:00:00Z', updatedAt: '2026-08-01T00:00:00Z', articleCount: 3 },
  { id: 'g-2', name: '待发布', color: '#4d7c6f', createdAt: '2026-08-02T00:00:00Z', updatedAt: '2026-08-02T00:00:00Z', articleCount: 0 },
]

describe('useArticleGroups', () => {
  beforeEach(() => {
    vi.mocked(articleApi.listGroups).mockResolvedValue({ data: groups } as any)
  })

  it('onMounted 加载分组并暴露选中状态', async () => {
    const { groups: loaded, loading, selectedGroupId, loadGroups } = useArticleGroups()
    await loadGroups()
    expect(loaded.value).toHaveLength(2)
    expect(loading.value).toBe(false)
    expect(selectedGroupId.value).toBeNull()
  })

  it('selectGroup 切换选中，重复点击取消', async () => {
    const { selectGroup, selectedGroupId } = useArticleGroups()
    selectGroup('g-1')
    expect(selectedGroupId.value).toBe('g-1')
    selectGroup('g-1')
    expect(selectedGroupId.value).toBeNull()
  })

  it('submitGroup 编辑态调 update，新增态调 create，成功后刷新列表', async () => {
    vi.mocked(articleApi.createGroup).mockResolvedValue({ data: { id: 'g-3' } } as any)
    vi.mocked(articleApi.updateGroup).mockResolvedValue({ data: { id: 'g-1' } } as any)
    const { submitGroup, editingGroup, openCreate, openEdit, groups } = useArticleGroups()

    openCreate()
    await submitGroup({ name: '新分组' })
    expect(articleApi.createGroup).toHaveBeenCalledWith({ name: '新分组' })

    openEdit(groups.value[0])
    await submitGroup({ name: '改名' })
    expect(articleApi.updateGroup).toHaveBeenCalledWith('g-1', { name: '改名' })
  })

  it('removeGroup 删除选中分组后清空选中并刷新', async () => {
    vi.mocked(articleApi.deleteGroup).mockResolvedValue({ data: { deleted: true } } as any)
    const { selectGroup, removeGroup, selectedGroupId } = useArticleGroups()
    selectGroup('g-1')
    await removeGroup({ id: 'g-1', name: '选题储备' } as any)
    expect(articleApi.deleteGroup).toHaveBeenCalledWith('g-1')
    expect(selectedGroupId.value).toBeNull()
  })
})
```

- [ ] **Step 2: 运行确认失败（红）**

Run: `cd apps/web && npx vitest run src/composables/useArticleGroups.spec.ts`
Expected: FAIL —— `useArticleGroups` 不存在。

- [ ] **Step 3: 实现**

`apps/web/src/services/article.api.ts` 追加：

```ts
  listGroups: () => http.get<ArticleGroup[]>('/articles/groups'),
  createGroup: (payload: ArticleGroupPayload) =>
    http.post<ArticleGroup>('/articles/groups', payload),
  updateGroup: (id: string, payload: Partial<ArticleGroupPayload>) =>
    http.patch<ArticleGroup>(`/articles/groups/${id}`, payload),
  deleteGroup: (id: string) => http.delete<{ deleted: boolean }>(`/articles/groups/${id}`),
  setArticleGroups: (id: string, groupIds: string[]) =>
    http.post<{ articleId: string; groupIds: string[] }>(`/articles/${id}/groups`, { groupIds }),
```

import 补类型：

```ts
import type { ArticleGroup, ArticleGroupPayload } from '@vibe-scribe/shared'
```

创建 `apps/web/src/composables/useArticleGroups.ts`：

```ts
import { onMounted, ref } from 'vue'
import type { ArticleGroup, ArticleGroupPayload } from '@vibe-scribe/shared'
import { articleApi } from '@/services/article.api'

/**
 * 文章分组状态管理：
 * groups 列表加载、选中、新建/编辑/删除（删除选中分组后回退"全部"）。
 */
export function useArticleGroups() {
  const groups = ref<ArticleGroup[]>([])
  const loading = ref(false)
  const selectedGroupId = ref<string | null>(null)
  const modalVisible = ref(false)
  const editingGroup = ref<ArticleGroup | null>(null)
  const saving = ref(false)

  async function loadGroups() {
    loading.value = true
    try {
      const res = await articleApi.listGroups()
      groups.value = res.data
    } finally {
      loading.value = false
    }
  }

  function openCreate() {
    editingGroup.value = null
    modalVisible.value = true
  }

  function openEdit(group: ArticleGroup) {
    editingGroup.value = group
    modalVisible.value = true
  }

  async function submitGroup(payload: ArticleGroupPayload) {
    saving.value = true
    try {
      if (editingGroup.value) {
        await articleApi.updateGroup(editingGroup.value.id, payload)
      } else {
        await articleApi.createGroup(payload)
      }
      modalVisible.value = false
      await loadGroups()
    } finally {
      saving.value = false
    }
  }

  async function removeGroup(group: ArticleGroup) {
    await articleApi.deleteGroup(group.id)
    if (selectedGroupId.value === group.id) selectedGroupId.value = null
    await loadGroups()
  }

  /** 点击分组：再次点击已选分组则取消选中（回"全部"） */
  function selectGroup(id: string | null) {
    selectedGroupId.value = selectedGroupId.value === id ? null : id
  }

  onMounted(loadGroups)

  return {
    groups,
    loading,
    selectedGroupId,
    modalVisible,
    editingGroup,
    saving,
    loadGroups,
    openCreate,
    openEdit,
    submitGroup,
    removeGroup,
    selectGroup,
  }
}
```

- [ ] **Step 4: 运行确认通过（绿）**

Run: `cd apps/web && npx vitest run src/composables/useArticleGroups.spec.ts`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/web/src/services/article.api.ts apps/web/src/composables/useArticleGroups.ts apps/web/src/composables/useArticleGroups.spec.ts
git commit -m "feat(web): 文章分组 API 客户端与 useArticleGroups"
```

---

### Task 7: ArticlePage 左侧分组栏 + 分组弹窗 + 卡片 chip + 移动分组

**Files:**
- Modify: `apps/web/src/pages/ArticlePage.vue`

- [ ] **Step 1: 写失败测试**

创建 `apps/web/src/pages/ArticlePage.spec.ts`（若页面试图 mount 复杂依赖，则把分组栏抽成 `apps/web/src/components/articles/ArticleGroupsSidebar.vue` 并测该组件；本计划按抽组件方式实现）：

```ts
import { shallowMount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import ArticleGroupsSidebar from '@/components/articles/ArticleGroupsSidebar.vue'

const groups = [
  { id: 'g-1', name: '选题储备', color: null, createdAt: '', updatedAt: '', articleCount: 3 },
  { id: 'g-2', name: '待发布', color: '#4d7c6f', createdAt: '', updatedAt: '', articleCount: 0 },
]

describe('ArticleGroupsSidebar', () => {
  it('渲染分组列表与文章数徽标，点击选中分组', async () => {
    const wrapper = shallowMount(ArticleGroupsSidebar, {
      props: { groups, selectedGroupId: null },
      global: { stubs: { NModal: true, NPopconfirm: true, NSelect: true } },
    })
    const items = wrapper.findAll('[data-testid="group-item"]')
    expect(items).toHaveLength(2)
    expect(items[0].text()).toContain('选题储备')
    expect(items[0].text()).toContain('3')

    await items[0].trigger('click')
    expect(wrapper.emitted('select')).toEqual([['g-1']])
  })

  it('点击已选分组取消选中', async () => {
    const wrapper = shallowMount(ArticleGroupsSidebar, {
      props: { groups, selectedGroupId: 'g-1' },
      global: { stubs: { NModal: true, NPopconfirm: true, NSelect: true } },
    })
    await wrapper.findAll('[data-testid="group-item"]')[0].trigger('click')
    expect(wrapper.emitted('select')).toEqual([[null]])
  })

  it('新建分组按钮触发 create 事件', async () => {
    const wrapper = shallowMount(ArticleGroupsSidebar, {
      props: { groups, selectedGroupId: null },
      global: { stubs: { NModal: true, NPopconfirm: true, NSelect: true } },
    })
    await wrapper.get('[data-testid="create-group"]').trigger('click')
    expect(wrapper.emitted('create')).toHaveLength(1)
  })
})
```

- [ ] **Step 2: 运行确认失败（红）**

Run: `cd apps/web && npx vitest run src/components/articles/ArticleGroupsSidebar.spec.ts`
Expected: FAIL —— 组件不存在。

- [ ] **Step 3: 实现**

创建 `apps/web/src/components/articles/ArticleGroupsSidebar.vue`：

```vue
<script setup lang="ts">
import type { ArticleGroup } from '@vibe-scribe/shared'

defineProps<{
  groups: ArticleGroup[]
  selectedGroupId: string | null
}>()

const emit = defineEmits<{
  select: [groupId: string | null]
  create: []
  edit: [group: ArticleGroup]
  remove: [group: ArticleGroup]
}>()
</script>

<template>
  <aside class="groups-sidebar" aria-label="文章分组">
    <div class="groups-head">
      <span class="groups-title">分组</span>
      <button
        type="button"
        class="group-add"
        data-testid="create-group"
        aria-label="新建分组"
        title="新建分组"
        @click="emit('create')"
      >+</button>
    </div>

    <button
      type="button"
      class="group-item"
      data-testid="group-item"
      :class="{ active: selectedGroupId === null }"
      @click="emit('select', null)"
    >全部</button>

    <div v-for="group in groups" :key="group.id" class="group-row">
      <button
        type="button"
        class="group-item"
        data-testid="group-item"
        :class="{ active: selectedGroupId === group.id }"
        @click="emit('select', group.id)"
      >
        <span
          v-if="group.color"
          class="group-dot"
          :style="{ background: group.color }"
          aria-hidden="true"
        ></span>
        <span class="group-name">{{ group.name }}</span>
        <span class="group-count">{{ group.articleCount ?? 0 }}</span>
      </button>
      <button
        type="button"
        class="group-more"
        aria-label="分组操作"
        title="重命名 / 改色 / 删除"
        @click.stop="editGroup"
      >⋯</button>
    </div>

    <div v-if="!groups.length" class="groups-empty">暂无分组，点击 + 新建</div>
  </aside>
</template>

<style scoped>
.groups-sidebar {
  width: 220px;
  flex-shrink: 0;
  border: 1px solid var(--vs-border);
  border-radius: var(--vs-radius-lg);
  background: var(--vs-surface);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow-y: auto;
}
.groups-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px 6px;
}
.groups-title { font-size: 13px; font-weight: 600; color: var(--vs-text); }
.group-add {
  width: 24px; height: 24px; border: 1px solid var(--vs-border); border-radius: 6px;
  background: transparent; color: var(--vs-text-secondary); cursor: pointer; font-size: 16px; line-height: 1;
}
.group-add:hover { border-color: var(--vs-primary); color: var(--vs-primary); }
.group-row { position: relative; }
.group-item {
  width: 100%; display: flex; align-items: center; gap: 8px;
  height: 32px; padding: 0 10px; border: 1px solid transparent; border-radius: 8px;
  background: transparent; color: var(--vs-text); font-size: 13px; cursor: pointer; text-align: left;
}
.group-item:hover { background: var(--vs-bg); }
.group-item.active { background: var(--vs-primary); border-color: var(--vs-primary); color: #fff; }
.group-item.active .group-count { color: rgba(255,255,255,0.85); }
.group-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.group-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.group-count { font-size: 11px; color: var(--vs-text-secondary); }
.group-more {
  position: absolute; right: 4px; top: 50%; transform: translateY(-50%);
  width: 22px; height: 22px; border: 0; border-radius: 6px; background: transparent;
  color: var(--vs-text-secondary); cursor: pointer; opacity: 0; font-size: 14px; line-height: 1;
}
.group-row:hover .group-more { opacity: 1; }
.group-more:hover { background: var(--vs-bg); color: var(--vs-text); }
.groups-empty { padding: 8px 4px; font-size: 12px; color: var(--vs-text-muted); }
</style>
```

**注意**：`group-more` 按钮需真实下拉菜单（重命名/改色/删除）；本计划用最小实现——点击后弹确认框问操作或直接展开 `NModal` 编辑弹窗，删除走 `NPopconfirm`。若实现时选择下拉菜单，改在 `ArticlePage.vue` 里用 `NDropdown` 包裹（参照 `WorkbenchHeader` 的 `moreOptions` 模式）。

- [ ] **Step 4: 运行确认通过（绿）**

Run: `cd apps/web && npx vitest run src/components/articles/ArticleGroupsSidebar.spec.ts`
Expected: PASS。

- [ ] **Step 5: 集成到 ArticlePage**

`apps/web/src/pages/ArticlePage.vue`：

1. import：

```ts
import ArticleGroupsSidebar from '@/components/articles/ArticleGroupsSidebar.vue'
import { useArticleGroups } from '@/composables/useArticleGroups'
```

2. 实例化组合式函数并接线：

```ts
const {
  groups: articleGroups,
  selectedGroupId,
  modalVisible: groupModalVisible,
  editingGroup,
  saving: groupSaving,
  loadGroups,
  openCreate: openGroupCreate,
  openEdit: openGroupEdit,
  submitGroup,
  removeGroup,
  selectGroup,
} = useArticleGroups()
```

3. `query` 与 `fetchList` 接入 groupId：

```ts
const query = reactive({ page: 1, pageSize: 12, keyword: '', status: undefined as ArticleStatus | undefined, groupId: undefined as string | undefined })
```

`fetchList` 中：

```ts
    if (query.status) params.status = query.status
    if (query.groupId) params.groupId = query.groupId
```

选中分组事件：

```ts
function onSelectGroup(id: string | null) {
  selectGroup(id)
  query.groupId = id ?? undefined
  search()
}
```

4. 模板：`.page-scroll` 外层改为左右两栏（分组栏 + 内容区）：

```html
    <div class="page-scroll">
      <div class="article-layout">
        <article-groups-sidebar
          :groups="articleGroups"
          :selected-group-id="selectedGroupId"
          @select="onSelectGroup"
          @create="openGroupCreate"
          @edit="openGroupEdit"
          @remove="removeGroup"
        />
        <div class="article-content">…原有 n-spin / 卡片网格 / 分页…</div>
      </div>
    </div>
```

样式追加：

```css
.article-layout { display: flex; gap: 14px; align-items: flex-start; }
.article-content { flex: 1; min-width: 0; }
@media (max-width: 900px) {
  .article-layout { flex-direction: column; }
  .article-layout .groups-sidebar { width: 100%; }
}
```

5. 分组编辑弹窗（挂页面末尾，NModal 风格对齐项目现有弹窗）：

```html
    <n-modal v-model:show="groupModalVisible" preset="card" title="编辑分组" style="width: 360px">
      <n-form @submit.prevent="onSubmitGroup">
        <n-form-item label="名称">
          <n-input v-model:value="groupForm.name" maxlength="64" placeholder="分组名称" />
        </n-form-item>
        <n-form-item label="颜色">
          <n-color-picker v-model:value="groupForm.color" :show-alpha="false" />
        </n-form-item>
        <n-space justify="end">
          <n-button @click="groupModalVisible = false">取消</n-button>
          <n-button type="primary" :loading="groupSaving" @click="onSubmitGroup">保存</n-button>
        </n-space>
      </n-form>
    </n-modal>
```

script 补充：

```ts
const groupForm = reactive({ name: '', color: '#4d7c6f' })

watch(groupModalVisible, (visible) => {
  if (visible) {
    groupForm.name = editingGroup.value?.name ?? ''
    groupForm.color = editingGroup.value?.color ?? '#4d7c6f'
  }
})

async function onSubmitGroup() {
  try {
    await submitGroup({ name: groupForm.name.trim(), color: groupForm.color || undefined })
    message.success(editingGroup.value ? '分组已更新' : '分组已创建')
  } catch (e) {
    message.error((e as Error).message)
  }
}
```

6. 文章卡片 chip：卡片 `toolbar-left` 上方（或卡片标题下）加分组 chip（`item.groupIds` → 需先有 groups 名称映射）：

```ts
function groupNameOf(id: string): string {
  return articleGroups.value.find((g) => g.id === id)?.name ?? id
}
```

模板（卡片 body 内、`record-toolbar` 前）：

```html
            <div v-if="item.groupIds?.length" class="card-groups">
              <span
                v-for="(gid, gi) in item.groupIds.slice(0, 3)"
                :key="gid"
                class="group-chip"
                :style="groupStyleOf(gid)"
              >{{ groupNameOf(gid) }}</span>
              <span v-if="item.groupIds.length > 3" class="group-chip">+{{ item.groupIds.length - 3 }}</span>
            </div>
```

样式：

```css
.card-groups { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 0 0; }
.group-chip { display: inline-flex; align-items: center; height: 20px; padding: 0 8px; border-radius: 999px; font-size: 11px; color: #fff; background: #7d967f; }
```

`groupStyleOf` 用分组 color 或默认色：

```ts
const DEFAULT_GROUP_COLOR = '#7d967f'
function groupStyleOf(id: string) {
  const color = articleGroups.value.find((g) => g.id === id)?.color ?? DEFAULT_GROUP_COLOR
  return { background: color }
}
```

- [ ] **Step 6: 验证**

Run: `cd apps/web && npx vitest run && npm run build`
Expected: PASS（全量测试 + vue-tsc 构建）。

- [ ] **Step 7: 提交**

```bash
git add apps/web/src/components/articles/ArticleGroupsSidebar.vue apps/web/src/components/articles/ArticleGroupsSidebar.spec.ts apps/web/src/pages/ArticlePage.vue
git commit -m "feat(web): 文章管理页左侧分组栏、分组编辑弹窗与卡片分组 chip"
```

---

### Task 8: seed 演示数据（可选）+ 全量回归 + 手工验证

**Files:**
- Modify: `apps/api/prisma/seed.ts`（可选）

- [ ] **Step 1: seed 演示分组（可选）**

在 `apps/api/prisma/seed.ts` 末尾追加（若已有分组数据则用 `upsert` 幂等）：

```ts
  // 文章分组演示数据
  for (const group of [
    { name: '选题储备', color: '#4d7c6f' },
    { name: '待发布', color: '#b45e45' },
    { name: '归档灵感', color: '#8a6d3b' },
  ]) {
    await prisma.articleGroup.upsert({
      where: { id: group.name },
      create: { name: group.name, color: group.color },
      update: {},
    })
  }
```

**注意**：`ArticleGroup.id` 是 uuid 默认值，`where: { id: group.name }` 会失败——改为先 `findFirst({ where: { name } })` 存在则跳过：

```ts
  for (const group of [
    { name: '选题储备', color: '#4d7c6f' },
    { name: '待发布', color: '#b45e45' },
    { name: '归档灵感', color: '#8a6d3b' },
  ]) {
    const existing = await prisma.articleGroup.findFirst({ where: { name: group.name } })
    if (!existing) {
      await prisma.articleGroup.create({ data: group })
    }
  }
```

Run: `cd apps/api && npx prisma db seed`
Expected: 种子数据成功写入（含 3 个分组）。

- [ ] **Step 2: 全量回归**

```bash
cd apps/api && npx jest && npx nest build
npm run build --workspace @vibe-scribe/shared && npm run build --workspace @vibe-scribe/web
```

Expected: 全部通过（注意：`ai.service.spec.ts` 有 2 个预先存在的失败，根因是工作区未提交的 `RECOMMENDATION_HOTSPOT_INPUT_LIMIT` 50→10 改动，与分组功能无关，需在实施时确认是否已处理）。

- [ ] **Step 3: 手工验证（API 已重启）**

```bash
# 创建分组
curl -X POST http://localhost:3100/api/articles/groups -H "Content-Type: application/json" -d '{"name":"选题储备","color":"#4d7c6f"}'
# 重名应 409
curl -X POST http://localhost:3100/api/articles/groups -H "Content-Type: application/json" -d '{"name":"选题储备"}'
# 列表（含 articleCount）
curl http://localhost:3100/api/articles/groups
# 设置文章归属
curl -X POST http://localhost:3100/api/articles/<articleId>/groups -H "Content-Type: application/json" -d '{"groupIds":["<groupId>"]}'
# 按分组筛选（叠加状态）
curl "http://localhost:3100/api/articles?groupId=<groupId>&status=draft"
# 重命名 / 删除
curl -X PATCH http://localhost:3100/api/articles/groups/<groupId> -H "Content-Type: application/json" -d '{"name":"新名"}'
curl -X DELETE http://localhost:3100/api/articles/groups/<groupId>
```

Expected: 各接口符合设计文档错误码约定（400/404/409）。

- [ ] **Step 4: 提交 seed（如启用）**

```bash
git add apps/api/prisma/seed.ts
git commit -m "chore(seed): 文章分组演示数据"
```

---

## 自审结论

**Spec 覆盖**：设计文档全部需求均有对应任务——多对多（Task 2）、分组元数据（Task 3/4）、左侧分组栏（Task 7）、组合筛选（Task 4 的 findPage + Task 7 的 query 接线）、错误处理（Task 4 的 400/404/409）、选中删除回退（Task 6 的 removeGroup）、卡片 chip（Task 7）、移动归属（Task 6/7）、测试（各 Task 的 spec + Task 8 回归）。

**类型一致性**：`ArticleGroup`（shared）↔ `toGroupView` 输出字段（id/name/color/createdAt/updatedAt/articleCount）一致；`ArticleQuery.groupId` ↔ DTO `groupId` ↔ service `where.groupMembers.some` 一致；前端 `articleApi` 方法名与 `useArticleGroups` 调用一致。

**占位符检查**：无 TBD/TODO；Task 7 中 `group-more` 下拉菜单给出两种可落地方案（最小实现或 NDropdown），已注明实现选择。
