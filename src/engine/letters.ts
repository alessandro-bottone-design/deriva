// le lettere come campo di distanze: una parola alla volta, che si scioglie nella successiva.
import { distanceField, sketch, type Jobs } from './distance'
import { canvasFont } from './fonts'
import { composeForms, composeLine, drawForms, type Forms } from './forms'
import type { Gl, Target, Uniforms } from './gl'
import { clamp, hash, rng, smooth } from './noise'
import { compose, EM, measure, paintRow, paintSetting, STRETCHES, type Cut } from './typeset'
import type { Letters, TypeStyle } from './types'

/**
 * per chi scrive composition.ts e lab.ts.
 *
 * i campi si preparano in anticipo, un pezzetto per ogni step(): nello studio non serve aspettare nulla.
 * se la parola nuova non è pronta (il font si carica in modo asincrono) quella vecchia resta ferma e
 * il passaggio parte appena si può.
 *
 * - all'avvio: `letters.setWords(words)`, poi `await letters.ready`. da lì il campo è completo.
 *   prima di allora il campo esiste ma è vuoto. setWords prima del primo step() sostituisce tutto, senza passaggio.
 * - in una simulazione a tempo sciolto (migliaia di passi in un colpo) l'orologio corre più del caricamento.
 *   per avere sempre lo stesso risultato: `if (letters.pending) await letters.ready` prima di ogni step().
 * - leggere `ready` fa finire subito, in un colpo solo, il lavoro in sospeso: non farlo nello studio
 *   mentre il visual scorre, costerebbe uno scatto.
 */
export interface ReadyLetters extends Letters {
  /** si risolve quando non resta niente da preparare. non fallisce mai */
  readonly ready: Promise<void>
  /** vero se c'è un campo in preparazione */
  readonly pending: boolean
  /** vero finché il primo campo non è pronto: non c'è ancora niente da mostrare */
  readonly empty: boolean
}

// texel del lato corto: metà del 4k basta, il campo è una rampa e il filtro lineare la ricostruisce
const SIDE = 1080
// il campo continua oltre il bordo, così chi sposta le coordinate trova ancora lettere
const PAD = 64
const LINE_PAD = 24
const LINE_AREA = 1.1e6
const LINE_HEIGHT = 512
// ingrandita per il disegno resta dentro la misura massima di texture (8192) anche sui telefoni
const LINE_WIDTH = 2720

// secondi di flusso
const HOLD = 7
const MORPH = 2.5

export const LETTERS_GLSL = `
uniform sampler2D l_from, l_to, l_lineFrom, l_lineTo;
uniform vec4 l_state; // passaggio, larghezza del fronte, direzione, disordine
uniform vec4 l_view; // respiro: scala e spostamento; w = quanto si gonfia a metà passaggio
uniform float l_ratio;

/** campo in p (texel), con distanze in texel oltre il bordo della texture */
float l_read(sampler2D t, vec2 p, float unit) {
  ivec2 last = textureSize(t, 0) - 1;
  vec2 c = clamp(p - .5, vec2(0.), vec2(last));
  ivec2 i = min(ivec2(c), last - 1);
  vec2 f = c - vec2(i);
  // filtro lineare a mano: quello della scheda arrotonda, e lontano dalle lettere le curve tremano
  vec4 a = vec4(texelFetch(t, i, 0).rg, texelFetch(t, i + ivec2(1, 0), 0).rg);
  vec4 b = vec4(texelFetch(t, i + ivec2(0, 1), 0).rg, texelFetch(t, i + 1, 0).rg);
  vec2 d = mix(vec2(a.x + a.y, b.x + b.y), vec2(a.z + a.w, b.z + b.w), f.x);
  return mix(d.x, d.y, f.y) - length(p - .5 - c) / unit;
}
/**
 * mescola due campi. le distanze si comprimono prima, altrimenti il vuoto lontano vince e a metà strada
 * non resta niente; dopo si riaprono, quindi agli estremi il campo è esatto.
 */
float l_blend(float a, float b, float t, float s) {
  float c = mix(a / (1. + abs(a) / s), b / (1. + abs(b) / s), t) + l_view.w * s * t * (1. - t);
  return c / max(1. - abs(c) / s, .002);
}
/** ogni punto parte in un momento suo: un fronte che attraversa la parola, increspato */
float l_when(vec2 p) {
  vec2 dir = vec2(cos(l_state.z), sin(l_state.z));
  float o = dot(p, dir) * .5 + .5;
  o += l_state.w * sin(dot(p, dir.yx * vec2(-5.1, 5.1)) + l_state.z * 7. + 1.6 * sin(dot(p, dir) * 4.3 + l_state.z * 3.));
  float t = clamp(l_state.x * (1. + l_state.y) - clamp(o, 0., 1.) * l_state.y, 0., 1.);
  return t * t * (3. - 2. * t);
}

/** la parola composta a tutto fotogramma: distanza in lati corti, positiva dentro le lettere */
float scene(vec2 uv) {
  vec2 size = vec2(textureSize(l_to, 0)) - ${2 * PAD}.;
  vec2 p = (uv - .5) * l_view.x + l_view.yz;
  vec2 at = (p + .5) * size + ${PAD}.;
  float b = l_read(l_to, at, ${SIDE}.);
  if (l_state.x < 1.) {
    float a = l_read(l_from, at, ${SIDE}.);
    b = l_blend(a, b, l_when(p * 2.), .035);
  }
  return b / l_view.x;
}
float l_row(sampler2D t, vec2 q) {
  vec2 size = vec2(textureSize(t, 0)) - ${2 * LINE_PAD}.;
  return l_read(t, q * size + ${LINE_PAD}., size.y);
}
/** la stessa parola su una riga sola: q 0..1 nel suo riquadro, distanza in altezze del riquadro */
float line(vec2 q) {
  vec2 c = clamp(q, 0., 1.);
  float b = l_row(l_lineTo, c);
  if (l_state.x < 1.) b = l_blend(l_row(l_lineFrom, c), b, l_when(vec2(c.x * 2. - 1., c.y * .4 - .2)), .12);
  float out_ = length((q - c) * vec2(l_ratio, 1.));
  return out_ > 1e-5 ? min(b, 0.) - out_ : b;
}
/** larghezza / altezza del riquadro di line() */
float lineAspect() { return l_ratio; }
/** passaggio dalla parola precedente alla corrente, 0..1 */
float wordMix() { return l_state.x; }
`

/** una parola (o composizione) pronta da mostrare */
interface Field {
  gl: Gl
  scene: Target
  line: Target
  ratio: number
  /** le lettere sottili si gonfiano mentre cambiano, quelle nere si asciugano: così la massa resta quella */
  swell: number
  forms?: Forms
}

/** una preparazione in corso */
interface Bake {
  jobs: Jobs
  field?: Field
  /** font pronto e lavori in lista */
  loaded: Promise<void>
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((w, i) => w === b[i])

/** l'altra faccia dello stesso font: se uno stato è nero l'altro è più magro, se è stretto l'altro è largo */
function counter(style: TypeStyle, random: () => number): TypeStyle {
  const { font } = style
  const axes = { ...style.axes }
  let weight = style.weight > 620 ? 420 + random() * 180 : 800 + random() * 100
  if (font === 'handjet') {
    // qui il peso è la misura dei tasselli: sotto si staccano. cambia la finezza della griglia
    axes.ELGR = (axes.ELGR ?? 1) > 1.5 ? 1 : 2
    weight = 880
  }
  if (font === 'fraunces') {
    axes.opsz = (axes.opsz ?? 144) > 70 ? 9 : 144
    axes.SOFT = (axes.SOFT ?? 0) > 50 ? 0 : 100
    axes.WONK = axes.WONK ? 0 : 1
  }
  return { ...style, weight, axes, stretch: STRETCHES[STRETCHES.length - 1 - STRETCHES.indexOf(style.stretch)] }
}

/** peso minimo perché le aste restino piene: più la parola è lunga, più le lettere sono piccole */
const lightest = (font: TypeStyle['font'], text: string) => (font === 'handjet' ? 650 : Math.min(560, 160 + 26 * text.length))

export function createLetters(parent: Gl, { style, aspect, seed }: { style: TypeStyle; aspect: number; seed: number }): ReadyLetters {
  const gl = parent.scope()
  const width = Math.round(SIDE * Math.max(1, aspect)) + 2 * PAD
  const height = Math.round(SIDE * Math.max(1, 1 / aspect)) + 2 * PAD
  const other = counter(style, rng(hash(seed, 11) * 2 ** 31))

  // un campo tutto "fuori": vale finché il primo non è pronto
  const blank: Field = {
    gl,
    scene: gl.target(2 * PAD + 2, 2 * PAD + 2, { bits: 16, channels: 2 }),
    line: gl.target(2 * LINE_PAD + 2, 2 * LINE_PAD + 2, { bits: 16, channels: 2 }),
    ratio: 4,
    swell: 0,
  }
  gl.clear(blank.scene, -0.5)
  gl.clear(blank.line, -0.5)

  // le forme scorrono i 12 schemi in un ordine che dipende dal seed: il passo è primo con 12, li tocca tutti
  const start = Math.floor(hash(seed, 21) * 12)
  const stride = [1, 5, 7, 11][Math.floor(hash(seed, 22) * 4)]

  let words: string[] = []
  let asked = false // si è mai chiesto qualcosa
  let running = false // si è mai fatto un passo
  let disposed = false
  let made = 0 // campi preparati finora
  let place = 0 // posizione nella lista della prossima parola da preparare
  let from = blank
  let to = blank
  let bake: Bake | null = null
  let urgent = false // il contenuto è cambiato: non si aspetta la fine della sosta
  let index = 0
  let mix = 1
  let rate = 1
  let hold = 0
  let last: number | null = null
  let chaos = 0
  let ratio = 4

  async function prepareWord(mine: Bake, text: string, serial: number): Promise<void> {
    const alone = words.length === 1
    const random = rng(hash(seed, serial, 3) * 2 ** 31)
    // una parola sola alterna due stati sulla stessa impaginazione, poi cambia anche quella
    const second = alone ? serial % 2 === 1 : random() < 0.4
    const layout = rng(hash(seed, alone ? serial >> 1 : serial, 7) * 2 ** 31)
    const base = second ? other : style
    const weight = clamp(base.weight + (random() - 0.5) * 120, lightest(base.font, text), 900)
    const look = { ...base, weight }
    const wide = look.font === 'anybody' || look.font === 'flex'
    const at = STRETCHES.indexOf(look.stretch)
    const fonts = await Promise.all((wide ? STRETCHES : [look.stretch]).map((stretch) => canvasFont({ ...look, stretch }, EM)))
    if (bake !== mine || disposed) return

    const cuts: Cut[] = fonts.map((font, i) => ({ font, far: wide ? Math.abs(i - at) / 8 : 0 }))
    const field: Field = { gl: gl.scope(), scene: blank.scene, line: blank.line, ratio: 1, swell: 1 - (look.weight - 100) / 470 }
    mine.field = field
    mine.jobs.push(() => {
      const setting = compose(sketch(), text, cuts, look.font, aspect, layout)
      const big = distanceField(field.gl, width, height, SIDE, (ctx) => paintSetting(ctx, setting, aspect, SIDE, PAD))
      field.scene = big.field

      const font = fonts[wide ? at : 0]
      const ink = measure(sketch(), font, text)
      field.ratio = ink.width / ink.height
      const h = Math.floor(Math.min(LINE_HEIGHT, Math.sqrt(LINE_AREA / field.ratio), (LINE_WIDTH - 2 * LINE_PAD) / field.ratio))
      const w = Math.round(h * field.ratio)
      const row = distanceField(field.gl, w + 2 * LINE_PAD, h + 2 * LINE_PAD, h, (ctx) => paintRow(ctx, text, font, ink, LINE_PAD, LINE_PAD, w, h))
      field.line = row.field
      mine.jobs.push(...big.jobs, ...row.jobs)
    })
  }

  function prepareForms(mine: Bake, serial: number): void {
    const random = rng(hash(seed, serial, 5) * 2 ** 31)
    const scope = gl.scope()
    const row = composeLine(random)
    const h = Math.floor(Math.min(LINE_HEIGHT, Math.sqrt(LINE_AREA / row.ratio)))
    const w = Math.round(h * row.ratio)
    const field: Field = { gl: scope, scene: blank.scene, line: blank.line, ratio: row.ratio, swell: 0, forms: composeForms(random, aspect, start + serial * stride) }
    mine.field = field
    mine.jobs.push(
      () => {
        field.scene = scope.target(width, height, { bits: 16, channels: 2 })
        drawForms(gl, field.scene, field.forms!, last ?? 0, [width / 2, height / 2], SIDE)
      },
      () => {
        field.line = scope.target(w + 2 * LINE_PAD, h + 2 * LINE_PAD, { bits: 16, channels: 2 })
        drawForms(gl, field.line, row, 0, [LINE_PAD, LINE_PAD], h)
      },
    )
  }

  function prepare(): void {
    const mine: Bake = { jobs: [], loaded: Promise.resolve() }
    bake = mine
    const serial = made++
    if (words.length) mine.loaded = prepareWord(mine, words[place % words.length], serial)
    else prepareForms(mine, serial)
    place++
  }

  function discard(): void {
    bake?.field?.gl.dispose()
    bake = null
  }

  /** pronto da mostrare: caricato e senza lavori in coda */
  const complete = () => !!bake?.field && !bake.jobs.length

  function show(now: boolean): void {
    const field = bake!.field!
    bake = null
    urgent = false
    if (from !== blank && from !== to) from.gl.dispose()
    if (now) {
      if (to !== blank) to.gl.dispose()
      from = to = field
      ratio = field.ratio
      mix = 1
    } else {
      from = to
      to = field
      mix = 0
      index++
    }
    hold = 0
  }

  async function settle(): Promise<void> {
    if (!asked) letters.setWords([])
    while (bake && !disposed) {
      const mine: Bake = bake
      await mine.loaded
      // intanto può essere cambiata la frase: conta solo l'ultima
      if (bake !== mine || disposed) continue
      while (mine.jobs.length) mine.jobs.shift()!()
      if (running) return
      show(true)
    }
  }

  const letters: ReadyLetters = {
    get ready() {
      return settle()
    },
    get pending() {
      return !asked || (!!bake && !complete())
    },
    get empty() {
      return to === blank
    },
    get hasWords() {
      return words.length > 0
    },
    get index() {
      return index
    },
    get mix() {
      return mix
    },

    setWords(next) {
      if (asked && same(next, words)) return
      // si riparte dalla prima parola cambiata: è quella che si sta scrivendo
      const changed = next.findIndex((w, i) => w !== words[i])
      place = asked && changed > 0 ? changed : 0
      asked = true
      words = [...next]
      discard()
      prepare()
      urgent = true
    },

    step(f) {
      if (!asked) letters.setWords([])
      running = true
      const dt = last === null ? 0 : clamp(f.flow - last, 0, 0.1)
      last = f.flow
      chaos = f.chaos

      bake?.jobs.shift()?.()
      if (to === blank && complete()) show(true)

      if (mix < 1) {
        // se c'è già altro da mostrare il passaggio in corso accelera, senza salti
        rate += ((urgent ? 2.5 : 1) - rate) * 0.05
        mix = Math.min(1, mix + (dt * rate * (1 + 0.25 * chaos)) / MORPH)
        ratio = from.ratio + (to.ratio - from.ratio) * smooth(0, 1, mix)
        if (mix === 1) {
          if (from !== blank) from.gl.dispose()
          from = to
          rate = 1
        }
      } else {
        hold += dt * (1 + 0.45 * chaos)
        // il campo seguente si prepara durante la sosta
        if (!bake) prepare()
        else if (complete() && (urgent || hold >= HOLD)) show(false)
      }

      for (const field of from === to ? [to] : [from, to])
        if (field.forms) drawForms(gl, field.scene, field.forms, f.flow, [width / 2, height / 2], SIDE)
    },

    uniforms(): Uniforms {
      const t = last ?? 0
      const turn = hash(seed, index, 9) * Math.PI * 2
      return {
        l_from: from.scene,
        l_to: to.scene,
        l_lineFrom: from.line,
        l_lineTo: to.line,
        l_state: [mix, 0.9 + 0.5 * chaos, turn, 0.1 + 0.14 * chaos],
        l_view: [1 + 0.012 * Math.sin(t * 0.31), 0.004 * Math.sin(t * 0.23 + 1), 0.004 * Math.sin(t * 0.19 + 2), (from.swell + to.swell) / 2],
        l_ratio: ratio,
      }
    },

    dispose() {
      disposed = true
      discard()
      for (const field of new Set([from, to])) if (field !== blank) field.gl.dispose()
      gl.dispose()
    },
  }
  parent.onDispose(() => letters.dispose())
  return letters
}
