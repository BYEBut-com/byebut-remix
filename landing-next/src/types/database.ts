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
          user_id: string;
          device_type: 'phone' | 'tablet' | 'computer' | 'smart_tv' | 'console';
          storage_mode: 'local' | 'cloud' | 'hybrid';
          metadata: Record<string, unknown>;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          device_id: string;
          user_id: string;
          device_type: 'phone' | 'tablet' | 'computer' | 'smart_tv' | 'console';
          storage_mode?: 'local' | 'cloud' | 'hybrid';
          metadata?: Record<string, unknown>;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          device_id?: string;
          user_id?: string;
          device_type?: 'phone' | 'tablet' | 'computer' | 'smart_tv' | 'console';
          storage_mode?: 'local' | 'cloud' | 'hybrid';
          metadata?: Record<string, unknown>;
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
