# ascii motion

Uno strumento web per fare motion graphics in ASCII art. Il codice calcola ogni fotogramma: scrivi le tue parole, scegli uno dei cinque pezzi e scarichi un video MP4 che torna al punto di partenza senza scatti.

**Provalo online:** https://alessandro-bottone-design.github.io/ascii-motion/

![L'interfaccia: a sinistra i pezzi e l'export, al centro l'anteprima, a destra le regolazioni](docs/immagini/interfaccia.png)

![I cinque pezzi in formato 4:5: segnale, tipografia, flusso, solido, viaggio](docs/immagini/pezzi.png)

## Cosa fa

| Tasto | Pezzo | Cosa vedi | Durata iniziale |
|---|---|---|---|
| 1 | segnale | pannelli di dati in stile terminale e una parola grande | 8 s |
| 2 | tipografia | parole giganti: una si disfa mentre la successiva si compone | 8 s |
| 3 | flusso | curve di livello che si muovono, con la parola in rilievo | 6 s |
| 4 | solido | solidi 3D che cambiano forma, oppure un tuo file | 6 s |
| 5 | viaggio | tre fasi: tunnel, terreno, salto | 15 s |

- Formati: 16:9 (1920 × 1080), 9:16 (1080 × 1920), 4:5 (1080 × 1350).
- Export: MP4 a 30 o 60 fps, senza audio, oppure PNG del singolo fotogramma.
- File tuoi (nel pezzo solido): immagini, video, modelli `.obj`, `.glb`, `.gltf`. Restano sul tuo computer.

## Come si usa

Online non devi installare niente. Per esportare gli MP4 usa Chrome o Edge: serve un browser Chromium con WebCodecs.

### Sul tuo computer

Ti serve [Node.js](https://nodejs.org) 22.12 o più recente.

**Mac:** doppio clic su `avvia.command`. La prima volta installa quello che manca, poi apre il tool nel browser (Chrome, se è installato). Per spegnerlo chiudi la finestra del Terminale.

**Da terminale**, su qualsiasi sistema:

```sh
npm install
npm run dev
```

Poi apri l'indirizzo che compare (di solito http://localhost:8137).

> **Il doppio clic su `index.html` non funziona.** Il browser blocca i moduli JavaScript aperti come file (`file://`) e vedi una pagina vuota. Usa uno dei due modi qui sopra o la versione online.

### Comandi per chi modifica il codice

| Comando | Cosa fa |
|---|---|
| `npm run dev` | server locale che si aggiorna mentre modifichi |
| `npm test` | esegue i test |
| `npm run typecheck` | controlla i tipi |
| `npm run build` | controlla i tipi e crea il sito in `dist/` |
| `npm run preview` | mostra la versione creata da `build` |

A ogni push sul ramo `main`, GitHub Actions esegue test e build e pubblica il sito su GitHub Pages.

## Documentazione

- [Guida completa](docs/guida.md): tutti i comandi, i file, l'export, i problemi comuni.
- [Architettura](docs/architettura.md): cartelle e percorso dei dati.
- [Aggiungere un pezzo](docs/nuovo-pezzo.md): un esempio passo per passo.

## Licenze

Il codice di questo progetto non ha una licenza open source: **tutti i diritti riservati**.

Il font JetBrains Mono è distribuito con licenza SIL Open Font License 1.1 (OFL).

Librerie principali, ognuna con la sua licenza:

| Libreria | A cosa serve | Licenza |
|---|---|---|
| React, React DOM | interfaccia | MIT |
| p5 | canvas e ciclo di disegno | LGPL-2.1 |
| three | lettura dei modelli 3D | MIT |
| Mediabunny | creazione dell'MP4 | MPL-2.0 |
| Motion | transizioni dell'interfaccia | MIT |
| Radix UI | cursori, menu, finestre | MIT |
| Tailwind CSS, tailwind-merge | stili | MIT |
| class-variance-authority | varianti dei componenti | Apache-2.0 |
| clsx | classi CSS | MIT |
| Lucide | icone | ISC |
| Vite, Vitest | sviluppo, build, test | MIT |
| TypeScript | controllo dei tipi | Apache-2.0 |
