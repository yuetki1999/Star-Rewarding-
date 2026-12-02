// Ignore presentation punctuation and accept should not as the full negative form.
export function normalizeAdviceAnswer(text: string) {
  return text
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[.,!?;:]/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\bshould not\b/g, "shouldn't");
}
export function adviceAnswerMatches(
  text: string,
  expected: string,
  accepted: string[] = [],
) {
  const normalized = normalizeAdviceAnswer(text);
  return [expected, ...accepted].some(
    (answer) => normalizeAdviceAnswer(answer) === normalized,
  );
}
