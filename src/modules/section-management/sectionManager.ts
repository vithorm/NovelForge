import type {
  DocumentModel,
  DocumentSectionConfig,
  NovelForgeSettings,
} from '../../types/novelforge';

export const PAGE_SIZE_PRESETS_MM: Record<
  NovelForgeSettings['pageSize'],
  { widthMm: number; heightMm: number; label: string }
> = {
  A4: { widthMm: 210, heightMm: 297, label: 'A4 (210×297 mm)' },
  A5: { widthMm: 148, heightMm: 210, label: 'A5 Editorial (148×210 mm)' },
  Letter: { widthMm: 215.9, heightMm: 279.4, label: 'Carta (216×279 mm)' },
  LightNovel: { widthMm: 140, heightMm: 210, label: 'Light Novel (140×210 mm)' },
};

export function twipsToMm(twips: number): number {
  return Math.round(((twips * 25.4) / 1440) * 10) / 10;
}

export function mmToTwips(mm: number): number {
  return Math.round((mm * 1440) / 25.4);
}

export function inferPageSizePreset(
  widthMm: number,
  heightMm: number
): NovelForgeSettings['pageSize'] | 'Custom' {
  const shortSide = Math.min(widthMm, heightMm);
  const longSide = Math.max(widthMm, heightMm);
  const approx = (a: number, b: number) => Math.abs(a - b) <= 3;

  if (approx(shortSide, 140) && approx(longSide, 210)) return 'LightNovel';
  if (approx(shortSide, 148) && approx(longSide, 210)) return 'A5';
  if (approx(shortSide, 210) && approx(longSide, 297)) return 'A4';
  if (approx(shortSide, 215.9) && approx(longSide, 279.4)) return 'Letter';
  return 'Custom';
}

export function createDefaultSectionConfig(
  settings?: Partial<NovelForgeSettings>,
  index = 0
): DocumentSectionConfig {
  const preset = settings?.pageSize ?? 'A5';
  const dims = PAGE_SIZE_PRESETS_MM[preset];
  return {
    id: `sec-${index + 1}-${Date.now().toString(36)}`,
    name: index === 0 ? 'Seção Principal' : `Seção ${index + 1}`,
    pageSize: preset,
    widthMm: dims.widthMm,
    heightMm: dims.heightMm,
    orientation: 'portrait',
    margins: {
      topMm: settings?.marginMm?.top ?? 20,
      bottomMm: settings?.marginMm?.bottom ?? 20,
      leftMm: settings?.marginMm?.left ?? 20,
      rightMm: settings?.marginMm?.right ?? 20,
      gutterMm: 0,
      headerDistanceMm: 12,
      footerDistanceMm: 12,
      mirrorMargins: false,
    },
    differentFirstPage: false,
    differentOddEven: false,
    pageNumberStart: index === 0 ? 1 : null,
    pageNumberFormat: 'decimal',
    showPageNumbers: settings?.showPageNumbers ?? true,
    header: {
      defaultText: settings?.headerText ?? '',
      firstPageText: '',
      evenPageText: settings?.headerText ?? '',
      alignment: 'right',
    },
    footer: {
      defaultText: settings?.footerText ?? '',
      firstPageText: '',
      evenPageText: settings?.footerText ?? '',
      alignment: 'center',
    },
    columns: 1,
  };
}

export function createDefaultDocumentModel(settings?: Partial<NovelForgeSettings>): DocumentModel {
  return {
    sections: [createDefaultSectionConfig(settings, 0)],
    styles: [],
    tocEntries: [],
    footnotes: [],
    sourceFormat: 'novelforge',
  };
}

export function getEffectiveSectionDimensionsPx(section: DocumentSectionConfig): {
  widthPx: number;
  heightPx: number;
  paddingTopPx: number;
  paddingBottomPx: number;
  paddingLeftPx: number;
  paddingRightPx: number;
} {
  // Standardized 96 DPI visual ratio (~3.78 px per mm)
  const PX_PER_MM = 3.7795;
  const wMm = section.orientation === 'landscape' ? Math.max(section.widthMm, section.heightMm) : Math.min(section.widthMm, section.heightMm);
  const hMm = section.orientation === 'landscape' ? Math.min(section.widthMm, section.heightMm) : Math.max(section.widthMm, section.heightMm);
  return {
    widthPx: Math.round(wMm * PX_PER_MM),
    heightPx: Math.round(hMm * PX_PER_MM),
    paddingTopPx: Math.round(section.margins.topMm * PX_PER_MM),
    paddingBottomPx: Math.round(section.margins.bottomMm * PX_PER_MM),
    paddingLeftPx: Math.round((section.margins.leftMm + section.margins.gutterMm) * PX_PER_MM),
    paddingRightPx: Math.round(section.margins.rightMm * PX_PER_MM),
  };
}
