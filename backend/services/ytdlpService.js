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
 * Extract canonical YouTube watch URL (`https://www.youtube.com/watch?v=ID`) and videoId if URL is YouTube.
 */
export function extractYouTubeVideoId(rawUrl) {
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
      return videoId;
    }
  } catch {
    // ignore invalid URL
  }
  return null;
}

export function getCanonicalYouTubeUrl(rawUrl) {
  const videoId = extractYouTubeVideoId(rawUrl);
  return videoId ? `https://www.youtube.com/watch?v=${videoId}` : null;
}

/**
 * Format seconds as MM:SS or H:MM:SS for transcript timestamp anchors.
 */
function formatSecondsAnchor(totalSec) {
  const safe = Math.max(0, Math.floor(Number(totalSec) || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

/**
 * Decode numeric & named HTML entities (applied twice for YouTube's double-encoded captions).
 */
function decodeYouTubeCaptionText(raw) {
  const decodeOnce = (str) =>
    decodeHtmlEntities(str)
      .replace(/&#(\d+);/g, (_m, code) => String.fromCodePoint(Number(code)))
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)));
  return decodeOnce(decodeOnce(raw)).replace(/\s+/g, ' ').trim();
}

/**
 * Parse YouTube caption XML (both iOS `<text start="...">` and Android srv3 `<p t="...">` formats)
 * into clean, deduplicated text with 1-minute timestamp anchors.
 */
export function parseYouTubeCaptionXml(xml) {
  if (!xml || typeof xml !== 'string') return '';

  const segments = [];
  let lastMinuteBucket = -1;
  let lastText = '';

  const pushSegment = (startSeconds, rawText) => {
    const cleaned = decodeYouTubeCaptionText(rawText.replace(/<[^>]+>/g, ' '));
    if (!cleaned || cleaned === lastText) return;
    const minuteBucket = Math.floor(Math.max(0, startSeconds) / 60);
    if (minuteBucket !== lastMinuteBucket) {
      segments.push(`[${formatSecondsAnchor(startSeconds)}] ${cleaned}`);
      lastMinuteBucket = minuteBucket;
    } else {
      segments.push(cleaned);
    }
    lastText = cleaned;
  };

  // Format A: <transcript><text start="0.48" dur="4.48">...</text></transcript> (iOS client)
  const textMatches = [...xml.matchAll(/<text\b[^>]*\bstart="([^"]+)"[^>]*>([\s\S]*?)<\/text>/g)];
  if (textMatches.length > 0) {
    for (const [, startStr, body] of textMatches) {
      pushSegment(Number.parseFloat(startStr) || 0, body);
    }
    return segments.join('\n').trim();
  }

  // Format B: <timedtext format="3">...<p t="480" d="4480"><s>...</s></p>...</timedtext> (Android client)
  const pMatches = [...xml.matchAll(/<p\b[^>]*\bt="(\d+)"[^>]*>([\s\S]*?)<\/p>/g)];
  if (pMatches.length > 0) {
    for (const [, tMs, body] of pMatches) {
      pushSegment((Number.parseInt(tMs, 10) || 0) / 1000, body);
    }
    return segments.join('\n').trim();
  }

  return '';
}

/**
 * Fetch clean YouTube metadata via YouTube's official public oEmbed endpoint
 * (never blocked on cloud datacenter IPs like Render).
 */
async function fetchYouTubeOEmbed(canonicalUrl) {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(canonicalUrl)}`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (res.ok) {
      const data = await res.json();
      return {
        title: data.title || 'YouTube Video',
        durationSeconds: 0,
        platform: 'YouTube',
        uploader: data.author_name || null,
        description: null,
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
    description: null,
  };
}

/**
 * Lightweight scrape of YouTube watch page HTML (with SOCS consent cookie)
 * to obtain exact video duration (lengthSeconds) and description/chapters quickly.
 */
async function fetchYouTubeWatchInfo(videoId) {
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        Cookie: 'SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg',
      },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;

    const html = await res.text();
    const apiKey = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1] || null;
    const lenMatch = html.match(/"lengthSeconds":"(\d+)"/);
    const durationSeconds = lenMatch ? Number.parseInt(lenMatch[1], 10) || 0 : 0;

    let title = null;
    let uploader = null;
    let description = null;

    const playerMatch = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\});/s);
    if (playerMatch) {
      try {
        const pr = JSON.parse(playerMatch[1]);
        title = pr?.videoDetails?.title || null;
        uploader = pr?.videoDetails?.author || null;
        description = pr?.videoDetails?.shortDescription || null;
      } catch {
        // ignore partial JSON match
      }
    }

    return { apiKey, durationSeconds, title, uploader, description };
  } catch (err) {
    console.warn('[ytdlpService] YouTube watch info lookup warning:', err.message);
    return null;
  }
}

/**
 * Fetch YouTube captions & exact metadata directly via keyless Innertube iOS/Android API
 * (no yt-dlp binary and no watch-page API key needed; completes in ~300ms-1.2s!).
 */
async function fetchYouTubeInnertubeTranscript(videoId) {
  const clients = [
    {
      name: 'IOS',
      client: {
        clientName: 'IOS',
        clientVersion: '20.10.4',
        deviceModel: 'iPhone16,2',
        hl: 'en',
        gl: 'US',
      },
      ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3 like Mac OS X)',
    },
    {
      name: 'ANDROID',
      client: {
        clientName: 'ANDROID',
        clientVersion: '20.10.38',
        androidSdkVersion: 35,
        hl: 'en',
        gl: 'US',
      },
      ua: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip',
    },
  ];

  let fallbackDetails = null;

  for (const cfg of clients) {
    try {
      const playerRes = await fetch(
        'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': cfg.ua,
          },
          body: JSON.stringify({
            context: { client: cfg.client },
            videoId,
          }),
          signal: AbortSignal.timeout(3500),
        }
      );

      if (!playerRes.ok) continue;
      const data = await playerRes.json();
      const details = data?.videoDetails || {};

      if (details.title || details.lengthSeconds) {
        fallbackDetails = {
          title: details.title || null,
          durationSeconds: Number.parseInt(details.lengthSeconds, 10) || 0,
          uploader: details.author || null,
          description: details.shortDescription || null,
        };
      }

      const tracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
      if (!Array.isArray(tracks) || tracks.length === 0) continue;

      const chosenTrack =
        tracks.find((t) => t.languageCode === 'en' && !t.kind) ||
        tracks.find((t) => t.languageCode?.startsWith('en') && !t.kind) ||
        tracks.find((t) => t.languageCode === 'en') ||
        tracks.find((t) => t.languageCode?.startsWith('en')) ||
        tracks.find((t) => t.languageCode === 'km') ||
        tracks[0];

      if (!chosenTrack?.baseUrl) continue;

      const capRes = await fetch(chosenTrack.baseUrl, {
        headers: { 'User-Agent': cfg.ua },
        signal: AbortSignal.timeout(4500),
      });
      if (!capRes.ok) continue;

      const xml = await capRes.text();
      const transcript = parseYouTubeCaptionXml(xml);
      if (transcript.length >= 40) {
        return {
          transcript,
          title: details.title || null,
          durationSeconds: Number.parseInt(details.lengthSeconds, 10) || 0,
          uploader: details.author || null,
          description: details.shortDescription || null,
        };
      }
    } catch (err) {
      console.warn(`[ytdlpService] Innertube ${cfg.name} lookup warning:`, err.message);
    }
  }

  return fallbackDetails ? { transcript: null, ...fallbackDetails } : null;
}

/**
 * Main extraction pipeline:
 * 1. For YouTube URLs: run oEmbed + keyless Innertube captions + SOCS watch metadata IN PARALLEL
 *    (~0.5-1.5s total) so videos of ANY length get instant transcripts & chapters with zero yt-dlp.
 * 2. On cloud production (Render), if captions are unavailable/blocked, falls back immediately to
 *    Gemini native YouTube multimodal mode with adaptive FPS & safe window clamping.
 * 3. Otherwise runs single-pass yt-dlp metadata + captions, with mono .mp3 audio fallback
 *    (and automatic Gemini YouTube URL fallback if yt-dlp hits a YouTube block locally).
 *
 * Caller MUST invoke cleanupTempDir(result.jobDir) in a finally block.
 */
export async function extractVideoContent(url) {
  const videoId = extractYouTubeVideoId(url);
  const canonicalYouTubeUrl = videoId ? `https://www.youtube.com/watch?v=${videoId}` : null;

  if (canonicalYouTubeUrl && videoId) {
    const [oembedMeta, innertubeResult, watchInfo] = await Promise.all([
      fetchYouTubeOEmbed(canonicalYouTubeUrl),
      fetchYouTubeInnertubeTranscript(videoId),
      fetchYouTubeWatchInfo(videoId),
    ]);

    const mergedMetadata = {
      title: innertubeResult?.title || watchInfo?.title || oembedMeta.title || 'YouTube Video',
      durationSeconds: innertubeResult?.durationSeconds || watchInfo?.durationSeconds || 0,
      platform: 'YouTube',
      uploader: innertubeResult?.uploader || watchInfo?.uploader || oembedMeta.uploader || null,
      description: innertubeResult?.description || watchInfo?.description || null,
    };

    // Tier 1: Direct YouTube captions (fastest, cheapest, works for 5-10+ hour courses!)
    if (innertubeResult?.transcript) {
      return {
        mode: 'transcript',
        youtubeUrl: canonicalYouTubeUrl,
        metadata: mergedMetadata,
        transcript: innertubeResult.transcript,
        audioPath: null,
        jobDir: null,
      };
    }

    // Tier 2 (Production/Render): Fast, block-proof Gemini native YouTube multimodal path
    if (process.env.NODE_ENV === 'production') {
      return {
        mode: 'youtube_url',
        youtubeUrl: canonicalYouTubeUrl,
        metadata: mergedMetadata,
        transcript: null,
        audioPath: null,
        jobDir: null,
      };
    }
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
    if (canonicalYouTubeUrl && videoId) {
      console.warn(
        '[ytdlpService] yt-dlp blocked on YouTube; falling back to Gemini native YouTube URL:',
        err.message
      );
      const [oembedMeta, watchInfo] = await Promise.all([
        fetchYouTubeOEmbed(canonicalYouTubeUrl),
        fetchYouTubeWatchInfo(videoId),
      ]);
      return {
        mode: 'youtube_url',
        youtubeUrl: canonicalYouTubeUrl,
        metadata: {
          title: watchInfo?.title || oembedMeta.title || 'YouTube Video',
          durationSeconds: watchInfo?.durationSeconds || 0,
          platform: 'YouTube',
          uploader: watchInfo?.uploader || oembedMeta.uploader || null,
          description: watchInfo?.description || null,
        },
        transcript: null,
        audioPath: null,
        jobDir: null,
      };
    }

    throw err;
  }
}
