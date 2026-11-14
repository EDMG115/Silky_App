#pragma once
// =====================================================================
//  SilkyOled — imagenes personalizadas en la SSD1306 desde la app Silky
// =====================================================================
//  Clase independiente: NO requiere modificar main.cc. Basta con dejar
//  SilkyOled.h y SilkyOled.cpp en la misma carpeta que main.cc; el
//  compilador los enlaza solos (ver SilkyOled.cpp, initVariant()).
//
//  Formato del mapa de bits (el mismo de Adafruit_GFX::drawBitmap):
//    - 128 x 64 pixeles, 1 bit por pixel  -> 1024 bytes.
//    - Fila por fila: 64 filas de 16 bytes.
//    - Dentro de cada byte el bit 7 (MSB) es el pixel mas a la izquierda.
//    - Bit en 1 = pixel encendido.
//
//  Rutas HTTP que agrega (en el mismo servidor del puerto 80):
//    POST /api/oled        cuerpo: 2048 caracteres hexadecimales (text/plain)
//                          -> dibuja la imagen y detiene la animacion de la cara
//    POST /api/oled/clear  -> quita la imagen y vuelve a la cara "idle"
//    GET  /api/ping        -> {"pong":true,"oled":true,"uptime":<ms>}
//  Ademas activa CORS en TODO el servidor (incluidas las rutas de main.cc)
//  para que la app web pueda leer las respuestas del robot.
//
//  Se usa text/plain + hexadecimal a proposito: es una "peticion simple"
//  para el navegador (no hay preflight OPTIONS) y el WebServer de ESP32
//  guarda el cuerpo en server.arg("plain") sin cortarlo en bytes 0x00.
// =====================================================================

#include <Arduino.h>
#include <WebServer.h>
#include <Adafruit_SSD1306.h>

class SilkyOled {
public:
  static constexpr uint16_t WIDTH = 128;
  static constexpr uint16_t HEIGHT = 64;
  static constexpr size_t BYTES = (WIDTH * HEIGHT) / 8;  // 1024

  SilkyOled(WebServer& server, Adafruit_SSD1306& display);

  // Registra las rutas y activa CORS. Se llama automaticamente antes de
  // setup(); llamarla otra vez no hace nada.
  void begin();

  // Dibuja un mapa de bits de BYTES bytes y congela la animacion de la cara
  // hasta que el firmware cambie de cara (movimiento, /api/command, etc.).
  void show(const uint8_t* bitmap);

  // Quita la imagen y devuelve el robot a su cara de reposo.
  void release();

  // true mientras la imagen personalizada siga en pantalla.
  bool active() const;

  // Convierte texto hexadecimal (se ignoran espacios y saltos de linea) a
  // exactamente BYTES bytes. Devuelve false si el formato no es valido.
  static bool parseHex(const String& hex, uint8_t* out);

private:
  void handleImage();
  void handleClear();
  void handlePing();
  void handlePreflight();
  void sendError(int code, const char* message);

  WebServer& _server;
  Adafruit_SSD1306& _display;
  uint8_t _buffer[BYTES];
  bool _active = false;
  bool _started = false;
};

extern SilkyOled silkyOled;
