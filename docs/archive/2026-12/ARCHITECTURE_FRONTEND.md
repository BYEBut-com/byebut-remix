> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Frontend Architecture Documentation

## Overview

The ByeBut Remix frontend is built with React 19, TypeScript, and Vite, following a component-based architecture with clear separation of concerns.

## Technology Stack

- **Framework**: React 19 with TypeScript
- **Build Tool**: Vite 6.2.3
- **Routing**: React Router DOM 7.18.2
- **State Management**: React hooks + Context API
- **UI Framework**: Tailwind CSS 4.1.14
- **Icons**: Lucide React
- **Charts**: Recharts 3.9.2
- **Authentication**: Supabase Auth
- **API Client**: Custom axios-based client with retry logic

## Project Structure

````src/
├── components/          # React components
│   ├── layout/         # Layout components (Navigation, Router)
│   ├── dashboard/      # Dashboard-specific components
│   ├── curfew/         # Curfew management components
│   ├── auth/           # Authentication components
│   ├── brand/          # Brand components (Logo)
│   └── ui/             # Reusable UI components
├── hooks/              # Custom React hooks
├── lib/                # Utility libraries
│   ├── api.ts          # API client
│   ├── supabase.ts     # Supabase client
│   ├── websocketClient.ts  # WebSocket client
│   └── crypto/         # Cryptography utilities
├── data/               # Static data and i18n
├── types/              # TypeScript type definitions
└── test/               # Test utilities

```text
## Core Components

### App.tsx (Refactored)

**Purpose**: Main application component with routing and global state
**Lines**: 197 (reduced from 747)
**Responsibilities**:

- Global authentication state
- Theme management (light/dark mode)
- Internationalization (i18n)
- WebSocket connection management
- Service Worker integration

**Key Features**:

- Lazy loading of route components
- Automatic theme detection
- Real-time updates via WebSocket
- Service Worker backend URL configuration

### AppNavigation.tsx

**Purpose**: Main navigation component with responsive design
**Lines**: 272
**Responsibilities**:

- Desktop and mobile navigation
- Language and currency selection
- Authentication-aware menu items
- Route navigation

**Key Features**:

- Responsive design with mobile menu
- Authentication state awareness
- Internationalization support
- Active route highlighting

### FamilyDashboard.tsx (Refactored)

**Purpose**: Main family dashboard for device management
**Lines**: 331 (reduced from 955)
**Responsibilities**:

- Device list management
- Child device monitoring
- Activity logging
- Swarm decision integration
- Connectivity alerts

**Key Features**:

- Real-time device status
- Swarm intelligence integration
- GDPR compliance tools
- Native setup guidance

## Custom Hooks

### useAuth

**Purpose**: Authentication state management with Supabase
**Location**: `src/hooks/useAuth.ts`
**Features**:

- Session management
- User login/logout
- Token refresh
- Authentication state persistence

### useDeviceManager

**Purpose**: Device management logic
**Location**: `src/components/dashboard/DeviceManager.ts`
**Features**:

- Device listing
- Pause/resume functionality
- Error handling
- Refresh logic

### useChildDeviceManager

**Purpose**: Child device management for enforcement
**Location**: `src/components/dashboard/ChildDeviceManager.ts`
**Features**:

- Child device linking
- Screen time tracking
- Device unlinking
- Native setup status

### useConnectivityManager

**Purpose**: Connectivity monitoring and alerts
**Location**: `src/components/dashboard/ConnectivityManager.ts`
**Features**:

- Heartbeat polling
- Offline detection
- Alert generation
- Sidecar status tracking

## API Client

### Centralized API Client

**Location**: `src/lib/api.ts`
**Features**:

- Automatic token attachment
- Request retry logic with exponential backoff
- Timeout handling
- Token refresh on 401 errors
- Request logging and metrics

**API Modules**:

- `devicesApi` - Device management
- `childDevicesApi` - Child device enforcement
- `organizationsApi` - Enterprise organization management
- `carbonApi` - Carbon credentials and ESG
- `swarmApi` - Swarm intelligence
- `paymentsApi` - Payment processing

## State Management Strategy

### Current Approach

- **Component State**: useState for local component state
- **Custom Hooks**: Encapsulated business logic
- **Context API**: Global authentication state
- **Server State**: API client with caching

### Future Improvements

- Consider React Query for server state management
- Implement Zustand for complex global state
- Add proper state persistence

## Performance Optimizations

### Code Splitting

- Lazy loading of route components
- Manual chunks for vendor libraries
- Dynamic imports for heavy components

### Bundle Optimization

- Vite build optimization
- Tree shaking
- Minification
- Chunk size warnings

### Runtime Performance

- Memoization with React.memo
- useCallback for event handlers
- useMemo for expensive computations
- Virtual scrolling for long lists

## Security Considerations

### Authentication

- JWT token validation
- Automatic token refresh
- Secure token storage
- CSRF protection

### Data Security

- Encrypted WebSocket communication
- Secure API communication
- Input validation
- XSS prevention

### Best Practices

- No hardcoded secrets
- Environment variable validation
- Secure HTTP headers
- Content Security Policy

## Testing Strategy

### Unit Tests

- Component testing with React Testing Library
- Hook testing with @testing-library/react-hooks
- Utility function testing
- API client mocking

### Integration Tests

- API integration testing
- WebSocket integration testing
- Authentication flow testing

### E2E Tests

- Playwright for end-to-end testing
- Critical user flows
- Cross-browser testing

## Internationalization

### Supported Languages

- Spanish (es)
- English (en)
- Portuguese (pt)

### Implementation

- Centralized translation files
- Language switcher component
- Currency conversion
- Date/time localization

## Accessibility

### ARIA Compliance

- Semantic HTML
- ARIA labels
- Keyboard navigation
- Screen reader support

### Visual Accessibility

- Color contrast ratios
- Focus indicators
- Text scaling
- High contrast mode support

## Deployment

### Build Process

```bash
npm run build        # Production build
npm run preview      # Preview production build

```text
### Environment Variables

Required environment variables:

- `VITE_API_URL` - Backend API URL
- `VITE_SUPABASE_URL` - Supabase project URL
- `VITE_SUPABASE_PUBLISHABLE_KEY` - Supabase anon key
- `VITE_WS_URL` - WebSocket URL (optional)

### Performance Targets

- First Contentful Paint: < 1.5s
- Time to Interactive: < 3.5s
- Bundle Size: < 500KB (gzipped)
- Lighthouse Score: > 90

## Troubleshooting

### Common Issues

**Build Failures**

- Check TypeScript errors: `npm run lint`
- Verify environment variables
- Clear node_modules and reinstall

**Runtime Errors**

- Check browser console for errors
- Verify API connectivity
- Check WebSocket connection status
- Validate authentication tokens

**Performance Issues**

- Check bundle size in build output
- Analyze component render cycles
- Verify API response times
- Check for memory leaks

## Development Guidelines

### Component Design

- Keep components under 300 lines
- Single responsibility principle
- Proper TypeScript typing
- Meaningful component names

### Code Style

- Follow ESLint rules
- Use Prettier for formatting
- Write meaningful comments
- Follow naming conventions

### Git Workflow

- Feature branches for new features
- Descriptive commit messages
- Code review required
- Automated testing before merge

## Future Enhancements

### Planned Improvements

- [ ] Implement React Query for server state
- [ ] Add proper error boundaries
- [ ] Implement service worker caching
- [ ] Add performance monitoring
- [ ] Implement A/B testing framework
- [ ] Add analytics integration
- [ ] Implement feature flags
- [ ] Add accessibility audit tools
````
