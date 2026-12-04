export const JUDGE_CLIENT_TIMEOUT_MS = 9000;

/** Asks /api/judge whether `answer` means one of the prompt's curated answers. Resolves null on any failure. */
export async function fetchJudge(promptId: string, answer: string, signal: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch('/api/judge', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ promptId, answer }),
      signal,
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    const match = (data as { match?: unknown } | null)?.match;
    return typeof match === 'string' && match ? match : null;
  } catch {
    return null;
  }
}
