# llm_adapter

LLM Adapter - Adapter para migrar de Ollama a Candle Mistral Proporciona una interfaz compatible con OllamaClient pero usando Candle Mistral para inferencia local sin Ollama. 💡 INNOVACIÓN DISRUPTIVA: Migración gradual sin breaking changes - Drop-in replacement de OllamaClient - API compatible (métodos con misma firma) - Configuración transparente (Ollama vs Candle)

## Description

LLM Adapter - Adapter para migrar de Ollama a Candle Mistral Proporciona una interfaz compatible con OllamaClient pero usando Candle Mistral para inferencia local sin Ollama. 💡 INNOVACIÓN DISRUPTIVA: Migración gradual sin breaking changes - Drop-in replacement de OllamaClient - API compatible (métodos con misma firma) - Configuración transparente (Ollama vs Candle)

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
cd llm_adapter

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
