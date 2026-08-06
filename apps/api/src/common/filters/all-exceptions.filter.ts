import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common'
import { Response } from 'express'
import { ApiCode, fail } from '../response'

/** 兜底过滤器：未分类异常 → 50000 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name)

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp()
    const response = ctx.getResponse<Response>()

    if (exception instanceof HttpException) {
      // 已由 HttpExceptionFilter 处理，此处兜底转发
      response
        .status(exception.getStatus())
        .json(exception.getResponse())
      return
    }

    this.logger.error(
      exception instanceof Error ? exception.stack : String(exception),
    )
    response.status(500).json(fail(ApiCode.INTERNAL_ERROR, '服务器内部错误'))
  }
}
