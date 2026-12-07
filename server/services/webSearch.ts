import type { VerifiedSource } from '../../shared/types.ts';
import { webResearchCache } from './cache.ts';
import { generateGroundedSearchBrief } from './gemini.ts';

export interface LiveWebSearchBundle {
  webSearchActive: boolean;
  provider: string;
  retrievedAt: string;
  limitationNotice?: string;
  briefingText: string;
  sources: VerifiedSource[];
}

interface TavilyResult {
  title?: string;
  url?: string;
  content?: string;
  published_date?: string;
}

interface TavilyResponse {
  results?: TavilyResult[];
}

async function queryTavilyIfConfigured(
  query: string,
  retrievedAt: string,
  signal?: AbortSignal,
): Promise<VerifiedSource[]> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) return [];

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const onExternalAbort = () => controller.abort();
    signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: apiKey,
          query,
          search_depth: 'basic',
          max_results: 6,
        }),
        signal: controller.signal,
      });

      if (!res.ok) return [];
      const data = (await res.json()) as TavilyResponse;
      return (data.results ?? [])
        .filter((r) => r.url && /^https?:\/\//i.test(r.url))
        .map((r) => ({
          title: r.title || r.url!,
          url: r.url!,
          publicationDate: r.published_date || undefined,
          retrievedAt,
          snippet: r.content?.slice(0, 280),
          provider: 'tavily' as const,
        }));
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onExternalAbort);
    }
  } catch {
    return [];
  }
}

export async function runLiveWebResearch(params: {
  cacheKey?: string;
  topic: string;
  researchGoal: string;
  tavilyQuery: string;
  signal?: AbortSignal;
}): Promise<LiveWebSearchBundle> {
  const cacheKey = params.cacheKey
    ? `web:${params.cacheKey.toLowerCase().slice(0, 140)}`
    : null;
  if (cacheKey) {
    const cached = webResearchCache.get(cacheKey) as LiveWebSearchBundle | null;
    if (cached) {
      return cached;
    }
  }

  const retrievedAt = new Date().toISOString();
  const sourcesMap = new Map<string, VerifiedSource>();
  const providersUsed: string[] = [];
  let briefingText = '';
  let limitationNotice: string | undefined;

  const hasTavily = Boolean(process.env.TAVILY_API_KEY?.trim());
  let groundingFailureMsg: string | undefined;

  // Run Google Search Grounding and optional Tavily query in parallel!
  const [groundedResult, tavilyResult] = await Promise.allSettled([
    generateGroundedSearchBrief({
      systemInstruction:
        'You are a rigorous venture market intelligence researcher. Use live Google Search to gather real, current facts, real companies, public pricing, publication dates/years when mentioned, and industry trends. Never invent URLs or fabricate statistics.',
      queryPrompt: `${params.researchGoal}\n\nTopic focus: ${params.topic}\n\nInclude concrete company names, real trends, publication dates/years where available, and factual findings from retrieved search results.`,
      timeoutMs: hasTavily ? 18_000 : 30_000,
      maxRetries: hasTavily ? 0 : 1,
      signal: params.signal,
    }),
    queryTavilyIfConfigured(params.tavilyQuery, retrievedAt, params.signal),
  ]);

  if (groundedResult.status === 'fulfilled') {
    briefingText = groundedResult.value.researchText;
    if (groundedResult.value.sources.length > 0) {
      providersUsed.push('Google Search Grounding');
      for (const s of groundedResult.value.sources) {
        sourcesMap.set(s.url, s);
      }
    }
  } else {
    const msg =
      groundedResult.reason instanceof Error
        ? groundedResult.reason.message
        : 'Unknown search error';
    if (msg.includes('Workflow cancelled')) {
      throw groundedResult.reason;
    }
    groundingFailureMsg = msg;
  }

  if (tavilyResult.status === 'fulfilled' && tavilyResult.value.length > 0) {
    providersUsed.push('Tavily Web Search');
    for (const s of tavilyResult.value) {
      if (!sourcesMap.has(s.url)) {
        sourcesMap.set(s.url, s);
      }
    }
    const tavilyDigest = tavilyResult.value
      .map(
        (s) =>
          `- ${s.title} (${s.url})${s.publicationDate ? ` [Published: ${s.publicationDate}]` : ''}: ${s.snippet || ''}`,
      )
      .join('\n');
    briefingText = `${briefingText}\n\nAdditional Web Search Findings:\n${tavilyDigest}`.trim();
  }

  const allSources = Array.from(sourcesMap.values());
  const webSearchActive = allSources.length > 0;

  if (!webSearchActive) {
    limitationNotice = groundingFailureMsg
      ? `Live web search was unavailable (${groundingFailureMsg}). Findings below are clearly marked as AI-generated domain analysis.`
      : 'Live web search returned zero external citations for this query. The report below is labeled as AI-generated analysis based on available information.';
  }

  const bundle: LiveWebSearchBundle = {
    webSearchActive,
    provider:
      providersUsed.length > 0
        ? providersUsed.join(' + ')
        : 'AI Domain Analysis (Live Search Unavailable)',
    retrievedAt,
    limitationNotice,
    briefingText,
    sources: allSources,
  };

  // Only cache when live web search succeeded (so transient failures are never stuck in cache)
  if (cacheKey && webSearchActive) {
    webResearchCache.set(cacheKey, bundle, 15 * 60 * 1000);
  }

  return bundle;
}
