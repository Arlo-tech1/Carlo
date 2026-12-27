// Only one background video decoder per editor. Pause between seeks so a
// clip being edited can use the decoder without competing with its filmstrip.
export class PreviewQueue {
  private tail = Promise.resolve()
  private paused = false
  private waiting = new Set<() => void>()

  pause(value: boolean) {
    this.paused = value
    if (!value) for (const wake of this.waiting) wake()
  }

  async checkpoint(signal: AbortSignal) {
    signal.throwIfAborted()
    while (this.paused) {
      await new Promise<void>((resolve) => {
        const wake = () => {
          this.waiting.delete(wake)
          signal.removeEventListener('abort', wake)
          resolve()
        }
        this.waiting.add(wake)
        signal.addEventListener('abort', wake, { once: true })
      })
      signal.throwIfAborted()
    }
  }

  enqueue(signal: AbortSignal, work: () => Promise<void>) {
    const job = this.tail.then(async () => {
      await this.checkpoint(signal)
      return work()
    })
    // A removed source or an unsupported codec must not stop later clips.
    this.tail = job.catch(() => {})
    return job
  }
}
