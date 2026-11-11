# main

ByeBut Sidecar - Main entry point This is the main binary that runs the Rust sidecar service. It provides REST API and WebSocket endpoints for blind relay and core features. Performance optimization applied: Optimize maintainability Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC

## Description

ByeBut Sidecar - Main entry point This is the main binary that runs the Rust sidecar service. It provides REST API and WebSocket endpoints for blind relay and core features. Performance optimization applied: Optimize maintainability Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC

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
cd main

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
