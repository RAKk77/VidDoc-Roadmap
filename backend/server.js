import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/authRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import lessonRoutes from './routes/lessonRoutes.js';
import { testConnection, initDatabaseSchema } from './config/db.js';
import { seedDefaultAdmin, purgeExpiredLessons } from './services/quotaService.js';
import { getActiveGeminiModels } from './services/geminiService.js';

dotenv.config();

const app = express();
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT || 5000);
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';
const allowedOrigins = CORS_ORIGIN.split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow server-to-server, curl, health checks, and browser redirect callbacks
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/$/, '');
      if (allowedOrigins.includes('*') || allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'VidDoc Roadmap API',
    version: '2.5.0',
    engine: 'dual-gemini+keyless-innertube',
    models: getActiveGeminiModels(),
    timestamp: new Date().toISOString(),
  });
});

// Auth, Admin, and Lesson routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/lessons', lessonRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Centralized error handler
app.use((err, _req, res, _next) => {
  console.error('[API Error]', err);
  const statusCode = err.statusCode || (err.status >= 400 && err.status < 600 ? err.status : 500);
  let cleanMessage = err.message || 'Internal server error.';
  if (typeof cleanMessage === 'string' && cleanMessage.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(cleanMessage);
      if (parsed?.error?.message) {
        cleanMessage = parsed.error.message;
      }
    } catch {
      // keep original message
    }
  }
  res.status(statusCode).json({
    error: cleanMessage,
  });
});

async function startServer() {
  try {
    await testConnection();
    await initDatabaseSchema();
    await seedDefaultAdmin();
    await purgeExpiredLessons();

    // Auto-delete user videos older than 7 days every hour
    setInterval(() => {
      purgeExpiredLessons();
    }, 60 * 60 * 1000);
  } catch (err) {
    console.warn(
      '[PostgreSQL] Initial setup warning (ensure PostgreSQL/Neon DATABASE_URL is configured):',
      err.message
    );
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] VidDoc Roadmap API listening on port ${PORT}`);
  });
}

startServer();
