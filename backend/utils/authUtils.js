import crypto from 'node:crypto';

/**
 * Read JWT_SECRET lazily at call time so dotenv.config() is always respected
 * regardless of ESM import order.
 */
function getJwtSecret() {
  const secret = (process.env.JWT_SECRET || '').trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    console.warn('[Security] WARNING: JWT_SECRET is not set in production environment!');
  }
  return 'viddoc_roadmap_fallback_dev_secret_change_me';
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

/**
 * Hash a plaintext password using scrypt with a random 16-byte salt.
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Constant-time verification of a password against a stored scrypt hash.
 */
export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

/**
 * Sign a standard HS256 JWT token (default 7 days expiry).
 */
export function signToken(payload, expiresInSeconds = 7 * 24 * 60 * 60) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + expiresInSeconds,
    })
  );
  const signature = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${header}.${body}.${signature}`;
}

/**
 * Verify and decode an HS256 JWT token. Throws if invalid, wrong alg, or expired.
 */
export function verifyToken(token) {
  if (!token || typeof token !== 'string' || token.length > 4096) {
    throw new Error('Missing authentication token.');
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }

  const [header, body, sig] = parts;

  const decodedHeader = JSON.parse(base64UrlDecode(header));
  if (decodedHeader?.alg !== 'HS256') {
    throw new Error('Unsupported authentication token algorithm.');
  }

  const expectedSig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new Error('Invalid authentication signature.');
  }

  const decoded = JSON.parse(base64UrlDecode(body));
  const now = Math.floor(Date.now() / 1000);
  if (decoded.exp && decoded.exp < now) {
    throw new Error('Authentication session expired. Please sign in again.');
  }

  return decoded;
}

/**
 * Sign a short-lived stateless HMAC OAuth state token (10-min TTL) for CSRF protection.
 */
export function createOAuthState() {
  const nonce = crypto.randomBytes(16).toString('hex');
  return signToken({ purpose: 'google_oauth_state', nonce }, 10 * 60);
}

/**
 * Verify a Google OAuth state token to prevent login CSRF attacks.
 */
export function verifyOAuthState(stateToken) {
  try {
    const decoded = verifyToken(stateToken);
    return decoded?.purpose === 'google_oauth_state';
  } catch {
    return false;
  }
}

/**
 * Validate standard Gmail address format (user@gmail.com, bounded length).
 */
export function isValidGmail(email) {
  if (typeof email !== 'string' || email.length > 254) return false;
  const normalized = email.trim().toLowerCase();
  return /^[a-z0-9._%+-]+@gmail\.com$/.test(normalized);
}

