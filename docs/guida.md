# Guida

I nomi scritti in **grassetto** sono quelli che leggi sullo schermo.

## La schermata

- A sinistra: i quattro pezzi, **esporta** e **preset**.
- Al centro: il formato, l'anteprima e la barra del tempo.
- A destra: **palette**, **soggetto**, **pezzo**, **movimento e griglia**. La colonna scorre.
- In alto: lo stato (per esempio **pronto**, **esporto…**, **errore: …**) e il pulsante **aiuto**.

Sugli schermi stretti (meno di 1024 pixel) le colonne si impilano.

## Primi passi

1. Scegli un pezzo, con un clic o con i tasti da `1` a `4`.
2. Scegli formato e palette.
3. Scegli il soggetto.
4. Regola.
5. Premi **mp4 di questo pezzo** oppure **png fotogramma**.

## Formato e barra del tempo

Il formato si sceglie sopra l'anteprima: **16:9**, **9:16** o **4:5**. Accanto leggi le dimensioni in pixel e i fps dell'export. L'anteprima è la stessa immagine che esporti, ridotta.

Sotto l'anteprima:

- il pulsante mette in pausa o riproduce;
- trascinando sul righello scegli un momento del loop, e l'anteprima va in pausa;
- a destra leggi il secondo attuale e la durata.

Se nel sistema hai attivato la riduzione del movimento, il tool parte in pausa.

## Palette

La palette vale per tutti i pezzi.

| Nome | Colori |
|---|---|
| grigi (iniziale) | chiaro su quasi nero, con due grigi |
| carta e inchiostro | scuro su grigio chiaro, con due grigi |
| pervinca e prugna | due colori |
| arancio e prugna | due colori |
| crema e rosa | due colori |
| neon su nero | ciano, verde e bianco su nero |

Nelle palette a due colori le parti in tono medio o chiaro diventano del colore dell'inchiostro.

## Soggetto

Ogni pezzo conserva la sua scelta.

| Scelta | Cosa succede |
|---|---|
| **nessuno** | il pezzo disegna solo il suo motivo |
| **forma** | un solido generato dal codice che gira |
| **parole** | le tue parole, una alla volta |
| **file** | la tua immagine, il tuo video o il tuo modello 3D |

All'inizio moiré usa **nessuno**, gli altri pezzi usano **forma**.

### Forma

**sequenza** fa passare tre solidi che si trasformano l'uno nell'altro. **toro**, **sfere**, **telaio**, **onda**, **ottaedro** e **cubo** restano fissi.

### Parole

Scrivi **una per riga**. Il testo vale per tutti i pezzi.

- Il tool scrive in minuscolo.
- Toglie emoji e simboli che il font non ha (restano lettere latine, greche, cirilliche e la punteggiatura comune).
- Limiti: 2000 caratteri, 64 righe, 48 caratteri per riga.
- In un loop passano tutte le righe, ciascuna per lo stesso tempo. Con molte righe conviene allungare la durata.
- Una frase va a capo da sola.
- Con il campo vuoto compare `ascii`.

Parole brevi e **pixel** piccolo si leggono meglio, soprattutto in fasce.

### File

Trascina un file in un punto qualsiasi della pagina, oppure premi **scegli file**. Diventa il soggetto del pezzo aperto. Per usarlo in un altro pezzo scegli **file** anche lì. **togli** elimina il file. Senza file, la scelta **file** mostra la forma.

Il file viene letto nel browser e non viene caricato su internet. Non finisce nel preset: se ricarichi la pagina devi sceglierlo di nuovo.

**Immagini**

- Il tool adatta l'immagine senza deformarla e ne aumenta il contrasto.
- Le zone trasparenti restano vuote.
- Se l'immagine è opaca e ha il fondo a tinta unita, il tool toglie il fondo. Un fondo sfumato o una foto a tutto campo restano interi.
- Un logo di un solo colore diventa una sagoma piena.

I soggetti netti, su fondo trasparente o uniforme, funzionano meglio.

**Video**

- Il video intero occupa un loop: il tool lo accelera o lo rallenta per farlo stare nella **durata**. Per la velocità originale imposta la stessa durata (tra 2 e 30 s).
- Con **cicli per loop** a 2 il video passa due volte.
- L'audio viene ignorato.
- Se il browser non lo legge, convertilo in MP4.

**Modelli 3D** (`.obj`, `.glb`, `.gltf`)

- Il modello viene centrato, ridimensionato e fa un giro per loop.
- Conta solo la forma: colori e texture vengono ignorati.
- Limite: 600.000 triangoli.
- Il file deve contenere tutta la geometria. La compressione non è supportata.

Da Blender esporta in glTF Binary (`.glb`) senza compressione.

## Pezzo: i parametri

La sezione **pezzo** cambia con il pezzo scelto. **ripristina** riporta il pezzo ai valori iniziali, compresi pixel, durata, cicli, seed e soggetto.

### 01 moiré

| Parametro | Valori | Iniziale | Effetto |
|---|---|---|---|
| **composizione** | **misto**, **anelli**, **scacchi**, **righe**, **blocchi**, **triangoli**, **archi**, **flusso** | misto | un motivo diverso per zona, o lo stesso ovunque |
| **zone** | 2, 3, 4 | 3 | in quante parti si divide il foglio |
| **scala** | da 0.5 a 2 | 1 | grandezza dei motivi |
| **deformazione** | da 0 a 1 | 0.55 | quanto si piegano le trame |
| **strappo** | da 0 a 1 | 0.4 | righe spostate di lato |
| **innesto del soggetto** | **intarsio**, **ritaglio** | intarsio | il soggetto sopra il motivo, oppure il motivo solo dentro il soggetto |
| **tono medio** | acceso, spento | spento | una zona in grigio. Si vede solo in grigi, carta e neon |

### 02 glifi

| Parametro | Valori | Iniziale | Effetto |
|---|---|---|---|
| **densità** | da 0.2 a 1 | 0.75 | quante tessere riempiono il soggetto |
| **spessore bordo** | da 0 a 3 | 1.25 | bordo frastagliato. A 0 spento |
| **colore bordo** | **medio**, **chiaro**, **inchiostro** | medio | colore del bordo |
| **cambi per giro** | da 1 a 48 | 16 | quante volte cambiano le tessere in un loop |
| **tessere sullo sfondo** | da 0 a 1 | 0.15 | segni sparsi attorno al soggetto |
| **negativo** | acceso, spento | spento | inverte chiari e scuri |

Con le parole le tessere restano piene, per non rompere le aste delle lettere.

### 03 fasce

| Parametro | Valori | Iniziale | Effetto |
|---|---|---|---|
| **altezza barre** | da 8 a 48 | 16 | altezza delle righe. Con le parole si ferma a 20 |
| **densità** | da 0 a 1 | 0.55 | quanto è piena la massa |
| **strappo** | da 0 a 1 | 0.5 | quanto le righe scivolano di lato |
| **direzione** | **destra**, **sinistra**, **alternata** | destra | verso dello strappo |
| **interferenza** | da 0 a 1 | 0.7 | righe verticali sottili che disegnano anelli |
| **colature** | da 0 a 1 | 0.6 | blocchi che scendono sotto la massa. A 0 spente |

### 04 mosaico

| Parametro | Valori | Iniziale | Effetto |
|---|---|---|---|
| **modo** | **retino**, **griglia** | retino | tessere ornamentali o quadratini regolari |
| **tessere grandi** | da 0 a 1 | 0.5 | quante tessere di misura maggiore. Solo in **retino** |
| **cambi per giro** | da 1 a 48 | 12 | quante volte cambiano le tessere in un loop |
| **sfondo** | da 0 a 1 | 0.4 | quanto è visibile il fondo |
| **blocchi mobili** | da 0 a 1 | 0.45 | blocchi che scorrono. Solo in **griglia** |
| **negativo** | acceso, spento | spento | inverte chiari e scuri |

## Movimento e griglia

Ogni pezzo conserva i suoi valori.

| Comando | Valori | Cosa fa |
|---|---|---|
| **movimento** | da 0 (**a scatti**) a 1 (**fluido**) | a 0 l'animazione avanza per passi sulla griglia. Iniziale 0.5 |
| **pixel** | 8, 16, 24, 32 | grandezza del modulo grafico. Numeri alti danno forme più grosse |
| **durata** | da 2 a 30 s | lunghezza del loop e del video. Iniziale 8 |
| **cicli per loop** | 1, 2, 3, 4 | quante volte l'animazione si ripete nella durata |
| **seed** | da 0 a 99999 | il numero che decide le scelte casuali. Stesso seed, stesso risultato. Iniziale 7 |
| **variazione** | pulsante | sorteggia un nuovo seed |

Il **seed** si conferma con Invio o uscendo dal campo.

## Esporta

| Comando | Risultato |
|---|---|
| **fotogrammi al secondo** | 30 o 60, per gli MP4 |
| **mp4 di questo pezzo** | un video del pezzo aperto, nel formato scelto |
| **tutti i 12 video** | quattro pezzi per tre formati |
| **scala del png** | 1x, 2x o 4x |
| **png fotogramma** | l'immagine del momento che vedi |
| **serie di 6 varianti** | sei PNG dello stesso momento, con seed consecutivi a partire da quello attuale |

- I video sono MP4 H.264, senza audio, lunghi quanto la **durata**. Partono dall'inizio del loop.
- I PNG ingranditi restano netti. A 4x il formato 4:5 misura 4320 × 5400, il 16:9 misura 7680 × 4320.
- I nomi seguono questo schema: `01-moire-1920x1080.mp4`, `02-glifi-1080x1920-2x.png`, `03-fasce-1080x1350-1x-seed7.png`.
- Per più file Chrome ed Edge chiedono una cartella, e i file con lo stesso nome vengono sovrascritti. Dove la scelta della cartella non esiste, i file si scaricano uno per volta e il browser può chiedere il permesso per i download multipli.
- Ogni video usa le regolazioni del suo pezzo, con palette, parole, file e fps attuali.
- Durante video e serie i comandi sono bloccati. **annulla** ferma il lavoro; i file già salvati restano.

## Preset

- **salva** scarica un file `preset-….json` con formato, palette, parole, fps, pezzo aperto e regolazioni dei quattro pezzi.
- **carica** lo riapre. Il file deve pesare meno di 1 MB. I preset della versione 2 non si aprono.

Il browser ricorda da solo le ultime impostazioni. La versione online e quella sul tuo computer hanno memorie separate: per passare dall'una all'altra usa un preset.

## Scorciatoie da tastiera

| Tasto | Azione |
|---|---|
| `spazio` | pausa o riproduci |
| `r` | variazione |
| `s` | salva il png |
| `1` – `4` | cambia pezzo |

Le scorciatoie si fermano mentre scrivi in un campo, usi un menu, hai aperta la finestra **aiuto** o stai esportando. Se hai appena cliccato un pulsante, `spazio` preme di nuovo quel pulsante.

## Problemi comuni

| Cosa succede | Cosa fare |
|---|---|
| Pagina vuota dopo il doppio clic su `index.html` | usa `avvia.command`, `npm run dev` o la versione online |
| `avvia.command` scrive che serve node.js | installalo da https://nodejs.org e riprova |
| `avvia.command` scrive che la porta è occupata | un altro programma usa la porta 8137: chiudilo |
| Il Mac non lascia aprire `avvia.command` | autorizzalo da Impostazioni di Sistema, Privacy e sicurezza. Se mancano i permessi, scrivi `chmod +x avvia.command` nel Terminale, dentro la cartella del progetto |
| **errore: questo browser non ha webcodecs: apri il tool in chrome** | usa Chrome o Edge |
| **errore: formato non supportato** | usa un'immagine, un video, `.obj`, `.glb` o `.gltf` |
| **errore: immagine non leggibile** | salvala di nuovo in PNG o JPEG |
| **errore: video non leggibile** | convertilo in MP4 |
| **errore: il modello non ha facce** | esporta un modello con superfici, non solo punti o linee |
| **errore: il modello usa file esterni** | esporta un unico `.glb` |
| **errore: modello non leggibile** | esporta un `.glb` senza compressione |
| **errore: modello troppo pesante** | riduci le facce (in Blender: modificatore Decimate) |
| **errore: preset non valido** | il file non è un preset di questa versione o pesa più di 1 MB |
| Nel video i bordi tra due colori sono un po' morbidi | l'MP4 salva il colore a risoluzione ridotta. Per un fermo immagine netto usa il PNG |
| L'anteprima va a scatti | aumenta **pixel** |
