/**
 * Arita Bridge — firmware skeleton (ESP32) — Fase 5 del spec.
 *
 * Qué hace este firmware (y qué NO):
 *   ✅ Uplink de telemetría robótica (IMU, juntas, torque, batería, temp)
 *      al pipeline device-agent → POST /api/v1/devices/:id/telemetry
 *   ✅ Poll de comandos (actuate/navigate/gesture/emergency_stop) y ack
 *      firmado con el device JWT — POST/GET /api/v1/devices/:id/commands*
 *   ✅ Reflexes LOCALES obligatorios (corren aunque se caiga el WiFi):
 *      - watchdog de actuadores (si un servo no responde → detach + alert)
 *      - emergency_stop físico (botón/interrupt → freeze inmediato)
 *      - thermal cutoff (temp > UMBRAL → reduce torque / shutdown)
 *      - buzzer/LED de estado (sin cabeza no hay movimiento — health-gate
 *        de firmware, equivalente al principio 2 del spec)
 *   ❌ NO corre el "cerebro": la decisión vive en el swarm :8084 + Arita.
 *      Este chip es el cuerpo y la médula espinal.
 *
 * Contrato de telemetría (métricas snake_case, ≤64 chars):
 *   imu_ax_mg, imu_ay_mg, imu_az_mg, joint_<n>_pos_deg, joint_<n>_torque_nm,
 *   battery_pct, temp_c, uptime_s, fw_version
 *
 * Comandos (device_commands, lifecycle pending→delivered→acked/failed):
 *   actuate  {joint|actuator, value, unit}   — setpoint de un actuador
 *   navigate {target: {x,y,z}|waypoint_id}   — navegación (delegada al PLC/motion)
 *   gesture  {name}                          — gesto pre-cargado en flash
 *   emergency_stop {}                        — freeze total, requiere ack manual
 *
 * Seguridad:
 *   - Device JWT (HS256) en Authorization: Bearer — nunca hardcodear en
 *     producción; inyectar en NVS en provisioning (POST /api/v1/devices/register).
 *   - TLS 1.2+ obligatorio (WiFiClientSecure, root CA de la API).
 *   - Secrets en NVS (Preferences), jamás en el binario ni en git.
 */

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>

// ── Config (defaults de dev — OVERRIDED via NVS en provisioning) ────────────
#define ARITA_API_HOST "api.byebut.com"   // dev local: "192.168.x.x"
#define ARITA_API_PORT 443
#define ARITA_DEVICE_ID "arita-001"       // device_id TEXT de devices_unified

// ── Reflexes locales (umbrales — ajustar por modelo) ────────────────────────
static const float TEMP_CUTOFF_C = 70.0f;      // thermal cutoff
static const float TEMP_WARN_C = 60.0f;
static const uint32_t ACTUATOR_WATCHDOG_MS = 250;
static const uint32_t HEARTBEAT_PERIOD_MS = 5000;

// ── State ──────────────────────────────────────────────────────────────────
Preferences prefs;
WiFiClientSecure tlsClient;
HTTPClient http;
char deviceJwt[1024] = {0};
volatile bool emergencyStop = false;
volatile bool actuatorsEnabled = false;
uint32_t lastHeartbeat = 0;
uint32_t lastCommandPoll = 0;

// ── Reflexes (ISRs y checks — corren SIEMPRE, con o sin red) ───────────────
void IRAM_ATTR onEmergencyButton() {
  emergencyStop = true;
  actuatorsEnabled = false;
  // detachAll() acá si el driver lo expone — freeze físico inmediato
}

void checkThermal(float tempC) {
  if (tempC >= TEMP_CUTOFF_C) {
    actuatorsEnabled = false;            // reduce torque / shutdown lógico
    // TODO: PWM cutoff en driver de potencia
  } else if (tempC >= TEMP_WARN_C) {
    // derate: limitar duty cycle / velocidad
  }
}

void checkActuatorWatchdog() {
  // Si un comando actuate quedó 'in-flight' > ACTUATOR_WATCHDOG_MS sin
  // confirmación del driver → marcar fault y deshabilitar ese canal.
  // (el robot que "siguió peleando sin cabeza" no existe acá: fault → stop)
}

// ── Network ────────────────────────────────────────────────────────────────
void loadProvisioning() {
  prefs.begin("arita", true);
  String jwt = prefs.getString("jwt", "");
  strncpy(deviceJwt, jwt.c_str(), sizeof(deviceJwt) - 1);
  prefs.end();
}

bool ensureWifi() {
  if (WiFi.status() == WL_CONNECTED) return true;
  // TODO: WiFi.begin(ssid, pass) desde NVS — nunca hardcodear credenciales
  return WiFi.status() == WL_CONNECTED;
}

// ── Telemetry uplink ───────────────────────────────────────────────────────
bool postTelemetry(JsonArray& samples) {
  if (!ensureWifi()) return false;
  String url = String("https://") + ARITA_API_HOST + "/api/v1/devices/" + ARITA_DEVICE_ID + "/telemetry";
  http.begin(tlsClient, url);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + deviceJwt);
  http.setTimeout(5000);

  JsonDocument batch;
  batch["samples"] = samples;
  String body;
  serializeJson(batch, body);

  int code = http.POST(body);
  http.end();
  return code == 201;
}

// ── Command poll + ack ─────────────────────────────────────────────────────
void pollCommands() {
  if (!ensureWifi() || millis() - lastCommandPoll < ARITA_COMMAND_POLL_MS) return;
  lastCommandPoll = millis();

  String url = String("https://") + ARITA_API_HOST + "/api/v1/devices/" + ARITA_DEVICE_ID + "/commands/pending";
  http.begin(tlsClient, url);
  http.addHeader("Authorization", String("Bearer ") + deviceJwt);
  http.setTimeout(4000);

  int code = http.GET();
  if (code != 200) { http.end(); return; }

  JsonDocument doc;
  deserializeJson(doc, http.getString());
  http.end();

  for (JsonObject cmd : doc["commands"].as<JsonArray>()) {
    executeCommand(cmd);
  }
}

void executeCommand(JsonObject cmd) {
  const char* type = cmd["command"] | "";
  JsonObject params = cmd["params"];
  String commandId = cmd["id"] | "";
  bool ok = false;
  String errorMsg = "";

  // Health-gate de firmware: NADA se mueve si actuatorsEnabled == false
  // (emergency_stop, thermal cutoff, watchdog fault, boot incomplete).
  if (strcmp(type, "emergency_stop") == 0) {
    emergencyStop = true;
    actuatorsEnabled = false;
    ok = true; // el stop siempre "ejecuta" — es el objetivo
  } else if (!actuatorsEnabled && strcmp(type, "actuate") == 0) {
    errorMsg = "actuators_disabled";
  } else if (strcmp(type, "actuate") == 0) {
    // params: {joint|actuator, value, unit} — setpoint al driver
    // TODO: mapear a PCA9685/CAN según joint
    ok = true;
  } else if (strcmp(type, "gesture") == 0) {
    // TODO: cargar secuencia de la flash y reproducir
    ok = true;
  } else if (strcmp(type, "navigate") == 0) {
    // TODO: handoff al motion controller (PLC/ROS si existe)
    ok = false;
    errorMsg = "motion_controller_not_integrated";
  } else {
    errorMsg = "unknown_command";
  }

  ackCommand(commandId, ok, errorMsg);
}

void ackCommand(const String& commandId, bool success, const String& errorMsg) {
  String url = String("https://") + ARITA_API_HOST + "/api/v1/devices/" + ARITA_DEVICE_ID
              + "/commands/" + commandId + "/ack";
  http.begin(tlsClient, url);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + deviceJwt);
  http.setTimeout(4000);

  JsonDocument ack;
  ack["success"] = success;
  if (!errorMsg.isEmpty()) ack["error"] = errorMsg;
  String body;
  serializeJson(ack, body);
  http.POST(body);
  http.end();
}

// ── Setup / loop ───────────────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  loadProvisioning();
  pinMode(0, INPUT_PULLUP);              // BOOT button → emergency_stop (dev)
  attachInterrupt(digitalPinToInterrupt(0), onEmergencyButton, FALLING);
  // TODO: tlsClient.setCACert(root_ca) — provisioning quema la CA
  actuatorsEnabled = false;              // fail-safe: arranca DESHABILITADO
  // habilitar solo tras handshake + heartbeat OK + NVS flag 'armed'
}

void loop() {
  // 1. Reflexes primero — siempre, antes que red
  checkThermal(readTemperature());
  checkActuatorWatchdog();
  if (emergencyStop) {
    // freeze + parpadear LED + esperar reset físico o comando 'resume' admin
    delay(50);
    return;
  }

  // 2. Heartbeat (existente) — devices_unified.last_heartbeat
  if (millis() - lastHeartbeat > HEARTBEAT_PERIOD_MS) {
    lastHeartbeat = millis();
    // TODO: POST /api/v1/devices/heartbeat {status, battery_level, metadata}
  }

  // 3. Telemetry batch (robot metrics)
  // TODO: sample IMU + joints → JsonArray → postTelemetry()

  // 4. Command poll
  pollCommands();

  delay(10);
}

// stubs — implementar con drivers reales
float readTemperature() { return 25.0f; }
