import crypto from 'node:crypto';
import { query } from '../config/db.js';
import {
  hashPassword,
  verifyPassword,
  signToken,
  isValidGmail,
  createOAuthState,
  verifyOAuthState,
} from '../utils/authUtils.js';
import { getUserQuota } from '../services/quotaService.js';

function sanitizeUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    avatar_url: row.avatar_url || null,
    role: row.role,
    is_active: row.is_active,
    daily_limit: row.daily_limit,
    created_at: row.created_at,
  };
}

function getAdminEmails() {
  return (process.env.ADMIN_EMAIL || 'admin@gmail.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

function getGoogleOAuthConfig() {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const redirectUri = (
    process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5000/api/auth/google/callback'
  ).trim();
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').trim().replace(/\/$/, '');

  const isRealGoogleClientId = clientId.endsWith('.apps.googleusercontent.com');

  return {
    clientId,
    clientSecret,
    redirectUri,
    frontendUrl,
    enabled: Boolean(isRealGoogleClientId && clientSecret),
  };
}

/**
 * Find or auto-create a user from a verified Google profile.
 */
async function upsertGoogleUser({ email, name, avatarUrl }) {
  const adminEmails = getAdminEmails();
  const isAdminEmail = adminEmails.includes(email);

  const existingResult = await query(
    `SELECT id, name, email, avatar_url, password_hash, role, is_active, daily_limit, created_at
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [email]
  );

  let userRow = existingResult.rows[0] || null;

  if (!userRow) {
    const randomPasswordHash = hashPassword(crypto.randomBytes(24).toString('hex'));
    const assignedRole = isAdminEmail ? 'admin' : 'user';
    const defaultLimit = assignedRole === 'admin' ? 999 : 2;

    const created = await query(
      `INSERT INTO users (name, email, avatar_url, password_hash, role, is_active, daily_limit)
       VALUES ($1, $2, $3, $4, $5, TRUE, $6)
       RETURNING id, name, email, avatar_url, role, is_active, daily_limit, created_at`,
      [name || 'Google User', email, avatarUrl || null, randomPasswordHash, assignedRole, defaultLimit]
    );
    return created.rows[0];
  }

  if (!userRow.is_active) {
    const err = new Error(
      'Your account has been disabled by an administrator. Please contact support.'
    );
    err.statusCode = 403;
    err.code = 'ACCOUNT_DISABLED';
    throw err;
  }

  if (avatarUrl && (avatarUrl !== userRow.avatar_url || (name && name !== userRow.name))) {
    const updated = await query(
      `UPDATE users
       SET name = $1, avatar_url = $2
       WHERE id = $3
       RETURNING id, name, email, avatar_url, role, is_active, daily_limit, created_at`,
      [name || userRow.name, avatarUrl, userRow.id]
    );
    return updated.rows[0];
  }

  return userRow;
}

/**
 * GET /api/auth/config
 * Tells the frontend whether full Google OAuth redirect is configured.
 */
export function getAuthConfig(_req, res) {
  const { enabled } = getGoogleOAuthConfig();
  return res.status(200).json({ googleOAuthEnabled: enabled });
}

/**
 * GET /api/auth/google/redirect
 * Redirects the browser directly to Google's account chooser (OAuth 2.0).
 */
export function googleOAuthRedirect(_req, res) {
  const { clientId, redirectUri, frontendUrl, enabled } = getGoogleOAuthConfig();

  if (!enabled) {
    return res.redirect(
      `${frontendUrl}/?auth_error=${encodeURIComponent(
        'Google OAuth redirect requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env.'
      )}`
    );
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
    access_type: 'online',
    state: createOAuthState(),
  });

  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

/**
 * GET /api/auth/google/callback
 * Exchanges Google OAuth code for user's Gmail profile, creates/loads account,
 * and redirects back to the frontend with a signed JWT token.
 */
export async function googleOAuthCallback(req, res) {
  const { clientId, clientSecret, redirectUri, frontendUrl, enabled } = getGoogleOAuthConfig();

  try {
    if (!enabled) {
      return res.redirect(
        `${frontendUrl}/?auth_error=${encodeURIComponent('Google OAuth is not configured.')}`
      );
    }

    const code = String(req.query?.code || '');
    const oauthError = String(req.query?.error || '');
    const state = String(req.query?.state || '');

    if (oauthError) {
      return res.redirect(
        `${frontendUrl}/?auth_error=${encodeURIComponent('Google sign-in was cancelled.')}`
      );
    }

    if (!code) {
      return res.redirect(
        `${frontendUrl}/?auth_error=${encodeURIComponent('Missing Google authorization code.')}`
      );
    }

    if (!verifyOAuthState(state)) {
      return res.redirect(
        `${frontendUrl}/?auth_error=${encodeURIComponent('Invalid or expired sign-in session. Please try again.')}`
      );
    }

    // 1. Exchange authorization code for access token
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || 'Failed to exchange Google OAuth code.');
    }

    // 2. Fetch verified Google user profile
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await profileRes.json().catch(() => ({}));

    if (!profileRes.ok || !profile.email) {
      throw new Error('Could not retrieve your Gmail profile from Google.');
    }

    const userRow = await upsertGoogleUser({
      email: String(profile.email).trim().toLowerCase(),
      name: String(profile.name || profile.email.split('@')[0]).trim(),
      avatarUrl: profile.picture || null,
    });

    const token = signToken({ sub: userRow.id, email: userRow.email, role: userRow.role });
    return res.redirect(`${frontendUrl}/?auth_token=${encodeURIComponent(token)}`);
  } catch (err) {
    return res.redirect(
      `${frontendUrl}/?auth_error=${encodeURIComponent(err.message || 'Google sign-in failed.')}`
    );
  }
}

/**
 * Verify a Google Identity Services ID token against Google's tokeninfo endpoint.
 */
async function verifyGoogleIdToken(idToken) {
  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
  );
  const payload = await res.json().catch(() => ({}));

  if (!res.ok || !payload.email) {
    throw new Error('Google sign-in token is invalid or expired.');
  }

  const configuredClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  if (configuredClientId && payload.aud !== configuredClientId) {
    throw new Error('Google sign-in client ID mismatch.');
  }

  if (payload.email_verified !== 'true' && payload.email_verified !== true) {
    throw new Error('Your Google account email must be verified.');
  }

  return {
    email: String(payload.email).trim().toLowerCase(),
    name: String(payload.name || payload.email.split('@')[0]).trim(),
    avatarUrl: payload.picture || null,
  };
}

/**
 * POST /api/auth/google
 * Supports GIS credential token OR local dev Gmail quick-connect when OAuth isn't configured yet.
 */
export async function googleConnect(req, res, next) {
  try {
    const credential = req.body?.credential;
    const configuredClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();

    if (credential) {
      const profile = await verifyGoogleIdToken(credential);
      const userRow = await upsertGoogleUser(profile);
      const user = sanitizeUser(userRow);
      const token = signToken({ sub: user.id, email: user.email, role: user.role });
      const quota = await getUserQuota(user.id, user.role, user.daily_limit);
      return res.status(200).json({ token, user, quota });
    }

    if (getGoogleOAuthConfig().enabled || process.env.NODE_ENV === 'production') {
      return res.status(400).json({ error: 'Please sign in using Google OAuth.' });
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!isValidGmail(email)) {
      return res.status(400).json({
        error: 'Please enter a valid Gmail address (example@gmail.com).',
      });
    }

    const adminEmails = getAdminEmails();
    const isAdminEmail = adminEmails.includes(email);
    const existing = await query('SELECT * FROM users WHERE email = $1 LIMIT 1', [email]);
    const existingRow = existing.rows[0] || null;

    if (isAdminEmail || existingRow?.role === 'admin') {
      const password = String(req.body?.password || '');
      if (!password) {
        return res.status(401).json({
          error: 'Administrator account requires your admin password.',
          code: 'ADMIN_PASSWORD_REQUIRED',
        });
      }
      const validPass = existingRow
        ? verifyPassword(password, existingRow.password_hash)
        : password === (process.env.ADMIN_PASSWORD || 'Admin@123');
      if (!validPass) {
        return res.status(401).json({ error: 'Invalid administrator password.' });
      }
    }

    const displayName = email
      .split('@')[0]
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

    const userRow = await upsertGoogleUser({ email, name: displayName, avatarUrl: null });
    const user = sanitizeUser(userRow);
    const token = signToken({ sub: user.id, email: user.email, role: user.role });
    const quota = await getUserQuota(user.id, user.role, user.daily_limit);

    return res.status(200).json({ token, user, quota });
  } catch (err) {
    if (err.code === 'ACCOUNT_DISABLED') {
      return res.status(403).json({ error: err.message, code: 'ACCOUNT_DISABLED' });
    }
    return next(err);
  }
}

/**
 * POST /api/auth/login
 * Sign in with Gmail + password.
 * - Existing accounts (User or Admin): strictly verifies password & active status.
 * - New @gmail.com accounts: seamlessly creates a User account (2 links/day) with that password
 *   so no separate Sign Up page is needed.
 */
export async function login(req, res, next) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const rememberMe = req.body?.rememberMe !== false;

    if (!email || !password) {
      return res.status(400).json({ error: 'Please enter both your Gmail and password.' });
    }

    if (!isValidGmail(email)) {
      return res.status(400).json({ error: 'Please use a valid Gmail address (example@gmail.com).' });
    }

    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 6 and 128 characters long.' });
    }

    const result = await query(
      `SELECT id, name, email, avatar_url, password_hash, role, is_active, daily_limit, created_at
       FROM users
       WHERE email = $1
       LIMIT 1`,
      [email]
    );

    let row = result.rows[0] || null;

    if (!row) {
      const displayName = email
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      const passwordHash = hashPassword(password);

      const created = await query(
        `INSERT INTO users (name, email, password_hash, role, is_active, daily_limit)
         VALUES ($1, $2, $3, 'user', TRUE, 2)
         RETURNING id, name, email, avatar_url, role, is_active, daily_limit, created_at`,
        [displayName || 'Gmail User', email, passwordHash]
      );
      row = created.rows[0];
    } else {
      if (!verifyPassword(password, row.password_hash)) {
        return res.status(401).json({ error: 'Invalid Gmail or password.' });
      }

      if (!row.is_active) {
        return res.status(403).json({
          error: 'Your account has been disabled by an administrator. Please contact support.',
          code: 'ACCOUNT_DISABLED',
        });
      }
    }

    const user = sanitizeUser(row);
    const expiresInSeconds = rememberMe ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
    const token = signToken({ sub: user.id, email: user.email, role: user.role }, expiresInSeconds);
    const quota = await getUserQuota(user.id, user.role, user.daily_limit);

    return res.status(200).json({ token, user, quota });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/auth/me
 * Return authenticated user profile and fresh daily quota.
 */
export async function getMe(req, res, next) {
  try {
    const user = sanitizeUser(req.user);
    const quota = await getUserQuota(user.id, user.role, user.daily_limit);
    return res.status(200).json({ user, quota });
  } catch (err) {
    return next(err);
  }
}
