import { query } from '../config/db.js';
import { extractVideoContent, cleanupTempDir } from '../services/ytdlpService.js';
import { generateLessonArtifacts } from '../services/geminiService.js';
import { getUserQuota, recordUrlUsage } from '../services/quotaService.js';

const SUPPORTED_LANGUAGES = new Set(['English', 'English + Khmer']);

/**
 * Check if a hostname or IP points to loopback, private LAN, or cloud metadata (SSRF defense).
 */
function isPrivateOrBlockedHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }

  // Block IPv4 loopback (127.0.0.0/8), private LAN (10/8, 172.16/12, 192.168/16),
  // link-local / AWS+Render metadata (169.254.0.0/16), CGNAT (100.64.0.0/10)
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }

  // Block IPv6 unique-local (fc00::/7) and link-local (fe80::/10)
  if (/^(fc|fd|fe[89ab])/i.test(host) && host.includes(':')) {
    return true;
  }

  return false;
}

/**
 * Validate that a string is a safe, well-formed public HTTP/HTTPS video URL (SSRF-safe).
 */
function validateVideoUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    if (isPrivateOrBlockedHost(parsed.hostname)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Normalize a PostgreSQL video_lessons row into a consistent API payload.
 */
function formatLessonRow(row) {
  const roadmapData = row.roadmap_json || {};
  const isLegacyArray = Array.isArray(roadmapData);

  return {
    id: row.id,
    user_id: row.user_id,
    source_url: row.source_url,
    platform: row.platform,
    video_title: row.video_title,
    duration_seconds: row.duration_seconds,
    raw_transcript: row.raw_transcript,
    documentation_md: row.documentation_md,
    created_at: row.created_at,
    expires_at: row.expires_at,
    summary: isLegacyArray ? '' : roadmapData.summary || '',
    prerequisites: isLegacyArray ? [] : roadmapData.prerequisites || [],
    targetLanguage: isLegacyArray ? 'English' : roadmapData.targetLanguage || 'English',
    extractionMode: isLegacyArray ? 'transcript' : roadmapData.extractionMode || 'transcript',
    roadmap: isLegacyArray ? roadmapData : roadmapData.roadmap || [],
  };
}

/**
 * POST /api/lessons/process
 * - Scoped to authenticated user
 * - Enforces per-user daily URL limit (default 2/day, configurable by Admin; unlimited for Admin)
 * - Stores video lessons with automatic 7-day expiration (expires_at)
 */
export async function processLesson(req, res, next) {
  let jobDir = null;

  try {
    const validUrl = validateVideoUrl(req.body?.url);
    if (!validUrl) {
      return res.status(400).json({
        error: 'Please provide a valid HTTP or HTTPS video URL.',
      });
    }

    const userId = req.user.id;
    const requestedLang = req.body?.targetLanguage || 'English';
    const targetLanguage = SUPPORTED_LANGUAGES.has(requestedLang) ? requestedLang : 'English';
    const forceRefresh = Boolean(req.body?.forceRefresh);

    // 1. Check this user's non-expired cache first
    const existingResult = await query(
      `SELECT * FROM video_lessons
       WHERE user_id = $1
         AND source_url = $2
         AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)
       LIMIT 1`,
      [userId, validUrl]
    );
    const existingRow = existingResult.rows[0] || null;

    if (existingRow && !forceRefresh) {
      const cachedLesson = formatLessonRow(existingRow);
      if (cachedLesson.targetLanguage === targetLanguage) {
        const quota = await getUserQuota(userId, req.user.role, req.user.daily_limit);
        return res.status(200).json({
          cached: true,
          lesson: cachedLesson,
          quota,
        });
      }
    }

    // 2. Enforce daily URL quota for new video submissions (Regenerate on an existing lesson does not double-charge)
    const isNewSubmission = !existingRow;
    if (isNewSubmission && req.user.role !== 'admin') {
      const currentQuota = await getUserQuota(userId, req.user.role, req.user.daily_limit);
      if (currentQuota.remainingToday <= 0) {
        return res.status(429).json({
          error: `Daily limit reached (${currentQuota.usedToday}/${currentQuota.dailyLimit} video links used today). Come back tomorrow or ask an Admin to increase your daily limit.`,
          quota: currentQuota,
        });
      }
    }

    // 3. Fast-path: Reuse stored transcript if already extracted (skips yt-dlp completely!)
    let extracted;
    if (existingRow && existingRow.raw_transcript && existingRow.raw_transcript.length >= 40) {
      extracted = {
        mode: 'transcript',
        metadata: {
          title: existingRow.video_title || 'Untitled Video',
          durationSeconds: existingRow.duration_seconds || 0,
          platform: existingRow.platform || 'Video',
        },
        transcript: existingRow.raw_transcript,
        audioPath: null,
        jobDir: null,
      };
    } else {
      extracted = await extractVideoContent(validUrl);
      jobDir = extracted.jobDir;
    }

    // 4. Generate structured roadmap & study guide with Gemini
    const generated = await generateLessonArtifacts({
      mode: extracted.mode,
      youtubeUrl: extracted.youtubeUrl,
      metadata: extracted.metadata,
      transcript: extracted.transcript,
      audioPath: extracted.audioPath,
      targetLanguage,
    });

    if (!Array.isArray(generated.roadmap) || generated.roadmap.length === 0) {
      const genErr = new Error(
        'AI could not structure a complete roadmap from this video. Please try again.'
      );
      genErr.statusCode = 502;
      throw genErr;
    }

    // 5. Persist lesson scoped to user with 7-day automatic expiry
    const roadmapPayload = {
      summary: generated.summary,
      prerequisites: generated.prerequisites,
      targetLanguage,
      extractionMode: extracted.mode,
      roadmap: generated.roadmap,
    };

    const isAdmin = req.user.role === 'admin';

    const insertResult = await query(
      `INSERT INTO video_lessons (
         user_id,
         source_url,
         platform,
         video_title,
         duration_seconds,
         raw_transcript,
         roadmap_json,
         documentation_md,
         expires_at
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7::jsonb, $8,
         CASE WHEN $9::boolean THEN NULL ELSE CURRENT_TIMESTAMP + INTERVAL '7 days' END
       )
       ON CONFLICT (user_id, source_url) DO UPDATE SET
         video_title = EXCLUDED.video_title,
         duration_seconds = EXCLUDED.duration_seconds,
         raw_transcript = EXCLUDED.raw_transcript,
         roadmap_json = EXCLUDED.roadmap_json,
         documentation_md = EXCLUDED.documentation_md,
         expires_at = CASE WHEN $9::boolean THEN NULL ELSE CURRENT_TIMESTAMP + INTERVAL '7 days' END
       RETURNING *`,
      [
        userId,
        validUrl,
        extracted.metadata.platform,
        generated.title || extracted.metadata.title,
        extracted.metadata.durationSeconds,
        generated.transcript || '',
        JSON.stringify(roadmapPayload),
        generated.documentationMarkdown,
        isAdmin,
      ]
    );

    if (isNewSubmission) {
      await recordUrlUsage(userId, validUrl);
    }

    const updatedQuota = await getUserQuota(userId, req.user.role, req.user.daily_limit);

    return res.status(201).json({
      cached: false,
      lesson: formatLessonRow(insertResult.rows[0]),
      quota: updatedQuota,
    });
  } catch (err) {
    return next(err);
  } finally {
    await cleanupTempDir(jobDir);
  }
}

/**
 * GET /api/lessons
 * Return this authenticated user's non-expired lessons ordered by created_at DESC.
 */
export async function getAllLessons(req, res, next) {
  try {
    const result = await query(
      `SELECT
         id,
         source_url,
         platform,
         video_title,
         duration_seconds,
         roadmap_json->>'targetLanguage' AS target_language,
         created_at,
         expires_at
       FROM video_lessons
       WHERE user_id = $1
         AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    return res.status(200).json({ lessons: result.rows });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/lessons/:id
 * Fetch a single non-expired lesson owned by the authenticated user.
 */
export async function getLessonById(req, res, next) {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid lesson ID.' });
    }

    const result = await query(
      `SELECT * FROM video_lessons
       WHERE id = $1
         AND user_id = $2
         AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)
       LIMIT 1`,
      [id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Lesson not found or has expired.' });
    }

    return res.status(200).json({ lesson: formatLessonRow(result.rows[0]) });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/lessons/:id
 * Remove a lesson owned by the authenticated user.
 */
export async function deleteLesson(req, res, next) {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid lesson ID.' });
    }

    const result = await query(
      'DELETE FROM video_lessons WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Lesson not found.' });
    }

    return res.status(200).json({ deletedId: result.rows[0].id });
  } catch (err) {
    return next(err);
  }
}
