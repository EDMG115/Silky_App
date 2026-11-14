<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import * as Blockly from 'blockly'
import PixelIcon from '@/components/PixelIcon.vue'
import RobotCanvas from '@/components/RobotCanvas.vue'
import {
  compileWorkspace,
  exampleProgram,
  registerFunctionsCategory,
  silkyTheme,
  toolbox,
} from '@/lib/blockly/silky-blocks'
import { createRunner } from '@/lib/blockly/runtime'
import { robot } from '@/lib/robot'

const STORE_KEY = 'silky.programa.v1'

const stage = ref<HTMLDivElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const workspace = shallowRef<Blockly.WorkspaceSvg | null>(null)
const tab = ref<'log' | 'code'>('log')
const code = ref('')
const stats = ref({ blocks: 0, vars: 0, funcs: 0 })
const savedAt = ref(0)
const now = ref(Date.now())
const notice = ref('')

const runner = createRunner({
  highlight: (id) => workspace.value?.highlightBlock(id),
})
const run = runner.state

const online = computed(() => robot.state === 'online')
const chip = computed(() => {
  if (run.running && run.paused) return { cls: 'is-warn', led: 'is-warn', text: 'En pausa' }
  if (run.running) return { cls: 'is-warn', led: 'is-warn is-blink', text: 'Ejecutando' }
  if (online.value) return { cls: 'is-ok', led: 'is-ok', text: 'Listo' }
  return { cls: '', led: '', text: 'Simulación' }
})
const savedLabel = computed(() => {
  if (!savedAt.value) return 'sin guardar'
  const s = Math.round((now.value - savedAt.value) / 1000)
  if (s < 10) return 'guardado hace un momento'
  if (s < 60) return `guardado hace ${s} s`
  return `guardado hace ${Math.round(s / 60)} min`
})

/* ---------------- Guardado ---------------- */

function save() {
  const ws = workspace.value
  if (!ws) return
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(Blockly.serialization.workspaces.save(ws)))
    savedAt.value = Date.now()
  } catch {
    notice.value = 'No se pudo guardar en este navegador.'
  }
}

function loadInitial(ws: Blockly.WorkspaceSvg) {
  let state: object = exampleProgram
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (raw) state = JSON.parse(raw)
  } catch {
    /* se usa el ejemplo */
  }
  try {
    Blockly.serialization.workspaces.load(state, ws)
  } catch {
    Blockly.serialization.workspaces.load(exampleProgram, ws)
  }
}

function refreshInfo() {
  const ws = workspace.value
  if (!ws) return
  stats.value = {
    blocks: ws.getAllBlocks(false).filter((b) => !b.isShadow()).length,
    vars: ws.getVariableMap().getAllVariables().length,
    funcs: Blockly.Procedures.allProcedures(ws).flat().length,
  }
  code.value = compileWorkspace(ws, false).code.trim()
}

let saveTimer = 0
function onChange(e: Blockly.Events.Abstract) {
  if (e.isUiEvent) return
  refreshInfo()
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(save, 600)
}

/* ---------------- Barra de herramientas ---------------- */

function zoom(delta: number) {
  workspace.value?.zoomCenter(delta)
}

function clearAll() {
  const ws = workspace.value
  if (!ws || run.running) return
  if (!window.confirm('¿Borrar todos los bloques del programa?')) return
  ws.clear()
  save()
}

function loadExample() {
  const ws = workspace.value
  if (!ws || run.running) return
  if (!window.confirm('¿Reemplazar tu programa por el ejemplo del reto 04?')) return
  Blockly.serialization.workspaces.load(exampleProgram, ws)
  save()
}

function exportJson() {
  const ws = workspace.value
  if (!ws) return
  const data = JSON.stringify(Blockly.serialization.workspaces.save(ws), null, 2)
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'programa_silky.json'
  a.click()
  URL.revokeObjectURL(url)
}

async function importJson(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const ws = workspace.value
  if (!file || !ws) return
  try {
    Blockly.serialization.workspaces.load(JSON.parse(await file.text()), ws)
    save()
    notice.value = ''
  } catch {
    notice.value = 'Ese archivo no es un programa de Silky válido.'
  }
}

/* ---------------- Ejecución ---------------- */

async function start(step = false) {
  const ws = workspace.value
  if (!ws) return
  if (run.running) {
    if (step) runner.next()
    else runner.proceed()
    return
  }
  const { code: program, starts } = compileWorkspace(ws, true)
  if (!starts) {
    notice.value = 'Agrega un bloque «▶ al iniciar» y conecta tus bloques debajo.'
    return
  }
  notice.value = ''
  tab.value = 'log'
  await runner.run(program, { step })
}

/* ---------------- Montaje ---------------- */

let resizeObs: ResizeObserver | null = null
let clock = 0

onMounted(async () => {
  // Blockly mide el texto al dibujar: esperamos a la fuente pixel (sin bloquear
  // si no hay internet, p. ej. conectados a la red del robot).
  if (document.fonts?.load) {
    await Promise.race([
      document.fonts.load('500 12px "Pixelify Sans"').catch(() => undefined),
      new Promise((r) => window.setTimeout(r, 1500)),
    ])
  }
  if (!stage.value) return
  const ws = Blockly.inject(stage.value, {
    toolbox,
    theme: silkyTheme,
    renderer: 'geras',
    grid: { spacing: 24, length: 2, colour: '#2a2e4d', snap: true },
    zoom: { controls: false, wheel: true, startScale: 0.95, maxScale: 2, minScale: 0.4 },
    trashcan: true,
    move: { scrollbars: true, drag: true, wheel: false },
    sounds: false,
  })
  workspace.value = ws
  registerFunctionsCategory(ws)
  loadInitial(ws)
  ws.addChangeListener(Blockly.Events.disableOrphans)
  ws.addChangeListener(onChange)
  refreshInfo()

  resizeObs = new ResizeObserver(() => Blockly.svgResize(ws))
  resizeObs.observe(stage.value)
  clock = window.setInterval(() => (now.value = Date.now()), 5000)
})

onBeforeUnmount(() => {
  void runner.stop()
  window.clearTimeout(saveTimer)
  window.clearInterval(clock)
  resizeObs?.disconnect()
  if (workspace.value) {
    save()
    workspace.value.dispose()
    workspace.value = null
  }
})
</script>

<template>
  <section class="px-box is-silk mission" aria-label="Reto en curso">
    <div class="mission__badge">04</div>
    <div class="mission__text">
      <span class="eyebrow">Reto en curso</span>
      <h2>La patrulla cuadrada</h2>
      <p class="muted">
        Haz que Silky recorra un cuadrado con un ciclo <b>repetir</b> y cuenta los lados con una
        variable.
      </p>
    </div>
    <div class="mission__pts">
      <span class="eyebrow">Recompensa</span>
      <div class="data">+100 pts</div>
    </div>
  </section>

  <div class="editor">
    <section class="px-box workspace" aria-label="Espacio de trabajo">
      <div class="workspace__bar">
        <div class="px-btn-row">
          <span class="px-label">Programa</span>
          <span class="data">patrulla_cuadrada</span>
        </div>
        <div class="px-btn-row">
          <button class="px-btn is-sm is-ghost" type="button" aria-label="Alejar" @click="zoom(-1)">
            <PixelIcon name="zoom-out" />
          </button>
          <button class="px-btn is-sm is-ghost" type="button" aria-label="Acercar" @click="zoom(1)">
            <PixelIcon name="zoom-in" />
          </button>
          <button class="px-btn is-sm is-ghost" type="button" :disabled="run.running" @click="clearAll">
            <PixelIcon name="trash" />Limpiar
          </button>
          <button class="px-btn is-sm is-ghost" type="button" :disabled="run.running" @click="loadExample">
            <PixelIcon name="flag" />Ejemplo
          </button>
          <button class="px-btn is-sm is-ghost" type="button" :disabled="run.running" @click="fileInput?.click()">
            <PixelIcon name="upload" />Importar
          </button>
          <button class="px-btn is-sm is-ghost" type="button" @click="exportJson">
            <PixelIcon name="download" />Exportar
          </button>
          <button class="px-btn is-sm" type="button" @click="save"><PixelIcon name="save" />Guardar</button>
          <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importJson" />
        </div>
      </div>
      <div class="workspace__stage is-blockly">
        <div ref="stage" class="blockly-host" />
      </div>
      <div class="workspace__foot">
        <span>
          {{ stats.blocks }} bloques · {{ stats.vars }} variable{{ stats.vars === 1 ? '' : 's' }} ·
          {{ stats.funcs }} función{{ stats.funcs === 1 ? '' : 'es' }}
        </span>
        <span><PixelIcon name="save" /> {{ savedLabel }}</span>
      </div>
    </section>

    <aside class="side">
      <section class="px-box px-card" aria-label="Robot">
        <div class="px-card__head">
          <h2><PixelIcon name="android" />Silky</h2>
          <span class="px-chip" :class="chip.cls"><span class="led" :class="chip.led" />{{ chip.text }}</span>
        </div>
        <div class="robot-stage">
          <RobotCanvas
            :face="run.preview.face"
            :face-img="run.preview.img"
            aria-label="Vista previa de la cara de Silky"
          />
        </div>
        <div class="robot-state"><span class="muted">Instrucción</span><span>{{ run.instruction }}</span></div>
        <div class="robot-state"><span class="muted">Bloques ejecutados</span><span>{{ run.steps }}</span></div>
        <div class="run-controls">
          <button
            class="px-btn is-primary is-lg is-wide"
            type="button"
            :disabled="run.running && !run.stepMode"
            @click="start(false)"
          >
            <PixelIcon name="play" />{{ run.running && run.stepMode ? 'Continuar' : 'Ejecutar' }}
          </button>
          <button class="px-btn" type="button" :disabled="run.running && !run.paused" @click="start(true)">
            <PixelIcon name="next" />Paso
          </button>
          <button class="px-btn is-light" type="button" @click="runner.stop()">
            <PixelIcon name="debug-stop" />Detener
          </button>
        </div>
        <p v-if="notice" class="notice">{{ notice }}</p>
        <p v-if="online" class="muted">Se envía por WiFi a <span class="data">{{ robot.host }}</span></p>
        <p v-else class="muted">
          Sin robot: el programa corre en simulación.
          <RouterLink to="/conexion">Conectar a Silky</RouterLink>
        </p>
      </section>

      <section class="px-box px-card" aria-label="Ejecución">
        <div class="px-card__head">
          <div class="px-tabs" role="tablist">
            <button type="button" :class="{ 'is-on': tab === 'log' }" @click="tab = 'log'">Registro</button>
            <button type="button" :class="{ 'is-on': tab === 'code' }" @click="tab = 'code'">Código</button>
          </div>
          <span class="px-chip">{{ tab === 'log' ? `${run.log.length} líneas` : 'JS' }}</span>
        </div>
        <pre v-if="tab === 'log'" class="px-console" style="max-height: 250px"><template v-if="run.log.length"><span
          v-for="(line, i) in run.log"
          :key="i"
          :class="{ c: line.startsWith('—'), n: line.startsWith('✓'), s: line.startsWith('⚠') || line.startsWith('✕'), k: line.startsWith('■') }"
        >{{ line }}
</span></template><span v-else class="c">// Pulsa «Ejecutar» para ver aquí cada instrucción.</span></pre>
        <pre v-else class="px-console" style="max-height: 250px">{{ code || '// (sin bloques bajo «al iniciar»)' }}</pre>
      </section>
    </aside>
  </div>
</template>

<style scoped>
.workspace__stage.is-blockly {
  display: block;
  position: relative;
  padding: 0;
  background: #11132a;
}
.blockly-host {
  position: absolute;
  inset: 0;
}
.notice {
  margin: 0;
  color: var(--warn);
  font-family: var(--f-data);
  font-size: var(--fs-data-sm);
}
.side a {
  color: var(--silk-hi);
}
</style>
