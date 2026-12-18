# Checklist de Pliego Tipo — Requisitos Habituales COMPR.AR / Ceibal / OCP

**Fecha**: 2026-12-18 · Mapea cada requisito típico de licitación pública contra lo que el repo ya tiene.
Leyenda: ✅ existe · 🟡 parcial · ❌ falta · 👤 requiere humano/abogado

## 1. Documentación legal y contractual

| Requisito típico | Estado | Dónde |
|---|---|---|
| Términos y condiciones | ✅ | `landing-next/src/app/legal/terms-of-service` |
| Política de privacidad / protección de datos | ✅ | `/legal/*` + `POLITICA_DE_PRIVACIDAD.md` + PrivacyCenter UI |
| DPA (acuerdo de tratamiento de datos) | ✅ | `/legal/dpa` |
| Política de seguridad | ✅ | `/legal/security-policy` |
| SLA | ✅ | `/legal/sla` |
| Descargo de riesgo | ✅ | `/legal/risk-disclosure` (plataforma) + `/legal/crypto-risk-disclosure` (experimental) |
| Reembolso | ✅ | `/legal/refund-policy` |
| Términos para menores | ✅ | `public/legal/TERMINOS_Y_CONDICIONES_MENORES.md` |
| Cookies/GDPR | ✅ | `/legal/cookie-policy`, `GDPR_INFO.md` |
| Revisión de abogado de los ToS/DPA | 👤 | docs operativos, no auditados profesionalmente |

## 2. Protección de datos y soberanía

| Requisito | Estado | Nota |
|---|---|---|
| Consentimiento verificable registrado | ✅ | `user_consents` + `document_hash`/`ip`/`user_agent`/`verification_method` (migración 20261218000001) |
| Consentimiento parental verificable | 🟡 | componente frontend existe; verificación por email backend pendiente |
| Datos de menores (Ceibal) | 🟡 | términos existen; flujo parental completo pendiente |
| Residencia de datos en país | ❌→📐 | hoy Supabase/Railway externa; diseño "sovereign tier" en EXPANSION doc §4 — decisión de inversión |
| Certificación ISO 27001 / SOC2 | ❌ | filtro en AR/BR; Py/UY suelen aceptar plan de certificación |

## 3. Capacidad técnica y evidencia

| Requisito | Estado | Dónde |
|---|---|---|
| Exactitud demostrable del sistema | ✅ único en el mercado | `/accuracy` público — Brier/ECE/conformal por dominio |
| Auditoría de integridad de reportes | ✅ | Merkle root + TSA sellado en vault |
| Trazabilidad de consentimientos | ✅ | consent registry verificable |
| Documentación de arquitectura | ✅ | `docs/STATE.md`, `SOURCE_OF_TRUTH.md`, AGENT_CONTRACTS |
| APIs documentadas (OpenAPI) | ✅ | `/api/v1/tasacion/openapi.json` + `/developers` |
| Pruebas / cobertura | 🟡 | tests en sidecars Rust (12/12 verifier); cobertura formal no auditada |
| Caso de estudio / piloto previo | ❌ | primer piloto = el que se licita; mitigar con demo en vivo |

## 4. Comercial y referencias

| Requisito | Estado | Nota |
|---|---|---|
| Facturación formal / factura | 🟡 | Mercado Pago operativo (UY); facturación B2B formal pendiente |
| Referencias de clientes | ❌ | primer contrato será referencia |
| Seguro / fianza de licitación | 👤 | decisión comercial |
| Precios publicados | ✅ | `/dashboard/pricing-intelligence` + planes en repo |

## 5. IP y titularidad

| Requisito | Estado | Nota |
|---|---|---|
| Patentes/innovaciones propias | ✅ | 68 docs `IP_REGISTRATION_*`; filing package en `docs/PATENT_FILING_PACKAGE_2026-12-18.md` |
| Titularidad clara del software | 🟡 | definir entidad titular + assignment de inventores (👤) |
| Código abierto / licencias de terceros | 🟡 | auditar dependencias (licencias npm/cargo) antes de entrega |

## Brechas críticas antes del primer pliego (orden sugerido)

1. 👤 Abogado revisa ToS/DPA/security-policy (2-3 semanas).
2. 📐 Decidir sovereign tier (deploy dedicado vs nube compartida).
3. 🟡 Completar consentimiento parental verificable por email.
4. 👤 Definir entidad titular y assignment de IP.
5. 🟡 Demo en vivo grabada + one-pager (`docs/ONEPAGER_INSTITUCIONAL_2026-12-18.md`).
