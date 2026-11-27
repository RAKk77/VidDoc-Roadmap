import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/authRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import lessonRoutes from './routes/lessonRoutes.js';
import { testConnection } from './config/db.js';
import { seedDefaultAdmin, purgeExpiredLessons } from './services/quotaService.js';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 5000);
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

app.use(
  cors({
    origin: CORS_ORIGIN.split(',').map((origin) => origin.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'VidDoc Roadmap API',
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
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    error: err.message || 'Internal server error.',
  });
});

async function startServer() {
  try {
    await testConnection();
    await seedDefaultAdmin();
    await purgeExpiredLessons();

    // Auto-delete user videos older than 7 days every hour
    setInterval(() => {
      purgeExpiredLessons();
    }, 60 * 60 * 1000);
  } catch (err) {
    console.warn(
      '[PostgreSQL] Initial setup warning (ensure PostgreSQL is running and schema.sql is applied):',
      err.message
    );
  }

  app.listen(PORT, () => {
    console.log(`[Server] VidDoc Roadmap API listening on http://localhost:${PORT}`);
  });
}

startServer();
