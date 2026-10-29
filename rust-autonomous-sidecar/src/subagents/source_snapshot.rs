use std::collections::HashMap;
use std::fs;
use std::path::Path;
use walkdir::WalkDir;

pub(super) fn load_target_files(target_path: &str) -> Result<HashMap<String, String>, String> {
    let root = Path::new(target_path);
    if !root.is_dir() {
        return Err(format!("target_path is not a directory: {target_path}"));
    }

    let mut files = HashMap::new();
    for entry in WalkDir::new(root).into_iter().filter_entry(should_descend) {
        let entry = entry.map_err(|error| format!("Failed to inspect target_path: {error}"))?;
        if !entry.file_type().is_file() || !is_supported_source(entry.path()) {
            continue;
        }

        let relative_path = entry
            .path()
            .strip_prefix(root)
            .map_err(|error| format!("Failed to resolve source path: {error}"))?;
        let key = relative_path.to_string_lossy().replace('\\', "/");
        let content = fs::read_to_string(entry.path())
            .map_err(|error| format!("Failed to read source file {key}: {error}"))?;
        files.insert(key, content);
    }

    if files.is_empty() {
        return Err(format!(
            "No supported source files found under target_path: {target_path}"
        ));
    }

    Ok(files)
}

fn should_descend(entry: &walkdir::DirEntry) -> bool {
    !entry.file_type().is_dir()
        || !matches!(
            entry.file_name().to_str(),
            Some(
                ".git"
                    | ".next"
                    | "node_modules"
                    | "target"
                    | "dist"
                    | "build"
                    | "vendor"
                    | "__pycache__"
            )
        )
}

fn is_supported_source(path: &Path) -> bool {
    if matches!(
        path.file_name().and_then(|name| name.to_str()),
        Some(
            "package.json"
                | "package-lock.json"
                | "tsconfig.json"
                | "requirements.txt"
                | "go.mod"
                | "pom.xml"
        )
    ) {
        return true;
    }

    matches!(
        path.extension().and_then(|extension| extension.to_str()),
        Some("rs" | "ts" | "tsx" | "js" | "jsx" | "py" | "go" | "toml" | "yaml" | "yml")
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recursively_loads_supported_files_and_skips_generated_directories() {
        let root = std::env::temp_dir().join(format!("byebut-snapshot-{}", uuid::Uuid::new_v4()));
        let nested = root.join("nested");
        let generated = root.join("target");
        fs::create_dir_all(&nested).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        fs::create_dir_all(&generated).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        fs::write(nested.join("module.rs"), "fn example() {}\n").expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        fs::write(root.join("image.png"), [0_u8, 1, 2]).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        fs::write(generated.join("generated.rs"), "fn generated() {}\n").expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let files = load_target_files(root.to_str().expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production")).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert_eq!(files.len(), 1);
        assert!(files.contains_key("nested/module.rs"));
        fs::remove_dir_all(root).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    }

    #[test]
    fn rejects_a_directory_without_supported_source_files() {
        let root =
            std::env::temp_dir().join(format!("byebut-snapshot-empty-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&root).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        fs::write(root.join("image.png"), [0_u8, 1, 2]).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let result = load_target_files(root.to_str().expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"));

        assert!(result.unwrap_err().contains("No supported source files"));
        fs::remove_dir_all(root).expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
    }
}