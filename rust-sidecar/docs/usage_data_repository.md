# usage_data_repository

Usage Data Repository for SentimentAgent This module provides access to screen time and app usage data for burnout calculation. It implements caching to avoid hitting the database on every dispatch.

## Description

Usage Data Repository for SentimentAgent This module provides access to screen time and app usage data for burnout calculation. It implements caching to avoid hitting the database on every dispatch.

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
cd usage_data_repository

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
