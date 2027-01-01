# Análisis Google One — billing, créditos y retención

> Creado: 2026-12-31 (hora Uruguay). Fuente: one.google.com/home, /about/plans, /about/ai-premium, /terms-of-service, /offer/specialoffer, support.google.com/googleone (answers 9004013, 9003633, 16287445, 17103110), support.google.com/flow/answer/16526234.
> Propósito: playbook de monetización por suscripción + consumo para ByeBut. Records destilados en `research_learnings.jsonl` (dominios `research:google_one_*`).

## 1. Arquitectura del funnel

Landing → planes (toggle mensual/anual, selector de país) → CTA → login Google obligatorio → cobro vía Google Play/Payments → beneficios cross-producto → gestión centralizada.

- PCI delegada: Google nunca toca la tarjeta; Play Store/Payments es el rail PCI-compliant. Vendedor legal varía por región (Google LLC UY/US, Google Commerce Ltd EMEA, Google Digital Inc APAC).
- No hay checkout propio: la suscripción es un contrato con el vendedor del rail, Google One es la "capa de producto".

## 2. Escalera de tiers

| Tier | Precio (USD/mes, referencia US) | Storage | Rol |
|---|---|---|---|
| Free | $0 | 15 GB | ancla |
| Basic | $1.99 | 100 GB | entrada storage-only |
| Standard | ~$3.99 | 200 GB | relleno |
| AI Plus | $9.99 | 400 GB o 2 TB | IA esencial (Helium) |
| AI Pro | $19.99 | 5 TB o 10 TB | sweet spot (Neon + YT Premium Lite) |
| AI Ultra | $99.99 | 20 TB o 30 TB | flagship (Carbon + YT Premium Family + Project Genie) |

Técnicas: flagship primero con badges "5x/20x"; nombres de modelo ficticios (Helium/Neon/Carbon) como narrativa de tiers; límites en múltiplos opacos; anual −16%; family sharing hasta 5 personas; bundle YouTube Premium; créditos como segunda capa de monetización; ofertas de adquisición (0.10 USD primer mes storage, 1.99→precio estándar después) solo nuevos usuarios con auto-conversión.

## 3. Mecánica de créditos (dos pisos)

- Piso 1 — cuota del plan: Flow da 50cr/día sin plan, +200/mes Plus, +1.000 Pro, +10.000/25.000 Ultra. Costo variable por modelo/calidad (~3cr/s video 720p, 1cr/s 360p).
- Piso 2 — AI credits comprables: paquetes one-time 500/2.500/5.000/20.000, solo Pro/Ultra; auto-reload por umbral; precio referenciado a API pricing por modelo/complejidad; expiran; pool familiar (solo plan manager compra, actividad visible por miembro); sobreviven downgrade; reembolso si la tool falla.
- En Gemini Apps: cuota base por tier + créditos medidos contra pricing de API.

## 4. Cancelación / reembolso / retención

- Cancel anytime; acceso hasta fin del período pagado; vuelta a 15 GB gratis.
- Downgrade efectivo en próximo ciclo; upgrade inmediato con valor restante → días extra o reembolso parcial.
- Trials/ofertas auto-convierten salvo cancelación previa; fecha visible en subs del rail.
- Subida de precio: 30 días de aviso mínimo; sin consentimiento → cancelación automática.
- Reembolsos los gestiona el vendedor/rail (Play, App Store, carrier), no el producto; derechos de consumidor locales irrenunciables.
- Retención real: soft lock-in post-cancelación (si estás sobre el límite gratis no guardás nada nuevo) + default de no revisar renovaciones.

## 5. Debilidades observadas (oportunidades)

- Límites opacos generan desconfianza.
- USD sin moneda local clara en LATAM.
- Tabla comparativa de 7 columnas abrumadora.
- Features AI con disponibilidad geográfica parcheada (150+ países pero por-feature).
