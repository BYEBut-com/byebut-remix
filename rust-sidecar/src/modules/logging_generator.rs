//! Logging and Metrics Generator Module - Generate structured logging and metrics configuration
//!
//! Provides automated logging and metrics setup for generated apps:
//! - Structured logging (JSON, console)
//! - Metrics collection (Prometheus, OpenTelemetry)
//! - Error tracking (Sentry integration)
//! - Performance monitoring
//! - Log aggregation setup

use serde::{Deserialize, Serialize};
use tracing::info;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoggingConfig {
    pub app_name: String,
    pub log_format: String, // "json", "console", "both"
    pub log_level: String,  // "debug", "info", "warn", "error"
    pub enable_metrics: bool,
    pub metrics_backend: String, // "prometheus", "opentelemetry"
    pub enable_sentry: bool,
    pub sentry_dsn: Option<String>,
}

impl Default for LoggingConfig {
    fn default() -> Self {
        Self {
            app_name: "generated-app".to_string(),
            log_format: "json".to_string(),
            log_level: "info".to_string(),
            enable_metrics: true,
            metrics_backend: "prometheus".to_string(),
            enable_sentry: false,
            sentry_dsn: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoggingOutput {
    pub logger_config: String,
    pub metrics_config: String,
    pub readme_section: String,
}

/// Generate logging and metrics configuration
pub fn generate_logging_config(config: &LoggingConfig) -> LoggingOutput {
    info!("Generating logging config for {}", config.app_name);

    let logger_config = generate_logger_config(config);
    let metrics_config = if config.enable_metrics {
        generate_metrics_config(config)
    } else {
        "# Metrics disabled\n".to_string()
    };
    let readme_section = generate_readme_section(config);

    LoggingOutput {
        logger_config,
        metrics_config,
        readme_section,
    }
}

/// Generate logger configuration
fn generate_logger_config(config: &LoggingConfig) -> String {
    match config.log_format.as_str() {
        "json" => generate_json_logger(config),
        "console" => generate_console_logger(config),
        "both" => generate_both_logger(config),
        _ => generate_json_logger(config),
    }
}

/// Generate JSON logger configuration
fn generate_json_logger(config: &LoggingConfig) -> String {
    format!(
        r#"// Structured JSON logging for {}
const pino = require('pino');

const logger = pino({{
  name: '{}',
  level: process.env.LOG_LEVEL || '{}',
  transport: {{
    target: 'pino-pretty',
    options: {{
      colorize: true,
      translateTime: 'SYS:standard',
      ignore: 'pid,hostname',
    }},
  }},
}});

module.exports = logger;
"#,
        config.app_name, config.app_name, config.log_level
    )
}

/// Generate console logger configuration
fn generate_console_logger(config: &LoggingConfig) -> String {
    format!(
        r#"// Console logging for {}
const winston = require('winston');

const logger = winston.createLogger({{
  level: process.env.LOG_LEVEL || '{}',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({{ timestamp, level, message, ...meta }}) => {{
      return `${{timestamp}} [${{level}}]: ${{message}} ${{Object.keys(meta).length ? JSON.stringify(meta) : ''}}`;
    }})
  ),
  transports: [
    new winston.transports.Console(),
  ],
}});

module.exports = logger;
"#,
        config.app_name, config.log_level
    )
}

/// Generate both JSON and console logger
fn generate_both_logger(config: &LoggingConfig) -> String {
    format!(
        r#"// Dual format logging for {}
const pino = require('pino');

const isDevelopment = process.env.NODE_ENV === 'development';

const logger = pino({{
  name: '{}',
  level: process.env.LOG_LEVEL || '{}',
  transport: isDevelopment ? {{
    target: 'pino-pretty',
    options: {{
      colorize: true,
      translateTime: 'SYS:standard',
    }},
  }} : undefined,
}});

module.exports = logger;
"#,
        config.app_name, config.app_name, config.log_level
    )
}

/// Generate metrics configuration
fn generate_metrics_config(config: &LoggingConfig) -> String {
    match config.metrics_backend.as_str() {
        "prometheus" => generate_prometheus_config(config),
        "opentelemetry" => generate_opentelemetry_config(config),
        _ => generate_prometheus_config(config),
    }
}

/// Generate Prometheus metrics configuration
fn generate_prometheus_config(config: &LoggingConfig) -> String {
    format!(
        r#"// Prometheus metrics for {}
const promClient = require('prom-client');

const register = new promClient.Registry();

// Default metrics (CPU, memory, etc.)
promClient.collectDefaultMetrics({{ register }});

// Custom metrics
const httpRequestDuration = new promClient.Histogram({{
  name: '{}_http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.1, 0.5, 1, 2, 5],
}});

const httpRequestsTotal = new promClient.Counter({{
  name: '{}_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
}});

register.registerMetric(httpRequestDuration);
register.registerMetric(httpRequestsTotal);

// Metrics endpoint
app.get('/metrics', async (req, res) => {{
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
}});

module.exports = {{ register, httpRequestDuration, httpRequestsTotal }};
"#,
        config.app_name.replace("-", "_"),
        config.app_name.replace("-", "_"),
        config.app_name.replace("-", "_")
    )
}

/// Generate OpenTelemetry configuration
fn generate_opentelemetry_config(config: &LoggingConfig) -> String {
    format!(
        r#"// OpenTelemetry metrics for {}
const NodeTracerProvider = require('@opentelemetry/sdk-trace-node').NodeTracerProvider;
const Resource = require('@opentelemetry/resources').Resource;
const SemanticResourceAttributes = require('@opentelemetry/semantic-conventions').SemanticResourceAttributes;
const SimpleSpanProcessor = require('@opentelemetry/sdk-trace-base').SimpleSpanProcessor;
const JaegerExporter = require('@opentelemetry/exporter-trace-jaeger').JaegerExporter;

const resource = new Resource({{
  [SemanticResourceAttributes.SERVICE_NAME]: '{}',
}});

const provider = new NodeTracerProvider({{ resource }});

const exporter = new JaegerExporter({{
  endpoint: process.env.JAEGER_ENDPOINT || 'http://localhost:14268/api/traces',
}});

provider.addSpanProcessor(new SimpleSpanProcessor(exporter));
provider.register();

module.exports = provider;
"#,
        config.app_name, config.app_name
    )
}

/// Generate README section for logging
fn generate_readme_section(config: &LoggingConfig) -> String {
    format!(
        r#"
## Logging and Monitoring

### Logging

This application uses structured logging with {} format.

**Log Levels:**
- `debug`: Detailed debugging information
- `info`: General informational messages
- `warn`: Warning messages
- `error`: Error messages

**Configuration:**
```bash
# Set log level
export LOG_LEVEL=info
```

### Metrics

Metrics are collected using {}.

**Available Metrics:**
- HTTP request duration (histogram)
- HTTP request count (counter)
- System metrics (CPU, memory)

**Metrics Endpoint:**
- `/metrics`: Prometheus-compatible metrics

**View Metrics:**
```bash
curl http://localhost:3000/metrics
```

### Error Tracking

{} Sentry is enabled for error tracking.

**Sentry DSN:** Set via `SENTRY_DSN` environment variable.

### Monitoring Dashboard

Recommended dashboards:
- Grafana for metrics visualization
- Jaeger for distributed tracing
- Sentry for error tracking
"#,
        config.log_format,
        config.metrics_backend,
        if config.enable_sentry {
            "Enabled"
        } else {
            "Disabled"
        }
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_generate_json_logger() {
        let config = LoggingConfig {
            app_name: "test-app".to_string(),
            log_format: "json".to_string(),
            ..Default::default()
        };

        let logger = generate_json_logger(&config);
        assert!(logger.contains("pino"));
        assert!(logger.contains("test-app"));
    }

    #[test]
    fn test_generate_prometheus_config() {
        let config = LoggingConfig {
            app_name: "test-app".to_string(),
            metrics_backend: "prometheus".to_string(),
            ..Default::default()
        };

        let metrics = generate_prometheus_config(&config);
        assert!(metrics.contains("promClient"));
        assert!(metrics.contains("/metrics"));
    }
}
