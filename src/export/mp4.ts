// mp4 fotogramma per fotogramma (webcodecs + mediabunny).

interface Job {
  canvas: HTMLCanvasElement
  renderFrame: (t: number) => Promise<void>
  duration: number
  fps: number
  signal: AbortSignal
  onProgress: (ratio: number) => void
}

/** cede il controllo senza setTimeout né rAF, che nelle schede nascoste rallentano */
function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      resolve()
    }
    port2.postMessage(null)
  })
}

/** ritorna il blob mp4, oppure null se annullato. */
export async function recordMp4({ canvas, renderFrame, duration, fps, signal, onProgress }: Job): Promise<Blob | null> {
  if (!('VideoEncoder' in window)) throw new Error('questo browser non ha webcodecs: apri il tool in chrome')
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource } = await import('mediabunny')
  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate: fps > 30 ? 28e6 : 18e6, keyFrameInterval: 1 })
  output.addVideoTrack(source, { frameRate: fps })

  const total = Math.max(1, Math.round(duration * fps))
  try {
    await renderFrame(0)
    await output.start()
    for (let i = 0; i < total; i++) {
      if (signal.aborted) {
        await output.cancel()
        return null
      }
      if (i > 0) await renderFrame(i / total)
      await source.add(i / fps, 1 / fps)
      if (i % 5 === 0) {
        onProgress(i / total)
        await yieldToBrowser()
      }
    }
    await output.finalize()
  } catch (err) {
    await output.cancel().catch(() => {})
    throw err
  }
  onProgress(1)
  return new Blob([target.buffer!], { type: 'video/mp4' })
}
