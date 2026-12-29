# Cerul Evaluation for T3 (Video Processing / Turntable)
**Fecha**: 2026-12-29
**Objetivo**: Evaluar cerul-ai/cerul (167★) para uso en turntable generation de modelos 3D.

## Conclusión
**NO USAR** para turntable generation. Cerul es un sistema de búsqueda/indexación de video, no un generador de video desde 3D.

## Qué es Cerul
- CLI para indexar videos locales y hacer búsqueda semántica
- `cerul index ./video.mp4` → indexa con embeddings, transcripción, OCR
- `cerul search "persona poniendo taza"` → busca momentos en videos
- Envía datos a Gemini API (requiere API key)
- Soporta macOS arm64 y Linux x86_64 solamente

## Por qué NO sirve para turntable
1. **Propósito incorrecto**: Cerul indexa videos existentes, no genera nuevos videos desde 3D
2. **Sin capacidad de render 3D**: No tiene motor de render ni rotación de cámara
3. **Dependencia de modelo externo**: Requiere Gemini API key, agrega complejidad innecesaria
4. **Platform lock**: Solo macOS/Linux, no Windows (el usuario está en Windows)

## Enfoque recomendado
Usar FFmpeg directo para turntable:
1. byebut-sculpt-core ya puede renderizar PNG (`render_quad_png_bytes`)
2. Necesitamos rotar la cámara en N ángulos (ej: 36 frames = 10° por frame)
3. FFmpeg combina los frames en MP4: `ffmpeg -framerate 30 -i frame_%03d.png -c:v libx264 -pix_fmt yuv420p output.mp4`

## Recomendación para rust-media-sidecar
Si luego se necesita indexación de renders generados (búsqueda semántica en videos de turntable), considerar cerul como sidecar separado. Para T3 actual, no es necesario.
