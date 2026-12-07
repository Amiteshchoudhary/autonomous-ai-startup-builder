import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { Schema } from '@google/genai';
import type { VerifiedSource } from '../../shared/types.ts';

const DEFAULT_PRIMARY_MODEL = 'gemini-4-hydrogen';
const DEFAULT_FALLBACK_MODEL = 'gemini-3.1-flash-lite';

const DEPRECATED_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.5-flash-lite',
]);

// Runtime memory of models rejected with 404/NOT_FOUND so subsequent agents skip them immediately
const runtimeRejectedModels = new Set<string>();

const DEFAULT_API_TIMEOUT_MS = 75_000;

function normalizeModelId(raw: string): string {
  return raw.trim().replace(/^models\//i, '');
}

function isRetiredModel(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  if (DEPRECATED_MODELS.has(lower)) return true;
  if (
    lower.startsWith('gemini-1.') ||
    lower.startsWith('gemini-2.0') ||
    lower.startsWith('gemini-2.5')
  ) {
    return true;
  }
  return false;
}

export function getConfiguredGeminiModel(): string {
  const envRaw = process.env.GEMINI_MODEL?.trim();
  if (envRaw) {
    const normalized = normalizeModelId(envRaw);
    if (normalized && !isRetiredModel(normalized) && !runtimeRejectedModels.has(normalized)) {
      return normalized;
    }
  }
  if (!runtimeRejectedModels.has(DEFAULT_PRIMARY_MODEL)) {
    return DEFAULT_PRIMARY_MODEL;
  }
  return DEFAULT_FALLBACK_MODEL;
}

function getOrderedCandidateModels(): string[] {
  const candidates: string[] = [];
  const primary = getConfiguredGeminiModel();
  for (const m of [primary, DEFAULT_PRIMARY_MODEL, DEFAULT_FALLBACK_MODEL]) {
    if (!candidates.includes(m) && !runtimeRejectedModels.has(m)) {
      candidates.push(m);
    }
  }
  return candidates.length > 0 ? candidates : [DEFAULT_PRIMARY_MODEL, DEFAULT_FALLBACK_MODEL];
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error('Workflow cancelled by user.');
  }
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<T> {
  assertNotAborted(signal);

  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;

  const racePromises: Array<Promise<T>> = [promise];

  racePromises.push(
    new Promise<T>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(
          new Error(
            `Gemini API request timed out after ${Math.round(timeoutMs / 1000)}s. Click Retry to run this agent again.`,
          ),
        );
      }, timeoutMs);
    }),
  );

  if (signal) {
    racePromises.push(
      new Promise<T>((_resolve, reject) => {
        onAbort = () => reject(new Error('Workflow cancelled by user.'));
        signal.addEventListener('abort', onAbort, { once: true });
      }),
    );
  }

  try {
    return await Promise.race(racePromises);
  } finally {
    if (timer) clearTimeout(timer);
    if (signal && onAbort) signal.removeEventListener('abort', onAbort);
  }
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  assertNotAborted(signal);
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Workflow cancelled by user.'));
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

function isModelUnavailableError(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes('"code":404') ||
    lower.includes('404') ||
    lower.includes('not_found') ||
    lower.includes('no longer available') ||
    lower.includes('is not found') ||
    lower.includes('model not found')
  );
}

async function withRetry<T>(
  fn: (modelName: string) => Promise<T>,
  options?: { maxRetries?: number; timeoutMs?: number; signal?: AbortSignal },
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 2;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_API_TIMEOUT_MS;
  const signal = options?.signal;

  const candidates = getOrderedCandidateModels();
  let modelIdx = 0;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries + candidates.length - 1; attempt++) {
    assertNotAborted(signal);
    const modelToUse = candidates[Math.min(modelIdx, candidates.length - 1)];
    try {
      return await withTimeout(fn(modelToUse), timeoutMs, signal);
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Workflow cancelled')) {
        throw err;
      }

      // Immediately fall back to next candidate model if current model is 404 / unavailable
      if (isModelUnavailableError(msg) && modelIdx < candidates.length - 1) {
        runtimeRejectedModels.add(modelToUse);
        modelIdx += 1;
        continue;
      }

      const isRetryable =
        msg.includes('429') ||
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('DEADLINE_EXCEEDED') ||
        msg.includes('timed out');

      if (!isRetryable || attempt >= maxRetries) {
        break;
      }

      if (modelIdx < candidates.length - 1) {
        modelIdx += 1;
      }
      const backoffMs = 1000 * Math.pow(2, attempt);
      await sleepWithAbort(backoffMs, signal);
    }
  }
  throw formatGeminiError(lastError);
}

function formatGeminiError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('Workflow cancelled')) {
    return new Error('Workflow cancelled by user.');
  }
  if (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('403')
  ) {
    return new Error(
      'Gemini API authentication failed. Please verify your GEMINI_API_KEY in Settings > Secrets.',
    );
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return new Error(
      'Gemini API rate limit or quota reached (429). Wait a moment and click Retry, or verify your billing tier in Settings > Secrets.',
    );
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
    return new Error(
      'Gemini service is experiencing a temporary demand spike (503). Click Retry to re-run this agent.',
    );
  }
  if (raw.includes('timed out')) {
    return new Error(raw);
  }
  return new Error(`Gemini API error: ${raw}`);
}

export function extractJsonFromText<T>(rawText: string): T {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      try {
        return JSON.parse(fenced[1].trim()) as T;
      } catch {
        // continue
      }
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error('Model returned non-JSON output that could not be parsed.');
  }
}

export async function generateStructuredJson<T>(params: {
  systemInstruction: string;
  prompt: string;
  responseSchema?: Schema;
  thinkingLevel?: ThinkingLevel;
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<T> {
  const ai = createGeminiClient();

  return withRetry(
    async (model) => {
      const response = await ai.models.generateContent({
        model,
        contents: params.prompt,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          ...(params.responseSchema ? { responseSchema: params.responseSchema } : {}),
          ...(params.thinkingLevel && model !== 'gemini-3.1-flash-lite'
            ? { thinkingConfig: { thinkingLevel: params.thinkingLevel } }
            : {}),
        },
      });

      const text = response.text;
      if (!text) {
        throw new Error('Gemini returned an empty response.');
      }
      return extractJsonFromText<T>(text);
    },
    { timeoutMs: params.timeoutMs ?? DEFAULT_API_TIMEOUT_MS, signal: params.signal },
  );
}

export async function generateGroundedSearchBrief(params: {
  systemInstruction: string;
  queryPrompt: string;
  timeoutMs?: number;
  maxRetries?: number;
  signal?: AbortSignal;
}): Promise<{
  researchText: string;
  sources: VerifiedSource[];
  searchQueries: string[];
  retrievedAt: string;
}> {
  const ai = createGeminiClient();

  return withRetry(
    async (model) => {
      const response = await ai.models.generateContent({
        model,
        contents: params.queryPrompt,
        config: {
          systemInstruction: params.systemInstruction,
          tools: [{ googleSearch: {} }],
          ...(model !== 'gemini-3.1-flash-lite'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });

      const retrievedAt = new Date().toISOString();
      const text = response.text ?? '';
      const candidate = response.candidates?.[0];
      const groundingMetadata = candidate?.groundingMetadata;
      const chunks = groundingMetadata?.groundingChunks ?? [];
      const webSearchQueries = groundingMetadata?.webSearchQueries ?? [];

      const seen = new Set<string>();
      const sources: VerifiedSource[] = [];
      for (const chunk of chunks) {
        const uri = chunk.web?.uri;
        const title = chunk.web?.title;
        if (uri && /^https?:\/\//i.test(uri) && !seen.has(uri)) {
          seen.add(uri);
          sources.push({
            title: title || uri,
            url: uri,
            retrievedAt,
            provider: 'google_search',
          });
        }
      }

      return {
        researchText: text,
        sources,
        searchQueries: webSearchQueries,
        retrievedAt,
      };
    },
    {
      timeoutMs: params.timeoutMs ?? 30_000,
      maxRetries: params.maxRetries ?? 1,
      signal: params.signal,
    },
  );
}
