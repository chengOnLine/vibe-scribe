import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common'
import { Response } from 'express'
import { ApiCode, fail } from '../response'
import { AiServiceException } from '../errors/ai-service.exception'

/**
 * 全局兜底过滤器：
 * - HttpException：转换为统一响应结构
 *   - ValidationPipe 校验失败（message 为数组）→ 40002，data.field 指明首个字段
 *   - NotFound → 40400，Conflict → 40900
 *   - 其余按状态码映射
 * - 其他异常 → 50000
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name)

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp()
    const response = ctx.getResponse<Response>()

    if (exception instanceof AiServiceException) {
      response
        .status(500)
        .json(fail(exception.errorCode, exception.message))
      return
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus()
      const exceptionResponse = exception.getResponse()

      let code =
        status === HttpStatus.NOT_FOUND
          ? ApiCode.NOT_FOUND
          : status === HttpStatus.CONFLICT
            ? ApiCode.CONFLICT
            : status === HttpStatus.BAD_REQUEST
              ? ApiCode.BAD_REQUEST
              : status
      let message: string | string[] = exception.message
      let data: { field?: string } = {}

      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const body = exceptionResponse as Record<string, unknown>
        if (Array.isArray(body.message)) {
          // ValidationPipe 校验失败
          code = ApiCode.VALIDATION_FAILED
          message = body.message as string[]
          const first = body.message[0] as string
          // 英文属性名消息可提取 field（如 "audience must be a string"）；中文消息仅展示 message
          const fieldMatch = first.match(/^([a-zA-Z0-9_]+)/)
          if (fieldMatch) data = { field: fieldMatch[1] }
        } else if (typeof body.message === 'string') {
          message = body.message
        } else if (body.message && typeof body.message === 'object') {
          message = String(body.message)
        }
        // 手动 BadRequestException({ message, field }) 保留 field
        if (typeof body.field === 'string') {
          data = { field: body.field }
        }
      }

      const displayMessage = Array.isArray(message)
        ? message.join('; ')
        : message
      response.status(status).json(fail(code, displayMessage, data))
      return
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception))
    response.status(500).json(fail(ApiCode.INTERNAL_ERROR, '服务器内部错误'))
  }
}
