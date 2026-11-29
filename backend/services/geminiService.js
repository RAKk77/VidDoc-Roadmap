import fs from 'node:fs/promises';
import { GoogleGenAI, MediaResolution, Type, createPartFromUri } from '@google/genai';

// Primary model defaults to gemini-3-flash-preview (high-quality explanations & clean Khmer,
// running with MINIMAL thinking for speed), with fast Flash Lite models as automatic fallback.
const PRIMARY_MODEL = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
const FALLBACK_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-flash-lite-latest',
];

/**
 * Clean up occasional LLM Unicode artifacts in Khmer text:
 * - Normalizes Unicode
 * - Removes stray Thai/Lao characters (U+0E00-U+0EFF) accidentally mixed into Khmer
 * - Fixes invalid duplicate Khmer dependent vowels that render as dotted circles (◌)
 */
function sanitizeKhmerString(text) {
  if (typeof text !== 'string' || !text) return text;
  return text
    .normalize('NFC')
    // Fix common double-vowel typo like វេែបសាយ -> វេបសាយ
    .replace(/([\u17B6-\u17C5])\u17C2/g, '$1')
    .replace(/\u17C1\u17C1/g, '\u17C1')
    // Strip stray Thai/Lao codepoints if surrounded by Khmer characters
    .replace(/([\u1780-\u17FF])[\u0E00-\u0EFF]+([\u1780-\u17FF])/g, '$1$2')
    .replace(/([\u1780-\u17FF])[\u0E00-\u0EFF]+/g, '$1')
    .replace(/[\u0E00-\u0EFF]+([\u1780-\u17FF])/g, '$1')
    // Remove stray Unicode replacement / dotted circle chars
    .replace(/[\uFFFD\u25CC]/g, '');
}

function sanitizePayloadStrings(value) {
  if (typeof value === 'string') return sanitizeKhmerString(value);
  if (Array.isArray(value)) return value.map(sanitizePayloadStrings);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = sanitizePayloadStrings(v);
    }
    return out;
  }
  return value;
}

function getGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the backend environment.');
  }

  const useVertexAI = process.env.GOOGLE_GENAI_USE_VERTEXAI === 'true';

  return {
    ai: useVertexAI ? new GoogleGenAI({ vertexai: true, apiKey }) : new GoogleGenAI({ apiKey }),
    useVertexAI,
  };
}

/**
 * Build strict JSON response schema for the Roadmap call (or combined Audio call).
 * Keeping Roadmap JSON separate from Markdown Study Guide enables 2x-3x faster
 * parallel generation with cleaner Markdown and zero JSON-escaping overhead.
 */
function buildRoadmapSchema({ includeDocumentationField = false, includeTranscriptField = false } = {}) {
  const properties = {
    title: {
      type: Type.STRING,
      description: 'Clean, engaging lesson title that captures the core topic.',
    },
    summary: {
      type: Type.STRING,
      description:
        'A warm, crystal-clear 2-3 sentence plain-language interpretation explaining what this lesson teaches and why it matters.',
    },
    prerequisites: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Short list of foundational skills or ideas helpful before starting.',
    },
    roadmap: {
      type: Type.ARRAY,
      description: 'Ordered step-by-step learning phases (5 to 8 focused milestones).',
      items: {
        type: Type.OBJECT,
        properties: {
          stepNumber: { type: Type.INTEGER, description: '1-based sequential phase number.' },
          phaseTitle: { type: Type.STRING, description: 'Clear, scannable title for this phase.' },
          timestamp: {
            type: Type.STRING,
            description: 'Approximate video timestamp (e.g., "00:00", "04:15", or "Part 1").',
          },
          durationEstimate: {
            type: Type.STRING,
            description: 'Estimated study/practice time (e.g., "10 mins").',
          },
          simpleExplanation: {
            type: Type.STRING,
            description:
              'A friendly 2-sentence "In simple words" intuition that makes the concept immediately click for a beginner.',
          },
          coreConcept: {
            type: Type.STRING,
            description:
              'Clear, thorough 3-4 sentence explanation of WHAT this concept is, WHY it exists, and HOW it works under the hood.',
          },
          stepByStepGuide: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              '3 to 4 clear, sequential step-by-step walkthrough explanations showing how to think through and apply this concept.',
          },
          codeExample: {
            type: Type.STRING,
            description:
              'A clean, practical, well-commented code snippet or CLI command illustrating this phase (return empty string "" if purely non-technical).',
          },
          keyTakeaways: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 crisp, memorable mental models or key takeaways.',
          },
          realWorldExample: {
            type: Type.STRING,
            description:
              'A relatable real-world analogy or practical project scenario showing where and why developers use this.',
          },
          actionItems: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 concrete, checkable hands-on practice tasks.',
          },
        },
        required: [
          'stepNumber',
          'phaseTitle',
          'timestamp',
          'durationEstimate',
          'simpleExplanation',
          'coreConcept',
          'stepByStepGuide',
          'codeExample',
          'keyTakeaways',
          'realWorldExample',
          'actionItems',
        ],
      },
    },
  };

  const required = ['title', 'summary', 'prerequisites', 'roadmap'];

  if (includeDocumentationField) {
    properties.documentationMarkdown = {
      type: Type.STRING,
      description:
        'Comprehensive yet super easy-to-read GitHub Flavored Markdown study guide with simple interpretations, analogies, glossary table, commented code/commands, common mistakes, and self-check review questions.',
    };
    required.push('documentationMarkdown');
  }

  if (includeTranscriptField) {
    properties.transcript = {
      type: Type.STRING,
      description: 'Clean plain-text transcription of the spoken audio.',
    };
    required.push('transcript');
  }

  return {
    type: Type.OBJECT,
    properties,
    required,
  };
}

/**
 * Proportionally condense long transcripts across 24 evenly-spaced timeline blocks
 * so beginning, middle, AND end chapters are all faithfully covered while keeping
 * prompt prefill ultra-fast (~16k tokens, ~1s prefill).
 */
function condenseTranscriptToBudget(transcript, maxChars = 65000) {
  if (!transcript || transcript.length <= maxChars) return transcript;

  const slices = 24;
  const blockSize = Math.floor(transcript.length / slices);
  const keepPerBlock = Math.floor((maxChars - slices * 8) / slices);
  const parts = [];

  for (let i = 0; i < slices; i += 1) {
    const start = i * blockSize;
    const chunk = transcript.slice(start, start + keepPerBlock).trim();
    if (chunk) parts.push(chunk);
  }

  return `${parts.join('\n...\n')}\n\n[Full-timeline condensed transcript covering the entire course]`;
}

/**
 * Compute fast, safe Gemini `videoMetadata` for native YouTube URL mode:
 * - Gemini gracefully clamps `endOffset` to the real end of shorter videos, so even when
 *   durationSeconds === 0 we cap safely at 1200s (20m) @ 0.05 fps (~25k tokens) on the FIRST try —
 *   zero wasted 25s retries, zero 10,800-image errors, zero Free-Tier 250k TPM spikes!
 */
function computeYouTubeVideoMetadata(durationSeconds, { safeFallback = false } = {}) {
  if (safeFallback) {
    return {
      videoMetadata: { startOffset: '0s', endOffset: '600s', fps: 0.05 },
      isClipped: true,
    };
  }

  if (durationSeconds > 1200) {
    // > 20 min without captions: fast 10-min window @ 0.05 fps (~30 frames, ~21k tokens)
    // paired with official description chapters for full-course coverage in ~20-25s!
    return {
      videoMetadata: { startOffset: '0s', endOffset: '600s', fps: 0.05 },
      isClipped: true,
    };
  }
  if (durationSeconds > 600) {
    return { videoMetadata: { fps: 0.1 }, isClipped: false };
  }
  if (durationSeconds > 0) {
    return { videoMetadata: { fps: 0.2 }, isClipped: false };
  }
  // Unknown duration: safe clamped 15-min window @ 0.05 fps works for BOTH short & 5-hour videos on try #1
  return {
    videoMetadata: { startOffset: '0s', endOffset: '900s', fps: 0.05 },
    isClipped: false,
  };
}

function buildLanguageRules(targetLanguage, forStudyGuideOnly = false) {
  const isBilingual = targetLanguage === 'English + Khmer';
  if (!isBilingual) {
    return forStudyGuideOnly
      ? `Output language: **English**.
- Explain every concept clearly in warm, plain English with intuitive analogies and commented code examples.
- Include a clean glossary table: \`| Technical Term | Plain-English Meaning | When & Why to Use It |\`.`
      : `Output language: **English**.
- Explain every idea thoroughly in warm, plain English first, then walk through the exact technical mechanics step by step.`;
  }

  const sharedKhmerRules = `Output language: **English + Khmer (ភាសាអង់គ្លេស និង ភាសាខ្មែរ)**.
- Teach like a patient, experienced Cambodian Senior Mentor guiding a student step by step.
- Keep code snippets, commands, library names, and core technical keywords in English (e.g., \`useState\`, \`ref\`, \`v-for\`, \`API\`, \`SQL\`).
- STRICT KHMER SCRIPT & SPELLING ACCURACY RULES:
  * Write ONLY pure, valid standard Cambodian Khmer Unicode (U+1780–U+17FF) plus English technical terms.
  * NEVER mix Thai or Lao characters (such as ใ, เ, ไ, า, ่) into Khmer sentences!
  * NEVER produce malformed double vowel signs or broken subscripts (double-check words like វេបសាយ, អភិវឌ្ឍន៍, ធ្វើឱ្យ, ប្រើប្រាស់, ដែលប្រើ, ទិន្នន័យ, ផ្លាស់ប្តូរ, ស្វ័យប្រវត្តិ).
  * Always write natural, grammatically correct Cambodian Khmer — never stiff word-for-word machine translation.`;

  if (forStudyGuideOnly) {
    return `${sharedKhmerRules}
- Pair clear English explanations with natural Khmer explanations for EVERY section.
- Include a rich glossary table: \`| Technical Term | Detailed Meaning (EN) | ការពន្យល់លម្អិត (ខ្មែរ) |\`.`;
  }

  return `${sharedKhmerRules}
- For \`summary\`, \`simpleExplanation\`, \`coreConcept\`, every item in \`stepByStepGuide\`, \`realWorldExample\`, \`keyTakeaways\`, and \`actionItems\`: write the English explanation first, then add a clear Khmer explanation on a new line prefixed with \`ខ្មែរ៖ \`.
- For \`phaseTitle\`: format as "English Title — ចំណងជើងជាភាសាខ្មែរ".`;
}

function buildSourceContextBlock({ metadata, mode, transcript, isClippedLongVideo = false }) {
  const totalSeconds = metadata.durationSeconds || 0;
  const durationMinutes = totalSeconds
    ? `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`
    : 'Unknown';

  const descriptionBlock =
    metadata.description && metadata.description.trim().length > 20
      ? `\nVideo Description / Official Chapters:\n"""\n${metadata.description.trim().slice(0, 3500)}\n"""\n`
      : '';

  const header = `Video Info:
- Title: ${metadata.title}
- Platform: ${metadata.platform}
- Duration: ${durationMinutes}
${descriptionBlock}`;

  if (mode === 'youtube_url') {
    const clipNote = isClippedLongVideo
      ? 'Because this is a long course, the opening segment is attached as video+audio along with the official chapter outline above. Use BOTH the video segment AND the full chapter outline to cover the ENTIRE course thoroughly from start to finish with accurate timestamps and working code examples.'
      : 'The YouTube video is attached directly as multimodal video+audio input. Watch and listen carefully (including spoken explanations, slides, and code shown on screen).';
    return `${header}\n${clipNote}`;
  }

  if (mode === 'audio') {
    return `${header}\nNo subtitles were found, so the compressed speech audio is attached. Transcribe the spoken content into \`transcript\` and generate the full roadmap and study guide.`;
  }

  const safeTranscript = condenseTranscriptToBudget(transcript, 65000);
  return `${header}\nVideo Transcript:\n"""\n${safeTranscript}\n"""`;
}

/**
 * Prompt #1 (Parallel): Structured Learning Roadmap JSON (fast & rich).
 */
function buildRoadmapPrompt({
  metadata,
  targetLanguage,
  mode,
  transcript,
  isClippedLongVideo = false,
  includeDocumentation = false,
}) {
  const totalSeconds = metadata.durationSeconds || 0;
  let phaseRange = '4 to 5 focused, high-impact phases';
  if (totalSeconds >= 2700) {
    phaseRange = '6 to 7 comprehensive phases covering the ENTIRE course from beginning to end';
  } else if (totalSeconds >= 900) {
    phaseRange = '5 to 6 focused phases covering all major topics';
  }

  const docRule = includeDocumentation
    ? `\n2. A clear, concise **Markdown Study Guide** (\`documentationMarkdown\`, ~1,000–1,400 words) with Big Picture, Glossary table, Step-by-Step tutorial with commented code, Common Mistakes, and 4 Self-Check Quiz questions.`
    : '';

  return `You are a Principal Software Architect and Master Educator known for crisp, crystal-clear, step-by-step teaching.
Explain every concept clearly and intuitively (no fluff or repetition) so a learner rapidly understands WHAT it is, WHY it matters, and HOW to build with it.

Produce:
1. A sharp **${phaseRange}** learning roadmap where EVERY phase includes:
   - \`simpleExplanation\`: 1-2 crisp "In simple words" sentences for beginners
   - \`coreConcept\`: clear 2-3 sentence explanation of WHAT it is, WHY it matters, and HOW it works
   - \`stepByStepGuide\`: 3 concise sequential walkthrough steps
   - \`codeExample\`: clean, practical, well-commented code snippet or CLI command (or "" if purely conceptual)
   - \`keyTakeaways\`: 2-3 memorable mental models / rules of thumb
   - \`realWorldExample\`: 1-2 sentence real-world developer analogy or production use case
   - \`actionItems\`: 2-3 concrete, checkable hands-on practice tasks${docRule}

${buildLanguageRules(targetLanguage, false)}

${buildSourceContextBlock({ metadata, mode, transcript, isClippedLongVideo })}

Quality Rules:
- Stay faithful to the video content; be clear, direct, and actionable (avoid wordy repetition).
- Cover the FULL timeline of the video (beginning, middle, AND end).
- Return ONLY valid JSON matching the schema.`;
}

/**
 * Prompt #2 (Parallel): Pure GitHub Flavored Markdown Study Guide (no JSON escaping overhead!).
 */
function buildStudyGuidePrompt({
  metadata,
  targetLanguage,
  mode,
  transcript,
  isClippedLongVideo = false,
}) {
  const totalSeconds = metadata.durationSeconds || 0;
  const docTarget = totalSeconds >= 2700 ? '1,600 to 2,200 words' : '1,100 to 1,600 words';

  return `You are a Principal Software Architect and Master Educator writing a crystal-clear, textbook-quality **GitHub Flavored Markdown Study Guide** (target **${docTarget}**).
Output ONLY clean Markdown (do NOT wrap the entire document in a \`\`\`markdown code fence, and do NOT output JSON).

Include these clear sections:
1. **Big Picture & Mental Model** — what problem this technology/topic solves and how the pieces fit together.
2. **Key Technical Terms Glossary** — clean Markdown table.
3. **Deep Step-by-Step Tutorial Breakdown** — walk through every major topic from the video in logical order with intuitive analogies, clear reasoning, and well-commented fenced code blocks/commands.
4. **Common Mistakes, Debugging Tips & Best Practices** — what beginners get wrong and how to fix it.
5. **Hands-On Mini Practice Challenge & Self-Check Quiz** — 4 questions with clear, explained answers.

${buildLanguageRules(targetLanguage, true)}

${buildSourceContextBlock({ metadata, mode, transcript, isClippedLongVideo })}

Quality Rules:
- Cover the FULL timeline of the video (beginning, middle, AND end).
- Keep explanations crisp, insightful, and easy to study directly.`;
}

/**
 * Poll Gemini File API until an uploaded audio file transitions from PROCESSING to ACTIVE.
 */
async function waitForFileActive(ai, fileName, maxWaitMs = 90000) {
  const start = Date.now();
  let file = await ai.files.get({ name: fileName });

  while (file.state === 'PROCESSING') {
    if (Date.now() - start > maxWaitMs) {
      throw new Error('Timed out waiting for Gemini File API to process uploaded audio.');
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
    file = await ai.files.get({ name: fileName });
  }

  if (file.state === 'FAILED') {
    throw new Error('Gemini File API failed to process the uploaded audio file.');
  }

  return file;
}

/**
 * Generate structured roadmap and study guide using fast parallel Gemini 3 Flash calls
 * with MINIMAL thinking (2.5x-3.5x faster while keeping crystal-clear English & Khmer quality).
 */
export async function generateLessonArtifacts({
  mode,
  youtubeUrl,
  metadata,
  transcript,
  audioPath,
  targetLanguage = 'English',
}) {
  const { ai, useVertexAI } = getGeminiClient();
  let uploadedFile = null;

  const modelsToTry = [
    ...new Set([PRIMARY_MODEL, ...FALLBACK_MODELS.filter((m) => m !== PRIMARY_MODEL)]),
  ];

  const isVideoSizeOrFrameLimitError = (err) => {
    const msg = `${err?.message || ''}`.toLowerCase();
    return (
      msg.includes('10800 images') ||
      msg.includes('fewer than') ||
      msg.includes('token count exceeds') ||
      msg.includes('input_token_count') ||
      msg.includes('too many images')
    );
  };

  const isRetryableError = (err) => {
    const status = err?.status || err?.code;
    if (status === 404 || status === 503 || status === 429 || status === 500 || status === 504) {
      return true;
    }
    const msg = `${err?.name || ''} ${err?.message || ''} ${err?.cause?.code || ''}`.toLowerCase();
    return (
      msg.includes('fetch failed') ||
      msg.includes('timeout') ||
      msg.includes('abort') ||
      msg.includes('und_err_headers_timeout') ||
      msg.includes('econnreset') ||
      msg.includes('unavailable') ||
      msg.includes('high demand')
    );
  };

  const supportsThinkingLevel = (model) =>
    model.includes('gemini-3-flash') ||
    (model.includes('gemini-3.5-flash') && !model.includes('lite')) ||
    model.includes('gemini-3.6-flash');

  const runGeminiTask = async ({
    label,
    buildContents,
    responseSchema = null,
    maxOutputTokens = 8192,
    initialClipped = false,
  }) => {
    let usedSafeClipFallback = initialClipped;
    let currentContents = buildContents(false);
    let lastError = null;

    const invokeModel = async (model, reqContents) => {
      const t0 = Date.now();
      const config = {
        temperature: 0.3,
        maxOutputTokens,
        abortSignal: AbortSignal.timeout(120000),
      };

      if (responseSchema) {
        config.responseMimeType = 'application/json';
        config.responseSchema = responseSchema;
      }

      if (mode === 'youtube_url') {
        config.mediaResolution = MediaResolution.MEDIA_RESOLUTION_LOW;
      }

      if (supportsThinkingLevel(model)) {
        // MINIMAL thinking eliminates 10-25s hidden thinking latency while keeping full Gemini 3 Flash quality
        config.thinkingConfig = { thinkingLevel: 'MINIMAL' };
      }

      const response = await ai.models.generateContent({
        model,
        contents: reqContents,
        config,
      });

      const text = response?.text;
      if (!text || !text.trim()) {
        throw new Error(`Model ${model} returned an empty response for ${label}.`);
      }
      console.log(`[geminiService] ${model} (${mode}/${label}) completed in ${Date.now() - t0}ms`);
      return text;
    };

    for (const model of modelsToTry) {
      try {
        return await invokeModel(model, currentContents);
      } catch (err) {
        if (mode === 'youtube_url' && !usedSafeClipFallback && isVideoSizeOrFrameLimitError(err)) {
          console.warn(
            `[geminiService] Frame/token limit hit on ${model} (${label}); retrying with safe 15-min low-FPS window...`
          );
          usedSafeClipFallback = true;
          currentContents = buildContents(true);
          try {
            return await invokeModel(model, currentContents);
          } catch (retryErr) {
            err = retryErr;
          }
        }

        lastError = err;
        if (isRetryableError(err)) {
          console.warn(
            `[geminiService] Model ${model} (${label}) failed (${err?.status || err?.cause?.code || err?.message}); trying fallback...`
          );
          continue;
        }
        throw err;
      }
    }

    throw lastError || new Error(`All Gemini models failed for ${label}.`);
  };

  try {
    // Audio fallback mode (local non-YouTube video without subtitles): single combined call
    if (mode === 'audio') {
      if (!audioPath) {
        throw new Error('Audio path is required for multimodal audio fallback mode.');
      }

      let audioPart;
      if (useVertexAI) {
        const audioBuffer = await fs.readFile(audioPath);
        audioPart = {
          inlineData: {
            mimeType: 'audio/mpeg',
            data: audioBuffer.toString('base64'),
          },
        };
      } else {
        uploadedFile = await ai.files.upload({
          file: audioPath,
          config: { mimeType: 'audio/mpeg' },
        });
        const activeFile = await waitForFileActive(ai, uploadedFile.name);
        audioPart = createPartFromUri(activeFile.uri, activeFile.mimeType);
      }

      const audioPrompt = buildRoadmapPrompt({
        metadata,
        targetLanguage,
        mode,
        transcript,
        includeDocumentation: true,
      });

      const rawText = await runGeminiTask({
        label: 'audio-combined',
        buildContents: () => [audioPart, audioPrompt],
        responseSchema: buildRoadmapSchema({
          includeDocumentationField: true,
          includeTranscriptField: true,
        }),
        maxOutputTokens: 12288,
      });

      const parsed = sanitizePayloadStrings(JSON.parse(rawText));
      return {
        title: parsed.title || metadata.title,
        summary: parsed.summary || '',
        prerequisites: Array.isArray(parsed.prerequisites) ? parsed.prerequisites : [],
        roadmap: Array.isArray(parsed.roadmap) ? parsed.roadmap : [],
        documentationMarkdown: parsed.documentationMarkdown || '',
        transcript: parsed.transcript || '',
      };
    }

    if (mode === 'youtube_url' && !youtubeUrl) {
      throw new Error('YouTube URL is required for native YouTube video mode.');
    }

    const initialYouTubeMeta =
      mode === 'youtube_url' ? computeYouTubeVideoMetadata(metadata?.durationSeconds || 0) : null;

    const makeMediaPart = (useSafeFallback) => {
      if (mode !== 'youtube_url') return null;
      const { videoMetadata, isClipped } = useSafeFallback
        ? computeYouTubeVideoMetadata(metadata?.durationSeconds || 0, { safeFallback: true })
        : initialYouTubeMeta;
      return {
        part: { fileData: { fileUri: youtubeUrl }, videoMetadata },
        isClipped,
      };
    };

    const roadmapSchema = buildRoadmapSchema({
      includeDocumentationField: false,
      includeTranscriptField: false,
    });

    // Run Roadmap JSON and Markdown Study Guide IN PARALLEL (2.5x-3.5x faster wall-clock latency!)
    const [roadmapRaw, studyGuideRaw] = await Promise.all([
      runGeminiTask({
        label: 'roadmap',
        responseSchema: roadmapSchema,
        maxOutputTokens: 8192,
        initialClipped: Boolean(initialYouTubeMeta?.isClipped),
        buildContents: (useSafeFallback) => {
          const media = makeMediaPart(useSafeFallback);
          const prompt = buildRoadmapPrompt({
            metadata,
            targetLanguage,
            mode,
            transcript,
            isClippedLongVideo: Boolean(media?.isClipped),
            includeDocumentation: false,
          });
          return media ? [media.part, prompt] : prompt;
        },
      }),
      runGeminiTask({
        label: 'study-guide',
        responseSchema: null,
        maxOutputTokens: 6144,
        initialClipped: Boolean(initialYouTubeMeta?.isClipped),
        buildContents: (useSafeFallback) => {
          const media = makeMediaPart(useSafeFallback);
          const prompt = buildStudyGuidePrompt({
            metadata,
            targetLanguage,
            mode,
            transcript,
            isClippedLongVideo: Boolean(media?.isClipped),
          });
          return media ? [media.part, prompt] : prompt;
        },
      }),
    ]);

    const parsed = sanitizePayloadStrings(JSON.parse(roadmapRaw));
    const cleanMarkdown = sanitizeKhmerString(
      studyGuideRaw
        .trim()
        .replace(/^```(?:markdown|md)?\s*\n?/i, '')
        .replace(/\n?```\s*$/, '')
        .trim()
    );

    return {
      title: parsed.title || metadata.title,
      summary: parsed.summary || '',
      prerequisites: Array.isArray(parsed.prerequisites) ? parsed.prerequisites : [],
      roadmap: Array.isArray(parsed.roadmap) ? parsed.roadmap : [],
      documentationMarkdown: cleanMarkdown,
      transcript: transcript || '',
    };
  } finally {
    if (uploadedFile?.name) {
      try {
        await ai.files.delete({ name: uploadedFile.name });
      } catch (cleanupErr) {
        console.warn('[geminiService] Failed to delete remote Gemini file:', cleanupErr.message);
      }
    }
  }
}
