// trame ornamentali per il mosaico, ordinate per copertura.
import { coverage, rule, tile, type Tile } from './gm-bits'

/** quarto 4x4 disegnato a mano, specchiato nei quattro angoli */
function mirror(art: string): Tile {
  const q = art.split(' ')
  return rule((x, y) => q[y < 4 ? y : 7 - y][x < 4 ? x : 7 - x] === '#')
}
/** motivo 4x4 ripetuto */
function repeat(art: string): Tile {
  const q = art.split(' ')
  return rule((x, y) => q[y & 3][x & 3] === '#')
}

const ALL: Tile[] = [
  mirror('.... .... .... ...#'), // punto centrale
  repeat('#... .... .... ....'),
  mirror('#... .... .... ....'),
  mirror('.... .... ...# ..##'),
  mirror('.... .#.. .... ....'),
  repeat('#... .... ..#. ....'),
  mirror('...# ...# .... ##..'),
  mirror('#... .#.. .... ...#'),
  mirror('.... ...# ...# .###'), // croce
  mirror('#... .#.. ..#. ...#'), // diagonali
  mirror('...# ..#. .#.. #...'), // rombo
  mirror('#### #... #... #...'), // cornice
  repeat('#... ..#. #... ..#.'),
  mirror('##.. ##.. .... ...#'),
  mirror('.... .### .#.. .#..'), // quadrato
  repeat('.#.. ###. .#.. ....'),
  mirror('#..# .... .... #..#'),
  mirror('...# ..## .##. ##..'),
  mirror('#.#. .... #... ...#'),
  mirror('##.. #.#. .#.# ..##'),
  repeat('#.#. .... .#.# ....'),
  mirror('#### #... #.## #.#.'), // cornici concentriche
  mirror('..## .#.# #.#. ##..'),
  repeat('##.. ##.. .... ....'),
  mirror('#..# .##. .##. #..#'),
  repeat('#.#. .#.. #.#. ...#'),
  repeat('#.#. .#.# #.#. .#.#'), // scacchiera
  repeat('##.. ##.. ..## ..##'),
  mirror('.### #.## ##.# ###.'),
  mirror('#### ##.. #.#. #..#'),
  repeat('###. #.#. ###. ....'),
  mirror('#### #### ##.. ##..'),
  repeat('.### #.## ##.# ###.'),
  mirror('#### #..# #..# ####'),
  repeat('#### #.#. #### #.#.'),
  mirror('#### ###. ##.. #...'), // stella in negativo
  repeat('.### #### ##.# ####'),
  mirror('#### #### #### ###.'),
  mirror('.### #### #### ####'),
  tile('######## ######## ######## ###..### ###..### ######## ######## ########'),
  rule(() => true),
]

export const LEVELS = 11

/** per ogni livello di tono, le trame con copertura vicina a quella voluta */
export const BY_LEVEL: Tile[][] = Array.from({ length: LEVELS }, (_, l) => {
  if (l === 0) return [rule(() => false)]
  if (l === LEVELS - 1) return [rule(() => true)]
  const want = l / (LEVELS - 1)
  return [...ALL].sort((a, b) => Math.abs(coverage(a) - want) - Math.abs(coverage(b) - want)).slice(0, 5)
})
