import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('开始写入种子数据...')

  // 1. 内容策略
  const [strategyA] = await prisma.$transaction([
    prisma.contentStrategy.upsert({
      where: { id: 'strategy-ai-office' },
      update: {
        includeKeywords: [
          'AI',
          'AIGC',
          'Cursor',
          'Codex',
          'Claude',
          'Agent',
          '前端',
          '编程',
          '代码',
          '工作流',
          'Vibe Coding',
          '编程工具',
        ],
        excludeKeywords: ['国际政治', '娱乐八卦', '体育赛事', '社会突发'],
        relevanceMode: 'strict',
      },
      create: {
        id: 'strategy-ai-office',
        name: 'AI 办公实测博主',
        industry: 'AI 工具',
        description: '面向普通职场人的 AI 工具实测与陪练型账号',
        audience: '正在学习用 AI 提升效率的职场人',
        businessGoal: '咨询与工具类课程转化',
        painPoints: '不知道 AI 能做什么、学了用不上、担心被替代',
        angles: '趋势解读 / 痛点拆解 / 实操方法 / 案例拆解',
        tone: '务实、带结论、强调具体价值',
        includeKeywords: [
          'AI',
          'AIGC',
          'Cursor',
          'Codex',
          'Claude',
          'Agent',
          '前端',
          '编程',
          '代码',
          '工作流',
          'Vibe Coding',
          '编程工具',
        ],
        excludeKeywords: ['国际政治', '娱乐八卦', '体育赛事', '社会突发'],
        relevanceMode: 'strict',
        status: 'active',
        isCurrent: true,
      },
    }),
    prisma.contentStrategy.upsert({
      where: { id: 'strategy-workplace-efficiency' },
      update: {
        includeKeywords: ['职场', '效率', '面试', '简历', '副业', '方法论', '模板'],
        excludeKeywords: ['国际政治', '娱乐八卦', '体育赛事'],
        relevanceMode: 'standard',
      },
      create: {
        id: 'strategy-workplace-efficiency',
        name: '职场效率方法论',
        industry: '教育培训',
        description: '沉淀可复用的职场效率方法与模板',
        audience: '工作繁忙的职场新人',
        businessGoal: '社群与模板付费',
        painPoints: '时间碎片化、任务琐碎、重复劳动多',
        angles: '实操方法 / 认知反转 / 清单模板',
        tone: '亲切、清晰、可执行',
        includeKeywords: ['职场', '效率', '面试', '简历', '副业', '方法论', '模板'],
        excludeKeywords: ['国际政治', '娱乐八卦', '体育赛事'],
        relevanceMode: 'standard',
        status: 'active',
        isCurrent: false,
      },
    }),
  ])

  // 2. 风格规则
  await prisma.$transaction([
    prisma.styleProfile.upsert({
      where: { id: 'style-clear-method' },
      update: {},
      create: {
        id: 'style-clear-method',
        name: '清晰方法论',
        description: '适合方法论、教程和效率工具类文章',
        prompt:
          '请用克制、清晰、像朋友解释复杂工具的语气写作。文章先给结论，再解释原因，最后给三步行动建议。标题避免夸张，突出具体场景和可执行收益。',
        status: 'active',
      },
    }),
    prisma.styleProfile.upsert({
      where: { id: 'style-handson' },
      update: {},
      create: {
        id: 'style-handson',
        name: '亲切实测风',
        description: '以个人真实使用经历为主体，强调可信度',
        prompt:
          '使用第一人称叙述真实使用过程，包含具体步骤、遇到的坑和真实效果。避免夸大效果，明确标注哪些是个人体验。',
        status: 'active',
      },
    }),
    prisma.styleProfile.upsert({
      where: { id: 'style-sharp' },
      update: {},
      create: {
        id: 'style-sharp',
        name: '犀利观点风',
        description: '有明确立场和判断，制造记忆点',
        prompt:
          '给出清晰锐利的判断，先抛结论再论证。可用反问和对比强化观点，但必须基于可核实的事实。',
        status: 'draft',
      },
    }),
    prisma.styleProfile.upsert({
      where: { id: 'style-baijiahao' },
      update: {},
      create: {
        id: 'style-baijiahao',
        name: '百家号发布风',
        description: '适合百家号信息流与搜索场景，口语自然、去 AI 腔',
        prompt:
          '面向百家号大众读者写作，追求口语化、有烟火气、像真人作者手记的表达。具体要求：1）句式长短交错，多用短句和问句，避免每段都以「首先/其次/最后」或「总的来说」开头，不堆排比；2）开篇直接交代具体场景或问题（一个时间、一个动作、一句对话），不要「随着……的发展」式套话；3）用具体数字、亲身经历、身边细节代替空泛形容，允许适度个人观点和情绪词；4）段落间靠内容自然衔接，避免机械的过渡连接词；5）结尾落到一个具体可执行的建议或真实感受，不写「综上所述」式总结。整体像一个人在手机上敲出来的文章，而不是一段被格式化过的报告。',
        status: 'active',
        applicablePlatforms: ['baijiahao'],
      },
    }),
  ])

  // 3. 信源
  await prisma.$transaction([
    prisma.sourceConfig.upsert({
      where: { id: 'source-sspai' },
      update: {},
      create: {
        id: 'source-sspai',
        name: '少数派',
        status: 'active',
        type: 'blog',
        url: 'https://sspai.com',
        reliability: 'high',
        description: '效率工具与数字生活内容',
      },
    }),
    prisma.sourceConfig.upsert({
      where: { id: 'source-36kr' },
      update: {},
      create: {
        id: 'source-36kr',
        name: '36氪',
        status: 'active',
        type: 'media_site',
        url: 'https://36kr.com',
        reliability: 'high',
        description: '科技商业资讯',
      },
    }),
  ])

  // 4. 模型配置：不写入演示模型，由用户在「模型管理」自行添加真实模型

  // 5. 热点（文章类）
  await prisma.$transaction([
    prisma.hotspot.upsert({
      where: { id: 'hotspot-01' },
      update: {},
      create: {
        id: 'hotspot-01',
        title: 'AI 写作工具实测：从选题到成稿的完整流程',
        keyword: 'AI写作',
        keywords: ['AI写作', '效率工具', '选题'],
        summary: '对比三款主流 AI 写作工具在选题、初稿、润色环节的实际表现',
        content: '完整正文示例：记录了从输入选题到生成初稿再到润色的完整流程与实测结果。',
        sourceId: 'source-sspai',
        sourceText: '少数派',
        sourceUrl: 'https://sspai.com/post/ai-writing',
        heatScore: 92,
        collectedAt: new Date().toISOString(),
        status: 'active',
      },
    }),
    prisma.hotspot.upsert({
      where: { id: 'hotspot-02' },
      update: {},
      create: {
        id: 'hotspot-02',
        title: '职场人如何用 AI 把周报时间缩短到 15 分钟',
        keyword: 'AI周报',
        keywords: ['AI周报', '职场效率'],
        summary: '分享用 AI 辅助整理周报的具体 Prompt 模板与效果',
        content: '正文示例：包含三个可直接复制的周报 Prompt 模板。',
        sourceId: 'source-36kr',
        sourceText: '36氪',
        sourceUrl: 'https://36kr.com/p/ai-weekly-report',
        heatScore: 78,
        collectedAt: new Date().toISOString(),
        status: 'active',
      },
    }),
    prisma.hotspot.upsert({
      where: { id: 'hotspot-03' },
      update: {},
      create: {
        id: 'hotspot-03',
        title: 'AI 办公产品 2026 上半年盘点：谁在真正解决效率问题',
        keyword: 'AI办公',
        keywords: ['AI办公', '产品盘点'],
        summary: '从信息检索、会议纪要、文档生成三个维度盘点主流 AI 办公产品',
        content: '正文示例：逐产品评估其在真实办公场景中的效率提升。',
        sourceId: 'source-36kr',
        sourceText: '36氪',
        sourceUrl: 'https://36kr.com/p/ai-office-2026',
        heatScore: 85,
        collectedAt: new Date().toISOString(),
        status: 'active',
      },
    }),
    prisma.hotspot.upsert({
      where: { id: 'hotspot-04' },
      update: {},
      create: {
        id: 'hotspot-04',
        title: '会议纪要工具对比：谁转写最准、总结最有用',
        keyword: '会议纪要',
        keywords: ['会议纪要', '语音转写'],
        summary: '五款会议纪要工具的转写准确率与纪要质量横向对比',
        content: '正文示例：包含实测数据表与每款工具的适用场景。',
        sourceId: 'source-sspai',
        sourceText: '少数派',
        sourceUrl: 'https://sspai.com/post/meeting-notes',
        heatScore: 66,
        collectedAt: new Date().toISOString(),
        status: 'active',
      },
    }),
    prisma.hotspot.upsert({
      where: { id: 'hotspot-05' },
      update: {},
      create: {
        id: 'hotspot-05',
        title: '用 AI 做知识管理：从收集到输出的完整闭环',
        keyword: '知识管理',
        keywords: ['知识管理', 'AI'],
        summary: '如何用 AI 把收藏夹变成可输出的知识资产',
        content: '正文示例：收集、整理、内化、输出四步方法论。',
        sourceId: 'source-sspai',
        sourceText: '少数派',
        sourceUrl: 'https://sspai.com/post/ai-knowledge',
        heatScore: 71,
        collectedAt: new Date().toISOString(),
        status: 'active',
      },
    }),
    prisma.hotspot.upsert({
      where: { id: 'hotspot-06' },
      update: {},
      create: {
        id: 'hotspot-06',
        title: 'ChatGPT 团队版 vs 个人版：多人协作场景怎么选',
        keyword: 'ChatGPT',
        keywords: ['ChatGPT', '团队协作'],
        summary: '从成本、权限、协作三方面对比团队版与个人版',
        content: '正文示例：中小团队选型建议。',
        sourceId: 'source-36kr',
        sourceText: '36氪',
        sourceUrl: 'https://36kr.com/p/chatgpt-team',
        heatScore: 58,
        collectedAt: new Date().toISOString(),
        status: 'active',
      },
    }),
  ])

  // 6. 素材
  const [matArticle1, matArticle2] = await prisma.$transaction([
    prisma.material.upsert({
      where: { id: 'material-article-01' },
      update: {},
      create: {
        id: 'material-article-01',
        type: 'article',
        title: 'AI 写作工具实测报告',
        keyword: 'AI写作',
        keywords: ['AI写作', '实测'],
        description: '三款 AI 写作工具的详细实测记录',
        aiSummary: '对比了选题、初稿、润色三个环节，Claude 系在长文结构上表现最好。',
        body: '完整实测正文：从输入选题到生成初稿再到润色的完整记录。',
        myThought: '可以从"工具不是核心、工作流才是"切入写作角度。',
        sourceType: 'manual_upload',
        status: 'active',
      },
    }),
    prisma.material.upsert({
      where: { id: 'material-article-02' },
      update: {},
      create: {
        id: 'material-article-02',
        type: 'article',
        title: '周报速写 Prompt 模板合集',
        keyword: '周报',
        keywords: ['周报', 'Prompt'],
        description: '三个可直接复制的周报 Prompt 模板',
        aiSummary: '包含数据整理、进展总结、问题提炼三类模板。',
        body: '模板正文：三个 Prompt 的完整文本与使用说明。',
        sourceType: 'hotspot_radar',
        hotspotId: 'hotspot-02',
        sourceText: '36氪',
        originalUrl: 'https://36kr.com/p/ai-weekly-report',
        status: 'active',
      },
    }),
    prisma.material.upsert({
      where: { id: 'material-pack-01' },
      update: {},
      create: {
        id: 'material-pack-01',
        type: 'media_pack',
        title: 'AI 办公工具截图包',
        keyword: '截图',
        keywords: ['AI办公', '截图'],
        description: '用于文章配图的工具界面截图',
        sourceType: 'manual_upload',
        status: 'active',
      },
    }),
  ])
  console.log('素材 id:', matArticle1?.id, matArticle2?.id)

  // 7. 文章（覆盖 5 种状态）
  await prisma.$transaction([
    prisma.article.upsert({
      where: { id: 'article-idea' },
      update: {},
      create: {
        id: 'article-idea',
        topic: 'AI 写作工具是不是被高估了',
        angle: '从真实工作流出发评估 AI 写作的边界',
        summary: '灵感：想写一篇 AI 写作工具的边界分析',
        tags: ['AI写作', '工具评测'],
        status: 'idea',
        strategyId: strategyA?.id ?? null,
        sourceMode: 'manual',
      },
    }),
    prisma.article.upsert({
      where: { id: 'article-ready' },
      update: {},
      create: {
        id: 'article-ready',
        title: '用 AI 把周报时间缩短到 15 分钟',
        topic: 'AI 周报效率',
        angle: '实操方法：三个周报 Prompt 模板',
        summary: '待起稿：素材已齐，等待生成初稿',
        tags: ['周报', 'Prompt'],
        status: 'ready_to_draft',
        strategyId: 'strategy-workplace-efficiency',
        sourceMode: 'strategy_hotspot',
      },
    }),
    prisma.article.upsert({
      where: { id: 'article-draft' },
      update: {},
      create: {
        id: 'article-draft',
        title: 'AI 办公工具盘点（草稿版）',
        topic: 'AI 办公',
        angle: '从信息检索、会议纪要、文档生成三个维度盘点',
        summary: '草稿：正文写到一半',
        body: [
          '# AI 办公工具盘点',
          '',
          '2026 年上半年，AI 办公产品进入密集迭代期。',
          '',
          '## 观察维度',
          '',
          '- 信息检索',
          '- 会议纪要',
          '- 文档生成',
        ].join('\n'),
        tags: ['AI办公', '盘点'],
        status: 'draft',
        strategyId: 'strategy-ai-office',
        sourceMode: 'strategy_hotspot',
      },
    }),
    prisma.article.upsert({
      where: { id: 'article-completed' },
      update: {},
      create: {
        id: 'article-completed',
        title: '会议纪要工具实测：转写最准的是它',
        topic: '会议纪要工具',
        angle: '五款工具横向实测',
        summary: '已完成：五款会议纪要工具的转写准确率实测',
        body: [
          '# 会议纪要工具实测：转写最准的是它',
          '',
          '我们横向测试了五款会议纪要工具。',
          '',
          '## 实测结论',
          '',
          '| 工具 | 转写准确率 | 适用场景 |',
          '| --- | ---: | --- |',
          '| 工具 A | 96% | 中文会议 |',
          '| 工具 B | 91% | 多语言会议 |',
        ].join('\n'),
        tags: ['会议纪要', '实测'],
        status: 'completed',
        strategyId: 'strategy-ai-office',
        styleId: 'style-handson',
        sourceMode: 'manual',
      },
    }),
    prisma.article.upsert({
      where: { id: 'article-archived' },
      update: {},
      create: {
        id: 'article-archived',
        title: '旧选题：ChatGPT 团队版选型（已归档）',
        topic: 'ChatGPT 团队版',
        angle: '选型建议',
        summary: '已归档：内容已过时',
        body: [
          '# 旧选题：ChatGPT 团队版选型',
          '',
          '> 本文内容已过时，仅保留归档状态演示。',
          '',
          '原选型建议不再适用于当前产品版本。',
        ].join('\n'),
        tags: ['ChatGPT'],
        status: 'archived',
        archivedFromStatus: 'draft',
        sourceMode: 'manual',
      },
    }),
  ])

  // 8. 素材引用关系
  await prisma.articleMaterial.upsert({
    where: {
      articleId_materialId_usageType: {
        articleId: 'article-ready',
        materialId: 'material-article-02',
        usageType: 'reference',
      },
    },
    update: {},
    create: {
      articleId: 'article-ready',
      materialId: 'material-article-02',
      usageType: 'reference',
    },
  })

  // 9. 文章分组演示数据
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

  console.log('✅ 种子数据写入完成')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
