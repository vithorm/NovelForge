import type { DocumentSectionConfig } from '../../types/novelforge';

export function formatPageNumber(
  num: number,
  format: DocumentSectionConfig['pageNumberFormat']
): string {
  if (format === 'decimal' || num <= 0) return String(num);
  const romanMap: Array<[number, string]> = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = Math.floor(num);
  let out = '';
  for (const [val, sym] of romanMap) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return format === 'lowerRoman' ? out.toLowerCase() : out;
}

export function resolveDynamicFields(
  template: string,
  ctx: {
    pageNumber: number;
    totalPages: number;
    sectionPages?: number;
    bookTitle: string;
    chapterTitle: string;
    pageNumberFormat?: DocumentSectionConfig['pageNumberFormat'];
  }
): string {
  const formattedPage = formatPageNumber(ctx.pageNumber, ctx.pageNumberFormat ?? 'decimal');
  const formattedTotal = formatPageNumber(ctx.totalPages, ctx.pageNumberFormat ?? 'decimal');
  const formattedSectionTotal = formatPageNumber(
    ctx.sectionPages ?? ctx.totalPages,
    ctx.pageNumberFormat ?? 'decimal'
  );
  const today = new Date().toLocaleDateString('pt-BR');
  return template
    .replace(/\{PAGE\}/gi, formattedPage)
    .replace(/\{NUMPAGES\}/gi, formattedTotal)
    .replace(/\{SECTIONPAGES\}/gi, formattedSectionTotal)
    .replace(/\{BOOK\}/gi, ctx.bookTitle)
    .replace(/\{CHAPTER\}/gi, ctx.chapterTitle)
    .replace(/\{DATE\}/gi, today);
}

function escapeFieldHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function resolveHeaderFooterForPage(params: {
  section: DocumentSectionConfig;
  pageNumberInSection: number;
  globalPageNumber: number;
  totalPages: number;
  sectionPages?: number;
  bookTitle: string;
  chapterTitle: string;
}): {
  headerText: string;
  footerText: string;
  headerHtml?: string;
  footerHtml?: string;
  pageNumberLabel: string;
} {
  const { section, pageNumberInSection, globalPageNumber, totalPages, sectionPages, bookTitle, chapterTitle } = params;
  const isFirst = pageNumberInSection === 1;
  const isEven = globalPageNumber % 2 === 0;

  let rawHeader = section.header.defaultText;
  let rawHeaderHtml = section.header.defaultHtml;
  if (section.differentFirstPage && isFirst) {
    rawHeader = section.header.firstPageText ?? '';
    rawHeaderHtml = section.header.firstPageHtml;
  } else if (section.differentOddEven && isEven) {
    rawHeader = section.header.evenPageText ?? '';
    rawHeaderHtml = section.header.evenPageHtml;
  }

  let rawFooter = section.footer.defaultText;
  let rawFooterHtml = section.footer.defaultHtml;
  if (section.differentFirstPage && isFirst) {
    rawFooter = section.footer.firstPageText ?? '';
    rawFooterHtml = section.footer.firstPageHtml;
  } else if (section.differentOddEven && isEven) {
    rawFooter = section.footer.evenPageText ?? '';
    rawFooterHtml = section.footer.evenPageHtml;
  }

  const ctx = {
    pageNumber: globalPageNumber,
    totalPages,
    sectionPages,
    bookTitle,
    chapterTitle,
    pageNumberFormat: section.pageNumberFormat,
  };

  const htmlCtx = {
    pageNumber: globalPageNumber,
    totalPages,
    sectionPages,
    bookTitle: escapeFieldHtml(bookTitle),
    chapterTitle: escapeFieldHtml(chapterTitle),
    pageNumberFormat: section.pageNumberFormat,
  };

  return {
    headerText: resolveDynamicFields(rawHeader, ctx),
    footerText: resolveDynamicFields(rawFooter, ctx),
    headerHtml: rawHeaderHtml ? resolveDynamicFields(rawHeaderHtml, htmlCtx) : undefined,
    footerHtml: rawFooterHtml ? resolveDynamicFields(rawFooterHtml, htmlCtx) : undefined,
    pageNumberLabel: section.showPageNumbers
      ? formatPageNumber(globalPageNumber, section.pageNumberFormat)
      : '',
  };
}
