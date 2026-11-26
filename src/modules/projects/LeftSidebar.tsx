import React, { useMemo, useState } from 'react';
import {
  BookCopy,
  Bookmark,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  FileText,
  FolderKanban,
  GitMerge,
  History,
  ListTree,
  MessageSquare,
  Plus,
  Scissors,
  Search,
  ShieldCheck,
  StickyNote,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  BookmarkItem,
  Chapter,
  ChapterVersion,
  CharacterSheet,
  NamedEntity,
  NamedEntityCategory,
  Project,
  RevisionComment,
  Scene,
  TimelineEvent,
  Volume,
  WorldEntry,
  WritingNote,
} from '../../types/novelforge';
import { NamedEntitiesPanel } from '../named-entities/NamedEntitiesPanel';
import { isTocTitleHeading } from '../table-of-contents/tocBuilder';
import { InAppDialog, type InAppDialogConfig } from '../../components/InAppDialog';

export type LeftSidebarTab =
  | 'manuscript'
  | 'characters'
  | 'entities'
  | 'world'
  | 'timeline'
  | 'notes'
  | 'search'
  | 'versions';

interface LeftSidebarProps {
  project: Project;
  volumes: Volume[];
  chapters: Chapter[];
  scenes: Scene[];
  characters: CharacterSheet[];
  namedEntities: NamedEntity[];
  personalWords: string[];
  worldbuilding: WorldEntry[];
  timeline: TimelineEvent[];
  notes: WritingNote[];
  bookmarks: BookmarkItem[];
  versions: ChapterVersion[];
  revisionComments: RevisionComment[];
  activeChapterId: string;
  activeTab: LeftSidebarTab;
  headingLocations?: Array<{ level: number; text: string; pmPos: number; pageNumber: number; pageLabel?: string }>;
  onJumpToPmPos?: (pmPos: number) => void;
  fullWidth?: boolean;
  onChangeTab: (tab: LeftSidebarTab) => void;
  onBackToLibrary: () => void;
  onSelectChapter: (chapterId: string, jumpOffset?: number) => void;
  onCreateVolume: (title: string) => Promise<void>;
  onCreateChapter: (volumeId: string, title: string) => Promise<void>;
  onRenameChapter: (chapterId: string, title: string) => Promise<void>;
  onDuplicateChapter: (chapterId: string) => Promise<void>;
  onDeleteChapter: (chapterId: string) => Promise<void>;
  onSplitChapter: () => Promise<void>;
  onMergeNextChapter: (chapterId: string) => Promise<void>;
  onReorderChapters: (items: Array<{ id: string; volumeId: string; sortOrder: number }>) => Promise<void>;
  onCreateScene: (chapterId: string, title: string) => Promise<void>;
  onSaveCharacter: (char: Partial<CharacterSheet> & { id?: string; projectId: string }) => Promise<void>;
  onDeleteCharacter: (id: string) => Promise<void>;
  onCreateEntity: (input: {
    term: string;
    officialSpelling?: string;
    category: NamedEntityCategory;
    variations: string[];
    notes: string;
    caseSensitive?: boolean;
  }) => Promise<void>;
  onUpdateEntity?: (
    id: string,
    input: {
      term: string;
      officialSpelling?: string;
      category: NamedEntityCategory;
      variations: string[];
      notes: string;
      approved?: boolean;
      caseSensitive?: boolean;
    }
  ) => Promise<void>;
  onDeleteEntity: (id: string) => Promise<void>;
  onImportEntities: (
    items: Array<{ term: string; category: NamedEntityCategory; variations: string[] }>
  ) => Promise<void>;
  onJumpToTermInSearch: (term: string) => void;
  onSaveWorldEntry: (entry: Partial<WorldEntry> & { id?: string; projectId: string }) => Promise<void>;
  onDeleteWorldEntry: (id: string) => Promise<void>;
  onCreateTimelineEvent: (ev: Omit<TimelineEvent, 'id' | 'sortOrder'>) => Promise<void>;
  onDeleteTimelineEvent: (id: string) => Promise<void>;
  onCreateNote: (note: Omit<WritingNote, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  onDeleteBookmark: (id: string) => Promise<void>;
  onToggleCommentResolved: (id: string, resolved: boolean) => Promise<void>;
  onCreateVersionSnapshot: (label: string) => Promise<void>;
  onRestoreVersion: (versionId: string) => Promise<void>;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  project,
  volumes,
  chapters,
  scenes,
  characters,
  namedEntities,
  personalWords,
  worldbuilding,
  timeline,
  notes,
  bookmarks,
  versions,
  revisionComments,
  activeChapterId,
  activeTab,
  headingLocations = [],
  onJumpToPmPos,
  fullWidth = false,
  onChangeTab,
  onBackToLibrary,
  onSelectChapter,
  onCreateVolume,
  onCreateChapter,
  onRenameChapter,
  onDuplicateChapter,
  onDeleteChapter,
  onSplitChapter,
  onMergeNextChapter,
  onReorderChapters,
  onCreateScene,
  onSaveCharacter,
  onDeleteCharacter,
  onCreateEntity,
  onUpdateEntity,
  onDeleteEntity,
  onImportEntities,
  onJumpToTermInSearch,
  onSaveWorldEntry,
  onDeleteWorldEntry,
  onCreateTimelineEvent,
  onDeleteTimelineEvent,
  onCreateNote,
  onDeleteNote,
  onDeleteBookmark,
  onToggleCommentResolved,
  onCreateVersionSnapshot,
  onRestoreVersion,
}) => {
  const [dragChapterId, setDragChapterId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');

  const [editingChar, setEditingChar] = useState<Partial<CharacterSheet> | null>(null);
  const [dialogueCharFilter, setDialogueCharFilter] = useState<string>('');

  const [worldForm, setWorldForm] = useState<{ category: WorldEntry['category']; title: string; summary: string; details: string }>({
    category: 'Locais',
    title: '',
    summary: '',
    details: '',
  });

  const [tlForm, setTlForm] = useState({ eraOrDate: '', title: '', description: '' });
  const [noteForm, setNoteForm] = useState({ title: '', content: '' });

  const [globalQ, setGlobalQ] = useState('');
  const [globalResults, setGlobalResults] = useState<Array<{ chapterId: string; chapterTitle: string; excerpt: string; index: number; count: number }>>([]);
  const [compareVersionId, setCompareVersionId] = useState<string | null>(null);
  const [activeDialog, setActiveDialog] = useState<InAppDialogConfig | null>(null);

  const activeChapter = chapters.find((c) => c.id === activeChapterId);

  const dialogueLines = useMemo(() => {
    const out: Array<{ chapterId: string; chapterTitle: string; line: string; speakerHint: string }> = [];
    for (const ch of chapters) {
      for (const line of ch.contentText.split('\n')) {
        const trimmed = line.trim();
        if (/^[—\-–"«]/.test(trimmed)) {
          let speakerHint = 'Não identificado';
          for (const char of characters) {
            if (char.name && trimmed.toLowerCase().includes(char.name.toLowerCase())) {
              speakerHint = char.name;
              break;
            }
          }
          out.push({ chapterId: ch.id, chapterTitle: ch.title, line: trimmed, speakerHint });
        }
      }
    }
    return out;
  }, [chapters, characters]);

  const characterStats = useMemo(() => {
    const map = new Map<string, { mentions: number; chaptersPresent: number; dialoguesCount: number }>();
    for (const c of characters) {
      const target = (c.name || '').trim();
      if (!target) {
        map.set(c.id, { mentions: 0, chaptersPresent: 0, dialoguesCount: 0 });
        continue;
      }
      const firstToken = target.split(/\s+/)[0];
      const searchPattern = firstToken.length >= 3 ? firstToken : target;
      const escaped = searchPattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?<!\\p{L})${escaped}(?!\\p{L})`, 'giu');
      let mentions = 0;
      let chaptersPresent = 0;
      for (const ch of chapters) {
        const matches = ch.contentText.match(re);
        if (matches && matches.length > 0) {
          mentions += matches.length;
          chaptersPresent++;
        }
      }
      const dialoguesCount = dialogueLines.filter((d) => d.speakerHint === c.name).length;
      map.set(c.id, { mentions, chaptersPresent, dialoguesCount });
    }
    return map;
  }, [characters, chapters, dialogueLines]);

  const consistencyWarnings = useMemo(() => {
    const warnings: string[] = [];
    for (const ch of chapters) {
      for (const char of characters) {
        if (!char.name || char.name.length < 4) continue;
        const first = char.name.split(' ')[0];
        if (ch.contentText.includes(first) && char.appearance) {
          const eyeMatch = char.appearance.match(/olhos\s+(azuis|verdes|castanhos|pretos|vermelhos|dourados)/i);
          if (eyeMatch) {
            const declaredColor = eyeMatch[1].toLowerCase();
            const otherColors = ['azuis', 'verdes', 'castanhos', 'pretos', 'vermelhos', 'dourados'].filter((c) => c !== declaredColor);
            for (const oc of otherColors) {
              if (new RegExp(`${first}[^.]{0,40}olhos\\s+${oc}`, 'i').test(ch.contentText)) {
                warnings.push(`${ch.title}: "${first}" aparece com "olhos ${oc}", mas na ficha consta "olhos ${declaredColor}".`);
              }
            }
          }
        }
      }
    }
    return warnings;
  }, [chapters, characters]);

  const runGlobalSearch = async (q: string) => {
    setGlobalQ(q);
    if (!q.trim()) {
      setGlobalResults([]);
      return;
    }
    const res = await fetch(`/api/projects/${project.id}/search?q=${encodeURIComponent(q)}`);
    if (res.ok) {
      const data = await res.json();
      setGlobalResults(data.matches || []);
    }
  };

  const handleDropOnChapter = async (targetChapter: Chapter) => {
    if (!dragChapterId || dragChapterId === targetChapter.id) return;
    const list = [...chapters].sort((a, b) => a.sortOrder - b.sortOrder);
    const fromIdx = list.findIndex((c) => c.id === dragChapterId);
    const toIdx = list.findIndex((c) => c.id === targetChapter.id);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = list.splice(fromIdx, 1);
    moved.volumeId = targetChapter.volumeId;
    list.splice(toIdx, 0, moved);
    const payload = list.map((c, idx) => ({ id: c.id, volumeId: c.volumeId, sortOrder: idx }));
    setDragChapterId(null);
    await onReorderChapters(payload);
  };

  const navItems: Array<{ id: LeftSidebarTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'manuscript', label: 'Estrutura', icon: FolderKanban },
    { id: 'characters', label: 'Personagens', icon: Users },
    { id: 'entities', label: 'Nomes', icon: ShieldCheck },
    { id: 'world', label: 'Mundo', icon: Compass },
    { id: 'timeline', label: 'Linha', icon: Clock },
    { id: 'notes', label: 'Notas', icon: StickyNote },
    { id: 'search', label: 'Busca', icon: Search },
    { id: 'versions', label: 'Versões', icon: History },
  ];

  const comparedVersion = versions.find((v) => v.id === compareVersionId);

  return (
    <aside
      className={
        fullWidth
          ? 'nf-surface no-print flex h-full w-full flex-col'
          : 'nf-surface nf-border no-print flex w-72 shrink-0 flex-col border-r'
      }
    >
      <div className="nf-border flex items-center justify-between border-b px-3 py-2.5">
        <button
          type="button"
          onClick={onBackToLibrary}
          className="nf-muted-text flex items-center gap-1.5 text-xs font-medium hover:text-sky-300"
        >
          <BookCopy className="nf-accent-text h-3.5 w-3.5" />
          Biblioteca
        </button>
        <span className="truncate max-w-[140px] text-xs font-semibold" title={project.name}>
          {project.name}
        </span>
      </div>

      {/* Navigation Icon Bar */}
      <div className="nf-surface-alt nf-border grid grid-cols-4 gap-0.5 border-b p-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={item.label}
              onClick={() => onChangeTab(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded py-1.5 text-[9px] font-medium transition-colors ${
                active
                  ? 'bg-sky-500/20 text-sky-300 shadow-sm ring-1 ring-sky-400/35'
                  : 'nf-muted-text hover:text-sky-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3 text-xs">
        {activeTab === 'manuscript' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Livro &amp; Volumes</span>
              <button
                type="button"
                onClick={() => {
                  setActiveDialog({
                    kind: 'prompt',
                    title: 'Novo volume',
                    description: 'Informe o nome do novo volume do livro.',
                    defaultValue: `Volume ${volumes.length + 1}`,
                    placeholder: 'Ex.: Volume 2',
                    confirmLabel: 'Criar volume',
                    onSubmit: (title) => onCreateVolume(title),
                  });
                }}
                className="nf-border inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] hover:bg-sky-500/15"
              >
                <Plus className="h-3 w-3" />
                Volume
              </button>
            </div>

            {volumes.map((vol) => {
              const volChapters = chapters
                .filter((c) => c.volumeId === vol.id)
                .sort((a, b) => a.sortOrder - b.sortOrder);
              return (
                <div key={vol.id} className="space-y-1.5">
                  <div className="nf-muted-text flex items-center justify-between text-[11px] font-semibold">
                    <span className="truncate">{vol.title}</span>
                    <button
                      type="button"
                      title="Novo capítulo neste volume"
                      onClick={() => {
                        setActiveDialog({
                          kind: 'prompt',
                          title: 'Novo capítulo',
                          description: `Criar capítulo em "${vol.title}".`,
                          defaultValue: `Capítulo ${chapters.length + 1}`,
                          placeholder: 'Ex.: Capítulo 2',
                          confirmLabel: 'Criar capítulo',
                          onSubmit: (title) => onCreateChapter(vol.id, title),
                        });
                      }}
                      className="rounded p-0.5 hover:bg-sky-500/15"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    {volChapters.map((ch) => {
                      const active = ch.id === activeChapterId;
                      const chScenes = scenes.filter((s) => s.chapterId === ch.id);
                      return (
                        <div
                          key={ch.id}
                          draggable
                          onDragStart={() => setDragChapterId(ch.id)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleDropOnChapter(ch)}
                          className={`group rounded-md border px-2.5 py-2 transition-colors ${
                            active
                              ? 'border-sky-400/50 bg-sky-500/15'
                              : 'border-transparent hover:bg-sky-500/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            {renamingId === ch.id ? (
                              <input
                                autoFocus
                                value={renameVal}
                                onChange={(e) => setRenameVal(e.target.value)}
                                onBlur={() => {
                                  if (renameVal.trim()) onRenameChapter(ch.id, renameVal.trim());
                                  setRenamingId(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && renameVal.trim()) {
                                    onRenameChapter(ch.id, renameVal.trim());
                                    setRenamingId(null);
                                  }
                                }}
                                className="nf-input w-full rounded px-1.5 py-0.5 text-xs"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSelectChapter(ch.id)}
                                onDoubleClick={() => {
                                  setRenamingId(ch.id);
                                  setRenameVal(ch.title);
                                }}
                                className="flex flex-1 items-center gap-1.5 text-left min-w-0"
                              >
                                <FileText className={`h-3.5 w-3.5 shrink-0 ${active ? 'nf-accent-text' : 'nf-muted-text'}`} />
                                <span className={`truncate font-medium ${active ? '' : 'opacity-85'}`}>
                                  {ch.title}
                                </span>
                              </button>
                            )}
                            <span className="nf-muted-text font-mono-tabular text-[10px] shrink-0">
                              {ch.wordCount}
                            </span>
                          </div>

                          {active && (
                            <div className="mt-1.5 flex items-center gap-1 border-t border-sky-400/20 pt-1">
                              <button
                                type="button"
                                title="Duplicar capítulo"
                                onClick={() => onDuplicateChapter(ch.id)}
                                className="nf-muted-text rounded p-1 hover:bg-sky-500/15 hover:text-sky-300"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                title="Dividir capítulo no cursor"
                                onClick={onSplitChapter}
                                className="nf-muted-text rounded p-1 hover:bg-sky-500/15 hover:text-sky-300"
                              >
                                <Scissors className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                title="Mesclar com o próximo capítulo"
                                onClick={() => onMergeNextChapter(ch.id)}
                                className="nf-muted-text rounded p-1 hover:bg-sky-500/15 hover:text-sky-300"
                              >
                                <GitMerge className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                title="Adicionar cena"
                                onClick={() => {
                                  setActiveDialog({
                                    kind: 'prompt',
                                    title: 'Nova cena',
                                    description: `Adicionar cena em "${ch.title}".`,
                                    placeholder: 'Ex.: Encontro na ponte',
                                    confirmLabel: 'Adicionar cena',
                                    onSubmit: (st) => onCreateScene(ch.id, st),
                                  });
                                }}
                                className="nf-muted-text rounded p-1 hover:bg-sky-500/15 hover:text-sky-300"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                              {chapters.length > 1 && (
                                <button
                                  type="button"
                                  title="Excluir capítulo"
                                  onClick={() => {
                                    setActiveDialog({
                                      kind: 'confirm',
                                      title: 'Excluir capítulo?',
                                      description: `O capítulo "${ch.title}" será removido permanentemente deste manuscrito.`,
                                      confirmLabel: 'Excluir capítulo',
                                      cancelLabel: 'Cancelar',
                                      danger: true,
                                      onConfirm: () => onDeleteChapter(ch.id),
                                    });
                                  }}
                                  className="nf-muted-text ml-auto rounded p-1 hover:text-rose-400"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          )}

                          {chScenes.length > 0 && (
                            <ul className="nf-muted-text mt-1.5 space-y-0.5 pl-4 text-[11px]">
                              {chScenes.map((sc) => (
                                <li key={sc.id} className="truncate">
                                  · {sc.title}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* Live Document Outline / TOC Tree */}
            {(() => {
              const filteredHeadings = headingLocations.filter((h) => !isTocTitleHeading(h.text));
              if (filteredHeadings.length === 0) return null;
              const multiChapterInSingleFile =
                chapters.length === 1 &&
                filteredHeadings.filter((h) => /\bcap[íi]tulo\b|\bpr[óo]logo\b|\bep[íi]logo\b/i.test(h.text)).length >= 2;
              const outlineHeadingLabel =
                project.structureType === 'single_volume' || (!project.structureType && multiChapterInSingleFile)
                  ? 'Sumário do Volume'
                  : project.structureType === 'full_book'
                    ? 'Sumário do Livro'
                    : 'Sumário do Capítulo';
              return (
                <div className="nf-border border-t pt-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold">
                    <ListTree className="nf-accent-text h-3.5 w-3.5" />
                    <span>
                      {outlineHeadingLabel} ({filteredHeadings.length})
                    </span>
                  </div>
                  <div className="max-h-60 space-y-0.5 overflow-y-auto pr-1">
                    {filteredHeadings.map((h, i) => (
                      <button
                        key={`${h.pmPos}-${i}`}
                        type="button"
                        onClick={() => onJumpToPmPos?.(h.pmPos)}
                        style={{ paddingLeft: `${Math.min(5, Math.max(0, h.level - 1)) * 10 + 6}px` }}
                        className="flex w-full items-center justify-between gap-2 rounded py-1 pr-2 text-left text-[11px] hover:bg-[var(--nf-elevated)]"
                      >
                        <span className={`truncate ${h.level === 1 ? 'font-medium' : ''}`}>{h.text}</span>
                        <span className="nf-muted-text shrink-0 font-mono-tabular text-[10px]">
                          p.{h.pageLabel || h.pageNumber}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {activeTab === 'characters' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Personagens ({characters.length})</span>
              <button
                type="button"
                onClick={() =>
                  setEditingChar({
                    projectId: project.id,
                    name: '',
                    age: '',
                    appearance: '',
                    personality: '',
                    history: '',
                    abilities: '',
                    relations: '',
                    goals: '',
                    notes: '',
                  })
                }
                className="nf-btn-primary inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium"
              >
                <Plus className="h-3 w-3" />
                Ficha
              </button>
            </div>

            {consistencyWarnings.length > 0 && (
              <div className="rounded-lg border border-sky-400/40 bg-sky-500/10 p-2.5 text-[11px] text-sky-200">
                <div className="font-semibold">Alerta de consistência</div>
                {consistencyWarnings.map((w, i) => (
                  <p key={i} className="mt-1">
                    {w}
                  </p>
                ))}
              </div>
            )}

            {editingChar && (
              <div className="nf-border space-y-2 rounded-lg border p-2.5">
                <input
                  placeholder="Nome completo"
                  value={editingChar.name || ''}
                  onChange={(e) => setEditingChar({ ...editingChar, name: e.target.value })}
                  className="nf-input w-full rounded px-2 py-1"
                />
                <input
                  placeholder="Idade / Arquétipo"
                  value={editingChar.age || ''}
                  onChange={(e) => setEditingChar({ ...editingChar, age: e.target.value })}
                  className="nf-input w-full rounded px-2 py-1"
                />
                <input
                  placeholder="Aparência (ex: olhos azuis, cicatriz)"
                  value={editingChar.appearance || ''}
                  onChange={(e) => setEditingChar({ ...editingChar, appearance: e.target.value })}
                  className="nf-input w-full rounded px-2 py-1"
                />
                <textarea
                  rows={2}
                  placeholder="Personalidade, voz e manias"
                  value={editingChar.personality || ''}
                  onChange={(e) => setEditingChar({ ...editingChar, personality: e.target.value })}
                  className="nf-input w-full rounded px-2 py-1"
                />
                <textarea
                  rows={2}
                  placeholder="Objetivos e habilidades"
                  value={editingChar.goals || ''}
                  onChange={(e) => setEditingChar({ ...editingChar, goals: e.target.value })}
                  className="nf-input w-full rounded px-2 py-1"
                />
                <div className="flex justify-end gap-1.5">
                  <button type="button" onClick={() => setEditingChar(null)} className="nf-muted-text px-2 py-1">
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!editingChar.name?.trim()) return;
                      await onSaveCharacter({ ...editingChar, projectId: project.id });
                      setEditingChar(null);
                    }}
                    className="nf-btn-primary rounded px-2.5 py-1 font-medium"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {characters.map((c) => {
                const st = characterStats.get(c.id) ?? { mentions: 0, chaptersPresent: 0, dialoguesCount: 0 };
                return (
                  <div key={c.id} className="nf-border rounded-lg border p-2.5">
                    <div className="flex items-center justify-between">
                      <button type="button" onClick={() => setEditingChar(c)} className="font-semibold text-left hover:underline">
                        {c.name}
                      </button>
                      <button type="button" onClick={() => onDeleteCharacter(c.id)} className="nf-muted-text hover:text-rose-400">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="nf-muted-text mt-0.5 text-[11px]">
                      {[c.age, c.appearance].filter(Boolean).join(' · ') || 'Sem detalhes físicos'}
                    </div>
                    {c.personality && <p className="nf-muted-text mt-1 text-[11px]">{c.personality}</p>}
                    <div className="nf-border nf-muted-text mt-2 flex items-center gap-3 border-t pt-1.5 font-mono-tabular text-[10px]">
                      <span>{st.mentions} menções</span>
                      <span>{st.chaptersPresent} cap.</span>
                      <span>{st.dialoguesCount} falas</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="nf-border border-t pt-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold">Gerenciador de Diálogos ({dialogueLines.length})</span>
              </div>
              <input
                placeholder="Filtrar falas por personagem ou texto..."
                value={dialogueCharFilter}
                onChange={(e) => setDialogueCharFilter(e.target.value)}
                className="nf-input mb-2 w-full rounded px-2 py-1 text-[11px]"
              />
              <div className="max-h-48 space-y-1.5 overflow-y-auto">
                {dialogueLines
                  .filter(
                    (d) =>
                      !dialogueCharFilter.trim() ||
                      d.line.toLowerCase().includes(dialogueCharFilter.toLowerCase()) ||
                      d.speakerHint.toLowerCase().includes(dialogueCharFilter.toLowerCase())
                  )
                  .slice(0, 40)
                  .map((d, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSelectChapter(d.chapterId)}
                      className="nf-border block w-full rounded border p-1.5 text-left hover:bg-sky-500/10"
                    >
                      <div className="nf-accent-text text-[10px] font-medium">
                        {d.speakerHint} · {d.chapterTitle}
                      </div>
                      <div className="line-clamp-2 text-[11px] opacity-85">{d.line}</div>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'entities' && (
          <NamedEntitiesPanel
            projectId={project.id}
            entities={namedEntities}
            chapterText={activeChapter?.contentText || ''}
            personalWords={personalWords}
            onCreateEntity={onCreateEntity}
            onUpdateEntity={onUpdateEntity}
            onDeleteEntity={onDeleteEntity}
            onImportEntities={onImportEntities}
            onJumpToTerm={onJumpToTermInSearch}
          />
        )}

        {activeTab === 'world' && (
          <div className="space-y-3">
            <span className="font-semibold">Enciclopédia do Mundo ({worldbuilding.length})</span>
            <div className="nf-border space-y-2 rounded-lg border p-2.5">
              <select
                value={worldForm.category}
                onChange={(e) => setWorldForm({ ...worldForm, category: e.target.value as WorldEntry['category'] })}
                className="nf-input w-full rounded px-2 py-1"
              >
                {(['Locais', 'Magia / Tecnologia', 'Cultura', 'Política', 'Facções', 'Itens'] as const).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                placeholder="Título do verbete"
                value={worldForm.title}
                onChange={(e) => setWorldForm({ ...worldForm, title: e.target.value })}
                className="nf-input w-full rounded px-2 py-1"
              />
              <textarea
                rows={2}
                placeholder="Regras, geografia ou detalhes canônicos"
                value={worldForm.details}
                onChange={(e) => setWorldForm({ ...worldForm, details: e.target.value })}
                className="nf-input w-full rounded px-2 py-1"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!worldForm.title.trim()) return;
                  await onSaveWorldEntry({ projectId: project.id, ...worldForm });
                  setWorldForm({ ...worldForm, title: '', details: '' });
                }}
                className="nf-btn-primary w-full rounded py-1 font-medium"
              >
                Adicionar ao Universo
              </button>
            </div>
            {worldbuilding.map((w) => (
              <div key={w.id} className="nf-border rounded-lg border p-2.5">
                <div className="flex items-center justify-between">
                  <span className="nf-accent-text text-[10px] font-medium">{w.category}</span>
                  <button type="button" onClick={() => onDeleteWorldEntry(w.id)} className="nf-muted-text hover:text-rose-400">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <div className="font-semibold">{w.title}</div>
                {w.details && <p className="nf-muted-text mt-1 text-[11px]">{w.details}</p>}
              </div>
            ))}
          </div>
        )}

        {activeTab === 'timeline' && (
          <div className="space-y-3">
            <span className="font-semibold">Linha do Tempo ({timeline.length})</span>
            <div className="nf-border space-y-2 rounded-lg border p-2.5">
              <input
                placeholder="Data / Era / Dia"
                value={tlForm.eraOrDate}
                onChange={(e) => setTlForm({ ...tlForm, eraOrDate: e.target.value })}
                className="nf-input w-full rounded px-2 py-1"
              />
              <input
                placeholder="Marco narrativo"
                value={tlForm.title}
                onChange={(e) => setTlForm({ ...tlForm, title: e.target.value })}
                className="nf-input w-full rounded px-2 py-1"
              />
              <textarea
                rows={2}
                placeholder="Descrição do evento"
                value={tlForm.description}
                onChange={(e) => setTlForm({ ...tlForm, description: e.target.value })}
                className="nf-input w-full rounded px-2 py-1"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!tlForm.title.trim()) return;
                  await onCreateTimelineEvent({
                    projectId: project.id,
                    ...tlForm,
                    linkedChapterId: activeChapterId,
                  });
                  setTlForm({ eraOrDate: '', title: '', description: '' });
                }}
                className="nf-btn-primary w-full rounded py-1 font-medium"
              >
                Registrar Evento
              </button>
            </div>
            {timeline.map((ev) => (
              <div key={ev.id} className="nf-border rounded-lg border p-2.5">
                <div className="nf-accent-text flex items-center justify-between text-[10px]">
                  <span>{ev.eraOrDate || 'Marco'}</span>
                  <button type="button" onClick={() => onDeleteTimelineEvent(ev.id)} className="nf-muted-text hover:text-rose-400">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <div className="font-semibold">{ev.title}</div>
                {ev.description && <p className="nf-muted-text mt-1 text-[11px]">{ev.description}</p>}
              </div>
            ))}
          </div>
        )}

        {activeTab === 'notes' && (
          <div className="space-y-4">
            <div>
              <div className="mb-2 font-semibold">Anotações Privadas (não exportadas)</div>
              <div className="nf-border space-y-2 rounded-lg border p-2.5">
                <input
                  placeholder="Título da nota"
                  value={noteForm.title}
                  onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
                  className="nf-input w-full rounded px-2 py-1"
                />
                <textarea
                  rows={2}
                  placeholder="Lembrete de trama, revisão ou pesquisa..."
                  value={noteForm.content}
                  onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
                  className="nf-input w-full rounded px-2 py-1"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!noteForm.title.trim()) return;
                    await onCreateNote({
                      projectId: project.id,
                      targetType: 'chapter',
                      targetId: activeChapterId,
                      title: noteForm.title,
                      content: noteForm.content,
                      color: 'sky',
                    });
                    setNoteForm({ title: '', content: '' });
                  }}
                  className="nf-btn-primary w-full rounded py-1 font-medium"
                >
                  Salvar Nota
                </button>
              </div>
              <div className="mt-2 space-y-2">
                {notes.map((n) => (
                  <div key={n.id} className="nf-border rounded-lg border p-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{n.title}</span>
                      <button type="button" onClick={() => onDeleteNote(n.id)} className="nf-muted-text hover:text-rose-400">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <p className="nf-muted-text mt-1 text-[11px]">{n.content}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="nf-border border-t pt-3">
              <div className="mb-2 flex items-center gap-1 font-semibold">
                <Bookmark className="nf-accent-text h-3.5 w-3.5" />
                Marcadores ({bookmarks.length})
              </div>
              {bookmarks.map((bm) => (
                <div key={bm.id} className="nf-border mb-1.5 flex items-start justify-between rounded border p-2">
                  <button
                    type="button"
                    onClick={() => onSelectChapter(bm.chapterId, bm.positionOffset)}
                    className="text-left"
                  >
                    <div className="font-medium hover:underline">{bm.label}</div>
                    <div className="nf-muted-text line-clamp-1 text-[10px]">{bm.excerpt}</div>
                  </button>
                  <button type="button" onClick={() => onDeleteBookmark(bm.id)} className="nf-muted-text hover:text-rose-400">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>

            <div className="nf-border border-t pt-3">
              <div className="mb-2 flex items-center gap-1 font-semibold">
                <MessageSquare className="nf-muted-text h-3.5 w-3.5" />
                Comentários de Revisão ({revisionComments.length})
              </div>
              {revisionComments.map((rc) => (
                <div key={rc.id} className="nf-border mb-1.5 rounded border p-2">
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-medium ${rc.resolved ? 'text-emerald-400' : 'nf-accent-text'}`}>
                      {rc.resolved ? 'Resolvido' : 'Pendente'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleCommentResolved(rc.id, !rc.resolved)}
                      className="nf-muted-text hover:text-emerald-400"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1 text-[11px]">{rc.comment}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'search' && (
          <div className="space-y-3">
            <div className="font-semibold">Busca Global no Manuscrito</div>
            <input
              type="search"
              value={globalQ}
              onChange={(e) => runGlobalSearch(e.target.value)}
              placeholder="Buscar termo em todos os volumes..."
              className="nf-input w-full rounded px-2.5 py-1.5 text-xs"
            />
            <div className="space-y-2">
              {globalResults.map((m) => (
                <button
                  key={`${m.chapterId}-${m.index}`}
                  type="button"
                  onClick={() => onSelectChapter(m.chapterId, m.index)}
                  className="nf-border block w-full rounded-lg border p-2 text-left hover:border-sky-400/60"
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span>{m.chapterTitle}</span>
                    <span className="nf-accent-text font-mono-tabular">{m.count}x</span>
                  </div>
                  <p className="nf-muted-text mt-1 text-[11px]">{m.excerpt}</p>
                </button>
              ))}
              {globalQ && globalResults.length === 0 && (
                <p className="nf-muted-text">Nenhuma ocorrência encontrada em outros capítulos.</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'versions' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Histórico de Versões</span>
              <button
                type="button"
                onClick={() => {
                  setActiveDialog({
                    kind: 'prompt',
                    title: 'Salvar ponto de restauração',
                    description: 'Dê um nome para identificar esta versão no histórico do capítulo.',
                    defaultValue: `Revisão ${new Date().toLocaleTimeString('pt-BR')}`,
                    placeholder: 'Ex.: Revisão final do ato 1',
                    confirmLabel: 'Salvar versão',
                    onSubmit: (lbl) => onCreateVersionSnapshot(lbl),
                  });
                }}
                className="nf-btn-primary rounded px-2 py-1 text-[11px] font-medium"
              >
                Salvar Versão
              </button>
            </div>
            {versions
              .filter((v) => v.chapterId === activeChapterId)
              .map((v) => (
                <div key={v.id} className="nf-border rounded-lg border p-2.5">
                  <div className="font-semibold">{v.label}</div>
                  <div className="nf-muted-text mt-0.5 flex justify-between font-mono-tabular text-[10px]">
                    <span>{new Date(v.createdAt).toLocaleString('pt-BR')}</span>
                    <span>{v.wordCount} pal.</span>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCompareVersionId(compareVersionId === v.id ? null : v.id)}
                      className="nf-border rounded border px-2 py-0.5 text-[11px] hover:bg-sky-500/15"
                    >
                      {compareVersionId === v.id ? 'Fechar diff' : 'Comparar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDialog({
                          kind: 'confirm',
                          title: 'Restaurar versão salva?',
                          description: `O conteúdo atual do capítulo será substituído pela versão "${v.label}".`,
                          confirmLabel: 'Restaurar versão',
                          cancelLabel: 'Cancelar',
                          onConfirm: () => onRestoreVersion(v.id),
                        });
                      }}
                      className="nf-btn-primary rounded px-2 py-0.5 text-[11px]"
                    >
                      Restaurar
                    </button>
                  </div>
                </div>
              ))}

            {comparedVersion && activeChapter && (
              <div className="rounded-lg border border-sky-400/40 bg-sky-500/10 p-2.5 text-[11px]">
                <div className="font-semibold">Diferença de volume</div>
                <div className="mt-1 font-mono-tabular">
                  Versão salva: {comparedVersion.wordCount} pal. · Atual: {activeChapter.wordCount} pal. (
                  {activeChapter.wordCount - comparedVersion.wordCount >= 0 ? '+' : ''}
                  {activeChapter.wordCount - comparedVersion.wordCount})
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      <InAppDialog dialog={activeDialog} onClose={() => setActiveDialog(null)} />
    </aside>
  );
};
