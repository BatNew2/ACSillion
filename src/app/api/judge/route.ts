import Anthropic from '@anthropic-ai/sdk';
import {
  JUDGE_SYSTEM,
  cacheKey,
  canonicalAnswers,
  judgeUserMessage,
  parseMatch,
  validateJudgeRequest,
} from '@/lib/judge-core';
import { clientKey, createFlightGate, createRateLimiter, sameOrigin } from '@/lib/judge-guard';

const MODEL = 'claude-opus-5-5';
const CACHE_MAX = 500;
const cache = new Map<string, string | null>();
const limiter = createRateLimiter(30, 60_000);
const gate = createFlightGate<Verdict>(8);

/** failed = the judge could not give an answer (the client shows "offline"); cacheable = safe to remember */
interface Verdict {
  match: string | null;
  failed: boolean;
  cacheable: boolean;
}

const SCHEMA = {
  type: 'object',
  properties: { match: { type: ['string', 'null'] } },
  required: ['match'],
  additionalProperties: false,
} as const;

/** Asks Claude whether the answer means one of the curated answers. */
async function judge(prompt: Parameters<typeof judgeUserMessage>[0], answer: string, signal: AbortSignal): Promise<Verdict> {
  const canonicals = canonicalAnswers(prompt);
  try {
    const client = new Anthropic(); // reads ANTHROPIC_API_KEY
    const response = await client.messages.create(
      {
        model: MODEL,
        max_tokens: 1024,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
        system: JUDGE_SYSTEM,
        messages: [{ role: 'user', content: judgeUserMessage(prompt, canonicals, answer) }],
      },
      { timeout: 8000, maxRetries: 0, signal },
    );
    if (response.stop_reason === 'refusal') return { match: null, failed: false, cacheable: false };
    if (response.stop_reason === 'max_tokens') return { match: null, failed: true, cacheable: false };
    const block = response.content.find((b) => b.type === 'text');
    return { match: block && block.type === 'text' ? parseMatch(block.text, canonicals) : null, failed: false, cacheable: true };
  } catch (err) {
    if (err instanceof Anthropic.APIError) console.error(`judge: api error ${err.status ?? ''} ${err.name}`);
    else console.error('judge: failed', err instanceof Error ? err.name : 'unknown');
    return { match: null, failed: true, cacheable: false };
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request.headers)) return Response.json({ match: null, error: 'forbidden' }, { status: 403 });
  if (!limiter.hit(clientKey(request.headers))) return Response.json({ match: null, error: 'rate limited' }, { status: 429 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'bad body' }, { status: 400 });
  }
  const checked = validateJudgeRequest(body);
  if (!checked.ok) return Response.json({ error: checked.error }, { status: 400 });

  const key = cacheKey(checked.prompt.id, checked.answer);
  if (cache.has(key)) return Response.json({ match: cache.get(key) ?? null });

  const flight = gate.run(key, () => judge(checked.prompt, checked.answer, request.signal));
  if (!flight) return Response.json({ match: null, error: 'busy' }, { status: 429 });
  const verdict = await flight;
  if (verdict.failed) return Response.json({ match: null, error: 'unavailable' }, { status: 503 });
  if (verdict.cacheable) {
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
    cache.set(key, verdict.match);
  }
  return Response.json({ match: verdict.match });
}
