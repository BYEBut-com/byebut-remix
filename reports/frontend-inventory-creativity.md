**Hallazgos**

| Área                                               | Necesidad detectada en los audits canónicos                                                                                                                              |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Consistencia de enlaces y datos**                | La auditoría _Frontend/UX_ exige “cruzar páginas públicas de producto contra backend real” y “detectar páginas mock/hardcodeadas” [agent:frontend_audit].                |
| **Visibilidad del origen de datos**                | En la auditoría _Servidor Express_ se pide “mapear rutas que proxyean a sidecars Rust y detectar rutas apuntando a servicios inexistentes o mocks” [agent:server_audit]. |
| **Gestión de estados UI**                          | El mismo audit de _Frontend/UX_ incluye “estados de error/loading, i18n, accesibilidad, mobile” [agent:frontend_audit].                                                  |
| **Estrategia de generación de contenido estático** | En la tarea _AEO/agent‑readiness_ se debate “preferencia build‑time (script que emita .md estáticos) sobre middleware runtime” [agent:aeo_impl].                         |

A partir de esas evidencias, las siguientes propuestas cumplen con los requisitos de **alto impacto / bajo costo** y son **implementables con Next.js App
