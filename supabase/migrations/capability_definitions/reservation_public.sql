-- Capability: reservation_public
-- Purpose: Base tables for public reservation systems (restaurants, salons, etc.)
-- Status: Reference template (inject into generated app schema)

-- Table: venues
-- Business/venue information
CREATE TABLE IF NOT EXISTS venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  address TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  website TEXT,
  opening_hours JSONB, -- {mon: {open: "09:00", close: "18:00"}, ...}
  timezone TEXT DEFAULT 'UTC',
  capacity INTEGER,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_venues_owner_id ON venues(owner_id);

ALTER TABLE venues ENABLE ROW LEVEL SECURITY;

CREATE POLICY users_see_public_venues ON venues
  AS SELECT
  FOR SELECT
  USING (true); -- public read

CREATE POLICY owners_manage_own_venues ON venues
  AS UPDATE
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Table: reservation_slots
-- Available time slots for reservations
CREATE TABLE IF NOT EXISTS reservation_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id UUID NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  slot_date DATE NOT NULL,
  slot_time TIME NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 60,
  capacity INTEGER NOT NULL,
  reserved_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(venue_id, slot_date, slot_time)
);

CREATE INDEX idx_reservation_slots_venue_id ON reservation_slots(venue_id);
CREATE INDEX idx_reservation_slots_date ON reservation_slots(slot_date);

-- Table: reservations
-- Actual reservations
CREATE TABLE IF NOT EXISTS reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id UUID NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  slot_id UUID NOT NULL REFERENCES reservation_slots(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL,
  user_email TEXT NOT NULL,
  user_phone TEXT,
  party_size INTEGER NOT NULL DEFAULT 1,
  special_requests TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed', -- 'confirmed' | 'cancelled' | 'no-show' | 'completed'
  confirmation_token TEXT UNIQUE,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_reservations_venue_id ON reservations(venue_id);
CREATE INDEX idx_reservations_slot_id ON reservations(slot_id);
CREATE INDEX idx_reservations_user_email ON reservations(user_email);
CREATE INDEX idx_reservations_status ON reservations(status);

-- Table: reservation_reviews
-- Customer reviews and feedback
CREATE TABLE IF NOT EXISTS reservation_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id UUID NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  review_text TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_reservation_reviews_reservation_id ON reservation_reviews(reservation_id);

-- View: Available slots (for public display)
CREATE OR REPLACE VIEW v_available_slots AS
SELECT
  rs.id,
  rs.venue_id,
  rs.slot_date,
  rs.slot_time,
  rs.duration_minutes,
  (rs.capacity - rs.reserved_count) AS available_spots,
  rs.capacity,
  v.name AS venue_name
FROM reservation_slots rs
JOIN venues v ON rs.venue_id = v.id
WHERE rs.reserved_count < rs.capacity
  AND rs.slot_date >= CURRENT_DATE
ORDER BY rs.slot_date, rs.slot_time;

-- Function: Make a reservation
CREATE OR REPLACE FUNCTION make_reservation(
  venue_id_param UUID,
  slot_id_param UUID,
  user_name_param TEXT,
  user_email_param TEXT,
  party_size_param INTEGER
) RETURNS TABLE (
  reservation_id UUID,
  confirmation_token TEXT,
  status TEXT
) LANGUAGE plpgsql AS $$
DECLARE
  v_slot reservation_slots%ROWTYPE;
  v_res reservations%ROWTYPE;
  v_token TEXT;
BEGIN
  -- Check slot availability
  SELECT * INTO v_slot FROM reservation_slots WHERE id = slot_id_param FOR UPDATE;
  
  IF v_slot.reserved_count + party_size_param > v_slot.capacity THEN
    RAISE EXCEPTION 'Not enough capacity in slot';
  END IF;
  
  -- Generate confirmation token
  v_token := encode(digest(user_email_param || now()::TEXT || random()::TEXT, 'sha256'), 'hex');
  
  -- Insert reservation
  INSERT INTO reservations (venue_id, slot_id, user_name, user_email, party_size, confirmation_token)
  VALUES (venue_id_param, slot_id_param, user_name_param, user_email_param, party_size_param, v_token)
  RETURNING * INTO v_res;
  
  -- Update slot reserved count
  UPDATE reservation_slots
  SET reserved_count = reserved_count + party_size_param
  WHERE id = slot_id_param;
  
  RETURN QUERY SELECT v_res.id, v_res.confirmation_token, v_res.status;
END;
$$;

-- Function: Cancel a reservation
CREATE OR REPLACE FUNCTION cancel_reservation(reservation_id_param UUID)
RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE
  v_res reservations%ROWTYPE;
BEGIN
  SELECT * INTO v_res FROM reservations WHERE id = reservation_id_param;
  
  IF v_res IS NULL THEN
    RETURN false;
  END IF;
  
  -- Update reservation status
  UPDATE reservations
  SET status = 'cancelled', updated_at = now()
  WHERE id = reservation_id_param;
  
  -- Free up the slot
  UPDATE reservation_slots
  SET reserved_count = reserved_count - v_res.party_size
  WHERE id = v_res.slot_id;
  
  RETURN true;
END;
$$;
