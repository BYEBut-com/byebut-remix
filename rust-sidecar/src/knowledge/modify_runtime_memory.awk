BEGIN {
    in_struct = 0
    in_init = 0
    in_record = 0
    line_num = 0
}

/^pub struct RuntimeMemory \{/ {
    in_struct = 1
    print
    next
}

in_struct && /^    memory_path: PathBuf,$/ {
    print
    print "    memory_index: crate::knowledge::memory_index::MemoryIndex,"
    next
}

in_struct && /^\}/ {
    in_struct = 0
    print
    next
}

/^        let mut memory = Self \{/ {
    in_init = 1
    print
    next
}

in_init && /^            memory_path,$/ {
    print
    print "            memory_index: crate::knowledge::memory_index::MemoryIndex::new(None),"
    next
}

in_init && /^        \};$/ {
    in_init = 0
    print
    next
}

/^        \/\/ Persist memory$/ {
    in_record = 1
    print
    next
}

in_record && /^        self.persist_memory\(\);$/ {
    print
    print ""
    print "        // Indexar la experiencia en el MemoryIndex"
    print "        let indexed_item = crate::knowledge::memory_index::IndexedItem {"
    print "            item_id: experience.experience_id.clone(),"
    print "            content: format!(\"{}: {}\", experience.task_description, experience.approach_taken),"
    print "            tokens: Vec::new(),"
    print "            embeddings: None,"
    print "            metadata: {"
    print "                let mut meta = std::collections::HashMap::new();"
    print "                meta.insert(\"agent_role\".to_string(), experience.agent_role.clone());"
    print "                meta.insert(\"outcome\".to_string(), format!(\"{:?}\", experience.outcome));"
    print "                meta.insert(\"effectiveness\".to_string(), experience.effectiveness.to_string());"
    print "                meta"
    print "            },"
    print "            created_at: experience.timestamp.clone(),"
    print "            last_accessed: chrono::Utc::now().to_rfc3339(),"
    print "            access_count: 0,"
    print "        };"
    print "        let _ = self.memory_index.add_item(indexed_item);"
    in_record = 0
    next
}

/^    \/\// && line_num > 530 {
    # Antes de la struct RuntimeMemoryData, agregar métodos
    print ""
    print "    /// Buscar en la memoria indexada"
    print "    pub fn search_memory(&self, query: &str, max_results: usize) -> Result<Vec<crate::knowledge::memory_index::SearchResult>> {"
    print "        let search_query = crate::knowledge::memory_index::SearchQuery {"
    print "            query: query.to_string(),"
    print "            search_type: crate::knowledge::memory_index::SearchType::Semantic,"
    print "            max_results,"
    print "            min_score: 0.5,"
    print "            filters: std::collections::HashMap::new(),"
    print "        };"
    print "        "
    print "        self.memory_index.search(&search_query)"
    print "    }"
    print ""
    print "    /// Obtener estadísticas del índice de memoria"
    print "    pub fn get_index_statistics(&self) -> crate::knowledge::memory_index::IndexStatistics {"
    print "        self.memory_index.statistics()"
    print "    }"
    print
}

{
    print
    line_num++
}
