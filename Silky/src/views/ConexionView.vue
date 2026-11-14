<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import PixelIcon from '@/components/PixelIcon.vue'
import { ROBOT_AP, connect, disconnect, fetchStatus, ping, robot, setHost } from '@/lib/robot'

const hostInput = ref(robot.host)
const portInput = ref(String(robot.port))
const pings = ref<Array<number | null>>([])
const testing = ref(false)
const now = ref(Date.now())
let clock = 0

const online = computed(() => robot.state === 'online')
const heading = computed(() =>
  robot.state === 'online'
    ? 'Conectado por WiFi'
    : robot.state === 'connecting'
      ? 'Conectando…'
      : 'Sin conexión',
)
const since = computed(() => {
  if (!online.value || !robot.connectedAt) return ''
  const min = Math.floor((now.value - robot.connectedAt) / 60000)
  return min < 1 ? 'desde hace un momento' : `desde hace ${min} min`
})
const uptime = computed(() => {
  if (!robot.uptimeMs) return '—'
  const min = Math.floor(robot.uptimeMs / 60000)
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`
})

const stats = computed(() => {
  const ok = pings.value.filter((p): p is number => p !== null)
  if (!pings.value.length) return null
  return {
    avg: ok.length ? Math.round(ok.reduce((a, b) => a + b, 0) / ok.length) : 0,
    min: ok.length ? Math.min(...ok) : 0,
    max: ok.length ? Math.max(...ok) : 0,
    loss: Math.round(((pings.value.length - ok.length) / pings.value.length) * 100),
  }
})

async function doConnect() {
  setHost(hostInput.value, Number(portInput.value))
  hostInput.value = robot.host
  await connect()
}

async function runPings() {
  if (!online.value || testing.value) return
  testing.value = true
  pings.value = []
  for (let i = 0; i < 20; i++) {
    try {
      pings.value.push(await ping())
    } catch {
      pings.value.push(null)
    }
    await new Promise((r) => window.setTimeout(r, 120))
  }
  testing.value = false
}

async function showStatus() {
  try {
    await fetchStatus()
  } catch {
    /* el error ya queda en el registro */
  }
}

onMounted(() => {
  clock = window.setInterval(() => (now.value = Date.now()), 15000)
})
onBeforeUnmount(() => window.clearInterval(clock))
</script>

<template>
  <section class="px-box is-strong link-hero" aria-label="Estado del enlace">
    <div class="link-hero__icon"><PixelIcon name="radio-signal" /></div>
    <div>
      <span class="eyebrow">Estado del enlace</span>
      <h2>{{ heading }}</h2>
      <span class="data">
        <template v-if="online">{{ ROBOT_AP.ssid }} · {{ robot.host }} · {{ since }}</template>
        <template v-else-if="robot.error">{{ robot.error }}</template>
        <template v-else>Únete a la red «{{ ROBOT_AP.ssid }}» y pulsa Conectar</template>
      </span>
    </div>
    <button v-if="online" class="px-btn is-light" type="button" @click="disconnect">
      <PixelIcon name="close" />Desconectar
    </button>
    <button
      v-else
      class="px-btn is-primary"
      type="button"
      :disabled="robot.state === 'connecting'"
      @click="doConnect"
    >
      <PixelIcon name="sync" />Conectar
    </button>
  </section>

  <div class="conn-grid">
    <section class="px-box px-card" aria-label="Red del robot">
      <div class="px-card__head">
        <h2><PixelIcon name="radio-tower" />1 · Únete a la red de Silky</h2>
        <span class="px-chip" :class="online ? 'is-ok' : 'is-warn'">
          <span class="led" :class="online ? 'is-ok' : 'is-warn'" />{{ online ? 'Unido' : 'Pendiente' }}
        </span>
      </div>
      <p class="muted">
        Al encenderse, el robot crea su propia red WiFi (sin internet). Conecta esta computadora o
        tableta a esa red desde el menú WiFi del sistema.
      </p>
      <dl class="kv">
        <dt>Red (SSID)</dt>
        <dd class="data">{{ ROBOT_AP.ssid }}</dd>
        <dt>Contraseña</dt>
        <dd class="data">{{ ROBOT_AP.password }}</dd>
        <dt>Dirección</dt>
        <dd class="data">{{ ROBOT_AP.ip }} · {{ ROBOT_AP.mdns }}</dd>
      </dl>
      <p class="muted">
        Si el sistema abre un «portal cautivo» con el control del robot, ciérralo y vuelve a esta app.
        La pantalla del robot muestra estos datos si pasan 30 s sin recibir órdenes.
      </p>
    </section>

    <section class="px-box px-card is-silk" aria-label="WiFi">
      <div class="px-card__head">
        <h2><PixelIcon name="radio-tower" />2 · WiFi · API JSON</h2>
        <span class="px-chip" :class="online ? 'is-ok' : ''">
          <span class="led" :class="online ? 'is-ok' : ''" />{{ online ? 'Conectado' : 'Desconectado' }}
        </span>
      </div>
      <form class="field-row" @submit.prevent="doConnect">
        <div class="px-field">
          <label for="ip">Dirección IP</label>
          <input id="ip" v-model="hostInput" class="px-input" autocomplete="off" spellcheck="false" />
        </div>
        <div class="px-field">
          <label for="port">Puerto</label>
          <input id="port" v-model="portInput" class="px-input" inputmode="numeric" />
        </div>
      </form>
      <dl class="kv is-list">
        <dt><span class="method-tag">POST</span></dt>
        <dd>/api/command — movimiento, poses y caras</dd>
        <dt><span class="method-tag">POST</span></dt>
        <dd>/api/oled — mapa de bits 128×64</dd>
        <dt><span class="method-tag">GET</span></dt>
        <dd>/api/status — comando y cara actuales</dd>
        <dt><span class="method-tag">GET</span></dt>
        <dd>/api/ping — prueba de latencia</dd>
      </dl>
      <div class="px-btn-row">
        <button class="px-btn" type="button" :disabled="robot.state === 'connecting'" @click="doConnect">
          <PixelIcon name="sync" />{{ online ? 'Reconectar' : 'Conectar' }}
        </button>
        <button class="px-btn is-ghost" type="button" :disabled="!online" @click="showStatus">
          <PixelIcon name="info-box" />Ver /api/status
        </button>
      </div>
      <p v-if="online && !robot.oled" class="warn">
        El firmware no incluye SilkyOled: los movimientos y caras funcionan, pero no se pueden enviar
        imágenes ni texto. Compila el firmware con SilkyOled.cpp.
      </p>
    </section>
  </div>

  <section class="px-box px-card" aria-label="Prueba de latencia">
    <div class="px-card__head">
      <h2><PixelIcon name="zap" />Prueba de latencia</h2>
      <button class="px-btn is-primary is-sm" type="button" :disabled="!online || testing" @click="runPings">
        <PixelIcon name="play" />{{ testing ? `Probando ${pings.length}/20` : 'Probar (20 pings)' }}
      </button>
    </div>
    <div class="latency">
      <div class="latency__stats">
        <div><span class="eyebrow">Promedio</span><div class="data">{{ stats?.avg ?? '—' }} <small>ms</small></div></div>
        <div><span class="eyebrow">Pérdida</span><div class="data">{{ stats?.loss ?? '—' }} <small>%</small></div></div>
        <div><span class="eyebrow">Mínimo</span><div class="data">{{ stats?.min ?? '—' }} <small>ms</small></div></div>
        <div><span class="eyebrow">Máximo</span><div class="data">{{ stats?.max ?? '—' }} <small>ms</small></div></div>
      </div>
      <div>
        <div class="pings" :aria-label="`Latencia de ${pings.length} pings`">
          <i
            v-for="(ms, i) in pings"
            :key="i"
            :class="{ hi: ms === null || ms >= 60 }"
            :style="{ '--ms': ms === null ? 80 : Math.min(ms, 80) }"
            :title="ms === null ? 'perdido' : `${ms} ms`"
          />
        </div>
        <div class="pings__axis">
          <span>ping 1</span>
          <span>escala 0–80 ms · amarillo ≥ 60 ms o perdido</span>
          <span>20</span>
        </div>
      </div>
    </div>
  </section>

  <div class="conn-grid">
    <section class="px-box px-card" aria-label="Dispositivo">
      <h2><PixelIcon name="monitor" />Dispositivo</h2>
      <dl class="kv">
        <dt>Firmware</dt>
        <dd>Sesame{{ robot.oled ? ' + SilkyOled' : '' }}</dd>
        <dt>Pantalla</dt>
        <dd>SSD1306 · 128 × 64 · I²C 0x3C</dd>
        <dt>Comando actual</dt>
        <dd>{{ robot.status ? robot.status.currentCommand || 'ninguno' : '—' }}</dd>
        <dt>Cara actual</dt>
        <dd>{{ robot.status?.currentFace ?? '—' }}</dd>
        <dt>IP del robot</dt>
        <dd>{{ robot.status?.apIP ?? '—' }}</dd>
        <dt>Latencia</dt>
        <dd>{{ robot.ping !== null ? `${robot.ping} ms` : '—' }}</dd>
        <dt>Encendido</dt>
        <dd>{{ uptime }}</dd>
      </dl>
    </section>
    <section class="px-box px-card" aria-label="Registro">
      <div class="px-card__head">
        <h2><PixelIcon name="script-text" />Registro</h2>
        <span class="muted">últimos {{ Math.min(robot.log.length, 30) }}</span>
      </div>
      <pre class="px-console" style="max-height: 220px"><template v-if="robot.log.length"><template
        v-for="(row, i) in robot.log.slice(0, 30)"
        :key="i"
      ><span class="c">{{ row.time }}</span> <span :class="row.dir === 'out' ? 'k' : row.dir === 'in' ? 'n' : 's'">{{ row.dir === 'out' ? '→' : row.dir === 'in' ? '←' : '✕' }}</span> {{ row.text }}<span v-if="row.ms !== undefined" class="s">  {{ row.ms }} ms</span>
</template></template><span v-else class="c">// Aún no hay tráfico con el robot.</span></pre>
    </section>
  </div>
</template>

<style scoped>
.warn {
  margin: 0;
  color: var(--warn);
  font-family: var(--f-data);
  font-size: var(--fs-data-sm);
}
</style>
