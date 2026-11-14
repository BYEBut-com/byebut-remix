# 🧩 ByeBut AI — Godot Addon (MVP)

Plugin de Godot 4.x que conecta el editor con **rust-game-dev-sidecar** (:8090):
generación de assets con Sovereign Render (DPG), todo local y carbon-aware.

## Qué hace

Panel inferior **"ByeBut AI"** con 4 tabs sobre rust-game-dev-sidecar (:8090):

| Tab            | Endpoint                            | Resultado                                                    |
| -------------- | ----------------------------------- | ------------------------------------------------------------ |
| **Assets**     | `POST /api/v1/assets/generate`      | Asset base64 → `res://byebut_assets/` + `carbon_footprint_g` |
| **Design Doc** | `POST /api/v1/game-dev/design`      | GDD en Markdown → guardar como `.md` en `res://byebut_docs/` |
| **Translate**  | `POST /api/v1/game-dev/translate`   | C#/C++/GDScript vía qwen2.5-coder → guardar como `.gd`       |
| **History**    | `GET /api/v1/game-dev/history[...]` | Últimas 20 generaciones con restore de design/translate      |

- Checkbox **Fast** en Design/Translate → modelo chico (~segundos) vs
  modelo grande (~minutos en CPU, más calidad).
- Log HTTP en vivo + estado con `source`/`degraded`/`confidence` del sidecar.

### Asset-aware prompting

Los tabs **Design Doc** y **Translate** envían automáticamente el campo
`asset_context` (hasta 10 assets locales de la galería, formato
`"<prompt> (asset_id: <id8>, res://byebut_assets/<id8>.<ext>)"`) para que el
LLM referencie assets que **ya existen** en vez de inventar rutas. Si la
galería no tiene assets locales, el campo se omite y el sidecar funciona
igual.

## Features extra (v2)

### Galería de assets (tab Assets)

- **Galería en grilla** con los assets generados en la sesión + los del
  **manifest histórico** del sidecar (`GET /api/v1/assets/manifest`, botón
  "🗂 Cargar manifest").
- Cada thumbnail es **arrastrable** a la escena (mismo mecanismo `type:"files"`
  que el preview principal → crea `Sprite2D`). Los assets que no existen en
  `res://` local muestran placeholder **☁** ("generado en otra sesión").
- **Click** en un thumbnail → preview grande en el panel principal.
- **Click derecho** o botón **ℹ Info** → diálogo con todos los campos
  (prompt completo, provider, carbon, tiempos, formato, tamaño).

### Style anchor + consistencia de paleta

- Campo **"Estilo (se agrega al prompt)"** — se prefija al prompt final
  (`estilo, prompt`) para mantener coherencia visual entre assets.
- Checkbox **"Verificar consistencia"** — tras generar, llama a
  `POST /api/v1/game-dev/consistency/palette` comparando la paleta del
  asset nuevo contra el primer asset local de la galería. Muestra
  `score` + `verdict` (`consistent` / `similar` / `drift`) en el status.

### Historial de generaciones (undo mental)

- Tab **History** (o botones "🕘 Historial" en Assets/Design/Translate) lista
  las últimas 20 entradas de `GET /api/v1/game-dev/history` con filtro por tipo.
- Click en una entrada **design/translate** → `GET /history/{id}` → diálogo
  con el `response_text` completo y botón **Restaurar** que vuelca el texto
  en `_d_out` / `_t_out`.
- Entradas **asset** → solo metadata (el binario no se restaura).

> ⚠️ Los endpoints de manifest/history/consistency son **tolerantes a 404**:
> si el sidecar no los implementa todavía, el panel muestra el error HTTP en
> el status y sigue funcionando el resto.

> ⚠️ **Calidad del tier Fast (verificado E2E 2026-11-13)**: el modelo chico
> (`qwen2.5:1.5b-instruct`) sirve para borradores y GDDs, pero su código
> traducido es mediocre (ej: `extends Character` en vez de `CharacterBody2D`,
> APIs incorrectas). **Para traducción de código real, dejar Fast destildado**
> → usa `qwen2.5-coder:7b` (~27s en CPU, salida correcta).

## Install

1. Copiar `byebut_ai/` a `res://addons/byebut_ai/` en tu proyecto Godot.
2. `Project > Project Settings > Plugins` → activar **ByeBut AI**.
3. Asegurar que el sidecar esté corriendo:
   ```powershell
   .\scripts\setup\start-all-sidecars.ps1   # levanta :8090, :8083, etc.
   ```
4. Abrir el panel inferior **ByeBut AI**, escribir un prompt y **Generar**.

## Config

- Project Setting `byebut/sidecar_url` (default `http://127.0.0.1:8090`),
  o editar el campo "Sidecar" del panel directamente.

## Endpoints que usa

| Endpoint                                    | Uso                                                               |
| ------------------------------------------- | ----------------------------------------------------------------- |
| `POST /api/v1/assets/generate`              | Generación de assets (Sovereign Render vía media-sidecar:8083)    |
| `POST /api/v1/game-dev/design`              | GDD vía LLM (Ollama local) + `asset_context` opcional             |
| `POST /api/v1/game-dev/translate`           | C#/C++/GDScript vía LLM (Ollama local) + `asset_context` opcional |
| `GET /api/v1/assets/manifest`               | Galería histórica de assets                                       |
| `GET /api/v1/game-dev/history?type=&limit=` | Lista de generaciones pasadas                                     |
| `GET /api/v1/game-dev/history/{id}`         | Detalle con `response_text` (design/translate)                    |
| `POST /api/v1/game-dev/consistency/palette` | Score de consistencia de paleta                                   |

## Roadmap del plugin

- [x] Tabs: Assets / Design Doc / Code Translate / History
- [x] Drag & drop del asset generado a la escena (preview + thumbnails de galería)
- [ ] Integración FFI nativa (`byebut-game-dev-sdk.dll`) sin HTTP
- [ ] Godot 3.x fallback (GDScript 2.x)
- [ ] Publicación en Godot Asset Library

## Notas honestas

- La generación depende de **rust-media-sidecar:8083** (DPG engine). Si no
  está corriendo, el endpoint devuelve `success:false` — el panel lo muestra.
- Assets de video quedan como data binaria; el MVP guarda imágenes
  (png/jpg/webp detectados por magic bytes del base64).
- El learning de cada generación alimenta `game_dev_learning.jsonl` →
  fine-tune futuro de `byebut-mistral`.
