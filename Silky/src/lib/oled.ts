/**
 * Conversión de imágenes y texto al formato de la SSD1306 (128 × 64, 1 bit).
 *
 * Formato = Adafruit_GFX::drawBitmap (lo que espera SilkyOled en el firmware):
 *   fila por fila, 16 bytes por fila, bit 7 (MSB) = píxel de la izquierda.
 */

export const OLED_W = 128
export const OLED_H = 64
export const OLED_BYTES = (OLED_W * OLED_H) / 8

export type Fit = 'contain' | 'cover' | 'stretch'
export type Dither = 'none' | 'floyd' | 'bayer'

export interface ConvertOptions {
  fit: Fit
  /** 0–255: los píxeles más claros que el umbral se encienden. */
  threshold: number
  dither: Dither
  invert: boolean
}

export const DEFAULT_CONVERT: ConvertOptions = {
  fit: 'contain',
  threshold: 110,
  dither: 'none',
  invert: false,
}

function makeCanvas(w = OLED_W, h = OLED_H) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const ctx = cv.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D no disponible')
  return { cv, ctx }
}

/** Empaqueta una matriz de luminancia (0–255) en 1024 bytes. */
function pack(on: (i: number) => boolean): Uint8Array {
  const out = new Uint8Array(OLED_BYTES)
  for (let y = 0; y < OLED_H; y++) {
    for (let x = 0; x < OLED_W; x++) {
      if (on(y * OLED_W + x)) out[y * 16 + (x >> 3)]! |= 0x80 >> (x & 7)
    }
  }
  return out
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/** Pasa el contenido de un canvas de 128×64 a 1 bit. */
export function canvasToBitmap(
  ctx: CanvasRenderingContext2D,
  opts: Pick<ConvertOptions, 'threshold' | 'dither' | 'invert'>,
): Uint8Array {
  const { data } = ctx.getImageData(0, 0, OLED_W, OLED_H)
  const lum = new Float32Array(OLED_W * OLED_H)
  for (let i = 0; i < lum.length; i++) {
    const r = data[i * 4]!
    const g = data[i * 4 + 1]!
    const b = data[i * 4 + 2]!
    const a = data[i * 4 + 3]! / 255
    // Lo transparente cuenta como negro (pantalla apagada).
    let v = (0.299 * r + 0.587 * g + 0.114 * b) * a
    if (opts.invert) v = 255 - v
    lum[i] = v
  }

  const t = opts.threshold
  if (opts.dither === 'floyd') {
    const on = new Uint8Array(lum.length)
    for (let y = 0; y < OLED_H; y++) {
      for (let x = 0; x < OLED_W; x++) {
        const i = y * OLED_W + x
        const old = lum[i]!
        const lit = old >= t
        on[i] = lit ? 1 : 0
        const err = old - (lit ? 255 : 0)
        if (x + 1 < OLED_W) lum[i + 1]! += (err * 7) / 16
        if (y + 1 < OLED_H) {
          if (x > 0) lum[i + OLED_W - 1]! += (err * 3) / 16
          lum[i + OLED_W]! += (err * 5) / 16
          if (x + 1 < OLED_W) lum[i + OLED_W + 1]! += err / 16
        }
      }
    }
    return pack((i) => on[i] === 1)
  }

  if (opts.dither === 'bayer') {
    return pack((i) => {
      const x = i % OLED_W
      const y = (i / OLED_W) | 0
      // Desplaza el umbral alrededor del valor elegido.
      const bias = ((BAYER4[(y & 3) * 4 + (x & 3)]! + 0.5) / 16 - 0.5) * 255
      return lum[i]! >= t + bias
    })
  }

  return pack((i) => lum[i]! >= t)
}

/** Convierte una imagen (ya cargada) a mapa de bits. */
export function imageToBitmap(img: HTMLImageElement, opts: ConvertOptions) {
  const { ctx } = makeCanvas()
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, OLED_W, OLED_H)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  let dw = OLED_W
  let dh = OLED_H
  if (opts.fit !== 'stretch' && iw > 0 && ih > 0) {
    const scale =
      opts.fit === 'contain' ? Math.min(OLED_W / iw, OLED_H / ih) : Math.max(OLED_W / iw, OLED_H / ih)
    dw = iw * scale
    dh = ih * scale
  }
  ctx.drawImage(img, (OLED_W - dw) / 2, (OLED_H - dh) / 2, dw, dh)
  return canvasToBitmap(ctx, opts)
}

/** Dibuja texto centrado, con salto de línea y el tamaño más grande que quepa. */
export function textToBitmap(text: string): Uint8Array {
  const { ctx } = makeCanvas()
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, OLED_W, OLED_H)
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const clean = String(text ?? '').trim() || ' '
  const family = '"Pixelify Sans", "Trebuchet MS", Arial, sans-serif'
  const pad = 4

  const wrap = (size: number): string[] => {
    ctx.font = `600 ${size}px ${family}`
    const lines: string[] = []
    for (const para of clean.split(/\n/)) {
      let line = ''
      for (const word of para.split(/\s+/)) {
        const probe = line ? `${line} ${word}` : word
        if (ctx.measureText(probe).width <= OLED_W - pad * 2 || !line) line = probe
        else {
          lines.push(line)
          line = word
        }
      }
      lines.push(line)
    }
    return lines
  }

  let size = 40
  let lines: string[] = []
  while (true) {
    lines = wrap(size)
    if (size <= 8) break
    const lh = size * 1.1
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width))
    if (lines.length * lh <= OLED_H - pad && widest <= OLED_W - pad * 2) break
    size -= 2
  }
  const lh = size * 1.1
  const top = OLED_H / 2 - ((lines.length - 1) * lh) / 2
  lines.forEach((line, i) => ctx.fillText(line, OLED_W / 2, top + i * lh))
  return canvasToBitmap(ctx, { threshold: 128, dither: 'none', invert: false })
}

/** Cuenta los píxeles encendidos. */
export function litPixels(bitmap: Uint8Array): number {
  let n = 0
  for (const byte of bitmap) {
    let b = byte
    while (b) {
      n += b & 1
      b >>= 1
    }
  }
  return n
}

/** Pinta un mapa de bits en un canvas (para vistas previas). */
export function paintBitmap(canvas: HTMLCanvasElement, bitmap: Uint8Array, color = '#e9f3ff') {
  canvas.width = OLED_W
  canvas.height = OLED_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, OLED_W, OLED_H)
  ctx.fillStyle = color
  for (let y = 0; y < OLED_H; y++) {
    for (let x = 0; x < OLED_W; x++) {
      if (bitmap[y * 16 + (x >> 3)]! & (0x80 >> (x & 7))) ctx.fillRect(x, y, 1, 1)
    }
  }
}

/** Mapa de bits → data URL PNG (para <img> y para la cara del robot dibujado). */
export function bitmapToDataUrl(bitmap: Uint8Array): string {
  const { cv } = makeCanvas()
  paintBitmap(cv, bitmap)
  return cv.toDataURL('image/png')
}

export function bitmapToHex(bitmap: Uint8Array): string {
  let hex = ''
  for (const b of bitmap) hex += b.toString(16).padStart(2, '0')
  return hex
}

export function hexToBitmap(hex: string): Uint8Array {
  const out = new Uint8Array(OLED_BYTES)
  for (let i = 0; i < OLED_BYTES; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16) || 0
  return out
}

/** Carga un archivo o URL como HTMLImageElement. */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('No se pudo leer la imagen'))
    img.src = src
  })
}
