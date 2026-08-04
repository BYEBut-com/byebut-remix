import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import App from './App.tsx';
import './index.css';
import { initAnalytics } from './lib/analytics';
import * as Sentry from "@sentry/react";

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';

// Initialize Sentry
Sentry.init({
  dsn: "https://eb33b64cb1690e9a62b838525c65ad9a@o4511848104198144.ingest.us.sentry.io/4511848136310784",
  dataCollection: {
    // To disable sending user data and HTTP bodies, uncomment the lines below. For more info visit:
    // https://docs.sentry.io/platforms/javascript/guides/react/configuration/options/#dataCollection
    // userInfo: false,
    // httpBodies: []
  },
  integrations: [
    Sentry.browserTracingIntegration(),
    Sentry.replayIntegration()
  ],
  // Tracing
  tracesSampleRate: 1.0, //  Capture 100% of the transactions
  // Set 'tracePropagationTargets' to control for which URLs distributed tracing should be enabled
  tracePropagationTargets: [
    "localhost",
    /^https:\/\/your-api\.vercel\.app/,
    /^https:\/\/byebut\.com/,
    /^https:\/\/.*\.byebut\.com/,
    new RegExp(`^${API_BASE.replace(/https?:\/\//, '').replace(/\./g, '\\.')}`)
  ],
  // Session Replay
  replaysSessionSampleRate: 0.1, // This sets the sample rate at 10%. You may want to change it to 100% while in development and then sample at a lower rate in production.
  replaysOnErrorSampleRate: 1.0, // If you're not already sampling the entire session, change the sample rate to 100% when sampling sessions where errors occur.
  // Enable logs to be sent to Sentry
  enableLogs: true
});

// Initialize PostHog before rendering
initAnalytics();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

