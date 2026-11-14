<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import silkyLogo from '@/assets/silky-logo.png'
import silkyVideo from '@/assets/IA-EVA2-Silky_Video_3.mp4'
import { paintSplashFrame } from '@/lib/pixel-art'

/**
 * Pantalla inicial.
 * - Reproduce el video de presentación (8.7 s) y entra al editor cuando termina.
 * - Si el video no puede reproducirse (archivo bloqueado, autoplay denegado,
 *   etc.) se muestra la animación pixel del canvas durante FALLBACK_MS.
 * - MAX_MS es un tope de seguridad por si el video se queda trabado.
 * - Clic, Enter o el botón «Entrar» la saltan en cualquier momento.
 */
const FALLBACK_MS = 6000
const MAX_MS = 12000

const router = useRouter()
const video = ref<HTMLVideoElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const useCanvas = ref(false)
const progress = ref(0)
let raf = 0
let timer = 0
let leaving = false

function enter() {
  if (leaving) return
  leaving = true
  void router.push('/editor')
}

function schedule(ms: number) {
  window.clearTimeout(timer)
  timer = window.setTimeout(enter, ms)
}

function startCanvas() {
  const cv = canvas.value
  if (!cv || useCanvas.value) return
  useCanvas.value = true
  cv.width = 320
  cv.height = 180
  const start = performance.now()
  const step = (now: number) => {
    const t = now - start
    paintSplashFrame(cv, t / 1000)
    progress.value = Math.min(1, t / FALLBACK_MS)
    raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
  schedule(FALLBACK_MS)
}

function onTimeUpdate() {
  const vid = video.value
  if (vid && vid.duration) progress.value = vid.currentTime / vid.duration
}

function onPlaying() {
  const vid = video.value
  // El video manda: se sale en «ended»; el temporizador solo es un respaldo.
  const remaining = vid && Number.isFinite(vid.duration) ? (vid.duration - vid.currentTime) * 1000 : 0
  schedule(Math.min(MAX_MS, remaining + 1500) || MAX_MS)
}

onMounted(() => {
  const vid = video.value
  schedule(MAX_MS)
  if (!vid) return startCanvas()
  vid.play().catch(startCanvas)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.clearTimeout(timer)
  video.value?.pause()
})
</script>

<template>
  <section class="splash" tabindex="0" @click="enter" @keydown.enter="enter">
    <canvas ref="canvas" class="splash__canvas" aria-hidden="true" />
    <video
      v-show="!useCanvas"
      ref="video"
      :src="silkyVideo"
      class="splash__video"
      muted
      playsinline
      preload="auto"
      aria-hidden="true"
      @playing="onPlaying"
      @timeupdate="onTimeUpdate"
      @ended="enter"
      @error="startCanvas"
    />
    <div class="splash__veil" />
    <div class="splash__content">
      <img class="splash__logo" :src="silkyLogo" alt="Silky" width="906" height="425" />
      <p class="eyebrow">programa · mira · aprende</p>
      <button class="px-btn is-primary is-lg" type="button" @click.stop="enter">Entrar</button>
    </div>
    <div class="splash__progress" aria-hidden="true"><i :style="{ transform: `scaleX(${progress})` }" /></div>
  </section>
</template>

<style scoped>
.splash {
  position: relative;
  isolation: isolate;
  min-height: 100%;
  display: grid;
  place-items: center;
  overflow: hidden;
  cursor: pointer;
  background: var(--ink);
}
.splash__video,
.splash__canvas,
.splash__veil {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.splash__video {
  object-fit: cover;
  z-index: 0;
  image-rendering: pixelated;
}
.splash__canvas {
  z-index: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  image-rendering: pixelated;
}
.splash__video {
  z-index: 1;
}
.splash__canvas {
  z-index: 0;
}
.splash__veil {
  z-index: 2;
  background: radial-gradient(ellipse at center, transparent 30%, #05060f 78%);
}
.splash__progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 3;
  height: 4px;
  background: rgba(239, 236, 230, 0.12);
}
.splash__progress i {
  display: block;
  height: 100%;
  background: var(--silk);
  transform-origin: left center;
  transition: transform 0.25s linear;
}
.splash__content {
  position: relative;
  z-index: 3;
  display: grid;
  justify-items: center;
  gap: var(--space-6);
  padding: var(--space-7);
  text-align: center;
}
.splash__logo {
  width: min(82vw, 720px);
  height: auto;
  image-rendering: auto;
  filter: drop-shadow(0 8px 0 #090a14);
}
.splash .eyebrow {
  color: var(--paper);
  letter-spacing: 0.18em;
}
</style>
