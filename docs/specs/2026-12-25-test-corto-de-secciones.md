# Test corto de secciones

- **Estado**: draft
- **Modo**: spec
- **Autor**: SpecAgent (DaVinci) — task `spec-blue-check-001` · 2026-12-25

## Objetivo
Implementar un test unitario rápido que verifique la correcta renderización y comportamiento básico de los componentes de “secciones” dentro del dashboard de ByeBut. El test debe ejecutarse en menos de 5 s y no depender de servicios externos (sidecars, bases de datos, APIs externas).

## Contexto y evidencia
- El repositorio es un monorepo que combina Next.js (frontend) y Express (backend) con sidecars en Rust y Python.  
- En el catálogo de rutas se listan los módulos del dashboard, entre ellos `settings`, `wallet`, `video-studio`, etc., pero no existe una sección explícita llamada “secciones”.  
- No hay evidencia de tests existentes para componentes del dashboard en la base de código.  
- Los sidecars disponibles (p.e. `byebut-api`, `byebut-sidecar-core`) pueden ser invocados desde el backend, pero el objetivo es mantener el test aislado del stack completo.

**Supuesto**: Existe un componente React llamado `SectionCard` (o similar) bajo `src/components/SectionCard.tsx` que se usa para renderizar cada bloque del dashboard. Si el nombre difiere, el desarrollador deberá ajustarlo al código real.

## Diseño
### Contratos
| Tipo | Detalle |
|------|---------|
| **Endpoint** (simulado) | No se requiere endpoint real; el test usará el componente directamente. |
| **Tablas/DB** | Ninguna. |
| **Env vars** | Ninguna. El test debe ejecutarse con la configuración por defecto de Next.js. |
| **Sidecars involucrados** | Ninguno. El test será puramente de frontend. |

### Flujo del test
1. Renderizar `SectionCard` con props mínimas (`title`, `description`, `icon`).  
2. Verificar que el título y la descripción aparecen en el DOM.  
3. Simular un click en el botón “Ver más” (si existe) y chequear que se dispara el callback `onOpen`.  
4. Tomar un snapshot del componente para detectar regresiones visuales.

### Herramientas
- **Jest** + **React Testing Library** (ya presentes en el monorepo).  
- **@testing-library/jest-dom** para aserciones de DOM.  
- **ts-jest** para compilar TypeScript en los tests.

## Archivos a tocar
| Ruta | Acción |
|------|--------|
| `src/components/SectionCard.test.tsx` | Nuevo archivo con el test descrito. |
| `jest.config.js` (o `jest.config.ts`) | Asegurarse que incluya `tsx?` en `moduleFileExtensions` y `testMatch

## Objetivo
Crear un test unitario que valide la renderización y la interacción básica del componente `SectionCard` del dashboard, garantizando una ejecución rápida (menos de 5 s) y sin dependencias externas.

---

*Generado por SpecAgent (DaVinci) — task `spec-blue-check-001` · 2026-12-25 00:53*
