// il tempo del visual: quanti passi da 1/60 s fare a ogni fotogramma dello schermo.
import { STEP } from './types'

/** oltre questi passi arretrati si rinuncia: il visual rallenta invece di bloccarsi */
const MAX_CATCH_UP = 4

/** i fotogrammi dello schermo ballano di qualche millesimo: un passo quasi maturo si fa subito */
const SLACK = 0.0035

export interface Clock {
  /** passi da fare adesso. now in millisecondi */
  steps(now: number): number
  /** da chiamare dopo una pausa: il tempo passato non si recupera */
  reset(): void
}

export function createClock(): Clock {
  let last: number | null = null
  let owed = 0
  return {
    steps(now) {
      if (last === null) {
        last = now
        owed = 0
        return 1
      }
      owed += (now - last) / 1000
      last = now
      const n = Math.max(0, Math.floor((owed + SLACK) / STEP))
      if (n > MAX_CATCH_UP) {
        owed = 0
        return MAX_CATCH_UP
      }
      owed -= n * STEP
      // schermi a 59,94 o 119,88 hz: il piccolo scarto si assorbe, altrimenti ogni tanto un passo salta o raddoppia
      if (n && Math.abs(owed) < 0.0015) owed *= 0.97
      return n
    },
    reset() {
      last = null
    },
  }
}
