-- Capability: landing_only
-- Purpose: Landing page only (no backend tables required)
-- Status: Reference template

-- Note: This capability doesn't require any database schema.
-- It's a frontend-only landing page with optional:
-- - Contact form submissions (can be persisted in a generic contact_submissions table)
-- - Newsletter signups (can use existing auth.users or separate table)
-- - Basic analytics (via external service like Vercel Analytics)

-- Optional: Generic contact form submissions table
CREATE TABLE IF NOT EXISTS landing_contact_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT,
  message TEXT NOT NULL,
  phone TEXT,
  status TEXT DEFAULT 'new', -- 'new' | 'contacted' | 'resolved'
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_landing_contact_submissions_email ON landing_contact_submissions(email);
CREATE INDEX idx_landing_contact_submissions_created_at ON landing_contact_submissions(created_at DESC);

-- Optional: Newsletter signup table
CREATE TABLE IF NOT EXISTS landing_newsletter_subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  subscribed_at TIMESTAMPTZ DEFAULT now(),
  unsubscribed_at TIMESTAMPTZ,
  preferences JSONB -- {frequency: 'weekly', topics: [...]}
);

CREATE INDEX idx_landing_newsletter_subscribers_email ON landing_newsletter_subscribers(email);

-- Function: Collect contact form submission
CREATE OR REPLACE FUNCTION submit_contact_form(
  name_param TEXT,
  email_param TEXT,
  subject_param TEXT,
  message_param TEXT,
  phone_param TEXT DEFAULT NULL
) RETURNS TABLE (
  submission_id UUID,
  status TEXT
) LANGUAGE plpgsql AS $$
DECLARE
  v_submission landing_contact_submissions%ROWTYPE;
BEGIN
  INSERT INTO landing_contact_submissions (name, email, subject, message, phone)
  VALUES (name_param, email_param, subject_param, message_param, phone_param)
  RETURNING * INTO v_submission;
  
  RETURN QUERY SELECT v_submission.id, v_submission.status;
END;
$$;

-- Function: Subscribe to newsletter
CREATE OR REPLACE FUNCTION subscribe_newsletter(
  email_param TEXT,
  name_param TEXT DEFAULT NULL
) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO landing_newsletter_subscribers (email, name)
  VALUES (email_param, name_param)
  ON CONFLICT (email) DO UPDATE
  SET subscribed_at = now(),
      unsubscribed_at = NULL;
  
  RETURN true;
END;
$$;

-- Function: Unsubscribe from newsletter
CREATE OR REPLACE FUNCTION unsubscribe_newsletter(email_param TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql AS $$
BEGIN
  UPDATE landing_newsletter_subscribers
  SET unsubscribed_at = now()
  WHERE email = email_param;
  
  RETURN true;
END;
$$;
