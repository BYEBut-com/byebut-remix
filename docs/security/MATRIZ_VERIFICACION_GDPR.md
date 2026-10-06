# MATRIZ DE VERIFICACIÓN GDPR COMPLIANCE

## ByeBut Remix - Estado Actual y Roadmap

**Actualizado:** Agosto 4, 2026  
**Período de Conformidad:** GDPR (UE) + LGPD (Brasil) + Ley 18.331 (Uruguay) + COPPA (EE.UU.)

---

## RESUMEN DE CUMPLIMIENTO

| Categoría                        | Score | Estado         | Blocker                       |
| -------------------------------- | :---: | -------------- | ----------------------------- |
| **Principios (Art. 5)**          |  60%  | ⚠️ Parcial     | Transparencia en UI           |
| **Bases Legales (Art. 6)**       |  50%  | 🔴 Crítico     | Art. 8 menores no verificable |
| **Consentimiento (Art. 7/8)**    |  30%  | 🔴 Crítico     | Email mock, no versionado     |
| **Derechos (Art. 13-22)**        |  70%  | 🟡 Funcional   | Export/delete sin UI          |
| **Transferencias (Art. 44)**     |  40%  | 🔴 Crítico     | SCCs no firmadas              |
| **Responsabilidad (Art. 28-32)** |  55%  | 🟡 Parcial     | DPAs, DPIA, RoPA incompletos  |
| **Brechas (Art. 33/34)**         |  40%  | 🟡 Documentado | No equipo asignado            |

**SCORE GENERAL GDPR: 49%** ❌ NO CUMPLE

---

## ARTÍCULOS GDPR - ESTADO DETALLADO

### PRINCIPIOS (ARTÍCULO 5)

| Principio                           | Requisito                      | Estado     | Evidencia                       | Roadmap                      |
| ----------------------------------- | ------------------------------ | ---------- | ------------------------------- | ---------------------------- |
| **Licitud, lealtad, transparencia** | Bases legales explícitas       | ⚠️ Parcial | T&C existen; UI no clara        | Mejorar UI consentimiento    |
| **Limitación de finalidad**         | Solo uso para fin declarado    | ✅ Bien    | LocalFirst limita tratamiento   | N/A                          |
| **Minimización**                    | Solo datos necesarios          | ✅ Bien    | Datos de menores no en servidor | N/A                          |
| **Exactitud**                       | Datos correctos y actualizados | ⚠️ Parcial | Perfil editable; sin validación | Agregar validación           |
| **Limitación conservación**         | Borrado timely                 | ❌ No      | Policy existe; jobs faltantes   | Crear SQL cron jobs          |
| **Integridad y confidencialidad**   | Seguridad de datos             | ✅ Bien    | Cifrado E2E, TLS, RLS           | N/A                          |
| **Responsabilidad**                 | Demostrar cumplimiento         | ⚠️ Parcial | Docs existen; no auditados      | Ejecutar DPIA, mantener RoPA |

---

### BASES LEGALES (ARTÍCULO 6)

| Tratamiento                     | Base Legal Requerida                 | Documentado | Implementado | Acción                             |
| ------------------------------- | ------------------------------------ | :---------: | :----------: | ---------------------------------- |
| Cuenta usuario (email, auth)    | Contrato (6.1.b)                     |     ✅      |      ✅      | OK                                 |
| Dispositivos vinculados         | Contrato + responsabilidad parental  |     ✅      |      ✅      | OK                                 |
| Datos de actividad de menores   | **Consentimiento parental (Art. 8)** |     ⚠️      |      ❌      | **PRIORITARIO: Verificación real** |
| Pagos                           | Contrato (6.1.b)                     |     ✅      |      ✅      | OK                                 |
| Análisis agregados/anonimizados | Interés legítimo (6.1.f)             |     ✅      |      ⚠️      | Verificar anonimización real       |
| Logs de auditoría               | Interés legítimo (6.1.f)             |     ✅      |      ✅      | OK                                 |
| Marketing / analytics           | Consentimiento (6.1.a)               |     ⚠️      |      ⚠️      | Mejorar opt-in                     |

**CONCLUSIÓN:** Base legal documentada; **Art. 8 no verificable en código**

---

### CONSENTIMIENTO (ARTÍCULOS 7-8)

#### Art. 7: Consentimiento (Adultos)

| Requisito            | Estado | Detalle                                |
| -------------------- | ------ | -------------------------------------- |
| Libremente dado      | ✅     | Casilla sin pre-marcar                 |
| Específico           | ⚠️     | T&C vague; podría ser más granular     |
| Informado            | ⚠️     | Documento disponible; no resumen en UI |
| Inequívoco           | ⚠️     | Acción afirmativa; sin doble opt-in    |
| Fácilmente revocable | ✅     | Endpoint `/api/consent/revoke` existe  |

#### Art. 8: Consentimiento de Menores (CRÍTICO)

| Requisito                          | Estado | Detalle                   | Roadmap                                |
| ---------------------------------- | ------ | ------------------------- | -------------------------------------- |
| **Edad umbral (13-16 según país)** | ❌     | No diferenciado por país  | Implementar age gate por jurisdicción  |
| **Verificación parental**          | ❌     | Email es MOCK (alert)     | Email real con SendGrid - **SEMANA 1** |
| **Consentimiento versionado**      | ⚠️     | DB soporta; UI incompleta | Mejorar UI de aceptación               |
| **Prueba de consentimiento**       | ⚠️     | Audit log existe          | Mejorar logging de consentimiento      |
| **Información clara**              | ⚠️     | T&C existen               | Crear resumen "Carta de Derechos"      |

**BLOCKER:** Sin verificación de email real, **ILEGAL en UE operar con menores**

---

### DERECHOS DEL INTERESADO (ARTÍCULOS 13-22)

#### Art. 13/14: Transparencia

| Control                   | Estado | Detalles                   |
| ------------------------- | ------ | -------------------------- |
| Identidad del responsable | ✅     | Declarado en T&C           |
| Finalidades               | ⚠️     | Documento; no UI clara     |
| Bases legales             | ⚠️     | Documentado; no granular   |
| Destinatarios             | ✅     | Subprocesadores mapeados   |
| Plazo conservación        | ⚠️     | Policy existe; no aplicada |
| Derechos ARCO             | ⚠️     | Documentado; UI incompleta |

#### Art. 15: Derecho de Acceso

| Control              | Estado | URL              | Detalles                  |
| -------------------- | ------ | ---------------- | ------------------------- |
| Exportar datos       | ✅     | `/api/me/export` | Endpoint funciona; sin UI |
| Formato estructurado | ✅     | JSON             | Conforme                  |
| Legible              | ✅     | JSON             | Sí                        |
| Uso común            | ⚠️     | CSV/Excel no     | Mejorar formato           |

**ACCIÓN:** Agregar botón "Download My Data" en Settings

#### Art. 16: Rectificación

| Control                 | Estado | Detalles                              |
| ----------------------- | ------ | ------------------------------------- |
| Corregir datos          | ⚠️     | Perfil editable vía Supabase          |
| Completar datos         | ⚠️     | No hay flujo explícito                |
| Verificación de cambios | ❌     | Audit log no diferencia antes/después |

**ACCIÓN:** Agregar audit log de cambios de perfil

#### Art. 17: Derecho al Olvido

| Control                  | Estado | Detalles                                 |
| ------------------------ | ------ | ---------------------------------------- |
| Solicitar eliminación    | ✅     | `/api/me/request-deletion` existe        |
| Período gracia           | ✅     | 30 días configurable                     |
| Eliminación real         | ⚠️     | Endpoint existe pero jobs no automáticas |
| Excepciones documentadas | ⚠️     | Logs retención 7 años por ley            |

**ACCIÓN:** Crear SQL cron jobs para eliminación automática - **SEMANA 1**

#### Art. 18: Limitación

| Control                | Estado |
| ---------------------- | ------ |
| Marcar dato impugnado  | ❌     | No implementado |
| Restringir tratamiento | ❌     | No implementado |

**ACCIÓN:** Implementar post-MVP (P3)

#### Art. 20: Portabilidad

| Control                    | Estado | Detalles                                  |
| -------------------------- | ------ | ----------------------------------------- |
| Formato estructurado común | ✅     | JSON                                      |
| Legible máquina            | ✅     | Sí                                        |
| Transferibilidad           | ⚠️     | No hay API para importar en otro servicio |

#### Art. 21: Oposición

| Control                | Estado |
| ---------------------- | ------ |
| Oponerse a tratamiento | ❌     | No implementado |
| Marketing              | ❌     | No implementado |

**ACCIÓN:** Implementar post-MVP (P3)

#### Art. 22: Decisiones Automatizadas

| Control               | Estado | Detalles                               |
| --------------------- | ------ | -------------------------------------- |
| Sin efectos jurídicos | ✅     | Swarm es recomendación, no obligatorio |
| Intervención humana   | ✅     | AutonomyLevel configurable             |
| Transparencia         | ✅     | DecisionExplanation implementada       |
| Derechos ejercitables | ⚠️     | Usuario puede rechazar decisión        |

**CONCLUSIÓN:** OK; mantener human-in-loop

---

### TRANSFERENCIAS INTERNACIONALES (ARTÍCULOS 44-49)

| Destino                  | Datos                        | Base Legal                 | Status                | Acción                           |
| ------------------------ | ---------------------------- | -------------------------- | --------------------- | -------------------------------- |
| **Supabase (EE.UU.)**    | Cuentas, dispositivos, pagos | Decisión adecuación / SCCs | ❌ SCCs no firmadas   | **Firmar DPA + SCCs - SEMANA 2** |
| **Mercado Pago (AR/BR)** | Pagos minimizados            | SCCs                       | ❌ No formal          | **Firmar DPA + SCCs - SEMANA 2** |
| **Vercel (EE.UU.)**      | App frontend                 | SCCs                       | ⚠️ En términos Vercel | Verificar que Vercel tenga SCCs  |
| **Sentry (EE.UU.)**      | Logs error anónimos          | SCCs                       | ⚠️ En términos Sentry | Verificar que Sentry tenga SCCs  |

**BLOCKER:** Sin SCCs, transferencias a EE.UU. violarían GDPR (Schrems II)

---

### RESPONSABILIDAD (ARTÍCULOS 28-32)

#### Art. 28: Data Processing Agreements (DPAs)

| Subprocesador    | DPA Firmada | Cláusulas Esenciales | SCCs | Status                    |
| ---------------- | :---------: | :------------------: | :--: | ------------------------- |
| **Supabase**     |     ❌      |      Pendiente       |  ❌  | **Solicitar esta semana** |
| **Mercado Pago** |     ❌      |      Pendiente       |  ❌  | **Solicitar esta semana** |
| **Vercel**       |     ⚠️      |        En TOS        |  ⚠️  | Verificar suficiencia     |
| **Sentry**       |     ⚠️      |        En TOS        |  ⚠️  | Verificar suficiencia     |

**CRÍTICO:** Sin DPAs, ByeBut es responsable de cualquier violación de Supabase

#### Art. 30: Registro de Actividades (RoPA)

| Elemento                 | Status | Detalle                            |
| ------------------------ | ------ | ---------------------------------- |
| Responsable identificado | ✅     | ByeBut LATAM                       |
| Actividades registradas  | ✅     | RoPA.md documentado                |
| Subprocesadores listados | ✅     | DPA_SUBPROCESSORS.md               |
| Medidas de seguridad     | ✅     | Documentadas                       |
| Auditoría                | ⚠️     | Documento no auditado internamente |

**ACCIÓN:** Ejecutar DPIA formal con abogado especializado

#### Art. 32: Medidas de Seguridad

| Medida              | Status |
| ------------------- | ------ |
| Cifrado en reposo   | ✅     | AES-256                    |
| Cifrado en tránsito | ✅     | TLS 1.3                    |
| Autenticación       | ✅     | JWT + Supabase Auth        |
| Autorización        | ✅     | RLS + rol-based middleware |
| Auditoría           | ✅     | audit_log table            |
| Integridad datos    | ✅     | FK, triggers               |
| Disponibilidad      | ✅     | Backups, health checks     |

**CONCLUSIÓN:** Técnicamente sólido

---

### BRECHAS (ARTÍCULOS 33-34)

| Requisito                  | Status | Detalles                                |
| -------------------------- | ------ | --------------------------------------- |
| Equipo de respuesta        | ❌     | DPO no designado                        |
| Procedimiento 72h          | ✅     | Documentado                             |
| Notificación a autoridad   | ⚠️     | Procedimiento existe; contactos no      |
| Notificación a interesados | ⚠️     | Procedimiento existe; automatización no |
| Registro de brechas        | ⚠️     | Template existe; no implementado        |

**ACCIÓN:** Designar DPO, crear contactos de emergencia

---

## ROADMAP DE CUMPLIMIENTO

### FASE 1: CRÍTICA (Esta semana - Agosto 4-11)

- [ ] Email verification real para consentimiento parental
- [ ] Solicitar DPAs Supabase + Mercado Pago
- [ ] Crear SQL cron jobs para deletion automática
- [ ] Designar DPO

**IMPACTO:** Cumplimiento MÍNIMO para LATAM

### FASE 2: IMPORTANTE (Próximas 2 semanas - Agosto 11-25)

- [ ] Firmar DPAs + SCCs
- [ ] Ejecutar DPIA formal
- [ ] Age gate por país (UE 13-16, COPPA 13, LGPD 13)
- [ ] UI de "Mi Datos" con link de export

**IMPACTO:** Cumplimiento para UE + LATAM

### FASE 3: OPERACIONAL (Próximas 4 semanas - Agosto 25 - Sept 8)

- [ ] Implementar Art. 18 (Limitación)
- [ ] Implementar Art. 21 (Oposición)
- [ ] Pruebas de penetración de privacidad
- [ ] Certificación de anonimización

**IMPACTO:** Compliance defensible en auditoría regulatoria

---

## JURISDICCIONES - REQUISITOS ADICIONALES

### 🇪🇺 EUROPA (GDPR - Stricto Sensu)

| Requisito                    | Status | Acción                        |
| ---------------------------- | ------ | ----------------------------- |
| Representante UE             | ❌     | Designar (Art. 27)            |
| AEPD notificación            | ❌     | Notificar a autoridad         |
| Evaluación de impacto (DPIA) | ⚠️     | Ejecutar formal               |
| DPA con responsable          | ✅     | En T&C general; no específico |

**PLAZO PARA LANZAMIENTO UE:** 6 semanas (fase 1-3 completa)

### 🇦🇷 ARGENTINA (Ley 25.326)

| Requisito              | Status | Acción                                |
| ---------------------- | ------ | ------------------------------------- |
| Consentimiento escrito | ❌     | Implementar UI con firma digital      |
| Nivel edad menores     | ❌     | Menos de 18 años en algunos contextos |
| Categorías especiales  | ⚠️     | Menores = datos sensibles             |

**PLAZO PARA LANZAMIENTO AR:** 3-4 semanas

### 🇧🇷 BRASIL (LGPD)

| Requisito                        | Status | Acción                      |
| -------------------------------- | ------ | --------------------------- |
| Consentimiento afirmativo        | ✅     | Implementado en T&C         |
| Aviso de privacidad simplificado | ✅     | Crear versión resumida      |
| Autoridad local (ANPD)           | ❌     | Notificar si recaud. de PII |
| DPA con processadores            | ❌     | Firmar con Supabase         |

**PLAZO PARA LANZAMIENTO BR:** 4-5 semanas

### 🇺🇸 EE.UU. (COPPA)

| Requisito                           | Status | Acción                          |
| ----------------------------------- | ------ | ------------------------------- |
| Consentimiento parental verificable | ❌     | Email real - **SEMANA 1**       |
| Edad < 13                           | ❌     | Implementar age gate 13+        |
| Acceso a logs de padres             | ⚠️     | Dashboard para padres exist     |
| No venta de datos menores           | ✅     | Arquitectura LocalFirst asegura |

**PLAZO PARA LANZAMIENTO US:** 2-3 semanas

---

## CHECKLIST FINAL DE CUMPLIMIENTO

### Pre-Lanzamiento (ANTES de GO LIVE)

- [ ] **Consentimiento parental verificable funciona**
- [ ] **DPAs de Supabase y Mercado Pago firmadas**
- [ ] **SQL cron jobs eliminan datos tras período gracia**
- [ ] **Age gate por jurisdicción implementado**
- [ ] **DPO designado y contactos publicados**
- [ ] **DPIA completado y archivado**
- [ ] **RoPA audit trail funciona**
- [ ] **Procedimiento breach 72h testeado**
- [ ] **UI "Mi Datos" con export link funciona**
- [ ] **Audit log captura eventos críticos**

### Post-Lanzamiento (Monthly)

- [ ] **Revisión de RoPA (trimestral)**
- [ ] **Test de recuperación de breach (semestral)**
- [ ] **Rotación de API keys (90 días)**
- [ ] **Auditoría de logs sanitizados (mensual)**
- [ ] **Revisión de consentimientos (trimestral)**

---

**Documento generado:** 2026-08-04  
**Próxima revisión:** 2026-09-01
