> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Para Manuel — Certificación verificable para los exports de cannabis

> **Cómo usar este documento**: está escrito para que lo leas de punta a punta sin contexto técnico. Copialo, pegame lo que no se entiende, y si te cierra, lo usamos como base para la propuesta formal a la empresa.
>
> **Versión**: 2026-12-11 · **Estado**: borrador para lectura, nada firmado todavía.

---

## En una frase

Hoy cada export de la empresa arma su expediente con PDFs, Excels y papeles que el comprador tiene que creer. Lo que te propongo es que **cada lote salga con un certificado digital que cualquiera puede verificar en 10 segundos desde un QR o un link — sin llamar a nadie, sin confiar en nadie, y que no se puede falsear ni borrar**.

## Por qué te sirve a vos (tu rol: control de calidad)

- Cada vez que el comprador de Canadá (o de donde sea) pide "demostrarme que este lote es este lote", hoy alguien arma una carpeta con papeles. Con esto, el certificado **ya viene hecho y es verificable públicamente**.
- Cuando el regulador o un auditor pregunta, no hay que buscar papeles: hay un link que muestra la historia del lote, timestamp por timestamp, sin posibilidad de que alguien lo haya editado después.
- Tu equipo de QA deja de ser "los que juntan papeles" y pasa a ser **los que certifican calidad con prueba pública**. Eso te posiciona a vos y al equipo como los que trajeron la solución.

## Qué es exactamente (sin humo técnico)

1. Cada paso del lote (siembra/cosecha, secado, análisis de laboratorio, empaque, embarque) se registra como un evento.
2. Cada evento queda sellado con una huella digital encadenada — si alguien cambia un dato, la cadena se rompe y se nota.
3. El conjunto se ancla en una red pública descentralizada (blockchain) — o sea, queda registrado en un servicio externo que no controlamos ni nosotros ni la empresa.
4. El resultado es un **certificado verificable**: un QR en el envase o un link que cualquiera abre y ve "este lote, esta fecha, este laboratorio, este resultado — y acá está la prueba de que nadie lo modificó".

**Importante — lo que NO es**: no somos un laboratorio, no reemplazamos a SENASA/MGAP/Health Canada ni a los labs de análisis, y no denunciamos a nadie. Somos la capa de **prueba**: emitimos el certificado; el cumplimiento legal lo juzga el regulador de cada país. Si la empresa cumple, el certificado lo demuestra; si no cumple, el certificado simplemente no lo afirma.

## Los números (estimados — a confirmar con los datos reales de la empresa)

Esto es lo que hoy les cuesta el proceso manual, en rangos:

| Concepto | Estimado actual |
|---|---|
| Horas por export armando expediente (docs + CoAs + cartas) | 40 a 120 hs → USD 2.000 a 8.000 en tiempo interno |
| Auditoría o inspección del comprador / tercera parte | USD 10.000 a 40.000 por evento |
| Retrabajo por observaciones de auditoría | 2 a 6 semanas de calendario |
| Un solo recall o disputa de lote | puede costar un contrato entero |

**Lo que costaría el servicio** (propuesta inicial, a negociar):

- Piloto de implementación: USD 0 a 5.000 — a cambio de que la empresa deje que usemos las métricas del antes/después como caso de estudio público.
- Después: suscripción mensual en el rango de USD 500 a 2.000 según volumen de lotes, o un costo chico por certificado emitido.

**La cuenta que cierra**: si el sistema les ahorra **una sola** auditoría rehecha, o **una sola** semana de armado de expediente por año, ya pagó varios años de suscripción.

## Cómo sería el piloto (lo concreto)

1. **Semanas 1-2**: mapeamos juntos cómo es hoy el circuito del lote — qué se anota, qué se escanea, qué PDF se genera. Tu equipo nos dice qué datos existen y cuáles se pueden capturar digitalmente.
2. **Semanas 3-6**: implementamos sobre lotes reales (o sobre el próximo export). Cada lote sale con su certificado verificable.
3. **Después**: comparamos. Cuántas horas tardó el expediente antes vs. ahora. Cuántas veces el comprador pidió papeles extra. Eso es lo que se publica — con links verificables que cualquiera puede chequear.

**Tu rol en el piloto**: sos el dueño del caso de uso — definís qué se certifica, validás que los datos sean correctos, y sos el contacto interno para que el equipo no frene nada. No necesitás saber nada de tecnología; necesitás saber del producto, que es lo tuyo.

## Qué gana la empresa

- Expediente de export **siempre listo y verificable** — el comprador verifica solo, sin esperar respuestas.
- Auditorías más rápidas y baratas: en vez de una carpeta, un link con prueba.
- Marketing diferencial: "somos el exportador cuyos lotes se verifican públicamente" — en una industria donde todos dicen lo mismo, esto se puede demostrar.
- Si un competidor les copia el certificado en el envase, el QR delata al instante quién es el original.

## Qué gana Manuel (tu participación)

- Ser el responsable interno del piloto — visibilidad directa con la dirección y con el socio tecnológico.
- Que el caso de éxito salga con el nombre del equipo de QA — el trabajo de control de calidad es el que habilita todo esto.
- Aprender a hablar de trazabilidad verificable, que es la skill que viene — la industria entera va para ahí.

## La parte incómoda (te lo digo de frente, como amigos)

La oferta tiene **fecha de vigencia**. No es una amenaza: es que las condiciones de piloto (gratis o casi gratis, con caso público) son para los primeros que entran. Si la empresa no entra en esta ventana, el cupo pasa al siguiente exportador del mismo segmento — y cuando ese publique sus métricas verificadas, el contraste va a estar a la vista de todos los compradores de la industria. Ellos podrán verificar cada número con un click.

**Lo que te pido**: leé esto, pensalo, y si te cierra, juntate con quien corresponda (dirección / compras / la persona que decide proveedores de sistemas). Si necesitan más detalle técnico, que me pregunten — pero la decisión es de negocio, no de código.

---

*Documento generado para el caso "exportador uruguayo → Canadá". Los números son estimaciones a validar con los datos reales de la empresa en el piloto.*
