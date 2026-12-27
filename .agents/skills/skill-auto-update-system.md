# Sistema de Auto-Actualización de Skills

> **Creado:** 2026-12-27 · **Última verificación:** 2026-12-27 · **Estado:** Propuesta

## Problema

Las skills del repo (ej: `byebut-excellence`) tienen fecha de última verificación estática (`last_verified: 2026-11-18`) y no se actualizan automáticamente cuando:
- El Swarm cambia sus endpoints (`/api/v1/subagents/*`)
- Los agentes cambian sus capacidades (AgentRegistry en autonomous sidecar)
- Las experiencias de lo que funciona cambian (learning metrics)
- Los objetivos del Swarm cambian ( nuevos agentes, deprecaciones)

Esto causa:
- Skills desactualizadas que rutean a endpoints inexistentes
- Skills que llaman agentes que fueron renombrados o removidos
- Skills que usan patrones de ejecución obsoletos
- Pérdida de sincronización entre skills y estado real del Swarm

## Solución Propuesta

### 1. Sistema de Versionado de Skills

Cada skill debe tener metadata estructurada:

```yaml
---
name: byebut-excellence
version: 2.1.0
created: 2026-11-18
last_verified: 2026-11-18
last_sync: 2026-12-27
sync_source: autonomous-sidecar
sync_status: stale
---
```

**Campos:**
- `version`: semántico (major.minor.patch)
- `created`: fecha de creación de la skill
- `last_verified`: última verificación manual por humano
- `last_sync`: última sincronización automática con el Swarm
- `sync_source`: fuente de verdad para sincronización (autonomous-sidecar, compass, escuadra, etc.)
- `sync_status`: `current` | `stale` | `deprecated` | `orphan`

### 2. Proceso de Skill Sync

#### 2.1. Verificación de Estado

Script `scripts/skills/sync-check.mjs`:

```javascript
// Verifica si las skills están desactualizadas contra el Swarm
// 1. Lee metadata de cada skill (.agents/skills/*/SKILL.md)
// 2. Consulta estado actual del Swarm:
//    - GET /api/v1/subagents/agents (lista de agentes disponibles)
//    - GET /api/v1/subagents/capabilities (capacidades de cada agente)
//    - GET /api/v1/subagents/learning/metrics (métricas de aprendizaje)
// 3. Compara:
//    - Agentes listados en skill vs agentes disponibles en Swarm
//    - Endpoints en skill vs endpoints reales
//    - Patrones de ejecución vs learning metrics
// 4. Genera reporte de discrepancias
```

#### 2.2. Auto-Actualización de Skills

Script `scripts/skills/sync-update.mjs`:

```javascript
// Actualiza skills basándose en el estado actual del Swarm
// 1. Lee metadata de skill
// 2. Consulta estado actual del Swarm
// 3. Detecta cambios:
//    - Agentes nuevos agregados al Swarm
//    - Agentes removidos del Swarm
//    - Agentes renombrados en el Swarm
//    - Endpoints cambiados
//    - Nuevas capacidades
// 4. Actualiza SKILL.md:
//    - Agrega nuevos agentes a la tabla de routing
//    - Remueve agentes obsoletos
//    - Actualiza endpoints
//    - Actualiza ejemplos de uso
// 5. Actualiza SOURCE.md:
//    - Incrementa version
//    - Actualiza last_sync
//    - Actualiza last_verified_against
// 6. Commitea cambios (con aprobación del humano)
```

### 3. Integración con Autonomous Sidecar

#### 3.1. Endpoint de Skill Sync

Agregar en `rust-autonomous-sidecar/src/api/mod.rs`:

```rust
// GET /api/v1/skills/sync-status
// Devuelve estado actual del Swarm para sincronización de skills
{
  "agents": [
    { "name": "DIANA", "version": "2.0.0", "capabilities": ["code_quality", "debt_tracking"] },
    { "name": "SPARK", "version": "1.5.0", "capabilities": ["architecture_analysis"] },
    // ...
  ],
  "endpoints": [
    { "path": "/api/v1/subagents/diana/scan", "method": "POST", "agent": "DIANA" },
    // ...
  ],
  "learning_metrics": {
    "agent_performance": { "DIANA": 0.92, "SPARK": 0.88 },
    "task_type_performance": { "code_review": 0.95, "architecture": 0.85 }
  }
}
```

#### 3.2. Endpoint de Skill Suggestion

```rust
// POST /api/v1/skills/suggest-update
// Recibe metadata de skill y sugiere actualizaciones
// Body: { skill_name, current_version, agent_list, endpoint_list }
// Response: {
//   "changes_required": [
//     { "type": "agent_added", "agent": "NewAgent", "suggested_action": "add to routing table" },
//     { "type": "agent_removed", "agent": "OldAgent", "suggested_action": "remove from routing table" },
//     { "type": "endpoint_changed", "old": "/old/path", "new": "/new/path", "suggested_action": "update endpoint" }
//   ],
//   "new_version": "2.2.0"
// }
```

### 4. Workflow de Auto-Actualización

#### 4.1. Manual (por ahora)

```bash
# Verificar estado de skills
npm run skills:sync-check

# Actualizar skills (requiere aprobación)
npm run skills:sync-update
```

#### 4.2. Automático (futuro)

```bash
# Correr automáticamente en cron (diario/semanal)
# O integrar en el swarm-digest loop
npm run skills:sync-auto
```

### 5. Integration con Compass/Escuadra

Agregar checks en Compass:

```javascript
// Compass check: skills outdated
{
  "name": "skills_sync",
  "severity": "warn",
  "check": async () => {
    const staleSkills = await checkSkillsSync();
    if (staleSkills.length > 0) {
      return {
        status: "warn",
        message: `${staleSkills.length} skills desactualizadas: ${staleSkills.join(", ")}`,
        action: "npm run skills:sync-update"
      };
    }
    return { status: "pass" };
  }
}
```

### 6. Implementación Paso a Paso

#### Paso 1: Estructura de Metadata

Actualizar todas las skills para tener metadata estructurada:

```yaml
---
name: byebut-excellence
version: 2.1.0
created: 2026-11-18
last_verified: 2026-11-18
last_sync: null
sync_source: autonomous-sidecar
sync_status: stale
---
```

#### Paso 2: Script de Sync Check

Crear `scripts/skills/sync-check.mjs`:

```javascript
import fs from 'fs';
import path from 'path';

const SKILLS_DIR = path.join(process.cwd(), '.agents', 'skills');

async function checkSkillsSync() {
  const skills = fs.readdirSync(SKILLS_DIR);
  const results = [];

  for (const skillName of skills) {
    const skillPath = path.join(SKILLS_DIR, skillName, 'SKILL.md');
    if (!fs.existsSync(skillPath)) continue;

    const content = fs.readFileSync(skillPath, 'utf-8');
    const metadata = parseSkillMetadata(content);

    // Consultar estado del Swarm
    const swarmState = await fetchSwarmState();

    // Comparar
    const discrepancies = compareSkillVsSwarm(metadata, swarmState);

    results.push({
      skill: skillName,
      metadata,
      discrepancies,
      status: discrepancies.length > 0 ? 'stale' : 'current'
    });
  }

  return results;
}

async function fetchSwarmState() {
  try {
    const agentsRes = await fetch('http://127.0.0.1:8084/api/v1/subagents/agents');
    const agents = await agentsRes.json();

    const capsRes = await fetch('http://127.0.0.1:8084/api/v1/subagents/capabilities');
    const capabilities = await capsRes.json();

    return { agents, capabilities };
  } catch {
    return { agents: [], capabilities: {} };
  }
}

function compareSkillVsSwarm(metadata, swarmState) {
  const discrepancies = [];

  // Comparar agentes
  const skillAgents = extractAgentsFromSkill(metadata.content);
  const swarmAgents = swarmState.agents.map(a => a.name);

  const addedAgents = swarmAgents.filter(a => !skillAgents.includes(a));
  const removedAgents = skillAgents.filter(a => !swarmAgents.includes(a));

  if (addedAgents.length > 0) {
    discrepancies.push({ type: 'agent_added', agents: addedAgents });
  }
  if (removedAgents.length > 0) {
    discrepancies.push({ type: 'agent_removed', agents: removedAgents });
  }

  return discrepancies;
}

// ... (resto del script)
```

#### Paso 3: Script de Sync Update

Crear `scripts/skills/sync-update.mjs`:

```javascript
// Similar a sync-check, pero actualiza SKILL.md
// Requiere aprobación del humano antes de commitear
```

#### Paso 4: Agregar a package.json

```json
{
  "scripts": {
    "skills:sync-check": "node scripts/skills/sync-check.mjs",
    "skills:sync-update": "node scripts/skills/sync-update.mjs",
    "skills:sync-auto": "node scripts/skills/sync-auto.mjs"
  }
}
```

#### Paso 5: Integrar en Session Check

Agregar a `scripts/setup/session-check.mjs`:

```javascript
// Verificar skills desactualizadas
const skillsSync = await checkSkillsSync();
if (skillsSync.stale.length > 0) {
  console.warn(`⚠ ${skillsSync.stale.length} skills desactualizadas: ${skillsSync.stale.join(", ")}`);
  console.log("  → Correr npm run skills:sync-update para actualizar");
}
```

### 7. Métricas de Éxito

- **Skills desactualizadas**: debe ser 0 en producción
- **Tiempo de sync**: <10s para verificar todas las skills
- **Falsos positivos**: sync no debe sugerir cambios cuando no hay diferencias reales
- **Coverage**: todas las skills deben tener metadata estructurada
- **Automatización**: sync auto debe correr sin intervención humana (cron/swarm-digest)

### 8. Pendiente

- [ ] 🔧 Implementar metadata estructurada en todas las skills
- [ ] 🔧 Crear script `scripts/skills/sync-check.mjs`
- [ ] 🔧 Crear script `scripts/skills/sync-update.mjs`
- [ ] 🔧 Agregar endpoint `/api/v1/skills/sync-status` en autonomous sidecar
- [ ] 🔧 Agregar endpoint `/api/v1/skills/suggest-update` en autonomous sidecar
- [ ] 🔧 Integrar check en Compass
- [ ] 🔧 Integrar en session-check.mjs
- [ ] 🔧 Agregar scripts a package.json
- [ ] 🔧 Documentar en AGENTS.md
