# Archivo de Documentación Obsoleta - Agosto 2026

## Fecha de Archivo: 25 de Agosto, 2026

## Razón del Archivo

Estos documentos fueron archivados porque contienen información **incorrecta o desactualizada** que contradice el estado real del código.

### Problema Principal

Los documentos archivados afirmaban que:
- ❌ Web3/Blockchain estaba "desactivado" (`NEXT_PUBLIC_ENABLE_WEB3=false`)
- ❌ Se necesitaba "activar" features que ya estaban activas
- ❌ Existían feature flags que bloqueaban funcionalidad

### Realidad Verificada (Agosto 2026)

Tras validación forense del código:
- ✅ Web3 **siempre estuvo activo** (Web3ConditionalProvider monta Web3Providers sin condiciones)
- ✅ `NEXT_PUBLIC_ENABLE_WEB3` solo se usa para display en `/web3-dev`, NO para condicionales
- ✅ Dashboard NFT (`/dashboard/nft`) completamente funcional (656 líneas)
- ✅ Smart TV (`/tv`) completamente funcional
- ✅ 12+ APIs (NFT, Solana, Smart TV) activas y registradas
- ✅ 9 GitHub Actions workflows activos

### Solo Faltaba

- Navegación visible (links en Header) → **Agregado**
- Variables de entorno documentadas → **Actualizado**
- Documentación precisa del estado real → **STATUS_REAL_AGOSTO_2026.md**

## Documentos Archivados

1. **ACTIVACION_BLOCKCHAIN_PRODUCCION.md**
   - Afirmaba que Web3 estaba desactivado
   - Proponía "activación" innecesaria
   
2. **ACTIVACION_FEATURES_PRODUCCION.md**
   - Similar al anterior
   - Documentaba proceso de activación que no era necesario
   
3. **RESUMEN_ACTIVACION_COMPLETA.md**
   - Resumen de una "activación" que ya había ocurrido
   - Métricas "antes vs después" incorrectas
   
4. **WEB3_PROVIDERS_PLAN.md** (landing-next/docs/)
   - Documentaba feature flag condicional que no existe en el código actual
   - Afirmaba producción = Web3 desactivado

## Lecciones Aprendidas

1. **Siempre validar código antes de documentar**
   - La documentación debe reflejar el código, no las intenciones
   
2. **Feature flags deben ser explícitos**
   - Si existe `NEXT_PUBLIC_ENABLE_WEB3` pero no se usa, hay confusión
   
3. **Documentación como fuente de verdad**
   - Un documento que dice "está desactivado" cuando está activo causa pérdida de tiempo

## Documentación Actual y Correcta

Ver: `STATUS_REAL_AGOSTO_2026.md` en la raíz del proyecto.
