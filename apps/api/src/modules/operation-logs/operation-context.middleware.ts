import { randomUUID } from 'node:crypto'
import { Injectable, type NestMiddleware } from '@nestjs/common'
import type { NextFunction, Request, Response } from 'express'
import { OperationContextService } from './operation-context.service'

@Injectable()
export class OperationContextMiddleware implements NestMiddleware {
  constructor(private readonly context: OperationContextService) {}

  use(req: Request, _res: Response, next: NextFunction): void {
    const incoming = req.header('x-request-id')?.trim()
    this.context.run(
      {
        requestId: incoming && incoming.length <= 64 ? incoming : randomUUID(),
        method: req.method,
        path: req.originalUrl,
        ip: req.ip,
        userAgent: req.header('user-agent'),
        requestStartedAtMs: Date.now(),
      },
      next,
    )
  }
}
