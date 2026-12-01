import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';

import { ENV } from './config/env.js';
import apiRouter from './routes/index.js';
import { notFound } from './middlewares/notFound.middleware.js';
import { errorHandler } from './middlewares/error.middleware.js';

const app = express();

// Security HTTP headers
app.use(helmet());

// CORS configuration supporting credentials (cookies)
const configuredOrigins = (ENV.CLIENT_URL || '')
  .split(',')
  .map((url) => url.trim())
  .filter(Boolean);

const defaultOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5001',
  'http://localhost:5002',
  'http://localhost:3000',
];

const allowedOrigins = new Set([...configuredOrigins, ...defaultOrigins]);

const isAllowedOrigin = (origin) => {
  if (!origin) return true; // Mobile apps, curl, Postman
  if (allowedOrigins.has(origin)) return true;
  try {
    const { hostname } = new URL(origin);
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname.startsWith('192.168.') ||
      hostname.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(hostname) ||
      hostname.endsWith('.local') ||
      hostname === 'gymezy.com' ||
      hostname.endsWith('.gymezy.com')
    ) {
      return true;
    }
  } catch {
    // ignore invalid URL
  }
  return false;
};

app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);

// Razorpay webhook requires raw Buffer body for HMAC signature verification before express.json()
app.use('/api/v1/payments/webhook', express.raw({ type: 'application/json' }));

// Request body parsers (50mb to allow high-res base64 media uploads before compression)
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Cookie parser for reading HTTP-only JWT cookies
app.use(cookieParser());

// Request logging in development
if (!ENV.IS_PRODUCTION) {
  app.use(morgan('dev'));
}

// Root welcome route
app.get('/', (_req, res) => {
  res.json({
    status: 'online',
    platform: 'GYMEZY Backend Middleware API',
    version: '1.0.0',
    documentation: '/api/v1/health',
  });
});

// Deep-link redirect page for shared gym URLs (clickable HTTPS -> opens GYMEZY app)
app.get('/api/v1/share/gym/:gymId', (req, res) => {
  const safeId = String(req.params.gymId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const deepLink = safeId ? `gymezy://gym/${safeId}` : 'gymezy://home';
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'"
  );
  res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="refresh" content="0;url=${deepLink}" />
  <title>Open in GYMEZY</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #0f172a; color: #f8fafc; text-align: center; padding: 24px; }
    .card { max-width: 360px; background: #1e293b; border-radius: 16px; padding: 28px 24px; box-shadow: 0 10px 30px rgba(0,0,0,0.3); }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; color: #94a3b8; margin: 0 0 20px; }
    a.btn { display: inline-block; background: #003882; color: #ffffff; text-decoration: none; font-weight: 700; padding: 12px 24px; border-radius: 10px; font-size: 15px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Opening GYMEZY...</h1>
    <p>Tap below if the GYMEZY app does not open automatically.</p>
    <a class="btn" href="${deepLink}">Open in GYMEZY App</a>
  </div>
  <script>window.location.replace("${deepLink}");</script>
</body>
</html>`);
});

// Mount API v1 Routes
app.use('/api/v1', apiRouter);

// Catch-all 404 handler for undefined routes
app.use(notFound);

// Centralized Global Error Handler
app.use(errorHandler);

export default app;
