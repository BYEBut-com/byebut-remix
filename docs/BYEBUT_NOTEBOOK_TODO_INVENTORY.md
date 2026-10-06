# ByeBut Notebook - Inventario de Métodos TODO

**Fecha**: 2026-10-04  
**Total TODOs**: 45 (37 en byebut_notebook, 8 en ml)

---

## 📊 RESUMEN POR CATEGORÍA

| Categoría               | TODOs  | Prioridad Alta | Prioridad Media | Prioridad Baja |
| ----------------------- | ------ | -------------- | --------------- | -------------- |
| **Notebook Management** | 7      | 3              | 2               | 2              |
| **Sources Parsing**     | 5      | 2              | 2               | 1              |
| **Chat/RAG**            | 3      | 3              | 0               | 0              |
| **Mind Maps**           | 3      | 1              | 1               | 1              |
| **Audio/Video**         | 4      | 2              | 1               | 1              |
| **Flashcards**          | 3      | 1              | 1               | 1              |
| **Infographics**        | 3      | 1              | 1               | 1              |
| **Slide Decks**         | 3      | 1              | 1               | 1              |
| **Reports**             | 4      | 2              | 1               | 1              |
| **Citations**           | 2      | 1              | 1               | 0              |
| **ML Module**           | 8      | 4              | 2               | 2              |
| **TOTAL**               | **45** | **21**         | **13**          | **11**         |

---

## 🔴 PRIORIDAD ALTA (21 TODOs)

### 1. Notebook Management - Database Persistence (7 TODOs)

**Archivo**: `byebut_notebook/notebook.rs`

| Método                   | Estado    | Complejidad | Dependencias              | Mejora requerida                  |
| ------------------------ | --------- | ----------- | ------------------------- | --------------------------------- |
| `NotebookManager::new()` | Esqueleto | 🟢 Fácil    | SQLite (ya en Cargo.toml) | Agregar campo `pool: SqlitePool`  |
| `add_source()`           | Esqueleto | 🟢 Fácil    | SQLite                    | INSERT en tabla de sources        |
| `generate_artifact()`    | Esqueleto | 🟡 Media    | Todos los generadores     | Lógica de routing por tipo        |
| `list()`                 | Esqueleto | 🟢 Fácil    | SQLite                    | SELECT * FROM notebooks           |
| `get()`                  | Esqueleto | 🟢 Fácil    | SQLite                    | SELECT WHERE id = ?               |
| `update_metadata()`      | Esqueleto | 🟢 Fácil    | SQLite                    | UPDATE notebooks SET metadata = ? |
| `delete()`               | Esqueleto | 🟢 Fácil    | SQLite                    | DELETE WHERE id = ?               |

**Estado actual**: 100% esqueleto, retornan valores placeholder  
**Mejora requerida**: Implementar SQLite schema y CRUD completo  
**Bloqueadores**: Ninguno (SQLite ya está en Cargo.toml)

---

### 2. Sources Parsing - Document Ingestion (5 TODOs)

**Archivo**: `byebut_notebook/sources.rs`

| Método          | Estado    | Complejidad | Dependencias                           | Mejora requerida                |
| --------------- | --------- | ----------- | -------------------------------------- | ------------------------------- |
| `parse_pdf()`   | Esqueleto | 🟡 Media    | `pdf-extract` (ya en Cargo.toml)       | Implementar extracción de texto |
| `parse_docx()`  | Esqueleto | 🟡 Media    | `docx-rust` (ya en Cargo.toml)         | Implementar extracción de texto |
| `parse_web()`   | Esqueleto | 🟡 Media    | `scraper` (ya en Cargo.toml)           | Implementar scraping HTML       |
| `parse_audio()` | Parcial   | 🟡 Media    | `speech::transcribe_audio` (ya existe) | Cargar archivo de audio         |
| `parse_video()` | Parcial   | 🔴 Difícil  | `speech::transcribe_audio` + FFmpeg    | Extraer audio track de video    |

**Estado actual**:

- PDF/DOCX/Web: 100% esqueleto
- Audio/Video: 50% implementado (reutiliza Whisper)

**Mejora requerida**:

- Implementar parsers reales usando librerías ya presentes
- Para video: necesita FFmpeg para extraer audio track

**Bloqueadores**: Ninguno para PDF/DOCX/Web, FFmpeg para video

---

### 3. Chat/RAG - Hybrid Integration (3 TODOs)

**Archivo**: `byebut_notebook/chat.rs`

| Método             | Estado    | Complejidad | Dependencias            | Mejora requerida               |
| ------------------ | --------- | ----------- | ----------------------- | ------------------------------ |
| `create_session()` | Esqueleto | 🟡 Media    | `HybridRAG` (ya existe) | Indexar sources en KB          |
| `send_message()`   | Esqueleto | 🟡 Media    | `HybridRAG` (ya existe) | Delegar a HybridRAG::process   |
| `get_citations()`  | Esqueleto | 🟢 Fácil    | `HybridRAG` (ya existe) | Extraer de RAGProcessingResult |

**Estado actual**: 100% esqueleto con reutilización de HybridRAG  
**Mejora requerida**: Llamar métodos existentes de HybridRAG  
**Bloqueadores**: Ninguno (HybridRAG ya está implementado)

---

### 4. ML Module - Core ML Algorithms (8 TODOs)

**Archivo**: `ml/topic_modeling.rs`

| Método                       | Estado    | Complejidad | Dependencias    | Mejora requerida                |
| ---------------------------- | --------- | ----------- | --------------- | ------------------------------- |
| `extract_topics()`           | Esqueleto | 🔴 Difícil  | Candle + TF-IDF | Implementar TF-IDF + clustering |
| `extract_topics_from_docs()` | Esqueleto | 🔴 Difícil  | Candle + TF-IDF | Multi-document topic modeling   |

**Archivo**: `ml/summarization.rs`

| Método                  | Estado    | Complejidad | Dependencias                  | Mejora requerida           |
| ----------------------- | --------- | ----------- | ----------------------------- | -------------------------- |
| `summarize()`           | Esqueleto | 🔴 Difícil  | Candle Transformers (BART/T5) | Cargar modelo + inferencia |
| `summarize_multi_doc()` | Esqueleto | 🔴 Difícil  | Candle Transformers           | Multi-doc summarization    |

**Archivo**: `ml/relation_extraction.rs`

| Método                | Estado    | Complejidad | Dependencias          | Mejora requerida              |
| --------------------- | --------- | ----------- | --------------------- | ----------------------------- |
| `extract_relations()` | Esqueleto | 🔴 Difícil  | NLP + AssociationType | NLP-based relation extraction |

**Archivo**: `ml/tts.rs`

| Método         | Estado    | Complejidad | Dependencias | Mejora requerida         |
| -------------- | --------- | ----------- | ------------ | ------------------------ |
| `synthesize()` | Esqueleto | 🔴 Difícil  | Candle TTS   | Cargar modelo + síntesis |

**Estado actual**: 100% esqueleto en todos los módulos ML  
**Mejora requerida**: Implementar con Candle ML (ya en Cargo.toml)  
**Bloqueadores**:

- Necesita modelos pre-entrenados (BART, T5, TTS)
- Requiere descarga de modelos desde Hugging Face Hub
- Candle TTS puede no estar disponible aún (verificar versión)

---

### 5. Reports - ESG/DRP Integration (4 TODOs)

**Archivo**: `byebut_notebook/reports.rs`

| Método                   | Estado    | Complejidad | Dependencias                     | Mejora requerida               |
| ------------------------ | --------- | ----------- | -------------------------------- | ------------------------------ |
| `generate()` (ESG)       | Esqueleto | 🟢 Fácil    | `EsgReportingEngine` (ya existe) | Llamar métodos existentes      |
| `generate()` (DRP)       | Esqueleto | 🟢 Fácil    | `DrpOrchestrator` (ya existe)    | Llamar métodos existentes      |
| `generate_interactive()` | Esqueleto | 🟡 Media    | Ninguno                          | Generar secciones interactivas |
| `generate_document()`    | Esqueleto | 🟡 Media    | Ninguno                          | Generar markdown               |

**Estado actual**:

- ESG/DRP: 100% esqueleto (motores ya existen)
- Genéricos: 100% esqueleto

**Mejora requerida**:

- Delegar a motores existentes para ESG/DRP
- Implementar generación genérica para otros casos

**Bloqueadores**: Ninguno (motores ya implementados)

---

## 🟡 PRIORIDAD MEDIA (13 TODOs)

### 6. Mind Maps - Graph Generation (3 TODOs)

**Archivo**: `byebut_notebook/mind_map.rs`

| Método                    | Estado    | Complejidad | Dependencias                                   | Mejora requerida            |
| ------------------------- | --------- | ----------- | ---------------------------------------------- | --------------------------- |
| `generate_from_sources()` | Esqueleto | 🟡 Media    | `ml/topic_modeling` + `ml/relation_extraction` | Usar ML module + MemoryNode |
| `export_svg()`            | Esqueleto | 🟡 Media    | `resvg` (nueva dependencia)                    | Rendering SVG               |
| `export_dot()`            | Esqueleto | 🟢 Fácil    | `petgraph` (nueva dependencia)                 | Exportar Graphviz DOT       |

**Estado actual**: 100% esqueleto, usa alias de long_term_memory  
**Mejora requerida**:

- Integrar con ML module (cuando esté implementado)
- Agregar dependencias nuevas (resvg, petgraph)

**Bloqueadores**: ML module + dependencias nuevas

---

### 7. Audio Overview - TTS Integration (2 TODOs)

**Archivo**: `byebut_notebook/audio_overview.rs`

| Método                          | Estado    | Complejidad | Dependencias          | Mejora requerida        |
| ------------------------------- | --------- | ----------- | --------------------- | ----------------------- |
| `generate()`                    | Esqueleto | 🔴 Difícil  | `ml/tts` + Candle TTS | Generar diálogo con TTS |
| `generate_with_custom_prompt()` | Esqueleto | 🔴 Difícil  | `ml/tts` + LLM        | Custom prompt + TTS     |

**Estado actual**: 100% esqueleto  
**Mejora requerida**: Depende de ML TTS module  
**Bloqueadores**: ML TTS module + modelos TTS

---

### 8. Video Overview - FFmpeg Integration (2 TODOs)

**Archivo**: `byebut_notebook/video_overview.rs`

| Método                   | Estado    | Complejidad | Dependencias           | Mejora requerida        |
| ------------------------ | --------- | ----------- | ---------------------- | ----------------------- |
| `generate()`             | Esqueleto | 🔴 Difícil  | FFmpeg + AudioOverview | Combinar slides + audio |
| `combine_slides_audio()` | Esqueleto | 🔴 Difícil  | FFmpeg                 | Encoding de video       |

**Estado actual**: 100% esqueleto  
**Mejora requerida**: Integración con FFmpeg  
**Bloqueadores**: Dependencia `ffmpeg-sys-next` + FFmpeg instalado en sistema

---

### 9. Flashcards - Topic Integration (3 TODOs)

**Archivo**: `byebut_notebook/flashcards.rs`

| Método              | Estado    | Complejidad | Dependencias        | Mejora requerida          |
| ------------------- | --------- | ----------- | ------------------- | ------------------------- |
| `generate()`        | Esqueleto | 🟡 Media    | `ml/topic_modeling` | Extraer conceptos clave   |
| `update_progress()` | Esqueleto | 🟢 Fácil    | SQLite              | Actualizar progreso en DB |
| `export_csv()`      | Esqueleto | 🟢 Fácil    | Ninguno             | Serializar a CSV          |

**Estado actual**: 100% esqueleto  
**Mejora requerida**: Integrar con ML topic modeling  
**Bloqueadores**: ML topic modeling module

---

### 10. Infographics - Image Generation (3 TODOs)

**Archivo**: `byebut_notebook/infographics.rs`

| Método         | Estado    | Complejidad | Dependencias                | Mejora requerida           |
| -------------- | --------- | ----------- | --------------------------- | -------------------------- |
| `generate()`   | Esqueleto | 🔴 Difícil  | Image generation            | Generar elementos visuales |
| `export_png()` | Esqueleto | 🟢 Fácil    | `image` (ya en Cargo.toml)  | Encoding PNG               |
| `export_svg()` | Esqueleto | 🟡 Media    | `resvg` (nueva dependencia) | Rendering SVG              |

**Estado actual**: 100% esqueleto  
**Mejora requerida**:

- Image generation (puede requerir ML)
- Exportación es más fácil

**Bloqueadores**: Image generation + resvg

---

### 11. Slide Decks - Document Export (3 TODOs)

**Archivo**: `byebut_notebook/slide_deck.rs`

| Método          | Estado    | Complejidad | Dependencias               | Mejora requerida           |
| --------------- | --------- | ----------- | -------------------------- | -------------------------- |
| `generate()`    | Esqueleto | 🟡 Media    | `ml/summarization`         | Generar slides desde texto |
| `export_pdf()`  | Esqueleto | 🟢 Fácil    | `lopdf` (ya en Cargo.toml) | Exportar a PDF             |
| `export_pptx()` | Esqueleto | 🟡 Media    | `pptx` (nueva dependencia) | Exportar a PPTX            |

**Estado actual**: 100% esqueleto  
**Mejora requerida**:

- Integrar con ML summarization
- Exportación es más fácil

**Bloqueadores**: ML summarization + pptx dependency

---

### 12. Citations - NLP Extraction (2 TODOs)

**Archivo**: `byebut_notebook/citations.rs`

| Método       | Estado    | Complejidad | Dependencias | Mejora requerida         |
| ------------ | --------- | ----------- | ------------ | ------------------------ |
| `extract()`  | Esqueleto | 🟡 Media    | NLP          | Extracción de citas      |
| `validate()` | Esqueleto | 🟢 Fácil    | Ninguno      | Validación contra source |

**Estado actual**: 100% esqueleto  
**Mejora requerida**: NLP para extracción de citas  
**Bloqueadores**: NLP library o implementación custom

---

## 🟢 PRIORIDAD BAJA (11 TODOs)

Estos son complementos que pueden implementarse después de los críticos:

- Mind map export (SVG/DOT) - depende de nuevas dependencias
- Flashcard progress tracking - requiere SQLite
- Infographic export (PNG/SVG) - requiere dependencias
- Slide deck export (PDF/PPTX) - requiere dependencias
- Citation validation - implementación simple
- Interactive/document report generation - no bloquea nada

---

## 📋 PLAN DE IMPLEMENTACIÓN RECOMENDADO

### Fase 1: Fundamentos Críticos (Sin dependencias nuevas)

1. **Notebook Database** (7 TODOs) - SQLite CRUD
2. **Sources Parsing Básico** (3 TODOs) - PDF, DOCX, Web (librerías ya existen)
3. **Chat/RAG Integration** (3 TODOs) - Delegar a HybridRAG
4. **Reports ESG/DRP** (2 TODOs) - Delegar a motores existentes

**Tiempo estimado**: 2-3 días  
**Bloqueadores**: Ninguno

### Fase 2: ML Core (Requiere Candle ML)

5. **Topic Modeling** (3 TODOs) - TF-IDF + clustering
6. **Summarization** (2 TODOs) - BART/T5 con Candle
7. **Relation Extraction** (2 TODOs) - NLP + AssociationType
8. **TTS** (1 TODO) - Candle TTS

**Tiempo estimado**: 1-2 semanas  
**Bloqueadores**: Modelos pre-entrenados + descarga desde Hugging Face

### Fase 3: Integración Completa (Depende de Fase 2)

9. **Mind Maps** (3 TODOs) - Usar ML module
10. **Flashcards** (3 TODOs) - Usar topic modeling
11. **Slide Decks** (3 TODOs) - Usar summarization
12. **Audio Overview** (2 TODOs) - Usar TTS

**Tiempo estimado**: 1 semana  
**Bloqueadores**: Fase 2

### Fase 4: Dependencias Nuevas

13. **Video Overview** (2 TODOs) - FFmpeg
14. **Infographics** (3 TODOs) - resvg + image generation
15. **Exports** (SVG/DOT/PPTX) - petgraph, resvg, pptx

**Tiempo estimado**: 1 semana  
**Bloqueadores**: Dependencias nuevas + FFmpeg installation

---

## 🎯 DECISIÓN RECOMENDADA

**Implementar primero**: Fase 1 (Fundamentos Críticos)

- 15 TODOs resueltos
- Sin dependencias nuevas
- Librerías ya disponibles
- Máximo valor inmediato

**Evitar por ahora**: Fase 4 (Dependencias Nuevas)

- Requiere FFmpeg installation
- Dependencias nuevas (petgraph, resvg, pptx)
- Menos crítico para MVP

**Requiere evaluación**: Fase 2 (ML Core)

- Verificar disponibilidad de Candle TTS
- Verificar disponibilidad de modelos BART/T5
- Evaluar tamaño de modelos y descarga

---

**Generado con Devin AI**  
**Fecha**: 2026-10-04
