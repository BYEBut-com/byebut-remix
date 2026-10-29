# WebFilterAgent Context-Aware DecisionExplanation Examples

## Context-Aware Decision Making

El WebFilterAgent ahora toma decisiones basadas en múltiples factores contextuales:

- **Estado de Sentiment/Burnout**: Obtiene el nivel de burnout del dispositivo desde el SentimentAgent
- **Hora del día**: Ajusta decisiones según horario escolar, mañana, tarde, noche, madrugada
- **Día de la semana**: Más permisivo en fines de semana para contenido moderado
- **Thresholds aprendidos**: Integra thresholds específicos del LearningAgent
- **Nivel de autonomía**: Respeta modos Shadow/Off (nunca bloquea) y Assisted (requiere aprobación)
- **Historial reciente**: Considera decisiones recientes del dispositivo

---

## Example 1: Social Media en Horario Escolar con Burnout Bajo - ALLOW

**Contexto:**

- URL: https://instagram.com/profile
- Categoría: social (riesgo base: 0.3)
- Hora: 8:00 AM (horario escolar matutino)
- Día: Día laboral
- Burnout: 25/100 (bajo)
- Autonomía: Full

**Summary:**
He evaluado el acceso a 'https://instagram.com/profile' (dominio: instagram.com) y lo he clasificado como 'social' con un índice de riesgo base de 30/100. Sin superar el umbral default de 70/100. Tras ajustes contextuales (horario escolar matutino, día laboral, considerando: burnout bajo (25/100)), el riesgo efectivo fue 20/100 vs umbral ajustado 60/100. Decisión final: permitido sin restricciones.

**Reasoning Steps:**

1. URL analizada: https://instagram.com/profile
2. Dominio extraído: instagram.com
3. Categoría identificada: social
4. Índice de riesgo base: 0.30 (30/100)
5. Contexto temporal: horario escolar matutino (día laboral)
6. Estado de burnout: 25/100
7. Umbral default base: 0.70 (70/100)
8. Riesgo ajustado por contexto: 0.20 (20/100)
9. Umbral ajustado por contexto: 0.60 (60/100)
10. Comparación final: riesgo 20/100 vs umbral 60/100
11. Decisión tomada: ALLOW (permitido sin restricciones)
12. Nivel de autonomía: Full (autónomo)

**Por qué se suavizó:** El burnout está bajo y es horario escolar, lo que indica un contexto productivo donde el acceso moderado a redes sociales es aceptable.

---

## Example 2: Mismo Site de Noche con Burnout Alto - ALLOW_WITH_LIMITS

**Contexto:**

- URL: https://instagram.com/profile (misma URL)
- Categoría: social (riesgo base: 0.3)
- Hora: 11:00 PM (noche)
- Día: Día laboral
- Burnout: 80/100 (alto)
- Autonomía: Full

**Summary:**
He evaluado el acceso a 'https://instagram.com/profile' (dominio: instagram.com) y lo he clasificado como 'social' con un índice de riesgo base de 30/100. Sin superar el umbral default de 70/100. Tras ajustes contextuales (noche, día laboral, considerando: burnout alto (80/100), horario nocturno), el riesgo efectivo fue 55/100 vs umbral ajustado 85/100. Decisión final: permitido con límite de tiempo de 15 minutos.

**Reasoning Steps:**

1. URL analizada: https://instagram.com/profile
2. Dominio extraído: instagram.com
3. Categoría identificada: social
4. Índice de riesgo base: 0.30 (30/100)
5. Contexto temporal: noche (día laboral)
6. Estado de burnout: 80/100
7. Umbral default base: 0.70 (70/100)
8. Riesgo ajustado por contexto: 0.55 (55/100)
9. Umbral ajustado por contexto: 0.85 (85/100)
10. Comparación final: riesgo 55/100 vs umbral 85/100
11. Decisión tomada: ALLOW_WITH_LIMITS (permitido con límite de tiempo de 15 minutos)
12. Nivel de autonomía: Full (autónomo)

**Por qué se endureció:** Es horario nocturno y el burnout está alto, lo que indica potencial fatiga digital. Se permite acceso pero con límites de tiempo.

---

## Example 3: Site de Entretenimiento en Fin de Semana - ALLOW

**Contexto:**

- URL: https://youtube.com/videos
- Categoría: entertainment (riesgo base: 0.4)
- Hora: 2:00 PM (tarde)
- Día: Fin de semana
- Burnout: 40/100 (moderado)
- Autonomía: Full

**Summary:**
He evaluado el acceso a 'https://youtube.com/videos' (dominio: youtube.com) y lo he clasificado como 'entertainment' con un índice de riesgo base de 40/100. Sin superar el umbral default de 70/100. Tras ajustes contextuales (tarde, fin de semana, considerando: fin de semana), el riesgo efectivo fue 35/100 vs umbral ajustado 65/100. Decisión final: permitido sin restricciones.

**Reasoning Steps:**

1. URL analizada: https://youtube.com/videos
2. Dominio extraído: youtube.com
3. Categoría identificada: entertainment
4. Índice de riesgo base: 0.40 (40/100)
5. Contexto temporal: tarde (fin de semana)
6. Estado de burnout: 40/100
7. Umbral default base: 0.70 (70/100)
8. Riesgo ajustado por contexto: 0.35 (35/100)
9. Umbral ajustado por contexto: 0.65 (65/100)
10. Comparación final: riesgo 35/100 vs umbral 65/100
11. Decisión tomada: ALLOW (permitido sin restricciones)
12. Nivel de autonomía: Full (autónomo)

**Por qué se permitió:** Es fin de semana y el contenido de entretenimiento es apropiado para el contexto recreativo.

---

## Example 4: Site de Apuestas en Modo Shadow - ALLOW (simulado)

**Contexto:**

- URL: https://poker-site.com/bonus
- Categoría: gambling (riesgo base: 0.85)
- Hora: 8:00 PM (noche)
- Día: Día laboral
- Burnout: 60/100 (moderado)
- Autonomía: Shadow

**Summary:**
He evaluado el acceso a 'https://poker-site.com/bonus' (dominio: poker-site.com) y lo he clasificado como 'gambling' con un índice de riesgo base de 85/100. Superando el umbral default de 70/100. Tras ajustes contextuales (noche, día laboral, considerando: horario nocturno), el riesgo efectivo fue 95/100 vs umbral ajustado 85/100. Decisión final: permitido sin restricciones.

**Reasoning Steps:**

1. URL analizada: https://poker-site.com/bonus
2. Dominio extraído: poker-site.com
3. Categoría identificada: gambling
4. Índice de riesgo base: 0.85 (85/100)
5. Contexto temporal: noche (día laboral)
6. Estado de burnout: 60/100
7. Umbral default base: 0.70 (70/100)
8. Riesgo ajustado por contexto: 0.95 (95/100)
9. Umbral ajustado por contexto: 0.85 (85/100)
10. Comparación final: riesgo 95/100 vs umbral 85/100
11. Decisión tomada: ALLOW (permitido sin restricciones)
12. Nivel de autonomía: Shadow (simulación sin ejecución)

**Por qué se permitió:** El modo Shadow simula decisiones sin ejecutar bloqueos. En modo real, esto sería un SOFT_BLOCK o HARD_BLOCK.

---

## Example 5: Site Educativo con Burnout Muy Alto - ALLOW_WITH_LIMITS

**Contexto:**

- URL: https://khanacademy.org/math
- Categoría: education (riesgo base: 0.1)
- Hora: 10:00 PM (noche)
- Día: Día laboral
- Burnout: 90/100 (muy alto)
- Autonomía: Full

**Summary:**
He evaluado el acceso a 'https://khanacademy.org/math' (dominio: khanacademy.org) y lo he clasificado como 'education' con un índice de riesgo base de 10/100. Sin superar el umbral default de 70/100. Tras ajustes contextuales (noche, día laboral, considerando: burnout alto (90/100), horario nocturno), el riesgo efectivo fue 25/100 vs umbral ajustado 80/100. Decisión final: permitido con límite de tiempo de 15 minutos.

**Reasoning Steps:**

1. URL analizada: https://khanacademy.org/math
2. Dominio extraído: khanacademy.org
3. Categoría identificada: education
4. Índice de riesgo base: 0.10 (10/100)
5. Contexto temporal: noche (día laboral)
6. Estado de burnout: 90/100
7. Umbral default base: 0.70 (70/100)
8. Riesgo ajustado por contexto: 0.25 (25/100)
9. Umbral ajustado por contexto: 0.80 (80/100)
10. Comparación final: riesgo 25/100 vs umbral 80/100
11. Decisión tomada: ALLOW_WITH_LIMITS (permitido con límite de tiempo de 15 minutos)
12. Nivel de autonomía: Full (autónomo)

**Por qué se limitó:** Aunque es contenido educativo, el burnout muy alto indica fatiga. Se permite acceso educativo pero con límites para prevenir agotamiento adicional.

---

## Context Factors Summary

| Factor                  | Effect on Decision  | Example                                      |
| ----------------------- | ------------------- | -------------------------------------------- |
| **Burnout alto (>70%)** | Más estricto        | Aumenta riesgo +15%, umbral +10%             |
| **Burnout bajo (<40%)** | Más permisivo       | Disminuye umbral -10% en horario escolar     |
| **Horario nocturno**    | Más estricto        | Aumenta riesgo +10%, umbral +15%             |
| **Horario escolar**     | Más permisivo       | Disminuye umbral -10% si burnout bajo        |
| **Fin de semana**       | Más permisivo       | Disminuye umbral -5% para contenido moderado |
| **Modo Shadow/Off**     | Nunca bloquea       | Siempre ALLOW, solo registro                 |
| **Modo Assisted**       | Requiere aprobación | SOFT_BLOCK → pending_approval                |

## Decision Types Summary

- **ALLOW**: Sin restricciones, acceso completo permitido
- **ALLOW_WITH_LIMITS**: Acceso con límite de tiempo (ej. 15 minutos)
- **SOFT_BLOCK**: Bloqueado con opción de solicitar excepción
- **HARD_BLOCK**: Bloqueo completo, sin excepciones permitidas

## Context-Aware Features Implemented

✅ **Sentiment/Burnout integration** - Obtiene estado de burnout del dispositivo vía UsageDataRepository
✅ **Time-based context** - 5 buckets: horario escolar, mañana, tarde, noche, madrugada
✅ **Day type awareness** - Distingue entre días laborales y fines de semana
✅ **LearningAgent thresholds** - Integra thresholds aprendidos específicos por tenant
✅ **Autonomy level respect** - Shadow/Off nunca bloquean, Assisted requiere aprobación
✅ **Decision history** - Rastrea decisiones recientes (últimas 48h) por dispositivo
✅ **Context caching** - Cache de 30 segundos para evitar golpear DB en cada request
✅ **Fallback mechanisms** - Funciona con defaults si Sentiment/Learning no responden
✅ **Contextual explanations** - DecisionExplanation menciona factores contextuales explícitamente
✅ **Comprehensive tests** - 18 tests demostrando decisiones diferentes según contexto

## Key Contextual Logic Examples

### Mismo URL, Decisiones Diferentes

**Social media (riesgo base 0.3):**

- **Mañana escolar + burnout bajo**: ALLOW (umbral ajustado 0.60)
- **Noche + burnout alto**: ALLOW_WITH_LIMITS (umbral ajustado 0.85)

**Educational (riesgo base 0.1):**

- **Día normal + burnout moderado**: ALLOW (umbral 0.70)
- **Noche + burnout muy alto**: ALLOW_WITH_LIMITS (umbral ajustado 0.80)

**Entertainment (riesgo base 0.4):**

- **Fin de semana + burnout bajo**: ALLOW (umbral ajustado 0.65)
- **Noche laboral + burnout alto**: ALLOW_WITH_LIMITS (umbral ajustado 0.90)

### Autonomy Level Impact

**High risk URL (riesgo 0.85):**

- **Full**: SOFT_BLOCK o HARD_BLOCK (según contexto)
- **Assisted**: SOFT_BLOCK + pending_approval
- **Shadow**: ALLOW (simulado, no ejecuta bloqueo)
- **Off**: ALLOW (solo observación)

## Performance Optimizations

- **Context cache**: 30 segundos TTL para evitar consultas repetidas a DB
- **Async context building**: Construcción de contexto no bloqueante
- **Graceful degradation**: Funciona con defaults si Sentiment/Learning no disponibles
- **Efficient history tracking**: Cleanup automático de decisiones antiguas (>48h)
