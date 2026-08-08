-- Community Features Tables Migration
-- Community groups, members, messages

-- Community groups table
CREATE TABLE IF NOT EXISTS community_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  type VARCHAR(20) DEFAULT 'public' CHECK (type IN ('public', 'private')),
  max_members INTEGER,
  member_count INTEGER DEFAULT 0,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT check_slug_format CHECK (slug ~ '^[a-z0-9-]+$')
);

-- Community members table
CREATE TABLE IF NOT EXISTS community_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  group_id UUID REFERENCES community_groups(id) ON DELETE CASCADE,
  role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('member', 'moderator', 'admin')),
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT unique_user_group UNIQUE (user_id, group_id)
);

-- Community messages table
CREATE TABLE IF NOT EXISTS community_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID REFERENCES community_groups(id) ON DELETE CASCADE,
  author_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  message_type VARCHAR(20) DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'file', 'system')),
  reply_to_id UUID REFERENCES community_messages(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_community_groups_type ON community_groups(type);
CREATE INDEX IF NOT EXISTS idx_community_groups_created_by ON community_groups(created_by);
CREATE INDEX IF NOT EXISTS idx_community_groups_slug ON community_groups(slug);
CREATE INDEX IF NOT EXISTS idx_community_members_user ON community_members(user_id);
CREATE INDEX IF NOT EXISTS idx_community_members_group ON community_members(group_id);
CREATE INDEX IF NOT EXISTS idx_community_members_role ON community_members(role);
CREATE INDEX IF NOT EXISTS idx_community_messages_group ON community_messages(group_id);
CREATE INDEX IF NOT EXISTS idx_community_messages_author ON community_messages(author_id);
CREATE INDEX IF NOT EXISTS idx_community_messages_reply_to ON community_messages(reply_to_id);
CREATE INDEX IF NOT EXISTS idx_community_messages_created_at ON community_messages(created_at);

-- Insert default community group
INSERT INTO community_groups (name, slug, description, type, member_count) VALUES
  ('Familias Reales', 'familias-reales', 'Comunidad de padres compartiendo tips y experiencias sobre control parental', 'public', 0)
ON CONFLICT (slug) DO NOTHING;

-- Enable RLS
ALTER TABLE community_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_messages ENABLE ROW LEVEL SECURITY;

-- RLS Policies

-- Community groups: public read for public groups, members can read their groups
CREATE POLICY "Public groups are publicly readable" ON community_groups
  FOR SELECT USING (type = 'public');

CREATE POLICY "Members can read their groups" ON community_groups
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM community_members
      WHERE community_members.group_id = community_groups.id
      AND community_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins can read all groups" ON community_groups
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

CREATE POLICY "Only admins can create groups" ON community_groups
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

CREATE POLICY "Group admins can update their groups" ON community_groups
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM community_members
      WHERE community_members.group_id = community_groups.id
      AND community_members.user_id = auth.uid()
      AND community_members.role IN ('admin', 'moderator')
    )
  );

CREATE POLICY "Admins can update any group" ON community_groups
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

CREATE POLICY "Only admins can delete groups" ON community_groups
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

-- Community members: users can read their own memberships
CREATE POLICY "Users can read their own memberships" ON community_members
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Members can read group memberships" ON community_members
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM community_members AS cm
      WHERE cm.group_id = community_members.group_id
      AND cm.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create their own memberships" ON community_members
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can delete their own memberships" ON community_members
  FOR DELETE USING (user_id = auth.uid());

CREATE POLICY "Group admins can remove members" ON community_members
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM community_members AS cm
      WHERE cm.group_id = community_members.group_id
      AND cm.user_id = auth.uid()
      AND cm.role IN ('admin', 'moderator')
    )
  );

CREATE POLICY "Admins can manage all memberships" ON community_members
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM auth.users
      WHERE auth.users.id = auth.uid()
      AND auth.users.raw_app_meta_data->>'role' = 'admin'
    )
  );

-- Community messages: members can read messages in their groups
CREATE POLICY "Members can read group messages" ON community_messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM community_members
      WHERE community_members.group_id = community_messages.group_id
      AND community_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Members can create messages in their groups" ON community_messages
  FOR INSERT WITH CHECK (
    author_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM community_members
      WHERE community_members.group_id = community_messages.group_id
      AND community_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Authors can update their own messages" ON community_messages
  FOR UPDATE USING (author_id = auth.uid());

CREATE POLICY "Group moderators can update messages" ON community_messages
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM community_members
      WHERE community_members.group_id = community_messages.group_id
      AND community_members.user_id = auth.uid()
      AND community_members.role IN ('admin', 'moderator')
    )
  );

CREATE POLICY "Authors can delete their own messages" ON community_messages
  FOR DELETE USING (author_id = auth.uid());

CREATE POLICY "Group moderators can delete messages" ON community_messages
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM community_members
      WHERE community_members.group_id = community_messages.group_id
      AND community_members.user_id = auth.uid()
      AND community_members.role IN ('admin', 'moderator')
    )
  );

-- Create updated_at trigger
CREATE TRIGGER update_community_groups_updated_at
  BEFORE UPDATE ON community_groups
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_community_messages_updated_at
  BEFORE UPDATE ON community_messages
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Create function to update member count
CREATE OR REPLACE FUNCTION update_group_member_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE community_groups SET member_count = member_count + 1 WHERE id = NEW.group_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE community_groups SET member_count = member_count - 1 WHERE id = OLD.group_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for member count updates
CREATE TRIGGER update_member_count_on_insert
  AFTER INSERT ON community_members
  FOR EACH ROW
  EXECUTE FUNCTION update_group_member_count();

CREATE TRIGGER update_member_count_on_delete
  AFTER DELETE ON community_members
  FOR EACH ROW
  EXECUTE FUNCTION update_group_member_count();