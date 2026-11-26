export function normalizeDictionaryWord(word: string): string {
  return word.trim().replace(/\s+/g, ' ');
}

export function buildPersonalDictionarySet(
  words: Array<string | { word: string }>
): Set<string> {
  const out = new Set<string>();
  for (const item of words) {
    const raw = typeof item === 'string' ? item : item.word;
    const clean = normalizeDictionaryWord(raw).toLowerCase();
    if (clean) out.add(clean);
  }
  return out;
}

export function parseDictionaryImportText(raw: string): string[] {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split(/[\n,;]+/)
    .map((w) => normalizeDictionaryWord(w))
    .filter((w) => w.length >= 2);
  return Array.from(new Set(lines));
}

export function exportDictionaryAsText(words: Array<{ word: string; language: string }>): string {
  return words.map((w) => w.word).join('\n');
}
