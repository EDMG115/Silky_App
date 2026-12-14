# Silky

App web (Vue 3 + Vite) para programar con bloques al robot Silky (firmware Sesame).

## Conectar con el robot

1. Enciende el robot: crea la red WiFi **`Silky-Controller`** (clave `carrier04`).
2. Une la computadora a esa red.
3. Abre la app (`npm run dev` → http://localhost:5173). Se conecta sola a `192.168.4.1`;
   si no, ve a **Conexión** y pulsa *Conectar*.

El robot usa el firmware de `code/sesame-firmware-main` tal cual (la app se adapta a él):

- Rutas: `GET /api/status` y `POST /api/command` (`{"command": …}` o `{"face": …}`).
- El firmware **no envía CORS**. Con `npm run dev` las peticiones pasan por el proxy de Vite
  (`/robot` → `http://192.168.4.1`) y todo funciona. Servida de otra forma, la app entra en
  *modo a ciegas*: los comandos llegan (`no-cors`), pero no se lee `/api/status` y la duración
  de las poses se estima.
- La pantalla solo muestra las caras de `face-bitmaps.h`: no hay forma de enviarle imágenes
  ni texto. Esos bloques ya no están en la paleta (los programas viejos los corren solo en la
  vista previa).
- Si cambia `face-bitmaps.h`, regenera las caras de la app con
  `node scripts/extract-faces.mjs`.

La app debe servirse por **http** (localhost o la red local): una página https no puede
hablar con `http://192.168.4.1` (contenido mixto).

## Módulos

- `src/lib/robot.ts` — cliente HTTP del robot (estado, comandos, latencia, registro).
- `src/lib/oled.ts` — mapas de bits SSD1306 de 1024 bytes (vista previa).
- `src/lib/faces.ts` — caras del firmware (catálogo, fps) y galería local de imágenes.
- `src/lib/firmware-faces.ts` — mapas de bits extraídos de `face-bitmaps.h` (generado).
- `src/lib/blockly/silky-blocks.ts` — tema, bloques, paleta y generador de código.
- `src/lib/blockly/runtime.ts` — ejecuta el programa (con robot o en simulación).

## Bloques

| Categoría   | Bloques |
|-------------|---------|
| Eventos     | al iniciar |
| Movimiento  | caminar adelante/atrás N s · girar N s · hacer (saludar, bailar…) · ponerse de pie / descansar · esperar · detener |
| Cara        | mostrar cara (caras del firmware) |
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
