/// <reference types="next" />
/// <reference types="next/image-types/global" />

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      VITE_API_URL?: string;
      VITE_SUPABASE_URL?: string;
      VITE_SUPABASE_PUBLISHABLE_KEY?: string;
      VITE_SUPABASE_ANON_KEY?: string;
      VITE_POSTHOG_KEY?: string;
      VITE_POSTHOG_HOST?: string;
      VITE_CRM_ENABLED?: string;
      VITE_CRM_PROVIDER?: string;
      VITE_CRM_API_KEY?: string;
      VITE_CRM_ENDPOINT?: string;
      VITE_WS_URL?: string;
      VITE_WS_ENABLED?: string;
    }
  }

  interface ImportMetaEnv {
    VITE_API_URL?: string;
    VITE_SUPABASE_URL?: string;
    VITE_SUPABASE_PUBLISHABLE_KEY?: string;
    VITE_SUPABASE_ANON_KEY?: string;
    VITE_POSTHOG_KEY?: string;
    VITE_POSTHOG_HOST?: string;
    VITE_CRM_ENABLED?: string;
    VITE_CRM_PROVIDER?: string;
    VITE_CRM_API_KEY?: string;
    VITE_CRM_ENDPOINT?: string;
    VITE_WS_URL?: string;
    VITE_WS_ENABLED?: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

export {};
