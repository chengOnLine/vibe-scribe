import { describe, expect, it, vi } from 'vitest'
import { createAutosaveController } from './useWorkbenchAutosave'

describe('workbench autosave', () => {
  it('does not save while hydrating or applying remote content', async () => {
    vi.useFakeTimers()
    const save = vi.fn().mockResolvedValue(undefined)
    const controller = createAutosaveController(save, 1000)
    controller.pause('hydrate')
    controller.schedule()
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).not.toHaveBeenCalled()
    controller.resume('hydrate')
    controller.pause('remote-apply')
    controller.schedule()
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('coalesces edits and reports saved state', async () => {
    vi.useFakeTimers()
    const save = vi.fn().mockResolvedValue(undefined)
    const controller = createAutosaveController(save, 1000)
    controller.schedule()
    controller.schedule()
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).toHaveBeenCalledTimes(1)
    expect(controller.status.value).toBe('saved')
    vi.useRealTimers()
  })

  it('flushes a pending edit before an AI request', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const controller = createAutosaveController(save, 1000)
    controller.schedule()
    await controller.flush()
    expect(save).toHaveBeenCalledTimes(1)
    expect(controller.status.value).toBe('saved')
  })
})
