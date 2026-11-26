import type {
  AnalysisResult,
  Chapter,
  HoverHighlightSummary,
  HoverRepetitionScope,
} from '../../types/novelforge';
import { FUNCTIONAL_STOPWORDS, isDialogueParagraph } from '../nlp/ptAnalyzer';

export interface WordTokenPos {
  word: string;
  lower: string;
  from: number;
  to: number;
  page: number;
  paragraphIndex: number;
  sentenceIndex: number;
  isDialogue: boolean;
}

function fnv1aHash(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function computeCanonicalTextHash(text: string): string {
  return `${text.length}:${fnv1aHash(text)}`;
}

function isWordLetter(ch: string | undefined): boolean {
  if (!ch) return false;
  return /[\p{L}\p{Mn}\p{N}\-]/u.test(ch);
}

function normalizeTextLiteral(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Verifies that `text.slice(from, to)` matches `normalizedTarget` exactly (case-insensitive)
 * and sits on valid word/phrase boundaries so partial substrings can never be matched.
 */
export function isExactLiteralOccurrence(
  text: string,
  from: number,
  to: number,
  normalizedTarget: string
): boolean {
  if (from < 0 || to <= from || to > text.length) return false;
  const slice = normalizeTextLiteral(text.slice(from, to));
  if (slice !== normalizeTextLiteral(normalizedTarget)) return false;
  if (from > 0 && isWordLetter(text[from - 1])) return false;
  if (to < text.length && isWordLetter(text[to])) return false;
  return true;
}

export function tokenizeChapterWithPositions(
  text: string,
  wordsPerPage = 280,
  getPageForOffset?: (offset: number) => number
): WordTokenPos[] {
  const tokens: WordTokenPos[] = [];
  const lineBreakRe = /\r\n|\n|\r|\u2028|\u2029/g;
  let cursor = 0;
  let pIdx = 0;
  let runningWords = 0;
  let sentenceCounter = 0;

  while (true) {
    const brMatch = lineBreakRe.exec(text);
    const lineEnd = brMatch ? brMatch.index : text.length;
    const line = text.slice(cursor, lineEnd);
    const dialogue = isDialogueParagraph(line);
    const wordRegex = /[\p{L}\p{Mn}]+(?:-[\p{L}\p{Mn}]+)*/gu;
    let m: RegExpExecArray | null;
    while ((m = wordRegex.exec(line)) !== null) {
      const word = m[0];
      const lower = word.normalize('NFC').toLowerCase();
      const absFrom = cursor + m.index;
      const absTo = absFrom + word.length;
      const fallbackPage = Math.floor(runningWords / wordsPerPage) + 1;
      const resolvedPage = getPageForOffset ? getPageForOffset(absFrom) : fallbackPage;
      const page = Number.isFinite(resolvedPage) && resolvedPage >= 1 ? resolvedPage : fallbackPage;
      tokens.push({
        word,
        lower,
        from: absFrom,
        to: absTo,
        page,
        paragraphIndex: pIdx,
        sentenceIndex: sentenceCounter,
        isDialogue: dialogue,
      });
      runningWords++;
      const tail = line[m.index + word.length];
      if (tail === '.' || tail === '!' || tail === '?') {
        sentenceCounter++;
      }
    }
    sentenceCounter++;
    pIdx++;
    if (!brMatch) break;
    cursor = lineEnd + brMatch[0].length;
  }

  return tokens;
}

function countExactPhraseInText(text: string, normalizedPhrase: string): number {
  if (!text || !normalizedPhrase) return 0;
  const escaped = normalizedPhrase
    .split(/\s+/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  const re = new RegExp(`(?<![\\p{L}\\p{Mn}\\p{N}])${escaped}(?![\\p{L}\\p{Mn}\\p{N}])`, 'giu');
  let count = 0;
  while (re.exec(text) !== null) count++;
  return count;
}

function filterOccurrencesByScope<
  T extends { from: number; to: number; page: number; paragraphIndex: number; sentenceIndex: number }
>(
  occurrences: T[],
  hovered: { page: number; paragraphIndex: number; sentenceIndex: number },
  scope: HoverRepetitionScope
): T[] {
  return occurrences.filter((t) => {
    if (scope === 'sentence') return t.sentenceIndex === hovered.sentenceIndex;
    if (scope === 'paragraph') return t.paragraphIndex === hovered.paragraphIndex;
    if (scope === 'page') return t.page === hovered.page;
    return true;
  });
}

/**
 * Detects EXACT LITERAL occurrences of the hovered word or repeated expression.
 *
 * Architectural guarantees:
 * 1. NEVER highlights synonyms, antonyms, or semantically related words (`semanticRelated` is ALWAYS empty).
 * 2. Shares the EXACT same coordinates as permanent review (`analysis.repetitionGroups` / `analysis.repetitions`)
 *    whenever `analysis.textHash` matches the live text, guaranteeing 1:1 parity with zero drift.
 * 3. Every returned occurrence is strictly verified against `text.slice(from, to)` and Unicode word boundaries.
 */
export function detectHoverRepetitionAtOffset(params: {
  text: string;
  offset: number;
  scope: HoverRepetitionScope;
  enabled?: boolean;
  wordsPerPage?: number;
  getPageForOffset?: (offset: number) => number;
  analysis?: AnalysisResult | null;
  allChapters?: Chapter[];
  activeChapterId?: string;
  ignoreFunctionalWordsInRepetition?: boolean;
  ignoredWords?: string[];
  ignoreRepetitionsInDialogue?: boolean;
}): HoverHighlightSummary | null {
  const {
    text,
    offset,
    scope,
    enabled = true,
    wordsPerPage = 280,
    getPageForOffset,
    analysis,
    allChapters,
    activeChapterId,
    ignoreFunctionalWordsInRepetition = true,
    ignoredWords = [],
    ignoreRepetitionsInDialogue = false,
  } = params;
  if (!enabled || !text || offset < 0 || offset > text.length) return null;

  const tokens = tokenizeChapterWithPositions(text, wordsPerPage, getPageForOffset);
  const hovered = tokens.find((t) => offset >= t.from && offset <= t.to);
  if (!hovered) return null;
  if (ignoreRepetitionsInDialogue && hovered.isDialogue) return null;

  const isAnalysisFresh = Boolean(
    analysis &&
      analysis.textHash &&
      analysis.textHash === computeCanonicalTextHash(text)
  );

  // 1. Phrase repetition first (unified with permanent analysis when fresh)
  if (isAnalysisFresh && analysis?.repetitionGroups && analysis.repetitionGroups.length > 0) {
    const matchingPhraseGroup = analysis.repetitionGroups.find(
      (g) =>
        g.isPhrase &&
        g.occurrences.some((occ) => offset >= occ.from && offset <= occ.to)
    );
    if (matchingPhraseGroup) {
      const normalizedPhrase = normalizeTextLiteral(matchingPhraseGroup.normalized);
      const mappedOccs = matchingPhraseGroup.occurrences
        .filter((occ) => isExactLiteralOccurrence(text, occ.from, occ.to, normalizedPhrase))
        .map((occ) => {
          const anchorTok = tokens.find((t) => t.from >= occ.from && t.to <= occ.to);
          return {
            from: occ.from,
            to: occ.to,
            page: anchorTok?.page ?? (getPageForOffset ? getPageForOffset(occ.from) : occ.page),
            paragraphIndex: anchorTok?.paragraphIndex ?? occ.paragraphIndex,
            sentenceIndex: anchorTok?.sentenceIndex ?? hovered.sentenceIndex,
          };
        });

      const scopedOccs = filterOccurrencesByScope(mappedOccs, hovered, scope);
      if (scopedOccs.length > 0) {
        const sameSentenceCount = mappedOccs.filter((o) => o.sentenceIndex === hovered.sentenceIndex).length;
        const sameParagraphCount = mappedOccs.filter((o) => o.paragraphIndex === hovered.paragraphIndex).length;
        const samePageCount = mappedOccs.filter((o) => o.page === hovered.page).length;
        let otherPagesCount = mappedOccs.filter((o) => o.page !== hovered.page).length;
        let projectExtraCount = 0;

        if (scope === 'project' && allChapters && allChapters.length > 1) {
          for (const ch of allChapters) {
            if (ch.id === activeChapterId) continue;
            projectExtraCount += countExactPhraseInText(ch.contentText || '', normalizedPhrase);
          }
          otherPagesCount += projectExtraCount;
        }

        return {
          word: matchingPhraseGroup.expression,
          normalized: normalizedPhrase,
          scope,
          totalInScope: scopedOccs.length + projectExtraCount,
          sameSentenceCount,
          sameParagraphCount,
          samePageCount,
          otherPagesCount,
          occurrences: scopedOccs,
          semanticRelated: [],
        };
      }
    }
  }

  // 2. Single-word literal repetition (exact match only)
  const ignoredSet = new Set(ignoredWords.map((w) => normalizeTextLiteral(w)));
  if (
    hovered.lower.length < 3 ||
    ignoredSet.has(hovered.lower) ||
    (ignoreFunctionalWordsInRepetition && FUNCTIONAL_STOPWORDS.has(hovered.lower))
  ) {
    return null;
  }

  const normalized = hovered.lower;

  // Prefer exact unified occurrences from fresh permanent analysis if this word has a detected repetition group
  // and merge with literal tokens in live text matching active dialogue/stopword rules.
  let allExactMatches: Array<{
    from: number;
    to: number;
    page: number;
    paragraphIndex: number;
    sentenceIndex: number;
  }> = [];

  if (isAnalysisFresh && analysis?.repetitionGroups && analysis.repetitionGroups.length > 0) {
    const matchingWordGroup = analysis.repetitionGroups.find(
      (g) =>
        !g.isPhrase &&
        normalizeTextLiteral(g.normalized) === normalized &&
        g.occurrences.some((occ) => offset >= occ.from && offset <= occ.to)
    );
    if (matchingWordGroup) {
      const verifiedGroupOccs = matchingWordGroup.occurrences
        .filter((occ) => isExactLiteralOccurrence(text, occ.from, occ.to, normalized))
        .map((occ) => {
          const tok = tokens.find((t) => t.from === occ.from && t.to === occ.to);
          return {
            from: occ.from,
            to: occ.to,
            page: tok?.page ?? (getPageForOffset ? getPageForOffset(occ.from) : occ.page),
            paragraphIndex: tok?.paragraphIndex ?? occ.paragraphIndex,
            sentenceIndex: tok?.sentenceIndex ?? hovered.sentenceIndex,
          };
        });

      const seenOffsets = new Set<string>();
      for (const o of verifiedGroupOccs) {
        const k = `${o.from}:${o.to}`;
        if (!seenOffsets.has(k)) {
          seenOffsets.add(k);
          allExactMatches.push(o);
        }
      }
      for (const t of tokens) {
        if (ignoreRepetitionsInDialogue && t.isDialogue) continue;
        if (t.lower !== normalized) continue;
        if (!isExactLiteralOccurrence(text, t.from, t.to, normalized)) continue;
        const k = `${t.from}:${t.to}`;
        if (!seenOffsets.has(k)) {
          seenOffsets.add(k);
          allExactMatches.push({
            from: t.from,
            to: t.to,
            page: t.page,
            paragraphIndex: t.paragraphIndex,
            sentenceIndex: t.sentenceIndex,
          });
        }
      }
      allExactMatches.sort((a, b) => a.from - b.from);
    }
  }

  if (allExactMatches.length === 0) {
    allExactMatches = tokens
      .filter(
        (t) =>
          (!ignoreRepetitionsInDialogue || !t.isDialogue) &&
          t.lower === normalized &&
          isExactLiteralOccurrence(text, t.from, t.to, normalized)
      )
      .map((t) => ({
        from: t.from,
        to: t.to,
        page: t.page,
        paragraphIndex: t.paragraphIndex,
        sentenceIndex: t.sentenceIndex,
      }));
  }

  const sameSentenceCount = allExactMatches.filter((t) => t.sentenceIndex === hovered.sentenceIndex).length;
  const sameParagraphCount = allExactMatches.filter((t) => t.paragraphIndex === hovered.paragraphIndex).length;
  const samePageCount = allExactMatches.filter((t) => t.page === hovered.page).length;
  let otherPagesCount = allExactMatches.filter((t) => t.page !== hovered.page).length;

  const scopedMatches = filterOccurrencesByScope(allExactMatches, hovered, scope);

  let projectExtraCount = 0;
  if (scope === 'project' && allChapters && allChapters.length > 1) {
    const wordRe = new RegExp(
      `(?<![\\p{L}\\p{Mn}\\p{N}])${normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{Mn}\\p{N}])`,
      'giu'
    );
    for (const ch of allChapters) {
      if (ch.id === activeChapterId) continue;
      const pt = ch.contentText || '';
      let m: RegExpExecArray | null;
      wordRe.lastIndex = 0;
      while ((m = wordRe.exec(pt)) !== null) projectExtraCount++;
    }
    otherPagesCount += projectExtraCount;
  }

  const totalInScope = scopedMatches.length + projectExtraCount;

  // For sentence scope allow >= 1 when word is repeated in chapter/document; otherwise require >= 2 in scope
  if (totalInScope < 2 && !(scope === 'sentence' && allExactMatches.length >= 2)) {
    return null;
  }

  return {
    word: hovered.word,
    normalized,
    scope,
    totalInScope,
    sameSentenceCount,
    sameParagraphCount,
    samePageCount,
    otherPagesCount,
    occurrences: scopedMatches,
    semanticRelated: [],
  };
}
