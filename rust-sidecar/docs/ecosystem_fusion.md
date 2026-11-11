# ecosystem_fusion

Ecosystem Fusion API - Endpoints optimizados para el motor de fusión This module provides REST API endpoints for the Ecosystem Fusion Engine, which unifies Digital Wellbeing, Energy Savings, Carbon Marketplace, and $BYE Token. Endpoints: - POST /api/v1/ecosystem/fusion/action - Procesar acción sostenible (principal) - POST /api/v1/ecosystem/fusion/batch - Procesar batch de acciones - GET /api/v1/ecosystem/fusion/result/:id - Obtener resultado de fusión - GET /api/v1/ecosystem/fusion/impact/:user_id - Obtener impacto total usuario (con DB real) - POST /api/v1/ecosystem/fusion/price - Actualizar precio $BYE (admin) - GET /api/v1/ecosystem/fusion/price - Obtener precio actual $BYE - GET /api/v1/ecosystem/fusion/metrics - Métricas de accuracy del predictor - POST /api/v1/ecosystem/fusion/tune - Auto-tune thresholds (usar predictor)

## Description

Ecosystem Fusion API - Endpoints optimizados para el motor de fusión This module provides REST API endpoints for the Ecosystem Fusion Engine, which unifies Digital Wellbeing, Energy Savings, Carbon Marketplace, and $BYE Token. Endpoints: - POST /api/v1/ecosystem/fusion/action - Procesar acción sostenible (principal) - POST /api/v1/ecosystem/fusion/batch - Procesar batch de acciones - GET /api/v1/ecosystem/fusion/result/:id - Obtener resultado de fusión - GET /api/v1/ecosystem/fusion/impact/:user_id - Obtener impacto total usuario (con DB real) - POST /api/v1/ecosystem/fusion/price - Actualizar precio $BYE (admin) - GET /api/v1/ecosystem/fusion/price - Obtener precio actual $BYE - GET /api/v1/ecosystem/fusion/metrics - Métricas de accuracy del predictor - POST /api/v1/ecosystem/fusion/tune - Auto-tune thresholds (usar predictor)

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
cd ecosystem_fusion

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
