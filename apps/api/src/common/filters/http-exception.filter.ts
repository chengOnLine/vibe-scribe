import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common'
import { Response } from 'express'
import { ApiCode, fail } from '../response'

/**
 * 全局 HttpException 过滤器：
 * 将 NestJS 的 HttpException 转换为统一响应结构。
 * - ValidationPipe 抛出的 BadRequestException（message 为数组）→ 40002 表单校验失败，data.field 指明首个字段
 * - NotFoundException → 40400
 * - ConflictException → 40900
 * - 其余 → 对应状态码映射
 */
@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp()
    const response = ctx.getResponse<Response>()
    const status = exception.getStatus()
    const exceptionResponse = exception.getResponse()

    let code = status === HttpStatus.NOT_FOUND ? ApiCode.NOT_FOUND : status
    let message: string | string[] = exception.message
    let data: { field?: string } = {}

    if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
      const body = exceptionResponse as Record<string, unknown>
      if (Array.isArray(body.message)) {
        // 表单校验失败
        code = ApiCode.VALIDATION_FAILED
        message = body.message
        const first = body.message[0] as string
        const fieldMatch = first.match(/^([a-zA-Z0-9_]+)/)
        if (fieldMatch) data = { field: fieldMatch[1] }
      } else if (typeof body.message === 'string') {
        message = body.message
      }
    }

    const displayMessage = Array.isArray(message)
      ? (message as string[]).join('; ')
      : (message as string)

    response.status(status).json(fail(code, displayMessage, data))
  }
}
