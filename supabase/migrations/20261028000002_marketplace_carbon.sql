-- Migración para Marketplace de Carbon Credits y Predicciones L1
CREATE TABLE IF NOT EXISTS public.carbon_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id TEXT NOT NULL,
  credits_amount DECIMAL(18,6) NOT NULL,
  price_usd_per_credit DECIMAL(10,4) NOT NULL,
  prediction_confidence DECIMAL(5,2) DEFAULT 0,
  co2_offset_tonnes DECIMAL(18,6) NOT NULL,
  status TEXT DEFAULT 'listed' CHECK (status IN ('listed','sold','cancelled')),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.carbon_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id TEXT NOT NULL,
  listing_id UUID REFERENCES public.carbon_listings(id),
  credits_purchased DECIMAL(18,6) NOT NULL,
  total_usd DECIMAL(18,4) NOT NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','completed','failed')),
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.carbon_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carbon_orders ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'carbon_listings' AND policyname = 'public_read_listings'
  ) THEN
    CREATE POLICY "public_read_listings" ON public.carbon_listings FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'carbon_listings' AND policyname = 'seller_modify_listings'
  ) THEN
    CREATE POLICY "seller_modify_listings" ON public.carbon_listings FOR ALL USING (seller_id = auth.uid()::text OR auth.role() = 'service_role');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'carbon_orders' AND policyname = 'buyer_own_orders'
  ) THEN
    CREATE POLICY "buyer_own_orders" ON public.carbon_orders FOR ALL USING (buyer_id = auth.uid()::text OR auth.role() = 'service_role');
  END IF;
END $$;

