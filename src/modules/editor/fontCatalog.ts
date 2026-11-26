import type { UploadedFontAsset } from '../../types/novelforge';

export type FontSourceCategory = 'system' | 'bundled' | 'google' | 'uploaded' | 'document';

export interface FontCatalogEntry {
  family: string;
  category: FontSourceCategory;
  classification: 'serif' | 'sans' | 'mono' | 'display';
  description?: string;
  available?: boolean;
  url?: string;
}

export const BUNDLED_EDITORIAL_FONTS: FontCatalogEntry[] = [
  { family: 'Source Serif 4', category: 'bundled', classification: 'serif', description: 'Editorial moderna, legibilidade excepcional' },
  { family: 'Lora', category: 'bundled', classification: 'serif', description: 'Serifa literária equilibrada para ficção' },
  { family: 'EB Garamond', category: 'bundled', classification: 'serif', description: 'Clássica tipografia livresca renascentista' },
  { family: 'Crimson Pro', category: 'bundled', classification: 'serif', description: 'Inspirada em livros impressos clássicos' },
  { family: 'Libre Baskerville', category: 'bundled', classification: 'serif', description: 'Serifa refinada com ótimo contraste' },
  { family: 'Merriweather', category: 'bundled', classification: 'serif', description: 'Robusta e confortável em tela' },
  { family: 'IBM Plex Serif', category: 'bundled', classification: 'serif', description: 'Editorial contemporânea e precisa' },
  { family: 'Noto Serif', category: 'bundled', classification: 'serif', description: 'Amplo suporte diacrítico em português' },
  { family: 'Playfair Display', category: 'bundled', classification: 'display', description: 'Títulos elegantes e capítulos literários' },
  { family: 'Fraunces', category: 'bundled', classification: 'display', description: 'Serifa expressiva para capas e aberturas' },
  { family: 'Plus Jakarta Sans', category: 'bundled', classification: 'sans', description: 'Sem serifa geométrica e limpa' },
  { family: 'Open Sans', category: 'bundled', classification: 'sans', description: 'Neutra e versátil para documentos' },
  { family: 'Roboto', category: 'bundled', classification: 'sans', description: 'Padrão limpo e compatível com Google Docs' },
  { family: 'Lato', category: 'bundled', classification: 'sans', description: 'Humanista suave para textos técnicos' },
  { family: 'Montserrat', category: 'bundled', classification: 'sans', description: 'Títulos contemporâneos e modernos' },
  { family: 'Noto Sans', category: 'bundled', classification: 'sans', description: 'Sem serifa universal com cobertura completa' },
  { family: 'JetBrains Mono', category: 'bundled', classification: 'mono', description: 'Monoespaçada editorial para manuscritos e código' },
];

/**
 * Full Google Docs & Editorial Web Font Catalog (loaded dynamically on demand via Google Fonts CSS2).
 */
export const GOOGLE_DOCS_FONTS: FontCatalogEntry[] = [
  // Sans-serif (Google Docs staples)
  { family: 'Comfortaa', category: 'google', classification: 'sans', description: 'Geométrica arredondada (Google Docs)' },
  { family: 'Inter', category: 'google', classification: 'sans', description: 'Moderna e neutra de altíssima legibilidade' },
  { family: 'Nunito', category: 'google', classification: 'sans', description: 'Arredondada equilibrada para títulos e texto' },
  { family: 'Nunito Sans', category: 'google', classification: 'sans', description: 'Limpa e versátil (Google Docs)' },
  { family: 'Quicksand', category: 'google', classification: 'sans', description: 'Geométrica suave e leve' },
  { family: 'Raleway', category: 'google', classification: 'sans', description: 'Elegante para títulos e capas' },
  { family: 'Poppins', category: 'google', classification: 'sans', description: 'Geométrica contemporânea (Google Docs)' },
  { family: 'Oswald', category: 'google', classification: 'sans', description: 'Condensada marcante para cabeçalhos' },
  { family: 'Ubuntu', category: 'google', classification: 'sans', description: 'Humanista moderna e amigável' },
  { family: 'Work Sans', category: 'google', classification: 'sans', description: 'Otimizada para tela e documentos longos' },
  { family: 'DM Sans', category: 'google', classification: 'sans', description: 'Geométrica de baixo contraste' },
  { family: 'Lexend', category: 'google', classification: 'sans', description: 'Projetada para fluidez de leitura (Google Docs)' },
  { family: 'Cabin', category: 'google', classification: 'sans', description: 'Humanista moderna inspirada em clássicos' },
  { family: 'Josefin Sans', category: 'google', classification: 'sans', description: 'Geométrica vintage e refinada' },
  { family: 'Karla', category: 'google', classification: 'sans', description: 'Grotesca limpa e expressiva' },
  { family: 'Mulish', category: 'google', classification: 'sans', description: 'Minimalista para textos e títulos' },
  { family: 'Space Grotesk', category: 'google', classification: 'sans', description: 'Contemporânea de personalidade editorial' },
  { family: 'Roboto Condensed', category: 'google', classification: 'sans', description: 'Versão condensada do padrão Google Docs' },
  { family: 'Fira Sans', category: 'google', classification: 'sans', description: 'Clara e precisa para documentos' },
  { family: 'Source Sans 3', category: 'google', classification: 'sans', description: 'Par sem serifa da Source Serif 4' },
  { family: 'PT Sans', category: 'google', classification: 'sans', description: 'Clássica editorial sem serifa' },
  { family: 'Titillium Web', category: 'google', classification: 'sans', description: 'Técnica e moderna para capítulos' },
  { family: 'Libre Franklin', category: 'google', classification: 'sans', description: 'Clássica americana para títulos e prosa' },
  { family: 'Arimo', category: 'google', classification: 'sans', description: 'Equivalente métrico aberto para Arial' },
  { family: 'Carlito', category: 'google', classification: 'sans', description: 'Equivalente métrico aberto para Calibri' },
  { family: 'Manrope', category: 'google', classification: 'sans', description: 'Sem serifa moderna equilibrada' },
  { family: 'Outfit', category: 'google', classification: 'sans', description: 'Geométrica contemporânea limpa' },
  { family: 'Sora', category: 'google', classification: 'sans', description: 'Estética tecnológica limpa' },
  { family: 'Rubik', category: 'google', classification: 'sans', description: 'Levemente arredondada e sólida' },
  { family: 'Barlow', category: 'google', classification: 'sans', description: 'Grotesca clara de proporções suaves' },
  { family: 'Exo 2', category: 'google', classification: 'sans', description: 'Futurista elegante para ficção científica' },
  { family: 'Jost', category: 'google', classification: 'sans', description: 'Inspirada na Futura (Google Docs)' },
  { family: 'Dosis', category: 'google', classification: 'sans', description: 'Arredondada limpa e compacta' },
  { family: 'Hind', category: 'google', classification: 'sans', description: 'Humanista legível para tela' },
  { family: 'Kanit', category: 'google', classification: 'sans', description: 'Contemporânea sem serifa de impacto' },
  { family: 'Merriweather Sans', category: 'google', classification: 'sans', description: 'Par sem serifa de Merriweather' },
  { family: 'Oxygen', category: 'google', classification: 'sans', description: 'Limpa para interfaces e textos' },
  { family: 'Questrial', category: 'google', classification: 'sans', description: 'Geométrica leve e arejada' },
  { family: 'Signika', category: 'google', classification: 'sans', description: 'Clara e de fácil leitura' },
  { family: 'Varela Round', category: 'google', classification: 'sans', description: 'Arredondada amigável e leve' },
  { family: 'Fredoka', category: 'google', classification: 'sans', description: 'Arredondada expressiva' },
  { family: 'Bricolage Grotesque', category: 'google', classification: 'sans', description: 'Editorial expressiva moderna' },
  { family: 'Yanone Kaffeesatz', category: 'google', classification: 'sans', description: 'Condensada leve para títulos' },

  // Serif (Google Docs & Literary staples)
  { family: 'Bitter', category: 'google', classification: 'serif', description: 'Serifa slab confortável para leitura longa' },
  { family: 'Spectral', category: 'google', classification: 'serif', description: 'Serifa editorial criada para Google Docs' },
  { family: 'Alegreya', category: 'google', classification: 'serif', description: 'Dinâmica e caligráfica para literatura' },
  { family: 'Cormorant Garamond', category: 'google', classification: 'serif', description: 'Garamond de alto contraste para livros' },
  { family: 'PT Serif', category: 'google', classification: 'serif', description: 'Clássica editorial versátil' },
  { family: 'Vollkorn', category: 'google', classification: 'serif', description: 'Serifa encorpada para livros impressos' },
  { family: 'Zilla Slab', category: 'google', classification: 'serif', description: 'Slab contemporânea elegante' },
  { family: 'Roboto Slab', category: 'google', classification: 'serif', description: 'Serifa geométrica (Google Docs)' },
  { family: 'Tinos', category: 'google', classification: 'serif', description: 'Equivalente métrico aberto para Times New Roman' },
  { family: 'Caladea', category: 'google', classification: 'serif', description: 'Equivalente métrico aberto para Cambria' },
  { family: 'Gelasio', category: 'google', classification: 'serif', description: 'Equivalente métrico aberto para Georgia' },
  { family: 'Cardo', category: 'google', classification: 'serif', description: 'Clássica acadêmica e histórica' },
  { family: 'Domine', category: 'google', classification: 'serif', description: 'Serifa robusta para leitura contínua' },
  { family: 'Old Standard TT', category: 'google', classification: 'serif', description: 'Clássica de livros do século XIX' },
  { family: 'Prata', category: 'google', classification: 'serif', description: 'Didone sofisticada para capítulos' },
  { family: 'Rokkitt', category: 'google', classification: 'serif', description: 'Slab geométrica clássica' },
  { family: 'Slabo 27px', category: 'google', classification: 'serif', description: 'Serifa equilibrada para títulos' },
  { family: 'Baskervville', category: 'google', classification: 'serif', description: 'Revival clássico de Baskerville' },
  { family: 'Bodoni Moda', category: 'google', classification: 'serif', description: 'Alto contraste editorial' },
  { family: 'Newsreader', category: 'google', classification: 'serif', description: 'Projetada para leitura longa e livros' },
  { family: 'Literata', category: 'google', classification: 'serif', description: 'Tipografia oficial do Google Play Livros' },
  { family: 'Crimson Text', category: 'google', classification: 'serif', description: 'Clássica para produção literária' },
  { family: 'Bree Serif', category: 'google', classification: 'serif', description: 'Serifa amigável para títulos' },
  { family: 'Crete Round', category: 'google', classification: 'serif', description: 'Slab suave e expressiva' },
  { family: 'Noto Serif Display', category: 'google', classification: 'serif', description: 'Versão display elegante de Noto Serif' },
  { family: 'Philosopher', category: 'google', classification: 'serif', description: 'Estilizada para fantasia e capítulos' },
  { family: 'Cinzel', category: 'google', classification: 'display', description: 'Clássica romana para capas e fantasia' },

  // Display / Handwriting / Script (Google Docs staples)
  { family: 'Caveat', category: 'google', classification: 'display', description: 'Manuscrita natural (Google Docs)' },
  { family: 'Pacifico', category: 'google', classification: 'display', description: 'Cursiva fluida para títulos' },
  { family: 'Lobster', category: 'google', classification: 'display', description: 'Script marcante (Google Docs)' },
  { family: 'Dancing Script', category: 'google', classification: 'display', description: 'Caligráfica elegante para cartas e epígrafes' },
  { family: 'Indie Flower', category: 'google', classification: 'display', description: 'Manuscrita leve e espontânea' },
  { family: 'Shadows Into Light', category: 'google', classification: 'display', description: 'Escrita à mão limpa (Google Docs)' },
  { family: 'Amatic SC', category: 'google', classification: 'display', description: 'Manuscrita condensada para títulos' },
  { family: 'Architects Daughter', category: 'google', classification: 'display', description: 'Letra de forma manuscrita' },
  { family: 'Permanent Marker', category: 'google', classification: 'display', description: 'Traço marcador expressivo' },
  { family: 'Abril Fatface', category: 'google', classification: 'display', description: 'Display de alto contraste para capas' },
  { family: 'Anton', category: 'google', classification: 'display', description: 'Display forte para capas' },
  { family: 'Bebas Neue', category: 'google', classification: 'display', description: 'Maiúsculas condensadas para títulos' },
  { family: 'Courgette', category: 'google', classification: 'display', description: 'Itálica caligráfica suave' },
  { family: 'Great Vibes', category: 'google', classification: 'display', description: 'Caligrafia clássica ornamental' },
  { family: 'Kalam', category: 'google', classification: 'display', description: 'Manuscrita legível para diários' },
  { family: 'Kaushan Script', category: 'google', classification: 'display', description: 'Pincel expressivo para títulos' },
  { family: 'Orbitron', category: 'google', classification: 'display', description: 'Geométrica sci-fi para títulos' },
  { family: 'Patua One', category: 'google', classification: 'display', description: 'Slab display de impacto' },
  { family: 'Righteous', category: 'google', classification: 'display', description: 'Geométrica estilizada' },
  { family: 'Sacramento', category: 'google', classification: 'display', description: 'Caligráfica fina e delicada' },
  { family: 'Satisfy', category: 'google', classification: 'display', description: 'Cursiva clássica fluida' },
  { family: 'Syne', category: 'google', classification: 'display', description: 'Display artística contemporânea' },
  { family: 'Fjalla One', category: 'google', classification: 'display', description: 'Condensada limpa para manchetes' },

  // Monospace (Google Docs staples)
  { family: 'Roboto Mono', category: 'google', classification: 'mono', description: 'Monoespaçada padrão Google Docs' },
  { family: 'Source Code Pro', category: 'google', classification: 'mono', description: 'Monoespaçada nítida e equilibrada' },
  { family: 'Fira Code', category: 'google', classification: 'mono', description: 'Monoespaçada moderna' },
  { family: 'Inconsolata', category: 'google', classification: 'mono', description: 'Monoespaçada humanista clássica' },
  { family: 'Cousine', category: 'google', classification: 'mono', description: 'Equivalente métrico aberto para Courier New' },
  { family: 'IBM Plex Mono', category: 'google', classification: 'mono', description: 'Monoespaçada editorial precisa' },
  { family: 'Space Mono', category: 'google', classification: 'mono', description: 'Monoespaçada de caráter literário' },
];

export const SYSTEM_OFFICE_FONTS: FontCatalogEntry[] = [
  { family: 'Times New Roman', category: 'system', classification: 'serif', description: 'Padrão acadêmico e editorial Microsoft Word' },
  { family: 'Georgia', category: 'system', classification: 'serif', description: 'Serifa de tela clássica e estável' },
  { family: 'Garamond', category: 'system', classification: 'serif', description: 'Clássica em edições impressas' },
  { family: 'Cambria', category: 'system', classification: 'serif', description: 'Serifa padrão do Microsoft Office' },
  { family: 'Palatino Linotype', category: 'system', classification: 'serif', description: 'Caligráfica refinada para prosa' },
  { family: 'Book Antiqua', category: 'system', classification: 'serif', description: 'Serifa tradicional para livros' },
  { family: 'Calibri', category: 'system', classification: 'sans', description: 'Padrão clássico Microsoft Word' },
  { family: 'Calibri Light', category: 'system', classification: 'sans', description: 'Títulos padrão Microsoft Word' },
  { family: 'Aptos', category: 'system', classification: 'sans', description: 'Padrão moderno Microsoft 365' },
  { family: 'Arial', category: 'system', classification: 'sans', description: 'Sem serifa universal' },
  { family: 'Arial Narrow', category: 'system', classification: 'sans', description: 'Condensada para tabelas e cabeçalhos' },
  { family: 'Verdana', category: 'system', classification: 'sans', description: 'Alta legibilidade em tamanhos pequenos' },
  { family: 'Tahoma', category: 'system', classification: 'sans', description: 'Compacta e clara em interfaces' },
  { family: 'Trebuchet MS', category: 'system', classification: 'sans', description: 'Humanista expressiva' },
  { family: 'Century Gothic', category: 'system', classification: 'sans', description: 'Geométrica leve para títulos' },
  { family: 'Segoe UI', category: 'system', classification: 'sans', description: 'Padrão de sistema Windows' },
  { family: 'Helvetica', category: 'system', classification: 'sans', description: 'Clássica sem serifa suíça' },
  { family: 'Lucida Sans', category: 'system', classification: 'sans', description: 'Clara e neutra' },
  { family: 'Courier New', category: 'system', classification: 'mono', description: 'Monoespaçada de máquina de escrever / roteiro' },
  { family: 'Consolas', category: 'system', classification: 'mono', description: 'Monoespaçada clara do Microsoft Office' },
];

export const ALL_STANDARD_FONT_NAMES: string[] = Array.from(
  new Set([
    ...BUNDLED_EDITORIAL_FONTS.map((f) => f.family),
    ...GOOGLE_DOCS_FONTS.map((f) => f.family),
    ...SYSTEM_OFFICE_FONTS.map((f) => f.family),
  ])
);

const availabilityCache = new Map<string, boolean>();
const BUNDLED_SET = new Set(BUNDLED_EDITORIAL_FONTS.map((f) => f.family.toLowerCase()));
const GOOGLE_CATALOG_SET = new Set(GOOGLE_DOCS_FONTS.map((f) => f.family.toLowerCase()));
const SYSTEM_ONLY_SET = new Set(SYSTEM_OFFICE_FONTS.map((f) => f.family.toLowerCase()));
const dynamicallyLoadedGoogleFonts = new Set<string>();
const pendingGoogleFontLoads = new Map<string, Promise<boolean>>();

export function normalizeFontName(raw: string): string {
  return (raw || '')
    .split(',')[0]
    .replace(/['"]/g, '')
    .trim();
}

const GENERIC_CSS_FONTS = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'emoji',
  'math',
  'fangsong',
  'inherit',
  'initial',
  'unset',
]);

export function formatCssFontFamily(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  return trimmed
    .split(',')
    .map((part) => {
      const clean = part.replace(/^['"]+|['"]+$/g, '').trim();
      if (!clean) return '';
      if (GENERIC_CSS_FONTS.has(clean.toLowerCase())) return clean.toLowerCase();
      if (/^[a-zA-Z_-][a-zA-Z_-]*$/.test(clean)) return clean;
      return `'${clean.replace(/'/g, '')}'`;
    })
    .filter(Boolean)
    .join(', ');
}

export function isKnownGoogleFont(family: string): boolean {
  const lower = normalizeFontName(family).toLowerCase();
  return GOOGLE_CATALOG_SET.has(lower) || BUNDLED_SET.has(lower);
}

/**
 * Dynamically loads a Google Font stylesheet into document.head (safe, deduplicated).
 * Supports any Google Docs font (like Comfortaa, Spectral, Literata, Caveat, etc.)
 * as well as arbitrary Google Font names used in imported DOCX / Google Docs files.
 */
export function ensureGoogleFontLoaded(family: string): Promise<boolean> {
  const clean = normalizeFontName(family);
  if (!clean || typeof document === 'undefined') return Promise.resolve(false);
  const lower = clean.toLowerCase();

  if (BUNDLED_SET.has(lower) || dynamicallyLoadedGoogleFonts.has(lower)) {
    return Promise.resolve(true);
  }
  if (SYSTEM_ONLY_SET.has(lower) && !GOOGLE_CATALOG_SET.has(lower)) {
    return Promise.resolve(false);
  }
  if (['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui'].includes(lower)) {
    return Promise.resolve(true);
  }
  if (pendingGoogleFontLoads.has(lower)) {
    return pendingGoogleFontLoads.get(lower)!;
  }

  const p = new Promise<boolean>((resolve) => {
    const linkId = `nf-gfont-${lower.replace(/[^a-z0-9]+/g, '-')}`;
    const existing = document.getElementById(linkId) as HTMLLinkElement | null;
    const encoded = encodeURIComponent(clean).replace(/%20/g, '+');
    // Request standard weights (300..700) with fallback to default family spec if italic/wght axis isn't present
    const hrefPrimary = `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400;1,700&display=swap`;
    const hrefFallback = `https://fonts.googleapis.com/css2?family=${encoded}:wght@300;400;500;600;700&display=swap`;
    const hrefSimple = `https://fonts.googleapis.com/css2?family=${encoded}&display=swap`;

    const finish = (ok: boolean) => {
      if (ok) {
        dynamicallyLoadedGoogleFonts.add(lower);
        availabilityCache.set(lower, true);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('nf-fonts-loaded', { detail: { family: clean } }));
        }
      }
      pendingGoogleFontLoads.delete(lower);
      resolve(ok);
    };

    const tryHref = (url: string, nextUrls: string[]) => {
      const link = existing ?? document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.onload = () => {
        if (document.fonts && typeof document.fonts.load === 'function') {
          document.fonts
            .load(`16px "${clean}"`)
            .then(() => finish(true))
            .catch(() => finish(true));
        } else {
          finish(true);
        }
      };
      link.onerror = () => {
        if (nextUrls.length > 0) {
          link.remove();
          tryHref(nextUrls[0], nextUrls.slice(1));
        } else {
          link.remove();
          finish(false);
        }
      };
      link.href = url;
      if (!link.parentNode) {
        document.head.appendChild(link);
      }
    };

    tryHref(hrefPrimary, [hrefFallback, hrefSimple]);
  });

  pendingGoogleFontLoads.set(lower, p);
  return p;
}

export async function preloadDocumentGoogleFonts(
  families: Array<string | undefined | null>,
  uploadedFonts: UploadedFontAsset[] = []
): Promise<string[]> {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of families) {
    const clean = normalizeFontName(raw || '');
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    if (BUNDLED_SET.has(lower)) continue;
    if (uploadedFonts.some((u) => u.family.toLowerCase() === lower)) continue;
    if (SYSTEM_ONLY_SET.has(lower) && !GOOGLE_CATALOG_SET.has(lower)) continue;
    unique.push(clean);
  }
  if (unique.length === 0) return [];
  const results = await Promise.all(unique.map((fam) => ensureGoogleFontLoaded(fam).then((ok) => (ok ? fam : null))));
  return results.filter((x): x is string => Boolean(x));
}

/**
 * Checks if a font family is genuinely available in the current browser runtime
 * (bundled, dynamically loaded Google Font, uploaded by user, or installed in OS).
 */
export function isFontAvailableInBrowser(
  family: string,
  uploadedFonts: UploadedFontAsset[] = []
): boolean {
  const clean = normalizeFontName(family);
  if (!clean) return false;
  const lower = clean.toLowerCase();

  if (BUNDLED_SET.has(lower)) return true;
  if (dynamicallyLoadedGoogleFonts.has(lower)) return true;
  if (uploadedFonts.some((u) => u.family.toLowerCase() === lower)) return true;

  // Generic CSS families are always available
  if (['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui'].includes(lower)) {
    return true;
  }

  if (availabilityCache.has(lower)) {
    return availabilityCache.get(lower)!;
  }

  if (typeof document === 'undefined') {
    return false;
  }

  // Known Google Docs font — trigger background load so it becomes available immediately
  if (GOOGLE_CATALOG_SET.has(lower)) {
    ensureGoogleFontLoaded(clean).catch(() => {});
    return true;
  }

  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    const sample = 'mmmmmmmmmmlliWWAAÇÃÉ0123456789';
    const baseFamilies = ['monospace', 'sans-serif', 'serif'];
    const baseWidths: Record<string, number> = {};
    for (const base of baseFamilies) {
      ctx.font = `72px ${base}`;
      baseWidths[base] = ctx.measureText(sample).width;
    }

    let detected = false;
    for (const base of baseFamilies) {
      ctx.font = `72px "${clean}", ${base}`;
      const w = ctx.measureText(sample).width;
      if (Math.abs(w - baseWidths[base]) > 0.5) {
        detected = true;
        break;
      }
    }

    availabilityCache.set(lower, detected);
    return detected;
  } catch {
    return false;
  }
}

export function clearFontAvailabilityCache(): void {
  availabilityCache.clear();
}

export function detectMissingDocumentFonts(
  usedFonts: string[] | undefined,
  uploadedFonts: UploadedFontAsset[] = []
): string[] {
  if (!usedFonts || usedFonts.length === 0) return [];
  const missing: string[] = [];
  const seen = new Set<string>();
  for (const raw of usedFonts) {
    const name = normalizeFontName(raw);
    if (!name) continue;
    const low = name.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    if (!isFontAvailableInBrowser(name, uploadedFonts)) {
      missing.push(name);
    }
  }
  return missing;
}

export function injectUploadedFontsCss(uploadedFonts: UploadedFontAsset[]): void {
  if (typeof document === 'undefined') return;
  const styleId = 'nf-uploaded-fonts';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!uploadedFonts || uploadedFonts.length === 0) {
    if (styleEl) styleEl.textContent = '';
    return;
  }
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }
  const rules = uploadedFonts
    .map((f) => {
      const formatMap: Record<string, string> = {
        woff2: 'woff2',
        woff: 'woff',
        ttf: 'truetype',
        otf: 'opentype',
      };
      const fmt = formatMap[f.format.toLowerCase()] || 'truetype';
      const safeFamily = f.family.replace(/["\\]/g, '');
      const safeUrl = f.url.replace(/["'()\\]/g, '');
      return `@font-face { font-family: "${safeFamily}"; src: url("${safeUrl}") format("${fmt}"); font-display: swap; }`;
    })
    .join('\n');
  styleEl.textContent = rules;
  clearFontAvailabilityCache();
}
