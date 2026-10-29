# Estrategia de Enforcement — ByeBut Remix

**Documento:** `ENFORCEMENT_STRATEGY.md`
**Versión:** 1.0 — 25 Jul 2026
**Opción elegida:** D — MVP de señal + accountability

---

## 1. Decisión de alcance

| Opción                                 | Descripción                                      | Estado       |
| -------------------------------------- | ------------------------------------------------ | ------------ |
| **A. PWA / Web agent ligero**          | App web instalable que bloquea navegación propia | ⏳ Futuro    |
| **B. Agente desktop mínimo**           | Script local que aplica bloqueo OS-level         | ⏳ Futuro    |
| **C. Integración OS parental**         | Screen Time / Family Link como ejecutor          | ⏳ Futuro    |
| **✔ D. MVP de señal + accountability** | Detecta y señaliza, no bloquea aún               | ✅ **Ahora** |

**Decisión para el sprint de 30 días:** Implementamos **Opción D**. El sistema no ejecuta bloqueo físico en el dispositivo del menor, pero:

1. Registra estado de enforcement real (pausado, curfew activo, límite alcanzado)
2. Expone endpoint consultable por cualquier agente futuro (`GET /api/devices/:id/enforcement-status`)
3. Muestra al padre, en tiempo real, si el dispositivo está cumpliendo o evadiendo
4. Audita cada violación o intento en `audit_log` para trazabilidad

**Límite honesto declarado:** No hay un agente en el device del niño que pueda bloquear. La pausa de internet actual funciona si el dispositivo consulta el backend (vía API). El enforcement real requiere implementar la Opción A o B en un sprint posterior.

---

## 2. Arquitectura

```
┌──────────────┐     GET /api/devices/:id/enforcement-status     ┌──────────────────┐
│   Backend    │ ◄────────────────────────────────────────────── │  Device Agent    │
│  (Express)   │ ──────────────────────────────────────────────► │  (futuro PWA)    │
│              │   { is_paused, curfew_active, until, ... }      │                  │
└──────┬───────┘                                                 └──────────────────┘
       │
       │ read/write
       ▼
┌──────────────┐
│  PostgreSQL  │
│  (Supabase)  │
│  • devices   │
│  • audit_log │
│  • curfew_  │
│    _rules    │
└──────────────┘
       ▲
       │ poll (30s) / SSE
┌──────┴───────┐
│  Parent UI   │
│  (React)     │
│  • FamilyDash│
│  • DeviceEnf │
│    Indicator │
└──────────────┘
```

---

## 3. Endpoints

### `GET /api/devices/:id/enforcement-status`

**Response 200:**

```json
{
  "device_id": "uuid",
  "device_name": "iPhone de Mateo",
  "is_active": true,
  "is_paused": false,
  "curfew_active": false,
  "curfew_start": "21:00",
  "curfew_end": "07:00",
  "current_time": "14:30",
  "next_curfew_at": "2026-07-25T21:00:00Z",
  "until": null,
  "last_seen_at": "2026-07-25T14:25:00Z",
  "enforcement_type": "signal_only"
}
```

**Response 404:**

```json
{ "error": "NOT_FOUND", "message": "Device not found" }
```

---

## 4. UI — DeviceEnforcementIndicator

Componente React que se coloca dentro de cada `ChildCard` en `FamilyDashboard.tsx`.

**Estados visuales:**

| Estado          | Color       | Descripción                    |
| --------------- | ----------- | ------------------------------ |
| `active`        | Verde       | Dispositivo activo, sin curfew |
| `curfew_soon`   | Amarillo    | Curfew en menos de 30 min      |
| `paused`        | Rojo        | Pausado por el padre           |
| `curfew_active` | Rojo        | Ventana de curfew activa       |
| `offline`       | Gris        | No reportado en > 5 min        |
| `unknown`       | Gris oscuro | Sin datos                      |

---

## 5. Próximos pasos (post-30 días)

1. **Opción A — PWA Agent:** Construir agente web instalable en el device del niño que consulta `/enforcement-status` cada 5s y bloquea la navegación propia al recibir `curfew_active: true`.
2. **Opción C — Integración OS:** Usar Family Link / Screen Time API para que ByeBut envíe la regla y el SO la ejecute.
3. **Feedback loop:** Medir cuántas veces el device evade vs. acata, usar esos datos para mejorar el modelo de confianza del Swarm.

---

## 6. Transparencia

Toda UI que muestre enforcement DEBE incluir un tooltip o nota al pie:

> “Este indicador refleja el estado actual del dispositivo. El bloqueo real requiere instalar el agente ByeBut en el dispositivo del menor (próximamente).”

Esto asegura que ningún padre confunda señalización con enforcement real.
