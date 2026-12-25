> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Railway Deployment Verification

## Fecha: 2026-08-19

## Checklist Completo de Configuración

### ✅ 1. package-lock.json

- **Estado**: Confirmado en el repo
- **Verificación**: `git ls-files` muestra `package-lock.json`
- **Importancia**: Esencial para que Railway instale dependencias consistentemente

### ✅ 2. nixpacks.toml

- **Estado**: Configurado correctamente
- **Contenido**:

  ```toml
  [phases.build]
  cmds = ["npm install"]

  [phases.start]
  cmd = "node --import tsx server/index.ts"

  [variables]
  NODE_ENV = "production"
  PORT = "3002"
  NPM_CONFIG_PRODUCTION = "false"
  NPM_CONFIG_CI = "true"
  ```

- **Variables clave**:
  - `NPM_CONFIG_PRODUCTION = false` - Instala devDependencies
  - `NPM_CONFIG_CI = true` - Evita warnings en CI

### ✅ 3. package.json

- **Estado**: Correcto
- **tsx**: En dependencies (línea 165) - ✅
- **cookie-parser**: En dependencies (línea 136) - ✅
- **Importante**: tsx debe estar en dependencies para Railway

### ✅ 4. Dockerfile

- **Estado**: Simplificado y correcto
- **Contenido clave**:

  ```dockerfile
  COPY package*.json package-lock.json ./
  RUN npm install
  CMD ["node", "--import", "tsx", "server/index.ts"]
  ```

- **wget**: Instalado con `apk add --no-cache wget` para health check

### ✅ 5. Configuraciones Conflictivas

- **railway.json**: Eliminado (no existe)
- **.railway/config.toml**: Eliminado (no existe)
- **Resultado**: Solo nixpacks.toml controla el build

### ✅ 6. .gitignore

- **Estado**: package-lock.json eliminado del ignore
- **Línea 6**: Ya no está `package-lock.json`
- **Resultado**: Railway puede acceder al lock file

## Causa Raíz del Error Anterior

El error `ERR_MODULE_NOT_FOUND: Cannot find package 'cookie-parser'` fue causado por:

1. **package-lock.json estaba en .gitignore** - Railway no tenía acceso al lock file
2. **Sin lock file** - npm install no podía instalar dependencias consistentemente
3. **tsx en devDependencies** - Railway por defecto no instala devDependencies en producción

## Soluciones Aplicadas

1. Eliminar `package-lock.json` de `.gitignore`
2. Mover `tsx` de `devDependencies` a `dependencies`
3. Configurar `nixpacks.toml` con `NPM_CONFIG_PRODUCTION=false`
4. Eliminar configuraciones conflictivas (railway.json, .railway/config.toml)
5. Simplificar Dockerfile a un solo stage

## Próximos Pasos

1. Railway detectará el nuevo commit
2. Build usará nixpacks.toml
3. npm install instalará todas las dependencias
4. El servicio debería iniciar sin errores

## Variables de Entorno Necesarias en Railway

- `DATABASE_URL` - PostgreSQL connection string
- `SUPABASE_URL` - Supabase API URL
- `SUPABASE_ANON_KEY` - Supabase anon key
- `SUPABASE_SERVICE_ROLE_KEY` - Supabase service role key
- `JWT_SECRET` - Secret para JWT
- `REDIS_URL` - Redis connection string (opcional)
- Otras variables según configuración del proyecto
