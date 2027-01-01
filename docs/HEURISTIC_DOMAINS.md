# Heuristic Domains — Mapeo keyword → AppBlueprint

Creado: 2026-12-31 UYT  
Módulo fuente: `server/services/dominio-heuristics.ts`  
Consumidor: `server/services/promptInterpreter.ts`

Cuando ByeMind/RAG/LLM no están disponibles (o `noLlm: true` / `STUDIO_NO_LLM=on`), `PromptInterpreter` ejecuta un pipeline heurístico determinista en paralelo con scraping semántico opcional (timeout 3s).

## Registro de dominios

| Dominio | Keywords / Alias principales | Entidades | Páginas | Capabilities base |
| --- | --- | --- | --- | --- |
| `family` | familia, familiar, family, hogar, pantalla, carbono, byetoken | `FamilyMember`, `ScreenSession`, `CarbonFootprint`, `ByeToken` | `/`, `/dashboard`, `/screen-time`, `/carbon` | `data_visualization`, `crud_api`, `export_reports` |
| `school` | escuela, escolar, school, colegio, alumno, estudiante, curso, notas | `Student`, `Grade`, `Attendance`, `Assignment` | `/`, `/dashboard`, `/students`, `/grades` | `data_visualization`, `crud_api`, `search` |
| `healthcare` | salud, health, clinica, paciente, medico, turno, receta, medicamento | `Patient`, `Appointment`, `Prescription`, `Medication` | `/`, `/dashboard`, `/appointments`, `/prescriptions` | `reservation_public`, `booking_system`, `crud_api` |
| `e-commerce` | tienda, store, shop, ecommerce, producto, carrito, ventas, pedidos (`shopify`, `mercadolibre`) | `Product`, `Order`, `Customer`, `Review` | `/`, `/shop`, `/cart`, `/orders` | `mercadopago_integration`, `inventory`, `search` |
| `saas` | saas, suscripcion, plan, billing, facturacion, crm, workspace (`stripe`, `notion`) | `User`, `Subscription`, `Plan`, `Invoice` | `/`, `/dashboard`, `/billing`, `/team` | `subscription_management`, `billing_system`, `mercadopago_integration` |
| `real-estate` | inmobiliaria, propiedad, alquiler, listing, visita (`airbnb`, `zillow`) | `Property`, `Listing`, `Agent`, `Visit` | `/`, `/listings`, `/map`, `/my-visits` | `booking_system`, `search`, `maps` |
| `events` | evento, ticket, entrada, concierto, agenda, reserva (`eventbrite`, `meetup`) | `Event`, `Ticket`, `Attendee`, `Schedule` | `/`, `/events`, `/my-tickets`, `/schedule` | `booking_system`, `email_marketing`, `data_visualization` |
| `logistics` | logistica, envio, ruta, chofer, flota, delivery, tracking (`uber`, `cabify`) | `Shipment`, `Route`, `Driver`, `Vehicle` | `/`, `/shipments`, `/tracking`, `/fleet` | `crud_api`, `data_visualization`, `maps` |
| `finance` | finanza, banco, cuenta, transaccion, gasto, presupuesto (`mint`, `splitwise`) | `Account`, `Transaction`, `Budget`, `Goal` | `/`, `/dashboard`, `/transactions`, `/budgets` | `data_visualization`, `export_reports`, `crud_api` |
| `community` | comunidad, social, foro, post, comentario, grupo, feed (`reddit`, `discord`) | `Post`, `Comment`, `User`, `Group` | `/`, `/feed`, `/profile`, `/groups` | `search`, `crud_api`, `notifications` |

## Reglas de resolución

1. **Match ≥ 0.6**: se usa el blueprint del dominio ganador (alias de marca como `"como Uber"` o `"como AirBnB"` puntúan `0.9`; keywords con cobertura + Jaccard).
2. **Match < 0.6 (híbrido)**: se extraen entidades desde sustantivos del prompt, páginas según hints (`dashboard`, `turnos`, `reportes`, etc.) y capabilities heurísticas (`gráficos` → `data_visualization`, `pagos` → `mercadopago_integration`, `reservas` → `booking_system`).
3. **Prompt genérico/vacío**: fallback al blueprint base `saas` (nunca `"Mi App"` ni entidad `"item"`).
4. **Scraping semántico opcional**: si el prompt referencia una app conocida (`"como AirBnB"`, `"como Uber"`, etc.), se hace fetch liviano con timeout de `3000ms` para inferir `<nav>` links (`PageSpec[]`) y secciones (`landing_only`, `seo_advanced`). Si falla o está offline, se ignora silenciosamente.
