// gli shader dei sistemi non ancora visti si compilano mentre il visual va, uno per volta.
import type { Gl, Source } from './gl'

/** fotogrammi di respiro tra un programma e l'altro */
const REST = 12

/** una chiamata per fotogramma dello schermo */
export function createWarmup(gl: Gl, shaders: readonly Source[]): () => void {
  const queue = [...shaders]
  // prima si lascia partire la composizione
  let rest = 90
  return () => {
    if (!queue.length || rest-- > 0) return
    if (!gl.prepare(...queue[0])) return
    const source = queue.shift()!
    rest = REST
    try {
      gl.program(...source)
    } catch {
      // uno shader rotto si segnala quando tocca davvero al suo sistema
    }
  }
}
