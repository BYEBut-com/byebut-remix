# predictions

Predictions API - Feedback loop para aprendizaje verificable COHESIÓN/DISREGACIÓN/INTUICIÓN - Loop 1: Aprendizaje Verificable de Predicciones COHESIÓN: Solo acepta datos reales de ejecución, no mocks ni datos sintéticos INTUICIÓN: Integra con ContinuousLearning para registrar ambigüedades e inconsistencias Endpoints: - POST /api/v1/predictions/feedback - Registrar resultado de ejecución real - GET /api/v1/predictions/metrics - Obtener métricas de accuracy (promedio global) - GET /api/v1/predictions/metrics/domain/:domain - Obtener métricas de un dominio específico - GET /api/v1/predictions/metrics/all-domains - Obtener métricas de todos los dominios - POST /api/v1/predictions/tune - Auto-tune thresholds - GET /api/v1/predictions/thresholds - Obtener thresholds aprendidos

## Description

Predictions API - Feedback loop para aprendizaje verificable COHESIÓN/DISREGACIÓN/INTUICIÓN - Loop 1: Aprendizaje Verificable de Predicciones COHESIÓN: Solo acepta datos reales de ejecución, no mocks ni datos sintéticos INTUICIÓN: Integra con ContinuousLearning para registrar ambigüedades e inconsistencias Endpoints: - POST /api/v1/predictions/feedback - Registrar resultado de ejecución real - GET /api/v1/predictions/metrics - Obtener métricas de accuracy (promedio global) - GET /api/v1/predictions/metrics/domain/:domain - Obtener métricas de un dominio específico - GET /api/v1/predictions/metrics/all-domains - Obtener métricas de todos los dominios - POST /api/v1/predictions/tune - Auto-tune thresholds - GET /api/v1/predictions/thresholds - Obtener thresholds aprendidos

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
cd predictions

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
