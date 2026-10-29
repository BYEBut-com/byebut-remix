# Configuración de Facebook Sign-In con Supabase

Esta guía te explica cómo configurar el inicio de sesión con Facebook en tu proyecto ByeBut usando Supabase Auth.

## 📋 Requisitos Previos

- Cuenta de [Facebook Developers](<[https://developers.facebook.com/](https://developers.facebook.com/)>)
- Cuenta de [Supabase](<[https://supabase.com/dashboard](https://supabase.com/dashboard)>)
- Proyecto de Supabase configurado

## 🚀 Paso 1: Configurar Facebook App

### 1.1 Acceder a Facebook Developers

1. Ve a [developers.facebook.com](<[https://developers.facebook.com/](https://developers.facebook.com/)>)
2. Haz clic en **Log In** en la esquina superior derecha
3. Inicia sesión con tu cuenta de Facebook

### 1.2 Crear una App de Facebook

1. En el portal de desarrolladores, haz clic en **My Apps** en la esquina superior derecha
2. Haz clic en **Create App** cerca de la esquina superior derecha
3. Selecciona el tipo de aplicación:
   - **Consumer**: Para aplicaciones de consumo (recomendado)
   - **Business**: Para aplicaciones empresariales
4. Completa la información de tu solicitud:
   - Nombre de la aplicación
   - Correo electrónico de contacto
5. Haz clic en **Create App**

### 1.3 Configurar Facebook Login

1. Después de crear la app, serás redirigido a la pantalla **Add Products to Your App**
2. Haz clic en **Setup** bajo **Facebook Login**
3. Omite la pantalla Quickstart
4. En la barra lateral izquierda, haz clic en **Settings** bajo **Facebook Login**

### 1.4 Configurar URI de Redirección OAuth

En la página **Facebook Login Settings**:

1. Bajo **Valid OAuth Redirect URIs**, agrega tu URI de callback:
   - **Desarrollo local**: `[http://127.0.0.1:54321/auth/v1/callback`](http://127.0.0.1:54321/auth/v1/callback`)
   - **Producción**: `[https://tu-proyecto-id.supabase.co/auth/v1/callback`](https://tu-proyecto-id.supabase.co/auth/v1/callback`)

> **Nota**: Puedes encontrar tu URI de callback en Supabase Dashboard → Authentication → Providers → Facebook

1. Haz clic en **Save Changes** en la parte inferior derecha

### 1.5 Configurar Permisos de Email (REQUERIDO)

Este paso es **crítico** para que Supabase Auth funcione correctamente. Sin permisos de email, Facebook no devolverá la dirección de email del usuario.

1. En el dashboard de tu app de Facebook, haz clic en **Use Cases** bajo **Build Your App**
2. Busca **Authentication and Account Creation** y haz clic en el botón **Edit** a la derecha
3. Verifica que tanto `public_profile` como `email` muestren el estado **Ready for testing**
4. Si `email` no está listado, haz clic en el botón **Add** junto al ítem `email`
5. Puedes verificar que los permisos están configurados correctamente verificando que tanto `public_profile` como `email` aparezcan con una marca de verificación verde o estado "Ready for testing"

### 1.6 Copiar App ID y App Secret

1. En la barra lateral izquierda, haz clic en **Settings** → **Basic**
2. Copia tu **App ID** desde la parte superior de la página
3. Bajo **App Secret**, haz clic en **Show** y luego copia tu secret
4. Asegúrate de que todos los campos requeridos estén completados en esta pantalla

> **IMPORTANTE**: Guarda tu App ID y App Secret de forma segura. No los compartas públicamente.

## 🔧 Paso 2: Configurar Proveedor de Facebook en Supabase

### 2.1 Acceder al Dashboard de Supabase

1. Ve a [Supabase Dashboard](<[https://supabase.com/dashboard](https://supabase.com/dashboard)>)
2. Selecciona tu proyecto

### 2.2 Habilitar Proveedor de Facebook

1. Navega a **Authentication** → **Providers** → **Facebook**
2. Haz clic en **Facebook** de la lista de acordeones para expandir
3. Encuentra tu URL de Callback y haz clic para copiarla al portapapeles
4. Activa **Facebook Enabled** a ON
5. Configura los siguientes campos:

#### Client ID (App ID)

Pega el **App ID** que obtuviste de Facebook Developers

#### Client Secret (App Secret)

Pega el **App Secret** que obtuviste de Facebook Developers

1. Haz clic en **Save**

### 2.3 Configuración alternativa usando Management API

También puedes configurar el proveedor de Facebook usando la API de gestión de Supabase:

````bash
# Obtén tu access token de [https://supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens)

export SUPABASE_ACCESS_TOKEN="your-access-token"
export PROJECT_REF="your-project-ref"

# Configurar el proveedor de Facebook auth

curl -X PATCH "[https://api.supabase.com/v1/projects/$PROJECT_REF/config/auth"](https://api.supabase.com/v1/projects/$PROJECT_REF/config/auth") \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "external_facebook_enabled": true,
    "external_facebook_client_id": "your-facebook-app-id",
    "external_facebook_secret": "your-facebook-app-secret"
  }'

```text
## 📝 Paso 3: Configurar Variables de Entorno

### 3.1 Actualizar Archivo `.env`

Agrega las siguientes variables a tu archivo `.env`:

```env
# ==========================================
# Facebook OAuth Configuration
# Facebook OAuth credentials (configurado en Facebook Developers)

FACEBOOK_APP_ID=tu-facebook-app-id
FACEBOOK_APP_SECRET=tu-facebook-app-secret

# Frontend Facebook OAuth

NEXT_PUBLIC_FACEBOOK_OAUTH_ENABLED=true
NEXT_PUBLIC_FACEBOOK_APP_ID=tu-facebook-app-id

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

La implementación ya está configurada en tu proyecto. Los archivos creados/modificados son:

### 4.1 Componente Facebook OAuth Button

**Archivo**: `landing-next/src/components/auth/facebook-oauth-button.tsx`

Este componente usa directamente el SDK de Supabase para Facebook OAuth:

```typescript
const { data, error } = await signInWithFacebook();

```text
### 4.2 Funciones de Supabase

**Archivo**: `landing-next/src/lib/supabase.ts`

Se agregó la función:

```typescript
// Flujo OAuth estándar
export async function signInWithFacebook();

```text
### 4.3 Callback de Autenticación

**Archivo**: `landing-next/src/app/auth/callback/page.tsx`

El callback ya está configurado para manejar múltiples proveedores de OAuth (Google, Facebook, etc.) incluyendo:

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
2. Haz clic en el botón "Iniciar sesión con Facebook"
3. Deberías ser redirigido a la página de consentimiento de Facebook
4. Selecciona tu cuenta de Facebook
5. Deberías ser redirigido de vuelta a tu aplicación y autenticado

### 5.2 Verificar en Supabase Dashboard

1. Ve a **Authentication** → **Users** en Supabase Dashboard
2. Verifica que el usuario de Facebook haya sido creado
3. Revisa los metadatos del usuario para confirmar que viene de Facebook

### 5.3 Modo de Desarrollo de Facebook

Las apps de Facebook comienzan en **Modo de Desarrollo**, que tiene las siguientes limitaciones:

- Solo usuarios con un rol en la app (administradores, desarrolladores, testers) pueden autenticarse
- Otros usuarios verán un error "App Not Setup" al intentar iniciar sesión

**Para agregar usuarios de prueba:**

1. Ve a developers.facebook.com y selecciona tu app
2. Navega a **App Roles** → **Roles**
3. Agrega usuarios como **Testers**, **Developers**, o **Administrators**
4. Los usuarios deben aceptar la invitación desde su configuración de notificaciones de Facebook

El modo de desarrollo es suficiente para desarrollo local y pruebas. Solo necesitas enviar para App Review cuando estés listo para permitir que cualquier usuario de Facebook se autentique con tu app.

## 🌐 Paso 6: Configuración de Producción

### 6.1 Actualizar Facebook App para Producción

Para que tu app pueda ser usada por el público general, necesitas completar el proceso de **App Review** de Facebook:

#### Completar Configuración de la App

En **Settings** → **Basic** de tu app de Facebook, completa todos los campos requeridos:

- **App Icon**: Icono de la aplicación
- **Privacy Policy URL**: URL de la política de privacidad
- **Terms of Service URL**: URL de los términos de servicio (si aplica)
- **App Domain**: Dominio de la aplicación

#### Solicitar Permisos

Navega a **App Review** → **Permissions and Features** y solicita los permisos que necesitas:

- **public_profile**: Generalmente pre-aprobado
- **email**: Requiere verificación de que tu app necesita acceso al email

#### Enviar para Revisión

Haz clic en **Submit for Review** y proporciona:

- Instrucciones detalladas de cómo los revisores de Facebook deben probar el flujo de login
- Un video screencast que demuestre la funcionalidad de Facebook Login
- Explicación de cómo se usarán los datos del usuario

#### Esperar Aprobación

Facebook típicamente revisa las apps dentro de 1-5 días hábiles.

> **Nota**: Si solo necesitas autenticación básica (nombre y foto de perfil), puede que no necesites una revisión completa. Las apps que solicitan solo `public_profile` y `email` con el caso de uso "Authenticate and request data from users with Facebook Login" a menudo pueden ir en vivo sin una revisión detallada.

### 6.2 Actualizar URIs de Redirección para Producción

1. Ve a Facebook Developers → **Settings** → **Facebook Login**
2. Agrega tus dominios de producción en **Valid OAuth Redirect URIs**:
   - `[https://tu-proyecto-id.supabase.co/auth/v1/callback`](https://tu-proyecto-id.supabase.co/auth/v1/callback`)

## 🔒 Consideraciones de Seguridad

### 6.1 Protección de App Secret

- **Nunca compartas tu App Secret**: El App Secret debe permanecer confidencial y nunca exponerse en el frontend
- Usa variables de entorno para almacenar credenciales sensibles
- No incluyas credenciales en el control de versiones

### 6.2 Validación de Email

Supabase Auth valida automáticamente los emails de Facebook OAuth, pero puedes agregar validaciones adicionales en tu aplicación.

### 6.3 HTTPS en Producción

Facebook requiere HTTPS para OAuth en producción. Asegúrate de que tu dominio de producción use HTTPS.

## 🐛 Solución de Problemas

### Error: "App not setup"

**Causa**: Un usuario sin rol en la app intenta iniciar sesión mientras la app está en modo de desarrollo.

**Solución**:

1. Agrega el usuario como tester en la configuración de tu app de Facebook
2. O completa el proceso de App Review para hacer tu app disponible para todos los usuarios

### Error: "User's email not returned"

Facebook solo devuelve la dirección de email si:

1. El usuario tiene un email confirmado en su cuenta de Facebook
2. Tu app ha sido otorgada el permiso `email`
3. El permiso está marcado como "Ready for testing" en **Use Cases** → **Authentication and Account Creation**

**Solución**:

1. Verifica que el permiso `email` esté configurado correctamente en los Use Cases de tu app de Facebook
2. Asegúrate de que el permiso muestre el estado "Ready for testing"

### Error: "Redirect URI mismatch"

Este error indica que el callback URL configurado en Facebook no coincide con el usado durante la autenticación.

**Solución**:

1. Verifica que los URIs válidos de redirección OAuth en la configuración de tu app de Facebook coincidan exactamente
2. Asegúrate de que no haya cortes o errores tipográficos en la URL
3. La URL debe ser exactamente: `[https://tu-proyecto-id.supabase.co/auth/v1/callback`](https://tu-proyecto-id.supabase.co/auth/v1/callback`)

### Error: "El inicio de sesión funciona en desarrollo pero no en producción"

Si el inicio de sesión funciona localmente pero falla en producción, verifica:

1. Tu URL de producción está agregada a URIs válidos de redirección OAuth en Facebook
2. El App ID y el App Secret en tu dashboard de Supabase coinciden con tu app de Facebook
3. Tu app de Facebook está en modo Live (no en modo Desarrollo)
4. Los permisos `email` y `public_profile` están configurados correctamente

## 📚 Recursos Adicionales

- [Documentación de Supabase Auth - Facebook]([https://supabase.com/docs/guides/auth/social-login/auth-facebook](https://supabase.com/docs/guides/auth/social-login/auth-facebook))
- [Documentación de Facebook Login]([https://developers.facebook.com/docs/facebook-login](https://developers.facebook.com/docs/facebook-login))
- [Documentación de Facebook App Review]([https://developers.facebook.com/docs/app-review](https://developers.facebook.com/docs/app-review))

## ✅ Checklist de Configuración

- [ ] Cuenta de Facebook Developers creada
- [ ] App de Facebook creada
- [ ] Facebook Login configurado
- [ ] URI de redirección OAuth configurado
- [ ] Permisos de email configurados (REQUERIDO)
- [ ] App ID y App Secret guardados
- [ ] Proveedor de Facebook habilitado en Supabase
- [ ] Variables de entorno configuradas
- [ ] Componente Facebook OAuth Button creado
- [ ] Pruebas locales completadas
- [ ] Usuarios de prueba agregados (modo desarrollo)
- [ ] Configuración de producción completada
- [ ] App Review enviada (para producción)

## 🎨 Personalización del Botón de Facebook

El componente `FacebookOAuthButton` ya está configurado con los colores oficiales de Facebook, pero puedes personalizarlo según tus necesidades:

```typescript
// Colores oficiales de Facebook
backgroundColor: '#1877F2'; // Facebook Blue
color: 'white';
borderColor: '#1877F2';

```text
Puedes ajustar estos estilos en el archivo `landing-next/src/components/auth/facebook-oauth-button.tsx`.

## 🚨 Notas Importantes

1. **Permisos de Email**: Es crítico configurar correctamente el permiso `email` en tu app de Facebook. Sin esto, la autenticación puede fallar o los perfiles de usuario pueden estar incompletos.

1. **Modo de Desarrollo vs Producción**: Las apps de Facebook comienzan en modo de desarrollo, que limita quiénes pueden autenticarse. Debes agregar usuarios como testers o completar el App Review para producción.

1. **App Review**: El proceso de App Review puede tomar 1-5 días hábiles. Planifica accordingly.

1. **HTTPS Requerido**: Facebook requiere HTTPS para OAuth en producción.

1. **Privacidad de Datos**: Debes tener una política de privacidad y términos de servicio antes de enviar para App Review.

1. **Monitorea Errores**: Implementa logging para errores de OAuth y monitorea regularmente.

1. **Prueba en Múltiples Entornos**: Prueba la configuración en desarrollo, staging y producción.

## 🔧 Integración con otros Proveedores

La implementación de Facebook OAuth está diseñada para funcionar junto con otros proveedores de OAuth (Google, GitHub, etc.). El callback de autenticación maneja automáticamente múltiples proveedores.

Puedes agregar más proveedores siguiendo el mismo patrón:

1. Configura el proveedor en Supabase Dashboard
2. Agrega las variables de entorno correspondientes
3. Crea la función en `supabase.ts`
4. Crea el componente del botón
5. El callback existente manejará el flujo automáticamente

---

Para soporte adicional, consulta la documentación oficial de [Supabase Auth]([https://supabase.com/docs/guides/auth](https://supabase.com/docs/guides/auth)) o [Facebook Developers]([https://developers.facebook.com/docs](https://developers.facebook.com/docs)).
````
