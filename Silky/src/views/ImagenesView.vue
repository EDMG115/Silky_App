<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import silkyLogo from '@/assets/silky-logo.png'
import PixelIcon from '@/components/PixelIcon.vue'
import FaceCanvas from '@/components/FaceCanvas.vue'
import RobotCanvas from '@/components/RobotCanvas.vue'
import { ROBOT_FACES, gallery, imageUrl, removeImage, saveImage, type SavedImage } from '@/lib/faces'
import {
  DEFAULT_CONVERT,
  OLED_BYTES,
  bitmapToDataUrl,
  hexToBitmap,
  imageToBitmap,
  litPixels,
  loadImage,
  type Dither,
  type Fit,
} from '@/lib/oled'
import { clearBitmap, robot, setRobotFace, showBitmap } from '@/lib/robot'

const fits: Array<[Fit, string]> = [
  ['contain', 'Contener'],
  ['cover', 'Rellenar'],
  ['stretch', 'Estirar'],
]
const dithers: Array<[Dither, string]> = [
  ['none', 'Ninguno'],
  ['floyd', 'Floyd–Steinberg'],
  ['bayer', 'Bayer 4×4'],
]

const opts = reactive({ ...DEFAULT_CONVERT })
const source = shallowRef<HTMLImageElement | null>(null)
const file = ref({ name: 'silky-logo.png', size: 0, url: silkyLogo })
const bitmap = shallowRef<Uint8Array>(new Uint8Array(OLED_BYTES))
const dragging = ref(false)
const busy = ref(false)
const message = ref<{ ok: boolean; text: string } | null>(null)
const saveName = ref('logo_silky')
const activeTile = ref<string>('')
const fileInput = ref<HTMLInputElement | null>(null)

const preview = computed(() => bitmapToDataUrl(bitmap.value))
const lit = computed(() => litPixels(bitmap.value))
const online = computed(() => robot.state === 'online')
const canSend = computed(() => online.value && robot.oled)
const sendHint = computed(() => {
  if (!online.value) return 'Conecta el robot en «Conexión» para enviarla.'
  if (!robot.oled) return 'El firmware del robot no incluye SilkyOled: cárgale SilkyOled.cpp.'
  return ''
})

function convert() {
  if (source.value) bitmap.value = imageToBitmap(source.value, opts)
}
watch(opts, convert)

async function useFile(f: File) {
  if (!f.type.startsWith('image/')) {
    message.value = { ok: false, text: 'Elige un archivo de imagen (PNG, JPG, GIF…).' }
    return
  }
  const url = URL.createObjectURL(f)
  try {
    source.value = await loadImage(url)
    if (file.value.url.startsWith('blob:')) URL.revokeObjectURL(file.value.url)
    file.value = { name: f.name, size: f.size, url }
    saveName.value = f.name.replace(/\.[^.]+$/, '')
    message.value = null
    convert()
  } catch {
    URL.revokeObjectURL(url)
    message.value = { ok: false, text: 'No se pudo leer esa imagen.' }
  }
}

function onPick(ev: Event) {
  const input = ev.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (f) void useFile(f)
}

function onDrop(ev: DragEvent) {
  dragging.value = false
  const f = ev.dataTransfer?.files?.[0]
  if (f) void useFile(f)
}

async function act(fn: () => Promise<unknown>, ok: string) {
  busy.value = true
  message.value = null
  try {
    await fn()
    message.value = { ok: true, text: ok }
  } catch (err) {
    message.value = { ok: false, text: err instanceof Error ? err.message : 'Error' }
  } finally {
    busy.value = false
  }
}

function sendCurrent() {
  activeTile.value = ''
  void act(() => showBitmap(bitmap.value), 'Imagen enviada a la cara de Silky.')
}

function saveCurrent() {
  const item = saveImage(saveName.value || file.value.name, bitmap.value)
  message.value = { ok: true, text: `Guardada como «${item.name}». Úsala con el bloque «mostrar imagen».` }
}

function sendSaved(item: SavedImage) {
  activeTile.value = item.id
  void act(() => showBitmap(hexToBitmap(item.hex)), `«${item.name}» en la cara de Silky.`)
}

function sendFace(id: string, label: string) {
  activeTile.value = id
  void act(async () => {
    if (robot.oled) await clearBitmap()
    await setRobotFace(id)
  }, `Cara «${label}» en Silky.`)
}

function deleteSaved(item: SavedImage) {
  if (window.confirm(`¿Borrar «${item.name}» de la galería?`)) removeImage(item.id)
}

const sizeLabel = computed(() => {
  const img = source.value
  const dims = img ? `${img.naturalWidth} × ${img.naturalHeight} px` : ''
  const kb = file.value.size ? ` · ${Math.max(1, Math.round(file.value.size / 1024))} KB` : ''
  return dims + kb
})

onMounted(async () => {
  try {
    source.value = await loadImage(silkyLogo)
    convert()
  } catch {
    /* sin imagen de ejemplo */
  }
})
</script>

<template>
  <div class="steps">
    <section class="px-box px-card" aria-label="Subir y ajustar">
      <h2><span class="step-num">1</span> Sube una imagen</h2>
      <div
        class="dropzone"
        :class="{ 'is-over': dragging }"
        @dragover.prevent="dragging = true"
        @dragleave="dragging = false"
        @drop.prevent="onDrop"
      >
        <PixelIcon name="upload" />
        <p>Arrastra un PNG o JPG aquí</p>
        <button class="px-btn is-sm" type="button" @click="fileInput?.click()">Elegir archivo</button>
        <input ref="fileInput" type="file" accept="image/*" hidden @change="onPick" />
      </div>
      <div class="px-box is-sunk file-loaded">
        <img :src="file.url" :alt="`Imagen cargada: ${file.name}`" />
        <div>
          <div class="data">{{ file.name }}</div>
          <div class="muted">{{ sizeLabel }}</div>
        </div>
      </div>

      <h2><span class="step-num">2</span> Ajusta a 128 × 64</h2>
      <div class="controls-grid">
        <div class="px-field">
          <span class="px-label">Encuadre</span>
          <div class="px-seg" role="radiogroup" aria-label="Encuadre">
            <button
              v-for="[id, label] in fits"
              :key="id"
              type="button"
              role="radio"
              :aria-checked="opts.fit === id"
              :class="{ 'is-on': opts.fit === id }"
              @click="opts.fit = id"
            >
              {{ label }}
            </button>
          </div>
        </div>
        <div class="px-field">
          <label class="px-label" for="threshold">Umbral blanco / negro</label>
          <div class="px-slider">
            <input
              id="threshold"
              v-model.number="opts.threshold"
              class="px-range"
              type="range"
              min="0"
              max="255"
              :style="{ '--val': (opts.threshold / 255) * 100 }"
            />
            <span class="data">{{ opts.threshold }}</span>
          </div>
        </div>
        <div class="px-field">
          <span class="px-label">Tramado</span>
          <div class="px-seg" role="radiogroup" aria-label="Tramado">
            <button
              v-for="[id, label] in dithers"
              :key="id"
              type="button"
              role="radio"
              :aria-checked="opts.dither === id"
              :class="{ 'is-on': opts.dither === id }"
              @click="opts.dither = id"
            >
              {{ label }}
            </button>
          </div>
        </div>
        <div class="inline-field">
          <span class="px-label" id="invert-label">Invertir colores</span>
          <button
            type="button"
            class="px-switch"
            role="switch"
            aria-labelledby="invert-label"
            :aria-checked="opts.invert"
            :class="{ 'is-on': opts.invert }"
            @click="opts.invert = !opts.invert"
          />
        </div>
      </div>
    </section>

    <section class="px-box px-card" aria-label="Vista previa">
      <div class="px-card__head">
        <h2><span class="step-num">3</span> Vista previa</h2>
        <span class="px-chip">SSD1306 · 128 × 64</span>
      </div>
      <div class="oled-frame">
        <div class="ruler"><span>0</span><span>32</span><span>64</span><span>96</span><span>127</span></div>
        <div class="oled-screen">
          <img :src="preview" alt="Imagen convertida a 1 bit, 128 × 64" />
        </div>
        <div class="oled-meta">
          <span>1 bit por píxel</span><span>1 024 bytes</span>
          <span>{{ lit.toLocaleString('es') }} píxeles encendidos</span>
        </div>
      </div>
      <div class="preview-pair">
        <div class="px-card" style="padding: 0">
          <h3>Así se verá en Silky</h3>
          <p class="muted">
            Se envía como mapa de bits de 1 024 bytes a <span class="data">POST /api/oled</span>.
          </p>
          <div class="px-field">
            <label class="px-label" for="save-name">Nombre</label>
            <input id="save-name" v-model="saveName" class="px-input" maxlength="24" />
          </div>
          <div class="px-btn-row">
            <button class="px-btn is-primary" type="button" :disabled="!canSend || busy" @click="sendCurrent">
              <PixelIcon name="android" />Mostrar en la cara
            </button>
            <button class="px-btn" type="button" @click="saveCurrent"><PixelIcon name="save" />Guardar</button>
          </div>
          <p v-if="sendHint" class="muted">{{ sendHint }}</p>
          <p v-if="message" class="msg" :class="message.ok ? 'is-ok' : 'is-err'">{{ message.text }}</p>
        </div>
        <div class="robot-stage">
          <RobotCanvas :face-img="preview" aria-label="Silky mostrando la imagen en su cara" />
        </div>
      </div>
    </section>
  </div>

  <section class="px-box px-card" aria-label="Galería de caras">
    <div class="px-card__head">
      <h2><PixelIcon name="image-gallery" />Galería de caras</h2>
      <span class="px-chip">{{ gallery.items.length }} tuyas · localStorage</span>
    </div>
    <p class="muted">Toca una cara para mostrarla en Silky.</p>
    <div class="gallery">
      <figure
        v-for="item in gallery.items"
        :key="item.id"
        class="px-box is-sunk face-tile"
        :class="{ 'is-on': activeTile === item.id }"
      >
        <button class="tile-btn" type="button" :disabled="!canSend || busy" @click="sendSaved(item)">
          <img class="oled" :src="imageUrl(item)" :alt="`Imagen ${item.name}`" />
        </button>
        <figcaption>
          <span>{{ item.name }}</span>
          <button class="px-btn is-sm is-ghost" type="button" aria-label="Borrar" @click="deleteSaved(item)">
            <PixelIcon name="trash" />
          </button>
        </figcaption>
      </figure>
      <figure
        v-for="face in ROBOT_FACES"
        :key="face.id"
        class="px-box is-sunk face-tile"
        :class="{ 'is-on': activeTile === face.id }"
      >
        <button class="tile-btn" type="button" :disabled="!online || busy" @click="sendFace(face.id, face.label)">
          <FaceCanvas :face="face.preview" :aria-label="`Cara ${face.label}`" />
        </button>
        <figcaption><span>{{ face.label }}</span><span class="muted">robot</span></figcaption>
      </figure>
    </div>
  </section>
</template>

<style scoped>
.dropzone.is-over {
  outline-color: var(--silk-hi);
}
.tile-btn {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  line-height: 0;
}
.tile-btn:disabled {
  cursor: default;
}
.tile-btn :deep(canvas),
.tile-btn img {
  width: 100%;
  height: auto;
  image-rendering: pixelated;
}
.msg {
  margin: 0;
  font-family: var(--f-data);
  font-size: var(--fs-data-sm);
}
.msg.is-ok {
  color: var(--ok);
}
.msg.is-err {
  color: var(--warn);
}
</style>
