/**
 * Logger — Centralized logging for the Valuation System
 *
 * Uses winston with leveled output: debug, info, warn, error.
 * In production (NODE_ENV=production) logs to /logs/valuation.log.
 * In development logs to console with color.
 *
 * Validates: T9.2 (logging centralizado con tiempos de ejecución)
 */

import { createLogger, transports, format, Logger } from 'winston';
import { join } from 'path';
import { mkdirSync, existsSync } from 'fs';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PhaseTimer {
  fase: string;
  inicioMs: number;
  finMs?: number;
  duracionMs?: number;
}

// ─── Setup ────────────────────────────────────────────────────────────────────

const LOG_DIR = join(process.cwd(), 'logs');
const LOG_FILE = join(LOG_DIR, 'valuation.log');

function ensureLogDir(): void {
  if (!existsSync(LOG_DIR)) {
    try {
      mkdirSync(LOG_DIR, { recursive: true });
    } catch {
      // Non-fatal: if we can't create the log dir, we fall back to console-only
    }
  }
}

function buildTransports() {
  const list: any[] = [
    new transports.Console({
      format: format.combine(
        format.colorize(),
        format.timestamp({ format: 'HH:mm:ss' }),
        format.printf(({ timestamp, level, message, ...meta }) => {
          const extras = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
          return `${timestamp} [${level}] ${message}${extras}`;
        }),
      ),
    }),
  ];

  if (process.env.NODE_ENV !== 'test') {
    ensureLogDir();
    list.push(
      new transports.File({
        filename: LOG_FILE,
        format: format.combine(format.timestamp(), format.json()),
        maxsize: 5 * 1024 * 1024, // 5 MB
        maxFiles: 3,
      }),
    );
  }

  return list;
}

export const logger: Logger = createLogger({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'warn' : 'info'),
  transports: buildTransports(),
  exitOnError: false,
});

// ─── Phase timing helpers ─────────────────────────────────────────────────────

/**
 * Start timing a pipeline phase and log the start
 */
export function iniciarFase(fase: string): PhaseTimer {
  logger.info(`▶ ${fase}`);
  return { fase, inicioMs: Date.now() };
}

/**
 * End a phase timer and log duration
 */
export function finalizarFase(timer: PhaseTimer): number {
  timer.finMs = Date.now();
  timer.duracionMs = timer.finMs - timer.inicioMs;
  logger.info(`✓ ${timer.fase} — ${timer.duracionMs}ms`);
  return timer.duracionMs;
}

/**
 * Log a pipeline progress update
 */
export function reportarProgreso(fase: string, porcentaje: number, mensaje: string): void {
  const barra = buildBar(porcentaje);
  logger.info(`[${barra}] ${porcentaje.toFixed(0)}% — ${fase}: ${mensaje}`);
}

function buildBar(pct: number): string {
  const total = 20;
  const filled = Math.round((Math.min(100, Math.max(0, pct)) / 100) * total);
  return '█'.repeat(filled) + '░'.repeat(total - filled);
}
