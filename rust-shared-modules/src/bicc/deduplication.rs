use super::{compression::CompressionEngine, tiered_storage::TieredStorage};
use anyhow::{bail, Context, Result};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

pub const CHUNK_SIZE: usize = 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Manifest {
    version: u8,
    length: u64,
    chunks: Vec<ManifestChunk>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct ManifestChunk {
    storage_id: String,
    content_hash: String,
}

#[derive(Deserialize)]
struct LegacyManifest {
    version: u8,
    length: u64,
    chunks: Vec<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct MerkleStoreStats {
    pub root: [u8; 32],
    pub compressed_bytes: u64,
    pub deduplicated_bytes: u64,
    pub evicted_content_ids: Vec<String>,
}

/// BLAKE3 content-addressed chunk store with persistent key-to-root references.
pub struct MerkleDAG {
    root: PathBuf,
}

impl MerkleDAG {
    pub fn new(root: impl Into<PathBuf>) -> Result<Self> {
        let root = root.into();
        fs::create_dir_all(root.join("manifests"))
            .context("Failed to create BICC Merkle manifest directory")?;
        fs::create_dir_all(root.join("references"))
            .context("Failed to create BICC Merkle reference directory")?;
        fs::create_dir_all(root.join("tags"))
            .context("Failed to create BICC tag index directory")?;
        fs::create_dir_all(root.join("key-tags"))
            .context("Failed to create BICC key tag directory")?;
        Ok(Self { root })
    }

    pub fn store(
        &self,
        key: &str,
        data: &[u8],
        compression: &CompressionEngine,
        storage: &TieredStorage,
        deduplicate: bool,
    ) -> Result<MerkleStoreStats> {
        let mut chunks = Vec::new();
        let mut compressed_bytes = 0_u64;
        let mut deduplicated_bytes = 0_u64;
        let mut evicted_content_ids = Vec::new();
        let mut pending_blobs = Vec::new();
        let mut seen_storage_ids = std::collections::HashSet::new();

        for (index, chunk) in data.chunks(CHUNK_SIZE).enumerate() {
            let content_hash = blake3::hash(chunk).to_hex().to_string();
            let storage_id = if deduplicate {
                content_hash.clone()
            } else {
                let mut hasher = blake3::Hasher::new();
                hasher.update(b"byebut-bicc-unique-chunk-v1\0");
                hasher.update(key.as_bytes());
                hasher.update(&(index as u64).to_le_bytes());
                hasher.update(content_hash.as_bytes());
                hasher.finalize().to_hex().to_string()
            };
            let already_present =
                storage.contains(&storage_id)? || !seen_storage_ids.insert(storage_id.clone());
            if already_present {
                if deduplicate {
                    deduplicated_bytes = deduplicated_bytes.saturating_add(chunk.len() as u64);
                }
            } else {
                let compressed = compression.compress(chunk)?;
                compressed_bytes = compressed_bytes.saturating_add(compressed.len() as u64);
                pending_blobs.push((storage_id.clone(), compressed));
            }
            chunks.push(ManifestChunk {
                storage_id,
                content_hash,
            });
        }
        storage.ensure_batch_fits(compressed_bytes)?;
        for (storage_id, compressed) in pending_blobs {
            let evicted = storage.store(&storage_id, &compressed)?;
            self.remove_references_for_chunks(&evicted)?;
            evicted_content_ids.extend(evicted);
        }

        let manifest = Manifest {
            version: 2,
            length: data.len() as u64,
            chunks,
        };
        for chunk in &manifest.chunks {
            if !storage.contains(&chunk.storage_id)? {
                bail!("Configured cache capacity cannot retain all chunks for this entry");
            }
        }
        let manifest_bytes =
            serde_json::to_vec(&manifest).context("Failed to serialize BICC Merkle manifest")?;
        let root_hash = *blake3::hash(&manifest_bytes).as_bytes();
        let root_id = blake3::Hash::from_bytes(root_hash).to_hex().to_string();
        let manifest_path = self.manifest_path(&root_id)?;
        if !manifest_path.exists() {
            write_atomically(&manifest_path, &manifest_bytes)?;
        }
        self.write_reference(key, &root_id)?;

        Ok(MerkleStoreStats {
            root: root_hash,
            compressed_bytes,
            deduplicated_bytes,
            evicted_content_ids,
        })
    }

    pub fn resolve(&self, key: &str) -> Result<Option<String>> {
        let reference_path = self.reference_path(key)?;
        self.read_reference(&reference_path)
    }

    pub fn resolve_key_id(&self, key_id: &str) -> Result<Option<String>> {
        validate_id(key_id)?;
        let reference_path = self.root.join("references").join(format!("{key_id}.ref"));
        self.read_reference(&reference_path)
    }

    fn read_reference(&self, reference_path: &Path) -> Result<Option<String>> {
        match fs::read_to_string(reference_path) {
            Ok(root) => {
                validate_id(&root)?;
                Ok(Some(root))
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error).context("Failed to read BICC key reference"),
        }
    }

    pub fn prefetch(&self, root_id: &str, storage: &TieredStorage) -> Result<bool> {
        let manifest_path = self.manifest_path(root_id)?;
        let manifest_bytes =
            fs::read(&manifest_path).context("Failed to read BICC prefetch manifest")?;
        if blake3::hash(&manifest_bytes).to_hex().as_str() != root_id {
            bail!("BICC Merkle manifest failed its BLAKE3 integrity check");
        }
        let manifest = parse_manifest(&manifest_bytes)?;
        for chunk in &manifest.chunks {
            validate_id(&chunk.storage_id)?;
            validate_id(&chunk.content_hash)?;
            if !storage.contains(&chunk.storage_id)? {
                return Ok(false);
            }
        }

        let mut promoted = false;
        for chunk in manifest.chunks {
            promoted |= storage.promote(&chunk.storage_id)?;
        }
        Ok(promoted)
    }

    pub fn load(
        &self,
        root_id: &str,
        compression: &CompressionEngine,
        storage: &TieredStorage,
        promote_to_hot: bool,
    ) -> Result<Option<Vec<u8>>> {
        let manifest_path = self.manifest_path(root_id)?;
        let manifest_bytes = match fs::read(&manifest_path) {
            Ok(bytes) => bytes,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
            Err(error) => return Err(error).context("Failed to read BICC Merkle manifest"),
        };
        if blake3::hash(&manifest_bytes).to_hex().as_str() != root_id {
            bail!("BICC Merkle manifest failed its BLAKE3 integrity check");
        }
        let manifest = parse_manifest(&manifest_bytes)?;

        let capacity = usize::try_from(manifest.length)
            .context("BICC manifest length exceeds this platform's capacity")?;
        let mut data = Vec::with_capacity(capacity);
        for chunk_ref in manifest.chunks {
            validate_id(&chunk_ref.storage_id)?;
            validate_id(&chunk_ref.content_hash)?;
            let Some(compressed) =
                storage.load_with_policy(&chunk_ref.storage_id, promote_to_hot)?
            else {
                return Ok(None);
            };
            let chunk = compression.decompress(&compressed)?;
            if blake3::hash(&chunk).to_hex().as_str() != chunk_ref.content_hash {
                bail!("BICC content chunk failed its BLAKE3 integrity check");
            }
            data.extend_from_slice(&chunk);
        }
        if data.len() as u64 != manifest.length {
            bail!("BICC Merkle content length does not match its manifest");
        }
        Ok(Some(data))
    }

    pub fn remove_key(&self, key: &str) -> Result<bool> {
        let key_id = self.key_id(key);
        self.remove_key_id(&key_id)
    }

    pub fn set_tags(&self, key: &str, tags: &[String]) -> Result<()> {
        let key_id = self.key_id(key);
        let key_tags_path = self.root.join("key-tags").join(format!("{key_id}.json"));
        let old_tags = read_string_list(&key_tags_path)?;
        let new_tags: std::collections::BTreeSet<&str> = tags.iter().map(String::as_str).collect();

        for tag in &old_tags {
            if !new_tags.contains(tag.as_str()) {
                self.remove_tag_key(tag, &key_id)?;
            }
        }
        for tag in &new_tags {
            self.add_tag_key(tag, &key_id)?;
        }
        let tags = new_tags.into_iter().map(str::to_owned).collect::<Vec<_>>();
        write_string_list(&key_tags_path, &tags)
    }

    pub fn keys_for_tag(&self, tag: &str) -> Result<Vec<String>> {
        if tag.is_empty() {
            bail!("BICC cache tag must not be empty");
        }
        read_string_list(&self.tag_path(tag)?)
    }

    pub fn remove_tag(&self, tag: &str) -> Result<Vec<String>> {
        let tag_path = self.tag_path(tag)?;
        let keys = read_string_list(&tag_path)?;
        for key_id in &keys {
            let key_tags_path = self.root.join("key-tags").join(format!("{key_id}.json"));
            let mut tags = read_string_list(&key_tags_path)?;
            tags.retain(|existing| existing != tag);
            write_string_list(&key_tags_path, &tags)?;
        }
        remove_if_exists(&tag_path)?;
        Ok(keys)
    }

    pub fn remove_key_id(&self, key_id: &str) -> Result<bool> {
        validate_id(key_id)?;
        let reference_path = self.root.join("references").join(format!("{key_id}.ref"));
        let removed = match fs::remove_file(reference_path) {
            Ok(()) => true,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => false,
            Err(error) => return Err(error).context("Failed to remove BICC key reference"),
        };
        self.remove_key_tags(key_id)?;
        Ok(removed)
    }

    pub fn key_count(&self) -> Result<u64> {
        let count = fs::read_dir(self.root.join("references"))
            .context("Failed to list BICC references")?
            .count();
        Ok(count as u64)
    }

    /// Removes content-addressed data not reachable from any current key reference.
    pub fn prune_unreferenced(&self, storage: &TieredStorage) -> Result<()> {
        let refs_dir = self.root.join("references");
        let mut roots = std::collections::HashSet::new();
        for entry in fs::read_dir(&refs_dir).context("Failed to list BICC references")? {
            let root_id =
                fs::read_to_string(entry?.path()).context("Failed to read BICC root reference")?;
            validate_id(&root_id)?;
            roots.insert(root_id);
        }

        let manifests_dir = self.root.join("manifests");
        let mut reachable_chunks = std::collections::HashSet::new();
        for entry in fs::read_dir(&manifests_dir).context("Failed to list BICC manifests")? {
            let entry = entry?;
            let path = entry.path();
            let Some(root_id) = path.file_stem().and_then(|stem| stem.to_str()) else {
                continue;
            };
            if !roots.contains(root_id) {
                fs::remove_file(path).context("Failed to remove unreferenced BICC manifest")?;
                continue;
            }
            let manifest_bytes =
                fs::read(path).context("Failed to read reachable BICC manifest")?;
            let manifest = parse_manifest(&manifest_bytes)?;
            reachable_chunks.extend(manifest.chunks.into_iter().map(|chunk| chunk.storage_id));
        }

        for content_id in storage.content_ids()? {
            if !reachable_chunks.contains(&content_id) {
                storage.remove(&content_id)?;
            }
        }
        Ok(())
    }

    pub fn remove_references_for_chunks(&self, chunk_ids: &[String]) -> Result<u64> {
        if chunk_ids.is_empty() {
            return Ok(0);
        }
        let chunk_ids: std::collections::HashSet<&str> =
            chunk_ids.iter().map(String::as_str).collect();
        let refs_dir = self.root.join("references");
        let mut removed = 0;
        for entry in fs::read_dir(refs_dir).context("Failed to list BICC references")? {
            let entry = entry?;
            let root_id = fs::read_to_string(entry.path())
                .context("Failed to read BICC reference during eviction")?;
            let manifest_path = self.manifest_path(&root_id)?;
            let manifest_bytes =
                fs::read(manifest_path).context("Failed to load manifest during eviction")?;
            let manifest = parse_manifest(&manifest_bytes)?;
            if manifest
                .chunks
                .iter()
                .any(|chunk| chunk_ids.contains(chunk.storage_id.as_str()))
            {
                fs::remove_file(entry.path())
                    .context("Failed to invalidate reference to evicted cache content")?;
                if let Some(key_id) = entry.path().file_stem().and_then(|stem| stem.to_str()) {
                    self.remove_key_tags(key_id)?;
                }
                removed += 1;
            }
        }
        Ok(removed)
    }

    pub fn clear(&self) -> Result<()> {
        for name in ["manifests", "references", "tags", "key-tags"] {
            let path = self.root.join(name);
            if path.exists() {
                fs::remove_dir_all(&path).context("Failed to clear BICC Merkle metadata")?;
            }
            fs::create_dir_all(path).context("Failed to recreate BICC Merkle metadata")?;
        }
        Ok(())
    }

    fn key_id(&self, key: &str) -> String {
        blake3::hash(key.as_bytes()).to_hex().to_string()
    }

    fn tag_path(&self, tag: &str) -> Result<PathBuf> {
        if tag.is_empty() {
            bail!("BICC cache tag must not be empty");
        }
        let tag_id = blake3::hash(tag.as_bytes()).to_hex();
        Ok(self.root.join("tags").join(format!("{tag_id}.json")))
    }

    fn add_tag_key(&self, tag: &str, key_id: &str) -> Result<()> {
        let path = self.tag_path(tag)?;
        let mut keys = read_string_list(&path)?;
        if !keys.iter().any(|key| key == key_id) {
            keys.push(key_id.to_owned());
            keys.sort();
            write_string_list(&path, &keys)?;
        }
        Ok(())
    }

    fn remove_tag_key(&self, tag: &str, key_id: &str) -> Result<()> {
        let path = self.tag_path(tag)?;
        let mut keys = read_string_list(&path)?;
        keys.retain(|key| key != key_id);
        write_string_list(&path, &keys)
    }

    fn remove_key_tags(&self, key_id: &str) -> Result<()> {
        let path = self.root.join("key-tags").join(format!("{key_id}.json"));
        for tag in read_string_list(&path)? {
            self.remove_tag_key(&tag, key_id)?;
        }
        remove_if_exists(&path)
    }

    fn write_reference(&self, key: &str, root_id: &str) -> Result<()> {
        let path = self.reference_path(key)?;
        write_atomically(&path, root_id.as_bytes())
    }

    fn manifest_path(&self, root_id: &str) -> Result<PathBuf> {
        validate_id(root_id)?;
        Ok(self.root.join("manifests").join(format!("{root_id}.json")))
    }

    fn reference_path(&self, key: &str) -> Result<PathBuf> {
        if key.is_empty() {
            bail!("BICC cache key must not be empty");
        }
        let key_hash = blake3::hash(key.as_bytes()).to_hex();
        Ok(self.root.join("references").join(format!("{key_hash}.ref")))
    }
}

fn validate_id(id: &str) -> Result<()> {
    if id.len() != 64 || !id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        bail!("Invalid BLAKE3 content id");
    }
    Ok(())
}

fn parse_manifest(bytes: &[u8]) -> Result<Manifest> {
    let value: serde_json::Value =
        serde_json::from_slice(bytes).context("Failed to parse BICC Merkle manifest")?;
    match value.get("version").and_then(serde_json::Value::as_u64) {
        Some(1) => {
            let legacy: LegacyManifest = serde_json::from_value(value)
                .context("Failed to parse legacy BICC Merkle manifest")?;
            Ok(Manifest {
                version: legacy.version,
                length: legacy.length,
                chunks: legacy
                    .chunks
                    .into_iter()
                    .map(|content_hash| ManifestChunk {
                        storage_id: content_hash.clone(),
                        content_hash,
                    })
                    .collect(),
            })
        }
        Some(2) => {
            serde_json::from_value(value).context("Failed to parse BICC Merkle manifest version 2")
        }
        _ => bail!("Unsupported BICC Merkle manifest version"),
    }
}

fn write_atomically(path: &Path, bytes: &[u8]) -> Result<()> {
    let parent = path.parent().context("BICC metadata path has no parent")?;
    let mut temporary =
        tempfile::NamedTempFile::new_in(parent).context("Failed to create temporary metadata")?;
    std::io::Write::write_all(&mut temporary, bytes)
        .context("Failed to write temporary metadata")?;
    temporary
        .persist(path)
        .context("Failed to atomically publish BICC metadata")?;
    Ok(())
}

fn read_string_list(path: &Path) -> Result<Vec<String>> {
    match fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes).context("Failed to parse BICC tag index"),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(error) => Err(error).context("Failed to read BICC tag index"),
    }
}

fn write_string_list(path: &Path, values: &[String]) -> Result<()> {
    let bytes = serde_json::to_vec(values).context("Failed to serialize BICC tag index")?;
    write_atomically(path, &bytes)
}

fn remove_if_exists(path: &Path) -> Result<()> {
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error).context("Failed to remove BICC tag index"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn stores_and_reads_content_by_key() {
        let root = tempdir().unwrap();
        let dag = MerkleDAG::new(root.path()).unwrap();
        let storage = TieredStorage::new(root.path().join("tiers"), [0; 3]).unwrap();
        let compression = CompressionEngine::default();
        let data = vec![42_u8; CHUNK_SIZE + 11];

        let stats = dag
            .store("arbitrary/../key", &data, &compression, &storage, true)
            .unwrap();
        assert_eq!(
            dag.resolve("arbitrary/../key")
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                )
                .expect(
                    "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
                ),
            blake3::Hash::from_bytes(stats.root).to_hex().to_string()
        );
        let root_id = blake3::Hash::from_bytes(stats.root).to_hex();
        assert_eq!(
            dag.load(root_id.as_ref(), &compression, &storage, true)
                .unwrap()
                .unwrap(),
            data
        );
    }

    #[test]
    fn deduplicates_shared_chunks_and_keeps_keys_independent() {
        let root = tempdir().unwrap();
        let dag = MerkleDAG::new(root.path()).unwrap();
        let storage = TieredStorage::new(root.path().join("tiers"), [0; 3]).unwrap();
        let compression = CompressionEngine::default();
        let shared = vec![9_u8; CHUNK_SIZE];

        let first = dag
            .store("first", &shared, &compression, &storage, true)
            .unwrap();
        let second = dag
            .store("second", &shared, &compression, &storage, true)
            .unwrap();
        assert_eq!(first.root, second.root);
        assert_eq!(second.deduplicated_bytes, CHUNK_SIZE as u64);
        assert!(dag
            .remove_key("first")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"));
        assert!(dag
            .resolve("second")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")
            .is_some());
    }

    #[test]
    fn stores_unique_chunks_when_deduplication_is_disabled() {
        let root = tempdir().unwrap();
        let dag = MerkleDAG::new(root.path()).unwrap();
        let storage = TieredStorage::new(root.path().join("tiers"), [0; 3]).unwrap();
        let compression = CompressionEngine::default();
        let data = vec![3_u8; CHUNK_SIZE];

        let first = dag
            .store("first", &data, &compression, &storage, false)
            .unwrap();
        let second = dag
            .store("second", &data, &compression, &storage, false)
            .unwrap();

        assert_ne!(first.root, second.root);
        assert_eq!(storage.stats().unwrap().objects, 2);
        assert_eq!(second.deduplicated_bytes, 0);
        for (key, root) in [("first", first.root), ("second", second.root)] {
            let root_id = blake3::Hash::from_bytes(root).to_hex();
            assert_eq!(
                dag.load(root_id.as_ref(), &compression, &storage, false,)
                    .unwrap()
                    .unwrap(),
                data,
                "failed to load {key}"
            );
        }
    }

    #[test]
    fn reads_legacy_manifests() {
        let manifest = serde_json::json!({
            "version": 1,
            "length": 4,
            "chunks": ["aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]
        });
        let parsed = parse_manifest(&serde_json::to_vec(&manifest).unwrap()).unwrap();
        assert_eq!(parsed.version, 1);
        assert_eq!(parsed.length, 4);
        assert_eq!(parsed.chunks[0].storage_id, parsed.chunks[0].content_hash);
    }

    #[test]
    fn rejects_empty_keys() {
        let root = tempdir().unwrap();
        let dag = MerkleDAG::new(root.path()).unwrap();
        let storage = TieredStorage::new(root.path().join("tiers"), [0; 3]).unwrap();
        assert!(dag
            .store("", b"data", &CompressionEngine::default(), &storage, true)
            .is_err());
    }

    #[test]
    fn rejects_entries_that_exceed_total_tier_capacity() {
        let root = tempdir().unwrap();
        let dag = MerkleDAG::new(root.path()).unwrap();
        let storage = TieredStorage::new(root.path().join("tiers"), [64, 64, 64]).unwrap();
        dag.store(
            "keep",
            b"small",
            &CompressionEngine::default(),
            &storage,
            true,
        )
        .unwrap();
        let oversized = (0..=255).cycle().take(1_024).collect::<Vec<_>>();

        assert!(dag
            .store(
                "too-large",
                &oversized,
                &CompressionEngine::default(),
                &storage,
                true
            )
            .is_err());
        assert!(dag.resolve("keep").unwrap().as_deref().is_some());
        assert!(dag.resolve("too-large").unwrap().is_none());
    }
}
