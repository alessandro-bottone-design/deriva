import { useEffect, useEffectEvent, useState } from 'react'

export interface Shortcuts {
  generate: () => void
  record: () => void
  pause: () => void
}

const TYPING = 'input, textarea, [contenteditable]'

/** g genera, r registra, spazio mette in pausa. ritorna vero finché g è premuto */
export function useShortcuts(actions: Shortcuts): boolean {
  const [held, setHeld] = useState(false)

  const onDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const target = e.target instanceof Element ? e.target : null
    if (target?.closest(TYPING)) return
    if (e.code === 'Space') {
      // un pulsante raggiunto con tab si preme con la barra, come ovunque
      if (target?.closest('button')) return
      e.preventDefault()
      if (!e.repeat) actions.pause()
      return
    }
    if (e.repeat) return
    const key = e.key.toLowerCase()
    if (key === 'g') {
      setHeld(true)
      actions.generate()
    } else if (key === 'r') actions.record()
  })

  useEffect(() => {
    const onUp = (e: KeyboardEvent) => e.key.toLowerCase() === 'g' && setHeld(false)
    const onBlur = () => setHeld(false)
    // dopo un clic il pulsante non trattiene il fuoco: la barra torna a essere la pausa
    const onClick = (e: MouseEvent) => {
      const button = e.detail > 0 && e.target instanceof Element && e.target.closest('button')
      if (button) button.blur()
    }
    addEventListener('keydown', onDown)
    addEventListener('keyup', onUp)
    addEventListener('blur', onBlur)
    addEventListener('click', onClick)
    return () => {
      removeEventListener('keydown', onDown)
      removeEventListener('keyup', onUp)
      removeEventListener('blur', onBlur)
      removeEventListener('click', onClick)
    }
  }, [])

  return held
}
