# 灵感创伴 Vibe Scribe

热点雷达与 AI 辅助内容创作系统。面向个人创作者，从信源、热点、素材、内容策略与风格规则形成创作机会，在创作工作台完成从灵感到已完成文章的全过程。

## 技术栈

- **前端**：Vue 3 + TypeScript + Vite + Pinia + Vue Router + Naive UI（`apps/web`）
- **后端**：NestJS + Prisma + MySQL 8（`apps/api`）
- **共享**：TypeScript 类型与枚举（`packages/shared`）
- **测试**：Vitest（前端/共享）、Jest（后端）

## 快速开始

```bash
# 1. 安装依赖（npm workspaces）
npm install

# 2. 配置数据库（复制 apps/api/.env.example 为 apps/api/.env 并填写）
DATABASE_URL="mysql://root:PASSWORD@localhost:3306/vibe_scribe"
PORT=3100                 # 3000/3001 常被占用

# 3. 初始化数据库（migration + 种子数据）
npm run prisma:migrate --workspace @vibe-scribe/api
npm run prisma:seed --workspace @vibe-scribe/api

# 4. 启动前后端（两个终端）
npm run dev:api     # http://localhost:3100/api
npm run dev:web     # http://localhost:5173
```

> 端口说明：后端默认 3100（避免与本机其他项目的 3000/3001 冲突），前端 5173，vite 已配置 `/api` 与 `/uploads` 代理到 3100。

## 测试

```bash
npm run test:api      # 后端 Jest（81 个单测）
npm run test:web      # 前端 Vitest
npm test              # 全部
```

## 模块清单

| 模块 | 前端页面 | 后端接口前缀 |
| --- | --- | --- |
| 首页看板 | `/` | `/api/dashboard` |
| 文章管理 | `/articles` | `/api/articles` |
| 创作工作台 | `/workbench/:articleId` | `/api/workbench/articles/:id` |
| 素材管理 | `/materials` | `/api/materials`、`/api/uploads` |
| 热点雷达 | `/hotspots` | `/api/hotspots` |
| 内容策略 | `/strategies` | `/api/content-strategies` |
| 风格管理 | `/styles` | `/api/styles` |
| 信源管理 | `/sources` | `/api/sources` |
| 模型管理 | `/models` | `/api/models` |

## 核心业务规则

- **文章状态机**：`idea → ready_to_draft → draft → completed → archived`，正文为空不能标记完成，归档可恢复。
- **引用而不复制**：文章只保存素材引用关系；热点转素材按 `hotspot_id` 去重。
- **API Key 安全**：前端提交明文，后端 AES-256-GCM 加密存储，列表仅返回脱敏结果。
- **自动保存**：工作台输入防抖保存；AI 失败不覆盖用户正文；关键节点写 ArticleVersion。
- **AI 降级**：无可用模型或调用失败时降级为规则 mock，创作流程不中断（接入真实模型见下）。

## 接入真实 AI 模型

1. 在「模型管理」新建模型（协议选择 `openai_compatible` 或 `anthropic`，填写 Base URL、模型 ID、真实 API Key）。
2. 启用该模型并设为默认用途。
3. 创作工作台「AI 根据素材生成文章」将优先调用真实模型；失败自动降级 mock。
4. 每次调用写入 `generation_traces` 供追溯。

## 文档

- 需求与规格：`docs/deliverables/`（MVP vNext 为规范基线）
- 实施计划：`docs/superpowers/plans/2026-08-06-vibe-scribe-master-plan.md`
- 原型：`docs/prototypes/v2/index.html`

## 后续计划

- [ ] Phase 4 收口：空态/校验/删除确认补全、响应式、E2E 自动化（webapp-testing）
- [ ] 真实热点采集（信源抓取、AI 摘要）
- [ ] 数据复盘与发布模块（明确不在本 MVP 范围）
