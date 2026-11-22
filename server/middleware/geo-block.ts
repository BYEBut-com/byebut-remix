/**
 * Geo-Blocking Middleware
 *
 * Bloquea IPs de jurisdicciones sancionadas (OFAC SDN list)
 * Detecta IP desde headers y usa geo-IP lookup gratuito
 *
 * Task: Implementar geo-blocking middleware
 * Spec: Lista de países sancionados OFAC
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-10-20
 */

import { Request, Response, NextFunction } from 'express';
import { logger } from '../services/logger.js';

// ============================================
// CONSTANTS
// ============================================

// Lista de países bloqueados (OFAC SDN list + territorios específicos)
const BLOCKED_COUNTRIES = new Set([
  'AF', // Afganistán
  'BD', // Bangladesh
  'CA', // Canadá
  'CU', // Cuba
  'SV', // El Salvador
  'FR', // Francia (territorios)
  'HK', // Hong Kong
  'IR', // Irán
  'IN', // India
  'JP', // Japón
  'MY', // Malasia
  'NP', // Nepal
  'NG', // Nigeria
  'KP', // Corea del Norte
  'SY', // Siria
  'UA', // Ucrania (Crimea/Donetsk/Luhansk - filtrado por región)
  'US', // EE.UU. y territorios
  'UZ', // Uzbekistán
]);

// Regiones específicas de Ucrania bloqueadas
const BLOCKED_UKRAINE_REGIONS = new Set([
  'Crimea',
  'Donetsk',
  'Luhansk',
  'Autonomous Republic of Crimea',
  "Donetsk People's Republic",
  "Luhansk People's Republic",
]);

// Endpoints que NO deben ser bloqueados (health checks, etc.)
const BYPASS_PATHS = new Set([
  '/health',
  '/salud',
  '/ready',
  '/health/timeline',
  '/health/liveness',
  '/health/readiness',
  '/metrics',
  '/api/health',
  '/api/health/admin',
  '/api/health/redis',
  '/api/health/r2',
  '/api/ping',
  '/api/metrics',
]);

// ============================================
// CACHE PARA GEO-IP (evita llamadas repetidas)
// ============================================
const GEO_IP_CACHE = new Map<string, { data: GeoIPResponse; timestamp: number }>();
const CACHE_TTL_MS = 3600000; // 1 hora de TTL

// ============================================
// TYPES
// ============================================

interface GeoIPResponse {
  status: string;
  country?: string;
  countryName?: string;
  region?: string;
  regionName?: string;
  city?: string;
  isp?: string;
  query?: string;
  message?: string;
}

interface GeoBlockRequest extends Request {
  clientIp?: string;
  geoInfo?: GeoIPResponse;
}

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Extrae la IP del cliente de varios headers
 */
function extractClientIp(req: Request): string | null {
  // X-Forwarded-For puede contener múltiples IPs (la primera es la original)
  const xForwardedFor = req.headers['x-forwarded-for'];
  if (xForwardedFor) {
    const ips = (xForwardedFor as string).split(',').map((ip) => ip.trim());
    return ips[0] ?? null;
  }

  // X-Real-IP
  const xRealIp = req.headers['x-real-ip'];
  if (xRealIp) {
    return xRealIp as string;
  }

  // Connection remote address (fallback)
  return req.socket.remoteAddress || null;
}

/**
 * Obtiene información geográfica de una IP usando ip-api.com (free tier)
 * Límite: 45 requests/min, 1000 requests/day
 * CON CACHE: Reutiliza resultados por 1 hora para evitar llamadas repetidas
 */
async function getGeoInfo(ip: string): Promise<GeoIPResponse | null> {
  try {
    // Ignorar IPs privadas
    if (isPrivateIp(ip)) {
      return {
        status: 'success',
        country: 'LOCAL',
        countryName: 'Local Network',
        query: ip,
      };
    }

    // Verificar cache primero
    const cached = GEO_IP_CACHE.get(ip);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      logger.debug('[GeoBlock] Using cached geo info', { ip });
      return cached.data;
    }

    // Si no está en cache o expiró, hacer request
    const response = await fetch(
      `http://ip-api.com/json/${ip}?fields=status,country,countryName,region,regionName,city,isp,query`
    );
    const data = (await response.json()) as GeoIPResponse;

    if (data.status === 'success') {
      // Guardar en cache
      GEO_IP_CACHE.set(ip, { data, timestamp: Date.now() });
      return data;
    }

    logger.warn('[GeoBlock] Failed to get geo info', {
      ip,
      status: data.status,
      message: data.message,
    });

    return null;
  } catch (error) {
    logger.error('[GeoBlock] Error fetching geo info', {
      ip,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

/**
 * Verifica si una IP es privada/local
 */
function isPrivateIp(ip: string): boolean {
  const privateRanges = [
    /^10\./,
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
    /^192\.168\./,
    /^127\./,
    /^::1$/,
    /^localhost$/i,
    /^fc00:/i, // IPv6 private
    /^fe80:/i, // IPv6 link-local
  ];

  return privateRanges.some((range) => range.test(ip));
}

/**
 * Verifica si el país/región está bloqueado
 */
function isBlockedLocation(geoInfo: GeoIPResponse): { blocked: boolean; reason: string } {
  const country = geoInfo.country?.toUpperCase();
  const region = geoInfo.regionName;

  // Verificar país
  if (country && BLOCKED_COUNTRIES.has(country)) {
    // Excepción: Ucrania solo bloquea regiones específicas
    if (country === 'UA' && region) {
      if (BLOCKED_UKRAINE_REGIONS.has(region)) {
        return {
          blocked: true,
          reason: `Región bloqueada: ${region}, Ucrania`,
        };
      }
      return { blocked: false, reason: '' };
    }

    return {
      blocked: true,
      reason: `País bloqueado: ${geoInfo.countryName} (${country})`,
    };
  }

  return { blocked: false, reason: '' };
}

// ============================================
// MIDDLEWARE
// ============================================

/**
 * Middleware de geo-blocking
 * Bloquea IPs de jurisdicciones sancionadas
 */
export async function geoBlockMiddleware(
  req: GeoBlockRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  // Bypass para health checks y endpoints críticos
  const path = req.path;
  if (BYPASS_PATHS.has(path)) {
    return next();
  }

  // Extraer IP del cliente
  const clientIp = extractClientIp(req);
  if (!clientIp) {
    logger.warn('[GeoBlock] Unable to extract client IP', {
      path,
      headers: Object.keys(req.headers),
    });
    // No bloquear si no podemos determinar la IP (fail-open)
    return next();
  }

  req.clientIp = clientIp;

  // Bypass para IPs privadas/local
  if (isPrivateIp(clientIp)) {
    return next();
  }

  // Obtener información geográfica
  const geoInfo = await getGeoInfo(clientIp);
  if (!geoInfo) {
    logger.warn('[GeoBlock] Failed to get geo info, allowing request (fail-open)', {
      ip: clientIp,
      path,
    });
    // Fail-open: permitir si no podemos determinar la ubicación
    return next();
  }

  req.geoInfo = geoInfo;

  // Verificar si está bloqueado
  const { blocked, reason } = isBlockedLocation(geoInfo);

  if (blocked) {
    logger.warn('[GeoBlock] Blocked request from sanctioned jurisdiction', {
      ip: clientIp,
      country: geoInfo.countryName,
      countryCode: geoInfo.country,
      region: geoInfo.regionName,
      path,
      reason,
      userAgent: req.headers['user-agent'],
    });

    res.status(403).json({
      error: 'ACCESO DENEGADO',
      message:
        'Lo sentimos, el servicio no está disponible en su jurisdicción debido a restricciones de cumplimiento normativo.',
      reason,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  // Permitir el acceso
  logger.debug('[GeoBlock] Request allowed', {
    ip: clientIp,
    country: geoInfo.countryName,
    path,
  });

  next();
}

// ============================================
// EXPORTS
// ============================================

export { BLOCKED_COUNTRIES, BLOCKED_UKRAINE_REGIONS, BYPASS_PATHS };
