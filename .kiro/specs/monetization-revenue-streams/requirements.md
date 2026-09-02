# Requirements Document — Monetización e Ingresos de ByeBut

## Introducción

ByeBut necesita un sistema de monetización multi-vector que combine suscripciones SaaS recurrentes, una economía de datos participativa basada en el token $BYE en Solana, un marketplace NFT de logros de bienestar, créditos de carbono tokenizados, insights B2B opt-in, y ofertas white-label/API para integradores. El diseño respeta el GTM actual (Familias → Empresas → Escuelas), se ancla sobre la tabla canónica `devices_unified`, reutiliza la infraestructura existente de MercadoPago, Stripe, Supabase y el Python device agent, y trata la privacidad como opt-in explícito con incentivo económico directo.

---

## Glosario

- **Subscription Service**: Módulo Express que gestiona planes, cobros recurrentes y dunning sobre Supabase.
- **Plan**: Nivel de suscripción que determina funcionalidades disponibles y límites (`free | premium | family | enterprise | school`).
- **BYE Token**: Token SPL en Solana usado como recompensa, utilidad dentro del ecosistema ByeBut y medio de intercambio en el marketplace.
- **Token Treasury**: Billetera Solana administrada por ByeBut desde la que se distribuyen tokens $BYE; configurada con `SOLANA_TREASURY_ADDRESS`.
- **Data Economy Opt-in**: Mecanismo mediante el cual un usuario autoriza explícitamente el uso de sus datos anonimizados y agregados a cambio de $BYE.
- **Data Package**: Conjunto de métricas anonimizadas y agregadas (nunca individuales) que el Data Marketplace expone a compradores B2B.
- **NFT de Logro**: Token no fungible en Solana que representa un hito de bienestar digital verificado (badge, certificado, achievement).
- **Carbon NFT**: NFT respaldado por CO₂ verificado, acuñado a partir de ahorros energéticos medidos por el device agent.
- **White-Label Tenant**: Organización (escuela, empresa, ISP) que adquiere ByeBut con su propia marca; gestionado en `white_label_configs`.
- **Public API**: API REST de ByeBut accesible por integradores externos mediante API key; ruta `/api/v1/public`.
- **Wellness Insurance Partner**: Aseguradora o entidad de bienestar que accede a Data Packages agregados y anonimizados mediante contrato B2B.
- **Device Agent**: Agente Python (`device-agent/`) que captura métricas de pantalla, energía y procesos en el dispositivo del menor.
- **Storage Mode**: Enum `local | cloud | hybrid` en `devices_unified.storage_mode` que controla dónde se persiste la telemetría.
- **Dunning Service**: Servicio Express (`dunningService.ts`) que gestiona reintentos de cobro ante pagos fallidos.
- **Upsell Service**: Servicio Express (`upsellService.ts`) que detecta oportunidades de upgrade basadas en comportamiento.

---

## Requisitos

### Requisito 1 — Planes de Suscripción por Segmento

**User Story:** Como padre/madre de familia, quiero elegir entre planes Free, Premium Familiar y Familiar Extendido, para pagar solo por las funcionalidades que necesito y poder gestionar la seguridad digital de mis hijos.

#### Criterios de Aceptación

1. THE Subscription Service SHALL ofrecer los siguientes planes para el segmento Familias: `free` (0 USD/mes, 2 dispositivos), `premium` (5.99 USD/mes o 49.99 USD/año, 10 dispositivos, 14 días de trial).
2. WHEN un usuario activo en plan `free` supera el límite de 2 dispositivos registrados en `devices_unified`, THE Subscription Service SHALL retornar HTTP 402 con código `DEVICE_LIMIT_REACHED` e invocar al Upsell Service con trigger `device_limit_reached`.
3. WHEN un usuario inicia el trial de 14 días y quedan 3 días o menos, THE Subscription Service SHALL enviar una notificación al usuario con la oferta de conversión y descuento activo del Upsell Service.
4. IF el cobro recurrente de un plan Premium falla, THEN THE Dunning Service SHALL ejecutar el protocolo de reintentos configurado y degradar el plan a `free` tras agotar los reintentos sin éxito.
5. THE Subscription Service SHALL soportar cambio de ciclo de facturación (mensual ↔ anual) con cálculo de prorrateo mediante `calculateProrating` sin generar cobro doble.
6. WHEN un usuario cancela su suscripción activa, THE Subscription Service SHALL mantener el acceso hasta el fin del período pagado y registrar el evento en la tabla `subscription_events` con motivo de cancelación.

---

### Requisito 2 — Planes Empresariales y Escolares

**User Story:** Como responsable de IT de una empresa o institución educativa, quiero contratar ByeBut en modalidad corporativa o escolar con precios por asiento, para gestionar dispositivos de empleados o alumnos a escala con SLA definido.

#### Criterios de Aceptación

1. THE Subscription Service SHALL aplicar la estructura de tiers corporativos definida en `server/config/pricing.ts`: Starter (10-50 asientos, 8 USD/asiento/mes), Growth (51-250, 6.50 USD), Scale (251-1000, 5 USD), Custom (1001+, precio negociado).
2. WHEN una organización cambia la cantidad de asientos en su plan Enterprise, THE Subscription Service SHALL recalcular el tier aplicable, calcular el prorrateo del período restante, y reflejar el nuevo monto en el siguiente ciclo de facturación.
3. THE Subscription Service SHALL ofrecer precios escolares diferenciados: pilot (0 USD, 60 días, 50 alumnos), basic (1.50 USD/alumno/año, mín. 50 alumnos), institutional (2.50 USD/alumno/año, mín. 100 alumnos, requiere aprobación manual).
4. WHERE el plan es `school` o `enterprise`, THE Subscription Service SHALL habilitar SSO empresarial (`enterpriseSso: true`) en la configuración del tenant.
5. IF una organización con plan `school` o `enterprise` solicita baja, THEN THE Subscription Service SHALL requerir confirmación explícita del administrador y generar un reporte de exportación de datos antes de procesar la cancelación.

---

### Requisito 3 — Token $BYE: Tokenomics y Utilidad

**User Story:** Como usuario de ByeBut, quiero ganar y usar tokens $BYE dentro del ecosistema, para que mi participación activa en la plataforma tenga valor económico tangible.

#### Criterios de Aceptación

1. THE BYE Token System SHALL emitir tokens $BYE exclusivamente en la red Solana (mainnet para producción, devnet para staging) usando el programa SPL Token estándar.
2. WHEN un usuario completa una acción elegible de recompensa (opt-in de datos verificado, logro de bienestar certificado, staking activo), THE BYE Token System SHALL transferir la cantidad de $BYE correspondiente desde el Token Treasury a la billetera Solana vinculada al usuario, registrando el evento en la tabla `bye_token_transactions` con campos `user_id`, `amount_bye`, `reason`, `tx_hash`, `created_at`.
3. THE BYE Token System SHALL soportar los siguientes usos del token dentro del ecosistema: (a) pago de suscripciones con descuento del 10% respecto al precio fiat, (b) compra de NFTs de Logro en el marketplace, (c) staking para obtener recompensas adicionales, (d) acceso a funcionalidades premium temporales ("token-gated features").
4. WHILE un usuario tiene $BYE en staking activo con período mínimo de 30 días, THE BYE Token System SHALL calcular y acreditar recompensas de staking en proporción al monto stakeado y al tiempo transcurrido, con tasa APY definida en la configuración del contrato inteligente.
5. IF el saldo del Token Treasury cae por debajo del umbral mínimo configurado en `SOLANA_TREASURY_MIN_BALANCE`, THEN THE BYE Token System SHALL emitir una alerta de nivel `critical` al logger (`winston`/`pino`) y suspender la emisión de nuevas recompensas hasta que el saldo sea repuesto.
6. THE BYE Token System SHALL exponer el saldo de $BYE de un usuario y el historial de transacciones mediante el endpoint `GET /api/v1/tokens/balance` con autenticación JWT de usuario.

---

### Requisito 4 — Data Economy Opt-in con Incentivo $BYE

**User Story:** Como usuario de ByeBut, quiero decidir voluntariamente si comparto mis datos anonimizados a cambio de tokens $BYE, para beneficiarme económicamente de mi participación sin comprometer mi privacidad.

#### Criterios de Aceptación

1. THE Data Economy System SHALL requerir consentimiento explícito, granular e independiente del registro de cuenta: el usuario activa el opt-in mediante acción afirmativa en la UI, con descripción legible de qué datos se comparten, con quién y a cambio de qué recompensa.
2. WHEN un usuario activa el opt-in de datos, THE Data Economy System SHALL registrar el consentimiento en la tabla `data_consent_records` con campos `user_id`, `consented_at`, `consent_version`, `ip_address`, `revoked_at` (null si activo), y asignar la recompensa inicial en $BYE.
3. WHEN un usuario revoca el opt-in de datos, THE Data Economy System SHALL actualizar `revoked_at` en `data_consent_records`, detener la inclusión de los datos del usuario en futuros Data Packages, y completar las recompensas pendientes devengadas hasta la fecha de revocación.
4. THE Data Economy System SHALL anonimizar los datos antes de cualquier exposición: ningún Data Package SHALL contener `user_id`, `device_id`, nombre, correo, ubicación exacta, o cualquier identificador directo o indirecto que permita reidentificación individual.
5. THE Data Economy System SHALL calcular la recompensa mensual en $BYE de cada usuario opt-in en función del volumen de datos aportados al pool agregado del mes, distribuyendo el 60% del ingreso B2B generado por ese Data Package entre los contribuidores opt-in activos.
6. WHERE el Storage Mode del dispositivo es `local`, THE Data Economy System SHALL excluir automáticamente ese dispositivo del opt-in de datos, dado que la telemetría no sale del dispositivo por diseño.

---

### Requisito 5 — Marketplace NFT de Logros de Bienestar

**User Story:** Como padre/madre o menor (con supervisión parental), quiero acuñar y coleccionar NFTs que representen logros reales de bienestar digital, para que los hitos alcanzados tengan valor simbólico y transferible.

#### Criterios de Aceptación

1. THE NFT Marketplace SHALL permitir la acuñación de NFTs de Logro en Solana cuando un usuario alcanza un hito verificado por el sistema: (a) N días consecutivos respetando el curfew configurado, (b) reducción del X% en tiempo de pantalla respecto a la baseline, (c) N semanas sin infracciones de contenido, (d) completar una serie de retos de bienestar definidos.
2. WHEN se acuña un NFT de Logro, THE NFT Marketplace SHALL almacenar los metadatos del NFT en Supabase (`nft_achievements` table) con campos `token_id`, `user_id`, `achievement_type`, `verified_data_hash`, `minted_at`, `on_chain_tx` y, si `NEXT_PUBLIC_BLOCKCHAIN_ENABLED=true`, ejecutar la transacción de minting on-chain en Solana.
3. THE NFT Marketplace SHALL permitir listar NFTs de Logro para venta entre usuarios a precio en $BYE, con comisión de plataforma del 2.5% sobre cada transacción secundaria, acreditada al Token Treasury.
4. IF `NEXT_PUBLIC_BLOCKCHAIN_ENABLED=false`, THEN THE NFT Marketplace SHALL operar en modo off-chain: los NFTs se representan como registros en Supabase con UUID, sin transacción on-chain, y el usuario puede exportar el certificado como PDF firmado digitalmente.
5. THE NFT Marketplace SHALL exponer los NFTs de un usuario mediante el endpoint `GET /api/v1/nft/my-achievements` con autenticación JWT de usuario, retornando la lista de NFTs con metadatos, estado on-chain/off-chain y valor estimado en $BYE.
6. WHERE el plan del usuario es `free`, THE NFT Marketplace SHALL limitar la acuñación a 3 NFTs de Logro activos simultáneamente y requerir plan `premium` o superior para acuñación ilimitada.

---

### Requisito 6 — Ahorro Energético y Créditos de Carbono Tokenizados

**User Story:** Como usuario consciente del medio ambiente, quiero ver el impacto real de carbono de los dispositivos monitoreados y convertir los ahorros verificados en activos con valor, para que el bienestar digital también contribuya al bienestar del planeta.

#### Criterios de Aceptación

1. THE Carbon Service SHALL calcular la huella de carbono por dispositivo usando las métricas de consumo energético capturadas por el Device Agent (`psutil`) mediante la fórmula: `CO₂_kg = kWh_consumidos × factor_emisión_regional`, donde el factor regional se obtiene de la tabla `carbon_emission_factors` en Supabase o de la API de Electricity Maps si está configurada.
2. WHEN el Device Agent reporta métricas de energía en un heartbeat y el cálculo de ahorro de CO₂ respecto a la baseline del dispositivo supera 100 gramos acumulados, THE Carbon Service SHALL registrar el ahorro verificado en la tabla `carbon_savings_log` con `device_id`, `co2_grams_saved`, `kWh_saved`, `period_start`, `period_end`, `verification_hash`.
3. WHERE el plan del usuario es `premium` o superior, THE Carbon Service SHALL generar reportes mensuales de huella de carbono por dispositivo en formato PDF/JSON exportable mediante `GET /api/v1/carbon/report?month=YYYY-MM`, incluyendo comparativa contra baseline, reducción porcentual y equivalencias comprensibles (km en auto, árboles equivalentes).
4. THE Carbon Service SHALL permitir convertir ahorros de CO₂ verificados (mínimo 1 kg acumulado) en Carbon NFTs mediante el flujo existente en `POST /api/v1/nft/mint`, con el campo `co2Grams` validado contra los registros en `carbon_savings_log` para el `device_id` del usuario.
5. THE Carbon Service SHALL integrar con estándares de verificación externos (Verra, Gold Standard) para certificar créditos de carbono de alto valor, habilitando la retirada de Carbon NFTs con emisión de certificado ESG mediante `POST /api/v1/nft/:tokenId/retire`.
6. IF el Device Agent opera en `storage_mode = local`, THEN THE Carbon Service SHALL calcular el ahorro de CO₂ localmente en el device y sincronizar únicamente los totales agregados verificados (no telemetría cruda) al heartbeat en modo hybrid o cloud.

---

### Requisito 7 — Data Insights B2B (Marketplace de Datos)

**User Story:** Como empresa, investigador o aseguradora, quiero acceder a insights de comportamiento digital agregados y anonimizados de la base de usuarios ByeBut, para tomar decisiones basadas en datos sin comprometer la privacidad de ningún individuo.

#### Criterios de Aceptación

1. THE B2B Data Marketplace SHALL exponer únicamente datos de usuarios con opt-in activo (`data_consent_records.revoked_at IS NULL`), agrupados en Data Packages con granularidad mínima de cohorte (nunca menos de 100 usuarios por segmento reportado).
2. WHEN una organización B2B solicita un Data Package, THE B2B Data Marketplace SHALL verificar que la organización tenga un contrato de datos vigente en `data_contracts` (con `status = active`, `dpa_signed_at IS NOT NULL`) antes de proveer acceso, retornando HTTP 403 si no cumple los requisitos.
3. THE B2B Data Marketplace SHALL registrar cada acceso a un Data Package en la tabla `data_access_audit` con `contract_id`, `requester_org_id`, `data_package_id`, `accessed_at`, `rows_returned`, para cumplir con auditoría DPA.
4. THE B2B Data Marketplace SHALL calcular el precio de cada Data Package en función del tamaño de la cohorte, la granularidad temporal y el tipo de datos (comportamental, energético, wellness), con precios base configurables en `data_package_pricing` en Supabase.
5. WHEN se procesa un pago B2B por un Data Package, THE B2B Data Marketplace SHALL distribuir el 60% del ingreso neto entre los usuarios opt-in contribuidores del package, en forma de $BYE calculados al tipo de cambio vigente del token, acreditados en el mismo ciclo de liquidación mensual.
6. IF los datos de un usuario opt-in son incluidos en un Data Package ya vendido antes de que ese usuario revoque el consentimiento, THEN THE B2B Data Marketplace SHALL incluir al usuario en la liquidación correspondiente a ese período y excluirlo de todos los packages futuros.

---

### Requisito 8 — White-Label para Escuelas y Empresas

**User Story:** Como institución educativa o empresa que quiere ofrecer control parental/digital bajo su propia marca, quiero contratar ByeBut en modalidad white-label con dominio propio, logo y funcionalidades configurables, para brindar la solución a mis usuarios con identidad de marca propia.

#### Criterios de Aceptación

1. THE White-Label Service SHALL permitir crear una configuración de tenant white-label con: `brandName`, `logoUrl`, `primaryColor`, `accentColor`, `domain` personalizado, `supportEmail`, y el conjunto de features habilitadas (`WhiteLabelFeatures`), almacenada en `white_label_configs` con aislamiento por `organization_id`.
2. WHEN una petición HTTP llega al backend con un header `X-Tenant-Domain` o desde un dominio registrado en `white_label_configs.domain`, THE White-Label Service SHALL resolver la configuración del tenant e inyectar el branding correspondiente en todas las respuestas de la API de UI, sin exponer datos de otros tenants.
3. THE White-Label Service SHALL respetar los límites de `maxSeats` configurados por tenant, rechazando con HTTP 403 el registro de nuevos usuarios cuando el tenant haya alcanzado su cuota.
4. WHERE el plan del tenant es `enterprise` o `reseller`, THE White-Label Service SHALL habilitar la generación de reportes personalizados con el branding del tenant exportables en PDF.
5. IF un tenant white-label es desactivado (`is_active = false`), THEN THE White-Label Service SHALL redirigir todas las peticiones del dominio de ese tenant a una página de servicio no disponible, sin exponer datos de configuración interna.

---

### Requisito 9 — API Pública para Integradores

**User Story:** Como desarrollador tercero o integrador, quiero acceder a una API REST documentada de ByeBut para construir aplicaciones o servicios complementarios, sin necesidad de acceso directo a la base de datos.

#### Criterios de Aceptación

1. THE Public API SHALL requerir autenticación mediante API key válida en el header `X-API-Key`, con keys gestionadas en la tabla `api_keys` y vinculadas a una organización con plan `enterprise`, `reseller` o `gov`.
2. THE Public API SHALL exponer únicamente endpoints de lectura de datos propios de la organización autenticada (dispositivos registrados, resúmenes de telemetría, métricas de carbono), sin acceso a datos de otras organizaciones.
3. WHEN una API key supera el límite de 1000 requests por hora configurado en Redis, THE Public API SHALL retornar HTTP 429 con header `Retry-After` indicando el tiempo hasta el reset de la ventana.
4. THE Public API SHALL generar documentación OpenAPI 3.0 actualizada automáticamente a partir del schema de rutas Express, accesible en `GET /api/v1/public/docs`.
5. IF una API key es revocada en `api_keys`, THEN THE Public API SHALL rechazar peticiones con esa key con HTTP 401 en la siguiente validación, sin requerer reinicio del servidor.

---

### Requisito 10 — Seguros de Bienestar Digital

**User Story:** Como aseguradora o empresa de beneficios corporativos, quiero integrar datos de bienestar digital de ByeBut en mis modelos de riesgo, para ofrecer productos de seguro más personalizados a familias que usan la plataforma.

#### Criterios de Aceptación

1. THE Wellness Insurance Integration SHALL exponer un endpoint `POST /api/v1/insurance/wellness-score` accesible únicamente para organizaciones con `partner_type = insurance` y contrato DPA activo, que retorna un wellness score anonimizado a nivel cohorte (nunca individual).
2. THE Wellness Insurance Integration SHALL calcular el wellness score de una cohorte como función ponderada de: tiempo de pantalla promedio vs. baseline, adherencia a curfews configurados, diversidad de aplicaciones usadas y reducción de CO₂, con pesos configurables en `wellness_score_weights` en Supabase.
3. WHEN una aseguradora solicita datos de un usuario individual, THE Wellness Insurance Integration SHALL rechazar la petición con HTTP 403 y registrar el intento en `data_access_audit`, dado que los datos individuales no son parte del contrato.
4. WHERE el usuario ha otorgado opt-in de datos y tiene un seguro vinculado activo, THE Wellness Insurance Integration SHALL notificar al usuario mensualmente de qué datos anonimizados han sido compartidos con qué entidad, mediante email o notificación in-app.

---

### Requisito 11 — Gestión de Ingresos y Reportería Financiera

**User Story:** Como administrador de ByeBut, quiero tener visibilidad centralizada de todos los vectores de ingreso (suscripciones, B2B, NFT, tokens) en tiempo real, para tomar decisiones financieras informadas y cumplir con obligaciones contables.

#### Criterios de Aceptación

1. THE Revenue Service SHALL consolidar métricas de ingreso de todos los vectores activos (suscripciones MercadoPago/Stripe, ventas NFT, Data Packages B2B, comisiones marketplace) en la tabla `revenue_events` con campos `source`, `amount_usd`, `amount_bye`, `currency`, `event_type`, `reference_id`, `created_at`.
2. THE Revenue Service SHALL calcular y exponer MRR (Monthly Recurring Revenue), ARR, churn rate y ARPU por segmento (familias/empresas/escuelas) mediante el endpoint `GET /api/v1/admin/revenue/metrics` accesible únicamente con rol `admin`.
3. WHEN el MRR decrece más del 10% respecto al mes anterior, THE Revenue Service SHALL generar una alerta automática en el logger y notificar al email de administración configurado en `ADMIN_ALERT_EMAIL`.
4. THE Revenue Service SHALL generar reportes de liquidación mensual de $BYE para usuarios opt-in, detallando el cálculo, el total distribuido y el total retenido por plataforma, exportable en CSV y JSON para auditoría.
