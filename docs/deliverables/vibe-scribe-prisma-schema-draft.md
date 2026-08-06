# Vibe Scribe · Prisma Schema 草案 v0.1

**文档状态**：开发前 schema 草案  
**编制日期**：2026-08-06  
**技术栈**：Prisma + MySQL 8  

## 1. 设计约定

- 主键统一使用 `String @id @default(uuid())`。
- 表名使用 snake_case，Prisma Model 使用 PascalCase。
- 时间字段统一为 `createdAt`、`updatedAt`，映射到 `created_at`、`updated_at`。
- 多标签、快照类字段使用 MySQL `Json`。
- 核心关系不用 JSON，例如文章引用素材、媒体包文件必须独立表。
- 第一版个人使用，但保留 `userId` 可选字段，后续扩展多用户时不用大改表。
- 删除策略第一版建议业务层“确认后硬删除”；若后续要恢复，可加 `deletedAt` 软删除字段。

## 2. Prisma schema 草案

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "mysql"
  url      = env("DATABASE_URL")
}

enum ArticleStatus {
  idea
  ready_to_draft
  draft
  completed
  archived
}

enum MaterialType {
  article
  media_pack
}

enum MaterialSourceType {
  manual_upload
  hotspot_radar
}

enum CommonConfigStatus {
  active
  disabled
}

enum StyleStatus {
  draft
  active
  disabled
  archived
}

enum MaterialStatus {
  active
  disabled
  archived
}

enum HotspotType {
  article
}

enum MediaKind {
  image
  video
}

enum MaterialUsageType {
  reference
  cover_image
  evidence
}

enum AddedBy {
  user
  system
  ai
}

enum GenerationTargetType {
  article
  material
  hotspot
  style_check
}

enum GenerationAction {
  generate_draft
  rewrite
  extract_material
  summarize
  recommend_opportunities
  check_quality
}

enum GenerationStatus {
  pending
  success
  failed
}

enum ArticleVersionSource {
  manual
  ai_generate
  ai_rewrite
  restore
}

model Article {
  id                 String        @id @default(uuid())
  userId             String?       @map("user_id")
  title              String?       @db.VarChar(255)
  topic              String?       @db.VarChar(255)
  angle              String?       @db.VarChar(255)
  summary            String?       @db.Text
  body               String?       @db.LongText
  status             ArticleStatus @default(idea)
  tags               Json?
  coverImageIds      Json?         @map("cover_image_ids")
  strategyId         String?       @map("strategy_id")
  styleId            String?       @map("style_id")
  archivedFromStatus String?       @map("archived_from_status") @db.VarChar(32)
  createdAt          DateTime      @default(now()) @map("created_at")
  updatedAt          DateTime      @updatedAt @map("updated_at")

  strategy           ContentStrategy?  @relation(fields: [strategyId], references: [id], onDelete: SetNull)
  style              StyleProfile?     @relation(fields: [styleId], references: [id], onDelete: SetNull)
  materials          ArticleMaterial[]
  versions           ArticleVersion[]

  @@index([status])
  @@index([updatedAt])
  @@map("articles")
}

model Material {
  id          String             @id @default(uuid())
  userId      String?            @map("user_id")
  type        MaterialType
  title       String             @db.VarChar(255)
  description String?            @db.Text
  keyword     String             @db.VarChar(255)
  keywords    Json?
  aiSummary   String?            @map("ai_summary") @db.Text
  body        String?            @db.LongText
  myThought   String?            @map("my_thought") @db.Text
  sourceType  MaterialSourceType @default(manual_upload) @map("source_type")
  sourceText  String?            @map("source_text") @db.VarChar(255)
  originalUrl String?            @map("original_url") @db.VarChar(1024)
  sourceId    String?            @map("source_id")
  hotspotId   String?            @map("hotspot_id")
  status      MaterialStatus     @default(active)
  collectedAt String?            @map("collected_at") @db.VarChar(255)
  createdAt   DateTime           @default(now()) @map("created_at")
  updatedAt   DateTime           @updatedAt @map("updated_at")

  source      SourceConfig?      @relation(fields: [sourceId], references: [id], onDelete: SetNull)
  hotspot     Hotspot?           @relation(fields: [hotspotId], references: [id], onDelete: SetNull)
  files       MediaFile[]
  articles    ArticleMaterial[]

  @@index([type])
  @@index([status])
  @@index([hotspotId])
  @@index([sourceId])
  @@map("materials")
}

model MediaFile {
  id           String    @id @default(uuid())
  materialId   String    @map("material_id")
  kind         MediaKind
  name         String    @db.VarChar(255)
  mimeType     String?   @map("mime_type") @db.VarChar(128)
  size         BigInt?
  url          String    @db.VarChar(1024)
  thumbnailUrl String?   @map("thumbnail_url") @db.VarChar(1024)
  sortOrder    Int       @default(0) @map("sort_order")
  createdAt    DateTime  @default(now()) @map("created_at")

  material     Material  @relation(fields: [materialId], references: [id], onDelete: Cascade)

  @@index([materialId])
  @@map("media_files")
}

model ArticleMaterial {
  id         String            @id @default(uuid())
  articleId  String            @map("article_id")
  materialId String            @map("material_id")
  usageType  MaterialUsageType @default(reference) @map("usage_type")
  note       String?           @db.VarChar(255)
  addedBy    AddedBy           @default(user) @map("added_by")
  addedAt    DateTime          @default(now()) @map("added_at")

  article    Article           @relation(fields: [articleId], references: [id], onDelete: Cascade)
  material   Material          @relation(fields: [materialId], references: [id], onDelete: Cascade)

  @@unique([articleId, materialId, usageType])
  @@index([articleId])
  @@index([materialId])
  @@map("article_materials")
}

model Hotspot {
  id          String             @id @default(uuid())
  type        HotspotType        @default(article)
  title       String             @db.VarChar(255)
  keyword     String             @db.VarChar(255)
  summary     String?            @db.Text
  content     String?            @db.LongText
  sourceId    String?            @map("source_id")
  sourceText  String?            @map("source_text") @db.VarChar(255)
  sourceUrl   String?            @map("source_url") @db.VarChar(1024)
  collectedAt String?            @map("collected_at") @db.VarChar(255)
  status      CommonConfigStatus @default(active)
  createdAt   DateTime           @default(now()) @map("created_at")
  updatedAt   DateTime           @updatedAt @map("updated_at")

  source      SourceConfig?      @relation(fields: [sourceId], references: [id], onDelete: SetNull)
  materials   Material[]

  @@index([type])
  @@index([status])
  @@index([sourceId])
  @@map("hotspots")
}

model ContentStrategy {
  id           String             @id @default(uuid())
  userId       String?            @map("user_id")
  name         String             @db.VarChar(255)
  industry     String             @default("通用") @db.VarChar(255)
  description  String?            @db.Text
  audience     String             @db.Text
  businessGoal String?            @map("business_goal") @db.Text
  painPoints   String?            @map("pain_points") @db.Text
  angles       String?            @db.Text
  tone         String?            @db.Text
  status       CommonConfigStatus @default(active)
  isCurrent    Boolean            @default(false) @map("is_current")
  createdAt    DateTime           @default(now()) @map("created_at")
  updatedAt    DateTime           @updatedAt @map("updated_at")

  articles     Article[]

  @@index([status])
  @@index([isCurrent])
  @@map("content_strategies")
}

model StyleProfile {
  id          String      @id @default(uuid())
  userId      String?     @map("user_id")
  name        String      @db.VarChar(255)
  description String?     @db.Text
  prompt      String      @db.LongText
  status      StyleStatus @default(draft)
  createdAt   DateTime    @default(now()) @map("created_at")
  updatedAt   DateTime    @updatedAt @map("updated_at")

  articles    Article[]

  @@index([status])
  @@map("styles")
}

model SourceConfig {
  id          String             @id @default(uuid())
  userId      String?            @map("user_id")
  name        String             @db.VarChar(255)
  status      CommonConfigStatus @default(active)
  type        String             @db.VarChar(64)
  url         String?            @db.VarChar(1024)
  reliability String?            @db.VarChar(32)
  description String?            @db.Text
  createdAt   DateTime           @default(now()) @map("created_at")
  updatedAt   DateTime           @updatedAt @map("updated_at")

  hotspots    Hotspot[]
  materials   Material[]

  @@index([status])
  @@index([type])
  @@map("sources")
}

model ModelConfig {
  id              String             @id @default(uuid())
  userId          String?            @map("user_id")
  protocol        String             @db.VarChar(64)
  name            String             @db.VarChar(255)
  modelId         String             @map("model_id") @db.VarChar(255)
  baseUrl         String             @map("base_url") @db.VarChar(1024)
  apiKeyEncrypted String             @map("api_key_encrypted") @db.Text
  status          CommonConfigStatus @default(active)
  purpose         String?            @db.VarChar(255)
  description     String?            @db.Text
  createdAt       DateTime           @default(now()) @map("created_at")
  updatedAt       DateTime           @updatedAt @map("updated_at")

  traces          GenerationTrace[]

  @@index([status])
  @@map("model_configs")
}

model GenerationTrace {
  id               String               @id @default(uuid())
  targetType       GenerationTargetType @map("target_type")
  targetId         String?              @map("target_id")
  action           GenerationAction
  modelConfigId    String?              @map("model_config_id")
  requestSnapshot  Json?                @map("request_snapshot")
  responseSnapshot Json?                @map("response_snapshot")
  status           GenerationStatus     @default(pending)
  errorMessage     String?              @map("error_message") @db.Text
  createdAt        DateTime             @default(now()) @map("created_at")

  modelConfig      ModelConfig?         @relation(fields: [modelConfigId], references: [id], onDelete: SetNull)
  versions         ArticleVersion[]

  @@index([targetType, targetId])
  @@index([modelConfigId])
  @@map("generation_traces")
}

model ArticleVersion {
  id                String               @id @default(uuid())
  articleId         String               @map("article_id")
  title             String?              @db.VarChar(255)
  body              String?              @db.LongText
  source            ArticleVersionSource
  generationTraceId String?              @map("generation_trace_id")
  createdAt         DateTime             @default(now()) @map("created_at")

  article           Article              @relation(fields: [articleId], references: [id], onDelete: Cascade)
  generationTrace   GenerationTrace?     @relation(fields: [generationTraceId], references: [id], onDelete: SetNull)

  @@index([articleId])
  @@index([generationTraceId])
  @@map("article_versions")
}
```

## 3. Prisma 注意事项

### 3.1 MySQL Fulltext

Prisma 对 MySQL `FULLTEXT INDEX` 的支持和迁移表现需要在工程初始化时验证。若迁移生成不符合预期，建议：

1. 先用普通索引完成 MVP。
2. 搜索逻辑使用 `LIKE` 或后端拼接字段。
3. 后续再通过 SQL migration 补 fulltext。

### 3.2 JSON 字段

以下字段可以保留 JSON：

- `Article.tags`
- `Article.coverImageIds`
- `Material.keywords`
- `GenerationTrace.requestSnapshot`
- `GenerationTrace.responseSnapshot`

不建议 JSON 化：

- `ArticleMaterial`
- `MediaFile`
- `ModelConfig`
- 状态字段

### 3.3 API Key 字段

`ModelConfig.apiKeyEncrypted` 只保存密文。接口层规则：

- 创建/编辑接口接收明文 `apiKey`。
- 服务端写入前加密。
- 列表和详情接口只返回 `apiKeyMasked`。
- 不提供返回明文 API Key 的接口。

## 4. 初始种子数据建议

第 0 期建议写入：

- 2 条内容策略。
- 3 条风格规则。
- 2 条信源。
- 2 条模型配置，API Key 使用测试密文。
- 6 条热点。
- 5 条文章示例。
- 2 条文章素材、1 条媒体包素材。

种子数据用于前端页面联调，不用于生产。

