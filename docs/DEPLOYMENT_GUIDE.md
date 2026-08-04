# Deployment Guide - ByeBut MVP

> ## ⚠️ ANTES DE DESPLEGAR
>
> **→ [DECISIÓN DE CUENTAS Y SERVICIOS](../DECISION_CUENTAS_Y_SERVICIOS.md)**
>
> Verificá qué email/cuenta corresponde a cada servicio (Vercel, Cloudflare, Mercado Pago, Supabase, GitHub). **No mezclar cuentas ni crear duplicados.**

This guide covers deploying the ByeBut MVP to production using Docker Compose.

## Prerequisites

- Docker and Docker Compose installed
- Supabase project configured (usar cuenta `byebut@hotmail.com`)
- Mercado Pago sandbox credentials (usar cuenta `alltcoins@hotmail.com`)
- Gemini API key

## Environment Configuration

1. Copy the example environment file:
```bash
cp .env.example .env
```

2. Configure the following variables in `.env`:

### Required Environment Variables

```bash
# AI Configuration
GEMINI_API_KEY="your-gemini-api-key"
APP_URL="https://your-domain.com"

# Supabase Configuration
VITE_SUPABASE_URL="https://your-project.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="your-supabase-anon-key"

# Mercado Pago (Sandbox)
MERCADOPAGO_ACCESS_TOKEN="your-sandbox-access-token"
MERCADOPAGO_PUBLIC_KEY="your-sandbox-public-key"

# Cloudflare R2 Storage (cuenta alltcoins@hotmail.com)
R2_ACCOUNT_ID="3855e5c720be5faa832a4e663172a56e"
R2_ACCESS_KEY_ID="your-r2-access-key-id"
R2_SECRET_ACCESS_KEY="your-r2-secret-access-key"
R2_BUCKET="byebut"
R2_ENDPOINT="https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com"

# PostgreSQL (for Docker)
POSTGRES_DB="byebut"
POSTGRES_USER="postgres"
POSTGRES_PASSWORD="secure-password-here"
```

### Getting Mercado Pago Sandbox Credentials

1. Go to [Mercado Pago Developers](https://www.mercadopago.com.uy/developers/panel)
2. Create a new application or select existing one
3. Navigate to "Credentials" section
4. Copy the "Access Token" (Production/Test)
5. Copy the "Public Key" (Production/Test)
6. Use the Test credentials for sandbox mode

## Local Testing with Docker

1. Build and start the application:
```bash
docker-compose up -d
```

2. View logs:
```bash
docker-compose logs -f app
```

3. Stop the application:
```bash
docker-compose down
```

4. Rebuild after changes:
```bash
docker-compose up -d --build
```

## Production Deployment

### Option 1: VPS/Cloud Server

1. **Prepare the server:**
```bash
# Install Docker and Docker Compose
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER
```

2. **Deploy the application:**
```bash
# Clone the repository
git clone <your-repo-url>
cd ByeBut-Remix

# Configure environment
cp .env.example .env
nano .env  # Edit with production values

# Build and start
docker-compose up -d
```

3. **Configure reverse proxy (nginx):**
```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

4. **Enable HTTPS with Let's Encrypt:**
```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

### Option 2: Cloud Run (Google Cloud)

1. **Build the container:**
```bash
gcloud builds submit --tag gcr.io/PROJECT_ID/byebut
```

2. **Deploy to Cloud Run:**
```bash
gcloud run deploy byebut \
  --image gcr.io/PROJECT_ID/byebut \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars GEMINI_API_KEY=$GEMINI_API_KEY \
  --set-env-vars APP_URL=https://your-url.run.app \
  --set-env-vars VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
  --set-env-vars VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY \
  --set-env-vars MERCADOPAGO_ACCESS_TOKEN=$MERCADOPAGO_ACCESS_TOKEN \
  --set-env-vars MERCADOPAGO_PUBLIC_KEY=$MERCADOPAGO_PUBLIC_KEY
```

### Option 3: Railway/Vercel/Render

These platforms support Docker deployments:

1. Connect your repository
2. Configure environment variables in the platform dashboard
3. Deploy using the Dockerfile

### Configurar dominio `byebut.com` con Cloudflare → Vercel

> **Referencia oficial:** [Get started - Cloudflare DNS](https://developers.cloudflare.com/dns/get-started/)
> El dominio `byebut.com` está en la cuenta de Cloudflare `alltcoins@hotmail.com`.

1. **Añadir el sitio** `byebut.com` en Cloudflare Dashboard (**Add a site**, plan Free) si no está.
2. **Cambiar los nameservers** en el registrador de dominios por los 2 nameservers de Cloudflare (propagación hasta 24h).
3. **Crear los registros DNS** en Cloudflare → **DNS → Records** apuntando a Vercel:
   - **A record** para `byebut.com` → IPs que indica Vercel (Project → Domains), ej: `76.76.21.21`
   - **CNAME** para `www` → `byebut.vercel.app`
   - Mantener ambos en **Proxied** (nube naranja 🟠) cuando el sitio esté **Active**
4. **Agregar los dominios** `byebut.com` y `www.byebut.com` en Vercel → Project → Settings → Domains.
5. **Verificar HTTPS**: Cloudflare gestiona el certificado automáticamente (Flexible/Full según configuración; para Vercel se recomienda **Full**).

> ⚠️ **Origin CA keys (Service Keys) están deprecadas** (se eliminan el 30/09/2026). Para autenticar requests del API de certificados Origin CA usar un **API Token** con permisos `Zone → SSL and Certificates → Edit` (ver [Get Origin CA keys](https://developers.cloudflare.com/fundamentals/api/get-started/ca-keys/)). No usar Origin CA keys.

> ⚠️ No crear una segunda cuenta de Vercel. Seguir la estructura de cuentas definida en [DECISION_CUENTAS_Y_SERVICIOS.md](../DECISION_CUENTAS_Y_SERVICIOS.md).

## Database Setup

The PostgreSQL container will automatically run migrations from the `migrations/` directory on startup.

To manually run migrations:
```bash
docker-compose exec app npm run migrate
```

## Monitoring

### Check application logs:
```bash
docker-compose logs -f app
```

### Check database logs:
```bash
docker-compose logs -f postgres
```

### View running containers:
```bash
docker-compose ps
```

## Backup

### Backup PostgreSQL database:
```bash
docker-compose exec postgres pg_dump -U postgres byebut > backup.sql
```

### Restore from backup:
```bash
docker-compose exec -T postgres psql -U postgres byebut < backup.sql
```

## Security Checklist

- [ ] Change default PostgreSQL password
- [ ] Use production Mercado Pago credentials (not sandbox)
- [ ] Enable HTTPS
- [ ] Configure firewall rules
- [ ] Set up regular backups
- [ ] Monitor application logs
- [ ] Keep dependencies updated

## Troubleshooting

### Container won't start
```bash
docker-compose logs app
```

### Database connection issues
```bash
docker-compose exec postgres psql -U postgres -d byebut
```

### Rebuild everything from scratch
```bash
docker-compose down -v
docker-compose up -d --build
```

## Testing Suite

Run the test suite before deployment:

```bash
# Install dependencies
npm install

# Run tests
npm test

# Run tests with coverage
npm run test:coverage
```

## Support

For issues or questions, refer to:
- Project README.md
- Architecture documentation in `docs/`
- Supabase documentation
- Mercado Pago documentation
