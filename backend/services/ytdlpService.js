import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMP_ROOT = path.resolve(__dirname, '../temp');

const YTDLP_BIN = process.env.YTDLP_BIN || 'yt-dlp';
const FFMPEG_BIN = process.env.FFMPEG_BIN || 'ffmpeg';

const EXEC_OPTIONS = {
  maxBuffer: 30 * 1024 * 1024, // 30 MB
  timeout: 180000, // 3 minutes
};

/**
 * Detect video platform from URL or yt-dlp extractor metadata.
 */
export function detectPlatform(url, extractor = '') {
  const combined = `${url} ${extractor}`.toLowerCase();
  if (combined.includes('youtube') || combined.includes('youtu.be')) return 'YouTube';
  if (combined.includes('tiktok')) return 'TikTok';
  if (combined.includes('vimeo')) return 'Vimeo';
  if (combined.includes('facebook') || combined.includes('fb.watch')) return 'Facebook';
  if (combined.includes('instagram')) return 'Instagram';
  if (combined.includes('twitter') || combined.includes('x.com')) return 'X';

  try {
    const hostname = new URL(url).hostname.replace(/^www\./, '');
    return hostname.split('.')[0] || 'Web';
  } catch {
    return 'Web';
  }
}

/**
 * Create an isolated temporary directory for a single processing job.
 */
async function createJobTempDir() {
  await fs.mkdir(TEMP_ROOT, { recursive: true });
  const jobDir = path.join(TEMP_ROOT, `job-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`);
  await fs.mkdir(jobDir, { recursive: true });
  return jobDir;
}

/**
 * Safely delete a job's temporary directory and all files inside it.
 */
export async function cleanupTempDir(jobDir) {
  if (!jobDir) return;
  try {
    await fs.rm(jobDir, { recursive: true, force: true });
  } catch (err) {
    console.warn(`[ytdlpService] Failed to clean temp dir ${jobDir}:`, err.message);
  }
}

/**
 * Decode basic HTML entities commonly found in VTT/SRT captions.
 */
function decodeHtmlEntities(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

/**
 * Parse and clean .vtt or .srt subtitle text into deduplicated plain text
 * with occasional timestamp anchors to help the LLM map roadmap timestamps.
 */
export function cleanSubtitleContent(rawContent) {
  if (!rawContent) return '';

  const lines = rawContent.replace(/\r\n/g, '\n').split('\n');
  const cleanedSegments = [];
  let lastTimestamp = '';
  let lastEmittedAnchor = '';
  let lastText = '';

  const timestampRegex = /^(\d{1,2}:)?\d{2}:\d{2}[.,]\d{3}\s*-->\s*(\d{1,2}:)?\d{2}:\d{2}[.,]\d{3}/;

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) continue;
    if (
      line === 'WEBVTT' ||
      line.startsWith('Kind:') ||
      line.startsWith('Language:') ||
      line.startsWith('NOTE') ||
      line.startsWith('STYLE') ||
      /^\d+$/.test(line)
    ) {
      continue;
    }

    if (timestampRegex.test(line)) {
      const startPart = line.split('-->')[0].trim().replace(',', '.');
      lastTimestamp = startPart.split('.')[0].replace(/^00:/, '');
      continue;
    }

    const stripped = decodeHtmlEntities(line.replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();

    if (!stripped) continue;

    if (stripped === lastText) continue;
    if (lastText && stripped.startsWith(lastText) && stripped.length > lastText.length) {
      cleanedSegments[cleanedSegments.length - 1] = stripped;
      lastText = stripped;
      continue;
    }

    const minuteBucket = lastTimestamp ? lastTimestamp.slice(0, lastTimestamp.lastIndexOf(':')) : '';
    if (lastTimestamp && minuteBucket !== lastEmittedAnchor) {
      cleanedSegments.push(`[${lastTimestamp}] ${stripped}`);
      lastEmittedAnchor = minuteBucket;
    } else {
      cleanedSegments.push(stripped);
    }

    lastText = stripped;
  }

  return cleanedSegments.join('\n').trim();
}

/**
 * Lightweight metadata-only fallback (used only if combined subtitle fetch hit HTTP 429).
 */
async function fetchMetadataOnly(url) {
  const { stdout } = await execFileAsync(
    YTDLP_BIN,
    ['--dump-json', '--no-playlist', '--no-warnings', url],
    EXEC_OPTIONS
  );
  const meta = JSON.parse(stdout);
  return {
    title: meta.title || 'Untitled Video',
    durationSeconds: Number.isFinite(meta.duration) ? Math.round(meta.duration) : 0,
    platform: detectPlatform(url, meta.extractor || meta.extractor_key || ''),
    uploader: meta.uploader || meta.channel || null,
  };
}

/**
 * Single-pass yt-dlp call: fetches metadata (.info.json) AND attempts a single
 * English subtitle track (.vtt/.srt) in one round-trip.
 * Avoids wildcard `en.*` which requests many regional variants and triggers YouTube HTTP 429.
 * If subtitle download is rate-limited (HTTP 429), falls back cleanly to metadata + audio.
 */
async function fetchMetadataAndSubtitles(url, jobDir) {
  const outputTemplate = path.join(jobDir, 'media.%(ext)s');
  const args = [
    '--write-info-json',
    '--write-sub',
    '--write-auto-sub',
    '--sub-langs',
    'en',
    '--sub-format',
    'vtt/srt/best',
    '--skip-download',
    '--no-playlist',
    '--no-warnings',
    '--ignore-errors',
    '-o',
    outputTemplate,
    url,
  ];

  let combinedErr = null;
  try {
    await execFileAsync(YTDLP_BIN, args, EXEC_OPTIONS);
  } catch (err) {
    combinedErr = err;
  }

  const files = await fs.readdir(jobDir).catch(() => []);
  const infoFile = files.find((f) => f.endsWith('.info.json'));

  let metadata = null;

  if (infoFile) {
    const rawInfo = await fs.readFile(path.join(jobDir, infoFile), 'utf-8');
    const meta = JSON.parse(rawInfo);
    metadata = {
      title: meta.title || 'Untitled Video',
      durationSeconds: Number.isFinite(meta.duration) ? Math.round(meta.duration) : 0,
      platform: detectPlatform(url, meta.extractor || meta.extractor_key || ''),
      uploader: meta.uploader || meta.channel || null,
    };
  } else {
    // If YouTube returned 429 on subtitles before writing info.json, fetch metadata cleanly
    // so we can seamlessly fall back to audio extraction instead of failing.
    try {
      metadata = await fetchMetadataOnly(url);
    } catch (metaErr) {
      const stderr = (combinedErr?.stderr || metaErr?.stderr || metaErr.message || '').trim();
      throw new Error(`Failed to fetch video metadata with yt-dlp: ${stderr}`);
    }
  }

  const subtitleFiles = files.filter((f) => f.endsWith('.vtt') || f.endsWith('.srt'));
  let transcript = null;

  if (subtitleFiles.length > 0) {
    const rawSub = await fs.readFile(path.join(jobDir, subtitleFiles[0]), 'utf-8');
    const cleaned = cleanSubtitleContent(rawSub);
    if (cleaned.length >= 40) {
      transcript = cleaned;
    }
  }

  return { metadata, transcript };
}

/**
 * Fallback: Download fast, lightweight mono speech .mp3 audio into jobDir
 * so download + Gemini upload are significantly faster while preserving voice clarity.
 */
async function downloadAudioFallback(url, jobDir) {
  const outputTemplate = path.join(jobDir, 'audio.%(ext)s');
  const args = [
    '-f',
    'worstaudio/bestaudio',
    '-x',
    '--audio-format',
    'mp3',
    '--postprocessor-args',
    'ffmpeg:-ac 1 -b:a 48k',
    '--no-playlist',
    '--no-warnings',
    '-o',
    outputTemplate,
    url,
  ];

  if (FFMPEG_BIN && FFMPEG_BIN !== 'ffmpeg') {
    args.unshift('--ffmpeg-location', path.dirname(FFMPEG_BIN));
  }

  try {
    await execFileAsync(YTDLP_BIN, args, EXEC_OPTIONS);
  } catch (err) {
    const stderr = err.stderr ? err.stderr.trim() : err.message;
    throw new Error(`Failed to download audio fallback with yt-dlp/ffmpeg: ${stderr}`);
  }

  const files = await fs.readdir(jobDir);
  const mp3File = files.find((f) => f.toLowerCase().endsWith('.mp3'));

  if (!mp3File) {
    throw new Error('Audio fallback completed but no .mp3 file was produced.');
  }

  return path.join(jobDir, mp3File);
}

/**
 * Extract canonical YouTube watch URL (`https://www.youtube.com/watch?v=ID`) if URL is YouTube.
 */
export function getCanonicalYouTubeUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let videoId = null;

    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || null;
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v');
      } else if (
        parsed.pathname.startsWith('/shorts/') ||
        parsed.pathname.startsWith('/embed/') ||
        parsed.pathname.startsWith('/live/')
      ) {
        videoId = parsed.pathname.split('/')[2] || null;
      }
    }

    if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return `https://www.youtube.com/watch?v=${videoId}`;
    }
  } catch {
    // ignore invalid URL
  }
  return null;
}

/**
 * Fetch clean YouTube metadata via YouTube's official public oEmbed endpoint
 * (never blocked on cloud datacenter IPs like Render).
 */
async function fetchYouTubeOEmbed(canonicalUrl) {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(canonicalUrl)}`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (res.ok) {
      const data = await res.json();
      return {
        title: data.title || 'YouTube Video',
        durationSeconds: 0,
        platform: 'YouTube',
        uploader: data.author_name || null,
      };
    }
  } catch (err) {
    console.warn('[ytdlpService] YouTube oEmbed lookup warning:', err.message);
  }
  return {
    title: 'YouTube Video',
    durationSeconds: 0,
    platform: 'YouTube',
    uploader: null,
  };
}

/**
 * Main extraction pipeline:
 * 1. On cloud production (e.g. Render), YouTube blocks datacenter IPs for yt-dlp, so YouTube
 *    URLs use YouTube oEmbed + Gemini's native YouTube multimodal input directly (zero blocks!).
 * 2. Otherwise runs single-pass yt-dlp metadata + captions, with mono .mp3 audio fallback
 *    (and automatic Gemini YouTube URL fallback if yt-dlp hits a YouTube block locally).
 *
 * Caller MUST invoke cleanupTempDir(result.jobDir) in a finally block.
 */
export async function extractVideoContent(url) {
  const canonicalYouTubeUrl = getCanonicalYouTubeUrl(url);

  // Fast, block-proof cloud path for YouTube on Render / cloud servers
  if (canonicalYouTubeUrl && process.env.NODE_ENV === 'production') {
    const metadata = await fetchYouTubeOEmbed(canonicalYouTubeUrl);
    return {
      mode: 'youtube_url',
      youtubeUrl: canonicalYouTubeUrl,
      metadata,
      transcript: null,
      audioPath: null,
      jobDir: null,
    };
  }

  const jobDir = await createJobTempDir();

  try {
    const { metadata, transcript } = await fetchMetadataAndSubtitles(url, jobDir);

    if (transcript) {
      return {
        mode: 'transcript',
        youtubeUrl: canonicalYouTubeUrl,
        metadata,
        transcript,
        audioPath: null,
        jobDir,
      };
    }

    const audioPath = await downloadAudioFallback(url, jobDir);

    return {
      mode: 'audio',
      youtubeUrl: canonicalYouTubeUrl,
      metadata,
      transcript: null,
      audioPath,
      jobDir,
    };
  } catch (err) {
    await cleanupTempDir(jobDir);

    // Seamless fallback to Gemini native YouTube input if yt-dlp is blocked by YouTube
    if (canonicalYouTubeUrl) {
      console.warn(
        '[ytdlpService] yt-dlp blocked on YouTube; falling back to Gemini native YouTube URL:',
        err.message
      );
      const metadata = await fetchYouTubeOEmbed(canonicalYouTubeUrl);
      return {
        mode: 'youtube_url',
        youtubeUrl: canonicalYouTubeUrl,
        metadata,
        transcript: null,
        audioPath: null,
        jobDir: null,
      };
    }

    throw err;
  }
}
