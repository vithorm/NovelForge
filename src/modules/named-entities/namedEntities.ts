import type { NamedEntity, NamedEntityCategory } from '../../types/novelforge.js';

export const NAMED_ENTITY_CATEGORIES: NamedEntityCategory[] = [
  'Personagem',
  'Sobrenome',
  'Localidade',
  'Cidade',
  'Reino',
  'País',
  'Organização',
  'Facção',
  'Família',
  'Habilidade',
  'Magia',
  'Objeto',
  'Criatura',
  'Raça',
  'Espécie',
  'Título',
  'Termo fictício',
  'Outro',
];

export interface EntitySpanMatch {
  entity: NamedEntity;
  matchedText: string;
  from: number;
  to: number;
  isVariation: boolean;
}

export interface CandidateNamedEntity {
  term: string;
  suggestedCategory: NamedEntityCategory;
  occurrences: number;
  midSentenceOccurrences: number;
  sampleContext: string;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function levenshteinDistance(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;
  const dp = Array.from({ length: lb + 1 }, (_, i) => i);
  for (let i = 1; i <= la; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= lb; j++) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[lb];
}

function stripDiacritics(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Matches compound and single named entities (including officialSpelling and approved variations)
 * longest-first so compound names like "Ordem dos Cavaleiros Negros" are treated
 * as a single unit rather than split into individual words.
 */
export function findCompoundEntitySpans(
  text: string,
  entities: NamedEntity[],
  baseOffset = 0
): EntitySpanMatch[] {
  if (!text || entities.length === 0) return [];

  const variants: Array<{ patternText: string; entity: NamedEntity; isVariation: boolean }> = [];
  for (const ent of entities) {
    if (!ent.approved || !ent.term.trim()) continue;
    const seen = new Set<string>();
    const addVariant = (val: string | undefined, isVariation: boolean) => {
      const clean = (val || '').trim();
      if (!clean) return;
      const key = ent.caseSensitive ? clean : clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      variants.push({ patternText: clean, entity: ent, isVariation });
    };
    addVariant(ent.term, false);
    addVariant(ent.officialSpelling, false);
    for (const v of ent.variations || []) {
      addVariant(v, true);
    }
  }

  // Sort longest first so compound phrases claim spans before shorter tokens
  variants.sort((a, b) => b.patternText.length - a.patternText.length);

  const matches: EntitySpanMatch[] = [];
  const occupiedRanges: Array<[number, number]> = [];

  const overlapsOccupied = (from: number, to: number) =>
    occupiedRanges.some(([s, e]) => from < e && to > s);

  for (const item of variants) {
    const escaped = escapeRegExp(item.patternText).replace(/\s+/g, '\\s+');
    const flags = item.entity.caseSensitive ? 'gu' : 'giu';
    const re = new RegExp(`(?<!\\p{L})${escaped}(?!\\p{L})`, flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const relFrom = m.index;
      const relTo = relFrom + m[0].length;
      if (!overlapsOccupied(relFrom, relTo)) {
        occupiedRanges.push([relFrom, relTo]);
        matches.push({
          entity: item.entity,
          matchedText: m[0],
          from: baseOffset + relFrom,
          to: baseOffset + relTo,
          isVariation: item.isVariation,
        });
      }
      if (re.lastIndex === m.index) re.lastIndex++;
    }
  }

  return matches.sort((a, b) => a.from - b.from);
}

/**
 * Detects likely typos against registered proper names (e.g., "Eldorea", "Eldórea", "Eldorai" -> "Eldoria").
 */
export function suggestEntityTypo(
  word: string,
  entities: NamedEntity[]
): { entity: NamedEntity; suggestion: string; distance: number } | null {
  const clean = word.trim();
  if (clean.length < 4) return null;
  const lower = clean.toLowerCase();
  const folded = stripDiacritics(lower);

  let best: { entity: NamedEntity; suggestion: string; distance: number } | null = null;

  for (const ent of entities) {
    if (!ent.approved) continue;
    const canonical = (ent.officialSpelling || ent.term).trim();
    const candidates: Array<{ raw: string; suggestAs: string }> = [];
    if (canonical) candidates.push({ raw: canonical, suggestAs: canonical });
    if (ent.term.trim() && ent.term.trim() !== canonical) {
      candidates.push({ raw: ent.term.trim(), suggestAs: canonical || ent.term.trim() });
    }
    for (const part of ent.term.split(/\s+/)) {
      if (part.trim().length >= 4) {
        candidates.push({ raw: part.trim(), suggestAs: part.trim() });
      }
    }
    for (const v of ent.variations || []) {
      const tv = v.trim();
      if (tv.length >= 4) candidates.push({ raw: tv, suggestAs: tv });
    }

    for (const item of candidates) {
      const trimCand = item.raw;
      if (trimCand.length < 4) continue;
      const candLower = trimCand.toLowerCase();
      if (candLower === lower) {
        if (ent.caseSensitive && clean !== trimCand) {
          const dist = 0.25;
          if (!best || dist < best.distance) {
            best = { entity: ent, suggestion: item.suggestAs, distance: dist };
          }
          continue;
        }
        return null; // Exact match, not a typo
      }
      if (Math.abs(candLower.length - lower.length) > 2) continue;

      const exactDist = levenshteinDistance(lower, candLower);
      const foldedDist = levenshteinDistance(folded, stripDiacritics(candLower));
      // Accent-only error (e.g., "Eldória" -> "Eldoria") has foldedDist === 0, exactDist === 1 -> effective dist 1
      const effectiveDist = foldedDist === 0 ? exactDist : Math.min(exactDist, foldedDist + 0.5);
      const maxAllowed = trimCand.length >= 6 ? 2 : 1;

      if (effectiveDist > 0 && effectiveDist <= maxAllowed) {
        if (!best || effectiveDist < best.distance) {
          best = { entity: ent, suggestion: item.suggestAs, distance: effectiveDist };
        }
      }
    }
  }

  return best;
}

const ENTITY_CONNECTORS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'del']);

const SENTENCE_START_COMMON_CAPITALIZED = new Set([
  'o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'ele', 'ela', 'eles', 'elas',
  'eu', 'nós', 'você', 'vocês', 'isso', 'isto', 'esse', 'essa', 'este', 'esta',
  'aquele', 'aquela', 'então', 'mas', 'porém', 'contudo', 'todavia', 'quando',
  'enquanto', 'depois', 'antes', 'agora', 'hoje', 'ontem', 'amanhã', 'aqui', 'ali',
  'lá', 'sim', 'não', 'talvez', 'tudo', 'todos', 'todas', 'nada', 'ninguém',
  'alguém', 'cada', 'muito', 'muita', 'pouco', 'sempre', 'nunca', 'apenas',
  'sob', 'sobre', 'entre', 'com', 'sem', 'para', 'por', 'pela', 'pelo', 'era',
  'foi', 'seria', 'estava', 'havia', 'tinha', 'capítulo', 'prólogo', 'epílogo',
]);

function guessCategory(term: string, context: string): NamedEntityCategory {
  const lowerTerm = term.toLowerCase();
  const lowerCtx = context.toLowerCase();
  if (/^(reino|império|ducado|principado)\b/.test(lowerTerm)) return 'Reino';
  if (/^(cidade|vila|porto|aldeia|capital)\b/.test(lowerTerm)) return 'Cidade';
  if (/^(academia|ordem|guilda|conselho|igreja|irmandade|liga)\b/.test(lowerTerm)) return 'Organização';
  if (/^(espada|lâmina|cajado|anel|coroa|grimório|armadura|artefato|amuleto)\b/.test(lowerTerm)) return 'Objeto';
  if (/(feitiço|magia|encantamento|ritual|chama|aura|mana)/.test(lowerCtx)) return 'Magia';
  if (/(habilidade|técnica|golpe|arte|estilo|passiva)/.test(lowerCtx)) return 'Habilidade';
  if (/(lorde|rei|rainha|príncipe|princesa|mestre|capitão|disse|perguntou|respondeu|sorriu)/.test(lowerCtx)) {
    return 'Personagem';
  }
  return term.includes(' ') ? 'Organização' : 'Termo fictício';
}

/**
 * Context-aware candidate extractor designed to avoid sentence-initial false positives.
 */
export function detectCandidateNamedEntities(
  text: string,
  existingEntities: NamedEntity[],
  personalWords: string[] = [],
  spellChecker?: { correct: (w: string) => boolean } | null
): CandidateNamedEntity[] {
  const existingSet = new Set<string>();
  for (const e of existingEntities) {
    existingSet.add(e.term.toLowerCase());
    for (const v of e.variations || []) existingSet.add(v.toLowerCase());
  }
  const personalSet = new Set(personalWords.map((w) => w.toLowerCase()));

  const stats = new Map<
    string,
    { term: string; occurrences: number; midSentenceOccurrences: number; context: string }
  >();

  // Scan sentence by sentence so we know whether a capitalized phrase is sentence-initial
  const sentences = text.split(/(?<=[.!?\n])\s*/);
  for (const sent of sentences) {
    const trimmed = sent.trim();
    if (!trimmed) continue;

    // Strip leading dialogue dash/quotes when checking sentence start index
    const leadingPunctMatch = trimmed.match(/^[—\-–"«\s]+/);
    const effectiveStart = leadingPunctMatch ? leadingPunctMatch[0].length : 0;

    // Match capitalized tokens or compound capitalized phrases joined by connectors (de, da, dos...)
    const phraseRe =
      /\b\p{Lu}[\p{L}\-']+(?:\s+(?:de|da|do|das|dos|e)\s+\p{Lu}[\p{L}\-']+|\s+\p{Lu}[\p{L}\-']+)*/gu;
    let m: RegExpExecArray | null;
    while ((m = phraseRe.exec(trimmed)) !== null) {
      const candidate = m[0].trim();
      const lower = candidate.toLowerCase();
      if (candidate.length < 3) continue;
      if (existingSet.has(lower) || personalSet.has(lower)) continue;
      if (SENTENCE_START_COMMON_CAPITALIZED.has(lower)) continue;
      if (candidate === candidate.toUpperCase() && candidate.length <= 5) continue;

      const words = candidate.split(/\s+/).filter((w) => !ENTITY_CONNECTORS.has(w.toLowerCase()));
      if (words.length === 0) continue;

      const isAtSentenceStart = m.index <= effectiveStart + 1;

      // Protection against sentence-start false positives:
      // If a single capitalized word appears at the start of a sentence AND is a valid dictionary word,
      // wait for mid-sentence evidence or multi-word confirmation.
      const firstWord = words[0];
      const isKnownLowerWord = spellChecker ? spellChecker.correct(firstWord.toLowerCase()) : false;

      if (isAtSentenceStart && words.length === 1 && isKnownLowerWord) {
        continue;
      }

      const key = lower;
      const entry = stats.get(key) ?? {
        term: candidate,
        occurrences: 0,
        midSentenceOccurrences: 0,
        context: trimmed.slice(0, 120),
      };
      entry.occurrences++;
      if (!isAtSentenceStart) {
        entry.midSentenceOccurrences++;
      }
      stats.set(key, entry);
    }
  }

  const results: CandidateNamedEntity[] = [];
  for (const item of stats.values()) {
    const isCompound = item.term.includes(' ');
    const isUnknownToDict = spellChecker ? !spellChecker.correct(item.term.toLowerCase()) && !spellChecker.correct(item.term) : false;

    // Require either mid-sentence capitalization, compound title, or repeated non-dictionary token
    if (
      item.midSentenceOccurrences >= 1 ||
      (isCompound && item.occurrences >= 1) ||
      (isUnknownToDict && item.occurrences >= 2)
    ) {
      results.push({
        term: item.term,
        suggestedCategory: guessCategory(item.term, item.context),
        occurrences: item.occurrences,
        midSentenceOccurrences: item.midSentenceOccurrences,
        sampleContext: item.context,
      });
    }
  }

  return results
    .sort((a, b) => b.midSentenceOccurrences - a.midSentenceOccurrences || b.occurrences - a.occurrences)
    .slice(0, 40);
}

export function parseEntityImportList(
  raw: string
): Array<{ term: string; category: NamedEntityCategory; variations: string[] }> {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed.entities) ? parsed.entities : [];
      return arr
        .map((x: unknown) => {
          if (typeof x === 'string') {
            return { term: x.trim(), category: 'Termo fictício' as NamedEntityCategory, variations: [] };
          }
          const obj = x as Record<string, unknown>;
          const normalizedCatRaw = obj.category === 'Local' ? 'Localidade' : obj.category;
          const cat = NAMED_ENTITY_CATEGORIES.includes(normalizedCatRaw as NamedEntityCategory)
            ? (normalizedCatRaw as NamedEntityCategory)
            : 'Termo fictício';
          return {
            term: String(obj.term || obj.name || '').trim(),
            officialSpelling: obj.officialSpelling ? String(obj.officialSpelling).trim() : undefined,
            category: cat,
            variations: Array.isArray(obj.variations) ? obj.variations.map(String) : [],
          };
        })
        .filter((x: { term: string }) => x.term.length > 0);
    } catch {
      // fall through to line-by-line parsing
    }
  }

  const items: Array<{ term: string; officialSpelling?: string; category: NamedEntityCategory; variations: string[] }> = [];
  for (const line of trimmed.replace(/\r\n/g, '\n').split('\n')) {
    const cleanLine = line.trim();
    if (!cleanLine || cleanLine.startsWith('#')) continue;
    const parts = cleanLine.split('|').map((p) => p.trim());
    const term = parts[0];
    if (!term) continue;
    const rawCat = (parts[1] === 'Local' ? 'Localidade' : parts[1]) as NamedEntityCategory | undefined;
    const category = rawCat && NAMED_ENTITY_CATEGORIES.includes(rawCat) ? rawCat : 'Termo fictício';
    const variations = parts[2]
      ? parts[2]
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean)
      : [];
    items.push({ term, category, variations });
  }
  return items;
}
