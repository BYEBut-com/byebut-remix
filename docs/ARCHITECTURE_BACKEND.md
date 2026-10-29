# Backend Architecture Documentation

## Overview

The ByeBut Remix backend is built with Node.js/Express, providing REST APIs, WebSocket support, and integration with the Rust sidecar for high-performance computations.

## Technology Stack

- **Runtime**: Node.js with TypeScript
- **Framework**: Express 4.21.2
- **Database**: PostgreSQL with connection pooling
- **Authentication**: JWT with Supabase integration
- **Security**: Helmet, CORS, rate limiting
- **Logging**: Structured logging with Winston
- **File Storage**: Cloudflare R2 (S3-compatible)

## Project Structure

````server/
├── index.ts              # Main server entry point
├── middleware/           # Express middleware
│   ├── auth.ts          # JWT authentication
│   ├── deviceAuth.ts    # Device authentication
│   ├── errorHandler.ts # Global error handling
│   ├── errorTracker.ts  # Error tracking
│   ├── metrics.ts       # Request metrics
│   ├── rateLimiter.ts   # Rate limiting
│   ├── requestLogger.ts # Request logging
│   └── validation.ts    # Request validation
├── routes/              # API route handlers
│   ├── auth.ts          # Authentication endpoints
│   ├── devices.ts       # Device management
│   ├── childDevices.ts  # Child device enforcement
│   ├── organizations.ts # Enterprise organizations
│   ├── payments.ts      # Payment processing
│   ├── swarm.ts         # Swarm intelligence
│   └── [other routes]
├── services/            # Business logic services
│   ├── dbPool.ts        # Database connection pool
│   ├── rustBridge.ts    # Rust sidecar integration
│   ├── deviceService.ts # Device management logic
│   ├── logger.ts        # Logging service
│   ├── secretManager.ts # Secret management
│   └── [other services]
├── repositories/        # Data access layer
│   ├── deviceRepository.ts
│   └── relaySessionRepository.ts
├── types/               # TypeScript type definitions
└── tests/               # Backend tests

```text
## Core Components

### Server Entry Point (index.ts)

**Purpose**: Main Express server with middleware and route configuration
**Lines**: 352
**Responsibilities**:

- Express app initialization
- Middleware configuration
- Route registration
- Error handling
- Graceful shutdown

**Key Features**:

- Security headers with Helmet
- CORS configuration
- Rate limiting
- Request logging and metrics
- Health check endpoints
- Rust sidecar integration

### Secret Manager (secretManager.ts)

**Purpose**: Centralized secret management with validation
**Lines**: 263
**Responsibilities**:

- Secret validation
- Secure secret generation
- Runtime secret access
- Configuration validation

**Key Features**:

- Cryptographically secure secret generation
- Secret validation on startup
- Required/optional secret handling
- Hash-based secret comparison

### Rust Bridge (rustBridge.ts)

**Purpose**: Integration with Rust sidecar for high-performance operations
**Lines**: 617
**Responsibilities**:

- HTTP communication with Rust sidecar
- CO2 calculations delegation
- Blind relay session management
- Health monitoring
- Metrics collection

**Key Features**:

- Automatic retry logic
- Timeout handling
- Metrics collection
- Circuit breaker pattern
- Graceful degradation

### Database Pool (dbPool.ts)

**Purpose**: PostgreSQL connection pool management
**Lines**: 155
**Responsibilities**:

- Connection pool configuration
- Query execution
- Transaction management
- Connection health monitoring

**Key Features**:

- Configurable pool size
- SSL support
- Automatic reconnection
- Query logging
- Transaction support

## Middleware Stack

### Security Middleware

1. **Helmet**: HTTP security headers
2. **CORS**: Cross-origin resource sharing
3. **Rate Limiting**: Request rate limiting per IP
4. **Request Validation**: Input validation with Zod

### Authentication Middleware

1. **requireAuth**: JWT validation for protected routes
2. **optionalAuth**: Optional JWT validation
3. **requireRole**: Role-based access control
4. **deviceAuth**: Device-specific authentication

### Monitoring Middleware

1. **Request Logger**: HTTP request logging
2. **Metrics Collector**: Request metrics and performance
3. **Error Tracker**: Error tracking and reporting

## API Routes

### Authentication Routes (`/api/auth`)

- `POST /register` - User registration
- `POST /login` - User login
- `POST /logout` - User logout
- `POST /refresh` - Token refresh
- `GET /me` - Current user info

### Device Routes (`/api/devices`)

- `GET /` - List devices
- `POST /` - Register device
- `GET /:id` - Get device details
- `PUT /:id` - Update device
- `DELETE /:id` - Delete device
- `POST /:id/pause` - Pause device
- `POST /:id/resume` - Resume device

### Child Device Routes (`/api/child-devices`)

- `POST /register` - Register child device
- `POST /link` - Link child device
- `POST /unlink` - Unlink child device
- `GET /` - List child devices
- `GET /:id/screen-time` - Get screen time data

### Organization Routes (`/api/organizations`)

- `GET /` - List organizations
- `POST /` - Create organization
- `GET /:id` - Get organization details
- `PUT /:id` - Update organization
- `DELETE /:id` - Delete organization
- `GET /:id/metrics` - Get organization metrics

### Swarm Routes (`/api/swarm`)

- `GET /decisions` - Get swarm decisions
- `POST /decisions/:id/approve` - Approve decision
- `POST /decisions/:id/feedback` - Submit feedback
- `GET /status` - Get swarm status

## Services Layer

### Device Service

**Purpose**: Business logic for device management
**Features**:

- Device lifecycle management
- Enforcement status tracking
- Heartbeat monitoring
- Command queue management

### Relay Service

**Purpose**: Blind relay session management
**Features**:

- Session creation and management
- Message relaying
- End-to-end encryption
- Session statistics

### CO2 Service

**Purpose**: Carbon footprint calculations
**Features**:

- Screen time to CO2 conversion
- Energy efficiency calculations
- Carbon credit tracking
- Environmental impact reporting

## Database Schema

### Key Tables

- `users` - User accounts and profiles
- `devices` - Device registration and status
- `child_devices` - Child device enforcement
- `organizations` - Enterprise organizations
- `relay_sessions` - Blind relay sessions
- `swarm_decisions` - Swarm AI decisions
- `carbon_credits` - Carbon credit tracking

## Security Architecture

### Authentication Flow

1. User authenticates with Supabase
2. Supabase returns JWT token
3. Client includes token in Authorization header
4. Backend validates token with Supabase
5. User info attached to request object

### Authorization

- Role-based access control (RBAC)
- Tenant isolation for multi-tenancy
- Device-specific permissions
- Admin-only endpoints

### Data Security

- Encryption at rest (PostgreSQL)
- Encryption in transit (TLS)
- Row-level security (RLS) via Supabase
- Input validation and sanitization
- SQL injection prevention

## Performance Optimization

### Database Optimization

- Connection pooling
- Query optimization
- Index usage
- Prepared statements
- Read replicas (future)

### Caching Strategy

- Response caching
- Database query caching
- Session caching
- CDN for static assets

### Load Balancing

- Horizontal scaling support
- Session management
- Health checks
- Graceful shutdown

## Monitoring & Observability

### Logging

- Structured JSON logging
- Log levels (error, warn, info, debug)
- Request/response logging
- Error stack traces

### Metrics

- Request count and duration
- Error rates
- Database query performance
- Rust sidecar metrics
- Memory and CPU usage

### Health Checks

- `/api/health` - Overall health
- `/api/health/r2` - R2 storage health
- `/api/metrics` - Detailed metrics

## Error Handling

### Error Types

- `ValidationError` - Input validation errors
- `AuthenticationError` - Auth failures
- `NotFoundError` - Resource not found
- `RateLimitError` - Rate limit exceeded
- `ServiceUnavailableError` - Service dependencies down

### Error Response Format

```json
{
  "error": "ERROR_CODE",
  "message": "Human-readable error message",
  "details": {},
  "timestamp": "2024-01-01T00:00:00Z"
}

```text
## Deployment

### Environment Variables

Required variables:

- `DATABASE_URL` - PostgreSQL connection string
- `JWT_SECRET` - JWT signing secret
- `SUPABASE_URL` - Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Supabase admin key
- `RUST_SIDECAR_URL` - Rust sidecar URL

Optional variables:

- `R2_ACCOUNT_ID` - Cloudflare R2 account
- `R2_ACCESS_KEY_ID` - R2 access key
- `R2_SECRET_ACCESS_KEY` - R2 secret key
- `MERCADOPAGO_ACCESS_TOKEN` - Mercado Pago token

### Build Process

```bash
npm run build        # TypeScript compilation
npm run dev:server  # Development server
npm start           # Production server

```text
### Scaling Considerations

- Stateless design for horizontal scaling
- Database connection pooling
- Session storage in Redis (future)
- Load balancer configuration
- Auto-scaling policies

## Troubleshooting

### Common Issues

**Database Connection Errors**

- Check DATABASE_URL format
- Verify database accessibility
- Check connection pool settings
- Review SSL configuration

**Rust Sidecar Unavailable**

- Check RUST_SIDECAR_URL
- Verify Rust service is running
- Review network connectivity
- Check sidecar health endpoint

**Authentication Failures**

- Verify JWT_SECRET configuration
- Check Supabase service status
- Validate token format
- Review clock synchronization

### Performance Issues

- Check database query performance
- Review slow query logs
- Analyze connection pool usage
- Monitor memory and CPU

## Development Guidelines

### Code Organization

- Separate business logic from route handlers
- Use services for complex operations
- Repository pattern for data access
- Middleware for cross-cutting concerns

### Error Handling

- Never expose sensitive information
- Use specific error types
- Log errors with context
- Provide meaningful error messages

### Security Best Practices

- Never trust client input
- Validate all data
- Use parameterized queries
- Implement rate limiting
- Keep dependencies updated

## Future Enhancements

### Planned Improvements

- [ ] Implement Redis for session caching
- [ ] Add GraphQL API support
- [ ] Implement WebSocket events
- [ ] Add API versioning
- [ ] Implement request signing
- [ ] Add distributed tracing
- [ ] Implement circuit breakers
- [ ] Add API documentation with Swagger
````
