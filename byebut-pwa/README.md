# ByeBut PWA - Parent Dashboard

Next.js 14 PWA para padres. Dashboard web-first responsive.

## Setup

```bash
npm install
npm run dev
```

Accede a http://localhost:3000

## Estructura

```
byebut-pwa/
├── app/                 # App Router (Next.js 14)
│   ├── (auth)/         # Rutas auth (grupo)
│   │   ├── login/page.tsx
│   │   └── register/page.tsx
│   ├── (dashboard)/    # Rutas dashboard (grupo)
│   │   └── page.tsx
│   ├── page.tsx        # Home
│   ├── layout.tsx      # Root layout
│   └── globals.css     # Tailwind
├── lib/
│   ├── api/            # API client (axios)
│   ├── stores/         # State (Zustand)
│   └── types/          # TypeScript types
├── components/         # React components
└── public/             # Assets estáticos
```

## Desarrollo

### Primeros pasos

1. Leer docs/API_CONTRACT.md (endpoints)
2. Conectar a backend en PORT 3002
3. Setup auth (login/register)

### Tech Stack

- **Framework:** Next.js 14 (App Router)
- **Styling:** Tailwind CSS
- **HTTP:** Axios
- **State:** Zustand
- **Lang:** TypeScript

## Deploy

### Vercel

```bash
vercel deploy --prod
```

Env vars:

- NEXT_PUBLIC_API_URL=https://api.byebut.com
- NEXT_PUBLIC_SUPABASE_URL=xxx
- NEXT_PUBLIC_SUPABASE_ANON_KEY=xxx

## API Endpoints

Ver docs/API_CONTRACT.md para lista completa. Principales:

- POST /api/v1/auth/login
- POST /api/v1/auth/signup
- GET /api/v1/dashboard/summary
- GET /api/v1/devices

## Status

- [x] Setup Next.js + Tailwind
- [x] Auth pages (login/register)
- [x] API client (Axios)
- [x] State management (Zustand)
- [ ] Dashboard full
- [ ] Devices list
- [ ] Alerts page

**Próxima tarea:** Conectar endpoints de auth al backend.
