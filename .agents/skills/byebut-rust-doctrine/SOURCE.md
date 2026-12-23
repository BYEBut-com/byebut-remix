---
name: byebut-rust-doctrine
description: Proveniencia de la skill byebut-rust-doctrine
source: destilada de "The Rust Programming Language" (doc.rust-lang.org/book, edition 2024, capítulos 1–22 + apéndices A–G) por sesión Devin 2026-12-21, a pedido del usuario ("algún agente tiene que estar entendido absolutamente esto")
verified_against:
  - rust-sidecar/Cargo.toml, rust-shared-modules/Cargo.toml, rust-sidecar-core/Cargo.toml, rust-autonomous-sidecar/Cargo.toml, rust-prediction-sidecar/Cargo.toml, rust-llm-sidecar/Cargo.toml, rust-game-dev-sidecar/Cargo.toml, rust-media-sidecar/Cargo.toml, rust-dev-core-gateway/Cargo.toml, rust-tech-lead-sidecar/Cargo.toml, rust-superarita-sidecar/Cargo.toml
  - AGENTS.md §3 mapa del repo
  - https://doc.rust-lang.org/book/print.html (libro completo descargado y verificado capítulo por capítulo contra el índice)
last_verified: 2026-12-21
---

Notas de mantenimiento:

- El libro es living documentation — re-verificar contra `print.html`
  cuando haya nueva edition (2024 → siguiente).
- La tabla de crates del SKILL.md es una foto; la verdad volátil vive en
  `docs/STATE.md` y en los `Cargo.toml` de disco.
- Si un sidecar cambia de stack (ej. actix → axum), actualizar la tabla.
