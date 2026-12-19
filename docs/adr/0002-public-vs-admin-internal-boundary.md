# ADR-0002: Frontera `/dashboard/*` público vs `/admin/internal/*`

- **Estado**: aceptado (vigente desde 2026-11-27)
- **Contexto**: el producto es una plataforma multi-vertical con usuario final (familias, escuelas, empresas, etc.) y herramientas internas de operación del sistema (IDE, monitoring, repairs, generators). Exponer herramientas internas en `/dashboard/*` las haría visibles a usuarios finales y mezclaría superficies de seguridad distintas.
- **Decisión**: `/dashboard/*` es exclusivamente superficie de usuario final (verticales de producto). Las herramientas internas viven en `/admin/internal/*` bajo `checkAdminAccess`, y en `/ide` (uso interno del sistema, nunca expuesto al usuario final). Las rutas viejas `/dashboard/system`, `/dashboard/monitoring`, etc. fueron movidas y hoy `next.config.mjs` las redirige 307 a su equivalente interno.
- **Consecuencias**:
  - Features nuevas de vertical → `/dashboard/<vertical>`; features de operación del sistema → `/admin/internal/*` o `/ide`.
  - No crear rutas `/dashboard/*` nuevas para paneles de diagnóstico, generación de código o monitoreo.
  - El IDE (`/ide`, Monaco, terminal) es interno: nunca linkearlo desde UI pública ni exponer sus endpoints sin auth de admin.
