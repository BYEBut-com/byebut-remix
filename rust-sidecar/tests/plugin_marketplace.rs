use actix_web::{test as actix_test, web, App};
use byebut_sidecar::api::plugins;
use byebut_sidecar::modules::plugin_marketplace::{
    validate_package, InstallLocalRequest, PluginManifest, PluginMarketplace,
    PluginMarketplaceError, MAX_FILES, MAX_FILE_BYTES, MAX_PACKAGE_BYTES,
};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

struct TestStore {
    root: PathBuf,
    marketplace: PluginMarketplace,
}

impl TestStore {
    fn new() -> Self {
        let root = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("target")
            .join("plugin-marketplace-tests")
            .join(Uuid::new_v4().to_string());
        let marketplace = PluginMarketplace::initialize_at(&root)
            .expect("isolated plugin marketplace initializes");
        Self { root, marketplace }
    }
}

impl Drop for TestStore {
    fn drop(&mut self) {
        if let Err(error) = fs::remove_dir_all(&self.root) {
            if error.kind() != std::io::ErrorKind::NotFound {
                eprintln!("test storage cleanup failed: {error}");
            }
        }
    }
}

fn manifest(id: &str) -> PluginManifest {
    PluginManifest {
        id: id.to_owned(),
        name: "Inert test package".to_owned(),
        version: "1.0.0".to_owned(),
        description: "Source-only test fixture".to_owned(),
    }
}

fn files(entries: &[(&str, &str)]) -> BTreeMap<String, String> {
    entries
        .iter()
        .map(|(path, contents)| ((*path).to_owned(), (*contents).to_owned()))
        .collect()
}

#[test]
fn manifest_requires_safe_identifier_and_rejects_origin_fields() {
    let valid_files = files(&[("src/lib.rs", "pub fn inert() {}")]);
    assert!(validate_package(&manifest("safe-plugin_1.0"), &valid_files).is_ok());
    assert!(validate_package(&manifest("../escape"), &valid_files).is_err());

    let origin_field =
        r#"{"id":"safe","name":"Safe","version":"1","origin":"https://example.invalid/repo.git"}"#;
    assert!(serde_json::from_str::<PluginManifest>(origin_field).is_err());

    let request_url_field = r#"{"manifest":{"id":"safe","name":"Safe","version":"1"},"files":{"src/lib.rs":"x"},"url":"https://example.invalid/repo.git"}"#;
    assert!(serde_json::from_str::<InstallLocalRequest>(request_url_field).is_err());
}

#[test]
fn enforces_file_count_individual_and_total_size_limits() {
    let too_large_file = files(&[("src/data.txt", &"x".repeat(MAX_FILE_BYTES + 1))]);
    assert!(validate_package(&manifest("large-file"), &too_large_file).is_err());

    let mut too_many_files = BTreeMap::new();
    for index in 0..=MAX_FILES {
        too_many_files.insert(format!("src/file-{index}.txt"), "x".to_owned());
    }
    assert!(validate_package(&manifest("many-files"), &too_many_files).is_err());

    let mut oversized_package = BTreeMap::new();
    for index in 0..5 {
        oversized_package.insert(format!("src/file-{index}.txt"), "x".repeat(450 * 1024));
    }
    assert!(validate_package(&manifest("large-package"), &oversized_package).is_err());
    assert!(MAX_PACKAGE_BYTES < 5 * 450 * 1024);
}

#[test]
fn rejects_traversal_sensitive_build_and_executable_paths() {
    for path in [
        "../escape.txt",
        "src/../../escape.txt",
        "/absolute.txt",
        "C:/absolute.txt",
        r"src\windows-path.txt",
        ".env",
        ".env.production",
        "config/credentials.json",
        "keys/private-key.pem",
        "certs/root.crt",
        "supabase/migrations/001.sql",
        "target/debug/output.txt",
        "src/plugin.exe",
        "src/plugin.dll",
        "scripts/run.ps1",
        "scripts/run.sh",
        "scripts/run.py",
        "scripts/run.js",
        "build.rs",
    ] {
        let package_files = files(&[(path, "inert text")]);
        assert!(
            validate_package(&manifest("rejected"), &package_files).is_err(),
            "path was not rejected: {path}"
        );
    }
}

#[test]
fn local_install_is_inert_staged_and_rejects_duplicate_ids() {
    let store = TestStore::new();
    let source_files = files(&[
        ("README.md", "No code is loaded or executed."),
        ("src/lib.rs", "pub fn inert() {}"),
    ]);

    let entry = store
        .marketplace
        .install_local(manifest("local-inert"), source_files)
        .expect("local package stages");

    assert_eq!(entry.status, "staged_not_executable");
    assert!(!entry.executable);
    assert_eq!(entry.checksum_sha256.len(), 64);

    let staging_root = store.root.join("staging");
    let mut staged_directories = fs::read_dir(&staging_root)
        .expect("staging directory exists")
        .map(|entry| entry.expect("staging entry reads").path());
    let package_directory = staged_directories
        .next()
        .expect("one package directory is staged");
    assert!(staged_directories.next().is_none());
    assert!(package_directory.starts_with(&staging_root));
    assert!(package_directory.join("manifest.json").is_file());
    assert!(package_directory.join("package.json").is_file());
    let package_bytes =
        fs::read(package_directory.join("package.json")).expect("package bundle is readable");
    assert_eq!(
        format!("{:x}", Sha256::digest(package_bytes)),
        entry.checksum_sha256
    );
    assert_eq!(
        fs::read_to_string(package_directory.join("files/src/lib.rs"))
            .expect("source file remains text"),
        "pub fn inert() {}"
    );

    let duplicate = store
        .marketplace
        .install_local(
            manifest("LOCAL-INERT"),
            files(&[("README.md", "another package")]),
        )
        .expect_err("duplicate package ids are blocked");
    assert!(matches!(duplicate, PluginMarketplaceError::DuplicateId));
    assert_eq!(
        store
            .marketplace
            .list_catalog()
            .expect("catalog query succeeds")
            .len(),
        1
    );
    assert_eq!(
        fs::read_dir(staging_root)
            .expect("staging directory remains readable")
            .count(),
        1,
        "failed duplicate install leaves no staged files"
    );
}

#[actix_web::test]
async fn api_exposes_catalog_and_local_install_only() {
    let store = TestStore::new();
    let app = actix_test::init_service(
        App::new()
            .app_data(web::Data::new(store.marketplace.clone()))
            .configure(plugins::configure),
    )
    .await;

    let response = actix_test::call_service(
        &app,
        actix_test::TestRequest::get()
            .uri("/api/v1/plugins/marketplace")
            .peer_addr(std::net::SocketAddr::from(([127, 0, 0, 1], 1234)))
            .to_request(),
    )
    .await;
    assert!(response.status().is_success());
    let entries: Vec<serde_json::Value> = actix_test::read_body_json(response).await;
    assert!(entries.is_empty());

    let request = serde_json::json!({
        "manifest": {
            "id": "api-staged",
            "name": "API staged package",
            "version": "1.0.0"
        },
        "files": {
            "src/lib.rs": "pub fn inert() {}"
        }
    });
    let response = actix_test::call_service(
        &app,
        actix_test::TestRequest::post()
            .uri("/api/v1/plugins/marketplace/install-local")
            .peer_addr(std::net::SocketAddr::from(([127, 0, 0, 1], 1234)))
            .set_json(request)
            .to_request(),
    )
    .await;
    assert_eq!(response.status(), actix_web::http::StatusCode::CREATED);
    let entry: serde_json::Value = actix_test::read_body_json(response).await;
    assert_eq!(entry["status"], "staged_not_executable");
    assert_eq!(entry["executable"], false);

    let response = actix_test::call_service(
        &app,
        actix_test::TestRequest::get()
            .uri("/api/v1/plugins/marketplace/")
            .peer_addr(std::net::SocketAddr::from(([127, 0, 0, 1], 1234)))
            .to_request(),
    )
    .await;
    assert!(response.status().is_success());
    let entries: Vec<serde_json::Value> = actix_test::read_body_json(response).await;
    assert_eq!(entries.len(), 1);
}

#[actix_web::test]
async fn api_rejects_non_loopback_peers_for_reads_and_writes() {
    let store = TestStore::new();
    let app = actix_test::init_service(
        App::new()
            .app_data(web::Data::new(store.marketplace.clone()))
            .configure(plugins::configure),
    )
    .await;

    let response = actix_test::call_service(
        &app,
        actix_test::TestRequest::get()
            .uri("/api/v1/plugins/marketplace")
            .peer_addr(std::net::SocketAddr::from(([192, 0, 2, 1], 1234)))
            .to_request(),
    )
    .await;
    assert_eq!(response.status(), actix_web::http::StatusCode::FORBIDDEN);

    let response = actix_test::call_service(
        &app,
        actix_test::TestRequest::post()
            .uri("/api/v1/plugins/marketplace/install-local")
            .peer_addr(std::net::SocketAddr::from(([192, 0, 2, 1], 1234)))
            .set_json(serde_json::json!({
                "manifest": {
                    "id": "remote-denied",
                    "name": "Must not stage",
                    "version": "1.0.0"
                },
                "files": {
                    "README.md": "This request must not write files."
                }
            }))
            .to_request(),
    )
    .await;
    assert_eq!(response.status(), actix_web::http::StatusCode::FORBIDDEN);
    assert!(store
        .marketplace
        .list_catalog()
        .expect("catalog query succeeds")
        .is_empty());
    assert_eq!(
        fs::read_dir(store.root.join("staging"))
            .expect("staging remains accessible")
            .count(),
        0,
        "non-loopback requests must not write package files"
    );
}
