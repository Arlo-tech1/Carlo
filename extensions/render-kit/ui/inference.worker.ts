import { pipeline, env, RawImage } from '@huggingface/transformers'
import type { ProgressInfo } from '@huggingface/transformers'
env.allowLocalModels = false
env.useBrowserCache = true
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1
  env.backends.onnx.wasm.proxy = false
  env.backends.onnx.wasm.wasmPaths = {
    wasm: new URL(
      '../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm',
      import.meta.url,
    ).href,
  }
}
const progress_callback = (event: ProgressInfo) => {
  if (event.status === 'progress')
    postMessage({ status: 'Loading model · ' + Math.floor(event.progress) + '%' })
}
const settings = { device: 'wasm', dtype: 'q8', progress_callback } as const
self.onmessage = async ({ data }) => {
  try {
    if (data.task === 'speech') {
      const model = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', {
        ...settings,
        revision: '79fb389fc764e7c395bd330e9531d9d32ada7049',
      })
      postMessage({ status: 'Listening on this device…' })
      const result = await model(data.samples as Float32Array, {
        chunk_length_s: 25,
        stride_length_s: 4,
        return_timestamps: 'word',
      })
      postMessage({ result: Array.isArray(result) ? result[0].chunks : result.chunks })
    } else if (data.task === 'portrait') {
      const model = await pipeline('background-removal', 'Xenova/modnet', {
        ...settings,
        revision: 'fa2fa546052fba4c08921230a26cc69a333fca12',
      })
      postMessage({ status: 'Separating subject…' })
      const image = await RawImage.fromBlob(data.photo)
      const [result] = await model(image)
      postMessage({ result: await result.toBlob('image/png') })
    } else if (data.task === 'match') {
      const model = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
        ...settings,
        revision: '751bff37182d3f1213fa05d7196b954e230abad9',
      })
      postMessage({ status: 'Interpreting your edit…' })
      const vectors = (
        await model(data.texts as string[], { pooling: 'mean', normalize: true })
      ).tolist() as number[][]
      postMessage({
        result: vectors.slice(1).map((v) => v.reduce((sum, a, i) => sum + a * vectors[0][i], 0)),
      })
    }
  } catch (e) {
    postMessage({ error: (e as Error).message })
  }
}
