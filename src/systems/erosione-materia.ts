// erosione, la materia: colonne di larghezza diversa, ognuna con i suoi pezzi che stanno su, cadono, si posano, risalgono.
import { clamp, hash, lerp, smooth, TAU } from '../engine/noise'
import type { Frame } from '../engine/types'

/** otto pixel al 4k. ogni colonna è larga un numero intero di queste, così i fianchi cadono sempre sui pixel */
export const UNIT = 1 / 270
/** righe della mappa di inchiostro per lato corto */
export const ROWS = 240
export const MAX_PIECES = 12288
export const FLOATS = 16

export interface Lane {
  t0: number
  t1: number
  /** gruppo di colonne vicine e simili: tendono a muoversi insieme */
  group: number
}

/** un tratto di inchiostro dentro una colonna */
export interface Run {
  a: number
  b: number
  /** la riga che si stira in colata */
  foot: number
}

/** il mouse nello spazio della materia */
export interface Touch {
  t: number
  s: number
  vt: number
  vs: number
  force: number
}

export interface Matter {
  /**
   * la parola nuova: i suoi tratti, colonna per colonna. `first` = la composizione comincia adesso.
   * `bare` = sono forme astratte: non c'è niente da leggere, quindi la frana morde prima e non riposa mai
   */
  arrive(index: number, runs: Run[][], first: boolean, bare: boolean): void
  /** phase: 0 = parola appena chiamata, 1 = sta per arrivare la prossima */
  step(f: Frame, dt: number, phase: number, index: number, touch: Touch): void
  tear(count: number): void
  /** riempie la tabella dei pezzi, ritorna quanti sono */
  write(out: Float32Array): number
}

/** quando tocca a una colonna, 0..1: un'onda ordinata, sempre più rosicchiata dal caos */
export function turn(lanes: Lane[], width: number, i: number, seed: number, serial: number, chaos: number): number {
  const { t0, t1, group } = lanes[i]
  const x = (t0 + t1) / 2 / width
  const kind = Math.floor(hash(seed, serial, 31) * 5)
  const waves = 1 + Math.floor(hash(seed, serial, 32) * 2)
  const tidy =
    kind === 0 ? x
    : kind === 1 ? 1 - x
    : kind === 2 ? Math.abs(x * 2 - 1)
    : kind === 3 ? 1 - Math.abs(x * 2 - 1)
    : 0.5 + 0.5 * Math.sin(x * TAU * waves + hash(seed, serial, 33) * TAU)
  const wild = 0.65 * hash(seed, group, serial + 100) + 0.35 * hash(seed, i, serial + 200)
  return lerp(tidy, wild, 0.12 + 0.78 * chaos)
}

/**
 * i due appuntamenti di una colonna, in vite di parola. oltre 1 si entra nella vita della parola seguente:
 * mentre le ultime cadono le prime sono già tornate su, e il quadro non è mai tutto a terra
 */
export const fallTime = (order: number, bare: boolean): number => (bare ? 0.46 + 0.68 * order : 0.74 + 0.4 * order)
export const riseTime = (order: number): number => 0.03 + 0.24 * order

/** scavo del mouse, uno per colonna: si apre in fretta, si richiude piano */
export interface Dig {
  at: number
  hole: number
}
export const REACH = 0.32
export function digStep(d: Dig, near: number, s: number, dt: number): void {
  if (near > 0.01) d.at += (s - d.at) * (d.hole < 0.004 ? 1 : 1 - Math.exp(-dt * 9))
  const goal = near * 0.13
  d.hole += (goal - d.hole) * (1 - Math.exp(-dt * (goal > d.hole ? 7 : 0.9)))
  if (d.hole < 0.0005) d.hole = 0
}

/** ciò che distingue un'impaginazione dall'altra */
export interface Plan {
  lanes: Lane[]
  width: number
  height: number
  floor: number
  gravity: number
  /** colata a riposo: quanto pendono le lettere anche da ferme */
  tails: number
  /** quanto resta di un pezzo dopo che si è assestato */
  squash: number
  /** in quanti blocchi si spezza ciò che cade */
  shatter: number
  /** frane minori al secondo */
  slides: number
  /** vento: la materia si sfilaccia in trattini, entra da sopravento e se ne va dall'altra parte. 0 = no, altrimenti lunghezza media */
  dash: number
}

const HANG = 0, WAIT = 1, FALL = 2, PILE = 3, RISE = 4

interface Piece extends Run {
  state: number
  word: number
  /** cima e sua velocità */
  y: number
  v: number
  /** fondo della colata */
  end: number
  endV: number
  /** altezza attuale rispetto al vero: 1 = intatto */
  squash: number
  squashV: number
  fill: number
  accent: number
  wait: number
  age: number
  /** quanto cola prima di staccarsi, in secondi */
  drip: number
  /** solo vento: il momento in cui il trattino si stacca */
  due: number
  /** quanto è già sfilacciato */
  fray: number
  /** quanto è lunga la barra mentre sale */
  reach: number
}

interface LaneState extends Lane, Dig {
  mid: number
  /** parola che la colonna sta reggendo; -1 = niente */
  held: number
  pieces: Piece[]
  /** da quanto è caduta, e quanto deve riposare prima di risalire */
  rest: number
  need: number
  harm: number
}

export function createMatter(plan: Plan, seed: number, slots: number): Matter {
  const { width, height, floor: ground, gravity, dash } = plan
  const terminal = 1.6 * Math.sqrt(gravity)
  const lanes: LaneState[] = plan.lanes.map((l) => ({
    ...l, mid: (l.t0 + l.t1) / 2, held: -1, pieces: [], rest: 9, need: 0, harm: 0, hole: 0, at: 0,
  }))
  const n = lanes.length
  let words: Run[][] = []
  let word = -1
  let bare = false
  /** forme già quasi piene: restano sfilacciate anche da ferme, così il quadro non si chiude mai */
  let veil = 0
  let chaos = 0
  let flow = 0
  let phase = 0
  let slideClock = 0
  let slideCount = 0
  let shock = 0

  /** col vento una parte delle righe non trova nessun muro: la materia esce di scena */
  const open = (lane: LaneState) => dash > 0 && hash(seed, lane.group, 52) < 0.4
  /** chi cade per primo risale per primo: caduta e risalita seguono la stessa onda, quella della parola che se ne va */
  const order = (i: number, serial: number) => turn(lanes, width, i, seed, serial, chaos)
  const fallAt = (i: number, serial: number) => fallTime(order(i, serial), bare)
  const riseAt = (i: number) => (dash ? 0.15 * order(i, word) : riseTime(order(i, word - 1)))

  /** casuale per colonna ma imparentato con le vicine: a caos basso le matasse formano scalinate, non rumore */
  function grain(i: number, salt: number): number {
    const x = lanes[i].mid * 14 + hash(seed, salt) * 100
    const k = Math.floor(x)
    const soft = lerp(hash(seed, k, salt), hash(seed, k + 1, salt), smooth(0, 1, x - k))
    return lerp(soft, hash(seed, i, salt), 0.15 + 0.6 * chaos)
  }

  /** colata a riposo: poche lunghissime, molte corte, tutte in lento respiro */
  function tail(i: number): number {
    if (!plan.tails) return 0
    const { mid } = lanes[i]
    const tidy = 0.5 + 0.5 * Math.sin((mid / width) * TAU * 1.5 + hash(seed, 41) * TAU + flow * 0.17)
    const k = lerp(tidy, grain(i, 42), 0.35 + 0.5 * chaos)
    return plan.tails * k * k * k * (1 + 0.3 * Math.sin(flow * 0.6 + mid * 9))
  }

  const piece = (run: Run, word: number, state: number): Piece => ({
    state, word, a: run.a, b: run.b, foot: run.foot, y: run.b, v: 0, end: run.foot, endV: 0,
    squash: 1, squashV: 0, fill: 0, accent: 0, wait: 0, age: 0, drip: 0, due: 9, fray: 0, reach: 0,
  })

  // ---- vento ----

  /** due onde che battono: dove rallentano i trattini si allungano, dove corrono si infittiscono */
  const beat = (s: number, t: number, serial: number) =>
    s / dash +
    ((0.8 / dash) * Math.sin(s * 7 + t * 5 + hash(seed, serial, 61) * TAU)) / 7 +
    1.7 * Math.sin(t * 6 + hash(seed, serial, 62) * TAU) +
    hash(seed, Math.round(t / UNIT), 63) * chaos

  /** taglia un tratto in trattini. si staccano prima quelli sottovento, lungo un fronte che ondeggia */
  function shred(run: Run, i: number): Piece[] {
    const { mid, group } = lanes[i]
    const out: Piece[] = []
    const front = 0.16 * Math.sin((mid / width) * TAU * 1.3 + hash(seed, word, 64) * TAU) + 0.1 * (hash(seed, group, word) - 0.5)
    let a = run.a
    let tick = Math.floor(beat(a, mid, word))
    for (let s = run.a + 0.004; ; s += 0.004) {
      const end = s >= run.b
      const now = end ? tick : Math.floor(beat(s, mid, word))
      if (!end && (now === tick || s - a < 0.009)) continue
      const b = end ? run.b : s
      const p = piece({ a, b, foot: out.length ? a : run.foot }, word, RISE)
      const rank = clamp((b - ground) / (height - ground) + front + (hash(seed, i, Math.floor(b * 500)) - 0.5) * (0.08 + 0.7 * chaos))
      p.due = bare ? 0.38 + 0.74 * rank : 0.53 + 0.69 * rank
      out.push(p)
      if (end) return out
      a = b
      tick = now
    }
  }

  // ---- salire, staccarsi ----

  function rise(i: number): void {
    const lane = lanes[i]
    lane.held = word
    lane.rest = 0
    const runs = words[i]
    if (dash) {
      for (const run of runs)
        for (const p of shred(run, i)) {
          // in fila fuori campo, larghi: arrivando si stringono
          p.y = height + (p.b - p.a) + (p.b - ground) * (0.25 + 0.4 * grain(i, 65))
          lane.pieces.push(p)
        }
      return
    }
    const pillar = grain(i, 66) < 0.3
    for (let k = runs.length - 1; k >= 0; k--) {
      const p = piece(runs[k], word, RISE)
      p.y = ground
      p.wait = (runs.length - 1 - k) * 0.16
      p.reach = pillar ? 9 : 0.1 + 0.6 * grain(i, 67)
      lane.pieces.push(p)
    }
  }

  /** tutto ciò che regge la colonna si stacca, dal basso verso l'alto */
  function release(i: number, need: number, sudden: number, accent = false): void {
    const lane = lanes[i]
    lane.held = -1
    lane.rest = 0
    lane.need = need
    lane.harm = 0
    const up = lane.pieces.filter((p) => p.state !== FALL && p.state !== PILE).sort((p, q) => p.a - q.a)
    const pace = sudden ? 0.3 : 1
    let wait = 0
    for (const p of up) {
      const high = p.b - p.a
      const h = grain(i, 68)
      p.accent = accent && p === up[0] ? 1 : 0
      const parts = p.state === RISE || dash ? 1 : clamp(Math.floor(1 + plan.shatter * (0.4 + chaos) * h * high * 8), 1, 6)
      if (p.state === RISE && p.wait > 0) {
        // non era ancora uscito da terra
        lane.pieces.splice(lane.pieces.indexOf(p), 1)
        continue
      }
      if (parts === 1) {
        p.drip = sudden || dash ? 0 : 0.2 + 1.1 * grain(i, 69) ** 2
        p.wait = wait
        p.state = WAIT
      } else {
        lane.pieces.splice(lane.pieces.indexOf(p), 1)
        // tagli uguali per tutto il gruppo: i blocchi vicini si staccano alla stessa altezza
        let a = p.a
        for (let k = 0; k < parts; k++) {
          const last = k === parts - 1
          const b = last ? p.b : p.a + (high * (k + 1 + (hash(seed, lane.group, k + word * 7) - 0.5) * 0.8)) / parts
          const q = piece({ a, b, foot: k ? a : p.foot }, p.word, WAIT)
          q.y = b + p.y - p.b
          q.end = k ? q.y - (b - a) : p.end
          q.v = p.v
          q.wait = wait
          q.accent = k ? 0 : p.accent
          lane.pieces.push(q)
          a = b
          wait += (0.14 + 0.12 * h) * pace
        }
      }
      wait += (dash ? 0.02 : 0.16 + 0.2 * h) * pace
      if (sudden) for (const q of lane.pieces) if (q.state === WAIT) q.v = -sudden * (0.5 + h)
    }
  }

  // ---- fisica ----

  function drop(p: Piece): void {
    p.state = FALL
    p.endV = p.drip < 0 ? -0.3 : 0
  }

  function stepPiece(p: Piece, i: number, floor: number, low: boolean, dt: number): void {
    const lane = lanes[i]
    const high = p.b - p.a
    const foot = p.y - p.b + p.foot
    p.age += dt
    switch (p.state) {
      case HANG: {
        const wave = (0.007 + 0.035 * chaos * chaos) * Math.sin(flow * 0.7 + lane.mid * 11 + hash(seed, lane.group, 51) * TAU * chaos)
        p.v += (70 * (p.b + wave - p.y) - 9 * p.v) * dt
        p.y += p.v * dt
        const goal = Math.max(ground, foot - (low ? tail(i) : 0))
        p.endV += (16 * (goal - p.end) - 8 * p.endV) * dt
        p.end += p.endV * dt
        p.fill = Math.max(0, p.fill - dt * 0.12)
        if (dash) {
          const now = phase + word - p.word
          p.fray += (Math.max(veil, smooth(p.due - (bare ? 0.42 : 0.27), p.due, now)) - p.fray) * (1 - Math.exp(-dt * 6))
          if (now >= p.due) drop(p)
        }
        break
      }
      case WAIT: {
        p.wait -= dt
        p.end = Math.min(p.end, foot)
        if (p.wait > 0) break
        if (p.drip > 0) {
          // la colata: lentissima, poi sempre più svelta, finché il peso vince
          p.end = Math.max(floor, p.end - (0.02 + (foot - p.end) * 2.4) * dt)
          p.drip -= dt
        }
        if (p.drip <= 0) drop(p)
        break
      }
      case FALL: {
        p.v = Math.max(-terminal, p.v - gravity * dt)
        p.y += p.v * dt
        p.endV = Math.max(-terminal * 1.3, p.endV - gravity * dt * (dash ? 1.15 : 1))
        p.end = Math.max(floor, Math.min(p.y - p.b + p.foot, p.end + p.endV * dt))
        p.fill = Math.min(0.5, p.fill + dt * (dash ? 0.2 : 0.02))
        if (p.y - high > floor) break
        p.state = PILE
        p.age = 0
        p.y = floor + high
        p.squashV = p.v * 0.9
        // l'urto passa a ciò che sta sotto
        for (const q of lane.pieces) if (q.state === PILE && q !== p) q.squashV += p.v * 0.25 * Math.min(1, high * 3)
        break
      }
      case PILE: {
        const eaten = dash ? phase > 0.12 && phase < 0.4 && p.age > 1 : lane.held >= 0
        const goal = eaten ? 0 : plan.squash + (0.8 - plan.squash) * Math.exp(-p.age * 0.7)
        // la molla lavora su altezze vere, non in proporzione: i pezzi grossi non saltano più dei piccoli
        p.squashV += (eaten ? 9 * (goal - p.squash) * high - 5 * p.squashV : 110 * (goal - p.squash) * high - 10 * p.squashV) * dt
        p.squash = clamp(p.squash + (p.squashV / high) * dt, 0, 1.1)
        p.fill = Math.min(0.5, p.fill + 0.03 * dt)
        p.y = floor + high * p.squash
        p.end = floor
        break
      }
      case RISE: {
        p.wait -= dt
        if (p.wait > 0) break
        // il lancio: parte con la forza giusta per fermarsi al suo posto
        const left = Math.abs(p.b - p.y)
        const step = Math.min(left, (Math.sqrt(2 * gravity * left) + 0.02) * dt)
        p.y += p.b > p.y ? step : -step
        if (dash) {
          p.end = p.y - p.b + p.foot
          p.fill = Math.min(0.5, left)
          // arriva già sfilacciato e si richiude posandosi: due parole incrociate non fanno un muro
          p.fray = Math.max(veil, 0.9 * smooth(0, 0.45, left))
        } else {
          const pull = p.reach > 5 ? p.reach : p.reach * smooth(0, 0.5, left / (p.b - ground))
          p.end = Math.max(ground, p.y - p.b + p.foot - pull)
        }
        if (left > 0.002) break
        p.state = HANG
        p.v = dash ? -0.04 : 0.04
        p.endV = 0
      }
    }
  }

  const busy = (lane: LaneState) => lane.pieces.some((p) => p.state === WAIT || p.state === FALL)

  /** una frana minore: poche colonne vicine, mai le più larghe */
  function slide(): void {
    const h = (k: number) => hash(seed, slideCount, k)
    slideCount++
    for (let tries = 0; tries < 6; tries++) {
      const from = Math.floor(h(tries) * n)
      const reach = UNIT * (3 + 14 * h(10) * (0.5 + chaos))
      let done = 0
      for (let i = from; i < n && lanes[i].t0 - lanes[from].t0 < reach; i++) {
        if (lanes[i].held !== word || !words[i].length || lanes[i].t1 - lanes[i].t0 > UNIT * (h(13) < 0.3 ? 40 : 18)) break
        release(i, 1.8 + 1.4 * h(11), 0, done === 0 && h(12) < 0.6)
        done++
      }
      if (done) return
    }
  }

  function feel(lane: LaneState, i: number, touch: Touch, dt: number): void {
    const near = touch.force * smooth(0.17, 0.02, Math.abs(lane.mid - touch.t))
    digStep(lane, near, touch.s, dt)
    if (near > 0.3 && lane.held >= 0) {
      lane.harm += dt * near * (0.35 + 1.2 * Math.hypot(touch.vt, touch.vs))
      if (lane.harm > 0.7 + 0.8 * hash(seed, i, 71)) release(i, 1.5 + hash(seed, i, 72), 0.2)
    } else lane.harm *= 1 - dt * 0.5
    if (near > 0) for (const p of lane.pieces) if (p.state === FALL) p.v += touch.vs * near * dt * 6
  }

  return {
    arrive(index, runs, first, forms) {
      word = index
      bare = forms
      const cover = runs.reduce((sum, list, i) => sum + list.reduce((s, r) => s + r.b - r.a, 0) * (lanes[i].t1 - lanes[i].t0), 0) / (width * height)
      veil = bare ? clamp((cover - 0.45) * 1.6, 0, 0.6) : 0
      words = runs
      if (!first) return
      // la composizione si apre a metà di una risalita: qualcosa sta già in piedi, qualcosa arriva
      for (let i = 0; i < n; i++) {
        rise(i)
        for (const p of lanes[i].pieces) {
          const time = Math.sqrt((2 * Math.abs(p.b - p.y)) / gravity)
          const left = Math.max(0, order(i, word) * 1.5 * time - 0.35 + p.wait)
          const gone = Math.abs(p.b - p.y) - 0.5 * gravity * left * left
          p.wait = 0
          p.y += Math.sign(p.b - p.y) * Math.max(0, gone)
        }
      }
    },

    tear(count) {
      // crolla di colpo un tratto intero, e l'urto scuote il resto
      const share = 0.22 + 0.25 * hash(seed, count, 81)
      const from = hash(seed, count, 82) * (1 - share) * width
      shock = 1
      for (let i = 0; i < n; i++) {
        const lane = lanes[i]
        if (lane.held < 0) continue
        if (lane.mid > from && lane.mid < from + share * width) release(i, 1.6 + 1.2 * hash(seed, i, count + 83), 0.7)
        else for (const p of lane.pieces) if (p.state === HANG) p.v -= 0.25 * hash(seed, lane.group, count + 84)
      }
    },

    step(f, dt, now, index, touch) {
      flow = f.flow
      // il cursore può scattare, la materia no
      chaos += (f.chaos - chaos) * (1 - Math.exp(-dt * 2.5))
      phase = now
      const ready = word === index
      slideClock += dt * plan.slides * (0.6 + 1.2 * chaos) * (bare ? 2.2 : 1)
      if (slideClock > 1) {
        slideClock -= 0.5 + hash(seed, slideCount, 91)
        if (ready && phase > (bare ? 0.12 : 0.25) && phase < 0.75) slide()
      }
      for (let i = 0; i < n; i++) {
        const lane = lanes[i]
        lane.rest += dt
        feel(lane, i, touch, dt)
        if (dash) {
          // col vento la parola nuova arriva mentre i resti della vecchia se ne vanno, sulla stessa riga
          if (lane.held !== word && ready && lane.rest > lane.need && phase >= riseAt(i) && phase < 0.4) rise(i)
        } else {
          if (lane.held >= 0 && index - lane.held + phase >= fallAt(i, lane.held)) release(i, 1.2, 0)
          if (lane.held < 0 && ready && lane.rest > lane.need && phase >= riseAt(i) && phase < fallAt(i, word) - 0.12 && !busy(lane)) rise(i)
        }

        // prima il mucchio, dal basso: chi cade deve sapere dove comincia
        lane.pieces.sort((p, q) => +(q.state === PILE) - +(p.state === PILE))
        let floor = open(lane) ? -9 : ground
        let low: Piece | undefined
        for (const p of lane.pieces) if (p.state === HANG && (!low || p.a < low.a)) low = p
        for (const p of lane.pieces) {
          if (shock && p.state === PILE) p.squashV += 0.3
          stepPiece(p, i, floor, p === low, dt)
          if (p.state === PILE) floor = p.y
        }
        for (let k = lane.pieces.length - 1; k >= 0; k--) {
          const p = lane.pieces[k]
          if ((p.state === PILE && p.squash * (p.b - p.a) < 0.004) || p.y < -0.1) lane.pieces.splice(k, 1)
        }
      }
      shock = 0
    },

    write(out) {
      let count = 0
      for (const lane of lanes)
        for (const p of lane.pieces) {
          if (count === MAX_PIECES) return count
          if (p.state === RISE && p.wait > 0) continue
          const o = count++ * FLOATS
          // il trattino si accorcia da sopravento senza spostare le lettere
          const lost = p.fray * 0.62 * (p.b - p.a)
          const high = (p.b - p.a - lost) * p.squash
          const top = p.y - lost * p.squash
          const foot = p.y - (p.b - p.foot) * p.squash
          // tra un blocco posato e il successivo resta una fessura: il mucchio si legge a strati. nelle matasse sarebbe solo rumore
          const slit = p.state === PILE && lane.t1 - lane.t0 > 4 * UNIT ? clamp(high - 2 * UNIT, 0, UNIT) : 0
          out[o] = lane.t0
          out[o + 1] = lane.t1
          out[o + 2] = p.end < foot - 0.0005 ? Math.min(p.end, top - high) : top - high + slit
          out[o + 3] = top
          out[o + 4] = p.a
          out[o + 5] = p.b - lost
          out[o + 6] = p.foot
          out[o + 7] = p.word % slots
          out[o + 8] = Math.max(p.squash, 0.001)
          out[o + 9] = p.fill
          out[o + 10] = p.accent
          out[o + 11] = 0
          out[o + 12] = lane.at
          out[o + 13] = lane.hole
          out[o + 14] = REACH
          out[o + 15] = p.state === RISE && !dash ? 1 : 0
        }
      return count
    },
  }
}
