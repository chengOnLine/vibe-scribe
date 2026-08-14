import { Injectable } from '@nestjs/common'
import { AsyncLocalStorage } from 'node:async_hooks'

export interface OperationContext {
  requestId?: string
  method?: string
  path?: string
  ip?: string
  userAgent?: string
  requestStartedAtMs?: number
  taskRunId?: string
  taskKey?: string
  taskStartedAtMs?: number
}

@Injectable()
export class OperationContextService {
  private readonly storage = new AsyncLocalStorage<OperationContext>()

  get(): OperationContext | undefined {
    return this.storage.getStore()
  }

  run<T>(values: OperationContext, callback: () => T): T {
    return this.storage.run({ ...this.get(), ...values }, callback)
  }
}
