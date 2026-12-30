import { Router, Request, Response, NextFunction } from 'express';
import http from 'http';
import { URL } from 'url';

const router: Router = Router();

const SIDECAR_BASE_URL = process.env.FACTCHECK_SIDECAR_URL || 'http://localhost:8087';

/**
 * Middleware proxy para el servicio de FactCheck.
 * Reenvía peticiones al sidecar en :8087 preservando headers de autenticación.
 *
 * IMPORTANTE: Este router debe montarse DESPUÉS de factcheckBillingRouter
 * para evitar conflictos con las rutas /api/v1/factcheck/billing/*
 */

// Lista de rutas permitidas para el proxy (exactas, sin prefijo genérico)
const ALLOWED_PROXY_ROUTES = new Set([
  '/api/v1/factcheck',
  '/api/v1/factcheck/batch',
  '/health',
  '/usage',
]);

/**
 * Middleware de protección: Solo permite peticiones a las rutas específicas del proxy.
 * Evita interceptar rutas de billing u otras que no sean del sidecar de factcheck.
 */
const proxyGuard = (req: Request, res: Response, next: NextFunction): void => {
  const path = req.path;

  // Verificar que la ruta está en la lista blanca
  if (!ALLOWED_PROXY_ROUTES.has(path)) {
    // Si no es una ruta permitida, dejar que el siguiente middleware la maneje
    next();
    return;
  }

  // Verificar método HTTP permitido
  const allowedMethods = new Set(['GET', 'POST']);
  if (!allowedMethods.has(req.method)) {
    res.status(405).json({
      error: 'Method Not Allowed',
      message: `Method ${req.method} not allowed for ${path}`,
    });
    return;
  }

  next();
};

/**
 * Handler proxy principal.
 * Construye la URL de destino, propaga headers seguros y reenvía la petición.
 */
const proxyHandler = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const targetUrl = new URL(SIDECAR_BASE_URL);
    const targetPath = req.path;
    const queryString = req.url.includes('?') ? req.url.substring(req.url.indexOf('?')) : '';

    const fullTargetUrl = `${targetUrl.origin}${targetPath}${queryString}`;

    // Headers a propagar explícitamente
    const headersToForward: Record<string, string | string[] | undefined> = {};

    // Headers de autenticación
    if (req.headers['x-api-key']) {
      headersToForward['x-api-key'] = req.headers['x-api-key'];
    }
    if (req.headers['authorization']) {
      headersToForward['authorization'] = req.headers['authorization'];
    }

    // Headers de contenido
    if (req.headers['content-type']) {
      headersToForward['content-type'] = req.headers['content-type'];
    }
    if (req.headers['content-length']) {
      headersToForward['content-length'] = req.headers['content-length'];
    }

    // Headers de aceptación
    if (req.headers['accept']) {
      headersToForward['accept'] = req.headers['accept'];
    }

    // Headers de usuario
    if (req.headers['user-agent']) {
      headersToForward['user-agent'] = req.headers['user-agent'];
    }

    // Construir opciones de la petición
    const options: http.RequestOptions = {
      hostname: targetUrl.hostname,
      port: targetUrl.port || 80,
      path: targetPath + queryString,
      method: req.method,
      headers: headersToForward,
      timeout: 30000, // 30 segundos de timeout
    };

    // Reenviar la petición al sidecar
    const proxyReq = http.request(options, (proxyRes) => {
      // Reenviar status code y headers de respuesta
      res.status(proxyRes.statusCode || 500);

      // Forward headers de respuesta relevantes
      const responseHeaders = proxyRes.headers;
      for (const [key, value] of Object.entries(responseHeaders)) {
        if (value !== undefined) {
          // Evitar headers problemáticos como 'transfer-encoding'
          if (
            key.toLowerCase() !== 'transfer-encoding' &&
            key.toLowerCase() !== 'connection' &&
            key.toLowerCase() !== 'keep-alive'
          ) {
            res.setHeader(key, value);
          }
        }
      }

      // Reenviar el cuerpo de la respuesta
      proxyRes.pipe(res);
    });

    // Manejar errores de la petición proxy
    proxyReq.on('error', (error) => {
      console.error(
        `[FactCheckProxy] Error forwarding request to ${fullTargetUrl}:`,
        error.message
      );
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          message: 'Failed to connect to FactCheck sidecar',
          details: error.message,
        });
      }
    });

    // Timeout de la petición proxy
    proxyReq.on('timeout', () => {
      proxyReq.destroy();
      if (!res.headersSent) {
        res.status(504).json({
          error: 'Gateway Timeout',
          message: 'FactCheck sidecar request timed out',
        });
      }
    });

    // Reenviar el cuerpo de la petición
    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
      req.pipe(proxyReq);
    } else {
      proxyReq.end();
    }
  } catch (error) {
    console.error('[FactCheckProxy] Unexpected error:', error);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'An unexpected error occurred during proxy',
      });
    }
  }
};

// Middleware de logueo para debugging (opcional, desactivado en producción)
const proxyLogger = (req: Request, res: Response, next: NextFunction): void => {
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[FactCheckProxy] ${req.method} ${req.path} -> ${SIDECAR_BASE_URL}${req.path}`);
  }
  next();
};

// Montar rutas específicas con el middleware proxy
// Usamos path exacto para evitar conflictos con billing

// POST /api/v1/factcheck
router.post('/api/v1/factcheck', proxyGuard, proxyLogger, proxyHandler);

// POST /api/v1/factcheck/batch
router.post('/api/v1/factcheck/batch', proxyGuard, proxyLogger, proxyHandler);

// GET /api/v1/factcheck
router.get('/api/v1/factcheck', proxyGuard, proxyLogger, proxyHandler);

// GET /health
router.get('/health', proxyGuard, proxyLogger, proxyHandler);

// GET /usage
router.get('/usage', proxyGuard, proxyLogger, proxyHandler);

export default router;
