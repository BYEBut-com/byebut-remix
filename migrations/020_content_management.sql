-- Content Management Tables Migration
-- Blog posts, PDF guides, categories, tags

-- Content categories table
CREATE TABLE IF NOT EXISTS content_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  slug VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  icon VARCHAR(50),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Content tags table
CREATE TABLE IF NOT EXISTS content_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(50) NOT NULL UNIQUE,
  slug VARCHAR(50) NOT NULL UNIQUE,
  color VARCHAR(7) DEFAULT '#4F46E5',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Blog posts table
CREATE TABLE IF NOT EXISTS blog_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL UNIQUE,
  content TEXT NOT NULL,
  excerpt TEXT,
  featured_image TEXT,
  category_id UUID REFERENCES content_categories(id) ON DELETE SET NULL,
  author_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  published BOOLEAN DEFAULT false,
  published_at TIMESTAMP WITH TIME ZONE,
  view_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT check_slug_format CHECK (slug ~ '^[a-z0-9-]+$')
);

-- Blog post tags junction table
CREATE TABLE IF NOT EXISTS blog_post_tags (
  post_id UUID REFERENCES blog_posts(id) ON DELETE CASCADE,
  tag_id UUID REFERENCES content_tags(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  PRIMARY KEY (post_id, tag_id)
);

-- PDF guides table
CREATE TABLE IF NOT EXISTS pdf_guides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  price DECIMAL(10, 2) DEFAULT 0.00,
  category VARCHAR(50),
  file_key TEXT NOT NULL, -- R2 storage key
  file_name VARCHAR(255) NOT NULL,
  file_size INTEGER, -- in bytes
  free BOOLEAN DEFAULT true,
  published BOOLEAN DEFAULT false,
  download_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Guide downloads tracking
CREATE TABLE IF NOT EXISTS guide_downloads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guide_id UUID REFERENCES pdf_guides(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  downloaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT unique_user_guide_download UNIQUE (guide_id, user_id)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_blog_posts_category ON blog_posts(category_id);
CREATE INDEX IF NOT EXISTS idx_blog_posts_author ON blog_posts(author_id);
CREATE INDEX IF NOT EXISTS idx_blog_posts_published ON blog_posts(published);
CREATE INDEX IF NOT EXISTS idx_blog_posts_slug ON blog_posts(slug);
CREATE INDEX IF NOT EXISTS idx_pdf_guides_category ON pdf_guides(category);
CREATE INDEX IF NOT EXISTS idx_pdf_guides_free ON pdf_guides(free);
CREATE INDEX IF NOT EXISTS idx_guide_downloads_guide ON guide_downloads(guide_id);
CREATE INDEX IF NOT EXISTS idx_guide_downloads_user ON guide_downloads(user_id);

-- Insert default categories
INSERT INTO content_categories (name, slug, description, icon) VALUES
  ('Control Parental', 'control-parental', 'Consejos para gestionar el tiempo de pantalla', '👨‍👩‍👧‍👦'),
  ('Bienestar Digital', 'bienestar-digital', 'Salud mental y equilibrio digital', '🧘'),
  ('Familia', 'familia', 'Dinámica familiar y comunicación', '🏠'),
  ('Educación', 'educacion', 'Recursos educativos para padres', '📚'),
  ('Tecnología', 'tecnologia', 'Novedades y herramientas tecnológicas', '💻')
ON CONFLICT (name) DO NOTHING;

-- Insert default tags
INSERT INTO content_tags (name, slug, color) VALUES
  ('Pantallas', 'pantallas', '#EF4444'),
  ('Adolescentes', 'adolescentes', '#F59E0B'),
  ('Niños', 'ninos', '#10B981'),
  ('Tiempo Libre', 'tiempo-libre', '#3B82F6'),
  ('Salud Mental', 'salud-mental', '#8B5CF6'),
  ('Comunicación', 'comunicacion', '#EC4899'),
  ('Tips', 'tips', '#6366F1'),
  ('Herramientas', 'herramientas', '#14B8A6')
ON CONFLICT (name) DO NOTHING;

-- Enable RLS
ALTER TABLE content_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE content_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE blog_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE blog_post_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE pdf_guides ENABLE ROW LEVEL SECURITY;
ALTER TABLE guide_downloads ENABLE ROW LEVEL SECURITY;

-- RLS Policies

-- Content categories: public read, admin write
CREATE POLICY "Categories are publicly readable" ON content_categories
  FOR SELECT USING (true);

CREATE POLICY "Only admins can create categories" ON content_categories
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

CREATE POLICY "Only admins can update categories" ON content_categories
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

-- Content tags: public read, admin write
CREATE POLICY "Tags are publicly readable" ON content_tags
  FOR SELECT USING (true);

CREATE POLICY "Only admins can create tags" ON content_tags
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

CREATE POLICY "Only admins can update tags" ON content_tags
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

-- Blog posts: published posts are public, unpublished are admin-only
CREATE POLICY "Published blog posts are publicly readable" ON blog_posts
  FOR SELECT USING (published = true);

CREATE POLICY "Authors can read their own posts" ON blog_posts
  FOR SELECT USING (author_id = auth.uid());

CREATE POLICY "Admins can read all posts" ON blog_posts
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

CREATE POLICY "Authors can create posts" ON blog_posts
  FOR INSERT WITH CHECK (author_id = auth.uid());

CREATE POLICY "Authors can update their own posts" ON blog_posts
  FOR UPDATE USING (author_id = auth.uid());

CREATE POLICY "Admins can update any post" ON blog_posts
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

CREATE POLICY "Authors can delete their own posts" ON blog_posts
  FOR DELETE USING (author_id = auth.uid());

CREATE POLICY "Admins can delete any post" ON blog_posts
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

-- Blog post tags: cascade with posts
CREATE POLICY "Blog post tags cascade with posts" ON blog_post_tags
  FOR ALL USING (true);

-- PDF guides: published free guides are public, premium require subscription
CREATE POLICY "Published free guides are publicly readable" ON pdf_guides
  FOR SELECT USING (published = true AND free = true);

CREATE POLICY "Admins can read all guides" ON pdf_guides
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

CREATE POLICY "Only admins can create guides" ON pdf_guides
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

CREATE POLICY "Only admins can update guides" ON pdf_guides
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

CREATE POLICY "Only admins can delete guides" ON pdf_guides
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

-- Guide downloads: users can read their own downloads
CREATE POLICY "Users can read their own downloads" ON guide_downloads
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Users can create their own downloads" ON guide_downloads
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins can read all downloads" ON guide_downloads
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for updated_at
CREATE TRIGGER update_content_categories_updated_at
  BEFORE UPDATE ON content_categories
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_blog_posts_updated_at
  BEFORE UPDATE ON blog_posts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_pdf_guides_updated_at
  BEFORE UPDATE ON pdf_guides
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();