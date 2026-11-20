# ByeBut Guides — Roster de Avatares Conversacionales

> Spec de la capa de "presencia" de la landing: avatares procedurales propios
> que observan la sesión, sugieren y conversan. Inspirados en arquetipos de
> dominio público — **diseños 100% originales, cero assets con copyright**.

## Principio

No es Clippy (asistente que interrumpe). Es un **mozo por mesa**: observacada,
presenta opciones, nunca impone. Regla de no-intrusión heredada del concierge:
silencio en sesión nueva, cooldown, máx. intervenciones, dismiss permanente.

## Roster v1 (todos SVG procedural, `AvatarFace` en `landing-next/src/components/concierge/avatars.tsx`)

| id     | Nombre | Arquetipo             | Segmento sugerido | Tono                          |
| ------ | ------ | --------------------- | ----------------- | ----------------------------- |
| `neo`  | Neo    | Android / IA clásica  | default           | Preciso, breve, técnico       |
| `nef`  | Nef    | Nefertiti / elegancia | families          | Cálida, ceremonial            |
| `tut`  | Tut    | Tutankamón            | privacy/families  | Misterioso, guardián de datos |
| `drac` | Drac   | Drácula               | enterprise        | Dramático, premium            |
| `kai`  | Kai    | Alienígena            | onboarding/nuevo  | Curioso,_entusiasta           |
| `sher` | Sher   | Robin Hood / outsider | enterprise-alt    | Rebelde, directo              |

Regla de selección: `segment` de sesión → avatar por defecto; el usuario puede
cambiarlo (preferencia en localStorage `byebut_guide_avatar`). Nunca bloquea:
si el LLM/TTS fallan, el avatar queda en modo texto.

## Pipeline de voz (verificado 2026-11-19)

```
usuario escribe/habla
  → POST /api/v1/speech/transcribe (Whisper, :8080 vía Express)   [voz→texto]
  → POST /api/llm/chat → rust-llm-sidecar :8092 /api/chat          [respuesta]
     contexto: {segment, page, session_events} — nunca inventa datos
  → POST /api/v1/speech/synthesize {text}                          [texto→WAV]
  → <audio> + GuideAvatar speaking=true
```

- TTS: Flite local (sin API keys, sin costo, sin datos que salgan).
- LLM: `rust-llm-sidecar` (llama.cpp, MIT). Modelos vía `BYEBUT_LLM_MODEL`.
- Rewrite Next: `/api/llm/:path*` → `LLM_SIDECAR_URL/api/:path*`.

## Roadmap

- [x] Avatar SVG + TTS en concierge (v1)
- [ ] Roster completo + selector de avatar
- [ ] Input de texto + respuesta LLM con contexto de sesión
- [ ] Input de voz (Whisper) — push-to-talk
- [ ] Avatar 3D (Three.js/R3F) — fase posterior, mismo contrato de props
- [ ] Expresiones por emoción detectada en el texto de respuesta
      (feliz/serio/curioso → variantes de boca/cejas)
