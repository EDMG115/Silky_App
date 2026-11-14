import { reactive } from 'vue'
import type { FaceName } from '@/lib/pixel-art'
import { OLED_BYTES, bitmapToDataUrl, bitmapToHex, hexToBitmap } from '@/lib/oled'

/**
 * Caras que ya trae el firmware (face-bitmaps.h). `id` es el nombre que entiende
 * el robot; `preview` es el dibujo más parecido de pixel-art.ts para la app.
 */
export const ROBOT_FACES: Array<{ id: string; label: string; preview: FaceName }> = [
  { id: 'happy', label: 'feliz', preview: 'feliz' },
  { id: 'sad', label: 'triste', preview: 'triste' },
  { id: 'angry', label: 'enojada', preview: 'enojada' },
  { id: 'surprised', label: 'sorprendida', preview: 'sorprendida' },
  { id: 'sleepy', label: 'dormida', preview: 'dormida' },
  { id: 'love', label: 'enamorada', preview: 'corazon' },
  { id: 'excited', label: 'emocionada', preview: 'feliz' },
  { id: 'confused', label: 'confundida', preview: 'normal' },
  { id: 'thinking', label: 'pensando', preview: 'normal' },
  { id: 'idle', label: 'normal', preview: 'normal' },
]

export function facePreview(robotFace: string): FaceName {
  return ROBOT_FACES.find((f) => f.id === robotFace)?.preview ?? 'normal'
}

/* ------------------------------------------------------------------ */
/*  Galería de imágenes propias (localStorage)                         */
/* ------------------------------------------------------------------ */

export interface SavedImage {
  id: string
  name: string
  hex: string
  createdAt: number
}

const STORE_KEY = 'silky.caras.v1'

function load(): SavedImage[] {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    const list = raw ? (JSON.parse(raw) as SavedImage[]) : []
    return Array.isArray(list) ? list.filter((i) => i && i.hex?.length === OLED_BYTES * 2) : []
  } catch {
    return []
  }
}

export const gallery = reactive({ items: load() })

function persist() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(gallery.items))
  } catch {
    /* almacenamiento lleno o bloqueado */
  }
}

/** Nombre válido para usar en bloques: minúsculas, sin espacios. */
export function slugName(name: string) {
  const base =
    name
      .toLowerCase()
      .replace(/\.[a-z0-9]+$/, '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || 'imagen'
  let candidate = base
  let n = 2
  while (gallery.items.some((i) => i.name === candidate)) candidate = `${base}_${n++}`
  return candidate
}

export function saveImage(name: string, bitmap: Uint8Array): SavedImage {
  const item: SavedImage = {
    id: `img_${Date.now().toString(36)}`,
    name: slugName(name),
    hex: bitmapToHex(bitmap),
    createdAt: Date.now(),
  }
  gallery.items.unshift(item)
  persist()
  return item
}

export function removeImage(id: string) {
  gallery.items = gallery.items.filter((i) => i.id !== id)
  persist()
}

export function findImage(id: string) {
  return gallery.items.find((i) => i.id === id)
}

const urlCache = new Map<string, string>()
export function imageUrl(item: SavedImage) {
  let url = urlCache.get(item.id)
  if (!url) {
    url = bitmapToDataUrl(hexToBitmap(item.hex))
    urlCache.set(item.id, url)
  }
  return url
}
