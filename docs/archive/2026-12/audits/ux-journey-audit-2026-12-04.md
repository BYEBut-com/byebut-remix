> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Auditoría UX — Recorrido de visitante nuevo (`http://localhost:3100`)

- **Fecha:** 2026-12-04
- **Viewport:** `1366×768` (notebook 14")
- **Recorrido:** Home (`/`) → Menú Producto → `/families` → `/pricing` → `/signup` → `/blog` → `/blog/por-que-elegimos-local-first-para-byebut`
- **Estado de red:** Todas las requests respondieron `200`/`304`/`204` sin errores de consola ni red.

---

## Hallazgos

### 1. [SEVERIDAD: crítico] Promesa vacía y contradicción entre Home, `/families` y `/pricing`

- **Qué hizo el usuario / qué esperaba:** En la Home leyó CTAs como `"Acceder Ahora sin Costo"` y `"De la cuenta al primer acuerdo en minutos"`, y abrió `/families` esperando ver el producto para familias listo para usar o contratar.
- **Evidencia:** `/families` — título `"ByeBut Familias | Vista de demostración"`, H1 `"Bienestar digital familiar, en desarrollo"` y múltiples disclaimers `[DEMO]` aclarando que la página es ilustrativa, no está conectada a dispositivos ni mide energía, y que `"Precios y contratación se publicarán cuando el flujo local esté validado"`. Esto contradice directamente a `/pricing`, donde sí se ofrecen planes familiares pagos con toggle `USD` / `UYU`.
- **Archivo fuente:** `landing-next/src/app/families/page.tsx:51`
- **Fix concreto sugerido:** Alinear el mensaje entre Home, `/families` y `/pricing`. Si `/families` está en beta/desarrollo, explicitarlo desde el menú/Home o mostrar un flujo real de onboarding/lista de espera sin prometer activación inmediata, y eliminar la frase que niega la existencia de precios publicados cuando `/pricing` ya los muestra.

---

### 2. [SEVERIDAD: alto] Desalineación narrativa en el menú `Producto`

- **Qué hizo el usuario / qué esperaba:** Después de ver una Home centrada en bienestar digital soberano y tiempo frente a pantallas, abrió el botón `"Producto"` del navbar esperando ver las capacidades principales de bienestar digital.
- **Evidencia:** `/` → botón `"Producto"` en el header — el dropdown despliega en este orden:
  1. `FactCheck API` (`/factcheck`) — _"Verificación factual soberana, lista para B2B"_
  2. `ROI Calculator` (`/roi`) — _"Medí el ahorro en energía y huella de carbono"_
  3. `Video Studio` (`/video-studio`) — _"Generación de video con agentes"_
  4. `Para familias` (`/families`) — _"Bienestar digital en casa, sin compromiso"_
     El visitante percibe 3 herramientas B2B/IA/carbono antes que el caso de uso de bienestar familiar.
- **Fix concreto sugerido:** Reordenar y agrupar el menú `Producto` por audiencia (ej. primero **Para personas y familias** / **Escuelas**, y separado en una columna o sección secundaria **Soluciones B2B y APIs** para `FactCheck API`, `ROI Calculator` y `Video Studio`).

---

### 3. [SEVERIDAD: alto] Fricción de pago en el plan `Básico` de `/pricing` y mezcla con API B2B

- **Qué hizo el usuario / qué esperaba:** Entró a `/pricing` en el tab `"Personas y familias"` para evaluar contratar el plan más económico (`Básico $6.99/mes`).
- **Evidencia:** `/pricing` — la tarjeta del plan `Básico` indica `"Pago con el token $BYE del ecosistema o coordinando por contacto"` y su CTA redirige a `/contact?type=family&plan=basic` en lugar de un checkout directo (a diferencia de `Premium Familiar`, que sí menciona Mercado Pago y lleva a `/signup?plan=family-premium`). Además, debajo de los planes familiares aparece el bloque `"API para desarrolladores — Motor de Tasación — proyecciones con accuracy medido"` (USD 200/mes).
- **Archivo fuente:** `landing-next/src/lib/pricing-view.ts:173`
- **Fix concreto sugerido:** Permitir pago estándar (Mercado Pago / tarjeta) en el plan `Básico` igual que en `Premium Familiar`, dejando `$BYE` como método opcional, y mover el bloque `"API para desarrolladores"` fuera del tab `"Personas y familias"`.

---

### 4. [SEVERIDAD: medio] Link roto / ancla inexistente en tarjeta `"Planes Premium"` al pie de `/blog`

- **Qué hizo el usuario / qué esperaba:** Al terminar de recorrer `/blog`, hizo clic en la tarjeta `"Planes Premium"` esperando ir a la página de precios.
- **Evidencia:** `/blog` → tarjeta `"Planes Premium"` al pie de la página — apunta a `http://localhost:3100/#pricing` (ancla en la Home que no existe como sección de precios) en lugar de `/pricing`.
- **Archivo fuente:** `landing-next/src/app/blog/page.tsx:186`
- **Fix concreto sugerido:** Cambiar el `href` de la tarjeta `"Planes Premium"` de `/#pricing` a `/pricing`.

---

### 5. [SEVERIDAD: medio] Banner PWA invasivo y widget Avatar 3D en la primera impresión de Home

- **Qué hizo el usuario / qué esperaba:** Cargó `/` por primera vez en notebook de 14" esperando leer la propuesta de valor sin interrupciones.
- **Evidencia:** `/` — apenas carga la página aparece un banner superior `"Instalar App / Instalá ByeBut en tu pantalla de inicio"` antes de que el usuario entienda qué hace ByeBut, junto con un widget flotante `"Avatar ByeBut 3D"` rodeado de 7 botones de acción que compiten visualmente con el hero.
- **Fix concreto sugerido:** Diferir el prompt de instalación PWA (mostrarlo tras scroll o segunda visita) y colapsar el widget del Avatar 3D en un botón discreto hasta que el usuario decida abrirlo.

---

### 6. [SEVERIDAD: medio] Texto de consentimiento demasiado técnico en `/signup` para perfil familiar

- **Qué hizo el usuario / qué esperaba:** Completó los campos de `/signup` (Nombre, Email, Contraseña, Perfil `Familia`, País `Uruguay`) y leyó el checkbox obligatorio de términos.
- **Evidencia:** `/signup` — el texto del checkbox menciona detalles técnicos de arquitectura (`"la modalidad local mantiene la telemetría detallada de menores en el dispositivo y que cloud/hybrid pueden transmitir datos seleccionados..."`) que resultan áridos para un padre o madre sin perfil técnico.
- **Fix concreto sugerido:** Simplificar el copy del checkbox en lenguaje llano (ej. _"Tus datos quedan en tu dispositivo por defecto; solo se sincroniza lo que elijas"_) y dejar el detalle técnico en un enlace a la Política de Privacidad.

---

### 7. [SEVERIDAD: bajo] Typo de espaciado en H2 de la Home

- **Qué hizo el usuario / qué esperaba:** Scrolleó la Home leyendo los subtítulos de sección.
- **Evidencia:** `/` — el H2 dice `"Tres pasos.Cero fricción."` (falta un espacio después del punto).
- **Fix concreto sugerido:** Corregir el texto a `"Tres pasos. Cero fricción."`.

---

### 8. [SEVERIDAD: bajo] Avatar de autor inconsistente con el nombre en post del blog

- **Qué hizo el usuario / qué esperaba:** Entró al artículo `/blog/por-que-elegimos-local-first-para-byebut` y miró la ficha del autor.
- **Evidencia:** `/blog/por-que-elegimos-local-first-para-byebut` — el autor figura como `"Dr. Diego Morales"`, pero su avatar usa `photo-1534528741775-53994a69daeb` de Unsplash, que corresponde a una mujer.
- **Archivo fuente:** `landing-next/src/data/blogPosts.ts:67`
- **Fix concreto sugerido:** Reemplazar la URL del avatar por una foto acorde al nombre o usar iniciales/ilustración neutra.

---

## Veredicto de primera impresión

- **Qué entendió el producto en los primeros 5 segundos:** Que ByeBut es una plataforma orientada al bienestar digital, el cuidado del tiempo frente a pantallas y la privacidad local (_"La Plataforma de Bienestar Soberano"_, _"TU TIEMPO VALE ORO. DISFRUTALO AL MÁXIMO."_).
- **Qué no quedó claro:** Qué es concretamente el producto en la práctica (¿una app de control parental, un bloqueador de sitios, una extensión, un dashboard empresarial o un hub físico?). Recién al scrollear y abrir el menú `Producto` se descubre que mezcla bienestar familiar con APIs B2B (`FactCheck API`), cálculo de huella de carbono (`ROI Calculator`) y generación de video con agentes (`Video Studio`), lo que diluye la propuesta de valor para un visitante nuevo.
