/**
 * Keyword parsing helpers.
 * Supports English comma, Chinese comma, and newlines.
 */
export function splitKeywords(input: string): string[] {
  return input
    .split(/[,\uff0c\n\r]/)
    .map((item) => item.trim())
    .filter(Boolean)
}

/** Merge new text input into existing tags with dedupe and max count. */
export function mergeKeywords(
  existing: string[],
  input: string,
  max = 20,
): string[] {
  const next = [...existing]
  for (const part of splitKeywords(input)) {
    if (!next.includes(part) && next.length < max) next.push(part)
  }
  return next
}

export function parseKeywordText(input: string): string[] {
  return [...new Set(splitKeywords(input))]
}

export function formatKeywordText(keywords: string[] | null | undefined): string {
  return (keywords ?? []).join('\n')
}
