import { useEffect, useEffectEvent } from 'react'

export interface Shortcuts {
  toggle: () => void
  vary: () => void
  png: () => void
  pick: (index: number) => void
}

const TYPING = 'textarea, input:not([type="range"]), select, [contenteditable], [role="combobox"], [role="listbox"], [role="dialog"]'
// elementi a cui la barra spaziatrice serve già
const PRESSABLE = 'button, a, input, [role="slider"], [role="switch"], [role="radio"]'

export function useShortcuts(actions: Shortcuts, enabled: boolean): void {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!enabled || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
    const target = e.target instanceof Element ? e.target : null
    if (target?.closest(TYPING)) return
    const key = e.key.toLowerCase()
    if (e.code === 'Space') {
      if (target?.closest(PRESSABLE)) return
      e.preventDefault()
      actions.toggle()
    } else if (key === 'r') actions.vary()
    else if (key === 's') actions.png()
    else if (/^[1-5]$/.test(key)) actions.pick(Number(key) - 1)
  })

  useEffect(() => {
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
}
