-- payment_invoices: facturas de pagos Mercado Pago (dominio payments).
-- La tabla `invoices` ya existe con el schema de billing B2B
-- (customer_id, organization_id, line_items, total_usd...) y NO es compatible.
-- invoiceService.ts esperaba el schema de abajo (payment_id, pdf_url,
-- generated_at) que nunca existió en remoto → GET /api/payments/invoices 500.
create table if not exists public.payment_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    payment_id TEXT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    generated_at TIMESTAMP WITH TIME ZONE,
    pdf_url TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    CONSTRAINT payment_invoices_status_valid CHECK (status IN ('pending', 'generated', 'failed'))
);

create unique index if not exists payment_invoices_payment_id_key
    on public.payment_invoices(payment_id);
create index if not exists payment_invoices_user_id_idx
    on public.payment_invoices(user_id);

alter table public.payment_invoices enable row level security;
drop policy if exists "service_role_all_payment_invoices" on public.payment_invoices;
create policy "service_role_all_payment_invoices" on public.payment_invoices
    for all to service_role using (true) with check (true);
