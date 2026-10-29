#!/usr/bin/env python3
import sys

with open('runtime_memory.rs', 'r') as f:
    lines = f.readlines()

output_lines = []
i = 0
while i < len(lines):
    line = lines[i]
    
    # 1. Agregar campo memory_index después de memory_path en la struct
    if 'memory_path: PathBuf,' in line and i > 140 and i < 165:
        output_lines.append(line)
        # Verificar si la siguiente línea es el cierre de la struct
        if i + 1 < len(lines) and lines[i + 1].strip() == '}':
            output_lines.append('    memory_index: crate::knowledge::memory_index::MemoryIndex,\n')
        i += 1
        continue
    
    # 2. Agregar inicialización de memory_index en new()
    if 'memory_path,' in line and 'let mut memory = Self {' in lines[max(0, i-5):i]:
        output_lines.append(line)
        # Verificar si la siguiente línea es el cierre
        if i + 1 < len(lines) and lines[i + 1].strip() == '};':
            output_lines.append('            memory_index: crate::knowledge::memory_index::MemoryIndex::new(None),\n')
        i += 1
        continue
    
    # 3. Agregar indexación después de persist_memory()
    if line.strip() == 'self.persist_memory();' and i > 190 and i < 220:
        output_lines.append(line)
        # Agregar código de indexación
        output_lines.append('\n')
        output_lines.append('        // Indexar la experiencia en el MemoryIndex\n')
        output_lines.append('        let indexed_item = crate::knowledge::memory_index::IndexedItem {\n')
        output_lines.append('            item_id: experience.experience_id.clone(),\n')
        output_lines.append('            content: format!("{}: {}", experience.task_description, experience.approach_taken),\n')
        output_lines.append('            tokens: Vec::new(),\n')
        output_lines.append('            embeddings: None,\n')
        output_lines.append('            metadata: {\n')
        output_lines.append('                let mut meta = std::collections::HashMap::new();\n')
        output_lines.append('                meta.insert("agent_role".to_string(), experience.agent_role.clone());\n')
        output_lines.append('                meta.insert("outcome".to_string(), format!("{:?}", experience.outcome));\n')
        output_lines.append('                meta.insert("effectiveness".to_string(), experience.effectiveness.to_string());\n')
        output_lines.append('                meta\n')
        output_lines.append('            },\n')
        output_lines.append('            created_at: experience.timestamp.clone(),\n')
        output_lines.append('            last_accessed: chrono::Utc::now().to_rfc3339(),\n')
        output_lines.append('            access_count: 0,\n')
        output_lines.append('        };\n')
        output_lines.append('        let _ = self.memory_index.add_item(indexed_item);\n')
        i += 1
        continue
    
    output_lines.append(line)
    i += 1

with open('runtime_memory.rs', 'w') as f:
    f.writelines(output_lines)

print("Archivo modificado exitosamente")
