/**
 * Ejecuta el programa generado por Blockly.
 *
 * - Con el robot conectado, cada bloque se traduce a peticiones HTTP.
 * - Sin robot, el programa corre en simulación (mismos tiempos, misma vista
 *   previa de la cara) para poder practicar.
 * - Detener cancela en cualquier punto: entre bloques, durante esperas y en
 *   ciclos infinitos (gracias a robot.step / robot.tick).
 */
import { reactive } from 'vue'
import {
  clearBitmap,
  isOnline,
  robot as link,
  sendCommand,
  setRobotFace,
  showBitmap,
  stopRobot,
  waitUntilIdle,
  type MoveCommand,
  type PoseCommand,
} from '@/lib/robot'
import { facePreview, findImage, ROBOT_FACES } from '@/lib/faces'
import { bitmapToDataUrl, hexToBitmap, textToBitmap } from '@/lib/oled'
import { POSES } from '@/lib/blockly/silky-blocks'
import type { FaceName } from '@/lib/pixel-art'

class StopSignal extends Error {
  constructor() {
    super('Programa detenido')
  }
}

export interface RunnerHooks {
  highlight(blockId: string | null): void
}

export interface FacePreview {
  face: FaceName
  img?: string
}

const MOVE_LABEL: Record<MoveCommand, string> = {
  forward: 'caminar adelante',
  backward: 'caminar atrás',
  left: 'girar a la izquierda',
  right: 'girar a la derecha',
}
const POSE_LABEL: Record<string, string> = {
  ...Object.fromEntries(POSES.map(([label, id]) => [id, label])),
  stand: 'ponerse de pie',
  rest: 'echarse a descansar',
}
const SIM_POSE_MS = 2500
const MAX_SECONDS = 60

const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
  ...args: string[]
) => (api: unknown) => Promise<void>

export function createRunner(hooks: RunnerHooks) {
  const state = reactive({
    running: false,
    paused: false,
    stepMode: false,
    steps: 0,
    instruction: '—',
    simulated: false,
    error: '',
    preview: { face: 'normal' } as FacePreview,
    log: [] as string[],
  })

  let abort = new AbortController()
  let resume: (() => void) | null = null
  let lastYield = 0
  let startedAt = 0
  let moving = false

  const log = (text: string) => {
    state.log.push(text)
    if (state.log.length > 80) state.log.shift()
  }

  const check = () => {
    if (abort.signal.aborted) throw new StopSignal()
  }

  const sleep = (ms: number) =>
    new Promise<void>((resolve, reject) => {
      const signal = abort.signal
      if (signal.aborted) return reject(new StopSignal())
      const onAbort = () => {
        window.clearTimeout(t)
        reject(new StopSignal())
      }
      const t = window.setTimeout(() => {
        signal.removeEventListener('abort', onAbort)
        resolve()
      }, ms)
      signal.addEventListener('abort', onAbort, { once: true })
    })

  const seconds = (v: unknown) => {
    const n = Number(v)
    return Number.isFinite(n) ? Math.min(Math.max(n, 0), MAX_SECONDS) : 0
  }

  /** Cede el control al navegador de vez en cuando para que la página responda. */
  const breathe = async () => {
    const now = performance.now()
    if (now - lastYield > 30) {
      lastYield = now
      await sleep(0)
    }
  }

  const live = () => !state.simulated && isOnline()

  const showOnOled = async (bitmap: Uint8Array, label: string) => {
    state.preview = { face: state.preview.face, img: bitmapToDataUrl(bitmap) }
    if (!live()) return
    if (!link.oled) {
      log(`⚠ ${label}: el firmware no tiene SilkyOled (solo vista previa)`)
      return
    }
    await showBitmap(bitmap)
  }

  /** API que ve el código generado como `robot`. */
  const api = {
    async step(id: string) {
      check()
      hooks.highlight(id)
      state.steps++
      if (state.stepMode) {
        state.paused = true
        await new Promise<void>((r) => (resume = r))
        state.paused = false
        check()
      } else {
        await breathe()
      }
    },

    async tick() {
      check()
      await breathe()
    },

    async move(dir: MoveCommand, secs: unknown) {
      const s = seconds(secs)
      state.instruction = `${MOVE_LABEL[dir] ?? dir} ${s} s`
      log(`→ ${state.instruction}`)
      if (!live()) return sleep(s * 1000)
      await sendCommand(dir)
      moving = true
      try {
        await sleep(s * 1000)
      } finally {
        moving = false
        await stopRobot().catch(() => {})
      }
      // Tras "stop" el firmware se pone de pie (runStandPose), ~0.2 s.
      await sleep(250)
    },

    async pose(name: PoseCommand) {
      state.instruction = POSE_LABEL[name] ?? name
      log(`→ ${state.instruction}`)
      if (!live()) return sleep(name === 'stand' || name === 'rest' ? 400 : SIM_POSE_MS)
      await sendCommand(name)
      await sleep(150)
      await waitUntilIdle(abort.signal)
      check()
    },

    async stop() {
      state.instruction = 'detener movimiento'
      log('→ detener')
      if (live()) await stopRobot()
    },

    async wait(secs: unknown) {
      const s = seconds(secs)
      state.instruction = `esperar ${s} s`
      log(`→ esperar ${s} s`)
      await sleep(s * 1000)
    },

    async face(id: string) {
      const label = ROBOT_FACES.find((f) => f.id === id)?.label ?? id
      state.instruction = `cara ${label}`
      state.preview = { face: facePreview(id) }
      log(`→ mostrar cara ${label}`)
      if (live()) await setRobotFace(id)
    },

    async text(value: unknown) {
      const text = typeof value === 'number' ? String(Math.round(value * 100) / 100) : String(value ?? '')
      state.instruction = `texto «${text}»`
      log(`→ mostrar texto «${text}»`)
      await showOnOled(textToBitmap(text), 'mostrar texto')
    },

    async image(id: string) {
      const item = findImage(id)
      if (!item) {
        log('⚠ mostrar imagen: elige una imagen guardada')
        return
      }
      state.instruction = `imagen ${item.name}`
      log(`→ mostrar imagen ${item.name}`)
      await showOnOled(hexToBitmap(item.hex), 'mostrar imagen')
    },

    elapsed() {
      return Math.round((performance.now() - startedAt) / 100) / 10
    },

    random(a: unknown, b: unknown) {
      let lo = Math.round(Number(a) || 0)
      let hi = Math.round(Number(b) || 0)
      if (lo > hi) [lo, hi] = [hi, lo]
      return lo + Math.floor(Math.random() * (hi - lo + 1))
    },
  }

  async function run(code: string, opts: { step?: boolean } = {}) {
    if (state.running) return
    abort = new AbortController()
    resume = null
    Object.assign(state, {
      running: true,
      paused: false,
      stepMode: Boolean(opts.step),
      steps: 0,
      instruction: '—',
      error: '',
      simulated: !isOnline(),
      log: [],
    })
    log(state.simulated ? '— simulación (sin robot conectado) —' : `— enviando a ${link.host} —`)
    startedAt = performance.now()
    lastYield = startedAt
    try {
      const program = new AsyncFunction('robot', code)
      await program(api)
      state.instruction = 'terminado'
      log('✓ programa terminado')
    } catch (err) {
      if (err instanceof StopSignal) {
        state.instruction = 'detenido'
        log('■ detenido')
      } else {
        const msg = err instanceof Error ? err.message : String(err)
        state.error = msg
        state.instruction = 'error'
        log(`✕ ${msg}`)
      }
    } finally {
      hooks.highlight(null)
      state.running = false
      state.paused = false
      state.stepMode = false
      resume = null
    }
  }

  /** Avanza un bloque (modo paso a paso). */
  function next() {
    if (resume) {
      const r = resume
      resume = null
      r()
    }
  }

  /** Sale del modo paso a paso y sigue corriendo. */
  function proceed() {
    state.stepMode = false
    next()
  }

  async function stop() {
    const wasRunning = state.running
    abort.abort()
    next()
    // Siempre se manda "stop" al robot, por si quedó caminando.
    if (isOnline() && (wasRunning || moving)) await stopRobot().catch(() => {})
  }

  async function resetFace() {
    state.preview = { face: 'normal' }
    if (isOnline() && link.oled) await clearBitmap().catch(() => {})
  }

  return { state, run, next, proceed, stop, resetFace }
}

export type Runner = ReturnType<typeof createRunner>
