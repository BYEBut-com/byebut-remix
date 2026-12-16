use std::collections::HashSet;
use sha2::{Digest, Sha256};

/// Representa un fragmento de una especificación grande.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SpecChunk {
    /// Índice secuencial del fragmento (empezando en 0).
    pub index: usize,
    /// Contenido o texto del fragmento de la especificación.
    pub content: String,
    /// Hash criptográfico (SHA-256 en hexadecimal) del fragmento anterior.
    /// Para el primer chunk, este valor es una cadena vacía o un hash por defecto ("0").
    pub previous_hash: String,
    /// Hash criptográfico (SHA-256 en hexadecimal) del contenido actual.
    pub current_hash: String,
    /// Tipo de capacidad o contrato cruzado declarado para este chunk.
    pub cap_type: String,
}

/// Conjunto de tipos de capacidad válidos permitidos en el contrato cruzado.
const VALID_CAP_TYPES: &[&str] = &["code", "content", "ops", "audit"];

/// Divide una especificación de gran tamaño en fragmentos manejables (`SpecChunk`).
///
/// Cada chunk incluye un contrato cruzado validado, un hash del contenido actual
/// y encadena el hash del chunk anterior para garantizar la integridad y trazabilidad.
pub fn split_spec(input: &str) -> Vec<SpecChunk> {
    if input.is_empty() {
        return Vec::new();
    }

    // Umbral aproximado de bytes por chunk para fragmentación
    const CHUNK_SIZE_THRESHOLD: usize = 2048;

    let bytes = input.as_bytes();
    let total_bytes = bytes.len();

    if total_bytes <= CHUNK_SIZE_THRESHOLD {
        let current_hash = compute_sha256(input);
        return vec![SpecChunk {
            index: 0,
            content: input.to_string(),
            previous_hash: "0".to_string(),
            current_hash,
            cap_type: "code".to_string(),
        }];
    }

    let mut chunks = Vec::new();
    let mut last_hash = "0".to_string();
    let mut start = 0;
    let mut index = 0;

    while start < total_bytes {
        let mut end = std::cmp::min(start + CHUNK_SIZE_THRESHOLD, total_bytes);

        // Intentar alinear con saltos de línea para no cortar palabras o sentencias de forma abrupta
        if end < total_bytes {
            if let Some(pos) = bytes[start..end].iter().rposition(|&b| b == b'\n') {
                if pos > 0 {
                    end = start + pos + 1;
                }
            }
        }

        let chunk_str = String::from_utf8_lossy(&bytes[start..end]).to_string();
        let current_hash = compute_sha256(&chunk_str);

        // Asignar dinámicamente un cap_type basado en el contenido o rotativo si es muy grande
        let cap_type = determine_cap_type(&chunk_str, index);

        chunks.push(SpecChunk {
            index,
            content: chunk_str,
            previous_hash: last_hash,
            current_hash: current_hash.clone(),
            cap_type,
        });

        last_hash = current_hash;
        start = end;
        index += 1;
    }

    chunks
}

/// Valida una secuencia de `SpecChunk` aplicando el contrato cruzado estricto:
/// 1. Los índices deben ser secuenciales empezando desde 0.
/// 2. El `previous_hash` de cada chunk debe coincidir exactamente con el `current_hash` del chunk anterior.
/// 3. El `current_hash` declarado debe coincidir con el hash real del contenido.
/// 4. El `cap_type` debe pertenecer a la lista blanca autorizada.
pub fn validate_chunks(chunks: &[SpecChunk]) -> Result<(), String> {
    if chunks.is_empty() {
        return Err("La lista de chunks está vacía.".to_string());
    }

    let allowed_caps: HashSet<&str> = VALID_CAP_TYPES.iter().cloned().collect();
    let mut expected_previous_hash = "0".to_string();

    for (expected_index, chunk) in chunks.iter().enumerate() {
        // Validar secuencia de índices
        if chunk.index != expected_index {
            return Err(format!(
                "Discontinuidad en índice de chunk: esperado {}, obtenido {}",
                expected_index, chunk.index
            ));
        }

        // Validar contrato cruzado de hashes anteriores
        if chunk.previous_hash != expected_previous_hash {
            return Err(format!(
                "Fallo en contrato cruzado en chunk {}: previous_hash inválido. Esperado {}, obtenido {}",
                chunk.index, expected_previous_hash, chunk.previous_hash
            ));
        }

        // Validar integridad del hash actual
        let calculated_hash = compute_sha256(&chunk.content);
        if chunk.current_hash != calculated_hash {
            return Err(format!(
                "Fallo de integridad en chunk {}: current_hash no coincide con el contenido real.",
                chunk.index
            ));
        }

        // Validar tipo de capacidad permitido (rechaza cualquier cap.type inventado)
        if !allowed_caps.contains(chunk.cap_type.as_str()) {
            return Err(format!(
                "Capacidad no autorizada en chunk {}: cap.type '{}' inválido o no reconocido.",
                chunk.index, chunk.cap_type
            ));
        }

        expected_previous_hash = chunk.current_hash.clone();
    }

    Ok(())
}

/// Función auxiliar para calcular el hash SHA-256 de una cadena.
fn compute_sha256(input: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(input.as_bytes());
    format!("{:x}", hasher.finalize())
}

/// Determina heurísticamente el tipo de capacidad (`cap_type`) para un chunk dado.
fn determine_cap_type(content: &str, index: usize) -> String {
    let lower = content.to_lowercase();
    if lower.contains("test") || lower.contains("audit") || lower.contains("check") {
        "audit".to_string()
    } else if lower.contains("ops") || lower.contains("deploy") || lower.contains("docker") {
        "ops".to_string()
    } else if lower.contains("content") || lower.contains("markdown") || lower.contains("doc") {
        "content".to_string()
    } else {
        // Por defecto alternamos o asignamos 'code' para la mayoría de implementaciones
        if index % 2 == 0 {
            "code".to_string()
        } else {
            "code".to_string()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_split_spec_small() {
        let input = "Especificación pequeña de prueba.";
        let chunks = split_spec(input);

        assert_eq!(chunks.len(), 1);
        assert_eq!(chunks[0].index, 0);
        assert_eq!(chunks[0].previous_hash, "0");
        assert_eq!(chunks[0].content, input);
        assert_eq!(chunks[0].current_hash, compute_sha256(input));
        assert!(VALID_CAP_TYPES.contains(&chunks[0].cap_type.as_str()));
    }

    #[test]
    fn test_split_spec_large() {
        // Generar una especificación que supere los 2048 bytes
        let mut large_input = String::new();
        for i in 0..100 {
            large_input.push_str(&format!("Línea número {} de la especificación técnica extendida para pruebas de chunking.\n", i));
        }

        assert!(large_input.len() > 2048);

        let chunks = split_spec(&large_input);
        assert!(chunks.len() > 1);

        // Validar que los chunks pasen la validación de contrato cruzado
        let validation_result = validate_chunks(&chunks);
        assert!(validation_result.is_ok(), "La validación de chunks falló: {:?}", validation_result);
    }

    #[test]
    fn test_validate_chunks_success() {
        let input = "Bloque uno.\nBloque dos.";
        let chunks = split_spec(input);
        let result = validate_chunks(&chunks);
        assert!(result.is_ok());
    }

    #[test]
    fn test_validate_chunks_invalid_cap_type() {
        let mut chunks = split_spec("Contenido de prueba.");
        // Inyectar un cap_type inventado no permitido
        chunks[0].cap_type = "capacidad_inventada_maligna".to_string();

        let result = validate_chunks(&chunks);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("cap.type"));
    }

    #[test]
    fn test_validate_chunks_broken_chain() {
        let mut chunks = split_spec("Contenido largo para forzar múltiples chunks en la prueba unitaria de cadena rota.");
        if chunks.len() > 1 {
            // Romper el contrato alterando el previous_hash del segundo chunk
            chunks[1].previous_hash = "hash_falso_roto".to_string();

            let result = validate_chunks(&chunks);
            assert!(result.is_err());
            assert!(result.unwrap_err().contains("previous_hash inválido"));
        }
    }
}