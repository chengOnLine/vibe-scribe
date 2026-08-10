# 添加 TopHub 信源配置

## 1. 启动数据库并生成迁移
```bash
cd apps/api
npm run prisma:migrate dev --name add_tophub_source
npm run prisma:seed
```

## 2. 在信源表中插入 TopHub 配置

```sql
INSERT INTO sources (name, url, description, status, created_at, updated_at)
VALUES ('TopHub', 'https://tophub.today/', '全网热点聚合平台，聚合36氪、少数派、爱范儿等多渠道热点数据', 'active', NOW(), NOW());
```

## 3. 或者通过 API 添加（推荐）

```bash
curl -X POST http://localhost:3100/api/sources \
  -H "Content-Type: application/json" \
  -d '{
    "name": "TopHub",
    "url": "https://tophub.today/",
    "description": "全网热点聚合平台，聚合36氪、少数派、爱范儿等多渠道热点数据",
    "status": "active"
  }'
```

## 4. 重启 API 服务
```bash
npm run dev:api
```

## 使用方式

添加信源后，可以在以下场景使用：
- **信源管理页面**：手动添加/编辑/删除信源
- **热点雷达**：选择 TopHub 作为采集来源
- **素材管理**：从 TopHub 导入热点素材

## 采集说明

TopHub 采集器会：
- 抓取 TopHub 首页热点列表
- 提取标题、链接、来源、热度信息
- 自动计算热度分数（1-99分）
- 支持关键词过滤

采集数据不包含正文内容，需要通过 AI 富化生成摘要。
