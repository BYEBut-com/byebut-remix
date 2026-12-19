# Social Engineering Detector — Spec

> **Estado**: ✅ spec aprobada para implementación (2026-12-17)
> **Origen**: análisis del documental `knowledge/audio-transcripts/documental_2026-12-17.transcript.md` (episodio "Lo que no se ve", criminóloga invitada) + fact-check de claims.
> **Doctrina fuente**: los ataques de ingeniería social no hackean sistemas — hackean al humano. Apagan el "Sistema 2" (razonamiento, Kahneman) con urgencia/miedo/pánico y dejan activo el "Sistema 1" (impulsivo). La defensa es reactivar el Sistema 2 en el punto de decisión.

## 1. Problema

Los mensajes de smishing/phishing ya no son genéricos: vienen hiper-personalizados con datos filtrados de breaches (nombre, dirección, última factura), lo que genera "halo de credibilidad". Las defensas por keywords simples fallan porque el texto es correcto en forma — el vector es **psicológico**, no técnico.

## 2. Alcance

Detector de riesgo de ingeniería social para **contenido entrante** (mensajes, emails reenviados, links pegados, texto de formularios). No reemplaza antivirus ni DLP: es una capa de scoring conductual/lingüístico.

### In scope (v1)

- Scoring de texto libre (es/en) → nivel de riesgo + señales explicadas.
- Análisis de URLs (dominio, typosquatting, edad del dominio si hayWHOIS, shorteners).
- Clasificación de patrones de pretexto (paquete, banco, gobierno, marketplace, sextorsión).
- "Sistema-2 friction": payload de UI para interponer confirmación antes de acciones derivadas del contenido.

### Out of scope (v1)

- Audio/video deepfake detection (ver §7, fase 2).
- Integración con gateways de mensajería reales (WhatsApp/SMS) — v1 es API + widget.
- Entrenamiento de modelo propio — v1 es heurísticas + reglas + LLM opcional.

## 3. Modelo de amenaza (del documental, verificado)

| TTP | Descripción | Señal detectable |
|---|---|---|
| Pretexto de entrega | "Tu paquete no pudo entregarse, confirma dirección" | urgencia + link + pedido de datos |
| Autoridad falsa | "Multa DGT", "AFIP/DGI", "Banco" | institución + monto + deadline |
| Presión de tiempo | "24hs", "cuenta se suspende hoy" | deadline explícito corto |
| Personalización leak | nombre/datos reales del objetivo | el atacante SABE algo — score por credibilidad |
| Sextorsión | vínculo de confianza → fotos → extorsión | patrón conversacional, no texto único |
| Kit por suscripción | plantillas estandarizadas de "startups del cybercrime" | similitud de plantilla entre mensajes = campaña |

## 4. Arquitectura propuesta

```
contenido entrante
      │
      ▼
┌─────────────────────────────┐
│ SocialEngineeringScorer     │  módulo nuevo rust-sidecar
│  (heurísticas deterministas)│  src/modules/social_engineering.rs
└─────────────┬───────────────┘
              │ score 0-100 + signals[]
              ▼
┌─────────────────────────────┐
│ POST /api/security/se/scan  │  api/security.rs (scope /security existente)
│  {allowed, risk_score,      │
│   signals, friction_advice} │
└─────────────┬───────────────┘
              ▼
   frontend: banner/inline warning
   (reactivar Sistema 2 antes del clic)
              │ opcional
              ▼
   fact-check service :? para claims específicos
   swarm SecurityAgent para investigación profunda
```

### Reuso de piezas existentes

- `api/security.rs` ya tiene scope `/security` con DLP/DPI/egress → agregar `/se/scan` ahí.
- `IntelligenceEngine::calculate_exfiltration_risk` / `scan_packet_content` (`modules/intelligence_engine.rs`) → patrón de scoring ya existente, imitar contrato.
- Fact-checker (`docs/FACTCHECK_API.md`) → verificar URLs/dominios y claims en segundo paso.
- SecuritySentry → loguear detecciones en audit log (hash del contenido, no el contenido — PII).
- knowledge battery: los 3 records `research:cybersecurity` destilados alimentan el RAG de los agentes que consuman esto.

## 5. Señales del scorer (v1 — deterministas)

### 5.1 Triggers de Sistema-1 (pesos)

| Señal | Peso | Ejemplos |
|---|---|---|
| Urgencia/deadline | +15 | "24 horas", "vence hoy", "suspensión inmediata" |
| Amenaza de pérdida | +15 | "cuenta bloqueada", "multarse", "se eliminará" |
| Pedido de credenciales/pago | +20 | "verificar cuenta", "confirma tu tarjeta", "contraseña" |
| Link acortador/redirect | +10 | bit.ly, t.co, dominios con redirect |
| Typosquatting | +20 | "paypa1", "g0v.co", "mercad0pago" (edit distance vs whitelist de marcas) |
| Institución + monto | +10 | "DGI", "BCU", "Mercado Pago", "AFIP" + UYU/USD |
| Salud emocional | +10 | "familia en riesgo", "no puedes permitirte" |
| Datos personales inesperados | +15 | el mensaje cita dirección/factura/nombre del destinatario |
| Sextorsión keywords | +25 | "fotos", "videos íntimos", "pagar para que no se difunda" |

### 5.2 Señales atenuantes (restan)

- Dominio oficial verificado (whitelist de marcas UY/LatAm: mercadopago.com.uy, gub.uy, etc.) → −40
- Remitente autenticado (SPF/DKIM si viene de email) → −30
- Sin link ni pedido de acción → −20

### 5.3 Umbrales → acción

| Score | Nivel | Acción UI |
|---|---|---|
| <30 | OK | nada |
| 30–59 | Sospechoso | badge amarillo + tooltip "verificá por canal oficial" |
| 60–79 | Alto | banner + fricción: checkbox "Entiendo el riesgo, continuar" antes de abrir link/acción |
| ≥80 | Crítico | bloqueo del link + CTA "reportar" + sugerir canal oficial |

## 6. API contract (borrador)

```
POST /api/security/se/scan
{
  "content": "string (texto del mensaje)",
  "urls": ["https://..."],            // opcional
  "context": {                        // opcional: datos que el atacante podría saber
    "known_name": "...", "known_address": "..."
  }
}
→ 200 {
  "allowed": true,
  "risk_score": 72,
  "level": "high",
  "signals": [{"rule": "urgency_deadline", "weight": 15, "evidence": "vence hoy"}],
  "mitigations": ["Verificá el paquete desde la app oficial del correo", "No ingreses credenciales en el link"],
  "friction_advice": {"require_confirmation": true, "cooldown_seconds": 5}
}
```

## 7. Fase 2 — Deepfake/audio (post-v1)

Del fact-check: clonado de voz zero-shot funciona con ~3-30s de audio limpio (10s ≈ 96/100 similitud en test Facecam; ElevenLabs sugiere 2-3min para calidad profesional). Implicancias:

- Todo audio de voz persistido (`rust-media-sidecar/recordings/`) debe tener **TTL + consentimiento explícito** — 10s de voz limpia ya es material de clonación.
- Detector de audio sintético: whisper/encoder de embeddings + clasificador (AASIST/RawNet-like) como sidecar opcional.
- Watermark de consentimiento en metadata WAV (campo custom `byebut_consent`).

## 8. Verificación / DoD

- [ ] `cargo test` en módulo nuevo: ≥15 casos (positivos por señal + negativos legítimos).
- [ ] Fixture corpus: 20 mensajes reales de smishing UY/ES conocidos + 20 legítimos → precision/recall objetivo ≥0.9 en "high/critical".
- [ ] Endpoint responde <50ms p95 en localhost (heurísticas puras, sin red en v1).
- [ ] UI: banner de fricción funciona en al menos un flujo real (decidir cuál: ¿reportar mensaje? ¿verificar link en IDE?).
- [ ] Audit log en SecuritySentry registra detecciones (hash, no contenido).
- [ ] Actualizar `docs/STATE.md` + `docs/AGENT_CONTRACTS.md` si se crea agente dedicado.

## 9. Decisiones abiertas

1. **¿Dónde consume esto primero?** Candidatos: (a) endpoint interno para que otros agentes lo llamen, (b) widget en dashboard de usuario final que pegue un mensaje sospechoso, (c) guard en el IDE terminal/composer antes de ejecutar URLs.
2. ¿LLM en el loop para v2 (clasificación semántica) o mantener determinista por auditabilidad?
3. ¿Persistir corpus de detecciones para re-entrenar umbrales? (PII → anonimizar).
