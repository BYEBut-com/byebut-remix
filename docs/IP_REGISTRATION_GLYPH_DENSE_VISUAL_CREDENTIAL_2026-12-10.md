# IP Registration — BYEGlyph: Protocolo de Credenciales Visuales Densas con Consumo Atómico y Rotación por Cadena

**Registration Date**: 2026-12-10
**Priority Date**: 2026-12-10
**Timestamp**: 2026-12-10T02:30:00-03:00
**Cryptographic SHA-1 Digest**: `f7ecce7ea86eb7173b0f39a0eb995614ee3db977`
**Inventor**: Andrés Pereira / ByeBut Foundation Sovereign Core
**Status**: CONFIDENTIAL — TRADE SECRET / PATENT PENDING
**Classification**: H04L 9/32, H04L 9/06, G06Q 20/40, G06Q 20/06, G06F 21/64, H04W 4/80
**Spec técnica**: `docs/GLYPH_PROTOCOL.md` · Implementación: `server/services/glyphService.ts`

---

## 📋 1. RESUMEN DE LA INVENCIÓN (ABSTRACT)

**Título**: Sistema y Método de Credenciales Visuales Densas Autocontenidas con Firma Asimétrica, Quemado Atómico de Un Solo Uso, Capas de Fidelidad Diferida y Rotación por Cadena Hasheada (BYEGlyph Dense Visual Credential Protocol).

**Resumen**:

Un protocolo de credenciales computacionales codificadas en un único artefacto visual denso —un código bidimensional (tipo QR) o cadena de caracteres sub-kilobyte— que porta de forma **autocontenida** la autenticidad, el alcance de autorización, la ventana temporal de validez y la política de consumo de una credencial, sin requerir apertura de canal, descarga de payload ni dispositivo de identidad del portador.

A diferencia de los mecanismos de presentación de credenciales del estado del arte (ISO/IEC 18013-5 mdoc/mDL, eIDAS 2.0 / EUDI Wallet, W3C Verifiable Credentials), donde el código visual actúa exclusivamente como *bootstrap* de un canal de comunicación seguro posterior, la invención hace que **la imagen misma sea la credencial**: sus bytes codifican claims firmados criptográficamente cuya interpretación es posible por cualquier lector sin conectividad ni protocolo de sesión.

El sistema introduce cuatro mecanismos combinados en un formato unificado:

1. **Credencial visual multicapa**: el artefacto separa una capa de resumen semántico siempre legible (tipo, emisor, alcance, resumen humano) de una capa de payload diferida direccionada por hash criptográfico, de modo que el verificador decide si necesita materializar el contenido completo — un "page fault" de credencial.
2. **Consumo atómico de un solo uso con testigo distribuido**: la credencial de tipo acción porta un nonce identificador único cuyo consumo se registra mediante operación atómica de tipo compare-and-set en almacén volátil compartido (cache en memoria distribuida), convirtiendo la posesión del código en permiso de una única ejecución verificable y no repudiable.
3. **Rotación asimétrica por ventana y cadena hasheada**: las credenciales rotatorias se emiten por ventanas temporales cortas firmadas con clave privada del emisor —sin secreto compartido simétrico que pueda ser robado— y pueden encadenarse criptográficamente a la credencial predecesora, produciendo una secuencia auditable de autorizaciones efímeras.
4. **Prueba de co-presencia física**: el artefacto visual solo puede ser "canjeado" por un lector provisto de cámara óptica, constituyendo una prueba de presencia física del portador sin interrogatorios intermedios (CAPTCHA) ni biometría.

Las aplicaciones cubren delegación de autoridad entre agentes de software autónomos, autorización de pagos por riel propio, attestations de dominio (agro, energía, ESG), certificados verificables y control de acceso presencial.

---

## 🔬 2. ANTECEDENTES Y PROBLEMA TÉCNICO

### 2.1 Limitaciones del estado del arte

- **ISO/IEC 18013-5 (mdoc/mDL) y eIDAS 2.0**: el código QR en flujos de proximidad contiene únicamente parámetros de establecimiento de sesión (claves efímeras, tipo de transporte). La credencial real —hasta ~1KB en CBOR/COSE— se intercambia posteriormente por NFC, BLE o canal cifrado. Requiere: dispositivo del portador con wallet, protocolo completo de sesión, y en la mayoría de los perfiles, conectividad. No existe forma de "leer" la imagen y saber qué significa.
- **W3C Verifiable Credentials / SD-JWT VC**: formatos JSON-LD/JWT de varios kilobytes, diseñados para flujo online mediado por OpenID4VP. No tienen representación visual densa ni semántica legible sin parser.
- **TOTP/HOTP (RFC 6238/4226)**: rotación temporal basada en secreto simétrico (seed compartido). La filtración del seed compromete todas las credenciales futuras; no existe cadena de custodia auditable ni política de consumo.
- **AP2/x402 (pagos agénticos)**: mandatos de autorización en JSON-LD firmados ECDSA, online, sin representación visual ni canal presencial.
- **Códigos de un solo uso genéricos (OTP, magic links)**: dependen de canal de entrega (SMS/email), no son autocontenidos, no prueban co-presencia y carecen de capas de fidelidad.

### 2.2 Problema técnico resuelto

Ningún sistema existente permite que **una imagen de pocos cientos de bytes transmita simultáneamente**: (a) significado legible sin abrirla, (b) prueba criptográfica de origen y no-manipulación verificable offline, (c) autorización de alcance específico con ventana temporal, (d) garantía de ejecución única mediante testigo atómico, y (e) prueba de co-presencia física por el acto de escaneo — todo en un artefacto copiable, imprimible y transportable por cualquier canal visual.

---

## 🛡️ 3. REIVINDICACIONES DE PATENTE (PATENT CLAIMS)

### Reivindicación 1: Formato de credencial visual densa multicapa (Reivindicación Independiente)

**Claim**: Un método computacional para generar y verificar una credencial de autorización codificada en un artefacto visual escaneable, que comprende:

1. **Construcción del artefacto**: serializar un conjunto de claims en una estructura de datos compacta que incluye como mínimo: identificador de versión de formato, identificador único de credencial, tipo de credencial, ámbito de autorización, identificador del emisor, marcas temporales de emisión y expiración, indicador de política de consumo único, y firma digital asimétrica del emisor sobre el segmento de datos de claims;
2. **Codificación visual**: mapear la estructura serializada a una representación gráfica bidimensional de alta densidad (código QR o equivalente) o a una cadena de caracteres compacta apta para transmisión por canales de baja capacidad;
3. **Verificación descentralizada**: un verificador decodifica el artefacto y valida la firma asimétrica, la ventana temporal y el identificador único sin requerir apertura de canal de comunicación con el emisor ni descarga del payload de datos asociado;
4. **Capas de fidelidad diferida**: incorporar en los claims una referencia por hash criptográfico a un payload de datos completo almacenado remotamente, de modo que el verificador pueda obtener el contenido íntegro únicamente bajo demanda, y un resumen semántico legible permanentemente embebido en el artefacto.

### Reivindicación 2: Consumo atómico de un solo uso con testigo distribuido

**Claim**: El método de la Reivindicación 1, caracterizado porque cuando la credencial se declara de consumo único:

1. El acto de "consumir" la credencial ejecuta una operación atómica de tipo compare-and-set sobre una clave derivada del identificador único en un almacén de estado volátil compartido entre verificadores, de modo que exactamente una de todas las solicitudes concurrentes de consumo tiene éxito;
2. Cada consumo queda registrado con actor, marca temporal y referencia a la credencial en un log de auditoría inmutable o cadena hasheada;
3. La verificación de validez consulta el estado del testigo, de modo que una credencial consumida es rechazada en verificaciones subsiguientes aunque el artefacto visual permanezca intacto y copiable.

### Reivindicación 3: Rotación asimétrica por ventana temporal y cadena hasheada

**Claim**: El método de la Reivindicación 1, caracterizado porque:

1. Las credenciales rotatorias se emiten con ventanas de validez cortas predefinidas, firmadas con clave privada del emisor, sin requerir secreto simétrico compartido entre emisor y verificador;
2. Cada credencial puede incorporar opcionalmente el identificador de la credencial predecesora inmediata, formando una cadena hasheada de autorizaciones efímeras cuya integridad secuencial es verificable por cualquier observador;
3. Una credencial cuya ventana temporal ha expirado es rechazada automáticamente, convirtiendo la rotación en mecanismo anti-replay sin estado de revocación centralizado.

### Reivindicación 4: Prueba de co-presencia física por escaneo

**Claim**: El método de la Reivindicación 1, aplicado a flujos de autorización presencial, caracterizado porque la credencial se presenta en una superficie visual bajo control del autorizante y su canje exige la captura del artefacto por un dispositivo lector provisto de sensor óptico, constituyendo evidencia de co-presencia física del portador sin interrogatorio intermedio ni credencial biométrica persistente.

### Reivindicación 5: Delegación de autoridad entre agentes de software autónomos

**Claim**: El método de las Reivindicaciones 1-2, aplicado a sistemas multi-agente, caracterizado porque un orquestador emite credenciales de tipo delegación que autorizan exactamente una ejecución de una tarea por un agente ejecutor, transportadas como parámetro del mensaje de invocación del agente, verificadas y consumidas por la pasarela de ejecución antes del despacho al motor de agentes, con rechazo de reutilización y registro forense de cada delegación.

---

## 📊 4. APLICACIONES Y VALOR COMERCIAL

| Vertical | Caso de uso | Monetización |
|---|---|---|
| Swarm multi-agente | Delegación de tareas one-shot auditada | interno → licenciamiento |
| Pagos agénticos | Mandato visual de pago (rail propio ByeBut Chain) | take rate por transacción |
| Certificados/attestations | ESG, agro, energía — QR que verifica sin descargar | emisión + verificación |
| Presencia física | Autorización por escaneo (TV, kiosco, acceso) | SaaS por volumen |
| Identidad/verificación | Capa de presentación densa bajo estándares ISO/eIDAS | licenciamiento de protocolo |

Mercados de referencia: Verifiable Credentials (~USD 1.1-1.4B 2026 → ~USD 4.8-6.2B 2032, CAGR ~25%), Decentralized Identity, pagos agénticos (AP2/x402) y autenticación/MFA (~USD 20B+).

## 🔍 5. ANÁLISIS DE PRIOR ART (honestidad requerida para patentabilidad)

Los mecanismos individuales existen (QR, TOTP, capability tokens, Macaroons, ISO 18013-5). **La novedad reside en la combinación**: formato unificado visual+denso+autocontenido con (a) capas de fidelidad diferida por hash, (b) burn witness atómico distribuido, (c) rotación asimétrica encadenada, (d) co-presencia por escaneo — en un artefacto de <1KB copiable por cualquier canal visual. Claims redactadas sobre la combinación específica, no sobre las partes.

## 📝 6. NOTAS DE CARÁCTER LEGAL

- **Trade secret**: la clave privada del emisor y la política de emisión.
- **Defensive publication**: la spec pública (`docs/GLYPH_PROTOCOL.md`) puede servir como publicación defensiva si se decide no perseguir patente completa.
- **Decisión pendiente del fundador**: patente de utilidad vs. trade secret + defensive publication. Recomendación: redactarclaims sobre los mecanismos 2 y 3 (los más defendibles) antes de publicar la spec completa.
