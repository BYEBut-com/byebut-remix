# Analogía: Goma Cuántica Retardada ↔ Duo Engine

> Estado: **vigente 2026-12-14**
> Fuente: sesión de usuario + `docs/DUO_BORN_ANALOGY.md`

## El experimento original (Delayed Choice Quantum Eraser)

### Setup físico

```
                    ┌─────────────────┐
                    │  Fuente de pares │
                    │  entrelazados   │
                    └────────┬────────┘
                             │
                    ┌────────┴────────┐
                    │                 │
              ┌─────▼─────┐     ┌─────▼─────┐
              │  Partícula │     │  Gemelo   │
              │  Señal     │     │  (Idler)  │
              └─────┬─────┘     └─────┬─────┘
                    │                 │
              ┌─────▼─────┐     ┌─────▼─────┐
              │  Pantalla │     │  Registro │
              │  (franjas)│     │  tardío   │
              └───────────┘     └───────────┘
```

### Lo que ocurre

1. **Partículas entrelazadas** se separan en dos "gemelos"
2. **Decisión retardada**: qué medir del gemelo se decide DESPUÉS de que la señal ya pasó por la pantalla
3. **Interferencia condicional**:
   - Si el gemelo **conserva** la información → no hay franjas
   - Si el gemelo **pierde** la información → aparecen franjas nítidas
4. **Borrado cuántico**: borrar la información después hace reaparecer la interferencia

### La sutileza clave

- Las franjas **solo aparecen** cuando combinás:
  - Datos de la pantalla (dónde cayó la partícula)
  - Registros del gemelo (qué se midió)
- Los registros del gemelo solo llegan por **medios comunes** (velocidad de la luz o menos)
- **No permite mensajes al pasado** — la causalidad se mantiene

### Interpretación (Bohr)

> "La función de onda no es una entidad física real, sino una herramienta matemática para calcular probabilidades. La interferencia no es una propiedad de la partícula individual, sino del ensemble completo."

---

## Analogía con ByeBut Duo Engine

### Mapeo conceptual

| Concepto cuántico | Equivalente ByeBut |
|-------------------|-------------------|
| Partículas entrelazadas | Proposer + Verifiers |
| Decisión retardada | Veredictos que llegan después |
| Interferencia | Convergencia de propuestas |
| Borrado cuántico | Feedback que ajusta la propuesta |
| Información del gemelo | Métricas de verificación |
| Pantalla | Estado del workspace/repo |
| Registros del gemelo | Logs de verificación |

### Flujo en Duo Engine

```
┌─────────────────┐     ┌─────────────────┐
│   Proposer      │     │   Verifiers     │
│   (Señal)       │     │   (Gemelos)     │
└────────┬────────┘     └────────┬────────┘
         │                       │
         ▼                       ▼
┌─────────────────┐     ┌─────────────────┐
│  Propuesta A    │     │  Veredictos     │
│  (código/docs)  │     │  (approve/reject│
└────────┬────────┘     └────────┬────────┘
         │                       │
         └───────────┬───────────┘
                     ▼
            ┌─────────────────┐
            │  Convergencia   │
            │  (Interferencia)│
            └─────────────────┘
                     │
                     ▼
            ┌─────────────────┐
            │  Estado final   │
            │  (Workspace)    │
            └─────────────────┘
```

### La "interferencia" en Duo Engine

- **Sin interferencia** (veredictos negativos): la propuesta no converge, se descarta
- **Interferencia constructiva** (veredictos positivos): la propuesta converge, se acepta
- **Interferencia destructiva** (veredictos contradictorios): la propuesta se ajusta y reintenta

### La "decisión retardada" en Duo Engine

- El proposer genera una propuesta
- Los verifiers evalúan **después** (no en tiempo real)
- El resultado determina si la propuesta "interfiere" (converge) o no

### El "borrado cuántico" en Duo Engine

- Cuando un verifier rechaza, el proposer recibe feedback
- El proposer "borra" la propuesta fallida y genera una nueva
- La nueva propuesta puede "interferir" (converger) donde la anterior no pudo

---

## Implicaciones para ByeBut

### 1. El predictor puede aprender de esto

El predictor (:8087) puede usar estas analogías para:
- Predecir qué configuraciones de Duo Engine convergen mejor
- Optimizar el balance proposer/verifiers
- Detectar cuándo una propuesta "interferirá" (convergerá)

### 2. El oráculo puede documentar decisiones

El oráculo (OracleScribeAgent) puede usar estas analogías para:
- Documentar por qué ciertas propuestas convergen y otras no
- Explicar el "por qué" de las decisiones del swarm
- Generar actas de decisiones basadas en patrones de interferencia

### 3. El swarm puede auto-optimizarse

El swarm puede usar estas analogías para:
- Detectar patrones de convergencia/divergencia
- Ajustar parámetros automáticamente
- Aprender qué configuraciones producen "interferencia constructiva"

---

## Conexión con la Regla de Born

La regla de Born (|ψ|²) es la base matemática de todo esto:

- **ψ** = amplitud de probabilidad (propuesta en Duo Engine)
- **|ψ|²** = probabilidad de convergencia (veredicto final)
- **Interferencia** = suma de amplitudes antes de cuadrar

En Duo Engine:
- Proposer genera amplitud ψ (propuesta)
- Verifiers "miden" el gemelo (verifican)
- La "interferencia" es la suma de veredictos antes de la decisión final
- La "regla de Born" es la probabilidad de que la propuesta converja

---

## Referencias

- Experimento original: Kim et al. (2000), "A delayed choice quantum eraser"
- Interpretación de Bohr: "The quantum postulate and the recent development of atomic theory"
- Regla de Born: Max Born (1926), "Zur Quantenmechanik der Stoßvorgänge"
- Duo Engine: `docs/DUO_BORN_ANALOGY.md`, `rust-sim-engine/src/duo.rs`
