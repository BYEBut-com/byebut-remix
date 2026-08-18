const DEFAULT_PRODUCTION_BACKEND_URL = 'https://byebut-remix-production.up.railway.app';
const LOCAL_BACKEND_URL = 'http://localhost:3002';

function isAbsoluteUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

export function getBackendBaseUrl(): string {
  const configuredUrl = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL;

  if (configuredUrl && isAbsoluteUrl(configuredUrl)) {
    return configuredUrl.replace(/\/$/, '');
  }

  return process.env.NODE_ENV === 'production'
    ? DEFAULT_PRODUCTION_BACKEND_URL
    : LOCAL_BACKEND_URL;
}
