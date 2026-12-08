# Configuración de Google OAuth en ByeBut

Este documento explica cómo configurar la autenticación con Google en Supabase y habilitar el flujo de login/registro con Google en ByeBut.

## 📋 Descripción General

El flujo de Google OAuth en ByeBut funciona de la siguiente manera:

1. **Usuario hace clic en "Continuar con Google"** en el modal de autenticación
2. **Supabase OAuth** redirige a Google para autenticación
3. **Google autentica al usuario** y lo redirige a `/auth/callback`
4. **AuthCallback verifica la sesión** y solicita consentimientos si es necesario
5. **Usuario acepta consentimientos** (Política de Privacidad, Términos, Consentimiento Parental)
6. **Redirección a dashboard** después de completar todos los pasos

## 🔐 Requisitos Previos

- Proyecto Supabase activo
- Cuenta de Google Cloud Console
- Variables de entorno configuradas en Vercel/servidor

## 🚀 Pasos de Configuración

### 1. Crear OAuth Credentials en Google Cloud Console

1. Ve a [Google Cloud Console](<[https://console.cloud.google.com/](https://console.cloud.google.com/)>)
2. Crea un nuevo proyecto o selecciona uno existente
3. Navega a **APIs & Services > Credentials**
4. Haz clic en **Create Credentials > OAuth 2.0 Client ID**
5. Elige **Web application**
6. Configura los **Authorized JavaScript origins**:

   ```[http://localhost:3100](http://localhost:3100) (desarrollo)
   [https://byebut.app](https://byebut.app) (producción)
   [https://*.vercel.app](https://*.vercel.app) (preview)
   ```

7. Configura los **Authorized redirect URIs**:

   ```[http://localhost:3100/auth/callback](http://localhost:3100/auth/callback)
   [https://byebut.app/auth/callback](https://byebut.app/auth/callback)
   [https://*.vercel.app/auth/callback](https://*.vercel.app/auth/callback)
   ```

8. Copia el **Client ID** y **Client Secret**

### 2. Configurar Google OAuth en Supabase

1. Ve a tu proyecto Supabase
2. Navega a **Authentication > Providers**
3. Encuentra **Google** en la lista de providers
4. Haz clic en el icono de editar
5. Pega el **Client ID** y **Client Secret** de Google Cloud Console
6. **Habilita** el provider
7. Guarda los cambios

### 3. Variables de Entorno

Asegúrate de que tu archivo `.env.local` contenga:

````env
# Supabase (Frontend)

VITE_SUPABASE_URL=[https://your-project.supabase.co](https://your-project.supabase.co)
VITE_SUPABASE_PUBLISHABLE_KEY=your-anon-key

```text
No es necesario agregar las credenciales de Google al cliente - Supabase las maneja internamente.

### 4. Configurar Redirect URL en Supabase

En Supabase, actualiza la **Redirect URL** en **Authentication > URL Configuration**:

```Redirect URLs:

- [http://localhost:3100/auth/callback](http://localhost:3100/auth/callback)
- [https://byebut.app/auth/callback](https://byebut.app/auth/callback)
- [https://*.vercel.app/auth/callback](https://*.vercel.app/auth/callback)

```text
## 🧪 Pruebas Locales

### Desarrollo Local

1. Asegúrate de que `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` están en `.env.local`
2. Inicia el servidor: `npm run dev`
3. Abre [http://localhost:3100](http://localhost:3100)
4. Haz clic en el modal de autenticación
5. Selecciona **Continuar con Google**
6. Completa el flujo de Google
7. Deberías ser redirigido a `/auth/callback`
8. El callback verificará tu sesión
9. Si es necesario, acepta los consentimientos
10. Serás redirigido al dashboard

### Pruebas en Staging/Preview

1. Deploya tu rama a Vercel
2. Actualiza las Authorized redirect URIs en Google Cloud Console si es necesario
3. Realiza las mismas pruebas que en desarrollo local

## 🔍 Solución de Problemas

### "Error during authentication"

- Verifica que el **Client ID** y **Client Secret** estén correctamente configurados en Supabase
- Confirma que la **Redirect URL** está registrada en Google Cloud Console
- Revisa los logs de Supabase en la consola

### "Redirect URL mismatch"

- Asegúrate de que la URL en el navegador coincide exactamente con una de las Redirect URLs configuradas
- Los puertos deben coincidir (3000 para desarrollo)
- El protocolo debe ser HTTP en desarrollo y HTTPS en producción

### Usuario no acepta consentimientos

- El usuario puede hacer clic en "Omitir por ahora" en el modal de consentimientos
- Los consentimientos pueden ser aceptados posteriormente desde el panel de privacidad
- Los consentimientos requeridos son:
  - Política de Privacidad
  - Términos y Condiciones
  - Consentimiento Parental

### Sesión no persiste después de callback

- Supabase tiene `persistSession: true` habilitado por defecto
- Verifica que el localStorage está disponible en el navegador
- Comprueba que no hay conflictos de CORS

## 📚 Flujo de Código

### Frontend - AuthModal.tsx

```typescript
const handleGoogleSignIn = async () => {
  const { data, error } = await signInWithGoogle();
  // Supabase redirige automáticamente a /auth/callback
};

```text
### Frontend - signInWithGoogle (lib/supabase.ts)

```typescript
export async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  });
  return { data, error };
}

```text
### Frontend - AuthCallback.tsx

```typescript
// 1. Verifica la sesión
const {
  data: { session },
} = await supabase.auth.getSession();

// 2. Verifica consentimientos
const consentsOk = await checkAndAcceptConsents(session.user.id);

// 3. Redirige al dashboard
navigate('/dashboard', { replace: true });

```text
## 🔒 Consideraciones de Seguridad

1. **Nunca expongas el Client Secret** - debe permanecer en Google Cloud Console
2. **Usa HTTPS en producción** - los redirects de OAuth requieren HTTPS
3. **Valida sesiones** - AuthCallback siempre verifica la sesión de Supabase
4. **Consentimientos obligatorios** - ciertos consentimientos son requeridos antes de acceder
5. **Metadata en JWT** - Supabase almacena los datos del usuario en el JWT

## 📞 Contacto y Soporte

Si encuentras problemas con la configuración:

1. Revisa los logs de Supabase
2. Verifica que todas las URLs estén correctamente configuradas
3. Contacta al equipo de soporte de Supabase
4. Abre una issue en el repositorio de ByeBut

## 📝 Referencias

- [Supabase Google OAuth Docs]([https://supabase.com/docs/guides/auth/social-login/auth-google](https://supabase.com/docs/guides/auth/social-login/auth-google))
- [Google Cloud Console]([https://console.cloud.google.com/](https://console.cloud.google.com/))
- [OAuth 2.0 RFC]([https://tools.ietf.org/html/rfc6749](https://tools.ietf.org/html/rfc6749))
````
