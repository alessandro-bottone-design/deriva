# Aggiungere un pezzo

Un pezzo è un oggetto che scrive indici di colore in un raster. In questo esempio aggiungi **onde**, il quinto.

## 1. Dai un nome tecnico al pezzo

In `src/engine/types.ts` aggiungi `'onde'` a `SceneId`:

```ts
export type SceneId = 'moire' | 'glifi' | 'fasce' | 'mosaico' | 'onde'
```

## 2. Scrivi il pezzo

Crea `src/scenes/onde.ts`:

```ts
// onde: colonne che salgono e scendono; dentro il soggetto cambiano colore.
import { TAU, loopNoise } from '../engine/noise'
import { INK, MID } from '../engine/palette'
import type { Scene } from './types'

export const onde: Scene = {
  id: 'onde',
  name: 'onde',
  duration: 6,
  pixel: 16,
  subject: 'forma',
  params: [
    { key: 'altezza', label: 'altezza', type: 'range', min: 0.1, max: 1, step: 0.05, def: 0.6 },
    { key: 'increspatura', label: 'increspatura', type: 'toggle', def: true },
  ],
  dot: (pixel) => pixel / 2,
  render(r, t, { p, seed, noise, subject }) {
    const { cols, rows } = r
    const lum = subject(cols, rows)
    const amp = (rows / 2) * Number(p.altezza)

    for (let x = 0; x < cols; x++) {
      // tre creste in larghezza, un'onda intera per loop
      let v = Math.sin((x / cols) * TAU * 3 - t * TAU)
      if (p.increspatura) v += loopNoise(noise, x * 0.08, seed * 0.1, t, 0.6) * 0.5
      const top = Math.round(rows / 2 - v * amp)
      for (let y = 0; y < rows; y++) {
        const inside = lum[y * cols + x] >= 0
        if (y >= top) r.set(x, y, inside ? MID : INK)
        else if (inside) r.set(x, y, INK)
      }
    }
  },
}
```

## 3. Aggiungilo all'elenco

In `src/scenes/index.ts`:

```ts
import { onde } from './onde'

export const SCENE_MAP: Record<SceneId, Scene> = { moire, glifi, fasce, mosaico, onde }
export const SCENES: SceneMeta[] = [moire, glifi, fasce, mosaico, onde]
```

L'ordine di `SCENES` decide la numerazione nell'interfaccia e nei nomi dei file. Pulsante, parametri, valori iniziali e salvataggio si creano da soli.

## 4. Controlla

```sh
npm run typecheck
npm test
npm run dev
```

I test provano anche il pezzo nuovo.

## 5. Aggiorna le parti scritte a mano

| File | Cosa cambiare |
|---|---|
| `src/lib/useShortcuts.ts` | l'espressione `/^[1-4]$/`, altrimenti il tasto `5` non risponde |
| `src/components/Help.tsx` | "sono quattro", "tutti i 12 video", "1 – 4" |
| `README.md`, `docs/guida.md` | tabelle e numeri |

## Cosa riceve `render`

`render(r, t, env)` viene chiamata a ogni fotogramma.

- `r` è il raster: `r.cols` e `r.rows` punti, `r.W` e `r.H` pixel di uscita, `r.dot` il lato di un punto. Per disegnare usa `r.set`, `r.rect` e `r.clear`. Il raster arriva vuoto.
- `t` va da 0 a 1: la posizione nel loop, già a gradini se il movimento è a scatti.
- `env.subject(cols, rows)` restituisce il soggetto scelto, una luminosità per cella (-1 = vuoto).
- `env.subjectId` dice quale soggetto è: `nessuno`, `forma`, `parole` o `file`.
- `env.p` contiene i parametri. Convertili con `Number()` o `String()`; per un interruttore basta `if (p.increspatura)`.
- `env.seed`, `env.noise`, `env.words`, `env.motion`, `env.pixel`.

I tipi di parametro sono `range` (cursore), `select` (menu) e `toggle` (interruttore). La definizione è in `src/engine/types.ts`, quella di `env` in `src/scenes/types.ts`.

## Regole

- **Chiudi il loop.** A `t = 1` il disegno deve coincidere con `t = 0`. Usa `t * TAU` con un numero intero di giri, `loopNoise`, oppure `Math.floor(t * N) % N`.
- **Niente `Math.random()` né orologio.** Usa `hash`, `rng` o `env.noise` da `engine/noise.ts`.
- **Solo gli indici della palette:** `BG`, `INK`, `MID`, `LIGHT`. Nelle palette a due colori `MID` e `LIGHT` coincidono con `INK`: controlla che il disegno si legga anche lì.
- **Controlla i tre formati**, con il pixel a 8 e a 32.
- `name` in minuscolo, `pixel` tra 8, 16, 24 e 32, `duration` tra 2 e 30 secondi.
