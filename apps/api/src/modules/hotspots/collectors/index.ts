import type { HotspotCollector } from './hotspot-collector.interface'
import { Kr36Collector } from './36kr.collector'
import { SspaiCollector } from './sspai.collector'

/** 已注册的采集器 */
export const COLLECTORS: HotspotCollector[] = [new Kr36Collector(), new SspaiCollector()]
