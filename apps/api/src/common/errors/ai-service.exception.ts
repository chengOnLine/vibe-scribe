/**
 * AI 调用失败异常：业务错误码固定 50010（AI_CALL_FAILED），
 * message 携带具体原因（模型调用失败 / 未配置可用模型等），便于前端与日志直接展示。
 */
export class AiServiceException extends Error {
  constructor(
    message: string,
    public readonly errorCode: number = 50010,
  ) {
    super(message)
  }
}
