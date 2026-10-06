AUDITORIA_GDPR_BYEBUT.md

# AUDITORÍA DE CUMPLIMIENTO NORMATIVO – GDPR

**ByeBut Remix – Bienestar Digital Familiar**  
**Fecha:** 25 de Julio 2026  
**Alcance:** Reglamento (UE) 2016/679 (GDPR) + principios aplicables a datos de menores  
**Método:** Revisión de arquitectura documentada, estado real del código (auditorías previas) y documentación legal existente  
**Nivel:** Gap analysis técnico-legal (no sustituye dictamen de abogado)

---

## 1. Resumen ejecutivo

| Dimensión                                         | Evaluación                                                                                                     |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Arquitectura de privacidad (LocalFirst + E2E)** | **Fuerte** – alineada con minimización, privacidad desde el diseño y limitación de acceso                      |
| **Documentación legal (T&C menores, privacidad)** | **Parcial** – existe borrador sólido; falta revisión legal formal y versionado en producto                     |
| **Implementación en código de derechos GDPR**     | **Débil (~20%)** – UI de compliance en gran parte simulada                                                     |
| **Datos de menores (Art. 8 GDPR)**                | **Riesgo alto** si se opera en UE sin consentimiento parental verificable en código                            |
| **Postura general**                               | **No listo para ofrecer el servicio a usuarios en la UE** hasta cerrar gaps de consentimiento, DSR y registros |

**Veredicto:**  
ByeBut tiene una **base arquitectónica favorable al GDPR** (LocalFirst, cifrado, no vender datos de menores), pero **no cumple de forma demostrable** los requisitos operativos del Reglamento porque faltan mecanismos implementados de consentimiento, ejercicio de derechos, registro de tratamientos y gobernanza.

---

## 2. Roles y bases legales (Art. 4, 5, 6, 8)

### 2.1 Rol de ByeBut

| Escenario                                                                    | Rol probable bajo GDPR                                                                         | Implicación                                                                                                                                        |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Familia usa la app; datos de menores quedan locales / bajo control del padre | ByeBut como **proveedor de herramienta**; el padre/tutor suele ser quien decide el tratamiento | Aun así, si ByeBut trata datos de cuenta, dispositivos, pagos o metadatos en servidor → es **responsable** o **corresponsable** de ese tratamiento |
| Sincronización E2E / Blind Relay                                             | Tratamiento de **metadatos de relay** (no del contenido si E2E es real)                        | Base legal y minimización obligatorias                                                                                                             |
| Swarm / Learning con feedback                                                | Puede implicar tratamiento de señales de uso / decisiones                                      | Hay que definir si hay datos personales y con qué base                                                                                             |
| Capa enterprise / institucional                                              | Posible **encargado del tratamiento** (processor) si el cliente institucional es responsable   | Requiere DPA (Art. 28)                                                                                                                             |

**Gap:** No hay registro claro en código/producto de “quién es responsable de qué dato”.

### 2.2 Base legal (Art. 6) y menores (Art. 8)

| Tratamiento                                                           | Base legal esperada                                             | Estado en ByeBut                                                                  |
| --------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Cuenta del padre/tutor (email, auth)                                  | Contrato / interés legítimo / consentimiento                    | Auth real (Supabase) – OK técnico; base legal no explicitada en flujo de producto |
| Datos de dispositivos / reglas                                        | Contrato con el titular de la cuenta + responsabilidad parental | Parcial                                                                           |
| Datos de menores (<16 en muchos países UE; umbral configurable 13–16) | **Consentimiento del titular de la patria potestad** (Art. 8)   | **No implementado de forma verificable en código**                                |
| Pagos (Mercado Pago)                                                  | Contrato / obligación legal                                     | Parcial (flujo técnico existe)                                                    |
| Métricas agregadas anónimas                                           | Puede no ser dato personal si anonimización real                | No auditado                                                                       |
| Marketing / analytics de producto                                     | Consentimiento u otra base                                      | No evaluado en profundidad                                                        |

**Gap crítico Art. 8:**  
Los T&C declaran que el titular obtiene el consentimiento, pero **no hay mecanismo técnico de consentimiento parental verificable** (edad, verificación, registro de versión aceptada).

---

## 3. Principios del Art. 5 – Evaluación

| Principio                                      | ¿Arquitectura ayuda?             | ¿Código/proceso cumple?     | Nota                                                                      |
| ---------------------------------------------- | -------------------------------- | --------------------------- | ------------------------------------------------------------------------- |
| **Licitud, lealtad, transparencia**            | Media                            | **No**                      | Falta información clara en producto + base legal por tratamiento          |
| **Limitación de la finalidad**                 | Sí (LocalFirst)                  | Parcial                     | Swarm/feedback/enterprise deben tener finalidades explícitas              |
| **Minimización de datos**                      | **Sí (fuerte)**                  | Parcial                     | Diseño LocalFirst es una ventaja real                                     |
| **Exactitud**                                  | —                                | Parcial                     | Depende de datos de dispositivos y fallbacks                              |
| **Limitación del plazo de conservación**       | Documentado en ideas (retención) | **No demostrado en código** | Hace falta políticas aplicadas (borrado/retención automática)             |
| **Integridad y confidencialidad**              | **Sí (E2E, cifrado Swarm)**      | Parcial                     | E2E real en cliente; keypairs persistentes y gestión de claves a reforzar |
| **Responsabilidad proactiva (accountability)** | —                                | **No**                      | Falta RoPA, DPIA, registros de consentimiento, evidencias                 |

---

## 4. Derechos de las personas (Capítulo III) – Estado real

| Derecho GDPR                           | Requisito                                                                  | Estado en ByeBut                      | Evidencia / gap                                                                                                                       |
| -------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Información (Art. 13/14)**           | Informar al titular de forma clara                                         | Parcial                               | Hay docs de privacidad/T&C; no está claro el flujo in-app versionado                                                                  |
| **Acceso (Art. 15)**                   | Exportar qué datos se tienen                                               | **No / UI mock**                      | Compliance dashboard simulado; no hay export real confiable                                                                           |
| **Rectificación (Art. 16)**            | Corregir datos inexactos                                                   | Parcial                               | Perfil/auth vía Supabase; no hay proceso DSR formal                                                                                   |
| **Supresión / olvido (Art. 17)**       | Borrar datos                                                               | **No implementado de forma completa** | No hay flujo de borrado demostrado de punta a punta                                                                                   |
| **Limitación (Art. 18)**               | Restringir tratamiento                                                     | No                                    | —                                                                                                                                     |
| **Portabilidad (Art. 20)**             | Datos en formato estructurado                                              | **No**                                | Falta `GET /api/me/export` (u equivalente) real                                                                                       |
| **Oposición (Art. 21)**                | Oponerse a ciertos tratamientos                                            | No                                    | —                                                                                                                                     |
| **Decisiones automatizadas (Art. 22)** | Límites si hay decisiones solo automatizadas con efectos legales/similares | **Atención al Swarm**                 | AutonomyLevel Full puede ejecutar acciones; hace falta human-in-the-loop claro y transparencia (ya hay Assisted/Shadow: usarlos bien) |

**Conclusión derechos:** Hoy **no se puede afirmar cumplimiento** del ejercicio de derechos GDPR en producción.

---

## 5. Privacidad desde el diseño y por defecto (Art. 25)

| Control                                                          | Estado                                          | Comentario                                                    |
| ---------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------- |
| LocalFirst (datos de menores no suben por defecto)               | **Diseño fuerte**                               | Principal activo de cumplimiento                              |
| E2E (contenido no legible por servidor)                          | **Implementación real en cliente (Web Crypto)** | Verificar keypairs persistentes e integración total con Relay |
| Blind Relay solo metadatos                                       | Diseño correcto si se cumple                    | No inspeccionar payloads                                      |
| Minimización en Swarm (tenant isolation, cifrado en reposo)      | **Real en arquitectura Rust**                   | Bien orientado                                                |
| Privacy by default en UI (opciones más restrictivas por defecto) | Parcial                                         | AutonomyLevel ayuda; defaults deben ser conservadores         |
| Consentimiento granular                                          | **No**                                          | Gap                                                           |

**Art. 25:** la **intención y arquitectura** están por encima de la media del mercado de control parental; la **operacionalización** (consentimiento, derechos, registros) no.

---

## 6. Encargados, transferencias y seguridad (Art. 28, 32, 44+)

| Tema                                    | Estado                    | Acción requerida                                                                               |
| --------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------- |
| **Supabase** (auth/DB)                  | Subprocesador probable    | DPA con Supabase; ubicación de datos; SCCs si hay transferencia fuera de UE                    |
| **Mercado Pago**                        | Subprocesador de pagos    | DPA / términos; minimización de datos enviados                                                 |
| **Hosting / logs / Sentry (si se usa)** | A definir                 | Inventario de subprocesadores                                                                  |
| **Transferencias internacionales**      | No mapeadas               | Registro de transferencias + garantías (SCCs, etc.)                                            |
| **Seguridad (Art. 32)**                 | Parcial-fuerte            | Cifrado, rate limit, Helmet, RLS – bueno; falta gestión de incidentes formal, backups, pruebas |
| **Brechas (Art. 33/34)**                | No documentado en proceso | Procedimiento de notificación 72h                                                              |

---

## 7. Datos de menores – foco especial

ByeBut trata (o facilita el tratamiento de) datos ligados a menores. Bajo GDPR:

1. **Art. 8** – consentimiento parental cuando el servicio se ofrece directamente a un niño (y según umbral de edad del Estado miembro).
2. **Considerandos y directrices** – minimización extrema, no profiling agresivo, transparencia hacia padres.
3. **COPPA / LGPD / Ley 18.331 (UY)** – no son GDPR, pero el mismo producto debe alinearse si opera en LATAM/US.

| Control                                            | Estado                                                            |
| -------------------------------------------------- | ----------------------------------------------------------------- |
| Declaración en T&C de responsabilidad del tutor    | Existe (borrador)                                                 |
| Verificación de que el registrante es adulto/tutor | **No demostrado en código**                                       |
| Registro de consentimiento parental versionado     | **No**                                                            |
| Separación datos menor vs metadatos de cuenta      | Arquitectura LocalFirst lo permite; no auditado extremo a extremo |
| Prohibición de venta de datos de menores           | Declarado en T&C                                                  |
| Edad y configuración por jurisdicción              | No implementado                                                   |

**Riesgo:** Lanzar en UE (o a usuarios UE) sin esto expone a sanciones y a órdenes de cese.

---

## 8. Swarm y decisiones automatizadas

El Swarm puede proponer o ejecutar acciones (curfew, pausas, recomendaciones).

| Requisito                                                           | Estado                                      | Recomendación                                                            |
| ------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------ |
| Transparencia de la lógica                                          | Parcial (explicaciones en UI)               | Mantener y mejorar `DecisionExplanation`                                 |
| Intervención humana                                                 | Existe AutonomyLevel (Shadow/Assisted/Full) | **Default: Shadow o Assisted** para familias; Full solo opt-in informado |
| Evitar efectos jurídicos/similares solo automatizados sin garantías | Depende del uso                             | No usar Full para acciones irreversibles sin confirmación                |
| Logs de decisión con seguridad enterprise                           | Existe en diseño Swarm                      | Conservar con retención limitada                                         |

---

## 9. Matriz de cumplimiento (score)

| Bloque GDPR                    | Score       | Comentario                                        |
| ------------------------------ | ----------- | ------------------------------------------------- |
| Principios Art. 5              | 45%         | Buena minimización en diseño; accountability baja |
| Bases legales + Art. 8 menores | 25%         | Documental parcial; técnico insuficiente          |
| Derechos Art. 15–22            | 20%         | Mayoría no implementada en código                 |
| Art. 25 Privacy by design      | 70%         | Arquitectura fuerte                               |
| Art. 28 encargados             | 20%         | Sin inventario/DPA formal                         |
| Art. 32 seguridad              | 60%         | Controles técnicos buenos; procesos incompletos   |
| Transferencias                 | 15%         | No mapeadas                                       |
| Brechas y gobernanza           | 15%         | Sin procedimiento formal                          |
| **Global orientativo**         | **~30–35%** | **No apto para producción UE**                    |

---

## 10. Gaps prioritarios (orden de ataque)

| Prioridad | Gap                                                          | Esfuerzo   | Impacto cumplimiento            | Estado                            |
| --------- | ------------------------------------------------------------ | ---------- | ------------------------------- | --------------------------------- |
| **P0**    | Consentimiento parental / del titular versionado en registro | Medio      | Crítico                         | ⚠️ Pendiente                      |
| **P0**    | Exportación de datos del titular (`/api/me/export`)          | Medio      | Crítico                         | ⚠️ Pendiente                      |
| **P0**    | Borrado / solicitud de supresión auditada                    | Medio      | Crítico                         | ⚠️ Pendiente                      |
| **P0**    | Dejar de presentar compliance UI como real si es mock        | Bajo       | Crítico (lealtad/transparencia) | ⚠️ Pendiente                      |
| **P1**    | Registro de tratamientos (RoPA) interno                      | Medio      | Alto                            | ⚠️ Pendiente                      |
| **P1**    | DPIA (evaluación de impacto) por datos de menores + Swarm    | Medio-Alto | Alto                            | ⚠️ Pendiente                      |
| **P1**    | DPA con Supabase, MP, hosting                                | Bajo-Medio | Alto                            | ⚠️ Pendiente                      |
| **P1**    | Defaults conservadores de AutonomyLevel                      | Bajo       | Alto                            | ⚠️ Pendiente                      |
| **P2**    | Política de retención aplicada en código                     | Medio      | Medio                           | ✅ Completado (funciones cleanup) |
| **P2**    | Procedimiento de brechas 72h                                 | Bajo       | Medio                           | ⚠️ Pendiente                      |
| **P2**    | Mapa de transferencias internacionales                       | Bajo       | Medio                           | ⚠️ Pendiente                      |

**Nota:** Se han completado mejoras técnicas de seguridad (Art. 32) y retención de datos (Art. 5e) mediante migraciones de Supabase ejecutadas el 24-27 julio 2026. Ver AUDITORIA_MIGRACIONES_SUPABASE_2026-07-27.md para detalles.

---

## 11. Lo que SÍ suma a favor (no tirar por la borda)

1. **LocalFirst** como decisión de producto reduce superficie de tratamiento de datos de menores.
2. **E2E real** (Web Crypto) alinea con confidencialidad.
3. **T&C orientados a menores** (borrador) van en la dirección correcta.
4. **Swarm con explicación + niveles de autonomía** facilita transparencia y control humano.
5. **RLS, rate limiting, cifrado en sidecar** son controles de seguridad útiles para Art. 32.

Estos puntos son el núcleo de un **argumento de privacidad defendible**, pero **no reemplazan** consentimiento, derechos y contratos.

---

## 12. Recomendación operativa

**No comercializar ni onboardear usuarios en la UE** hasta completar como mínimo:

1. Consentimiento versionado (quién, cuándo, qué texto, para qué finalidades)
2. Exportación real de datos del titular
3. Flujo de solicitud de borrado registrado
4. Etiquetado honesto de cualquier pantalla de “compliance” que aún sea demo
5. DPA con subprocesadores críticos (Supabase, pagos, host)

En paralelo: **DPIA** centrada en menores + decisiones del Swarm, con abogado local/UE.

---

## 13. Veredicto final

| Pregunta                                           | Respuesta                                                             |
| -------------------------------------------------- | --------------------------------------------------------------------- |
| ¿La arquitectura es compatible con GDPR?           | **Sí, en gran medida** (mejor que competidores cloud-first)           |
| ¿El producto cumple GDPR hoy de forma demostrable? | **No**                                                                |
| ¿Riesgo principal?                                 | Datos de menores + derechos no ejercitables + falta de accountability |
| ¿Camino más corto a una postura defendible?        | Consentimiento + export/borrado + honestidad UI + DPAs + DPIA         |

**ByeBut puede aspirar a ser un referente de privacidad en control parental**, pero hoy es **privacidad por arquitectura, no cumplimiento GDPR operativo completo**.

---

_Este documento es un gap analysis técnico-normativo. No constituye asesoramiento legal. Debe validarse con abogado especializado en protección de datos (UE/LATAM según mercados objetivo)._
