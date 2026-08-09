-- Agregar tabla de participantes para calendario familiar
CREATE TABLE IF NOT EXISTS family_calendar_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  calendar_id UUID NOT NULL REFERENCES family_calendar(id) ON DELETE CASCADE,
  child_profile_id UUID REFERENCES child_profiles(id) ON DELETE CASCADE,
  child_device_id UUID REFERENCES child_devices(id) ON DELETE CASCADE,
  role VARCHAR(20) DEFAULT 'participant' CHECK (role IN ('organizer', 'participant', 'observer')),
  rsvp_status VARCHAR(20) DEFAULT 'pending' CHECK (rsvp_status IN ('pending', 'accepted', 'declined', 'tentative')),
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_family_calendar_participants_calendar_id ON family_calendar_participants(calendar_id);
CREATE INDEX IF NOT EXISTS idx_family_calendar_participants_child_profile_id ON family_calendar_participants(child_profile_id);
CREATE INDEX IF NOT EXISTS idx_family_calendar_participants_child_device_id ON family_calendar_participants(child_device_id);

CREATE TRIGGER update_family_calendar_participants_updated_at
  BEFORE UPDATE ON family_calendar_participants
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();