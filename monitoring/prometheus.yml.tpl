# Prometheus config — ByeBut local mesh
# Scrapea /metrics de los sidecars. Auth via ?key= (los guards de :8080 y
# :8087 aceptan query param — mismo mecanismo que X-Sidecar-Key header).
global:
  scrape_interval: 15s
  evaluation_interval: 15s
  external_labels:
    cluster: byebut-local

rule_files:
  - /etc/prometheus/alerts-bicc.yml
  - /etc/prometheus/sidecar-alerts.yml

alerting:
  alertmanagers:
    - static_configs:
        - targets: ["alertmanager:9093"]

scrape_configs:
  # Los 6 sidecars exponen /metrics en formato Prometheus (text 0.0.4).
  # Auth via ?key= — los guards de todos aceptan el query param.
  - job_name: byebut-monolito-8080
    metrics_path: /metrics
    params:
      key: ["__SIDECAR_API_KEY__"]
    static_configs:
      - targets: ["host.docker.internal:8080"]
        labels:
          sidecar: byebut-sidecar

  - job_name: byebut-media-8083
    metrics_path: /metrics
    params:
      key: ["__SIDECAR_API_KEY__"]
    static_configs:
      - targets: ["host.docker.internal:8083"]
        labels:
          sidecar: rust-media-sidecar

  - job_name: byebut-autonomous-8084
    metrics_path: /metrics
    params:
      key: ["__SIDECAR_API_KEY__"]
    static_configs:
      - targets: ["host.docker.internal:8084"]
        labels:
          sidecar: rust-autonomous-sidecar

  - job_name: byebut-prediction-8087
    metrics_path: /metrics
    params:
      key: ["__SIDECAR_API_KEY__"]
    static_configs:
      - targets: ["host.docker.internal:8087"]
        labels:
          sidecar: rust-prediction-sidecar

  - job_name: byebut-gamedev-8090
    metrics_path: /metrics
    params:
      key: ["__SIDECAR_API_KEY__"]
    static_configs:
      - targets: ["host.docker.internal:8090"]
        labels:
          sidecar: rust-game-dev-sidecar

  - job_name: byebut-core-8091
    metrics_path: /metrics
    params:
      key: ["__SIDECAR_API_KEY__"]
    static_configs:
      - targets: ["host.docker.internal:8091"]
        labels:
          sidecar: rust-sidecar-core

  - job_name: prometheus
    static_configs:
      - targets: ["localhost:9090"]
