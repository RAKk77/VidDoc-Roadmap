import { query } from '../config/db.js';
import { purgeExpiredLessons } from '../services/quotaService.js';

/**
 * GET /api/admin/stats
 * High-level overview metrics for the Admin Dashboard.
 */
export async function getAdminStats(_req, res, next) {
  try {
    await purgeExpiredLessons();

    const [usersStats, usageStats, lessonsStats] = await Promise.all([
      query(`
        SELECT
          COUNT(*)::int AS total_users,
          COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active_users,
          COUNT(*) FILTER (WHERE is_active = FALSE)::int AS disabled_users,
          COUNT(*) FILTER (WHERE role = 'admin')::int AS admin_count
        FROM users
      `),
      query(`
        SELECT COUNT(*)::int AS links_today
        FROM user_url_usage
        WHERE used_at >= CURRENT_DATE
      `),
      query(`
        SELECT COUNT(*)::int AS active_videos
        FROM video_lessons
        WHERE expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP
      `),
    ]);

    return res.status(200).json({
      stats: {
        ...usersStats.rows[0],
        links_today: usageStats.rows[0]?.links_today || 0,
        active_videos: lessonsStats.rows[0]?.active_videos || 0,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/admin/users
 * List all accounts with their daily limit, today's usage, active video count, and status.
 */
export async function listUsers(_req, res, next) {
  try {
    const result = await query(`
      SELECT
        u.id,
        u.name,
        u.email,
        u.role,
        u.is_active,
        u.daily_limit,
        u.created_at,
        COALESCE(today_u.used_today, 0)::int AS used_today,
        COALESCE(vids.video_count, 0)::int AS video_count
      FROM users u
      LEFT JOIN (
        SELECT user_id, COUNT(*)::int AS used_today
        FROM user_url_usage
        WHERE used_at >= CURRENT_DATE
        GROUP BY user_id
      ) today_u ON today_u.user_id = u.id
      LEFT JOIN (
        SELECT user_id, COUNT(*)::int AS video_count
        FROM video_lessons
        WHERE expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP
        GROUP BY user_id
      ) vids ON vids.user_id = u.id
      ORDER BY (u.role = 'admin') DESC, u.created_at DESC
    `);

    return res.status(200).json({ users: result.rows });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/admin/users/:id/limit
 * Set a specific user's daily URL paste limit (0 to 1000).
 */
export async function updateUserLimit(req, res, next) {
  try {
    const userId = Number.parseInt(req.params.id, 10);
    const dailyLimit = Number.parseInt(req.body?.dailyLimit, 10);

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    if (!Number.isInteger(dailyLimit) || dailyLimit < 0 || dailyLimit > 1000) {
      return res.status(400).json({
        error: 'Daily URL limit must be a whole number between 0 and 1000.',
      });
    }

    const result = await query(
      `UPDATE users
       SET daily_limit = $1
       WHERE id = $2
       RETURNING id, name, email, role, is_active, daily_limit, created_at`,
      [dailyLimit, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.status(200).json({ user: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/admin/users/:id/status
 * Enable or disable a user account. Prevents an admin from disabling themselves.
 */
export async function updateUserStatus(req, res, next) {
  try {
    const userId = Number.parseInt(req.params.id, 10);
    const { isActive } = req.body || {};

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ error: 'isActive must be true or false.' });
    }

    if (userId === req.user.id && !isActive) {
      return res.status(400).json({
        error: 'You cannot disable your own administrator account.',
      });
    }

    const result = await query(
      `UPDATE users
       SET is_active = $1
       WHERE id = $2
       RETURNING id, name, email, role, is_active, daily_limit, created_at`,
      [isActive, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.status(200).json({ user: result.rows[0] });
  } catch (err) {
    return next(err);
  }
}

