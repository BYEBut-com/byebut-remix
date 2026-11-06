# drp_orchestrator

DRP Orchestrator - Disaster Recovery & Test Recovery for ByeBut Rust Sidecar Basado en análisis del código vivo del Rust Agent: - Integra con `heartbeat.rs` existente (failure_count, status: degraded/critical) - Opera en puerto sandbox aislado 3099 (NUNCA el 3002 de producción) - Fases de recuperación: Smoke (30s) → Core (2min) → Full (10min) - El CurfewAgent y WellnessEngine siguen funcionando en modo local durante outages ## Clasificación de Fallos (basada en HeartbeatFailureRequest.failure_count) - Level 0 (Nominal):        0-2 fallos → monitoreo estándar cada 15s - Level 1 (Warning):        3-5 fallos → modo intensivo 5s, alerta Slack - Level 2 (Critical):       6-10 fallos → fallback local activado, smoke tests - Level 3 (DisasterRecovery): 11+ fallos → DRP completo, sandbox aislado 🎮 UNREAL ENGINE TICK GROUPS INTEGRATION: - Implements TickTask for Nervio group (1ms budget, must complete) - DRP monitoring respects tick budget to ensure heartbeat always responds

## Description

DRP Orchestrator - Disaster Recovery & Test Recovery for ByeBut Rust Sidecar Basado en análisis del código vivo del Rust Agent: - Integra con `heartbeat.rs` existente (failure_count, status: degraded/critical) - Opera en puerto sandbox aislado 3099 (NUNCA el 3002 de producción) - Fases de recuperación: Smoke (30s) → Core (2min) → Full (10min) - El CurfewAgent y WellnessEngine siguen funcionando en modo local durante outages ## Clasificación de Fallos (basada en HeartbeatFailureRequest.failure_count) - Level 0 (Nominal):        0-2 fallos → monitoreo estándar cada 15s - Level 1 (Warning):        3-5 fallos → modo intensivo 5s, alerta Slack - Level 2 (Critical):       6-10 fallos → fallback local activado, smoke tests - Level 3 (DisasterRecovery): 11+ fallos → DRP completo, sandbox aislado 🎮 UNREAL ENGINE TICK GROUPS INTEGRATION: - Implements TickTask for Nervio group (1ms budget, must complete) - DRP monitoring respects tick budget to ensure heartbeat always responds

## Features

- Modern rust application
- RESTful API
- Secure authentication
- Responsive design
- Comprehensive testing

## Installation

### Prerequisites

- Node.js 20 or higher
- npm or yarn
- PostgreSQL (optional)

### Setup

```bash
# Clone the repository
git clone <repository-url>
cd drp_orchestrator

# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with your configuration

# Run database migrations (if applicable)
npm run migrate

# Start development server
npm run dev
```

## Usage

### Development

```bash
npm run dev
```

### Production

```bash
npm run build
npm start
```

### Testing

```bash
npm test
```

## API Documentation

See [API.md](./API.md) for detailed API documentation.

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for system architecture details.

## Contributing

Contributions are welcome! Please follow these guidelines:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## License

This project is licensed under the MIT License.

## Author

ByeBut Automation

## Support

For support, please open an issue or contact ByeBut Automation.
