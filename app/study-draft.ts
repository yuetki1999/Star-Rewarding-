import { useEffect } from "react";

// Only restore local answer drafts after the server reopens this exact attempt.
// Device-local data does not decide access, grading or rewards.
export function readDraft<T>(id: string, initial: T[]) {
  const fresh = { index: 0, answers: initial };
  try {
    const stored = JSON.parse(
      sessionStorage.getItem("study-attempt-" + id) ?? "null",
    );
    if (
      stored &&
      Array.isArray(stored.answers) &&
      stored.answers.length === initial.length &&
      Number.isInteger(stored.index) &&
      stored.index >= 0 &&
      stored.index < initial.length &&
      stored.answers.every(
        (v: unknown, i: number) => v != null && typeof v === typeof initial[i],
      )
    ) {
      return stored as typeof fresh;
    }
  } catch {}
  return fresh;
}
export function useSaveDraft(
  id: string | undefined,
  index: number,
  answers: unknown[],
  finished: boolean,
) {
  useEffect(() => {
    if (!id) return;
    try {
      const key = "study-attempt-" + id;
      if (finished) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify({ index, answers }));
    } catch {}
  }, [id, index, answers, finished]);
}
