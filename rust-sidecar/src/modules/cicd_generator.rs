//! CI/CD Generator Module - Generate GitHub Actions, GitLab CI, and Railway pipelines
//!
//! Provides automated CI/CD pipeline generation for generated apps:
//! - GitHub Actions workflows
//! - GitLab CI/CD pipelines
//! - Railway deployment configurations
//! - Testing, linting, and deployment stages
//! - Security scanning integration

use serde::{Deserialize, Serialize};
use tracing::info;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CICDConfig {
    pub app_name: String,
    pub app_type: String, // "nodejs", "python", "go", "rust", "static"
    pub platform: String, // "github", "gitlab", "railway"
    pub enable_tests: bool,
    pub enable_linting: bool,
    pub enable_security_scan: bool,
    pub enable_docker: bool,
    pub deploy_target: String, // "vercel", "railway", "aws", "custom"
}

impl Default for CICDConfig {
    fn default() -> Self {
        Self {
            app_name: "generated-app".to_string(),
            app_type: "nodejs".to_string(),
            platform: "github".to_string(),
            enable_tests: true,
            enable_linting: true,
            enable_security_scan: true,
            enable_docker: true,
            deploy_target: "vercel".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CICDOutput {
    pub workflow_file: String,
    pub workflow_path: String,
    pub readme_section: String,
}

/// Generate CI/CD configuration
pub fn generate_cicd_config(config: &CICDConfig) -> CICDOutput {
    info!(
        "Generating CI/CD config for {} on {}",
        config.app_name, config.platform
    );

    let (workflow_file, workflow_path) = match config.platform.as_str() {
        "github" => generate_github_actions(config),
        "gitlab" => generate_gitlab_ci(config),
        "railway" => generate_railway_config(config),
        _ => generate_github_actions(config), // Default to GitHub
    };

    let readme_section = generate_readme_section(config);

    CICDOutput {
        workflow_file,
        workflow_path,
        readme_section,
    }
}

/// Generate GitHub Actions workflow
fn generate_github_actions(config: &CICDConfig) -> (String, String) {
    let workflow = match config.app_type.as_str() {
        "nodejs" => generate_github_nodejs(config),
        "python" => generate_github_python(config),
        "go" => generate_github_go(config),
        "rust" => generate_github_rust(config),
        _ => generate_github_nodejs(config),
    };

    (workflow, ".github/workflows/ci.yml".to_string())
}

/// Generate GitHub Actions for Node.js
fn generate_github_nodejs(config: &CICDConfig) -> String {
    let mut workflow = String::new();

    workflow.push_str(&format!(
        r#"name: CI/CD Pipeline for {}

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main ]

env:
  NODE_VERSION: '20'

jobs:
"#,
        config.app_name
    ));

    // Lint job
    if config.enable_linting {
        workflow.push_str(
            r#"  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: ${ env.NODE_VERSION }
          cache: 'npm'
      - name: Install dependencies
        run: npm ci
      - name: Run linter
        run: npm run lint || true

"#,
        );
    }

    // Test job
    if config.enable_tests {
        workflow.push_str(
            r#"  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: ${ env.NODE_VERSION }
          cache: 'npm'
      - name: Install dependencies
        run: npm ci
      - name: Run tests
        run: npm test

"#,
        );
    }

    // Security scan job
    if config.enable_security_scan {
        workflow.push_str(
            r#"  security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Run npm audit
        run: npm audit --audit-level=moderate
      - name: Run Trivy vulnerability scanner
        uses: aquasecurity/trivy-action@master
        with:
          scan-type: 'fs'
          scan-ref: '.'
          format: 'sarif'
          output: 'trivy-results.sarif'

"#,
        );
    }

    // Build job
    workflow.push_str(
        r#"  build:
    runs-on: ubuntu-latest
    needs: [lint, test]
    steps:
      - uses: actions/checkout@v4
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: ${ env.NODE_VERSION }
          cache: 'npm'
      - name: Install dependencies
        run: npm ci
      - name: Build application
        run: npm run build
      - name: Upload build artifacts
        uses: actions/upload-artifact@v4
        with:
          name: build
          path: dist/

"#,
    );

    // Docker build job
    if config.enable_docker {
        workflow.push_str(&format!(
            r#"  docker:
    runs-on: ubuntu-latest
    needs: [build]
    steps:
      - uses: actions/checkout@v4
      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3
      - name: Login to Docker Hub
        uses: docker/login-action@v3
        with:
          username: ${{ secrets.DOCKER_USERNAME }}
          password: ${{ secrets.DOCKER_PASSWORD }}
      - name: Build and push
        uses: docker/build-push-action@v5
        with:
          context: .
          push: true
          tags: ${{ secrets.DOCKER_USERNAME }}/{0}:latest

"#,
            config.app_name.replace("-", "_")
        ));
    }

    // Deploy job
    workflow.push_str(&format!(
        r#"  deploy:
    runs-on: ubuntu-latest
    needs: [build]
    if: github.ref == 'refs/heads/main'
    environment: production
    steps:
      - uses: actions/checkout@v4
      - name: Deploy to {}
        run: |
          echo "Deploying to {}"
          # Add deployment commands here

"#,
        config.deploy_target, config.deploy_target
    ));

    workflow
}

/// Generate GitHub Actions for Python
fn generate_github_python(config: &CICDConfig) -> String {
    let mut workflow = String::new();

    workflow.push_str(&format!(
        r#"name: CI/CD Pipeline for {}

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main ]

env:
  PYTHON_VERSION: '3.11'

jobs:
"#,
        config.app_name
    ));

    if config.enable_linting {
        workflow.push_str(
            r#"  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Python
        uses: actions/setup-python@v5
        with:
          python-version: ${ env.PYTHON_VERSION }
          cache: 'pip'
      - name: Install dependencies
        run: pip install -r requirements.txt
      - name: Run pylint
        run: pylint src/ || true

"#,
        );
    }

    if config.enable_tests {
        workflow.push_str(
            r#"  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Python
        uses: actions/setup-python@v5
        with:
          python-version: ${ env.PYTHON_VERSION }
          cache: 'pip'
      - name: Install dependencies
        run: pip install -r requirements.txt
      - name: Run tests
        run: pytest

"#,
        );
    }

    workflow.push_str(&format!(
        r#"  deploy:
    runs-on: ubuntu-latest
    needs: [test]
    if: github.ref == 'refs/heads/main'
    environment: production
    steps:
      - uses: actions/checkout@v4
      - name: Deploy to {}
        run: echo "Deploying to {}"

"#,
        config.deploy_target, config.deploy_target
    ));

    workflow
}

/// Generate GitHub Actions for Go
fn generate_github_go(config: &CICDConfig) -> String {
    let mut workflow = String::new();

    workflow.push_str(&format!(
        r#"name: CI/CD Pipeline for {}

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main ]

env:
  GO_VERSION: '1.21'

jobs:
"#,
        config.app_name
    ));

    if config.enable_linting {
        workflow.push_str(
            r#"  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Go
        uses: actions/setup-go@v5
        with:
          go-version: ${ env.GO_VERSION }
          cache: true
      - name: Run go vet
        run: go vet ./...
      - name: Run golangci-lint
        uses: golangci/golangci-lint-action@v3

"#,
        );
    }

    if config.enable_tests {
        workflow.push_str(
            r#"  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Go
        uses: actions/setup-go@v5
        with:
          go-version: ${ env.GO_VERSION }
          cache: true
      - name: Run tests
        run: go test -v -race -coverprofile=coverage.out ./...
      - name: Upload coverage
        uses: codecov/codecov-action@v3

"#,
        );
    }

    workflow.push_str(
        r#"  build:
    runs-on: ubuntu-latest
    needs: [test]
    steps:
      - uses: actions/checkout@v4
      - name: Setup Go
        uses: actions/setup-go@v5
        with:
          go-version: ${ env.GO_VERSION }
          cache: true
      - name: Build
        run: go build -v -o main .
      - name: Upload artifact
        uses: actions/upload-artifact@v4
        with:
          name: binary
          path: main

"#,
    );

    workflow
}

/// Generate GitHub Actions for Rust
fn generate_github_rust(config: &CICDConfig) -> String {
    let mut workflow = String::new();

    workflow.push_str(&format!(
        r#"name: CI/CD Pipeline for {}

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main ]

env:
  RUST_VERSION: 'stable'

jobs:
"#,
        config.app_name
    ));

    if config.enable_linting {
        workflow.push_str(
            r#"  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Rust
        uses: actions-rust-lang/setup-rust-toolchain@v1
      - name: Run cargo clippy
        run: cargo clippy -- -D warnings
      - name: Run cargo fmt
        run: cargo fmt -- --check

"#,
        );
    }

    if config.enable_tests {
        workflow.push_str(
            r#"  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup Rust
        uses: actions-rust-lang/setup-rust-toolchain@v1
      - name: Run tests
        run: cargo test --verbose
      - name: Generate coverage
        uses: actions-rust-lang/cargo-tarpaulin@v1

"#,
        );
    }

    workflow.push_str(&format!(
        r#"  build:
    runs-on: ubuntu-latest
    needs: [test]
    steps:
      - uses: actions/checkout@v4
      - name: Setup Rust
        uses: actions-rust-lang/setup-rust-toolchain@v1
      - name: Build release
        run: cargo build --release
      - name: Upload artifact
        uses: actions/upload-artifact@v4
        with:
          name: binary
          path: target/release/{}

"#,
        config.app_name.replace("-", "_")
    ));

    workflow
}

/// Generate GitLab CI/CD pipeline
fn generate_gitlab_ci(config: &CICDConfig) -> (String, String) {
    let mut pipeline = String::new();

    pipeline.push_str(
        r#"stages:
  - lint
  - test
  - build
  - deploy

variables:
  NODE_ENV: test

"#,
    );

    if config.enable_linting {
        pipeline.push_str(
            r#"lint:
  stage: lint
  script:
    - npm ci
    - npm run lint || true
  only:
    - main
    - develop
    - merge_requests

"#,
        );
    }

    if config.enable_tests {
        pipeline.push_str(
            r#"test:
  stage: test
  script:
    - npm ci
    - npm test
  coverage: '/All files[^|]*\|[^|]*\s+([\d\.]+)/'
  only:
    - main
    - develop
    - merge_requests

"#,
        );
    }

    pipeline.push_str(&format!(
        r#"build:
  stage: build
  script:
    - npm ci
    - npm run build
  artifacts:
    paths:
      - dist/
  only:
    - main

deploy:
  stage: deploy
  script:
    - echo "Deploying to {}"
  only:
    - main
  when: manual
"#,
        config.deploy_target
    ));

    (pipeline, ".gitlab-ci.yml".to_string())
}

/// Generate Railway deployment configuration
fn generate_railway_config(_config: &CICDConfig) -> (String, String) {
    (
        r#"{
  "$schema": "https://railway.app/railway.schema.json",
  "build": {
    "builder": "NIXPACKS"
  },
  "deploy": {
    "healthcheckPath": "/health",
    "healthcheckTimeout": 300,
    "restartPolicyType": "ON_FAILURE"
  }
}
"#
        .to_string(),
        "railway.json".to_string(),
    )
}

/// Generate README section for CI/CD
fn generate_readme_section(config: &CICDConfig) -> String {
    let stages = format!(
        "{}{}{}{}",
        if config.enable_linting {
            "- **Lint**: Code quality checks\n"
        } else {
            ""
        },
        if config.enable_tests {
            "- **Test**: Automated test suite\n"
        } else {
            ""
        },
        if config.enable_security_scan {
            "- **Security**: Vulnerability scanning\n"
        } else {
            ""
        },
        if config.enable_docker {
            "- **Docker**: Container image build\n"
        } else {
            ""
        }
    );
    format!(
        r#"
## CI/CD Pipeline

This project uses {} for continuous integration and deployment.

### Workflow
The pipeline includes the following stages:
{}
- **Build**: Compiles the application
- **Deploy**: Deploys to {}

### Branch Protection
- Main branch requires:
  - All checks to pass
  - At least 1 approval (if configured)

### Environment Variables
Configure the following secrets in your CI/CD platform:
- `NODE_ENV`: Environment (development/production)
- `DATABASE_URL`: Database connection string
- `API_KEY`: API keys for external services

### Manual Deployment
To trigger a manual deployment:
```bash
# For GitHub
gh workflow run ci.yml

# For GitLab
# Go to CI/CD -> Pipelines and click "Play"
```
"#,
        config.platform, stages, config.deploy_target
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_generate_github_nodejs() {
        let config = CICDConfig {
            app_name: "test-app".to_string(),
            app_type: "nodejs".to_string(),
            platform: "github".to_string(),
            ..Default::default()
        };

        let (workflow, path) = generate_github_actions(&config);
        assert_eq!(path, ".github/workflows/ci.yml");
        assert!(workflow.contains("name: CI/CD Pipeline for test-app"));
        assert!(workflow.contains("jobs:"));
    }

    #[test]
    fn test_generate_gitlab_ci() {
        let config = CICDConfig {
            app_name: "test-app".to_string(),
            platform: "gitlab".to_string(),
            ..Default::default()
        };

        let (pipeline, _) = generate_gitlab_ci(&config);
        assert!(pipeline.contains("stages:"));
        assert!(pipeline.contains("deploy:"));
    }
}
