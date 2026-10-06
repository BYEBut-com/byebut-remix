# Trace

| Carpeta               | Commit | Qué es                                         |
| --------------------- | ------ | ---------------------------------------------- |
| `contracts/`          | sí     | Contratos de tarea. `ACTIVE.md` es el vigente. |
| `decisions/`          | sí     | Por qué se eligió X y no Y.                    |
| `deviations/`         | sí     | Cuándo el agente se salió y cómo se corrigió.  |
| `benches/latest.json` | sí     | Último resultado de benches.                   |
| `sessions/`           | no     | JSONL ruidoso por sesión.                      |

Sin estos archivos el harness no tiene memoria entre chats.
