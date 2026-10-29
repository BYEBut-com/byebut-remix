/**
 * Database Types for Supabase
 *
 * Auto-generated / standardized schema definitions for ByeBut
 */

export interface Database {
  public: {
    Tables: {
      devices_unified: {
        Row: {
          id: string;
          device_id: string;
          device_uuid: string | null;
          account_id: string | null;
          owner_id: string;
          user_id: string | null;
          device_type: 'phone' | 'tablet' | 'laptop' | 'tv' | 'other';
          device_platform: string | null;
          device_name: string | null;
          storage_mode: 'local' | 'cloud' | 'hybrid';
          metadata: Record<string, unknown> | null;
          status: string;
          last_heartbeat: string | null;
          last_seen: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          device_id: string;
          device_uuid?: string | null;
          account_id?: string | null;
          owner_id?: string;
          user_id?: string | null;
          device_type: 'phone' | 'tablet' | 'laptop' | 'tv' | 'other';
          device_platform?: string | null;
          device_name?: string | null;
          storage_mode?: 'local' | 'cloud' | 'hybrid';
          metadata?: Record<string, unknown> | null;
          status?: string;
          last_heartbeat?: string | null;
          last_seen?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          device_id?: string;
          device_uuid?: string | null;
          account_id?: string | null;
          owner_id?: string;
          user_id?: string | null;
          device_type?: 'phone' | 'tablet' | 'laptop' | 'tv' | 'other';
          device_platform?: string | null;
          device_name?: string | null;
          storage_mode?: 'local' | 'cloud' | 'hybrid';
          metadata?: Record<string, unknown> | null;
          status?: string;
          last_heartbeat?: string | null;
          last_seen?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      [key: string]: any;
    };
    Views: {
      [key: string]: any;
    };
    Functions: {
      [key: string]: any;
    };
    Enums: {
      [key: string]: any;
    };
  };
  [key: string]: any;
}
