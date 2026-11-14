# ByeBut AI — Unity Editor Plugin (MVP)

Plugin de Unity Editor (C#) que conecta el editor con **`rust-game-dev-sidecar`**
(`http://127.0.0.1:8090`) para generación de assets, diseño de juegos (GDD) y
traducción de código entre engines.

> ## ⚠️ ESTADO: NO VALIDADO
>
> **Este código NO fue compilado ni probado.** La máquina donde se desarrolló
> **no tiene Unity instalado** y no hay compilador de C#/Unity disponible.
> Fue revisado estáticamente contra los schemas Rust del sidecar y contra la
> API de Unity 2021.3+, pero **puede tener errores de compilación o de
> runtime**. Probalo en un proyecto Unity real antes de usarlo en serio.

---

## Instalación

Requisito previo: `rust-game-dev-sidecar` corriendo en `http://127.0.0.1:8090`
(ver `scripts/setup/start-all-sidecars.ps1` en la raíz del repo ByeBut Remix).

### Opción A — Paquete UPM (recomendada)

1. Copiá la carpeta `unity-plugin/` completa dentro de tu proyecto Unity
   (por ejemplo `<Proyecto>/unity-plugin/`).
2. `Window > Package Manager > + > Add package from disk...` y elegí
   `unity-plugin/package.json`.

### Opción B — Copia directa de assets

Copiá `unity-plugin/Assets/ByebutAI/` dentro de `Assets/` de tu proyecto
(Unity recompila solo al enfocar el editor).

Requisito de Unity: **2021.3 LTS o superior** (usa `UnityWebRequest.Result`,
`await` sobre `TaskCompletionSource`, `EditorWindow` estándar).

---

## Uso

`Window > ByeBut AI` abre el panel principal con tres secciones:

1. **Connection** — URL del sidecar (default `http://127.0.0.1:8090`) + botón
   **Test connection** (`GET /health`).
2. **Assets** — prompt + output type (`image|video`) + format
   (`square|hd|portrait|story|custom`) + quality (`draft|standard|cinematic`).
   Con `custom` aparecen Width/Height. **Generate asset** →
   `POST /api/v1/assets/generate` → decodifica el base64, detecta el formato
   real por magic bytes (PNG `89 50`, JPEG `FF D8`, WebP `RIFF…WEBP`) y guarda
   en `Assets/Byebut/<asset_id8>.<ext>` con `TextureImporter` configurado
   (Sprite mode si marcaste "Import as Sprite"). Muestra tiempo, dimensiones,
   tamaño y **carbon_footprint_g** en el panel.
3. **Design Doc** — concept/genre/platform/audience + Fast →
   `POST /api/v1/game-dev/design` → muestra el markdown, permite guardarlo
   como `.md` en `Assets/Byebut/Docs/` y abrir la ventana dedicada
   `ByebutDesignDocWindow`.
4. **Translate** — source code + source/target language (`csharp|cpp|gdscript`)
   - context + Fast → `POST /api/v1/game-dev/translate` → muestra el código
     traducido + confidence/source/warnings y permite guardarlo con la
     extensión correcta (`.cs`/`.cpp`/`.gd`) en `Assets/Byebut/Scripts/`.

Todo lo generado queda bajo `Assets/Byebut/` (`Docs/`, `Scripts/` para texto).

---

## Endpoints consumidos (schemas reales verificados en el repo)

| Endpoint                          | Request                                                                                 | Response relevante                                                                                                                              |
| --------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                     | —                                                                                       | `{status:"healthy", service, version, port, timestamp}`                                                                                         |
| `POST /api/v1/assets/generate`    | `{prompt, output_type, format, quality, engine:"unity", custom_width?, custom_height?}` | `{success, asset_id, asset_url, asset_data(b64), metadata{width,height,format,size_bytes,carbon_footprint_g,engine,created_at}, error}`         |
| `POST /api/v1/game-dev/design`    | `{prompt, genre, platform, target_audience, fast}`                                      | `{game_design_doc, mechanics[], qa_test_cases[], source, degraded?, cached?}` — **sin** `success`/`error`; errores = HTTP 500 `{"error":"..."}` |
| `POST /api/v1/game-dev/translate` | `{source_code, source_language, target_language, context, fast}`                        | `{translated_code, confidence, warnings[], source, degraded?, cached?}` — idem                                                                  |

Fuente Rust: `rust-game-dev-sidecar/src/api/{assets,intelligence}.rs`,
`src/modules/{game_designer,code_translator}.rs`, `src/main.rs`.

---

## Features

- Panel `Window > ByeBut AI` con test de conexión (`/health`).
- Generación de imágenes → decode base64 → magic-byte detection →
  `AssetDatabase.ImportAsset` + `TextureImporter` (Sprite mode opcional).
- GDD markdown con visor dedicado, metadatos (source/degraded/cached) y
  guardado en `Assets/Byebut/Docs/`.
- Traducción de código con visor dedicado (confidence, warnings, degraded)
  y guardado en `Assets/Byebut/Scripts/` con extensión por lenguaje.
- `fast` flag en design/translate (modelo chico del sidecar).
- Cache hits del sidecar (`"cached": true`) se muestran en la UI.
- JSON via `UnityEngine.JsonUtility` con DTOs `[Serializable]` que matchean
  los structs Rust; el request de assets se construye a mano para omitir
  `custom_width`/`custom_height` (son `Option<u32>` en Rust).

## Limitaciones conocidas (honestas)

- **NO VALIDADO**: sin Unity instalado, cero compilación ni tests reales.
  Los nombres de campos se verificaron contra el Rust, pero la API de Unity
  solo se revisó estáticamente.
- **JSON**: `JsonUtility` no soporta diccionarios; `balance_curves` (JSON
  arbitrario en Rust) se ignora deliberadamente. Campos opcionales ausentes
  (`degraded`) quedan `null` — correcto.
- **Progreso bloqueante**: los endpoints LLM pueden tardar minutos. El
  `await` no congela el editor, pero hay que dejar el panel abierto y se
  muestra `EditorUtility.DisplayProgressBar`. No hay cancelación.
- **`output_type: "video"`**: el saver detecta el formato por magic bytes;
  video (mp4/webm) cae en `.bin` y Unity no lo importa como asset útil.
  Pensado para `image`.
- **WebP/GIF**: detectados pero Unity no los importa nativamente — se
  escriben igual y se loguea warning.
- **Threading**: todo en el main thread (UnityWebRequest); sin async real.
- Store de assets del sidecar es volátil (se pierde al reiniciar el sidecar);
  los binarios ya guardados en `Assets/Byebut/` persisten igual.
- Sin tests, sin CI, sin asmdef (carpeta `Editor/` = editor-only).

## Estructura

```
unity-plugin/
  package.json                 # UPM manifest (com.byebut.ai)
  Packages/manifest.json       # deps mínimas del paquete
  Assets/ByebutAI/Editor/
    ByebutAIPanel.cs           # EditorWindow principal
    ByebutApiClient.cs         # UnityWebRequest + JsonUtility + DTOs
    ByebutAssetSaver.cs        # base64 → bytes → AssetDatabase
    ByebutDesignDoc.cs         # ventana GDD + SaveMarkdown()
    ByebutTranslator.cs        # ventana translate + SaveTranslatedCode()
```

## Roadmap

- [ ] Compilar y testear en Unity 2021.3 LTS real (primer paso obligatorio).
- [ ] EditMode/PlayMode tests del saver (magic bytes) y del cliente (mock HTTP).
- [ ] Progreso no bloqueante real (corutinas + `EditorApplication.update`).
- [ ] Drag & drop del asset generado al Hierarchy / creación de prefab.
- [ ] Batch generation (cola de prompts).
- [ ] Soporte WebP/GIF (conversión vía sidecar o package nativo).
- [ ] Config persistente (EditorPrefs/ScriptableObject) para URL y defaults.
