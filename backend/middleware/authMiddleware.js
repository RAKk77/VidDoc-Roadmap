import { query } from '../config/db.js';
import { verifyToken } from '../utils/authUtils.js';

/**
 * Verify Bearer JWT and load live user record from PostgreSQL.
 * Immediately blocks disabled accounts even if their token has not expired yet.
 */
export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Please sign in with your Gmail account to continue.' });
    }

    const token = authHeader.slice(7).trim();
    const decoded = verifyToken(token);

    const result = await query(
      `SELECT id, name, email, avatar_url, role, is_active, daily_limit, created_at
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [decoded.sub]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Account not found. Please sign in again.' });
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return res.status(403).json({
        error: 'Your account has been disabled by an administrator. Please contact support.',
        code: 'ACCOUNT_DISABLED',
      });
    }

    req.user = user;
    return next();
  } catch (err) {
    return res.status(401).json({ error: err.message || 'Invalid or expired session.' });
  }
}

/**
 * Restrict endpoint to Admin users only.
 */
export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  return next();
}

