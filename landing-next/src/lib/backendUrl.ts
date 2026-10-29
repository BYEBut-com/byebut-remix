// Backend URL utility - placeholder implementation
export function getBackendBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002'
      : '';
  }

  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
}
