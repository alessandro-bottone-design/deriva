# Aggiungere un pezzo

Un pezzo è un oggetto che scrive caratteri in una griglia. In questo esempio aggiungi **onde**, il sesto.

## 1. Dai un nome tecnico al pezzo

In `src/engine/types.ts` aggiungi `'wave'` a `SceneId`:

```ts
export type SceneId = 'signal' | 'type' | 'flow' | 'solid' | 'voyage' | 'wave'
```

## 2. Scrivi la scena

Crea `src/scenes/wave.ts`:

```ts
// 06 onde: una sinusoide piena che scorre, con un po' di rumore.
import { TAU, clamp, loopNoise, mod } from '../engine/noise'
import { BOLD, GREY } from '../engine/palette'
import { HEAD, header, progress, wordAt } from './caption'
import type { Scene } from './types'

export const wave: Scene = {
  id: 'wave',
  name: 'onde',
  duration: 6,
  cell: 24,
  params: [
    { key: 'height', label: 'altezza', type: 'range', min: 0.1, max: 1, step: 0.05, def: 0.6 },
    { key: 'ripple', label: 'increspatura', type: 'toggle', def: true },
  ],
  render(g, t, { p, words, noise, ramp }) {
    const { cols, rows } = g
    const mid = rows / 2
    const amp = (rows / 2 - HEAD - 1) * Number(p.height)

    for (let x = 0; x < cols; x++) {
      // tre creste in larghezza, un'onda intera per loop
      let v = Math.sin((x / cols) * TAU * 3 - t * TAU)
      if (p.ripple) v += loopNoise(noise, x * 0.08, 0, t, 0.6) * 0.5
      const top = Math.round(mid - clamp(v, -1, 1) * amp)
      g.set(x, top, '█', BOLD)
      // sotto la cresta il riempimento sfuma lungo la serie di caratteri
      for (let y = top + 1; y < rows - HEAD; y++) {
        const depth = clamp((y - top) / (rows - HEAD - top))
        g.set(x, y, ramp[clamp(Math.round((1 - depth) * (ramp.length - 1)), 1, ramp.length - 1)], GREY)
      }
    }

    const count = words.length || 1
    header(g, 'onde', wordAt(words, mod(Math.floor(t * count), count), 'onde'))
    progress(g, t)
  },
}
```

## 3. Aggiungilo all'elenco

In `src/scenes/index.ts`:

```ts
import { wave } from './wave'

export const SCENE_MAP: Record<SceneId, Scene> = { signal, type, flow, solid, voyage, wave }

export const SCENES: SceneMeta[] = [signal, type, flow, solid, voyage, wave]
```

L'ordine di `SCENES` decide la numerazione nell'interfaccia e nei nomi dei file. Pulsante, parametri, valori iniziali e salvataggio si creano da soli.

## 4. Controlla

```sh
npm run typecheck
npm test
npm run dev
```

I test provano anche il pezzo nuovo: controllano che il loop si chiuda.

## 5. Aggiorna le parti scritte a mano

Alcuni punti danno per scontato che i pezzi siano cinque:

| File | Cosa cambiare |
|---|---|
| `src/lib/useShortcuts.ts` | l'espressione `/^[1-5]$/`, altrimenti il tasto `6` non risponde |
| `src/components/panels/Export.tsx` | il testo **tutti i 15 video** (con sei pezzi sono 18) |
| `src/components/Help.tsx` | "cinque animazioni", "tutti i 15 video", "1 – 5" |
| `README.md`, `docs/guida.md` | tabelle e numeri |

## Cosa riceve `render`

`render(g, t, env)` viene chiamata a ogni fotogramma.

- `g` è la griglia: `g.cols` colonne, `g.rows` righe, `g.aspect` (altezza diviso larghezza di una cella). Per disegnare usa `g.set`, `g.text`, `g.fill`, `g.box`.
- `t` va da 0 a 1 e indica la posizione nel loop.
- `env.p` contiene i parametri. Convertili con `Number()` o `String()`; per un interruttore basta `if (p.ripple)`.
- `env.words` sono le parole già ripulite. La lista può essere vuota: usa `wordAt(words, i, 'onde')`.
- `env.ramp` è la serie di **caratteri** scelta, dal più leggero al più pieno.
- `env.noise` è il rumore legato al seed; `env.seed` è il numero.
- `env.source` è il file caricato, passato solo a `solid`.

Tipi di parametro: `range` (cursore), `select` (menu), `toggle` (interruttore). La definizione è in `src/engine/types.ts`.

## Regole

- **Chiudi il loop.** A `t = 1` il disegno deve coincidere con `t = 0`. Usa `t * TAU` con un numero intero di giri, `loopNoise`, oppure `Math.floor(t * N) % N`.
- **Niente `Math.random()` né orologio.** Usa `hash`, `rng` o `env.noise` da `engine/noise.ts`, altrimenti l'export cambia a ogni fotogramma.
- **Lascia libere le bande.** Le prime e le ultime due righe (`HEAD`) servono a testata e barra di avanzamento.
- **Solo grigi.** Usa i colori di `engine/palette.ts`.
- **Controlla i tre formati**, anche con la cella a 8 e a 32.
- `name` in minuscolo, `cell` tra 8, 16, 24 e 32, `duration` tra 2 e 30 secondi.
