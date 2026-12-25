> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Auth UX Audit — swarm mission auth-ux-audit (2026-12-19)

Generado por InsightsAgent (LLM) a partir de RepoInspector+Creativity+Planning. Fuente: task beb81bc8-1c65-4f85-946d-7e8d0dcac16a.

---

*(Marco utilizado: **Ingeniería y arquitectura** + **Frontend, UI/UX y landing**)*

---

### Diagnóstico del Estado Actual (Auth UX)

El repositorio actual (`ByeBut Remix/landing-next`) muestra una migración deliberada y reciente hacia un **patrón de autenticación backend-driven**, alejándose de llamadas directas a Supabase desde el cliente (viejos patrones directos como `supabase.auth.signInWithPassword` desde componentes de UI).

#### Evidencia estructural detectada en el repo:
1. **Rutas Legacy como Redirects Puros:**
   - `src/app/(auth)/login/page.tsx` y `src/app/(auth)/register/page.tsx` actúan ahora como adaptadores limpios que redirigen a los formularios canónicos `/auth?mode=login` y `/signup`.
   - Preservan validaciones de seguridad estrictas contra *open-redirects* (`safeInternalPath`) y propagan parámetros de contexto (`?next=`, `?type=`).
2. **Layout y Identidad Visual (`(auth)/layout.tsx`):**
   - Envuelto en `<AuthProvider>` con contenedor `.dark` forzado (`bg-[#09090b] text-zinc-100`).
   - Identidad visual **Obsidian + Emerald**, optimizada para render estático y minimalista (sin distracciones, sin navegación superior, enfocado 100% en conversión y fricción cero).
3. **Flujo de Autenticación y Backend:**
   - La lógica migró a `useAuthStore` apuntando a endpoints protegidos del backend (`POST /api/auth/login`, control de MFA, audit logs, rate limiters y validación de `ADMIN_EMAILS`).

---

### 3 Direcciones de Redesign con Trade-offs

#### Opción 1: El Camino Minimalista y Robusto (Continuidad del Estado Actual)
Consolidar el modelo actual basado en Server-Side Redirects y un componente unificado `/auth` con pestañas o modos (`?mode=login` / `?mode=signup`).

* **Cómo funciona:** Una sola página canónica `/auth` que renderiza dinámicamente el formulario según el query param, desacoplado mediante Server Actions o endpoints de API.
* **Ventajas:**
  * Superficie de ataque reducida y lógica centralizada.
  * SEO y manejo de metadatos más predecibles en App Router.
  * Consistencia total con el diseño Obsidian/Emerald y tokens de Shadcn.
* **Desventajas:**
  * Menor flexibilidad visual si el flujo de registro (p.ej., onboarding multi-paso) requiere layouts estructuralmente muy distintos al de login.

#### Opción 2: El Enfoque Multi-Step Progresivo (Optimizado para Activación / Onboarding)
Separar el login rápido de un flujo de registro dividido en pasos explícitos dentro de la misma jerarquía de layout (`(auth)/onboarding/...`).

* **Cómo funciona:** Login en 1 click/input, seguido de un flujo de registro asistido: Paso 1 (Credenciales), Paso 2 (Tipo de cuenta: *family/enterprise*), Paso 3 (Configuración inicial).
* **Ventajas:**
  * Time-to-Value mejorado para cuentas complejas (empresas o gestión de dispositivos).
  * Reduce la tasa de rebote cognitiva al no abrumar al usuario nuevo con campos innecesarios de entrada.
* **Desventajas:**
  * Requiere persistencia de estado intermedia (en localStorage o sesión de servidor) si el usuario abandona a mitad de camino.
  * Mayor complejidad de ruteo y manejo de errores por paso.

#### Opción 3: Autenticación Passwordless de Alta Fricción Reducida (Magic Links / Passkeys)
Adoptar autenticación basada exclusivamente en enlaces mágicos o WebAuthn/Passkeys como método principal, relegando la contraseña tradicional a segundo plano.

* **Cómo funciona:** El input principal solicita el email y dispara un Magic Link o desafío biométrico.
* **Ventajas:**
  * Seguridad máxima, eliminación total de ataques por fuerza bruta de credenciales.
  * UX ultra fluida ("Type email and enter").
* **Desventajas:**
  * Dependencia crítica de la deliverability de correo electrónico (SMTP/Resend) para la fricción inicial.
  * Resistencia cultural en ciertos segmentos corporativos B2B que exigen contraseñas tradicionales o SSO corporativo (SAML/OIDC).

---

### Recomendación Operativa

Para el estadio actual de ByeBut (foco en simplicidad operativa y robustez de backend): **Adoptar la Opción 1 refinada con elementos de la Opción 2** (mantener el punto de entrada unificado `/auth` pero permitir un selector de tipo de cuenta dinámico en el registro que alimente correctamente los metadatos del backend, evitando el viejo bug donde el registro hardcodeaba `user_type: 'family'`).