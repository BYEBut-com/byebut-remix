# Desvío — auditoría Wave 2 cerrada sin completar acceptance

El contrato se cierra parcialmente por instrucción del usuario antes de implementar o validar todo el recorrido familiar.

- **Evidencia:** `landing-next/src/test/family-integrity.test.ts` falló en los tres casos: no hay rewrite específico de perfiles a Express, `ChildProfileManager` solicita `/api/child-profiles` y un HTTP no exitoso no produce `role="alert"` porque usa perfiles de muestra.
- **Causa:** el consumidor y la configuración proxy no coinciden con la ruta montada en `server/routes/loader.ts`; el componente sustituye el error por datos ficticios.
- **Corrección/revalidación:** no aplicada. El usuario pidió detener exploración adicional y entregar hallazgos; se conserva el test como evidencia y se reporta el arreglo pendiente. No se declara PASS.
