-- Migration: Generated Images Table for VideoCreator
-- Date: 2026-09-29
-- Purpose: Store generated marketing images from VideoCreator service

CREATE TABLE IF NOT EXISTS generated_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    prompt TEXT NOT NULL,
    format TEXT NOT NULL CHECK (format IN ('square', 'portrait', 'landscape', 'story')),
    quality TEXT NOT NULL DEFAULT 'standard' CHECK (quality IN ('standard', 'hd')),
    style_preset TEXT NOT NULL DEFAULT 'marketing' CHECK (style_preset IN ('natural', 'vivid', 'dramatic', 'cinematic', 'marketing')),
    provider TEXT NOT NULL DEFAULT 'openai' CHECK (provider IN ('openai', 'stable-diffusion', 'auto')),
    storage_url TEXT,
    metadata JSONB DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_generated_images_user_id ON generated_images(user_id);
CREATE INDEX IF NOT EXISTS idx_generated_images_status ON generated_images(status);
CREATE INDEX IF NOT EXISTS idx_generated_images_format ON generated_images(format);
CREATE INDEX IF NOT EXISTS idx_generated_images_provider ON generated_images(provider);
CREATE INDEX IF NOT EXISTS idx_generated_images_created_at ON generated_images(created_at DESC);

-- Enable Row Level Security
ALTER TABLE generated_images ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Users can only see their own images
CREATE POLICY "Users can view their own generated images"
    ON generated_images FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own generated images"
    ON generated_images FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own generated images"
    ON generated_images FOR UPDATE
    USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own generated images"
    ON generated_images FOR DELETE
    USING (auth.uid() = user_id);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_generated_images_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_generated_images_updated_at
    BEFORE UPDATE ON generated_images
    FOR EACH ROW
    EXECUTE FUNCTION update_generated_images_updated_at();

-- Comments for documentation
COMMENT ON TABLE generated_images IS 'Stores generated marketing images from VideoCreator service';
COMMENT ON COLUMN generated_images.id IS 'Unique identifier for the generated image';
COMMENT ON COLUMN generated_images.user_id IS 'User who requested the image generation';
COMMENT ON COLUMN generated_images.prompt IS 'Text prompt used for image generation';
COMMENT ON COLUMN generated_images.format IS 'Image format (square, portrait, landscape, story)';
COMMENT ON COLUMN generated_images.quality IS 'Image quality (standard, hd)';
COMMENT ON COLUMN generated_images.style_preset IS 'Style preset for the image';
COMMENT ON COLUMN generated_images.provider IS 'AI provider used (openai, auto)';
COMMENT ON COLUMN generated_images.storage_url IS 'URL where the generated image is stored';
COMMENT ON COLUMN generated_images.metadata IS 'Additional metadata (width, height, resolution, cost, etc.)';
COMMENT ON COLUMN generated_images.status IS 'Generation status (pending, completed, failed)';
