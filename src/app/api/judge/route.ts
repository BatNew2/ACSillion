import Anthropic from '@anthropic-ai/sdk';
import {
  JUDGE_SYSTEM,
  cacheKey,
  canonicalAnswers,
  judgeUserMessage,
  parseMatch,
  validateJudgeRequest,
} from '@/lib/judge-core';

const MODEL = 'claude-opus-5-5';
const CACHE_MAX = 500;
const cache = new Map<string, string | null>();

const SCHEMA = {
  type: 'object',
  properties: { match: { type: ['string', 'null'] } },
  required: ['match'],
  additionalProperties: false,
} as const;

/** Asks Claude whether the answer means one of the curated answers. Any failure is "no match". */
async function judge(prompt: Parameters<typeof judgeUserMessage>[0], answer: string): Promise<{ match: string | null; cacheable: boolean }> {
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
      { timeout: 8000, maxRetries: 0 },
    );
    if (response.stop_reason === 'refusal') return { match: null, cacheable: true };
    const block = response.content.find((b) => b.type === 'text');
    return { match: block && block.type === 'text' ? parseMatch(block.text, canonicals) : null, cacheable: true };
  } catch (err) {
    if (err instanceof Anthropic.APIError) console.error(`judge: api error ${err.status ?? ''} ${err.name}`);
    else console.error('judge: failed', err instanceof Error ? err.name : 'unknown');
    return { match: null, cacheable: false };
  }
}

export async function POST(request: Request) {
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

  const { match, cacheable } = await judge(checked.prompt, checked.answer);
  if (cacheable) {
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
    cache.set(key, match);
  }
  return Response.json({ match });
}
