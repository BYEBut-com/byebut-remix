// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/// <reference types="next" />
/// <reference types="next/image-types/global" />

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      NEXT_PUBLIC_API_URL?: string;
      NEXT_PUBLIC_BACKEND_URL?: string;
      NEXT_PUBLIC_BACKEND_WS_URL?: string;
      NEXT_PUBLIC_RUST_SIDECAR_URL?: string;
      NEXT_PUBLIC_RUST_SIDECAR_WS_URL?: string;
      NEXT_PUBLIC_PREDICTION_SIDECAR_URL?: string;
      NEXT_PUBLIC_MEDIA_SIDECAR_URL?: string;
      NEXT_PUBLIC_SWARM_API_URL?: string;
      NEXT_PUBLIC_SUPABASE_URL?: string;
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
      NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
      NEXT_PUBLIC_CRM_ENABLED?: string;
      NEXT_PUBLIC_CRM_PROVIDER?: string;
      NEXT_PUBLIC_CRM_API_KEY?: string;
      NEXT_PUBLIC_CRM_ENDPOINT?: string;
      NEXT_PUBLIC_WS_URL?: string;
      NEXT_PUBLIC_WS_ENABLED?: string;
      NEXT_PUBLIC_FACTCHECK_URL?: string;
      NEXT_PUBLIC_FACTCHECK_API_KEY?: string;
    }
  }

  interface ImportMetaEnv {
    NEXT_PUBLIC_API_URL?: string;
    NEXT_PUBLIC_BACKEND_URL?: string;
    NEXT_PUBLIC_BACKEND_WS_URL?: string;
    NEXT_PUBLIC_RUST_SIDECAR_URL?: string;
    NEXT_PUBLIC_RUST_SIDECAR_WS_URL?: string;
    NEXT_PUBLIC_PREDICTION_SIDECAR_URL?: string;
    NEXT_PUBLIC_MEDIA_SIDECAR_URL?: string;
    NEXT_PUBLIC_SWARM_API_URL?: string;
    NEXT_PUBLIC_SUPABASE_URL?: string;
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
    NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
    NEXT_PUBLIC_CRM_ENABLED?: string;
    NEXT_PUBLIC_CRM_PROVIDER?: string;
    NEXT_PUBLIC_CRM_API_KEY?: string;
    NEXT_PUBLIC_CRM_ENDPOINT?: string;
    NEXT_PUBLIC_WS_URL?: string;
    NEXT_PUBLIC_WS_ENABLED?: string;
    NEXT_PUBLIC_FACTCHECK_URL?: string;
    NEXT_PUBLIC_FACTCHECK_API_KEY?: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

export {};
