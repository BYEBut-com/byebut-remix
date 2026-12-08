# Manual Operativo de Pruebas: ByeBut Core Engine & Interfaces

**Fecha**: 2026-09-07
**Modos de Ejecución**: Con Internet (Cloud / Hybrid) y Sin Internet (100% Offline / Local-First)

---

## 1. Mapa de Ejecutables y Comandos Inmediatos

Todos estos binarios fueron compilados en tu máquina y están listos para correr desde PowerShell en la carpeta raíz `ByeBut Remix`:

### A. Motores de Rust (100% Offline / Sin Internet)

| Qué prueba                        | Comando de Terminal                                | Qué hace                                                                                                              |
| --------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Local AI (Inferencia NLP)**     | `cd rust-sidecar; cargo run --bin demo_local_ai`   | Evalúa 3 textos (inofensivo, acoso, autolesión) en 40 microsegundos sin tocar internet.                               |
| **P2P Swarm Mesh**                | `cd rust-sidecar; cargo run --bin demo_swarm_mesh` | Levanta 2 nodos enjambre, negocia consenso con firmas Ed25519 y despacha tareas distribuidas.                         |
| **Suite Completa de Rust**        | `cd rust-sidecar; cargo test --lib`                | Ejecuta todos los tests de crypto_envelope, local_ai, rule_engine, co2_tracker y swarm_mesh.                          |
| **Rust Sidecar Servidor HTTP/WS** | `cd rust-sidecar; cargo run`                       | Levanta el servidor local en `[http://localhost:8080`](http://localhost:8080`) (puerto REST y WebSocket `/ws/relay`). |

---

### B. Servidor Express y Frontend Next.js

| Servicio                 | Comando de Terminal            | Puerto Local                                      |
| ------------------------ | ------------------------------ | ------------------------------------------------- |
| **Backend Express**      | `cd server; npm run dev`       | `[http://localhost:3102`](http://localhost:3102`) |
| **Frontend Web Next.js** | `cd landing-next; npm run dev` | `[http://localhost:3100`](http://localhost:3100`) |

---

## 2. Rutas Web / Interfaces para Abrir en el Navegador

Una vez encendidos el backend y el frontend, podés ingresar a estas URLs:

1. **Cockpit del Operador & Consola del Agente**:
   - URL: `[http://localhost:3100/dashboard/agent`](http://localhost:3100/dashboard/agent`)
   - **Qué incluye**: Visualizador de ondas de voz, panel de inspección de código, medidor de ahorro de tokens de Rust y badge del centinela de seguridad.
1. **Landing Page Principal**:
   - URL: `[http://localhost:3100/`](http://localhost:3100/`)
   - **Qué incluye**: Hero con visuales de alta resolución, contadores de impacto en tiempo real y calculadora de sustentabilidad.
1. **Gestión de Dispositivos Unificados**:
   - URL: `[http://localhost:3100/dashboard/devices`](http://localhost:3100/dashboard/devices`)
1. **Auditoría Enterprise & Contratos B2B**:
   - URL: `[http://localhost:3100/dashboard/enterprise`](http://localhost:3100/dashboard/enterprise`)

---

## 3. Pruebas: Con Internet vs. Sin Internet (Offline)

### Escenario 1: Modo SIN INTERNET (Air-Gapped / Offline Local)

> Este es el verdadero valor diferencial del motor Rust frente a competidores que se caen sin Wi-Fi.

1. **Desconectá el Wi-Fi o cable de red** de tu computadora.
2. Abrí PowerShell y ejecutá:
   ````powershell
   cd "C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar"
   cargo run --bin demo_local_ai
   ```   **Resultado observable**: El clasificador evalúa los textos en 0.05 ms con 100% de precisión y cero conexión a la red.

   ````
3. Ejecutá el enjambre P2P:
   ````powershell
   cargo run --bin demo_swarm_mesh
   ```   **Resultado observable**: Los dos nodos se comunican, validan criptografía asimétrica y coordinan consenso sin ningún servidor exterior.
   ````

---

### Escenario 2: Modo CON INTERNET (Cloud Sync / Supabase / Express)

> Cuando hay conexión y querés sincronizar eventos con la base de datos de la nube.

1. Conectá el Wi-Fi.
2. En una terminal ejecutá el test de verificación de GDPR y borrado unificado en Supabase:

   ```powershell
   cd "C:\Users\byebu\Desktop\ByeBut Remix"
   node test-t4-gdpr.js
   ```

3. Para validar que el bridge Express con Circuit Breakers responde al sidecar:
   ```powershell
   cd "C:\Users\byebu\Desktop\ByeBut Remix\server"
   npm test -- services/rustBridge-superpowers.test.ts
   ```

---

## 4. Archivo HTML Independiente para Pruebas Rápidas

Creamos también un archivo HTML liviano autónomo en `docs/test-dashboard-local.html` que podés abrir con doble clic en cualquier navegador para interactuar con los endpoints de Rust directamente sin necesidad de levantar Next.js si tenés prisa.
