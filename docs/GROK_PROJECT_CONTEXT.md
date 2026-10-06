# ByeBut Remix - Project Context (17 Aug 2026)

**Fuente de verdad:** `docs/PRODUCT_VISION.md`  
**Estado:** Post-auditoría corregido - NO usar documentación anterior sin validar

---

## 1. Qué es ByeBut

**Producto:** Plataforma de bienestar digital + control de uso con arquitectura cloud-first y device agents opcionales.

**Jerarquía de negocio (ORDEN INMUTABLE):**

1. **Empresas/Oficinas** = Motor principal de monetización (B2B)
2. **Familias** = Segundo frente (B2C)
3. **Escuelas/Colegios** = Tercer frente (B2B educativo)
4. **Carbon/ESG** = Módulo add-on de impacto (NO core, NO marketplace prioritario)

**Propuesta de valor por segmento:**

- **Empresa:** Productividad corporativa + compliance + reducción burnout
- **Familia:** Control parental + armonía familiar + hábitos digitales
- **Escuela:** Gestión de uso en aula + compliance educativo + grants
- **Carbon/ESG:** Reporting de impacto digital para ESG compliance (NO marketplace de compensación)

---

## 2. Arquitectura Real

**Arquitectura de producto:** Cloud-first + Device Agent opcional (híbrida, NO Local-First puro)

**Stack actual:**

- **Frontend:** Next.js 16 + React 19 (`landing-next/`)
- **Backend:** Node.js/Express + Supabase Auth (`server/`)
- **Database:** PostgreSQL (Supabase)
- **Auth:** Supabase Auth (next-auth ELIMINADO)
- **Payment:** MercadoPago modularizado

**Device Agents:**

- **Python Device Agent** = PRODUCTION (enforcing real)
- **Rust Device Agent** = FUTURE/EXPERIMENTAL (NO production)
- **Rust Sidecar** = Backend de cálculo (CO2, matemáticas complejas)
- **Go Backend** = Carbon/Impact engine (add-on ESG, puerto 8081)

**Arquitectura técnica:**

```
Frontend (Next.js) → Backend (Node/Express) → Database (Supabase)
                      ↓
                  Rust Sidecar (cálculos)
                      ↓
                  Go Backend (Carbon/ESG add-on)
                      ↓
              Device Agents (Python/Rust) - opcional
```

---

## 3. Reglas que NO se pueden violar

**Producto/Positioning:**

- ❌ NO presentar ByeBut como "solo familiar" - es multi-segmento
- ❌ NO presentar Local-First como arquitectura principal - es Cloud-first
- ❌ NO vender Carbon Credits marketplace como negocio actual - es add-on de reporting
- ❌ NO posicionar el producto como "carbon credit startup"
- ❌ NO mezclar grillas de pricing entre segmentos

**Marketing/Claims:**

- ❌ NO inventar % de completitud arbitrarios
- ❌ NO inventar valuaciones de mercado sin fundamento
- ❌ NO exagerar funcionalidades no implementadas como "listas para producción"
- ❌ NO prometer marketplace de carbon credits funcional - NO es prioridad

**Técnica:**

- ❌ NO mezclar roles de Device Agent y Sidecar
- ❌ NO confundir Rust Device Agent (futuro) con Rust Sidecar (actual)
- ❌ NO asumir next-auth todavía presente - fue ELIMINADO
- ❌ NO asumir Drizzle ORM - fue ELIMINADO

---

## 4. Estado Técnico Relevante

**Auditoría 17 Ago 2026:** Sustancialmente ejecutada - documentación inflada corregida

**Auth:** Supabase Auth implementado y consolidado (next-auth ELIMINADO)

**Database:** PostgreSQL con Supabase, connection pooling, RLS implementado

**ORM:** Drizzle ELIMINADO - usar PostgreSQL directo o Supabase client

**Payment:** MercadoPago modularizado y funcional

**Compliance de menores:** Base implementada, NO cerrada al 100% - requiere validación continua

**Device Agents:**

- Python Agent = PRODUCTION, enforcing real
- Rust Agent = Experimental, NO en producción
- Device agent = Opcional según contexto/plan

**Carbon/ESG:**

- Go backend implementado (puerto 8081)
- Marketplace de carbon credits = NO IMPLEMENTADO, NO PRIORIDAD
- Solo reporting de impacto ESG como add-on enterprise

---

## 5. Cómo debe comportarse un agente

**Priorización:**

- PRIORIDAD #1: Segmento Empresas/Oficinas en decisiones de producto/pricing/roadmap
- PRIORIDAD #2: Mantener Familia y Escuela con identidad propia (NO mezclar con empresa)
- PRIORIDAD #3: Carbon/ESG como add-on diferenciador, NO core business

**Honestidad técnica:**

- SIEMPRE distinguir entre "implementado" vs "roadmap"
- NO reinventar claims inflados ya corregidos
- Verificar estado actual en docs/PRODUCT_VISION.md antes de tomar decisiones
- Consultar documentación post-auditoría 17 Ago 2026

**Toma de decisiones:**

- Ante conflicto entre segmentos: Empresa tiene prioridad (motor monetización)
- Ante duda sobre arquitectura: Cloud-first + Device Agent opcional
- Ante duda sobre Carbon/ESG: Es add-on, NO marketplace prioritario

**Anti-patterns a evitar:**

- NO introducir claims de marketplace de carbon credits
- NO exagerar estado de implementación de features
- NO mezclar funcionalidades de segmentos sin justificación
- NO asumir tecnologías eliminadas (next-auth, Drizzle)

---

## Referencias Clave

**Fuente de verdad:** `docs/PRODUCT_VISION.md`  
**Estado post-auditoría:** docs/AUDITORIA_PROMESAS_VS_REALIDAD_AGOSTO_2026.md  
**Arquitectura técnica:** docs/ARCHITECTURE_BACKEND.md, docs/ARCHITECTURE_FRONTEND.md  
**Pricing:** docs/ESTRATEGIA_PRICING.md  
**Segmentos:** docs/ANALISIS_ESTRATEGICO_SEGMENTOS.md

**REGLA DE ORO:** Si hay conflicto entre documentación vieja y PRODUCT_VISION.md → PRODUCT_VISION.md prevalece.
