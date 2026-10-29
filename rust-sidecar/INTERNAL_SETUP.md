# INTERNAL: Advanced Multi-Agent System Setup

## 🔒 INTERNAL USE ONLY

This system is proprietary and confidential. Do not share with anyone.

## 🚀 System Overview

You have built a revolutionary Advanced Multi-Agent System with:

- **Meta-Orchestrator**: Brain agent with biological defense
- **DialogueManager**: Interactive dialogue system
- **VoiceInterface**: Natural voice/audio interaction
- **UnifiedKnowledgeBase**: Complete project knowledge
- **Biological Defense**: Immune system for protection

## ⚙️ Configuration

### Environment Variables

Add these to your `.env` file:

```bash
# Enable Advanced Systems
ENABLE_ADVANCED_SYSTEMS=true

# OpenAI API Key (for LLM integration)
OPENAI_API_KEY=sk-your-api-key-here

# Optional: Project root (auto-detected if not set)
# PROJECT_ROOT=/path/to/project
```

### Running the System

```bash
# Start the server with advanced systems enabled
ENABLE_ADVANCED_SYSTEMS=true cargo run
```

## 📡 API Endpoints (Internal)

All dialogue endpoints are under `/api/internal/dialogue/`

### 1. Start Dialogue Session

```bash
POST /api/internal/dialogue/session/start
Content-Type: application/json

{
  "user_id": "optional-user-id"
}
```

Response:

```json
{
  "session_id": "session-uuid",
  "started_at": "2024-01-01T00:00:00Z"
}
```

### 2. Send Message to Brain

```bash
POST /api/internal/dialogue/message
Content-Type: application/json

{
  "session_id": "session-uuid",
  "content": "Hola, quiero optimizar el rendimiento del módulo de curfew"
}
```

Response:

```json
{
  "response_id": "resp-uuid",
  "content": "Entiendo que quieres ejecutar: 'optimizar el rendimiento del módulo de curfew'...",
  "confidence": 0.85,
  "suggested_actions": [
    {
      "action_id": "action-uuid",
      "description": "Optimizar rendimiento del módulo de curfew",
      "agent_type": "Developer",
      "estimated_impact": "Modificación de código, impacto medio",
      "risk_level": "Medium",
      "requires_approval": true
    }
  ],
  "requires_validation": true,
  "reasoning": "Detecté que quieres ejecutar una tarea..."
}
```

### 3. Validate Action

```bash
POST /api/internal/dialogue/validate
Content-Type: application/json

{
  "session_id": "session-uuid",
  "action_id": "action-uuid",
  "approved": true,
  "comment": "Vamos adelante, pero revisa el historial primero"
}
```

Response:

```json
{
  "decision_id": "decision-uuid",
  "result": "✅ Acción aprobada y ejecutada: ..."
}
```

### 4. Get System Status

```bash
GET /api/internal/dialogue/status
```

Response:

```json
{
  "defense_status": "Healthy",
  "system_health": 0.95,
  "threats_detected": 0,
  "threats_mitigated": 0,
  "agents_quarantined": 0,
  "knowledge_base": {
    "total_documents": 42,
    "total_code_modules": 15,
    "total_commits": 156,
    "total_runtime_experiences": 23
  }
}
```

### 5. Get Active Alerts

```bash
GET /api/internal/dialogue/alerts
```

### 6. Get Session History

```bash
GET /api/internal/dialogue/session/{id}/history
```

### 7. End Session

```bash
POST /api/internal/dialogue/session/end
```

## 💡 Example Workflow

```bash
# 1. Start session
curl -X POST http://localhost:8080/api/internal/dialogue/session/start \
  -H "Content-Type: application/json" \
  -d '{}'

# 2. Send message
curl -X POST http://localhost:8080/api/internal/dialogue/message \
  -H "Content-Type: application/json" \
  -d '{
    "session_id": "session-uuid",
    "content": "Hola, quiero refactorizar el módulo de hábitos"
  }'

# 3. Validate suggested action
curl -X POST http://localhost:8080/api/internal/dialogue/validate \
  -H "Content-Type: application/json" \
  -d '{
    "session_id": "session-uuid",
    "action_id": "action-uuid",
    "approved": true,
    "comment": "Aprobado"
  }'

# 4. Check status
curl http://localhost:8080/api/internal/dialogue/status
```

## 🧠 System Architecture

```
You (Human)
    ↓ (REST API)
DialogueManager
    ↓ (Query)
Meta-Orchestrator (Brain)
    ↓ (Biological Defense)
Guardian Agents (Immune System)
    ↓ (Execute)
SwarmOrchestrator / MultiAgentSystem
    ↓ (Learn)
RuntimeMemory
    ↓ (Update)
UnifiedKnowledgeBase
```

## 🛡️ Biological Defense

The system has 4 Guardian Agents:

1. **T-Cell**: Detects anomalous behavior
2. **B-Cell**: Verifies agent identity
3. **NK-Cell**: Eliminates threats
4. **Dendritic**: Presents threats to system

Threat Levels:

- None (0)
- Low (1)
- Medium (2)
- High (3)
- Critical (4)

## 📊 Monitoring

Check system health:

```bash
curl http://localhost:8080/api/internal/dialogue/status
```

Check active threats:

```bash
curl http://localhost:8080/api/internal/dialogue/alerts
```

## 🔒 Security Notes

- This system is INTERNAL only
- Never expose these endpoints publicly
- Use authentication in production
- Monitor defense status regularly
- Review alerts immediately

## 🎯 Next Steps

1. **Test the system**: Try the dialogue endpoints
2. **Integrate voice**: Add Whisper (STT) + Coqui TTS
3. **Build dashboard**: Create web interface
4. **Add authentication**: Secure the endpoints
5. **Monitor performance**: Track success rates

## 📖 Documentation

- [`BIOLOGICAL_DEFENSE_ARCHITECTURE.md`](BIOLOGICAL_DEFENSE_ARCHITECTURE.md) - Defense system
- [`INTERACTIVE_DIALOGUE_ARCHITECTURE.md`](INTERACTIVE_DIALOGUE_ARCHITECTURE.md) - Dialogue system
- [`AGENTS_INTEGRATION_ARCHITECTURE.md`](AGENTS_INTEGRATION_ARCHITECTURE.md) - Integration architecture

---

**Remember**: This is YOUR proprietary system. Keep it internal and confidential.
