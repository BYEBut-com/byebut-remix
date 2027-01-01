-- Capability: booking_system
-- Purpose: Base tables for appointment/service booking
-- Status: Reference template (inject into generated app schema)

-- Table: booking_services
-- Services offered by the business
CREATE TABLE IF NOT EXISTS booking_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  duration_minutes INTEGER NOT NULL,
  price NUMERIC(10,2),
  currency TEXT DEFAULT 'UYU', -- Default to Uruguayan Peso
  capacity INTEGER NOT NULL DEFAULT 1,
  color_tag TEXT, -- for calendar UI
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_booking_services_owner_id ON booking_services(owner_id);

ALTER TABLE booking_services ENABLE ROW LEVEL SECURITY;

CREATE POLICY users_see_all_services ON booking_services
  AS SELECT
  FOR SELECT
  USING (true); -- public read

CREATE POLICY owners_manage_services ON booking_services
  AS UPDATE
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Table: booking_staff
-- Staff members who provide services
CREATE TABLE IF NOT EXISTS booking_staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  services UUID[] NOT NULL DEFAULT '{}', -- array of booking_services.id
  availability_rule TEXT, -- cron-like or JSON rule
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_booking_staff_owner_id ON booking_staff(owner_id);

-- Table: booking_appointments
-- Scheduled appointments
CREATE TABLE IF NOT EXISTS booking_appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES booking_services(id) ON DELETE CASCADE,
  staff_id UUID REFERENCES booking_staff(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  client_email TEXT NOT NULL,
  client_phone TEXT,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed', -- 'confirmed' | 'cancelled' | 'completed' | 'no-show'
  notes TEXT,
  reminder_sent BOOLEAN DEFAULT false,
  confirmation_token TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_booking_appointments_owner_id ON booking_appointments(owner_id);
CREATE INDEX idx_booking_appointments_service_id ON booking_appointments(service_id);
CREATE INDEX idx_booking_appointments_staff_id ON booking_appointments(staff_id);
CREATE INDEX idx_booking_appointments_start_time ON booking_appointments(start_time);
CREATE INDEX idx_booking_appointments_status ON booking_appointments(status);

ALTER TABLE booking_appointments ENABLE ROW LEVEL SECURITY;

CREATE POLICY users_see_public_appointments ON booking_appointments
  AS SELECT
  FOR SELECT
  USING (true); -- Appointments are public after confirmation

CREATE POLICY owners_manage_appointments ON booking_appointments
  AS UPDATE
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Table: booking_payments
-- Payment records for appointments
CREATE TABLE IF NOT EXISTS booking_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES booking_appointments(id) ON DELETE CASCADE,
  amount NUMERIC(10,2) NOT NULL,
  currency TEXT DEFAULT 'UYU',
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'completed' | 'failed' | 'refunded'
  payment_method TEXT, -- 'credit_card' | 'mercado_pago' | 'cash'
  transaction_id TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_booking_payments_appointment_id ON booking_payments(appointment_id);
CREATE INDEX idx_booking_payments_status ON booking_payments(status);

-- Table: booking_client_history
-- Track client booking history (for loyalty/analytics)
CREATE TABLE IF NOT EXISTS booking_client_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_email TEXT NOT NULL,
  total_appointments INTEGER DEFAULT 0,
  total_spent NUMERIC(10,2) DEFAULT 0,
  last_appointment TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(owner_id, client_email)
);

CREATE INDEX idx_booking_client_history_owner_id ON booking_client_history(owner_id);

-- View: Available time slots (for booking form)
CREATE OR REPLACE VIEW v_available_booking_slots AS
SELECT
  s.id AS service_id,
  s.name AS service_name,
  s.duration_minutes,
  s.price,
  staff.id AS staff_id,
  staff.name AS staff_name,
  GENERATE_SERIES(
    NOW()::DATE::TIMESTAMPTZ + INTERVAL '1 day',
    (NOW() + INTERVAL '90 days')::DATE::TIMESTAMPTZ,
    s.duration_minutes * INTERVAL '1 minute'
  ) AS available_slot
FROM booking_services s
CROSS JOIN booking_staff staff
WHERE staff.id = ANY(s.owner_id::UUID[]) -- Filtered by staff availability
ORDER BY s.id, available_slot;

-- Function: Book an appointment
CREATE OR REPLACE FUNCTION book_appointment(
  owner_id_param UUID,
  service_id_param UUID,
  staff_id_param UUID,
  client_name_param TEXT,
  client_email_param TEXT,
  start_time_param TIMESTAMPTZ
) RETURNS TABLE (
  appointment_id UUID,
  confirmation_token TEXT,
  end_time TIMESTAMPTZ
) LANGUAGE plpgsql AS $$
DECLARE
  v_service booking_services%ROWTYPE;
  v_appointment booking_appointments%ROWTYPE;
  v_token TEXT;
  v_end_time TIMESTAMPTZ;
BEGIN
  -- Get service details
  SELECT * INTO v_service FROM booking_services WHERE id = service_id_param;
  
  IF v_service IS NULL THEN
    RAISE EXCEPTION 'Service not found';
  END IF;
  
  -- Check for conflicts (staff already booked)
  IF EXISTS (
    SELECT 1 FROM booking_appointments
    WHERE staff_id = staff_id_param
      AND status != 'cancelled'
      AND start_time < (start_time_param + (v_service.duration_minutes * INTERVAL '1 minute'))
      AND end_time > start_time_param
  ) THEN
    RAISE EXCEPTION 'Staff member unavailable at this time';
  END IF;
  
  -- Calculate end time
  v_end_time := start_time_param + (v_service.duration_minutes * INTERVAL '1 minute');
  
  -- Generate confirmation token
  v_token := encode(digest(client_email_param || now()::TEXT || random()::TEXT, 'sha256'), 'hex');
  
  -- Insert appointment
  INSERT INTO booking_appointments (
    owner_id, service_id, staff_id, client_name, client_email,
    start_time, end_time, confirmation_token
  ) VALUES (
    owner_id_param, service_id_param, staff_id_param, client_name_param,
    client_email_param, start_time_param, v_end_time, v_token
  ) RETURNING * INTO v_appointment;
  
  -- Update client history
  INSERT INTO booking_client_history (owner_id, client_email, total_appointments)
  VALUES (owner_id_param, client_email_param, 1)
  ON CONFLICT (owner_id, client_email) DO UPDATE
  SET total_appointments = total_appointments + 1,
      last_appointment = now(),
      updated_at = now();
  
  RETURN QUERY SELECT v_appointment.id, v_appointment.confirmation_token, v_end_time;
END;
$$;

-- Function: Cancel appointment and handle refunds
CREATE OR REPLACE FUNCTION cancel_appointment_with_refund(appointment_id_param UUID)
RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE
  v_appointment booking_appointments%ROWTYPE;
BEGIN
  SELECT * INTO v_appointment FROM booking_appointments WHERE id = appointment_id_param;
  
  IF v_appointment IS NULL THEN
    RETURN false;
  END IF;
  
  -- Update appointment status
  UPDATE booking_appointments
  SET status = 'cancelled', updated_at = now()
  WHERE id = appointment_id_param;
  
  -- Mark payments as refunded (if any)
  UPDATE booking_payments
  SET status = 'refunded', updated_at = now()
  WHERE appointment_id = appointment_id_param AND status = 'completed';
  
  RETURN true;
END;
$$;
