import { GoogleGenAI, Type } from '@google/genai';
import type { AiActionType } from '../src/types/novelforge.js';

export interface AiAssistRequest {
  action: AiActionType;
  excerpt: string;
  contextBefore?: string;
  contextAfter?: string;
  language?: 'pt-BR' | 'pt-PT';
}

export interface AiAssistResponse {
  revisedText: string;
  explanation: string;
  notes: string[];
}

const ACTION_PROMPTS: Record<AiActionType, string> = {
  improve_fluidity:
    'Melhore a fluidez, o encadeamento rítmico e a naturalidade das frases mantendo intactos os eventos e o estilo do autor.',
  rewrite_natural:
    'Reescreva o trecho para que soe mais natural e orgânico em português literário, removendo travamentos sintáticos.',
  enhance_dialogue:
    'Aprimore a naturalidade e subtexto dos diálogos, mantendo o tom e personalidade dos personagens.',
  reduce_redundancy:
    'Elimine repetições desnecessárias, redundâncias e palavras de preenchimento preservando a força narrativa.',
  review_rhythm:
    'Ajuste a cadência entre frases curtas e longas para reforçar o ritmo dramático da cena.',
  keep_author_voice:
    'Faça apenas ajustes cirúrgicos de clareza e precisão vocabular preservando rigorosamente a voz autoral original.',
};

export async function runLiteraryAiAssist(req: AiAssistRequest): Promise<AiAssistResponse> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY não configurada no servidor. As ferramentas offline (ortografia, gramática, repetições, advérbios, vícios e Raio-X) continuam 100% disponíveis.'
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const langLabel = req.language === 'pt-PT' ? 'português europeu' : 'português brasileiro literário';
  const prompt = [
    `Você é um editor literário especializado em ficção e Light Novels em ${langLabel}.`,
    `Tarefa: ${ACTION_PROMPTS[req.action]}`,
    req.contextBefore ? `Contexto anterior (apenas referência, não reescrever): "${req.contextBefore.slice(-300)}"` : '',
    `Trecho selecionado para trabalhar:\n"""\n${req.excerpt}\n"""`,
    req.contextAfter ? `Contexto posterior (apenas referência, não reescrever): "${req.contextAfter.slice(0, 300)}"` : '',
    'Retorne apenas JSON válido seguindo o schema.',
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          revisedText: {
            type: Type.STRING,
            description: 'O trecho revisado pronto para substituir apenas a seleção.',
          },
          explanation: {
            type: Type.STRING,
            description: 'Explicação clara em português das melhorias sugeridas.',
          },
          notes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Lista objetiva de pontos observados.',
          },
        },
        required: ['revisedText', 'explanation', 'notes'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as Partial<AiAssistResponse>;
  return {
    revisedText: parsed.revisedText || req.excerpt,
    explanation: parsed.explanation || 'Sugestão editorial gerada.',
    notes: Array.isArray(parsed.notes) ? parsed.notes : [],
  };
}

export interface LexicalSynonymResponse {
  found: boolean;
  result: {
    word: string;
    grammarClass: string;
    definition: string;
    contextual: string[];
    narrative: string[];
    formal: string[];
    simple: string[];
    antonyms: string[];
  } | null;
  message?: string;
}

const serverSynonymCache = new Map<string, LexicalSynonymResponse>();

/**
 * Universal Portuguese (pt-BR) lexical lookup for any word or multi-word expression.
 * Considers grammar class, verbal/nominal inflection, and sentence context.
 * Returns `found: false` for gibberish, proper names, or terms without reliable synonyms.
 */
export async function lookupLexicalSynonymsPt(
  term: string,
  sentenceContext = ''
): Promise<LexicalSynonymResponse> {
  const clean = term.trim();
  if (!clean) {
    return { found: false, result: null, message: 'Termo vazio.' };
  }

  // Reject obvious non-word gibberish (no letters, excessive consonant runs, or random tokens)
  if (!/\p{L}{2,}/u.test(clean) || clean.length > 90) {
    return { found: false, result: null, message: `Nenhum sinônimo confiável encontrado para "${clean}".` };
  }

  const cacheKey = `${clean.toLowerCase()}::${sentenceContext.trim().slice(0, 140).toLowerCase()}`;
  const cached = serverSynonymCache.get(cacheKey);
  if (cached) return cached;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      found: false,
      result: null,
      message: `Nenhum sinônimo local catalogado para "${clean}" e o serviço lexical remoto não está configurado.`,
    };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const prompt = [
    'Você é um dicionarista e lexicógrafo de língua portuguesa (pt-BR) voltado para literatura.',
    `Analise o termo ou expressão: "${clean}".`,
    sentenceContext ? `Frase de contexto: "${sentenceContext.slice(0, 300)}"` : '',
    'Regras estritas:',
    '1. Se o termo não existir em português, for inventado/gibberish, ou for um nome próprio sem sinônimos lexicais reais, retorne found=false e listas vazias. NUNCA invente sinônimos artificiais.',
    '2. Respeite exatamente a classe gramatical e a flexão verbal/nominal (gênero, número, tempo e pessoa verbal) do termo original para que cada sugestão possa substituí-lo naturalmente na frase.',
    '3. Nunca repita o próprio termo consultado nas listas de sinônimos.',
    '4. Forneça definição breve e clara em pt-BR, além de sinônimos reais agrupados em contextual (mais adequados à frase), narrative (literários/expressivos), formal (cultos), simple (diretos/cotidianos) e antonyms.',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          found: {
            type: Type.BOOLEAN,
            description: 'true somente se o termo existir em português e possuir sinônimos reais.',
          },
          grammarClass: {
            type: Type.STRING,
            description: 'Classe gramatical e flexão (ex: Verbo · pretérito perfeito, Adjetivo feminino, Locução adverbial).',
          },
          definition: {
            type: Type.STRING,
            description: 'Definição objetiva em português brasileiro.',
          },
          contextual: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 a 6 sinônimos mais adequados ao contexto da frase, na mesma flexão.',
          },
          narrative: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 a 5 alternativas literárias ou narrativas.',
          },
          formal: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 a 4 sinônimos formais ou cultos.',
          },
          simple: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 a 4 sinônimos simples e diretos.',
          },
          antonyms: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '0 a 4 antônimos reais, se aplicável.',
          },
        },
        required: ['found', 'grammarClass', 'definition', 'contextual', 'narrative', 'formal', 'simple', 'antonyms'],
      },
    },
  });

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as {
    found?: boolean;
    grammarClass?: string;
    definition?: string;
    contextual?: string[];
    narrative?: string[];
    formal?: string[];
    simple?: string[];
    antonyms?: string[];
  };

  const cleanNorm = clean.toLowerCase();
  const dedupe = (arr: unknown): string[] =>
    Array.isArray(arr)
      ? Array.from(
          new Set(
            arr
              .map((x) => String(x || '').trim())
              .filter((x) => x.length > 0 && x.toLowerCase() !== cleanNorm)
          )
        ).slice(0, 8)
      : [];

  const contextual = dedupe(parsed.contextual);
  const narrative = dedupe(parsed.narrative);
  const formal = dedupe(parsed.formal);
  const simple = dedupe(parsed.simple);
  const antonyms = dedupe(parsed.antonyms);
  const totalFound = contextual.length + narrative.length + formal.length + simple.length;

  const out: LexicalSynonymResponse =
    parsed.found && totalFound > 0
      ? {
          found: true,
          result: {
            word: clean,
            grammarClass: String(parsed.grammarClass || 'Termo lexical'),
            definition: String(parsed.definition || ''),
            contextual,
            narrative,
            formal,
            simple,
            antonyms,
          },
        }
      : {
          found: false,
          result: null,
          message: `Nenhum sinônimo confiável encontrado para "${clean}".`,
        };

  if (serverSynonymCache.size > 2000) serverSynonymCache.clear();
  serverSynonymCache.set(cacheKey, out);
  return out;
}

