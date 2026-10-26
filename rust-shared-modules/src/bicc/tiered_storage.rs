use anyhow::{bail, Context, Result};
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

const TIERS: [&str; 3] = ["hot", "warm", "cold"];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StorageTier {
    Hot,
    Warm,
    Cold,
}

impl StorageTier {
    fn from_index(index: usize) -> Self {
        match index {
            0 => Self::Hot,
            1 => Self::Warm,
            _ => Self::Cold,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct TieredStorageStats {
    pub hot_bytes: u64,
    pub warm_bytes: u64,
    pub cold_bytes: u64,
    pub objects: u64,
}

/// Compressed content-addressed blobs split across hot, warm, and cold tiers.
pub struct TieredStorage {
    root: PathBuf,
    capacities: [u64; 3],
    max_total_bytes: Option<u64>,
}

impl TieredStorage {
    pub fn new(root: impl Into<PathBuf>, capacities: [u64; 3]) -> Result<Self> {
        Self::with_total_capacity(root, capacities, None)
    }

    pub fn with_total_capacity(
        root: impl Into<PathBuf>,
        capacities: [u64; 3],
        max_total_bytes: Option<u64>,
    ) -> Result<Self> {
        let root = root.into();
        for tier in TIERS {
            fs::create_dir_all(root.join(tier))
                .with_context(|| format!("Failed to create {tier} cache tier"))?;
        }
        Ok(Self {
            root,
            capacities,
            max_total_bytes,
        })
    }

    pub fn ensure_batch_fits(&self, bytes: u64) -> Result<()> {
        let tier_capacity = if self.capacities.contains(&0) {
            None
        } else {
            Some(
                self.capacities
                    .iter()
                    .fold(0_u64, |total, capacity| total.saturating_add(*capacity)),
            )
        };
        let capacity = match (tier_capacity, self.max_total_bytes) {
            (Some(tiers), Some(total)) => Some(tiers.min(total)),
            (Some(tiers), None) => Some(tiers),
            (None, total) => total,
        };
        if capacity.is_some_and(|capacity| bytes > capacity) {
            bail!("Cache entry exceeds the configured storage capacity");
        }
        Ok(())
    }

    pub fn enforce_capacity(&self) -> Result<Vec<String>> {
        self.rebalance()
    }

    pub fn contains(&self, content_id: &str) -> Result<bool> {
        let name = object_name(content_id)?;
        for dir in self.tier_dirs() {
            if dir.join(name).is_file() {
                return Ok(true);
            }
        }
        Ok(false)
    }

    pub fn tier_of(&self, content_id: &str) -> Result<Option<StorageTier>> {
        let name = object_name(content_id)?;
        for (index, dir) in self.tier_dirs().into_iter().enumerate() {
            if dir.join(name).is_file() {
                return Ok(Some(StorageTier::from_index(index)));
            }
        }
        Ok(None)
    }

    /// Stores a new blob in hot storage and demotes least-recently-used blobs.
    /// Returns ids evicted because the configured total capacity was exceeded.
    pub fn store(&self, content_id: &str, bytes: &[u8]) -> Result<Vec<String>> {
        let name = object_name(content_id)?;
        if self.contains(content_id)? {
            return Ok(Vec::new());
        }

        let path = self.root.join("hot").join(name);
        write_atomically(&path, bytes)?;
        self.rebalance()
    }

    /// Loads a blob, promoting it to hot storage and updating its access time.
    pub fn load(&self, content_id: &str) -> Result<Option<Vec<u8>>> {
        self.load_with_policy(content_id, true)
    }

    pub fn load_with_policy(
        &self,
        content_id: &str,
        promote_to_hot: bool,
    ) -> Result<Option<Vec<u8>>> {
        let name = object_name(content_id)?;
        for (index, dir) in self.tier_dirs().into_iter().enumerate() {
            let path = dir.join(name);
            if !path.is_file() {
                continue;
            }
            let bytes = fs::read(&path).context("Failed to read cached content blob")?;
            let hot_path = self.root.join("hot").join(name);
            if index != 0 && promote_to_hot {
                fs::rename(&path, &hot_path).context("Failed to promote cache blob to hot tier")?;
                touch(&hot_path)?;
                self.rebalance()?;
            } else {
                touch(&path)?;
            }
            return Ok(Some(bytes));
        }
        Ok(None)
    }

    pub fn promote(&self, content_id: &str) -> Result<bool> {
        let name = object_name(content_id)?;
        let hot_path = self.root.join("hot").join(name);
        if hot_path.is_file() {
            touch(&hot_path)?;
            return Ok(false);
        }

        for dir in self.tier_dirs().into_iter().skip(1) {
            let path = dir.join(name);
            if !path.is_file() {
                continue;
            }
            fs::rename(&path, &hot_path).context("Failed to prefetch cache blob to hot tier")?;
            touch(&hot_path)?;
            self.rebalance()?;
            return Ok(true);
        }
        Ok(false)
    }

    pub fn remove(&self, content_id: &str) -> Result<bool> {
        let name = object_name(content_id)?;
        let mut removed = false;
        for dir in self.tier_dirs() {
            let path = dir.join(name);
            match fs::remove_file(path) {
                Ok(()) => removed = true,
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
                Err(error) => return Err(error).context("Failed to remove cache blob"),
            }
        }
        Ok(removed)
    }

    pub fn clear(&self) -> Result<()> {
        for tier in TIERS {
            let path = self.root.join(tier);
            if path.exists() {
                fs::remove_dir_all(&path).context("Failed to clear cache tier")?;
            }
            fs::create_dir_all(&path).context("Failed to recreate cache tier")?;
        }
        Ok(())
    }

    pub fn stats(&self) -> Result<TieredStorageStats> {
        let mut stats = TieredStorageStats::default();
        for (index, dir) in self.tier_dirs().into_iter().enumerate() {
            for entry in fs::read_dir(dir).context("Failed to list cache tier")? {
                let metadata = entry?.metadata().context("Failed to read blob metadata")?;
                if !metadata.is_file() {
                    continue;
                }
                match index {
                    0 => stats.hot_bytes += metadata.len(),
                    1 => stats.warm_bytes += metadata.len(),
                    _ => stats.cold_bytes += metadata.len(),
                }
                stats.objects += 1;
            }
        }
        Ok(stats)
    }

    pub fn content_ids(&self) -> Result<Vec<String>> {
        let mut ids = Vec::new();
        for dir in self.tier_dirs() {
            for entry in fs::read_dir(dir).context("Failed to list cache tier")? {
                let entry = entry?;
                if entry
                    .metadata()
                    .context("Failed to read cache blob metadata")?
                    .is_file()
                {
                    ids.push(entry.file_name().to_string_lossy().into_owned());
                }
            }
        }
        Ok(ids)
    }

    fn tier_dirs(&self) -> [PathBuf; 3] {
        TIERS.map(|tier| self.root.join(tier))
    }

    fn rebalance(&self) -> Result<Vec<String>> {
        let mut evicted = Vec::new();
        for index in 0..TIERS.len() {
            if self.capacities[index] == 0 {
                continue;
            }
            let dir = self.root.join(TIERS[index]);
            while directory_size(&dir)? > self.capacities[index] {
                let Some((path, id)) = oldest_blob(&dir)? else {
                    break;
                };
                if index + 1 < TIERS.len() {
                    let destination = self
                        .root
                        .join(TIERS[index + 1])
                        .join(path.file_name().context("Cache blob has no filename")?);
                    fs::rename(path, destination).context("Failed to demote cache blob")?;
                } else {
                    fs::remove_file(path).context("Failed to evict cache blob")?;
                    evicted.push(id);
                }
            }
        }
        if let Some(capacity) = self.max_total_bytes {
            while self.total_size()? > capacity {
                let Some(path) = self.oldest_blob_across_tiers()? else {
                    break;
                };
                let id = path
                    .file_name()
                    .context("Cache blob has no filename")?
                    .to_string_lossy()
                    .into_owned();
                fs::remove_file(path).context("Failed to enforce total cache capacity")?;
                evicted.push(id);
            }
        }
        Ok(evicted)
    }

    fn total_size(&self) -> Result<u64> {
        self.tier_dirs().into_iter().try_fold(0_u64, |total, dir| {
            Ok(total.saturating_add(directory_size(&dir)?))
        })
    }

    fn oldest_blob_across_tiers(&self) -> Result<Option<PathBuf>> {
        let mut oldest: Option<(SystemTime, PathBuf)> = None;
        for dir in self.tier_dirs() {
            for entry in fs::read_dir(dir).context("Failed to list cache tier")? {
                let entry = entry?;
                let metadata = entry
                    .metadata()
                    .context("Failed to read cache blob metadata")?;
                if !metadata.is_file() {
                    continue;
                }
                let modified = metadata.modified().unwrap_or(SystemTime::UNIX_EPOCH);
                if oldest.as_ref().is_none_or(|(time, _)| modified < *time) {
                    oldest = Some((modified, entry.path()));
                }
            }
        }
        Ok(oldest.map(|(_, path)| path))
    }
}

fn touch(path: &Path) -> Result<()> {
    File::options()
        .write(true)
        .open(path)
        .and_then(|file| file.set_modified(SystemTime::now()))
        .context("Failed to update cache access time")
}

fn object_name(content_id: &str) -> Result<&str> {
    if content_id.len() != 64 || !content_id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        bail!("Invalid BLAKE3 content id");
    }
    Ok(content_id)
}

fn directory_size(dir: &Path) -> Result<u64> {
    fs::read_dir(dir)
        .context("Failed to list cache tier")?
        .map(|entry| {
            entry
                .and_then(|entry| entry.metadata())
                .map(|metadata| metadata.len())
                .context("Failed to read cache blob metadata")
        })
        .try_fold(0_u64, |total, size| Ok(total.saturating_add(size?)))
}

fn oldest_blob(dir: &Path) -> Result<Option<(PathBuf, String)>> {
    let mut oldest: Option<(SystemTime, PathBuf, String)> = None;
    for entry in fs::read_dir(dir).context("Failed to list cache tier")? {
        let entry = entry?;
        let metadata = entry
            .metadata()
            .context("Failed to read cache blob metadata")?;
        if !metadata.is_file() {
            continue;
        }
        let modified = metadata.modified().unwrap_or(SystemTime::UNIX_EPOCH);
        let path = entry.path();
        let id = entry.file_name().to_string_lossy().into_owned();
        if oldest.as_ref().is_none_or(|(time, _, _)| modified < *time) {
            oldest = Some((modified, path, id));
        }
    }
    Ok(oldest.map(|(_, path, id)| (path, id)))
}

fn write_atomically(path: &Path, bytes: &[u8]) -> Result<()> {
    let parent = path.parent().context("Cache blob path has no parent")?;
    let mut temporary =
        tempfile::NamedTempFile::new_in(parent).context("Failed to create temporary cache blob")?;
    std::io::Write::write_all(&mut temporary, bytes)
        .context("Failed to write temporary cache blob")?;
    temporary
        .persist(path)
        .context("Failed to atomically publish cache blob")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn stores_promotes_and_reports_tiers() {
        let root = tempdir().unwrap();
        let storage = TieredStorage::new(root.path(), [4, 8, 16]).unwrap();
        let id = blake3::hash(b"blob").to_hex().to_string();
        storage.store(&id, b"blob").unwrap();
        assert_eq!(storage.stats().unwrap().hot_bytes, 4);
        assert_eq!(storage.load(&id).unwrap().unwrap(), b"blob");
    }

    #[test]
    fn demotes_and_evicts_oldest_content_at_capacity() {
        let root = tempdir().unwrap();
        let storage = TieredStorage::new(root.path(), [4, 4, 4]).unwrap();
        let first = blake3::hash(b"first").to_hex().to_string();
        let second = blake3::hash(b"second").to_hex().to_string();
        let third = blake3::hash(b"third").to_hex().to_string();

        storage.store(&first, b"1111").unwrap();
        storage.store(&second, b"2222").unwrap();
        storage.store(&third, b"3333").unwrap();

        let stats = storage.stats().unwrap();
        assert_eq!(stats.objects, 3);
        assert_eq!(stats.hot_bytes, 4);
        assert_eq!(stats.warm_bytes, 4);
        assert_eq!(stats.cold_bytes, 4);
    }

    #[test]
    fn follows_predictive_promotion_policy() {
        let root = tempdir().unwrap();
        let storage = TieredStorage::new(root.path(), [4, 0, 0]).unwrap();
        let first = blake3::hash(b"1111").to_hex().to_string();
        let second = blake3::hash(b"2222").to_hex().to_string();

        storage.store(&first, b"1111").unwrap();
        std::thread::sleep(std::time::Duration::from_millis(20));
        storage.store(&second, b"2222").unwrap();
        assert_eq!(storage.tier_of(&first).unwrap(), Some(StorageTier::Warm));

        assert_eq!(
            storage.load_with_policy(&first, false).unwrap().unwrap(),
            b"1111"
        );
        assert_eq!(storage.tier_of(&first).unwrap(), Some(StorageTier::Warm));

        storage.load_with_policy(&first, true).unwrap().unwrap();
        assert_eq!(storage.tier_of(&first).unwrap(), Some(StorageTier::Hot));
    }

    #[test]
    fn enforces_total_capacity_across_unlimited_tiers() {
        let root = tempdir().unwrap();
        let storage = TieredStorage::with_total_capacity(root.path(), [0; 3], Some(4)).unwrap();
        let first = blake3::hash(b"1111").to_hex().to_string();
        let second = blake3::hash(b"2222").to_hex().to_string();
        storage.store(&first, b"1111").unwrap();
        storage.store(&second, b"2222").unwrap();

        assert!(storage.contains(&first).unwrap() ^ storage.contains(&second).unwrap());
        assert!(storage.ensure_batch_fits(5).is_err());
    }

    #[test]
    fn refuses_path_traversal_ids() {
        let root = tempdir().unwrap();
        let storage = TieredStorage::new(root.path(), [4, 4, 4]).unwrap();
        assert!(storage.store("../outside", b"x").is_err());
    }
}
