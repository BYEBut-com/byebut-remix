# Configuración Vercel Multi-Tenant para ByeBut

## Resumen de Configuración Wildcard Subdomains

Esta configuración permite que los 8 productos del ecosistema ByeBut funcionen con sus propios subdominios:

- `familydigital.byebut.com` → Landing familias
- `school.byebut.com` → Landing educación
- `enterprise.byebut.com` → Landing enterprise con ESG
- `government.byebut.com` → Landing gobierno
- `healthcare.byebut.com` → Landing healthcare
- `casino.byebut.com` → Landing casino eco-dimming
- `retail.byebut.com` → Landing retail
- `office.byebut.com` → Landing productividad office

## Configuración en Panel Vercel

### 1. Dominio Principal

- Agregar dominio principal: `byebut.com`
- Configurar DNS records según instrucciones de Vercel

### 2. Wildcard Subdomains

- En Settings → Domains → byebut.com
- Agregar wildcard: `*.byebut.com`
- Vercel generará DNS records para el wildcard

### 3. DNS Records Configurados

````CNAME *.byebut.com    →    cname.vercel-dns.com
CNAME    byebut.com      →    cname.vercel-dns.com

```text
### 4. Environment Variables por Producto

Variables críticas para multi-tenant:

```bash
NEXT_PUBLIC_RUST_SIDECAR_URL=[https://rust-sidecar.byebut.com](https://rust-sidecar.byebut.com)
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_supabase_anon_key
DATABASE_URL=your_database_url

```text
## Integración con Rust Sidecar

### Flujo de Solicitud Multi-Tenant

1. Usuario accede: `enterprise.byebut.com`
2. Vercel routing → Next.js middleware
3. Middleware detecta subdominio → Extrae "enterprise"
4. Middleware consulta Rust Sidecar: `GET /api/multi-product/resolve-tenant`
5. Rust Sidecar (Tenant Router) responde con tenant info + branding
6. Next.js renderiza landing `/enterprise` con headers de contexto
7. Headers disponibles en componentes: `x-tenant-id`, `x-product-type`, `x-brand-color`

### Rust Sidecar Endpoints Críticos

- `GET /api/multi-product/resolve-tenant` - Resuelve tenant por hostname
- `POST /api/multi-product/custom-domain` - Registra dominios personalizados
- Tenant Router en: `rust-sidecar/src/modules/tenant_router.rs`

## Testing Local de Subdominios

### Opción 1: /etc/hosts (Desarrollo)

```bash
# Agregar a /etc/hosts

127.0.0.1 familydigital.localhost
127.0.0.1 school.localhost
127.0.0.1 enterprise.localhost
127.0.0.1 government.localhost
127.0.0.1 healthcare.localhost
127.0.0.1 casino.localhost
127.0.0.1 retail.localhost
127.0.0.1 office.localhost

```text
### Opción 2: ngrok (Testing Externo)

```bash
ngrok http --domain=enterprise.byebut.ngrok-free.app 3000

```text
## Deploy Multi-Región

### Configuración Actual

- Región primaria: `iad1` (US East)
- Latencia global optimizada por Vercel Edge Network

### Consideraciones Rust Sidecar

- Rust Sidecar debe estar accesible globalmente
- Considerar CDN o múltiples regiones para Rust Sidecar
- WebSocket connections: mantener en región cercana al usuario

## Monitorización Multi-Tenant

### Métricas Clave

- Tráfico por subdominio/producto
- Latencia de resolución de tenant (Rust Sidecar)
- Tasa de cache hits en middleware
- Conversiones por vertical de producto

### Logs

- Vercel logs por subdominio
- Rust Sidecar logs de tenant resolution
- Error tracking específico por producto

## Security Considerations

### Tenant Isolation

- RLS policies en Supabase por organization_id
- Headers de tenant validados en cada request
- Custom domains validados contra whitelist

### Rate Limiting

- Rate limiting por tenant (no global)
- Protección contra abuso de wildcard subdomains
- Circuit breakers para Rust Sidecar calls

## Rolling Strategy

### Fase 1: Landing Principal Actualizada ✅

- Sección EcosystemShowcase agregada
- 8 productos visibles con navegación
- Carbon Footprint/ESG destacado

### Fase 2: Landings Específicas ✅

- 5 nuevas landings creadas
- Middleware routing configurado
- Conexión Rust Sidecar activa

### Fase 3: Vercel Wildcard Domains (Próximo)

- Configurar wildcard en panel Vercel
- Testing de subdominios en production
- Monitorización de routing

### Fase 4: Custom Domains (Enterprise)

- API para custom domains por tenant
- Validación DNS para cada custom domain
- Branding personalizado por tenant

## Troubleshooting

### Subdominio no funciona

1. Verificar DNS records propagados
2. Check Vercel logs de routing
3. Validar middleware extractSubdomain()
4. Test Rust Sidecar tenant resolution

### Tenant info no disponible

1. Verificar Rust Sidecar está running
2. Check connection string: `NEXT_PUBLIC_RUST_SIDECAR_URL`
3. Validar tenant exists in Rust Sidecar config
4. Check cache TTL (5 minutos default)

### Landing incorrecta para subdominio

1. Verificar SUBDOMAIN_TO_ROUTE mapping
2. Check redirect logic en middleware
3. Validar landing page exists
4. Test pathname matching logic

## Powered by Rust Sidecar

Esta configuración multi-tenant es posible gracias al poder de Rust Sidecar:

- **Tenant Router**: Sistema de routing por subdominios en Rust
- **Performance**: >50.000 evals/seg para tenant resolution
- **Security**: Zero-Knowledge encryption para tenant data
- **Reliability**: Tokio runtime para concurrent tenant requests
- **Local-First**: Tenant config cached localmente, fallback seguro

## References

- Middleware: `landing-next/middleware.ts`
- Tenant Router: `rust-sidecar/src/modules/tenant_router.rs`
- Design Constants: `landing-next/src/lib/design-constants.ts`
- Vercel Config: `landing-next/vercel.json`
````
