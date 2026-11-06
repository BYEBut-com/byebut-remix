# media_subagent

Media Generation Sub-Agent Sub-agente Rust delegable desde `SevenStepExecutor`, `ExtraordinaryOrchestrator` y `CohesionBridge`. Implementa la interfaz de los agentes autónomos del sistema. ## Flujo de delegación ``` SevenStepExecutor::run_workflow(goal="generate cosmic video") │ ▼  step1_understand → detecta intent MediaGeneration ▼  step2_plan       → crea MediaSubAgentTask ▼  step3_execute    → MediaGenerationSubAgent::run(task) │                            │ │                            ▼ │                    SovereignRenderEngine │                    (sin LLM, sin API externa) │                            │ ▼  step4_verify    ← MediaSubAgentResult

## Description

Media Generation Sub-Agent Sub-agente Rust delegable desde `SevenStepExecutor`, `ExtraordinaryOrchestrator` y `CohesionBridge`. Implementa la interfaz de los agentes autónomos del sistema. ## Flujo de delegación ``` SevenStepExecutor::run_workflow(goal="generate cosmic video") │ ▼  step1_understand → detecta intent MediaGeneration ▼  step2_plan       → crea MediaSubAgentTask ▼  step3_execute    → MediaGenerationSubAgent::run(task) │                            │ │                            ▼ │                    SovereignRenderEngine │                    (sin LLM, sin API externa) │                            │ ▼  step4_verify    ← MediaSubAgentResult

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
cd media_subagent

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
