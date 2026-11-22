-- Proof-of-Uptime: meta del agente firmante.
-- Una fila por clave; hoy solo 'signing_public_key' (hex Ed25519, 64 chars).
-- Express la upserta en cada ingest que traiga public_key y la expone
-- en GET /api/v1/status → proof.public_key para verificación offline.

create table if not exists public.uptime_proof_meta (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.uptime_proof_meta enable row level security;
-- Sin policies: solo service_role (Express) accede.
