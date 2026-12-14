/**
 * Cliente HTTP del robot (firmware Sesame tal como está en code/sesame-firmware-main).
 *
 * El robot crea su propia red WiFi:  SSID "Silky-Controller"  ·  clave "carrier04"
 * y responde en http://192.168.4.1 (puerto 80). La computadora debe unirse a esa
 * red antes de conectar desde la app.
 *
 * Rutas del firmware que usa la app:
 *   GET  /api/status   -> {"currentCommand","currentFace","networkConnected","apIP"[,"networkIP"]}
 *   POST /api/command  -> {"command":"forward"} · {"command":"stop"} · {"face":"happy"}
 *
 * El firmware NO envía cabeceras CORS, así que el navegador no deja leer sus
 * respuestas desde otra página:
 *   - En desarrollo (`npm run dev`) las peticiones pasan por el proxy de Vite
 *     (`/robot` -> http://192.168.4.1), que sí puede leerlas.
 *   - Si no hay proxy, la app cae al modo "a ciegas": envía con `mode: 'no-cors'`.
 *     Los comandos llegan y se ejecutan, pero no se puede leer /api/status, así
 *     que la duración de cada pose se estima (POSE_MS).
 *
 * Todas las peticiones POST usan `Content-Type: text/plain` para que el navegador
 * las trate como "peticiones simples" (sin preflight OPTIONS, que el firmware no
 * contesta). El firmware lee el cuerpo igual con `server.arg("plain")`.
 */
import { reactive } from 'vue'

export const ROBOT_AP = {
  ssid: 'Silky-Controller',
  password: 'carrier04',
  ip: '192.168.4.1',
  mdns: 'sesame-robot.local',
}

export type LinkState = 'offline' | 'connecting' | 'online'

export interface RobotStatus {
  currentCommand: string
  currentFace: string
  networkConnected: boolean
  apIP: string
  networkIP?: string
}

export interface LogEntry {
  time: string
  dir: 'out' | 'in' | 'err'
  text: string
  ms?: number
}

const HOST_KEY = 'silky.robot.host'
const TIMEOUT_MS = 3000
const HEARTBEAT_MS = 4000
const LOG_MAX = 60

function loadHost(): string {
  try {
    return localStorage.getItem(HOST_KEY) || ROBOT_AP.ip
  } catch {
    return ROBOT_AP.ip
  }
}

export const robot = reactive({
  host: loadHost(),
  port: 80,
  state: 'offline' as LinkState,
  error: '',
  ping: null as number | null,
  status: null as RobotStatus | null,
  /**
   * true si el navegador no puede leer las respuestas del robot (sin CORS ni
   * proxy). Los comandos se envían igual, pero no hay /api/status.
   */
  blind: false,
  connectedAt: 0,
  log: [] as LogEntry[],
})

let heartbeat = 0
let failures = 0

function cleanHost() {
  return robot.host.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '')
}

/** true si las peticiones pasan por el proxy de Vite (solo en desarrollo). */
function viaProxy() {
  const host = cleanHost()
  return import.meta.env.DEV && (host === ROBOT_AP.ip || host === ROBOT_AP.mdns) && robot.port === 80
}

function baseUrl() {
  if (viaProxy()) return '/robot'
  const host = cleanHost()
  return robot.port && robot.port !== 80 ? `http://${host}:${robot.port}` : `http://${host}`
}

function clock() {
  return new Date().toLocaleTimeString('es', { hour12: false })
}

function pushLog(entry: Omit<LogEntry, 'time'>) {
  robot.log.unshift({ time: clock(), ...entry })
  if (robot.log.length > LOG_MAX) robot.log.length = LOG_MAX
}

export class RobotError extends Error {
  constructor(
    message: string,
    public readonly status = 0,
  ) {
    super(message)
  }
}

interface RequestOptions {
  body?: string
  quiet?: boolean
  label?: string
}

const UNREACHABLE = 'No se pudo contactar al robot'
const TIMED_OUT = 'Sin respuesta (tiempo agotado)'

async function timedFetch(path: string, method: string, body: string | undefined, mode: RequestMode) {
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    return await fetch(baseUrl() + path, {
      method,
      body,
      mode,
      headers: body !== undefined ? { 'Content-Type': 'text/plain' } : undefined,
      signal: ctrl.signal,
      cache: 'no-store',
    })
  } catch (err) {
    throw new RobotError(ctrl.signal.aborted ? TIMED_OUT : UNREACHABLE, err instanceof TypeError ? -1 : 0)
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * Hace una petición al robot. En modo a ciegas `data` es `null` (respuesta
 * opaca: solo se sabe que el robot la recibió).
 */
async function request<T = unknown>(
  method: 'GET' | 'POST',
  path: string,
  opts: RequestOptions = {},
): Promise<{ data: T | null; ms: number }> {
  const started = performance.now()
  const label = opts.label ?? `${method.padEnd(4)} ${path}`
  if (!opts.quiet) pushLog({ dir: 'out', text: label })
  const elapsed = () => Math.round(performance.now() - started)

  const proxied = viaProxy()
  let res: Response | null = null
  try {
    if (robot.blind && !proxied) {
      await timedFetch(path, method, opts.body, 'no-cors')
      const ms = elapsed()
      if (!opts.quiet) pushLog({ dir: 'in', text: 'enviado (respuesta no legible)', ms })
      return { data: null, ms }
    }
    try {
      res = await timedFetch(path, method, opts.body, 'cors')
    } catch (err) {
      // TypeError sin proxy: puede ser que el robot sí respondió pero sin CORS.
      // Solo se reintenta en GET para no repetir un comando que ya llegó.
      if (!(err instanceof RobotError) || err.status !== -1 || proxied || method !== 'GET') throw err
      await timedFetch(path, method, opts.body, 'no-cors')
      robot.blind = true
      const ms = elapsed()
      pushLog({ dir: 'in', text: 'respuesta no legible: el firmware no envía CORS (modo a ciegas)', ms })
      return { data: null, ms }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : UNREACHABLE
    if (!opts.quiet) pushLog({ dir: 'err', text: msg })
    throw err instanceof RobotError ? err : new RobotError(msg)
  }

  const ms = elapsed()
  const text = await res.text()
  let data: unknown = text
  try {
    data = JSON.parse(text)
  } catch {
    /* respuesta en texto plano ("OK") */
  }
  if (!res.ok) {
    // El firmware solo responde 200/400/405/404; un 5xx viene del proxy de Vite
    // cuando el robot no está en la red.
    const msg =
      res.status >= 500
        ? UNREACHABLE
        : typeof data === 'object' && data && 'error' in data
          ? String((data as { error: unknown }).error)
          : `HTTP ${res.status}`
    if (!opts.quiet) pushLog({ dir: 'err', text: `${res.status}  ${msg}`, ms })
    throw new RobotError(msg, res.status)
  }
  if (!opts.quiet) pushLog({ dir: 'in', text: `${res.status}  ${text.slice(0, 80)}`, ms })
  return { data: data as T, ms }
}

/* ------------------------------------------------------------------ */
/*  Conexión                                                           */
/* ------------------------------------------------------------------ */

export function setHost(host: string, port = 80) {
  robot.host = host.trim() || ROBOT_AP.ip
  robot.port = Number.isFinite(port) && port > 0 ? port : 80
  robot.blind = false
  try {
    localStorage.setItem(HOST_KEY, robot.host)
  } catch {
    /* sin almacenamiento */
  }
}

/** Lee /api/status. Devuelve `null` en modo a ciegas. */
export async function fetchStatus(quiet = false): Promise<RobotStatus | null> {
  const { data, ms } = await request<RobotStatus>('GET', '/api/status', { quiet })
  robot.status = data
  robot.ping = ms
  return data
}

/** Mide la latencia con /api/status (el firmware no tiene ruta de ping). */
export async function ping(quiet = true): Promise<number> {
  const { ms } = await request('GET', '/api/status', { quiet })
  robot.ping = ms
  return ms
}

export async function connect(): Promise<boolean> {
  stopHeartbeat()
  robot.state = 'connecting'
  robot.error = ''
  try {
    await fetchStatus()
    robot.state = 'online'
    robot.connectedAt = Date.now()
    failures = 0
    startHeartbeat()
    return true
  } catch (err) {
    robot.state = 'offline'
    robot.status = null
    robot.ping = null
    robot.error = err instanceof Error ? err.message : UNREACHABLE
    return false
  }
}

export function disconnect() {
  stopHeartbeat()
  robot.state = 'offline'
  robot.status = null
  robot.ping = null
  robot.error = ''
  pushLog({ dir: 'out', text: 'Desconectado por el usuario' })
}

function startHeartbeat() {
  heartbeat = window.setInterval(async () => {
    try {
      await fetchStatus(true)
      failures = 0
    } catch {
      failures++
      if (failures >= 2) {
        stopHeartbeat()
        robot.state = 'offline'
        robot.error = 'Se perdió la conexión con el robot'
        pushLog({ dir: 'err', text: robot.error })
      }
    }
  }, HEARTBEAT_MS)
}

function stopHeartbeat() {
  window.clearInterval(heartbeat)
  heartbeat = 0
}

export const isOnline = () => robot.state === 'online'

/* ------------------------------------------------------------------ */
/*  Comandos                                                           */
/* ------------------------------------------------------------------ */

/** Movimientos continuos: siguen hasta que llega "stop". */
export type MoveCommand = 'forward' | 'backward' | 'left' | 'right'
/** Poses: se ejecutan una vez y el firmware limpia currentCommand al terminar. */
export type PoseCommand =
  | 'wave'
  | 'dance'
  | 'swim'
  | 'point'
  | 'pushup'
  | 'bow'
  | 'cute'
  | 'freaky'
  | 'worm'
  | 'shake'
  | 'shrug'
  | 'dead'
  | 'crab'
  | 'stand'
  | 'rest'

/**
 * Duración aproximada de cada pose en el firmware (movement-sequences.h):
 * suma de sus delayWithFace() más 20 ms por cada setServoAngle()
 * (motorCurrentDelay). Se usa en simulación y en modo a ciegas.
 */
export const POSE_MS: Record<PoseCommand, number> = {
  wave: 3700,
  dance: 4400,
  swim: 4200,
  point: 2300,
  pushup: 5800,
  bow: 4300,
  cute: 4300,
  freaky: 3400,
  worm: 4700,
  shake: 4200,
  shrug: 3200,
  dead: 450,
  crab: 4500,
  stand: 200,
  rest: 200,
}

export async function sendCommand(command: MoveCommand | PoseCommand | 'stop') {
  await request('POST', '/api/command', {
    body: JSON.stringify({ command }),
    label: `POST /api/command  ${command}`,
  })
}

export async function stopRobot() {
  await sendCommand('stop')
}

/**
 * Cambia la cara usando las animaciones que trae el firmware (face-bitmaps.h).
 *
 * Un comando solo con "face" no saca al robot del reposo (no llama exitIdle()),
 * y tras cualquier pose el parpadeo de reposo reemplaza la cara a los 3–7 s.
 * Por eso la cara va junto con un comando que loop() no reconoce ("face"):
 * handleApiCommand pone la cara y llama exitIdle() sin mover motores; luego
 * "stop" deja currentCommand vacío otra vez.
 */
export async function setRobotFace(face: string) {
  await request('POST', '/api/command', {
    body: JSON.stringify({ face, command: 'face' }),
    label: `POST /api/command  cara=${face}`,
  })
  await request('POST', '/api/command', { body: JSON.stringify({ command: 'stop' }), quiet: true })
}

/**
 * Espera a que el robot termine la pose en curso (currentCommand vacío).
 * En modo a ciegas espera `fallbackMs`. Se puede cancelar con `signal`.
 */
export async function waitUntilIdle(signal?: AbortSignal, fallbackMs = 3000, timeoutMs = 30000) {
  const pause = (ms: number) =>
    new Promise<void>((resolve) => {
      if (signal?.aborted) return resolve()
      const t = window.setTimeout(done, ms)
      function done() {
        window.clearTimeout(t)
        signal?.removeEventListener('abort', done)
        resolve()
      }
      signal?.addEventListener('abort', done, { once: true })
    })

  if (robot.blind) return pause(fallbackMs)
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (signal?.aborted) return
    try {
      const st = await fetchStatus(true)
      if (!st || !st.currentCommand) return
    } catch {
      /* un fallo aislado no corta la espera */
    }
    await pause(350)
  }
}
