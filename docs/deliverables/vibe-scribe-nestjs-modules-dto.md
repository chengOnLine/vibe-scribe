# Vibe Scribe · NestJS 模块与 DTO 清单 v0.1

**文档状态**：开发前后端模块草案  
**编制日期**：2026-08-06  
**技术栈**：Node.js + NestJS + Prisma + MySQL 8

## 1. 后端目录建议

```text
apps/api/src/
  main.ts
  app.module.ts
  common/
    dto/
      page-query.dto.ts
      page-result.dto.ts
      api-response.dto.ts
    filters/
      http-exception.filter.ts
    interceptors/
      response.interceptor.ts
    pipes/
  prisma/
    prisma.module.ts
    prisma.service.ts
  security/
    crypto.service.ts
    mask-secret.ts
  modules/
    dashboard/
    hotspots/
    materials/
    media-files/
    workbench/
    articles/
    content-strategies/
    styles/
    sources/
    models/
    ai/
    generation-traces/
```

## 2. 通用 DTO

### 2.1 PageQueryDto

| 字段 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| page | number | 1 | 当前页 |
| pageSize | number | 20 | 每页数量 |
| keyword | string | 空 | 搜索关键词 |

校验：

- `page >= 1`
- `pageSize` 建议最大 100

### 2.2 PageResultDto

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| items | T[] | 当前页数据 |
| page | number | 当前页 |
| pageSize | number | 每页数量 |
| total | number | 总数 |

### 2.3 ApiResponseDto

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| code | number | 业务状态码 |
| message | string | 信息 |
| data | T | 数据 |

## 3. DashboardModule

### 3.1 文件

```text
dashboard/
  dashboard.module.ts
  dashboard.controller.ts
  dashboard.service.ts
  dto/
    dashboard-summary.dto.ts
    opportunity-query.dto.ts
    opportunity-response.dto.ts
```

### 3.2 Controller

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/dashboard/summary` | 首页统计 |
| GET | `/dashboard/opportunities` | 推荐创作角度 |
| POST | `/dashboard/opportunities/:id/start` | 根据推荐角度创建文章 |

### 3.3 DTO

#### DashboardSummaryDto

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| currentStrategyName | string | 当前策略名称 |
| hotspotCount | number | 热点候选数 |
| opportunityCount | number | 推荐角度数 |
| materialCount | number | 可用素材数 |

#### OpportunityResponseDto

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | string | 推荐 ID |
| hotId | string | 关联热点 ID |
| title | string | 推荐角度标题 |
| topic | string | 话题 |
| score | number | 推荐分 |
| reason | string | 推荐原因 |
| materialHint | string | 素材依据 |
| strategyName | string | 当前策略 |

## 4. HotspotsModule

### 4.1 文件

```text
hotspots/
  hotspots.module.ts
  hotspots.controller.ts
  hotspots.service.ts
  dto/
    hotspot-query.dto.ts
    hotspot-response.dto.ts
    convert-hotspots.dto.ts
    cite-hotspots.dto.ts
```

### 4.2 Controller

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/hotspots` | 搜索热点 |
| GET | `/hotspots/:id` | 热点详情 |
| POST | `/hotspots/convert-to-materials` | 批量转素材 |
| POST | `/hotspots/cite-to-workbench` | 批量入库并引用到工作台 |

### 4.3 DTO

#### HotspotQueryDto

继承 `PageQueryDto`，增加：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| sourceId | string | 信源筛选 |
| status | string | 状态筛选 |

#### ConvertHotspotsDto

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| hotspotIds | string[] | 是 | 热点 ID 列表 |

#### CiteHotspotsDto

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| articleId | string | 是 | 目标文章 |
| hotspotIds | string[] | 是 | 热点 ID 列表 |

## 5. MaterialsModule

### 5.1 文件

```text
materials/
  materials.module.ts
  materials.controller.ts
  materials.service.ts
  dto/
    material-query.dto.ts
    create-material.dto.ts
    update-material.dto.ts
    material-response.dto.ts
    cite-material.dto.ts
```

### 5.2 Controller

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/materials` | 素材列表 |
| POST | `/materials` | 新建素材 |
| GET | `/materials/:id` | 素材详情 |
| PATCH | `/materials/:id` | 编辑素材 |
| DELETE | `/materials/:id` | 删除素材 |
| POST | `/materials/:id/cite` | 引用素材到文章 |

### 5.3 DTO

#### MaterialQueryDto

继承 `PageQueryDto`，增加：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| type | `all` / `article` / `media_pack` | 类型筛选 |
| status | string | 状态筛选 |

#### CreateMaterialDto

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| type | `article` / `media_pack` | 是 | 素材类型 |
| title | string | 是 | 标题 |
| description | string | 媒体包建议必填 | 描述 |
| keywords | string[] | 是 | 关键词 |
| aiSummary | string | 否 | AI 摘要 |
| body | string | 文章素材必填 | 正文 |
| myThought | string | 否 | 我的思考 |
| fileIds | string[] | 媒体包必填 | 上传后的媒体文件 ID |

校验：

- `type=article` 时 `body` 必填。
- `type=media_pack` 时 `fileIds.length >= 1`。
- `keywords.length >= 1`。

#### UpdateMaterialDto

和 `CreateMaterialDto` 类似，但所有字段可选；保存时仍需满足类型约束。

#### CiteMaterialDto

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| articleId | string | 是 | 目标文章 |
| usageType | string | 否 | 默认 `reference` |

## 6. MediaFilesModule

### 6.1 文件

```text
media-files/
  media-files.module.ts
  media-files.controller.ts
  media-files.service.ts
  dto/
    media-file-response.dto.ts
```

### 6.2 Controller

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/media-files/upload` | 上传图片/视频 |
| GET | `/materials/:materialId/files` | 获取媒体包文件 |
| DELETE | `/media-files/:id` | 删除媒体文件 |

### 6.3 返回字段

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | string | 文件 ID |
| kind | `image` / `video` | 文件类型 |
| name | string | 文件名 |
| url | string | 文件地址 |
| thumbnailUrl | string | 缩略图 |
| size | number | 文件大小 |

## 7. WorkbenchModule

### 7.1 文件

```text
workbench/
  workbench.module.ts
  workbench.controller.ts
  workbench.service.ts
  dto/
    workbench-response.dto.ts
    save-workbench.dto.ts
    add-workbench-material.dto.ts
    update-cover-images.dto.ts
```

### 7.2 Controller

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/workbench/articles/:articleId` | 打开工作台 |
| PATCH | `/workbench/articles/:articleId` | 自动保存 |
| POST | `/workbench/articles/:articleId/materials` | 添加引用素材 |
| DELETE | `/workbench/articles/:articleId/materials/:materialId` | 移除引用素材 |
| POST | `/workbench/articles/:articleId/cover-images` | 更新封面图片 |
| POST | `/workbench/articles/:articleId/complete` | 标记完成 |
| POST | `/workbench/articles/:articleId/generate-draft` | AI 生成初稿 |

### 7.3 DTO

#### SaveWorkbenchDto

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| title | string | 标题 |
| body | string | 正文 |
| tags | string[] | 标签 |
| coverImageIds | string[] | 封面图片 |

#### AddWorkbenchMaterialDto

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| materialId | string | 是 | 素材 ID |
| usageType | string | 否 | 默认 `reference` |

#### UpdateCoverImagesDto

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| mediaFileIds | string[] | 是 | 选中的图片 ID，最多 6 张 |

## 8. ArticlesModule

### 8.1 文件

```text
articles/
  articles.module.ts
  articles.controller.ts
  articles.service.ts
  dto/
    article-query.dto.ts
    create-article.dto.ts
    update-article.dto.ts
    article-response.dto.ts
```

### 8.2 Controller

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/articles` | 文章列表 |
| POST | `/articles` | 新建文章 |
| GET | `/articles/:id` | 文章详情 |
| PATCH | `/articles/:id` | 更新文章 |
| POST | `/articles/:id/archive` | 归档 |
| POST | `/articles/:id/restore` | 恢复 |
| DELETE | `/articles/:id` | 删除 |

### 8.3 DTO

#### ArticleQueryDto

继承 `PageQueryDto`，增加：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| status | string | 文章状态 |

#### CreateArticleDto

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| title | string | 否 | 标题 |
| topic | string | 否 | 话题 |
| angle | string | 否 | 角度 |
| summary | string | 否 | 摘要 |
| tags | string[] | 否 | 标签 |
| strategyId | string | 否 | 策略 |
| styleId | string | 否 | 风格 |

校验：

- `title`、`topic`、`angle`、`summary`、`tags` 至少有一个不为空。

## 9. 配置类模块

内容策略、风格、信源、模型结构类似，但状态规则不同。

### 9.1 ContentStrategiesModule

路径：`/content-strategies`

DTO：

- `ContentStrategyQueryDto`
- `CreateContentStrategyDto`
- `UpdateContentStrategyDto`
- `ContentStrategyResponseDto`

必填字段：

- `name`
- `industry`
- `audience`

扩展动作：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/content-strategies/:id/enable` | 启用 |
| POST | `/content-strategies/:id/disable` | 停用 |
| POST | `/content-strategies/:id/set-current` | 设为当前 |

### 9.2 StylesModule

路径：`/styles`

DTO：

- `StyleQueryDto`
- `CreateStyleDto`
- `UpdateStyleDto`
- `StyleResponseDto`

必填字段：

- `name`
- `prompt`

状态：

- `draft`
- `active`
- `disabled`
- `archived`

### 9.3 SourcesModule

路径：`/sources`

DTO：

- `SourceQueryDto`
- `CreateSourceDto`
- `UpdateSourceDto`
- `SourceResponseDto`

必填字段：

- `name`
- `type`
- `status`

状态：

- `active`
- `disabled`

### 9.4 ModelsModule

路径：`/models`

DTO：

- `ModelQueryDto`
- `CreateModelDto`
- `UpdateModelDto`
- `ModelResponseDto`
- `TestModelDto`

必填字段：

- `protocol`
- `name`
- `modelId`
- `baseUrl`
- `apiKey`

安全规则：

- `CreateModelDto` 和 `UpdateModelDto` 可接收明文 `apiKey`。
- Service 层必须加密后写入 `apiKeyEncrypted`。
- `ModelResponseDto` 只返回 `apiKeyMasked`。
- 不提供明文 API Key 查询接口。

## 10. AIModule

### 10.1 文件

```text
ai/
  ai.module.ts
  ai.controller.ts
  ai.service.ts
  article-generation.service.ts
  material-summary.service.ts
  opportunity-recommendation.service.ts
  dto/
    generate-article.dto.ts
    summarize-material.dto.ts
    recommend-opportunities.dto.ts
```

### 10.2 Controller

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/ai/generate-article` | 根据素材生成文章 |
| POST | `/ai/summarize-material` | 生成素材摘要 |
| POST | `/ai/recommend-opportunities` | 推荐创作角度 |

### 10.3 第一版实现策略

- 第 0/1/2 期可返回 mock 数据。
- 第 3 期接真实模型。
- 每次调用必须写入 `GenerationTrace`。
- 失败时返回明确错误，不覆盖用户正文。

## 11. GenerationTracesModule

### 11.1 文件

```text
generation-traces/
  generation-traces.module.ts
  generation-traces.service.ts
```

### 11.2 Service 方法

| 方法 | 说明 |
| --- | --- |
| createPendingTrace | 创建待执行记录 |
| markSuccess | 写入成功响应快照 |
| markFailed | 写入失败信息 |

第一版不一定需要开放 Controller，可作为内部服务。

## 12. 第 0 期开发顺序建议

1. 初始化 NestJS 项目。
2. 添加 Prisma 和 MySQL 连接。
3. 落地 Prisma schema。
4. 建立通用响应、异常过滤器。
5. 建立 `PrismaService`。
6. 建立 `CryptoService`。
7. 建立 `FilesModule` 上传能力。
8. 建立配置类模块骨架。
9. 建立文章、素材模块骨架。
10. 添加 seed 数据。

## 13. 第 1 期开发顺序建议

1. 先做 `ModelsModule`，验证 API Key 加密和脱敏。
2. 做 `SourcesModule`、`StylesModule`、`ContentStrategiesModule`。
3. 做 `MaterialsModule` 和 `MediaFilesModule`。
4. 做 `ArticlesModule`。
5. 联调前端基础管理页面。

## 14. 验收清单

- [ ] 每个 Controller 有基础 CRUD。
- [ ] 每个 DTO 有必填校验。
- [ ] 分页参数统一。
- [ ] 删除接口有业务层影响检查。
- [ ] 模型 API Key 不明文返回。
- [ ] 媒体上传后能写入 `media_files`。
- [ ] 热点转素材能复用已有素材。
- [ ] 工作台保存不会覆盖未提交字段。

