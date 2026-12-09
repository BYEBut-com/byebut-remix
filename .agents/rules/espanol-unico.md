# Regla permanente — ESPAÑOL ÚNICO de aquí en adelante

> Fuente: directiva explícita del usuario (2026-12-08). **Innegociable.**

## Alcance

Aplica a **TODO lo que el usuario ve o se le ofrece**, de aquí en adelante:

- UI de la app: labels, botones, títulos, tooltips, placeholders, errores,
  estados vacíos, emails, notificaciones, metadatos/SEO, textos alternativos.
- Todo contenido NUEVO que se cree: docs nuevos, reportes, análisis,
  comentarios de código nuevo, commits, PRs, respuestas en chat,
  missions y outputs de agentes, STATE.md/PENDIENTES.md.

## Lo que NO se toca (decisión del usuario)

- **Los documentos ya existentes NO se traducen.** Son historia; quedan
  como están. La regla aplica hacia adelante, no retroactivamente.
- Código: identificadores, nombres de archivos, rutas URL, contratos de
  API — solo cambia el texto visible, nunca los contratos.

## Prohibiciones duras

- **Cero spanglish**: ninguna palabra en inglés dentro de una frase en
  español ("el panel muestra el engagement" = PROHIBIDO → "el panel
  muestra la participación").
- Prohibidos como texto visible: setup, breaks, reporting, compliance,
  energy saving, seats, tiers, engagement, dashboard (como label), school,
  enterprise (como label), B2B, KPI, onboarding (como label → "primeros
  pasos"), feature (como label → "función"), deploy (como label →
  "publicación"/"despliegue"), backend/frontend (como label → "servidor"/
  "interfaz").
- Si un término técnico no tiene traducción natural, se explica en español
  o se usa el equivalente español ("API" → "interfaz de programación" la
  primera vez; después "la API" si ya quedó clara).

## Excepciones (lo único que puede quedar en inglés)

- Nombres propios: ByeBut, Mercado Pago, Supabase, Vercel, Railway, Godot,
  Unity, Playwright, Next.js, Rust, TypeScript, etc.
- Comandos de terminal, nombres de paquetes, variables de entorno
  (`npm run dev`, `pm2`, `BYEBUT_*`).
- Citas textuales de fuentes externas.

## Cómo se aplica en la práctica

- **UI**: objetivo CERO términos en inglés visibles — se traduce TODO lo
  que el usuario lee en pantalla, sin excepciones de "términos técnicos".
- **Archivos existentes que se tocan**: si el cambio es de UI/textos,
  traducir los strings visibles del archivo; no hace falta traducir
  comentarios viejos del archivo salvo que el archivo sea mayormente
  texto para el usuario.
- **Docs y reportes nuevos**: siempre en español.
- Si una traducción es forzada, se elige la palabra española más clara
  aunque sea más larga (claridad > brevedad).
- Ante la duda de si algo "cuenta" como visible: si el usuario lo lee,
  va en español.
