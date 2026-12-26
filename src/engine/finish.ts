// finitura comune a tutti i sistemi: margine, zone rotte in pixel, tre colori piatti.
import type { Gl, Target } from './gl'
import type { Frame, Recipe } from './types'
import { createZone, type Zone } from './zone'

export interface Finish {
  /** target null = canvas. la lastra e il bersaglio devono avere la stessa misura */
  draw(plate: Target, target: Target | null, recipe: Recipe, f: Frame): void
}

// una texel per cella: la media della lastra sotto la cella (64 letture = 256 pixel)
const GRID = `
uniform sampler2D u_plate;
uniform vec2 u_origin;
uniform float u_cell;
out vec4 color;
void main() {
  vec2 corner = u_origin + floor(gl_FragCoord.xy) * u_cell;
  vec2 size = vec2(textureSize(u_plate, 0));
  vec4 sum = vec4(0.);
  for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++)
    sum += textureLod(u_plate, (corner + (vec2(x, y) + .5) * u_cell / 8.) / size, 0.);
  color = sum / 64.;
}`

const FINISH = `
uniform sampler2D u_plate, u_grid, u_zone;
uniform vec2 u_origin, u_block;
uniform float u_cell, u_dot, u_margin, u_share, u_tear;
uniform vec2 u_spots[2];
uniform bool u_retino, u_double;
uniform vec3 u_ground, u_ink, u_accent;
out vec4 color;

/** soglia ordinata 8x8, 0..1 estremi esclusi */
float bayer(ivec2 p) {
  int v = 0;
  for (int i = 0; i < 3; i++) {
    int x = (p.x >> i) & 1, y = (p.y >> i) & 1;
    v = (v << 2) | ((x ^ y) << 1) | y;
  }
  return (float(v) + .5) / 64.;
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 v = texelFetch(u_plate, ivec2(px), 0).rg;

  ivec2 cell = ivec2(floor((px - u_origin) / u_cell));
  ivec2 block = cell / ivec2(u_block);
  float rank = texelFetch(u_zone, block, 0).r;
  float wish = texelFetch(u_grid, cell, 0).b;

  if (rank < u_share + u_tear + wish) {
    vec2 cells = vec2(textureSize(u_grid, 0));
    if (u_retino) {
      // il punto del retino legge una media più larga della cella: i bordi diventano sfumature di punti
      ivec2 d = ivec2(floor((px - u_origin) / u_dot));
      vec2 c = (vec2(d) + .5) * u_dot / u_cell;
      vec2 sum = vec2(0.);
      for (int i = 0; i < 4; i++) sum += textureLod(u_grid, (c + vec2(i & 1, i >> 1) - .5) / cells, 0.).rg;
      // un po' di contrasto: pieni e vuoti restano tali, i punti vivono solo nel passaggio
      v = step(bayer(d), (sum / 4. - .5) * 1.4 + .5);
    } else {
      // nel cuore le celle raddoppiano: la lettura a metà strada tra quattro celle ne dà la media
      int side = u_double && rank < u_share * .4 ? 2 : 1;
      ivec2 c = cell / side;
      vec2 at = (vec2(c) + .5) * float(side);
      vec2 mean = textureLod(u_grid, at / cells, 0.).rg;
      // se anche le vicine sono a mezza copertura la trama è più fine della cella: diventa scacchiera.
      // altrimenti è il bordo di una forma, e va tagliato netto
      float away = 0.;
      for (int i = 0; i < 4; i++) {
        vec2 o = vec2(i & 1, i >> 1) * 2. - 1.;
        away = max(away, abs(textureLod(u_grid, (at + vec2(o.x + o.y, o.x - o.y) * .5 * float(side)) / cells, 0.).r - .5));
      }
      v = step(.5 + (bayer(c) - .5) * .5 * (1. - smoothstep(.15, .4, away)), mean);
    }
    // accento raro: due blocchi che vagano, e una parte di ciò che lo strappo ha appena rotto
    bool spot = block == ivec2(u_spots[0]) || block == ivec2(u_spots[1]);
    bool torn = rank > u_share && rank < u_share + u_tear * .3;
    if (spot || torn) v.g = max(v.g, v.r);
  }

  vec2 edge = min(px, u_size - px);
  v *= step(u_margin, min(edge.x, edge.y));
  color = vec4(mix(mix(u_ground, u_ink, v.r), u_accent, v.g), 1.);
}`

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)

export function createFinish(gl: Gl): Finish {
  const gridProgram = gl.program(GRID)
  const program = gl.program(FINISH)

  let scope: Gl | null = null
  let owner: Recipe | null = null
  let key = ''
  let zone!: Zone
  let grid!: Target
  let ranks!: Target
  gl.onDispose(() => scope?.dispose())

  /** griglia e zona dipendono da ricetta e proporzioni, non dalla misura della lastra */
  function prepare(recipe: Recipe, cols: number, rows: number, unit: number): void {
    const next = `${cols}x${rows}`
    if (owner === recipe && key === next) return
    owner = recipe
    key = next
    scope?.dispose()
    scope = gl.scope()
    zone = createZone(recipe, cols, rows, unit)
    grid = scope.target(cols, rows)
    ranks = scope.target(zone.cols, zone.rows, { bits: 32, channels: 1, filter: 'nearest' })
  }

  return {
    draw(plate, target, recipe, f) {
      const { width: w, height: h } = plate
      const short = Math.min(w, h)
      const cell = Math.max(2, Math.round((recipe.pixel.cell * short) / 2160))
      const margin = Math.round((recipe.margin * short) / (cell / 2)) * (cell / 2)
      // celle centrate: se non entrano in numero intero, i pezzi avanzati sono uguali ai due lati
      const fit = (side: number) => {
        const inner = side - margin * 2
        const rest = inner % cell
        const extra = rest ? 1 : 0
        return { count: Math.floor(inner / cell) + extra * 2, origin: margin + Math.floor(rest / 2) - extra * cell }
      }
      const x = fit(w)
      const y = fit(h)
      prepare(recipe, x.count, y.count, short / cell)

      zone.update(f.flow)
      const g = gl.raw
      g.activeTexture(g.TEXTURE0)
      g.bindTexture(g.TEXTURE_2D, ranks.texture)
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, zone.cols, zone.rows, g.RED, g.FLOAT, zone.rank)

      const place = { u_plate: plate, u_origin: [x.origin, y.origin], u_cell: cell }
      gl.pass(gridProgram, grid, place)
      gl.pass(program, target, {
        ...place,
        u_grid: grid,
        u_zone: ranks,
        u_block: zone.block,
        // sotto gli 8 px (al 4k) il retino si impasta in un grigio
        u_dot: cell / Math.max(1, Math.min(4, Math.floor(recipe.pixel.cell / 8))),
        u_margin: margin,
        u_share: recipe.pixel.amount * (1 + 0.4 * f.chaos),
        u_tear: f.tear.amount * 0.35,
        u_spots: zone.spots,
        u_double: zone.double,
        u_retino: recipe.pixel.mode === 'retino',
        u_ground: rgb(recipe.palette.ground),
        u_ink: rgb(recipe.palette.ink),
        u_accent: rgb(recipe.palette.accent),
      })
    },
  }
}
