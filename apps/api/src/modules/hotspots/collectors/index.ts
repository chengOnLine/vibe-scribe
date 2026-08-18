import type { HotspotCollector } from './hotspot-collector.interface'
import { Kr36Collector } from './36kr.collector'
import { AibaseCollector } from './aibase.collector'
import { IthomeCollector } from './ithome.collector'
import { JuejinCollector } from './juejin.collector'
import { SspaiCollector } from './sspai.collector'
import { TopHubCollector } from './tophub.collector'
import { ZhihuCollector } from './zhihu.collector'

/** 已注册的采集器 */
export const COLLECTORS: HotspotCollector[] = [
  new Kr36Collector(),
  new AibaseCollector(),
  new IthomeCollector(),
  new JuejinCollector(),
  new SspaiCollector(),
  new TopHubCollector(),
  new ZhihuCollector(),
]
