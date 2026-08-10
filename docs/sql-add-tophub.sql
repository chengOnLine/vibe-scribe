-- 添加 TopHub 信源配置到数据库
-- 数据库：vibe_scribe
-- 执行方式：在 MySQL 客户端或命令行执行

USE vibe_scribe;

-- 检查是否已存在
SELECT id, name, url FROM sources WHERE url = 'https://tophub.today/';

-- 插入 TopHub 信源
INSERT INTO sources (name, url, description, status, created_at, updated_at)
VALUES (
  'TopHub',
  'https://tophub.today/',
  '全网热点聚合平台，聚合36氪、少数派、爱范儿等多渠道热点数据',
  'active',
  NOW(),
  NOW()
);

-- 验证插入结果
SELECT id, name, url, status, created_at FROM sources WHERE url = 'https://tophub.today/';
