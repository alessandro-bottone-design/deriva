// PNG del fotogramma e MP4 fotogramma per fotogramma (WebCodecs + Mediabunny).
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource } from '../vendor/mediabunny.min.mjs';

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export function savePng(canvas, name) {
  canvas.toBlob((b) => download(b, name), 'image/png');
}

/**
 * renderFrame(t) disegna sul canvas e può essere asincrona (seek dei video).
 * Ritorna un Blob MP4, oppure null se annullato.
 */
export async function recordMp4({ canvas, renderFrame, duration, fps, onProgress, signal }) {
  if (!('VideoEncoder' in window)) throw new Error('Questo browser non ha WebCodecs: apri il tool in Chrome.');
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate: fps > 30 ? 28e6 : 18e6, keyFrameInterval: 1 });
  output.addVideoTrack(source, { frameRate: fps });

  const total = Math.round(duration * fps);
  await renderFrame(0);
  await output.start();
  for (let i = 0; i < total; i++) {
    if (signal?.aborted) {
      await output.cancel();
      return null;
    }
    await renderFrame(i / total);
    await source.add(i / fps, 1 / fps);
    if (i % 5 === 0) {
      onProgress?.(i / total);
      await new Promise((r) => setTimeout(r));
    }
  }
  await output.finalize();
  onProgress?.(1);
  return new Blob([output.target.buffer], { type: 'video/mp4' });
}
