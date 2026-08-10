import { TopHubCollector } from './tophub.collector'
import type { SourceConfig } from '@prisma/client'

const source = {
  id: 'source-tophub',
  name: 'TopHub',
  url: 'https://tophub.today',
  type: 'media_site',
  status: 'active',
} as SourceConfig

/** 与线上首页一致的简化 HTML：商品榜(淘宝) + 内容榜(微博热搜) */
const tophubHtml = `<!doctype html><html><body>
  <div class="cc-cd" id="node-taobao">
    <div class="cc-cd-ih">
      <div class="cc-cd-is">
        <a href="/n/taobao"><div class="cc-cd-lb"><img src="t.png"><span>淘宝</span></div></a>
      </div>
      <div class="cc-cd-sb"><span class="cc-cd-sb-st">热销总榜</span></div>
    </div>
    <div class="cc-cd-cb nano">
      <div class="cc-cd-cb-l nano-content">
        <a href="https://tophub.today/link?domain=taobao.com&url=item1" target="_blank" rel="nofollow">
          <div class="cc-cd-cb-ll"><span class="s h">1</span><span class="t">卫生巾原价¥152 券后¥35</span><span class="e">热销1000件</span></div>
        </a>
      </div>
    </div>
  </div>
  <div class="cc-cd" id="node-weibo">
    <div class="cc-cd-ih">
      <div class="cc-cd-is">
        <a href="/n/weibo"><div class="cc-cd-lb"><img src="w.png"><span>微博</span></div></a>
      </div>
      <div class="cc-cd-sb"><span class="cc-cd-sb-st">热搜榜</span></div>
    </div>
    <div class="cc-cd-cb nano">
      <div class="cc-cd-cb-l nano-content">
        <a href="https://s.weibo.com/weibo?q=%E8%83%A1%E5%BD%A6%E6%96%8C%E6%AD%8C%E7%8E%8B" target="_blank" rel="nofollow">
          <div class="cc-cd-cb-ll"><span class="s h">1</span><span class="t">胡彦斌歌王</span><span class="e">901万</span></div>
        </a>
        <a href="https://s.weibo.com/weibo?q=%E6%AD%8C%E6%89%8B%E6%8E%92%E5%90%8D" target="_blank" rel="nofollow">
          <div class="cc-cd-cb-ll"><span class="s">2</span><span class="t">歌手排名</span><span class="e">332万</span></div>
        </a>
        <a href="https://s.weibo.com/weibo?q=%E5%BE%AE%E5%8D%9A%E8%B5%84%E5%8A%A9" target="_blank" rel="nofollow">
          <div class="cc-cd-cb-ll"><span class="s">3</span><span class="t">微博资助新博主</span><span class="e">55万</span></div>
        </a>
      </div>
    </div>
  </div>
</body></html>`

/** 构造单个榜单的热点行，用于条数上限测试 */
function boardWithRows(n: number): string {
  const rows = Array.from({ length: n }, (_, i) => `
    <a href="https://s.weibo.com/weibo?q=${i}" target="_blank">
      <div class="cc-cd-cb-ll"><span class="s">${i + 1}</span><span class="t">微博热点${i + 1}</span><span class="e">${55}万</span></div>
    </a>`).join('')
  return `<div class="cc-cd">
    <div class="cc-cd-lb"><img src="w.png"><span>微博</span></div>
    <div class="cc-cd-sb"><span class="cc-cd-sb-st">热搜榜</span></div>
    <div class="cc-cd-cb nano"><div class="cc-cd-cb-l nano-content">${rows}</div></div>
  </div>`
}

describe('TopHubCollector', () => {
  const collector = new TopHubCollector()
  const fetchSpy = jest.spyOn(globalThis, 'fetch')

  beforeEach(() => {
    fetchSpy.mockReset()
    fetchSpy.mockResolvedValue({
      ok: true,
      text: async () => tophubHtml,
    } as never)
  })

  it('supports 匹配 tophub 域名信源', () => {
    expect(collector.supports(source)).toBe(true)
    expect(collector.supports({ ...source, url: 'https://36kr.com' })).toBe(false)
  })

  it('解析内容榜单：标题/URL/来源名/热度，且过滤商品榜', async () => {
    const items = await collector.collect(source)
    // 淘宝商品榜被过滤，仅剩微博热搜 3 条
    expect(items).toHaveLength(3)
    expect(items[0]).toMatchObject({
      title: '胡彦斌歌王',
      sourceUrl: 'https://s.weibo.com/weibo?q=%E8%83%A1%E5%BD%A6%E6%96%8C%E6%AD%8C%E7%8E%8B',
      sourceText: '微博',
      keyword: '胡彦斌歌王',
    })
    // 热度按档位映射：901万→90，332万→80，55万→70
    expect(items[0].heatScore).toBe(90)
    expect(items[1].heatScore).toBe(80)
    expect(items[2].heatScore).toBe(70)
    // 商品榜条目绝不出现
    expect(items.some((i) => i.title.includes('卫生巾'))).toBe(false)
  })

  it('keyword 过滤标题包含关键词', async () => {
    const items = await collector.collect(source, '歌手')
    expect(items).toHaveLength(1)
    expect(items[0].title).toBe('歌手排名')
  })

  it('单个榜单条数不超过上限', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      text: async () => boardWithRows(20),
    } as never)
    const items = await collector.collect(source)
    expect(items.length).toBeLessThanOrEqual(15)
  })

  it('采集失败 HTTP 异常时抛错', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 500 } as never)
    await expect(collector.collect(source)).rejects.toThrow('TopHub 采集失败')
  })
})
