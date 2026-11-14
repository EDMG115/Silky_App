# Firmware de Silky (Sesame + SilkyOled)

`main.cc` es el firmware original del Sesame **y no se modifica**. Para que la app pueda
mandar imágenes a la pantalla se agregó una clase aparte:

| Archivo          | Qué hace |
|------------------|----------|
| `SilkyOled.h`    | Declaración de la clase y protocolo. |
| `SilkyOled.cpp`  | Rutas HTTP nuevas, CORS y dibujo en la SSD1306. |

Basta con dejar los dos archivos en la misma carpeta que `main.cc` (o en `src/` con
PlatformIO) y compilar. No hace falta ningún `#include` ni llamada en `main.cc`: la clase se
registra sola desde `initVariant()`, un gancho *weak* del core Arduino-ESP32 que se ejecuta
antes de `setup()`.

> Si al enlazar aparece `multiple definition of initVariant` (tu placa ya la usa), borra esa
> función en `SilkyOled.cpp` y llama a `silkyOled.begin();` al inicio de `setup()`.

## Rutas que agrega

| Método | Ruta              | Cuerpo / respuesta |
|--------|-------------------|--------------------|
| POST   | `/api/oled`       | 2048 caracteres hex (1024 bytes) en `text/plain` → `{"status":"ok","bytes":1024}` |
| POST   | `/api/oled/clear` | Quita la imagen y vuelve a la cara `idle`. |
| GET    | `/api/ping`       | `{"pong":true,"oled":true,"uptime":ms,"custom":bool}` |
| OPTIONS| `/api/*`          | Respuesta de *preflight* (CORS / Private Network Access). |

También activa `server.enableCORS(true)`, así la app web puede leer las respuestas de las
rutas originales (`/api/status`, `/api/command`).

## Formato del mapa de bits

El de `Adafruit_GFX::drawBitmap`: 128 × 64, 1 bit por píxel, fila por fila (16 bytes por
fila), bit 7 = píxel de la izquierda, `1` = encendido.

Mientras la imagen está en pantalla se congela la animación de la cara. En cuanto el
firmware cambia de cara (un movimiento, `{"face":"happy"}`, etc.) la imagen se reemplaza.

## Red

El robot crea la red **`Sesame-Controller`** (clave `12345678`) y responde en
`http://192.168.4.1`. La app se conecta ahí por WiFi; el Bluetooth no se usa.
