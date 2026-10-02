# Diagrama de Flujo - Arquitectura de 5 Capas

**Fecha:** 2026-09-30  
**Formato:** Mermaid (renderizable en GitHub, VS Code, etc.)

---

## Diagrama Completo del Flujo Integrado

```mermaid
graph TB
    subgraph "CAPA 1 - EL CEREBRO State-Driven Loop"
        A[StateSnapshot<br/>CPU, Memory, Network] --> B[StateGapDetector]
        B --> C{Gap Detectado?}
        C -->|Sí| D[get_next_action]
        C -->|No| E[Comportamiento Base<br/>Polling normal]
        D --> F[Action Contextual<br/>Retry heartbeat<br/>Investigate anomaly<br/>Fetch missing info]
        E --> F
    end
    
    subgraph "CAPA 2 - EL ALMACÉN Memoria con Contexto"
        F --> G[execute_action]
        G --> H[RuntimeMemory]
        H --> I[AgentExperience<br/>+ contexto]
        H --> J[SuccessfulPattern<br/>+ aprendidos]
        H --> K[FailedAttempt<br/>+ recurrencia]
        I --> L[persist_memory]
        J --> L
        K --> L
    end
    
    subgraph "CAPA 3 - EL EVALUADOR Post-Ejecución"
        G --> M[evaluate_execution]
        M --> N{¿Sirvió?}
        N -->|Sí| O[Score alto<br/>Test pasó<br/>Error resuelto]
        N -->|No| P[Score bajo<br/>Test falló<br/>Error persiste]
        O --> Q[should_mutate = true]
        P --> R[should_mutate = false]
    end
    
    subgraph "CAPA 4 - EL MUTADOR Solo lo Validado Entra"
        Q --> S[execute_with_mutation]
        R --> T[reintentar<br/>max 3]
        S --> U{¿Mutó?}
        U -->|Sí| V[Actualizar memoria<br/>Aplicar cambio]
        U -->|No| W[rollback<br/>Descartar]
        T --> S
        V --> X[AddMemory<br/>Action succeeded]
        W --> Y[AddMemory<br/>Action rejected]
    end
    
    subgraph "CAPA 5 - EL SCRAPING Paralelo"
        Z[ScrappingEngine<br/>Paralelo async] --> AA[ScrapedData]
        AA --> AB[ThreatPattern<br/>Detección]
        AB --> AC[KnowledgeIngester]
        AC --> H
    end
    
    style A fill:#e1f5ff
    style B fill:#e1f5ff
    style C fill:#e1f5ff
    style D fill:#e1f5ff
    style E fill:#e1f5ff
    style F fill:#e1f5ff
    style H fill:#fff4e1
    style I fill:#fff4e1
    style J fill:#fff4e1
    style K fill:#fff4e1
    style L fill:#fff4e1
    style M fill:#e8f5e9
    style N fill:#e8f5e9
    style O fill:#e8f5e9
    style P fill:#e8f5e9
    style Q fill:#e8f5e9
    style R fill:#e8f5e9
    style S fill:#fce4ec
    style T fill:#fce4ec
    style U fill:#fce4ec
    style V fill:#fce4ec
    style W fill:#fce4ec
    style X fill:#fce4ec
    style Y fill:#fce4ec
    style Z fill:#f3e5f5
    style AA fill:#f3e5f5
    style AB fill:#f3e5f5
    style AC fill:#f3e5f5
```

---

## Flujo Detallado por Capa

### Capa 1: Detección de Gaps

```mermaid
sequenceDiagram
    participant System as Sistema
    participant Detector as StateGapDetector
    participant Loop as Main Loop
    
    System->>Detector: update_state(snapshot)
    Detector->>Detector: _detect_state_changes()
    Detector->>Detector: _add_gap() si hay anomaly
    Detector->>Loop: get_next_action()
    Loop->>Detector: ¿Hay gaps críticos?
    Detector-->>Loop: Action específica
    Loop->>System: Ejecutar acción
```

### Capa 2: Memoria con Contexto

```mermaid
sequenceDiagram
    participant Action as execute_action
    participant Memory as RuntimeMemory
    participant Disk as Persistencia
    
    Action->>Memory: record_decision(decision)
    Memory->>Memory: parse_outcome()
    Memory->>Memory: extract_lessons()
    Memory->>Memory: update_patterns()
    Memory->>Disk: persist_memory()
    Disk-->>Memory: Guardado
    Memory->>Memory: trim() si necesario
```

### Capa 3: Evaluación Post-Ejecución

```mermaid
sequenceDiagram
    participant Exec as execute_action
    participant Eval as evaluate_execution
    participant Criteria as EvaluationCriteria
    
    Exec->>Eval: execution_result
    Eval->>Eval: _evaluate_performance()
    Eval->>Eval: _calculate_overall_score()
    Eval->>Criteria: Comparar con threshold
    Criteria-->>Eval: should_mutate
    Eval->>Eval: _generate_reasoning()
    Eval-->>Exec: PostExecutionEvaluation
```

### Capa 4: Mutación con Reintentos

```mermaid
sequenceDiagram
    participant Mutator as execute_with_mutation
    participant Eval as evaluate_execution
    participant Code as Código
    
    loop Max 3 reintentos
        Mutator->>Eval: execute_with_evaluation()
        Eval-->>Mutator: (result, evaluation)
        alt should_mutate = true
            Mutator->>Code: Aplicar mutación
            Code-->>Mutator: Success
            Mutator->>Mutator: break
        else should_mutate = false
            Mutator->>Mutator: Reintentar
        end
    end
    
    alt Success
        Mutator->>Mutator: AddMemory succeeded
    else Max reintentos
        Mutator->>Mutator: rollback_mutation()
        Mutator->>Mutator: AddMemory discarded
    end
```

### Capa 5: Scraping Paralelo

```mermaid
sequenceDiagram
    participant Scraping as ScrappingEngine
    participant Sources as Fuentes Externas
    participant Ingester as KnowledgeIngester
    participant Memory as RuntimeMemory
    
    par Scraping en paralelo
        Scraping->>Sources: Fetch datos
        Sources-->>Scraping: ScrapedData
        Scraping->>Scraping: Detect ThreatPattern
        Scraping->>Ingester: Process data
        Ingester->>Memory: Ingest knowledge
    end
```

---

## Interconexión de Componentes

```mermaid
graph LR
    subgraph Python[Device Agent Python]
        A[state_gap_detector.py]
        B[main.py Loop]
    end
    
    subgraph Rust[Rust Sidecar]
        C[runtime_memory.rs]
        D[agent_runtime.rs]
        E[scrapping_engine.rs]
    end
    
    subgraph Storage[Persistencia]
        F[agent_state.json]
        G[runtime_memory.json]
    end
    
    B --> A
    A --> B
    B --> D
    D --> C
    D --> C
    E --> C
    A --> F
    C --> G
```

---

## Timeline de Ejecución

```mermaid
gantt
    title Timeline de Ejecución de 5 Capas
    dateFormat  YYYY-MM-DD
    section Capa 1
    Detector de gaps           :done, cap1a, 2026-09-30, 1d
    Loop state-driven          :done, cap1b, 2026-09-30, 1d
    Hipótesis avanzado         :cap1c, after cap1b, 14d
    Planificación dinámica     :cap1d, after cap1c, 14d
    Alertas proactivas         :cap1e, after cap1d, 7d
    
    section Capa 2
    Memoria persistente        :done, cap2a, 2026-09-01, 30d
    Indexación y búsqueda      :cap2b, after cap1a, 7d
    Consolidación              :cap2c, after cap2b, 14d
    Retrievability             :cap2d, after cap2c, 7d
    
    section Capa 3
    Evaluador post-ejecución   :done, cap3a, 2026-09-30, 1d
    Sistema de tests reales    :cap3b, after cap2b, 14d
    Validación efectividad     :cap3c, after cap3b, 7d
    Métricas avanzadas         :cap3d, after cap3c, 14d
    
    section Capa 4
    Mutador con reintentos     :done, cap4a, 2026-09-30, 1d
    Mutación real de código    :cap4b, after cap3b, 14d
    Staging y canary          :cap4c, after cap4b, 7d
    Versioning y auditing     :cap4d, after cap4c, 7d
    
    section Capa 5
    Motor de scrapping         :done, cap5a, 2026-09-01, 30d
    Fuentes configurables     :cap5b, after cap1a, 7d
    Procesamiento             :cap5c, after cap5b, 14d
    Quality control           :cap5d, after cap5c, 7d
```

---

## Métricas en Tiempo Real

```mermaid
graph TB
    subgraph Métricas de Capa 1
        M1[Gaps detectados/hora]
        M2[Acción accuracy]
        M3[Latencia de detección]
    end
    
    subgraph Métricas de Capa 2
        M4[Memory size]
        M5[Recall rate]
        M6[Learning rate]
    end
    
    subgraph Métricas de Capa 3
        M7[Evaluation score]
        M8[Test pass rate]
        M9[Error resolution rate]
    end
    
    subgraph Métricas de Capa 4
        M10[Mutation success rate]
        M11[Retry rate]
        M12[Rollback rate]
    end
    
    subgraph Métricas de Capa 5
        M13[Data quality score]
        M14[Scraping throughput]
        M15[Threat detection rate]
    end
```

---

## Uso del Diagrama

Para visualizar estos diagramas:

1. **GitHub:** Los diagramas Mermaid se renderizan automáticamente en GitHub
2. **VS Code:** Instala la extensión "Mermaid Preview"
3. **Online:** Usa https://mermaid.live para renderizar
4. **CLI:** `npx @mermaid-js/mermaid-cli` para generar PNG/SVG

---

## Notas de Implementación

- **Colores por capa:**
  - Capa 1 (Cerebro): Azul (#e1f5ff)
  - Capa 2 (Almacén): Naranja (#fff4e1)
  - Capa 3 (Evaluador): Verde (#e8f5e9)
  - Capa 4 (Mutador): Rosa (#fce4ec)
  - Capa 5 (Scraping): Púrpura (#f3e5f5)

- **Flujo principal:** Capa 1 → Capa 2 → Capa 3 → Capa 4
- **Flujo paralelo:** Capa 5 corre independiente, alimenta Capa 2
- **Feedback loops:** Todas las capas alimentan de vuelta a Capa 2 (memoria)
