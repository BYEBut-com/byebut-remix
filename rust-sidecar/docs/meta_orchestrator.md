# meta_orchestrator

Meta-Orchestrator — Sistema Unificado de Orquestación con Plugins Fusiona los 5 orquestadores en una arquitectura modular de plugins: 1. User Flow Orchestrator (orchestrator.rs) — Onboarding y estados de usuario 2. Extraordinary Orchestrator (extraordinary_orchestrator.rs) — Ejecución autónoma sin humano 3. AI Orchestrator (ai_orchestrator/) — Motor de inteligencia unificado 4. Nuclear Orchestrator (nuclear_orchestrator.rs) — Coordinación nuclear IAEA 5. Biological Recovery Orchestrator (biological/recovery_orchestrator.rs) — Auto-recuperación biológica ## Arquitectura de Plugins Cada orquestador se implementa como un plugin independiente: - `OrchestratorPlugin` — Trait base para todos los plugins - MetaOrchestrator — Gestor central de plugins - Registro dinámico de plugins - Dispatch de solicitudes al plugin apropiado ## Re-exports Todos los tipos públicos de cada orquestador son re-exportados para mantener

## Description

Meta-Orchestrator — Sistema Unificado de Orquestación con Plugins Fusiona los 5 orquestadores en una arquitectura modular de plugins: 1. User Flow Orchestrator (orchestrator.rs) — Onboarding y estados de usuario 2. Extraordinary Orchestrator (extraordinary_orchestrator.rs) — Ejecución autónoma sin humano 3. AI Orchestrator (ai_orchestrator/) — Motor de inteligencia unificado 4. Nuclear Orchestrator (nuclear_orchestrator.rs) — Coordinación nuclear IAEA 5. Biological Recovery Orchestrator (biological/recovery_orchestrator.rs) — Auto-recuperación biológica ## Arquitectura de Plugins Cada orquestador se implementa como un plugin independiente: - `OrchestratorPlugin` — Trait base para todos los plugins - MetaOrchestrator — Gestor central de plugins - Registro dinámico de plugins - Dispatch de solicitudes al plugin apropiado ## Re-exports Todos los tipos públicos de cada orquestador son re-exportados para mantener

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
cd meta_orchestrator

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
