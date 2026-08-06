/**
 * Vercel Serverless Function for ByeBut Backend
 * Wraps the Express app to run on Vercel using serverless-http
 */

import app from '../server/index.js';
import serverless from 'serverless-http';

// Define allowed origins (same as backend Express)
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS || process.env.FRONTEND_URL || 'http://localhost:3000'
).split(',').map(o => o.trim());

// Add production domains to allowed origins
if (process.env.NODE_ENV === 'production') {
  allowedOrigins.push('https://www.byebut.com');
  allowedOrigins.push('https://byebut.com');
  allowedOrigins.push('https://byebut-remix-idvt05iuj-byebut.vercel.app');
}

// Allow any localhost port in development
const isDevelopment = process.env.NODE_ENV !== 'production';

// Wrap the Express app with serverless-http for Vercel compatibility
const handler = serverless(app);

// Export as Vercel serverless function handler
export default async (req: any, res: any) => {
  const origin = req.headers?.origin;

  // Handle OPTIONS preflight requests directly to avoid redirects
  if (req.method === 'OPTIONS') {
    // Determine if origin is allowed
    let allowedOrigin = '';
    if (!origin) {
      allowedOrigin = '*';
    } else if (isDevelopment && (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'))) {
      allowedOrigin = origin;
    } else if (allowedOrigins.includes(origin)) {
      allowedOrigin = origin;
    }

    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, X-Tenant-ID, sentry-trace, baggage');
      res.setHeader('Access-Control-Allow-Credentials', allowedOrigin !== '*' ? 'true' : 'false');
      res.setHeader('Access-Control-Max-Age', '86400');
      res.status(204).end();
      return;
    }
  }

  // Handle other requests through the Express app
  return handler(req, res);
};
