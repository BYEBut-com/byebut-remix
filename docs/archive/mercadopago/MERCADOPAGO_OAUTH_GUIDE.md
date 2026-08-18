# Guía de OAuth para ByeBut

## 📋 ¿Qué es OAuth?

OAuth es un protocolo de autorización que permite que las aplicaciones tengan acceso limitado a la información privada de las cuentas de Mercado Pago sin necesidad de obtener las credenciales de los vendedores.

### Conceptos Clave

**Access Token:**
- Código utilizado para acceder a recursos protegidos
- Representa autorización otorgada por un vendedor a una aplicación
- Contiene scopes y tiempo de vigencia limitado
- Se usa en requests de origen público

**Temporary Grants:**
- Códigos temporales para intercambiar por Access Token
- Solo se usan con servidor de autorización
- **authorization_code**: 10 minutos, uso único
- **refresh_token**: 6 meses, reutilizable

**Validez de Tokens:**
- **Authorization code (code)**: 10 minutos
- **Access Token (Authorization Code)**: 180 días (6 meses)
- **Access Token (Client Credentials)**: 6 horas

## 🔐 Flujos de Acceso (Grant Types)

Mercado Pago ofrece 3 flujos de acceso:

### 1. Authorization Code Flow

**Cuándo usar:**
- Acceder a recursos en nombre de un tercero
- Requiere autorización explícita del usuario
- ByeBut actúa como plataforma para otros integradores

**Características:**
- Basado en redirección
- Intervención del usuario para autorizar
- Devuelve authorization_code, access_token y refresh_token
- Access token puede renovarse sin interacción del usuario

**Relevancia para ByeBut:**
- **Si ByeBut es una plataforma marketplace**: Permitir que empresas integren sus cuentas de Mercado Pago
- **Si ByeBut ofrece gestión de pagos para terceros**: Clientes pueden autorizar acceso a sus cuentas
- **Si ByeBut tiene modelo de agencia**: Manejar pagos de múltiples cuentas

### 2. Refresh Token Flow

**Cuándo usar:**
- Access Token expiró o es inválido
- Renovar sin interacción del usuario
- Solo después de haber usado Authorization Code

**Características:**
- Intercambia refresh_token por nuevo access_token
- No requiere interacción del usuario
- Refresh token válido por 6 meses
- **IMPORTANTE**: Cada vez que se renueva el access_token, también se renueva el refresh_token
- **REQUISITO**: Solo es posible si la aplicación retornó `scope: offline_access` y el vendedor autorizó previamente

**Validez:**
- Access Token renovado: 180 días (6 meses)
- Refresh Token renovado: 6 meses

**Relevancia para ByeBut:**
- Mantener acceso continuo a cuentas de terceros
- Automatizar renovación de tokens
- Evitar interrupciones en servicios
- **IMPORTANTE**: Almacenar nuevo refresh_token cada vez que se renueva

### 3. Client Credentials Flow

**Cuándo usar:**
- Acceder a recursos propios (en nombre propio)
- Sin interacción del usuario
- Usar credenciales propias de la aplicación

**Características:**
- Solo usa credenciales de la aplicación
- No actúa en nombre de usuario
- No accede a datos de terceros

**Relevancia para ByeBut:**
- **Flujo actual**: ByeBut usa ACCESS_TOKEN para acceder a sus propios recursos
- **Ya implementado**: Credenciales en `.env` y uso directo de Access Token
- **Modelo SaaS**: ByeBut procesa pagos a través de su propia cuenta

## 🎯 Casos de Uso para ByeBut

### Caso 1: ByeBut como Plataforma Marketplace

**Escenario:** ByeBut permite que empresas independientes integren sus cuentas de Mercado Pago para recibir pagos a través de la plataforma.

**Flujo requerido:** Authorization Code Flow

**Implementación:**

```typescript
// server/services/oauth.ts
export async function getAuthorizationUrl(redirectUri: string, state: string) {
  const { APP_ID } = process.env;

  const authUrl = new URL('https://auth.mercadopago.com/authorization');
  authUrl.searchParams.append('client_id', APP_ID);
  authUrl.searchParams.append('response_type', 'code');
  authUrl.searchParams.append('redirect_uri', redirectUri);
  authUrl.searchParams.append('platform_id', 'mp');
  authUrl.searchParams.append('state', state);

  return authUrl.toString();
}

export async function exchangeCodeForToken(
  code: string,
  redirectUri: string,
  codeVerifier?: string
) {
  const { APP_ID, APP_SECRET } = process.env;

  const requestBody: any = {
    client_id: APP_ID,
    client_secret: APP_SECRET,
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
  };

  // Si se usa PKCE, agregar code_verifier
  if (codeVerifier) {
    requestBody.code_verifier = codeVerifier;
  }

  const response = await fetch('https://api.mercadopago.com/oauth/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    throw new Error('Failed to exchange code for token');
  }

  const data = await response.json();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    scope: data.scope,
  };
}

export async function refreshToken(refreshToken: string) {
  const { APP_ID, APP_SECRET } = process.env;

  const response = await fetch('https://api.mercadopago.com/oauth/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: APP_ID,
      client_secret: APP_SECRET,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  });

  if (!response.ok) {
    throw new Error('Failed to refresh token');
  }

  const data = await response.json();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    scope: data.scope,
  };
}
```

**Endpoints:**

```typescript
// server/routes/oauth.ts
router.get('/oauth/authorize', async (req: Request, res: Response) => {
  try {
    const { redirect_uri } = req.query;
    
    // Generar state único para este intento
    const state = crypto.randomBytes(16).toString('hex');
    
    // Guardar state en sesión o base de datos temporal
    await supabaseAdmin.from('oauth_states').insert({
      state,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(), // 10 minutos
    });
    
    const authUrl = await getAuthorizationUrl(
      redirect_uri as string,
      state
    );
    
    res.redirect(authUrl);
  } catch (error) {
    console.error('[OAuth] Error generating auth URL:', error);
    res.status(500).json({
      error: 'AUTH_URL_FAILED',
      message: error instanceof Error ? error.message : 'Failed to generate auth URL',
    });
  }
});

router.get('/oauth/callback', async (req: Request, res: Response) => {
  try {
    const { code, state, redirect_uri } = req.query;

    if (!code) {
      return res.status(400).json({
        error: 'MISSING_CODE',
        message: 'Authorization code is required',
      });
    }

    if (!state) {
      return res.status(400).json({
        error: 'MISSING_STATE',
        message: 'State parameter is required',
      });
    }

    // Verificar que el state sea válido
    const { data: stateRecord } = await supabaseAdmin
      .from('oauth_states')
      .select('*')
      .eq('state', state as string)
      .single();

    if (!stateRecord || new Date(stateRecord.expires_at) < new Date()) {
      return res.status(400).json({
        error: 'INVALID_STATE',
        message: 'State is invalid or expired',
      });
    }

    // Borrar state después de usarlo
    await supabaseAdmin
      .from('oauth_states')
      .delete()
      .eq('state', state as string);

    const tokens = await exchangeCodeForToken(
      code as string,
      redirect_uri as string
    );

    // Guardar tokens en base de datos
    await supabaseAdmin.from('oauth_tokens').insert({
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      expires_in: tokens.expiresIn,
      scope: tokens.scope,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + tokens.expiresIn * 1000).toISOString(),
    });

    res.status(200).json({
      success: true,
      tokens,
    });
  } catch (error) {
    console.error('[OAuth] Error exchanging code for token:', error);
    res.status(500).json({
      error: 'TOKEN_EXCHANGE_FAILED',
      message: error instanceof Error ? error.message : 'Failed to exchange code for token',
    });
  }
});

router.post('/oauth/refresh', async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        error: 'MISSING_REFRESH_TOKEN',
        message: 'Refresh token is required',
      });
    }

    const tokens = await refreshToken(refreshToken);

    // Actualizar tokens en base de datos
    await supabaseAdmin
      .from('oauth_tokens')
      .update({
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
        expires_in: tokens.expiresIn,
        expires_at: new Date(Date.now() + tokens.expiresIn * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('refresh_token', refreshToken);

    res.status(200).json({
      success: true,
      tokens,
    });
  } catch (error) {
    console.error('[OAuth] Error refreshing token:', error);
    res.status(500).json({
      error: 'TOKEN_REFRESH_FAILED',
      message: error instanceof Error ? error.message : 'Failed to refresh token',
    });
  }
});
```

### Caso 2: ByeBut como SaaS (Modelo Actual)

**Escenario:** ByeBut procesa pagos a través de su propia cuenta de Mercado Pago. No actúa en nombre de terceros.

**Flujo requerido:** Client Credentials Flow

**Implementación actual:**

```typescript
// server/services/mercadoPago.ts
// El Access Token se obtiene una vez vía endpoint /oauth/token con client_credentials
// Y se renueva cada 6 horas automáticamente

export async function getClientCredentialsToken() {
  const { APP_ID, APP_SECRET } = process.env;

  const response = await fetch('https://api.mercadopago.com/oauth/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: APP_ID,
      client_secret: APP_SECRET,
      grant_type: 'client_credentials',
    }),
  });

  if (!response.ok) {
    throw new Error('Failed to get client credentials token');
  }

  const data = await response.json();
  return {
    accessToken: data.access_token,
    expiresIn: data.expires_in, // 6 horas
    scope: data.scope,
  };
}
```

**Validez del Token:**
- **Access Token (Client Credentials)**: 6 horas
- **IMPORTANTE**: Renovar antes de 6 horas para evitar interrupciones

**Implementación actual:**
```typescript
// server/services/mercadoPago.ts
const mpAccessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;

// ByeBut usa su propio Access Token para acceder a sus recursos
const orderClient = new Order(mpAccessToken);
const preapproval = new Preapproval(mpAccessToken);
const paymentClient = new Payment(mpAccessToken);
```

**Automatización de Renovación:**
```typescript
// server/cron/oauth.ts
export async function refreshClientCredentialsToken() {
  try {
    const token = await getClientCredentialsToken();
    
    // Actualizar en .env o base de datos
    await supabaseAdmin.from('client_credentials_token').upsert({
      access_token: token.accessToken,
      expires_in: token.expiresIn,
      expires_at: new Date(Date.now() + token.expiresIn * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    });

    console.log('[OAuth] Client credentials token refreshed');
    return token;
  } catch (error) {
    console.error('[OAuth] Error refreshing client credentials token:', error);
    throw error;
  }
}

// Ejecutar cada 5 horas (antes de que expire a las 6 horas)
cron.schedule('0 */5 * * *', async () => {
  console.log('[Cron] Refreshing client credentials token...');
  await refreshClientCredentialsToken();
});
```

**Ventajas:**
- Simplicidad: No requiere OAuth flow
- Control: ByeBut tiene control total de su cuenta
- Seguridad: Credenciales administradas internamente

**Limitaciones:**
- No puede actuar en nombre de terceros
- No puede acceder a datos de usuarios
- Modelo menos escalable para marketplace

## 🔒 PKCE (Proof Key for Code Exchange)

### ¿Qué es PKCE?

Protocolo de seguridad usado con OAuth para proteger contra ataques de código malicioso durante el intercambio de códigos de autorización por Access Token.

### Cómo Funciona

1. **Generar verifier**: String aleatorio generado por el cliente
2. **Crear challenge**: Verifier transformado usando SHA-256
3. **Enviar challenge**: En authorization request
4. **Verificar**: Mercado Pago verifica que el challenge coincide con el verifier

### Implementación con PKCE

```typescript
// server/services/oauth.ts
import crypto from 'crypto';

export function generatePKCE() {
  // Generar verifier (43-128 caracteres)
  const verifier = crypto.randomBytes(32).toString('base64url');
  
  // Crear challenge (SHA-256 hash del verifier, en base64url)
  const challenge = crypto
    .createHash('sha256')
    .update(verifier)
    .digest('base64url');

  return { verifier, challenge };
}

export async function getAuthorizationUrlWithPKCE(redirectUri: string) {
  const { APP_ID, REDIRECT_URI } = process.env;
  const { verifier, challenge } = generatePKCE();

  // Guardar verifier en sesión o base de datos temporal
  await supabaseAdmin.from('pkce_verifiers').insert({
    verifier,
    created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(), // 10 minutos
  });

  const authUrl = new URL('https://auth.mercadopago.com.uy/authorization');
  authUrl.searchParams.append('client_id', APP_ID);
  authUrl.searchParams.append('response_type', 'code');
  authUrl.searchParams.append('redirect_uri', redirectUri || REDIRECT_URI);
  authUrl.searchParams.append('platform_id', 'mp');
  authUrl.searchParams.append('code_challenge', challenge);
  authUrl.searchParams.append('code_challenge_method', 'S256');

  return authUrl.toString();
}

export async function exchangeCodeForTokenWithPKCE(
  code: string,
  redirectUri: string,
  verifier: string
) {
  const { APP_ID, APP_SECRET, REDIRECT_URI } = process.env;

  const response = await fetch('https://api.mercadopago.com/oauth/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: APP_ID,
      client_secret: APP_SECRET,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri || REDIRECT_URI,
      code_verifier: verifier,
    }),
  });

  if (!response.ok) {
    throw new Error('Failed to exchange code for token with PKCE');
  }

  const data = await response.json();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    scope: data.scope,
  };
}
```

## 📊 Base de Datos para OAuth

### Tabla de OAuth Tokens

```sql
-- supabase/migrations/YYYYMMDD_add_oauth_tokens.sql
CREATE TABLE oauth_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  expires_in INTEGER NOT NULL,
  scope TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT positive_expires CHECK (expires_in > 0)
);

CREATE INDEX idx_oauth_tokens_user ON oauth_tokens(user_id);
CREATE INDEX idx_oauth_tokens_expires ON oauth_tokens(expires_at);
CREATE INDEX idx_oauth_tokens_refresh ON oauth_tokens(refresh_token);
```

### Tabla de OAuth States

```sql
-- supabase/migrations/YYYYMMDD_add_oauth_states.sql
CREATE TABLE oauth_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state TEXT NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_oauth_states_expires ON oauth_states(expires_at);
```

```sql
-- supabase/migrations/YYYYMMDD_add_pkce_verifiers.sql
CREATE TABLE pkce_verifiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  verifier TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_pkce_verifiers_expires ON pkce_verifiers(expires_at);
```

## 🔄 Automatización de Refresh Token

### Cron Job para Renovación Automática

```typescript
// server/cron/oauth.ts
export async function refreshExpiredTokens() {
  try {
    // Buscar tokens que expiran en las próximas 24 horas
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const { data: tokens } = await supabaseAdmin
      .from('oauth_tokens')
      .select('*')
      .lte('expires_at', tomorrow.toISOString())
      .gt('expires_at', now.toISOString());

    let refreshedCount = 0;

    for (const token of tokens) {
      try {
        const newTokens = await refreshToken(token.refresh_token);

        await supabaseAdmin
          .from('oauth_tokens')
          .update({
            access_token: newTokens.accessToken,
            refresh_token: newTokens.refreshToken,
            expires_in: newTokens.expiresIn,
            expires_at: new Date(Date.now() + newTokens.expiresIn * 1000).toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', token.id);

        refreshedCount++;
      } catch (error) {
        console.error(`[OAuth] Error refreshing token ${token.id}:`, error);
      }
    }

    console.log(`[OAuth] Refreshed ${refreshedCount} tokens`);
    return { refreshedCount };
  } catch (error) {
    console.error('[OAuth] Error refreshing expired tokens:', error);
    throw error;
  }
}
```

### Programación

```typescript
// server/cron/scheduler.ts
import cron from 'node-cron';

// Ejecutar cada 6 horas
cron.schedule('0 */6 * * *', async () => {
  console.log('[Cron] Refreshing OAuth tokens...');
  await refreshExpiredTokens();
});
```

## 🔄 Gestión de Access Token

### Formas de Deshabilitar/Invalidar Tokens

Los Access Tokens y temporary grants pueden deshabilitarse de las siguientes formas:

1. **Expiración**: Después del tiempo establecido, el token caduca automáticamente
2. **Cambio de contraseña de usuario**: El vendedor puede revocar todas las credenciales
3. **Revocación de autorización**: Elimina todos los tokens asociados
4. **Lavado de credenciales por fraude**: Seguridad revoca todas las credenciales
5. **Limpieza de sesión de usuario**: Actualiza todos los tokens
6. **Eliminación de la aplicación**: Elimina todos los tokens de la aplicación

### Webhooks de Autorización

Mercado Pago puede enviar notificaciones webhooks cuando:
- Un vendedor autoriza tu aplicación
- Un vendedor desautoriza tu aplicación

**Implementación:**

```typescript
// server/services/webhooks.ts
export async function handleOAuthWebhook(data: any) {
  if (data.action === 'authorized') {
    // Vendedor autorizó la aplicación
    await supabaseAdmin.from('oauth_authorizations').insert({
      user_id: data.user_id,
      application_id: data.application_id,
      authorized_at: new Date().toISOString(),
    });
  } else if (data.action === 'revoked') {
    // Vendedor desautorizó la aplicación
    await supabaseAdmin
      .from('oauth_tokens')
      .delete()
      .eq('user_id', data.user_id);
  }
}
```

## 📋 Buenas Prácticas de OAuth

### 1. Uso Correcto de Headers

**SIEMPRE usar:**
- `accept`: Para especificar el formato de respuesta esperado
- `content-type`: Para especificar el formato del cuerpo de la solicitud

**NO agregar headers extra:**
- Evitar agregar valores que no sean parte de la integración
- Esto puede causar errores

```typescript
// CORRECTO
const response = await fetch('https://api.mercadopago.com/oauth/token', {
  method: 'POST',
  headers: {
    'accept': 'application/json',
    'content-type': 'application/json',
  },
  body: JSON.stringify(requestBody),
});

// INCORRECTO
const response = await fetch('https://api.mercadopago.com/oauth/token', {
  method: 'POST',
  headers: {
    'accept': 'application/json',
    'content-type': 'application/json',
    'x-custom-header': 'value', // NO agregar headers extra
  },
  body: JSON.stringify(requestBody),
});
```

### 2. Uso Correcto de Params

**SOLO usar params solicitados:**
- No agregar valores no requeridos
- Esto causará código de error

```typescript
// CORRECTO
const requestBody = {
  client_id: APP_ID,
  client_secret: APP_SECRET,
  grant_type: 'authorization_code',
  code,
  redirect_uri: redirectUri,
};

// INCORRECTO
const requestBody = {
  client_id: APP_ID,
  client_secret: APP_SECRET,
  grant_type: 'authorization_code',
  code,
  redirect_uri: redirectUri,
  custom_param: 'value', // NO agregar params extra
};
```

### 3. Uso Correcto de Query Params

**IMPORTANTE:**
- NO enviar parámetros en Query Params
- Enviar parámetros en el cuerpo de la solicitud (body)
- Como se indica en Referencia de API

```typescript
// CORRECTO
const response = await fetch('https://api.mercadopago.com/oauth/token', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    client_id: APP_ID,
    client_secret: APP_SECRET,
    grant_type: 'client_credentials',
  }),
});

// INCORRECTO
const response = await fetch('https://api.mercadopago.com/oauth/token?client_id=APP_ID', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    client_secret: APP_SECRET,
    grant_type: 'client_credentials',
  }),
});
```

### 4. Uso Correcto del Campo `grant_type`

**SIEMPRE usar valores válidos:**
- `authorization_code`: Para flujo Authorization Code
- `client_credentials`: Para flujo Client Credentials
- `refresh_token`: Para flujo Refresh Token

**NO usar otros valores:**
- Esto causará error

```typescript
// CORRECTO
{
  grant_type: 'authorization_code', // válido
  grant_type: 'client_credentials', // válido
  grant_type: 'refresh_token', // válido
}

// INCORRECTO
{
  grant_type: 'custom_value', // inválido
}
```

### 5. Uso del Campo `state` en Authorization Code

**RECOMENDADO para seguridad:**
- Incluir parámetro `state` en el flujo
- Garantizar que la respuesta pertenezca a la misma aplicación
- Debe ser único para cada intento
- No incluir información sensible

**Redirect URI estático:**
- Asegúrate que `redirect_uri` sea una URL estática
- Si necesitas enviar parámetros adicionales, usa `state`
- Error si `redirect_uri` no coincide exactamente con la configuración

```typescript
// CORRECTO
const state = crypto.randomBytes(16).toString('hex'); // único, sin info sensible
const authUrl = `https://auth.mercadopago.com/authorization?client_id=${APP_ID}&response_type=code&redirect_uri=${REDIRECT_URI}&state=${state}`;

// INCORRECTO
const authUrl = `https://auth.mercadopago.com/authorization?client_id=${APP_ID}&response_type=code&redirect_uri=${REDIRECT_URI}?param=value`; // params en redirect_uri
```

### 6. Seguridad de Credenciales

**IMPORTANTE:**
- Utilizarás información sensible de vendedores
- Guardar de forma segura
- NO usar en URL de autenticación
- Gestionar todo el proceso desde el servidor
- Encriptar tokens en base de datos

```typescript
// CORRECTO
// Proceso desde el servidor
const tokens = await exchangeCodeForToken(code, redirectUri);
await encryptAndStoreTokens(tokens);

// INCORRECTO
// Enviar credenciales en URL
const url = `https://api.mercadopago.com/oauth/token?client_secret=${SECRET}`; // NO hacer esto
```

### Gestión de Tokens

1. **Rotación de tokens**: Usar refresh_token para obtener nuevos access_token
2. **Expiración**: Monitorear expiración de tokens y renovar antes
3. **Revocación**: Implementar revocación de tokens cuando sea necesario
4. **Logging**: Log todas las operaciones OAuth para auditoría

### Error Handling

1. **Reintentos con backoff**: Reintentar fallos con backoff exponencial
2. **Tokens expirados**: Manejar gracefully tokens expirados
3. **Refresh token expirado**: Solicitar nueva autorización del usuario
4. **Rate limiting**: Respetar rate limits de Mercado Pago

## 🧪 Testing

### Tests de OAuth

```typescript
// tests/oauth.test.ts
describe('OAuth', () => {
  test('generate authorization URL', async () => {
    const authUrl = await getAuthorizationUrl('https://byebut.com/callback');
    
    expect(authUrl).toContain('auth.mercadopago.com.uy/authorization');
    expect(authUrl).toContain('client_id');
    expect(authUrl).toContain('response_type=code');
  });

  test('exchange code for token', async () => {
    const tokens = await exchangeCodeForToken('test_code', 'https://byebut.com/callback');
    
    expect(tokens.accessToken).toBeDefined();
    expect(tokens.refreshToken).toBeDefined();
    expect(tokens.expiresIn).toBeDefined();
  });

  test('refresh token', async () => {
    const tokens = await refreshToken('test_refresh_token');
    
    expect(tokens.accessToken).toBeDefined();
    expect(tokens.refreshToken).toBeDefined();
  });

  test('PKCE generation', () => {
    const { verifier, challenge } = generatePKCE();
    
    expect(verifier).toBeDefined();
    expect(challenge).toBeDefined();
    expect(verifier).not.toBe(challenge);
  });
});
```

## 📝 Checklist de Implementación

### Authorization Code Flow (si aplica)
- [ ] Implementar getAuthorizationUrl
- [ ] Implementar exchangeCodeForToken
- [ ] Implementar refreshToken
- [ ] Crear endpoint de autorización
- [ ] Crear endpoint de callback
- [ ] Crear endpoint de refresh
- [ ] Implementar PKCE
- [ ] Crear tabla oauth_tokens
- [ ] Implementar renovación automática

### Client Credentials Flow (actual)
- [ ] ✅ Ya implementado con ACCESS_TOKEN
- [ ] ✅ Credenciales en .env
- [ ] ✅ Uso directo en servicios

### PKCE (recomendado)
- [ ] Implementar generatePKCE
- [ ] Implementar getAuthorizationUrlWithPKCE
- [ ] Implementar exchangeCodeForTokenWithPKCE
- [ ] Crear tabla pkce_verifiers
- [ ] Integrar con Authorization Code flow

### Seguridad
- [ ] Encriptar tokens en base de datos
- [ ] Validar redirect_uri
- [ ] Usar HTTPS en todas las comunicaciones
- [ ] Implementar logging de auditoría
- [ ] Minimizar scopes solicitados

### Testing
- [ ] Tests de generación de auth URL
- [ ] Tests de intercambio de código
- [ ] Tests de refresh token
- [ ] Tests de PKCE
- [ ] Tests de renovación automática

## 🎯 Decisión para ByeBut

### Modelo Actual: Client Credentials Flow

**Estado:** ✅ **YA IMPLEMENTADO**

**Por qué funciona:**
- ByeBut es un SaaS, no un marketplace
- Procesa pagos a través de su propia cuenta
- No necesita acceder a datos de terceros
- Simplicidad y control total

**Mantener este modelo si:**
- ByeBut sigue siendo un SaaS directo
- No hay planes de ser plataforma marketplace
- No hay planes de gestionar pagos de terceros

### Modelo Futuro: Authorization Code Flow

**Implementar si:**
- ByeBut se convierte en plataforma marketplace
- Permite que empresas integren sus cuentas de Mercado Pago
- Ofrece gestión de pagos para terceros
- Tiene modelo de agencia o distribuidor

**Requisitos:**
- Implementar OAuth completo
- Usar PKCE para seguridad
- Gestionar múltiples tokens de terceros
- Implementar renovación automática

## 📞 Recursos

### Documentación Oficial

- [Obtener Access Token](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/additional-content/security/oauth/creation)
- [Renovar Access Token](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/additional-content/security/oauth/renewal)
- [Gestionar Access Token](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/additional-content/security/oauth/management)
- [Buenas Prácticas OAuth](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/additional-content/security/oauth/best-practices)

### Soporte Mercado Pago

- **Email**: developers@mercadopago.com
- **Slack**: #mercadopago-developers
- **Discord**: Comunidad de desarrolladores

## ⚠️ Actualizaciones Basadas en Documentación Oficial

Esta guía ha sido actualizada para reflejar la documentación oficial de Mercado Pago sobre OAuth:

**URL de Autorización:**
- CORRECTO: `https://auth.mercadopago.com/authorization`
- ANTERIOR (incorrecto): `https://auth.mercadopago.com.uy/authorization`

**Parámetros Obligatorios:**
- `state`: Identificador único para cada intento (para seguridad)
- `redirect_uri`: Debe coincidir EXACTAMENTE con la configuración de la aplicación
- `code_challenge` y `code_challenge_method`: Solo si PKCE está habilitado

**Validez de Tokens:**
- Authorization code (code): 10 minutos
- Access Token (Authorization Code): 180 días (6 meses)
- Access Token (Client Credentials): 6 horas
- Refresh Token: 6 meses

**Renovación de Access Token:**
- REQUISITO: Solo posible si `scope: offline_access` fue retornado y autorizado
- Cada vez que se renueva el access_token, también se renueva el refresh_token
- Almacenar nuevo refresh_token cada vez que se renueva

**Gestión de Access Token:**
- Expiración automática después del tiempo establecido
- Cambio de contraseña revoca todas las credenciales
- Revocación de autorización elimina todos los tokens
- Lavado de credenciales por fraude
- Limpieza de sesión de usuario
- Eliminación de la aplicación

**Buenas Prácticas:**
- Headers: SIEMPRE usar `accept` y `content-type`
- Params: SOLO usar params solicitados
- Query Params: NO enviar parámetros en query params, usar body
- Grant type: Solo `authorization_code`, `client_credentials`, `refresh_token`
- State: Incluir en authorization code para seguridad
- Redirect URI: Debe ser estático, usar `state` para params adicionales
- Seguridad: Guardar credenciales de forma segura, NO en URL

**PKCE:**
- NO OBLIGATORIO pero RECOMENDADO
- Debe habilitarse en "Detalles de aplicación" → "Editar"
- Code verifier: 43-128 caracteres, alfanumérico + especiales
- Code challenge method: S256 (recomendado) o plain

**Para Sandbox:**
- Agregar parámetro `test_token: true` al endpoint /oauth/token

## 📖 Referencia de API: Endpoint /oauth/token

### Endpoint
**POST** `https://api.mercadopago.com/oauth/token`

### Request Parameters

| Parámetro | Tipo | Opcional | Descripción |
|-----------|------|----------|-------------|
| `client_secret` | string | ❌ | Private key de la aplicación |
| `client_id` | string | ❌ | ID único de la aplicación |
| `grant_type` | string | ❌ | Tipo de flujo: `authorization_code`, `refresh_token`, `client_credentials` |
| `code` | string | ✅ | Código de autorización (requerido para `authorization_code`) |
| `code_verifier` | string | ✅ | Verificador PKCE (si PKCE está habilitado) |
| `redirect_uri` | string | ✅ | URL de redirección (requerido para `authorization_code`) |
| `refresh_token` | string | ✅ | Token de refresco (requerido para `refresh_token`) |
| `test_token` | string | ✅ | `true` para generar credenciales de prueba |

### Response Parameters

| Parámetro | Tipo | Descripción |
|-----------|------|-------------|
| `access_token` | string | Token de acceso (ej: `APP_USR-1585551492-030918-25######3458-2880736`) |
| `token_type` | string | Tipo de token (siempre `bearer`) |
| `expires_in` | number | Tiempo de expiración en segundos (default: 15552000 = 180 días) |
| `scope` | string | Scopes del token (ej: `read write offline_access`) |
| `user_id` | number | ID del usuario de Mercado Pago |
| `refresh_token` | string | Token de refresco para renovar access_token |
| `public_key` | string | Public key de la aplicación (para frontend) |
| `live_mode` | boolean | `true` si está en producción, `false` si es test |

### Errores

| Status | Error | Descripción |
|--------|-------|-------------|
| 400 | `invalid_client` | client_id y/o client_secret inválidos |
| 400 | `invalid_grant` | authorization_code o refresh_token inválido, expirado, revocado, o redirect_uri no coincide |
| 400 | `invalid_scope` | Scope inválido (valores permitidos: `offline_access`, `write`, `read`) |
| 400 | `invalid_request` | Parámetro faltante, no soportado, duplicado o malformado |
| 400 | `unsupported_grant_type` | grant_type no soportado (solo `authorization_code` o `refresh_token`) |
| 400 | `forbidden` | No autorizado, posiblemente usando token de otro usuario |
| 400 | `unauthorized_client` | La aplicación no tiene grant con el usuario o permisos insuficientes |
| 429 | `local_rate_limited` | Rate limit alcanzado, intentar nuevamente |

### Ejemplo de Request (cURL)

```bash
# Authorization Code Flow
curl -X POST \
  'https://api.mercadopago.com/oauth/token' \
  -H 'Content-Type: application/json' \
  -d '{
    "client_secret": "client_secret",
    "client_id": "client_id",
    "grant_type": "authorization_code",
    "code": "TG-XXXXXXXX-241983636",
    "redirect_uri": "https://byebut.com/callback"
  }'

# Refresh Token Flow
curl -X POST \
  'https://api.mercadopago.com/oauth/token' \
  -H 'Content-Type: application/json' \
  -d '{
    "client_secret": "client_secret",
    "client_id": "client_id",
    "grant_type": "refresh_token",
    "refresh_token": "TG-XXXXXXXX-241983636"
  }'

# Client Credentials Flow
curl -X POST \
  'https://api.mercadopago.com/oauth/token' \
  -H 'Content-Type: application/json' \
  -d '{
    "client_secret": "client_secret",
    "client_id": "client_id",
    "grant_type": "client_credentials"
  }'

# With PKCE
curl -X POST \
  'https://api.mercadopago.com/oauth/token' \
  -H 'Content-Type: application/json' \
  -d '{
    "client_secret": "client_secret",
    "client_id": "client_id",
    "grant_type": "authorization_code",
    "code": "TG-XXXXXXXX-241983636",
    "code_verifier": "47DEQpj8HBSa-_TImW-5JCeuQeRkm5NMpJWZG3hSuFU",
    "redirect_uri": "https://byebut.com/callback"
  }'

# Sandbox Test
curl -X POST \
  'https://api.mercadopago.com/oauth/token' \
  -H 'Content-Type: application/json' \
  -d '{
    "client_secret": "client_secret",
    "client_id": "client_id",
    "grant_type": "client_credentials",
    "test_token": "true"
  }'
```

### Ejemplo de Response

```json
{
  "access_token": "APP_USR-4934588586838432-XXXXXXXX-241983636",
  "token_type": "bearer",
  "expires_in": 15552000,
  "scope": "read write offline_access",
  "user_id": 241983636,
  "refresh_token": "TG-XXXXXXXX-241983636",
  "public_key": "APP_USR-d0a26210-XXXXXXXX-479f0400869e",
  "live_mode": true
}
```

### Estructura del Access Token

El access_token tiene el formato: `APP_USR-{client_id}-{creation_date}-{security_hash}-{user_id}`

- **Access Token type**: `APP_USR` (aplicación en nombre de usuario) o `TEST` (solo sandbox)
- **Client ID**: ID de la aplicación
- **Creation date**: Fecha de creación en formato MMddHH
- **Security hash**: Hash de seguridad
- **User ID**: ID del usuario de Mercado Pago

## 🎯 Resumen

**Modelo Actual ByeBut:** Client Credentials Flow ✅
- Usa ACCESS_TOKEN propio
- No requiere OAuth
- Simple y efectivo para SaaS

**Modelo Futuro (si aplica):** Authorization Code Flow
- Para marketplace o gestión de terceros
- Requiere OAuth completo
- Implementar PKCE para seguridad

**Recomendación:** Mantener Client Credentials Flow mientras ByeBut sea un SaaS directo. Implementar Authorization Code Flow con PKCE solo si ByeBut se convierte en plataforma marketplace.