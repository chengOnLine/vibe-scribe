import { BadRequestException, NotFoundException } from '@nestjs/common'
import { AllExceptionsFilter } from './all-exceptions.filter'
import { AiServiceException } from '../errors/ai-service.exception'

function mockHost(body: { message?: unknown }) {
  const json = jest.fn()
  const status = jest.fn().mockReturnValue({ json })
  const response = { status }
  return {
    switchToHttp: () => ({
      getResponse: () => response,
    }),
    response,
    status,
    json,
  }
}

describe('AllExceptionsFilter 统一错误结构', () => {
  const filter = new AllExceptionsFilter()

  it('校验失败数组 → code=40002，英文属性名消息提取 field', () => {
    const ctx = mockHost({})
    const exception = new BadRequestException([
      '标题不能为空',
      'audience must be a string',
    ])
    filter.catch(exception, ctx as never)
    expect(ctx.status).toHaveBeenCalledWith(400)
    const body = ctx.json.mock.calls[0][0]
    expect(body.code).toBe(40002)
    expect(body.message).toContain('标题不能为空')
    // 首条为中文，field 取不到；message 完整透出
    expect(body.message).toContain('audience must be a string')
  })

  it('英文校验消息可提取 field', () => {
    const ctx = mockHost({})
    const exception = new BadRequestException(['audience must be a string'])
    filter.catch(exception, ctx as never)
    const body = ctx.json.mock.calls[0][0]
    expect(body.data.field).toBe('audience')
  })

  it('NotFound → code=40400', () => {
    const ctx = mockHost({})
    filter.catch(new NotFoundException('文章不存在'), ctx as never)
    const body = ctx.json.mock.calls[0][0]
    expect(body.code).toBe(40400)
    expect(body.message).toBe('文章不存在')
  })

  it('普通异常 → code=50000', () => {
    const ctx = mockHost({})
    filter.catch(new Error('boom'), ctx as never)
    expect(ctx.status).toHaveBeenCalledWith(500)
    const body = ctx.json.mock.calls[0][0]
    expect(body.code).toBe(50000)
  })

  it('AiServiceException → code=50010，message 透出具体原因', () => {
    const ctx = mockHost({})
    const exception = new AiServiceException('生成初稿失败：模型调用失败: 529')
    filter.catch(exception, ctx as never)
    expect(ctx.status).toHaveBeenCalledWith(500)
    const body = ctx.json.mock.calls[0][0]
    expect(body.code).toBe(50010)
    expect(body.message).toBe('生成初稿失败：模型调用失败: 529')
  })
})
