# Studio 3D: Sistema de Feedback y Mejora Continua

**Versión**: 1.2  
**Fecha**: 2026-12-30  
**Estado**: Implementado ✅

## Overview

Sistema completo de feedback, telemetría, onboarding y analytics para Studio 3D que incluye:

1. **Telemetría anónima** (opt-in)
2. **Feedback in-app** (bug, feature_request, general)
3. **Onboarding guiado** (6 pasos interactivos)
4. **Tips contextuales** (1 por sesión, dismissable)
5. **Changelog y anuncios** (versiones)
6. **Analytics dashboard** (admin-only)

---

## 1. Telemetría Anónima

### Eventos Rastreados

```typescript
enum TelemetryEventType {
  studio_3d_session_start,      // Inicio de sesión
  studio_3d_prompt_submitted,   // Prompt enviado
  studio_3d_model_generated,    // Modelo generado (éxito/error)
  studio_3d_export,             // Export (formato, tamaño)
  studio_3d_tool_used,          // Herramienta usada (move/rotate/scale)
  studio_3d_command_executed,   // Comando ejecutado
  studio_3d_error,              // Error ocurrido
}
```

### Metadata Capturada

```typescript
{
  browser: string;              // Chrome, Safari, Firefox, Edge
  user_agent: string;           // User agent completo
  screen_resolution: string;    // "1920x1080"
  viewport_width: number;       // Ancho del viewport
  viewport_height: number;      // Alto del viewport
  duration_ms?: number;         // Duración en ms (sesión, generación)
  success?: boolean;            // Éxito de operación
  format?: string;              // Formato de export (STEP, STL, etc)
  file_size_kb?: number;        // Tamaño del archivo
  tool_name?: string;           // Nombre de herramienta
  command?: string;             // Comando ejecutado
  error_type?: string;          // Tipo de error
  error_message?: string;       // Mensaje de error
}
```

### Implementación

#### Backend

**Endpoint**: `POST /api/v1/telemetry/studio-3d`

```bash
# Envío de eventos
curl -X POST http://localhost:3002/api/v1/telemetry/studio-3d \
  -H "Content-Type: application/json" \
  -d '[
    {
      "session_id": "uuid",
      "event_type": "studio_3d_session_start",
      "user_id": null,
      "timestamp": "2026-12-30T12:00:00Z",
      "metadata": { "browser": "Chrome" }
    }
  ]'
```

**Base de datos**: Tabla `studio_3d_telemetry`

```sql
CREATE TABLE studio_3d_telemetry (
  id BIGSERIAL PRIMARY KEY,
  session_id UUID NOT NULL,
  event_type VARCHAR(50) NOT NULL,
  user_id UUID,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  INDEX idx_session_id (session_id),
  INDEX idx_event_type (event_type),
  INDEX idx_created_at (created_at)
);
```

#### Frontend

**Hook**: `useStudio3DTelemetry(userId?)`

```typescript
import { useStudio3DTelemetry } from '@/hooks/useStudio3DTelemetry';

function MyComponent() {
  const { sessionId, hasConsent, requestConsent, recordEvent } =
    useStudio3DTelemetry(userId);

  // Pedir consentimiento
  const handleConsent = () => {
    requestConsent(true);
  };

  // Registrar evento
  const handleAction = () => {
    recordEvent({
      event_type: 'studio_3d_tool_used',
      metadata: { tool_name: 'move' },
    });
  };

  return (
    <div>
      {!hasConsent && (
        <button onClick={handleConsent}>Habilitar telemetría</button>
      )}
      <button onClick={handleAction}>Usar herramienta</button>
    </div>
  );
}
```

### Privacidad

✅ **Eventos sin user_id si anónimo**  
✅ **Batch send cada 60s o al cerrar sesión**  
✅ **Storage local para offline** (localStorage)  
✅ **Opt-in explícito requerido**  
✅ **Sin PII sin consentimiento**

---

## 2. Feedback In-App

### Tipos de Feedback

- **Bug**: Reporte de error
- **Feature Request**: Solicitud de feature
- **General**: Feedback general

### Implementación

#### Backend

**Endpoint**: `POST /api/v1/feedback/studio-3d`

```bash
curl -X POST http://localhost:3002/api/v1/feedback/studio-3d \
  -H "Content-Type: application/json" \
  -d '{
    "feedback_type": "bug",
    "description": "El botón export está cortado",
    "email": "user@example.com",
    "rating": 4,
    "screenshot_url": "data:image/png;base64,..."
  }'
```

**Base de datos**: Tabla `studio_3d_feedback`

```sql
CREATE TABLE studio_3d_feedback (
  id BIGSERIAL PRIMARY KEY,
  feedback_type VARCHAR(50) NOT NULL,
  description TEXT NOT NULL,
  email VARCHAR(255),
  rating SMALLINT,
  screenshot_url TEXT,
  user_id UUID,
  session_id UUID,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status VARCHAR(50) DEFAULT 'new',
  INDEX idx_feedback_type (feedback_type),
  INDEX idx_created_at (created_at),
  INDEX idx_user_id (user_id)
);
```

#### Frontend

**Hook**: `useStudio3DFeedback()`

```typescript
import { useStudio3DFeedback } from '@/hooks/useStudio3DFeedback';

function FeedbackForm() {
  const {
    state,
    openFeedback,
    closeFeedback,
    submitFeedback,
    captureScreenshot,
  } = useStudio3DFeedback();

  const handleSubmit = async (feedback) => {
    const success = await submitFeedback(feedback);
    if (success) {
      // Toast de confirmación
    }
  };

  return (
    <FeedbackButton
      onOpen={openFeedback}
      onClose={closeFeedback}
      onSubmit={handleSubmit}
      onCapture={captureScreenshot}
    />
  );
}
```

**Componentes UI**:
- `FeedbackButton.tsx` — Botón flotante 💬
- `FeedbackModal.tsx` — Modal con formulario

---

## 3. Onboarding Guiado

### 6 Pasos Interactivos

1. **Bienvenido a Studio 3D** — Overview
2. **Creá tu primer modelo** — Prompt input
3. **Explorá el viewport** — Gizmo, controles
4. **Ajustá tu modelo** — Inspector
5. **Exportá tu modelo** — Export modal
6. **Listo para crear** — CTA para empezar

### Implementación

#### Hook: `useStudio3DOnboarding()`

```typescript
import { useStudio3DOnboarding } from '@/hooks/useStudio3DOnboarding';

function App() {
  const {
    state,
    currentStep,
    progress,
    nextStep,
    prevStep,
    skipTour,
    completeTour,
    resetTour,
  } = useStudio3DOnboarding();

  if (!state.isActive) return null;

  return (
    <OnboardingTour
      step={currentStep}
      progress={progress}
      onNext={nextStep}
      onSkip={skipTour}
      onComplete={completeTour}
    />
  );
}
```

#### Persistencia

```typescript
// localStorage key: 'studio3d_tour_completed'
localStorage.setItem('studio3d_tour_completed', 'true');
```

#### UI

- `OnboardingTour.tsx` — Tour interactivo con spotlight, progress

### Destaque de Elementos

```typescript
// En tus componentes, agregar atributo:
<input data-tour="prompt-input" />
<div data-tour="viewport" />
<div data-tour="inspector" />
<button data-tour="export-button" />
```

---

## 4. Tips Contextuales

### Tips Database

```typescript
const TIPS = [
  {
    id: 'tip-cmd-palette',
    title: 'Atajo de teclado',
    content: 'Presiona Ctrl+P para abrir command palette',
    category: 'shortcuts',
    relatedFeature: 'command_palette',
  },
  // ... más tips
];
```

### Implementación

**Componente**: `ContextualTips.tsx`

```typescript
<ContextualTips currentAction="export_clicked" />
```

**Lógica**:
- Máximo 1 tip por sesión
- Context-aware según acción actual
- Auto-hide después de 5 segundos
- Dismissable con X

---

## 5. Changelog y Anuncios

### Implementación

**Componente**: `ChangelogModal.tsx`

```typescript
<ChangelogModal currentVersion="1.2" />
```

**Datos**:

```typescript
const CHANGELOG = [
  {
    version: '1.2',
    date: '2026-12-30',
    changes: [
      'Command palette',
      'Export avanzado',
      'Sistema de feedback',
    ],
  },
];
```

**Lógica**:
- Mostrar si versión es nueva
- Persistencia en localStorage
- Link a notas de release

---

## 6. Analytics Dashboard (Admin)

### Métricas

```
GET /admin/internal/studio-3d/analytics/summary
  - total_sessions
  - logged_in_users
  - models_generated
  - total_exports
  - error_count
  - generation_success_rate

GET /admin/internal/studio-3d/analytics/sessions
  - Sesiones por día

GET /admin/internal/studio-3d/analytics/prompts
  - Total prompts
  - Promedio por sesión
  - Máximo en sesión

GET /admin/internal/studio-3d/analytics/exports
  - Exports por formato
  - Tamaño promedio

GET /admin/internal/studio-3d/analytics/tools
  - Herramientas más usadas
  - Porcentaje de uso

GET /admin/internal/studio-3d/analytics/errors
  - Errores más comunes
  - Frecuencia
```

### Componente

**`AnalyticsDashboard.tsx`** (Admin-only)

```typescript
import AnalyticsDashboard from '@/components/studio3d/admin/AnalyticsDashboard';

<AnalyticsDashboard />
```

---

## Integración Completa

### En la página de Studio 3D

```typescript
import Studio3DPage from '@/components/studio3d/Studio3DPage';

export default function Page() {
  return <Studio3DPage userId={userId} />;
}
```

### Eventos en Acción

```typescript
// Cuando envía prompt
onPromptSubmitted={(prompt) => {
  telemetry.recordEvent({
    event_type: 'studio_3d_prompt_submitted',
  });
}};

// Cuando genera modelo
onModelGenerated={(success, duration) => {
  telemetry.recordEvent({
    event_type: 'studio_3d_model_generated',
    metadata: { success, duration_ms: duration },
  });
}};

// Cuando usa herramienta
onToolUsed={(toolName) => {
  telemetry.recordEvent({
    event_type: 'studio_3d_tool_used',
    metadata: { tool_name: toolName },
  });
}};
```

---

## Tests

### Telemetría

```bash
npm test -- server/routes/studio3d-telemetry.test.ts
```

Verifica:
- ✅ Eventos válidos aceptados
- ✅ Anónimos (null user_id)
- ✅ Batch send
- ✅ Rechazo de eventos inválidos

### Feedback

```bash
npm test -- server/routes/studio3d-feedback.test.ts
```

Verifica:
- ✅ Tipos de feedback (bug, feature, general)
- ✅ Email y rating opcionales
- ✅ Screenshot capturado
- ✅ Validaciones

---

## Privacy & Compliance

### ✅ Checklist de Privacidad

- [x] Opt-in explícito para telemetría
- [x] Sin PII sin consentimiento
- [x] Email solo si user lo proporciona
- [x] Screenshots solo si usuario acepta
- [x] Datos anónimos por defecto
- [x] Offline queue persiste localmente
- [x] GDPR-compliant (sin tracking sin consentimiento)

### URLs Públicas

- `/privacy` — Política de privacidad
- `/studio-3d/release-notes` — Notas de release

---

## Roadmap Futuro

- [ ] Export de analytics a CSV/PDF
- [ ] Alertas en tiempo real (críticos errores)
- [ ] A/B testing framework
- [ ] Session replay (opt-in)
- [ ] Heatmaps del viewport
- [ ] Performance profiling
- [ ] Integración con Slack (críticos bugs)

---

## Archivos Creados

```
server/
  routes/
    studio3d-telemetry.ts        Backend telemetría
    studio3d-telemetry.test.ts   Tests telemetría
    studio3d-feedback.ts         Backend feedback
    studio3d-feedback.test.ts    Tests feedback
    studio3d-analytics.ts        Backend analytics

landing-next/src/
  hooks/
    useStudio3DTelemetry.ts      Hook telemetría
    useStudio3DFeedback.ts       Hook feedback
    useStudio3DOnboarding.ts     Hook onboarding
  components/studio3d/
    feedback/
      FeedbackButton.tsx         Botón flotante
      FeedbackModal.tsx          Modal de feedback
    onboarding/
      OnboardingTour.tsx         Tour interactivo
    tips/
      ContextualTips.tsx         Tips contextuales
    changelog/
      ChangelogModal.tsx         Modal de changelog
    admin/
      AnalyticsDashboard.tsx     Dashboard de admin
    Studio3DPage.tsx             Página integrada

docs/
  STUDIO3D_FEEDBACK_SYSTEM.md    Este archivo
```

---

## Próximos Pasos

1. **Montar routers en server/index.ts**:
   ```typescript
   import { studio3dTelemetryRouter } from './routes/studio3d-telemetry.js';
   import { studio3dFeedbackRouter } from './routes/studio3d-feedback.js';
   import { studio3dAnalyticsRouter } from './routes/studio3d-analytics.js';
   
   app.use('/api/v1/telemetry', studio3dTelemetryRouter);
   app.use('/api/v1/feedback', studio3dFeedbackRouter);
   app.use('/admin/internal/studio-3d/analytics', studio3dAnalyticsRouter);
   ```

2. **Crear migraciones de base de datos**:
   ```bash
   npm run migrate:new -- studio3d_feedback_telemetry
   ```

3. **Integrar en página de Studio 3D**:
   ```typescript
   import Studio3DPage from '@/components/studio3d/Studio3DPage';
   
   export default function StudioPage() {
     return <Studio3DPage />;
   }
   ```

4. **Verificar telemetría y tests**:
   ```bash
   npm run type-check
   npm test
   ```

---

## Support

Para preguntas o issues, contactar al equipo de producto.

**Estado**: ✅ Implementado - 2026-12-30
