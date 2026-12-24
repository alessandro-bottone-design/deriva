// piccoli aiuti condivisi da moiré e fasce.

/** dilata una maschera binaria di `k` celle (quadrato). */
export function dilate(mask: Uint8Array, cols: number, rows: number, k: number): Uint8Array {
  const tmp = new Uint8Array(mask.length)
  const out = new Uint8Array(mask.length)
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (!mask[y * cols + x]) continue
      for (let i = Math.max(0, x - k); i <= Math.min(cols - 1, x + k); i++) tmp[y * cols + i] = 1
    }
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (!tmp[y * cols + x]) continue
      for (let j = Math.max(0, y - k); j <= Math.min(rows - 1, y + k); j++) out[j * cols + x] = 1
    }
  return out
}

/** con il movimento a scatti gli spostamenti cadono su una griglia di due punti */
export const snapper = (motion: number) => (v: number): number =>
  motion < 0.5 ? Math.round(v / 2) * 2 : v
