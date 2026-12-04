export const JUDGE_CLIENT_TIMEOUT_MS = 9000;

/** match: a curated answer; none: the judge said no; offline: could not be asked (network, 5xx, 429, abort). */
export type JudgeResult = { status: 'match'; match: string } | { status: 'none' } | { status: 'offline' };

/** Turns an HTTP outcome into a JudgeResult. Pure, so it can be tested. */
export function parseJudgeResponse(ok: boolean, data: unknown): JudgeResult {
  if (!ok) return { status: 'offline' };
  const match = (data as { match?: unknown } | null)?.match;
  return typeof match === 'string' && match ? { status: 'match', match } : { status: 'none' };
}

/** Asks /api/judge whether `answer` means one of the prompt's curated answers. */
export async function fetchJudge(promptId: string, answer: string, signal: AbortSignal): Promise<JudgeResult> {
  try {
    const res = await fetch('/api/judge', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ promptId, answer }),
      signal,
    });
    if (!res.ok) return parseJudgeResponse(false, null);
    return parseJudgeResponse(true, await res.json());
  } catch {
    return { status: 'offline' };
  }
}
