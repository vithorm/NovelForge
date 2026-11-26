import React, { useEffect, useState } from 'react';
import {
  BookMarked,
  Check,
  Download,
  FolderOpen,
  HardDrive,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppThemeId,
  BackupEntry,
  DocumentModel,
  LiteraryStyleConfig,
  NovelForgeSettings,
  PageAppearanceId,
  ParagraphLineRule,
  Project,
} from '../../types/novelforge';
import { LITERARY_FONTS } from '../editor/FormattingToolbar';

export type SettingsTab = 'typography' | 'layout' | 'styles' | 'analysis' | 'dictionary' | 'storage';

interface SettingsModalProps {
  projectId: string;
  activeProject?: Project | null;
  activeDocumentModel?: DocumentModel | null;
  initialTab?: SettingsTab;
  settings: NovelForgeSettings;
  styles: LiteraryStyleConfig[];
  personalDictionary: Array<{ word: string; language: string }>;
  onUpdateSettings: (partial: Partial<NovelForgeSettings>) => Promise<void>;
  onUpdateStyles: (styles: LiteraryStyleConfig[]) => Promise<void>;
  onApplyLayoutToChapter?: (draft: NovelForgeSettings) => Promise<void>;
  onOpenSectionLayout?: () => void;
  onAddPersonalWord: (word: string) => Promise<void>;
  onRemovePersonalWord: (word: string) => Promise<void>;
  onProjectStorageUpdated?: () => Promise<void>;
  onClose: () => void;
}

interface ThemeCardDef {
  id: AppThemeId;
  label: string;
  group: 'editorial' | 'blue' | 'light';
  swatches: [string, string, string];
  isLight?: boolean;
}

const UI_THEME_CARDS: ThemeCardDef[] = [
  { id: 'graphite', label: 'Grafite Editorial (Padrão)', group: 'editorial', swatches: ['#111317', '#1B2028', '#477DAA'] },
  { id: 'obsidian_amber', label: 'Obsidiana & Âmbar', group: 'editorial', swatches: ['#121110', '#1E1B18', '#C48B3F'] },
  { id: 'forest_ink', label: 'Verde-Musgo Editorial', group: 'editorial', swatches: ['#101613', '#19221E', '#4F8F6E'] },
  { id: 'burgundy_velvet', label: 'Borgonha Literário', group: 'editorial', swatches: ['#161114', '#231A1F', '#A84E68'] },
  { id: 'plum_nocturne', label: 'Ameixa Noturno', group: 'editorial', swatches: ['#131118', '#1F1B28', '#8B6BB8'] },
  { id: 'sepia_studio', label: 'Estúdio Sépia', group: 'editorial', swatches: ['#191612', '#26211B', '#B58952'] },
  { id: 'monochrome_noir', label: 'Monocromático Noir', group: 'editorial', swatches: ['#0E0E10', '#1B1B1F', '#8E929B'] },
  { id: 'liquid_glass', label: 'Liquid Glass', group: 'blue', swatches: ['#060F1D', '#102442', '#38BDF8'] },
  { id: 'midnight_blue', label: 'Azul Meia-Noite', group: 'blue', swatches: ['#081020', '#132240', '#60A5FA'] },
  { id: 'deep_ocean', label: 'Oceano Profundo', group: 'blue', swatches: ['#04131B', '#0C2B3B', '#2DD4BF'] },
  { id: 'warm_parchment', label: 'Pergaminho Claro', group: 'light', swatches: ['#F4EFE6', '#FAF7F1', '#8C5E3C'], isLight: true },
  { id: 'arctic_blue', label: 'Azul Ártico (Claro)', group: 'light', swatches: ['#EFF6FF', '#FFFFFF', '#2563EB'], isLight: true },
];

const ACCENT_PRESETS: Array<{ label: string; color: string }> = [
  { label: 'Azul Aço', color: '#477DAA' },
  { label: 'Âmbar Quente', color: '#C48B3F' },
  { label: 'Esmeralda', color: '#4F8F6E' },
  { label: 'Bordô', color: '#A84E68' },
  { label: 'Violeta', color: '#8B6BB8' },
  { label: 'Terracota', color: '#BD6B4A' },
  { label: 'Grafite', color: '#848A94' },
];

const PAGE_APPEARANCE_OPTIONS: Array<{ id: PageAppearanceId; label: string }> = [
  { id: 'white', label: 'Branco Clássico (Padrão)' },
  { id: 'cream', label: 'Creme Editorial' },
  { id: 'light_gray', label: 'Cinza Claro' },
  { id: 'dark', label: 'Noturno Escuro' },
  { id: 'custom', label: 'Personalizado' },
];

interface StorageProjectInfo {
  id: string;
  name: string;
  structureType: string;
  storagePath: string;
  resolvedPath: string;
  isDefault: boolean;
  exists: boolean;
}

interface StorageInfoPayload {
  appDataDir: string;
  defaultStoriesDir: string;
  projects: StorageProjectInfo[];
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  projectId,
  activeProject,
  activeDocumentModel,
  initialTab,
  settings,
  styles,
  personalDictionary,
  onUpdateSettings,
  onUpdateStyles,
  onApplyLayoutToChapter,
  onOpenSectionLayout,
  onAddPersonalWord,
  onRemovePersonalWord,
  onProjectStorageUpdated,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTab>(initialTab ?? 'typography');
  const [draft, setDraft] = useState<NovelForgeSettings>(settings);
  const [stylesDraft, setStylesDraft] = useState<LiteraryStyleConfig[]>(styles);
  const [customFontInput, setCustomFontInput] = useState('');
  const [newDictWord, setNewDictWord] = useState('');
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [storageInfo, setStorageInfo] = useState<StorageInfoPayload | null>(null);
  const [storyPathInput, setStoryPathInput] = useState<string>(activeProject?.storagePath || '');
  const [storageBusy, setStorageBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [layoutApplying, setLayoutApplying] = useState(false);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  const loadBackups = async () => {
    const res = await fetch('/api/backups');
    if (res.ok) {
      const data = await res.json();
      setBackups(data.backups || []);
    }
  };

  const loadStorageInfo = async () => {
    const res = await fetch('/api/storage/info');
    if (res.ok) {
      const data: StorageInfoPayload = await res.json();
      setStorageInfo(data);
      const current = data.projects.find((p) => p.id === projectId);
      if (current) {
        setStoryPathInput(current.storagePath || '');
      }
    }
  };

  useEffect(() => {
    if (tab === 'storage') {
      loadBackups().catch(() => {});
      loadStorageInfo().catch(() => {});
    }
  }, [tab, projectId]);

  const fonts = Array.from(new Set([...LITERARY_FONTS, ...draft.customFonts]));

  const handleSave = async () => {
    await onUpdateSettings(draft);
    await onUpdateStyles(stylesDraft);
    setStatusMsg('Preferências e estilos salvos localmente.');
  };

  const pickDesktopDirectory = async (): Promise<string | null> => {
    const desktop = (window as unknown as {
      novelforgeDesktop?: { selectDirectory?: () => Promise<string | null> };
    }).novelforgeDesktop;
    if (desktop?.selectDirectory) {
      return await desktop.selectDirectory();
    }
    return null;
  };

  const handleChooseDesktopFolder = async () => {
    const selected = await pickDesktopDirectory();
    if (selected) {
      setDraft({ ...draft, storagePath: selected });
    }
  };

  const handleChooseStoryFolder = async () => {
    const selected = await pickDesktopDirectory();
    if (selected) {
      setStoryPathInput(selected);
    }
  };

  const handleSaveStoryStorage = async (useDefault = false) => {
    setStorageBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/storage`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          useDefault ? { useDefault: true } : { storagePath: storyPathInput.trim() }
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMsg(data.error || 'Erro ao atualizar a pasta da história.');
        return;
      }
      if (useDefault) setStoryPathInput('');
      await loadStorageInfo();
      await onProjectStorageUpdated?.();
      setStatusMsg(
        useDefault
          ? 'História restaurada para a pasta padrão do aplicativo e sincronizada.'
          : 'Pasta da história salva e arquivos sincronizados com sucesso.'
      );
    } finally {
      setStorageBusy(false);
    }
  };

  const handleSyncProjectStorage = async (targetProjectId: string) => {
    setStorageBusy(true);
    try {
      const res = await fetch(`/api/projects/${targetProjectId}/storage/sync`, { method: 'POST' });
      if (res.ok) {
        await loadStorageInfo();
        setStatusMsg('Arquivos da história sincronizados na pasta configurada.');
      }
    } finally {
      setStorageBusy(false);
    }
  };

  const handleManualBackup = async () => {
    const res = await fetch(`/api/backups/${projectId}`, { method: 'POST' });
    if (res.ok) {
      await loadBackups();
      setStatusMsg('Backup completo gerado com sucesso.');
    }
  };

  const selectTheme = (card: ThemeCardDef) => {
    setDraft({
      ...draft,
      uiTheme: card.id,
      uiThemeCustomized: true,
      theme: card.isLight ? 'light' : 'dark',
    });
  };

  const currentStoryStorage = storageInfo?.projects.find((p) => p.id === projectId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="nf-modal-glass flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl">
        <div className="nf-border flex items-center justify-between border-b px-6 py-4">
          <div className="flex items-center gap-2">
            <Sliders className="nf-accent-text h-5 w-5" />
            <h2 className="font-display text-lg font-semibold">
              Configurações do Estúdio
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="nf-muted-text rounded p-1 hover:bg-white/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="nf-surface-alt nf-border flex flex-wrap gap-1 border-b px-4 py-2 text-xs">
          {(
            [
              { id: 'typography', label: 'Aparência & Tipografia' },
              { id: 'layout', label: 'Layout & Parágrafos' },
              { id: 'styles', label: 'Estilos & Atalhos' },
              { id: 'analysis', label: 'Repetições & Diálogos' },
              { id: 'dictionary', label: `Dicionário Pessoal (${personalDictionary.length})` },
              { id: 'storage', label: 'Armazenamento & Pastas' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                tab === t.id
                  ? 'bg-[var(--nf-accent-soft)] text-[var(--nf-text)] ring-1 ring-[var(--nf-accent)]'
                  : 'nf-muted-text hover:text-[var(--nf-text)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 text-xs">
          {tab === 'typography' && (
            <div className="space-y-6">
              {/* Expanded UI Theme Picker */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 font-semibold">
                  <Palette className="nf-accent-text h-4 w-4" />
                  Tema da Interface
                </div>

                {(
                  [
                    { key: 'editorial', title: 'Escuros Editoriais (Neutros & Quentes)' },
                    { key: 'blue', title: 'Tons Azuis' },
                    { key: 'light', title: 'Temas Claros' },
                  ] as const
                ).map((grp) => (
                  <div key={grp.key} className="mb-3">
                    <div className="nf-muted-text mb-1.5 text-[11px] font-medium">{grp.title}</div>
                    <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                      {UI_THEME_CARDS.filter((c) => c.group === grp.key).map((card) => {
                        const active = (draft.uiTheme ?? 'graphite') === card.id;
                        return (
                          <button
                            key={card.id}
                            type="button"
                            onClick={() => selectTheme(card)}
                            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                              active
                                ? 'border-[var(--nf-accent)] bg-[var(--nf-accent-soft)]'
                                : 'nf-border nf-surface-alt hover:opacity-90'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="flex shrink-0 items-center gap-0.5">
                                {card.swatches.map((hex, i) => (
                                  <span
                                    key={i}
                                    className="h-3.5 w-3.5 rounded-sm border border-white/15"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </span>
                              <span className="truncate text-[11px] font-medium">{card.label}</span>
                            </div>
                            {active && <Check className="nf-accent-text h-3.5 w-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Custom Accent & Background Overrides */}
              <div className="nf-surface-alt nf-border space-y-3 rounded-lg border p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Personalização Avançada da Interface</span>
                  {(draft.customAccentColor || draft.customUiBg) && (
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, customAccentColor: '', customUiBg: '' })}
                      className="nf-accent-text inline-flex items-center gap-1 text-[11px] hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restaurar cores do tema
                    </button>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="nf-muted-text mb-1.5 block text-[11px] font-medium">
                      Cor de destaque personalizada
                    </label>
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {ACCENT_PRESETS.map((p) => (
                        <button
                          key={p.color}
                          type="button"
                          title={p.label}
                          onClick={() => setDraft({ ...draft, customAccentColor: p.color })}
                          className={`h-6 w-6 rounded-md border transition-transform hover:scale-105 ${
                            draft.customAccentColor?.toLowerCase() === p.color.toLowerCase()
                              ? 'border-white ring-2 ring-white/40'
                              : 'border-white/20'
                          }`}
                          style={{ backgroundColor: p.color }}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={draft.customAccentColor || '#477DAA'}
                        onChange={(e) => setDraft({ ...draft, customAccentColor: e.target.value })}
                        className="h-7 w-9 cursor-pointer rounded border border-white/15 bg-transparent"
                      />
                      <input
                        value={draft.customAccentColor || ''}
                        onChange={(e) => setDraft({ ...draft, customAccentColor: e.target.value })}
                        placeholder="Padrão do tema"
                        className="nf-input flex-1 rounded px-2 py-1 font-mono-tabular text-[11px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="nf-muted-text mb-1.5 block text-[11px] font-medium">
                      Cor de fundo da interface (opcional)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={draft.customUiBg || '#111317'}
                        onChange={(e) => setDraft({ ...draft, customUiBg: e.target.value })}
                        className="h-7 w-9 cursor-pointer rounded border border-white/15 bg-transparent"
                      />
                      <input
                        value={draft.customUiBg || ''}
                        onChange={(e) => setDraft({ ...draft, customUiBg: e.target.value })}
                        placeholder="Padrão do tema"
                        className="nf-input flex-1 rounded px-2 py-1 font-mono-tabular text-[11px]"
                      />
                    </div>
                    <p className="nf-muted-text mt-1.5 text-[10px]">
                      Altera apenas o entorno da interface; a folha do documento continua independente.
                    </p>
                  </div>
                </div>
              </div>

              {/* Independent Paper Color */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium">Cor da página (Folhas)</label>
                  <select
                    value={draft.pageAppearance ?? 'white'}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        pageAppearance: e.target.value as PageAppearanceId,
                      })
                    }
                    className="nf-input w-full rounded px-2.5 py-2"
                  >
                    {PAGE_APPEARANCE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="nf-muted-text mt-1 text-[10px]">
                    O tema da interface não altera a folha branca do documento.
                  </p>
                </div>
                <div>
                  <label className="mb-1 block font-medium">Variante do idioma</label>
                  <select
                    value={draft.language}
                    onChange={(e) => setDraft({ ...draft, language: e.target.value as 'pt-BR' | 'pt-PT' })}
                    className="nf-input w-full rounded px-2.5 py-2"
                  >
                    <option value="pt-BR">Português (Brasil)</option>
                    <option value="pt-PT">Português (Portugal)</option>
                  </select>
                </div>
              </div>

              {draft.pageAppearance === 'custom' && (
                <div className="nf-surface-alt nf-border grid gap-4 rounded-lg border p-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Fundo da página</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={draft.customPageBg || '#FFFFFF'}
                        onChange={(e) => setDraft({ ...draft, customPageBg: e.target.value })}
                        className="h-8 w-10 cursor-pointer rounded border border-white/15 bg-transparent"
                      />
                      <input
                        value={draft.customPageBg || '#FFFFFF'}
                        onChange={(e) => setDraft({ ...draft, customPageBg: e.target.value })}
                        className="nf-input flex-1 rounded px-2 py-1 font-mono-tabular text-[11px]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Texto da página</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={draft.customPageText || '#111827'}
                        onChange={(e) => setDraft({ ...draft, customPageText: e.target.value })}
                        className="h-8 w-10 cursor-pointer rounded border border-white/15 bg-transparent"
                      />
                      <input
                        value={draft.customPageText || '#111827'}
                        onChange={(e) => setDraft({ ...draft, customPageText: e.target.value })}
                        className="nf-input flex-1 rounded px-2 py-1 font-mono-tabular text-[11px]"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium">Formato padrão da folha</label>
                  <select
                    value={draft.pageSize}
                    onChange={(e) => setDraft({ ...draft, pageSize: e.target.value as NovelForgeSettings['pageSize'] })}
                    className="nf-input w-full rounded px-2.5 py-2"
                  >
                    <option value="LightNovel">Light Novel (140×210 mm)</option>
                    <option value="A5">A5 Editorial (148×210 mm)</option>
                    <option value="A4">A4 (210×297 mm)</option>
                    <option value="Letter">Carta (216×279 mm)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium">Cabeçalho padrão das folhas</label>
                  <input
                    value={draft.headerText}
                    onChange={(e) => setDraft({ ...draft, headerText: e.target.value })}
                    placeholder="Opcional"
                    className="nf-input w-full rounded px-2.5 py-2"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium">Fonte principal do manuscrito</label>
                  <select
                    value={draft.editorFont}
                    onChange={(e) => setDraft({ ...draft, editorFont: e.target.value })}
                    className="nf-input w-full rounded px-2.5 py-2"
                  >
                    {fonts.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium">Adicionar fonte instalada no sistema</label>
                  <div className="flex gap-2">
                    <input
                      value={customFontInput}
                      onChange={(e) => setCustomFontInput(e.target.value)}
                      placeholder="Ex.: Palatino, Book Antiqua"
                      className="nf-input flex-1 rounded px-2.5 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const f = customFontInput.trim();
                        if (!f) return;
                        setDraft({
                          ...draft,
                          customFonts: Array.from(new Set([...draft.customFonts, f])),
                          editorFont: f,
                        });
                        setCustomFontInput('');
                      }}
                      className="nf-btn-primary rounded px-3"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Tamanho da fonte</span>
                    <span className="font-mono-tabular">{draft.fontSizePx} px</span>
                  </div>
                  <input
                    type="range"
                    min={13}
                    max={26}
                    value={draft.fontSizePx}
                    onChange={(e) => setDraft({ ...draft, fontSizePx: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Espaçamento entre linhas</span>
                    <span className="font-mono-tabular">{draft.lineHeight.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={1.2}
                    max={2.4}
                    step={0.05}
                    value={draft.lineHeight}
                    onChange={(e) => setDraft({ ...draft, lineHeight: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Recuo de 1ª linha</span>
                    <span className="font-mono-tabular">{draft.firstLineIndentEm.toFixed(1)} em</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={3}
                    step={0.1}
                    value={draft.firstLineIndentEm}
                    onChange={(e) => setDraft({ ...draft, firstLineIndentEm: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Espaçamento entre letras</span>
                    <span className="font-mono-tabular">{draft.letterSpacingPx.toFixed(1)} px</span>
                  </div>
                  <input
                    type="range"
                    min={-0.5}
                    max={2.5}
                    step={0.1}
                    value={draft.letterSpacingPx}
                    onChange={(e) => setDraft({ ...draft, letterSpacingPx: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Espaço após parágrafo</span>
                    <span className="font-mono-tabular">{draft.paragraphSpacingAfterEm.toFixed(2)} em</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.8}
                    step={0.05}
                    value={draft.paragraphSpacingAfterEm}
                    onChange={(e) => setDraft({ ...draft, paragraphSpacingAfterEm: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Velocidade de leitura em voz alta</span>
                    <span className="font-mono-tabular">{draft.speechRate.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    value={draft.speechRate}
                    onChange={(e) => setDraft({ ...draft, speechRate: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Volume padrão do Leitor Narrativo</span>
                    <span className="font-mono-tabular">{Math.round((draft.speechVolume ?? 1) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={draft.speechVolume ?? 1}
                    onChange={(e) => setDraft({ ...draft, speechVolume: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'layout' && (
            <div className="space-y-6">
              {activeDocumentModel?.sections?.[0] && (
                <div className="nf-surface-alt nf-border flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5">
                  <div className="text-[11px]">
                    <span className="font-semibold">Layout ativo no capítulo: </span>
                    <span className="nf-muted-text">
                      {activeDocumentModel.sections[0].pageSize} ·{' '}
                      {activeDocumentModel.sections[0].orientation === 'landscape' ? 'Paisagem' : 'Retrato'} · Margens{' '}
                      {activeDocumentModel.sections[0].margins.topMm}/{activeDocumentModel.sections[0].margins.bottomMm}/
                      {activeDocumentModel.sections[0].margins.leftMm}/{activeDocumentModel.sections[0].margins.rightMm} mm
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const sec = activeDocumentModel.sections[0];
                      const dd = activeDocumentModel.docDefaults;
                      setDraft((prev) => ({
                        ...prev,
                        pageSize: sec.pageSize === 'Custom' ? prev.pageSize : sec.pageSize,
                        pageOrientation: sec.orientation,
                        marginMm: {
                          top: sec.margins.topMm,
                          bottom: sec.margins.bottomMm,
                          left: sec.margins.leftMm,
                          right: sec.margins.rightMm,
                        },
                        marginGutterMm: sec.margins.gutterMm ?? 0,
                        mirrorMargins: Boolean(sec.margins.mirrorMargins),
                        ...(dd?.lineHeight ? { lineHeight: dd.lineHeight } : {}),
                        ...(dd?.spaceBeforePt !== undefined ? { paragraphSpacingBeforePt: dd.spaceBeforePt } : {}),
                      }));
                      setStatusMsg('Valores do capítulo atual carregados no formulário.');
                    }}
                    className="nf-border rounded border px-2.5 py-1 text-[11px] font-medium hover:bg-white/5"
                  >
                    Carregar do capítulo
                  </button>
                </div>
              )}

              <div>
                <div className="mb-3 font-semibold">Página &amp; Margens</div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium">Tamanho da folha</label>
                    <select
                      value={draft.pageSize}
                      onChange={(e) =>
                        setDraft({ ...draft, pageSize: e.target.value as NovelForgeSettings['pageSize'] })
                      }
                      className="nf-input w-full rounded px-2.5 py-2"
                    >
                      <option value="A4">A4 (210 × 297 mm)</option>
                      <option value="A5">A5 Editorial (148 × 210 mm)</option>
                      <option value="Letter">Carta (216 × 279 mm)</option>
                      <option value="LightNovel">Edição Literária (140 × 210 mm)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium">Orientação</label>
                    <select
                      value={draft.pageOrientation ?? 'portrait'}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          pageOrientation: e.target.value as 'portrait' | 'landscape',
                        })
                      }
                      className="nf-input w-full rounded px-2.5 py-2"
                    >
                      <option value="portrait">Retrato (Vertical)</option>
                      <option value="landscape">Paisagem (Horizontal)</option>
                    </select>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-5">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Superior (mm)</label>
                    <input
                      type="number"
                      min={5}
                      max={80}
                      step={1}
                      value={draft.marginMm.top}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          marginMm: { ...draft.marginMm, top: Math.max(5, Number(e.target.value) || 20) },
                        })
                      }
                      className="nf-input w-full rounded px-2 py-1.5 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Inferior (mm)</label>
                    <input
                      type="number"
                      min={5}
                      max={80}
                      step={1}
                      value={draft.marginMm.bottom}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          marginMm: { ...draft.marginMm, bottom: Math.max(5, Number(e.target.value) || 20) },
                        })
                      }
                      className="nf-input w-full rounded px-2 py-1.5 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Esquerda / Interna (mm)</label>
                    <input
                      type="number"
                      min={5}
                      max={80}
                      step={1}
                      value={draft.marginMm.left}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          marginMm: { ...draft.marginMm, left: Math.max(5, Number(e.target.value) || 22) },
                        })
                      }
                      className="nf-input w-full rounded px-2 py-1.5 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Direita / Externa (mm)</label>
                    <input
                      type="number"
                      min={5}
                      max={80}
                      step={1}
                      value={draft.marginMm.right}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          marginMm: { ...draft.marginMm, right: Math.max(5, Number(e.target.value) || 20) },
                        })
                      }
                      className="nf-input w-full rounded px-2 py-1.5 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium">Medianiz / Lombada (mm)</label>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      step={1}
                      value={draft.marginGutterMm ?? 0}
                      onChange={(e) =>
                        setDraft({ ...draft, marginGutterMm: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="nf-input w-full rounded px-2 py-1.5 font-mono-tabular"
                    />
                  </div>
                </div>

                <label className="mt-3 flex items-center gap-2 text-[11px] font-medium">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.mirrorMargins)}
                    onChange={(e) => setDraft({ ...draft, mirrorMargins: e.target.checked })}
                  />
                  <span>Espelhar margens entre páginas pares e ímpares (layout de livro impresso)</span>
                </label>
              </div>

              <div className="nf-border border-t pt-5">
                <div className="mb-3 font-semibold">Parágrafos, Espaçamento &amp; Recuos</div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-medium">Alinhamento padrão</label>
                    <select
                      value={draft.paragraphAlign ?? 'left'}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          paragraphAlign: e.target.value as 'left' | 'center' | 'right' | 'justify',
                        })
                      }
                      className="nf-input w-full rounded px-2.5 py-2"
                    >
                      <option value="left">Esquerda</option>
                      <option value="justify">Justificado</option>
                      <option value="center">Centralizado</option>
                      <option value="right">Direita</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium">Regra de entrelinha</label>
                    <select
                      value={draft.lineRule ?? 'auto'}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          lineRule: e.target.value as ParagraphLineRule,
                        })
                      }
                      className="nf-input w-full rounded px-2.5 py-2"
                    >
                      <option value="auto">Múltipla / Proporcional</option>
                      <option value="exact">Exata (baseada na fonte)</option>
                      <option value="atLeast">Pelo menos</option>
                    </select>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium">Espaçamento entre linhas</span>
                      <span className="font-mono-tabular">{draft.lineHeight.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={1.0}
                      max={2.6}
                      step={0.05}
                      value={draft.lineHeight}
                      onChange={(e) => setDraft({ ...draft, lineHeight: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span>Espaço antes do parágrafo</span>
                      <span className="font-mono-tabular">{(draft.paragraphSpacingBeforePt ?? 0).toFixed(0)} pt</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={36}
                      step={1}
                      value={draft.paragraphSpacingBeforePt ?? 0}
                      onChange={(e) => setDraft({ ...draft, paragraphSpacingBeforePt: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span>Espaço após o parágrafo</span>
                      <span className="font-mono-tabular">{draft.paragraphSpacingAfterEm.toFixed(2)} em</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2.0}
                      step={0.05}
                      value={draft.paragraphSpacingAfterEm}
                      onChange={(e) => setDraft({ ...draft, paragraphSpacingAfterEm: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span>Recuo de 1ª linha</span>
                      <span className="font-mono-tabular">{draft.firstLineIndentEm.toFixed(2)} em</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={3.5}
                      step={0.1}
                      value={draft.firstLineIndentEm}
                      onChange={(e) => setDraft({ ...draft, firstLineIndentEm: Number(e.target.value) })}
                      className="w-full"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium">Recuo esquerdo (cm)</label>
                      <input
                        type="number"
                        min={0}
                        max={6}
                        step={0.1}
                        value={draft.paragraphIndentLeftCm ?? 0}
                        onChange={(e) =>
                          setDraft({ ...draft, paragraphIndentLeftCm: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="nf-input w-full rounded px-2 py-1.5 font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium">Recuo direito (cm)</label>
                      <input
                        type="number"
                        min={0}
                        max={6}
                        step={0.1}
                        value={draft.paragraphIndentRightCm ?? 0}
                        onChange={(e) =>
                          setDraft({ ...draft, paragraphIndentRightCm: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="nf-input w-full rounded px-2 py-1.5 font-mono-tabular"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {onApplyLayoutToChapter && (
                <div className="nf-surface-alt nf-border flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5">
                  <div className="text-[11px]">
                    <div className="font-semibold">Aplicação imediata ao capítulo aberto</div>
                    <div className="nf-muted-text">
                      Atualiza as margens da página, entrelinha, alinhamento e recuos em todos os parágrafos do capítulo atual.
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenSectionLayout && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenSectionLayout();
                        }}
                        className="nf-border rounded-lg border px-3 py-2 text-xs font-medium hover:bg-white/5"
                      >
                        Cabeçalhos &amp; Seções...
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={layoutApplying}
                      onClick={async () => {
                        setLayoutApplying(true);
                        try {
                          await onApplyLayoutToChapter(draft);
                          setStatusMsg('Layout da folha e dos parágrafos aplicado ao capítulo atual.');
                        } finally {
                          setLayoutApplying(false);
                        }
                      }}
                      className="nf-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {layoutApplying ? 'Aplicando...' : 'Aplicar ao capítulo atual'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'styles' && (
            <div className="space-y-6">
              <div>
                <div className="mb-2 font-semibold">
                  Estilos Literários Personalizáveis
                </div>
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {stylesDraft.map((st, idx) => (
                    <div
                      key={st.id}
                      className="nf-border grid grid-cols-12 items-center gap-2 rounded-lg border p-2"
                    >
                      <div className="col-span-12 sm:col-span-4 font-medium truncate" title={st.name}>
                        {st.name}
                      </div>
                      <select
                        value={st.fontFamily}
                        onChange={(e) =>
                          setStylesDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, fontFamily: e.target.value } : item))
                          )
                        }
                        className="nf-input col-span-6 sm:col-span-3 rounded px-1.5 py-1 text-[11px]"
                      >
                        {fonts.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                      <input
                        value={st.fontSize}
                        title="Tamanho (ex: 17px)"
                        onChange={(e) =>
                          setStylesDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, fontSize: e.target.value } : item))
                          )
                        }
                        className="nf-input col-span-3 sm:col-span-2 rounded px-1.5 py-1 font-mono-tabular text-[11px]"
                      />
                      <input
                        type="number"
                        step={0.05}
                        min={1}
                        max={2.6}
                        title="Entrelinha"
                        value={st.lineHeight}
                        onChange={(e) =>
                          setStylesDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, lineHeight: Number(e.target.value) || 1.5 } : item))
                          )
                        }
                        className="nf-input col-span-3 sm:col-span-1 rounded px-1 py-1 font-mono-tabular text-[11px]"
                      />
                      <input
                        value={st.textIndent}
                        title="Recuo (ex: 1.5em)"
                        onChange={(e) =>
                          setStylesDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, textIndent: e.target.value } : item))
                          )
                        }
                        className="nf-input col-span-6 sm:col-span-2 rounded px-1.5 py-1 font-mono-tabular text-[11px]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Editorial Editor Shortcuts Reference */}
              <div className="nf-surface-alt nf-border rounded-lg border p-3.5">
                <div className="mb-2 font-semibold">Atalhos Editoriais Integrados</div>
                <div className="grid gap-2 text-[11px] sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="nf-muted-text">Inserir quebra de página</span>
                    <kbd className="nf-border rounded border px-1.5 py-0.5 font-mono-tabular">Ctrl+Enter</kbd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="nf-muted-text">Auto-completar travessão (—)</span>
                    <kbd className="nf-border rounded border px-1.5 py-0.5 font-mono-tabular">--- → —</kbd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="nf-muted-text">Localizar e substituir</span>
                    <kbd className="nf-border rounded border px-1.5 py-0.5 font-mono-tabular">Ctrl+H</kbd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="nf-muted-text">Sair do Modo Foco</span>
                    <kbd className="nf-border rounded border px-1.5 py-0.5 font-mono-tabular">Esc</kbd>
                  </div>
                </div>
              </div>

              <div className="nf-border border-t pt-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold">
                    Atalhos de Teclado dos Modos de Escrita
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        modeShortcuts: {
                          writing: 'Alt+1',
                          review: 'Alt+2',
                          reading: 'Alt+3',
                          focus: 'Alt+4',
                        },
                      })
                    }
                    className="nf-accent-text text-[11px] hover:underline"
                  >
                    Restaurar padrão
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {(
                    [
                      { key: 'writing', label: 'Modo Escrita' },
                      { key: 'review', label: 'Modo Revisão' },
                      { key: 'reading', label: 'Modo Leitura' },
                      { key: 'focus', label: 'Modo Foco' },
                    ] as const
                  ).map((sc) => (
                    <div key={sc.key}>
                      <label className="nf-muted-text mb-1 block text-[11px]">{sc.label}</label>
                      <input
                        value={draft.modeShortcuts[sc.key] ?? ''}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            modeShortcuts: { ...draft.modeShortcuts, [sc.key]: e.target.value },
                          })
                        }
                        placeholder="Ex: Alt+1 ou Ctrl+Shift+1"
                        className="nf-input w-full rounded px-2.5 py-1.5 font-mono-tabular text-[11px]"
                      />
                    </div>
                  ))}
                  <div>
                    <label className="nf-muted-text mb-1 block text-[11px]">Ferramentas de escrita (palavra)</label>
                    <input
                      value={draft.writingToolsShortcut ?? 'Alt+m'}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          writingToolsShortcut: e.target.value,
                        })
                      }
                      placeholder="Ex: Alt+m"
                      className="nf-input w-full rounded px-2.5 py-1.5 font-mono-tabular text-[11px]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'analysis' && (
            <div className="space-y-5">
              {/* Dialogue Detection Controls */}
              <div className="nf-surface-alt nf-border space-y-2.5 rounded-lg border p-3.5">
                <div className="font-semibold">Reconhecimento de Diálogos (Travessão —)</div>
                <p className="nf-muted-text text-[11px]">
                  Parágrafos iniciados com travessão (<code>—</code>) são identificados automaticamente como falas de diálogo para preservar a naturalidade da fala.
                </p>
                <label className="flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.ignoreRepetitionsInDialogue)}
                    onChange={(e) =>
                      setDraft({ ...draft, ignoreRepetitionsInDialogue: e.target.checked })
                    }
                  />
                  Ignorar detecção de repetições dentro de diálogos
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.ignoreAdverbsInDialogue)}
                    onChange={(e) =>
                      setDraft({ ...draft, ignoreAdverbsInDialogue: e.target.checked })
                    }
                  />
                  Ignorar sinalização de advérbios dentro de diálogos
                </label>
              </div>

              {/* TOC Literary Review & Auto-Update Controls */}
              <div className="nf-surface-alt nf-border space-y-2.5 rounded-lg border p-3.5">
                <div className="font-semibold">Sumário &amp; Revisão Literária</div>
                <p className="nf-muted-text text-[11px]">
                  Por padrão, o texto exibido dentro do Sumário fica protegido da revisão literária (ortografia, gramática, repetições, advérbios e vícios), enquanto os títulos originais no corpo do texto continuam sendo revisados normalmente.
                </p>
                <label className="flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.analyzeTextInsideToc)}
                    onChange={(e) =>
                      setDraft({ ...draft, analyzeTextInsideToc: e.target.checked })
                    }
                  />
                  Revisar textos exibidos dentro do bloco de Sumário
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.autoUpdateToc)}
                    onChange={(e) =>
                      setDraft({ ...draft, autoUpdateToc: e.target.checked })
                    }
                  />
                  Atualizar sumário automaticamente quando títulos ou paginação mudarem
                </label>
              </div>

              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={draft.ignoreFunctionalWordsInRepetition}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      ignoreFunctionalWordsInRepetition: e.target.checked,
                      functionalRepetitionCustomized: true,
                    })
                  }
                />
                Ignorar palavras funcionais (artigos, preposições, pronomes e conectivos comuns) na análise de repetições
              </label>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="nf-muted-text mb-1 block">Limite na mesma frase</label>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={draft.repetitionThresholds.sentence}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        repetitionThresholds: { ...draft.repetitionThresholds, sentence: Number(e.target.value) || 2 },
                      })
                    }
                    className="nf-input w-full rounded px-2.5 py-1.5 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="nf-muted-text mb-1 block">Limite no mesmo parágrafo</label>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={draft.repetitionThresholds.paragraph}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        repetitionThresholds: { ...draft.repetitionThresholds, paragraph: Number(e.target.value) || 2 },
                      })
                    }
                    className="nf-input w-full rounded px-2.5 py-1.5 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="nf-muted-text mb-1 block">Limite na mesma página</label>
                  <input
                    type="number"
                    min={2}
                    max={15}
                    value={draft.repetitionThresholds.page}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        repetitionScopeCustomized: true,
                        repetitionThresholds: { ...draft.repetitionThresholds, page: Number(e.target.value) || 2 },
                      })
                    }
                    className="nf-input w-full rounded px-2.5 py-1.5 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="nf-muted-text mb-1 block">Janela de proximidade (palavras)</label>
                  <input
                    type="number"
                    min={15}
                    max={120}
                    value={draft.repetitionThresholds.proximityWindowWords}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        repetitionThresholds: {
                          ...draft.repetitionThresholds,
                          proximityWindowWords: Number(e.target.value) || 45,
                        },
                      })
                    }
                    className="nf-input w-full rounded px-2.5 py-1.5 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="nf-muted-text mb-1 block">Escopo do realce ao passar o mouse</label>
                  <select
                    value={draft.hoverRepetitionScope ?? 'page'}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        hoverRepetitionScope: e.target.value as NovelForgeSettings['hoverRepetitionScope'],
                      })
                    }
                    className="nf-input w-full rounded px-2 py-1.5"
                  >
                    <option value="sentence">Frase atual</option>
                    <option value="paragraph">Parágrafo atual</option>
                    <option value="page">Página atual</option>
                    <option value="chapter">Capítulo atual</option>
                    <option value="document">Documento inteiro</option>
                    <option value="project">Projeto inteiro</option>
                  </select>
                </div>
              </div>

              <div className="nf-border border-t pt-4">
                <div className="mb-2 font-semibold">Cores dos destaques (RGBA / CSS)</div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      { key: 'repModerate', label: 'Repetição moderada' },
                      { key: 'repHigh', label: 'Repetição alta' },
                      { key: 'repExcessive', label: 'Repetição excessiva' },
                      { key: 'adverb', label: 'Advérbios' },
                      { key: 'vice', label: 'Vícios de escrita' },
                    ] as const
                  ).map((item) => (
                    <div key={item.key} className="flex items-center gap-2">
                      <span
                        className="nf-border h-5 w-5 shrink-0 rounded border"
                        style={{ backgroundColor: draft.highlightColors[item.key] }}
                      />
                      <div className="flex-1">
                        <label className="nf-muted-text block text-[11px]">{item.label}</label>
                        <input
                          value={draft.highlightColors[item.key]}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              highlightColors: { ...draft.highlightColors, [item.key]: e.target.value },
                            })
                          }
                          className="nf-input w-full rounded px-2 py-1 font-mono-tabular text-[11px]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'dictionary' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <BookMarked className="nf-accent-text h-4 w-4" />
                <span className="font-semibold">
                  Nomes próprios, magias, lugares e neologismos reconhecidos no corretor
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  value={newDictWord}
                  onChange={(e) => setNewDictWord(e.target.value)}
                  placeholder="Adicionar palavra ao dicionário pessoal (ex.: Aetheris)"
                  className="nf-input flex-1 rounded px-3 py-1.5"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newDictWord.trim()) return;
                    await onAddPersonalWord(newDictWord.trim());
                    setNewDictWord('');
                  }}
                  className="nf-btn-primary rounded-lg px-4 py-1.5 font-semibold"
                >
                  Adicionar
                </button>
              </div>
              <div className="nf-border max-h-64 divide-y divide-[var(--nf-border)] overflow-y-auto rounded-lg border">
                {personalDictionary.length === 0 ? (
                  <p className="nf-muted-text p-4">Nenhuma palavra personalizada adicionada ainda.</p>
                ) : (
                  personalDictionary.map((item) => (
                    <div key={item.word} className="flex items-center justify-between px-3 py-2">
                      <span className="font-medium">{item.word}</span>
                      <button
                        type="button"
                        onClick={() => onRemovePersonalWord(item.word)}
                        className="nf-muted-text hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'storage' && (
            <div className="space-y-5">
              {/* Per-Story Storage Folder Management */}
              <div className="nf-surface-alt nf-border space-y-3 rounded-lg border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">
                      Pasta da História Atual{activeProject?.name ? `: ${activeProject.name}` : ''}
                    </div>
                    <div className="nf-muted-text mt-0.5 text-[10px]">
                      {currentStoryStorage?.isDefault !== false
                        ? 'Usando pasta padrão dentro do aplicativo.'
                        : 'Usando pasta personalizada definida pelo autor.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={storageBusy}
                    onClick={() => handleSyncProjectStorage(projectId)}
                    className="nf-border inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] hover:bg-white/5 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Sincronizar agora
                  </button>
                </div>

                {currentStoryStorage && (
                  <div className="nf-surface nf-border rounded border px-2.5 py-1.5 font-mono-tabular text-[11px] break-all">
                    {currentStoryStorage.resolvedPath}
                  </div>
                )}

                <div>
                  <label className="nf-muted-text mb-1 block text-[11px]">
                    Caminho personalizado para esta história (deixe vazio para usar a pasta padrão do app)
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={storyPathInput}
                      onChange={(e) => setStoryPathInput(e.target.value)}
                      placeholder={storageInfo?.defaultStoriesDir || 'data/stories/...'}
                      className="nf-input flex-1 rounded px-2.5 py-1.5 font-mono-tabular text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={handleChooseStoryFolder}
                      title="Selecionar pasta no computador (Desktop)"
                      className="nf-border rounded border px-2.5 hover:bg-white/5"
                    >
                      <FolderOpen className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={storageBusy}
                    onClick={() => handleSaveStoryStorage(false)}
                    className="nf-btn-primary rounded-md px-3 py-1.5 text-[11px] font-semibold disabled:opacity-50"
                  >
                    Salvar pasta da história
                  </button>
                  <button
                    type="button"
                    disabled={storageBusy}
                    onClick={() => handleSaveStoryStorage(true)}
                    className="nf-border rounded-md border px-3 py-1.5 text-[11px] hover:bg-white/5 disabled:opacity-50"
                  >
                    Usar pasta padrão do app
                  </button>
                </div>
              </div>

              {/* All Stories Storage Overview */}
              {storageInfo && storageInfo.projects.length > 0 && (
                <div>
                  <div className="mb-1.5 font-semibold">
                    Pastas de Todas as Histórias ({storageInfo.projects.length})
                  </div>
                  <div className="nf-muted-text mb-2 text-[10px]">
                    Pasta padrão do app: <span className="font-mono-tabular">{storageInfo.defaultStoriesDir}</span>
                  </div>
                  <div className="nf-border max-h-40 divide-y divide-[var(--nf-border)] overflow-y-auto rounded-lg border">
                    {storageInfo.projects.map((sp) => (
                      <div key={sp.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {sp.name}{' '}
                            <span className="nf-muted-text text-[10px] font-normal">
                              ({sp.isDefault ? 'Padrão do app' : 'Personalizada'})
                            </span>
                          </div>
                          <div className="nf-muted-text truncate font-mono-tabular text-[10px]">
                            {sp.resolvedPath}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={storageBusy}
                          onClick={() => handleSyncProjectStorage(sp.id)}
                          className="nf-border shrink-0 rounded border px-2 py-1 text-[10px] hover:bg-white/5"
                        >
                          Sincronizar
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Global Backup Settings */}
              <div className="nf-border grid gap-4 border-t pt-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium">Pasta global de backups locais</label>
                  <div className="flex gap-2">
                    <input
                      value={draft.storagePath}
                      onChange={(e) => setDraft({ ...draft, storagePath: e.target.value })}
                      className="nf-input flex-1 rounded px-2.5 py-1.5 font-mono-tabular"
                    />
                    <button
                      type="button"
                      onClick={handleChooseDesktopFolder}
                      title="Selecionar pasta no computador"
                      className="nf-border rounded border px-2.5 hover:bg-white/5"
                    >
                      <FolderOpen className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-medium">Frequência de backup automático (min)</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={draft.backupFrequencyMinutes}
                    onChange={(e) => setDraft({ ...draft, backupFrequencyMinutes: Number(e.target.value) || 10 })}
                    className="nf-input w-full rounded px-2.5 py-1.5 font-mono-tabular"
                  />
                </div>
              </div>

              <div className="nf-border flex items-center justify-between border-t pt-4">
                <div className="flex items-center gap-2 font-semibold">
                  <HardDrive className="nf-accent-text h-4 w-4" />
                  Backups locais disponíveis ({backups.length})
                </div>
                <button
                  type="button"
                  onClick={handleManualBackup}
                  className="nf-btn-primary rounded-lg px-3 py-1.5 font-semibold"
                >
                  Gerar Backup Agora
                </button>
              </div>

              <div className="nf-border max-h-48 divide-y divide-[var(--nf-border)] overflow-y-auto rounded-lg border">
                {backups.length === 0 ? (
                  <p className="nf-muted-text p-4">Nenhum backup gravado ainda.</p>
                ) : (
                  backups.map((b) => (
                    <div key={b.fileName} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <div className="font-medium">{b.projectName}</div>
                        <div className="nf-muted-text font-mono-tabular text-[10px]">
                          {b.fileName} · {Math.round(b.sizeBytes / 1024)} KB
                        </div>
                      </div>
                      <a
                        href={`/api/backups/download/${encodeURIComponent(b.fileName)}`}
                        className="nf-border inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] hover:bg-white/5"
                      >
                        <Download className="h-3 w-3" />
                        Baixar
                      </a>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="nf-border flex items-center justify-between border-t px-6 py-3.5">
          <span className="text-xs text-emerald-400">{statusMsg || ''}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="nf-muted-text rounded-lg px-3 py-1.5 text-xs hover:bg-white/5"
            >
              Fechar
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="nf-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold"
            >
              <Save className="h-3.5 w-3.5" />
              Salvar Configurações
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
