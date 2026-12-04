/** Answers taken this drive, kept per prompt: repeats are refused within a prompt only. */
export type UsedAnswers = Record<string, string[]>;

export function usedFor(used: UsedAnswers, promptId: string): string[] {
  return used[promptId] ?? [];
}

export function addUsed(used: UsedAnswers, promptId: string, ...answers: string[]): UsedAnswers {
  return { ...used, [promptId]: [...usedFor(used, promptId), ...answers] };
}
