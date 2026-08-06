import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common'
import { Observable, map } from 'rxjs'
import type { ApiResponse } from '../response'
import { ok } from '../response'

/**
 * 全局成功响应拦截器：
 * 将 controller 返回的普通数据包装为统一 ApiResponse 结构。
 * 已显式返回 ApiResponse（含 code/data）或流式响应（Buffer/Readable）时不重复包装。
 */
@Injectable()
export class TransformInterceptor<T>
  implements NestInterceptor<T, ApiResponse<T> | T>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiResponse<T> | T> {
    return next.handle().pipe(
      map((data) => {
        if (
          data &&
          typeof data === 'object' &&
          'code' in data &&
          'message' in data &&
          'data' in data
        ) {
          return data as unknown as ApiResponse<T>
        }
        if (Buffer.isBuffer(data)) return data
        return ok(data)
      }),
    )
  }
}
