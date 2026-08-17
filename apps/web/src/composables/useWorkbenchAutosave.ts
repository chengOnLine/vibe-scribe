import { ref } from 'vue'

export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error'
export type AutosavePauseReason = 'hydrate' | 'remote-apply' | 'archived'

export function createAutosaveController(save: () => Promise<void>, delay = 1000) {
  const status = ref<AutosaveStatus>('idle')
  const paused = new Set<AutosavePauseReason>()
  let timer: ReturnType<typeof setTimeout> | undefined

  const cancel = () => {
    if (timer) clearTimeout(timer)
    timer = undefined
  }

  const runSave = async () => {
    status.value = 'saving'
    try {
      await save()
      status.value = 'saved'
    } catch (error) {
      status.value = 'error'
      throw error
    }
  }

  const schedule = () => {
    cancel()
    if (paused.size) return
    timer = setTimeout(async () => {
      timer = undefined
      try {
        await runSave()
      } catch {
        // Scheduled autosave failures are represented by status for the UI.
      }
    }, delay)
  }

  const flush = async () => {
    cancel()
    if (paused.size) return
    await runSave()
  }

  return {
    status,
    schedule,
    flush,
    cancel,
    pause: (reason: AutosavePauseReason) => {
      paused.add(reason)
      cancel()
    },
    resume: (reason: AutosavePauseReason) => {
      paused.delete(reason)
    },
    isPaused: () => paused.size > 0,
  }
}

export function useWorkbenchAutosave(save: () => Promise<void>, delay = 1000) {
  return createAutosaveController(save, delay)
}
