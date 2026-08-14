import {
  Global,
  MiddlewareConsumer,
  Module,
  type NestModule,
  RequestMethod,
} from '@nestjs/common'
import { OperationLogsController } from './operation-logs.controller'
import { OperationLogsService } from './operation-logs.service'
import { OperationContextMiddleware } from './operation-context.middleware'
import { OperationContextService } from './operation-context.service'

@Global()
@Module({
  controllers: [OperationLogsController],
  providers: [OperationLogsService, OperationContextService, OperationContextMiddleware],
  exports: [OperationLogsService, OperationContextService],
})
export class OperationLogsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(OperationContextMiddleware)
      .forRoutes({ path: '{*splat}', method: RequestMethod.ALL })
  }
}
