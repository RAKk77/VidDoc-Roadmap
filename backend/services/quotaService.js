import { query } from '../config/db.js';
import { hashPassword } from '../utils/authUtils.js';

/**
 * Return today's URL paste usage and remaining daily quota for a user.
 * Admins have unlimited daily URLs.
 */
export async function getUserQuota(userId, role, dailyLimit) {
  const result = await query(
    `SELECT COUNT(*)::int AS used_today
     FROM user_url_usage
     WHERE user_id = $1
       AND used_at >= CURRENT_DATE`,
    [userId]
  );

  const usedToday = result.rows[0]?.used_today || 0;
  const isUnlimited = role === 'admin';
  const limit = Number.isInteger(dailyLimit) ? dailyLimit : 2;
  const remainingToday = isUnlimited ? null : Math.max(0, limit - usedToday);

  return {
    dailyLimit: limit,
    usedToday,
    remainingToday,
    isUnlimited,
  };
}

/**
 * Record one URL paste usage event for a user (cannot be bypassed by deleting a lesson).
 */
export async function recordUrlUsage(userId, sourceUrl) {
  await query(
    `INSERT INTO user_url_usage (user_id, source_url)
     VALUES ($1, $2)`,
    [userId, sourceUrl]
  );
}

/**
 * Auto-delete non-admin user videos whose 7-day retention window (expires_at) has passed.
 * Admin videos are permanent (expires_at IS NULL) and never auto-deleted.
 */
export async function purgeExpiredLessons() {
  try {
    // Ensure admin lessons never have an expiry timestamp
    await query(
      `UPDATE video_lessons
       SET expires_at = NULL
       WHERE expires_at IS NOT NULL
         AND user_id IN (SELECT id FROM users WHERE role = 'admin')`
    );

    const result = await query(
      `DELETE FROM video_lessons
       WHERE expires_at IS NOT NULL
         AND expires_at <= CURRENT_TIMESTAMP
         AND user_id IN (SELECT id FROM users WHERE role <> 'admin')
       RETURNING id`
    );
    if (result.rowCount > 0) {
      console.log(`[Retention] Auto-deleted ${result.rowCount} expired user video lesson(s) (>7 days).`);
    }
    return result.rowCount;
  } catch (err) {
    console.warn('[Retention] Failed to purge expired video lessons:', err.message);
    return 0;
  }
}

/**
 * Ensure a default Admin account exists on startup (configured via .env).
 * Also attaches any legacy unowned video_lessons (user_id IS NULL) to the Admin.
 */
export async function seedDefaultAdmin() {
  const adminName = (process.env.ADMIN_NAME || 'Admin').trim();
  const adminEmails = (process.env.ADMIN_EMAIL || 'admin@gmail.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123';

  let primaryAdminId = null;

  for (const adminEmail of adminEmails) {
    const existing = await query('SELECT id FROM users WHERE email = $1 LIMIT 1', [adminEmail]);

    if (existing.rows.length === 0) {
      const passwordHash = hashPassword(adminPassword);
      const inserted = await query(
        `INSERT INTO users (name, email, password_hash, role, is_active, daily_limit)
         VALUES ($1, $2, $3, 'admin', TRUE, 999)
         RETURNING id`,
        [adminName, adminEmail, passwordHash]
      );
      if (!primaryAdminId) primaryAdminId = inserted.rows[0].id;
      console.log(`[Auth] Seeded Admin account: ${adminEmail}`);
    } else {
      if (!primaryAdminId) primaryAdminId = existing.rows[0].id;
    }
  }

  // Migrate any pre-auth legacy lessons so they belong to the primary admin cleanly
  if (primaryAdminId) {
    await query('UPDATE video_lessons SET user_id = $1 WHERE user_id IS NULL', [primaryAdminId]);
  }
}

