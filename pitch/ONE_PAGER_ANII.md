# ByeBut Remix - One-Pager ANII

**Fecha:** Julio 2026  
**Solicitante:** ByeBut  
**Categoría:** Innovación Digital / EdTech / Privacidad

---

## Resumen Ejecutivo

**ByeBut Remix** es una plataforma de bienestar digital familiar **LocalFirst** que invierte el modelo de las soluciones tradicionales de control parental: los datos de actividad de los menores **permanecen en los dispositivos de la familia**, no en servidores centralizados.

**Problema:** Plataformas como Qustodio, Bark y Google Family Link procesan y almacenan datos sensibles de menores en la nube, creando archivos históricos de su infancia digital bajo control de terceros.

**Solución:** Arquitectura LocalFirst + E2E encryption que garantiza privacidad por diseño, cumplimiento normativo real (GDPR, COPPA, Ley uruguaya 18.331) y soberanía de datos para las familias.

**Mercado objetivo:**

- **B2C:** Familias conscientes de privacidad (Early adopters: 5-10% del mercado, ~200K familias en Uruguay)
- **B2G:** Plan Ceibal, instituciones educativas públicas
- **B2B:** Empresas con programas de bienestar familiar, seguros de vida

**Diferenciación técnica:**

- Sincronización P2P cifrada (relay ciego en Rust)
- Worker de alto rendimiento para análisis local (sentiment, CO₂, ergonomía)
- Sin rastreo, sin trackers, sin procesamiento centralizado de datos de menores

**Tracción:**

- MVP funcional (frontend React + backend Node.js + sidecar Rust)
- Arquitectura auditada y documentada
- Roadmap de 6 semanas para deployment en producción

---

## Impacto Esperado

### Social

- **Protección de menores:** Datos sensibles no salen del entorno familiar
- **Educación digital:** Gamificación de hábitos saludables (XP, CO₂ savings, time well spent)
- **Inclusión:** Compatible con Plan Ceibal, accesible para familias uruguayas

### Económico

- **Empleo calificado:** 3-5 desarrolladores especializados (Rust, React, E2E crypto)
- **Exportación de servicios:** Modelo replicable regionalmente (Argentina, Chile, Colombia)
- **Partnerships:** Integración con seguros de vida (descuentos por hábitos saludables)

### Tecnológico

- **Innovación en privacidad:** Protocolo de relay ciego con seguridad enterprise
- **Referencia regional:** Uruguay como hub de tecnología respetuosa de privacidad
- **Transferencia de conocimiento:** Colaboración con FING/Udelar en criptografía aplicada

---

## Financiamiento Solicitado

**Monto:** USD 50,000 - 80,000  
**Plazo:** 12 meses  
**Destino:**

1. **Desarrollo técnico (60%)**
   - Relay ciego en Rust (blind_relay.rs) - 3 meses
   - E2E encryption entre dispositivos - 2 meses
   - Backend Node.js + PostgreSQL - 2 meses
   - Testing y auditoría de seguridad - 2 meses

2. **Compliance y legal (20%)**
   - Asesoría legal especializada (GDPR, COPPA, Ley 18.331)
   - Redacción definitiva de T&C y Política de Privacidad
   - Proceso de consentimiento parental documentado

3. **Go-to-market (20%)**
   - Landing page y materiales de comunicación
   - Piloto con 50 familias (beta cerrada)
   - Presentación a Plan Ceibal y aseguradoras

---

## Equipo

**Founder/Tech Lead:** [Nombre]

- Background: [Experiencia relevante en desarrollo, privacidad o EdTech]

**Advisors:**

- **Privacidad:** Experto en GDPR/COPPA
- **Educación:** Ex-integrante Plan Ceibal o docente de secundaria
- **Técnico:** Desarrollador Rust con experiencia en criptografía

---

## Roadmap

### Fase 1: MVP Deployable (Meses 1-2)

- Backend Node.js + PostgreSQL (Railway/Supabase)
- Frontend React desplegado (Vercel)
- Rust sidecar funcional (curfew + CO₂)
- Autenticación JWT + bcrypt

### Fase 2: LocalFirst Core (Meses 3-5)

- Relay ciego en Rust
- E2E encryption entre 2 dispositivos
- Demo "tus datos están en tu dispositivo"
- Documentación técnica para auditores

### Fase 3: Piloto y Validación (Meses 6-12)

- Beta cerrada con 50 familias
- Iteración basada en feedback
- Presentación formal a Plan Ceibal
- Métricas: NPS, adoption rate, churn

---

## Métricas de Éxito

**Técnicas:**

- ✅ 100% de datos de menores cifrados E2E
- ✅ 0% de acceso a contenido sensible por parte de ByeBut
- ✅ Relay ciego auditado por terceros

**Negocio:**

- 500 familias activas en 12 meses
- NPS > 50
- Piloto con al menos 1 institución educativa

**Impacto:**

- 80% de usuarios reportan mayor confianza vs soluciones cloud
- 1 paper académico sobre arquitectura LocalFirst en control parental
- Cobertura en medios especializados en privacidad (Privacy International, EFF)

---

## Contacto

**Email:** [contacto@byebut.com]  
**Web:** [www.byebut.com]  
**Repositorio (documentación pública):** [github.com/byebut/docs]

**Nota:** Toda la arquitectura técnica está documentada y disponible para revisión por parte del comité evaluador.

---

**Anexos:**

- ARQUITECTURA_LOCALFIRST_TECNICA.md (especificación completa)
- POSICIONAMIENTO_VS_COMPETENCIA.md (análisis de mercado)
- HOJA_DE_RUTA_Y_DEUDA_TECNICA.md (plan detallado 3 sprints)
