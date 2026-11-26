import type {
  Chapter,
  DocumentModel,
  DocxImportReport,
  ExportConfig,
  Project,
} from '../../types/novelforge';
import { exportFaithfulDocxBlob } from '../docx-export/ooxmlExporter';
import { parseDocxPackage } from '../docx-import/ooxmlParser';
import { importDocumentFile, exportManuscriptBlob } from '../import-export/documentIo';

export interface UnifiedImportResult {
  title: string;
  html: string;
  warnings: string[];
  documentModel?: DocumentModel;
  docxReport?: DocxImportReport;
}

export async function convertFileToChapterDraft(file: File): Promise<UnifiedImportResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'txt';
  if (ext === 'docx') {
    const buffer = await file.arrayBuffer();
    const parsed = await parseDocxPackage(buffer, file.name);
    return {
      title: parsed.title,
      html: parsed.html,
      warnings: [...parsed.report.altered, ...parsed.report.unsupported],
      documentModel: parsed.documentModel,
      docxReport: parsed.report,
    };
  }
  const legacy = await importDocumentFile(file);
  return {
    title: legacy.title,
    html: legacy.html,
    warnings: legacy.warnings,
  };
}

export async function exportProjectByConfig(
  project: Project,
  chapters: Chapter[],
  config: ExportConfig
): Promise<{ blob: Blob; fileName: string }> {
  if (config.format === 'docx') {
    return exportFaithfulDocxBlob(project, chapters, config);
  }
  return exportManuscriptBlob(project, chapters, config);
}
