import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  FileText,
  Globe,
  Monitor,
  Search,
  Sparkles,
  Star,
  Type,
  Upload,
  X,
} from 'lucide-react';
import type { UploadedFontAsset } from '../../types/novelforge';
import {
  BUNDLED_EDITORIAL_FONTS,
  GOOGLE_DOCS_FONTS,
  SYSTEM_OFFICE_FONTS,
  ensureGoogleFontLoaded,
  isFontAvailableInBrowser,
  isKnownGoogleFont,
  normalizeFontName,
  type FontCatalogEntry,
} from './fontCatalog';

const DEFAULT_PREVIEW_PHRASE = 'A magia não desapareceu; apenas encontrou outro caminho.';

interface FontPickerModalProps {
  currentFont: string;
  selectedSampleText?: string;
  documentFonts?: string[];
  recentFonts: string[];
  favoriteFonts: string[];
  uploadedFonts: UploadedFontAsset[];
  customFonts: string[];
  onSelectFont: (fontFamily: string) => void;
  onSubstituteFont?: (missingFont: string, replacementFont: string) => void;
  onToggleFavorite: (fontFamily: string) => void;
  onUploadFont: (asset: UploadedFontAsset) => Promise<void>;
  onClose: () => void;
}

type FilterTab = 'all' | 'google' | 'recent' | 'favorites' | 'document' | 'system' | 'bundled' | 'uploaded';
type StyleFilter = 'all' | 'serif' | 'sans' | 'display' | 'mono';

export const FontPickerModal: React.FC<FontPickerModalProps> = ({
  currentFont,
  selectedSampleText,
  documentFonts = [],
  recentFonts,
  favoriteFonts,
  uploadedFonts,
  customFonts,
  onSelectFont,
  onSubstituteFont,
  onToggleFavorite,
  onUploadFont,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [styleFilter, setStyleFilter] = useState<StyleFilter>('all');
  const [hoveredFont, setHoveredFont] = useState<string>(normalizeFontName(currentFont) || 'Source Serif 4');
  const [previewSizePx, setPreviewSizePx] = useState(20);
  const [substitutingFont, setSubstitutingFont] = useState<string | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [loadingCustomGoogle, setLoadingCustomGoogle] = useState(false);
  const [fontTick, setFontTick] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const normalizedCurrent = normalizeFontName(currentFont);
  const favSet = useMemo(() => new Set(favoriteFonts.map((f) => f.toLowerCase())), [favoriteFonts]);
  const recentSet = useMemo(() => new Set(recentFonts.map((f) => f.toLowerCase())), [recentFonts]);

  useEffect(() => {
    if (hoveredFont && isKnownGoogleFont(hoveredFont)) {
      ensureGoogleFontLoaded(hoveredFont)
        .then((ok) => {
          if (ok) setFontTick((t) => t + 1);
        })
        .catch(() => {});
    }
  }, [hoveredFont]);

  const catalog = useMemo(() => {
    void fontTick;
    const map = new Map<string, FontCatalogEntry>();

    for (const f of BUNDLED_EDITORIAL_FONTS) {
      map.set(f.family.toLowerCase(), { ...f, available: true });
    }
    for (const f of GOOGLE_DOCS_FONTS) {
      if (!map.has(f.family.toLowerCase())) {
        map.set(f.family.toLowerCase(), { ...f, available: true });
      }
    }
    for (const f of SYSTEM_OFFICE_FONTS) {
      if (!map.has(f.family.toLowerCase())) {
        map.set(f.family.toLowerCase(), {
          ...f,
          available: isFontAvailableInBrowser(f.family, uploadedFonts),
        });
      }
    }
    for (const u of uploadedFonts) {
      map.set(u.family.toLowerCase(), {
        family: u.family,
        category: 'uploaded',
        classification: 'serif',
        description: `Fonte importada (${u.format.toUpperCase()})`,
        available: true,
        url: u.url,
      });
    }
    for (const cf of customFonts) {
      const clean = normalizeFontName(cf);
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), {
          family: clean,
          category: 'google',
          classification: 'sans',
          description: 'Fonte personalizada',
          available: isFontAvailableInBrowser(clean, uploadedFonts),
        });
      }
    }
    for (const df of documentFonts) {
      const clean = normalizeFontName(df);
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), {
          family: clean,
          category: 'document',
          classification: 'serif',
          description: 'Presente no documento importado',
          available: isFontAvailableInBrowser(clean, uploadedFonts),
        });
      }
    }
    return Array.from(map.values());
  }, [uploadedFonts, customFonts, documentFonts, fontTick]);

  const docFontEntries = useMemo(() => {
    const seen = new Set<string>();
    const list: FontCatalogEntry[] = [];
    for (const raw of documentFonts) {
      const clean = normalizeFontName(raw);
      if (!clean || seen.has(clean.toLowerCase())) continue;
      seen.add(clean.toLowerCase());
      const existing = catalog.find((c) => c.family.toLowerCase() === clean.toLowerCase());
      list.push(
        existing ?? {
          family: clean,
          category: 'document',
          classification: 'serif',
          available: isFontAvailableInBrowser(clean, uploadedFonts),
        }
      );
    }
    return list;
  }, [documentFonts, catalog, uploadedFonts]);

  const missingDocFonts = useMemo(
    () => docFontEntries.filter((f) => !f.available),
    [docFontEntries]
  );

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = catalog;

    if (activeTab === 'recent') {
      list = recentFonts
        .map((r) => catalog.find((c) => c.family.toLowerCase() === r.toLowerCase()))
        .filter((x): x is FontCatalogEntry => Boolean(x));
    } else if (activeTab === 'favorites') {
      list = catalog.filter((c) => favSet.has(c.family.toLowerCase()));
    } else if (activeTab === 'document') {
      list = docFontEntries;
    } else if (activeTab === 'google') {
      list = catalog.filter((c) => c.category === 'google' || c.category === 'bundled');
    } else if (activeTab === 'system') {
      list = catalog.filter((c) => c.category === 'system');
    } else if (activeTab === 'bundled') {
      list = catalog.filter((c) => c.category === 'bundled');
    } else if (activeTab === 'uploaded') {
      list = catalog.filter((c) => c.category === 'uploaded');
    }

    if (styleFilter !== 'all') {
      list = list.filter((f) => f.classification === styleFilter);
    }

    if (q) {
      list = list.filter(
        (f) =>
          f.family.toLowerCase().includes(q) ||
          (f.description || '').toLowerCase().includes(q) ||
          f.classification.includes(q)
      );
    }

    return [...list].sort((a, b) => {
      const aFav = favSet.has(a.family.toLowerCase()) ? 1 : 0;
      const bFav = favSet.has(b.family.toLowerCase()) ? 1 : 0;
      if (activeTab === 'all' && aFav !== bFav) return bFav - aFav;
      return a.family.localeCompare(b.family);
    });
  }, [catalog, activeTab, styleFilter, query, recentFonts, favSet, docFontEntries]);

  // Preload first visible batch of Google Fonts so the list renders in each font's real style
  useEffect(() => {
    const batch = filteredEntries.slice(0, 24).filter((e) => e.category === 'google');
    if (batch.length === 0) return;
    let cancelled = false;
    Promise.all(batch.map((e) => ensureGoogleFontLoaded(e.family)))
      .then(() => {
        if (!cancelled) setFontTick((t) => t + 1);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [filteredEntries]);

  const handleLoadAnyGoogleFont = async () => {
    const clean = normalizeFontName(query);
    if (!clean) return;
    setLoadingCustomGoogle(true);
    setUploadError(null);
    try {
      const ok = await ensureGoogleFontLoaded(clean);
      if (!ok) {
        setUploadError(`A fonte "${clean}" não foi encontrada no Google Fonts. Você pode enviar um arquivo .ttf/.otf/.woff2.`);
        return;
      }
      setHoveredFont(clean);
      handleChooseFont(clean);
    } finally {
      setLoadingCustomGoogle(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Falha ao ler arquivo de fonte.'));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/fonts/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Formato de fonte não suportado.');
      }
      const asset: UploadedFontAsset = {
        id: data.id || `font-${Date.now()}`,
        family: data.family,
        fileName: data.fileName,
        url: data.url,
        format: data.format,
        uploadedAt: new Date().toISOString(),
      };
      await onUploadFont(asset);
      setHoveredFont(asset.family);
      setActiveTab('uploaded');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erro ao enviar fonte.');
    } finally {
      setUploadBusy(false);
      e.target.value = '';
    }
  };

  const handleChooseFont = (family: string) => {
    if (isKnownGoogleFont(family)) {
      ensureGoogleFontLoaded(family).catch(() => {});
    }
    if (substitutingFont && onSubstituteFont) {
      onSubstituteFont(substitutingFont, family);
      setSubstitutingFont(null);
      onClose();
      return;
    }
    onSelectFont(family);
    onClose();
  };

  const previewText = selectedSampleText?.trim()
    ? selectedSampleText.trim().slice(0, 140)
    : DEFAULT_PREVIEW_PHRASE;

  const tabs: Array<{ id: FilterTab; label: string; count?: number; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'all', label: 'Todas', count: catalog.length, icon: Type },
    { id: 'google', label: 'Google Docs', count: GOOGLE_DOCS_FONTS.length + BUNDLED_EDITORIAL_FONTS.length, icon: Globe },
    { id: 'document', label: 'No documento', count: docFontEntries.length, icon: FileText },
    { id: 'recent', label: 'Recentes', count: recentFonts.length, icon: Clock },
    { id: 'favorites', label: 'Favoritas', count: favoriteFonts.length, icon: Star },
    { id: 'system', label: 'Word / Sistema', count: SYSTEM_OFFICE_FONTS.length, icon: Monitor },
    { id: 'bundled', label: 'Incluídas', count: BUNDLED_EDITORIAL_FONTS.length, icon: Sparkles },
    { id: 'uploaded', label: 'Importadas', count: uploadedFonts.length, icon: Upload },
  ];

  const styleFilters: Array<{ id: StyleFilter; label: string }> = [
    { id: 'all', label: 'Todos estilos' },
    { id: 'serif', label: 'Serifa' },
    { id: 'sans', label: 'Sem serifa' },
    { id: 'display', label: 'Display / Manuscrita' },
    { id: 'mono', label: 'Monoespaçada' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="nf-modal-glass flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl">
        {/* Header */}
        <div className="nf-border flex items-center justify-between border-b px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Type className="nf-accent-text h-4 w-4" />
            <div>
              <h2 className="text-sm font-semibold">
                {substitutingFont
                  ? `Escolher substituta explícita para "${substitutingFont}"`
                  : 'Explorar Fontes (Google Docs, Word & Sistema)'}
              </h2>
              <p className="nf-muted-text text-[11px]">
                Fonte ativa: <span className="font-medium text-[var(--nf-text)]">{normalizedCurrent || 'Padrão'}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={uploadBusy}
              onClick={() => fileInputRef.current?.click()}
              className="nf-border nf-elevated inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium hover:border-[var(--nf-accent)]"
            >
              <Upload className="h-3.5 w-3.5 nf-accent-text" />
              {uploadBusy ? 'Importando...' : 'Adicionar fonte (.ttf/.otf/.woff2)'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".ttf,.otf,.woff,.woff2"
              className="hidden"
              onChange={handleUploadFile}
            />
            <button
              type="button"
              onClick={onClose}
              className="nf-muted-text rounded p-1 hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Missing Document Fonts Warning */}
        {missingDocFonts.length > 0 && !substitutingFont && (
          <div className="nf-border flex flex-wrap items-center justify-between gap-2 border-b bg-[#242B35] px-5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#78B5C8]" />
              <span>
                <strong>Fontes do documento não instaladas neste dispositivo:</strong>{' '}
                {missingDocFonts.map((m) => m.family).join(', ')}. O nome original foi preservado sem substituição silenciosa.
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {missingDocFonts.map((m) => (
                <button
                  key={m.family}
                  type="button"
                  onClick={() => setSubstitutingFont(m.family)}
                  className="nf-border rounded border px-2 py-0.5 text-[11px] font-medium hover:border-[var(--nf-accent)]"
                >
                  Substituir &quot;{m.family}&quot;...
                </button>
              ))}
            </div>
          </div>
        )}

        {substitutingFont && (
          <div className="nf-border flex items-center justify-between border-b bg-[#242B35] px-5 py-2 text-xs">
            <span>
              Selecione abaixo a fonte que substituirá <strong>{substitutingFont}</strong> no capítulo atual.
            </span>
            <button
              type="button"
              onClick={() => setSubstitutingFont(null)}
              className="nf-muted-text text-[11px] underline hover:text-[var(--nf-text)]"
            >
              Cancelar substituição
            </button>
          </div>
        )}

        {uploadError && (
          <div className="border-b border-rose-500/30 bg-rose-500/10 px-5 py-2 text-xs text-rose-300">
            {uploadError}
          </div>
        )}

        {/* Search + Style Filter + Live Preview */}
        <div className="nf-surface-alt nf-border space-y-3 border-b px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="nf-muted-text pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Pesquisar fonte do Google Docs ou Word (ex.: Comfortaa, Georgia, Merriweather, Caveat, Literata)..."
                className="nf-input w-full rounded-lg py-2 pl-9 pr-3 text-xs"
              />
            </div>
            <select
              aria-label="Filtrar por classificação tipográfica"
              value={styleFilter}
              onChange={(e) => setStyleFilter(e.target.value as StyleFilter)}
              className="nf-input h-8 rounded-lg px-2.5 text-xs"
            >
              {styleFilters.map((sf) => (
                <option key={sf.id} value={sf.id}>
                  {sf.label}
                </option>
              ))}
            </select>
          </div>

          <div className="nf-surface nf-border rounded-lg border p-3.5">
            <div className="mb-1.5 flex items-center justify-between text-[10px] nf-muted-text">
              <span>
                Pré-visualização em tempo real — <strong className="text-[var(--nf-text)]">{hoveredFont}</strong>
              </span>
              <div className="flex items-center gap-2">
                <span>Tamanho:</span>
                <input
                  type="range"
                  min={14}
                  max={32}
                  value={previewSizePx}
                  onChange={(e) => setPreviewSizePx(Number(e.target.value))}
                  className="w-20 accent-[#477DAA]"
                />
                <span className="font-mono-tabular">{previewSizePx}px</span>
              </div>
            </div>
            <div
              style={{
                fontFamily: `"${hoveredFont}", serif`,
                fontSize: `${previewSizePx}px`,
                lineHeight: 1.4,
              }}
              className="min-h-[42px] truncate text-[var(--nf-text)]"
            >
              {previewText}
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex flex-wrap gap-1">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[#477DAA] text-[#E8EDF3]'
                      : 'nf-surface nf-border nf-muted-text border hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{t.label}</span>
                  {typeof t.count === 'number' && (
                    <span className="font-mono-tabular text-[10px] opacity-80">{t.count}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Font List */}
        <div className="flex-1 overflow-y-auto p-3">
          {filteredEntries.length === 0 ? (
            <div className="space-y-3 py-10 text-center text-xs nf-muted-text">
              <p>Nenhuma fonte encontrada na lista para &quot;{query}&quot;.</p>
              {query.trim().length >= 2 && (
                <button
                  type="button"
                  disabled={loadingCustomGoogle}
                  onClick={handleLoadAnyGoogleFont}
                  className="nf-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium disabled:opacity-50"
                >
                  <Globe className="h-3.5 w-3.5" />
                  {loadingCustomGoogle
                    ? 'Buscando no Google Fonts...'
                    : `Carregar "${query.trim()}" direto do Google Fonts`}
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {filteredEntries.map((entry) => {
                const isSelected = normalizedCurrent.toLowerCase() === entry.family.toLowerCase();
                const isFav = favSet.has(entry.family.toLowerCase());
                const isRecent = recentSet.has(entry.family.toLowerCase());
                const sourceLabel =
                  entry.category === 'google'
                    ? 'Google Docs'
                    : entry.category === 'bundled'
                    ? 'Incluída'
                    : entry.category === 'uploaded'
                    ? 'Importada'
                    : entry.category === 'document'
                    ? 'No documento'
                    : entry.available
                    ? 'Sistema'
                    : 'Não instalada';

                return (
                  <div
                    key={`${entry.category}-${entry.family}`}
                    onMouseEnter={() => setHoveredFont(entry.family)}
                    className={`nf-border group flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors ${
                      isSelected
                        ? 'border-[#5D91BC] bg-[#242B35]'
                        : 'nf-surface hover:bg-[#242B35]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleChooseFont(entry.family)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          style={{ fontFamily: `"${entry.family}", sans-serif` }}
                          className="truncate text-sm font-medium text-[var(--nf-text)]"
                        >
                          {entry.family}
                        </span>
                        {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#78B5C8]" />}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] nf-muted-text">
                        <span
                          className={
                            entry.available === false
                              ? 'text-[#78B5C8]'
                              : 'opacity-80'
                          }
                        >
                          {sourceLabel}
                        </span>
                        {isRecent && <span>· Recente</span>}
                        {entry.description && <span className="truncate">· {entry.description}</span>}
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      {entry.available === false && onSubstituteFont && !substitutingFont && (
                        <button
                          type="button"
                          title={`Substituir ${entry.family}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSubstitutingFont(entry.family);
                          }}
                          className="nf-border rounded border px-1.5 py-0.5 text-[10px] text-[#78B5C8] hover:border-[#5D91BC]"
                        >
                          Substituir
                        </button>
                      )}
                      <button
                        type="button"
                        title={isFav ? 'Remover dos favoritos' : 'Favoritar fonte'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(entry.family);
                        }}
                        className={`rounded p-1 transition-colors ${
                          isFav
                            ? 'text-[#78B5C8]'
                            : 'nf-muted-text opacity-50 hover:opacity-100'
                        }`}
                      >
                        <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
