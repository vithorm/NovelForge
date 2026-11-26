import { lookupSynonyms } from '../synonyms/synonymsPt.js';
import { findCompoundEntitySpans, suggestEntityTypo } from '../named-entities/namedEntities.js';
const DANGLING_EDGE_WORDS = new Set([
    'a', 'à', 'às', 'ao', 'aos', 'o', 'os', 'as', 'de', 'da', 'do', 'das', 'dos',
    'em', 'no', 'na', 'nos', 'nas', 'num', 'numa', 'e', 'ou', 'que', 'com', 'por',
    'para', 'um', 'uma', 'uns', 'umas', 'pelo', 'pela', 'pelos', 'pelas', 'dos',
]);
const LEADING_ONLY_DISALLOWED = new Set([
    'e', 'ou', 'mas', 'que', 'de', 'da', 'do', 'das', 'dos', 'o', 'a', 'os', 'as',
]);
const MEANINGFUL_AUX_WORDS = new Set([
    'haviam', 'havia', 'houve', 'tinha', 'tinham', 'conseguia', 'conseguiu', 'podia',
    'estava', 'estavam', 'parecia', 'pareciam', 'nada', 'ninguém', 'tudo', 'sempre',
    'nunca', 'momento', 'instante', 'olhou', 'olhava', 'começou', 'começaram', 'voltou',
]);
const PHRASE_REWRITE_SUGGESTIONS = {
    'já haviam': ['tinham antes', 'haviam previamente', 'já tinham', 'há tempos haviam'],
    'já havia': ['tinha antes', 'já tinha', 'havia previamente'],
    'já tinham': ['possuíam antes', 'já haviam', 'tinham previamente'],
    'já tinha': ['possuía antes', 'já havia', 'tinha previamente'],
    'por um momento': ['por um instante', 'brevemente', 'durante segundos', 'por um segundo'],
    'por um instante': ['por um momento', 'brevemente', 'por uma fração de segundo'],
    'não conseguia entender': ['não compreendia', 'ficou sem entender', 'desconhecia o motivo', 'não alcançava o sentido'],
    'não conseguia': ['era incapaz de', 'não lograva', 'falhava em', 'não podia'],
    'olhou para ele': ['fitou-o', 'encarou-o', 'voltou o olhar para ele', 'observou-o'],
    'olhou para ela': ['fitou-a', 'encarou-a', 'voltou o olhar para ela', 'observou-a'],
    'olhou para': ['fitou', 'encarou', 'voltou o olhar para', 'mirava'],
    'começou a caminhar': ['pôs-se a andar', 'seguiu adiante', 'partiu a pé', 'avançou'],
    'começou a': ['passou a', 'pôs-se a', 'iniciou a'],
    'não havia nada': ['nada restava', 'estava vazio', 'não existia nada', 'tudo estava deserto'],
    'não havia': ['inexistia', 'faltava', 'não restava'],
    'de repente': ['subitamente', 'de súbito', 'num sobressalto', 'inesperadamente'],
    'mais uma vez': ['novamente', 'outra vez', 'de novo', 'tornado a'],
    'ao mesmo tempo': ['simultaneamente', 'no mesmo instante', 'a um só tempo'],
    'pela primeira vez': ['de modo inédito', 'como nunca antes', 'inicialmente'],
    'sem dizer nada': ['em silêncio', 'calado', 'sem pronunciar palavra'],
    'em silêncio': ['calado', 'sem ruído', 'silenciosamente', 'sem uma palavra'],
    'balançou a cabeça': ['meneou a cabeça', 'sacudiu a cabeça', 'negou com um gesto'],
    'respirou fundo': ['tomou fôlego', 'inspirou devagar', 'encheu os pulmões'],
    'fechou os olhos': ['cerrou as pálpebras', 'baixou as pálpebras'],
    'abriu os olhos': ['ergueu as pálpebras', 'despertou o olhar'],
    'deu um passo': ['avançou um passo', 'moveu-se adiante'],
    'no entanto': ['contudo', 'todavia', 'porém'],
    'apesar disso': ['ainda assim', 'não obstante', 'mesmo assim'],
};
function generatePhraseRewrites(expression, normalized) {
    const direct = PHRASE_REWRITE_SUGGESTIONS[normalized];
    if (direct && direct.length > 0)
        return direct;
    // Check partial prefix/suffix matches in curated dictionary
    for (const [key, alts] of Object.entries(PHRASE_REWRITE_SUGGESTIONS)) {
        if (normalized.startsWith(`${key} `) && alts.length > 0) {
            const rest = expression.slice(key.length).trim();
            return alts.slice(0, 3).map((a) => `${a} ${rest}`.trim());
        }
    }
    // Fallback: substitute primary content word with contextual synonyms
    const words = expression.split(/\s+/);
    for (let i = words.length - 1; i >= 0; i--) {
        const w = words[i];
        const low = w.toLowerCase();
        if (!FUNCTIONAL_STOPWORDS.has(low) && low.length >= 4) {
            const syn = lookupSynonyms(low);
            const candidates = [...(syn?.contextual ?? []), ...(syn?.narrative ?? [])].filter((s) => s.toLowerCase() !== low);
            if (candidates.length > 0) {
                return candidates.slice(0, 3).map((cand) => {
                    const copy = [...words];
                    copy[i] = w[0] === w[0].toUpperCase() ? cand.charAt(0).toUpperCase() + cand.slice(1) : cand;
                    return copy.join(' ');
                });
            }
        }
    }
    return [];
}
const LEADING_CLAUSE_CONNECTORS = new Set([
    'e', 'ou', 'que', 'o', 'a', 'os', 'as', 'onde', 'quando', 'enquanto',
    'porque', 'mas', 'porém', 'pois', 'como', 'então', 'entretanto', 'contudo',
]);
function isMeaningfulNgram(wordsLower) {
    const n = wordsLower.length;
    if (n < 2)
        return false;
    const first = wordsLower[0];
    const last = wordsLower[n - 1];
    const joined = wordsLower.join(' ');
    // Disallow dangling articles/prepositions at end (e.g., "caminhou para", "olhou o")
    if (DANGLING_EDGE_WORDS.has(last))
        return false;
    // Disallow meaningless leading connectors for short n-grams unless it's a curated idiomatic phrase
    if (n === 2 && LEADING_ONLY_DISALLOWED.has(first))
        return false;
    if (n >= 3 && n <= 5 && LEADING_CLAUSE_CONNECTORS.has(first) && !PHRASE_REWRITE_SUGGESTIONS[joined]) {
        return false;
    }
    let meaningfulCount = 0;
    for (const w of wordsLower) {
        if (MEANINGFUL_AUX_WORDS.has(w) || (!FUNCTIONAL_STOPWORDS.has(w) && w.length >= 3)) {
            meaningfulCount++;
        }
    }
    if (meaningfulCount === 0)
        return false;
    // Require at least 1 strong word for 2-3 grams, and at least 2 meaningful words (or curated match) for 4+ grams
    if (n >= 4 && meaningfulCount < 2 && !PHRASE_REWRITE_SUGGESTIONS[joined]) {
        return false;
    }
    return true;
}
export const FUNCTIONAL_STOPWORDS = new Set([
    'a', 'à', 'às', 'ao', 'aos', 'ante', 'após', 'até', 'aí', 'ali', 'aqui', 'ainda', 'algo',
    'alguém', 'aquele', 'aquela', 'aqueles', 'aquelas', 'aquilo', 'as', 'com', 'como', 'comigo',
    'consigo', 'contigo', 'contra', 'contudo', 'cuja', 'cujas', 'cujo', 'cujos', 'da', 'daquilo',
    'das', 'de', 'dela', 'delas', 'dele', 'deles', 'desde', 'disso', 'disto', 'do', 'dos', 'e',
    'é', 'ela', 'elas', 'ele', 'eles', 'em', 'embora', 'enquanto', 'então', 'entre', 'entretanto',
    'era', 'essa', 'essas', 'esse', 'esses', 'esta', 'está', 'estão', 'estas', 'este', 'estes',
    'eu', 'foi', 'foram', 'há', 'isso', 'isto', 'já', 'lá', 'lhe', 'lhes', 'lo', 'la', 'los',
    'las', 'mais', 'mas', 'me', 'menos', 'mesmo', 'meu', 'meus', 'mim', 'minha', 'minhas', 'na',
    'nada', 'naquilo', 'nas', 'não', 'nem', 'ninguém', 'nisso', 'nisto', 'no', 'nos', 'nós',
    'nossa', 'nossas', 'nosso', 'nossos', 'num', 'numa', 'o', 'onde', 'os', 'ou', 'outra',
    'outras', 'outro', 'outros', 'para', 'pela', 'pelas', 'pelo', 'pelos', 'pois', 'por',
    'porque', 'porém', 'pra', 'pro', 'quais', 'qual', 'qualquer', 'quando', 'que', 'quem', 'são',
    'se', 'sem', 'ser', 'seu', 'seus', 'si', 'sim', 'só', 'sob', 'sobre', 'sua', 'suas', 'também',
    'te', 'tem', 'têm', 'ter', 'teu', 'teus', 'ti', 'toda', 'todas', 'todavia', 'todo', 'todos',
    'tu', 'tua', 'tuas', 'tudo', 'um', 'uma', 'umas', 'uns', 'você', 'vocês', 'vós', 'vossa',
    'vossas', 'vosso', 'vossos', 'cada',
]);
const CONJUNCTIONS = new Set([
    'mas', 'porém', 'entretanto', 'contudo', 'todavia', 'e', 'porque', 'pois', 'embora', 'conquanto',
    'portanto', 'logo', 'assim', 'ou', 'nem', 'quando', 'enquanto', 'se', 'caso', 'ainda',
]);
const PERCEPTION_VERBS = new Set([
    'olhou', 'olhar', 'olhava', 'viu', 'ver', 'via', 'percebeu', 'perceber', 'sentiu', 'sentir', 'sentia',
    'notou', 'notar', 'ouviu', 'ouvir', 'ouvia', 'escutou', 'observou', 'fitou', 'reparou',
]);
const GENERIC_VERBS = new Set([
    'fazer', 'fez', 'fazia', 'faz', 'ter', 'teve', 'tinha', 'tem', 'ser', 'foi', 'era', 'é', 'são',
    'estar', 'esteve', 'estava', 'está', 'ir', 'ia', 'vai', 'ficar', 'ficou', 'ficava', 'fica',
]);
const COMMON_VERBS_EXTRA = new Set([
    'disse', 'dizer', 'falou', 'falar', 'perguntou', 'respondeu', 'gritou', 'sussurrou', 'murmurou',
    'sorriu', 'chorou', 'suspirou', 'correu', 'andou', 'entrou', 'saiu', 'pegou', 'abriu', 'fechou',
    'pensou', 'achou', 'sabia', 'soube', 'queria', 'quis', 'pôde', 'podia', 'conseguiu', 'tentou',
    'voltou', 'virou', 'levantou', 'sentou', 'caiu', 'parou', 'começou', 'passou', 'deixou', 'trouxe',
]);
const COMMON_ADJECTIVES = new Set([
    'grande', 'pequeno', 'pequena', 'bonito', 'bonita', 'feio', 'feia', 'rápido', 'rápida', 'lento',
    'lenta', 'forte', 'fraco', 'fraca', 'escuro', 'escura', 'claro', 'clara', 'frio', 'fria', 'quente',
    'alto', 'alta', 'baixo', 'baixa', 'cansado', 'cansada', 'feliz', 'triste', 'novo', 'nova', 'velho',
    'velha', 'bom', 'boa', 'mau', 'má', 'sombrio', 'sombria', 'silencioso', 'silenciosa', 'estranho',
    'estranha', 'imenso', 'imensa', 'enorme', 'profundo', 'profunda', 'longo', 'longa', 'curto', 'curta',
]);
const INTENSIFIERS = new Set([
    'muito', 'extremamente', 'realmente', 'simplesmente', 'basicamente', 'completamente', 'totalmente',
    'absolutamente', 'profundamente', 'intensamente', 'demais', 'bastante',
]);
const REDUNDANT_ADVERB_PAIRS = {
    rapidamente: ['correu', 'correr', 'disparou', 'saltou', 'fugiu', 'avançou'],
    lentamente: ['arrastou', 'rastejou', 'deslizou', 'esgueirou'],
    baixinho: ['sussurrou', 'murmurou', 'segredou', 'ciciou'],
    alto: ['gritou', 'berrou', 'rugiu', 'bradou'],
    intensamente: ['brilhou', 'arde', 'ardeu', 'queimou'],
    cuidadosamente: ['examinou', 'inspecionou'],
};
function fnv1a(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
}
export function classifyPortugueseWord(wordLower) {
    if (FUNCTIONAL_STOPWORDS.has(wordLower)) {
        return CONJUNCTIONS.has(wordLower) ? 'Conjunção' : 'Funcional';
    }
    if (CONJUNCTIONS.has(wordLower))
        return 'Conjunção';
    if ((wordLower.endsWith('mente') && wordLower.length > 6) || INTENSIFIERS.has(wordLower)) {
        return 'Advérbio';
    }
    if (COMMON_VERBS_EXTRA.has(wordLower) ||
        PERCEPTION_VERBS.has(wordLower) ||
        GENERIC_VERBS.has(wordLower) ||
        /(?:ando|endo|indo|ava|avam|aram|eram|iram|ou|eu|iu|aria|eria|iria)$/i.test(wordLower)) {
        return 'Verbo';
    }
    if (COMMON_ADJECTIVES.has(wordLower) ||
        /(?:oso|osa|osos|osas|ável|ível|íssimo|íssima)$/i.test(wordLower)) {
        return 'Adjetivo';
    }
    return 'Substantivo';
}
/**
 * Recognizes Portuguese literary dialogue paragraphs initiated by a travessão (— / – / ― / -- / "- ").
 */
export function isDialogueParagraph(paraText) {
    const trimmed = (paraText || '').trimStart();
    if (!trimmed)
        return false;
    return /^(?:[—–―]|--\s*|-\s+)/.test(trimmed);
}
const CLITIC_TRIGGER_WORDS = new Set([
    'ele', 'ela', 'eles', 'elas', 'eu', 'tu', 'nós', 'vós', 'você', 'vocês',
    'que', 'quem', 'qual', 'onde', 'quando', 'como', 'enquanto', 'embora',
    'porque', 'pois', 'se', 'caso', 'não', 'nunca', 'jamais', 'nada', 'ninguém',
    'nenhum', 'nenhuma', 'nem', 'já', 'ainda', 'sempre', 'agora', 'antes', 'depois',
    'logo', 'talvez', 'apenas', 'somente', 'só', 'também', 'até', 'mesmo',
    'muito', 'pouco', 'bem', 'mal', 'aqui', 'ali', 'lá', 'tudo', 'todos', 'todas',
    'algo', 'alguém', 'outro', 'outra', 'outros', 'outras', 'mas', 'porém',
    'contudo', 'todavia', 'entretanto', 'e', 'ou',
]);
const NON_NOUN_WORDS_AFTER_CLITIC = new Set([
    'controla', 'observa', 'olha', 'ouve', 'via', 'sabe', 'deixa', 'leva', 'guia',
    'protege', 'segue', 'espera', 'chama', 'encontra', 'lembra', 'esquece', 'percebe',
    'sente', 'conhece', 'entende', 'compreende', 'aceita', 'recusa', 'busca', 'procura',
    'usa', 'toma', 'pega', 'toca', 'mata', 'salva', 'cura', 'ajuda', 'ataca', 'defende',
    'encara', 'fita', 'escuta', 'ignora', 'evita', 'teme', 'ama', 'odeia', 'deseja',
    'prefere', 'escolhe', 'decide', 'resolve', 'cria', 'fecha', 'abre', 'solta', 'prende',
    'segura', 'empurra', 'puxa', 'ergue', 'baixa', 'move', 'vira', 'gira', 'corta',
    'quebra', 'junta', 'separa', 'mistura', 'cobre', 'esconde', 'revela', 'mostra',
    'aponta', 'explica', 'conta', 'pergunta', 'responde', 'trata', 'cuida', 'carrega',
    'envia', 'manda', 'entrega', 'recebe', 'devolve', 'paga', 'gasta', 'perde', 'ganha',
    'vence', 'derrota', 'domina', 'comanda', 'governa', 'lidera', 'dirige', 'acompanha',
    'alcança', 'atinge', 'acerta', 'erra', 'tenta', 'consegue', 'impede', 'bloqueia',
    'interrompe', 'retoma', 'continua', 'termina', 'acaba', 'inicia', 'começa',
    'completa', 'transforma', 'muda', 'altera', 'troca', 'substitui', 'copia', 'imita',
    'persegue', 'caça', 'captura', 'liberta', 'livra', 'pune', 'castiga', 'recompensa',
    'elogia', 'critica', 'julga', 'condena', 'perdoa', 'culpa', 'acusa', 'apoia',
    'sustenta', 'suporta', 'aguenta', 'tolera', 'sofre', 'prova', 'testa', 'avalia',
    'calcula', 'planeja', 'prepara', 'organiza', 'arruma', 'ordena', 'coloca', 'bota',
    'tira', 'retira', 'afasta', 'aproxima', 'liga', 'conecta', 'desliga', 'amarra',
    'dobra', 'estende', 'aperta', 'esmaga', 'fere', 'machuca', 'golpeia', 'perfura',
    'rasga', 'morde', 'beija', 'abraça', 'acalma', 'assusta', 'ameaça', 'provoca',
    'irrita', 'surpreende', 'engana', 'ilude', 'confunde', 'convence', 'obriga', 'força',
    'ensina', 'treina', 'informa', 'avisa', 'alerta', 'menciona', 'cita', 'descreve',
    'narra', 'relata', 'declara', 'afirma', 'nega', 'confirma', 'garante', 'promete',
    'jura', 'pede', 'exige', 'permite', 'autoriza', 'proíbe', 'rejeita', 'descarta',
    'abandona', 'larga', 'respeita', 'admira', 'adora', 'escreve', 'anota', 'registra',
    'grava', 'desenha', 'pinta', 'canta', 'dança', 'assiste', 'visita', 'ocupa', 'invade',
    'conquista', 'explora', 'atravessa', 'cruza', 'percorre', 'rodeia', 'cerca', 'desvia',
    'lia', 'ria', 'saía', 'caía', 'traía', 'trazia', 'sabia', 'podia', 'queria', 'tinha',
    'havia', 'fazia', 'dizia', 'punha', 'vinha', 'mantinha', 'detinha', 'retinha',
    'obtinha', 'continha', 'ouvia', 'sentia', 'seguia', 'dormia', 'servia', 'feria',
    'cobria', 'abria', 'subia', 'descia', 'corria', 'batia', 'comia', 'bebia', 'vivia',
    'morria', 'sofria', 'partia', 'pedia', 'impedia', 'dividia', 'decidia', 'invadia',
    'explodia', 'sacudia', 'iludia', 'possuía', 'destruía', 'construía', 'substituía',
    'distribuía', 'atribuía', 'diminuía', 'evoluía', 'fluía', 'perseguia', 'conseguia',
    'distinguia', 'erguia', 'fugia', 'surgia', 'fingia', 'atingia', 'restringia', 'exigia',
    'dirigia', 'corrigia', 'protegia', 'elegia', 'regia', 'atraía', 'distraía', 'extraía',
]);
function isLikelyPortugueseVerbOrNonNoun(word) {
    const low = word.toLowerCase();
    if (NON_NOUN_WORDS_AFTER_CLITIC.has(low))
        return true;
    if (classifyPortugueseWord(low) !== 'Substantivo')
        return true;
    if (/(?:ava|asse|esse|isse|aria|eria|iria|ará|erá|irá|ando|endo|indo|izava|ficava|eava|uía|aía|oía)$/i.test(low)) {
        return true;
    }
    return false;
}
export class IncrementalManuscriptAnalyzer {
    blockCache = new Map();
    clearCache() {
        this.blockCache.clear();
    }
    analyze(params) {
        const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const wordsPerPage = params.wordsPerPage ?? 280;
        const pageRanges = params.pageRanges && params.pageRanges.length > 0 ? params.pageRanges : null;
        const resolvePageForOffset = (offset, fallbackPage) => {
            if (!pageRanges)
                return fallbackPage;
            let lo = 0;
            let hi = pageRanges.length - 1;
            while (lo <= hi) {
                const mid = (lo + hi) >> 1;
                const r = pageRanges[mid];
                if (offset < r.from) {
                    hi = mid - 1;
                }
                else if (offset > r.to) {
                    lo = mid + 1;
                }
                else {
                    return r.page >= 1 ? r.page : fallbackPage;
                }
            }
            const nearest = pageRanges[Math.max(0, Math.min(pageRanges.length - 1, lo))];
            return nearest && nearest.page >= 1 ? nearest.page : fallbackPage;
        };
        const text = params.text || '';
        const namedEntities = (params.namedEntities ?? []).filter((e) => e.approved);
        const normalizedPersonal = params.personalWords
            .map((w) => w.trim().toLowerCase())
            .filter(Boolean);
        const personalSet = new Set(normalizedPersonal);
        const personalPhrases = normalizedPersonal.filter((w) => /\s/.test(w));
        const ignoredSet = new Set(params.settings.ignoredWords.map((w) => w.trim().toLowerCase()).filter(Boolean));
        const ignoredRuleSet = new Set(params.ignoredRuleKeys);
        for (const ne of namedEntities) {
            if (!ne.caseSensitive) {
                if (!ne.term.trim().includes(' ')) {
                    personalSet.add(ne.term.trim().toLowerCase());
                }
                if (ne.officialSpelling && !ne.officialSpelling.trim().includes(' ')) {
                    personalSet.add(ne.officialSpelling.trim().toLowerCase());
                }
                for (const v of ne.variations || []) {
                    if (!v.trim().includes(' ')) {
                        personalSet.add(v.trim().toLowerCase());
                    }
                }
            }
        }
        const personalPhraseEntities = personalPhrases.map((phrase, idx) => ({
            id: `personal-phrase-${idx}`,
            projectId: '',
            term: phrase,
            officialSpelling: phrase,
            category: 'Outro',
            variations: [],
            notes: '',
            approved: true,
            caseSensitive: false,
            createdAt: '',
        }));
        const entitiesWithPersonalPhrases = personalPhraseEntities.length > 0 ? [...namedEntities, ...personalPhraseEntities] : namedEntities;
        const paragraphs = [];
        const lineBreakRe = /\r\n|\n|\r|\u2028|\u2029/g;
        let cursor = 0;
        let runningWords = 0;
        let paraIdx = 0;
        while (true) {
            const brMatch = lineBreakRe.exec(text);
            const lineEnd = brMatch ? brMatch.index : text.length;
            const line = text.slice(cursor, lineEnd);
            const wc = line.trim() ? line.trim().split(/\s+/).length : 0;
            const fallbackStartPage = Math.floor(runningWords / wordsPerPage) + 1;
            const startPage = resolvePageForOffset(cursor, fallbackStartPage);
            paragraphs.push({
                index: paraIdx++,
                text: line,
                startOffset: cursor,
                endOffset: lineEnd,
                hash: fnv1a(line),
                wordCount: wc,
                startPage,
            });
            runningWords += wc;
            if (!brMatch)
                break;
            cursor = lineEnd + brMatch[0].length;
        }
        const spellIssues = [];
        const grammarIssues = [];
        const adverbs = [];
        const vices = [];
        const literaryRecommendations = [];
        const freqMap = new Map();
        const viceCountMap = new Map();
        const pageWordCounts = new Map();
        const pageRepetitionCounts = new Map();
        const allContentTokens = [];
        const allOrderedTokens = [];
        let globalWordIndex = 0;
        let globalSentenceCounter = 0;
        let totalSentences = 0;
        let totalNonEmptyParagraphs = 0;
        let totalCharsNoSpaces = 0;
        const activeHabits = params.habits.filter((h) => h.enabled);
        const habitsSig = fnv1a(activeHabits
            .map((h) => `${h.id}:${h.term}:${h.category}:${h.severity}:${h.isRegex ? '1' : '0'}`)
            .join('|'));
        const entitiesSig = fnv1a(namedEntities
            .map((e) => `${e.term}:${e.officialSpelling || ''}:${e.caseSensitive ? '1' : '0'}:${(e.variations || []).join(',')}`)
            .sort()
            .join('|'));
        const personalSig = fnv1a([...personalSet, ...ignoredSet].sort().join('|') + ':' + entitiesSig);
        for (const para of paragraphs) {
            if (!para.text.trim())
                continue;
            totalNonEmptyParagraphs++;
            totalCharsNoSpaces += para.text.replace(/\s+/g, '').length;
            const cacheKey = `${para.hash}:${habitsSig}:${personalSig}:${params.spellChecker ? '1' : '0'}`;
            let cached = this.blockCache.get(cacheKey);
            if (!cached) {
                cached = this.analyzeParagraph(para.text, activeHabits, personalSet, ignoredSet, entitiesWithPersonalPhrases, params.spellChecker);
                if (this.blockCache.size > 15000) {
                    this.blockCache.clear();
                }
                this.blockCache.set(cacheKey, cached);
            }
            const paraPage = para.startPage;
            if (!pageRanges || cached.tokens.length === 0) {
                pageWordCounts.set(paraPage, (pageWordCounts.get(paraPage) ?? 0) + para.wordCount);
            }
            if (params.settings.analysisToggles.spellcheck) {
                for (const sp of cached.spellIssues) {
                    const ruleKey = `spell:${sp.word.toLowerCase()}`;
                    if (ignoredRuleSet.has(ruleKey))
                        continue;
                    const absFrom = para.startOffset + sp.relFrom;
                    spellIssues.push({
                        id: `sp-${para.index}-${sp.relFrom}`,
                        word: sp.word,
                        from: absFrom,
                        to: para.startOffset + sp.relTo,
                        page: resolvePageForOffset(absFrom, paraPage),
                        paragraphIndex: para.index,
                        suggestions: sp.suggestions,
                        context: sp.context,
                    });
                }
            }
            if (params.settings.analysisToggles.grammar) {
                for (const gr of cached.grammarIssues) {
                    const ruleKey = `${gr.ruleId}:${gr.excerpt.toLowerCase()}`;
                    if (ignoredRuleSet.has(ruleKey) || ignoredRuleSet.has(gr.ruleId))
                        continue;
                    const absFrom = para.startOffset + gr.relFrom;
                    grammarIssues.push({
                        id: `gr-${para.index}-${gr.relFrom}-${gr.ruleId}`,
                        ruleId: gr.ruleId,
                        category: gr.category,
                        excerpt: gr.excerpt,
                        explanation: gr.explanation,
                        suggestion: gr.suggestion,
                        from: absFrom,
                        to: para.startOffset + gr.relTo,
                        page: resolvePageForOffset(absFrom, paraPage),
                    });
                }
            }
            const isDialoguePara = isDialogueParagraph(para.text);
            if (params.settings.analysisToggles.adverbs && !(params.settings.ignoreAdverbsInDialogue && isDialoguePara)) {
                for (const adv of cached.adverbs) {
                    const ruleKey = `adverb:${adv.word.toLowerCase()}:${para.index}`;
                    if (ignoredRuleSet.has(ruleKey) || ignoredRuleSet.has(`adverb-word:${adv.word.toLowerCase()}`))
                        continue;
                    const absFrom = para.startOffset + adv.relFrom;
                    adverbs.push({
                        id: `adv-${para.index}-${adv.relFrom}`,
                        word: adv.word,
                        sentence: adv.sentence,
                        context: adv.context,
                        reason: adv.reason,
                        isEssentialNarrative: adv.isEssentialNarrative,
                        suggestedRemoval: adv.suggestedRemoval,
                        alternatives: adv.alternatives,
                        from: absFrom,
                        to: para.startOffset + adv.relTo,
                        page: resolvePageForOffset(absFrom, paraPage),
                    });
                }
            }
            if (params.settings.analysisToggles.vices) {
                for (const v of cached.vices) {
                    const absFrom = para.startOffset + v.relFrom;
                    const ruleKey = `vice:${v.habitId}:${para.index}:${v.relFrom}`;
                    const occKey = `vice-occ:${v.habitId}:${absFrom}`;
                    const wordKey = `vice-word:${v.term.toLowerCase()}`;
                    if (ignoredRuleSet.has(ruleKey) || ignoredRuleSet.has(occKey) || ignoredRuleSet.has(wordKey))
                        continue;
                    vices.push({
                        id: `vc-${para.index}-${v.relFrom}-${v.habitId}`,
                        habitId: v.habitId,
                        term: v.term,
                        category: v.category,
                        severity: v.severity,
                        suggestion: v.suggestion,
                        context: v.context,
                        from: absFrom,
                        to: para.startOffset + v.relTo,
                        page: resolvePageForOffset(absFrom, paraPage),
                    });
                    const vc = viceCountMap.get(v.term.toLowerCase());
                    if (vc)
                        vc.count++;
                    else
                        viceCountMap.set(v.term.toLowerCase(), { term: v.term, count: 1, category: v.category });
                }
            }
            totalSentences += cached.sentenceStats.count;
            if (params.settings.analysisToggles.styleRecommendations) {
                for (const ls of cached.sentenceStats.longSentences) {
                    literaryRecommendations.push({
                        id: `rec-long-${para.index}-${ls.relFrom}`,
                        category: 'Ritmo',
                        title: `Frase muito longa (${ls.words} palavras)`,
                        observation: `Na pág. ${paraPage}, uma frase de ${ls.words} palavras pode perder fôlego rítmico.`,
                        suggestion: 'Considere dividir em duas frases para criar respiro ou aumentar o impacto da ação.',
                        from: para.startOffset + ls.relFrom,
                        to: para.startOffset + ls.relTo,
                    });
                }
                if (cached.sentenceStats.openingStreakWord && cached.sentenceStats.openingStreakCount >= 3) {
                    literaryRecommendations.push({
                        id: `rec-open-${para.index}`,
                        category: 'Estilo',
                        title: `Parágrafo com aberturas repetidas ("${cached.sentenceStats.openingStreakWord}")`,
                        observation: `${cached.sentenceStats.openingStreakCount} frases seguidas iniciam com "${cached.sentenceStats.openingStreakWord}".`,
                        suggestion: 'Varie a estrutura sintática de abertura (sujeito, ação ou elemento sensorial).',
                        from: para.startOffset,
                        to: Math.min(para.endOffset, para.startOffset + 60),
                    });
                }
            }
            for (const tok of cached.tokens) {
                const absFrom = para.startOffset + tok.relFrom;
                const absTo = para.startOffset + tok.relTo;
                const tokPage = resolvePageForOffset(absFrom, paraPage);
                if (pageRanges) {
                    pageWordCounts.set(tokPage, (pageWordCounts.get(tokPage) ?? 0) + 1);
                }
                const existingFreq = freqMap.get(tok.lower);
                if (existingFreq) {
                    existingFreq.count++;
                    if (existingFreq.pages[existingFreq.pages.length - 1] !== tokPage) {
                        existingFreq.pages.push(tokPage);
                    }
                }
                else {
                    freqMap.set(tok.lower, {
                        word: tok.lower,
                        count: 1,
                        category: tok.category,
                        pages: [tokPage],
                        firstOffset: absFrom,
                    });
                }
                const wordIdx = globalWordIndex++;
                const skipRepetitionForDialogue = Boolean(params.settings.ignoreRepetitionsInDialogue && isDialoguePara);
                if (!skipRepetitionForDialogue) {
                    allOrderedTokens.push({
                        lower: tok.lower,
                        word: tok.word,
                        from: absFrom,
                        to: absTo,
                        page: tokPage,
                        paraIdx: para.index,
                        sentIdx: globalSentenceCounter,
                        wordIdx,
                    });
                    const isFunc = FUNCTIONAL_STOPWORDS.has(tok.lower);
                    if (!params.settings.ignoreFunctionalWordsInRepetition || !isFunc) {
                        if (tok.lower.length >= 3 && !ignoredSet.has(tok.lower)) {
                            allContentTokens.push({
                                lower: tok.lower,
                                word: tok.word,
                                from: absFrom,
                                to: absTo,
                                page: tokPage,
                                paraIdx: para.index,
                                sentIdx: globalSentenceCounter,
                                wordIdx,
                            });
                        }
                    }
                }
                const tailChar = para.text[tok.relTo];
                if (tailChar === '.' || tailChar === '!' || tailChar === '?') {
                    globalSentenceCounter++;
                }
            }
            globalSentenceCounter++;
        }
        const repetitions = [];
        const repetitionGroups = [];
        if (params.settings.analysisToggles.repetitions) {
            const thr = params.settings.repetitionThresholds;
            const activeScope = params.settings.repetitionScope ?? 'page';
            const maxWindowWords = Math.max(25, thr.proximityWindowWords || 120);
            // Helper to test if two occurrences belong to the same repetition cluster under activeScope
            const isWithinScope = (prev, curr) => {
                if (activeScope === 'paragraph')
                    return prev.paraIdx === curr.paraIdx;
                if (activeScope === 'nearbyParagraphs') {
                    return Math.abs(curr.paraIdx - prev.paraIdx) <= 2 || curr.wordIdx - prev.wordIdx <= maxWindowWords;
                }
                if (activeScope === 'page')
                    return prev.page === curr.page;
                if (activeScope === 'wordWindow')
                    return curr.wordIdx - prev.wordIdx <= maxWindowWords;
                return true; // 'chapter'
            };
            const makeSnippet = (from, to) => {
                const s = Math.max(0, from - 32);
                const e = Math.min(text.length, to + 32);
                const raw = text.slice(s, e).replace(/\s+/g, ' ').trim();
                return `${s > 0 ? '…' : ''}${raw}${e < text.length ? '…' : ''}`;
            };
            // Track accepted longer spans for maximal-span subsumption (avoid flagging "haviam" when "já haviam" is flagged)
            // Bucket by paraIdx for O(1) lookup on large 150k+ word manuscripts
            const coveredSpansByPara = new Map();
            const isSpanCovered = (paraIdx, from, to) => {
                const list = coveredSpansByPara.get(paraIdx);
                if (!list)
                    return false;
                for (let i = 0; i < list.length; i++) {
                    if (from >= list[i].from && to <= list[i].to)
                        return true;
                }
                return false;
            };
            const addCoveredSpan = (paraIdx, from, to) => {
                const list = coveredSpansByPara.get(paraIdx);
                if (list)
                    list.push({ from, to });
                else
                    coveredSpansByPara.set(paraIdx, [{ from, to }]);
            };
            if (allOrderedTokens.length >= 12) {
                const seedTrigrams = new Map();
                for (let i = 0; i <= allOrderedTokens.length - 3; i++) {
                    const t0 = allOrderedTokens[i];
                    const t2 = allOrderedTokens[i + 2];
                    if (t0.paraIdx !== t2.paraIdx || t0.sentIdx !== t2.sentIdx)
                        continue;
                    const key = `${t0.lower} ${allOrderedTokens[i + 1].lower} ${t2.lower}`;
                    const arr = seedTrigrams.get(key);
                    if (arr)
                        arr.push(i);
                    else
                        seedTrigrams.set(key, [i]);
                }
                const longPhraseMap = new Map();
                const MAX_LONG_PHRASE_WORDS = 24;
                for (const positions of seedTrigrams.values()) {
                    if (positions.length < 2)
                        continue;
                    const maxForwardLookahead = activeScope === 'chapter' ? 28 : 48;
                    for (let a = 0; a < positions.length; a++) {
                        const idxA = positions[a];
                        const tokA = allOrderedTokens[idxA];
                        const limitB = Math.min(positions.length, a + 1 + maxForwardLookahead);
                        for (let b = a + 1; b < limitB; b++) {
                            const idxB = positions[b];
                            const tokB = allOrderedTokens[idxB];
                            if (!isWithinScope(tokA, tokB)) {
                                if (activeScope === 'paragraph' ||
                                    activeScope === 'nearbyParagraphs' ||
                                    activeScope === 'wordWindow' ||
                                    activeScope === 'page') {
                                    break;
                                }
                                continue;
                            }
                            if (idxB < idxA + 6)
                                continue;
                            // Only anchor maximal starts (previous token must NOT also match in same sentence)
                            if (idxA > 0 &&
                                idxB > 0 &&
                                allOrderedTokens[idxA - 1].paraIdx === tokA.paraIdx &&
                                allOrderedTokens[idxA - 1].sentIdx === tokA.sentIdx &&
                                allOrderedTokens[idxB - 1].paraIdx === tokB.paraIdx &&
                                allOrderedTokens[idxB - 1].sentIdx === tokB.sentIdx &&
                                allOrderedTokens[idxA - 1].lower === allOrderedTokens[idxB - 1].lower) {
                                continue;
                            }
                            let len = 3;
                            while (len < MAX_LONG_PHRASE_WORDS &&
                                idxA + len < idxB &&
                                idxB + len < allOrderedTokens.length) {
                                const nextA = allOrderedTokens[idxA + len];
                                const nextB = allOrderedTokens[idxB + len];
                                if (nextA.paraIdx !== tokA.paraIdx ||
                                    nextA.sentIdx !== tokA.sentIdx ||
                                    nextB.paraIdx !== tokB.paraIdx ||
                                    nextB.sentIdx !== tokB.sentIdx ||
                                    nextA.lower !== nextB.lower) {
                                    break;
                                }
                                len++;
                            }
                            if (len < 6)
                                continue;
                            // Trim trailing dangling edge words if any
                            while (len >= 6 && DANGLING_EDGE_WORDS.has(allOrderedTokens[idxA + len - 1].lower)) {
                                len--;
                            }
                            if (len < 6)
                                continue;
                            const spanA = text.slice(allOrderedTokens[idxA].from, allOrderedTokens[idxA + len - 1].to);
                            const spanB = text.slice(allOrderedTokens[idxB].from, allOrderedTokens[idxB + len - 1].to);
                            if (/[.!?\n\r]/.test(spanA) || /[.!?\n\r]/.test(spanB))
                                continue;
                            const wordsLower = [];
                            for (let k = 0; k < len; k++)
                                wordsLower.push(allOrderedTokens[idxA + k].lower);
                            if (!isMeaningfulNgram(wordsLower))
                                continue;
                            const normKey = wordsLower.join(' ');
                            if (ignoredRuleSet.has(`rep-group:${normKey}`) || ignoredRuleSet.has(`rep:${normKey}`)) {
                                continue;
                            }
                            let entry = longPhraseMap.get(normKey);
                            if (!entry) {
                                entry = { len, hits: new Map() };
                                longPhraseMap.set(normKey, entry);
                            }
                            entry.hits.set(allOrderedTokens[idxA].from, {
                                expression: spanA,
                                from: allOrderedTokens[idxA].from,
                                to: allOrderedTokens[idxA + len - 1].to,
                                page: tokA.page,
                                paraIdx: tokA.paraIdx,
                                wordIdx: tokA.wordIdx,
                            });
                            entry.hits.set(allOrderedTokens[idxB].from, {
                                expression: spanB,
                                from: allOrderedTokens[idxB].from,
                                to: allOrderedTokens[idxB + len - 1].to,
                                page: tokB.page,
                                paraIdx: tokB.paraIdx,
                                wordIdx: tokB.wordIdx,
                            });
                        }
                    }
                }
                const sortedLongPhrases = Array.from(longPhraseMap.entries()).sort((x, y) => y[1].len - x[1].len);
                for (const [normKey, { len, hits }] of sortedLongPhrases) {
                    const orderedHits = Array.from(hits.values()).sort((a, b) => a.from - b.from);
                    const validHits = [];
                    let lastTo = -1;
                    for (const h of orderedHits) {
                        if (h.from < lastTo)
                            continue;
                        if (isSpanCovered(h.paraIdx, h.from, h.to))
                            continue;
                        if (ignoredRuleSet.has(`rep-occ:${normKey}:${h.from}`))
                            continue;
                        validHits.push(h);
                        lastTo = h.to;
                    }
                    if (validHits.length < 2)
                        continue;
                    const inScopeMask = new Array(validHits.length).fill(false);
                    let minWordDistance = Number.MAX_SAFE_INTEGER;
                    for (let i = 1; i < validHits.length; i++) {
                        const prev = validHits[i - 1];
                        const curr = validHits[i];
                        if (isWithinScope(prev, curr)) {
                            inScopeMask[i - 1] = true;
                            inScopeMask[i] = true;
                            const dist = Math.max(0, curr.wordIdx - prev.wordIdx - len);
                            if (dist < minWordDistance)
                                minWordDistance = dist;
                        }
                    }
                    const scopedHits = validHits.filter((_, idx) => inScopeMask[idx]);
                    if (scopedHits.length < 2)
                        continue;
                    const groupId = `rep-grp-${len}-${fnv1a(normKey)}`;
                    const displayExpr = scopedHits[0].expression;
                    const suggestions = generatePhraseRewrites(displayExpr, normKey);
                    const severity = scopedHits.length >= 3 || minWordDistance <= 35 ? 'excessive' : 'high';
                    const pagesSet = new Set();
                    const parasSet = new Set();
                    const groupOccs = [];
                    for (let idx = 0; idx < scopedHits.length; idx++) {
                        const h = scopedHits[idx];
                        addCoveredSpan(h.paraIdx, h.from, h.to);
                        pagesSet.add(h.page);
                        parasSet.add(h.paraIdx);
                        pageRepetitionCounts.set(h.page, (pageRepetitionCounts.get(h.page) ?? 0) + 1);
                        const wordDistanceFromPrev = idx > 0 ? Math.max(0, h.wordIdx - scopedHits[idx - 1].wordIdx - len) : null;
                        const context = makeSnippet(h.from, h.to);
                        groupOccs.push({
                            id: `${groupId}-${h.from}`,
                            from: h.from,
                            to: h.to,
                            page: h.page,
                            paragraphIndex: h.paraIdx,
                            context,
                            wordDistanceFromPrev,
                            ruleKey: `rep-occ:${normKey}:${h.from}`,
                        });
                        repetitions.push({
                            id: `rep-phr-${len}-${h.from}`,
                            word: h.expression,
                            from: h.from,
                            to: h.to,
                            page: h.page,
                            paragraphIndex: h.paraIdx,
                            countInScope: scopedHits.length,
                            scope: activeScope,
                            severity,
                            alternatives: suggestions.slice(0, 5),
                            isPhrase: true,
                            ngramSize: len,
                            groupId,
                            context,
                            wordDistanceFromPrev: wordDistanceFromPrev ?? undefined,
                        });
                    }
                    repetitionGroups.push({
                        id: groupId,
                        expression: displayExpr,
                        normalized: normKey,
                        ngramSize: len,
                        isPhrase: true,
                        count: scopedHits.length,
                        pages: Array.from(pagesSet).sort((a, b) => a - b),
                        paragraphs: Array.from(parasSet).sort((a, b) => a - b),
                        minWordDistance: minWordDistance === Number.MAX_SAFE_INTEGER ? 0 : minWordDistance,
                        scope: activeScope,
                        severity,
                        ruleKey: `rep-group:${normKey}`,
                        suggestions: suggestions.slice(0, 5),
                        occurrences: groupOccs,
                    });
                }
            }
            // 1b. Short & Medium Multi-Word N-Gram Repeated Expressions (n = 5 down to 2, longest-first maximal subsumption)
            for (let n = 5; n >= 2; n--) {
                if (allOrderedTokens.length < n * 2)
                    continue;
                const ngramIndex = new Map();
                for (let i = 0; i <= allOrderedTokens.length - n; i++) {
                    const firstTok = allOrderedTokens[i];
                    const lastTok = allOrderedTokens[i + n - 1];
                    // Must stay in same paragraph & same sentence
                    if (firstTok.paraIdx !== lastTok.paraIdx || firstTok.sentIdx !== lastTok.sentIdx) {
                        continue;
                    }
                    // Ensure no strong punctuation boundary inside span
                    const rawSpan = text.slice(firstTok.from, lastTok.to);
                    if (/[.!?;:\n\r()[\]"“”«»—–]/.test(rawSpan))
                        continue;
                    const wordsLower = [];
                    for (let k = 0; k < n; k++) {
                        wordsLower.push(allOrderedTokens[i + k].lower);
                    }
                    if (!isMeaningfulNgram(wordsLower))
                        continue;
                    const normKey = wordsLower.join(' ');
                    if (ignoredRuleSet.has(`rep-group:${normKey}`) ||
                        ignoredRuleSet.has(`rep:${normKey}`)) {
                        continue;
                    }
                    const list = ngramIndex.get(normKey);
                    const hit = {
                        expression: rawSpan,
                        from: firstTok.from,
                        to: lastTok.to,
                        page: firstTok.page,
                        paraIdx: firstTok.paraIdx,
                        wordIdx: firstTok.wordIdx,
                    };
                    if (list)
                        list.push(hit);
                    else
                        ngramIndex.set(normKey, [hit]);
                }
                for (const [normKey, rawHits] of ngramIndex.entries()) {
                    if (rawHits.length < 2)
                        continue;
                    // Filter out hits already covered by a longer repeated phrase OR individually ignored OR overlapping self
                    const validHits = [];
                    let lastAcceptedTo = -1;
                    for (const h of rawHits) {
                        if (h.from < lastAcceptedTo)
                            continue;
                        if (isSpanCovered(h.paraIdx, h.from, h.to))
                            continue;
                        if (ignoredRuleSet.has(`rep-occ:${normKey}:${h.from}`))
                            continue;
                        validHits.push(h);
                        lastAcceptedTo = h.to;
                    }
                    if (validHits.length < 2)
                        continue;
                    // Keep occurrences that participate in at least one scope-valid pair
                    const inScopeMask = new Array(validHits.length).fill(false);
                    let minWordDistance = Number.MAX_SAFE_INTEGER;
                    for (let i = 1; i < validHits.length; i++) {
                        const prev = validHits[i - 1];
                        const curr = validHits[i];
                        if (isWithinScope(prev, curr)) {
                            inScopeMask[i - 1] = true;
                            inScopeMask[i] = true;
                            const dist = Math.max(0, curr.wordIdx - prev.wordIdx - n);
                            if (dist < minWordDistance)
                                minWordDistance = dist;
                        }
                    }
                    const scopedHits = validHits.filter((_, idx) => inScopeMask[idx]);
                    if (scopedHits.length < 2)
                        continue;
                    const groupId = `rep-grp-${n}-${fnv1a(normKey)}`;
                    const displayExpr = scopedHits[0].expression;
                    const suggestions = generatePhraseRewrites(displayExpr, normKey);
                    const severity = scopedHits.length >= 4 || minWordDistance <= 15
                        ? 'excessive'
                        : scopedHits.length >= 3 || minWordDistance <= 40
                            ? 'high'
                            : 'moderate';
                    const pagesSet = new Set();
                    const parasSet = new Set();
                    const groupOccs = [];
                    for (let idx = 0; idx < scopedHits.length; idx++) {
                        const h = scopedHits[idx];
                        addCoveredSpan(h.paraIdx, h.from, h.to);
                        pagesSet.add(h.page);
                        parasSet.add(h.paraIdx);
                        pageRepetitionCounts.set(h.page, (pageRepetitionCounts.get(h.page) ?? 0) + 1);
                        const wordDistanceFromPrev = idx > 0 ? Math.max(0, h.wordIdx - scopedHits[idx - 1].wordIdx - n) : null;
                        const context = makeSnippet(h.from, h.to);
                        groupOccs.push({
                            id: `${groupId}-${h.from}`,
                            from: h.from,
                            to: h.to,
                            page: h.page,
                            paragraphIndex: h.paraIdx,
                            context,
                            wordDistanceFromPrev,
                            ruleKey: `rep-occ:${normKey}:${h.from}`,
                        });
                        repetitions.push({
                            id: `rep-phr-${n}-${h.from}`,
                            word: h.expression,
                            from: h.from,
                            to: h.to,
                            page: h.page,
                            paragraphIndex: h.paraIdx,
                            countInScope: scopedHits.length,
                            scope: activeScope,
                            severity,
                            alternatives: suggestions.slice(0, 5),
                            isPhrase: true,
                            ngramSize: n,
                            groupId,
                            context,
                            wordDistanceFromPrev: wordDistanceFromPrev ?? undefined,
                        });
                    }
                    repetitionGroups.push({
                        id: groupId,
                        expression: displayExpr,
                        normalized: normKey,
                        ngramSize: n,
                        isPhrase: true,
                        count: scopedHits.length,
                        pages: Array.from(pagesSet).sort((a, b) => a - b),
                        paragraphs: Array.from(parasSet).sort((a, b) => a - b),
                        minWordDistance: minWordDistance === Number.MAX_SAFE_INTEGER ? 0 : minWordDistance,
                        scope: activeScope,
                        severity,
                        ruleKey: `rep-group:${normKey}`,
                        suggestions: suggestions.slice(0, 5),
                        occurrences: groupOccs,
                    });
                }
            }
            // 2. Single-Word Repetitions with Contextual Relevance Scoring
            // Evaluates proximity (sentence/paragraph/word distance), page locality, and lexical weight
            // so noticeable repetitions (e.g., "varinha" in consecutive sentences) highlight immediately
            // while weak/distant noise is filtered out cleanly.
            const synCache = new Map();
            const allWordOccurrencesMap = new Map();
            const uncoveredWordCountMap = new Map();
            for (const tok of allContentTokens) {
                if (ignoredRuleSet.has(`rep:${tok.lower}`) ||
                    ignoredRuleSet.has(`rep-group:${tok.lower}`) ||
                    ignoredRuleSet.has(`rep-occ:${tok.lower}:${tok.from}`)) {
                    continue;
                }
                const list = allWordOccurrencesMap.get(tok.lower);
                if (list)
                    list.push(tok);
                else
                    allWordOccurrencesMap.set(tok.lower, [tok]);
                if (!isSpanCovered(tok.paraIdx, tok.from, tok.to)) {
                    uncoveredWordCountMap.set(tok.lower, (uncoveredWordCountMap.get(tok.lower) ?? 0) + 1);
                }
            }
            const LIGHT_NARRATIVE_VERBS = new Set([
                'fazer', 'fez', 'fazia', 'faz', 'tinha', 'tinham', 'teve', 'tiveram',
                'estava', 'estavam', 'esteve', 'ficou', 'ficava', 'fica', 'disse', 'falou',
                'havia', 'podia', 'pôde', 'sabia', 'queria', 'parecia',
            ]);
            const getLexicalWeight = (wordLower) => {
                if (FUNCTIONAL_STOPWORDS.has(wordLower))
                    return 0.35;
                if (LIGHT_NARRATIVE_VERBS.has(wordLower))
                    return 0.78;
                if (wordLower.length === 3)
                    return 0.94;
                return 1.0;
            };
            const computePairRelevanceScore = (prev, curr, lexicalWeight) => {
                const wordDist = Math.max(0, curr.wordIdx - prev.wordIdx - 1);
                const sentDelta = Math.abs(curr.sentIdx - prev.sentIdx);
                const paraDelta = Math.abs(curr.paraIdx - prev.paraIdx);
                const pageDelta = Math.abs(curr.page - prev.page);
                if (pageDelta >= 2)
                    return 0;
                let proximityScore = 0;
                if (sentDelta === 0 && wordDist <= 35) {
                    proximityScore = 96;
                }
                else if (sentDelta === 1 && wordDist <= 42) {
                    proximityScore = 88;
                }
                else if (paraDelta === 0 && wordDist <= 70) {
                    proximityScore = 78;
                }
                else if (paraDelta <= 1 && pageDelta <= 1 && wordDist <= 45) {
                    proximityScore = 70;
                }
                else if (pageDelta === 0 && wordDist <= 140) {
                    proximityScore = 62;
                }
                else if (pageDelta === 0 && wordDist <= 240) {
                    proximityScore = 54;
                }
                return Math.round(proximityScore * lexicalWeight);
            };
            const seenRepSpanKeys = new Set(repetitions.map((r) => `${r.from}:${r.to}`));
            for (const [wordLower, occs] of allWordOccurrencesMap.entries()) {
                if ((uncoveredWordCountMap.get(wordLower) ?? 0) === 0)
                    continue;
                if (occs.length < 2)
                    continue;
                const lexicalWeight = getLexicalWeight(wordLower);
                let qualified = [];
                let effectiveScope = activeScope;
                if (activeScope === 'paragraph') {
                    const byPara = new Map();
                    for (const o of occs) {
                        const l = byPara.get(o.paraIdx);
                        if (l)
                            l.push(o);
                        else
                            byPara.set(o.paraIdx, [o]);
                    }
                    for (const l of byPara.values()) {
                        if (l.length >= Math.max(2, thr.paragraph))
                            qualified.push(...l);
                    }
                }
                else if (activeScope === 'page') {
                    const mask = new Array(occs.length).fill(false);
                    // A. High-relevance local pairs (same sentence, consecutive sentences, same paragraph, or immediate adjacent-page echo)
                    for (let i = 1; i < occs.length; i++) {
                        const score = computePairRelevanceScore(occs[i - 1], occs[i], lexicalWeight);
                        const minScore = lexicalWeight >= 0.9 ? 50 : 60;
                        if (score >= minScore) {
                            mask[i - 1] = true;
                            mask[i] = true;
                        }
                    }
                    // B. Same-page density threshold (respects user-configured thr.page while avoiding weak distant noise)
                    const byPage = new Map();
                    occs.forEach((o, idx) => {
                        const l = byPage.get(o.page);
                        if (l)
                            l.push(idx);
                        else
                            byPage.set(o.page, [idx]);
                    });
                    const minPageCount = Math.max(2, thr.page);
                    for (const idxs of byPage.values()) {
                        if (idxs.length >= Math.max(3, minPageCount)) {
                            for (const idx of idxs)
                                mask[idx] = true;
                        }
                        else if (idxs.length >= minPageCount && lexicalWeight >= 0.9) {
                            const firstOcc = occs[idxs[0]];
                            const lastOcc = occs[idxs[idxs.length - 1]];
                            if (lastOcc.wordIdx - firstOcc.wordIdx <= 280) {
                                for (const idx of idxs)
                                    mask[idx] = true;
                            }
                        }
                    }
                    qualified = occs.filter((_, idx) => mask[idx]);
                }
                else if (activeScope === 'chapter') {
                    if (occs.length >= Math.max(3, thr.page)) {
                        qualified = occs;
                    }
                    else {
                        // Even in chapter mode, immediately close pairs (same or consecutive sentence) remain relevant
                        const mask = new Array(occs.length).fill(false);
                        for (let i = 1; i < occs.length; i++) {
                            if (computePairRelevanceScore(occs[i - 1], occs[i], lexicalWeight) >= 70) {
                                mask[i - 1] = true;
                                mask[i] = true;
                            }
                        }
                        qualified = occs.filter((_, idx) => mask[idx]);
                    }
                }
                else {
                    // nearbyParagraphs or wordWindow: pair/cluster relevance + page threshold fallback
                    const mask = new Array(occs.length).fill(false);
                    const proxDist = activeScope === 'wordWindow' ? maxWindowWords : Math.min(45, maxWindowWords);
                    for (let i = 1; i < occs.length; i++) {
                        const prev = occs[i - 1];
                        const curr = occs[i];
                        const score = computePairRelevanceScore(prev, curr, lexicalWeight);
                        if (score >= 65 ||
                            curr.wordIdx - prev.wordIdx <= proxDist ||
                            (activeScope === 'nearbyParagraphs' && Math.abs(curr.paraIdx - prev.paraIdx) <= 1 && curr.wordIdx - prev.wordIdx <= 70)) {
                            mask[i - 1] = true;
                            mask[i] = true;
                        }
                    }
                    const byPage = new Map();
                    occs.forEach((o, idx) => {
                        const l = byPage.get(o.page);
                        if (l)
                            l.push(idx);
                        else
                            byPage.set(o.page, [idx]);
                    });
                    for (const idxs of byPage.values()) {
                        if (idxs.length >= Math.max(3, thr.page)) {
                            for (const idx of idxs)
                                mask[idx] = true;
                        }
                    }
                    qualified = occs.filter((_, idx) => mask[idx]);
                    effectiveScope = activeScope === 'wordWindow' ? 'wordWindow' : 'nearbyParagraphs';
                }
                if (qualified.length < 2)
                    continue;
                const uncoveredQualified = qualified.filter((occ) => !isSpanCovered(occ.paraIdx, occ.from, occ.to));
                if (uncoveredQualified.length === 0)
                    continue;
                let minWordDistance = Number.MAX_SAFE_INTEGER;
                for (let i = 1; i < qualified.length; i++) {
                    const d = Math.max(0, qualified[i].wordIdx - qualified[i - 1].wordIdx - 1);
                    if (d < minWordDistance)
                        minWordDistance = d;
                }
                let syn = synCache.get(wordLower);
                if (!syn) {
                    syn = lookupSynonyms(wordLower)?.contextual ?? [];
                    synCache.set(wordLower, syn);
                }
                const severity = qualified.length >= thr.page + 3 || (minWordDistance <= 12 && qualified.length >= 3)
                    ? 'excessive'
                    : qualified.length >= thr.page + 1 || minWordDistance <= 18
                        ? 'high'
                        : 'moderate';
                const groupId = `rep-grp-1-${fnv1a(wordLower)}`;
                const pagesSet = new Set();
                const parasSet = new Set();
                const groupOccs = [];
                for (let idx = 0; idx < uncoveredQualified.length; idx++) {
                    const occ = uncoveredQualified[idx];
                    const spanKey = `${occ.from}:${occ.to}`;
                    if (seenRepSpanKeys.has(spanKey))
                        continue;
                    seenRepSpanKeys.add(spanKey);
                    pagesSet.add(occ.page);
                    parasSet.add(occ.paraIdx);
                    pageRepetitionCounts.set(occ.page, (pageRepetitionCounts.get(occ.page) ?? 0) + 1);
                    const wordDistanceFromPrev = idx > 0 ? Math.max(0, occ.wordIdx - uncoveredQualified[idx - 1].wordIdx - 1) : null;
                    const context = makeSnippet(occ.from, occ.to);
                    groupOccs.push({
                        id: `${groupId}-${occ.from}`,
                        from: occ.from,
                        to: occ.to,
                        page: occ.page,
                        paragraphIndex: occ.paraIdx,
                        context,
                        wordDistanceFromPrev,
                        ruleKey: `rep-occ:${wordLower}:${occ.from}`,
                    });
                    repetitions.push({
                        id: `rep-wd-${occ.from}`,
                        word: occ.word,
                        from: occ.from,
                        to: occ.to,
                        page: occ.page,
                        paragraphIndex: occ.paraIdx,
                        countInScope: qualified.length,
                        scope: effectiveScope,
                        severity,
                        alternatives: syn.slice(0, 5),
                        isPhrase: false,
                        ngramSize: 1,
                        groupId,
                        context,
                        wordDistanceFromPrev: wordDistanceFromPrev ?? undefined,
                    });
                }
                if (groupOccs.length > 0) {
                    repetitionGroups.push({
                        id: groupId,
                        expression: uncoveredQualified[0].word,
                        normalized: wordLower,
                        ngramSize: 1,
                        isPhrase: false,
                        count: qualified.length,
                        pages: Array.from(pagesSet).sort((a, b) => a - b),
                        paragraphs: Array.from(parasSet).sort((a, b) => a - b),
                        minWordDistance: minWordDistance === Number.MAX_SAFE_INTEGER ? 0 : minWordDistance,
                        scope: activeScope,
                        severity,
                        ruleKey: `rep-group:${wordLower}`,
                        suggestions: syn.slice(0, 5),
                        occurrences: groupOccs,
                    });
                }
            }
            // 3. Contextual Connector Excess ("Queísmo"):
            // Even when functional stopwords are ignored by default, flag excessive crowding of "que"
            // ONLY when 3+ occurrences crowd tightly inside the SAME single sentence (never flagging natural 2x usage).
            if (params.settings.ignoreFunctionalWordsInRepetition &&
                !ignoredSet.has('que') &&
                !ignoredRuleSet.has('rep:que') &&
                !ignoredRuleSet.has('rep-group:que')) {
                const queBySentence = new Map();
                for (const tok of allOrderedTokens) {
                    if (tok.lower !== 'que')
                        continue;
                    if (ignoredRuleSet.has(`rep-occ:que:${tok.from}`))
                        continue;
                    if (isSpanCovered(tok.paraIdx, tok.from, tok.to))
                        continue;
                    const arr = queBySentence.get(tok.sentIdx);
                    if (arr)
                        arr.push(tok);
                    else
                        queBySentence.set(tok.sentIdx, [tok]);
                }
                const crowdedQueOccs = [];
                for (const list of queBySentence.values()) {
                    if (list.length < 3)
                        continue;
                    // Check for tight crowding: at least 3 "que" within 24 words in the same sentence
                    for (let i = 0; i <= list.length - 3; i++) {
                        const spanWords = list[i + 2].wordIdx - list[i].wordIdx;
                        const gap1 = list[i + 1].wordIdx - list[i].wordIdx;
                        const gap2 = list[i + 2].wordIdx - list[i + 1].wordIdx;
                        if (spanWords <= 24 && Math.min(gap1, gap2) <= 9) {
                            for (const item of list) {
                                if (!crowdedQueOccs.includes(item))
                                    crowdedQueOccs.push(item);
                            }
                            break;
                        }
                    }
                }
                if (crowdedQueOccs.length >= 3) {
                    crowdedQueOccs.sort((a, b) => a.from - b.from);
                    const groupId = `rep-grp-1-queismo`;
                    const pagesSet = new Set();
                    const parasSet = new Set();
                    const groupOccs = [];
                    const queSuggestions = ['o qual / a qual', 'onde / quando', 'reestruturar a frase'];
                    let minDist = Number.MAX_SAFE_INTEGER;
                    for (let i = 1; i < crowdedQueOccs.length; i++) {
                        const d = Math.max(0, crowdedQueOccs[i].wordIdx - crowdedQueOccs[i - 1].wordIdx - 1);
                        if (d < minDist)
                            minDist = d;
                    }
                    for (let idx = 0; idx < crowdedQueOccs.length; idx++) {
                        const occ = crowdedQueOccs[idx];
                        const spanKey = `${occ.from}:${occ.to}`;
                        if (seenRepSpanKeys.has(spanKey))
                            continue;
                        seenRepSpanKeys.add(spanKey);
                        pagesSet.add(occ.page);
                        parasSet.add(occ.paraIdx);
                        pageRepetitionCounts.set(occ.page, (pageRepetitionCounts.get(occ.page) ?? 0) + 1);
                        const wordDistanceFromPrev = idx > 0 ? Math.max(0, occ.wordIdx - crowdedQueOccs[idx - 1].wordIdx - 1) : null;
                        const context = makeSnippet(occ.from, occ.to);
                        groupOccs.push({
                            id: `${groupId}-${occ.from}`,
                            from: occ.from,
                            to: occ.to,
                            page: occ.page,
                            paragraphIndex: occ.paraIdx,
                            context,
                            wordDistanceFromPrev,
                            ruleKey: `rep-occ:que:${occ.from}`,
                        });
                        repetitions.push({
                            id: `rep-que-${occ.from}`,
                            word: occ.word,
                            from: occ.from,
                            to: occ.to,
                            page: occ.page,
                            paragraphIndex: occ.paraIdx,
                            countInScope: crowdedQueOccs.length,
                            scope: 'paragraph',
                            severity: crowdedQueOccs.length >= 4 ? 'excessive' : 'moderate',
                            alternatives: queSuggestions,
                            isPhrase: false,
                            ngramSize: 1,
                            groupId,
                            context,
                            wordDistanceFromPrev: wordDistanceFromPrev ?? undefined,
                        });
                    }
                    if (groupOccs.length >= 3) {
                        repetitionGroups.push({
                            id: groupId,
                            expression: 'que (excesso na mesma frase)',
                            normalized: 'que',
                            ngramSize: 1,
                            isPhrase: false,
                            count: groupOccs.length,
                            pages: Array.from(pagesSet).sort((a, b) => a - b),
                            paragraphs: Array.from(parasSet).sort((a, b) => a - b),
                            minWordDistance: minDist === Number.MAX_SAFE_INTEGER ? 0 : minDist,
                            scope: 'paragraph',
                            severity: groupOccs.length >= 4 ? 'excessive' : 'moderate',
                            ruleKey: 'rep-group:que',
                            suggestions: queSuggestions,
                            occurrences: groupOccs,
                        });
                    }
                }
            }
            // Sort repetitionGroups: multi-word expressions first, then by count desc & min distance asc
            repetitionGroups.sort((a, b) => {
                if (a.isPhrase !== b.isPhrase)
                    return a.isPhrase ? -1 : 1;
                if (b.count !== a.count)
                    return b.count - a.count;
                return a.minWordDistance - b.minWordDistance;
            });
            repetitions.sort((a, b) => a.from - b.from);
        }
        if (params.settings.analysisToggles.styleRecommendations && runningWords >= 80) {
            let perceptionHits = 0;
            let genericHits = 0;
            for (const [w, entry] of freqMap.entries()) {
                if (PERCEPTION_VERBS.has(w))
                    perceptionHits += entry.count;
                if (GENERIC_VERBS.has(w))
                    genericHits += entry.count;
            }
            if (perceptionHits >= Math.max(4, Math.floor(runningWords / 75))) {
                literaryRecommendations.push({
                    id: 'rec-perception-verbs',
                    category: 'Verbos',
                    title: 'Excesso de verbos de percepção ("olhou", "viu", "sentiu", "percebeu")',
                    observation: `Detectamos ${perceptionHits} usos de verbos de filtro perceptual neste capítulo.`,
                    suggestion: 'Mergulhe diretamente na descrição sensorial em vez de filtrar pela percepção do personagem ("A névoa cobria o vale" em vez de "Ele viu que a névoa cobria o vale").',
                });
            }
            if (genericHits >= Math.max(12, Math.floor(runningWords / 22))) {
                literaryRecommendations.push({
                    id: 'rec-generic-verbs',
                    category: 'Verbos',
                    title: 'Predominância de verbos genéricos ("ser", "estar", "ter", "fazer", "ficar")',
                    observation: `${genericHits} ocorrências de verbos genéricos. Substituir parte deles por verbos de ação concreta eleva o vigor narrativo.`,
                    suggestion: 'Troque construções como "ficou assustado" ou "fez um gesto" por verbos específicos.',
                });
            }
            const dialogueLines = paragraphs.filter((p) => /^\s*[—\-–"«]/.test(p.text)).length;
            if (totalNonEmptyParagraphs >= 8 && dialogueLines === 0) {
                literaryRecommendations.push({
                    id: 'rec-dialogue-balance',
                    category: 'Diálogos',
                    title: 'Trecho longo sem diálogos diretos',
                    observation: `${totalNonEmptyParagraphs} parágrafos consecutivos apenas de narração.`,
                    suggestion: 'Avalie se o ritmo se beneficiaria de interações diretas ou pensamentos ativos entre personagens.',
                });
            }
        }
        const maxRealPage = pageRanges
            ? pageRanges.reduce((mx, r) => (r.page > mx ? r.page : mx), 1)
            : 0;
        const totalPages = pageRanges
            ? Math.max(1, maxRealPage)
            : Math.max(1, Math.ceil(runningWords / wordsPerPage));
        const wordsPerPageDistribution = [];
        for (let p = 1; p <= totalPages; p++) {
            wordsPerPageDistribution.push({
                page: p,
                words: pageWordCounts.get(p) ?? 0,
                repetitions: pageRepetitionCounts.get(p) ?? 0,
            });
        }
        const topRepeatedWords = Array.from(freqMap.values())
            .filter((w) => {
            if (!params.settings.ignoreFunctionalWordsInRepetition) {
                return w.word.length >= 2;
            }
            return !FUNCTIONAL_STOPWORDS.has(w.word) && w.word.length >= 3;
        })
            .sort((a, b) => b.count - a.count)
            .slice(0, 120);
        const uniqueWords = freqMap.size;
        const lexicalRichnessPct = runningWords > 0 ? Math.round((uniqueWords / runningWords) * 1000) / 10 : 0;
        const stats = {
            totalWords: runningWords,
            totalCharsWithSpaces: text.length,
            totalCharsWithoutSpaces: totalCharsNoSpaces,
            totalParagraphs: totalNonEmptyParagraphs,
            totalSentences: Math.max(totalSentences, totalNonEmptyParagraphs),
            totalPages,
            avgWordsPerSentence: totalSentences > 0 ? Math.round((runningWords / totalSentences) * 10) / 10 : runningWords,
            avgWordsPerParagraph: totalNonEmptyParagraphs > 0 ? Math.round((runningWords / totalNonEmptyParagraphs) * 10) / 10 : 0,
            estimatedReadingMinutes: Math.max(1, Math.ceil(runningWords / 210)),
            uniqueWords,
            lexicalRichnessPct,
            wordsPerPageDistribution,
            topRepeatedWords,
            topVices: Array.from(viceCountMap.values()).sort((a, b) => b.count - a.count),
        };
        const durationMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 10) / 10;
        return {
            chapterId: params.chapterId,
            textHash: `${text.length}:${fnv1a(text)}`,
            analyzedAt: Date.now(),
            durationMs,
            spellIssues: spellIssues.slice(0, 4000),
            grammarIssues: grammarIssues.slice(0, 3000),
            repetitions: repetitions.slice(0, 25000),
            repetitionGroups: repetitionGroups.slice(0, 2500),
            adverbs: adverbs.slice(0, 5000),
            vices: vices.slice(0, 5000),
            literaryRecommendations: literaryRecommendations.slice(0, 200),
            stats,
        };
    }
    analyzeParagraph(paraText, habits, personalSet, ignoredSet, namedEntities, spellChecker) {
        const spellIssues = [];
        const grammarIssues = [];
        const adverbs = [];
        const vices = [];
        const tokens = [];
        const entitySpans = namedEntities.length > 0 ? findCompoundEntitySpans(paraText, namedEntities, 0) : [];
        const isInsideEntitySpan = (relFrom, relTo) => entitySpans.some((sp) => relFrom >= sp.from && relTo <= sp.to);
        const wordRegex = /[\p{L}\p{Mn}]+(?:-[\p{L}\p{Mn}]+)*/gu;
        let match;
        while ((match = wordRegex.exec(paraText)) !== null) {
            const word = match[0];
            const lower = word.normalize('NFC').toLowerCase();
            const relFrom = match.index;
            const relTo = relFrom + word.length;
            const category = classifyPortugueseWord(lower);
            tokens.push({ word, lower, relFrom, relTo, category });
            if (spellChecker &&
                word.length >= 2 &&
                !personalSet.has(lower) &&
                !ignoredSet.has(lower) &&
                !isInsideEntitySpan(relFrom, relTo)) {
                const isAllCaps = word.length >= 2 && word === word.toUpperCase();
                if (!isAllCaps) {
                    const entityTypo = namedEntities.length > 0 ? suggestEntityTypo(word, namedEntities) : null;
                    const isCaseSensitiveMismatch = Boolean(entityTypo && entityTypo.entity.caseSensitive && entityTypo.distance <= 0.3);
                    const isValid = !isCaseSensitiveMismatch &&
                        (spellChecker.correct(word) || (word[0] === word[0].toUpperCase() && spellChecker.correct(lower)));
                    if (!isValid) {
                        const ctxStart = Math.max(0, relFrom - 25);
                        const ctxEnd = Math.min(paraText.length, relTo + 25);
                        const rawSuggestions = spellChecker.suggest(word).slice(0, 6);
                        const suggestions = entityTypo
                            ? Array.from(new Set([entityTypo.suggestion, ...rawSuggestions])).slice(0, 6)
                            : rawSuggestions;
                        spellIssues.push({
                            word,
                            relFrom,
                            relTo,
                            suggestions,
                            context: paraText.slice(ctxStart, ctxEnd),
                        });
                    }
                }
            }
        }
        const preserveCase = (sample, target) => {
            if (!sample || !target)
                return target;
            return sample[0] === sample[0].toUpperCase() && sample[0] !== sample[0].toLowerCase()
                ? target.charAt(0).toUpperCase() + target.slice(1)
                : target;
        };
        const COLLECTIVE_SUBJECT_NOUNS = new Set([
            'maioria', 'parte', 'metade', 'gente', 'povo', 'galera', 'turma', 'equipe',
            'grupo', 'bando', 'multidão', 'tropa', 'pilha', 'série', 'lista', 'família',
            'casal', 'par', 'número', 'resto', 'restante', 'dezena', 'centena', 'milhar',
            'porção', 'parcela', 'fração', 'quantidade', 'totalidade', 'coleção',
        ]);
        const INVARIANT_OR_NON_NOUN_AFTER_PLURAL = new Set([
            'cais', 'país', 'lápis', 'ônibus', 'atlas', 'vírus', 'tórax', 'fênix', 'oásis',
            'vezes', 'quase', 'sempre', 'nunca', 'muito', 'pouco', 'mais', 'menos', 'meio',
            'tão', 'bem', 'mal', 'aqui', 'ali', 'lá', 'agora', 'depois', 'antes', 'hoje',
            'ontem', 'amanhã', 'logo', 'ainda', 'apenas', 'somente', 'talvez', 'entre',
            'sobre', 'contra', 'para', 'onde', 'como', 'quando', 'quanto', 'tudo', 'nada',
            'algo', 'alguém', 'ninguém', 'cada', 'todo', 'toda', 'disso', 'nisso', 'isso',
            'isto', 'aquilo', 'dele', 'dela', 'deles', 'delas', 'nele', 'nela', 'neles',
            'nelas', 'comigo', 'contigo', 'consigo', 'gente', 'fora', 'mesmo', 'junto',
            'embora', 'porque', 'pois', 'como', 'pelo', 'pela', 'numa', 'nesse', 'nessa',
            'naquele', 'naquela', 'deste', 'desta', 'mil', 'cento',
        ]);
        const SINGULAR_TO_PLURAL_VERB = {
            estava: 'estavam', era: 'eram', foi: 'foram', tinha: 'tinham', fazia: 'faziam',
            ficou: 'ficaram', está: 'estão', vai: 'vão', vem: 'vêm', tem: 'têm',
            pode: 'podem', quer: 'querem', sabe: 'sabem', parece: 'parecem', fica: 'ficam',
            continua: 'continuam', anda: 'andam', correu: 'correram', andou: 'andaram',
            chegou: 'chegaram', saiu: 'saíram', entrou: 'entraram', voltou: 'voltaram',
            olhou: 'olharam', disse: 'disseram', falou: 'falaram', fez: 'fizeram',
            caiu: 'caíram', abriu: 'abriram', fechou: 'fecharam', pegou: 'pegaram',
            viu: 'viram', ouviu: 'ouviram', sentiu: 'sentiram', deve: 'devem', precisa: 'precisam',
        };
        const PLURAL_TO_SINGULAR_VERB = {
            estavam: 'estava', eram: 'era', foram: 'foi', tinham: 'tinha', faziam: 'fazia',
            ficaram: 'ficou', iam: 'ia', vêm: 'vem', podem: 'pode', querem: 'quer',
            dizem: 'diz', falam: 'fala', sabem: 'sabe', chegaram: 'chegou', saíram: 'saiu',
            entraram: 'entrou', voltaram: 'voltou', correram: 'correu', olharam: 'olhou',
            fizeram: 'fez', disseram: 'disse', caíram: 'caiu', abriram: 'abriu',
            fecharam: 'fechou', pegaram: 'pegou', viram: 'viu', ouviram: 'ouviu',
            sentiram: 'sentiu', levaram: 'levou', trouxeram: 'trouxe', puderam: 'pôde',
            quiseram: 'quis', souberam: 'soube', vamos: 'vai', fomos: 'foi',
            estávamos: 'estava', éramos: 'era', tínhamos: 'tinha', fazíamos: 'fazia',
            podemos: 'pode', queremos: 'quer', somos: 'é', estamos: 'está', temos: 'tem',
            fazemos: 'faz', sabemos: 'sabe', dissemos: 'disse', falamos: 'falou',
            fizemos: 'fez', chegamos: 'chegou', saímos: 'saiu', voltamos: 'voltou',
            corremos: 'correu', olhamos: 'olhou', vimos: 'viu', viemos: 'veio', devemos: 'deve', precisamos: 'precisa',
        };
        const NOS_VERB_MAP = {
            vai: 'vamos', foi: 'fomos', estava: 'estávamos', era: 'éramos', tinha: 'tínhamos',
            fazia: 'fazíamos', ficou: 'ficamos', faz: 'fazemos', tem: 'temos', pode: 'podemos',
            quer: 'queremos', sabe: 'sabemos', disse: 'dissemos', falou: 'falamos', fez: 'fizemos',
            chegou: 'chegamos', saiu: 'saímos', entrou: 'entramos', voltou: 'voltamos',
            correu: 'corremos', olhou: 'olhamos', está: 'estamos', vem: 'vimos',
            fica: 'ficamos', deve: 'devemos', precisa: 'precisamos', é: 'somos',
        };
        const EU_VERB_MAP = {
            vai: 'vou', foi: 'fui', tem: 'tenho', faz: 'faço', é: 'sou',
            somos: 'sou', vamos: 'vou', estamos: 'estou', foram: 'fui', estavam: 'estava', eram: 'era',
        };
        const HAVER_AUX_PARTICIPLES = new Set([
            'feito', 'feita', 'feitos', 'feitas', 'dito', 'dita', 'ditos', 'ditas',
            'visto', 'vista', 'vistos', 'vistas', 'posto', 'posta', 'postos', 'postas',
            'escrito', 'escrita', 'escritos', 'escritas', 'aberto', 'aberta', 'abertos', 'abertas',
            'coberto', 'coberta', 'cobertos', 'cobertas', 'morto', 'morta', 'mortos', 'mortas',
            'vindo', 'vinda', 'vindos', 'vindas', 'ganho', 'ganha', 'gasto', 'gasta',
            'pago', 'paga', 'salvo', 'salva', 'solto', 'solta', 'preso', 'presa',
            'aceso', 'acesa', 'eleito', 'eleita', 'entregue', 'suspenso', 'suspensa',
            'expulso', 'expulsa', 'aceito', 'aceita', 'enxuto', 'enxuta', 'limpo', 'limpa',
            'impresso', 'impressa',
        ]);
        const FEM_TO_MASC_DET = {
            a: 'o', uma: 'um', essa: 'esse', esta: 'este', aquela: 'aquele',
            minha: 'meu', sua: 'seu', nossa: 'nosso',
        };
        const MASC_TO_FEM_DET = {
            o: 'a', um: 'uma', esse: 'essa', este: 'esta', aquele: 'aquela',
            meu: 'minha', seu: 'sua', nosso: 'nossa',
        };
        const PLURAL_ADJ_BY_GENDER = (adj, fem) => {
            const low = adj.toLowerCase();
            if (low === 'feliz')
                return 'felizes';
            if (low === 'grande' || low === 'triste' || low === 'forte')
                return `${low}s`;
            const stem = low.replace(/[oa]s?$/, '');
            if (stem !== low && !['feliz', 'grande', 'triste', 'forte'].includes(low)) {
                return `${stem}${fem ? 'as' : 'os'}`;
            }
            return `${low}s`;
        };
        const grammarRules = [
            {
                ruleId: 'concordancia-plural-verbo-singular',
                category: 'Concordância verbal',
                pattern: /(?<![\p{L}])(os|as|estes|estas|esses|essas|aqueles|aquelas|meus|minhas|teus|tuas|seus|suas|nossos|nossas)\s+([a-zà-ú]{2,}s)\s+(estava|era|foi|tinha|fazia|ficou|está|vai|vem|tem|pode|quer|sabe|parece|fica|continua|anda|correu|andou|chegou|saiu|entrou|voltou|olhou|disse|falou|fez|caiu|abriu|fechou|pegou|viu|ouviu|sentiu|deve|precisa)(?![\p{L}])/giu,
                explanation: 'Sujeito no plural seguido de verbo no singular.',
                getSuggestion: (m) => {
                    const fixedVerb = SINGULAR_TO_PLURAL_VERB[m[3].toLowerCase()] || m[3];
                    return `${m[1]} ${m[2]} ${preserveCase(m[3], fixedVerb)}`;
                },
                shouldAccept: (m, fullText) => {
                    const nounLow = m[2].toLowerCase();
                    if (INVARIANT_OR_NON_NOUN_AFTER_PLURAL.has(nounLow))
                        return false;
                    if (/^(?:cais|país|lápis|ônibus|atlas|vírus|tórax|fênix|oásis)$/i.test(nounLow))
                        return false;
                    const beforeSlice = fullText.slice(Math.max(0, m.index - 24), m.index);
                    if (/\b(?:sem|com|para|entre|após|ante|contra|sobre|sob|perante|durante)\s+$/i.test(beforeSlice)) {
                        return false;
                    }
                    return true;
                },
            },
            {
                ruleId: 'concordancia-pronome-verbo',
                category: 'Concordância verbal',
                pattern: /(?<![\p{L}])(eles|elas|nós|a gente|eu)\s+(estava|era|foi|tinha|fazia|ficou|está|vai|vem|tem|pode|quer|sabe|disse|falou|fez|chegou|saiu|entrou|voltou|correu|olhou|faz|fica|deve|precisa|vamos|fomos|estávamos|éramos|tínhamos|fazíamos|fazemos|temos|podemos|queremos|sabemos|dissemos|falamos|fizemos|chegamos|saímos|voltamos|corremos|olhamos|estamos|vimos|viemos|somos|devemos|precisamos|foram|estavam|eram|é)(?![\p{L}])/giu,
                explanation: 'Inconsistência de concordância entre o pronome sujeito e a flexão verbal.',
                getSuggestion: (m) => {
                    const subj = m[1].toLowerCase();
                    const verb = m[2].toLowerCase();
                    if (subj === 'nós') {
                        return `${m[1]} ${preserveCase(m[2], NOS_VERB_MAP[verb] || m[2])}`;
                    }
                    if (subj === 'eles' || subj === 'elas') {
                        return `${m[1]} ${preserveCase(m[2], SINGULAR_TO_PLURAL_VERB[verb] || m[2])}`;
                    }
                    if (subj === 'a gente') {
                        return `${m[1]} ${preserveCase(m[2], PLURAL_TO_SINGULAR_VERB[verb] || m[2])}`;
                    }
                    return `${m[1]} ${preserveCase(m[2], EU_VERB_MAP[verb] || m[2])}`;
                },
                shouldAccept: (m, fullText) => {
                    const subj = m[1].toLowerCase();
                    const verb = m[2].toLowerCase();
                    const beforeSlice = fullText.slice(Math.max(0, m.index - 24), m.index);
                    if (/\b(?:e|ou|nem)\s+$/i.test(beforeSlice) || /,\s*$/.test(beforeSlice))
                        return false;
                    if (subj === 'nós') {
                        if (/\b(?:de|dentre|entre|para|sem|com)\s+$/i.test(beforeSlice))
                            return false;
                        return Boolean(NOS_VERB_MAP[verb]);
                    }
                    if (subj === 'eles' || subj === 'elas') {
                        if (/\b(?:de|dentre|entre|para)\s+$/i.test(beforeSlice))
                            return false;
                        return Boolean(SINGULAR_TO_PLURAL_VERB[verb]);
                    }
                    if (subj === 'a gente') {
                        return Boolean(PLURAL_TO_SINGULAR_VERB[verb]);
                    }
                    if (subj === 'eu') {
                        return Boolean(EU_VERB_MAP[verb]);
                    }
                    return false;
                },
            },
            {
                ruleId: 'concordancia-singular-verbo-plural',
                category: 'Concordância verbal',
                pattern: /(?<![\p{L}])(ele|ela|isso|isto|aquilo|ninguém|alguém|(?:o|a|um|uma|este|esta|esse|essa|aquele|aquela|meu|minha|seu|sua)\s+[a-zà-ú]{3,}[aeiouáéíóúâêôãõ])\s+(estavam|eram|foram|tinham|faziam|ficaram|iam|vêm|podem|querem|dizem|falam|sabem|chegaram|saíram|entraram|voltaram|correram|olharam|fizeram|disseram|caíram|abriram|fecharam|pegaram|viram|ouviram|sentiram|levaram|trouxeram|puderam|quiseram|souberam)(?![\p{L}])/giu,
                explanation: 'Sujeito no singular seguido de verbo flexionado no plural.',
                getSuggestion: (m) => {
                    const fixedVerb = PLURAL_TO_SINGULAR_VERB[m[2].toLowerCase()] || m[2];
                    return `${m[1]} ${preserveCase(m[2], fixedVerb)}`;
                },
                shouldAccept: (m, fullText) => {
                    const beforeSlice = fullText.slice(Math.max(0, m.index - 24), m.index);
                    if (/\b(?:e|ou|nem|com)\s+$/i.test(beforeSlice) || /,\s*$/.test(beforeSlice))
                        return false;
                    const parts = m[1].trim().split(/\s+/);
                    if (parts.length === 2) {
                        const nounLow = parts[1].toLowerCase();
                        if (COLLECTIVE_SUBJECT_NOUNS.has(nounLow))
                            return false;
                        if (INVARIANT_OR_NON_NOUN_AFTER_PLURAL.has(nounLow))
                            return false;
                        if (isLikelyPortugueseVerbOrNonNoun(nounLow))
                            return false;
                    }
                    return true;
                },
            },
            {
                ruleId: 'concordancia-predicativo-plural',
                category: 'Concordância nominal',
                pattern: /(?<![\p{L}])(os|as|estes|estas|esses|essas|aqueles|aquelas|meus|minhas|seus|suas|nossos|nossas|eles|elas)\s+(?:([a-zà-ú]{2,}s)\s+)?(estão|estavam|eram|são|foram|ficaram|pareciam|parecem)\s+(cansado|cansada|cansados|feliz|triste|pronto|pronta|prontos|sozinho|sozinha|sozinhos|calado|calada|calados|nervoso|nervosa|nervosos|animado|animada|animados|surpreso|surpresa|surpresos|bonito|bonita|bonitos|feio|feia|feios|grande|pequeno|pequena|pequenos|forte|fraco|fraca|fracos|vivo|viva|vivos|morto|morta|mortos|ferido|ferida|feridos|perdido|perdida|perdidos|preocupado|preocupada|preocupados|assustado|assustada|assustados|atento|atenta|atentos)(?![\p{L}])/giu,
                explanation: 'Adjetivo predicativo deve concordar em gênero e número com o sujeito.',
                getSuggestion: (m) => {
                    const detLow = m[1].toLowerCase();
                    const isFem = /^(as|estas|essas|aquelas|minhas|suas|nossas|elas)$/.test(detLow);
                    const fixedAdj = PLURAL_ADJ_BY_GENDER(m[4], isFem);
                    const nounPart = m[2] ? `${m[2]} ` : '';
                    return `${m[1]} ${nounPart}${m[3]} ${preserveCase(m[4], fixedAdj)}`;
                },
                shouldAccept: (m) => {
                    const detLow = m[1].toLowerCase();
                    const isFem = /^(as|estas|essas|aquelas|minhas|suas|nossas|elas)$/.test(detLow);
                    const adjLow = m[4].toLowerCase();
                    // Already feminine plural? Valid for feminine subject
                    if (isFem && (adjLow.endsWith('as') || adjLow === 'felizes' || adjLow === 'grandes' || adjLow === 'tristes' || adjLow === 'fortes')) {
                        return false;
                    }
                    // Masculine plural ending in -os is valid for masculine subject
                    if (!isFem && adjLow.endsWith('os')) {
                        return false;
                    }
                    if (m[2] && INVARIANT_OR_NON_NOUN_AFTER_PLURAL.has(m[2].toLowerCase()))
                        return false;
                    return true;
                },
            },
            {
                ruleId: 'concordancia-predicativo-genero',
                category: 'Concordância de gênero',
                pattern: /(?<![\p{L}])(o|a|este|esta|esse|essa|aquele|aquela|ele|ela)\s+(?:([a-zà-ú]{3,}[aeiou])\s+)?(está|estava|era|é|foi|ficou|pareceu|parece)\s+(cansado|cansada|pronto|pronta|sozinho|sozinha|calado|calada|nervoso|nervosa|animado|animada|surpreso|surpresa|bonito|bonita|feio|feia|pequeno|pequena|fraco|fraca|vivo|viva|morto|morta|ferido|ferida|perdido|perdida|preocupado|preocupada|assustado|assustada|atento|atenta)(?![\p{L}])/giu,
                explanation: 'Adjetivo predicativo em desacordo de gênero com o sujeito.',
                getSuggestion: (m) => {
                    const detLow = m[1].toLowerCase();
                    const subjFem = /^(a|esta|essa|aquela|ela)$/.test(detLow);
                    const adjLow = m[4].toLowerCase();
                    const fixedAdj = subjFem ? `${adjLow.slice(0, -1)}a` : `${adjLow.slice(0, -1)}o`;
                    const nounPart = m[2] ? `${m[2]} ` : '';
                    return `${m[1]} ${nounPart}${m[3]} ${preserveCase(m[4], fixedAdj)}`;
                },
                shouldAccept: (m) => {
                    const detLow = m[1].toLowerCase();
                    const subjFem = /^(a|esta|essa|aquela|ela)$/.test(detLow);
                    const adjLow = m[4].toLowerCase();
                    const adjFem = adjLow.endsWith('a');
                    if (subjFem === adjFem)
                        return false;
                    // If there is an explicit noun with clear opposite/matching ending, avoid conflicting with epicene/ambiguous nouns
                    if (m[2]) {
                        const nLow = m[2].toLowerCase();
                        if (isLikelyPortugueseVerbOrNonNoun(nLow) || INVARIANT_OR_NON_NOUN_AFTER_PLURAL.has(nLow))
                            return false;
                        if (nLow === 'personagem' || nLow === 'gente' || nLow === 'criança')
                            return false;
                    }
                    return true;
                },
            },
            {
                ruleId: 'concordancia-nominal-artigo-substantivo',
                category: 'Concordância nominal',
                pattern: /(?<![\p{L}])(os|as)\s+([a-zà-ú]{3,}[aeiou])(?=\s+(?:de|da|do|das|dos|que|e|ou|com|para|em|no|na|nos|nas|estava|estavam|era|eram|foi|foram|são|estão|ficou|ficaram|correu|correram|riu|riram|chegou|chegaram|saiu|saíram|caiu|caíram|falou|falaram|disse|disseram|fez|fizeram|tinha|tinham|parecia|pareciam|muito|mais|tão|ainda|já|não|aqui|ali|lá|[.,;:!?])|$)/giu,
                explanation: 'Desacordo de número entre artigo plural e substantivo no singular.',
                getSuggestion: (m) => `${m[1]} ${m[2]}s`,
                shouldAccept: (m, fullText) => {
                    const candidate = m[2];
                    const low = candidate.toLowerCase();
                    if (INVARIANT_OR_NON_NOUN_AFTER_PLURAL.has(low))
                        return false;
                    // Reject verbs (e.g. "as controlava", "os observava") and non-nouns where "os/as" is a clitic object pronoun
                    if (isLikelyPortugueseVerbOrNonNoun(candidate))
                        return false;
                    // Reject when preceded by a proclisis/subject word + lowercase clitic "os/as" followed by a potential 3rd-person verb
                    const beforeSlice = fullText.slice(Math.max(0, m.index - 28), m.index).trimEnd();
                    const prevWordMatch = beforeSlice.match(/([a-zà-ú]+)$/i);
                    if (prevWordMatch && m[1] === m[1].toLowerCase()) {
                        const prevLow = prevWordMatch[1].toLowerCase();
                        if (CLITIC_TRIGGER_WORDS.has(prevLow)) {
                            const afterSlice = fullText.slice(m.index + m[0].length, m.index + m[0].length + 20);
                            if (!/^\s+(?:estavam|eram|foram)\b/i.test(afterSlice)) {
                                return false;
                            }
                        }
                    }
                    return true;
                },
            },
            {
                ruleId: 'concordancia-determinante-plural',
                category: 'Concordância nominal',
                pattern: /(?<![\p{L}])(muitos|muitas|vários|várias|alguns|algumas|diversos|diversas|poucos|poucas|meus|minhas|teus|tuas|seus|suas|nossos|nossas|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez)\s+([a-zà-ú]{3,}[aeiou])(?=\s|$|[.,;:!?])/giu,
                explanation: 'Determinante/quantificador no plural seguido de substantivo no singular.',
                getSuggestion: (m) => `${m[1]} ${m[2]}s`,
                shouldAccept: (m, fullText) => {
                    const low = m[2].toLowerCase();
                    if (INVARIANT_OR_NON_NOUN_AFTER_PLURAL.has(low))
                        return false;
                    if (isLikelyPortugueseVerbOrNonNoun(m[2]))
                        return false;
                    if (low === 'dia' && /^\s+a\s+dia\b/i.test(fullText.slice(m.index + m[0].length, m.index + m[0].length + 10))) {
                        return false;
                    }
                    return true;
                },
            },
            {
                ruleId: 'concordancia-genero-artigo',
                category: 'Concordância de gênero',
                pattern: /(?<![\p{L}])(a|uma|essa|esta|aquela|minha|sua|nossa)\s+(menino|garoto|homem|livro|capítulo|personagem masculino|mundo|mapa|sistema|problema|planeta|carro|quarto|prédio|reino|castelo|dragão|rei|príncipe|cavaleiro|mago|guerreiro|corpo|rosto|braço|dedo|golpe|poder|segredo|vento|mar|rio|sol|coração|amor|medo|som|lugar|momento|silêncio|portal|escudo)(?![\p{L}])/giu,
                explanation: 'Determinante feminino associado a substantivo masculino.',
                getSuggestion: (m) => {
                    const fixedDet = FEM_TO_MASC_DET[m[1].toLowerCase()] || m[1];
                    return `${preserveCase(m[1], fixedDet)} ${m[2]}`;
                },
                shouldAccept: (m, fullText) => {
                    if (m[1].toLowerCase() === 'a') {
                        const nounLow = m[2].toLowerCase();
                        const after = fullText.slice(m.index + m[0].length, m.index + m[0].length + 14);
                        const before = fullText.slice(Math.max(0, m.index - 16), m.index);
                        if (nounLow === 'mar' && /^\s+aberto/i.test(after))
                            return false;
                        if (nounLow === 'golpe' && /\bgolpe\s+$/i.test(before))
                            return false;
                        if (nounLow === 'momento' && /\bmomento\s+$/i.test(before))
                            return false;
                        if (nounLow === 'lugar' && /\blugar\s+$/i.test(before))
                            return false;
                        if (nounLow === 'braço' && /\bbraço\s+$/i.test(before))
                            return false;
                    }
                    return true;
                },
            },
            {
                ruleId: 'concordancia-genero-masc-fem',
                category: 'Concordância de gênero',
                pattern: /(?<![\p{L}])(o|um|esse|este|aquele|meu|seu|nosso)\s+(menina|garota|mulher|espada|história|cena|noite|cidade|mão|luz|voz|casa|porta|janela|mesa|floresta|guerra|magia|alma|vida|morte|lua|estrela|água|terra|sombra|torre|rainha|princesa|carta|chave|pessoa|verdade|mentira|dor|flor|estrada|ponte|árvore)(?![\p{L}])/giu,
                explanation: 'Determinante masculino associado a substantivo feminino.',
                getSuggestion: (m) => {
                    const fixedDet = MASC_TO_FEM_DET[m[1].toLowerCase()] || m[1];
                    return `${preserveCase(m[1], fixedDet)} ${m[2]}`;
                },
                shouldAccept: (m, fullText) => {
                    if (m[1] === 'o') {
                        const beforeSlice = fullText.slice(Math.max(0, m.index - 24), m.index).trimEnd();
                        const prev = beforeSlice.match(/([a-zà-ú]+)$/i)?.[1]?.toLowerCase();
                        if (prev && CLITIC_TRIGGER_WORDS.has(prev)) {
                            const nounLow = m[2].toLowerCase();
                            if (nounLow === 'casa' || nounLow === 'porta')
                                return false;
                        }
                    }
                    return true;
                },
            },
            {
                ruleId: 'verbo-haver-impessoal',
                category: 'Regência / Impessoalidade',
                pattern: /(?<![\p{L}])haviam\s+(?!se\b|nos\b|me\b|lhe\b|lhes\b)(?:([a-zà-ú0-9]+)\s+)?([a-zà-ú]{2,}s)(?![\p{L}])/giu,
                explanation: 'Com sentido de existir, o verbo "haver" é impessoal e permanece no singular ("havia").',
                getSuggestion: (m) => {
                    const prefix = preserveCase(m[0].slice(0, 6), 'havia');
                    return m[1] ? `${prefix} ${m[1]} ${m[2]}` : `${prefix} ${m[2]}`;
                },
                shouldAccept: (m) => {
                    const mid = m[1]?.toLowerCase();
                    if (mid && (HAVER_AUX_PARTICIPLES.has(mid) || /(?:ado|ada|ados|adas|[ií]do|[ií]da|[ií]dos|[ií]das)$/i.test(mid))) {
                        return false;
                    }
                    const last = m[2].toLowerCase();
                    if (HAVER_AUX_PARTICIPLES.has(last))
                        return false;
                    if (INVARIANT_OR_NON_NOUN_AFTER_PLURAL.has(last) || /^(?:antes|depois|atrás|jamais)$/i.test(last)) {
                        return false;
                    }
                    return true;
                },
            },
            {
                ruleId: 'verbo-haver-auxiliar-impessoal',
                category: 'Regência / Impessoalidade',
                pattern: /(?<![\p{L}])(vão|podem|devem|costumam)\s+haver(?![\p{L}])/giu,
                explanation: 'Com o verbo impessoal "haver" (existir), o auxiliar permanece no singular.',
                getSuggestion: (m) => {
                    const map = {
                        vão: 'vai', podem: 'pode', devem: 'deve', costumam: 'costuma',
                    };
                    return `${preserveCase(m[1], map[m[1].toLowerCase()] || m[1])} haver`;
                },
            },
            {
                ruleId: 'verbo-fazer-tempo-impessoal',
                category: 'Regência / Impessoalidade',
                pattern: /(?<![\p{L}])fazem\s+(?:(\d+|muitos|muitas|vários|várias|alguns|algumas|poucos|poucas|tantos|tantas|dois|duas|três|quatro|cinco|seis|sete|oito|nove|dez|cem|mil|bons|boas)\s+)?(anos|meses|dias|horas|minutos|semanas|décadas|séculos)(?![\p{L}])/giu,
                explanation: 'Indicando tempo decorrido, o verbo "fazer" é impessoal e fica no singular ("faz").',
                getSuggestion: (m) => {
                    const f = preserveCase(m[0].slice(0, 5), 'faz');
                    return m[1] ? `${f} ${m[1]} ${m[2]}` : `${f} ${m[2]}`;
                },
            },
            {
                ruleId: 'mim-antes-infinitivo',
                category: 'Pronome / Sintaxe',
                pattern: /(?<![\p{L}])(para|pra)\s+mim\s+([a-zà-ú]{2,}[aei]r|pôr)(?![\p{L}])/giu,
                explanation: 'Antes de verbo no infinitivo atuando como sujeito, utiliza-se "eu" em vez de "mim".',
                getSuggestion: (m) => `${m[1]} eu ${m[2]}`,
                shouldAccept: (m) => {
                    const w = m[2].toLowerCase();
                    return !new Set([
                        'mar', 'ar', 'lar', 'par', 'bar', 'lugar', 'pesar', 'jantar', 'altar',
                        'pomar', 'colar', 'lunar', 'solar', 'melhor', 'pior', 'maior', 'menor',
                        'senhor', 'autor', 'leitor', 'favor', 'calor', 'valor', 'amor', 'humor',
                        'dor', 'flor', 'cor', 'olhar',
                    ]).has(w);
                },
            },
            {
                ruleId: 'regencia-entre-eu',
                category: 'Pronome / Regência',
                pattern: /(?<![\p{L}])entre\s+eu\s+e\s+([a-zà-ú]+)(?![\p{L}])/giu,
                explanation: 'Após a preposição "entre", utiliza-se o pronome oblíquo "mim" ("entre mim e...").',
                getSuggestion: (m) => `${preserveCase(m[0].slice(0, 5), 'entre')} mim e ${m[1]}`,
            },
            {
                ruleId: 'pleonasmo-vicioso',
                category: 'Redundância / Pleonasmo',
                pattern: /(?<![\p{L}])(subir para cima|descer para baixo|entrar para dentro|sair para fora|elo de ligação|há\s+(?:\d+\s+|muitos\s+|muitas\s+|vários\s+|várias\s+|alguns\s+|poucos\s+|dois\s+|duas\s+|três\s+|quatro\s+|cinco\s+|muito\s+)?(?:anos|meses|dias|semanas|horas|tempo)\s+atrás|certeza absoluta|encarar de frente|acabamento final|protagonista principal|surpresa inesperada|planejar antecipadamente|adiar para depois|hemorragia de sangue)(?![\p{L}])/giu,
                explanation: 'Expressão redundante (pleonasmo vicioso).',
                getSuggestion: (m) => {
                    const low = m[1].toLowerCase();
                    if (low.startsWith('subir'))
                        return preserveCase(m[1], 'subir');
                    if (low.startsWith('descer'))
                        return preserveCase(m[1], 'descer');
                    if (low.startsWith('entrar'))
                        return preserveCase(m[1], 'entrar');
                    if (low.startsWith('sair'))
                        return preserveCase(m[1], 'sair');
                    if (low.startsWith('elo'))
                        return preserveCase(m[1], 'elo');
                    if (low.startsWith('há '))
                        return m[1].replace(/\s+atrás$/i, '');
                    if (low.startsWith('certeza'))
                        return preserveCase(m[1], 'certeza');
                    if (low.startsWith('acabamento'))
                        return preserveCase(m[1], 'acabamento');
                    if (low.startsWith('protagonista'))
                        return preserveCase(m[1], 'protagonista');
                    if (low.startsWith('surpresa'))
                        return preserveCase(m[1], 'surpresa');
                    if (low.startsWith('planejar'))
                        return preserveCase(m[1], 'planejar');
                    if (low.startsWith('adiar'))
                        return preserveCase(m[1], 'adiar');
                    if (low.startsWith('hemorragia'))
                        return preserveCase(m[1], 'hemorragia');
                    return preserveCase(m[1], 'encarar');
                },
            },
            {
                ruleId: 'crase-antes-masculino',
                category: 'Uso de Crase',
                pattern: /(?<![\p{L}])à\s+(pé|cavalo|lápis|prazo|tempo|bordo|rigor|serviço|respeito|partir|ponto|fim|sério|gosto|preço|custo)(?![\p{L}])/giu,
                explanation: 'Não ocorre crase antes de palavras masculinas ou verbos no infinitivo.',
                getSuggestion: (m) => `${preserveCase(m[0].slice(0, 1), 'a')} ${m[1]}`,
            },
            {
                ruleId: 'crase-proibida-verbo-pronome',
                category: 'Uso de Crase',
                pattern: /(?<![\p{L}])à\s+(ele|ela|eles|elas|você|vocês|mim|ti|nós|quem|ninguém|alguém|todos|todas|tudo|nada|qualquer|cada|[a-zà-ú]{2,}(?:ar|er|ir))(?![\p{L}])/giu,
                explanation: 'Não se usa crase antes de verbos no infinitivo ou de pronomes pessoais/indefinidos.',
                getSuggestion: (m) => `${preserveCase(m[0].slice(0, 1), 'a')} ${m[1]}`,
                shouldAccept: (m) => {
                    const w = m[1].toLowerCase();
                    return !new Set([
                        'mulher', 'colher', 'flor', 'dor', 'cor', 'luz', 'voz', 'paz', 'vez',
                        'maior', 'menor', 'melhor', 'pior', 'anterior', 'posterior', 'superior', 'inferior',
                    ]).has(w);
                },
            },
            {
                ruleId: 'crase-obrigatoria-locucao',
                category: 'Uso de Crase',
                pattern: /(?<![\p{L}])(a medida que|a proporção que|a noite toda|as vezes|a tarde toda|a esquerda|a direita|as pressas|a beira d[aeo]|a espera de|a procura de|a toa|a frente d[aeo]|a disposição|a distância d[aeo]|a mercê d[aeo]|a altura d[aeo]|a custa d[aeo]|a força|as escondidas|as claras|a primeira vista|a deriva)(?![\p{L}])/giu,
                explanation: 'Locução adverbial/conjuntiva/prepositiva feminina exige acento grave indicador de crase.',
                getSuggestion: (m) => {
                    const low = m[1].toLowerCase();
                    if (low.startsWith('as '))
                        return `${preserveCase(m[1].slice(0, 2), 'às')} ${m[1].slice(3)}`;
                    return `${preserveCase(m[1].slice(0, 1), 'à')} ${m[1].slice(2)}`;
                },
            },
            {
                ruleId: 'crase-antes-artigo-indefinido',
                category: 'Uso de Crase',
                pattern: /(?<![\p{L}])à\s+(um|uma|uns|umas)(?![\p{L}])/giu,
                explanation: 'Não se usa crase antes de artigo indefinido ("um", "uma", "uns", "umas").',
                getSuggestion: (m) => `${preserveCase(m[0].slice(0, 1), 'a')} ${m[1]}`,
                shouldAccept: (m, fullText) => {
                    if (m[1].toLowerCase() === 'uma') {
                        const after = fullText.slice(m.index + m[0].length, m.index + m[0].length + 14);
                        if (/^\s+(?:hora|da\s+manhã|da\s+tarde|da\s+madrugada)\b/i.test(after))
                            return false;
                    }
                    return true;
                },
            },
            {
                ruleId: 'colocacao-proclise-obrigatoria',
                category: 'Colocação pronominal',
                pattern: /(?<![\p{L}])(não|nunca|jamais|nada|ninguém|nem|já|ainda|sempre|também|talvez|apenas|somente|que|quem|onde|quando|enquanto|embora|porque)\s+([a-zà-ú]{3,})-(me|te|se|lhe|lhes|nos|vos|o|a|os|as)(?![\p{L}])/giu,
                explanation: 'Palavra atrativa (negação, advérbio, conjunção ou pronome relativo) exige próclise antes do verbo.',
                getSuggestion: (m) => `${m[1]} ${m[3]} ${m[2]}`,
                shouldAccept: (m) => {
                    const v = m[2].toLowerCase();
                    // Skip infinitives like "para vê-lo" (not in trigger list) and hyphenated nouns like "não guarda-chuva"
                    if (/^(?:guarda|porta|beija|quebra|para|conta|meia|meio|bem|mal|recém|pré|pós|sub|ex)$/.test(v)) {
                        return false;
                    }
                    return true;
                },
            },
            {
                ruleId: 'verbo-houveram-impessoal',
                category: 'Regência / Impessoalidade',
                pattern: /(?<![\p{L}])houveram\s+(?:([a-zà-ú0-9]+)\s+)?([a-zà-ú]{2,}s)(?![\p{L}])/giu,
                explanation: 'No sentido de existir/acontecer, o verbo "haver" é impessoal e permanece no singular ("houve").',
                getSuggestion: (m) => {
                    const h = preserveCase(m[0].slice(0, 8), 'houve');
                    return m[1] ? `${h} ${m[1]} ${m[2]}` : `${h} ${m[2]}`;
                },
                shouldAccept: (m) => {
                    const mid = m[1]?.toLowerCase();
                    if (mid && (HAVER_AUX_PARTICIPLES.has(mid) || /(?:ado|ada|ados|adas|[ií]do|[ií]da|[ií]dos|[ií]das)$/i.test(mid))) {
                        return false;
                    }
                    return !HAVER_AUX_PARTICIPLES.has(m[2].toLowerCase());
                },
            },
            {
                ruleId: 'subjuntivo-futuro-irregular',
                category: 'Tempos verbais',
                pattern: /(?<![\p{L}])(se|quando)\s+(eu|ele|ela|você|nós|eles|elas)\s+(ver|vermos|verem|pôr|pormos|porem|manter|mantermos|manterem|intervir|intervirmos|intervirem)(?![\p{L}])/giu,
                explanation: 'No futuro do subjuntivo, verbos irregulares como "ver", "pôr", "manter" e "intervir" exigem flexão própria.',
                getSuggestion: (m) => {
                    const map = {
                        ver: 'vir', vermos: 'virmos', verem: 'virem',
                        pôr: 'puser', pormos: 'pusermos', porem: 'puserem',
                        manter: 'mantiver', mantermos: 'mantivermos', manterem: 'mantiverem',
                        intervir: 'intervier', intervirmos: 'interviermos', intervirem: 'intervierem',
                    };
                    const fixed = map[m[3].toLowerCase()] || m[3];
                    return `${m[1]} ${m[2]} ${preserveCase(m[3], fixed)}`;
                },
            },
            {
                ruleId: 'auxiliar-infinitivo-em-vez-de-participio',
                category: 'Tempos verbais',
                pattern: /(?<![\p{L}])(tinha|tinham|tínhamos|havia|haviam|havíamos|tenho|tem|temos|têm)\s+(fazer|dizer|abrir|escrever|ver|pôr|vir|cobrir|descobrir)(?![\p{L}])/giu,
                explanation: 'Após auxiliar "ter/haver" em tempo composto, o verbo principal deve ficar no particípio.',
                getSuggestion: (m) => {
                    const partMap = {
                        fazer: 'feito', dizer: 'dito', abrir: 'aberto', escrever: 'escrito',
                        ver: 'visto', pôr: 'posto', vir: 'vindo', cobrir: 'coberto', descobrir: 'descoberto',
                    };
                    const fixed = partMap[m[2].toLowerCase()] || m[2];
                    return `${m[1]} ${preserveCase(m[2], fixed)}`;
                },
            },
            {
                ruleId: 'comparativo-sintetico',
                category: 'Morfologia / Norma culta',
                pattern: /(?<![\p{L}])mais\s+(grande|pequeno|pequena|bom|mau)(?![\p{L}])/giu,
                explanation: 'Em português padrão, prefere-se a forma sintética ("maior", "menor", "melhor", "pior").',
                getSuggestion: (m) => {
                    const map = {
                        grande: 'maior', pequeno: 'menor', pequena: 'menor', bom: 'melhor', mau: 'pior',
                    };
                    return preserveCase(m[0].slice(0, 4), map[m[1].toLowerCase()] || m[0]);
                },
                shouldAccept: (m, fullText) => {
                    const after = fullText.slice(m.index + m[0].length, m.index + m[0].length + 24);
                    // Allow legitimate comparison of two qualities of same entity: "mais bom que inteligente" or "mais bom senso"
                    if (m[1].toLowerCase() === 'bom' && /^\s+(?:senso|humor|do\s+que|que)\b/i.test(after))
                        return false;
                    if (m[1].toLowerCase() === 'grande' && /^\s+(?:do\s+que\s+\w+\s+do\s+que|que\s+largo)\b/i.test(after))
                        return false;
                    return true;
                },
            },
            {
                ruleId: 'adverbio-meia-invariavel',
                category: 'Concordância nominal',
                pattern: /(?<![\p{L}])meia\s+(cansada|triste|confusa|nervosa|assustada|preocupada|perdida|estranha|aberta|fechada|tonta|louca|certa|insegura|desconfiada|distante|sonolenta|pálida|surpresa|irritada)(?![\p{L}])/giu,
                explanation: 'Com sentido de "um pouco" (advérbio), "meio" é invariável ("meio cansada").',
                getSuggestion: (m) => `${preserveCase(m[0].slice(0, 4), 'meio')} ${m[1]}`,
            },
            {
                ruleId: 'regencia-preferir-do-que',
                category: 'Regência',
                pattern: /(?<![\p{L}])(prefiro|prefere|preferimos|preferem|preferia|preferiam|preferiu|preferiram)\s+([^.,;!?\n]{1,36}?)\s+do\s+que\s+([a-zà-ú]+)/giu,
                explanation: 'Na norma culta, quem prefere, prefere algo "a" outra coisa (em vez de "do que").',
                getSuggestion: (m) => `${m[1]} ${m[2]} a ${m[3]}`,
            },
            {
                ruleId: 'regencia-obedecer',
                category: 'Regência',
                pattern: /(?<![\p{L}])(obedece|obedecem|obedeceu|obedeceram|obedecia|obedeciam|obedecer)\s+(o|os)\s+([a-zà-ú]{3,})(?![\p{L}])/giu,
                explanation: 'O verbo "obedecer" é transitivo indireto e exige a preposição "a" ("obedecer ao / aos").',
                getSuggestion: (m) => `${m[1]} a${m[2].toLowerCase()} ${m[3]}`,
            },
            {
                ruleId: 'regencia-assistir-ver',
                category: 'Regência',
                pattern: /(?<![\p{L}])(assisti|assistiu|assistiam|assistia|assistimos|assistiram|assistir)\s+(o|os)\s+(filme|filmes|jogo|jogos|duelo|espetáculo|combate|debate|show|concerto|desfile|torneio)(?![\p{L}])/giu,
                explanation: 'No sentido de ver/presenciar, "assistir" exige a preposição "a" ("assistir ao").',
                getSuggestion: (m) => `${m[1]} a${m[2].toLowerCase()} ${m[3]}`,
            },
            {
                ruleId: 'regencia-implicar-em',
                category: 'Regência',
                pattern: /(?<![\p{L}])(implica|implicam|implicava|implicavam|implicou|implicaram|implicar)\s+em\s+([a-zà-ú]{3,})(?![\p{L}])/giu,
                explanation: 'No sentido de acarretar/resultar, "implicar" é transitivo direto (dispensa "em").',
                getSuggestion: (m) => `${m[1]} ${m[2]}`,
            },
            {
                ruleId: 'aonde-vs-onde',
                category: 'Regência',
                pattern: /(?<![\p{L}])aonde\s+(você|ele|ela|eles|elas|nós)\s+(está|estava|mora|fica|vive)(?![\p{L}])/giu,
                explanation: '"Aonde" indica movimento (ir/chegar a); com verbos estáticos use "onde".',
                getSuggestion: (m) => `${preserveCase(m[0].slice(0, 5), 'onde')} ${m[1]} ${m[2]}`,
            },
            {
                ruleId: 'mais-vs-mas',
                category: 'Ortografia / Conjunção',
                pattern: /,\s+mais\s+(ele|ela|eles|elas|eu|nós|você|não|o|a|os|as|isso|isto|aquilo|ninguém|todos|todas|tudo|agora)(?![\p{L}])/giu,
                explanation: 'Com valor de oposição após vírgula, utiliza-se a conjunção "mas".',
                getSuggestion: (m) => `, mas ${m[1]}`,
            },
            {
                ruleId: 'dupla-conjuncao-adversativa',
                category: 'Coesão / Sintaxe',
                pattern: /(?<![\p{L}])(mas|porém)\s+(porém|contudo|todavia|entretanto)(?![\p{L}])/giu,
                explanation: 'Evite empilhar duas conjunções adversativas seguidas com o mesmo valor de oposição.',
                getSuggestion: (m) => m[1],
            },
            {
                ruleId: 'forma-verbal-nao-padrao',
                category: 'Morfologia / Norma culta',
                pattern: /(?<![\p{L}])(seje|sejem|esteje|estejem|menas|poblema)(?![\p{L}])/giu,
                explanation: 'Forma fora da norma culta em português.',
                getSuggestion: (m) => {
                    const map = {
                        seje: 'seja',
                        sejem: 'sejam',
                        esteje: 'esteja',
                        estejem: 'estejam',
                        menas: 'menos',
                        poblema: 'problema',
                    };
                    return preserveCase(m[1], map[m[1].toLowerCase()] || m[1]);
                },
            },
            {
                ruleId: 'regencia-preferir-intensificador',
                category: 'Regência',
                pattern: /(?<![\p{L}])(prefiro|prefere|preferimos|preferem|preferia|preferiam|preferiu|preferiram)\s+mais(?![\p{L}])/giu,
                explanation: 'O verbo "preferir" já indica preferência, dispensando "mais".',
                getSuggestion: (m) => m[1],
            },
            {
                ruleId: 'virgula-sujeito-verbo',
                category: 'Pontuação e Espaçamento',
                pattern: /(?<![\p{L}])(Ele|Ela|Eles|Elas|Nós|Eu),\s+(disse|falou|correu|sabia|estava|estavam|era|eram|foi|foram|tinha|tinham|fez|fizeram|viu|viram|olhou|olharam|chegou|chegaram|saiu|saíram|entrou|entraram)(?![\p{L}])/gu,
                explanation: 'Não se separa o sujeito diretamente do seu verbo com vírgula.',
                getSuggestion: (m) => `${m[1]} ${m[2]}`,
                shouldAccept: (m, fullText) => {
                    // Ensure the subject isn't closing an earlier appositive/vocative clause
                    const before = fullText.slice(Math.max(0, m.index - 20), m.index).trimEnd();
                    if (before.length > 0 && !/[.!?\n—–"«]$/.test(before))
                        return false;
                    return true;
                },
            },
            {
                ruleId: 'falta-espaco-apos-pontuacao',
                category: 'Pontuação e Espaçamento',
                pattern: /([\p{L}]{2,})([,;:])([\p{L}]{2,})/gu,
                explanation: 'Falta espaço após o sinal de pontuação.',
                getSuggestion: (m) => `${m[1]}${m[2]} ${m[3]}`,
            },
            {
                ruleId: 'espaco-duplo',
                category: 'Pontuação e Espaçamento',
                pattern: /[^\S\n]{2,}/g,
                explanation: 'Espaços consecutivos duplicados.',
                getSuggestion: () => ' ',
            },
            {
                ruleId: 'espaco-antes-pontuacao',
                category: 'Pontuação e Espaçamento',
                pattern: /\s+([,;:.!?])/g,
                explanation: 'Espaço indevido antes do sinal de pontuação.',
                getSuggestion: (m) => m[1],
            },
            {
                ruleId: 'palavra-duplicada-seguida',
                category: 'Repetição imediata',
                pattern: /(?<![\p{L}])([\p{L}]{2,})\s+\1(?![\p{L}])/giu,
                explanation: 'Palavra repetida acidentalmente em sequência.',
                getSuggestion: (m) => m[1],
            },
        ];
        const rawGrammarIssues = [];
        for (const rule of grammarRules) {
            let m;
            rule.pattern.lastIndex = 0;
            while ((m = rule.pattern.exec(paraText)) !== null) {
                if (m.index === rule.pattern.lastIndex) {
                    rule.pattern.lastIndex++;
                    continue;
                }
                if (rule.shouldAccept && !rule.shouldAccept(m, paraText))
                    continue;
                rawGrammarIssues.push({
                    ruleId: rule.ruleId,
                    category: rule.category,
                    excerpt: m[0],
                    explanation: rule.explanation,
                    suggestion: rule.getSuggestion(m),
                    relFrom: m.index,
                    relTo: m.index + m[0].length,
                });
            }
        }
        rawGrammarIssues.sort((a, b) => a.relFrom - b.relFrom || (b.relTo - b.relFrom) - (a.relTo - a.relFrom));
        for (const gr of rawGrammarIssues) {
            const overlaps = grammarIssues.some((existing) => gr.relFrom < existing.relTo && gr.relTo > existing.relFrom);
            if (!overlaps) {
                grammarIssues.push(gr);
            }
        }
        const sentences = [];
        const sentRegex = /[^.!?\n]+[.!?]?/g;
        let sm;
        while ((sm = sentRegex.exec(paraText)) !== null) {
            const s = sm[0].trim();
            if (s.length > 0) {
                sentences.push({ text: s, start: sm.index, end: sm.index + sm[0].length });
            }
        }
        const longSentences = [];
        let openingStreakWord = null;
        let openingStreakCount = 0;
        let prevOpen = '';
        let streak = 0;
        for (const s of sentences) {
            const words = s.text.split(/\s+/).filter(Boolean);
            if (words.length > 42) {
                longSentences.push({
                    excerpt: s.text.slice(0, 75) + '...',
                    relFrom: s.start,
                    relTo: s.end,
                    words: words.length,
                });
            }
            const firstWord = (words[0] || '').replace(/^[—\-–"«]+/, '').toLowerCase();
            if (firstWord && firstWord === prevOpen) {
                streak++;
                if (streak > openingStreakCount) {
                    openingStreakCount = streak;
                    openingStreakWord = firstWord;
                }
            }
            else {
                prevOpen = firstWord;
                streak = 1;
            }
        }
        for (const tok of tokens) {
            if ((tok.lower.endsWith('mente') && tok.lower.length > 6) || INTENSIFIERS.has(tok.lower)) {
                const sent = sentences.find((s) => tok.relFrom >= s.start && tok.relTo <= s.end)?.text ?? paraText;
                const sentLower = sent.toLowerCase();
                const redundantVerbs = REDUNDANT_ADVERB_PAIRS[tok.lower];
                const isRedundant = redundantVerbs ? redundantVerbs.some((v) => sentLower.includes(v)) : false;
                const essentialContext = /(?:apenas|somente|exatamente|justamente|felizmente|infelizmente|provavelmente|certamente)/i.test(tok.lower) ||
                    (tok.lower === 'não' || tok.lower === 'nunca');
                const isEssentialNarrative = !isRedundant && essentialContext;
                const reason = isRedundant
                    ? `Redundante com o verbo da frase ("${tok.word}" repete a ideia já contida na ação).`
                    : isEssentialNarrative
                        ? 'Advérbio modal com função clara de sentido.'
                        : tok.lower.endsWith('mente')
                            ? 'Advérbio em "-mente": avalie se um verbo ou detalhe físico mais preciso substitui melhor o modificador.'
                            : 'Intensificador vago: muitas vezes o adjetivo ou verbo ganha mais força sem ele.';
                const suggestedRemoval = sent.replace(new RegExp(`\\s*\\b${tok.word}\\b`, 'i'), '').replace(/\s{2,}/g, ' ').trim();
                const alts = lookupSynonyms(tok.lower, sent)?.narrative ?? [];
                adverbs.push({
                    word: tok.word,
                    sentence: sent,
                    context: paraText.slice(Math.max(0, tok.relFrom - 30), Math.min(paraText.length, tok.relTo + 30)),
                    reason,
                    isEssentialNarrative,
                    suggestedRemoval,
                    alternatives: alts,
                    relFrom: tok.relFrom,
                    relTo: tok.relTo,
                });
            }
        }
        for (const habit of habits) {
            if (!habit.term.trim())
                continue;
            let re;
            try {
                re = habit.isRegex
                    ? new RegExp(habit.term, 'gi')
                    : new RegExp(`\\b${habit.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
            }
            catch {
                continue;
            }
            let hm;
            while ((hm = re.exec(paraText)) !== null) {
                vices.push({
                    habitId: habit.id,
                    term: hm[0],
                    category: habit.category,
                    severity: habit.severity,
                    suggestion: habit.suggestion,
                    context: paraText.slice(Math.max(0, hm.index - 25), Math.min(paraText.length, hm.index + hm[0].length + 25)),
                    relFrom: hm.index,
                    relTo: hm.index + hm[0].length,
                });
                if (hm.index === re.lastIndex)
                    re.lastIndex++;
            }
        }
        return {
            hash: fnv1a(paraText),
            spellIssues,
            grammarIssues,
            adverbs,
            vices,
            tokens,
            sentenceStats: {
                count: sentences.length,
                shortStreak: 0,
                longSentences,
                openingStreakWord,
                openingStreakCount,
                pastCount: 0,
                presentCount: 0,
            },
        };
    }
}
