<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import PixelIcon from '@/components/PixelIcon.vue'
import RobotCanvas from '@/components/RobotCanvas.vue'
import { FACE_GROUPS, faceFps, firmwareFaceFrames, type FirmwareFace } from '@/lib/faces'
import { robot, setRobotFace } from '@/lib/robot'

/*
 * Caras del robot: el firmware solo dibuja los mapas de bits que trae en
 * face-bitmaps.h (no puede recibir imágenes). Aquí se ven tal cual, animados
 * a la velocidad del firmware, y se pueden poner en el robot con
 * POST /api/command {"face": "<nombre>"}.
 */

const online = computed(() => robot.state === 'online')
const busy = ref(false)
const message = ref<{ ok: boolean; text: string } | null>(null)
const selected = ref<FirmwareFace>(FACE_GROUPS[0]!.faces[0]!)

// Reloj común para animar todas las caras (cada una a sus propios fps).
const now = ref(0)
let timer = 0
onMounted(() => {
  const start = performance.now()
  timer = window.setInterval(() => (now.value = performance.now() - start), 100)
})
onBeforeUnmount(() => window.clearInterval(timer))

function frameOf(id: string) {
  const frames = firmwareFaceFrames(id)
  if (!frames.length) return ''
  const n = Math.floor((now.value / 1000) * faceFps(id))
  return frames[n % frames.length]!
}

const selectedFrames = computed(() => firmwareFaceFrames(selected.value.id).length)

async function send(face: FirmwareFace) {
  selected.value = face
  if (!online.value) return
  busy.value = true
  message.value = null
  try {
    await setRobotFace(face.id)
    message.value = { ok: true, text: `Cara «${face.label}» en Silky.` }
  } catch (err) {
    message.value = { ok: false, text: err instanceof Error ? err.message : 'Error' }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="steps">
    <section class="px-box px-card" aria-label="Vista previa">
      <div class="px-card__head">
        <h2><PixelIcon name="android" />{{ selected.label }}</h2>
        <span class="px-chip">{{ selected.id }}</span>
      </div>
      <div class="oled-frame">
        <div class="oled-screen">
          <img :src="frameOf(selected.id)" :alt="`Cara ${selected.label}, 128 × 64`" />
        </div>
        <div class="oled-meta">
          <span>SSD1306 · 128 × 64</span>
          <span>{{ selectedFrames }} {{ selectedFrames === 1 ? 'cuadro' : 'cuadros' }}</span>
          <span>{{ faceFps(selected.id) }} fps</span>
        </div>
      </div>
      <div class="px-btn-row">
        <button class="px-btn is-primary" type="button" :disabled="!online || busy" @click="send(selected)">
          <PixelIcon name="android" />Poner en Silky
        </button>
      </div>
      <p v-if="!online" class="muted">Conecta el robot en «Conexión» para cambiarle la cara.</p>
      <p v-if="message" class="msg" :class="message.ok ? 'is-ok' : 'is-err'">{{ message.text }}</p>
      <p class="muted">
        Estas son las caras que trae el firmware del robot. Después de un movimiento, el robot vuelve
        solo a su cara de reposo y parpadea.
      </p>
    </section>

    <section class="px-box px-card robot-stage" aria-label="Silky">
      <RobotCanvas :face-img="frameOf(selected.id)" :aria-label="`Silky con la cara ${selected.label}`" />
    </section>
  </div>

  <section v-for="group in FACE_GROUPS" :key="group.title" class="px-box px-card" :aria-label="group.title">
    <div class="px-card__head">
      <h2><PixelIcon name="image-gallery" />{{ group.title }}</h2>
      <span class="px-chip">{{ group.faces.length }}</span>
    </div>
    <p class="muted">{{ group.hint }} Toca una para ponerla en Silky.</p>
    <div class="gallery">
      <figure
        v-for="face in group.faces"
        :key="face.id"
        class="px-box is-sunk face-tile"
        :class="{ 'is-on': selected.id === face.id }"
      >
        <button class="tile-btn" type="button" :disabled="busy" @click="send(face)">
          <img class="oled" :src="frameOf(face.id)" :alt="`Cara ${face.label}`" />
        </button>
        <figcaption>
          <span>{{ face.label }}</span><span class="muted">{{ face.id }}</span>
        </figcaption>
      </figure>
    </div>
  </section>
</template>

<style scoped>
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
