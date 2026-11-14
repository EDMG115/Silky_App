# Silky

App web (Vue 3 + Vite) para programar con bloques al robot Silky (firmware Sesame).

## Conectar con el robot

1. Enciende el robot: crea la red WiFi **`Sesame-Controller`** (clave `12345678`).
2. Une la computadora a esa red.
3. Abre la app (`npm run dev` → http://localhost:5173). Se conecta sola a `192.168.4.1`;
   si no, ve a **Conexión** y pulsa *Conectar*.

El robot necesita el firmware con `code/SilkyOled.cpp` (activa CORS y la ruta `/api/oled`).
Sin él, el navegador no puede leer las respuestas del robot.

La app debe servirse por **http** (localhost o la red local): una página https no puede
hablar con `http://192.168.4.1` (contenido mixto).

## Módulos

- `src/lib/robot.ts` — cliente HTTP del robot (estado, comandos, latencia, registro).
- `src/lib/oled.ts` — conversión de imagen / texto a mapa de bits SSD1306 de 1024 bytes.
- `src/lib/faces.ts` — caras del firmware y galería de imágenes (localStorage).
- `src/lib/blockly/silky-blocks.ts` — tema, bloques, paleta y generador de código.
- `src/lib/blockly/runtime.ts` — ejecuta el programa (con robot o en simulación).

## Bloques

| Categoría   | Bloques |
|-------------|---------|
| Eventos     | al iniciar |
| Movimiento  | caminar adelante/atrás N s · girar N s · hacer (saludar, bailar…) · ponerse de pie / descansar · esperar · detener |
| Cara        | mostrar cara · mostrar texto · mostrar imagen (galería) |
| Sensores    | segundos desde el inicio |
| Lógica      | si / si no · comparar · y/o · no · verdadero/falso |
| Ciclos      | repetir N veces · mientras |
| Números     | número · aritmética · aleatorio |
| Texto, Variables, Funciones | estándar de Blockly (funciones sin retorno) |

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Vue (Official)](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Recommended Browser Setup

- Chromium-based browsers (Chrome, Edge, Brave, etc.):
  - [Vue.js devtools](https://chromewebstore.google.com/detail/vuejs-devtools/nhdogjmejiglipccpnnnanhbledajbpd)
  - [Turn on Custom Object Formatter in Chrome DevTools](http://bit.ly/object-formatters)
- Firefox:
  - [Vue.js devtools](https://addons.mozilla.org/en-US/firefox/addon/vue-js-devtools/)
  - [Turn on Custom Object Formatter in Firefox DevTools](https://fxdx.dev/firefox-devtools-custom-object-formatters/)

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) to make the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vite.dev/config/).

## Project Setup

```sh
npm install
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Type-Check, Compile and Minify for Production

```sh
npm run build
```
