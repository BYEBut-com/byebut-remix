/**
 * ByeBut Backend – Device Agent Contract Types
 *
 * Estos tipos reflejan los structs Rust en rust-device-agent/src/comm.rs.
 * Cualquier cambio en el wire format debe reflejarse en ambos lados.
 *
 * Canonical signature message (UTF-8 bytes fed to Ed25519):
 *   device_id + "|" + timestamp_unix_ms + "|" + nonce + "|" + sha256(telemetry_json)
 *
 * telemetry_json = JSON con keys en orden lexicográfico (coincide con la salida
 * de Rust serde_json::json!({}) con keys ordenadas).
 */

// ---------------------------------------------------------------------------
// Comandos padre → agente
// ---------------------------------------------------------------------------

/** Conjunto cerrado de tipos de comando (debe coincidir con el CHECK en SQL).
 *  Incluye los verbos de actuación de Arita (migration 20261219000002):
 *  actuate {joint|actuator,value,unit}, navigate {target}, gesture {name},
 *  emergency_stop {} — docs/ARITA_SPEC.md §Fase 3. */
export type DeviceCommandType =
  | 'pause'
  | 'resume'
  | 'set_curfew'
  | 'unlock'
  | 'reboot'
  | 'shutdown'
  | 'lock'
  | 'screenshot'
  | 'restart_agent'
  | 'update_config'
  | 'custom'
  | 'actuate'
  | 'navigate'
  | 'gesture'
  | 'emergency_stop';

/**
 * Comando pendiente que el backend entrega al agente en la respuesta del heartbeat.
 * El agente lo ejecuta y confirma con POST .../commands/:id/ack.
 */
export interface PendingCommand {
  /** ID del comando (generado por Supabase) */
  id: string;
  /** Tipo de operación a ejecutar (reboot, shutdown, lock, unlock, screenshot, etc.) */
  command: DeviceCommandType;
  /** Parámetros específicos del tipo (p.ej. { "until": "2026-08-01T22:00:00Z" } para lock) */
  params: Record<string, unknown>;
  /** ISO-8601 — cuándo el padre encoló el comando */
  created_at: string;
}

// ---------------------------------------------------------------------------
// Inbound (device → backend)
// ---------------------------------------------------------------------------

/**
 * Telemetría embebida en cada heartbeat.
 * Las keys deben estar en orden lexicográfico al calcular sha256(telemetry_json).
 */
export interface HeartbeatTelemetry {
  /** Versión semántica del binario del agente en ejecución */
  agent_version: string;
  /** Contexto opcional de actividad detectado localmente */
  current_activity?: string;
  /** IDs de comandos que el dispositivo aún no ha podido ackear */
  pending_commands: string[];
  /** Resumen opcional y acotado del contenido visible */
  screen_content_summary?: string;
  /** EnforcementStatus en string: "Active" | "Paused" | "Locked" */
  status: string;
}

/**
 * Body completo del POST de heartbeat enviado por el agente.
 *
 * POST /api/child-devices/:device_id/heartbeat
 */
export interface SignedHeartbeatRequest {
  /** UUID del dispositivo, debe coincidir con el param :device_id */
  device_id: string;
  /** Unix epoch en milisegundos (i64 en Rust) */
  timestamp: number;
  /** 32 bytes aleatorios en hex (64 chars) */
  nonce: string;
  /** Payload de telemetría — se incluye verbatim en el body y se hashea para firmar */
  telemetry: HeartbeatTelemetry;
  /** Firma Ed25519 del mensaje canónico, hex (128 chars) */
  signature: string;
  /** SHA-256 del unlock token actual, si el dispositivo lo posee */
  current_token_hash?: string;
}

// ---------------------------------------------------------------------------
// Command Acknowledgment (device → backend)
// ---------------------------------------------------------------------------

/**
 * Body del POST enviado por el agente para confirmar ejecución de un comando.
 *
 * POST /api/child-devices/:device_id/commands/:command_id/ack
 *
 * Canonical signature message (UTF-8):
 *   device_id + "|" + timestamp_unix_ms + "|" + nonce + "|" + command_id + "|" + status + "|" + sha256(error_msg)
 */
export interface SignedAckRequest {
  /** UUID del dispositivo */
  device_id: string;
  /** Unix epoch en milisegundos */
  timestamp: number;
  /** 32 bytes aleatorios en hex (64 chars) */
  nonce: string;
  /** "applied" | "failed" */
  status: 'applied' | 'failed';
  /** Mensaje de error si status = "failed", null/undefined si exitoso */
  error?: string | null;
  /** ISO-8601 — cuándo el agente ejecutó el comando */
  applied_at: string;
  /** Firma Ed25519 del mensaje canónico, hex (128 chars) */
  signature: string;
}

// ---------------------------------------------------------------------------
// Códigos de error del endpoint de heartbeat
// ---------------------------------------------------------------------------

export type HeartbeatErrorCode =
  | 'UNAUTHORIZED_SIGNATURE' // Verificación Ed25519 fallida
  | 'TIMESTAMP_SKEW' // |now - timestamp| > 60 s
  | 'NONCE_REPLAY' // nonce ya visto en los últimos 5 minutos
  | 'DEVICE_NOT_FOUND'
  | 'MISSING_PUBLIC_KEY'; // El device aún no tiene public_key registrada

/**
 * Códigos de error del endpoint de ack
 */
export type AckErrorCode =
  | 'UNAUTHORIZED_SIGNATURE' // Verificación Ed25519 fallida
  | 'TIMESTAMP_SKEW' // |now - timestamp| > 60 s
  | 'NONCE_REPLAY' // nonce ya visto en los últimos 5 minutos
  | 'MISSING_PUBLIC_KEY' // El device aún no tiene public_key registrada
  | 'INVALID_BODY' // Body malformado
  | 'COMMAND_NOT_FOUND'; // Comando no existe o ya fue acked

// ---------------------------------------------------------------------------
// Outbound (backend → device)
// ---------------------------------------------------------------------------

/**
 * Respuesta exitosa de heartbeat (HTTP 200, status "allowed").
 */
export interface HeartbeatAllowedResponse {
  /** Siempre true en respuestas exitosas */
  ok: true;
  /** ISO-8601 — hora del servidor en el momento de procesar el heartbeat */
  server_time: string;
  status: 'allowed';
  /** Nuevo unlock token de corta vida (plaintext; el agente lo hashea para el próximo heartbeat) */
  token?: string;
  /** ISO-8601 — expiración del unlock token */
  expires_at?: string;
  /** ISO-8601 — cuándo se registró este heartbeat */
  last_heartbeat_at: string;
  /** Minutos de pantalla hoy (puede ser 0) */
  screen_time_today?: number;
  /**
   * Comandos pendientes que el agente debe ejecutar en orden.
   * Array vacío si no hay nada pendiente.
   */
  pending_commands: PendingCommand[];
}

/**
 * Respuesta de heartbeat cuando el dispositivo está bloqueado (HTTP 200, status "locked").
 * Los comandos también se entregan aquí para que el agente pueda ackear un "resume" si llega.
 */
export interface HeartbeatLockedResponse {
  ok: true;
  server_time: string;
  status: 'locked';
  reason: string;
  last_heartbeat_at: string;
  pending_commands: PendingCommand[];
}

export type HeartbeatResponse = HeartbeatAllowedResponse | HeartbeatLockedResponse;
