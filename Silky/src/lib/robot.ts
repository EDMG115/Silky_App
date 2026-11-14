/**
 * Cliente HTTP del robot (firmware Sesame + clase SilkyOled).
 *
 * El robot crea su propia red WiFi:  SSID "Sesame-Controller"  ·  clave "12345678"
 * y responde en http://192.168.4.1 (puerto 80). La computadora debe unirse a esa
 * red antes de conectar desde la app.
 *
 * Todas las peticiones POST usan `Content-Type: text/plain` para que el navegador
 * las trate como "peticiones simples" (sin preflight OPTIONS). El firmware lee el
 * cuerpo igual con `server.arg("plain")`.
 */
import { reactive } from 'vue'

export const ROBOT_AP = {
  ssid: 'Sesame-Controller',
  password: '12345678',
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
  /** true si el firmware incluye SilkyOled (responde /api/ping). */
  oled: false,
  uptimeMs: 0,
  connectedAt: 0,
  log: [] as LogEntry[],
})

let heartbeat = 0
let failures = 0

function baseUrl() {
  const host = robot.host.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '')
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

async function request<T = unknown>(
  method: 'GET' | 'POST',
  path: string,
  opts: RequestOptions = {},
): Promise<{ data: T; ms: number }> {
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  const started = performance.now()
  const label = opts.label ?? `${method.padEnd(4)} ${path}`
  if (!opts.quiet) pushLog({ dir: 'out', text: label })
  try {
    const res = await fetch(baseUrl() + path, {
      method,
      body: opts.body,
      headers: opts.body !== undefined ? { 'Content-Type': 'text/plain' } : undefined,
      signal: ctrl.signal,
      cache: 'no-store',
    })
    const ms = Math.round(performance.now() - started)
    const text = await res.text()
    let data: unknown = text
    try {
      data = JSON.parse(text)
    } catch {
      /* respuesta en texto plano ("OK") */
    }
    if (!res.ok) {
      const msg =
        typeof data === 'object' && data && 'error' in data
          ? String((data as { error: unknown }).error)
          : `HTTP ${res.status}`
      if (!opts.quiet) pushLog({ dir: 'err', text: `${res.status}  ${msg}`, ms })
      throw new RobotError(msg, res.status)
    }
    if (!opts.quiet) pushLog({ dir: 'in', text: `${res.status}  ${text.slice(0, 80)}`, ms })
    return { data: data as T, ms }
  } catch (err) {
    if (err instanceof RobotError) throw err
    const msg =
      ctrl.signal.aborted ? 'Sin respuesta (tiempo agotado)' : 'No se pudo contactar al robot'
    if (!opts.quiet) pushLog({ dir: 'err', text: msg })
    throw new RobotError(msg)
  } finally {
    window.clearTimeout(timer)
  }
}

/* ------------------------------------------------------------------ */
/*  Conexión                                                           */
/* ------------------------------------------------------------------ */

export function setHost(host: string, port = 80) {
  robot.host = host.trim() || ROBOT_AP.ip
  robot.port = Number.isFinite(port) && port > 0 ? port : 80
  try {
    localStorage.setItem(HOST_KEY, robot.host)
  } catch {
    /* sin almacenamiento */
  }
}

export async function fetchStatus(quiet = false): Promise<RobotStatus> {
  const { data, ms } = await request<RobotStatus>('GET', '/api/status', { quiet })
  robot.status = data
  robot.ping = ms
  return data
}

/** Mide la latencia. Usa /api/ping (SilkyOled) o, si no existe, /api/status. */
export async function ping(quiet = true): Promise<number> {
  if (robot.oled) {
    const { data, ms } = await request<{ uptime?: number }>('GET', '/api/ping', { quiet })
    if (typeof data.uptime === 'number') robot.uptimeMs = data.uptime
    robot.ping = ms
    return ms
  }
  const { ms } = await request('GET', '/api/status', { quiet })
  robot.ping = ms
  return ms
}

async function detectOled() {
  try {
    const { data } = await request<{ oled?: boolean; uptime?: number }>('GET', '/api/ping', {
      quiet: true,
    })
    robot.oled = Boolean(data.oled)
    if (typeof data.uptime === 'number') robot.uptimeMs = data.uptime
  } catch {
    robot.oled = false
  }
}

export async function connect(): Promise<boolean> {
  stopHeartbeat()
  robot.state = 'connecting'
  robot.error = ''
  try {
    await fetchStatus()
    await detectOled()
    robot.state = 'online'
    robot.connectedAt = Date.now()
    failures = 0
    startHeartbeat()
    return true
  } catch (err) {
    robot.state = 'offline'
    robot.status = null
    robot.ping = null
    robot.error =
      err instanceof Error ? err.message : 'No se pudo contactar al robot'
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

export async function sendCommand(command: MoveCommand | PoseCommand | 'stop') {
  await request('POST', '/api/command', {
    body: JSON.stringify({ command }),
    label: `POST /api/command  ${command}`,
  })
}

export async function stopRobot() {
  await sendCommand('stop')
}

/** Cambia la cara usando las animaciones que trae el firmware. */
export async function setRobotFace(face: string) {
  await request('POST', '/api/command', {
    body: JSON.stringify({ face }),
    label: `POST /api/command  cara=${face}`,
  })
}

/** Envía un mapa de bits SSD1306 de 1024 bytes (requiere SilkyOled). */
export async function showBitmap(bitmap: Uint8Array) {
  if (bitmap.length !== 1024) throw new RobotError('El mapa de bits debe medir 1024 bytes')
  let hex = ''
  for (const byte of bitmap) hex += byte.toString(16).padStart(2, '0')
  await request('POST', '/api/oled', { body: hex, label: 'POST /api/oled  1024 bytes' })
}

export async function clearBitmap() {
  await request('POST', '/api/oled/clear', { body: '' })
}

/**
 * Espera a que el robot termine la pose en curso (currentCommand vacío).
 * Se puede cancelar con `signal`.
 */
export async function waitUntilIdle(signal?: AbortSignal, timeoutMs = 30000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (signal?.aborted) return
    try {
      const st = await fetchStatus(true)
      if (!st.currentCommand) return
    } catch {
      /* un fallo aislado no corta la espera */
    }
    await new Promise((r) => window.setTimeout(r, 350))
  }
}
