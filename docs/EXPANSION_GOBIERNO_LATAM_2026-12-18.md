# Estrategia de Expansión Gobierno & LATAM — 2026-12-18

> Doc de arquitectura para el frente FASE 5 (decisiones del usuario).
> No es un plan de ejecución — es el mapa verificado de qué existe, qué
> encaja en cada mercado y qué falta decidir. Fontes: disco +
> `docs/AUDITORIA_ESTRATEGICA_EXTERNA_2026-12-17.md` + `docs/IP_REGISTRY_INDEX.md`.

---

## 1. Inventario de activos reutilizables (verificado en disco)

| Activo | Estado | Relevancia govtech |
|---|---|---|
| Vertical `/dashboard/government` (TierBHub) | ✅ live | Programas públicos, transparencia, reportes ESG |
| `GET /api/v1/predictions/accuracy` + `/accuracy` | ✅ público, datos reales (Brier/ECE por dominio) | **Transparencia algorítmica** — prueba pública de calibración, diferencial fuerte vs. cajas negras |
| Fact-checker B2B (`/factcheck`, capability gate patentable) | ✅ | Verificación de discurso público / desinformación institucional |
| Motor de Tasación API (OpenAPI público, keys `bb_*`) | ✅ | Evaluación de proyectos de inversión pública (típico en LATAM: APPs, PPPs) |
| L1 anchoring / verifiable credentials (IP #1, #13, NERVIO ownership) | ✅ patent pending | Auditoría inmutable de decisiones automatizadas — exigencia creciente en gobierno digital |
| `Educational Sovereign Sentinel` (IP #13) | ✅ patent pending | **Ceibal directo**: soberanía educativa, IA local-first en aulas |
| Compliance: 12 docs legales, consent flows, PrivacyCenter | ✅ frontend / ⚠️ backend parcial | Requisito base para contratación pública |
| IP Registry: 29 innovaciones, 100+ claims | ✅ trade secret + patent pending | Portafolio defensivo listo para licenciamiento institucional |

## 2. Mapa por mercado

### Uruguay (home market — empezar acá)

- **Ceibal**: el Sentinel (IP #13) es el activo más alineado — IA educativa soberana, local-first, sin dependencia de nube extranjera. Ángulo: piloto en liceo/UTU con métricas de accuracy pública como evidencia.
- **AGESIC / gub.uy**: el stack de credenciales verificables + audit trail L1 encaja con la estrategia de gobierno digital uruguaya (ya referente regional en firma electrónica y datos abiertos).
- **LATU / industria**: motor de tasación + efficiency engine (BEDS-2026 TV) aplican a certificación/metrología industrial.
- **Marco legal local**: Ley 18.331 (protección datos), Decreto 64/020 (gobierno digital), Agesic como referente. El DPA + risk-disclosure ya publicados son base; falta revisar requerimientos de contratación pública (OCS / convenios marco Agesic).

### Argentina

- **Compra pública**: COMPR.AR / Argentina Compra — licenciamiento por convenio marco es el canal realista. Requisito típico: certificación ISO 27001 o equivalente + antecedentes. Gap: no hay ISO hoy.
- **Datos / AAIP**: alineado con Ley 25.326; el PrivacyCenter existente cubre base, falta data residency si exigen servidores locales (gap de arquitectura: hoy Supabase/Railway externa → decisión de deployment soberano).
- **Educación**: jurisdicción provincial — cada provincia es un deal separado; Sentinel aplica igual que Ceibal pero sin canal central.

### Brasil

- **LGPD**: el PrivacyCenter + consent registry cubren base legal; falta DPIA documentado y DPO designado (requisito formal LGPD).
- **Gobierno**: compras vía ComprasNet/PNCP; programas como PNLD (libros didácticos) y edtech gubernamental. Mayor mercado de la región pero mayor competencia (y empresas locales con lobby).
- **Realidad**: Brasil tiene muchos players govtech (Serpro, etc.) — entrar como proveedor de capa de IA/predicción, no como plataforma completa.

### Paraguay

- **Mercado chico pero desatendido**: menor competencia govtech, gobierno centralizado (STP/MITIC). Plan Ceibal paraguayo existe ( One Laptop per Child derivado ) — mismo ángulo Sentinel.
- **Marco**: Ley 1682/2001 protección datos (débil vs LGPD) — menor fricción legal, pero también menor presupuesto.

### LATAM general / expansión global

- **El wedge honesto**: no vender "plataforma multi-vertical" a gobiernos — vender UN caso de uso medible: accuracy pública del oráculo + audit trail inmutable + fact-checking institucional. Eso es lo que ningún competidor regional puede mostrar con datos reales.
- **Canal multilateral**: BID Lab, CAF, GAFI-agro (para agro vertical), UNESCO/UNICEF para educación — funding no-dilutivo que paga pilotos.
- **Riesgo**: ciclos de venta pública 12-24 meses; sin revenue near-term. Por eso va como FASE 5 paralela, no como camino crítico de MRR (eso sigue siendo T2 factcheck/tasacion B2B).

## 3. Patentes — qué claims apuntan a gobierno

Del `IP_REGISTRY_INDEX` (~29 innovaciones), las directamente citables en propuesta govtech:

- **#1 ByeBut Chain** — anchoring inmutable de outputs (auditabilidad de decisiones IA).
- **#13 Educational Sovereign Sentinel** — soberanía de datos educativos, IA local-first.
- **#23+ NERVIO ownership/lease/epoch** — governance de agentes autónomos con leases (control humano exigible por Estado).
- **Vault Merkle TSA / Generational Hash Chain** — sellado temporal verificable de evidencias.
- **Viability Oracle + Brier/ECE público** — calibración continua auto-declarada on-chain (nota del audit: nadie publica esto operativamente — candidato a patente separado, ver `AUDITORIA_ESTRATEGICA_EXTERNA` §7).

**Acción pendiente (👤 humano + agente)**: consolidar provisional patents en las 3-5 claims con fecha más fuerte para el pitch institucional; el `Autonomous Patent Forge` (IP #14) puede asistirt pero la firma ante INPI/USPTO es humana.

## 4. Legal — gaps bloqueantes para venta pública

De `LEGAL_COMPLIANCE_STATUS.md`:

- ✅ 12 documentos legales, consent flows, PrivacyCenter UI, DPA/risk-disclosure publicados.
- ⚠️ **Backend de consentimiento incompleto**: faltan columnas `ip_address`, `user_agent`, `document_hash`, `verification_method`, `email_verified` en `user_consents` — sin registro verificable de consentimiento, un pliego público puede observarlo.
- ⚠️ **Data residency**: hoy Supabase/Railway externa; Argentina/Brasil pueden exigir procesamiento local para datos ciudadanos → definir oferta "sovereign tier" (deploy dedicado por país) — decisión de arquitectura + costo.
- ⚠️ **ISO 27001 / SOC2**: ausentes; son filtro típico de compra pública. Alternativa LATAM: ISO 27001 no siempre exigido en Py/Paraguay — empezar por mercados de menor barrera.
- ⚠️ **Launch gate del token $BYE**: `blocked` en VALUATION_CURRENT — cualquier narrativa govtech debe separar 100% la propuesta institucional del token (doc ya lo recomienda: sección "experimental — legal review" separada).

## 5. Decisiones que necesito del usuario (🧭)

1. **Orden de mercados**: ¿UY primero (Ceibal/AGESIC, home turf, menor fricción) o AR/BR por tamaño? Mi recomendación: UY piloto → PY segundo (ambos planes Ceibal-derivados) → AR/BR solo vía funding multilateral.
2. **Wedge de entrada**: ¿Sentinel educativo (Ceibal) o accuracy+audit trail como "capa de transparencia" transversal? El segundo vende más rápido (no requiere hardware/aulas), el primero tiene moat más defensible (IP #13).
3. **Sovereign tier**: ¿invertir en deploy dedicado por país (costo) o quedarse en nube compartida y aceptar limitación de mercados?
4. **Patentes**: ¿priorizar filing provisional de las 3-5 claims govtech o seguir trade-secret? Filing da fecha cierta (defensivo ante licitaciones que piden "patente pendiente").
5. **Equipo legal**: presupuesto para revisión profesional de ToS/DPA antes del primer contrato público — hoy los docs son operativos, no auditados por abogado.

## 6. Qué puedo ejecutar yo sin decisiones

- Borrador de "one-pager institucional" (ES) para Agesic/Ministerio de Educación: problema → solución → accuracy pública como evidencia → pilot propuesto → IP relevante. Base para cualquier reunión.
- Checklist de pliego tipo (requisitos habituales COMPR.AR/CEIBAL/OCP): qué docs del repo ya responden cada punto.
- Migración SQL del consent registry (columnas faltantes) — backend, no requiere decisión.
- Separar docs de token en sección experimental (audit A2) — docs only.
