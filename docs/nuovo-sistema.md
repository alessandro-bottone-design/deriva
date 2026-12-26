# Aggiungere un sistema

Un sistema è un file in `src/systems/`. Riceve le lettere, il tempo e il caso, e disegna in due tinte. Colori, margine, zone in pixel e video arrivano dal motore.

Qui sotto trovi un nono sistema completo, `punti`: un retino di dischi che si gonfiano dentro le lettere.

![Quattro composizioni del sistema punti](immagini/punti.png)

## 1. Il file

Crea `src/systems/punti.ts`. Il nome del file, l'`id` e il nome esportato devono coincidere.

```ts
// punti: un retino di dischi. dentro le lettere si gonfiano fino a toccarsi, fuori restano piccoli.
import { LETTERS_GLSL } from '../engine/letters'
import { lerp } from '../engine/noise'
import { STEP, type SystemDef } from '../engine/types'

const FRAG = `
${LETTERS_GLSL}
uniform float u_cells, u_wave, u_chaos, u_shift;
uniform vec2 u_dir;
uniform vec3 u_touch; // posizione, forza
in vec2 v_uv;
out vec4 color;
void main() {
  vec2 q = centered(v_uv) * u_cells;
  // le righe pari vanno da una parte, le dispari dall'altra
  q.x += u_shift * (mod(floor(q.y), 2.) * 2. - 1.);
  vec2 cell = floor(q);
  vec2 mid = (cell + .5) / u_cells;

  // la lettera letta al centro del disco: positiva dentro, negativa fuori, in lati corti
  float d = scene(mid * min(u_size.x, u_size.y) / u_size + .5);
  float r = mix(.1, .62, smoothstep(-1.5, 1., d * u_cells));
  r += .1 * sin(TAU * (dot(mid, u_dir) * 1.5 - u_wave));
  float luck = hash1(ivec3(cell, 7));
  r += (luck - .5) * .5 * u_chaos;
  vec2 away = mid - u_touch.xy;
  r += .5 * u_touch.z * exp(-dot(away, away) / .02);

  float disc = cut(r - length(q - cell - .5));
  color = vec4(disc, disc * step(.985, luck), 0., 1.);
}`

export const punti: SystemDef = {
  id: 'punti',
  shaders: [[FRAG]],
  create({ gl, recipe, letters, random }) {
    const program = gl.program(FRAG)
    // dischi sul lato corto: tanti e minuscoli, oppure pochi ed enormi
    const cells = Math.round(lerp(64, 12, recipe.scale))
    const angle = random() * Math.PI * 2
    let wave = 0
    let shift = 0
    let goal = 0

    return {
      step(f) {
        // la fase resta tra 0 e 1: dopo ore di moto è precisa come all'inizio
        wave = (wave + STEP * recipe.speed * lerp(0.12, 0.3, f.chaos)) % 1
        shift += (goal - shift) * 0.06
      },
      // a ogni strappo le righe scorrono di mezzo disco
      tear(count) {
        goal = count % 2 ? 0.5 : 0
      },
      draw(plate, f) {
        gl.pass(program, plate, {
          ...letters.uniforms(),
          u_cells: cells,
          u_wave: wave,
          u_chaos: f.chaos,
          u_shift: shift,
          u_dir: [Math.cos(angle), Math.sin(angle)],
          u_touch: [(f.pointer.x - 0.5) * Math.max(1, plate.width / plate.height), (f.pointer.y - 0.5) * Math.max(1, plate.height / plate.width), f.pointer.force],
        })
      },
    }
  },
}
```

### Le regole

- `step()` viene chiamato una volta ogni 1/60 di secondo e fa avanzare lo stato.
- `draw()` disegna e non cambia lo stato. La lastra può avere misure diverse: esprimi ogni grandezza rispetto al lato corto, mai in pixel. `centered(uv)` restituisce coordinate con il lato corto lungo 1.
- La lastra ha tre canali: rosso per l'inchiostro, verde per l'accento, blu per chiedere più pixel. Usa `cut()` per i bordi: niente toni intermedi.
- `shaders` elenca tutti i programmi che il sistema può usare, così si compilano in anticipo.
- Gli shader sono stringhe costanti. I valori che cambiano passano come uniform.
- Per il caso usa `random` nel codice e `hash1`/`hash3` negli shader. `Math.random` e l'orologio del computer sono vietati: lo stesso seed deve dare la stessa composizione.
- Il visual gira per ore. Riporta le fasi tra 0 e 1, come fa `wave`.
- Il caos arriva dal vivo in `f.chaos`: deve cambiare il comportamento senza salti.

Le funzioni comuni a tutti gli shader sono in `src/engine/prelude.ts`. Quelle per leggere le lettere sono in `src/engine/letters.ts`.

## 2. Provarlo nel banco di prova

Il banco di prova trova da solo i file in `src/systems/`. Avvia `npm run dev`, apri http://localhost:8137/lab.html e scrivi nella console del browser:

```js
lab.live({ system: 'punti', seed: 8, format: 'h', phrase: 'onda' })
```

Il visual va in tempo reale e risponde al mouse. Gli altri comandi:

| Comando | Cosa mostra |
|---|---|
| `lab.sheet(specs, { cols, height })` | una tavola con più composizioni |
| `lab.strip(spec, [1, 5, 20, 60])` | la stessa composizione in momenti diversi |
| `lab.one(spec)` | un fotogramma a metà del 4K |
| `lab.perf(spec)` | millesimi di secondo per fotogramma, in 4K |

Per confrontare otto seed in un colpo:

```js
lab.sheet([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => ({ system: 'punti', seed, phrase: seed % 2 ? 'tutto scorre' : '', time: 12 })), { cols: 4, height: 400 })
```

Ogni `spec` accetta anche `chaos`, `pointer`, `recipe` per forzare un valore (`{ scale: 1 }`) e `raw: true` per vedere la lastra senza colori. L'elenco completo è in testa a `src/dev/lab.ts`.

Guarda molti seed, nei due formati, con e senza parole, con il caos a 0 e a 1. Controlla anche un momento lontano, per esempio `time: 600`: il sistema deve essere ancora vivo.

Dopo una modifica la pagina si ricarica e il comando va dato di nuovo. Se compare "manca src/systems/punti.ts", riavvia il server.

## 3. Aggiungerlo a "genera"

Servono quattro ritocchi:

1. `src/engine/types.ts`: aggiungi `'punti'` a `SystemId`.
2. `src/engine/recipe.ts`: aggiungi `'punti'` in fondo a `SYSTEM_IDS`.
3. `src/systems/index.ts`: importa `punti` e aggiungilo a `SYSTEMS`.
4. `tests/recipe.test.ts`: il test sulla probabilità dei sistemi conta 8 sistemi. Porta a 9 il totale e a `1 / 9` la quota.

Poi controlla:

```sh
npm run typecheck
npm test
```

Attenzione: con nove sistemi il caso si distribuisce in modo diverso, e molti seed già usati passano a un altro sistema. Vale anche per la composizione iniziale: se cambia, scegli un nuovo `DEFAULT_SEED` in `src/state/defaults.ts`.
