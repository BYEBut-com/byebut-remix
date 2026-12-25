> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# UDLP Implementation Roadmap - Uruguay

**Date**: 2026-11-06
**Target**: Palacio Legislativo + Ministerios del Estado + Agesic
**Timeline**: 12 meses (Fase 1-4)
**Budget**: Estimado $5M USD (implementación completa)

---

## Fase 1: Integración Técnica (Meses 1-2)

### Objetivos

- Configurar Microsoft Graph API (GCC Government)
- Configurar Google Workspace APIs
- Integrar con Agesic PDI (ID Uruguay + Publish & Subscribe)
- Implementar endpoints de UDLP en Express server

### Tareas

#### Semana 1-2: Microsoft Graph API Setup

- [ ] Crear Azure AD tenant en GCC Government
- [ ] Registrar aplicación en Azure Portal
- [ ] Configurar OAuth 2.0 flow con client_id/client_secret
- [ ] Obtener access tokens para Graph API
- [ ] Probar API endpoints (Word, Excel, Outlook, OneDrive)
- [ ] Documentar credenciales en .env (confidencial)

#### Semana 3-4: Google Workspace Setup

- [ ] Crear proyecto en Google Cloud Console
- [ ] Habilitar Google Docs API, Sheets API, Drive API
- [ ] Configurar Service Account con private key
- [ ] Probar API endpoints (Docs, Sheets, Drive)
- [ ] Configurar Drive for desktop sync
- [ ] Documentar credenciales en .env (confidencial)

#### Semana 5-6: Agesic PDI Integration

- [ ] Contactar Agesic para acceso a PDI
- [ ] Obtener API key y organization_id
- [ ] Configurar OAuth 2.0 flow con ID Uruguay
- [ ] Probar API Manager (publicar servicios)
- [ ] Probar Publish & Subscribe (event streaming)
- [ ] Documentar credenciales en .env (confidencial)

#### Semana 7-8: UDLP Endpoints Implementation

- [ ] Implementar `/api/v1/uruguay/predictions` - Generar predicciones legislativas
- [ ] Implementar `/api/v1/uruguay/votes/register` - Registrar votaciones en Blockchain L1
- [ ] Implementar `/api/v1/uruguay/sessions/coordinate` - Coordinar sesiones legislativas
- [ ] Implementar `/api/v1/uruguay/documents/word` - Generar documentos Word
- [ ] Implementar `/api/v1/uruguay/documents/google` - Generar documentos Google Docs
- [ ] Implementar `/api/v1/uruguay/events/publish` - Publicar eventos en PDI
- [ ] Implementar `/api/v1/uruguay/auth/id-uruguay` - Autenticar con ID Uruguay

### Deliverables

- Microsoft Graph API funcionando con GCC Government
- Google Workspace APIs funcionando con Service Account
- Agesic PDI integration funcionando con ID Uruguay
- 7 endpoints de UDLP implementados en Express server
- Documentación de credenciales (confidencial)

### Métricas de Éxito

- Microsoft Graph API latency < 100ms (95th percentile)
- Google Workspace API latency < 150ms (95th percentile)
- Agesic PDI event publication latency < 200ms (95th percentile)
- ID Uruguay authentication time < 500ms (95th percentile)

---

## Fase 2: Pilotaje en Comisión (Meses 3-5)

### Objetivos

- Implementar en una comisión legislativa
- Validar predicciones de votaciones
- Registrar votos en Blockchain L1
- Documentar resultados en Word + Google Docs

### Tareas

#### Semana 9-10: Selección de Comisión

- [ ] Identificar comisión piloto (ej: Comisión de Educación y Cultura)
- [ ] Obtener aprobación de presidente de comisión
- [ ] Definir scope de pilotaje (5-10 proyectos de ley)
- [ ] Definir KPIs de éxito (adopción, precisión, satisfacción)
- [ ] Configurar entorno de prueba (sandbox)

#### Semana 11-12: Data Collection & Model Training

- [ ] Recopilar histórico de votos de comisión (últimos 12 meses)
- [ ] Importar histórico en Unified Prediction Engine
- [ ] Entrenar modelo de predicción con histórico
- [ ] Calibrar confidence intervals
- [ ] Validar modelo con cross-validation (k-fold)
- [ ] Documentar accuracy target (>85%)

#### Semana 13-14: Pilotaje Implementación

- [ ] Desplegar UDLP en entorno de comisión
- [ ] Configurar Microsoft Office Bridge para comisión
- [ ] Configurar Google Workspace Bridge para comisión
- [ ] Configurar Agesic PDI para comisión
- [ ] Capacitar legisladores y staff (4 horas)
- [ ] Iniciar pilotaje con 5 proyectos de ley

#### Semana 15-16: Monitoring & Validation

- [ ] Monitorear predicciones vs votos reales
- [ ] Calcular accuracy de predicciones
- [ ] Calcular error de calibración de confianza
- [ ] Registrar votos en Blockchain L1
- [ ] Generar documentos Word + Google Docs automáticamente
- [ ] Publicar eventos en Agesic PDI
- [ ] Recopilar feedback de usuarios

#### Semana 17-18: Analysis & Optimization

- [ ] Analizar resultados de pilotaje
- [ ] Identificar áreas de mejora
- [ ] Optimizar modelo de predicción con nuevos datos
- [ ] Ajustar thresholds de confianza
- [ ] Documentar lecciones aprendidas
- [ ] Preparar reporte de resultados para Palacio Legislativo

### Deliverables

- Pilotaje completado en comisión legislativa
- Accuracy de predicciones >85%
- 50+ votos registrados en Blockchain L1
- 100+ documentos generados automáticamente
- Reporte de resultados con lecciones aprendidas

### Métricas de Éxito

- Accuracy de predicciones >85%
- Adopción por legisladores >70%
- Satisfacción de usuarios >4.0/5.0
- Tiempo de documentación reducido >40%

---

## Fase 3: Escalamiento a Plenario (Meses 6-9)

### Objetivos

- Implementar en sesiones plenarias
- Integrar con VEP (Votación Electrónica Parlamentaria)
- Coordinar con múltiples ministerios
- Publicar eventos en Agesic PDI

### Tareas

#### Semana 19-20: VEP Integration

- [ ] Contactar proveedor de VEP (Sistema de Votación Electrónica Parlamentaria)
- [ ] Obtener documentación técnica de VEP
- [ ] Integrar UDLP con VEP API
- [ ] Configurar sincronización de votos VEP → Blockchain L1
- [ ] Probar integración con datos de prueba
- [ ] Documentar flujo de integración

#### Semana 21-22: Ministerios Integration

- [ ] Identificar ministerios piloto (MEC, MEF, MIEM, MTSS)
- [ ] Obtener aprobación de ministros
- [ ] Configurar UDLP para cada ministerio
- [ ] Configurar Microsoft Office Bridge para cada ministerio
- [ ] Configurar Google Workspace Bridge para cada ministerio
- [ ] Configurar Agesic PDI para cada ministerio
- [ ] Capacitar staff de ministerios (2 horas por ministerio)

#### Semana 23-24: Plenary Session Deployment

- [ ] Desplegar UDLP en Cámara de Diputados
- [ ] Desplegar UDLP en Senado
- [ ] Configurar integración con VEP
- [ ] Configurar eventos en Agesic PDI para sesiones plenarias
- [ ] Capacitar staff de Palacio Legislativo (8 horas)
- [ ] Iniciar pilotaje en sesiones plenarias

#### Semana 25-26: Monitoring & Optimization

- [ ] Monitorear predicciones en sesiones plenarias
- [ ] Monitorear registro de votos en Blockchain L1
- [ ] Monitorear coordinación ministerial
- [ ] Calcular accuracy de predicciones en plenario
- [ ] Optimizar modelo con nuevos datos de plenario
- [ ] Ajustar thresholds de confianza para plenario

#### Semana 27-28: Multi-Ministry Coordination

- [ ] Coordinar votaciones ministeriales multi-dominio
- [ ] Publicar eventos en Agesic PDI para ministerios
- [ ] Monitorear latencia de coordinación ministerial
- [ ] Optimizar orquestador para multi-ministry
- [ ] Documentar flujos de coordinación

#### Semana 29-30: Scalability Testing

- [ ] Test de carga con 100+ legisladores
- [ ] Test de carga con 1000+ documentos generados
- [ ] Test de carga con 10000+ eventos en PDI
- [ ] Optimizar latencia de API endpoints
- [ ] Optimizar throughput de Blockchain L1
- [ ] Documentar resultados de scalability testing

### Deliverables

- Integración con VEP funcionando
- Despliegue en Cámara de Diputados y Senado
- Integración con 4 ministerios (MEC, MEF, MIEM, MTSS)
- Coordination ministerial multi-dominio funcionando
- Scalability testing completado

### Métricas de Éxito

- Accuracy de predicciones en plenario >80%
- Latencia de coordinación ministerial <10s (95th percentile)
- Latencia de registro en Blockchain L1 <5s (95th percentile)
- Throughput de documentos generados >100/hora

---

## Fase 4: Producción Completa (Meses 10-12)

### Objetivos

- Implementar en todas las cámaras
- Integrar con todos los ministerios
- Validar integridad de votaciones
- Auditar decisiones en Blockchain L1

### Tareas

#### Semana 31-32: Full Chamber Deployment

- [ ] Desplegar UDLP en todas las comisiones
- [ ] Desplegar UDLP en todas las sesiones plenarias
- [ ] Configurar eventos en Agesic PDI para todas las cámaras
- [ ] Capacitar staff de todas las cámaras (16 horas)
- [ ] Documentar deployment plan

#### Semana 33-34: Full Ministry Deployment

- [ ] Desplegar UDLP en todos los ministerios (MEC, MEF, MIEM, MTSS, INE, INDHDP, ANII, URCDP)
- [ ] Configurar Microsoft Office Bridge para todos los ministerios
- [ ] Configurar Google Workspace Bridge para todos los ministerios
- [ ] Configurar Agesic PDI para todos los ministerios
- [ ] Capacitar staff de todos los ministerios (2 horas por ministerio)
- [ ] Documentar deployment plan

#### Semana 35-36: Blockchain Audit

- [ ] Auditoría de todas las votaciones en Blockchain L1
- [ ] Verificar integridad de Proof-of-Impact
- [ ] Calcular mérito de impacto por legislador
- [ ] Generar reporte de auditoría
- [ ] Publicar reporte de auditoría en Agesic PDI
- [ ] Documentar proceso de auditoría

#### Semana 37-38: Performance Optimization

- [ ] Optimizar latencia de todos los endpoints
- [ ] Optimizar throughput de Blockchain L1
- [ ] Optimizar coordinación ministerial
- [ ] Implementar caching para predicciones
- [ ] Implementar caching para documentos
- [ ] Documentar optimizaciones

#### Semana 39-40: Documentation & Handover

- [ ] Documentar arquitectura completa
- [ ] Documentar deployment completo
- [ ] Documentar operaciones y mantenimiento
- [ ] Documentar troubleshooting guide
- [ ] Capacitar equipo de operaciones de Palacio Legislativo (40 horas)
- [ ] Capacitar equipo de operaciones de ministerios (16 horas)
- [ ] Documentar handover plan

#### Semana 41-42: Go-Live

- [ ] Go-live en producción completa
- [ ] Monitorear uptime y performance
- [ ] Monitorear accuracy de predicciones
- [ ] Monitorear satisfacción de usuarios
- [ ] Documentar go-live report
- [ ] Planificar roadmap de mejoras futuras

### Deliverables

- Despliegue completo en todas las cámaras y ministerios
- Auditoría de todas las votaciones en Blockchain L1
- Documentación completa (arquitectura, deployment, operaciones)
- Capacitación completa (Palacio Legislativo + ministerios)
- Go-live en producción completa

### Métricas de Éxito

- Uptime >99.9%
- Accuracy de predicciones >85%
- Satisfacción de usuarios >4.5/5.0
- Reducción de tiempo de documentación >50%

---

## Budget Estimado

### Fase 1: Integración Técnica (Meses 1-2)

- Personal: 2 engineers @ $150k/año = $25k
- Azure AD GCC: $5k
- Google Workspace: $3k
- Agesic PDI access: $2k
- **Subtotal Fase 1**: $35k

### Fase 2: Pilotaje en Comisión (Meses 3-5)

- Personal: 3 engineers @ $150k/año = $37.5k
- Training: $5k
- Testing: $3k
- **Subtotal Fase 2**: $45.5k

### Fase 3: Escalamiento a Plenario (Meses 6-9)

- Personal: 4 engineers @ $150k/año = $50k
- VEP integration: $10k
- Training: $10k
- Testing: $5k
- **Subtotal Fase 3**: $75k

### Fase 4: Producción Completa (Meses 10-12)

- Personal: 5 engineers @ $150k/año = $62.5k
- Training: $15k
- Testing: $10k
- Documentation: $5k
- **Subtotal Fase 4**: $92.5k

### Total Budget (12 meses)

- **Personal**: $175k
- **Infraestructura**: $18k
- **Training**: $30k
- **Testing**: $18k
- **Documentation**: $5k
- **Contingency (10%)**: $24.6k
- **TOTAL**: $270.6k

**Nota**: Budget no incluye licencias de software (Microsoft, Google) ni honorarios legales (patent filing).

---

## Riesgos y Mitigaciones

### Riesgo 1: Falta de aprobación de Palacio Legislativo

- **Probabilidad**: Alta (40%)
- **Impacto**: Crítico
- **Mitigación**: Iniciar conversaciones temprano con comité estratégico IA y Datos, presentar caso de éxito de Digital Nations

### Riesgo 2: Falta de acceso a Agesic PDI

- **Probabilidad**: Media (30%)
- **Impacto**: Alto
- **Mitigación**: Contactar Agesic en Fase 1, tener fallback (API directa sin PDI)

### Riesgo 3: Integración con VEP falla

- **Probabilidad**: Media (30%)
- **Impacto**: Alto
- **Mitigación**: Tener fallback (registro manual de votos en UDLP → Blockchain L1)

### Riesgo 4: Accuracy de predicciones <85%

- **Probabilidad**: Baja (20%)
- **Impacto**: Medio
- **Mitigación**: Aumentar tamaño de dataset de entrenamiento, optimizar hyperparámetros

### Riesgo 5: Latencia de Blockchain L1 >5s

- **Probabilidad**: Baja (20%)
- **Impacto**: Medio
- **Mitigación**: Optimizar Proof-of-Impact generation, usar batching de transacciones

---

## Próximos Pasos

1. **Fase 1 Inicio**: Semana 1 (2026-11-13)
2. **Microsoft Graph API Setup**: Semana 1-2
3. **Google Workspace Setup**: Semana 3-4
4. **Agesic PDI Integration**: Semana 5-6
5. **UDLP Endpoints Implementation**: Semana 7-8

---

**Roadmap Status**: DRAFT - Aprobación de stakeholder requerida
**Next Milestone**: Fase 1 Kickoff (2026-11-13)
**Owner**: ByeBut Implementation Team
