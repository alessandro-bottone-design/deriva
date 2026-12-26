# Guida

Non serve saper programmare. Apri [il sito](https://alessandro-bottone-design.github.io/ascii-motion/) con Chrome o Edge, premi **genera** finché trovi una composizione che ti piace, premi **rec**.

![L'interfaccia di deriva](immagini/interfaccia.png)

## I controlli

### Frase

Scrivi una parola o una frase, fino a 240 caratteri. Se svuoti il campo il visual diventa solo astratto.

### Caos

Trascina il cursore, oppure usa le frecce quando è selezionato. Il visual cambia comportamento senza ripartire da capo.

- **A sinistra** il movimento è regolare e le parole si leggono meglio.
- **A destra** tutto accelera, si deforma e diventa instabile.

Ogni tanto arriva uno **strappo**: uno scossone di meno di un secondo che taglia o sposta la composizione. Con il caos al minimo capita in media ogni 30 secondi, al massimo ogni 5.

### Verticale e orizzontale

Scegli prima il formato, poi cerca la composizione: quando lo cambi, il visual riparte e si impagina di nuovo. Durante la registrazione il formato è bloccato.

### Genera

Il pulsante grande, o il tasto `G`. Cambia tutto insieme: sistema, colori, font, scala, velocità. La frase, il caos e il formato restano i tuoi.

Non esiste un "torna indietro". Se una composizione ti piace, registrala prima di premere di nuovo. Quando chiudi la pagina l'ultima composizione resta salvata nel browser e la ritrovi alla visita seguente; il movimento riparte dall'inizio.

### Rec

Il pulsante, o il tasto `R`. Premi una volta per iniziare e una per finire. A 60 secondi si ferma da solo. Il video arriva nella cartella dei download con un nome come `deriva-flusso-6807385-2160x3840.mp4`: sistema, seed, misure.

### Pausa

La barra spaziatrice ferma il movimento e lo riprende. Se il tuo sistema operativo è impostato per ridurre le animazioni, deriva parte in pausa.

## Come si comportano le parole

- Entra **una parola alla volta**, poi si scioglie nella seguente. Finita la frase si ricomincia.
- Una parola resta in scena più o meno dai 5 ai 15 secondi: dipende dalla velocità della composizione, e con più caos il cambio è più rapido.
- Tutto diventa **minuscolo**. La punteggiatura ai bordi delle parole sparisce, tranne segni come `!` e `?`.
- Le parole di una o due lettere si uniscono alla seguente: "è design" entra insieme.
- Valgono le prime 40 parole. Una parola più lunga di 28 lettere viene tagliata.
- Le emoji e gli alfabeti non latini vengono ignorati.
- Se la frase è una parola sola, si alterna con se stessa in versioni diverse.

Le lettere fanno parte del sistema: la corrente le aggira, le colonne le fanno crollare. In alcuni momenti non si leggono, ed è previsto. Se la leggibilità conta, usa parole corte e tieni il caos nella prima metà del cursore.

La parola nuova entra quando smetti di scrivere, non a ogni lettera.

## Il mouse

Muovi il mouse sul visual: ogni sistema reagisce a modo suo e poi guarisce lentamente. Le reazioni finiscono nel video, il cursore no: puoi registrare un gesto.

## Registrare bene

**Quanto registrare.** Per un post bastano 10-20 secondi. Per vedere passare tutta una frase conta circa 10 secondi a parola. Il movimento è continuo e non si chiude su se stesso: se ti serve un loop, monta una dissolvenza tra fine e inizio, oppure nascondi il taglio dentro uno strappo.

**Cosa puoi fare durante il rec.** Puoi muovere il caos, cambiare la frase, usare il mouse. Puoi anche premere genera: nel video si vede uno stacco netto. Se metti in pausa, la pausa non viene registrata.

**Quanto pesa.** Da 1 a 13 MB al secondo.

| Durata | Trame grandi e piatte | Trame molto fini |
|---|---|---|
| 15 secondi | circa 15 MB | circa 200 MB |
| 30 secondi | circa 30 MB | circa 400 MB |
| 60 secondi | circa 60 MB | circa 800 MB |

**Se il computer è lento.** L'anteprima può rallentare durante il rec, il video no: ogni fotogramma viene disegnato e salvato, e il file finale scorre a 60 fps. Tieni però la scheda del browser in primo piano, altrimenti la registrazione resta ferma finché non torni.

### Formati per i social

| Dove | Formato |
|---|---|
| Reel, storie, TikTok, Shorts | verticale (9:16) |
| YouTube, presentazioni, schermi | orizzontale (16:9) |
| Post 4:5 o quadrato | verticale, poi ritaglia nel programma di montaggio |

I social riducono la risoluzione e ricomprimono il file. Le trame finissime e i puntini soffrono di più, le forme grandi restano nitide. Se il caricamento è lento o il file è troppo pesante, esportalo a 1080 × 1920 da un programma di montaggio.

Il video non ha audio: aggiungi la musica nel montaggio o nell'app del social.

## Sul telefono

<img src="immagini/telefono.png" alt="deriva sullo schermo di un telefono: visual in alto, controlli in basso" width="260">

Il visual sta in alto, i controlli in basso. Trascina un dito sul visual per disturbarlo. L'anteprima è a metà risoluzione, per non affaticare il telefono. Il comando di pausa sta solo sulla tastiera, quindi qui manca.

Usa il telefono per esplorare. Per registrare passa al computer: il 4K a 60 fps richiede un encoder che molti telefoni non mettono a disposizione del browser.

## Problemi comuni

| Cosa succede | Cosa fare |
|---|---|
| "per il rec serve chrome o edge" | Il browser non sa creare il video. Apri il sito con Chrome o Edge. |
| "questo computer non registra in 4k" | La scheda grafica non accetta video 4K. Aggiorna il browser o prova un altro computer. |
| "spazio su disco finito" | Libera spazio e registra di nuovo: il video passa dal disco prima di arrivare nei download. |
| "questa composizione non parte" | Premi genera. |
| "la scheda grafica si è fermata" | Il video viene salvato fino a quel punto. Se il visual non riparte da solo, ricarica la pagina. |
| Il visual va a scatti | Chiudi le altre schede e i programmi pesanti. Dopo due secondi lenti l'anteprima scende da sola a metà risoluzione; il video resta in 4K. |
| I tasti `G`, `R` e `Spazio` non rispondono | Stai ancora scrivendo nel campo della frase. Premi `Esc`. |
| Il visual è fermo | È in pausa. Premi `Spazio`, o tocca la scritta "in pausa". |
| Hai chiuso la pagina durante il rec | Il video è perso. Il browser chiede conferma proprio per questo. |

### Ritrovare una composizione

Il nome del video contiene il seed. Per rivedere quella composizione apri la console del browser (`F12`, scheda Console), incolla questa riga con il tuo numero e premi Invio:

```js
localStorage.setItem('deriva-1', JSON.stringify({ ...JSON.parse(localStorage.getItem('deriva-1')), seed: 6807385 })); location.reload()
```

Tornano sistema, colori e font. Il movimento non è identico fotogramma per fotogramma, perché dipende anche da caos, mouse e frase.
