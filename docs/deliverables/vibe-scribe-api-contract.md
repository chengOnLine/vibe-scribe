# Vibe Scribe · API 接口规格 v0.1

> 本文档定义前后端对接接口契约。后端建议基于 NestJS 实现，数据库使用 MySQL，ORM 使用 Prisma。当前系统为个人使用，MVP 阶段暂不设计管理员、租户、发布和数据复盘接口。

## 1. 基础约定

### 1.1 Base URL

开发环境：

```text
http://localhost:3000/api
```

生产环境：

```text
https://your-domain.com/api
```

### 1.2 认证

MVP 阶段系统为个人使用，暂不强制登录鉴权。

接口层仍建议预留鉴权扩展点：

```http
Authorization: Bearer <token>
```

后续如果增加登录能力，不需要大面积修改前端请求封装。

### 1.3 通用响应格式

所有接口统一返回：

```json
{
  "code": 0,
  "message": "ok",
  "data": {}
}
```

字段说明：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `code` | number | `0` 表示成功，非 `0` 表示业务错误 |
| `message` | string | 成功或错误提示 |
| `data` | any | 实际响应数据 |

### 1.4 分页响应格式

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "items": [],
    "total": 100,
    "page": 1,
    "pageSize": 20
  }
}
```

分页字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `items` | array | 当前页数据 |
| `total` | number | 总数据量 |
| `page` | number | 当前页码，从 1 开始 |
| `pageSize` | number | 每页数量 |

### 1.5 通用分页查询参数

| 参数 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `page` | number | `1` | 页码 |
| `pageSize` | number | `20` | 每页数量 |
| `keyword` | string | - | 搜索关键词 |

### 1.6 通用错误码

| code | HTTP 状态码 | 含义 |
| --- | --- | --- |
| `0` | 200 / 201 | 成功 |
| `40001` | 400 | 请求参数错误 |
| `40002` | 400 | 表单校验失败 |
| `40100` | 401 | 未认证，MVP 暂保留 |
| `40300` | 403 | 无权限，MVP 暂保留 |
| `40400` | 404 | 数据不存在 |
| `40900` | 409 | 数据冲突 |
| `50000` | 500 | 服务内部错误 |
| `50010` | 500 | AI 模型调用失败 |
| `50020` | 500 | 文件上传失败 |

错误示例：

```json
{
  "code": 40002,
  "message": "标题不能为空",
  "data": {
    "field": "title"
  }
}
```

## 2. 枚举定义

### 2.1 文章状态

| 值 | 说明 |
| --- | --- |
| `inspiration` | 灵感 |
| `draft` | 草稿 |
| `completed` | 已完成 |
| `archived` | 已归档 |

### 2.2 素材类型

| 值 | 说明 |
| --- | --- |
| `article` | 文章素材 |
| `media_pack` | 媒体包 |

### 2.3 素材来源

| 值 | 说明 |
| --- | --- |
| `manual` | 人工上传 / 人工录入 |
| `hotspot` | 热点雷达 |

### 2.4 媒体文件类型

| 值 | 说明 |
| --- | --- |
| `image` | 图片 |
| `video` | 视频 |

### 2.5 启停状态

| 值 | 说明 |
| --- | --- |
| `enabled` | 启用 |
| `disabled` | 停用 |

### 2.6 风格状态

| 值 | 说明 |
| --- | --- |
| `draft` | 草稿 |
| `enabled` | 启用 |
| `disabled` | 停用 |
| `archived` | 归档 |

## 3. 首页接口

### 3.1 获取首页概览

```http
GET /dashboard
```

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "hotspotCount": 24,
    "materialCount": 18,
    "articleCount": 5,
    "strategyCount": 2,
    "recommendations": [
      {
        "id": "rec_001",
        "title": "普通人如何用 AI 办公提效",
        "angle": "三步教程型内容",
        "reason": "近期办公自动化相关热点集中，适合用实操角度切入。",
        "strategyId": "strategy_001",
        "strategyName": "AI 增长内容策略",
        "hotspotIds": ["hotspot_001", "hotspot_002"],
        "hotspotCount": 2,
        "createdAt": "2026-08-06T10:00:00+08:00"
      }
    ]
  }
}
```

### 3.2 刷新推荐创作角度

```http
POST /dashboard/recommendations/refresh
```

请求体：

```json
{
  "strategyIds": ["strategy_001"],
  "limit": 10
}
```

字段说明：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `strategyIds` | string[] | 否 | 指定内容策略；为空时使用全部启用策略 |
| `limit` | number | 否 | 推荐数量，默认 10 |

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "items": []
  }
}
```

### 3.3 从推荐进入创作

```http
POST /dashboard/recommendations/{recommendationId}/start-writing
```

行为：

1. 根据推荐创建一篇文章。
2. 文章初始状态为 `inspiration`。
3. 推荐关联热点自动保存为素材库文章素材。
4. 自动建立文章与素材引用关系。

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "articleId": "article_001",
    "materialIds": ["material_001", "material_002"]
  }
}
```

## 4. 热点雷达接口

### 4.1 查询热点列表

```http
GET /hotspots
```

查询参数：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `page` | number | 页码 |
| `pageSize` | number | 每页数量 |
| `keyword` | string | 按标题、摘要、关键字搜索 |
| `sourceId` | string | 信源 ID |
| `timeRange` | string | `today`、`3d`、`7d` |
| `sort` | string | `heat_desc`、`latest` |

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "items": [
      {
        "id": "hotspot_001",
        "title": "AI 办公工具正在进入普通人的工作流",
        "summary": "多款办公 AI 工具近期获得关注。",
        "sourceId": "source_001",
        "sourceName": "科技媒体聚合",
        "sourceUrl": "https://example.com/news/001",
        "heatScore": 86,
        "keywords": ["AI办公", "效率工具"],
        "collectedAt": "2026-08-06T09:30:00+08:00",
        "materialId": null
      }
    ],
    "total": 1,
    "page": 1,
    "pageSize": 20
  }
}
```

### 4.2 获取热点详情

```http
GET /hotspots/{id}
```

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "id": "hotspot_001",
    "title": "AI 办公工具正在进入普通人的工作流",
    "summary": "多款办公 AI 工具近期获得关注。",
    "body": "热点正文或抓取摘要内容。",
    "sourceId": "source_001",
    "sourceName": "科技媒体聚合",
    "sourceUrl": "https://example.com/news/001",
    "heatScore": 86,
    "keywords": ["AI办公", "效率工具"],
    "collectedAt": "2026-08-06T09:30:00+08:00",
    "materialId": null
  }
}
```

### 4.3 手动采集热点

```http
POST /hotspots/collect
```

行为：

1. 从启用的信源中采集文章类热点。
2. 对热点生成 AI 摘要和关键词。
3. 写入热点雷达列表。

请求体：

```json
{
  "sourceIds": ["source_001"],
  "keyword": "AI 办公"
}
```

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "collectedCount": 12
  }
}
```

### 4.4 热点转为素材

```http
POST /hotspots/convert-to-materials
```

请求体：

```json
{
  "hotspotIds": ["hotspot_001", "hotspot_002"]
}
```

行为：

1. 将选中热点保存为素材库文章素材。
2. 如果热点已转为素材，则直接返回已有素材 ID。
3. 素材来源为 `hotspot`。

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "materialIds": ["material_001", "material_002"]
  }
}
```

### 4.5 热点引用到工作台

```http
POST /hotspots/cite-to-workbench
```

请求体：

```json
{
  "hotspotIds": ["hotspot_001", "hotspot_002"],
  "articleId": "article_001"
}
```

字段说明：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `hotspotIds` | string[] | 是 | 被选中的热点 |
| `articleId` | string | 否 | 如果为空，后端创建新文章 |

行为：

1. 热点自动保存为素材库文章素材。
2. 自动建立文章与素材引用关系。
3. 如果 `articleId` 为空，创建状态为 `inspiration` 的文章。

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "articleId": "article_001",
    "materialIds": ["material_001", "material_002"]
  }
}
```

## 5. 素材管理接口

### 5.1 查询素材列表

```http
GET /materials
```

查询参数：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `page` | number | 页码 |
| `pageSize` | number | 每页数量 |
| `keyword` | string | 按标题、描述、正文、关键字搜索 |
| `type` | string | `article`、`media_pack` |
| `source` | string | `manual`、`hotspot` |
| `timeRange` | string | `today`、`7d`、`30d` |

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "items": [
      {
        "id": "material_001",
        "type": "media_pack",
        "source": "manual",
        "title": "AI 办公封面素材",
        "description": "适合 AI 办公类文章使用的封面图片。",
        "keywords": ["AI办公", "封面"],
        "mediaFiles": [
          {
            "id": "file_001",
            "kind": "image",
            "url": "/uploads/file_001.png",
            "thumbnailUrl": "/uploads/thumb_file_001.png"
          }
        ],
        "createdAt": "2026-08-06T10:00:00+08:00",
        "collectedAt": null
      }
    ],
    "total": 1,
    "page": 1,
    "pageSize": 20
  }
}
```

### 5.2 获取素材详情

```http
GET /materials/{id}
```

响应字段包含素材完整信息。

文章素材响应示例：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "id": "material_002",
    "type": "article",
    "source": "hotspot",
    "title": "AI 办公工具正在进入普通人的工作流",
    "description": "一段人工补充描述。",
    "aiSummary": "热点摘要。",
    "body": "正文内容。",
    "myThoughts": "可以从普通人的三步教程切入。",
    "keywords": ["AI办公", "效率工具"],
    "sourceUrl": "https://example.com/news/001",
    "createdAt": "2026-08-06T10:00:00+08:00",
    "collectedAt": "2026-08-06T09:30:00+08:00"
  }
}
```

### 5.3 新建文章素材

```http
POST /materials/articles
```

请求体：

```json
{
  "title": "AI 办公工具正在进入普通人的工作流",
  "description": "素材描述",
  "aiSummary": "AI 摘要",
  "body": "正文内容",
  "myThoughts": "我的思考",
  "keywords": ["AI办公", "效率工具"]
}
```

校验：

| 字段 | 规则 |
| --- | --- |
| `title` | 必填 |
| `body` | 必填 |
| `keywords` | 可为空数组 |

### 5.4 新建媒体包

```http
POST /materials/media-packs
```

请求体：

```json
{
  "title": "AI 办公封面素材",
  "description": "封面图素材包",
  "keywords": ["AI办公", "封面"],
  "mediaFileIds": ["file_001", "file_002"]
}
```

校验：

| 字段 | 规则 |
| --- | --- |
| `title` | 必填 |
| `mediaFileIds` | 至少 1 个 |

### 5.5 编辑素材

```http
PATCH /materials/{id}
```

请求体根据素材类型变化。

文章素材可编辑：

```json
{
  "title": "更新后的标题",
  "description": "更新后的描述",
  "aiSummary": "更新后的 AI 摘要",
  "body": "更新后的正文",
  "myThoughts": "更新后的思考",
  "keywords": ["AI办公", "效率"]
}
```

媒体包可编辑：

```json
{
  "title": "更新后的媒体包标题",
  "description": "更新后的描述",
  "keywords": ["封面", "配图"],
  "mediaFileIds": ["file_001", "file_002", "file_003"]
}
```

### 5.6 删除素材

```http
DELETE /materials/{id}
```

行为：

1. 删除素材前端必须二次确认。
2. 如果素材已被文章引用，后端可软删除或返回冲突错误。
3. MVP 推荐软删除，避免破坏历史文章引用。

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "deleted": true
  }
}
```

### 5.7 素材引用到工作台

```http
POST /materials/{id}/cite-to-workbench
```

请求体：

```json
{
  "articleId": "article_001"
}
```

说明：

- `articleId` 为空时，创建新文章。
- 引用成功后，素材出现在工作台左侧引用区。

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "articleId": "article_001",
    "materialId": "material_001"
  }
}
```

## 6. 文件上传接口

### 6.1 上传文件

```http
POST /uploads
Content-Type: multipart/form-data
```

表单字段：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `file` | File | 是 | 图片或视频文件 |
| `usage` | string | 否 | `cover`、`material` |

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "id": "file_001",
    "kind": "image",
    "url": "/uploads/file_001.png",
    "thumbnailUrl": "/uploads/thumb_file_001.png",
    "filename": "cover.png",
    "mimeType": "image/png",
    "size": 128000
  }
}
```

### 6.2 批量上传文件

```http
POST /uploads/batch
Content-Type: multipart/form-data
```

表单字段：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `files` | File[] | 是 | 图片或视频文件数组 |
| `usage` | string | 否 | `cover`、`material` |

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "items": []
  }
}
```

## 7. 创作工作台接口

### 7.1 获取工作台文章

```http
GET /workbench/articles/{articleId}
```

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "article": {
      "id": "article_001",
      "title": "AI 办公：普通人今天就能用上的三步教程",
      "body": "正文内容",
      "summary": "文章摘要",
      "keywords": ["AI办公", "效率"],
      "status": "draft",
      "createdAt": "2026-08-06T10:00:00+08:00",
      "updatedAt": "2026-08-06T10:30:00+08:00"
    },
    "referencedMaterials": [],
    "coverImages": []
  }
}
```

### 7.2 创建空文章

```http
POST /workbench/articles
```

请求体：

```json
{
  "title": "",
  "status": "inspiration"
}
```

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "articleId": "article_001"
  }
}
```

### 7.3 保存工作台文章

```http
PATCH /workbench/articles/{articleId}
```

请求体：

```json
{
  "title": "AI 办公：普通人今天就能用上的三步教程",
  "body": "正文内容",
  "summary": "摘要",
  "keywords": ["AI办公", "效率工具"],
  "status": "draft",
  "coverImageIds": ["file_001", "file_002"]
}
```

行为：

1. 保存文章标题、正文、摘要、关键词。
2. 更新封面图片关系。
3. 如果传入 `status`，按文章状态规则转换。

### 7.4 保存为草稿

```http
POST /workbench/articles/{articleId}/save-draft
```

请求体同保存文章接口。

行为：

1. 文章状态改为 `draft`。
2. 保存当前正文和封面图。

### 7.5 标记已完成

```http
POST /workbench/articles/{articleId}/complete
```

校验：

| 字段 | 规则 |
| --- | --- |
| `title` | 必填 |
| `body` | 必填 |

行为：

1. 文章状态改为 `completed`。
2. 保存当前正文和封面图。

### 7.6 添加引用素材

```http
POST /workbench/articles/{articleId}/materials
```

请求体：

```json
{
  "materialIds": ["material_001", "material_002"]
}
```

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "referencedMaterials": []
  }
}
```

### 7.7 移除引用素材

```http
DELETE /workbench/articles/{articleId}/materials/{materialId}
```

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "removed": true
  }
}
```

### 7.8 设置封面图片

```http
PUT /workbench/articles/{articleId}/cover-images
```

请求体：

```json
{
  "mediaFileIds": ["file_001", "file_002"]
}
```

校验：

- 最多 6 张图片。
- 文件类型必须为 `image`。

### 7.9 AI 根据素材生成文章

```http
POST /workbench/articles/{articleId}/generate
```

请求体：

```json
{
  "styleId": "style_001",
  "strategyId": "strategy_001",
  "modelId": "model_001",
  "instruction": "请写成三步教程，适合普通职场人阅读。"
}
```

字段说明：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `styleId` | string | 否 | 指定风格 |
| `strategyId` | string | 否 | 指定内容策略 |
| `modelId` | string | 否 | 指定生成模型；为空时使用默认启用模型 |
| `instruction` | string | 否 | 用户补充要求 |

行为：

1. 读取文章当前引用素材。
2. 读取内容策略和风格提示词。
3. 调用模型生成文章。
4. 返回生成后的标题、正文、摘要、关键词。
5. 前端将生成结果写入编辑区，用户仍可继续手动修改。

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "title": "AI 办公：普通人今天就能用上的三步教程",
    "body": "生成后的正文内容",
    "summary": "生成摘要",
    "keywords": ["AI办公", "效率工具"],
    "generationTraceId": "trace_001"
  }
}
```

## 8. 文章管理接口

### 8.1 查询文章列表

```http
GET /articles
```

查询参数：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `page` | number | 页码 |
| `pageSize` | number | 每页数量 |
| `keyword` | string | 标题、摘要、正文、标签搜索 |
| `status` | string | 文章状态 |
| `timeRange` | string | `today`、`7d`、`30d` |

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "items": [
      {
        "id": "article_001",
        "title": "AI 办公：普通人今天就能用上的三步教程",
        "summary": "文章摘要",
        "keywords": ["AI办公", "效率"],
        "status": "draft",
        "coverImages": [],
        "referencedMaterialCount": 2,
        "createdAt": "2026-08-06T10:00:00+08:00",
        "updatedAt": "2026-08-06T10:30:00+08:00"
      }
    ],
    "total": 1,
    "page": 1,
    "pageSize": 20
  }
}
```

### 8.2 获取文章详情

```http
GET /articles/{id}
```

说明：

- 文章管理点击详情时，前端实际跳转到 `/workbench/:articleId`。
- 该接口可供普通详情读取或后续扩展使用。

### 8.3 删除文章

```http
DELETE /articles/{id}
```

行为：

- 前端必须二次确认。
- MVP 推荐软删除。

### 8.4 归档文章

```http
POST /articles/{id}/archive
```

行为：

- 文章状态改为 `archived`。

### 8.5 恢复文章

```http
POST /articles/{id}/restore
```

行为：

- 已归档文章恢复为 `draft`。

## 9. 内容策略接口

### 9.1 查询内容策略列表

```http
GET /strategies
```

查询参数：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `page` | number | 页码 |
| `pageSize` | number | 每页数量 |
| `keyword` | string | 策略名称、说明、行业搜索 |
| `status` | string | `enabled`、`disabled` |

### 9.2 新建内容策略

```http
POST /strategies
```

请求体：

```json
{
  "name": "AI 增长内容策略",
  "industry": "通用",
  "description": "适用于 AI 增长类内容业务。",
  "targetAudience": "想用 AI 提升效率的创业者、运营和小团队负责人",
  "businessGoal": "通过内容吸引目标用户，转化为咨询、服务、课程或社群成交",
  "corePainPoints": "不会选题、内容太空泛、缺少转化钩子、担心被时代淘汰",
  "suggestedAngles": "趋势解读、痛点拆解、认知反转、实操方法、案例拆解",
  "toneAndStyle": "务实、带结论、强调具体价值，避免过度炫技",
  "status": "enabled"
}
```

校验：

- `name` 必填。
- 不需要草稿状态。

### 9.3 编辑内容策略

```http
PATCH /strategies/{id}
```

### 9.4 删除内容策略

```http
DELETE /strategies/{id}
```

### 9.5 启用内容策略

```http
POST /strategies/{id}/enable
```

### 9.6 停用内容策略

```http
POST /strategies/{id}/disable
```

## 10. 风格管理接口

### 10.1 查询风格列表

```http
GET /styles
```

查询参数：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `page` | number | 页码 |
| `pageSize` | number | 每页数量 |
| `keyword` | string | 名称、描述、提示词搜索 |
| `status` | string | `draft`、`enabled`、`disabled`、`archived` |

### 10.2 新建风格

```http
POST /styles
```

请求体：

```json
{
  "name": "务实教程风格",
  "description": "适合输出面向普通用户的实操型文章。",
  "prompt": "写作要务实、清晰、有结论，避免空泛表达。",
  "status": "enabled"
}
```

校验：

| 字段 | 规则 |
| --- | --- |
| `name` | 必填 |
| `prompt` | 必填 |

### 10.3 编辑风格

```http
PATCH /styles/{id}
```

### 10.4 删除风格

```http
DELETE /styles/{id}
```

### 10.5 启用风格

```http
POST /styles/{id}/enable
```

### 10.6 停用风格

```http
POST /styles/{id}/disable
```

### 10.7 归档风格

```http
POST /styles/{id}/archive
```

## 11. 信源管理接口

### 11.1 查询信源列表

```http
GET /sources
```

查询参数：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `page` | number | 页码 |
| `pageSize` | number | 每页数量 |
| `keyword` | string | 信源名称、描述、地址搜索 |
| `status` | string | `enabled`、`disabled` |
| `type` | string | 媒体网站、博客 / 专栏、RSS、手动导入等 |

### 11.2 新建信源

```http
POST /sources
```

请求体：

```json
{
  "name": "科技媒体聚合",
  "status": "enabled",
  "type": "media_site",
  "url": "https://example.com/tech",
  "reliability": "high",
  "description": "用于发现 AI 工具、办公自动化和效率类文章热点。"
}
```

校验：

| 字段 | 规则 |
| --- | --- |
| `name` | 必填 |
| `status` | 必填 |
| `type` | 必填 |

### 11.3 编辑信源

```http
PATCH /sources/{id}
```

### 11.4 删除信源

```http
DELETE /sources/{id}
```

### 11.5 启用信源

```http
POST /sources/{id}/enable
```

### 11.6 停用信源

```http
POST /sources/{id}/disable
```

## 12. 模型管理接口

### 12.1 查询模型列表

```http
GET /models
```

查询参数：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `page` | number | 页码 |
| `pageSize` | number | 每页数量 |
| `keyword` | string | 模型名称、模型 ID、用途搜索 |
| `status` | string | `enabled`、`disabled` |
| `purpose` | string | 文章生成、改写、摘要、素材提取等 |

响应注意：

- API Key 不返回明文。
- 仅返回脱敏字段 `apiKeyMasked`。

### 12.2 新建模型

```http
POST /models
```

请求体：

```json
{
  "protocol": "openai-compatible",
  "name": "主力写作模型",
  "modelId": "gpt-writing-main",
  "baseUrl": "https://api.example.com/v1",
  "apiKey": "sk-demo-key",
  "purpose": "文章生成 / 改写 / 摘要",
  "status": "enabled",
  "description": "默认用于创作工作台生成初稿和润色。"
}
```

校验：

| 字段 | 规则 |
| --- | --- |
| `protocol` | 必填 |
| `name` | 必填 |
| `modelId` | 必填 |
| `baseUrl` | 必填 |
| `apiKey` | 必填 |
| `status` | 必填 |

### 12.3 编辑模型

```http
PATCH /models/{id}
```

说明：

- 如果 `apiKey` 为空，表示不更新 API Key。
- 如果传入新的 `apiKey`，后端重新加密保存。

### 12.4 删除模型

```http
DELETE /models/{id}
```

### 12.5 启用模型

```http
POST /models/{id}/enable
```

### 12.6 停用模型

```http
POST /models/{id}/disable
```

### 12.7 测试模型连通性

```http
POST /models/{id}/test
```

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "success": true,
    "latencyMs": 860,
    "modelId": "gpt-writing-main"
  }
}
```

## 13. AI 生成记录接口

> 当前创作工作台不展示生成记录，但后端建议保留生成追踪，便于排查模型调用问题和后续质量复盘。

### 13.1 查询文章生成记录

```http
GET /articles/{articleId}/generation-traces
```

响应：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "items": [
      {
        "id": "trace_001",
        "articleId": "article_001",
        "modelId": "model_001",
        "strategyId": "strategy_001",
        "styleId": "style_001",
        "status": "success",
        "createdAt": "2026-08-06T10:30:00+08:00"
      }
    ]
  }
}
```

## 14. 关键业务流

### 14.1 热点引用到工作台

```mermaid
sequenceDiagram
  participant U as 用户
  participant FE as 前端
  participant API as 后端
  participant DB as 数据库

  U->>FE: 勾选热点并点击引用到工作台
  FE->>API: POST /hotspots/cite-to-workbench
  API->>DB: 热点转文章素材
  API->>DB: 创建或读取文章
  API->>DB: 建立文章-素材引用关系
  API-->>FE: 返回 articleId 和 materialIds
  FE->>FE: 跳转 /workbench/:articleId
```

### 14.2 工作台从素材库选择封面图

```mermaid
sequenceDiagram
  participant U as 用户
  participant FE as 前端
  participant API as 后端

  U->>FE: 工作台点击上传
  U->>FE: 选择从素材库选择
  FE->>FE: 跳转素材管理并筛选媒体包
  U->>FE: 点击媒体包选图
  FE->>API: GET /materials/{id}
  API-->>FE: 返回媒体包图片
  U->>FE: 多选图片并确定
  FE->>API: PUT /workbench/articles/{articleId}/cover-images
  API-->>FE: 保存成功
  FE->>FE: 跳回工作台并展示缩略图
```

### 14.3 AI 根据素材生成文章

```mermaid
sequenceDiagram
  participant U as 用户
  participant FE as 前端
  participant API as 后端
  participant AI as 模型服务
  participant DB as 数据库

  U->>FE: 点击 AI 根据素材生成文章
  FE->>API: POST /workbench/articles/{articleId}/generate
  API->>DB: 读取文章引用素材
  API->>DB: 读取内容策略、风格、模型配置
  API->>AI: 请求生成文章
  AI-->>API: 返回标题、正文、摘要、标签
  API->>DB: 写入生成记录
  API-->>FE: 返回生成结果
  FE->>FE: 写入编辑区，等待用户确认保存
```

## 15. 前后端联调顺序

建议按以下顺序联调，能最快跑通核心闭环：

1. 健康检查与基础请求封装。
2. 配置类接口：内容策略、风格、信源、模型。
3. 文件上传接口。
4. 素材管理接口。
5. 热点雷达接口。
6. 热点转素材。
7. 热点引用到工作台。
8. 工作台文章读取与保存。
9. 文章管理列表与状态转换。
10. AI 根据素材生成文章。
11. 首页推荐创作角度。

## 16. MVP 暂不实现接口

以下能力暂不进入 MVP：

1. 发布到外部平台。
2. 发布数据统计。
3. 内容数据复盘。
4. 多用户、角色、管理员权限。
5. 独立 AI 创作助手会话。
6. 外部 webhook。

