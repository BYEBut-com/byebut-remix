# unified_prediction_engine

Unified Prediction Engine - Motor de predicciones unificado Este módulo fusiona 8 módulos de predicción en un solo motor cohesivo: - prediction_engine.rs (motor general) - domain_prediction_engines.rs (predicciones por dominio ByeBut) - multi_domain_prediction_engine.rs (multi-dominio académico) - biological/prediction_engine.rs (motor biológico con ARIMA) - prediction_orchestrator.rs (orquestador) - prediction_learning.rs (learning engine con feedback loop) - prediction_metrics.rs (métricas de producción) - prediction_optimizer.rs (optimizador de modalidad) Arquitectura: - Core: PredictionEngine (motor general) - Dominios: DomainPredictionEngines (ByeBut) + MultiDomainEngine (académico) - Biológico: BiologicalPredictionEngine (ARIMA + fallback) - Learning: PredictionLearningEngine (feedback loop + auto-tuning) - Orquestación: PredictionOrchestrator (coordina todos los motores) - Métricas: PredictionMetricsEngine (producción) - Optimización: PredictionOptimizer (modalidad)

## Description

Unified Prediction Engine - Motor de predicciones unificado Este módulo fusiona 8 módulos de predicción en un solo motor cohesivo: - prediction_engine.rs (motor general) - domain_prediction_engines.rs (predicciones por dominio ByeBut) - multi_domain_prediction_engine.rs (multi-dominio académico) - biological/prediction_engine.rs (motor biológico con ARIMA) - prediction_orchestrator.rs (orquestador) - prediction_learning.rs (learning engine con feedback loop) - prediction_metrics.rs (métricas de producción) - prediction_optimizer.rs (optimizador de modalidad) Arquitectura: - Core: PredictionEngine (motor general) - Dominios: DomainPredictionEngines (ByeBut) + MultiDomainEngine (académico) - Biológico: BiologicalPredictionEngine (ARIMA + fallback) - Learning: PredictionLearningEngine (feedback loop + auto-tuning) - Orquestación: PredictionOrchestrator (coordina todos los motores) - Métricas: PredictionMetricsEngine (producción) - Optimización: PredictionOptimizer (modalidad)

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
cd unified_prediction_engine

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
