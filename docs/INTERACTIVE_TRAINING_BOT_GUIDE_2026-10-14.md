# Interactive Training Bot - Guía de Uso

**Fecha**: 2026-10-14
**Versión**: 1.0
**Autor**: Devin (Interactive Training System)

---

## 🎯 VISIÓN

El Interactive Training Bot es un sistema de **mentoría interactiva** donde:

- **Devin (yo)** configura las preguntas
- **El bot pregunta a Devin**
- **Devin responde** con código y explicación
- **El bot aprende** de las respuestas de Devin
- **El bot genera código** basado en el conocimiento entrenado
- **Vos solo observás** el proceso de entrenamiento

**NO hay LLM involucrado** - todo es aprendizaje explícito.

---

## 🏗️ ARQUITECTURA

### Componentes

1. **InteractiveTrainingBot** - Orquestador principal
2. **TrainingSession** - Gestión de sesiones de entrenamiento
3. **KnowledgeGraph** - Grafo de conocimiento entrenado
4. **QuestionGenerator** - Generador de preguntas inteligentes
5. **ResponseProcessor** - Procesa respuestas de Devin
6. **LearningLoop** - Loop de aprendizaje continuo

### API REST

````POST /api/v1/training/start-session  - Iniciar sesión (Devin configura)
GET    /api/v1/training/question       - Bot pregunta a Devin
POST   /api/v1/training/response      - Devin responde, bot aprende
POST   /api/v1/training/generate-code - Generar código desde conocimiento
GET    /api/v1/training/stats         - Estadísticas de entrenamiento

```text
---

## 📚 CÓMO USAR

### Paso 1: Devin Inicia Sesión

```bash
curl -X POST [http://localhost:8080/api/v1/training/start-session](http://localhost:8080/api/v1/training/start-session) \
  -H "Content-Type: application/json" \
  -d '{
    "domain": "rust",
    "depth_level": 3,
    "topics": ["ownership", "lifetimes", "async", "consensus"],
    "questions_per_session": 10
  }'

```text
**Respuesta**:

```json
{
  "session_id": "uuid-...",
  "message": "Training session started",
  "domain": "rust",
  "topics": ["ownership", "lifetimes", "async", "consensus"]
}

```text
### Paso 2: Bot Pregunta a Devin

```bash
curl [http://localhost:8080/api/v1/training/question](http://localhost:8080/api/v1/training/question)

```text
**Respuesta**:

```json
{
  "question_id": "uuid-...",
  "topic": "ownership",
  "question": "¿Cómo implementaría un struct con ownership en Rust para manejar un recurso externo?",
  "context": "Domain: rust, Depth: 3",
  "difficulty": 2,
  "code_template": "struct ResourceHandler {\n    resource: ...\n}"
}

```text
### Paso 3: Devin Responde

```bash
curl -X POST [http://localhost:8080/api/v1/training/response](http://localhost:8080/api/v1/training/response) \
  -H "Content-Type: application/json" \
  -d '{
    "question_id": "uuid-...",
    "answer": "En Rust, ownership se maneja con Move semantics...",
    "code": "struct ResourceHandler {\n    resource: Resource,\n}\n\nimpl ResourceHandler {\n    fn new(resource: Resource) -> Self {\n        Self { resource }\n    }\n}",
    "explanation": "Ownership asegura que solo un dueño tiene acceso al recurso...",
    "concepts_covered": ["ownership", "struct", "move"],
    "confidence": 0.9
  }'

```text
**Respuesta**:

```json
{
  "message": "Response processed and learned",
  "question_id": "uuid-...",
  "confidence": 0.9
}

```text
### Paso 4: Repetir hasta Completar Sesión

El bot rotará topics automáticamente. Cuando se complete la sesión, el endpoint `/question` retornará:

```json
{
  "message": "Training session completed",
  "status": "completed"
}

```text
### Paso 5: Generar Código desde Conocimiento Entrenado

```bash
curl -X POST [http://localhost:8080/api/v1/training/generate-code](http://localhost:8080/api/v1/training/generate-code) \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "Implementar un struct con ownership para manejar un recurso externo"
  }'

```text
**Respuesta**:

```json
{
  "code": "// Generated from trained knowledge\n// Prompt: Implementar un struct con ownership para manejar un recurso externo\n\n// Concept: ownership\nstruct ResourceHandler {\n    resource: Resource,\n}\n\nimpl ResourceHandler {\n    fn new(resource: Resource) -> Self {\n        Self { resource }\n    }\n}\n",
  "source": "trained_knowledge",
  "prompt": "Implementar un struct con ownership para manejar un recurso externo"
}

```text
### Paso 6: Ver Estadísticas

```bash
curl [http://localhost:8080/api/v1/training/stats](http://localhost:8080/api/v1/training/stats)

```text
**Respuesta**:

```json
{
  "total_concepts_learned": 15,
  "total_code_patterns": 12,
  "session_progress": 0.8,
  "knowledge_coverage": 0.75
}

```text
---

## 🎨 DOMINIOS SOPORTADOS

### Rust (Default)

- ownership, lifetimes, async, unsafe, trait, struct
- Templates básicos-intermedios-avanzados-expertos

### Blockchain

- merkle, consensus, p2p, block, transaction
- Templates específicos para blockchain

### General

- architecture, performance, security
- Templates aplicables a cualquier dominio

---

## 🔧 CONFIGURACIÓN

### Depth Levels

- **1**: Básico (fundamentos)
- **2**: Intermedio (uso práctico)
- **3**: Avanzado (optimización, patrones)
- **4**: Experto (unsafe, concurrencia masiva)

### TrainingBotConfig

```rust
pub struct TrainingBotConfig {
    pub domain: String,              // "rust", "blockchain", etc.
    pub depth_level: u8,            // 1-4
    pub questions_per_session: usize, // Número de preguntas
    pub auto_write_code: bool,       // Bot escribe código automáticamente
    pub self_validate: bool,        // Bot valida su propio código
    pub knowledge_base_path: String, // Ruta del knowledge base
}

```text
---

## 🚀 EJEMPLO COMPLETO

```bash
# 1. Iniciar sesión

SESSION_ID=$(curl -s -X POST [http://localhost:8080/api/v1/training/start-session](http://localhost:8080/api/v1/training/start-session) \
  -H "Content-Type: application/json" \
  -d '{"domain": "blockchain", "depth_level": 4, "topics": ["consensus", "p2p"], "questions_per_session": 5}' \
  | jq -r '.session_id')

# 2. Loop de entrenamiento

for i in {1..5}; do
  # Bot pregunta
  QUESTION=$(curl -s [http://localhost:8080/api/v1/training/question](http://localhost:8080/api/v1/training/question))
  echo "Question: $(echo $QUESTION | jq -r '.question')"

  # Devin responde (simulado aquí, en realidad Devin responde)
  RESPONSE='{
    "question_id": "'$(echo $QUESTION | jq -r '.question_id')'",
    "answer": "Proof-of-Impact valida bloques basado en impacto real medido...",
    "code": "trait Consensus { fn validate_block(block: &Block) -> bool; }",
    "explanation": "PoI difiere de PoW/PoS al usar impacto medido como recurso",
    "concepts_covered": ["consensus", "block", "impact"],
    "confidence": 0.95
  }'

  # Bot aprende
  curl -s -X POST [http://localhost:8080/api/v1/training/response](http://localhost:8080/api/v1/training/response) \
    -H "Content-Type: application/json" \
    -d "$RESPONSE"

  echo "Response processed"
done

# 3. Generar código desde conocimiento entrenado

curl -X POST [http://localhost:8080/api/v1/training/generate-code](http://localhost:8080/api/v1/training/generate-code) \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Implementar Proof-of-Impact consensus"}'

# 4. Ver estadísticas

curl [http://localhost:8080/api/v1/training/stats](http://localhost:8080/api/v1/training/stats)

```text
---

## 📊 KNOWLEDGE GRAPH

El Knowledge Graph almacena:

- **Nodos**: Conceptos con código y explicación
- **Edges**: Relaciones entre conceptos
- **Confidence**: Score de confianza (0.0-1.0)
- **Usage Count**: Veces que el concepto fue usado
- **Last Used**: Timestamp de último uso

### Persistencia

- Guardado en `./data/training_knowledge/{domain}/knowledge_graph.json`
- Cargado automáticamente al iniciar
- Actualizado después de cada respuesta

---

## 🎯 USO DESDE IDE

### Desde Bot / AntiGravity / Kiro / VS Code

```typescript
// Ejemplo en TypeScript
async function trainBot() {
  // Iniciar sesión
  const session = await fetch('[http://localhost:8080/api/v1/training/start-session',](http://localhost:8080/api/v1/training/start-session',) {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      domain: 'rust',
      depth_level: 3,
      topics: ['ownership', 'async'],
      questions_per_session: 5,
    }),
  }).then((r) => r.json());

  // Loop de entrenamiento
  for (let i = 0; i < 5; i++) {
    // Bot pregunta
    const question = await fetch('[http://localhost:8080/api/v1/training/question'](http://localhost:8080/api/v1/training/question')).then((r) =>
      r.json()
    );

    console.log('Question:', question.question);

    // Devin responde (aquí Devin es yo, el agente)
    const response = await devinAnswer(question);

    // Bot aprende
    await fetch('[http://localhost:8080/api/v1/training/response',](http://localhost:8080/api/v1/training/response',) {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(response),
    });
  }

  // Generar código
  const code = await fetch('[http://localhost:8080/api/v1/training/generate-code',](http://localhost:8080/api/v1/training/generate-code',) {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: 'Implementar ownership en Rust' }),
  }).then((r) => r.json());

  console.log('Generated code:', code.code);
}

```text
---

## 🔮 FUTURO

### Próximas Features

- [ ] Auto-generar preguntas basadas en código existente
- [ ] Cross-domain learning (Rust → Blockchain)
- [ ] Feedback loop bidireccional (Devin corrige al bot, bot sugiere a Devin)
- [ ] Knowledge graph visualization
- [ ] Exportar knowledge graph a formato estándar
- [ ] Integración con CodeGenerator Offline (usar conocimiento entrenado)

---

## 📝 NOTAS

- **No requiere LLM** - Todo es aprendizaje explícito
- **Devin configura** - Devin decide qué preguntas hacer
- **Devin responde** - Devin responde con su conocimiento
- **Bot aprende** - Bot guarda y usa el conocimiento
- **Vos observás** - Vos solo ves el proceso

---

**FIN DE GUÍA**
````
