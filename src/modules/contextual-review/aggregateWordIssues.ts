import type {
  AnalysisResult,
  NamedEntity,
  WordReviewIssue,
  WordReviewSummary,
} from '../../types/novelforge';
import { findCompoundEntitySpans, suggestEntityTypo } from '../named-entities/namedEntities';
import { classifyPortugueseWord } from '../nlp/ptAnalyzer';
import { lookupSynonyms } from '../synonyms/synonymsPt';

export interface IssueAnchor {
  id: string;
  from: number;
  to: number;
  kind: WordReviewIssue['kind'];
  label: string;
}

export function extractWordBoundsAtOffset(
  text: string,
  offset: number
): { word: string; from: number; to: number; sentenceContext: string } {
  const safeOffset = Math.max(0, Math.min(text.length, offset));
  let from = safeOffset;
  let to = safeOffset;

  while (from > 0 && /[\p{L}\-']/u.test(text[from - 1] || '')) from--;
  while (to < text.length && /[\p{L}\-']/u.test(text[to] || '')) to++;

  const word = text.slice(from, to).trim();

  let sStart = from;
  let sEnd = to;
  while (sStart > 0 && !/[.!?\n]/.test(text[sStart - 1])) sStart--;
  while (sEnd < text.length && !/[.!?\n]/.test(text[sEnd])) sEnd++;

  return {
    word,
    from,
    to,
    sentenceContext: text.slice(sStart, sEnd).trim(),
  };
}

export function analyzeWordAtOffset(params: {
  text: string;
  offset: number;
  analysis: AnalysisResult | null;
  namedEntities: NamedEntity[];
  wordsPerPage?: number;
  selectedText?: string;
  selectionFrom?: number;
  selectionTo?: number;
}): WordReviewSummary | null {
  const { text, offset, analysis, namedEntities } = params;
  const wordsPerPage = params.wordsPerPage ?? 280;

  const trimmedSelection = (params.selectedText || '').trim();
  const bounds = extractWordBoundsAtOffset(text, offset);
  const overlappingGrammarWhenEmpty =
    !trimmedSelection && !bounds.word
      ? analysis?.grammarIssues.find((gr) => offset >= gr.from && offset <= gr.to) ?? null
      : null;

  const word =
    trimmedSelection && trimmedSelection.length <= 80
      ? trimmedSelection
      : bounds.word || overlappingGrammarWhenEmpty?.excerpt || '';
  const from =
    trimmedSelection && params.selectionFrom !== undefined && params.selectionTo !== undefined && params.selectionTo > params.selectionFrom
      ? params.selectionFrom
      : bounds.word
      ? bounds.from
      : overlappingGrammarWhenEmpty
      ? overlappingGrammarWhenEmpty.from
      : bounds.from;
  const to =
    trimmedSelection && params.selectionFrom !== undefined && params.selectionTo !== undefined && params.selectionTo > params.selectionFrom
      ? params.selectionTo
      : bounds.word
      ? bounds.to
      : overlappingGrammarWhenEmpty
      ? overlappingGrammarWhenEmpty.to
      : bounds.to;
  const sentenceContext = bounds.sentenceContext;
  if (!word) return null;

  const beforeText = text.slice(0, from);
  const wordsBefore = beforeText.trim() ? beforeText.trim().split(/\s+/).length : 0;
  const page = Math.floor(wordsBefore / wordsPerPage) + 1;
  const paragraphIndex = beforeText.split('\n').length - 1;

  const approvedEntities = namedEntities.filter((ne) => ne.approved);
  const compoundMatches = approvedEntities.length > 0 ? findCompoundEntitySpans(text, approvedEntities, 0) : [];
  const compoundMatch =
    compoundMatches.find((m) => offset >= m.from && offset <= m.to && m.matchedText.includes(' ')) ?? null;

  const entityMatch =
    compoundMatches.find((m) => offset >= m.from && offset <= m.to)?.entity ??
    approvedEntities.find((ne) => {
      const check = (candidate: string | undefined) => {
        if (!candidate) return false;
        return ne.caseSensitive
          ? candidate.trim() === word
          : candidate.trim().toLowerCase() === word.toLowerCase();
      };
      return check(ne.term) || check(ne.officialSpelling) || (ne.variations || []).some((v) => check(v));
    }) ??
    null;

  const issues: WordReviewIssue[] = [];
  const overlaps = (aFrom: number, aTo: number) => aFrom <= to && aTo >= from;

  if (analysis) {
    for (const sp of analysis.spellIssues) {
      if (overlaps(sp.from, sp.to)) {
        // Never display a stale spell error if this span is now covered by an approved named entity
        const coveredByApprovedEntity =
          compoundMatches.some((cm) => sp.from >= cm.from && sp.to <= cm.to) ||
          approvedEntities.some((ne) => {
            const matches = (c: string | undefined) =>
              Boolean(c) &&
              (ne.caseSensitive ? c!.trim() === sp.word : c!.trim().toLowerCase() === sp.word.toLowerCase());
            return matches(ne.term) || matches(ne.officialSpelling) || (ne.variations || []).some((v) => matches(v));
          });
        if (coveredByApprovedEntity) continue;

        const typo = suggestEntityTypo(sp.word, approvedEntities);
        const mergedSuggestions = typo
          ? Array.from(new Set([typo.suggestion, ...sp.suggestions]))
          : sp.suggestions;
        issues.push({
          id: sp.id,
          kind: typo ? 'entity_typo' : 'spell',
          title: typo
            ? `Possível erro de grafia em nome próprio ("${typo.suggestion}")`
            : `Ortografia: "${sp.word}" não encontrada no dicionário`,
          description: typo
            ? `"${sp.word}" se parece com o termo cadastrado "${typo.entity.officialSpelling || typo.entity.term}" (${typo.entity.category}).`
            : 'Verifique a grafia ou cadastre como nome próprio / palavra pessoal.',
          severity: 'error',
          from: sp.from,
          to: sp.to,
          expectedText: sp.word,
          ruleKey: `spell:${sp.word.toLowerCase()}`,
          ignoreAllWord: sp.word,
          suggestions: mergedSuggestions.slice(0, 6).map((s) => ({
            label: s,
            replacement: s,
          })),
          extraMeta: typo ? { entityMatch: typo.entity } : undefined,
        });
      }
    }

    for (const gr of analysis.grammarIssues) {
      if (overlaps(gr.from, gr.to)) {
        issues.push({
          id: gr.id,
          kind: 'grammar',
          title: gr.category,
          description: gr.explanation,
          severity: 'error',
          from: gr.from,
          to: gr.to,
          expectedText: gr.excerpt,
          ruleKey: `${gr.ruleId}:${gr.excerpt.toLowerCase()}`,
          ignoreCategoryKey: gr.ruleId,
          suggestions: [{ label: gr.suggestion, replacement: gr.suggestion }],
          extraMeta: { grammarExplanation: gr.explanation },
        });
      }
    }

    for (const rep of analysis.repetitions) {
      if (overlaps(rep.from, rep.to)) {
        const repNorm = rep.word.toLowerCase();
        const allRelated = analysis.repetitions
          .filter((r) => r.word.toLowerCase() === repNorm)
          .map((r) => ({ from: r.from, to: r.to, page: r.page, paragraphIndex: r.paragraphIndex }));

        const scopeLabel =
          rep.scope === 'paragraph'
            ? 'no parágrafo'
            : rep.scope === 'nearbyParagraphs'
            ? 'em parágrafos próximos'
            : rep.scope === 'chapter'
            ? 'no capítulo'
            : rep.scope === 'proximity' || rep.scope === 'wordWindow'
            ? 'próxima'
            : 'na página';

        issues.push({
          id: rep.id,
          kind: 'repetition',
          title: rep.isPhrase
            ? `Expressão repetida ${scopeLabel}: "${rep.word}" (${rep.countInScope}x)`
            : `Repetição ${scopeLabel} (${rep.countInScope}x)`,
          description: rep.isPhrase
            ? `A expressão "${rep.word}" (${rep.ngramSize ?? 2} palavras) se repete ${allRelated.length} vezes neste trecho.`
            : `A palavra "${rep.word}" aparece ${allRelated.length} vezes em trechos analisados.`,
          severity: rep.severity === 'excessive' ? 'error' : 'warning',
          from: rep.from,
          to: rep.to,
          expectedText: rep.word,
          ruleKey: `rep-occ:${repNorm}:${rep.from}`,
          ignoreCategoryKey: rep.isPhrase ? `rep-group:${repNorm}` : `rep:${repNorm}`,
          suggestions: rep.alternatives.slice(0, 6).map((alt) => ({
            label: alt,
            replacement: alt,
          })),
          extraMeta: { occurrences: allRelated },
        });
      }
    }

    for (const adv of analysis.adverbs) {
      if (overlaps(adv.from, adv.to) && !adv.isEssentialNarrative) {
        const isRedundant = adv.reason.toLowerCase().includes('redundante');
        issues.push({
          id: adv.id,
          kind: 'adverb',
          title: isRedundant
            ? 'Advérbio redundante com o verbo'
            : 'Advérbio potencialmente desnecessário',
          description: adv.reason,
          severity: 'warning',
          from: adv.from,
          to: adv.to,
          expectedText: adv.word,
          ruleKey: `adverb:${adv.word.toLowerCase()}:${paragraphIndex}`,
          ignoreCategoryKey: `adverb-word:${adv.word.toLowerCase()}`,
          suggestions: adv.alternatives.slice(0, 5).map((alt) => ({
            label: alt,
            replacement: alt,
          })),
          extraMeta: { removalPreview: adv.suggestedRemoval },
        });
      }
    }

    for (const vc of analysis.vices) {
      if (overlaps(vc.from, vc.to)) {
        issues.push({
          id: vc.id,
          kind: 'vice',
          title: `${vc.category}: "${vc.term}"`,
          description: vc.suggestion || 'Termo marcado na lista de vícios e expressões a evitar.',
          severity: vc.severity === 'high' ? 'error' : 'warning',
          from: vc.from,
          to: vc.to,
          expectedText: vc.term,
          ruleKey: `vice-occ:${vc.habitId}:${vc.from}`,
          ignoreCategoryKey: `vice-word:${vc.term.toLowerCase()}`,
          suggestions: [],
          extraMeta: { habitCategory: vc.category },
        });
      }
    }
  }

  const syn = lookupSynonyms(word, sentenceContext);
  const grammarClass = syn?.grammarClass ?? classifyPortugueseWord(word.toLowerCase());

  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const occMatches = text.match(new RegExp(`(?<!\\p{L})${escaped}(?!\\p{L})`, 'giu'));
  const occurrenceCountInDoc = occMatches ? occMatches.length : 1;

  return {
    word,
    from,
    to,
    page,
    paragraphIndex,
    sentenceContext,
    grammarClass,
    definition: syn?.definition ?? 'Verbete não listado no léxico resumido; consulte variações ou dicionário pessoal.',
    synonymsContextual: syn?.contextual ?? [],
    synonymsNarrative: syn?.narrative ?? [],
    synonymsFormal: syn?.formal ?? [],
    antonyms: syn?.antonyms ?? [],
    entityMatch,
    compoundEntityMatch: compoundMatch
      ? {
          entity: compoundMatch.entity,
          matchedText: compoundMatch.matchedText,
          from: compoundMatch.from,
          to: compoundMatch.to,
        }
      : null,
    issues,
    occurrenceCountInDoc,
  };
}

export function collectAllIssueAnchors(analysis: AnalysisResult | null): IssueAnchor[] {
  if (!analysis) return [];
  const anchors: IssueAnchor[] = [];
  for (const sp of analysis.spellIssues) {
    anchors.push({ id: sp.id, from: sp.from, to: sp.to, kind: 'spell', label: sp.word });
  }
  for (const gr of analysis.grammarIssues) {
    anchors.push({ id: gr.id, from: gr.from, to: gr.to, kind: 'grammar', label: gr.excerpt });
  }
  for (const rep of analysis.repetitions) {
    anchors.push({ id: rep.id, from: rep.from, to: rep.to, kind: 'repetition', label: rep.word });
  }
  for (const adv of analysis.adverbs) {
    if (!adv.isEssentialNarrative) {
      anchors.push({ id: adv.id, from: adv.from, to: adv.to, kind: 'adverb', label: adv.word });
    }
  }
  for (const vc of analysis.vices) {
    anchors.push({ id: vc.id, from: vc.from, to: vc.to, kind: 'vice', label: vc.term });
  }
  return anchors.sort((a, b) => a.from - b.from);
}
