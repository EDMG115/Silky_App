/**
 * Genera src/lib/firmware-faces.ts a partir de face-bitmaps.h del firmware.
 *
 *   node scripts/extract-faces.mjs [ruta/a/face-bitmaps.h]
 *
 * Replica cómo arma el firmware las animaciones: cada cara de FACE_LIST usa
 * epd_bitmap_<cara>, _1 … _5 y se corta en el primer cuadro que falte
 * (countFrames en sesame-firmware-main.ino).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const src = process.argv[2] ?? here('../../code/sesame-firmware-main/face-bitmaps.h')
const out = here('../src/lib/firmware-faces.ts')
const text = readFileSync(src, 'utf8')

const list = text.match(/#define FACE_LIST([\s\S]*?)\n\s*\n/)
if (!list) throw new Error('No se encontró FACE_LIST')
const names = [...list[1].matchAll(/X\((\w+)\)/g)].map((m) => m[1])

const bitmaps = new Map()
for (const m of text.matchAll(/epd_bitmap_(\w+)\s*\[\]\s*PROGMEM\s*=\s*\{([^}]*)\}/g)) {
  const bytes = [...m[2].matchAll(/0x([0-9a-fA-F]{2})/g)].map((b) => b[1].toLowerCase())
  if (bytes.length !== 1024) throw new Error(`${m[1]}: ${bytes.length} bytes`)
  bitmaps.set(m[1], bytes.join(''))
}

const faces = {}
for (const name of names) {
  const frames = []
  for (let i = 0; i < 6; i++) {
    const hex = bitmaps.get(i === 0 ? name : `${name}_${i}`)
    if (!hex) break
    frames.push(hex)
  }
  if (frames.length) faces[name] = frames
}

const body = Object.entries(faces)
  .map(([n, f]) => `  ${n}: [\n${f.map((h) => `    '${h}',`).join('\n')}\n  ],`)
  .join('\n')

writeFileSync(
  out,
  `/* eslint-disable */
// Generado por scripts/extract-faces.mjs a partir de face-bitmaps.h del firmware.
// No editar a mano: vuelve a correr el script si cambia el firmware.
//
// Cada cara es una lista de cuadros de 1024 bytes en hexadecimal (formato
// Adafruit_GFX::drawBitmap, 128 × 64). Las caras de FACE_LIST sin mapa de bits
// en el firmware (${names.filter((n) => !faces[n]).join(', ')}) no aparecen.

export const FIRMWARE_FACE_FRAMES: Record<string, string[]> = {
${body}
}
`,
)
console.log(`${Object.keys(faces).length} caras -> ${out}`)
