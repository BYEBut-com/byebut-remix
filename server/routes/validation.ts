/**
 * ByeBut Backend - Validation Routes
 *
 * Endpoints para validación de documentos multi-país:
 * - POST /api/validation/validate-document
 * - GET /api/validation/identification-types/:countryCode
 * - POST /api/validation/format-document
 * - POST /api/validation/encrypt-document
 * - POST /api/validation/decrypt-document
 */

import { Router, Request, Response } from 'express';
import {
  validateDocumentNumber,
  formatDocumentNumber,
  getIdentificationTypesByCountry,
  encryptDocumentNumber,
  decryptDocumentNumber,
  cacheIdentificationTypes,
  getCachedIdentificationTypes,
  cleanExpiredCache,
  logDocumentAccess,
} from '../services/validation.js';
import { requireAuthDevBypass } from '../middleware/auth.js';

const router = Router();

// ─── Validation Endpoints ──────────────────────────────────────────────────

/**
 * POST /api/validation/validate-document
 * Valida un número de documento según su tipo
 */
router.post('/validate-document', async (req: Request, res: Response) => {
  try {
    const { documentTypeId, documentNumber, countryCode, userId, ipAddress } = req.body;

    if (!documentTypeId || !documentNumber) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'documentTypeId and documentNumber are required',
      });
    }

    // Validar que el tipo de documento sea válido para el país si se proporciona
    if (countryCode) {
      try {
        const countryTypes = await getIdentificationTypesByCountry(countryCode);
        const typeExists = countryTypes.find((t) => t.id === documentTypeId);

        if (!typeExists) {
          return res.status(400).json({
            error: 'INVALID_DOCUMENT_TYPE',
            message: `Document type ${documentTypeId} is not valid for country ${countryCode}`,
          });
        }
      } catch (error) {
        // Si falla la validación por país, continuamos con la validación del documento
        console.warn(
          '[Validation] Could not validate country, proceeding with document validation'
        );
      }
    }

    const validation = await validateDocumentNumber(documentTypeId, documentNumber);

    // Log de auditoría si se proporciona userId
    if (userId) {
      await logDocumentAccess(
        userId,
        countryCode || 'UNKNOWN',
        documentTypeId,
        'validate',
        documentNumber,
        ipAddress
      );
    }

    if (validation.valid) {
      const formattedDocument = formatDocumentNumber(documentTypeId, documentNumber);

      return res.status(200).json({
        success: true,
        valid: true,
        formattedDocument,
        documentTypeId,
      });
    } else {
      return res.status(400).json({
        success: false,
        valid: false,
        error: validation.error,
      });
    }
  } catch (error) {
    console.error('[Validation] Error validating document:', error);
    res.status(500).json({
      error: 'VALIDATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to validate document',
    });
  }

  return;
});

/**
 * GET /api/validation/identification-types/:countryCode
 * Obtiene los tipos de documento disponibles para un país
 */
router.get('/identification-types/:countryCode', async (req: Request, res: Response) => {
  try {
    const { countryCode } = req.params;

    if (!countryCode || countryCode.length !== 2) {
      return res.status(400).json({
        error: 'INVALID_COUNTRY_CODE',
        message: 'Country code must be a 2-letter ISO code (e.g., AR, BR, UY)',
      });
    }

    const normalizedCountryCode = Array.isArray(countryCode) ? countryCode[0] : countryCode;
    if (!normalizedCountryCode) {
      return res
        .status(400)
        .json({ error: 'INVALID_COUNTRY_CODE', message: 'Country code is required' });
    }

    // Intentar obtener desde caché primero
    const cachedTypes = await getCachedIdentificationTypes(normalizedCountryCode);

    if (cachedTypes) {
      console.log(`[Validation] Using cached types for country ${countryCode}`);
      return res.status(200).json({
        success: true,
        countryCode,
        types: cachedTypes,
        cached: true,
      });
    }

    // Si no está en caché, obtener desde Mercado Pago
    const types = await getIdentificationTypesByCountry(normalizedCountryCode);

    // Guardar en caché
    await cacheIdentificationTypes(normalizedCountryCode, types);

    res.status(200).json({
      success: true,
      countryCode,
      types,
      cached: false,
    });
  } catch (error) {
    console.error('[Validation] Error fetching identification types:', error);
    res.status(500).json({
      error: 'FETCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch identification types',
    });
  }

  return;
});

/**
 * POST /api/validation/format-document
 * Formatea un número de documento según su tipo
 */
router.post('/format-document', async (req: Request, res: Response) => {
  try {
    const { documentTypeId, documentNumber } = req.body;

    if (!documentTypeId || !documentNumber) {
      return res.status(400).json({
        error: 'FORMAT_ERROR',
        message: 'documentTypeId and documentNumber are required',
      });
    }

    const formatted = formatDocumentNumber(documentTypeId, documentNumber);

    res.status(200).json({
      success: true,
      formattedDocument: formatted,
      documentTypeId,
    });
  } catch (error) {
    console.error('[Validation] Error formatting document:', error);
    res.status(500).json({
      error: 'FORMAT_FAILED',
      message: error instanceof Error ? error.message : 'Failed to format document',
    });
  }

  return;
});

/**
 * POST /api/validation/encrypt-document
 * Encripta un número de documento
 */
// encrypt/decrypt son un oráculo criptográfico (cualquiera puede cifrar/
// descifrar números de documento con la key del servicio) y clean-cache es
// una operación de mantenimiento — auth requerida. Los endpoints de
// validación/format quedan públicos (los usa el checkout sin sesión).
router.post('/encrypt-document', requireAuthDevBypass, async (req: Request, res: Response) => {
  try {
    const { documentNumber } = req.body;

    if (!documentNumber) {
      return res.status(400).json({
        error: 'ENCRYPTION_ERROR',
        message: 'documentNumber is required',
      });
    }

    const encrypted = encryptDocumentNumber(documentNumber);

    res.status(200).json({
      success: true,
      encryptedDocument: encrypted,
    });
  } catch (error) {
    console.error('[Validation] Error encrypting document:', error);
    res.status(500).json({
      error: 'ENCRYPTION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to encrypt document',
    });
  }

  return;
});

/**
 * POST /api/validation/decrypt-document
 * Desencripta un número de documento
 */
router.post('/decrypt-document', requireAuthDevBypass, async (req: Request, res: Response) => {
  try {
    const { encryptedDocument } = req.body;

    if (!encryptedDocument) {
      return res.status(400).json({
        error: 'DECRYPTION_ERROR',
        message: 'encryptedDocument is required',
      });
    }

    const decrypted = decryptDocumentNumber(encryptedDocument);

    res.status(200).json({
      success: true,
      documentNumber: decrypted,
    });
  } catch (error) {
    console.error('[Validation] Error decrypting document:', error);
    res.status(500).json({
      error: 'DECRYPTION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to decrypt document',
    });
  }

  return;
});

/**
 * POST /api/validation/clean-cache
 * Limpia la caché expirada de tipos de documento
 */
router.post('/clean-cache', requireAuthDevBypass, async (req: Request, res: Response) => {
  try {
    await cleanExpiredCache();

    res.status(200).json({
      success: true,
      message: 'Expired cache cleaned successfully',
    });
  } catch (error) {
    console.error('[Validation] Error cleaning cache:', error);
    res.status(500).json({
      error: 'CACHE_CLEAN_FAILED',
      message: error instanceof Error ? error.message : 'Failed to clean cache',
    });
  }
});

/**
 * GET /api/validation/supported-countries
 * Retorna la lista de países soportados
 */
router.get('/supported-countries', async (req: Request, res: Response) => {
  try {
    const supportedCountries = [
      { code: 'AR', name: 'Argentina', documentTypes: ['DNI', 'CI', 'LC', 'LE', 'Otro'] },
      { code: 'BR', name: 'Brasil', documentTypes: ['CPF', 'CNPJ'] },
      { code: 'CL', name: 'Chile', documentTypes: ['RUT', 'Otro'] },
      { code: 'CO', name: 'Colombia', documentTypes: ['CC', 'CE', 'NIT', 'Otro'] },
      { code: 'PE', name: 'Perú', documentTypes: ['DNI', 'CE', 'RUC'] },
      { code: 'UY', name: 'Uruguay', documentTypes: ['CI', 'Otro'] },
    ];

    res.status(200).json({
      success: true,
      countries: supportedCountries,
    });
  } catch (error) {
    console.error('[Validation] Error fetching supported countries:', error);
    res.status(500).json({
      error: 'FETCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch supported countries',
    });
  }
});

export default router;
