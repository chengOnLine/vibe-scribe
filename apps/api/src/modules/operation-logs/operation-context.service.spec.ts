import { OperationContextService } from './operation-context.service'

describe('OperationContextService', () => {
  let context: OperationContextService

  beforeEach(() => {
    context = new OperationContextService()
  })

  it('propagates HTTP context across await', async () => {
    await context.run(
      { requestId: 'req-1', method: 'POST', requestStartedAtMs: 100 },
      async () => {
        await Promise.resolve()
        expect(context.get()).toMatchObject({ requestId: 'req-1', method: 'POST' })
      },
    )
  })

  it('merges nested task context without losing request fields', async () => {
    await context.run({ requestId: 'req-1', path: '/api/tasks/x/run' }, async () => {
      await context.run(
        { taskRunId: 'run-1', taskKey: 'x', taskStartedAtMs: 200 },
        async () => {
          expect(context.get()).toMatchObject({
            requestId: 'req-1',
            path: '/api/tasks/x/run',
            taskRunId: 'run-1',
          })
        },
      )
    })
  })

  it('does not leak context after callback', async () => {
    await context.run({ requestId: 'req-1' }, async () => undefined)
    expect(context.get()).toBeUndefined()
  })
})
