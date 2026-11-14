// =====================================================================
//  SilkyOled.cpp — ver SilkyOled.h para el protocolo.
// =====================================================================
#include "SilkyOled.h"

// --- Simbolos que ya define main.cc (no se modifica ese archivo) --------
// Son variables y funciones globales de main.cc; aqui solo se declaran
// para poder usarlas desde esta unidad de compilacion.
extern WebServer server;
extern Adafruit_SSD1306 display;
extern String currentFaceName;
extern const unsigned char* const* currentFaceFrames;
extern uint8_t currentFaceFrameCount;
void recordInput();
void exitIdle();
void enterIdle();

// Instancia unica, ligada al servidor web y a la pantalla de main.cc.
SilkyOled silkyOled(server, display);

// El core de Arduino-ESP32 llama a initVariant() (simbolo "weak") dentro de
// initArduino(): despues de construir los objetos globales (server, display)
// y antes de setup(). Es el punto mas temprano y seguro para registrar rutas
// sin tocar main.cc: los handlers se ejecutan luego dentro de
// server.handleClient(), es decir, en la misma tarea que loop(), asi que no
// hay carreras con la pantalla ni con el I2C.
//
// Si tu placa ya define initVariant() (el enlazador avisaria "multiple
// definition of initVariant"), borra esta funcion y llama a
// silkyOled.begin() desde setup().
extern "C" void initVariant() {
  silkyOled.begin();
}

// ---------------------------------------------------------------------

static const char* const FACE_CUSTOM = "custom";

SilkyOled::SilkyOled(WebServer& server, Adafruit_SSD1306& display)
    : _server(server), _display(display) {
  memset(_buffer, 0, sizeof(_buffer));
}

void SilkyOled::begin() {
  if (_started) return;
  _started = true;

  // Agrega Access-Control-Allow-Origin/Methods/Headers a todas las respuestas.
  _server.enableCORS(true);

  // Respuestas a preflight. Se registran antes que las rutas de main.cc,
  // y como el WebServer revisa los handlers en orden, una peticion OPTIONS
  // llega aqui y los POST/GET siguen yendo a sus handlers originales.
  static const char* const preflightPaths[] = {
    "/api/oled", "/api/oled/clear", "/api/ping", "/api/command", "/api/status",
  };
  for (const char* path : preflightPaths) {
    _server.on(path, HTTP_OPTIONS, [this]() { handlePreflight(); });
  }

  _server.on("/api/oled", HTTP_POST, [this]() { handleImage(); });
  _server.on("/api/oled/clear", HTTP_POST, [this]() { handleClear(); });
  _server.on("/api/ping", HTTP_GET, [this]() { handlePing(); });
}

void SilkyOled::show(const uint8_t* bitmap) {
  memcpy(_buffer, bitmap, BYTES);

  // Detener todo lo que podria redibujar la pantalla desde loop():
  //  - exitIdle()      -> apaga el parpadeo automatico.
  //  - recordInput()   -> oculta el texto de WiFi que se desplaza.
  //  - frames = null   -> updateAnimatedFace() deja de avanzar cuadros, y
  //                       setFace() vuelve a funcionar normal en cuanto el
  //                       firmware pida otra cara (su "early return" exige
  //                       frames != nullptr).
  exitIdle();
  recordInput();
  currentFaceFrames = nullptr;
  currentFaceFrameCount = 0;
  currentFaceName = FACE_CUSTOM;
  _active = true;

  _display.clearDisplay();
  _display.drawBitmap(0, 0, _buffer, WIDTH, HEIGHT, SSD1306_WHITE);
  _display.display();
}

void SilkyOled::release() {
  _active = false;
  enterIdle();  // cara "idle" con parpadeo, igual que tras un movimiento
}

bool SilkyOled::active() const {
  // Si el firmware cambio de cara por su cuenta, la imagen ya no esta.
  return _active && currentFaceFrames == nullptr && currentFaceName == FACE_CUSTOM;
}

static int8_t hexNibble(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'a' && c <= 'f') return c - 'a' + 10;
  if (c >= 'A' && c <= 'F') return c - 'A' + 10;
  return -1;
}

bool SilkyOled::parseHex(const String& hex, uint8_t* out) {
  size_t count = 0;
  int8_t high = -1;
  for (unsigned int i = 0; i < hex.length(); i++) {
    char c = hex[i];
    if (c == ' ' || c == '\n' || c == '\r' || c == '\t') continue;
    int8_t v = hexNibble(c);
    if (v < 0) return false;
    if (high < 0) {
      high = v;
    } else {
      if (count >= BYTES) return false;  // demasiados datos
      out[count++] = (uint8_t)((high << 4) | v);
      high = -1;
    }
  }
  return count == BYTES && high < 0;
}

void SilkyOled::handleImage() {
  String body = _server.arg("plain");
  // Se decodifica en un bufer temporal para no dejar la pantalla a medias
  // si el cuerpo llega mal.
  uint8_t incoming[BYTES];
  if (!parseHex(body, incoming)) {
    sendError(400, "Se esperaban 2048 caracteres hexadecimales (1024 bytes)");
    return;
  }
  show(incoming);
  _server.send(200, "application/json", "{\"status\":\"ok\",\"bytes\":1024}");
}

void SilkyOled::handleClear() {
  release();
  _server.send(200, "application/json", "{\"status\":\"ok\"}");
}

void SilkyOled::handlePing() {
  String json = "{\"pong\":true,\"oled\":true,\"uptime\":";
  json += String(millis());
  json += ",\"custom\":";
  json += active() ? "true" : "false";
  json += "}";
  _server.send(200, "application/json", json);
}

void SilkyOled::handlePreflight() {
  // Chrome pide este encabezado cuando una pagina en localhost habla con
  // una IP de red local (Private/Local Network Access).
  _server.sendHeader("Access-Control-Allow-Private-Network", "true");
  _server.sendHeader("Access-Control-Max-Age", "600");
  _server.send(204);
}

void SilkyOled::sendError(int code, const char* message) {
  String json = "{\"error\":\"";
  json += message;
  json += "\"}";
  _server.send(code, "application/json", json);
}
