// quando arrivano gli strappi. nessun calendario deciso in anticipo: il caos si può muovere mentre va.
import { clamp, rng } from './noise'
import { STEP, type Tear } from './types'

/** secondi in media tra uno strappo e l'altro, con caos 0 e con caos 1 */
const CALM = 30
const WILD = 5
/** mai più vicini di così */
const MIN_GAP = 2.5
/** quiete all'inizio di ogni composizione */
const FIRST = 4

export function createTears(seed: number): { step(chaos: number): Tear } {
  const random = rng(seed ^ 0x7ea25)
  // il contatore si carica più o meno in fretta secondo il caos, e scatta quando arriva alla soglia.
  // la somma di due casuali sta tra 0 e 2 e vale 1 in media: irregolare, ma senza attese infinite
  const threshold = () => random() + random()
  const toSteps = (seconds: number) => Math.ceil(seconds / STEP)
  let count = 0
  let rest = toSteps(FIRST)
  let charge = 0
  let limit = threshold()
  let age = 0
  let length = 0

  return {
    step(chaos) {
      age++
      if (rest > 0) rest--
      else {
        const mean = CALM * (WILD / CALM) ** clamp(chaos)
        charge += STEP / (mean - MIN_GAP)
        if (charge >= limit) {
          count++
          age = 0
          length = toSteps(0.5 + 0.4 * random())
          rest = toSteps(MIN_GAP)
          charge = 0
          limit = threshold()
        }
      }
      const left = age < length ? 1 - age / length : 0
      return { count, amount: left * left }
    },
  }
}
