# Analogía Duo Engine ↔ Regla de Born

## Resumen ejecutivo

El Duo Engine implementa un patrón de "interferencia constructiva" que es análogo a la regla de Born (|ψ|²) de la mecánica cuántica. En ambos casos, múltiples "caminos" (amplitudes/proposals) se combinan antes de cuadrar/veredictar, y el resultado final emerge de esa combinación, no de un camino individual.

**Diferencia fundamental**: esta es una analogía funcional en software, no una implementación de física cuántica. El Duo Engine usa determinismo computacional, no superposición de estados físicos.

## La regla de Born (física)

- **Amplitud ψ**: función de onda compleja que describe el estado cuántico
- **Probabilidad = |ψ|²**: cuadrado de la amplitud (magnitud al cuadrado)
- **Interferencia**: cuando dos amplitudes se suman antes de cuadrar:
  - Mismo signo → refuerzo → franja brillante (alta probabilidad)
  - Signo opuesto → cancelación → franja oscura (probabilidad cero)
- **Resultado**: el patrón de interferencia emerge de la combinación de amplitudes, no de un camino individual

## El Duo Engine (software)

- **Proposer**: genera una propuesta (análogo a una amplitud)
- **Verifiers**: auditan la propuesta (análogo a múltiples caminos/ramas)
- **Rondas**: feedback loop donde el proposer ajusta (análogo a superposición de caminos)
- **Convergencia**: cuando todos los verifiers aprueban (análogo a cuadrado final con alta probabilidad)
- **Resultado**: el veredicto final emerge de la interacción proposer↔verifiers, no de una sola ejecución

## Parámetros simulables (leyes del "mundo" duo)

| Parámetro | Análogo cuántico | Efecto en convergencia |
|-----------|-----------------|------------------------|
| `proposer_quality` | Magnitud de amplitud | Alta calidad → más convergencia rápida |
| `verifier_strictness` | Interferencia destructiva | Alta strictness → más objections, menos convergencia |
| `max_rounds` | Horizonte temporal | Más rondas → más oportunidad de convergencia |
| `n_verifiers` | Número de caminos | Más verifiers → mayor "interferencia" (positiva o negativa) |
| `proposer_latency` | Fase/velocidad de onda | Alta latencia → convergence más lenta |

## Métricas de "interferencia computacional"

El sistema puede medir:
- **Tasa de convergencia**: qué configuración converge más rápido
- **Costo de convergencia**: wall_ticks + veredictos totales
- **Calidad del resultado**: distribución de veredictos (approve/revise/reject)
- **"Interferencia negativa"**: cuando verifiers conflictivos bloquean convergencia

## Limitaciones de la analogía

| Aspecto | Física cuántica | Duo Engine |
|---------|----------------|------------|
| Superposición real | Sí (estado físico) | No (ejecución secuencial) |
| Determinismo | Probabilístico fundamental | Determinista computacional |
| Interferencia física | Ondas en espacio-tiempo | Feedback entre agentes |
| Medición | Colapso de función de onda | Veredicto determinista |
| Universos paralelos | Interpretación de muchos mundos | Forks de estado en sim |

## Experimento de validación

**Objetivo**: que el predictor aprenda qué configuración del Duo Engine maximiza convergencia vs costo.

**Variables**: 8 variantes (baseline, fast_1round, strict_verifiers, lenient_verifiers, high_quality, low_quality, many_verifiers, slow_latencies)

**Métricas de aprendizaje para el oráculo**:
- `duo_converged`: 0/1 (convergió o no)
- `duo_rounds`: rondas efectivas
- `duo_wall_ticks`: tiempo virtual total
- `duo_verdict_approve_rate`: proporción de approve en veredictos

**Outcome real**: cuando el usuario ejecuta un dúo real en producción, reporta qué configuración se usó y si convergió → el ensemble calibra pesos.

## Conclusión

El Duo Engine es una **metáfora funcional** de la regla de Born: múltiples caminos que se combinan antes de producir un resultado. No es una implementación de mecánica cuántica, pero permite explorar optimización de configuración de software mediante el mismo patrón conceptual.

---

Fecha: 2026-12-14
Contexto: Conversación sobre Ciencia para Dormir (Max Born, regla de Born, experimento de Tonomura)
Autoría: Usuario uruguayo, analogía propuesta con Duo Engine
