import fs from 'node:fs/promises';
import { GoogleGenAI, Type, createPartFromUri } from '@google/genai';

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
 * Build strict JSON response schema focused on crystal-clear interpretation
 * and easy-to-understand explanations.
 */
function buildResponseSchema(includeTranscriptField = false) {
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
      description: 'Ordered step-by-step learning phases (4 to 6 focused milestones).',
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
              'Rich, thorough 3-5 sentence explanation of WHAT this concept is, WHY it exists, and HOW it works under the hood.',
          },
          stepByStepGuide: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              '3 to 5 clear, sequential step-by-step walkthrough explanations showing how to think through and apply this concept from start to finish.',
          },
          codeExample: {
            type: Type.STRING,
            description:
              'A clean, practical, well-commented code snippet or CLI command illustrating this phase (return empty string "" if the topic is purely non-technical).',
          },
          keyTakeaways: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 to 4 crisp, memorable mental models or key takeaways.',
          },
          realWorldExample: {
            type: Type.STRING,
            description:
              'A detailed, relatable real-world analogy or practical project scenario showing where and why developers use this.',
          },
          actionItems: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 to 4 concrete, checkable hands-on practice tasks.',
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
    documentationMarkdown: {
      type: Type.STRING,
      description:
        'Comprehensive yet super easy-to-read GitHub Flavored Markdown study guide with simple interpretations, analogies, glossary table, commented code/commands, common mistakes, and self-check review questions.',
    },
  };

  const required = ['title', 'summary', 'prerequisites', 'roadmap', 'documentationMarkdown'];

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
 * Construct concise, high-clarity teaching instructions optimized for fast,
 * accurate generation in English or English + Khmer.
 */
function buildPrompt({ metadata, targetLanguage, mode, transcript }) {
  const isBilingual = targetLanguage === 'English + Khmer';

  const languageInstruction = isBilingual
    ? `Output language: **English + Khmer (ភាសាអង់គ្លេស និង ភាសាខ្មែរ)**.
- Teach like a patient, experienced Cambodian Senior Mentor guiding a student step by step.
- Keep code snippets, commands, library names, and core technical keywords in English (e.g., \`useState\`, \`ref\`, \`v-for\`, \`API\`, \`SQL\`).
- STRICT KHMER SCRIPT & SPELLING ACCURACY RULES:
  * Write ONLY pure, valid standard Cambodian Khmer Unicode (U+1780–U+17FF) plus English technical terms.
  * NEVER mix Thai or Lao characters (such as ใ, เ, ไ, า, ่) into Khmer sentences!
  * NEVER produce malformed double vowel signs or broken subscripts (double-check words like វេបសាយ, អភិវឌ្ឍន៍, ធ្វើឱ្យ, ប្រើប្រាស់, ដែលប្រើ, ទិន្នន័យ, ផ្លាស់ប្តូរ, ស្វ័យប្រវត្តិ).
  * Always write natural, rich, grammatically correct Cambodian Khmer — never stiff word-for-word machine translation.
- For \`summary\`, \`simpleExplanation\`, \`coreConcept\`, every item in \`stepByStepGuide\`, \`realWorldExample\`, \`keyTakeaways\`, and \`actionItems\`: write the thorough English explanation first, then add a clear, complete Khmer explanation on a new line prefixed with \`ខ្មែរ៖ \`.
- For \`phaseTitle\`: format as "English Title — ចំណងជើងជាភាសាខ្មែរ".
- In \`documentationMarkdown\`, pair thorough English explanations with complete, natural Khmer explanations for EVERY section and include a rich glossary table: \`| Technical Term | Detailed Meaning (EN) | ការពន្យល់លម្អិត (ខ្មែរ) |\`.`
    : `Output language: **English**.
- Explain every idea thoroughly in warm, plain English first, then walk through the exact technical mechanics step by step.
- Include a rich glossary table: \`| Technical Term | Plain-English Meaning | When & Why to Use It |\`.`;

  const totalSeconds = metadata.durationSeconds || 0;
  const durationMinutes = totalSeconds
    ? `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`
    : 'Unknown';

  // Scale roadmap depth & study guide length proportionally to video duration
  let phaseRange = '5 to 6 comprehensive phases';
  let docTarget = '1,200 to 1,600 words';
  if (totalSeconds >= 2700) {
    // 45+ minute full tutorial/course
    phaseRange = '8 to 11 comprehensive phases covering the ENTIRE course from beginning to end';
    docTarget = '2,200 to 3,200 words';
  } else if (totalSeconds >= 900) {
    // 15–45 minute deep-dive
    phaseRange = '6 to 8 comprehensive phases covering all major topics in detail';
    docTarget = '1,600 to 2,200 words';
  }

  const basePrompt = `You are a Principal Software Architect and Master Educator known for deep, crystal-clear, step-by-step teaching.
Do NOT write short or surface-level summaries. Think carefully through the entire lesson, organize the knowledge logically, and explain every concept deeply so a learner can truly master it without getting lost.

Produce:
1. A thorough **${phaseRange}** learning roadmap where EVERY phase includes:
   - \`simpleExplanation\`: 2-sentence "In simple words" intuition so beginners immediately get the big idea
   - \`coreConcept\`: detailed 3-5 sentence deep explanation of WHAT it is, WHY it matters, and HOW it works behind the scenes
   - \`stepByStepGuide\`: 3 to 5 clear, sequential step-by-step walkthrough steps explaining exactly how to think through, write, or execute this part (e.g., first do X because..., next Y happens..., then Z...)
   - \`codeExample\`: a practical, well-commented code snippet or command demonstrating this phase (or "" if purely conceptual)
   - \`keyTakeaways\`: 3-4 memorable mental models / rules of thumb
   - \`realWorldExample\`: a concrete real-world analogy or production developer use case
   - \`actionItems\`: 3-4 concrete, checkable hands-on exercises
2. A comprehensive, textbook-quality **Markdown Study Guide** (\`documentationMarkdown\`, target **${docTarget}**) with:
   - **Big Picture & Mental Model** (what problem this technology/topic solves and how the pieces fit together)
   - **Key Technical Terms Glossary** (clean Markdown table)
   - **Deep Step-by-Step Tutorial Breakdown** (cover every major topic from the video in logical order with intuitive analogies, step-by-step reasoning, and well-commented fenced code blocks/commands/formulas)
   - **Common Mistakes, Debugging Tips & Best Practices** (what beginners get wrong and how to fix it)
   - **Hands-On Mini Practice Challenge & Self-Check Quiz** (4-5 questions with clear, explained answers)

Video Info:
- Title: ${metadata.title}
- Platform: ${metadata.platform}
- Duration: ${durationMinutes}

${languageInstruction}

Quality Rules:
- Stay faithful to the video content while enriching clarity with deep step-by-step teaching explanations.
- Cover the FULL timeline of the video (beginning, middle, AND end — do not stop early).
- Return ONLY valid JSON matching the schema.`;

  if (mode === 'youtube_url') {
    return `${basePrompt}

The public YouTube video is attached directly as multimodal video+audio input.
Watch and listen to the entire video carefully (including spoken explanations, diagrams, slides, and code shown on screen) and generate the full, deep step-by-step roadmap and study guide.`;
  }

  if (mode === 'audio') {
    return `${basePrompt}

No subtitles were found, so the compressed speech audio is attached.
Transcribe the spoken content into \`transcript\` and generate the full, deep roadmap and study guide.`;
  }

  // Support up to ~180k chars (~2-3 hours of full lecture transcript) so long courses are never cut off
  const maxChars = 180000;
  const safeTranscript =
    transcript.length > maxChars
      ? `${transcript.slice(0, maxChars)}\n\n[Transcript trimmed due to extreme length]`
      : transcript;

  return `${basePrompt}

Video Transcript:
"""
${safeTranscript}
"""`;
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
 * Generate structured roadmap and study guide using fast Gemini Flash Lite models.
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
  const prompt = buildPrompt({ metadata, targetLanguage, mode, transcript });
  const responseSchema = buildResponseSchema(mode === 'audio');

  let uploadedFile = null;

  try {
    let contents;

    if (mode === 'youtube_url') {
      if (!youtubeUrl) {
        throw new Error('YouTube URL is required for native YouTube video mode.');
      }
      contents = [{ fileData: { fileUri: youtubeUrl } }, prompt];
    } else if (mode === 'audio') {
      if (!audioPath) {
        throw new Error('Audio path is required for multimodal audio fallback mode.');
      }

      if (useVertexAI) {
        const audioBuffer = await fs.readFile(audioPath);
        contents = [
          {
            inlineData: {
              mimeType: 'audio/mpeg',
              data: audioBuffer.toString('base64'),
            },
          },
          prompt,
        ];
      } else {
        uploadedFile = await ai.files.upload({
          file: audioPath,
          config: { mimeType: 'audio/mpeg' },
        });

        const activeFile = await waitForFileActive(ai, uploadedFile.name);
        contents = [createPartFromUri(activeFile.uri, activeFile.mimeType), prompt];
      }
    } else {
      contents = prompt;
    }

    const modelsToTry = [
      ...new Set([PRIMARY_MODEL, ...FALLBACK_MODELS.filter((m) => m !== PRIMARY_MODEL)]),
    ];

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

    // Use MEDIUM thinking on Gemini 3 Flash models for deep step-by-step reasoning
    // and generous maxOutputTokens so long tutorials never get cut short.
    const supportsThinkingLevel = (model) =>
      model.includes('gemini-3-flash') ||
      (model.includes('gemini-3.5-flash') && !model.includes('lite')) ||
      model.includes('gemini-3.6-flash');

    const callModel = async (model) => {
      const t0 = Date.now();
      const config = {
        responseMimeType: 'application/json',
        responseSchema,
        temperature: 0.35,
        maxOutputTokens: 16384,
        abortSignal: AbortSignal.timeout(180000),
      };

      if (supportsThinkingLevel(model)) {
        config.thinkingConfig = {
          thinkingLevel: mode === 'youtube_url' ? 'LOW' : 'MEDIUM',
        };
      }

      const response = await ai.models.generateContent({
        model,
        contents,
        config,
      });

      const text = response?.text;
      if (!text || !text.trim()) {
        throw new Error(`Model ${model} returned an empty response.`);
      }
      console.log(`[geminiService] ${model} completed in ${Date.now() - t0}ms`);
      return text;
    };

    let rawText = null;
    let lastError = null;

    // Strictly use PRIMARY_MODEL (gemini-3-flash-preview with MEDIUM thinking) first for
    // deep step-by-step reasoning and crisp Khmer; fall back only on 503/429/timeout.
    for (const model of modelsToTry) {
      try {
        rawText = await callModel(model);
        break;
      } catch (err) {
        lastError = err;
        if (isRetryableError(err)) {
          console.warn(
            `[geminiService] Model ${model} failed (${err?.status || err?.cause?.code || err?.message}); trying fallback...`
          );
          continue;
        }
        throw err;
      }
    }

    if (!rawText) {
      throw lastError || new Error('All Gemini models failed to respond.');
    }

    const parsed = sanitizePayloadStrings(JSON.parse(rawText));

    return {
      title: parsed.title || metadata.title,
      summary: parsed.summary || '',
      prerequisites: Array.isArray(parsed.prerequisites) ? parsed.prerequisites : [],
      roadmap: Array.isArray(parsed.roadmap) ? parsed.roadmap : [],
      documentationMarkdown: parsed.documentationMarkdown || '',
      transcript: mode === 'audio' ? parsed.transcript || '' : transcript,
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
