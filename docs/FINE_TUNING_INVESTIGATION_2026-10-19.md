# Investigación: Fine-Tuning de Mistral 7B con Ollama/llama.cpp

**Fecha**: 2026-10-19
**Objetivo**: Crear `bye-but-fine-tuned:7b` usando dataset `byebut_code_dataset.jsonl` (577 entradas)
**Modelo base**: `mistral:7b-instruct-q4_K_M` (Ollama)

---

## RESUMEN EJECUTIVO

### Respuestas a las preguntas de investigación:

1. **¿Ollama soporta fine-tuning nativo o necesita llama.cpp?**
   - **Ollama NO tiene fine-tuning nativo**. Ollama es un runtime de inferencia, no de entrenamiento.
   - **Ollama SÍ soporta cargar LoRA adapters** mediante la instrucción `ADAPTER` en el Modelfile.
   - El fine-tuning debe hacerse con herramientas externas (Unsloth, llama.cpp, etc.) y luego convertir el resultado a formato compatible con Ollama.

2. **Si usa llama.cpp, cómo generar LoRA desde dataset JSONL?**
   - **llama.cpp tiene `finetune-lora`** (nuevo, desde 2024) que puede entrenar LoRA directamente desde JSONL.
   - **Formato requerido**: JSONL con campo `messages` (formato chat):
     ```json
     {
       "messages": [
         { "role": "user", "content": "..." },
         { "role": "assistant", "content": "..." }
       ]
     }
     ```
   - **Comando**:
     ```bash
     llama-finetune-lora -m model.gguf -f dataset.jsonl --lora-out adapter.gguf --assistant-loss-only
     ```
   - **PROBLEMA**: Entrenamiento en CPU es extremadamente lento (~4 días para 1000 iteraciones en 7B model).

3. **Cómo crear Modelfile con ADAPTER para cargar LoRA?**
   - **Sintaxis**:
     ```dockerfile
     FROM mistral:7b-instruct-q4_K_M
     ADAPTER ./path/to/adapter.gguf
     ```
   - **Formatos soportados**: GGUF y Safetensors (desde septiembre 2024, GGLA deprecado).
   - **Restricción**: El adapter debe haber sido entrenado sobre el mismo modelo base.

4. **Comandos exactos para fine-tuning (PowerShell scripts para Windows)**
   - Script creado: `scripts/fine_tune_ollama.ps1`
   - Soporta dos métodos:
     - **Unsloth (recomendado)**: GPU, ~1-2 horas para 577 entradas
     - **llama.cpp finetune-lora**: CPU, ~4 días para 1000 iteraciones

5. **Tiempo estimado con dataset de 1000 entradas**
   - **Con GPU (Unsloth QLoRA)**: ~2-3 horas
   - **Con CPU (llama.cpp)**: ~4-7 días (no práctico)
   - **VRAM requerida**:
     - QLoRA (4-bit): 5 GB mínimo
     - LoRA (16-bit): 19 GB mínimo

---

## MÉTODO RECOMENDADO: Unsloth → GGUF → Ollama

### Flujo completo:

```
1. Dataset (Alpaca format)
   ↓
2. Convertir a ChatML (messages format)
   ↓
3. Fine-tuning con Unsloth (GPU)
   ↓
4. Exportar LoRA (Safetensors)
   ↓
5. Convertir a GGUF (convert_lora_to_gguf.py)
   ↓
6. Crear Modelfile con ADAPTER
   ↓
7. ollama create bye-but-fine-tuned:7b
```

### Ventajas:

- ✅ Tiempo razonable (1-3 horas)
- ✅ VRAM accesible (5 GB con QLoRA)
- ✅ Resultados de alta calidad
- ✅ Compatible con Ollama vía GGUF

### Desventajas:

- ❌ Requiere GPU NVIDIA
- ❌ Requiere WSL2 o Linux en Windows
- ❌ Más pasos de conversión

---

## MÉTODO ALTERNATIVO: llama.cpp finetune-lora (CPU)

### Flujo:

```
1. Dataset (Alpaca format)
   ↓
2. Convertir a ChatML (messages format)
   ↓
3. Fine-tuning con llama-finetune-lora (CPU)
   ↓
4. Adapter GGUF generado directamente
   ↓
5. Crear Modelfile con ADAPTER
   ↓
6. ollama create bye-but-fine-tuned:7b
```

### Ventajas:

- ✅ Funciona sin GPU
- ✅ GGUF generado directamente (sin conversión)
- ✅ Menos pasos

### Desventajas:

- ❌ Extremadamente lento (días de entrenamiento)
- ❌ Requiere mucha RAM (32 GB para 7B)
- ❌ No práctico para producción

---

## ARCHIVOS CREADOS

### 1. `scripts/convert_dataset.py`

Convierte dataset formato Alpaca (`instruction/input/output`) a formato ChatML (`messages`).

**Uso**:

```bash
python scripts/convert_dataset.py byebut_code_dataset.jsonl byebut_code_dataset_chat.jsonl
```

**Salida**:

```json
{
  "messages": [
    { "role": "user", "content": "Explica config.rs\n\n// código..." },
    { "role": "assistant", "content": "Explicación..." }
  ]
}
```

### 2. `scripts/fine_tune_ollama.ps1`

Script PowerShell completo que automatiza todo el proceso.

**Características**:

- Verificaciones previas (dataset, Ollama, modelo base)
- Conversión automática de dataset
- Soporte para dos métodos (Unsloth/llama.cpp)
- Creación automática de Modelfile
- Creación del modelo en Ollama
- Verificación del resultado

**Uso (Unsloth - recomendado)**:

```powershell
cd "C:\Users\byebu\Desktop\ByeBut Remix"
.\scripts\fine_tune_ollama.ps1 -Method unsloth
```

**Uso (llama.cpp - CPU, muy lento)**:

```powershell
cd "C:\Users\byebu\Desktop\ByeBut Remix"
.\scripts\fine_tune_ollama.ps1 -Method llamacpp
```

### 3. `Modelfile.example`

Ejemplo de Modelfile con configuración ADAPTER para Ollama.

**Contenido**:

```dockerfile
FROM mistral:7b-instruct-q4_K_M
ADAPTER ./lora_output/adapter.gguf
PARAMETER temperature 0.7
PARAMETER num_ctx 4096
SYSTEM Eres un asistente especializado en ByeBut...
```

---

## INSTRUCCIONES PASO A PASO

### Opción A: Usar Unsloth (RECOMENDADO)

#### Requisitos:

- GPU NVIDIA con CUDA 12.4+
- VRAM: 5 GB mínimo (QLoRA) o 19 GB (LoRA)
- Python 3.11-3.13
- WSL2 en Windows o Linux nativo
- Ollama instalado y corriendo

#### Pasos:

1. **Instalar Unsloth** (en WSL2 o Linux):

   ```bash
   pip install unsloth
   ```

2. **Ejecutar el script PowerShell**:

   ```powershell
   cd "C:\Users\byebu\Desktop\ByeBut Remix"
   .\scripts\fine_tune_ollama.ps1 -Method unsloth
   ```

3. **El script creará** `train_unsloth.py` automáticamente. Ejecútalo en tu entorno GPU:

   ```bash
   cd /mnt/c/Users/byebu/Desktop/ByeBut\ Remix
   python train_unsloth.py
   ```

4. **Cuando complete el entrenamiento**, ejecuta el script nuevamente para convertir a GGUF y crear el modelo Ollama.

5. **Usar el modelo**:
   ```bash
   ollama run bye-but-fine-tuned:7b
   ```

#### Tiempo estimado:

- 577 entradas: ~1-2 horas
- 1000 entradas: ~2-3 horas

---

### Opción B: Usar llama.cpp (CPU, NO RECOMENDADO)

#### Requisitos:

- 32 GB RAM mínimo (para 7B model)
- Visual Studio 2022 (para compilar llama.cpp)
- CMake
- Ollama instalado y corriendo
- Paciencia (días de entrenamiento)

#### Pasos:

1. **Clonar y compilar llama.cpp**:

   ```bash
   git clone https://github.com/ggerganov/llama.cpp.git
   cd llama.cpp
   cmake -B build
   cmake --build build --config Release
   ```

2. **Descargar modelo base GGUF**:
   - Desde: https://huggingface.co/maziyarpanahi/Mistral-7B-Instruct-v0.3-GGUF
   - Archivo: `Mistral-7B-Instruct-v0.3.Q4_K_M.gguf`
   - Guardar en: `C:\Users\byebu\Desktop\ByeBut Remix\mistral-7b-instruct-q4_K_M.gguf`

3. **Ejecutar el script PowerShell**:

   ```powershell
   cd "C:\Users\byebu\Desktop\ByeBut Remix"
   .\scripts\fine_tune_ollama.ps1 -Method llamacpp
   ```

4. **El script ejecutará el entrenamiento** (esto tomará MUCHO tiempo).

5. **Usar el modelo**:
   ```bash
   ollama run bye-but-fine-tuned:7b
   ```

#### Tiempo estimado:

- 577 entradas: ~2-3 días
- 1000 entradas: ~4-7 días

---

## REFERENCIAS

### Documentación oficial:

- **Ollama Modelfile**: https://docs.ollama.com/modelfile
- **Ollama ADAPTER**: https://github.com/ollama/ollama/blob/main/docs/modelfile.mdx#adapter
- **llama.cpp finetune-lora**: https://github.com/ggml-org/llama.cpp/tree/master/examples/training
- **llama.cpp convert_lora_to_gguf**: https://github.com/ggerganov/llama.cpp/blob/master/convert_lora_to_gguf.py
- **Unsloth**: https://unsloth.ai/docs/get-started/fine-tuning-llms-guide

### Artículos útiles:

- "Finetune LoRA on CPU using llama.cpp": https://rentry.co/cpu-lora
- "LLM fine-tuning on your own data": https://gpu.nz/en/guides/llm-fine-tuning-own-data
- "Unsloth Mistral support": https://www.unsloth.ai/blog/mistral-benchmark

### Métricas de rendimiento:

- **llama.cpp CPU training metrics**: https://rentry.co/cpu-lora-metrics
- **QLoRA vs LoRA VRAM**: https://unsloth.ai/docs/get-started/fine-tuning-for-beginners/unsloth-requirements

---

## RECOMENDACIÓN FINAL

**Usa Unsloth con GPU si es posible**. Es la única opción práctica en términos de tiempo y calidad de resultados.

**Solo usa llama.cpp finetune-lora si**:

- No tenés acceso a GPU
- Tenés 32+ GB RAM
- Podés esperar varios días de entrenamiento
- La calidad del resultado no es crítica

**Para producción**: Considera usar servicios en la nube (RunPod, Lambda Labs, etc.) para el entrenamiento con GPU si no tenés una localmente.
