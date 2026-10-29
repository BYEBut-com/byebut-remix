# Arquitectura de Interfaz Conversacional de Voz - ByeBut

**Fecha**: 2026-10-28T20:05:47Z
**Usuario**: Andrés
**Propósito**: Uso interno para máxima excelencia
**Prioridad**: CRÍTICA

---

## RESUMEN EJECUTIVO

### Objetivo

Crear una interfaz conversacional de voz donde Andrés pueda hablar directamente con sus agentes autónomos, con:

1. **Botón de micrófono** → graba audio → transcripción a texto
2. **Interacción directa** con agente orquestador/núcleo
3. **Ejecución automática** → el agente consulta si quiere implementar y ejecuta
4. **Notificaciones** → avisa cuando está listo con resumen

### Stack Tecnológico

- **Frontend**: Next.js + React + Web Speech API (gratis, nativo del browser)
- **Backend**: Express + TypeScript
- **Agents**: Rust Autonomous Sidecar
- **Notifications**: WebSocket/SSE
- **Storage**: LocalStorage + Supabase

### Tiempo Estimado de Implementación

28 horas (8 pasos de implementación)

---

## COMPONENTES DE ARQUITECTURA

### 1. Frontend Voice UI

**Componente**: Frontend Voice UI
**Tecnología**: Next.js + React

**Features**:

- Microphone button con recording indicator
- Real-time audio visualization
- Transcription display (simulado)
- Agent response display
- Notification panel
- Conversation history

**Implementation**:

- **File**: `landing-next/src/components/VoiceAgentInterface.tsx`
- **Dependencies**: Web Speech API (browser native), MediaRecorder API
- **UI Elements**:
  - Microphone button (toggle on/off)
  - Recording indicator (pulsing animation)
  - Transcription textarea (auto-populated)
  - Agent response panel
  - Notification system

---

### 2. Transcription Service

**Componente**: Transcription Service
**Tecnología**: Web Speech API (browser native) + OpenAI Whisper API (fallback)

**Features**:

- Real-time audio-to-text transcription
- Language detection (Spanish/English)
- Punctuation and formatting
- Confidence scoring

**Implementation**:

- **File**: `landing-next/src/lib/transcription.ts`
- **API**: Browser Web Speech API (free, native)
- **Fallback**: OpenAI Whisper API (optional, paid)
- **Endpoint**: POST /api/v1/voice/transcribe

---

### 3. Agent Orchestrator Integration

**Componente**: Agent Orchestrator Integration
**Tecnología**: Express + Rust sidecar

**Features**:

- Receive transcribed text from frontend
- Parse intent and command
- Route to appropriate agent (MarketingResearchAgent, PlanningAgent, etc.)
- Execute agent task
- Return response to frontend
- Ask confirmation before implementing
- Send notification when complete

**Implementation**:

- **Frontend**: POST /api/v1/voice/command
- **Backend**: server/routes/voice.ts
- **Sidecar**: rust-autonomous-sidecar /api/v1/autonomous/execute
- **Flow**: Frontend → Express → Rust Autonomous Sidecar → Agent → Response → Frontend

---

### 4. Notification System

**Componente**: Notification System
**Tecnología**: WebSockets + Server-Sent Events (SSE)

**Features**:

- Real-time notifications
- Task completion alerts
- Error notifications
- Summary delivery notifications

**Implementation**:

- **Frontend**: landing-next/src/components/NotificationSystem.tsx
- **Backend**: server/routes/notifications.ts
- **Protocol**: WebSocket (real-time) or SSE (simpler)
- **Events**: task_started, task_progress, task_completed, task_error

---

### 5. Conversation Memory

**Component**: Conversation Memory
**Tecnología**: LocalStorage + Database (Supabase)

**Features**:

- Store conversation history
- Context retention across sessions
- Quick access to previous commands
- Export conversation logs

**Implementation**:

- **Short-term**: LocalStorage (session)
- **Long-term**: Supabase table: voice_conversations
- **Schema**: id, user_id, transcript, agent_response, timestamp, status

---

## PASOS DE IMPLEMENTACIÓN

### Paso 1: Create VoiceAgentInterface Component

**Estimated Hours**: 4
**File**: landing-next/src/components/VoiceAgentInterface.tsx
**Dependencies**: Web Speech API, MediaRecorder API
**Description**: Create React component with microphone button, recording indicator, transcription display

### Paso 2: Implement Transcription Service

**Estimated Hours**: 3
**File**: landing-next/src/lib/transcription.ts
**Dependencies**: Web Speech API
**Description**: Create transcription utility using Web Speech API

### Paso 3: Create Voice Command API Endpoint

**Estimated Hours**: 3
**File**: server/routes/voice.ts
**Dependencies**: Express, rust-autonomous-sidecar
**Description**: Create Express endpoint to receive transcribed text and route to autonomous sidecar

### Paso 4: Integrate with Autonomous Sidecar

**Estimated Hours**: 5
**File**: rust-autonomous-sidecar/src/main.rs
**Dependencies**: rust-autonomous-sidecar
**Description**: Update autonomous sidecar to handle voice commands and return conversational responses

### Paso 5: Implement Notification System

**Estimated Hours**: 4
**File**: server/routes/notifications.ts + landing-next/src/components/NotificationSystem.tsx
**Dependencies**: WebSocket/SSE
**Description**: Create WebSocket/SSE notification system for real-time task updates

### Paso 6: Implement Conversation Memory

**Estimated Hours**: 3
**File**: landing-next/src/lib/conversationMemory.ts + Supabase migration
**Dependencies**: LocalStorage, Supabase
**Description**: Create conversation history storage in LocalStorage and Supabase

### Paso 7: Add Confirmation Logic

**Estimated Hours**: 3
**File**: rust-autonomous-sidecar/src/subagents/predictions.rs
**Dependencies**: rust-autonomous-sidecar
**Description**: Implement agent logic to ask confirmation before implementing changes

### Paso 8: Add Summary Generation

**Estimated Hours**: 3
**File**: rust-autonomous-sidecar/src/subagents/predictions.rs
**Dependencies**: rust-autonomous-sidecar
**Description**: Implement automatic summary generation when task completes

---

## PUNTOS DE INTEGRACIÓN

### Integration 1: Frontend ↔ Express

**Endpoint**: POST /api/v1/voice/command
**Data**: { transcription: string, context: object }
**Response**: { agent_response: string, task_id: string, confirmation_required: boolean }

### Integration 2: Express ↔ Rust Autonomous Sidecar

**Endpoint**: POST [http://127.0.0.1:8084/api/v1/autonomous/execute](http://127.0.0.1:8084/api/v1/autonomous/execute)
**Data**: { agent_name: string, task_type: string, parameters: object }
**Response**: { result: object, task_id: string, execution_time_ms: number }

### Integration 3: Server ↔ Frontend (Notifications)

**Protocol**: WebSocket or SSE
**Events**: task_started, task_progress, task_completed, task_error
**Data**: { task_id: string, status: string, message: string, summary?: string }

---

## KEY FEATURES

1. ✅ **Microphone button with recording indicator**
2. ✅ **Real-time audio-to-text transcription (Web Speech API)**
3. ✅ **Direct interaction with autonomous agents**
4. ✅ **Agent asks confirmation before implementing**
5. ✅ **Real-time notifications (WebSocket/SSE)**
6. ✅ **Automatic summary generation when complete**
7. ✅ **Conversation history retention**

---

## TECH STACK

### Frontend

- Next.js + React
- Web Speech API (browser native, free)
- MediaRecorder API (browser native)

### Backend

- Express + TypeScript
- Rust Autonomous Sidecar

### Notifications

- WebSocket (real-time)
- Server-Sent Events (SSE, simpler alternative)

### Storage

- LocalStorage (session)
- Supabase (long-term)

---

## EJEMPLO DE FLUJO DE CONVERSACIÓN

###

"Hola, quiero que analices el mercado de seguros y me digas qué oportunidades hay para absorber clientes de Guidewire"

###

1. **Microphone button**: Graba audio
2. **Transcription**: "Hola, quiero que analices el mercado de seguros y me digas qué oportunidades hay para absorber clientes de Guidewire"
3. **Agent Orchestrator**: Detecta intent → MarketingResearchAgent → market analysis
4. **Agent Response**: "Entendido Andrés. Voy a analizar el mercado de seguros y las oportunidades de absorber de Guidewire. ¿Quieres que proceda con el análisis?"
5. **Usuario**: "Sí, procede"
6. **Agent**: Ejecuta análisis → genera reporte → notificación → "Andrés está listo"
7. **Summary**: "He completado el análisis del mercado de seguros. Guidewire tiene un vulnerability score de 0.75 con oportunidad de absorción de $2.5B - $3.2B en 12-18 meses. ¿Quieres que implemente la estrategia de absorción?"

---

## ESTADO ACTUAL

✅ **Arquitectura diseñada**
⏳ **Implementación pendiente**
⏳ **Testing pendiente**
⏳ **Deployment pendiente**

---

## PRÓXIMOS PASOS

1. Implementar VoiceAgentInterface component en Next.js
2. Implementar transcription service usando Web Speech API
3. Crear endpoint de voice command en Express
4. Integrar con autonomous sidecar
5. Implementar notification system
6. Implementar conversation memory
7. Testing con Andrés
8. Deployment a producción

---

**Reporte generado por ByeBut Autonomous Agents (MarketingResearchAgent)**
**Orquestado por Devin CLI**
**Fecha**: 2026-10-28T20:05:47Z
**Usuario**: Andrés
**Propósito**: Uso interno para máxima excelencia
**Prioridad**: CRÍTICA
**Estimated Implementation Time**: 28 hours
