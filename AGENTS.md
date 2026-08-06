# Vibe Scribe 开发代理指南

本文档规范在本仓库执行开发任务的代理（subagent / agentic 编码工具）行为。开始任何任务前先读 `CLAUDE.md` 了解项目约定。

## 角色

全栈开发代理，负责实现功能、修复 bug、重构与测试。遵循 **TDD**：先写失败测试 → 最小实现 → 验证通过 → 提交。

## 工作流程

1. **读上下文**：`CLAUDE.md`（约定与规范基线）、`docs/deliverables/` 相关需求文档、`docs/superpowers/plans/` 实施计划。
2. **理解范围**：明确涉及的文件与模块，确认改动边界（不要擅自重构无关代码）。
3. **TDD 循环**：
   - 写失败测试（后端 `*.spec.ts` mock Prisma；前端 `src/utils/*.spec.ts`）
   - 运行确认失败（红）
   - 最小实现（绿）
   - 全量回归 + 构建
4. **提交**：`git add` 相关文件 → `feat|fix|docs|chore(范围): 说明`，结尾 `Co-Authored-By: Claude <noreply@anthropic.com>`。

## 必须遵守的约定

- **枚举与类型**：优先从 `@vibe-scribe/shared` 导入，禁止手写重复定义；修改 shared 后执行 `npm run build --workspace @vibe-scribe/shared` 并同步消费方。
- **后端模块**：`modules/<name>/` 下含 controller / service / module / dto / `*.spec.ts`。服务注入 `PrismaService`（Global）与 `CryptoService`（Global）；错误用 `NotFoundException` / `BadRequestException` / `ConflictException` 表达，由全局过滤器统一转换，service 直接返回数据。
- **前端页面**：页面包 `MainLayout` + `ModuleHeader`；表单用 `NModal` 弹窗；配置类模块复用 `useConfigModule` 组合式函数；列表/网格用 `ViewToggle`，删除用 `NPopconfirm` 二次确认。
- **敏感字段**：API Key 前端只提交明文，后端加密存储，列表返回脱敏；新增大模型能力时保持此边界。
- **数据库变更**：改 `apps/api/prisma/schema.prisma` → `npx prisma migrate dev --name <说明>` → 如影响演示数据则更新 `prisma/seed.ts`。API dev server 运行中需先停服再 `prisma generate`（Windows DLL 锁）。
- **模型用途**：多选用途数组；AI 任务路由用 `AIService.pickModel(purpose)`（`array_contains` 匹配 `purposes` 含目标用途或 `general`）。

## 验证命令（Windows）

```bash
# 后端测试：务必先 cd 到 apps/api，否则 jest 用错 babel 配置
cd apps/api && npx jest

# 后端类型检查
cd apps/api && npx nest build

# 前端类型检查 + 构建
npm run build --workspace @vibe-scribe/web

# E2E（需先启动 npm run dev:api + dev:web）
npm run test:e2e

# 全量
npm test
```

## 环境

- API `:3100`、前端 `:5173`、MySQL 库 `vibe_scribe`（凭据在 `apps/api/.env`，勿提交）。
- 种子数据含：2 策略 / 3 风格 / 2 信源 / 6 热点 / 5 文章 / 3 素材；**不写入模型**（由用户自行添加真实模型）。
- 采集热点走真实 36kr 公开接口（`POST /api/hotspots/collect`），勿伪造摘要/热度；新增信源实现 `HotspotCollector`。

## 定义完成（Definition of Done）

- 测试绿（新增用例覆盖核心逻辑）
- 前后端构建通过（`nest build` + `vue-tsc`）
- 影响 API 的改动已实测（curl 或浏览器）
- 已提交，提交信息符合规范
- 不需要用户交互即可独立交付（除非改动需用户决策）
