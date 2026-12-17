type Request =
  | { task: 'speech'; samples: Float32Array }
  | { task: 'portrait'; photo: Blob }
  | { task: 'match'; texts: string[] }
export function infer<T>(request: Request, signal: AbortSignal, status: (v: string) => void) {
  return new Promise<T>((ok, fail) => {
    signal.throwIfAborted()
    const worker = new Worker(new URL('./inference.worker.ts', import.meta.url), { type: 'module' })
    const abort = () => {
      end()
      fail(new DOMException('Cancelled', 'AbortError'))
    }
    function end() {
      worker.terminate()
      signal.removeEventListener('abort', abort)
    }
    signal.addEventListener('abort', abort, { once: true })
    worker.onmessage = ({ data }) => {
      if (data.status) {
        status(data.status)
        return
      }
      end()
      if (data.error) fail(Error(data.error))
      else ok(data.result)
    }
    worker.onerror = (e) => {
      end()
      fail(Error(e.message || 'Could not load the local model. Check your connection and free memory.'))
    }
    worker.postMessage(request, request.task === 'speech' ? [request.samples.buffer as ArrayBuffer] : [])
  })
}
