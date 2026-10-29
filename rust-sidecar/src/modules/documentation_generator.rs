//! Documentation Generator Module - Generate README, API docs, and architecture docs
//!
//! Provides automated documentation generation for generated apps:
//! - README.md with comprehensive sections
//! - OpenAPI/Swagger specification
//! - Architecture documentation
//! - API endpoint documentation
//! - Getting started guides

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use tracing::info;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentationConfig {
    pub app_name: String,
    pub app_description: String,
    pub app_type: String,
    pub author: String,
    pub license: String,
    pub enable_openapi: bool,
    pub enable_architecture: bool,
}

impl Default for DocumentationConfig {
    fn default() -> Self {
        Self {
            app_name: "generated-app".to_string(),
            app_description: "A generated application".to_string(),
            app_type: "nodejs".to_string(),
            author: "ByeBut".to_string(),
            license: "MIT".to_string(),
            enable_openapi: true,
            enable_architecture: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentationOutput {
    pub readme: String,
    pub openapi_spec: Option<String>,
    pub architecture_doc: Option<String>,
    pub api_doc: Option<String>,
}

/// Generate documentation
pub fn generate_documentation(
    config: &DocumentationConfig,
    files: &HashMap<String, String>,
) -> DocumentationOutput {
    info!("Generating documentation for {}", config.app_name);

    let readme = generate_readme(config, files);
    let openapi_spec = if config.enable_openapi {
        Some(generate_openapi_spec(config, files))
    } else {
        None
    };
    let architecture_doc = if config.enable_architecture {
        Some(generate_architecture_doc(config))
    } else {
        None
    };
    let api_doc = if config.enable_openapi {
        Some(generate_api_doc(config, files))
    } else {
        None
    };

    DocumentationOutput {
        readme,
        openapi_spec,
        architecture_doc,
        api_doc,
    }
}

/// Generate comprehensive README.md
fn generate_readme(config: &DocumentationConfig, _files: &HashMap<String, String>) -> String {
    format!(
        r#"# {}

{}

## Description

{}

## Features

- Modern {} application
- RESTful API
- Secure authentication
- Responsive design
- Comprehensive testing

## Installation

### Prerequisites

- Node.js 20 or higher
- npm or yarn
- PostgreSQL (optional)

### Setup

```bash
# Clone the repository
git clone <repository-url>
cd {}

# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with your configuration

# Run database migrations (if applicable)
npm run migrate

# Start development server
npm run dev
```

## Usage

### Development

```bash
npm run dev
```

### Production

```bash
npm run build
npm start
```

### Testing

```bash
npm test
```

## API Documentation

See [API.md](./API.md) for detailed API documentation.

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for system architecture details.

## Contributing

Contributions are welcome! Please follow these guidelines:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## License

This project is licensed under the {} License.

## Author

{}

## Support

For support, please open an issue or contact {}.
"#,
        config.app_name,
        config.app_description,
        config.app_description,
        config.app_type,
        config.app_name,
        config.license,
        config.author,
        config.author
    )
}

/// Generate OpenAPI/Swagger specification
fn generate_openapi_spec(config: &DocumentationConfig, _files: &HashMap<String, String>) -> String {
    format!(
        r#"openapi: 3.0.0
info:
  title: {} API
  description: {}
  version: 1.0.0
  contact:
    name: {}
    email: support@example.com
  license:
    name: {}

servers:
  - url: http://localhost:3000
    description: Development server
  - url: https://api.example.com
    description: Production server

paths:
  /health:
    get:
      summary: Health check endpoint
      responses:
        '200':
          description: Server is healthy
          content:
            application/json:
              schema:
                type: object
                properties:
                  status:
                    type: string
                    example: ok

  /api/v1/data:
    get:
      summary: Get data
      responses:
        '200':
          description: Successful response
          content:
            application/json:
              schema:
                type: array
                items:
                  type: object

components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT

security:
  - bearerAuth: []
"#,
        config.app_name, config.app_description, config.author, config.license
    )
}

/// Generate architecture documentation
fn generate_architecture_doc(config: &DocumentationConfig) -> String {
    format!(
        r#"# Architecture Documentation for {}

## Overview

This document describes the architecture of {}.

## System Components

### Frontend
- Framework: {}
- State Management: Local state + Context API
- UI Components: Custom components

### Backend
- Runtime: Node.js
- Framework: Express
- Database: PostgreSQL (optional)
- Cache: Redis (optional)

### API Layer
- RESTful API design
- JSON request/response format
- JWT authentication
- Rate limiting

## Data Flow

1. Client makes HTTP request
2. API Gateway validates request
3. Business logic processes request
4. Database operations (if needed)
5. Response returned to client

## Security

- JWT-based authentication
- Input validation
- SQL injection prevention
- XSS protection
- CORS configuration

## Deployment

- Containerized with Docker
- CI/CD pipeline automation
- Environment-specific configurations
- Health checks and monitoring

## Scalability

- Horizontal scaling support
- Load balancing ready
- Database connection pooling
- Caching strategy
"#,
        config.app_name, config.app_name, config.app_type
    )
}

/// Generate API documentation
fn generate_api_doc(config: &DocumentationConfig, _files: &HashMap<String, String>) -> String {
    format!(
        r#"# API Documentation for {}

## Base URL

- Development: `http://localhost:3000`
- Production: `https://api.example.com`

## Authentication

All API endpoints require JWT authentication in the Authorization header:

```
Authorization: Bearer <token>
```

## Endpoints

### Health Check

**GET** `/health`

Check if the API is running.

**Response:**
```json
{{
  "status": "ok"
}}
```

### Get Data

**GET** `/api/v1/data`

Retrieve data from the system.

**Query Parameters:**
- `page` (optional): Page number for pagination
- `limit` (optional): Items per page

**Response:**
```json
{{
  "data": [],
  "meta": {{
    "page": 1,
    "limit": 10,
    "total": 100
  }}
}}
```

## Error Handling

All errors follow this format:

```json
{{
  "error": {{
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": {{}}
  }}
}}
```

## Rate Limiting

- 100 requests per minute per IP
- Exceeding limits returns 429 status code

## Versioning

API version is included in the URL path: `/api/v1/`
"#,
        config.app_name
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_generate_readme() {
        let config = DocumentationConfig {
            app_name: "test-app".to_string(),
            ..Default::default()
        };
        let files = HashMap::new();
        let readme = generate_readme(&config, &files);

        assert!(readme.contains("# test-app"));
        assert!(readme.contains("## Installation"));
    }

    #[test]
    fn test_generate_openapi_spec() {
        let config = DocumentationConfig::default();
        let files = HashMap::new();
        let spec = generate_openapi_spec(&config, &files);

        assert!(spec.contains("openapi: 3.0.0"));
        assert!(spec.contains("paths:"));
    }
}
