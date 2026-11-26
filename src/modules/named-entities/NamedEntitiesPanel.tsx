import React, { useMemo, useState } from 'react';
import { Check, Download, Pencil, Plus, Search, ShieldCheck, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { NamedEntity, NamedEntityCategory } from '../../types/novelforge';
import {
  detectCandidateNamedEntities,
  NAMED_ENTITY_CATEGORIES,
  parseEntityImportList,
} from './namedEntities';

interface NamedEntitiesPanelProps {
  projectId: string;
  entities: NamedEntity[];
  chapterText: string;
  personalWords: string[];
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
      caseSensitive?: boolean;
    }
  ) => Promise<void>;
  onDeleteEntity: (id: string) => Promise<void>;
  onImportEntities: (
    items: Array<{ term: string; officialSpelling?: string; category: NamedEntityCategory; variations: string[] }>
  ) => Promise<void>;
  onJumpToTerm?: (term: string) => void;
}

export const NamedEntitiesPanel: React.FC<NamedEntitiesPanelProps> = ({
  entities,
  chapterText,
  personalWords,
  onCreateEntity,
  onUpdateEntity,
  onDeleteEntity,
  onImportEntities,
  onJumpToTerm,
}) => {
  const [term, setTerm] = useState('');
  const [officialSpelling, setOfficialSpelling] = useState('');
  const [category, setCategory] = useState<NamedEntityCategory>('Personagem');
  const [variationsInput, setVariationsInput] = useState('');
  const [notes, setNotes] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [filterCat, setFilterCat] = useState<'Todas' | NamedEntityCategory>('Todas');
  const [query, setQuery] = useState('');
  const [showCandidates, setShowCandidates] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTerm, setEditTerm] = useState('');
  const [editOfficial, setEditOfficial] = useState('');
  const [editCategory, setEditCategory] = useState<NamedEntityCategory>('Personagem');
  const [editVariations, setEditVariations] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editCaseSensitive, setEditCaseSensitive] = useState(false);

  const candidates = useMemo(() => {
    if (!showCandidates) return [];
    return detectCandidateNamedEntities(chapterText, entities, personalWords);
  }, [showCandidates, chapterText, entities, personalWords]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entities.filter((e) => {
      if (filterCat !== 'Todas' && e.category !== filterCat) return false;
      if (q) {
        return (
          e.term.toLowerCase().includes(q) ||
          (e.officialSpelling || '').toLowerCase().includes(q) ||
          e.variations.some((v) => v.toLowerCase().includes(q)) ||
          e.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [entities, filterCat, query]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!term.trim()) return;
    const variations = variationsInput
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    await onCreateEntity({
      term: term.trim(),
      officialSpelling: officialSpelling.trim() || term.trim(),
      category,
      variations,
      notes: notes.trim(),
      caseSensitive,
    });
    setTerm('');
    setOfficialSpelling('');
    setVariationsInput('');
    setNotes('');
    setCaseSensitive(false);
  };

  const startEdit = (ent: NamedEntity) => {
    setEditingId(ent.id);
    setEditTerm(ent.term);
    setEditOfficial(ent.officialSpelling || ent.term);
    setEditCategory(ent.category);
    setEditVariations(ent.variations.join(', '));
    setEditNotes(ent.notes || '');
    setEditCaseSensitive(Boolean(ent.caseSensitive));
  };

  const handleSaveEdit = async (id: string) => {
    if (!editTerm.trim() || !onUpdateEntity) {
      setEditingId(null);
      return;
    }
    await onUpdateEntity(id, {
      term: editTerm.trim(),
      officialSpelling: editOfficial.trim() || editTerm.trim(),
      category: editCategory,
      variations: editVariations
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
      notes: editNotes.trim(),
      caseSensitive: editCaseSensitive,
    });
    setEditingId(null);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const raw = await file.text();
    const parsed = parseEntityImportList(raw);
    if (parsed.length > 0) {
      await onImportEntities(parsed);
    }
    e.target.value = '';
  };

  const handleExportList = () => {
    const payload = JSON.stringify(
      entities.map((e) => ({
        term: e.term,
        officialSpelling: e.officialSpelling || e.term,
        category: e.category,
        variations: e.variations,
        notes: e.notes,
      })),
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nomes-proprios-novelforge.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 font-semibold">
          <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
          Nomes Próprios ({entities.length})
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowCandidates((v) => !v)}
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium ${
              showCandidates
                ? 'border-sky-400/50 bg-sky-500/20 text-sky-300'
                : 'nf-border nf-muted-text hover:bg-sky-500/10'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            Detectar
          </button>
          <label
            title="Importar lista (.txt ou .json)"
            className="nf-border nf-muted-text inline-flex cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] hover:bg-sky-500/10"
          >
            <Upload className="h-3 w-3" />
            Importar
            <input type="file" accept=".txt,.json,.csv" className="hidden" onChange={handleImportFile} />
          </label>
          {entities.length > 0 && (
            <button
              type="button"
              title="Exportar lista JSON"
              onClick={handleExportList}
              className="nf-border nf-muted-text inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] hover:bg-sky-500/10"
            >
              <Download className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Auto-detected candidate proper names */}
      {showCandidates && (
        <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-2">
          <div className="mb-1.5 text-[11px] font-semibold text-sky-300">
            Possíveis nomes próprios no capítulo ({candidates.length})
          </div>
          {candidates.length === 0 ? (
            <p className="text-[11px] nf-muted-text">
              Nenhum novo termo candidato identificado neste capítulo.
            </p>
          ) : (
            <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
              {candidates.map((cand) => (
                <div
                  key={cand.term}
                  className="nf-surface-alt nf-border flex items-center justify-between gap-2 rounded border px-2 py-1"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{cand.term}</div>
                    <div className="text-[10px] nf-muted-text">
                      {cand.suggestedCategory} · {cand.occurrences}x no texto
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onCreateEntity({
                        term: cand.term,
                        officialSpelling: cand.term,
                        category: cand.suggestedCategory,
                        variations: [],
                        notes: '',
                      })
                    }
                    className="nf-btn-primary inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium"
                  >
                    <Check className="h-3 w-3" />
                    Aprovar
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Manual form */}
      <form
        onSubmit={handleAdd}
        className="nf-surface-alt nf-border space-y-1.5 rounded-lg border p-2.5"
      >
        <input
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Nome simples ou composto (ex.: Reino de Eldoria)"
          className="nf-input w-full rounded px-2 py-1 text-xs"
        />
        <input
          value={officialSpelling}
          onChange={(e) => setOfficialSpelling(e.target.value)}
          placeholder="Grafia oficial canônica (opcional)"
          className="nf-input w-full rounded px-2 py-1 text-[11px]"
        />
        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as NamedEntityCategory)}
            className="nf-input rounded px-1.5 py-1 text-[11px]"
          >
            {NAMED_ENTITY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            value={variationsInput}
            onChange={(e) => setVariationsInput(e.target.value)}
            placeholder="Variações (vírgula)"
            className="nf-input rounded px-2 py-1 text-[11px]"
          />
        </div>
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] nf-muted-text">
          <input
            type="checkbox"
            checked={caseSensitive}
            onChange={(e) => setCaseSensitive(e.target.checked)}
          />
          Exigir maiúsculas/minúsculas exatas
        </label>
        <button
          type="submit"
          className="nf-btn-primary inline-flex w-full items-center justify-center gap-1 rounded py-1 text-[11px] font-semibold"
        >
          <Plus className="h-3.5 w-3.5" />
          Cadastrar Nome Próprio
        </button>
      </form>

      {/* Filter */}
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2 top-1.5 h-3.5 w-3.5 nf-muted-text" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar nomes..."
            className="nf-input w-full rounded py-1 pl-7 pr-2 text-[11px]"
          />
        </div>
        <select
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value as 'Todas' | NamedEntityCategory)}
          className="nf-input max-w-[115px] rounded px-1.5 py-1 text-[11px]"
        >
          <option value="Todas">Todas (18)</option>
          {NAMED_ENTITY_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Entity list */}
      <div className="max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
        {filtered.length === 0 ? (
          <p className="py-3 text-center text-[11px] nf-muted-text">
            Nenhum nome próprio cadastrado nesta seleção.
          </p>
        ) : (
          filtered.map((ent) =>
            editingId === ent.id ? (
              <div key={ent.id} className="nf-elevated nf-border space-y-1.5 rounded-md border p-2">
                <input
                  value={editTerm}
                  onChange={(e) => setEditTerm(e.target.value)}
                  className="nf-input w-full rounded px-2 py-1 text-[11px]"
                  placeholder="Termo"
                />
                <input
                  value={editOfficial}
                  onChange={(e) => setEditOfficial(e.target.value)}
                  className="nf-input w-full rounded px-2 py-1 text-[11px]"
                  placeholder="Grafia oficial"
                />
                <div className="grid grid-cols-2 gap-1">
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as NamedEntityCategory)}
                    className="nf-input rounded px-1.5 py-1 text-[10px]"
                  >
                    {NAMED_ENTITY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    value={editVariations}
                    onChange={(e) => setEditVariations(e.target.value)}
                    placeholder="Variações"
                    className="nf-input rounded px-1.5 py-1 text-[10px]"
                  />
                </div>
                <input
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Notas"
                  className="nf-input w-full rounded px-2 py-1 text-[10px]"
                />
                <label className="flex cursor-pointer items-center gap-1.5 text-[10px] nf-muted-text">
                  <input
                    type="checkbox"
                    checked={editCaseSensitive}
                    onChange={(e) => setEditCaseSensitive(e.target.checked)}
                  />
                  Exigir maiúsculas/minúsculas exatas
                </label>
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="nf-border rounded border px-2 py-0.5 text-[10px] hover:bg-sky-500/10"
                  >
                    <X className="inline h-3 w-3" /> Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveEdit(ent.id)}
                    className="nf-btn-primary rounded px-2 py-0.5 text-[10px] font-semibold"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            ) : (
              <div
                key={ent.id}
                className="nf-surface-alt nf-border group flex items-start justify-between gap-2 rounded-md border p-2"
              >
                <button
                  type="button"
                  onClick={() => onJumpToTerm?.(ent.term)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate font-medium">
                    {ent.term}
                    {ent.officialSpelling && ent.officialSpelling !== ent.term && (
                      <span className="ml-1.5 text-[10px] text-sky-400">→ {ent.officialSpelling}</span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] nf-muted-text">
                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-300">
                      {ent.category}
                    </span>
                    {ent.variations.length > 0 && (
                      <span className="truncate">Var.: {ent.variations.join(', ')}</span>
                    )}
                  </div>
                </button>
                <div className="flex items-center gap-1">
                  {onUpdateEntity && (
                    <button
                      type="button"
                      title="Editar nome próprio"
                      onClick={() => startEdit(ent)}
                      className="nf-muted-text opacity-70 hover:text-sky-400 group-hover:opacity-100"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    title="Remover nome próprio"
                    onClick={() => onDeleteEntity(ent.id)}
                    className="nf-muted-text opacity-70 hover:text-red-400 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )
          )
        )}
      </div>
    </div>
  );
};
