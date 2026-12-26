# deriva

Un generatore di astrazioni e tipografia in movimento che funziona nel browser. Ogni pressione di "genera" crea una composizione nuova, che si muove senza fine e si registra in un video MP4 4K a 60 fps.

**Online:** https://alessandro-bottone-design.github.io/ascii-motion/ (il sito pubblica il ramo `main`)

![L'interfaccia: a sinistra la colonna dei controlli, a destra la parola "tutto" dentro il sistema flusso](docs/immagini/interfaccia.png)

![Otto composizioni verticali, una per sistema](docs/immagini/sistemi.png)

Nell'immagine, da sinistra: crescita, interferenza, divisione, flusso; sotto: spirali, erosione, ripetizione, moduli.

## I sistemi

| Sistema | Cosa vedi |
|---|---|
| crescita | colonie che si espandono e formano coralli, impronte, labirinti; le lettere le nutrono |
| interferenza | griglie di righe, anelli e raggi che si sovrappongono e battono |
| divisione | rettangoli che si aprono e si chiudono, ognuno con un pezzo della parola |
| flusso | migliaia di fili in una corrente che aggira le lettere o ci corre dentro |
| spirali | caselle che si mangiano a vicenda e formano onde |
| erosione | colonne che cedono, cadono e si depositano; da lì sale la parola seguente |
| ripetizione | una parola ripetuta in righe che si stringono e si gonfiano a onda |
| moduli | tessere semplici che girano a quarti e ogni tanto si allineano in una parola |

Il sistema lo sceglie il caso, insieme a colori, font, scala, velocità e zone in pixel. Tutto dipende da un numero, il seed: lo stesso seed dà sempre la stessa composizione.

## Controlli

| Controllo | Tasto | Effetto |
|---|---|---|
| frase | | le parole entrano nel visual una alla volta; se il campo è vuoto restano solo forme astratte |
| caos | | da calmo e ordinato a instabile, mentre il visual va |
| verticale / orizzontale | | 2160 × 3840 oppure 3840 × 2160 |
| genera | `G` | composizione nuova, sempre con un sistema diverso dal precedente |
| rec | `R` | avvia e ferma la registrazione |
| pausa | `Spazio` | ferma e riprende il movimento |

Il mouse, o un dito, disturba il visual nel punto in cui passa. I tasti non rispondono mentre scrivi la frase: premi `Invio` o `Esc` per uscire dal campo.

La [guida](docs/guida.md) spiega tutto con calma, anche a chi non programma.

## Video

- MP4 (H.264), 4K, 60 fps, senza audio.
- Fino a 60 secondi, poi la registrazione si ferma da sola.
- Da 1 a 13 MB al secondo: poco con le grandi campiture, molto con le trame fini.
- Per registrare usa Chrome o Edge su un computer.

La frase e i video restano sul tuo computer: non c'è nessun server.

## Usarlo in locale

Serve [Node.js](https://nodejs.org) 22.12 o più recente.

**Mac:** doppio clic su `avvia.command`. La prima volta installa le dipendenze, poi apre il tool nel browser. Per spegnerlo chiudi la finestra del Terminale.

**Da terminale:**

```sh
npm install
npm run dev
```

Poi apri http://localhost:8137.

| Comando | Cosa fa |
|---|---|
| `npm run dev` | server di sviluppo sulla porta 8137 |
| `npm test` | test automatici |
| `npm run typecheck` | controllo dei tipi |
| `npm run build` | controllo dei tipi e sito pronto in `dist/` |
| `npm run preview` | mostra il contenuto di `dist/` |

## Cartelle

```
src/engine/      motore: ricetta, lettere, tempo, finitura, WebGL2
src/systems/     gli otto sistemi
src/export/      registrazione e download del video
src/state/       valori iniziali e salvataggio nel browser
src/components/  interfaccia
src/lib/         collegamento tra interfaccia e motore, tasti
src/dev/         banco di prova per i sistemi (lab.html)
tests/           test
docs/            guide e immagini
```

## Documentazione

- [Guida all'uso](docs/guida.md)
- [Architettura](docs/architettura.md)
- [Aggiungere un sistema](docs/nuovo-sistema.md)

## Versioni precedenti

Le versioni 2 e 3 erano strumenti diversi. Si trovano nei tag git `v2` e `v3`:

```sh
git checkout tags/v3
```

## Licenze

Il codice di questo progetto non ha una licenza open source: tutti i diritti riservati.

I font Anybody, Roboto Flex, Fraunces, Handjet e JetBrains Mono sono distribuiti con la SIL Open Font License 1.1. I testi delle licenze sono nei rispettivi pacchetti `@fontsource`.

| Libreria | A cosa serve | Licenza |
|---|---|---|
| React, React DOM | interfaccia | MIT |
| Radix UI | cursore e pulsanti | MIT |
| Tailwind CSS | stili | MIT |
| Mediabunny | creazione dell'MP4 | MPL-2.0 |
| Vite, Vitest | sviluppo, build, test | MIT |
| TypeScript | controllo dei tipi | Apache-2.0 |
