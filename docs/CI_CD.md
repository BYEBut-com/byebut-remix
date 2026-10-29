# CI/CD Pipeline Documentation

## 🔄 CI/CD Pipeline Strategy

### Pipeline Stages

1. **Lint & Type Check**
   - ESLint for code quality
   - TypeScript type checking
   - Runs on all branches

1. **Unit Tests**
   - Vitest unit tests
   - Coverage reporting with Codecov
   - Runs after lint passes

1. **E2E Tests**
   - Playwright E2E tests
   - Multi-browser testing
   - Uploads test results as artifacts

1. **Build**
   - Next.js production build
   - Uploads build artifacts
   - Runs after all tests pass

1. **Deploy to Staging**
   - Triggers on `develop` branch
   - Deploys to staging.byebut.com
   - Automatic deployment via Vercel

1. **Deploy to Production**
   - Triggers on `main` branch
   - Blue-green deployment via Vercel
   - Smoke tests after deployment
   - Creates GitHub release

## 🌊 Blue-Green Deployment Strategy

### How It Works

1. **Blue Environment** (Current Production)
   - Existing production deployment
   - Serving live traffic
   - Zero downtime

1. **Green Environment** (New Deployment)
   - New version deployed to Vercel
   - Tested with smoke tests
   - Not yet serving traffic

1. **Traffic Switch**
   - Vercel handles traffic routing
   - Automatic DNS propagation
   - Instant switch (zero downtime)

1. **Rollback Capability**
   - If smoke tests fail, rollback is instant
   - Previous version remains available
   - No data loss

### Benefits

- **Zero Downtime**: Users experience no interruption
- **Instant Rollback**: Can revert to previous version in seconds
- **Safe Deployments**: Smoke tests validate before traffic switch
- **Progressive Rollout**: Can gradually shift traffic if needed

## 🚀 Environments

### Development

- **Branch**: feature branches
- **URL**: Local development
- **Purpose**: Feature development and testing

### Staging

- **Branch**: `develop`
- **URL**: [https://staging.byebut.com](https://staging.byebut.com)
- **Purpose**: Pre-production testing
- **Deploy**: Automatic on push to develop

### Production

- **Branch**: `main`
- **URL**: [https://byebut.com](https://byebut.com)
- **Purpose**: Live production
- **Deploy**: Automatic on push to main (after tests)

## 🔐 Required Secrets

Configure these secrets in GitHub repository settings:

- `VERCEL_TOKEN`: Vercel authentication token
- `VERCEL_ORG_ID`: Vercel organization ID
- `VERCEL_PROJECT_ID`: Vercel project ID
- `CODECOV_TOKEN`: Codecov token for coverage (optional)
- `GITHUB_TOKEN`: GitHub token (automatically provided)

## 📊 Monitoring

### Pipeline Monitoring

- GitHub Actions dashboard
- Test results and coverage
- Build artifacts
- Deployment status

### Application Monitoring

- Sentry for error tracking
- PostHog for analytics
- Core Web Vitals monitoring
- uptime monitoring

## 🔄 Branch Strategy

````main (production)
  ↑
develop (staging)
  ↑
feature/* (development)

```text
### Workflow

1. Create feature branch from `develop`
2. Develop and test locally
3. Push to feature branch (runs CI)
4. Create PR to `develop` (runs full CI)
5. Merge to `develop` (deploys to staging)
6. Test on staging
7. Create PR to `main` (runs full CI)
8. Merge to `main` (deploys to production)

## 🚨 Rollback Procedure

### Automatic Rollback

- If smoke tests fail, deployment doesn't go live
- Previous version continues serving traffic

### Manual Rollback

1. Revert commit on `main`
2. Push revert
3. CI/CD pipeline runs
4. Previous version deploys automatically
5. Traffic switches back

### Emergency Rollback

1. Go to Vercel dashboard
2. Select previous deployment
3. Click "Promote to Production"
4. Traffic switches instantly
````
