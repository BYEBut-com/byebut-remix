---
name: claim-guard
description: Auditar copy, landings, README y T y C contra claims que el  no respalda. Usar al editar marketing, comparativas, headers, footers, blog o cualquier texto que afirme E2E, LocalFirst, produccion, usuarios o compliance.
---

# Claim guard

## Procedimiento

1. Corré `python .kiro/harness/sensors/claim_scan.py --paths <files>`.
2. Cada hit es FAIL hasta que:
   - bajes el claim al estado real, o
   - cites en el contract el archivo + test que lo prueba.
3. Palabras que disparan revisión (no son ilegales, son sospechosas):

`e2e`, `end-to-end`, `cifrado de extremo`, `zero knowledge`, `local-first`, `localfirst`, `no vemos tus datos`, `nunca sale del dispositivo`, `production rust`, `usado por`, `certificado`, `gdpr compliant`, `lpdp certificado`, `minero`, `$BYE`, `rendimiento garantizado`, `ganancia diaria`

4. Reemplazos honestos por defecto:

| Evitar                   | Preferir                                                      |
| ------------------------ | ------------------------------------------------------------- |
| Cifrado E2E completo     | Sincronización cifrada en desarrollo / parcial (citar qué sí) |
| LocalFirst listo         | Funciona offline para X; Y requiere cloud                     |
| Agent Rust en producción | Agent de producción en Python. Rust experimental              |
| Compliance certificado   | Alineado a LPDP Uruguay — ver documento interno               |

El scan no reemplaza juicio. Un falso positivo se marca en el decision log, no se ignora en silencio.
