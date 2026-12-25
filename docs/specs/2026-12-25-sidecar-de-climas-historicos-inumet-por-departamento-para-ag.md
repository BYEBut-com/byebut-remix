# Sidecar de Climas Históricos INUMET por Departamento para Agro‑Scouting

- **Estado**: draft  
- **Modo**: spec  
- **Autor**: SpecAgent (DaVinci) — task `spec-clima-verif-001` · 2026-12-25  

## Objetivo
Implementar un sidecar que consulte la API pública de INUMET y provea, vía el gateway **byebut-api**, datos climáticos históricos (temperatura, precipitación, humedad, etc.) desglosados por departamento de la República Uruguay. El sidecar será consumido por los módulos de *agro‑scouting* para generar recomendaciones de cultivos y planificar actividades agrícolas.

## Contexto y evidencia
- El monorepo **byebut-remix** incluye varios sidecars escritos en Rust (p.e. `byebut-llm-sidecar`, `byebut-media-sidecar`).  
- Existe la ruta **/agro** dentro del dashboard, lo que indica que la funcionalidad agro está presente.  
- Los *agents* y *services* del repo manejan integración con fuentes externas mediante variables de entorno (p.e. `AGENT_API_KEY`, `BYEBUT_API_URL`).  
- No se encontró en el catálogo un sidecar dedicado a datos climáticos; por lo tanto se asume que debe crearse uno nuevo.  
- INUMET publica datos históricos a través de su API REST (documentación pública). No se dispone de la URL exacta ni de la clave de acceso; se declara como **supuesto** que es accesible mediante `INUMET_API_BASE_URL` y opcionalmente `INUMET_API_KEY`.

## Diseño

### Sidecar nuevo
- **Nombre del servicio**: `byebut-clima-sidecar`  
- **Tipo**: Rust binary expuesto como HTTP server (framework `axum` o similar).  
- **Puerto**: `8095` (asignado libremente dentro del rango de sidecars).  
- **Docker image**: `ghcr.io/byebut/clima-sidecar:latest`.  

### Endpoints del sidecar
| Método | Ruta | Parámetros query | Descripción |
|--------|------|-------------------|-------------|
| GET | `/historico` | `departamento` (string, obligatorio) <br> `fecha_inicio` (ISO‑8601, opcional) <br> `fecha_fin` (ISO‑8601, opcional) | Devuelve un arreglo JSON con registros diarios de: <br> `fecha`, `temp_max`, `temp_min`, `precipitacion`, `humedad_relativa`, `viento_kmh`. |
| GET | `/departamentos` | — | Lista los nombres de los departamentos disponibles según INUMET. |

### Contrato de respuesta (`/historico`)
```json
{
  "departamento": "Canelones",
  "rango": {
    "desde": "2022-01-01",
    "hasta": "2022-12-31"
  },
  "datos": [
    {
      "fecha": "2022-01-01",
      "temp_max": 28.3,
      "temp_min": 17.5,
      "precipitacion": 0.0,
      "humedad_relativa": 72,
      "viento_kmh": 12
    }
    // … más días
  ]
}
```

### Integración con `byebut-api`
- **Endpoint nuevo**: `GET /agro/clima/historico`  
- **Proxy**: el handler en `byebut-api` delega la petición al sidecar mediante HTTP interno (`http://byebut-clima-sidecar:8095/historico`).  
- **Autenticación**: reutiliza el middleware de autenticación existente (p.e. JWT) del API; el sidecar no requiere autenticación propia.  

### Persistencia (opcional)
- **Supuesto**: se almacenará en caché en Redis (`BYEBUT_REDIS_URL`) por 24 h para reducir llamadas a INUMET.  
- **Clave de cache**: `clima:{departamento}:{fecha_inicio}:{fecha_fin}`.

### Variables de entorno requeridas
| Variable | Uso | Valor por defecto / requerido |
|----------|-----|--------------------------------|
| `INUMET_API_BASE_URL` | URL base de la API de INUMET | **obligatorio** (p.e. `https://api.inumet.gub.uy/v1`) |
| `INUMET_API_KEY` | Token de acceso (si la API lo requiere) | **opcional** |
| `CLIMA_SIDECAR_PORT` | Puerto donde escuchará el sidecar | `8095` |
| `CLIMA_CACHE_TTL_SECS` | Tiempo de vida del cache en Redis | `86400` (24 h) |
| `REDIS_URL` | Conexión a Redis (re‑uso de la variable global) | `BYEBUT_REDIS_URL` |

### Dependencias
- **Crates Rust**: `axum`, `reqwest`, `serde`, `serde_json`, `tokio`, `redis`.  
- **Dockerfile** basado en `rust:slim` con multistage build.  

## Archivos a tocar
| Ruta | Acción |
|------|--------|
| `services/byebut-clima-sidecar/` | Nuevo directorio con código Rust, `Cargo.toml`, `Dockerfile`. |
| `src/api/routes/agro.ts` (o equivalente) | Añadir handler `/agro/clima/historico` que proxy al sidecar. |
| `docker-compose.yml` (o `compose.yaml`) | Declarar el nuevo servicio y su red. |
| `k8s/manifests/` (si existe) | Añadir Deployment y Service para `byebut-clima-sidecar`. |
| `.env.example` | Documentar las variables `INUMET_API_BASE_URL`, `INUMET_API_KEY`, `CLIMA_CACHE_TTL_SECS`. |
| `README.md` (sección Agro) | Describir la nueva funcionalidad y ejemplos de uso. |
| `tests/integration/agro_clima.test.ts` | Test de integración (ver sección Criterio de verificación). |

## Criterio de verificación
1. **Test de integración** (`npm run test:integration agro_clima`):
   ```ts
   // solicita datos para Canelones del 2022
   const res = await request(app)
     .get('/agro/clima/historico')
     .query({ departamento: 'Canelones', fecha_inicio: '2022-01-01', fecha_fin: '2022-12-31' })
     .expect(200);
   expect(res.body).toMatchObject({
     departamento: 'Canelones',
     rango: { desde: '2022-01-01', hasta: '2022-12-31' },
     datos: expect.any(Array)
   });
   expect(res.body.datos[0]).toHaveProperty('temp_max');
   ```
2. **Prueba de cache**: repetir la misma petición y verificar que el log del sidecar indique “cache hit”.  
3. **Healthcheck**: `GET http://byebut-clima-sidecar:8095/health` debe responder `200 OK` con `{status:"ok"}`.  
4. **Despliegue local**: `docker compose up -d byebut-clima-sidecar` y ejecutar el test anterior contra la instancia local.  

## Riesgos
- **Rate limiting** de INUMET: si la API tiene cuotas, el cache debe ser robusto.  
- **Formato de datos**: la respuesta de INUMET podría cambiar; se necesita manejo de versiones.  
- **Latencia**: llamadas directas a INUMET pueden tardar >1 s; el timeout del sidecar se fija en 5 s (supuesto).  
- **Seguridad**: exposición accidental del API key; se asegura que la variable solo esté en el contenedor del sidecar.  

## Lentes (wiring / freshness / claims)
- **Wiring**: `byebut-api` → HTTP interno → `byebut-clima-sidecar`.  
- **Freshness**: datos históricos son estáticos; el TTL de 24 h es suficiente para evitar stale data.  
- **Claims**: la spec asume que INUMET permite uso gratuito de datos históricos para fines no comerciales; si la política cambia, será necesario actualizar la licencia.  

## Fuera de alcance
- Implementar visualizaciones de los datos en el dashboard (solo backend).  
- Incluir pronósticos futuros; solo se cubren datos históricos.  
- Soporte para filtros por estación meteorológica (solo por departamento).  

## Próximos pasos
1. Crear el directorio `services/byebut-clima-sidecar` y generar el proyecto Rust.  
2. Implementar los endpoints `/historico` y `/departamentos` con consumo a INUMET.  
3. Añadir el handler en `byebut-api` y los tests de integración.  
4. Configurar Docker/K8s y validar en entorno de staging.  
5. Documentar en README y actualizar el catálogo de servicios.

---

*Generado por SpecAgent (DaVinci) — task `spec-clima-verif-001` · 2026-12-25 01:05*
