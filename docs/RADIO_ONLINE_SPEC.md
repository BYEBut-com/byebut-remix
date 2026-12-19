# ByeBut — Radio Online 24/7: Spec & Decisión de Stack

> Estado: **DRAFT para decisión** — requiere sign-off del usuario en las secciones marcadas ⚠️ **DECISIÓN PENDIENTE**.
> Alcance: radio **por internet** (streaming IP, Icecast-compatible). **Se descartó FM/licencia de radiodifusión** — no hay presupuesto ni timeline para trámites de espectro, y no aporta al modelo de negocio de ByeBut (B2B SaaS para casinos/hospitality + contenido propio). Todo lo que sigue es 100% internet radio.

---

## 1. Por qué ByeBut quiere una radio

- **Contenido "always-on" de marca**: canal de audio 24/7 con música + cápsulas TTS (novedades, promos, horóscopo/numerología, drops de producto) que refuerza la identidad del ecosistema ByeBut sin depender de que alguien esté grabando todo el día.
- **Widget embebible**: un reproductor "ByeBut Radio" en `landing-next` y potencialmente en los dashboards de verticales (casino floor, hospitality lobby) — música ambiente + anuncios propios en vez de Spotify/YouTube de terceros.
- **Sinergia con YouTube**: el mismo pipeline de audio + una capa visual mínima (visualizador, logo animado) puede simultanearse como YouTube Live 24/7 ("lofi radio" style), generando descubribilidad pasiva y cortes para Shorts.
- **Dato propio**: con un servidor propio (Icecast/AzuraCast) tenemos métricas de oyentes, horarios pico, y un now-playing API que alimenta otros productos (ej. widget en checkout de casino: "estás escuchando ByeBut Radio").

No es un negocio en sí mismo (al menos no en fase 1) — es **infraestructura de marca y canal de distribución**, con costo de operación que debe mantenerse bajo.

---

## 2. Comparación de stacks

### 2.1 AzuraCast (self-hosted, todo-en-uno)

Plataforma open-source (PHP/Docker) que empaqueta Icecast/Liquidsoap + panel web de gestión + automatización de playlists + API REST.

**Pros**
- Instalación con un solo `docker compose up` (imagen oficial mantenida activamente).
- UI web para: subir música, armar playlists con reglas (rotación, horarios, "sólo martes"), programar jingles/TTS intercalados, ver oyentes en tiempo real, listen-again (grabación de streams).
- **API REST + WebSocket Now Playing** lista para consumir desde afuera (`/api/nowplaying/{station}`) — justo lo que necesitamos para el widget del dashboard.
- Soporta múltiples "stations" (ej. `bybut-radio-main`, `bybut-radio-casino-lounge`) en una sola instancia.
- Liquidsoap corre por debajo para crossfade, normalización de volumen (loudness), fallback a playlist si se corta un live, inyección de AutoDJ con reglas (cada 4 canciones, un ID jingle).
- Soporta relay/restream a RTMP → **esto habilita YouTube Live directamente desde AzuraCast** (hay plugin/config para transmitir el stream de audio + una imagen estática o loop de video a YouTube).
- Comunidad grande, updates frecuentes, Let's Encrypt integrado, multi-usuario con roles (útil si un community manager sube música sin tocar infra).

**Contras**
- Stack más pesado: PHP-FPM + MariaDB + Redis + Icecast + Liquidsoap + nginx, todo en contenedores. RAM recomendada ≥2GB (idealmente 4GB) solo para esto.
- Menos "hackeable" a bajo nivel que Liquidsoap puro — si queremos lógica muy custom (ej. TTS generado on-the-fly con OpenAI y mezclado dinámicamente según evento del casino), hay que meterse con su sistema de "custom Liquidsoap config" (lo soporta, pero es una capa extra).
- Un solo contenedor grande = un solo punto de fallo si no se lo monitorea bien (aunque tiene auto-restart y Supervisor interno).

### 2.2 Icecast + Liquidsoap "a mano" (DIY)

Icecast como servidor de streaming puro + Liquidsoap como motor de automatización/mezcla, configurado con scripts propios.

**Pros**
- Máximo control: Liquidsoap es un lenguaje de programación de streams — se puede programar exactamente qué pasa segundo a segundo (ej. "si es la hora en punto, insertar TTS con el horóscopo del día desde un archivo que genera un cron job").
- Huella de recursos mínima: Icecast solo pesa ~10-20MB de RAM en reposo; Liquidsoap algo más pero sigue siendo liviano comparado con AzuraCast completo. Puede correr en una VM de 512MB-1GB.
- Sin PHP/MariaDB/Redis de por medio — menos superficie de ataque, menos que actualizar.
- Encaja mejor con la filosofía del swarm ByeBut (self-hosted, Docker, scripts propios versionados en el repo) — todo el pipeline queda como código (Liquidsoap `.liq` + shell scripts) en vez de estado en una base de datos de un panel admin.

**Contras**
- **Hay que construir la UI de gestión de playlists nosotros** (o directamente gestionar por filesystem/cron, sin UI — aceptable en fase 1, doloroso a largo plazo).
- No hay now-playing API out-of-the-box — hay que exponerlo nosotros (Icecast tiene `/status-json.xsl` que da info básica, pero metadata rica de "qué canción/qué TTS está sonando ahora" requiere que Liquidsoap lo loggee a un archivo/Redis que después leemos con un endpoint propio).
- Curva de aprendizaje de Liquidsoap (es un DSL funcional, no trivial) para mantenimiento futuro — si el equipo rota, es más fricción que la UI de AzuraCast.
- YouTube Live restream hay que armarlo a mano con `ffmpeg` (tomar el stream de Icecast + loop de imagen + output RTMP a YouTube) — totalmente viable pero es un componente más a mantener.

### 2.3 Hosted (Zeno.fm, Radio.co, Live365, Shoutcast hosting)

**Pros**
- Cero infraestructura propia, uptime garantizado por el proveedor, CDN de streaming incluido (importante si hay muchos oyentes concurrentes en distintas geografías — no es nuestro caso en fase 1).
- Algunos (Radio.co) tienen AutoDJ + scheduling con UI pulida, parecida a AzuraCast.
- Soporte técnico incluido.

**Contras**
- **Costo recurrente** ($20-80+/mes según plan y oyentes concurrentes) que no se justifica para un canal de marca de bajo tráfico esperado inicialmente.
- **No hay self-hosting del dato**: el now-playing API y las métricas de oyentes quedan atadas al proveedor — si queremos un widget custom con datos ricos (ej. cruzar oyentes con eventos del dashboard de casino), dependemos de lo que el proveedor exponga en su API (a veces limitado o de pago extra).
- Choca con la filosofía de infraestructura del swarm: todo ByeBut corre self-hosted en VPS propios con Docker — meter un servicio SaaS de terceros para algo tan central como "la radio de la marca" es una dependencia externa evitable y rompe el patrón de costos fijos bajos que persigue el proyecto.
- Restream a YouTube Live desde un hosted provider suele requerir plan premium o no estar soportado directamente.

### 2.4 Veredicto

| Criterio | AzuraCast | Icecast+Liquidsoap DIY | Hosted |
|---|---|---|---|
| Setup inicial | Rápido (Docker) | Medio-lento (todo a mano) | Instantáneo |
| Costo mensual | $0 (solo VPS) | $0 (solo VPS) | $20-80+ |
| Recursos VPS | ~2-4GB RAM | ~512MB-1GB RAM | N/A |
| UI gestión playlists | ✅ Incluida | ❌ Hay que construirla | ✅ Incluida |
| Now-playing API | ✅ Lista para usar | ⚠️ Hay que exponerla | ⚠️ Depende del plan |
| Control fino (TTS dinámico) | ⚠️ Posible, con fricción | ✅ Total | ❌ Limitado |
| YouTube Live restream | ✅ Soportado/config | ⚠️ Manual con ffmpeg | ⚠️ Raro/premium |
| Alineado a filosofía self-hosted ByeBut | ✅ | ✅ | ❌ |
| Mantenimiento a largo plazo | Medio (1 stack grande) | Alto (todo manual) | Bajo (delegado) |

**Decisión: AzuraCast**, self-hosted en un VPS/contenedor dedicado dentro de la infraestructura de ByeBut.

Razones clave:
1. Nos da la UI de gestión de playlists y el now-playing API **ya hechos**, que es exactamente lo que necesitamos para el widget del dashboard sin reinventar la rueda.
2. Soporta restream a YouTube Live con configuración, no con scripts frágiles de ffmpeg mantenidos a mano.
3. El costo de RAM extra (2-4GB) es aceptable dado que es un servicio aislado que no compite por recursos con los servicios core del SaaS (puede vivir en su propio VPS pequeño, ej. Hetzner CX22/CX32, ~€5-7/mes).
4. Sigue siendo 100% self-hosted — no rompe la filosofía de costos fijos bajos y control total del dato.

Se descarta Icecast+Liquidsoap DIY por el costo de mantenimiento a largo plazo (construir y sostener una UI + API propias) que no se justifica cuando AzuraCast ya lo resuelve. Si en el futuro necesitamos lógica de mezcla extremadamente custom, AzuraCast permite inyectar Liquidsoap custom config por debajo — no cerramos esa puerta.

Se descarta Hosted por costo recurrente injustificado y por romper el patrón de self-hosting del ecosistema.

---

## 3. Arquitectura del pipeline de contenido automático

```
┌─────────────────────────────────────────────────────────────────┐
│  VPS Radio (Docker)                                              │
│                                                                   │
│  ┌───────────────┐   ┌──────────────┐   ┌─────────────────────┐ │
│  │ Content Agent  │──▶│ /music-pool  │──▶│  AzuraCast           │ │
│  │ (cron/swarm)   │   │ /tts-pool    │   │  ├─ AutoDJ (Liquid.) │ │
│  │                │   │ /jingles     │   │  ├─ Playlists+Rules  │ │
│  └───────┬────────┘   └──────────────┘   │  ├─ Icecast mount    │ │
│          │                               │  ├─ Now-Playing API  │ │
│          ▼                               │  └─ RTMP relay ──────┼─┼──▶ YouTube Live
│  ┌───────────────┐                       └─────────┬───────────┘ │
│  │ TTS Generator  │                                 │             │