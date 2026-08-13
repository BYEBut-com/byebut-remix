# Agent Development Guide - ByeBut Remix

## 🚀 Quick Start Commands

### Development
```bash
npm run dev:all              # Start both frontend and backend
npm run dev:server           # Backend only
npm run dev                  # Frontend only
```

### Testing
```bash
npm run test                 # Run unit tests
npm run test:e2e             # Run E2E tests with Playwright
npm run test:coverage        # Run tests with coverage
npm run test:ui              # Run tests with UI
```

### Migrations
```bash
npm run migrate:dunning        # FASE 1: Dunning Management
npm run migrate:upsell         # FASE 3: Upsell Prompts
npm run migrate:retention      # FASE 4: Retention Campaigns
npm run migrate:ab-testing     # FASE 5: A/B Testing
```

### Cron Jobs
```bash
npm run dunning:cron           # Process dunning management
npm run retention:cron         # Process retention campaigns
npm run verification:cron      # Clean up expired verification codes
npm run data-exports:cron      # Clean up expired data exports
```

### Health & Validation
```bash
npm run health:check           # Complete system health check
npm run validate:config        # Validate configuration
npm run validate:security      # Validate security features
```

### Database
```bash
node --import tsx server/scripts/executeMigrationsDirectly.ts  # Execute migrations directly
node --import tsx server/scripts/verifyMigrations.ts           # Verify migrations
```

## 📁 Project Structure

### Backend Services (server/services/)
- `dunningService.ts` - Payment retry and dunning management
- `upsellService.ts` - Contextual upsell prompts
- `retentionService.ts` - Churn prediction and retention campaigns
- `abTestingService.ts` - A/B testing framework
- `emailService.ts` - Email sending with SendGrid
- `mercadoPago.ts` - Mercado Pago payment integration
- `supabaseClient.ts` - Supabase client configuration

### Routes (server/routes/)
- `upsell.ts` - Upsell endpoints
- `abTesting.ts` - A/B testing public endpoints
- `admin/retention.ts` - Admin retention endpoints
- `admin/abTesting.ts` - Admin A/B testing endpoints
- `admin/subscriptions.ts` - Admin subscription management

### Migrations (migrations/)
- `create_dunning_states_table.sql` - Dunning and audit tables
- `create_upsell_tables.sql` - Upsell and usage tracking tables
- `create_retention_tables.sql` - Retention and engagement tables
- `create_ab_testing_tables.sql` - A/B testing tables
- `create_verification_codes_table.sql` - Verification codes for email/phone/2FA
- `create_data_exports_table.sql` - Data export requests (GDPR compliance)

### Scripts (server/scripts/)
- `completeHealthCheck.ts` - Complete system health check
- `validateConfig.ts` - Configuration validation
- `executeMigrationsDirectly.ts` - Direct migration execution
- `verifyMigrations.ts` - Migration verification
- `dunningCronJob.ts` - Dunning processing cron
- `retentionCronJob.ts` - Retention processing cron

## 🔧 Configuration

### Environment Variables (.env)
Required variables:
- `SUPABASE_URL` - Supabase project URL
- `SUPABASE_ANON_KEY` - Supabase anonymous key
- `JWT_SECRET` - JWT signing secret (min 32 characters)

Optional variables for full functionality:
- `SENDGRID_API_KEY` - SendGrid for emails
- `POSTHOG_API_KEY` - PostHog for analytics
- `GOOGLE_CLIENT_ID` - Google OAuth
- `MERCADO_PAGO_ACCESS_TOKEN` - Mercado Pago payments

### Database
- PostgreSQL via Supabase
- Connection via `DATABASE_URL` or individual DB_* variables
- Migrations must be executed manually or via scripts

## 🧪 Testing Guidelines

### Unit Tests
- Located in `server/services/*.test.ts`
- Use Vitest as test runner
- Mock external dependencies (Supabase, email services)

### Integration Tests
- Located in `server/tests/*.integ.test.ts`
- Test service integration with database
- Use test database when possible

### E2E Tests
- Located in `e2e/*.spec.ts`
- Use Playwright for browser testing
- Test complete user flows

## 🛡️ Security Guidelines

### Never Commit
- `.env` files with real credentials
- Hardcoded passwords or API keys
- Private keys or certificates

### Always Use
- Environment variables for sensitive data
- `.env.example` for documentation
- Input validation on all endpoints
- SQL parameterized queries

### Security Scripts
```bash
npm run validate:security      # Check security features
npm run validate:config        # Check configuration security
```

## 📊 Monitoring

### Health Check
```bash
npm run health:check
```
Checks:
- Database connection and migration tables
- Supabase API connectivity
- Service file existence
- Route file existence
- Environment variables

### Performance Monitoring
- Built-in performance monitor in `server/services/performanceMonitor.ts`
- Track API response times
- Monitor database query performance

## 🚨 Troubleshooting

### Database Connection Issues
1. Check `DATABASE_URL` in `.env`
2. Verify Supabase project is active
3. Run `npm run health:check` to diagnose
4. Check Supabase dashboard for status

### Migration Failures
1. Verify database credentials
2. Check if tables already exist
3. Run `node --import tsx server/scripts/verifyMigrations.ts`
4. Check Supabase SQL Editor for manual execution

### Service Not Starting
1. Check port availability (PORT, WS_PORT)
2. Verify all environment variables
3. Run `npm run validate:config`
4. Check logs for specific errors

### Email Not Sending
1. Verify `SENDGRID_API_KEY`
2. Check SendGrid dashboard for API status
3. Verify email templates exist
4. Check spam folder for test emails

## 📝 Development Workflow

1. **Setup**: Run `npm install` and configure `.env`
2. **Migrations**: Execute database migrations
3. **Validation**: Run `npm run validate:config`
4. **Health Check**: Run `npm run health:check`
5. **Development**: Start with `npm run dev:all`
6. **Testing**: Run `npm run test` before committing
7. **Security**: Run `npm run validate:security`

## 🎯 Current Implementation Status (Agosto 2026)

### ✅ Completed Phases
- **FASE 1**: Dunning Management (payment retries, notifications)
- **FASE 2**: Google OAuth (social login, simplified onboarding)
- **FASE 3**: Upsell Prompts (contextual triggers, usage limits)
- **FASE 4**: Retention Campaigns (churn prediction, email campaigns)
- **FASE 5**: A/B Testing Framework (experiments, analytics)
- **FASE 6**: Rust Sidecar (Swarm AI, Blind Relay, Curfew Engine)
- **FASE 7**: Deploy en Vercel (https://www.byebut.com)

### � Project Maturity
- **Overall Completion:** 54% (4/11 main features)
- **Production Ready:** Gamification, Data Export, Blind Relay, Rust Sidecar
- **Partial Implementation:** Local-First, E2E Encryption, Curfew, CO2 Tracking
- **Mock Data:** Quality Metrics (not implemented)

### ⚠️ Critical Gaps
- **Local-First Storage:** Currently cloud-only (Supabase)
- **E2E Encryption:** Uses development key (not production-ready)
- **Quality Metrics:** Promised but not implemented
- **Curfew Context:** Days of week only (no school calendar integration)

### �📋 Pending Tasks
- Configure Google OAuth in Supabase dashboard
- Configure SendGrid for email functionality
- Configure PostHog for analytics
- Implement real Local-First storage (IndexedDB/SQLite)
- Complete E2E encryption with production keys
- Implement quality metrics from scratch
- Remove mock data from CO2 tracking
- Set up production cron jobs
- Add comprehensive test coverage for new services

**📋 Ver auditoría completa:** [docs/AUDITORIA_PROMESAS_VS_REALIDAD_AGOSTO_2026.md](docs/AUDITORIA_PROMESAS_VS_REALIDAD_AGOSTO_2026.md)

## 🔗 Useful Links

- Supabase Dashboard: https://supabase.com
- SendGrid Dashboard: https://sendgrid.com
- PostHog Dashboard: https://posthog.com
- Google Cloud Console: https://console.cloud.google.com

## 📞 Support

For issues with:
- **Database**: Check Supabase dashboard and logs
- **Payments**: Check Mercado Pago dashboard
- **Email**: Check SendGrid dashboard and activity
- **Analytics**: Check PostHog dashboard

## 🔄 Continuous Improvement

### Regular Tasks
- Run `npm audit` for security vulnerabilities
- Run `npm run health:check` weekly
- Review and update dependencies monthly
- Check logs for errors and warnings

### Performance Optimization
- Monitor database query performance
- Review API response times
- Optimize slow endpoints
- Cache frequently accessed data