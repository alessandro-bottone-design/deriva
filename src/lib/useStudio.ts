import { type RefObject, useEffect, useEffectEvent, useState } from 'react'
import type { ProjectState, Studio, StudioStatus } from '../engine/types'

export const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err))

/** Crea il motore dentro `host`, gli passa ogni nuovo stato e lo smonta alla fine. */
export function useStudio(host: RefObject<HTMLDivElement | null>, state: ProjectState, onError: (message: string) => void) {
  const [studio, setStudio] = useState<Studio | null>(null)
  const [status, setStatus] = useState<StudioStatus | null>(null)
  const report = useEffectEvent(onError)
  const initial = useEffectEvent(() => state)

  useEffect(() => {
    let alive = true
    let made: Studio | null = null
    // ogni montaggio ha il suo contenitore: in sviluppo react monta due volte
    const box = document.createElement('div')
    box.style.cssText = 'position:absolute;inset:0'
    host.current?.append(box)
    // il motore si scarica a parte: l'interfaccia compare subito
    import('../engine/studio')
      .then(({ createStudio }) => (alive ? createStudio(box, initial()) : null))
      .then(
        (s) => {
          if (!s) return
          if (!alive) return s.destroy()
          made = s
          s.onError((message) => report(message))
          // chi chiede meno movimento parte in pausa
          if (matchMedia('(prefers-reduced-motion: reduce)').matches) s.setPaused(true)
          s.onStatus(setStatus)
          setStudio(s)
        },
        (err) => alive && report(errorText(err)),
      )
    return () => {
      alive = false
      made?.destroy()
      box.remove()
      setStudio(null)
      setStatus(null)
    }
  }, [host])

  useEffect(() => studio?.setState(state), [studio, state])

  return { studio, status }
}
