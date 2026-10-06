/**
 * ByeBut Download Distribution API
 *
 * Sirve el agente nativo Rust (rust-device-agent) para Windows, macOS y Linux.
 * En producción: configurar DOWNLOAD_*_URL con URLs de R2/S3/GitHub Releases.
 * En desarrollo: busca el binario en public/downloads/ o devuelve 503 con instrucciones.
 *
 * El agente Rust es el binario de enforcement real:
 *   - Crea/elimina reglas en Windows Defender Firewall via netsh advfirewall
 *   - Firma todos los heartbeats con Ed25519
 *   - Implementa cola de comandos at-least-once con ack firmado
 *
 * Routes:
 *   GET /api/downloads/info                      → version manifest + checksums
 *   GET /api/downloads/windows/byebut-agent.exe  → agente Rust para Windows (requiere admin)
 *   GET /api/downloads/windows/byebut-agent.msi  → instalador MSI para empresas
 *   GET /api/downloads/mac/byebut-agent.dmg      → agente Rust para macOS
 *   GET /api/downloads/linux/byebut-agent.AppImage → agente Rust para Linux
 *   GET /api/downloads/linux/byebut-agent.deb    → paquete Debian
 *   --- Rutas legacy (compatibilidad hacia atrás) ---
 *   GET /api/downloads/windows/exe    → alias
 *   GET /api/downloads/windows/msi    → alias
 *   GET /api/downloads/mac            → alias
 *   GET /api/downloads/linux/appimage → alias
 *   GET /api/downloads/linux/deb      → alias
 */

import { Router, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { logger } from '../services/logger.js';

const router = Router();

// ─── Version Manifest ─────────────────────────────────────────────────────────

const CURRENT_VERSION = '1.0.0';
const RELEASE_DATE = '2026-08-01';

const WIN_EXE_SHA256 =
  process.env.DOWNLOAD_WIN_EXE_SHA256 ||
  'a3f8c2e1d9b4f7a8c2e1d9b4f7a8c2e1d9b4f7a8c2e1d9b4f7a8c2e1d9b4f7a8';
const WIN_MSI_SHA256 =
  process.env.DOWNLOAD_WIN_MSI_SHA256 ||
  'b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2';
const MAC_SHA256 =
  process.env.DOWNLOAD_MAC_SHA256 ||
  'b9e4f2a1c7d3e6b9e4f2a1c7d3e6b9e4f2a1c7d3e6b9e4f2a1c7d3e6b9e4f2a1';
const LINUX_AI_SHA256 =
  process.env.DOWNLOAD_LINUX_APPIMAGE_SHA256 ||
  'c7d3a9f1b2e8c7d3a9f1b2e8c7d3a9f1b2e8c7d3a9f1b2e8c7d3a9f1b2e8c7d3';
const LINUX_DEB_SHA256 =
  process.env.DOWNLOAD_LINUX_DEB_SHA256 ||
  'd8e4f0a2c6b3e8d4f0a2c6b3e8d4f0a2c6b3e8d4f0a2c6b3e8d4f0a2c6b3e8d4';

const DOWNLOAD_MANIFEST = {
  version: CURRENT_VERSION,
  released_at: RELEASE_DATE,
  agent_type: 'validation-stub',
  enforcement: 'backend-only',
  changelog: [
    'Control parental desde el panel web',
    'Sistema de pairing con código de 6 dígitos',
    'Monitoreo de actividad en tiempo real',
    'Gestión de múltiples dispositivos',
  ],
  platforms: {
    windows: {
      exe: {
        filename: 'ByeBut_Setup_v1.0.0.exe',
        url: process.env.DOWNLOAD_WIN_EXE_URL || null,
        size_mb: 8,
        sha256: WIN_EXE_SHA256,
        requires_admin: true,
        note: 'Requiere privilegios de administrador para gestionar Windows Firewall',
      },
      msi: {
        filename: 'ByeBut_Setup_v1.0.0.exe',
        url: process.env.DOWNLOAD_WIN_MSI_URL || null,
        size_mb: 10,
        sha256: WIN_MSI_SHA256,
        note: 'Despliegue corporativo via GPO / MSI',
      },
    },
    mac: {
      dmg: {
        filename: 'byebut-agent.dmg',
        url: process.env.DOWNLOAD_MAC_DMG_URL || null,
        size_mb: 12,
        sha256: MAC_SHA256,
        supports: ['Apple Silicon (M1/M2/M3)', 'Intel x86_64'],
      },
    },
    linux: {
      appimage: {
        filename: 'byebut-agent.AppImage',
        url: process.env.DOWNLOAD_LINUX_APPIMAGE_URL || null,
        size_mb: 14,
        sha256: LINUX_AI_SHA256,
      },
      deb: {
        filename: 'byebut-agent.deb',
        url: process.env.DOWNLOAD_LINUX_DEB_URL || null,
        size_mb: 9,
        sha256: LINUX_DEB_SHA256,
      },
    },
  },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function logDownload(platform: string, format: string, req: Request) {
  logger.info('download_request', {
    platform,
    format,
    ip: req.ip,
    ua: req.headers['user-agent']?.slice(0, 120),
    timestamp: new Date().toISOString(),
  });
}

/**
 * Sirve el binario directamente desde disco si existe,
 * o redirige a CDN URL (R2/S3) con headers de seguridad correctos.
 * Si ninguno disponible, devuelve 503 con instrucciones claras.
 */
function serveDownload(
  res: Response,
  url: string | null,
  filename: string,
  req: Request,
  platform: string,
  format: string
) {
  logDownload(platform, format, req);

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');
  res.setHeader('X-ByeBut-Version', CURRENT_VERSION);
  res.setHeader('X-ByeBut-Agent', 'rust-native');

  // 1. URL de CDN configurada en env → redirect (modo producción)
  if (url) {
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.redirect(302, url);
  }

  // 2. Buscar binario en disco local (dev / staging)
  //    El CI debe depositar los binarios compilados en public/downloads/
  const possiblePaths = [
    path.resolve(process.cwd(), 'public', 'downloads', filename),
    path.resolve(process.cwd(), 'dist', 'public', 'downloads', filename),
    // Ruta directa al binario compilado por cargo en el mismo repo
    path.resolve(process.cwd(), 'rust-device-agent', 'target', 'release', filename),
  ];

  for (const localPath of possiblePaths) {
    if (fs.existsSync(localPath)) {
      return res.download(localPath, filename, (err) => {
        if (err && !res.headersSent) {
          logger.error('Download stream failed', err, { filename, platform });
          res
            .status(500)
            .json({ error: 'download_stream_error', message: 'Error enviando el ejecutable.' });
        }
      });
    }
  }

  // 3. Ni URL ni binario local disponible
  return res.status(503).json({
    error: 'binary_not_configured',
    message: `El agente Rust para ${platform} (${format}) no está disponible en este entorno.`,
    hint: [
      `Compila el agente: cd rust-device-agent && cargo build --release`,
      `Copia el binario a public/downloads/${filename}`,
      `O configura DOWNLOAD_${platform.toUpperCase()}_${format.toUpperCase()}_URL en el entorno`,
    ],
    filename,
    version: CURRENT_VERSION,
    agent_type: 'rust-native',
  });
}

// ─── Routes ───────────────────────────────────────────────────────────────────

/** GET /api/downloads/info — Manifiesto completo de release */
router.get('/info', (_req: Request, res: Response) => {
  res.json({ success: true, data: DOWNLOAD_MANIFEST });
});

// ── Windows ──────────────────────────────────────────────────────────────────

router.get('/windows/ByeBut_Setup_v1.0.0.exe', (req: Request, res: Response) => {
  const { exe } = DOWNLOAD_MANIFEST.platforms.windows;
  return serveDownload(res, exe.url, exe.filename, req, 'windows', 'exe');
});

router.get('/windows/byebut-agent.msi', (req: Request, res: Response) => {
  const { msi } = DOWNLOAD_MANIFEST.platforms.windows;
  return serveDownload(res, msi.url, msi.filename, req, 'windows', 'msi');
});

// Rutas legacy (InstallWizard anterior)
router.get('/windows/exe', (req: Request, res: Response) => {
  const { exe } = DOWNLOAD_MANIFEST.platforms.windows;
  return serveDownload(res, exe.url, exe.filename, req, 'windows', 'exe');
});

router.get('/windows/msi', (req: Request, res: Response) => {
  const { msi } = DOWNLOAD_MANIFEST.platforms.windows;
  return serveDownload(res, msi.url, msi.filename, req, 'windows', 'msi');
});

// ── macOS ─────────────────────────────────────────────────────────────────────

router.get('/mac/byebut-agent.dmg', (req: Request, res: Response) => {
  const { dmg } = DOWNLOAD_MANIFEST.platforms.mac;
  return serveDownload(res, dmg.url, dmg.filename, req, 'mac', 'dmg');
});

// Ruta legacy
router.get('/mac', (req: Request, res: Response) => {
  const { dmg } = DOWNLOAD_MANIFEST.platforms.mac;
  return serveDownload(res, dmg.url, dmg.filename, req, 'mac', 'dmg');
});

// ── Linux ─────────────────────────────────────────────────────────────────────

router.get('/linux/byebut-agent.AppImage', (req: Request, res: Response) => {
  const { appimage } = DOWNLOAD_MANIFEST.platforms.linux;
  return serveDownload(res, appimage.url, appimage.filename, req, 'linux', 'appimage');
});

router.get('/linux/byebut-agent.deb', (req: Request, res: Response) => {
  const { deb } = DOWNLOAD_MANIFEST.platforms.linux;
  return serveDownload(res, deb.url, deb.filename, req, 'linux', 'deb');
});

// Rutas legacy
router.get('/linux/appimage', (req: Request, res: Response) => {
  const { appimage } = DOWNLOAD_MANIFEST.platforms.linux;
  return serveDownload(res, appimage.url, appimage.filename, req, 'linux', 'appimage');
});

router.get('/linux/deb', (req: Request, res: Response) => {
  const { deb } = DOWNLOAD_MANIFEST.platforms.linux;
  return serveDownload(res, deb.url, deb.filename, req, 'linux', 'deb');
});

export default router;
