// Small text helpers: sentences joined without doubled punctuation, prompts that only repeat a label.

/** Collapse a doubled full stop ("2♠.." but not an ellipsis) and stray spaces. */
export function tidy(text: string): string {
  return text.replace(/([^.])\.\.(?!\.)/g, '$1.').replace(/\s{2,}/g, ' ').trim()
}

/** Join sentences with one space, giving each exactly one closing mark. */
export function joinSentences(parts: readonly string[]): string {
  return parts
    .map(p => tidy(p))
    .filter(p => p !== '')
    .map(p => (/[.!?\u2026]$/.test(p) ? p : `${p}.`))
    .join(' ')
}

const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** True when `prompt` says nothing more than `label` ("Play" and "Play."). */
export function repeatsLabel(prompt: string, label: string): boolean {
  return plain(prompt) === plain(label)
}

/** "a piece", "an Item": the word with its article, by first letter. */
export const a = (word: string): string => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`
