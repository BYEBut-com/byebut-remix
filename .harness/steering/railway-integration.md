# Railway deployment - compatibility pointer

Esta guia reemplaza una configuracion fechada que contenia credenciales y afirmaciones de deployment no verificadas. No es una fuente de verdad independiente.

- Consulta `AGENTS.md` para las opciones de hosting actualmente documentadas.
- Inspecciona los workflows activos bajo `.github/workflows/` y `railway.toml` antes de afirmar que un servicio o deploy automatico esta configurado.
- Usa `.env.example` solo para nombres de variables. Los valores viven en el gestor de secretos correspondiente; nunca copies tokens, URLs firmadas ni valores de `.env` a docs, prompts o logs.
- No afirmes costos, servicios activos, estado de producción o deploy automático sin evidencia actual del proveedor y del workflow ejecutable.
