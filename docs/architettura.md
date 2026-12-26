# Architettura

L'interfaccia è in React e Tailwind. Tutto ciò che si muove è WebGL2 scritto a mano, senza librerie grafiche. Non c'è un server.

## Cartelle

| Cartella | Contenuto |
|---|---|
| `src/engine/` | motore. `types.ts` contiene il contratto tra le parti: conviene leggerlo per primo |
| `src/systems/` | un file principale per sistema, più eventuali file di shader; `index.ts` li elenca |
| `src/export/` | `recorder.ts` scrive l'MP4, `download.ts` lo consegna |
| `src/state/` | valori iniziali, lettura e scrittura in `localStorage` (chiave `deriva-1`) |
| `src/components/`, `src/lib/` | interfaccia, tasti, ciclo di vita dello studio |
| `src/dev/lab.ts` | banco di prova, aperto da `lab.html`. Non entra nella build |

## Dal seed al canvas

```
seed ── makeRecipe ──> ricetta ──> sistema ──> lastra ──> finitura ──> canvas ──> MP4
                                      ↑
                 frase ──> parole ──> lettere (campo di distanze)
```

1. **Ricetta** (`recipe.ts`, `palette.ts`). Una funzione pura: dal seed escono sistema, scala, velocità, margine, pixel, carattere e tre colori. Pixel, carattere e colori hanno ognuno il proprio generatore casuale, quindi si ritoccano separatamente.
2. **Composizione** (`composition.ts`). Mette insieme lettere, sistema, strappi e finitura. Nasce con un seed e muore con quello dopo.
3. **Sistema** (`src/systems/`). Avanza la simulazione in `step()` e disegna in `draw()`.
4. **Lastra**. Il sistema non sceglie i colori. Scrive coperture: rosso per l'inchiostro, verde per l'accento, blu per chiedere più rottura in pixel.
5. **Finitura** (`finish.ts`, `zone.ts`). Uguale per tutti i sistemi: aggiunge il margine, rompe alcune zone in celle o in retino, applica i tre colori piatti.
6. **Studio** (`studio.ts`). Gestisce canvas, ciclo di disegno, pausa, registrazione e perdita del contesto grafico.

`gl.ts` è lo strato sopra WebGL2: programmi, bersagli, passate a tutto campo. I programmi restano in memoria e si riconoscono dal sorgente; per questo gli shader sono stringhe costanti e i parametri passano come uniform. `warmup.ts` compila in anticipo gli shader degli altri sistemi mentre il visual va, così il primo "genera" non si blocca.

## Le lettere

Ogni parola viene disegnata su un canvas 2D (`typeset.ts`) e trasformata in un campo di distanze (`distance.ts`): per ogni punto, quanto dista dal bordo della lettera. È positivo dentro e negativo fuori, e l'unità è il lato corto del fotogramma.

Un sistema legge il campo con due funzioni GLSL di `LETTERS_GLSL`:

- `scene(uv)`: la parola composta a tutto fotogramma;
- `line(q)`: la stessa parola su una riga.

Il passaggio da una parola all'altra avviene dentro queste funzioni, quindi il sistema non deve occuparsene. Senza parole le stesse funzioni restituiscono forme astratte (`forms.ts`).

## Tempo e determinismo

- La simulazione avanza a passi fissi di 1/60 di secondo, qualunque sia la frequenza dello schermo (`clock.ts`). Oltre i 4 passi di ritardo il visual rallenta e non recupera.
- `frame.time` conta i secondi reali. `frame.flow` scorre alla velocità della ricetta e risente di caos e strappi.
- I sistemi usano solo `ctx.random`, la ricetta e il frame. `Math.random` compare in un solo punto: la scelta del seed in `nextSeed`.
- Gli strappi (`tears.ts`) dipendono dal seed e dal caos.
- A parità di seed, frase, caos e mouse il risultato è lo stesso. Nello studio una parola può entrare qualche fotogramma prima o dopo, perché i font si caricano in modo asincrono; il banco di prova invece li aspetta.

L'anteprima scende a metà risoluzione se il computer resta sotto i 40 fotogrammi al secondo per circa due secondi, e parte già a metà sui dispositivi touch. Il video è sempre in 4K.

## Registrazione

Durante il rec un passo della simulazione corrisponde a un fotogramma del video. Se il computer fatica rallenta l'anteprima, non il file.

- WebCodecs codifica in H.264 High 5.2, Mediabunny costruisce l'MP4.
- La qualità è costante e scende solo quando la scena supera circa 90 Mbit/s di media. Dove il browser non lascia scegliere il quantizzatore si usa un bitrate fisso.
- C'è un fotogramma chiave ogni 2 secondi, per montare con comodità.
- Il file si scrive nello spazio privato del sito su disco, oppure in memoria se il disco non è disponibile, e poi passa ai download.

## Test

`npm test` esegue i test in `tests/`: ricetta, palette, strappi, parole, stato salvato. Coprono la logica pura. La parte visiva si controlla a occhio con il banco di prova, descritto in [nuovo-sistema.md](nuovo-sistema.md).

## Pubblicazione

A ogni push su `main`, `.github/workflows/deploy.yml` esegue test e build e pubblica `dist/` su GitHub Pages. I percorsi sono relativi, quindi la stessa build funziona in qualsiasi cartella.
