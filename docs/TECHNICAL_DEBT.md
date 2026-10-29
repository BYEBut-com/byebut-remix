# Technical Debt Tracker — ByeBut Remix

> Auto-generado por AGENTS.md Sección 8.5
> Matriz de aceptabilidad y seguimiento de deuda técnica

---

## Categorías

1. **Deuda Técnica** (evitable): shortcuts, hacks temporales
2. **Deuda Estratégica** (intencional): MVP, experimentos, market validation
3. **Deuda de Plazo** (temporal): deadline externo, client commitment

---

## Matriz de Contexto

| Contexto        | Deuda aceptable | Deadline máximo | Criterios                     |
| --------------- | --------------- | --------------- | ----------------------------- |
| MVP             | Alta            | 30 días         | Plan de resolución vago OK    |
| Feature crítico | Media           | 14 días         | Plan de resolución específico |
| Bugfix hotfix   | Baja            | 7 días          | Plan de resolución concreto   |
| Experimento     | Muy alta        | 5 días          | Auto-expiración por deadline  |

---

## Deuda Activa

### [RESUELTO] Ejemplo de formato

**Tipo**: Deuda Técnica
**Contexto**: Bugfix hotfix
**Deadline**: 2026-10-26
**Ticket**: #123
**Dueño**: @usuario
**Impacto**: Performance (10% slowdown)
**Estrategia**: Refactorizar en PR independiente
**Estado**: [RESUELTO] 2026-10-20 — commit SHA abc123

---

## Sin deuda activa

_Última revisión: 2026-10-19_

---

## Protocolo de Resolución

- Cuando se resuelve deuda, marcar `[RESUELTO]` con commit SHA
- Si no se resuelve en deadline → escalar al humano con impacto
- Auto-eliminación: debt obsoleto se archiva a `docs/archive/technical-debt/`

---

_Última actualización: 2026-10-19 — Creado por refactor AGENTS.md_
