// mouse, penna e dita sul visual, ammorbiditi passo per passo.
import { STEP, type Pointer } from './types'

export interface PointerInput {
  /** da leggere, non da modificare: cambia a ogni step() */
  readonly pointer: Pointer
  /** una volta per passo di simulazione */
  step(): void
  dispose(): void
}

/** quota di strada da fare in un passo per arrivare in circa 1/speed secondi */
const ease = (speed: number) => 1 - Math.exp(-STEP * speed)
const FOLLOW = ease(16)
const SPEED = ease(10)
const RISE = ease(6)
const FALL = ease(2.5)

/** velocità in lati corti al secondo: la stessa unità di centered() nel glsl */
export function createPointer(canvas: HTMLCanvasElement): PointerInput {
  const pointer: Pointer = { x: 0.5, y: 0.5, vx: 0, vy: 0, force: 0 }
  const goal = { x: 0.5, y: 0.5, on: false }

  /** posizione sull'immagine, che con object-fit: contain è più piccola dell'elemento */
  function locate(clientX: number, clientY: number): { x: number; y: number; inside: boolean } {
    const box = canvas.getBoundingClientRect()
    const scale = Math.min(box.width / canvas.width, box.height / canvas.height) || 1
    const w = canvas.width * scale
    const h = canvas.height * scale
    const x = (clientX - box.left - (box.width - w) / 2) / w
    const y = 1 - (clientY - box.top - (box.height - h) / 2) / h
    return { x, y, inside: x >= 0 && x <= 1 && y >= 0 && y <= 1 }
  }

  const move = (e: PointerEvent) => {
    const { x, y, inside } = locate(e.clientX, e.clientY)
    // un dito tocca solo finché è appoggiato
    goal.on = inside && (e.pointerType !== 'touch' || e.type !== 'pointerup')
    if (inside) Object.assign(goal, { x, y })
  }
  const leave = () => {
    goal.on = false
  }
  // sul visual il dito disturba il sistema; sulle fasce vuote accanto la pagina scorre come sempre
  const touch = (e: TouchEvent) => {
    const t = e.changedTouches[0]
    if (t && e.cancelable && locate(t.clientX, t.clientY).inside) e.preventDefault()
  }

  const stop = new AbortController()
  const { signal } = stop
  for (const type of ['pointermove', 'pointerdown', 'pointerup'] as const) canvas.addEventListener(type, move, { signal })
  for (const type of ['pointerleave', 'pointercancel'] as const) canvas.addEventListener(type, leave, { signal })
  canvas.addEventListener('touchstart', touch, { signal, passive: false })

  return {
    pointer,
    step() {
      const p = pointer
      // chi rientra da un'altra parte non trascina una scia attraverso tutto il visual
      if (goal.on && p.force < 0.02) Object.assign(p, { x: goal.x, y: goal.y, vx: 0, vy: 0 })
      const short = Math.min(canvas.width, canvas.height) || 1
      const dx = (goal.x - p.x) * FOLLOW
      const dy = (goal.y - p.y) * FOLLOW
      p.x += dx
      p.y += dy
      p.vx += ((dx * canvas.width) / short / STEP - p.vx) * SPEED
      p.vy += ((dy * canvas.height) / short / STEP - p.vy) * SPEED
      p.force += ((goal.on ? 1 : 0) - p.force) * (goal.on ? RISE : FALL)
      if (p.force < 1e-3 && !goal.on) p.force = 0
    },
    dispose: () => stop.abort(),
  }
}
