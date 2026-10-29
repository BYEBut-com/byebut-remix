# Rust Sidecar Architecture Documentation

## Overview

The Rust sidecar provides high-performance computation, real-time processing, and autonomous agent capabilities for the ByeBut platform. Built with Actix-web and Tokio for maximum performance and reliability.

## Intelligence and IDE Flow

The maintained intelligence path is registered in `src/main.rs` and uses separate engines
with different responsibilities:

- `modules/imperial_intelligence_engine.rs` scans the repository and produces optimization
  opportunities.

- `modules/prediction_engine.rs` converts code or market opportunities into persisted
  optimization predictions exposed by `api/imperial_intelligence.rs`.

- `modules/technology_fusion_engine.rs` exposes technology and niche fusion analysis.
- `extraordinary/intelligence_core.rs` orchestrates UI/UX insights through RAG and the
  `extraordinary/prediction_engine.rs` behavioral predictor.

- `autonomous/agent_runtime.rs` receives prediction handoffs and builds execution plans;
  the IDE surface is implemented in `landing-next/src/components/ide/IDEDashboard.tsx`.

These prediction engines are intentionally not interchangeable: the module-level engine
handles optimization opportunities, while the extraordinary engine predicts user actions.
The code and market prediction endpoint honors its `limit` request parameter and returns an
empty result when no opportunities have been generated yet.

## Technology Stack

- **Language**: Rust (Edition 2021)
- **Web Framework**: Actix-web 4.4
- **Async Runtime**: Tokio 1.35
- **Database**: SQLx 0.7 (PostgreSQL)
- **Serialization**: Serde 1.0
- **Logging**: tracing-subscriber
- **Cryptography**: ring 0.17, ed25519-dalek 2.1

## Project Structure

````rust-sidecar/
├── src/
│   ├── main.rs              # Binary entry point
│   ├── lib.rs               # Library root
│   ├── api/                 # REST API endpoints
│   │   ├── mod.rs
│   │   ├── health.rs        # Health check endpoints
│   │   ├── curfew.rs        # Curfew management
│   │   ├── co2.rs           # CO2 calculations
│   │   ├── swarm.rs         # Swarm intelligence
│   │   └── agent.rs         # Agent commands
│   ├── modules/             # Core business logic
│   │   ├── mod.rs
│   │   ├── curfew_engine.rs # Curfew enforcement engine
│   │   ├── habit_tracker.rs # Habit validation
│   │   ├── xp_calculator.rs # Gamification logic
│   │   ├── co2_tracker.rs   # Carbon footprint tracking
│   │   └── policy_validator.rs # Policy validation
│   ├── swarm/               # Multi-agent system
│   │   ├── mod.rs
│   │   ├── orchestrator.rs  # Swarm coordination
│   │   ├── agents/          # Specialized agents
│   │   ├── message_bus.rs   # Agent communication
│   │   └── database.rs      # Swarm data persistence
│   ├── autonomous/         # Self-improvement system
│   │   ├── mod.rs
│   │   ├── decision_engine.rs # AI decision making
│   │   ├── file_watcher.rs  # Codebase monitoring
│   │   └── self_reflection.rs # Self-analysis
│   ├── extraordinary/        # Advanced AI capabilities
│   │   ├── mod.rs
│   │   ├── intelligence_core.rs # Central AI system
│   │   └── creativity_engine.rs # Creative problem solving
│   ├── llm_integration/     # LLM API integration
│   │   ├── mod.rs
│   │   ├── llm_client.rs    # LLM API client
│   │   └── rag_system.rs    # Retrieval-augmented generation
│   └── agent_interface/     # Agent command interface
│       ├── mod.rs
│       ├── cli.rs           # Command-line interface
│       └── rest_api.rs      # REST API for agents
├── agent/                   # Device agent implementation
│   ├── main.rs
│   ├── core.rs
│   ├── enforcement.rs
│   └── platform/
└── benches/                  # Performance benchmarks

```text
## Core Modules

### Curfew Engine (curfew_engine.rs)

**Purpose**: Time-based device restriction enforcement
**Responsibilities**:

- Curfew rule validation
- Time zone handling
- Grace period management
- Exception handling

**Key Features**:

- Configurable time windows
- Time zone support with chrono-tz
- Recurring schedules
- Temporary overrides
- Performance benchmarks

### Habit Tracker (habit_tracker.rs)

**Purpose**: Habit validation and streak calculation
**Responsibilities**:

- Habit completion validation
- Streak calculation
- Motivation scoring
- Progress tracking

**Key Features**:

- Flexible habit definition
- Daily/weekly/habitual habits
- Streak preservation
- Motivation decay

### XP Calculator (xp_calculator.rs)

**Purpose**: Gamification points calculation
**Responsibilities**:

- XP award calculation
- Level progression
- Achievement tracking
- Leaderboard scoring

**Key Features**:

- Configurable XP formulas
- Multiplier system
- Level thresholds
- Badge system

### CO2 Tracker (co2_tracker.rs)

**Purpose**: Environmental impact calculation
**Responsibilities**:

- Screen time to CO2 conversion
- Energy efficiency modeling
- Carbon credit calculation
- Environmental reporting

**Key Features**:

- Device-specific factors
- Regional energy grids
- Real-time calculation
- Audit trail

## Swarm Intelligence System

### Architecture

The swarm system implements a multi-agent architecture where specialized agents collaborate to solve complex problems.

### Agent Types

#### CurfewAgent

**Purpose**: Manages curfew-related decisions
**Responsibilities**:

- Curfew violation detection
- Automatic adjustments
- Parent notification
- Exception handling

#### CO2Agent

**Purpose**: Environmental impact optimization
**Responsibilities**:

- CO2 calculation
- Green recommendations
- Carbon credit tracking
- Sustainability reporting

#### SecurityAgent

**Purpose**: Security monitoring and threat detection
**Responsibilities**:

- Anomaly detection
- Threat assessment
- Automatic response
- Security auditing

#### LearningAgent

**Purpose**: Continuous learning and improvement
**Responsibilities**:

- Pattern recognition
- Behavior analysis
- Prediction modeling
- Knowledge retention

#### RelayAgent

**Purpose**: Blind relay message management
**Responsibilities**:

- Message routing
- Encryption management
- Delivery confirmation
- Queue management

### Message Bus

**Purpose**: Inter-agent communication
**Features**:

- Pub/sub messaging
- Message queuing
- Priority handling
- Dead letter queue

### Orchestrator

**Purpose**: Agent coordination and decision aggregation
**Features**:

- Agent lifecycle management
- Decision aggregation
- Conflict resolution
- Performance monitoring

## Autonomous System

### Decision Engine

**Purpose**: AI-powered decision making
**Features**:

- Tree-of-thought reasoning
- Context awareness
- Multi-criteria decision making
- Explainable AI

### Self-Reflection

**Purpose**: System self-analysis and improvement
**Features**:

- Performance analysis
- Error pattern recognition
- Optimization suggestions
- Self-healing

### Code Evolution

**Purpose**: Automated code improvement
**Features**:

- Bug detection
- Performance optimization
- Refactoring suggestions
- Security scanning

## API Endpoints

### Health Endpoints

- `GET /api/health` - Health check
- `GET /api/health/rust` - Rust-specific health

### Curfew Endpoints

- `POST /api/curfew/validate` - Validate curfew rule
- `GET /api/curfew/status/:device_id` - Get curfew status
- `POST /api/curfew/override` - Temporary override

### CO2 Endpoints

- `POST /api/co2/calculate` - Calculate CO2 savings
- `GET /api/co2/impact/:device_id` - Get environmental impact
- `POST /api/co2/report` - Generate CO2 report

### Swarm Endpoints

- `GET /api/swarm/status` - Swarm system status
- `POST /api/swarm/decisions` - Request swarm decision
- `GET /api/swarm/agents` - List active agents

### Agent Endpoints

- `POST /api/agent/command` - Execute agent command
- `GET /api/agent/status` - Get agent status
- `POST /api/agent/insight` - Request agent insight

## Performance Characteristics

### Benchmarks

- **Curfew validation**: < 1ms per request
- **CO2 calculation**: < 5ms per request
- **Swarm decision**: < 100ms per decision
- **Message routing**: < 10ms per message

### Memory Usage

- **Base memory**: ~50MB
- **Per-agent overhead**: ~5MB
- **Message queue**: ~10MB per 1000 messages

### Concurrency

- **Max concurrent requests**: 10,000+
- **Agent parallelism**: Unlimited (Tokio)
- **Database pool**: 10 connections

## Security Architecture

### Authentication

- JWT token validation
- Service-to-service authentication
- Device authentication
- Rate limiting per client

### Encryption

- End-to-end encryption for relay
- TLS for all HTTP communication
- Database encryption at rest
- Secure key storage

### Access Control

- Role-based permissions
- Resource-level authorization
- Device-specific access
- Admin override capabilities

## Configuration

### Environment Variables

Required:

- `DATABASE_URL` - PostgreSQL connection string
- `JWT_SECRET` - JWT signing secret
- `HOST` - Server host (default: 127.0.0.1)
- `PORT` - Server port (default: 8080)

Optional:

- `RUST_LOG` - Logging level (default: info)
- `SENTRY_DSN` - Error tracking DSN
- `LLM_API_KEY` - LLM service API key

### Build Profiles

- **dev**: Fast compilation, debug symbols
- **release**: Optimized, stripped binary
- **bench**: Benchmark-optimized

## Deployment

### Build Process

```bash
cargo build --release    # Optimized release build
cargo test              # Run tests
cargo bench             # Run benchmarks

```text
### Running

```bash
# Development

cargo run

# Production

./target/release/byebut-sidecar

# With environment file

dotenv cargo run --release

```text
### Docker Deployment

```dockerfile
FROM rust:1.75 as builder
WORKDIR /app
COPY . .
RUN cargo build --release

FROM debian:bookworm-slim
COPY --from=builder /app/target/release/byebut-sidecar /usr/local/bin/
CMD ["byebut-sidecar"]

```text
## Monitoring

### Metrics

- Request duration and count
- Agent decision latency
- Database query performance
- Memory and CPU usage
- Error rates

### Logging

- Structured JSON logging
- Request/response logging
- Agent decision logging
- Error stack traces

### Health Checks

- Service availability
- Database connectivity
- Agent health status
- Memory usage

## Development Guidelines

### Code Organization

- Module-based architecture
- Clear separation of concerns
- Trait-based abstractions
- Error handling with Result types

### Performance

- Avoid allocations in hot paths
- Use efficient data structures
- Profile before optimizing
- Benchmark critical paths

### Testing

- Unit tests for all functions
- Integration tests for API endpoints
- Property-based testing with proptest
- Benchmark tests for performance

## Future Enhancements

### Planned Improvements

- [ ] Add GraphQL API support
- [ ] Implement gRPC for agent communication
- [ ] Add WebAssembly support
- [ ] Implement federation for multi-instance
- [ ] Add GPU acceleration for ML
- [ ] Implement edge deployment
- [ ] Add automated scaling
- [ ] Implement disaster recovery
````
