import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import initSqlJs from 'sql.js';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import JSZip from 'jszip';
import mammoth from 'mammoth';

// Isolate all database and story-folder writes during automated tests so real user data in ./data is NEVER polluted.
const ISOLATED_TEST_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'novelforge-test-data-'));
process.env.NOVELFORGE_DATA_DIR = ISOLATED_TEST_DATA_DIR;
after(() => {
  try {
    fs.rmSync(ISOLATED_TEST_DATA_DIR, { recursive: true, force: true });
  } catch {
    // ignore cleanup races on temp dir
  }
});

import { FastPtSpellChecker } from '../src/modules/nlp/ptSpellChecker.js';
import { IncrementalManuscriptAnalyzer, isDialogueParagraph } from '../src/modules/nlp/ptAnalyzer.js';
import { AnalysisDecorationsExtension, analysisPluginKey } from '../src/modules/editor/AnalysisExtension.js';
import { HoverHighlightExtension, hoverHighlightPluginKey } from '../src/modules/word-hover-highlighting/HoverHighlightExtension.js';
import {
  createInitialTimerState,
  deserializeTimerState,
  formatTimerClock,
  getElapsedSeconds,
  handleOpenProductivityModal,
  resetTimer,
  serializeTimerState,
  startTimer,
  toggleTimer,
} from '../src/modules/productivity/productivityTimer.js';
import { computeViewportProfile } from '../src/platform/platform.js';
import {
  createInMemoryPersistenceAdapter,
  MOBILE_SCHEMA_VERSION,
  MobileDatabase,
} from '../src/platform/mobileDatabase.js';
import { handleLocalApiRequest } from '../src/platform/localApiBridge.js';
import { applyReplacementPreservingCase, lookupSynonyms } from '../src/modules/synonyms/synonymsPt.js';
import { DEFAULT_SETTINGS, DEFAULT_WRITING_HABITS } from '../server/defaults.js';
import {
  createProjectWithTemplate,
  getDb,
  getDefaultStoriesDir,
  getProjectBundle,
  importProjectBundle,
  isInvalidRepetitionHighlightColor,
  queryAll,
  runSql,
  syncProjectToStorageFolder,
} from '../server/db.js';
import { createProjectBackup } from '../server/backup.js';
import { analyzeWordAtOffset } from '../src/modules/contextual-review/aggregateWordIssues.js';
import {
  computeCanonicalTextHash,
  detectHoverRepetitionAtOffset,
} from '../src/modules/word-hover-highlighting/hoverRepetitionDetector.js';
import {
  detectCandidateNamedEntities,
  findCompoundEntitySpans,
  NAMED_ENTITY_CATEGORIES,
} from '../src/modules/named-entities/namedEntities.js';
import {
  buildSpeechUnits,
  NarrativeReaderController,
  type SpeechAdapter,
} from '../src/modules/text-to-speech/narrativeReaderEngine.js';
import { getAvailableSystemVoices } from '../src/modules/speech-settings/speechSettings.js';
import { buildFaithfulDocxBuffer } from '../src/modules/docx-export/ooxmlExporter.js';
import { parseDocxPackage } from '../src/modules/docx-import/ooxmlParser.js';
import { Schema } from '@tiptap/pm/model';
import { AllSelection, EditorState, NodeSelection, TextSelection } from '@tiptap/pm/state';
import { buildPmTextMapping, computeTextSignature } from '../src/modules/editor/pmTextMapper.js';
import {
  computeFocusedSectionStats,
  resolveScrollFocusedCursorPos,
} from '../src/modules/editor/focusedSectionStats.js';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import { TextStyle, FontSize, LineHeight } from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import Link from '@tiptap/extension-link';
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table';
import { RichImageExtension } from '../src/modules/editor/RichImageExtension.js';
import {
  EditorialShortcutsExtension,
  FootnoteNode,
  ParagraphFormatting,
  QuotedFontFamily,
  SectionBreakNode,
} from '../src/modules/editor/ParagraphExtensions.js';
import { handleTocKeyboardDeletion, TocBlockNode, TocEntryNode } from '../src/modules/editor/TocEntryExtension.js';
import {
  detectSyncConflict,
  DOCX_MIME,
  getGoogleDriveFileMetadata,
  GOOGLE_DOC_MIME,
  GoogleDriveAuthExpiredError,
  importGoogleDocsExportFile,
  isGoogleDriveAuthExpiredError,
  sanitizeGoogleDocsHtml,
  updateExistingGoogleDocFromChapter,
} from '../src/modules/google-docs-integration/googleDocsHelper.js';
import { createDefaultSectionConfig } from '../src/modules/section-management/sectionManager.js';
import { paginateChapterHtml } from '../src/modules/page-layout/paginationEngine.js';
import {
  buildBookToc,
  buildBookTocFromPagination,
  coalesceLegacyTocHtml,
  computeHeadingsSignature,
  createTocBlockData,
  DEFAULT_TOC_STYLE,
  extractTocFromHtml,
  hasTocInHtml,
  isTocTitleHeading,
  parseTocBlockFromHtml,
  removeTocFromHtml,
  renderTocAsHtml,
  sanitizeTocColor,
  serializeTocBlockToHtml,
  updateEntireTocInHtml,
  updateTocBlockPagesOnly,
  updateTocBlockStructure,
  updateTocPageNumbersOnlyInHtml,
} from '../src/modules/table-of-contents/tocBuilder.js';
import {
  buildDefaultImageModel,
  cmToPx,
  emuToPx,
  pxToCm,
  pxToEmu,
  serializeImageToHtml,
} from '../src/modules/editor/imageUtils.js';
import { computeBreakLayoutPositions } from '../src/modules/editor/PaginatedLayoutExtension.js';
import { resolveHeaderFooterForPage } from '../src/modules/headers-footers/headersFooters.js';
import { getSettings, saveSettings } from '../server/db.js';
import type {
  Chapter,
  ExportConfig,
  NamedEntity,
  Project,
  TableOfContentsEntry,
  WritingHabitRule,
} from '../src/types/novelforge.js';

const dictDir = path.resolve(process.cwd(), 'node_modules/dictionary-pt');
const affText = fs.readFileSync(path.join(dictDir, 'index.aff'), 'utf-8');
const dicText = fs.readFileSync(path.join(dictDir, 'index.dic'), 'utf-8');

const initStart = performance.now();
const sharedSpell = new FastPtSpellChecker(affText, dicText);
const spellInitMs = performance.now() - initStart;

const defaultHabits: WritingHabitRule[] = DEFAULT_WRITING_HABITS.map((h, i) => ({
  ...h,
  id: `habit-${i}`,
  projectId: 'test-proj',
  isRegex: false,
  enabled: true,
}));

describe('NovelForge — Suite Completa de Testes e Benchmarks', () => {
  it('1. Dicionário pt-BR (VERO 3.2 Hunspell) inicializa rápido e valida conjugações e sugestões reais', () => {
    assert.ok(spellInitMs < 3500, `Inicialização do dicionário demorou ${Math.round(spellInitMs)}ms`);
    assert.equal(sharedSpell.correct('escuridão'), true);
    assert.equal(sharedSpell.correct('caminhava'), true);
    assert.equal(sharedSpell.correct('dizê-lo'), true);
    assert.equal(sharedSpell.correct('guarda-chuva'), true);

    assert.equal(sharedSpell.correct('ezcuridão'), false);
    const sug1 = sharedSpell.suggest('ezcuridão');
    assert.ok(sug1.includes('escuridão'), `Esperava "escuridão" em ${JSON.stringify(sug1)}`);

    assert.equal(sharedSpell.correct('escuridao'), false);
    const sug2 = sharedSpell.suggest('escuridao');
    assert.ok(sug2.includes('escuridão'), `Esperava "escuridão" em ${JSON.stringify(sug2)}`);
  });

  it('2. Dicionário pessoal e palavras ignoradas suprimem alertas falsos em fantasia/Light Novel', () => {
    const analyzer = new IncrementalManuscriptAnalyzer();
    const text = 'Kaelith empunhou a lâmina de Astralium sob o céu noturno.';

    const resBefore = analyzer.analyze({
      chapterId: 'ch-1',
      text,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });
    assert.ok(resBefore.spellIssues.some((s) => s.word === 'Kaelith'));
    assert.ok(resBefore.spellIssues.some((s) => s.word === 'Astralium'));

    const resAfter = analyzer.analyze({
      chapterId: 'ch-1',
      text,
      settings: { ...DEFAULT_SETTINGS, ignoredWords: ['astralium'] },
      personalWords: ['Kaelith'],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });
    assert.equal(resAfter.spellIssues.some((s) => s.word === 'Kaelith'), false);
    assert.equal(resAfter.spellIssues.some((s) => s.word === 'Astralium'), false);
  });

  it('3. Regras gramaticais pt-BR detectam concordância, impessoalidade, crase e pleonasmo', () => {
    const analyzer = new IncrementalManuscriptAnalyzer();
    const text = [
      'Haviam muitos soldados no portão.',
      'Isso é para mim fazer antes da noite.',
      'Ele preferiu subir para cima do muro à pé.',
      'A garoto correu pelo corredor corredor.',
    ].join('\n');

    const res = analyzer.analyze({
      chapterId: 'ch-gram',
      text,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });

    const ruleIds = new Set(res.grammarIssues.map((g) => g.ruleId));
    assert.ok(ruleIds.has('verbo-haver-impessoal'), 'Deveria detectar "haviam muitos"');
    assert.ok(ruleIds.has('mim-antes-infinitivo'), 'Deveria detectar "para mim fazer"');
    assert.ok(ruleIds.has('pleonasmo-vicioso'), 'Deveria detectar "subir para cima"');
    assert.ok(ruleIds.has('crase-antes-masculino'), 'Deveria detectar "à pé"');
    assert.ok(ruleIds.has('concordancia-genero-artigo'), 'Deveria detectar "A garoto"');
    assert.ok(ruleIds.has('palavra-duplicada-seguida'), 'Deveria detectar "corredor corredor"');
  });

  it('4. Detector de repetições respeita limites por página e exclui stopwords funcionais', () => {
    const analyzer = new IncrementalManuscriptAnalyzer();
    const text =
      'A espada brilhou na mão do cavaleiro. O cavaleiro ergueu a espada. ' +
      'Com a espada em riste, o olhar do cavaleiro buscou a sombra. ' +
      'A espada pesava e o brilho da espada cortava a bruma.';

    const res = analyzer.analyze({
      chapterId: 'ch-rep',
      text,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });

    const repWords = new Set(res.repetitions.map((r) => r.word.toLowerCase()));
    assert.ok(repWords.has('espada'), 'Deveria destacar repetição de "espada"');
    assert.ok(!repWords.has('do') && !repWords.has('da'), 'Stopwords funcionais não devem ser acusadas');
  });

  it('5. Detectores de advérbios contextuais e vícios de escrita personalizados', () => {
    const analyzer = new IncrementalManuscriptAnalyzer();
    const customHabit: WritingHabitRule = {
      id: 'h-custom',
      projectId: 'p1',
      term: 'olhar gélido',
      category: 'Clichê',
      severity: 'medium',
      suggestion: 'Descreva a expressão física sem o rótulo.',
      isRegex: false,
      enabled: true,
    };

    const text = 'De repente, Ren correu rapidamente pelo corredor com um olhar gélido. Felizmente sobreviveu.';
    const res = analyzer.analyze({
      chapterId: 'ch-adv',
      text,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [...defaultHabits, customHabit],
      spellChecker: sharedSpell,
    });

    assert.ok(res.vices.some((v) => v.term.toLowerCase() === 'de repente'));
    assert.ok(res.vices.some((v) => v.term.toLowerCase() === 'olhar gélido'));
    const rap = res.adverbs.find((a) => a.word.toLowerCase() === 'rapidamente');
    assert.ok(rap && rap.reason.toLowerCase().includes('redundante'));

    const resIgnored = analyzer.analyze({
      chapterId: 'ch-adv-ign',
      text,
      settings: { ...DEFAULT_SETTINGS, ignoreFunctionalWordsInRepetition: false },
      personalWords: [],
      ignoredRuleKeys: ['vice-word:olhar gélido'],
      habits: [...defaultHabits, customHabit],
      spellChecker: sharedSpell,
    });
    assert.equal(resIgnored.vices.some((v) => v.term.toLowerCase() === 'olhar gélido'), false);
    assert.ok(resIgnored.stats.topRepeatedWords.some((w) => w.category === 'Funcional'));
  });

  it('6. Base de sinônimos contextuais em português retorna registros formal, simples e narrativo', () => {
    const s1 = lookupSynonyms('olhou', 'Ele olhou rapidamente pela janela.');
    assert.ok(s1 !== null);
    assert.ok(s1.narrative.length >= 3);
    assert.ok(s1.formal.length >= 2);
    assert.ok(s1.antonyms.length >= 1);

    const s2 = lookupSynonyms('escuridão', 'A escuridão cobria o vale.');
    assert.ok(s2 !== null && s2.contextual.includes('trevas'));
  });

  it('7. Persistência SQLite (projeto, capítulo, backup em disco e limpeza)', async () => {
    const db = await getDb();
    const created = createProjectWithTemplate(db, {
      name: '__Teste_Unitario_NovelForge__',
      template: 'light_novel',
      wordGoal: 40000,
    });

    try {
      const chId = created.chapters[0].id;
      const newHtml = '<p>Ren abriu os olhos sob a neblina densa da capital.</p>';
      runSql(db, 'UPDATE chapters SET content_html = ?, content_text = ?, word_count = ? WHERE id = ?', [
        newHtml,
        'Ren abriu os olhos sob a neblina densa da capital.',
        10,
        chId,
      ]);

      const bundle = getProjectBundle(db, created.project.id);
      assert.ok(bundle !== null);
      assert.equal(bundle.chapters[0].wordCount, 10);
      assert.ok(bundle.habits.length >= 15, 'Deveria inicializar muletas literárias padrão');

      const backup = createProjectBackup(db, created.project.id);
      assert.ok(backup.sizeBytes > 100);
      const backupDir = path.join(
        process.env.NOVELFORGE_DATA_DIR || path.resolve(process.cwd(), 'data'),
        'backups'
      );
      const backupPath = path.join(backupDir, backup.fileName);
      assert.equal(fs.existsSync(backupPath), true);
      fs.unlinkSync(backupPath);
    } finally {
      const chRows = queryAll<{ id: string }>(db, 'SELECT id FROM chapters WHERE project_id = ?', [created.project.id]);
      for (const c of chRows) {
        db.run('DELETE FROM scenes WHERE chapter_id = ?', [c.id]);
        db.run('DELETE FROM chapter_versions WHERE chapter_id = ?', [c.id]);
        db.run('DELETE FROM recovery_snapshots WHERE chapter_id = ?', [c.id]);
      }
      db.run('DELETE FROM chapters WHERE project_id = ?', [created.project.id]);
      db.run('DELETE FROM volumes WHERE project_id = ?', [created.project.id]);
      db.run('DELETE FROM writing_habits WHERE project_id = ?', [created.project.id]);
      runSql(db, 'DELETE FROM projects WHERE id = ?', [created.project.id]);
    }
  });

  it('8. Roundtrip de exportação DOCX editorial e reimportação via Mammoth', async () => {
    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({ text: 'Capítulo 1 — O Portão de Cinzas', heading: HeadingLevel.HEADING_1 }),
            new Paragraph({ children: [new TextRun({ text: 'A neblina envolvia a muralha norte.' })] }),
          ],
        },
      ],
    });
    const buffer = await Packer.toBuffer(doc);
    assert.ok(buffer.byteLength > 1500);
    const parsed = await mammoth.convertToHtml({ buffer });
    assert.ok(parsed.value.includes('Portão de Cinzas'));
    assert.ok(parsed.value.includes('neblina envolvia'));
  });

  it('9. Benchmark de performance para 105.000 e 204.000 palavras + reanálise incremental por parágrafo', () => {
    const analyzer = new IncrementalManuscriptAnalyzer();
    const basePara =
      'O vento frio soprava pelas colinas cinzentas enquanto Helena observava as ruínas da antiga fortaleza ao longe.';
    // 17 palavras por parágrafo -> ~6.200 parágrafos = ~105.400 palavras
    const paras100k = Array.from({ length: 6200 }, (_, i) => `${basePara} Registro ${i}.`);
    const text100k = paras100k.join('\n');

    const t0 = performance.now();
    const res100k = analyzer.analyze({
      chapterId: 'bench-100k',
      text: text100k,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: defaultHabits,
      spellChecker: sharedSpell,
    });
    const initial100kMs = performance.now() - t0;
    assert.ok(res100k.stats.totalWords >= 100000, `Total palavras: ${res100k.stats.totalWords}`);
    assert.ok(initial100kMs < 8000, `Passagem inicial 105k demorou ${Math.round(initial100kMs)}ms`);

    // Edição de apenas 1 parágrafo (caminho incremental no cache por hash de bloco)
    paras100k[3100] = 'Helena ajustou a capa contra a chuva súbita que começou a cair sobre o vale silencioso.';
    const tInc100k = performance.now();
    analyzer.analyze({
      chapterId: 'bench-100k',
      text: paras100k.join('\n'),
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: defaultHabits,
      spellChecker: sharedSpell,
    });
    const inc100kMs = performance.now() - tInc100k;
    assert.ok(inc100kMs < 2500, `Reanálise incremental 105k demorou ${Math.round(inc100kMs)}ms`);

    // 204.000 palavras (~12.000 parágrafos)
    const paras200k = Array.from({ length: 12000 }, (_, i) => `${basePara} Trecho ${i}.`);
    const t200 = performance.now();
    const res200k = analyzer.analyze({
      chapterId: 'bench-200k',
      text: paras200k.join('\n'),
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: defaultHabits,
      spellChecker: sharedSpell,
    });
    const initial200kMs = performance.now() - t200;
    assert.ok(res200k.stats.totalWords >= 200000, `Total palavras: ${res200k.stats.totalWords}`);
    assert.ok(initial200kMs < 15000, `Passagem inicial 204k demorou ${Math.round(initial200kMs)}ms`);

    console.log(
      `[Benchmark NovelForge] dictInit=${Math.round(spellInitMs)}ms | 105k_init=${Math.round(
        initial100kMs
      )}ms | 105k_incremental=${Math.round(inc100kMs)}ms | 204k_init=${Math.round(initial200kMs)}ms`
    );
  });

  it('10. (§28) Clique contextual agrega problemas sobrepostos e diferencia palavras sem marcação', () => {
    const analyzer = new IncrementalManuscriptAnalyzer();
    const text = 'Ele rapidamente correu rapidamente até a porta.';
    const analysis = analyzer.analyze({
      chapterId: 'ch-ctx',
      text,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: defaultHabits,
      spellChecker: sharedSpell,
    });

    const rapOffset = text.indexOf('rapidamente') + 2;
    const summaryMarked = analyzeWordAtOffset({
      text,
      offset: rapOffset,
      analysis,
      namedEntities: [],
    });
    assert.ok(summaryMarked !== null);
    assert.equal(summaryMarked.word.toLowerCase(), 'rapidamente');
    assert.ok(summaryMarked.issues.some((i) => i.kind === 'adverb'), 'Deveria incluir problema de advérbio');
    assert.ok(
      summaryMarked.issues.some((i) => i.kind === 'repetition') || summaryMarked.occurrenceCountInDoc >= 2,
      'Deveria detectar múltiplas ocorrências próximas'
    );

    const portaOffset = text.indexOf('porta') + 1;
    const summaryClean = analyzeWordAtOffset({
      text,
      offset: portaOffset,
      analysis,
      namedEntities: [],
    });
    assert.ok(summaryClean !== null);
    assert.equal(summaryClean.issues.length, 0, 'Palavra sem problema não deve gerar alertas automáticos');
  });

  it('11. (§29) Realce dinâmico ao passar o mouse destaca apenas ocorrências exatas e separa relação semântica', () => {
    const text =
      'Ele olhou para a janela. Depois olhou para a porta. Novamente, olhou para o corredor, mas observou o vulto.';
    const olhouOffset = text.indexOf('olhou') + 2;

    const hoverPage = detectHoverRepetitionAtOffset({
      text,
      offset: olhouOffset,
      scope: 'page',
    });
    assert.ok(hoverPage !== null);
    assert.equal(hoverPage.word.toLowerCase(), 'olhou');
    assert.equal(hoverPage.occurrences.length, 3, 'Deve destacar exatamente as 3 ocorrências literais de "olhou"');
    assert.ok(hoverPage.sameParagraphCount === 3);
    assert.ok(hoverPage.samePageCount === 3);
    assert.ok(
      !hoverPage.occurrences.some((o) => text.slice(o.from, o.to).toLowerCase() === 'observou'),
      '"observou" não deve entrar como repetição literal'
    );
    assert.equal(
      hoverPage.semanticRelated.length,
      0,
      'Destaque temporário no hover nunca deve incluir sinônimos ou palavras semanticamente relacionadas'
    );
  });

  it('12. (§30) Nomes próprios, expressões compostas, proteção de início de frase, erro de digitação e SQLite', async () => {
    assert.equal(NAMED_ENTITY_CATEGORIES.length, 18);
    const analyzer = new IncrementalManuscriptAnalyzer();
    const entities: NamedEntity[] = [
      {
        id: 'ne-1',
        projectId: 'p1',
        term: 'Ordem dos Cavaleiros Negros',
        category: 'Organização',
        variations: ['Cavaleiros Negros'],
        notes: '',
        approved: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'ne-2',
        projectId: 'p1',
        term: 'Eldoria',
        category: 'Reino',
        variations: ['Reino de Eldoria'],
        notes: '',
        approved: true,
        createdAt: new Date().toISOString(),
      },
    ];

    const compoundText = 'A Ordem dos Cavaleiros Negros marchou até Eldoria e Eldorea.';
    const spans = findCompoundEntitySpans(compoundText, entities);
    assert.ok(spans.some((s) => s.matchedText === 'Ordem dos Cavaleiros Negros'));

    const res = analyzer.analyze({
      chapterId: 'ch-ne',
      text: compoundText,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
      namedEntities: entities,
    });
    assert.equal(res.spellIssues.some((sp) => sp.word === 'Eldoria'), false);
    const typoIssue = res.spellIssues.find((sp) => sp.word === 'Eldorea');
    assert.ok(typoIssue && typoIssue.suggestions.includes('Eldoria'), 'Deveria sugerir "Eldoria" para "Eldorea"');

    const candidateText = 'Depois caminhou pela estrada. Kaelith observou Kaelith na praça de Nazarick.';
    const candidates = detectCandidateNamedEntities(candidateText, [], [], sharedSpell);
    assert.equal(candidates.some((c) => c.term === 'Depois'), false, 'Não marcar palavra comum de início de frase');
    assert.ok(candidates.some((c) => c.term === 'Kaelith'), 'Deveria detectar Kaelith no meio da frase');

    // SQLite roundtrip for named_entities
    const db = await getDb();
    const proj = createProjectWithTemplate(db, { name: '__Teste_NamedEntities__', template: 'blank' });
    try {
      runSql(
        db,
        `INSERT INTO named_entities (id, project_id, term, category, variations_json, notes, approved, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
        ['ne-db-1', proj.project.id, 'Ainz Ooal Gown', 'Personagem', '["Ainz"]', 'Protagonista', new Date().toISOString()]
      );
      const bundle = getProjectBundle(db, proj.project.id);
      assert.ok(bundle && bundle.namedEntities.some((e) => e.term === 'Ainz Ooal Gown' && e.category === 'Personagem'));
    } finally {
      db.run('DELETE FROM named_entities WHERE project_id = ?', [proj.project.id]);
      db.run('DELETE FROM chapters WHERE project_id = ?', [proj.project.id]);
      db.run('DELETE FROM volumes WHERE project_id = ?', [proj.project.id]);
      db.run('DELETE FROM writing_habits WHERE project_id = ?', [proj.project.id]);
      runSql(db, 'DELETE FROM projects WHERE id = ?', [proj.project.id]);
    }
  });

  it('13. (§31) Leitor Narrativo inicia no cursor exato, controla seleção, pausa, navegação e velocidade ao vivo', () => {
    const ch3Text =
      'Parágrafo um tem uma abertura longa. Segunda frase do início.\n' +
      'Parágrafo dois no meio do capítulo três. Frase seguinte do diálogo.\n' +
      'Parágrafo três encerra a cena noturna.';

    const cursorInsidePara2 = ch3Text.indexOf('meio do capítulo');
    const built = buildSpeechUnits({
      text: ch3Text,
      scope: 'chapter',
      cursorOffset: cursorInsidePara2,
    });
    assert.equal(built.units[built.startUnitIndex].paragraphIndex, 1, 'Deve iniciar exatamente no parágrafo 2');
    assert.ok(built.units[built.startUnitIndex].text.includes('capítulo três'));

    const selStart = ch3Text.indexOf('Frase seguinte');
    const selEnd = selStart + 'Frase seguinte do diálogo.'.length;
    const builtSel = buildSpeechUnits({
      text: ch3Text,
      scope: 'selection',
      cursorOffset: selStart,
      selectionRange: { from: selStart, to: selEnd },
    });
    assert.equal(builtSel.units.length, 1);
    assert.equal(builtSel.units[0].text, 'Frase seguinte do diálogo.');

    const spokenLog: Array<{ text: string; rate: number; volume: number }> = [];
    const mockAdapter: SpeechAdapter = {
      speak: (t, opts) => {
        spokenLog.push({ text: t, rate: opts.rate, volume: opts.volume });
      },
      cancel: () => {},
      pause: () => {},
      resume: () => {},
    };

    const ctrl = new NarrativeReaderController({ adapter: mockAdapter, onStateChange: () => {} });
    ctrl.start({
      units: built.units,
      startUnitIndex: built.startUnitIndex,
      rate: 1.0,
      volume: 0.9,
      voiceURI: '',
      lang: 'pt-BR',
    });
    assert.equal(ctrl.getSnapshot().status, 'playing');
    ctrl.setRate(1.75);
    assert.equal(ctrl.getSnapshot().rate, 1.75);
    assert.equal(spokenLog[spokenLog.length - 1].rate, 1.75);
    ctrl.nextSentence();
    assert.equal(ctrl.getSnapshot().currentIndex, built.startUnitIndex + 1);
    ctrl.pause();
    assert.equal(ctrl.getSnapshot().status, 'paused');
    ctrl.resume();
    assert.equal(ctrl.getSnapshot().status, 'playing');
    ctrl.prevParagraph();
    assert.equal(ctrl.getSnapshot().currentUnit?.paragraphIndex, 0);
    ctrl.restart();
    assert.equal(ctrl.getSnapshot().currentIndex, built.startUnitIndex);
    ctrl.stop();
    assert.equal(ctrl.getSnapshot().status, 'idle');

    // Guarantees no fabricated synthetic voices in Node environment
    assert.deepEqual(getAvailableSystemVoices(), []);
  });

  it('14. (§32) Importação e exportação DOCX fiel preserva dimensões, margens, seções, cabeçalho/rodapé, tabela e relatório', async () => {
    const project: Project = {
      id: 'p-docx',
      name: 'Crônicas de Re-Estize',
      genre: 'Light Novel',
      synopsis: '',
      tags: [],
      status: 'drafting',
      wordGoal: 50000,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const chapterHtml =
      '<h1>Capítulo 1 — A Muralha</h1>' +
      '<p>O vento cortava a planície.</p>' +
      '<table><tr><th>Reino</th><th>Capital</th></tr><tr><td>Eldoria</td><td>Valen</td></tr></table>' +
      '<div data-section-break="section">Quebra de Seção</div>' +
      '<p>Segunda seção do capítulo.</p>';
    const ch: Chapter = {
      id: 'c-docx',
      volumeId: 'v-1',
      projectId: 'p-docx',
      title: 'Capítulo 1',
      sortOrder: 0,
      contentHtml: chapterHtml,
      contentText: 'Capítulo 1 — A Muralha',
      wordCount: 14,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const config: ExportConfig = {
      format: 'docx',
      scope: 'chapter',
      pageSize: 'LightNovel',
      marginMm: { top: 22, bottom: 24, left: 26, right: 18 },
      fontFamily: 'Source Serif 4',
      fontSizePt: 11,
      lineHeight: 1.65,
      firstLineIndentCm: 1.25,
      includeTableOfContents: false,
      includePageNumbers: true,
      startChaptersOnNewPage: false,
      headerText: 'Crônicas de Re-Estize',
      footerText: 'Rascunho Editorial',
    };

    const buffer = await buildFaithfulDocxBuffer(project, [ch], config);
    assert.ok(buffer.byteLength > 2000);
    const parsed = await parseDocxPackage(buffer, 'ReEstize.docx');

    assert.ok(parsed.html.includes('A Muralha'));
    assert.ok(parsed.html.includes('<table'));
    assert.ok(parsed.documentModel.sections.length >= 1);
    const s0 = parsed.documentModel.sections[0];
    assert.ok(Math.abs(s0.margins.topMm - 22) <= 2, `Margem superior esperada ~22mm, obteve ${s0.margins.topMm}`);
    assert.ok(Math.abs(s0.margins.leftMm - 26) <= 2, `Margem esquerda esperada ~26mm, obteve ${s0.margins.leftMm}`);
    assert.ok(parsed.report.preserved.length >= 1);
    assert.ok(parsed.report.tablesCount >= 1);
  });

  it('15. (§33) Integração Google Docs local sanitiza HTML com segurança e protege contra conflito de sobrescrita', () => {
    const rawGoogleHtml =
      '<html><head><style>body{color:red}</style></head><body>' +
      '<script>alert(1)</script>' +
      '<h1 onclick="evil()">Prólogo</h1>' +
      '<p>Veja o <a href="https://www.google.com/url?q=https%3A%2F%2Fnovelforge.local%2Fmapa&sa=D">mapa</a>.</p>' +
      '<hr style="page-break-before: always" />' +
      '<p>Página dois.</p></body></html>';
    const clean = sanitizeGoogleDocsHtml(rawGoogleHtml);
    assert.equal(clean.includes('<script'), false);
    assert.equal(clean.includes('onclick'), false);
    assert.ok(clean.includes('href="https://novelforge.local/mapa"'));
    assert.ok(clean.includes('data-section-break="page"'));

    const localCh: Chapter = {
      id: 'ch-sync',
      volumeId: 'v1',
      projectId: 'p1',
      title: 'Cap. 1',
      sortOrder: 0,
      contentHtml: '<p>Texto local mais recente editado agora.</p>',
      contentText: 'Texto local mais recente editado agora.',
      wordCount: 7,
      createdAt: new Date().toISOString(),
      updatedAt: new Date(Date.now() + 60000).toISOString(),
    };
    const conflict = detectSyncConflict({
      localChapter: localCh,
      incomingText: 'Texto antigo do Google Docs.',
      incomingUpdatedAt: new Date(Date.now() - 60000).toISOString(),
    });
    assert.equal(conflict.hasConflict, true);
  });

  it('16. (§34) Paginação fiel, margens espelhadas, numeração romana/arábica, cabeçalhos e Sumário dinâmico', () => {
    const sec1 = createDefaultSectionConfig(DEFAULT_SETTINGS, 0);
    sec1.pageNumberFormat = 'lowerRoman';
    sec1.margins.mirrorMargins = true;
    sec1.header.defaultText = '{BOOK}';
    sec1.footer.defaultText = 'Página {PAGE} de {NUMPAGES}';

    const sec2 = createDefaultSectionConfig(DEFAULT_SETTINGS, 1);
    sec2.pageNumberFormat = 'decimal';
    sec2.pageNumberStart = 1;
    sec2.differentFirstPage = true;
    sec2.header.firstPageText = '';
    sec2.header.defaultText = '{CHAPTER}';

    const html =
      '<h1>Prólogo</h1>' +
      '<p>Introdução em numeração romana.</p>' +
      '<div data-section-break="section">Quebra de Seção</div>' +
      '<h1>Capítulo 1</h1>' +
      '<p>Primeiro parágrafo da história principal.</p>';

    const sheets = paginateChapterHtml({
      html,
      bookTitle: 'O Despertar da Lâmina',
      chapterTitle: 'Capítulo 1',
      documentModel: {
        sections: [sec1, sec2],
        styles: [],
        tocEntries: [],
        footnotes: [],
        sourceFormat: 'novelforge',
      },
      settings: DEFAULT_SETTINGS,
    });

    assert.equal(sheets.length, 2);
    assert.equal(sheets[0].pageNumberLabel, 'i');
    assert.equal(sheets[0].headerText, 'O Despertar da Lâmina');
    assert.equal(sheets[1].pageNumberLabel, '1');
    assert.equal(sheets[1].headerText, '', 'Primeira página da seção 2 com cabeçalho suprimido');

    const chForToc: Chapter = {
      id: 'ch-toc',
      volumeId: 'v1',
      projectId: 'p1',
      title: 'Cap 1',
      sortOrder: 0,
      contentHtml: '<h1>Capítulo 1</h1><h2>Cena da Taverna</h2><p>Texto.</p>',
      contentText: 'Capítulo 1 Cena da Taverna Texto.',
      wordCount: 6,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const toc = buildBookToc([chForToc]);
    assert.equal(toc.length, 2);
    assert.equal(toc[0].level, 1);
    assert.equal(toc[1].level, 2);
  });

  it('17. (§35) Todas as 14 pastas modulares exigidas existem sob src/modules/', () => {
    const requiredDirs = [
      'contextual-review',
      'word-hover-highlighting',
      'named-entities',
      'personal-dictionary',
      'text-to-speech',
      'speech-settings',
      'docx-import',
      'docx-export',
      'document-conversion',
      'google-docs-integration',
      'page-layout',
      'headers-footers',
      'section-management',
      'table-of-contents',
    ];
    for (const dir of requiredDirs) {
      const fullPath = path.resolve(process.cwd(), 'src/modules', dir);
      assert.equal(fs.existsSync(fullPath), true, `Diretório ausente: src/modules/${dir}`);
    }
  });

  it('18. Tema padrão Grafite Editorial + Folha Branca, 6 escopos de hover e fidelidade OOXML (TOC/outlineLvl/basedOn)', async () => {
    assert.equal(DEFAULT_SETTINGS.uiTheme, 'graphite');
    assert.equal(DEFAULT_SETTINGS.theme, 'dark');
    assert.equal(DEFAULT_SETTINGS.pageAppearance, 'white');
    assert.equal('page' in (DEFAULT_SETTINGS.modeShortcuts as Record<string, unknown>), false);

    // 6 escopos de detecção por hover
    const multiText =
      'A espada brilhou na mão do cavaleiro. O cavaleiro ergueu a espada. ' +
      'Com a espada em riste, o olhar do cavaleiro buscou a sombra.\n' +
      'No outro parágrafo, a espada repousava sobre a mesa.';
    const offsetFirst = multiText.indexOf('espada') + 1;

    const hoverSentence = detectHoverRepetitionAtOffset({ text: multiText, offset: offsetFirst, scope: 'sentence' });
    assert.ok(hoverSentence !== null && hoverSentence.occurrences.length === 1);

    const hoverPara = detectHoverRepetitionAtOffset({ text: multiText, offset: offsetFirst, scope: 'paragraph' });
    assert.ok(hoverPara !== null && hoverPara.occurrences.length === 3);

    const hoverDoc = detectHoverRepetitionAtOffset({ text: multiText, offset: offsetFirst, scope: 'document' });
    assert.ok(hoverDoc !== null && hoverDoc.occurrences.length === 4);

    const mockChaptersForProject: Chapter[] = [
      {
        id: 'ch-hover-1',
        volumeId: 'v1',
        projectId: 'p1',
        title: 'Cap 1',
        sortOrder: 0,
        contentHtml: `<p>${multiText}</p>`,
        contentText: multiText,
        wordCount: 30,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'ch-hover-2',
        volumeId: 'v1',
        projectId: 'p1',
        title: 'Cap 2',
        sortOrder: 1,
        contentHtml: '<p>A espada lendária surgiu no capítulo dois.</p>',
        contentText: 'A espada lendária surgiu no capítulo dois.',
        wordCount: 7,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
    const hoverProj = detectHoverRepetitionAtOffset({
      text: multiText,
      offset: offsetFirst,
      scope: 'project',
      allChapters: mockChaptersForProject,
      activeChapterId: 'ch-hover-1',
    });
    assert.ok(hoverProj !== null && hoverProj.occurrences.length === 4 && hoverProj.totalInScope === 5);

    // OOXML sintético com Sumário <w:sdt> + PAGEREF, style inheritance (basedOn) e localized styles
    const zip = new JSZip();
    zip.file(
      'word/styles.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:style w:type="paragraph" w:styleId="TituloPersonalizado">
          <w:name w:val="Título 1"/>
          <w:pPr><w:outlineLvl w:val="0"/><w:jc w:val="center"/></w:pPr>
          <w:rPr><w:b/></w:rPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="CorpoBase">
          <w:name w:val="Corpo Base"/>
          <w:pPr><w:ind w:firstLine="709"/><w:spacing w:line="360" w:after="120"/></w:pPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="CorpoHerdado">
          <w:name w:val="Subtítulo"/>
          <w:basedOn w:val="CorpoBase"/>
        </w:style>
      </w:styles>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:sdt>
            <w:sdtContent>
              <w:p>
                <w:hyperlink w:anchor="_Toc12345">
                  <w:r><w:t>Capítulo 1 — A Alvorada</w:t></w:r>
                  <w:r><w:fldChar w:fldCharType="begin"/></w:r>
                  <w:r><w:instrText> PAGEREF _Toc12345 \\h </w:instrText></w:r>
                  <w:r><w:fldChar w:fldCharType="separate"/></w:r>
                  <w:r><w:t>3</w:t></w:r>
                  <w:r><w:fldChar w:fldCharType="end"/></w:r>
                </w:hyperlink>
              </w:p>
            </w:sdtContent>
          </w:sdt>
          <w:p>
            <w:pPr><w:pStyle w:val="TituloPersonalizado"/><w:pageBreakBefore/></w:pPr>
            <w:bookmarkStart w:id="0" w:name="_Toc12345"/>
            <w:r><w:t>Capítulo 1 — A Alvorada</w:t></w:r>
            <w:bookmarkEnd w:id="0"/>
          </w:p>
          <w:p>
            <w:pPr><w:pStyle w:val="CorpoHerdado"/></w:pPr>
            <w:r><w:t>Texto herdando recuo de primeira linha.</w:t></w:r>
          </w:p>
          <w:sectPr>
            <w:pgSz w:w="11906" w:h="16838"/>
            <w:pgMar w:top="1417" w:right="1134" w:bottom="1417" w:left="1417"/>
          </w:sectPr>
        </w:body>
      </w:document>`
    );

    const syntheticBuf = await zip.generateAsync({ type: 'nodebuffer' });
    const parsedSynthetic = await parseDocxPackage(syntheticBuf, 'Sintetico.docx');
    assert.ok(parsedSynthetic.html.includes('nf-toc-line'), 'Sumário Word deveria preservar classe .nf-toc-line');
    assert.ok(parsedSynthetic.html.includes('data-toc-anchor="_Toc12345"'), 'Sumário deveria preservar âncora _Toc12345');
    assert.ok(parsedSynthetic.html.includes('<h1'), 'Estilo com outlineLvl 0 / Título 1 deveria virar <h1>');
    assert.ok(parsedSynthetic.html.includes('data-page-break-before="true"'), 'pageBreakBefore deveria ser preservado');
    assert.ok(
      parsedSynthetic.html.includes('text-indent:'),
      'Herança via basedOn deveria propagar recuo de primeira linha'
    );
    assert.ok(parsedSynthetic.documentModel.tocEntries.length >= 1);
  });

  it('19. pmTextMapper mantém alinhamento exato 1:1 sem cruzar fronteira </p><p> e gera assinatura determinística', () => {
    const schema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: { group: 'block', content: 'inline*' },
        text: { group: 'inline' },
      },
    });
    const doc = schema.node('doc', null, [
      schema.node('paragraph', null, [schema.text('Ele correu rapidamente')]),
      schema.node('paragraph', null, [schema.text('rapidamente pela escada')]),
    ]);

    const mapping = buildPmTextMapping(doc);
    assert.equal(mapping.text, 'Ele correu rapidamente\nrapidamente pela escada');

    const firstIdx = mapping.text.indexOf('rapidamente');
    const firstEnd = firstIdx + 'rapidamente'.length;
    const range1 = mapping.toPmRange(firstIdx, firstEnd);
    assert.ok(range1 !== null);
    assert.equal(doc.textBetween(range1.from, range1.to), 'rapidamente');

    const secondIdx = mapping.text.indexOf('rapidamente', firstEnd);
    const secondEnd = secondIdx + 'rapidamente'.length;
    const range2 = mapping.toPmRange(secondIdx, secondEnd);
    assert.ok(range2 !== null);
    assert.equal(doc.textBetween(range2.from, range2.to), 'rapidamente');
    assert.ok(range2.from > range1.to, 'Segunda ocorrência deve começar após fronteira </p><p>');

    const sigA = computeTextSignature(mapping.text);
    const sigB = computeTextSignature(mapping.text);
    assert.equal(sigA, sigB);
    assert.notEqual(sigA, computeTextSignature(mapping.text + '!'));
  });

  it('20. OOXML parser preserva docDefaults, rStyle, overrides val="0", letter-spacing, hanging indent e cabeçalho rico', async () => {
    const zip = new JSZip();
    zip.file(
      'word/styles.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:docDefaults>
          <w:rPrDefault>
            <w:rPr>
              <w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/>
              <w:sz w:val="22"/>
            </w:rPr>
          </w:rPrDefault>
          <w:pPrDefault>
            <w:pPr>
              <w:spacing w:line="300" w:lineRule="auto" w:after="160"/>
            </w:pPr>
          </w:pPrDefault>
        </w:docDefaults>
        <w:style w:type="paragraph" w:styleId="CitaStrong">
          <w:name w:val="CitaStrong"/>
          <w:rPr><w:b/><w:i/></w:rPr>
        </w:style>
        <w:style w:type="character" w:styleId="DestaqueCiano">
          <w:name w:val="DestaqueCiano"/>
          <w:rPr><w:color w:val="1D4ED8"/><w:spacing w:val="20"/></w:rPr>
        </w:style>
      </w:styles>`
    );
    zip.file(
      'word/header1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:p>
          <w:pPr><w:jc w:val="right"/></w:pPr>
          <w:r><w:t>Livro Teste — </w:t></w:r>
          <w:r><w:instrText> PAGE </w:instrText></w:r>
        </w:p>
      </w:hdr>`
    );
    zip.file(
      'word/_rels/document.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rIdHdr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
      </Relationships>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <w:body>
          <w:p>
            <w:pPr>
              <w:pStyle w:val="CitaStrong"/>
              <w:ind w:left="720" w:hanging="360"/>
              <w:spacing w:line="280" w:lineRule="exact"/>
            </w:pPr>
            <w:r>
              <w:rPr><w:rStyle w:val="DestaqueCiano"/><w:b w:val="0"/></w:rPr>
              <w:t>Sem negrito explícito e com rStyle</w:t>
            </w:r>
          </w:p>
          <w:sectPr>
            <w:headerReference w:type="default" r:id="rIdHdr1"/>
            <w:pgSz w:w="11906" w:h="16838"/>
            <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
          </w:sectPr>
        </w:body>
      </w:document>`
    );

    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const parsed = await parseDocxPackage(buf, 'FidelidadeWord.docx');

    assert.equal(parsed.documentModel.preserveOriginalFormatting, true);
    assert.equal(parsed.documentModel.docDefaults?.fontFamily, 'Georgia');
    assert.equal(parsed.documentModel.docDefaults?.fontSizePt, 11);
    assert.ok(parsed.html.includes('14pt'), 'lineRule="exact" com 280 twips deveria gerar line-height exato em pt');
    assert.ok(parsed.html.includes('text-indent: -'), 'hanging indent deveria preservar recuo deslocado negativo');
    assert.ok(parsed.html.includes('#1D4ED8'), 'rStyle deveria propagar cor #1D4ED8');
    assert.ok(parsed.html.includes('letter-spacing: 1pt'), 'w:spacing 20 twips deveria gerar letter-spacing: 1pt');
    assert.equal(parsed.html.includes('<strong>'), false, 'w:b w:val="0" deve anular negrito herdado');
    assert.ok(/<em>(?:<[^>]+>)*Sem negrito explícito/.test(parsed.html), 'Itálico herdado deve permanecer ativo');
    assert.ok(parsed.documentModel.sections[0]?.header.defaultHtml?.includes('{PAGE}'), 'Header rico deve preservar campo {PAGE}');
  });

  it('21. Importação de HTML do Google Docs ativa preserveOriginalFormatting e preserva tipografia limpa', async () => {
    const htmlContent =
      '<html><body><p style="font-family: Georgia; font-size: 12pt;">Texto importado do Google Docs.</p></body></html>';
    const file = new File([htmlContent], 'ManuscritoGoogleDocs.html', { type: 'text/html' });
    const res = await importGoogleDocsExportFile(file);
    assert.equal(res.detectedFormat, 'html');
    assert.equal(res.documentModel?.preserveOriginalFormatting, true);
    assert.equal(res.documentModel?.sourceFormat, 'google-docs');
    assert.ok(res.html.includes('Georgia'));
  });

  it('22. Tema Grafite Editorial é padrão global, independente da folha branca, com persistência SQLite', async () => {
    assert.equal(DEFAULT_SETTINGS.uiTheme, 'graphite');
    assert.equal(DEFAULT_SETTINGS.pageAppearance, 'white');

    const db = await getDb();
    const original = getSettings(db);
    try {
      // Simula preferência não customizada legada -> deve migrar para graphite
      saveSettings(db, { ...original, uiTheme: 'liquid_glass', uiThemeCustomized: false });
      const migrated = getSettings(db);
      assert.equal(migrated.uiTheme, 'graphite');
      assert.equal(migrated.pageAppearance, 'white');

      // Simula escolha explícita do usuário -> deve ser preservada
      saveSettings(db, { ...migrated, uiTheme: 'midnight_blue', uiThemeCustomized: true });
      const persisted = getSettings(db);
      assert.equal(persisted.uiTheme, 'midnight_blue');
      assert.equal(persisted.uiThemeCustomized, true);
    } finally {
      saveSettings(db, original);
    }
  });

  it('23. Sistema de imagens: conversões cm/px/EMU e serialização estruturada de atributos', () => {
    const px = cmToPx(10);
    assert.ok(Math.abs(px - 378) <= 2, `10cm deveria ser ~378px, obteve ${px}`);
    assert.ok(Math.abs(pxToCm(px) - 10) <= 0.1);
    const emu = pxToEmu(300);
    assert.ok(Math.abs(emuToPx(emu) - 300) <= 1);

    const model = buildDefaultImageModel({
      src: '/api/media/proj-1/mapa.png',
      widthPx: 420,
      heightPx: 260,
      wrapMode: 'square',
      alignment: 'right',
      altText: 'Mapa do continente',
      caption: 'Figura 1 — Mapa de Eldoria',
      rotationDeg: 15,
      distLeftPx: 14,
      distRightPx: 0,
      moveWithText: true,
      allowOverlap: false,
    });
    const html = serializeImageToHtml(model);
    assert.ok(html.includes('data-img-wrap="square"'));
    assert.ok(html.includes('width="420"'));
    assert.ok(html.includes('height="260"'));
    assert.ok(html.includes('data-img-align="right"'));
    assert.ok(html.includes('data-img-rot="15"'));
    assert.ok(html.includes('data-img-caption="Figura 1 — Mapa de Eldoria"'));
    assert.ok(html.includes('alt="Mapa do continente"'));
  });

  it('24. OOXML preserva imagens inline, flutuantes (wp:anchor, wrapSquare, behindDoc, rotação, recorte) e imagens no cabeçalho sem limite de 28px', async () => {
    // 1x1 PNG mínimo válido em base64
    const tinyPngB64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const tinyPngBuf = Buffer.from(tinyPngB64, 'base64');

    const zip = new JSZip();
    zip.file('word/media/image1.png', tinyPngBuf);
    zip.file('word/media/logo.png', tinyPngBuf);
    zip.file(
      'word/_rels/document.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>
        <Relationship Id="rIdHdr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
      </Relationships>`
    );
    zip.file(
      'word/_rels/header1.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>
      </Relationships>`
    );
    zip.file(
      'word/header1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
             xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
             xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
             xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <w:p>
          <w:r>
            <w:drawing>
              <wp:inline>
                <wp:extent cx="952500" cy="571500"/>
                <wp:docPr id="2" name="Logo" descr="Selo Editorial"/>
                <a:graphic><a:graphicData><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:blipFill><a:blip r:embed="rIdLogo"/></pic:blipFill></pic:pic></a:graphicData></a:graphic>
              </wp:inline>
            </w:drawing>
          </w:r>
        </w:p>
      </w:hdr>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
                  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
                  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <w:body>
          <w:p>
            <w:r>
              <w:drawing>
                <wp:anchor behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1" distT="114300" distB="114300" distL="152400" distR="152400">
                  <wp:positionH relativeFrom="margin"><wp:align>right</wp:align></wp:positionH>
                  <wp:positionV relativeFrom="paragraph"><wp:posOffset>95250</wp:posOffset></wp:positionV>
                  <wp:extent cx="3810000" cy="2286000"/>
                  <wp:wrapSquare wrapText="bothSides"/>
                  <wp:docPr id="1" name="Mapa" descr="Mapa Antigo do Reino"/>
                  <a:graphic>
                    <a:graphicData>
                      <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
                        <pic:blipFill>
                          <a:blip r:embed="rIdImg1"/>
                          <a:srcRect l="10000" t="5000" r="10000" b="5000"/>
                        </pic:blipFill>
                        <pic:spPr>
                          <a:xfrm rot="5400000"/>
                        </pic:spPr>
                      </pic:pic>
                    </a:graphicData>
                  </a:graphic>
                </wp:anchor>
              </w:drawing>
            </w:r>
            <w:r><w:t>Parágrafo ao lado da imagem ancorada.</w:t></w:r>
          </w:p>
          <w:sectPr>
            <w:headerReference w:type="default" r:id="rIdHdr1"/>
            <w:pgSz w:w="11906" w:h="16838"/>
            <w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708"/>
          </w:sectPr>
        </w:body>
      </w:document>`
    );

    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const parsed = await parseDocxPackage(buf, 'ImagensFidelidade.docx');

    // Dimensão real preservada: 3810000 EMU = 400px, 2286000 EMU = 240px (sem corte artificial de 28px!)
    assert.ok(parsed.documentModel.images && parsed.documentModel.images.length >= 1);
    const imgModel = parsed.documentModel.images[0];
    assert.equal(imgModel.widthPx, 400);
    assert.equal(imgModel.heightPx, 240);
    assert.equal(imgModel.wrapMode, 'square');
    assert.equal(imgModel.alignment, 'right');
    assert.equal(imgModel.rotationDeg, 90);
    assert.equal(imgModel.altText, 'Mapa Antigo do Reino');
    assert.equal(imgModel.allowOverlap, true);
    assert.ok(imgModel.crop && imgModel.crop.left === 10 && imgModel.crop.top === 5);

    assert.ok(parsed.html.includes('data-img-wrap="square"'));
    assert.ok(parsed.html.includes('width="400"'));
    assert.ok(!parsed.html.includes('max-height:28px'), 'Não deve limitar imagens a 28px');

    const hdrHtml = parsed.documentModel.sections[0]?.header.defaultHtml || '';
    assert.ok(hdrHtml.includes('<img'), 'Cabeçalho deve preservar imagem');
    assert.ok(!hdrHtml.includes('max-height:28px'), 'Cabeçalho não deve impor max-height:28px');
    assert.ok(hdrHtml.includes('height:60px') || hdrHtml.includes('width:100px'));

    // Roundtrip exportação DOCX mantendo imagem flutuante
    const proj: Project = {
      id: 'p-img',
      name: 'Teste Imagem',
      genre: 'Ficção',
      synopsis: '',
      tags: [],
      status: 'drafting',
      wordGoal: 10000,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const chImg: Chapter = {
      id: 'c-img',
      volumeId: 'v-1',
      projectId: 'p-img',
      title: 'Cap Img',
      sortOrder: 0,
      contentHtml: parsed.html,
      contentText: 'Parágrafo ao lado da imagem ancorada.',
      wordCount: 6,
      documentModel: parsed.documentModel,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const expCfg: ExportConfig = {
      format: 'docx',
      scope: 'chapter',
      pageSize: 'A4',
      marginMm: { top: 25, bottom: 25, left: 25, right: 25 },
      fontFamily: 'Georgia',
      fontSizePt: 11,
      lineHeight: 1.5,
      firstLineIndentCm: 0,
      includeTableOfContents: false,
      includePageNumbers: false,
      startChaptersOnNewPage: false,
      headerText: '',
      footerText: '',
    };
    const exportedBuf = await buildFaithfulDocxBuffer(proj, [chImg], expCfg);
    const reParsed = await parseDocxPackage(exportedBuf, 'Exportado.docx');
    assert.ok(reParsed.documentModel.images && reParsed.documentModel.images.length >= 1);
    assert.equal(reParsed.documentModel.images[0].widthPx, 400);
    assert.equal(reParsed.documentModel.images[0].wrapMode, 'square');
  });

  it('25. Sumário: páginas reais, atualização somente dos números vs atualização inteira e preservação de sumário importado', () => {
    const initialEntries: TableOfContentsEntry[] = [
      { id: 't1', title: 'Prólogo — A Névoa', level: 1, pageNumber: 1, pageLabel: '1', anchorId: 'h-prologo' },
      { id: 't2', title: 'Capítulo 1 — O Portão', level: 1, pageNumber: 4, pageLabel: '4', anchorId: 'h-cap1' },
      { id: 't3', title: 'Cena da Taverna', level: 2, pageNumber: 6, pageLabel: '6', anchorId: 'h-taverna' },
    ];
    const tocHtml = renderTocAsHtml(initialEntries, { ...DEFAULT_TOC_STYLE, leaderStyle: 'dotted' });
    const fullHtml = `${tocHtml}<h1>Prólogo — A Névoa</h1><p>Texto.</p><h1>Capítulo 1 — O Portão</h1><h2>Cena da Taverna</h2>`;
    assert.equal(hasTocInHtml(fullHtml), true);

    // Simula deslocamento real de páginas após edição (pág 1 -> 2, pág 4 -> 7, pág 6 -> 11)
    const updatedEntries: TableOfContentsEntry[] = [
      { id: 't1', title: 'Prólogo — A Névoa', level: 1, pageNumber: 2, pageLabel: '2', anchorId: 'h-prologo' },
      { id: 't2', title: 'Capítulo 1 — O Portão', level: 1, pageNumber: 7, pageLabel: '7', anchorId: 'h-cap1' },
      { id: 't3', title: 'Cena da Taverna', level: 2, pageNumber: 11, pageLabel: '11', anchorId: 'h-taverna' },
      { id: 't4', title: 'Capítulo 2 — A Torre', level: 1, pageNumber: 15, pageLabel: '15', anchorId: 'h-cap2' },
    ];

    // Opção 1: atualizar SOMENTE os números das páginas (mantém as 3 entradas originais, atualiza páginas)
    const pagesOnlyRes = updateTocPageNumbersOnlyInHtml(fullHtml, updatedEntries);
    assert.equal(pagesOnlyRes.updatedCount, 3);
    assert.ok(pagesOnlyRes.html.includes('data-toc-page="7"'));
    assert.ok(pagesOnlyRes.html.includes('data-toc-page="11"'));
    assert.equal(pagesOnlyRes.html.includes('Capítulo 2 — A Torre'), false, 'Não deve adicionar novas entradas no modo somente páginas');

    // Opção 2: atualizar o sumário INTEIRO (reconstrói incluindo Capítulo 2 e novo estilo)
    const fullUpdatedRes = updateEntireTocInHtml(fullHtml, updatedEntries, {
      ...DEFAULT_TOC_STYLE,
      leaderStyle: 'dashed',
    });
    assert.equal(fullUpdatedRes.replacedExisting, true);
    assert.ok(fullUpdatedRes.html.includes('Capítulo 2 — A Torre'));
    assert.ok(fullUpdatedRes.html.includes('data-toc-page="15"'));
    assert.ok(fullUpdatedRes.html.includes('data-toc-leader="dashed"'));
  });

  it('26. Cabeçalhos e rodapés sem borda artificial, páginas pares/ímpares/primeira e campos dinâmicos', () => {
    const sec = createDefaultSectionConfig(DEFAULT_SETTINGS, 0);
    sec.differentFirstPage = true;
    sec.differentOddEven = true;
    sec.header.firstPageText = '';
    sec.header.defaultText = '{BOOK} — {PAGE}/{NUMPAGES}';
    sec.header.evenPageText = '{CHAPTER} (Seção {SECTIONPAGES})';
    sec.header.hasBorderBottom = false;
    sec.footer.hasBorderTop = false;

    const p1 = resolveHeaderFooterForPage({
      section: sec,
      pageNumberInSection: 1,
      globalPageNumber: 1,
      totalPages: 12,
      sectionPages: 6,
      bookTitle: 'Sombras do Norte',
      chapterTitle: 'Capítulo I',
    });
    assert.equal(p1.headerText, '', 'Primeira página diferente com cabeçalho vazio não deve herdar o padrão');

    const p2 = resolveHeaderFooterForPage({
      section: sec,
      pageNumberInSection: 2,
      globalPageNumber: 2,
      totalPages: 12,
      sectionPages: 6,
      bookTitle: 'Sombras do Norte',
      chapterTitle: 'Capítulo I',
    });
    assert.equal(p2.headerText, 'Capítulo I (Seção 6)');

    const p3 = resolveHeaderFooterForPage({
      section: sec,
      pageNumberInSection: 3,
      globalPageNumber: 3,
      totalPages: 12,
      sectionPages: 6,
      bookTitle: 'Sombras do Norte',
      chapterTitle: 'Capítulo I',
    });
    assert.equal(p3.headerText, 'Sombras do Norte — 3/12');
    assert.equal(sec.header.hasBorderBottom, false);
    assert.equal(sec.footer.hasBorderTop, false);
  });

  it('27. Espaçamento de linhas e parágrafos (exact, atLeast, auto, before, after, beforeLines) preservado no roundtrip DOCX', async () => {
    const zip = new JSZip();
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p>
            <w:pPr><w:spacing w:before="240" w:after="160" w:line="320" w:lineRule="exact"/></w:pPr>
            <w:r><w:t>Parágrafo com entrelinha exata de 16pt.</w:t></w:r>
          </w:p>
          <w:p>
            <w:pPr><w:spacing w:beforeLines="100" w:afterLines="50" w:line="300" w:lineRule="atLeast"/></w:pPr>
            <w:r><w:t>Parágrafo com entrelinha pelo menos 15pt.</w:t></w:r>
          </w:p>
          <w:sectPr>
            <w:pgSz w:w="11906" w:h="16838"/>
            <w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417"/>
          </w:sectPr>
        </w:body>
      </w:document>`
    );

    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const parsed = await parseDocxPackage(buf, 'Espacamento.docx');
    assert.ok(parsed.html.includes('data-line-rule="exact"'));
    assert.ok(parsed.html.includes('line-height: 16pt'));
    assert.ok(parsed.html.includes('margin-top: 12pt'));
    assert.ok(parsed.html.includes('margin-bottom: 8pt'));
    assert.ok(parsed.html.includes('data-line-rule="atLeast"'));
    assert.ok(parsed.html.includes('line-height: 15pt'));
  });

  it('28. Quebras de página sem duplicação de margens, sem quebra dupla e sem espaços fantasmas no topo da página', async () => {
    // 1. OOXML com parágrafo contendo <w:br w:type="page"/> isolado + próximo parágrafo com pageBreakBefore
    const zip = new JSZip();
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:r><w:t>Página 1.</w:t></w:r></w:p>
          <w:p><w:r><w:br w:type="page"/></w:r></w:p>
          <w:p><w:r><w:t>Página 2 sem parágrafo fantasma vazio.</w:t></w:r></w:p>
          <w:sectPr>
            <w:pgSz w:w="11906" w:h="16838"/>
            <w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417"/>
          </w:sectPr>
        </w:body>
      </w:document>`
    );
    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const parsed = await parseDocxPackage(buf, 'QuebraUnica.docx');
    const breakMatches = parsed.html.match(/data-section-break="page"/g) ?? [];
    assert.equal(breakMatches.length, 1, 'Quebra de página isolada deve gerar exatamente 1 quebra');
    assert.equal(parsed.html.includes('<p></p>'), false, 'Não deve gerar parágrafo vazio após quebra isolada');

    // 2. Motor de paginação: título com marginTop alto no início da nova página tem marginTop suprimido e quebras consecutivas avançam exatamente 1 página cada
    const layout = computeBreakLayoutPositions(
      [
        { kind: 'block', heightPx: 40, marginTopPx: 0, marginBottomPx: 12 },
        { kind: 'page_break', heightPx: 24 },
        { kind: 'block', heightPx: 36, marginTopPx: 32, marginBottomPx: 14, isHeading: true }, // Título no topo da página 2 -> marginTop suprimido!
        { kind: 'page_break', heightPx: 24 },
        { kind: 'page_break', heightPx: 24 }, // Quebra consecutiva explícita -> página 4
        { kind: 'block', heightPx: 30, marginTopPx: 18, marginBottomPx: 10 },
      ],
      760,
      80,
      80
    );
    assert.equal(layout.totalPages, 4, 'Deve gerar exatamente 4 páginas para 1 texto + 1 quebra + texto + 2 quebras consecutivas + texto');
    const byIdx = new Map(layout.placed.map((p) => [p.index, p]));
    assert.equal(byIdx.get(0)?.pageIndex, 0);
    assert.equal(byIdx.get(2)?.pageIndex, 1);
    assert.equal(byIdx.get(2)?.suppressedTopMargin, true, 'Bloco no topo da nova página deve suprimir marginTop');
    assert.equal(byIdx.get(2)?.topInPagePx, 80, 'Bloco no topo da nova página deve iniciar exatamente na margem superior (80px)');
    assert.equal(byIdx.get(5)?.pageIndex, 3);
    assert.equal(byIdx.get(5)?.suppressedTopMargin, true);
  });

  it('29. Detector de expressões repetidas (N-grams 2-5+ palavras), subsunção de sub-termos, agrupamento e sugestões contextuais', () => {
    const analyzer = new IncrementalManuscriptAnalyzer();
    const text = [
      'Os guardas já haviam fechado os portões quando a chuva caiu. Por um momento, ele não conseguia entender o motivo do silêncio.',
      'Ele olhou para ele com desconfiança e começou a caminhar pela avenida deserta onde não havia nada além de cinzas.',
      'Horas depois, percebeu que os outros já haviam partido. Por um momento, ficou imóvel porque não conseguia entender aquela traição.',
      'Novamente olhou para ele sem falar, e começou a caminhar rumo ao norte onde não havia nada para salvar.',
    ].join('\n');

    const res = analyzer.analyze({
      chapterId: 'ch-ngrams',
      text,
      settings: { ...DEFAULT_SETTINGS, repetitionScope: 'chapter' },
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });

    const groups = res.repetitionGroups ?? [];
    const normMap = new Map(groups.map((g) => [g.normalized, g]));

    for (const expectedExpr of [
      'já haviam',
      'por um momento',
      'não conseguia entender',
      'olhou para ele',
      'começou a caminhar',
      'não havia nada',
    ]) {
      const grp = normMap.get(expectedExpr);
      assert.ok(grp, `Deveria detectar expressão completa "${expectedExpr}". Detectados: ${[...normMap.keys()].join(', ')}`);
      assert.equal(grp.isPhrase, true);
      assert.equal(grp.count, 2);
      assert.ok(grp.suggestions.length >= 1, `Expressão "${expectedExpr}" deveria ter sugestões contextuais`);
      assert.equal(grp.occurrences.length, 2);
      assert.ok(grp.occurrences[0].context.length > 5);
    }

    // Subsunção: "haviam" NÃO deve ser acusado separadamente quando todas as ocorrências pertencem a "já haviam"
    assert.equal(
      normMap.has('haviam'),
      false,
      'Palavra isolada "haviam" deve ser subsumida pela expressão "já haviam"'
    );

    // Ignorar grupo suprime todas as ocorrências daquela expressão
    const resIgnoredGroup = analyzer.analyze({
      chapterId: 'ch-ngrams-ign',
      text,
      settings: { ...DEFAULT_SETTINGS, repetitionScope: 'chapter' },
      personalWords: [],
      ignoredRuleKeys: ['rep-group:já haviam'],
      habits: [],
      spellChecker: sharedSpell,
    });
    assert.equal(
      (resIgnoredGroup.repetitionGroups ?? []).some((g) => g.normalized === 'já haviam'),
      false,
      'Ignorar grupo deve remover "já haviam" dos alertas'
    );
  });

  it('30. OOXML lê o documento inteiro sem omitir texto em w:ins, w:sdt, w:customXml, mc:AlternateContent ou caixas de texto (w:txbxContent)', async () => {
    const zip = new JSZip();
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
                  xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">
        <w:body>
          <w:p>
            <w:r><w:t>Início do livro. </w:t></w:r>
            <w:ins w:id="1" w:author="Autor"><w:r><w:t>Trecho revisado em controle de alterações.</w:t></w:r></w:ins>
            <w:del w:id="2" w:author="Autor"><w:r><w:delText>Texto removido que não deve aparecer.</w:delText></w:r></w:del>
          </w:p>
          <w:customXml w:element="capitulo">
            <w:p><w:r><w:t>Parágrafo dentro de customXml preservado integralmente.</w:t></w:r></w:p>
          </w:customXml>
          <w:p>
            <w:r>
              <mc:AlternateContent>
                <mc:Choice Requires="wps">
                  <w:drawing>
                    <w:txbxContent>
                      <w:p><w:r><w:t>Epígrafe em caixa de texto preservada.</w:t></w:r></w:p>
                    </w:txbxContent>
                  </w:drawing>
                </mc:Choice>
              </mc:AlternateContent>
            </w:r>
          </w:p>
          <w:p><w:r><w:t>Final do documento inteiro lido com sucesso.</w:t></w:r></w:p>
          <w:sectPr>
            <w:pgSz w:w="11906" w:h="16838"/>
            <w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417"/>
          </w:sectPr>
        </w:body>
      </w:document>`
    );

    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const parsed = await parseDocxPackage(buf, 'LivroCompleto.docx');
    assert.ok(parsed.html.includes('Início do livro.'));
    assert.ok(parsed.html.includes('Trecho revisado em controle de alterações.'));
    assert.equal(parsed.html.includes('Texto removido que não deve aparecer.'), false);
    assert.ok(parsed.html.includes('Parágrafo dentro de customXml preservado integralmente.'));
    assert.ok(parsed.html.includes('Epígrafe em caixa de texto preservada.'));
    assert.ok(parsed.html.includes('Final do documento inteiro lido com sucesso.'));
  });

  it('31. OOXML resolve theme1.xml, evita duplicação do campo PAGE (sem bug 111/21), preserva borda esquerda no cabeçalho e separa título/página no Sumário por w:tab', async () => {
    const zip = new JSZip();
    zip.file(
      'word/theme/theme1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="TemaEditorial">
        <a:themeElements>
          <a:clrScheme name="Editorial">
            <a:dk1><a:srgbClr val="111827"/></a:dk1>
            <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
            <a:accent1><a:srgbClr val="4472C4"/></a:accent1>
          </a:clrScheme>
          <a:fontScheme name="EditorialFonts">
            <a:majorFont><a:latin typeface="Comfortaa"/></a:majorFont>
            <a:minorFont><a:latin typeface="Georgia"/></a:minorFont>
          </a:fontScheme>
        </a:themeElements>
      </a:theme>`
    );
    zip.file(
      'word/styles.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
          <w:name w:val="Normal"/>
          <w:rPr><w:rFonts w:asciiTheme="minorHAnsi"/><w:sz w:val="22"/></w:rPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="TOC1">
          <w:name w:val="toc 1"/>
          <w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9000"/></w:tabs></w:pPr>
        </w:style>
      </w:styles>`
    );
    zip.file(
      'word/header1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:p>
          <w:pPr>
            <w:pBdr><w:left w:val="single" w:sz="12" w:space="6" w:themeColor="accent1"/></w:pBdr>
          </w:pPr>
          <w:r><w:rPr><w:rFonts w:asciiTheme="majorHAnsi"/></w:rPr><w:t>Shelter Blue</w:t></w:r>
        </w:p>
      </w:hdr>`
    );
    zip.file(
      'word/footer1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:p>
          <w:pPr><w:jc w:val="right"/></w:pPr>
          <w:r><w:rPr><w:color w:themeColor="accent1"/></w:rPr><w:t>Página | </w:t></w:r>
          <w:r><w:fldChar w:fldCharType="begin"/></w:r>
          <w:r><w:instrText> PAGE </w:instrText></w:r>
          <w:r><w:fldChar w:fldCharType="separate"/></w:r>
          <w:r><w:t>11</w:t></w:r>
          <w:r><w:fldChar w:fldCharType="end"/></w:r>
        </w:p>
      </w:ftr>`
    );
    zip.file(
      'word/_rels/document.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rIdH1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
        <Relationship Id="rIdF1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
      </Relationships>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
                  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <w:body>
          <w:p>
            <w:pPr><w:pStyle w:val="TOC1"/></w:pPr>
            <w:r><w:t>Capítulo 1</w:t></w:r>
            <w:r><w:tab/></w:r>
            <w:r><w:t>8</w:t></w:r>
          </w:p>
          <w:p>
            <w:r><w:t>Corpo sem espaçamento artificial extra.</w:t></w:r>
          </w:p>
          <w:sectPr>
            <w:headerReference w:type="default" r:id="rIdH1"/>
            <w:footerReference w:type="default" r:id="rIdF1"/>
            <w:pgSz w:w="11906" w:h="16838"/>
            <w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417"/>
          </w:sectPr>
        </w:body>
      </w:document>`
    );

    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const parsed = await parseDocxPackage(buf, 'TemaFiel.docx');
    const sec = parsed.documentModel.sections[0];

    // Theme font & default 0pt paragraph spacing
    assert.equal(parsed.documentModel.docDefaults?.fontFamily, 'Georgia');
    assert.equal(parsed.documentModel.docDefaults?.spaceAfterPt, 0);

    // Header keeps left alignment, left blue border from theme accent1, and majorFont Comfortaa
    assert.equal(sec.header.alignment, 'left');
    assert.ok(sec.header.defaultHtml?.includes('border-left:'), 'Cabeçalho deve preservar borda vertical esquerda');
    assert.ok(/#4472c4/i.test(sec.header.defaultHtml || ''), 'Cabeçalho deve resolver accent1 do theme1.xml');
    assert.ok(sec.header.defaultHtml?.includes('Comfortaa'), 'Cabeçalho deve resolver majorHAnsi do theme1.xml');

    // Footer emits {PAGE} exactly once and ignores cached Word digits "11" (no "111" bug!)
    assert.ok(sec.footer.defaultHtml?.includes('{PAGE}'), 'Rodapé deve conter {PAGE}');
    const footerPlainFromHtml = (sec.footer.defaultHtml || '').replace(/<[^>]+>/g, '');
    assert.equal(footerPlainFromHtml.includes('11'), false, 'Rodapé não deve concatenar dígitos em cache do campo PAGE');
    assert.equal(sec.footer.defaultText.includes('11'), false, 'Texto do rodapé não deve concatenar dígitos em cache do campo PAGE');
    assert.equal(sec.footer.alignment, 'right');

    // TOC entry cleanly splits "Capítulo 1" and "8" (never "Capítulo 18")
    assert.ok(parsed.html.includes('data-toc-title="Capítulo 1"'));
    assert.ok(parsed.html.includes('data-toc-page="8"'));
    assert.equal(parsed.html.includes('Capítulo 18'), false);
  });

  it('32. Detector de repetições captura frases longas (7+ palavras) e hover destaca a expressão inteira ao passar sobre qualquer palavra dela', () => {
    const analyzer = new IncrementalManuscriptAnalyzer();
    const text =
      'Naquela tarde chuvosa, o vento frio soprava forte contra as janelas antigas da torre. ' +
      'Ele observou o horizonte cinzento e percebeu que já haviam partido sem deixar rastros. ' +
      'Poucos minutos depois, o vento frio soprava forte contra as janelas antigas da torre novamente, ' +
      'lembrando que os viajantes já haviam cruzado a ponte.';

    const res = analyzer.analyze({
      chapterId: 'ch-long-phrase',
      text,
      settings: { ...DEFAULT_SETTINGS, repetitionScope: 'nearbyParagraphs' },
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });

    const groups = res.repetitionGroups ?? [];
    const longGrp = groups.find((g) => g.ngramSize >= 7);
    assert.ok(longGrp, 'Deve detectar frase longa repetida com 7+ palavras');
    assert.ok(
      longGrp!.normalized.includes('vento frio soprava forte contra as janelas antigas da torre'),
      `Esperava frase longa completa, obteve "${longGrp?.normalized}"`
    );

    const shortGrp = groups.find((g) => g.normalized === 'já haviam');
    assert.ok(shortGrp, 'Deve continuar detectando expressões curtas como "já haviam"');

    // Hover sobre "já" (stopword) dentro de "já haviam" deve destacar ambas as ocorrências da expressão inteira!
    const jaOffset = text.indexOf('já haviam') + 1;
    const hoverPhrase = detectHoverRepetitionAtOffset({
      text,
      offset: jaOffset,
      scope: 'page',
      analysis: res,
    });
    assert.ok(hoverPhrase !== null, 'Hover em palavra dentro de expressão repetida deve ativar destaque');
    assert.equal(hoverPhrase!.normalized, 'já haviam');
    assert.equal(hoverPhrase!.occurrences.length, 2);
  });

  it('33. Capa inicial em DOCX não gera página branca anterior nem parágrafo vazio antes da imagem', async () => {
    const tinyPngB64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const zip = new JSZip();
    zip.file('word/media/cover.png', Buffer.from(tinyPngB64, 'base64'));
    zip.file(
      'word/_rels/document.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rIdCover" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/cover.png"/>
      </Relationships>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
                  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
                  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <w:body>
          <w:p><w:r><w:t></w:t></w:r></w:p>
          <w:p>
            <w:r>
              <w:drawing>
                <wp:anchor behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">
                  <wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH>
                  <wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV>
                  <wp:extent cx="7562850" cy="10695940"/>
                  <wp:wrapNone/>
                  <wp:docPr id="1" name="Capa"/>
                  <a:graphic><a:graphicData><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:blipFill><a:blip r:embed="rIdCover"/></pic:blipFill></pic:pic></a:graphicData></a:graphic>
                </wp:anchor>
              </w:drawing>
            </w:r>
          </w:p>
          <w:p><w:r><w:br w:type="page"/></w:r></w:p>
          <w:p><w:r><w:t>Prólogo</w:t></w:r></w:p>
          <w:sectPr>
            <w:pgSz w:w="11906" w:h="16838"/>
            <w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417"/>
          </w:sectPr>
        </w:body>
      </w:document>`
    );
    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const parsed = await parseDocxPackage(buf, 'ComCapa.docx');
    const trimmed = parsed.html.trimStart();
    assert.ok(
      trimmed.startsWith('<img '),
      `HTML com capa inicial deve começar direto em <img> sem <p> vazio antes, obteve: ${trimmed.slice(0, 80)}`
    );
  });

  it('34. Sumário/Índice exclui o próprio título "Índice" / "Sumário" e permite remoção limpa', () => {
    assert.equal(isTocTitleHeading('Índice'), true);
    assert.equal(isTocTitleHeading('Índice:'), true);
    assert.equal(isTocTitleHeading('Sumário'), true);
    assert.equal(isTocTitleHeading('Capítulo 1'), false);

    const html =
      '<h1>Índice:</h1>' +
      '<h1>Prólogo</h1><p>Texto inicial.</p>' +
      '<h1>Capítulo 1</h1><h2>Estarei esperando por você</h2><p>Corpo.</p>';
    const entries = extractTocFromHtml(html);
    assert.equal(entries.some((e) => /índice|sumário/i.test(e.title)), false);
    assert.equal(entries.length, 3);
    assert.equal(entries[0].title, 'Prólogo');

    const withToc = renderTocAsHtml(entries, DEFAULT_TOC_STYLE) + html;
    assert.equal(hasTocInHtml(withToc), true);
    const cleaned = removeTocFromHtml(withToc);
    assert.equal(hasTocInHtml(cleaned), false);
  });

  it('35. Regra de concordância pt-BR não sugere falso positivo "as controlavas" para pronome oblíquo + verbo', () => {
    const analyzer = new IncrementalManuscriptAnalyzer();
    const text =
      'Ele não sabia quem as controlava nas sombras, mas sentia que os observava de longe. ' +
      'Contudo, os menino estavam cansados após a viagem.';
    const res = analyzer.analyze({
      chapterId: 'ch-clitic-ptbr',
      text,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });

    const badControlava = res.grammarIssues.find((g) => /controlava/i.test(g.excerpt) || /controlavas/i.test(g.suggestion));
    const badObservava = res.grammarIssues.find((g) => /observava/i.test(g.excerpt) || /observavas/i.test(g.suggestion));
    assert.equal(badControlava, undefined, 'Não deve sugerir "as controlavas"');
    assert.equal(badObservava, undefined, 'Não deve sugerir "os observavas"');

    const realAgreementError = res.grammarIssues.find((g) => /os menino/i.test(g.excerpt));
    assert.ok(realAgreementError, 'Deve continuar detectando erro real de concordância ("os menino")');
  });

  it('36. Reconhecimento de diálogos por travessão (—) permite desabilitar repetições e advérbios nas falas', () => {
    assert.equal(isDialogueParagraph('— Sim, eu realmente quero isso.'), true);
    assert.equal(isDialogueParagraph('   — Vamos embora agora.'), true);
    assert.equal(isDialogueParagraph('Ele caminhou lentamente até a porta.'), false);

    const analyzer = new IncrementalManuscriptAnalyzer();
    const text = [
      '— Sinceramente, espada brilhante e espada brilhante rapidamente.',
      '— Sinceramente, espada brilhante novamente e rapidamente.',
      'Na narração, o guerreiro caminhou lentamente pela estrada vazia.',
    ].join('\n');

    const withDialogueChecked = analyzer.analyze({
      chapterId: 'ch-dlg-on',
      text,
      settings: {
        ...DEFAULT_SETTINGS,
        ignoreRepetitionsInDialogue: false,
        ignoreAdverbsInDialogue: false,
      },
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });
    assert.ok(
      withDialogueChecked.adverbs.some((a) => a.word.toLowerCase() === 'rapidamente'),
      'Com opções desativadas, advérbios no diálogo devem ser sinalizados'
    );
    assert.ok(
      withDialogueChecked.repetitions.some((r) => /espada/i.test(r.word)),
      'Com opções desativadas, repetições no diálogo devem ser sinalizadas'
    );

    const withDialogueIgnored = analyzer.analyze({
      chapterId: 'ch-dlg-off',
      text,
      settings: {
        ...DEFAULT_SETTINGS,
        ignoreRepetitionsInDialogue: true,
        ignoreAdverbsInDialogue: true,
      },
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });
    assert.equal(
      withDialogueIgnored.adverbs.some((a) => a.word.toLowerCase() === 'rapidamente'),
      false,
      'Com ignoreAdverbsInDialogue=true, advérbios em diálogos com travessão devem ser ignorados'
    );
    assert.ok(
      withDialogueIgnored.adverbs.some((a) => a.word.toLowerCase() === 'lentamente'),
      'Advérbios fora de diálogos (narração) devem continuar sendo detectados'
    );
    assert.equal(
      withDialogueIgnored.repetitions.some((r) => /espada/i.test(r.word)),
      false,
      'Com ignoreRepetitionsInDialogue=true, repetições em diálogos com travessão devem ser ignoradas'
    );
  });

  it('37. Gerenciamento de pasta de salvamento por história cria arquivos na pasta padrão do app e em pasta personalizada', async () => {
    const db = await getDb();
    const customDir = path.join(getDefaultStoriesDir(), '_test_custom_story_' + Date.now());
    const created = createProjectWithTemplate(db, {
      name: 'Teste Pasta História',
      genre: 'Fantasia',
      synopsis: 'Teste de armazenamento por obra',
      wordGoal: 40000,
      template: 'blank',
      structureType: 'single_volume',
      storagePath: '',
    });

    let defaultDir = '';
    try {
      const bundle = getProjectBundle(db, created.project.id);
      assert.ok(bundle);
      assert.equal(bundle!.project.structureType, 'single_volume');

      const defaultSync = syncProjectToStorageFolder(db, created.project.id);
      assert.ok(defaultSync);
      defaultDir = defaultSync!.syncedPath;
      assert.ok(fs.existsSync(path.join(defaultSync!.syncedPath, 'story.json')));
      assert.ok(defaultSync!.syncedPath.startsWith(getDefaultStoriesDir()));

      runSql(db, 'UPDATE projects SET storage_path = ? WHERE id = ?', [customDir, created.project.id]);
      const customSync = syncProjectToStorageFolder(db, created.project.id);
      assert.ok(customSync);
      assert.equal(path.resolve(customSync!.syncedPath), path.resolve(customDir));
      assert.ok(fs.existsSync(path.join(customDir, 'story.json')));
    } finally {
      runSql(db, 'DELETE FROM projects WHERE id = ?', [created.project.id]);
      if (defaultDir && fs.existsSync(defaultDir)) {
        fs.rmSync(defaultDir, { recursive: true, force: true });
      }
      if (fs.existsSync(customDir)) {
        fs.rmSync(customDir, { recursive: true, force: true });
      }
    }
  });

  it('38. Estrutura pronta para empacotamento executável Windows (.exe) está presente no projeto', () => {
    const root = process.cwd();
    for (const rel of [
      'electron/main.ts',
      'electron/preload.ts',
      'electron/tsconfig.json',
      'electron-builder.yml',
      'tsconfig.server.json',
      'scripts/build-windows.mjs',
      'build-windows.bat',
      'BUILD_WINDOWS.md',
      'build/icon.ico',
      'build/icon.png',
    ]) {
      assert.ok(fs.existsSync(path.join(root, rel)), `Arquivo esperado para build Windows ausente: ${rel}`);
    }
  });

  it('39. Teste A (Sumário — Hierarquia): H1–H6 e parágrafo com outlineLevel preservam níveis, ordem e recuos sem incluir corpo comum ou título do sumário', () => {
    const html = [
      '<h1 data-toc-heading="true">Sumário</h1>',
      '<p>Parágrafo introdutório comum que não deve entrar no sumário.</p>',
      '<h1 id="h1-ato">Ato I — O Despertar</h1>',
      '<p><strong>Frase em negrito comum que também não deve virar título.</strong></p>',
      '<h2 id="h2-cena1">Cena 1: A Torre</h2>',
      '<h3 id="h3-sub1">Subseção 1.1</h3>',
      '<h3 id="h3-sub2">Subseção 1.2</h3>',
      '<h2 id="h2-cena2">Cena 2: O Porto</h2>',
      '<h3 id="h3-sub3">Subseção 2.1</h3>',
      '<h4 id="h4-det">Detalhe Arquitetônico</h4>',
      '<p data-outline-level="1" id="manual-toc">Apêndice Manual Nível 2</p>',
    ].join('');

    const entries = extractTocFromHtml(html);
    assert.equal(entries.length, 8, `Esperava 8 entradas hierárquicas, obteve ${entries.length}`);
    assert.deepEqual(
      entries.map((e) => [e.level, e.title]),
      [
        [1, 'Ato I — O Despertar'],
        [2, 'Cena 1: A Torre'],
        [3, 'Subseção 1.1'],
        [3, 'Subseção 1.2'],
        [2, 'Cena 2: O Porto'],
        [3, 'Subseção 2.1'],
        [4, 'Detalhe Arquitetônico'],
        [2, 'Apêndice Manual Nível 2'],
      ]
    );
    assert.equal(entries.some((e) => /introdutório|negrito|sumário/i.test(e.title)), false);

    const tocHtml = renderTocAsHtml(entries, { ...DEFAULT_TOC_STYLE, maxLevel: 4, indentPerLevelMm: 6 });
    const parsedBlock = parseTocBlockFromHtml(tocHtml);
    assert.ok(parsedBlock, 'renderTocAsHtml deve emitir bloco unificado parseável');
    assert.equal(parsedBlock!.entries.length, 8);
    assert.equal(parsedBlock!.entries[0].indentMm, 0);
    assert.equal(parsedBlock!.entries[1].indentMm, 6);
    assert.equal(parsedBlock!.entries[2].indentMm, 12);
    assert.equal(parsedBlock!.entries[6].indentMm, 18);
  });

  it('40. Teste B (Sumário — Paginação real): H1, H2 e H3 recebem números de página reais com quebras manuais, pageBreakBefore, romanos e reinício de seção', () => {
    const frontSec = {
      ...createDefaultSectionConfig(),
      id: 'sec-front',
      pageNumberFormat: 'lowerRoman' as const,
      pageNumberStart: 1,
    };
    const mainSec = {
      ...createDefaultSectionConfig(),
      id: 'sec-main',
      pageNumberFormat: 'decimal' as const,
      pageNumberStart: 1,
    };

    const bodyHtml = [
      '<h1 id="hd-pref">Prefácio</h1>',
      '<p>Nota inicial na página i.</p>',
      '<hr />',
      '<h2 id="hd-agrad">Agradecimentos</h2>',
      '<p>Texto na página ii.</p>',
      '<div data-section-break="section"></div>',
      '<h1 id="hd-cap1">Capítulo 1</h1>',
      '<p>Abertura do capítulo na página 1 da seção principal.</p>',
      '<h2 id="hd-c1-s1" data-page-break-before="true">Seção 1.1 — O Encontro</h2>',
      '<p>Corpo após pageBreakBefore (página 2).</p>',
      '<hr />',
      '<h3 id="hd-c1-s1-a">Subtítulo 1.1.1 — A Carta</h3>',
      '<p>Corpo na página 3.</p>',
    ].join('');

    const ch: Chapter = {
      id: 'ch-pag-b',
      volumeId: 'v-1',
      projectId: 'p-1',
      title: 'Volume Completo',
      sortOrder: 0,
      contentHtml: bodyHtml,
      contentText: '',
      wordCount: 40,
      documentModel: {
        sourceFormat: 'docx',
        sections: [frontSec, mainSec],
        styles: [],
        footnotes: [],
        tocEntries: [],
        pageBgColor: '#FFFFFF',
        preserveOriginalFormatting: true,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const toc = buildBookTocFromPagination({
      chapters: [ch],
      bookTitle: 'Volume Completo',
      settings: DEFAULT_SETTINGS,
      maxLevel: 3,
    });
    assert.equal(toc.length, 5, `Esperava 5 títulos paginados, obteve ${toc.length}`);
    assert.deepEqual(
      toc.map((e) => ({ title: e.title, level: e.level, pageLabel: e.pageLabel, physical: e.physicalPageNumber })),
      [
        { title: 'Prefácio', level: 1, pageLabel: 'i', physical: 1 },
        { title: 'Agradecimentos', level: 2, pageLabel: 'ii', physical: 2 },
        { title: 'Capítulo 1', level: 1, pageLabel: '1', physical: 3 },
        { title: 'Seção 1.1 — O Encontro', level: 2, pageLabel: '2', physical: 4 },
        { title: 'Subtítulo 1.1.1 — A Carta', level: 3, pageLabel: '3', physical: 5 },
      ]
    );
  });

  it('41. Teste C (Sumário — Atualização): detecta desatualização, atualiza só páginas preservando títulos e atualiza estrutura completa', () => {
    const initialEntries = [
      { id: 'e1', title: 'Capítulo 1', level: 1 as const, pageNumber: 2, pageLabel: '2', anchorId: 'h1', bold: true, color: '#1E40AF' },
      { id: 'e2', title: 'Cena Inicial', level: 2 as const, pageNumber: 2, pageLabel: '2', anchorId: 'h2' },
    ];
    const block = createTocBlockData(
      initialEntries,
      { ...DEFAULT_TOC_STYLE, maxLevel: 3 },
      'docx',
      {
        title: 'Índice:',
        sourceSignature: computeHeadingsSignature(initialEntries),
      }
    );

    // Documento foi alterado: título renomeado, novo H3 adicionado e páginas deslocadas por quebra de página
    const updatedEntries = [
      { id: 'e1', title: 'Capítulo 1 — A Tempestade', level: 1 as const, pageNumber: 4, pageLabel: '4', anchorId: 'h1' },
      { id: 'e2', title: 'Cena Inicial', level: 2 as const, pageNumber: 5, pageLabel: '5', anchorId: 'h2' },
      { id: 'e3', title: 'O Eco no Vale', level: 3 as const, pageNumber: 6, pageLabel: '6', anchorId: 'h3' },
    ];

    const newSig = computeHeadingsSignature(updatedEntries);
    assert.notEqual(block.sourceSignature, newSig, 'Assinatura deve detectar desatualização imediatamente');

    // 1. Atualizar SOMENTE números de página (preserva títulos e estilos locais)
    const { block: pagesOnly, updatedCount } = updateTocBlockPagesOnly(block, updatedEntries);
    assert.equal(updatedCount, 2);
    assert.equal(pagesOnly.entries.length, 2, 'Atualizar só páginas não altera lista de entradas');
    assert.equal(pagesOnly.entries[0].title, 'Capítulo 1', 'Título original deve permanecer intocado');
    assert.equal(pagesOnly.entries[0].color, '#1E40AF', 'Estilo customizado deve ser preservado');
    assert.equal(pagesOnly.entries[0].pageNumber, 4, 'Número de página do item 1 deve atualizar para 4');
    assert.equal(pagesOnly.entries[1].pageNumber, 5, 'Número de página do item 2 deve atualizar para 5');

    // 2. Atualizar TÍTULOS E ESTRUTURA completa
    const fullUpdated = updateTocBlockStructure(block, updatedEntries);
    assert.equal(fullUpdated.entries.length, 3);
    assert.equal(fullUpdated.entries[0].title, 'Capítulo 1 — A Tempestade');
    assert.equal(fullUpdated.entries[0].color, '#1E40AF', 'Estilo por nível importado deve ser preservado quando compatível');
    assert.equal(fullUpdated.entries[2].title, 'O Eco no Vale');
    assert.equal(fullUpdated.entries[2].pageNumber, 6);
    assert.equal(fullUpdated.sourceSignature, newSig);
    assert.equal(fullUpdated.outdated, false);

    // 3. Atualização via HTML completo substitui sem duplicar o sumário
    const docHtml = serializeTocBlockToHtml(block) + '<h1 id="h1">Capítulo 1 — A Tempestade</h1>';
    const { html: htmlUpdated, replacedExisting } = updateEntireTocInHtml(docHtml, updatedEntries);
    assert.equal(replacedExisting, true);
    const parsedAfter = parseTocBlockFromHtml(htmlUpdated);
    assert.ok(parsedAfter);
    assert.equal(parsedAfter!.entries.length, 3);
    assert.equal((htmlUpdated.match(/data-nf-toc-block="true"/g) || []).length, 1, 'Nunca deve duplicar o bloco de sumário');
  });

  it('42. Teste D (Sumário — Revisão literária): texto do sumário é excluído por padrão (zero sublinhados no sumário) enquanto títulos originais continuam analisados', () => {
    const schema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        tocBlock: {
          group: 'block',
          atom: true,
          selectable: true,
          attrs: {
            title: { default: 'Sumário' },
            showTitle: { default: true },
            entries: { default: [] },
          },
        },
        heading: {
          group: 'block',
          content: 'inline*',
          attrs: { level: { default: 1 }, isTocHeading: { default: false } },
        },
        paragraph: {
          group: 'block',
          content: 'inline*',
          attrs: { isTocHeading: { default: false } },
        },
        text: { group: 'inline' },
      },
    });

    const doc = schema.node('doc', null, [
      schema.node('tocBlock', {
        title: 'Sumário',
        showTitle: true,
        entries: [{ id: 't1', title: 'Cappítulo Errrado Errrado', level: 1, pageNumber: 2, pageLabel: '2' }],
      }),
      schema.node('heading', { level: 1 }, [schema.text('Cappítulo Real')]),
      schema.node('paragraph', null, [
        schema.text('Ele correu rapidamente pela estrada e encontrou um dragãozão assustador.'),
      ]),
    ]);

    const defaultMap = buildPmTextMapping(doc);
    assert.equal(
      defaultMap.text.includes('Errrado'),
      false,
      'Texto dentro do tocBlock não deve entrar no texto canônico de análise por padrão'
    );
    assert.ok(defaultMap.text.includes('Cappítulo Real'), 'Título original no corpo deve continuar sendo analisado');

    const analyzer = new IncrementalManuscriptAnalyzer();
    const result = analyzer.analyze({
      chapterId: 'ch-toc-review',
      text: defaultMap.text,
      settings: { ...DEFAULT_SETTINGS, analyzeTextInsideToc: false },
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });
    assert.equal(
      result.spellIssues.some((i) => i.word === 'Errrado'),
      false,
      'Não deve gerar erro ortográfico para palavras presentes apenas no sumário'
    );
    assert.ok(
      result.spellIssues.some((i) => i.word === 'Cappítulo'),
      'Deve continuar detectando erro ortográfico no título original do corpo'
    );
    assert.ok(
      result.adverbs.some((a) => a.word.toLowerCase() === 'rapidamente'),
      'Deve continuar analisando o corpo do manuscrito normalmente'
    );

    const optInMap = buildPmTextMapping(doc, { includeTocText: true });
    assert.ok(
      optInMap.text.includes('Errrado'),
      'Quando analyzeTextInsideToc=true, o mapeamento opcional inclui o texto do sumário'
    );
  });

  it('43. Teste E (Sumário — Seleção atômica): tocBlock é um único nó atômico selecionável sem afetar parágrafos vizinhos', () => {
    const schema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        tocBlock: {
          group: 'block',
          atom: true,
          selectable: true,
          isolating: true,
          attrs: {
            id: { default: 'toc-atomic-1' },
            title: { default: 'Índice:' },
            entriesJson: { default: '[]' },
          },
        },
        paragraph: { group: 'block', content: 'inline*' },
        text: { group: 'inline' },
      },
    });

    const pBefore = schema.node('paragraph', null, [schema.text('Parágrafo anterior ao sumário.')]);
    const tocNode = schema.node('tocBlock', {
      id: 'toc-atomic-1',
      title: 'Índice:',
      entriesJson: JSON.stringify([
        { id: 'e1', title: 'Prólogo', level: 1, pageNumber: 2, pageLabel: '2' },
        { id: 'e2', title: 'Capítulo 1', level: 1, pageNumber: 8, pageLabel: '8' },
      ]),
    });
    const pAfter = schema.node('paragraph', null, [schema.text('Parágrafo posterior ao sumário.')]);

    const doc = schema.node('doc', null, [pBefore, tocNode, pAfter]);
    assert.equal(doc.childCount, 3);
    assert.equal(tocNode.type.isAtom, true);
    assert.equal(tocNode.nodeSize, 1);

    const tocPos = pBefore.nodeSize;
    const state = EditorState.create({ doc });
    const sel = NodeSelection.create(state.doc, tocPos);
    assert.equal(sel.node.type.name, 'tocBlock');
    assert.equal(sel.from, tocPos);
    assert.equal(sel.to, tocPos + 1);

    // Remover o bloco selecionado deixa exatamente os parágrafos vizinhos intactos
    const afterDelete = state.apply(state.tr.setSelection(sel).deleteSelection());
    assert.equal(afterDelete.doc.childCount, 2);
    assert.equal(afterDelete.doc.child(0).textContent, 'Parágrafo anterior ao sumário.');
    assert.equal(afterDelete.doc.child(1).textContent, 'Parágrafo posterior ao sumário.');

    // Coalescência de HTML legado transforma múltiplos parágrafos .nf-toc-line em 1 único bloco atômico
    const legacyHtml = [
      '<p>Antes</p>',
      '<p data-toc-heading="true" style="color: #1D4ED8; font-size: 20pt">Índice:</p>',
      '<p class="nf-toc-line" data-toc-level="1" data-toc-title="Prólogo" data-toc-page="2"><span class="nf-toc-title">Prólogo</span><span class="nf-toc-dots"></span><span class="nf-toc-page">2</span></p>',
      '<p class="nf-toc-line" data-toc-level="2" data-toc-title="Cena 1" data-toc-page="4"><span class="nf-toc-title">Cena 1</span><span class="nf-toc-dots"></span><span class="nf-toc-page">4</span></p>',
      '<p>Depois</p>',
    ].join('');
    const coalesced = coalesceLegacyTocHtml(legacyHtml);
    assert.equal((coalesced.match(/data-nf-toc-block="true"/g) || []).length, 1);
    const parsed = parseTocBlockFromHtml(coalesced);
    assert.ok(parsed);
    assert.equal(parsed!.title, 'Índice:');
    assert.equal(parsed!.entries.length, 2);
  });

  it('44. Teste F (Sumário — Importação DOCX): preserva posição, título estilizado, níveis H1–H4 via basedOn, recuos, líderes, links e páginas em bloco unificado', async () => {
    const zip = new JSZip();
    zip.file(
      'word/styles.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:style w:type="paragraph" w:styleId="TOCHeading">
          <w:name w:val="TOC Heading"/>
          <w:rPr><w:color w:val="1D4ED8"/><w:sz w:val="40"/><w:b/></w:rPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="Heading1">
          <w:name w:val="heading 1"/>
          <w:pPr><w:outlineLvl w:val="0"/></w:pPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="Heading2">
          <w:name w:val="heading 2"/>
          <w:pPr><w:outlineLvl w:val="1"/></w:pPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="SubtituloCustom">
          <w:name w:val="Subtítulo Custom"/>
          <w:basedOn w:val="Heading2"/>
        </w:style>
        <w:style w:type="paragraph" w:styleId="Heading4">
          <w:name w:val="heading 4"/>
          <w:pPr><w:outlineLvl w:val="3"/></w:pPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="TOC1">
          <w:name w:val="toc 1"/>
          <w:rPr><w:rFonts w:ascii="Georgia"/><w:b/></w:rPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="TOC2">
          <w:name w:val="toc 2"/>
          <w:pPr><w:ind w:left="340"/></w:pPr>
          <w:rPr><w:rFonts w:ascii="Georgia"/></w:rPr>
        </w:style>
      </w:styles>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:sdt>
            <w:sdtPr><w:docPartObj><w:docPartGallery w:val="Table of Contents"/></w:docPartObj></w:sdtPr>
            <w:sdtContent>
              <w:p>
                <w:pPr><w:pStyle w:val="TOCHeading"/></w:pPr>
                <w:r><w:t>Índice:</w:t></w:r>
              </w:p>
              <w:p>
                <w:pPr>
                  <w:pStyle w:val="TOC1"/>
                  <w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9000"/></w:tabs>
                </w:pPr>
                <w:hyperlink w:anchor="_TocCap1">
                  <w:r><w:t>Capítulo 1</w:t></w:r>
                  <w:r><w:tab/></w:r>
                  <w:r><w:fldChar w:fldCharType="begin"/></w:r>
                  <w:r><w:instrText> PAGEREF _TocCap1 \\h </w:instrText></w:r>
                  <w:r><w:fldChar w:fldCharType="separate"/></w:r>
                  <w:r><w:t>8</w:t></w:r>
                  <w:r><w:fldChar w:fldCharType="end"/></w:r>
                </w:hyperlink>
              </w:p>
              <w:p>
                <w:pPr>
                  <w:pStyle w:val="TOC2"/>
                  <w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9000"/></w:tabs>
                </w:pPr>
                <w:hyperlink w:anchor="_TocCena1">
                  <w:r><w:t>Estarei esperando por você</w:t></w:r>
                  <w:r><w:tab/></w:r>
                  <w:r><w:t>8</w:t></w:r>
                </w:hyperlink>
              </w:p>
            </w:sdtContent>
          </w:sdt>
          <w:p>
            <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
            <w:bookmarkStart w:id="1" w:name="_TocCap1"/>
            <w:r><w:t>Capítulo 1</w:t></w:r>
            <w:bookmarkEnd w:id="1"/>
          </w:p>
          <w:p>
            <w:pPr><w:pStyle w:val="SubtituloCustom"/></w:pPr>
            <w:bookmarkStart w:id="2" w:name="_TocCena1"/>
            <w:r><w:t>Estarei esperando por você</w:t></w:r>
            <w:bookmarkEnd w:id="2"/>
          </w:p>
          <w:p>
            <w:pPr><w:pStyle w:val="Heading4"/></w:pPr>
            <w:r><w:t>Nota de Seção Nível 4</w:t></w:r>
          </w:p>
          <w:sectPr>
            <w:pgSz w:w="11906" w:h="16838"/>
            <w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417"/>
          </w:sectPr>
        </w:body>
      </w:document>`
    );

    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const parsed = await parseDocxPackage(buf, 'ComSumarioExistente.docx');

    assert.ok(parsed.html.includes('data-nf-toc-block="true"'), 'Sumário importado deve ser consolidado em bloco unificado');
    const block = parseTocBlockFromHtml(parsed.html);
    assert.ok(block, 'Bloco unificado importado deve ser legível por parseTocBlockFromHtml');
    assert.equal(block!.title, 'Índice:');
    assert.equal(block!.titleStyle?.color?.toUpperCase(), '#1D4ED8');
    assert.equal(block!.entries.length, 2);
    assert.equal(block!.entries[0].title, 'Capítulo 1');
    assert.equal(block!.entries[0].level, 1);
    assert.equal(block!.entries[0].pageLabel, '8');
    assert.equal(block!.entries[0].anchorId, '_TocCap1');
    assert.equal(block!.entries[1].title, 'Estarei esperando por você');
    assert.equal(block!.entries[1].level, 2);
    assert.ok((block!.entries[1].indentMm ?? 0) > 0, 'Recuo de nível 2 do DOCX deve ser preservado');

    assert.ok(parsed.html.includes('<h1'), 'Heading1 deve virar <h1>');
    assert.ok(parsed.html.includes('<h2'), 'Estilo herdado via basedOn Heading2 deve virar <h2>');
    assert.ok(parsed.html.includes('<h4'), 'Heading4 deve virar <h4>');
  });

  it('45. Teste G (Sumário — Exportação DOCX + Reimportação): gera campo TOC atualizável no Word com tab stops à direita, líderes, hyperlinks, bookmarks H1–H4 e faz roundtrip limpo', async () => {
    const entries = [
      { id: 'g1', title: 'Capítulo 1 — Origem', level: 1 as const, pageNumber: 2, pageLabel: '2', anchorId: 'hd_origem', bold: true },
      { id: 'g2', title: 'Cena 1.1 — O Muro', level: 2 as const, pageNumber: 2, pageLabel: '2', anchorId: 'hd_muro' },
      { id: 'g3', title: 'Detalhe 1.1.1', level: 3 as const, pageNumber: 3, pageLabel: '3', anchorId: 'hd_detalhe' },
      { id: 'g4', title: 'Nota 1.1.1.1', level: 4 as const, pageNumber: 3, pageLabel: '3', anchorId: 'hd_nota4' },
    ];
    const tocBlock = createTocBlockData(
      entries,
      { ...DEFAULT_TOC_STYLE, maxLevel: 4, leaderStyle: 'dotted', alignPageNumbersRight: true, clickableLinks: true },
      'novelforge',
      { title: 'Sumário', titleStyle: { color: '#1D4ED8', fontSize: '18pt', bold: true } }
    );
    const chapterHtml = [
      serializeTocBlockToHtml(tocBlock),
      '<hr />',
      '<h1 id="hd_origem">Capítulo 1 — Origem</h1>',
      '<h2 id="hd_muro">Cena 1.1 — O Muro</h2>',
      '<p>Texto narrativo do capítulo.</p>',
      '<hr />',
      '<h3 id="hd_detalhe">Detalhe 1.1.1</h3>',
      '<h4 id="hd_nota4">Nota 1.1.1.1</h4>',
      '<p data-outline-level="2" id="hd_manual">Parágrafo Incluído Manualmente</p>',
    ].join('');

    const project: Project = {
      id: 'proj-toc-exp',
      name: 'Teste Exportação Sumário',
      genre: 'Ficção',
      synopsis: '',
      tags: [],
      status: 'drafting',
      wordGoal: 10000,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const chapter: Chapter = {
      id: 'ch-toc-exp',
      volumeId: 'v-1',
      projectId: project.id,
      title: 'Volume Único',
      sortOrder: 0,
      contentHtml: chapterHtml,
      contentText: '',
      wordCount: 30,
      documentModel: {
        sourceFormat: 'docx',
        sections: [createDefaultSectionConfig()],
        styles: [],
        footnotes: [],
        tocEntries: [],
        pageBgColor: '#FFFFFF',
        preserveOriginalFormatting: true,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const expCfg: ExportConfig = {
      format: 'docx',
      scope: 'book',
      pageSize: 'A4',
      marginMm: { top: 25, bottom: 25, left: 25, right: 25 },
      fontFamily: 'Georgia',
      fontSizePt: 11,
      lineHeight: 1.5,
      firstLineIndentCm: 0,
      includeTableOfContents: true,
      includePageNumbers: true,
      headerText: 'Teste Exportação Sumário',
      footerText: '',
      startChaptersOnNewPage: false,
    };

    const docxBytes = await buildFaithfulDocxBuffer(project, [chapter], expCfg);
    const outZip = await JSZip.loadAsync(docxBytes);
    const docXml = await outZip.file('word/document.xml')!.async('string');
    const stylesXml = await outZip.file('word/styles.xml')!.async('string');

    assert.ok(
      /TOC \\o (?:"|&quot;)1-4(?:"|&quot;) \\h \\z \\u/.test(docXml),
      'DOCX exportado deve conter campo nativo TOC atualizável do Word'
    );
    assert.ok(docXml.includes('w:pStyle w:val="TOCHeading"'), 'Título do sumário deve usar estilo TOCHeading');
    assert.ok(docXml.includes('w:pStyle w:val="TOC1"'), 'Entrada nível 1 deve usar estilo TOC1');
    assert.ok(docXml.includes('w:pStyle w:val="TOC2"'), 'Entrada nível 2 deve usar estilo TOC2');
    assert.ok(docXml.includes('w:pStyle w:val="TOC4"'), 'Entrada nível 4 deve usar estilo TOC4');
    assert.ok(docXml.includes('w:val="right"') && docXml.includes('w:leader="dot"'), 'Tab stop à direita com líder pontilhado deve existir');
    assert.ok(docXml.includes('w:anchor="hd_origem"'), 'Entrada do sumário deve conter hyperlink interno para o bookmark');
    assert.ok(docXml.includes('w:bookmarkStart') && docXml.includes('w:name="hd_origem"'), 'Títulos exportados devem receber bookmarks reais');
    assert.ok(docXml.includes('Heading4'), 'Títulos H4 devem ser exportados com Heading4');
    assert.ok(docXml.includes('w:outlineLvl w:val="2"'), 'Parágrafo manual com data-outline-level deve exportar w:outlineLvl');
    assert.ok(stylesXml.includes('w:styleId="TOC1"') && stylesXml.includes('w:styleId="TOCHeading"'), 'Estilos TOC devem estar registrados em styles.xml');

    // Reimportação limpa (roundtrip completo)
    const reimported = await parseDocxPackage(Buffer.from(docxBytes), 'Exportado.docx');
    const rtBlock = parseTocBlockFromHtml(reimported.html);
    assert.ok(rtBlock, 'Sumário exportado deve reimportar como bloco unificado');
    assert.equal(rtBlock!.entries.length, 4);
    assert.equal(rtBlock!.entries[0].title, 'Capítulo 1 — Origem');
    assert.equal(rtBlock!.entries[0].pageLabel, '2');
    assert.equal(rtBlock!.entries[3].level, 4);
    assert.equal(rtBlock!.entries[3].pageLabel, '3');
    assert.ok(reimported.html.includes('<h4'), 'H4 deve sobreviver ao roundtrip DOCX');
  });

  // ===========================================================================
  // TESTES DE ACEITAÇÃO OBRIGATÓRIOS (TESTES 1 A 10)
  // ===========================================================================

  it('Aceitação Teste 1: Hover em "bastante" destaca exclusivamente "bastante", nunca "muito" (zero destaque semântico)', () => {
    const text =
      'Ela gostava bastante daquela música, mas estava muito cansada. Ainda assim, treinou bastante antes de dormir, embora fosse muito tarde.';
    const bastanteOffset = text.indexOf('bastante') + 3;
    const hoverBastante = detectHoverRepetitionAtOffset({ text, offset: bastanteOffset, scope: 'page' });
    assert.ok(hoverBastante !== null);
    assert.equal(hoverBastante.word.toLowerCase(), 'bastante');
    assert.equal(hoverBastante.occurrences.length, 2);
    for (const occ of hoverBastante.occurrences) {
      assert.equal(text.slice(occ.from, occ.to).toLowerCase(), 'bastante');
    }
    assert.equal(hoverBastante.semanticRelated.length, 0, 'semanticRelated deve ser sempre vazio');
    assert.ok(
      !hoverBastante.occurrences.some((o) => text.slice(o.from, o.to).toLowerCase() === 'muito'),
      '"muito" não pode ser destacado ao passar o mouse em "bastante"'
    );

    const muitoOffset = text.indexOf('muito') + 2;
    const hoverMuito = detectHoverRepetitionAtOffset({ text, offset: muitoOffset, scope: 'page' });
    assert.ok(hoverMuito !== null);
    assert.equal(hoverMuito.word.toLowerCase(), 'muito');
    assert.equal(hoverMuito.occurrences.length, 2);
    for (const occ of hoverMuito.occurrences) {
      assert.equal(text.slice(occ.from, occ.to).toLowerCase(), 'muito');
    }
    assert.equal(hoverMuito.semanticRelated.length, 0);
  });

  it('Aceitação Teste 2: 5 ocorrências da mesma palavra — hover e revisão permanente localizam exatamente os mesmos 5 intervalos', () => {
    const text =
      'O corredor parecia eterno. No corredor escuro havia silêncio. Ele avançou pelo corredor gelado, olhou o corredor vazio e saiu do corredor.';
    const analyzer = new IncrementalManuscriptAnalyzer();
    const analysis = analyzer.analyze({
      chapterId: 'ch-parity',
      text,
      settings: {
        ...DEFAULT_SETTINGS,
        repetitionThresholds: {
          ...DEFAULT_SETTINGS.repetitionThresholds,
          proximityWindowWords: 80,
          page: 2,
        },
      },
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
      namedEntities: [],
    });

    const repGroup = (analysis.repetitionGroups ?? []).find((g) => g.normalized === 'corredor');
    assert.ok(repGroup, 'Análise permanente deve detectar grupo de repetição "corredor"');
    assert.equal(repGroup!.occurrences.length, 5, 'Revisão permanente deve localizar todas as 5 ocorrências');

    const offset = text.indexOf('corredor') + 2;
    const hover = detectHoverRepetitionAtOffset({
      text,
      offset,
      scope: 'chapter',
      analysis,
    });
    assert.ok(hover !== null);
    assert.equal(hover.occurrences.length, 5, 'Hover deve localizar exatamente as 5 ocorrências');

    const permRanges = repGroup!.occurrences.map((o) => `${o.from}:${o.to}`).sort();
    const hoverRanges = hover.occurrences.map((o) => `${o.from}:${o.to}`).sort();
    assert.deepEqual(hoverRanges, permRanges, 'Intervalos do hover e da revisão permanente devem ser idênticos');
    for (const occ of hover.occurrences) {
      assert.equal(text.slice(occ.from, occ.to).toLowerCase(), 'corredor');
    }
  });

  it('Aceitação Teste 3: Expressão composta "já haviam" destaca apenas ocorrências completas da expressão', () => {
    const text =
      'Os guardas já haviam partido cedo. Na estrada, outros viajantes já haviam passado, mas ela já estava alerta e haviam poucos sinais.';
    const analyzer = new IncrementalManuscriptAnalyzer();
    const analysis = analyzer.analyze({
      chapterId: 'ch-phrase',
      text,
      settings: {
        ...DEFAULT_SETTINGS,
        repetitionThresholds: {
          ...DEFAULT_SETTINGS.repetitionThresholds,
          proximityWindowWords: 80,
          page: 2,
        },
      },
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
      namedEntities: [],
    });

    const phraseStart = text.indexOf('já haviam');
    const hover = detectHoverRepetitionAtOffset({
      text,
      offset: phraseStart + 4,
      scope: 'page',
      analysis,
    });
    assert.ok(hover !== null);
    assert.equal(hover.word.toLowerCase(), 'já haviam');
    assert.equal(hover.occurrences.length, 2, 'Deve destacar exclusivamente as 2 ocorrências completas de "já haviam"');
    for (const occ of hover.occurrences) {
      assert.equal(text.slice(occ.from, occ.to).toLowerCase(), 'já haviam');
    }
  });

  it('Aceitação Teste 4: Edição de texto próxima invalida hash antigo e mantém destaque alinhado sem deslocamento', () => {
    const originalText = 'A lanterna brilhou forte. Depois a lanterna oscilou no vento frio.';
    const analyzer = new IncrementalManuscriptAnalyzer();
    const staleAnalysis = analyzer.analyze({
      chapterId: 'ch-edit-drift',
      text: originalText,
      settings: {
        ...DEFAULT_SETTINGS,
        repetitionThresholds: {
          ...DEFAULT_SETTINGS.repetitionThresholds,
          proximityWindowWords: 80,
          page: 2,
        },
      },
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
      namedEntities: [],
    });

    // Simulate user inserting text before the first occurrence before worker finishes re-analyzing
    const editedText = 'Naquela noite tempestuosa, a lanterna brilhou forte. Depois a lanterna oscilou no vento frio.';
    assert.notEqual(
      staleAnalysis.textHash,
      computeCanonicalTextHash(editedText),
      'Hash do texto editado deve diferir do hash da análise anterior'
    );

    const editedOffset = editedText.indexOf('lanterna') + 3;
    const hover = detectHoverRepetitionAtOffset({
      text: editedText,
      offset: editedOffset,
      scope: 'page',
      analysis: staleAnalysis, // Intentionally stale!
    });
    assert.ok(hover !== null);
    assert.equal(hover.word.toLowerCase(), 'lanterna');
    assert.equal(hover.occurrences.length, 2);
    for (const occ of hover.occurrences) {
      assert.equal(
        editedText.slice(occ.from, occ.to).toLowerCase(),
        'lanterna',
        'Cada ocorrência destacada após edição deve corresponder exatamente à palavra literal "lanterna"'
      );
    }
  });

  it('Aceitação Teste 5: Paleta unificada entre texto e Assistente Literário (repetições sem vermelho, sem .nf-hover-semantic e sem botão de reescrita IA no popover)', () => {
    const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
    assert.ok(css.includes('--nf-cat-spell:'), 'CSS deve definir token centralizado --nf-cat-spell');
    assert.ok(css.includes('--nf-cat-repetition:'), 'CSS deve definir token centralizado --nf-cat-repetition');
    assert.ok(css.includes('--nf-cat-grammar:'), 'CSS deve definir token centralizado --nf-cat-grammar');
    assert.ok(css.includes('--nf-cat-adverb:'), 'CSS deve definir token centralizado --nf-cat-adverb');
    assert.ok(css.includes('--nf-cat-vice:'), 'CSS deve definir token centralizado --nf-cat-vice');
    assert.equal(css.includes('.nf-hover-semantic'), false, 'Classe .nf-hover-semantic deve ter sido removida');

    // Default repetition colors must never use red (239, 68, 68)
    assert.equal(DEFAULT_SETTINGS.highlightColors.repExcessive.includes('239, 68, 68'), false);
    assert.equal(DEFAULT_SETTINGS.highlightColors.repHigh.includes('239, 68, 68'), false);
    assert.equal(DEFAULT_SETTINGS.highlightColors.repModerate.includes('239, 68, 68'), false);

    // ContextualReviewPopover must NOT offer "Sugerir reescrita com IA"
    const popoverSrc = fs.readFileSync(
      path.resolve('src/modules/contextual-review/ContextualReviewPopover.tsx'),
      'utf8'
    );
    assert.equal(
      /Sugerir reescrita com IA/i.test(popoverSrc),
      false,
      'Botão "Sugerir reescrita com IA" não deve existir no popover contextual'
    );
  });

  it('Aceitação Teste 6: Cadastro de "Eldoria" remove erro ortográfico imediatamente e persiste após recarga do banco', async () => {
    const db = await getDb();
    const proj = createProjectWithTemplate(db, { name: '__Teste_Eldoria_Persistencia__', template: 'blank' });
    const analyzer = new IncrementalManuscriptAnalyzer();
    const sampleText = 'O emissário atravessou Eldoria e visitou a Ordem dos Cavaleiros Negros.';

    try {
      // Before registering: Eldoria is flagged as a spelling error
      const beforeRes = analyzer.analyze({
        chapterId: 'ch-eld-1',
        text: sampleText,
        settings: DEFAULT_SETTINGS,
        personalWords: [],
        ignoredRuleKeys: [],
        habits: [],
        spellChecker: sharedSpell,
        namedEntities: [],
      });
      assert.ok(
        beforeRes.spellIssues.some((s) => s.word === 'Eldoria'),
        'Antes do cadastro, "Eldoria" deve ser sinalizado pelo corretor'
      );

      // Persist in SQLite named_entities
      const now = new Date().toISOString();
      runSql(
        db,
        `INSERT INTO named_entities (id, project_id, term, official_spelling, category, variations_json, notes, approved, case_sensitive, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`,
        ['ne-eld-1', proj.project.id, 'Eldoria', 'Eldoria', 'Reino', '[]', 'Reino do norte', now]
      );
      runSql(
        db,
        `INSERT INTO named_entities (id, project_id, term, official_spelling, category, variations_json, notes, approved, case_sensitive, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`,
        ['ne-ord-1', proj.project.id, 'Ordem dos Cavaleiros Negros', 'Ordem dos Cavaleiros Negros', 'Organização', '[]', '', now]
      );

      // Simulate reload via getProjectBundle
      const reloadedBundle = getProjectBundle(db, proj.project.id);
      assert.ok(reloadedBundle !== null);
      assert.ok(reloadedBundle!.namedEntities.some((e) => e.term === 'Eldoria' && e.approved));

      // Re-analyze with persisted entities (cache key must invalidate automatically!)
      const afterRes = analyzer.analyze({
        chapterId: 'ch-eld-1',
        text: sampleText,
        settings: DEFAULT_SETTINGS,
        personalWords: [],
        ignoredRuleKeys: [],
        habits: [],
        spellChecker: sharedSpell,
        namedEntities: reloadedBundle!.namedEntities,
      });
      assert.equal(
        afterRes.spellIssues.some((s) => s.word === 'Eldoria'),
        false,
        'Após cadastro e recarga, "Eldoria" não deve mais aparecer como erro ortográfico'
      );

      // Contextual review aggregation also treats Eldoria as valid
      const eldOffset = sampleText.indexOf('Eldoria') + 2;
      const ctx = analyzeWordAtOffset({
        text: sampleText,
        offset: eldOffset,
        analysis: afterRes,
        namedEntities: reloadedBundle!.namedEntities,
      });
      assert.ok(ctx !== null);
      assert.equal(ctx!.issues.filter((i) => i.kind === 'spell').length, 0);
      assert.ok(ctx!.entityMatch && ctx!.entityMatch.term === 'Eldoria');
    } finally {
      db.run('DELETE FROM named_entities WHERE project_id = ?', [proj.project.id]);
      db.run('DELETE FROM chapters WHERE project_id = ?', [proj.project.id]);
      db.run('DELETE FROM volumes WHERE project_id = ?', [proj.project.id]);
      db.run('DELETE FROM writing_habits WHERE project_id = ?', [proj.project.id]);
      runSql(db, 'DELETE FROM projects WHERE id = ?', [proj.project.id]);
    }
  });

  it('Aceitação Teste 7: Grafias incorretas "Eldórea" e "Eldorai" continuam sinalizadas e sugerem "Eldoria"', () => {
    const analyzer = new IncrementalManuscriptAnalyzer();
    const entities: NamedEntity[] = [
      {
        id: 'ne-eld-typo',
        projectId: 'p1',
        term: 'Eldoria',
        officialSpelling: 'Eldoria',
        category: 'Reino',
        variations: [],
        notes: '',
        approved: true,
        caseSensitive: false,
        createdAt: new Date().toISOString(),
      },
    ];
    const text = 'Ele marchou de Eldoria para Eldórea e depois para Eldorai.';
    const res = analyzer.analyze({
      chapterId: 'ch-typos',
      text,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
      namedEntities: entities,
    });

    assert.equal(res.spellIssues.some((s) => s.word === 'Eldoria'), false, '"Eldoria" deve ser aceito');
    const issueEldorea = res.spellIssues.find((s) => s.word === 'Eldórea');
    const issueEldorai = res.spellIssues.find((s) => s.word === 'Eldorai');
    assert.ok(issueEldorea, '"Eldórea" deve ser marcado como erro ortográfico');
    assert.ok(issueEldorai, '"Eldorai" deve ser marcado como erro ortográfico');
    assert.equal(issueEldorea!.suggestions[0], 'Eldoria', 'Deve sugerir "Eldoria" como 1ª opção para "Eldórea"');
    assert.equal(issueEldorai!.suggestions[0], 'Eldoria', 'Deve sugerir "Eldoria" como 1ª opção para "Eldorai"');
  });

  it('Aceitação Teste 8: Sinônimos abrangem palavras comuns, flexões, expressões compostas, preservam capitalização e não inventam para termos inexistentes', () => {
    const allSyns = (r: ReturnType<typeof lookupSynonyms>) =>
      r ? [...r.contextual, ...r.formal, ...r.simple, ...r.narrative] : [];

    // Common words outside the old tiny list
    const synBastante = lookupSynonyms('bastante');
    assert.ok(synBastante && allSyns(synBastante).length >= 4, 'Deve retornar sinônimos para "bastante"');
    assert.ok(allSyns(synBastante).includes('muito') || allSyns(synBastante).includes('demasiado'));

    const synMelancolia = lookupSynonyms('melancolia');
    assert.ok(synMelancolia && allSyns(synMelancolia).length >= 3, 'Deve retornar sinônimos para "melancolia"');

    // Inflected form lookup (plural/conjugation)
    const synCaminhavam = lookupSynonyms('caminhavam');
    assert.ok(synCaminhavam && allSyns(synCaminhavam).length >= 2, 'Deve resolver flexão verbal "caminhavam"');

    // Multi-word expression
    const synExpressao = lookupSynonyms('por um momento');
    assert.ok(synExpressao && allSyns(synExpressao).length >= 3, 'Deve retornar sinônimos para expressão "por um momento"');

    const synNoEntanto = lookupSynonyms('no entanto');
    assert.ok(synNoEntanto && allSyns(synNoEntanto).length >= 3, 'Deve retornar sinônimos para expressão "no entanto"');

    // Case and punctuation preservation
    assert.equal(applyReplacementPreservingCase('Bastante', 'demasiado'), 'Demasiado');
    assert.equal(applyReplacementPreservingCase('BASTANTE', 'demasiado'), 'DEMASIADO');
    assert.equal(applyReplacementPreservingCase('bastante,', 'demasiado'), 'demasiado,');

    // Unknown / nonsense word returns null honestly without inventing synonyms
    assert.equal(lookupSynonyms('zxqvkjplm'), null, 'Termo inexistente não deve gerar sinônimos inventados');
  });

  it('Aceitação Teste 9: Importação DOCX preserva fonte "Georgia" em corpo, títulos, subtítulos, legendas, sumário (com rStyle Hyperlink), tabelas, cabeçalho, rodapé e notas sem vazar Times New Roman', async () => {
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
        <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
        <Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
        <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
        <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
        <Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/>
      </Types>`
    );
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
      </Relationships>`
    );
    zip.file(
      'word/_rels/document.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rIdH1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
        <Relationship Id="rIdF1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
      </Relationships>`
    );
    // Theme sets minorFont & majorFont to Georgia (even if docDefaults carries legacy Times New Roman fallback!)
    zip.file(
      'word/theme/theme1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Editorial">
        <a:themeElements>
          <a:fontScheme name="Editorial">
            <a:majorFont><a:latin typeface="Georgia"/></a:majorFont>
            <a:minorFont><a:latin typeface="Georgia"/></a:minorFont>
          </a:fontScheme>
        </a:themeElements>
      </a:theme>`
    );
    // Realistic trap: docDefaults has Times New Roman (without theme or with minorHAnsi), Normal overrides to Georgia,
    // character style Hyperlink has NO rFonts (previously caused Times New Roman to shadow Georgia!).
    zip.file(
      'word/styles.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:docDefaults>
          <w:rPrDefault>
            <w:rPr>
              <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>
              <w:sz w:val="22"/>
            </w:rPr>
          </w:rPrDefault>
        </w:docDefaults>
        <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
          <w:name w:val="Normal"/>
          <w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:sz w:val="22"/></w:rPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="Heading1">
          <w:name w:val="heading 1"/>
          <w:basedOn w:val="Normal"/>
          <w:pPr><w:outlineLvl w:val="0"/></w:pPr>
          <w:rPr><w:b/><w:sz w:val="36"/></w:rPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="Subtitle">
          <w:name w:val="Subtitle"/>
          <w:basedOn w:val="Normal"/>
          <w:rPr><w:i/><w:sz w:val="26"/></w:rPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="Caption">
          <w:name w:val="caption"/>
          <w:basedOn w:val="Normal"/>
          <w:rPr><w:sz w:val="18"/></w:rPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="TOC1">
          <w:name w:val="toc 1"/>
          <w:basedOn w:val="Normal"/>
        </w:style>
        <w:style w:type="character" w:styleId="Hyperlink">
          <w:name w:val="Hyperlink"/>
          <w:rPr><w:color w:val="1155CC"/><w:u w:val="single"/></w:rPr>
        </w:style>
        <w:style w:type="character" w:styleId="Strong">
          <w:name w:val="Strong"/>
          <w:rPr><w:b/></w:rPr>
        </w:style>
        <w:style w:type="paragraph" w:styleId="Header">
          <w:name w:val="header"/>
          <w:basedOn w:val="Normal"/>
        </w:style>
        <w:style w:type="paragraph" w:styleId="Footer">
          <w:name w:val="footer"/>
          <w:basedOn w:val="Normal"/>
        </w:style>
        <w:style w:type="paragraph" w:styleId="FootnoteText">
          <w:name w:val="footnote text"/>
          <w:basedOn w:val="Normal"/>
        </w:style>
        <w:style w:type="table" w:styleId="TableGrid">
          <w:name w:val="Table Grid"/>
          <w:rPr><w:rFonts w:asciiTheme="minorHAnsi" w:ascii="Times New Roman"/></w:rPr>
        </w:style>
      </w:styles>`
    );
    zip.file(
      'word/header1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:p><w:pPr><w:pStyle w:val="Header"/></w:pPr><w:r><w:rPr><w:rStyle w:val="Strong"/></w:rPr><w:t>Shelter Blue</w:t></w:r></w:p>
      </w:hdr>`
    );
    zip.file(
      'word/footer1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr><w:r><w:t>Página </w:t></w:r></w:ftr>
      </w:ftr>`
    );
    zip.file(
      'word/footnotes.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:footnote w:id="1">
          <w:p><w:pPr><w:pStyle w:val="FootnoteText"/></w:pPr><w:r><w:t>Nota editorial em Georgia.</w:t></w:r></w:p>
        </w:footnote>
      </w:footnotes>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <w:body>
          <w:sdt>
            <w:sdtPr><w:docPartObj><w:docPartGallery w:val="Table of Contents"/></w:docPartObj></w:sdtPr>
            <w:sdtContent>
              <w:p>
                <w:pPr><w:pStyle w:val="TOC1"/><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9000"/></w:tabs></w:pPr>
                <w:hyperlink w:anchor="_Toc1"><w:r><w:rPr><w:rStyle w:val="Hyperlink"/></w:rPr><w:t>Capítulo 1</w:t></w:r><w:r><w:tab/></w:r><w:r><w:t>2</w:t></w:r></w:hyperlink>
              </w:p>
            </w:sdtContent>
          </w:sdt>
          <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:bookmarkStart w:id="0" w:name="_Toc1"/><w:r><w:t>Capítulo 1</w:t></w:r><w:bookmarkEnd w:id="0"/></w:p>
          <w:p><w:pPr><w:pStyle w:val="Subtitle"/></w:pPr><w:r><w:t>Subtítulo em Georgia</w:t></w:r></w:p>
          <w:p><w:r><w:t>Parágrafo comum com </w:t></w:r><w:r><w:rPr><w:rStyle w:val="Strong"/></w:rPr><w:t>ênfase</w:t></w:r><w:r><w:footnoteReference w:id="1"/></w:r></w:p>
          <w:p><w:pPr><w:pStyle w:val="Caption"/></w:pPr><w:r><w:t>Figura 1 — Legenda em Georgia</w:t></w:r></w:p>
          <w:tbl>
            <w:tblPr><w:tblStyle w:val="TableGrid"/></w:tblPr>
            <w:tr><w:tc><w:p><w:r><w:t>Célula de tabela</w:t></w:r></w:p></w:tc></w:tr>
          </w:tbl>
          <w:sectPr>
            <w:headerReference w:type="default" r:id="rIdH1"/>
            <w:footerReference w:type="default" r:id="rIdF1"/>
          </w:sectPr>
        </w:body>
      </w:document>`
    );

    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const parsed = await parseDocxPackage(buf, 'GeorgiaBook.docx');

    assert.equal(parsed.documentModel.docDefaults?.fontFamily, 'Georgia', 'docDefaults efetivo deve ser Georgia');
    assert.ok(parsed.documentModel.usedFonts?.includes('Georgia'), 'usedFonts deve conter Georgia');
    assert.equal(
      parsed.documentModel.usedFonts?.includes('Times New Roman'),
      false,
      'Times New Roman não deve vazar para usedFonts quando o documento inteiro usa Georgia'
    );
    assert.equal(
      /Times New Roman/i.test(parsed.html),
      false,
      'HTML importado não deve conter Times New Roman em nenhum elemento'
    );

    // Check TOC block preserved Georgia
    const tocBlock = parseTocBlockFromHtml(parsed.html);
    assert.ok(tocBlock, 'Sumário importado deve ser reconhecido como bloco');
    assert.equal(tocBlock!.entries[0].fontFamily, 'Georgia', 'Entrada do sumário com rStyle Hyperlink deve manter Georgia');

    // Check header, footer, and footnote preserved Georgia
    const sec0 = parsed.documentModel.sections[0];
    assert.equal(sec0.header.fontFamily, 'Georgia', 'Cabeçalho deve preservar Georgia');
    assert.equal(sec0.footer.fontFamily, 'Georgia', 'Rodapé deve preservar Georgia');
    assert.equal(
      /Times New Roman/i.test(sec0.header.defaultHtml || ''),
      false,
      'HTML do cabeçalho não deve vazar Times New Roman'
    );
    assert.equal(parsed.documentModel.footnotes[0]?.fontFamily, 'Georgia', 'Nota de rodapé deve preservar Georgia');
  });

  it('Aceitação Teste 10: Controles do sumário ancorados sem vão de hover, seleção persistente e atualização real de títulos e páginas', () => {
    // Structural check on TocEntryExtension.tsx: no detached -left-[74px] floating gap, unified top-edge bar + persistentSelected + Escape dismissal
    const tocExtSrc = fs.readFileSync(path.resolve('src/modules/editor/TocEntryExtension.tsx'), 'utf8');
    assert.equal(tocExtSrc.includes('-left-[74px]'), false, 'Botão do sumário não pode mais ficar deslocado fora da caixa (-left-[74px])');
    assert.ok(tocExtSrc.includes('data-nf-toc-toolbar="true"'), 'Barra de controles integrada do sumário deve existir');
    assert.ok(tocExtSrc.includes('data-nf-toc-update-btn="true"'), 'Botão "Atualizar sumário" acessível deve existir');
    assert.ok(tocExtSrc.includes('persistentSelected'), 'Clique no sumário deve manter seleção persistente');
    assert.ok(tocExtSrc.includes("e.key === 'Escape'"), 'Tecla Escape deve dispensar controles persistentes');

    // Functional check: real TOC update recalculates structure & page numbers
    const initialEntries: TableOfContentsEntry[] = [
      { id: 'e1', level: 1, title: 'Prólogo', pageNumber: 1, pageLabel: '1', anchorId: 'hd-1', sourceHeadingId: 'hd-1' },
    ];
    const block = createTocBlockData(initialEntries, { ...DEFAULT_TOC_STYLE, title: 'Sumário', fontFamily: 'Georgia' });
    const initialHtml =
      serializeTocBlockToHtml(block) +
      '<h1 id="hd-1">Prólogo Revisado</h1><p>Texto longo do prólogo.</p>' +
      '<div data-section-break="page">Quebra de Página</div>' +
      '<h1 id="hd-2">Capítulo 1 — Novo Título</h1><p>Conteúdo do capítulo.</p>';

    const { block: updatedPagesBlock, updatedCount } = updateTocBlockPagesOnly(block, [
      { id: 'e1', level: 1, title: 'Prólogo', pageNumber: 3, pageLabel: '3', anchorId: 'hd-1', sourceHeadingId: 'hd-1' },
    ]);
    assert.equal(updatedCount, 1);
    assert.equal(updatedPagesBlock.entries[0].pageNumber, 3, 'Atualização de páginas deve recalcular número de página');

    const updatedStructBlock = updateTocBlockStructure(block, [
      { id: 'e1', level: 1, title: 'Prólogo Revisado', pageNumber: 1, pageLabel: '1', anchorId: 'hd-1', sourceHeadingId: 'hd-1' },
      { id: 'e2', level: 1, title: 'Capítulo 1 — Novo Título', pageNumber: 2, pageLabel: '2', anchorId: 'hd-2', sourceHeadingId: 'hd-2' },
    ]);
    assert.equal(updatedStructBlock.entries.length, 2, 'Atualização de estrutura deve incluir novos títulos');
    assert.equal(updatedStructBlock.entries[0].title, 'Prólogo Revisado');
    assert.equal(updatedStructBlock.entries[1].pageNumber, 2);

    const { html: updatedHtml, replacedExisting } = updateEntireTocInHtml(initialHtml, updatedStructBlock.entries);
    assert.equal(replacedExisting, true, 'Deve substituir o bloco de sumário existente no local');
    const reparsed = parseTocBlockFromHtml(updatedHtml);
    assert.ok(reparsed && reparsed.entries.length === 2);
    assert.equal(reparsed!.entries[1].title, 'Capítulo 1 — Novo Título');
  });

  it('Regressão Part A/B: Conjugação morfológica de sinônimos, bloqueio de gibberish, entidades caseSensitive, remoção de IA no menu contextual, TOC NodeSelection e empacotamento Windows', async () => {
    const allSyns = (r: ReturnType<typeof lookupSynonyms>) =>
      r ? [...r.contextual, ...r.formal, ...r.simple, ...r.narrative] : [];

    // 1. Verb inflection in synonyms ("caminhavam" -> "andavam"/"marchavam"/"seguiam", NOT infinitives)
    const synCaminhavam = lookupSynonyms('caminhavam');
    assert.ok(synCaminhavam !== null);
    const listCaminhavam = allSyns(synCaminhavam).map((s) => s.toLowerCase());
    assert.ok(
      listCaminhavam.includes('andavam') && listCaminhavam.includes('marchavam'),
      `Esperado verbos conjugados no pretérito imperfeito plural (andavam, marchavam); obtido: ${listCaminhavam.join(', ')}`
    );
    assert.equal(listCaminhavam.includes('andar'), false, 'Não deve sugerir infinitivo "andar" para "caminhavam"');

    // Nominal feminine plural inflection
    const synMelancolicas = lookupSynonyms('melancólicas');
    assert.ok(synMelancolicas !== null);
    const listMelancolicas = allSyns(synMelancolicas).map((s) => s.toLowerCase());
    assert.ok(
      listMelancolicas.includes('tristes') && listMelancolicas.includes('abatidas'),
      `Esperado flexão feminino plural para "melancólicas"; obtido: ${listMelancolicas.join(', ')}`
    );

    // Expanded lexicon offline coverage & gibberish guard (including -mente)
    assert.ok(allSyns(lookupSynonyms('sussurrar')).includes('murmurar'));
    assert.ok(allSyns(lookupSynonyms('esperança')).includes('confiança'));
    assert.ok(allSyns(lookupSynonyms('por outro lado')).includes('em contrapartida'));
    assert.equal(lookupSynonyms('zxqvkjplm'), null);
    assert.equal(lookupSynonyms('zxqvkjplmmente'), null, 'Advérbio inventado com base absurda não deve gerar sinônimos');

    // 2. Hover parity & dialogue/ignored filter + HoverHighlightExtension import integrity
    const hoverExtSrc = fs.readFileSync(path.resolve('src/modules/word-hover-highlighting/HoverHighlightExtension.ts'), 'utf8');
    assert.ok(hoverExtSrc.includes("from '../editor/pmTextMapper'"), 'HoverHighlightExtension deve importar de pmTextMapper');
    assert.ok(hoverExtSrc.includes('mapping.toPmRange'), 'HoverHighlightExtension deve usar mapping.toPmRange');
    assert.equal(hoverExtSrc.includes('nf-hover-semantic'), false);

    const dialogueText = '— Caminhei rápido — disse ele.\nEla caminhou rápido também.';
    const hoverRes = detectHoverRepetitionAtOffset({
      text: dialogueText,
      offset: dialogueText.indexOf('rápido') + 2,
      scope: 'page',
      ignoreRepetitionsInDialogue: false,
    });
    assert.ok(hoverRes && hoverRes.occurrences.length === 2);

    const hoverResSkipSingle = detectHoverRepetitionAtOffset({
      text: dialogueText,
      offset: dialogueText.lastIndexOf('rápido') + 2,
      scope: 'page',
      ignoreRepetitionsInDialogue: true,
    });
    assert.equal(hoverResSkipSingle, null, 'Com apenas 1 ocorrência fora do diálogo, não há repetição');

    const multiDialogueText = '— Caminhei rápido — disse ele.\nEla caminhou rápido e sorriu rápido.';
    const hoverResSkipDialog = detectHoverRepetitionAtOffset({
      text: multiDialogueText,
      offset: multiDialogueText.lastIndexOf('rápido') + 2,
      scope: 'page',
      ignoreRepetitionsInDialogue: true,
    });
    assert.ok(hoverResSkipDialog && hoverResSkipDialog.occurrences.length === 2, 'Deve destacar apenas as 2 ocorrências fora do diálogo');

    // 3. Case-sensitive Named Entity detection
    const analyzer = new IncrementalManuscriptAnalyzer();
    const csEntity: NamedEntity = {
      id: 'ne-cs-1',
      projectId: 'p1',
      term: 'Eldoria',
      officialSpelling: 'Eldoria',
      category: 'Reino',
      variations: [],
      notes: '',
      approved: true,
      caseSensitive: true,
      createdAt: new Date().toISOString(),
    };
    const csAnalysis = analyzer.analyze({
      chapterId: 'ch-cs',
      text: 'O viajante falou sobre eldoria ontem.',
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
      namedEntities: [csEntity],
    });
    const csIssue = csAnalysis.spellIssues.find((s) => s.word === 'eldoria');
    assert.ok(csIssue, 'Com caseSensitive=true, "eldoria" em minúscula deve ser sinalizado');
    assert.equal(csIssue!.suggestions[0], 'Eldoria');

    // 4. ContextMenu: zero AI rewrite + antonym confirmation + Toc NodeSelection + ParagraphExtensions fonts
    const contextMenuSrc = fs.readFileSync(path.resolve('src/modules/editor/ContextMenu.tsx'), 'utf8');
    assert.equal(/Aprimorar trecho com IA|onAskAi/i.test(contextMenuSrc), false);
    const antonymsSlice = contextMenuSrc.slice(contextMenuSrc.indexOf("sectionOpen === 'antonyms'"));
    assert.ok(
      antonymsSlice.includes('setPendingReplacement(active ? null : preview)') &&
        antonymsSlice.includes('onReplaceText(menu.from, menu.to, pendingReplacement)'),
      'Antônimo deve exigir confirmação antes de substituir'
    );

    const novelEditorSrc = fs.readFileSync(path.resolve('src/modules/editor/NovelEditor.tsx'), 'utf8');
    assert.ok(novelEditorSrc.includes('NodeSelection.create'), 'Atualização do sumário deve preservar NodeSelection');

    const paraExtSrc = fs.readFileSync(path.resolve('src/modules/editor/ParagraphExtensions.ts'), 'utf8');
    assert.ok(paraExtSrc.includes('fontFamily:') && paraExtSrc.includes('fontSize:'), 'ParagraphFormatting deve preservar fontes de bloco');

    // 5. Packaging & dependency sanity
    const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
    assert.ok(pkg.devDependencies?.electron, 'package.json deve declarar electron');
    assert.ok(pkg.devDependencies?.['electron-builder'], 'package.json deve declarar electron-builder');
    assert.ok(pkg.scripts?.['electron:compile'], 'package.json deve declarar electron:compile');
    assert.ok(pkg.scripts?.['dist:win'], 'package.json deve declarar dist:win');
    assert.equal(pkg.devDependencies?.esbuild, '^0.27.0', 'esbuild deve resolver peer dependency do Vite 8 sem conflito');

    const eBuilderYml = fs.readFileSync(path.resolve('electron-builder.yml'), 'utf8');
    assert.ok(eBuilderYml.includes('- node_modules/**/*'), 'electron-builder.yml deve empacotar dependências transitivas');
  });

  it('Regressão Bugs 1-4: Estabilidade de destaques ao corrigir ortografia, atualização reativa de nome próprio/dicionário, contraste gramática vs repetição e blindagem contra Times New Roman no início do DOCX', async () => {
    // Bug 1: Estabilidade dos destaques durante correções sequenciais e integridade de expectedText / history / debounce
    const analyzer = new IncrementalManuscriptAnalyzer();
    const initialText =
      'O cavaleiro caminnhava muito rapidamente pela estrada sombria.\n' +
      'Os cavaleiros estava cansado da estrada sombria e longa.\n' +
      'Outro erro aqui: palvra errada.';
    const firstPass = analyzer.analyze({
      chapterId: 'ch-b1',
      text: initialText,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
      namedEntities: [],
    });
    assert.ok(firstPass.spellIssues.some((s) => s.word === 'caminnhava'));
    assert.ok(firstPass.repetitions.length > 0);
    assert.ok(firstPass.adverbs.length > 0);
    assert.ok(firstPass.grammarIssues.length > 0);

    // After correcting a single spell error, all other highlights (repetitions, adverbs, grammar, remaining spell) MUST remain active
    const fixedFirstText = initialText.replace('caminnhava', 'caminhava');
    const secondPass = analyzer.analyze({
      chapterId: 'ch-b1',
      text: fixedFirstText,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
      namedEntities: [],
    });
    assert.equal(secondPass.spellIssues.some((s) => s.word === 'caminnhava'), false);
    assert.ok(secondPass.spellIssues.some((s) => s.word === 'palvra'), 'Erros ortográficos restantes devem continuar marcados');
    assert.ok(secondPass.repetitions.length > 0, 'Destaques de repetição devem permanecer após correção ortográfica');
    assert.ok(secondPass.adverbs.length > 0, 'Destaques de advérbios devem permanecer após correção ortográfica');
    assert.ok(secondPass.grammarIssues.length > 0, 'Destaques gramaticais devem permanecer após correção ortográfica');

    const analysisExtSrc = fs.readFileSync(path.resolve('src/modules/editor/AnalysisExtension.ts'), 'utf8');
    assert.ok(
      analysisExtSrc.includes('mapped === DecorationSet.empty || mapped.find().length === 0'),
      'AnalysisExtension deve reconstruir destaques seguros se DecorationSet ficar vazio'
    );
    const useAnalysisSrc = fs.readFileSync(path.resolve('src/modules/nlp/useManuscriptAnalysis.ts'), 'utf8');
    assert.ok(
      useAnalysisSrc.includes('firstPendingAtRef') && useAnalysisSrc.includes('maxWait'),
      'useManuscriptAnalysis deve ter limite máximo de espera para não sofrer starvation em correções seguidas'
    );
    const contextMenuSrc = fs.readFileSync(path.resolve('src/modules/editor/ContextMenu.tsx'), 'utf8');
    assert.ok(
      contextMenuSrc.includes('onReplaceText(menu.spellIssue!.from, menu.spellIssue!.to, sug, menu.spellIssue!.word)'),
      'ContextMenu deve passar expectedText na correção ortográfica'
    );
    const popoverSrc = fs.readFileSync(path.resolve('src/modules/contextual-review/ContextualReviewPopover.tsx'), 'utf8');
    assert.ok(
      popoverSrc.includes('issue.expectedText ?? summary.word'),
      'ContextualReviewPopover deve enviar expectedText na correção'
    );
    const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    assert.ok(
      appSrc.includes('const syncedText = editorRef.current?.getPlainText() ?? plainText;') &&
        appSrc.includes('setCanonicalText(editorRef.current?.getPlainText() ?? nextText);') &&
        appSrc.includes('setCanonicalText(editorRef.current?.getPlainText() ?? data.chapter.contentText'),
      'App.tsx deve sincronizar canonicalText diretamente do ProseMirror após setContent programático'
    );

    // Bug 2: Nome próprio e dicionário pessoal atualizam imediatamente análise + painel Assistente Literário
    const loreText = 'Kaelorath atravessou as muralhas de Valdoria Antiga sem medo.';
    const beforeEntity = analyzer.analyze({
      chapterId: 'ch-b2',
      text: loreText,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
      namedEntities: [],
    });
    assert.ok(beforeEntity.spellIssues.some((s) => s.word === 'Kaelorath'));
    assert.ok(beforeEntity.spellIssues.some((s) => s.word === 'Valdoria'));

    const withProperName = analyzer.analyze({
      chapterId: 'ch-b2',
      text: loreText,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
      namedEntities: [
        {
          id: 'ne-b2-1',
          projectId: 'p1',
          term: 'Kaelorath',
          officialSpelling: 'Kaelorath',
          category: 'Personagem',
          variations: [],
          notes: '',
          approved: true,
          caseSensitive: false,
          createdAt: new Date().toISOString(),
        },
      ],
    });
    assert.equal(
      withProperName.spellIssues.some((s) => s.word === 'Kaelorath'),
      false,
      'Cadastrar nome próprio deve eliminar o erro ortográfico imediatamente'
    );

    const withCompoundPersonal = analyzer.analyze({
      chapterId: 'ch-b2',
      text: loreText,
      settings: DEFAULT_SETTINGS,
      personalWords: ['Valdoria Antiga'],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
      namedEntities: [],
    });
    assert.equal(
      withCompoundPersonal.spellIssues.some((s) => s.word === 'Valdoria'),
      false,
      'Dicionário pessoal deve reconhecer inclusive expressões compostas'
    );

    const assistantSrc = fs.readFileSync(path.resolve('src/modules/literary-assistant/LiteraryAssistantPanel.tsx'), 'utf8');
    assert.ok(
      assistantSrc.includes('+ Nome próprio') && assistantSrc.includes('onRegisterProperName'),
      'Assistente Literário deve permitir cadastrar nome próprio diretamente na aba Ortografia'
    );
    assert.ok(
      appSrc.includes('const handleRegisterProperName = useCallback') &&
        appSrc.indexOf('setBundle((prev) => (prev ? { ...prev, namedEntities: nextOptimistic') <
          appSrc.indexOf("fetch('/api/named-entities'"),
      'handleRegisterProperName deve atualizar o estado e reanalisar de forma otimista antes da requisição'
    );

    // Bug 3: Distinção clara de cores entre alertas gramaticais (verde esmeralda) e repetições (azul céu), migrando cores quentes legadas
    const indexCss = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
    assert.ok(indexCss.includes('--nf-cat-grammar: #16a34a;'), 'Gramática deve usar cor verde esmeralda (#16a34a), distinta de repetições e alertas quentes');
    assert.ok(indexCss.includes('--nf-cat-repetition: #0ea5e9;'), 'Repetições devem manter azul céu (#0ea5e9)');
    assert.equal(isInvalidRepetitionHighlightColor('rgba(234, 179, 8, 0.25)'), true, 'Cor amarela/âmbar antiga em repetição deve ser normalizada');
    assert.equal(isInvalidRepetitionHighlightColor('rgba(249, 115, 22, 0.30)'), true, 'Cor laranja antiga em repetição deve ser normalizada');
    assert.equal(isInvalidRepetitionHighlightColor(DEFAULT_SETTINGS.highlightColors.repModerate), false, 'Azul padrão de repetição deve ser preservado');

    // Bug 4: Início do documento DOCX não deve vazar Times New Roman via w:cs/w:eastAsia ou campo de sumário/página
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
        <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
      </Types>`
    );
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
      </Relationships>`
    );
    zip.file(
      'word/styles.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:docDefaults>
          <w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/></w:rPr></w:rPrDefault>
        </w:docDefaults>
        <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
          <w:name w:val="Normal"/>
          <w:rPr><w:rFonts w:cs="Times New Roman"/></w:rPr>
        </w:style>
      </w:styles>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p>
            <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>
            <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/></w:rPr><w:instrText>TOC \\o "1-3"</w:instrText></w:r>
            <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>
          </w:p>
          <w:p>
            <w:pPr><w:rPr><w:rFonts w:cs="Times New Roman"/></w:rPr></w:pPr>
            <w:r><w:t>Parágrafo inicial herdando a fonte real do documento.</w:t></w:r>
          </w:p>
          <w:p>
            <w:r><w:rPr><w:rFonts w:ascii="Comfortaa" w:hAnsi="Comfortaa"/></w:rPr><w:t>Segundo parágrafo do manuscrito.</w:t></w:r>
          </w:p>
          <w:p>
            <w:r><w:rPr><w:rFonts w:ascii="Comfortaa" w:hAnsi="Comfortaa"/></w:rPr><w:t>Terceiro parágrafo do manuscrito.</w:t></w:r>
          </w:p>
        </w:body>
      </w:document>`
    );
    const docxBuf = await zip.generateAsync({ type: 'nodebuffer' });
    const parsedDoc = await parseDocxPackage(docxBuf, 'font-start-test.docx');
    assert.equal(
      /Times New Roman/i.test(parsedDoc.html),
      false,
      `Início do documento não deve receber Times New Roman de fallback/campos; HTML obtido: ${parsedDoc.html}`
    );
    assert.equal(parsedDoc.documentModel.docDefaults?.fontFamily, 'Comfortaa');
  });

  it('43. Regressão: build-windows.bat não usa npm ci bloqueante e alertas gramaticais pt-BR detectam concordância, regência e crase sem falsos positivos', async () => {
    const batSrc = fs.readFileSync(path.resolve('build-windows.bat'), 'utf8');
    const mjsSrc = fs.readFileSync(path.resolve('scripts/build-windows.mjs'), 'utf8');
    assert.equal(/\bnpm\s+ci\b/i.test(batSrc), false, 'build-windows.bat não deve falhar com npm ci em lockfile multiplataforma');
    assert.equal(/\bnpm\s+ci\b/i.test(mjsSrc), false, 'scripts/build-windows.mjs não deve depender de npm ci');
    assert.ok(batSrc.includes('npm install --no-audit --no-fund'), 'build-windows.bat deve usar npm install resiliente');
    assert.ok(batSrc.includes('del /f /q "package-lock.json"'), 'build-windows.bat deve regenerar package-lock.json caso esteja incompatível no Windows');

    const analyzer = new IncrementalManuscriptAnalyzer();
    const badText = [
      'Naquela noite, os meninos estava perdidos e nós foi procurar ajuda.',
      'Eles estava com frio e a gente vamos voltar logo.',
      'O cavaleiro chegaram ao portão com muitos livro nas mãos.',
      'As meninas estavam cansado após abrir o porta da torre.',
      'Haviam três dragões no céu e fazem seis anos que ninguém os via.',
      'Há dois anos atrás ele disse mas porém prefiro mais ficar aqui.',
      'Talvez isso não seje justo, há menas água entre eu e você.',
      'Correu as pressas à fazer tudo sem pensar  duas vezes .',
    ].join('\n');

    const resBad = analyzer.analyze({
      chapterId: 'ch-gram-full',
      text: badText,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });

    const rules = new Set(resBad.grammarIssues.map((g) => g.ruleId));
    assert.ok(rules.has('concordancia-plural-verbo-singular'), 'Deve detectar "os meninos estava" em minúsculas');
    assert.ok(rules.has('concordancia-pronome-verbo'), 'Deve detectar "nós foi" / "eles estava" / "a gente vamos"');
    assert.ok(rules.has('concordancia-singular-verbo-plural'), 'Deve detectar "O cavaleiro chegaram"');
    assert.ok(rules.has('concordancia-determinante-plural'), 'Deve detectar "muitos livro"');
    assert.ok(rules.has('concordancia-predicativo-plural'), 'Deve detectar "As meninas estavam cansado"');
    assert.ok(rules.has('concordancia-genero-masc-fem'), 'Deve detectar "o porta"');
    assert.ok(rules.has('verbo-haver-impessoal'), 'Deve detectar "Haviam três dragões"');
    assert.ok(rules.has('verbo-fazer-tempo-impessoal'), 'Deve detectar "fazem seis anos"');
    assert.ok(rules.has('pleonasmo-vicioso'), 'Deve detectar "Há dois anos atrás"');
    assert.ok(rules.has('dupla-conjuncao-adversativa'), 'Deve detectar "mas porém"');
    assert.ok(rules.has('forma-verbal-nao-padrao'), 'Deve detectar "seje" / "menas"');
    assert.ok(rules.has('regencia-preferir-intensificador'), 'Deve detectar "prefiro mais"');
    assert.ok(rules.has('regencia-entre-eu'), 'Deve detectar "entre eu e"');
    assert.ok(rules.has('crase-obrigatoria-locucao'), 'Deve detectar "as pressas"');
    assert.ok(rules.has('crase-proibida-verbo-pronome'), 'Deve detectar "à fazer"');
    assert.ok(rules.has('espaco-duplo'), 'Deve detectar espaço duplo');
    assert.ok(rules.has('espaco-antes-pontuacao'), 'Deve detectar espaço antes de ponto final');

    // Clique em espaço duplicado deve retornar resumo com o alerta gramatical
    const doubleSpaceIssue = resBad.grammarIssues.find((g) => g.ruleId === 'espaco-duplo');
    assert.ok(doubleSpaceIssue);
    const spaceSummary = analyzeWordAtOffset({
      text: badText,
      offset: doubleSpaceIssue!.from + 1,
      analysis: resBad,
      namedEntities: [],
    });
    assert.ok(
      spaceSummary && spaceSummary.issues.some((i) => i.kind === 'grammar'),
      'Clicar sobre espaço duplicado deve abrir alerta gramatical no popover'
    );

    // Zero falsos positivos em construções portuguesas válidas
    const validText = [
      'O rei e a rainha foram ao salão, mas todos os guardas estavam atentos.',
      'A maioria das pessoas foram embora cedo, porque eles já haviam saído antes.',
      'No dia a dia, ele chegou a tempo com pagamento à vista.',
      'Sem os amigos era impossível vencer, mesmo sabendo quem as controlava nas sombras.',
      'Cada um de nós estava ciente de que as sempre belas estrelas iluminavam a noite.',
    ].join('\n');

    const resValid = analyzer.analyze({
      chapterId: 'ch-gram-valid',
      text: validText,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });
    assert.equal(
      resValid.grammarIssues.length,
      0,
      `Frases corretas em pt-BR não devem gerar falsos positivos; alertas obtidos: ${JSON.stringify(resValid.grammarIssues)}`
    );
  });

  it('44. Regressão: Sumário sem azul de hiperlink, absorção de Índice com espaçadores, zero sumário fantasma no fim do documento, remoção completa e template padrão Romance 80k', async () => {
    // 1. Hyperlink blue sanitization
    assert.equal(sanitizeTocColor('#1155CC'), undefined);
    assert.equal(sanitizeTocColor('#0000ff'), undefined);
    assert.equal(sanitizeTocColor('#0563c1'), undefined);
    assert.equal(sanitizeTocColor('rgb(17, 85, 204)'), undefined);
    assert.equal(sanitizeTocColor('#ffffff'), '#ffffff');
    assert.equal(sanitizeTocColor('#1e293b'), '#1e293b');

    // 2. Coalesce legacy TOC absorbs preceding "Índice" heading separated by blank paragraphs and cleans removal
    const legacyHtml =
      '<p><span style="color: #1155CC"><strong>Índice</strong></span></p>' +
      '<p></p>' +
      '<p class="nf-toc-line" data-toc-level="1" data-toc-title="Prólogo" data-toc-page="2" data-toc-origin="google-docs" style="color: #1155cc">Prólogo 2</p>' +
      '<p>Corpo do texto real.</p>';
    const coalesced = coalesceLegacyTocHtml(legacyHtml);
    assert.equal(
      /<p[^>]*>[\s\S]*Índice[\s\S]*<\/p>/i.test(coalesced),
      false,
      'Título Índice anterior com espaçador deve ser absorvido dentro do bloco de sumário'
    );
    const parsedCoalesced = parseTocBlockFromHtml(coalesced);
    assert.ok(parsedCoalesced);
    assert.equal(parsedCoalesced!.title, 'Índice');
    assert.equal(parsedCoalesced!.entries[0].color, undefined, 'Azul de hiperlink deve ser removido da entrada');

    const removedHtml = removeTocFromHtml(coalesced);
    assert.equal(hasTocInHtml(removedHtml), false, 'Remoção de sumário deve eliminar todos os blocos de sumário');
    assert.ok(removedHtml.includes('Corpo do texto real.'), 'Corpo principal deve permanecer intacto após remoção');

    // 3. OOXML import: trailing internal hyperlink after prose must NOT generate ghost TOC at document end
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
      </Types>`
    );
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
      </Relationships>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p>
            <w:r><w:rPr><w:color w:val="1155CC"/></w:rPr><w:t>Índice</w:t></w:r>
          </w:p>
          <w:p/>
          <w:p>
            <w:pPr><w:tabs><w:tab w:val="right" w:pos="9000" w:leader="dot"/></w:tabs></w:pPr>
            <w:hyperlink w:anchor="h.cap1">
              <w:r><w:rPr><w:color w:val="1155CC"/></w:rPr><w:t>Capítulo 1</w:t><w:tab/><w:t>3</w:t></w:r>
            </w:hyperlink>
          </w:p>
          <w:p><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:r><w:t>Capítulo 1</w:t></w:r></w:p>
          <w:p><w:r><w:t>Este parágrafo contém prosa narrativa longa o suficiente para marcar claramente a entrada no corpo do livro.</w:t></w:r></w:p>
          <w:p>
            <w:pPr><w:tabs><w:tab w:val="right" w:pos="9000"/></w:tabs></w:pPr>
            <w:hyperlink w:anchor="h.nota_final">
              <w:r><w:t>Veja o apêndice de notas finais 12</w:t></w:r>
            </w:hyperlink>
          </w:p>
        </w:body>
      </w:document>`
    );
    const docxBuf = await zip.generateAsync({ type: 'nodebuffer' });
    const parsedDocx = await parseDocxPackage(docxBuf, 'no-ghost-toc.docx');
    const blockCount = (parsedDocx.html.match(/data-nf-toc-block="true"/g) || []).length;
    assert.equal(blockCount, 1, 'Deve existir exatamente 1 bloco de sumário no início e nenhum fantasma no final');
    assert.equal(/1155cc/i.test(parsedDocx.html), false, 'Cor azul padrão de link (#1155CC) não deve permanecer no sumário');
    assert.ok(parsedDocx.html.includes('Veja o apêndice de notas finais 12'), 'Link no fim do corpo deve continuar texto normal');

    // 4. Electron main hides black menu bar & uses clean title
    const electronMain = fs.readFileSync(path.resolve('electron/main.ts'), 'utf8');
    assert.ok(electronMain.includes('Menu.setApplicationMenu(null)'), 'Janela desktop não deve exibir barra File/Edit/View/Window');
    assert.ok(electronMain.includes("title: 'NovelForge'"), 'Título da janela desktop deve ser apenas NovelForge');

    // 5. Default project template falls back to Romance 80k & ProjectHome hides Light Novel card
    const homeSrc = fs.readFileSync(path.resolve('src/modules/projects/ProjectHome.tsx'), 'utf8');
    assert.equal(homeSrc.includes("{ id: 'light_novel', label: 'Light Novel' }"), false, 'Card Light Novel deve ser removido da Home');
    const db = await getDb();
    const cleanupProject = (projectId: string) => {
      const chRows = queryAll<{ id: string }>(db, 'SELECT id FROM chapters WHERE project_id = ?', [projectId]);
      for (const c of chRows) {
        db.run('DELETE FROM scenes WHERE chapter_id = ?', [c.id]);
        db.run('DELETE FROM chapter_versions WHERE chapter_id = ?', [c.id]);
        db.run('DELETE FROM revision_comments WHERE chapter_id = ?', [c.id]);
        db.run('DELETE FROM recovery_snapshots WHERE chapter_id = ?', [c.id]);
      }
      db.run('DELETE FROM chapters WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM volumes WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM writing_habits WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM named_entities WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM notes WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM bookmarks WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM characters WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM worldbuilding WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM timeline_events WHERE project_id = ?', [projectId]);
      runSql(db, 'DELETE FROM projects WHERE id = ?', [projectId]);
    };

    const createdDefault = createProjectWithTemplate(db, { name: 'Teste Romance 80k' });
    try {
      assert.equal(createdDefault.project.wordGoal, 80000);
      assert.equal(createdDefault.project.genre, 'Romance');
      const bundleOrig = getProjectBundle(db, createdDefault.project.id);
      assert.ok(bundleOrig);
      const restored = importProjectBundle(db, bundleOrig!, {
        driveSync: {
          provider: 'google_drive',
          projectFileId: 'drive-file-123',
          projectFileName: 'Teste Romance 80k.nfbackup.json',
          autoSaveEnabled: true,
        },
      });
      try {
        assert.notEqual(restored.project.id, createdDefault.project.id);
        const restoredBundle = getProjectBundle(db, restored.project.id);
        assert.ok(restoredBundle);
        assert.equal(restoredBundle!.project.driveSync?.projectFileId, 'drive-file-123');
        assert.equal(restoredBundle!.project.driveSync?.autoSaveEnabled, true);
        assert.equal(restoredBundle!.chapters.length, bundleOrig!.chapters.length);
      } finally {
        cleanupProject(restored.project.id);
      }
    } finally {
      cleanupProject(createdDefault.project.id);
    }
  });

  it('45. Regressão: Repetições permanentes na página, foco no hover, isolamento de travessão, sinônimos expandidos, zero TOC por PAGEREF em SDT, contagem de seção H1/H2/H3, localizar sem substituir e localhost no Electron', async () => {
    // 1. Default repetitionScope is 'page' with page threshold 2 and marks ALL occurrences on the page
    assert.equal(DEFAULT_SETTINGS.repetitionScope, 'page');
    assert.equal(DEFAULT_SETTINGS.repetitionThresholds.page, 2);

    const analyzer = new IncrementalManuscriptAnalyzer();
    const repText =
      'A espada brilhou na mão do cavaleiro. No corredor escuro, outra espada caiu longe da primeira espada.';
    const repRes = analyzer.analyze({
      chapterId: 'ch-rep-all',
      text: repText,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });
    const espadaReps = repRes.repetitions.filter((r) => r.word.toLowerCase() === 'espada');
    assert.equal(espadaReps.length, 3, 'Todas as 3 ocorrências repetidas de "espada" devem ficar destacadas permanentemente');

    // Extra standalone occurrence alongside repeated phrase still flags all standalone/phrase tokens properly
    const mixedPhraseText =
      'Eles já haviam partido cedo. Outros viajantes já haviam passado, mas ainda haviam marcas na neve.';
    const mixedRes = analyzer.analyze({
      chapterId: 'ch-mixed-phrase',
      text: mixedPhraseText,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });
    const phraseHaviam = mixedRes.repetitions.filter((r) => r.word.toLowerCase() === 'já haviam');
    const singleHaviam = mixedRes.repetitions.filter((r) => r.word.toLowerCase() === 'haviam');
    assert.equal(phraseHaviam.length, 2, 'As 2 ocorrências da frase composta "já haviam" devem ser sinalizadas');
    assert.equal(singleHaviam.length, 1, 'A ocorrência isolada extra de "haviam" fora da frase composta também deve ser sinalizada');

    // 2. Dialogue (—) isolation across CR/LF/LS/PS must NOT hide highlights on subsequent narrative paragraphs
    for (const sep of ['\n', '\r\n', '\r', '\u2028', '\u2029']) {
      const dlgText =
        `— A espada brilhou na sala.${sep}` +
        'Depois disso, a espada permaneceu silenciosa sobre a mesa enquanto a mesma espada refletia a luz da vela.';
      const dlgSettings = {
        ...DEFAULT_SETTINGS,
        ignoreRepetitionsInDialogue: true,
      };
      const dlgRes = analyzer.analyze({
        chapterId: 'ch-dlg-iso',
        text: dlgText,
        settings: dlgSettings,
        personalWords: [],
        ignoredRuleKeys: [],
        habits: [],
        spellChecker: sharedSpell,
      });
      const nonDlgReps = dlgRes.repetitions.filter(
        (r) => r.word.toLowerCase() === 'espada' && r.from > dlgText.indexOf(sep)
      );
      assert.equal(
        nonDlgReps.length,
        2,
        `Parágrafo após diálogo não iniciado com travessão deve manter destaques (separador ${JSON.stringify(sep)})`
      );

      const narrativeEspadaOffset = dlgText.lastIndexOf('espada') + 2;
      const hoverAfterDlg = detectHoverRepetitionAtOffset({
        text: dlgText,
        offset: narrativeEspadaOffset,
        scope: 'page',
        analysis: dlgRes,
        ignoreRepetitionsInDialogue: true,
      });
      assert.ok(hoverAfterDlg !== null, 'Hover em parágrafo narrativo após diálogo deve detectar ocorrências');
      assert.equal(hoverAfterDlg!.occurrences.length, 2, 'Hover não deve incluir a ocorrência do diálogo nem ocultar as do parágrafo narrativo');
    }

    // 3. Hover focus CSS & Find-only support
    const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
    assert.ok(css.includes('.nf-hover-focus-active'), 'CSS deve suportar ocultamento de outros destaques durante hover');
    const findModalSrc = fs.readFileSync(path.resolve('src/modules/editor/FindReplaceModal.tsx'), 'utf8');
    assert.ok(findModalSrc.includes('onJumpToMatch'), 'Modal de busca deve suportar navegação entre ocorrências sem substituir');

    // 4. Automatic expanded Portuguese synonyms & inflections
    for (const probe of ['fazer', 'porta', 'olha', 'corações', 'belíssimo', 'fazendo']) {
      const syn = lookupSynonyms(probe);
      assert.ok(
        syn && (syn.contextual.length > 0 || syn.narrative.length > 0 || syn.formal.length > 0),
        `Deveria encontrar sinônimos para "${probe}"`
      );
    }

    // 5. OOXML SDT with only PAGEREF cross-reference at end of body must NOT create a ghost TOC
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
      </Types>`
    );
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
      </Relationships>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:r><w:t>Capítulo Um</w:t></w:r></w:p>
          <w:p><w:r><w:t>Este é um texto narrativo suficientemente longo para iniciar claramente o corpo do romance.</w:t></w:r></w:p>
          <w:sdt>
            <w:sdtPr><w:docPartObj><w:docPartGallery w:val="CrossRef"/></w:docPartObj></w:sdtPr>
            <w:sdtContent>
              <w:p><w:r><w:instrText> PAGEREF _Ref123 \\h </w:instrText><w:t>Veja página 14</w:t></w:r></w:p>
            </w:sdtContent>
          </w:sdt>
        </w:body>
      </w:document>`
    );
    const noGhostBuf = await zip.generateAsync({ type: 'nodebuffer' });
    const noGhostParsed = await parseDocxPackage(noGhostBuf, 'sdt-pageref-end.docx');
    assert.equal(hasTocInHtml(noGhostParsed.html), false, 'SDT com PAGEREF no fim do documento não deve criar sumário fantasma');
    assert.equal(noGhostParsed.documentModel.hasImportedToc, false);

    // 6. Focused H1/H2/H3 chapter word count excludes heading text itself & handles same-page headings
    const blocks = [
      { type: 'heading', level: 1, text: 'Título Capítulo Um', from: 0, to: 20 },
      { type: 'paragraph', text: 'Um dois três quatro.', from: 20, to: 42 },
      { type: 'paragraph', text: 'Cinco seis.', from: 42, to: 55 },
      { type: 'heading', level: 2, text: 'Subtítulo Seção Dois', from: 55, to: 77 },
      { type: 'paragraph', text: 'Sete oito nove.', from: 77, to: 94 },
      { type: 'heading', level: 3, text: 'Cena Três', from: 94, to: 105 },
      { type: 'paragraph', text: 'Dez.', from: 105, to: 111 },
    ];
    const s1 = computeFocusedSectionStats(blocks, 25);
    assert.equal(s1.hasSections, true);
    assert.equal(s1.sectionTitle, 'Título Capítulo Um');
    assert.equal(s1.wordCount, 6, 'Deve contar apenas as 6 palavras do corpo entre Título 1 e Título 2, sem contar o título');

    const s2 = computeFocusedSectionStats(blocks, 80);
    assert.equal(s2.sectionTitle, 'Subtítulo Seção Dois');
    assert.equal(s2.wordCount, 3);

    const s3 = computeFocusedSectionStats(blocks, 95);
    assert.equal(s3.sectionTitle, 'Cena Três');
    assert.equal(s3.wordCount, 1);

    // 7. Electron desktop server origin uses localhost (Firebase Auth authorized by default)
    const electronSrc = fs.readFileSync(path.resolve('electron/main.ts'), 'utf8');
    assert.ok(electronSrc.includes('http://localhost:'), 'Electron deve usar localhost em vez de 127.0.0.1 para login Google');
  });

  it('46. Regressão: Exclusão completa de Sumário no fim do documento, hover em palavras de 3 letras, contador de capítulo na rolagem e salto alinhado ao topo', () => {
    // 1. ProseMirror schema & comprehensive TOC keyboard/button deletion tests
    const tocSchema = new Schema({
      nodes: {
        doc: { content: 'block+' },
        paragraph: { group: 'block', content: 'text*', toDOM: () => ['p', 0] },
        sectionBreak: { group: 'block', atom: true, toDOM: () => ['div', { 'data-section-break': 'page' }] },
        tocBlock: { group: 'block', atom: true, selectable: true, toDOM: () => ['div', { 'data-nf-toc-block': 'true' }] },
        text: { inline: true },
      },
    });

    const hasTocNode = (state: EditorState): boolean => {
      let found = false;
      state.doc.descendants((n) => {
        if (n.type.name === 'tocBlock') found = true;
      });
      return found;
    };

    const makeDocWithTrailingToc = (withBreak = false) => {
      const nodes = [tocSchema.nodes.paragraph.create(null, tocSchema.text('Parágrafo acima do sumário.'))];
      if (withBreak) nodes.push(tocSchema.nodes.sectionBreak.create());
      nodes.push(tocSchema.nodes.tocBlock.create());
      return tocSchema.nodes.doc.create(null, nodes);
    };

    // 1a. Delete pressed at end of preceding paragraph removes trailing tocBlock (and preserves paragraph text)
    {
      const doc = makeDocWithTrailingToc(false);
      const endOfPara = 1 + 'Parágrafo acima do sumário.'.length;
      let state = EditorState.create({
        doc,
        selection: TextSelection.create(doc, endOfPara),
      });
      let afterDeletedCalled = false;
      const handled = handleTocKeyboardDeletion({
        state,
        dispatch: (tr) => {
          state = state.apply(tr);
        },
        nodeName: 'tocBlock',
        direction: 'delete',
        onAfterTocDeleted: () => {
          afterDeletedCalled = true;
        },
      });
      assert.equal(handled, true, 'Delete no fim do parágrafo acima deve tratar exclusão do sumário');
      assert.equal(hasTocNode(state), false, 'tocBlock no fim do documento deve ser removido com Delete');
      assert.equal(afterDeletedCalled, true);
      assert.equal(state.doc.textContent, 'Parágrafo acima do sumário.');
    }

    // 1b. Delete pressed at end of paragraph separated from trailing tocBlock by subtle page break
    {
      const doc = makeDocWithTrailingToc(true);
      const endOfPara = 1 + 'Parágrafo acima do sumário.'.length;
      let state = EditorState.create({
        doc,
        selection: TextSelection.create(doc, endOfPara),
      });
      const handled = handleTocKeyboardDeletion({
        state,
        dispatch: (tr) => {
          state = state.apply(tr);
        },
        nodeName: 'tocBlock',
        direction: 'delete',
      });
      assert.equal(handled, true);
      assert.equal(hasTocNode(state), false, 'tocBlock após quebra de página sutil deve ser removido com Delete');
    }

    // 1c. Drag/range TextSelection spanning from preceding paragraph across tocBlock into following paragraph removes tocBlock
    {
      const docWithAfter = tocSchema.nodes.doc.create(null, [
        tocSchema.nodes.paragraph.create(null, tocSchema.text('Parágrafo acima do sumário.')),
        tocSchema.nodes.tocBlock.create(),
        tocSchema.nodes.paragraph.create(null, tocSchema.text('Parágrafo abaixo.')),
      ]);
      let state = EditorState.create({
        doc: docWithAfter,
        selection: TextSelection.create(docWithAfter, 10, docWithAfter.content.size - 2),
      });
      const handled = handleTocKeyboardDeletion({
        state,
        dispatch: (tr) => {
          state = state.apply(tr);
        },
        nodeName: 'tocBlock',
        direction: 'delete',
      });
      assert.equal(handled, true);
      assert.equal(hasTocNode(state), false, 'Seleção de texto abrangendo o sumário deve excluí-lo');
    }

    // 1d. AllSelection deletes tocBlock and leaves a valid empty paragraph
    {
      const doc = makeDocWithTrailingToc(false);
      let state = EditorState.create({
        doc,
        selection: new AllSelection(doc),
      });
      const handled = handleTocKeyboardDeletion({
        state,
        dispatch: (tr) => {
          state = state.apply(tr);
        },
        nodeName: 'tocBlock',
        direction: 'backspace',
      });
      assert.equal(handled, true);
      assert.equal(hasTocNode(state), false);
      assert.ok(state.doc.childCount >= 1);
    }

    // 1e. NodeSelection directly on tocBlock + Backspace at start of following paragraph
    {
      const doc = tocSchema.nodes.doc.create(null, [
        tocSchema.nodes.tocBlock.create(),
        tocSchema.nodes.paragraph.create(null, tocSchema.text('Capítulo 1')),
      ]);
      let stateNodeSel = EditorState.create({
        doc,
        selection: NodeSelection.create(doc, 0),
      });
      assert.equal(
        handleTocKeyboardDeletion({
          state: stateNodeSel,
          dispatch: (tr) => {
            stateNodeSel = stateNodeSel.apply(tr);
          },
          nodeName: 'tocBlock',
          direction: 'backspace',
        }),
        true
      );
      assert.equal(hasTocNode(stateNodeSel), false);

      let stateAfter = EditorState.create({
        doc,
        selection: TextSelection.create(doc, 2),
      });
      assert.equal(
        handleTocKeyboardDeletion({
          state: stateAfter,
          dispatch: (tr) => {
            stateAfter = stateAfter.apply(tr);
          },
          nodeName: 'tocBlock',
          direction: 'backspace',
        }),
        true
      );
      assert.equal(hasTocNode(stateAfter), false);
    }

    // Structural check: TocEntryExtension uses stopEvent & does not trap selection with isolating/draggable
    const tocExtSrc = fs.readFileSync(path.resolve('src/modules/editor/TocEntryExtension.tsx'), 'utf8');
    assert.ok(tocExtSrc.includes('stopEvent: shouldStopTocNodeViewEvent'), 'NodeView do sumário deve impedir ProseMirror de interceptar cliques em Remover');
    assert.equal(tocExtSrc.includes('isolating: true'), false);
    assert.equal(tocExtSrc.includes('draggable: true'), false);

    // 2. Hover repetition detection on 3-character words (content words by default; functional words only when opted-in)
    const shortWordsText =
      'Não sei o que ele era nem por que não foi lá, embora era tarde e foi assim. O sol e a voz do mar; a voz voltou sob o sol.';
    for (const target of ['sol', 'voz']) {
      const idx = shortWordsText.indexOf(target);
      assert.ok(idx >= 0);
      const res = detectHoverRepetitionAtOffset({
        text: shortWordsText,
        offset: idx + 1,
        scope: 'page',
      });
      assert.ok(res !== null && res.occurrences.length >= 2, `Hover deve destacar palavra de conteúdo de 3 letras "${target}" por padrão`);
    }
    for (const target of ['Não', 'que', 'era', 'foi']) {
      const idx = shortWordsText.indexOf(target);
      assert.ok(idx >= 0);
      const resOptIn = detectHoverRepetitionAtOffset({
        text: shortWordsText,
        offset: idx + 1,
        scope: 'page',
        ignoreFunctionalWordsInRepetition: false,
      });
      assert.ok(
        resOptIn !== null && resOptIn.occurrences.length >= 2,
        `Hover deve destacar palavra funcional curta "${target}" quando ignoreFunctionalWordsInRepetition = false`
      );
    }

    // 2-char words must still be ignored
    const twoCharRes = detectHoverRepetitionAtOffset({
      text: 'De dia e de noite ele lia.',
      offset: 1,
      scope: 'page',
    });
    assert.equal(twoCharRes, null, 'Palavras de 2 letras continuam ignoradas no foco por hover');

    // NFD decomposed 3-letter word ("não" decomposed as n + a + combining tilde + o)
    const nfdText = 'na\u0303o disse nada e na\u0303o voltou.';
    const nfdRes = detectHoverRepetitionAtOffset({
      text: nfdText,
      offset: 2,
      scope: 'page',
      ignoreFunctionalWordsInRepetition: false,
    });
    assert.ok(nfdRes !== null && nfdRes.occurrences.length === 2, 'Palavras de 3 letras com acento NFD devem ser detectadas no hover quando palavras funcionais estão habilitadas');

    // Real rendered page boundaries (> 280 words on same sheet still count as same page via getPageForOffset)
    const filler = Array.from({ length: 320 }, (_, i) => `palavra${i}`).join(' ');
    const longSameSheet = `luz ${filler} luz`;
    const fakePageRes = detectHoverRepetitionAtOffset({
      text: longSameSheet,
      offset: 1,
      scope: 'page',
    });
    assert.equal(fakePageRes, null, 'Sem mapa real de página, 320 palavras separariam a página em 280');
    const realPageRes = detectHoverRepetitionAtOffset({
      text: longSameSheet,
      offset: 1,
      scope: 'page',
      getPageForOffset: () => 1,
    });
    assert.ok(realPageRes !== null && realPageRes.occurrences.length === 2, 'Com paginação real da folha, ocorrências na mesma página são destacadas');

    // 3. Scroll-based focused section word count transitions automatically as headings pass upper viewport
    const scrollBlocks = [
      { type: 'paragraph', text: 'Dedicatória inicial.', from: 0, to: 22 },
      { type: 'heading', level: 1, text: 'Capítulo 1', from: 22, to: 34 },
      { type: 'paragraph', text: 'Um dois três quatro cinco.', from: 34, to: 62 },
      { type: 'heading', level: 1, text: 'Capítulo 2', from: 62, to: 74 },
      { type: 'paragraph', text: 'Seis sete.', from: 74, to: 86 },
    ];
    // At top of doc before Capítulo 1 reaches activation line (e.g. 160px)
    const posPre = resolveScrollFocusedCursorPos(
      [
        { pmPos: 22, level: 1, topPx: 300 },
        { pmPos: 62, level: 1, topPx: 950 },
      ],
      160
    );
    assert.equal(computeFocusedSectionStats(scrollBlocks, posPre).sectionTitle, 'Pré-texto');
    assert.equal(computeFocusedSectionStats(scrollBlocks, posPre).wordCount, 2);

    // Scrolled so Capítulo 1 is at top (or scrolled above top) while Capítulo 2 is still below
    const posCap1 = resolveScrollFocusedCursorPos(
      [
        { pmPos: 22, level: 1, topPx: -240 },
        { pmPos: 62, level: 1, topPx: 420 },
      ],
      160
    );
    assert.equal(computeFocusedSectionStats(scrollBlocks, posCap1).sectionTitle, 'Capítulo 1');
    assert.equal(computeFocusedSectionStats(scrollBlocks, posCap1).wordCount, 5);

    // Scrolled so Capítulo 2 enters upper zone
    const posCap2 = resolveScrollFocusedCursorPos(
      [
        { pmPos: 22, level: 1, topPx: -900 },
        { pmPos: 62, level: 1, topPx: 40 },
      ],
      160
    );
    assert.equal(computeFocusedSectionStats(scrollBlocks, posCap2).sectionTitle, 'Capítulo 2');
    assert.equal(computeFocusedSectionStats(scrollBlocks, posCap2).wordCount, 2);

    // 4. NovelEditor wires scroll section tracking and top-aligned jumpToPmPos
    const editorSrc = fs.readFileSync(path.resolve('src/modules/editor/NovelEditor.tsx'), 'utf8');
    assert.ok(editorSrc.includes('resolveScrollFocusedCursorPos'), 'handleCanvasScroll deve atualizar contagem de capítulo pela rolagem');
    assert.ok(
      editorSrc.includes('scrollToWritingTop') && editorSrc.includes('preventScroll: true'),
      'jumpToPmPos deve posicionar o capítulo no topo da área de escrita abaixo da barra superior'
    );
  });
});

describe('41. Regressão: Sumário nunca criado por padrão e foco por hover sem negrito', () => {
  it('Schema real do TipTap usa paragraph como bloco padrão (nunca tocBlock) e novos manuscritos nascem sem sumário', async () => {
    const schema = getSchema([
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
        link: false,
        underline: false,
      }),
      Underline,
      TextStyle,
      FontSize,
      LineHeight,
      Color,
      Highlight.configure({ multicolor: true }),
      QuotedFontFamily,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Subscript,
      Superscript,
      Link.configure({ openOnClick: false }),
      RichImageExtension,
      Table.configure({ resizable: true }),
      TableRow,
      TableCell,
      TableHeader,
      ParagraphFormatting,
      EditorialShortcutsExtension,
      TocBlockNode,
      TocEntryNode,
      SectionBreakNode,
      FootnoteNode,
    ]);

    assert.equal(
      schema.topNodeType.contentMatch.defaultType?.name,
      'paragraph',
      'O bloco padrão do documento ProseMirror deve ser paragraph, nunca tocBlock'
    );
    assert.equal(Object.keys(schema.nodes)[0], 'paragraph', 'paragraph deve vir antes de tocBlock no schema');

    const emptyDoc = schema.topNodeType.createAndFill();
    assert.ok(emptyDoc, 'Documento vazio deve ser criado');
    assert.equal(emptyDoc!.toString(), 'doc(paragraph)', 'Documento vazio nunca pode conter tocBlock automático');

    // Deleting the single tocBlock in a document must replace it with paragraph, never another tocBlock
    const tocOnlyDoc = schema.node('doc', null, [schema.node('tocBlock', { tocId: 'toc-test-1' })]);
    const state = EditorState.create({
      schema,
      doc: tocOnlyDoc,
      selection: NodeSelection.create(tocOnlyDoc, 0),
    });
    let dispatchedDoc = state.doc;
    const handled = handleTocKeyboardDeletion({
      state,
      dispatch: (tr) => {
        dispatchedDoc = tr.doc;
      },
      nodeName: 'tocBlock',
      direction: 'delete',
    });
    assert.equal(handled, true);
    assert.equal(dispatchedDoc.toString(), 'doc(paragraph)', 'Excluir o último tocBlock deve restaurar paragraph vazio');

    // All new project templates start without any TOC block
    const db = await getDb();
    for (const template of ['light_novel', 'novel', 'short_story', 'blank'] as const) {
      const created = createProjectWithTemplate(db, {
        name: `Sem Sumario ${template}`,
        template,
      });
      for (const ch of created.chapters) {
        assert.equal(hasTocInHtml(ch.contentHtml), false, `Template ${template} não deve criar sumário por padrão`);
      }
    }
  });

  it('CSS de foco por hover mantém ocultação de outros destaques sem aplicar negrito', () => {
    const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
    const hoverRuleMatch = css.match(/\.nf-dec-hover,\s*\.nf-hover-rep\s*\{[\s\S]*?\}/);
    assert.ok(hoverRuleMatch, 'Regra .nf-dec-hover / .nf-hover-rep deve existir em src/index.css');
    assert.equal(
      /font-weight\s*:/i.test(hoverRuleMatch![0]),
      false,
      'Palavras em foco no hover não devem receber font-weight/negrito'
    );
    const activeRuleMatch = css.match(/\.nf-dec-hover-active\s*\{[\s\S]*?\}/);
    assert.ok(activeRuleMatch);
    assert.equal(
      /font-weight\s*:/i.test(activeRuleMatch![0]),
      false,
      '.nf-dec-hover-active não deve aplicar negrito'
    );
    assert.ok(
      css.includes('.nf-hover-focus-active .nf-dec-spell:not(.nf-dec-hover)'),
      'Efeito de ocultar outros destaques durante o foco por hover deve permanecer ativo'
    );
  });
});

describe('42. Correção Completa NovelForge — Repetições, Desativação Total, Gramática pt-BR, Cronômetro, Tela Inicial, Performance 100k+ e Desktop/OAuth', () => {
  it('Teste 1 & 2: Destaca "varinha" imediatamente sem hover e NÃO polui conectivo comum "que", mas sinaliza queísmo real', () => {
    const analyzer = new IncrementalManuscriptAnalyzer();

    // Teste 1: palavra de conteúdo repetida em frases consecutivas deve aparecer imediatamente
    const textVarinha = 'Ele segurou a varinha com força. A varinha começou a emitir uma luz azulada.';
    const resVarinha = analyzer.analyze({
      chapterId: 'ch-varinha',
      text: textVarinha,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: null,
    });
    const varinhaHits = resVarinha.repetitions.filter((r) => r.word.toLowerCase() === 'varinha');
    assert.equal(varinhaHits.length, 2, '"varinha" deve ser destacada imediatamente nas 2 ocorrências sem precisar de hover');
    const varinhaGroup = resVarinha.repetitionGroups?.find((g) => g.normalized === 'varinha');
    assert.ok(varinhaGroup && varinhaGroup.count >= 2, 'Grupo de repetição de "varinha" deve aparecer no painel');

    // Teste 2A: uso natural de "que" (2x na frase) NÃO deve ser destacado
    const textNaturalQue = 'Ele sabia que precisava partir, mas não sabia que caminho seguir.';
    const resNaturalQue = analyzer.analyze({
      chapterId: 'ch-que-natural',
      text: textNaturalQue,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: null,
    });
    const naturalQueHits = resNaturalQue.repetitions.filter((r) => r.word.toLowerCase() === 'que');
    assert.equal(naturalQueHits.length, 0, 'Conectivo comum "que" em uso natural não deve ser destacado');
    const hoverNaturalQue = detectHoverRepetitionAtOffset({
      text: textNaturalQue,
      offset: textNaturalQue.indexOf('que') + 1,
      scope: 'page',
      ignoreFunctionalWordsInRepetition: DEFAULT_SETTINGS.ignoreFunctionalWordsInRepetition,
    });
    assert.equal(hoverNaturalQue, null, 'Hover padrão não deve poluir conectivo comum "que"');

    // Teste 2B: excesso real de "que" (queísmo: 3+ "que" muito próximos na mesma frase) DEVE ser sinalizado
    const textQueismo = 'Ele disse que achava que a carta que chegou ontem era falsa.';
    const resQueismo = analyzer.analyze({
      chapterId: 'ch-queismo',
      text: textQueismo,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: null,
    });
    const queismoHits = resQueismo.repetitions.filter((r) => r.word.toLowerCase() === 'que');
    assert.ok(queismoHits.length >= 3, 'Queísmo real (3+ "que" próximos na mesma frase) deve ser sinalizado');
  });

  it('Teste 3: Desmarcar "Destaque de repetições" remove 100% das decorações permanentes e de hover imediatamente, sem regressão ao reativar', () => {
    const analyzer = new IncrementalManuscriptAnalyzer();
    const text = 'Ele segurou a varinha com força. A varinha começou a emitir uma luz azulada.';

    // Engine desativa repetições completamente quando toggle = false
    const disabledAnalysis = analyzer.analyze({
      chapterId: 'ch-toggle',
      text,
      settings: {
        ...DEFAULT_SETTINGS,
        analysisToggles: { ...DEFAULT_SETTINGS.analysisToggles, repetitions: false },
      },
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: null,
    });
    assert.equal(disabledAnalysis.repetitions.length, 0, 'Motor não deve retornar repetições quando desativado');

    // Detector de hover retorna null imediatamente quando enabled = false
    const disabledHover = detectHoverRepetitionAtOffset({
      text,
      offset: text.indexOf('varinha') + 1,
      scope: 'page',
      enabled: false,
    });
    assert.equal(disabledHover, null, 'Hover deve retornar null quando Destaque de repetições estiver desativado');

    // ProseMirror real: AnalysisDecorationsExtension + HoverHighlightExtension limpam decorações no mesmo tick
    const schema = getSchema([StarterKit.configure({ heading: { levels: [1, 2, 3] } })]);
    const doc = schema.node('doc', null, [schema.node('paragraph', null, [schema.text(text)])]);
    const analysisPlugins = AnalysisDecorationsExtension.config.addProseMirrorPlugins!.call({
      name: 'analysisDecorations',
      options: {},
      storage: {},
      editor: {} as any,
      type: null as any,
      parent: undefined,
    });
    const hoverPlugins = HoverHighlightExtension.config.addProseMirrorPlugins!.call({
      name: 'nfHoverHighlight',
      options: {},
      storage: {},
      editor: {} as any,
      type: null as any,
      parent: undefined,
    });

    let state = EditorState.create({
      schema,
      doc,
      plugins: [...analysisPlugins, ...hoverPlugins],
    });

    const enabledAnalysis = analyzer.analyze({
      chapterId: 'ch-toggle',
      text,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: null,
    });

    // Ativo: 2 decorações permanentes de "varinha" + 2 decorações de hover
    state = state.apply(
      state.tr.setMeta(analysisPluginKey, {
        chapterId: 'ch-toggle',
        analysis: enabledAnalysis,
        mode: 'writing',
        searchQuery: '',
        showSpell: true,
        showGrammar: true,
        showRepetitions: true,
        showAdverbs: true,
        showVices: true,
      })
    );
    const activeDecs = analysisPluginKey.getState(state)!.decorations.find();
    assert.equal(activeDecs.length, 2, 'Deve renderizar exatamente 2 decorações permanentes de "varinha" sem duplicação');

    const hoverSummary = detectHoverRepetitionAtOffset({
      text,
      offset: text.indexOf('varinha') + 1,
      scope: 'page',
      enabled: true,
    });
    assert.ok(hoverSummary && hoverSummary.occurrences.length === 2);
    state = state.apply(
      state.tr.setMeta(hoverHighlightPluginKey, { summary: hoverSummary, includeTocText: false, enabled: true })
    );
    assert.equal(hoverHighlightPluginKey.getState(state)!.decorations.find().length, 2);

    // Desativar repetições (inclusive simulando textHash desatualizado no worker) -> DEVE limpar imediatamente
    const staleHashAnalysis = { ...enabledAnalysis, textHash: 'stale-hash-from-prev-keystroke' };
    state = state.apply(
      state.tr.setMeta(analysisPluginKey, {
        chapterId: 'ch-toggle',
        analysis: staleHashAnalysis,
        mode: 'writing',
        searchQuery: '',
        showSpell: true,
        showGrammar: true,
        showRepetitions: false,
        showAdverbs: true,
        showVices: true,
      })
    );
    assert.equal(
      analysisPluginKey.getState(state)!.decorations.find().length,
      0,
      'Desativar Destaque de repetições deve zerar decorações permanentes imediatamente mesmo com hash defasado'
    );

    state = state.apply(
      state.tr.setMeta(hoverHighlightPluginKey, { summary: hoverSummary, includeTocText: false, enabled: false })
    );
    assert.equal(
      hoverHighlightPluginKey.getState(state)!.decorations.find().length,
      0,
      'Desativar Destaque de repetições deve zerar decorações de hover imediatamente'
    );

    // Reativar -> restaura exatamente 2 decorações sem duplicar
    state = state.apply(
      state.tr.setMeta(analysisPluginKey, {
        chapterId: 'ch-toggle',
        analysis: enabledAnalysis,
        mode: 'writing',
        searchQuery: '',
        showSpell: true,
        showGrammar: true,
        showRepetitions: true,
        showAdverbs: true,
        showVices: true,
      })
    );
    assert.equal(
      analysisPluginKey.getState(state)!.decorations.find().length,
      2,
      'Reativar Destaque de repetições deve restaurar exatamente 2 decorações limpas'
    );
  });

  it('Teste 4: Corretor ortográfico e gramatical pt-BR offline (acentuação, próclise, regência, pontuação e zero falsos positivos)', () => {
    assert.ok(sharedSpell.suggest('coracao').includes('coração'), 'Deve sugerir "coração" para "coracao"');
    assert.ok(sharedSpell.suggest('tambem').includes('também'), 'Deve sugerir "também" para "tambem"');
    assert.ok(sharedSpell.suggest('voce').includes('você'), 'Deve sugerir "você" para "voce"');
    assert.ok(sharedSpell.suggest('casssa').includes('casa'), 'Deve sugerir "casa" para "casssa"');

    const analyzer = new IncrementalManuscriptAnalyzer();

    const grammarCases: Array<{ text: string; expectedRule: string; expectedSuggestionContains?: string }> = [
      { text: 'Ela não disse-me a verdade ontem.', expectedRule: 'colocacao-proclise-obrigatoria', expectedSuggestionContains: 'não me disse' },
      { text: 'Depois da viagem, ela estava meia cansada.', expectedRule: 'adverbio-meia-invariavel', expectedSuggestionContains: 'meio cansada' },
      { text: 'Eu prefiro café do que chá pela manhã.', expectedRule: 'regencia-preferir-do-que', expectedSuggestionContains: 'a' },
      { text: 'Se eu ver o guardião, avisarei você.', expectedRule: 'subjuntivo-futuro-irregular', expectedSuggestionContains: 'vir' },
      { text: 'Ele tinha fazer o mapa antes do amanhecer.', expectedRule: 'auxiliar-infinitivo-em-vez-de-participio', expectedSuggestionContains: 'feito' },
      { text: 'Ontem houveram problemas graves na torre.', expectedRule: 'verbo-houveram-impessoal', expectedSuggestionContains: 'houve' },
      { text: 'O soldado obedeceu o rei sem hesitar.', expectedRule: 'regencia-obedecer', expectedSuggestionContains: 'ao' },
      { text: 'Ele, disse a verdade diante da corte.', expectedRule: 'virgula-sujeito-verbo', expectedSuggestionContains: 'Ele disse' },
      { text: 'A porta abriu,ninguém entrou na sala.', expectedRule: 'falta-espaco-apos-pontuacao', expectedSuggestionContains: ', ' },
      { text: 'A gente vimos o cometa cruzando o céu.', expectedRule: 'concordancia-pronome-verbo', expectedSuggestionContains: 'a gente viu' },
    ];

    for (const tc of grammarCases) {
      const res = analyzer.analyze({
        chapterId: `ch-gram-${tc.expectedRule}`,
        text: tc.text,
        settings: DEFAULT_SETTINGS,
        personalWords: [],
        ignoredRuleKeys: [],
        habits: [],
        spellChecker: sharedSpell,
      });
      const hit = res.grammarIssues.find((g) => g.ruleId === tc.expectedRule);
      assert.ok(hit, `Regra "${tc.expectedRule}" deve ser detectada em: "${tc.text}"`);
      if (tc.expectedSuggestionContains) {
        const sugText = String(hit!.suggestion || '');
        assert.ok(
          sugText.toLowerCase().includes(tc.expectedSuggestionContains.toLowerCase()),
          `Sugestão de "${tc.expectedRule}" deve conter "${tc.expectedSuggestionContains}", veio: ${JSON.stringify(sugText)}`
        );
      }
    }

    // Falsos positivos que NÃO podem ser sinalizados
    const validPtBr = 'Ela as controlava com calma. A maioria das pessoas foram ao festival. Ele sabia que precisava partir.';
    const validRes = analyzer.analyze({
      chapterId: 'ch-valid-ptbr',
      text: validPtBr,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });
    assert.equal(validRes.grammarIssues.length, 0, `Texto válido não deve gerar falso positivo gramatical: ${JSON.stringify(validRes.grammarIssues)}`);
  });

  it('Teste 5: Tela inicial limpa (zero projetos de demonstração automáticos) e tema Grafite Editorial + filtro funcional padrão', async () => {
    const freshDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novelforge-clean-start-'));
    const prevEnv = process.env.NOVELFORGE_DATA_DIR;
    try {
      const db = await getDb();
      // Verifica que nenhum projeto com nome de demonstração é criado automaticamente no banco isolado
      const demoProjects = queryAll<{ name: string }>(
        db,
        "SELECT name FROM projects WHERE name LIKE '%Demonstração%' OR name LIKE '%Exemplo%'"
      );
      assert.equal(demoProjects.length, 0, 'Banco novo não deve criar projetos de demonstração');

      const settings = getSettings(db);
      assert.equal(settings.uiTheme, 'graphite', 'Tema padrão deve ser Grafite editorial');
      assert.equal(
        settings.ignoreFunctionalWordsInRepetition,
        true,
        'ignoreFunctionalWordsInRepetition deve ser true por padrão'
      );
    } finally {
      process.env.NOVELFORGE_DATA_DIR = prevEnv;
      fs.rmSync(freshDir, { recursive: true, force: true });
    }
  });

  it('Teste 6: Cronômetro de Produtividade & Metas pausa sem zerar ao abrir a janela e usa parede de relógio', () => {
    const t0 = 1_700_000_000_000;
    let timer = createInitialTimerState();
    assert.equal(getElapsedSeconds(timer, t0), 0);
    assert.equal(timer.running, false);

    // Iniciar cronômetro e avançar 45s (mesmo se a janela ficar minimizada)
    timer = startTimer(timer, t0);
    assert.equal(timer.running, true);
    assert.equal(getElapsedSeconds(timer, t0 + 45_000), 45);
    assert.equal(formatTimerClock(45), '00:45');

    // Abrir "Produtividade & Metas" -> DEVE pausar sem zerar os 45s acumulados
    timer = handleOpenProductivityModal(timer, t0 + 45_000);
    assert.equal(timer.running, false, 'Abrir Produtividade & Metas deve pausar o cronômetro');
    assert.equal(timer.accumulatedMs, 45_000, 'Tempo acumulado NÃO pode ser zerado ao abrir Produtividade & Metas');
    assert.equal(getElapsedSeconds(timer, t0 + 105_000), 45, 'Enquanto pausado, tempo permanece congelado em 45s');

    // Retomar e avançar mais 15s -> total 60s
    timer = toggleTimer(timer, t0 + 105_000);
    assert.equal(timer.running, true);
    assert.equal(getElapsedSeconds(timer, t0 + 120_000), 60);
    assert.equal(formatTimerClock(60), '01:00');

    // Reset explícito -> zera para 0
    timer = resetTimer();
    assert.equal(timer.running, false);
    assert.equal(getElapsedSeconds(timer, t0 + 130_000), 0);
  });

  it('Teste 7: Persistência local SQLite real — salvar alterações, reabrir arquivo do disco e conferir fidelidade', async () => {
    const db = await getDb();
    const created = createProjectWithTemplate(db, {
      name: 'Persistência Isolada Real',
      template: 'blank',
    });
    const chapterId = created.chapters[0].id;
    const html = '<h1 style="text-align: center">Prólogo</h1><p>A <strong>lâmina</strong> refletia o <em>luar</em>.</p>';
    const text = 'Prólogo\nA lâmina refletia o luar.';
    runSql(
      db,
      'UPDATE chapters SET content_html = ?, content_text = ?, word_count = ?, updated_at = ? WHERE id = ?',
      [html, text, 6, new Date().toISOString(), chapterId]
    );

    // Reabre o arquivo SQLite diretamente do disco com uma instância independente do sql.js
    const sqlitePath = path.join(ISOLATED_TEST_DATA_DIR, 'novelforge.sqlite');
    assert.ok(fs.existsSync(sqlitePath), 'Arquivo SQLite deve existir no disco');
    const SQL = await initSqlJs();
    const diskDb = new SQL.Database(fs.readFileSync(sqlitePath));
    const result = diskDb.exec('SELECT content_html, content_text, word_count FROM chapters WHERE id = ?', [chapterId]);
    assert.ok(result.length === 1 && result[0].values.length === 1);
    assert.equal(result[0].values[0][0], html, 'HTML salvo deve reabrir com fidelidade exata');
    assert.equal(result[0].values[0][1], text, 'Texto salvo deve reabrir com fidelidade exata');
    assert.equal(result[0].values[0][2], 6);
    diskDb.close();
  });

  it('Teste 8: Performance em manuscrito grande de 100.000+ palavras (frio e incremental)', () => {
    const analyzer = new IncrementalManuscriptAnalyzer();
    const sampleParagraphs = [
      'A chuva fina descia sobre os telhados de ardósia enquanto a caravana atravessava a ponte antiga de pedra rumo ao vale silencioso.',
      'Henrique ajustou a lanterna de latão e observou o mapa dobrado sobre a mesa estreita da estalagem, marcando cada trilha costeira com carvão.',
      '— Precisamos chegar antes do crepúsculo — murmurou Clara, fechando o manto azul contra o vento salgado que soprava das falésias.',
      'Na praça central, mercadores recolhiam tecidos tingidos e especiarias aromáticas enquanto sinos distantes anunciavam a mudança da maré.',
      'O relógio mecânico da torre bateu seis vezes com som grave, ecoando pelos becos estreitos onde sombras alongadas se confundiam com a névoa.',
    ];
    // Cada parágrafo ≈ 23 palavras -> 4.600 parágrafos = ~105.000 palavras (> 650.000 caracteres)
    const paragraphs: string[] = [];
    for (let i = 0; i < 4600; i++) {
      paragraphs.push(`${sampleParagraphs[i % sampleParagraphs.length]} Registro ${i}.`);
    }
    // Introduz uma repetição intencional no início para confirmar detecção em texto gigante
    paragraphs[0] = 'Ele segurou a varinha com força. A varinha começou a emitir uma luz azulada na sala escura.';
    const hugeText = paragraphs.join('\n\n');

    const tCold0 = performance.now();
    const coldRes = analyzer.analyze({
      chapterId: 'ch-100k',
      text: hugeText,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });
    const coldMs = performance.now() - tCold0;

    assert.ok(
      coldRes.stats.totalWords >= 100_000,
      `Manuscrito de teste deve ter >= 100.000 palavras (teve ${coldRes.stats.totalWords})`
    );
    assert.ok(
      coldRes.repetitions.some((r) => r.word.toLowerCase() === 'varinha'),
      'Deve detectar "varinha" mesmo em manuscrito de 100k+ palavras'
    );
    assert.ok(coldMs < 6000, `Análise fria de 100k+ palavras deve ser rápida e não travar (levou ${Math.round(coldMs)}ms)`);

    // Edição incremental de 1 único parágrafo
    paragraphs[2300] = 'A lanterna brilhou sobre o pergaminho antigo. O pergaminho revelou uma assinatura oculta.';
    const editedHugeText = paragraphs.join('\n\n');
    const tWarm0 = performance.now();
    const warmRes = analyzer.analyze({
      chapterId: 'ch-100k',
      text: editedHugeText,
      settings: DEFAULT_SETTINGS,
      personalWords: [],
      ignoredRuleKeys: [],
      habits: [],
      spellChecker: sharedSpell,
    });
    const warmMs = performance.now() - tWarm0;
    console.log(
      `[Benchmark 100k+ Suite 42] words=${coldRes.stats.totalWords} | cold=${Math.round(coldMs)}ms | warm_incremental=${Math.round(warmMs)}ms`
    );

    assert.ok(
      warmRes.repetitions.some((r) => r.word.toLowerCase() === 'pergaminho'),
      'Edição incremental deve detectar nova repetição imediatamente'
    );
    assert.ok(
      warmMs < 2500,
      `Análise incremental após edição de 1 parágrafo em 100k+ palavras deve ser fluida (levou ${Math.round(warmMs)}ms)`
    );
  });

  it('Teste 9: Desktop Electron (localhost + User-Agent OAuth + segurança), Google Auth somente em memória e ícones Windows', () => {
    const electronMain = fs.readFileSync(path.resolve('electron/main.ts'), 'utf8');
    assert.ok(electronMain.includes("host: 'localhost'"), 'Servidor embutido Electron deve usar localhost');
    assert.ok(electronMain.includes('http://localhost:${serverHandle.port}'), 'serverOrigin deve usar http://localhost:<port>');
    assert.ok(electronMain.includes('buildStandardBrowserUserAgent'), 'Electron deve sanitizar User-Agent removendo Electron/ para OAuth Google');
    assert.ok(electronMain.includes('did-create-window'), 'Popups OAuth do Electron devem herdar User-Agent limpo');
    assert.ok(electronMain.includes('contextIsolation: true') && electronMain.includes('nodeIntegration: false') && electronMain.includes('sandbox: true'));

    const googleAuthSrc = fs.readFileSync(path.resolve('src/modules/google-docs-integration/googleWorkspaceAuth.ts'), 'utf8');
    assert.equal(/\blocalStorage\s*\./.test(googleAuthSrc), false, 'Token OAuth nunca deve ser gravado em localStorage');
    assert.equal(/\bsessionStorage\s*\./.test(googleAuthSrc), false, 'Token OAuth nunca deve ser gravado em sessionStorage');
    assert.ok(googleAuthSrc.includes('auth/unauthorized-domain'), 'Deve orientar claramente sobre domínios autorizados no Firebase Auth');

    const iconPng = path.resolve('build/icon.png');
    const iconIco = path.resolve('build/icon.ico');
    assert.ok(fs.existsSync(iconPng) && fs.statSync(iconPng).size > 500, 'build/icon.png deve existir');
    assert.ok(fs.existsSync(iconIco) && fs.statSync(iconIco).size > 500, 'build/icon.ico deve existir');
  });
});

describe('NovelForge Mobile (Suite 43 — Versão Android Capacitor Offline, Migrações, API Local & Integridade Dual-Platform)', () => {
  const localSqlWasmPath = path.resolve('node_modules/sql.js/dist/sql-wasm.wasm');

  it('43.1 Detecção responsiva de viewport (smartphone retrato/paisagem, tablet, desktop e teclado virtual)', () => {
    const phonePortrait = computeViewportProfile(390, 844, 0, 'android', true);
    assert.equal(phonePortrait.isPhone, true);
    assert.equal(phonePortrait.isLandscape, false);
    assert.equal(phonePortrait.isMobileLayout, true);
    assert.equal(phonePortrait.keyboardOpen, false);

    const phoneWithKeyboard = computeViewportProfile(390, 844, 310, 'android', true);
    assert.equal(phoneWithKeyboard.keyboardOpen, true);
    assert.equal(phoneWithKeyboard.keyboardHeight, 310);

    const tabletPortrait = computeViewportProfile(820, 1180, 0, 'android', true);
    assert.equal(tabletPortrait.isTablet, true);
    assert.equal(tabletPortrait.isMobileLayout, true);

    const tabletLandscape = computeViewportProfile(1180, 820, 0, 'android', true);
    assert.equal(tabletLandscape.isLandscape, true);
    assert.equal(tabletLandscape.isMobileLayout, false);

    const desktop = computeViewportProfile(1440, 900, 0, 'electron', false);
    assert.equal(desktop.isPhone, false);
    assert.equal(desktop.isTablet, false);
    assert.equal(desktop.isMobileLayout, false);
  });

  it('43.2 Persistência SQLite offline Android: zero manuscritos demo, CRUD completo, reabertura do banco, recovery e backup', async () => {
    const adapter = createInMemoryPersistenceAdapter();
    const db1 = new MobileDatabase({ persistence: adapter, wasmPath: localSqlWasmPath });
    await db1.init();

    // Zero auto-seeded demo projects (ex: nunca criar Shelter Blue automaticamente)
    assert.equal(db1.listProjects().length, 0, 'Banco mobile limpo deve iniciar com 0 projetos demo');
    assert.equal(db1.getSchemaVersion(), MOBILE_SCHEMA_VERSION);

    // Criar projeto, renomear, editar capítulo e gravar snapshot de recuperação via API local
    const created = await db1.createProject({
      name: 'Crônicas do Sul',
      genre: 'Fantasia',
      synopsis: 'Escrito 100% offline no Android',
      wordGoal: 60000,
      template: 'novel',
    });
    assert.ok(created.project.id);
    assert.ok(created.chapters.length >= 1);

    await handleLocalApiRequest(
      `/api/projects/${created.project.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Crônicas do Sul — Edição Android' }),
      },
      db1
    );

    const firstCh = created.chapters[0];
    await handleLocalApiRequest(
      `/api/chapters/${firstCh.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Capítulo 1 — A Travessia',
          contentHtml: '<p>A névoa cobria o porto silencioso antes do amanhecer.</p>',
          contentText: 'A névoa cobria o porto silencioso antes do amanhecer.',
          wordCount: 9,
        }),
      },
      db1
    );

    await db1.flush();

    // Simula fechamento completo do app Android e reabertura do arquivo SQLite persistido
    const db2 = new MobileDatabase({ persistence: adapter, wasmPath: localSqlWasmPath });
    await db2.init();
    const listAfterReopen = db2.listProjects();
    assert.equal(listAfterReopen.length, 1);
    assert.equal(listAfterReopen[0].name, 'Crônicas do Sul — Edição Android');

    const bundle = db2.getProjectBundle(created.project.id);
    assert.ok(bundle);
    assert.equal(bundle.chapters[0].title, 'Capítulo 1 — A Travessia');
    assert.ok(bundle.chapters[0].contentText.includes('névoa cobria o porto'));

    const recRes = await handleLocalApiRequest(`/api/recovery/${firstCh.id}`, { method: 'GET' }, db2);
    assert.equal(recRes.status, 200);
    const recJson = await recRes.json();
    assert.ok(
      recJson.snapshot && String(recJson.snapshot.content_text || '').includes('névoa cobria o porto'),
      'Snapshot de recuperação deve ser gravado automaticamente ao editar o capítulo'
    );

    // Backup completo e restauração (import-bundle)
    const backupMeta = await db2.createBackupSnapshot(created.project.id);
    assert.ok(backupMeta.fileName);
    assert.ok(db2.listBackups().length >= 1);
    const rawBackup = db2.getBackupContent(backupMeta.fileName);
    assert.ok(rawBackup);
    const parsedBackup = JSON.parse(rawBackup);
    const restored = await db2.importProjectBundle(parsedBackup);
    assert.ok(restored && restored.project.id);
    assert.equal(db2.listProjects().length, 2);
  });

  it('43.3 Migração versionada de esquema SQLite (v1 -> v2) com snapshot automático pré-migração', async () => {
    const adapter = createInMemoryPersistenceAdapter();
    // Cria um banco v1 antigo apenas com schema_migrations(version=1) e tabela projects
    const SQL = await initSqlJs({ locateFile: () => localSqlWasmPath });
    const legacyDb = new SQL.Database();
    legacyDb.run(`
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
      INSERT INTO schema_migrations (version, applied_at) VALUES (1, '2025-01-01T00:00:00.000Z');
      CREATE TABLE projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        genre TEXT DEFAULT '',
        synopsis TEXT DEFAULT '',
        tags_json TEXT DEFAULT '[]',
        status TEXT DEFAULT 'drafting',
        word_goal INTEGER DEFAULT 50000,
        structure_type TEXT DEFAULT 'chapters',
        storage_path TEXT DEFAULT '',
        drive_sync_json TEXT DEFAULT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO projects (id, name, created_at, updated_at)
      VALUES ('legacy-p1', 'Manuscrito v1', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z');
    `);
    await adapter.saveBinary(legacyDb.export());
    legacyDb.close();

    // Ao abrir com MobileDatabase, deve gerar backup pré-migração e migrar para v2 preservando o projeto
    const migratedDb = new MobileDatabase({ persistence: adapter, wasmPath: localSqlWasmPath });
    await migratedDb.init();
    assert.equal(migratedDb.getSchemaVersion(), MOBILE_SCHEMA_VERSION);
    assert.ok(
      adapter.getMigrationBackups().has(1),
      'Deve criar backup automático antes de migrar v1 -> v2'
    );
    const projects = migratedDb.listProjects();
    assert.equal(projects.length, 1);
    assert.equal(projects[0].name, 'Manuscrito v1');
  });

  it('43.4 Ponte de API Offline (/api/* sem Express/Node.js no WebView Android)', async () => {
    const adapter = createInMemoryPersistenceAdapter();
    const db = new MobileDatabase({ persistence: adapter, wasmPath: localSqlWasmPath });
    await db.init();

    const settingsRes = await handleLocalApiRequest('/api/settings', { method: 'GET' }, db);
    assert.equal(settingsRes.status, 200);
    const settingsJson = await settingsRes.json();
    assert.ok(settingsJson.settings && settingsJson.settings.editorFont);

    const createRes = await handleLocalApiRequest(
      '/api/projects',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Romance Mobile',
          genre: 'Ficção Científica',
          synopsis: 'Teste API local offline',
          wordGoal: 45000,
          template: 'blank',
        }),
      },
      db
    );
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    const projectId = created.project.id;
    const chapterId = created.chapters[0].id;

    // Renomear via PATCH /api/projects/:id
    const renameRes = await handleLocalApiRequest(
      `/api/projects/${projectId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Romance Mobile Renomeado' }),
      },
      db
    );
    assert.equal(renameRes.status, 200);

    // Salvar texto do capítulo
    const saveChRes = await handleLocalApiRequest(
      `/api/chapters/${chapterId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contentHtml: '<p>O foguete partiu em silêncio absoluto.</p>',
          contentText: 'O foguete partiu em silêncio absoluto.',
          wordCount: 6,
        }),
      },
      db
    );
    assert.equal(saveChRes.status, 200);

    // Dicionário pessoal, nomes próprios e sinônimos 100% offline
    const dictRes = await handleLocalApiRequest(
      '/api/dictionary/personal',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ word: 'Kaelen', language: 'pt-BR' }),
      },
      db
    );
    assert.equal(dictRes.status, 201);

    const entRes = await handleLocalApiRequest(
      '/api/named-entities',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, term: 'Aethelgard', category: 'place', variations: [] }),
      },
      db
    );
    assert.equal(entRes.status, 201);

    const synRes = await handleLocalApiRequest(
      '/api/synonyms/lookup',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ term: 'olhou', sentenceContext: 'Ele olhou pela janela.' }),
      },
      db
    );
    assert.equal(synRes.status, 200);
    const synJson = await synRes.json();
    assert.ok(
      synJson.result && (synJson.result.contextual.length > 0 || synJson.result.narrative.length > 0),
      'Sinônimos pt-BR devem responder 100% offline'
    );

    // Bundle completo reflete todas as alterações sem nenhum servidor Express
    const bundleRes = await handleLocalApiRequest(`/api/projects/${projectId}`, { method: 'GET' }, db);
    assert.equal(bundleRes.status, 200);
    const bundleJson = await bundleRes.json();
    assert.equal(bundleJson.project.name, 'Romance Mobile Renomeado');
    assert.equal(bundleJson.namedEntities.length, 1);
    assert.ok(bundleJson.personalDictionary.some((d: { word: string }) => d.word === 'Kaelen'));

    // Exclusão limpa
    const delRes = await handleLocalApiRequest(`/api/projects/${projectId}`, { method: 'DELETE' }, db);
    assert.equal(delRes.status, 200);
    assert.equal(db.listProjects().length, 0);
  });

  it('43.5 Cronômetro de produtividade: serialização por timestamp sobrevive background Android e pausa sem zerar ao abrir Metas', () => {
    const t0 = 1_700_000_000_000;
    const running = startTimer(createInitialTimerState(), t0);
    const serialized = serializeTimerState(running);
    const restored = deserializeTimerState(serialized);

    // Simula app Android indo para background por 2 minutos e voltando
    const tAfterBg = t0 + 120_000;
    assert.equal(getElapsedSeconds(restored, tAfterBg), 120);
    assert.equal(formatTimerClock(getElapsedSeconds(restored, tAfterBg)), '02:00');

    // Ao abrir a janela Produtividade & Metas: pausa SEM zerar
    const paused = handleOpenProductivityModal(restored, tAfterBg);
    assert.equal(paused.running, false);
    assert.equal(getElapsedSeconds(paused, tAfterBg + 45_000), 120);
  });

  it('43.6 Integridade do projeto nativo Android (Capacitor), segurança de assinatura, assets offline e preservação do build Windows', () => {
    // 1. Capacitor config
    const capCfg = fs.readFileSync(path.resolve('capacitor.config.ts'), 'utf8');
    assert.ok(capCfg.includes("appId: 'com.novelforge.studio'"));
    assert.ok(capCfg.includes("appName: 'NovelForge'"));
    assert.ok(capCfg.includes("webDir: 'dist'"));

    // 2. AndroidManifest.xml (adjustResize, HTTPS-only, deep link OAuth)
    const manifest = fs.readFileSync(path.resolve('android/app/src/main/AndroidManifest.xml'), 'utf8');
    assert.ok(manifest.includes('android:windowSoftInputMode="adjustResize"'));
    assert.ok(manifest.includes('android:usesCleartextTraffic="false"'));
    assert.ok(manifest.includes('android:scheme="com.novelforge.studio"'));
    assert.ok(manifest.includes('android:host="oauth2redirect"'));

    // 3. android/app/build.gradle (assinatura externalizada, sem senhas hardcoded)
    const gradle = fs.readFileSync(path.resolve('android/app/build.gradle'), 'utf8');
    assert.ok(gradle.includes('applicationId "com.novelforge.studio"'));
    assert.ok(gradle.includes('keystore.properties'));
    assert.ok(gradle.includes('NOVELFORGE_KEYSTORE_PATH'));
    assert.equal(/storePassword\s+['"]/.test(gradle), false, 'Nunca deve haver senha de keystore hardcoded em build.gradle');
    assert.equal(/keyPassword\s+['"]/.test(gradle), false, 'Nunca deve haver senha de chave hardcoded em build.gradle');

    // 4. Scripts & documentação Android
    assert.ok(fs.existsSync(path.resolve('build-android.bat')));
    assert.ok(fs.existsSync(path.resolve('scripts/build-android.mjs')));
    assert.ok(fs.existsSync(path.resolve('BUILD_ANDROID.md')));

    // 5. Assets offline empacotados em dist/ e copiados para android/app/src/main/assets/public/
    for (const rel of [
      'dist/dictionaries/pt_BR.aff',
      'dist/dictionaries/pt_BR.dic',
      'dist/wasm/sql-wasm.wasm',
      'android/app/src/main/assets/public/dictionaries/pt_BR.aff',
      'android/app/src/main/assets/public/dictionaries/pt_BR.dic',
      'android/app/src/main/assets/public/wasm/sql-wasm.wasm',
    ]) {
      const full = path.resolve(rel);
      assert.ok(fs.existsSync(full) && fs.statSync(full).size > 1000, `Asset offline obrigatório ausente: ${rel}`);
    }

    // 6. Preservação integral da versão Windows Electron
    for (const winFile of [
      'build-windows.bat',
      'electron-builder.yml',
      'electron/main.ts',
      'electron/preload.ts',
      'scripts/build-windows.mjs',
      'scripts/build-electron.mjs',
    ]) {
      assert.ok(fs.existsSync(path.resolve(winFile)), `Arquivo da versão Windows deve permanecer intacto: ${winFile}`);
    }
  });

  it('44.1 Google Drive: atualização in-place envia .docx via PATCH media para DOCX e PATCH multipart (com fallback HTML) para Google Docs nativos', async () => {
    const originalFetch = globalThis.fetch;
    const calls: Array<{ url: string; method?: string; contentType?: string; bodyBytes: Uint8Array }> = [];
    let failNextMultipartDocx = false;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const headers = new Headers(init?.headers);
      const bodyBytes =
        init?.body instanceof Uint8Array
          ? init.body
          : init?.body instanceof ArrayBuffer
            ? new Uint8Array(init.body)
            : new Uint8Array();
      calls.push({
        url,
        method: init?.method,
        contentType: headers.get('Content-Type') || undefined,
        bodyBytes,
      });
      if (failNextMultipartDocx) {
        failNextMultipartDocx = false;
        return new Response('Conversion failed', { status: 400 });
      }
      return new Response(
        JSON.stringify({
          id: 'drive-file-123',
          name: 'Livro.docx',
          modifiedTime: '2026-11-26T12:00:00.000Z',
          webViewLink: 'https://drive.google.com/file/d/drive-file-123/view',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    try {
      const nowIso = new Date().toISOString();
      const chapter: Chapter = {
        id: 'ch-drive-1',
        volumeId: 'vol-1',
        projectId: 'proj-1',
        title: 'Capítulo 1 — O Farol',
        sortOrder: 0,
        contentHtml: '<h1>Capítulo 1 — O Farol</h1><p>A <strong>tempestade</strong> avançava em <em>silêncio</em>.</p>',
        contentText: 'Capítulo 1 — O Farol\nA tempestade avançava em silêncio.',
        wordCount: 9,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      // 1. Atualização de arquivo .docx existente no Drive (uploadType=media)
      const resDocx = await updateExistingGoogleDocFromChapter({
        accessToken: 'test-token',
        documentId: 'drive-file-123',
        chapter,
        mimeType: DOCX_MIME,
      });
      assert.equal(resDocx.modifiedTime, '2026-11-26T12:00:00.000Z');
      assert.equal(calls.length, 1);
      assert.equal(calls[0].method, 'PATCH');
      assert.ok(calls[0].url.includes('/upload/drive/v3/files/drive-file-123?uploadType=media'));
      assert.equal(calls[0].contentType, DOCX_MIME);
      assert.equal(calls[0].bodyBytes[0], 0x50);
      assert.equal(calls[0].bodyBytes[1], 0x4b);
      const parsedSent = await parseDocxPackage(calls[0].bodyBytes, 'Livro.docx');
      assert.ok(parsedSent.html.includes('tempestade'), 'DOCX enviado ao Drive deve preservar texto');
      assert.ok(parsedSent.html.includes('<strong>') || parsedSent.html.includes('<b>'), 'DOCX enviado ao Drive deve preservar negrito');

      // 2. Atualização de Google Doc nativo usa PATCH uploadType=multipart (conversão DOCX in-place)
      const resGdoc = await updateExistingGoogleDocFromChapter({
        accessToken: 'test-token',
        documentId: 'gdoc-file-456',
        chapter,
        mimeType: GOOGLE_DOC_MIME,
      });
      assert.ok(resGdoc.modifiedTime);
      assert.equal(calls.length, 2);
      assert.equal(calls[1].method, 'PATCH');
      assert.ok(calls[1].url.includes('/upload/drive/v3/files/gdoc-file-456?uploadType=multipart'));
      assert.ok(calls[1].contentType?.startsWith('multipart/related; boundary='));
      const multipartHeader = new TextDecoder().decode(calls[1].bodyBytes.slice(0, 300));
      assert.ok(multipartHeader.includes(DOCX_MIME), 'Multipart nativo deve enviar parte DOCX para conversão fiel');

      // 3. Fallback automático para HTML UTF-8 se conversão DOCX falhar em Google Doc nativo
      failNextMultipartDocx = true;
      const resFallback = await updateExistingGoogleDocFromChapter({
        accessToken: 'test-token',
        documentId: 'gdoc-file-789',
        chapter,
        mimeType: GOOGLE_DOC_MIME,
      });
      assert.ok(resFallback.modifiedTime);
      assert.equal(calls.length, 4);
      const fallbackBody = new TextDecoder().decode(calls[3].bodyBytes);
      assert.ok(fallbackBody.includes('text/html; charset=UTF-8'), 'Fallback deve enviar HTML UTF-8');
      assert.ok(fallbackBody.includes('tempestade'), 'Fallback HTML deve conter o texto do capítulo');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('44.2 Google Drive: getGoogleDriveFileMetadata e detecção de expiração de token HTTP 401 (GoogleDriveAuthExpiredError)', async () => {
    const originalFetch = globalThis.fetch;
    try {
      // 1. Metadata OK
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            id: 'file-meta-1',
            name: 'Rascunho Final.docx',
            mimeType: DOCX_MIME,
            modifiedTime: '2026-11-26T15:30:00.000Z',
            webViewLink: 'https://drive.google.com/file/d/file-meta-1/view',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch;

      const meta = await getGoogleDriveFileMetadata('valid-token', 'file-meta-1');
      assert.equal(meta.id, 'file-meta-1');
      assert.equal(meta.name, 'Rascunho Final.docx');
      assert.equal(meta.mimeType, DOCX_MIME);

      // 2. Token expirado (HTTP 401) lança GoogleDriveAuthExpiredError
      globalThis.fetch = (async () => new Response('Unauthorized', { status: 401 })) as typeof fetch;

      await assert.rejects(
        () => getGoogleDriveFileMetadata('expired-token', 'file-meta-1'),
        (err: unknown) => isGoogleDriveAuthExpiredError(err) && err instanceof GoogleDriveAuthExpiredError
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('44.3 Configuração OAuth Pública (sem auditoria CASA): apenas escopo mínimo drive.file + Google Picker, seletor de contas, zero banco em nuvem e token apenas em memória', () => {
    const fbCfg = JSON.parse(fs.readFileSync(path.resolve('firebase-applet-config.json'), 'utf8'));
    assert.equal(fbCfg.projectId, 'gen-lang-client-0893819199');
    assert.ok(fbCfg.authDomain && fbCfg.authDomain.includes('gen-lang-client-0893819199'));
    assert.ok(fbCfg.oAuthClientId, 'oAuthClientId deve estar configurado em firebase-applet-config.json');
    assert.ok(fbCfg.messagingSenderId, 'messagingSenderId (Project Number) deve existir para setAppId no Google Picker');

    const authSrc = fs.readFileSync(
      path.resolve('src/modules/google-docs-integration/googleWorkspaceAuth.ts'),
      'utf8'
    );
    assert.ok(
      authSrc.includes("'https://www.googleapis.com/auth/drive.file'"),
      'Escopo não sensível drive.file deve estar configurado'
    );
    for (const restrictedScope of [
      "'https://www.googleapis.com/auth/drive'",
      "'https://www.googleapis.com/auth/documents'",
      "'https://www.googleapis.com/auth/drive.readonly'",
    ]) {
      assert.equal(
        authSrc.includes(restrictedScope),
        false,
        `Escopo restrito (exige auditoria CASA) não deve estar presente: ${restrictedScope}`
      );
    }
    assert.ok(authSrc.includes('select_account'), 'Login Google deve exibir seletor de contas para múltiplos usuários');
    assert.equal(/localStorage\.setItem|sessionStorage\.setItem/.test(authSrc), false, 'Token OAuth nunca deve ser gravado em localStorage/sessionStorage');
    assert.equal(/firestore|getFirestore/i.test(authSrc), false, 'App não deve usar Firestore nem banco de dados na nuvem');

    const helperSrc = fs.readFileSync(
      path.resolve('src/modules/google-docs-integration/googleDocsHelper.ts'),
      'utf8'
    );
    assert.equal(helperSrc.includes('docs.googleapis.com'), false, 'Não deve chamar docs.googleapis.com após remover escopo documents');
    assert.ok(helperSrc.includes("'me' in owners"), 'Listagens do Google Drive devem exibir apenas arquivos de propriedade do usuário');

    const pickerSrc = fs.readFileSync(
      path.resolve('src/modules/google-docs-integration/googlePicker.ts'),
      'utf8'
    );
    assert.ok(pickerSrc.includes('PickerBuilder'), 'Google Picker deve usar PickerBuilder');
    assert.ok(pickerSrc.includes('setAppId'), 'Google Picker deve passar setAppId(projectNumber) para desbloquear drive.file');
    assert.ok(pickerSrc.includes('setOwnedByMe(true)'), 'Google Picker deve filtrar apenas arquivos do próprio usuário');
    assert.ok(pickerSrc.includes('ancestorOrigins'), 'Google Picker deve resolver origin compatível com iframe e localhost');
    assert.equal(pickerSrc.includes('setDeveloperKey'), false, 'Google Picker não deve usar developer key');

    const modalSrc = fs.readFileSync(
      path.resolve('src/modules/google-docs-integration/GoogleDocsModal.tsx'),
      'utf8'
    );
    const homeSrc = fs.readFileSync(path.resolve('src/modules/projects/ProjectHome.tsx'), 'utf8');
    assert.ok(modalSrc.includes('openGoogleDrivePicker'), 'GoogleDocsModal deve abrir o Google Picker');
    assert.ok(homeSrc.includes('openGoogleDrivePicker'), 'ProjectHome deve abrir o Google Picker');

    const exporterSrc = fs.readFileSync(
      path.resolve('src/modules/docx-export/ooxmlExporter.ts'),
      'utf8'
    );
    assert.ok(exporterSrc.includes('Packer.toArrayBuffer'), 'Exportador DOCX deve usar Packer.toArrayBuffer (compatível com Browser/Electron/Android/Node)');
    assert.equal(exporterSrc.includes('Packer.toBuffer'), false, 'Exportador DOCX não deve usar Packer.toBuffer (falha no navegador/Electron com nodebuffer is not supported)');

    const electronMainSrc = fs.readFileSync(path.resolve('electron/main.ts'), 'utf8');
    assert.ok(electronMainSrc.includes('accounts.google.com'), 'Electron deve permitir popup OAuth do Google');
    assert.ok(electronMainSrc.includes("host: 'localhost'"), 'Electron deve rodar servidor local em http://localhost');
  });
});



