# sidecar_mesh

Sidecar Mesh — Conexión entre todos los sidecars Rust ByeBut Este módulo implementa una malla de servicio que conecta: - rust-sidecar (port 8080) - Core SRC API - rust-autonomous-sidecar (port 8084) - Autonomous agents - rust-game-dev-sidecar (port 8090) - Game Dev SDK - rust-media-sidecar (port 8083) - Media generation - rust-prediction-sidecar (port 8087) - Predictions Funcionalidades: - Service Discovery automático - Health checks centralizados - Learning sync cross-sidecar - Failover automático - Load balancing inteligente

## Description

Sidecar Mesh — Conexión entre todos los sidecars Rust ByeBut Este módulo implementa una malla de servicio que conecta: - rust-sidecar (port 8080) - Core SRC API - rust-autonomous-sidecar (port 8084) - Autonomous agents - rust-game-dev-sidecar (port 8090) - Game Dev SDK - rust-media-sidecar (port 8083) - Media generation - rust-prediction-sidecar (port 8087) - Predictions Funcionalidades: - Service Discovery automático - Health checks centralizados - Learning sync cross-sidecar - Failover automático - Load balancing inteligente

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
cd sidecar_mesh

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
