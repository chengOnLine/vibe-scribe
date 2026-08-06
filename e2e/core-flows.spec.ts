import { expect, test, type Page } from '@playwright/test'

/** 前置：后端 3100 + 前端 5173 需已启动（npm run dev:api / dev:web） */

async function gotoPage(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'networkidle' })
}

/** 找到包含指定文本的按钮 */
function buttonByText(page: Page, text: string) {
  return page.locator('button', { hasText: text })
}

test.describe('Vibe Scribe 核心链路 E2E', () => {
  test('链路 1：热点雷达 → 转素材 → 素材管理查看', async ({ page }) => {
    await gotoPage(page, '/hotspots')
    await page.waitForSelector('.hotspot-card')
    const firstCard = page.locator('.hotspot-card').first()
    const title = (await firstCard.locator('.card-title').textContent())?.trim() ?? ''

    // 勾选第一个热点并转素材
    await firstCard.locator('.n-checkbox').click()
    await expect(page.locator('.selected-count')).toContainText('已选择 1 个热点')
    await buttonByText(page, '转为素材').click()

    // 跳转素材管理并验证该热点已入库
    await gotoPage(page, '/materials')
    await page.waitForSelector('.material-card')
    await expect(page.locator('.material-card', { hasText: title }).first()).toBeVisible()
  })

  test('链路 2：热点雷达 → 引用到工作台 → 自动入库', async ({ page }) => {
    await gotoPage(page, '/hotspots')
    await page.waitForSelector('.hotspot-card')
    const title = (await page.locator('.hotspot-card').nth(1).locator('.card-title').textContent())?.trim() ?? ''

    await page.locator('.hotspot-card').nth(1).locator('.n-checkbox').click()
    await buttonByText(page, '引用到工作台').click()

    // 跳转工作台并验证引用素材带入
    await page.waitForURL(/\/workbench\//)
    await page.waitForSelector('.wb-material-item')
    await expect(page.locator('.wb-material-title', { hasText: title }).first()).toBeVisible()
  })

  test('链路 4：文章管理 → 工作台编辑 → 文章管理继续编辑', async ({ page }) => {
    await gotoPage(page, '/articles')
    await page.waitForSelector('.article-card')
    const articleCard = page.locator('.article-card').first()
    const originalTitle = (await articleCard.locator('.card-title').textContent())?.trim() ?? ''

    // 打开第一篇文章进入工作台
    await articleCard.click()
    await page.waitForURL(/\/workbench\//)
    await page.waitForSelector('.wb-title-input input')

    // 修改标题（触发防抖自动保存）
    const newSuffix = `-E2E-${Date.now().toString().slice(-6)}`
    const newTitle = `${originalTitle || '文章'}${newSuffix}`
    await page.locator('.wb-title-input input').fill(newTitle)
    await page.waitForTimeout(1500) // 等防抖保存

    // 回到文章管理验证标题已更新
    await gotoPage(page, '/articles')
    await page.waitForSelector('.article-card')
    await expect(page.locator('.article-card', { hasText: newTitle }).first()).toBeVisible()
  })

  test('链路 5：内容策略设为当前 → 首页推荐策略变化', async ({ page }) => {
    await gotoPage(page, '/strategies')
    await page.waitForSelector('.record-card')

    // 找一个非当前策略，设为当前
    const nonCurrent = page.locator('.record-card', { hasNot: page.locator('.n-tag', { hasText: '当前' }) }).first()
    if ((await nonCurrent.count()) === 0) return // 全部已是当前，跳过
    const strategyName = (await nonCurrent.locator('.card-title span').first().textContent())?.trim() ?? ''
    await nonCurrent.locator('button', { hasText: '设为当前' }).click()

    // 首页应展示该策略
    await gotoPage(page, '/')
    await page.waitForSelector('.n-statistic')
    await expect(page.locator('.stats-row')).toContainText(strategyName)
  })

  test('链路 3：工作台封面从素材库选图（选择媒体包图片）', async ({ page }) => {
    // 通过 API 准备一个含图片的媒体包
    const uploadRes = await page.request.post('http://localhost:3100/api/uploads', {
      multipart: {
        file: {
          name: 'e2e-cover.png',
          mimeType: 'image/png',
          buffer: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
            'base64',
          ),
        },
      },
    })
    expect(uploadRes.ok()).toBeTruthy()
    const media = (await uploadRes.json()).data as { id: string }
    const packRes = await page.request.post('http://localhost:3100/api/materials/media-packs', {
      data: { title: 'E2E 封面媒体包', keywords: ['E2E'], mediaFileIds: [media.id] },
    })
    expect(packRes.ok()).toBeTruthy()

    // 新建文章进入工作台
    const articleRes = await page.request.post('http://localhost:3100/api/workbench/articles', {
      data: {},
    })
    const articleId = ((await articleRes.json()).data as { articleId: string }).articleId
    await gotoPage(page, `/workbench/${articleId}`)
    await page.waitForSelector('.wb-cover')

    // 打开素材库选图
    await buttonByText(page, '从素材库选图').click()
    await page.waitForSelector('.cover-pack')
    await expect(page.locator('.cover-item').first()).toBeVisible()

    // 选择第一张图并确认
    await page.locator('.cover-item').first().click()
    await buttonByText(page, '确认选图').click()
    await expect(page.locator('.wb-cover-thumb').first()).toBeVisible()
  })
})
