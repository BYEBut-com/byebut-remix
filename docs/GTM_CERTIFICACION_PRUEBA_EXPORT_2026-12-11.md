# GTM — Capa de Prueba Verificable para Exportación Regulada (cannabis/farma/agro)

**Fecha**: 2026-12-11 · **Estado**: ✅ estrategia v1 (pendiente validación con piloto)
**Origen**: sesión estratégica 2026-12-11. Caso ancla: productor uruguayo exportador de cannabis con operación en Colonia (Juan Lacaze / Colonia Valdense aprox.) y canal hacia Canadá. Contacto cálido: Manuel Ferrón (control de calidad del productor).
**Principio rector (igual que Custody Scan-Chain)**: nadie confía en el PDF — confía en la cadena de prueba. Nosotros no somos la autoridad ni la policía: **emitimos credenciales verificables**. Si una empresa no cumple, el certificado lo dice — la consecuencia legal es del regulador, no nuestra.

---

## 1. Qué pediste: documentos de prueba que perduran en servicios externos

Mapeo exhaustivo de los artefactos que hoy funcionan como **prueba observable y persistente** (físicos, virtuales o mixtos) en seguridad, calidad y validación. Ordenados por "nivel de prueba".

### 1.A Pruebas FÍSICAS (perdurables por naturaleza, no verificables digitalmente)

| Documento / artefacto | Quién lo emite | Qué prueba | Persistencia |
|---|---|---|---|
| **Sello de impuestos / excise stamp** | Health Canada (cannabis), IRS/TTB (alcohol/tabaco US), ARIM (alcohol UY) | Que el producto pagó impuesto y es legal en ese mercado | Física en el empaque; destruida al abrir |
| **Certificado fitosanitario** | SENASA (UY) / APHIS (US) / NPPO del país | Que la mercadería vegetal pasó inspección oficial de plagas | Papel oficial, canjeable en aduana destino |
| **Certificado de origen** | Cámara de Comercio del exportador | País de origen para preferencias arancelarias (ACEs) | Papel con firma + sello |
| **Certificado de análisis en papel** (CoA físico) | Laboratorio (HPLC/GC-MS) | Potencia, contaminantes, solventes residuales | El original queda en el lab; la copia viaja y **se puede falsificar** |
| **Precinto/sello de custodia** (tamper-evident tape) | Productor / transportista | Que el contenedor no fue abierto | Físico, de un solo uso |
| **Hologramas / tinta óptica variable** | SICPA, AlpVision, security printers | Autenticidad del documento/etiqueta | Visual, copiable con esfuerzo |
| **Timbre de destino** (tax stamps por estado/provincia) | Reguladores estatales US/CA | Legalidad subnacional del producto | Pegado al envase |

**Debilidad común**: todos son *locales* — la prueba vive en el papel o en la tinta, y verificarla exige el canal oficial (llamar al emisor, consultar registro). Nadie resiste la verificación **pública e independiente en cualquier momento**.

### 1.B Pruebas VIRTUALES persistidas en servicio externo (registros oficiales/centralizados)

| Sistema | Jurisdicción | Qué prueba | Persistencia |
|---|---|---|---|
| **METRC / BioTrack** | Estados US con cannabis legal (CA, MA, OR…) | Track-and-trace desde semilla hasta venta, por RFID/etiqueta única | DB estatal, obligatorio por ley |
| **Health Canada cannabis licensing + import/export permits** | Canadá | Que el licenciatario puede importar/exportar y bajo qué condiciones | Registro público federal |
| **IRCCA + MGAP + MSP** | Uruguay | Licencias de cultivo, industrialización, exportación de cannabis | Registros administrativos |
| **WHO Prequalification (WHO-PQ)** | Global (empuja acceso a meds en países pobres) | Que un FPP/API/lab de control cumple estándares | Publicada en site de WHO, ~200 días medianos |
| **EU-GMP certificate** (por autoridad nacional UE) | Unión Europea | Que el sitio de manufactura cumple GMP europeo | Certificado del regulador; requerido para importación a UE |
| **Certificate of Pharmaceutical Product (CPP/CoPP)** | Regulator del país exportador bajo esquema OMS | Estatus regulatorio del producto específico | Documento oficial canjeable |
| **FDA 21 CFR Part 11 / ALCOA+** | US FDA | Integridad de datos electrónicos (atribución, legibilidad, contemporaneidad, originalidad, exactitud, +complete/consistent/enduring/available) | Regla + auditorías |
| **DSCSA (US) / EU FMD** | US / UE | Serialización a nivel de empaque + interoperabilidad de trazabilidad | Bases de datos de la industria (ASPVs) |
| **ISO/IEC 17025** | Global | Acreditación de laboratorios de ensayo/calibración | Registro del ente acreditador (IAF/MRA) |
| **ISO 9001 / BRCGS / IFS / HACCP / GlobalG.A.P.** | Global | Sistemas de gestión de calidad e inocuidad alimentaria | Certificados de bodies acreditados |
| **Agsic/AGESIC firma electrónica + e-invoicing DGI** | Uruguay | Validez legal de documentos electrónicos | PKI nacional |
| **Trusted timestamping**: OpenTimestamps, OriginStamp, Guardtime KSI | Global | Que un hash existía en tal fecha (prueba de existencia, no de contenido) | Anclaje en Bitcoin / calendario KSI |
| **Git commit / repos públicos** | Global | Que código/datos existían en un commit | Público, inmutable (si está en cadena pública) |
| **SLSA provenance / in-toto attestations / Sigstore cosign** | Software supply chain | Que un artefacto software proviene de un proceso verificado | Registries públicos (Rekor transparency log) |
| **GS1 Digital Link + EPCIS** | Global | Identidad de producto y eventos de la cadena de suministro a nivel item/lote | Red GS1, consultable por QR |

### 1.C Pruebas MIXTAS / nuevas (la capa que ByeBut ocupa)

| Artefacto | Quién | Qué prueba | Persistencia |
|---|---|---|---|
| **CoA anclado a blockchain** | CannaTrack (SmartLedger/BSV), Blockticity (Avalanche), SICPA CERTUS + Ionization Cann-ID, ACS Laboratory | Que el PDF del CoA es el mismo documento que se registró; vinculado a lote/producto | Hash on-chain público, verificable sin cuenta |
| **NFT de CoA** | 3Chi + Blockticity (desde 2021) | Mismo concepto como token | On-chain |
| **QR de verificación de laboratorio** | Confident Cannabis (LIMS, ~60% de labs US), CannVerify | Enlace CoA↔producto escaneable por consumidor | SaaS del lab |
| **Digital Product Passport (DPP)** | Unión Europea (baterías 2027, textiles, construcción…) | Historial digital del producto regulado por ley | Infraestructura UE en construcción |
| **Verifiable Credentials (W3C VC / SD-JWT)** | Estándar abierto | Credencial firmada criptográficamente, verificable offline | Firma del emisor + (opcional) anclaje |
| **EUDR / deforestation-free records** | UE (reglamento en vigor para commodities) | Que el origen no contribuyó a deforestación | Due diligence documentado |

**Conclusión del relevante**: el mundo ya validó el modelo — el gap es que casi todo sigue siendo *por industria, por país, por documento*. Nadie ofrece **una capa neutral multi-vertical** donde el certificado se emite una vez, se ancla en el tiempo, se verifica públicamente y sirve para cannabis hoy, pharma mañana, agro-exports siempre.

---

## 2. Qué tenemos realmente en ByeBut (sin humo — lens KeepHonest)

| Pieza | Dónde | Estado real |
|---|---|---|
| Hash-chain de eventos de custodia (`custody_events`, `payload_hash`, `prev_hash`, `event_hash`, `l1_anchor`) | `docs/CUSTODY_SCAN_CHAIN_DESIGN.md` (diseño 2026-12-10) | Diseño aprobado, migración pendiente |
| Verifiable Credentials + ZKP | `server/routes/verifiable_credentials.ts`, `zkp.ts`, `zk_proving_system.rs` | Rutas Express existen; emisión no cableada end-to-end ⚠️ |
| Anclaje L1 (Proof-of-Impact) | `rust-sidecar` blockchain engine, `blockchain_l1` refs | Módulos blockchain parcialmente huérfanos ⚠️ |
| Certificación ESG | `esgCertification.ts`, `/dashboard/esg-certificates` | Cableado parcial |
| Prediction engines (oráculo/predictor) | `rust-prediction-sidecar` :8087 — 12+ predictores, `/research/query` multi-fuente | UP hoy (session-check 2026-12-11) |
| Billing performance-based | `performanceBilling.ts` (`calculatePerformanceBill` SSOT) | Cableado |
| Domain packs | `server/routes/*Domain*` (agro, manufacturing, logistics, healthcare…) | Rutas existen, densidad variable |

**Honestidad obligatoria para el pitch**: lo que vendemos en el piloto NO es "todo el monolito funcionando" — es **el loop certificado**: evento de custodia → hash → anclaje → credencial verificable → verificación pública por QR/URL. Eso es construible y demostrable en semanas, no meses.

---

## 3. Propuesta de valor por actor

| Actor | Dolor hoy | Qué le da ByeBut |
|---|---|---|
| **Productor/exportador** | Cada export exige re-armar expediente para Health Canada + auditorías del comprador + QP/autoridad UE; un recall o una duda de lote cuesta semanas y contratos | Expediente vivo: cada lote llega con historia verificable; auditoría = link, no carpeta |
| **Laboratorio de análisis** | CoA en PDF que circula sin prueba de origen; labs chicos compiten contra los grandes por confianza | CoA con anclaje y QR verificable — se venden solos |
| **Importador/distribuidor (Canadá)** | No puede verificar la cadena del producto uruguayo más allá del papel | Verificación pública del certificado en segundos, sin llamar a nadie |
| **Regulador (IRCCA/MGAP/MSP/Health Canada)** | Recibe declaraciones; no ve la evidencia primaria | Capa de evidencia consultable (ellos no la piden hoy — ventaja futura) |
| **Consumidor final / comprador enterprise** | "Confíe en nosotros" | "Verifíquelo usted mismo" |

**Posicionamiento**: *neutral, no fiscalizador*. Emitimos el certificado; el cumplimiento lo juzga el regulador. Esto nos blinda legal y comercialmente (ver §7).

---

## 4. La jugada GTM (lo que pediste: números, deadline, competencia, caso público)

### Fase 0 — Piloto cerrado (semanas 1-6)
- **Objetivo**: UN productor (el de Manuel), datos reales, métricas reales.
- **Qué se instala**: hash-chain de eventos de lote/cosecha → anclaje → credencial por lote → página pública de verificación por QR.
- **Qué medimos**: horas de armado de expediente por export, # de documentos re-pedidos por el comprador, tiempo de respuesta a auditoría, costo del proceso manual actual.
- **Compromiso comercial**: piloto a costo reducido o gratis a cambio de (a) acceso a datos de proceso, (b) derecho a publicar métricas verificables del antes/después, (c) testimonio del equipo de QA.

### Fase 1 — Caso público verificable (mes 2-3)
- Publicar en nuestra plataforma / newsroom: "Exportador X uruguayo: de PDF+Excel a prueba verificable" — con los hashes y URLs de verificación **públicos y chequeables por cualquiera**.
- Esto ES el marketing: la prueba se auto-demuestra. Nadie puede decir que es humo porque el QR verifica on-chain.

### Fase 2 — La oferta con fecha (mes 3-4)
- A cada productor del mismo segmento (exportadores uruguayos con canal a UE/Canadá — hay un puñado chico y conocido): propuesta por escrito con:
  1. Precio del piloto (rango, ver §5).
  2. **Ventana**: "esta condición vale hasta el <fecha>; después el cupo de implementaciones gratuitas de este trimestre pasa al siguiente del ranking".
  3. El caso verificable del Fase 1 como prueba.
- **Si no entran**: se les comunica — sin amenaza, sin hostilidad — que el cupo fue al competidor más cercano del mismo segmento, y que cuando ese competidor publique sus métricas verificadas (en nuestra plataforma pública de casos), el contraste queda a la vista de todos los compradores de la industria. Es publicidad comparativa con datos, no extorsión: ellos pueden verificar cada número.
- **Nota legal honesta**: hay que cuidar el wording para que sea "oferta con vigencia" y no "te rompo si no pagás". El equipo legal debería revisar el template antes de usarlo masivamente. La doctrina es: *transparencia con fecha*, no ultimátum.

### Fase 3 — Verticalización (mes 4-12)
- **Laboratorios** (el usuario mencionó "los más chantas"): ofrecer el mismo anclaje de CoA como servicio — un lab chico gana la confianza de un lab grande. Primeros targets: labs regionales que analizan para exportadores UY/AR/CO.
- **Farma**: mismas credenciales aplican a batch records, CoA de APIs, stability studies.
- **Agro-food**: EUDR-ready provenance records (la UE ya lo exige para commodities — cannabis/flores/comestibles van en esa dirección).

### Métricas de éxito del GTM
- Piloto: ≥1 export real certificado y verificado públicamente.
- Conversión: ≥1 segundo cliente pagando en 90 días del piloto.
- Prueba pública: ≥3 casos publicados con URLs verificables en 6 meses.

---

## 5. Números (estimaciones — validar en piloto, NO prometer en pitch)

> Todo lo siguiente es **[ESTIMADO]** hasta tener datos del piloto. En el documento para Manuel van como rangos con la aclaración "a confirmar con sus números reales".

**Costos actuales del exportador (estimado)**:
- Armado de expediente por export (docs, CoAs, cartas, chain-of-custody): 40-120 horas → USD 2.000-8.000 en tiempo interno.
- Auditoría/inspección de comprador o tercera parte: USD 10.000-40.000 por evento (GMP-style audit).
- Re-trabajo por observaciones de auditoría: 2-6 semanas de calendario.
- Riesgo de recall / disputa de lote: un solo evento puede costar un contrato entero.

**Modelo de cobro propuesto [PROPUESTA]**:
- Setup piloto: USD 0-5.000 (a cambio de derechos de caso público).
- SaaS por productor: USD 500-2.000/mes según volumen de lotes (performance billing ya existe en repo).
- Por certificado/batch emitido: USD 5-25 marginal.
- Para labs: white-label del verificador, USD 0,10-0,50 por CoA emitido.

**ROI que se puede defender**: si el sistema ahorra UNA auditoría re-hecha o UNA semana de armado de expediente por año, ya paga varios años de suscripción. Ese es el pitch en una frase.

---

## 6. Competencia (quién ya está en la cancha)

| Jugador | Qué hace | Debilidad vs nosotros |
|---|---|---|
| **CannaTrack (SmartLedger, BSV)** | CoA anclado en blockchain BSV, QR | Solo cannabis/hemp US-centric; modelo por documento, no cadena de custodia productiva completa |
| **Blockticity + Avalanche** | CoA NFT en Avalanche (ACS mintió 36.750) | Vendor de labs, no neutral para exportadores |
| **SICPA CERTUS + Ionization Cann-ID** | Autenticación + datos de potencia | Enterprise sell-side, caro, orientado a compliance US |
| **CannVerify / Confident Cannabis** | QR de CoA desde LIMS | Solo lectura del CoA del lab; no custodia ni multi-vertical |
| **METRC/BioTrack** | Track-and-trace legal por estado | Obligatorio solo en jurisdicciones US; no sirve para export UY→CA/UE; caro por licencia |
| **TraceX / TruTrace / TraceGains / FoodLogiQ** | Trazabilidad agro-alimentaria enterprise | Cotización enterprise, ciclo de venta largo, no certificar-regulatorio |
| **Trusted timestamping (OpenTimestamps/OriginStamp)** | Prueba de existencia de un hash | Prueba mínima: no credencial, no QR, no producto |

**Nuestra cuña**: neutralidad multi-vertical + credencial compuesta (lote+cosecha+proceso+CoA) + precio SME + anclaje público verificable sin vendor lock-in. No competimos con METRC (ellos son el regulador-privatizado en US); competimos con el "Excel + PDF + confianza" que usa el 90% de los exportadores fuera de US.

---

## 7. Riesgos y límites (honestidad KeepHonest)

1. **No somos autoridad**: jamás prometer "certificamos cumplimiento legal". Prometemos *prueba verificable de lo que el productor declara y mide*. Disclaimer explícito en todo documento.
2. **Antitrust/competencia desleal**: la táctica "si no entrás, se lo doy al competidor" es legal si se comunica como oferta vencible y pública, NO si se usa para excluir. Revisar wording con abogado antes de escalar.
3. **Privacidad del productor**: datos de proceso pueden ser sensibles (formulaciones, rendimientos). El anclaje público es del *hash*, no del contenido — diseñar disclosure por capas (público: que existe y es íntegro; privado bajo NDA: el detalle).
4. **Dependencia de un solo piloto**: si la empresa de Manuel no entra, el plan B es el segundo exportador del ranking — mantener lista de ≥5 targets.
5. **Madurez técnica**: hay que construir el loop real antes de venderlo en serio. Secuencia: demo con datos del piloto → credencial real → anclaje → página pública.

---

## 8. Apéndice — preguntas que faltan responder (bloquean precisión de números)

- Nombre legal de la empresa, país de destino principal (¿Canadá médico? ¿UE?), volúmenes (kg/lotes/año), # de exportaciones/año.
- ¿Ya exportan o están por empezar? ¿Qué les exige hoy el comprador (Health Canada import permit, CoA de lab acreditado ISO 17025, GMP del sitio)?
- ¿Qué laboratorio les hace los CoA? (posible segundo cliente)
- ¿Cuántas personas toca el armado del expediente por export?
- ¿Manuel tiene rol de decisor o influencer? (usuario dice influencer con acceso a info — confirmar si puede comprometer piloto o solo recomendar)

---

### Siguiente acción inmediata
1. Completar §8 con lo que el usuario sepa de la empresa.
2. Entregar `docs/sales/MANUEL_CANNA_CERTIFICACION_2026-12-11.md` a Manuel (copiar/pegar).
3. Construir demo del loop credencial sobre datos públicos/dummy para mostrar en la primera reunión.
