# Simplemente leer el archivo y hacer las modificaciones línea por línea
with open('runtime_memory.rs', 'r') as f:
    lines = f.readlines()

output = []
for i, line in enumerate(lines):
    # Línea 161 (índice 160): agregar campo memory_index
    if i == 160 and 'memory_path: PathBuf,' in line:
        output.append(line)
        output.append('    memory_index: crate::knowledge::memory_index::MemoryIndex,\n')
    # Línea 176 (índice 175): agregar inicialización
    elif i == 175 and 'memory_path,' in line:
        output.append(line)
        output.append('            memory_index: crate::knowledge::memory_index::MemoryIndex::new(None),\n')
    # Línea 207 (índice 206): agregar código de indexación
    elif i == 206 and 'self.persist_memory();' in line:
        output.append(line)
        output.append('\n')
        output.append('        // Indexar la experiencia en el MemoryIndex\n')
        output.append('        let indexed_item = crate::knowledge::memory_index::IndexedItem {\n')
        output.append('            item_id: experience.experience_id.clone(),\n')
        output.append('            content: format!("{}: {}", experience.task_description, experience.approach_taken),\n')
        output.append('            tokens: Vec::new(),\n')
        output.append('            embeddings: None,\n')
        output.append('            metadata: {\n')
        output.append('                let mut meta = std::collections::HashMap::new();\n')
        output.append('                meta.insert("agent_role".to_string(), experience.agent_role.clone());\n')
        output.append('                meta.insert("outcome".to_string(), format!("{:?}", experience.outcome));\n')
        output.append('                meta.insert("effectiveness".to_string(), experience.effectiveness.to_string());\n')
        output.append('                meta\n')
        output.append('            },\n')
        output.append('            created_at: experience.timestamp.clone(),\n')
        output.append('            last_accessed: chrono::Utc::now().to_rfc3339(),\n')
        output.append('            access_count: 0,\n')
        output.append('        };\n')
        output.append('        let _ = self.memory_index.add_item(indexed_item);\n')
    # Antes de RuntimeMemoryData (línea 578, índice 577)
    elif i == 577 and 'struct RuntimeMemoryData' in line:
        output.append('\n')
        output.append('    /// Buscar en la memoria indexada\n')
        output.append('    pub fn search_memory(&self, query: &str, max_results: usize) -> Result<Vec<crate::knowledge::memory_index::SearchResult>> {\n')
        output.append('        let search_query = crate::knowledge::memory_index::SearchQuery {\n')
        output.append('            query: query.to_string(),\n')
        output.append('            search_type: crate::knowledge::memory_index::SearchType::Semantic,\n')
        output.append('            max_results,\n')
        output.append('            min_score: 0.5,\n')
        output.append('            filters: std::collections::HashMap::new(),\n')
        output.append('        };\n')
        output.append('        \n')
        output.append('        self.memory_index.search(&search_query)\n')
        output.append('    }\n')
        output.append('\n')
        output.append('    /// Obtener estadísticas del índice de memoria\n')
        output.append('    pub fn get_index_statistics(&self) -> crate::knowledge::memory_index::IndexStatistics {\n')
        output.append('        self.memory_index.statistics()\n')
        output.append('    }\n')
        output.append('\n')
        output.append(line)
    else:
        output.append(line)

with open('runtime_memory.rs', 'w') as f:
    f.writelines(output)

print("Archivo modificado exitosamente")
