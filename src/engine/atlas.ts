// atlante dei glifi: ogni carattere è disegnato una volta sola e poi copiato con drawImage.
import type { Grid } from './grid'
import { Lru } from './lru'
import { BACKGROUND, COLORS, FONT, NONE } from './palette'

const PER_ROW = 32
const PER_PAGE = PER_ROW * 8

interface Slot {
  page: HTMLCanvasElement
  x: number
  y: number
}

/** forme disegnate a mano: bordi netti, senza fessure, e presenti anche se il font non le ha */
function shape(g: CanvasRenderingContext2D, c: string, x: number, y: number, cw: number, ch: number): boolean {
  const rect = (rx: number, ry: number, rw: number, rh: number) => g.fillRect(x + rx, y + ry, rw, rh)
  const line = Math.max(1, Math.round(ch / 16))
  const mx = Math.floor((cw - line) / 2)
  const my = Math.floor((ch - line) / 2)
  const half = Math.ceil(ch / 2)

  const eighth = '▏▎▍▌▋▊▉'.indexOf(c)
  if (eighth >= 0) {
    rect(0, 0, Math.max(1, Math.round((cw * (eighth + 1)) / 8)), ch)
    return true
  }
  const shade = '░▒▓'.indexOf(c)
  if (shade >= 0) {
    const s = Math.max(1, Math.round(ch / 8))
    for (let j = 0, row = 0; j < ch; j += s, row++) {
      for (let i = 0, col = 0; i < cw; i += s, col++) {
        const even = row % 2 === 0 && col % 2 === 0
        const on = shade === 0 ? even : shade === 1 ? (row + col) % 2 === 0 : !even
        if (on) rect(i, j, Math.min(s, cw - i), Math.min(s, ch - j))
      }
    }
    return true
  }
  const dot = '·∙•●'.indexOf(c)
  if (dot >= 0) {
    const r = Math.max(0.8, cw * [0.11, 0.16, 0.26, 0.42][dot])
    g.beginPath()
    g.arc(x + cw / 2, y + ch / 2, r, 0, Math.PI * 2)
    g.fill()
    return true
  }
  switch (c) {
    case '█': rect(0, 0, cw, ch); break
    case '▀': rect(0, 0, cw, half); break
    case '▄': rect(0, ch - half, cw, half); break
    case '■': rect(1, Math.round((ch - cw) / 2) + 1, cw - 2, cw - 2); break
    case '─': rect(0, my, cw, line); break
    case '│': rect(mx, 0, line, ch); break
    case '┌': rect(mx, my, cw - mx, line); rect(mx, my, line, ch - my); break
    case '┐': rect(0, my, mx + line, line); rect(mx, my, line, ch - my); break
    case '└': rect(mx, my, cw - mx, line); rect(mx, 0, line, my + line); break
    case '┘': rect(0, my, mx + line, line); rect(mx, 0, line, my + line); break
    case '≡':
      for (const k of [-1, 0, 1]) rect(1, my + k * Math.max(2, Math.round(ch / 5)), cw - 2, line)
      break
    case '▲':
      g.beginPath()
      g.moveTo(x + cw / 2, y + ch * 0.22)
      g.lineTo(x + cw, y + ch * 0.78)
      g.lineTo(x, y + ch * 0.78)
      g.fill()
      break
    default:
      return false
  }
  return true
}

class Atlas {
  private slots = new Map<string, Slot>()
  private pages: CanvasRenderingContext2D[] = []
  private cw: number
  private ch: number
  private color: number

  constructor(cw: number, ch: number, color: number) {
    this.cw = cw
    this.ch = ch
    this.color = color
  }

  get size(): number {
    return this.slots.size
  }

  get(c: string): Slot {
    let slot = this.slots.get(c)
    if (slot) return slot
    const { cw, ch } = this
    const i = this.slots.size % PER_PAGE
    // pagina piena: se ne apre un'altra, i glifi già disegnati non si toccano
    if (i === 0) this.pages.push(this.page())
    const g = this.pages[this.pages.length - 1]
    const x = (i % PER_ROW) * cw
    const y = Math.floor(i / PER_ROW) * ch
    g.save()
    g.beginPath()
    g.rect(x, y, cw, ch)
    g.clip()
    if (!shape(g, c, x, y, cw, ch)) g.fillText(c, x + cw / 2, y + ch / 2 + 1)
    g.restore()
    slot = { page: g.canvas, x, y }
    this.slots.set(c, slot)
    return slot
  }

  private page(): CanvasRenderingContext2D {
    const canvas = document.createElement('canvas')
    canvas.width = this.cw * PER_ROW
    canvas.height = this.ch * (PER_PAGE / PER_ROW)
    const g = canvas.getContext('2d')!
    const { color, weight } = COLORS[this.color]
    g.fillStyle = color
    g.font = `${weight} ${this.ch - 1}px ${FONT}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    return g
  }
}

export class Painter {
  private atlases = new Lru<string, Atlas>(COLORS.length * 4)

  draw(ctx: CanvasRenderingContext2D, grid: Grid): void {
    const { cols, rows, cw, ch, ox, oy, chars, fg, bg } = grid
    ctx.fillStyle = BACKGROUND
    ctx.fillRect(0, 0, grid.W, grid.H)

    // sfondi: celle contigue unite in un solo rettangolo
    for (let y = 0; y < rows; y++) {
      let x = 0
      while (x < cols) {
        const b = bg[y * cols + x]
        if (b === NONE) {
          x++
          continue
        }
        let e = x + 1
        while (e < cols && bg[y * cols + e] === b) e++
        ctx.fillStyle = COLORS[b].color
        ctx.fillRect(ox + x * cw, oy + y * ch, (e - x) * cw, ch)
        x = e
      }
    }

    const atlases = COLORS.map((_, i) => {
      const create = () => new Atlas(cw, ch, i)
      const key = `${cw}x${ch}:${i}`
      const a = this.atlases.get(key, create)
      // limite di memoria: un atlante cresciuto troppo si ricomincia da capo
      if (a.size > PER_PAGE * 8) {
        this.atlases.clear()
        return this.atlases.get(key, create)
      }
      return a
    })
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x
        const c = chars[i]
        if (c === ' ' || c === undefined) continue
        const s = atlases[fg[i]].get(c)
        ctx.drawImage(s.page, s.x, s.y, cw, ch, ox + x * cw, oy + y * ch, cw, ch)
      }
    }
  }

  clear(): void {
    this.atlases.clear()
  }
}
