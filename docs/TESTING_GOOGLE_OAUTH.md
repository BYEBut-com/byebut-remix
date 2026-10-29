# Pruebas de Google OAuth en ByeBut

Guía completa para probar el flujo de registro e ingreso con Google.

## 🧪 Configuración Previa

### Requisitos

1. Proyecto Supabase activo con Google OAuth configurado
2. Client ID y Client Secret de Google Cloud Console
3. Variables de entorno configuradas:

   ```VITE_SUPABASE_URL
   VITE_SUPABASE_PUBLISHABLE_KEY
   ```

4. Servidor de desarrollo corriendo: `npm run dev`

## ✅ Checklist de Pruebas

### 1. Verificación de Componentes

- [ ] `AuthModal.tsx` tiene el botón "Continuar con Google"
- [ ] `AuthCallback.tsx` existe y está importado
- [ ] Ruta `/auth/callback` está registrada en `AppRouter.tsx`
- [ ] Las funciones de consentimientos están disponibles

### 2. Prueba de Flujo Completo (Desarrollo Local)

#### Paso 1: Abrir Modal de Autenticación

````text
1. Abre [http://localhost:3000](http://localhost:3000)
2. Haz clic en "Iniciar sesión" o "Crear cuenta"
3. Verifica que apareça el modal de autenticación
4. Busca el botón "Continuar con Google" (debe estar visible)

```text
**Esperado**:

- ✓ Modal abierto
- ✓ Botón "Continuar con Google" visible
- ✓ Sin errores en la consola

#### Paso 2: Hacer Clic en "Continuar con Google"

```text
1. Haz clic en el botón "Continuar con Google"
2. Observa que el botón cambia a estado de carga
3. Deberías ser redirigido a Google

```text
**Esperado**:

- ✓ Botón muestra "Conectando..."
- ✓ Redirección a Google Auth
- ✓ Sin errores en la consola del navegador

#### Paso 3: Autenticación de Google

```text
1. En la pantalla de Google, elige tu cuenta de prueba
2. Si es necesario, autoriza a ByeBut a acceder a tu perfil
3. Google redirige de vuelta a [http://localhost:3000/auth/callback](http://localhost:3000/auth/callback)

```text
**Esperado**:

- ✓ Eres redirigido a `/auth/callback`
- ✓ Ves un loader mientras se completa la autenticación
- ✓ No hay errores CORS

#### Paso 4: Verificación de Sesión

```text
1. Mientras esperas en /auth/callback, el componente verifica la sesión
2. Si todo está bien, pasarás a verificar consentimientos

```text
**Esperado**:

- ✓ Loader visible: "Completando autenticación..."
- ✓ Console: `[AuthCallback] Authentication complete, redirecting...` (si ya tiene consents)

#### Paso 5: Modal de Consentimientos

```text
1. Si es primer login, verás un modal con 3 consentimientos requeridos:
   - Política de Privacidad
   - Términos y Condiciones
   - Consentimiento Parental
1. Lee cada uno (verifica que están marcados como "Requerido" en rojo)
2. Haz clic en "Aceptar y continuar"

```text
**Esperado**:

- ✓ Modal muestra exactamente 3 consentimientos
- ✓ Todos marcados como "Requerido" (texto rojo)
- ✓ Botón "Aceptar y continuar" está habilitado
- ✓ Botón "Omitir por ahora" permite continuar sin aceptar

#### Paso 6: Aceptación de Consentimientos

```text
1. Haz clic en "Aceptar y continuar"
2. Verás un loader: "Procesando..."
3. El sistema envía los consentimientos al backend
4. Eres redirigido al dashboard

```text
**Esperado**:

- ✓ Loader: "Procesando..."
- ✓ Sin errores en la consola
- ✓ Console: `[AuthCallback] Consents accepted...`
- ✓ Redirección a `/dashboard`

#### Paso 7: Acceso al Dashboard

```text
1. Deberías ver el dashboard de familia o corporativo
2. Verifica que estás autenticado
3. Abre DevTools y busca en localStorage la sesión

```text
**Esperado**:

- ✓ Dashboard cargado
- ✓ Navbar muestra tu nombre o email
- ✓ localStorage tiene `sb-{projectId}-auth-token`
- ✓ Eres un usuario autenticado

### 3. Pruebas de Casos Alternos

#### Caso: Usuario Hace Clic en "Omitir por ahora"

```text
1. En el modal de consentimientos, haz clic en "Omitir por ahora"
2. Deberías ir al dashboard de todas formas
3. Los consentimientos quedan pendientes de aceptar

```text
**Esperado**:

- ✓ Omites el modal
- ✓ Llegas al dashboard
- ✓ Sin consentimientos aceptados (verificable en Privacy Center después)

#### Caso: Google Reject o Cancela la Autenticación

```text
1. Haz clic en "Continuar con Google"
2. En la pantalla de Google, haz clic en "Atrás" o cierra la pestaña
3. Serás redirigido de vuelta a [http://localhost:3000/auth/callback?error=access_denied](http://localhost:3000/auth/callback?error=access_denied)

```text
**Esperado**:

- ✓ AuthCallback detecta el error
- ✓ Muestra página de error: "Error de autenticación"
- ✓ Botón "Volver al inicio" funciona
- ✓ Sin redirección al dashboard

#### Caso: No Hay Sesión Válida

```text
1. Ve directamente a [http://localhost:3000/auth/callback](http://localhost:3000/auth/callback) sin OAuth
2. El componente no encontrará una sesión válida

```text
**Esperado**:

- ✓ Muestra error: "No se pudo iniciar sesión. Por favor intenta de nuevo."
- ✓ Botón "Volver al inicio" funciona
- ✓ No redirección automática

#### Caso: Error en Backend de Consentimientos

```text
1. Completa el flujo de Google
2. Si falla la API de consentimientos (p.ej., error 500)
3. El componente debe permitir que continúes de todas formas

```text
**Esperado**:

- ✓ Console: `[AuthCallback] Some consents failed...` (warning)
- ✓ De todas formas se redirige al dashboard
- ✓ Los consentimientos pueden re-intentarse después

## 🔍 Verificaciones en Console

### En Development Tools (F12)

#### Network Tab

```text
1. Abre la pestaña Network
2. Completa el flujo de Google
3. Busca las llamadas:
   - POST /api/consent (cuando aceptas consentimientos)
   - GET /api/auth/callback (página de callback)

```text
**Esperado**:

- ✓ Llamadas a `/api/consent` con status 200
- ✓ Headers con `Authorization: Bearer {token}`
- ✓ Responses contienen datos de consentimientos

#### Console Tab

```text
1. Abre la pestaña Console
2. Busca logs [AuthCallback]:
   - [AuthCallback] Authentication complete, redirecting...
   - [AuthCallback] Consents accepted: {...}

```text
**Esperado**:

- ✓ Logs claros sin errores
- ✓ No hay logs de error a menos que algo falle
- ✓ Mensajes en orden lógico

#### Storage Tab

```text
1. Abre Application > Storage > Local Storage
2. Busca la key `sb-{tuProyecto}-auth-token`
3. El valor debe ser un objeto JSON con:
   - access_token
   - refresh_token
   - user

```text
**Esperado**:

- ✓ Key existe después de login
- ✓ Contains valid JWT tokens
- ✓ User object tiene tu email de Google

### En Production (Vercel)

```text
1. Despliega a Vercel
2. Abre [https://tudominio.vercel.app](https://tudominio.vercel.app)
3. Realiza las mismas pruebas
4. Verifica logs en Vercel dashboard

```text
**Esperado**:

- ✓ Funciona igual que en desarrollo
- ✓ No hay errores CORS
- ✓ Redirección a `/auth/callback` funciona

## 📊 Tabla de Estados

| Estado          | URL              | Componente         | Acción                                      | Siguiente                            |
| --------------- | ---------------- | ------------------ | ------------------------------------------- | ------------------------------------ |
| Inicial         | `/`              | DualSegmentLanding | Usuario hace clic en "Iniciar sesión"       | AuthModal                            |
| Modal           | `/`              | AuthModal          | Usuario hace clic en "Continuar con Google" | Google Auth                          |
| OAuth           | oauth.google.com | Google             | Usuario autoriza                            | `/auth/callback?code=...`            |
| Callback        | `/auth/callback` | AuthCallback       | Verifica sesión y consentimientos           | Modal de Consentimientos O Dashboard |
| Consentimientos | `/auth/callback` | AuthCallback       | Usuario acepta consentimientos              | Dashboard                            |
| Dashboard       | `/dashboard`     | FamilyDashboard    | Usuario autenticado                         | N/A                                  |

## 🛠️ Debugging

### Si el flujo se traba en /auth/callback

1. **Abre DevTools > Console**
2. **Busca logs de error**
3. **Verifica Network tab** para llamadas fallidas
4. **Mira el localStorage** para ver si hay sesión

### Si ves error "Redirect URL mismatch"

1. Verifica que la URL en Google Cloud Console coincida exactamente
2. Incluye el protocolo (http:// o https://)
3. Incluye el puerto (3000 para desarrollo)
4. Sin trailing slash

### Si no ves el botón de Google

1. Verifica que no estás en modo `corporate`
2. Verifica que no estás en modo `reset` (Olvidé contraseña)
3. Verifica que Google está configurado en Supabase

## 📝 Reporte de Pruebas

Cuando completes las pruebas, documenta:

```text
- Fecha: [fecha]
- Entorno: [desarrollo/staging/producción]
- Navegador: [Chrome/Firefox/Safari]
- Estado: [PASÓ/FALLÓ]
- Issues encontrados: [lista]
- Screenshots: [adjuntar si hay error]

```text
## 🚀 Checklist Final

- [ ] Botón "Continuar con Google" visible
- [ ] Redirección a Google funciona
- [ ] Autenticación de Google funciona
- [ ] Retorno a `/auth/callback` funciona
- [ ] Modal de consentimientos aparece
- [ ] Aceptar consentimientos funciona
- [ ] Redirección al dashboard funciona
- [ ] Sesión persiste (localStorage)
- [ ] Logout funciona
- [ ] Re-login con Google funciona
- [ ] No hay errores en console
- [ ] No hay errores CORS
- [ ] URLs configuradas correctamente en Google
- [ ] URLs configuradas correctamente en Supabase

## 🐛 Reporte de Issues

Si encuentras problemas:

1. Copia los logs de console
2. Screenshot del error
3. Detalles del entorno (navegador, SO, etc.)
4. Pasos para reproducir
5. Comportamiento esperado vs real

Abre un issue en el repositorio con esta información.
````
