# Vibe Scribe (灵感创伴)

热点雷达与 AI 辅助内容创作系统。个人创作者从信源 / 热点 / 素材 / 内容策略 / 风格规则形成创作机会，在创作工作台完成从灵感到已完成文章的全过程。数据基线以 `docs/deliverables/vibe-scribe-mvp-requirements-vnext.md`（MVP vNext 系列）为准。

## 快速命令

```bash
# 安装
npm install

# 开发（两个终端）
npm run dev:api    # http://localhost:3100/api
npm run dev:web    # http://localhost:5173

# 数据库
npm run prisma:migrate --workspace @vibe-scribe/api
npm run prisma:seed --workspace @vibe-scribe/api

# 测试
npm run test:api    # 后端 Jest（99 个单测）
npm run test:web    # 前端 Vitest
npm run test:e2e    # Playwright E2E（需先启动前后端）

# 构建
npm run build        # shared → web → api
npm run build --workspace @vibe-scribe/shared   # 修改共享包后重建
```

## 架构（npm workspaces 单仓）

| 目录 | 说明 |
| --- | --- |
| `apps/web/` | Vue 3 + TS + Vite + Pinia + Vue Router + Naive UI |
| `apps/api/` | NestJS + Prisma + MySQL 8 |
| `packages/shared/` | 共享枚举与类型 `@vibe-scribe/shared`，改后需重建 |
| `e2e/` | Playwright E2E（系统 Chrome，`channel: 'chrome'`） |
| `docs/deliverables/` | 需求 / API / 技术方案（MVP vNext 为规范基线） |
| `docs/superpowers/plans/` | 实施计划 |

## 规范基线（重要）

枚举以 `packages/shared/src/enums.ts` 为准，遵循 MVP vNext 系列：

- **文章状态**：`idea` / `ready_to_draft` / `draft` / `completed` / `archived`
- **配置启停**：`active` / `disabled`；风格另有 `draft` / `archived`
- **素材来源**：`manual_upload` / `hotspot_radar`
- **模型用途（多选）**：`general` / `generate_draft` / `rewrite` / `summarize` / `recommend_opportunities` / `check_quality`
- 前端展示中文标签（灵感/草稿/启用…），接口与 DB 用上述英文枚举

## API 约定

- 统一前缀 `/api`；统一响应 `{ code, message, data }`；分页 `{ items, total, page, pageSize }`
- 错误码：`0` 成功 / `40001` 参数 / `40002` 校验（`data.field`）/ `40400` 不存在 / `40900` 冲突 / `50000` 内部 / `50010` AI 失败 / `50020` 上传失败
- 分页参数 `page`（默认 1）/ `pageSize`（默认 20，≤100）/ `keyword`
- 全局 TransformInterceptor 包装成功响应、AllExceptionsFilter 统一错误结构，service 直接返回数据即可
- 前端开发代理 `/api` 与 `/uploads` → `localhost:3100`

## 核心业务规则

1. **文章状态机**：`idea → ready_to_draft → draft → completed → archived`；正文为空不能标记完成；归档记录 `archivedFromStatus`，恢复回归档前状态
2. **引用而不复制**：文章只存 `ArticleMaterial` 引用关系；热点转素材按 `hotspot_id` / `source_url` 去重
3. **删除保护**：被引用素材删除返回 `40900`，提示先解除引用或停用
4. **自动保存**：工作台防抖保存；AI 失败不覆盖用户正文；关键节点写 `ArticleVersion`
5. **封面图**：最多 6 张，必须 `image` 类型
6. **AI 路由**：任务按模型 `purposes` 数组路由（`array_contains` 匹配目标用途或 `general`），无可用模型降级 mock 不中断创作
7. **API Key 安全**：前端提交明文，后端 AES-256-GCM 加密存 `apiKeyEncrypted`，列表仅返回 `apiKeyMasked`；解密后含 `test` 视为测试占位 key（不打外部请求、不做真实连通性测试）
8. **信源采集器**：`apps/api/src/modules/hotspots/collectors/` 下新增信源需实现 `HotspotCollector` 接口并注册到 `index.ts`

## 后端模块结构

`apps/api/src/modules/<name>/` 下：`controller.ts`、`service.ts`、`module.ts`、`dto/`、`*.spec.ts`。业务模块：

```
content-strategies / styles / sources / models / materials / articles / workbench
hotspots / dashboard / ai / files / generation-traces（内部）
```

公共：`common/`（响应/过滤器/拦截器/DTO 基类）、`prisma/`（Global PrismaService）、`security/`（加密/脱敏/key-utils）。

## 测试约定（TDD）

- 每个后端模块配 `service.spec.ts`（mock Prisma）；状态机/纯函数单独单测
- **先写失败测试（红）→ 最小实现（绿）→ 全量回归 → 提交**
- 前端工具函数放 `apps/web/src/utils/` 并配 `*.spec.ts`
- 提交信息：`feat|fix|docs|chore(范围): 说明`，结尾 `Co-Authored-By: Claude <noreply@anthropic.com>`

## 环境注意

- API 端口 **3100**（3000/3001 被其他项目占用），前端 5173
- MySQL 本地 3306，库 `vibe_scribe`，凭据在 `apps/api/.env`
- **Windows 下跑后端测试务必先 `cd apps/api`**，否则 jest 会用根目录默认 babel 配置导致解析失败
- 修改 `schema.prisma` 后：`npx prisma migrate dev --name <说明>`；若 API dev server 运行中会锁 query engine DLL，需先停服再 `prisma generate`
- `nest build` 增量缓存（tsbuildinfo）已移入 `dist/`，避免 `deleteOutDir` + `incremental` 产生空输出
- 工作目录在 Bash 会话间会保留，跨目录命令请显式 `cd` 到目标
