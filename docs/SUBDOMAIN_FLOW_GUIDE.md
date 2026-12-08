# Flujo Completo de Subdominios - Sistema Multi-Tenant ByeBut

## Arquitectura del Sistema Multi-Tenant

El sistema de subdominios de ByeBut está diseñado como una arquitectura distribuida donde **Rust Sidecar** actúa como el cerebro de routing inteligente, mientras Next.js maneja la presentación y Vercel provee la infraestructura global.

````Usuario → Vercel Edge → Next.js Middleware → Rust Sidecar (Tenant Router) → Landing Específica

```text
## Flujo Detallado de Solicitud

### Escenario: Usuario accede a `enterprise.byebut.com`

#### 1. Resolución DNS

```enterprise.byebut.com → Vercel Edge Network (us-east-1)

```text
- DNS CNAME: `*.byebut.com` → `cname.vercel-dns.com`
- Vercel Edge routing hacia el deployment Next.js

#### 2. Next.js Middleware Intercept

**Archivo**: `landing-next/middleware.ts`

```typescript
// Extract subdomain from hostname
const subdomain = extractSubdomain(hostname); // "enterprise"

// Check if subdomain exists in mapping
if (subdomain && SUBDOMAIN_TO_PRODUCT[subdomain]) {
  const productType = SUBDOMAIN_TO_PRODUCT[subdomain]; // "enterprise_corporate"
  const targetRoute = SUBDOMAIN_TO_ROUTE[subdomain]; // "/enterprise"

  // Redirect to specific landing if on root path
  if (pathname === '/') {
    return NextResponse.redirect(targetRoute);
  }

  // Resolve tenant info from Rust Sidecar
  const tenantInfo = await resolveTenantInfo(hostname, subdomain);

  // Add context headers for pages
  response.headers.set('x-tenant-id', tenantInfo.tenant_id);
  response.headers.set('x-product-type', productType);
  response.headers.set('x-brand-color', tenantInfo.branding.primary_color);
}

```text
#### 3. Rust Sidecar Tenant Resolution

**Archivo**: `rust-sidecar/src/modules/tenant_router.rs`

```rust
pub fn resolve_tenant(&self, hostname: &str) -> TenantRouterResult<TenantInfo> {
    // Extract subdomain: "enterprise" from "enterprise.byebut.com"
    let subdomain = self.extract_subdomain(hostname)?;

    // Get mapping from in-memory HashMap
    let mapping = self.subdomain_mappings.read()
        .get(&subdomain)
        .ok_or_else( || TenantRouterError::ProductNotConfigured(subdomain.clone()))?;

    // Get tenant configuration
    let tenant_info = self.tenant_configs.read()
        .get(&mapping.tenant_id)
        .ok_or_else( || TenantRouterError::ProductNotConfigured(mapping.tenant_id.clone()))?;

    Ok(tenant_info.clone())
}

```text
**Tenant Info Response**:

```json
{
  "tenant_id": "enterprise_default",
  "product_type": "EnterpriseCorporate",
  "organization_id": "org_enterprise_default",
  "branding": {
    "company_name": "ByeBut Enterprise",
    "logo_url": null,
    "primary_color": "#8B5CF6",
    "secondary_color": "#6D28D9",
    "custom_css": null
  },
  "configuration": {
    "features_enabled": [
      "employee_wellbeing",
      "esg_reporting",
      "productivity_analytics",
      "security_management"
    ],
    "max_users": 10000,
    "storage_mode": "cloud",
    "api_rate_limit": 1000,
    "custom_integrations": ["slack", "teams", "okta"]
  }
}

```text
#### 4. Next.js Landing Render

**Archivo**: `landing-next/src/app/enterprise/page.tsx`

El componente de landing puede acceder a los headers de contexto:

```typescript
// Headers disponibles en request
const tenantId = headers.get('x-tenant-id');
const productType = headers.get('x-product-type');
const brandColor = headers.get('x-brand-color');

```text
#### 5. Ecosistema Showcased

**Archivo**: `landing-next/src/components/sections/EcosystemShowcase.tsx`

La sección de ecosistema muestra los 8 productos con navegación a sus landings específicas, destacando Carbon Footprint/ESG como producto enterprise.

## Testing Local de Subdominios

### Método 1: /etc/hosts (Windows/Linux/Mac)

**Para Windows**: `C:\Windows\System32\drivers\etc\hosts`
**Para Linux/Mac**: `/etc/hosts`

```bash
# Agregar estas líneas para testing local

127.0.0.1 familydigital.localhost
127.0.0.1 school.localhost
127.0.0.1 enterprise.localhost
127.0.0.1 government.localhost
127.0.0.1 healthcare.localhost
127.0.0.1 casino.localhost
127.0.0.1 retail.localhost
127.0.0.1 office.localhost

```text
**Test commands**:

```bash
# Iniciar Next.js development server

cd landing-next
npm run dev

# Acceder a los subdominios en browser
# [http://familydigital.localhost:3100](http://familydigital.localhost:3100) → Debería redirigir a /families
# [http://enterprise.localhost:3100](http://enterprise.localhost:3100) → Debería redirigir a /enterprise
# [http://school.localhost:3100](http://school.localhost:3100) → Debería redirigir a /schools

```text
### Método 2: nginx Reverse Proxy (Avanzado)

**nginx.conf**:

```nginx
server {
    listen 80;
    server_name *.localhost;

    location / {
        proxy_pass [http://localhost:3100;](http://localhost:3100;)
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}

```text
### Método 3: Chrome DevTools Override

1. DevTools → More tools → Network conditions
2. Agregar dominio: `enterprise.localhost` → `127.0.0.1`
3. Navegar a `[http://enterprise.localhost:3100`](http://enterprise.localhost:3100`)

## Testing Production Subdominios

### Pre-Deployment Checklist

1. **DNS Configuration**:
   - [ ] Wildcard CNAME configurado: `*.byebut.com`
   - [ ] DNS propagado (check con `dig *.byebut.com`)
   - [ ] SSL certificates generados por Vercel

1. **Vercel Configuration**:
   - [ ] vercel.json configurado con rewrites
   - [ ] Environment variables seteadas
   - [ ] Deployment exitoso

1. **Rust Sidecar**:
   - [ ] Tenant Router running en producción
   - [ ] API endpoint accesible: `/api/multi-product/resolve-tenant`
   - [ ] Tenant configs cargadas correctamente

1. **Next.js Middleware**:
   - [ ] SUBDOMAIN_TO_PRODUCT mapping correcto
   - [ ] SUBDOMAIN_TO_ROUTE mapping correcto
   - [ ] Cache TTL configurado (5 minutos)

### Testing Script

```bash
#!/bin/bash
# test_subdomains.sh

SUBDOMAINS=("familydigital" "school" "enterprise" "government" "healthcare" "casino" "retail" "office")
BASE_URL="[https://byebut.com"](https://byebut.com")

for subdomain in "${SUBDOMAINS[@]}"; do
    echo "Testing $subdomain.byebut.com..."
    curl -I "[https://$subdomain.byebut.com"](https://$subdomain.byebut.com") | head -n 1
    sleep 1
done

```text
## Flujo de Usuario Completo

### Caso 1: Usuario Enterprise buscando ESG

1. **Descubrimiento**: Usuario ve landing principal → sección EcosystemShowcase
2. **Interés**: Click en "Enterprise" → navegación a `/enterprise`
3. **Subdominio directo**: Usuario accede `enterprise.byebut.com`
4. **Middleware routing**: Detecta subdominio "enterprise" → redirige a `/enterprise`
5. **Tenant resolution**: Consulta Rust Sidecar → obtiene config enterprise
6. **Landing personalizada**: Renderiza landing con branding enterprise
7. **CTA Enterprise**: Click en "Solicitar Demo Enterprise" → formulario contacto
8. **Lead cualificado**: Lead capturado con contexto enterprise

### Caso 2: Usuario Familias buscando Control Parental

1. **Landing principal**: Usuario accede `byebut.com`
2. **Hero section**: Ve "Cada hora sin pantallas, algo crece"
3. **Ecosistema showcase**: Navega por los 8 productos
4. **Interés familias**: Click en "Familias" → `/families`
5. **Subdominio futuro**: Acceso futuro `familydigital.byebut.com`
6. **Conversión**: Sign up → onboarding familiar

## Monitorización y Debugging

### Logs Clave

**Next.js Middleware Logs**:

```typescript
console.log('Subdomain detected:', subdomain);
console.log('Product type:', productType);
console.log('Target route:', targetRoute);
console.log('Tenant info:', tenantInfo);

```text
**Rust Sidecar Logs**:

```rust
tracing::info!("Tenant resolved: {} -> {}", hostname, tenant_id);
tracing::warn!("Tenant not found: {}", subdomain);
tracing::error!("Tenant resolution failed: {}", error);

```text
### Métricas a Monitorear

1. **Tenant Resolution Time**: Tiempo de respuesta de Rust Sidecar
2. **Cache Hit Rate**: % de requests que usan cache de tenant info
3. **Subdomain 404 Rate**: Subdominios no configurados accedidos
4. **Conversion by Subdomain**: Tasa de conversión por producto
5. **Error Rate by Product**: Errores específicos por vertical

### Debugging Common Issues

**Issue**: Subdominio redirige a landing principal

- **Check**: DNS propagation
- **Check**: Vercel wildcard configuration
- **Check**: Middleware extractSubdomain() logic

**Issue**: Tenant info no disponible

- **Check**: Rust Sidecar connectivity
- **Check**: NEXT_PUBLIC_RUST_SIDECAR_URL env var
- **Check**: Tenant exists in Rust Sidecar config

**Issue**: Landing incorrecta para subdominio

- **Check**: SUBDOMAIN_TO_ROUTE mapping
- **Check**: Redirect logic en middleware
- **Check**: Landing page exists

## Powered by Rust Sidecar

### Ventajas del Sistema Rust Sidecar

1. **Performance**: Tenant resolution en <1ms con HashMap in-memory
2. **Reliability**: Tokio runtime maneja 10k+ concurrent requests
3. **Security**: Zero-Knowledge encryption para tenant data
4. **Scalability**: Auto-scaling sin reconfiguración
5. **Flexibility**: Custom domains on-the-fly sin deploy

### Arquitectura Future-Proof

```Rust Sidecar (Puerto 8080)
├── Tenant Router (Multi-tenant inteligencia)
├── Local AI NLP (>50.000 evals/seg)
├── Crypto Envelope (Zero-Knowledge)
├── Rule Engine (AST determinístico)
├── CO2 Tracker (Carbon footprint en tiempo real)
└── Security Sentry (Anti-replay protection)

Next.js (Puerto 3000)
├── Middleware (Subdomain routing)
├── Landing Pages (8 productos)
├── Dashboard (Multi-tenant)
└── API Routes (Integration endpoints)

Vercel (Global Edge)
├── Wildcard Subdomains (*.byebut.com)
├── CDN Global (Static assets)
├── Edge Functions (Dynamic routing)
└── SSL Automático (Security)

```text
## Summary

El sistema multi-tenant de ByeBut está diseñado para escalar de manera extraordinaria:

- **8 productos** con subdominios dedicados
- **Rust Sidecar** como cerebro de routing inteligente
- **Next.js** para presentación y UX
- **Vercel** para infraestructura global
- **Carbon Footprint/ESG** destacado como producto enterprise

Todo conectado mediante un flujo que prioriza: **Bienestar Digital → Carbon Footprint → ESG Enterprise**, con el poder de Rust Sidecar como corazón del sistema.
````
