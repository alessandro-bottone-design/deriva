// il contratto: tutto ciò che motore, sistemi e interfaccia si scambiano.
import type { Gl, Source, Target, Uniforms } from './gl'

export type FormatId = 'v' | 'h'
export type SystemId = 'crescita' | 'interferenza' | 'divisione' | 'flusso' | 'spirali' | 'erosione' | 'ripetizione' | 'moduli'

/** tutto ciò che l'utente può toccare. il resto lo ricava la ricetta dal seed. */
export interface ProjectState {
  seed: number // intero 0..2^31-1
  phrase: string // testo libero; vuoto = astratto puro
  chaos: number // 0..1
  format: FormatId
}

// ---- ricetta ----

export type FontId = 'anybody' | 'flex' | 'fraunces' | 'handjet'

export interface TypeStyle {
  font: FontId
  weight: number // 100..900
  /** larghezza css, solo per i font che ce l'hanno */
  stretch: 'ultra-condensed' | 'extra-condensed' | 'condensed' | 'semi-condensed' | 'normal' | 'semi-expanded' | 'expanded' | 'extra-expanded' | 'ultra-expanded'
  /** altri assi variabili, es. { ELSH: 8, ELGR: 2 } */
  axes: Record<string, number>
}

/** colori #rrggbb a tinta piatta */
export interface Palette {
  ground: string
  ink: string
  accent: string
}

export interface PixelStyle {
  /** lato della cella in px, riferito al 4k: 16 24 32 48 64 */
  cell: number
  /** quota di superficie che si rompe in pixel: 0..0.6 */
  amount: number
  /** celle piene, oppure retino ordinato dentro le celle */
  mode: 'celle' | 'retino'
}

/** dati puri: stesso seed, stessa ricetta */
export interface Recipe {
  seed: number
  system: SystemId
  scale: number // 0 = trama finissima, 1 = motivi enormi
  speed: number // 0.5..1.6
  margin: number // bordo di fondo piatto, in frazione del lato corto: 0 oppure 0.04..0.08
  pixel: PixelStyle
  type: TypeStyle
  palette: Palette
}

// ---- tempo ----

/** lo strappo: un evento raro e netto */
export interface Tear {
  /** quanti ce ne sono stati finora */
  count: number
  /** 1 nell'istante dello strappo, poi scende a 0 in meno di un secondo */
  amount: number
}

export interface Pointer {
  /** posizione 0..1, origine in basso a sinistra come v_uv */
  x: number
  y: number
  /** velocità in unità di lato al secondo, ammorbidita */
  vx: number
  vy: number
  /** 0 = assente, 1 = sul visual; sale e scende con dolcezza */
  force: number
}

/** ogni passo vale esattamente 1/60 s */
export const STEP = 1 / 60

export interface Frame {
  /** secondi reali dall'inizio della composizione */
  time: number
  /** tempo che scorre alla velocità della ricetta, un po' mosso dal caos. da usare per il movimento */
  flow: number
  chaos: number
  tear: Tear
  pointer: Pointer
}

// ---- lettere ----

/** le lettere come campo di distanze. glsl: LETTERS_GLSL in letters.ts */
export interface Letters {
  /** lista già pulita; vuota = forme astratte generate */
  setWords(words: string[]): void
  step(f: Frame): void
  /** da passare al programma insieme ai propri uniform */
  uniforms(): Uniforms
  /** falso quando il campo è fatto di forme astratte */
  readonly hasWords: boolean
  /** cresce di 1 a ogni parola nuova */
  readonly index: number
  /** passaggio dalla parola precedente a quella corrente: 0..1, poi resta 1 */
  readonly mix: number
  dispose(): void
}

// ---- sistemi ----

export interface SystemContext {
  /** libera da solo tutto ciò che crea: il sistema non deve preoccuparsene */
  gl: Gl
  recipe: Recipe
  letters: Letters
  format: FormatId
  /** larghezza / altezza */
  aspect: number
  /** generatore 0..1 già seminato per questa composizione */
  random: () => number
}

/**
 * step() avanza la simulazione, sempre una volta ogni 1/60 s.
 * draw() disegna il fotogramma corrente nella "lastra" e non cambia lo stato: può essere chiamato
 * con lastre di misura diversa (mai dare per scontato il 4k).
 *
 * canali della lastra: r = inchiostro 0..1, g = accento 0..1 (vince sull'inchiostro),
 * b = quanta rottura in pixel in più vuole qui il sistema 0..1, a = 1.
 * r e g sono coperture: 0 o 1, con i soli bordi sfumati di un pixel. niente toni intermedi.
 */
export interface System {
  step(f: Frame): void
  draw(plate: Target, f: Frame): void
  /** chiamato una volta, all'inizio di ogni strappo */
  tear?(count: number): void
  /** facoltativo: solo per risorse create fuori da ctx.gl */
  dispose?(): void
}

export interface SystemDef {
  id: SystemId
  /** tutti i programmi che create() può chiedere: si compilano in anticipo, così il primo "genera" non si blocca */
  shaders: readonly Source[]
  create(ctx: SystemContext): System
}

// ---- studio ----

export interface StudioStatus {
  system: SystemId
  paused: boolean
  /** null se non si sta registrando */
  recording: { seconds: number } | null
  /** vero mentre il file si chiude, dopo lo stop */
  saving: boolean
}

export interface Studio {
  setState(state: ProjectState): void
  setPaused(paused: boolean): void
  /** registra il visual in mp4 4k a 60 fps. si ferma da solo a MAX_SECONDS */
  startRecording(): Promise<void>
  /** chiude il file e lo scarica */
  stopRecording(): Promise<void>
  /** chiama subito cb con lo stato corrente, poi a ogni cambiamento. ritorna la funzione per smettere */
  onStatus(cb: (status: StudioStatus) => void): () => void
  onError(cb: (message: string) => void): () => void
  destroy(): void
}

export const MAX_SECONDS = 60

// src/engine/studio.ts    createStudio(host: HTMLElement, initial: ProjectState): Promise<Studio>
// src/engine/recipe.ts    makeRecipe(seed): Recipe · nextSeed(previous): number (mai lo stesso sistema due volte di fila)
// src/engine/tears.ts     createTears(seed): { step(chaos: number): Tear }  (una chiamata per passo)
// src/engine/palette.ts   makePalette(random): Palette
// src/engine/letters.ts   createLetters(gl: Gl, opts: { style: TypeStyle; aspect: number; seed: number }): Letters · LETTERS_GLSL
// src/engine/fonts.ts     loadFonts(): Promise<void> · canvasFont(style, px): Promise<string> (valore per ctx.font, font pronto)
// src/engine/words.ts     splitPhrase(phrase): string[]
// src/engine/finish.ts    createFinish(gl): { draw(plate, target: Target | null, recipe, f: Frame): void }
// src/engine/formats.ts   FORMATS: Record<FormatId, { w; h; label }>
// src/export/recorder.ts  createRecorder(canvas, fps): Promise<Recorder>
// src/systems/index.ts    SYSTEMS: Record<SystemId, SystemDef>
