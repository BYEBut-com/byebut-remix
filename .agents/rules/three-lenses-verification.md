# Regla: Verificación de Tres Lentes (doctrina KeepHonest)

> Aplicable a TODOS los agentes (Devin, swarm :8084, missions, hooks). Si un agente
> declara trabajo "hecho", "wireado", "métrico" o "correcto" sin pasar por los tres
> lentes, el trabajo NO está cerrado.

## La pregunta única

> **¿Lo que el sistema dice de sí mismo sigue siendo verdad?**

Todo agente que toca wiring, métricas, docs, configs, endpoints o reportes verifica
con los tres lentes. No son opcionales ni secuenciales: se aplican juntos.

## Los tres lentes

| Lente         | Pregunta                                             | Ojos                | Ejemplo de fallo real (2026-12-02)                                           |
| ------------- | ---------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------- |
| **Wiring**    | ¿Está conectado?                                     | De mosca → de araña | `/api/api/v1/*` mounts muertos; autorouter → :8080 rutas inexistentes        |
| **Freshness** | ¿El valor es actual y viene de fuente declarada?     | De búho             | Precios/APY/accuracy que quedan viejos; constantes presentadas como medición |
| **Claims**    | ¿La afirmación es cierta contra disco/endpoint vivo? | De halcón           | Reporte env-vars stale; missions que "reportan" dominios inexistentes        |

## Reglas duras

1. **Fuente declarada + TTL + probe**: toda fuente time-varying o assertiva
   (precio, rate, accuracy, conteo, "X está wireado", "X es seguro") declara
   `source`, `ttl` y un probe verificable en `scripts/keep-honest/claims.json`.
2. **El agente no corrige opiniones, corrige hechos verificables.** Si no hay probe,
   el claim no existe — se declara `sin_medir` en vez de inventar.
3. **Éxito vacío = sospechoso**: un 200 con payload vacío o ceros estructurales
   puede delatar pipeline muerto; verificar que el dato sea real, no el status.
4. **Riesgos aceptados vencen**: todo "aceptado/documentado" lleva `ttl_days` y se
   re-evalúa solo cuando upstream cambia (ej: RUSTSEC cookie → probe `cargo tree`).
5. **Watcher se mira al espejo**: el registry de claims tiene self-check; si el
   verificador miente, otro probe lo detecta.
6. **Alcance del auto-fix**: el agente detecta y propone siempre; auto-corrige SOLO
   la whitelist de `scripts/keep-honest/` (hoy: `append_env_example`). Cableado de
   código, lógica de negocio, auth/pagos → humano o agente con review.
7. **Swarm como fuente**: las missions/agentes alimentan el registry — un hallazgo
   verificado por cualquier agente se registra como claim con probe, no como texto
   en un informe que nadie re-lee.

## Ejecución

```bash
npm run keep:honest          # evalúa claims.json → reports/keep-honest-latest.md
node scripts/keep-honest/keep-honest.mjs --fix   # aplica fixes whitelisted
```

Spec completa: `docs/KEEP_HONEST.md`. Registry: `scripts/keep-honest/claims.json`.

---

## Protocolo de mejora continua entre agentes (handoff)

> Los agentes se mejoran mutuamente: el que toca código hereda el contexto de
> mejoras pendientes del módulo y deja las suyas para el próximo.

### Antes de tocar un módulo/archivo

1. Leer `.agents/improvement-ledger.json` — entradas `open` que toquen el path.
2. Correr `npm run keep:honest` si el cambio toca wiring/métricas/docs.
3. Si una misión/agente reportó algo verificable sobre ese módulo, ya debería
   estar como claim en `scripts/keep-honest/claims.json` — verificarlo, no creerle.

### Después de trabajar

1. **Registrar mejoras detectadas** (no las que hiciste — las que viste y no te
   tocaban): append a `improvement_ledger` con `{module, finding, severity,
probe_or_evidence, suggested_owner}`.
2. **Cerrar las propias**: si resolviste una entrada `open`, marcarla `done`
   con referencia al fix.
3. **Prohibido**: dejar hallazgos solo en chat/informe — si no está en ledger o
   claims.json, el próximo agente no lo ve. El que detecta, registra; el que puede,
   cablea; el que no puede, lo deja con probe para que otro lo tome.

### Formato ledger

```json
{
  "id": "...",
  "module": "path/o/glob",
  "finding": "qué se puede mejorar",
  "severity": "critical|high|medium|low",
  "status": "open|done|wontfix",
  "evidence": "file:line o probe",
  "suggested_fix": "...",
  "found_by": "agente",
  "created": "YYYY-MM-DD"
}
```

### Conexión con KeepHonest

- `improvement-ledger` = mejoras de CÓDIGO (deuda, wiring, simplificación).
- `claims.json` = afirmaciones de VERDAD (métricas, docs, configs, riesgos).
- Un finding del ledger que sea afirmativo ("X debería ser Y") se promueve a claim
  con probe en cuanto sea verificable — así deja de ser opinión y pasa a ser hecho.
