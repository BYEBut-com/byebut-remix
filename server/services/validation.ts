/**
 * ByeBut Backend - Document Validation Service
 *
 * Validación de documentos multi-país para Mercado Pago:
 * - Soporte para Argentina, Brasil, Chile, Colombia, Perú, Uruguay
 * - Validación específica por tipo de documento (CI, DNI, RUT, CPF, CC)
 * - Formateo dinámico según país
 * - Encriptación de datos sensibles
 * - Caché de tipos de documento
 */

import crypto from 'crypto';
import { supabaseAdmin } from './supabaseClient.js';

// ─── Config ─────────────────────────────────────────────────────────────────

const ENCRYPTION_KEY = process.env.DOCUMENT_ENCRYPTION_KEY || '';
const ALGORITHM = 'aes-256-gcm';

// Validar que exista clave de encriptación
if (!ENCRYPTION_KEY && process.env.NODE_ENV === 'production') {
  console.warn(
    '[Validation] ⚠️  DOCUMENT_ENCRYPTION_KEY not configured. Documents will not be encrypted.'
  );
}

// ─── Types ──────────────────────────────────────────────────────────────────

export interface IdentificationType {
  id: string;
  name: string;
  type: string;
  min_length: number;
  max_length: number;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  formattedDocument?: string;
}

export interface CountryDocumentTypes {
  [countryCode: string]: string[];
}

// ─── Country Document Types Mapping ───────────────────────────────────────

const COUNTRY_DOCUMENT_TYPES: CountryDocumentTypes = {
  AR: ['DNI', 'CI', 'LC', 'LE', 'Otro'],
  BR: ['CPF', 'CNPJ'],
  CL: ['RUT', 'Otro'],
  CO: ['CC', 'CE', 'NIT', 'Otro'],
  PE: ['DNI', 'CE', 'RUC'],
  UY: ['CI', 'Otro'],
};

// ─── Encryption Functions ───────────────────────────────────────────────────

/**
 * Encripta un número de documento usando AES-256-GCM
 */
export function encryptDocumentNumber(documentNumber: string): string {
  if (!ENCRYPTION_KEY) {
    console.warn('[Validation] Encryption key not configured, returning unencrypted');
    return documentNumber;
  }

  try {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY, 'hex'), iv);

    let encrypted = cipher.update(documentNumber, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();

    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
  } catch (error) {
    console.error('[Validation] Error encrypting document:', error);
    throw new Error('Failed to encrypt document number');
  }
}

/**
 * Desencripta un número de documento
 */
export function decryptDocumentNumber(encrypted: string): string {
  if (!ENCRYPTION_KEY) {
    return encrypted;
  }

  try {
    const [ivHex, authTagHex, encryptedData] = encrypted.split(':');

    if (!ivHex || !authTagHex || !encryptedData) {
      throw new Error('Invalid encrypted format');
    }

    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');

    const decipher = crypto.createDecipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY, 'hex'), iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  } catch (error) {
    console.error('[Validation] Error decrypting document:', error);
    throw new Error('Failed to decrypt document number');
  }
}

// ─── Mercado Pago API Functions ─────────────────────────────────────────────

/**
 * Obtiene todos los tipos de documento de Mercado Pago
 */
export async function getIdentificationTypes(): Promise<IdentificationType[]> {
  try {
    const mpAccessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;

    if (!mpAccessToken) {
      console.warn('[Validation] MERCADOPAGO_ACCESS_TOKEN not configured, using fallback data');
      return getFallbackIdentificationTypes();
    }

    const response = await fetch('https://api.mercadopago.com/v1/identification_types', {
      headers: {
        Authorization: `Bearer ${mpAccessToken}`,
      },
    });

    if (!response.ok) {
      console.warn('[Validation] Failed to fetch identification types from MP, using fallback');
      return getFallbackIdentificationTypes();
    }

    const data = (await response.json()) as IdentificationType[];
    return data;
  } catch (error: unknown) {
    console.error('[Validation] Error fetching identification types:', error);
    return getFallbackIdentificationTypes();
  }
}

/**
 * Obtiene tipos de documento filtrados por país
 */
export async function getIdentificationTypesByCountry(
  countryCode: string
): Promise<IdentificationType[]> {
  const allTypes = await getIdentificationTypes();
  const allowedTypes = COUNTRY_DOCUMENT_TYPES[countryCode.toUpperCase()];

  if (!allowedTypes) {
    throw new Error(`Country ${countryCode} not supported or no document types defined`);
  }

  return allTypes.filter((type) => allowedTypes.includes(type.id));
}

/**
 * Datos fallback cuando la API de Mercado Pago no está disponible
 */
function getFallbackIdentificationTypes(): IdentificationType[] {
  return [
    {
      id: 'DNI',
      name: 'Documento Nacional de Identidad',
      type: 'number',
      min_length: 7,
      max_length: 8,
    },
    { id: 'CI', name: 'Cédula de Identidad', type: 'number', min_length: 7, max_length: 8 },
    { id: 'LC', name: 'Libreta Cívica', type: 'number', min_length: 7, max_length: 8 },
    { id: 'LE', name: 'Libreta de Enrolamiento', type: 'number', min_length: 7, max_length: 8 },
    {
      id: 'CPF',
      name: 'Cadastro de Pessoas Físicas',
      type: 'number',
      min_length: 11,
      max_length: 11,
    },
    {
      id: 'CNPJ',
      name: 'Cadastro Nacional da Pessoa Jurídica',
      type: 'number',
      min_length: 14,
      max_length: 14,
    },
    { id: 'RUT', name: 'Rol Único Tributario', type: 'number', min_length: 8, max_length: 9 },
    { id: 'CC', name: 'Cédula de Ciudadanía', type: 'number', min_length: 6, max_length: 10 },
    { id: 'CE', name: 'Cédula de Extranjería', type: 'number', min_length: 6, max_length: 10 },
    {
      id: 'NIT',
      name: 'Número de Identificación Tributaria',
      type: 'number',
      min_length: 9,
      max_length: 10,
    },
    {
      id: 'RUC',
      name: 'Registro Único de Contribuyentes',
      type: 'number',
      min_length: 11,
      max_length: 11,
    },
    { id: 'Otro', name: 'Otro', type: 'text', min_length: 1, max_length: 20 },
  ];
}

// ─── Document Validation Functions ──────────────────────────────────────────

/**
 * Valida un número de documento según su tipo
 */
export async function validateDocumentNumber(
  documentTypeId: string,
  documentNumber: string
): Promise<ValidationResult> {
  try {
    // Obtener información del tipo de documento
    const identificationTypes = await getIdentificationTypes();
    const docType = identificationTypes.find((t) => t.id === documentTypeId);

    if (!docType) {
      return { valid: false, error: 'Tipo de documento no válido' };
    }

    // Limpiar el número de documento
    const cleanNumber = documentNumber.replace(/\./g, '').replace(/-/g, '').replace(/\s/g, '');

    // Validar longitud
    if (cleanNumber.length < docType.min_length || cleanNumber.length > docType.max_length) {
      return {
        valid: false,
        error: `El documento debe tener entre ${docType.min_length} y ${docType.max_length} caracteres`,
      };
    }

    // Validaciones específicas por tipo
    switch (documentTypeId) {
      case 'CI': // Uruguay
        return validateUruguayCI(cleanNumber);
      case 'DNI': // Argentina/Perú
        return validateDNI(cleanNumber);
      case 'RUT': // Chile
        return validateRUT(cleanNumber);
      case 'CPF': // Brasil
        return validateCPF(cleanNumber);
      case 'CC': // Colombia
        return validateCC(cleanNumber);
      case 'CNPJ': // Brasil (persona jurídica)
        return validateCNPJ(cleanNumber);
      case 'NIT': // Colombia
        return validateNIT(cleanNumber);
      case 'RUC': // Perú
        return validateRUC(cleanNumber);
      case 'CE': // Colombia/Perú
        return validateCE(cleanNumber);
      default:
        // Validación genérica: solo números para tipos number
        if (docType.type === 'number' && !/^\d+$/.test(cleanNumber)) {
          return { valid: false, error: 'El documento debe contener solo números' };
        }
        return { valid: true };
    }
  } catch (error) {
    console.error('[Validation] Error validating document:', error);
    return { valid: false, error: 'Error al validar documento' };
  }
}

/**
 * Valida Cédula de Identidad de Uruguay
 */
function validateUruguayCI(ci: string): ValidationResult {
  if (ci.length !== 7 && ci.length !== 8) {
    return { valid: false, error: 'La CI debe tener 7 u 8 dígitos' };
  }

  if (!/^\d+$/.test(ci)) {
    return { valid: false, error: 'La CI debe contener solo números' };
  }

  const isValid = validateCICheckDigit(ci);

  if (!isValid) {
    return { valid: false, error: 'Dígito verificador inválido' };
  }

  return { valid: true };
}

/**
 * Valida dígito verificador de CI Uruguay (algoritmo del módulo 10)
 */
function validateCICheckDigit(ci: string): boolean {
  const ciNumber = ci.slice(0, -1);
  const verifier = parseInt(ci.slice(-1));

  let sum = 0;
  const multipliers = [2, 9, 8, 7, 6, 3, 4];

  for (let i = 0; i < ciNumber.length; i++) {
    const digit = parseInt(ciNumber[i] ?? '0', 10);
    const multiplier = multipliers[i % multipliers.length] ?? 0;
    sum += digit * multiplier;
  }

  const calculatedVerifier = 10 - (sum % 10);
  const finalVerifier = calculatedVerifier === 10 ? 0 : calculatedVerifier;

  return finalVerifier === verifier;
}

/**
 * Valida DNI (Argentina/Perú)
 */
function validateDNI(dni: string): ValidationResult {
  if (dni.length !== 7 && dni.length !== 8) {
    return { valid: false, error: 'El DNI debe tener 7 u 8 dígitos' };
  }

  if (!/^\d+$/.test(dni)) {
    return { valid: false, error: 'El DNI debe contener solo números' };
  }

  return { valid: true };
}

/**
 * Valida RUT chileno
 */
function validateRUT(rut: string): ValidationResult {
  if (rut.length < 8 || rut.length > 9) {
    return { valid: false, error: 'El RUT debe tener 8 o 9 caracteres' };
  }

  const body = rut.slice(0, -1);
  const verifier = rut.slice(-1).toUpperCase();

  if (!/^\d+$/.test(body)) {
    return { valid: false, error: 'El cuerpo del RUT debe contener solo números' };
  }

  if (!/^[0-9K]$/.test(verifier)) {
    return { valid: false, error: 'El dígito verificador debe ser un número o K' };
  }

  // Validar dígito verificador chileno (módulo 11)
  let sum = 0;
  let multiplier = 2;

  for (let i = body.length - 1; i >= 0; i--) {
    sum += parseInt(body[i] ?? '0', 10) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }

  const calculatedVerifier = (11 - (sum % 11)).toString();
  const finalVerifier =
    calculatedVerifier === '11' ? '0' : calculatedVerifier === '10' ? 'K' : calculatedVerifier;

  if (finalVerifier !== verifier) {
    return { valid: false, error: 'Dígito verificador inválido' };
  }

  return { valid: true };
}

/**
 * Valida CPF brasileño
 */
function validateCPF(cpf: string): ValidationResult {
  if (cpf.length !== 11) {
    return { valid: false, error: 'El CPF debe tener 11 dígitos' };
  }

  if (!/^\d+$/.test(cpf)) {
    return { valid: false, error: 'El CPF debe contener solo números' };
  }

  // Verificar que no sea un CPF con todos los dígitos iguales
  if (/^(\d)\1+$/.test(cpf)) {
    return { valid: false, error: 'CPF inválido' };
  }

  // Validar primer dígito verificador
  let sum = 0;
  for (let i = 1; i <= 9; i++) {
    sum += parseInt(cpf.substring(i - 1, i)) * (11 - i);
  }

  let remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;

  if (remainder !== parseInt(cpf.substring(9, 10))) {
    return { valid: false, error: 'Primer dígito verificador inválido' };
  }

  // Validar segundo dígito verificador
  sum = 0;
  for (let i = 1; i <= 10; i++) {
    sum += parseInt(cpf.substring(i - 1, i)) * (12 - i);
  }

  remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;

  if (remainder !== parseInt(cpf.substring(10, 11))) {
    return { valid: false, error: 'Segundo dígito verificador inválido' };
  }

  return { valid: true };
}

/**
 * Valida CNPJ brasileño
 */
function validateCNPJ(cnpj: string): ValidationResult {
  if (cnpj.length !== 14) {
    return { valid: false, error: 'El CNPJ debe tener 14 dígitos' };
  }

  if (!/^\d+$/.test(cnpj)) {
    return { valid: false, error: 'El CNPJ debe contener solo números' };
  }

  // Verificar que no sea un CNPJ con todos los dígitos iguales
  if (/^(\d)\1+$/.test(cnpj)) {
    return { valid: false, error: 'CNPJ inválido' };
  }

  // Validar primer dígito verificador
  let sum = 0;
  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  for (let i = 0; i < 12; i++) {
    sum += parseInt(cnpj[i] ?? '0', 10) * (weights1[i] ?? 0);
  }

  let remainder = sum % 11;
  const verifier1 = remainder < 2 ? 0 : 11 - remainder;

  if (verifier1 !== parseInt(cnpj[12] ?? '0', 10)) {
    return { valid: false, error: 'Primer dígito verificador inválido' };
  }

  // Validar segundo dígito verificador
  sum = 0;
  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  for (let i = 0; i < 13; i++) {
    sum += parseInt(cnpj[i] ?? '0', 10) * (weights2[i] ?? 0);
  }

  remainder = sum % 11;
  const verifier2 = remainder < 2 ? 0 : 11 - remainder;

  if (verifier2 !== parseInt(cnpj[13] ?? '0', 10)) {
    return { valid: false, error: 'Segundo dígito verificador inválido' };
  }

  return { valid: true };
}

/**
 * Valida Cédula de Ciudadanía de Colombia
 */
function validateCC(cc: string): ValidationResult {
  if (cc.length < 6 || cc.length > 10) {
    return { valid: false, error: 'La CC debe tener entre 6 y 10 dígitos' };
  }

  if (!/^\d+$/.test(cc)) {
    return { valid: false, error: 'La CC debe contener solo números' };
  }

  return { valid: true };
}

/**
 * Valida NIT colombiano
 */
function validateNIT(nit: string): ValidationResult {
  if (nit.length < 9 || nit.length > 10) {
    return { valid: false, error: 'El NIT debe tener entre 9 y 10 dígitos' };
  }

  if (!/^\d+$/.test(nit)) {
    return { valid: false, error: 'El NIT debe contener solo números' };
  }

  return { valid: true };
}

/**
 * Valida RUC peruano
 */
function validateRUC(ruc: string): ValidationResult {
  if (ruc.length !== 11) {
    return { valid: false, error: 'El RUC debe tener 11 dígitos' };
  }

  if (!/^\d+$/.test(ruc)) {
    return { valid: false, error: 'El RUC debe contener solo números' };
  }

  return { valid: true };
}

/**
 * Valida Cédula de Extranjería (Colombia/Perú)
 */
function validateCE(ce: string): ValidationResult {
  if (ce.length < 6 || ce.length > 12) {
    return { valid: false, error: 'La CE debe tener entre 6 y 12 caracteres' };
  }

  if (!/^\d+$/.test(ce)) {
    return { valid: false, error: 'La CE debe contener solo números' };
  }

  return { valid: true };
}

// ─── Document Formatting Functions ──────────────────────────────────────────

/**
 * Formatea un número de documento según su tipo
 */
export function formatDocumentNumber(documentTypeId: string, documentNumber: string): string {
  const cleanNumber = documentNumber.replace(/\./g, '').replace(/-/g, '').replace(/\s/g, '');

  switch (documentTypeId) {
    case 'CI': // Uruguay
      return formatUruguayCI(cleanNumber);
    case 'DNI': // Argentina
      return formatDNI(cleanNumber);
    case 'RUT': // Chile
      return formatRUT(cleanNumber);
    case 'CPF': // Brasil
      return formatCPF(cleanNumber);
    case 'CNPJ': // Brasil
      return formatCNPJ(cleanNumber);
    case 'CC': // Colombia
    case 'CE': // Colombia/Perú
    case 'NIT': // Colombia
    case 'RUC': // Perú
      return cleanNumber; // No tienen formato estándar
    default:
      return documentNumber;
  }
}

/**
 * Formatea CI uruguaya (X.XXX.XXX-X o XX.XXX.XXX-X)
 */
function formatUruguayCI(ci: string): string {
  if (ci.length === 7) {
    return `${ci.slice(0, 1)}.${ci.slice(1, 4)}.${ci.slice(4, 7)}-${ci.slice(7) || ''}`;
  } else if (ci.length === 8) {
    return `${ci.slice(0, 2)}.${ci.slice(2, 5)}.${ci.slice(5, 8)}-${ci.slice(8) || ''}`;
  }
  return ci;
}

/**
 * Formatea DNI argentino (X.XXX.XXX o XX.XXX.XXX)
 */
function formatDNI(dni: string): string {
  if (dni.length === 7) {
    return `${dni.slice(0, 1)}.${dni.slice(1, 4)}.${dni.slice(4, 7)}`;
  } else if (dni.length === 8) {
    return `${dni.slice(0, 2)}.${dni.slice(2, 5)}.${dni.slice(5, 8)}`;
  }
  return dni;
}

/**
 * Formatea RUT chileno (XX.XXX.XXX-X)
 */
function formatRUT(rut: string): string {
  if (rut.length < 2) return rut;

  const body = rut.slice(0, -1);
  const verifier = rut.slice(-1);
  const formattedBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${formattedBody}-${verifier}`;
}

/**
 * Formatea CPF brasileño (XXX.XXX.XXX-XX)
 */
function formatCPF(cpf: string): string {
  if (cpf.length !== 11) return cpf;

  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9, 11)}`;
}

/**
 * Formatea CNPJ brasileño (XX.XXX.XXX/XXXX-XX)
 */
function formatCNPJ(cnpj: string): string {
  if (cnpj.length !== 14) return cnpj;

  return `${cnpj.slice(0, 2)}.${cnpj.slice(2, 5)}.${cnpj.slice(5, 8)}/${cnpj.slice(8, 12)}-${cnpj.slice(12, 14)}`;
}

// ─── Cache Functions ─────────────────────────────────────────────────────────

/**
 * Guarda tipos de documento en caché
 */
export async function cacheIdentificationTypes(
  countryCode: string,
  types: IdentificationType[]
): Promise<void> {
  try {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 horas

    for (const type of types) {
      await supabaseAdmin.from('identification_types_cache').upsert(
        {
          country_code: countryCode,
          document_type_id: type.id,
          document_type_name: type.name,
          min_length: type.min_length,
          max_length: type.max_length,
          cached_at: now.toISOString(),
          expires_at: expiresAt.toISOString(),
        },
        {
          onConflict: 'country_code,document_type_id',
        }
      );
    }

    console.log(`[Validation] Cached ${types.length} document types for country ${countryCode}`);
  } catch (error) {
    console.error('[Validation] Error caching identification types:', error);
  }
}

/**
 * Obtiene tipos de documento desde caché
 */
export async function getCachedIdentificationTypes(
  countryCode: string
): Promise<IdentificationType[] | null> {
  try {
    const { data, error } = await supabaseAdmin
      .from('identification_types_cache')
      .select('*')
      .eq('country_code', countryCode)
      .gt('expires_at', new Date().toISOString());

    if (error || !data || data.length === 0) {
      return null;
    }

    return data.map((row) => ({
      id: row.document_type_id,
      name: row.document_type_name,
      type: 'number',
      min_length: row.min_length,
      max_length: row.max_length,
    }));
  } catch (error) {
    console.error('[Validation] Error fetching cached identification types:', error);
    return null;
  }
}

/**
 * Limpia caché expirada
 */
export async function cleanExpiredCache(): Promise<void> {
  try {
    const { error } = await supabaseAdmin
      .from('identification_types_cache')
      .delete()
      .lt('expires_at', new Date().toISOString());

    if (error) {
      console.error('[Validation] Error cleaning expired cache:', error);
    } else {
      console.log('[Validation] Cleaned expired identification types cache');
    }
  } catch (error) {
    console.error('[Validation] Error cleaning expired cache:', error);
  }
}

// ─── Audit Logging ─────────────────────────────────────────────────────────

/**
 * Registra acceso a documentos para auditoría
 */
export async function logDocumentAccess(
  userId: string,
  countryCode: string,
  documentType: string,
  action: 'view' | 'update' | 'validate',
  documentNumber: string,
  ipAddress?: string
): Promise<void> {
  try {
    await supabaseAdmin.from('document_access_log').insert({
      user_id: userId,
      country_code: countryCode,
      document_type: documentType,
      action,
      document_number: encryptDocumentNumber(documentNumber),
      accessed_at: new Date().toISOString(),
      ip_address: ipAddress,
    });
  } catch (error) {
    console.error('[Validation] Error logging document access:', error);
  }
}
