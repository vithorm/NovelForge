export type WritingMode = 'writing' | 'review' | 'reading' | 'focus' | 'fullscreen';

export type LiteraryStyleId =
  | 'normal'
  | 'book_title'
  | 'volume_title'
  | 'chapter_title'
  | 'subtitle'
  | 'dialogue'
  | 'quote'
  | 'notes'
  | 'epigraph'
  | 'monologue'
  | 'flashback';

export interface LiteraryStyleConfig {
  id: LiteraryStyleId;
  name: string;
  fontFamily: string;
  fontSize: string;
  lineHeight: number;
  textIndent: string;
  marginBottom: string;
  italic?: boolean;
  bold?: boolean;
}

export interface RepetitionThresholds {
  sentence: number;
  paragraph: number;
  page: number;
  chapter: number;
  document: number;
  proximityWindowWords: number;
}

export interface AnalysisToggles {
  spellcheck: boolean;
  grammar: boolean;
  repetitions: boolean;
  adverbs: boolean;
  vices: boolean;
  styleRecommendations: boolean;
}

export type AppThemeId =
  | 'graphite'
  | 'obsidian_amber'
  | 'forest_ink'
  | 'burgundy_velvet'
  | 'plum_nocturne'
  | 'sepia_studio'
  | 'monochrome_noir'
  | 'warm_parchment'
  | 'liquid_glass'
  | 'midnight_blue'
  | 'deep_ocean'
  | 'arctic_blue';
export type PageAppearanceId = 'white' | 'cream' | 'light_gray' | 'dark' | 'custom';
export type ProjectStructureType = 'chapters' | 'single_volume' | 'full_book';

export type HoverRepetitionScope = 'sentence' | 'paragraph' | 'page' | 'chapter' | 'document' | 'project';
export type RepetitionScope = 'paragraph' | 'nearbyParagraphs' | 'page' | 'wordWindow' | 'chapter';
export type SpeechScope = 'selection' | 'paragraph' | 'page' | 'chapter' | 'volume' | 'book';

export type ImageWrapMode =
  | 'inline'
  | 'square'
  | 'tight'
  | 'through'
  | 'topAndBottom'
  | 'behindText'
  | 'inFrontOfText';

export type ImageHorizontalRel = 'page' | 'margin' | 'column' | 'character';
export type ImageVerticalRel = 'page' | 'margin' | 'paragraph' | 'line';
export type ParagraphLineRule = 'auto' | 'exact' | 'atLeast';

export interface ImageCropRect {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface DocumentImageModel {
  id: string;
  src: string;
  originalFileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  naturalWidthPx?: number;
  naturalHeightPx?: number;
  widthPx: number;
  heightPx: number;
  lockAspectRatio: boolean;
  crop?: ImageCropRect;
  rotationDeg?: number;
  alignment: 'left' | 'center' | 'right';
  wrapMode: ImageWrapMode;
  anchorType: 'inline' | 'anchor';
  horizontalRel?: ImageHorizontalRel;
  verticalRel?: ImageVerticalRel;
  offsetXPx?: number;
  offsetYPx?: number;
  distTopPx?: number;
  distBottomPx?: number;
  distLeftPx?: number;
  distRightPx?: number;
  zIndex?: number;
  moveWithText?: boolean;
  allowOverlap?: boolean;
  altText?: string;
  caption?: string;
}

export interface UploadedFontAsset {
  id: string;
  family: string;
  fileName: string;
  url: string;
  format: 'truetype' | 'opentype' | 'woff' | 'woff2';
  uploadedAt: string;
}

export type TocLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface TocStyleConfig {
  title: string;
  showTitle?: boolean;
  titleFontFamily?: string;
  titleFontSizePt?: number;
  titleColor?: string;
  titleBold?: boolean;
  fontFamily: string;
  fontSizePt: number;
  color?: string;
  lineHeight: number;
  indentPerLevelMm: number;
  leaderStyle: 'dotted' | 'dashed' | 'solid' | 'none';
  alignPageNumbersRight: boolean;
  clickableLinks: boolean;
  maxLevel: TocLevel;
  autoUpdate?: boolean;
  showBorderInExport?: boolean;
}

export type NamedEntityCategory =
  | 'Personagem'
  | 'Sobrenome'
  | 'Localidade'
  | 'Cidade'
  | 'Reino'
  | 'País'
  | 'Organização'
  | 'Facção'
  | 'Família'
  | 'Habilidade'
  | 'Magia'
  | 'Objeto'
  | 'Criatura'
  | 'Raça'
  | 'Espécie'
  | 'Título'
  | 'Termo fictício'
  | 'Outro';

export interface NamedEntity {
  id: string;
  projectId: string;
  term: string;
  officialSpelling?: string;
  category: NamedEntityCategory;
  variations: string[];
  notes: string;
  approved: boolean;
  caseSensitive?: boolean;
  createdAt: string;
}

export interface DocumentMarginsConfig {
  topMm: number;
  bottomMm: number;
  leftMm: number;
  rightMm: number;
  gutterMm: number;
  headerDistanceMm: number;
  footerDistanceMm: number;
  mirrorMargins: boolean;
}

export interface HeaderFooterSlotConfig {
  defaultText: string;
  firstPageText: string;
  evenPageText: string;
  defaultHtml?: string;
  firstPageHtml?: string;
  evenPageHtml?: string;
  hasBorderBottom?: boolean;
  hasBorderTop?: boolean;
  alignment: 'left' | 'center' | 'right';
  fontFamily?: string;
  fontSizePt?: number;
  color?: string;
}

export interface DocumentSectionConfig {
  id: string;
  name: string;
  pageSize: NovelForgeSettings['pageSize'] | 'Custom';
  widthMm: number;
  heightMm: number;
  orientation: 'portrait' | 'landscape';
  margins: DocumentMarginsConfig;
  differentFirstPage: boolean;
  differentOddEven: boolean;
  pageNumberStart: number | null;
  pageNumberFormat: 'decimal' | 'upperRoman' | 'lowerRoman';
  showPageNumbers: boolean;
  header: HeaderFooterSlotConfig;
  footer: HeaderFooterSlotConfig;
  columns: number;
}

export interface DocumentDefaultsMeta {
  fontFamily?: string;
  fontSizePt?: number;
  color?: string;
  lineHeight?: number;
  lineRule?: ParagraphLineRule;
  spaceBeforePt?: number;
  spaceAfterPt?: number;
  firstLineIndentMm?: number;
  letterSpacingPt?: number;
}

export interface DocumentStyleMeta {
  id: string;
  name: string;
  fontFamily?: string;
  fontSizePt?: number;
  color?: string;
  alignment?: 'left' | 'center' | 'right' | 'justify';
  lineHeight?: number;
  lineHeightCss?: string;
  lineRule?: ParagraphLineRule;
  spaceBeforePt?: number;
  spaceAfterPt?: number;
  beforeLines?: number;
  afterLines?: number;
  beforeAutoSpacing?: boolean;
  afterAutoSpacing?: boolean;
  firstLineIndentMm?: number;
  hangingIndentMm?: number;
  leftIndentMm?: number;
  rightIndentMm?: number;
  letterSpacingPt?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  keepNext?: boolean;
  keepLines?: boolean;
}

export interface TocEntryItem {
  id: string;
  title: string;
  level: TocLevel;
  pageNumber: number;
  physicalPageNumber?: number;
  pageLabel?: string;
  anchorId?: string;
  sourceHeadingId?: string;
  chapterId?: string;
  offset?: number;
  pmPos?: number;
  indentMm?: number;
  fontFamily?: string;
  fontSize?: string;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  leader?: 'dotted' | 'dashed' | 'solid' | 'none';
}

export interface TocBlockData {
  id: string;
  title: string;
  showTitle: boolean;
  titleStyle?: {
    fontFamily?: string;
    fontSize?: string;
    color?: string;
    bold?: boolean;
    alignment?: 'left' | 'center' | 'right';
  };
  entries: TocEntryItem[];
  style: TocStyleConfig;
  source: 'novelforge' | 'docx' | 'google-docs';
  isStaticImported?: boolean;
  outdated?: boolean;
  autoUpdate?: boolean;
  lastUpdatedAt?: string;
  sourceSignature?: string;
}

export type TableOfContentsEntry = TocEntryItem;

export interface FootnoteItem {
  id: string;
  num: number;
  kind: 'footnote' | 'endnote';
  text: string;
  fontFamily?: string;
}

export interface DocumentModel {
  sections: DocumentSectionConfig[];
  styles: DocumentStyleMeta[];
  tocEntries: TocEntryItem[];
  tocStyle?: TocStyleConfig;
  hasImportedToc?: boolean;
  footnotes: FootnoteItem[];
  images?: DocumentImageModel[];
  usedFonts?: string[];
  fontSubstitutions?: Record<string, string>;
  pageBgColor?: string;
  docDefaults?: DocumentDefaultsMeta;
  preserveOriginalFormatting?: boolean;
  sourceFormat?: 'novelforge' | 'docx' | 'google-docs' | 'odt';
  sectionKind?: 'cover' | 'toc' | 'frontmatter' | 'body';
  frontmatter?: boolean;
  importedAt?: string;
  driveDocId?: string;
  driveDocName?: string;
  driveDocMimeType?: string;
  driveAutoSave?: boolean;
  driveLastSyncedAt?: string;
}

export interface DocxImportReport {
  fileName: string;
  preserved: string[];
  converted: string[];
  altered: string[];
  unsupported: string[];
  paginationNotes: string[];
  sectionsCount: number;
  stylesCount: number;
  footnotesCount: number;
  imagesCount: number;
  tablesCount: number;
  tocDetected: boolean;
}

export interface WordReviewIssue {
  id: string;
  kind: 'spell' | 'grammar' | 'repetition' | 'adverb' | 'vice' | 'entity_typo' | 'style';
  title: string;
  description: string;
  severity: 'info' | 'warning' | 'error';
  from: number;
  to: number;
  expectedText?: string;
  ruleKey?: string;
  ignoreAllWord?: string;
  ignoreCategoryKey?: string;
  suggestions: Array<{
    label: string;
    replacement: string;
  }>;
  extraMeta?: {
    occurrences?: Array<{ from: number; to: number; page: number; paragraphIndex: number }>;
    entityMatch?: NamedEntity;
    grammarExplanation?: string;
    habitCategory?: string;
    removalPreview?: string;
  };
}

export interface WordReviewSummary {
  word: string;
  from: number;
  to: number;
  page: number;
  paragraphIndex: number;
  sentenceContext: string;
  grammarClass: string;
  definition: string;
  synonymsContextual: string[];
  synonymsNarrative: string[];
  synonymsFormal: string[];
  antonyms: string[];
  entityMatch: NamedEntity | null;
  compoundEntityMatch: { entity: NamedEntity; matchedText: string; from: number; to: number } | null;
  issues: WordReviewIssue[];
  occurrenceCountInDoc: number;
}

export interface HoverHighlightSummary {
  word: string;
  normalized: string;
  scope: HoverRepetitionScope;
  totalInScope: number;
  sameSentenceCount: number;
  sameParagraphCount: number;
  samePageCount: number;
  otherPagesCount: number;
  occurrences: Array<{ from: number; to: number; page: number; paragraphIndex: number; sentenceIndex: number }>;
  semanticRelated: Array<{ word: string; from: number; to: number; page: number }>;
}

export interface NovelForgeSettings {
  theme: 'light' | 'dark';
  uiTheme: AppThemeId;
  uiThemeCustomized?: boolean;
  customAccentColor?: string;
  customUiBg?: string;
  uiDensity?: 'compact' | 'comfortable';
  pageAppearance: PageAppearanceId;
  customPageBg: string;
  customPageText: string;
  language: 'pt-BR' | 'pt-PT';
  editorFont: string;
  customFonts: string[];
  recentFonts?: string[];
  favoriteFonts?: string[];
  uploadedFonts?: UploadedFontAsset[];
  fontSizePx: number;
  lineHeight: number;
  firstLineIndentEm: number;
  paragraphSpacingAfterEm: number;
  letterSpacingPx: number;
  pageSize: 'A4' | 'A5' | 'Letter' | 'LightNovel';
  pageOrientation?: 'portrait' | 'landscape';
  marginMm: { top: number; bottom: number; left: number; right: number };
  marginGutterMm?: number;
  mirrorMargins?: boolean;
  lineRule?: ParagraphLineRule;
  paragraphSpacingBeforePt?: number;
  paragraphIndentLeftCm?: number;
  paragraphIndentRightCm?: number;
  paragraphAlign?: 'left' | 'center' | 'right' | 'justify';
  headerText: string;
  footerText: string;
  showPageNumbers: boolean;
  showRuler?: boolean;
  assistantPanelWidth?: number;
  autosaveDebounceMs: number;
  backupFrequencyMinutes: number;
  storagePath: string;
  dailyWordGoal: number;
  weeklyWordGoal: number;
  monthlyWordGoal: number;
  speechRate: number;
  speechVolume: number;
  speechVoiceURI: string;
  speechScope: SpeechScope;
  hoverRepetitionScope: HoverRepetitionScope;
  repetitionScope?: RepetitionScope;
  repetitionScopeCustomized?: boolean;
  writingToolsShortcut: string;
  pageBreakShortcut?: string;
  ignoreFunctionalWordsInRepetition: boolean;
  functionalRepetitionCustomized?: boolean;
  ignoreRepetitionsInDialogue?: boolean;
  ignoreAdverbsInDialogue?: boolean;
  analyzeTextInsideToc?: boolean;
  autoUpdateToc?: boolean;
  repetitionThresholds: RepetitionThresholds;
  analysisToggles: AnalysisToggles;
  highlightColors: {
    repModerate: string;
    repHigh: string;
    repExcessive: string;
    adverb: string;
    vice: string;
  };
  ignoredWords: string[];
  aiConsentGranted: boolean;
  modeShortcuts: {
    writing: string;
    review: string;
    reading: string;
    focus: string;
  };
}

export interface ProjectDriveSync {
  provider: 'google_drive';
  projectFileId?: string;
  projectFileName?: string;
  autoSaveEnabled: boolean;
  lastSyncedAt?: string;
  accountEmail?: string;
}

export interface Project {
  id: string;
  name: string;
  synopsis: string;
  genre: string;
  tags: string[];
  wordGoal: number;
  status: 'drafting' | 'revising' | 'completed';
  structureType?: ProjectStructureType;
  storagePath?: string;
  driveSync?: ProjectDriveSync | null;
  createdAt: string;
  updatedAt: string;
}

export interface Volume {
  id: string;
  projectId: string;
  title: string;
  sortOrder: number;
}

export interface Chapter {
  id: string;
  projectId: string;
  volumeId: string;
  title: string;
  contentHtml: string;
  contentText: string;
  wordCount: number;
  sortOrder: number;
  documentModel?: DocumentModel | null;
  createdAt: string;
  updatedAt: string;
}

export interface Scene {
  id: string;
  chapterId: string;
  title: string;
  summary: string;
  contentHtml: string;
  sortOrder: number;
  status: 'draft' | 'revised' | 'final';
}

export interface CharacterSheet {
  id: string;
  projectId: string;
  name: string;
  age: string;
  appearance: string;
  personality: string;
  history: string;
  abilities: string;
  relations: string;
  goals: string;
  notes: string;
}

export interface WorldEntry {
  id: string;
  projectId: string;
  category: 'Locais' | 'Magia / Tecnologia' | 'Cultura' | 'Política' | 'Facções' | 'Itens';
  title: string;
  summary: string;
  details: string;
}

export interface TimelineEvent {
  id: string;
  projectId: string;
  eraOrDate: string;
  title: string;
  description: string;
  linkedChapterId: string;
  sortOrder: number;
}

export interface WritingNote {
  id: string;
  projectId: string;
  targetType: 'project' | 'chapter' | 'paragraph';
  targetId: string;
  title: string;
  content: string;
  color: string;
  createdAt: string;
}

export interface BookmarkItem {
  id: string;
  projectId: string;
  chapterId: string;
  label: string;
  excerpt: string;
  positionOffset: number;
  createdAt: string;
}

export interface ChapterVersion {
  id: string;
  chapterId: string;
  label: string;
  contentHtml: string;
  wordCount: number;
  createdAt: string;
}

export interface RevisionComment {
  id: string;
  chapterId: string;
  excerpt: string;
  comment: string;
  resolved: boolean;
  createdAt: string;
}

export interface WritingHabitRule {
  id: string;
  projectId: string;
  term: string;
  category: 'Clichê' | 'Muleta Narrativa' | 'Excesso' | 'Frase Genérica' | 'Termo Proibido' | 'Palavra a evitar' | 'Personalizado';
  severity: 'low' | 'medium' | 'high';
  suggestion: string;
  isRegex: boolean;
  enabled: boolean;
}

export interface ProductivitySession {
  id: string;
  projectId: string;
  dateIso: string;
  wordsAdded: number;
  wordsDeleted: number;
  netWords: number;
  durationSeconds: number;
  createdAt: string;
}

export interface BackupEntry {
  fileName: string;
  projectId: string;
  projectName: string;
  createdAt: string;
  sizeBytes: number;
}

export interface SpellIssue {
  id: string;
  word: string;
  from: number;
  to: number;
  page: number;
  paragraphIndex: number;
  suggestions: string[];
  context: string;
}

export interface GrammarIssue {
  id: string;
  ruleId: string;
  category: string;
  excerpt: string;
  explanation: string;
  suggestion: string;
  from: number;
  to: number;
  page: number;
}

export type RepetitionSeverity = 'moderate' | 'high' | 'excessive';

export interface RepetitionOccurrence {
  id: string;
  word: string;
  from: number;
  to: number;
  page: number;
  paragraphIndex: number;
  countInScope: number;
  scope: 'page' | 'paragraph' | 'sentence' | 'proximity' | 'chapter' | 'nearbyParagraphs' | 'wordWindow';
  severity: RepetitionSeverity;
  alternatives: string[];
  isPhrase?: boolean;
  ngramSize?: number;
  groupId?: string;
  context?: string;
  wordDistanceFromPrev?: number;
}

export interface RepetitionGroupOccurrence {
  id: string;
  from: number;
  to: number;
  page: number;
  paragraphIndex: number;
  context: string;
  wordDistanceFromPrev: number | null;
  ruleKey?: string;
}

export interface RepetitionExpressionGroup {
  id: string;
  expression: string;
  normalized: string;
  isPhrase: boolean;
  ngramSize: number;
  count: number;
  pages: number[];
  paragraphs: number[];
  minWordDistance: number;
  scope?: RepetitionScope;
  severity: RepetitionSeverity;
  ruleKey?: string;
  suggestions: string[];
  contextualSuggestions?: string[];
  occurrences: RepetitionGroupOccurrence[];
}

export interface AdverbOccurrence {
  id: string;
  word: string;
  sentence: string;
  context: string;
  reason: string;
  isEssentialNarrative: boolean;
  suggestedRemoval: string;
  alternatives: string[];
  from: number;
  to: number;
  page: number;
}

export interface ViceOccurrence {
  id: string;
  habitId: string;
  term: string;
  category: WritingHabitRule['category'];
  severity: WritingHabitRule['severity'];
  suggestion: string;
  context: string;
  from: number;
  to: number;
  page: number;
}

export interface LiteraryRecommendation {
  id: string;
  category: 'Diálogos' | 'Ritmo' | 'Vocabulário' | 'Verbos' | 'Tempo Verbal' | 'Estilo';
  title: string;
  observation: string;
  suggestion: string;
  from?: number;
  to?: number;
}

export type WordGrammarClass = 'Substantivo' | 'Verbo' | 'Adjetivo' | 'Advérbio' | 'Conjunção' | 'Funcional';

export interface WordFrequencyEntry {
  word: string;
  count: number;
  category: WordGrammarClass;
  pages: number[];
  firstOffset: number;
}

export interface ManuscriptStats {
  totalWords: number;
  totalCharsWithSpaces: number;
  totalCharsWithoutSpaces: number;
  totalParagraphs: number;
  totalSentences: number;
  totalPages: number;
  avgWordsPerSentence: number;
  avgWordsPerParagraph: number;
  estimatedReadingMinutes: number;
  uniqueWords: number;
  lexicalRichnessPct: number;
  wordsPerPageDistribution: Array<{ page: number; words: number; repetitions: number }>;
  topRepeatedWords: WordFrequencyEntry[];
  topVices: Array<{ term: string; count: number; category: string }>;
}

export interface AnalysisResult {
  chapterId: string;
  textHash?: string;
  analyzedAt: number;
  durationMs: number;
  spellIssues: SpellIssue[];
  grammarIssues: GrammarIssue[];
  repetitions: RepetitionOccurrence[];
  repetitionGroups?: RepetitionExpressionGroup[];
  adverbs: AdverbOccurrence[];
  vices: ViceOccurrence[];
  literaryRecommendations: LiteraryRecommendation[];
  stats: ManuscriptStats;
}

export interface SynonymLookupResult {
  word: string;
  grammarClass: string;
  definition: string;
  contextual: string[];
  formal: string[];
  simple: string[];
  narrative: string[];
  antonyms: string[];
}

export type ExportFormat = 'docx' | 'pdf' | 'odt' | 'rtf' | 'html' | 'md' | 'txt';

export interface ExportConfig {
  format: ExportFormat;
  scope: 'book' | 'chapter';
  chapterId?: string;
  pageSize: 'A4' | 'A5' | 'Letter' | 'LightNovel';
  marginMm: { top: number; bottom: number; left: number; right: number };
  fontFamily: string;
  fontSizePt: number;
  lineHeight: number;
  firstLineIndentCm: number;
  includeTableOfContents: boolean;
  includePageNumbers: boolean;
  startChaptersOnNewPage: boolean;
  headerText: string;
  footerText: string;
}

export type AiActionType =
  | 'improve_fluidity'
  | 'rewrite_natural'
  | 'enhance_dialogue'
  | 'reduce_redundancy'
  | 'review_rhythm'
  | 'keep_author_voice';
