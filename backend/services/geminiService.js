import fs from 'node:fs/promises';
import { GoogleGenAI, MediaResolution, Type, createPartFromUri } from '@google/genai';

// Dual-model Free-Tier setup:
// - Roadmap + native YouTube URL mode defaults to gemini-3.5-flash-lite (~37s for 41k-char deep roadmaps & 8s YouTube decoding)
// - Full Study Guide defaults to gemini-3-flash-preview (~28s MEDIUM deep thinking textbook guides)
// Running both in parallel splits load across two separate Free-Tier model quotas with automatic cross-fallback.
const EMERGENCY_FALLBACK_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.5-flash',
];

export function getActiveGeminiModels() {
  return {
    roadmap: (process.env.GEMINI_ROADMAP_MODEL || 'gemini-3.5-flash-lite').trim(),
    studyGuide: (
      process.env.GEMINI_STUDY_GUIDE_MODEL ||
      process.env.GEMINI_MODEL ||
      'gemini-3-flash-preview'
    ).trim(),
  };
}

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

/**
 * Safely parse JSON returned by Gemini even if a fallback model wraps it in markdown fences.
 */
function safeParseGeminiJson(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*\n?/i, '')
    .replace(/\n?```\s*$/, '')
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Strip accidental outer triple-backtick fences from a codeExample string.
 */
function cleanCodeSnippet(code) {
  if (typeof code !== 'string') return '';
  return code
    .trim()
    .replace(/^```[a-zA-Z0-9_-]*\s*\n?/, '')
    .replace(/\n?```\s*$/, '')
    .trim();
}

/**
 * Normalize parsed Roadmap payload so every phase has guaranteed types and clean formatting
 * (zero chance of frontend runtime crash even on edge-case fallback responses).
 */
function normalizeRoadmapPayload(parsed, fallbackTitle) {
  const safeString = (val) => (typeof val === 'string' ? val.trim() : '');
  const safeStringArray = (arr) =>
    Array.isArray(arr) ? arr.map((item) => safeString(item)).filter(Boolean) : [];

  const rawPhases = Array.isArray(parsed?.roadmap) ? parsed.roadmap : [];
  const roadmap = rawPhases
    .filter((p) => p && typeof p === 'object')
    .map((phase, idx) => ({
      stepNumber: Number.isInteger(phase.stepNumber) && phase.stepNumber > 0 ? phase.stepNumber : idx + 1,
      phaseTitle: safeString(phase.phaseTitle) || `Phase ${idx + 1}`,
      timestamp: safeString(phase.timestamp) || `Part ${idx + 1}`,
      durationEstimate: safeString(phase.durationEstimate) || '15 mins',
      simpleExplanation: safeString(phase.simpleExplanation),
      coreConcept: safeString(phase.coreConcept),
      preparation: safeString(phase.preparation),
      stepByStepGuide: safeStringArray(phase.stepByStepGuide),
      codeExample: cleanCodeSnippet(phase.codeExample),
      codeBreakdown: safeStringArray(phase.codeBreakdown),
      solutionWalkthrough: safeString(phase.solutionWalkthrough),
      commonMistakes: safeStringArray(phase.commonMistakes),
      keyTakeaways: safeStringArray(phase.keyTakeaways),
      realWorldExample: safeString(phase.realWorldExample),
      actionItems: safeStringArray(phase.actionItems),
    }));

  return {
    title: safeString(parsed?.title) || fallbackTitle || 'Video Lesson',
    summary: safeString(parsed?.summary),
    prerequisites: safeStringArray(parsed?.prerequisites),
    roadmap,
    documentationMarkdown: safeString(parsed?.documentationMarkdown),
    transcript: safeString(parsed?.transcript),
  };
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
 * Includes dedicated `preparation`, deep `coreConcept`, thorough `stepByStepGuide`,
 * full multi-line `codeExample`, and complete `solutionWalkthrough` for every phase.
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
        'A thorough, crystal-clear 4-5 sentence plain-language overview explaining what this lesson teaches, what problem it solves, and what the learner will be able to build afterward.',
    },
    prerequisites: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Concrete list of foundational skills, tools, or mental models to prepare before starting.',
    },
    roadmap: {
      type: Type.ARRAY,
      description: 'Ordered deep step-by-step learning phases (6 to 10 comprehensive milestones).',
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
            description: 'Estimated study/practice time (e.g., "20 mins").',
          },
          simpleExplanation: {
            type: Type.STRING,
            description:
              'A warm, crystal-clear 3-4 sentence "In simple words" intuition with an everyday analogy so beginners genuinely understand the big idea before seeing code.',
          },
          coreConcept: {
            type: Type.STRING,
            description:
              'Deep, thorough 5-7 sentence architectural explanation covering WHAT this concept is, WHY the problem exists without it, HOW it works internally step by step, and WHEN senior engineers use it.',
          },
          preparation: {
            type: Type.STRING,
            description:
              'Thorough 3-5 sentence preparation & setup guide explaining exactly what to prepare BEFORE coding this phase (required tools, packages/commands, folder or file setup, and key concepts to keep in mind).',
          },
          stepByStepGuide: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              '4 to 6 thorough, sequential walkthrough steps (each 2-3 complete sentences explaining exact actions, reasoning, and how each step connects to the next).',
          },
          codeExample: {
            type: Type.STRING,
            description:
              'A COMPLETE, runnable, well-commented multi-line code example (18-40+ lines with line-by-line explanatory comments showing setup, core logic, and usage/output; return "" only if purely non-technical). NEVER write a tiny 2-3 line toy snippet.',
          },
          codeBreakdown: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              '4 to 6 granular line-by-line or block-by-block explanations unpacking the exact `codeExample` above (what each key line/function/syntax does internally and why it is written that way; empty array [] only if codeExample is empty).',
          },
          solutionWalkthrough: {
            type: Type.STRING,
            description:
              'Deep problem-and-solution walkthrough (5-7 sentences): present a realistic bug, edge case, or feature challenge directly tied to this video topic, explain why naive approaches fail, and walk through the exact complete engineering solution step by step.',
          },
          commonMistakes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              '2 to 3 specific beginner mistakes/pitfalls for this phase, each formatted as "❌ Mistake: ... → ✅ Fix: ... (Why: ...)" (followed on a new line by "ខ្មែរ៖ ..." when output language is English + Khmer).',
          },
          keyTakeaways: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '4 deep, memorable engineering rules, mental models, or gotchas (each 1-2 full sentences).',
          },
          realWorldExample: {
            type: Type.STRING,
            description:
              'A rich, detailed 4-6 sentence real-world production project scenario showing the exact business problem, architectural decision, data flow, and real outcome.',
          },
          actionItems: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '4 concrete, progressive hands-on lab tasks with clear goals and how to verify success.',
          },
        },
        required: [
          'stepNumber',
          'phaseTitle',
          'timestamp',
          'durationEstimate',
          'simpleExplanation',
          'coreConcept',
          'preparation',
          'stepByStepGuide',
          'codeExample',
          'codeBreakdown',
          'solutionWalkthrough',
          'commonMistakes',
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
        'Textbook-quality GitHub Flavored Markdown masterclass study guide with preparation guide, deep explanations, complete runnable code examples, worked solutions, common mistakes, and self-check quiz.',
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
 * Proportionally condense ultra-long transcripts across 24 evenly-spaced timeline blocks
 * so beginning, middle, AND end chapters are all faithfully covered with rich instructor detail.
 */
function condenseTranscriptToBudget(transcript, maxChars = 120000) {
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
 * Compute crisp, safe Gemini `videoMetadata` + `mediaResolution` for native YouTube URL mode:
 * - Uses MEDIA_RESOLUTION_MEDIUM on short/medium videos (<= 20m or clamped unknown duration) so Gemini
 *   can clearly read code editors, terminal commands, and slides on screen!
 * - Gracefully falls back to MEDIA_RESOLUTION_LOW + 0.05 fps on ultra-long videos or token-limit retries.
 */
function computeYouTubeVideoMetadata(durationSeconds, { safeFallback = false } = {}) {
  if (safeFallback) {
    return {
      videoMetadata: { startOffset: '0s', endOffset: '600s', fps: 0.05 },
      mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW,
      isClipped: true,
    };
  }

  if (durationSeconds > 1500) {
    // > 25 min without captions: 15-min window @ 0.1 fps (LOW res) paired with official chapter list
    return {
      videoMetadata: { startOffset: '0s', endOffset: '900s', fps: 0.1 },
      mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW,
      isClipped: true,
    };
  }
  if (durationSeconds > 600) {
    // 10-25 min: MEDIUM resolution @ 0.15 fps (~65-85k tokens) for crisp code & slide reading
    return {
      videoMetadata: { fps: 0.15 },
      mediaResolution: MediaResolution.MEDIA_RESOLUTION_MEDIUM,
      isClipped: false,
    };
  }
  if (durationSeconds > 0) {
    // <= 10 min: MEDIUM resolution @ 0.25 fps (~58k tokens) for razor-sharp code & screen analysis
    return {
      videoMetadata: { fps: 0.25 },
      mediaResolution: MediaResolution.MEDIA_RESOLUTION_MEDIUM,
      isClipped: false,
    };
  }
  // Unknown duration (clamped safely at 15 min @ 0.08 fps with MEDIUM resolution ~45k tokens):
  // works for BOTH short videos AND multi-hour courses while reading VS Code/slides clearly and staying fast on Render!
  return {
    videoMetadata: { startOffset: '0s', endOffset: '900s', fps: 0.08 },
    mediaResolution: MediaResolution.MEDIA_RESOLUTION_MEDIUM,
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
- For \`summary\`, \`simpleExplanation\`, \`coreConcept\`, \`preparation\`, every item in \`stepByStepGuide\`, every item in \`codeBreakdown\`, \`solutionWalkthrough\`, every item in \`commonMistakes\`, \`realWorldExample\`, \`keyTakeaways\`, and \`actionItems\`: write the thorough, complete English explanation first, then add an EQUALLY DETAILED, COMPLETE Khmer explanation on a new line prefixed with \`ខ្មែរ៖ \` (NEVER shorten, skip, or summarize the Khmer part — explain every nuance clearly in natural Cambodian Khmer!).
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
      ? 'Because this is a long course, the opening segment is attached as video+audio along with the official chapter outline above. Use BOTH the video segment AND the full chapter outline to teach the ENTIRE course in deep, textbook-level detail from start to finish with accurate timestamps, preparation guides, complete code examples, and worked solutions.'
      : 'The YouTube video is attached directly as multimodal video+audio input. Watch and listen carefully (including spoken explanations, slides, diagrams, and code shown on screen).';
    return `${header}\n${clipNote}`;
  }

  if (mode === 'audio') {
    return `${header}\nNo subtitles were found, so the compressed speech audio is attached. Transcribe the spoken content into \`transcript\` and generate the full, deep roadmap and study guide.`;
  }

  const safeTranscript = condenseTranscriptToBudget(transcript, 120000);
  return `${header}\nVideo Transcript:\n"""\n${safeTranscript}\n"""`;
}

/**
 * Prompt #1 (Parallel): Deep Structured Learning Roadmap JSON with Preparation,
 * Multi-line Code Examples, and Worked Solutions.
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
  let phaseRange = '5 to 6 deep, comprehensive phases';
  if (totalSeconds >= 2700) {
    phaseRange = '6 to 7 deep, comprehensive phases covering the ENTIRE course from beginning to end';
  } else if (totalSeconds >= 900) {
    phaseRange = '5 to 6 deep, comprehensive phases covering all major topics in depth';
  }

  const docRule = includeDocumentation
    ? `\n2. A textbook-quality **Markdown Study Guide** (\`documentationMarkdown\`, target **2,200–3,200 words**) with Big Picture & architecture diagram, Preparation & Environment Setup, Glossary table, Deep Step-by-Step tutorial with complete commented code examples, Worked Problems & Complete Solutions, Common Mistakes (Bad vs Good code), and 6 Self-Check Quiz questions with full explained answers.`
    : '';

  return `You are a Principal Software Architect and Master Educator famous for **ultra-detailed, granular, textbook-grade video lesson analysis**.
STRICT DEPTH & ACCURACY REQUIREMENT:
- **NEVER write short, generic, or surface-level summaries.**
- **Analyze the ACTUAL video lesson closely**: reference the exact concepts, file names, CLI commands, syntax, diagrams, and teaching progression demonstrated by the instructor, then enrich them with deep mechanical explanations so a learner understands 100% of WHAT happens, WHY it happens, and HOW to reproduce it without getting stuck.

Produce:
1. A granular, deeply analyzed **${phaseRange}** learning roadmap where EVERY SINGLE PHASE includes:
   - \`simpleExplanation\`: Warm, crystal-clear **3–4 sentence** plain-language intuition + an everyday real-life analogy so beginners immediately grasp WHY this concept exists before touching code
   - \`coreConcept\`: Deep **5–7 sentence** mechanical & architectural breakdown covering WHAT it is, WHY the problem exists without it, HOW it works step-by-step behind the scenes (memory/data flow/lifecycle), and WHEN senior engineers choose it over alternatives
   - \`preparation\`: Detailed **3–5 sentence** "Preparation & Setup" guide explaining exact prerequisites, packages/CLI commands to install, folder/file setup, and what mental model to prepare before starting this phase
   - \`stepByStepGuide\`: **4 to 5 thorough sequential walkthrough steps** — each step MUST be **2–3 complete teaching sentences** explaining the exact action, exact syntax/command, how it connects to the previous step, and why it works
   - \`codeExample\`: A **COMPLETE, runnable, production-quality multi-line code example (18–38 lines!)** matching the video's stack/concepts with helpful inline comments explaining key lines and expected output (NEVER write a tiny 2–4 line toy snippet; return "" only if purely non-technical)
   - \`codeBreakdown\`: **4 to 6 granular line-by-line / block-by-block explanations** directly unpacking the \`codeExample\` above (cite the exact line or symbol in backticks, e.g. \`Line 1-3 (import ...)\`, and explain precisely what it executes and why)
   - \`solutionWalkthrough\`: A deep **5–6 sentence Problem & Complete Solution walkthrough** — describe a realistic bug, edge case, or feature requirement tied to this phase, explain why naive approaches break, and walk step by step through the clean production solution
   - \`commonMistakes\`: **2 to 3 concrete beginner traps & exact fixes** formatted as \`❌ Mistake: ... → ✅ Fix: ... (Why: ...)\`
   - \`keyTakeaways\`: **4 deep engineering rules / mental models** (each 1–2 full sentences)
   - \`realWorldExample\`: A rich **4–5 sentence real-world production project scenario** showing the exact business problem, architectural decision, data flow, and concrete outcome
   - \`actionItems\`: **4 concrete, progressive hands-on lab exercises** specifying what to build and exact verification steps${docRule}

${buildLanguageRules(targetLanguage, false)}

${buildSourceContextBlock({ metadata, mode, transcript, isClippedLongVideo })}

Quality Rules:
- Stay faithful to the actual video lesson while explaining every concept with meticulous, granular clarity ("លម្អិតល្អន់").
- Cover the FULL timeline of the video (beginning, middle, AND end — do not rush or shorten later phases).
- Return ONLY valid JSON matching the schema.`;
}

/**
 * Prompt #2 (Parallel): Textbook-Quality Deep Analysis & Masterclass Study Guide (dedicated 32k budget!).
 */
function buildStudyGuidePrompt({
  metadata,
  targetLanguage,
  mode,
  transcript,
  isClippedLongVideo = false,
}) {
  const totalSeconds = metadata.durationSeconds || 0;
  const docTarget = totalSeconds >= 2700 ? '3,500 to 4,800 words' : '2,800 to 3,800 words';

  return `You are a Principal Software Architect and Master Educator writing a **meticulous, ultra-detailed GitHub Flavored Markdown Lesson Analysis & Study Handbook** (target **${docTarget}**).
STRICT DEPTH REQUIREMENT: **NEVER write short, vague, or rushed notes.** Analyze what the video teaches thoroughly, explain the internal mechanics behind every concept, give exact preparation steps, provide complete runnable code examples with line-by-line breakdowns, compare trade-offs, and include full worked solutions.
Output ONLY clean Markdown (do NOT wrap the entire document in a \`\`\`markdown code fence, and do NOT output JSON).

Structure your handbook with ALL 8 thorough sections:
1. **Big Picture, Video Breakdown & Deep Mental Model** — deep analysis of the core problem this lesson solves, how every module in the video connects together, plus a clean ASCII architecture/data-flow diagram.
2. **Preparation & Environment Setup Guide** — exact prerequisites, step-by-step installation/setup CLI commands, recommended project folder structure, and a "Before You Code" readiness checklist.
3. **Comprehensive Technical Glossary** — rich Markdown table of 10–15 key technical terms from the video with thorough meanings and when/why to use each.
4. **Deep Step-by-Step Lesson Analysis & Line-by-Line Code Examples** — dedicated subsections covering EVERY major topic/chapter taught in the video in exact logical order. For EACH topic provide: intuitive analogy, deep explanation of how it works internally, a **complete runnable fenced code block (18–38 lines)** with comments, a **granular line-by-line explanation**, and expected output.
5. **Concept Comparison & Decision Matrix** — Markdown table comparing key approaches/APIs introduced in the video (e.g., when to choose Option A vs Option B, pros/cons, performance/maintainability impact).
6. **Real-World Worked Problems & Complete Solutions** — walk through **2 to 3 realistic developer challenges** (Problem Statement → Deep Analysis & Design Plan → Complete Working Code Solution → Edge Cases & Why This Scales).
7. **Common Mistakes (❌ Bad vs ✅ Good Code) & Debugging Checklist** — side-by-side wrong code vs correct production code explaining the exact root cause of each bug and how to inspect/fix it.
8. **Mastery Self-Check Quiz & Hands-On Capstone Challenge** — **6–8 conceptual + coding questions** with full explained solutions, plus 1 realistic mini-project challenge to cement mastery.

${buildLanguageRules(targetLanguage, true)}

${buildSourceContextBlock({ metadata, mode, transcript, isClippedLongVideo })}

Quality Rules:
- Stay faithful to the actual video content while going deep enough that a learner truly masters the subject from this handbook alone.
- Pair rich English explanations with equally thorough, natural Khmer explanations for every section when bilingual mode is active.
- Cover the FULL timeline of the video thoroughly from beginning to end.`;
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

  const activeModels = getActiveGeminiModels();
  const roadmapModels = [
    ...new Set([activeModels.roadmap, activeModels.studyGuide, ...EMERGENCY_FALLBACK_MODELS]),
  ];
  const studyGuideModels = [
    ...new Set([activeModels.studyGuide, activeModels.roadmap, ...EMERGENCY_FALLBACK_MODELS]),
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
      msg.includes('high demand') ||
      msg.includes('location is not supported')
    );
  };

  const supportsThinkingLevel = (model) =>
    model.includes('gemini-3-flash') ||
    (model.includes('gemini-3.5-flash') && !model.includes('lite')) ||
    model.includes('gemini-3.6-flash');

  const runGeminiTask = async ({
    label,
    modelChain,
    buildContents,
    responseSchema = null,
    maxOutputTokens = 8192,
    initialClipped = false,
  }) => {
    let usedSafeClipFallback = initialClipped;
    let currentRequest = buildContents(false);
    let lastError = null;

    const invokeModel = async (model, reqPayload) => {
      const t0 = Date.now();
      const reqContents = reqPayload?.contents ?? reqPayload;
      const reqMediaResolution = reqPayload?.mediaResolution || null;
      const config = {
        temperature: 0.3,
        maxOutputTokens,
        abortSignal: AbortSignal.timeout(85000),
      };

      if (responseSchema) {
        config.responseMimeType = 'application/json';
        config.responseSchema = responseSchema;
      }

      if (mode === 'youtube_url') {
        config.mediaResolution = reqMediaResolution || MediaResolution.MEDIA_RESOLUTION_LOW;
      }

      if (supportsThinkingLevel(model)) {
        // gemini-3-flash-preview runs MEDIUM deep thinking cleanly in ~28s for Study Guide;
        // gemini-3.5-flash runs LOW thinking so it delivers maximum depth without stalling past Render's timeout.
        const isGemini35 = model.includes('gemini-3.5-flash') && !model.includes('lite');
        config.thinkingConfig = {
          thinkingLevel: !isGemini35 && label === 'study-guide' ? 'MEDIUM' : 'LOW',
        };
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

      // If structured JSON response got truncated or malformed, throw retryable error so fallback completes cleanly
      if (responseSchema) {
        try {
          safeParseGeminiJson(text);
        } catch {
          const truncErr = new Error(`Model ${model} returned truncated JSON for ${label}.`);
          truncErr.status = 500;
          throw truncErr;
        }
      }

      console.log(`[geminiService] ${model} (${mode}/${label}) completed in ${Date.now() - t0}ms`);
      return text;
    };

    for (const model of modelChain) {
      try {
        return await invokeModel(model, currentRequest);
      } catch (err) {
        if (mode === 'youtube_url' && !usedSafeClipFallback && isVideoSizeOrFrameLimitError(err)) {
          console.warn(
            `[geminiService] Frame/token limit hit on ${model} (${label}); retrying with safe low-res low-FPS window...`
          );
          usedSafeClipFallback = true;
          currentRequest = buildContents(true);
          try {
            return await invokeModel(model, currentRequest);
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
        modelChain: studyGuideModels,
        buildContents: () => [audioPart, audioPrompt],
        responseSchema: buildRoadmapSchema({
          includeDocumentationField: true,
          includeTranscriptField: true,
        }),
        maxOutputTokens: 32768,
      });

      const parsed = sanitizePayloadStrings(safeParseGeminiJson(rawText));
      return normalizeRoadmapPayload(parsed, metadata.title);
    }

    if (mode === 'youtube_url' && !youtubeUrl) {
      throw new Error('YouTube URL is required for native YouTube video mode.');
    }

    const initialYouTubeMeta =
      mode === 'youtube_url' ? computeYouTubeVideoMetadata(metadata?.durationSeconds || 0) : null;

    const makeMediaPart = (useSafeFallback) => {
      if (mode !== 'youtube_url') return null;
      const { videoMetadata, mediaResolution, isClipped } = useSafeFallback
        ? computeYouTubeVideoMetadata(metadata?.durationSeconds || 0, { safeFallback: true })
        : initialYouTubeMeta;
      return {
        part: { fileData: { fileUri: youtubeUrl }, videoMetadata },
        mediaResolution,
        isClipped,
      };
    };

    const roadmapSchema = buildRoadmapSchema({
      includeDocumentationField: false,
      includeTranscriptField: false,
    });

    // Run Roadmap JSON (gemini-3.5-flash-lite) and Markdown Study Guide (gemini-3-flash-preview) IN PARALLEL!
    // Uses two separate Free-Tier model quota buckets with automatic cross-fallback and 32k token budgets.
    const [roadmapRaw, studyGuideRaw] = await Promise.all([
      runGeminiTask({
        label: 'roadmap',
        modelChain: roadmapModels,
        responseSchema: roadmapSchema,
        maxOutputTokens: 32768,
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
          return media
            ? { contents: [media.part, prompt], mediaResolution: media.mediaResolution }
            : { contents: prompt, mediaResolution: null };
        },
      }),
      runGeminiTask({
        label: 'study-guide',
        modelChain: studyGuideModels,
        responseSchema: null,
        maxOutputTokens: 32768,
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
          return media
            ? { contents: [media.part, prompt], mediaResolution: media.mediaResolution }
            : { contents: prompt, mediaResolution: null };
        },
      }),
    ]);

    const parsed = sanitizePayloadStrings(safeParseGeminiJson(roadmapRaw));
    const normalized = normalizeRoadmapPayload(parsed, metadata.title);
    const cleanMarkdown = sanitizeKhmerString(
      studyGuideRaw
        .trim()
        .replace(/^```(?:markdown|md)?\s*\n?/i, '')
        .replace(/\n?```\s*$/, '')
        .trim()
    );

    return {
      title: normalized.title,
      summary: normalized.summary,
      prerequisites: normalized.prerequisites,
      roadmap: normalized.roadmap,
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
