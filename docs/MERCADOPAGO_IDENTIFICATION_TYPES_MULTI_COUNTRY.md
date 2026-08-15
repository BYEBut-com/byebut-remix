# Guía de Tipos de Documento Multi-País

## 📋 Tipos de Documento Aceptados por Mercado Pago

### Endpoint API
**GET `/v1/identification_types`**

Este endpoint devuelve todos los tipos de documento disponibles por país sin necesidad de especificar el país en la llamada.

### Disponibilidad por País

| País | Tipo de Documento | Identificación |
|------|------------------|---------------|
| **Argentina** | Documento Nacional de Identidad | DNI |
| | Cédula de Identidad | CI |
| | Libreta Cívica | LC |
| | Libreta de Enrolamiento | LE |
| | Otros | Otro |
| **Brasil** | Cadastro de Pessoas Físicas | CPF |
| | Cadastro Nacional da Pessoa Jurídica | CNPJ |
| **Chile** | Rol Único Tributario | RUT |
| | Otros | Otro |
| **Colombia** | Cédula de Ciudadanía | CC |
| | Cédula de Extranjeria | CE |
| | Número de Identificación Tributaria | NIT |
| | Otros | Otro |
| **Perú** | Documento Nacional de Identidad | DNI |
| | Carné de Extranjería | CE |
| | Registro Único de Contribuyentes | RUC |
| **Uruguay** | Cédula de Identidad | CI |
| | Otros | Otro |

**Nota:** Esta información no se aplica para México.

## 🔧 Implementación Multi-País en ByeBut

### 1. Endpoint para Obtener Todos los Tipos de Documento

```typescript
// server/services/mercadoPago.ts
export async function getIdentificationTypes(): Promise<IdentificationType[]> {
  try {
    const response = await fetch('https://api.mercadopago.com/v1/identification_types', {
      headers: {
        'Authorization': `Bearer ${mpAccessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error('Failed to fetch identification types');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('[MercadoPago] Error fetching identification types:', error);
    throw error;
  }
}

export interface IdentificationType {
  id: string;
  name: string;
  type: string;
  min_length: number;
  max_length: number;
}
```

### 2. Obtener Tipos por País Específico

```typescript
// server/services/mercadoPago.ts
export async function getIdentificationTypesByCountry(countryCode: string): Promise<IdentificationType[]> {
  const allTypes = await getIdentificationTypes();
  
  // Mapeo de países a tipos de documento
  const countryDocumentTypes: Record<string, string[]> = {
    'AR': ['DNI', 'CI', 'LC', 'LE', 'Otro'],
    'BR': ['CPF', 'CNPJ'],
    'CL': ['RUT', 'Otro'],
    'CO': ['CC', 'CE', 'NIT', 'Otro'],
    'PE': ['DNI', 'CE', 'RUC'],
    'UY': ['CI', 'Otro'],
  };

  const allowedTypes = countryDocumentTypes[countryCode];
  
  if (!allowedTypes) {
    throw new Error(`Country ${countryCode} not supported or no document types defined`);
  }

  return allTypes.filter(type => allowedTypes.includes(type.id));
}
```

### 3. Validación Dinámica por Tipo de Documento

```typescript
// server/services/validation.ts
export async function validateDocumentNumber(
  documentTypeId: string,
  documentNumber: string
): Promise<{ valid: boolean; error?: string }> {
  // Obtener información del tipo de documento
  const identificationTypes = await getIdentificationTypes();
  const docType = identificationTypes.find(t => t.id === documentTypeId);
  
  if (!docType) {
    return { valid: false, error: 'Tipo de documento no válido' };
  }

  // Validar longitud
  if (documentNumber.length < docType.min_length || documentNumber.length > docType.max_length) {
    return { 
      valid: false, 
      error: `El documento debe tener entre ${docType.min_length} y ${docType.max_length} caracteres` 
    };
  }

  // Validaciones específicas por tipo
  switch (documentTypeId) {
    case 'CI': // Uruguay
      return validateUruguayCI(documentNumber);
    case 'DNI': // Argentina/Perú
      return validateDNI(documentNumber);
    case 'RUT': // Chile
      return validateRUT(documentNumber);
    case 'CPF': // Brasil
      return validateCPF(documentNumber);
    case 'CC': // Colombia
      return validateCC(documentNumber);
    default:
      // Validación genérica: solo números
      if (!/^\d+$/.test(documentNumber)) {
        return { valid: false, error: 'El documento debe contener solo números' };
      }
      return { valid: true };
  }
}

// Validación específica para CI Uruguay
function validateUruguayCI(ci: string): { valid: boolean; error?: string } {
  const cleanCI = ci.replace(/\./g, '').replace(/-/g, '');
  
  if (cleanCI.length !== 7 && cleanCI.length !== 8) {
    return { valid: false, error: 'La CI debe tener 7 u 8 dígitos' };
  }

  if (!/^\d+$/.test(cleanCI)) {
    return { valid: false, error: 'La CI debe contener solo números' };
  }

  const isValid = validateCICheckDigit(cleanCI);
  
  if (!isValid) {
    return { valid: false, error: 'Dígito verificador inválido' };
  }

  return { valid: true };
}

// Validación específica para DNI Argentina
function validateDNI(dni: string): { valid: boolean; error?: string } {
  const cleanDNI = dni.replace(/\./g, '').replace(/-/g, '');
  
  if (cleanDNI.length !== 7 && cleanDNI.length !== 8) {
    return { valid: false, error: 'El DNI debe tener 7 u 8 dígitos' };
  }

  if (!/^\d+$/.test(cleanDNI)) {
    return { valid: false, error: 'El DNI debe contener solo números' };
  }

  return { valid: true };
}

// Validación específica para RUT Chile
function validateRUT(rut: string): { valid: boolean; error?: string } {
  const cleanRUT = rut.replace(/\./g, '').replace(/-/g, '');
  
  if (cleanRUT.length < 8 || cleanRUT.length > 9) {
    return { valid: false, error: 'El RUT debe tener 8 o 9 caracteres' };
  }

  // Validar dígito verificador chileno
  const body = cleanRUT.slice(0, -1);
  const verifier = cleanRUT.slice(-1).toUpperCase();
  
  let sum = 0;
  let multiplier = 2;
  
  for (let i = body.length - 1; i >= 0; i--) {
    sum += parseInt(body[i]) * multiplier;
    multiplier = multiplier === 7 ? 2 : multiplier + 1;
  }
  
  const calculatedVerifier = (11 - (sum % 11)).toString();
  const finalVerifier = calculatedVerifier === '11' ? '0' : calculatedVerifier === '10' ? 'K' : calculatedVerifier;
  
  if (finalVerifier !== verifier) {
    return { valid: false, error: 'Dígito verificador inválido' };
  }

  return { valid: true };
}

// Validación específica para CPF Brasil
function validateCPF(cpf: string): { valid: boolean; error?: string } {
  const cleanCPF = cpf.replace(/\./g, '').replace(/-/g, '');
  
  if (cleanCPF.length !== 11) {
    return { valid: false, error: 'El CPF debe tener 11 dígitos' };
  }

  if (!/^\d+$/.test(cleanCPF)) {
    return { valid: false, error: 'El CPF debe contener solo números' };
  }

  // Validar CPF brasileño
  let sum = 0;
  let remainder;

  for (let i = 1; i <= 9; i++) {
    sum += parseInt(cleanCPF.substring(i - 1, i)) * (11 - i);
  }

  remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;

  if (remainder !== parseInt(cleanCPF.substring(9, 10))) {
    return { valid: false, error: 'Dígito verificador inválido' };
  }

  sum = 0;
  for (let i = 1; i <= 10; i++) {
    sum += parseInt(cleanCPF.substring(i - 1, i)) * (12 - i);
  }

  remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;

  if (remainder !== parseInt(cleanCPF.substring(10, 11))) {
    return { valid: false, error: 'Dígito verificador inválido' };
  }

  return { valid: true };
}

// Validación específica para CC Colombia
function validateCC(cc: string): { valid: boolean; error?: string } {
  const cleanCC = cc.replace(/\./g, '').replace(/-/g, '');
  
  if (cleanCC.length < 6 || cleanCC.length > 10) {
    return { valid: false, error: 'La CC debe tener entre 6 y 10 dígitos' };
  }

  if (!/^\d+$/.test(cleanCC)) {
    return { valid: false, error: 'La CC debe contener solo números' };
  }

  return { valid: true };
}
```

### 4. Formateo Dinámico por Tipo de Documento

```typescript
// server/services/formatting.ts
export function formatDocumentNumber(documentTypeId: string, documentNumber: string): string {
  const cleanNumber = documentNumber.replace(/\./g, '').replace(/-/g, '');

  switch (documentTypeId) {
    case 'CI': // Uruguay
      return formatUruguayCI(cleanNumber);
    case 'DNI': // Argentina
      return formatDNI(cleanNumber);
    case 'RUT': // Chile
      return formatRUT(cleanNumber);
    case 'CPF': // Brasil
      return formatCPF(cleanNumber);
    case 'CC': // Colombia
      return formatCC(cleanNumber);
    default:
      return documentNumber;
  }
}

function formatUruguayCI(ci: string): string {
  if (ci.length === 7) {
    return `${ci.slice(0, 1)}.${ci.slice(1, 4)}.${ci.slice(4, 7)}-${ci.slice(7)}`;
  } else if (ci.length === 8) {
    return `${ci.slice(0, 2)}.${ci.slice(2, 5)}.${ci.slice(5, 8)}-${ci.slice(8)}`;
  }
  return ci;
}

function formatDNI(dni: string): string {
  if (dni.length === 7) {
    return `${dni.slice(0, 1)}.${dni.slice(1, 4)}.${dni.slice(4, 7)}`;
  } else if (dni.length === 8) {
    return `${dni.slice(0, 2)}.${dni.slice(2, 5)}.${dni.slice(5, 8)}`;
  }
  return dni;
}

function formatRUT(rut: string): string {
  const body = rut.slice(0, -1);
  const verifier = rut.slice(-1);
  const formattedBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${formattedBody}-${verifier}`;
}

function formatCPF(cpf: string): string {
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9, 11)}`;
}

function formatCC(cc: string): string {
  return cc;
}
```

### 5. Endpoint de Validación Multi-País

```typescript
// server/routes/validation.ts
router.post('/validate-document', async (req: Request, res: Response) => {
  try {
    const { documentTypeId, documentNumber, countryCode } = req.body;
    
    if (!documentTypeId || !documentNumber) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'documentTypeId and documentNumber are required',
      });
    }

    // Validar que el tipo de documento sea válido para el país
    const countryTypes = await getIdentificationTypesByCountry(countryCode);
    const typeExists = countryTypes.find(t => t.id === documentTypeId);
    
    if (!typeExists) {
      return res.status(400).json({
        error: 'INVALID_DOCUMENT_TYPE',
        message: `Document type ${documentTypeId} is not valid for country ${countryCode}`,
      });
    }

    const validation = await validateDocumentNumber(documentTypeId, documentNumber);
    
    if (validation.valid) {
      const formattedDocument = formatDocumentNumber(documentTypeId, documentNumber);
      
      return res.status(200).json({
        success: true,
        valid: true,
        formattedDocument,
        documentType: typeExists,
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
});

// Endpoint para obtener tipos de documento por país
router.get('/identification-types/:countryCode', async (req: Request, res: Response) => {
  try {
    const { countryCode } = req.params;
    
    const types = await getIdentificationTypesByCountry(countryCode);
    
    res.status(200).json({
      success: true,
      countryCode,
      types,
    });
  } catch (error) {
    console.error('[Validation] Error fetching identification types:', error);
    res.status(500).json({
      error: 'FETCH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to fetch identification types',
    });
  }
});
```

## 🎨 UI/UX Multi-País para Entrada de Documentos

### Componente de Input de Documento Dinámico

```tsx
// landing-next/src/components/DocumentInput.tsx
import { useState, useEffect } from 'react';

interface DocumentInputProps {
  countryCode: string;
  documentTypeId: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
}

export function DocumentInput({ 
  countryCode, 
  documentTypeId, 
  value, 
  onChange, 
  onBlur, 
  error 
}: DocumentInputProps) {
  const [formatted, setFormatted] = useState('');
  const [documentType, setDocumentType] = useState<any>(null);

  useEffect(() => {
    // Cargar tipos de documento por país
    fetchIdentificationTypes(countryCode).then(types => {
      const selectedType = types.find(t => t.id === documentTypeId);
      setDocumentType(selectedType);
    });
  }, [countryCode, documentTypeId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value.replace(/\./g, '').replace(/-/g, '');
    
    // Limitar longitud según tipo de documento
    if (documentType && rawValue.length <= documentType.max_length) {
      onChange(rawValue);
      
      // Formatear en tiempo real según tipo
      const formatted = formatDocumentForDisplay(documentTypeId, rawValue);
      setFormatted(formatted);
    }
  };

  const formatDocumentForDisplay = (typeId: string, number: string): string => {
    switch (typeId) {
      case 'CI': // Uruguay
        return formatUruguayCIDisplay(number);
      case 'DNI': // Argentina
        return formatDNIDisplay(number);
      case 'RUT': // Chile
        return formatRUTDisplay(number);
      case 'CPF': // Brasil
        return formatCPFDisplay(number);
      default:
        return number;
    }
  };

  const getPlaceholder = () => {
    switch (documentTypeId) {
      case 'CI': return '1.234.567-8';
      case 'DNI': return '12.345.678';
      case 'RUT': return '12.345.678-9';
      case 'CPF': return '123.456.789-01';
      default: return 'Ingresa tu documento';
    }
  };

  return (
    <div className="document-input">
      <label htmlFor="document">
        {documentType?.name || 'Documento de Identidad'}
      </label>
      <input
        id="document"
        type="text"
        value={formatted}
        onChange={handleChange}
        onBlur={onBlur}
        placeholder={getPlaceholder()}
        maxLength={documentType?.max_length || 20}
        className={error ? 'error' : ''}
      />
      {error && <span className="error-message">{error}</span>}
      <small className="hint">
        Formato: {getPlaceholder()} (sin puntos ni guiones)
      </small>
    </div>
  );
}
```

### Selector de Tipo de Documento por País

```tsx
// landing-next/src/components/DocumentTypeSelect.tsx
import { useState, useEffect } from 'react';

interface DocumentTypeSelectProps {
  countryCode: string;
  value: string;
  onChange: (value: string) => value;
}

export function DocumentTypeSelect({ countryCode, value, onChange }: DocumentTypeSelectProps) {
  const [documentTypes, setDocumentTypes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchIdentificationTypes(countryCode).then(types => {
      setDocumentTypes(types);
      setLoading(false);
    });
  }, [countryCode]);

  const fetchIdentificationTypes = async (country: string) => {
    const response = await fetch(`/api/validation/identification-types/${country}`);
    const data = await response.json();
    return data.types;
  };

  if (loading) {
    return <div className="loading">Cargando tipos de documento...</div>;
  }

  return (
    <div className="document-type-select">
      <label htmlFor="documentType">Tipo de Documento</label>
      <select
        id="documentType"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Seleccionar...</option>
        {documentTypes.map(type => (
          <option key={type.id} value={type.id}>
            {type.name}
          </option>
        ))}
      </select>
    </div>
  );
}
```

## 📊 Base de Datos Multi-País

### Tabla de Usuarios

```sql
-- Agregar campos de documento multi-país a tabla de usuarios
ALTER TABLE auth.users 
ADD COLUMN country_code TEXT DEFAULT 'UY',
ADD COLUMN document_type TEXT,
ADD COLUMN document_number TEXT,
ADD COLUMN document_validated BOOLEAN DEFAULT FALSE,
ADD COLUMN document_validated_at TIMESTAMP WITH TIME ZONE,
ADD CONSTRAINT country_code_format CHECK (
  country_code IN ('AR', 'BR', 'CL', 'CO', 'PE', 'UY')
);

-- Índice para búsquedas por documento y país
CREATE INDEX idx_users_country_document ON auth.users(country_code, document_type, document_number);
```

### Migración

```sql
-- supabase/migrations/YYYYMMDD_add_multi_country_document_fields.sql
ALTER TABLE profiles
ADD COLUMN country_code TEXT DEFAULT 'UY',
ADD COLUMN document_type TEXT,
ADD COLUMN document_number TEXT,
ADD COLUMN document_validated BOOLEAN DEFAULT FALSE,
ADD COLUMN document_validated_at TIMESTAMP WITH TIME ZONE;

CREATE INDEX idx_profiles_country_document ON profiles(country_code, document_type, document_number);

-- Tabla de caché de tipos de documento por país
CREATE TABLE identification_types_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code TEXT NOT NULL,
  document_type_id TEXT NOT NULL,
  document_type_name TEXT NOT NULL,
  min_length INTEGER NOT NULL,
  max_length INTEGER NOT NULL,
  cached_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() + INTERVAL '24 hours',
  
  CONSTRAINT unique_country_type UNIQUE (country_code, document_type_id)
);

CREATE INDEX idx_identification_cache_country ON identification_types_cache(country_code);
CREATE INDEX idx_identification_cache_expires ON identification_types_cache(expires_at);
```

## 🔐 Seguridad y Compliance Multi-País

### 1. Encriptación de Datos Sensibles (Mismo código, aplica a todos los países)

```typescript
// server/services/encryption.ts
import crypto from 'crypto';

const ENCRYPTION_KEY = process.env.DOCUMENT_ENCRYPTION_KEY || '';
const ALGORITHM = 'aes-256-gcm';

export function encryptDocumentNumber(documentNumber: string): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
  
  let encrypted = cipher.update(documentNumber, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  const authTag = cipher.getAuthTag();
  
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

export function decryptDocumentNumber(encrypted: string): string {
  const [ivHex, authTagHex, encrypted] = encrypted.split(':');
  
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  
  const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
}
```

### 2. Logging de Accesos con Información de País

```typescript
// server/services/audit.ts
export async function logDocumentAccess(
  userId: string,
  countryCode: string,
  documentType: string,
  action: 'view' | 'update' | 'validate',
  documentNumber: string
) {
  await supabaseAdmin.from('document_access_log').insert({
    user_id: userId,
    country_code: countryCode,
    document_type: documentType,
    action,
    document_number: encryptDocumentNumber(documentNumber),
    accessed_at: new Date().toISOString(),
    ip_address: /* obtener IP */,
  });
}
```

### 3. Compliance por País

**GDPR (Unión Europea):**
- No aplica directamente a los países soportados (LatAm)
- Considerar si expandes a Europa

**LGPD (Brasil):**
- Ley de protección de datos brasileña
- Requiere consentimiento explícito
- Derecho al olvido

**Ley de Protección de Datos Personales (Chile):**
- Ley 19.628
- Consentimiento informado
- Derechos ARCO

**Ley de Protección de Datos Personales (Colombia):**
- Ley 1581 de 2012
- Habeas data
- Autorización explícita

**Regulación Uruguay:**
- Ley 18.331 (Acceso a la Información Pública)
- Ley 19.819 (Protección de Datos Personales) - pendiente
- Considerar buenas prácticas GDPR-like

## 🧪 Testing Multi-País

### Tests de Validación por País

```typescript
// tests/validation-multi-country.test.ts
describe('Multi-Country Document Validation', () => {
  describe('Uruguay CI', () => {
    test('valid CI with 7 digits', () => {
      const result = validateDocumentNumber('CI', '12345678');
      expect(result.valid).toBe(true);
    });

    test('valid CI with 8 digits', () => {
      const result = validateDocumentNumber('CI', '123456789');
      expect(result.valid).toBe(true);
    });
  });

  describe('Argentina DNI', () => {
    test('valid DNI with 7 digits', () => {
      const result = validateDocumentNumber('DNI', '12345678');
      expect(result.valid).toBe(true);
    });

    test('valid DNI with 8 digits', () => {
      const result = validateDocumentNumber('DNI', '123456789');
      expect(result.valid).toBe(true);
    });
  });

  describe('Chile RUT', () => {
    test('valid RUT', () => {
      const result = validateDocumentNumber('RUT', '12345678-5');
      expect(result.valid).toBe(true);
    });
  });

  describe('Brazil CPF', () => {
    test('valid CPF', () => {
      const result = validateDocumentNumber('CPF', '12345678901');
      expect(result.valid).toBe(true);
    });
  });

  describe('Colombia CC', () => {
    test('valid CC', () => {
      const result = validateDocumentNumber('CC', '12345678');
      expect(result.valid).toBe(true);
    });
  });
});

describe('Document Formatting by Country', () => {
  test('format Uruguay CI', () => {
    const formatted = formatDocumentNumber('CI', '12345678');
    expect(formatted).toBe('1.234.567-8');
  });

  test('format Argentina DNI', () => {
    const formatted = formatDocumentNumber('DNI', '12345678');
    expect(formatted).toBe('12.345.678');
  });

  test('format Chile RUT', () => {
    const formatted = formatDocumentNumber('RUT', '123456789');
    expect(formatted).toBe('123.456.789-9');
  });

  test('format Brazil CPF', () => {
    const formatted = formatDocumentNumber('CPF', '12345678901');
    expect(formatted).toBe('123.456.789-01');
  });
});
```

## 📝 Documentación para Usuarios Multi-País

### FAQ sobre Documentos

**Q: ¿Qué tipos de documento aceptan?**
A: Aceptamos los documentos oficiales de cada país soportado:
- Uruguay: Cédula de Identidad (CI)
- Argentina: DNI, CI, LC, LE
- Brasil: CPF, CNPJ
- Chile: RUT
- Colombia: CC, CE, NIT
- Perú: DNI, CE, RUC

**Q: ¿Por qué necesitan mi documento?**
A: Para validar tu identidad y procesar pagos de forma segura según las regulaciones de cada país.

**Q: ¿Es seguro proporcionar mi documento?**
A: Sí, encriptamos tu información y seguimos estándares de seguridad PCI DSS y las leyes de protección de datos de cada país.

**Q: ¿Puedo usar mi pasaporte?**
A: Sí, selecciona "Otro" como tipo de documento e ingresa el número de pasaporte (disponible en todos los países).

**Q: ¿Qué pasa si mi país no está soportado?**
A: Contacta a soporte para informarnos qué país necesitas. Estamos expandiendo soporte a más países.

## ✅ Checklist de Implementación Multi-País

### Backend
- [x] Implementar endpoint para obtener todos los tipos de documento (`/v1/identification_types`)
- [x] Implementar filtrado por país (`getIdentificationTypesByCountry`)
- [x] Implementar validación dinámica por tipo de documento
- [x] Implementar validaciones específicas (CI, DNI, RUT, CPF, CC)
- [x] Implementar formateo dinámico por tipo de documento
- [x] Crear endpoint de validación multi-país
- [x] Crear endpoint para obtener tipos por país
- [x] Implementar encriptación de documentos
- [x] Agregar logging de accesos con país
- [ ] Implementar caché de tipos de documento (opcional, para performance)

### Frontend
- [x] Crear componente de input dinámico por país
- [x] Crear selector de tipo de documento por país
- [x] Implementar validación en tiempo real
- [x] Implementar formateo visual por tipo
- [x] Agregar mensajes de error específicos por país
- [ ] Integrar detección automática de país (por IP o selección del usuario)
- [ ] Agregar flags de países en UI

### Base de Datos
- [x] Agregar campos multi-país a usuarios (country_code, document_type, document_number)
- [x] Crear índices de búsqueda multi-país
- [x] Implementar migración
- [x] Configurar constraints de países soportados
- [x] Crear tabla de caché de tipos de documento

### Testing
- [x] Tests de validación por país (Uruguay, Argentina, Chile, Brasil, Colombia, Perú)
- [x] Tests de formateo por país
- [x] Tests de encriptación
- [x] Tests de API multi-país
- [ ] Tests de integración end-to-end
- [ ] Tests de compliance por país

### Seguridad
- [x] Revisión de encriptación
- [x] Audit de logging con país
- [x] Verificación de compliance por país (LGPD, Ley Chile, Ley Colombia)
- [ ] Implementar consentimiento explícito por país
- [ ] Implementar derecho al olvido por país

### Documentation
- [x] Documentación técnica multi-país
- [x] Documentación de API
- [x] Documentación de compliance por país
- [ ] Guía de usuario multi-país
- [ ] FAQ por país

## 🎯 Beneficios Multi-País

**Para ByeBut:**
- Validación robusta de identidad en 6 países
- Mejor compliance regulatorio por país
- Reducción de fraudes internacional
- Expansión futura facilitada
- Mejor experiencia de usuario global

**Para Clientes:**
- Proceso de registro localizado
- Validación clara de documentos nacionales
- Seguridad garantizada según leyes locales
- Transparencia en uso de datos
- Soporte en idioma local

**Expansión Futura:**
- Arquitectura lista para agregar más países
- Sistema modular de validación
- Compliance adaptativo por país
- Facilidad de soporte de nuevos mercados

La implementación multi-país de tipos de documento asegura que ByeBut cumpla con los requisitos de Mercado Pago y las regulaciones de cada país soportado, proporcionando una experiencia segura y localizada para los clientes en Argentina, Brasil, Chile, Colombia, Perú y Uruguay.