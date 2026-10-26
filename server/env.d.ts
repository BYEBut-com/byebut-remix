// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

declare namespace NodeJS {
  interface ProcessEnv {
    ALLOWED_ORIGINS?: string;
    ADMIN_EMAILS?: string;
    ADMIN_HEALTH_TOKEN?: string;
    AWS_ACCESS_KEY_ID?: string;
    AWS_SECRET_ACCESS_KEY?: string;
    AWS_SES_REGION?: string;
    CLIMATETRADE_API_KEY?: string;
    DB_CONNECTION_TIMEOUT_MS?: string;
    DB_HOST?: string;
    DB_IDLE_TIMEOUT_MS?: string;
    DB_MAX_CONNECTIONS?: string;
    DB_MIN_CONNECTIONS?: string;
    DB_NAME?: string;
    DB_PASSWORD?: string;
    DB_PORT?: string;
    DB_SSL?: string;
    DB_SSL_REJECT_UNAUTHORIZED?: string;
    DD_API_KEY?: string;
    DD_APP_KEY?: string;
    DD_ENV?: string;
    DD_SERVICE?: string;
    DD_SITE?: string;
    DD_VERSION?: string;
    DEVICE_JWT_SECRET?: string;
    DOWNLOAD_LINUX_APPIMAGE_SHA256?: string;
    DOWNLOAD_LINUX_APPIMAGE_URL?: string;
    DOWNLOAD_LINUX_DEB_SHA256?: string;
    DOWNLOAD_LINUX_DEB_URL?: string;
    DOWNLOAD_MAC_DMG_URL?: string;
    DOWNLOAD_MAC_SHA256?: string;
    DOWNLOAD_WIN_EXE_SHA256?: string;
    DOWNLOAD_WIN_EXE_URL?: string;
    DOWNLOAD_WIN_MSI_SHA256?: string;
    DOWNLOAD_WIN_MSI_URL?: string;
    ENCRYPTION_KEY?: string;
    ENABLE_AUXILIARY_JOBS?: string;
    FORCE_SIMULATION_MODE?: string;
    FRONTEND_URL?: string;
    GOLD_STANDARD_API_KEY?: string;
    INTERNAL_API_KEY?: string;
    JWT_SECRET?: string;
    MERCADOPAGO_ACCESS_TOKEN?: string;
    MERCADOPAGO_PUBLIC_KEY?: string;
    MERCADOPAGO_WEBHOOK_SECRET?: string;
    NODE_ENV?: 'development' | 'test' | 'production';
    POSTHOG_API_KEY?: string;
    POSTHOG_DASHBOARD_URL?: string;
    POSTHOG_HOST?: string;
    PORT?: string;
    R2_ACCESS_KEY_ID?: string;
    R2_ACCOUNT_ID?: string;
    R2_BUCKET?: string;
    R2_BUCKET_NAME?: string;
    R2_ENDPOINT?: string;
    R2_PUBLIC_BASE_URL?: string;
    R2_SECRET_ACCESS_KEY?: string;
    REDIS_TLS?: string;
    REDIS_URL?: string;
    RUST_AUTONOMOUS_SIDECAR_URL?: string;
    RUST_MEDIA_SIDECAR_URL?: string;
    RUST_PREDICTION_SIDECAR_URL?: string;
    RUST_SIDECAR_URL?: string;
    SENDGRID_API_KEY?: string;
    SENDGRID_FROM_EMAIL?: string;
    SENDGRID_FROM_NAME?: string;
    SES_FROM_EMAIL?: string;
    SESSION_SECRET?: string;
    STRIPE_PUBLISHABLE_KEY?: string;
    STRIPE_SECRET_KEY?: string;
    STRIPE_WEBHOOK_SECRET?: string;
    SUPABASE_SECRET_KEY?: string;
    SUPABASE_SERVICE_ROLE_KEY?: string;
    SUPABASE_URL?: string;
    TWILIO_ACCOUNT_SID?: string;
    TWILIO_AUTH_TOKEN?: string;
    TWILIO_FROM_NUMBER?: string;
    VERRA_API_KEY?: string;
    VITE_API_URL?: string;
    SUPABASE_ANON_KEY?: string;
  }
}
