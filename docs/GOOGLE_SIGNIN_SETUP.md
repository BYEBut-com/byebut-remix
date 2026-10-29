# Configuración de Google Sign-In con Supabase

Esta guía te explica cómo configurar el inicio de sesión con Google en tu proyecto ByeBut usando Supabase Auth.

## 📋 Requisitos Previos

- Cuenta de [Google Cloud Platform](<[https://console.cloud.google.com/](https://console.cloud.google.com/)>)
- Cuenta de [Supabase](<[https://supabase.com/dashboard](https://supabase.com/dashboard)>)
- Proyecto de Supabase configurado

## 🚀 Paso 1: Configurar Google Cloud Project

### 1.1 Crear o Seleccionar Proyecto

1. Ve a [Google Cloud Console](<[https://console.cloud.google.com/](https://console.cloud.google.com/)>)
2. Crea un nuevo proyecto o selecciona uno existente
3. Anota el **Project ID** (lo necesitarás más tarde)

### 1.2 Configurar Pantalla de Consentimiento

1. En Google Cloud Console, ve a **APIs & Services** → **OAuth consent screen**
2. Selecciona el tipo de usuario:
   - **External**: Para aplicaciones públicas (recomendado)
   - **Internal**: Solo para organizaciones de Google
3. Completa la información básica:
   - Nombre de la aplicación
   - Logo de la aplicación
   - Dominios autorizados
4. Agrega los **scopes** requeridos por Supabase:
   - `openid` (agregar manualmente)
   - `.../auth/userinfo.email` (agregado por defecto)
   - `.../auth/userinfo.profile` (agregado por defecto)

### 1.3 Crear Credenciales OAuth 2.0

1. Ve a **APIs & Services** → **Credentials**
2. Haz clic en **Create Credentials** → **OAuth client ID**
3. Selecciona **Web application** como tipo de aplicación
4. Configura los siguientes campos:

#### Orígenes JavaScript Autorizados (Authorized JavaScript origins)

````[http://localhost:3000](http://localhost:3000)
[https://tu-dominio.com](https://tu-dominio.com)

```text
#### URIs de Redirección Autorizados (Authorized redirect URIs)

```[http://127.0.0.1:54321/auth/v1/callback](http://127.0.0.1:54321/auth/v1/callback)
[https://tu-proyecto-id.supabase.co/auth/v1/callback](https://tu-proyecto-id.supabase.co/auth/v1/callback)

```text
1. Haz clic en **Create**
2. **IMPORTANTE**: Guarda el **Client ID** y **Client Secret** (no los compartirás públicamente)

## 🔧 Paso 2: Configurar Proveedor de Google en Supabase

### 2.1 Acceder al Dashboard de Supabase

1. Ve a [Supabase Dashboard]([https://supabase.com/dashboard](https://supabase.com/dashboard))
2. Selecciona tu proyecto

### 2.2 Habilitar Proveedor de Google

1. Navega a **Authentication** → **Providers** → **Google**
2. Haz clic en **Enable** para habilitar el proveedor
3. Configura los siguientes campos:

#### Client ID

Pega el **Client ID** que obtuviste de Google Cloud Console

#### Client Secret

Pega el **Client Secret** que obtuviste de Google Cloud Console

#### Site URL

Configura la URL de tu aplicación:

```[http://localhost:3000](http://localhost:3000) (desarrollo)
[https://tu-dominio.com](https://tu-dominio.com) (producción)

```text
1. Haz clic en **Save**

## 📝 Paso 3: Configurar Variables de Entorno

### 3.1 Actualizar Archivo `.env`

Agrega las siguientes variables a tu archivo `.env`:

```env
# ==========================================
# Google OAuth Configuration
# Google OAuth credentials (configurado en Google Cloud Console)

GOOGLE_CLIENT_ID=tu-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=tu-google-client-secret

# Frontend Google OAuth

NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED=true
NEXT_PUBLIC_GOOGLE_CLIENT_ID=tu-google-client-id.apps.googleusercontent.com

```text
### 3.2 Variables de Entorno Adicionales

Asegúrate de tener configuradas las variables de Supabase:

```env
# Supabase Configuration

SUPABASE_URL=[https://tu-proyecto-id.supabase.co](https://tu-proyecto-id.supabase.co)
SUPABASE_ANON_KEY=tu-anon-key
SUPABASE_SERVICE_ROLE_KEY=tu-service-role-key

```text
## 💻 Paso 4: Implementación en el Código

La implementación ya está configurada en tu proyecto. Los archivos modificados son:

### 4.1 Componente Google OAuth Button

**Archivo**: `landing-next/src/components/auth/google-oauth-button.tsx`

Este componente ahora usa directamente el SDK de Supabase para Google OAuth:

```typescript
const { data, error } = await signInWithGoogle();

```text
### 4.2 Funciones de Supabase

**Archivo**: `landing-next/src/lib/supabase.ts`

Se agregaron dos funciones:

```typescript
// Flujo OAuth estándar
export async function signInWithGoogle();

// Flujo con Google One Tap (opcional)
export async function signInWithGoogleIdToken(idToken: string, nonce?: string);

```text
### 4.3 Callback de Autenticación

**Archivo**: `landing-next/src/app/auth/callback/page.tsx`

El callback ahora maneja:

- Códigos de autorización de Supabase OAuth
- Tokens directos (flujo personalizado existente)
- Sesiones activas de Supabase
- Errores de OAuth

## 🧪 Paso 5: Pruebas

### 5.1 Pruebas Locales

1. Asegúrate de que tu aplicación esté corriendo:

```bash
npm run dev

```text
1. Navega a la página de autenticación
2. Haz clic en el botón "Iniciar sesión con Google"
3. Deberías ser redirigido a la página de consentimiento de Google
4. Selecciona tu cuenta de Google
5. Deberías ser redirigido de vuelta a tu aplicación y autenticado

### 5.2 Verificar en Supabase Dashboard

1. Ve a **Authentication** → **Users** en Supabase Dashboard
2. Verifica que el usuario de Google haya sido creado
3. Revisa los metadatos del usuario para confirmar que viene de Google

## 🌐 Paso 6: Configuración de Producción

### 6.1 Actualizar Google Cloud Console para Producción

1. Ve a Google Cloud Console → **Credentials**
2. Edita tu OAuth client ID
3. Agrega tus dominios de producción:
   - Orígenes JavaScript: `[https://tu-dominio.com`](https://tu-dominio.com`)
   - URIs de redirección: `[https://tu-proyecto-id.supabase.co/auth/v1/callback`](https://tu-proyecto-id.supabase.co/auth/v1/callback`)

### 6.2 Verificar Dominio Personalizado (Opcional pero Recomendado)

Para mayor seguridad y confianza, configura un dominio personalizado:

1. Configura un dominio personalizado en Supabase
2. Actualiza los URIs de redirección en Google Cloud Console
3. Verifica tu dominio en Google Search Console

## 🔒 Consideraciones de Seguridad

### 6.1 Nonce para Google One Tap (Opcional)

Para mayor seguridad, puedes implementar nonce en Google One Tap:

```typescript
const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
const encoder = new TextEncoder();
const encodedNonce = encoder.encode(nonce);
crypto.subtle.digest('SHA-256', encodedNonce).then((hashBuffer) => {
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashedNonce = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  // Usa hashedNonce para Google y nonce para Supabase
});

```text
### 6.2 Validación de Email

Supabase Auth valida automáticamente los emails de Google OAuth, pero puedes agregar validaciones adicionales en tu aplicación.

## 🐛 Solución de Problemas

### Error: "redirect_uri_mismatch"

**Causa**: Los URIs de redirección en Google Cloud Console no coinciden con los de Supabase.

**Solución**:

1. Verifica que el URI de redirección en Google Cloud Console coincida exactamente con:
   - Desarrollo: `[http://127.0.0.1:54321/auth/v1/callback`](http://127.0.0.1:54321/auth/v1/callback`)
   - Producción: `[https://tu-proyecto-id.supabase.co/auth/v1/callback`](https://tu-proyecto-id.supabase.co/auth/v1/callback`)

### Error: "Client ID mismatch"

**Causa**: El Client ID configurado en Supabase no coincide con el de Google Cloud Console.

**Solución**:

1. Verifica que el Client ID en Supabase Dashboard coincida exactamente con el de Google Cloud Console

### Error: "User already registered"

**Causa**: El email de Google ya está registrado en Supabase con otro método de autenticación.

**Solución**:

1. Implementa lógica para vincular cuentas o permite el inicio de sesión con el método existente

## 📚 Recursos Adicionales

- [Documentación de Supabase Auth - Google]([https://supabase.com/docs/guides/auth/social-login/auth-google](https://supabase.com/docs/guides/auth/social-login/auth-google))
- [Documentación de Google Identity Services]([https://developers.google.com/identity/gsi/web](https://developers.google.com/identity/gsi/web))
- [Documentación de Google Cloud OAuth 2.0]([https://cloud.google.com/docs/authentication/oauth2](https://cloud.google.com/docs/authentication/oauth2))

## ✅ Checklist de Configuración

- [ ] Google Cloud Project creado
- [ ] Pantalla de consentimiento configurada
- [ ] OAuth client ID creado en Google Cloud Console
- [ ] Client ID y Client Secret guardados
- [ ] Proveedor de Google habilitado en Supabase
- [ ] Variables de entorno configuradas
- [ ] Callback de autenticación actualizado
- [ ] Pruebas locales completadas
- [ ] Configuración de producción completada
- [ ] Verificación de dominio (opcional)

## 🎞️ Implementación de Google One Tap (Opcional)

Si deseas implementar Google One Tap para una mejor experiencia de usuario, puedes agregar el siguiente código:

```typescript
'use client';
import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';

export default function GoogleOneTap() {
  useEffect(() => {
    // Cargar Google Identity Services
    const script = document.createElement('script');
    script.src = '[https://accounts.google.com/gsi/client';](https://accounts.google.com/gsi/client';)
    script.async = true;
    script.onload = () => {
      // @ts-ignore
      if (window.google) {
        // @ts-ignore
        window.google.accounts.id.initialize({
          client_id: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
          callback: async (response: any) => {
            const { data, error } = await supabase.auth.signInWithIdToken({
              provider: 'google',
              token: response.credential,
            });
            if (error) {
              console.error('Google One Tap error:', error);
            } else {
              console.log('Google One Tap success:', data);
            }
          },
          auto_select: true,
        });
        // @ts-ignore
        window.google.accounts.id.prompt();
      }
    };
    document.body.appendChild(script);
  }, []);

  return null;
}

```text
## 🚨 Notas Importantes

1. **Nunca compartas tu Client Secret**: El Client Secret debe permanecer confidencial y nunca exponerse en el frontend.

1. **Usa HTTPS en producción**: Google requiere HTTPS para OAuth en producción.

1. **Verifica dominios**: La verificación de dominios aumenta la confianza y seguridad.

1. **Monitorea errores**: Implementa logging para errores de OAuth y monitorea regularmente.

1. **Prueba en múltiples entornos**: Prueba la configuración en desarrollo, staging y producción.

---

Para soporte adicional, consulta la documentación oficial de [Supabase Auth]([https://supabase.com/docs/guides/auth](https://supabase.com/docs/guides/auth)) o [Google Cloud Console]([https://cloud.google.com/docs](https://cloud.google.com/docs)).
````
