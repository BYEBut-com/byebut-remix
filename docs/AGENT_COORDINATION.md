# Coordinación multi-agente — trabajo paralelo en ByeBut

> Problema: varios agentes (Devin, Windsurf, subagentes internos, otras
> sesiones de chat) trabajan el mismo repo a la vez. Este doc define las
> reglas para que no se bloqueen entre sí.

## Los 3 cuellos de botella reales (y sus soluciones)

### 1. Puerto — dos procesos NO pueden escuchar el mismo puerto

No es limitación del código, es del OS. Opciones en orden de preferencia:

| Estrategia                     | Cómo                                                                                                                                                                           | Cuándo usarla                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| **Puerto por instancia**       | `PORT`/`RUST_SIDECAR_PORT`/etc. = default + offset (8087→8088→8089). Cada sidecar ya lee su env de puerto.                                                                     | Default para dev local y tests.                                      |
| **Puerto efímero + discovery** | Bind a `:0` (el OS asigna puerto libre) y registrar el puerto real en un archivo (`.run/<service>.port`) o endpoint `GET /discovery`. Quien necesita hablarle lee el registro. | Servicios que se levantan/bajan dinámicamente (subagentes, workers). |
| **Gateway único**              | Un solo proceso dueño del puerto público proxea a workers en puertos efímeros.                                                                                                 | Producción — es el patrón Express→sidecars que ya existe.            |

`SO_REUSEPORT` existe pero **solo Linux** — en Windows no aplica.

**Regla**: nunca hardcodear `:8087` en tests/scripts — leer de env o del
archivo de discovery.

### 2. Build lock de cargo — `target/` compartido serializa

`cargo build` toma un file lock sobre `target/`: dos builds concurrentes se
serializan ("Blocking waiting for file lock"). Opciones:

- **Modelo recomendado (delegación)**: los agentes escriben código en
  **archivos disjuntos** y NO buildean; UN solo build+test serial al final
  de la integración. Paralelismo real sin locks ni doble compilación.
- **`CARGO_TARGET_DIR=target-<agente>`**: build dirs separados — funciona
  pero cada uno compila el workspace entero (~10+ min c/u en este repo).
  Usar solo si el agente necesita iterar build-test en su propio scope.
- **El `.exe` bloqueado en Windows**: un binario corriendo no se puede
  sobreescribir — el agente que rebuildeo debe primero matar el proceso
  del puerto (`netstat -ano | grep :8087` → `taskkill //PID`).

### 3. SQLite — WAL aguanta concurrencia moderada

- `journal_mode=WAL` (ya seteado en `factcheck_store`): lectores
  concurrentes + UN escritor a la vez.
- `busy_timeout` (agregar si hay contención): `PRAGMA busy_timeout=5000`.
- Si dos agentes escriben la MISMA db seguido, igual se serializan los
  writes — es correcto, solo esperá el lock (WAL lo maneja).
- Alternativa para workers paralelos: DB separada por agente
  (`BYEBUT_FACTCHECK_DB=factcheck-<agente>.db`) mergeada después.

## Regla de oro para delegar

**Un archivo, un dueño.** Antes de spawnear agentes paralelos, particionar
por paths disjuntos:

```
Agente A → rust-prediction-sidecar/src/prediction_modules/factcheck.rs
Agente B → landing-next/src/app/factcheck/*
Yo       → integración, cargo build, tests en vivo, docs, battery
```

- Solapamiento de archivos = merge manual doloroso. Evitar.
- Tests en vivo contra el MISMO puerto también se pisan → un solo runner
  de verificación al final, o puertos distintos por agente.
- Cada agente reporta: archivos tocados, verificación hecha, pendientes.

## Checklist para lanzar trabajo paralelo

- [ ] ¿Los scopes tocan archivos disjuntos? Si no, serializar.
- [ ] ¿Quién buildea? (uno solo, al final — salvo CARGO_TARGET_DIR separado)
- [ ] ¿Puerto de prueba? (distinto por agente o un solo runner final)
- [ ] ¿DB compartida? (WAL + busy_timeout, o DB separada por agente)
- [ ] ¿El agente necesita exec/curl? (background subagents: tools no
      aprobadas se auto-deniegan — dar scope realista)
